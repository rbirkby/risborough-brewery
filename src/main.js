import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createMaterialLibrary } from './textures.js';
import { ColliderRegistry, stripDetailShadows } from './archHelpers.js';
import { buildMarketHall } from './marketHall.js';
import { buildLionArchway } from './lionArch.js';
import { buildBreweryComplex, buildStablesAcrossBackLane } from './breweryComplex.js';
import { buildMalthouseAndSquare } from './malthouseAndSquare.js';
import { createEnvironment } from './environment.js';
import { VIEWPOINTS, createWalkerController } from './controls.js';
import { detectQuality } from './quality.js';
import {
  MARKET_HALL_LAYOUT,
  BREWERY_LAYOUT,
  LION_ARCH_LOCAL,
  BREWERY_PLAN_POLYS,
  STABLES_PLAN_POLYS,
  STABLES_YARD_LAYOUT,
  breweryLocalToWorld,
  stablesLocalToWorld,
  polyCentroid,
  MALTHOUSE_LAYOUT,
  SQUARE_BUILDINGS,
  OSM_MARKET_REAR_POLYS,
  ROAD_POLYGONS_PX,
  GARDEN_POLYGONS_PX,
  worldToMapPx
} from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';

const quality = detectQuality();
if (quality.isMobile) document.body.classList.add('is-mobile');

// Keep the mobile toolbar tucked under the title card (avoids overlap on short viewports)
const layoutMobileHud = () => {
  if (!quality.isMobile) return;
  const title = document.getElementById('title-card');
  const controls = document.getElementById('top-controls');
  if (!title || !controls) return;
  const gap = 8;
  const top = title.getBoundingClientRect().bottom + gap;
  controls.style.top = `${Math.max(10, Math.round(top))}px`;
};
const scheduleMobileHudLayout = () => {
  layoutMobileHud();
  requestAnimationFrame(layoutMobileHud);
};
scheduleMobileHudLayout();
window.addEventListener('resize', scheduleMobileHudLayout);
window.addEventListener('orientationchange', () => setTimeout(scheduleMobileHudLayout, 120));
if (document.fonts?.ready) document.fonts.ready.then(scheduleMobileHudLayout);

// Core Renderer & Scene Setup
const canvas = document.getElementById('scene-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: quality.antialias,
  powerPreference: 'high-performance',
  alpha: false
});
renderer.setPixelRatio(quality.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = quality.shadows;
renderer.shadowMap.type = quality.softShadows ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.30, 1200);

// Cinematic Post-Processing (desktop); mobile renders directly for GPU headroom
let composer = null;
let bloomPass = null;
if (quality.bloom) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.15, // strength
    0.55, // radius
    0.86  // threshold
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
}

function renderFrame() {
  if (composer) composer.render();
  else renderer.render(scene, camera);
}

// Build Shared Procedural PBR Textures & Materials
const mats = createMaterialLibrary();
const colliders = new ColliderRegistry();
const allGasLights = [];

// =========================================================================
// ASSEMBLE HISTORIC PRINCES RISBOROUGH (Aligned to 1910s OS Map & Photos!)
// =========================================================================

// 1. Princes Risborough Market House (Map Ref 509) — freestanding in Market Square (reference 0.00m terrain elevation)
const marketHall = buildMarketHall(mats, colliders);
marketHall.group.position.set(
  MARKET_HALL_LAYOUT.x,
  getTerrainHeight(MARKET_HALL_LAYOUT.x, MARKET_HALL_LAYOUT.z),
  MARKET_HALL_LAYOUT.z
);
marketHall.group.rotation.y = MARKET_HALL_LAYOUT.rotY;
scene.add(marketHall.group);
allGasLights.push(...marketHall.lights);

// 2. Lion Brewery Plot (Map Ref 441) — Archway + Full 1914 Valuation Survey Complex (each building seated on real 1m LiDAR slope!)
const breweryRoot = new THREE.Group();
breweryRoot.position.set(BREWERY_LAYOUT.x, 0, BREWERY_LAYOUT.z);
breweryRoot.rotation.y = BREWERY_LAYOUT.rotY; // +X runs ENE straight down the brewery yard toward Back Lane!
scene.add(breweryRoot);

const lionArch = buildLionArchway(mats, colliders);
const archWorld = breweryLocalToWorld(LION_ARCH_LOCAL.lx, LION_ARCH_LOCAL.lz);
lionArch.group.position.set(LION_ARCH_LOCAL.lx, getTerrainHeight(archWorld.x, archWorld.z), LION_ARCH_LOCAL.lz);
lionArch.group.rotation.y = LION_ARCH_LOCAL.rotY;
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

// Shadows only on large solids — drop glass / foliage / alpha detail casters
stripDetailShadows(scene);

// 4. Cinematic Sky, Lighting, Gas Lamps & 60ft Chimney Smoke
const chimneyTopWorld = breweryComplex.getChimneyTopWorld();
const env = createEnvironment(scene, mats, allGasLights, chimneyTopWorld, quality);

// =========================================================================
// 1914 VALUATION SURVEY FLOATING 3D PINS (Toggleable with [H])
// =========================================================================
const archToWorld = (lx, ly, lz) => {
  const v = new THREE.Vector3(lx, ly, lz);
  breweryRoot.updateWorldMatrix(true, false);
  v.applyMatrix4(breweryRoot.matrixWorld);
  v.y += getTerrainHeight(v.x, v.z);
  return v;
};

const archPolyPin = (poly, y) => {
  const [cx, cz] = polyCentroid(poly.pts);
  return archToWorld(cx, y, cz);
};
const stPolyPin = (poly, y) => {
  const [cx, cz] = polyCentroid(poly.pts);
  const p = stablesLocalToWorld(cx, cz);
  return new THREE.Vector3(p.x, y + getTerrainHeight(p.x, p.z), p.z);
};

const SURVEY_PINS = [
  { pos: new THREE.Vector3(MARKET_HALL_LAYOUT.x, 10.6, MARKET_HALL_LAYOUT.z), title: 'Market House (Ref 509)', sub: 'Brick arcade, veranda & bell cupola' },
  { pos: archToWorld(LION_ARCH_LOCAL.lx, 8.1, LION_ARCH_LOCAL.lz), title: 'Lion Brewery Entrance Arch', sub: 'Red brick arch, red terra cotta lion & solid panelled doors' },
  { pos: archPolyPin(BREWERY_PLAN_POLYS.residence, 12.2), title: "Manager's Residence (3 fls)", sub: "Rotated flush with Market Place • South 1st-fl balcony & side bay" },
  { pos: archPolyPin(BREWERY_PLAN_POLYS.garden, 3.6), title: 'Walled Flower Garden', sub: "Exact 1899 Plan angled polygon • Lawn, paths, sundial & roses" },
  { pos: archPolyPin(BREWERY_PLAN_POLYS.copperRoom, 7.6), title: 'Copper & Hop Back Room', sub: "Rounded SW corner brick & iron Copper Room + 43' Boiler Shed" },
  { pos: chimneyTopWorld.clone().add(new THREE.Vector3(0, 0.85, 0)), title: 'Chimney Shaft (60 ft)', sub: "1914 Survey: Shaft 60' high beside Galloway & Cornish Boilers" },
  { pos: archPolyPin(BREWERY_PLAN_POLYS.brewhouse, 16.5), title: 'c: 4-Story Brewhouse Tower', sub: "Brewhouse with Arches Under • Refrigerator Room & Tank Lofts" },
  { pos: archPolyPin(BREWERY_PLAN_POLYS.mashTun, 11.5), title: 'd: Engine Room & Mash Tun', sub: "10 HP Ramsden Steam Engine, Meal Room & Malt Hopper (3 fls)" },
  { pos: archPolyPin(BREWERY_PLAN_POLYS.fermenting, 8.2), title: 'f/g: Fermenting & Tun Room', sub: "60-bbl & 15-bbl vats + Back Lane L-wing • Closed gates" },
  { pos: archPolyPin(BREWERY_PLAN_POLYS.wineStore, 6.2), title: 'I & k: Wine & Spirit Stores', sub: "72' brick & tiled range • Iron racks & exterior loft ladder" },
  { pos: archPolyPin(BREWERY_PLAN_POLYS.office, 7.6), title: "l: Manager's & Lofty Office", sub: "Chamfered 2-story Office • Wall safe, desks & shelving" },
  { pos: archPolyPin(BREWERY_PLAN_POLYS.beerStore, 8.8), title: 'm: Bottling / Beer Stores (2 fls)', sub: "Tapered 75' brick & tiled range reaching Back Lane" },
  { pos: stPolyPin(STABLES_PLAN_POLYS.stables, 8.8), title: 'n: Modern 7-Stall Stables (2 fls)', sub: "Iron lattice windows, Loose Boxes & Hayloft Sack Hoist" },
  { pos: stPolyPin(STABLES_PLAN_POLYS.mensRoom, 4.8), title: "p: Men's / Harness Room", sub: "Chamfered 1-story room at Lot Two Back Lane entrance" },
  { pos: stPolyPin(STABLES_PLAN_POLYS.storeRoom, 7.2), title: 'Cart Shed & Corner Store Room', sub: "Two-division sliding-door Cart Shed + Store Room (Loft)" },
  { pos: stPolyPin(STABLES_PLAN_POLYS.coopersShop, 6.2), title: 'o: Sugar, Open, Coopers & Dray Sheds', sub: "Exact 1899 Plan bay order • Curved Yard wall & Grass Garden" },
  { pos: new THREE.Vector3(MALTHOUSE_LAYOUT.kilnWorld.x, 23.0 + getTerrainHeight(MALTHOUSE_LAYOUT.kilnWorld.x, MALTHOUSE_LAYOUT.kilnWorld.z), MALTHOUSE_LAYOUT.kilnWorld.z), title: 'Malthouse & Kiln (Ref 443)', sub: 'Church End — Circular malt kiln & octagonal louvred cupola' },
  { pos: new THREE.Vector3(SQUARE_BUILDINGS.bank.x, 12.6 + getTerrainHeight(SQUARE_BUILDINGS.bank.x, SQUARE_BUILDINGS.bank.z), SQUARE_BUILDINGS.bank.z), title: 'Commercial Hotel (George & Dragon)', sub: 'NW corner of Market Square & Duke Street' }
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
const mmCtx = mmCanvas ? mmCanvas.getContext('2d') : null;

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
  if (!mmCanvas || !mmCtx) return;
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

  // Market House (509)
  drawRectWorld(MARKET_HALL_LAYOUT.x, MARKET_HALL_LAYOUT.z, MARKET_HALL_LAYOUT.verW, MARKET_HALL_LAYOUT.verD, MARKET_HALL_LAYOUT.rotY, '#e5b262');

  // NW Market Square (Bank, Bank Link, Stratfords Tudor House, The Old Vicarage, Radhuni) — exact OSM footprints!
  drawRectWorld(SQUARE_BUILDINGS.bank.x, SQUARE_BUILDINGS.bank.z, SQUARE_BUILDINGS.bank.w, SQUARE_BUILDINGS.bank.d, SQUARE_BUILDINGS.bank.rotY, '#8b755d');
  drawRectWorld(SQUARE_BUILDINGS.bankLink.x, SQUARE_BUILDINGS.bankLink.z, SQUARE_BUILDINGS.bankLink.w, SQUARE_BUILDINGS.bankLink.d, SQUARE_BUILDINGS.bankLink.rotY, '#8b755d');
  drawRectWorld(SQUARE_BUILDINGS.tudor.x, SQUARE_BUILDINGS.tudor.z, SQUARE_BUILDINGS.tudor.w, SQUARE_BUILDINGS.tudor.d, SQUARE_BUILDINGS.tudor.rotY, '#8b755d');
  drawRectWorld(SQUARE_BUILDINGS.ivy.x, SQUARE_BUILDINGS.ivy.z, SQUARE_BUILDINGS.ivy.w, SQUARE_BUILDINGS.ivy.d, SQUARE_BUILDINGS.ivy.rotY, '#7b6f5b');
  drawRectWorld(SQUARE_BUILDINGS.radhuniGable.x, SQUARE_BUILDINGS.radhuniGable.z, SQUARE_BUILDINGS.radhuniGable.w, SQUARE_BUILDINGS.radhuniGable.d, SQUARE_BUILDINGS.radhuniGable.rotY, '#7b6f5b');
  drawRectWorld(SQUARE_BUILDINGS.radhuniCott.x, SQUARE_BUILDINGS.radhuniCott.z, SQUARE_BUILDINGS.radhuniCott.w, SQUARE_BUILDINGS.radhuniCott.d, SQUARE_BUILDINGS.radhuniCott.rotY, '#7b6f5b');
  drawRectWorld(SQUARE_BUILDINGS.churchEndGable.x, SQUARE_BUILDINGS.churchEndGable.z, SQUARE_BUILDINGS.churchEndGable.w, SQUARE_BUILDINGS.churchEndGable.d, SQUARE_BUILDINGS.churchEndGable.rotY, '#7b6f5b');
  for (const wing of Object.values(OSM_MARKET_REAR_POLYS)) {
    mmCtx.fillStyle = '#736555';
    mmCtx.beginPath();
    wing.pts.forEach(([wx, wz], idx) => {
      const [mx, my] = worldToMap(wx, wz);
      if (idx === 0) mmCtx.moveTo(mx, my);
      else mmCtx.lineTo(mx, my);
    });
    mmCtx.closePath();
    mmCtx.fill();
  }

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

  // Brewery Complex & Lot Two — exact 1:1 non-rectangular polygons from the 1899 Peyer & Miles Survey Plan!
  const drawLocalPoly = (pts, toWorldFn, color) => {
    mmCtx.fillStyle = color;
    mmCtx.beginPath();
    pts.forEach(([lx, lz], i) => {
      const w = toWorldFn(lx, lz);
      const [mx, my] = worldToMap(w.x, w.z);
      if (i === 0) mmCtx.moveTo(mx, my);
      else mmCtx.lineTo(mx, my);
    });
    mmCtx.closePath();
    mmCtx.fill();
  };
  const nwToW = (lx, lz) => archToWorld(lx, 0, lz);
  const P = BREWERY_PLAN_POLYS;
  drawLocalPoly(P.garden.pts, nwToW, 'rgba(95, 156, 72, 0.78)');
  drawLocalPoly(P.residence.pts, nwToW, '#cf6e4c');
  drawLocalPoly(P.residenceWing.pts, nwToW, '#c26242');
  drawLocalPoly(P.bottlingRearW.pts, nwToW, '#c46444');
  drawLocalPoly(P.bottlingRearM.pts, nwToW, '#c46444');
  drawLocalPoly(P.bottlingRearE.pts, nwToW, '#c46444');
  drawLocalPoly(P.wineStore.pts, nwToW, '#b85c40');
  drawLocalPoly(P.spiritLoft.pts, nwToW, '#b85c40');
  drawLocalPoly(P.office.pts, nwToW, '#c46444');
  drawLocalPoly(P.beerStore.pts, nwToW, '#b85c40');

  drawLocalPoly(P.caskWashing.pts, nwToW, '#c86848');
  drawLocalPoly(P.boilerShed.pts, nwToW, '#c86848');
  drawLocalPoly(P.copperRoom.pts, nwToW, '#b87654');
  drawLocalPoly(P.brewhouse.pts, nwToW, '#df7b52');
  drawLocalPoly(P.engineRoom.pts, nwToW, '#c86848');
  drawLocalPoly(P.mashTun.pts, nwToW, '#c86848');
  drawLocalPoly(P.fermenting.pts, nwToW, '#c86848');
  drawLocalPoly(P.tunWingL.pts, nwToW, '#c86848');

  const S = STABLES_PLAN_POLYS;
  drawLocalPoly(S.garden.pts, stablesLocalToWorld, 'rgba(95, 138, 72, 0.36)');
  drawLocalPoly(S.yard.pts, stablesLocalToWorld, 'rgba(210, 195, 162, 0.28)');
  drawLocalPoly(S.stables.pts, stablesLocalToWorld, '#c86848');
  drawLocalPoly(S.cartShed.pts, stablesLocalToWorld, '#b86246');
  drawLocalPoly(S.storeRoom.pts, stablesLocalToWorld, '#b86246');
  drawLocalPoly(S.mensRoom.pts, stablesLocalToWorld, '#c86848');
  drawLocalPoly(S.sugarStore.pts, stablesLocalToWorld, '#b86246');
  drawLocalPoly(S.coveredOpen.pts, stablesLocalToWorld, '#9c5d43');
  drawLocalPoly(S.coopersShop.pts, stablesLocalToWorld, '#c46444');
  drawLocalPoly(S.draySheds.pts, stablesLocalToWorld, '#9c5d43');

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

const setAerialCameraTuning = (isAerial) => {
  env.setAerialView(isAerial);
  // Raise near clip plane in aerial view for ~10x higher depth-buffer precision (eliminates aerial Z-fighting!)
  camera.near = isAerial ? 2.5 : 0.30;
  camera.far = isAerial ? 950 : 1200;
  camera.updateProjectionMatrix();
};

const controller = createWalkerController(
  camera,
  canvas,
  colliders,
  (vp) => {
    activeVpId = vp.id;
    setAerialCameraTuning(vp.mode === 'aerial' || vp.mode === 'tour');
    subtitleEl.textContent = vp.subtitle;
    document.querySelectorAll('.vp-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.vp === vp.id);
    });
  },
  {
    setStableGatesOpen: (open, instant = false) => stablesAcrossBackLane.setStableGatesOpen(open, instant),
    setLionGatesOpen: (open) => {
      lionArch.setGatesOpen(open);
      const btn = document.getElementById('btn-gates');
      if (btn) {
        btn.textContent = open ? 'Gates: Open' : 'Gates: Closed';
        btn.classList.toggle('active', !open);
      }
    },
    onTourStatus: (text) => {
      subtitleEl.textContent = text;
    },
    onDynamicAltitude: (isHigh) => setAerialCameraTuning(isHigh),
    isMobile: quality.isMobile
  }
);

// Mobile Views sheet toggle (collapsed by default so joystick stays clear)
const viewsBar = document.getElementById('viewpoints-bar');
const viewsToggle = document.getElementById('btn-views-toggle');
const setViewsOpen = (open) => {
  if (!viewsBar || !viewsToggle) return;
  viewsBar.classList.toggle('is-open', open);
  viewsToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
};
if (viewsToggle) {
  viewsToggle.addEventListener('click', () => {
    setViewsOpen(!viewsBar.classList.contains('is-open'));
  });
}

// Build Viewpoints Buttons
VIEWPOINTS.forEach((vp, idx) => {
  const btn = document.createElement('button');
  btn.className = 'vp-btn' + (idx === 0 ? ' active' : '');
  btn.dataset.vp = vp.id;
  const keyLabel = idx < 9 ? String(idx + 1) : (idx === 9 ? '0' : '•');
  btn.innerHTML = `<span class="vp-num">${keyLabel}</span><span>${vp.name}</span>`;
  btn.addEventListener('click', () => {
    controller.goToViewpoint(vp.id, false);
    if (quality.isMobile) setViewsOpen(false);
  });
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
    const raw = parseInt(e.code.replace('Digit', ''), 10);
    const idx = raw === 0 ? 9 : raw - 1;
    if (idx >= 0 && idx < VIEWPOINTS.length) {
      controller.goToViewpoint(VIEWPOINTS[idx].id, false);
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
  if (composer) composer.setSize(w, h);
});

// Render first frame synchronously so scene is ready immediately (including headless screenshots!)
controller.update(0.016);
marketHall.update(0.5);
lionArch.update(0.016);
stablesAcrossBackLane.update(0.016, 0.5);
squareAndMalthouse.update(0.016, 0.5);
env.update(0.016, 0.5, renderer, bloomPass);
renderFrame();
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
scheduleMobileHudLayout();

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
  marketHall.update(elapsed);
  lionArch.update(dt);
  stablesAcrossBackLane.update(dt, elapsed);
  squareAndMalthouse.update(dt, elapsed);
  env.update(dt, elapsed, renderer, bloomPass);

  renderFrame();
  updateSurveyPins();
}

animate();
