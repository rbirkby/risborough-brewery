import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createMaterialLibrary } from './textures.js';
import { ColliderRegistry } from './archHelpers.js';
import { buildMarketHall } from './marketHall.js';
import { buildLionArchway } from './lionArch.js';
import { buildBreweryComplex, buildStablesAcrossBackLane } from './breweryComplex.js';
import { buildMalthouseAndSquare } from './malthouseAndSquare.js';
import { createEnvironment } from './environment.js';
import { VIEWPOINTS, createWalkerController } from './controls.js';
import {
  MARKET_HALL_LAYOUT,
  BREWERY_LAYOUT,
  BREWERY_SE_LOCAL,
  brewerySeLocalToWorld,
  STABLES_YARD_LAYOUT,
  stablesLocalToWorld,
  MALTHOUSE_LAYOUT,
  SQUARE_BUILDINGS,
  ROAD_POLYGONS_PX,
  GARDEN_POLYGONS_PX,
  worldToMapPx
} from './mapLayout.js';

// Core Renderer & Scene Setup
const canvas = document.getElementById('scene-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.15, 1200);

// Cinematic Post-Processing Pipeline (Render + Subtle UnrealBloom + ACES Output)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.24, // strength
  0.55, // radius
  0.86  // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Build Shared Procedural PBR Textures & Materials
const mats = createMaterialLibrary();
const colliders = new ColliderRegistry();
const allGasLights = [];

// =========================================================================
// ASSEMBLE HISTORIC PRINCES RISBOROUGH (Aligned to 1910s OS Map & Photos!)
// =========================================================================

// 1. Princes Risborough Market Hall (Map Ref 509) — freestanding in Market Square
const marketHall = buildMarketHall(mats, colliders);
marketHall.group.position.set(MARKET_HALL_LAYOUT.x, 0, MARKET_HALL_LAYOUT.z);
marketHall.group.rotation.y = MARKET_HALL_LAYOUT.rotY;
scene.add(marketHall.group);
allGasLights.push(...marketHall.lights);

// 2. Lion Brewery Plot (Map Ref 441) — Archway + Full 1914 Valuation Survey Complex
const breweryRoot = new THREE.Group();
breweryRoot.position.set(BREWERY_LAYOUT.x, 0, BREWERY_LAYOUT.z);
breweryRoot.rotation.y = BREWERY_LAYOUT.rotY; // +X runs ENE straight down the brewery yard toward Back Lane!
scene.add(breweryRoot);

const lionArch = buildLionArchway(mats, colliders);
breweryRoot.add(lionArch.group);

const breweryComplex = buildBreweryComplex(mats, colliders);
breweryRoot.add(breweryComplex.group);
allGasLights.push(...breweryComplex.lights);

// 2b. Cross-Back-Lane Brewery Stables (N), Harness Room (P) & 115ft Dray Sheds (O) — NE side of Back Lane!
const stablesAcrossBackLane = buildStablesAcrossBackLane(mats, colliders);
scene.add(stablesAcrossBackLane.group);
allGasLights.push(...stablesAcrossBackLane.lights);

// 3. Malthouse (Map Ref 443) & Surrounding Market Square, Bank, Tudor Houses & Duke Street
const squareAndMalthouse = buildMalthouseAndSquare(mats, colliders);
scene.add(squareAndMalthouse.group);
allGasLights.push(...squareAndMalthouse.lights);

// Register all world-space building colliders cleanly
scene.updateMatrixWorld(true);
marketHall.registerColliders();
lionArch.registerColliders();
breweryComplex.registerColliders();
stablesAcrossBackLane.registerColliders();
squareAndMalthouse.registerColliders();

// 4. Cinematic Sky, Lighting, Gas Lamps & 60ft Chimney Smoke
const chimneyTopWorld = breweryComplex.getChimneyTopWorld();
const env = createEnvironment(scene, mats, allGasLights, chimneyTopWorld);

// =========================================================================
// 1914 VALUATION SURVEY FLOATING 3D PINS (Toggleable with [H])
// =========================================================================
const archToWorld = (lx, ly, lz) => {
  const v = new THREE.Vector3(lx, ly, lz);
  breweryRoot.updateWorldMatrix(true, false);
  return v.applyMatrix4(breweryRoot.matrixWorld);
};

const seToWorld = (sx, y, sz) => {
  const p = brewerySeLocalToWorld(sx, sz);
  return new THREE.Vector3(p.x, y, p.z);
};
const stToWorld = (nx, y, nz) => {
  const p = stablesLocalToWorld(nx, nz);
  return new THREE.Vector3(p.x, y, p.z);
};

const SURVEY_PINS = [
  { pos: new THREE.Vector3(MARKET_HALL_LAYOUT.x, 10.6, MARKET_HALL_LAYOUT.z), title: 'Market Hall (Ref 509)', sub: 'Brick arcade, veranda & bell cupola' },
  { pos: archToWorld(0, 8.1, 0), title: 'Lion Brewery Entrance Arch', sub: 'Red brick arch, red terra cotta lion & solid panelled doors' },
  { pos: archToWorld(4.6, 12.2, -7.8), title: "Manager's Residence (3 fls)", sub: 'Brewery House (Ref 441 — Wm. Chalfont, 1914)' },
  { pos: seToWorld(14.5, 19.6, 10.2), title: 'Chimney Shaft (60 ft)', sub: "1914 Survey: Shaft 60' high beside Boiler House (b)" },
  { pos: seToWorld(14.5, 14.5, 4.4), title: 'c: Main Brewhouse (3 fls)', sub: "29' × 25' × 27' — Welch Ale Brewery Ltd." },
  { pos: seToWorld(26.2, 11.5, 2.75), title: 'd & e: Brewery Range', sub: "d: 52'×18'×27' (3 fls) • e: 9'×17'×19' (2 fls)" },
  { pos: seToWorld(43.0, 8.2, 3.0), title: 'f & g: Washing Floors (2 fls)', sub: "f: 25'×13'×17' • g: 15'×22'×17' at Back Lane" },
  { pos: archToWorld(13.0, 5.2, -3.5), title: 'h: Bottling Store (1 fl)', sub: "20'×11'6\" & 25'×15' × 10' (13' ridge) — Cement floor" },
  { pos: archToWorld(25.6, 5.2, -7.3), title: 'I: Wine & Spirit Store (1 fl)', sub: "58' × 12' × 11' (B & T) — Iron bottle racks & stillages" },
  { pos: archToWorld(41.5, 7.6, -7.2), title: "k & l: Hop Loft & Offices (2 fls)", sub: "k: 34'×12'×16' (loft step-ladder) • l: 17'6\"×13'×16'" },
  { pos: archToWorld(60.2, 8.8, -6.5), title: 'm: Beer Store Range (2 fls)', sub: "75' × 17'6\" × 20' (B & T) — Denner Hill stone floor" },
  { pos: stToWorld(9.75, 8.6, -3.35), title: 'n: Stables & Hayloft (2 fls)', sub: "64' × 22' × 18' (B & T) — Across Back Lane" },
  { pos: stToWorld(1.3, 4.8, 2.3), title: 'p: Harness Room (1 fl)', sub: "15' × 8'6\" × 9' (B & T) — On Back Lane" },
  { pos: stToWorld(25.0, 6.2, 10.8), title: 'o: Dray & Cart Sheds', sub: "10'×22'×12' + 115'×16'×12' (B & T) — NE side of Back Lane" },
  { pos: new THREE.Vector3(MALTHOUSE_LAYOUT.kilnWorld.x, 16.5, MALTHOUSE_LAYOUT.kilnWorld.z), title: 'Malthouse & Kiln (Ref 443)', sub: 'Church End — Circular malt kiln & wind cowl' },
  { pos: new THREE.Vector3(SQUARE_BUILDINGS.bank.x, 12.6, SQUARE_BUILDINGS.bank.z), title: 'Capital & Counties Bank', sub: 'NW corner of Market Square & Duke Street' }
];

const labelsLayer = document.getElementById('labels-layer');
const pinEls = SURVEY_PINS.map((pin) => {
  const el = document.createElement('div');
  el.className = 'survey-pin';
  el.innerHTML = `<div class="pin-title">${pin.title}</div><div class="pin-sub">${pin.sub}</div>`;
  labelsLayer.appendChild(el);
  return { ...pin, el };
});

const tmpProj = new THREE.Vector3();
function updateSurveyPins() {
  if (!document.body.classList.contains('show-labels')) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (const p of pinEls) {
    tmpProj.copy(p.pos).project(camera);
    const inFront = tmpProj.z < 1.0 && tmpProj.z > -1.0;
    if (!inFront) {
      p.el.style.display = 'none';
      continue;
    }
    const sx = (tmpProj.x * 0.5 + 0.5) * w;
    const sy = (-tmpProj.y * 0.5 + 0.5) * h;
    p.el.style.display = 'block';
    p.el.style.left = `${sx}px`;
    p.el.style.top = `${sy}px`;
  }
}

// =========================================================================
// INTERACTIVE 1910s OS MINI-MAP RENDERER (1:1 synchronized with mapLayout.js)
// =========================================================================
const mmCanvas = document.getElementById('minimap-canvas');
const mmCtx = mmCanvas.getContext('2d');

// Crop OS map pixel span [85..985] x [-45..446] uniformly into 210x170 canvas (includes cross-Back-Lane N/P/O!)
const MM_PX_MIN_X = 85;
const MM_PX_MAX_X = 985;
const MM_PX_MIN_Y = -45;
const MM_PX_MAX_Y = 446;
const MM_PX_SPAN_X = MM_PX_MAX_X - MM_PX_MIN_X;
const MM_PX_SPAN_Y = MM_PX_MAX_Y - MM_PX_MIN_Y;

function mapPxToMini(px, py) {
  const scale = Math.min(mmCanvas.width / MM_PX_SPAN_X, mmCanvas.height / MM_PX_SPAN_Y);
  const offX = (mmCanvas.width - MM_PX_SPAN_X * scale) * 0.5;
  const offY = (mmCanvas.height - MM_PX_SPAN_Y * scale) * 0.5;
  return [offX + (px - MM_PX_MIN_X) * scale, offY + (py - MM_PX_MIN_Y) * scale, scale];
}

function worldToMap(wx, wz) {
  const { px, py } = worldToMapPx(wx, wz);
  const [mx, my] = mapPxToMini(px, py);
  return [mx, my];
}

function drawMinimap() {
  const W = mmCanvas.width;
  const H = mmCanvas.height;
  mmCtx.clearRect(0, 0, W, H);

  // Warm parchment map ground
  mmCtx.fillStyle = '#2a241c';
  mmCtx.fillRect(0, 0, W, H);

  const drawPxPoly = (pts, fillStyle) => {
    mmCtx.fillStyle = fillStyle;
    mmCtx.beginPath();
    pts.forEach(([px, py], i) => {
      const [mx, my] = mapPxToMini(px, py);
      if (i === 0) mmCtx.moveTo(mx, my);
      else mmCtx.lineTo(mx, my);
    });
    mmCtx.closePath();
    mmCtx.fill();
  };

  // Green gardens / paddocks (507, 508, High St burgage plots)
  for (const gp of GARDEN_POLYGONS_PX) {
    drawPxPoly(gp.pts, 'rgba(95, 134, 72, 0.28)');
  }

  // Exact OS Map Road Network (Market Square, Duke St, High St, Church End, Back Lane)
  drawPxPoly(ROAD_POLYGONS_PX.mainRoads, 'rgba(222, 204, 168, 0.25)');
  drawPxPoly(ROAD_POLYGONS_PX.backLane, 'rgba(226, 200, 132, 0.24)');

  // Brewery Yard corridor
  mmCtx.strokeStyle = 'rgba(223, 186, 116, 0.36)';
  mmCtx.lineWidth = 4.5;
  mmCtx.beginPath();
  const [by0, by0y] = worldToMap(BREWERY_LAYOUT.x, BREWERY_LAYOUT.z);
  const bEnd = archToWorld(70, 0, 0);
  const [by1, by1y] = worldToMap(bEnd.x, bEnd.z);
  mmCtx.moveTo(by0, by0y);
  mmCtx.lineTo(by1, by1y);
  mmCtx.stroke();

  // Draw exact world-space oriented building footprints
  const [, , pxScale] = mapPxToMini(MM_PX_MIN_X, 0);
  const mToMini = pxScale / 0.255;
  const drawRectWorld = (cx, cz, rw, rd, rotY, color) => {
    const [mx, my] = worldToMap(cx, cz);
    const sx = rw * mToMini;
    const sy = rd * mToMini;
    mmCtx.save();
    mmCtx.translate(mx, my);
    mmCtx.rotate(-rotY);
    mmCtx.fillStyle = color;
    mmCtx.fillRect(-sx / 2, -sy / 2, sx, sy);
    mmCtx.restore();
  };

  // Market Hall (509)
  drawRectWorld(MARKET_HALL_LAYOUT.x, MARKET_HALL_LAYOUT.z, MARKET_HALL_LAYOUT.verW, MARKET_HALL_LAYOUT.verD, MARKET_HALL_LAYOUT.rotY, '#e5b262');

  // NW Market Square (Bank, Tudor Houses, Ivy House)
  drawRectWorld(SQUARE_BUILDINGS.bank.x, SQUARE_BUILDINGS.bank.z, SQUARE_BUILDINGS.bank.w, SQUARE_BUILDINGS.bank.d, SQUARE_BUILDINGS.bank.rotY, '#8b755d');
  drawRectWorld(SQUARE_BUILDINGS.tudor.x, SQUARE_BUILDINGS.tudor.z, SQUARE_BUILDINGS.tudor.w, SQUARE_BUILDINGS.tudor.d, SQUARE_BUILDINGS.tudor.rotY, '#8b755d');
  drawRectWorld(SQUARE_BUILDINGS.ivy.x, SQUARE_BUILDINGS.ivy.z, SQUARE_BUILDINGS.ivy.w, SQUARE_BUILDINGS.ivy.d, SQUARE_BUILDINGS.ivy.rotY, '#7b6f5b');

  // Duke Street, High Street East, Plot 451, South Square & Church End cottages
  for (const b of [
    SQUARE_BUILDINGS.frontCottages,
    ...SQUARE_BUILDINGS.highStEast,
    ...SQUARE_BUILDINGS.dukeWest,
    ...SQUARE_BUILDINGS.dukeEast,
    SQUARE_BUILDINGS.plot451,
    ...SQUARE_BUILDINGS.southAndChurchEnd
  ]) {
    drawRectWorld(b.x, b.z, b.w, b.d, b.rotY, '#6e5e4d');
  }

  // Malthouse (443) + SE Wing + Circular Kiln
  drawRectWorld(MALTHOUSE_LAYOUT.x, MALTHOUSE_LAYOUT.z, MALTHOUSE_LAYOUT.hallW, MALTHOUSE_LAYOUT.hallL, MALTHOUSE_LAYOUT.rotY, '#b86c4b');
  drawRectWorld(MALTHOUSE_LAYOUT.wing.x, MALTHOUSE_LAYOUT.wing.z, MALTHOUSE_LAYOUT.wing.w, MALTHOUSE_LAYOUT.wing.d, MALTHOUSE_LAYOUT.wing.rotY, '#a66346');
  const [kx, ky] = worldToMap(MALTHOUSE_LAYOUT.kilnWorld.x, MALTHOUSE_LAYOUT.kilnWorld.z);
  mmCtx.fillStyle = '#e09a6c';
  mmCtx.beginPath();
  mmCtx.arc(kx, ky, MALTHOUSE_LAYOUT.kilnR * mToMini, 0, Math.PI * 2);
  mmCtx.fill();

  // Brewery Complex ranges (441 — SW side of Back Lane: BH, h/I/k/l/m, converging a–g)
  const bRot = BREWERY_LAYOUT.rotY;
  const seRot = bRot + BREWERY_SE_LOCAL.rotOffset;
  const bh = archToWorld(4.6, 0, -7.8);
  const nwH1 = archToWorld(13.0, 0, -6.9);
  const nwH2 = archToWorld(13.0, 0, -3.3);
  const nwIK = archToWorld(30.8, 0, -7.37);
  const nwLM = archToWorld(58.3, 0, -6.53);
  drawRectWorld(bh.x, bh.z, 9.2, 8.2, bRot, '#c86848');
  drawRectWorld(nwH1.x, nwH1.z, 7.6, 4.6, bRot, '#c46444');
  drawRectWorld(nwH2.x, nwH2.z, 7.5, 2.7, bRot, '#c46444');
  drawRectWorld(nwIK.x, nwIK.z, 28.0, 3.66, bRot, '#b85c40');
  drawRectWorld(nwLM.x, nwLM.z, 26.8, 5.33, bRot, '#b85c40');

  const seAB = brewerySeLocalToWorld(5.3, 4.6);
  const seC = brewerySeLocalToWorld(14.5, 4.4);
  const seDF = brewerySeLocalToWorld(31.4, 2.5);
  const seG = brewerySeLocalToWorld(46.8, 3.35);
  drawRectWorld(seAB.x, seAB.z, 10.7, 5.6, seRot, '#c86848');
  drawRectWorld(seC.x, seC.z, 7.6, 8.8, seRot, '#d6734f');
  drawRectWorld(seDF.x, seDF.z, 26.2, 4.9, seRot, '#c86848');
  drawRectWorld(seG.x, seG.z, 4.6, 6.7, seRot, '#c86848');

  // Cross-Back-Lane Brewery Stables (n), Harness Room (p) & Dray Sheds (o: 10x22 + 115x16) on NE side of Back Lane!
  const stRot = STABLES_YARD_LAYOUT.rotY;
  const stN = stablesLocalToWorld(9.75, -3.35);
  const stP = stablesLocalToWorld(1.3, 2.3);
  const stORet = stablesLocalToWorld(21.03, -3.35);
  const stO = stablesLocalToWorld(25.0, 10.82);
  drawRectWorld(stN.x, stN.z, 19.51, 6.71, stRot, '#c86848');
  drawRectWorld(stP.x, stP.z, 2.59, 4.57, stRot, '#c86848');
  drawRectWorld(stORet.x, stORet.z, 3.05, 6.71, stRot, '#b86246');
  drawRectWorld(stO.x, stO.z, 4.88, 35.05, stRot, '#a66246');

  // Lion Arch dot
  const [ax, ay] = worldToMap(BREWERY_LAYOUT.x, BREWERY_LAYOUT.z);
  mmCtx.fillStyle = '#ffe199';
  mmCtx.beginPath();
  mmCtx.arc(ax, ay, 2.6, 0, Math.PI * 2);
  mmCtx.fill();

  // Subtle labels on mini-map
  mmCtx.fillStyle = 'rgba(243, 236, 222, 0.72)';
  mmCtx.font = '600 7px Inter, sans-serif';
  mmCtx.fillText('MALTHOUSE', 4, 138);
  mmCtx.fillText('MARKET SQ', 64, 130);
  mmCtx.fillText('BREWERY 441', 104, 82);
  mmCtx.fillText('DUKE ST', 74, 24);
  mmCtx.fillText('BACK LN', 150, 74);
  mmCtx.fillText('STABLES N/O', 152, 26);

  // Live Player Position & View Direction Cone
  const [px, py] = worldToMap(camera.position.x, camera.position.z);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const heading = Math.atan2(fwd.z, fwd.x);

  mmCtx.save();
  mmCtx.translate(px, py);
  mmCtx.rotate(heading);
  mmCtx.fillStyle = 'rgba(255, 224, 140, 0.28)';
  mmCtx.beginPath();
  mmCtx.moveTo(0, 0);
  mmCtx.arc(0, 0, 16, -0.45, 0.45);
  mmCtx.closePath();
  mmCtx.fill();
  mmCtx.fillStyle = '#fff5d6';
  mmCtx.beginPath();
  mmCtx.arc(0, 0, 3.2, 0, Math.PI * 2);
  mmCtx.fill();
  mmCtx.restore();
}

// =========================================================================
// CONTROLS & HUD WIRING
// =========================================================================
const subtitleEl = document.getElementById('view-subtitle');
const vpListEl = document.getElementById('viewpoints-list');
let activeVpId = VIEWPOINTS[0].id;

const controller = createWalkerController(camera, canvas, colliders, (vp) => {
  activeVpId = vp.id;
  env.setAerialView(vp.mode === 'aerial');
  subtitleEl.textContent = vp.subtitle;
  document.querySelectorAll('.vp-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.vp === vp.id);
  });
});

// Build Viewpoints Buttons
VIEWPOINTS.forEach((vp, idx) => {
  const btn = document.createElement('button');
  btn.className = 'vp-btn' + (idx === 0 ? ' active' : '');
  btn.dataset.vp = vp.id;
  btn.innerHTML = `<span class="vp-num">${idx + 1}</span><span>${vp.name}</span>`;
  btn.addEventListener('click', () => controller.goToViewpoint(vp.id, false));
  vpListEl.appendChild(btn);
});

// Atmosphere Buttons
document.querySelectorAll('[data-atmo]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.atmo;
    env.setAtmosphere(mode);
    document.querySelectorAll('[data-atmo]').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Action Buttons
const btnGates = document.getElementById('btn-gates');
const toggleGatesUI = () => {
  const open = lionArch.toggleGates();
  btnGates.textContent = open ? 'Gates: Open' : 'Gates: Closed';
  btnGates.classList.toggle('active', !open);
};
btnGates.addEventListener('click', toggleGatesUI);

const btnLabels = document.getElementById('btn-labels');
const toggleLabelsUI = () => {
  const on = document.body.classList.toggle('show-labels');
  btnLabels.classList.toggle('active', on);
};
btnLabels.addEventListener('click', toggleLabelsUI);

const btnSepia = document.getElementById('btn-sepia');
const toggleSepiaUI = () => {
  const on = document.body.classList.toggle('sepia-mode');
  btnSepia.classList.toggle('active', on);
};
btnSepia.addEventListener('click', toggleSepiaUI);

document.getElementById('btn-walklock').addEventListener('click', () => {
  controller.requestWalkLock();
});

// Global Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'KeyE') toggleGatesUI();
  else if (e.code === 'KeyH') toggleLabelsUI();
  else if (e.code === 'KeyP') toggleSepiaUI();
  else if (e.code === 'KeyU') document.body.classList.toggle('hud-hidden');
  else if (e.code.startsWith('Digit')) {
    const n = parseInt(e.code.replace('Digit', ''), 10);
    if (n >= 1 && n <= VIEWPOINTS.length) {
      controller.goToViewpoint(VIEWPOINTS[n - 1].id, false);
    }
  }
});

// Support URL query parameters for direct linking & screenshot capture (?view=lionarch&atmo=dusk&hud=0&labels=1&sepia=1)
const urlParams = new URLSearchParams(window.location.search);
const initView = urlParams.get('view') || 'postcard';
const initAtmo = urlParams.get('atmo');
if (initAtmo) {
  env.setAtmosphere(initAtmo, true);
  document.querySelectorAll('[data-atmo]').forEach((b) => b.classList.toggle('active', b.dataset.atmo === initAtmo));
}
if (urlParams.get('hud') === '0') document.body.classList.add('hud-hidden');
if (urlParams.get('labels') === '1') toggleLabelsUI();
if (urlParams.get('sepia') === '1') toggleSepiaUI();
if (urlParams.get('gates') === '0') toggleGatesUI();

// Start immediately on requested viewpoint (defaults to Viewpoint 1: Classic Market Square Postcard View)
controller.goToViewpoint(initView, true);

// Resize Handling
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
});

// Render first frame synchronously so scene is ready immediately (including headless screenshots!)
controller.update(0.016);
lionArch.update(0.016);
squareAndMalthouse.update(0.016, 0.5);
env.update(0.016, 0.5, renderer, bloomPass);
composer.render();
updateSurveyPins();
drawMinimap();

// Remove loader once first frame is rendered
const loaderEl = document.getElementById('loader');
if (loaderEl) {
  if (urlParams.has('view')) {
    loaderEl.remove();
  } else {
    requestAnimationFrame(() => {
      loaderEl.classList.add('fade-out');
      setTimeout(() => loaderEl.remove(), 650);
    });
  }
}

// Expose debug handle for inspection & scripted views if desired
window.__lionBrewery = {
  goToViewpoint: (id, instant = true) => controller.goToViewpoint(id, instant),
  setAtmosphere: (mode) => env.setAtmosphere(mode),
  toggleGates: toggleGatesUI,
  toggleLabels: toggleLabelsUI,
  toggleSepia: toggleSepiaUI,
  camera
};

// Main Cinematic Render Loop
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  elapsed += dt;

  controller.update(dt);
  lionArch.update(dt);
  squareAndMalthouse.update(dt, elapsed);
  env.update(dt, elapsed, renderer, bloomPass);

  composer.render();
  updateSurveyPins();
  drawMinimap();
}

animate();
