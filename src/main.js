import * as THREE from 'three';
import { optionalAsset } from './assets.js';
import { createPhotography } from './photography.js';
import { createSurfaces, loadScans, SCAN_TEXTURE_COUNT } from './surfaces.js';
import { loadSkyVisibility } from './skyVisibility.js';
import { loadSky } from './skies.js';
import { buildReconstruction } from './world.js';
import { addLandscape } from './landscape.js';
import { createEnvironment } from './environment.js';
import { VIEWPOINTS, createWalkerController } from './controls.js';
import { detectQuality, pixelRatio } from './quality.js';
import {
  MARKET_HALL_LAYOUT,
  BREWERY_LAYOUT,
  LION_ARCH_LOCAL,
  BREWERY_PLAN_POLYS,
  STABLES_PLAN_POLYS,
  stablesLocalToWorld,
  polyCentroid,
  MALTHOUSE_LAYOUT,
  CHURCH_END_WELL,
  maltLocalToWorld,
  SQUARE_BUILDINGS,
  OSM_MARKET_REAR_POLYS,
  ROAD_POLYGONS_PX,
  GARDEN_POLYGONS_PX,
  worldToMapPx
} from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';
import { createEasterEggBattle } from './easterEggBattle.js';

const urlParams = new URLSearchParams(window.location.search);
const initView = urlParams.get('view') || 'postcard';
const initAtmo = ['morning', 'golden', 'dusk'].includes(urlParams.get('atmo')) ? urlParams.get('atmo') : 'morning';
const wet = urlParams.get('weather') !== 'dry';
let quality = detectQuality(urlParams.get('quality'));
if (quality.isMobile) document.body.classList.add('is-mobile');

// Keep the toolbar and views usable on small screens, including desktop split views.
const compact = matchMedia('(max-width: 950px), (max-height: 550px)');
function updateLayout() {
  document.body.classList.toggle('compact-hud', quality.isMobile || compact.matches);
}
updateLayout();
compact.addEventListener('change', updateLayout);

// Core Renderer & Scene Setup
const canvas = document.getElementById('scene-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !quality.isMobile,
  powerPreference: 'high-performance',
  alpha: false
});
renderer.setPixelRatio(pixelRatio(quality, window.innerWidth, window.innerHeight));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.30, 1200);

// Progressive async loading: interactive visits render immediately with procedural materials & sky
// while KTX2 scans, HDRI sky, 3D sky-visibility AO, and the sculpted GLB lion stream in seamlessly!
// Direct ?view= or ?wait=1 URLs still await full photographic assets for deterministic captures.
const waitForFullAssets = urlParams.has('view') || urlParams.get('wait') === '1';
const loaderStatusEl = document.querySelector('#loader p');
let scanGen = 0;

function createStreamBadge() {
  const el = document.createElement('div');
  el.id = 'stream-badge';
  el.className = 'hud-panel';
  el.setAttribute('aria-live', 'polite');
  document.body.appendChild(el);
  return {
    set(text) {
      el.textContent = text;
      el.classList.add('visible');
    },
    done() {
      el.classList.remove('visible');
      setTimeout(() => el.remove(), 450);
    }
  };
}

async function prepareScene() {
  const gen = ++scanGen;
  const readyPack = new Map();
  let liveSurfaces = null;
  let loadedScans = 0;
  let badge = null;

  const updateStreamStatus = () => {
    if (!badge) return;
    badge.set(`Enhancing details (${loadedScans}/${SCAN_TEXTURE_COUNT})…`);
  };

  const scansPromise = loadScans(renderer, quality, (id, pair) => {
    if (gen !== scanGen) {
      for (const tex of pair) tex.dispose();
      return;
    }
    loadedScans++;
    if (liveSurfaces) {
      liveSurfaces.apply(new Map([[id, pair]]));
      updateStreamStatus();
    } else {
      readyPack.set(id, pair);
    }
  });
  const visibilityPromise = optionalAsset('Sky visibility', signal => loadSkyVisibility(renderer, signal));
  loadSky(initAtmo);

  const world = await buildReconstruction(scene, {
    progressive: !waitForFullAssets,
    onStage: (msg) => {
      if (loaderStatusEl) loaderStatusEl.textContent = msg;
    }
  });
  addLandscape(scene, world.mats);
  const env = createEnvironment(renderer, scene, world.mats, world.allGasLights, world.chimneyTopWorld, quality);
  const skyPromise = env.setAtmosphere(initAtmo, true);

  if (waitForFullAssets) {
    const [pack, skyAccess] = await Promise.all([scansPromise, visibilityPromise, skyPromise]);
    const surfaces = createSurfaces(scene, world.mats, skyAccess, wet);
    surfaces.apply(pack);
    return { ...world, env, surfaces };
  }

  // Reserve SITE_AO with a neutral 1x1x1 white placeholder so real sky-visibility AO swaps in with zero shader recompile!
  const surfaces = createSurfaces(scene, world.mats, null, wet, { reserveSkyAO: true });
  liveSurfaces = surfaces;
  if (readyPack.size) surfaces.apply(readyPack);

  // Stream remaining photographic upgrades (KTX2 scans, 3D sky AO, HDRI sky, sculpted Lion GLB) asynchronously!
  const lionSwap = world.lionFigure.then((fig) => {
    if (fig) {
      world.lionArch.setFigure(fig);
      env.sunLight.shadow.needsUpdate = true;
    }
  });
  const skyAoSwap = visibilityPromise.then((skyAccess) => {
    if (skyAccess) surfaces.setSkyAccess(skyAccess);
  });

  if (loadedScans < SCAN_TEXTURE_COUNT) {
    badge = createStreamBadge();
    updateStreamStatus();
  }
  Promise.allSettled([scansPromise, skyAoSwap, skyPromise, lionSwap]).then(() => {
    badge?.done();
  });

  return { ...world, env, surfaces };
}

const { colliders, marketHall, breweryRoot, lionArch, stablesAcrossBackLane,
  squareAndMalthouse, chimneyTopWorld, env, surfaces } = await prepareScene();
let photography = createPhotography(renderer, camera, env, quality);

const easterEgg = createEasterEggBattle({
  scene,
  camera,
  lionArch,
  onToggle: (active) => {
    const btn = document.getElementById('btn-gates');
    if (active && btn) {
      btn.textContent = 'Gates: Open';
      btn.classList.remove('active');
    }
  }
});

function renderFrame() {
  photography.render(scene, controller.isTourRunning());
}

// =========================================================================
// LANDMARK FLOATING 3D PINS (Toggleable with [H])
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
  { pos: new THREE.Vector3(MARKET_HALL_LAYOUT.x, 9.8, MARKET_HALL_LAYOUT.z), title: 'Market House (Ref 509)', sub: 'Brick arcade, veranda & bell cupola' },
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
  { pos: new THREE.Vector3(SQUARE_BUILDINGS.bank.x, 12.6 + getTerrainHeight(SQUARE_BUILDINGS.bank.x, SQUARE_BUILDINGS.bank.z), SQUARE_BUILDINGS.bank.z), title: 'Commercial Hotel (The Wheatsheaf)', sub: 'NW corner of Market Square & Duke Street' }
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
  const { churchEndGable, timothyEast, churchEndTudor } = SQUARE_BUILDINGS;
  for (const pts of [
    churchEndGable.vineHouse, churchEndGable.gableHouse, timothyEast.polyWorld, churchEndTudor.polyWorld,
    CHURCH_END_WELL.outline,
    ...Object.values(OSM_MARKET_REAR_POLYS).map(wing => wing.pts)
  ]) {
    mmCtx.fillStyle = pts === churchEndGable.vineHouse ? '#7b6f5b' : '#736555';
    mmCtx.beginPath();
    pts.forEach(([wx, wz], idx) => {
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

  // Malthouse (443) + SE Wing + Circular Kiln
  drawRectWorld(MALTHOUSE_LAYOUT.x, MALTHOUSE_LAYOUT.z, MALTHOUSE_LAYOUT.hallW, MALTHOUSE_LAYOUT.hallL, MALTHOUSE_LAYOUT.rotY, '#b86c4b');
  drawLocalPoly(MALTHOUSE_LAYOUT.wing, maltLocalToWorld, '#a66346');
  drawLocalPoly(MALTHOUSE_LAYOUT.cycleShed, maltLocalToWorld, '#78644d');
  drawLocalPoly(MALTHOUSE_LAYOUT.linkOutline, maltLocalToWorld, '#b86c4b');
  drawLocalPoly(MALTHOUSE_LAYOUT.kiln, maltLocalToWorld, '#e09a6c');

  // Brewery Complex & Lot Two — exact 1:1 non-rectangular polygons from the 1899 Peyer & Miles Survey Plan!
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
function showView(id, subtitle) {
  subtitleEl.textContent = subtitle;
  for (const btn of document.querySelectorAll('.vp-btn')) {
    btn.classList.toggle('active', btn.dataset.vp === id);
  }
}

const setAerialCameraTuning = (isAerial, instant = false) => {
  env.setAerialView(isAerial, instant);
  // Raise near clip plane in aerial view for ~10x higher depth-buffer precision (eliminates aerial Z-fighting!)
  camera.near = isAerial ? 2.5 : 0.30;
  camera.far = isAerial ? 950 : 1200;
  camera.updateProjectionMatrix();
};

const controller = createWalkerController(
  camera,
  canvas,
  colliders,
  (vp, instant) => {
    setAerialCameraTuning(vp.mode === 'aerial' || vp.mode === 'tour', instant);
    showView(vp.id, vp.subtitle);
  },
  {
    setStableGatesOpen: (open, instant = false) => {
      stablesAcrossBackLane.setStableGatesOpen(open, instant);
      if (instant) env.sunLight.shadow.needsUpdate = true;
    },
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
    onTourExit: mode => {
      if (mode === 'aerial') showView('aerial', 'Aerial view of Princes Risborough');
      else showView(null, 'Exploring Princes Risborough on foot');
    },
    onDynamicAltitude: (isHigh) => setAerialCameraTuning(isHigh),
    isMobile: quality.isMobile
  }
);

// The two compact menus share the display with the walker and never overlap.
const optionsToggle = document.getElementById('btn-options');
function setOptionsOpen(open) {
  optionsToggle.setAttribute('aria-expanded', String(open));
}
optionsToggle.addEventListener('click', () => {
  setViewsOpen(false);
  setOptionsOpen(optionsToggle.getAttribute('aria-expanded') !== 'true');
});
canvas.addEventListener('pointerdown', () => {
  setOptionsOpen(false);
  setViewsOpen(false);
});
const viewsBar = document.getElementById('viewpoints-bar');
const viewsToggle = document.getElementById('btn-views-toggle');
const setViewsOpen = (open) => {
  if (!viewsBar || !viewsToggle) return;
  viewsBar.classList.toggle('is-open', open);
  viewsToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
};
if (viewsToggle) {
  viewsToggle.addEventListener('click', () => {
    setOptionsOpen(false);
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
    setViewsOpen(false);
  });
  vpListEl.appendChild(btn);
});

// Lighting, weather and GPU budget can change independently during the tour.
const atmoButtons = document.querySelectorAll('[data-atmo]');
function showAtmosphere(mode) {
  for (const button of atmoButtons) {
    const active = button.dataset.atmo === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}
function setAtmosphere(mode, instant = false) {
  const ready = env.setAtmosphere(mode, instant);
  showAtmosphere(env.getAtmosphere());
  return ready;
}
showAtmosphere(initAtmo);
for (const button of atmoButtons) {
  button.addEventListener('click', () => setAtmosphere(button.dataset.atmo));
}

const rainButton = document.getElementById('btn-rain');
function setWeather(mode) {
  const enabled = mode === 'wet';
  surfaces.uniforms.rain.value = enabled ? 1 : 0;
  rainButton.classList.toggle('active', enabled);
  rainButton.setAttribute('aria-pressed', String(enabled));
}
setWeather(wet ? 'wet' : 'dry');
rainButton.addEventListener('click', () => setWeather(surfaces.uniforms.rain.value ? 'dry' : 'wet'));

const qualitySelect = document.getElementById('quality');
qualitySelect.value = quality.name;
async function setQuality(name) {
  if (qualitySelect.disabled || name === quality.name) return;
  const next = detectQuality(name);
  const gen = ++scanGen;
  qualitySelect.disabled = true;
  qualitySelect.setAttribute('aria-busy', 'true');
  try {
    const pack = await loadScans(renderer, next);
    if (gen !== scanGen) return;
    surfaces.apply(pack);
    photography.dispose();
    quality = next;
    env.setShadowSize(quality.shadowMapSize);
    photography = createPhotography(renderer, camera, env, quality);
    resize();
  } finally {
    qualitySelect.value = quality.name;
    qualitySelect.disabled = false;
    qualitySelect.removeAttribute('aria-busy');
  }
}
qualitySelect.addEventListener('change', () => setQuality(qualitySelect.value));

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

const btnWalkLock = document.getElementById('btn-walklock');
const syncWalkLockUI = () => {
  const locked = document.pointerLockElement === canvas;
  btnWalkLock.classList.toggle('active', locked);
  btnWalkLock.setAttribute('aria-pressed', locked ? 'true' : 'false');
};
document.addEventListener('pointerlockchange', syncWalkLockUI);
syncWalkLockUI();
btnWalkLock.addEventListener('click', () => {
  if (document.pointerLockElement === canvas) {
    document.exitPointerLock?.();
  } else {
    controller.requestWalkLock();
  }
});

// Secret Easter Egg triggers:
// 1) Type "boom" anywhere on the keyboard
// 2) Classic Konami code (↑ ↑ ↓ ↓ ← → ← → B A)
// 3) Click the "Lion Brewery & Market Square" heading 5 times rapidly (mobile & desktop friendly)
let secretWordBuf = '';
const KONAMI_SEQ = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let konamiIdx = 0;

const titleHeadingEl = document.querySelector('#title-card h1');
if (titleHeadingEl) {
  let titleClicks = 0;
  let titleResetTimer = null;
  titleHeadingEl.addEventListener('click', () => {
    titleClicks++;
    clearTimeout(titleResetTimer);
    if (titleClicks >= 5) {
      titleClicks = 0;
      easterEgg.toggle();
    } else {
      titleResetTimer = setTimeout(() => { titleClicks = 0; }, 2500);
    }
  });
}

// Global Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;

  // Secret Konami sequence check
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === KONAMI_SEQ[konamiIdx]) {
    konamiIdx++;
    if (konamiIdx === KONAMI_SEQ.length) {
      konamiIdx = 0;
      easterEgg.toggle();
    }
  } else {
    konamiIdx = k === KONAMI_SEQ[0] ? 1 : 0;
  }

  // Secret keyword "boom" check
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    secretWordBuf = (secretWordBuf + e.key.toLowerCase()).slice(-8);
    if (secretWordBuf.endsWith('boom')) {
      secretWordBuf = '';
      easterEgg.toggle();
    }
  }

  if (e.code === 'Escape') {
    setOptionsOpen(false);
    setViewsOpen(false);
  } else if (e.code === 'KeyE') toggleGatesUI();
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
if (urlParams.get('hud') === '0') document.body.classList.add('hud-hidden');
if (urlParams.get('labels') === '1') toggleLabelsUI();
if (urlParams.get('sepia') === '1') toggleSepiaUI();
if (urlParams.get('gates') === '0') toggleGatesUI();
if (urlParams.get('egg') === '1') easterEgg.start();

// Start immediately on requested viewpoint (defaults to Viewpoint 1: Classic Market Square Postcard View)
controller.goToViewpoint(initView, true);

// Resize Handling
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setDrawingBufferSize(w, h, pixelRatio(quality, w, h));
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  photography.resize();
}
window.addEventListener('resize', resize);
resize();

// Render first frame synchronously so scene is ready immediately (including headless screenshots!)
controller.update(0.016);
marketHall.update(0.5);
lionArch.update(0.016);
stablesAcrossBackLane.update(0.016, 0.5);
squareAndMalthouse.update(0.016, 0.5);
env.update(0.016, 0.5);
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

// Expose debug handle for inspection & scripted views if desired
window.__lionBrewery = {
  goToViewpoint: (id, instant = true) => controller.goToViewpoint(id, instant),
  setAtmosphere,
  setWeather,
  setQuality,
  get quality() { return quality.name; },
  toggleGates: toggleGatesUI,
  toggleLabels: toggleLabelsUI,
  toggleSepia: toggleSepiaUI,
  toggleEasterEgg: () => easterEgg.toggle(),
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
  const lionMoving = lionArch.update(dt);
  const stablesMoving = stablesAcrossBackLane.update(dt, elapsed);
  squareAndMalthouse.update(dt, elapsed);
  env.update(dt, elapsed, lionMoving || stablesMoving);
  easterEgg.update(dt, elapsed);

  easterEgg.applyShake();
  renderFrame();
  easterEgg.clearShake();
  updateSurveyPins();
}

animate();
