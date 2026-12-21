import * as THREE from 'three';
import { createMaterialLibrary } from './textures.js';
import { ColliderRegistry, finishWindowReveals, stripDetailShadows } from './archHelpers.js';
import { buildMarketHall } from './marketHall.js';
import { buildLionArchway, loadLionFigure } from './lionArch.js';
import { buildBreweryComplex, buildStablesAcrossBackLane } from './breweryComplex.js';
import { buildMalthouseAndSquare } from './malthouseAndSquare.js';
import { MARKET_HALL_LAYOUT, BREWERY_LAYOUT, LION_ARCH_LOCAL, breweryLocalToWorld } from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';
import { batchArchitecture } from './batches.js';

const yieldFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

// The live renderer and offline sky bake use exactly the same survey geometry.
export async function buildReconstruction(scene, { progressive = false, onStage = null } = {}) {
  const lionFigure = loadLionFigure();
  const report = async (msg) => {
    if (onStage) onStage(msg);
    if (progressive && typeof requestAnimationFrame === 'function') await yieldFrame();
  };

  // Build Shared Procedural PBR Textures & Materials
  await report('Preparing procedural materials…');
  const mats = createMaterialLibrary();
  const colliders = new ColliderRegistry();
  const allGasLights = [];

  // 1. Princes Risborough Market House (Map Ref 509) — freestanding in Market Square (reference 0.00m terrain elevation)
  await report('Building Market House & Lion Arch…');
  const marketHall = buildMarketHall(mats, colliders);
  marketHall.group.position.set(
    MARKET_HALL_LAYOUT.x,
    getTerrainHeight(MARKET_HALL_LAYOUT.x, MARKET_HALL_LAYOUT.z),
    MARKET_HALL_LAYOUT.z
  );
  marketHall.group.rotation.y = MARKET_HALL_LAYOUT.rotY;
  scene.add(marketHall.group);
  allGasLights.push(...marketHall.lights);

  // 2. Lion Brewery Plot (Map Ref 441) — Archway + Full Brewery Complex (each building seated on real 1m LiDAR slope!)
  const breweryRoot = new THREE.Group();
  breweryRoot.position.set(BREWERY_LAYOUT.x, 0, BREWERY_LAYOUT.z);
  breweryRoot.rotation.y = BREWERY_LAYOUT.rotY; // +X runs ENE straight down the brewery yard toward Back Lane!
  scene.add(breweryRoot);

  // In progressive mode, mount fallback lion immediately and hot-swap the 1.2 MB GLB once downloaded!
  const initialLion = progressive ? null : await lionFigure;
  const lionArch = buildLionArchway(mats, colliders, initialLion);
  const archWorld = breweryLocalToWorld(LION_ARCH_LOCAL.lx, LION_ARCH_LOCAL.lz);
  lionArch.group.position.set(LION_ARCH_LOCAL.lx, getTerrainHeight(archWorld.x, archWorld.z), LION_ARCH_LOCAL.lz);
  lionArch.group.rotation.y = LION_ARCH_LOCAL.rotY;
  breweryRoot.add(lionArch.group);

  await report('Building Lion Brewery & Stables…');
  const breweryComplex = buildBreweryComplex(mats, colliders);
  breweryRoot.add(breweryComplex.group);
  allGasLights.push(...breweryComplex.lights);

  // 2b. Cross-Back-Lane Brewery Stables (N), Harness Room (P) & 115ft Dray Sheds (O) — NE side of Back Lane!
  const stablesAcrossBackLane = buildStablesAcrossBackLane(mats, colliders);
  scene.add(stablesAcrossBackLane.group);
  allGasLights.push(...stablesAcrossBackLane.lights);

  // 3. Malthouse (Map Ref 443) & Surrounding Market Square, Bank, Tudor Houses & Duke Street
  await report('Building Market Square, Church Street & Malthouse…');
  const squareAndMalthouse = buildMalthouseAndSquare(mats, colliders);
  scene.add(squareAndMalthouse.group);
  allGasLights.push(...squareAndMalthouse.lights);

  // Register all world-space building colliders cleanly
  scene.updateMatrixWorld(true);
  finishWindowReveals(scene, mats);
  scene.updateMatrixWorld(true);
  marketHall.registerColliders();
  lionArch.registerColliders();
  breweryComplex.registerColliders();
  stablesAcrossBackLane.registerColliders();
  squareAndMalthouse.registerColliders();

  // Shadows only on large solids — drop glass / foliage / alpha detail casters
  stripDetailShadows(scene);

  const chimneyTopWorld = breweryComplex.getChimneyTopWorld();
  // Record all collision bounds and landmarks before combining the static meshes.
  await report('Batching town geometry…');
  batchArchitecture(scene);
  return { mats, colliders, allGasLights, marketHall, breweryRoot, lionArch, lionFigure,
    stablesAcrossBackLane, squareAndMalthouse, chimneyTopWorld };
}
