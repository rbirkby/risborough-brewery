import * as THREE from 'three';
import {
  createBrickBox,
  createWindow,
  createDoor,
  createGableRoof,
  createHipRoof,
  createPolygonPrism,
  createQuadGableRoof,
  createChimneyStack,
  createDownpipe,
  createIvyCluster,
  createPicketFence,
  createGasLamp,
  setShadow
} from './archHelpers.js';
import {
  mapToWorld,
  osmToWorld,
  MALTHOUSE_LAYOUT,
  SQUARE_BUILDINGS,
  OSM_MARKET_REAR_POLYS,
  ROAD_POLYGONS_PX,
  SIDEWALKS,
  GARDEN_POLYGONS_PX
} from './mapLayout.js';

// Shared 4-frond crossed botanical foliage geometry with spherical bent normals for soft volumetric lighting
let sharedLeafClusterGeo = null;
function getSharedLeafClusterGeo() {
  if (sharedLeafClusterGeo) return sharedLeafClusterGeo;

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  // 3 intersecting angled fronds around Y + 1 canopy umbrella frond so trees look lush from both eye-level & aerial views
  const cards = [
    { ry: 0.0, rx: 0.36, rz: 0.08, s: 1.0, oy: 0.0 },
    { ry: Math.PI / 3, rx: -0.34, rz: 0.12, s: 0.96, oy: 0.04 },
    { ry: (2 * Math.PI) / 3, rx: 0.32, rz: -0.10, s: 0.98, oy: -0.04 },
    { ry: 0.55, rx: 1.18, rz: 0.14, s: 0.94, oy: 0.14 }
  ];

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const euler = new THREE.Euler();
  const q = new THREE.Quaternion();
  const quadCorners = [
    [-0.5, -0.5, 0, 0, 0],
    [0.5, -0.5, 0, 1, 0],
    [0.5, 0.5, 0, 1, 1],
    [-0.5, 0.5, 0, 0, 1]
  ];

  let vOffset = 0;
  for (const c of cards) {
    euler.set(c.rx, c.ry, c.rz, 'YXZ');
    q.setFromEuler(euler);
    for (const [qx, qy, qz, u, tv] of quadCorners) {
      v.set(qx * c.s, qy * c.s, qz * c.s).applyQuaternion(q);
      v.y += c.oy;
      positions.push(v.x, v.y, v.z);
      // Spherical bent normals pointing gently outward & up so leaf cards shade smoothly without flat seams
      n.set(v.x, v.y + 0.38, v.z).normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push(u, tv);
    }
    indices.push(vOffset, vOffset + 1, vOffset + 2, vOffset, vOffset + 2, vOffset + 3);
    vOffset += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  sharedLeafClusterGeo = geo;
  return geo;
}

// Helper to orient a tapered wooden trunk/branch cylinder cleanly from p0 to p1
const _branchUp = new THREE.Vector3(0, 1, 0);
function addBarkLimb(parent, p0, p1, rBot, rTop, barkMat, segs = 7) {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  if (len < 0.05) return;
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, len, segs),
    barkMat
  );
  mesh.position.copy(p0).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(_branchUp, dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

// Realistic branching Chiltern deciduous tree (English Oak / Beech / Elm) with semi-transparent botanical leaves!
function createChilternTree(mats, height = 13.5, seed = 1) {
  const g = new THREE.Group();
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const barkMat = mats.treeBark;
  const rBase = height * 0.036;

  // 1. Flared Root Collar + Naturally Curved 2-Segment Tapered Trunk
  const rootFlare = new THREE.Mesh(
    new THREE.CylinderGeometry(rBase * 0.92, rBase * 1.48, height * 0.10, 8),
    barkMat
  );
  rootFlare.position.y = height * 0.05;
  rootFlare.castShadow = true;
  rootFlare.receiveShadow = true;
  g.add(rootFlare);

  const p0 = new THREE.Vector3(0, 0, 0);
  const pMid = new THREE.Vector3((rand() - 0.5) * 0.45, height * 0.22, (rand() - 0.5) * 0.45);
  const pFork = new THREE.Vector3(
    pMid.x + (rand() - 0.5) * 0.55,
    height * (0.37 + rand() * 0.05),
    pMid.z + (rand() - 0.5) * 0.55
  );
  addBarkLimb(g, p0, pMid, rBase, rBase * 0.80, barkMat, 8);
  addBarkLimb(g, pMid, pFork, rBase * 0.80, rBase * 0.62, barkMat, 8);

  // Canopy group (boughs + leaves) for subtle wind sway animation!
  const canopy = new THREE.Group();
  canopy.position.copy(pFork);
  g.add(canopy);

  const leafGeo = getSharedLeafClusterGeo();
  const leafSpots = [];

  // 2. Primary Forking Boughs (5-6 spreading English oak/beech limbs) + Secondary Sub-Branches
  const boughCount = 5 + (seed % 2);
  for (let i = 0; i < boughCount; i++) {
    const az = (i / boughCount) * Math.PI * 2 + (rand() - 0.5) * 0.48;
    const elev = 0.52 + rand() * 0.48; // ~30-57 deg upward
    const bLen = height * (0.28 + rand() * 0.13);
    const bStart = new THREE.Vector3(0, -height * 0.03 * rand(), 0);
    const bEnd = new THREE.Vector3(
      Math.cos(az) * Math.cos(elev) * bLen,
      Math.sin(elev) * bLen,
      Math.sin(az) * Math.cos(elev) * bLen
    );
    addBarkLimb(canopy, bStart, bEnd, rBase * 0.48, rBase * 0.22, barkMat, 6);

    // Mid-bough interior foliage cluster (shade tone)
    leafSpots.push({
      pos: bStart.clone().lerp(bEnd, 0.72),
      scale: height * (0.20 + rand() * 0.06),
      tone: 0
    });

    // 2-3 secondary twigs branching out from each primary bough
    const subCount = 2 + (i % 2);
    for (let j = 0; j < subCount; j++) {
      const subOrigin = bStart.clone().lerp(bEnd, 0.52 + j * 0.22);
      const subAz = az + (j === 0 ? -0.65 : j === 1 ? 0.65 : 0.05) + (rand() - 0.5) * 0.35;
      const subElev = 0.22 + rand() * 0.68;
      const subLen = height * (0.15 + rand() * 0.10);
      const subEnd = subOrigin.clone().add(new THREE.Vector3(
        Math.cos(subAz) * Math.cos(subElev) * subLen,
        Math.sin(subElev) * subLen,
        Math.sin(subAz) * Math.cos(subElev) * subLen
      ));
      addBarkLimb(canopy, subOrigin, subEnd, rBase * 0.22, rBase * 0.09, barkMat, 5);

      // Foliage cluster at secondary branch tip
      leafSpots.push({
        pos: subEnd,
        scale: height * (0.21 + rand() * 0.07),
        tone: subEnd.y > height * 0.26 ? 2 : 1
      });
    }

    // Outer tip foliage cluster on primary bough
    leafSpots.push({
      pos: bEnd.clone().add(new THREE.Vector3(Math.cos(az) * 0.4, 0.35, Math.sin(az) * 0.4)),
      scale: height * (0.23 + rand() * 0.07),
      tone: bEnd.y > height * 0.22 ? 2 : 1
    });
  }

  // Central leader limb & upper crown clusters for a full natural dome silhouette
  const leaderTop = new THREE.Vector3((rand() - 0.5) * 0.8, height * 0.36, (rand() - 0.5) * 0.8);
  addBarkLimb(canopy, new THREE.Vector3(0, 0, 0), leaderTop, rBase * 0.46, rBase * 0.16, barkMat, 6);
  leafSpots.push({ pos: leaderTop.clone().multiplyScalar(0.55), scale: height * 0.25, tone: 0 });
  leafSpots.push({ pos: leaderTop.clone(), scale: height * 0.27, tone: 2 });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + rand() * 0.6;
    leafSpots.push({
      pos: leaderTop.clone().add(new THREE.Vector3(Math.cos(a) * height * 0.14, (rand() - 0.3) * height * 0.08, Math.sin(a) * height * 0.14)),
      scale: height * (0.21 + rand() * 0.06),
      tone: k % 2 === 0 ? 2 : 1
    });
  }

  // 3. Instantiate Semi-Transparent Multi-Frond Botanical Leaf Clusters
  const foliageMats = [mats.foliageDark, mats.foliageMid, mats.foliageLight];
  for (const spot of leafSpots) {
    const m = new THREE.Mesh(leafGeo, foliageMats[spot.tone]);
    m.position.copy(spot.pos);
    m.scale.set(
      spot.scale * (0.95 + rand() * 0.25),
      spot.scale * (0.82 + rand() * 0.22),
      spot.scale * (0.95 + rand() * 0.25)
    );
    m.rotation.set((rand() - 0.5) * 0.42, rand() * Math.PI * 2, (rand() - 0.5) * 0.42);
    m.castShadow = true;
    m.receiveShadow = true;
    canopy.add(m);
  }

  g.userData.canopy = canopy;
  g.userData.swaySeed = seed * 0.37;
  return g;
}

// 1. THE MALTHOUSE (Map Ref 443 on Church End — long brick malting hall + circular brick Malt Kiln & rotating white Oast Cowl!)
function buildMalthouse(mats) {
  const g = new THREE.Group();
  g.name = 'Malthouse443';

  // Main 2-story rectangular malting floor hall (exact OS Map 443 footprint: 15.0m x 29.0m)
  const hallW = MALTHOUSE_LAYOUT.hallW;
  const hallL = MALTHOUSE_LAYOUT.hallL;
  const hallH = 5.6;

  const hallGroup = new THREE.Group();
  hallGroup.position.set(MALTHOUSE_LAYOUT.x, 0, MALTHOUSE_LAYOUT.z);
  hallGroup.rotation.y = MALTHOUSE_LAYOUT.rotY;

  const body = createBrickBox(hallW, hallH, hallL, mats, 'brickBrewery');
  body.position.set(0, hallH / 2, 0);
  body.userData.isSquareCollider = true;
  hallGroup.add(body);

  const roof = createGableRoof({
    width: hallW,
    length: hallL,
    pitchHeight: 3.8,
    overhangX: 0.28,
    overhangZ: 0.28,
    mats,
    roofSet: 'clayTile',
    gableBrickType: 'brickBrewery'
  });
  roof.position.set(0, hallH, 0);
  hallGroup.add(roof);

  // Regular rows of small shuttered/louvred malting-floor ventilation windows along SE (+X) and NW (-X) flanks
  for (let lz = -11.5; lz <= 11.5; lz += 3.8) {
    for (const wy of [1.75, 4.15]) {
      const vent = createWindow({ w: 1.05, h: 0.92, style: 'louvre', mats });
      vent.rotation.y = Math.PI / 2;
      vent.position.set(hallW / 2 + 0.02, wy, lz);
      hallGroup.add(vent);

      const ventBack = createWindow({ w: 1.05, h: 0.92, style: 'louvre', mats });
      ventBack.rotation.y = -Math.PI / 2;
      ventBack.position.set(-hallW / 2 - 0.02, wy, lz);
      hallGroup.add(ventBack);
    }
  }

  // Heavy arched timber barley-loading double door facing Church End / SE yard
  const mDoor = createDoor({ w: 2.2, h: 2.65, mats, isDouble: true, doorMat: mats.woodDark });
  mDoor.rotation.y = Math.PI / 2;
  mDoor.position.set(hallW / 2 + 0.03, 0, 4.2);
  hallGroup.add(mDoor);

  // Cobblestone malthouse courtyard apron (cleanly elevated & polygon-offset above roads/gardens)
  const mYardMat = mats.makeTiledMat(mats.sets.cobble, 6, 9, 0.82, 0.05).clone();
  mYardMat.polygonOffset = true;
  mYardMat.polygonOffsetFactor = -5;
  mYardMat.polygonOffsetUnits = -5;
  const mYard = new THREE.Mesh(new THREE.PlaneGeometry(24, 34), mYardMat);
  mYard.rotation.x = -Math.PI / 2;
  mYard.position.set(5, 0.035, 0);
  mYard.receiveShadow = true;
  hallGroup.add(mYard);

  g.add(hallGroup);

  // Long SE projecting brick wing extending from Malthouse toward Market Square (exact OS map footprint!)
  {
    const wSpec = MALTHOUSE_LAYOUT.wing;
    const wingGroup = new THREE.Group();
    wingGroup.position.set(wSpec.x, 0, wSpec.z);
    wingGroup.rotation.y = wSpec.rotY;

    const wh = 4.6;
    const wingBody = createBrickBox(wSpec.w, wh, wSpec.d, mats, 'brickRed');
    wingBody.position.set(0, wh / 2, 0);
    wingBody.userData.isSquareCollider = true;
    wingGroup.add(wingBody);

    const wingRoof = createGableRoof({
      width: wSpec.d, length: wSpec.w, pitchHeight: 2.1,
      mats, roofSet: 'clayTile', gableBrickType: 'brickRed'
    });
    wingRoof.rotation.y = Math.PI / 2;
    wingRoof.position.set(0, wh, 0);
    wingGroup.add(wingRoof);

    // Shuttered malting/storage windows along SW face (+Z)
    for (let wx = -wSpec.w / 2 + 2.8; wx <= wSpec.w / 2 - 2.5; wx += 4.2) {
      const win = createWindow({ w: 1.05, h: 1.15, style: 'louvre', mats });
      win.position.set(wx, 2.85, wSpec.d / 2 + 0.02);
      wingGroup.add(win);
    }

    // Small projecting corner square block at Market Square end (visible on OS map at (342, 298)!)
    const cornerTip = createBrickBox(4.8, 4.4, 5.4, mats, 'brickRed');
    cornerTip.position.set(wSpec.w / 2 + 1.2, 2.2, 1.4);
    cornerTip.userData.isSquareCollider = true;
    wingGroup.add(cornerTip);

    const tipRoof = createGableRoof({
      width: 4.8, length: 5.4, pitchHeight: 1.9,
      mats, roofSet: 'clayTile', gableBrickType: 'brickRed'
    });
    tipRoof.position.set(wSpec.w / 2 + 1.2, 4.4, 1.4);
    wingGroup.add(tipRoof);

    g.add(wingGroup);
  }

  // ICONIC CIRCULAR BRICK MALT KILN (Oast Kiln) placed directly on exact OS map circle (182.5, 208.5)!
  const kilnX = MALTHOUSE_LAYOUT.kilnWorld.x;
  const kilnZ = MALTHOUSE_LAYOUT.kilnWorld.z;
  const kilnR = MALTHOUSE_LAYOUT.kilnR;
  const kilnH = 7.4;

  const kilnBrickMat = mats.makeScaledBrick(mats.sets.brickChimney, 5.5, 3.4, 0.9);
  const kilnTower = new THREE.Mesh(
    new THREE.CylinderGeometry(kilnR * 0.96, kilnR, kilnH, 28),
    kilnBrickMat
  );
  kilnTower.position.set(kilnX, kilnH / 2, kilnZ);
  kilnTower.castShadow = true;
  kilnTower.receiveShadow = true;
  kilnTower.userData.isSquareCollider = true;
  g.add(kilnTower);

  // Wrought-iron structural tension bands encircling the brick kiln
  for (const by of [2.5, 5.0, 7.0]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(kilnR * 0.99, 0.05, 6, 28), mats.ironDark);
    band.rotation.x = Math.PI / 2;
    band.position.set(kilnX, by, kilnZ);
    g.add(band);
  }

  // Steep conical aged clay-tile Malt Kiln roof
  const kilnRoofH = 6.2;
  const kilnRoofMat = mats.makeTiledMat(mats.sets.clayTile, 6.5, 3.2, 0.84, 0.055);
  const kilnRoof = new THREE.Mesh(new THREE.ConeGeometry(kilnR + 0.42, kilnRoofH, 28), kilnRoofMat);
  kilnRoof.position.set(kilnX, kilnH + kilnRoofH / 2 - 0.1, kilnZ);
  kilnRoof.castShadow = true;
  kilnRoof.receiveShadow = true;
  g.add(kilnRoof);

  // Rotating White Wooden Oast Wind Cowl atop the Kiln!
  const cowlPivot = new THREE.Group();
  cowlPivot.position.set(kilnX, kilnH + kilnRoofH - 0.25, kilnZ);

  const cowlCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.85, 0.7, 14), mats.whitePaint);
  cowlCollar.position.y = 0.28;
  cowlPivot.add(cowlCollar);

  const cowlHood = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.35, 14), mats.whitePaint);
  cowlHood.rotation.z = -0.35;
  cowlHood.position.set(0.35, 1.45, 0);
  cowlPivot.add(cowlHood);

  const cowlMouth = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.60, 0.65, 12), mats.ironDark);
  cowlMouth.rotation.z = Math.PI / 2 - 0.25;
  cowlMouth.position.set(-0.30, 0.95, 0);
  cowlPivot.add(cowlMouth);

  const vane = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.46, 0.06), mats.whitePaint);
  vane.position.set(-1.25, 1.12, 0);
  cowlPivot.add(vane);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.95, 6), mats.ironDark);
  finial.position.set(0.62, 2.75, 0);
  cowlPivot.add(finial);

  g.add(cowlPivot);

  setShadow(g, true, true);
  return { group: g, cowlPivot };
}

// 2. GRAND 3-STORY BANK BUILDING ("The Capital & Counties Bank, Ltd." — exact match to archival Market Square panorama!)
function buildBankBuilding(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.bank.w, d = SQUARE_BUILDINGS.bank.d, h = 9.4;

  const body = createBrickBox(w, h, d, mats, 'brickBrewery');
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Subtle dark slate eaves guttering along the Market Square front (+Z)
  const eavesGutter = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.14, 0.20), mats.ironDark);
  eavesGutter.position.set(0, h - 0.04, d / 2 + 0.10);
  g.add(eavesGutter);

  // Steep pitched Welsh slate roof tucked between raised brick parapet gable ends (exact archival photo!)
  const roof = createGableRoof({
    width: d, length: w - 0.36, pitchHeight: 2.75,
    overhangX: 0.18, overhangZ: 0.02,
    mats, roofSet: 'slateTile', gableBrickType: 'brickBrewery'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  // Raised brick parapet gable coping walls at both ends + left-end chimney stack & right parapet stack
  for (const side of [-1, 1]) {
    const pShape = new THREE.Shape();
    pShape.moveTo(-d / 2 - 0.04, 0);
    pShape.lineTo(d / 2 + 0.04, 0);
    pShape.lineTo(0, 3.05);
    pShape.closePath();
    const pGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.28, bevelEnabled: false });
    pGeo.translate(0, 0, -0.14);
    pGeo.rotateY(Math.PI / 2);
    const parapet = new THREE.Mesh(pGeo, mats.brickBrewery);
    parapet.position.set(side * (w / 2 - 0.16), h - 0.04, 0);
    g.add(parapet);
  }
  // Left parapet gable chimney stack & right corner parapet stack (matching archival panorama silhouette!)
  const leftChim = createChimneyStack({ w: 0.92, d: 0.62, h: 1.45, pots: 2, mats });
  leftChim.position.set(-w / 2 + 0.24, h + 2.45, 0.15);
  g.add(leftChim);
  const rightPier = createChimneyStack({ w: 0.72, d: 0.56, h: 1.05, pots: 1, mats });
  rightPier.position.set(w / 2 - 0.22, h + 2.35, 0.15);
  g.add(rightPier);

  // Signature bright cream/white horizontal signboard fascia ("The Capital & Counties Bank, Ltd.")!
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.58, 0.16), mats.signBankFascia);
  fascia.position.set(0, 3.42, d / 2 + 0.08);
  g.add(fascia);
  const fasciaMoldTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.09, 0.24), mats.stone);
  fasciaMoldTop.position.set(0, 3.74, d / 2 + 0.10);
  g.add(fasciaMoldTop);

  // 5 tall ground-floor bank windows + classical arched stone/white entrance doorway on the right (Duke St corner)
  for (let i = 0; i < 5; i++) {
    const wx = -w / 2 + 1.18 + i * 1.84;
    const gw = createWindow({ w: 1.12, h: 1.92, style: 'sash', mats, hasArchLintel: false });
    gw.position.set(wx, 1.82, d / 2 + 0.02);
    g.add(gw);
  }

  // Grand Classical Arched Bank Entrance with twin white pilasters, semicircular moulded arch & keystone!
  const doorX = w / 2 - 1.38;
  const archDoor = createDoor({ w: 1.24, h: 2.32, mats, hasFanlight: false, doorMat: mats.woodDark });
  archDoor.position.set(doorX, 0, d / 2 + 0.03);
  g.add(archDoor);

  for (const ps of [-0.78, 0.78]) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.55, 0.18), mats.whitePaint);
    pilaster.position.set(doorX + ps, 1.275, d / 2 + 0.09);
    g.add(pilaster);
  }
  const archSurround = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.13, 8, 18, Math.PI), mats.whitePaint);
  archSurround.position.set(doorX, 2.32, d / 2 + 0.09);
  g.add(archSurround);
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.22), mats.whitePaint);
  keystone.position.set(doorX, 3.12, d / 2 + 0.11);
  g.add(keystone);

  // 1ST FLOOR: Left & Right 6-over-6 sashes + Wider Center 3-Light Venetian Window with Wrought-Iron Flower Box!
  for (const wx of [-3.95, 0.0, 3.95]) {
    const isCenter = wx === 0;
    const uw1 = createWindow({
      w: isCenter ? 1.88 : 1.20,
      h: 1.72,
      style: 'sash',
      lights: isCenter ? 3 : 1,
      mats,
      hasArchLintel: false
    });
    uw1.position.set(wx, 5.10, d / 2 + 0.02);
    g.add(uw1);

    if (isCenter) {
      // Decorative wrought-iron windowbox & foliage on the center 1st-floor window sill (visible in archival photo!)
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.24, 0.26), mats.ironDark);
      box.position.set(0, 4.22, d / 2 + 0.15);
      g.add(box);
      const greens = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.22, 0.22), mats.ivyMid);
      greens.position.set(0, 4.38, d / 2 + 0.15);
      g.add(greens);
    }
  }

  // 2ND FLOOR: Three noticeably SHORTER square-ish Georgian sash windows tucked under the eaves!
  for (const wx of [-3.95, 0.0, 3.95]) {
    const uw2 = createWindow({ w: 1.16, h: 1.24, style: 'sash', mats, hasArchLintel: false });
    uw2.position.set(wx, 7.68, d / 2 + 0.02);
    g.add(uw2);
  }

  // Cast-iron downpipe on left corner
  const pipe = createDownpipe(h, mats);
  pipe.position.set(-w / 2 + 0.22, 0, d / 2 + 0.08);
  g.add(pipe);

  setShadow(g, true, true);
  return g;
}

// 3A. HARNESS MAKER CARRIAGE ARCHWAY & SMALL-GABLED LINK BUILDING BEHIND MARKET HALL (exact J.W. 1908 drawing!)
function buildBankLinkBuilding(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.bankLink.w; // 10.40m
  const d = SQUARE_BUILDINGS.bankLink.d; // 8.45m
  const h = 4.95;

  // Main brick building split cleanly around the OPEN recessed Carriage Archway on the left (x = -4.65..-1.95)!
  const archX = -3.30;
  const archW = 2.65;
  const archH = 2.68;

  // Left pier beside the carriageway
  const leftPierW = (archX - archW / 2) - (-w / 2); // ~0.58m
  if (leftPierW > 0.1) {
    const lp = createBrickBox(leftPierW, h, d, mats, 'brickWarm');
    lp.position.set(-w / 2 + leftPierW / 2, h / 2, 0);
    lp.userData.isSquareCollider = true;
    g.add(lp);
  }

  // Main right-hand brick block (right of carriage archway, behind the Market Hall arches!)
  const rightStart = archX + archW / 2;
  const rightW = w / 2 - rightStart; // ~7.18m
  const rightBody = createBrickBox(rightW, h, d, mats, 'brickWarm');
  rightBody.position.set(rightStart + rightW / 2, h / 2, 0);
  rightBody.userData.isSquareCollider = true;
  g.add(rightBody);

  // Upper brick bridge over the open carriage archway (y = archH .. h)
  const bridgeH = h - archH;
  const bridge = createBrickBox(archW, bridgeH, d, mats, 'brickWarm');
  bridge.position.set(archX, archH + bridgeH / 2, 0);
  g.add(bridge);

  // Deeply shadowed carriage archway ceiling & rear courtyard gates (so the archway looks genuinely open & dark!)
  const archBack = new THREE.Mesh(new THREE.BoxGeometry(archW + 0.1, archH, 0.25), mats.ironDark);
  archBack.position.set(archX, archH / 2, -d / 2 + 1.4);
  g.add(archBack);
  const archCeil = new THREE.Mesh(new THREE.BoxGeometry(archW + 0.08, 0.16, d - 1.2), mats.woodDark);
  archCeil.position.set(archX, archH - 0.08, 0.6);
  g.add(archCeil);
  // Subtle dark timber archway posts framing the carriage opening
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, archH, 0.18), mats.woodDark);
    post.position.set(archX + side * (archW / 2 - 0.06), archH / 2, d / 2 - 0.02);
    g.add(post);
  }

  // Iconic arched cream signboard directly over the carriage archway ("W. M. HARRIS • HARNESS MAKER • MARKET & HIGH ST.")!
  const signPanel = new THREE.Mesh(new THREE.BoxGeometry(archW + 0.18, 1.32, 0.08), mats.signHarnessMaker);
  signPanel.position.set(archX, archH + 0.72, d / 2 + 0.05);
  g.add(signPanel);
  const signCap = new THREE.Mesh(new THREE.BoxGeometry(archW + 0.28, 0.08, 0.14), mats.woodDark);
  signCap.position.set(archX, archH + 1.40, d / 2 + 0.06);
  g.add(signCap);

  // Continuous clay-tile pitched roof running cleanly across the link building
  const roof = createGableRoof({
    width: d, length: w, pitchHeight: 3.15,
    overhangZ: 0.06,
    mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  // AUTHENTIC SMALL HALF-TIMBERED GABLE DORMER seated cleanly ON the roof slope directly above the Harness Maker archway!
  {
    const dmW = 2.65;
    const dmLen = 3.20;
    const dmBaseH = 0.72;
    const dmPitch = 1.65;
    const dmZ = d / 2 - dmLen / 2 + 0.02; // front face flush right at z = d/2 + 0.02!
    const dmY = h - 0.12;

    // Lower cream-plaster dormer cheek & window wall
    const dmBox = new THREE.Mesh(new THREE.BoxGeometry(dmW, dmBaseH, dmLen), mats.creamRender);
    dmBox.position.set(archX, dmY + dmBaseH / 2, dmZ);
    g.add(dmBox);

    // Dormer pitched clay-tile roof + cream-plaster front gable triangle
    const dmRoof = createGableRoof({
      width: dmW, length: dmLen, pitchHeight: dmPitch,
      overhangX: 0.16, overhangZ: 0.16,
      mats, roofSet: 'clayTile', gableBrickType: 'brickWarm', halfTimberGable: false
    });
    dmRoof.position.set(archX, dmY + dmBaseH, dmZ);
    g.add(dmRoof);

    // Cream plaster triangular overlay + crisp dark oak half-timber gable frame (king-post + horizontal beam + bargeboards!)
    const triShape = new THREE.Shape();
    triShape.moveTo(-dmW / 2 + 0.04, 0);
    triShape.lineTo(dmW / 2 - 0.04, 0);
    triShape.lineTo(0, dmPitch - 0.08);
    triShape.closePath();
    const triMesh = new THREE.Mesh(new THREE.ShapeGeometry(triShape), mats.creamRender);
    triMesh.position.set(archX, dmY + dmBaseH, d / 2 + 0.025);
    g.add(triMesh);

    const dmTie = new THREE.Mesh(new THREE.BoxGeometry(dmW + 0.06, 0.11, 0.08), mats.woodDark);
    dmTie.position.set(archX, dmY + dmBaseH, d / 2 + 0.05);
    g.add(dmTie);
    const dmKing = new THREE.Mesh(new THREE.BoxGeometry(0.10, dmPitch - 0.10, 0.08), mats.woodDark);
    dmKing.position.set(archX, dmY + dmBaseH + (dmPitch - 0.10) / 2, d / 2 + 0.05);
    g.add(dmKing);
    for (const sx of [-0.62, 0.62]) {
      const studH = dmPitch * (1 - Math.abs(sx) / (dmW / 2)) - 0.12;
      if (studH > 0.15) {
        const stud = new THREE.Mesh(new THREE.BoxGeometry(0.08, studH, 0.07), mats.woodDark);
        stud.position.set(archX + sx, dmY + dmBaseH + studH / 2, d / 2 + 0.05);
        g.add(stud);
      }
    }
    const bargeLen = Math.hypot(dmW / 2 + 0.18, dmPitch);
    const bargeAng = Math.atan2(dmPitch, dmW / 2 + 0.18);
    for (const side of [-1, 1]) {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(bargeLen, 0.12, 0.08), mats.woodDark);
      barge.position.set(archX + side * ((dmW / 2 + 0.18) / 2), dmY + dmBaseH + dmPitch / 2 + 0.02, d / 2 + 0.14);
      barge.rotation.z = -side * bargeAng;
      g.add(barge);
    }

    // Crisp horizontal 4-light dormer casement window tucked across the base of the small gable dormer!
    const dmWin = createWindow({ w: 2.05, h: 0.56, style: 'sash', lights: 4, mats, hasArchLintel: false });
    dmWin.position.set(archX, dmY + dmBaseH * 0.46, d / 2 + 0.06);
    g.add(dmWin);
  }

  // Tall slender brick chimney stack rising cleanly just right of the Harness Maker dormer (exact J.W. 1908 silhouette!)
  const midChim = createChimneyStack({ w: 0.84, d: 0.72, h: 3.35, pots: 1, mats });
  midChim.position.set(-1.15, h + 1.95, 0.85);
  g.add(midChim);

  // Small secondary pitched roof dormer peeking right beside the Market Hall roof (visible in J.W. 1908!)
  {
    const smW = 1.35, smH = 1.05;
    const smBox = new THREE.Mesh(new THREE.BoxGeometry(smW, smH, 2.0), mats.creamRender);
    smBox.position.set(0.75, h + 0.55, d / 2 - 1.35);
    g.add(smBox);
    const smRoof = createGableRoof({
      width: smW, length: 2.1, pitchHeight: 0.75,
      overhangX: 0.10, overhangZ: 0.10,
      mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
    });
    smRoof.position.set(0.75, h + 0.55 + smH / 2, d / 2 - 1.35);
    g.add(smRoof);
    const smWin = createWindow({ w: 0.96, h: 0.78, style: 'sash', lights: 2, mats, hasArchLintel: false });
    smWin.position.set(0.75, h + 0.55, d / 2 - 0.32);
    g.add(smWin);
  }

  // Wide multi-pane ground-floor shop windows & timber fascia visible right through the Market Hall's open arches!
  const shopFascia = new THREE.Mesh(new THREE.BoxGeometry(rightW - 0.2, 0.28, 0.12), mats.woodDark);
  shopFascia.position.set(rightStart + rightW / 2, 2.95, d / 2 + 0.06);
  g.add(shopFascia);

  const backShopWin1 = createWindow({ w: 2.45, h: 1.62, style: 'sash', lights: 4, mats, hasArchLintel: false });
  backShopWin1.position.set(0.35, 1.62, d / 2 + 0.03);
  g.add(backShopWin1);

  const backShopWin2 = createWindow({ w: 2.35, h: 1.56, style: 'sash', lights: 3, mats, hasArchLintel: false });
  backShopWin2.position.set(3.45, 1.62, d / 2 + 0.03);
  g.add(backShopWin2);

  const upperShopWin = createWindow({ w: 1.42, h: 1.24, style: 'sash', lights: 2, mats, hasArchLintel: false });
  upperShopWin.position.set(3.45, 4.02, d / 2 + 0.03);
  g.add(upperShopWin);

  // Tall twin-flue brick chimney stack rising boldly beside the Bank's left gable!
  const linkChim = createChimneyStack({ w: 1.18, d: 0.80, h: 3.35, pots: 2, mats });
  linkChim.position.set(w / 2 - 1.05, h + 2.25, 0.20);
  g.add(linkChim);

  setShadow(g, true, true);
  return g;
}

// 3B. HISTORIC TWIN-GABLED TUDOR HOUSE WITH HERRINGBONE BRICK NOGGING & CLOSE-STUDDED OAK FRAMING ("The Gables" / Stratfords — exact J.W. 1908 drawing!)
function buildTwinGableTudorHouses(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.tudor.w; // 11.82m
  const d = SQUARE_BUILDINGS.tudor.d; // 7.39m
  const groundH = 2.75;
  const upperH = 2.65;
  const h = groundH + upperH; // 5.40m

  // 1. GROUND FLOOR: Warm Buckinghamshire brick recessed slightly beneath the jettied Tudor 1st floor!
  const groundD = d - 0.18;
  const groundBody = createBrickBox(w, groundH, groundD, mats, 'brickWarm');
  groundBody.position.set(0, groundH / 2, -0.09);
  groundBody.userData.isSquareCollider = true;
  g.add(groundBody);

  // 2. 1ST FLOOR: Authentic 45° Herringbone Brick Nogging with overhanging jetty beam!
  const upperBody = createBrickBox(w, upperH, d, mats, 'herringboneBrick');
  upperBody.position.set(0, groundH + upperH / 2, 0);
  g.add(upperBody);

  const frontZ = d / 2;
  const groundFrontZ = frontZ - 0.18;

  // Helper to place dark weathered oak structural timber beams cleanly on the facade
  const addTimber = (tx, ty, tz, bw, bh, bd = 0.09, rz = 0) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mats.woodDark);
    beam.position.set(tx, ty, tz);
    beam.rotation.z = rz;
    beam.castShadow = true;
    beam.receiveShadow = true;
    g.add(beam);
  };

  // Horizontal oak jetty bressummer beam (y = 2.75m), 1st-floor sill rail (y = 3.45m), and upper wall plate (y = 5.38m)
  addTimber(0, groundH + 0.02, frontZ + 0.02, w + 0.12, 0.22, 0.22);
  addTimber(0, h - 0.04, frontZ + 0.02, w + 0.10, 0.16, 0.12);

  // Small oak jetty brackets beneath the overhanging bressummer beam
  for (const bx of [-5.6, -4.1, -1.6, 0.0, 1.5, 4.1, 5.6]) {
    addTimber(bx, groundH - 0.16, groundFrontZ + 0.08, 0.12, 0.26, 0.18);
  }

  // Ground-floor vertical oak bay posts (clean structural division — NOT giant diagonal X-braces!)
  for (const px of [-w / 2 + 0.09, -4.35, -1.75, -0.10, 1.32, 4.55, w / 2 - 0.09]) {
    addTimber(px, groundH / 2, groundFrontZ + 0.03, 0.15, groundH, 0.09);
  }

  // 1st-floor close-studded vertical oak timber framing (classic Buckinghamshire Tudor vertical studs framing herringbone panels!)
  const studXs = [
    -w / 2 + 0.09, -5.05, -4.20, -3.78, -2.12, -1.48,
    -0.96, -0.46, 0.04, 0.56, 1.08,
    1.62, 2.12, 3.78, 4.35, 5.10, w / 2 - 0.09
  ];
  for (const sx of studXs) {
    const isMajor = Math.abs(sx) > 5.5 || Math.abs(sx - 0.04) < 0.1 || Math.abs(Math.abs(sx) - 1.55) < 0.15;
    addTimber(sx, groundH + upperH / 2, frontZ + 0.03, isMajor ? 0.15 : 0.11, upperH, 0.08);
  }
  // Horizontal mid-rail across the close-studded central valley bay between the twin gables!
  addTimber(-0.02, groundH + upperH * 0.44, frontZ + 0.03, 3.05, 0.11, 0.08);
  addTimber(-0.02, groundH + upperH * 0.80, frontZ + 0.03, 3.05, 0.10, 0.08);

  // 3. MAIN BACK PITCHED CLAY-TILE ROOF
  const mainRoof = createGableRoof({
    width: d, length: w, pitchHeight: 3.05,
    overhangZ: 0.04,
    mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
  });
  mainRoof.rotation.y = Math.PI / 2;
  mainRoof.position.y = h;
  g.add(mainRoof);

  // 4. ICONIC TWIN STEEP FRONT-FACING TUDOR GABLES (aligned FLUSH at z = d/2 so attic windows are 100% visible!)
  const twinCenters = [-2.95, 2.95];
  const gWidth = 5.60;
  const gPitch = 3.25;
  const crossLen = d * 0.74;
  for (let idx = 0; idx < twinCenters.length; idx++) {
    const gx = twinCenters[idx];
    const crossGable = createGableRoof({
      width: gWidth, length: crossLen, pitchHeight: gPitch,
      overhangX: 0.20, overhangZ: 0.22,
      mats, roofSet: 'clayTile', gableBrickType: 'herringboneBrick', halfTimberGable: false
    });
    // Exact Z so the gable masonry triangle front face sits flush at z = d/2 (NOT ahead of the attic windows!)
    crossGable.position.set(gx, h + 0.01, frontZ - crossLen / 2);
    g.add(crossGable);

    // Real 3D dark oak gable framing: collar beam, king-post, flanking vertical studs & dark carved verge bargeboards!
    const collarY = h + 1.62;
    const collarW = gWidth * (1 - 1.62 / gPitch) - 0.10;
    addTimber(gx, collarY, frontZ + 0.03, collarW, 0.11, 0.08);
    // King post above collar
    const kingH = gPitch - 1.68;
    addTimber(gx, collarY + kingH / 2, frontZ + 0.03, 0.12, kingH, 0.08);
    // Flanking vertical gable studs below & beside attic window
    for (const offX of [-1.75, -1.05, 1.05, 1.75]) {
      const maxH = gPitch * (1 - Math.abs(offX) / (gWidth / 2)) - 0.10;
      if (maxH > 0.25) {
        addTimber(gx + offX, h + maxH / 2, frontZ + 0.03, 0.10, maxH, 0.08);
      }
    }
    // Crisp dark weathered oak verge bargeboards framing each steep gable triangle
    const gHalfW = gWidth / 2 + 0.22;
    const gSlope = Math.hypot(gHalfW, gPitch);
    const gAng = Math.atan2(gPitch, gHalfW);
    for (const side of [-1, 1]) {
      addTimber(
        gx + side * (gHalfW / 2),
        h + gPitch / 2 + 0.04,
        frontZ + 0.16,
        gSlope, 0.15, 0.09,
        -side * gAng
      );
    }

    // ATTIC GABLE 3-LIGHT CASEMENT WINDOW — proudly visible in the center of each herringbone gable!
    const atticWin = createWindow({ w: 1.38, h: 0.94, style: 'sash', lights: 3, mats, hasArchLintel: false });
    atticWin.position.set(gx, h + 1.04, frontZ + 0.05);
    g.add(atticWin);

    // 1ST FLOOR GENEROUS 3-LIGHT CASEMENT WINDOW with dark oak sill & windowbox!
    const midWin = createWindow({ w: 1.62, h: 1.36, style: 'sash', lights: 3, mats, hasArchLintel: false });
    midWin.position.set(gx, groundH + 1.32, frontZ + 0.05);
    g.add(midWin);
    const midBox = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.18, 0.22), mats.woodDark);
    midBox.position.set(gx, groundH + 0.56, frontZ + 0.14);
    g.add(midBox);
    const midGreens = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 0.18), mats.ivyMid);
    midGreens.position.set(gx, groundH + 0.70, frontZ + 0.14);
    g.add(midGreens);

    // GROUND FLOOR WIDE 3-LIGHT COTTAGE CASEMENT WINDOW with flowerbox!
    const gwx = idx === 0 ? gx - 0.10 : gx + 0.30;
    const groundWin = createWindow({ w: 2.05, h: 1.28, style: 'sash', lights: 3, mats, hasArchLintel: false });
    groundWin.position.set(gwx, 1.48, groundFrontZ + 0.03);
    g.add(groundWin);
    const gBox = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.20, 0.24), mats.terracotta);
    gBox.position.set(gwx, 0.76, groundFrontZ + 0.14);
    g.add(gBox);
    const gGreens = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.20, 0.20), mats.ivyLight);
    gGreens.position.set(gwx, 0.92, groundFrontZ + 0.14);
    g.add(gGreens);
  }

  // 5. RECESSED PANELED COTTAGE DOORWAY WITH FLAT PROJECTING OAK HOOD CANOPY (center-right, matching J.W. 1908!)
  {
    const doorX = 0.58;
    const door = createDoor({ w: 1.04, h: 2.16, mats, doorMat: mats.woodDark });
    door.position.set(doorX, 0, groundFrontZ + 0.03);
    g.add(door);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 0.46), mats.woodDark);
    hood.position.set(doorX, 2.28, groundFrontZ + 0.22);
    g.add(hood);
    for (const bs of [-0.58, 0.58]) {
      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.28, 0.34), mats.woodDark);
      brk.position.set(doorX + bs, 2.10, groundFrontZ + 0.16);
      g.add(brk);
    }
  }

  // 6. VERTICAL CAST-IRON RAINWATER DOWNPIPE running straight down from the valley between the twin gables!
  const downpipe = createDownpipe(h, mats);
  downpipe.position.set(-0.08, 0, frontZ + 0.08);
  g.add(downpipe);

  // 7. MONUMENTAL STEPPED TUDOR CENTRAL BRICK CHIMNEY STACK (broad corbelled Tudor crown matching J.W. 1908!)
  {
    const cx = -0.15, cy = h + 1.95, cz = 0.10;
    const basePlinth = createBrickBox(1.68, 1.10, 1.08, mats, 'brickChimney');
    basePlinth.position.set(cx, cy + 0.55, cz);
    g.add(basePlinth);
    const shaft = createBrickBox(1.48, 2.75, 0.92, mats, 'brickChimney');
    shaft.position.set(cx, cy + 1.10 + 1.375, cz);
    g.add(shaft);
    // Vertical Tudor pilaster ribs on front face of stack
    for (const rx of [-0.52, 0, 0.52]) {
      const rib = createBrickBox(0.18, 2.55, 0.12, mats, 'brickChimney');
      rib.position.set(cx + rx, cy + 1.10 + 1.28, cz + 0.46);
      g.add(rib);
    }
    // Heavy triple-stepped corbelled Tudor brick crown (flush flues, no spindly tall pots!)
    const c1 = createBrickBox(1.62, 0.16, 1.04, mats, 'brickChimney');
    c1.position.set(cx, cy + 3.72, cz);
    g.add(c1);
    const c2 = createBrickBox(1.76, 0.18, 1.16, mats, 'brickChimney');
    c2.position.set(cx, cy + 3.88, cz);
    g.add(c2);
    const c3 = createBrickBox(1.66, 0.14, 1.06, mats, 'brickChimney');
    c3.position.set(cx, cy + 4.02, cz);
    g.add(c3);
  }

  // 8. LOW WROUGHT-IRON FRONT RAILINGS WITH ENTRANCE GATE IN FRONT OF THE COTTAGE DOORWAY (exact J.W. 1908 detail!)
  {
    const railZ = frontZ + 0.68;
    const railH = 0.96;
    const addIronRailingSpan = (x0, x1) => {
      const span = x1 - x0;
      const midX = (x0 + x1) / 2;
      for (const ry of [0.16, railH - 0.10]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(span, 0.035, 0.035), mats.ironDark);
        bar.position.set(midX, ry, railZ);
        g.add(bar);
      }
      const count = Math.max(3, Math.round(span / 0.18));
      for (let i = 0; i <= count; i++) {
        const px = x0 + (i / count) * span;
        const picket = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, railH, 5), mats.ironDark);
        picket.position.set(px, railH / 2, railZ);
        g.add(picket);
      }
    };
    // Left span, right span, and gate posts framing the doorway at x = +0.58
    addIronRailingSpan(-w / 2 + 0.10, 0.02);
    addIronRailingSpan(1.16, w / 2 - 0.06);
    for (const gpx of [-w / 2 + 0.10, 0.02, 1.16, w / 2 - 0.06]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, railH + 0.16, 0.07), mats.ironDark);
      post.position.set(gpx, (railH + 0.16) / 2, railZ);
      g.add(post);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), mats.ironDark);
      knob.position.set(gpx, railH + 0.18, railZ);
      g.add(knob);
    }
    // Slight ajar iron gate frame in front of doorway
    addIronRailingSpan(0.08, 1.10);
  }

  setShadow(g, true, true);
  return g;
}

// Shared crossed vertical hanging raceme geometry (anchored at top y=0, hanging down to -1) for 3D wisteria blooms
let sharedRacemeGeo = null;
function getSharedRacemeGeo() {
  if (sharedRacemeGeo) return sharedRacemeGeo;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const angles = [0.22, Math.PI / 2 + 0.22];
  let vOff = 0;
  for (const ry of angles) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const corners = [
      [-0.5, -1.0, 0, 0],
      [0.5, -1.0, 1, 0],
      [0.5, 0.0, 1, 1],
      [-0.5, 0.0, 0, 1]
    ];
    for (const [qx, qy, u, v] of corners) {
      const px = qx * c;
      const pz = -qx * s;
      positions.push(px, qy, pz);
      normals.push(s * 0.4, 0.35, c * 0.85);
      uvs.push(u, v);
    }
    indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
    vOff += 4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  sharedRacemeGeo = geo;
  return geo;
}

// Realistic Clipped English Privet Hedge (woody planted stems + textured leaf core + feathery semi-transparent leaf surface)
function buildClippedPrivetHedge(length, height, depth, mats, seed = 41) {
  const g = new THREE.Group();
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // 1. Dark garden soil mulch bed & woody privet stems peeking underneath
  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(length + 0.12, 0.06, depth + 0.16),
    mats.woodDark
  );
  soil.position.y = 0.03;
  soil.receiveShadow = true;
  g.add(soil);

  const stemCount = Math.max(4, Math.floor(length / 0.65));
  for (let i = 0; i < stemCount; i++) {
    const sx = -length / 2 + 0.3 + (i / Math.max(1, stemCount - 1)) * (length - 0.6);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.055, 0.28, 6),
      mats.treeBark
    );
    stem.position.set(sx + (rand() - 0.5) * 0.12, 0.14, (rand() - 0.5) * depth * 0.35);
    stem.rotation.z = (rand() - 0.5) * 0.25;
    g.add(stem);
  }

  // 2. Gently tapered rounded-top textured privet leaf core (recessed slightly inside the feathery sprig surface)
  const coreH = height - 0.14;
  const coreD = depth * 0.82;
  const hw = coreD * 0.5;
  const topW = coreD * 0.38;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0.12);
  shape.lineTo(hw, 0.12);
  shape.lineTo(topW, coreH - 0.14);
  shape.quadraticCurveTo(topW * 0.75, coreH, 0, coreH + 0.04);
  shape.quadraticCurveTo(-topW * 0.75, coreH, -topW, coreH - 0.14);
  shape.closePath();

  const coreGeo = new THREE.ExtrudeGeometry(shape, { depth: length - 0.14, bevelEnabled: false, curveSegments: 8 });
  coreGeo.translate(0, 0, -(length - 0.14) / 2);
  coreGeo.rotateY(Math.PI / 2);
  const coreMesh = new THREE.Mesh(coreGeo, mats.hedgeCore);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  coreMesh.userData.isSquareCollider = true;
  g.add(coreMesh);

  // 3. Dense overlapping semi-transparent privet leaf sprigs creating an organic clipped leafy silhouette!
  const sprigGeo = getSharedLeafClusterGeo();
  const privetMats = [mats.hedgeLeafDark, mats.hedgeLeafMid, mats.hedgeLeafLight];

  const addTuft = (x, y, z, scale, tone) => {
    const m = new THREE.Mesh(sprigGeo, privetMats[tone]);
    m.position.set(x, y, z);
    m.scale.set(scale * (0.9 + rand() * 0.28), scale * (0.85 + rand() * 0.24), scale * (0.9 + rand() * 0.28));
    m.rotation.set((rand() - 0.5) * 0.65, rand() * Math.PI * 2, (rand() - 0.5) * 0.65);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  // Front (+Z) & Back (-Z) clipped leafy flanks
  const cols = Math.max(6, Math.round(length / 0.38));
  const rows = 3;
  for (let i = 0; i <= cols; i++) {
    const tx = -length / 2 + 0.1 + (i / cols) * (length - 0.2);
    for (let r = 0; r < rows; r++) {
      const ty = 0.34 + (r / (rows - 1)) * (coreH - 0.42) + (rand() - 0.5) * 0.08;
      const taperZ = hw * (1 - (ty / coreH) * 0.20);
      const tone = r === 0 ? 0 : (r === rows - 1 ? 2 : 1);
      addTuft(tx + (rand() - 0.5) * 0.12, ty, taperZ + 0.04, 0.58 + rand() * 0.16, tone);
      addTuft(tx + (rand() - 0.5) * 0.12, ty, -taperZ - 0.04, 0.58 + rand() * 0.16, Math.max(0, tone - 1));
    }
    // Clipped sunlit crown top
    addTuft(tx + (rand() - 0.5) * 0.10, coreH + 0.02, (rand() - 0.5) * topW * 0.9, 0.64 + rand() * 0.16, rand() > 0.3 ? 2 : 1);
  }

  // Clipped left & right ends
  for (const sideX of [-1, 1]) {
    const ex = sideX * (length / 2 - 0.02);
    for (let r = 0; r < 3; r++) {
      const ty = 0.38 + r * 0.36;
      addTuft(ex, ty, (rand() - 0.5) * depth * 0.45, 0.58 + rand() * 0.14, r === 2 ? 2 : 1);
    }
  }

  return g;
}

// Realistic Climbing Green Creepers / Virginia Creeper (exact billowing curtains framing the 3-over-4 Georgian windows!)
function buildClimbingCreepers(w, h, d, mats) {
  const g = new THREE.Group();
  let s = 173;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const frontZ = d / 2 + 0.05;
  const sx = w / 13.8; // scales cleanly to The Old Vicarage's exact 15.34m OSM frontage!
  const vinePaths = [
    // 1. Far-left dense creeper blanket climbing from hedge right up to the white boxed eaves!
    {
      r: 0.058,
      pts: [
        [-6.35 * sx, 0.2, frontZ + 0.04], [-6.25 * sx, 1.4, frontZ + 0.07], [-6.15 * sx, 2.8, frontZ + 0.06],
        [-6.25 * sx, 4.3, frontZ + 0.06], [-6.05 * sx, 5.7, frontZ + 0.05], [-5.85 * sx, 6.28, frontZ + 0.05]
      ]
    },
    {
      r: 0.052,
      pts: [
        [-5.75 * sx, 0.3, frontZ + 0.05], [-5.65 * sx, 1.6, frontZ + 0.07], [-5.45 * sx, 3.0, frontZ + 0.07],
        [-5.30 * sx, 4.5, frontZ + 0.06], [-5.15 * sx, 6.18, frontZ + 0.05]
      ]
    },
    // 2. Center-left bold creeper column rising between left & center windows, branching over the left bay & pediment!
    {
      r: 0.064,
      pts: [
        [-2.05 * sx, 0.2, frontZ + 0.05], [-1.95 * sx, 1.4, frontZ + 0.08], [-2.12 * sx, 2.85, frontZ + 0.07],
        [-2.00 * sx, 4.35, frontZ + 0.07], [-2.18 * sx, 5.65, frontZ + 0.06], [-2.35 * sx, 6.25, frontZ + 0.05]
      ]
    },
    // 3. Center-right twin creeper pillars framing the right side of the pediment & center-right brickwork!
    {
      r: 0.060,
      pts: [
        [0.95 * sx, 0.2, frontZ + 0.05], [1.08 * sx, 1.35, frontZ + 0.08], [0.92 * sx, 2.75, frontZ + 0.07],
        [1.06 * sx, 4.25, frontZ + 0.07], [0.95 * sx, 5.55, frontZ + 0.06], [1.05 * sx, 6.18, frontZ + 0.05]
      ]
    },
    {
      r: 0.054,
      pts: [
        [1.82 * sx, 0.3, frontZ + 0.05], [1.92 * sx, 1.55, frontZ + 0.07], [1.78 * sx, 3.05, frontZ + 0.07],
        [2.05 * sx, 4.45, frontZ + 0.06], [2.25 * sx, 5.75, frontZ + 0.05]
      ]
    },
    // 4. Far-right lush creeper cascade covering the front-right corner (stopping sharply before the blank brick right side wall!)
    {
      r: 0.062,
      pts: [
        [5.75 * sx, 0.2, frontZ + 0.05], [5.85 * sx, 1.45, frontZ + 0.07], [5.68 * sx, 2.95, frontZ + 0.07],
        [5.80 * sx, 4.45, frontZ + 0.06], [5.65 * sx, 5.75, frontZ + 0.05], [5.55 * sx, 6.26, frontZ + 0.05]
      ]
    },
    {
      r: 0.054,
      pts: [
        [6.38 * sx, 0.2, frontZ + 0.04], [6.42 * sx, 1.65, frontZ + 0.07], [6.30 * sx, 3.25, frontZ + 0.06],
        [6.38 * sx, 4.85, frontZ + 0.06], [6.25 * sx, 6.22, frontZ + 0.05]
      ]
    },
    // 5. Lower horizontal creeper runners weaving cleanly between ground & upper windows (above window heads & around pediment!)
    {
      r: 0.044,
      pts: [
        [-6.45 * sx, 3.15, frontZ + 0.06], [-4.85 * sx, 3.24, frontZ + 0.08], [-3.25 * sx, 3.18, frontZ + 0.07],
        [-2.05 * sx, 3.22, frontZ + 0.07], [-0.35 * sx, 3.36, frontZ + 0.14], [1.15 * sx, 3.20, frontZ + 0.07],
        [2.75 * sx, 3.26, frontZ + 0.08], [4.55 * sx, 3.22, frontZ + 0.07], [6.45 * sx, 3.16, frontZ + 0.06]
      ]
    },
    // 6. Upper creeper frieze draping beneath the overhanging white cornice across left, center & right flanks!
    {
      r: 0.040,
      pts: [
        [-6.50 * sx, 6.18, frontZ + 0.05], [-4.80 * sx, 6.24, frontZ + 0.07], [-3.10 * sx, 6.16, frontZ + 0.06],
        [-1.85 * sx, 6.22, frontZ + 0.06], [0.85 * sx, 6.14, frontZ + 0.06], [2.45 * sx, 6.20, frontZ + 0.06],
        [5.15 * sx, 6.22, frontZ + 0.06], [6.48 * sx, 6.16, frontZ + 0.05]
      ]
    }
  ];

  // Layered feathery semi-transparent dark-green botanical creeper leaves (never occluding window glazing!)
  const leafGeo = getSharedLeafClusterGeo();
  const creeperMats = [mats.foliageDark, mats.hedgeLeafDark, mats.foliageMid, mats.hedgeLeafMid];

  // Keep windows & pedimented doorway crisp and clear of stray foliage cards
  const clearBoxes = [
    // 3 upper windows
    { x: -3.95 * sx, y: 4.68, hw: 0.76, hh: 0.94 },
    { x: -0.35 * sx, y: 4.68, hw: 0.76, hh: 0.94 },
    { x: 3.65 * sx, y: 4.68, hw: 0.76, hh: 0.94 },
    // 4 ground windows
    { x: -4.90 * sx, y: 1.82, hw: 0.66, hh: 0.88 },
    { x: -3.00 * sx, y: 1.82, hw: 0.66, hh: 0.88 },
    { x: 2.65 * sx, y: 1.82, hw: 0.66, hh: 0.88 },
    { x: 4.65 * sx, y: 1.82, hw: 0.66, hh: 0.88 },
    // Classical white pedimented doorway
    { x: -0.35 * sx, y: 1.55, hw: 0.92, hh: 1.66 }
  ];
  const isClear = (px, py) => {
    for (const b of clearBoxes) {
      if (Math.abs(px - b.x) < b.hw && Math.abs(py - b.y) < b.hh) return false;
    }
    return true;
  };

  const addLeafFrond = (pos, scale, toneIdx) => {
    const lx = pos.x + (rand() - 0.5) * 0.36;
    const ly = pos.y + (rand() - 0.5) * 0.30;
    if (!isClear(lx, ly)) return;
    // Never bleed past the front-right corner onto the blank right brick side wall
    if (lx > w / 2 - 0.24 || lx < -w / 2 + 0.22) return;
    const m = new THREE.Mesh(leafGeo, creeperMats[toneIdx % creeperMats.length]);
    m.position.set(lx, ly, pos.z + 0.10 + rand() * 0.14);
    m.scale.set(scale * (0.95 + rand() * 0.42), scale * (0.86 + rand() * 0.34), scale * 0.44);
    m.rotation.set((rand() - 0.5) * 0.50, (rand() - 0.5) * 0.75, (rand() - 0.5) * 0.50);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  vinePaths.forEach((vp, idx) => {
    const curve = new THREE.CatmullRomCurve3(vp.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const tubeGeo = new THREE.TubeGeometry(curve, 22, vp.r, 6, false);
    const tube = new THREE.Mesh(tubeGeo, mats.treeBark);
    tube.castShadow = true;
    tube.receiveShadow = true;
    g.add(tube);

    const isHorizontal = idx >= 7;
    const leafSamples = isHorizontal ? 34 : 18;
    for (let i = 0; i <= leafSamples; i++) {
      const t = i / leafSamples;
      if (!isHorizontal && t < 0.12) continue;
      const pt = curve.getPoint(t);
      addLeafFrond(pt, isHorizontal ? 0.96 + rand() * 0.32 : 0.96 + rand() * 0.34, i + idx);
      if (rand() > 0.30) {
        addLeafFrond(
          new THREE.Vector3(pt.x + (rand() - 0.5) * 0.52, pt.y + (rand() - 0.5) * 0.40, pt.z),
          0.84 + rand() * 0.28,
          i + idx + 1
        );
      }
    }
  });

  // Extra lush lower creeper infill between the paired left & right ground windows (matching photo density!)
  for (const [cx, cy, spreadX, spreadY, cnt] of [
    [-6.05 * sx, 3.8, 0.75 * sx, 2.2, 18],
    [-3.95 * sx, 2.6, 0.45 * sx, 0.9, 10],
    [-2.05 * sx, 3.4, 0.72 * sx, 2.4, 20],
    [1.35 * sx, 3.4, 0.82 * sx, 2.3, 20],
    [3.65 * sx, 2.5, 0.45 * sx, 0.9, 10],
    [6.05 * sx, 3.8, 0.74 * sx, 2.2, 20]
  ]) {
    for (let i = 0; i < cnt; i++) {
      addLeafFrond(
        new THREE.Vector3(cx + (rand() - 0.5) * spreadX * 2, cy + (rand() - 0.5) * spreadY * 2, frontZ),
        0.92 + rand() * 0.35,
        i
      );
    }
  }

  return g;
}

// 4. CREEPER-CLAD 2-STORY HIPPED GEORGIAN HOUSE WITH CLIPPED PRIVET HEDGE ("The Old Vicarage" — exact 15.34m OSM footprint!)
function buildIvyGeorgianHouse(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.ivy.w; // 15.34m exact OSM frontage!
  const d = SQUARE_BUILDINGS.ivy.d; // 7.30m exact OSM main Georgian block depth!
  const h = 6.55; // tall 2-story Georgian brick eaves sitting gracefully above the Tudor eaves!
  const sx = w / 13.8;

  const body = createBrickBox(w, h, d, mats, 'brickBrewery');
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Subtle decorative brick eaves dentil / band course just below the projecting white Georgian cornice
  const corniceBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.14, d + 0.16), mats.whitePaint);
  corniceBand.position.y = h - 0.08;
  g.add(corniceBand);

  // Authentic 4-sided Georgian Hipped Slate Roof with overhanging boxed white eaves!
  const pitchH = 2.35;
  const roof = createHipRoof({
    width: w, depth: d, pitchHeight: pitchH, ridgeLength: 7.4,
    overhang: 0.42, mats, roofSet: 'slateTile'
  });
  roof.position.y = h;
  g.add(roof);

  // Left prominent 2-pot rectangular brick chimney rising boldly from the left end of the hipped ridge!
  const leftChim = createChimneyStack({ w: 1.24, d: 0.82, h: 2.35, pots: 2, mats });
  leftChim.position.set(-2.85 * sx, h + 1.55, -0.22);
  g.add(leftChim);

  // Right compact secondary chimney peeking above the right hip crest (exact archival skyline!)
  const rightChim = createChimneyStack({ w: 0.80, d: 0.66, h: 1.52, pots: 2, mats });
  rightChim.position.set(3.35 * sx, h + 1.42, -0.26);
  g.add(rightChim);

  // CLASSICAL GEORGIAN TRIANGULAR-PEDIMENTED FRONT DOORWAY (centered under middle upper window)
  const dx = -0.35 * sx;
  {
    const door = createDoor({ w: 1.10, h: 2.24, mats, hasPediment: false, doorMat: mats.woodDark });
    door.position.set(dx, 0, d / 2 + 0.04);
    g.add(door);

    // Fluted white classical pilasters + entablature architrave + crisp triangular pediment gable hood!
    for (const side of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.42, 0.24), mats.whitePaint);
      pil.position.set(dx + side * 0.68, 1.21, d / 2 + 0.12);
      g.add(pil);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.30), mats.whitePaint);
      cap.position.set(dx + side * 0.68, 2.42, d / 2 + 0.14);
      g.add(cap);
    }
    const entablature = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.22, 0.32), mats.whitePaint);
    entablature.position.set(dx, 2.56, d / 2 + 0.16);
    g.add(entablature);

    // Triangular pediment tympanum & projecting raking cornices
    const pedW = 1.88, pedH = 0.64;
    const tympShape = new THREE.Shape();
    tympShape.moveTo(-pedW * 0.44, 0);
    tympShape.lineTo(pedW * 0.44, 0);
    tympShape.lineTo(0, pedH * 0.82);
    tympShape.closePath();
    const tympGeo = new THREE.ExtrudeGeometry(tympShape, { depth: 0.24, bevelEnabled: false });
    const tymp = new THREE.Mesh(tympGeo, mats.stone);
    tymp.position.set(dx, 2.66, d / 2 + 0.06);
    g.add(tymp);

    const rakeLen = Math.hypot(pedW * 0.52, pedH);
    const rakeAng = Math.atan2(pedH, pedW * 0.52);
    for (const side of [-1, 1]) {
      const rake = new THREE.Mesh(new THREE.BoxGeometry(rakeLen, 0.12, 0.38), mats.whitePaint);
      rake.position.set(dx + side * (pedW * 0.26), 2.66 + pedH * 0.50, d / 2 + 0.18);
      rake.rotation.z = -side * rakeAng;
      g.add(rake);
    }
  }

  // UPPER FLOOR: 3 large evenly spaced white-framed multi-pane Georgian sash windows (centered over 2-1-2 ground rhythm!)
  for (const wx of [-3.95 * sx, -0.35 * sx, 3.65 * sx]) {
    const uw = createWindow({ w: 1.38, h: 1.74, style: 'sash', mats, hasArchLintel: false });
    uw.position.set(wx, 4.68, d / 2 + 0.02);
    g.add(uw);
  }

  // GROUND FLOOR: 4 tall white-framed multi-pane Georgian sash windows (2 left of pedimented door, 2 right of door!)
  for (const wx of [-4.90 * sx, -3.00 * sx, 2.65 * sx, 4.65 * sx]) {
    const lw = createWindow({ w: 1.24, h: 1.66, style: 'sash', mats, hasArchLintel: false });
    lw.position.set(wx, 1.82, d / 2 + 0.02);
    g.add(lw);
  }

  // Lush billowing dark-green climbing creepers blanketing the front brick facade (stopping cleanly at the blank right side wall!)
  g.add(buildClimbingCreepers(w, h, d, mats));

  // Shallow front garden gravel/soil strip + stone entrance path behind the clipped privet hedge
  const gardenBed = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.25, 0.06, 2.00),
    mats.gardenSoil
  );
  gardenBed.position.set(0, 0.03, d / 2 + 1.00);
  gardenBed.receiveShadow = true;
  g.add(gardenBed);

  const frontPath = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 0.075, 2.20),
    mats.stone
  );
  frontPath.position.set(dx, 0.038, d / 2 + 1.08);
  frontPath.receiveShadow = true;
  g.add(frontPath);

  // Neat flat-topped dark clipped English privet hedge right along the street edge (NO white picket fence!)
  const hedgeZ = d / 2 + 1.78;
  const hedgeLeftLen = (dx - 0.68) - (-w / 2);
  const hedgeLeft = buildClippedPrivetHedge(hedgeLeftLen, 1.24, 0.86, mats, 41);
  hedgeLeft.position.set(-w / 2 + hedgeLeftLen / 2, 0, hedgeZ);
  g.add(hedgeLeft);

  const gateW = 1.08;
  const hedgeRightEnd = w / 2 - gateW - 0.12;
  const hedgeRightLen = hedgeRightEnd - (dx + 0.68);
  const hedgeRight = buildClippedPrivetHedge(hedgeRightLen, 1.24, 0.86, mats, 83);
  hedgeRight.position.set(dx + 0.68 + hedgeRightLen / 2, 0, hedgeZ);
  g.add(hedgeRight);

  // Small dark vertical-rail garden gate at the front-right corner (visible just left of the vintage car in archival photo!)
  {
    const gateH = 1.12;
    const gx = w / 2 - gateW / 2;
    for (const px of [-gateW / 2, gateW / 2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, gateH + 0.12, 0.11), mats.woodDark);
      post.position.set(gx + px, (gateH + 0.12) / 2, hedgeZ);
      g.add(post);
    }
    for (const ry of [0.28, 0.92]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.06, 0.05), mats.woodDark);
      rail.position.set(gx, ry, hedgeZ);
      g.add(rail);
    }
    for (let i = 1; i <= 6; i++) {
      const bx = gx - gateW / 2 + (i / 7) * gateW;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, gateH - 0.06, 0.04), mats.woodDark);
      bar.position.set(bx, gateH / 2, hedgeZ);
      g.add(bar);
    }
  }

  // Return clipped hedge neatly hugging the front-right side corner (matching the right return visible in the photo)
  const hedgeReturn = buildClippedPrivetHedge(2.2, 1.20, 0.76, mats, 107);
  hedgeReturn.rotation.y = Math.PI / 2;
  hedgeReturn.position.set(w / 2 + 0.40, 0, d / 2 + 0.68);
  g.add(hedgeReturn);

  // Low dark gate posts flanking the narrow central footpath gap right in front of the pedimented door
  for (const gx of [dx - 0.66, dx + 0.66]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.18, 0.11), mats.woodDark);
    post.position.set(gx, 0.59, hedgeZ);
    g.add(post);
  }

  setShadow(g, true, true);
  return g;
}

// 4B. PALE RENDERED 2.5-STORY FRONT-GABLED HOUSE IMMEDIATELY SW OF THE OLD VICARAGE (Radhuni right corner with "MARKET SQUARE" plaque!)
function buildRadhuniGableHouse(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.radhuniGable.w; // 6.71m
  const d = SQUARE_BUILDINGS.radhuniGable.d; // 6.20m
  const h = 5.95;

  // Pale cream/buff ashlar-rendered masonry (exact right foreground corner in Francis Frith Church Street photo!)
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.creamRender);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Darker stone plinth along ground base & horizontal string course bands
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.72, d + 0.08), mats.stone);
  plinth.position.y = 0.36;
  g.add(plinth);
  const stringCourse = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.12, d + 0.06), mats.stone);
  stringCourse.position.y = 2.95;
  g.add(stringCourse);

  // Steep front-facing triangular clay-tile gable roof + cream-rendered front gable triangle
  const roof = createGableRoof({
    width: w, length: d, pitchHeight: 3.15,
    overhangX: 0.22, overhangZ: 0.24,
    mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
  });
  roof.position.y = h;
  g.add(roof);

  const gTri = new THREE.Shape();
  gTri.moveTo(-w / 2 + 0.04, 0);
  gTri.lineTo(w / 2 - 0.04, 0);
  gTri.lineTo(0, 3.08);
  gTri.closePath();
  const gTriMesh = new THREE.Mesh(new THREE.ShapeGeometry(gTri), mats.creamRender);
  gTriMesh.position.set(0, h, d / 2 + 0.015);
  g.add(gTriMesh);

  // Classic white-and-black "MARKET SQUARE" enamel street nameplate mounted on the lower left corner (exact Francis Frith photo!)
  const streetSign = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.26, 0.04), mats.signMarketSquare);
  streetSign.position.set(-w / 2 + 0.78, 1.55, d / 2 + 0.03);
  g.add(streetSign);

  // Three vertically stacked tall white Georgian sash windows (ground, 1st floor, attic gable!)
  const gw = createWindow({ w: 1.22, h: 1.65, style: 'sash', mats });
  gw.position.set(-0.65, 1.72, d / 2 + 0.02);
  g.add(gw);

  const mw = createWindow({ w: 1.22, h: 1.62, style: 'sash', mats });
  mw.position.set(-0.65, 4.35, d / 2 + 0.02);
  g.add(mw);

  const aw = createWindow({ w: 1.05, h: 1.18, style: 'sash', mats });
  aw.position.set(-0.65, h + 1.12, d / 2 + 0.03);
  g.add(aw);

  // Recessed side entrance door right next to The Old Vicarage
  const door = createDoor({ w: 1.05, h: 2.22, mats, doorMat: mats.woodDark });
  door.position.set(1.65, 0, d / 2 + 0.03);
  g.add(door);

  const chim = createChimneyStack({ w: 0.92, d: 0.68, h: 2.0, pots: 2, mats });
  chim.position.set(-w / 2 + 0.85, h + 1.9, -0.8);
  g.add(chim);

  setShadow(g, true, true);
  return g;
}

// 4C. MEDIEVAL JETTIE-UPPER BLACK-AND-WHITE HALF-TIMBERED COTTAGE ROW ALONG CHURCH STREET (exact Francis Frith photo!)
function buildRadhuniCottages(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.radhuniCott.w; // 14.82m
  const d = SQUARE_BUILDINGS.radhuniCott.d; // 8.83m
  const groundH = 2.68;
  const upperH = 1.92; // dramatic low overhanging medieval jettied 1st floor beneath steep towering clay-tile roof!
  const h = groundH + upperH; // 4.60m
  const jettyOut = 0.56; // deep, unmistakable medieval jetty overhang!
  const frontZ = d / 2;
  const groundFrontZ = frontZ - jettyOut;

  // 1. GROUND FLOOR (recessed 0.56m behind the jettied upper story!)
  // Pale lime-washed masonry across main frontage + recessed shadowed entryway passage on far right (nearest radhuniGable)
  const mainGroundW = w - 1.95;
  const groundMain = new THREE.Mesh(
    new THREE.BoxGeometry(mainGroundW, groundH, d - jettyOut),
    mats.creamRender
  );
  groundMain.position.set(-1.95 / 2, groundH / 2, -jettyOut / 2);
  groundMain.castShadow = true;
  groundMain.receiveShadow = true;
  groundMain.userData.isSquareCollider = true;
  g.add(groundMain);

  // Far-right recessed passage alcove (dark shadowed nook + pale plastered side wall & red-brick pier!)
  const alcoveBack = new THREE.Mesh(new THREE.BoxGeometry(2.0, groundH, d - jettyOut - 1.35), mats.creamRender);
  alcoveBack.position.set(w / 2 - 1.0, groundH / 2, -jettyOut / 2 - 0.68);
  g.add(alcoveBack);
  const rightCornerPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, groundH, 0.22), mats.woodDark);
  rightCornerPost.position.set(w / 2 - 0.14, groundH / 2, groundFrontZ + 0.08);
  g.add(rightCornerPost);

  // Red-brick plinth pier right beside the far-right passage & beneath the projecting square bay window!
  const brickPier = createBrickBox(1.15, groundH, 0.36, mats, 'brickWarm');
  brickPier.position.set(w / 2 - 2.25, groundH / 2, groundFrontZ - 0.12);
  g.add(brickPier);

  // Projecting square-front white-framed Edwardian bay window resting on red-brick stallriser plinth (exact Francis Frith right bay!)
  {
    const bx = 3.55, bw = 1.95, bd = 0.44;
    const stall = createBrickBox(bw + 0.12, 0.88, bd + 0.08, mats, 'brickWarm');
    stall.position.set(bx, 0.44, groundFrontZ + bd / 2);
    g.add(stall);
    const bayFront = createWindow({ w: bw, h: 1.56, style: 'sash', lights: 3, mats, hasArchLintel: false });
    bayFront.position.set(bx, 1.66, groundFrontZ + bd + 0.02);
    g.add(bayFront);
    for (const side of [-1, 1]) {
      const baySide = createWindow({ w: bd, h: 1.56, style: 'sash', lights: 1, mats, hasArchLintel: false });
      baySide.position.set(bx + side * (bw / 2), 1.66, groundFrontZ + bd / 2);
      baySide.rotation.y = side * Math.PI / 2;
      g.add(baySide);
    }
    const bayCap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.16, 0.12, bd + 0.14), mats.woodDark);
    bayCap.position.set(bx, 2.50, groundFrontZ + bd / 2 + 0.02);
    g.add(bayCap);
  }

  // Center & left ground-floor wide multi-pane white cottage casement windows (clearly visible behind the walking figure!)
  const midGroundWin = createWindow({ w: 1.85, h: 1.46, style: 'sash', lights: 3, mats, hasArchLintel: false });
  midGroundWin.position.set(0.35, 1.48, groundFrontZ + 0.03);
  g.add(midGroundWin);

  const leftGroundWin = createWindow({ w: 1.78, h: 1.38, style: 'sash', lights: 3, mats, hasArchLintel: false });
  leftGroundWin.position.set(-3.35, 1.44, groundFrontZ + 0.03);
  g.add(leftGroundWin);

  const farLeftWin = createWindow({ w: 1.38, h: 1.24, style: 'sash', lights: 2, mats, hasArchLintel: false });
  farLeftWin.position.set(-5.95, 1.40, groundFrontZ + 0.03);
  g.add(farLeftWin);

  // Dark vertical rainwater pipe & structural oak post dividing the ground bays
  const pipe = createDownpipe(h, mats);
  pipe.position.set(-1.35, 0, groundFrontZ + 0.08);
  g.add(pipe);

  // 2. EXPOSED CARVED DARK OAK JETTY JOIST ENDS (closely spaced rhythmic brackets along the entire 0.56m overhang!)
  const joistStep = 0.36;
  const joistCount = Math.floor((w - 0.4) / joistStep);
  for (let i = 0; i <= joistCount; i++) {
    const jx = -w / 2 + 0.20 + i * joistStep;
    const joist = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, jettyOut + 0.08), mats.woodDark);
    joist.position.set(jx, groundH - 0.10, groundFrontZ + jettyOut / 2);
    g.add(joist);
  }
  // Soffit ceiling under the overhang
  const jettySoffit = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, jettyOut + 0.04), mats.woodDark);
  jettySoffit.position.set(0, groundH, groundFrontZ + jettyOut / 2);
  g.add(jettySoffit);

  // 3. JETTIE-UPPER 1ST FLOOR: BRIGHT WHITE LIME PLASTER + CLOSE-STUDDED VERTICAL DARK OAK TIMBERS (exact Francis Frith signature!)
  const upperBox = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), mats.whitePaint);
  upperBox.position.set(0, groundH + upperH / 2, 0);
  upperBox.castShadow = true;
  upperBox.receiveShadow = true;
  g.add(upperBox);

  // Bold dark horizontal oak bressummer sill beam & eaves wall-plate beam
  const bressummer = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.18, 0.14), mats.woodDark);
  bressummer.position.set(0, groundH + 0.09, frontZ + 0.03);
  g.add(bressummer);
  const eavesBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.16, 0.14), mats.woodDark);
  eavesBeam.position.set(0, h - 0.06, frontZ + 0.03);
  g.add(eavesBeam);

  // Closely-spaced vertical dark oak close-studding (every ~0.56m across the crisp white lime-plaster upper story!)
  const studSpacing = 0.56;
  const studCount = Math.floor((w - 0.24) / studSpacing);
  for (let i = 0; i <= studCount; i++) {
    const sx = -w / 2 + 0.12 + i * studSpacing;
    const isEnd = i === 0 || i === studCount || Math.abs(sx - 1.95) < 0.3;
    const stud = new THREE.Mesh(
      new THREE.BoxGeometry(isEnd ? 0.16 : 0.11, upperH, 0.09),
      mats.woodDark
    );
    stud.position.set(sx, groundH + upperH / 2, frontZ + 0.035);
    g.add(stud);
  }
  // Right-end dark oak barge/corner timbering visible where jetty projects past radhuniGable
  const rightEndTimber = new THREE.Mesh(new THREE.BoxGeometry(0.14, upperH, jettyOut + 0.08), mats.woodDark);
  rightEndTimber.position.set(w / 2 + 0.02, groundH + upperH / 2, groundFrontZ + jettyOut / 2);
  g.add(rightEndTimber);

  // 4. MASSIVE STEEP WEATHERED CLAY-TILE ROOF sweeping down directly over the black-and-white jettied upper wall!
  const roof = createGableRoof({
    width: d, length: w, pitchHeight: 3.45,
    overhangX: 0.26, overhangZ: 0.12,
    mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  // 5. WIDE HORIZONTAL TWIN-CASEMENT EAVES DORMER breaking through the roof eaves on the left-center half (exact Francis Frith detail!)
  {
    const dx = -2.35;
    const dmW = 3.05, dmH = 1.02, dmD = 2.25;
    const dmBox = new THREE.Mesh(new THREE.BoxGeometry(dmW, dmH, dmD), mats.whitePaint);
    dmBox.position.set(dx, h + dmH / 2 - 0.12, frontZ - dmD / 2 + 0.05);
    g.add(dmBox);
    // Shallow swept/catslide clay-tile dormer roof sloping gently back into the main roof
    const dmSlope = new THREE.Mesh(new THREE.BoxGeometry(dmW + 0.24, 0.12, dmD + 0.35), mats.clayRoof);
    dmSlope.position.set(dx, h + dmH + 0.04, frontZ - dmD / 2 + 0.02);
    dmSlope.rotation.x = 0.22;
    g.add(dmSlope);
    // Crisp white multi-pane horizontal casement dormer window (2 paired sashes with central dark oak mullion!)
    for (const off of [-0.70, 0.70]) {
      const dw = createWindow({ w: 1.24, h: 0.86, style: 'sash', lights: 2, mats, hasArchLintel: false });
      dw.position.set(dx + off, h + dmH / 2 - 0.10, frontZ + 0.07);
      g.add(dw);
    }
    const centerPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, dmH, 0.09), mats.woodDark);
    centerPost.position.set(dx, h + dmH / 2 - 0.10, frontZ + 0.06);
    g.add(centerPost);
  }

  const chim = createChimneyStack({ w: 1.02, d: 0.74, h: 2.35, pots: 2, mats });
  chim.position.set(0.65, h + 2.45, -0.35);
  g.add(chim);

  setShadow(g, true, true);
  return g;
}

// 4D. PICTURESQUE CREEPER-CLAD WHITEWASHED FRONT-GABLED COTTAGE AT THE BEND OF CHURCH STREET (exact Francis Frith center background!)
function buildChurchEndGableCottage(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.churchEndGable.w; // 7.80m
  const d = SQUARE_BUILDINGS.churchEndGable.d; // 11.20m
  const h = 4.55;
  const pitchH = 3.65;

  // Main whitewashed/cream-rendered cottage body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.creamRender);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Steep front-facing clay-tile gable roof + whitewashed front gable triangle!
  const roof = createGableRoof({
    width: w, length: d, pitchHeight: pitchH,
    overhangX: 0.24, overhangZ: 0.26,
    mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
  });
  roof.position.y = h;
  g.add(roof);

  const tri = new THREE.Shape();
  tri.moveTo(-w / 2 + 0.04, 0);
  tri.lineTo(w / 2 - 0.04, 0);
  tri.lineTo(0, pitchH - 0.08);
  tri.closePath();
  const triMesh = new THREE.Mesh(new THREE.ShapeGeometry(tri), mats.creamRender);
  triMesh.position.set(0, h, d / 2 + 0.02);
  g.add(triMesh);

  // Crisp dark/painted verge bargeboards framing the steep front gable
  const gHalfW = w / 2 + 0.24;
  const gSlope = Math.hypot(gHalfW, pitchH);
  const gAng = Math.atan2(pitchH, gHalfW);
  for (const side of [-1, 1]) {
    const barge = new THREE.Mesh(new THREE.BoxGeometry(gSlope, 0.14, 0.09), mats.woodDark);
    barge.position.set(side * (gHalfW / 2), h + pitchH / 2 + 0.02, d / 2 + 0.22);
    barge.rotation.z = -side * gAng;
    g.add(barge);
  }

  // Symmetrical 1-over-2-over-(porch+window) front gable facade!
  // Attic central multi-pane casement
  const aw = createWindow({ w: 1.12, h: 1.12, style: 'sash', lights: 2, mats, hasArchLintel: false });
  aw.position.set(0, h + 1.12, d / 2 + 0.04);
  g.add(aw);

  // 1st-floor paired cottage casements
  for (const wx of [-1.72, 1.72]) {
    const mw = createWindow({ w: 1.05, h: 1.24, style: 'sash', lights: 2, mats, hasArchLintel: false });
    mw.position.set(wx, 3.42, d / 2 + 0.04);
    g.add(mw);
  }

  // Ground-floor left-of-center cottage doorway sheltered by a charming steep triangular timber-and-tile gable porch hood!
  {
    const px = -1.25;
    const door = createDoor({ w: 1.02, h: 2.15, mats, doorMat: mats.woodDark });
    door.position.set(px, 0, d / 2 + 0.03);
    g.add(door);

    const porchD = 0.88, porchW = 1.62, porchPitch = 0.92;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.22, 0.11), mats.woodDark);
      post.position.set(px + side * (porchW / 2 - 0.10), 1.11, d / 2 + porchD - 0.08);
      g.add(post);
    }
    const porchRoof = createGableRoof({
      width: porchW, length: porchD, pitchHeight: porchPitch,
      overhangX: 0.14, overhangZ: 0.14,
      mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
    });
    porchRoof.position.set(px, 2.22, d / 2 + porchD / 2);
    g.add(porchRoof);
  }

  // Ground-floor right-of-center wide 3-light horizontal cottage window
  const gw = createWindow({ w: 1.75, h: 1.08, style: 'sash', lights: 3, mats, hasArchLintel: false });
  gw.position.set(1.55, 1.38, d / 2 + 0.04);
  g.add(gw);

  // Delicate trailing climbing vines & roses framing the pale whitewashed front gable!
  g.add(createIvyCluster([
    [-2.85, 2.65, d / 2 + 0.14, 0.95],
    [-2.55, 3.95, d / 2 + 0.14, 0.90],
    [-0.95, 4.75, d / 2 + 0.14, 0.85],
    [1.15, 4.65, d / 2 + 0.14, 0.85],
    [2.65, 3.15, d / 2 + 0.14, 0.95],
    [0.25, 2.55, d / 2 + 0.14, 0.88],
    [2.45, 2.25, d / 2 + 0.14, 0.85]
  ], mats, 0.28, 1914));

  // Prominent cluster of multi-pot brick chimneys rising boldly behind the steep front gable ridge!
  const mainChim = createChimneyStack({ w: 1.38, d: 0.88, h: 2.85, pots: 3, mats });
  mainChim.position.set(0.35, h + pitchH - 1.05, 0.85);
  g.add(mainChim);

  // Adjoining lower whitewashed wing on the left (south) side with upper multi-pane window & left chimney!
  {
    const lw = 3.8, lh = 3.75, ld = 7.4;
    const lWing = new THREE.Mesh(new THREE.BoxGeometry(lw, lh, ld), mats.creamRender);
    lWing.position.set(-w / 2 - lw / 2 + 0.05, lh / 2, -0.6);
    lWing.castShadow = true;
    lWing.receiveShadow = true;
    g.add(lWing);
    const lRoof = createGableRoof({
      width: ld, length: lw, pitchHeight: 2.1,
      overhangX: 0.18, overhangZ: 0.10,
      mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
    });
    lRoof.rotation.y = Math.PI / 2;
    lRoof.position.set(-w / 2 - lw / 2 + 0.05, lh, -0.6);
    g.add(lRoof);
    const lWin = createWindow({ w: 1.38, h: 1.02, style: 'sash', lights: 3, mats, hasArchLintel: false });
    lWin.position.set(-w / 2 - lw / 2 + 0.25, 2.75, -0.6 + ld / 2 + 0.03);
    g.add(lWin);
    const lChim = createChimneyStack({ w: 0.92, d: 0.68, h: 2.45, pots: 2, mats });
    lChim.position.set(-w / 2 - lw + 0.65, lh + 1.65, -0.8);
    g.add(lChim);
  }

  setShadow(g, true, true);
  return g;
}

// 5. HISTORIC STEEP-ROOFED BRICK COTTAGE IMMEDIATELY RIGHT OF LION ARCHWAY (exact 1914 facade + full photo proportions!)
function buildBreweryFrontCottages(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.frontCottages.w; // 13.8m (exact ~1.85x Arch span matching full historic photo!)
  const d = SQUARE_BUILDINGS.frontCottages.d; // 6.6m
  const h = 4.25; // authentic low cottage eaves sitting right at the 2nd crow-step of the Lion Arch!

  const body = createBrickBox(w, h, d, mats, 'brickBrewery');
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Towering, steeply pitched Buckinghamshire clay-tile roof rising ~2.5m above the Lion Arch plinth!
  const pitchH = 4.45;
  const roof = createGableRoof({
    width: d, length: w, pitchHeight: pitchH,
    overhangX: 0.30, overhangZ: 0.16,
    mats, roofSet: 'clayTile', gableBrickType: 'brickBrewery'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  // Prominent wide rectangular brick chimney stack with 2 tall terracotta pots (~1/3 in from Arch gable!)
  const chim = createChimneyStack({ w: 1.48, d: 0.90, h: 2.65, pots: 2, mats });
  chim.position.set(-2.05, h + pitchH - 1.15, 0.05);
  g.add(chim);

  // UPPER FLOOR: 3 horizontal white-framed casement windows tucked IMMEDIATELY beneath the low overhanging eaves!
  // 1) Left paired white casement with central dark brick/timber pier divider (exact old photo detail!)
  for (const lx of [-4.45, -3.35]) {
    const lCase = createWindow({ w: 0.72, h: 1.02, style: 'sash', lights: 1, mats, hasArchLintel: false });
    lCase.position.set(lx, h - 0.64, d / 2 + 0.02);
    g.add(lCase);
  }
  // 2) Center 2-light horizontal white casement right over the doorway/canopy!
  const midCase = createWindow({ w: 1.48, h: 1.02, style: 'sash', lights: 2, mats, hasArchLintel: false });
  midCase.position.set(0.35, h - 0.64, d / 2 + 0.02);
  g.add(midCase);
  // 3) Right wide 3-light horizontal white casement (matching full shopfront photo!)
  const rightCase = createWindow({ w: 2.25, h: 1.02, style: 'sash', lights: 3, mats, hasArchLintel: false });
  rightCase.position.set(4.10, h - 0.64, d / 2 + 0.02);
  g.add(rightCase);

  // GROUND FLOOR LEFT HALF (exact pre-shopfront Edwardian photo!):
  // Low wide multi-pane cottage parlor window tucked behind the rustic picket fence!
  const cottageWin = createWindow({ w: 1.92, h: 1.10, style: 'sash', lights: 3, mats, hasArchLintel: false });
  cottageWin.position.set(-3.88, 1.32, d / 2 + 0.02);
  g.add(cottageWin);

  // Low weathered wooden picket fence running from Lion Arch pier to the doorway, with end gate post
  const picket = createPicketFence(5.25, 0.86, mats);
  picket.position.set(-3.92, 0, d / 2 + 0.68);
  g.add(picket);
  const endPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.98, 0.14), mats.woodDark);
  endPost.position.set(-1.26, 0.49, d / 2 + 0.68);
  g.add(endPost);

  // Lush sprawling climbing bush / rose creeper bursting behind the picket fence & framing the parlor window up to the upper sill!
  g.add(createIvyCluster([
    [-4.85, 1.45, d / 2 + 0.28, 1.15],
    [-4.15, 2.25, d / 2 + 0.30, 1.30],
    [-3.45, 2.45, d / 2 + 0.30, 1.25],
    [-2.75, 1.95, d / 2 + 0.32, 1.35],
    [-2.20, 1.40, d / 2 + 0.30, 1.15],
    [-3.85, 2.85, d / 2 + 0.22, 1.05]
  ], mats, 0.30, 99));

  // GROUND FLOOR CENTER & RIGHT HALF:
  // Continuous lean-to clay-tiled pent roof & painted fascia canopy hood sheltering doorway & parlor/shop windows!
  {
    const hoodW = 7.45, hoodD = 0.78, hoodX = 2.95;
    const hoodFascia = new THREE.Mesh(new THREE.BoxGeometry(hoodW, 0.20, 0.12), mats.stone);
    hoodFascia.position.set(hoodX, 2.48, d / 2 + hoodD);
    g.add(hoodFascia);
    const hoodSlope = new THREE.Mesh(
      new THREE.BoxGeometry(hoodW + 0.08, 0.12, Math.hypot(hoodD + 0.08, 0.38)),
      mats.clayRoof
    );
    hoodSlope.position.set(hoodX, 2.72, d / 2 + hoodD * 0.5);
    hoodSlope.rotation.x = Math.atan2(0.38, hoodD + 0.08);
    g.add(hoodSlope);
  }

  // Recessed dark weathered timber doorway immediately left of the projecting parlor window!
  const door = createDoor({ w: 1.05, h: 2.25, mats, doorMat: mats.woodDark });
  door.position.set(-0.22, 0, d / 2 + 0.02);
  g.add(door);

  // Projecting wide Edwardian bay/parlor windows resting on red-brick stallriser plinths under the lean-to canopy!
  for (const [wx, ww] of [[2.05, 2.35], [4.95, 2.25]]) {
    const plinth = createBrickBox(ww + 0.18, 0.88, 0.24, mats, 'brickBrewery');
    plinth.position.set(wx, 0.44, d / 2 + 0.12);
    g.add(plinth);
    const bowWin = createWindow({ w: ww, h: 1.48, style: 'sash', lights: 3, mats, hasArchLintel: false });
    bowWin.position.set(wx, 1.62, d / 2 + 0.22);
    g.add(bowWin);
  }

  setShadow(g, true, true);
  return g;
}

// Generic charming Buckinghamshire Edwardian cottage/shopfront for perimeter & Duke Street
function buildTownhouse({ w = 9.0, d = 6.2, h = 5.6, pitchH = 2.6, brickType = 'brickWarm', roofSet = 'clayTile', hasAwning = false, isRender = false, mats }) {
  const g = new THREE.Group();
  let body;
  if (isRender) {
    body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.creamRender);
    body.castShadow = true;
    body.receiveShadow = true;
  } else {
    body = createBrickBox(w, h, d, mats, brickType);
  }
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);

  const roof = createGableRoof({
    width: d, length: w, pitchHeight: pitchH,
    mats, roofSet, gableBrickType: brickType
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  const chim = createChimneyStack({ w: 0.85, d: 0.65, h: 1.85, pots: 2, mats });
  chim.position.set(w * 0.25, h + pitchH * 0.68, 0);
  g.add(chim);

  const bays = Math.max(2, Math.floor(w / 3.1));
  for (let i = 0; i < bays; i++) {
    const wx = -w / 2 + ((i + 0.5) / bays) * w;
    const uw = createWindow({ w: 1.15, h: 1.42, style: 'sash', mats });
    uw.position.set(wx, h - 1.45, d / 2 + 0.02);
    g.add(uw);

    if (i === 0) {
      const door = createDoor({ w: 1.05, h: 2.15, mats, doorMat: mats.woodGreen });
      door.position.set(wx, 0, d / 2 + 0.03);
      g.add(door);
    } else {
      const lw = createWindow({ w: hasAwning ? 1.85 : 1.2, h: 1.55, style: 'sash', lights: hasAwning ? 2 : 1, mats });
      lw.position.set(wx, 1.55, d / 2 + 0.02);
      g.add(lw);
    }
  }

  if (hasAwning) {
    // Edwardian canvas shopfront awning (visible down Duke Street in Photo 1!)
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.09, 1.45), mats.awningStripe);
    awning.rotation.x = 0.42;
    awning.position.set(w * 0.12, 2.55, d / 2 + 0.68);
    awning.castShadow = true;
    g.add(awning);
  }

  setShadow(g, true, true);
  return g;
}

// Helper to build a flat horizontal 3D polygon from OS map pixel vertices
function buildMapPolygonMesh(ptsPx, material, yOffset = 0) {
  const shape = new THREE.Shape();
  ptsPx.forEach(([px, py], idx) => {
    const w = mapToWorld(px, py);
    // ShapeGeometry rotated -PI/2 around X maps (sx, sy, 0) -> (sx, 0, -sy)
    if (idx === 0) shape.moveTo(w.x, -w.z);
    else shape.lineTo(w.x, -w.z);
  });
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = yOffset;
  mesh.receiveShadow = true;
  return mesh;
}

// Builds the entire Market Square Ground, Malthouse (443), surrounding historic buildings, roads, gardens, gas lamps & Chiltern trees!
export function buildMalthouseAndSquare(mats, colliders) {
  const root = new THREE.Group();
  root.name = 'MarketSquareAndMalthouse';
  const lights = [];

  // 1. OS-Map-Accurate Ground, Road Network, Burgage Gardens & Sidewalks
  // Cleanly separated vertical strata + polygonOffset so aerial views have ZERO Z-fighting!
  // Outer Chiltern countryside meadow base
  const meadowBaseMat = new THREE.MeshStandardMaterial({ color: '#4b5e39', roughness: 0.96 });
  const meadowBase = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), meadowBaseMat);
  meadowBase.rotation.x = -Math.PI / 2;
  meadowBase.position.y = -0.20;
  meadowBase.receiveShadow = true;
  root.add(meadowBase);

  // Warm compacted earth/yard apron under built-up town plots so narrow alleys never show raw grass
  const townYardMat = mats.makeTiledMat(mats.sets.marketGround, 26, 20, 0.94, 0.025).clone();
  townYardMat.polygonOffset = true;
  townYardMat.polygonOffsetFactor = -1;
  townYardMat.polygonOffsetUnits = -1;
  const townBase = new THREE.Mesh(new THREE.PlaneGeometry(210, 145), townYardMat);
  townBase.rotation.x = -Math.PI / 2;
  townBase.position.set(16, -0.14, -4);
  townBase.receiveShadow = true;
  root.add(townBase);

  // Historic green garden & paddock plots directly from the 1910s OS map (507, 508, High St burgage plots 439/436/434)
  for (const gp of GARDEN_POLYGONS_PX) {
    const gMat = new THREE.MeshStandardMaterial({
      color: gp.color,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    root.add(buildMapPolygonMesh(gp.pts, gMat, -0.07));
  }

  // Exact OS Map Edwardian Macadam/Gravel Roads: Market Square, Duke Street, High Street & Church End
  const roadMat = mats.makeTiledMat(mats.sets.marketGround, 0.25, 0.25, 0.88, 0.04).clone();
  roadMat.polygonOffset = true;
  roadMat.polygonOffsetFactor = -3;
  roadMat.polygonOffsetUnits = -3;
  root.add(buildMapPolygonMesh(ROAD_POLYGONS_PX.mainRoads, roadMat, 0.0));

  // Back Lane (warm ochre gravel lane along the rear of the Brewery & burgage gardens)
  const backLaneMat = roadMat.clone();
  backLaneMat.color = new THREE.Color('#d8c8a2');
  backLaneMat.polygonOffsetFactor = -4;
  backLaneMat.polygonOffsetUnits = -4;
  root.add(buildMapPolygonMesh(ROAD_POLYGONS_PX.backLane, backLaneMat, 0.012));

  // Low brick boundary walls dividing the long High Street burgage gardens (439, 436, 434) flush to Back Lane SW curb
  const burgageWallSpecs = [
    [606, 268, 800, 115],
    [640, 326, 822, 162],
    [676, 384, 876, 209]
  ];
  for (const [x0, y0, x1, y1] of burgageWallSpecs) {
    const p0 = mapToWorld(x0, y0);
    const p1 = mapToWorld(x1, y1);
    const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const ang = Math.atan2(-(p1.z - p0.z), p1.x - p0.x);
    const wall = createBrickBox(len, 1.55, 0.34, mats, 'brickWarm');
    wall.position.set((p0.x + p1.x) / 2, 0.775, (p0.z + p1.z) / 2);
    wall.rotation.y = ang;
    wall.userData.isSquareCollider = true;
    root.add(wall);
  }

  // Raised stone flagstone sidewalks tracing the exact dotted OS map pavement curbs
  const paveMat = mats.makeTiledMat(mats.sets.flagstone, 8, 1.2, 0.84, 0.03);
  for (const sw of SIDEWALKS) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(sw.w, 0.12, sw.d), paveMat);
    p.position.set(sw.x, 0.06, sw.z);
    p.rotation.y = sw.rotY;
    p.receiveShadow = true;
    root.add(p);
  }

  // 2. THE MALTHOUSE (Plot 443 — Church End, SW of Market Square!)
  // Positioned directly in world coordinates inside buildMalthouse() from MALTHOUSE_LAYOUT
  const malthouseObj = buildMalthouse(mats);
  root.add(malthouseObj.group);

  // 3. GRAND 3-STORY BANK BUILDING (NW corner of Market Square & Duke Street — exact OSM footprint!)
  const bank = buildBankBuilding(mats);
  bank.position.set(SQUARE_BUILDINGS.bank.x, 0, SQUARE_BUILDINGS.bank.z);
  bank.rotation.y = SQUARE_BUILDINGS.bank.rotY;
  root.add(bank);

  // 3B. SMALL-GABLED LINK BUILDING & SHOP BEHIND MARKET HALL (24 Market Square / Michael Graham — exact OSM footprint!)
  const bankLink = buildBankLinkBuilding(mats);
  bankLink.position.set(SQUARE_BUILDINGS.bankLink.x, 0, SQUARE_BUILDINGS.bankLink.z);
  bankLink.rotation.y = SQUARE_BUILDINGS.bankLink.rotY;
  root.add(bankLink);

  // 4. TWIN-GABLED HALF-TIMBERED TUDOR HOUSE ("The Gables" / Stratfords — exact OSM footprint!)
  const tudorHouses = buildTwinGableTudorHouses(mats);
  tudorHouses.position.set(SQUARE_BUILDINGS.tudor.x, 0, SQUARE_BUILDINGS.tudor.z);
  tudorHouses.rotation.y = SQUARE_BUILDINGS.tudor.rotY;
  root.add(tudorHouses);

  // 5. CREEPER-CLAD 2-STORY HIPPED GEORGIAN HOUSE + CLIPPED PRIVET HEDGE ("The Old Vicarage" — exact OSM footprint!)
  const wisteriaRacemes = [];
  const ivyHouse = buildIvyGeorgianHouse(mats, wisteriaRacemes);
  ivyHouse.position.set(SQUARE_BUILDINGS.ivy.x, 0, SQUARE_BUILDINGS.ivy.z);
  ivyHouse.rotation.y = SQUARE_BUILDINGS.ivy.rotY;
  root.add(ivyHouse);

  // 5B. TALL 2.5-STORY BRICK GABLE HOUSE & HALF-TIMBERED CHURCH STREET COTTAGES (Radhuni — exact OSM footprint!)
  const radhuniGable = buildRadhuniGableHouse(mats);
  radhuniGable.position.set(SQUARE_BUILDINGS.radhuniGable.x, 0, SQUARE_BUILDINGS.radhuniGable.z);
  radhuniGable.rotation.y = SQUARE_BUILDINGS.radhuniGable.rotY;
  root.add(radhuniGable);

  const radhuniCott = buildRadhuniCottages(mats);
  radhuniCott.position.set(SQUARE_BUILDINGS.radhuniCott.x, 0, SQUARE_BUILDINGS.radhuniCott.z);
  radhuniCott.rotation.y = SQUARE_BUILDINGS.radhuniCott.rotY;
  root.add(radhuniCott);

  // 5B-2. PICTURESQUE CREEPER-CLAD WHITEWASHED FRONT-GABLED COTTAGE AT THE BEND OF CHURCH STREET (Francis Frith photo!)
  const churchEndGable = buildChurchEndGableCottage(mats);
  churchEndGable.position.set(SQUARE_BUILDINGS.churchEndGable.x, 0, SQUARE_BUILDINGS.churchEndGable.z);
  churchEndGable.rotation.y = SQUARE_BUILDINGS.churchEndGable.rotY;
  root.add(churchEndGable);

  // 5C. EXACT OSM REAR WINGS (Strutt & Parker, Stratfords rear notch, The Old Vicarage rear garden wings!)
  for (const [key, wing] of Object.entries(OSM_MARKET_REAR_POLYS)) {
    const isSlate = key.startsWith('oldVicarage');
    const brickType = isSlate ? 'brickBrewery' : 'brickWarm';
    const roofSet = isSlate ? 'slateTile' : 'clayTile';
    const prism = createPolygonPrism(wing.pts, wing.h, mats, brickType, 0.02);
    prism.userData.isSquareCollider = true;
    root.add(prism);
    if (wing.pts.length === 4) {
      const [p0, p1, p2, p3] = wing.pts;
      const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      // Ridge runs cleanly along the NW-SE wing axis for struttRear, and along the longer axis for all other wings!
      const along01to32 = key === 'struttRear' ? true : (d01 <= d12);
      const roof = along01to32
        ? createQuadGableRoof({ pA0: p0, pA1: p1, pB0: p3, pB1: p2, yBase: wing.h, pitchH: 2.1, roofSet, gableBrickType: brickType, mats })
        : createQuadGableRoof({ pA0: p1, pA1: p2, pB0: p0, pB1: p3, yBase: wing.h, pitchH: 2.1, roofSet, gableBrickType: brickType, mats });
      root.add(roof);
    }
  }

  // 6. BRICK COTTAGE ROW IMMEDIATELY RIGHT OF LION ARCHWAY (Plot 440, flush with Lion Arch south pier!)
  const frontCottages = buildBreweryFrontCottages(mats);
  frontCottages.position.set(SQUARE_BUILDINGS.frontCottages.x, 0, SQUARE_BUILDINGS.frontCottages.z);
  frontCottages.rotation.y = SQUARE_BUILDINGS.frontCottages.rotY;
  root.add(frontCottages);

  // Continuing High Street East cottages (Plots 439, 436)
  for (const hs of SQUARE_BUILDINGS.highStEast) {
    const th = buildTownhouse({
      w: hs.w, d: hs.d, h: hs.h, pitchH: 2.7,
      brickType: hs.brickType, roofSet: 'clayTile',
      hasAwning: hs.hasAwning, isRender: hs.isRender, mats
    });
    th.position.set(hs.x, 0, hs.z);
    th.rotation.y = hs.rotY;
    root.add(th);
  }

  // 7. DUKE STREET COTTAGES & SHOPS RECEDING NORTH (West & East sides — exact 10–12m OS map width!)
  for (const ds of [...SQUARE_BUILDINGS.dukeWest, ...SQUARE_BUILDINGS.dukeEast]) {
    const th = buildTownhouse({
      w: ds.w, d: ds.d, h: ds.h, pitchH: 2.5,
      brickType: 'brickWarm', roofSet: 'clayTile',
      hasAwning: ds.hasAwning, isRender: ds.isRender, mats
    });
    th.position.set(ds.x, 0, ds.z);
    th.rotation.y = ds.rotY;
    root.add(th);
  }

  // Plot 451 brick range immediately north of the Brewery NW range
  {
    const p451 = SQUARE_BUILDINGS.plot451;
    const th = buildTownhouse({
      w: p451.w, d: p451.d, h: p451.h, pitchH: 2.2,
      brickType: 'brickBrewery', roofSet: 'slateTile',
      hasAwning: false, isRender: false, mats
    });
    th.position.set(p451.x, 0, p451.z);
    th.rotation.y = p451.rotY;
    root.add(th);
  }

  // 8. SOUTHERN MARKET SQUARE, HIGH STREET WEST & CHURCH END COTTAGES (Refs 546, 544, 555, 423-426)
  for (const ss of SQUARE_BUILDINGS.southAndChurchEnd) {
    const th = buildTownhouse({
      w: ss.w, d: ss.d, h: ss.h, pitchH: ss.isChurchStBrickCorner ? 3.25 : 2.6,
      brickType: ss.isChurchStBrickCorner ? 'brickBrewery' : 'brickRed',
      roofSet: 'clayTile',
      hasAwning: ss.hasAwning, isRender: ss.isRender, mats
    });
    if (ss.isChurchStBrickCorner) {
      // Exact Francis Frith left-foreground details: circular bullseye attic vent on East brick gable wall + open dark timber yard gates!
      const ventRing = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.04, 8, 16), mats.whitePaint);
      ventRing.rotation.y = -Math.PI / 2;
      ventRing.position.set(-ss.w / 2 - 0.03, ss.h - 0.95, 0.65);
      th.add(ventRing);
      const ventHole = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), mats.ironDark);
      ventHole.rotation.y = -Math.PI / 2;
      ventHole.position.set(-ss.w / 2 - 0.02, ss.h - 0.95, 0.65);
      th.add(ventHole);

      // Sturdy dark timber plank yard gates & gateposts flanking the alley beside the brick house corner!
      const gPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.25, 0.22), mats.woodDark);
      gPost.position.set(-ss.w / 2 - 0.18, 1.125, ss.d / 2 + 0.12);
      th.add(gPost);
      const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.85, 0.09), mats.woodDark);
      gateLeaf.position.set(-ss.w / 2 - 1.02, 0.94, ss.d / 2 + 0.14);
      gateLeaf.rotation.y = 0.18;
      th.add(gateLeaf);
    }
    th.position.set(ss.x, 0, ss.z);
    th.rotation.y = ss.rotY;
    root.add(th);
  }

  // 9. VICTORIAN CAST-IRON GAS STREET LAMPS & MARKET SQUARE FURNITURE (placed cleanly along OSM Market Square curbs!)
  const lampPxCoords = [
    [408, 224], // NW Market Square sidewalk near Michael Graham & Stratfords
    [474, 178], // corner of Duke Street & Bank
    [540, 260], // East side in front of Cottage Row (440)
    [336, 336], // West corner of Market Square near The Old Vicarage / Church Street
    [255, 362], // Church Street approach to Malthouse
    [468, 350], // South Market Square corner turning into High Street
    [572, 340]  // High Street East sidewalk
  ];
  for (const [lpx, lpy] of lampPxCoords) {
    const lw = mapToWorld(lpx, lpy);
    const gl = createGasLamp(mats, { isWallBracket: false });
    gl.group.position.set(lw.x, 0, lw.z);
    root.add(gl.group);
    lights.push(gl.light);
  }

  // Timber Edwardian market bench on the NW Market Square pavement facing Market Hall
  const bench = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.48), mats.woodOak);
  seat.position.y = 0.46;
  bench.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.07), mats.woodOak);
  back.position.set(0, 0.78, -0.22);
  back.rotation.x = -0.18;
  bench.add(back);
  for (const lx of [-0.85, 0.85]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.44), mats.ironDark);
    leg.position.set(lx, 0.23, 0);
    bench.add(leg);
  }
  const benchPos = osmToWorld(478, 185);
  bench.position.set(benchPos.x, 0.11, benchPos.z);
  bench.rotation.y = 0.74;
  setShadow(bench, true, true);
  root.add(bench);

  // 10. LUSH CHILTERN HILLS TREES FRAMING THE SKYLINE (placed neatly inside gardens & countryside, never in roads!)
  const treePxCoords = [
    // End of Duke Street / North skyline
    [468, -45, 14.5], [445, -55, 13.5], [508, -48, 13.0],
    // Plot 507 & 508 gardens NW of Market Square & behind Malthouse
    [255, 85, 13.5], [295, 140, 12.5], [160, 120, 14.5], [115, 70, 14.0],
    // West & South of Malthouse / Church End (+ lush deciduous tree beside the far west end of the jettied Church St cottages!)
    [55, 255, 14.5], [52, 320, 13.0], [190, 460, 13.5], [360, 445, 14.0], [248, 350, 10.2],
    // High Street East burgage gardens (439, 436, 434)
    [725, 215, 12.5], [765, 270, 13.5], [815, 230, 13.0], [740, 355, 13.5],
    // Beyond Back Lane (NE countryside behind Dray Sheds O & SE of Stable Yard)
    [995, -18, 14.5], [1030, 52, 15.0], [990, 145, 14.0], [640, -15, 13.5]
  ];
  const animatedTrees = [];
  treePxCoords.forEach(([tpx, tpy, th], i) => {
    const tw = mapToWorld(tpx, tpy);
    const tree = createChilternTree(mats, th, i * 31 + 7);
    tree.position.set(tw.x, 0, tw.z);
    root.add(tree);
    if (tree.userData.canopy) animatedTrees.push(tree);
  });

  setShadow(root, true, true);

  return {
    group: root,
    lights,
    update: (dt, elapsed) => {
      // Gently turn the white wooden Malthouse oast wind cowl in the Chiltern breeze!
      malthouseObj.cowlPivot.rotation.y = 0.65 + Math.sin(elapsed * 0.28) * 0.35;
      // Subtle natural wind sway in the deciduous tree canopies
      for (const t of animatedTrees) {
        const s = t.userData.swaySeed;
        t.userData.canopy.rotation.z = Math.sin(elapsed * 0.85 + s) * 0.014;
        t.userData.canopy.rotation.x = Math.cos(elapsed * 0.62 + s * 1.3) * 0.010;
      }
      // Gentle breeze sway in the hanging lavender wisteria blossom racemes
      for (const r of wisteriaRacemes) {
        r.mesh.rotation.z = Math.sin(elapsed * 1.35 + r.seed) * 0.045;
        r.mesh.rotation.x = Math.cos(elapsed * 1.05 + r.seed * 0.7) * 0.032;
      }
    },
    registerColliders: () => {
      root.updateWorldMatrix(true, true);
      root.traverse((child) => {
        if (child.userData && child.userData.isSquareCollider) {
          colliders.addFromObject(child, 0.08, 'SquareBuilding');
        }
      });
    }
  };
}
