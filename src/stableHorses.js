import * as THREE from 'three';
import { markDetailNoShadow } from './archHelpers.js';

// Deterministic pseudo-random helper so every horse coat & marking is reproducible
function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

// Smoothly subdivide station array using Catmull-Rom splines across all anatomical shape channels
function interpolateStations(stations, subdiv = 3) {
  const keys = [
    'z', 'yTop', 'yBot', 'halfW', 'widestT', 'topFlat',
    'cheekPinch', 'jowlRound', 'crestNarrow', 'nostrilFlare', 'grooveBot'
  ];
  const get = (idx, k) => {
    const st = stations[clamp(idx, 0, stations.length - 1)];
    return st[k] ?? 0;
  };
  const out = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const steps = i === stations.length - 2 ? subdiv : subdiv;
    for (let k = 0; k < steps; k++) {
      const t = k / subdiv;
      const st = {};
      for (const key of keys) {
        st[key] = catmullRom(get(i - 1, key), get(i, key), get(i + 1, key), get(i + 2, key), t);
      }
      out.push(st);
    }
  }
  const last = {};
  for (const key of keys) last[key] = get(stations.length - 1, key);
  out.push(last);
  return out;
}

// Sculpted non-elliptical anatomical equine loft with clean UV mapping
// UV seam lies along the bottom midline (u = 0 / 1), placing u = 0.5 dead-center on the top ridge!
function buildSculptedEquineGeo(rawStations, { radialSegs = 28, subdiv = 3, capZ = 0.014 } = {}) {
  const stations = subdiv > 1 ? interpolateStations(rawStations, subdiv) : rawStations;
  const nSt = stations.length;
  const ringStride = radialSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  // Arc-length parameterisation along stations for distortion-free hair-coat UVs
  const vCoords = [0];
  let totalLen = 0;
  for (let s = 1; s < nSt; s++) {
    const a = stations[s - 1], b = stations[s];
    const dy = ((b.yTop + b.yBot) - (a.yTop + a.yBot)) * 0.5;
    totalLen += Math.hypot(b.z - a.z, dy);
    vCoords.push(totalLen);
  }
  const invLen = totalLen > 1e-5 ? 1 / totalLen : 1;

  for (let s = 0; s < nSt; s++) {
    const st = stations[s];
    const cy = (st.yTop + st.yBot) * 0.5;
    const ry = Math.max(0.004, (st.yTop - st.yBot) * 0.5);
    const rx = Math.max(0.004, st.halfW);
    const v = vCoords[s] * invLen;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const a = -Math.PI * 0.5 + u * Math.PI * 2;
      const ca = Math.cos(a); // -1 left .. +1 right
      const sa = Math.sin(a); // -1 bottom .. +1 top

      // Start from unit circle and apply anatomical equine sculpting
      let x = ca * rx;
      let y = sa * ry;

      // 1. Shift vertical maximum-width plane (e.g. wider forehead/eyes or deep lower jowls)
      if (st.widestT) {
        const shift = 1 + st.widestT * sa * 0.24;
        x *= Math.max(0.45, shift);
      }

      // 2. Narrow muscular upper crest (for Shire neck & withers teardrop cross-section)
      if (st.crestNarrow && sa > 0) {
        x *= 1 - st.crestNarrow * Math.pow(sa, 1.55);
      }

      // 3. Flat equine forehead & sculpted nasal bridge on top (instead of a round tube)
      if (st.topFlat && sa > 0.35) {
        const t = (sa - 0.35) / 0.65;
        y -= st.topFlat * ry * t * t * 0.28;
        // Subtle angular brow/bridge edges
        x *= 1 + st.topFlat * 0.12 * Math.sin(t * Math.PI);
      }

      // 4. Sculpted lean equine cheek hollows along the sides of the nasal bridge
      if (st.cheekPinch) {
        const midBand = Math.exp(-Math.pow((sa + 0.08) / 0.42, 2));
        x *= 1 - st.cheekPinch * midBand * Math.abs(ca);
      }

      // 5. Rounded Shire cheek jowl disks on lower rear face + throat/jaw narrowing
      if (st.jowlRound && sa < 0.15) {
        const jBand = Math.exp(-Math.pow((sa + 0.42) / 0.40, 2));
        x *= 1 + st.jowlRound * jBand * 0.26;
      }

      // 6. Flared nostril wings along upper-side muzzle
      if (st.nostrilFlare) {
        const nBand = Math.exp(-Math.pow((sa - 0.12) / 0.38, 2));
        x *= 1 + st.nostrilFlare * nBand * 0.24;
      }

      // 7. Subtle intermandibular / throat groove along underside midline
      if (st.grooveBot && sa < -0.55) {
        const gBand = (-sa - 0.55) / 0.45;
        y += st.grooveBot * ry * gBand * gBand * 0.22;
      }

      positions.push(x, cy + y, st.z);
      uvs.push(u, v);
    }
  }

  for (let s = 0; s < nSt - 1; s++) {
    const row0 = s * ringStride;
    const row1 = (s + 1) * ringStride;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(row0 + j, row0 + j + 1, row1 + j + 1);
      indices.push(row0 + j, row1 + j + 1, row1 + j);
    }
  }

  // Smooth closed rear & front pole caps
  const startCenterIdx = positions.length / 3;
  const st0 = stations[0];
  positions.push(0, (st0.yTop + st0.yBot) * 0.5, st0.z - capZ);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(startCenterIdx, j + 1, j);
  }

  const endCenterIdx = positions.length / 3;
  const stL = stations[nSt - 1];
  const lastRow = (nSt - 1) * ringStride;
  positions.push(0, (stL.yTop + stL.yBot) * 0.5, stL.z + capZ);
  uvs.push(0.5, 1);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(endCenterIdx, lastRow + j, lastRow + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted curved tulip-shaped horse ear (convex outer shell + genuinely concave inner pinna!)
function buildEquineEarGeo(isInner = false, mirror = false) {
  const segsH = 12;
  const segsR = 14;
  const len = isInner ? 0.135 : 0.172;
  const dir = mirror ? -1 : 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ih = 0; ih <= segsH; ih++) {
    const t = ih / segsH; // 0 = base, 1 = tip
    // Leaf profile: narrow base, swelling across mid-ear, graceful tapered pointed tip
    const widthProfile = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.88 + (1 - t) * 0.34;
    const rx = (isInner ? 0.025 : 0.036) * widthProfile;
    const rz = (isInner ? 0.011 : 0.025) * widthProfile;
    // Subtle natural inward & forward tulip curve toward the tip (mirrored cleanly without negative scale!)
    const curveX = -dir * Math.pow(t, 2.1) * 0.020;
    const curveZ = Math.sin(t * Math.PI * 0.85) * 0.014;
    const y = t * len;

    for (let jr = 0; jr <= segsR; jr++) {
      const u = jr / segsR;
      if (isInner) {
        // Concave open front pinna trough facing +Z
        const ang = (u - 0.5) * Math.PI * 0.92;
        const x = Math.sin(ang) * rx + curveX;
        const z = -Math.cos(ang) * rz * 0.95 + rz * 0.85 + curveZ + 0.008;
        positions.push(x, y + 0.014, z);
      } else {
        // Full wrapped tulip ear shell with subtle front concavity on the +Z face
        const ang = -Math.PI * 0.5 + u * Math.PI * 2;
        let x = Math.cos(ang) * rx;
        let z = Math.sin(ang) * rz;
        if (z > 0) {
          // Carve a soft hollow into the front (+Z) face of the ear
          const hollow = Math.sin(t * Math.PI) * (z / Math.max(0.001, rz));
          z -= hollow * rz * 0.55;
        }
        positions.push(x + curveX, y, z + curveZ);
      }
      uvs.push(u, t);
    }
  }

  const stride = segsR + 1;
  for (let ih = 0; ih < segsH; ih++) {
    for (let jr = 0; jr < segsR; jr++) {
      const a = ih * stride + jr;
      const b = a + 1;
      const c = (ih + 1) * stride + jr;
      const d = c + 1;
      if (isInner) {
        indices.push(a, c, d, a, d, b);
      } else {
        indices.push(a, b, d, a, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted 3D curved tapered horsehair lock (solid closed FrontSide volume — zero thin-plane shadow acne or glints!)
function buildManeRibbonGeo(length, width, curl = 0.04, arch = 0.03) {
  const segsY = 10;
  const radialSegs = 8;
  const positions = [];
  const uvs = [];
  const indices = [];
  const stride = radialSegs + 1;

  for (let iy = 0; iy <= segsY; iy++) {
    const t = iy / segsY; // 0 = root, 1 = tapered tip
    const taper = Math.sin(Math.pow(1 - t, 0.85) * Math.PI * 0.82) * 0.80 + (1 - t) * 0.22;
    const rx = width * 0.5 * Math.max(0.03, taper);
    const rz = Math.min(0.016, width * 0.16) * Math.max(0.05, 1 - t * 0.82);
    const cx = Math.sin(t * Math.PI * 1.25) * curl * t;
    const cy = -t * length;
    const cz = Math.sin(t * Math.PI) * arch;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const a = u * Math.PI * 2;
      positions.push(cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz);
      uvs.push(u, t);
    }
  }
  for (let iy = 0; iy < segsY; iy++) {
    const r0 = iy * stride;
    const r1 = (iy + 1) * stride;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(r0 + j, r1 + j + 1, r1 + j);
      indices.push(r0 + j, r0 + j + 1, r1 + j + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Color utility: shift hex color by lightness delta (-1..+1)
function tintHex(hex, delta, warmShift = 0) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  hsl.l = clamp(hsl.l + delta, 0.03, 0.96);
  hsl.h = (hsl.h + warmShift + 1) % 1;
  hsl.s = clamp(hsl.s + (delta > 0 ? 0.03 : -0.02), 0, 0.95);
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return `#${c.getHexString()}`;
}

// Procedural 512x512 horsehair coat color + directional hair-strand bump textures
function createHorseCoatTextures(spec, isHead = false) {
  const W = 512, H = 512;
  const rand = makeRng(spec.seed + (isHead ? 7919 : 1031));

  const cCanvas = document.createElement('canvas');
  cCanvas.width = W;
  cCanvas.height = H;
  const ctx = cCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = W;
  bCanvas.height = H;
  const bCtx = bCanvas.getContext('2d');

  // 1. Rich anatomical base shading gradient (satin highlight along top u=0.5, richer underside u=0/1)
  const baseGrad = ctx.createLinearGradient(0, 0, W, 0);
  baseGrad.addColorStop(0.00, tintHex(spec.coat, -0.09));
  baseGrad.addColorStop(0.24, tintHex(spec.coat, -0.02));
  baseGrad.addColorStop(0.50, tintHex(spec.coat, +0.06, 0.005));
  baseGrad.addColorStop(0.76, tintHex(spec.coat, -0.02));
  baseGrad.addColorStop(1.00, tintHex(spec.coat, -0.09));
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  // 2. Soft organic mottling & muscle-tone depth variation
  for (let i = 0; i < 95; i++) {
    const mx = rand() * W;
    const my = rand() * H;
    const mr = 22 + rand() * 58;
    const lighter = rand() > 0.45;
    const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
    mg.addColorStop(0, lighter ? 'rgba(255,244,225,0.065)' : 'rgba(18,12,8,0.08)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Authentic Dapple-Grey Shire rings & silver-grey mottling
  if (spec.dapple) {
    const count = isHead ? 46 : 115;
    for (let i = 0; i < count; i++) {
      const dx = rand() * W;
      const dy = isHead ? rand() * H * 0.72 : rand() * H;
      const dr = (isHead ? 10 : 16) + rand() * (isHead ? 16 : 26);
      // Darker silver-grey ring with pale creamy-white centre (classic dapple-grey coat!)
      const dg = ctx.createRadialGradient(dx, dy, dr * 0.18, dx, dy, dr);
      dg.addColorStop(0.00, 'rgba(248,246,240,0.42)');
      dg.addColorStop(0.55, 'rgba(235,233,226,0.22)');
      dg.addColorStop(0.82, 'rgba(92,88,84,0.28)');
      dg.addColorStop(1.00, 'rgba(92,88,84,0.0)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.ellipse(dx, dy, dr * 1.12, dr * 0.85, (rand() - 0.5) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Head-specific velvety muzzle shading, cheek hollows & seamless painted white blaze / star
  if (isHead) {
    // Darker soft velvety muzzle transition from v = 0.66 .. 1.0 (top y=0 = poll v=0, bottom y=H = muzzle tip v=1)
    const muzGrad = ctx.createLinearGradient(0, H * 0.62, 0, H);
    muzGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
    muzGrad.addColorStop(0.48, spec.muzzle + 'b8');
    muzGrad.addColorStop(1.0, spec.muzzle + 'f2');
    ctx.fillStyle = muzGrad;
    ctx.fillRect(0, H * 0.62, W, H * 0.38);

    // Subtle shaded eye-orbit sockets & facial crest depth
    for (const side of [-1, 1]) {
      const ex = W * (0.5 + side * 0.165);
      const ey = H * 0.30;
      const eg = ctx.createRadialGradient(ex, ey, 4, ex, ey, 42);
      eg.addColorStop(0, 'rgba(18,12,8,0.22)');
      eg.addColorStop(1, 'rgba(18,12,8,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(ex, ey, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Seamless painted white Shire facial blaze or forehead star (feathered hair edges!)
    if (spec.blaze === 'full') {
      ctx.save();
      // Broad soft white forehead diamond tapering cleanly down the nasal bridge to a pink-white snip
      ctx.fillStyle = '#f2ede2';
      ctx.beginPath();
      ctx.moveTo(W * 0.50, H * 0.14);
      ctx.bezierCurveTo(W * 0.56, H * 0.22, W * 0.545, H * 0.42, W * 0.532, H * 0.62);
      ctx.bezierCurveTo(W * 0.538, H * 0.78, W * 0.552, H * 0.87, W * 0.50, H * 0.93);
      ctx.bezierCurveTo(W * 0.448, H * 0.87, W * 0.462, H * 0.78, W * 0.468, H * 0.62);
      ctx.bezierCurveTo(W * 0.455, H * 0.42, W * 0.44, H * 0.22, W * 0.50, H * 0.14);
      ctx.closePath();
      ctx.filter = 'blur(3.5px)';
      ctx.fill();
      ctx.filter = 'none';
      // Soft pink-grey velvety snip undertone at the very tip of the upper lip
      const snip = ctx.createRadialGradient(W * 0.50, H * 0.89, 2, W * 0.50, H * 0.89, 24);
      snip.addColorStop(0, 'rgba(208,168,158,0.52)');
      snip.addColorStop(1, 'rgba(208,168,158,0)');
      ctx.fillStyle = snip;
      ctx.beginPath();
      ctx.arc(W * 0.50, H * 0.89, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (spec.blaze === 'star') {
      ctx.save();
      ctx.fillStyle = '#f1ece0';
      ctx.filter = 'blur(3px)';
      ctx.beginPath();
      ctx.moveTo(W * 0.50, H * 0.16);
      ctx.lineTo(W * 0.545, H * 0.26);
      ctx.lineTo(W * 0.50, H * 0.36);
      ctx.lineTo(W * 0.455, H * 0.26);
      ctx.closePath();
      ctx.fill();
      // Small pale snip near upper lip
      ctx.beginPath();
      ctx.ellipse(W * 0.50, H * 0.86, 12, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.filter = 'none';
      ctx.restore();
    }
  } else {
    // Neck & body subtle darker shoulder/throat shading
    const neckShade = ctx.createLinearGradient(0, 0, 0, H);
    neckShade.addColorStop(0, 'rgba(20,12,8,0.14)');
    neckShade.addColorStop(0.5, 'rgba(255,244,225,0.04)');
    neckShade.addColorStop(1, 'rgba(15,10,6,0.10)');
    ctx.fillStyle = neckShade;
    ctx.fillRect(0, 0, W, H);
  }

  // 5. Thousands of fine directional sleek horsehair strands (color + aligned bump map!)
  const lightHair = tintHex(spec.coat, +0.13, 0.006);
  const darkHair = tintHex(spec.coat, -0.12);
  const midHair = tintHex(spec.coat, +0.03);
  const hairTones = [lightHair, darkHair, midHair];
  const strandCount = 12000;
  ctx.lineWidth = 1.1;
  bCtx.lineWidth = 1.1;

  for (let i = 0; i < strandCount; i++) {
    const hx = rand() * W;
    const hy = rand() * H;
    const hLen = 7 + rand() * 14;
    // Slight natural hair whorl/flow angle away from top midline
    const drift = ((hx / W) - 0.5) * 0.18 + (rand() - 0.5) * 0.16;
    const ex = hx + Math.sin(drift) * hLen;
    const ey = hy + Math.cos(drift) * hLen;

    // Preserve white blaze hair bright white so hair texture runs cleanly through the blaze too!
    const inBlaze = isHead && spec.blaze === 'full' && Math.abs(hx / W - 0.5) < 0.045 && hy > H * 0.15 && hy < H * 0.92;
    const inStar = isHead && spec.blaze === 'star' && Math.abs(hx / W - 0.5) < 0.04 && hy > H * 0.17 && hy < H * 0.35;
    if (inBlaze || inStar) {
      ctx.strokeStyle = rand() > 0.35 ? 'rgba(248,244,234,0.42)' : 'rgba(218,210,196,0.34)';
    } else {
      ctx.strokeStyle = hairTones[i % 3];
      ctx.globalAlpha = 0.20 + rand() * 0.16;
    }
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    // Matching micro-hair ridge in the bump map
    const bVal = 96 + Math.floor(rand() * 68);
    bCtx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.beginPath();
    bCtx.moveTo(hx, hy);
    bCtx.lineTo(ex, ey);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false; // v = 0 (poll/withers) maps to canvas top y = 0; v = 1 (muzzle/chest) maps to y = H!
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.flipY = false;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 4;

  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.0075,
    roughness: spec.roughness ?? 0.58,
    metalness: 0.03
  });
}

// Procedural opaque silky long horsehair strand texture (no alpha-cutout halos — tapered in 3D geometry!)
function createHorsehairMaterial(baseHex, seed) {
  const W = 256, H = 512;
  const rand = makeRng(seed);
  const cCanvas = document.createElement('canvas');
  cCanvas.width = W;
  cCanvas.height = H;
  const ctx = cCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = W;
  bCanvas.height = H;
  const bCtx = bCanvas.getContext('2d');

  // Rich base coat fill so bilinear filtering NEVER bleeds transparent white halos!
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, tintHex(baseHex, -0.06));
  bgGrad.addColorStop(0.65, baseHex);
  bgGrad.addColorStop(1, tintHex(baseHex, -0.10));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  const tones = [tintHex(baseHex, -0.14), tintHex(baseHex, -0.05), tintHex(baseHex, +0.09, 0.004), tintHex(baseHex, +0.16)];
  for (let i = 0; i < 460; i++) {
    const sx = (i / 460) * W + (rand() - 0.5) * 4;
    const sway = (rand() - 0.5) * 18;
    const lw = 1.2 + rand() * 2.2;
    ctx.strokeStyle = tones[Math.floor(rand() * tones.length)];
    ctx.globalAlpha = 0.55 + rand() * 0.35;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.bezierCurveTo(sx + sway * 0.4, H * 0.35, sx - sway * 0.3, H * 0.72, sx + sway, H);
    ctx.stroke();

    const bv = 78 + Math.floor(rand() * 104);
    bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.lineWidth = lw;
    bCtx.beginPath();
    bCtx.moveTo(sx, 0);
    bCtx.bezierCurveTo(sx + sway * 0.4, H * 0.35, sx - sway * 0.3, H * 0.72, sx + sway, H);
    bCtx.stroke();
  }
  ctx.globalAlpha = 1.0;

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.flipY = false;

  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.005,
    roughness: 0.86,
    metalness: 0.0
  });
}

// Expressive painted equine eye texture (warm dark chestnut-amber iris, horizontal pupil, glossy catchlight)
let _sharedEyeMat = null;
function getEquineEyeMaterial() {
  if (_sharedEyeMat) return _sharedEyeMat;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Subtle dark-rimmed sclera
  ctx.fillStyle = '#2d241e';
  ctx.fillRect(0, 0, 128, 128);
  // Warm dark chestnut-brown equine iris
  const ig = ctx.createRadialGradient(64, 64, 12, 64, 64, 52);
  ig.addColorStop(0.0, '#120b07');
  ig.addColorStop(0.45, '#3b2112');
  ig.addColorStop(0.82, '#5a3319');
  ig.addColorStop(1.0, '#18100c');
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fill();
  // Characteristic wide horizontal oval equine pupil
  ctx.fillStyle = '#070505';
  ctx.beginPath();
  ctx.ellipse(64, 64, 28, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  // Crisp sky catchlight reflection
  ctx.fillStyle = 'rgba(255,250,242,0.88)';
  ctx.beginPath();
  ctx.ellipse(50, 48, 8, 5, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,250,242,0.45)';
  ctx.beginPath();
  ctx.arc(76, 74, 3.2, 0, Math.PI * 2);
  ctx.fill();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  _sharedEyeMat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.08,
    metalness: 0.14
  });
  return _sharedEyeMat;
}

// Stitched dark-brown English bridle-leather texture for the stable headcollar
let _sharedLeatherMat = null;
function getBridleLeatherMaterial() {
  if (_sharedLeatherMat) return _sharedLeatherMat;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#2a150a');
  g.addColorStop(0.25, '#4b2714');
  g.addColorStop(0.55, '#593018');
  g.addColorStop(0.85, '#3b1e0f');
  g.addColorStop(1, '#241208');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 64);
  // Twin rows of waxed-linen saddle stitching along both edges
  ctx.fillStyle = 'rgba(218,194,148,0.55)';
  for (let x = 4; x < 256; x += 10) {
    ctx.fillRect(x, 8, 5, 2.5);
    ctx.fillRect(x, 53, 5, 2.5);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  _sharedLeatherMat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.48,
    metalness: 0.08
  });
  return _sharedLeatherMat;
}

// Shared sculpted anatomical Shire horse geometries (created once, reused by all 4 horses!)
let _sharedGeos = null;
function getSharedHorseGeos() {
  if (_sharedGeos) return _sharedGeos;

  // 1. Powerful Shire body standing cleanly inside the stall (z = -2.14 .. -0.36)
  //    Features rounded croup/hindquarters, slight loin dip, deep barrel, strong withers & broad chest!
  const body = buildSculptedEquineGeo([
    { z: -2.14, yTop: 1.44, yBot: 1.06, halfW: 0.19, crestNarrow: 0.10 }, // dock / rump end
    { z: -1.86, yTop: 1.60, yBot: 0.90, halfW: 0.35, topFlat: 0.12, widestT: 0.10 }, // muscular rounded Shire croup
    { z: -1.48, yTop: 1.54, yBot: 0.87, halfW: 0.34, topFlat: 0.08 }, // loin & flank
    { z: -1.10, yTop: 1.53, yBot: 0.85, halfW: 0.37, widestT: -0.08 }, // deep ribcage barrel
    { z: -0.70, yTop: 1.65, yBot: 0.88, halfW: 0.35, crestNarrow: 0.24, widestT: -0.14 }, // prominent Shire withers & deep chest
    { z: -0.44, yTop: 1.54, yBot: 0.96, halfW: 0.27, crestNarrow: 0.20, widestT: -0.22 }, // muscular pectoral chest front
    { z: -0.35, yTop: 1.38, yBot: 1.04, halfW: 0.18, widestT: -0.15 }  // chest point (safely inside z <= -0.35!)
  ], { radialSegs: 24, subdiv: 2, capZ: 0.03 });

  // 2. Proud arched Shire neck curving seamlessly out of the deep chest & withers and over the lower stable door!
  //    Starts deeply blended into the shoulder/chest (z = -0.82) to eliminate any stepped neck-chest seam.
  const neck = buildSculptedEquineGeo([
    { z: -0.82, yTop: 1.64, yBot: 0.90, halfW: 0.34, crestNarrow: 0.24, widestT: -0.14 }, // deep seamless shoulder/withers blend
    { z: -0.56, yTop: 1.66, yBot: 1.00, halfW: 0.30, crestNarrow: 0.30, widestT: -0.20 }, // muscular chest/neck transition
    { z: -0.34, yTop: 1.72, yBot: 1.18, halfW: 0.23, crestNarrow: 0.35, widestT: -0.22 }, // lower arched neck
    { z: -0.14, yTop: 1.82, yBot: 1.34, halfW: 0.18, crestNarrow: 0.38, widestT: -0.20 }, // rising cleanly over stall threshold
    { z:  0.04, yTop: 1.90, yBot: 1.48, halfW: 0.145, crestNarrow: 0.36, widestT: -0.16 }, // 24cm clear above iron crib cap!
    { z:  0.17, yTop: 1.94, yBot: 1.61, halfW: 0.118, crestNarrow: 0.30, widestT: -0.12 }, // upper crest approaching poll
    { z:  0.24, yTop: 1.92, yBot: 1.69, halfW: 0.104, crestNarrow: 0.18 }                    // poll / throatlatch seat
  ], { radialSegs: 24, subdiv: 3, capZ: 0.018 });

  // 3. Anatomically sculpted Shire horse head (in headPivot local space, poll at z=0, muzzle at z=+0.56)
  //    Broad flat forehead, deep rounded cheek jowls, lean pinched facial cheeks, subtle Shire Roman nose, flared nostrils & velvety lips!
  const head = buildSculptedEquineGeo([
    { z: -0.09, yTop: 0.048, yBot: -0.068, halfW: 0.068, topFlat: 0.10 }, // occipital poll blending cleanly into neck
    { z: -0.02, yTop: 0.096, yBot: -0.135, halfW: 0.102, jowlRound: 0.45, widestT: -0.18 }, // rear jaw/ear base
    { z:  0.05, yTop: 0.114, yBot: -0.214, halfW: 0.118, topFlat: 0.32, jowlRound: 0.85, widestT: -0.25, grooveBot: 0.35 }, // deep curved Shire jowl!
    { z:  0.13, yTop: 0.112, yBot: -0.194, halfW: 0.122, topFlat: 0.48, jowlRound: 0.55, widestT: 0.12, grooveBot: 0.35 }, // broad flat forehead & eye orbits!
    { z:  0.21, yTop: 0.092, yBot: -0.128, halfW: 0.094, topFlat: 0.42, cheekPinch: 0.30, widestT: 0.18, grooveBot: 0.25 }, // prominent facial crest tapering cleanly
    { z:  0.30, yTop: 0.078, yBot: -0.088, halfW: 0.072, topFlat: 0.38, cheekPinch: 0.36, widestT: 0.14, grooveBot: 0.18 }, // sculpted lean nasal bridge (gentle Shire arch!)
    { z:  0.39, yTop: 0.068, yBot: -0.068, halfW: 0.064, topFlat: 0.30, cheekPinch: 0.26, widestT: 0.10 }, // slender lower bridge & chin groove
    { z:  0.47, yTop: 0.064, yBot: -0.074, halfW: 0.082, topFlat: 0.16, nostrilFlare: 0.65, widestT: 0.12 }, // flared nostrils & soft muzzle swell
    { z:  0.525, yTop: 0.040, yBot: -0.068, halfW: 0.074, nostrilFlare: 0.30, widestT: 0.05 }, // sculpted upper lip & soft lower chin
    { z:  0.562, yTop: 0.006, yBot: -0.036, halfW: 0.044 } // soft rounded velvety muzzle tip
  ], { radialSegs: 28, subdiv: 3, capZ: 0.014 });

  const earOuterR = buildEquineEarGeo(false, false);
  const earInnerR = buildEquineEarGeo(true, false);
  const earOuterL = buildEquineEarGeo(false, true);
  const earInnerL = buildEquineEarGeo(true, true);

  const maneLocks = [
    buildManeRibbonGeo(0.28, 0.11, 0.025, 0.035),
    buildManeRibbonGeo(0.34, 0.12, -0.022, 0.042),
    buildManeRibbonGeo(0.24, 0.095, 0.018, 0.028)
  ];
  const forelockGeo = buildManeRibbonGeo(0.21, 0.082, 0.012, 0.022);
  const tailGeo = buildManeRibbonGeo(0.86, 0.22, 0.035, 0.055);
  const featherGeo = buildManeRibbonGeo(0.26, 0.15, 0.016, 0.032);

  _sharedGeos = { body, neck, head, earOuterR, earInnerR, earOuterL, earInnerL, maneLocks, forelockGeo, tailGeo, featherGeo };
  return _sharedGeos;
}

// Helper: fitted flat leather strap extruded along a 3D Catmull-Rom curve hugging the horse's head
function buildFittedStrap(points, width, thickness, mat, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  const segs = closed ? 32 : 16;
  const pts = curve.getPoints(segs);
  const geo = new THREE.TubeGeometry(curve, segs, width * 0.5, 6, closed);
  // Slightly flatten cross-section perpendicular to tangent so it reads like crisp bridle leather
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const radial = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    center.copy(pts[Math.min(i, pts.length - 1)]);
    for (let j = 0; j <= 6; j++) {
      const idx = i * 7 + j;
      if (idx >= pos.count) continue;
      radial.set(pos.getX(idx) - center.x, pos.getY(idx) - center.y, pos.getZ(idx) - center.z);
      // Thin slightly toward the head centerline so straps sit flat against the coat
      const n = center.clone().normalize();
      const proj = radial.dot(n);
      radial.addScaledVector(n, proj * (thickness / width - 1));
      pos.setXYZ(idx, center.x + radial.x, center.y + radial.y, center.z + radial.z);
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// Four distinct historic Princes Risborough Lion Brewery Shire dray horses
export const STABLE_HORSE_SPECS = [
  // Stall 1: Bright Chestnut Shire with flaxen-chestnut mane & white forehead star/snip
  {
    name: 'Chestnut Shire',
    coat: '#8b4820', muzzle: '#542c16', mane: '#3d1f0e', feather: '#e8e0d0',
    blaze: 'star', dapple: false, roughness: 0.56,
    baseYaw: 0.20, basePitch: 0.03, phase: 0.0, seed: 101
  },
  // Stall 2: Iconic Dapple-Grey Shire with silver dapples, velvety slate-grey muzzle & steel-grey mane
  {
    name: 'Dapple Grey Shire',
    coat: '#a6a49d', muzzle: '#4c4846', mane: '#4a4844', feather: '#dcdad4',
    blaze: 'none', dapple: true, roughness: 0.62,
    baseYaw: -0.09, basePitch: -0.02, phase: 1.7, seed: 202
  },
  // Stall 3: Rich Mahogany Bay Shire with jet-black mane/points & full white blaze
  {
    name: 'Mahogany Bay Shire',
    coat: '#5c2c14', muzzle: '#2d190f', mane: '#161311', feather: '#ede7da',
    blaze: 'full', dapple: false, roughness: 0.52,
    baseYaw: -0.22, basePitch: 0.05, phase: 3.1, seed: 303
  },
  // Stall 4: Glossy Shire Black with satin sheen & bold white facial blaze
  {
    name: 'Shire Black',
    coat: '#262220', muzzle: '#1b1817', mane: '#121010', feather: '#efeae0',
    blaze: 'full', dapple: false, roughness: 0.48,
    baseYaw: 0.14, basePitch: 0.01, phase: 4.6, seed: 404
  }
];

export function createStableHorse(spec, animatedHorses) {
  const geos = getSharedHorseGeos();
  const hGroup = new THREE.Group();
  hGroup.name = `Stable Horse — ${spec.name || 'Shire'}`;

  const bodyCoatMat = createHorseCoatTextures(spec, false);
  const headCoatMat = createHorseCoatTextures(spec, true);
  const maneMat = createHorsehairMaterial(spec.mane, spec.seed + 500);
  const featherMat = createHorsehairMaterial(spec.feather || '#ebe5d8', spec.seed + 900);
  const eyeMat = getEquineEyeMaterial();
  const leatherMat = getBridleLeatherMaterial();
  const darkNostrilMat = new THREE.MeshStandardMaterial({ color: '#1c1210', roughness: 0.55, metalness: 0.04 });
  const innerEarMat = new THREE.MeshStandardMaterial({ color: '#4c3832', roughness: 0.88, metalness: 0.0 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#24201c', roughness: 0.42, metalness: 0.08 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a648', roughness: 0.28, metalness: 0.86 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#b59d76', roughness: 0.94, metalness: 0.0 });

  // 1. Sculpted Shire body, flowing tail & articulated feathered legs standing INSIDE the stall (z <= -0.35)
  const bodyMesh = new THREE.Mesh(geos.body, bodyCoatMat);
  hGroup.add(bodyMesh);

  // Flowing Shire horsehair tail hanging from the croup dock
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 1.38, -2.14);
  for (let t = 0; t < 3; t++) {
    const tLock = new THREE.Mesh(geos.tailGeo, maneMat);
    tLock.position.set((t - 1) * 0.045, 0, -0.02 - Math.abs(t - 1) * 0.02);
    tLock.rotation.set(0.18 + t * 0.03, (t - 1) * 0.45, 0);
    tailGroup.add(tLock);
  }
  hGroup.add(tailGroup);

  // Four articulated Shire legs with muscular upper limbs, cannon bones, white Shire leg feathering & sloped hooves
  const legSpecs = [
    { x: -0.19, z: -0.58, front: true },
    { x:  0.19, z: -0.58, front: true },
    { x: -0.21, z: -1.78, front: false },
    { x:  0.21, z: -1.78, front: false }
  ];
  for (const ls of legSpecs) {
    const legG = new THREE.Group();
    legG.position.set(ls.x, 0, ls.z);
    // Muscular forearm / gaskin
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(ls.front ? 0.095 : 0.115, 0.064, 0.56, 10), bodyCoatMat);
    upper.position.set(0, 0.78, ls.front ? 0 : -0.02);
    legG.add(upper);
    // Sculpted knee / hock joint
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.066, 8, 8), bodyCoatMat);
    joint.position.set(0, 0.52, ls.front ? 0.008 : -0.03);
    legG.add(joint);
    // Lower cannon bone
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.38, 10), bodyCoatMat);
    cannon.position.set(0, 0.33, 0);
    legG.add(cannon);
    // Fetlock & iconic thick white Shire feathering cascading around the lower leg & pastern
    const fetlock = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), bodyCoatMat);
    fetlock.position.set(0, 0.15, -0.01);
    legG.add(fetlock);
    for (let f = 0; f < 4; f++) {
      const ang = (f / 4) * Math.PI * 2 + 0.4;
      const feath = new THREE.Mesh(geos.featherGeo, featherMat);
      feath.position.set(Math.sin(ang) * 0.042, 0.27, Math.cos(ang) * 0.042);
      feath.rotation.y = ang;
      feath.rotation.x = 0.16;
      legG.add(feath);
    }
    // Realistic sloped Shire hoof
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.078, 0.105, 12), hoofMat);
    hoof.position.set(0, 0.052, 0.015);
    legG.add(hoof);
    hGroup.add(legG);
  }

  // 2. Proudly arched Shire neck rising over the closed lower Dutch stable door
  const neckPivot = new THREE.Group();
  const neckMesh = new THREE.Mesh(geos.neck, bodyCoatMat);
  neckPivot.add(neckMesh);

  // Flowing multi-layered silky 3D horsehair mane cascading cleanly down the right (+X) side of the arched crest
  for (let m = 0; m < 15; m++) {
    const mt = m / 14;
    const mz = -0.52 + mt * 0.70;
    const my = 1.65 + Math.sin(mt * Math.PI * 0.62) * 0.292;
    const manePivot = new THREE.Group();
    manePivot.position.set(0.022 + (1 - mt) * 0.018, my - 0.014, mz);
    // Outward drape hugging cleanly over the right (+X) shoulder of the neck crest
    manePivot.rotation.z = 0.34 + (1 - mt) * 0.12;
    const lockGeo = geos.maneLocks[m % geos.maneLocks.length];
    const lock = new THREE.Mesh(lockGeo, maneMat);
    const scaleY = 1.04 - mt * 0.22 + ((m % 3) - 1) * 0.06;
    lock.scale.set(0.92 + (m % 2) * 0.14, scaleY, 1.0);
    lock.rotation.y = Math.PI * 0.5 + ((m % 3) - 1) * 0.08;
    markDetailNoShadow(lock);
    manePivot.add(lock);
    neckPivot.add(manePivot);
  }

  // 3. Anatomically sculpted Shire head pivoted cleanly at the poll (0, 1.84, 0.20)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.84, 0.20);
  const basePitch = 0.78 + spec.basePitch;
  headPivot.rotation.set(basePitch, spec.baseYaw, 0);
  neckPivot.add(headPivot);

  const headMesh = new THREE.Mesh(geos.head, headCoatMat);
  headPivot.add(headMesh);

  // Sculpted subtle mouth cleft & soft velvety lower lip/chin contour
  const mouthCleft = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0055, 6, 16, Math.PI * 0.92), darkNostrilMat);
  mouthCleft.position.set(0, -0.044, 0.488);
  mouthCleft.rotation.set(Math.PI * 0.52, 0, Math.PI * 0.04);
  headPivot.add(mouthCleft);

  // Recessed sculpted crescent nostrils tucked neatly into the flared nostril wings
  for (const side of [-1, 1]) {
    // Soft nostril wing rim
    const ala = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0065, 6, 12, Math.PI * 1.25), headCoatMat);
    ala.position.set(side * 0.072, 0.010, 0.478);
    ala.rotation.set(0.20, side * 1.18, side * 0.35);
    headPivot.add(ala);
    // Dark concave nostril hollow inside the wing
    const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), darkNostrilMat);
    cavity.scale.set(0.42, 0.92, 1.38);
    cavity.position.set(side * 0.069, 0.006, 0.480);
    cavity.rotation.set(0.18, side * 0.38, 0);
    headPivot.add(cavity);
  }

  // Expressive side-set glossy equine eyes seated cleanly within the sculpted orbital socket & sleek eyelids
  for (const side of [-1, 1]) {
    const eyeG = new THREE.Group();
    eyeG.position.set(side * 0.101, 0.032, 0.148);
    eyeG.rotation.y = side * 1.14; // authentic laterally angled equine gaze
    eyeG.rotation.x = 0.06;

    // Glossy painted eyeball (dark chestnut iris, horizontal pupil & catchlight)
    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 12), eyeMat);
    eyeball.scale.set(1.06, 0.86, 0.76);
    eyeball.position.set(0, 0, 0.004);
    eyeG.add(eyeball);

    // Sleek upper & lower sculpted eyelid rims wrapping smoothly over the eyeball (no protruding brow lumps!)
    const lidUp = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0048, 6, 14, Math.PI), headCoatMat);
    lidUp.position.set(0, 0.002, 0.006);
    lidUp.rotation.x = -0.32;
    eyeG.add(lidUp);
    const lidLo = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0040, 6, 14, Math.PI), headCoatMat);
    lidLo.position.set(0, -0.002, 0.006);
    lidLo.rotation.z = Math.PI;
    lidLo.rotation.x = 0.28;
    eyeG.add(lidLo);

    headPivot.add(eyeG);
  }

  // Alert sculpted curved tulip horse ears (mobile ear pivots for subtle ear pricking!)
  const ears = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.072, 0.094, 0.004);
    const earBaseRot = { x: -0.26, y: side * 0.24, z: -side * 0.22 };
    earPivot.rotation.set(earBaseRot.x, earBaseRot.y, earBaseRot.z);

    const earShell = new THREE.Mesh(side > 0 ? geos.earOuterR : geos.earOuterL, headCoatMat);
    earPivot.add(earShell);

    const earPinna = new THREE.Mesh(side > 0 ? geos.earInnerR : geos.earInnerL, innerEarMat);
    earPivot.add(earPinna);

    headPivot.add(earPivot);
    ears.push({ pivot: earPivot, side, base: earBaseRot });
  }

  // Soft tapered wispy horsehair forelock parting naturally between the ears across the forehead
  for (let f = 0; f < 4; f++) {
    const u = (f - 1.5);
    const fLock = new THREE.Mesh(geos.forelockGeo, maneMat);
    fLock.scale.set(0.62 - Math.abs(u) * 0.08, 0.82 + (f % 2) * 0.18, 1.0);
    fLock.position.set(u * 0.016, 0.106, 0.018 + Math.abs(u) * 0.004);
    fLock.rotation.set(-1.42 + (f % 2) * 0.05, u * 0.14, u * 0.08);
    markDetailNoShadow(fLock);
    headPivot.add(fLock);
  }

  // 4. Tailored stitched dark-brown English bridle-leather stable headcollar (halter) with gleaming brass rings
  //    Snugly fitted around the sculpted nasal bridge, cheeks, poll, and throatlatch (zero floating gaps!).
  const nosePts = [
    [ 0.000,  0.066, 0.365],
    [ 0.056,  0.044, 0.365],
    [ 0.068, -0.005, 0.365],
    [ 0.050, -0.056, 0.360],
    [ 0.000, -0.072, 0.356],
    [-0.050, -0.056, 0.360],
    [-0.068, -0.005, 0.365],
    [-0.056,  0.044, 0.365]
  ];
  headPivot.add(buildFittedStrap(nosePts, 0.020, 0.006, leatherMat, true));

  // Crownpiece behind the ears & throatlatch strap hugging under the jowls
  const crownPts = [
    [ 0.000,  0.100, -0.022],
    [ 0.084,  0.058, -0.010],
    [ 0.116, -0.048,  0.042],
    [ 0.094, -0.172,  0.032],
    [ 0.000, -0.200,  0.020],
    [-0.094, -0.172,  0.032],
    [-0.116, -0.048,  0.042],
    [-0.084,  0.058, -0.010]
  ];
  headPivot.add(buildFittedStrap(crownPts, 0.020, 0.006, leatherMat, true));

  // Cheekpieces hugging the sculpted facial crest down to the brass noseband rings + brass cheek buckles
  for (const side of [-1, 1]) {
    const cheekPts = [
      [side * 0.108, -0.015, 0.032],
      [side * 0.116, -0.020, 0.135],
      [side * 0.088, -0.012, 0.250],
      [side * 0.069, -0.005, 0.362]
    ];
    headPivot.add(buildFittedStrap(cheekPts, 0.019, 0.006, leatherMat, false));

    // Gleaming brass cheek ring at noseband junction
    const cheekRing = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0038, 8, 14), brassMat);
    cheekRing.rotation.y = Math.PI / 2;
    cheekRing.position.set(side * 0.071, -0.005, 0.365);
    headPivot.add(cheekRing);

    // Brass throat-junction ring & side buckle
    const jowlRing = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0035, 6, 12), brassMat);
    jowlRing.rotation.y = Math.PI / 2;
    jowlRing.position.set(side * 0.112, -0.020, 0.038);
    headPivot.add(jowlRing);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.024, 0.022), brassMat);
    buckle.position.set(side * 0.112, 0.036, 0.005);
    headPivot.add(buckle);
  }

  // Under-chin strap linking throatlatch to brass chin ring
  const gulletPts = [
    [0, -0.200, 0.025],
    [0, -0.156, 0.155],
    [0, -0.106, 0.270],
    [0, -0.074, 0.354]
  ];
  headPivot.add(buildFittedStrap(gulletPts, 0.017, 0.0055, leatherMat, false));

  const chinRing = new THREE.Mesh(new THREE.TorusGeometry(0.020, 0.0044, 8, 14), brassMat);
  chinRing.rotation.x = Math.PI / 2;
  chinRing.position.set(0, -0.084, 0.354);
  headPivot.add(chinRing);

  hGroup.add(neckPivot);

  if (animatedHorses) {
    animatedHorses.push({
      neckPivot,
      headPivot,
      ears,
      baseYaw: spec.baseYaw,
      basePitch,
      phase: spec.phase
    });
  }
  return hGroup;
}
