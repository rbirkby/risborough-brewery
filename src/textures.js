import * as THREE from 'three';
import { LION_ARCH_LOCAL } from './mapLayout.js';

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTex(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

// 1. Handmade Buckinghamshire Flemish-Bond Brick (Albedo + Bump + Roughness)
function createBrickSet({
  seed = 42,
  baseR = 138,
  baseG = 72,
  baseB = 52,
  mortar = '#c4b8a5',
  sootAmount = 0.14,
  repeatX = 1,
  repeatY = 1
} = {}) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const roughC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  const rctx = roughC.getContext('2d');
  const rand = seededRand(seed);

  // Mortar base
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#383838';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#e5e5e5';
  rctx.fillRect(0, 0, W, H);

  const rows = 16;
  const rowH = H / rows;
  const mortarGap = 3;

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    // Flemish bond pattern: alternating stretcher (width ~96) and header (width ~48)
    let x = (r % 2 === 0) ? 0 : -48;
    let idx = 0;
    while (x < W) {
      const isHeader = (idx % 2 === 1);
      const bw = isHeader ? 42.66 : 85.33;
      const drawBrick = (bx) => {
        // Rich warm Buckinghamshire brick tone variation (burnt red, warm ochre, plum/soot header)
        let dr = (rand() - 0.5) * 44;
        let dg = (rand() - 0.5) * 28;
        let db = (rand() - 0.5) * 22;
        if (isHeader && rand() < 0.35) {
          // Occasional flared / vitrified darker header typical of Chiltern brickwork
          dr -= 34;
          dg -= 24;
          db -= 14;
        }
        const cr = Math.max(25, Math.min(220, Math.round(baseR + dr)));
        const cg = Math.max(20, Math.min(180, Math.round(baseG + dg)));
        const cb = Math.max(18, Math.min(160, Math.round(baseB + db)));

        const rx = bx + mortarGap * 0.5;
        const ry = y + mortarGap * 0.5;
        const rw = bw - mortarGap;
        const rh = rowH - mortarGap;

        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.fillRect(rx, ry, rw, rh);

        // Micro-grain & kiln variation inside each brick
        for (let g = 0; g < 18; g++) {
          const gx = rx + rand() * rw;
          const gy = ry + rand() * rh;
          const gs = 2 + rand() * 5;
          const dark = rand() > 0.45;
          ctx.fillStyle = dark ? 'rgba(20,12,8,0.14)' : 'rgba(220,190,155,0.10)';
          ctx.fillRect(gx, gy, gs, gs * 0.6);
        }

        // Bump height for brick
        const bh = 185 + Math.round((rand() - 0.5) * 40);
        bctx.fillStyle = `rgb(${bh},${bh},${bh})`;
        bctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);

        // Roughness variation
        const rv = 185 + Math.round((rand() - 0.5) * 45);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(rx, ry, rw, rh);
      };

      drawBrick(x);
      if (x < 0) drawBrick(x + W);
      if (x + bw > W) drawBrick(x - W);
      x += bw;
      idx++;
    }
  }

  // Subtle weathering & soot streaks
  for (let i = 0; i < 45; i++) {
    const wx = rand() * W;
    const wy = rand() * H;
    const rad = 25 + rand() * 75;
    const grad = ctx.createRadialGradient(wx, wy, 2, wx, wy, rad);
    grad.addColorStop(0, `rgba(28, 22, 18, ${sootAmount * rand()})`);
    grad.addColorStop(1, 'rgba(28, 22, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(wx - rad, wy - rad, rad * 2, rad * 2);
  }

  return {
    map: configureTex(colC, repeatX, repeatY, true),
    bumpMap: configureTex(bumpC, repeatX, repeatY, false),
    roughnessMap: configureTex(roughC, repeatX, repeatY, false)
  };
}

// 2. Aged Buckinghamshire Clay Roof Tiles
function createRoofTileSet({ isSlate = false, seed = 101 } = {}) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  const rand = seededRand(seed);

  ctx.fillStyle = isSlate ? '#3c424b' : '#5e3528';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, W, H);

  const rows = isSlate ? 12 : 18;
  const cols = isSlate ? 10 : 16;
  const rh = H / rows;
  const cw = W / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const tx = c * cw + offset;
      const ty = r * rh;

      if (isSlate) {
        const v = 56 + Math.round((rand() - 0.5) * 24);
        const blue = Math.round(v + 8 + rand() * 8);
        ctx.fillStyle = `rgb(${v},${v + 3},${blue})`;
      } else {
        const rr = 108 + Math.round((rand() - 0.5) * 38);
        const gg = 55 + Math.round((rand() - 0.5) * 22);
        const bb = 38 + Math.round((rand() - 0.5) * 16);
        ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      }
      ctx.fillRect(tx + 1, ty + 1, cw - 2, rh - 1);

      // Subtle moss / lichen patina on some clay tiles
      if (!isSlate && rand() < 0.14) {
        ctx.fillStyle = `rgba(74, 88, 52, ${0.22 + rand() * 0.22})`;
        ctx.fillRect(tx + 2, ty + rh * 0.4, cw - 4, rh * 0.55);
      }

      // Bottom overlap shadow
      ctx.fillStyle = 'rgba(12, 8, 6, 0.35)';
      ctx.fillRect(tx, ty + rh - 3, cw, 3);

      // Bump gradient per tile
      const grad = bctx.createLinearGradient(0, ty, 0, ty + rh);
      grad.addColorStop(0, '#909090');
      grad.addColorStop(0.85, '#e8e8e8');
      grad.addColorStop(1, '#252525');
      bctx.fillStyle = grad;
      bctx.fillRect(tx + 1, ty, cw - 2, rh);
    }
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false)
  };
}

// 6A-2. Lion Brewery Ornamental Scalloped / Club-Ended Clay Plain Tiles (warm weathered Buckinghamshire red-brown clay + occasional lighter terracotta replacement tiles!)
function createBreweryClayTileSet(seed = 1914) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  const rand = seededRand(seed);

  // Dark burnt-clay under-tile shadow background
  ctx.fillStyle = '#3a2016';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#202020';
  bctx.fillRect(0, 0, W, H);

  const rows = 16;
  const cols = 14;
  const rh = H / rows; // 32 px per exposed course
  const cw = W / cols; // ~36.6 px per tile width

  // Helper: trace a single Victorian club-ended / scalloped hanging plain clay tile (butt hanging downward to +Y!)
  const traceClubTile = (c2d, x, y, w, h) => {
    const pad = 0.8;
    const xL = x + pad;
    const xR = x + w - pad;
    const tw = xR - xL;
    const shoulderY = y + h * 0.56;
    const clubInset = tw * 0.20;
    const botY = y + h * 1.12; // hangs down slightly over the course below!
    const rad = tw * 0.14;

    c2d.beginPath();
    c2d.moveTo(xL, y);
    c2d.lineTo(xR, y);
    c2d.lineTo(xR, shoulderY);
    c2d.quadraticCurveTo(xR, shoulderY + h * 0.14, xR - clubInset, shoulderY + h * 0.16);
    c2d.lineTo(xR - clubInset, botY - rad);
    c2d.quadraticCurveTo(xR - clubInset, botY, xR - clubInset - rad, botY);
    c2d.lineTo(xL + clubInset + rad, botY);
    c2d.quadraticCurveTo(xL + clubInset, botY, xL + clubInset, botY - rad);
    c2d.lineTo(xL + clubInset, shoulderY + h * 0.16);
    c2d.quadraticCurveTo(xL, shoulderY + h * 0.14, xL, shoulderY);
    c2d.closePath();
  };

  // Pre-generate tile attributes per (row, col) wrapped cleanly modulo (rows, cols) for seamless tiling!
  const tileAttr = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => {
      const isBuff = rand() < 0.085; // ~8.5% scattered pale buff/cream clay tiles as in photo!
      const vShift = (rand() - 0.5);
      const tilt = (rand() - 0.5) * 0.04;
      const moss = rand();
      return { isBuff, vShift, tilt, moss };
    })
  );

  // Paint top-to-bottom so lower courses sit cleanly under upper overlapping clubs?
  // Wait: on a real roof, UPPER courses overlap ON TOP of LOWER courses!
  // So paint bottom-to-top (r = rows-1 down to -1) so each upper scalloped club overhangs the tile below it!
  for (let r = rows - 1; r >= -1; r--) {
    const rMod = ((r % rows) + rows) % rows;
    const offset = (rMod % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const cMod = ((c % cols) + cols) % cols;
      const a = tileAttr[rMod][cMod];
      const tx = c * cw + offset;
      const ty = r * rh;

      // 1) Deep cast drop-shadow just underneath the overhanging scalloped club butt
      ctx.save();
      ctx.translate(0, 3.2);
      traceClubTile(ctx, tx, ty, cw, rh);
      ctx.fillStyle = 'rgba(22, 11, 7, 0.56)';
      ctx.fill();
      ctx.restore();

      // 2) Tile face fill (warm aged Buckinghamshire russet-red clay vs occasional lighter orange-ochre replacement clay tile!)
      traceClubTile(ctx, tx, ty, cw, rh);
      if (a.isBuff) {
        const rr = Math.round(176 + a.vShift * 24);
        const gg = Math.round(112 + a.vShift * 20);
        const bb = Math.round(74 + a.vShift * 16);
        const grad = ctx.createLinearGradient(0, ty, 0, ty + rh * 1.12);
        grad.addColorStop(0, `rgb(${rr - 24},${gg - 18},${bb - 14})`);
        grad.addColorStop(0.55, `rgb(${rr},${gg},${bb})`);
        grad.addColorStop(1, `rgb(${Math.min(220, rr + 14)},${Math.min(165, gg + 12)},${Math.min(120, bb + 8)})`);
        ctx.fillStyle = grad;
      } else {
        const rr = Math.round(118 + a.vShift * 34);
        const gg = Math.round(62 + a.vShift * 20);
        const bb = Math.round(42 + a.vShift * 14);
        const grad = ctx.createLinearGradient(0, ty, 0, ty + rh * 1.12);
        grad.addColorStop(0, `rgb(${Math.max(48, rr - 22)},${Math.max(26, gg - 14)},${Math.max(18, bb - 10)})`);
        grad.addColorStop(0.60, `rgb(${rr},${gg},${bb})`);
        grad.addColorStop(1, `rgb(${Math.min(185, rr + 18)},${Math.min(115, gg + 12)},${Math.min(84, bb + 8)})`);
        ctx.fillStyle = grad;
      }
      ctx.fill();

      // Subtle darker weathered edge outline
      ctx.strokeStyle = 'rgba(32, 16, 10, 0.44)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Faint natural ochre/moss weathering patina on a few aged tiles
      if (!a.isBuff && a.moss > 0.80) {
        ctx.fillStyle = `rgba(92, 88, 56, ${0.14 + (a.moss - 0.80) * 0.35})`;
        ctx.fillRect(tx + cw * 0.25, ty + rh * 0.45, cw * 0.50, rh * 0.42);
      }

      // 3) Matched high-relief bump map for the scalloped club profile
      bctx.save();
      bctx.translate(0, 2.5);
      traceClubTile(bctx, tx, ty, cw, rh);
      bctx.fillStyle = '#181818';
      bctx.fill();
      bctx.restore();

      traceClubTile(bctx, tx, ty, cw, rh);
      const bGrad = bctx.createLinearGradient(0, ty, 0, ty + rh * 1.12);
      bGrad.addColorStop(0, '#787878');
      bGrad.addColorStop(0.72, '#d8d8d8');
      bGrad.addColorStop(1, '#f4f4f4');
      bctx.fillStyle = bGrad;
      bctx.fill();
    }
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false)
  };
}

// 6B. Buckinghamshire Tudor Herringbone Brick Nogging (exact 45° chevron brick infill from J.W. 1908 drawing!)
function createHerringboneBrickSet(seed = 509) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  const rand = seededRand(seed);

  // Pale weathered lime mortar background
  ctx.fillStyle = '#c5ba9f';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#3c3c3c';
  bctx.fillRect(0, 0, W, H);

  // Tileable chevron herringbone columns (4 vertical chevron bands across 512px -> 128px per chevron cycle)
  const cols = 4;
  const halfCol = W / (cols * 2); // 64px per alternating 45° diagonal strip
  const stepY = 22; // brick thickness along vertical
  const brickThick = 16;

  for (let c = 0; c < cols * 2; c++) {
    const x0 = c * halfCol;
    const x1 = x0 + halfCol;
    const slopeUp = c % 2 === 0;
    ctx.save();
    bctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 1.5, 0, halfCol - 3, H);
    ctx.clip();
    bctx.beginPath();
    bctx.rect(x0 + 1.5, 0, halfCol - 3, H);
    bctx.clip();

    for (let y = -halfCol - stepY; y < H + halfCol + stepY; y += stepY) {
      const r = 148 + Math.round((rand() - 0.5) * 34);
      const g = 78 + Math.round((rand() - 0.5) * 24);
      const b = 55 + Math.round((rand() - 0.5) * 18);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      bctx.fillStyle = '#d6d6d6';

      const drawBrickPoly = (targetCtx) => {
        targetCtx.beginPath();
        if (slopeUp) {
          targetCtx.moveTo(x0, y + halfCol);
          targetCtx.lineTo(x1, y);
          targetCtx.lineTo(x1, y + brickThick);
          targetCtx.lineTo(x0, y + halfCol + brickThick);
        } else {
          targetCtx.moveTo(x0, y);
          targetCtx.lineTo(x1, y + halfCol);
          targetCtx.lineTo(x1, y + halfCol + brickThick);
          targetCtx.lineTo(x0, y + brickThick);
        }
        targetCtx.closePath();
        targetCtx.fill();
      };
      drawBrickPoly(ctx);
      drawBrickPoly(bctx);
    }
    ctx.restore();
    bctx.restore();
  }

  // Subtle weathering speckles
  for (let i = 0; i < 3500; i++) {
    const x = rand() * W, y = rand() * H;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(35,24,18,0.12)' : 'rgba(225,215,195,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  const roughC = createCanvas(W, H);
  const rctx = roughC.getContext('2d');
  rctx.fillStyle = '#e0e0e0';
  rctx.fillRect(0, 0, W, H);
  rctx.drawImage(bumpC, 0, 0, W, H);

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false),
    roughnessMap: configureTex(roughC, 1, 1, false)
  };
}

// 6C. Arched Edwardian Harness Maker Signboard over the Trap Entrance (exact archival photograph!)
//     Line 1 curved UPWARD ("W. M. HARRIS."), Line 2 straight ("HARNESS MAKER"), Line 3 curved DOWNWARD ("HORSES & TRAPS FOR HIRE.")
function createHarnessMakerSignTex() {
  const W = 1024, H = 700;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = seededRand(1908);

  // 1. Weathered pale-cream/stone-grey painted vertical tongue-and-groove wooden planks (exact match to historic photo!)
  const numPlanks = 16;
  const plankW = W / numPlanks;
  for (let i = 0; i < numPlanks; i++) {
    const px = i * plankW;
    const tone = (rand() - 0.5) * 14;
    const r = Math.round(208 + tone);
    const g = Math.round(199 + tone * 0.95);
    const b = Math.round(181 + tone * 0.85);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(px, 0, plankW + 1, H);

    // Subtle vertical wood-grain streaks inside each painted plank
    for (let s = 0; s < 14; s++) {
      const gx = px + rand() * plankW;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(65,55,44,0.045)' : 'rgba(255,250,240,0.05)';
      ctx.fillRect(gx, 0, 1 + rand() * 2.2, H);
    }

    // Crisp vertical V-groove plank seam (slightly deeper shadow + subtle highlight edge)
    if (i > 0) {
      const isCenterSeam = i === numPlanks / 2;
      ctx.fillStyle = isCenterSeam ? 'rgba(32,26,20,0.52)' : 'rgba(42,35,28,0.38)';
      ctx.fillRect(px - (isCenterSeam ? 2.5 : 1.5), 0, isCenterSeam ? 4.5 : 3, H);
      ctx.fillStyle = 'rgba(248,242,230,0.22)';
      ctx.fillRect(px + (isCenterSeam ? 2 : 1.5), 0, 2, H);
    }
  }

  // Subtle horizontal rail shadow near very top & bottom edges of the vertical plank board
  const topGrad = ctx.createLinearGradient(0, 0, 0, 56);
  topGrad.addColorStop(0, 'rgba(30,24,18,0.42)');
  topGrad.addColorStop(1, 'rgba(30,24,18,0.0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, 56);

  const botGrad = ctx.createLinearGradient(0, H - 36, 0, H);
  botGrad.addColorStop(0, 'rgba(30,24,18,0.0)');
  botGrad.addColorStop(1, 'rgba(30,24,18,0.26)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, H - 36, W, 36);

  // Dark recessed upper corner triangular spandrels behind the arched/diagonal corner braces (exact photo framing!)
  const braceDropY = 235;
  const braceInsetX = 245;
  ctx.fillStyle = '#2b241d';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(braceInsetX, 0);
  ctx.lineTo(0, braceDropY);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W - braceInsetX, 0);
  ctx.lineTo(W, braceDropY);
  ctx.closePath();
  ctx.fill();

  // Subtle curved arch shadow hugging the inner underside of the corner braces & top rail
  ctx.save();
  ctx.strokeStyle = 'rgba(30,24,18,0.24)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(0, braceDropY + 8);
  ctx.quadraticCurveTo(W / 2, -38, W, braceDropY + 8);
  ctx.stroke();
  ctx.restore();

  // Helper: proportional-width curved Victorian signwriting along an arc (so narrow chars like "." & "I" space naturally!)
  const drawProportionalArcText = (text, radius, centerY, font, {
    upward = true,
    scaleX = 1.0,
    letterSpacing = 2,
    yStretch = 1.0
  } = {}) => {
    ctx.font = font;
    ctx.fillStyle = '#1d1814';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const chars = [...text];
    const widths = chars.map((ch) => {
      const w = ctx.measureText(ch).width * scaleX;
      return ch === '.' ? Math.max(w * 0.72, 16) : w;
    });
    const totalArc = widths.reduce((sum, w) => sum + w, 0) + letterSpacing * Math.max(0, chars.length - 1);
    const totalAngle = totalArc / radius;

    let cursor = -totalAngle / 2;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const charAng = widths[i] / radius;
      const ang = cursor + charAng / 2;
      cursor += charAng + letterSpacing / radius;

      ctx.save();
      if (upward) {
        ctx.translate(W / 2 + Math.sin(ang) * radius, centerY - Math.cos(ang) * radius);
        ctx.rotate(ang);
      } else {
        ctx.translate(W / 2 + Math.sin(ang) * radius, centerY + Math.cos(ang) * radius);
        ctx.rotate(-ang);
      }
      ctx.scale(scaleX, yStretch);
      // Slight double-pass paint edge for crisp heavy Victorian hand-painted slab lettering
      ctx.fillText(ch, 0, 0);
      ctx.fillText(ch, 0.8, 0.4);
      ctx.restore();
    }
  };

  // Line 1: Bold heavy arched "W.M.HARRIS." curving dramatically up beneath the braced timber arch!
  drawProportionalArcText(
    'W.M.HARRIS.',
    440,
    558,
    '900 124px Rockwell, "Clarendon", Georgia, serif',
    { upward: true, scaleX: 1.00, letterSpacing: 5, yStretch: 1.06 }
  );

  // Line 2: Bold horizontal straight "HARNESS MAKER." centered tightly across the mid-panel!
  ctx.save();
  ctx.font = '900 72px Rockwell, "Clarendon", Georgia, serif';
  ctx.fillStyle = '#1d1814';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(W / 2, 386);
  ctx.scale(0.95, 1.08);
  ctx.fillText('HARNESS MAKER', 0, 0);
  ctx.fillText('HARNESS MAKER', 0.8, 0.4);
  ctx.restore();

  // Line 3: Bold deeply curved downward "HORSES & TRAPS FOR HIRE." sweeping across the lower half!
  drawProportionalArcText(
    'HORSES & TRAPS FOR HIRE.',
    525,
    88,
    '900 72px Rockwell, "Clarendon", "Arial Narrow", Georgia, serif',
    { upward: false, scaleX: 0.78, letterSpacing: 3, yStretch: 1.12 }
  );

  // Subtle Edwardian weathering & plank-seam bleed over lettering so paint sits genuinely on the timber boards
  for (let i = 1; i < numPlanks; i++) {
    const px = i * plankW;
    ctx.fillStyle = 'rgba(28,22,16,0.22)';
    ctx.fillRect(px - 1, 0, 2, H);
  }
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(55,45,35,0.06)' : 'rgba(245,238,224,0.065)';
    ctx.fillRect(rand() * W, rand() * H, 3, 2);
  }

  return configureTex(c, 1, 1, true);
}

// 6F. Authentic Victorian White Vitreous Enamel Post Office Plate ("POST OFFICE / FOR / MONEY ORDER, SAVINGS BANK / PARCEL POST, TELEGRAPH / INSURANCE AND ANNUITY BUSINESS")
function createPostOfficeNoticeTex() {
  const W = 1024, H = 480;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = seededRand(1904);

  // Crisp glossy off-white vitreous enamel ground (slightly warm cream-white, no dark box frame!)
  ctx.fillStyle = '#f2efe6';
  ctx.fillRect(0, 0, W, H);

  // Subtle top/bottom enamel edge vignette & faint age patina
  const topV = ctx.createLinearGradient(0, 0, 0, 26);
  topV.addColorStop(0, 'rgba(65,60,52,0.16)');
  topV.addColorStop(1, 'rgba(65,60,52,0.0)');
  ctx.fillStyle = topV;
  ctx.fillRect(0, 0, W, 26);

  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(90,84,72,0.035)' : 'rgba(255,255,252,0.06)';
    ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 4, 2 + rand() * 3);
  }

  const ink = '#171715';
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Helper: draw bold Victorian grotesque sans-serif with custom tracking & maxW fit
  const drawTrackedSans = (text, cx, y, font, { scaleX = 1.0, scaleY = 1.0, tracking = 0, maxW = W - 44 } = {}) => {
    ctx.save();
    ctx.font = font;
    const chars = [...text];
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const rawW = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
    let sx = scaleX;
    if (rawW * sx > maxW) sx = maxW / rawW;

    ctx.translate(cx, y);
    ctx.scale(sx, scaleY);
    let x = -rawW / 2;
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], x + widths[i] / 2, 0);
      x += widths[i] + tracking;
    }
    ctx.restore();
  };

  // Line 1: Huge wide-tracked bold sans-serif "POST OFFICE"
  drawTrackedSans('POST OFFICE', W / 2, 82, '900 112px "Arial Black", "Helvetica Neue", Arial, sans-serif', {
    scaleX: 1.04, scaleY: 1.02, tracking: 10, maxW: W - 44
  });

  // Line 2: Small wide-spaced "FOR"
  drawTrackedSans('FOR', W / 2, 162, '900 36px "Helvetica Neue", Arial, sans-serif', {
    scaleX: 1.12, scaleY: 0.96, tracking: 24, maxW: 240
  });

  // Line 3: Bold condensed "MONEY ORDER, SAVINGS BANK"
  drawTrackedSans('MONEY ORDER ,  SAVINGS BANK', W / 2, 232, '900 68px "Arial Narrow", "Helvetica Neue", Impact, Arial, sans-serif', {
    scaleX: 0.88, scaleY: 1.04, tracking: 1.5, maxW: W - 36
  });

  // Line 4: Larger bold condensed "PARCEL POST, TELEGRAPH"
  drawTrackedSans('PARCEL POST ,  TELEGRAPH', W / 2, 326, '900 84px "Arial Narrow", "Helvetica Neue", Impact, Arial, sans-serif', {
    scaleX: 0.86, scaleY: 1.06, tracking: 2, maxW: W - 36
  });

  // Line 5: "INSURANCE" + small "AND" + "ANNUITY BUSINESS"
  {
    const y5 = 420;
    drawTrackedSans('INSURANCE', 190, y5, '900 68px "Arial Narrow", "Helvetica Neue", Arial, sans-serif', {
      scaleX: 0.82, scaleY: 1.04, tracking: 1, maxW: 345
    });
    drawTrackedSans('AND', 402, y5 + 5, '900 30px "Helvetica Neue", Arial, sans-serif', {
      scaleX: 0.95, scaleY: 0.98, tracking: 3, maxW: 82
    });
    drawTrackedSans('ANNUITY BUSINESS', 725, y5, '900 68px "Arial Narrow", "Helvetica Neue", Arial, sans-serif', {
      scaleX: 0.84, scaleY: 1.04, tracking: 1, maxW: 545
    });
  }

  // Authentic tiny brass/rust mounting screws (top-center & bottom-center) + subtle enamel chips (matching photo!)
  for (const [sx, sy] of [[W * 0.49, 18], [W * 0.495, H - 14]]) {
    ctx.fillStyle = '#5e4b30';
    ctx.beginPath();
    ctx.arc(sx, sy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9c8359';
    ctx.beginPath();
    ctx.arc(sx - 1.5, sy - 1.5, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tiny weathered enamel rust-chip beside the "T" in TELEGRAPH (just like the photo!)
  ctx.fillStyle = '#8b734b';
  ctx.beginPath();
  ctx.arc(W * 0.568, 336, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dfd9cc';
  ctx.beginPath();
  ctx.arc(W * 0.568, 336, 5, 0, Math.PI * 2);
  ctx.fill();

  return configureTex(c, 1, 1, true);
}

// 6D. Semi-transparent gold/cream "POST OFFICE" glass lettering for the bay window (exact archival photo!)
function createPostOfficeWindowTex() {
  const W = 512, H = 96;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(25, 20, 16, 0.55)';
  ctx.fillText('POST OFFICE', W / 2 + 2, H / 2 + 2);
  ctx.fillStyle = '#efe5c8';
  ctx.fillText('POST OFFICE', W / 2, H / 2);
  return configureTex(c, 1, 1, true);
}

// 6E. Curved semicircular wooden crest board with arched "POST OFFICE" lettering above the Post Office doorway!
function createPostOfficeCrestTex() {
  const W = 512, H = 256;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const cx = W / 2;
  const cy = H - 4;
  const R = H - 10;

  // Semicircular dark wooden crest board fill
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = '#27221d';
  ctx.fill();
  ctx.clip();

  // Subtle horizontal weathered timber grain
  const rand = seededRand(1914);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,245,225,0.04)' : 'rgba(10,8,6,0.08)';
    ctx.fillRect(rand() * W, rand() * H, 18 + rand() * 34, 2);
  }

  // Fine gilt/cream inner arch border molding
  ctx.beginPath();
  ctx.arc(cx, cy, R - 14, Math.PI, 0, false);
  ctx.strokeStyle = '#a89572';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Arched "POST OFFICE" lettering curving cleanly around the wooden crest board
  const text = 'POST OFFICE';
  const textR = R - 68;
  const totalAngle = 1.68;
  ctx.font = 'bold 50px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < text.length; i++) {
    const t = i / (text.length - 1) - 0.5;
    const ang = t * totalAngle;
    ctx.save();
    ctx.translate(cx + Math.sin(ang) * textR, cy - Math.cos(ang) * textR);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(12, 9, 6, 0.55)';
    ctx.fillText(text[i], 2, 2);
    ctx.fillStyle = '#f0e7d0';
    ctx.fillText(text[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();

  return configureTex(c, 1, 1, true);
}

// 3. Granite Cobblestone / Setts (Brewery Yard - matches 016.png!)
function createCobbleSet(seed = 202) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const roughC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  const rctx = roughC.getContext('2d');
  const rand = seededRand(seed);

  // Dark earthy joints
  ctx.fillStyle = '#474139';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#1d1d1d';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#e8e8e8';
  rctx.fillRect(0, 0, W, H);

  const rows = 14;
  const rh = H / rows;
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * -18;
    const y = r * rh;
    while (x < W) {
      const sw = 28 + rand() * 18;
      const drawSett = (sx) => {
        const lum = 104 + Math.round((rand() - 0.5) * 38);
        const warm = Math.round((rand() - 0.35) * 18);
        ctx.fillStyle = `rgb(${lum + warm},${lum + Math.round(warm * 0.6)},${lum - Math.round(warm * 0.3)})`;

        ctx.beginPath();
        ctx.roundRect(sx + 2.5, y + 2.5, sw - 5, rh - 5, 5);
        ctx.fill();

        // Highlight wear on top of granite sett
        ctx.fillStyle = 'rgba(235, 228, 215, 0.14)';
        ctx.beginPath();
        ctx.roundRect(sx + 5, y + 4, sw - 10, rh * 0.42, 3);
        ctx.fill();

        const bh = 185 + Math.round((rand() - 0.5) * 45);
        bctx.fillStyle = `rgb(${bh},${bh},${bh})`;
        bctx.beginPath();
        bctx.roundRect(sx + 3, y + 3, sw - 6, rh - 6, 6);
        bctx.fill();

        // Slightly worn glossy tops
        const rv = 135 + Math.round((rand() - 0.5) * 50);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.beginPath();
        rctx.roundRect(sx + 3, y + 3, sw - 6, rh - 6, 5);
        rctx.fill();
      };
      drawSett(x);
      if (x < 0) drawSett(x + W);
      if (x + sw > W) drawSett(x - W);
      x += sw;
    }
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false),
    roughnessMap: configureTex(roughC, 1, 1, false)
  };
}

// 4. Compacted Edwardian Country Dirt Road (Market Square, Duke Street, High Street & Church Street)
function createMarketGroundSet(seed = 303) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const roughC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  const rctx = roughC.getContext('2d');
  const rand = seededRand(seed);

  // Warm compacted Chiltern brown/ochre dirt base
  ctx.fillStyle = '#8b7152';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#e0e0e0';
  rctx.fillRect(0, 0, W, H);

  // Organic patchy earth, damp brown clay hollows & sun-baked dusty ochre dirt
  for (let i = 0; i < 210; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const rad = 18 + rand() * 74;
    const dark = rand() > 0.45;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
    grad.addColorStop(0, dark ? 'rgba(84,62,40,0.28)' : 'rgba(182,152,112,0.24)');
    grad.addColorStop(1, 'rgba(139,113,82,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    if (dark && rand() < 0.25) {
      const rg = rctx.createRadialGradient(x, y, 2, x, y, rad * 0.65);
      rg.addColorStop(0, 'rgba(145,145,145,0.35)');
      rg.addColorStop(1, 'rgba(224,224,224,0)');
      rctx.fillStyle = rg;
      rctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }

  // Subtle soft-edged horse-and-cart wheel track wear streaks across the dirt surface
  for (let i = 0; i < 16; i++) {
    const y = rand() * H;
    const h = 10 + rand() * 22;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(92,69,44,0.10)' : 'rgba(176,147,108,0.09)';
    ctx.fillRect(0, y, W, h);
    bctx.fillStyle = 'rgba(65,65,65,0.14)';
    bctx.fillRect(0, y, W, h * 0.6);
  }

  // Fine compacted earth crumbs, dry loam speckles & scattered tiny Chiltern flint grit
  for (let i = 0; i < 8500; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const s = 1 + rand() * 2.6;
    const isPebble = rand() < 0.08;
    if (isPebble) {
      const pv = 135 + Math.round(rand() * 65);
      ctx.fillStyle = `rgb(${pv},${pv - 10},${pv - 24})`;
      bctx.fillStyle = '#d8d8d8';
    } else {
      const d = Math.round((rand() - 0.5) * 48);
      ctx.fillStyle = `rgb(${132 + d},${106 + Math.round(d * 0.85)},${76 + Math.round(d * 0.7)})`;
      const bv = Math.max(30, Math.min(220, 122 + d * 2));
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    }
    ctx.fillRect(x, y, s, s);
    bctx.fillRect(x, y, s, s);
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false),
    roughnessMap: configureTex(roughC, 1, 1, false)
  };
}

// 5. Stone Flagstone Pavement
function createFlagstoneSet(seed = 404) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  const rand = seededRand(seed);

  ctx.fillStyle = '#605a51';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, 0, W, H);

  const rows = 4;
  const rh = H / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const cw = W / cols;
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + off;
      const y = r * rh;
      const lum = 148 + Math.round((rand() - 0.5) * 26);
      ctx.fillStyle = `rgb(${lum + 4},${lum},${lum - 9})`;
      ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);

      bctx.fillStyle = '#d4d4d4';
      bctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
    }
  }

  for (let i = 0; i < 2000; i++) {
    const x = rand() * W, y = rand() * H;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(40,35,28,0.12)' : 'rgba(230,224,210,0.10)';
    ctx.fillRect(x, y, 3, 3);
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false)
  };
}

// 6. Half-Timbered Tudor Brick-Nogging Wall (Twin-gabled cottages in Photo 1!)
function createHalfTimberSet(seed = 505) {
  const W = 512, H = 512;
  const brick = createBrickSet({ seed, baseR: 144, baseG: 78, baseB: 58, sootAmount: 0.1 });
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');

  // Draw base brick
  ctx.drawImage(brick.map.image, 0, 0, W, H);
  bctx.drawImage(brick.bumpMap.image, 0, 0, W, H);

  // Dark weathered oak timber frame beams (vertical posts, horizontal rails, diagonal braces)
  const drawBeam = (x, y, w, h) => {
    ctx.fillStyle = '#3d2f24';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(110, 86, 65, 0.25)';
    ctx.fillRect(x + 3, y + 3, Math.max(1, w - 6), Math.max(1, h - 6));
    bctx.fillStyle = '#f0f0f0';
    bctx.fillRect(x, y, w, h);
  };

  // Horizontal beams
  drawBeam(0, 0, W, 22);
  drawBeam(0, 246, W, 24);
  drawBeam(0, H - 20, W, 20);

  // Vertical studs
  for (let i = 0; i < 4; i++) {
    drawBeam(i * 128, 0, 20, H);
  }

  // Diagonal timber braces
  ctx.strokeStyle = '#3d2f24';
  ctx.lineWidth = 18;
  bctx.strokeStyle = '#ececec';
  bctx.lineWidth = 18;
  const braces = [
    [10, 256, 134, 14],
    [390, 256, 504, 14],
    [10, H - 14, 134, 258],
    [390, H - 14, 504, 258]
  ];
  for (const [x1, y1, x2, y2] of braces) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    bctx.beginPath(); bctx.moveTo(x1, y1); bctx.lineTo(x2, y2); bctx.stroke();
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false)
  };
}

// 7. Weathered Wood Planks / Oak Staves
function createWoodSet({ seed = 606, baseR = 92, baseG = 66, baseB = 46, planks = 8 } = {}) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  const rand = seededRand(seed);

  const pw = W / planks;
  for (let i = 0; i < planks; i++) {
    const x = i * pw;
    const dr = (rand() - 0.5) * 26;
    const dg = (rand() - 0.5) * 20;
    const db = (rand() - 0.5) * 14;
    ctx.fillStyle = `rgb(${Math.round(baseR + dr)},${Math.round(baseG + dg)},${Math.round(baseB + db)})`;
    ctx.fillRect(x, 0, pw, H);

    bctx.fillStyle = '#c8c8c8';
    bctx.fillRect(x + 2, 0, pw - 4, H);

    // Grain streaks
    for (let g = 0; g < 45; g++) {
      const gx = x + 2 + rand() * (pw - 4);
      ctx.fillStyle = rand() > 0.5 ? 'rgba(20,12,6,0.16)' : 'rgba(180,150,115,0.10)';
      ctx.fillRect(gx, 0, 1 + rand() * 2, H);
    }

    // Plank seam
    ctx.fillStyle = 'rgba(14,9,5,0.65)';
    ctx.fillRect(x, 0, 3, H);
    bctx.fillStyle = '#202020';
    bctx.fillRect(x, 0, 3, H);
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false)
  };
}

// 8. Weathered Limestone / Ashlar Coping (for Lion Statue & Stepped Coping)
function createStoneSet(seed = 707, weathered = false) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bctx = bumpC.getContext('2d');
  const rand = seededRand(seed);

  ctx.fillStyle = '#c8bfae';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 140; i++) {
    const x = rand() * W, y = rand() * H, r = 12 + rand() * 55;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const mossy = rand() < 0.2;
    grad.addColorStop(0, mossy ? 'rgba(92,98,74,0.16)' : (rand() > 0.5 ? 'rgba(65,58,48,0.15)' : 'rgba(240,235,222,0.16)'));
    grad.addColorStop(1, 'rgba(190,180,165,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 4500; i++) {
    const x = rand() * W, y = rand() * H;
    const v = 130 + Math.round(rand() * 90);
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.22)`;
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(x, y, 2, 2);
  }

  if (weathered) {
    // Mineral flecks and tiny pits share the same relief and colour mask.
    const colour = ctx.getImageData(0,0,W,H);
    const relief = bctx.getImageData(0,0,W,H);
    for (let i=0;i<colour.data.length;i+=4) {
      const grit = (rand() - rand())*40 - (rand()<.025 ? 56 : 0);
      for (let c=0;c<3;c++) {
        colour.data[i+c] += grit;
        relief.data[i+c] += grit*.65;
      }
    }
    ctx.putImageData(colour,0,0);
    bctx.putImageData(relief,0,0);
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false)
  };
}

// 9. Diamond-Leaded Brewery Window Glass Texture (EXACT MATCH to 016.png!)
function createDiamondLatticeWindowTex(emissive = false) {
  const W = 256, H = 512;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');

  if (emissive) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#ffd48a');
    grad.addColorStop(0.5, '#f2a950');
    grad.addColorStop(1, '#c97228');
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#2c3842');
    grad.addColorStop(0.45, '#1d252c');
    grad.addColorStop(1, '#313a40');
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, W, H);

  // Subtle individual crown glass reflections
  if (!emissive) {
    ctx.fillStyle = 'rgba(180, 200, 215, 0.08)';
    for (let y = 0; y < H; y += 36) {
      for (let x = 0; x < W; x += 28) {
        if ((x + y) % 56 === 0) {
          ctx.fillRect(x, y, 20, 26);
        }
      }
    }
  }

  // Diagonal diamond lead cames (exact match to 016.png!)
  ctx.strokeStyle = emissive ? '#1e1915' : '#1b1d1f';
  ctx.lineWidth = 3;
  const stepX = 32;
  const stepY = 44;
  for (let i = -H; i < W + H; i += stepX) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + H * (stepX / stepY), H);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - H * (stepX / stepY), H);
    ctx.stroke();
  }

  // Subtle horizontal saddle bars
  ctx.strokeStyle = '#151515';
  ctx.lineWidth = 4;
  for (let y = 85; y < H; y += 110) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  return configureTex(c, 1, 1, true);
}

// 10. Georgian/Victorian Sash Window Glass (with soft curtain / interior hint)
function createSashWindowTex(emissive = false, glazingBars = true) {
  const W = 256, H = 384;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');

  if (emissive) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#ffe3a8');
    grad.addColorStop(0.6, '#f0ad58');
    grad.addColorStop(1, '#c47430');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#2a3946');
    grad.addColorStop(0.55, '#19222b');
    grad.addColorStop(1, '#263038');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Hint of Edwardian lace curtains on upper sides
    ctx.fillStyle = 'rgba(220, 214, 198, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(68, 0); ctx.quadraticCurveTo(40, H * 0.48, 22, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, 0); ctx.lineTo(W - 68, 0); ctx.quadraticCurveTo(W - 40, H * 0.48, W - 22, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }

  if (!glazingBars) return configureTex(c, 1, 1, true);

  // White painted glazing bars (6-over-6 look)
  const barCol = emissive ? '#2c241c' : '#e4dfd2';
  ctx.fillStyle = barCol;
  ctx.fillRect(0, 0, W, 10);
  ctx.fillRect(0, H - 10, W, 10);
  ctx.fillRect(0, 0, 10, H);
  ctx.fillRect(W - 10, 0, 10, H);
  // Meeting rail
  ctx.fillRect(0, H * 0.48, W, 12);
  // Vertical mullions
  ctx.fillRect(W * 0.33 - 3, 0, 6, H);
  ctx.fillRect(W * 0.66 - 3, 0, 6, H);
  // Horizontal glazing bars
  ctx.fillRect(0, H * 0.24 - 2, W, 5);
  ctx.fillRect(0, H * 0.74 - 2, W, 5);

  return configureTex(c, 1, 1, true);
}

// 10b. Procedural English Oak / Beech Tree Bark (Albedo + Bump)
function createTreeBarkSet(seed = 612) {
  const W = 256, H = 512;
  const colC = createCanvas(W, H);
  const bumpC = createCanvas(W, H);
  const ctx = colC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  const rand = seededRand(seed);

  ctx.fillStyle = '#43382e';
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, W, H);

  for (let i = 0; i < 160; i++) {
    const x = rand() * W;
    const rw = 3 + rand() * 10;
    const shade = Math.round((rand() - 0.5) * 34);
    ctx.strokeStyle = `rgb(${68 + shade}, ${56 + shade}, ${46 + shade})`;
    ctx.lineWidth = rw;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= H; y += 32) {
      ctx.lineTo(x + Math.sin(y * 0.025 + i) * 5 + (rand() - 0.5) * 4, y);
    }
    ctx.stroke();

    const bVal = Math.max(20, Math.min(240, 128 + shade * 2.4));
    bCtx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.lineWidth = rw * 0.85;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    for (let y = 0; y <= H; y += 32) {
      bCtx.lineTo(x + Math.sin(y * 0.025 + i) * 5, y);
    }
    bCtx.stroke();
  }

  for (let i = 0; i < 90; i++) {
    const x = rand() * W;
    const y = rand() * H;
    ctx.fillStyle = rand() > 0.3 ? 'rgba(24, 19, 15, 0.42)' : 'rgba(66, 86, 52, 0.24)';
    ctx.fillRect(x, y, 2 + rand() * 4, 14 + rand() * 42);
  }

  return {
    map: configureTex(colC, 1, 2, true),
    bumpMap: configureTex(bumpC, 1, 2, false)
  };
}

// 10c. Botanical Semi-Transparent Deciduous Leaf Cluster Sprig Texture (Oak / Beech / Elm)
function createLeafSprigTex({
  seed = 901,
  baseR = 64,
  baseG = 102,
  baseB = 46,
  leafCount = 96,
  leafAlpha = 0.80
} = {}) {
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const rand = seededRand(seed);

  ctx.clearRect(0, 0, S, S);

  // Delicate branching wooden twigs radiating from center
  const twigTips = [];
  ctx.lineCap = 'round';
  const mainTwigs = 7;
  for (let t = 0; t < mainTwigs; t++) {
    const baseAngle = (t / mainTwigs) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const len = 118 + rand() * 82;
    const cx = S * 0.5 + (rand() - 0.5) * 26;
    const cy = S * 0.52 + (rand() - 0.5) * 26;
    const mx = cx + Math.cos(baseAngle) * len * 0.55 + (rand() - 0.5) * 22;
    const my = cy + Math.sin(baseAngle) * len * 0.55 + (rand() - 0.5) * 22;
    const ex = cx + Math.cos(baseAngle) * len;
    const ey = cy + Math.sin(baseAngle) * len;

    ctx.strokeStyle = 'rgba(62, 47, 34, 0.82)';
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    twigTips.push([mx, my, baseAngle]);
    twigTips.push([ex, ey, baseAngle]);

    for (const side of [-1, 1]) {
      const subA = baseAngle + side * (0.45 + rand() * 0.35);
      const subL = 40 + rand() * 48;
      const sx = mx + Math.cos(subA) * subL;
      const sy = my + Math.sin(subA) * subL;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      twigTips.push([sx, sy, subA]);
    }
  }

  // Individual semi-transparent botanical leaves with midrib veins & natural sky gaps
  const drawLeaf = (lx, ly, angle, len, wid, r, g, b, alpha) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(0, -len * 0.1, 0, -len);
    grad.addColorStop(0, `rgba(${Math.max(12, r - 18)}, ${Math.max(16, g - 18)}, ${Math.max(10, b - 12)}, ${Math.min(0.92, alpha + 0.08)})`);
    grad.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, ${alpha})`);
    grad.addColorStop(1, `rgba(${Math.min(220, r + 24)}, ${Math.min(230, g + 26)}, ${Math.min(180, b + 14)}, ${Math.max(0.42, alpha - 0.18)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-wid, -len * 0.28, -wid * 0.85, -len * 0.78, 0, -len);
    ctx.bezierCurveTo(wid * 0.85, -len * 0.78, wid, -len * 0.28, 0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = `rgba(${Math.min(230, r + 28)}, ${Math.min(235, g + 30)}, ${Math.min(180, b + 15)}, ${alpha * 0.5})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(0, -len * 0.82);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < leafCount; i++) {
    const tip = twigTips[Math.floor(rand() * twigTips.length)];
    const spread = 14 + rand() * 56;
    const oa = rand() * Math.PI * 2;
    const lx = tip[0] + Math.cos(oa) * spread;
    const ly = tip[1] + Math.sin(oa) * spread;

    const distFromCenter = Math.hypot(lx - S * 0.5, ly - S * 0.5);
    if (distFromCenter > S * 0.41) continue;

    const leafAngle = tip[2] + (rand() - 0.5) * 2.1;
    const len = 30 + rand() * 26;
    const wid = len * (0.34 + rand() * 0.14);
    const v = Math.round((rand() - 0.5) * 34);
    const warm = Math.round((rand() - 0.45) * 18);
    const r = Math.max(18, Math.min(215, baseR + v + warm));
    const g = Math.max(28, Math.min(225, baseG + v + Math.round(warm * 0.6)));
    const b = Math.max(14, Math.min(150, baseB + Math.round(v * 0.6)));
    const a = leafAlpha * (0.80 + rand() * 0.25);

    drawLeaf(lx, ly, leafAngle, len, wid, r, g, b, Math.min(0.90, a));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// 10d. Dense Clipped English Privet Hedge Core Texture (Albedo + Bump)
function createHedgeCoreSet(seed = 941) {
  const S = 512;
  const colC = createCanvas(S, S);
  const bumpC = createCanvas(S, S);
  const ctx = colC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  const rand = seededRand(seed);

  // Deep shadowy interior of clipped privet
  ctx.fillStyle = '#182b15';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, S, S);

  // Subtle dark woody inner twigs
  for (let i = 0; i < 85; i++) {
    ctx.strokeStyle = 'rgba(42, 33, 24, 0.55)';
    ctx.lineWidth = 1.5 + rand() * 2.2;
    const x = rand() * S, y = rand() * S;
    const a = rand() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * (18 + rand() * 28), y + Math.sin(a) * (18 + rand() * 28));
    ctx.stroke();
  }

  // Hundreds of tightly clipped glossy small oval privet leaves
  for (let i = 0; i < 1650; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const a = rand() * Math.PI * 2;
    const len = 10 + rand() * 11;
    const wid = len * (0.42 + rand() * 0.14);
    const layer = i / 1650;
    const r = Math.round(28 + layer * 44 + (rand() - 0.5) * 18);
    const g = Math.round(52 + layer * 66 + (rand() - 0.5) * 22);
    const b = Math.round(24 + layer * 24 + (rand() - 0.5) * 12);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, wid, len * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const bv = Math.round(70 + layer * 165);
    bCtx.save();
    bCtx.translate(x, y);
    bCtx.rotate(a);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.beginPath();
    bCtx.ellipse(0, 0, wid, len * 0.5, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();
  }

  return {
    map: configureTex(colC, 4, 1.2, true),
    bumpMap: configureTex(bumpC, 4, 1.2, false)
  };
}

// 10e. Semi-Transparent Small-Leaved Clipped Privet Sprig Texture (for feathery hedge silhouette!)
function createPrivetSprigTex({ seed = 948, baseR = 54, baseG = 92, baseB = 42 } = {}) {
  const S = 256;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const rand = seededRand(seed);
  ctx.clearRect(0, 0, S, S);

  // Fine green-brown twigs
  for (let t = 0; t < 6; t++) {
    const a = (t / 6) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const l = 55 + rand() * 42;
    ctx.strokeStyle = 'rgba(54, 48, 32, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(S * 0.5, S * 0.5);
    ctx.lineTo(S * 0.5 + Math.cos(a) * l, S * 0.5 + Math.sin(a) * l);
    ctx.stroke();
  }

  // Dense small oval privet leaves with natural clipped silhouette gaps
  for (let i = 0; i < 115; i++) {
    const rad = Math.pow(rand(), 0.65) * S * 0.41;
    const a = rand() * Math.PI * 2;
    const lx = S * 0.5 + Math.cos(a) * rad;
    const ly = S * 0.5 + Math.sin(a) * rad;
    const la = a + (rand() - 0.5) * 1.4;
    const len = 14 + rand() * 11;
    const wid = len * 0.44;
    const v = Math.round((rand() - 0.5) * 30);
    const r = Math.max(18, Math.min(185, baseR + v));
    const g = Math.max(32, Math.min(205, baseG + v));
    const b = Math.max(14, Math.min(130, baseB + Math.round(v * 0.5)));
    const alpha = 0.72 + rand() * 0.22;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(la);
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, wid, len * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${Math.min(220, r + 28)},${Math.min(230, g + 30)},${Math.min(160, b + 16)},${alpha * 0.55})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.35);
    ctx.lineTo(0, len * 0.35);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// 10f. Feathery Pinnate Wisteria Compound Foliage Texture (paired spring-green leaflets along arching stems!)
function createWisteriaLeafTex(seed = 955) {
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const rand = seededRand(seed);
  ctx.clearRect(0, 0, S, S);

  // Draw 6 feathery pinnate compound wisteria leaf fronds fanning outward
  const drawPinnateFrond = (ox, oy, angle, length, pairs) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);

    // Arching green rachis stem
    ctx.strokeStyle = 'rgba(84, 108, 48, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(10, -length * 0.5, 4, -length);
    ctx.stroke();

    const drawLeaflet = (px, py, la, llen, lwid) => {
      const v = Math.round((rand() - 0.5) * 28);
      const r = Math.max(40, Math.min(175, 92 + v));
      const g = Math.max(70, Math.min(205, 136 + v));
      const b = Math.max(24, Math.min(115, 52 + Math.round(v * 0.5)));
      const alpha = 0.76 + rand() * 0.16;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(la);
      const grad = ctx.createLinearGradient(0, 0, 0, -llen);
      grad.addColorStop(0, `rgba(${r - 12}, ${g - 12}, ${b - 6}, ${Math.min(0.92, alpha + 0.08)})`);
      grad.addColorStop(1, `rgba(${Math.min(220, r + 26)}, ${Math.min(235, g + 26)}, ${Math.min(150, b + 14)}, ${Math.max(0.50, alpha - 0.14)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-lwid, -llen * 0.30, -lwid * 0.72, -llen * 0.78, 0, -llen);
      ctx.bezierCurveTo(lwid * 0.72, -llen * 0.78, lwid, -llen * 0.30, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    // Paired opposite leaflets along the rachis
    for (let i = 1; i <= pairs; i++) {
      const t = i / (pairs + 0.8);
      const sx = 2 * (1 - t) * t * 10 + t * t * 4;
      const sy = -t * length;
      const sizeProfile = Math.sin(t * Math.PI * 0.85 + 0.25);
      const llen = (28 + rand() * 10) * sizeProfile;
      const lwid = llen * 0.34;
      drawLeaflet(sx, sy, -1.05 + (rand() - 0.5) * 0.22, llen, lwid);
      drawLeaflet(sx, sy, 1.05 + (rand() - 0.5) * 0.22, llen, lwid);
    }
    // Terminal tip leaflet
    drawLeaflet(4, -length, (rand() - 0.5) * 0.15, 28, 9.5);
    ctx.restore();
  };

  const fronds = [
    [256, 285, -1.15, 195, 5],
    [256, 275, -0.58, 210, 6],
    [256, 270, 0.04, 215, 6],
    [256, 275, 0.62, 208, 6],
    [256, 288, 1.18, 192, 5],
    [248, 295, -2.2, 160, 4],
    [264, 295, 2.15, 160, 4]
  ];
  for (const [fx, fy, fa, fl, fp] of fronds) {
    drawPinnateFrond(fx, fy, fa + (rand() - 0.5) * 0.14, fl, fp);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// 10g. Pendulous Cascading Wisteria Blossom Raceme Texture (lavender, lilac, mauve-violet & pale cream tips!)
function createWisteriaBlossomTex(seed = 966) {
  const W = 256, H = 512;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = seededRand(seed);
  ctx.clearRect(0, 0, W, H);

  // Draw 3 intertwined hanging wisteria flower racemes per card for rich cascading fullness
  const racemes = [
    { cx: 128, topY: 16, botY: 488, maxW: 62, count: 145 },
    { cx: 76, topY: 42, botY: 395, maxW: 44, count: 90 },
    { cx: 180, topY: 36, botY: 412, maxW: 46, count: 95 }
  ];

  // Delicate green central flower stems
  ctx.strokeStyle = 'rgba(94, 112, 62, 0.78)';
  ctx.lineWidth = 2.5;
  for (const rc of racemes) {
    ctx.beginPath();
    ctx.moveTo(rc.cx, rc.topY);
    ctx.quadraticCurveTo(rc.cx + (rand() - 0.5) * 14, (rc.topY + rc.botY) * 0.5, rc.cx + (rand() - 0.5) * 8, rc.botY - 12);
    ctx.stroke();
  }

  // Overlapping delicate lilac/lavender/mauve pea-like wisteria florets tapering toward tip!
  const palette = [
    [146, 118, 198], // rich lavender-violet
    [168, 142, 218], // soft English wisteria lilac
    [128, 98, 182],  // deeper mauve-purple (upper shaded florets)
    [194, 174, 232], // pale sunlit lavender
    [224, 214, 244]  // creamy-lilac tip highlight
  ];

  for (const rc of racemes) {
    for (let i = 0; i < rc.count; i++) {
      const t = Math.pow(rand(), 0.88); // 0 = top, 1 = tapered hanging tip
      const y = rc.topY + t * (rc.botY - rc.topY);
      // Natural teardrop-cone raceme profile: broad near top, gracefully tapered to fine buds at bottom
      const profile = Math.pow(1 - t, 0.72) * (0.35 + 0.65 * Math.sin(Math.min(1, t * 5.0) * Math.PI * 0.5));
      const x = rc.cx + (rand() - 0.5) * 2.0 * rc.maxW * profile;

      const petalR = (7.5 + rand() * 6.5) * (0.55 + 0.55 * (1 - t * 0.65));
      const palIdx = t > 0.72
        ? (rand() > 0.4 ? 3 : 4)
        : Math.floor(rand() * (t < 0.25 ? 3 : 4));
      const [pr, pg, pb] = palette[palIdx];
      const jitter = Math.round((rand() - 0.5) * 22);
      const r = Math.max(85, Math.min(248, pr + jitter));
      const g = Math.max(68, Math.min(238, pg + jitter));
      const b = Math.max(135, Math.min(255, pb + jitter));
      const alpha = (0.76 + rand() * 0.20) * (1 - t * 0.14);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rand() - 0.5) * 1.1);
      // Soft two-lobed pea-flower petal silhouette
      ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, petalR * 0.78, petalR * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle deeper throat/petal accent
      ctx.fillStyle = `rgba(${Math.max(60, r - 28)},${Math.max(48, g - 28)},${Math.max(105, b - 18)},${alpha * 0.65})`;
      ctx.beginPath();
      ctx.ellipse(0, -petalR * 0.25, petalR * 0.42, petalR * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// 11. Market House Clock Face Texture
function createClockFaceTex() {
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const cx = S / 2, cy = S / 2, r = S * 0.46;

  ctx.fillStyle = '#181c20';
  ctx.fillRect(0, 0, S, S);

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#14171a';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#c8a656';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r - 24, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#b49246';
  ctx.stroke();

  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#e5c878';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const theta = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(theta);
    // Radially oriented Roman numerals (bases pointing inward toward center; VI upside down at 6 o'clock)
    ctx.fillText(numerals[i], 0, -(r - 58));
    ctx.restore();
  }

  // Subtle golden minute chapter ticks around the dial perimeter
  ctx.strokeStyle = '#c8a656';
  for (let m = 0; m < 60; m++) {
    const isHour = m % 5 === 0;
    const a = (m / 60) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.lineWidth = isHour ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(0, -(r - 24));
    ctx.lineTo(0, -(r - (isHour ? 11 : 16)));
    ctx.stroke();
    ctx.restore();
  }

  // Dial rendered without static painted hands — live 3D gilded hands in marketHall.js show real local time!
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#d4b362';
  ctx.fill();

  return configureTex(c, 1, 1, true);
}

// 12. Historic Painted Signage Textures
function createSignTexture(lines, {
  w = 1024, h = 256,
  bg = '#dfd6c2',
  border = '#5b4c3c',
  textColor = '#3a2b20',
  fontMain = 'bold 74px Georgia, serif',
  fontSub = '600 34px Georgia, serif',
  weathered = true
} = {}) {
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = seededRand(lines.join('').length * 97 + 13);

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, w - 48, h - 48);
  }

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (lines.length === 1) {
    ctx.font = fontMain;
    ctx.fillText(lines[0], w / 2, h / 2 + 2);
  } else if (lines.length > 2) {
    ctx.font = fontMain;
    ctx.fillText(lines[0], w / 2, h * .235, w - 84);
    ctx.fillRect(48, h * .375, w - 96, 3);
    ctx.font = fontSub;
    const spacing = h * .56 / (lines.length - 1);
    for (let i = 1; i < lines.length; i++) {
      ctx.fillText(lines[i], w / 2, h * .375 + (i - .5) * spacing, w - 84);
    }
  } else {
    ctx.font = fontMain;
    ctx.fillText(lines[0], w / 2, h * 0.38);
    ctx.font = fontSub;
    ctx.fillText(lines[1], w / 2, h * 0.72);
  }

  if (weathered) {
    for (let i = 0; i < 60; i++) {
      const x = rand() * w, y = rand() * h, rad = 10 + rand() * 45;
      const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(70, 58, 45, 0.16)');
      g.addColorStop(1, 'rgba(70, 58, 45, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createRisingSunSignTex() {
  const W = 768, H = 500;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = seededRand(1903);
  ctx.fillStyle = '#6f6454';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(38,30,22,0.10)' : 'rgba(190,174,146,0.08)';
    ctx.fillRect(rand() * W, rand() * H, 30 + rand() * 120, 1 + rand() * 3);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // Stretch each word to its painted width and shade it down to the left.
  const paint = (text, x, y, size, width, angle = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = `bold ${size}px "Helvetica Neue", Arial, sans-serif`;
    ctx.scale(width / ctx.measureText(text).width, 1);
    ctx.fillStyle = '#241d17';
    for (let i = 10; i > 0; i -= 2) ctx.fillText(text, -i, i * 0.7);
    ctx.fillStyle = '#e9e0cc';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  paint('T', W / 2 - 88, 142, 104, 66, -0.10);
  paint('H', W / 2, 136, 104, 70);
  paint('E', W / 2 + 88, 142, 104, 62, 0.10);
  paint('RISING', W / 2, 290, 158, 640);
  paint('SUN', W / 2, 462, 192, 600);

  return configureTex(c, 1, 1, true);
}

function createRisingSunNoticeTex() {
  const W = 1024, H = 680;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#26231f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#e4dccb';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Five pale lines, filling the panel as in the photograph
  [
    'HERBERT HICKMAN',
    'LICENSED TO SELL',
    'BEER BY RETAIL',
    'TO BE CONSUMED ON',
    'OR OFF THE PREMISES'
  ].forEach((text, i) => {
    ctx.save();
    ctx.translate(W / 2, 78 + i * 131);
    ctx.font = `bold ${i ? 92 : 104}px Georgia, "Times New Roman", serif`;
    ctx.scale((W - 70) / ctx.measureText(text).width, 1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  });
  return configureTex(c, 1, 1, true);
}

function createStarInnSignTex() {
  const W = 512, H = 640;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = seededRand(1929);
  ctx.fillStyle = '#1f2f45';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(10,14,20,0.12)' : 'rgba(150,160,170,0.05)';
    ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 3, 30 + rand() * 110);
  }
  ctx.strokeStyle = '#c9a24a';
  ctx.lineWidth = 9;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Five-pointed gilt star, each point split into a light and a shaded facet
  const cx = W / 2, cy = 222, outer = 158, inner = 63;
  const point = (i) => {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? inner : outer;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#a87c2c' : '#e2bd62';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(...point(i));
    ctx.lineTo(...point(i + 1));
    ctx.closePath();
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#efe4c8';
  for (const [text, y, size, width] of [['STAR', 488, 130, 390], ['INN', 594, 104, 230]]) {
    ctx.save();
    ctx.translate(cx, y);
    ctx.font = `bold ${size}px Georgia, "Times New Roman", serif`;
    ctx.scale(width / ctx.measureText(text).width, 1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  return configureTex(c, 1, 1, true);
}

// The oblique view shows a rising pale band and ARMS at the foot.
// A plain shield and scrolls suggest the indistinct device without assigning family arms.
function createBuckinghamBoard() {
  const canvas = createCanvas(1024,1200);
  const ctx = canvas.getContext('2d');
  ctx.scale(2,2);
  ctx.fillStyle = '#1e362e';
  ctx.fillRect(0,0,512,600);
  ctx.strokeStyle = '#ceac68';
  ctx.lineWidth = 6;
  ctx.strokeRect(15,15,482,570);
  ctx.save();
  ctx.beginPath();
  ctx.rect(20,20,472,560);
  ctx.clip();
  ctx.translate(256,0);
  for (const side of [-1,1]) {
    ctx.save();
    ctx.scale(side,1);
    ctx.lineWidth = 8;
    ctx.stroke(new Path2D('M0 99 C90 96 73 27 159 55 C222 74 188 165 141 127 C113 107 156 81 164 108 M169 135 C268 202 197 288 173 316 Q150 362 209 390 Q101 409 77 354'));
    ctx.restore();
  }
  ctx.fillStyle = '#803a2b';
  const shield = new Path2D('M-158 144 Q-80 151 0 107 Q80 151 158 144 L150 262 Q144 360 0 422 Q-144 360 -150 262Z');
  ctx.fill(shield);
  ctx.stroke(shield);
  ctx.lineWidth = 3;
  ctx.stroke(new Path2D('M-171 425 Q-87 404 0 443 Q87 404 171 425'));
  ctx.save();
  ctx.translate(0,264);
  ctx.rotate(-.68);
  ctx.fillStyle = '#f1db9d';
  ctx.fillRect(-384,-61,768,122);
  ctx.fillStyle = '#41251c';
  ctx.fillRect(-384,-53,768,3);
  ctx.fillRect(-384,50,768,3);
  ctx.font = 'bold 86px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('BUCKINGHAM',0,29,567);
  ctx.restore();
  ctx.fillStyle = '#f5e5bf';
  fitLettering(ctx,'ARMS',-180,464,180,550);
  ctx.restore();
  return configureTex(canvas,1,1,true);
}

// The Buckingham Arms' roof sign, in three panels as in SWOP photograph RHW40269.
// The photograph is black and white, so the ground colour is a guess.
function createRoofSignTex() {
  const W = 2048, H = 192;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = seededRand(1920);
  ctx.fillStyle = '#23382d';
  ctx.fillRect(0, 0, W, H);
  // Upright boards, slightly weathered
  for (let x = 0; x < W; x += 43) {
    ctx.fillStyle = `rgba(12,20,16,${.08 + rand() * .16})`;
    ctx.fillRect(x, 0, 43, H);
    ctx.fillStyle = 'rgba(8,12,10,0.5)';
    ctx.fillRect(x, 0, 2, H);
  }
  ctx.fillStyle = '#efe9da';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // The brewery's initials are larger than the words on either side.
  for (const [text, x, y, size, width] of [
    ['ALES &', 341, 142, 126, 520], ['A·B·C', 1024, 160, 178, 560], ['STOUT.', 1707, 142, 126, 540]
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.font = `bold ${size}px Georgia, "Times New Roman", serif`;
    ctx.scale(width / ctx.measureText(text).width, 1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  return configureTex(c, 1, 1, true);
}

// Fit the ink of some lettering exactly to a box.
function fitLettering(ctx, text, x0, y0, x1, y1) {
  ctx.save();
  ctx.font = 'bold 200px "Arial Black", Arial, Helvetica, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(text);
  ctx.translate(x0, y1);
  ctx.scale((x1 - x0) / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
    (y1 - y0) / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
  ctx.fillText(text, m.actualBoundingBoxLeft, -m.actualBoundingBoxDescent);
  ctx.restore();
}

// Rub paint away along the mortar courses and in small flecks.
function wearWallPaint(ctx, W, H, courses, rand) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i <= courses; i++) {
    ctx.fillStyle = `rgba(0,0,0,${.12 + rand() * .16})`;
    ctx.fillRect(0, i * H / courses, W, 3);
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(0,0,0,${.1 + rand() * .35})`;
    ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 9, 1 + rand() * 4);
  }
  ctx.restore();
}

// The gable sign in SWOP photograph RHW40269. A, B and C run through both lines.
// Its ground colour is a guess, as for the roof sign.
function createGablePaintTex() {
  const W = 2048, H = 512, cut = 62;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const outline = inset => {
    const a = inset, b = cut + inset * .4;
    ctx.beginPath();
    ctx.moveTo(a, b); ctx.lineTo(b, a); ctx.lineTo(W - b, a); ctx.lineTo(W - a, b);
    ctx.lineTo(W - a, H - b); ctx.lineTo(W - b, H - a); ctx.lineTo(b, H - a); ctx.lineTo(a, H - b);
    ctx.closePath();
  };
  ctx.fillStyle = 'rgba(35,56,45,0.93)';
  outline(2);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#efe9da';
  ctx.lineWidth = 11;
  outline(20);
  ctx.stroke();

  const top = 78, bottom = 436;
  for (const [text, x0, y0, x1, y1] of [
    ['A', 58, top, 236, bottom], ['YLESBURY', 246, top, 976, 244],
    ['B', 996, top, 1142, bottom], ['REWERY', 1160, top, 1752, 244],
    ['C', 1772, top, 1916, bottom], ['OS', 1926, 214, 2008, 300],
    ['A', 312, 282, 404, bottom], ['LES', 412, 312, 676, bottom], ['&', 730, 326, 838, bottom],
    ['S', 1206, 282, 1286, bottom], ['TOUT.', 1296, 312, 1722, bottom]
  ]) fitLettering(ctx, text, x0, y0, x1, y1);
  wearWallPaint(ctx, W, H, 14, seededRand(1921));
  return configureTex(c, 1, 1, true);
}

function createTeaGardensPaintTex() {
  const W = 1024, H = 416;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efe9da';
  fitLettering(ctx, 'TEA', 312, 16, 690, 180);
  fitLettering(ctx, 'GARDENS', 16, 228, 1008, 400);
  wearWallPaint(ctx, W, H, 11, seededRand(1922));
  return configureTex(c, 1, 1, true);
}

// The tobacconist's at the north end of Duke Street. The project's owner supplied the wording
// and the gable sign's justified rectangle. No photograph of the signs has been found, so the
// colours and letterforms are guesses.
const TOBACCONIST_BLUE = '#22365a', TOBACCONIST_CREAM = '#f1ead6';

function createTobacconistGableTex() {
  // 2.76 m by 0.9 m, the two lines filling the same width
  const W = 2048, H = 668;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.globalAlpha = .94;
  ctx.fillStyle = TOBACCONIST_BLUE;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = ctx.fillStyle = TOBACCONIST_CREAM;
  ctx.lineWidth = 12;
  ctx.strokeRect(22, 22, W - 44, H - 44);
  fitLettering(ctx, 'CHOCOLATE', 84, 74, W - 84, 366);
  fitLettering(ctx, 'SWEETS & TOBACCO', 84, 414, W - 84, 596);
  wearWallPaint(ctx, W, H, 12, seededRand(1931));
  return configureTex(c, 1, 1, true);
}

function createCigarettesSignTex() {
  const W = 1024, H = 260;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = TOBACCONIST_BLUE;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = ctx.fillStyle = TOBACCONIST_CREAM;
  ctx.lineWidth = 9;
  ctx.strokeRect(17, 17, W - 34, H - 34);
  fitLettering(ctx, 'CIGARETTES', 62, 66, W - 62, H - 66);
  return configureTex(c, 1, 1, true);
}

// The Crown, Duke Street. The narrow title panel and the arched crown
// follow the photograph. The lettering and paint colours are inferred.
function createCrownSignTex() {
  const c = createCanvas(1024,1200);
  const ctx = c.getContext('2d');
  ctx.scale(2,2);
  const field = ctx.createRadialGradient(256,300,40,256,300,370);
  field.addColorStop(0,'#75322a');
  field.addColorStop(1,'#401817');
  ctx.fillStyle = field;
  ctx.fillRect(0,0,512,600);
  const gilt = ctx.createLinearGradient(118,0,394,0);
  for (const [x,colour] of [[0,'#b58037'],[.23,'#ffedb1'],[.45,'#dbad58'],[.72,'#fff1bc'],[1,'#c18c39']]) {
    gilt.addColorStop(x,colour);
  }
  const cream = '#ffedbb', umber = '#61351d';
  ctx.strokeStyle = '#cd9f59';
  ctx.lineWidth = 5;
  ctx.strokeRect(16,16,480,568);
  ctx.fillStyle = cream;
  ctx.textAlign = 'center';
  ctx.font = 'bold 62px Georgia, serif';
  ctx.fillText('THE CROWN',256,85,424);
  ctx.fillRect(21,109,470,4);

  function paint(path,fill,stroke,width) {
    const shape = new Path2D(path);
    if (fill) { ctx.fillStyle=fill; ctx.fill(shape); }
    if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(shape); }
  }
  function jewel(x,y,r,colour) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle=colour;
    ctx.fill();
  }
  // Velvet cap and the two pearl-set bows beneath the orb.
  paint('M163 410 C157 344 115 286 190 296 Q256 267 322 296 C397 286 355 344 349 410Z','#a02e27',umber,5);
  for (const side of [-1,1]) {
    ctx.save();
    ctx.translate(256,0);
    ctx.scale(side,1);
    const bow='M0 259 C102 220 176 264 95 362';
    paint(bow,null,umber,30);
    paint(bow,null,'#e6b863',21);
    for(let i=1;i<16;i++) {
      const t=i/16, u=1-t;
      const x=306*u*u*t+528*u*t*t+95*t*t*t;
      const y=259*u**3+660*u*u*t+792*u*t*t+362*t**3;
      jewel(x,y-8,5,cream);
    }
    ctx.restore();
  }
  paint('M243 247 H269 L266 355 H246Z',gilt,umber,3);
  for(let y=265;y<335;y+=14) jewel(256,y,5,cream);
  jewel(256,235,23,umber);
  jewel(256,235,20,gilt);
  paint('M247 217 L244 198 L229 202 V181 L246 185 L242 168 H270 L266 185 L283 181 V202 L268 198 L265 217Z',gilt,umber,2);
  // Alternating crosses and fleurs-de-lis rise from the curved circlet.
  for (const side of [-1,1]) {
    ctx.save();
    ctx.translate(256,0);
    ctx.scale(side,1);
    paint('M31 394 Q62 377 41 361 Q28 373 31 349 Q42 336 52 354 Q45 333 65 313 Q80 337 67 356 Q85 336 94 354 Q94 373 79 364 Q61 380 79 401Z','#f1cd7a',umber,3);
    paint('M80 396 L107 366 L90 357 L99 340 L115 346 L119 328 L141 337 L131 355 L146 360 L136 381 L121 375 L102 414Z','#f4d48c',umber,3);
    ctx.restore();
  }
  paint('M236 390 L244 364 L219 370 V339 L244 346 L238 320 H274 L268 346 L293 339 V370 L268 364 L276 390Z',gilt,umber,3);
  jewel(256,354,9,'#743426');
  paint('M150 390 Q256 360 362 390 L351 439 Q256 417 161 439Z',gilt,umber,4);
  paint('M150 394 Q256 363 362 394 M160 434 Q256 411 352 434',null,cream,6);
  for(let i=-3;i<=3;i++) {
    const x=256+29*i, y=398+1.35*i*i;
    jewel(x,y,10,umber);
    jewel(x,y,7,i%2 ? cream : '#9d3026');
  }
  paint('M153 439 Q256 410 359 439 L365 461 Q256 436 147 461Z',cream,umber,4);
  return configureTex(c,1,1,true);
}

// 12A-2. Historic Hanging Inn Sign for the Commercial Hotel (formerly The Wheatsheaf) — bound golden-umber Wheatsheaf on cream signboard!
function createWheatsheafSignTex() {
  const W = 384, H = 480;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = seededRand(1904);

  // Warm weathered parchment / cream painted wooden inn-sign board
  const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.46, 20, W * 0.5, H * 0.5, W * 0.82);
  bgGrad.addColorStop(0, '#e3d9c3');
  bgGrad.addColorStop(0.7, '#d4c6aa');
  bgGrad.addColorStop(1, '#bca989');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical painted timber plank joints & grain
  for (let i = 0; i < 90; i++) {
    ctx.strokeStyle = `rgba(92, 74, 52, ${0.03 + rand() * 0.04})`;
    ctx.lineWidth = 1;
    const gx = rand() * W;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx + (rand() - 0.5) * 4, H);
    ctx.stroke();
  }
  for (const px of [W * 0.33, W * 0.67]) {
    ctx.strokeStyle = 'rgba(65, 50, 34, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, 14);
    ctx.lineTo(px, H - 14);
    ctx.stroke();
  }

  // Dark painted outer & fine inner pinstripe border
  ctx.strokeStyle = '#2d231a';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  ctx.strokeStyle = 'rgba(72, 56, 38, 0.58)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  const cx = W * 0.5;
  const waistY = H * 0.545;

  // 1. BOLD UNDER-SILHOUETTE OF THE BOUND WHEATSHEAF (broad arching crown, tight pinched waist, flared base — exact archival silhouette!)
  ctx.save();
  ctx.beginPath();
  // Top broad arching dome of wheat ears
  ctx.moveTo(cx - 34, waistY);
  ctx.bezierCurveTo(cx - 48, waistY - 46, cx - 150, waistY - 58, cx - 148, waistY - 118);
  ctx.bezierCurveTo(cx - 144, waistY - 192, cx - 72, waistY - 216, cx, waistY - 218);
  ctx.bezierCurveTo(cx + 72, waistY - 216, cx + 144, waistY - 192, cx + 148, waistY - 118);
  ctx.bezierCurveTo(cx + 150, waistY - 58, cx + 48, waistY - 46, cx + 34, waistY);
  // Lower flared sheaf of cut stalks
  ctx.bezierCurveTo(cx + 50, waistY + 52, cx + 98, waistY + 114, cx + 118, waistY + 156);
  ctx.quadraticCurveTo(cx, waistY + 174, cx - 118, waistY + 156);
  ctx.bezierCurveTo(cx - 98, waistY + 114, cx - 50, waistY + 52, cx - 34, waistY);
  ctx.closePath();

  const sheafGrad = ctx.createLinearGradient(cx - 140, waistY - 210, cx + 140, waistY + 160);
  sheafGrad.addColorStop(0, '#4f3a22');
  sheafGrad.addColorStop(0.35, '#7a592b');
  sheafGrad.addColorStop(0.62, '#5a3f20');
  sheafGrad.addColorStop(1, '#3b2917');
  ctx.fillStyle = sheafGrad;
  ctx.fill();
  ctx.restore();

  // 2. INDIVIDUAL GOLDEN-BROWN LOWER STALKS FANNING OUT FROM THE WAIST
  for (let i = -18; i <= 18; i++) {
    const t = i / 18;
    const x0 = cx + t * 32;
    const x1 = cx + t * 116 + (rand() - 0.5) * 6;
    const y1 = waistY + 156 + (1 - t * t) * 12 + (rand() - 0.5) * 6;
    const isLight = (i + 18) % 3 === 0;
    ctx.strokeStyle = isLight ? 'rgba(186, 144, 72, 0.72)' : 'rgba(54, 37, 20, 0.68)';
    ctx.lineWidth = isLight ? 2.4 : 2.8;
    ctx.beginPath();
    ctx.moveTo(x0, waistY - 4);
    ctx.quadraticCurveTo(cx + t * 56, waistY + 78, x1, y1);
    ctx.stroke();
  }

  // 3. ARCHING UPPER WHEAT STALKS, PLUMP KERNEL EARS & FINE AWNS FORMING THE BROAD CROWN
  for (let i = -19; i <= 19; i++) {
    const t = i / 19; // -1 .. +1
    const absT = Math.abs(t);
    const x0 = cx + t * 30;
    const ctrlX = cx + t * (92 + absT * 38);
    const ctrlY = waistY - (142 - absT * 36);
    const tipX = cx + t * (148 - absT * 6) + (rand() - 0.5) * 8;
    const tipY = waistY - (204 - absT * absT * 102) + (rand() - 0.5) * 10;

    // Stalk curve
    ctx.strokeStyle = (i % 2 === 0) ? 'rgba(176, 134, 64, 0.75)' : 'rgba(66, 46, 24, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x0, waistY + 2);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();

    // Stippled wheat-ear kernels along the outer 45% of each arching stalk
    for (let k = 0; k < 5; k++) {
      const u = 0.58 + k * 0.10;
      const omt = 1 - u;
      const kx = omt * omt * x0 + 2 * omt * u * ctrlX + u * u * tipX;
      const ky = omt * omt * waistY + 2 * omt * u * ctrlY + u * u * tipY;
      const dx = 2 * omt * (ctrlX - x0) + 2 * u * (tipX - ctrlX);
      const dy = 2 * omt * (ctrlY - waistY) + 2 * u * (tipY - ctrlY);
      const ang = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(ang);
      ctx.fillStyle = k % 2 === 0 ? '#9c7436' : '#5e4221';
      ctx.beginPath();
      ctx.ellipse(0, -3.5, 6.8, 3.2, 0.25, 0, Math.PI * 2);
      ctx.ellipse(0, 3.5, 6.8, 3.2, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Fine radiating wheat awns / beards around the crown edge
    const awnAng = Math.atan2(tipY - ctrlY, tipX - ctrlX);
    ctx.strokeStyle = 'rgba(72, 52, 28, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + Math.cos(awnAng) * 14, tipY + Math.sin(awnAng) * 14);
    ctx.stroke();
  }

  // 4. CINCHED CENTRAL TWISTED ROPE / RIBBON BINDING BAND AT THE WAIST
  const bandGrad = ctx.createLinearGradient(cx - 44, waistY - 14, cx + 44, waistY + 14);
  bandGrad.addColorStop(0, '#3a2416');
  bandGrad.addColorStop(0.5, '#9e6b32');
  bandGrad.addColorStop(1, '#321e12');
  ctx.fillStyle = bandGrad;
  ctx.beginPath();
  ctx.roundRect(cx - 42, waistY - 15, 84, 30, 8);
  ctx.fill();
  ctx.strokeStyle = '#26180e';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  for (let rx = -28; rx <= 28; rx += 14) {
    ctx.strokeStyle = 'rgba(215, 178, 108, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + rx - 4, waistY - 13);
    ctx.lineTo(cx + rx + 5, waistY + 13);
    ctx.stroke();
  }

  // 5. SUBTLE ANTIQUE SERIF LEGEND ALONG LOWER MARGIN
  ctx.fillStyle = '#33261a';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('THE WHEATSHEAF', cx, H - 36);

  // Aged outdoor weathering patina
  for (let i = 0; i < 55; i++) {
    const wx = rand() * W, wy = rand() * H, rad = 10 + rand() * 38;
    const wg = ctx.createRadialGradient(wx, wy, 2, wx, wy, rad);
    wg.addColorStop(0, 'rgba(66, 52, 36, 0.14)');
    wg.addColorStop(1, 'rgba(66, 52, 36, 0)');
    ctx.fillStyle = wg;
    ctx.fillRect(wx - rad, wy - rad, rad * 2, rad * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// 12B. Historic Symmetrical Scalloped-Corner Lion Brewery Tall Brewhouse Signboard!
function createBreweryGableSignTex() {
  const W = 1024, H = 560;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const traceSilhouette = (inset = 0) => {
    const xL = 36 + inset;
    const xR = W - 36 - inset;
    const yT = 28 + inset;
    const yB = H - 28 - inset;
    const R = Math.max(24, 118 - inset);

    ctx.beginPath();
    ctx.moveTo(xL + R, yT);
    ctx.lineTo(xR - R, yT);
    // Top-right concave quarter-circle scallop
    ctx.arc(xR, yT, R, Math.PI, Math.PI / 2, true);
    ctx.lineTo(xR, yB - R);
    // Bottom-right concave quarter-circle scallop (exact mirror of top-right!)
    ctx.arc(xR, yB, R, -Math.PI / 2, -Math.PI, true);
    ctx.lineTo(xL + R, yB);
    // Bottom-left concave quarter-circle scallop (exact mirror of top-left!)
    ctx.arc(xL, yB, R, 0, -Math.PI / 2, true);
    ctx.lineTo(xL, yT + R);
    // Top-left concave quarter-circle scallop
    ctx.arc(xL, yT, R, Math.PI / 2, 0, true);
    ctx.closePath();
  };

  // Fill weathered cream-plaster cartouche & clip interior weathering
  ctx.save();
  traceSilhouette(0);
  ctx.fillStyle = '#e2dac6';
  ctx.fill();
  ctx.clip();

  const rand = seededRand(1914);
  for (let i = 0; i < 160; i++) {
    const x = rand() * W, y = rand() * H, rad = 14 + rand() * 58;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
    grad.addColorStop(0, rand() > 0.4 ? 'rgba(84, 70, 52, 0.14)' : 'rgba(255, 250, 238, 0.12)');
    grad.addColorStop(1, 'rgba(84, 70, 52, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(65, 54, 40, 0.08)' : 'rgba(255, 250, 240, 0.08)';
    ctx.fillRect(rand() * W, rand() * H, 3, 2);
  }

  // Crisp centered historic brewery lettering across the symmetrical scalloped plaque
  ctx.fillStyle = '#382a20';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 90px Georgia, serif';
  ctx.fillText('LION BREWERY', W / 2, 210);

  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('WELCH ALE BREWERY LTD', W / 2, 316);

  ctx.font = '600 32px Georgia, serif';
  ctx.fillText('FINE ALES & STOUT', W / 2, 392);
  ctx.restore();

  // Crisp raised dark molded border following the exact symmetrical 4-corner scalloped silhouette!
  traceSilhouette(2);
  ctx.strokeStyle = '#5c4e3e';
  ctx.lineWidth = 14;
  ctx.stroke();

  traceSilhouette(14);
  ctx.strokeStyle = '#7c6d5a';
  ctx.lineWidth = 4;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// 13E. Authentic Ordnance Survey Cast-Metal Flush Bracket Benchmark ("O S / Broad Arrow / B M / S0117")
// Exact layout matching real UK OS Flush Bracket (two upper square lug sockets, central recessed datum pocket
// with horizontal datum cuts, chunky raised Broad Arrow flanked by O / S / B / M, and cast serial "S0117").
function createOSFlushBracketSet() {
  const W = 256, H = 460;
  const colC = createCanvas(W, H), ctx = colC.getContext('2d');
  const bmpC = createCanvas(W, H), bctx = bmpC.getContext('2d');
  const rand = seededRand(117);

  // Weathered pewter-grey / slate-gunmetal cast-metal ground (exact match to archival OS flush bracket photo!)
  ctx.fillStyle = '#757b79';
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#686868';
  bctx.fillRect(0, 0, W, H);

  // Authentic pitted sand-cast metal texture & subtle aged mottling
  for (let i = 0; i < 2600; i++) {
    const r = rand();
    ctx.fillStyle = r < 0.42
      ? 'rgba(34,38,36,0.22)'
      : r < 0.86
        ? 'rgba(182,190,186,0.16)'
        : 'rgba(116,102,78,0.16)'; // faint rust/lichen fleck
    const px = rand() * W, py = rand() * H;
    ctx.fillRect(px, py, 2 + rand() * 3.5, 2 + rand() * 3.5);
    bctx.fillStyle = r > 0.5 ? 'rgba(135,135,135,0.26)' : 'rgba(65,65,65,0.26)';
    bctx.fillRect(px, py, 2, 2);
  }

  // Thick raised rounded outer rim along left, top & right sides (matching cast flush bracket bezel!)
  const rimHi = '#969c99';
  const rimDark = '#2d312f';
  const drawRim = (c, col, lw, ox = 0, oy = 0) => {
    c.save();
    c.translate(ox, oy);
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineCap = 'square';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(14, H - 10);
    c.lineTo(14, 14);
    c.lineTo(W - 14, 14);
    c.lineTo(W - 14, H - 10);
    c.stroke();
    c.restore();
  };
  drawRim(ctx, rimDark, 24, 3, 3);
  drawRim(ctx, rimHi, 22, 0, 0);
  drawRim(ctx, '#b2b8b4', 8, -3, -3);
  drawRim(bctx, '#e8e8e8', 22, 0, 0);

  // Two deep recessed square mounting / bracket lug sockets near the top (signature "two eyes" of an OS flush bracket!)
  for (const sx of [78, W - 78]) {
    // Deep recessed inner cavity
    ctx.fillStyle = '#1b1d1b';
    ctx.fillRect(sx - 23, 66, 46, 44);
    // Subtle lower inner bevel catching light
    ctx.fillStyle = '#4a4e4b';
    ctx.fillRect(sx - 20, 96, 40, 12);
    // Crisp dark top overhang shadow
    ctx.fillStyle = '#0e100e';
    ctx.fillRect(sx - 23, 66, 46, 14);

    bctx.fillStyle = '#080808';
    bctx.fillRect(sx - 23, 66, 46, 44);
  }

  // Subtle vertical cast twin guide grooves between the two square sockets
  for (const gx of [W / 2 - 9, W / 2 + 9]) {
    ctx.fillStyle = 'rgba(38,42,40,0.45)';
    ctx.fillRect(gx, 62, 3, 68);
    bctx.fillStyle = '#3c3c3c';
    bctx.fillRect(gx, 62, 3, 68);
  }

  // Horizontal levelling datum cut (left & right notches) + deep central recessed datum pocket directly above the broad arrow!
  ctx.fillStyle = '#202321';
  ctx.fillRect(62, 140, 32, 7);
  ctx.fillRect(W - 94, 140, 32, 7);
  bctx.fillStyle = '#181818';
  bctx.fillRect(62, 140, 32, 7);
  bctx.fillRect(W - 94, 140, 32, 7);

  // Recessed central triangular/rectangular pocket behind the top of the Broad Arrow
  const pocketGrad = ctx.createLinearGradient(0, 144, 0, 240);
  pocketGrad.addColorStop(0, '#0f120f');
  pocketGrad.addColorStop(0.35, '#2b302b');
  pocketGrad.addColorStop(1, '#686e6b');
  ctx.fillStyle = pocketGrad;
  ctx.fillRect(W / 2 - 42, 144, 84, 96);
  // Crisp dark shadowed left edge of central pocket
  ctx.fillStyle = '#141714';
  ctx.fillRect(W / 2 - 42, 144, 10, 74);
  bctx.fillStyle = '#161616';
  bctx.fillRect(W / 2 - 42, 144, 84, 62);

  // Chunky raised cast-metal Broad Arrow (crow's foot) emerging cleanly from the center!
  const drawArrow = (c, col, lw, ox = 0, oy = 0) => {
    c.save();
    c.translate(ox, oy);
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(W / 2, 186);
    c.lineTo(W / 2, 272);
    c.moveTo(W / 2 - 34, 256);
    c.lineTo(W / 2, 184);
    c.lineTo(W / 2 + 34, 256);
    c.stroke();
    c.restore();
  };
  drawArrow(ctx, '#1e211f', 19, 4, 5);
  drawArrow(ctx, '#4f5452', 17, 1, 2);
  drawArrow(ctx, '#8b918e', 13, 0, 0);
  drawArrow(ctx, '#aeb4b0', 5, -2, -2);
  drawArrow(bctx, '#f2f2f2', 17, 0, 0);

  // Helper: chunky raised cast-iron/bronze embossed block letters (auto-fitted cleanly inside outer bezel!)
  const drawCastText = (text, x, y, font, maxW = W - 56) => {
    ctx.save();
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rawW = ctx.measureText(text).width || 1;
    const sx = rawW > maxW ? maxW / rawW : 1.0;
    ctx.translate(x, y);
    ctx.scale(sx, 1.0);
    // Heavy bottom-right relief cast shadow
    ctx.fillStyle = '#1e211f';
    ctx.fillText(text, 4, 4);
    ctx.fillStyle = '#4a4f4d';
    ctx.fillText(text, 2, 2);
    // Raised metal face + top-left catchlight
    ctx.fillStyle = '#9aa09d';
    ctx.fillText(text, 0, 0);
    ctx.fillStyle = '#b6bcb8';
    ctx.fillText(text, -1.2, -1.2);
    ctx.restore();

    bctx.save();
    bctx.font = font;
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.translate(x, y);
    bctx.scale(sx, 1.0);
    bctx.fillStyle = '#f2f2f2';
    bctx.fillText(text, 0, 0);
    bctx.restore();
  };

  // Flanking "O   S" (upper) and "B   M" (lower) around the Broad Arrow (exact OS flush bracket layout!)
  const letterFont = '900 58px "Arial Black", "Rockwell", Georgia, sans-serif';
  drawCastText('O', 56, 200, letterFont);
  drawCastText('S', W - 56, 200, letterFont);
  drawCastText('B', 60, 294, letterFont);
  drawCastText('M', W - 58, 294, letterFont);

  // Chunky full-width cast serial number "S0117" directly below B & M!
  drawCastText('S0117', W / 2, 358, '900 56px "Arial Black", "Rockwell", Georgia, sans-serif', W - 62);

  // Subtle green moss tufts hugging the extreme outer mortar edges (just like the weathered historic photo!)
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(72,96,42,0.34)' : 'rgba(98,118,52,0.28)';
    const onLeft = rand() > 0.5;
    const mx = onLeft ? rand() * 14 : W - 14 + rand() * 14;
    ctx.fillRect(mx, rand() * H, 4 + rand() * 6, 4 + rand() * 8);
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bmpC, 1, 1, false)
  };
}

// 13C. Carved Limestone Square Oculus Date-Stone Face Texture (for Lion Brewery Archway round oculus!)
// Matches the archival close-up photo: pale weathered limestone square plaque with recessed bevel frame,
// circular inner moulded chamfer around the open round hole, and carved spandrel corner numerals (1 8 / 4 0).
function createArchOculusFaceTex() {
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = c.getContext('2d');
  const rand = seededRand(1840);
  const cx = S / 2, cy = S / 2;
  const { radius, frameWidth } = LION_ARCH_LOCAL.oculus;
  const holeR = S * radius / frameWidth;

  // Clear to transparent, then draw weathered pale limestone square with circular hole punched cleanly out
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, S, S);
  ctx.arc(cx, cy, holeR, 0, Math.PI * 2, true);
  ctx.clip('evenodd');

  // Pale weathered Buckinghamshire limestone base
  ctx.fillStyle = '#d4cbb8';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(90,80,66,0.065)' : 'rgba(255,250,240,0.07)';
    ctx.fillRect(rand() * S, rand() * S, 2 + rand() * 5, 2 + rand() * 4);
  }

  // Moulded outer recessed square border bevel
  ctx.strokeStyle = 'rgba(55,48,40,0.55)';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, S - 28, S - 28);
  ctx.strokeStyle = 'rgba(248,244,234,0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, S - 44, S - 44);

  // Moulded concentric stone ring bevel hugging the circular oculus
  ctx.strokeStyle = 'rgba(65,58,48,0.48)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, holeR + 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(250,246,238,0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, holeR + 19, 0, Math.PI * 2);
  ctx.stroke();

  // Four carved relief date numerals tucked neatly into the 4 square spandrel corners ("1" "8" / "3" "8" = 1838)
  const corners = [
    ['1', 56, 62],
    ['8', S - 56, 62],
    ['3', 56, S - 56],
    ['8', S - 56, S - 56]
  ];
  ctx.font = '900 44px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [ch, x, y] of corners) {
    // Deep recessed carved shadow + pale stone highlight lip
    ctx.fillStyle = 'rgba(42,36,30,0.78)';
    ctx.fillText(ch, x - 2, y - 2);
    ctx.fillStyle = 'rgba(248,244,234,0.75)';
    ctx.fillText(ch, x + 1.5, y + 1.5);
    ctx.fillStyle = '#52493e';
    ctx.fillText(ch, x, y);
  }

  ctx.restore();
  return configureTex(c, 1, 1, true);
}

// 13D. Dark Weathered Molded Horizontal Brewery Arch Signboard (directly beneath the round oculus in archival photo!)
function createArchFriezeSignTex() {
  const W = 1024, H = 200;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = seededRand(19142);

  // Dark weathered charcoal-slate painted signboard panel (high contrast against the pale limestone oculus above!)
  ctx.fillStyle = '#33312d';
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal weathered timber/slate mottling & aged rain streaks
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(20,18,16,0.14)' : 'rgba(180,172,154,0.06)';
    ctx.fillRect(rand() * W, rand() * H, 4 + rand() * 14, 1 + rand() * 3);
  }

  // Recessed inner bevel shadow from the surrounding 3D moulded frame
  const topGrad = ctx.createLinearGradient(0, 0, 0, 26);
  topGrad.addColorStop(0, 'rgba(10,10,8,0.68)');
  topGrad.addColorStop(1, 'rgba(10,10,8,0.0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, 26);

  ctx.strokeStyle = 'rgba(195,186,166,0.32)';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  // Weathered raised/gilt Victorian brewery lettering across the dark panel:
  // Line 1: Bold clean grotesque sans-serif "THOMAS PARSONS,"
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px "Helvetica Neue", Arial, Helvetica, sans-serif';
  ctx.fillStyle = 'rgba(12,11,10,0.72)';
  ctx.fillText('THOMAS PARSONS,', W / 2 + 3, 72 + 3);
  ctx.fillStyle = '#d4cab4';
  ctx.fillText('THOMAS PARSONS,', W / 2, 72);

  // Line 2: Wide extended Egyptian slab-serif "LION  STEAM  BREWERY" spanning across the signboard
  const drawExtendedSlab = (text, cx, cy, fillStyle, dx = 0, dy = 0) => {
    ctx.save();
    ctx.translate(cx + dx, cy + dy);
    ctx.scale(1.52, 1.0);
    ctx.font = 'bold 38px "Rockwell", "Courier New", Georgia, serif';
    ctx.fillStyle = fillStyle;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  const line2 = 'LION   STEAM   BREWERY';
  drawExtendedSlab(line2, W / 2, 146, 'rgba(12,11,10,0.68)', 2.5, 2.5);
  drawExtendedSlab(line2, W / 2, 146, '#c2b7a0', 0, 0);

  // Subtle weathered distressing across the lettering so it reads authentically historic
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(46,44,40,0.22)' : 'rgba(210,202,184,0.07)';
    ctx.fillRect(rand() * W, rand() * H, 3 + rand() * 6, 2 + rand() * 4);
  }

  return configureTex(c, 1, 1, true);
}

// 13B. Authentic September 1905 West Wycombe Farm Stock Auction Broadsheet Poster (for Market House brick piers!)
// Matches the exact Edwardian letterpress wood-type hierarchy & stacked "24 [head of / SHORTHORN] CATTLE" layout in the archival photo.
function createMarketHallAuctionPosterTex(seed = 1905) {
  const W = 512, H = 768;
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = seededRand(seed);

  // Off-white weathered Edwardian newsprint / poster paper stock (clean pasted sheet, no heavy black frame)
  ctx.fillStyle = '#ebe5d6';
  ctx.fillRect(0, 0, W, H);

  // Subtle paper fiber mottling, light vertical/horizontal paste creases & edge toning
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(95,82,62,0.045)' : 'rgba(255,252,244,0.06)';
    ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 4, 2 + rand() * 3);
  }
  // Subtle aged paper vignette along outer edges
  const edgeShade = ctx.createRadialGradient(W / 2, H / 2, W * 0.34, W / 2, H / 2, H * 0.62);
  edgeShade.addColorStop(0, 'rgba(0,0,0,0)');
  edgeShade.addColorStop(1, 'rgba(72,60,44,0.16)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, W, H);

  // Faint horizontal fold crease across mid-sheet
  ctx.fillStyle = 'rgba(70,58,44,0.08)';
  ctx.fillRect(0, H * 0.49, W, 2);
  ctx.fillStyle = 'rgba(255,252,245,0.14)';
  ctx.fillRect(0, H * 0.49 + 2, W, 2);

  const ink = '#191613';
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Helper: draw crisp condensed/stretched letterpress line fitted neatly within maxW
  const drawScaledLine = (text, x, y, font, { scaleX = 1.0, scaleY = 1.0, maxW = W - 48, doubleInk = false } = {}) => {
    ctx.save();
    ctx.font = font;
    const rawW = ctx.measureText(text).width || 1;
    let sx = scaleX;
    if (rawW * sx > maxW) sx = maxW / rawW;
    ctx.translate(x, y);
    ctx.scale(sx, scaleY);
    ctx.fillText(text, 0, 0);
    if (doubleInk) ctx.fillText(text, 0.7, 0.3);
    ctx.restore();
  };

  // Helper: small Victorian printer's ornamental rule
  const drawRule = (y, halfW = 120, thick = 2) => {
    ctx.fillStyle = '#2a241e';
    ctx.fillRect(W / 2 - halfW, y - thick / 2, halfW * 2, thick);
    ctx.beginPath();
    ctx.arc(W / 2, y, thick * 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
  };

  // Line 1: Top compact bold condensed farm heading
  drawScaledLine('FILLINGDON AND CHIPPS FARMS', W / 2, 46, '900 26px "Impact", "Arial Narrow", Georgia, sans-serif', {
    scaleX: 0.92, scaleY: 1.05, maxW: W - 52
  });

  // Line 2: Massive heavy ultra-bold block capitals "WEST WYCOMBE"
  drawScaledLine('WEST WYCOMBE', W / 2, 102, '900 62px "Impact", "Arial Black", "Rockwell", sans-serif', {
    scaleX: 0.96, scaleY: 1.06, maxW: W - 42, doubleInk: true
  });

  // Fine printer's rule + Date line
  drawRule(146, 130, 2);
  drawScaledLine('Monday, September 25th, 1905', W / 2, 174, 'italic 700 25px Georgia, "Times New Roman", serif', {
    scaleX: 0.98, maxW: W - 64
  });

  // Line 4: HUGE tall condensed wood-type headline "FARMING STOCK"
  drawScaledLine('FARMING STOCK', W / 2, 244, '900 84px "Impact", "Arial Narrow", "Rockwell", sans-serif', {
    scaleX: 0.80, scaleY: 1.18, maxW: W - 38, doubleInk: true
  });

  // Line 5: Bold condensed "10 YOUNG CART HORSES"
  drawScaledLine('10 YOUNG CART HORSES', W / 2, 320, '900 48px "Impact", "Arial Narrow", Georgia, sans-serif', {
    scaleX: 0.86, scaleY: 1.10, maxW: W - 48, doubleInk: true
  });

  // Line 6: Iconic Edwardian stacked letterpress row: HUGE "24" | stacked "head of / SHORTHORN" | HUGE "CATTLE"
  {
    const rowY = 398;
    // Left: HUGE tall condensed "24"
    drawScaledLine('24', 86, rowY + 2, '900 88px "Impact", "Arial Narrow", sans-serif', {
      scaleX: 0.82, scaleY: 1.12, maxW: 112, doubleInk: true
    });
    // Center-top: small serif italic "head of"
    drawScaledLine('head of', 216, rowY - 24, 'italic 700 23px Georgia, "Times New Roman", serif', {
      scaleX: 0.98, maxW: 130
    });
    // Center-bottom: bold condensed "SHORTHORN"
    drawScaledLine('SHORTHORN', 216, rowY + 18, '900 35px "Impact", "Arial Narrow", sans-serif', {
      scaleX: 0.74, scaleY: 1.12, maxW: 136, doubleInk: true
    });
    // Right: HUGE tall condensed "CATTLE"
    drawScaledLine('CATTLE', 384, rowY + 2, '900 86px "Impact", "Arial Narrow", sans-serif', {
      scaleX: 0.72, scaleY: 1.12, maxW: 186, doubleInk: true
    });
  }

  // Line 7: Fine Victorian serif body line "6 sows with litters in pig, 100 head of poultry,"
  drawScaledLine('6 sows with litters in pig, 100 head of poultry,', W / 2, 466, '700 22px Georgia, "Times New Roman", serif', {
    scaleX: 0.94, maxW: W - 46
  });

  // Line 8: "Collection of" (small italic) + bold condensed "AGRICULTURAL IMPLEMENTS."
  drawScaledLine('Collection of', W / 2, 498, 'italic 700 20px Georgia, "Times New Roman", serif', {
    scaleX: 1.0, maxW: W - 90
  });
  drawScaledLine('AGRICULTURAL IMPLEMENTS.', W / 2, 534, '900 38px "Impact", "Arial Narrow", sans-serif', {
    scaleX: 0.84, scaleY: 1.06, maxW: W - 46, doubleInk: true
  });

  // Printer's divider rule + Sale time
  drawRule(572, 90, 2);
  drawScaledLine("Sale at 12.30 o'clock", W / 2, 608, '700 28px Georgia, "Times New Roman", serif', {
    scaleX: 0.96, maxW: W - 70
  });

  // Auctioneers: small "Messrs." + huge tall bold condensed "FRANKLIN & JONES"
  drawScaledLine('Messrs.', W / 2, 644, 'italic 700 21px Georgia, "Times New Roman", serif', {
    scaleX: 1.0, maxW: 160
  });
  drawScaledLine('FRANKLIN & JONES', W / 2, 692, '900 64px "Impact", "Arial Narrow", "Rockwell", sans-serif', {
    scaleX: 0.80, scaleY: 1.15, maxW: W - 42, doubleInk: true
  });

  // Subtle ink-bleed speckles & weathered dust over the printed sheet
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.45 ? 'rgba(235,228,212,0.18)' : 'rgba(65,54,40,0.07)';
    ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 3, 1 + rand() * 2);
  }

  return configureTex(c, 1, 1, true);
}

// 13. Public Notice Poster (for Lion Arch pier notice)
function createNoticePosterTex(seed = 808) {
  const c = createCanvas(256, 360);
  const ctx = c.getContext('2d');
  const rand = seededRand(seed);

  ctx.fillStyle = '#ddd3bc';
  ctx.fillRect(0, 0, 256, 360);
  ctx.strokeStyle = '#3c342a';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, 236, 340);

  ctx.fillStyle = '#25201b';
  ctx.textAlign = 'center';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('PRINCES RISBOROUGH', 128, 46);
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('MARKET NOTICE', 128, 84);
  ctx.fillRect(28, 102, 200, 3);

  ctx.font = '15px Georgia, serif';
  const rows = [
    'CORN & CATTLE MARKET',
    'EVERY THURSDAY',
    'AT THE MARKET HOUSE',
    'BY ORDER OF THE PARISH',
    'WELCH ALE BREWERY LTD',
    'FINE ALES & STOUT'
  ];
  rows.forEach((t, i) => ctx.fillText(t, 128, 144 + i * 32));

  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = 'rgba(90,74,52,0.12)';
    ctx.fillRect(rand() * 256, rand() * 360, 24, 18);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 1C. Authentic Buckinghamshire Georgian Flemish-Bond Vitrified-Header Brick (silver-grey headers + muted red stretchers!)
function createVitrifiedBrickSet(seed = 439) {
  const W = 512, H = 512;
  const colC = createCanvas(W, H), colCtx = colC.getContext('2d');
  const bmpC = createCanvas(W, H), bmpCtx = bmpC.getContext('2d');
  const rghC = createCanvas(W, H), rghCtx = rghC.getContext('2d');
  const rand = seededRand(seed);

  // Pale weathered Buckinghamshire lime mortar bed
  colCtx.fillStyle = '#b7ac9d';
  colCtx.fillRect(0, 0, W, H);
  bmpCtx.fillStyle = '#404040';
  bmpCtx.fillRect(0, 0, W, H);
  rghCtx.fillStyle = '#e8e8e8';
  rghCtx.fillRect(0, 0, W, H);

  // The standard wall UV covers about 2.2 x 1.9 metres. Keep the local
  // silver-grey headers in Flemish bond at the same scale as the brick scans.
  const rows = 24;
  const rowH = H / rows;
  const m = 2;
  const units = 6;
  const unitW = W / units;
  const stretchW = unitW * (2 / 3);
  const headW = unitW * (1 / 3);

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * (unitW * 0.5);
    for (let u = -1; u < units; u++) {
      const x0 = u * unitW + offset;
      // 1) Stretcher brick: muted dusty red-brown / warm plum-grey
      const drawBrick = (bx, bw, isHeader) => {
        let cr, cg, cb, rghVal;
        if (isHeader) {
          // Pale vitrified silver-grey / blue-grey Buckinghamshire header brick!
          const v = 132 + (rand() - 0.5) * 44;
          cr = v - 4 + (rand() - 0.5) * 10;
          cg = v + (rand() - 0.5) * 10;
          cb = v + 6 + (rand() - 0.5) * 12;
          rghVal = Math.round(170 + rand() * 36); // slightly vitrified subtle sheen
        } else {
          // Muted dusty terracotta-brown stretcher brick (occasionally grey-tinted)
          const mixGrey = rand() < 0.32 ? 0.55 : 0.0;
          const tr = 148 + (rand() - 0.5) * 28;
          const tg = 94 + (rand() - 0.5) * 20;
          const tb = 78 + (rand() - 0.5) * 18;
          const gr = 126 + (rand() - 0.5) * 22;
          cr = tr * (1 - mixGrey) + gr * mixGrey;
          cg = tg * (1 - mixGrey) + gr * mixGrey;
          cb = tb * (1 - mixGrey) + (gr + 4) * mixGrey;
          rghVal = Math.round(212 + rand() * 28);
        }
        colCtx.fillStyle = `rgb(${Math.round(cr)},${Math.round(cg)},${Math.round(cb)})`;
        colCtx.fillRect(bx + m / 2, y + m / 2, bw - m, rowH - m);
        // Subtle mottled texture specks
        for (let k = 0; k < 20; k++) {
          const sx = bx + m + rand() * Math.max(2, bw - 2 * m);
          const sy = y + m + rand() * Math.max(2, rowH - 2 * m);
          colCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(28,24,20,0.12)';
          colCtx.fillRect(sx, sy, 1 + rand() * 5, 1 + rand() * 2);
        }
        const bv = Math.round(188 + rand() * 42);
        bmpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bmpCtx.fillRect(bx + m / 2, y + m / 2, bw - m, rowH - m);
        rghCtx.fillStyle = `rgb(${rghVal},${rghVal},${rghVal})`;
        rghCtx.fillRect(bx + m / 2, y + m / 2, bw - m, rowH - m);
      };
      drawBrick(x0, stretchW, false);
      drawBrick(x0 + stretchW, headW, true);
    }
  }

  return {
    map: configureTex(colC, 1, 1, true),
    bumpMap: configureTex(bmpC, 1, 1, false),
    roughnessMap: configureTex(rghC, 1, 1, false)
  };
}

// Old handmade plain tiles: double-lap courses about 10 cm deep, no two quite level, with
// lichen and moss gathering along the lower edges. One repeat is 2.2 by 2 metres.
function createPlainTileSet(seed = 1788) {
  const S = 1024, across = 13, courses = 20;
  const col = createCanvas(S, S), bump = createCanvas(S, S);
  const c = col.getContext('2d'), b = bump.getContext('2d');
  const rand = seededRand(seed);
  c.fillStyle = '#2c251e';
  b.fillStyle = '#202020';
  c.fillRect(0, 0, S, S);
  b.fillRect(0, 0, S, S);
  const tw = S / across, th = S / courses;
  // Upper courses lap over the ones below, so draw from the eave upwards
  for (let row = courses; row >= -1; row--) {
    const shift = (((row + courses) % 2) * .5) * tw;
    for (let i = 0; i < across; i++) {
      const pick = rand(), v = .86 + rand() * .28;
      const [r, g, bl] = pick < .13 ? [154, 122, 102] : pick < .5 ? [129, 111, 96] : pick < .8 ? [115, 104, 91] : [100, 92, 82];
      const slip = (rand() - .35) * 7, tilt = (rand() - .5) * .035;
      const spots = Array.from({ length: 26 }, () => [rand(), rand(), rand(), rand()]);
      for (const wrap of [-S, 0, S]) {
        const x = i * tw + shift + wrap, y = row * th;
        if (x > S + 10 || x + tw < -10) continue;
        for (const ctx of [c, b]) {
          ctx.save();
          ctx.translate(x + tw / 2, y + slip);
          ctx.rotate(tilt);
        }
        c.fillStyle = 'rgba(18,14,10,.75)';
        c.fillRect(-tw / 2, 0, tw, th + 6);
        c.fillStyle = `rgb(${r * v},${g * v},${bl * v})`;
        c.fillRect(-tw / 2 + 1.2, 0, tw - 2.4, th);
        for (const [sx, sy, size, kind] of spots) {
          const low = sy ** .55; // more towards the wet lower edge
          c.fillStyle = kind < .38 ? 'rgba(88,86,50,.34)' : kind < .7 ? 'rgba(188,180,150,.20)' : 'rgba(40,32,24,.24)';
          c.beginPath();
          c.ellipse((sx - .5) * (tw - 8), low * (th - 4), 2 + size * 7, 1.5 + size * 3.5, 0, 0, Math.PI * 2);
          c.fill();
        }
        // The face rises towards its lower edge, where it stands clear of the next course
        const lift = b.createLinearGradient(0, 0, 0, th);
        lift.addColorStop(0, '#5a5a5a');
        lift.addColorStop(1, '#e2e2e2');
        b.fillStyle = lift;
        b.fillRect(-tw / 2 + 1.5, 0, tw - 3, th);
        c.restore();
        b.restore();
      }
    }
  }
  return { map: configureTex(col, 1, 1, true), bumpMap: configureTex(bump, 1, 1, false) };
}

// Split flints set in lime mortar, for the barn gable on Duke Street. Colours by eye after
// Richard's modern photograph. One repeat covers 1.1 metres.
function createFlintSet(seed = 1893) {
  const S = 1024;
  const col = createCanvas(S, S), bump = createCanvas(S, S), rough = createCanvas(S, S);
  const c = col.getContext('2d'), b = bump.getContext('2d'), r = rough.getContext('2d');
  const rand = seededRand(seed);
  c.fillStyle = '#968c78';
  b.fillStyle = '#383838';
  r.fillStyle = '#f0f0f0';
  for (const ctx of [c, b, r]) ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 26000; i++) {
    c.fillStyle = rand() < .5 ? 'rgba(206,194,168,.28)' : 'rgba(70,62,50,.24)';
    c.fillRect(rand() * S, rand() * S, 1 + rand() * 3, 1 + rand() * 2);
  }
  const outline = (ctx, points, x, y, k) => {
    ctx.beginPath();
    for (const [px, py] of points) ctx.lineTo(x + px * k, y + py * k);
    ctx.closePath();
    ctx.fill();
  };
  // Larger flints first, then small ones wedged into the gaps. Both wrap at the edges.
  for (const [across, size, chance] of [[17, .60, 1], [25, .31, .62]]) {
    const step = S / across;
    for (let i = 0; i < across; i++) for (let j = 0; j < across; j++) {
      if (rand() > chance) continue;
      const cx = (i + (j % 2) / 2 + .5 + (rand() - .5) * .45) * step;
      const cy = (j + .5 + (rand() - .5) * .45) * step;
      const long = step * size * (.78 + rand() * .5), flat = .62 + rand() * .3, lean = (rand() - .5) * 1.5;
      const points = [];
      const sides = 8 + Math.floor(rand() * 4);
      for (let q = 0; q < sides; q++) {
        const a = q / sides * Math.PI * 2, rad = long * (.8 + rand() * .32);
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad * flat;
        points.push([px * Math.cos(lean) - py * Math.sin(lean), px * Math.sin(lean) + py * Math.cos(lean)]);
      }
      const v = rand() < .3 ? 70 + rand() * 40 : 134 + rand() * 76; // dark broken faces among pale ones
      const warm = rand() * 14;
      const chip = [(rand() - .5) * long * .35, (rand() - .5) * long * .25], glint = rand();
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const x = cx + ox, y = cy + oy;
        if (x < -90 || x > S + 90 || y < -90 || y > S + 90) continue;
        c.fillStyle = 'rgba(48,42,34,.55)';
        outline(c, points, x + 1.5, y + 3, 1.07);
        c.fillStyle = `rgb(${188 + warm},${182 + warm * .7},${166})`; // chalky rind
        outline(c, points, x, y, 1);
        c.fillStyle = `rgb(${v + warm},${v + 2 + warm * .5},${v + 3})`;
        outline(c, points, x + chip[0] * .3, y + chip[1] * .3, .82);
        c.fillStyle = glint < .5 ? 'rgba(232,232,226,.20)' : 'rgba(24,28,36,.24)';
        outline(c, points, x + chip[0], y + chip[1], .46);
        b.fillStyle = '#7c7c7c';
        outline(b, points, x, y, 1);
        b.fillStyle = '#b8b8b8';
        outline(b, points, x, y, .86);
        b.fillStyle = '#dedede';
        outline(b, points, x + chip[0] * .5, y + chip[1] * .5, .6);
        r.fillStyle = v < 105 ? '#8c8c8c' : '#c4c4c4';
        outline(r, points, x, y, .84);
      }
    }
  }
  return {
    map: configureTex(col, 1, 1, true),
    bumpMap: configureTex(bump, 1, 1, false),
    roughnessMap: configureTex(rough, 1, 1, false)
  };
}

// 1D. Early C18 Chequer Brick at Town Farm: Flemish bond with vitreous headers
// (Historic England list entry 1159566). Colours after the photograph "Town Farmhouse,
// Church Lane, Princes Risborough, October 2023" on Wikimedia Commons. One repeat is
// FLEMISH_BOND.units pairs of stretcher and header, laid out by layFlemishBond.
export const FLEMISH_BOND = { units: 6, width: 2.2, course: 1.9 / 26 };

// Fine relief shared by the Flemish bond bricks, which repeats without a seam: the grain of the
// sanded face, folds left as the clay was thrown into the mould, and pits where grit fell out.
const RELIEF_SIZE = 1024;
let brickRelief = null;
function getBrickRelief() {
  if (brickRelief) return brickRelief;
  const S = RELIEF_SIZE, rand = seededRand(1747);
  const layer = (cols, rows, amount, out) => {
    const grid = Float32Array.from({ length: cols * rows }, () => rand() - .5);
    const ease = t => t * t * (3 - 2 * t);
    const left = new Uint16Array(S), right = new Uint16Array(S), blend = new Float32Array(S);
    for (let x = 0; x < S; x++) {
      const gx = x * cols / S;
      left[x] = gx;
      right[x] = (left[x] + 1) % cols;
      blend[x] = ease(gx - left[x]);
    }
    for (let y = 0; y < S; y++) {
      const gy = y * rows / S, y0 = Math.floor(gy), ty = ease(gy - y0);
      const top = y0 * cols, below = (y0 + 1) % rows * cols;
      for (let x = 0; x < S; x++) {
        const x0 = left[x], x1 = right[x], tx = blend[x];
        const a = grid[top + x0], b = grid[below + x0];
        const upper = a + (grid[top + x1] - a) * tx, lower = b + (grid[below + x1] - b) * tx;
        out[y * S + x] += (upper + (lower - upper) * ty) * amount;
      }
    }
    return out;
  };
  const face = new Float32Array(S * S), grain = new Float32Array(S * S);
  layer(48, 64, 1.1, face);    // faces that are not quite flat
  layer(70, 210, 1.0, face);   // folds along the brick
  layer(256, 256, .8, face);
  layer(512, 512, 1, grain);
  for (let i = 0; i < grain.length; i++) grain[i] += (rand() - .5) * .7;
  const pits = layer(340, 340, 1, new Float32Array(S * S));
  for (let i = 0; i < face.length; i++) face[i] -= Math.max(0, pits[i] - .27) * 9;
  return brickRelief = { face, grain };
}

// Turn the drawn brick heights into a normal map with rough faces, chipped edges and mortar
// set back in the joints, and shade the colours to match.
function carveBrickwork(col, bump, S, H, seed) {
  const { face, grain } = getBrickRelief();
  const heights = bump.getImageData(0, 0, S, H).data;
  const colours = col.getImageData(0, 0, S, H), rgb = colours.data;
  // Soften the outlines, so the edges of the bricks are rounded.
  const soft = new Float32Array(S * H), across = new Float32Array(S * H);
  for (let i = 0; i < soft.length; i++) soft[i] = heights[i * 4];
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) {
      const row = y * S;
      let l = soft[row + S - 1], c = soft[row];
      for (let x = 0; x < S; x++) {
        const r = soft[row + (x + 1 === S ? 0 : x + 1)];
        across[row + x] = l + c + r;
        l = c;
        c = r;
      }
    }
    for (let y = 0; y < H; y++) {
      const row = y * S, up = (y + H - 1) % H * S, down = (y + 1) % H * S;
      for (let x = 0; x < S; x++) soft[row + x] = (across[up + x] + across[row + x] + across[down + x]) / 9;
    }
  }

  const height = new Float32Array(S * H); // millimetres
  const shiftX = seed * 37 % RELIEF_SIZE, shiftY = seed * 61 % RELIEF_SIZE;
  const wrap = RELIEF_SIZE - 1; // a power of two, so this mask keeps the lookups inside the relief
  for (let i = 0; i < height.length; i++) {
    const k = ((Math.floor(i / S) + shiftY) & wrap) * RELIEF_SIZE + ((i % S + shiftX) & wrap);
    const edge = Math.min(1, Math.max(0, ((soft[i] - 104) / 82 + face[k] * .16 - .30) / .55));
    const brick = edge * edge * (3 - 2 * edge);
    const relief = brick * (face[k] * 1.5 + grain[k] * .7 + (soft[i] - 205) / 40) + (1 - brick) * grain[k] * 2.4;
    height[i] = brick * 6 + relief;
    // Hollows hold soot and lie in shade, and the joints darken against the bricks.
    const shade = Math.max(.45, 1 + brick * (face[k] * .24 + grain[k] * .20) + (1 - brick) * grain[k] * .26
      - .75 * brick * (1 - brick));
    for (let c = 0; c < 3; c++) rgb[i * 4 + c] *= shade;
  }
  col.putImageData(colours, 0, 0);

  const canvas = createCanvas(S, H), ctx = canvas.getContext('2d');
  const image = ctx.createImageData(S, H), out = image.data;
  const slope = RELIEF_SIZE / (2 * FLEMISH_BOND.width * 1000); // per millimetre of height
  for (let y = 0; y < H; y++) {
    const row = y * S, up = (y + H - 1) % H * S, down = (y + 1) % H * S;
    for (let x = 0; x < S; x++) {
      const dx = (height[row + (x ? x - 1 : S - 1)] - height[row + (x + 1 === S ? 0 : x + 1)]) * slope;
      const dy = (height[down + x] - height[up + x]) * slope; // the picture runs down, v runs up
      const n = 127.5 / Math.sqrt(dx * dx + dy * dy + 1), i = (row + x) * 4;
      out[i] = 127.5 + dx * n;
      out[i + 1] = 127.5 + dy * n;
      out[i + 2] = 127.5 + n;
      out[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// The dark headers are glazed at Town Farm and plain overburnt bricks elsewhere.
function createFlemishBrickSet({
  seed = 1720, courses = 26, units = FLEMISH_BOND.units, glazedShare = .84, mortar = '#b8a27c',
  red = [182, 104, 70], dark = [112, 111, 110], darkShine = 132,
  headersOnly = false, // headers stacked in columns, for the rings of an arch
  brokenJoints = false // move every other course of headers half a brick, for a header bond wall
} = {}) {
  const S = RELIEF_SIZE * units / FLEMISH_BOND.units, H = Math.round(RELIEF_SIZE * courses / 26);
  const canvases = [createCanvas(S, H), createCanvas(S, H), createCanvas(S, H)];
  const [col, bump, rough] = canvases.map(c => c.getContext('2d', { willReadFrequently: true }));
  const rand = seededRand(seed);
  const vary = range => (rand() - .5) * range;
  const grey = v => `rgb(${Math.round(v)},${Math.round(v)},${Math.round(v)})`;

  // Lime mortar with a sandy grain, set back from the brick faces
  for (const [ctx, fill] of [[col, mortar], [bump, '#686868'], [rough, '#f0f0f0']]) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, S, H);
  }
  for (let i = 0; i < 16 * H; i++) {
    col.fillStyle = rand() > .5 ? 'rgba(226,214,190,.20)' : 'rgba(64,54,44,.20)';
    col.fillRect(rand() * S, rand() * H, 2, 2);
  }

  const unit = S / units, course = H / courses, joint = 5;

  function brick(x, y, width, header) {
    const glazed = header && rand() < glazedShare;
    const tone = vary(1);
    const rgb = glazed
      ? [dark[0] + tone * 44 + vary(10), dark[1] + tone * 42 + vary(6), dark[2] + tone * 40 + vary(12)]
      : [red[0] + tone * 46 + vary(14), red[1] + tone * 36 + vary(14), red[2] + tone * 28 + vary(12)];
    const face = `rgb(${rgb.map(Math.round).join()})`;
    const height = 205 + vary(44), shine = glazed ? darkShine + vary(50) : 224 + vary(34);
    // Handmade bricks: the corners wander by up to a couple of millimetres.
    const l = x + joint / 2, r = x + width - joint / 2, t = y + joint / 2, b = y + course - joint / 2;
    const corners = [[l, t], [r, t], [r, b], [l, b]].map(([a, c]) => [a + vary(3), c + vary(2.6)]);
    const flecks = Array.from({ length: header ? 90 : 180 }, () =>
      [l + rand() * (r - l), t + rand() * (b - t), 1 + rand() * 4, 1 + rand() * 2, rand()]);
    // Firing marks: soft dark and pale clouds that differ from brick to brick
    const clouds = Array.from({ length: header ? 3 : 5 }, () =>
      [l + rand() * (r - l), t + rand() * (b - t), 8 + rand() * 26, rand()]);

    // Draw again on the far side when a brick runs over the edge of the repeat.
    for (const shift of x < 0 ? [0, S] : x + width > S ? [0, -S] : [0]) {
      for (const [ctx, fill] of [[col, face], [bump, grey(height)], [rough, grey(shine)]]) {
        ctx.save();
        ctx.translate(shift, 0);
        ctx.beginPath();
        corners.forEach(([a, c], i) => i ? ctx.lineTo(a, c) : ctx.moveTo(a, c));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.clip();
        if (ctx === col) for (const [a, c, radius, v] of clouds) {
          const tint = v > .45 ? '42,30,26' : '205,160,128';
          const cloud = ctx.createRadialGradient(a, c, 0, a, c, radius);
          cloud.addColorStop(0, `rgba(${tint},${v > .45 ? .34 : .24})`);
          cloud.addColorStop(1, `rgba(${tint},0)`);
          ctx.fillStyle = cloud;
          ctx.fillRect(a - radius, c - radius, radius * 2, radius * 2);
        }
        if (ctx !== rough) for (const [a, c, w, h, v] of flecks) {
          ctx.fillStyle = v > .5 ? 'rgba(24,16,12,.20)' : glazed ? 'rgba(190,186,180,.18)' : 'rgba(228,184,148,.18)';
          ctx.fillRect(a, c, w, h);
        }
        if (ctx !== rough) {
          // Worn arrises
          ctx.lineWidth = 2;
          ctx.strokeStyle = 'rgba(40,30,24,.28)';
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  for (let row = 0; row < courses; row++) {
    if (headersOnly) {
      const shift = brokenJoints && row % 2 ? .5 : 0;
      for (let i = 0; i < units * 3; i++) brick((i - shift) * unit / 3, row * course, unit / 3, true);
      continue;
    }
    // Each header sits over the middle of the stretcher below.
    const start = row % 2 ? -unit / 2 : 0;
    for (let i = 0; i < units; i++) {
      brick(start + i * unit, row * course, unit * 2 / 3, false);
      brick(start + (i + 2 / 3) * unit, row * course, unit / 3, true);
    }
  }

  const normals = carveBrickwork(col, bump, S, H, seed);
  return {
    courses,
    columns: units * 3, // headers across the picture, when it is all headers
    height: courses * FLEMISH_BOND.course,
    map: configureTex(canvases[0], 1, 1, true),
    normalMap: configureTex(normals, 1, 1, false),
    roughnessMap: configureTex(canvases[2], 1, 1, false)
  };
}

// Build and export the complete shared material library
export function createMaterialLibrary() {
  const brickRed = createBrickSet({ seed: 42, baseR: 146, baseG: 72, baseB: 50, sootAmount: 0.14 });
  const brickBrewery = createBrickSet({ seed: 77, baseR: 132, baseG: 66, baseB: 48, mortar: '#bdb29d', sootAmount: 0.22 });
  const brickChimney = createBrickSet({ seed: 91, baseR: 112, baseG: 56, baseB: 42, mortar: '#9e927f', sootAmount: 0.34 });
  const brickWarm = createBrickSet({ seed: 118, baseR: 158, baseG: 86, baseB: 60, mortar: '#cbc0ac', sootAmount: 0.10 });
  const brickSilverGrey = createVitrifiedBrickSet(439);
  const brickFlemish = createFlemishBrickSet();
  const brickFlemishRed = createFlemishBrickSet({ seed: 1721, courses: 4, glazedShare: 0 });
  // The Market House, after the photograph "Princes Risborough Market House, October 2023"
  // on Wikimedia Commons: orange-red brick, about a quarter of the headers burnt brown, pale mortar.
  const marketBrick = { glazedShare: .28, mortar: '#cdb797', red: [170, 97, 62], dark: [118, 88, 66], darkShine: 218 };
  const brickFlemishMarket = createFlemishBrickSet({ seed: 1824, ...marketBrick });
  const brickArchRing = createFlemishBrickSet({ seed: 1867, ...marketBrick, units: 3, headersOnly: true });
  // Front of the Whiteleaf Cross: "vitreous header brick" of about 1760-70 (Historic England
  // list entry 1310903), coloured by eye after Richard's photograph of an upstairs window.
  const brickVitreousHeader = createFlemishBrickSet({
    seed: 1765, headersOnly: true, brokenJoints: true, glazedShare: .64,
    mortar: '#b3a48c', red: [146, 90, 66], dark: [121, 121, 125], darkShine: 120
  });
  // Dr. Watson's house: "vitreous header brick" of the late C18 (Historic England list entry
  // 1332030), coloured by eye after a photograph of 2016 on britishlistedbuildings.co.uk.
  const brickSurgeonHeader = createFlemishBrickSet({
    seed: 1790, headersOnly: true, brokenJoints: true, glazedShare: .76,
    mortar: '#bfb296', red: [146, 98, 74], dark: [158, 153, 136], darkShine: 165
  });
  const flint = createFlintSet();
  const plainTile = createPlainTileSet();
  const clayTile = createRoofTileSet({ isSlate: false, seed: 101 });
  const breweryClayTile = createBreweryClayTileSet(1914);
  const slateTile = createRoofTileSet({ isSlate: true, seed: 109 });
  const cobble = createCobbleSet(202);
  const marketGround = createMarketGroundSet(303);
  const flagstone = createFlagstoneSet(404);
  const halfTimber = createHalfTimberSet(505);
  const herringboneBrick = createHerringboneBrickSet(509);
  const woodDark = createWoodSet({ seed: 606, baseR: 72, baseG: 50, baseB: 35 });
  const woodOak = createWoodSet({ seed: 622, baseR: 112, baseG: 78, baseB: 48, planks: 12 });
  const stone = createStoneSet(707);
  const tread = createStoneSet(741,true);

  const diamondGlassMap = createDiamondLatticeWindowTex(false);
  const diamondGlassEmissive = createDiamondLatticeWindowTex(true);
  const sashGlassMap = createSashWindowTex(false);
  const sashGlassEmissive = createSashWindowTex(true);

  const brickMatCache = new Map();
  const makeScaledBrick = (set, rx, ry, roughness = 0.88) => {
    const qx = Math.max(0.25, Math.round(rx * 4) / 4);
    const qy = Math.max(0.25, Math.round(ry * 4) / 4);
    const key = `${set.map.uuid}_${qx}_${qy}_${roughness}`;
    if (brickMatCache.has(key)) return brickMatCache.get(key);
    const map = set.map.clone();
    map.repeat.set(qx, qy);
    map.needsUpdate = true;
    const relief = (set.normalMap || set.bumpMap).clone();
    relief.repeat.set(qx, qy);
    relief.needsUpdate = true;
    const matOpts = {
      map,
      ...(set.normalMap ? { normalMap: relief } : { bumpMap: relief, bumpScale: 0.035 }),
      roughness,
      metalness: 0.02
    };
    if (set.roughnessMap) {
      const rough = set.roughnessMap.clone();
      rough.repeat.set(qx, qy);
      rough.needsUpdate = true;
      matOpts.roughnessMap = rough;
    }
    const mat = new THREE.MeshStandardMaterial(matOpts);
    brickMatCache.set(key, mat);
    return mat;
  };

  const tiledMatCache = new Map();
  const makeTiledMat = (set, rx, ry, roughness = 0.84, bumpScale = 0.04) => {
    const qx = Math.max(0.25, Math.round(rx * 4) / 4);
    const qy = Math.max(0.25, Math.round(ry * 4) / 4);
    const key = `${set.map.uuid}_${qx}_${qy}_${roughness}_${bumpScale}`;
    if (tiledMatCache.has(key)) return tiledMatCache.get(key);
    const map = set.map.clone();
    map.repeat.set(qx, qy);
    map.needsUpdate = true;
    const bump = set.bumpMap.clone();
    bump.repeat.set(qx, qy);
    bump.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      map,
      bumpMap: bump,
      bumpScale,
      roughness,
      metalness: 0.03
    });
    tiledMatCache.set(key, mat);
    return mat;
  };

  // Semi-transparent reflective Edwardian window glass (lets warm dim interiors & parallax show softly through!)
  const windowGlassSash = new THREE.MeshStandardMaterial({
    map: sashGlassMap,
    color: new THREE.Color('#c6e0f0'),
    emissive: new THREE.Color('#ffaa44'),
    emissiveMap: sashGlassEmissive,
    emissiveIntensity: 0.10,
    transparent: true,
    opacity: 0.48,
    roughness: 0.08,
    metalness: 0.28,
    depthWrite: false
  });

  const windowGlassPlain = windowGlassSash.clone();
  windowGlassPlain.map = createSashWindowTex(false, false);
  windowGlassPlain.emissiveMap = createSashWindowTex(true, false);

  const windowGlassDiamond = new THREE.MeshStandardMaterial({
    map: diamondGlassMap,
    color: new THREE.Color('#c2d8e8'),
    emissive: new THREE.Color('#ff9d3b'),
    emissiveMap: diamondGlassEmissive,
    emissiveIntensity: 0.12,
    transparent: true,
    opacity: 0.52,
    roughness: 0.10,
    metalness: 0.26,
    depthWrite: false
  });

  // Soft warm dimly-lit Edwardian room interior seen behind semi-transparent window glass
  const windowInteriorBacking = new THREE.MeshStandardMaterial({
    color: '#3f3429',
    emissive: new THREE.Color('#d89a52'),
    emissiveIntensity: 0.14,
    roughness: 0.90,
    metalness: 0.02
  });

  // Subtle, shaded Edwardian Curtained Bedroom/Parlor Interior Variants (each house gets a distinct muted period fabric & drape style!)
  const createCurtainRoomBackingTex = ({
    fabricLight = '#7c7466',
    fabricMid = '#625a4e',
    fabricDark = '#474037',
    tieCol = '#3b3024',
    style = 'tiedBack', // 'tiedBack' | 'straight' | 'valance' | 'halfSheer'
    sheerAlpha = 0.10
  }) => {
    const W = 256, H = 384;
    const c = createCanvas(W, H);
    const ctx = c.getContext('2d');

    // Deep, softly shaded interior room shadow behind the glass
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1e1915');
    bg.addColorStop(0.55, '#29221c');
    bg.addColorStop(1, '#1c1713');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle dark timber curtain rail at top
    ctx.fillStyle = '#362a20';
    ctx.fillRect(0, 0, W, 12);

    const drawSideDrape = (side) => {
      ctx.save();
      if (side === 1) {
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
      }
      const wTop = style === 'straight' ? 88 : (style === 'halfSheer' ? 76 : 98);
      const grad = ctx.createLinearGradient(0, 0, wTop, 0);
      grad.addColorStop(0, fabricDark);
      grad.addColorStop(0.38, fabricLight);
      grad.addColorStop(0.75, fabricMid);
      grad.addColorStop(1, fabricDark);
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(wTop, 12);
      if (style === 'straight') {
        ctx.quadraticCurveTo(wTop - 6, H * 0.5, wTop - 10, H);
      } else {
        const waistX = style === 'halfSheer' ? 42 : 48;
        ctx.bezierCurveTo(wTop - 8, H * 0.26, wTop - 22, H * 0.46, waistX, H * 0.62);
        ctx.quadraticCurveTo(waistX + 24, H * 0.80, waistX + 28, H);
      }
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      // Soft, low-contrast vertical fabric pleats
      ctx.strokeStyle = 'rgba(20, 16, 12, 0.28)';
      ctx.lineWidth = 3;
      const folds = style === 'straight' ? [16, 36, 56, 74] : [16, 34, 54, 74];
      for (const fx of folds) {
        ctx.beginPath();
        ctx.moveTo(fx, 14);
        if (style === 'straight') {
          ctx.lineTo(fx - 4, H);
        } else {
          const wx = Math.max(8, fx * 0.50);
          const bx = Math.min(72, fx * 0.78);
          ctx.quadraticCurveTo(wx + 6, H * 0.48, wx, H * 0.62);
          ctx.quadraticCurveTo(bx, H * 0.80, bx, H);
        }
        ctx.stroke();
      }

      if (style !== 'straight') {
        ctx.strokeStyle = tieCol;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.60);
        ctx.quadraticCurveTo(24, H * 0.64, 50, H * 0.61);
        ctx.stroke();
      }
      ctx.restore();
    };

    drawSideDrape(-1);
    drawSideDrape(1);

    // Optional soft top pelmet valance for 'valance' style houses
    if (style === 'valance') {
      ctx.fillStyle = fabricMid;
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(W, 10);
      ctx.lineTo(W, 48);
      ctx.quadraticCurveTo(W * 0.75, 62, W * 0.5, 44);
      ctx.quadraticCurveTo(W * 0.25, 62, 0, 48);
      ctx.closePath();
      ctx.fill();
    }

    // Very subtle muted sheer net veil across the lower pane (softly shaded, never bright!)
    if (sheerAlpha > 0) {
      const sheer = ctx.createLinearGradient(0, H * 0.52, 0, H);
      sheer.addColorStop(0, 'rgba(180, 174, 160, 0.0)');
      sheer.addColorStop(0.3, `rgba(180, 174, 160, ${sheerAlpha * 0.65})`);
      sheer.addColorStop(1, `rgba(180, 174, 160, ${sheerAlpha})`);
      ctx.fillStyle = sheer;
      ctx.fillRect(0, H * 0.52, W, H * 0.48);
    }

    // Soft interior room vignette so curtains feel recessed naturally behind glass
    const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.18, W / 2, H / 2, H * 0.65);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0.08)');
    vig.addColorStop(1, 'rgba(10, 8, 6, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };

  const curtainPalette = [
    { fabricLight: '#857d6e', fabricMid: '#6b6356', fabricDark: '#4f483e', tieCol: '#42372c', style: 'tiedBack', sheerAlpha: 0.11 }, // muted antique ivory
    { fabricLight: '#687360', fabricMid: '#515c4a', fabricDark: '#3b4436', tieCol: '#32382c', style: 'valance',  sheerAlpha: 0.09 }, // muted sage olive
    { fabricLight: '#785050', fabricMid: '#5e3c3c', fabricDark: '#442a2a', tieCol: '#382220', style: 'tiedBack', sheerAlpha: 0.08 }, // faded Victorian claret
    { fabricLight: '#5f6f7d', fabricMid: '#4a5864', fabricDark: '#36414a', tieCol: '#2c343c', style: 'straight', sheerAlpha: 0.10 }, // dusty slate blue
    { fabricLight: '#807462', fabricMid: '#685d4e', fabricDark: '#4d4438', tieCol: '#3d3428', style: 'halfSheer',sheerAlpha: 0.13 }, // warm oatmeal linen
    { fabricLight: '#7a6368', fabricMid: '#614d52', fabricDark: '#48383c', tieCol: '#3b2c30', style: 'valance',  sheerAlpha: 0.10 }, // faded rose-mauve
    { fabricLight: '#536458', fabricMid: '#404e44', fabricDark: '#2e3932', tieCol: '#242d27', style: 'straight', sheerAlpha: 0.07 }, // muted pine wool
    { fabricLight: '#827154', fabricMid: '#695a41', fabricDark: '#4e422e', tieCol: '#3d3322', style: 'tiedBack', sheerAlpha: 0.09 }, // antique muted ochre
    { fabricLight: '#767a7e', fabricMid: '#5d6166', fabricDark: '#45484c', tieCol: '#35383c', style: 'halfSheer',sheerAlpha: 0.12 }, // soft pearl grey
    { fabricLight: '#765b4c', fabricMid: '#5e463a', fabricDark: '#45332a', tieCol: '#36261f', style: 'tiedBack', sheerAlpha: 0.08 }  // muted russet tapestry
  ];

  const windowCurtainVariants = curtainPalette.map((cfg) => new THREE.MeshStandardMaterial({
    map: createCurtainRoomBackingTex(cfg),
    emissive: new THREE.Color('#c8924e'),
    emissiveIntensity: 0.04,
    roughness: 0.94,
    metalness: 0.01
  }));
  const windowCurtainBacking = windowCurtainVariants[0];

  // Procedural furrowed bark & 3-tone semi-transparent botanical leaf sprig materials
  const treeBarkSet = createTreeBarkSet(612);
  const treeBark = new THREE.MeshStandardMaterial({
    map: treeBarkSet.map,
    bumpMap: treeBarkSet.bumpMap,
    bumpScale: 0.045,
    roughness: 0.92,
    metalness: 0.01
  });

  const makeFoliageMat = ({ seed, baseR, baseG, baseB, leafAlpha, emissive, emissiveIntensity }) =>
    new THREE.MeshStandardMaterial({
      map: createLeafSprigTex({ seed, baseR, baseG, baseB, leafCount: 96, leafAlpha }),
      transparent: true,
      opacity: 0.92,
      alphaTest: 0.22,
      side: THREE.DoubleSide,
      depthWrite: true,
      roughness: 0.72,
      metalness: 0.0,
      emissive: new THREE.Color(emissive),
      emissiveIntensity
    });

  const foliageDark = makeFoliageMat({
    seed: 911, baseR: 48, baseG: 78, baseB: 36, leafAlpha: 0.84,
    emissive: '#16260f', emissiveIntensity: 0.18
  });
  const foliageMid = makeFoliageMat({
    seed: 922, baseR: 68, baseG: 104, baseB: 46, leafAlpha: 0.78,
    emissive: '#223615', emissiveIntensity: 0.22
  });
  const foliageLight = makeFoliageMat({
    seed: 933, baseR: 96, baseG: 132, baseB: 58, leafAlpha: 0.72,
    emissive: '#354b1c', emissiveIntensity: 0.26
  });

  // Clipped English Privet Hedge materials (textured leaf core + 3-tone feathery semi-transparent leaf sprigs)
  const hedgeCoreSet = createHedgeCoreSet(941);
  const hedgeCore = new THREE.MeshStandardMaterial({
    map: hedgeCoreSet.map,
    bumpMap: hedgeCoreSet.bumpMap,
    bumpScale: 0.06,
    roughness: 0.84,
    metalness: 0.0
  });
  const makePrivetMat = (seed, baseR, baseG, baseB, emissive) =>
    new THREE.MeshStandardMaterial({
      map: createPrivetSprigTex({ seed, baseR, baseG, baseB }),
      transparent: true,
      opacity: 0.92,
      alphaTest: 0.24,
      side: THREE.DoubleSide,
      depthWrite: true,
      roughness: 0.74,
      metalness: 0.0,
      emissive: new THREE.Color(emissive),
      emissiveIntensity: 0.16
    });
  const hedgeLeafDark = makePrivetMat(942, 42, 74, 34, '#13220d');
  const hedgeLeafMid = makePrivetMat(943, 60, 102, 44, '#1d3214');
  const hedgeLeafLight = makePrivetMat(944, 82, 126, 54, '#2a4219');

  // Climbing Wisteria foliage & pendulous lavender-lilac blossom raceme materials
  const wisteriaLeaf = new THREE.MeshStandardMaterial({
    map: createWisteriaLeafTex(955),
    transparent: true,
    opacity: 0.92,
    alphaTest: 0.22,
    side: THREE.DoubleSide,
    depthWrite: true,
    roughness: 0.68,
    metalness: 0.0,
    emissive: new THREE.Color('#2a3f18'),
    emissiveIntensity: 0.22
  });
  const wisteriaBlossom = new THREE.MeshStandardMaterial({
    map: createWisteriaBlossomTex(966),
    transparent: true,
    opacity: 0.94,
    alphaTest: 0.20,
    side: THREE.DoubleSide,
    depthWrite: true,
    roughness: 0.62,
    metalness: 0.0,
    emissive: new THREE.Color('#4a3868'),
    emissiveIntensity: 0.24
  });

  // Procedural English Cottage Garden Lawn, Rich Loam Soil & Golden Pea-Gravel Path textures
  const createGardenLawnSet = (seed = 971) => {
    const S = 512;
    const c = createCanvas(S, S);
    const b = createCanvas(S, S);
    const ctx = c.getContext('2d');
    const bCtx = b.getContext('2d');
    const rand = seededRand(seed);

    // Soft mowed English lawn stripe variation
    ctx.fillStyle = '#3f642c';
    ctx.fillRect(0, 0, S, S);
    for (let sx = 0; sx < S; sx += 128) {
      ctx.fillStyle = (sx / 128) % 2 === 0 ? 'rgba(110, 152, 68, 0.14)' : 'rgba(34, 58, 22, 0.10)';
      ctx.fillRect(sx, 0, 128, S);
    }
    bCtx.fillStyle = '#787878';
    bCtx.fillRect(0, 0, S, S);

    // Dense fine individual grass blades
    for (let i = 0; i < 6500; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const len = 4 + rand() * 9;
      const ang = (rand() - 0.5) * 1.1;
      const gShift = Math.round((rand() - 0.5) * 34);
      ctx.strokeStyle = `rgba(${58 + gShift}, ${98 + gShift}, ${40 + Math.round(gShift * 0.45)}, 0.72)`;
      ctx.lineWidth = 1.0 + rand() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
      ctx.stroke();

      const bv = Math.max(30, Math.min(230, 128 + gShift * 2));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, 2, 3);
    }
    // Tiny English lawn clover & occasional wild white daisy specks
    for (let i = 0; i < 45; i++) {
      const dx = rand() * S;
      const dy = rand() * S;
      ctx.fillStyle = rand() > 0.35 ? 'rgba(244, 240, 222, 0.75)' : 'rgba(232, 206, 98, 0.72)';
      ctx.beginPath();
      ctx.arc(dx, dy, 1.5 + rand() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    return { map: configureTex(c, 3, 3, true), bumpMap: configureTex(b, 3, 3, false) };
  };

  const createGardenSoilSet = (seed = 972) => {
    const S = 256;
    const c = createCanvas(S, S);
    const b = createCanvas(S, S);
    const ctx = c.getContext('2d');
    const bCtx = b.getContext('2d');
    const rand = seededRand(seed);
    ctx.fillStyle = '#33251a';
    ctx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(0, 0, S, S);
    for (let i = 0; i < 2400; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const r = 1 + rand() * 3.2;
      const d = Math.round((rand() - 0.5) * 28);
      ctx.fillStyle = `rgb(${52 + d}, ${38 + Math.round(d * 0.8)}, ${26 + Math.round(d * 0.6)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      const bv = Math.max(20, Math.min(235, 120 + d * 3));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, r * 1.4, r * 1.4);
    }
    return { map: configureTex(c, 3, 2, true), bumpMap: configureTex(b, 3, 2, false) };
  };

  const createGardenGravelSet = (seed = 973) => {
    const S = 256;
    const c = createCanvas(S, S);
    const b = createCanvas(S, S);
    const ctx = c.getContext('2d');
    const bCtx = b.getContext('2d');
    const rand = seededRand(seed);
    ctx.fillStyle = '#b9a684';
    ctx.fillRect(0, 0, S, S);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) {
      const x = rand() * S;
      const y = rand() * S;
      const r = 1.0 + rand() * 2.5;
      const d = Math.round((rand() - 0.5) * 44);
      ctx.fillStyle = `rgb(${182 + d}, ${164 + d}, ${130 + Math.round(d * 0.85)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      const bv = Math.max(25, Math.min(235, 128 + d * 2));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, r * 1.2, r * 1.2);
    }
    return { map: configureTex(c, 4, 2, true), bumpMap: configureTex(b, 4, 2, false) };
  };

  const gardenLawnSet = createGardenLawnSet(971);
  const gardenLawn = new THREE.MeshStandardMaterial({
    map: gardenLawnSet.map,
    bumpMap: gardenLawnSet.bumpMap,
    bumpScale: 0.035,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5
  });
  const gardenSoilSet = createGardenSoilSet(972);
  const gardenSoil = new THREE.MeshStandardMaterial({
    map: gardenSoilSet.map,
    bumpMap: gardenSoilSet.bumpMap,
    bumpScale: 0.055,
    roughness: 0.96,
    metalness: 0.0
  });
  const gardenGravelSet = createGardenGravelSet(973);
  const gardenGravel = new THREE.MeshStandardMaterial({
    map: gardenGravelSet.map,
    bumpMap: gardenGravelSet.bumpMap,
    bumpScale: 0.04,
    roughness: 0.90,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6
  });

  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff2cc',
    emissive: new THREE.Color('#ffbb55'),
    emissiveIntensity: 1.4,
    roughness: 0.2
  });

  return {
    sets: { brickRed, brickBrewery, brickChimney, brickWarm, brickSilverGrey, brickFlemish, brickFlemishRed, brickFlemishMarket, brickArchRing, brickVitreousHeader, brickSurgeonHeader, flint, plainTile, clayTile, breweryClayTile, slateTile, cobble, marketGround, flagstone, halfTimber, herringboneBrick, woodDark, woodOak, stone },
    makeScaledBrick,
    makeTiledMat,
    createSignTexture,

    // Share the procedural maps when scans are unavailable. Each finish keeps
    // its own scale and response to rain, independent of the yard and walls.
    pavementRibbon: new THREE.MeshStandardMaterial({
      name: 'Pavement setts',
      userData: { finish: 'footpath' },
      map: cobble.map,
      bumpMap: cobble.bumpMap,
      bumpScale: 0.03,
      roughnessMap: cobble.roughnessMap,
      roughness: 0.88
    }),
    pavementKerb: new THREE.MeshStandardMaterial({
      name: 'Granite kerb',
      userData: { finish: 'kerb' },
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.012,
      roughness: 0.86
    }),
    roadGutter: new THREE.MeshStandardMaterial({
      name: 'Roadside gutter setts',
      userData: { finish: 'gutter' },
      map: cobble.map,
      bumpMap: cobble.bumpMap,
      bumpScale: 0.036,
      roughnessMap: cobble.roughnessMap,
      roughness: 0.84,
      color: new THREE.Color('#b6b2a8'),
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5
    }),

    // Shared standard materials
    brickRed: makeScaledBrick(brickRed, 2, 2),
    brickBrewery: makeScaledBrick(brickBrewery, 2, 2),
    brickChimney: makeScaledBrick(brickChimney, 1.5, 6),
    brickWarm: makeScaledBrick(brickWarm, 2, 2),
    brickSilverGrey: makeScaledBrick(brickSilverGrey, 2, 2, 0.84),
    flintwork: new THREE.MeshStandardMaterial({ ...flint, color: '#fff3e4', bumpScale: .03, roughness: 1 }),
    halfTimber: makeTiledMat(halfTimber, 1.5, 1.5, 0.88, 0.04),
    herringboneBrick: makeTiledMat(herringboneBrick, 2.2, 2.2, 0.88, 0.055),

    clayRoof: makeTiledMat(clayTile, 3, 2, 0.84, 0.011),
    slateRoof: makeTiledMat(slateTile, 3, 2, 0.74, 0.008),
    cobble: makeTiledMat(cobble, 0.34, 0.34, 0.84, 0.055),
    marketGround: makeTiledMat(marketGround, 8, 8, 0.9, 0.03),
    flagstone: makeTiledMat(flagstone, 2.2, 2.2, 0.86, 0.04),

    wornStone: new THREE.MeshStandardMaterial({
      color: '#c6c2b7', map: tread.map, bumpMap: tread.bumpMap,
      bumpScale: .075, roughness: .72
    }),
    stone: new THREE.MeshStandardMaterial({
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.03,
      roughness: 0.84,
      metalness: 0.04
    }),
    buffTerracotta: new THREE.MeshStandardMaterial({
      color: '#d4a678',
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.028,
      roughness: 0.86,
      metalness: 0.02
    }),
    limestoneLion: new THREE.MeshStandardMaterial({
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.025,
      color: '#dfd5c0',
      roughness: 0.78,
      metalness: 0.04
    }),
    terracottaLion: new THREE.MeshStandardMaterial({
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.022,
      color: '#b04e34',
      roughness: 0.74,
      metalness: 0.04
    }),
    creamRender: new THREE.MeshStandardMaterial({
      userData: { finish: 'creamRender' },
      map: stone.map,
      color: '#e5dcc8',
      roughness: 0.9,
      metalness: 0.01
    }),
    whitePaint: new THREE.MeshStandardMaterial({
      color: '#ece7da',
      roughness: 0.72,
      metalness: 0.02
    }),
    woodDark: new THREE.MeshStandardMaterial({
      map: woodDark.map,
      bumpMap: woodDark.bumpMap,
      bumpScale: 0.03,
      roughness: 0.82,
      metalness: 0.03
    }),
    woodOak: new THREE.MeshStandardMaterial({
      map: woodOak.map,
      bumpMap: woodOak.bumpMap,
      bumpScale: 0.03,
      roughness: 0.78,
      metalness: 0.04
    }),
    woodGreen: new THREE.MeshStandardMaterial({
      map: woodDark.map,
      bumpMap: woodDark.bumpMap,
      bumpScale: 0.032,
      color: '#426b4e',
      roughness: 0.72,
      metalness: 0.04
    }),
    ironDark: new THREE.MeshStandardMaterial({
      color: '#232629',
      roughness: 0.45,
      metalness: 0.78
    }),
    copperAged: new THREE.MeshStandardMaterial({
      color: '#7a4a35',
      roughness: 0.42,
      metalness: 0.65
    }),
    bronzeBell: new THREE.MeshStandardMaterial({
      color: '#8c7244',
      roughness: 0.35,
      metalness: 0.82
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: '#b45a3c',
      roughness: 0.82,
      metalness: 0.02
    }),
    ivyDark: new THREE.MeshStandardMaterial({
      color: '#294225',
      roughness: 0.86,
      metalness: 0.0
    }),
    ivyMid: new THREE.MeshStandardMaterial({
      color: '#3a5b2e',
      roughness: 0.84,
      metalness: 0.0
    }),
    ivyLight: new THREE.MeshStandardMaterial({
      color: '#4f7339',
      roughness: 0.82,
      metalness: 0.0
    }),
    treeBark,
    foliageDark,
    foliageMid,
    foliageLight,
    hedgeCore,
    hedgeLeafDark,
    hedgeLeafMid,
    hedgeLeafLight,
    wisteriaLeaf,
    wisteriaBlossom,
    gardenLawn,
    gardenSoil,
    gardenGravel,
    awningStripe: new THREE.MeshStandardMaterial({
      color: '#8a372a',
      roughness: 0.88
    }),

    windowGlassSash,
    windowGlassPlain,
    windowGlassDiamond,
    windowInteriorBacking,
    windowCurtainBacking,
    windowCurtainVariants,
    lampGlowMat,

    clockFace: new THREE.MeshStandardMaterial({
      map: createClockFaceTex(),
      roughness: 0.35,
      metalness: 0.15
    }),
    noticePoster: new THREE.MeshStandardMaterial({
      map: createNoticePosterTex(808),
      roughness: 0.9
    }),
    marketHallPoster: new THREE.MeshStandardMaterial({
      map: createMarketHallAuctionPosterTex(1905),
      roughness: 0.92
    }),
    signArchPlaque: new THREE.MeshStandardMaterial({
      map: createSignTexture(['LION BREWERY', 'EST. 1840'], {
        w: 512, h: 512, bg: '#e9e1cf', border: '#6e5e4b',
        textColor: '#36271d', fontMain: 'bold 54px Georgia, serif', fontSub: '600 32px Georgia, serif'
      }),
      roughness: 0.82
    }),
    signArchFrieze: new THREE.MeshStandardMaterial({
      map: createArchFriezeSignTex(),
      roughness: 0.88,
      metalness: 0.04
    }),
    archOculusFace: new THREE.MeshStandardMaterial({
      map: createArchOculusFaceTex(),
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.86,
      metalness: 0.02
    }),
    osFlushBracket: (() => {
      const fb = createOSFlushBracketSet();
      return new THREE.MeshStandardMaterial({
        map: fb.map,
        bumpMap: fb.bumpMap,
        bumpScale: 0.018,
        roughness: 0.62,
        metalness: 0.46
      });
    })(),
    signBreweryGable: new THREE.MeshStandardMaterial({
      map: createBreweryGableSignTex(),
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.88,
      metalness: 0.02
    }),
    signBankFascia: new THREE.MeshStandardMaterial({
      map: createSignTexture(['The Capital & Counties Bank, Ltd.'], {
        w: 1024, h: 140, bg: '#e6dfd0', border: '#6c6252',
        textColor: '#24201b', fontMain: 'bold 44px Georgia, serif', weathered: true
      }),
      roughness: 0.72,
      metalness: 0.04
    }),
    signHarnessMaker: new THREE.MeshStandardMaterial({
      map: createHarnessMakerSignTex(),
      roughness: 0.84,
      metalness: 0.02
    }),
    signPostOfficeFascia: new THREE.MeshStandardMaterial({
      map: createSignTexture(['PRINCES RISBOROUGH'], {
        w: 768, h: 128, bg: '#27221d', border: '#a49272',
        textColor: '#efe7d2', fontMain: 'bold 48px Georgia, serif', weathered: true
      }),
      roughness: 0.78,
      metalness: 0.04
    }),
    signPostOfficeCrest: new THREE.MeshStandardMaterial({
      map: createPostOfficeCrestTex(),
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.78,
      metalness: 0.04
    }),
    signPostOfficeWindow: new THREE.MeshStandardMaterial({
      map: createPostOfficeWindowTex(),
      transparent: true,
      roughness: 0.35,
      metalness: 0.1
    }),
    signPostOfficeNotice: new THREE.MeshStandardMaterial({
      map: createPostOfficeNoticeTex(),
      roughness: 0.36,
      metalness: 0.08
    }),
    signChurchStreet: new THREE.MeshStandardMaterial({
      map: createSignTexture(['CHURCH STREET'], {
        w: 512, h: 112, bg: '#f2eee4', border: '#2e2b27',
        textColor: '#1f1d1a', fontMain: 'bold 46px Georgia, serif', weathered: true
      }),
      roughness: 0.78,
      metalness: 0.04
    }),
    // Traditional weathered dark cast-iron "CHURCH STREET" nameplate (Town Farm ground-floor wall!)
    signChurchStreetIron: new THREE.MeshStandardMaterial({
      map: (() => {
        const W = 512, H = 88;
        const c = createCanvas(W, H);
        const ctx = c.getContext('2d');
        const rand = seededRand(19055);
        // Dark weathered charcoal-iron plate
        ctx.fillStyle = '#2c2f33';
        ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < 650; i++) {
          ctx.fillStyle = rand() > 0.5 ? 'rgba(200,205,212,0.08)' : 'rgba(12,14,16,0.16)';
          ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 5, 1 + rand() * 3);
        }
        // Chamfered/beveled raised silver-white cast-iron perimeter border
        const ch = 12;
        ctx.strokeStyle = '#c8cdd2';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(6 + ch, 6);
        ctx.lineTo(W - 6 - ch, 6);
        ctx.lineTo(W - 6, 6 + ch);
        ctx.lineTo(W - 6, H - 6 - ch);
        ctx.lineTo(W - 6 - ch, H - 6);
        ctx.lineTo(6 + ch, H - 6);
        ctx.lineTo(6, H - 6 - ch);
        ctx.lineTo(6, 6 + ch);
        ctx.closePath();
        ctx.stroke();
        // Raised metallic-white serif capitals "CHURCH STREET"
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 44px Georgia, "Times New Roman", serif';
        ctx.fillStyle = 'rgba(10,12,14,0.72)';
        ctx.fillText('CHURCH STREET', W / 2 + 2, H / 2 + 3);
        ctx.fillStyle = '#cfd4da';
        ctx.fillText('CHURCH STREET', W / 2, H / 2 + 1);
        return configureTex(c, 1, 1, true);
      })(),
      roughness: 0.55,
      metalness: 0.42
    }),
    signTownFarm: new THREE.MeshStandardMaterial({
      map: createSignTexture(['TOWN FARM'], {
        w: 256, h: 128, bg: '#1e1f21', border: '#c4b898',
        textColor: '#e8e2d2', fontMain: 'bold 34px Georgia, serif', weathered: true
      }),
      roughness: 0.45,
      metalness: 0.25
    }),
    // Painted white lettering & crisp white border directly on the dark timber left gatepost of Town Farm!
    // Hand-painted "TIMOTHY EAST LTD — COAL, COKE, SALT, FERTILIZERS, SEED & GARDEN SUNDRIES / The Garden Shop"
    // directly on white-painted brickwork of the Church End gable-end cottage (exact archival photo!)
    signTimothyEastGable: (() => {
      const W = 1024, H = 840;
      const c = createCanvas(W, H);
      const ctx = c.getContext('2d');
      const bc = createCanvas(W, H);
      const bctx = bc.getContext('2d');
      const rand = seededRand(19067);

      // Authentic white-painted Flemish/stretcher brickwork base (~54 courses across 4.15m height, ~22.5 stretchers across 5.10m width)
      ctx.fillStyle = '#f2f0ea';
      ctx.fillRect(0, 0, W, H);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(0, 0, W, H);

      const courseH = 15.5;
      const brickW = 45.5;
      for (let row = 0; row < Math.ceil(H / courseH); row++) {
        const y = row * courseH;
        // Subtle recessed painted mortar bed joint
        ctx.fillStyle = `rgba(148,144,136,${(0.22 + rand() * 0.12).toFixed(3)})`;
        ctx.fillRect(0, y, W, 2.2);
        bctx.fillStyle = '#585858';
        bctx.fillRect(0, y, W, 2.5);

        const off = (row % 2) * (brickW * 0.5);
        for (let x = -off; x < W; x += brickW) {
          // Subtle per-brick limewash/white-paint tone & relief variation
          const tone = rand();
          if (tone < 0.45) {
            ctx.fillStyle = `rgba(224,221,213,${(0.14 + rand() * 0.16).toFixed(3)})`;
            ctx.fillRect(x + 2, y + 2, brickW - 3.5, courseH - 3.5);
          } else if (tone > 0.78) {
            ctx.fillStyle = `rgba(255,254,250,${(0.22 + rand() * 0.18).toFixed(3)})`;
            ctx.fillRect(x + 2, y + 2, brickW - 3.5, courseH - 3.5);
          }
          const bShade = Math.round(182 + rand() * 48);
          bctx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
          bctx.fillRect(x + 2.2, y + 2.4, brickW - 3.8, courseH - 3.8);

          // Vertical perpend mortar joint
          ctx.fillStyle = `rgba(154,150,142,${(0.18 + rand() * 0.12).toFixed(3)})`;
          ctx.fillRect(x, y, 2.0, courseH);
          bctx.fillStyle = '#626262';
          bctx.fillRect(x, y, 2.2, courseH);
        }
      }

      // Dark tarred lower plinth band along the bottom ~11% of the gable wall
      ctx.fillStyle = '#252321';
      ctx.fillRect(0, H - 92, W, 92);

      // Helper: signwriter full-width justified lettering spanning edge-to-edge across the gable wall!
      const drawFullWidthLine = (text, xLeft, xRight, y, font, color = '#1f2123') => {
        ctx.save();
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const targetW = xRight - xLeft;
        const chars = [...text];
        const charWidths = chars.map((ch) => ctx.measureText(ch).width);
        const natW = charWidths.reduce((a, b) => a + b, 0);
        if (natW >= targetW) {
          ctx.translate(xLeft, y);
          ctx.scale(targetW / natW, 1);
          ctx.fillText(text, 0, 0);
        } else {
          // Distribute extra width cleanly across spaces & letter tracking (matching hand-painted signwriting)
          const extra = targetW - natW;
          const spaceCount = chars.filter((ch) => ch === ' ').length;
          const gapCount = Math.max(1, chars.length - 1);
          const spaceExtra = spaceCount > 0 ? (extra * 0.52) / spaceCount : 0;
          const trackExtra = (extra * (spaceCount > 0 ? 0.48 : 1.0)) / gapCount;
          let cx = xLeft;
          for (let i = 0; i < chars.length; i++) {
            ctx.fillText(chars[i], cx, y);
            cx += charWidths[i] + trackExtra + (chars[i] === ' ' ? spaceExtra : 0);
          }
        }
        ctx.restore();
      };

      // Top eaves painted border rule spanning full gable width
      ctx.fillStyle = 'rgba(38,40,42,0.58)';
      ctx.fillRect(16, 22, W - 32, 4);

      // Line 1: Bold serif "TIMOTHY EAST" stretched across full gable width + small "LTD" tucked at right edge
      drawFullWidthLine('TIMOTHY EAST', 34, 904, 96, 'bold 96px Georgia, "Times New Roman", serif', '#1e2022');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#242628';
      ctx.font = 'bold 28px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText('LTD', 918, 114);

      // Small sub-header "DISTRIBUTORS OF" left-aligned under TIMOTHY
      ctx.font = 'bold 25px "Helvetica Neue", Arial, sans-serif';
      ctx.fillStyle = '#323436';
      ctx.fillText('DISTRIBUTORS  OF', 42, 168);

      // Lines 3–5: Bold hand-painted signwriter block capitals spanning edge-to-edge across the entire gable wall!
      drawFullWidthLine('COAL, COKE, SALT,', 38, 986, 236, 'bold 76px "Helvetica Neue", Arial, Helvetica, sans-serif');
      drawFullWidthLine('FERTILIZERS, SEED &', 38, 986, 316, 'bold 70px "Helvetica Neue", Arial, Helvetica, sans-serif');
      drawFullWidthLine('GARDEN SUNDRIES', 38, 986, 394, 'bold 74px "Helvetica Neue", Arial, Helvetica, sans-serif');

      // Horizontal painted brick string-course rule below the main lettering
      ctx.fillStyle = 'rgba(42,44,46,0.68)';
      ctx.fillRect(16, 442, W - 32, 5);

      // Tiny "OFFICE & YARD" hint above the left ground-floor window
      ctx.font = 'bold 18px "Helvetica Neue", Arial, sans-serif';
      ctx.fillStyle = '#3c3e40';
      ctx.fillText('OFFICE & YARD', 46, 474);

      // Lower-right charming cursive script "The / Garden / Shop" right beside the window!
      ctx.textAlign = 'center';
      ctx.fillStyle = '#26282a';
      ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
      ctx.fillText('The', 815, 534);
      ctx.fillText('Garden', 815, 590);
      ctx.fillText('Shop', 815, 646);

      // Subtle painted-brick weathering & limewash wear over the signage so mortar lines subtly break through lettering
      for (let row = 0; row < Math.ceil(H / courseH); row++) {
        ctx.fillStyle = 'rgba(242,240,234,0.12)';
        ctx.fillRect(0, row * courseH, W, 1.5);
      }
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = rand() > 0.45 ? 'rgba(244,242,236,0.16)' : 'rgba(95,90,82,0.06)';
        ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 8, 2 + rand() * 5);
      }

      const mapTex = configureTex(c, 1, 1, true);
      const bumpTex = configureTex(bc, 1, 1, false);
      const mat = new THREE.MeshStandardMaterial({
        map: mapTex,
        bumpMap: bumpTex,
        bumpScale: 0.032,
        roughness: 0.88,
        metalness: 0.02
      });
      mat.defines = { SITE_MASONRY: 1 };
      return mat;
    })(),
    // The Rising Sun's hanging board: pale shaded capitals, with THE following the arched top.
    // The photograph is monochrome, so the ground colour is a guess.
    signRisingSun: new THREE.MeshStandardMaterial({
      map: createRisingSunSignTex(),
      roughness: 0.8
    }),
    // Framed notice by the pub's corner, taken to be the licensee's. The wording is reconstructed:
    // the photograph is illegible, and Herbert Hickman is the licensee in Kelly's 1903 and 1907.
    signRisingSunNotice: new THREE.MeshStandardMaterial({
      map: createRisingSunNoticeTex(),
      roughness: 0.75
    }),
    // The Star's hanging board. No photograph of the original sign has been found, so the design is a guess.
    signStarInn: new THREE.MeshStandardMaterial({
      map: createStarInnSignTex(),
      roughness: 0.78
    }),
    signCrown: new THREE.MeshStandardMaterial({ map: createCrownSignTex(), roughness: 0.78 }),
    signCigarettes: new THREE.MeshStandardMaterial({ map: createCigarettesSignTex(), roughness: 0.6 }),
    paintTobacconistGable: new THREE.MeshStandardMaterial({
      map: createTobacconistGableTex(), roughness: 0.86, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    }),
    // Painted straight onto the Buckingham Arms' gable, so the bricks show through the wear.
    paintBuckinghamArmsGable: new THREE.MeshStandardMaterial({
      map: createGablePaintTex(), roughness: 0.86, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    }),
    paintTeaGardens: new THREE.MeshStandardMaterial({
      map: createTeaGardensPaintTex(), roughness: 0.86, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    }),
    signBuckinghamArmsRoof: new THREE.MeshStandardMaterial({ map: createRoofSignTex(), roughness: 0.78 }),
    signBuckinghamArmsHanging: new THREE.MeshStandardMaterial({
      map: createBuckinghamBoard(),
      roughness: 0.78
    }),
    signTownFarmPost: new THREE.MeshStandardMaterial({
      map: (() => {
        const W = 256, H = 280;
        const c = createCanvas(W, H);
        const ctx = c.getContext('2d');
        const rand = seededRand(19063);
        // Dark weathered timber base matching mats.woodDark so it reads as painted directly onto the post!
        ctx.fillStyle = '#33271e';
        ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < 450; i++) {
          ctx.fillStyle = rand() > 0.5 ? 'rgba(18,12,8,0.18)' : 'rgba(92,72,56,0.12)';
          ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 3, 12 + rand() * 28);
        }
        // Crisp white rectangular border painted directly on the post
        ctx.strokeStyle = '#f4f2ec';
        ctx.lineWidth = 8;
        ctx.strokeRect(14, 14, W - 28, H - 28);
        // Crisp white hand-painted Edwardian lettering "Town" / "Farm"
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 68px Georgia, "Times New Roman", serif';
        ctx.fillStyle = '#f6f4ee';
        ctx.fillText('Town', W / 2, H * 0.36);
        ctx.fillText('Farm', W / 2, H * 0.68);
        return configureTex(c, 1, 1, true);
      })(),
      roughness: 0.78,
      metalness: 0.04
    }),
    // Reconstructed licence notice above the Commercial Hotel entrance.
    signHotelLicence: new THREE.MeshStandardMaterial({
      map: createSignTexture([
        'OLIVER SNELLING',
        'LICENSED TO SELL',
        'BEER, WINES AND SPIRITS',
        'TO BE CONSUMED ON THE PREMISES'
      ], {
        w: 1024, h: 480, bg: '#27221e', border: '#a99168', textColor: '#f4ead2',
        fontMain: 'bold 126px Georgia, serif', fontSub: 'bold 62px Georgia, serif'
      }),
      roughness: .82
    }),
    signCommercialHotel: new THREE.MeshStandardMaterial({
      map: createSignTexture(['COMMERCIAL', 'HOTEL'], {
        w: 512, h: 200, bg: '#26201b', border: '#9c8b6d',
        textColor: '#ece4d0', fontMain: 'bold 54px Georgia, serif', fontSub: 'bold 52px Georgia, serif', weathered: true
      }),
      roughness: 0.80,
      metalness: 0.04
    }),
    signWheatsheafHanging: new THREE.MeshStandardMaterial({
      map: createWheatsheafSignTex(),
      roughness: 0.76,
      metalness: 0.04
    }),
    signHighStreet: new THREE.MeshStandardMaterial({
      map: createSignTexture(['High Street'], {
        w: 384, h: 96, bg: '#f4f2ec', border: '#4b5563',
        textColor: '#1f2937', fontMain: '600 44px Georgia, serif', weathered: false
      }),
      roughness: 0.55,
      metalness: 0.05
    }),
    // Authentic Lion Brewery Cast Brass Beer Barrel Tap/Bung Collar ("◆ T PARSONS ◆ PRINCES RISBOROUGH")
    // Procedural albedo, bump & roughness maps matching the surviving brass barrel bush from the brewery!
    brassBarrelCollar: (() => {
      const S = 512;
      const cx = S / 2, cy = S / 2;
      const rOut = 248;
      const rIn = 152;
      const rMid = (rOut + rIn) * 0.5; // 200px text midline
      const rand = seededRand(19057);

      const cAlb = createCanvas(S, S);
      const ctxA = cAlb.getContext('2d');
      const cBmp = createCanvas(S, S);
      const ctxB = cBmp.getContext('2d');
      const cRgh = createCanvas(S, S);
      const ctxR = cRgh.getContext('2d');

      // 1. Base aged cast brass radial shading (pale champagne-gold crown, dark tarnished inner bore & bevel edge)
      const radAlb = ctxA.createRadialGradient(cx, cy, rIn - 10, cx, cy, rOut + 4);
      radAlb.addColorStop(0.00, '#14100b');
      radAlb.addColorStop(0.06, '#231c12');
      radAlb.addColorStop(0.14, '#7d6e46');
      radAlb.addColorStop(0.24, '#cfc294');
      radAlb.addColorStop(0.54, '#ddd2a8');
      radAlb.addColorStop(0.82, '#c5b788');
      radAlb.addColorStop(0.94, '#6e603b');
      radAlb.addColorStop(1.00, '#2a2216');
      ctxA.fillStyle = radAlb;
      ctxA.fillRect(0, 0, S, S);

      const radBmp = ctxB.createRadialGradient(cx, cy, rIn - 10, cx, cy, rOut + 4);
      radBmp.addColorStop(0.00, '#101010');
      radBmp.addColorStop(0.10, '#383838');
      radBmp.addColorStop(0.22, '#bcbcbc');
      radBmp.addColorStop(0.54, '#d6d6d6');
      radBmp.addColorStop(0.84, '#b8b8b8');
      radBmp.addColorStop(0.95, '#606060');
      radBmp.addColorStop(1.00, '#282828');
      ctxB.fillStyle = radBmp;
      ctxB.fillRect(0, 0, S, S);

      const radRgh = ctxR.createRadialGradient(cx, cy, rIn - 10, cx, cy, rOut + 4);
      radRgh.addColorStop(0.00, '#e6e6e6');
      radRgh.addColorStop(0.12, '#b8b8b8');
      radRgh.addColorStop(0.24, '#5a5a5a');
      radRgh.addColorStop(0.55, '#464646');
      radRgh.addColorStop(0.85, '#626262');
      radRgh.addColorStop(1.00, '#c0c0c0');
      ctxR.fillStyle = radRgh;
      ctxR.fillRect(0, 0, S, S);

      // 2. Organic cast brass mottling, wear scratches & tiny foundry pits (just like the surviving brass bush!)
      for (let i = 0; i < 650; i++) {
        const ang = rand() * Math.PI * 2;
        const rad = rIn + 8 + rand() * (rOut - rIn - 16);
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        const sz = 1.2 + rand() * 5.2;
        const dark = rand() < 0.55;
        ctxA.fillStyle = dark
          ? `rgba(62, 50, 28, ${(0.08 + rand() * 0.18).toFixed(2)})`
          : `rgba(245, 238, 206, ${(0.08 + rand() * 0.16).toFixed(2)})`;
        ctxA.beginPath();
        ctxA.arc(px, py, sz, 0, Math.PI * 2);
        ctxA.fill();

        ctxB.fillStyle = dark
          ? `rgba(45, 45, 45, ${(0.12 + rand() * 0.22).toFixed(2)})`
          : `rgba(240, 240, 240, ${(0.08 + rand() * 0.14).toFixed(2)})`;
        ctxB.beginPath();
        ctxB.arc(px, py, sz * 0.85, 0, Math.PI * 2);
        ctxB.fill();

        ctxR.fillStyle = dark ? 'rgba(165, 165, 165, 0.20)' : 'rgba(55, 55, 55, 0.16)';
        ctxR.beginPath();
        ctxR.arc(px, py, sz, 0, Math.PI * 2);
        ctxR.fill();
      }
      // Fine hammer & cooper's tool scuffs across the brass face
      for (let i = 0; i < 120; i++) {
        const ang = rand() * Math.PI * 2;
        const rad = rIn + 14 + rand() * (rOut - rIn - 28);
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        const len = 6 + rand() * 18;
        const dir = rand() * Math.PI * 2;
        const x2 = px + Math.cos(dir) * len;
        const y2 = py + Math.sin(dir) * len;
        ctxA.strokeStyle = rand() < 0.5 ? 'rgba(248, 242, 215, 0.22)' : 'rgba(54, 42, 22, 0.22)';
        ctxA.lineWidth = 0.8 + rand() * 1.4;
        ctxA.beginPath(); ctxA.moveTo(px, py); ctxA.lineTo(x2, y2); ctxA.stroke();
        ctxB.strokeStyle = 'rgba(75, 75, 75, 0.24)';
        ctxB.lineWidth = 1.0;
        ctxB.beginPath(); ctxB.moveTo(px, py); ctxB.lineTo(x2, y2); ctxB.stroke();
      }

      // 3. Deeply stamped/cast circular lettering ("◆ T PARSONS ◆" on top, "PRINCES RISBOROUGH" along bottom)
      const drawArcText = (ctx, text, startDeg, endDeg, isBottom, { fill, stroke, lineWidth, font }) => {
        ctx.save();
        ctx.font = font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const chars = [...text];
        // Weight narrow letters slightly less so kerning matches authentic hand-punched brass lettering
        const weights = chars.map((ch) => (ch === 'I' ? 0.58 : ch === ' ' ? 0.72 : ch === 'T' ? 0.90 : 1.0));
        const totalW = weights.reduce((a, b) => a + b, 0);
        const startRad = (startDeg * Math.PI) / 180;
        const endRad = (endDeg * Math.PI) / 180;
        let acc = 0;
        for (let i = 0; i < chars.length; i++) {
          const mid = (acc + weights[i] * 0.5) / totalW;
          acc += weights[i];
          const ch = chars[i];
          if (ch === ' ') continue;
          const a = startRad + (endRad - startRad) * mid;
          const x = cx + Math.cos(a) * rMid;
          const y = cy + Math.sin(a) * rMid;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(isBottom ? a - Math.PI / 2 : a + Math.PI / 2);
          ctx.scale(0.92, 1.06);
          if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = lineWidth;
            ctx.lineJoin = 'round';
            ctx.strokeText(ch, 0, 0);
          }
          if (fill) {
            ctx.fillStyle = fill;
            ctx.fillText(ch, 0, 0);
          }
          ctx.restore();
        }
        ctx.restore();
      };

      const drawDiamond = (ctx, deg, size, fill, stroke, lw = 2) => {
        const a = (deg * Math.PI) / 180;
        const x = cx + Math.cos(a) * rMid;
        const y = cy + Math.sin(a) * rMid;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a + Math.PI / 4);
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lw;
          ctx.strokeRect(-size / 2, -size / 2, size, size);
        }
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fillRect(-size / 2, -size / 2, size, size);
        }
        ctx.restore();
      };

      const topFont = '700 50px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
      const botFont = '700 45px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';

      // Subtle bright burnished brass burr around stamped strokes -> then deep dark oxidized patina recess!
      drawArcText(ctxA, 'T PARSONS', -144, -36, false, { stroke: 'rgba(246, 238, 206, 0.55)', lineWidth: 5, font: topFont });
      drawArcText(ctxA, 'T PARSONS', -144, -36, false, { fill: '#1c150c', stroke: '#2c2214', lineWidth: 1.4, font: topFont });
      drawArcText(ctxA, 'PRINCES RISBOROUGH', 173, 7, true, { stroke: 'rgba(246, 238, 206, 0.52)', lineWidth: 4.5, font: botFont });
      drawArcText(ctxA, 'PRINCES RISBOROUGH', 173, 7, true, { fill: '#1c150c', stroke: '#2c2214', lineWidth: 1.3, font: botFont });
      for (const deg of [-161, -19]) {
        drawDiamond(ctxA, deg, 16, '#1c150c', 'rgba(246, 238, 206, 0.55)', 3);
      }

      // Matching deep recessed bump map + matte roughness inside stamped letters & lozenges
      drawArcText(ctxB, 'T PARSONS', -144, -36, false, { stroke: '#eeeeee', lineWidth: 5, font: topFont });
      drawArcText(ctxB, 'T PARSONS', -144, -36, false, { fill: '#121212', font: topFont });
      drawArcText(ctxB, 'PRINCES RISBOROUGH', 173, 7, true, { stroke: '#eeeeee', lineWidth: 4.5, font: botFont });
      drawArcText(ctxB, 'PRINCES RISBOROUGH', 173, 7, true, { fill: '#121212', font: botFont });
      for (const deg of [-161, -19]) {
        drawDiamond(ctxB, deg, 16, '#121212', '#eeeeee', 3);
      }

      drawArcText(ctxR, 'T PARSONS', -144, -36, false, { fill: '#e0e0e0', font: topFont });
      drawArcText(ctxR, 'PRINCES RISBOROUGH', 173, 7, true, { fill: '#e0e0e0', font: botFont });
      for (const deg of [-161, -19]) {
        drawDiamond(ctxR, deg, 16, '#e0e0e0', null);
      }

      const map = configureTex(cAlb, 1, 1, true);
      const bumpMap = configureTex(cBmp, 1, 1, false);
      const roughnessMap = configureTex(cRgh, 1, 1, false);
      map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
      bumpMap.wrapS = bumpMap.wrapT = THREE.ClampToEdgeWrapping;
      roughnessMap.wrapS = roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

      return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.012,
        roughnessMap,
        roughness: 1.0,
        metalness: 0.84
      });
    })()
  };
}
