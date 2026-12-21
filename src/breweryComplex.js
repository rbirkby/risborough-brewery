import * as THREE from 'three';
import { gardenPlants } from './gardenPlants.js';
import {
  createBrickBox,
  createWindow,
  createDoor, createStoneStep, createStoneSill,
  createGableRoof,
  createChimneyStack,
  openBrickFlue,
  createDownpipe, addIronGutter,
  createGasLamp,
  setShadow,
  markDetailNoShadow,
  createPolygonPrism,
  createQuadGableRoof,
  decoratePolygonEdge,
  fitYardSteps,
  createPolygonCollider,
  placeOpeningsAlongEdges,
  evenEdgeParams,
  createTerrainPlaneGeometry,
  subdivideAndDrapeShapeGeo,
  createFoundationSkirt,
  attachWindowRecess,
  getPortalBackingMat,
  RECESSED_WINDOW_ORDER
} from './archHelpers.js';
import {
  BREWERY_PLAN_POLYS,
  BREWERY_LAYOUT,
  BREWERY_YARD_SHIFT,
  STABLES_PLAN_POLYS,
  STABLES_YARD_LAYOUT,
  LION_ARCH_LOCAL,
  breweryLocalToWorld,
  stablesLocalToWorld,
  polyCentroid
} from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';

// Cached procedural 3D Cast Brass Beer Barrel Collar ("◆ T PARSONS ◆ PRINCES RISBOROUGH")
// Shared geometries across every brewery barrel for zero per-barrel geometry allocation overhead!
const BRASS_COLLAR_CACHE = new Map();
function getBrassCollarGeos(rOut = 0.052) {
  const key = rOut.toFixed(4);
  if (BRASS_COLLAR_CACHE.has(key)) return BRASS_COLLAR_CACHE.get(key);
  const rIn = rOut * 0.613;
  const h = rOut * 0.25;
  // Smooth bevelled cast-brass annular flange profile (LatheGeometry around +Y)
  const profile = [
    new THREE.Vector2(rOut, 0.0),
    new THREE.Vector2(rOut, h * 0.45),
    new THREE.Vector2(rOut * 0.965, h * 0.84),
    new THREE.Vector2(rOut * 0.905, h),
    new THREE.Vector2(rIn * 1.11, h),
    new THREE.Vector2(rIn * 1.04, h * 0.82),
    new THREE.Vector2(rIn, h * 0.45),
    new THREE.Vector2(rIn, -h * 0.55)
  ];
  const ringGeo = new THREE.LatheGeometry(profile, 36);
  // Assign exact planar top-down UVs so the circular cast lettering ("T PARSONS / PRINCES RISBOROUGH")
  // wraps seamlessly across the crowned brass face and bevelled lips with zero seam!
  const pos = ringGeo.attributes.position;
  const uv = ringGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    uv.setXY(i, 0.5 + px / (2 * rOut), 0.5 - pz / (2 * rOut));
  }
  uv.needsUpdate = true;
  ringGeo.computeVertexNormals();

  // Deep recessed dark bore disc inside the collar throat (gives genuine shadowed tap/bung hole depth!)
  const boreGeo = new THREE.CylinderGeometry(rIn * 0.99, rIn * 0.99, h * 0.35, 24);
  boreGeo.translate(0, h * 0.08, 0);

  const pair = { ringGeo, boreGeo };
  BRASS_COLLAR_CACHE.set(key, pair);
  return pair;
}

const COLLAR_BORE_MAT = new THREE.MeshStandardMaterial({
  color: '#16110c',
  roughness: 0.94,
  metalness: 0.12
});

function createBrassBarrelCollar(mats, rOut = 0.052) {
  const cg = new THREE.Group();
  const { ringGeo, boreGeo } = getBrassCollarGeos(rOut);
  const ring = new THREE.Mesh(ringGeo, mats.brassBarrelCollar);
  ring.castShadow = true;
  ring.receiveShadow = true;
  cg.add(ring);
  const bore = new THREE.Mesh(boreGeo, COLLAR_BORE_MAT);
  cg.add(bore);
  return cg;
}

// Authentic Oak Beer Cask / Barrel (fitted with procedural T. Parsons Princes Risborough brass collars!)
export function createBeerBarrel(mats, { scale = 1.0, lying = false } = {}) {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.01, -0.44),
    new THREE.Vector2(0.24, -0.44),
    new THREE.Vector2(0.29, -0.22),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.29, 0.22),
    new THREE.Vector2(0.24, 0.44),
    new THREE.Vector2(0.01, 0.44)
  ];
  const barrelGeo = new THREE.LatheGeometry(pts, 14);
  const body = new THREE.Mesh(barrelGeo, mats.woodOak);
  g.add(body);

  for (const [hy, hr] of [[-0.36, 0.265], [-0.16, 0.308], [0.16, 0.308], [0.36, 0.265]]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(hr, 0.014, 6, 16), mats.ironDark);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    g.add(hoop);
  }

  // 1. Brass Bung-Hole (Shive) Bush Collar mounted flush on the oak bilge stave (+Z, ~7.0cm / 2.75" OD)
  if (mats.brassBarrelCollar) {
    const bilgeCollar = createBrassBarrelCollar(mats, 0.035);
    bilgeCollar.position.set(0, 0, 0.315);
    bilgeCollar.rotation.x = Math.PI / 2;
    g.add(bilgeCollar);

    // 2. Brass Tap-Hole (Keystone) Collar set into the upper/front barrel head (~5.4cm / 2.1" OD, near chime)
    const headCollar = createBrassBarrelCollar(mats, 0.027);
    headCollar.position.set(0, 0.439, 0.145);
    g.add(headCollar);
  }

  g.scale.setScalar(scale);
  if (lying) {
    g.rotation.z = Math.PI / 2;
    g.position.y = 0.32 * scale;
  } else {
    g.position.y = 0.44 * scale;
  }
  setShadow(g, true, true);
  return g;
}

// Historic Wooden Horse-Drawn Brewery Dray Cart loaded with Beer Barrels!
function createBreweryDrayCart(mats) {
  const g = new THREE.Group();
  const bed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.65), mats.woodDark);
  bed.position.set(0, 0.92, 0);
  g.add(bed);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.11, 0.10), mats.woodDark);
    rail.position.set(0, 1.16, side * 0.80);
    g.add(rail);
    for (let px = -1.4; px <= 1.4; px += 0.7) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.08), mats.woodDark);
      post.position.set(px, 1.04, side * 0.80);
      g.add(post);
    }
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.3, 6), mats.woodOak);
    shaft.rotation.z = Math.PI / 2 - 0.18;
    shaft.position.set(-2.65, 0.76, side * 0.56);
    g.add(shaft);
  }

  const makeWheel = (radius) => {
    const wg = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.055, 8, 20), mats.woodDark);
    wg.add(rim);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.045, 0.018, 6, 20), mats.ironDark);
    wg.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10), mats.ironDark);
    hub.rotation.x = Math.PI / 2;
    wg.add(hub);
    for (let s = 0; s < 10; s++) {
      const a = (s / 10) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, radius * 1.9, 6), mats.woodOak);
      spoke.rotation.z = a;
      wg.add(spoke);
    }
    return wg;
  };

  for (const side of [-1, 1]) {
    const rearW = makeWheel(0.68);
    rearW.position.set(0.95, 0.68, side * 0.92);
    g.add(rearW);
    const frontW = makeWheel(0.52);
    frontW.position.set(-1.1, 0.52, side * 0.92);
    g.add(frontW);
  }
  for (const [ax, ay] of [[0.95, 0.68], [-1.1, 0.52]]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.96, 8), mats.ironDark);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(ax, ay, 0);
    g.add(axle);
  }

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.09, 1.5), mats.woodOak);
  seat.position.set(-1.42, 1.48, 0);
  g.add(seat);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 1.5), mats.woodDark);
  dash.position.set(-1.68, 1.28, 0);
  g.add(dash);

  for (const [bx, bz] of [[-0.55, -0.36], [-0.55, 0.36], [0.45, -0.36], [0.45, 0.36], [1.22, 0.0]]) {
    const b = createBeerBarrel(mats, { scale: 0.92, lying: true });
    b.position.set(bx, 1.28, bz);
    b.rotation.y = Math.PI / 2;
    g.add(b);
  }
  const topBarrel = createBeerBarrel(mats, { scale: 0.88, lying: true });
  topBarrel.position.set(-0.05, 1.76, 0);
  topBarrel.rotation.y = Math.PI / 2;
  g.add(topBarrel);

  setShadow(g, true, true);
  return g;
}

// Helper: build a brick wall segment + optional stone coping from p0 to p1 in 2D (x, z), optionally grounded at yBase with skirtDepth!
function createWallSegment(p0, p1, height, thickness, mats, brickType = 'brickRed', hasCoping = true, colliderFlag = 'isBreweryCollider', yBase = 0, skirtDepth = 0) {
  const g = new THREE.Group();
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz);
  if (len < 0.08) return g;
  const cx = (p0[0] + p1[0]) / 2;
  const cz = (p0[1] + p1[1]) / 2;
  const rotY = Math.atan2(-dz, dx);

  const fullH = height + skirtDepth;
  const wall = createBrickBox(len + thickness * 0.4, fullH, thickness, mats, brickType);
  wall.position.set(cx, yBase - skirtDepth + fullH / 2, cz);
  wall.rotation.y = rotY;
  if (colliderFlag) wall.userData[colliderFlag] = true;
  g.add(wall);

  if (hasCoping) {
    const coping = new THREE.Mesh(new THREE.BoxGeometry(len + thickness * 0.5, 0.10, thickness + 0.08), mats.stone);
    coping.position.set(cx, yBase + height + 0.05, cz);
    coping.rotation.y = rotY;
    g.add(coping);
  }
  return g;
}

const yardPavingHeight = 0.042;
const gardenPavingHeight = 0.115;

// Helper: build an exact 4-corner trapezoidal/polygonal range block with exact fitted pitched roof, yard openings & terrain footing!
// pts = [p0, p1, p2, p3] in CW (x, z) order; gableA = [p0, p3], gableB = [p1, p2]
function buildQuadRangeBlock({
  pts,
  height,
  pitchH = 1.6,
  roofSet = 'clayTile',
  brickType = 'brickBrewery',
  yardEdgeIdx = 0, // 0 => p0->p1 (NW range), 2 => p2->p3 (SE range)
  floors = 1,
  windowStyle = 'diamond',
  windowLights = 2,
  hasDoors = true,
  doorIndex = 0,
  surfaceHeight = yardPavingHeight,
  firstWindowFloor = 0,
  overhangEave = 0.22,
  overhangGable = 0.02,
  colliderFlag = 'isBreweryCollider',
  groundFn = null,
  mats,
  label = ''
}) {
  const g = new THREE.Group();
  if (groundFn) {
    let sum = 0;
    let minY = Infinity;
    for (const [px, pz] of pts) {
      const y = groundFn(px, pz);
      sum += y;
      if (y < minY) minY = y;
    }
    const baseY = sum / (pts.length || 1);
    const skirtDepth = Math.max(0.95, (baseY - minY) + 0.55);
    g.position.y = baseY;
    g.add(createFoundationSkirt({ polyLocal: pts, depth: skirtDepth, mats, brickType }));
  }
  g.add(createPolygonPrism(pts, height, mats, brickType, 0.015));
  g.add(createQuadGableRoof({
    pA0: pts[0], pA1: pts[3],
    pB0: pts[1], pB1: pts[2],
    yBase: height,
    pitchH,
    overhangEave,
    gutterEdge: yardEdgeIdx < 0 ? 0 : yardEdgeIdx,
    overhangGable,
    roofSet,
    gableBrickType: brickType,
    mats
  }));

  if (yardEdgeIdx >= 0) {
    const p0 = pts[yardEdgeIdx];
    const p1 = pts[(yardEdgeIdx + 1) % pts.length];
    decoratePolygonEdge(g, p0, p1, {
      height, floors, windowStyle, windowLights, hasDoors, doorIndex, mats,
      groundFn, surfaceHeight, firstWindowFloor
    });
  }

  g.add(createPolygonCollider(pts, height, colliderFlag, label));
  return g;
}

// Helper: build a terrain-draped subdivided polygon mesh in 2D (x, z) space
function createFlatPolyMesh(pts, mat, y, groundFn = null, maxEdge = 3.0) {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  if (groundFn) {
    const geo = subdivideAndDrapeShapeGeo(shape, (x, z) => groundFn(x, z) + y, maxEdge, 1.0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }
  const geo = new THREE.ShapeGeometry(shape);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

// Helper: point-in-polygon test in 2D (x, z) for organic garden planting inside irregular polygons!
function pointInPolyXZ(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    const intersect = ((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// =========================================================================
// BUILDS THE COMPLETE 1899 SURVEY PLAN & 1914 VALUATION LION BREWERY COMPLEX
// 100% derived from exact digitized 1899 Peyer & Miles survey polygons!
// =========================================================================
export function buildBreweryComplex(mats, colliders) {
  const root = new THREE.Group();
  root.name = 'LionBreweryComplex';
  const lights = [];
  const P = BREWERY_PLAN_POLYS;

  // Real 1m EA LiDAR bare-earth elevation sampled in breweryRoot local (lx, lz) coordinates!
  const brewGroundY = (lx, lz) => {
    const w = breweryLocalToWorld(lx, lz);
    return getTerrainHeight(w.x, w.z);
  };
  const brewPolyGround = (pts) => {
    let sum = 0;
    let minY = Infinity;
    for (const [px, pz] of pts) {
      const y = brewGroundY(px, pz);
      sum += y;
      if (y < minY) minY = y;
    }
    const baseY = sum / (pts.length || 1);
    return { baseY, minY, skirtDepth: Math.max(0.95, (baseY - minY) + 0.55) };
  };

  // 1. Denner Hill Sarsen Stone Yard Paving draped seamlessly up the real slope toward Back Lane!
  const cobbleMat = mats.makeTiledMat(mats.sets.cobble, 21, 5.5, 0.82, 0.055).clone();
  cobbleMat.color = new THREE.Color('#d2c7b2');
  cobbleMat.polygonOffset = true;
  cobbleMat.polygonOffsetFactor = -4;
  cobbleMat.polygonOffsetUnits = -4;
  const yardEndX = P.beerStore.pts[0][0];
  const yardSpanX = Math.max(50, yardEndX - 1.0);
  const yardCx = yardSpanX * 0.5;
  const yardCz = -0.4 + BREWERY_YARD_SHIFT.z;
  const mainYardGeo = createTerrainPlaneGeometry(yardSpanX, 18.0, 48, 16, (lx, lz) => {
    const y = brewGroundY(lx, lz);
    // Keep cobbles depressed cleanly underneath the Walled Flower Garden so lawn always wins on sloped terrain!
    return pointInPolyXZ(lx, lz, P.garden.pts) ? y - 0.22 : y + yardPavingHeight;
  }, yardCx, yardCz);
  const mainYard = new THREE.Mesh(mainYardGeo, cobbleMat);
  mainYard.position.set(yardCx, 0, yardCz);
  mainYard.receiveShadow = true;
  root.add(mainYard);

  // Seamless yard-side Denner Hill cobble strip running flush up to the exterior of the Flower Garden brick wall
  // (strictly on the YARD side — zero cobbles inside the garden!) so coarse grid depression never leaves a dirt gap along the wall!
  {
    const wPts = P.garden.yardWallPts;
    const stripMat = mats.makeTiledMat(mats.sets.cobble, 0.295, 0.295, 0.82, 0.055).clone();
    stripMat.color = new THREE.Color('#d2c7b2');
    stripMat.polygonOffset = true;
    stripMat.polygonOffsetFactor = -4;
    stripMat.polygonOffsetUnits = -4;

    // Dense samples along yardWallPts + smooth mitered outward normals pointing strictly into the Brewery Yard
    const denseWall = [];
    const denseOut = [];
    const segNormals = [];
    for (let i = 0; i < wPts.length - 1; i++) {
      const dx = wPts[i + 1][0] - wPts[i][0], dz = wPts[i + 1][1] - wPts[i][1];
      const len = Math.hypot(dx, dz) || 1;
      segNormals.push([dz / len, -dx / len]);
    }
    const vertNormals = wPts.map((_, k) => {
      if (k === 0) return segNormals[0];
      if (k === wPts.length - 1) return segNormals[segNormals.length - 1];
      const nA = segNormals[k - 1], nB = segNormals[k];
      const bx = nA[0] + nB[0], bz = nA[1] + nB[1];
      const bl = Math.hypot(bx, bz) || 1;
      const ux = bx / bl, uz = bz / bl;
      const denom = Math.max(0.65, ux * nA[0] + uz * nA[1]);
      return [ux / denom, uz / denom];
    });
    const stripW = 2.6;
    for (let i = 0; i < wPts.length - 1; i++) {
      const a = wPts[i], b = wPts[i + 1];
      const nA = vertNormals[i], nB = vertNormals[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const subs = Math.max(2, Math.ceil(len / 1.2));
      for (let s = 0; s <= subs; s++) {
        if (i > 0 && s === 0) continue;
        const t = s / subs;
        const wx = a[0] + (b[0] - a[0]) * t;
        const wz = a[1] + (b[1] - a[1]) * t;
        const nx = nA[0] + (nB[0] - nA[0]) * t;
        const nz = nA[1] + (nB[1] - nA[1]) * t;
        denseWall.push([wx, wz]);
        denseOut.push([wx + nx * stripW, wz + nz * stripW]);
      }
    }

    const sPos = [];
    const sUvs = [];
    const sIdx = [];
    for (let i = 0; i < denseWall.length; i++) {
      const [ax, az] = denseWall[i];
      const [bx, bz] = denseOut[i];
      sPos.push(ax, brewGroundY(ax, az) + 0.044, az);
      sUvs.push(ax, az);
      sPos.push(bx, brewGroundY(bx, bz) + 0.044, bz);
      sUvs.push(bx, bz);
      if (i < denseWall.length - 1) {
        const a0 = i * 2, b0 = i * 2 + 1, a1 = (i + 1) * 2, b1 = (i + 1) * 2 + 1;
        // Verified upward (+Y) winding: (a0, a1, b1) & (a0, b1, b0)
        sIdx.push(a0, a1, b1, a0, b1, b0);
      }
    }
    const stripGeo = new THREE.BufferGeometry();
    stripGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    stripGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUvs, 2));
    stripGeo.setIndex(sIdx);
    stripGeo.computeVertexNormals();
    const stripMesh = new THREE.Mesh(stripGeo, stripMat);
    stripMesh.receiveShadow = true;
    root.add(stripMesh);
  }

  // Cobbled driveway threshold bridging smoothly under & behind the rotated Lion Archway into the main Brewery Yard
  {
    const apronGeo = new THREE.PlaneGeometry(4.6, 6.8, 10, 10);
    apronGeo.rotateX(-Math.PI / 2);
    const ac = Math.cos(LION_ARCH_LOCAL.rotY), as = Math.sin(LION_ARCH_LOCAL.rotY);
    const ax0 = LION_ARCH_LOCAL.lx + 1.65 * ac;
    const az0 = LION_ARCH_LOCAL.lz - 1.65 * as;
    const pos = apronGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), pz = pos.getZ(i);
      const lx = ax0 + px * ac + pz * as;
      const lz = az0 - px * as + pz * ac;
      const yBase = brewGroundY(lx, lz);
      const yOff = pointInPolyXZ(lx, lz, P.garden.pts) ? -0.22 : 0.044;
      pos.setXYZ(i, lx, yBase + yOff, lz);
    }
    pos.needsUpdate = true;
    apronGeo.computeVertexNormals();
    const archApron = new THREE.Mesh(apronGeo, mats.makeTiledMat(mats.sets.cobble, 1.4, 2.0, 0.82, 0.055));
    archApron.receiveShadow = true;
    root.add(archApron);
  }

  // Central drainage grates running down the yard toward Back Lane
  for (let gx = 6; gx < yardEndX - 2.0; gx += 10) {
    const grx = gx;
    const grz = -1.2 - 0.03 * gx;
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.45), mats.ironDark);
    grate.position.set(grx, brewGroundY(grx, grz) + 0.056, grz);
    root.add(grate);
  }

  // Authentic 3D Georgian/Victorian vertical sliding sash window helper for Manager's Residence & Kitchen Wing:
  // Features recessed box-sash casing (7.5 cm inset behind brick reveal), stepped upper & lower sliding sashes,
  // bold overlapping meeting rail, sash horns, fine astragal glazing bars & proud stone sill!
  const residenceCurtainMat = (mats.windowCurtainVariants && mats.windowCurtainVariants[1]) || mats.windowCurtainBacking;
  const createTrueSashWindow = ({
    w = 1.24,
    h = 1.56,
    cols = 3,
    rowsPerSash = 2,
    hasCurtains = false,
    hasBlinds = false,
    hasWhiteSill = true,
    hasBrickLintel = false,
    skipRecess = false,
    zOffset = 0
  }) => {
    const g = new THREE.Group();
    const frameT = 0.070;
    const depth = 0.024;
    const frameZ = -0.052 + zOffset;
    const addRec = (mesh) => {
      mesh.renderOrder = RECESSED_WINDOW_ORDER;
      g.add(mesh);
      return mesh;
    };

    // Stencil-portal recessed brick reveal & interior / curtain backing
    const innerW = w - frameT * 2;
    const innerH = h - frameT * 2;
    let seatFrame;
    if (!skipRecess) {
      seatFrame = attachWindowRecess(g, {
        w,
        h,
        backingMat: hasCurtains ? (residenceCurtainMat || mats.windowInteriorBacking) : mats.windowInteriorBacking,
        apertureZ: 0.002,
      });
    }

    // Recessed painted wooden box-sash casing
    const topC = addRec(new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, frameT, depth), mats.whitePaint));
    topC.position.set(0, h / 2 - frameT / 2, frameZ);
    const botC = addRec(new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, frameT, depth), mats.whitePaint));
    botC.position.set(0, -h / 2 + frameT / 2, frameZ);
    for (const side of [-1, 1]) {
      const sideC = addRec(new THREE.Mesh(new THREE.BoxGeometry(frameT, h, depth), mats.whitePaint));
      sideC.position.set(side * (w / 2 - frameT / 2), 0, frameZ);
    }

    // Optional subtle Venetian blind slats behind glass (matches rear upper-left photo window!)
    if (hasBlinds) {
      const slatCount = Math.max(8, Math.round(innerH / 0.11));
      for (let i = 0; i < slatCount; i++) {
        const sy = -innerH / 2 + 0.06 + (i / (slatCount - 1)) * (innerH - 0.12);
        const slat = addRec(new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.06, 0.022, 0.006), mats.whitePaint));
        slat.position.set(0, sy, frameZ - 0.028);
      }
    }

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), mats.windowGlassSash);
    glass.position.set(0, 0, frameZ - 0.020);
    g.add(glass);

    // Recessed stepped Upper & Lower wooden sliding sashes tucked inside the brickwork reveal
    const sashH = innerH / 2 + 0.025;
    const stileT = 0.036;
    const buildSashLeaf = (yCenter, zPos, isUpper) => {
      const sg = new THREE.Group();
      sg.position.set(0, yCenter, zPos);
      const addPart = (mesh) => {
        mesh.renderOrder = RECESSED_WINDOW_ORDER;
        sg.add(mesh);
        return mesh;
      };
      for (const side of [-1, 1]) {
        const stile = addPart(new THREE.Mesh(new THREE.BoxGeometry(stileT, sashH, 0.012), mats.whitePaint));
        stile.position.set(side * (innerW / 2 - stileT / 2), 0, 0);
        if (isUpper) {
          const horn = addPart(new THREE.Mesh(new THREE.BoxGeometry(stileT * 0.9, 0.052, 0.012), mats.whitePaint));
          horn.position.set(side * (innerW / 2 - stileT / 2), -sashH / 2 - 0.022, 0);
        }
      }
      const topRail = addPart(new THREE.Mesh(new THREE.BoxGeometry(innerW, isUpper ? 0.040 : 0.046, 0.014), mats.whitePaint));
      topRail.position.set(0, sashH / 2 - 0.020, 0);
      const botRail = addPart(new THREE.Mesh(new THREE.BoxGeometry(innerW, isUpper ? 0.050 : 0.048, 0.014), mats.whitePaint));
      botRail.position.set(0, -sashH / 2 + 0.022, 0);

      const clearW = innerW - stileT * 2;
      const clearH = sashH - 0.08;
      for (let c = 1; c < cols; c++) {
        const vx = -clearW / 2 + (c / cols) * clearW;
        const vBar = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.020, clearH, 0.010), mats.whitePaint));
        vBar.position.set(vx, 0, 0.001);
      }
      for (let r = 1; r < rowsPerSash; r++) {
        const hy = -clearH / 2 + (r / rowsPerSash) * clearH;
        const hBar = addPart(new THREE.Mesh(new THREE.BoxGeometry(clearW, 0.018, 0.010), mats.whitePaint));
        hBar.position.set(0, hy, 0.001);
      }
      g.add(sg);
    };

    buildSashLeaf(innerH / 4, frameZ - 0.004, true);
    buildSashLeaf(-innerH / 4, frameZ - 0.012, false);
    seatFrame?.(-.040);

    // Deep weathered stone window cill extending beneath the recessed sash frame
    if (hasWhiteSill) {
      const sill = createStoneSill(w + 0.20, 0.095, 0.26, mats, { alignOut: 0.10 });
      sill.position.set(0, -h / 2 - 0.045, -0.030);
      g.add(sill);
    }
    if (hasBrickLintel) {
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.22, 0.020), mats.brickWarm);
      lintel.position.set(0, h / 2 + 0.11, -0.024);
      g.add(lintel);
    }

    markDetailNoShadow(g);
    return g;
  };

  // 2. MANAGER'S RESIDENCE (Exact rotated 1899 Plan footprint + real Princes Risborough Market Place facade!)
  //    Ridge runs North-South (gable faces South toward Lion Archway & Flower Garden; eaves face Market Place -X);
  //    Ground floor flat front: 2 tall 2-over-2 sashes + round-arched door with two stone steps (no bay);
  //    1st floor: two lofty Victorian scalloped ogee-arched windows; 2nd floor: shorter Georgian sashes under eaves.
  {
    const rp = P.residence.pts;
    const [cx, cz] = polyCentroid(rp);
    // p1->p0 runs from Market Place into Yard (+local X); p2->p1 runs from North to South (+local Z)
    const dx = rp[0][0] - rp[1][0];
    const dz = rp[0][1] - rp[1][1];
    const w = Math.hypot(dx, dz);
    const d = Math.hypot(rp[1][0] - rp[2][0], rp[1][1] - rp[2][1]);
    const h = P.residence.h;
    const rotY = Math.atan2(-dz, dx);

    const bh = new THREE.Group();
    bh.position.set(cx, 0, cz);
    bh.rotation.y = rotY;

    const body = createBrickBox(w, h, d, mats, 'brickRed');
    body.position.set(0, h / 2, 0);
    body.userData.isBreweryCollider = true;
    body.userData.label = "Manager's Residence";
    bh.add(body);

    // Half-hipped (jerkinhead) Georgian slate roof: rises to a full central ridge between the two chimney stacks,
    // with both gable ends flattened/clipped off across the chimney width (matching the archival photo!).
    const pitchH = 3.10;
    const overhangX = 0.34;
    const overhangZ = 0.14;
    const halfW = w / 2 + overhangX;
    const halfL = d / 2 + overhangZ;
    const flatHalfW = 0.82; // 1.64m flat top across each gable end matching the 3-pot chimney width
    const flatH = pitchH * (1 - flatHalfW / halfW); // exact height where main roof slope meets flatHalfW (~2.55m)
    const hipRun = 0.90; // half-hip slope back from each gable end up to the central ridge
    const ridgeHalfL = halfL - hipRun;
    {
      const roof = new THREE.Group();
      const slopeRun = halfW - flatHalfW;
      const slopeLen = Math.hypot(slopeRun, flatH);
      const slopeAng = Math.atan2(flatH, slopeRun);
      const tileThick = 0.008; // 8 mm Welsh slate

      // Build watertight 8 mm thick planar slate roof slab from CCW 3D polygon vertices
      const slateMat = mats.makeTiledMat(mats.sets.slateTile, 0.46, 0.50, 0.72, tileThick);
      const addSlateSlab = (pts, uAxis, vAxis) => {
        const vecs = pts.map((p) => new THREE.Vector3(...p));
        const e1 = new THREE.Vector3().subVectors(vecs[1], vecs[0]);
        const e2 = new THREE.Vector3().subVectors(vecs[2], vecs[0]);
        const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
        const topPts = vecs.map((v) => v.clone().addScaledVector(n, tileThick));
        const botPts = vecs;
        const pos = [], uvs = [];
        const pushTri = (a, b, c) => {
          for (const p of [a, b, c]) {
            pos.push(p.x, p.y, p.z);
            uvs.push(p.dot(uAxis), p.dot(vAxis));
          }
        };
        const count = vecs.length;
        // Top & bottom faces
        for (let i = 1; i < count - 1; i++) {
          pushTri(topPts[0], topPts[i], topPts[i + 1]);
          pushTri(botPts[0], botPts[i + 1], botPts[i]);
        }
        // Thin perimeter edge skirt (8 mm)
        for (let i = 0; i < count; i++) {
          const j = (i + 1) % count;
          pushTri(botPts[i], botPts[j], topPts[j]);
          pushTri(botPts[i], topPts[j], topPts[i]);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, slateMat);
        roof.add(mesh);
      };

      // West (-X) & East (+X) main slate roof planes (6-vertex convex hexagons meeting cleanly at the central ridge)
      const westUp = new THREE.Vector3(Math.cos(slopeAng), Math.sin(slopeAng), 0);
      addSlateSlab([
        [-halfW, 0, -halfL],
        [-halfW, 0,  halfL],
        [-flatHalfW, flatH,  halfL],
        [0, pitchH,  ridgeHalfL],
        [0, pitchH, -ridgeHalfL],
        [-flatHalfW, flatH, -halfL]
      ], new THREE.Vector3(0, 0, 1), westUp);

      const eastUp = new THREE.Vector3(-Math.cos(slopeAng), Math.sin(slopeAng), 0);
      addSlateSlab([
        [ halfW, 0,  halfL],
        [ halfW, 0, -halfL],
        [ flatHalfW, flatH, -halfL],
        [0, pitchH, -ridgeHalfL],
        [0, pitchH,  ridgeHalfL],
        [ flatHalfW, flatH,  halfL]
      ], new THREE.Vector3(0, 0, -1), eastUp);

      // South (+Z) & North (-Z) half-hip (jerkinhead) slate triangles sloping up from the flat gable ends to the ridge
      const hipAng = Math.atan2(pitchH - flatH, hipRun);
      addSlateSlab([
        [-flatHalfW, flatH,  halfL],
        [ flatHalfW, flatH,  halfL],
        [0, pitchH,  ridgeHalfL]
      ], new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, Math.sin(hipAng), -Math.cos(hipAng)));

      addSlateSlab([
        [ flatHalfW, flatH, -halfL],
        [-flatHalfW, flatH, -halfL],
        [0, pitchH, -ridgeHalfL]
      ], new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, Math.sin(hipAng), Math.cos(hipAng)));

      // Central dark ridge tiles between the North & South chimney stacks
      const ridge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, ridgeHalfL * 2 + 0.06, 6),
        mats.ironDark
      );
      ridge.rotation.x = Math.PI / 2;
      ridge.position.set(0, pitchH + 0.025, 0);
      roof.add(ridge);

      // Slim hip ridge rolls along all four half-hip seams
      for (const sz of [-1, 1]) {
        const apex = new THREE.Vector3(0, pitchH + 0.015, sz * ridgeHalfL);
        for (const sx of [-1, 1]) {
          const corner = new THREE.Vector3(sx * flatHalfW, flatH + 0.015, sz * halfL);
          const dir = new THREE.Vector3().subVectors(corner, apex);
          const hipRoll = new THREE.Mesh(
            new THREE.CylinderGeometry(0.044, 0.044, dir.length() + 0.02, 6),
            mats.ironDark
          );
          hipRoll.position.copy(apex).addScaledVector(dir, 0.5);
          hipRoll.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
          roof.add(hipRoll);
        }
      }

      // Flat-topped trapezoidal red-brick gable walls (watertight beneath the slopes and half-hipped ends)
      const gw = Math.max(0.2, w - 0.03);
      const gl = Math.max(0.1, d - 0.03);
      const gh = Math.max(0.1, flatH - 0.015);
      const eaveWallY = Math.max(0.01, pitchH * (1 - (gw / 2) / halfW) - 0.012);
      const trapShape = new THREE.Shape();
      trapShape.moveTo(-gw / 2, 0.005);
      trapShape.lineTo(gw / 2, 0.005);
      trapShape.lineTo(gw / 2, eaveWallY);
      trapShape.lineTo(flatHalfW, gh);
      trapShape.lineTo(-flatHalfW, gh);
      trapShape.lineTo(-gw / 2, eaveWallY);
      trapShape.closePath();

      const gableMat = mats.makeScaledBrick(mats.sets.brickRed, 0.45, 0.45);
      const gableGeo = new THREE.ExtrudeGeometry(trapShape, { depth: gl, bevelEnabled: false });
      gableGeo.translate(0, 0, -gl / 2);
      roof.add(new THREE.Mesh(gableGeo, gableMat));

      // Horizontal soffit boards neatly closing the flat half-hipped overhang at both South & North gable tops
      for (const sz of [-1, 1]) {
        const soffit = new THREE.Mesh(
          new THREE.BoxGeometry(flatHalfW * 2 + 0.06, 0.06, overhangZ + 0.14),
          mats.ironDark
        );
        soffit.position.set(0, flatH - 0.02, sz * (d / 2 + overhangZ / 2 - 0.04));
        roof.add(soffit);
      }

      setShadow(roof, true, true);
      roof.position.set(0, h, 0);
      bh.add(roof);

      // Crisp white-painted timber verge bargeboards along the South (+Z) gable slopes + flat horizontal top return
      for (const side of [-1, 1]) {
        const barge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.04, 0.16, 0.06), mats.whitePaint);
        barge.position.set(side * (flatHalfW + slopeRun / 2), h + flatH / 2 - 0.02, halfL);
        barge.rotation.z = -side * slopeAng;
        bh.add(barge);
      }
      const flatBarge = new THREE.Mesh(new THREE.BoxGeometry(flatHalfW * 2 + 0.10, 0.15, 0.06), mats.whitePaint);
      flatBarge.position.set(0, h + flatH - 0.055, halfL);
      bh.add(flatBarge);
      // Dark fascia board & half-round cast-iron eaves gutter along Market Place (-X) front
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, d + 0.30), mats.ironDark);
      fascia.position.set(-w / 2 - 0.30, h - 0.04, 0);
      bh.add(fascia);
      addIronGutter(bh,mats,[-(w/2+.40),h-.025,-d/2-.14],[-(w/2+.40),h-.025,d/2+.14]);

      // Black rainwater downpipe & two wrought-iron wall tie patress plates on the North (-Z) corner of Market Place face
      const frontPipe = createDownpipe(h-.025, mats, .32);
      frontPipe.position.set(-w / 2 - 0.08, 0, -d / 2 + 0.12);
      frontPipe.rotation.y = -Math.PI / 2;
      bh.add(frontPipe);
      for (const py of [3.55, 6.20]) {
        const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 10), mats.ironDark);
        tie.rotation.z = Math.PI / 2;
        tie.position.set(-w / 2 - 0.02, py, -d / 2 + 0.38);
        bh.add(tie);
      }

      // Rear (+X, Yard-facing) dark timber fascia board & cast-iron half-round eaves gutter (matching photo!)
      const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, d + 0.30), mats.ironDark);
      rearFascia.position.set(w / 2 + 0.30, h - 0.04, 0);
      bh.add(rearFascia);
      addIronGutter(bh,mats,[(w/2+.40),h-.025,-d/2-.14],[(w/2+.40),h-.025,d/2+.14]);
    }

    // Authentic Corbelled Red-Brick Chimney Stacks at BOTH North (-Z) & South/Arch-Side (+Z) half-hipped ridge ends!
    const northChimney = createChimneyStack({ w: 1.38, d: 0.84, h: 1.52, pots: 3, mats, embed: 0.70 });
    northChimney.position.set(0.0, h + flatH, -d / 2 + 0.54);
    bh.add(northChimney);

    // Prominent Arch-Side (South +Z) Half-Hipped Gable Chimney Stack with 3 Terracotta Pots (exact match to archival photo!)
    // Tucked behind the South gable brick face (d/2 - 0.015) so the embedded flue shaft stays inside the attic.
    const southChimney = createChimneyStack({ w: 1.44, d: 0.86, h: 1.52, pots: 3, mats, embed: 0.70 });
    southChimney.position.set(0.0, h + flatH, d / 2 - 0.52);
    bh.add(southChimney);

    // Helper: Lofty Victorian 1st-Floor Sliding Sash Window with Signature White-Painted Scalloped Ogee-Arch Surround & Red-Brick Soldier Arch!
    const createScallopedFirstFloorWindow = (winW, winH) => {
      const wg = new THREE.Group();
      const outerW = winW + 0.18;
      const outerH = winH + 0.16;
      const hw = outerW / 2, hh = outerH / 2;

      // Single recessed stencil-portal aperture spanning the scalloped surround & sash behind it
      const seatFrame = attachWindowRecess(wg, {
        w: outerW,
        h: outerH,
        backingMat: residenceCurtainMat || mats.windowInteriorBacking,
        apertureZ: 0.002,
      });

      // True 3D 6-over-6 vertical sliding sash seated cleanly deeper inside the recess behind the scalloped ogee surround!
      const sashCore = createTrueSashWindow({
        w: winW,
        h: winH,
        cols: 3,
        rowsPerSash: 2,
        hasCurtains: true,
        hasWhiteSill: false,
        skipRecess: true,
        zOffset: -0.016
      });
      wg.add(sashCore);

      // Signature Extruded White-Painted Victorian Scalloped / Ogee-Arched Timber Canopy Surround (inset 7.5 cm behind brick face!)
      const jamb = 0.11;
      const sShape = new THREE.Shape();
      // Outer rectangle
      sShape.moveTo(-hw, -hh);
      sShape.lineTo(hw, -hh);
      sShape.lineTo(hw, hh);
      sShape.lineTo(-hw, hh);
      sShape.closePath();

      // Inner scalloped / ogee-arched cutout hole matching Princes Risborough Manager's Residence!
      const ihw = hw - jamb;
      const hole = new THREE.Path();
      hole.moveTo(-ihw, -hh + 0.08);
      hole.lineTo(ihw, -hh + 0.08);
      // Right jamb rising up to graceful inward-curving ogee bracket corner
      hole.lineTo(ihw, hh - 0.56);
      hole.bezierCurveTo(ihw, hh - 0.34, ihw - 0.08, hh - 0.24, ihw - 0.22, hh - 0.20);
      // 3 delicate scalloped pendant curves across the top arch soffit!
      hole.quadraticCurveTo(ihw - 0.36, hh - 0.26, ihw * 0.34, hh - 0.18);
      hole.quadraticCurveTo(0, hh - 0.26, -ihw * 0.34, hh - 0.18);
      hole.quadraticCurveTo(-ihw + 0.36, hh - 0.26, -ihw + 0.22, hh - 0.20);
      // Left ogee bracket curve descending back to left jamb
      hole.bezierCurveTo(-ihw + 0.08, hh - 0.24, -ihw, hh - 0.34, -ihw, hh - 0.56);
      hole.closePath();
      sShape.holes.push(hole);

      const surGeo = new THREE.ExtrudeGeometry(sShape, { depth: 0.020, bevelEnabled: false, curveSegments: 10 });
      const surround = new THREE.Mesh(surGeo, mats.whitePaint);
      surround.position.z = -0.060;
      surround.renderOrder = RECESSED_WINDOW_ORDER;
      wg.add(surround);
      seatFrame(-.040);

      // Deep weathered stone window cill extending beneath the scalloped surround & sash
      const sill = createStoneSill(outerW + 0.14, 0.095, 0.26, mats, { alignOut: 0.105 });
      sill.position.set(0, -hh - 0.045, -0.025);
      wg.add(sill);

      // Flush flat splayed gauged red-brick soldier arch lintel directly above the header
      const brickArch = new THREE.Mesh(new THREE.BoxGeometry(outerW + 0.22, 0.24, 0.020), mats.brickWarm);
      brickArch.position.set(0, hh + 0.14, -0.024);
      wg.add(brickArch);

      markDetailNoShadow(wg);
      return wg;
    };

    // Helper: Shorter 2nd-Floor Georgian 6-over-6 Sliding Sash Window (white painted sill, stepped sashes & curtains!)
    const createUpperGeorgianWindow = (winW, winH) => createTrueSashWindow({
      w: winW,
      h: winH,
      cols: 3,
      rowsPerSash: 2,
      hasCurtains: true,
      hasWhiteSill: true,
      hasBrickLintel: true
    });

    // GROUND FLOOR Market Place (-X): flat brick frontage — 2 tall 2-over-2 sliding sashes + round-arched door with stone steps
    {
      const frontX = -w / 2 - 0.02;
      const plinthH = 0.40;
      const plinth = createBrickBox(0.20, plinthH, d + 0.10, mats, 'brickRed');
      plinth.position.set(-w / 2 - 0.08, plinthH / 2, 0);
      bh.add(plinth);

      const gWinW = 1.04;
      const gWinH = 1.68;
      const gWinY = plinthH + 0.16 + gWinH / 2;
      for (const wz of [-2.15, -0.05]) {
        const gw = createTrueSashWindow({
          w: gWinW, h: gWinH, cols: 2, rowsPerSash: 1, hasCurtains: false, hasWhiteSill: true, hasBrickLintel: true
        });
        gw.rotation.y = -Math.PI / 2;
        gw.position.set(frontX, gWinY, wz);
        bh.add(gw);
      }

      // Round-arched front door near the Lion Arch / south corner, raised on two stone steps.
      // The opening itself is semicircular: paneled leaf up to the springing line, dark lunette in the arch.
      const doorW = 0.98;
      const springH = 1.88;
      const archR = doorW / 2 + 0.04;
      const doorZ = 2.35;
      const stepTotal = 0.34;
      const doorGroup = new THREE.Group();
      doorGroup.position.set(frontX, stepTotal, doorZ);
      doorGroup.rotation.y = -Math.PI / 2;

      const leaf = createDoor({
        w: doorW,
        h: springH,
        mats,
        hasFanlight: false,
        hasStep: false,
        hasHeadFrame: false,
        doorMat: mats.woodDark
      });
      doorGroup.add(leaf);

      // Dark recessed lunette — the arched head of the doorway
      const lunette = new THREE.Shape();
      lunette.absarc(0, 0, archR - 0.02, 0, Math.PI, false);
      lunette.lineTo(-(archR - 0.02), 0);
      const lunetteMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(lunette, { depth: 0.07, bevelEnabled: false, curveSegments: 20 }),
        mats.woodDark
      );
      lunetteMesh.position.set(0, springH, 0.03);
      doorGroup.add(lunetteMesh);

      // Gauged brick arch ring, proud of the wall, springing from the jambs
      const archRing = new THREE.Shape();
      archRing.absarc(0, 0, archR + 0.26, Math.PI, 0, true);
      archRing.absarc(0, 0, archR - 0.02, 0, Math.PI, false);
      const archMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(archRing, { depth: 0.18, bevelEnabled: false, curveSegments: 20 }),
        mats.brickWarm
      );
      archMesh.position.set(0, springH, -0.02);
      doorGroup.add(archMesh);

      // Rounded archivolt so the curve reads clearly from the street
      const archivolt = new THREE.Mesh(
        new THREE.TorusGeometry(archR + 0.10, 0.075, 8, 28, Math.PI),
        mats.brickWarm
      );
      archivolt.position.set(0, springH, 0.16);
      doorGroup.add(archivolt);

      bh.add(doorGroup);

      // Two pale stone steps: wider bottom tread, narrower upper tread up to the threshold
      const botStep = createStoneStep(doorW + 0.58, .17, 0.62, mats);
      botStep.rotation.y = -Math.PI/2;
      botStep.position.set(-w / 2 - 0.34, 0.085, doorZ);
      bh.add(botStep);
      const topStep = createStoneStep(doorW + 0.28, .17, 0.42, mats);
      topStep.rotation.y = -Math.PI/2;
      topStep.position.set(-w / 2 - 0.22, 0.255, doorZ);
      bh.add(topStep);
    }

    // Market Place (-X) 1ST FLOOR: Two lofty Victorian scalloped ogee-arched Drawing Room windows!
    for (const wz of [-1.75, 1.45]) {
      const f1Win = createScallopedFirstFloorWindow(1.56, 2.18);
      f1Win.rotation.y = -Math.PI / 2;
      f1Win.position.set(-w / 2 - 0.02, 4.48, wz);
      bh.add(f1Win);
    }

    // Market Place (-X) 2ND FLOOR: Two shorter, square-ish white Georgian sash windows under the eaves!
    for (const wz of [-1.75, 1.45]) {
      const f2Win = createUpperGeorgianWindow(1.38, 1.46);
      f2Win.rotation.y = -Math.PI / 2;
      f2Win.position.set(-w / 2 - 0.02, 7.12, wz);
      bh.add(f2Win);
    }

    // SOUTH GABLE SIDE WALL (+Z, Arch-Side) — Full-Length Projecting 1st-Floor Balcony & Glazed Veranda (per 1914 Photo & Sale Catalogue!)
    {
      const bal = new THREE.Group();
      const bW = w - 1.15; // spans ~7.45m right across the South gable wall overlooking the curved wall, Arch & Flower Garden!
      const bD = 1.24;
      const bY = 3.48;
      const wallH = 1.78;
      bal.position.set(0.05, bY, d / 2 + bD / 2);

      // Solid stone/timber cantilevered balcony floor deck + wrought-iron support brackets
      const deck = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.14, 0.16, bD + 0.08), mats.stone);
      bal.add(deck);
      const bracketCount = 5;
      for (let i = 0; i < bracketCount; i++) {
        const bx = -bW / 2 + 0.35 + (i / (bracketCount - 1)) * (bW - 0.70);
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.58, bD * 0.82), mats.ironDark);
        bracket.position.set(bx, -0.34, -0.06);
        bal.add(bracket);
      }

      // Lower painted dado/balustrade base & wrought-iron front railing along the full balcony!
      const dadoH = 0.72;
      const dadoFront = new THREE.Mesh(new THREE.BoxGeometry(bW, dadoH, 0.08), mats.whitePaint);
      dadoFront.position.set(0, dadoH / 2 + 0.08, bD / 2 - 0.04);
      bal.add(dadoFront);
      for (const sx of [-bW / 2 + 0.04, bW / 2 - 0.04]) {
        const dadoSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, dadoH, bD), mats.whitePaint);
        dadoSide.position.set(sx, dadoH / 2 + 0.08, 0);
        bal.add(dadoSide);
      }

      // Decorative wrought-iron balcony balustrade railing mounted just outside the front sill
      const railH = 0.86;
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.10, 0.045, 0.045), mats.ironDark);
      railTop.position.set(0, railH, bD / 2 + 0.03);
      bal.add(railTop);
      for (let rx = -bW / 2; rx <= bW / 2 + 0.01; rx += 0.24) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, railH, 6), mats.ironDark);
        bar.position.set(rx, railH / 2, bD / 2 + 0.03);
        bal.add(bar);
      }

      // Multi-pane White-Framed Glazed Veranda Windows spanning the full balcony front & both ends!
      const glassH = wallH - dadoH;
      const glassY = dadoH + 0.08 + glassH / 2;
      const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(bW - 0.14, glassH - 0.06), mats.windowGlassSash);
      frontGlass.position.set(0, glassY, bD / 2 - 0.03);
      bal.add(frontGlass);
      for (const sx of [-bW / 2 + 0.03, bW / 2 - 0.03]) {
        const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(bD - 0.12, glassH - 0.06), mats.windowGlassSash);
        sideGlass.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
        sideGlass.position.set(sx, glassY, 0);
        bal.add(sideGlass);
      }

      // White timber corner posts, intermediate mullions, middle transom & eaves cornice rail
      const mullions = 8;
      for (let i = 0; i <= mullions; i++) {
        const mx = -bW / 2 + (i / mullions) * bW;
        const postW = (i === 0 || i === mullions || i === 4) ? 0.10 : 0.06;
        const post = new THREE.Mesh(new THREE.BoxGeometry(postW, wallH + 0.04, 0.09), mats.whitePaint);
        post.position.set(mx, wallH / 2 + 0.08, bD / 2 - 0.02);
        bal.add(post);
      }
      const eavesBeam = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.16, 0.10, 0.12), mats.whitePaint);
      eavesBeam.position.set(0, wallH + 0.09, bD / 2);
      bal.add(eavesBeam);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.04, 0.06, 0.09), mats.whitePaint);
      midRail.position.set(0, dadoH + 0.08, bD / 2 - 0.01);
      bal.add(midRail);

      // Iconic Sloped Glazed Edwardian Conservatory / Veranda Roof with Crisp White Glazing Bars (exact 1914 photo!)
      const roofRise = 0.56;
      const slopeLen = Math.hypot(bD + 0.12, roofRise);
      const slopeAng = Math.atan2(roofRise, bD + 0.12);
      const roofGlassMat = new THREE.MeshStandardMaterial({
        color: '#9ec0d6',
        roughness: 0.08,
        metalness: 0.24,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const roofGlass = new THREE.Mesh(new THREE.PlaneGeometry(bW + 0.06, slopeLen), roofGlassMat);
      roofGlass.position.set(0, wallH + 0.10 + roofRise / 2, 0.02);
      roofGlass.rotation.x = -Math.PI / 2 + slopeAng;
      bal.add(roofGlass);

      // Closely-spaced white timber roof glazing bars running down the sloped skylight!
      const barCount = Math.floor(bW / 0.28);
      for (let i = 0; i <= barCount; i++) {
        const bx = -bW / 2 + (i / barCount) * bW;
        const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.055, slopeLen + 0.04), mats.whitePaint);
        rBar.position.set(bx, wallH + 0.11 + roofRise / 2, 0.02);
        rBar.rotation.x = slopeAng;
        bal.add(rBar);
      }
      // Top wall flashing beam along the brick gable wall
      const flashBeam = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.14, 0.09, 0.10), mats.whitePaint);
      flashBeam.position.set(0, wallH + 0.10 + roofRise, -bD / 2 + 0.04);
      bal.add(flashBeam);

      // Tall Georgian 6-over-6 sliding sash window/door opening from 1st-floor Drawing Room onto the balcony
      const balDoor = createTrueSashWindow({ w: 1.42, h: 2.02, cols: 3, rowsPerSash: 2, hasCurtains: true, hasWhiteSill: false });
      balDoor.position.set(-bW * 0.25, 1.08, -bD / 2 + 0.02);
      bal.add(balDoor);

      bh.add(bal);
    }

    // REAR (+X, BREWERY YARD) ELEVATION — Weathered yellow-buff Gault/stock brickwork, authentic sliding sash windows,
    // twin black cast-iron soil/vent stacks piercing the lower slate roof & far-left corner downpipe (exact match to photo!)
    {
      const rearX = w / 2 + 0.015;
      const yellowBrickMat = mats.makeScaledBrick(mats.sets.brickSilverGrey, d / 2.3, h / 2.3, 0.91).clone();
      yellowBrickMat.userData.finish = 'brickBuff';
      yellowBrickMat.color = new THREE.Color('#c8ba89');
      const rearBrickFace = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, d - 0.06), yellowBrickMat);
      rearBrickFace.position.set(rearX, h / 2, 0);
      rearBrickFace.castShadow = true;
      rearBrickFace.receiveShadow = true;
      bh.add(rearBrickFace);

      // Slightly brighter warm-buff brick infill patch directly below the smaller right upper window
      const patchMat = yellowBrickMat.clone();
      patchMat.color = new THREE.Color('#d8c484');
      const buffPatch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.95, 1.48), patchMat);
      buffPatch.position.set(rearX + 0.012, 6.18, -1.15);
      // Use the wall's UV frame so the mortar courses continue across the repair.
      const { position, uv } = buffPatch.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        uv.setXY(i, 0.5 - (position.getZ(i) + buffPatch.position.z) / (d - 0.06),
          (position.getY(i) + buffPatch.position.y) / h);
      }
      bh.add(buffPatch);

      // Left-center 2nd-floor tall white 6-over-6 Georgian sliding sash window (z = +2.25, y = 6.96) with Venetian blind slats!
      const leftUpW = 1.34, leftUpH = 1.72, leftZ = 2.25, leftUpY = 6.96;
      const rearUpLeft = createTrueSashWindow({
        w: leftUpW, h: leftUpH, cols: 3, rowsPerSash: 2, hasCurtains: true, hasBlinds: true, hasWhiteSill: true
      });
      rearUpLeft.rotation.y = Math.PI / 2;
      rearUpLeft.position.set(rearX + 0.02, leftUpY, leftZ);
      bh.add(rearUpLeft);

      // Left-center 1st-floor matching white 6-over-6 sliding sash window directly underneath (z = +2.25, y = 4.32)
      const rearMidLeft = createTrueSashWindow({
        w: 1.34, h: 1.56, cols: 3, rowsPerSash: 2, hasCurtains: true, hasWhiteSill: true
      });
      rearMidLeft.rotation.y = Math.PI / 2;
      rearMidLeft.position.set(rearX + 0.02, 4.32, leftZ);
      bh.add(rearMidLeft);

      // Right-center 2nd-floor shorter square-ish white 2-over-2 sliding sash window (z = -1.15, y = 7.22) sitting cleanly above residenceWing's gable!
      const rtW = 1.26, rtH = 1.12, rtZ = -1.15, rtY = 7.22;
      const rearUpRight = createTrueSashWindow({
        w: rtW, h: rtH, cols: 2, rowsPerSash: 1, hasCurtains: false, hasWhiteSill: true
      });
      rearUpRight.rotation.y = Math.PI / 2;
      rearUpRight.position.set(rearX + 0.02, rtY, rtZ);
      bh.add(rearUpRight);

      // Far-left (South +Z) corner black rainwater downpipe
      const rearCornerPipe = createDownpipe(h-.025, mats, .32);
      rearCornerPipe.position.set(rearX + 0.09, 0, d / 2 - 0.14);
      rearCornerPipe.rotation.y = Math.PI / 2;
      bh.add(rearCornerPipe);

      // Twin black cast-iron vertical soil/vent stacks running up the center of the rear wall & piercing through the lower slate roof!
      const pipeL_Z = 1.18;
      const pipeR_Z = -0.32;
      const roofPierceX = w / 2 - 0.28;
      const roofSlopeY = h + pitchH * (1 - Math.abs(roofPierceX) / halfW);

      // Left-center full-height soil stack + cast-iron collar rings + tall black roof vent pipe!
      const stackL = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, h - 0.04, 10), mats.ironDark);
      stackL.position.set(rearX + 0.09, (h - 0.04) / 2, pipeL_Z);
      bh.add(stackL);
      for (const cy of [4.85, 5.75, 7.10]) {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.10, 10), mats.ironDark);
        collar.position.set(rearX + 0.09, cy, pipeL_Z);
        bh.add(collar);
      }
      const ventL = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.72, 10), mats.ironDark);
      ventL.position.set(roofPierceX, roofSlopeY + 0.34, pipeL_Z);
      bh.add(ventL);
      const flashL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.08, 10), mats.ironDark);
      flashL.position.set(roofPierceX, roofSlopeY + 0.02, pipeL_Z);
      bh.add(flashL);

      // Right-center upper soil stack dropping to y = 5.65, elbowing diagonally down-left into left stack + shorter roof vent stub!
      const stackRTop = h - 0.04;
      const stackRBot = 5.65;
      const stackR = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, stackRTop - stackRBot, 10), mats.ironDark);
      stackR.position.set(rearX + 0.09, (stackRTop + stackRBot) / 2, pipeR_Z);
      bh.add(stackR);
      const diagLen = Math.hypot(pipeL_Z - pipeR_Z, stackRBot - 4.92);
      const diagPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, diagLen, 8), mats.ironDark);
      diagPipe.position.set(rearX + 0.09, (stackRBot + 4.92) / 2, (pipeL_Z + pipeR_Z) / 2);
      diagPipe.rotation.x = Math.PI / 2 + Math.atan2(stackRBot - 4.92, pipeL_Z - pipeR_Z);
      bh.add(diagPipe);
      const ventR = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.36, 10), mats.ironDark);
      ventR.position.set(roofPierceX, roofSlopeY + 0.16, pipeR_Z);
      bh.add(ventR);
      const flashR = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.08, 10), mats.ironDark);
      flashR.position.set(roofPierceX, roofSlopeY + 0.02, pipeR_Z);
      bh.add(flashR);

      // Subtle vertical tendril of climbing ivy clinging to the left-center soil pipe (matching photo!)
      const ivyLeaf = new THREE.MeshStandardMaterial({ color: '#394f2b', roughness: 0.9 });
      for (let i = 0; i < 14; i++) {
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09 + (i % 3) * 0.025, 0), ivyLeaf);
        tuft.position.set(rearX + 0.13, 5.75 + i * 0.14, pipeL_Z + Math.sin(i * 1.7) * 0.07);
        markDetailNoShadow(tuft);
        bh.add(tuft);
      }

      // Distinctive recessed arched brick blind niche on the upper North (-Z) red-brick gable wall (visible on right edge of photo!)
      const nicheGroup = new THREE.Group();
      nicheGroup.position.set(1.25, 6.75, -d / 2 - 0.015);
      nicheGroup.rotation.y = Math.PI;
      const nicheArch = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 8, 18, Math.PI), mats.brickBrewery);
      nicheArch.position.y = 0.25;
      nicheGroup.add(nicheArch);
      const nicheRecess = new THREE.Mesh(new THREE.CircleGeometry(0.86, 18, 0, Math.PI), mats.brickWarm);
      nicheRecess.position.set(0, 0.25, -0.02);
      nicheGroup.add(nicheRecess);
      bh.add(nicheGroup);
    }

    // North / Duke Street (-Z) gable wall has no windows (abuts adjoining Duke Street East cottages)

    // Apply the Manager's Residence's own muted sage-olive curtain variant across its upstairs windows
    if (residenceCurtainMat) {
      const portalCurtainMat = getPortalBackingMat(mats.windowCurtainBacking);
      const portalResidenceMat = getPortalBackingMat(residenceCurtainMat);
      bh.traverse((obj) => {
        if (obj.isMesh && obj.userData && obj.userData.isWindowBacking) {
          if (obj.userData.isPortalBacking && obj.material === portalCurtainMat) {
            obj.material = portalResidenceMat;
          } else if (obj.material === mats.windowCurtainBacking) {
            obj.material = residenceCurtainMat;
          }
        }
      });
    }

    const resG = brewPolyGround(rp);
    bh.position.y = resG.baseY;
    bh.add(createFoundationSkirt({ w, d, depth: resG.skirtDepth, mats, brickType: 'brickBrewery' }));
    root.add(bh);

    // CURVED RED-BRICK WALL JOINING MANAGER'S RESIDENCE TO ROTATED LION ARCHWAY + LOW WROUGHT-IRON RAILING & CASCADING IVY!
    // (Sweeps smoothly from Manager's Residence SW corner into the Lion Arch north pier, bulging toward Market Place)
    {
      const cwGroup = new THREE.Group();
      const pStart = P.residence.pts[1]; // Market Place SW corner of Residence (follows site rotation)
      const pEnd = [-2.22, -4.16];       // Meets Lion Archway North Pier (arch stays fixed)

      // Quadratic Bezier control: mid-chord offset outward toward Market Place (−X)
      const midX = (pStart[0] + pEnd[0]) * 0.5;
      const midZ = (pStart[1] + pEnd[1]) * 0.5;
      const cdx = pEnd[0] - pStart[0];
      const cdz = pEnd[1] - pStart[1];
      const cLen = Math.hypot(cdx, cdz) || 1;
      let onx = -cdz / cLen; // perpendicular
      let onz = cdx / cLen;
      // Prefer the Market Place side (more negative X)
      if (onx > 0) { onx = -onx; onz = -onz; }
      const bulge = Math.min(1.15, Math.max(0.72, cLen * 0.38));
      const pCtrl = [midX + onx * bulge, midZ + onz * bulge];

      const segs = 18;
      const curvePts = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const omt = 1 - t;
        const x = omt * omt * pStart[0] + 2 * omt * t * pCtrl[0] + t * t * pEnd[0];
        const z = omt * omt * pStart[1] + 2 * omt * t * pCtrl[1] + t * t * pEnd[1];
        curvePts.push([x, z]);
      }

      // Keep the garden lawn boundary following the same curve (pts[7]=arch pier, [8]=mid, [9]=residence SW)
      if (P.garden.pts.length > 9) {
        P.garden.pts[7] = [pEnd[0], pEnd[1]];
        P.garden.pts[8] = curvePts[Math.floor(segs / 2)];
        P.garden.pts[9] = [pStart[0], pStart[1]];
      }

      const curvedWallH = 2.55;
      for (let i = 0; i < segs; i++) {
        const ySeg = brewGroundY((curvePts[i][0] + curvePts[i + 1][0]) * 0.5, (curvePts[i][1] + curvePts[i + 1][1]) * 0.5);
        cwGroup.add(createWallSegment(
          curvePts[i], curvePts[i + 1], curvedWallH, 0.36, mats, 'brickRed', true, 'isBreweryCollider', ySeg, 0.65
        ));
      }

      // Low wrought-iron pedestrian railing curving neatly at the foot of the curved brick wall beside the Arch pier!
      const railH = 1.05;
      for (let i = 3; i < segs; i++) {
        const a = curvePts[i], b = curvePts[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz) || 1;
        // Outward normal toward Market Place (-X, -Z)
        const nx = -dz / len, nz = dx / len;
        const off = 0.42;
        const ax = a[0] + nx * off, az = a[1] + nz * off;
        const bx = b[0] + nx * off, bz = b[1] + nz * off;
        const rAng = Math.atan2(-(bz - az), bx - ax);
        const yR = brewGroundY((ax + bx) / 2, (az + bz) / 2);

        for (const ry of [0.16, railH]) {
          const railBar = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.035, 0.035), mats.ironDark);
          railBar.position.set((ax + bx) / 2, yR + ry, (az + bz) / 2);
          railBar.rotation.y = rAng;
          cwGroup.add(railBar);
        }
        const pickets = 3;
        for (let p = 0; p < pickets; p++) {
          const pt = (p + 0.5) / pickets;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, railH + 0.06, 6), mats.ironDark);
          post.position.set(ax + (bx - ax) * pt, yR + railH / 2, az + (bz - az) * pt);
          cwGroup.add(post);
        }
      }

      // Lush organic cascading ivy foliage draping over the curved wall & climbing up toward the balcony & Lion Arch!
      let ivySeed = 191488;
      const iRand = () => {
        ivySeed = (ivySeed * 1664525 + 1013904223) >>> 0;
        return ivySeed / 4294967296;
      };
      const leafPlane = new THREE.PlaneGeometry(1, 1);
      const ivyLeafMats = [mats.foliageDark, mats.foliageMid, mats.hedgeLeafDark, mats.hedgeLeafMid];
      for (let i = 1; i <= segs; i++) {
        const [cx2, cz2] = curvePts[i];
        const t = i / segs;
        // Rise slightly higher as it approaches the Lion Arch crow-steps
        const baseY = brewGroundY(cx2, cz2) + curvedWallH + 0.12 + t * 0.72;
        for (let k = 0; k < 6; k++) {
          const card = new THREE.Mesh(leafPlane, ivyLeafMats[(i + k) % ivyLeafMats.length]);
          const s = 0.62 + iRand() * 0.42;
          card.scale.set(s, s * (0.85 + iRand() * 0.30), 1);
          card.position.set(
            cx2 + (iRand() - 0.5) * 0.55 - 0.12,
            baseY + (iRand() - 0.45) * 0.75,
            cz2 + (iRand() - 0.5) * 0.55
          );
          card.rotation.set((iRand() - 0.5) * 0.65, iRand() * Math.PI * 2, (iRand() - 0.5) * 0.55);
          markDetailNoShadow(card);
          cwGroup.add(card);
        }
      }

      root.add(cwGroup);
    }
  }

  // 2a. Manager's Residence 2-Storey Rear Kitchen Wing (ridge sits cleanly below the shrunk asymmetric upper rear window!)
  {
    const rwPts = P.residenceWing.pts;
    const rwH = P.residenceWing.h; // 4.65m eaves + 1.55m pitch = 6.20m local (6.81m world, cleanly below the 6.94m window sill!)
    const rwGroup = buildQuadRangeBlock({
      pts: rwPts,
      height: rwH,
      pitchH: 1.55,
      roofSet: 'slateTile',
      brickType: 'brickRed',
      yardEdgeIdx: -1, // custom 2-storey kitchen facade below with both downstairs & upstairs windows + garden door!
      groundFn: brewGroundY,
      mats,
      label: "Manager's Residence Kitchen Wing (2 fls)"
    });
    // Garden-facing wall: rwPts[0] -> rwPts[1] (length ~5.12m)
    const p0 = rwPts[0], p1 = rwPts[1];
    const edx = p1[0] - p0[0], edz = p1[1] - p0[1];
    const elen = Math.hypot(edx, edz) || 1;
    const enx = edz / elen, enz = -edx / elen;
    const eRotY = Math.atan2(enx, enz);
    const placeOnWall = (t, y, off = 0.02) => [
      p0[0] + edx * t + enx * off,
      y,
      p0[1] + edz * t + enz * off
    ];

    // Ground floor: single kitchen garden door (left bay) + 2-over-2 Georgian sash window (right bay)
    const kDoor = createDoor({ w: 0.94, h: 2.08, mats, hasStep: false, doorMat: mats.woodGreen });
    kDoor.position.set(...placeOnWall(0.28, 0, 0.03));
    kDoor.rotation.y = eRotY;
    fitYardSteps(kDoor, 0.94, rwGroup.position.y, brewGroundY, gardenPavingHeight, mats);
    rwGroup.add(kDoor);

    const kWinDown = createTrueSashWindow({ w: 1.18, h: 1.38, cols: 3, rowsPerSash: 2, hasCurtains: false, hasWhiteSill: true, hasBrickLintel: true });
    kWinDown.position.set(...placeOnWall(0.68, 1.48));
    kWinDown.rotation.y = eRotY;
    rwGroup.add(kWinDown);

    // First floor (upstairs): matching 6-over-6 sliding sash above downstairs window + second 2-over-2 upstairs sash above door
    const kWinUpR = createTrueSashWindow({ w: 1.18, h: 1.28, cols: 3, rowsPerSash: 2, hasCurtains: true, hasWhiteSill: true, hasBrickLintel: true });
    kWinUpR.position.set(...placeOnWall(0.68, 3.52));
    kWinUpR.rotation.y = eRotY;
    rwGroup.add(kWinUpR);

    const kWinUpL = createTrueSashWindow({ w: 0.98, h: 1.22, cols: 2, rowsPerSash: 2, hasCurtains: true, hasWhiteSill: true, hasBrickLintel: true });
    kWinUpL.position.set(...placeOnWall(0.28, 3.52));
    kWinUpL.rotation.y = eRotY;
    rwGroup.add(kWinUpL);

    // Cast-iron downpipe near left end of kitchen wing
    const kPipe = createDownpipe(rwH-.11, mats, .17);
    kPipe.position.set(...placeOnWall(0.06, 0, 0.08));
    kPipe.rotation.y = eRotY;
    rwGroup.add(kPipe);

    root.add(rwGroup);
  }

  // 2b. Walled flower garden within the surveyed boundary.
  {
    const fg = new THREE.Group();
    const gPts = P.garden.pts;
    const wallPts = P.garden.yardWallPts;
    const wallH = P.garden.h;
    const yx = BREWERY_YARD_SHIFT.x, yz = BREWERY_YARD_SHIFT.z;

    let gSeed = 191409;
    const gRand = () => {
      gSeed = (gSeed * 1664525 + 1013904223) >>> 0;
      return gSeed / 4294967296;
    };

    // Keep the turf clear of the yard cobbles on the sloping site.
    const lawnShape = new THREE.Shape();
    gPts.forEach(([x, z], i) => {
      if (i === 0) lawnShape.moveTo(x, -z);
      else lawnShape.lineTo(x, -z);
    });
    lawnShape.closePath();
    const lawnGeo = subdivideAndDrapeShapeGeo(lawnShape, (x, z) => brewGroundY(x, z) + 0.085, 2.0, 1.0);
    const lawnMat = mats.gardenLawn.clone();
    lawnMat.map = mats.gardenLawn.map.clone();
    lawnMat.map.repeat.set(.54, .54);
    lawnMat.bumpMap = mats.gardenLawn.bumpMap.clone();
    lawnMat.bumpMap.repeat.copy(lawnMat.map.repeat);
    lawnMat.bumpScale = .012;
    lawnMat.userData.finish = 'gardenLawn';
    lawnMat.defines.SITE_GRASS = 1;
    lawnMat.map.needsUpdate = true;
    lawnMat.polygonOffset = false;
    const lawnMesh = new THREE.Mesh(lawnGeo, lawnMat);
    lawnMesh.receiveShadow = true;
    fg.add(lawnMesh);

    // 2. Exact Angled Brick Boundary Walls & Stone Coping along the 1899 Plan yard wall segments!
    // Open entrance gap halfway along the yard-facing perimeter wall (beside Manager's Residence garden)
    let wallLen = 0;
    for (let i = 0; i < wallPts.length - 1; i++) {
      wallLen += Math.hypot(wallPts[i + 1][0] - wallPts[i][0], wallPts[i + 1][1] - wallPts[i][1]);
    }
    const gateW = 1.68; // 50% wider than the original 1.12m opening
    const gapStart = wallLen * 0.5 - gateW * 0.5;
    const gapEnd = wallLen * 0.5 + gateW * 0.5;

    const wallPointAt = (dist) => {
      let d = Math.max(0, Math.min(dist, wallLen));
      for (let i = 0; i < wallPts.length - 1; i++) {
        const a = wallPts[i], b = wallPts[i + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
        if (d <= len) {
          const t = d / len;
          const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
          return {
            p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
            dx, dz,
            nx: dz, nz: -dx
          };
        }
        d -= len;
      }
      const a = wallPts[wallPts.length - 2], b = wallPts[wallPts.length - 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
      return { p: [b[0], b[1]], dx, dz, nx: dz, nz: -dx };
    };

    const gapMid = wallPointAt(wallLen * 0.5);
    const eMid = gapMid.p;
    // Build every wall segment, cutting out the mid-wall entrance opening & stepping cleanly along the terrain slope!
    let acc = 0;
    for (let i = 0; i < wallPts.length - 1; i++) {
      const a = wallPts[i], b = wallPts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.05) { acc += len; continue; }
      const segStart = acc;
      const segEnd = acc + len;
      const pieces = [];
      if (segEnd <= gapStart || segStart >= gapEnd) {
        pieces.push([a, b]);
      } else {
        if (segStart < gapStart) {
          const t = (gapStart - segStart) / len;
          pieces.push([a, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]]);
        }
        if (segEnd > gapEnd) {
          const t = (gapEnd - segStart) / len;
          pieces.push([[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], b]);
        }
      }
      for (const [p0, p1] of pieces) {
        const plen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        if (plen > 0.08) {
          const subs = Math.max(1, Math.ceil(plen / 3.8));
          for (let s = 0; s < subs; s++) {
            const t0 = s / subs, t1 = (s + 1) / subs;
            const s0 = [p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0];
            const s1 = [p0[0] + (p1[0] - p0[0]) * t1, p0[1] + (p1[1] - p0[1]) * t1];
            const ySeg = brewGroundY((s0[0] + s1[0]) * 0.5, (s0[1] + s1[1]) * 0.5);
            fg.add(createWallSegment(s0, s1, wallH, 0.28, mats, 'brickRed', true, 'isBreweryCollider', ySeg, 0.75));
          }
        }
      }
      acc += len;
    }

    // Short brick jamb piers flanking the mid-wall garden entrance (rooted on terrain)
    const gapA = wallPointAt(gapStart).p;
    const gapB = wallPointAt(gapEnd).p;
    for (const [px, pz] of [gapA, gapB]) {
      const py = brewGroundY(px, pz);
      const pierH = wallH + 0.08 + 0.65;
      const pier = createBrickBox(0.36, pierH, 0.36, mats, 'brickRed');
      pier.position.set(px, py + wallH + 0.08 - pierH / 2, pz);
      pier.userData.isBreweryCollider = true;
      fg.add(pier);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.44), mats.stone);
      cap.position.set(px, py + wallH + 0.10, pz);
      fg.add(cap);
    }

    // Drape the paths on the garden slope. Local metre UVs keep the gravel at
    // the same scale across the bends, the entrance and the circular apron.
    const plants = gardenPlants(gRand);
    const turf = gardenPlants(gRand);
    const roseCx = 17.8 + yx, roseCz = -4.30 + yz;
    const roseY = brewGroundY(roseCx, roseCz);
    const gravel = mats.gardenGravel.clone();
    gravel.polygonOffset = false;
    gravel.userData.finish = 'gardenGravel';
    const soil = mats.gardenSoil.clone();
    soil.userData.finish = 'gardenLoam';
    const paths = [];
    const stone = mats.stone.clone();
    stone.userData.finish = 'gardenStone';
    stone.color.set('#c5b8a4');

    function path(points) {
      const curve = new THREE.CatmullRomCurve3(points.map(([x,z]) => new THREE.Vector3(x, 0, z)));
      const length = curve.getLength();
      const samples = curve.getSpacedPoints(Math.ceil(length / .17));
      const edges = [[], []];
      samples.forEach(({x,z}, i) => {
        const t = curve.getTangentAt(i / (samples.length - 1));
        paths.push([x,z]);
        for (const side of [-1, 1]) {
          const r = side * (.43 + .035 * gRand());
          edges[side < 0 ? 0 : 1].push(new THREE.Vector2(x + r*t.z, -z + r*t.x));
        }
      });
      const outline = new THREE.Shape([...edges[0], ...edges[1].reverse()]);
      const geo = subdivideAndDrapeShapeGeo(outline, (x,z) => brewGroundY(x,z) + .104, .5, .25);
      fg.add(new THREE.Mesh(geo, gravel));
      for (let dist = .53; dist < length - 1.48; dist += .84) {
        const { x,z } = curve.getPointAt(dist / length);
        const flag = new THREE.Mesh(new THREE.CylinderGeometry(.22, .24, .044, 7 + Math.floor(gRand()*4)), stone);
        flag.scale.set(1.08 + gRand()*.22, 1, .76 + gRand()*.16);
        const slope = new THREE.Vector3(
          brewGroundY(x-.2,z) - brewGroundY(x+.2,z), .4,
          brewGroundY(x,z-.2) - brewGroundY(x,z+.2)
        ).normalize();
        flag.position.set(x, brewGroundY(x,z) + .109, z);
        flag.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), slope);
        flag.rotateY(gRand() * Math.PI);
        fg.add(flag);
      }
    }
    const kitchen = P.residenceWing.pts;
    const door = kitchen[0].map((v,i) => v * .72 + kitchen[1][i] * .28);
    path([door, [10.65 + yx, -6.04 + yz], [13.4 + yx, -5.18 + yz], [roseCx, roseCz]]);
    path([eMid, [eMid[0] - gapMid.nx * .74, eMid[1] - gapMid.nz * .74], [roseCx, roseCz]]);

    const apron = new THREE.Shape();
    apron.absarc(roseCx, -roseCz, 1.43, 0, Math.PI * 2);
    const apronGeo = subdivideAndDrapeShapeGeo(apron, (x,z) => brewGroundY(x,z) + .111, .4, .25);
    fg.add(new THREE.Mesh(apronGeo, gravel));

    // Short individual blades break up the edge of the sward without
    // sprouting between stepping stones or through the gravel.
    for (let i = 0; i < 5600; i++) {
      const x = gRand()*29, z = -7.6 + gRand()*6.4;
      if (!pointInPolyXZ(x,z,gPts) || Math.hypot(x-roseCx,z-roseCz) < 1.44) continue;
      if (paths.some(([u,v]) => (u-x)**2 + (v-z)**2 < .21)) continue;
      turf.grass(x, brewGroundY(x,z) + .081, z);
    }
    fg.add(turf.mesh(true));

    for (const [u,v] of paths) {
      for (let j = 0; j < 18; j++) {
        const a = gRand()*Math.PI*2;
        const r = .51 * Math.sqrt(gRand());
        const x = u+r*Math.cos(a), z = v+r*Math.sin(a);
        if (!pointInPolyXZ(x,z,gPts) || Math.hypot(x-roseCx,z-roseCz) < 1.43) continue;
        const onPath = paths.some(([px,pz]) => (px-x)**2+(pz-z)**2 < .195);
        plants.pebble(x, brewGroundY(x,z) + (onPath ? .104 : .085), z);
      }
    }
    for (let j = 0; j < 450; j++) {
      const a = gRand()*Math.PI*2, r = .98+gRand()*.45;
      const x = roseCx+r*Math.cos(a), z = roseCz+r*Math.sin(a);
      plants.pebble(x,brewGroundY(x,z)+.111,z);
    }

    const roundBed = new THREE.Mesh(new THREE.CylinderGeometry(.88,.94,.22,40), soil);
    roundBed.position.set(roseCx, roseY + .14, roseCz);
    fg.add(roundBed);
    for (let i = 0; i < 29; i++) {
      const a = i * 2 * Math.PI / 29;
      const brick = new THREE.Mesh(new THREE.BoxGeometry(.11,.18,.19), mats.brickWarm);
      brick.position.set(roseCx + Math.cos(a)*.92, roseY + .18, roseCz + Math.sin(a)*.92);
      brick.rotation.y = -a;
      brick.rotation.z = .12;
      fg.add(brick);
    }

    // Carved Limestone Sundial Pedestal in center of rose bed
    {
      const sdPts = [
        new THREE.Vector2(0.01, 0.0), new THREE.Vector2(0.24, 0.0), new THREE.Vector2(0.22, 0.09),
        new THREE.Vector2(0.14, 0.18), new THREE.Vector2(0.10, 0.48), new THREE.Vector2(0.12, 0.72),
        new THREE.Vector2(0.20, 0.84), new THREE.Vector2(0.22, 0.90), new THREE.Vector2(0.01, 0.90)
      ];
      const ped = new THREE.Mesh(new THREE.LatheGeometry(sdPts, 32), stone);
      ped.position.set(roseCx, roseY + 0.22, roseCz);
      fg.add(ped);
      const dialPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 14), mats.bronzeBell);
      dialPlate.position.set(roseCx, roseY + 1.13, roseCz);
      fg.add(dialPlate);
      const fin = new THREE.Shape();
      fin.moveTo(0,0);
      fin.lineTo(.105,0);
      fin.lineTo(.105,.13);
      fin.closePath();
      const gnomon = new THREE.Mesh(new THREE.ExtrudeGeometry(fin, {
        depth: .009, bevelEnabled: false
      }), mats.bronzeBell);
      gnomon.position.set(roseCx, roseY + 1.142, roseCz);
      gnomon.rotation.y = Math.PI / 2 - BREWERY_LAYOUT.rotY;
      fg.add(gnomon);
    }

    // Borders follow the survey edges. Keep the bench and doorways clear.
    function border(a, b, depth, side) {
      const dx = b[0]-a[0], dz = b[1]-a[1];
      const length = Math.hypot(dx,dz);
      const angle = Math.atan2(-dz,dx);
      const along = (t,offset) => [
        a[0]+dx*t-side*offset*dz/length,
        a[1]+dz*t+side*offset*dx/length
      ];
      const [x,z] = along(.5, .16 + depth/2);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(length,.18,depth), soil);
      bed.position.set(x, brewGroundY(x,z)+.105,z);
      bed.rotation.order = 'YXZ';
      bed.rotation.y = angle;
      bed.rotation.z = Math.atan2(brewGroundY(...b)-brewGroundY(...a), length);
      fg.add(bed);

      const count = Math.round(length/.215);
      for (let i = 0; i < count; i++) {
        const [bx,bz] = along((i+.5)/count, .16+depth);
        const edge = new THREE.Mesh(new THREE.BoxGeometry(length/count-.008,.16,.115), mats.brickWarm);
        edge.position.set(bx, brewGroundY(bx,bz)+.146,bz);
        edge.rotation.y = angle;
        fg.add(edge);
      }
      const tufts = Math.ceil(length/.29);
      for (let i = 0; i < tufts; i++) {
        const [tx,tz] = along((i+.5)/tufts, depth - .04 + .09*gRand());
        plants.groundcover(tx, brewGroundY(tx,tz)+.19, tz);
      }
      const flowers = Math.floor(length/.38);
      for (let i = 0; i < flowers; i++) {
        const [bx,bz] = along((i+.35+.3*gRand())/flowers, .16+depth*(.32+.39*gRand()));
        const type = [1,1,4,5,5,2,3,0,0,4][i%10];
        plants.bush(bx, brewGroundY(bx,bz)+.176, bz, .7 + gRand()*.42, type);
      }
    }

    const atX = (a,b,x) => [x,a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0])];
    const west = P.bottlingRearW.pts, east = P.bottlingRearE.pts;
    border(west[1], atX(west[1],west[0],16.8+yx), .69, 1);
    border(atX(east[1], east[0], 21.2 + yx), gPts[0], .65, 1);
    for (let i = 1; i < wallPts.length-1; i++) {
      const a = wallPts[i], b = wallPts[i+1];
      for (const [lo,hi] of [[5.6,eMid[0]-1.32], [eMid[0]+1.32,a[0]]]) {
        const start = Math.max(b[0],lo), end = Math.min(a[0],hi);
        if (end-start > .7) border(atX(a,b,end), atX(a,b,start), .53, 1);
      }
    }
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      plants.groundcover(roseCx + Math.cos(a+.28)*.74, roseY+.25, roseCz + Math.sin(a+.28)*.74);
      plants.bush(roseCx + Math.cos(a)*.57, roseY+.235, roseCz + Math.sin(a)*.57,
        .67 + .23*gRand(), [0,1,2,0,3][i%5]);
    }
    for (let x = 1; x < 5.4; x += .55) {
      const [,z] = atX(gPts[9],gPts[10],x);
      if (pointInPolyXZ(x,z+.39,gPts)) plants.bush(x,brewGroundY(x,z)+.09,z+.39,.78,1);
    }


    // Climbing Roses on Timber Trellis against the tilted Manager's Residence East Wall!
    {
      const r0 = gPts[10]; // Manager's Residence SE corner (exact box outer corner)
      const r3 = P.residenceWing.pts[1]; // joined kitchen-wing corner (embedded 20 cm inside rear wall)
      const tDx = r3[0] - r0[0], tDz = r3[1] - r0[1];
      const tLen = Math.hypot(tDx, tDz) || 1;
      // Outward garden-side normal from rear wall (+X in residence frame)
      const nx = -tDz / tLen, nz = tDx / tLen;
      const tAng = Math.atan2(-tDz, tDx);
      const trel = new THREE.Group();
      const trX = r0[0] + tDx * 0.48 + nx * 0.19;
      const trZ = r0[1] + tDz * 0.48 + nz * 0.19;
      trel.position.set(trX, brewGroundY(trX, trZ), trZ);
      trel.rotation.y = tAng;
      for (let ty = 0.55; ty <= 2.35; ty += 0.45) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(tLen * 0.78, 0.035, 0.03), mats.woodDark);
        bar.position.set(0, ty, 0);
        trel.add(bar);
      }
      for (let i = -3; i <= 3; i++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.25, 0.035), mats.woodDark);
        post.position.set(i * (tLen * 0.11), 1.25, 0);
        trel.add(post);
      }
      for (let i = 0; i < 8; i++) {
        let last;
        for (let j = 0; j < 15; j++) {
          const u = (i-3.5)*tLen*.094 + .09*Math.sin(j*.65+i);
          const y = .23 + j*.14;
          const x = trX + u*tDx/tLen + nx*.11, z = trZ + u*tDz/tLen + nz*.11;
          if (!last) last = [x,.08,z];
          plants.stalk(last[0], trel.position.y+last[1], last[2], x-last[0], y-last[1], z-last[2]);
          last = [x,y,z];
          for (let k = 0; k < 6; k++) {
            plants.leaf(x, trel.position.y+y, z, k*2.4+j, .12+gRand()*.1,
              gRand()*.26-.09, .055, plants.green, .55+gRand()*.7);
          }
          if (gRand() < .28) plants.flower(x+nx*.045, trel.position.y+y, z+nz*.045,
            .075, plants.palette[i%2], true);
        }
      }
      fg.add(trel);
    }
    fg.add(plants.mesh());

    // Slatted oak and iron bench against the bottling range, facing the sundial.
    {
      const gBench = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.48,.038,.079), mats.woodOak);
        seat.position.set(0,.45,(i-2)*.089);
        gBench.add(seat);
      }
      for (let i = 0; i < 4; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.48,.085,.032), mats.woodOak);
        slat.position.set(0,.564+i*.102,-.202-i*.018);
        slat.rotation.x = -.18;
        gBench.add(slat);
      }
      for (const lx of [-.61,.61]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(.052,.055,.46), mats.ironDark);
        rail.position.set(lx,.41,0);
        gBench.add(rail);
        for (const side of [-1,1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(.048,.44,.058), mats.ironDark);
          leg.position.set(lx,.196,side*.17);
          leg.rotation.x = -side*.19;
          gBench.add(leg);
        }
        const armPath = new THREE.CatmullRomCurve3([
          [lx,.405,.15], [lx,.618,.14], [lx,.648,-.17], [lx,.57,-.22]
        ].map(p => new THREE.Vector3(...p)));
        gBench.add(new THREE.Mesh(new THREE.TubeGeometry(armPath,14,.018,6), mats.ironDark));
        const support = new THREE.Mesh(new THREE.BoxGeometry(.05,.53,.04), mats.ironDark);
        support.rotation.x = -.18;
        support.position.set(lx,.66,-.254);
        gBench.add(support);
      }
      const bnx = 20.2 + yx, bnz = -5.62 + yz;
      gBench.position.set(bnx, brewGroundY(bnx, bnz) + 0.09, bnz);
      gBench.rotation.y = -0.15;
      fg.add(gBench);
    }

    root.add(fg);
  }

  // =========================================================================
  // 3. SOUTH-EAST PRODUCTION RANGE — EXACT TRAPEZOIDAL 1899 PLAN FOOTPRINTS!
  //    Every building tapers organically along the exact outer SE boundary slope!
  // =========================================================================

  // (a) Cask Washing Shed 1 fl (exact tilted trapezoid + 150-gal galvanized iron tank)
  root.add(buildQuadRangeBlock({
    pts: P.caskWashing.pts, height: P.caskWashing.h, pitchH: 1.4,
    roofSet: 'slateTile', brickType: 'brickBrewery', yardEdgeIdx: 2,
    floors: 1, windowStyle: 'diamond', windowLights: 2, groundFn: brewGroundY, mats, label: 'a: Cask Washing Shed'
  }));
  {
    const cwYard = P.caskWashing.pts;
    const e0 = cwYard[2], e1 = cwYard[3];
    const edx = e1[0] - e0[0], edz = e1[1] - e0[1];
    const elen = Math.hypot(edx, edz) || 1;
    const enx = edz / elen, enz = -edx / elen;
    // Tuck cleanly to the east/Boiler Shed side of the double doorway (t = 0.85) so the door opens unobstructed!
    const tx = e0[0] + edx * 0.85 + enx * 0.50;
    const tz = e0[1] + edz * 0.85 + enz * 0.50;
    const gTank = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.92, 0.85),
      new THREE.MeshStandardMaterial({ color: '#78838a', roughness: .64, metalness: .65,
        map: mats.stone.map, bumpMap: mats.stone.bumpMap, bumpScale: .006 })
    );
    gTank.position.set(tx, brewGroundY(tx, tz) + 0.46, tz);
    gTank.rotation.y = Math.atan2(enx, enz);
    // Rolled edges, angle irons and rivets on the galvanised cask-washing tank.
    const fitting = (geo, x, y, z) => {
      const part = new THREE.Mesh(geo, mats.ironDark);
      part.position.set(x, y, z);
      gTank.add(part);
    };
    const rim = new THREE.BoxGeometry(1.18, .034, .88);
    const corner = new THREE.BoxGeometry(.06, .9, .06);
    const rivet = new THREE.SphereGeometry(.013, 6, 4);
    for (const y of [-.415, .395, .463]) fitting(rim, 0, y, 0);
    for (const x of [-.558, .558]) {
      for (const z of [-.41, .41]) fitting(corner, x, 0, z);
      for (let y = -.36; y < .4; y += .112) fitting(rivet, x, y, -.442);
    }
    gTank.castShadow = true;
    root.add(gTank);
  }

  // (b) Boiler Shed & Coal Place (tall brick range with curved barrel-vaulted roof rising just underneath the Brewhouse gable sign!)
  {
    const bp = P.boilerShed.pts;
    const boilerY = brewPolyGround(bp).baseY;
    root.add(buildQuadRangeBlock({
      pts: bp, height: P.boilerShed.h, pitchH: 0.95,
      roofSet: 'slateTile', brickType: 'brickChimney', yardEdgeIdx: 2,
      floors: 2, windowStyle: 'diamond', windowLights: 2, groundFn: brewGroundY, mats, label: 'b: Boiler Shed & Coal Place'
    }));

    // Curved boiler house barrel vault aligned flush along Boiler Shed centerline, crowning just under the Brewhouse sign!
    const mA = [(bp[0][0] + bp[3][0]) / 2, (bp[0][1] + bp[3][1]) / 2];
    const mB = [(bp[1][0] + bp[2][0]) / 2, (bp[1][1] + bp[2][1]) / 2];
    const bLen = Math.hypot(mA[0] - mB[0], mA[1] - mB[1]);
    const bAng = Math.atan2(-(mA[1] - mB[1]), mA[0] - mB[0]);
    const bCx = (mA[0] + mB[0]) / 2, bCz = (mA[1] + mB[1]) / 2;

    const vaultGeo = new THREE.CylinderGeometry(2.05, 2.05, bLen - 0.15, 20, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    const vault = new THREE.Mesh(vaultGeo, mats.slateRoof);
    vault.position.set(bCx, boilerY + 5.05, bCz);
    vault.rotation.y = bAng;
    vault.castShadow = true;
    vault.receiveShadow = true;
    root.add(vault);

    const smallVent = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.82, 1.1), mats.woodDark);
    smallVent.position.set(bCx - 2.6, boilerY + 7.45, bCz);
    root.add(smallVent);
    const smallVentRoof = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.52, 4), mats.slateRoof);
    smallVentRoof.rotation.y = Math.PI / 4;
    smallVentRoof.position.set(bCx - 2.6, boilerY + 8.12, bCz);
    root.add(smallVentRoof);
  }

  // COPPER & HOP BACK ROOM (exact 8-vertex rounded SW corner footprint from 1899 Plan!)
  {
    const crPts = P.copperRoom.pts;
    const crH = P.copperRoom.h;
    const [crCx, crCz] = polyCentroid(crPts);
    const crGInfo = brewPolyGround(crPts);
    const crGroup = new THREE.Group();
    crGroup.position.y = crGInfo.baseY;
    crGroup.add(createFoundationSkirt({ polyLocal: crPts, depth: crGInfo.skirtDepth, mats, brickType: 'brickBrewery' }));

    crGroup.add(createPolygonPrism(crPts, crH, mats, 'brickBrewery', 0.02));
    crGroup.add(createPolygonCollider(crPts, crH, 'isBreweryCollider', 'Copper & Hop Back Room'));

    // Iron roof cap matching exact rounded SW curve
    const rShape = new THREE.Shape();
    crPts.forEach(([x, z], i) => {
      if (i === 0) rShape.moveTo(x, -z);
      else rShape.lineTo(x, -z);
    });
    rShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(rShape, { depth: 0.22, bevelEnabled: false });
    roofGeo.rotateX(-Math.PI / 2);
    const cRoof = new THREE.Mesh(roofGeo, mats.ironDark);
    cRoof.position.y = crH;
    cRoof.castShadow = true;
    crGroup.add(cRoof);

    // Prominent aged copper steam flue hood rising from Copper Room
    const copperPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 2.2, 12), mats.copperAged);
    copperPipe.position.set(crCx + 0.3, crH + 1.2, crCz);
    crGroup.add(copperPipe);
    const copperCap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.42, 12), mats.copperAged);
    copperCap.position.set(crCx + 0.3, crH + 2.45, crCz);
    crGroup.add(copperCap);

    // Yard diamond window on straight yard face (p6 -> p7)
    const cp0 = crPts[6], cp1 = crPts[7];
    const cdx = cp1[0] - cp0[0], cdz = cp1[1] - cp0[1];
    const clen = Math.hypot(cdx, cdz);
    const crWin = createWindow({ w: 1.50, h: 1.55, style: 'diamond', lights: 3, mats });
    crWin.position.set((cp0[0] + cp1[0]) / 2, 2.55, (cp0[1] + cp1[1]) / 2 - 0.03);
    crWin.rotation.y = Math.atan2(cdz / clen, -cdx / clen);
    crGroup.add(crWin);
    root.add(crGroup);
  }

  // THE 60-FOOT TALL SQUARE TAPERED BRICK CHIMNEY SHAFT ("Shaft 60' high" = 18.3m, bonded directly onto the outer SE wall of Boiler Shed!)
  // Built to match the historic Lion Brewery photograph: crisp square tapered brick shaft, dark necking band & wrought-iron
  // tie straps, recessed upper neck, bold stepped square corbelled brick cornice, and narrower stepped-in square top parapet!
  const boilerWallA = P.boilerShed.pts[0];
  const boilerWallB = P.boilerShed.pts[1];
  const bwDx = boilerWallB[0] - boilerWallA[0];
  const bwDz = boilerWallB[1] - boilerWallA[1];
  const bwLen = Math.hypot(bwDx, bwDz) || 1;
  const bwNx = bwDz / bwLen;   // outward SE normal of Boiler Shed wall
  const bwNz = -bwDx / bwLen;
  const chimWallT = 0.165;     // ~2.22m from Brewhouse seam, right beside the Galloway & Cornish boilers
  const chimOutOffset = 1.02;  // 2.38m square plinth embeds 17cm into Boiler Shed brick wall; 2.04m shaft rises flush against it
  const chimX = boilerWallA[0] + bwDx * chimWallT + bwNx * chimOutOffset;
  const chimZ = boilerWallA[1] + bwDz * chimWallT + bwNz * chimOutOffset;
  const chimRotY = Math.atan2(bwNx, bwNz); // square faces aligned squarely with the Boiler Shed outer brick wall!
  const chimBaseY = brewGroundY(chimX, chimZ);
  const chimneyTopLocal = new THREE.Vector3(chimX, chimBaseY + 18.82, chimZ);
  {
    const ch = new THREE.Group();
    ch.position.set(chimX, chimBaseY, chimZ);
    ch.rotation.y = chimRotY;

    // Helper: flat-faced 4-sided tapered square brick frustum with crisp corners & constant-scale brick UVs
    const createSquareFrustum = (botW, topW, h, mat, segsY = 14) => {
      const positions = [];
      const normals = [];
      const uvs = [];
      const indices = [];
      const slope = (botW - topW) / 2;
      const hyp = Math.hypot(h, slope) || 1;
      const ny = slope / hyp;
      const nHoriz = h / hyp;
      // 4 faces: +Z (south), +X (east), -Z (north), -X (west)
      const faces = [
        { uAxis: [1, 0],  nDir: [0, 1]  },
        { uAxis: [0, -1], nDir: [1, 0]  },
        { uAxis: [-1, 0], nDir: [0, -1] },
        { uAxis: [0, 1],  nDir: [-1, 0] }
      ];
      let vBase = 0;
      for (const f of faces) {
        const nx = f.nDir[0] * nHoriz;
        const nz = f.nDir[1] * nHoriz;
        for (let iy = 0; iy <= segsY; iy++) {
          const t = iy / segsY;
          const y = -h / 2 + t * h;
          const halfW = (botW + (topW - botW) * t) / 2;
          const uSpan = halfW / (botW / 2);
          const uL = 0.5 - 0.5 * uSpan;
          const uR = 0.5 + 0.5 * uSpan;
          for (const side of [-1, 1]) {
            const px = f.nDir[0] * halfW + f.uAxis[0] * (side * halfW);
            const pz = f.nDir[1] * halfW + f.uAxis[1] * (side * halfW);
            positions.push(px, y, pz);
            normals.push(nx, ny, nz);
            uvs.push(side < 0 ? uL : uR, t);
          }
        }
        for (let iy = 0; iy < segsY; iy++) {
          const r0 = vBase + iy * 2;
          const r1 = r0 + 2;
          indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
        }
        vBase += (segsY + 1) * 2;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // 1. Square brick base plinth seated deep into sloped yard terrain + stepped brick/stone transition collar
    const ped = createBrickBox(2.38, 4.95, 2.38, mats, 'brickChimney');
    ped.position.y = 3.85 - 2.475;
    ped.userData.isBreweryCollider = true;
    ped.userData.label = '60ft Chimney Shaft';
    ch.add(ped);

    const collarStone = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.22, 2.54), mats.stone);
    collarStone.position.y = 3.88;
    ch.add(collarStone);

    const collarStep = createBrickBox(2.20, 0.16, 2.20, mats, 'brickChimney');
    collarStep.position.y = 4.06;
    ch.add(collarStep);

    // 2. Tall square tapered brick shaft (clean crisp 4-sided profile tapering from 2.04m to 1.24m)
    const shaftBaseY = 4.14;
    const shaftH = 13.42; // top of main shaft at y = 17.56
    const shaftBotW = 2.04;
    const shaftTopW = 1.24;
    const shaftMat = mats.makeScaledBrick(mats.sets.brickChimney, 1.35, 7.6, 0.91);
    const shaft = createSquareFrustum(shaftBotW, shaftTopW, shaftH, shaftMat, 14);
    shaft.position.y = shaftBaseY + shaftH / 2;
    ch.add(shaft);

    const widthAtY = (y) => {
      const t = Math.max(0, Math.min(1, (y - shaftBaseY) / shaftH));
      return shaftBotW + (shaftTopW - shaftBotW) * t;
    };

    // Subtle dark wrought-iron horizontal tie-straps spaced up the square shaft (visible as fine bands in the historic photo)
    for (const bandY of [6.9, 9.7, 12.5, 15.0]) {
      const bw = widthAtY(bandY) + 0.045;
      const strap = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.075, bw), mats.ironDark);
      strap.position.y = bandY;
      ch.add(strap);
    }

    // Crisp darker horizontal brick/soot necking band ~1.05m below the overhanging corbelled crown (exact photo match!)
    const neckBandY = 16.46;
    const neckBandW = widthAtY(neckBandY) + 0.09;
    const neckBandMat = mats.makeScaledBrick(mats.sets.brickChimney, 1.2, 0.22, 0.92).clone();
    neckBandMat.color = new THREE.Color('#7a5b50');
    const neckBand = new THREE.Mesh(new THREE.BoxGeometry(neckBandW, 0.17, neckBandW), neckBandMat);
    neckBand.position.y = neckBandY;
    ch.add(neckBand);

    // 3. Stepped Square Corbelled Brick Crown & Recessed Square Top Parapet (exact silhouette from historic photo!)
    const crownY = shaftBaseY + shaftH; // 17.56m
    const corbelMat = mats.makeScaledBrick(mats.sets.brickChimney, 1.2, 0.35, 0.91);
    const crownDarkMat = mats.makeScaledBrick(mats.sets.brickChimney, 1.3, 0.50, 0.92).clone();
    crownDarkMat.color = new THREE.Color('#8e6e60');

    // Lower outward-stepping corbel courses beneath the bold head
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 1.38), corbelMat);
    step1.position.y = crownY + 0.07;
    ch.add(step1);

    const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 1.52), corbelMat);
    step2.position.y = crownY + 0.21;
    ch.add(step2);

    // Main bold projecting square brick cornice block
    const mainCrown = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.48, 1.70), crownDarkMat);
    mainCrown.position.y = crownY + 0.52;
    ch.add(mainCrown);

    // Subtle stone drip ledge / oversailing rim atop the main square cornice
    const corniceLedge = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.11, 1.76), mats.stone);
    corniceLedge.position.y = crownY + 0.815;
    ch.add(corniceLedge);

    // Narrower stepped-in square upper blocking course / parapet stage (distinctive top tier in the historic photo!)
    const topParapet = createBrickBox(1.30, 0.30, 1.30, mats, 'brickChimney');
    topParapet.position.y = crownY + 1.02;
    ch.add(topParapet);

    // Retain the stepped silhouette and the original square bore.
    const topCourse = createBrickBox(1.34, .08, 1.34, mats, 'brickChimney');
    topCourse.position.y = crownY + 1.21;
    ch.add(topCourse);
    openBrickFlue([step1, step2, mainCrown, corniceLedge, topParapet, topCourse], .84, .84, mats);

    setShadow(ch, true, true);
    root.add(ch);
  }

  // (c) LOFTY 4-STORIED BREWHOUSE TOWER ("BREWHOUSE WITH ARCHES UNDER" — exact 1899 Plan trapezoid with REAL open arches & walkable vaulted interior!)
  {
    const bp = P.brewhouse.pts;
    const h = P.brewhouse.h;
    const archZoneH = 3.70; // Ground-floor open vaulted undercroft height (upper 3 storeys sit on y = 3.70 .. 10.6m!)
    const [cx, cz] = polyCentroid(bp);
    const bhGround = brewPolyGround(bp);
    const bhBaseY = bhGround.baseY;
    const bhSkirt = bhGround.skirtDepth;

    const bhGroup = new THREE.Group();
    bhGroup.position.y = bhBaseY;
    root.add(bhGroup);

    // 1. Upper 3 solid brick storeys (y = 3.70 .. 10.6m) + pitched slate roof + upper diamond windows (floors 1–3)
    const upperPrism = createPolygonPrism(bp, h - archZoneH, mats, 'brickBrewery', 0.015);
    upperPrism.position.y = archZoneH;
    bhGroup.add(upperPrism);
    bhGroup.add(createQuadGableRoof({
      pA0: bp[0], pA1: bp[3],
      pB0: bp[1], pB1: bp[2],
      yBase: h,
      pitchH: 2.9, gutterEdge: 2,
      overhangEave: 0.22,
      overhangGable: 0.02,
      roofSet: 'slateTile',
      gableBrickType: 'brickBrewery',
      mats
    }));
    decoratePolygonEdge(bhGroup, bp[2], bp[3], {
      height: h, floors: 4, windowStyle: 'diamond', windowLights: 2, hasDoors: false, mats,
      groundFn: brewGroundY, surfaceHeight: yardPavingHeight, firstWindowFloor: 1
    });

    // 2. Ground-floor solid enclosing walls on Back (p0->p1), West/Copper-Room (p1->p2) & East/Engine-Room (p3->p0)
    const wallThick = 0.48;
    const insetWallPts = (pa, pb) => {
      const dx = pb[0] - pa[0], dz = pb[1] - pa[1];
      const len = Math.hypot(dx, dz) || 1;
      // Inward normal for CW polygon in XZ: (-dz/len, +dx/len)
      const inx = -dz / len * (wallThick * 0.5);
      const inz =  dx / len * (wallThick * 0.5);
      return [[pa[0] + inx, pa[1] + inz], [pb[0] + inx, pb[1] + inz]];
    };
    for (const [pa, pb] of [[bp[0], bp[1]], [bp[1], bp[2]], [bp[3], bp[0]]]) {
      const [wa, wb] = insetWallPts(pa, pb);
      bhGroup.add(createWallSegment(wa, wb, archZoneH, wallThick, mats, 'brickBrewery', false, 'isBreweryCollider', 0, bhSkirt));
    }

    // 3. REAL OPEN TWIN-ARCH FRONT BRICK ARCADE WALL along yard face (bp[2] -> bp[3]) + WALKABLE VAULTED BREWERY UNDERCROFT!
    const y0 = bp[2], y1 = bp[3];
    const ydx = y1[0] - y0[0], ydz = y1[1] - y0[1];
    const ylen = Math.hypot(ydx, ydz);
    const ynx = ydz / ylen, ynz = -ydx / ylen; // Outward unit normal into Brewery Yard
    const yRotY = Math.atan2(ynx, ynz);
    const yMidX = (y0[0] + y1[0]) / 2;
    const yMidZ = (y0[1] + y1[1]) / 2;

    const arcadeGroup = new THREE.Group();
    arcadeGroup.position.set(yMidX, 0, yMidZ);
    arcadeGroup.rotation.y = yRotY;
    bhGroup.add(arcadeGroup);

    const wallD = 0.54;
    const halfLen = ylen / 2;
    const archHalfW = 1.02; // 2.04m clear arch opening width
    const springH = 1.98;   // Semicircular arch crown at 3.00m, keystone top at 3.26m -> clean brick courses below 1st-floor sill!
    const archCenterOffset = 0.23 * ylen; // Exact match to t = 0.27 (+offset) and t = 0.73 (-offset)!
    const footY = -bhSkirt;
    const floorTopY = 0.14; // Raised cleanly above sloped yard terrain so zero wet exterior puddles bleed through!

    // Extruded solid brick facade wall with TWO true semicircular open arch cutouts!
    const arcadeShape = new THREE.Shape();
    arcadeShape.moveTo(-halfLen, footY);
    arcadeShape.lineTo(-halfLen, archZoneH);
    arcadeShape.lineTo( halfLen, archZoneH);
    arcadeShape.lineTo( halfLen, footY);
    // Right pier base -> Right arch (+archCenterOffset)
    arcadeShape.lineTo( archCenterOffset + archHalfW, footY);
    arcadeShape.lineTo( archCenterOffset + archHalfW, springH);
    arcadeShape.absarc( archCenterOffset, springH, archHalfW, 0, Math.PI, false);
    arcadeShape.lineTo( archCenterOffset - archHalfW, footY);
    // Center pier base -> Left arch (-archCenterOffset)
    arcadeShape.lineTo(-archCenterOffset + archHalfW, footY);
    arcadeShape.lineTo(-archCenterOffset + archHalfW, springH);
    arcadeShape.absarc(-archCenterOffset, springH, archHalfW, 0, Math.PI, false);
    arcadeShape.lineTo(-archCenterOffset - archHalfW, footY);
    arcadeShape.closePath();

    const arcadeGeo = new THREE.ExtrudeGeometry(arcadeShape, {
      depth: wallD, bevelEnabled: false, curveSegments: 24
    });
    arcadeGeo.translate(0, 0, -wallD);
    const arcadeBrickMat = mats.makeTiledMat(mats.sets.brickBrewery, 0.52, 0.52, 0.90, 0.032);
    const arcadeMesh = new THREE.Mesh(arcadeGeo, arcadeBrickMat);
    arcadeMesh.castShadow = true;
    arcadeMesh.receiveShadow = true;
    arcadeGroup.add(arcadeMesh);

    // Individual colliders ONLY on the 3 solid brick piers so BOTH open archways are 100% walkable!
    const pierSpans = [
      [-halfLen, -archCenterOffset - archHalfW],
      [-archCenterOffset + archHalfW, archCenterOffset - archHalfW],
      [ archCenterOffset + archHalfW, halfLen]
    ];
    for (const [px0, px1] of pierSpans) {
      const pw = Math.max(0.2, px1 - px0);
      const col = new THREE.Mesh(new THREE.BoxGeometry(pw, archZoneH, wallD + 0.06), mats.brickBrewery);
      col.visible = false;
      col.position.set((px0 + px1) / 2, archZoneH / 2, -wallD / 2);
      col.userData.isBreweryCollider = true;
      arcadeGroup.add(col);
    }

    // Gauged warm-brick arch rings, limestone impost springer blocks, keystones & stone steps on BOTH open arches!
    const archRingShape = new THREE.Shape();
    archRingShape.absarc(0, 0, archHalfW + 0.24, 0, Math.PI, false);
    archRingShape.absarc(0, 0, archHalfW - 0.01, Math.PI, 0, true);
    archRingShape.closePath();
    const archRingGeo = new THREE.ExtrudeGeometry(archRingShape, {
      depth: 0.08, bevelEnabled: false, curveSegments: 24
    });
    const warmRingMat = mats.makeTiledMat(mats.sets.brickWarm, 0.65, 0.65, 0.88, 0.03);

    for (const axLocal of [-archCenterOffset, archCenterOffset]) {
      const ringMesh = new THREE.Mesh(archRingGeo, warmRingMat);
      ringMesh.position.set(axLocal, springH, -0.02);
      ringMesh.castShadow = true;
      arcadeGroup.add(ringMesh);

      // Limestone keystone at arch crown (cleanly clear of 1st-floor window sill!)
      const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.30, 0.16), mats.stone);
      keystone.position.set(axLocal, springH + archHalfW + 0.10, 0.02);
      arcadeGroup.add(keystone);

      // Limestone impost springer blocks on both jambs
      for (const side of [-1, 1]) {
        const impost = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, wallD + 0.10), mats.stone);
        impost.position.set(axLocal + side * (archHalfW + 0.12), springH - 0.04, -wallD / 2 + 0.02);
        arcadeGroup.add(impost);
      }

      // Recessed stone threshold sill (5 mm proud of interior flagstones so it never z-fights with intFloor)
      const sillDepth = wallD + 0.08;
      const sill = new THREE.Mesh(new THREE.BoxGeometry(archHalfW * 2 + 0.08, 0.20, sillDepth), mats.stone);
      sill.position.set(axLocal, floorTopY + 0.005 - 0.10, -wallD / 2 + 0.02);
      sill.receiveShadow = true;
      arcadeGroup.add(sill);

      const stepAnchor = new THREE.Group();
      const tStep = 0.5 - axLocal / ylen;
      stepAnchor.position.set(y0[0] + ydx * tStep + ynx * 0.04, 0, y0[1] + ydz * tStep + ynz * 0.04);
      stepAnchor.rotation.y = yRotY;
      fitYardSteps(stepAnchor, archHalfW * 2 - 0.06, bhBaseY, brewGroundY, yardPavingHeight, mats);
      bhGroup.add(stepAnchor);
    }

    // 4. VAULTED VICTORIAN BREWERY UNDERCROFT INTERIOR (visible & walkable straight through both open arches!)
    {
      const intD = 5.55; // Interior depth from front wall (z = -0.54) to back brick wall (z = -5.85)
      const intW = ylen - wallThick * 2 + 0.12;
      const intCenterZ = -wallD - (intD - wallD) / 2;

      // Terrain-draped dry sheltered worn flagstone interior floor (starts at inner wall face z = -wallD so zero coplanar overlap with arch stone sills!)
      const intLocalY = (lx, lz) => {
        const wx = yMidX + lx * Math.cos(yRotY) + lz * Math.sin(yRotY);
        const wz = yMidZ - lx * Math.sin(yRotY) + lz * Math.cos(yRotY);
        return Math.max(floorTopY, (brewGroundY(wx, wz) - bhBaseY) + 0.07);
      };
      const floorSpanD = intD - wallD + 0.25;
      const floorCenterZ = -wallD - floorSpanD / 2;
      const floorGeo = new THREE.PlaneGeometry(intW + 0.5, floorSpanD, 8, 8);
      floorGeo.rotateX(-Math.PI / 2);
      const fPos = floorGeo.attributes.position;
      for (let i = 0; i < fPos.count; i++) {
        const lx = fPos.getX(i);
        const lz = fPos.getZ(i) + floorCenterZ;
        fPos.setY(i, intLocalY(lx, lz));
      }
      floorGeo.computeVertexNormals();
      const floorMat = mats.makeTiledMat(mats.sets.flagstone, 2.2, 2.2, 0.84, 0.04).clone();
      floorMat.color = new THREE.Color('#b8ae9c');
      floorMat.defines = { ...(floorMat.defines || {}), SITE_SHELTERED: 1 };
      const intFloor = new THREE.Mesh(floorGeo, floorMat);
      intFloor.position.set(0, 0, floorCenterZ);
      intFloor.receiveShadow = true;
      arcadeGroup.add(intFloor);

      const drainGrate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, intD - 1.2), mats.ironDark);
      drainGrate.position.set(0, intLocalY(0, intCenterZ) + 0.01, intCenterZ);
      arcadeGroup.add(drainGrate);

      // Aged limewashed lower interior brick lining (classic Victorian brewery hygiene & natural interior bounce!)
      const limeBrickMat = mats.makeTiledMat(mats.sets.brickBrewery, 2.4, 1.4, 0.94, 0.028).clone();
      limeBrickMat.color = new THREE.Color('#d8cfc0');
      const backIntWall = new THREE.Mesh(new THREE.PlaneGeometry(intW + 0.1, archZoneH), limeBrickMat);
      backIntWall.position.set(0, archZoneH / 2, -intD + 0.04);
      backIntWall.receiveShadow = true;
      arcadeGroup.add(backIntWall);

      for (const side of [-1, 1]) {
        const sideIntWall = new THREE.Mesh(new THREE.PlaneGeometry(intD, archZoneH), limeBrickMat);
        sideIntWall.position.set(side * (intW / 2 - 0.04), archZoneH / 2, -intD / 2);
        sideIntWall.rotation.y = -side * Math.PI / 2;
        sideIntWall.receiveShadow = true;
        arcadeGroup.add(sideIntWall);
      }

      // Solid timber-beamed & brick-soffit undercroft ceiling (y = 3.55 .. 3.70m)
      const soffit = new THREE.Mesh(new THREE.PlaneGeometry(intW + 0.4, intD + 0.3), mats.brickBrewery);
      soffit.rotation.x = Math.PI / 2;
      soffit.position.set(0, archZoneH - 0.04, -intD / 2);
      arcadeGroup.add(soffit);

      for (let bx = -2.4; bx <= 2.45; bx += 1.2) {
        const joist = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, intD - 0.1), mats.woodDark);
        joist.position.set(bx, archZoneH - 0.17, -intD / 2);
        arcadeGroup.add(joist);
      }
      const crossGirder = new THREE.Mesh(new THREE.BoxGeometry(intW + 0.1, 0.28, 0.28), mats.woodDark);
      crossGirder.position.set(0, archZoneH - 0.22, -3.1);
      arcadeGroup.add(crossGirder);

      // Warm interior Victorian bulkhead gas lamp illuminating the vaulted undercroft so details shine from the yard!
      const intLampShade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.14, 12), mats.ironDark);
      intLampShade.position.set(0, 3.05, -2.6);
      arcadeGroup.add(intLampShade);
      const intBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#ffdf9e' })
      );
      intBulb.position.set(0, 2.96, -2.6);
      arcadeGroup.add(intBulb);
      const intLight = new THREE.PointLight(0xffcb82, 5.5, 11.5, 1.5);
      intLight.position.set(0, 2.85, -2.45);
      arcadeGroup.add(intLight);

      // Burnished brewing copper material for the Victorian Lawrence wort refrigerator & racking pipes
      const burnishedCopper = new THREE.MeshStandardMaterial({
        color: '#c8723e', roughness: 0.30, metalness: 0.85
      });

      // --- WEST BAY (x = +archCenterOffset, right-hand arch viewed from yard): Oak Ale Cask Stillage & Racking ---
      for (const sz of [-2.45, -3.25]) {
        const bearer = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.18, 0.18), mats.woodDark);
        bearer.position.set(archCenterOffset + 0.05, floorTopY + 0.40, sz);
        arcadeGroup.add(bearer);
        for (const px of [archCenterOffset - 0.90, archCenterOffset + 0.05, archCenterOffset + 1.00]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), mats.brickBrewery);
          pier.position.set(px, floorTopY + 0.17, sz);
          arcadeGroup.add(pier);
        }
      }
      // 3 lying Lion Brewery oak hogsheads racked on the oak stillage + 3 upright casks against the rear brick wall!
      for (const rx of [archCenterOffset - 0.72, archCenterOffset + 0.04, archCenterOffset + 0.80]) {
        const cask = createBeerBarrel(mats, { scale: 1.02, lying: true });
        cask.position.set(rx, floorTopY + 0.82, -2.85);
        cask.rotation.y = Math.PI / 2;
        arcadeGroup.add(cask);
      }
      for (const [ux, uz] of [[archCenterOffset - 0.65, -4.65], [archCenterOffset + 0.15, -4.75], [archCenterOffset + 0.88, -4.55]]) {
        const uCask = createBeerBarrel(mats, { scale: 0.98 });
        uCask.position.set(ux, floorTopY + 0.44, uz);
        arcadeGroup.add(uCask);
      }
      // Overhead copper racking downpipe & brass tap descending from 1st-floor fermenting/brewing deck
      const rackPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.15, 12), burnishedCopper);
      rackPipe.position.set(archCenterOffset + 0.04, floorTopY + 2.50, -2.85);
      arcadeGroup.add(rackPipe);
      const rackValve = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 14), mats.brassBarrelCollar || mats.ironDark);
      rackValve.position.set(archCenterOffset + 0.04, floorTopY + 1.54, -2.76);
      arcadeGroup.add(rackValve);

      // --- EAST BAY (x = -archCenterOffset, left-hand arch viewed from yard): Copper Wort Refrigerator (Ref. c) ---
      const refX = -archCenterOffset - 0.05;
      const refZ = -2.95;
      const refBaseY = intLocalY(refX, refZ);
      // Cast-iron end stanchions supporting the vertical corrugated copper cooler bank
      for (const side of [-0.82, 0.82]) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.15, 0.34), mats.ironDark);
        st.position.set(refX + side, refBaseY + 1.28, refZ);
        arcadeGroup.add(st);
      }
      // Hammered copper collecting trough beneath the wort refrigerator
      const catchTrough = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.32, 0.62), burnishedCopper);
      catchTrough.position.set(refX, refBaseY + 0.54, refZ);
      arcadeGroup.add(catchTrough);
      for (const lx of [-0.76, 0.76]) {
        for (const lz of [-0.22, 0.22]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), mats.ironDark);
          leg.position.set(refX + lx, refBaseY + 0.21, refZ + lz);
          arcadeGroup.add(leg);
        }
      }
      // 12 stacked horizontal gleaming copper wort-cooling tubes
      for (let tIdx = 0; tIdx < 12; tIdx++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 1.58, 12), burnishedCopper);
        tube.rotation.z = Math.PI / 2;
        tube.position.set(refX, refBaseY + 0.80 + tIdx * 0.125, refZ);
        arcadeGroup.add(tube);
      }
      // Twin copper wort & cold-liquor supply pipes ascending through ceiling beams to upper brewhouse floors
      for (const [px, pz, pr] of [[refX - 0.55, refZ - 0.14, 0.062], [refX + 0.55, refZ - 0.14, 0.052]]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 1.55, 12), burnishedCopper);
        pipe.position.set(px, refBaseY + 2.82, pz);
        arcadeGroup.add(pipe);
      }
      // Heavy plank oak & iron-strapped doorway in the rear-east interior wall connecting to Engine Room (d1)
      const engDoorY = intLocalY(refX, -intD + 0.09);
      const engDoor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.18, 0.09), mats.woodOak);
      engDoor.position.set(refX, engDoorY + 1.09, -intD + 0.09);
      arcadeGroup.add(engDoor);
      for (const sy of [0.55, 1.68]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.12), mats.ironDark);
        strap.position.set(refX, engDoorY + sy, -intD + 0.09);
        arcadeGroup.add(strap);
      }
    }

    // 5. Painted weathered cream symmetrical 4-corner scalloped signboard on Market-Square-facing gable wall (p1 -> p2)!
    const g0 = bp[1], g1 = bp[2];
    const gdx = g1[0] - g0[0], gdz = g1[1] - g0[1];
    const glen = Math.hypot(gdx, gdz);
    const gnx = gdz / glen, gnz = -gdx / glen;
    const gRotY = Math.atan2(gnx, gnz);
    const gmx = (g0[0] + g1[0]) / 2, gmz = (g0[1] + g1[1]) / 2;

    const signPanel = new THREE.Mesh(new THREE.PlaneGeometry(5.85, 3.20), mats.signBreweryGable);
    signPanel.rotation.y = gRotY;
    signPanel.position.set(gmx + gnx * 0.045, h - 1.82, gmz + gnz * 0.045);
    bhGroup.add(signPanel);

    // 6. Rooftop Wooden Louvred Steam Lantern Cupola
    const lantern = new THREE.Group();
    lantern.position.set(cx, h + 2.75, cz);
    const lBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.22, 2.0), mats.woodDark);
    lBody.position.y = 0.61;
    lantern.add(lBody);
    for (let sy = 0.22; sy <= 1.05; sy += 0.16) {
      const slatX = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.07, 2.08), mats.whitePaint);
      slatX.position.y = sy;
      lantern.add(slatX);
    }
    const lRoof = new THREE.Mesh(new THREE.ConeGeometry(1.82, 0.92, 4), mats.slateRoof);
    lRoof.rotation.y = Math.PI / 4;
    lRoof.position.y = 1.64;
    lantern.add(lRoof);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.032, 2.3, 6), mats.ironDark);
    rod.position.y = 3.1;
    lantern.add(rod);
    markDetailNoShadow(lantern);
    bhGroup.add(lantern);

    // 7. Exterior Iron Sack-Hoist Beam & Pulley projecting out over Brewery Yard
    const hoist = new THREE.Group();
    hoist.position.set(yMidX, h - 0.75, yMidZ);
    hoist.rotation.y = yRotY;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 1.45), mats.ironDark);
    beam.position.set(0, 0, 0.68);
    hoist.add(beam);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), mats.ironDark);
    brace.rotation.x = 0.65;
    brace.position.set(0, -0.45, 0.45);
    hoist.add(brace);
    const pulley = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 6, 12), mats.ironDark);
    pulley.rotation.y = Math.PI / 2;
    pulley.position.set(0, -0.22, 1.25);
    hoist.add(pulley);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 6.2, 6), mats.woodOak);
    rope.position.set(0, -3.3, 1.25);
    hoist.add(rope);
    bhGroup.add(hoist);

    // 8. Wall gas lantern on Brewhouse facing yard (centered cleanly on the solid central brick pier between both arches & 1st-floor windows!)
    const cLamp = createGasLamp(mats, { isWallBracket: true });
    cLamp.group.position.set(y0[0] + ydx * 0.50 + ynx * 0.05, 3.65, y0[1] + ydz * 0.50 + ynz * 0.05);
    cLamp.group.rotation.y = yRotY;
    bhGroup.add(cLamp.group);
    lights.push(cLamp.light);

    // 9. Keep both open archways clear by grouping the exterior casks cleanly against the 3 brick piers!
    for (const [t, offset] of [[0.055, 0.46], [0.5, 0.46], [0.5, 1.16], [0.945, 0.46]]) {
      const b = createBeerBarrel(mats, { scale: 0.96 });
      const bx = y0[0] + ydx * t + ynx * offset;
      const bz = y0[1] + ydz * t + ynz * offset;
      b.position.x = bx;
      b.position.y += brewGroundY(bx, bz) + 0.04;
      b.position.z = bz;
      b.rotation.y = yRotY;
      root.add(b);
    }
  }

  // (d1) Engine Room — 3-Story Trapezoid
  root.add(buildQuadRangeBlock({
    pts: P.engineRoom.pts, height: P.engineRoom.h, pitchH: 2.35,
    roofSet: 'slateTile', brickType: 'brickRed', yardEdgeIdx: 2,
    floors: 3, windowStyle: 'diamond', windowLights: 2, groundFn: brewGroundY, mats, label: 'd: Engine Room (3 fls)'
  }));

  // (d2) Mash Tun & Hopper — 3-Story Trapezoid
  root.add(buildQuadRangeBlock({
    pts: P.mashTun.pts, height: P.mashTun.h, pitchH: 2.25,
    roofSet: 'slateTile', brickType: 'brickBrewery', yardEdgeIdx: 2,
    floors: 3, windowStyle: 'diamond', windowLights: 3, groundFn: brewGroundY, mats, label: 'd: Mash Tun & Hopper (3 fls)'
  }));

  // (f/g) Fermenting & Tun Room — 2-Story Trapezoid reaching Back Lane
  root.add(buildQuadRangeBlock({
    pts: P.fermenting.pts, height: P.fermenting.h, pitchH: 1.85,
    roofSet: 'breweryClayTile', brickType: 'brickBrewery', yardEdgeIdx: 2,
    floors: 2, windowStyle: 'diamond', windowLights: 3, groundFn: brewGroundY, mats, label: 'f/g: Fermenting & Tun Room (2 fls)'
  }));

  // (g-wing) SE Back Lane L-Wing of Fermenting & Tun Room
  root.add(buildQuadRangeBlock({
    pts: P.tunWingL.pts, height: P.tunWingL.h, pitchH: 1.45,
    roofSet: 'breweryClayTile', brickType: 'brickRed', yardEdgeIdx: 0,
    floors: 2, windowStyle: 'diamond', windowLights: 2, hasDoors: false, groundFn: brewGroundY, mats, label: 'g: Tun Room Back Lane L-Wing'
  }));

  // =========================================================================
  // 4. NORTH-WEST RANGE — EXACT 1899 SURVEY PLAN POLYGONS!
  //    Rear Bottling Range behind Garden -> Wine & Spirit Stores -> Chamfered Office -> Tapered 75ft Beer/Bottling Stores
  // =========================================================================
  root.add(buildQuadRangeBlock({
    pts: P.bottlingRearW.pts, height: P.bottlingRearW.h, pitchH: 1.4,
    roofSet: 'breweryClayTile', brickType: 'brickWarm', yardEdgeIdx: 0,
    floors: 1, windowStyle: 'diamond', windowLights: 2, hasDoors: false, groundFn: brewGroundY, mats, label: 'h: Bottling Store Rear W'
  }));
  root.add(buildQuadRangeBlock({
    pts: P.bottlingRearM.pts, surfaceHeight: gardenPavingHeight, height: P.bottlingRearM.h + 0.04, pitchH: 1.4,
    roofSet: 'breweryClayTile', brickType: 'brickWarm', yardEdgeIdx: 0,
    floors: 1, windowStyle: 'diamond', windowLights: 2, hasDoors: true, groundFn: brewGroundY, mats, label: 'h: Bottling Store Rear M'
  }));
  root.add(buildQuadRangeBlock({
    pts: P.bottlingRearE.pts, height: P.bottlingRearE.h, pitchH: 1.38,
    roofSet: 'breweryClayTile', brickType: 'brickWarm', yardEdgeIdx: 0,
    floors: 1, windowStyle: 'diamond', windowLights: 2, hasDoors: false, groundFn: brewGroundY, mats, label: 'h: Bottling Store Rear E'
  }));

  // (I) Wine Store & 1st Spirit Store (1 fl)
  root.add(buildQuadRangeBlock({
    pts: P.wineStore.pts, height: P.wineStore.h, pitchH: 1.4,
    roofSet: 'breweryClayTile', brickType: 'brickBrewery', yardEdgeIdx: 0,
    floors: 1, windowStyle: 'diamond', windowLights: 3, groundFn: brewGroundY, mats, label: 'I: Wine & 1st Spirit Store (1 fl)'
  }));

  // (k) 2nd Spirit Store & Hop Loft (2 fls) + Exterior Wooden Step-Ladder on exact yard wall!
  root.add(buildQuadRangeBlock({
    pts: P.spiritLoft.pts, height: P.spiritLoft.h, pitchH: 1.7,
    roofSet: 'breweryClayTile', brickType: 'brickRed', yardEdgeIdx: 0,
    floors: 2, windowStyle: 'sash', windowLights: 1, groundFn: brewGroundY, mats, label: 'k: 2nd Spirit Store & Hop Loft (2 fls)'
  }));
  {
    // Place exterior wooden step-ladder & upper loft doorway flush on exact p0->p1 yard face of spiritLoft!
    const sp0 = P.spiritLoft.pts[0], sp1 = P.spiritLoft.pts[1];
    const sdx = sp1[0] - sp0[0], sdz = sp1[1] - sp0[1];
    const slen = Math.hypot(sdx, sdz);
    const snx = sdz / slen, snz = -sdx / slen;
    const sRotY = Math.atan2(snx, snz);

    const loftStair = new THREE.Group();
    loftStair.position.set(sp0[0] + sdx * 0.28, brewPolyGround(P.spiritLoft.pts).baseY, sp0[1] + sdz * 0.28);
    loftStair.rotation.y = sRotY;

    const loftY = 2.62;
    const loftDoor = createDoor({ w: 1.05, h: 1.95, mats, hasStep: false, doorMat: mats.woodDark });
    loftDoor.position.set(0, loftY + 0.02, 0.02);
    loftStair.add(loftDoor);

    // Span the ground-floor double doors so neither post obstructs a leaf.
    const landingHalf = 1.13;
    const landing = new THREE.Mesh(new THREE.BoxGeometry(2 * landingHalf, 0.12, 0.95), mats.woodDark);
    landing.position.set(0, loftY - 0.04, 0.50);
    loftStair.add(landing);
    for (const sx of [-1.04, 1.04]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, loftY, 0.10), mats.woodDark);
      post.position.set(sx, loftY / 2, 0.90);
      loftStair.add(post);
    }

    const runX = 1.75;
    const stairLen = Math.hypot(runX, loftY);
    const stairAng = Math.atan2(loftY, runX);
    for (const sz of [0.22, 0.82]) {
      const str = new THREE.Mesh(new THREE.BoxGeometry(stairLen, 0.14, 0.06), mats.woodOak);
      str.position.set(-landingHalf - runX / 2, loftY / 2, sz);
      str.rotation.z = stairAng;
      loftStair.add(str);
    }
    for (let i = 1; i <= 10; i++) {
      const t = i / 11;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.60), mats.woodOak);
      tread.position.set(-landingHalf - runX * (1 - t), loftY * t, 0.52);
      loftStair.add(tread);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(stairLen + 0.1, 0.06, 0.06), mats.woodDark);
    rail.position.set(-landingHalf - runX / 2, loftY / 2 + 0.88, 0.86);
    rail.rotation.z = stairAng;
    loftStair.add(rail);
    const botPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.92, 0.09), mats.woodDark);
    botPost.position.set(-landingHalf - runX, 0.46, 0.86);
    loftStair.add(botPost);

    setShadow(loftStair, true, true);
    root.add(loftStair);
  }

  // (l) Chamfered 5-Sided Manager's & Lofty Office (2 fls, exact beveled yard corner from 1899 Plan!)
  {
    const op = P.office.pts; // [p0(BL-yard), p1(chamfer-top), p2(chamfer-bot), p3(MP-north), p4(BL-north)]
    const oh = P.office.h;
    const offInfo = brewPolyGround(op);
    const offG = new THREE.Group();
    offG.position.y = offInfo.baseY;
    offG.add(createFoundationSkirt({ polyLocal: op, depth: offInfo.skirtDepth, mats, brickType: 'brickRed' }));
    offG.add(createPolygonPrism(op, oh, mats, 'brickRed', 0.015));
    // Pitched clay-tile roof projecting cleanly over the chamfered corner like an overhanging porch eave!
    const roofB0 = [op[2][0], op[1][1] + (op[1][1] - op[0][1]) * 0.25];
    offG.add(createQuadGableRoof({
      pA0: op[0], pA1: op[4],
      pB0: roofB0, pB1: op[3],
      yBase: oh, pitchH: 1.75, gutterEdge: 0, overhangEave: 0.22, overhangGable: 0.02,
      roofSet: 'breweryClayTile', gableBrickType: 'brickRed', mats
    }));
    decoratePolygonEdge(offG, op[0], op[1], {
      height: oh, floors: 2, windowStyle: 'sash', windowLights: 2, hasDoors: false, mats
    });
    // Entrance doorway tucked right into the beveled chamfer edge (p1 -> p2)!
    const cdx = op[2][0] - op[1][0], cdz = op[2][1] - op[1][1];
    const clen = Math.hypot(cdx, cdz);
    const oDoor = createDoor({ w: 1.05, h: 2.22, mats, hasStep: false, doorMat: mats.woodGreen });
    oDoor.position.set((op[1][0] + op[2][0]) / 2 + (cdz / clen) * 0.03, 0, (op[1][1] + op[2][1]) / 2 + (-cdx / clen) * 0.03);
    oDoor.rotation.y = Math.atan2(cdz / clen, -cdx / clen);
    fitYardSteps(oDoor, 1.05, offInfo.baseY, brewGroundY, yardPavingHeight, mats);
    offG.add(oDoor);
    offG.add(createPolygonCollider(op, oh, 'isBreweryCollider', 'l: Offices (2 fls)'));
    root.add(offG);
  }

  // (m) Tapered 75ft Beer / Bottling Stores (2 fls, exact 1899 Plan widening toward Back Lane!)
  root.add(buildQuadRangeBlock({
    pts: P.beerStore.pts, height: P.beerStore.h, pitchH: 2.1,
    roofSet: 'breweryClayTile', brickType: 'brickBrewery', yardEdgeIdx: 0,
    floors: 2, windowStyle: 'diamond', windowLights: 3, groundFn: brewGroundY, mats, label: 'm: Beer / Bottling Stores (2 fls)'
  }));

  // =========================================================================
  // Survey note openings on adjoining-premises walls (valuation plan points E–F & G–H)
  //   "Six windows in wall E.F." + "6 ventilating gratings in Wall E.F."
  //   "Four windows in wall G.H."
  // =========================================================================
  {
    const wallEF = [
      [P.wineStore.pts[2], P.wineStore.pts[3]],
      [P.spiritLoft.pts[2], P.spiritLoft.pts[3]],
      [P.office.pts[3], P.office.pts[4]],
      [P.beerStore.pts[2], P.beerStore.pts[3]]
    ];
    const efWins = evenEdgeParams(6, 0.07).map((t) => ({
      kind: 'window', t, y: 1.72, w: 1.08, h: 1.28, style: 'diamond', lights: 2
    }));
    const efGrates = evenEdgeParams(6, 0.11).map((t) => ({
      kind: 'grating', t: (t + 0.045) % 1, y: 0.52, w: 0.56, h: 0.36
    }));
    placeOpeningsAlongEdges(root, wallEF, [...efWins, ...efGrates], mats, brewGroundY);

    const wallGH = [
      [P.fermenting.pts[0], P.fermenting.pts[1]],
      [P.mashTun.pts[0], P.mashTun.pts[1]],
      [P.engineRoom.pts[0], P.engineRoom.pts[1]],
      [P.brewhouse.pts[0], P.brewhouse.pts[1]]
    ];
    const ghWins = evenEdgeParams(4, 0.12).map((t) => ({
      kind: 'window', t, y: 1.85, w: 1.15, h: 1.42, style: 'diamond', lights: 2
    }));
    placeOpeningsAlongEdges(root, wallGH, ghWins, mats, brewGroundY);
  }

  // =========================================================================
  // 5. BREWERY YARD PROPS (Oak Beer Barrels, Dray Cart, Wall-Mounted Gas Lanterns & Back Lane Gates!)
  // =========================================================================
  // Helper: place props or mount wall gas lanterns flush to any exact CW polygon edge p0 -> p1
  const edgePointAndNormal = (p0, p1, t, offset = 0) => {
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len, nz = -dx / len;
    return {
      x: p0[0] + dx * t + nx * offset,
      z: p0[1] + dz * t + nz * offset,
      rotY: Math.atan2(nx, nz)
    };
  };

  // Oak beer barrels tucked neatly along the Wine Store & Beer Store walls (seated on real sloped yard)
  for (const [edge, ts] of [
    [[P.wineStore.pts[0], P.wineStore.pts[1]], [[0.54, false, 1.0], [0.63, false, 0.95], [0.73, true, 1.02]]],
    [[P.beerStore.pts[0], P.beerStore.pts[1]], [[0.68, false, 1.05], [0.72, false, 1.02], [0.76, true, 1.0], [0.80, false, 0.96]]]
  ]) {
    for (const [t, lying, sc] of ts) {
      const pt = edgePointAndNormal(edge[0], edge[1], t, 0.72);
      const b = createBeerBarrel(mats, { scale: sc, lying });
      b.position.x = pt.x;
      b.position.y += brewGroundY(pt.x, pt.z) + 0.04;
      b.position.z = pt.z;
      b.rotation.y = pt.rotY;
      root.add(b);
    }
  }

  // Horse-drawn Brewery Dray Cart #1 parked neatly in the cobblestone yard (seated on real sloped yard)
  const dray1 = createBreweryDrayCart(mats);
  const d1x = 29.5;
  const d1z = -1.6;
  dray1.position.set(d1x, brewGroundY(d1x, d1z) + 0.04, d1z);
  dray1.rotation.y = 0.05;
  root.add(dray1);

  // Wall-mounted Victorian Yard Gas Lanterns mounted FLUSH onto solid brickwork piers between windows!
  for (const [p0, p1, t, ly] of [
    [P.wineStore.pts[0], P.wineStore.pts[1], 0.46, 2.45],
    [P.spiritLoft.pts[0], P.spiritLoft.pts[1], 0.651, 3.45],
    [P.office.pts[0], P.office.pts[1], 0.84, 3.45],
    [P.beerStore.pts[0], P.beerStore.pts[1], 0.186, 3.55]
  ]) {
    const m = edgePointAndNormal(p0, p1, t, 0.025);
    const lamp = createGasLamp(mats, { isWallBracket: true });
    lamp.group.position.set(m.x, brewGroundY(m.x, m.z) + ly, m.z);
    lamp.group.rotation.y = m.rotY;
    root.add(lamp.group);
    lights.push(lamp.light);
  }

  // BACK LANE CARRIAGE GATES spanning cleanly between exact Back Lane corners of Beer Store & Fermenting Room!
  {
    const bg = new THREE.Group();
    const northCorner = P.beerStore.pts[0];   // ~[75.29, -1.91]
    const southCorner = P.fermenting.pts[3];  // ~[75.19, +1.69]
    const gx = (northCorner[0] + southCorner[0]) / 2;
    const zNorth = northCorner[1];
    const zSouth = southCorner[1];
    const zMid = (zNorth + zSouth) / 2;
    const gateBaseY = brewGroundY(gx, zMid);
    bg.position.y = gateBaseY;
    const gateSpan = Math.max(2.8, (zSouth - zNorth) - 0.56);
    const gateH = 2.65;

    const northPier = createBrickBox(0.55, 3.65, 0.40, mats, 'brickBrewery');
    northPier.position.set(gx, 2.85 - 1.825, zNorth + 0.20);
    northPier.userData.isBreweryCollider = true;
    bg.add(northPier);

    const southPier = createBrickBox(0.55, 3.65, 0.40, mats, 'brickBrewery');
    southPier.position.set(gx, 2.85 - 1.825, zSouth - 0.20);
    southPier.userData.isBreweryCollider = true;
    bg.add(southPier);

    const leafW = gateSpan / 2;
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(gx - 0.12, 0, zMid + side * (gateSpan / 2));
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.10, gateH, leafW), mats.woodOak);
      leaf.position.set(0, gateH / 2, -side * (leafW / 2));
      pivot.add(leaf);
      for (const hy of [0.55, 2.15]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.80), mats.ironDark);
        strap.position.set(0, hy, -side * 0.40);
        pivot.add(strap);
      }
      pivot.rotation.y = side * 1.42; // swung wide open inward
      bg.add(pivot);
    }

    root.add(bg);
  }

  setShadow(root, true, true);

  return {
    group: root,
    lights,
    getChimneyTopWorld: () => {
      root.updateWorldMatrix(true, false);
      return chimneyTopLocal.clone().applyMatrix4(root.matrixWorld);
    },
    registerColliders: () => {
      root.updateWorldMatrix(true, true);
      root.traverse((child) => {
        if (child.userData && child.userData.isBreweryCollider) {
          colliders.addFromObject(child, 0.05, child.userData.label || 'BreweryBuilding');
        }
      });
    }
  };
}

// =========================================================================
// 6. LOT TWO: CROSS-BACK-LANE BREWERY STABLE & CART YARD — EXACT 1899 PLAN POLYGONS!
//    Exact trapezoidal Stables, Cart Shed, Corner Store Room, Chamfered Men's Room,
//    Tilted NE Shed Range (Sugar Store, Covered Open Store, Coopers Shop, Dray Sheds),
//    Curved SE Stone-Paved Yard Wall & Exact Lot Two Grass Garden!
// =========================================================================
export function buildStablesAcrossBackLane(mats, colliders) {
  const root = new THREE.Group();
  root.name = 'BreweryStablesAcrossBackLane';
  root.position.set(STABLES_YARD_LAYOUT.x, 0, STABLES_YARD_LAYOUT.z);
  root.rotation.y = STABLES_YARD_LAYOUT.rotY;
  const lights = [];
  const S = STABLES_PLAN_POLYS;

  // Real 1m EA LiDAR bare-earth elevation sampled in stablesRoot local (nx, nz) coordinates!
  const stGroundY = (nx, nz) => {
    const w = stablesLocalToWorld(nx, nz);
    return getTerrainHeight(w.x, w.z);
  };
  const stPolyGround = (pts) => {
    let sum = 0;
    let minY = Infinity;
    for (const [px, pz] of pts) {
      const y = stGroundY(px, pz);
      sum += y;
      if (y < minY) minY = y;
    }
    const baseY = sum / (pts.length || 1);
    return { baseY, minY, skirtDepth: Math.max(1.0, (baseY - minY) + 0.55) };
  };

  // 1. Exact Polygonal Denner Hill Stone Paved Yard draped onto real sloping terrain!
  const yardCobbleMat = mats.makeTiledMat(mats.sets.cobble, 0.35, 0.35, 0.82, 0.055).clone();
  yardCobbleMat.color = new THREE.Color('#cfc4b0');
  yardCobbleMat.polygonOffset = true;
  yardCobbleMat.polygonOffsetFactor = -4;
  yardCobbleMat.polygonOffsetUnits = -4;
  root.add(createFlatPolyMesh(S.yard.pts, yardCobbleMat, 0.042, stGroundY, 2.8));

  // 2. Exact Polygonal Lot Two Enclosure of Grass / Garden ("W. EAST ESQ.") draped onto the rising Chiltern hillside!
  const gardenMat = new THREE.MeshStandardMaterial({
    color: '#4f6b3a',
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  root.add(createFlatPolyMesh(S.garden.pts, gardenMat, 0.026, stGroundY, 3.2));

  // Timber post-and-rail garden fence along the far NE boundary (W. EAST ESQ., pts[11] -> pts[0]) following the terrain slope!
  {
    const f0 = S.garden.pts[11], f1 = S.garden.pts[0];
    const fdx = f1[0] - f0[0], fdz = f1[1] - f0[1];
    const fLen = Math.hypot(fdx, fdz);
    const fAng = Math.atan2(-fdz, fdx);
    const fCount = Math.max(4, Math.floor(fLen / 2.6));
    const postPts = [];
    for (let i = 0; i <= fCount; i++) {
      const t = i / fCount;
      const px = f0[0] + fdx * t;
      const pz = f0[1] + fdz * t;
      const py = stGroundY(px, pz);
      postPts.push([px, py, pz]);
      const fp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.35, 0.11), mats.woodDark);
      fp.position.set(px, py + 0.48, pz);
      root.add(fp);
    }
    for (let i = 0; i < fCount; i++) {
      const a = postPts[i], b = postPts[i + 1];
      const segLen = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const slope = Math.atan2(b[1] - a[1], segLen);
      for (const fy of [0.42, 0.92]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(segLen, b[1] - a[1]) + 0.04, 0.09, 0.06), mats.woodOak);
        rail.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + fy, (a[2] + b[2]) / 2);
        rail.rotation.order = 'YXZ';
        rail.rotation.y = fAng;
        rail.rotation.z = slope;
        root.add(rail);
      }
    }
  }

  // 3. (n) MODERN 2-STORY 7-STALL STABLES & HAY/STRAW LOFT (seated on real LiDAR ground with brick foundation!)
  {
    const stPts = S.stables.pts; // [p0(NE-yard), p1(SW-yard/BackLane), p2(SW-back), p3(NE-back)]
    const h = S.stables.h;
    const wallT = 0.34;
    const dw = 1.26, dh = 2.22;
    const stInfo = stPolyGround(stPts);
    const stG = new THREE.Group();
    stG.position.y = stInfo.baseY;
    stG.add(createFoundationSkirt({ polyLocal: stPts, depth: stInfo.skirtDepth, mats, brickType: 'brickRed' }));
    root.add(stG);

    // 3 solid outer brick walls (Back Lane gable, NW rear wall, NE party wall)
    stG.add(createWallSegment(stPts[1], stPts[2], h, wallT, mats, 'brickRed', false, null));
    stG.add(createWallSegment(stPts[2], stPts[3], h, wallT, mats, 'brickRed', false, null));
    stG.add(createWallSegment(stPts[3], stPts[0], h, wallT, mats, 'brickRed', false, null));

    // Yard-facing wall: p1 (Back Lane 0,0) -> p0 (NE 18.69, 0.66) — outward normal points +Z into Stable Yard!
    const y0 = stPts[1], y1 = stPts[0];
    const ydx = y1[0] - y0[0], ydz = y1[1] - y0[1];
    const ylen = Math.hypot(ydx, ydz);
    const yux = ydx / ylen, yuz = ydz / ylen;
    const ynx = -ydz / ylen, ynz = ydx / ylen; // points +Z into yard
    const yRotY = Math.atan2(ynx, ynz);

    // Helper: point at distance `s` along yard wall (inset inward by `wallT / 2` so outer wall face aligns cleanly at stPts[1]->stPts[0])
    const yardPt = (s, inset = wallT / 2) => [
      y0[0] + yux * s - ynx * inset,
      y0[1] + yuz * s - ynz * inset
    ];

    // Build ground-floor yard brick piers BETWEEN the 4 REAL open stable doorway cutouts (scaled cleanly to ylen)!
    const doorDists = [0.165, 0.39, 0.62, 0.85].map((t) => t * ylen);
    const stDepth = Math.hypot(stPts[2][0] - stPts[1][0], stPts[2][1] - stPts[1][1]);
    let curS = 0;
    for (const dCenter of doorDists) {
      const segEnd = dCenter - dw / 2;
      if (segEnd - curS > 0.05) {
        stG.add(createWallSegment(yardPt(curS), yardPt(segEnd), dh, wallT, mats, 'brickRed', false, null));
      }
      curS = dCenter + dw / 2;
    }
    if (ylen - curS > 0.05) {
      stG.add(createWallSegment(yardPt(curS), yardPt(ylen), dh, wallT, mats, 'brickRed', false, null));
    }

    // Continuous solid upper brick wall above all 4 open doorways (y = dh .. h)
    const upperWall = createWallSegment(yardPt(0), yardPt(ylen), h - dh, wallT, mats, 'brickRed', false, null);
    upperWall.position.y = dh;
    stG.add(upperWall);

    // Interior hayloft timber floor ceiling & dark stable interior back-drop so open doors show genuine 3D stall depth!
    {
      const stallFloorMat = new THREE.MeshStandardMaterial({ color: '#b49048', roughness: 0.94, metalness: 0.0 });
      const innerStallG = new THREE.Group();
      innerStallG.position.set(y0[0], 0, y0[1]);
      innerStallG.rotation.y = yRotY;

      const innerD = Math.max(4.4, stDepth - 0.7);
      const strawFloor = new THREE.Mesh(new THREE.BoxGeometry(ylen - 0.5, 0.08, innerD), stallFloorMat);
      strawFloor.position.set(ylen / 2, 0.04, -innerD / 2 - 0.28);
      strawFloor.receiveShadow = true;
      innerStallG.add(strawFloor);

      const loftCeiling = new THREE.Mesh(new THREE.BoxGeometry(ylen - 0.5, 0.16, innerD + 0.1), mats.woodDark);
      loftCeiling.position.set(ylen / 2, 2.65, -innerD / 2 - 0.28);
      innerStallG.add(loftCeiling);

      // Dark oak wooden stall partition walls dividing the stalls inside!
      for (const frac of [0.055, 0.278, 0.505, 0.735, 0.945]) {
        const partWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.20, Math.min(4.2, innerD - 0.5)), mats.woodDark);
        partWall.position.set(frac * ylen, 1.10, -Math.min(4.2, innerD - 0.5) / 2 - 0.25);
        innerStallG.add(partWall);
      }
      stG.add(innerStallG);
    }

    stG.add(createQuadGableRoof({
      pA0: stPts[0], pA1: stPts[3],
      pB0: stPts[1], pB1: stPts[2],
      yBase: h, pitchH: 2.3, overhangEave: 0.24, overhangGable: 0.02,
      roofSet: 'breweryClayTile', gableBrickType: 'brickRed', mats
    }));
    stG.add(createPolygonCollider(stPts, h, 'isStablesCollider', 'n: Modern 7-Stall Stables (2 fls)'));

    // Smooth anatomical cross-section lofting helper (guarantees genuine organic equine neck & head curves with smooth normals!)
    const buildLoftedEquinePart = (stations, radialSegs = 16) => {
      const positions = [];
      const indices = [];
      const nSt = stations.length;
      for (let s = 0; s < nSt; s++) {
        const st = stations[s];
        const cy = (st.yTop + st.yBot) * 0.5;
        const ry = Math.max(0.005, (st.yTop - st.yBot) * 0.5);
        const rx = Math.max(0.005, st.halfW);
        for (let j = 0; j < radialSegs; j++) {
          const a = (j / radialSegs) * Math.PI * 2;
          positions.push(Math.cos(a) * rx, cy + Math.sin(a) * ry, st.z);
        }
      }
      for (let s = 0; s < nSt - 1; s++) {
        const row0 = s * radialSegs;
        const row1 = (s + 1) * radialSegs;
        for (let j = 0; j < radialSegs; j++) {
          const jn = (j + 1) % radialSegs;
          indices.push(row0 + j, row0 + jn, row1 + jn);
          indices.push(row0 + j, row1 + jn, row1 + j);
        }
      }
      // Close rear & front pole caps smoothly
      const startCenterIdx = positions.length / 3;
      const st0 = stations[0];
      positions.push(0, (st0.yTop + st0.yBot) * 0.5, st0.z - 0.015);
      for (let j = 0; j < radialSegs; j++) {
        const jn = (j + 1) % radialSegs;
        indices.push(startCenterIdx, jn, j);
      }
      const endCenterIdx = positions.length / 3;
      const stL = stations[nSt - 1];
      const lastRow = (nSt - 1) * radialSegs;
      positions.push(0, (stL.yTop + stL.yBot) * 0.5, stL.z + 0.015);
      for (let j = 0; j < radialSegs; j++) {
        const jn = (j + 1) % radialSegs;
        indices.push(endCenterIdx, lastRow + j, lastRow + jn);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    // Shared smooth lofted anatomical equine geometries (body, arched neck, sculpted horse head!)
    const horseBodyGeo = buildLoftedEquinePart([
      { z: -2.05, yTop: 1.48, yBot: 0.96, halfW: 0.24 },
      { z: -1.70, yTop: 1.56, yBot: 0.88, halfW: 0.34 },
      { z: -1.15, yTop: 1.54, yBot: 0.86, halfW: 0.35 },
      { z: -0.68, yTop: 1.62, yBot: 0.92, halfW: 0.32 }, // withers & deep Shire chest cleanly INSIDE stall (z <= -0.34!)
      { z: -0.36, yTop: 1.52, yBot: 1.04, halfW: 0.23 }
    ], 16);

    // Neck curves cleanly UP from withers (z = -0.52) and OVER the lower door (z = 0.00, door top y = 1.22 -> throat at y = 1.44 = 22cm clear!)
    const horseNeckGeo = buildLoftedEquinePart([
      { z: -0.52, yTop: 1.58, yBot: 1.14, halfW: 0.24 },
      { z: -0.34, yTop: 1.65, yBot: 1.24, halfW: 0.20 },
      { z: -0.16, yTop: 1.75, yBot: 1.34, halfW: 0.165 },
      { z:  0.00, yTop: 1.84, yBot: 1.44, halfW: 0.138 },
      { z:  0.15, yTop: 1.91, yBot: 1.56, halfW: 0.116 },
      { z:  0.26, yTop: 1.93, yBot: 1.67, halfW: 0.104 }
    ], 16);

    // Anatomically sculpted Equine Head (broad flat forehead, deep rounded cheek jowl, slender tapered nose bridge, flared nostrils & velvety muzzle!)
    const horseHeadGeo = buildLoftedEquinePart([
      { z: -0.07, yTop: 0.055, yBot: -0.055, halfW: 0.052 },
      { z: -0.01, yTop: 0.098, yBot: -0.115, halfW: 0.095 },
      { z:  0.05, yTop: 0.112, yBot: -0.218, halfW: 0.118 }, // deep curved equine cheek jowl!
      { z:  0.13, yTop: 0.108, yBot: -0.205, halfW: 0.122 }, // wide forehead & eye orbit
      { z:  0.22, yTop: 0.088, yBot: -0.132, halfW: 0.090 }, // cheekbone tapering cleanly to nose
      { z:  0.32, yTop: 0.072, yBot: -0.080, halfW: 0.068 }, // slender nasal bridge
      { z:  0.41, yTop: 0.064, yBot: -0.066, halfW: 0.066 }, // lower nasal bridge
      { z:  0.48, yTop: 0.062, yBot: -0.072, halfW: 0.082 }, // flared soft nostrils!
      { z:  0.53, yTop: 0.036, yBot: -0.066, halfW: 0.070 }, // upper lip & soft chin
      { z:  0.56, yTop: 0.006, yBot: -0.034, halfW: 0.038 }  // rounded muzzle tip
    ], 18);

    // 4 Split Dutch Stable Doors with open top halves & anatomically sculpted Shire/Dray Horses standing INSIDE the stalls!
    const animatedHorses = [];

    const createStableHorse = (spec) => {
      const hGroup = new THREE.Group();
      const coatMat = new THREE.MeshStandardMaterial({ color: spec.coat, roughness: 0.72, metalness: 0.03 });
      const muzzleMat = new THREE.MeshStandardMaterial({ color: spec.muzzle, roughness: 0.64, metalness: 0.02 });
      const maneMat = new THREE.MeshStandardMaterial({ color: spec.mane, roughness: 0.90, metalness: 0.0 });
      const blazeMat = new THREE.MeshStandardMaterial({ color: '#efe9dd', roughness: 0.78, metalness: 0.0 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: '#110e0c', roughness: 0.10, metalness: 0.18 });
      const innerEarMat = new THREE.MeshStandardMaterial({ color: '#3b2922', roughness: 0.85, metalness: 0.0 });
      const leatherMat = new THREE.MeshStandardMaterial({ color: '#3c2111', roughness: 0.58, metalness: 0.08 });
      const brassMat = new THREE.MeshStandardMaterial({ color: '#cfa34a', roughness: 0.32, metalness: 0.82 });

      // 1. Full Shire Body & Legs standing cleanly INSIDE the stall behind the closed lower door (z = -2.05 .. -0.36!)
      const bodyMesh = new THREE.Mesh(horseBodyGeo, coatMat);
      hGroup.add(bodyMesh);
      for (const [lx, lz] of [[-0.18, -0.58], [0.18, -0.58], [-0.20, -1.72], [0.20, -1.72]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 1.05, 8), coatMat);
        leg.position.set(lx, 0.52, lz);
        hGroup.add(leg);
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.10, 8), eyeMat);
        hoof.position.set(lx, 0.05, lz);
        hGroup.add(hoof);
      }

      // 2. Smooth Lofted Arched Equine Neck rising cleanly OVER the closed lower stable door (22cm vertical clearance!)
      const neckPivot = new THREE.Group();
      neckPivot.position.set(0, 0, 0);
      const neckMesh = new THREE.Mesh(horseNeckGeo, coatMat);
      neckPivot.add(neckMesh);

      // Flowing layered horsehair mane cascading gently down one side of the arched neck crest!
      for (let m = 0; m < 10; m++) {
        const mt = m / 9;
        const mz = -0.44 + mt * 0.66;
        const my = 1.60 + mt * 0.33;
        const lock = new THREE.Mesh(new THREE.ConeGeometry(0.048 - mt * 0.010, 0.28, 6), maneMat);
        lock.scale.set(0.55, 1.0, 1.15);
        lock.position.set(0.078, my - 0.04, mz);
        lock.rotation.set(0.28, 0, -0.52);
        neckPivot.add(lock);
      }

      // 3. Anatomically Sculpted Equine Head pivoted cleanly at the poll (0, 1.85, 0.24)
      const headPivot = new THREE.Group();
      headPivot.position.set(0, 1.85, 0.24);
      headPivot.rotation.set(0.76 + spec.basePitch, spec.baseYaw, 0);
      neckPivot.add(headPivot);

      const headMesh = new THREE.Mesh(horseHeadGeo, coatMat);
      headPivot.add(headMesh);

      // Soft slightly darker velvety muzzle tip cap & subtle mouth cleft line
      const muzzleTip = new THREE.Mesh(new THREE.SphereGeometry(0.074, 12, 10), muzzleMat);
      muzzleTip.scale.set(0.95, 0.72, 0.85);
      muzzleTip.position.set(0, -0.014, 0.515);
      headPivot.add(muzzleTip);

      const mouthLine = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.009, 0.06), eyeMat);
      mouthLine.position.set(0, -0.046, 0.51);
      headPivot.add(mouthLine);

      // Recessed flared dark nostrils on left & right sides of the muzzle
      for (const side of [-1, 1]) {
        const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 6), eyeMat);
        nostril.scale.set(0.45, 1.15, 1.45);
        nostril.position.set(side * 0.068, 0.008, 0.488);
        nostril.rotation.y = side * 0.35;
        headPivot.add(nostril);
      }

      // Authentic Shire white facial blaze or forehead star conforming smoothly to the nasal bridge
      if (spec.blaze === 'full') {
        const blaze = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.016, 0.40), blazeMat);
        blaze.position.set(0, 0.088, 0.28);
        blaze.rotation.x = 0.11;
        headPivot.add(blaze);
      } else if (spec.blaze === 'star') {
        const star = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), blazeMat);
        star.scale.set(0.85, 0.28, 1.25);
        star.position.set(0, 0.106, 0.14);
        headPivot.add(star);
      }

      // Expressive side-set glossy almond equine eyes beneath subtle supraorbital brow arches
      for (const side of [-1, 1]) {
        const brow = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), coatMat);
        brow.scale.set(0.6, 0.55, 1.35);
        brow.position.set(side * 0.106, 0.056, 0.135);
        headPivot.add(brow);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeMat);
        eye.scale.set(0.65, 0.85, 1.15);
        eye.position.set(side * 0.114, 0.028, 0.138);
        headPivot.add(eye);
      }

      // Alert tulip-curved hollow equine ears (outer coat shell + dark inner hollow, curving subtly inward at tips!)
      for (const side of [-1, 1]) {
        const earG = new THREE.Group();
        earG.position.set(side * 0.068, 0.095, 0.005);
        earG.rotation.set(-0.35, side * 0.18, -side * 0.20);
        const earOuter = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.165, 10), coatMat);
        earOuter.scale.set(0.85, 1.0, 0.58);
        earOuter.position.y = 0.082;
        earG.add(earOuter);
        const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.125, 8), innerEarMat);
        earInner.scale.set(0.8, 1.0, 0.35);
        earInner.position.set(0, 0.072, 0.014);
        earG.add(earInner);
        headPivot.add(earG);
      }

      // Soft wispy forelock falling gracefully between the ears onto the forehead
      for (const fx of [-0.016, 0.012]) {
        const lock = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.17, 7), maneMat);
        lock.scale.set(0.9, 1.0, 0.45);
        lock.position.set(fx, 0.118, 0.085);
        lock.rotation.x = 1.32;
        headPivot.add(lock);
      }

      // Fitted brown leather stable headcollar / halter with gleaming brass rings!
      const noseband = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.011, 6, 18), leatherMat);
      noseband.scale.set(0.95, 0.92, 1.0);
      noseband.position.set(0, -0.004, 0.375);
      headPivot.add(noseband);

      const headpiece = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.011, 6, 18), leatherMat);
      headpiece.scale.set(0.96, 1.15, 1.0);
      headpiece.position.set(0, -0.02, -0.005);
      headPivot.add(headpiece);

      for (const side of [-1, 1]) {
        const cheekStrap = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.020, 0.38), leatherMat);
        cheekStrap.position.set(side * 0.095, -0.012, 0.185);
        cheekStrap.rotation.y = -side * 0.09;
        headPivot.add(cheekStrap);
        const cheekRing = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.004, 6, 10), brassMat);
        cheekRing.rotation.y = Math.PI / 2;
        cheekRing.position.set(side * 0.078, -0.005, 0.375);
        headPivot.add(cheekRing);
      }
      const chinRing = new THREE.Mesh(new THREE.TorusGeometry(0.020, 0.0045, 6, 10), brassMat);
      chinRing.rotation.x = Math.PI / 2;
      chinRing.position.set(0, -0.088, 0.365);
      headPivot.add(chinRing);

      hGroup.add(neckPivot);
      animatedHorses.push({ neckPivot, headPivot, baseYaw: spec.baseYaw, basePitch: 0.76 + spec.basePitch, phase: spec.phase });
      return hGroup;
    };

    const horseSpecs = [
      { coat: '#7e4524', muzzle: '#4d2b17', mane: '#2e180b', blaze: 'star', baseYaw: 0.20, basePitch: 0.04, phase: 0.0 },
      { coat: '#b8b6b0', muzzle: '#7c7672', mane: '#4d4b47', blaze: 'none', baseYaw: -0.08, basePitch: -0.02, phase: 1.7 },
      { coat: '#582e17', muzzle: '#351d11', mane: '#161210', blaze: 'full', baseYaw: -0.22, basePitch: 0.06, phase: 3.1 },
      { coat: '#24201e', muzzle: '#1a1817', mane: '#100e0d', blaze: 'full', baseYaw: 0.14, basePitch: 0.02, phase: 4.6 }
    ];

    for (let i = 0; i < 4; i++) {
      const dist = doorDists[i];
      const t = dist / ylen;
      const sx = y0[0] + ydx * t;
      const sz = y0[1] + ydz * t;

      const bayG = new THREE.Group();
      bayG.position.set(sx, 0, sz);
      bayG.rotation.y = yRotY;

      const lowerH = 1.14, upperH = 0.98;

      // Sturdy timber doorway jambs inside the real 34cm brick opening, projecting stone lintel & threshold sill
      for (const side of [-1, 1]) {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.11, dh + 0.04, wallT + 0.06), mats.woodDark);
        jamb.position.set(side * (dw / 2 - 0.02), (dh + 0.04) / 2, -wallT / 2 + 0.01);
        bayG.add(jamb);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.42, 0.20, wallT + 0.10), mats.stone);
      lintel.position.set(0, dh + 0.10, -wallT / 2 + 0.03);
      bayG.add(lintel);
      const thresh = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.30, 0.08, wallT + 0.18), mats.stone);
      thresh.position.set(0, 0.04, -wallT / 2 + 0.06);
      bayG.add(thresh);

      // CLOSED LOWER DUTCH HALF-DOOR (mounted cleanly inside the open doorway at z = 0.00, top at y = 1.22m!)
      const lowerLeaf = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.08, lowerH, 0.07), mats.woodGreen);
      lowerLeaf.position.set(0, 0.06 + lowerH / 2, 0.00);
      bayG.add(lowerLeaf);
      for (const ry of [0.14, 0.06 + lowerH - 0.08]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.08, 0.10, 0.095), mats.woodDark);
        rail.position.set(0, ry, 0.005);
        bayG.add(rail);
      }
      const zBrace = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.09, 0.09), mats.woodDark);
      zBrace.position.set(0, 0.06 + lowerH / 2, 0.005);
      zBrace.rotation.z = 0.72;
      bayG.add(zBrace);
      // Anti-crib iron top strip along y = 1.22m
      const cribCap = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.06, 0.045, 0.10), mats.ironDark);
      cribCap.position.set(0, 0.06 + lowerH + 0.015, 0.00);
      bayG.add(cribCap);
      // Wrought-iron strap hinges & sliding latch bolt
      for (const hy of [0.26, 1.04]) {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.025), mats.ironDark);
        hinge.position.set(-dw / 2 + 0.26, hy, 0.052);
        bayG.add(hinge);
      }
      const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.035), mats.ironDark);
      bolt.position.set(dw / 2 - 0.16, 1.10, 0.055);
      bayG.add(bolt);

      // SWUNG-OPEN UPPER DUTCH HALF-DOOR (hinged cleanly on exterior left jamb, swung 125° open into yard!)
      const upperPivot = new THREE.Group();
      upperPivot.position.set(-dw / 2 + 0.02, 0.06 + lowerH + 0.04, 0.03);
      upperPivot.rotation.y = -2.18;
      const uLeaf = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.08, upperH, 0.065), mats.woodGreen);
      uLeaf.position.set((dw - 0.08) / 2, upperH / 2, 0);
      upperPivot.add(uLeaf);
      for (const ry of [0.06, upperH - 0.06]) {
        const ur = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.08, 0.09, 0.085), mats.woodDark);
        ur.position.set((dw - 0.08) / 2, ry, 0);
        upperPivot.add(ur);
      }
      for (const hy of [0.18, upperH - 0.18]) {
        const uh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.095), mats.ironDark);
        uh.position.set(0.22, hy, 0);
        upperPivot.add(uh);
      }
      bayG.add(upperPivot);

      // Dark oak stall nameplate plaque above the lintel
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.04), mats.woodDark);
      plaque.position.set(0, dh + 0.26, 0.03);
      bayG.add(plaque);

      // Anatomically lofted Shire Horse standing cleanly INSIDE the stall with neck & head arching over the lower door (ZERO intersection!)
      bayG.add(createStableHorse(horseSpecs[i]));

      stG.add(bayG);

      if (i < 3) {
        const tw = ((dist + doorDists[i + 1]) * 0.5) / ylen;
        const wx = y0[0] + ydx * tw + ynx * 0.02;
        const wz = y0[1] + ydz * tw + ynz * 0.02;
        const latWin = createWindow({ w: 1.22, h: 1.12, style: 'diamond', lights: 2, mats });
        latWin.position.set(wx, 1.82, wz);
        latWin.rotation.y = yRotY;
        stG.add(latWin);
        const ventGrate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.06), mats.ironDark);
        ventGrate.position.set(wx + ynx * 0.02, 2.68, wz + ynz * 0.02);
        ventGrate.rotation.y = yRotY;
        stG.add(ventGrate);
      }

      if (i !== 2) {
        const hayWin = createWindow({ w: 1.08, h: 1.18, style: 'diamond', lights: 2, mats });
        hayWin.position.set(sx, 4.05, sz);
        hayWin.rotation.y = yRotY;
        stG.add(hayWin);
      }
    }

    root.userData.animatedHorses = animatedHorses;

    // Projecting Hay & Straw Loft Timber Staging + Iron Sack Hoist at bay 2!
    {
      const stageT = doorDists[2] / ylen;
      const stageG = new THREE.Group();
      stageG.position.set(y0[0] + ydx * stageT, 0, y0[1] + ydz * stageT);
      stageG.rotation.y = yRotY;

      const stageY = 2.95;
      const loftDoor = createDoor({ w: 1.32, h: 2.05, mats, isDouble: true, doorMat: mats.woodGreen });
      loftDoor.position.set(0, stageY, 0.02);
      stageG.add(loftDoor);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 1.25), mats.woodDark);
      deck.position.set(0, stageY - 0.04, 0.62);
      stageG.add(deck);
      for (const sx of [-0.95, 0.95]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.45), mats.woodDark);
        brace.rotation.x = 0.68;
        brace.position.set(sx, stageY - 0.56, 0.50);
        stageG.add(brace);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.95, 0.09), mats.woodDark);
        post.position.set(sx, stageY + 0.48, 1.18);
        stageG.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.07, 0.07), mats.woodDark);
      rail.position.set(0, stageY + 0.92, 1.18);
      stageG.add(rail);

      const hoistBeam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 1.55), mats.ironDark);
      hoistBeam.position.set(0, h - 0.15, 0.72);
      stageG.add(hoistBeam);
      const hoistWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 12), mats.ironDark);
      hoistWheel.rotation.y = Math.PI / 2;
      hoistWheel.position.set(0, h - 0.36, 1.32);
      stageG.add(hoistWheel);
      const hoistRope = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 3.6, 6), mats.woodOak);
      hoistRope.position.set(0, h - 2.15, 1.32);
      stageG.add(hoistRope);

      stG.add(stageG);
    }

    // Back Lane gable iron lattice window (edge p1 -> p2)
    const bmX = (stPts[1][0] + stPts[2][0]) / 2;
    const bmZ = (stPts[1][1] + stPts[2][1]) / 2;
    const roadWin = createWindow({ w: 1.15, h: 1.35, style: 'diamond', lights: 2, mats });
    roadWin.rotation.y = -Math.PI / 2;
    roadWin.position.set(bmX - 0.02, 3.9, bmZ);
    stG.add(roadWin);

    // Wall gas lantern mounted on Stables brickwork pier facing yard (centered between bay 1 hayloft window & bay 2 loft staging)
    const stLamp = createGasLamp(mats, { isWallBracket: true });
    stLamp.group.position.set(y0[0] + ydx * 0.506 + ynx * 0.05, 3.40, y0[1] + ydz * 0.506 + ynz * 0.05);
    stLamp.group.rotation.y = yRotY;
    stG.add(stLamp.group);
    lights.push(stLamp.light);
  }

  // 4. Two-Division Cart Shed with Sliding Doors & Loft Over (seated on real LiDAR ground!)
  {
    const cp = S.cartShed.pts;
    const ch = S.cartShed.h;
    const csInfo = stPolyGround(cp);
    const csG = new THREE.Group();
    csG.position.y = csInfo.baseY;
    csG.add(createFoundationSkirt({ polyLocal: cp, depth: csInfo.skirtDepth, mats, brickType: 'brickBrewery' }));
    csG.add(createPolygonPrism(cp, ch, mats, 'brickBrewery', 0.018));
    csG.add(createQuadGableRoof({
      pA0: cp[0], pA1: cp[3],
      pB0: cp[1], pB1: cp[2],
      yBase: ch, pitchH: 1.70, overhangEave: 0.22, overhangGable: 0.0,
      roofSet: 'breweryClayTile', gableBrickType: 'brickBrewery', mats
    }));
    csG.add(createPolygonCollider(cp, ch, 'isStablesCollider', 'Cart Shed (Sliding Doors & Loft)'));

    const cx = (cp[0][0] + cp[1][0]) / 2, cz = (cp[0][1] + cp[1][1]) / 2;
    const track = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.09, 0.09), mats.ironDark);
    track.position.set(cx, 2.55, cz + 0.08);
    csG.add(track);
    const slideDoorG = new THREE.Group();
    slideDoorG.position.set(cx, 0, cz + 0.06);
    const slideDoor = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.45, 0.08), mats.woodOak);
    slideDoor.position.set(0, 1.225, 0);
    slideDoorG.add(slideDoor);
    // Framed oak cross-ledges, vertical stiles, Z-braces & wrought-iron hanging track straps!
    for (const sx of [-1.16, 0, 1.16]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.45, 0.11), mats.woodDark);
      st.position.set(sx, 1.225, 0.01);
      slideDoorG.add(st);
    }
    for (const ry of [0.14, 1.22, 2.34]) {
      const rl = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 0.11), mats.woodDark);
      rl.position.set(0, ry, 0.01);
      slideDoorG.add(rl);
    }
    for (const sx of [-0.58, 0.58]) {
      const zb = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.11, 0.105), mats.woodDark);
      zb.position.set(sx, 0.68, 0.01);
      zb.rotation.z = sx < 0 ? 0.68 : -0.68;
      slideDoorG.add(zb);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.13), mats.ironDark);
      strap.position.set(sx * 1.45, 2.34, 0.02);
      slideDoorG.add(strap);
    }
    csG.add(slideDoorG);
    const loftWin = createWindow({ w: 1.05, h: 1.05, style: 'louvre', mats });
    loftWin.position.set(cx, 3.65, cz + 0.02);
    csG.add(loftWin);
    root.add(csG);
  }

  // 5. Corner Store Room (seated on real LiDAR ground!)
  {
    const sp = S.storeRoom.pts;
    const sh = S.storeRoom.h;
    const srInfo = stPolyGround(sp);
    const srG = new THREE.Group();
    srG.position.y = srInfo.baseY;
    srG.add(createFoundationSkirt({ polyLocal: sp, depth: srInfo.skirtDepth, mats, brickType: 'brickWarm' }));
    srG.add(createPolygonPrism(sp, sh, mats, 'brickWarm', 0.015));
    srG.add(createQuadGableRoof({
      pA0: sp[0], pA1: sp[3],
      pB0: sp[1], pB1: sp[2],
      yBase: sh, pitchH: 1.82, overhangEave: 0.22, overhangGable: 0.02,
      roofSet: 'breweryClayTile', gableBrickType: 'brickWarm', mats
    }));
    srG.add(createPolygonCollider(sp, sh, 'isStablesCollider', 'Corner Store Room (Loft over)'));

    // Survey point Z — one window on the store's NE return near corner B
    placeOpeningsAlongEdges(srG, [[sp[3], sp[0]]], [{
      kind: 'window', t: 0.42, y: 1.65, w: 1.02, h: 1.22, style: 'diamond', lights: 2
    }], mats);
    root.add(srG);
  }

  // Survey note openings on Lot Two wall A.B. (stables / cart shed / store rear to adjoining premises)
  {
    const wallAB = [
      [S.stables.pts[2], S.stables.pts[3]],
      [S.cartShed.pts[2], S.cartShed.pts[3]],
      [S.storeRoom.pts[2], S.storeRoom.pts[3]]
    ];
    const abLenParts = wallAB.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]));
    const abTotal = abLenParts.reduce((s, v) => s + v, 0) || 1;
    const tX = (abLenParts[0] * 0.48) / abTotal;
    const tY = (abLenParts[0] + abLenParts[1] + abLenParts[2] * 0.45) / abTotal;
    const abItems = [
      { kind: 'window', t: tX, y: 1.68, w: 1.08, h: 1.28, style: 'diamond', lights: 2 },
      { kind: 'window', t: tY, y: 1.68, w: 1.08, h: 1.28, style: 'diamond', lights: 2 }
    ];
    const grateCandidates = [];
    for (let i = 0; i < 12 && grateCandidates.length < 8; i++) {
      const t = 0.05 + (i / 11) * 0.90;
      if (Math.abs(t - tX) < 0.045 || Math.abs(t - tY) < 0.045) continue;
      grateCandidates.push(t);
    }
    for (const t of grateCandidates.slice(0, 8)) {
      abItems.push({ kind: 'grating', t, y: 0.48, w: 0.54, h: 0.34 });
    }
    placeOpeningsAlongEdges(root, wallAB, abItems, mats, stGroundY);
  }

  // 6. (p) 1-Story Chamfered Men's / Harness Room (seated on real LiDAR ground!)
  {
    const mp = S.mensRoom.pts;
    const mh = S.mensRoom.h;
    const mrInfo = stPolyGround(mp);
    const mrG = new THREE.Group();
    mrG.position.y = mrInfo.baseY;
    mrG.add(createFoundationSkirt({ polyLocal: mp, depth: mrInfo.skirtDepth, mats, brickType: 'brickRed' }));
    mrG.add(createPolygonPrism(mp, mh, mats, 'brickRed', 0.015));
    mrG.add(createQuadGableRoof({
      pA0: mp[0], pA1: mp[1],
      pB0: [mp[0][0], mp[2][1]], pB1: mp[2],
      yBase: mh, pitchH: 1.12, overhangEave: 0.16, overhangGable: 0.04,
      roofSet: 'breweryClayTile', gableBrickType: 'brickRed', mats
    }));
    mrG.add(createPolygonCollider(mp, mh, 'isStablesCollider', "p: Men's Room / Harness Room"));

    const mCx = mp[0][0] + 0.02;
    const mCz = (mp[0][1] + mp[4][1]) / 2;
    const pDoor = createDoor({ w: 0.96, h: 2.02, mats, doorMat: mats.woodDark });
    pDoor.rotation.y = Math.PI / 2;
    pDoor.position.set(mCx, 0, mCz - 0.9);
    mrG.add(pDoor);
    const pWin = createWindow({ w: 0.95, h: 1.05, style: 'diamond', lights: 2, mats });
    pWin.rotation.y = Math.PI / 2;
    pWin.position.set(mCx, 1.55, mCz + 0.9);
    mrG.add(pWin);
    root.add(mrG);
  }

  // 7. (o) NE SHED RANGE (SUGAR STORE -> COVERED OPEN -> COOPERS SHOP -> DRAY SHEDS, seated cleanly with deep hillside footings!)
  {
    const full = S.shedRangeAll.pts; // [p0(SE-outer), p1(SE-yard), p2(NW-yard), p3(NW-outer)]
    const sh = S.shedRangeAll.h;
    const shedInfo = stPolyGround(full);
    const shedG = new THREE.Group();
    shedG.position.y = shedInfo.baseY;
    const shedSkirt = Math.max(1.45, shedInfo.skirtDepth + 0.35);
    root.add(shedG);

    // Continuous pitched clay-tile roof following exact tilted ridge from Store Room to Dray Sheds SE end!
    shedG.add(createQuadGableRoof({
      pA0: full[0], pA1: full[1],
      pB0: full[3], pB1: full[2],
      yBase: sh, pitchH: 1.55, overhangEave: 0.24, overhangGable: 0.04,
      roofSet: 'breweryClayTile', gableBrickType: 'brickBrewery', mats
    }));

    // Continuous solid brick rear wall along NE outer edge (full[3] -> full[0]) with hillside footing
    shedG.add(createWallSegment(full[3], full[0], sh, 0.40, mats, 'brickBrewery', false, 'isStablesCollider', 0, shedSkirt));
    // SE gable end wall closing Dray Sheds (full[0] -> full[1]) with hillside footing
    shedG.add(createWallSegment(full[0], full[1], sh - 0.02, 0.38, mats, 'brickBrewery', false, 'isStablesCollider', 0, shedSkirt));

    // Helper for enclosed bays (Sugar Store & Coopers Shop) using exact 1899 quad polygons!
    const buildEnclosedBay = (pts, brickType, isCooper, label) => {
      shedG.add(createWallSegment(pts[1], pts[2], sh - 0.04, 0.28, mats, brickType, false, 'isStablesCollider', 0, shedSkirt));
      shedG.add(createWallSegment(pts[0], pts[1], sh - 0.06, 0.24, mats, brickType, false, null, 0, shedSkirt));
      shedG.add(createWallSegment(pts[3], pts[2], sh - 0.06, 0.24, mats, brickType, false, null, 0, shedSkirt));

      const f0 = pts[1], f1 = pts[2];
      const fdx = f1[0] - f0[0], fdz = f1[1] - f0[1];
      const flen = Math.hypot(fdx, fdz);
      const fnx = fdz / flen, fnz = -fdx / flen; // points -X into Stable Yard
      const fRotY = Math.atan2(fnx, fnz);

      const eDoor = createDoor({ w: 1.05, h: 2.15, mats, doorMat: mats.woodDark });
      eDoor.position.set(f0[0] + fdx * 0.72 + fnx * 0.16, 0, f0[1] + fdz * 0.72 + fnz * 0.16);
      eDoor.rotation.y = fRotY;
      shedG.add(eDoor);

      const eWin = createWindow({ w: 1.08, h: 1.08, style: 'diamond', lights: 2, mats });
      eWin.position.set(f0[0] + fdx * 0.28 + fnx * 0.16, 1.95, f0[1] + fdz * 0.28 + fnz * 0.16);
      eWin.rotation.y = fRotY;
      shedG.add(eWin);

      if (isCooper) {
        const [ccx, ccz] = polyCentroid(pts);
        const coopChim = createChimneyStack({ w: 0.72, d: 0.72, h: 1.85, pots: 1, mats });
        coopChim.position.set(ccx + 0.6, sh + 1.25, ccz);
        shedG.add(coopChim);
      }
      shedG.add(createPolygonCollider(pts, sh, 'isStablesCollider', label));
    };

    // 1) Sugar Store (enclosed)
    buildEnclosedBay(S.sugarStore.pts, 'brickWarm', false, 'o: Sugar Store');

    // 2) Covered Open Store (2 open timber-posted bays, posts rooted down to sloped yard)
    {
      const co = S.coveredOpen.pts;
      for (const t of [0.04, 0.50, 0.96]) {
        const px = co[2][0] + (co[1][0] - co[2][0]) * t + 0.18;
        const pz = co[2][1] + (co[1][1] - co[2][1]) * t;
        const postH = sh + shedSkirt;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, postH, 0.22), mats.woodDark);
        post.position.set(px, sh - postH / 2, pz);
        post.castShadow = true;
        shedG.add(post);
      }
    }

    // 3) Coopers Shop (enclosed with stove chimney + cooper's casks seated on real yard ground!)
    buildEnclosedBay(S.coopersShop.pts, 'brickRed', true, 'o: Coopers Shop');
    {
      const cp = S.coopersShop.pts;
      for (let i = 0; i < 4; i++) {
        const t = 0.12 + i * 0.25;
        const b = createBeerBarrel(mats, { scale: 1.04, lying: false });
        const bx = cp[2][0] + (cp[1][0] - cp[2][0]) * t - 0.85;
        const bz = cp[2][1] + (cp[1][1] - cp[2][1]) * t;
        b.position.x = bx;
        b.position.y += stGroundY(bx, bz) + 0.04;
        b.position.z = bz;
        b.rotation.y = -Math.PI / 2;
        root.add(b);
      }
    }

    // 4) Dray Sheds (5 open-fronted timber bays sheltering Dray Carts #2 & #3 seated on real yard ground!)
    {
      const ds = S.draySheds.pts;
      const bays = 5;
      for (let b = 0; b <= bays; b++) {
        const t = b / bays;
        const px = ds[2][0] + (ds[1][0] - ds[2][0]) * t + 0.18;
        const pz = ds[2][1] + (ds[1][1] - ds[2][1]) * t;
        const postH = sh + shedSkirt;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, postH, 0.22), mats.woodDark);
        post.position.set(px, sh - postH / 2, pz);
        post.castShadow = true;
        shedG.add(post);
      }
      const [dcx, dcz] = polyCentroid(ds);
      const dray2 = createBreweryDrayCart(mats);
      dray2.position.set(dcx - 0.2, stGroundY(dcx - 0.2, dcz - 3.6) + 0.04, dcz - 3.6);
      dray2.rotation.y = Math.PI / 2;
      root.add(dray2);

      const dray3 = createBreweryDrayCart(mats);
      dray3.position.set(dcx - 0.2, stGroundY(dcx - 0.2, dcz + 3.4) + 0.04, dcz + 3.4);
      dray3.rotation.y = Math.PI / 2;
      root.add(dray3);

      const shedLamp = createGasLamp(mats, { isWallBracket: true });
      shedLamp.group.position.set(ds[2][0] + 0.07, 2.95, ds[2][1]);
      shedLamp.group.rotation.y = -Math.PI / 2 - 0.036;
      shedG.add(shedLamp.group);
      lights.push(shedLamp.light);
    }
  }

  // 8. Curved SE Brick Boundary Wall following the exact 1899 Plan arc of STONE PAVED YARD (stepped along real slope!)
  {
    const cwPts = S.yard.curvedWallPts;
    for (let i = 0; i < cwPts.length - 1; i++) {
      const ySeg = stGroundY((cwPts[i][0] + cwPts[i + 1][0]) * 0.5, (cwPts[i][1] + cwPts[i + 1][1]) * 0.5);
      root.add(createWallSegment(cwPts[i], cwPts[i + 1], 2.2, 0.36, mats, 'brickBrewery', true, 'isStablesCollider', ySeg, 0.85));
    }
  }

  // 9. Back Lane Enclosing Brick Wall + Animated Pair of Close-Boarded Carriage Doors (seated on real slope!)
  const stableGatePivots = [];
  const stableGateOpenAngle = 1.48;
  let stableGatesOpen = true;
  let currentStableGateAngle = stableGateOpenAngle;
  {
    const blN = S.mensRoom.pts[1]; // exact Back Lane NE curb at SE corner of Men's Room
    const blS = S.yard.curvedWallPts[S.yard.curvedWallPts.length - 1]; // exact Back Lane NE curb at SE end of curved wall
    const blMidZ = (blN[1] + blS[1]) * 0.5;
    const gateZ0 = blMidZ - 2.6, gateZ1 = blMidZ + 2.6;
    const xAtZ = (z) => blN[0] + (blS[0] - blN[0]) * ((z - blN[1]) / ((blS[1] - blN[1]) || 1));
    const pG0 = [xAtZ(gateZ0), gateZ0];
    const pG1 = [xAtZ(gateZ1), gateZ1];
    const closedAngle = Math.atan2(pG1[0] - pG0[0], pG1[1] - pG0[1]);

    root.add(createWallSegment(blN, pG0, 2.2, 0.36, mats, 'brickBrewery', true, 'isStablesCollider', stGroundY((blN[0] + pG0[0]) / 2, (blN[1] + pG0[1]) / 2), 0.75));
    root.add(createWallSegment(pG1, blS, 2.2, 0.36, mats, 'brickBrewery', true, 'isStablesCollider', stGroundY((pG1[0] + blS[0]) / 2, (pG1[1] + blS[1]) / 2), 0.75));

    const gateMidY = stGroundY((pG0[0] + pG1[0]) / 2, (pG0[1] + pG1[1]) / 2);
    for (const [gp, side] of [[pG0, -1], [pG1, 1]]) {
      const gy = gateMidY;
      const pier = createBrickBox(0.62, 3.25, 0.62, mats, 'brickRed');
      pier.position.set(gp[0], gy + 2.45 - 1.625, gp[1]);
      pier.userData.isStablesCollider = true;
      root.add(pier);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.76), mats.stone);
      cap.position.set(gp[0], gy + 2.52, gp[1]);
      root.add(cap);

      const leafW = 2.52;
      const pivot = new THREE.Group();
      pivot.position.set(gp[0] + 0.14, gy, gp[1]);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.075, 2.25, leafW), mats.woodOak);
      leaf.position.set(0, 1.125, -side * (leafW / 2));
      pivot.add(leaf);
      for (const ry of [0.22, 1.14, 2.08]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, leafW), mats.woodDark);
        rail.position.set(0, ry, -side * (leafW / 2));
        pivot.add(rail);
      }
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.11, 2.52), mats.woodDark);
      brace.position.set(0, 1.14, -side * (leafW / 2));
      brace.rotation.x = side * 0.62;
      pivot.add(brace);
      for (const hy of [0.36, 1.92]) {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.07, 0.92), mats.ironDark);
        hinge.position.set(0, hy, -side * 0.48);
        pivot.add(hinge);
      }
      pivot.rotation.y = closedAngle - side * currentStableGateAngle;
      stableGatePivots.push({ pivot, side, closedAngle });
      root.add(pivot);
    }
  }

  // 10. Cast-Iron Yard Hand Water Pump & Stone Horse Trough outside Stables (n) seated on real yard ground!
  const pump = new THREE.Group();
  pump.position.set(8.6, stGroundY(8.6, 1.8) + 0.04, 1.8);
  const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.25, 16), mats.ironDark);
  pCol.position.y = 0.62;
  pump.add(pCol);
  for (const [radius, y, height] of [[.18, .04, .08], [.15, .13, .04], [.134, .92, .1], [.14, 1.23, .05]]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 16), mats.ironDark);
    collar.position.y = y;
    pump.add(collar);
  }
  const spoutPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.08, .92, 0), new THREE.Vector3(-.35, .92, 0),
    new THREE.Vector3(-.41, .89, 0), new THREE.Vector3(-.43, .8, 0)
  ]);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutPath, 12, .04, 10), mats.ironDark);
  pump.add(spout);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.03, .021, .72, 10), mats.ironDark);
  handle.rotation.z = .57;
  handle.position.set(.28, .86, 0);
  pump.add(handle);

  // The original .85 x 1.35 m footprint includes the worn outer bevel.
  const basin = (x, z, r) => {
    const shape = new THREE.Shape();
    shape.moveTo(x - r, z);
    shape.lineTo(-x + r, z).quadraticCurveTo(-x, z, -x, z - r);
    shape.lineTo(-x, -z + r).quadraticCurveTo(-x, -z, -x + r, -z);
    shape.lineTo(x - r, -z).quadraticCurveTo(x, -z, x, -z + r);
    shape.lineTo(x, z - r).quadraticCurveTo(x, z, x - r, z);
    return shape;
  };
  const rim = basin(.41, .66, .065);
  const hollow = basin(.345, .595, .09);
  rim.holes.push(hollow);
  const stone = mats.stone.clone();
  stone.color.set('#a99e8c');
  const trough = new THREE.Mesh(new THREE.ExtrudeGeometry(rim, {
    depth: .42, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 4
  }), stone);
  trough.rotation.x = -Math.PI / 2;
  trough.position.set(-.55, .01, 0);
  const water = new THREE.Mesh(new THREE.ShapeGeometry(hollow, 4), new THREE.MeshStandardMaterial({
    color: '#334541', roughness: .115, metalness: .1
  }));
  water.material.defines.SITE_WATER = 1;
  water.position.z = .35;
  trough.add(water);
  pump.add(trough);
  setShadow(pump, true, true);
  root.add(pump);

  setShadow(root, true, true);

  for (const { pivot } of stableGatePivots) pivot.userData.animated = true;
  for (const { headPivot } of root.userData.animatedHorses || []) headPivot.userData.animated = true;

  const applyStableGateAngles = () => {
    for (const gp of stableGatePivots) {
      gp.pivot.rotation.y = gp.closedAngle - gp.side * currentStableGateAngle;
    }
  };

  return {
    group: root,
    lights,
    setStableGatesOpen: (open, instant = false) => {
      stableGatesOpen = !!open;
      if (instant) {
        currentStableGateAngle = stableGatesOpen ? stableGateOpenAngle : 0.0;
        applyStableGateAngles();
      }
      return stableGatesOpen;
    },
    isStableGatesOpen: () => stableGatesOpen,
    update: (dt, elapsed) => {
      const targetAngle = stableGatesOpen ? stableGateOpenAngle : 0.0;
      const moving = Math.abs(targetAngle - currentStableGateAngle) > 0.0005;
      if (moving) {
        currentStableGateAngle += (targetAngle - currentStableGateAngle) * Math.min(1, dt * 2.2);
        applyStableGateAngles();
      }
      const horses = root.userData.animatedHorses || [];
      for (const h of horses) {
        // Gentle, lifelike Shire horse head nodding & curious look-around from the poll (neck stays 22cm clear of lower door!)
        h.headPivot.rotation.x = h.basePitch + Math.sin(elapsed * 1.10 + h.phase) * 0.055;
        h.headPivot.rotation.y = h.baseYaw + Math.sin(elapsed * 0.52 + h.phase * 1.7) * 0.14;
      }
      return moving;
    },
    registerColliders: () => {
      root.updateWorldMatrix(true, true);
      root.traverse((child) => {
        if (child.userData && child.userData.isStablesCollider) {
          colliders.addFromObject(child, 0.05, child.userData.label || 'BreweryStables');
        }
      });
    }
  };
}
