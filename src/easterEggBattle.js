import * as THREE from 'three';
import { breweryLocalToWorld } from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';

// =========================================================================
// SECRET EASTER EGG: "THE GREAT 1905 BREWERY RAID"
// Mercenaries storm Market Square & Lion Brewery Yard, hurling sizzling bombs
// and blowing up oak ale barrels in fireballs, shockwaves & flying staves!
// Zero cost until triggered (secret code: type "boom", Konami code, or 5x title click).
// =========================================================================

// Open navigable waypoint network (Market Square ring around Market House + Brewery Yard!)
const MARKET_RING = [
  [-11.5,  -4.0], // 0: NW Square (Post Office / W. M. Harris)
  [ -4.5,  -8.5], // 1: North of Market House
  [  3.5, -13.5], // 2: Commercial Hotel corner
  [  8.5, -15.5], // 3: Duke St mouth
  [ 10.5,  -8.0], // 4: Manager's Residence / Lion Arch approach
  [ 11.5,  -2.0], // 5: Outside Lion Arch & Brewery Cottages
  [ 12.5,   5.5], // 6: East Square
  [ 10.0,  12.5], // 7: SE Square (High St mouth)
  [  2.0,  14.5], // 8: South Square (Fish & Chips)
  [ -6.5,  15.0], // 9: South Square (Whiteleaf)
  [-14.5,  13.0], // 10: SW Square (Town Farm / Old Vicarage)
  [-15.0,   4.0]  // 11: West of Market House
];

function buildBreweryWaypoints() {
  return [4, 14, 24, 34, 44].map((lx) => {
    const p = breweryLocalToWorld(lx, 0);
    return [p.x, p.z];
  });
}

// Barrel spawn spots across open Market Square & Lion Brewery Yard (guaranteed clear of buildings!)
function buildBarrelSpots() {
  const sq = [
    [  7.0,  10.0],
    [  1.5,  11.5],
    [ -4.5,  12.0],
    [-10.5,  10.5],
    [  9.2,   2.5],
    [  8.8,  -4.5],
    [  5.0, -10.0],
    [ -1.0,  -9.0],
    [ -9.0,  -5.5],
    [-12.5,   3.0],
    [ 11.5,   8.5],
    [  6.0,   6.0],
    [ -1.5,  14.0],
    [  7.5, -13.0]
  ];
  const yard = [6, 12, 19, 27, 35, 42].map((lx, i) => {
    const p = breweryLocalToWorld(lx, (i % 2 === 0 ? 1 : -1) * 1.9);
    return [p.x, p.z];
  });
  return [...sq, ...yard];
}

// Lightweight procedural Web Audio synthesizer (explosions, musket cracks, fuse sizzle)
function createBattleAudio() {
  let ctx = null;
  let noiseBuf = null;
  let muted = false;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = ctx.sampleRate * 1.4;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function gainForDist(dist) {
    return Math.max(0.05, Math.min(1.0, 14 / (10 + dist * 0.65)));
  }

  function playBoom(dist) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const vol = gainForDist(dist) * 0.46;

    // 1. Sharp initial gunpowder detonation crack (transient snap)
    const crack = c.createBufferSource();
    crack.buffer = noiseBuf;
    const cFlt = c.createBiquadFilter();
    cFlt.type = 'bandpass';
    cFlt.frequency.setValueAtTime(2200, now);
    cFlt.Q.value = 0.7;
    const cg = c.createGain();
    cg.gain.setValueAtTime(vol * 1.15, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    crack.connect(cFlt).connect(cg).connect(c.destination);
    crack.start(now);
    crack.stop(now + 0.085);

    // 2. Deep chest-thump sub-bass blast wave (84 Hz -> 20 Hz)
    const osc = c.createOscillator();
    const oscG = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(84 + Math.random() * 14, now);
    osc.frequency.exponentialRampToValueAtTime(20, now + 0.52);
    oscG.gain.setValueAtTime(vol * 1.35, now);
    oscG.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    osc.connect(oscG).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.72);

    // 3. Rolling black-powder blast roar & Market Square echo tail
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(1650, now);
    flt.frequency.exponentialRampToValueAtTime(115, now + 1.15);
    const ng = c.createGain();
    ng.gain.setValueAtTime(vol * 0.98, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.28);
    src.connect(flt).connect(ng).connect(c.destination);
    src.start(now);
    src.stop(now + 1.32);
  }

  function playMusket(dist) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const vol = gainForDist(dist) * 0.16;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1100 + Math.random() * 450, now);
    flt.Q.value = 1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(flt).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + 0.18);
  }

  function playFuse(dist) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const vol = gainForDist(dist) * 0.06;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.setValueAtTime(3600, now);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(flt).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + 0.58);
  }

  return {
    playBoom,
    playMusket,
    playFuse,
    dispose() {
      muted = true;
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    }
  };
}

// Deterministic fast PRNG for reproducible procedural PBR fabrics, skin & leather
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function registerTex(canvas, isColor, textures, repX = 1, repY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  if (repX !== 1 || repY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = 4;
  textures.push(tex);
  return tex;
}

// Procedural heavy Edwardian Melton wool / serge coat PBR (albedo + weave/fold bump + roughness)
function createWoolPBR(baseRGB, darkRGB, dustRGB, seed, textures) {
  const rand = makeRng(seed);
  const W = 256, H = 256;
  const [ac, actx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);
  const [rc, rctx] = makeCanvas(W, H);

  actx.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
  actx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#d6d6d6'; // matte heavy wool ~0.84 roughness
  rctx.fillRect(0, 0, W, H);

  // Diagonal Melton twill weave & subtle mottled wool fibers
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      const twill = ((x + y) & 6) === 0 ? 1 : (((x + y) & 6) === 2 ? -1 : 0);
      const grain = (rand() - 0.5) * 14 + twill * 6;
      const r = Math.max(0, Math.min(255, Math.round(baseRGB[0] + grain)));
      const g = Math.max(0, Math.min(255, Math.round(baseRGB[1] + grain)));
      const b = Math.max(0, Math.min(255, Math.round(baseRGB[2] + grain)));
      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x, y, 2, 2);

      const bv = Math.max(0, Math.min(255, Math.round(128 + twill * 22 + (rand() - 0.5) * 18)));
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 2);
    }
  }

  // Soft vertical drapery folds & natural fabric creasing
  for (let i = 0; i < 14; i++) {
    const fx = rand() * W;
    const fw = 12 + rand() * 26;
    const grad = actx.createLinearGradient(fx - fw, 0, fx + fw, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},${0.18 + rand() * 0.14})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = grad;
    actx.fillRect(fx - fw, 0, fw * 2, H);

    const bgrad = bctx.createLinearGradient(fx - fw, 0, fx + fw, 0);
    bgrad.addColorStop(0, 'rgba(128,128,128,0)');
    bgrad.addColorStop(0.45, 'rgba(84,84,84,0.45)');
    bgrad.addColorStop(0.75, 'rgba(176,176,176,0.35)');
    bgrad.addColorStop(1, 'rgba(128,128,128,0)');
    bctx.fillStyle = bgrad;
    bctx.fillRect(fx - fw, 0, fw * 2, H);
  }

  // Road dust / gunpowder soot weathering near lower hem & random wear spots
  const hemGrad = actx.createLinearGradient(0, H * 0.65, 0, H);
  hemGrad.addColorStop(0, 'rgba(0,0,0,0)');
  hemGrad.addColorStop(1, `rgba(${dustRGB[0]},${dustRGB[1]},${dustRGB[2]},0.36)`);
  actx.fillStyle = hemGrad;
  actx.fillRect(0, H * 0.65, W, H * 0.35);

  for (let i = 0; i < 38; i++) {
    const sx = rand() * W, sy = rand() * H, sr = 6 + rand() * 20;
    const sg = actx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    sg.addColorStop(0, `rgba(${dustRGB[0]},${dustRGB[1]},${dustRGB[2]},${0.06 + rand() * 0.12})`);
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = sg;
    actx.beginPath();
    actx.arc(sx, sy, sr, 0, Math.PI * 2);
    actx.fill();

    const rv = Math.round(205 + rand() * 42);
    rctx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rctx.beginPath();
    rctx.arc(sx, sy, sr, 0, Math.PI * 2);
    rctx.fill();
  }

  // Subtle tailored vertical seam stitching lines
  actx.strokeStyle = `rgba(${darkRGB[0]},${darkRGB[1]},${darkRGB[2]},0.45)`;
  actx.setLineDash([4, 3]);
  actx.lineWidth = 1.2;
  for (const sx of [64, 192]) {
    actx.beginPath();
    actx.moveTo(sx, 0);
    actx.lineTo(sx, H);
    actx.stroke();
  }

  return {
    map: registerTex(ac, true, textures),
    bumpMap: registerTex(bc, false, textures),
    roughnessMap: registerTex(rc, false, textures)
  };
}

// Procedural wrapped woollen Edwardian puttees (spiralling overlapping cloth bands)
function createPutteePBR(baseRGB, seed, textures) {
  const rand = makeRng(seed);
  const W = 256, H = 256;
  const [ac, actx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);

  actx.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
  actx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, W, H);

  // Diagonal wrapped wool strips
  const bands = 9;
  const bh = H / bands;
  for (let i = -2; i <= bands + 2; i++) {
    const y0 = i * bh;
    const tone = (rand() - 0.5) * 14;
    const r = Math.max(0, Math.min(255, Math.round(baseRGB[0] + tone)));
    const g = Math.max(0, Math.min(255, Math.round(baseRGB[1] + tone)));
    const b = Math.max(0, Math.min(255, Math.round(baseRGB[2] + tone)));
    actx.fillStyle = `rgb(${r},${g},${b})`;
    actx.beginPath();
    actx.moveTo(0, y0);
    actx.lineTo(W, y0 + bh * 0.65);
    actx.lineTo(W, y0 + bh * 1.65);
    actx.lineTo(0, y0 + bh);
    actx.closePath();
    actx.fill();

    // Crisp overlap shadow between bandage turns
    actx.strokeStyle = 'rgba(18,14,10,0.58)';
    actx.lineWidth = 3.2;
    actx.beginPath();
    actx.moveTo(0, y0 + bh);
    actx.lineTo(W, y0 + bh * 1.65);
    actx.stroke();

    bctx.strokeStyle = '#222222';
    bctx.lineWidth = 4.5;
    bctx.beginPath();
    bctx.moveTo(0, y0 + bh);
    bctx.lineTo(W, y0 + bh * 1.65);
    bctx.stroke();

    bctx.strokeStyle = '#d4d4d4';
    bctx.lineWidth = 2.0;
    bctx.beginPath();
    bctx.moveTo(0, y0 + bh - 3);
    bctx.lineTo(W, y0 + bh * 1.65 - 3);
    bctx.stroke();
  }

  // Fine cloth grain & lower mud dust
  for (let i = 0; i < 1800; i++) {
    const x = rand() * W, y = rand() * H;
    const v = rand() > 0.5 ? 'rgba(255,248,235,0.06)' : 'rgba(15,12,8,0.08)';
    actx.fillStyle = v;
    actx.fillRect(x, y, 2, 2);
  }
  const mud = actx.createLinearGradient(0, H * 0.55, 0, H);
  mud.addColorStop(0, 'rgba(62,50,36,0)');
  mud.addColorStop(1, 'rgba(54,43,31,0.48)');
  actx.fillStyle = mud;
  actx.fillRect(0, H * 0.55, W, H * 0.45);

  return {
    map: registerTex(ac, true, textures),
    bumpMap: registerTex(bc, false, textures)
  };
}

// Procedural pebbled saddle leather & scuffed hobnail boot leather PBR
function createLeatherPBR(baseRGB, scuffRGB, seed, textures) {
  const rand = makeRng(seed);
  const W = 256, H = 256;
  const [ac, actx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);
  const [rc, rctx] = makeCanvas(W, H);

  actx.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
  actx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#8c8c8c'; // oiled leather sheen ~0.55
  rctx.fillRect(0, 0, W, H);

  // Natural pebbled leather grain cells
  for (let i = 0; i < 2400; i++) {
    const x = rand() * W, y = rand() * H;
    const rad = 1.1 + rand() * 2.1;
    const d = (rand() - 0.5) * 18;
    actx.fillStyle = `rgb(${Math.max(0, Math.min(255, baseRGB[0] + d))},${Math.max(0, Math.min(255, baseRGB[1] + d))},${Math.max(0, Math.min(255, baseRGB[2] + d))})`;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();

    const bv = Math.round(115 + rand() * 50);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.beginPath();
    bctx.arc(x, y, rad, 0, Math.PI * 2);
    bctx.fill();
  }

  // Worn edge creases & scuffed highlights
  for (let i = 0; i < 28; i++) {
    const x0 = rand() * W, y0 = rand() * H;
    const len = 14 + rand() * 38;
    const ang = rand() * Math.PI * 2;
    actx.strokeStyle = `rgba(${scuffRGB[0]},${scuffRGB[1]},${scuffRGB[2]},${0.18 + rand() * 0.22})`;
    actx.lineWidth = 1 + rand() * 1.8;
    actx.beginPath();
    actx.moveTo(x0, y0);
    actx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    actx.stroke();

    rctx.strokeStyle = 'rgba(190,190,190,0.35)';
    rctx.lineWidth = 2;
    rctx.beginPath();
    rctx.moveTo(x0, y0);
    rctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    rctx.stroke();
  }

  return {
    map: registerTex(ac, true, textures),
    bumpMap: registerTex(bc, false, textures),
    roughnessMap: registerTex(rc, false, textures)
  };
}

// Procedural oiled English walnut gunstock texture
function createWalnutPBR(textures) {
  const rand = makeRng(9041);
  const W = 256, H = 128;
  const [ac, actx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);

  actx.fillStyle = '#472816';
  actx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);

  for (let y = 0; y < H; y++) {
    const wave = Math.sin(y * 0.24) * 12 + Math.sin(y * 0.07) * 8;
    const r = Math.max(22, Math.min(115, Math.round(68 + wave + (rand() - 0.5) * 8)));
    const g = Math.max(12, Math.min(72, Math.round(38 + wave * 0.55 + (rand() - 0.5) * 6)));
    const b = Math.max(7, Math.min(44, Math.round(21 + wave * 0.32 + (rand() - 0.5) * 4)));
    actx.fillStyle = `rgb(${r},${g},${b})`;
    actx.fillRect(0, y, W, 1);

    const bv = Math.round(128 + wave * 1.4);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, W, 1);
  }
  for (let i = 0; i < 65; i++) {
    const y = rand() * H;
    actx.strokeStyle = `rgba(26,13,6,${0.18 + rand() * 0.25})`;
    actx.lineWidth = 0.8 + rand() * 1.2;
    actx.beginPath();
    actx.moveTo(0, y);
    actx.bezierCurveTo(W * 0.33, y + (rand() - 0.5) * 8, W * 0.66, y + (rand() - 0.5) * 8, W, y);
    actx.stroke();
  }
  return {
    map: registerTex(ac, true, textures),
    bumpMap: registerTex(bc, false, textures)
  };
}

// High-detail procedural weathered Edwardian human face PBR (512x256 equirectangular: +Z front at u=0.5)
function createFacePBR(variant, textures) {
  const palettes = [
    { skin: [204, 154, 126], blush: [176, 102, 86], hair: '#2c1e15', iris: '#4e6372', stubble: 0.48, age: 0.55, seed: 1101 },
    { skin: [188, 138, 108], blush: [162, 94, 76],  hair: '#1c1714', iris: '#4a3524', stubble: 0.62, age: 0.75, seed: 2207 },
    { skin: [212, 166, 138], blush: [184, 110, 92], hair: '#4a3423', iris: '#4d6048', stubble: 0.38, age: 0.45, seed: 3313 }
  ];
  const p = palettes[variant % palettes.length];
  const rand = makeRng(p.seed);
  const W = 512, H = 256;
  const [ac, actx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);
  const [rc, rctx] = makeCanvas(W, H);

  // Base warm human skin tone with subtle vertical lighting gradient (forehead warm, under-jaw shaded)
  const bg = actx.createLinearGradient(0, 50, 0, H);
  bg.addColorStop(0, `rgb(${p.skin[0] + 6},${p.skin[1] + 4},${p.skin[2] + 2})`);
  bg.addColorStop(0.58, `rgb(${p.skin[0]},${p.skin[1]},${p.skin[2]})`);
  bg.addColorStop(0.84, `rgb(${p.skin[0] - 26},${p.skin[1] - 24},${p.skin[2] - 20})`);
  bg.addColorStop(1, `rgb(${p.skin[0] - 46},${p.skin[1] - 42},${p.skin[2] - 36})`);
  actx.fillStyle = bg;
  actx.fillRect(0, 0, W, H);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#b4b4b4'; // natural skin ~0.70 roughness
  rctx.fillRect(0, 0, W, H);

  // Natural skin micro-mottling, pores, sun-weathered freckles & capillary warmth
  for (let i = 0; i < 3200; i++) {
    const x = rand() * W, y = 62 + rand() * 175;
    const warm = rand() > 0.5;
    actx.fillStyle = warm
      ? `rgba(${p.blush[0]},${p.blush[1]},${p.blush[2]},${0.03 + rand() * 0.05})`
      : `rgba(${p.skin[0] - 34},${p.skin[1] - 28},${p.skin[2] - 24},${0.03 + rand() * 0.05})`;
    actx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 2);

    const bv = Math.round(118 + rand() * 20);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  const cx = W * 0.5; // Front center (+Z)

  // Vascular warmth on cheekbones, nose bridge & ears
  for (const [bx, by, br, alpha] of [
    [cx - 38, 144, 26, 0.22],
    [cx + 38, 144, 26, 0.22],
    [cx, 138, 18, 0.16],
    [cx, 102, 42, 0.08]
  ]) {
    const rg = actx.createRadialGradient(bx, by, 2, bx, by, br);
    rg.addColorStop(0, `rgba(${p.blush[0]},${p.blush[1]},${p.blush[2]},${alpha})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = rg;
    actx.beginPath();
    actx.arc(bx, by, br, 0, Math.PI * 2);
    actx.fill();
  }

  // Slight natural skin oil sheen on forehead, nose bridge & cheekbones (lower roughness)
  for (const [rx, ry, rr] of [[cx, 98, 28], [cx, 134, 14], [cx - 34, 140, 18], [cx + 34, 140, 18]]) {
    const rgrad = rctx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    rgrad.addColorStop(0, 'rgba(115,115,115,0.65)');
    rgrad.addColorStop(1, 'rgba(180,180,180,0)');
    rctx.fillStyle = rgrad;
    rctx.beginPath();
    rctx.arc(rx, ry, rr, 0, Math.PI * 2);
    rctx.fill();
  }

  // Hair covering crown, back of head (u < 0.30 and u > 0.70) & sideburns
  actx.fillStyle = p.hair;
  actx.fillRect(0, 0, W, 76);
  // Natural uneven hairline across forehead
  for (let x = 0; x < W; x += 4) {
    const distFront = Math.abs(x - cx);
    const drop = distFront < 92 ? (74 + (distFront / 92) * 18) : (164 + Math.sin(x * 0.08) * 6);
    actx.fillRect(x, 68, 5, drop - 68);
  }
  // Sideburns framing cheeks
  for (const side of [-1, 1]) {
    const sx = cx + side * 88;
    actx.fillStyle = p.hair;
    actx.beginPath();
    actx.ellipse(sx, 132, 14, 30, side * 0.1, 0, Math.PI * 2);
    actx.fill();
  }
  // Hair strand texture
  for (let i = 0; i < 650; i++) {
    const hx = rand() * W;
    const distF = Math.abs(hx - cx);
    const maxY = distF < 92 ? 84 : 162;
    const hy = rand() * maxY;
    actx.strokeStyle = rand() > 0.72 ? 'rgba(130,112,96,0.28)' : 'rgba(12,8,6,0.35)';
    actx.lineWidth = 1.1;
    actx.beginPath();
    actx.moveTo(hx, hy);
    actx.lineTo(hx + (rand() - 0.5) * 4, hy + 10 + rand() * 14);
    actx.stroke();
  }

  // Heavy brow-socket & orbital shading for dramatic realistic depth
  for (const side of [-1, 1]) {
    const ex = cx + side * 26.5;
    const ey = 121;
    const og = actx.createRadialGradient(ex, ey, 3, ex, ey, 21);
    og.addColorStop(0, 'rgba(66,38,28,0.44)');
    og.addColorStop(0.65, 'rgba(92,56,42,0.18)');
    og.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = og;
    actx.beginPath();
    actx.ellipse(ex, ey, 22, 14, 0, 0, Math.PI * 2);
    actx.fill();

    // Sclera (almond-shaped realistic eye white, slightly shaded at corners)
    actx.save();
    actx.beginPath();
    actx.moveTo(ex - 11.5, ey + 0.5);
    actx.quadraticCurveTo(ex, ey - 7.5, ex + 11.5, ey + 0.5);
    actx.quadraticCurveTo(ex, ey + 6.0, ex - 11.5, ey + 0.5);
    actx.closePath();
    actx.fillStyle = '#ddd6cc';
    actx.fill();
    actx.clip();

    // Subtle upper eyelid cast shadow across sclera
    actx.fillStyle = 'rgba(42,26,20,0.32)';
    actx.fillRect(ex - 13, ey - 8, 26, 5.5);

    // Iris + limbal ring + crisp pupil + specular catchlight
    const ix = ex - side * 0.6;
    const iy = ey - 0.2;
    actx.fillStyle = '#1c1e22';
    actx.beginPath();
    actx.arc(ix, iy, 5.2, 0, Math.PI * 2);
    actx.fill();

    actx.fillStyle = p.iris;
    actx.beginPath();
    actx.arc(ix, iy, 4.3, 0, Math.PI * 2);
    actx.fill();

    actx.fillStyle = '#0c0b0d';
    actx.beginPath();
    actx.arc(ix, iy, 2.2, 0, Math.PI * 2);
    actx.fill();

    actx.fillStyle = 'rgba(255,252,245,0.85)';
    actx.beginPath();
    actx.arc(ix + 1.4, iy - 1.5, 1.0, 0, Math.PI * 2);
    actx.fill();
    actx.restore();

    // Upper lash line & eyelid crease
    actx.strokeStyle = '#241610';
    actx.lineWidth = 2.0;
    actx.beginPath();
    actx.moveTo(ex - 12, ey + 0.5);
    actx.quadraticCurveTo(ex, ey - 7.8, ex + 12, ey + 0.5);
    actx.stroke();

    actx.strokeStyle = 'rgba(84,48,36,0.52)';
    actx.lineWidth = 1.1;
    actx.beginPath();
    actx.moveTo(ex - 11, ey - 4.5);
    actx.quadraticCurveTo(ex, ey - 10.5, ex + 11, ey - 4.5);
    actx.stroke();

    // Lower lid rim & weathered crow's feet
    actx.strokeStyle = 'rgba(104,64,50,0.42)';
    actx.lineWidth = 1.0;
    actx.beginPath();
    actx.moveTo(ex - 10, ey + 2.5);
    actx.quadraticCurveTo(ex, ey + 6.8, ex + 10, ey + 2.5);
    actx.stroke();

    // Textured Edwardian furrowed eyebrows (individual hair strokes!)
    actx.strokeStyle = p.hair;
    for (let k = -13; k <= 13; k += 1.6) {
      const bx0 = ex + k;
      const arch = -Math.cos((k / 14) * Math.PI * 0.5) * 3.8 + (side * k < 0 ? 1.8 : -0.4);
      const by0 = 109 + arch;
      actx.lineWidth = 1.6;
      actx.beginPath();
      actx.moveTo(bx0, by0 + 2.4);
      actx.lineTo(bx0 + side * 3.2, by0 - 2.2);
      actx.stroke();
    }
  }

  // Forehead expression wrinkles & glabella furrow
  actx.strokeStyle = `rgba(98,58,42,${0.22 * p.age})`;
  bctx.strokeStyle = 'rgba(72,72,72,0.55)';
  actx.lineWidth = 1.3;
  bctx.lineWidth = 1.8;
  for (const wy of [90, 96]) {
    actx.beginPath();
    actx.moveTo(cx - 28, wy);
    actx.quadraticCurveTo(cx, wy - 2.5, cx + 28, wy);
    actx.stroke();
    bctx.beginPath();
    bctx.moveTo(cx - 28, wy);
    bctx.quadraticCurveTo(cx, wy - 2.5, cx + 28, wy);
    bctx.stroke();
  }

  // Nose bridge highlight & subtle nostril shadows (aligned with 3D sculpted nose!)
  const ng = actx.createLinearGradient(cx - 10, 122, cx + 10, 122);
  ng.addColorStop(0, 'rgba(84,48,34,0.22)');
  ng.addColorStop(0.5, 'rgba(242,208,186,0.22)');
  ng.addColorStop(1, 'rgba(84,48,34,0.22)');
  actx.fillStyle = ng;
  actx.fillRect(cx - 10, 120, 20, 26);

  // Nasolabial smile/scowl folds
  actx.strokeStyle = `rgba(94,54,40,${0.32 * p.age})`;
  actx.lineWidth = 1.8;
  for (const side of [-1, 1]) {
    actx.beginPath();
    actx.moveTo(cx + side * 12, 144);
    actx.quadraticCurveTo(cx + side * 24, 158, cx + side * 20, 174);
    actx.stroke();
  }

  // Weathered jaw & chin beard stubble (dense organic micro-dots!)
  const stubbleDots = Math.round(1900 * p.stubble);
  for (let i = 0; i < stubbleDots; i++) {
    const a = (rand() - 0.5) * 2.0; // -1..1 across jaw width
    const sx = cx + a * 68;
    const minY = 152 + Math.abs(a) * 10;
    const maxY = 208 - Math.abs(a) * 18;
    const sy = minY + rand() * (maxY - minY);
    // Keep lip area clear of stubble
    if (Math.abs(sx - cx) < 16 && sy > 162 && sy < 174) continue;
    actx.fillStyle = rand() > 0.25 ? 'rgba(34,26,22,0.38)' : 'rgba(130,122,114,0.26)';
    actx.fillRect(sx, sy, 1.5, 1.5);
    bctx.fillStyle = 'rgba(165,165,165,0.45)';
    bctx.fillRect(sx, sy, 1.5, 1.5);
  }

  // Realistic weathered mouth & lips
  actx.fillStyle = 'rgba(138,76,68,0.62)';
  actx.beginPath();
  actx.moveTo(cx - 17, 168);
  actx.quadraticCurveTo(cx - 6, 163.5, cx, 165.2);
  actx.quadraticCurveTo(cx + 6, 163.5, cx + 17, 168);
  actx.quadraticCurveTo(cx, 174.5, cx - 17, 168);
  actx.fill();

  // Firm mouth parting line
  actx.strokeStyle = 'rgba(62,28,24,0.82)';
  actx.lineWidth = 1.7;
  actx.beginPath();
  actx.moveTo(cx - 17, 168);
  actx.quadraticCurveTo(cx, 169.4, cx + 17, 168);
  actx.stroke();

  // Subtle lower-lip highlight & chin shadow
  actx.fillStyle = 'rgba(222,166,144,0.28)';
  actx.beginPath();
  actx.ellipse(cx, 171.2, 10, 2.2, 0, 0, Math.PI * 2);
  actx.fill();

  return {
    map: registerTex(ac, true, textures),
    bumpMap: registerTex(bc, false, textures),
    roughnessMap: registerTex(rc, false, textures)
  };
}

// Procedural weathered skin PBR for neck, nose & ears (matches face complexion, never flat plastic!)
function createSkinDetailPBR(baseRGB, seed, textures) {
  const rand = makeRng(seed);
  const W = 128, H = 128;
  const [ac, actx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);
  actx.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
  actx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 1200; i++) {
    const x = rand() * W, y = rand() * H;
    const d = (rand() - 0.5) * 20;
    actx.fillStyle = `rgb(${Math.max(0, Math.min(255, baseRGB[0] + d))},${Math.max(0, Math.min(255, baseRGB[1] + d * 0.85))},${Math.max(0, Math.min(255, baseRGB[2] + d * 0.75))})`;
    actx.fillRect(x, y, 2, 2);
    const bv = Math.round(118 + rand() * 20);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }
  return {
    map: registerTex(ac, true, textures),
    bumpMap: registerTex(bc, false, textures)
  };
}

// Procedural lace-up hobnail boot leather PBR (criss-cross laces, brass eyelets, toe cap seam & mud welt!)
function createBootLeatherPBR(seed, textures) {
  const rand = makeRng(seed);
  const W = 256, H = 256;
  const [ac, actx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);
  const [rc, rctx] = makeCanvas(W, H);

  actx.fillStyle = '#241e1a';
  actx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#868686';
  rctx.fillRect(0, 0, W, H);

  // Scuffed pebble leather grain
  for (let i = 0; i < 1800; i++) {
    const x = rand() * W, y = rand() * H;
    const d = (rand() - 0.5) * 16;
    actx.fillStyle = `rgb(${36 + d},${30 + d},${26 + d})`;
    actx.fillRect(x, y, 2, 2);
    const bv = Math.round(118 + rand() * 26);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Front lace-up placket & brass eyelets centered at u = 0.5 (x = 128) in upper half
  actx.fillStyle = '#181412';
  actx.fillRect(114, 18, 28, 128);
  for (let row = 0; row < 6; row++) {
    const ly = 30 + row * 19;
    // Brass eyelets
    for (const ex of [118, 138]) {
      actx.fillStyle = '#9c7c3c';
      actx.beginPath();
      actx.arc(ex, ly, 3.0, 0, Math.PI * 2);
      actx.fill();
    }
    // Criss-cross waxed cotton laces
    actx.strokeStyle = '#3c3026';
    actx.lineWidth = 2.6;
    bctx.strokeStyle = '#dcdcdc';
    bctx.lineWidth = 3.0;
    actx.beginPath();
    actx.moveTo(118, ly);
    actx.lineTo(138, ly + 10);
    actx.moveTo(138, ly);
    actx.lineTo(118, ly + 10);
    actx.stroke();
    bctx.beginPath();
    bctx.moveTo(118, ly);
    bctx.lineTo(138, ly + 10);
    bctx.stroke();
  }

  // Stitched toe-cap seam & dusty/muddy sole welt near bottom
  actx.strokeStyle = '#4c3e32';
  actx.setLineDash([4, 3]);
  actx.lineWidth = 1.6;
  actx.beginPath();
  actx.moveTo(0, 168);
  actx.lineTo(W, 168);
  actx.stroke();
  actx.setLineDash([]);

  const mud = actx.createLinearGradient(0, 198, 0, H);
  mud.addColorStop(0, 'rgba(68,54,38,0)');
  mud.addColorStop(0.55, 'rgba(64,52,38,0.45)');
  mud.addColorStop(1, 'rgba(34,28,22,0.85)');
  actx.fillStyle = mud;
  actx.fillRect(0, 198, W, H - 198);

  const rmud = rctx.createLinearGradient(0, 198, 0, H);
  rmud.addColorStop(0, 'rgba(215,215,215,0)');
  rmud.addColorStop(1, 'rgba(230,230,230,0.85)');
  rctx.fillStyle = rmud;
  rctx.fillRect(0, 198, W, H - 198);

  return {
    map: registerTex(ac, true, textures),
    bumpMap: registerTex(bc, false, textures),
    roughnessMap: registerTex(rc, false, textures)
  };
}

// =========================================================================
// PHOTOREALISTIC GUNPOWDER KEG PBR & VOLUMETRIC EXPLOSION SPRITE TEXTURES
// =========================================================================

// Procedural 512x256 weathered oak gunpowder cask PBR (individual wood-grain staves, iron hoop stains, stenciled typography)
function createPowderKegPBR(textures) {
  const rand = makeRng(8842);
  const W = 512, H = 256;
  const [ac, actx] = makeCanvas(W, H);
  const [bc, bctx] = makeCanvas(W, H);
  const [rc, rctx] = makeCanvas(W, H);

  actx.fillStyle = '#5a3b22';
  actx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#848484';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, W, H);

  // 20 individual coopered oak staves with natural wood grain, knots & dark stave joints
  const staves = 20;
  const sw = W / staves;
  for (let i = 0; i < staves; i++) {
    const x0 = i * sw;
    const tone = (rand() - 0.5) * 26;
    const r = Math.max(48, Math.min(138, Math.round(92 + tone)));
    const g = Math.max(30, Math.min(96, Math.round(61 + tone * 0.72)));
    const b = Math.max(16, Math.min(60, Math.round(35 + tone * 0.45)));
    actx.fillStyle = `rgb(${r},${g},${b})`;
    actx.fillRect(x0, 0, sw - 1.5, H);

    // Fine vertical oak wood grain fibers along each stave
    for (let s = 0; s < 14; s++) {
      const gx = x0 + 2 + rand() * (sw - 4);
      actx.strokeStyle = rand() > 0.45 ? 'rgba(34,20,10,0.22)' : 'rgba(148,108,68,0.16)';
      actx.lineWidth = 0.8 + rand() * 1.1;
      actx.beginPath();
      actx.moveTo(gx, 0);
      actx.bezierCurveTo(gx + (rand() - 0.5) * 3, H * 0.33, gx + (rand() - 0.5) * 3, H * 0.66, gx, H);
      actx.stroke();

      bctx.strokeStyle = rand() > 0.5 ? 'rgba(165,165,165,0.26)' : 'rgba(95,95,95,0.26)';
      bctx.lineWidth = 1.0;
      bctx.beginPath();
      bctx.moveTo(gx, 0);
      bctx.lineTo(gx, H);
      bctx.stroke();
    }

    // Crisp recessed dark stave joint seam
    actx.fillStyle = '#1f1209';
    actx.fillRect(x0 + sw - 2.2, 0, 2.2, H);
    bctx.fillStyle = '#1a1a1a';
    bctx.fillRect(x0 + sw - 2.5, 0, 2.5, H);
  }

  // Dark weathered end-chime moisture & rusty iron stain bands where hoops sit
  for (const hy of [26, 78, 178, 230]) {
    const hg = actx.createLinearGradient(0, hy - 14, 0, hy + 18);
    hg.addColorStop(0, 'rgba(38,24,14,0)');
    hg.addColorStop(0.5, 'rgba(32,18,10,0.52)');
    hg.addColorStop(1, 'rgba(68,36,16,0)');
    actx.fillStyle = hg;
    actx.fillRect(0, hy - 14, W, 32);
  }
  const dampBot = actx.createLinearGradient(0, H * 0.72, 0, H);
  dampBot.addColorStop(0, 'rgba(24,18,12,0)');
  dampBot.addColorStop(1, 'rgba(24,18,12,0.58)');
  actx.fillStyle = dampBot;
  actx.fillRect(0, H * 0.72, W, H * 0.28);

  // Distressed period stenciled gunpowder markings (both sides of keg: weathered dark crimson & charcoal stencil)
  for (const cx of [128, 384]) {
    // Weathered faded crimson warning stripe with ragged brushed edges
    actx.fillStyle = 'rgba(128, 28, 20, 0.72)';
    actx.fillRect(cx - 86, 100, 172, 56);
    actx.strokeStyle = 'rgba(28, 18, 12, 0.65)';
    actx.lineWidth = 2;
    actx.strokeRect(cx - 84, 102, 168, 52);

    actx.fillStyle = 'rgba(232, 218, 192, 0.86)';
    actx.font = 'bold 21px Georgia, serif';
    actx.textAlign = 'center';
    actx.textBaseline = 'middle';
    actx.fillText('GUNPOWDER', cx, 121);
    actx.font = 'bold 14px Georgia, serif';
    actx.fillText('DANGER  \u2022  XXX', cx, 143);

    // Chip & wear distress over stencil so it looks authentically weathered onto oak staves!
    for (let k = 0; k < 140; k++) {
      const wx = cx - 86 + rand() * 172;
      const wy = 100 + rand() * 56;
      actx.fillStyle = `rgba(74,48,28,${0.18 + rand() * 0.35})`;
      actx.fillRect(wx, wy, 2 + rand() * 5, 1 + rand() * 3);
    }
  }

  return {
    map: registerTex(ac, true, textures),
    bumpMap: registerTex(bc, false, textures),
    roughnessMap: registerTex(rc, false, textures)
  };
}

// Soft volumetric turbulent cloud sprite texture (used for billowing fireballs & curling black-powder smoke!)
function createCloudSpriteTex(isFire, textures) {
  const rand = makeRng(isFire ? 7103 : 7209);
  const S = 128;
  const [c, ctx] = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);

  // Layer 28 soft overlapping turbulent cloud lobes inside a soft circular envelope
  const lobes = isFire ? 30 : 34;
  for (let i = 0; i < lobes; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.72) * (S * 0.27);
    const lx = S * 0.5 + Math.cos(ang) * dist;
    const ly = S * 0.5 + Math.sin(ang) * dist;
    const lr = (isFire ? 14 : 18) + rand() * (isFire ? 26 : 28);
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
    if (isFire) {
      const hot = Math.max(0, 1 - dist / (S * 0.30));
      const v = Math.round(180 + hot * 75);
      const a = 0.24 + hot * 0.22;
      g.addColorStop(0, `rgba(${v},${v},${v},${a})`);
      g.addColorStop(0.55, `rgba(${Math.round(v * 0.82)},${Math.round(v * 0.80)},${Math.round(v * 0.78)},${a * 0.55})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      // Subtle top-lit / bottom-shaded volumetric smoke puff for 3D billowing depth!
      const shade = Math.round(215 - (ly / S) * 75 + (rand() - 0.5) * 28);
      const a = 0.16 + rand() * 0.14;
      g.addColorStop(0, `rgba(${shade},${shade},${shade},${a})`);
      g.addColorStop(0.6, `rgba(${Math.round(shade * 0.85)},${Math.round(shade * 0.85)},${Math.round(shade * 0.85)},${a * 0.45})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hot bright radial core on fireball sprite
  if (isFire) {
    const core = ctx.createRadialGradient(S * 0.5, S * 0.5, 2, S * 0.5, S * 0.5, S * 0.36);
    core.addColorStop(0, 'rgba(255,255,255,0.92)');
    core.addColorStop(0.42, 'rgba(255,245,230,0.48)');
    core.addColorStop(1, 'rgba(255,220,180,0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, S, S);
  }

  // Enforce clean soft radial edge mask so sprite quad edges are 100% invisible!
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.12, S * 0.5, S * 0.5, S * 0.49);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.7, 'rgba(255,255,255,0.85)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, S, S);
  ctx.globalCompositeOperation = 'source-over';

  return registerTex(c, true, textures);
}

// Crisp glowing incandescent ember / spark sprite texture
function createSparkSpriteTex(textures) {
  const S = 64;
  const [c, ctx] = makeCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 1, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,240,1)');
  g.addColorStop(0.24, 'rgba(255,210,100,0.92)');
  g.addColorStop(0.55, 'rgba(255,105,22,0.42)');
  g.addColorStop(1, 'rgba(255,60,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return registerTex(c, true, textures);
}

// Irregular charred black-powder ground scorch decal texture
function createScorchTex(textures) {
  const rand = makeRng(7311);
  const S = 128;
  const [c, ctx] = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2;

  const base = ctx.createRadialGradient(cx, cy, 4, cx, cy, S * 0.46);
  base.addColorStop(0, 'rgba(10,8,7,0.88)');
  base.addColorStop(0.45, 'rgba(18,14,12,0.58)');
  base.addColorStop(0.78, 'rgba(28,22,18,0.18)');
  base.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);

  // Subtle radial soot blast streaks
  for (let i = 0; i < 24; i++) {
    const a = rand() * Math.PI * 2;
    const len = S * (0.24 + rand() * 0.24);
    ctx.strokeStyle = `rgba(12,10,8,${0.18 + rand() * 0.24})`;
    ctx.lineWidth = 2 + rand() * 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
  }
  return registerTex(c, true, textures);
}

// Authentic coopered oak gunpowder keg geometry (curved bilge LatheGeometry + recessed top & bottom chimes!)
function buildPowderKegGeo() {
  const pts = [
    new THREE.Vector2(0.0,   0.030), // recessed bottom oak head
    new THREE.Vector2(0.245, 0.030),
    new THREE.Vector2(0.255, 0.000), // bottom chime rim resting on cobbles
    new THREE.Vector2(0.276, 0.000),
    new THREE.Vector2(0.296, 0.110),
    new THREE.Vector2(0.324, 0.250),
    new THREE.Vector2(0.344, 0.450), // smooth coopered center bilge
    new THREE.Vector2(0.324, 0.650),
    new THREE.Vector2(0.296, 0.790),
    new THREE.Vector2(0.276, 0.900), // top chime rim
    new THREE.Vector2(0.255, 0.900),
    new THREE.Vector2(0.245, 0.865), // recessed top oak head
    new THREE.Vector2(0.0,   0.865)
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

// Curved splintered oak barrel stave shard for flying explosion debris
function buildCurvedStaveGeo() {
  const geo = new THREE.CylinderGeometry(0.34, 0.30, 0.48, 4, 2, true, -0.15, 0.30);
  geo.translate(0, 0, -0.32);
  geo.computeVertexNormals();
  return geo;
}

// Asymmetric realistic human gait kinematics (returns natural hip, knee & ankle angles for walking & running!)
// Incorporates real stance/swing asymmetry, heel-strike knee cushion bend, high swing heel-kick & toe-off ankle push!
function sampleHumanLeg(phase, runMix) {
  // Subtle gait phase warp: smoother ground push-off, snappier forward swing recovery
  const wPhase = phase + 0.14 * Math.sin(phase);
  const s = Math.sin(wPhase); // +1 = forward swing / heel-strike, -1 = rear push-off
  const c = Math.cos(wPhase); // +1 = mid-swing passing forward, -1 = mid-stance supporting weight

  // Hip flexion/extension: negative rotates thigh FORWARD (+Z), positive pushes thigh BACKWARD (-Z)
  const hipFwd = 0.36 + runMix * 0.42; // walk ~21 deg forward, run ~45 deg forward
  const hipBack = 0.30 + runMix * 0.34; // walk ~17 deg back, run ~37 deg back
  const hip = s > 0 ? (-s * hipFwd) : (-s * hipBack);

  // Double-peaked realistic knee flexion (positive bends lower leg backward -Z!):
  // Peak 1: Swing-phase heel tuck (peaks shortly after toe-off, high during sprint!)
  const swingKnee = Math.pow(Math.max(0, Math.sin(phase - 0.95)), 1.35) * (0.62 + runMix * 0.62);
  // Peak 2: Loading-response stance cushion right after heel-strike (eliminates stiff-legged robot walk!)
  const pMod = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const cushionKnee = Math.exp(-Math.pow((pMod - 1.95) / 0.55, 2)) * (0.14 + runMix * 0.12);
  const knee = 0.08 + swingKnee + cushionKnee;

  // Ankle: dorsiflexes (pulls toes up) on heel-strike, plantarflexes (pushes off toes) on push-off!
  const toeOff = Math.max(0, -s) * (0.24 + runMix * 0.18);
  const heelStrike = Math.max(0, s) * (-0.18 - runMix * 0.06);
  const ankle = toeOff + heelStrike - swingKnee * 0.18;

  return { hip, knee, ankle, s, c };
}

// =========================================================================
// SCULPTED ANATOMICAL, SEAMLESS GPU-SKINNED & EDWARDIAN EQUIPMENT GEOMETRIES
// =========================================================================

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// Shared exact torso surface cross-section in root bind-pose coordinates (y=0 ground, y=0.98 waist, y=1.36 shoulders)
const TORSO_STATIONS = [
  [0.57, 0.245, 0.168], // coat hem
  [0.74, 0.205, 0.136], // upper thigh skirt
  [0.88, 0.174, 0.118], // hips
  [0.98, 0.156, 0.104], // cinched waist belt
  [1.11, 0.174, 0.118], // lower ribcage
  [1.24, 0.198, 0.130], // chest / pectorals
  [1.34, 0.214, 0.118], // broad shoulders
  [1.40, 0.154, 0.095], // trapezius slope
  [1.44, 0.094, 0.086]  // neck/collar opening
];

function sampleTorsoSurface(y, ang, extraOffset = 0) {
  let rx = TORSO_STATIONS[0][1], rz = TORSO_STATIONS[0][2];
  if (y <= TORSO_STATIONS[0][0]) {
    rx = TORSO_STATIONS[0][1]; rz = TORSO_STATIONS[0][2];
  } else if (y >= TORSO_STATIONS[TORSO_STATIONS.length - 1][0]) {
    const last = TORSO_STATIONS[TORSO_STATIONS.length - 1];
    rx = last[1]; rz = last[2];
  } else {
    for (let i = 0; i < TORSO_STATIONS.length - 1; i++) {
      const a = TORSO_STATIONS[i], b = TORSO_STATIONS[i + 1];
      if (y >= a[0] && y <= b[0]) {
        const u = (y - a[0]) / (b[0] - a[0]);
        rx = a[1] + (b[1] - a[1]) * u;
        rz = a[2] + (b[2] - a[2]) * u;
        break;
      }
    }
  }
  const s = Math.sin(ang); // +X right, -X left
  const c = Math.cos(ang); // +Z front, -Z back
  let x = s * (rx + extraOffset);
  let z = c * (rz + extraOffset);
  // Subtle anatomical chest swell (+Z) & shoulder-blade fullness (-Z)
  if (c > 0) z += Math.exp(-Math.pow((y - 1.24) / 0.12, 2)) * 0.015 * c;
  if (c < 0) z += Math.exp(-Math.pow((y - 1.29) / 0.11, 2)) * 0.011 * c;
  return { x, z, rx, rz };
}

// Helper to merge multiple skinned BufferGeometries (with position, normal, uv, color, skinIndex, skinWeight)
function mergeSkinnedParts(parts, keepGroups = false) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const p of parts) {
    totalVerts += p.positions.length / 3;
    totalIdx += p.indices.length;
  }
  const pos = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = new Float32Array(totalVerts * 3);
  const si = new Uint16Array(totalVerts * 4);
  const sw = new Float32Array(totalVerts * 4);
  const idx = new Uint32Array(totalIdx);

  const geo = new THREE.BufferGeometry();
  let vOff = 0;
  let iOff = 0;
  for (const p of parts) {
    pos.set(p.positions, vOff * 3);
    uv.set(p.uvs, vOff * 2);
    col.set(p.colors, vOff * 3);
    si.set(p.skinIndices, vOff * 4);
    sw.set(p.skinWeights, vOff * 4);
    for (let k = 0; k < p.indices.length; k++) {
      idx[iOff + k] = p.indices[k] + vOff;
    }
    if (keepGroups) {
      geo.addGroup(iOff, p.indices.length, p.materialIndex || 0);
    }
    vOff += p.positions.length / 3;
    iOff += p.indices.length;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  return geo;
}

// 11-Bone Skeleton indices:
// 0: rootPelvis(0,0.87,0), 1: spineChest(0,1.01,0), 2: neckHead(0,1.44,0.008),
// 3: shoulderL(-0.215,1.35,-0.005), 4: elbowL(-0.215,1.085,-0.005),
// 5: shoulderR(+0.215,1.35,-0.005), 6: elbowR(+0.215,1.085,-0.005),
// 7: hipL(-0.100,0.86,0), 8: kneeL(-0.100,0.455,0),
// 9: hipR(+0.100,0.86,0), 10: kneeR(+0.100,0.455,0)

// Seamless GPU-skinned Greatcoat (Torso + Folded Collar + Continuous Sleeves + Draped Split Skirt — ZERO ball joints!)
function buildSkinnedCoatGeo() {
  const parts = [];

  // Part A: Main greatcoat body & flowing skirt (28 rings x 32 radial segments)
  {
    const ny = 28, na = 32;
    const positions = [], uvs = [], colors = [], skinIndices = [], skinWeights = [], indices = [];
    const yMin = 0.57, yMax = 1.44;
    for (let iy = 0; iy <= ny; iy++) {
      const v = iy / ny;
      const y = yMin + (yMax - yMin) * v;
      for (let ia = 0; ia <= na; ia++) {
        const u = ia / na;
        // ang = 0 is +Z (front center); +PI/2 is +X; PI is -Z
        const ang = u * Math.PI * 2;
        const surf = sampleTorsoSurface(y, ang, 0);
        let x = surf.x, z = surf.z;

        // Soft vertical wool drapery folds along lower skirt & waist
        const skirtDrop = smoothstep(1.00, 0.57, y);
        const fold = Math.sin(ang * 8) * 0.009 * skirtDrop + Math.sin(ang * 5 + y * 6) * 0.003;
        const rr = Math.hypot(x, z) || 1;
        x += (x / rr) * fold;
        z += (z / rr) * fold;

        // Subtle coat front-opening overlap crease along front center (+Z)
        const frontEdge = Math.exp(-Math.pow(Math.sin(ang) / 0.14, 2)) * (Math.cos(ang) > 0 ? 1 : 0);
        if (y < 0.96 && frontEdge > 0.25) {
          // Slight natural front hem parting when sprinting
          z += 0.006 * skirtDrop * frontEdge;
        }

        positions.push(x, y, z);
        uvs.push(u * 2.0, v * 1.6);

        // Baked photorealistic crevice AO (belt line, armpits, skirt valleys, under-collar)
        let ao = 0.96;
        ao -= Math.exp(-Math.pow((y - 0.985) / 0.032, 2)) * 0.24; // waist belt shadow
        ao -= Math.exp(-Math.pow((y - 1.435) / 0.035, 2)) * 0.16; // under collar shadow
        const armpit = Math.exp(-Math.pow((Math.abs(Math.sin(ang)) - 0.95) / 0.22, 2)) * Math.exp(-Math.pow((y - 1.24) / 0.08, 2));
        ao -= armpit * 0.26;
        ao += Math.sin(ang * 8) * 0.06 * skirtDrop; // subtle fold light/dark
        ao -= frontEdge * 0.10; // double-breasted placket shadow line
        ao = Math.max(0.55, Math.min(1.04, ao));
        colors.push(ao, ao, ao);

        // Smooth skin weights (pelvis <-> chest above waist; pelvis <-> hipL/hipR across flowing skirt!)
        if (y >= 0.98) {
          const wChest = smoothstep(0.96, 1.07, y);
          const wPelvis = 1 - wChest;
          skinIndices.push(0, 1, 0, 0);
          skinWeights.push(wPelvis, wChest, 0, 0);
        } else {
          const drop = smoothstep(0.98, 0.62, y);
          const sA = Math.sin(ang);
          const sideL = smoothstep(0.28, -0.35, sA);
          const sideR = smoothstep(-0.28, 0.35, sA);
          const wL = sideL * 0.46 * drop;
          const wR = sideR * 0.46 * drop;
          const wP = Math.max(0.05, 1 - wL - wR);
          const sum = wP + wL + wR;
          skinIndices.push(0, 7, 9, 0);
          skinWeights.push(wP / sum, wL / sum, wR / sum, 0);
        }
      }
    }
    const stride = na + 1;
    for (let iy = 0; iy < ny; iy++) {
      for (let ia = 0; ia < na; ia++) {
        const a = iy * stride + ia;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    parts.push({ positions, uvs, colors, skinIndices, skinWeights, indices });
  }

  // Part B: Integrated folded Melton wool greatcoat collar (hugging neck cleanly at y=1.42..1.495)
  {
    const ny = 6, na = 24;
    const positions = [], uvs = [], colors = [], skinIndices = [], skinWeights = [], indices = [];
    for (let iy = 0; iy <= ny; iy++) {
      const v = iy / ny;
      const y = 1.425 + v * 0.068;
      // Gently flares slightly outward at collar rim & folds cleanly around back/sides
      const rad = 0.088 + v * 0.015;
      for (let ia = 0; ia <= na; ia++) {
        const u = ia / na;
        // Open front V-notch at ang = 0 (+Z): span from +0.34 rad around back to 2*PI - 0.34 rad
        const ang = 0.34 + u * (Math.PI * 2 - 0.68);
        const x = Math.sin(ang) * rad * 0.96;
        const z = Math.cos(ang) * rad * 0.94 - 0.004;
        positions.push(x, y, z);
        uvs.push(u * 1.2, v * 0.35);
        const ao = 0.78 + v * 0.22;
        colors.push(ao, ao, ao);
        // Collar follows spineChest cleanly with tiny neck follow at top rim
        const wNeck = v * 0.22;
        skinIndices.push(1, 2, 0, 0);
        skinWeights.push(1 - wNeck, wNeck, 0, 0);
      }
    }
    const stride = na + 1;
    for (let iy = 0; iy < ny; iy++) {
      for (let ia = 0; ia < na; ia++) {
        const a = iy * stride + ia;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    parts.push({ positions, uvs, colors, skinIndices, skinWeights, indices });
  }

  // Part C & D: Continuous seamless left & right greatcoat sleeves (shoulder -> elbow -> turned-back cuff!)
  for (const side of [-1, 1]) {
    const shBone = side < 0 ? 3 : 5;
    const elBone = side < 0 ? 4 : 6;
    const ny = 22, na = 16;
    const positions = [], uvs = [], colors = [], skinIndices = [], skinWeights = [], indices = [];
    const yTop = 1.385, yBot = 0.855;
    const shX = side * 0.215;

    for (let iy = 0; iy <= ny; iy++) {
      const v = iy / ny; // 0 cuff -> 1 top of shoulder
      const y = yBot + (yTop - yBot) * v;
      // Sleeve centerline curves cleanly inward into torso shoulder at top so zero gap ever appears!
      const inCurve = smoothstep(1.29, 1.385, y);
      const cx = shX - side * inCurve * 0.052;
      const cz = -0.005;

      // Sculpted organic sleeve radius (cuff flare -> wrist -> forearm -> elbow -> bicep -> deltoid cap)
      let rad;
      if (y < 0.895) {
        rad = 0.048 - (y - 0.855) * 0.14; // turned-back wool cuff
      } else if (y < 1.085) {
        const t = (y - 0.895) / (1.085 - 0.895);
        rad = 0.043 + t * 0.011 + Math.sin(t * Math.PI) * 0.004;
      } else if (y < 1.335) {
        const t = (y - 1.085) / (1.335 - 1.085);
        rad = 0.054 + t * 0.014 + Math.sin(t * Math.PI) * 0.004;
      } else {
        const t = (y - 1.335) / (1.385 - 1.335);
        rad = 0.068 * Math.cos(t * Math.PI * 0.46) + 0.014;
      }
      // Subtle cloth crease ring near elbow
      rad += Math.sin(y * 55) * 0.0014;

      for (let ia = 0; ia <= na; ia++) {
        const u = ia / na;
        const ang = u * Math.PI * 2;
        const x = cx + Math.sin(ang) * rad * 0.96;
        const z = cz + Math.cos(ang) * rad * 1.04;
        positions.push(x, y, z);
        uvs.push(u, v * 1.4);

        // Baked AO: armpit underside, elbow inner crease, cuff rim
        let ao = 0.96;
        const innerSide = Math.max(0, -side * Math.sin(ang));
        ao -= innerSide * smoothstep(1.18, 1.34, y) * 0.28;
        ao -= Math.exp(-Math.pow((y - 1.085) / 0.035, 2)) * (Math.cos(ang) > 0 ? 0.14 : 0.05);
        ao -= Math.exp(-Math.pow((y - 0.895) / 0.015, 2)) * 0.14; // cuff seam shadow
        ao = Math.max(0.58, Math.min(1.02, ao));
        colors.push(ao, ao, ao);

        // Smooth GPU skinning weights across shoulder & elbow (ZERO rigid ball seams!)
        if (y >= 1.26) {
          const wChest = smoothstep(1.26, 1.375, y) * 0.85;
          skinIndices.push(1, shBone, 0, 0);
          skinWeights.push(wChest, 1 - wChest, 0, 0);
        } else {
          const wEl = 1 - smoothstep(1.015, 1.155, y);
          skinIndices.push(shBone, elBone, 0, 0);
          skinWeights.push(1 - wEl, wEl, 0, 0);
        }
      }
    }
    const stride = na + 1;
    for (let iy = 0; iy < ny; iy++) {
      for (let ia = 0; ia < na; ia++) {
        const a = iy * stride + ia;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    parts.push({ positions, uvs, colors, skinIndices, skinWeights, indices });
  }

  return mergeSkinnedParts(parts, false);
}

// Seamless GPU-skinned Trousers + Wrapped Wool Puttees (2 material groups: 0=breeches, 1=puttees — ZERO knee spheres!)
function buildSkinnedLegsGeo() {
  const parts = [];
  const kneeY = 0.455;
  const putteeTopY = 0.425;

  for (const side of [-1, 1]) {
    const hipBone = side < 0 ? 7 : 9;
    const kneeBone = side < 0 ? 8 : 10;
    const cx = side * 0.100;
    const na = 18;

    // Build two seamlessly stitched continuous sections sharing the exact boundary ring at y = putteeTopY
    const sections = [
      { matIdx: 1, yStart: 0.125, yEnd: putteeTopY, ny: 12 }, // wrapped calf puttees
      { matIdx: 0, yStart: putteeTopY, yEnd: 0.905, ny: 16 }  // woollen breeches thigh + knee
    ];

    for (const sec of sections) {
      const positions = [], uvs = [], colors = [], skinIndices = [], skinWeights = [], indices = [];
      for (let iy = 0; iy <= sec.ny; iy++) {
        const tv = iy / sec.ny;
        const y = sec.yStart + (sec.yEnd - sec.yStart) * tv;

        // Continuous organic human leg radius (ankle -> muscular calf -> knee -> bloused thigh -> hip)
        let rad;
        if (y < 0.31) {
          const t = (y - 0.125) / (0.31 - 0.125);
          rad = 0.044 + t * 0.022;
        } else if (y < kneeY) {
          const t = (y - 0.31) / (kneeY - 0.31);
          rad = 0.066 - t * 0.005;
        } else {
          const t = (y - kneeY) / (0.905 - kneeY);
          // Slight authentic Edwardian trouser blousing right above puttees, tapering into sculpted thigh/hip
          rad = 0.061 + t * 0.036 + Math.sin(t * Math.PI) * 0.008;
        }

        // Subtle spiral puttee bandage ridges below putteeTopY
        for (let ia = 0; ia <= na; ia++) {
          const u = ia / na;
          const ang = u * Math.PI * 2;
          let rMod = rad;
          if (sec.matIdx === 1) {
            rMod += Math.sin((y * 92) + ang) * 0.0018;
          }
          // Slight anatomical knee patella & calf backward curve
          const calfShiftZ = Math.exp(-Math.pow((y - 0.32) / 0.09, 2)) * (-0.009);
          const x = cx + Math.sin(ang) * rMod * 0.94;
          const z = calfShiftZ + Math.cos(ang) * rMod * 1.06;

          positions.push(x, y, z);
          uvs.push(u, tv);

          // Baked AO: deep coat-skirt shadow on upper thigh, inner-thigh AO, back-of-knee crease, boot mud
          let ao = 0.96;
          ao -= smoothstep(0.56, 0.84, y) * 0.34; // deep coat hem shadow
          ao -= Math.max(0, -side * Math.sin(ang)) * 0.14; // inner leg AO
          ao -= Math.exp(-Math.pow((y - kneeY) / 0.04, 2)) * (Math.cos(ang) < 0 ? 0.18 : 0.04); // knee bend crease
          ao -= smoothstep(0.24, 0.125, y) * 0.22; // road mud near boot
          ao = Math.max(0.52, Math.min(1.02, ao));
          colors.push(ao, ao, ao);

          // Smooth GPU skinning weights across hip and knee (ZERO mannequin knee sphere!)
          if (y >= 0.78) {
            const wPelvis = smoothstep(0.78, 0.905, y) * 0.65;
            skinIndices.push(0, hipBone, 0, 0);
            skinWeights.push(wPelvis, 1 - wPelvis, 0, 0);
          } else {
            const wKnee = 1 - smoothstep(kneeY - 0.070, kneeY + 0.070, y);
            skinIndices.push(hipBone, kneeBone, 0, 0);
            skinWeights.push(1 - wKnee, wKnee, 0, 0);
          }
        }
      }
      const stride = na + 1;
      for (let iy = 0; iy < sec.ny; iy++) {
        for (let ia = 0; ia < na; ia++) {
          const a = iy * stride + ia;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          indices.push(a, b, d, a, d, c);
        }
      }
      parts.push({ positions, uvs, colors, skinIndices, skinWeights, indices, materialIndex: sec.matIdx });
    }
  }

  return mergeSkinnedParts(parts, true);
}

// Single continuous anatomically sculpted Edwardian lace-up hobnail boot (ZERO rear paddle overhang!)
// Pivot at ankle (0, 0, 0) = world y=0.105; bottom of sole lands flush at y=-0.105!
function buildSculptedBootGeo() {
  // Contoured horizontal slices from ground sole bottom (-0.105) up to leather cuff (+0.055)
  // [y, halfWidthX, zBack, zFront, ao]
  const slices = [
    [-0.105, 0.044, -0.054,  0.156, 0.62], // hobnail outsole bottom
    [-0.088, 0.049, -0.058,  0.165, 0.72], // stitched leather welt edge
    [-0.072, 0.047, -0.055,  0.160, 0.88], // lower leather vamp / rounded toe box
    [-0.048, 0.045, -0.053,  0.132, 0.96], // mid vamp / instep curve
    [-0.022, 0.044, -0.050,  0.082, 0.98], // laced tongue instep
    [ 0.008, 0.045, -0.047,  0.054, 0.96], // ankle neck
    [ 0.036, 0.047, -0.047,  0.049, 0.92], // upper boot shaft
    [ 0.058, 0.048, -0.047,  0.048, 0.82]  // top leather collar hugging puttee
  ];
  const na = 20;
  const positions = [], uvs = [], colors = [], indices = [];

  for (let iy = 0; iy < slices.length; iy++) {
    const [y, hw, zB, zF, ao] = slices[iy];
    const v = 1 - iy / (slices.length - 1); // 0 at top cuff, 1 at sole (matches boot texture!)
    const zMid = (zB + zF) * 0.5;
    const hz = (zF - zB) * 0.5;
    for (let ia = 0; ia <= na; ia++) {
      const u = ia / na;
      // Place u = 0.5 right at front center (+Z) so boot laces sit dead center on instep!
      const ang = (u - 0.5) * Math.PI * 2;
      const sx = Math.sin(ang);
      const cz = Math.cos(ang);
      // Narrower heel, fuller rounded toe box
      const wMod = cz < 0 ? 0.84 : 1.0;
      const x = sx * hw * wMod;
      const z = zMid + cz * hz;
      positions.push(x, y, z);
      uvs.push(u, v);
      colors.push(ao, ao, ao);
    }
  }
  const stride = na + 1;
  for (let iy = 0; iy < slices.length - 1; iy++) {
    for (let ia = 0; ia < na; ia++) {
      const a = iy * stride + ia;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  // Close flat bottom sole cap so raised running foot never looks hollow from underneath!
  const centerIdx = positions.length / 3;
  positions.push(0, -0.105, 0.05);
  uvs.push(0.5, 1.0);
  colors.push(0.45, 0.45, 0.45);
  for (let ia = 0; ia < na; ia++) {
    indices.push(centerIdx, ia + 1, ia);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Anatomical tapered neck descending cleanly inside greatcoat collar (with chin & nape shadow AO)
function buildNeckGeo() {
  const pts = [
    new THREE.Vector2(0.072, -0.05), // flares into trapezius inside collar — zero gap!
    new THREE.Vector2(0.060,  0.00),
    new THREE.Vector2(0.054,  0.055),
    new THREE.Vector2(0.052,  0.095)
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Darker AO right under chin (+Z, top) and inside collar (bottom)
    let ao = 0.90;
    ao -= smoothstep(0.04, 0.095, y) * (z > 0 ? 0.24 : 0.14);
    ao -= smoothstep(0.02, -0.05, y) * 0.22;
    cols[i * 3] = ao; cols[i * 3 + 1] = ao; cols[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

// Sculpted 3D back-of-head & nape short-cropped Edwardian hair (stays cleanly BEHIND the ears!)
function buildHairCapGeo() {
  // phiStart=0.48*PI, phiLength=1.04*PI -> after rotateY(+PI/2) spans ONLY the back half behind the ears!
  const geo = new THREE.SphereGeometry(0.107, 18, 12, Math.PI * 0.48, Math.PI * 1.04, Math.PI * 0.24, Math.PI * 0.44);
  geo.rotateY(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    x *= 0.88;
    y *= 1.16;
    z *= 1.02;
    // Organic hair-strand micro-ridge along back of skull
    const ang = Math.atan2(x, z);
    const strand = Math.sin(ang * 24 + y * 32) * 0.0022;
    const rr = Math.hypot(x, z) || 1;
    x += (x / rr) * strand;
    z += (z / rr) * strand;
    // Taper nape smoothly inward into skull base so zero sharp helmet rim shows
    if (y < -0.035) {
      const t = Math.min(1, (-0.035 - y) / 0.055);
      x *= 1 - t * 0.14;
      z *= 1 - t * 0.08;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Tightly fitted flat leather bandolier strap hugging the exact sculpted torso surface (ZERO floating loop!)
// Built in spineChest local coordinates (y_local = y_world - 1.01)
function buildFittedBandolierGeo() {
  const N = 48;
  const halfW = 0.024;
  const thick = 0.009;
  const centerPts = [];
  const normals = [];

  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    // ang=0 is +Z front, ang=+PI/2 is +X right waist, ang=-PI/2 is -X left shoulder!
    const ang = t;
    const sA = Math.sin(ang); // -1 at left shoulder, +1 at right hip
    // Diagonal drape: y = 1.385 over left shoulder (-X) down to y = 1.005 at right waist (+X)
    const yWorld = 1.195 - sA * 0.190;
    const surf = sampleTorsoSurface(yWorld, ang, 0.007);
    centerPts.push(new THREE.Vector3(surf.x, yWorld - 1.01, surf.z));
    const n = new THREE.Vector3(Math.sin(ang) / surf.rx, 0, Math.cos(ang) / surf.rz).normalize();
    normals.push(n);
  }

  // Extrude flat stitched strap cross-section along closed contour
  const positions = [], uvs = [], indices = [];
  const profile = [
    [-halfW, 0],
    [ halfW, 0],
    [ halfW, thick],
    [-halfW, thick]
  ];
  const pLen = profile.length;
  for (let i = 0; i <= N; i++) {
    const idx = i % N;
    const prev = centerPts[(idx - 1 + N) % N];
    const next = centerPts[(idx + 1) % N];
    const tang = next.clone().sub(prev).normalize();
    const nrm = normals[idx];
    const binorm = new THREE.Vector3().crossVectors(tang, nrm).normalize();
    const c = centerPts[idx];
    for (let k = 0; k < pLen; k++) {
      const [bw, nh] = profile[k];
      const p = c.clone().addScaledVector(binorm, bw).addScaledVector(nrm, nh);
      positions.push(p.x, p.y, p.z);
      uvs.push((i / N) * 4, k / pLen);
    }
  }
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < pLen; k++) {
      const kn = (k + 1) % pLen;
      const a = i * pLen + k;
      const b = i * pLen + kn;
      const c = (i + 1) * pLen + k;
      const d = (i + 1) * pLen + kn;
      indices.push(a, c, d, a, d, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Sample front-chest cartridge mounts directly on the outer surface of the strap (ang in [-0.85, +0.95])
  const cartSlots = [];
  for (let c = 0; c < 7; c++) {
    const ang = -0.82 + c * 0.27;
    const yWorld = 1.195 - Math.sin(ang) * 0.190;
    const surf = sampleTorsoSurface(yWorld, ang, 0.017);
    cartSlots.push({
      pos: new THREE.Vector3(surf.x, yWorld - 1.01, surf.z),
      yaw: ang
    });
  }
  return { geo, cartSlots };
}

// Anatomically sculpted adult male head (cranium, brow ridge, eye sockets, cheekbones, tapered jaw & chin)
// phiStart = -PI/2 aligns u=0.5 directly to +Z (front of face!) and hides the UV seam at -Z!
function buildSculptedHeadGeo() {
  const geo = new THREE.SphereGeometry(0.106, 32, 24, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const r = v.length() || 1;
    const nx = v.x / r;
    const ny = v.y / r;
    const nz = v.z / r;

    // Base human skull proportions: slightly elongated vertically, narrower temples, fuller occiput
    let x = v.x * 0.87;
    let y = v.y * 1.18;
    let z = v.z * 0.99;

    // Back of cranium (occiput) rounds slightly fuller above the nape
    if (nz < -0.15 && ny > -0.1) {
      z -= 0.010 * Math.max(0, -nz) * Math.max(0, 1 - Math.abs(ny - 0.25) * 1.4);
    }

    // Taper lower jaw & sculpt masculine chin
    if (ny < 0.02) {
      const jawT = Math.min(1, (-ny + 0.02) / 0.95);
      x *= 1 - jawT * 0.26;
      // Subtle mandibular jaw angle on sides
      if (nz < 0.35 && nz > -0.45 && ny > -0.62 && ny < -0.12) {
        x *= 1 + 0.05 * Math.sin((ny + 0.62) * Math.PI / 0.5);
      }
      // Subtle protruding masculine chin at +Z
      if (nz > 0.3 && ny < -0.35 && ny > -0.88) {
        const chin = Math.max(0, nz - 0.3) * Math.sin(((-ny - 0.35) / 0.53) * Math.PI);
        z += chin * 0.014;
      }
      // Tuck submental neck junction under chin
      if (ny < -0.78) {
        z *= 0.84;
      }
    }

    // Subtle brow ridge above eye sockets (+Z, ny ~ 0.24)
    if (nz > 0.45) {
      const brow = Math.exp(-Math.pow((ny - 0.24) / 0.12, 2)) * Math.exp(-Math.pow(nx / 0.52, 2));
      z += brow * 0.007;

      // Subtle recessed eye sockets (ny ~ 0.08, nx ~ ±0.31)
      const eyeL = Math.exp(-Math.pow((nx - 0.31) / 0.14, 2) - Math.pow((ny - 0.08) / 0.10, 2));
      const eyeR = Math.exp(-Math.pow((nx + 0.31) / 0.14, 2) - Math.pow((ny - 0.08) / 0.10, 2));
      z -= (eyeL + eyeR) * 0.0085;

      // Subtle zygomatic cheekbones (ny ~ -0.10, nx ~ ±0.48)
      const ckL = Math.exp(-Math.pow((nx - 0.48) / 0.18, 2) - Math.pow((ny + 0.10) / 0.14, 2));
      const ckR = Math.exp(-Math.pow((nx + 0.48) / 0.18, 2) - Math.pow((ny + 0.10) / 0.14, 2));
      z += (ckL + ckR) * 0.006;
      x += Math.sign(nx) * (ckL + ckR) * 0.004;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Sculpted 3D nose bridge & tip seamlessly blending into face
function buildNoseGeo() {
  const geo = new THREE.SphereGeometry(0.017, 12, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Elongate vertically into nose bridge; narrow at top, wider nostrils at bottom
    const t = (y / 0.017 + 1) * 0.5; // 0 bottom -> 1 top
    x *= 0.82 - t * 0.32;
    y *= 1.52;
    z *= 0.95 + (1 - t) * 0.42;
    if (y > 0) z -= (y / 0.026) * 0.008;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Boer-War / Edwardian colonial felt slouch hat (pinned up on left side, pinched crown!)
function buildSlouchHatGeo() {
  // Curved sculpted brim (ring deformed with side pin-up + front/back dip)
  const brim = new THREE.CylinderGeometry(0.215, 0.228, 0.012, 28, 2);
  const bpos = brim.attributes.position;
  for (let i = 0; i < bpos.count; i++) {
    let x = bpos.getX(i);
    let y = bpos.getY(i);
    let z = bpos.getZ(i);
    const rad = Math.hypot(x, z);
    const edge = Math.max(0, (rad - 0.095) / 0.13);
    // Elongate slightly front-to-back
    z *= 1.12;
    x *= 0.96;
    // Characteristic colonial slouch dip front/back & dramatic pinned-up left side (x > 0)
    const dip = -0.024 * Math.pow(z / 0.24, 2) * edge;
    const pinUp = x > 0.04 ? Math.pow((x - 0.04) / 0.18, 1.6) * 0.088 : 0;
    const slightCurl = x < -0.05 ? Math.pow((-x - 0.05) / 0.18, 1.8) * 0.020 : 0;
    bpos.setXYZ(i, x, y + dip + pinUp + slightCurl, z);
  }
  brim.computeVertexNormals();

  // Pinched center-crease crown
  const crownPts = [
    new THREE.Vector2(0.114, 0.0),
    new THREE.Vector2(0.108, 0.05),
    new THREE.Vector2(0.095, 0.10),
    new THREE.Vector2(0.072, 0.132),
    new THREE.Vector2(0.0, 0.138)
  ];
  const crown = new THREE.LatheGeometry(crownPts, 24);
  const cpos = crown.attributes.position;
  for (let i = 0; i < cpos.count; i++) {
    let x = cpos.getX(i);
    let y = cpos.getY(i);
    let z = cpos.getZ(i);
    z *= 1.13;
    x *= 0.92;
    // Center crease along top + front thumb-pinch dents
    if (y > 0.085) {
      const topT = (y - 0.085) / 0.055;
      y -= Math.exp(-Math.pow(x / 0.032, 2)) * 0.022 * topT;
    }
    if (z > 0.02 && y > 0.045) {
      const pinch = Math.exp(-Math.pow((Math.abs(x) - 0.062) / 0.035, 2)) * Math.max(0, z / 0.11) * Math.max(0, (y - 0.045) / 0.09);
      x *= 1 - pinch * 0.28;
    }
    cpos.setXYZ(i, x, y, z);
  }
  crown.computeVertexNormals();
  return { brim, crown };
}

// Sculpted 3D Edwardian handlebar / walrus moustache
function buildMoustacheGeo() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.046, -0.008, -0.012),
    new THREE.Vector3(-0.026, -0.005, 0.002),
    new THREE.Vector3(-0.010,  0.003, 0.009),
    new THREE.Vector3( 0.000,  0.001, 0.010),
    new THREE.Vector3( 0.010,  0.003, 0.009),
    new THREE.Vector3( 0.026, -0.005, 0.002),
    new THREE.Vector3( 0.046, -0.008, -0.012)
  ]);
  const geo = new THREE.TubeGeometry(curve, 18, 0.010, 8, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Taper ends smoothly into handlebar tips
    const taper = Math.max(0.32, 1 - Math.pow(Math.abs(x) / 0.050, 1.8));
    pos.setXYZ(i, x, y * taper, z * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

// Sculpted full rugged field beard wrapping jaw & chin
function buildBeardGeo() {
  const geo = new THREE.SphereGeometry(0.095, 16, 12, -Math.PI * 0.32, Math.PI * 0.64, Math.PI * 0.56, Math.PI * 0.36);
  // Orient front of beard toward +Z (matching phiStart=-PI/2 convention)
  geo.rotateY(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    x *= 0.88;
    y *= 1.18;
    z *= 1.06;
    if (y < -0.04) {
      z += 0.012;
      y -= 0.012 * Math.max(0, 1 - Math.abs(x) / 0.06);
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createEasterEggBattle({ scene, camera, lionArch, onToggle }) {
  let active = false;
  let battleGroup = null;
  let audio = null;
  let bannerEl = null;
  let countEl = null;
  let barrelsBlown = 0;

  let shared = null;
  let mercs = [];
  let barrels = [];
  let bombs = [];
  let blasts = [];
  let firePuffs = [];
  let sparks = [];
  let scorches = [];
  let debris = [];
  let smokes = [];
  let muzzleFlashes = [];
  let flashLights = [];
  let shakeMag = 0;
  let shakeOffset = new THREE.Vector3();

  const allWaypoints = [...MARKET_RING, ...buildBreweryWaypoints()];
  const barrelSpots = buildBarrelSpots();

  function buildSharedResources() {
    const textures = [];

    // Photorealistic weathered oak gunpowder cask PBR + volumetric explosion sprite textures
    const kegPBR = createPowderKegPBR(textures);
    const fireballTex = createCloudSpriteTex(true, textures);
    const smokePlumeTex = createCloudSpriteTex(false, textures);
    const sparkTex = createSparkSpriteTex(textures);
    const scorchTex = createScorchTex(textures);

    // Procedural PBR fabric, leather, wood, puttee & human face maps
    const woolCrimson = createWoolPBR([98, 28, 26], [42, 10, 10], [82, 70, 56], 401, textures);
    const woolCharcoal = createWoolPBR([38, 43, 50], [16, 18, 22], [74, 66, 56], 402, textures);
    const woolKhaki = createWoolPBR([82, 78, 56], [38, 36, 24], [78, 68, 52], 403, textures);
    const woolBreechesTan = createWoolPBR([104, 90, 70], [52, 44, 34], [70, 58, 44], 404, textures);
    const woolBreechesDark = createWoolPBR([48, 46, 44], [22, 20, 18], [64, 56, 46], 405, textures);
    const woolTweedCap = createWoolPBR([74, 65, 52], [32, 28, 22], [90, 80, 68], 406, textures);
    const putteeKhaki = createPutteePBR([108, 96, 72], 501, textures);
    const putteeDark = createPutteePBR([56, 54, 50], 502, textures);
    const leatherSaddle = createLeatherPBR([74, 45, 28], [116, 78, 52], 601, textures);
    const leatherBoot = createBootLeatherPBR(602, textures);
    const leatherGlove = createLeatherPBR([34, 28, 24], [70, 58, 48], 603, textures);
    const walnut = createWalnutPBR(textures);
    const face0 = createFacePBR(0, textures);
    const face1 = createFacePBR(1, textures);
    const face2 = createFacePBR(2, textures);
    const skinDetail0 = createSkinDetailPBR([196, 146, 118], 701, textures);
    const skinDetail1 = createSkinDetailPBR([180, 130, 102], 702, textures);
    const skinDetail2 = createSkinDetailPBR([204, 158, 130], 703, textures);

    // Sculpted anatomical, GPU-skinned & equipment geometries
    const slouch = buildSlouchHatGeo();
    const bandolier = buildFittedBandolierGeo();
    const fuseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.088, 0),
      new THREE.Vector3(0.014, 0.125, 0.010),
      new THREE.Vector3(0.036, 0.148, 0.022)
    ]);

    const kegFuseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.865, 0.0),
      new THREE.Vector3(0.025, 0.945, 0.015),
      new THREE.Vector3(0.070, 0.995, 0.032),
      new THREE.Vector3(0.092, 0.968, 0.052)
    ]);

    const geos = {
      // Authentic coopered oak gunpowder keg + 4 forged iron hoops + wooden bung + braided top fuse
      barrelKeg: buildPowderKegGeo(),
      barrelHoopEnd: new THREE.CylinderGeometry(0.296, 0.303, 0.036, 24, 1, true),
      barrelHoopMid: new THREE.CylinderGeometry(0.328, 0.335, 0.038, 24, 1, true),
      barrelBung: new THREE.CylinderGeometry(0.028, 0.032, 0.034, 10),
      barrelFuse: new THREE.TubeGeometry(kegFuseCurve, 12, 0.0085, 6, false),
      stave: buildCurvedStaveGeo(),
      hoopShard: new THREE.TorusGeometry(0.30, 0.016, 5, 12, Math.PI * 1.10),
      scorchQuad: new THREE.PlaneGeometry(3.5, 3.5),
      // Ribbed cast-iron grenade bomb + brass collar + braided fuse
      bomb: new THREE.SphereGeometry(0.078, 16, 12),
      bombBand: new THREE.TorusGeometry(0.077, 0.008, 6, 18),
      bombCollar: new THREE.CylinderGeometry(0.020, 0.026, 0.030, 10),
      bombFuse: new THREE.TubeGeometry(fuseCurve, 10, 0.006, 6, false),
      spark: new THREE.DodecahedronGeometry(0.030, 0),
      shockRing: new THREE.RingGeometry(0.68, 1.0, 32),
      muzzle: new THREE.ConeGeometry(0.072, 0.38, 8),

      // Seamless GPU-skinned greatcoat (body+collar+sleeves+skirt) & seamless legs (breeches+puttees)
      coatSkinned: buildSkinnedCoatGeo(),
      legsSkinned: buildSkinnedLegsGeo(),
      boot: buildSculptedBootGeo(),

      // Coat lapels, shoulder epaulettes & tucked wool cravat inside collar opening
      lapel: new THREE.BoxGeometry(0.048, 0.16, 0.014),
      epaulette: new THREE.BoxGeometry(0.110, 0.015, 0.044),
      cravat: new THREE.CylinderGeometry(0.068, 0.086, 0.078, 16),

      // Sculpted neck, head, 3D hair volume, facial features & facial hair
      neck: buildNeckGeo(),
      head: buildSculptedHeadGeo(),
      hairCap: buildHairCapGeo(),
      nose: buildNoseGeo(),
      ear: new THREE.SphereGeometry(0.019, 10, 8),
      moustache: buildMoustacheGeo(),
      beard: buildBeardGeo(),

      // Varied 1905 headgear
      slouchBrim: slouch.brim,
      slouchCrown: slouch.crown,
      hatBand: new THREE.CylinderGeometry(0.109, 0.113, 0.026, 20, 1, true),
      serviceCrown: new THREE.CylinderGeometry(0.112, 0.102, 0.082, 20),
      serviceTop: new THREE.SphereGeometry(0.112, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
      capPeak: new THREE.CylinderGeometry(0.118, 0.122, 0.010, 16, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
      flatCapCrown: new THREE.SphereGeometry(0.124, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),

      // Sculpted leather-gloved hands
      handPalm: new THREE.SphereGeometry(0.036, 10, 8),
      handFingers: new THREE.CylinderGeometry(0.022, 0.020, 0.046, 8),

      // Fitted leather webbing, pouches, cartridges, haversack & canteen
      waistBelt: new THREE.CylinderGeometry(0.161, 0.163, 0.052, 24, 1, true),
      buckle: new THREE.BoxGeometry(0.056, 0.056, 0.016),
      pouch: new THREE.BoxGeometry(0.074, 0.086, 0.044),
      haversack: new THREE.BoxGeometry(0.058, 0.19, 0.175),
      canteen: new THREE.CylinderGeometry(0.064, 0.064, 0.042, 14),
      bandolierStrap: bandolier.geo,
      cartridgeCase: new THREE.CylinderGeometry(0.0062, 0.0070, 0.050, 7),
      cartridgeTip: new THREE.ConeGeometry(0.0058, 0.019, 7),
      button: new THREE.SphereGeometry(0.0095, 8, 6),

      // Detailed 1905 Lee-Enfield / Martini-Henry carbine components
      rifleButt: new THREE.BoxGeometry(0.038, 0.084, 0.25),
      rifleGrip: new THREE.CylinderGeometry(0.017, 0.020, 0.12, 8),
      rifleForend: new THREE.CylinderGeometry(0.021, 0.025, 0.44, 10),
      rifleReceiver: new THREE.BoxGeometry(0.034, 0.042, 0.18),
      rifleMag: new THREE.BoxGeometry(0.024, 0.058, 0.064),
      rifleBarrel: new THREE.CylinderGeometry(0.0115, 0.0145, 0.68, 10),
      rifleBand: new THREE.CylinderGeometry(0.024, 0.024, 0.022, 10),
      rifleBolt: new THREE.CylinderGeometry(0.006, 0.006, 0.052, 6),
      rifleSight: new THREE.BoxGeometry(0.008, 0.024, 0.014)
    };
    geos.shockRing.rotateX(-Math.PI / 2);
    geos.scorchQuad.rotateX(-Math.PI / 2);
    geos.muzzle.rotateX(Math.PI / 2);
    geos.muzzle.translate(0, 0, 0.19);
    geos.ear.scale(0.42, 1.32, 0.80);
    geos.handPalm.scale(0.82, 1.12, 0.72);
    geos.waistBelt.scale(1.01, 1.0, 0.69);
    geos.canteen.rotateZ(Math.PI / 2);
    geos.rifleBarrel.rotateX(Math.PI / 2);
    geos.rifleForend.rotateX(Math.PI / 2);
    geos.rifleBand.rotateX(Math.PI / 2);
    geos.rifleGrip.rotateX(Math.PI / 2 - 0.36);
    geos.rifleBolt.rotateZ(Math.PI / 2);

    const mats = {
      barrel: new THREE.MeshStandardMaterial({
        map: kegPBR.map, bumpMap: kegPBR.bumpMap, bumpScale: 0.018,
        roughnessMap: kegPBR.roughnessMap, roughness: 0.88, metalness: 0.02
      }),
      barrelHoop: new THREE.MeshStandardMaterial({ color: '#242322', roughness: 0.54, metalness: 0.76, side: THREE.DoubleSide }),
      oakStave: new THREE.MeshStandardMaterial({
        map: kegPBR.map, color: '#8a6b52', bumpMap: kegPBR.bumpMap, bumpScale: 0.016,
        roughness: 0.90, side: THREE.DoubleSide
      }),
      charredStave: new THREE.MeshStandardMaterial({ color: '#2b1f18', roughness: 0.96, side: THREE.DoubleSide }),
      iron: new THREE.MeshStandardMaterial({ color: '#2b2e34', roughness: 0.44, metalness: 0.72 }),
      bluedSteel: new THREE.MeshStandardMaterial({ color: '#202630', roughness: 0.34, metalness: 0.84 }),
      bomb: new THREE.MeshStandardMaterial({ color: '#232428', roughness: 0.56, metalness: 0.62 }),
      fuseCord: new THREE.MeshStandardMaterial({ color: '#9c8662', roughness: 0.94 }),
      ember: new THREE.MeshBasicMaterial({ color: '#ff6611' }),
      spark: new THREE.MeshBasicMaterial({ color: '#ffe57a' }),
      muzzle: new THREE.MeshBasicMaterial({ color: '#ffe07a', transparent: true, opacity: 0.92 }),
      brass: new THREE.MeshStandardMaterial({ color: '#c49a3c', roughness: 0.32, metalness: 0.86 }),
      nickel: new THREE.MeshStandardMaterial({ color: '#c6c9cc', roughness: 0.30, metalness: 0.82 }),
      walnut: new THREE.MeshStandardMaterial({ map: walnut.map, bumpMap: walnut.bumpMap, bumpScale: 0.008, roughness: 0.44, metalness: 0.04 }),

      // Weathered human faces & textured neck/nose/ear skin (3 distinct individuals)
      faces: [face0, face1, face2].map((f) => new THREE.MeshStandardMaterial({
        map: f.map, bumpMap: f.bumpMap, bumpScale: 0.004,
        roughnessMap: f.roughnessMap, roughness: 0.84, metalness: 0.0
      })),
      skins: [skinDetail0, skinDetail1, skinDetail2].map((s) => new THREE.MeshStandardMaterial({
        map: s.map, bumpMap: s.bumpMap, bumpScale: 0.003, roughness: 0.72, metalness: 0.0
      })),
      neckSkins: [skinDetail0, skinDetail1, skinDetail2].map((s) => new THREE.MeshStandardMaterial({
        map: s.map, bumpMap: s.bumpMap, bumpScale: 0.003, roughness: 0.74, metalness: 0.0, vertexColors: true
      })),
      hairs: [
        new THREE.MeshStandardMaterial({ color: '#2c1e15', bumpMap: woolCharcoal.bumpMap, bumpScale: 0.010, roughness: 0.92 }),
        new THREE.MeshStandardMaterial({ color: '#1e1916', bumpMap: woolCharcoal.bumpMap, bumpScale: 0.010, roughness: 0.92 }),
        new THREE.MeshStandardMaterial({ color: '#4a3322', bumpMap: woolCharcoal.bumpMap, bumpScale: 0.010, roughness: 0.90 })
      ],

      // Heavy Edwardian wool greatcoats (vertexColors: true for baked crevice AO!)
      coatRed: new THREE.MeshStandardMaterial({
        map: woolCrimson.map, bumpMap: woolCrimson.bumpMap, bumpScale: 0.015,
        roughnessMap: woolCrimson.roughnessMap, roughness: 0.95, side: THREE.DoubleSide, vertexColors: true
      }),
      coatDark: new THREE.MeshStandardMaterial({
        map: woolCharcoal.map, bumpMap: woolCharcoal.bumpMap, bumpScale: 0.015,
        roughnessMap: woolCharcoal.roughnessMap, roughness: 0.95, side: THREE.DoubleSide, vertexColors: true
      }),
      coatKhaki: new THREE.MeshStandardMaterial({
        map: woolKhaki.map, bumpMap: woolKhaki.bumpMap, bumpScale: 0.015,
        roughnessMap: woolKhaki.roughnessMap, roughness: 0.95, side: THREE.DoubleSide, vertexColors: true
      }),
      // Rigid coat accents (lapels, epaulettes — without vertexColors)
      coatRedTrim: new THREE.MeshStandardMaterial({
        map: woolCrimson.map, bumpMap: woolCrimson.bumpMap, bumpScale: 0.014, roughness: 0.92
      }),
      coatDarkTrim: new THREE.MeshStandardMaterial({
        map: woolCharcoal.map, bumpMap: woolCharcoal.bumpMap, bumpScale: 0.014, roughness: 0.92
      }),
      coatKhakiTrim: new THREE.MeshStandardMaterial({
        map: woolKhaki.map, bumpMap: woolKhaki.bumpMap, bumpScale: 0.014, roughness: 0.92
      }),
      pantsTan: new THREE.MeshStandardMaterial({
        map: woolBreechesTan.map, bumpMap: woolBreechesTan.bumpMap, bumpScale: 0.013, roughness: 0.92, vertexColors: true
      }),
      pantsDark: new THREE.MeshStandardMaterial({
        map: woolBreechesDark.map, bumpMap: woolBreechesDark.bumpMap, bumpScale: 0.013, roughness: 0.92, vertexColors: true
      }),
      putteeTan: new THREE.MeshStandardMaterial({
        map: putteeKhaki.map, bumpMap: putteeKhaki.bumpMap, bumpScale: 0.018, roughness: 0.94, vertexColors: true
      }),
      putteeDark: new THREE.MeshStandardMaterial({
        map: putteeDark.map, bumpMap: putteeDark.bumpMap, bumpScale: 0.018, roughness: 0.94, vertexColors: true
      }),
      tweedCap: new THREE.MeshStandardMaterial({
        map: woolTweedCap.map, bumpMap: woolTweedCap.bumpMap, bumpScale: 0.015, roughness: 0.92
      }),
      leather: new THREE.MeshStandardMaterial({
        map: leatherSaddle.map, bumpMap: leatherSaddle.bumpMap, bumpScale: 0.012,
        roughnessMap: leatherSaddle.roughnessMap, roughness: 0.64, metalness: 0.06
      }),
      boots: new THREE.MeshStandardMaterial({
        map: leatherBoot.map, bumpMap: leatherBoot.bumpMap, bumpScale: 0.012,
        roughnessMap: leatherBoot.roughnessMap, roughness: 0.62, metalness: 0.08, vertexColors: true
      }),
      gloves: new THREE.MeshStandardMaterial({
        map: leatherGlove.map, bumpMap: leatherGlove.bumpMap, bumpScale: 0.010,
        roughnessMap: leatherGlove.roughnessMap, roughness: 0.62, metalness: 0.06
      }),
      patentPeak: new THREE.MeshStandardMaterial({ color: '#1b1a1c', roughness: 0.24, metalness: 0.15 }),
      canvasBag: new THREE.MeshStandardMaterial({
        map: woolBreechesTan.map, color: '#9c9278', bumpMap: woolBreechesTan.bumpMap, bumpScale: 0.012, roughness: 0.94
      }),
      sashRed: new THREE.MeshStandardMaterial({
        map: woolCrimson.map, color: '#a82820', bumpMap: woolCrimson.bumpMap, bumpScale: 0.012, roughness: 0.88
      }),
      scarfDark: new THREE.MeshStandardMaterial({
        map: woolCharcoal.map, color: '#463f35', bumpMap: woolCharcoal.bumpMap, bumpScale: 0.012, roughness: 0.92
      }),
      hatFeltBrown: new THREE.MeshStandardMaterial({
        map: woolTweedCap.map, color: '#6b533e', bumpMap: woolTweedCap.bumpMap, bumpScale: 0.015, roughness: 0.92, side: THREE.DoubleSide
      }),
      hatFeltDark: new THREE.MeshStandardMaterial({
        map: woolCharcoal.map, color: '#46413d', bumpMap: woolCharcoal.bumpMap, bumpScale: 0.015, roughness: 0.92, side: THREE.DoubleSide
      })
    };

    return {
      geos, mats, textures, cartSlots: bandolier.cartSlots,
      fireballTex, smokePlumeTex, sparkTex, scorchTex
    };
  }

  function createDetailedBombMesh() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(shared.geos.bomb, shared.mats.bomb);
    body.castShadow = true;
    g.add(body);
    const seam = new THREE.Mesh(shared.geos.bombBand, shared.mats.iron);
    seam.rotation.x = Math.PI / 2;
    g.add(seam);
    const collar = new THREE.Mesh(shared.geos.bombCollar, shared.mats.brass);
    collar.position.y = 0.082;
    g.add(collar);
    const fuse = new THREE.Mesh(shared.geos.bombFuse, shared.mats.fuseCord);
    g.add(fuse);
    const spark = new THREE.Mesh(shared.geos.spark, shared.mats.spark);
    spark.position.set(0.036, 0.150, 0.022);
    const ember = new THREE.Mesh(shared.geos.spark, shared.mats.ember);
    ember.scale.setScalar(0.65);
    spark.add(ember);
    g.add(spark);
    return { group: g, spark };
  }

  function createDetailedRifle() {
    // Oriented along +Z (barrel forward, +Y up toward sights) with pistol grip near origin (0,0,0)
    const g = new THREE.Group();
    const butt = new THREE.Mesh(shared.geos.rifleButt, shared.mats.walnut);
    butt.position.set(0, -0.022, -0.22);
    butt.rotation.x = 0.10;
    butt.castShadow = true;
    g.add(butt);

    const grip = new THREE.Mesh(shared.geos.rifleGrip, shared.mats.walnut);
    grip.position.set(0, -0.008, -0.04);
    g.add(grip);

    const forend = new THREE.Mesh(shared.geos.rifleForend, shared.mats.walnut);
    forend.position.set(0, 0.006, 0.25);
    forend.castShadow = true;
    g.add(forend);

    const receiver = new THREE.Mesh(shared.geos.rifleReceiver, shared.mats.bluedSteel);
    receiver.position.set(0, 0.016, 0.05);
    g.add(receiver);

    const mag = new THREE.Mesh(shared.geos.rifleMag, shared.mats.bluedSteel);
    mag.position.set(0, -0.022, 0.075);
    g.add(mag);

    const bolt = new THREE.Mesh(shared.geos.rifleBolt, shared.mats.nickel);
    bolt.position.set(0.024, 0.022, 0.03);
    g.add(bolt);

    const barrel = new THREE.Mesh(shared.geos.rifleBarrel, shared.mats.bluedSteel);
    barrel.position.set(0, 0.022, 0.34);
    barrel.castShadow = true;
    g.add(barrel);

    for (const bz of [0.22, 0.44]) {
      const band = new THREE.Mesh(shared.geos.rifleBand, shared.mats.brass);
      band.position.set(0, 0.012, bz);
      g.add(band);
    }

    const frontSight = new THREE.Mesh(shared.geos.rifleSight, shared.mats.bluedSteel);
    frontSight.position.set(0, 0.036, 0.65);
    g.add(frontSight);

    const rearSight = new THREE.Mesh(shared.geos.rifleSight, shared.mats.bluedSteel);
    rearSight.position.set(0, 0.040, 0.16);
    rearSight.scale.set(1.4, 0.7, 1.5);
    g.add(rearSight);

    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.022, 0.70);
    g.add(muzzle);

    return { group: g, muzzle };
  }

  function createMercenary(idx) {
    const isRedSquad = idx % 2 === 0;
    const coatStyle = idx % 3; // 0: weathered oxblood crimson, 1: charcoal greatcoat, 2: Boer-War olive khaki
    const coatMat = coatStyle === 0 ? shared.mats.coatRed : (coatStyle === 1 ? shared.mats.coatDark : shared.mats.coatKhaki);
    const coatTrimMat = coatStyle === 0 ? shared.mats.coatRedTrim : (coatStyle === 1 ? shared.mats.coatDarkTrim : shared.mats.coatKhakiTrim);
    const pantsMat = coatStyle === 1 ? shared.mats.pantsDark : shared.mats.pantsTan;
    const putteeMat = coatStyle === 1 ? shared.mats.putteeDark : shared.mats.putteeTan;
    const faceVar = idx % 3;
    const hatType = idx % 3; // 0: colonial pinned slouch hat, 1: peaked field service cap, 2: tweed flat cap
    const beardStyle = (idx + 1) % 3; // 0: handlebar moustache, 1: full field beard + moustache, 2: waxed moustache + stubble

    const root = new THREE.Group();

    // ---- 11-BONE HUMANOID SKELETON (binds seamless GPU-skinned coat & trousers with ZERO ball joints!) ----
    const rootPelvis = new THREE.Bone(); rootPelvis.position.set(0, 0.87, 0);
    const spineChest = new THREE.Bone(); spineChest.position.set(0, 0.14, 0);        // bind y = 1.01
    const neckHead   = new THREE.Bone(); neckHead.position.set(0, 0.43, 0.008);      // bind y = 1.44
    const shoulderL  = new THREE.Bone(); shoulderL.position.set(-0.215, 0.34, -0.005); // bind y = 1.35
    const elbowL     = new THREE.Bone(); elbowL.position.set(0, -0.265, 0);          // bind y = 1.085
    const shoulderR  = new THREE.Bone(); shoulderR.position.set( 0.215, 0.34, -0.005); // bind y = 1.35
    const elbowR     = new THREE.Bone(); elbowR.position.set(0, -0.265, 0);          // bind y = 1.085
    const hipL       = new THREE.Bone(); hipL.position.set(-0.100, -0.01, 0);        // bind y = 0.86
    const kneeL      = new THREE.Bone(); kneeL.position.set(0, -0.405, 0);           // bind y = 0.455
    const hipR       = new THREE.Bone(); hipR.position.set( 0.100, -0.01, 0);        // bind y = 0.86
    const kneeR      = new THREE.Bone(); kneeR.position.set(0, -0.405, 0);           // bind y = 0.455

    root.add(rootPelvis);
    rootPelvis.add(spineChest, hipL, hipR);
    spineChest.add(neckHead, shoulderL, shoulderR);
    shoulderL.add(elbowL);
    shoulderR.add(elbowR);
    hipL.add(kneeL);
    hipR.add(kneeR);

    const bones = [
      rootPelvis, spineChest, neckHead,
      shoulderL, elbowL, shoulderR, elbowR,
      hipL, kneeL, hipR, kneeR
    ];
    const skeleton = new THREE.Skeleton(bones);

    // Seamless GPU-skinned Greatcoat (torso + integrated folded collar + continuous sleeves + draped skirt!)
    const coatMesh = new THREE.SkinnedMesh(shared.geos.coatSkinned, coatMat);
    coatMesh.castShadow = true;
    coatMesh.receiveShadow = true;
    coatMesh.frustumCulled = false;
    root.add(coatMesh);

    // Seamless GPU-skinned Trousers & Wrapped Puttees (multi-material, ZERO knee spheres!)
    const legsMesh = new THREE.SkinnedMesh(shared.geos.legsSkinned, [pantsMat, putteeMat]);
    legsMesh.castShadow = true;
    legsMesh.receiveShadow = true;
    legsMesh.frustumCulled = false;
    root.add(legsMesh);

    // Bind skeleton in neutral identity pose BEFORE applying individual scale/world position!
    root.updateMatrixWorld(true);
    coatMesh.bind(skeleton);
    legsMesh.bind(skeleton);

    // ---- TORSO TAILORING & FITTED WEBBING (parented to spineChest / rootPelvis) ----
    // Tucked woollen cravat nested snugly inside collar opening (no floating torus!)
    const cravat = new THREE.Mesh(shared.geos.cravat, isRedSquad ? shared.mats.scarfDark : shared.mats.sashRed);
    cravat.position.set(0, 0.422, 0.002);
    spineChest.add(cravat);

    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(shared.geos.lapel, coatTrimMat);
      lapel.position.set(side * 0.056, 0.295, 0.130);
      lapel.rotation.set(-0.14, side * 0.24, -side * 0.22);
      spineChest.add(lapel);

      const ep = new THREE.Mesh(shared.geos.epaulette, coatTrimMat);
      ep.position.set(side * 0.158, 0.370, 0.0);
      ep.rotation.z = -side * 0.26;
      spineChest.add(ep);

      const epBtn = new THREE.Mesh(shared.geos.button, shared.mats.brass);
      epBtn.position.set(side * 0.114, 0.386, 0.002);
      spineChest.add(epBtn);

      // Double-breasted brass coat buttons down front
      for (let b = 0; b < 4; b++) {
        const btn = new THREE.Mesh(shared.geos.button, shared.mats.brass);
        btn.position.set(side * 0.044, 0.06 + b * 0.068, 0.132 - Math.abs(b - 1.5) * 0.005);
        spineChest.add(btn);
      }
    }

    // Tightly fitted flat stitched leather chest bandolier + 7 gleaming brass .303 cartridges (ZERO floating loop!)
    const bandolierMesh = new THREE.Mesh(
      shared.geos.bandolierStrap,
      coatStyle === 1 ? shared.mats.sashRed : shared.mats.leather
    );
    bandolierMesh.castShadow = true;
    spineChest.add(bandolierMesh);

    for (const slot of shared.cartSlots) {
      const cart = new THREE.Group();
      cart.position.copy(slot.pos);
      cart.rotation.set(0, slot.yaw, -0.52);
      const casing = new THREE.Mesh(shared.geos.cartridgeCase, shared.mats.brass);
      const tip = new THREE.Mesh(shared.geos.cartridgeTip, shared.mats.nickel);
      tip.position.y = 0.034;
      cart.add(casing, tip);
      spineChest.add(cart);
    }

    // Waist belt, brass buckle, ammo pouches, haversack & canteen (mounted cleanly clear of coat skirt!)
    const waistBelt = new THREE.Mesh(shared.geos.waistBelt, shared.mats.leather);
    waistBelt.position.y = 0.112;
    rootPelvis.add(waistBelt);

    const buckle = new THREE.Mesh(shared.geos.buckle, shared.mats.brass);
    buckle.position.set(0, 0.112, 0.112);
    rootPelvis.add(buckle);

    for (const side of [-1, 1]) {
      const pouch = new THREE.Mesh(shared.geos.pouch, shared.mats.leather);
      pouch.position.set(side * 0.126, 0.098, 0.088);
      pouch.rotation.y = side * 0.44;
      pouch.castShadow = true;
      rootPelvis.add(pouch);

      const pStud = new THREE.Mesh(shared.geos.button, shared.mats.brass);
      pStud.position.set(side * 0.136, 0.092, 0.112);
      rootPelvis.add(pStud);
    }

    const haversack = new THREE.Mesh(shared.geos.haversack, shared.mats.canvasBag);
    haversack.position.set(-0.215, 0.02, -0.050);
    haversack.rotation.set(0.06, 0.25, -0.22);
    haversack.castShadow = true;
    rootPelvis.add(haversack);

    // Authentic 1905 felt-covered Edwardian water bottle tucked cleanly outside right waist belt
    const canteen = new THREE.Mesh(shared.geos.canteen, shared.mats.canvasBag);
    canteen.position.set(0.205, 0.035, -0.052);
    canteen.rotation.set(0, -0.35, 0.20);
    rootPelvis.add(canteen);

    // ---- SCULPTED HEAD, TEXTURED NECK, 3D HAIR VOLUME, FACIAL HAIR & EDWARDIAN HEADGEAR ----
    const neck = new THREE.Mesh(shared.geos.neck, shared.mats.neckSkins[faceVar]);
    neck.position.set(0, 0.025, -0.004);
    neckHead.add(neck);

    const headCenterY = 0.155;
    const skull = new THREE.Mesh(shared.geos.head, shared.mats.faces[faceVar]);
    skull.position.y = headCenterY;
    skull.castShadow = true;
    skull.receiveShadow = true;
    neckHead.add(skull);

    // 3D sculpted back-of-head & nape hair volume
    const hairMat = shared.mats.hairs[faceVar];
    const hairCap = new THREE.Mesh(shared.geos.hairCap, hairMat);
    hairCap.position.set(0, headCenterY + 0.002, -0.004);
    hairCap.castShadow = true;
    neckHead.add(hairCap);

    // 3D sculpted weathered nose & ears matching the face complexion
    const nose = new THREE.Mesh(shared.geos.nose, shared.mats.skins[faceVar]);
    nose.position.set(0, headCenterY - 0.008, 0.098);
    neckHead.add(nose);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(shared.geos.ear, shared.mats.skins[faceVar]);
      ear.position.set(side * 0.088, headCenterY + 0.002, -0.006);
      ear.rotation.y = -side * 0.35;
      neckHead.add(ear);
    }

    // 3D Edwardian moustache & optional full field beard
    const stache = new THREE.Mesh(shared.geos.moustache, hairMat);
    stache.position.set(0, headCenterY - 0.044, 0.092);
    if (beardStyle === 2) stache.scale.set(1.18, 0.92, 1.0);
    neckHead.add(stache);

    if (beardStyle === 1) {
      const beard = new THREE.Mesh(shared.geos.beard, hairMat);
      beard.position.set(0, headCenterY - 0.004, 0.006);
      neckHead.add(beard);
    }

    // Authentic 1905 Headgear (3 distinct sunlit felt & tweed silhouettes)
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, headCenterY + 0.058, -0.004);
    if (hatType === 0) {
      const hatMat = isRedSquad ? shared.mats.hatFeltBrown : shared.mats.hatFeltDark;
      const brim = new THREE.Mesh(shared.geos.slouchBrim, hatMat);
      brim.castShadow = true;
      hatGroup.add(brim);
      const crown = new THREE.Mesh(shared.geos.slouchCrown, hatMat);
      crown.castShadow = true;
      hatGroup.add(crown);
      const hband = new THREE.Mesh(shared.geos.hatBand, shared.mats.leather);
      hband.position.y = 0.016;
      hband.scale.set(0.92, 1.0, 1.13);
      hatGroup.add(hband);
      const pin = new THREE.Mesh(shared.geos.button, shared.mats.brass);
      pin.position.set(0.118, 0.045, 0.01);
      hatGroup.add(pin);
      hatGroup.rotation.set(-0.08, 0, isRedSquad ? -0.06 : 0.05);
    } else if (hatType === 1) {
      const capMat = coatStyle === 1 ? shared.mats.hatFeltDark : shared.mats.tweedCap;
      const sc = new THREE.Mesh(shared.geos.serviceCrown, capMat);
      sc.position.y = 0.042;
      sc.scale.set(0.96, 1.0, 1.10);
      sc.castShadow = true;
      hatGroup.add(sc);
      const st = new THREE.Mesh(shared.geos.serviceTop, capMat);
      st.position.y = 0.070;
      st.scale.set(1.02, 0.42, 1.15);
      hatGroup.add(st);
      const peak = new THREE.Mesh(shared.geos.capPeak, shared.mats.patentPeak);
      peak.position.set(0, 0.008, 0.056);
      peak.rotation.x = 0.24;
      hatGroup.add(peak);
      const band = new THREE.Mesh(shared.geos.hatBand, shared.mats.leather);
      band.position.y = 0.016;
      band.scale.set(0.94, 0.85, 1.08);
      hatGroup.add(band);
      const badge = new THREE.Mesh(shared.geos.button, shared.mats.brass);
      badge.position.set(0, 0.048, 0.116);
      hatGroup.add(badge);
      hatGroup.rotation.set(0.06, 0, -0.04);
    } else {
      const fc = new THREE.Mesh(shared.geos.flatCapCrown, shared.mats.tweedCap);
      fc.position.set(0, 0.012, 0.012);
      fc.scale.set(0.95, 0.62, 1.16);
      fc.castShadow = true;
      hatGroup.add(fc);
      const peak = new THREE.Mesh(shared.geos.capPeak, shared.mats.tweedCap);
      peak.position.set(0, 0.010, 0.060);
      peak.rotation.x = 0.18;
      hatGroup.add(peak);
      hatGroup.rotation.set(0.09, 0, 0.05);
    }
    neckHead.add(hatGroup);

    // ---- SCULPTED ANATOMICAL LACE-UP HOBNAIL BOOTS (parented to kneeL / kneeR at ankle y = -0.350) ----
    function attachBoot(kneeBone) {
      const ankle = new THREE.Group();
      ankle.position.set(0, -0.350, 0);
      const bootMesh = new THREE.Mesh(shared.geos.boot, shared.mats.boots);
      bootMesh.castShadow = true;
      bootMesh.receiveShadow = true;
      ankle.add(bootMesh);
      kneeBone.add(ankle);
      return ankle;
    }
    const ankleL = attachBoot(kneeL);
    const ankleR = attachBoot(kneeR);

    // ---- SCULPTED LEATHER-GLOVED HANDS + BOMB + NON-CLIPPING LEE-ENFIELD CARBINE ----
    function attachHand(elbowBone) {
      const palm = new THREE.Mesh(shared.geos.handPalm, shared.mats.gloves);
      palm.position.set(0, -0.246, 0.008);
      palm.castShadow = true;
      elbowBone.add(palm);

      const fingers = new THREE.Mesh(shared.geos.handFingers, shared.mats.gloves);
      fingers.position.set(0, -0.264, 0.022);
      fingers.rotation.x = 0.55;
      elbowBone.add(fingers);
    }
    attachHand(elbowL);
    attachHand(elbowR);

    // Left gloved hand holds ribbed cast-iron hand grenade clear of coat skirt
    const heldBombObj = createDetailedBombMesh();
    heldBombObj.group.position.set(-0.024, -0.275, 0.056);
    elbowL.add(heldBombObj.group);

    // Right gloved hand grips 1905 Lee-Enfield carbine cleanly OUTSIDE the right forearm at combat ready (ZERO clipping!)
    const rifleObj = createDetailedRifle();
    rifleObj.group.position.set(0.052, -0.232, 0.048);
    rifleObj.group.rotation.set(Math.PI / 2 - 0.26, -0.08, 0);
    elbowR.add(rifleObj.group);

    // Subtle natural individual height & build variation (1.69 m .. 1.85 m)
    const heightScale = 0.96 + ((idx * 37) % 10) * 0.010;
    const widthScale = 0.96 + ((idx * 53) % 9) * 0.011;
    root.scale.set(widthScale, heightScale, widthScale);

    const startIdx = idx % allWaypoints.length;
    const [sx, sz] = allWaypoints[startIdx];
    const ox = sx + (Math.random() - 0.5) * 2.2;
    const oz = sz + (Math.random() - 0.5) * 2.2;
    root.position.set(ox, getTerrainHeight(ox, oz), oz);
    battleGroup.add(root);

    return {
      root, skeleton,
      rootPelvis, spineChest, head: neckHead,
      legL: hipL, kneeL, ankleL,
      legR: hipR, kneeR, ankleR,
      armL: shoulderL, elbowL,
      armR: shoulderR, elbowR,
      heldBomb: heldBombObj.group, heldSpark: heldBombObj.spark,
      gunMuzzle: rifleObj.muzzle,
      isRedSquad,
      phase: idx * 1.37,
      wpIdx: (startIdx + 1) % allWaypoints.length,
      // Natural tactical locomotion & state machine (walk / run / aim / throw / flinch)
      state: idx % 3 === 0 ? 'walk' : 'run',
      stateTimer: 1.8 + Math.random() * 3.2,
      walkSpeed: 1.48 + Math.random() * 0.34,
      runSpeed: 3.15 + Math.random() * 1.15,
      curSpeed: idx % 3 === 0 ? 1.6 : 3.2,
      yawRate: 0,
      stride: Math.random() * Math.PI * 2,
      throwCooldown: 1.2 + Math.random() * 2.8,
      shootCooldown: 1.8 + Math.random() * 3.8,
      throwTarget: null,
      throwReleased: false,
      aimFired: false,
      lookYaw: 0,
      flinchYaw: 0,
      dir: isRedSquad ? 1 : -1,
      inYard: idx >= 9
    };
  }

  function createBarrel(spotIdx) {
    const [bx, bz] = barrelSpots[spotIdx % barrelSpots.length];
    const x = bx + (Math.random() - 0.5) * 0.9;
    const z = bz + (Math.random() - 0.5) * 0.9;
    const gy = getTerrainHeight(x, z);

    const g = new THREE.Group();
    const keg = new THREE.Mesh(shared.geos.barrelKeg, shared.mats.barrel);
    keg.castShadow = true;
    keg.receiveShadow = true;
    g.add(keg);

    // 4 forged riveted black-iron hoops hugging the curved coopered oak bilge
    const hoopSpecs = [
      [shared.geos.barrelHoopEnd, 0.11, false],
      [shared.geos.barrelHoopMid, 0.28, false],
      [shared.geos.barrelHoopMid, 0.62, true],
      [shared.geos.barrelHoopEnd, 0.79, true]
    ];
    for (const [hGeo, hy, flip] of hoopSpecs) {
      const hoop = new THREE.Mesh(hGeo, shared.mats.barrelHoop);
      hoop.position.y = hy;
      if (flip) hoop.rotation.z = Math.PI;
      g.add(hoop);
    }

    // Recessed top wooden bung + braided hemp gunpowder fuse
    const bung = new THREE.Mesh(shared.geos.barrelBung, shared.mats.walnut);
    bung.position.set(0, 0.872, 0);
    g.add(bung);
    const fuseMesh = new THREE.Mesh(shared.geos.barrelFuse, shared.mats.fuseCord);
    g.add(fuseMesh);

    // Sputtering glowing fuse spark sprite (visible & spraying sparks only once lit!)
    const fuseMat = new THREE.SpriteMaterial({
      map: shared.sparkTex, color: 0xffe498,
      transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const fuseSpark = new THREE.Sprite(fuseMat);
    fuseSpark.position.set(0.092, 0.975, 0.052);
    fuseSpark.scale.setScalar(0.24);
    fuseSpark.visible = false;
    g.add(fuseSpark);

    g.position.set(x, gy, z);
    g.rotation.y = Math.random() * Math.PI * 2;
    battleGroup.add(g);

    return {
      spotIdx, group: g, fuseSpark, fuseMat, x, y: gy, z,
      state: 'intact', // 'intact' | 'lit' | 'respawning'
      fuse: 0,
      sparkEmit: 0,
      respawnTimer: 0
    };
  }

  function spawnSparkParticle(x, y, z, vx, vy, vz, size = 0.12, life = 0.55, colorHex = 0xffbb44) {
    const mat = new THREE.SpriteMaterial({
      map: shared.sparkTex, color: colorHex,
      transparent: true, opacity: 1.0, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.setScalar(size);
    battleGroup.add(sp);
    sparks.push({ sprite: sp, mat, vx, vy, vz, size, life, maxLife: life });
  }

  function spawnSmokeSprite(x, y, z, vx, vy, vz, startSize, endSize, life, colorHex, opacity = 0.62) {
    const mat = new THREE.SpriteMaterial({
      map: shared.smokePlumeTex, color: colorHex,
      transparent: true, opacity, depthWrite: false, rotation: Math.random() * Math.PI * 2
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.setScalar(startSize);
    battleGroup.add(sp);
    smokes.push({
      sprite: sp, mat, vx, vy, vz,
      startSize, endSize, baseOpacity: opacity,
      rotSpd: (Math.random() - 0.5) * 0.9,
      life, maxLife: life
    });
  }

  function throwBomb(merc, barrel) {
    merc.root.updateMatrixWorld(true);
    const start = new THREE.Vector3();
    merc.heldBomb.getWorldPosition(start);
    const end = new THREE.Vector3(barrel.x, barrel.y + 0.88, barrel.z);
    const bombObj = createDetailedBombMesh();
    bombObj.group.position.copy(start);
    battleGroup.add(bombObj.group);

    const dist = start.distanceTo(end);
    const dur = Math.max(0.45, Math.min(0.95, dist / 11.2));
    bombs.push({
      mesh: bombObj.group, spark: bombObj.spark, start, end, barrel,
      t: 0, dur, arcH: 1.7 + Math.min(2.4, dist * 0.17), sparkTimer: 0
    });
  }

  function spawnMuzzleFlash(merc) {
    merc.root.updateMatrixWorld(true);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    merc.gunMuzzle.getWorldPosition(pos);
    merc.gunMuzzle.getWorldQuaternion(quat);

    const m = new THREE.Mesh(shared.geos.muzzle, shared.mats.muzzle.clone());
    m.position.copy(pos);
    m.quaternion.copy(quat);
    battleGroup.add(m);
    muzzleFlashes.push({ mesh: m, life: 0.085, maxLife: 0.085 });

    // Bright hot flash sprite + curling white-grey cordite gunsmoke puff right from barrel tip
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    spawnSparkParticle(pos.x, pos.y, pos.z, fwd.x * 2.5, fwd.y * 2.5, fwd.z * 2.5, 0.36, 0.09, 0xfff0b8);
    spawnSmokeSprite(
      pos.x + fwd.x * 0.14, pos.y + fwd.y * 0.14, pos.z + fwd.z * 0.14,
      fwd.x * 1.6 + (Math.random() - 0.5) * 0.3,
      0.55 + Math.random() * 0.35,
      fwd.z * 1.6 + (Math.random() - 0.5) * 0.3,
      0.26, 1.35, 1.25, 0xc8c4bc, 0.50
    );

    audio?.playMusket(pos.distanceTo(camera.position));
  }

  function detonateBarrel(b) {
    b.state = 'respawning';
    b.respawnTimer = 6.0 + Math.random() * 4.5;
    b.group.visible = false;
    b.fuseSpark.visible = false;

    barrelsBlown++;
    if (countEl) countEl.textContent = String(barrelsBlown);

    const origin = new THREE.Vector3(b.x, b.y + 0.52, b.z);
    const camDist = origin.distanceTo(camera.position);
    audio?.playBoom(camDist);

    // Distance-scaled camera screen shake!
    const shake = Math.max(0, Math.min(0.28, 2.8 / (6 + camDist * 0.9)));
    shakeMag = Math.max(shakeMag, shake);

    // Trigger natural flinch / duck reaction in nearby mercenaries within 9.5 m!
    for (const m of mercs) {
      const mdx = b.x - m.root.position.x;
      const mdz = b.z - m.root.position.z;
      const md = Math.hypot(mdx, mdz);
      if (md < 9.5 && m.state !== 'flinch') {
        m.state = 'flinch';
        m.stateTimer = 0.42 + Math.random() * 0.22;
        m.flinchYaw = Math.atan2(mdx, mdz);
      }
    }

    // Activate one of the pooled orange explosion PointLights (illuminating surrounding 1905 brick & wet cobbles!)
    const lightSlot = flashLights.reduce((best, l) => (l.life < best.life ? l : best), flashLights[0]);
    if (lightSlot) {
      lightSlot.light.position.set(b.x, b.y + 1.8, b.z);
      lightSlot.light.intensity = 42;
      lightSlot.life = 0.58;
      lightSlot.maxLife = 0.58;
    }

    // 1. Millisecond blinding incandescent flash core + translucent ground dust pressure wave
    const flashMat = new THREE.SpriteMaterial({
      map: shared.sparkTex, color: 0xfff8dc,
      transparent: true, opacity: 1.0, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const flashSprite = new THREE.Sprite(flashMat);
    flashSprite.position.set(b.x, b.y + 0.72, b.z);
    flashSprite.scale.setScalar(1.4);
    battleGroup.add(flashSprite);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#c9bba4', transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false
    });
    const ring = new THREE.Mesh(shared.geos.shockRing, ringMat);
    ring.position.set(b.x, b.y + 0.08, b.z);
    ring.scale.setScalar(0.45);
    battleGroup.add(ring);
    blasts.push({ flashSprite, flashMat, ring, ringMat, life: 0.52, maxLife: 0.52 });

    // 2. Clustered billowing volumetric fireballs (soft turbulent sprites cooling white-hot -> orange -> ember -> soot!)
    for (let i = 0; i < 11; i++) {
      const isCore = i < 3;
      const ang = (i / 11) * Math.PI * 2 + Math.random() * 0.5;
      const rad = isCore ? Math.random() * 0.22 : 0.28 + Math.random() * 0.55;
      const fMat = new THREE.SpriteMaterial({
        map: shared.fireballTex, color: 0xfff4c8,
        transparent: true, opacity: 0.94, depthWrite: false,
        blending: isCore ? THREE.AdditiveBlending : THREE.NormalBlending,
        rotation: Math.random() * Math.PI * 2
      });
      const fp = new THREE.Sprite(fMat);
      fp.position.set(b.x + Math.cos(ang) * rad, b.y + 0.48 + Math.random() * 0.45, b.z + Math.sin(ang) * rad);
      const s0 = isCore ? 0.65 : 0.55 + Math.random() * 0.35;
      fp.scale.setScalar(s0);
      battleGroup.add(fp);
      const spd = isCore ? 0.45 : 1.1 + Math.random() * 1.9;
      firePuffs.push({
        sprite: fp, mat: fMat, isCore,
        vx: Math.cos(ang) * spd,
        vy: (isCore ? 2.4 : 1.5) + Math.random() * 2.2,
        vz: Math.sin(ang) * spd,
        startSize: s0,
        endSize: (isCore ? 2.8 : 2.6) + Math.random() * 1.4,
        rotSpd: (Math.random() - 0.5) * 2.2,
        life: (isCore ? 0.45 : 0.68) + Math.random() * 0.32,
        maxLife: (isCore ? 0.45 : 0.68) + Math.random() * 0.32
      });
    }

    // 3. Towering rolling black-powder smoke column (soft curling volumetric sprites rising & drifting in the breeze!)
    for (let i = 0; i < 14; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.2 + Math.random() * 1.15;
      const warmTint = i < 4 ? 0x523f32 : (i < 9 ? 0x353230 : 0x222120);
      spawnSmokeSprite(
        b.x + Math.cos(ang) * rad,
        b.y + 0.55 + i * 0.16,
        b.z + Math.sin(ang) * rad,
        Math.cos(ang) * (0.4 + Math.random() * 0.9) + 0.45,
        1.5 + Math.random() * 1.85,
        Math.sin(ang) * (0.4 + Math.random() * 0.9) - 0.25,
        0.95 + Math.random() * 0.55,
        3.4 + Math.random() * 2.2,
        3.2 + Math.random() * 2.2,
        warmTint,
        0.58 + Math.random() * 0.18
      );
    }

    // 4. Shower of 28 glowing incandescent embers & sparks arcing outward and bouncing across the cobbles!
    for (let i = 0; i < 28; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 7.8;
      const vy = 3.5 + Math.random() * 8.2;
      const col = i % 3 === 0 ? 0xfff0b2 : (i % 3 === 1 ? 0xffa632 : 0xff6218);
      spawnSparkParticle(
        b.x + (Math.random() - 0.5) * 0.35,
        b.y + 0.5 + Math.random() * 0.4,
        b.z + (Math.random() - 0.5) * 0.35,
        Math.cos(ang) * spd, vy, Math.sin(ang) * spd,
        0.10 + Math.random() * 0.12,
        0.75 + Math.random() * 1.15,
        col
      );
    }

    // 5. Shattered curved oak barrel staves & twisted iron hoop shards (3 smoking charred splinters!)
    for (let i = 0; i < 16; i++) {
      const isHoop = i >= 12;
      const piece = new THREE.Mesh(
        isHoop ? shared.geos.hoopShard : shared.geos.stave,
        isHoop ? shared.mats.iron : (i % 2 === 0 ? shared.mats.oakStave : shared.mats.charredStave)
      );
      const ang = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = 3.0 + Math.random() * 5.6;
      piece.position.set(b.x + Math.cos(ang) * 0.25, b.y + 0.52 + Math.random() * 0.3, b.z + Math.sin(ang) * 0.25);
      piece.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      if (!isHoop) piece.scale.set(0.75 + Math.random() * 0.45, 0.7 + Math.random() * 0.55, 1.0);
      battleGroup.add(piece);
      debris.push({
        mesh: piece,
        vx: Math.cos(ang) * spd,
        vy: 5.2 + Math.random() * 6.8,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 15,
        ry: (Math.random() - 0.5) * 15,
        rz: (Math.random() - 0.5) * 15,
        smoking: !isHoop && i < 3,
        smokeTick: 0,
        life: 2.8 + Math.random() * 1.4
      });
    }

    // 6. Persistent radial charred black-powder ground scorch decal on the Market Square cobbles!
    const scMat = new THREE.MeshBasicMaterial({
      map: shared.scorchTex, transparent: true, opacity: 0.76,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6
    });
    const scMesh = new THREE.Mesh(shared.geos.scorchQuad, scMat);
    scMesh.position.set(b.x, b.y + 0.04, b.z);
    scMesh.rotation.y = Math.random() * Math.PI * 2;
    battleGroup.add(scMesh);
    scorches.push({ mesh: scMesh, mat: scMat, life: 11.0, maxLife: 11.0 });
  }

  function showBanner() {
    if (bannerEl) bannerEl.remove();
    bannerEl = document.createElement('div');
    bannerEl.id = 'easter-egg-banner';
    bannerEl.className = 'hud-panel';
    bannerEl.innerHTML = `
      <div class="egg-title">EXTRA! EXTRA! &mdash; 1905 BREWERY RAID!</div>
      <div class="egg-sub">Mercenaries are blasting the Lion Brewery ale barrels! &bull; Barrels blown: <strong id="egg-count">0</strong></div>
      <button type="button" id="btn-end-raid" class="pill active">Restore Peace</button>
    `;
    document.body.appendChild(bannerEl);
    countEl = bannerEl.querySelector('#egg-count');
    bannerEl.querySelector('#btn-end-raid').addEventListener('click', () => stop());
  }

  function start() {
    if (active) return;
    active = true;
    barrelsBlown = 0;
    shakeMag = 0;
    shakeOffset.set(0, 0, 0);

    // Open the Lion Brewery carriage gates so mercenaries can raid right into the brewery yard!
    if (lionArch && !lionArch.isGatesOpen()) lionArch.setGatesOpen(true);

    shared = buildSharedResources();
    audio = createBattleAudio();
    battleGroup = new THREE.Group();
    battleGroup.name = 'EasterEggBreweryRaid';
    scene.add(battleGroup);

    // 3 pooled dynamic explosion PointLights (reused so zero runtime shader recompiles!)
    flashLights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xff7722, 0, 26, 1.6);
      l.position.set(0, -50, 0);
      battleGroup.add(l);
      flashLights.push({ light: l, life: 0, maxLife: 0.48 });
    }

    // Spawn 12 running mercenaries (9 in Market Square, 3 raiding inside Brewery Yard!)
    mercs = [];
    for (let i = 0; i < 12; i++) mercs.push(createMercenary(i));

    // Spawn 20 oak powder/ale barrels across Market Square & Brewery Yard
    barrels = [];
    for (let i = 0; i < barrelSpots.length; i++) barrels.push(createBarrel(i));

    bombs = [];
    blasts = [];
    firePuffs = [];
    sparks = [];
    scorches = [];
    debris = [];
    smokes = [];
    muzzleFlashes = [];

    showBanner();
    // Kick off an immediate sizzling opening keg right in Market Square so the action starts organically!
    const openingBarrel = barrels[0];
    if (openingBarrel) {
      openingBarrel.state = 'lit';
      openingBarrel.fuse = 0.75;
      openingBarrel.fuseSpark.visible = true;
    }
    if (onToggle) onToggle(true);
  }

  let shakeApplied = false;

  function applyShake() {
    if (!active || shakeApplied || shakeMag <= 0.002) return;
    camera.position.add(shakeOffset);
    shakeApplied = true;
  }

  function clearShake() {
    if (!shakeApplied) return;
    camera.position.sub(shakeOffset);
    shakeApplied = false;
  }

  function stop() {
    if (!active) return;
    clearShake();
    active = false;
    shakeOffset.set(0, 0, 0);
    shakeMag = 0;

    if (audio) { audio.dispose(); audio = null; }
    if (bannerEl) { bannerEl.remove(); bannerEl = null; countEl = null; }
    if (battleGroup) {
      scene.remove(battleGroup);
      battleGroup = null;
    }
    if (shared) {
      for (const g of Object.values(shared.geos)) g.dispose();
      for (const m of Object.values(shared.mats)) {
        if (Array.isArray(m)) m.forEach((sub) => sub.dispose());
        else m.dispose();
      }
      for (const t of shared.textures) t.dispose();
      shared = null;
    }
    for (const m of mercs) m.skeleton?.dispose();
    for (const b of barrels) b.fuseMat.dispose();
    for (const bl of blasts) { bl.flashMat.dispose(); bl.ringMat.dispose(); }
    for (const fp of firePuffs) fp.mat.dispose();
    for (const sp of sparks) sp.mat.dispose();
    for (const sc of scorches) sc.mat.dispose();
    for (const sm of smokes) sm.mat.dispose();
    for (const mf of muzzleFlashes) mf.mesh.material.dispose();

    mercs = []; barrels = []; bombs = []; blasts = []; firePuffs = []; sparks = []; scorches = []; debris = []; smokes = []; muzzleFlashes = []; flashLights = [];
    if (onToggle) onToggle(false);
  }

  function update(dt, elapsed) {
    if (!active) return;

    const dampPose = 1 - Math.exp(-dt * 12.5);
    const lerpTo = (cur, target, k = dampPose) => cur + (target - cur) * k;

    // 1. Update mercenaries with fluid tactical state machine (walk / run / aim / throw / flinch) & natural human gait!
    for (const m of mercs) {
      const wpList = m.inYard ? allWaypoints.slice(MARKET_RING.length) : MARKET_RING;
      const [wx, wz] = wpList[m.wpIdx % wpList.length];
      const dx = wx - m.root.position.x;
      const dz = wz - m.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.25) {
        if (m.inYard) {
          m.wpIdx += m.dir;
          if (m.wpIdx >= wpList.length - 1) { m.wpIdx = wpList.length - 1; m.dir = -1; }
          if (m.wpIdx <= 0) { m.wpIdx = 0; m.dir = 1; }
        } else {
          if (Math.random() < 0.16) m.dir = -m.dir;
          m.wpIdx = (m.wpIdx + m.dir + wpList.length) % wpList.length;
        }
      }

      // State transitions & target speed
      m.stateTimer -= dt;
      m.throwCooldown -= dt;
      m.shootCooldown -= dt;

      if (m.state === 'walk' || m.state === 'run') {
        if (m.stateTimer <= 0) {
          // Naturally alternate between alert combat walk and athletic sprint!
          m.state = (m.state === 'walk') ? 'run' : (Math.random() < 0.48 ? 'walk' : 'run');
          m.stateTimer = m.state === 'walk' ? (2.0 + Math.random() * 2.6) : (2.4 + Math.random() * 3.4);
        }

        // Check for an intact gunpowder keg in lobbing range (2.8m..11.5m) -> enter athletic throw wind-up!
        if (m.throwCooldown <= 0) {
          let bestB = null, bestD = 11.5;
          for (const b of barrels) {
            if (b.state !== 'intact') continue;
            const bd = Math.hypot(b.x - m.root.position.x, b.z - m.root.position.z);
            if (bd > 2.8 && bd < bestD) { bestD = bd; bestB = b; }
          }
          if (bestB) {
            bestB.state = 'lit';
            bestB.fuse = 1.65; // lights cleanly when bomb lands!
            m.state = 'throw';
            m.stateTimer = 0.78;
            m.throwTarget = bestB;
            m.throwReleased = false;
            m.throwCooldown = 3.2 + Math.random() * 3.4;
          } else {
            m.throwCooldown = 0.65;
          }
        } else if (m.shootCooldown <= 0) {
          // Stop smoothly into a braced rifleman stance to aim & fire!
          m.state = 'aim';
          m.stateTimer = 0.82;
          m.aimFired = false;
          m.shootCooldown = 3.4 + Math.random() * 4.6;
        }
      } else if (m.state === 'throw') {
        const u = 1 - Math.max(0, m.stateTimer / 0.78);
        if (!m.throwReleased && u >= 0.48 && m.throwTarget) {
          m.throwReleased = true;
          throwBomb(m, m.throwTarget);
        }
        if (m.stateTimer <= 0) {
          m.state = 'run'; // Sprint clear after throwing a live grenade!
          m.stateTimer = 2.6 + Math.random() * 2.4;
          m.throwTarget = null;
        }
      } else if (m.state === 'aim') {
        const u = 1 - Math.max(0, m.stateTimer / 0.82);
        if (!m.aimFired && u >= 0.46) {
          m.aimFired = true;
          spawnMuzzleFlash(m);
        }
        if (m.stateTimer <= 0) {
          m.state = Math.random() < 0.42 ? 'walk' : 'run';
          m.stateTimer = 2.2 + Math.random() * 2.8;
        }
      } else if (m.state === 'flinch') {
        if (m.stateTimer <= 0) {
          m.state = 'run';
          m.stateTimer = 2.4 + Math.random() * 2.0;
        }
      }

      // Compute desired movement speed & steering heading (with smooth acceleration inertia!)
      let targetSpeed = 0;
      if (m.state === 'walk') targetSpeed = m.walkSpeed;
      else if (m.state === 'run') targetSpeed = m.runSpeed;
      else if (m.state === 'throw') targetSpeed = 0.65;
      else if (m.state === 'aim') targetSpeed = 0.0;
      else if (m.state === 'flinch') targetSpeed = 0.45;

      const accelK = targetSpeed > m.curSpeed ? 5.2 : 7.8;
      m.curSpeed += (targetSpeed - m.curSpeed) * (1 - Math.exp(-dt * accelK));

      let desiredYaw = m.root.rotation.y;
      if (m.state === 'throw' && m.throwTarget) {
        desiredYaw = Math.atan2(m.throwTarget.x - m.root.position.x, m.throwTarget.z - m.root.position.z);
      } else if (m.state === 'flinch') {
        desiredYaw = m.flinchYaw;
      } else if (dist > 0.2) {
        let dirX = dx / dist;
        let dirZ = dz / dist;
        // Soft personal-space avoidance + step clear of any lit sizzling gunpowder barrel!
        for (const other of mercs) {
          if (other === m) continue;
          const sx = m.root.position.x - other.root.position.x;
          const sz = m.root.position.z - other.root.position.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.001 && sd < 1.75) {
            const push = ((1.75 - sd) / 1.75) * 2.3;
            dirX += (sx / sd) * push;
            dirZ += (sz / sd) * push;
          }
        }
        for (const b of barrels) {
          if (b.state !== 'lit') continue;
          const bx = m.root.position.x - b.x;
          const bz = m.root.position.z - b.z;
          const bd = Math.hypot(bx, bz);
          if (bd > 0.01 && bd < 4.5) {
            const flee = ((4.5 - bd) / 4.5) * 2.5;
            dirX += (bx / bd) * flee;
            dirZ += (bz / bd) * flee;
          }
        }
        const dLen = Math.hypot(dirX, dirZ) || 1;
        dirX /= dLen;
        dirZ /= dLen;
        desiredYaw = Math.atan2(dirX, dirZ);

        if (m.curSpeed > 0.04) {
          m.root.position.x += dirX * m.curSpeed * dt;
          m.root.position.z += dirZ * m.curSpeed * dt;
          m.root.position.y = getTerrainHeight(m.root.position.x, m.root.position.z);
        }
      }

      let yawDiff = desiredYaw - m.root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const turnStep = yawDiff * Math.min(1, dt * (m.state === 'aim' || m.state === 'throw' ? 9.5 : 6.2));
      m.root.rotation.y += turnStep;
      const instYawRate = dt > 0.0001 ? turnStep / dt : 0;
      m.yawRate += (instYawRate - m.yawRate) * Math.min(1, dt * 8);

      // ---- FLUID HUMAN GAIT & FULL-BODY POSE SYNTHESIS ----
      const moveBlend = smoothstep(0.18, 1.15, m.curSpeed);
      const runMix = smoothstep(1.65, 3.35, m.curSpeed);
      // Natural stride cadence locked to actual ground speed (walk: 3.1 rad/m, run: 2.35 rad/m)
      const cadence = 3.15 - runMix * 0.78;
      m.stride += dt * m.curSpeed * cadence;

      const legLData = sampleHumanLeg(m.stride, runMix);
      const legRData = sampleHumanLeg(m.stride + Math.PI, runMix);
      const breath = Math.sin(elapsed * 2.5 + m.phase) * 0.015;

      // Athletic banking into curves (kills wooden rail-sliding!)
      const turnBank = Math.max(-0.18, Math.min(0.18, -m.yawRate * m.curSpeed * 0.032));

      // Default braced standing stance (used when aiming / throwing / slowing down!)
      let tLegL = -0.18, tKneeL = 0.20, tAnkL = -0.04;
      let tLegR =  0.22, tKneeR = 0.26, tAnkR =  0.08;
      let tPelvisY = 0.855, tPelvisX = 0;
      let tPelvisRx = 0.04, tPelvisRy = -0.22, tPelvisRz = 0;
      let tSpineRx = 0.06 + breath, tSpineRy = -0.10, tSpineRz = 0;
      let tArmLx = -0.25, tArmLz = -0.10, tElbLx = -0.75;
      let tArmRx = -0.34, tArmRz =  0.07, tElbRx = -1.06;
      let tHeadRx = -0.05, tHeadRy = 0.25, tHeadRz = 0;

      // Blend in fluid asymmetric walk / run locomotion proportional to moveBlend!
      if (moveBlend > 0.005) {
        const wLegL = legLData.hip;
        const wKneeL = legLData.knee;
        const wAnkL = legLData.ankle;
        const wLegR = legRData.hip;
        const wKneeR = legRData.knee;
        const wAnkR = legRData.ankle;

        // Vertical CoM trajectory: gentle double-frequency rise in mid-stance (walk) vs springy flight bounce (run)
        const strideBounce = Math.abs(Math.cos(m.stride)) * (0.022 + runMix * 0.044) - (runMix * 0.022);
        const wPelvisY = 0.868 + strideBounce;
        // Natural lateral weight transfer over planted foot (subtle hip sway during walk, tighter during sprint!)
        const wPelvisX = Math.sin(m.stride) * (0.024 - runMix * 0.012);
        const wPelvisRx = 0.03 + runMix * 0.07;
        const wPelvisRy = legLData.s * (0.10 + runMix * 0.07);
        // Pelvic obliquity (hip drops slightly on swing side) + turn banking!
        const wPelvisRz = -Math.cos(m.stride) * (0.045 - runMix * 0.012) + turnBank;

        // Upper spine counter-rotates cleanly against pelvis + leans dynamically into sprint!
        const wSpineRx = 0.05 + runMix * 0.14 + Math.sin(m.stride * 2) * (0.015 + runMix * 0.02) + breath;
        const wSpineRy = -legLData.s * (0.14 + runMix * 0.12);
        const wSpineRz = Math.cos(m.stride) * 0.025 + turnBank * 0.45;

        // Natural arms: relaxed counter-swing in walk, athletic bent-elbow pump in sprint!
        const armAmpL = 0.26 + runMix * 0.40;
        const wArmLx = -legLData.s * armAmpL - (0.06 + runMix * 0.14);
        const wArmLz = -0.09 - runMix * 0.04;
        const wElbLx = -(0.42 + runMix * 0.52) - Math.max(0, legLData.s) * (0.18 + runMix * 0.28);

        const armAmpR = 0.12 + runMix * 0.16;
        const wArmRx = legLData.s * armAmpR - (0.28 + runMix * 0.12);
        const wArmRz = 0.07;
        const wElbRx = -(0.96 + runMix * 0.16) - Math.max(0, -legLData.s) * 0.12;

        // Head stabilizes level on horizon while subtly looking into turns & scanning square
        const scan = Math.sin(elapsed * 1.15 + m.phase) * (0.22 - runMix * 0.08);
        const wHeadRx = -(wSpineRx + wPelvisRx) * 0.78;
        const wHeadRy = -(wSpineRy + wPelvisRy) * 0.72 + scan + Math.max(-0.32, Math.min(0.32, m.yawRate * 0.22));
        const wHeadRz = -turnBank * 0.55;

        tLegL = tLegL + (wLegL - tLegL) * moveBlend;
        tKneeL = tKneeL + (wKneeL - tKneeL) * moveBlend;
        tAnkL = tAnkL + (wAnkL - tAnkL) * moveBlend;
        tLegR = tLegR + (wLegR - tLegR) * moveBlend;
        tKneeR = tKneeR + (wKneeR - tKneeR) * moveBlend;
        tAnkR = tAnkR + (wAnkR - tAnkR) * moveBlend;
        tPelvisY = tPelvisY + (wPelvisY - tPelvisY) * moveBlend;
        tPelvisX = tPelvisX + (wPelvisX - tPelvisX) * moveBlend;
        tPelvisRx = tPelvisRx + (wPelvisRx - tPelvisRx) * moveBlend;
        tPelvisRy = tPelvisRy + (wPelvisRy - tPelvisRy) * moveBlend;
        tPelvisRz = tPelvisRz + (wPelvisRz - tPelvisRz) * moveBlend;
        tSpineRx = tSpineRx + (wSpineRx - tSpineRx) * moveBlend;
        tSpineRy = tSpineRy + (wSpineRy - tSpineRy) * moveBlend;
        tSpineRz = tSpineRz + (wSpineRz - tSpineRz) * moveBlend;
        tArmLx = tArmLx + (wArmLx - tArmLx) * moveBlend;
        tArmLz = tArmLz + (wArmLz - tArmLz) * moveBlend;
        tElbLx = tElbLx + (wElbLx - tElbLx) * moveBlend;
        tArmRx = tArmRx + (wArmRx - tArmRx) * moveBlend;
        tArmRz = tArmRz + (wArmRz - tArmRz) * moveBlend;
        tElbRx = tElbRx + (wElbRx - tElbRx) * moveBlend;
        tHeadRx = tHeadRx + (wHeadRx - tHeadRx) * moveBlend;
        tHeadRy = tHeadRy + (wHeadRy - tHeadRy) * moveBlend;
        tHeadRz = tHeadRz + (wHeadRz - tHeadRz) * moveBlend;
      }

      // Overlay authentic full-body combat actions!
      if (m.state === 'aim') {
        const u = 1 - Math.max(0, m.stateTimer / 0.82);
        const kick = (u >= 0.46 && u < 0.70) ? Math.sin(((u - 0.46) / 0.24) * Math.PI) * 0.24 : 0;
        const raise = smoothstep(0.0, 0.32, u) * (1 - smoothstep(0.76, 1.0, u));
        tPelvisY = 0.845;
        tPelvisRy = -0.28 * raise;
        tSpineRy = -0.24 * raise;
        tSpineRx = 0.08 - kick * 0.35;
        tArmRx = -0.34 - (0.76 + kick) * raise;
        tArmRz = 0.04;
        tElbRx = -1.06 + (0.74 + kick * 0.35) * raise;
        tArmLx = -0.45 * raise - 0.18;
        tElbLx = -1.05 * raise - 0.45;
        tHeadRy = 0.46 * raise;
        tHeadRx = 0.04 - kick * 0.15;
      } else if (m.state === 'throw') {
        const u = 1 - Math.max(0, m.stateTimer / 0.78);
        if (u < 0.42) {
          // Deep athletic wind-up: weight back, torso twisted left, left arm cocked high behind shoulder
          const w = smoothstep(0, 0.42, u);
          tPelvisY = 0.84;
          tPelvisRy = 0.25 * w;
          tSpineRy = 0.42 * w;
          tSpineRx = -0.06 * w;
          tArmLx = 0.78 * w;
          tArmLz = -0.42 * w;
          tElbLx = -1.35 * w;
          tHeadRy = -0.52 * w;
        } else {
          // Explosive weight transfer & overhand whip release + follow-through!
          const w = (u - 0.42) / 0.58;
          const whip = Math.sin(w * Math.PI);
          tPelvisY = 0.845;
          tPelvisRy = 0.25 - 0.58 * whip;
          tSpineRy = 0.42 - 0.88 * whip;
          tSpineRx = 0.24 * whip;
          tArmLx = 0.78 - 2.75 * whip;
          tArmLz = -0.42 * (1 - w);
          tElbLx = -1.35 * (1 - whip * 0.78);
          tHeadRy = 0.36 * whip;
        }
      } else if (m.state === 'flinch') {
        // Instinctive duck & shoulder hunch when a nearby powder keg explodes!
        const u = Math.sin((1 - Math.max(0, m.stateTimer / 0.55)) * Math.PI);
        tPelvisY -= 0.12 * u;
        tLegL -= 0.26 * u; tKneeL += 0.45 * u;
        tLegR -= 0.20 * u; tKneeR += 0.42 * u;
        tSpineRx += 0.32 * u;
        tArmLx = -1.15 * u; tElbLx = -1.45 * u;
        tHeadRx = -0.18 * u;
      }

      // Smoothly damp every bone toward target pose (eliminates any robotic snap!)
      m.legL.rotation.x = lerpTo(m.legL.rotation.x, tLegL);
      m.kneeL.rotation.x = lerpTo(m.kneeL.rotation.x, tKneeL);
      m.ankleL.rotation.x = lerpTo(m.ankleL.rotation.x, tAnkL);
      m.legR.rotation.x = lerpTo(m.legR.rotation.x, tLegR);
      m.kneeR.rotation.x = lerpTo(m.kneeR.rotation.x, tKneeR);
      m.ankleR.rotation.x = lerpTo(m.ankleR.rotation.x, tAnkR);

      m.rootPelvis.position.x = lerpTo(m.rootPelvis.position.x, tPelvisX);
      m.rootPelvis.position.y = lerpTo(m.rootPelvis.position.y, tPelvisY);
      m.rootPelvis.rotation.x = lerpTo(m.rootPelvis.rotation.x, tPelvisRx);
      m.rootPelvis.rotation.y = lerpTo(m.rootPelvis.rotation.y, tPelvisRy);
      m.rootPelvis.rotation.z = lerpTo(m.rootPelvis.rotation.z, tPelvisRz);

      m.spineChest.rotation.x = lerpTo(m.spineChest.rotation.x, tSpineRx);
      m.spineChest.rotation.y = lerpTo(m.spineChest.rotation.y, tSpineRy);
      m.spineChest.rotation.z = lerpTo(m.spineChest.rotation.z, tSpineRz);

      m.armL.rotation.x = lerpTo(m.armL.rotation.x, tArmLx);
      m.armL.rotation.z = lerpTo(m.armL.rotation.z, tArmLz);
      m.elbowL.rotation.x = lerpTo(m.elbowL.rotation.x, tElbLx);

      m.armR.rotation.x = lerpTo(m.armR.rotation.x, tArmRx);
      m.armR.rotation.z = lerpTo(m.armR.rotation.z, tArmRz);
      m.elbowR.rotation.x = lerpTo(m.elbowR.rotation.x, tElbRx);

      m.head.rotation.x = lerpTo(m.head.rotation.x, tHeadRx);
      m.head.rotation.y = lerpTo(m.head.rotation.y, tHeadRy);
      m.head.rotation.z = lerpTo(m.head.rotation.z, tHeadRz);

      // Flickering grenade fuse spark in left hand
      m.heldSpark.scale.setScalar(0.75 + Math.sin(elapsed * 32 + m.stride) * 0.35);
    }

    // 2. Update airborne sizzling hand bombs (trailing sparks!)
    for (let i = bombs.length - 1; i >= 0; i--) {
      const bm = bombs[i];
      bm.t += dt;
      const u = Math.min(1, bm.t / bm.dur);
      bm.mesh.position.lerpVectors(bm.start, bm.end, u);
      bm.mesh.position.y += Math.sin(u * Math.PI) * bm.arcH;
      bm.mesh.rotation.x += dt * 9;
      bm.mesh.rotation.z += dt * 7;
      bm.spark.scale.setScalar(0.8 + Math.random() * 0.7);
      bm.sparkTimer -= dt;
      if (bm.sparkTimer <= 0) {
        bm.sparkTimer = 0.05;
        spawnSparkParticle(
          bm.mesh.position.x, bm.mesh.position.y + 0.1, bm.mesh.position.z,
          (Math.random() - 0.5) * 0.8, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8,
          0.08, 0.28, 0xffd266
        );
      }
      if (u >= 1) {
        battleGroup.remove(bm.mesh);
        bombs.splice(i, 1);
        if (bm.barrel.state === 'lit') {
          bm.barrel.fuse = Math.min(bm.barrel.fuse, 0.65);
          bm.barrel.fuseSpark.visible = true;
          audio?.playFuse(bm.end.distanceTo(camera.position));
        }
      }
    }

    // 3. Update gunpowder kegs (realistic sputtering burning hemp fuse spraying sparks & sulfur wisps -> BOOM!)
    for (const b of barrels) {
      if (b.state === 'lit') {
        b.fuse -= dt;
        b.fuseSpark.visible = true;
        b.fuseSpark.scale.setScalar(0.20 + Math.random() * 0.16);
        b.sparkEmit -= dt;
        if (b.sparkEmit <= 0) {
          b.sparkEmit = 0.045;
          const fx = b.x + 0.08 * Math.cos(b.group.rotation.y);
          const fz = b.z - 0.08 * Math.sin(b.group.rotation.y);
          spawnSparkParticle(
            fx, b.y + 0.98, fz,
            (Math.random() - 0.5) * 1.9, 1.8 + Math.random() * 2.2, (Math.random() - 0.5) * 1.9,
            0.09, 0.34, 0xffe07a
          );
          if (Math.random() < 0.45) {
            spawnSmokeSprite(
              fx, b.y + 1.0, fz,
              (Math.random() - 0.5) * 0.35 + 0.25, 0.75 + Math.random() * 0.4, (Math.random() - 0.5) * 0.35,
              0.16, 0.65, 0.85, 0x9c968c, 0.34
            );
          }
        }
        if (b.fuse <= 0) {
          detonateBarrel(b);
        }
      } else if (b.state === 'respawning') {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.state = 'intact';
          b.group.visible = true;
          b.fuseSpark.visible = false;
        }
      }
    }

    // 4. Update flash cores, ground dust shockwave rings & volumetric cooling fireball clouds!
    for (let i = blasts.length - 1; i >= 0; i--) {
      const bl = blasts[i];
      bl.life -= dt;
      const u = 1 - Math.max(0, bl.life / bl.maxLife);
      // Instant blinding flash decays sharply in first 25% of blast
      bl.flashSprite.scale.setScalar(1.4 + u * 5.2);
      bl.flashMat.opacity = Math.max(0, 1 - u * 3.8);
      // Translucent dust shockwave ripples outward across cobbles
      bl.ring.scale.setScalar(0.45 + Math.pow(u, 0.65) * 6.8);
      bl.ringMat.opacity = Math.max(0, (1 - u) * 0.42);
      if (bl.life <= 0) {
        battleGroup.remove(bl.flashSprite, bl.ring);
        bl.flashMat.dispose(); bl.ringMat.dispose();
        blasts.splice(i, 1);
      }
    }

    // Physically-inspired blackbody cooling ramp for billowing volumetric fireball sprites
    for (let i = firePuffs.length - 1; i >= 0; i--) {
      const fp = firePuffs[i];
      fp.life -= dt;
      const u = 1 - Math.max(0, fp.life / fp.maxLife);
      const drag = Math.exp(-dt * 2.4);
      fp.vx *= drag; fp.vz *= drag;
      fp.vy = fp.vy * Math.exp(-dt * 1.1) + dt * 0.8; // buoyant thermal rise!
      fp.sprite.position.x += fp.vx * dt;
      fp.sprite.position.y += fp.vy * dt;
      fp.sprite.position.z += fp.vz * dt;
      fp.sprite.scale.setScalar(fp.startSize + (fp.endSize - fp.startSize) * Math.pow(u, 0.62));
      fp.mat.rotation += fp.rotSpd * dt;

      if (u < 0.22) {
        fp.mat.color.setRGB(1.0, 0.96 - u * 1.2, 0.82 - u * 2.6);
      } else if (u < 0.52) {
        const k = (u - 0.22) / 0.30;
        fp.mat.color.setRGB(1.0 - k * 0.22, 0.68 - k * 0.44, 0.24 - k * 0.20);
      } else {
        const k = (u - 0.52) / 0.48;
        fp.mat.color.setRGB(0.78 - k * 0.64, 0.24 - k * 0.14, 0.04 + k * 0.05);
      }
      fp.mat.opacity = Math.max(0, (1 - Math.pow(u, 1.55)) * (fp.isCore ? 0.92 : 0.86));

      if (fp.life <= 0) {
        battleGroup.remove(fp.sprite);
        fp.mat.dispose();
        firePuffs.splice(i, 1);
      }
    }

    // 5. Update ballistic glowing embers & sparks (gravity, air drag & cobble bounce!)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life -= dt;
      const drag = Math.exp(-dt * 1.4);
      sp.vx *= drag; sp.vz *= drag;
      sp.vy -= 14.5 * dt;
      sp.sprite.position.x += sp.vx * dt;
      sp.sprite.position.y += sp.vy * dt;
      sp.sprite.position.z += sp.vz * dt;
      const gy = getTerrainHeight(sp.sprite.position.x, sp.sprite.position.z) + 0.04;
      if (sp.sprite.position.y < gy) {
        sp.sprite.position.y = gy;
        sp.vy = Math.abs(sp.vy) * 0.42;
        sp.vx *= 0.68; sp.vz *= 0.68;
      }
      const u = 1 - Math.max(0, sp.life / sp.maxLife);
      sp.sprite.scale.setScalar(sp.size * (1 - u * 0.55));
      sp.mat.opacity = Math.max(0, 1 - u * u);
      if (sp.life <= 0) {
        battleGroup.remove(sp.sprite);
        sp.mat.dispose();
        sparks.splice(i, 1);
      }
    }

    // 6. Update flying curved oak staves & twisted iron hoops (with smoking charred splinters!)
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= dt;
      d.vy -= 16.5 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      const gy = getTerrainHeight(d.mesh.position.x, d.mesh.position.z) + 0.04;
      if (d.mesh.position.y < gy) {
        d.mesh.position.y = gy;
        d.vy = Math.abs(d.vy) * 0.34;
        d.vx *= 0.62;
        d.vz *= 0.62;
        d.rx *= 0.5; d.ry *= 0.5; d.rz *= 0.5;
      }
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
      if (d.smoking && d.life > 1.0) {
        d.smokeTick -= dt;
        if (d.smokeTick <= 0) {
          d.smokeTick = 0.09;
          spawnSmokeSprite(
            d.mesh.position.x, d.mesh.position.y, d.mesh.position.z,
            0.25, 0.55, -0.15, 0.18, 0.72, 0.9, 0x3b3632, 0.30
          );
        }
      }
      if (d.life <= 0) {
        battleGroup.remove(d.mesh);
        debris.splice(i, 1);
      }
    }

    // 7. Update towering rolling volumetric smoke plumes
    for (let i = smokes.length - 1; i >= 0; i--) {
      const s = smokes[i];
      s.life -= dt;
      const u = 1 - Math.max(0, s.life / s.maxLife);
      s.vx *= Math.exp(-dt * 0.65);
      s.vz *= Math.exp(-dt * 0.65);
      s.vy = Math.max(0.35, s.vy * Math.exp(-dt * 0.45));
      s.sprite.position.x += s.vx * dt;
      s.sprite.position.y += s.vy * dt;
      s.sprite.position.z += s.vz * dt;
      s.sprite.scale.setScalar(s.startSize + (s.endSize - s.startSize) * Math.pow(u, 0.72));
      s.mat.rotation += s.rotSpd * dt;
      const fadeIn = Math.min(1, u * 6.0);
      s.mat.opacity = Math.max(0, fadeIn * (1 - u) * s.baseOpacity);
      if (s.life <= 0) {
        battleGroup.remove(s.sprite);
        s.mat.dispose();
        smokes.splice(i, 1);
      }
    }

    // 8. Update fading ground blast scorch marks on Market Square cobbles
    for (let i = scorches.length - 1; i >= 0; i--) {
      const sc = scorches[i];
      sc.life -= dt;
      sc.mat.opacity = Math.min(0.76, (sc.life / 3.0) * 0.76);
      if (sc.life <= 0) {
        battleGroup.remove(sc.mesh);
        sc.mat.dispose();
        scorches.splice(i, 1);
      }
    }

    // 9. Update rifle muzzle flashes & pooled explosion PointLights
    for (let i = muzzleFlashes.length - 1; i >= 0; i--) {
      const mf = muzzleFlashes[i];
      mf.life -= dt;
      mf.mesh.material.opacity = Math.max(0, mf.life / mf.maxLife);
      if (mf.life <= 0) {
        battleGroup.remove(mf.mesh);
        mf.mesh.material.dispose();
        muzzleFlashes.splice(i, 1);
      }
    }
    for (const fl of flashLights) {
      if (fl.life > 0) {
        fl.life = Math.max(0, fl.life - dt);
        fl.light.intensity = 42 * Math.pow(fl.life / fl.maxLife, 1.9);
      } else {
        fl.light.intensity = 0;
      }
    }

    // 8. Compute decaying subtle explosion screen-shake (applied only around renderFrame)
    if (shakeMag > 0.002) {
      shakeOffset.set(
        (Math.random() - 0.5) * shakeMag,
        (Math.random() - 0.5) * shakeMag * 0.7,
        (Math.random() - 0.5) * shakeMag
      );
      shakeMag *= Math.exp(-dt * 7.5);
    } else {
      shakeMag = 0;
      shakeOffset.set(0, 0, 0);
    }
  }

  return {
    start,
    stop,
    toggle: () => (active ? stop() : start()),
    isActive: () => active,
    update,
    applyShake,
    clearShake
  };
}
