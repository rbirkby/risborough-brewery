import * as THREE from 'three';
import {
  createBrickBox,
  createWindow,
  createDoor,
  createGableRoof,
  createChimneyStack,
  createDownpipe,
  createIvyCluster,
  createPicketFence,
  createGasLamp,
  setShadow
} from './archHelpers.js';
import {
  mapToWorld,
  MALTHOUSE_LAYOUT,
  SQUARE_BUILDINGS,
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

  // Cobblestone malthouse courtyard apron
  const mYardMat = mats.makeTiledMat(mats.sets.cobble, 6, 9, 0.82, 0.05);
  const mYard = new THREE.Mesh(new THREE.PlaneGeometry(24, 34), mYardMat);
  mYard.rotation.x = -Math.PI / 2;
  mYard.position.set(5, 0.014, 0);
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

// 2. GRAND 3-STORY BANK BUILDING ("The Capital & Counties Bank, Ltd." — NW side of Square at Duke St corner)
function buildBankBuilding(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.bank.w, d = SQUARE_BUILDINGS.bank.d, h = 9.4;

  const body = createBrickBox(w, h, d, mats, 'brickRed');
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Stone ground-floor plinth & mid string courses
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.24, d + 0.34), mats.stone);
  cornice.position.y = h;
  g.add(cornice);

  // Steep pitched Welsh slate roof with parapet end gables & end chimney stacks (exact Photo 1!)
  const roof = createGableRoof({
    width: d, length: w, pitchHeight: 2.8,
    overhangX: 0.16, overhangZ: 0.08,
    mats, roofSet: 'slateTile', gableBrickType: 'brickRed'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  for (const sx of [-w / 2 + 0.55, w / 2 - 0.55]) {
    const chim = createChimneyStack({ w: 0.9, d: 0.65, h: 2.1, pots: 2, mats });
    chim.position.set(sx, h + 1.4, 0);
    g.add(chim);
  }

  // Iconic dark-green & gold signboard fascia ("THE CAPITAL & COUNTIES BANK, LTD.")
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.62, 0.18), mats.signBankFascia);
  fascia.position.set(0, 3.38, d / 2 + 0.09);
  g.add(fascia);

  // 5 tall ground-floor bank windows + classical arched entrance door on the right (exact Photo 1!)
  for (let i = 0; i < 5; i++) {
    const wx = -w / 2 + 1.35 + i * 2.02;
    const gw = createWindow({ w: 1.15, h: 1.85, style: 'sash', mats });
    gw.position.set(wx, 1.78, d / 2 + 0.02);
    g.add(gw);
  }

  // Arched stone bank entrance on right corner
  const archDoor = createDoor({ w: 1.32, h: 2.45, mats, hasFanlight: true, doorMat: mats.woodDark });
  archDoor.position.set(w / 2 - 1.35, 0, d / 2 + 0.04);
  g.add(archDoor);

  const archSurround = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.14, 8, 16, Math.PI), mats.stone);
  archSurround.position.set(w / 2 - 1.35, 2.38, d / 2 + 0.08);
  g.add(archSurround);

  // Upper 2 floors: 3 grand evenly-spaced Georgian sash windows per floor!
  for (const wy of [5.15, 7.65]) {
    for (const wx of [-3.9, 0.0, 3.9]) {
      const uw = createWindow({
        w: (wy < 6 && wx === 0) ? 1.75 : 1.28,
        h: wy < 6 ? 1.65 : 1.42,
        style: 'sash',
        lights: (wy < 6 && wx === 0) ? 3 : 1,
        mats
      });
      uw.position.set(wx, wy, d / 2 + 0.02);
      g.add(uw);
    }
  }

  // Downpipe on side
  const pipe = createDownpipe(h, mats);
  pipe.position.set(-w / 2 + 0.25, 0, d / 2 + 0.08);
  g.add(pipe);

  setShadow(g, true, true);
  return g;
}

// 3. HISTORIC TWIN-GABLED HALF-TIMBERED HOUSES (NW side behind Market Hall, Photo 1 left!)
function buildTwinGableTudorHouses(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.tudor.w, d = SQUARE_BUILDINGS.tudor.d, h = 5.4;

  // Main brick & half-timber body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.halfTimber);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Main back pitched clay-tile roof
  const mainRoof = createGableRoof({
    width: d, length: w, pitchHeight: 3.1,
    mats, roofSet: 'clayTile', halfTimberGable: true
  });
  mainRoof.rotation.y = Math.PI / 2;
  mainRoof.position.y = h;
  g.add(mainRoof);

  // ICONIC TWIN STEEP FRONT-FACING HALF-TIMBERED GABLES (exact Photo 1!)
  for (const gx of [-3.1, 3.1]) {
    const crossGable = createGableRoof({
      width: 5.4, length: d * 0.72, pitchHeight: 3.3,
      overhangX: 0.26, overhangZ: 0.28,
      mats, roofSet: 'clayTile', halfTimberGable: true
    });
    crossGable.position.set(gx, h, 1.15);
    g.add(crossGable);

    // Attic gable casement window
    const atticWin = createWindow({ w: 1.25, h: 1.05, style: 'sash', lights: 2, mats });
    atticWin.position.set(gx, h + 1.05, d / 2 + 0.02);
    g.add(atticWin);

    // 1st floor casement window
    const midWin = createWindow({ w: 1.48, h: 1.22, style: 'sash', lights: 3, mats });
    midWin.position.set(gx, 3.85, d / 2 + 0.02);
    g.add(midWin);

    // Ground floor wide mullioned shop/parlor window
    const groundWin = createWindow({ w: 2.1, h: 1.38, style: 'sash', lights: 3, mats });
    groundWin.position.set(gx - 0.55, 1.55, d / 2 + 0.02);
    g.add(groundWin);
  }

  // Cottage door between gables
  const door = createDoor({ w: 1.08, h: 2.15, mats, doorMat: mats.woodDark });
  door.position.set(0.15, 0, d / 2 + 0.03);
  g.add(door);

  // Tall central Tudor brick chimney rising prominently between the twin gables (exact Photo 1!)
  const chim = createChimneyStack({ w: 1.15, d: 0.92, h: 3.4, pots: 2, mats });
  chim.position.set(0, h + 2.2, 0.2);
  g.add(chim);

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

// Authentic Climbing English Wisteria (gnarled twisting woody vines + feathery pinnate leaves + cascading lavender racemes!)
function buildClimbingWisteria(w, h, d, mats, swayRacemesOut) {
  const g = new THREE.Group();
  let s = 173;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const frontZ = d / 2 + 0.05;
  const vinePaths = [
    // Main climbing gnarled woody trunks rising between the tall Georgian sash windows
    {
      r: 0.065,
      pts: [
        [-4.95, 0.0, frontZ + 0.05],
        [-5.05, 1.1, frontZ + 0.08],
        [-4.85, 2.3, frontZ + 0.06],
        [-4.92, 3.6, frontZ + 0.07],
        [-4.80, 5.1, frontZ + 0.05],
        [-4.55, 5.65, frontZ + 0.05]
      ]
    },
    {
      r: 0.075,
      pts: [
        [-1.95, 0.0, frontZ + 0.06],
        [-1.82, 1.0, frontZ + 0.08],
        [-2.04, 2.1, frontZ + 0.06],
        [-1.92, 3.15, frontZ + 0.08],
        [-2.02, 4.4, frontZ + 0.06],
        [-1.88, 5.62, frontZ + 0.05]
      ]
    },
    {
      r: 0.072,
      pts: [
        [1.15, 0.0, frontZ + 0.06],
        [1.26, 1.15, frontZ + 0.08],
        [1.06, 2.35, frontZ + 0.07],
        [1.18, 3.55, frontZ + 0.07],
        [1.08, 4.85, frontZ + 0.06],
        [1.22, 5.62, frontZ + 0.05]
      ]
    },
    {
      r: 0.062,
      pts: [
        [4.55, 0.0, frontZ + 0.05],
        [4.42, 1.25, frontZ + 0.07],
        [4.62, 2.65, frontZ + 0.06],
        [4.48, 4.15, frontZ + 0.06],
        [4.58, 5.58, frontZ + 0.05]
      ]
    },
    // Lower horizontal training cordon arching gracefully across above ground-floor windows & door pediment!
    {
      r: 0.050,
      pts: [
        [-5.2, 2.98, frontZ + 0.07],
        [-3.5, 3.06, frontZ + 0.09],
        [-1.95, 3.02, frontZ + 0.08],
        [-0.5, 3.22, frontZ + 0.14], // arches gently over the triangular door pediment!
        [1.12, 3.02, frontZ + 0.08],
        [2.75, 3.08, frontZ + 0.09],
        [4.75, 2.96, frontZ + 0.07]
      ]
    },
    // Upper horizontal training cordon running beneath the eaves across the entire Georgian facade!
    {
      r: 0.048,
      pts: [
        [-5.3, 5.60, frontZ + 0.06],
        [-3.4, 5.68, frontZ + 0.08],
        [-1.85, 5.62, frontZ + 0.07],
        [-0.4, 5.68, frontZ + 0.08],
        [1.2, 5.62, frontZ + 0.07],
        [2.8, 5.68, frontZ + 0.08],
        [4.8, 5.58, frontZ + 0.06]
      ]
    }
  ];

  // Build gnarled woody vine tubes & sample leaf/blossom anchor points along every vine
  const leafGeo = getSharedLeafClusterGeo();
  const racemeGeo = getSharedRacemeGeo();

  const addLeafFrond = (pos, scale) => {
    const m = new THREE.Mesh(leafGeo, mats.wisteriaLeaf);
    m.position.set(pos.x + (rand() - 0.5) * 0.28, pos.y + (rand() - 0.5) * 0.22, pos.z + 0.14 + rand() * 0.14);
    m.scale.set(scale * (0.95 + rand() * 0.35), scale * (0.80 + rand() * 0.28), scale * 0.52);
    m.rotation.set((rand() - 0.5) * 0.45, (rand() - 0.5) * 0.7, (rand() - 0.5) * 0.45);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  const addBlossomRaceme = (pos, len, wid) => {
    const m = new THREE.Mesh(racemeGeo, mats.wisteriaBlossom);
    m.position.set(pos.x + (rand() - 0.5) * 0.22, pos.y + 0.04, pos.z + 0.18 + rand() * 0.18);
    m.scale.set(wid, len, wid);
    m.rotation.y = rand() * Math.PI * 2;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    if (swayRacemesOut) {
      swayRacemesOut.push({ mesh: m, seed: rand() * 100 });
    }
  };

  vinePaths.forEach((vp, idx) => {
    const curve = new THREE.CatmullRomCurve3(vp.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const tubeGeo = new THREE.TubeGeometry(curve, 22, vp.r, 6, false);
    const tube = new THREE.Mesh(tubeGeo, mats.treeBark);
    tube.castShadow = true;
    tube.receiveShadow = true;
    g.add(tube);

    const isHorizontal = idx >= 4;
    const leafSamples = isHorizontal ? 22 : 9;
    for (let i = 0; i <= leafSamples; i++) {
      const t = i / leafSamples;
      if (!isHorizontal && t < 0.18) continue; // keep gnarly bare woody trunk visible near the soil!
      const pt = curve.getPoint(t);
      addLeafFrond(pt, isHorizontal ? 0.88 + rand() * 0.26 : 0.78 + rand() * 0.24);
    }

    // Abundant cascading lavender-lilac wisteria flower racemes draping from both horizontal vines & upper columns!
    const bloomSamples = isHorizontal ? 19 : 5;
    for (let i = 0; i <= bloomSamples; i++) {
      const t = (i + 0.35) / (bloomSamples + 0.7);
      if (!isHorizontal && t < 0.35) continue;
      const pt = curve.getPoint(Math.min(0.98, t));
      const len = (isHorizontal ? 0.58 : 0.48) + rand() * 0.36;
      const wid = 0.26 + rand() * 0.14;
      addBlossomRaceme(pt, len, wid);
      // Occasional double-clustered raceme for lush springtime bloom!
      if (isHorizontal && rand() > 0.45) {
        addBlossomRaceme(
          new THREE.Vector3(pt.x + (rand() - 0.5) * 0.32, pt.y - 0.06, pt.z + 0.06),
          len * (0.72 + rand() * 0.28),
          wid * 0.88
        );
      }
    }
  });

  return g;
}

// 4. WISTERIA-CLAD 2-STORY GEORGIAN HOUSE WITH CLIPPED PRIVET HEDGE (NW Market Square)
function buildIvyGeorgianHouse(mats, swayRacemesOut) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.ivy.w, d = SQUARE_BUILDINGS.ivy.d, h = 6.1;

  const body = createBrickBox(w, h, d, mats, 'brickBrewery');
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);

  const roof = createGableRoof({
    width: d, length: w, pitchHeight: 2.6,
    mats, roofSet: 'slateTile', gableBrickType: 'brickBrewery'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  const chim = createChimneyStack({ w: 0.9, d: 0.65, h: 1.9, pots: 2, mats });
  chim.position.set(-w / 2 + 1.0, h + 1.8, 0);
  g.add(chim);

  // Classical triangular pedimented doorway (exact Photo 2!)
  const door = createDoor({ w: 1.12, h: 2.25, mats, hasPediment: true, doorMat: mats.woodDark });
  door.position.set(-0.5, 0, d / 2 + 0.04);
  g.add(door);

  // Tall white-framed Georgian sash windows (3 upper, 2 lower)
  for (const wx of [-3.5, -0.5, 2.7]) {
    const uw = createWindow({ w: 1.18, h: 1.65, style: 'sash', mats });
    uw.position.set(wx, 4.45, d / 2 + 0.02);
    g.add(uw);
  }
  for (const wx of [-3.5, 2.7]) {
    const lw = createWindow({ w: 1.18, h: 1.65, style: 'sash', mats });
    lw.position.set(wx, 1.75, d / 2 + 0.02);
    g.add(lw);
  }

  // Lush climbing English Wisteria with woody twisting vines, pinnate leaves & cascading lavender blooms!
  g.add(buildClimbingWisteria(w, h, d, mats, swayRacemesOut));

  // Front wooden picket fence + realistic clipped English privet hedges framing the front garden gate!
  const picketLeft = createPicketFence(3.8, 0.92, mats);
  picketLeft.position.set(-3.7, 0, d / 2 + 1.95);
  g.add(picketLeft);

  const picketRight = createPicketFence(5.3, 0.92, mats);
  picketRight.position.set(3.05, 0, d / 2 + 1.95);
  g.add(picketRight);

  // Wooden gate posts framing the footpath to the pedimented doorway (x = -0.5)
  for (const gx of [-1.72, 0.36]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.18, 0.14), mats.woodOak);
    post.position.set(gx, 0.59, d / 2 + 1.95);
    g.add(post);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), mats.woodOak);
    finial.position.set(gx, 1.24, d / 2 + 1.95);
    g.add(finial);
  }

  // Clipped English privet hedges tucked cleanly behind the low front picket fence on both sides of the path
  const hedgeLeft = buildClippedPrivetHedge(3.7, 1.48, 1.05, mats, 41);
  hedgeLeft.position.set(-3.7, 0, d / 2 + 1.32);
  g.add(hedgeLeft);

  const hedgeRight = buildClippedPrivetHedge(5.2, 1.48, 1.05, mats, 83);
  hedgeRight.position.set(3.05, 0, d / 2 + 1.32);
  g.add(hedgeRight);

  setShadow(g, true, true);
  return g;
}

// 5. BRICK COTTAGE ROW IMMEDIATELY RIGHT OF LION ARCHWAY (014.png, 015.png, Photo 2 & 3!)
function buildBreweryFrontCottages(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.frontCottages.w, d = SQUARE_BUILDINGS.frontCottages.d, h = 4.95;

  const body = createBrickBox(w, h, d, mats, 'brickRed');
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Steep dark Buckinghamshire clay-tile roof (exact 014.png silhouette!)
  const roof = createGableRoof({
    width: d, length: w, pitchHeight: 3.55,
    overhangX: 0.25, overhangZ: 0.22,
    mats, roofSet: 'clayTile', gableBrickType: 'brickRed'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  // Prominent brick chimney with twin terracotta chimney pots rising from the ridge (exact 014.png & 015.png!)
  const chim = createChimneyStack({ w: 1.2, d: 0.82, h: 2.35, pots: 2, mats });
  chim.position.set(-2.2, h + 2.55, 0);
  g.add(chim);

  // 3 upper white-framed horizontal casement windows tucked right below eaves!
  for (const wx of [-4.2, -0.4, 3.6]) {
    const cw = createWindow({ w: 1.65, h: 1.08, style: 'sash', lights: 3, mats });
    cw.position.set(wx, 3.92, d / 2 + 0.02);
    g.add(cw);
  }

  // Left cottage ground floor: small-pane window + lush climbing rose shrub + low wooden picket fence (014.png!)
  const cottageWin = createWindow({ w: 1.68, h: 1.18, style: 'sash', lights: 3, mats });
  cottageWin.position.set(-4.2, 1.55, d / 2 + 0.02);
  g.add(cottageWin);

  const picket = createPicketFence(5.8, 0.82, mats);
  picket.position.set(-3.8, 0, d / 2 + 0.72);
  g.add(picket);

  g.add(createIvyCluster([
    [-4.9, 1.6, d / 2 + 0.22, 0.9],
    [-4.1, 2.3, d / 2 + 0.22, 1.0],
    [-3.3, 1.9, d / 2 + 0.22, 0.85]
  ], mats, 0.26, 99));

  // Center recessed timber cottage doorway + canopy hood
  const door = createDoor({ w: 1.05, h: 2.12, mats, doorMat: mats.woodDark });
  door.position.set(-0.2, 0, d / 2 + 0.03);
  g.add(door);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.65), mats.woodDark);
  hood.position.set(2.0, 2.45, d / 2 + 0.30);
  g.add(hood);

  // Right shop bow window (visible in 014.png right edge & 015.png!)
  const bowWin = createWindow({ w: 2.85, h: 1.55, style: 'sash', lights: 3, mats });
  bowWin.position.set(2.8, 1.55, d / 2 + 0.14);
  g.add(bowWin);

  const rightDoor = createDoor({ w: 1.05, h: 2.12, mats, doorMat: mats.woodGreen });
  rightDoor.position.set(5.4, 0, d / 2 + 0.03);
  g.add(rightDoor);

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
  // Outer Chiltern countryside meadow base
  const meadowBaseMat = new THREE.MeshStandardMaterial({ color: '#4b5e39', roughness: 0.96 });
  const meadowBase = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), meadowBaseMat);
  meadowBase.rotation.x = -Math.PI / 2;
  meadowBase.position.y = -0.03;
  meadowBase.receiveShadow = true;
  root.add(meadowBase);

  // Warm compacted earth/yard apron under built-up town plots so narrow alleys never show raw grass
  const townYardMat = mats.makeTiledMat(mats.sets.marketGround, 26, 20, 0.94, 0.025);
  const townBase = new THREE.Mesh(new THREE.PlaneGeometry(210, 145), townYardMat);
  townBase.rotation.x = -Math.PI / 2;
  townBase.position.set(16, -0.018, -4);
  townBase.receiveShadow = true;
  root.add(townBase);

  // Historic green garden & paddock plots directly from the 1910s OS map (507, 508, High St burgage plots 439/436/434)
  for (const gp of GARDEN_POLYGONS_PX) {
    const gMat = new THREE.MeshStandardMaterial({ color: gp.color, roughness: 0.95 });
    root.add(buildMapPolygonMesh(gp.pts, gMat, -0.008));
  }

  // Exact OS Map Edwardian Macadam/Gravel Roads: Market Square, Duke Street, High Street & Church End
  const roadMat = mats.makeTiledMat(mats.sets.marketGround, 0.25, 0.25, 0.88, 0.04);
  root.add(buildMapPolygonMesh(ROAD_POLYGONS_PX.mainRoads, roadMat, 0.0));

  // Back Lane (warm ochre gravel lane along the rear of the Brewery & burgage gardens)
  const backLaneMat = roadMat.clone();
  backLaneMat.color = new THREE.Color('#d8c8a2');
  root.add(buildMapPolygonMesh(ROAD_POLYGONS_PX.backLane, backLaneMat, 0.0));

  // Low brick boundary walls dividing the long High Street burgage gardens (439, 436, 434) back to Back Lane
  const burgageWallSpecs = [
    [606, 268, 795, 118],
    [640, 326, 845, 162],
    [676, 384, 895, 208]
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
    const p = new THREE.Mesh(new THREE.BoxGeometry(sw.w, 0.11, sw.d), paveMat);
    p.position.set(sw.x, 0.055, sw.z);
    p.rotation.y = sw.rotY;
    p.receiveShadow = true;
    root.add(p);
  }

  // 2. THE MALTHOUSE (Plot 443 — Church End, SW of Market Square!)
  // Positioned directly in world coordinates inside buildMalthouse() from MALTHOUSE_LAYOUT
  const malthouseObj = buildMalthouse(mats);
  root.add(malthouseObj.group);

  // 3. GRAND 3-STORY BANK BUILDING (NW corner of Market Square & Duke Street — Plot 503/504!)
  const bank = buildBankBuilding(mats);
  bank.position.set(SQUARE_BUILDINGS.bank.x, 0, SQUARE_BUILDINGS.bank.z);
  bank.rotation.y = SQUARE_BUILDINGS.bank.rotY;
  root.add(bank);

  // 4. TWIN-GABLED HALF-TIMBERED HOUSES (NW frontage of Market Square — Plots 505/507!)
  const tudorHouses = buildTwinGableTudorHouses(mats);
  tudorHouses.position.set(SQUARE_BUILDINGS.tudor.x, 0, SQUARE_BUILDINGS.tudor.z);
  tudorHouses.rotation.y = SQUARE_BUILDINGS.tudor.rotY;
  root.add(tudorHouses);

  // 5. WISTERIA-CLAD 2-STORY GEORGIAN HOUSE + CLIPPED PRIVET HEDGE (SW end of NW Market Square frontage!)
  const wisteriaRacemes = [];
  const ivyHouse = buildIvyGeorgianHouse(mats, wisteriaRacemes);
  ivyHouse.position.set(SQUARE_BUILDINGS.ivy.x, 0, SQUARE_BUILDINGS.ivy.z);
  ivyHouse.rotation.y = SQUARE_BUILDINGS.ivy.rotY;
  root.add(ivyHouse);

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
      w: ss.w, d: ss.d, h: ss.h, pitchH: 2.6,
      brickType: 'brickRed', roofSet: 'clayTile',
      hasAwning: ss.hasAwning, isRender: ss.isRender, mats
    });
    th.position.set(ss.x, 0, ss.z);
    th.rotation.y = ss.rotY;
    root.add(th);
  }

  // 9. VICTORIAN CAST-IRON GAS STREET LAMPS & MARKET SQUARE FURNITURE (placed cleanly along OS map curbs!)
  const lampPxCoords = [
    [405, 232], // NW Market Square sidewalk near Tudor houses & Market Hall
    [478, 186], // corner of Duke Street & Bank
    [540, 260], // East side in front of Cottage Row (440)
    [346, 296], // West corner of Market Square near Ivy House / Church End
    [255, 362], // Church End approach to Malthouse
    [474, 344], // South Market Square corner turning into High Street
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
  const benchPos = mapToWorld(425, 206);
  bench.position.set(benchPos.x, 0.11, benchPos.z);
  bench.rotation.y = 0.72;
  setShadow(bench, true, true);
  root.add(bench);

  // 10. LUSH CHILTERN HILLS TREES FRAMING THE SKYLINE (placed neatly inside gardens & countryside, never in roads!)
  const treePxCoords = [
    // End of Duke Street / North skyline
    [468, -45, 14.5], [445, -55, 13.5], [508, -48, 13.0],
    // Plot 507 & 508 gardens NW of Market Square & behind Malthouse
    [255, 85, 13.5], [295, 140, 12.5], [160, 120, 14.5], [115, 70, 14.0],
    // West & South of Malthouse / Church End
    [55, 255, 14.5], [52, 320, 13.0], [190, 460, 13.5], [360, 445, 14.0],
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
