import * as THREE from 'three';
import { buildCrossKeys, buildWestBakery } from './crossKeys.js';
import { buildGeorgeDragon } from './georgeDragon.js';
import { buildBuckinghamArms } from './buckinghamArms.js';
import { buildDukeStreetHouse } from './dukeStreetHouses.js';
import { createJackmanSurround } from './jackmanShopfront.js';
import { createButcherDisplay, createButcherSign } from './butcherDisplay.js';
import { buildKilnYard, createSackMaker, roadster } from './kilnYard.js';
import {
  createBrickBox,
  createWindow,
  createDoor, createStoneStep, createStoneSill,
  createGableRoof,
  createHipRoof,
  createPolygonPrism,
  ensureCW_XZ,
  createQuadGableRoof,
  createChimneyStack,
  openBrickFlue,
  createDownpipe, addIronGutter, fitYardSteps, recessDoor,
  createIvyCluster,
  createPicketFence,
  createHangingSign,
  createGasLamp,
  setShadow,
  markDetailNoShadow,
  createTerrainPlaneGeometry,
  subdivideAndDrapeShapeGeo,
  createFoundationSkirt,
  createBootScraper,
  attachWindowRecess,
  getPortalBackingMat,
  RECESSED_WINDOW_ORDER
} from './archHelpers.js';
import {
  mapToWorld,
  osmToWorld,
  MARKET_HALL_LAYOUT,
  MALTHOUSE_LAYOUT,
  CHURCH_END_WELL,
  maltLocalToWorld,
  SQUARE_BUILDINGS,
  OSM_MARKET_REAR_POLYS,
  HIGH_STREET_GARDEN_WALLS,
  clearRearBuildings,
  CHURCH_END_ALLEY,
  EASTS_YARD,
  ROAD_POLYGONS_PX,
  DUKE_STREET_JUNCTION,
  DUKE_STREET_FENCES,
  CHURCH_STREET_EDGE,
  CHURCH_STREET_SOUTH,
  SIDEWALKS,
  PAVEMENT_RIBBONS,
  highStreetRun, highStreetLength,
  GARDEN_POLYGONS_PX
} from './mapLayout.js';
import { getTerrainHeight, getFootprintGroundInfo } from './terrainData.js';

// Shared 4-frond crossed botanical foliage geometry with spherical bent normals for soft volumetric lighting
let sharedLeafClusterGeo = null;
export function getSharedLeafClusterGeo() {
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
    markDetailNoShadow(m);
    canopy.add(m);
  }

  g.userData.canopy = canopy;
  g.userData.swaySeed = seed * 0.37;
  return g;
}

// Sack lift reconstructed from the gable housing and loading opening.
// All heights and travel are relative to the Church End face of the hall.
function buildSackHoist(front, mats, box, { sillY, floorY, depth, door }) {
  const { woodOak: oak, woodDark: dark, ironDark: iron } = mats;
  const rope = new THREE.MeshStandardMaterial({ color: 0xb49a6d, roughness: 0.96 });
  const reach = depth - 0.34;
  const inside = -1.18;
  const deck = 0.16;
  const sack = createSackMaker(mats);
  function moving(obj, name) {
    obj.name = name;
    obj.userData.animated = true; // retain the pivot during static batching
    return obj;
  }
  function tube(group, material, points, radius) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 7), material));
  }

  // Low timber staging on the sloping apron. Leave a clear lane beneath
  // the hook and stack filled sacks on their sides in alternating courses.
  for (const z of [0.48, 1.14, 1.82]) box(front, dark, 3.84, .20, .12, -.26, 0, z);
  box(front, oak, 3.84, .06, 1.68, -.26, deck - .03, 1.14).userData.isSquareCollider = true;
  function stack(x, z, rows, layers) {
    for (let j = 0; j < layers; j++) {
      for (let i = 0; i < rows - j; i++) {
        const bag = sack(front, x + .53 * (i + j / 2), deck + .19 + j * .35, z, i + j * 3, 'stacked');
        bag.rotation.set(Math.PI / 2, 0, .06 * Math.sin(i + j));
        bag.scale.set(1, .92, .86);
      }
    }
  }
  stack(-1.89, 1.25, 3, 3);
  stack(.67, .38, 2, 2);
  stack(.73, 1.19, 2, 2);
  for (const x of [-1.88, -1.30, -.72]) sack(front, x, deck, .46, Math.abs(Math.round(x * 10)));

  // A travelling block runs along the beam into the loft. The two rope
  // falls change length together and wrap around the moving lower pulley.
  const railY = floorY - .17;
  box(front, oak, .18, .18, depth + 1.65, 0, railY, (depth - 1.65) / 2);
  box(front, iron, .22, .035, depth + 1.65, 0, railY - .10, (depth - 1.65) / 2);
  const trolley = moving(new THREE.Group(), 'Malthouse hoist carriage');
  front.add(trolley);
  const topY = floorY - .50;
  const radius = .105;
  box(trolley, iron, .56, .10, .19, .10, railY - .17, 0);
  function pulley(parent, x, y) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, .085, 24), iron);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, y, 0);
    parent.add(wheel);
    for (const side of [-1, 1]) {
      box(parent, iron, .074, .29, .026, x, y, side * .063);
      box(parent, mats.stone, .045, .045, .025, x, y, side * .086);
    }
  }
  pulley(trolley, 2 * radius, topY);
  const upperWrap = new THREE.Mesh(new THREE.TorusGeometry(radius, .016, 7, 16, Math.PI), rope);
  upperWrap.position.set(2 * radius, topY, 0);
  trolley.add(upperWrap);
  tube(trolley, rope, [[.315,topY,0],[.315,topY-.12,-.12],[.315,topY-.12,-.45]], .016);
  const block = moving(new THREE.Group(), 'Barley sack hook');
  trolley.add(block);
  pulley(block, 0, 0);
  const wrap = new THREE.Mesh(new THREE.TorusGeometry(radius, .016, 7, 16, Math.PI), rope);
  wrap.rotation.z = Math.PI;
  block.add(wrap);
  tube(block, iron, [[0,-.13,0],[0,-.21,0],[-.067,-.29,0],[-.033,-.36,0],[.056,-.35,0],[.09,-.27,0]], .019);
  const falls = [-1, 1].map(side => {
    const fall = moving(new THREE.Mesh(new THREE.CylinderGeometry(.016,.016,1,8), rope), 'Hoist rope');
    fall.position.x = side * radius;
    trolley.add(fall);
    return fall;
  });

  const load = moving(sack(front, 0, deck, reach, 0, 'lifting'), 'Barley sack in transit');
  load.scale.y = 1;
  tube(load, rope, [[-.03,.81,0],[-.06,.93,0],[0,1.01,0],[.085,.93,0],[.09,.81,0]], .015);

  // One continuous cycle. First lift clear of the sill, then traverse,
  // set down, release and bring the empty hook back for the next sack.
  const travelY = sillY + .20;
  const hookOffset = 1.34;
  const duration = 14;
  function update(elapsed) {
    // Park outside with the next sack on the deck every two lifts.
    // Use the same cycle clock for the door and lift so the pause
    // doesn't advance the next lift by six seconds.
    const cycleTime = elapsed % (2 * duration + 6);
    const rest = cycleTime - 2 * duration;
    const closed = THREE.MathUtils.smoothstep(rest, 0, 1.4) - THREE.MathUtils.smoothstep(rest, 4.6, 6);
    door.rotation.y = (1 - closed) * Math.PI / 2;
    const t = rest >= 0 ? 0 : cycleTime % duration;
    const ease = (a, b) => THREE.MathUtils.smoothstep(t, a, b);
    const up = ease(.65, 4.95);
    const inward = ease(5.15, 7.55);
    const setDown = ease(7.65, 8.35);
    const release = ease(8.45, 9.05);
    const outward = ease(9.35, 11.35);
    const lower = ease(11.45, 13.8);
    const height = deck + (travelY - deck) * up - (travelY - sillY) * setDown;
    load.setTension(Math.min(1, (height - deck) / .12, (travelY - sillY) * (1 - setDown) / .12));
    trolley.position.z = THREE.MathUtils.lerp(reach, inside, inward - outward);
    block.position.y = height + hookOffset + .20 * release - (travelY - deck) * lower;
    for (const fall of falls) {
      const anchor = fall.position.x < 0 ? railY - .20 : topY;
      fall.position.y = (anchor + block.position.y) / 2;
      fall.scale.y = anchor - block.position.y;
    }
    if (t < 10.6) {
      // The sack swings slightly as the carriage starts and stops.
      const swing = .055 * Math.sin(inward * Math.PI * 2);
      load.rotation.x = swing;
      load.position.set(1.9 * ease(9.05, 10.55), height,
        THREE.MathUtils.lerp(reach, inside, inward) - Math.sin(swing));
    } else {
      // Reset out of sight behind the stacked barley, then bring the
      // next sack across the staging before the hook reaches its loop.
      load.rotation.x = 0;
      load.position.set(-1.85 * (1 - ease(10.6, 13.1)), deck, reach);
    }
  }
  update(0);
  return update;
}

// Church End maltings and circular kiln (plot 443).
function buildMalthouse(mats) {
  const g = new THREE.Group();
  g.name = 'Malthouse443';

  // Plan dimensions from the 1897 OS, historic elevations retained.
  const { hallW, hallL, link, wing } = MALTHOUSE_LAYOUT;
  const hallH = 5.30;
  const pitchH = 4.50;

  const hallGroup = new THREE.Group();
  const threshold = maltLocalToWorld(0, hallL / 2);
  const hallGroundY = getTerrainHeight(threshold.x, threshold.z) + 0.04;
  hallGroup.position.set(MALTHOUSE_LAYOUT.x, hallGroundY, MALTHOUSE_LAYOUT.z);
  hallGroup.rotation.y = MALTHOUSE_LAYOUT.rotY;

  const makeMaltingsBrickMat = (rx, ry) => mats.makeScaledBrick(mats.sets.brickWarm, rx, ry, 0.90);
  const maltBodyMats = [
    makeMaltingsBrickMat(hallL / 2.2, hallH / 2.2), // +X flank
    makeMaltingsBrickMat(hallL / 2.2, hallH / 2.2), // -X flank
    makeMaltingsBrickMat(hallW / 2.2, hallL / 2.2), // top
    makeMaltingsBrickMat(hallW / 2.2, hallL / 2.2), // bottom
    makeMaltingsBrickMat(hallW / 2.2, hallH / 2.2), // +Z entrance face
    makeMaltingsBrickMat(hallW / 2.2, hallH / 2.2)  // -Z kiln-end gable
  ];
  const maltSkirtMat = makeMaltingsBrickMat(hallL / 2.2, 1.35 / 2.2);
  const maltSkirt = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.04, 1.40, hallL + 0.04), maltSkirtMat);
  maltSkirt.position.y = -0.68;
  hallGroup.add(maltSkirt);

  const body = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, hallL), maltBodyMats);
  body.position.set(0, hallH / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData.isSquareCollider = true;
  hallGroup.add(body);

  // Continuous weathered slate on both pitches in 1905.
  const overhangX = 0.28;
  const overhangZ = 0.26;
  const roof = createGableRoof({
    width: hallW,
    length: hallL,
    pitchHeight: pitchH,
    overhangX,
    overhangZ,
    mats,
    roofSet: 'slateTile',
    gableBrickType: 'brickWarm'
  });
  roof.traverse((ch) => {
    if (ch.isMesh && ch.geometry.type === 'CylinderGeometry') {
      const length = ch.geometry.parameters.height;
      const trim = (length - hallL) / 2 + 0.12;
      ch.scale.y = 1 - trim / length;
      ch.position.z -= trim / 2;
    } else if (ch.isMesh && ch.geometry.type === 'BoxGeometry') {
      // At Church End the slates finish behind the pale coping.
      const trim = overhangZ + 0.025;
      ch.scale.z = 1 - trim / (hallL + 2 * overhangZ);
      ch.position.z -= trim / 2;
      // Match the slate courses on the link. The box's U axis runs up
      // the pitch, but the roof material's U repeat is along the ridge.
      ch.geometry = ch.geometry.clone();
      const uv = ch.geometry.attributes.uv;
      const left = ch.position.x < 0;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        uv.setXY(i, left ? 1 - v : v, left ? u : 1 - u);
      }
    }
  });
  roof.position.set(0, hallH, 0);
  hallGroup.add(roof);

  // Stone copings with corbelled brickwork at the Church End corners.
  const vergeLen = Math.hypot(hallW / 2 + 0.18, pitchH + 0.10);
  const vergeAngle = Math.atan2(pitchH + 0.10, hallW / 2 + 0.18);
  for (const zSign of [1, -1]) {
    const vz = zSign > 0 ? hallL / 2 - 0.09 : -hallL / 2 - 0.04;
    for (const xSign of [-1, 1]) {
      const verge = new THREE.Mesh(new THREE.BoxGeometry(vergeLen + 0.10, zSign > 0 ? 0.13 : 0.22, 0.34), mats.stone);
      verge.position.set(xSign * ((hallW / 2 + 0.18) / 2), hallH + (pitchH + 0.10) / 2 + 0.14, vz);
      verge.rotation.z = -xSign * vergeAngle;
      hallGroup.add(verge);

      if (zSign < 0) {
        const kneeler = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.38), mats.stone);
        kneeler.position.set(xSign * (hallW / 2 + 0.14), hallH + 0.06, vz);
        hallGroup.add(kneeler);
        continue;
      }

      // Four projecting courses under a short, level brick shoulder.
      // The photo gives the profile but the individual offsets are estimated.
      const edge = hallW / 2;
      const profile = new THREE.Shape();
      profile.moveTo(0, -0.57);
      for (let i = 1; i <= 4; i++) {
        profile.lineTo(0.095 * i, -0.57 + (i - 1) * 0.08);
        profile.lineTo(0.095 * i, -0.57 + i * 0.08);
      }
      profile.lineTo(0.38, 0.14);
      profile.lineTo(0.18, 0.14);
      profile.lineTo(0, 0.26);
      profile.closePath();
      const depth = 0.36;
      const masonry = new THREE.ExtrudeGeometry(profile, { depth, bevelEnabled: false });
      if (xSign < 0) masonry.rotateY(Math.PI);
      masonry.translate(xSign * edge, hallH, hallL / 2 - (xSign > 0 ? depth : 0));
      // Continue the facade's brick bond across the front, wrapping the
      // horizontal joints around the exposed returns of the stepped edges.
      const { position, normal, uv } = masonry.attributes;
      for (let i = 0; i < position.count; i++) {
        const setback = hallL / 2 - position.getZ(i);
        const u = Math.abs(normal.getZ(i)) > 0.5 ? position.getX(i)
          : position.getX(i) + xSign * setback;
        uv.setXY(i, u / hallW + 0.5, position.getY(i) / hallH);
      }
      hallGroup.add(new THREE.Mesh(masonry, maltBodyMats[4]));
    }
  }

  // Black cast-iron eaves gutters & corner downpipes along both long flanks
  for (const xSign of [-1, 1]) {
    // The link now meets the west eaves. Stop the rainwater goods at its wall.
    const start = xSign < 0 ? link[2][1] : -hallL / 2 - overhangZ;
    const end = hallL / 2 - 0.20;
    const dripX = xSign*(hallW/2+overhangX+.055);
    addIronGutter(hallGroup,mats,[dripX,hallH-.02,start],[dripX,hallH-.02,end]);
    for (const dpZ of [hallL / 2 - 0.35, start + 0.60]) {
      const dp = createDownpipe(hallH-.02, mats, overhangX-.015);
      dp.position.set(xSign * (hallW / 2 + 0.07), 0, dpZ);
      dp.rotation.y = xSign * (Math.PI / 2);
      hallGroup.add(dp);
    }
  }

  // Glazing and bars for the wall and hoist windows.
  const maltGlassMat = new THREE.MeshStandardMaterial({
    color: '#25333d',
    roughness: 0.14,
    metalness: 0.44
  });
  const maltGlazingBarMat = new THREE.MeshStandardMaterial({
    color: '#c9c1b0',
    roughness: 0.70,
    metalness: 0.12
  });

  // Helper: authentic recessed dark-timber multi-pane maltings window (7.5 cm inset) with projecting proud stone sill
  const createMaltingsWindow = ({ w = 1.46, h = 1.12, cols = 3, rows = 2 } = {}) => {
    const wg = new THREE.Group();
    const frameD = 0.022;
    const frameT = 0.072;
    const frameZ = -0.047;
    const addRec = (mesh) => {
      mesh.renderOrder = RECESSED_WINDOW_ORDER;
      wg.add(mesh);
      return mesh;
    };
    const seatFrame = attachWindowRecess(wg, {
      w,
      h,
      backingMat: mats.windowInteriorBacking || maltGlassMat,
      apertureZ: 0.002,
      markBacking: false
    });
    const backGlass = addRec(new THREE.Mesh(new THREE.BoxGeometry(w - frameT * 1.4, h - frameT * 1.4, 0.010), maltGlassMat));
    backGlass.position.z = -0.060;

    const topF = addRec(new THREE.Mesh(new THREE.BoxGeometry(w, frameT, frameD), mats.woodDark));
    topF.position.set(0, h / 2 - frameT / 2, frameZ);
    const botF = addRec(new THREE.Mesh(new THREE.BoxGeometry(w, frameT, frameD), mats.woodDark));
    botF.position.set(0, -h / 2 + frameT / 2, frameZ);
    for (const sx of [-1, 1]) {
      const sideF = addRec(new THREE.Mesh(new THREE.BoxGeometry(frameT, h, frameD), mats.woodDark));
      sideF.position.set(sx * (w / 2 - frameT / 2), 0, frameZ);
    }
    // Fine glazing muntins inset inside the wooden frame
    const innerW = w - frameT * 2;
    const innerH = h - frameT * 2;
    for (let c = 1; c < cols; c++) {
      const vx = -innerW / 2 + (c / cols) * innerW;
      const vBar = addRec(new THREE.Mesh(new THREE.BoxGeometry(0.024, innerH, 0.014), maltGlazingBarMat));
      vBar.position.set(vx, 0, frameZ - 0.002);
    }
    for (let r = 1; r < rows; r++) {
      const hy = -innerH / 2 + (r / rows) * innerH;
      const hBar = addRec(new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.024, 0.014), maltGlazingBarMat));
      hBar.position.set(0, hy, frameZ - 0.002);
    }
    seatFrame(-.036);
    // Deep weathered limestone window cill extending beneath the recessed iron frame
    const sill = createStoneSill(w + 0.18, 0.10, 0.26, mats, { alignOut: 0.10 });
    sill.position.set(0, -h / 2 - 0.048, -0.030);
    wg.add(sill);
    return wg;
  };

  let updateHoist;
  // Church End before the ground-level loading doors. The central bay
  // has a window, an elevated loading door and a timber hoist housing.
  {
    const front = new THREE.Group();
    front.name = 'Malthouse loading gable';
    front.position.z = hallL / 2;
    hallGroup.add(front);
    const sillY = 2.58, floorY = 5.06, doorW = 1.32;
    const shadow = new THREE.MeshStandardMaterial({ color: '#151311', roughness: 0.96 });
    const boards = new THREE.MeshStandardMaterial({
      color: '#b6a58b', roughness: 0.89, bumpMap: mats.woodOak.bumpMap, bumpScale: 0.008
    });

    // Keep the original bounding box for walking collisions, replacing
    // just its front with continuous brick courses from footing to peak.
    body.geometry.groups = body.geometry.groups.filter(part => part.materialIndex !== 4);
    const wall = new THREE.Shape();
    wall.moveTo(-hallW / 2, 0);
    wall.lineTo(hallW / 2, 0);
    wall.lineTo(hallW / 2, hallH + 0.26);
    wall.lineTo(0, hallH + pitchH + 0.24);
    wall.lineTo(-hallW / 2, hallH + 0.26);
    wall.closePath();
    const opening = new THREE.Path();
    opening.moveTo(-doorW / 2, sillY);
    opening.lineTo(-doorW / 2, floorY);
    opening.lineTo(doorW / 2, floorY);
    opening.lineTo(doorW / 2, sillY);
    opening.closePath();
    wall.holes.push(opening);
    const face = new THREE.ShapeGeometry(wall);
    const { position, uv } = face.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, position.getX(i) / hallW + 0.5, position.getY(i) / hallH);
    }
    front.add(new THREE.Mesh(face, maltBodyMats[4]));

    function box(group, material, w, h, d, x, y, z) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      group.add(mesh);
      return mesh;
    }

    // Small, pale-framed maltings lights (7.5 cm inset when closed; top-hung sashes propped out when open).
    function light(group, x, y, z, open, crossbar = false) {
      const w = 1.06, h = 0.82;
      const seatFrame = attachWindowRecess(group, {
        w,
        h,
        x,
        y,
        backingMat: shadow,
        apertureZ: z + 0.002,
        markBacking: false
      });
      const sash = new THREE.Group();
      sash.position.set(x, y + h / 2, z + (open ? 0.018 : -0.032));
      if (open) sash.rotation.x = -0.48;
      group.add(sash);
      const addPart = (mesh) => {
        if (!open) mesh.renderOrder = RECESSED_WINDOW_ORDER;
        return mesh;
      };
      addPart(box(sash, maltGlassMat, w - 0.08, h - 0.08, 0.010, 0, -h / 2, -0.008));
      for (const sign of [-1, 1]) {
        addPart(box(sash, mats.whitePaint, 0.055, h, 0.024, sign * (w - 0.055) / 2, -h / 2, 0));
        addPart(box(sash, mats.whitePaint, w, 0.055, 0.024, 0, -h / 2 + sign * (h - 0.055) / 2, 0));
      }
      for (const offset of [-0.25, 0, 0.25]) {
        addPart(box(sash, maltGlazingBarMat, 0.021, h - 0.09, 0.014, offset, -h / 2, -0.002));
      }
      if (crossbar) addPart(box(sash, maltGlazingBarMat, w - 0.09, 0.026, 0.016, 0, -h / 2, -0.002));
      seatFrame(z-.020, open);
      if (group === front) {
        box(group, mats.stone, w + 0.22, 0.09, 0.24, x, y - 0.46, z + 0.065);
        const arch = new THREE.Shape();
        arch.moveTo(-0.59, 0);
        arch.quadraticCurveTo(0, 0.13, 0.59, 0);
        arch.lineTo(0.59, 0.085);
        arch.quadraticCurveTo(0, 0.215, -0.59, 0.085);
        arch.closePath();
        const head = new THREE.Mesh(new THREE.ExtrudeGeometry(arch, { depth: 0.032, bevelEnabled: false }), mats.stone);
        head.position.set(x, y + h / 2, z - 0.016);
        group.add(head);
      }
    }

    light(front, 0, 1.82, 0, false);
    for (const side of [-1, 1]) {
      light(front, side * 3.85, 1.82, 0, false, side < 0);
      light(front, side * 3.85, 4.38, 0, true);
      light(front, side * 1.97, 6.36, 0, false);
    }

    const doorH = floorY - sillY;
    const mid = (floorY + sillY) / 2;
    // Stop the loft lining inside the masonry. Flush ends would fight
    // the gable face in the depth buffer and outline the room in brick.
    const loftDepth = 3.1 - .18;
    const loftZ = -3.1 + loftDepth / 2;
    box(front, shadow, 5, doorH, 0.08, 0, mid, -3.1);
    box(front, mats.woodDark, 5, 0.14, loftDepth, 0, sillY - 0.07, loftZ);
    box(front, mats.woodDark, 5, 0.12, loftDepth, 0, floorY + 0.06, loftZ);
    box(front, mats.stone, doorW + 0.18, 0.105, 0.42, 0, sillY - 0.05, -0.07);
    for (const side of [-1, 1]) {
      box(front, mats.woodDark, 0.09, doorH, 0.29, side * (doorW / 2 - 0.04), mid, -0.10);
      box(front, shadow, 0.08, doorH, loftDepth, side * 2.46, mid, loftZ);
    }
    // Inward swing below the fixed hoist rail.
    const door = new THREE.Group();
    door.name = 'Malthouse loading door';
    door.userData.animated = true;
    door.position.set(-doorW / 2 + .09, sillY + .025, -.08);
    front.add(door);
    const leafW = doorW - .19, leafH = doorH - .33;
    box(door, mats.woodDark, leafW, leafH, .04, leafW / 2, leafH / 2, 0);
    for (let i = 0; i < 9; i++) {
      box(door, boards, leafW / 9 - .005, leafH, .025, (i + .5) * leafW / 9, leafH / 2, .03);
    }
    for (const y of [.28, leafH - .28]) {
      box(door, mats.ironDark, .55, .05, .025, .275, y, .05);
      for (const x of [.07, .47]) box(door, mats.stone, .023, .023, .012, x, y, .065);
    }
    box(door, mats.ironDark, .04, .17, .06, leafW - .11, 1, .06);

    // Deduct the slate overhang from the plan projection.
    const width = MALTHOUSE_LAYOUT.hoist.width - 0.30;
    const depth = MALTHOUSE_LAYOUT.hoist.depth - 0.14;
    const height = 2.52, rise = 0.65;
    const hoist = new THREE.Group();
    hoist.position.y = floorY;
    front.add(hoist);
    box(hoist, mats.woodDark, width, height, depth, 0, height / 2, depth / 2);
    box(hoist, mats.woodDark, width + 0.10, 0.13, depth + 0.07, 0, 0, depth / 2);
    for (const side of [-1, 1]) {
      const x = side * 0.81;
      box(hoist, mats.woodOak, 0.14, 0.16, depth, x, -0.10, depth / 2);
      box(hoist, mats.woodOak, 0.12, 0.12, 1.22, x, -0.51, 0.52).rotation.x = -0.61;
    }
    updateHoist = buildSackHoist(front, mats, box, { sillY, floorY, depth, door });
    const course = height / 20;
    for (let i = 0; i < 20; i++) {
      const y = (i + 0.5) * course;
      for (const side of [-1, 1]) {
        box(hoist, boards, 0.044, course, depth, side * (width / 2 + 0.015), y, depth / 2)
          .rotation.z = side * 0.13;
      }
      if (i >= 8 && i < 15) {
        const strip = (width - 1.06) / 2;
        for (const side of [-1, 1]) {
          box(hoist, boards, strip + 0.04, course, 0.044, side * ((width - strip) / 2 + 0.02), y, depth + 0.02)
            .rotation.x = -0.13;
        }
      } else {
        box(hoist, boards, width + 0.08, course, 0.044, 0, y, depth + 0.02).rotation.x = -0.13;
      }
    }
    light(hoist, 0, 11.5 * course, depth, true);
    const hood = createGableRoof({
      width, length: depth, pitchHeight: rise, overhangX: 0.15, overhangZ: 0.14, roofSet: 'slateTile', mats
    });
    hood.position.set(0, height, depth / 2);
    for (const part of hood.children) {
      if (part.geometry.type === 'ExtrudeGeometry') part.material = boards;
    }
    hoist.add(hood);
    // Cut the end of each board to the rake of the small gable.
    for (let i = 0; i < 5; i++) {
      const board = box(hoist, boards, width, course, 0.044, 0, height + (i + 0.5) * course, depth + 0.02);
      const points = board.geometry.attributes.position;
      for (let v = 0; v < points.count; v++) {
        const y = (i + 0.5) * course + points.getY(v);
        points.setX(v, points.getX(v) * (1 - y / rise));
      }
      board.geometry.computeVertexNormals();
      board.rotation.x = -0.13;
    }
  }

  // East flank windows and barley-loading door.
  for (let lz = -11.4; lz <= 11.5; lz += 3.8) {
    for (const wy of [1.55, 3.92]) {
      // Skip ground-floor window on +X flank where the barley-loading double door sits
      if (!(wy < 2.5 && Math.abs(lz - 3.8) < 1.2)) {
        const winR = createMaltingsWindow({ w: 1.24, h: 1.02, cols: 3, rows: 2 });
        winR.rotation.y = Math.PI / 2;
        winR.position.set(hallW / 2 + 0.015, wy, lz);
        hallGroup.add(winR);
      }

    }
  }

  // Yard-side clerestory and the smaller windows beneath it.
  for (const z of [-4.4, -1.50, 1.40, 4.30, 7.20, 10.10, 13]) {
    for (const upper of [true, false]) {
      if (!upper && z < 0) continue;
      const win = createMaltingsWindow({ w: upper ? 1.10 : 0.92, h: upper ? 0.70 : 0.78, cols: 2, rows: 1 });
      win.rotation.y = -Math.PI / 2;
      win.position.set(-hallW / 2 - 0.015, upper ? 4.56 : 2.6, z);
      hallGroup.add(win);
    }
  }

  // Heavy dark timber barley-loading double door on SE (+X) yard flank
  const mDoor = createDoor({ w: 2.2, h: 2.65, mats, isDouble: true, doorMat: mats.woodDark });
  mDoor.rotation.y = Math.PI / 2;
  mDoor.position.set(hallW / 2 + 0.03, 0, 4.2);
  hallGroup.add(mDoor);

  // Two strips of setts at the loading doors. Cut back the southeast
  // corner to keep the apron clear of the cambered Church Street surface.
  const side = hallW / 2, front = hallL / 2;
  const apron = [
    [side - 0.1, -front], [side + 2.6, -front], ...MALTHOUSE_LAYOUT.apronEdge,
    [-side, front - 0.1],
    [side - 0.1, front - 0.1]
  ];
  const yardShape = new THREE.Shape(apron.map(([x, z]) => new THREE.Vector2(x, -z)));
  const mYardMat = mats.makeTiledMat(mats.sets.cobble, 1, 1, 0.82, 0.05).clone();
  mYardMat.polygonOffset = true;
  mYardMat.polygonOffsetFactor = -5;
  mYardMat.polygonOffsetUnits = -5;
  const mYardGeo = subdivideAndDrapeShapeGeo(yardShape, (lx, lz) => {
    const { x, z } = maltLocalToWorld(lx, lz);
    return getTerrainHeight(x, z) - hallGroundY + 0.035;
  }, 1.25, 0.25);
  const mYard = new THREE.Mesh(mYardGeo, mYardMat);
  mYard.receiveShadow = true;
  hallGroup.add(mYard);

  // Hardstanding clipped to the timber fence and hall wall. Use the same
  // local terrain as the yard equipment, above the broader meadow layer.
  const boundary = [...MALTHOUSE_LAYOUT.yardFence, [wing[0][0], -front], [-side, -front], [-side, front]];
  const hardstanding = new THREE.Shape(boundary.map(([x, z]) => new THREE.Vector2(x, -z)));
  const surface = subdivideAndDrapeShapeGeo(hardstanding, (x, z) => {
    const p = maltLocalToWorld(x, z);
    return getTerrainHeight(p.x, p.z) - hallGroundY + 0.045;
  }, 1.25, 0.32);
  const aggregate = mats.makeTiledMat(mats.sets.marketGround, 1, 1, .95, .03).clone();
  aggregate.color.set('#d2c4af');
  aggregate.defines.USE_UV = 1;
  aggregate.defines.SITE_MALT_YARD = 0.32;
  const workyard = new THREE.Mesh(surface, aggregate);
  workyard.receiveShadow = true;
  hallGroup.add(workyard);

  // Both attached ranges have skew ends. Keep the roof and masonry on the
  // same four corners, extending the wall bases through the sloping ground.
  function addRange(pts, eaves, pitch, roofSet, brickType) {
    const [a, b, c, d] = pts;
    const walls = createPolygonPrism(pts, eaves + 1, mats, brickType, 0);
    walls.position.y = -1;
    const roof = createQuadGableRoof({
      pA0: a, pA1: d, pB0: b, pB1: c, yBase: eaves, pitchH: pitch,
      overhangEave: 0.16, roofSet, gableBrickType: brickType, mats
    });
    hallGroup.add(walls, roof);
  }

  // The higher entrance stands behind the single-storey yard room.
  // Carry its roof into the hall slope and the kiln, leaving both ends buried.
  const passage = [[-10.9, -13.33], [-2, -13.33], [-2, -9.56], [-10.9, -9.56]];
  addRange(passage, 7.48, 0.94, 'slateTile', 'brickWarm');
  addRange(link, 2.93, 1.28, 'slateTile', 'brickWarm');
  hallGroup.add(buildKilnYard(mats, hallGroundY, createMaltingsWindow, maltGlassMat));
  // Shrubby boundary visible over and beside the left gate.
  for (const [x, z, height, seed] of [
    [-16.25, 11.65, 6.5, 925], [-17.8, 11.56, 4.15, 928], [-20.2, 11.1, 3.2, 931],
    [-15.35, 11.6, 2.6, 933], [-18.5, 11.5, 3.4, 935], [-14.3, 11.65, 2.3, 937]
  ]) {
    const pt = maltLocalToWorld(x, z);
    const shrub = createChilternTree(mats, height, seed);
    shrub.position.set(x, getTerrainHeight(pt.x, pt.z) - hallGroundY - 0.28, z);
    shrub.scale.set(1.05, 0.98, 1.14);
    hallGroup.add(shrub);
  }

  // The mapped east range ends at the existing Old Vicarage rear wall.
  // Only the short section beyond the hall's corner faces the yard.
  addRange(wing, 4.90, 1.60, 'clayTile', 'brickRed');
  const shutter = createWindow({ w: 1.05, h: 1.15, style: 'louvre', mats });
  shutter.position.set((hallW / 2 + wing[2][0]) / 2, 3.05, wing[2][1] + 0.02);
  hallGroup.add(shutter);
  g.add(hallGroup);

  // Circular malt kiln, set independently on the terrain at its mapped centre.
  const kilnX = MALTHOUSE_LAYOUT.kilnWorld.x;
  const kilnZ = MALTHOUSE_LAYOUT.kilnWorld.z;
  const kilnY = getTerrainHeight(kilnX, kilnZ);
  const { kilnR, kiln } = MALTHOUSE_LAYOUT;
  const kilnH = 5.12;

  const kilnGroup = new THREE.Group();
  kilnGroup.position.set(kilnX, kilnY, kilnZ);
  kilnGroup.rotation.y = MALTHOUSE_LAYOUT.rotY;
  g.add(kilnGroup);

  // Carry the brick bond around the full circumference at building scale.
  const kilnRepeat = Math.round(2 * Math.PI * kilnR / 2.2);
  const kilnBrickMat = mats.makeScaledBrick(mats.sets.brickWarm, kilnRepeat, kilnH / 2.2, 0.9);
  const kilnTower = new THREE.Mesh(
    new THREE.CylinderGeometry(kilnR * 0.96, kilnR, kilnH, kiln.length),
    kilnBrickMat
  );
  kilnTower.position.set(0, kilnH / 2, 0);
  kilnTower.castShadow = true;
  kilnTower.receiveShadow = true;
  kilnGroup.add(kilnTower);
  // Circular masonry footing rooted cleanly into the sloping ground
  const kilnFooting = new THREE.Mesh(
    new THREE.CylinderGeometry(kilnR, kilnR + 0.08, 1.35, kiln.length),
    mats.makeScaledBrick(mats.sets.brickWarm, kilnRepeat, 1.35 / 2.2, 0.9)
  );
  kilnFooting.position.set(0, -0.65, 0);
  kilnGroup.add(kilnFooting);

  // Iron ring and regularly spaced wall ties above the low roof.
  const ringY = kilnH - 0.13;
  const ringR = kilnR * 0.96 + 0.045;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.055, 8, kiln.length), mats.ironDark);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = ringY;
  kilnGroup.add(ring);
  const tieGeo = new THREE.CylinderGeometry(0.092, 0.092, 0.105, 12);
  for (let i = 0; i < 36; i++) {
    const angle = (i + 0.5) * Math.PI / 18;
    const tie = new THREE.Mesh(tieGeo, mats.ironDark);
    tie.rotation.set(Math.PI / 2, angle, 0, 'YXZ');
    tie.position.set(ringR * Math.sin(angle), ringY - 0.35, ringR * Math.cos(angle));
    kilnGroup.add(tie);
  }

  // Small pale boarded hatch just above the slates, below the iron ring.
  const hatch = new THREE.Group();
  hatch.position.set(-0.12, ringY - 0.56, ringR + 0.04);
  const reveal = new THREE.Mesh(new THREE.BoxGeometry(0.81, 1.12, 0.18), mats.woodDark);
  hatch.add(reveal);
  for (let i = 0; i < 6; i++) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.097, 1.07, 0.055), mats.whitePaint);
    board.position.set(i * 0.104 - 0.34, 0, 0.114);
    hatch.add(board);
  }
  kilnGroup.add(hatch);

  // Brick courses on the taper continue almost flush with the drum.
  const kilnRoofH = 9.60;
  const kilnRoofTopR = 1.42;
  const kilnRoofMat = mats.makeScaledBrick(mats.sets.brickWarm, kilnRepeat, kilnRoofH / 2.2, 0.93);
  const kilnRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(kilnRoofTopR, ringR, kilnRoofH, kiln.length),
    kilnRoofMat
  );
  kilnRoof.position.set(0, kilnH + kilnRoofH / 2 - 0.10, 0);
  kilnRoof.castShadow = true;
  kilnRoof.receiveShadow = true;
  kilnGroup.add(kilnRoof);

  // AUTHENTIC OCTAGONAL LOUVRED TIMBER MALT-KILN CUPOLA, FACETED LEAD ROOF CAP, BALL FINIAL & WEATHERVANE
  // (Exact match to archival close-up photo of the Princes Risborough Malthouse Kiln!)
  const cupola = new THREE.Group();
  cupola.rotation.y = -kilnGroup.rotation.y;
  cupola.position.set(0, kilnH + kilnRoofH - 0.10, 0);

  const cupR = 1.38; // circumradius of octagon
  const cupH = 2.40;
  const nSides = 8;
  const faceW = 2 * cupR * Math.sin(Math.PI / nSides);
  const apothem = cupR * Math.cos(Math.PI / nSides);
  const cupTimberMat = new THREE.MeshStandardMaterial({ color: '#6b5a49', roughness: 0.86, metalness: 0.04 });
  const cupDarkMat = new THREE.MeshStandardMaterial({ color: '#24201c', roughness: 0.90, metalness: 0.04 });
  const cupLeadRoofMat = new THREE.MeshStandardMaterial({
    color: '#8e9396',
    roughness: 0.44,
    metalness: 0.44,
    flatShading: true
  });
  const finialDarkMat = new THREE.MeshStandardMaterial({ color: '#2c2d2f', roughness: 0.46, metalness: 0.58 });

  // Moulded octagonal timber sill curb sitting cleanly atop the truncated tiled kiln cone
  const baseCurb = new THREE.Mesh(new THREE.CylinderGeometry(cupR + 0.10, cupR + 0.16, 0.16, nSides), cupTimberMat);
  baseCurb.rotation.y = Math.PI / nSides;
  baseCurb.position.y = 0.06;
  cupola.add(baseCurb);

  // Inner dark shadowed flue core covering only the lower louvred 76% so bright sky shines straight through the open upper gallery!
  const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(cupR * 0.74, cupR * 0.78, cupH * 0.75, nSides), cupDarkMat);
  innerCore.rotation.y = Math.PI / nSides;
  innerCore.position.y = 0.10 + (cupH * 0.75) / 2;
  cupola.add(innerCore);

  // 8 vertical timber corner posts + 12 angled horizontal louvre slats + open top gallery transom rail on all 8 faces
  for (let i = 0; i < nSides; i++) {
    const cornerAng = (i / nSides) * Math.PI * 2 + Math.PI / nSides;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, cupH, 0.12), cupTimberMat);
    post.position.set(Math.sin(cornerAng) * (cupR - 0.04), cupH / 2 + 0.08, Math.cos(cornerAng) * (cupR - 0.04));
    post.rotation.y = cornerAng;
    cupola.add(post);

    const faceAng = (i / nSides) * Math.PI * 2;
    const faceG = new THREE.Group();
    faceG.position.set(Math.sin(faceAng) * (apothem - 0.02), 0.10, Math.cos(faceAng) * (apothem - 0.02));
    faceG.rotation.y = faceAng;

    // 12 closely spaced horizontal angled wooden louvres across the lower 76% of the bay
    const numLouvres = 12;
    for (let l = 0; l < numLouvres; l++) {
      const ly = 0.12 + (l / (numLouvres - 1)) * 1.62;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(faceW - 0.12, 0.062, 0.11), cupTimberMat);
      slat.position.set(0, ly, 0);
      slat.rotation.x = 0.44;
      faceG.add(slat);
    }

    // Horizontal transom rail separating the dense louvres from the open upper ventilation gallery (daylight visible above!)
    const transom = new THREE.Mesh(new THREE.BoxGeometry(faceW - 0.04, 0.085, 0.11), cupTimberMat);
    transom.position.set(0, 1.84, 0);
    faceG.add(transom);

    // Subtle central short mullion post inside the open upper gallery slot (matching photo!)
    const galleryMullion = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.44, 0.08), cupTimberMat);
    galleryMullion.position.set(0, 2.08, 0);
    faceG.add(galleryMullion);

    cupola.add(faceG);
  }

  // Octagonal top eaves cornice plate capping the 8 corner posts
  const topPlate = new THREE.Mesh(new THREE.CylinderGeometry(cupR + 0.08, cupR + 0.04, 0.11, nSides), cupTimberMat);
  topPlate.rotation.y = Math.PI / nSides;
  topPlate.position.y = cupH + 0.06;
  cupola.add(topPlate);

  // Faceted 8-sided overhanging lead/metal conical roof cap (flat-shaded facets catching sky reflection like the photo!)
  const capH = 1.28;
  const capR = 1.84;
  const capTopR = 0.14;
  const capRoof = new THREE.Mesh(new THREE.CylinderGeometry(capTopR, capR, capH, nSides, 1), cupLeadRoofMat);
  capRoof.rotation.y = Math.PI / nSides;
  capRoof.position.y = cupH + 0.08 + capH / 2;
  cupola.add(capRoof);

  // 8 crisp raised standing-seam hip ribs running down the octagonal roof facets
  const hipLen = Math.hypot(capR - capTopR, capH);
  const hipTilt = Math.atan2(capR - capTopR, capH);
  for (let i = 0; i < nSides; i++) {
    const a = (i / nSides) * Math.PI * 2 + Math.PI / nSides;
    const ribG = new THREE.Group();
    ribG.position.set(0, cupH + 0.08 + capH / 2, 0);
    ribG.rotation.y = a;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, hipLen, 0.05), finialDarkMat);
    rib.position.set(0, 0, (capR + capTopR) / 2);
    rib.rotation.x = -hipTilt;
    ribG.add(rib);
    cupola.add(ribG);
  }

  // Graceful concave swept neck + bold dark Ball Finial + slender iron spire rod atop the octagonal cap
  const finialBaseY = cupH + 0.08 + capH - 0.04;
  const neckPts = [
    new THREE.Vector2(0.24, 0.00),
    new THREE.Vector2(0.15, 0.14),
    new THREE.Vector2(0.085, 0.30),
    new THREE.Vector2(0.065, 0.44)
  ];
  const neckMesh = new THREE.Mesh(new THREE.LatheGeometry(neckPts, 14), finialDarkMat);
  neckMesh.position.y = finialBaseY;
  cupola.add(neckMesh);

  const ballFinial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), finialDarkMat);
  ballFinial.position.y = finialBaseY + 0.62;
  cupola.add(ballFinial);

  const spireRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 1.65, 8), finialDarkMat);
  spireRod.position.y = finialBaseY + 0.80 + 0.825;
  cupola.add(spireRod);

  const spireTip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.24, 8), finialDarkMat);
  spireTip.position.y = finialBaseY + 2.52;
  cupola.add(spireTip);

  // Rotating wrought-iron arrow weathervane mounted near the top of the finial spire rod (turns gently in breeze!)
  const cowlPivot = new THREE.Group();
  cowlPivot.position.set(0, finialBaseY + 1.98, 0);
  const vaneShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.96, 6), finialDarkMat);
  vaneShaft.rotation.z = Math.PI / 2;
  cowlPivot.add(vaneShaft);
  const vaneHead = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 4), finialDarkMat);
  vaneHead.rotation.z = -Math.PI / 2;
  vaneHead.position.x = 0.48;
  cowlPivot.add(vaneHead);
  const vaneTail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.022), finialDarkMat);
  vaneTail.position.x = -0.36;
  cowlPivot.add(vaneTail);
  cupola.add(cowlPivot);

  kilnGroup.add(cupola);

  setShadow(g, true, true);
  return { group: g, cowlPivot, updateHoist };
}

// Shared Edwardian flower-box & planter petal materials (geranium red, rose pink, white alyssum, marigold gold, cobalt lobelia)
let sharedFlowerMats = null;
function getFlowerBoxMats() {
  if (sharedFlowerMats) return sharedFlowerMats;
  sharedFlowerMats = {
    stem: new THREE.MeshStandardMaterial({ color: '#3b5d2b', roughness: 0.85, metalness: 0.0 }),
    red: new THREE.MeshStandardMaterial({ color: '#cc2c29', roughness: 0.72, metalness: 0.0 }),
    scarlet: new THREE.MeshStandardMaterial({ color: '#e24a38', roughness: 0.72, metalness: 0.0 }),
    pink: new THREE.MeshStandardMaterial({ color: '#e27b96', roughness: 0.74, metalness: 0.0 }),
    white: new THREE.MeshStandardMaterial({ color: '#f4f0e4', roughness: 0.78, metalness: 0.0 }),
    gold: new THREE.MeshStandardMaterial({ color: '#e6a530', roughness: 0.74, metalness: 0.0 }),
    blue: new THREE.MeshStandardMaterial({ color: '#3b5db8', roughness: 0.76, metalness: 0.0 })
  };
  return sharedFlowerMats;
}

// Realistic Botanical Edwardian Flower Window Box (molded trough, dark soil bed, feathery leaf clusters, trailing ivy & geranium/lobelia/marigold blooms!)
function createFlowerWindowBox({
  w = 1.45,
  h = 0.20,
  d = 0.24,
  boxMat = null,
  mats,
  seed = 71,
  palette = 'cottage'
}) {
  const g = new THREE.Group();
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const bMat = boxMat || mats.woodDark;
  const fMats = getFlowerBoxMats();
  const leafGeo = getSharedLeafClusterGeo();
  const leafMats = [mats.foliageDark, mats.foliageMid, mats.foliageLight, mats.hedgeLeafMid];

  // 1. Molded planter trough with projecting top lip rim, iron support brackets & dark garden soil bed inside
  const trough = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
  trough.position.y = h / 2;
  trough.castShadow = true;
  trough.receiveShadow = true;
  g.add(trough);

  const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.036, d + 0.05), bMat);
  rim.position.y = h - 0.01;
  g.add(rim);

  const soil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.03, d - 0.04), mats.gardenSoil);
  soil.position.y = h + 0.005;
  g.add(soil);

  for (const bx of [-w * 0.36, w * 0.36]) {
    const brk = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, d * 0.8), mats.ironDark);
    brk.position.set(bx, -0.04, -0.01);
    g.add(brk);
  }

  // 2. Dense layered feathery botanical foliage mounding along the length of the soil bed
  const foliageCount = Math.max(8, Math.round(w * 9));
  for (let i = 0; i < foliageCount; i++) {
    const t = foliageCount === 1 ? 0.5 : i / (foliageCount - 1);
    const fx = -w / 2 + 0.09 + t * (w - 0.18) + (rand() - 0.5) * 0.07;
    const fz = (rand() - 0.5) * (d * 0.52);
    const fy = h + 0.055 + rand() * 0.085;
    const sc = 0.24 + rand() * 0.14;
    const frond = new THREE.Mesh(leafGeo, leafMats[Math.floor(rand() * leafMats.length)]);
    frond.position.set(fx, fy, fz);
    frond.scale.set(sc * 1.15, sc * 0.92, sc * 0.95);
    frond.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI, (rand() - 0.5) * 0.5);
    markDetailNoShadow(frond);
    g.add(frond);
  }

  // 3. Delicate trailing ivy & lobelia tendrils cascading over the front rim of the box!
  const trailCount = Math.max(4, Math.round(w * 3.8));
  for (let i = 0; i < trailCount; i++) {
    const tx = -w / 2 + 0.14 + (i / Math.max(1, trailCount - 1)) * (w - 0.28) + (rand() - 0.5) * 0.08;
    const drop = 0.06 + rand() * 0.11;
    const trail = new THREE.Mesh(leafGeo, leafMats[(i + 1) % leafMats.length]);
    const sc = 0.18 + rand() * 0.08;
    trail.position.set(tx, h - drop * 0.65, d / 2 + 0.035 + rand() * 0.03);
    trail.scale.set(sc, sc * 1.35, sc * 0.65);
    trail.rotation.set(0.32, (rand() - 0.5) * 0.7, (rand() - 0.5) * 0.45);
    g.add(trail);
    // Tiny cobalt-blue trailing lobelia flower tufts tucked onto the cascading front sprigs!
    if (rand() > 0.35) {
      const lob = new THREE.Mesh(new THREE.DodecahedronGeometry(0.026 + rand() * 0.012, 0), fMats.blue);
      lob.position.set(tx + (rand() - 0.5) * 0.05, h - drop * 0.45, d / 2 + 0.055);
      g.add(lob);
    }
  }

  // 4. Upright Edwardian flower stems topped with clustered geranium, petunia, marigold & white alyssum blossoms!
  const palettes = {
    cottage: [fMats.red, fMats.scarlet, fMats.pink, fMats.white, fMats.gold],
    hotel: [fMats.red, fMats.scarlet, fMats.white, fMats.pink]
  };
  const bloomSet = palettes[palette] || palettes.cottage;
  const stemGeo = new THREE.CylinderGeometry(0.006, 0.008, 1, 5);
  const petalGeo = new THREE.DodecahedronGeometry(0.024, 0);

  const clusterCount = Math.max(6, Math.round(w * 6.5));
  for (let i = 0; i < clusterCount; i++) {
    const t = clusterCount === 1 ? 0.5 : i / (clusterCount - 1);
    const bx = -w / 2 + 0.11 + t * (w - 0.22) + (rand() - 0.5) * 0.08;
    const bz = (rand() - 0.45) * (d * 0.55);
    const stemH = 0.12 + rand() * 0.13;

    const stem = new THREE.Mesh(stemGeo, fMats.stem);
    stem.scale.y = stemH;
    stem.position.set(bx, h + stemH / 2, bz);
    stem.rotation.set((rand() - 0.5) * 0.28, 0, (rand() - 0.5) * 0.28);
    g.add(stem);

    // Multi-floret geranium / petunia umbel head (3–4 clustered flowerets per stem!)
    const bMatCol = bloomSet[Math.floor(rand() * bloomSet.length)];
    const topY = h + stemH + 0.01;
    const florets = 3 + Math.floor(rand() * 2);
    for (let f = 0; f < florets; f++) {
      const ang = (f / florets) * Math.PI * 2 + rand() * 0.4;
      const r = 0.016 + rand() * 0.012;
      const fl = new THREE.Mesh(petalGeo, bMatCol);
      const fs = 0.85 + rand() * 0.45;
      fl.scale.set(fs, fs * 0.82, fs);
      fl.position.set(bx + Math.cos(ang) * r, topY + (rand() - 0.3) * 0.022, bz + Math.sin(ang) * r);
      g.add(fl);
    }
  }

  return g;
}

// The Wheatsheaf stacks end at the brick cap. In createChimneyStack the
// 160 mm cap straddles the shaft top, while pot rims finish 710 mm above it.
const CHIMNEY_CAP_TOP_EXTRA = 0.08;
const CHIMNEY_POT_TOP_EXTRA = 0.71;
const HOTEL_TOP_SASH = { y: 7.72, height: 1.32 };
// Allow for the tile overhang dropping ~12 cm below the wall head.
const HOTEL_EAVES = HOTEL_TOP_SASH.y + HOTEL_TOP_SASH.height / 2 + .26;
const HOTEL_PITCH = 2.85;
const COMMERCIAL_HOTEL_CHIMNEY = {
  w: 0.76,
  d: 0.58,
  shaftH: 1.15,
  pots: 0,
  baseY: HOTEL_EAVES + HOTEL_PITCH - 0.18,
  get topY() { return this.baseY + this.shaftH + CHIMNEY_CAP_TOP_EXTRA; }
};

// 2. HISTORIC 3-STORY COMMERCIAL HOTEL (NW corner of Market Square & Duke Street — exact obtuse Duke Street side wall!)
function buildBankBuilding(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.bank.w, d = SQUARE_BUILDINGS.bank.d, h = HOTEL_EAVES;

  // Exact obtuse-corner trapezoidal footprint (OSM 199258317): right side wall continues straight along Duke Street into dukeWest[0]!
  // Clockwise XZ order [BL, BR, FR, FL] for outward normals in createPolygonPrism!
  const pFL = [-w / 2, d / 2];
  const pFR = [w / 2, d / 2];
  const pBR = [9.466, -1.750];  // exact match to OSM 199258317 & dukeWest[0] [3.665, -28.421] (0.000m gap!)
  const pBL = [-5.317, -3.158]; // exact match to OSM 199258317 & bankLink [-7.961, -19.181] (0.000m gap!)
  const hotelPoly = [pBL, pBR, pFR, pFL];

  const plinthH = 0.44;
  // Main brick body starts cleanly at y = plinthH so it NEVER overlaps the stone plinth below (zero Z-fighting!)
  const body = createPolygonPrism(hotelPoly, h - plinthH, mats, 'brickBrewery', 0.0);
  body.position.y = plinthH;
  body.traverse((ch) => { if (ch.isMesh) ch.userData.isSquareCollider = true; });
  g.add(body);

  const hotelPitchH = HOTEL_PITCH;

  // Steep weathered clay-tile pitched roof fitted seamlessly to the exact obtuse Duke Street trapezoidal footprint!
  // omitGables: solid parapet walls below replace the thin single-face gable tris (those read as disconnected floating walls)
  const roof = createQuadGableRoof({
    pA0: pBL, pA1: pFL,
    pB0: pBR, pB1: pFR,
    yBase: h, pitchH: hotelPitchH, gutterEdge: 2,
    overhangEave: 0.18, overhangGable: 0.0,
    roofSet: 'clayTile', gableBrickType: 'brickBrewery', mats,
    omitGables: true
  });
  g.add(roof);

  // Splayed brickwork with a shallow curved soffit, fitted to the sash
  // group so the Duke Street windows follow the skewed side wall too.
  const brickTones = ['#ab6851', '#935440', '#9f604c', '#b47255', '#93594a'].map(color =>
    new THREE.MeshStandardMaterial({ color, map: mats.stone.map, bumpMap: mats.stone.bumpMap,
      bumpScale: .014, roughness: .94 }));
  const lime = mats.stone.clone();
  lime.color.set('#cabba6');
  function hotelSash(w, height, x, y, z, yaw = 0) {
    const sash = createWindow({ w, h: height, style: 'sash', mats, hasArchLintel: false });
    sash.position.set(x, y, z);
    sash.rotation.y = yaw;
    g.add(sash);
    const half = w / 2 + .04;
    const rise = .058, depth = .42;
    const head = new THREE.Group();
    head.position.y = height / 2;
    sash.add(head);

    // Interpolate between the curved opening and a level top course.
    // The bonds alternate along the radiating joints.
    const point = (u, t) => new THREE.Vector2(
      u * (half + .215 * t), .012 + rise * (1-u*u) * (1-t) + t * depth
    );
    function masonry(points, material, z, thickness) {
      const shape = new THREE.Shape(points);
      const geo = new THREE.ExtrudeGeometry(shape, {depth: thickness, bevelEnabled: false});
      const part = new THREE.Mesh(geo, material);
      part.position.z = z;
      head.add(part);
    }
    const count = 17;
    const arc = Array.from({length: count+1}, (_,i) => point(2*i/count-1, 0));
    masonry([new THREE.Vector2(-half,0),new THREE.Vector2(half,0),...arc.slice().reverse()],
      mats.woodDark, -.018, .098);
    masonry([...arc,point(1,1),point(-1,1)], lime, -.018, .025);
    for (let i=0; i<count; i++) {
      const a = 2*i/count-1+.006, b = 2*(i+1)/count-1-.006;
      const joints = i%2 ? [0,.25,.75,1] : [0,.5,1];
      for (let j=1; j<joints.length; j++) {
        const lo = joints[j-1]+.012, hi = joints[j]-.012;
        const tone = brickTones[(i*3+j+Math.round(w*100))%brickTones.length];
        masonry([point(a,lo),point(b,lo),point(b,hi),point(a,hi)], tone, .005, .012);
      }
    }
  }

  // Raised brick parapet gable walls at both ends (left party-wall gable + right obtuse Duke Street gable!)
  // Left wall is the skewed FL→BL edge of the trapezoidal footprint — must NOT assume an axis-aligned x = -w/2 face.
  const leftDx = pBL[0] - pFL[0], leftDz = pBL[1] - pFL[1];
  const leftLen = Math.hypot(leftDx, leftDz);
  const leftMidX = (pFL[0] + pBL[0]) / 2, leftMidZ = (pFL[1] + pBL[1]) / 2;
  const leftRotY = Math.atan2(-leftDz, leftDx);
  const leftOutX = leftDz / leftLen, leftOutZ = -leftDx / leftLen; // CW outward normal
  {
    // Solid left gable end: thick triangular parapet straddling the FL→BL wall so front/side corners stay closed
    const leftGableMat = mats.makeScaledBrick(mats.sets.brickBrewery, 1.4, 1.6);
    const pShape = new THREE.Shape();
    pShape.moveTo(-leftLen / 2 - 0.12, 0);
    pShape.lineTo(leftLen / 2 + 0.12, 0);
    pShape.lineTo(0, hotelPitchH + 0.22);
    pShape.closePath();
    const pGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.55, bevelEnabled: false });
    pGeo.translate(0, 0, -0.275);
    const leftParapet = new THREE.Mesh(pGeo, leftGableMat);
    leftParapet.position.set(leftMidX, h - 0.16, leftMidZ);
    leftParapet.rotation.y = leftRotY;
    leftParapet.castShadow = true;
    leftParapet.receiveShadow = true;
    g.add(leftParapet);

    // Right skewed gable parapet aligned flush along the Duke Street side wall (FR -> BR)
    const sdx = pBR[0] - pFR[0], sdz = pBR[1] - pFR[1];
    const sideLen = Math.hypot(sdx, sdz);
    const sideMidX = (pFR[0] + pBR[0]) / 2, sideMidZ = (pFR[1] + pBR[1]) / 2;
    const sideRotY = Math.atan2(-sdz, sdx);
    const rShape = new THREE.Shape();
    rShape.moveTo(-sideLen / 2 - 0.06, 0);
    rShape.lineTo(sideLen / 2 + 0.06, 0);
    rShape.lineTo(0, hotelPitchH + 0.22);
    rShape.closePath();
    const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: 0.40, bevelEnabled: false });
    rGeo.translate(0, 0, -0.20);
    const rightParapet = new THREE.Mesh(rGeo, leftGableMat);
    rightParapet.position.set(sideMidX, h - 0.16, sideMidZ);
    rightParapet.rotation.y = sideRotY;
    rightParapet.castShadow = true;
    rightParapet.receiveShadow = true;
    g.add(rightParapet);

    // Duke Street side wall: only 1 ground-floor window & 1 first-floor window, both positioned to the right (Duke St end) of the wall!
    const snx = -sdz / sideLen, snz = sdx / sideLen; // outward normal toward Duke Street (+X, +Z)
    const faceRotY = Math.atan2(snx, snz);
    for (const [frac, wy, winW, winH] of [
      [0.72, 1.65, 1.22, 1.50], // ground-floor window on the right of the side wall
      [0.72, 5.10, 1.18, 1.68]  // 1st-floor window aligned directly above on the right of the side wall
    ]) {
      const sx = pFR[0] + sdx * frac + snx * 0.02;
      const sz = pFR[1] + sdz * frac + snz * 0.02;
      hotelSash(winW, winH, sx, wy, sz, faceRotY);
    }

    // HISTORIC WROUGHT-IRON CANTILEVER BRACKET & HANGING "THE WHEATSHEAF" INN SIGN ON THE DUKE STREET SIDE WALL!
    // Mounted near the front-right corner (frac = 0.09) projecting straight out perpendicular to the Duke Street side wall
    {
      const signFrac = 0.09;
      const bBaseX = pFR[0] + sdx * signFrac;
      const bBaseZ = pFR[1] + sdz * signFrac;

      const bracket = new THREE.Group();
      bracket.position.set(bBaseX, 0, bBaseZ);
      // Local +X points straight outward along the Duke Street side-wall normal (snx, snz); +/-Z faces Market Square & Duke Street!
      bracket.rotation.y = Math.atan2(-snz, snx);

      // 1. Vertical wrought-iron wall mounting bar & bolted anchor cleats (y = 4.10 .. 6.22m)
      const wallBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.14, 0.065), mats.ironDark);
      wallBar.position.set(0.025, 5.16, 0);
      bracket.add(wallBar);
      for (const cy of [4.24, 5.20, 6.10, 7.56]) {
        const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.15), mats.ironDark);
        cleat.position.set(0.02, cy, 0);
        bracket.add(cleat);
      }

      // 2. Long horizontal double-rail wrought-iron cantilever arm (y = 5.90 .. 6.08m, projection 1.96m!)
      const armLen = 1.96;
      const topRailY = 6.08;
      const botRailY = 5.90;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.042, 0.042), mats.ironDark);
      topRail.position.set(armLen / 2, topRailY, 0);
      bracket.add(topRail);
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(armLen - 0.04, 0.036, 0.036), mats.ironDark);
      botRail.position.set((armLen - 0.04) / 2, botRailY, 0);
      bracket.add(botRail);

      // Delicate wrought-iron vertical pickets & scroll rings inside the double-rail horizontal arm
      for (const rx of [0.22, 0.56, 0.90, 1.24, 1.58, 1.88]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.024, topRailY - botRailY, 0.028), mats.ironDark);
        strut.position.set(rx, (topRailY + botRailY) / 2, 0);
        bracket.add(strut);
      }
      for (const sx of [0.39, 0.73, 1.07, 1.41, 1.73]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.013, 6, 14), mats.ironDark);
        ring.position.set(sx, (topRailY + botRailY) / 2, 0);
        bracket.add(ring);
      }
      // Forged curled scroll finial at the outer tip of the horizontal arm (matches photo!)
      const tipScroll = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 6, 14, Math.PI * 1.55), mats.ironDark);
      tipScroll.position.set(armLen + 0.03, botRailY + 0.06, 0);
      tipScroll.rotation.z = -Math.PI * 0.35;
      bracket.add(tipScroll);

      // 3. Long diagonal upper wrought-iron tension stay rod from high on the brick wall (y = 7.56m) down to outer tip (x = 1.92, y = 6.08m)
      const stayDx = 1.90;
      const stayDy = topRailY - 7.56;
      const stayLen = Math.hypot(stayDx, stayDy);
      const stayRod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, stayLen, 8), mats.ironDark);
      stayRod.position.set(0.02 + stayDx / 2, 7.56 + stayDy / 2, 0);
      stayRod.rotation.z = Math.atan2(stayDy, stayDx) - Math.PI / 2;
      bracket.add(stayRod);

      // 4. Lower diagonal wrought-iron corner brace & decorative scroll ring under the inner end of the arm
      const braceDx = 0.62;
      const braceDy = botRailY - 5.18;
      const braceLen = Math.hypot(braceDx, braceDy);
      const lowBrace = new THREE.Mesh(new THREE.BoxGeometry(braceLen, 0.032, 0.032), mats.ironDark);
      lowBrace.position.set(0.03 + braceDx / 2, 5.18 + braceDy / 2, 0);
      lowBrace.rotation.z = Math.atan2(braceDy, braceDx);
      bracket.add(lowBrace);
      const cornerScroll = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.015, 6, 14), mats.ironDark);
      cornerScroll.position.set(0.24, 5.66, 0);
      bracket.add(cornerScroll);

      // 5. Swinging double-sided portrait "THE WHEATSHEAF" hanging signboard suspended from two wrought-iron rings!
      const signPivot = new THREE.Group();
      signPivot.position.set(1.32, botRailY - 0.01, 0);

      const boardW = 0.96;
      const boardH = 1.20;
      const boardD = 0.054;
      const dropH = 0.22;

      // Two forged iron suspension rings & vertical hanger straps
      for (const hx of [-0.34, 0.34]) {
        const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.012, 6, 12), mats.ironDark);
        topRing.position.set(hx, -0.02, 0);
        topRing.rotation.y = Math.PI / 2;
        signPivot.add(topRing);
        const dropRod = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, dropH, 8), mats.ironDark);
        dropRod.position.set(hx, -dropH / 2 - 0.02, 0);
        signPivot.add(dropRod);
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, boardD + 0.025), mats.ironDark);
        strap.position.set(hx, -dropH - 0.05, 0);
        signPivot.add(strap);
      }

      // Double-sided painted signboard (painted Wheatsheaf emblem visible from BOTH Market Square & Duke Street!)
      const boardMats = [
        mats.woodDark, mats.woodDark,
        mats.woodDark, mats.woodDark,
        mats.signWheatsheafHanging, mats.signWheatsheafHanging
      ];
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, boardD), boardMats);
      signBoard.position.set(0, -dropH - boardH / 2, 0);
      signPivot.add(signBoard);

      // Sculpted dark moulded frame around all four edges of the hanging signboard
      const frameT = 0.052;
      const frameD = boardD + 0.026;
      const boardCenterY = -dropH - boardH / 2;
      for (const fy of [boardCenterY + boardH / 2, boardCenterY - boardH / 2]) {
        const fBar = new THREE.Mesh(new THREE.BoxGeometry(boardW + frameT * 1.4, frameT, frameD), mats.woodDark);
        fBar.position.set(0, fy, 0);
        signPivot.add(fBar);
      }
      for (const fx of [-boardW / 2, boardW / 2]) {
        const fSide = new THREE.Mesh(new THREE.BoxGeometry(frameT, boardH + frameT * 1.2, frameD), mats.woodDark);
        fSide.position.set(fx, boardCenterY, 0);
        signPivot.add(fSide);
      }

      bracket.add(signPivot);
      g.add(bracket);
      g.userData.hangingSignPivot = signPivot;
    }
  }
  // Chimneys on the roof ridge — left stack sits at the left (party-wall) gable end
  const ridgeAx = (pBL[0] + pFL[0]) / 2, ridgeAz = (pBL[1] + pFL[1]) / 2;
  const ridgeBx = (pBR[0] + pFR[0]) / 2, ridgeBz = (pBR[1] + pFR[1]) / 2;
  const ridgeDx = ridgeBx - ridgeAx, ridgeDz = ridgeBz - ridgeAz;
  const ridgeLen = Math.hypot(ridgeDx, ridgeDz) || 1;
  // Matching compact stacks at both ridge ends (left gable + Duke Street gable)
  const hotelChimAlong = 0.72; // metres in from left gable along the ridge
  const leftChim = createChimneyStack({
    w: COMMERCIAL_HOTEL_CHIMNEY.w,
    d: COMMERCIAL_HOTEL_CHIMNEY.d,
    h: COMMERCIAL_HOTEL_CHIMNEY.shaftH,
    pots: COMMERCIAL_HOTEL_CHIMNEY.pots,
    mats
  });
  leftChim.position.set(
    ridgeAx + ridgeDx * (hotelChimAlong / ridgeLen),
    COMMERCIAL_HOTEL_CHIMNEY.baseY,
    ridgeAz + ridgeDz * (hotelChimAlong / ridgeLen)
  );
  g.add(leftChim);
  const rightPier = createChimneyStack({
    w: COMMERCIAL_HOTEL_CHIMNEY.w,
    d: COMMERCIAL_HOTEL_CHIMNEY.d,
    h: COMMERCIAL_HOTEL_CHIMNEY.shaftH,
    pots: COMMERCIAL_HOTEL_CHIMNEY.pots,
    mats
  });
  rightPier.position.set(
    ridgeBx - ridgeDx * (1.20 / ridgeLen),
    COMMERCIAL_HOTEL_CHIMNEY.baseY,
    ridgeBz - ridgeDz * (1.20 / ridgeLen)
  );
  g.add(rightPier);

  // Projecting stone plinth base course (y = 0 .. 0.44m, cleanly below body with 4cm outward projection — zero coplanar overlap!)
  const plinthPoly = [
    [pBL[0] - 0.04, pBL[1] - 0.04],
    [pBR[0] + 0.05, pBR[1] - 0.04],
    [pFR[0] + 0.05, pFR[1] + 0.04],
    [pFL[0] - 0.04, pFL[1] + 0.04]
  ];
  const basePlinth = createPolygonPrism(plinthPoly, plinthH, mats, 'stone', 0.0);
  basePlinth.traverse((ch) => { if (ch.isMesh) ch.userData.isSquareCollider = true; });
  g.add(basePlinth);

  const bayXs = [-3.65, 0.05, 4.08];

  // 2ND FLOOR: Three shorter square-ish white 6-over-6 Georgian sash windows tucked beneath the eaves
  for (const wx of bayXs) {
    const uw2 = createWindow({ w: 1.24, h: HOTEL_TOP_SASH.height, style: 'sash', mats, hasArchLintel: false });
    uw2.position.set(wx, HOTEL_TOP_SASH.y, d / 2 + 0.02);
    g.add(uw2);
  }

  // 1ST FLOOR: Three tall vertical white 6-over-6 Georgian sash windows (all standard vertical sashes!)
  for (const wx of bayXs) {
    hotelSash(1.24, 1.78, wx, 5.10, d / 2 + .02);
  }

  // GROUND FLOOR: 3 multi-pane sash windows (aligned under the 3 upper bays!) + flat-topped rectangular double hotel entrance between center & right bays!
  for (const [idx, wx] of bayXs.entries()) {
    hotelSash(idx === 2 ? 1.30 : 1.38, 1.56, wx, 1.65, d / 2 + .02);

    // Botanical geranium & trailing ivy flower window box resting cleanly on each ground-floor sill!
    const wBox = createFlowerWindowBox({
      w: idx === 2 ? 1.24 : 1.32,
      h: 0.18,
      d: 0.22,
      boxMat: mats.woodDark,
      mats,
      seed: 410 + idx * 37,
      palette: 'hotel'
    });
    wBox.position.set(wx, 0.78, d / 2 + 0.14);
    g.add(wBox);
  }

  // SQUARE-HEADED RECESSED DOUBLE-LEAF HOTEL ENTRANCE (centered between center & right window bays!)
  {
    const doorX = 2.16;
    const doorW = 1.56, doorH = 2.42;

    // Crisp flat-topped white/cream classical rectangular surround (pilasters + flat projecting cornice lintel!)
    for (const side of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.24, doorH + 0.20, 0.24), mats.creamRender);
      pil.position.set(doorX + side * (doorW / 2 + 0.10), (doorH + 0.20) / 2, d / 2 + 0.11);
      g.add(pil);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.56, 0.24, 0.34), mats.creamRender);
    lintel.position.set(doorX, doorH + 0.24, d / 2 + 0.15);
    g.add(lintel);

    // The raised pavement crosses the doorway 12–16.5 cm above the hotel
    // datum. Seat the threshold just above it so the setts meet a full step.
    const thresholdY = 0.18;
    const step = createStoneStep(doorW + 0.38, 0.14, 0.42, mats);
    step.position.set(doorX, thresholdY - 0.07, d / 2 + 0.18);
    g.add(step);

    // Recessed sculpted 3D double-leaf glazed & paneled hotel doors with stiles, lower molded panels, brass handles & kickplates!
    const doorBack = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.06), mats.woodDark);
    doorBack.position.set(doorX, doorH / 2 + 0.04, d / 2 + 0.025);
    g.add(doorBack);
    const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, doorH, 0.11), mats.woodDark);
    centerMullion.position.set(doorX, doorH / 2 + 0.04, d / 2 + 0.055);
    g.add(centerMullion);
    for (const side of [-1, 1]) {
      const lx = doorX + side * 0.38;
      // Raised outer stiles & lock/bottom rails
      const outerStile = new THREE.Mesh(new THREE.BoxGeometry(0.11, doorH, 0.045), mats.woodDark);
      outerStile.position.set(doorX + side * (doorW / 2 - 0.055), doorH / 2 + 0.04, d / 2 + 0.065);
      g.add(outerStile);
      for (const [ry, rh] of [[0.20, 0.20], [1.06, 0.16], [doorH - 0.06, 0.16]]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.68, rh, 0.045), mats.woodDark);
        rail.position.set(lx, ry, d / 2 + 0.065);
        g.add(rail);
      }
      // Beveled lower recessed wooden panel + brass kickplate
      const lowGroove = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.66, 0.01), mats.ironDark);
      lowGroove.position.set(lx, 0.63, d / 2 + 0.058);
      g.add(lowGroove);
      const lowPanel = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.60, 0.025), mats.woodDark);
      lowPanel.position.set(lx, 0.63, d / 2 + 0.066);
      g.add(lowPanel);
      const kick = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.015), mats.bronzeBell);
      kick.position.set(lx, thresholdY + 0.06, d / 2 + 0.09);
      g.add(kick);
      // Upper glazed hotel door glass with crisp sash glazing bar & brass pull handle!
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.96), mats.windowGlassSash);
      pane.position.set(lx, 1.66, d / 2 + 0.075);
      g.add(pane);
      const barH = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.035, 0.03), mats.whitePaint);
      barH.position.set(lx, 1.66, d / 2 + 0.085);
      g.add(barH);
      const handlePlate = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.014), mats.bronzeBell);
      handlePlate.position.set(doorX + side * 0.10, 1.08, d / 2 + 0.095);
      g.add(handlePlate);
      const handleGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), mats.bronzeBell);
      handleGrip.position.set(doorX + side * 0.10, 1.08, d / 2 + 0.12);
      g.add(handleGrip);
    }
    // Set the licence board on the cornice beneath the iron fitting.
    const boardW = doorW / 2, boardH = boardW * 480 / 1024;
    const licence = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, .045), [
      mats.woodDark, mats.woodDark, mats.woodDark, mats.woodDark,
      mats.signHotelLicence, mats.woodDark
    ]);
    licence.name = 'Commercial Hotel — Oliver Snelling licence board';
    licence.position.set(doorX, doorH + .36 + boardH / 2, d / 2 + .023);
    g.add(licence);
    const doorLantern = new THREE.Mesh(new THREE.BoxGeometry(.22, .12, .11), mats.ironDark);
    doorLantern.position.set(doorX, doorH + .36 + boardH + .06, d / 2 + .055);
    g.add(doorLantern);
  }

  // LUSH BILLOWING DARK-GREEN CLIMBING IVY BLANKETING LEFT TWO-THIRDS OF GROUND & 1ST FLOOR (framing windows & "COMMERCIAL HOTEL" signboard!)
  {
    let seed = 1898;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const leafGeo = getSharedLeafClusterGeo();
    const ivyMats = [mats.foliageDark, mats.hedgeLeafDark, mats.foliageMid, mats.hedgeLeafMid];
    const clearZones = [
      { x: 2.16, y: 3.145, hw: 1.06, hh: .62 },
      { x: -3.65, y: 5.10, hw: 0.72, hh: 0.96 },
      { x: 0.05, y: 5.10, hw: 0.72, hh: 0.96 },
      { x: -3.65, y: 1.65, hw: 0.78, hh: 0.86 },
      { x: 0.05, y: 1.65, hw: 0.78, hh: 0.86 },
      { x: -1.80, y: 5.08, hw: 1.15, hh: 0.44 } // keeps "COMMERCIAL HOTEL" signboard crisp & legible!
    ];
    const isClear = (px, py) => {
      for (const b of clearZones) {
        if (Math.abs(px - b.x) < b.hw && Math.abs(py - b.y) < b.hh) return false;
      }
      return true;
    };
    // Dense organic ivy coverage matching the domed silhouette in the historic photograph
    const blobs = [
      // Left wall blanket from ground up to 1st floor lintel
      [-5.15, 3.10, 0.95, 2.35, 30],
      // Left window surround & spandrel
      [-3.65, 3.35, 1.00, 0.85, 18],
      [-3.65, 6.05, 0.90, 0.45, 12],
      // Central iconic tall rounded ivy dome rising to y ≈ 6.5m around "COMMERCIAL HOTEL" signboard!
      [-1.80, 3.45, 1.28, 2.85, 56],
      [-1.80, 6.20, 1.05, 0.55, 18],
      // Center window surround & right edge framing the left pilaster of the hotel doorway!
      [0.05, 3.35, 1.00, 0.85, 18],
      [1.02, 2.85, 0.48, 2.35, 26],
      // Small potted climbing shrub beside the right side of the doorway (visible in photo!)
      [3.18, 0.72, 0.34, 0.52, 10]
    ];
    for (const [cx, cy, sx, sy, cnt] of blobs) {
      for (let i = 0; i < cnt; i++) {
        const lx = cx + (rand() - 0.5) * sx * 2;
        const ly = cy + (rand() - 0.5) * sy * 2;
        if (ly < 0.35 || lx < -w / 2 + 0.18 || lx > w / 2 - 0.25) continue;
        if (!isClear(lx, ly)) continue;
        const m = new THREE.Mesh(leafGeo, ivyMats[i % ivyMats.length]);
        const sc = 0.88 + rand() * 0.36;
        m.position.set(lx, ly, d / 2 + 0.14 + rand() * 0.16);
        m.scale.set(sc * 1.1, sc * 0.95, sc * 0.48);
        m.rotation.set((rand() - 0.5) * 0.55, (rand() - 0.5) * 0.80, (rand() - 0.5) * 0.55);
        markDetailNoShadow(m);
        g.add(m);
      }
    }
  }

  // Iconic dark painted "COMMERCIAL HOTEL" signboard nestled squarely inside the ivy between the left & center 1st-floor windows!
  const hotelSign = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.84, 0.08), mats.signCommercialHotel);
  hotelSign.position.set(-1.80, 5.08, d / 2 + 0.14);
  g.add(hotelSign);

  // Carved stone garden urn / planter sitting on the pavement at the foot of the ivy between the left & center ground windows!
  {
    const urnX = -1.80, urnZ = d / 2 + 0.44;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.34, 10), mats.stone);
    ped.position.set(urnX, 0.30, urnZ);
    g.add(ped);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.16, 0.36, 10), mats.stone);
    bowl.position.set(urnX, 0.62, urnZ);
    g.add(bowl);
    // Lush botanical geranium & trailing ivy arrangement spilling out of the carved stone garden urn!
    const urnPlants = createFlowerWindowBox({
      w: 0.44,
      h: 0.06,
      d: 0.42,
      boxMat: mats.gardenSoil,
      mats,
      seed: 619,
      palette: 'hotel'
    });
    urnPlants.position.set(urnX, 0.76, urnZ);
    g.add(urnPlants);
  }

  // Cast-iron rainwater downpipes on both left & right (Duke Street) corners
  for (const px of [-w / 2 + 0.22, w / 2 - 0.20]) {
    const pipe = createDownpipe(h-.12, mats, .125);
    pipe.position.set(px, 0, d / 2 + 0.08);
    g.add(pipe);
  }

  setShadow(g, true, true);
  return g;
}

// 3A. PRINCES RISBOROUGH POST OFFICE — Separate wider pale-cream building abutting flush against W. M. Harris on the left & Commercial Hotel on the right!
function buildBankLinkBuilding(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.bankLink.w; // 10.468m — full Post Office frontage!
  const d = SQUARE_BUILDINGS.bankLink.d; // 8.45m
  const h = 4.78; // Distinct slightly lower eaves & roof step-down from the Twin-Gabled Tudor / W. M. Harris roof (5.40m)!

  // Main pale cream/buff rendered 2-story Post Office block spanning 100% flush from W. M. Harris (left) to Commercial Hotel (right)
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.creamRender);
  body.position.set(0, h / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Subtle dark plinth course along the base of the rendered frontage
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.34, d + 0.04), mats.stone);
  plinth.position.set(0, 0.17, 0.01);
  g.add(plinth);

  // Vertical cast-iron rainwater downpipe along the left seam dividing W. M. Harris cleanly from the Post Office!
  addIronGutter(g,mats,[-w/2,h-.02,d/2+.21],[w/2,h-.02,d/2+.21]);
  const partyPipe = createDownpipe(h-.02, mats, .13);
  partyPipe.position.set(-w / 2 + 0.10, 0, d / 2 + 0.08);
  g.add(partyPipe);

  // Separate weathered clay-tile pitched roof (clearly stepping down below W. M. Harris's higher continuous Tudor roof!)
  // Ridge runs along frontage (X); brick gables close the left/right ends flush with the cream body.
  const poPitchH = 2.85;
  const roof = createGableRoof({
    width: d, length: w, pitchHeight: poPitchH,
    overhangX: 0.16, overhangZ: 0.02,
    mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  // Brick gable end walls closing both ends of the cream box flush with the pitched roof
  const poGableMat = mats.makeScaledBrick(mats.sets.brickWarm, 1.2, 1.2);
  for (const side of [-1, 1]) {
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-d / 2 - 0.02, 0);
    gableShape.lineTo(d / 2 + 0.02, 0);
    gableShape.lineTo(0, poPitchH + 0.06);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.30, bevelEnabled: false });
    gableGeo.translate(0, 0, -0.15);
    const gableWall = new THREE.Mesh(gableGeo, poGableMat);
    gableWall.position.set(side * (w / 2 - 0.02), h - 0.04, 0);
    gableWall.rotation.y = Math.PI / 2;
    gableWall.castShadow = true;
    gableWall.receiveShadow = true;
    g.add(gableWall);
  }

  // Slender tall 2-pot chimney stack tucked against the W. M. Harris party wall (exact match to archival close-up photo!):
  // Narrow across X (0.56m), broader front-to-back along Z (1.06m), crisp stepped corbelled brick head,
  // and 2 tall tapered cylindrical clay pots with flared top lips lined up front-to-back along Z!
  const poChimBaseY = h + poPitchH - 0.28;
  {
    const partyChim = new THREE.Group();
    const shaftW = 0.56;
    const shaftD = 1.06;
    const belowRoof = 1.05; // extends cleanly down through the front roof slope with zero gap
    const aboveBase = 2.65;
    const totalShaftH = belowRoof + aboveBase;

    const shaft = createBrickBox(shaftW, totalShaftH, shaftD, mats, 'brickChimney');
    shaft.position.y = (aboveBase - belowRoof) / 2;
    partyChim.add(shaft);

    // Crisp 4-course stepped corbelled brick crown & weathered flaunching cap (exact silhouette from photo!)
    const c1 = createBrickBox(shaftW + 0.12, 0.09, shaftD + 0.12, mats, 'brickChimney');
    c1.position.y = aboveBase + 0.045;
    partyChim.add(c1);

    const c2 = createBrickBox(shaftW + 0.22, 0.11, shaftD + 0.22, mats, 'brickChimney');
    c2.position.y = aboveBase + 0.145;
    partyChim.add(c2);

    const c3 = createBrickBox(shaftW + 0.12, 0.09, shaftD + 0.12, mats, 'brickChimney');
    c3.position.y = aboveBase + 0.245;
    partyChim.add(c3);

    const flaunch = new THREE.Mesh(new THREE.BoxGeometry(shaftW + 0.02, 0.10, shaftD + 0.02), mats.stone);
    flaunch.position.y = aboveBase + 0.34;
    partyChim.add(flaunch);

    // Two tall tapered cylindrical clay chimney pots aligned front-to-back along Z with crisp rolled rims
    const potMat = new THREE.MeshStandardMaterial({ color: '#c49674', roughness: 0.84, metalness: 0.02 });
    const potBaseY = aboveBase + 0.38;
    const potH = 0.96;
    for (const pz of [-0.26, 0.26]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.184, potH, 14), potMat);
      pot.position.set(0, potBaseY + potH / 2, pz);
      partyChim.add(pot);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.140, 0.022, 8, 16), potMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, potBaseY + potH - 0.015, pz);
      partyChim.add(rim);

      const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.05, 12), mats.ironDark);
      bore.position.set(0, potBaseY + potH - 0.02, pz);
      partyChim.add(bore);
    }

    partyChim.position.set(-w / 2 + 0.36, poChimBaseY, 0.36);
    g.add(partyChim);
  }

  // Tall 3-pot stack on the right (Commercial Hotel) end of the Post Office ridge —
  // align the three pot rims with the Wheatsheaf brick caps.
  const poTallShaftH = COMMERCIAL_HOTEL_CHIMNEY.topY - poChimBaseY - CHIMNEY_POT_TOP_EXTRA;
  const poTallChim = createChimneyStack({
    w: 1.18, d: 0.78, h: poTallShaftH, pots: 3, mats
  });
  poTallChim.position.set(w / 2 - 0.72, poChimBaseY, 0);
  g.add(poTallChim);

  // POST OFFICE SHALLOW CATSLIDE CLAY-TILED ROOF DORMERS (exact match to archival close-up photo!):
  // Triangular lead-flashed cheeks seated flush onto the main roof slope, shallow tiled catslide roof,
  // dark timber fascia & outer frame, side-by-side white 2×2 Yorkshire sliding sashes (left sash stepped proud!),
  // and parted white Edwardian lace curtains revealing the shadowed attic interior!
  {
    const mainHalfD = d / 2 + 0.16;
    const mainSlope = poPitchH / mainHalfD;
    const mainRoofY = (zPos) => h + poPitchH * (1 - zPos / mainHalfD) + 0.12;
    const leadMat = new THREE.MeshStandardMaterial({ color: '#5b5f63', roughness: 0.56, metalness: 0.34 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: '#8f897d', roughness: 0.86, metalness: 0.04 });
    const dormerRoofMat = mats.makeTiledMat(mats.sets.clayTile, 1.35, 1.55, 0.84, 0.011);

    // Procedural gathered sheer white Edwardian lace curtains parted cleanly at the center over dark shadowed attic!
    const curtCv = document.createElement('canvas');
    curtCv.width = 256;
    curtCv.height = 176;
    const cctx = curtCv.getContext('2d');
    // Dark shadowed attic room interior behind the parted curtains
    cctx.fillStyle = '#252320';
    cctx.fillRect(0, 0, 256, 176);
    // Soft ambient bounce near lower interior sill
    const ig = cctx.createLinearGradient(0, 0, 0, 176);
    ig.addColorStop(0, 'rgba(12,11,10,0.45)');
    ig.addColorStop(1, 'rgba(85,80,72,0.28)');
    cctx.fillStyle = ig;
    cctx.fillRect(0, 0, 256, 176);
    // Left & right gathered white lace curtain drapes curving smoothly apart in the middle (matching photo!)
    for (const side of [-1, 1]) {
      cctx.save();
      cctx.beginPath();
      if (side < 0) {
        cctx.moveTo(0, 0);
        cctx.lineTo(108, 0);
        cctx.bezierCurveTo(96, 52, 82, 92, 114, 132);
        cctx.lineTo(126, 176);
        cctx.lineTo(0, 176);
      } else {
        cctx.moveTo(256, 0);
        cctx.lineTo(148, 0);
        cctx.bezierCurveTo(160, 52, 174, 92, 142, 132);
        cctx.lineTo(130, 176);
        cctx.lineTo(256, 176);
      }
      cctx.closePath();
      cctx.fillStyle = 'rgba(232, 227, 214, 0.88)';
      cctx.fill();
      cctx.clip();
      // Subtle vertical pleated lace folds
      for (let fx = 0; fx < 256; fx += 9) {
        cctx.fillStyle = (fx % 18 === 0) ? 'rgba(130,124,114,0.22)' : 'rgba(255,253,248,0.26)';
        cctx.fillRect(fx, 0, 4, 176);
      }
      cctx.restore();
    }
    // Lower sheer lace sill valance spanning across the bottom of the window
    cctx.fillStyle = 'rgba(230, 225, 212, 0.62)';
    cctx.fillRect(0, 132, 256, 44);
    const curtTex = new THREE.CanvasTexture(curtCv);
    curtTex.colorSpace = THREE.SRGBColorSpace;
    const dormerCurtainMat = new THREE.MeshStandardMaterial({
      map: curtTex,
      roughness: 0.42,
      metalness: 0.14
    });

    const smW = 1.46;
    const dormH = 1.00;
    const frontZ = d / 2 - 0.88; // leaves several courses of clay tiles visible below the lead apron!
    const sillY = mainRoofY(frontZ) - 0.04;
    const eaveY = sillY + dormH;
    const catslideSlope = 0.24; // ~13.5° shallow catslide roof pitch
    const depthRun = (dormH - 0.04) / (mainSlope - catslideSlope);
    const backZ = Math.max(0.22, frontZ - depthRun);
    const backY = eaveY + catslideSlope * (frontZ - backZ);
    const roofLen = Math.hypot(frontZ - backZ + 0.16, (backY - eaveY) + catslideSlope * 0.16);
    const roofAngle = Math.atan2(backY - eaveY, frontZ - backZ);

    // Triangular dormer body extruded across smW so cheeks meet the main roof slope cleanly with zero overhang!
    const cheekShape = new THREE.Shape();
    cheekShape.moveTo(frontZ, sillY - 0.20);
    cheekShape.lineTo(frontZ, eaveY);
    cheekShape.lineTo(backZ - 0.12, backY + 0.02);
    cheekShape.lineTo(backZ - 0.12, mainRoofY(backZ - 0.12) - 0.20);
    cheekShape.closePath();
    const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, { depth: smW, bevelEnabled: false });
    cheekGeo.translate(0, 0, -smW / 2);
    cheekGeo.rotateY(-Math.PI / 2); // maps shape X->+Z, shape Y->+Y, extrude Z->X!

    for (const smX of [-2.35, 2.05]) {
      const dm = new THREE.Group();
      dm.position.set(smX, 0, 0);

      const cheekMesh = new THREE.Mesh(cheekGeo, cheekMat);
      cheekMesh.castShadow = true;
      cheekMesh.receiveShadow = true;
      dm.add(cheekMesh);

      // Shallow clay-tiled catslide dormer roof (11 mm tiles) overhanging front fascia & side cheeks
      const roofMidZ = (frontZ + 0.14 + backZ - 0.06) / 2;
      const roofMidY = (eaveY - catslideSlope * 0.14 + backY + catslideSlope * 0.06) / 2 + 0.008;
      const smRoof = new THREE.Mesh(new THREE.BoxGeometry(smW + 0.22, 0.011, roofLen + 0.08), dormerRoofMat);
      smRoof.position.set(0, roofMidY, roofMidZ);
      smRoof.rotation.x = roofAngle;
      smRoof.castShadow = true;
      smRoof.receiveShadow = true;
      dm.add(smRoof);

      // Dark painted timber front fascia board directly under the catslide eaves
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(smW + 0.14, 0.09, 0.05), mats.woodDark);
      fascia.position.set(0, eaveY - 0.02, frontZ + 0.07);
      dm.add(fascia);

      // Sloped lead flashing apron resting on the main clay roof tiles directly below the dormer sill (prominent in photo!)
      const apronRun = 0.28;
      const apronLen = Math.hypot(apronRun, apronRun * mainSlope);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(smW + 0.26, 0.025, apronLen), leadMat);
      apron.position.set(0, mainRoofY(frontZ + apronRun / 2) + 0.015, frontZ + apronRun / 2);
      apron.rotation.x = Math.atan(mainSlope);
      dm.add(apron);

      // Dark outer timber dormer window surround framing the pair of white sliding casement sashes
      const winW = 1.28;
      const winH = 0.84;
      const winCY = sillY + winH / 2 + 0.06;
      const winZ = frontZ + 0.01;
      const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(smW + 0.02, dormH, 0.04), mats.woodDark);
      outerFrame.position.set(0, sillY + dormH / 2, frontZ - 0.005);
      dm.add(outerFrame);

      // Recessed parted white lace curtains & shadowed interior backing
      const curtBacking = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.04, winH - 0.04), dormerCurtainMat);
      curtBacking.position.set(0, winCY, winZ + 0.012);
      dm.add(curtBacking);

      // Two side-by-side white 2×2-pane Yorkshire sliding sashes (left leaf stepped slightly proud, matching photo!)
      const leafW = winW / 2 + 0.018; // slight center overlap where left sliding sash passes over right sash
      const leafH = winH;
      const stileT = 0.052;
      const barT = 0.022;
      const buildDormerLeaf = (cx, zOff) => {
        const lf = new THREE.Group();
        lf.position.set(cx, winCY, winZ + zOff);
        // Outer white sash rails & stiles
        const topR = new THREE.Mesh(new THREE.BoxGeometry(leafW, stileT, 0.032), mats.whitePaint);
        topR.position.y = leafH / 2 - stileT / 2;
        lf.add(topR);
        const botR = new THREE.Mesh(new THREE.BoxGeometry(leafW, stileT, 0.032), mats.whitePaint);
        botR.position.y = -leafH / 2 + stileT / 2;
        lf.add(botR);
        for (const sx of [-1, 1]) {
          const st = new THREE.Mesh(new THREE.BoxGeometry(stileT, leafH, 0.032), mats.whitePaint);
          st.position.x = sx * (leafW / 2 - stileT / 2);
          lf.add(st);
        }
        // Fine 2×2 muntin cross dividing each leaf into 4 crisp panes
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(barT, leafH - stileT * 2, 0.024), mats.whitePaint);
        lf.add(vBar);
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(leafW - stileT * 2, barT, 0.024), mats.whitePaint);
        lf.add(hBar);
        return lf;
      };
      dm.add(buildDormerLeaf(-winW / 4 + 0.008, 0.056)); // Left sliding sash stepped slightly proud (front track!)
      dm.add(buildDormerLeaf( winW / 4 - 0.008, 0.032)); // Right sash on inner track

      // Timber dormer sill ledge above the lead apron
      const dSill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.14, 0.055, 0.11), mats.woodDark);
      dSill.position.set(0, sillY + 0.03, frontZ + 0.045);
      dm.add(dSill);

      g.add(dm);
    }
  }

  // POST OFFICE 1ST FLOOR: 3 crisp multi-pane white windows spanning the full wider facade
  const poUpperSpecs = [
    { x: -2.35, w: 1.38, h: 1.26 }, // directly above the Post Office bay window (archival photo 3)
    { x: 1.65, w: 1.32, h: 1.24 },  // center-right bay clear of the arched doorway crest
    { x: 4.10, w: 1.28, h: 1.22 }   // right bay peeking out between Market House & Commercial Hotel (archival photo 1!)
  ];
  for (const u of poUpperSpecs) {
    const uw = createWindow({ w: u.w, h: u.h, style: 'sash', lights: 2, mats, hasArchLintel: false });
    uw.position.set(u.x, 3.74, d / 2 + 0.02);
    g.add(uw);
  }

  // POST OFFICE GROUND FLOOR (matching archival photos 1 & 3!):
  // 1) Dark-framed white vitreous enamel "POST OFFICE / FOR / MONEY ORDER, SAVINGS BANK / PARCEL POST, TELEGRAPH / INSURANCE AND ANNUITY BUSINESS" sign + wall Post Box!
  {
    const pnG = new THREE.Group();
    pnG.position.set(-4.40, 2.66, d / 2 + 0.015);
    const innerW = 0.96;
    const innerH = 0.45; // exact 2.13:1 enamel plate proportions
    const frameT = 0.048;
    const frameD = 0.055;

    // Recessed white vitreous enamel sign plate
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), mats.signPostOfficeNotice);
    plate.position.z = 0.022;
    pnG.add(plate);
    const backBoard = new THREE.Mesh(new THREE.BoxGeometry(innerW + frameT * 2, innerH + frameT * 2, 0.020), mats.woodDark);
    backBoard.position.z = 0.010;
    pnG.add(backBoard);

    // 3D moulded dark outer frame rails projecting proudly around all 4 sides of the enamel plate!
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(innerW + frameT * 2, frameT, frameD), mats.woodDark);
    topRail.position.set(0, innerH / 2 + frameT / 2, frameD / 2);
    pnG.add(topRail);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(innerW + frameT * 2, frameT, frameD), mats.woodDark);
    botRail.position.set(0, -innerH / 2 - frameT / 2, frameD / 2);
    pnG.add(botRail);
    for (const side of [-1, 1]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(frameT, innerH, frameD), mats.woodDark);
      sideRail.position.set(side * (innerW / 2 + frameT / 2), 0, frameD / 2);
      pnG.add(sideRail);
    }
    g.add(pnG);
  }
  {
    const pb = new THREE.Group();
    pb.position.set(-4.64, 1.48, d / 2 + 0.025);
    const slotDarkMat = new THREE.MeshStandardMaterial({ color: '#050506', roughness: 0.95, metalness: 0.0 });
    // Cast-iron outer wall box surround (backplate + beveled top/bottom/side frame rails around the recessed aperture!)
    const pbBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.03), mats.ironDark);
    pb.add(pbBack);
    const pbTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.105, 0.065), mats.ironDark);
    pbTopRail.position.set(0, 0.132, 0.022);
    pb.add(pbTopRail);
    const pbBotRail = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.175, 0.065), mats.ironDark);
    pbBotRail.position.set(0, -0.098, 0.022);
    pb.add(pbBotRail);
    for (const side of [-1, 1]) {
      const pbSide = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.065), mats.ironDark);
      pbSide.position.set(side * 0.155, 0.038, 0.022);
      pb.add(pbSide);
    }
    // Real deep recessed horizontal letter-posting slot (0.225m wide x 0.048m high) + sloped rain hood lip above!
    const slotCavity = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.048, 0.025), slotDarkMat);
    slotCavity.position.set(0, 0.038, 0.024);
    pb.add(slotCavity);
    const slotHood = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.024, 0.06), mats.ironDark);
    slotHood.position.set(0, 0.072, 0.056);
    slotHood.rotation.x = 0.28;
    pb.add(slotHood);
    const slotLip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.014, 0.035), mats.bronzeBell);
    slotLip.position.set(0, 0.010, 0.052);
    pb.add(slotLip);
    // Small white enamel Royal Mail collection-times plate below the letter slot
    const collPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.085, 0.012), mats.whitePaint);
    collPlate.position.set(0, -0.098, 0.056);
    pb.add(collPlate);
    g.add(pb);
  }

  // 2) Narrower dark "PRINCES RISBOROUGH" signboard centered above the Post Office doorway,
  //    crowned by the curved semicircular wooden board with arched "POST OFFICE" lettering!
  const poDoorX = 0.20;
  const poFasciaW = 2.18;
  const poFascia = new THREE.Mesh(new THREE.BoxGeometry(poFasciaW, 0.36, 0.14), mats.signPostOfficeFascia);
  poFascia.position.set(poDoorX, 2.62, d / 2 + 0.10);
  g.add(poFascia);
  const poCornice = new THREE.Mesh(new THREE.BoxGeometry(poFasciaW + 0.14, 0.07, 0.20), mats.woodDark);
  poCornice.position.set(poDoorX, 2.83, d / 2 + 0.12);
  g.add(poCornice);

  // Curved semicircular wooden crest board with arched "POST OFFICE" painted lettering directly above the doorway sign!
  const crestR = 0.64;
  const crestScaleY = 0.85;
  const crestShape = new THREE.Shape();
  crestShape.absarc(0, 0, crestR, 0, Math.PI, false);
  crestShape.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, { depth: 0.11, bevelEnabled: false, curveSegments: 20 });
  const crest = new THREE.Mesh(crestGeo, mats.woodDark);
  crest.scale.set(1, crestScaleY, 1);
  crest.position.set(poDoorX, 2.85, d / 2 + 0.05);
  g.add(crest);
  const crestSign = new THREE.Mesh(
    new THREE.PlaneGeometry(crestR * 2, crestR * crestScaleY),
    mats.signPostOfficeCrest
  );
  crestSign.position.set(poDoorX, 2.85 + (crestR * crestScaleY) / 2, d / 2 + 0.165);
  g.add(crestSign);

  // 3) PROJECTING DARK CURVED POST OFFICE BOW WINDOW (curved multi-pane Georgian/Edwardian shop bow + curved "POST OFFICE" lettering!)
  {
    const bx = -2.35;
    const bw = 2.86;       // chord width across the wall
    const proj = 0.44;     // outward curved projection from front wall (+Z)
    const R = ((bw / 2) ** 2 + proj ** 2) / (2 * proj); // ~2.544m radius of curvature
    const alpha = Math.asin((bw / 2) / R);               // ~0.597 rad half-sweep
    const zCenter = d / 2 - (R - proj);                  // circle center behind front wall

    const bowDarkMat = new THREE.MeshStandardMaterial({
      color: '#1d1916',
      roughness: 0.56,
      metalness: 0.08
    });

    // Procedural OPAQUE reflective Edwardian window glass pane texture (deep slate-blue glass + diagonal sky reflection sheen!)
    const makeBowGlassTex = () => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      const gBg = ctx.createLinearGradient(0, 0, 128, 128);
      gBg.addColorStop(0, '#3a4f61');
      gBg.addColorStop(0.45, '#222f3c');
      gBg.addColorStop(0.75, '#2f4152');
      gBg.addColorStop(1, '#1c2630');
      ctx.fillStyle = gBg;
      ctx.fillRect(0, 0, 128, 128);
      // Bright diagonal sky reflection streaks across each opaque glass pane
      ctx.fillStyle = 'rgba(214, 232, 245, 0.32)';
      ctx.beginPath();
      ctx.moveTo(14, 0); ctx.lineTo(44, 0); ctx.lineTo(0, 56); ctx.lineTo(0, 26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(204, 224, 240, 0.18)';
      ctx.beginPath();
      ctx.moveTo(62, 0); ctx.lineTo(80, 0); ctx.lineTo(0, 102); ctx.lineTo(0, 82);
      ctx.closePath();
      ctx.fill();
      // Subtle putty-bevel border framing each individual pane
      ctx.strokeStyle = 'rgba(175, 182, 188, 0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, 124, 124);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    const bowPaneTex = makeBowGlassTex();

    // Helper: extrude a solid horizontal circular-segment bow slab from yBottom to yBottom + height
    const makeBowSlab = (rArc, height, yBottom, mat) => {
      const zBack = R - proj - 0.04; // tucked 4cm inside front wall so zero seam gap!
      const shape = new THREE.Shape();
      const segs = 24;
      const aSpan = Math.asin(Math.min(0.99, (bw / 2 + (rArc - R) * 0.5) / rArc));
      shape.moveTo(-rArc * Math.sin(aSpan), zBack);
      for (let i = 0; i <= segs; i++) {
        const a = -aSpan + (i / segs) * (2 * aSpan);
        shape.lineTo(rArc * Math.sin(a), rArc * Math.cos(a));
      }
      shape.lineTo(rArc * Math.sin(aSpan), zBack);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(bx, yBottom + height, zCenter);
      return mesh;
    };

    // Dark curved lower stallriser/apron, projecting curved sill & molded bow cornice hood
    g.add(makeBowSlab(R - 0.02, 0.78, 0.0, bowDarkMat));
    g.add(makeBowSlab(R + 0.055, 0.09, 0.76, bowDarkMat));
    g.add(makeBowSlab(R + 0.085, 0.12, 2.45, bowDarkMat));
    g.add(makeBowSlab(R + 0.04, 0.06, 2.55, bowDarkMat));

    const winH = 1.62;
    const winY = 1.65;

    // Warm dim Post Office shop interior & oak display shelf visible through the semi-transparent curved bow glass!
    const bowBack = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.04, winH), mats.windowInteriorBacking);
    bowBack.position.set(bx, winY, d / 2 + 0.012);
    g.add(bowBack);
    g.add(makeBowSlab(R - 0.06, 0.04, 0.86, mats.woodOak));
    const parcelMat = new THREE.MeshStandardMaterial({ color: '#b89464', roughness: 0.88 });
    for (const [px, pw, ph, pd, pz] of [
      [-0.78, 0.28, 0.18, 0.18, 0.16],
      [-0.42, 0.22, 0.24, 0.15, 0.22],
      [0.12, 0.30, 0.16, 0.18, 0.26],
      [0.64, 0.24, 0.22, 0.16, 0.18]
    ]) {
      const parcel = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), parcelMat);
      parcel.position.set(bx + px, 0.90 + ph / 2, d / 2 + pz);
      parcel.rotation.y = px * 0.35;
      g.add(parcel);
    }

    // 18 INDIVIDUAL SEMI-TRANSPARENT CURVED REFLECTIVE GLASS PANES (6 columns x 3 rows) seated cleanly inside the dark bow frame!
    const cols = 6;
    const rowYs = [0.87, 1.38, 1.92, 2.43];
    for (let r = 0; r < rowYs.length - 1; r++) {
      const pY0 = rowYs[r] + 0.012;
      const pY1 = rowYs[r + 1] - 0.012;
      const pH = pY1 - pY0;
      const pCy = (pY0 + pY1) / 2;
      for (let c = 0; c < cols; c++) {
        const a0 = -alpha + (c / cols) * (2 * alpha) + 0.006;
        const a1 = -alpha + ((c + 1) / cols) * (2 * alpha) - 0.006;
        const tintShift = ((r * 7 + c * 13) % 5) * 0.022;
        const paneMat = new THREE.MeshStandardMaterial({
          map: bowPaneTex,
          color: new THREE.Color('#c8e4f6').offsetHSL(0, 0, tintShift - 0.03),
          emissive: new THREE.Color('#ffaa44'),
          emissiveIntensity: 0.04,
          transparent: true,
          opacity: 0.46,
          roughness: 0.06,
          metalness: 0.26,
          depthWrite: false
        });
        const pane = new THREE.Mesh(
          new THREE.CylinderGeometry(R - 0.010, R - 0.010, pH, 5, 1, true, a0, a1 - a0),
          paneMat
        );
        pane.position.set(bx, pCy, zCenter);
        g.add(pane);
      }
    }

    // Dark vertical timber mullions curving around the bow (standing proudly outside the 18 glass panes!)
    for (let i = 0; i <= cols; i++) {
      const a = -alpha + (i / cols) * (2 * alpha);
      const isEdge = i === 0 || i === cols;
      const mW = isEdge ? 0.075 : 0.034;
      const mD = isEdge ? 0.075 : 0.044;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(mW, winH + 0.02, mD), bowDarkMat);
      mullion.position.set(bx + R * Math.sin(a), winY, zCenter + R * Math.cos(a));
      mullion.rotation.y = a;
      g.add(mullion);
    }

    // Dark curved horizontal glazing bars / transoms following the exact bow arc (framing all 3 rows of glass panes!)
    for (const barY of rowYs) {
      const arcPts = [];
      for (let i = 0; i <= 18; i++) {
        const a = -alpha + (i / 18) * (2 * alpha);
        arcPts.push(new THREE.Vector3(bx + (R + 0.008) * Math.sin(a), barY, zCenter + (R + 0.008) * Math.cos(a)));
      }
      const barCurve = new THREE.CatmullRomCurve3(arcPts);
      const isOuter = barY < 0.9 || barY > 2.4;
      const bar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 22, isOuter ? 0.024 : 0.015, 6, false), bowDarkMat);
      g.add(bar);
    }

    // Curved gold/cream "POST OFFICE" lettering hugging the middle of the curved bow window glass!
    const curvedSign = new THREE.Mesh(
      new THREE.CylinderGeometry(R + 0.026, R + 0.026, 0.42, 24, 1, true, -alpha * 0.80, 2 * alpha * 0.80),
      mats.signPostOfficeWindow
    );
    curvedSign.position.set(bx, 1.58, zCenter);
    g.add(curvedSign);
  }

  // 4) Recessed dark paneled Post Office entrance doorway directly under the arched crest
  const poDoor = createDoor({ w: 1.12, h: 2.38, mats, doorMat: mats.woodDark });
  poDoor.position.set(poDoorX, 0, d / 2 + 0.03);
  g.add(poDoor);

  // 5) Right-hand ground-floor windows visible through & beside the Market House arches (matches archival photo 1!)
  const poMidShopWin = createWindow({ w: 2.05, h: 1.56, style: 'sash', lights: 4, mats, hasArchLintel: false });
  poMidShopWin.position.set(2.35, 1.62, d / 2 + 0.03);
  g.add(poMidShopWin);
  const poRightWin = createWindow({ w: 1.28, h: 1.48, style: 'sash', lights: 2, mats, hasArchLintel: false });
  poRightWin.position.set(4.30, 1.60, d / 2 + 0.03);
  g.add(poRightWin);

  setShadow(g, true, true);
  return g;
}

// 3A-ii. AUTHENTIC EDWARDIAN TWO-WHEELED HORSE TRAP (English Dogcart / Country Gig for W. M. Harris "HORSES & TRAPS FOR HIRE")
function createHorseTrap(mats) {
  const g = new THREE.Group();

  const coachMahogany = new THREE.MeshStandardMaterial({
    color: '#3f2214',
    roughness: 0.42,
    metalness: 0.06
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#4f2018',
    roughness: 0.56,
    metalness: 0.04
  });
  const blackLacquer = new THREE.MeshStandardMaterial({
    color: '#181a1c',
    roughness: 0.34,
    metalness: 0.42
  });

  const wheelR = 0.64;
  const axleY = wheelR + 0.035; // 0.675m — outer iron tire touches y = 0.00m tangentially!

  // 1. TWO TALL SLENDER 12-SPOKE CARRIAGE WHEELS (classic high-wheeled English horse trap silhouette!)
  const makeTrapWheel = (side) => {
    const wg = new THREE.Group();
    const felloe = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.024, 8, 28), coachMahogany);
    wg.add(felloe);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(wheelR + 0.022, 0.013, 6, 28), mats.ironDark);
    wg.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.076, 0.18, 12), blackLacquer);
    hub.rotation.x = Math.PI / 2;
    wg.add(hub);
    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.055, 10), mats.bronzeBell);
    hubCap.rotation.x = Math.PI / 2;
    hubCap.position.z = side * 0.105;
    wg.add(hubCap);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, wheelR * 1.94, 6), mats.woodOak);
      spoke.rotation.z = a;
      wg.add(spoke);
    }
    wg.rotation.y = Math.PI / 2;
    return wg;
  };

  for (const side of [-1, 1]) {
    const wheel = makeTrapWheel(side);
    wheel.position.set(side * 0.66, axleY, 0);
    g.add(wheel);
  }

  // Horizontal steel axle + curved elliptical leaf springs supporting the chassis
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.38, 8), mats.ironDark);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, axleY, 0);
  g.add(axle);

  for (const side of [-1, 1]) {
    const sx = side * 0.50;
    for (const dir of [-1, 1]) {
      const springCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, axleY + 0.11, -0.36),
        new THREE.Vector3(sx, axleY + 0.11 + dir * 0.095, 0),
        new THREE.Vector3(sx, axleY + 0.11, 0.36)
      ]);
      const leaf = new THREE.Mesh(new THREE.TubeGeometry(springCurve, 12, 0.015, 6, false), mats.ironDark);
      g.add(leaf);
    }
  }

  // 2. COACHWORK BODY & SHAFTS (pivoted about the axle with natural unhitched forward resting pitch!)
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, axleY, 0);
  bodyPivot.rotation.x = 0.21; // Unhitched parked tilt so the ash shaft tips rest naturally just above ground!
  g.add(bodyPivot);

  // Chassis floorboard & oak side sills
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 1.28), coachMahogany);
  floor.position.set(0, 0.22, -0.02);
  bodyPivot.add(floor);

  for (const side of [-1, 1]) {
    // Varnished mahogany lower body side panel
    const sideLower = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 1.24), coachMahogany);
    sideLower.position.set(side * 0.47, 0.46, -0.02);
    bodyPivot.add(sideLower);

    // Classic slatted dogcart upper side trim & flared mudguard wing rail
    for (let s = 0; s < 3; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.036, 1.18), mats.woodOak);
      slat.position.set(side * 0.50, 0.36 + s * 0.11, -0.02);
      bodyPivot.add(slat);
    }
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 1.16), blackLacquer);
    wing.position.set(side * 0.54, 0.69, -0.02);
    wing.rotation.z = -side * 0.16;
    bodyPivot.add(wing);

    // Wrought-iron hanging passenger mounting step below each side sill
    const stepStem = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.34, 0.024), mats.ironDark);
    stepStem.position.set(side * 0.53, 0.04, 0.44);
    bodyPivot.add(stepStem);
    const stepPad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.15), mats.ironDark);
    stepPad.position.set(side * 0.56, -0.13, 0.44);
    bodyPivot.add(stepPad);
  }

  // Rear hinged drop tailboard with brass stays
  const tailboard = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.42, 0.05), coachMahogany);
  tailboard.position.set(0, 0.45, -0.64);
  tailboard.rotation.x = -0.08;
  bodyPivot.add(tailboard);
  for (const side of [-1, 1]) {
    const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 5), mats.bronzeBell);
    stay.position.set(side * 0.45, 0.58, -0.56);
    stay.rotation.x = 0.65;
    bodyPivot.add(stay);
  }

  // Elevated upholstered bench seat (dark tufted leather cushion + wooden spindle backrest + side rails)
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 0.46), coachMahogany);
  seatBase.position.set(0, 0.72, -0.06);
  bodyPivot.add(seatBase);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.42), leatherMat);
  cushion.position.set(0, 0.80, -0.05);
  bodyPivot.add(cushion);
  const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.08), leatherMat);
  backPad.position.set(0, 1.06, -0.26);
  backPad.rotation.x = -0.16;
  bodyPivot.add(backPad);
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.045, 0.05), coachMahogany);
  backRail.position.set(0, 1.19, -0.28);
  bodyPivot.add(backRail);
  for (let sp = -0.44; sp <= 0.441; sp += 0.11) {
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 6), mats.woodOak);
    spindle.position.set(sp, 0.95, -0.27);
    spindle.rotation.x = -0.16;
    bodyPivot.add(spindle);
  }
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.44), coachMahogany);
    arm.position.set(side * 0.49, 0.96, -0.07);
    bodyPivot.add(arm);
    const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6), mats.bronzeBell);
    armPost.position.set(side * 0.49, 0.84, 0.12);
    bodyPivot.add(armPost);
  }

  // Front patent-leather curved dashboard + brass rein rail + carriage whip!
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.58, 0.05), blackLacquer);
  dash.position.set(0, 0.54, 0.62);
  dash.rotation.x = 0.12;
  bodyPivot.add(dash);
  const reinRail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.94, 8), mats.bronzeBell);
  reinRail.rotation.z = Math.PI / 2;
  reinRail.position.set(0, 0.89, 0.66);
  bodyPivot.add(reinRail);
  for (const side of [-1, 1]) {
    const rPost = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 6), mats.bronzeBell);
    rPost.position.set(side * 0.44, 0.85, 0.65);
    bodyPivot.add(rPost);
  }
  // Slender angled driving whip resting in the right-hand brass whip socket
  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.013, 1.35, 6), mats.woodOak);
  whip.position.set(0.45, 1.18, 0.68);
  whip.rotation.z = -0.14;
  whip.rotation.x = 0.22;
  bodyPivot.add(whip);

  // Pair of black-and-brass Edwardian carriage side lamps flanking the dashboard!
  for (const side of [-1, 1]) {
    const lx = side * 0.56, ly = 0.78, lz = 0.58;
    const brk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.025), mats.ironDark);
    brk.position.set(side * 0.50, ly - 0.08, lz);
    bodyPivot.add(brk);
    const lampBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.11), blackLacquer);
    lampBody.position.set(lx, ly, lz);
    bodyPivot.add(lampBody);
    const lampGlass = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.10, 0.116), mats.lampGlowMat);
    lampGlass.position.set(lx, ly, lz);
    bodyPivot.add(lampGlass);
    const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.075, 4), mats.bronzeBell);
    lampCap.position.set(lx, ly + 0.11, lz);
    lampCap.rotation.y = Math.PI / 4;
    bodyPivot.add(lampCap);
    const lampTail = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.10, 8), mats.bronzeBell);
    lampTail.position.set(lx, ly - 0.12, lz);
    lampTail.rotation.x = Math.PI;
    bodyPivot.add(lampTail);
  }

  // Swingle-tree / whiffletree crossbar for attaching the horse's traces
  const whiffle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.84, 8), mats.woodOak);
  whiffle.rotation.z = Math.PI / 2;
  whiffle.position.set(0, 0.18, 0.84);
  bodyPivot.add(whiffle);
  const whifflePin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.10, 6), mats.ironDark);
  whifflePin.position.set(0, 0.20, 0.78);
  whifflePin.rotation.x = Math.PI / 2;
  bodyPivot.add(whifflePin);

  // 3. LONG STEAM-BENT ASH SHAFTS PROJECTING FORWARD FOR HITCHING A HORSE!
  for (const side of [-1, 1]) {
    const shaftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.45, 0.20, 0.36),
      new THREE.Vector3(side * 0.43, 0.14, 0.98),
      new THREE.Vector3(side * 0.39, 0.02, 1.66),
      new THREE.Vector3(side * 0.34, -0.14, 2.28)
    ]);
    const shaft = new THREE.Mesh(new THREE.TubeGeometry(shaftCurve, 18, 0.024, 8, false), mats.woodOak);
    bodyPivot.add(shaft);
    // Iron tug-stop ring & brass tip ferrule
    const tugStop = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 10), mats.ironDark);
    tugStop.position.set(side * 0.38, 0.00, 1.72);
    bodyPivot.add(tugStop);
    const tipCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.08, 8), mats.bronzeBell);
    tipCap.position.set(side * 0.34, -0.14, 2.29);
    tipCap.rotation.x = Math.PI / 2 + 0.26;
    bodyPivot.add(tipCap);
  }

  setShadow(g, true, true);
  return g;
}

// 3B. HISTORIC TWIN-GABLED TUDOR HOUSE + INTEGRATED W. M. HARRIS HARNESS MAKER TRAP ENTRANCE (ONE building & ONE continuous roof!)
function buildTwinGableTudorHouses(mats, animatedTrees = null) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.tudor.w; // 14.08m total: 11.20m Twin-Gabled Tudor House + 2.88m integrated W. M. Harris Trap Entrance!
  const d = SQUARE_BUILDINGS.tudor.d; // 7.39m
  const groundH = 2.75;
  const upperH = 2.65;
  const h = groundH + upperH; // 5.40m continuous eaves height across the entire building!

  // Left section (-w/2 .. archStart): Twin-Gabled Tudor House (scales cleanly to exact OSM width!)
  // Right 2.88m (archStart .. +w/2): Integrated W. M. Harris Horse & Trap Entrance (archW = 2.70, rightPier = 0.18m)
  const tudorW = w - 2.88;
  const tudorCx = -w / 2 + tudorW / 2;
  const archStart = -w / 2 + tudorW;
  const rightPierW = 0.18;
  const archW = w / 2 - archStart - rightPierW; // 2.70m
  const archX = archStart + archW / 2;
  const archH = 3.05;
  const tScale = tudorW / 11.20;

  const frontZ = d / 2;
  const groundFrontZ = frontZ - 0.18;

  // 1. GROUND FLOOR (Tudor section): Warm Buckinghamshire brick recessed slightly beneath the jettied Tudor 1st floor!
  const groundD = d - 0.18;
  const groundBody = createBrickBox(tudorW, groundH, groundD, mats, 'brickWarm');
  groundBody.position.set(tudorCx, groundH / 2, -0.09);
  groundBody.userData.isSquareCollider = true;
  g.add(groundBody);

  // 2. 1ST FLOOR (Tudor section): Authentic 45° Herringbone Brick Nogging with overhanging jetty beam!
  const upperBody = createBrickBox(tudorW, upperH, d, mats, 'herringboneBrick');
  upperBody.position.set(tudorCx, groundH + upperH / 2, 0);
  g.add(upperBody);

  // 2B. INTEGRATED W. M. HARRIS HORSE & TRAP ENTRANCE (right bay +4.16 .. +7.04, zero gap, continuous roof!)
  // Right narrow masonry party pier abutting flush against the Post Office's left wall
  const rightPier = createBrickBox(rightPierW, h, d, mats, 'brickWarm');
  rightPier.position.set(w / 2 - rightPierW / 2, h / 2, 0);
  rightPier.userData.isSquareCollider = true;
  g.add(rightPier);

  // Upper masonry bridge spanning over the open Horse & Trap entrance (y = archH .. h) cleanly underneath the continuous clay-tile roof
  const bridgeH = h - archH;
  const bridge = createBrickBox(archW, bridgeH, d, mats, 'brickWarm');
  bridge.position.set(archX, archH + bridgeH / 2, 0);
  g.add(bridge);

  // Open Horse & Trap passage interior: full-depth timber ceiling & joists, rear timber framing, & folded-open right wooden trap gate
  // (completely open straight through to the sunlit W. M. Harris rear coachyard!)
  const rearZ = -d / 2;
  const archCeil = new THREE.Mesh(new THREE.BoxGeometry(archW + 0.08, 0.16, d - 0.04), mats.woodDark);
  archCeil.position.set(archX, archH - 0.08, 0);
  g.add(archCeil);
  for (const jz of [-2.75, -0.95, 0.95, 2.75]) {
    const joist = new THREE.Mesh(new THREE.BoxGeometry(archW + 0.04, 0.14, 0.16), mats.woodDark);
    joist.position.set(archX, archH - 0.19, jz);
    g.add(joist);
  }
  // Folded-open right wooden trap gate resting neatly inside against the right archway jamb
  const openTrapGate = new THREE.Mesh(new THREE.BoxGeometry(0.10, archH - 0.20, 1.45), mats.woodOak);
  openTrapGate.position.set(archX + archW / 2 - 0.14, (archH - 0.20) / 2, frontZ - 0.95);
  g.add(openTrapGate);

  // Authentic Edwardian two-wheeled horse trap parked slightly left inside the W. M. Harris archway (seated cleanly on the draped cobbled passage floor!)
  const harrisTrap = createHorseTrap(mats);
  harrisTrap.position.set(archX - 0.36, 0.105, 1.05);
  harrisTrap.rotation.y = -0.05;
  g.add(harrisTrap);

  // Authentic brick-nogged timber-framed left interior passage wall (to the left of the horse trap) with a multi-pane cottage window!
  {
    const wallX = archStart + 0.025;
    const passLen = d - 0.24; // cleanly spans between front & rear archway jamb posts
    const brickInfillMat = mats.makeScaledBrick(mats.sets.brickWarm, 3.2, 1.45, 0.92);
    const plinthH = 0.44;

    // Continuous weathered red-brick infill panel along the left passage wall (no white plaster!)
    const brickInfill = new THREE.Mesh(new THREE.BoxGeometry(0.05, archH - 0.14, passLen), brickInfillMat);
    brickInfill.position.set(wallX, (archH - 0.14) / 2, 0);
    brickInfill.receiveShadow = true;
    g.add(brickInfill);

    // Exposed dark oak vertical & horizontal timber framing only (sill plate, mid-rail, upper wall plate, vertical studs & window lintel)
    const beamX = wallX + 0.035;
    for (const ry of [plinthH + 0.04, 1.34, archH - 0.20]) {
      const hBeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, passLen), mats.woodDark);
      hBeam.position.set(beamX, ry, 0);
      hBeam.castShadow = true;
      hBeam.receiveShadow = true;
      g.add(hBeam);
    }
    const studZs = [-3.46, -2.42, -1.36, -0.30, 0.54, 1.82, 2.70, 3.46];
    for (const sz of studZs) {
      const stud = new THREE.Mesh(new THREE.BoxGeometry(0.085, archH - plinthH - 0.16, 0.11), mats.woodDark);
      stud.position.set(beamX, plinthH + (archH - plinthH - 0.16) / 2, sz);
      stud.castShadow = true;
      stud.receiveShadow = true;
      g.add(stud);
    }
    // Window-head oak lintel beam spanning cleanly between the two framing posts (z = 0.54 .. 1.82)
    const winHead = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.10, 1.28), mats.woodDark);
    winHead.position.set(beamX, 2.43, 1.18);
    g.add(winHead);

    // Multi-pane 3-light cottage window mounted cleanly inside the brick-and-timber left wall right beside the horse trap!
    const passWin = createWindow({ w: 1.16, h: 1.00, style: 'sash', lights: 3, mats, hasArchLintel: false });
    passWin.position.set(beamX + 0.015, 1.89, 1.18);
    passWin.rotation.y = Math.PI / 2;
    g.add(passWin);
  }

  // Helper to place dark weathered oak structural timber beams cleanly on the facade
  const addTimber = (tx, ty, tz, bw, bh, bd = 0.09, rz = 0) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mats.woodDark);
    beam.position.set(tx, ty, tz);
    beam.rotation.z = rz;
    beam.castShadow = true;
    beam.receiveShadow = true;
    g.add(beam);
  };

  // Heavy dark oak archway jamb posts & lintel framing the W. M. Harris trap entrance + signboard (front & rear!)
  addTimber(archStart + 0.06, h / 2, frontZ - 0.01, 0.16, h, 0.20);
  addTimber(w / 2 - rightPierW + 0.04, h / 2, frontZ - 0.01, 0.16, h, 0.20);
  addTimber(archX, archH + 0.06, frontZ + 0.02, archW + 0.12, 0.14, 0.14);
  addTimber(archStart + 0.06, (archH + 0.12) / 2, rearZ + 0.01, 0.16, archH + 0.12, 0.20);
  addTimber(w / 2 - rightPierW + 0.04, (archH + 0.12) / 2, rearZ + 0.01, 0.16, archH + 0.12, 0.20);
  addTimber(archX, archH + 0.06, rearZ - 0.01, archW + 0.16, 0.16, 0.16);

  // ICONIC ARCH-BRACED VERTICAL-PLANK SIGNBOARD DIRECTLY ABOVE THE TRAP ENTRANCE (exact match to archival photo!):
  // "W.M.HARRIS." (bold curved arch) / "HARNESS MAKER" (straight) / "HORSES & TRAPS FOR HIRE." (deep smile curve)
  {
    const signW = archW - 0.08; // 2.62m inside jamb posts
    const signH = 1.82;         // ~1.44:1 ratio matching the tall plank signboard in the photo
    const signY = archH + 0.13 + signH / 2; // rests cleanly atop the lower arch lintel beam (3.18..5.00)
    const signMats = [
      mats.woodDark, mats.woodDark, mats.woodDark, mats.woodDark,
      mats.signHarnessMaker, mats.woodDark
    ];
    const signPanel = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.08), signMats);
    signPanel.position.set(archX, signY, frontZ + 0.03);
    g.add(signPanel);

    // Top horizontal dark timber transom beam capping the signboard cleanly beneath the eaves plate
    addTimber(archX, signY + signH / 2 + 0.07, frontZ + 0.04, archW + 0.14, 0.14, 0.16);

    // Pair of 3D diagonal timber corner braces framing the upper-left & upper-right corners of the arched lettering!
    const braceDx = signW * 0.24; // matches braceInsetX / W (~0.24)
    const braceDy = signH * 0.34; // matches braceDropY / H (~0.34)
    const braceLen = Math.hypot(braceDx, braceDy) + 0.08;
    const braceAng = Math.atan2(braceDy, braceDx);
    for (const side of [-1, 1]) {
      const bx = archX + side * (signW / 2 - braceDx / 2);
      const by = signY + signH / 2 - braceDy / 2;
      addTimber(bx, by, frontZ + 0.085, braceLen, 0.13, 0.09, -side * braceAng);
    }
  }

  // Horizontal oak jetty bressummer beam across the Tudor section (y = 2.75m) and ONE continuous upper wall plate across the ENTIRE building (y = 5.36m)!
  addTimber(tudorCx, groundH + 0.02, frontZ + 0.02, tudorW + 0.12, 0.22, 0.22);
  addTimber(0, h - 0.04, frontZ + 0.02, w + 0.10, 0.16, 0.14);

  // Small oak jetty brackets beneath the overhanging Tudor bressummer beam
  for (const off of [-5.36, -3.86, -1.51, 0, 1.49, 3.99, 5.39]) {
    addTimber(tudorCx + off * tScale, groundH - 0.16, groundFrontZ + 0.08, 0.12, 0.26, 0.18);
  }

  // Ground-floor vertical oak bay posts (Tudor section)
  for (const px of [-w / 2 + 0.09, tudorCx - 4.11 * tScale, tudorCx - 1.66 * tScale, tudorCx - 0.06 * tScale, tudorCx + 1.26 * tScale, tudorCx + 4.34 * tScale, archStart - 0.08]) {
    addTimber(px, groundH / 2, groundFrontZ + 0.03, 0.15, groundH, 0.09);
  }

  // 1st-floor close-studded vertical oak timber framing (classic Buckinghamshire Tudor vertical studs framing herringbone panels!)
  const studOffs = [
    -4.76, -4.01, -3.60, -1.96, -1.40,
    -0.92, -0.44, 0.04, 0.52, 1.00, 1.50,
    1.96, 3.60, 4.12, 4.84
  ];
  const studXs = [-w / 2 + 0.09, ...studOffs.map((o) => tudorCx + o * tScale), archStart - 0.08];
  for (const sx of studXs) {
    const isMajor = sx < -w / 2 + 0.25 || sx > archStart - 0.25 || Math.abs(sx - tudorCx) < 0.12 || Math.abs(Math.abs(sx - tudorCx) - 1.45 * tScale) < 0.15;
    addTimber(sx, groundH + upperH / 2, frontZ + 0.03, isMajor ? 0.15 : 0.11, upperH, 0.08);
  }
  // Horizontal mid-rails across the close-studded central valley bay between the twin gables
  addTimber(tudorCx, groundH + upperH * 0.44, frontZ + 0.03, 2.90 * tScale, 0.11, 0.08);
  addTimber(tudorCx, groundH + upperH * 0.80, frontZ + 0.03, 2.90 * tScale, 0.10, 0.08);

  // 3. ONE CONTINUOUS MAIN PITCHED CLAY-TILE ROOF running seamlessly from the far-left Tudor gable all the way over the W. M. Harris trap entrance!
  const mainRoof = createGableRoof({
    width: d, length: w, pitchHeight: 3.05,
    overhangZ: 0.04,
    mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
  });
  mainRoof.rotation.y = Math.PI / 2;
  mainRoof.position.y = h;
  g.add(mainRoof);

  // 3B. AUTHENTIC SMALL HERRINGBONE HALF-TIMBERED GABLE DORMER seated directly on the continuous roof slope above the W. M. Harris entrance!
  {
    const dmW = 2.64;
    const dmLen = 3.15;
    const dmBaseH = 0.62;
    const dmPitch = 1.65;
    const dmZ = frontZ - dmLen / 2 + 0.02;
    const dmY = h - 0.06;

    const dmBox = new THREE.Mesh(new THREE.BoxGeometry(dmW, dmBaseH, dmLen), mats.woodDark);
    dmBox.position.set(archX, dmY + dmBaseH / 2, dmZ);
    g.add(dmBox);

    const dmRoof = createGableRoof({
      width: dmW, length: dmLen, pitchHeight: dmPitch,
      overhangX: 0.16, overhangZ: 0.16,
      mats, roofSet: 'clayTile', gableBrickType: 'herringboneBrick', halfTimberGable: false
    });
    dmRoof.position.set(archX, dmY + dmBaseH, dmZ);
    g.add(dmRoof);

    const dmTie = new THREE.Mesh(new THREE.BoxGeometry(dmW + 0.08, 0.12, 0.09), mats.woodDark);
    dmTie.position.set(archX, dmY + dmBaseH, frontZ + 0.05);
    g.add(dmTie);
    const dmKing = new THREE.Mesh(new THREE.BoxGeometry(0.11, dmPitch - 0.08, 0.09), mats.woodDark);
    dmKing.position.set(archX, dmY + dmBaseH + (dmPitch - 0.08) / 2, frontZ + 0.05);
    g.add(dmKing);
    for (const sx of [-0.62, 0.62]) {
      const studH = dmPitch * (1 - Math.abs(sx) / (dmW / 2)) - 0.12;
      if (studH > 0.15) {
        const stud = new THREE.Mesh(new THREE.BoxGeometry(0.09, studH, 0.08), mats.woodDark);
        stud.position.set(archX + sx, dmY + dmBaseH + studH / 2, frontZ + 0.05);
        g.add(stud);
      }
    }
    const bargeLen = Math.hypot(dmW / 2 + 0.18, dmPitch);
    const bargeAng = Math.atan2(dmPitch, dmW / 2 + 0.18);
    for (const side of [-1, 1]) {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(bargeLen, 0.13, 0.09), mats.woodDark);
      barge.position.set(archX + side * ((dmW / 2 + 0.18) / 2), dmY + dmBaseH + dmPitch / 2 + 0.02, frontZ + 0.14);
      barge.rotation.z = -side * bargeAng;
      g.add(barge);
    }

    // Horizontal 5-pane white dormer window tucked cleanly across the base of the small herringbone gable dormer!
    const dmWin = createWindow({ w: 2.14, h: 0.52, style: 'sash', lights: 5, mats, hasArchLintel: false });
    dmWin.position.set(archX, dmY + dmBaseH * 0.48, frontZ + 0.02);
    g.add(dmWin);
  }

  // 4. ICONIC TWIN STEEP FRONT-FACING TUDOR GABLES (aligned FLUSH at z = d/2 across the left Tudor section!)
  const twinCenters = [tudorCx - 2.78 * tScale, tudorCx + 2.78 * tScale];
  const gWidth = 5.44 * tScale;
  const gPitch = 3.25;
  const crossLen = d * 0.74;
  for (let idx = 0; idx < twinCenters.length; idx++) {
    const gx = twinCenters[idx];
    const crossGable = createGableRoof({
      width: gWidth, length: crossLen, pitchHeight: gPitch,
      overhangX: 0.20, overhangZ: 0.22,
      mats, roofSet: 'clayTile', gableBrickType: 'herringboneBrick', halfTimberGable: false
    });
    crossGable.position.set(gx, h + 0.01, frontZ - crossLen / 2);
    g.add(crossGable);

    // Real 3D dark oak gable framing: collar beam, king-post, flanking vertical studs & dark carved verge bargeboards!
    const collarY = h + 1.62;
    const collarW = gWidth * (1 - 1.62 / gPitch) - 0.10;
    addTimber(gx, collarY, frontZ + 0.03, collarW, 0.11, 0.08);
    const kingH = gPitch - 1.68;
    addTimber(gx, collarY + kingH / 2, frontZ + 0.03, 0.12, kingH, 0.08);
    for (const offX of [-1.70, -1.02, 1.02, 1.70]) {
      const maxH = gPitch * (1 - Math.abs(offX) / (gWidth / 2)) - 0.10;
      if (maxH > 0.25) {
        addTimber(gx + offX, h + maxH / 2, frontZ + 0.03, 0.10, maxH, 0.08);
      }
    }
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
    atticWin.position.set(gx, h + 1.04, frontZ + 0.02);
    g.add(atticWin);

    // 1ST FLOOR GENEROUS 3-LIGHT CASEMENT WINDOW with lush botanical flower window box!
    const midWin = createWindow({ w: 1.60, h: 1.36, style: 'sash', lights: 3, mats, hasArchLintel: false });
    midWin.position.set(gx, groundH + 1.32, frontZ + 0.02);
    g.add(midWin);
    const midFlowerBox = createFlowerWindowBox({
      w: 1.52,
      h: 0.19,
      d: 0.22,
      boxMat: mats.woodDark,
      mats,
      seed: 910 + idx * 53,
      palette: 'cottage'
    });
    midFlowerBox.position.set(gx, groundH + 0.47, frontZ + 0.14);
    g.add(midFlowerBox);

    // GROUND FLOOR WIDE 3-LIGHT COTTAGE CASEMENT WINDOW with lush terracotta geranium & marigold flowerbox!
    const gwx = idx === 0 ? gx - 0.05 : gx + 0.46;
    const groundWin = createWindow({ w: 2.02, h: 1.28, style: 'sash', lights: 3, mats, hasArchLintel: false });
    groundWin.position.set(gwx, 1.48, groundFrontZ + 0.02);
    g.add(groundWin);
    const groundFlowerBox = createFlowerWindowBox({
      w: 1.92,
      h: 0.21,
      d: 0.24,
      boxMat: mats.terracotta,
      mats,
      seed: 1020 + idx * 67,
      palette: 'cottage'
    });
    groundFlowerBox.position.set(gwx, 0.65, groundFrontZ + 0.14);
    g.add(groundFlowerBox);

    // Charming white wooden saddler's display horse standing in W. M. Harris's right shop window (visible in archival photo!)
    if (idx === 1) {
      const mHorse = new THREE.Group();
      mHorse.position.set(gwx, 1.38, groundFrontZ + 0.055);
      const mhBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.05), mats.whitePaint);
      mHorse.add(mhBody);
      const mhNeck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.045), mats.whitePaint);
      mhNeck.position.set(0.14, 0.12, 0);
      mhNeck.rotation.z = -0.35;
      mHorse.add(mhNeck);
      const mhHead = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.045), mats.whitePaint);
      mhHead.position.set(0.21, 0.18, 0);
      mhHead.rotation.z = -0.25;
      mHorse.add(mhHead);
      for (const lx of [-0.12, -0.05, 0.06, 0.12]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.18, 0.035), mats.whitePaint);
        leg.position.set(lx, -0.14, 0);
        mHorse.add(leg);
      }
      g.add(mHorse);
    }
  }

  // 5. RECESSED PANELED COTTAGE DOORWAY WITH FLAT PROJECTING OAK HOOD CANOPY (center-right of Tudor section!)
  const doorX = tudorCx + 0.72; // -0.72
  {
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
  addIronGutter(g,mats,[-w/2,h-.02,frontZ+.33],[w/2,h-.02,frontZ+.33]);
  const downpipe = createDownpipe(h-.02, mats, .25);
  downpipe.position.set(tudorCx - 0.06, 0, frontZ + 0.08);
  g.add(downpipe);

  // 7. MONUMENTAL STEPPED TUDOR CENTRAL BRICK CHIMNEY STACK (broad corbelled Tudor crown between the twin gables!)
  {
    const cx = tudorCx - 0.14, cy = h + 1.95, cz = 0.10;
    const basePlinth = createBrickBox(1.68, 1.10, 1.08, mats, 'brickChimney');
    basePlinth.position.set(cx, cy + 0.55, cz);
    g.add(basePlinth);
    const shaft = createBrickBox(1.48, 2.75, 0.92, mats, 'brickChimney');
    shaft.position.set(cx, cy + 1.10 + 1.375, cz);
    g.add(shaft);
    for (const rx of [-0.52, 0, 0.52]) {
      const rib = createBrickBox(0.18, 2.55, 0.12, mats, 'brickChimney');
      rib.position.set(cx + rx, cy + 1.10 + 1.28, cz + 0.46);
      g.add(rib);
    }
    const c1 = createBrickBox(1.62, 0.16, 1.04, mats, 'brickChimney');
    c1.position.set(cx, cy + 3.72, cz);
    g.add(c1);
    const c2 = createBrickBox(1.76, 0.18, 1.16, mats, 'brickChimney');
    c2.position.set(cx, cy + 3.88, cz);
    g.add(c2);
    const c3 = createBrickBox(1.66, 0.14, 1.06, mats, 'brickChimney');
    c3.position.set(cx, cy + 4.02, cz);
    g.add(c3);
    openBrickFlue([shaft, c1, c2, c3], .98, .48, mats);
  }

  // 8. LOW WROUGHT-IRON FRONT RAILINGS WITH ENTRANCE GATE IN FRONT OF THE TUDOR HOUSE (stopping cleanly BEFORE the W. M. Harris trap opening!)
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
    const gateL = doorX - 0.56;
    const gateR = doorX + 0.58;
    const railEnd = archStart - 0.08; // +4.08 — cleanly clear of the W. M. Harris horse & trap opening!
    addIronRailingSpan(-w / 2 + 0.10, gateL);
    addIronRailingSpan(gateR, railEnd);
    for (const gpx of [-w / 2 + 0.10, gateL, gateR, railEnd]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, railH + 0.16, 0.07), mats.ironDark);
      post.position.set(gpx, (railH + 0.16) / 2, railZ);
      g.add(post);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), mats.ironDark);
      knob.position.set(gpx, railH + 0.18, railZ);
      g.add(knob);
    }
    addIronRailingSpan(gateL + 0.06, gateR - 0.06);
  }

  // 9. OPEN REAR COACHYARD & LIVERY YARD BEHIND W. M. HARRIS (walkable straight through the archway!)
  {
    const yard = new THREE.Group();

    // Rear elevation windows & back door on the Tudor house facing into the yard (x = +0.08 .. +4.16, z = rearZ)
    const rearDoor = createDoor({ w: 0.96, h: 2.08, mats, doorMat: mats.woodDark });
    rearDoor.rotation.y = Math.PI;
    rearDoor.position.set(1.20, 0, rearZ - 0.02);
    yard.add(rearDoor);
    const rearWinG = createWindow({ w: 1.32, h: 1.14, style: 'sash', lights: 2, mats, hasArchLintel: false });
    rearWinG.rotation.y = Math.PI;
    rearWinG.position.set(2.86, 1.48, rearZ - 0.02);
    yard.add(rearWinG);
    for (const rwx of [1.42, 3.12, archX]) {
      const rearWinU = createWindow({ w: 1.24, h: 1.12, style: 'sash', lights: 2, mats, hasArchLintel: false });
      rearWinU.rotation.y = Math.PI;
      rearWinU.position.set(rwx, groundH + 1.38, rearZ - 0.02);
      yard.add(rearWinU);
    }

    // Continuous terrain-draped Denner Hill cobblestone paving running through the W. M. Harris archway straight out
    // into the REAL 1897 OS coachyard on the SW side of the Cart Sheds & Stables (bounded SW by the Old Vicarage garden wall)!
    const house = SQUARE_BUILDINGS.tudor;
    const cosT = Math.cos(house.rotY), sinT = Math.sin(house.rotY);
    const toWT = (lx, lz) => [house.x + lx * cosT + lz * sinT, house.z - lx * sinT + lz * cosT];
    const tudorBaseY = getTerrainHeight(...toWT(0, house.d / 2));
    const localGroundY = (lx, lz) => {
      const [wx, wz] = toWT(lx, lz);
      return getTerrainHeight(wx, wz) - tudorBaseY;
    };
    const yardEdge = (key, i) => {
      const [x, z] = OSM_MARKET_REAR_POLYS[key].pts[i];
      const dx = x - house.x, dz = z - house.z;
      return [dx * cosT - dz * sinT, dx * sinT + dz * cosT];
    };

    // Exact 1897 OS building corners bounding the W. M. Harris coachyard (in tudor-local XZ):
    const retNE    = yardEdge('Harris stable return', 2); // NE corner of Harris stable return (meets Post Office boundary wall)
    const retNW    = yardEdge('Harris stable return', 1);
    const cartSW0  = yardEdge('harrisCartShed', 3);       // Near SE corner of Cart Shed SW (yard-facing) elevation
    const cartSW1  = yardEdge('harrisCartShed', 2);       // Far NW corner of Cart Shed / SE corner of Stables SW elevation
    const stabSW1  = yardEdge('harrisStables', 2);        // Far NW corner of Stables SW elevation
    const padNE    = yardEdge('Harris paddock shed', 2);  // NE corner of far NW paddock shed (opposite Stables NW corner)
    const padSW    = yardEdge('Harris paddock shed', 1);  // SW corner of far NW paddock shed (meets Old Vicarage garden wall)
    const stratNW  = yardEdge('stratfordsRear', 3);       // NW rear corner of Stratfords/Tudor wing (meets Old Vicarage garden wall)
    const stratMid = yardEdge('stratfordsRear', 2);
    const stratNE  = yardEdge('stratfordsRear', 1);

    // Terrain-draped cobbled yard mesh covering the real SW W. M. Harris coachyard (subdivided so cobbles hug the 0.8m slope cleanly!)
    {
      const yPoly = [
        [archStart + archW, rearZ],
        retNE, retNW, cartSW0, cartSW1, stabSW1,
        padNE, padSW, stratNW, stratMid, stratNE,
        [archStart, rearZ]
      ];
      // Point-in-polygon helper for clean subdivided draped grid clipped/projected onto the yard polygon
      const segs = 28, cols = 12;
      const zMinY = Math.min(...yPoly.map(p => p[1]));
      const zMaxY = rearZ;
      // Helper to find exact [xMin, xMax] inside yPoly at any slice z
      const sliceX = (z) => {
        const xs = [];
        for (let i = 0; i < yPoly.length; i++) {
          const [x0, z0] = yPoly[i];
          const [x1, z1] = yPoly[(i + 1) % yPoly.length];
          if ((z0 <= z && z1 > z) || (z1 <= z && z0 > z)) {
            xs.push(x0 + (z - z0) * (x1 - x0) / (z1 - z0));
          }
        }
        if (xs.length < 2) return [stratNW[0], cartSW0[0]];
        xs.sort((a, b) => a - b);
        return [xs[0], xs[xs.length - 1]];
      };
      const pos = [], uvs = [], idx = [];
      for (let iz = 0; iz <= segs; iz++) {
        const tz = iz / segs;
        const z = zMaxY + (zMinY - zMaxY) * tz;
        const zClamped = Math.max(zMinY + 0.05, Math.min(zMaxY - 0.05, z));
        const [xL, xR] = sliceX(zClamped);
        for (let ix = 0; ix <= cols; ix++) {
          const tx = ix / cols;
          const x = xL + (xR - xL) * tx;
          const gy = localGroundY(x, z) + 0.036;
          pos.push(x, gy, z);
          uvs.push(x * 0.34, z * 0.34);
        }
      }
      const stride = cols + 1;
      for (let iz = 0; iz < segs; iz++) {
        for (let ix = 0; ix < cols; ix++) {
          const a = iz * stride + ix;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          idx.push(a, b, d, a, d, c);
        }
      }
      const yardGeo = new THREE.BufferGeometry();
      yardGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      yardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      yardGeo.setIndex(idx);
      yardGeo.computeVertexNormals();

      const yardCobbleMat = mats.makeTiledMat(mats.sets.cobble, 1, 1, 0.84, 0.055).clone();
      yardCobbleMat.color = new THREE.Color('#d8ccb8');
      yardCobbleMat.polygonOffset = true;
      yardCobbleMat.polygonOffsetFactor = -4;
      yardCobbleMat.polygonOffsetUnits = -4;
      const yardFloor = new THREE.Mesh(yardGeo, yardCobbleMat);
      yardFloor.receiveShadow = true;
      yard.add(yardFloor);
    }

    // Terrain-draped dry sheltered cobbles inside the covered W. M. Harris horse & trap entrance
    // (draped strictly above real LiDAR terrain so wet marketGround never bleeds through when looking down!)
    {
      const pW = archW + 0.06;
      const pL = d + 0.16;
      const pGeo = new THREE.PlaneGeometry(pW, pL, 4, 12);
      pGeo.rotateX(-Math.PI / 2);
      const pPos = pGeo.attributes.position;
      for (let i = 0; i < pPos.count; i++) {
        const lx = pPos.getX(i) + archX;
        const lz = pPos.getZ(i) - 0.02;
        const localTerrY = localGroundY(lx, lz);
        pPos.setY(i, Math.max(0.032, localTerrY + 0.045));
      }
      pGeo.computeVertexNormals();

      const passCobbleMat = mats.makeTiledMat(mats.sets.cobble, 1.0, 2.75, 0.88, 0.065).clone();
      passCobbleMat.color = new THREE.Color('#cfc4b0');
      passCobbleMat.defines = { ...(passCobbleMat.defines || {}), SITE_SHELTERED: 1 };
      const passFloor = new THREE.Mesh(pGeo, passCobbleMat);
      passFloor.position.set(archX, 0, -0.02);
      passFloor.receiveShadow = true;
      yard.add(passFloor);
    }

    // Helper: terrain-following weathered warm-brick garden/yard boundary wall with limestone coping
    const addYardWall = (x0, z0, x1, z1, wallH = 2.15, thick = 0.30, steps = 1) => {
      const totalLen = Math.hypot(x1 - x0, z1 - z0);
      const segCount = Math.max(1, steps);
      for (let sIdx = 0; sIdx < segCount; sIdx++) {
        const t0 = sIdx / segCount, t1 = (sIdx + 1) / segCount;
        const ax = x0 + (x1 - x0) * t0, az = z0 + (z1 - z0) * t0;
        const bx = x0 + (x1 - x0) * t1, bz = z0 + (z1 - z0) * t1;
        const len = totalLen / segCount;
        const ang = Math.atan2(-(bz - az), bx - ax);
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        const baseY = localGroundY(mx, mz);
        const skirt = 1.05;
        const wall = createBrickBox(len + 0.04, wallH + skirt, thick, mats, 'brickWarm');
        wall.position.set(mx, baseY + (wallH - skirt) / 2, mz);
        wall.rotation.y = ang;
        wall.userData.isSquareCollider = true;
        yard.add(wall);

        const coping = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.11, thick + 0.08), mats.stone);
        coping.position.set(mx, baseY + wallH + 0.055, mz);
        coping.rotation.y = ang;
        yard.add(coping);
      }
    };

    // Exact 1897 OS garden & yard boundary walls:
    // 1. Long straight SW boundary wall dividing W. M. Harris coachyard from the Old Vicarage rear garden (stratfordsRear NW -> Harris paddock shed SW)
    addYardWall(stratNW[0], stratNW[1], padSW[0], padSW[1], 2.10, 0.30, 5);
    // 2. Short NE party wall on the RIGHT as you step out of W. M. Harris entrance (separating W. M. Harris passage from the Post Office yard)
    addYardWall(archStart + archW, rearZ, retNE[0], retNE[1], 2.20, 0.30, 1);

    // 3. Far NW paddock carriage gate & brick piers closing the 1897 OS opening between Harris paddock shed (NE corner) and harrisStables (NW corner)
    {
      const gx0 = padNE[0], gz0 = padNE[1];
      const gx1 = stabSW1[0], gz1 = stabSW1[1];
      const gdx = gx1 - gx0, gdz = gz1 - gz0;
      const gLen = Math.hypot(gdx, gdz);
      const gAng = Math.atan2(-gdz, gdx);
      const gMidX = (gx0 + gx1) / 2, gMidZ = (gz0 + gz1) / 2;
      const gBaseY = localGroundY(gMidX, gMidZ);
      const gateOpenW = Math.min(2.6, gLen - 0.9);
      const wingFrac = Math.max(0.05, (gLen - gateOpenW) / (2 * gLen));
      if (wingFrac > 0.06) {
        addYardWall(gx0, gz0, gx0 + gdx * wingFrac, gz0 + gdz * wingFrac, 2.10, 0.30, 1);
        addYardWall(gx1 - gdx * wingFrac, gz1 - gdz * wingFrac, gx1, gz1, 2.10, 0.30, 1);
      }
      for (const frac of [wingFrac, 1 - wingFrac]) {
        const px = gx0 + gdx * frac, pz = gz0 + gdz * frac;
        const pY = localGroundY(px, pz);
        const pier = createBrickBox(0.42, 2.38 + 0.95, 0.42, mats, 'brickWarm');
        pier.position.set(px, pY + (2.38 - 0.95) / 2, pz);
        pier.rotation.y = gAng;
        pier.userData.isSquareCollider = true;
        yard.add(pier);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.12, 0.50), mats.stone);
        cap.position.set(px, pY + 2.44, pz);
        cap.rotation.y = gAng;
        yard.add(cap);
      }
      const backGate = new THREE.Mesh(new THREE.BoxGeometry(gateOpenW - 0.16, 1.92, 0.09), mats.woodOak);
      backGate.position.set(gMidX, gBaseY + 0.98, gMidZ);
      backGate.rotation.y = gAng;
      backGate.userData.isSquareCollider = true;
      yard.add(backGate);
      for (const gy of [0.42, 1.56]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(gateOpenW - 0.30, 0.06, 0.12), mats.ironDark);
        strap.position.set(gMidX, gBaseY + gy, gMidZ);
        strap.rotation.y = gAng;
        yard.add(strap);
      }
    }

    // Yard-facing (SW) vector along harrisCartShed (cartSW0 -> cartSW1) & harrisStables (cartSW1 -> stabSW1)
    const cartDx = cartSW1[0] - cartSW0[0], cartDz = cartSW1[1] - cartSW0[1];
    const cartLen = Math.hypot(cartDx, cartDz) || 1;
    // Outward SW normal into the open W. M. Harris coachyard (local -X direction!)
    const cartNx = cartDz / cartLen, cartNz = -cartDx / cartLen;
    const cartYaw = Math.atan2(cartDx, cartDz);

    // Pair of oak feed/water casks & spare spoked carriage wheel neatly tucked on the SW (W. M. Harris yard) side beside the Cart Shed!
    for (const [tAlong, outDist, bh] of [[0.03, 0.55, 0.82], [0.08, 0.52, 0.72]]) {
      const bx = cartSW0[0] + cartDx * tAlong + cartNx * outDist;
      const bz = cartSW0[1] + cartDz * tAlong + cartNz * outDist;
      const by = localGroundY(bx, bz);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, bh, 12), mats.woodOak);
      barrel.position.set(bx, by + bh / 2, bz);
      yard.add(barrel);
      for (const hy of [0.16, bh - 0.16]) {
        const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.04, 12), mats.ironDark);
        hoop.position.set(bx, by + hy, bz);
        yard.add(hoop);
      }
    }
    {
      const spareWheel = new THREE.Group();
      const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 8, 22), mats.woodOak);
      spareWheel.add(swRim);
      const swTire = new THREE.Mesh(new THREE.TorusGeometry(0.585, 0.014, 6, 22), mats.ironDark);
      spareWheel.add(swTire);
      const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 10), mats.woodDark);
      swHub.rotation.x = Math.PI / 2;
      spareWheel.add(swHub);
      for (let sp = 0; sp < 10; sp++) {
        const ang = (sp / 10) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 1.08, 6), mats.woodOak);
        spoke.rotation.z = ang;
        spareWheel.add(spoke);
      }
      // Leaning cleanly on the SW yard wall right beside the near corner of the Cart Sheds!
      const wx = cartSW0[0] + cartDx * 0.15 + cartNx * 0.26;
      const wz = cartSW0[1] + cartDz * 0.15 + cartNz * 0.26;
      const wy = localGroundY(wx, wz);
      spareWheel.position.set(wx, wy + 0.57, wz);
      spareWheel.rotation.order = 'YXZ';
      spareWheel.rotation.y = Math.atan2(cartNx, cartNz);
      spareWheel.rotation.x = -0.14;
      yard.add(spareWheel);
    }

    // Carved hollow bevelled stone horse watering trough & cast-iron yard hand pump on the SW (W. M. Harris yard) side beside the Stables!
    {
      const stabDx = stabSW1[0] - cartSW1[0], stabDz = stabSW1[1] - cartSW1[1];
      const stabLen = Math.hypot(stabDx, stabDz) || 1;
      const stabNx = stabDz / stabLen, stabNz = -stabDx / stabLen;
      const troughGroup = new THREE.Group();
      // Placed neatly on the cobbled apron right beside the junction of Cart Sheds & Stables on the SW yard side
      const tx = cartSW1[0] + stabDx * 0.05 + stabNx * 0.72;
      const tz = cartSW1[1] + stabDz * 0.05 + stabNz * 0.72;
      const ty = localGroundY(tx, tz);
      troughGroup.position.set(tx, ty + 0.02, tz);
      troughGroup.rotation.y = Math.atan2(stabDx, stabDz);

      const basin = (x, z, r) => {
        const shape = new THREE.Shape();
        shape.moveTo(x - r, z);
        shape.lineTo(-x + r, z).quadraticCurveTo(-x, z, -x, z - r);
        shape.lineTo(-x, -z + r).quadraticCurveTo(-x, -z, -x + r, -z);
        shape.lineTo(x - r, -z).quadraticCurveTo(x, -z, x, -z + r);
        shape.lineTo(x, z - r).quadraticCurveTo(x, z, x - r, z);
        return shape;
      };
      const rim = basin(0.41, 0.66, 0.065);
      const hollow = basin(0.345, 0.595, 0.09);
      rim.holes.push(hollow);

      const stoneMat = mats.stone.clone();
      stoneMat.color.set('#a99e8c');
      const trough = new THREE.Mesh(new THREE.ExtrudeGeometry(rim, {
        depth: 0.42, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 4
      }), stoneMat);
      trough.rotation.x = -Math.PI / 2;
      trough.position.set(0, 0.01, 0);

      const water = new THREE.Mesh(
        new THREE.ShapeGeometry(hollow, 4),
        new THREE.MeshStandardMaterial({
          color: '#334541', roughness: 0.115, metalness: 0.1,
          defines: { SITE_WATER: 1 }
        })
      );
      water.position.z = 0.35;
      trough.add(water);
      troughGroup.add(trough);

      // Detailed cast-iron yard hand pump standing cleanly at the south end of the trough, pouring into the basin
      const pump = new THREE.Group();
      pump.position.set(0, 0, -0.82);
      pump.rotation.y = Math.PI / 2; // local -X spout aims along +Z straight over the stone basin!
      const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.25, 16), mats.ironDark);
      pCol.position.y = 0.62;
      pump.add(pCol);
      for (const [radius, y, height] of [[0.18, 0.04, 0.08], [0.15, 0.13, 0.04], [0.134, 0.92, 0.10], [0.14, 1.23, 0.05]]) {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 16), mats.ironDark);
        collar.position.y = y;
        pump.add(collar);
      }
      const spoutPath = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 0.92, 0), new THREE.Vector3(-0.35, 0.92, 0),
        new THREE.Vector3(-0.41, 0.89, 0), new THREE.Vector3(-0.43, 0.80, 0)
      ]);
      const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutPath, 12, 0.04, 10), mats.ironDark);
      pump.add(spout);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.021, 0.72, 10), mats.ironDark);
      handle.rotation.z = 0.57;
      handle.position.set(0.28, 0.86, 0);
      pump.add(handle);
      troughGroup.add(pump);

      setShadow(troughGroup, true, true);
      yard.add(troughGroup);
    }

    // Leafy sunlit orchard tree in Plot 562 just beyond the far NW paddock gate of W. M. Harris yard
    const yardTree = createChilternTree(mats, 9.6, 419);
    yardTree.position.set(10.6, localGroundY(10.6, -64.4), -64.4);
    yard.add(yardTree);
    if (animatedTrees && yardTree.userData.canopy) {
      animatedTrees.push(yardTree);
    }

    g.add(yard);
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
    markDetailNoShadow(m);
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
    markDetailNoShadow(m);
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
  // (moves back together with the stepped-back Old Vicarage house!)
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

  // Neat flat-topped dark clipped English privet hedge right along the stepped-back front garden edge (NO white picket fence!)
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

  // Return clipped hedge neatly hugging the front-right side corner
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

// 4B. PALE RENDERED 2.5-STORY FRONT-GABLED HOUSE IMMEDIATELY SW OF THE OLD VICARAGE (Radhuni right corner with "CHURCH STREET" plaque!)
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
  gTriMesh.userData.isWindowWall = true;
  g.add(gTriMesh);

  // Classic white-and-black "CHURCH STREET" enamel street nameplate mounted at 1st-floor corner height above the creeper
  const streetSign = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.26, 0.04), mats.signChurchStreet);
  streetSign.position.set(-w / 2 + 0.62, 4.12, d / 2 + 0.03);
  g.add(streetSign);

  // Lush dark-green climbing creeper growing up the wall to the left of the ground-floor window
  // (thick bushy mass from pavement up past the window head, sending slender tendrils above the string course)
  {
    const creeper = new THREE.Group();
    let cs = 19053;
    const cRand = () => {
      cs = (cs * 1664525 + 1013904223) >>> 0;
      return cs / 4294967296;
    };
    const cz = d / 2 + 0.04;
    const leafGeo = getSharedLeafClusterGeo();
    const leafMats = [mats.foliageDark, mats.hedgeLeafDark, mats.foliageMid, mats.hedgeLeafMid];

    const addFrond = (fx, fy, fz, scale, tone) => {
      // Keep the centered ground-floor and 1st-floor sash glazing crisp and clear
      if (fx > -0.68 && fy > 0.82 && fy < 2.60) return;
      if (fx > -0.68 && fy > 3.48) return;
      const m = new THREE.Mesh(leafGeo, leafMats[tone % leafMats.length]);
      m.position.set(fx, fy, fz);
      m.scale.set(
        scale * (0.90 + cRand() * 0.42),
        scale * (0.85 + cRand() * 0.36),
        scale * (0.48 + cRand() * 0.22)
      );
      m.rotation.set((cRand() - 0.5) * 0.52, (cRand() - 0.5) * 0.78, (cRand() - 0.5) * 0.56);
      markDetailNoShadow(m);
      creeper.add(m);
    };

    // Woody main stems & rising upper tendrils matching the archival Church Street photograph
    const stems = [
      // Left outer mass bulging toward Parrott Hall Cottages seam at mid height
      { r: 0.046, dense: true, pts: [
        [-2.12, -0.05, cz + 0.04], [-2.18, 0.75, cz + 0.08], [-2.26, 1.65, cz + 0.11],
        [-2.34, 2.38, cz + 0.10], [-2.22, 2.75, cz + 0.07]
      ] },
      // Left-center shoot climbing above the stone string course
      { r: 0.044, dense: true, pts: [
        [-1.82, -0.05, cz + 0.05], [-1.88, 0.90, cz + 0.10], [-1.80, 1.95, cz + 0.11],
        [-1.82, 2.85, cz + 0.07], [-1.96, 3.38, cz + 0.04]
      ] },
      // Central tall stem with bushy core and tallest tendril angling slightly right above the string course
      { r: 0.050, dense: true, pts: [
        [-1.48, -0.05, cz + 0.06], [-1.52, 0.95, cz + 0.12], [-1.55, 2.05, cz + 0.12],
        [-1.50, 2.95, cz + 0.08], [-1.42, 3.42, cz + 0.05], [-1.22, 3.78, cz + 0.03]
      ] },
      // Mid-right stem rising straight past the string course
      { r: 0.042, dense: true, pts: [
        [-1.16, -0.05, cz + 0.05], [-1.14, 0.85, cz + 0.11], [-1.22, 1.85, cz + 0.11],
        [-1.24, 2.85, cz + 0.07], [-1.58, 3.55, cz + 0.04]
      ] },
      // Right edge hugging beside the ground-floor window & sending an angled shoot up toward the window head
      { r: 0.038, dense: true, pts: [
        [-0.90, -0.05, cz + 0.05], [-0.88, 0.85, cz + 0.09], [-0.94, 1.75, cz + 0.10],
        [-0.92, 2.45, cz + 0.08], [-0.76, 2.96, cz + 0.05]
      ] }
    ];

    stems.forEach((st, sIdx) => {
      const curve = new THREE.CatmullRomCurve3(st.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, st.r, 6, false), mats.treeBark);
      tube.castShadow = true;
      tube.receiveShadow = true;
      creeper.add(tube);

      const samples = 24;
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const pt = curve.getPoint(t);
        const aboveBand = pt.y > 2.86;
        // Thick bushy foliage below the string course; slender tapering shoots above it
        const baseScale = aboveBand
          ? Math.max(0.28, 0.62 - (pt.y - 2.86) * 0.36)
          : (0.78 + cRand() * 0.32);
        const spreadX = aboveBand ? 0.14 : 0.38;
        const spreadY = aboveBand ? 0.12 : 0.24;
        const depthOut = aboveBand ? 0.04 + cRand() * 0.05 : 0.10 + cRand() * 0.15;
        addFrond(
          pt.x + (cRand() - 0.5) * spreadX,
          pt.y + (cRand() - 0.5) * spreadY,
          pt.z + depthOut,
          baseScale,
          i + sIdx
        );
        if (!aboveBand) {
          // Second dense backing layer so no bare pale render pokes through the main bush body
          addFrond(
            pt.x + (cRand() - 0.5) * 0.44,
            pt.y + (cRand() - 0.5) * 0.26,
            pt.z + 0.05 + cRand() * 0.10,
            0.76 + cRand() * 0.28,
            i + sIdx + 2
          );
        }
      }
    });

    // Extra dense filler foliage across the lower-left plinth & mid-wall mass (matching the solid silhouette in the photo)
    for (let row = 0; row < 10; row++) {
      const fy = 0.18 + row * 0.27;
      const xMin = fy > 1.65 ? -2.38 : -2.14;
      const xMax = -0.84;
      const cols = 4;
      for (let col = 0; col <= cols; col++) {
        const fx = xMin + (col / cols) * (xMax - xMin) + (cRand() - 0.5) * 0.16;
        addFrond(fx, fy + (cRand() - 0.5) * 0.12, cz + 0.08 + cRand() * 0.14, 0.72 + cRand() * 0.28, row * 3 + col);
      }
    }

    g.add(creeper);
  }

  // Three vertically stacked tall white Georgian sash windows centered horizontally (ground, 1st floor, attic gable)
  const gw = createWindow({ w: 1.16, h: 1.65, style: 'sash', mats });
  gw.position.set(0, 1.72, d / 2 + 0.02);
  g.add(gw);

  const mw = createWindow({ w: 1.16, h: 1.62, style: 'sash', mats });
  mw.position.set(0, 4.35, d / 2 + 0.02);
  g.add(mw);

  const aw = createWindow({ w: 1.02, h: 1.18, style: 'sash', mats });
  aw.position.set(0, h + 1.12, d / 2 + 0.03);
  g.add(aw);

  // Side entrance door right next to The Old Vicarage (clear of centered ground-floor window sill)
  const door = createDoor({ w: 1.02, h: 2.22, mats, doorMat: mats.woodDark });
  door.position.set(1.54, 0, d / 2 + 0.03);
  g.add(door);

  const chim = createChimneyStack({ w: 0.92, d: 0.68, h: 2.0, pots: 2, mats });
  chim.position.set(-w / 2 + 0.85, h + 1.9, -0.8);
  g.add(chim);

  setShadow(g, true, true);
  return g;
}

// 4C. The Old Library / Radhuni, Church Street. A pair of brick cottages
// adjoins the jettied timber-framed range at the west end.
function buildRadhuniCottages(mats) {
  const g = new THREE.Group();
  const cfg = SQUARE_BUILDINGS.radhuniCott;
  const { w: totalWidth, d, extension } = cfg;
  // Keep the existing jetty, dormers and eastern gable in their surveyed frame.
  const w = totalWidth - extension;
  const westX = -w / 2 - extension;
  const groundH = 2.58;
  const upperH = 1.66; // low overhanging medieval jettied 1st floor beneath steep sweeping clay-tile roof
  const h = groundH + upperH; // 4.24m eaves
  const jettyOut = 0.50;
  const frontZ = d / 2;
  const groundFrontZ = frontZ - jettyOut;
  const jettyStart = -4.70;
  const wallFooting = 0.40; // extend ground-floor brickwork below local y = 0 on the downhill west end

  // Exact local Church Street ground height relative to seatBuildingOnTerrain's baseY (= front-center height)
  const rotCos = Math.cos(cfg.rotY), rotSin = Math.sin(cfg.rotY);
  const toWorld = (lx, lz) => [cfg.x + lx * rotCos + lz * rotSin, cfg.z - lx * rotSin + lz * rotCos];
  const [frontWx, frontWz] = toWorld(0, d / 2);
  const baseY = getTerrainHeight(frontWx, frontWz);
  const localGroundY = (gx, gz) => {
    const [wx, wz] = toWorld(gx + extension / 2, gz);
    return getTerrainHeight(wx, wz) - baseY;
  };

  // Pale whitewashed brick material (for the jettied 1st-floor brick-nogged panels & limewashed left ground section!)
  const whitewashBrickMat = mats.makeScaledBrick(mats.sets.brickSilverGrey, 6.2, 1.1, 0.92).clone();
  whitewashBrickMat.userData.finish = 'brickLimewash';
  whitewashBrickMat.color = new THREE.Color('#e3ddd0');
  const weatheredBrickMat = mats.makeScaledBrick(mats.sets.brickBrewery, 4.2, 1.6, 0.92).clone();
  weatheredBrickMat.color = new THREE.Color('#9c8676');

  // Both brick cottages have a flush, unpainted frontage under the shared hip.
  const leftEndW = jettyStart - westX;
  const endBrick = mats.makeScaledBrick(mats.sets.brickWarm, leftEndW / 2.2, (h + wallFooting) / 2.2, 0.92);
  const leftEndBox = new THREE.Mesh(new THREE.BoxGeometry(leftEndW, h + wallFooting, d - jettyOut), endBrick);
  leftEndBox.position.set(westX + leftEndW / 2, (h - wallFooting) / 2, -jettyOut / 2);
  leftEndBox.castShadow = true;
  leftEndBox.receiveShadow = true;
  leftEndBox.userData.isSquareCollider = true;
  g.add(leftEndBox);
  // Close the front eaves cleanly under the hipped left roof slope (chamfered on the -X corner so zero roof poke-through!)
  {
    const eavesShape = new THREE.Shape();
    eavesShape.moveTo(westX, h - 0.04);
    eavesShape.lineTo(jettyStart, h - 0.04);
    eavesShape.lineTo(jettyStart, h + 0.50);
    eavesShape.lineTo(westX + 0.55, h + 0.50);
    eavesShape.lineTo(westX, h + 0.04);
    eavesShape.closePath();
    const eavesGeo = new THREE.ExtrudeGeometry(eavesShape, { depth: 0.48, bevelEnabled: false });
    const leftEndEavesWall = new THREE.Mesh(eavesGeo, endBrick);
    leftEndEavesWall.position.set(0, 0, groundFrontZ - 0.48);
    leftEndEavesWall.castShadow = true;
    leftEndEavesWall.receiveShadow = true;
    g.add(leftEndEavesWall);
  }
  const leftEndSoffit = new THREE.Mesh(new THREE.BoxGeometry(leftEndW, 0.06, jettyOut + 0.04), mats.woodDark);
  leftEndSoffit.position.set(westX + leftEndW / 2, h, groundFrontZ + jettyOut / 2);
  g.add(leftEndSoffit);

  const midGroundW = 1.25 - jettyStart; // ~5.95m pale limewashed/whitewashed brick ground section
  const midGroundMat = mats.makeScaledBrick(mats.sets.brickSilverGrey, 2.8, 1.4 * (groundH + wallFooting) / groundH, 0.92).clone();
  midGroundMat.userData.finish = 'brickLimewash';
  midGroundMat.color = new THREE.Color('#cfc7b8');
  const midGroundBox = new THREE.Mesh(new THREE.BoxGeometry(midGroundW, groundH + wallFooting, d - jettyOut), midGroundMat);
  midGroundBox.position.set(jettyStart + midGroundW / 2, (groundH - wallFooting) / 2, -jettyOut / 2);
  midGroundBox.castShadow = true;
  midGroundBox.receiveShadow = true;
  midGroundBox.userData.isSquareCollider = true;
  g.add(midGroundBox);

  const rightGroundW = w / 2 - 1.25; // ~6.65m weathered brick ground section (bay window, doors #4 & #5, far-right window)
  const rightGroundBox = new THREE.Mesh(new THREE.BoxGeometry(rightGroundW, groundH, d - jettyOut), weatheredBrickMat);
  rightGroundBox.position.set(1.25 + rightGroundW / 2, groundH / 2, -jettyOut / 2);
  rightGroundBox.castShadow = true;
  rightGroundBox.receiveShadow = true;
  rightGroundBox.userData.isSquareCollider = true;
  g.add(rightGroundBox);

  // Helper: authentic dark planked cottage doorway recessed ~7.5 cm into brickwork atop a weathered limestone threshold stone
  const addCottageDoor = (dx, dw = 0.86, dh = 2.04) => {
    const gyWall = localGroundY(dx, groundFrontZ + 0.08);
    const gyFront = localGroundY(dx, groundFrontZ + 0.34);
    const threshTop = Math.max(0.08, gyWall + 0.14);
    const stepBot = gyFront - 0.14;
    const stepH = Math.max(0.24, threshTop - stepBot);
    // Keep door head cleanly below the carved oak jetty joist brackets (y = groundH - 0.16)
    const adjDh = Math.min(dh, (groundH - 0.19) - threshTop - 0.09);
    const dg = new THREE.Group();
    dg.position.set(dx, threshTop - 0.004, groundFrontZ);
    const frameW = dw + 0.19;
    const frameH = adjDh + 0.09;
    const seatFrame = attachWindowRecess(dg, {
      w: frameW,
      h: frameH,
      x: 0,
      y: frameH / 2,
      backingMat: mats.ironDark,
      apertureZ: 0.002,
      recessDepth: 0.28,
      markBacking: false
    });
    const door = createDoor({ w: dw, h: adjDh, mats, doorMat: mats.woodDark, hasStep: false, hasFanlight: false });
    door.traverse((m) => { if (m.isMesh) m.renderOrder = RECESSED_WINDOW_ORDER; });
    dg.add(door);
    seatFrame(0.16);
    g.add(dg);
    // Worn limestone threshold stone extending back beneath the recessed door leaf and projecting 34 cm proud onto Church Street
    const step = createStoneStep(frameW + 0.16, stepH, 0.52, mats);
    step.position.set(dx, stepBot + stepH / 2, groundFrontZ + 0.08);
    g.add(step);
  };

  // Church Street photograph, from west to east: window, door, door, window.
  // Shallow segmental brick heads over the ground-floor openings.
  const addBrickHead = (x, top, span) => {
    const count = 11;
    const width = span / count;
    const brick = new THREE.BoxGeometry(width - 0.006, 0.16, 0.036);
    for (let i = 0; i < count; i++) {
      const u = (2 * i + 1) / count - 1;
      const block = new THREE.Mesh(brick, mats.brickChimney);
      block.position.set(x + u * span / 2, top + 0.075 + 0.075 * (1 - u * u), groundFrontZ + 0.006);
      block.rotation.z = -Math.atan(0.30 * u / span);
      g.add(block);
    }
  };

  const centre = (westX + jettyStart) / 2;
  for (const side of [-1, 1]) {
    const doorX = centre + side * 0.71;
    const windowX = centre + side * (leftEndW / 2 - 1.05);
    const gyFront = localGroundY(doorX, groundFrontZ + 0.34);
    const threshTop = 0.01;
    const stepBot = gyFront - 0.14;
    const stepH = Math.max(0.24, threshTop - stepBot);
    // Plain vertical boards recessed ~7.5 cm in a slim timber opening, unlike the panelled
    // doors on the adjoining jettied range.
    const dg = new THREE.Group();
    dg.position.set(doorX, threshTop - 0.004, groundFrontZ);
    const openW = 1.01, openH = 2.10;
    const seatFrame = attachWindowRecess(dg, {
      w: openW,
      h: openH,
      x: 0,
      y: openH / 2,
      backingMat: mats.ironDark,
      apertureZ: 0.002,
      recessDepth: 0.22,
      markBacking: false
    });
    const leafGroup = new THREE.Group();
    const addRec = (mesh) => {
      mesh.renderOrder = RECESSED_WINDOW_ORDER;
      leafGroup.add(mesh);
      return mesh;
    };
    // Slim dark timber door frame & recessed vertical planks
    const fT = 0.065;
    for (const s of [-1, 1]) {
      const jamb = addRec(new THREE.Mesh(new THREE.BoxGeometry(fT, openH, 0.045), mats.woodDark));
      jamb.position.set(s * (openW / 2 - fT / 2), openH / 2, -0.022);
    }
    const head = addRec(new THREE.Mesh(new THREE.BoxGeometry(openW, fT, 0.045), mats.woodDark));
    head.position.set(0, openH - fT / 2, -0.022);
    for (let i = -3; i <= 3; i++) {
      const plank = addRec(new THREE.Mesh(new THREE.BoxGeometry(0.116, openH - 0.08, 0.036), mats.woodDark));
      plank.position.set(i * 0.122, (openH - 0.08) / 2, -0.032);
    }
    const latch = addRec(new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), mats.ironDark));
    latch.position.set(-side * 0.30, 1.00, 0.004);
    dg.add(leafGroup);
    seatFrame(0.00);
    g.add(dg);

    // Worn limestone threshold stone grounded solidly into the sloping west verge
    const step = createStoneStep(openW + 0.16, stepH, 0.52, mats);
    step.position.set(doorX, stepBot + stepH / 2, groundFrontZ + 0.08);
    g.add(step);
    addBrickHead(doorX, 2.11, 1.12);

    // The western frames are light in the photograph, the eastern ones dark.
    const frameMat = side < 0 ? mats.whitePaint : mats.woodDark;
    for (const y of [1.38, 3.36]) {
      const win = createWindow({ w: 1.08, h: 1.36, lights: 2, mats, frameMat, hasArchLintel: false });
      win.position.set(y > groundH ? windowX - side * 0.28 : windowX, y, groundFrontZ + 0.025);
      g.add(win);
    }
    addBrickHead(windowX, 2.06, 1.26);
  }

  // --- SECTION B: MAIN JETTIED GROUND FLOOR (x = -4.70 .. +7.90) — 4 DOORWAYS, 3 CASEMENTS & PROJECTING SQUARE BAY ---
  // Doorway #2 (far left of jettied row)
  addCottageDoor(-4.05, 0.84, 2.02);

  // Window #1 (horizontal 2-light white cottage casement right of Doorway #2)
  const win1 = createWindow({ w: 1.28, h: 1.06, style: 'sash', lights: 2, mats, hasArchLintel: false });
  win1.position.set(-2.62, 1.54, groundFrontZ + 0.025);
  g.add(win1);

  // Cast-iron downpipe between Window #1 and Window #2 (behind the walking figure in the archival photo!)
  const midPipe = createDownpipe(h, mats, .21, {height:groundH, offset:jettyOut});
  midPipe.position.set(-1.52, 0, groundFrontZ + 0.075);
  g.add(midPipe);

  // Window #2 (2-light white cottage casement immediately left of Doorway #3)
  const win2 = createWindow({ w: 1.10, h: 1.08, style: 'sash', lights: 2, mats, hasArchLintel: false });
  win2.position.set(-0.52, 1.54, groundFrontZ + 0.025);
  g.add(win2);

  // Doorway #3 (center cottage doorway with stone step)
  addCottageDoor(0.62, 0.86, 2.06);

  // Doorway #4 (immediately left of the projecting square multi-pane bay window!)
  addCottageDoor(1.96, 0.84, 2.04);

  // Projecting square-front white multi-pane bay window on weathered brick stallriser plinth (x = +3.55)
  {
    const bx = 3.55, bw = 1.92, bd = 0.44;
    const stall = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.12, 0.86, bd + 0.08), weatheredBrickMat);
    stall.position.set(bx, 0.43, groundFrontZ + bd / 2);
    stall.castShadow = true;
    stall.receiveShadow = true;
    g.add(stall);
    const bayFront = createWindow({ w: bw, h: 1.52, style: 'sash', lights: 3, mats, hasArchLintel: false });
    bayFront.position.set(bx, 1.64, groundFrontZ + bd + 0.02);
    g.add(bayFront);
    for (const side of [-1, 1]) {
      const baySide = createWindow({ w: bd, h: 1.52, style: 'sash', lights: 1, mats, hasArchLintel: false });
      baySide.position.set(bx + side * (bw / 2), 1.64, groundFrontZ + bd / 2);
      baySide.rotation.y = side * Math.PI / 2;
      g.add(baySide);
    }
    const bayCap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.18, 0.12, bd + 0.16), mats.woodDark);
    bayCap.position.set(bx, 2.46, groundFrontZ + bd / 2 + 0.02);
    g.add(bayCap);
  }

  // Doorway #5 (immediately right of the projecting square bay window!)
  addCottageDoor(5.22, 0.88, 2.06);

  // Far-right 3-light wide cottage window (between Doorway #5 and radhuniGable party wall!)
  const rightGroundWin = createWindow({ w: 1.48, h: 1.14, style: 'sash', lights: 3, mats, hasArchLintel: false });
  rightGroundWin.position.set(6.68, 1.52, groundFrontZ + 0.025);
  g.add(rightGroundWin);

  // Far-right corner rainwater downpipe against radhuniGable seam (visible on far right of photo!)
  const rightPipe = createDownpipe(h, mats, .21, {height:groundH, offset:jettyOut});
  rightPipe.position.set(w / 2 - 0.16, 0, groundFrontZ + 0.075);
  g.add(rightPipe);

  // 2. JETTIED UPPER 1ST FLOOR (ONLY over x = jettyStart .. +w/2 = 12.60m! Windowless whitewashed brick-nogged timber panels!)
  const jettyW = w / 2 - jettyStart;
  const jettyCx = jettyStart + jettyW / 2;

  // Exposed carved dark oak jetty joist brackets under the overhanging 1st floor
  const joistStep = 0.42;
  const joistCount = Math.floor((jettyW - 0.3) / joistStep);
  for (let i = 0; i <= joistCount; i++) {
    const jx = jettyStart + 0.16 + i * joistStep;
    const joist = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, jettyOut + 0.06), mats.woodDark);
    joist.position.set(jx, groundH - 0.08, groundFrontZ + jettyOut / 2);
    g.add(joist);
  }
  const jettySoffit = new THREE.Mesh(new THREE.BoxGeometry(jettyW, 0.06, jettyOut + 0.04), mats.woodDark);
  jettySoffit.position.set(jettyCx, groundH, groundFrontZ + jettyOut / 2);
  g.add(jettySoffit);

  // Continuous whitewashed brick-infill upper body over the jettied section
  const upperBox = new THREE.Mesh(new THREE.BoxGeometry(jettyW, upperH, d), whitewashBrickMat);
  upperBox.position.set(jettyCx, groundH + upperH / 2, 0);
  upperBox.castShadow = true;
  upperBox.receiveShadow = true;
  g.add(upperBox);

  // Heavy dark oak horizontal bressummer beam (bottom of jetty) & wall plate beam (top under eaves)
  const bressummer = new THREE.Mesh(new THREE.BoxGeometry(jettyW + 0.08, 0.18, 0.15), mats.woodDark);
  bressummer.position.set(jettyCx, groundH + 0.09, frontZ + 0.03);
  g.add(bressummer);
  const eavesBeam = new THREE.Mesh(new THREE.BoxGeometry(jettyW + 0.08, 0.16, 0.15), mats.woodDark);
  eavesBeam.position.set(jettyCx, h - 0.06, frontZ + 0.03);
  g.add(eavesBeam);

  // Authentic wide-bay medieval vertical oak timber posts framing the whitewashed brick panels (matching photo!)
  const timberPostXs = [-4.62, -3.55, -2.42, -1.25, -0.15, 0.95, 2.25, 3.85, 5.65, 7.78];
  for (const px of timberPostXs) {
    const isMajor = px < -4.4 || px > 7.5 || Math.abs(px - 2.25) < 0.2 || Math.abs(px + 1.25) < 0.2;
    const post = new THREE.Mesh(new THREE.BoxGeometry(isMajor ? 0.17 : 0.12, upperH, 0.10), mats.woodDark);
    post.position.set(px, groundH + upperH / 2, frontZ + 0.035);
    g.add(post);
  }
  // Timber end cheeks neatly closing both the left (-4.70) and right (+w/2) ends of the overhanging jetty!
  for (const ex of [jettyStart + 0.05, w / 2 - 0.06]) {
    const endTimber = new THREE.Mesh(new THREE.BoxGeometry(0.18, upperH + 0.04, jettyOut + 0.18), mats.woodDark);
    endTimber.position.set(ex, groundH + upperH / 2, groundFrontZ + jettyOut / 2);
    g.add(endTimber);
  }

  // 3. STEEP SWEEPING WEATHERED CLAY-TILE ROOF — HIPPED AT THE FAR-LEFT (-X) END, GABLED FLUSH AGAINST RADHUNIGABLE ON RIGHT (+X)!
  const pitchH = 2.66;
  const overhangX = 0.24;
  {
    const halfD = d / 2 + overhangX;
    const leftEaveX = westX - 0.16;
    const rightEaveX = w / 2 + 0.10;
    addIronGutter(g,mats,[leftEaveX,h,halfD+.045],[rightEaveX,h,halfD+.045]);
    const ridgeLeftX = westX + 3.05; // retain the hip pitch at the new end wall
    const ridgeRightX = rightEaveX;
    const roofMat = mats.makeTiledMat(mats.sets.clayTile, 7.4, 3.2, 0.84, 0.011);

    const verts = [];
    const uvs = [];
    const pushQuad = (a, b, c, dd, uScale = 0.44, vScale = 0.48) => {
      const e1 = new THREE.Vector3().subVectors(b, a);
      const e2 = new THREE.Vector3().subVectors(dd, a);
      const uAxis = e1.clone().normalize();
      const vAxis = new THREE.Vector3().crossVectors(new THREE.Vector3().crossVectors(e1, e2), e1).normalize();
      const mapUV = (p) => [p.clone().sub(a).dot(uAxis) * uScale, p.clone().sub(a).dot(vAxis) * vScale];
      for (const p of [a, b, c, a, c, dd]) {
        verts.push(p.x, p.y, p.z);
        const [u, v] = mapUV(p);
        uvs.push(u, v);
      }
    };
    const pushTri = (a, b, c, uScale = 0.44, vScale = 0.48) => {
      const e1 = new THREE.Vector3().subVectors(b, a);
      const e2 = new THREE.Vector3().subVectors(c, a);
      const uAxis = e1.clone().normalize();
      const vAxis = new THREE.Vector3().crossVectors(new THREE.Vector3().crossVectors(e1, e2), e1).normalize();
      const mapUV = (p) => [p.clone().sub(a).dot(uAxis) * uScale, p.clone().sub(a).dot(vAxis) * vScale];
      for (const p of [a, b, c]) {
        verts.push(p.x, p.y, p.z);
        const [u, v] = mapUV(p);
        uvs.push(u, v);
      }
    };

    const fl = new THREE.Vector3(leftEaveX, h, halfD);
    const fr = new THREE.Vector3(rightEaveX, h, halfD);
    const bl = new THREE.Vector3(leftEaveX, h, -halfD);
    const br = new THREE.Vector3(rightEaveX, h, -halfD);
    const rl = new THREE.Vector3(ridgeLeftX, h + pitchH, 0);
    const rr = new THREE.Vector3(ridgeRightX, h + pitchH, 0);

    // Front (+Z) slope, Rear (-Z) slope, Left (-X) hipped end
    pushQuad(fl, fr, rr, rl);
    pushQuad(br, bl, rl, rr);
    pushTri(bl, fl, rl);

    const roofGeo = new THREE.BufferGeometry();
    roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roofGeo.computeVertexNormals();
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    g.add(roofMesh);

    // Underside eaves soffit closing the hipped overhang cleanly
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(rightEaveX - leftEaveX, 0.08, halfD * 2), mats.woodDark);
    soffit.position.set((leftEaveX + rightEaveX) / 2, h - 0.02, 0);
    g.add(soffit);

    // Terracotta ridge tiles & left hip crease ridge tiles
    const ridgeLen = ridgeRightX - ridgeLeftX;
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, ridgeLen + 0.06, 6), mats.terracotta);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set((ridgeLeftX + ridgeRightX) / 2, h + pitchH + 0.04, 0);
    g.add(ridge);

    for (const corner of [fl, bl]) {
      const hipVec = new THREE.Vector3().subVectors(corner, rl);
      const hipTile = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, hipVec.length(), 6), mats.terracotta);
      hipTile.position.copy(rl).addScaledVector(hipVec, 0.5);
      hipTile.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hipVec.clone().normalize());
      g.add(hipTile);
    }

    // Right (+X) brick gable closure flush against radhuniGable
    const rGable = new THREE.Shape();
    rGable.moveTo(-d / 2, h);
    rGable.lineTo(d / 2, h);
    rGable.lineTo(0, h + pitchH - 0.04);
    rGable.closePath();
    const rGableGeo = new THREE.ExtrudeGeometry(rGable, { depth: 0.18, bevelEnabled: false });
    rGableGeo.rotateY(Math.PI / 2);
    const rGableMesh = new THREE.Mesh(rGableGeo, weatheredBrickMat);
    rGableMesh.position.set(w / 2 - 0.18, 0, 0);
    g.add(rGableMesh);
  }

  // 3B. FAR-LEFT (-X) EXTERNAL TAPERED BRICK CHIMNEY, NARROW ANGLED SHOULDER & COMPACT CURVED WALL NEAR THE ROAD!
  {
    const endX = westX;
    const stackZ = frontZ - 2.625;
    const extBrickMat = mats.makeScaledBrick(mats.sets.brickWarm, 1.4, 2.2, 0.92);
    const stackBrickMat = mats.makeScaledBrick(mats.sets.brickWarm, 0.80, 2.8, 0.92);
    const ledgeTileMat = mats.makeTiledMat(mats.sets.clayTile, 1.4, 0.7, 0.84, 0.011);

    // Tall slender external brick chimney stack rising cleanly past the hipped roof eaves near the road
    const stackH = 7.20;
    const stackW = 0.78, stackD = 0.78;
    const stack = new THREE.Mesh(new THREE.BoxGeometry(stackW, stackH, stackD), stackBrickMat);
    stack.position.set(endX - stackW / 2 + 0.08, stackH / 2, stackZ);
    stack.castShadow = true;
    stack.receiveShadow = true;
    stack.userData.isSquareCollider = true;
    g.add(stack);

    // Corbelled brick chimney cap & tall single cylindrical terracotta chimney pot
    const cap = new THREE.Mesh(new THREE.BoxGeometry(stackW + 0.10, 0.15, stackD + 0.10), stackBrickMat);
    cap.position.set(endX - stackW / 2 + 0.08, stackH - 0.05, stackZ);
    g.add(cap);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.175, 1.02, 12), mats.terracotta);
    pot.position.set(endX - stackW / 2 + 0.08, stackH + 0.50, stackZ);
    pot.castShadow = true;
    g.add(pot);

    // Narrow steep diagonally tapered brick chimney shoulder sweeping sharply down toward the road (+Z)
    const shoulderZ0 = stackZ + stackD / 2 - 0.04;
    const shoulderZ1 = frontZ - 1.195;                        // narrow 1.08m taper right beside the road corner!
    const breastShape = new THREE.Shape();
    breastShape.moveTo(shoulderZ0, 0);
    breastShape.lineTo(shoulderZ1, 0);
    breastShape.lineTo(shoulderZ1, 1.90);
    breastShape.lineTo(shoulderZ0, 4.48);
    breastShape.closePath();
    const breastGeo = new THREE.ExtrudeGeometry(breastShape, { depth: 0.72, bevelEnabled: false });
    breastGeo.rotateY(-Math.PI / 2); // maps shape +X -> +Z, extrude +Z -> -X (outward from endX!)
    const breastMesh = new THREE.Mesh(breastGeo, extBrickMat);
    breastMesh.position.set(endX + 0.06, 0, 0);
    breastMesh.castShadow = true;
    breastMesh.receiveShadow = true;
    breastMesh.userData.isSquareCollider = true;
    g.add(breastMesh);

    // Compact projecting stepped brick bread-oven / chimney-back plinth (y = 0 .. 1.88) capped with sloping clay tiles
    const plinthZ0 = stackZ - stackD / 2 - 0.06;
    const plinthZ1 = frontZ - 0.895;
    const plinthLen = plinthZ1 - plinthZ0;       // 2.18m compact width
    const plinthCz = (plinthZ0 + plinthZ1) / 2;
    const plinthOut = 0.88, plinthH = 1.88;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(plinthOut, plinthH, plinthLen), extBrickMat);
    plinth.position.set(endX - plinthOut / 2 + 0.06, plinthH / 2, plinthCz);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);
    const plinthTiles = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.011, plinthLen + 0.08), ledgeTileMat);
    plinthTiles.position.set(endX - plinthOut + 0.15, plinthH + 0.06, plinthCz);
    plinthTiles.rotation.z = 0.56;
    plinthTiles.castShadow = true;
    g.add(plinthTiles);

    // Climbing dark-green ivy hugging the narrow steep diagonal chimney shoulder
    g.add(createIvyCluster([
      [endX - 0.72, 4.18, shoulderZ0 + 0.05, 0.62],
      [endX - 0.74, 3.55, shoulderZ0 + 0.25, 0.68],
      [endX - 0.74, 2.95, shoulderZ0 + 0.48, 0.70],
      [endX - 0.74, 2.38, shoulderZ0 + 0.76, 0.64],
      [endX - 0.76, 2.65, stackZ + 0.15, 0.58]
    ], mats, 0.28, 19058));

    // Compact curved low weathered red-brick boundary wall with coping wrapping snugly around the road-side chimney base
    const wallPts = [
      [endX - 0.04, groundFrontZ - 0.06],
      [endX - 0.44, frontZ - 0.855],
      [endX - 0.82, frontZ - 1.325],
      [endX - 1.00, frontZ - 1.955],
      [endX - 0.98, frontZ - 2.595],
      [endX - 0.72, frontZ - 3.115],
      [endX - 0.12, frontZ - 3.315]
    ];
    const wallH = 1.22, wallThick = 0.34, wallFooting = 0.55;
    const lowWallMat = mats.makeScaledBrick(mats.sets.brickWarm, 1.1, 0.85, 0.92);
    for (let i = 0; i < wallPts.length - 1; i++) {
      const [x0, z0] = wallPts[i];
      const [x1, z1] = wallPts[i + 1];
      const segLen = Math.hypot(x1 - x0, z1 - z0) + 0.12;
      const segAng = Math.atan2(x1 - x0, z1 - z0);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;

      const seg = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH + wallFooting, segLen), lowWallMat);
      seg.position.set(mx, (wallH - wallFooting) / 2, mz);
      seg.rotation.y = segAng;
      seg.castShadow = true;
      seg.receiveShadow = true;
      seg.userData.isSquareCollider = true;
      g.add(seg);

      const coping = new THREE.Mesh(new THREE.BoxGeometry(wallThick + 0.08, 0.10, segLen + 0.02), mats.stone);
      coping.position.set(mx, wallH + 0.04, mz);
      coping.rotation.y = segAng;
      coping.castShadow = true;
      g.add(coping);
    }
  }

  // 4. FOUR DISTINCT CATSLIDE CLAY-TILED ROOF DORMERS breaking cleanly up from the eaves (exact match to photo!)
  //    Each dormer has triangular whitewashed timber-braced cheeks, shallow catslide tiled roof, & crisp white multi-pane casements!
  {
    const mainHalfD = d / 2 + overhangX;
    const mainSlope = pitchH / mainHalfD;
    const catslideSlope = 0.26;
    const dmRoofMat = mats.makeTiledMat(mats.sets.clayTile, 1.4, 1.8, 0.84, 0.011);
    const dmPlasterMat = new THREE.MeshStandardMaterial({ color: '#ddd6c6', roughness: 0.90 });

    const dormerSpecs = [
      { x: -3.65, w: 1.26, h: 0.96, lights: 2 }, // Dormer 1 (leftmost, above Door #2)
      { x: -1.05, w: 1.34, h: 0.98, lights: 2 }, // Dormer 2 (left-center, above Window #2)
      { x:  1.85, w: 1.56, h: 1.04, lights: 3 }, // Dormer 3 (right-center, above Door #4)
      { x:  5.15, w: 1.78, h: 1.10, lights: 3 }  // Dormer 4 (largest rightmost, above Bay & Door #5)
    ];

    for (const ds of dormerSpecs) {
      const dmFrontZ = frontZ - 0.02;
      const sillY = h - 0.06;
      const eaveY = sillY + ds.h;
      const mainRoofAtFront = h + 0.05 + mainSlope * (mainHalfD - dmFrontZ);
      const depthRun = Math.max(0.65, (eaveY - mainRoofAtFront) / (mainSlope - catslideSlope));
      const backZ = Math.max(0.30, dmFrontZ - depthRun);
      const backY = eaveY + catslideSlope * (dmFrontZ - backZ);
      const roofLen = Math.hypot(dmFrontZ - backZ + 0.26, (backY - eaveY) + catslideSlope * 0.26);
      const roofAng = Math.atan2(backY - eaveY, dmFrontZ - backZ);

      const dmG = new THREE.Group();
      dmG.position.set(ds.x, 0, 0);

      // Triangular dormer cheeks extruded cleanly into the steep main roof slope
      const cShape = new THREE.Shape();
      cShape.moveTo(dmFrontZ, sillY - 0.08);
      cShape.lineTo(dmFrontZ, eaveY);
      cShape.lineTo(backZ - 0.08, backY + catslideSlope * 0.08);
      cShape.lineTo(backZ - 0.08, mainRoofAtFront + mainSlope * (dmFrontZ - (backZ - 0.08)) - 0.14);
      cShape.closePath();
      const cGeo = new THREE.ExtrudeGeometry(cShape, { depth: ds.w, bevelEnabled: false });
      cGeo.translate(0, 0, -ds.w / 2);
      cGeo.rotateY(-Math.PI / 2);
      const cMesh = new THREE.Mesh(cGeo, dmPlasterMat);
      cMesh.castShadow = true;
      cMesh.receiveShadow = true;
      dmG.add(cMesh);

      // Characteristic dark oak corner posts & diagonal cheek braces framing the triangular dormer cheeks
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, ds.h, 0.09), mats.woodDark);
        post.position.set(side * (ds.w / 2), sillY + ds.h / 2, dmFrontZ + 0.01);
        dmG.add(post);
        // Diagonal timber cheek brace hugging the main-roof valley edge of each triangular cheek
        const cheekLen = Math.hypot(dmFrontZ - backZ, backY - mainRoofAtFront);
        const cheekBrace = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, cheekLen * 0.96), mats.woodDark);
        cheekBrace.position.set(side * (ds.w / 2 + 0.015), (mainRoofAtFront + backY) / 2 + 0.02, (dmFrontZ + backZ) / 2);
        cheekBrace.rotation.x = Math.atan2(backY - mainRoofAtFront, dmFrontZ - backZ);
        dmG.add(cheekBrace);
      }

      // Shallow catslide clay-tiled dormer roof (11 mm tiles) overhanging front fascia & tucking cleanly into main tiles
      const roofMidZ = (dmFrontZ + 0.16 + backZ - 0.10) / 2;
      const roofMidY = (eaveY - catslideSlope * 0.16 + backY + catslideSlope * 0.10) / 2 + 0.008;
      const dmRoof = new THREE.Mesh(new THREE.BoxGeometry(ds.w + 0.24, 0.011, roofLen), dmRoofMat);
      dmRoof.position.set(0, roofMidY, roofMidZ);
      dmRoof.rotation.x = roofAng;
      dmRoof.castShadow = true;
      dmRoof.receiveShadow = true;
      dmG.add(dmRoof);

      // Crisp white multi-pane cottage casement dormer window
      const dmWin = createWindow({ w: ds.w - 0.14, h: ds.h - 0.12, style: 'sash', lights: ds.lights, mats, hasArchLintel: false });
      dmWin.position.set(0, sillY + ds.h / 2, dmFrontZ + 0.03);
      dmG.add(dmWin);

      g.add(dmG);
    }
  }

  // 5. AUTHENTIC RIDGE CHIMNEY STACKS / POTS (far-left chimney is now the external -X stack above!)
  // Left-center brick chimney stack
  const chimMidL = createChimneyStack({ w: 0.86, d: 0.68, h: 1.75, pots: 2, mats });
  chimMidL.position.set(-2.05, h + pitchH - 0.45, -0.25);
  g.add(chimMidL);

  // Prominent center-right brick ridge chimney stack with 2 tall pots (above Dormer 3 in photo!)
  const chimMain = createChimneyStack({ w: 1.04, d: 0.74, h: 2.35, pots: 2, mats });
  chimMain.position.set(1.55, h + pitchH - 0.45, -0.28);
  g.add(chimMain);

  // Far-right single cylindrical terracotta pot/flue descending cleanly through the ridge near radhuniGable!
  const rightPot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 1.65, 12), mats.terracotta);
  rightPot.position.set(6.95, h + pitchH + 0.05, -0.10);
  g.add(rightPot);

  setShadow(g, true, true);
  const row = new THREE.Group();
  g.position.x = extension / 2;
  row.add(g);
  return row;
}

// Only the centre is surveyed. Model a low, open brick well with a
// stone coping and hand windlass, keeping the view across the yard clear.
function buildChurchEndWell(mats) {
  const { x, z, radius: r } = CHURCH_END_WELL;
  const g = new THREE.Group();
  g.name = 'Church End well';
  g.position.set(x, getTerrainHeight(x, z), z);
  g.rotation.y = SQUARE_BUILDINGS.radhuniCott.rotY;
  function part(geometry, material, px, py, pz) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(px, py, pz);
    g.add(mesh);
    return mesh;
  }
  const brick = mats.makeScaledBrick(mats.sets.brickWarm, 1.9, 0.55, 0.96);
  part(new THREE.CylinderGeometry(r, r, 1.04, 40, 1, true), brick, 0, 0.27, 0);
  const lining = brick.clone();
  lining.side = THREE.BackSide;
  lining.color.multiplyScalar(0.38);
  part(new THREE.CylinderGeometry(r - 0.18, r - 0.18, 0.9, 40, 1, true), lining, 0, 0.4, 0);
  part(new THREE.CylinderGeometry(r - 0.18, r - 0.18, 0.02, 40), mats.ironDark, 0, 0.15, 0);
  const arc = Math.PI / 8;
  for (let i = 0; i < 16; i++) {
    const slab = new THREE.Shape();
    slab.absarc(0, 0, r + 0.045, 0, arc - 0.012, false);
    slab.absarc(0, 0, r - 0.20, arc - 0.012, 0, true);
    const geo = new THREE.ExtrudeGeometry(slab, { depth: 0.11, bevelSize: 0.003, bevelThickness: 0.005, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    part(geo, mats.stone, 0, 0.79, 0).rotation.y = arc * i;
  }
  for (const side of [-1, 1]) {
    part(new THREE.BoxGeometry(0.12, 1.04, 0.14), mats.woodOak, side * 0.60, 1.40, 0);
  }
  function axle(px, py, radius, length, material) {
    part(new THREE.CylinderGeometry(radius, radius, length, 16), material, px, py, 0).rotation.z = Math.PI / 2;
  }
  axle(0, 1.74, 0.04, 1.54, mats.ironDark);
  axle(0, 1.74, 0.11, 1.05, mats.woodOak);
  part(new THREE.BoxGeometry(0.045, 0.31, 0.04), mats.ironDark, 0.75, 1.6, 0);
  axle(0.84, 1.46, 0.032, 0.21, mats.woodOak);
  const rope = new THREE.MeshStandardMaterial({ color: 0x967956, roughness: 1 });
  for (let i = -4; i <= 4; i++) {
    part(new THREE.TorusGeometry(0.12, 0.012, 6, 24), rope, i * 0.024, 1.74, 0).rotation.y = Math.PI / 2;
  }
  part(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 8), rope, 0, 0.94, 0.12);
  setShadow(g, true, true);
  return g;
}

// Church Street as seen from the maltings. +X runs left to right along the
// photograph, +Z faces the street. The notch at the back belongs to Vine House.
function buildChurchStreetPair(mats, outline, gableW) {
  const g = new THREE.Group();
  const [[, rear], [inset], [, returnZ], , [left, front], [right]] = outline;
  const party = right - gableW;
  const vineW = party - left;
  const centre = (party + right) / 2;
  const eaves = 5.06, pitch = 2.76, jetty = 2.78;
  const gableH = 5.98, gablePitch = 3.50;
  const groundZ = front - 0.23;
  const oak = mats.woodDark;
  const plaster = mats.creamRender.clone();
  // Light mineral wash over the plaster scan, with the relief still visible.
  plaster.color.set('#cecac3');
  plaster.defines.SITE_LIMEWASH = 1;
  const plinth = new THREE.MeshStandardMaterial({ color: '#393633', roughness: 0.94 });

  function place(parent, obj, x, y, z, angle = 0) {
    obj.position.set(x, y, z);
    obj.rotation.y = angle;
    parent.add(obj);
    return obj;
  }
  function box(parent, mat, x, y, z, w, h, d) {
    return place(parent, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z);
  }
  function timber(parent, x0, y0, x1, y1, z, thickness = 0.088) {
    const bar = box(parent, oak, (x0 + x1) / 2, (y0 + y1) / 2, z,
      Math.hypot(x1 - x0, y1 - y0), thickness, 0.085);
    bar.rotation.z = Math.atan2(y1 - y0, x1 - x0);
  }
  function wall(x1, x2, z1, z2, y1, y2, mat) {
    const body = box(g, mat, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, x2 - x1, y2 - y1, z2 - z1);
    body.userData.isSquareCollider = y1 <= 0;
  }
  function gable(parent, x, y, z, span, rise, depth, mat) {
    const section = new THREE.Shape();
    section.moveTo(-span / 2, 0);
    section.lineTo(span / 2, 0);
    section.lineTo(0, rise);
    section.closePath();
    const geo = new THREE.ExtrudeGeometry(section, { depth, bevelEnabled: false });
    place(parent, new THREE.Mesh(geo, mat), x, y, z - depth);
  }

  // The brick courses show through the limewash below the oak-framed jetty.
  function washedBrick(width, height) {
    const mat = mats.makeScaledBrick(mats.sets.brickSilverGrey, width / 2.2, height / 1.9).clone();
    mat.userData.finish = 'brickLimewash';
    mat.color.set('#f9f6ed');
    return mat;
  }
  const cornerR = 0.20;
  const wallBotY = -0.28;
  const wallH = jetty - wallBotY;
  const applyWornWash = (mat) => {
    mat.defines.SITE_WORN_WASH = 1;
    mat.color.set('#e9dfce');
    return mat;
  };
  const sideBrick = applyWornWash(washedBrick((groundZ - cornerR) - returnZ, wallH));
  const frontBrick = applyWornWash(washedBrick(vineW - cornerR, wallH));
  const cornerBrick = applyWornWash(washedBrick(cornerR * Math.PI / 2, wallH));
  // Ground-floor weathered limewashed brick body extending cleanly down into the sloping cobbles
  // (no black plinth!) with a gentle 20 cm bullnose rounded corner at the street-facing NE corner.
  wall(left, party, returnZ, groundZ - cornerR, wallBotY, jetty,
    [sideBrick, sideBrick, plaster, plaster, frontBrick, frontBrick]);
  wall(left + cornerR, party, groundZ - cornerR, groundZ, wallBotY, jetty,
    [frontBrick, frontBrick, plaster, plaster, frontBrick, frontBrick]);
  {
    const cornerMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(cornerR, cornerR, wallH, 16, 1, false, 1.5 * Math.PI, 0.5 * Math.PI),
      cornerBrick
    );
    place(g, cornerMesh, left + cornerR, (wallBotY + jetty) / 2, groundZ - cornerR);
    cornerMesh.userData.isSquareCollider = true;
  }
  const upperBrick = washedBrick(front - returnZ, eaves - jetty);
  wall(left, party, returnZ, front, jetty, eaves, [plaster, upperBrick, plaster, plaster, plaster, plaster]);
  wall(party, right, rear, front, 0, gableH, plaster);
  // Keep dark base plinth only on the neighbouring rendered gable house (right of party wall)
  wall(party, right + 0.018, rear, front + 0.024, -0.26, 0.28, plinth);

  const vineFront = place(g, new THREE.Group(), left, 0, front);
  vineFront.name = 'Vine House';
  const neighbour = place(g, new THREE.Group(), centre, 0, front);
  neighbour.name = 'Church End Gable Cottage';
  const east = place(g, new THREE.Group(), left, 0, (front + returnZ) / 2, -Math.PI / 2);
  east.name = 'Vine House — Market Square gable';
  const west = place(g, new THREE.Group(), right, 0, front, Math.PI / 2);

  // The tall gable runs all the way back to the yard. No through-ridge
  // or projecting third bay crosses the gable face.
  gable(neighbour, 0, gableH, 0, gableW, gablePitch, front - rear, plaster);
  g.add(createQuadGableRoof({
    pA0: [party, front], pA1: [right, front], pB0: [party, rear], pB1: [right, rear],
    yBase: gableH, pitchH: gablePitch, overhangEave: 0.21, overhangGable: 0.16,
    mats, omitGables: true
  }));

  // Cut each lower roof slope along the intersection with the higher one.
  // UVs run in metres along the tile courses and up the slope.
  const halfSpan = (front - returnZ) / 2;
  const ridgeY = eaves + pitch;
  const ridgeZ = front - halfSpan;
  const slope = Math.hypot(halfSpan, pitch);
  const valleyRun = (ridgeY - gableH) * gableW / (2 * gablePitch);
  const ridgeEnd = party + valleyRun;
  // Extruded faces have metre UVs, unlike the normalised storey walls.
  gable(east, 0, eaves, 0, 2 * halfSpan, pitch, vineW, washedBrick(1, 1));
  const tile = mats.makeTiledMat(mats.sets.clayTile, 0.5, 0.5, 0.84, 0.011);
  const cut = new THREE.Shape();
  cut.moveTo(left - 0.12, -0.20);
  cut.lineTo(party, -0.20);
  cut.lineTo(party, (gableH - eaves) * slope / pitch);
  cut.lineTo(ridgeEnd + 0.09, slope);
  cut.lineTo(left - 0.12, slope);
  cut.closePath();
  for (const side of [-1, 1]) {
    const sheet = new THREE.ExtrudeGeometry(cut, { depth: 0.011, bevelEnabled: false });
    if (side < 0) sheet.translate(0, 0, -0.011);
    const roof = place(g, new THREE.Mesh(sheet, tile), 0, eaves, ridgeZ + side * halfSpan);
    roof.rotation.x = -side * Math.atan2(halfSpan, pitch);
    timber(east, side * (halfSpan + 0.14), eaves - 0.13, 0, ridgeY, 0.11, 0.16);
    timber(neighbour, side * (gableW / 2 + 0.16), gableH - 0.16, 0, gableH + gablePitch, 0.15, 0.19);
  }
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, ridgeEnd - left + 0.16, 10), mats.terracotta);
  place(g, roll, (ridgeEnd + left - 0.12) / 2, ridgeY + 0.025, ridgeZ).rotation.z = Math.PI / 2;

  // One stack on the lower ridge and one on the yard-facing slope. The
  // shafts start inside the roof so the downhill edges sit on the tiles.
  const stack = createChimneyStack({ w: 1.02, d: 0.75, h: 1.55, pots: 2, mats });
  place(g, stack, left + 0.61 * vineW, ridgeY - 0.65, ridgeZ);
  const tallStack = createChimneyStack({ w: 1.13, d: 0.79, h: 2.83, pots: 3, mats });
  place(g, tallStack, centre + 1.54, gableH + 1.08, front - 3.14);

  // The recessed brick range behind Vine House stops at the party wall.
  const rangeW = party - inset, rangeD = returnZ - rear;
  const range = createBrickBox(rangeW, 3.92, rangeD, mats, 'brickBrewery');
  place(g, range, (inset + party) / 2, 1.96, (returnZ + rear) / 2);
  range.userData.isSquareCollider = true;
  const rangePitch = 2.40;
  const rangeEnd = returnZ + (3.92 + rangePitch - eaves) * halfSpan / pitch + 0.25;
  g.add(createQuadGableRoof({
    pA0: [inset, rear], pA1: [party, rear], pB0: [inset, rangeEnd], pB1: [party, rangeEnd],
    yBase: 3.92, pitchH: rangePitch, overhangEave: 0.15, overhangGable: 0.10,
    mats, gableBrickType: 'brickBrewery'
  }));
  const service = place(g, new THREE.Group(), inset, 0, (returnZ + rear) / 2, -Math.PI / 2);
  for (const x of [-0.55, 0.55]) {
    place(service, createDoor({ w: 0.80, h: 1.98, mats, hasStep: false }), x, 0.04, 0.02);
  }
  place(service, createWindow({ w: 1.44, h: 0.96, lights: 3, mats, hasArchLintel: false }), 0, 3.02, 0.02);

  // Recessed wooden casements (7.5 cm inset behind brick/plaster reveal) with proud stooled stone sills.
  function casement(face, x, y, w, h, lights, z = 0, { arch = true, dark = false, border = false } = {}) {
    const frame = place(face, new THREE.Group(), x, y, z);
    const trim = dark ? oak : mats.whitePaint;
    const rec = (mesh) => { mesh.renderOrder = RECESSED_WINDOW_ORDER; return mesh; };
    const seatFrame = attachWindowRecess(frame, {
      w: w + 0.068,
      h: h + 0.068,
      backingMat: mats.windowInteriorBacking,
      apertureZ: 0.002,
    });
    // Use one transparent mesh per window and sample between the printed
    // bars in the sash texture so it doesn't add a second set of mullions.
    const glass = new THREE.PlaneGeometry(w, h);
    const uv = glass.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, 0.046 + uv.getX(i) * 0.242, 0.048 + uv.getY(i) * 0.16);
    }
    place(frame, new THREE.Mesh(glass, mats.windowGlassSash), 0, 0, -0.050);
    for (const s of [-1, 1]) {
      rec(box(frame, trim, s * w / 2, 0, -0.032, 0.068, h + 0.068, 0.024));
      rec(box(frame, trim, 0, s * h / 2, -0.032, w, 0.068, 0.024));
      if (dark) {
        rec(box(frame, mats.whitePaint, s * (w / 2 - 0.048), 0, -0.036, 0.035, h - 0.062, 0.016));
        rec(box(frame, mats.whitePaint, 0, s * (h / 2 - 0.048), -0.036, w - 0.10, 0.035, 0.016));
      }
    }
    for (let i = 1; i < lights; i++) {
      rec(box(frame, mats.whitePaint, (i / lights - 0.5) * w, 0, -0.034, 0.065, h, 0.020));
    }
    const rows = border ? 2 : h > 1.25 ? 4 : 3;
    for (let j = 1; j < rows; j++) {
      const fraction = rows === 3 ? [0, 0.42, 0.78][j] : j / rows;
      rec(box(frame, mats.whitePaint, 0, (fraction - 0.5) * h, -0.036, w - 0.06, 0.023, 0.014));
    }
    // Deep weathered stone window cill extending back beneath the recessed casement
    place(frame, createStoneSill(w + 0.20, 0.092, 0.26, mats, { alignOut: 0.11 }), 0, -h / 2 - 0.078, -0.020);
    if (arch) {
      const count = 4 * lights + 1, span = w + 0.11;
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) * 2 / count - 1;
        const rise = 0.062 * (1 - u * u);
        rec(box(frame, trim, u * span / 2, h / 2 + 0.023 + rise / 2, -0.032,
          span / count, rise + 0.024, 0.024));
        const brick = box(frame, plaster, u * span / 2, h / 2 + rise + 0.106,
          0.004, span / count - 0.004, 0.14, 0.024);
        brick.rotation.z = -Math.atan(0.25 * u / span);
      }
    }
    if (border) {
      // Narrow pale borders with clipped corners in the lower panes.
      const octagon = (w, h, cut) => [
        [-w + cut, -h], [w - cut, -h], [w, -h + cut], [w, h - cut],
        [w - cut, h], [-w + cut, h], [-w, h - cut], [-w, -h + cut]
      ].map(([x, y]) => new THREE.Vector2(x, y));
      const a = w / (2 * lights) - 0.10, b = h / 4 - 0.10;
      const band = new THREE.Shape(octagon(a, b, 0.043));
      band.holes.push(new THREE.Path(octagon(a - 0.012, b - 0.012, 0.036)));
      const geo = new THREE.ShapeGeometry(band);
      for (let i = 0; i < lights; i++) {
        rec(place(frame, new THREE.Mesh(geo, mats.whitePaint), ((i + 0.5) / lights - 0.5) * w, -h / 4, -0.044));
      }
    }
    seatFrame();
    markDetailNoShadow(frame);
  }
  function entrance(face, x, y, z, { hood = false, fanlight = false, recessed = false } = {}) {
    const door = createDoor({
      w: 0.86, h: 2.04, hasStep: false,
      mats: fanlight ? { ...mats, whitePaint: oak } : mats,
      doorMat: fanlight ? mats.whitePaint : oak
    });
    if (recessed) {
      // Stencil-portal ~7.5 cm brick recess matching the adjoining windows (unfolds exact worn limewashed brickwork onto jambs/head!)
      const dg = place(face, new THREE.Group(), x, y, z);
      const seatFrame = attachWindowRecess(dg, {
        w: 1.05,
        h: 2.13,
        x: 0,
        y: 1.065,
        backingMat: mats.ironDark,
        apertureZ: 0.002,
        recessDepth: 0.28,
        markBacking: false
      });
      door.traverse((m) => { if (m.isMesh) m.renderOrder = RECESSED_WINDOW_ORDER; });
      dg.add(door);
      seatFrame(0.16);
      // Stone threshold extending cleanly back underneath the 7.5 cm recessed door leaf
      box(face, mats.stone, x, y / 2 - 0.08, z + 0.06, 1.16, y + 0.16, 0.56);
    } else {
      place(face, door, x, y, z + 0.013);
      box(face, mats.stone, x, y / 2 - 0.08, z + 0.15, 1.16, y + 0.16, 0.38);
    }
    if (fanlight) {
      // The little fan is set into the painted leaf below the hood.
      box(door, mats.whitePaint, 0, 1.706, 0.106, 0.70, 0.435, 0.016);
      const fan = new THREE.Mesh(new THREE.CircleGeometry(0.309, 24, 0, Math.PI), mats.windowInteriorBacking);
      place(door, fan, 0, 1.548, 0.117);
      for (const angle of [Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4]) {
        const bar = box(door, mats.whitePaint, 0.155 * Math.cos(angle), 1.548 + 0.155 * Math.sin(angle),
          0.122, 0.315, 0.025, 0.017);
        bar.rotation.z = angle;
      }
    }
    if (!hood) return;
    const hoodY = y + 2.28;
    const porch = place(face, new THREE.Group(), x, hoodY, z);
    gable(porch, 0, 0, 0.76, 1.46, 0.77, 0.76, plaster);
    porch.add(createQuadGableRoof({
      pA0: [-0.73, 0], pA1: [0.73, 0], pB0: [-0.73, 0.76], pB1: [0.73, 0.76],
      yBase: 0, pitchH: 0.77, overhangEave: 0.13, overhangGable: 0.075, mats, omitGables: true
    }));
    for (const s of [-1, 1]) {
      timber(porch, 0, 0.78, s * 0.84, -0.12, 0.84, 0.123);
      box(porch, oak, s * 0.635, -0.35, 0.062, 0.11, 0.76, 0.12);
      box(porch, oak, s * 0.635, -0.35, 0.39, 0.10, 0.88, 0.10).rotation.x = 0.78;
      box(porch, oak, s * 0.635, -0.04, 0.40, 0.12, 0.10, 0.84);
    }
    timber(porch, -0.72, 0, 0.72, 0, 0.78, 0.10);
    timber(porch, 0, 0, 0, 0.72, 0.795);
  }

  // The blocked opening in the modern photograph is still a front door in
  // the Church Street drawing. Keep it between the two low arched windows, recessed ~7.5 cm like the windows.
  const bays = [vineW * 0.26, vineW * 0.755];
  const upperY = 4.33;
  entrance(vineFront, vineW * 0.54, 0.255, groundZ - front, { recessed: true });
  for (const [i, x] of bays.entries()) {
    casement(vineFront, x, 1.62, i ? 1.35 : 1.20, 1.08, 3, groundZ - front);
    casement(vineFront, x, upperY, 1.23, 1.07, 3, 0, { arch: false });
  }
  // Exposed joist ends, bressummer, studs and short rails of the jettied storey.
  box(vineFront, oak, vineW / 2, jetty, -0.075, vineW, 0.155, 0.26);
  for (let i = 0; i < 18; i++) {
    box(vineFront, oak, (i + 0.5) * vineW / 18, jetty - 0.13, -0.085, 0.12, 0.14, 0.355);
  }
  for (const u of [0.014, 0.128, 0.39, 0.495, 0.608, 0.896, 0.988]) {
    timber(vineFront, u * vineW, jetty, u * vineW, eaves, 0.023, 0.105);
  }
  for (const x of bays) {
    timber(vineFront, x, jetty, x, upperY - 0.62, 0.025, 0.095);
    timber(vineFront, x - 1.19, upperY - 0.62, x + 1.19, upperY - 0.62, 0.026);
  }

  // Market Square end. The photograph shows studwork through the first
  // floor, paired windows under the tie beam and a smaller pair in the loft.
  const plateY = 3.80, collar = 6.41;
  const frameOak = mats.woodOak.clone();
  frameOak.color.set('#a79d90');
  function rail(x0, y0, x1, y1, width, z = 0.022) {
    const bar = box(east, frameOak, (x0 + x1) / 2, (y0 + y1) / 2, z,
      Math.hypot(x1 - x0, y1 - y0), width, 0.084);
    bar.rotation.z = Math.atan2(y1 - y0, x1 - x0);
  }
  for (const [y, h] of [[jetty, 0.21], [plateY, 0.14], [eaves, 0.23]]) {
    rail(-halfSpan, y, halfSpan, y, h, 0.032);
  }
  for (const x of [-3.04, -1.76, -0.68, 0.80, 1.83, 3.04]) {
    rail(x, jetty, x, eaves, Math.abs(x) > 3 ? 0.19 : 0.13);
  }
  for (const s of [-1, 1]) {
    rail(2.67 * s, eaves, 3.04 * s, 4.58, 0.15);
    rail(1.20 * s, eaves, 1.20 * s, ridgeY - 1.20 * pitch / halfSpan, 0.14);
  }
  rail(-1.61, collar, 1.61, collar, 0.16, 0.032);
  rail(0, collar, 0, ridgeY, 0.18);
  const panes = { arch: false, dark: true, border: false };
  casement(east, 1.13, 1.91, 1.43, 0.95, 3, 0, panes);
  for (const x of [-1.22, 1.315]) casement(east, x, 4.375, 0.80, 0.94, 2, 0, panes);
  casement(east, 0, 5.755, 0.88, 0.95, 2, 0, panes);

  // Pale, scalloped bargeboards on both pitches, with pierced trefoils.
  const trim = new THREE.MeshStandardMaterial({ color: '#dfd6be', roughness: 0.79 });
  function bargeboards(parent, run, rise, y, depth, width, count) {
    const length = Math.hypot(run, rise);
    const interval = length / count;
    const board = new THREE.Shape();
    board.moveTo(0, 0);
    board.lineTo(length, 0);
    board.lineTo(length, -width * 0.81);
    for (let i = count; i > 0; i--) {
      const x = (i - 0.5) * interval;
      board.quadraticCurveTo(x, -width * 1.19, x - interval / 2, -width * 0.81);
      const hole = new THREE.Path();
      for (let j = 0; j < 18; j++) {
        const a = j * Math.PI / 9;
        const r = width * (0.126 - 0.038 * Math.sin(3 * a));
        const px = x + r * Math.cos(a), py = -width * 0.55 + r * Math.sin(a);
        if (j) hole.lineTo(px, py);
        else hole.moveTo(px, py);
      }
      board.holes.push(hole);
    }
    board.closePath();
    const geo = new THREE.ExtrudeGeometry(board, { depth: 0.034, bevelEnabled: false, curveSegments: 4 });
    for (const s of [-1, 1]) {
      const piece = place(parent, new THREE.Mesh(geo, trim), 0, y, depth + (s < 0 ? 0.034 : 0),
        s < 0 ? Math.PI : 0);
      piece.rotation.order = 'YXZ';
      piece.rotation.z = -Math.atan2(rise, run);
    }
  }
  bargeboards(east, halfSpan + 0.15, pitch + 0.13, ridgeY + 0.02, 0.158, 0.20, 14);

  // Projecting tiled porch, full-height posts on stone shoes and the
  // lettered tie directly above the four-panel painted door.
  const doorCentre = -0.71, threshold = 0.515;
  const porch = place(east, new THREE.Group(), doorCentre, threshold, 0);
  const paint = mats.whitePaint.clone();
  paint.color.set('#89948a');
  const panelDoor = createDoor({ w: 0.915, h: 2.01, doorMat: paint, mats: { ...mats, whitePaint: frameOak }, hasStep: false });
  place(porch, panelDoor, 0, 0, 0.01);
  place(porch, createStoneStep(1.32, 0.22, 0.69, mats), 0, -0.11, 0.30);
  place(porch, createStoneStep(1.42, 0.11, 0.21, mats), 0, -0.13, 0.72);
  for (const s of [-1, 1]) {
    const x = 0.635 * s;
    box(porch, mats.stone, x, 0.085, 0.45, 0.235, 0.62, 0.30);
    box(porch, mats.stone, x, 0.405, 0.45, 0.275, 0.095, 0.34);
    box(porch, trim, x, 0.50, 0.45, 0.15, 0.14, 0.174);
    box(porch, frameOak, x, 1.30, 0.45, 0.103, 1.52, 0.123);
    box(porch, oak, x, 2.05, 0.316, 0.122, 0.122, 0.66);
  }
  const hoodY = 2.075;
  gable(porch, 0, hoodY, 0.62, 1.53, 0.81, 0.62, oak);
  porch.add(createQuadGableRoof({
    pA0: [-0.765, 0], pA1: [0.765, 0], pB0: [-0.765, 0.62], pB1: [0.765, 0.62],
    yBase: hoodY, pitchH: 0.81, overhangEave: 0.115, overhangGable: 0.07, mats, omitGables: true
  }));
  box(porch, frameOak, 0, 2.048, 0.59, 1.41, 0.105, 0.12);
  const nameplate = new THREE.MeshStandardMaterial({
    map: mats.createSignTexture(['VINE HOUSE'], {
      w: 512, h: 80, bg: '#625845', border: null, textColor: '#fff6db', fontMain: 'bold 57px Georgia, serif'
    }), roughness: 0.82
  });
  place(porch, new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.10), nameplate), 0, 2.049, 0.654);
  bargeboards(porch, 0.845, 0.89, hoodY + 0.86, 0.705, 0.146, 7);
  box(porch, trim, 0, 2.655, 0.718, 0.077, 0.56, 0.075);
  box(porch, trim, 0, 2.39, 0.718, 0.094, 0.048, 0.095);
  place(porch, new THREE.Mesh(new THREE.SphereGeometry(0.047, 8, 6), trim), 0, 2.335, 0.718);

  // Lush trained vine on the gable, continuing the summer foliage around the NE corner
  // from the street front. A tapering trunk rises beside the door and divides at the
  // floor beam, with leafy clusters clothing the canes and stopping short of the glass.
  const caneMat = mats.treeBark.clone();
  caneMat.color.set('#776251');
  const climber = place(east, new THREE.Group(), 0, 0, 0);
  climber.name = 'Vine House gable vine';
  const gableLeafPaths = [];
  function cane(points, start, end, leafDensity = 0) {
    const path = new THREE.CatmullRomCurve3(points.map(([x, y, z = 0.106]) => new THREE.Vector3(x, y, z)));
    const steps = (points.length - 1) * 4;
    const geo = new THREE.TubeGeometry(path, steps, start, 6, false);
    const pos = geo.attributes.position;
    const p = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, centre = path.getPointAt(t);
      const scale = (1 + (end / start - 1) * t) * (1 + 0.055 * Math.sin(t * 51));
      for (let k = i * 7; k < i * 7 + 7; k++) {
        p.fromBufferAttribute(pos, k).sub(centre).multiplyScalar(scale).add(centre);
        pos.setXYZ(k, p.x, p.y, p.z);
      }
    }
    climber.add(new THREE.Mesh(geo, caneMat));
    if (leafDensity > 0) gableLeafPaths.push({ path, density: leafDensity, start, end });
  }
  cane([[0.25, 0.25], [0.29, 0.68], [0.20, 1.22, 0.16], [0.32, 1.45],
    [0.35, 1.99], [0.43, 2.34], [0.63, 2.61], [0.60, 2.75]], 0.083, 0.031, 0.45);
  cane([[0.60, 2.75], [0.36, 3.03], [0.07, 3.54], [0, 3.80], [-0.29, 4.23],
    [-0.39, 4.72], [-0.59, 4.98], [-0.56, 5.64], [-0.89, 6.20],
    [-0.64, 6.61], [-0.18, 6.82], [0.19, 6.70]], 0.030, 0.008, 1.0);
  cane([[0.59, 2.72], [1.08, 2.60], [1.61, 2.90], [1.86, 3.47],
    [1.77, 3.86], [1.94, 4.58], [1.91, 5.03], [1.42, 5.23],
    [1.19, 5.76], [0.82, 6.07], [0.60, 6.62], [0.31, 6.78]], 0.033, 0.007, 1.05);
  cane([[1.61, 2.90], [2.13, 2.70], [2.72, 2.89], [3.04, 2.93],
    [3.18, 2.81, 0.04], [3.24, 3.02, -0.20], [3.27, 3.26, -0.59]], 0.020, 0.009, 1.35);
  const shoots = [
    [[0.35, 1.99], [0.18, 2.44], [-0.07, 2.82], [-0.16, 3.20], [-0.58, 3.42]],
    [[0, 3.80], [0.38, 4.18], [0.54, 4.73], [0.99, 5.11], [1.47, 5.63]],
    [[-0.39, 4.72], [-0.84, 4.98], [-1.52, 5.12], [-1.91, 5.45], [-2.08, 5.90]],
    [[-0.56, 5.64], [-1.06, 5.68], [-1.43, 5.43], [-2.32, 5.16]],
    [[1.61, 2.90], [1.30, 3.39], [1.02, 3.78], [0.58, 4.03]],
    [[1.61, 2.90], [2.21, 3.19], [2.56, 3.51], [2.89, 3.58]],
    [[1.94, 4.58], [2.28, 4.42], [2.63, 4.55], [2.92, 4.42]],
    [[1.91, 5.03], [2.04, 5.41], [2.32, 5.56]],
    [[0.36, 3.03], [0.70, 2.87], [1.16, 2.99], [1.42, 3.38]]
  ];
  for (const shoot of shoots) {
    cane(shoot, 0.014, 0.004, 0.95);
    for (let i = 1; i < shoot.length - 1; i++) {
      const [x, y] = shoot[i], s = i % 2 ? -1 : 1;
      cane([[x, y], [x + 0.09 * s, y + 0.09, 0.14], [x + 0.074 * s, y + 0.16, 0.16],
        [x + 0.17 * s, y + 0.235, 0.12]], 0.008, 0.002, 0.70);
    }
  }
  // Clothe the gable canes and corner wrap in matching summer vine foliage (continuous with vineFront!)
  {
    let gSeed = 19058;
    const gRand = () => {
      gSeed = (Math.imul(gSeed, 1664525) + 1013904223) >>> 0;
      return gSeed / 4294967296;
    };
    const gableLeafGeo = getSharedLeafClusterGeo();
    const gableGreens = [mats.foliageDark, mats.hedgeLeafMid, mats.foliageMid, mats.foliageLight];
    const clearOfOpenings = (fx, fy) => {
      // Ground 3-light casement (1.13, 1.91, 1.43 x 0.95)
      if (Math.abs(fx - 1.13) < 0.80 && Math.abs(fy - 1.91) < 0.56) return false;
      // 1st-floor 2-light casements (-1.22 & 1.315, y=4.375, 0.80 x 0.94)
      if (Math.abs(fy - 4.375) < 0.56 && (Math.abs(fx + 1.22) < 0.50 || Math.abs(fx - 1.315) < 0.50)) return false;
      // Attic 2-light casement (0, 5.755, 0.88 x 0.95)
      if (Math.abs(fx) < 0.54 && Math.abs(fy - 5.755) < 0.56) return false;
      // Porch hood & VINE HOUSE nameplate
      if (fx > -1.52 && fx < 0.12 && fy > 0.35 && fy < 3.05) return false;
      // Stay cleanly inside the pitched gable roof line
      if (fy > eaves && Math.abs(fx) > halfSpan * (1 - (fy - eaves) / pitch) - 0.14) return false;
      return true;
    };

    const addGableFrond = (fx, fy, fz, sizeScale = 1.0) => {
      if (fz > -0.05 && !clearOfOpenings(fx, fy)) return;
      const sz = (0.28 + gRand() * 0.24) * sizeScale;
      const frond = new THREE.Mesh(gableLeafGeo, gableGreens[Math.floor(gRand() * gableGreens.length)]);
      frond.position.set(fx, fy, fz);
      frond.rotation.set((gRand() - 0.5) * 1.1, (gRand() - 0.5) * 1.1, (gRand() - 0.5) * 1.1);
      frond.scale.set(sz, sz * 1.06, sz * 0.44);
      climber.add(markDetailNoShadow(frond));
    };

    // 1. Dense foliage bridge wrapping seamlessly around the NE corner from vineFront onto the east gable!
    for (let y = 2.68; y < eaves - 0.05; y += 0.19) {
      for (let x = halfSpan - 1.05; x <= halfSpan + 0.10; x += 0.20) {
        const cornerBoost = Math.max(0, 1 - (halfSpan - x) / 1.15);
        if (gRand() > 0.42 + cornerBoost * 0.52) continue;
        const fx = x + (gRand() - 0.5) * 0.14;
        const fy = y + (gRand() - 0.5) * 0.14;
        const fz = x > halfSpan - 0.05
          ? 0.08 - (x - (halfSpan - 0.05)) * 1.4 - gRand() * 0.18
          : 0.14 + gRand() * 0.12;
        addGableFrond(fx, fy, fz, 1.05 + cornerBoost * 0.28);
      }
    }

    // 2. Organic leaf clusters clothing every trained cane, shoot & spur across the gable wall!
    for (const { path, density } of gableLeafPaths) {
      const len = path.getLength();
      const count = Math.max(3, Math.round(len * 5.8 * density));
      for (let k = 0; k <= count; k++) {
        const t = k / count;
        const pt = path.getPointAt(t);
        // Keep the woody lower trunk base slightly visible near the soil bed
        if (pt.y < 1.35 && gRand() < 0.72) continue;
        const layers = pt.y > 5.8 ? 1 : (gRand() < 0.55 ? 2 : 1);
        for (let m = 0; m < layers; m++) {
          const spread = pt.y > 5.5 ? 0.16 : 0.24;
          const fx = pt.x + (gRand() - 0.5) * spread * 2;
          const fy = pt.y + (gRand() - 0.5) * spread * 1.6;
          const fz = pt.z + 0.03 + gRand() * 0.09;
          const taper = pt.y > 6.1 ? 0.76 : (pt.x > 1.8 ? 1.12 : 0.94);
          addGableFrond(fx, fy, fz, taper);
        }
      }
    }
  }
  const bed = box(east, mats.gardenSoil, 1.48, 0.31, 0.14, 2.32, 0.077, 0.28);
  bed.rotation.z = -0.025;
  const leaf = getSharedLeafClusterGeo();
  for (let i = 0; i < 31; i++) {
    const x = 0.36 + i * 0.075;
    const plant = new THREE.Mesh(leaf, i % 3 ? mats.foliageDark : mats.foliageMid);
    place(east, markDetailNoShadow(plant), x, 0.47 - 0.025 * x, 0.19 + 0.04 * Math.sin(i), i * 2.4);
    plant.scale.set(0.20, 0.23 + 0.11 * Math.sin(i * 0.82), 0.16);
  }

  // Right-hand house. Hood to the left, tall three-light casements to the
  // right, and a single narrow light above the porch. Two bays face the yard.
  const doorX = -0.245 * gableW, windowX = 0.175 * gableW;
  entrance(neighbour, doorX, 0.15, 0, { hood: true, fanlight: true });
  casement(neighbour, doorX, 4.62, 0.46, 1.44, 1, 0, { dark: true });
  for (const y of [1.74, 4.62]) {
    casement(neighbour, windowX, y, 1.35, 1.53, 3, 0, { dark: true });
    for (const x of [0.24, 0.74]) casement(west, (front - rear) * x, y, 1.0, 1.45, 2, 0, { dark: true });
  }

  // Braced lower panels, a four-light attic casement and a short king post.
  const panel = gableW / 8;
  const collarY = gableH + 0.855;
  const rafterY = x => gableH + gablePitch * (1 - 2 * Math.abs(x) / gableW);
  timber(neighbour, -gableW / 2, gableH, gableW / 2, gableH, 0.025, 0.114);
  timber(neighbour, -3 * panel, collarY, 3 * panel, collarY, 0.026, 0.10);
  for (let i = -3; i <= 3; i++) {
    const x = i * panel;
    timber(neighbour, x, gableH, x, i === 0 ? collarY : rafterY(x), 0.028);
    if (Math.abs(i) < 3) {
      for (const s of [-1, 1]) timber(neighbour, x, collarY - 0.42, x + s * 0.36, collarY, 0.024, 0.076);
    }
  }
  for (const s of [-1, 1]) {
    timber(neighbour, s * panel, gableH + 1.66, s * 2.09 * panel, gableH + 1.66, 0.026);
  }
  const headY = gableH + 2.37;
  timber(neighbour, -1.29 * panel, headY, 1.29 * panel, headY, 0.026, 0.10);
  timber(neighbour, 0, headY, 0, gableH + gablePitch, 0.028);
  casement(neighbour, 0, (collarY + headY) / 2, panel * 1.82, 1.36, 4, 0, { arch: false, dark: true });

  // Half-round gutters above the projecting floor and on the yard elevation.
  function gutter(face, width, height) {
    addIronGutter(face,mats,[0,height-.13,.21],[width,height-.13,.21]);
  }
  gutter(vineFront, vineW, eaves);
  gutter(west, front - rear, gableH);
  place(vineFront, createDownpipe(eaves-.27, mats, .124), vineW - 0.10, 0.14, 0.086);
  place(west, createDownpipe(gableH-.13, mats, .135), 0.086, 0, 0.075);

  // Train the vine over the jetty and along the eaves of Vine House only.
  // All runners and leaf clusters use distances from its left corner.
  const vines = new THREE.Group();
  vines.name = 'Vine House climber';
  vineFront.add(vines);
  const runner = (points, radius) => {
    const path = new THREE.CatmullRomCurve3(points.map(([u, y, z = 0.103]) =>
      new THREE.Vector3(u * vineW, y, z)));
    vines.add(new THREE.Mesh(new THREE.TubeGeometry(path, 30, radius, 6), oak));
  };
  runner([[0.938, 0.20, -0.16], [0.925, 1.36, -0.17], [0.935, 2.38, -0.16],
    [0.925, 2.56, 0.105], [0.93, 3.05], [0.895, 3.66], [0.91, 4.79]], 0.043);
  runner([[0.932, 2.87], [0.84, 3.08], [0.70, 2.93], [0.56, 3.12],
    [0.45, 2.90], [0.27, 3.11], [0.11, 2.96], [0.02, 3.53]], 0.028);
  runner([[0.895, 3.66], [0.865, 4.71], [0.745, 4.945], [0.44, 4.89],
    [0.237, 4.94], [0.094, 4.55], [0.023, 4.17]], 0.022);
  runner([[0.555, 3.12], [0.468, 3.57], [0.51, 4.15], [0.44, 4.89]], 0.019);
  runner([[0.27, 3.11], [0.165, 3.66], [0.135, 4.25], [0.09, 4.58]], 0.017);

  let seed = 19054;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const leafGeo = getSharedLeafClusterGeo();
  const greens = [mats.foliageDark, mats.hedgeLeafMid, mats.foliageMid, mats.foliageLight];
  for (let x = 0.02; x < vineW - 0.50; x += 0.17) {
    const fringe = 3.04 + 0.17 * Math.sin(2.8 * x) + 0.12 * Math.cos(7 * x)
      - (x < 0.88 || x > vineW - 1.2 ? 0.39 : 0);
    for (let y = fringe; y < eaves - 0.015; y += 0.18) {
      const fx = x + (random() - 0.5) * 0.16;
      const fy = y + (random() - 0.5) * 0.14;
      if (Math.abs(fy - upperY) < 0.665 && bays.some(bay => Math.abs(fx - bay) < 0.76)) continue;
      if (random() < 0.11 || (y === fringe && random() < 0.30)) continue;
      const size = 0.39 + random() * 0.36;
      const frond = new THREE.Mesh(leafGeo, greens[Math.floor(random() * greens.length)]);
      frond.position.set(fx, fy, 0.15 + 0.065 * Math.sin(x * 4 + y) + random() * 0.15);
      frond.rotation.set(random() - 0.5, random() - 0.5, random() - 0.5);
      frond.scale.set(size, size * 1.08, size * 0.43);
      vines.add(markDetailNoShadow(frond));
    }
  }

  return setShadow(g, true, true);
}

// 5. HISTORIC STEEP-ROOFED BRICK COTTAGE IMMEDIATELY RIGHT OF LION ARCHWAY (100% flush with arch pier — exact archival photo!)
function buildBreweryFrontCottages(mats) {
  const g = new THREE.Group();
  const w = SQUARE_BUILDINGS.frontCottages.w; // 9.12m (scaled down ~20%)
  const d = SQUARE_BUILDINGS.frontCottages.d; // 5.28m
  const sx = w / 11.40; // 0.80 horizontal proportion scale
  const h = 3.85; // low 1.5-storey cottage eaves with 2nd storey tucked into the steep roof space
  const frontZ = d / 2;

  const body = createBrickBox(w, h, d, mats, 'brickBrewery');
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Steep traditional Buckinghamshire clay-tile cottage roof: ridgeline at 3.85 + 4.00 = 7.85m (~1 ft / 0.30m above the Lion on the Arch at 7.55m!)
  const pitchH = 4.00;
  const roof = createGableRoof({
    width: d, length: w, pitchHeight: pitchH,
    overhangX: 0.22, overhangZ: 0.14,
    mats, roofSet: 'clayTile', gableBrickType: 'brickBrewery'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  // Authentic Buckinghamshire timber-framed gable end walls (dark weathered oak supports with red-brick nogging infill!)
  {
    const timberMat = mats.woodDark;
    const beamT = 0.08; // projects ~5cm proud of the brick nogging for crisp shadow relief
    const addTimberBar = (side, y0, z0, y1, z1, thick = 0.14) => {
      const len = Math.hypot(y1 - y0, z1 - z0);
      if (len < 0.05) return;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(beamT, thick, len), timberMat);
      bar.position.set(side * (w / 2 + beamT * 0.32), (y0 + y1) / 2, (z0 + z1) / 2);
      bar.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
      g.add(bar);
    };

    const halfD = d / 2;
    const roofYAtZ = (z) => h + pitchH * Math.max(0, 1 - Math.abs(z) / halfD);

    for (const side of [-1, 1]) {
      // 1) Lower box-framed wall (y = 0 .. 3.85m) over brick infill: sole plate, mid-rail, eaves tie-beam, corner posts, studs & wind-braces
      addTimberBar(side, 0.24, -halfD, 0.24, halfD, 0.15);          // Sole plate
      addTimberBar(side, 2.04, -halfD, 2.04, halfD, 0.16);          // Mid-height bressummer rail
      addTimberBar(side, h - 0.04, -halfD - 0.04, h - 0.04, halfD + 0.04, 0.19); // Heavy eaves tie-beam

      // Corner posts & 3 intermediate vertical studs
      for (const [sz, st] of [
        [-halfD + 0.09, 0.18],
        [-halfD * 0.50, 0.14],
        [0, 0.15],
        [halfD * 0.50, 0.14],
        [halfD - 0.09, 0.18]
      ]) {
        addTimberBar(side, 0.22, sz, h - 0.04, sz, st);
      }

      // Traditional angled oak corner wind-braces in upper left & right bays
      addTimberBar(side, 2.06, -halfD + 0.10, h - 0.08, -halfD + 1.05, 0.13);
      addTimberBar(side, 2.06, halfD - 0.10, h - 0.08, halfD - 1.05, 0.13);

      // 2) Steep gable triangle framing (y = 3.85 .. 7.85m) over brick nogging infill:
      //    Raking principal rafters / verge timbers framing both slopes
      addTimberBar(side, h - 0.04, -halfD - 0.04, h + pitchH, 0, 0.16);
      addTimberBar(side, h - 0.04, halfD + 0.04, h + pitchH, 0, 0.16);

      // Horizontal collar beam (at 48% gable height) & upper purlin collar (at 76% gable height)
      const collarY = h + pitchH * 0.48;
      const collarHalfZ = halfD * (1 - 0.48);
      addTimberBar(side, collarY, -collarHalfZ, collarY, collarHalfZ, 0.16);

      const upperCollarY = h + pitchH * 0.76;
      const upperHalfZ = halfD * (1 - 0.76);
      addTimberBar(side, upperCollarY, -upperHalfZ, upperCollarY, upperHalfZ, 0.13);

      // Central king post rising from tie-beam all the way to ridge apex
      addTimberBar(side, h - 0.04, 0, h + pitchH - 0.06, 0, 0.15);

      // Queen posts & outer vertical gable studs rising from tie-beam up to the raking rafters
      for (const frac of [-0.46, 0.46, -0.74, 0.74]) {
        const gz = halfD * frac;
        addTimberBar(side, h - 0.04, gz, roofYAtZ(gz) - 0.04, gz, Math.abs(frac) < 0.5 ? 0.14 : 0.12);
      }

      // Diagonal V-braces flanking the king post between tie-beam and collar beam
      addTimberBar(side, h + 0.02, -0.06, collarY - 0.04, -collarHalfZ * 0.78, 0.12);
      addTimberBar(side, h + 0.02, 0.06, collarY - 0.04, collarHalfZ * 0.78, 0.12);
    }
  }

  addIronGutter(g,mats,[-w/2-.11,h-.02,frontZ+.27],[w/2+.11,h-.02,frontZ+.27]);


  // Prominent brick chimney stack with 2 terracotta pots rising above the 7.85m ridge (~1/3 in from Lion Arch gable)
  const chim = createChimneyStack({ w: 1.18, d: 0.76, h: 2.05, pots: 2, mats });
  chim.position.set(-1.85 * sx, h + pitchH - 1.10, 0.05);
  g.add(chim);

  // All three window heads finish 5 cm below the eaves.
  const windowHead = h - 0.05;
  const windowHeight = 0.90;
  for (const [x, width] of [[-3.38, 1.16], [0.22, 1.18], [3.48, 1.16]]) {
    const win = createWindow({ w: width, h: windowHeight, style: 'sash', lights: 2, mats, hasArchLintel: false });
    win.position.set(x * sx, windowHead - windowHeight / 2, frontZ + 0.02);
    g.add(win);
  }

  // GROUND FLOOR LEFT BAY: Quaint multi-pane white parlor window behind low lush dark-green shrub hedge
  const leftParlorWin = createWindow({ w: 1.14, h: 1.18, style: 'sash', lights: 2, mats, hasArchLintel: false });
  leftParlorWin.position.set(-3.22 * sx, 1.35, frontZ + 0.02);
  g.add(leftParlorWin);

  // Low clipped dark leafy hedge/shrub border along the front base of the left bay
  {
    const hW = 4.32 * sx, hH = 0.62, hD = 0.46, hX = -3.38 * sx, hZ = frontZ + 0.25;
    const hCore = new THREE.Mesh(new THREE.BoxGeometry(hW, hH * 0.86, hD * 0.84), mats.hedgeCore);
    hCore.position.set(hX, hH * 0.43, hZ);
    hCore.castShadow = true;
    hCore.receiveShadow = true;
    g.add(hCore);
    const hedgePts = [];
    for (let i = 0; i < 8; i++) {
      const px = hX - hW / 2 + 0.18 + (i / 7) * (hW - 0.36);
      hedgePts.push([px, 0.31 + (i % 2) * 0.07, hZ + 0.08, 0.35]);
      hedgePts.push([px, 0.50 + ((i + 1) % 2) * 0.06, hZ - 0.04, 0.31]);
    }
    g.add(createIvyCluster(hedgePts, mats, 0.21, 141));
  }

  // GROUND FLOOR DOOR #1 (cottage doorway beside the left hedge, with pale stone doorstep!)
  const door1 = createDoor({ w: 0.88, h: 2.02, mats, doorMat: mats.woodDark });
  door1.position.set(-0.46 * sx, 0, frontZ + 0.02);
  g.add(door1);
  const step1 = createStoneStep(1.00, 0.07, 0.30, mats);
  step1.position.set(-0.46 * sx, 0.035, frontZ + 0.15);
  g.add(step1);

  // GROUND FLOOR RIGHT HALF: Two cozy 3-light white casement windows on low dark plinths with DOOR #2 between them!
  const rightWinSpecs = [
    { x: 1.14 * sx, w: 1.38, h: 1.18 },
    { x: 4.26 * sx, w: 1.34, h: 1.18 }
  ];
  for (const rw of rightWinSpecs) {
    const plinth = createBrickBox(rw.w + 0.12, 0.70, 0.18, mats, 'brickChimney');
    plinth.position.set(rw.x, 0.35, frontZ + 0.08);
    g.add(plinth);
    const sillBar = new THREE.Mesh(new THREE.BoxGeometry(rw.w + 0.18, 0.055, 0.24), mats.woodDark);
    sillBar.position.set(rw.x, 0.72, frontZ + 0.10);
    g.add(sillBar);
    const rWin = createWindow({ w: rw.w, h: rw.h, style: 'sash', lights: 3, mats, hasArchLintel: false });
    rWin.position.set(rw.x, 1.35, frontZ + 0.02);
    g.add(rWin);
  }

  // GROUND FLOOR DOOR #2 (cottage door nestled between the two right-hand windows!)
  const door2 = createDoor({ w: 0.88, h: 2.02, mats, doorMat: mats.woodDark });
  door2.position.set(2.74 * sx, 0, frontZ + 0.02);
  g.add(door2);
  const step2 = createStoneStep(0.98, 0.07, 0.28, mats);
  step2.position.set(2.74 * sx, 0.035, frontZ + 0.14);
  g.add(step2);

  // LUSH CLIMBING IVY / CREEPER GARLAND scaled cleanly to the 1.5-storey cottage facade!
  g.add(createIvyCluster([
    [-5.15 * sx, 1.18, frontZ + 0.17, 0.56],
    [-5.05 * sx, 1.98, frontZ + 0.19, 0.62],
    [-4.85 * sx, 2.74, frontZ + 0.17, 0.58],
    [-4.30 * sx, 2.34, frontZ + 0.19, 0.58],
    [-3.22 * sx, 2.32, frontZ + 0.17, 0.54],
    [-1.95 * sx, 1.24, frontZ + 0.19, 0.62],
    [-1.78 * sx, 2.08, frontZ + 0.21, 0.70],
    [-1.65 * sx, 2.82, frontZ + 0.19, 0.66],
    [-1.55 * sx, 3.38, frontZ + 0.17, 0.56],
    [-0.65 * sx, 2.52, frontZ + 0.19, 0.58],
    [0.25 * sx, 2.48, frontZ + 0.19, 0.56],
    [1.18 * sx, 2.50, frontZ + 0.19, 0.58],
    [2.05 * sx, 2.88, frontZ + 0.19, 0.62],
    [2.65 * sx, 2.46, frontZ + 0.19, 0.56],
    [3.55 * sx, 2.42, frontZ + 0.19, 0.56],
    [4.45 * sx, 2.46, frontZ + 0.19, 0.56],
    [5.12 * sx, 2.82, frontZ + 0.17, 0.58],
    [5.18 * sx, 2.12, frontZ + 0.17, 0.52],
    [1.05 * sx, 0.36, frontZ + 0.21, 0.26],
    [4.22 * sx, 0.36, frontZ + 0.21, 0.26]
  ], mats, 0.21, 99));

  // LOW WEATHERED BRICK GARDEN/YARD BOUNDARY WALL extending neatly from the cottage's right corner
  {
    const wallW = 0.90;
    const wallH = 1.80;
    const sideWall = createBrickBox(wallW, wallH, 0.34, mats, 'brickBrewery');
    sideWall.position.set(w / 2 + wallW / 2, wallH / 2, frontZ - 0.17);
    sideWall.userData.isSquareCollider = true;
    g.add(sideWall);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(wallW + 0.08, 0.08, 0.42), mats.stone);
    coping.position.set(w / 2 + wallW / 2, wallH + 0.04, frontZ - 0.17);
    g.add(coping);
  }

  // ATTACHED SHALLOWER 2-STOREY REAR BUILDING INSIDE THE BREWERY YARD (flush against rear -Z wall, same orientation & roof pitch!)
  // Same eaves/upper-storey height as Brewery Cottage (3.85m), half the depth (2.65m vs 5.28m) so the ~54 deg slate roof ridge stays much lower (5.89m vs 7.85m),
  // with a single-pane top-right upstairs window (viewed from yard) and a low eaves-mounted brick chimney!
  {
    const rearW = 8.28;      // spans almost the entire Brewery Cottage rear width (flush with -X gable, clear of 439A!)
    const rearD = 2.65;      // much shallower than Brewery Cottage's 5.28m depth!
    const rearH = h;         // 3.85m — matches Brewery Cottage's upper-storey eaves height!
    const rearPitchH = 2.04; // ~54 deg steep pitch matching Brewery Cottage's 54.4 deg roof -> lower 5.89m ridge!
    const rearCx = -0.40;    // spans x in [-4.54, +3.74] — flush with Brewery Cottage north gable, clear of 439A NW wall!
    const overlap = 0.16;    // bonded cleanly into Brewery Cottage rear wall (-d/2) with zero gap
    const rearCz = -d / 2 - rearD / 2 + overlap;
    const rearBackZ = -d / 2 - rearD + overlap; // -5.13m facing straight into the Brewery Yard (-Z)
    const footing = 1.15;    // deep masonry footing into sloped brewery yard terrain

    const rearBody = createBrickBox(rearW, rearH + footing, rearD, mats, 'brickBrewery');
    rearBody.position.set(rearCx, (rearH - footing) / 2, rearCz);
    rearBody.userData.isSquareCollider = true;
    g.add(rearBody);

    // Matching steep Welsh slate gable roof oriented identically (ridge running parallel along local X)
    const rearRoof = createGableRoof({
      width: rearD, length: rearW, pitchHeight: rearPitchH,
      overhangX: 0.16, overhangZ: 0.12,
      mats, roofSet: 'slateTile', gableBrickType: 'brickBrewery'
    });
    rearRoof.rotation.y = Math.PI / 2;
    rearRoof.position.set(rearCx, rearH, rearCz);
    g.add(rearRoof);

    // Lower rear eaves brick chimney stack rising modestly through the rear eaves edge
    const chimX = rearCx + 0.15;
    const rearChim = createChimneyStack({ w: 0.84, d: 0.64, h: 1.75, pots: 2, mats, embed: 0.25 });
    rearChim.position.set(chimX, rearH - 0.25, rearBackZ + 0.30);
    g.add(rearChim);

    // Rear eaves gutters (neatly interrupted on either side of the eaves chimney) & curved-shoe rainwater downpipe
    const dripZ = rearBackZ-.21;
    for (const side of [-1,1]) {
      addIronGutter(g,mats,[rearCx+side*(rearW/2+.10),rearH-.02,dripZ],
        [chimX+side*.44,rearH-.02,dripZ]);
    }
    const rearPipe = createDownpipe(rearH-.02, mats, .14);
    rearPipe.position.set(rearCx - rearW / 2 + 0.18, 0, rearBackZ - 0.07);
    rearPipe.rotation.y = Math.PI; // points 90-degree rainwater bend outward (-Z) into the yard!
    g.add(rearPipe);

    // Rear yard facade (z = rearBackZ, facing -Z): when viewed from inside the brewery yard looking +Z,
    // viewer RIGHT = -X (Lion Arch side) and viewer LEFT = +X (439A side)!
    // Single-pane-wide upstairs window at the TOP RIGHT (no lower-storey windows)
    const rearTopRightWin = createWindow({ w: 0.62, h: 0.98, style: 'sash', lights: 1, mats, hasArchLintel: true });
    rearTopRightWin.position.set(rearCx - 2.65, 3.04, rearBackZ - 0.03);
    rearTopRightWin.rotation.y = Math.PI;
    g.add(rearTopRightWin);

    const rearDoor = createDoor({ w: 0.86, h: 1.96, mats, doorMat: mats.woodDark, hasStep: false, hasFanlight: false });
    rearDoor.position.set(rearCx + 2.85, 0.04, rearBackZ - 0.03);
    rearDoor.rotation.y = Math.PI;
    g.add(rearDoor);
    const rearStep = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.09, 0.28), mats.stone);
    rearStep.position.set(rearCx + 2.85, 0.045, rearBackZ - 0.14);
    g.add(rearStep);
  }

  setShadow(g, true, true);
  return g;
}

// 5A-2. DUKE STREET EAST BUILDING LEFT OF MANAGER'S RESIDENCE (fills trapezoidal gap to dukeEast[0]!)
function buildDukeStreetThreeCottages(mats) {
  const g = new THREE.Group();
  const cfg = SQUARE_BUILDINGS.dukeEastCottages;
  const w = cfg.w;
  const d = cfg.d;
  const sx = w / 12.935; // proportional facade scale so openings fit the exact width flush!
  const groundH = 2.74;
  const upperH = 2.48;
  const h = groundH + upperH; // 5.22m eaves
  const frontZ = d / 2;

  // Exact trapezoidal footprint [pBL, pBR, pFR, pFL] derived directly from cfg.polyWorld (flush to dukeEast[0] & Manager's Residence!)
  const cc = Math.cos(cfg.rotY), ss = Math.sin(cfg.rotY);
  const toLocal = ([wx, wz]) => {
    const dx = wx - cfg.x, dz = wz - cfg.z;
    return [dx * cc - dz * ss, dx * ss + dz * cc];
  };
  const [pBL, pBR, pFR, pFL] = cfg.polyWorld.map(toLocal);
  const cottagePoly = [pBL, pBR, pFR, pFL];

  // Continuous lime render across both storeys above the brick plinth.
  const {shopW, jamb, turn, returnZ, depth} = cfg.display;
  const shopX = (w-shopW)/2;
  const plinthH = .62, head = 2.37;
  // Leave a real opening through both the brick base and the rendered wall.
  const recessed = [pBL,pBR,pFR,
    [shopX+.53,frontZ],[shopX+.53,frontZ-.16],
    [shopX+1.14,frontZ-.16],[shopX+1.14,frontZ-1.95],
    [shopX-1.14,frontZ-1.95],[shopX-1.14,frontZ-.16],
    [shopX-.53,frontZ-.16],[shopX-.53,frontZ],pFL];
  const plinth = createPolygonPrism(recessed,plinthH,mats,'brickWarm',0);
  const lower = createPolygonPrism(recessed,head-plinthH,mats,'brickWarm',0);
  lower.position.y = plinthH;
  const walls = createPolygonPrism(cottagePoly,h-head,mats,'brickWarm',0);
  walls.position.y = head;
  const render = mats.creamRender.clone();
  render.color.set('#f3efe4');
  for (const part of [plinth,lower,walls]) {
    part.traverse(ch => {
      if (!ch.isMesh) return;
      if (part !== plinth) ch.material = render;
      ch.userData.isSquareCollider = true;
    });
    g.add(part);
  }

  // 3. STEEP AGED CLAY-TILE PITCHED ROOF + black eaves gutter + brick chimney
  const roof = createQuadGableRoof({
    pA0: pBL, pA1: pFL,
    pB0: pBR, pB1: pFR,
    yBase: h, pitchH: 2.55, gutterEdge: 2,
    overhangEave: 0.22, overhangGable: 0.04,
    roofSet: 'clayTile', gableBrickType: 'brickWarm', mats
  });
  g.add(roof);

  const chim = createChimneyStack({ w: 0.96, d: 0.68, h: 2.05, pots: 2, mats });
  chim.position.set(-2.0 * sx, h + 1.85, -0.2);
  g.add(chim);

  // Three sashes under the eaves. The two on the left align with
  // the domestic window and entrance, the third with the shop door.
  const houseX = -1.19;
  for (const [x,y,width,height,lift] of [
    [-4.20,4.23,1.31,1.58,.14], [houseX,4.23,1.34,1.58,.11],
    [shopX,4.23,1.50,1.58,.16], [-4.20,1.69,1.23,1.77,.15]
  ]) {
    const sash = new THREE.Group();
    sash.position.set(x,y,frontZ+.02);
    g.add(sash);
    const seatFrame = attachWindowRecess(sash,{w:width,h:height,backingMat:mats.windowInteriorBacking});
    const sill = createStoneSill(width + .22, .105, .26, mats, { alignOut: 0.10 });
    sill.position.set(0, -height / 2 - .050, -.030);
    sash.add(sill);
    function rail(parent,x,y,z,w,h) {
      block(mats.whitePaint,x,y,z,w,h,.022,parent).renderOrder = RECESSED_WINDOW_ORDER;
    }
    const innerW=width-.09, innerH=height-.09;
    for (const side of [-1,1]) {
      rail(sash,side*(width-.045)/2,0,-.025,.045,height);
      rail(sash,0,side*(height-.045)/2,-.025,innerW,.045);
    }
    // The lower six-pane sash slides behind the fixed upper sash.
    const leafH=innerH/2+.022;
    for (const upper of [true,false]) {
      const panel=new THREE.Group();
      panel.position.set(0,upper ? (innerH-leafH)/2 : (leafH-innerH)/2+lift,upper ? -.046 : -.084);
      sash.add(panel);
      for (const side of [-1,1]) {
        rail(panel,side*(innerW-.035)/2,0,0,.035,leafH);
        rail(panel,0,side*(leafH-.046)/2,0,innerW-.07,.046);
        rail(panel,side*(innerW-.07)/6,0,0,.018,leafH-.092);
      }
      rail(panel,0,0,.001,innerW-.07,.018);
      const pane=new THREE.Mesh(new THREE.PlaneGeometry(innerW-.07,leafH-.092),mats.windowGlassPlain);
      pane.position.z=-.012;
      panel.add(pane);
    }
    seatFrame(-.014);
  }

  // Duke Street photograph: two tall glazed cases, with the entrance
  // recessed between their glazed returns and small lights above.
  const frontage = new THREE.Group();
  frontage.position.set(shopX,0,frontZ);
  g.add(frontage);
  const shop = new THREE.Group();
  shop.name = 'Duke Street — Adcock shopfront';
  frontage.add(shop);
  const timber = mats.woodDark;
  const enamel = new THREE.MeshStandardMaterial({color:'#302a24',roughness:.64});
  const shade = new THREE.MeshStandardMaterial({color:'#171612',roughness:1});
  const glass = new THREE.MeshStandardMaterial({
    color:'#aec6cd', transparent:true, opacity:.18, metalness:.32, roughness:.14, depthWrite:false
  });
  function block(mat,x,y,z,width,height,depth,parent=shop) {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),mat);
    piece.position.set(x,y,z);
    parent.add(piece);
    return piece;
  }
  const paper = new THREE.MeshStandardMaterial({color:'#d8ccb0',roughness:.95});
  const wares = ['#9e673e','#37504c','#78392a','#d1b579','#576076'].map(color =>
    new THREE.MeshStandardMaterial({color,roughness:.62}));
  // Separate panelled house door with two worn stone steps and a shallow hood.
  const dx = houseX-shopX;
  const houseDoor = createDoor({w:1.02,h:2.11,doorMat:timber,mats,hasStep:false});
  houseDoor.traverse(part => { if (part.material === mats.whitePaint) part.material = timber; });
  houseDoor.position.set(dx,.34,.085);
  frontage.add(houseDoor);
  // Pavement is about .10 here. Keep both rises close to .12 and retain
  // the original projection onto the footway and the .34 door level.
  const lowerStep = createStoneStep(1.28,.17,.62,mats);
  lowerStep.position.set(dx,.135,.33);
  const upperStep = createStoneStep(1.22,.13,.35,mats);
  upperStep.position.set(dx,.275,.195);
  frontage.add(lowerStep,upperStep);
  block(shade,dx,2.64,.10,1.18,.34,.07,frontage);
  block(glass,dx,2.64,.15,1.04,.27,.01,frontage);
  block(timber,dx,2.82,.22,1.33,.09,.43,frontage);
  block(mats.stone,dx,2.89,.24,1.44,.065,.51,frontage);

  const bottom = .52, top = 3.01, transom = 2.63;
  // Bring the outer face of the bay posts to the residence corner.
  // All display contents share this depth scale, independent of the house door.
  shop.scale.z = cfg.bayProjection / (depth + .045);
  const bayW = shopW/2-turn;
  // Quarter-elliptical returns, tangent to the front and the door jamb.
  // Extrude the same plan for each rail so it follows the curved glass.
  function bayReturn(side,material,y,height,lip,solid=false) {
    const shape = new THREE.Shape();
    const arc = (offset,reverse) => {
      for (let i=0;i<=16;i++) {
        const theta=(reverse ? 16-i : i)*Math.PI/32;
        const x=side*(turn-(turn-jamb+offset*shop.scale.z)*Math.cos(theta));
        const z=returnZ+(depth-returnZ+offset)*Math.sin(theta);
        if (!reverse && !i) shape.moveTo(x,-z);
        else shape.lineTo(x,-z);
      }
    };
    arc(lip,false);
    if (solid) {
      shape.lineTo(side*turn,0);
      shape.lineTo(side*jamb,0);
    } else arc(-lip,true);
    shape.closePath();
    const piece = new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{
      depth:height,bevelEnabled:false
    }),material);
    piece.rotation.x=-Math.PI/2;
    piece.position.y=y-height/2;
    shop.add(piece);
  }
  // Keep the doorway in full-depth coordinates, outside the shallow bay scale.
  for (const side of [-1,1]) {
    block(shade,side*(shopW/2+.51)/2,1.59,.077,shopW/2-.51,2.84,.044);
    block(timber,side*.51,1.34,-.045,.09,2.06,.236,frontage);
    block(timber,side*1.11,1.34,-1.05,.07,2.08,1.78,frontage);
  }
  block(shade,0,2.69,.077,1.04,.64,.044);
  block(timber,0,head,.045,1.12,.09,.11,frontage);
  const shopStep = createStoneStep(1.18,.25,.58,mats);
  shopStep.position.set(0,.192,.17);
  frontage.add(shopStep);
  block(timber,0,.28,-1.01,2.24,.074,1.87,frontage);
  block(shade,0,head,-.99,2.24,.05,1.92,frontage);
  block(timber,0,1.33,-1.90,2.24,2.08,.08,frontage);
  for (let row=0;row<4;row++) {
    const y=.58+row*.406;
    block(mats.woodOak,0,y,-1.70,2.12,.045,.32,frontage);
    for (let i=0;i<10;i++) {
      const x=(i-4.5)*.202, k=(i+row*3)%wares.length, height=.17+.037*k;
      block(wares[k],x,y+.023+height/2,-1.704,.172,height,.17,frontage);
      block(paper,x,y+.023+height/2,-1.616,.126,.055,.008,frontage);
    }
  }

  // A right-hand hinge leaves the postcard rack clear on the left.
  const leaf = new THREE.Group();
  leaf.name = 'Adcock — inward-opening shop door';
  leaf.position.set(.46,.325,-.025);
  leaf.rotation.y = -Math.PI*.38;
  frontage.add(leaf);
  for (const x of [-.862,-.058]) block(timber,x,1,0,.116,2,.064,leaf);
  block(timber,-.46,.435,0,.69,.87,.055,leaf);
  for (const x of [-.646,-.274]) block(enamel,x,.43,.033,.274,.625,.023,leaf);
  for (const y of [.86,1.947]) block(timber,-.46,y,0,.7,.106,.064,leaf);
  block(glass,-.46,1.404,0,.69,.99,.009,leaf);
  block(timber,-.46,1.404,0,.032,.99,.034,leaf);
  block(timber,-.46,1.404,0,.69,.032,.034,leaf);
  const handle = new THREE.Mesh(new THREE.SphereGeometry(.036,12,8),
    new THREE.MeshStandardMaterial({color:'#be9755',metalness:.58,roughness:.34}));
  handle.position.set(-.85,.88,.058);
  leaf.add(handle);
  block(glass,0,2.52,.20,1.09,.23,.012);
  for (const x of [-.27,0,.27]) block(enamel,x,2.52,.21,.025,.23,.04);
  for (const side of [-1,1]) {
    const x = side*(shopW-bayW)/2;
    const base = block(timber,x,bottom/2,.30,bayW,bottom,.60);
    base.userData.isSquareCollider = true;
    block(mats.stone,x,bottom,.34,bayW,.07,.65);
    block(enamel,x,bottom+.055,.33,bayW,.043,.62);
    const mid=(top+bottom)/2;
    block(glass,x,mid,depth,bayW,top-bottom,.009);
    bayReturn(side,timber,bottom/2,bottom,.01,true);
    bayReturn(side,mats.stone,bottom,.07,.075,true);
    bayReturn(side,enamel,bottom+.055,.043,.05,true);
    bayReturn(side,glass,mid,top-bottom,.0045);
    const outer=side*shopW/2;
    block(glass,outer,mid,.34,.009,top-bottom,.50);
    block(timber,outer,mid,depth,.087,top-bottom,.09);
    block(timber,outer,mid,.11,.082,top-bottom,.09);
    block(enamel,outer,mid,.346,.035,top-bottom,.03);
    block(enamel,outer,mid,.22,.026,top-bottom,.027);
    block(timber,side*jamb,mid,returnZ,.084,top-bottom,.12);
    block(enamel,side*turn,mid,depth,.034,top-bottom,.05);
    // Each pair of upper lights has two opposing circular segments. Their
    // tangency falls on the centre upright, halfway up the clear glass.
    const low = transom+.03, high = top-.024;
    const centreY = (high+low)/2, rise = (high-low)/2;
    const halfSpan = bayW/6;
    const radius = (halfSpan**2 + rise**2)/(2*rise);
    const sweep = Math.asin(halfSpan/radius);
    for (const offset of [-2*halfSpan,0,2*halfSpan]) {
      for (const direction of [-1,1]) {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(radius,.006,8,36,2*sweep),enamel);
        arc.rotation.z = -direction*Math.PI/2-sweep;
        arc.position.set(x+offset,centreY+direction*radius,depth+.009);
        shop.add(arc);
      }
    }
    for (const offset of [-2*halfSpan,-halfSpan,0,halfSpan,2*halfSpan]) {
      block(enamel,x+offset,centreY,depth,.018,high-low,.034);
    }
    for (let i=1;i<5;i++) {
      block(enamel,x+bayW*(i/5-.5),(bottom+transom)/2,depth,.022,transom-bottom,.034);
    }
    for (let i=1;i<=4;i++) {
      const y=bottom+(transom-bottom)*i/4;
      const barH = i === 4 ? .066 : .026;
      block(enamel,x,y,depth,bayW,barH,.045);
      block(enamel,outer,y,.34,.042,barH,.5);
      bayReturn(side,enamel,y,barH,.0225);
    }
    // Recessed stock leaves the glazing bars and reflections in front.
    for (let row=0;row<4;row++) {
      const y=bottom+.075+row*.51;
      block(timber,x,y,.307,bayW-.04,.029,.39);
      for (let i=0;i<8;i++) {
        const u=x+(i-3.5)*bayW/8;
        const k=(i*3+row*7+(side+1)*(row+1))%wares.length;
        if ((i+row+side)%3===0 || (row===1 && side>0)) {
          const h=.20+.032*(k%3);
          const jar=new THREE.Mesh(new THREE.CylinderGeometry(.068,.071,h,12),wares[k]);
          jar.position.set(u,y+.015+h/2,.34);
          shop.add(jar);
          block(paper,u,y+h*.54,.411,.091,.08,.008);
          block(mats.woodOak,u,y+h+.027,.34,.118,.03,.118);
        } else {
          const h=.13+.047*k;
          block(wares[k],u,y+.015+h/2,.32,.193,h,.197);
          block(paper,u,y+h*.57,.421,.146,.063,.008);
        }
      }
    }
  }
  // The moulded cornice doubles as the hood of the retracted shop blind.
  for (const [y,h,d] of [[3.02,.065,.69],[3.145,.19,.36],[3.25,.045,.7],
                          [3.31,.08,.75],[3.38,.065,.81]]) {
    block(timber,0,y,d/2,shopW+d*.20,h,d);
  }
  {
    // Work in metres outside the depth-scaled window group.
    // Traditional Victorian wrought-iron drop-arm roller blind opened part-way (~55° forward swing).
    const blind = new THREE.Group();
    blind.name = 'Adcock — partially opened canvas shop blind';
    frontage.add(blind);
    const iron = mats.ironDark;

    // Subtle woven heavy Edwardian oatmeal-cream cotton-duck canvas texture with stitched panel seams
    const cTexCanvas = document.createElement('canvas');
    cTexCanvas.width = 512;
    cTexCanvas.height = 512;
    const cCtx = cTexCanvas.getContext('2d');
    cCtx.fillStyle = '#c4b18e';
    cCtx.fillRect(0, 0, 512, 512);
    // Faint duck weave & sun-faded vertical cloth panel seams
    for (let y = 0; y < 512; y += 4) {
      cCtx.fillStyle = (y % 8 === 0) ? 'rgba(92,76,54,0.045)' : 'rgba(255,248,232,0.035)';
      cCtx.fillRect(0, y, 512, 2);
    }
    for (let s = 1; s < 5; s++) {
      const sx = Math.round((s / 5) * 512);
      cCtx.fillStyle = 'rgba(82,66,46,0.16)';
      cCtx.fillRect(sx - 2, 0, 4, 512);
      cCtx.fillStyle = 'rgba(245,235,212,0.12)';
      cCtx.fillRect(sx + 2, 0, 2, 512);
    }
    // Slight weathered darkening near lower rain edge
    const edgeGrad = cCtx.createLinearGradient(0, 0, 0, 512);
    edgeGrad.addColorStop(0, 'rgba(65,52,36,0.14)');
    edgeGrad.addColorStop(0.25, 'rgba(65,52,36,0.0)');
    edgeGrad.addColorStop(0.85, 'rgba(65,52,36,0.0)');
    edgeGrad.addColorStop(1, 'rgba(55,44,30,0.18)');
    cCtx.fillStyle = edgeGrad;
    cCtx.fillRect(0, 0, 512, 512);
    const canvasMap = new THREE.CanvasTexture(cTexCanvas);
    canvasMap.colorSpace = THREE.SRGBColorSpace;
    canvasMap.anisotropy = 8;
    const canvas = new THREE.MeshStandardMaterial({
      map: canvasMap, roughness: 0.95, side: THREE.DoubleSide
    });

    const post = shopW / 2;
    const pivotZ = cfg.bayProjection + 0.047;
    const closedRailZ = pivotZ + 0.079;
    const foot = 2.10;
    const armLen = Math.hypot(3.098 - foot, closedRailZ - pivotZ); // ~1.001m rigid wrought-iron drop-arm
    const armAngle = 0.96; // ~55° forward swing from vertical (part-way open!)
    const railY = foot + armLen * Math.cos(armAngle); // ~2.674m (plenty of pavement headroom)
    const railZ = pivotZ + armLen * Math.sin(armAngle); // ~0.82m forward of shopfront posts

    function spindle(mat, x, y, z, r, length) {
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(r, r, length, 16), mat);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(x, y, z);
      blind.add(axle);
    }

    // Partially unrolled canvas bundle on the hood roller spindle
    const rollerY = 3.143, rollerZ = 0.264;
    spindle(canvas, 0, rollerY, rollerZ, 0.058, shopW - 0.05);
    spindle(iron, 0, rollerY, rollerZ, 0.028, shopW + 0.12);

    // Taut sloping canvas sheet running from the hood roller out to the extended iron front rail (with gentle catenary sag)
    {
      const startY = rollerY + 0.042;
      const startZ = rollerZ + 0.032;
      const endY = railY + 0.026;
      const endZ = railZ + 0.004;
      const dy = endY - startY;
      const dz = endZ - startZ;
      const sheetW = shopW - 0.05;
      const sheetGeo = new THREE.PlaneGeometry(sheetW, 1, 20, 12);
      const pos = sheetGeo.attributes.position;
      const uv = sheetGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i); // 0..1 across width
        const v = 1 - uv.getY(i); // 0 at roller, 1 at front rail
        const sag = -0.024 * Math.sin(Math.PI * v) - 0.004 * Math.sin(Math.PI * u * 5) * Math.sin(Math.PI * v);
        const px = (u - 0.5) * sheetW;
        const py = startY + dy * v + sag;
        const pz = startZ + dz * v;
        pos.setXYZ(i, px, py, pz);
      }
      sheetGeo.computeVertexNormals();
      const sheetMesh = new THREE.Mesh(sheetGeo, canvas);
      sheetMesh.castShadow = true;
      sheetMesh.receiveShadow = true;
      blind.add(sheetMesh);
    }

    // Extended iron front lath / roller rail, wrapped canvas hem & lamplighter/shopkeeper pull-pole ring
    spindle(iron, 0, railY, railZ, 0.023, shopW + 0.125);
    spindle(canvas, 0, railY, railZ, 0.029, shopW - 0.055);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.007, 6, 20), iron);
    loop.position.set(0, railY - 0.058, railZ);
    blind.add(loop);

    // Short scalloped hanging canvas valance (flounce) dropping vertically from the extended front rail
    {
      const valW = shopW - 0.05;
      const valH = 0.175;
      const lobes = 18;
      const valShape = new THREE.Shape();
      valShape.moveTo(-valW / 2, 0);
      valShape.lineTo(valW / 2, 0);
      valShape.lineTo(valW / 2, -valH + 0.032);
      for (let i = lobes - 1; i >= 0; i--) {
        const xR = -valW / 2 + ((i + 1) / lobes) * valW;
        const xL = -valW / 2 + (i / lobes) * valW;
        const xMid = (xL + xR) / 2;
        valShape.quadraticCurveTo(xMid, -valH - 0.022, xL, -valH + 0.032);
      }
      valShape.closePath();
      const valGeo = new THREE.ShapeGeometry(valShape, 6);
      // Normalize UVs so the woven canvas texture maps cleanly onto the hanging valance
      const vPos = valGeo.attributes.position;
      const vUv = valGeo.attributes.uv;
      for (let i = 0; i < vPos.count; i++) {
        vUv.setXY(i, (vPos.getX(i) + valW / 2) / valW, 0.80 + (vPos.getY(i) / valH) * 0.20);
      }
      const valMesh = new THREE.Mesh(valGeo, canvas);
      valMesh.position.set(0, railY - 0.008, railZ + 0.024);
      valMesh.castShadow = true;
      valMesh.receiveShadow = true;
      blind.add(valMesh);
    }

    for (const side of [-1, 1]) {
      const x = side * post;
      // Hood end cheek & empty closed-position stop catch on the cornice fascia
      block(timber, x, 3.144, 0.244, 0.05, 0.19, 0.20, blind);
      block(iron, x, 3.197, 0.352, 0.052, 0.036, 0.215, blind);
      block(iron, x, 3.15, closedRailZ, 0.052, 0.112, 0.033, blind);
      // Bolted footplate, pivot pin and swung-out wrought-iron drop-arm
      block(iron, x, foot, 0.322, 0.085, 0.26, 0.05, blind);
      for (const y of [foot - 0.09, foot + 0.09]) {
        block(iron, x, y, 0.352, 0.033, 0.033, 0.016, blind);
      }
      spindle(iron, x, foot, pivotZ, 0.052, 0.103);
      const arm = block(iron, x, (foot + railY) / 2, (pivotZ + railZ) / 2, 0.035, armLen, 0.029, blind);
      arm.rotation.x = armAngle;
      spindle(iron, x, railY, railZ, 0.044, 0.096);
    }
  }

  function placard(x,y,z,width,height,lines,bg,ink,fontSize=81) {
    const map = mats.createSignTexture(lines,{w:768,h:256,bg,textColor:ink,border:null,
      fontMain:`bold ${fontSize}px Georgia`,fontSub:'bold 65px Georgia'});
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width,height),
      new THREE.MeshStandardMaterial({map,roughness:.72}));
    face.position.set(x,y,z);
    shop.add(face);
  }
  // Set the nameboard between the door jambs, behind the curved bay returns.
  const nameW = 2*jamb-.084;
  block(timber,0,2.80,returnZ,nameW,.38,.06);
  placard(0,2.80,returnZ+.033,nameW-.012,.36,['ADCOCK'],'#231d18','#e2c590',158);
  // Leave a little extra space between V and R for the glazing bar.
  for (const bar of [turn+bayW/6,shopW/2-bayW/6]) {
    placard(bar-.015,2.800,depth-.034,.56,.276,['BOV\u2002RIL'],'#dbc99d','#6b241d',131);
  }
  // Loose postcard board. Model in real metres outside the scaled bay,
  // with its upper back edge touching the projecting sill.
  {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e5d5b1';
    ctx.fillRect(0,0,1200,300);
    ctx.strokeStyle = '#866544';
    ctx.lineWidth = 4;
    ctx.strokeRect(9,9,1182,282);
    ctx.fillStyle = '#7b3824';
    ctx.save();
    ctx.translate(42,247);
    ctx.rotate(-.31);
    ctx.font = 'bold italic 158px "Brush Script MT", "Snell Roundhand", cursive';
    ctx.fillText('Pictorial',0,0,440);
    ctx.restore();
    ctx.fillStyle = '#392a22';
    ctx.font = 'bold 289px Rockwell, Georgia, serif';
    ctx.fillText('POST CARDS',495,248,664);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const board = new THREE.Group();
    board.name = 'Adcock — loose postcard board';
    const height = .38, tilt = .37;
    board.rotation.x = -tilt;
    board.rotation.z=.013;
    board.position.set(-2.04,.136+height*Math.cos(tilt)/2,
      .665*shop.scale.z+height*Math.sin(tilt)/2+.015);
    frontage.add(board);
    block(timber,0,0,0,1.52,height,.028,board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.50,height-.016),
      new THREE.MeshStandardMaterial({map,roughness:.86}));
    face.position.z = .0145;
    board.add(face);
  }
  // Enamel advertisements on the right stallboard. Only the brands
  // are clear in the photograph, so the smaller artwork is interpretive.
  const stallX = (shopW-bayW)/2;
  const cocoa = document.createElement('canvas');
  cocoa.width=720;
  cocoa.height=300;
  const paint=cocoa.getContext('2d');
  paint.fillStyle='#812f24';
  paint.fillRect(0,0,720,300);
  paint.strokeStyle='#e4b773';
  paint.lineWidth=6;
  paint.strokeRect(13,13,694,274);
  paint.textAlign='center';
  paint.fillStyle='#fff0c9';
  paint.save();
  paint.translate(360,174);
  paint.rotate(-.105);
  paint.font='bold italic 161px "Brush Script MT", "Snell Roundhand", cursive';
  paint.fillText('Rowntree’s',0,0,640);
  paint.restore();
  paint.font='bold 62px Georgia, serif';
  paint.fillText('C O C O A',360,260);
  const cocoaMap=new THREE.CanvasTexture(cocoa);
  cocoaMap.colorSpace=THREE.SRGBColorSpace;
  const advert=new THREE.MeshStandardMaterial({map:cocoaMap,roughness:.46});
  for (const side of [-1,1]) {
    block(advert,stallX+side*.665,.359,.61,.63,.236,.025);
  }
  const oval=new THREE.Mesh(new THREE.CircleGeometry(1,64),
    new THREE.MeshStandardMaterial({map:mats.createSignTexture(
      ['MAZAWATTEE','T E A'],{w:768,h:384,bg:'#203c32',textColor:'#f6d493',
        border:null,fontMain:'bold 76px Georgia',fontSub:'bold 92px Georgia'}),roughness:.42}));
  oval.position.set(stallX,.355,.644);
  oval.scale.set(.366,.133,1);
  shop.add(oval);
  const rim = new THREE.Mesh(new THREE.RingGeometry(.948,1,64),
    new THREE.MeshStandardMaterial({color:'#c29b58',metalness:.45,roughness:.38}));
  rim.position.copy(oval.position);
  rim.position.z+=.004;
  rim.scale.copy(oval.scale);
  shop.add(rim);
  // Henry Taunt postcard display. The pictures are sepia renders of
  // local views from this model, laid out in two columns and four rows.
  const prints = new THREE.TextureLoader().load(new URL('../assets/adcock-postcards.jpg',import.meta.url).href);
  prints.colorSpace = THREE.SRGBColorSpace;
  prints.anisotropy = 8;
  const printMat = new THREE.MeshStandardMaterial({map:prints,roughness:.89});
  // Hang the rack from the timber jamb, beyond even the flat part of the bay.
  // Use frontage metres here, independent of the glazing's depth scale.
  const rack = new THREE.Group();
  rack.name = 'Adcock — hanging postcard rack';
  rack.position.set(-jamb-.10,1.56,cfg.bayProjection+.045);
  frontage.add(rack);
  block(timber,0,0,0,.196,1.105,.022,rack);
  const reach = rack.position.z - .065;
  block(mats.ironDark,-jamb,2.24,.065+reach/2,.026,.026,reach,frontage);
  block(mats.ironDark,.05,.68,0,.275,.022,.022,rack);
  for (const side of [-1,1]) {
    block(mats.ironDark,side*.07,.615,0,.008,.15,.008,rack);
  }
  for (let i=0;i<8;i++) {
    const card = new THREE.Group();
    card.name = 'Henry Taunt — Princes Risborough picture postcard';
    card.position.set(.009*Math.sin(i*4),.465-i*.133,.013);
    card.rotation.z = .085*Math.cos(i*3);
    rack.add(card);
    block(paper,0,0,0,.156,.099,.003,card);
    const face = new THREE.PlaneGeometry(.154,.097);
    const uv = face.attributes.uv;
    for (let j=0;j<uv.count;j++) {
      uv.setXY(j,(i%2+uv.getX(j))/2,(3-Math.floor(i/2)+uv.getY(j))/4);
    }
    const print = new THREE.Mesh(face,printMat);
    print.position.z=.002;
    card.add(print);
  }

  // Painted lettering on the glass, keeping clear views into the cases.
  for (const side of [-1,1]) {
    const canvas=document.createElement('canvas');
    canvas.width=1024;
    canvas.height=512;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff4d9';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    function arch(text,x,y,radius,size,sweep=1.85) {
      ctx.font='bold '+size+'px Georgia';
      [...text].forEach((letter,i)=>{
        const angle=(i/(text.length-1)-.5)*sweep*Math.sign(radius);
        ctx.save();
        ctx.translate(x+radius*Math.sin(angle),y+radius*(1-Math.cos(angle)));
        ctx.rotate(angle);
        ctx.fillText(letter,0,0);
        ctx.restore();
      });
    }
    if (side<0) {
      for (const x of [218,638]) {
        // Opposite arcs on the same circle, both read left to right.
        const centre=201, radius=148;
        arch('WELSBACH',x,centre-radius,radius,51,2.42);
        arch('GAS LIGHT',x,centre+radius,-radius,50,2.42);
        ctx.font='bold 32px Georgia';
        ctx.fillText('INCANDESCENT',x,centre,302);
      }
    } else {
      arch('FRY’S CHOCOLATE',512,36,630,52,1.07);
      ctx.font='bold 75px Georgia';
      ctx.fillText('FRY’S PURE COCOA',512,192,915);
      ctx.font='bold 64px Georgia';
      ctx.fillText('CADBURY’S COCOA',512,305,835);
    }
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=4;
    const lettering=new THREE.Mesh(new THREE.PlaneGeometry(bayW,1.16),
      new THREE.MeshStandardMaterial({map,alphaTest:.32,roughness:.58}));
    lettering.position.set(side*(shopW-bayW)/2,transom-.58,depth+.026);
    shop.add(lettering);
  }

  setShadow(g, true, true);
  return g;
}

// 5B-1. HIGH STREET EAST BUILDING 1 (OSM 186237873 — Buckinghamshire Georgian Vitrified-Header Brick House with
//       Red-Brick Quoins & Splayed Lintels, Tripartite White Sash Windows, Classical Pedimented Royal-Blue Front Door,
//       4 Weathered Stone Front Steps with Black Wrought-Iron Handrails, & Right-Bay Cart / Carriage Entranceway!)
function buildHighStEast439A({w, d, cartBayWidth: wRight, cartWidth: cartW}, mats) {
  const g = new THREE.Group();
  const h = 6.35; // stately 2-story Georgian height
  const frontZ = d / 2;

  // Main Georgian facade (left ~80%) + slightly recessed right wing/bay (~20%) with ground-floor cart entranceway
  const wMain = w - wRight; // 11.045m
  const mainCx = -w / 2 + wMain / 2;   // -1.34
  const rightCx = w / 2 - wRight / 2;  // +5.5225
  const rightRecess = 0.28;
  const rightFrontZ = frontZ - rightRecess;

  // Bright warm orange-red Buckinghamshire gauged-brick material for corner quoins & splayed window lintels!
  const quoinRedMat = new THREE.MeshStandardMaterial({ color: '#b85a3a', roughness: 0.86, metalness: 0.02 });
  const royalBlueDoorMat = new THREE.MeshStandardMaterial({ color: '#1b478a', roughness: 0.48, metalness: 0.05 });

  // 1. Main silver-grey vitrified-header Flemish-bond brick body + right bay split around ground-floor cart entranceway!
  const mainBody = createBrickBox(wMain, h, d, mats, 'brickSilverGrey');
  mainBody.position.set(mainCx, h / 2, 0);
  mainBody.userData.isSquareCollider = true;
  g.add(mainBody);

  // Subtle Georgian brick plinth along base of main facade meeting the pavement cleanly
  const basePlinth = createBrickBox(wMain + 0.02, 0.54, 0.05, mats, 'brickBrewery');
  basePlinth.position.set(mainCx, 0.27, frontZ + 0.02);
  g.add(basePlinth);

  // Right bay: open ground-floor cart/carriage entranceway (h = 2.68m, w = 2.08m, recessed 3.20m deep) beneath solid upper story!
  const cartH = 2.68;
  const cartD = 3.20;
  const pierW = (wRight - cartW) / 2; // 0.30m brick jamb piers
  const rightDepth = d - rightRecess;

  // Upper solid story above cart entranceway (y = 2.68 .. 6.35m)
  const rightUpper = createBrickBox(wRight, h - cartH, rightDepth, mats, 'brickSilverGrey');
  rightUpper.position.set(rightCx, cartH + (h - cartH) / 2, -rightRecess / 2);
  rightUpper.userData.isSquareCollider = true;
  g.add(rightUpper);

  // Rear solid ground-floor mass behind the 3.20m deep cartway recess
  const rearDepth = rightDepth - cartD;
  const rightRear = createBrickBox(wRight, cartH, rearDepth, mats, 'brickSilverGrey');
  rightRear.position.set(rightCx, cartH / 2, rightFrontZ - cartD - rearDepth / 2);
  rightRear.userData.isSquareCollider = true;
  g.add(rightRear);

  // Left & right brick jamb piers flanking the cart entranceway
  for (const side of [-1, 1]) {
    const pier = createBrickBox(pierW, cartH, cartD, mats, 'brickSilverGrey');
    pier.position.set(rightCx + side * (cartW / 2 + pierW / 2), cartH / 2, rightFrontZ - cartD / 2);
    pier.userData.isSquareCollider = true;
    g.add(pier);
  }

  // Continuous slate-tiled pitched roof spanning seamlessly over BOTH main block & recessed right bay!
  const roof = createGableRoof({
    width: d, length: w, pitchHeight: 2.65,
    overhangX: 0.26, overhangZ: 0.06,
    mats, roofSet: 'slateTile', gableBrickType: 'brickSilverGrey'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.set(0, h, 0);
  g.add(roof);

  // Broad projecting white-painted boxed Georgian eaves soffit & dark half-round gutter running continuously across the full frontage!
  const eavesSoffit = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.16, 0.56), mats.whitePaint);
  eavesSoffit.position.set(0, h - 0.04, frontZ + 0.14);
  g.add(eavesSoffit);
  addIronGutter(g,mats,[-w/2-.10,h+.04,frontZ+.46],[w/2+.10,h+.04,frontZ+.46]);

  // Left brick chimney stack rising cleanly just behind the left eaves
  const chim = createChimneyStack({ w: 0.96, d: 0.68, h: 2.10, pots: 2, mats });
  chim.position.set(-w / 2 + 1.45, h + 1.55, 0.65);
  g.add(chim);

  // Crisp alternating red-brick vertical corner quoins on BOTH left & right corners of the main facade!
  const qRows = 22;
  const qRowH = (h - 0.22) / qRows;
  for (let i = 0; i < qRows; i++) {
    const qW = (i % 2 === 0) ? 0.36 : 0.22;
    const qy = 0.12 + (i + 0.5) * qRowH;
    // Far-left corner quoin
    const qL = new THREE.Mesh(new THREE.BoxGeometry(qW, qRowH - 0.015, 0.04), quoinRedMat);
    qL.position.set(-w / 2 + qW / 2, qy, frontZ + 0.012);
    g.add(qL);
    // Right edge of main facade quoin (bordering recessed right bay)
    const qR = new THREE.Mesh(new THREE.BoxGeometry(qW, qRowH - 0.015, 0.04), quoinRedMat);
    qR.position.set(-w / 2 + wMain - qW / 2, qy, frontZ + 0.012);
    g.add(qR);
  }

  // White enamel "High Street" nameplate on the far-left brickwork, clear above the ground-floor left lintel
  // (was at y=2.86 and sat half under the tripartite surround / splayed arch)
  const streetPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.26, 0.035), mats.signHighStreet);
  streetPlaque.position.set(-w / 2 + 0.92, 3.48, frontZ + 0.025);
  g.add(streetPlaque);

  // Helper: Splayed orange-red Buckinghamshire gauged-brick flat-arch window lintel (wider at top than bottom!)
  const addSplayedLintel = (lx, ly, botW, lintelH, zFace) => {
    const splay = 0.15;
    const shape = new THREE.Shape();
    shape.moveTo(-botW / 2, 0);
    shape.lineTo(botW / 2, 0);
    shape.lineTo(botW / 2 + splay, lintelH);
    shape.lineTo(-botW / 2 - splay, lintelH);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
    const mesh = new THREE.Mesh(geo, quoinRedMat);
    mesh.position.set(lx, ly, zFace);
    g.add(mesh);
  };

  // Helper: Iconic Georgian Tripartite (3-part) White Sash Window (wide 6-over-6 center + narrow sidelights + white sill + splayed red-brick lintel!)
  const addTripartiteSash = (wx, wy, totalW, winH, zFace) => {
    const sideW = totalW * 0.22;
    const midW = totalW * 0.56;
    const leftX = wx - (midW / 2 + sideW / 2);
    const rightX = wx + (midW / 2 + sideW / 2);

    const midWin = createWindow({ w: midW, h: winH, style: 'sash', lights: 2, mats, hasArchLintel: false, hasSill: false });
    midWin.position.set(wx, wy, zFace + 0.02);
    g.add(midWin);
    for (const sx of [leftX, rightX]) {
      const sideWin = createWindow({ w: sideW, h: winH, style: 'sash', lights: 1, mats, hasArchLintel: false, hasSill: false });
      sideWin.position.set(sx, wy, zFace + 0.01);
      g.add(sideWin);
    }
    // Flush painted wooden vertical mullions unifying the tripartite composition + deep continuous stone cill
    for (const mx of [wx - midW / 2, wx + midW / 2]) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.085, winH + 0.04, 0.026), mats.whitePaint);
      mul.position.set(mx, wy, zFace + 0.008);
      g.add(mul);
    }
    const sill = createStoneSill(totalW + 0.22, 0.105, 0.26, mats);
    sill.position.set(wx, wy - winH / 2 - 0.050, zFace - 0.025);
    g.add(sill);
    addSplayedLintel(wx, wy + winH / 2 + 0.01, totalW + 0.06, 0.34, zFace + 0.005);
  };

  // 2. THREE-BAY GEORGIAN WINDOW COMPOSITION ON MAIN FACADE (left bay, center bay, right bay!)
  const leftBayX = mainCx - 3.22;   // -4.56
  const centerBayX = mainCx;        // -1.34
  const rightBayX = mainCx + 3.16;  // +1.82

  // 1st floor: paired wide tripartite sashes flanking central single 6-over-6 sash directly above the pedimented doorway!
  addTripartiteSash(leftBayX, 4.64, 2.48, 1.66, frontZ);
  addTripartiteSash(rightBayX, 4.64, 2.38, 1.66, frontZ);
  {
    const cWin = createWindow({ w: 1.24, h: 1.64, style: 'sash', lights: 2, mats, hasArchLintel: false });
    cWin.position.set(centerBayX, 4.64, frontZ + 0.01);
    g.add(cWin);
    addSplayedLintel(centerBayX, 4.64 + 0.82 + 0.01, 1.28, 0.34, frontZ + 0.005);
  }

  // Ground floor: paired wide tripartite sashes sitting cleanly above the raised brick terrace!
  addTripartiteSash(leftBayX, 2.02, 2.48, 1.56, frontZ);
  addTripartiteSash(rightBayX, 2.02, 2.38, 1.56, frontZ);

  // 3. CLASSICAL WHITE PEDIMENTED GEORGIAN DOORWAY WITH ROYAL-BLUE 6-PANEL DOOR & SEMICIRCULAR FANLIGHT (at terrace height y = 0.72m!)
  const terraceH = 0.72;
  {
    const dx = centerBayX;
    const doorW = 1.04, doorH = 2.04, fanR = 0.52;
    const surroundH = doorH + fanR + 0.24;

    // White fluted side pilasters & bases
    for (const side of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, surroundH, 0.22), mats.whitePaint);
      pil.position.set(dx + side * (doorW / 2 + 0.15), terraceH + surroundH / 2, frontZ + 0.10);
      g.add(pil);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.28), mats.whitePaint);
      cap.position.set(dx + side * (doorW / 2 + 0.15), terraceH + surroundH + 0.02, frontZ + 0.12);
      g.add(cap);
    }
    // White architrave surround framing the arched fanlight
    const archBack = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.34, fanR + 0.26, 0.14), mats.whitePaint);
    archBack.position.set(dx, terraceH + doorH + (fanR + 0.26) / 2, frontZ + 0.06);
    g.add(archBack);

    // Shallow triangular classical pediment above the doorway!
    const pedW = doorW + 0.86, pedH = 0.42;
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-pedW / 2, 0);
    pedShape.lineTo(pedW / 2, 0);
    pedShape.lineTo(0, pedH);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.28, bevelEnabled: false });
    const pedMesh = new THREE.Mesh(pedGeo, mats.whitePaint);
    pedMesh.position.set(dx, terraceH + surroundH + 0.06, frontZ - 0.01);
    g.add(pedMesh);
    // Crisp pitched pediment cornice raking eaves
    const rLen = Math.hypot(pedW / 2 + 0.08, pedH);
    const rAng = Math.atan2(pedH, pedW / 2 + 0.08);
    for (const side of [-1, 1]) {
      const rake = new THREE.Mesh(new THREE.BoxGeometry(rLen, 0.07, 0.34), mats.whitePaint);
      rake.position.set(dx + side * (pedW / 4 + 0.02), terraceH + surroundH + 0.08 + pedH / 2, frontZ + 0.14);
      rake.rotation.z = -side * rAng;
      g.add(rake);
    }

    // Recessed Royal-Blue 6-panel Georgian front door with brass letterbox & knob!
    const blueDoor = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.06), royalBlueDoorMat);
    blueDoor.position.set(dx, terraceH + doorH / 2, frontZ + 0.04);
    g.add(blueDoor);
    // Raised subtle panel mouldings on the royal-blue door
    for (const [py, ph] of [[0.42, 0.48], [1.06, 0.48], [1.66, 0.42]]) {
      for (const side of [-0.23, 0.23]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.34, ph, 0.02), royalBlueDoorMat);
        panel.position.set(dx + side, terraceH + py, frontZ + 0.075);
        g.add(panel);
      }
    }
    const letterBox = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.02), mats.bronzeBell);
    letterBox.position.set(dx, terraceH + 0.96, frontZ + 0.085);
    g.add(letterBox);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), mats.bronzeBell);
    knob.position.set(dx + 0.38, terraceH + 0.98, frontZ + 0.095);
    g.add(knob);

    // White transom bar + semicircular Georgian radial-spoked fanlight above the blue door!
    const transom = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.08, 0.07, 0.14), mats.whitePaint);
    transom.position.set(dx, terraceH + doorH + 0.03, frontZ + 0.08);
    g.add(transom);
    const fanGlass = new THREE.Mesh(new THREE.CircleGeometry(fanR - 0.03, 20, 0, Math.PI), mats.windowInteriorBacking);
    fanGlass.position.set(dx, terraceH + doorH + 0.05, frontZ + 0.135);
    g.add(fanGlass);
    const fanOuter = new THREE.Mesh(new THREE.CircleGeometry(fanR - 0.03, 20, 0, Math.PI), mats.windowGlassSash);
    fanOuter.position.set(dx, terraceH + doorH + 0.05, frontZ + 0.142);
    g.add(fanOuter);
    const fanRing = new THREE.Mesh(new THREE.TorusGeometry(fanR - 0.02, 0.025, 6, 18, Math.PI), mats.whitePaint);
    fanRing.position.set(dx, terraceH + doorH + 0.05, frontZ + 0.145);
    g.add(fanRing);
    for (let s = 1; s <= 4; s++) {
      const ang = (s / 5) * Math.PI;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(fanR - 0.04, 0.022, 0.02), mats.whitePaint);
      spoke.position.set(dx + Math.cos(ang) * (fanR / 2 - 0.02), terraceH + doorH + 0.05 + Math.sin(ang) * (fanR / 2 - 0.02), frontZ + 0.148);
      spoke.rotation.z = ang;
      g.add(spoke);
    }
  }

  // 4. RECESSED RIGHT BAY: 1st-floor 6-over-6 sash window, historic Edwardian cart/carriage entranceway below & right-corner downpipe!
  {
    const rWin = createWindow({ w: 1.06, h: 1.48, style: 'sash', lights: 2, mats, hasArchLintel: false });
    rWin.position.set(rightCx - 0.04, 4.46, rightFrontZ + 0.02);
    g.add(rWin);
    addSplayedLintel(rightCx - 0.04, 4.46 + 0.74 + 0.01, 1.12, 0.30, rightFrontZ + 0.005);

    // Cart/carriage entranceway architectural trim: gauged red-brick soldier lintel + heavy weathered oak bressummer beam!
    addSplayedLintel(rightCx, cartH + 0.02, cartW + 0.14, 0.28, rightFrontZ + 0.008);
    const oakBeam = new THREE.Mesh(new THREE.BoxGeometry(cartW + 0.24, 0.16, 0.26), mats.woodDark);
    oakBeam.position.set(rightCx, cartH - 0.06, rightFrontZ - 0.06);
    g.add(oakBeam);

    // Cobbled cartway floor running cleanly from pavement into the recessed entranceway
    const cartFloor = new THREE.Mesh(new THREE.BoxGeometry(cartW + 0.04, 0.125, cartD + 0.36), mats.cobble);
    cartFloor.position.set(rightCx, 0.0625, rightFrontZ - cartD / 2 + 0.18);
    cartFloor.receiveShadow = true;
    g.add(cartFloor);

    // Exposed oak ceiling joists inside the cartway soffit
    for (let j = 0; j < 4; j++) {
      const joist = new THREE.Mesh(new THREE.BoxGeometry(cartW, 0.12, 0.14), mats.woodDark);
      joist.position.set(rightCx, cartH - 0.06, rightFrontZ - 0.55 - j * 0.72);
      g.add(joist);
    }

    // Shadowed inner timber cart-house / coachyard double gate at the back of the recess
    const innerDoorMat = new THREE.MeshStandardMaterial({ color: '#2b3328', roughness: 0.78, metalness: 0.04 });
    const innerDoors = new THREE.Mesh(new THREE.BoxGeometry(cartW - 0.04, cartH - 0.16, 0.08), innerDoorMat);
    innerDoors.position.set(rightCx, (cartH - 0.16) / 2 + 0.12, rightFrontZ - cartD + 0.06);
    g.add(innerDoors);
    const innerMidSeam = new THREE.Mesh(new THREE.BoxGeometry(0.05, cartH - 0.16, 0.10), mats.woodDark);
    innerMidSeam.position.set(rightCx, (cartH - 0.16) / 2 + 0.12, rightFrontZ - cartD + 0.08);
    g.add(innerMidSeam);

    // Heavy planked Edwardian double carriage doors folded open inward against both side jambs with forged iron strap hinges!
    const leafW = cartW / 2 - 0.06; // 0.98m each leaf
    const leafH = cartH - 0.22;
    const cartDoorMat = new THREE.MeshStandardMaterial({ color: '#2f3d32', roughness: 0.72, metalness: 0.05 });
    for (const side of [-1, 1]) {
      const doorPivot = new THREE.Group();
      doorPivot.position.set(rightCx + side * (cartW / 2 - 0.03), 0.13, rightFrontZ - 0.14);
      // Folded open inward along the cartway side wall (slightly angled for natural Edwardian realism)
      doorPivot.rotation.y = side === -1 ? 1.44 : -1.44;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.075), cartDoorMat);
      leaf.position.set(-side * (leafW / 2), leafH / 2, 0);
      doorPivot.add(leaf);
      // Horizontal timber ledges & wrought-iron strap hinges
      for (const hy of [0.38, leafH / 2, leafH - 0.34]) {
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.06, 0.11, 0.095), mats.woodDark);
        ledge.position.set(-side * (leafW / 2), hy, 0);
        doorPivot.add(ledge);
      }
      for (const hy of [0.40, leafH - 0.36]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.62, 0.055, 0.11), mats.ironDark);
        strap.position.set(-side * (leafW * 0.31), hy, 0);
        doorPivot.add(strap);
      }
      g.add(doorPivot);

      // Cast-iron cart wheel-guard bollards protecting the lower brick jamb corners!
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.56, 10), mats.ironDark);
      guard.position.set(rightCx + side * (cartW / 2 - 0.06), 0.28 + 0.12, rightFrontZ + 0.02);
      g.add(guard);
    }

    const rightPipe = createDownpipe(h+.04, mats, rightRecess+.38);
    rightPipe.position.set(w / 2 - 0.16, 0, rightFrontZ + 0.08);
    g.add(rightPipe);
  }

  // 5. FOUR WEATHERED STONE FRONT STEPS TO THE ROYAL-BLUE FRONT DOOR WITH BLACK WROUGHT-IRON HANDRAILS EITHER SIDE!
  {
    const stepW = 1.72;
    const stepL = centerBayX - stepW / 2; // -2.20
    const stepR = centerBayX + stepW / 2; // -0.48

    // Neat stone-capped brick top landing directly in front of the pedimented doorway (no front wall or terrace along left/right bays!)
    const landingD = 0.88;
    const landingBase = createBrickBox(stepW, terraceH - 0.08, landingD, mats, 'brickWarm');
    landingBase.position.set(centerBayX, (terraceH - 0.08) / 2, frontZ + landingD / 2);
    landingBase.userData.isSquareCollider = true;
    g.add(landingBase);
    const landingTop = createStoneStep(stepW + 0.08, 0.09, landingD + 0.06, mats);
    landingTop.position.set(centerBayX, terraceH - 0.035, frontZ + landingD / 2 + 0.01);
    landingTop.receiveShadow = true;
    g.add(landingTop);

    // 4 broad weathered limestone steps descending straight down from the landing onto the pavement!
    const numSteps = 4;
    const treadD = 0.28;
    const riserH = (terraceH - 0.13) / numSteps;
    for (let s = 0; s < numSteps; s++) {
      const sh = terraceH - (s + 0.5) * riserH;
      const sz = frontZ + landingD + (s + 0.5) * treadD;
      const stepBrick = createBrickBox(stepW - 0.06, Math.max(0.08, sh - 0.04), treadD, mats, 'brickWarm');
      stepBrick.position.set(centerBayX, (sh - 0.04) / 2, sz);
      g.add(stepBrick);
      const stepTread = createStoneStep(stepW + 0.08, 0.065, treadD + 0.04, mats);
      stepTread.position.set(centerBayX, sh, sz + 0.01);
      stepTread.receiveShadow = true;
      g.add(stepTread);
    }

    // Sloping black wrought-iron railings & balusters flanking BOTH sides of the landing and all 4 front steps!
    const railH = 0.84;
    const addIronRailSpan = (x0, z0, x1, z1, y0, y1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const angY = Math.atan2(-(z1 - z0), x1 - x0);
      const slope = Math.atan2(y1 - y0, len);
      const spanLen = Math.hypot(len, y1 - y0);
      const midX = (x0 + x1) / 2, midZ = (z0 + z1) / 2, midY = (y0 + y1) / 2;

      for (const dy of [0.10, railH]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.034, 0.034), mats.ironDark);
        bar.position.set(midX, midY + dy, midZ);
        bar.rotation.order = 'YXZ';
        bar.rotation.y = angY;
        bar.rotation.z = slope;
        g.add(bar);
      }
      const count = Math.max(3, Math.round(len / 0.16));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const px = x0 + (x1 - x0) * t;
        const pz = z0 + (z1 - z0) * t;
        const py = y0 + (y1 - y0) * t;
        const isPost = i === 0 || i === count;
        const p = new THREE.Mesh(
          new THREE.BoxGeometry(isPost ? 0.044 : 0.018, railH + (isPost ? 0.08 : 0.0), isPost ? 0.044 : 0.018),
          mats.ironDark
        );
        p.position.set(px, py + railH / 2, pz);
        g.add(p);
      }
    };

    const stepBotZ = frontZ + landingD + numSteps * treadD;
    for (const rx of [stepL - 0.02, stepR + 0.02]) {
      // Level railing along left/right edge of the top door landing
      addIronRailSpan(rx, frontZ + 0.08, rx, frontZ + landingD, terraceH, terraceH);
      // Sloping handrail descending cleanly beside the 4 front stone steps to the pavement
      addIronRailSpan(rx, frontZ + landingD, rx, stepBotZ, terraceH, 0.13);
      // Cast-iron finial ball crowning the bottom newel post
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), mats.ironDark);
      finial.position.set(rx, 0.13 + railH + 0.08, stepBotZ);
      g.add(finial);
    }
  }

  setShadow(g, true, true);
  return g;
}

// 5B-2. HIGH STREET EAST BUILDING 2 (OSM 186237885 — Paired brick and rendered frontages with twin dormers)
function buildHighStEast439B(w, d, mats) {
  const g = new THREE.Group();
  const sh = 5.95;

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, sh, d), mats.creamRender);
  body.position.set(0, sh / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData.isSquareCollider = true;
  g.add(body);

  // Steep weathered clay-tile roof rising boldly above neighbors
  const roof = createGableRoof({
    width: d, length: w, pitchHeight: 3.15,
    overhangX: 0.24, overhangZ: 0.08,
    mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.set(0, sh, 0);
  g.add(roof);

  // Two prominent pitched attic roof dormers seated cleanly ON TOP of the tiled roof slope (never sunken into it!),
  // with the M. Jones (right, +X) dormer set further up the roof than the neighbouring brick house (left, -X) dormer!
  {
    const mainPitchH = 3.15;
    const mainHalfD = d / 2 + 0.24;
    const roofYAtZ = (zPos) => sh + mainPitchH * (1 - zPos / mainHalfD) + 0.014;
    const zAtRoofY = (yPos) => mainHalfD * (1 - (yPos - sh) / mainPitchH);

    const dormerSpecs = [
      // Left (-X): neighbouring warm-brick building — lower on the tiled roof slope
      { dx: -2.85, setback: 0.62, dmW: 1.56, dmH: 1.08, dmPitch: 0.66, winW: 1.02, winH: 0.84, wallMat: mats.creamRender },
      // Right (+X): M. Jones / T. Jones draper's shop — noticeably further UP the tiled roof slope!
      { dx: 2.45, setback: 1.32, dmW: 1.50, dmH: 1.02, dmPitch: 0.62, winW: 0.98, winH: 0.78, wallMat: mats.creamRender }
    ];

    for (const ds of dormerSpecs) {
      const dmFrontZ = d / 2 - ds.setback;
      const dmBaseY = roofYAtZ(dmFrontZ);
      const dmEavesY = dmBaseY + ds.dmH;
      const dmRidgeY = dmEavesY + ds.dmPitch;
      // Where dormer eaves & ridge intersect the main roof slope
      const zEaveBack = Math.max(0.18, zAtRoofY(dmEavesY));
      const zRidgeBack = Math.max(0.08, zAtRoofY(dmRidgeY));

      // Triangular-profile dormer body sitting strictly ON TOP of the pitched roof tiles (zero sunken overhang!)
      const sideProf = new THREE.Shape();
      sideProf.moveTo(dmFrontZ, dmBaseY - 0.02);
      sideProf.lineTo(dmFrontZ, dmEavesY);
      sideProf.lineTo(zEaveBack - 0.08, dmEavesY);
      sideProf.closePath();
      const bodyGeo = new THREE.ExtrudeGeometry(sideProf, { depth: ds.dmW, bevelEnabled: false });
      bodyGeo.translate(0, 0, -ds.dmW / 2);
      bodyGeo.rotateY(-Math.PI / 2); // local +X (z) -> +Z, local +Y -> +Y, extruded depth -> X
      const dmBody = new THREE.Mesh(bodyGeo, ds.wallMat);
      dmBody.position.set(ds.dx, 0, 0);
      dmBody.castShadow = true;
      dmBody.receiveShadow = true;
      g.add(dmBody);

      // Pitched clay-tile dormer roof extending cleanly back into the main roof slope
      const dmRoofBackZ = Math.max(0.08, zRidgeBack - 0.06);
      const dmRoofLen = dmFrontZ - dmRoofBackZ;
      const dmRoof = createGableRoof({
        width: ds.dmW, length: dmRoofLen, pitchHeight: ds.dmPitch,
        overhangX: 0.12, overhangZ: 0.14,
        mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
      });
      dmRoof.position.set(ds.dx, dmEavesY, (dmFrontZ + dmRoofBackZ) / 2);
      g.add(dmRoof);

      // Recessed wooden dormer sash window + proud stone sill sitting cleanly ABOVE the roof tiles
      const dmWin = createWindow({ w: ds.winW, h: ds.winH, style: 'sash', lights: 2, mats, hasArchLintel: false });
      dmWin.position.set(ds.dx, dmBaseY + ds.dmH * 0.54, dmFrontZ + 0.02);
      g.add(dmWin);

      const chim = createChimneyStack({ w: 0.98, d: 0.68, h: 2.20, pots: 2, mats });
      chim.position.set(ds.dx - 0.65, sh + 2.25, -0.35);
      g.add(chim);
    }
  }

  // The photograph shows a brick frontage and a lighter draper's shop
  // sharing one roof. All depths below are relative to the street wall.
  const front = new THREE.Group();
  front.position.z = d/2;
  g.add(front);
  const white = mats.whitePaint, dark = mats.woodDark, iron = mats.ironDark;
  const cream = new THREE.MeshStandardMaterial({color:'#e4d7bb',roughness:.94});
  const shadow = new THREE.MeshStandardMaterial({color:'#221e1b'});
  const glass = mats.windowGlassPlain.clone();
  glass.opacity = .29;
  glass.emissiveIntensity = .03;
  function place(mesh,x,y,z) {
    mesh.position.set(x,y,z);
    front.add(mesh);
    return mesh;
  }
  function box(mat,x,y,z,width,height,depth) {
    return place(new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),mat),x,y,z);
  }
  function panel(mat,x,y,z,width,height) {
    return place(new THREE.Mesh(new THREE.PlaneGeometry(width,height),mat),x,y,z);
  }
  const seam = .30;
  const leftW = w/2 + seam, rightW = w/2 - seam;
  const left = seam-leftW/2, right = seam+rightW/2;
  place(createBrickBox(leftW,sh,.13,mats,'brickWarm'),left,sh/2,.033);
  // The smooth plaster face is 53 mm ahead of the structural wall.
  box(cream,right,sh/2,.018,rightW,sh,.07).userData.isWindowWall = true;
  for (const [x,width] of [[left,leftW],[right,rightW]]) {
    box(mats.stone,x,5.69,.11,width,.082,.17);
  }
  addIronGutter(front,mats,[-w/2,sh-.02,.29],[w/2,sh-.02,.29]);
  place(createDownpipe(sh-.02,mats,.15),seam,0,.14);

  // Tall recessed wooden sashes (7.5 cm inset behind brick/cream reveal) with slender rails & proud stone sills
  function sash(x,y,width,height,z,lowerOnly=false) {
    const rec = (mesh) => { mesh.renderOrder = RECESSED_WINDOW_ORDER; return mesh; };
    const seatFrame = attachWindowRecess(front, {
      w: width + .06,
      h: height + .06,
      x,
      y,
      backingMat: mats.windowCurtainBacking,
      apertureZ: z + .002,
    });
    panel(glass, x, y, z - .048, width, height);
    for (const side of [-1,1]) {
      rec(box(white, x + side * width / 2, y, z - .031, .052, height, .022));
      rec(box(white, x, y + side * height / 2, z - .031, width + .06, .052, .022));
      rec(box(white, x + side * width / 6, y - (lowerOnly ? height / 4 : 0), z - .035, .019, lowerOnly ? height / 2 : height, .014));
    }
    rec(box(white, x, y, z - .033, width, .050, .018));
    seatFrame();
    place(createStoneSill(width + .22, .095, .26, mats), x, y - height / 2 - .075, z - .015);
  }
  for (const x of [-4.08,-1.24,1.46,4.29]) {
    const brick = x < seam;
    sash(x, 4.34, brick ? 1.03 : .91, 1.60, brick ? .098 : .053);
    if (brick) place(createBrickBox(1.25,.17,.03,mats,'brickSilverGrey'),x,5.27,.098);
  }

  // Painted joinery with glazed returns and a projecting stone sill.
  function display(x,width,bottom,top,depth,cols,rows,trim) {
    const mid = (top+bottom)/2, height = top-bottom;
    box(shadow,x,mid,.13,width,height,.04);
    const plinth = x < seam
      ? createBrickBox(width,bottom,depth,mats,'brickWarm')
      : new THREE.Mesh(new THREE.BoxGeometry(width,bottom,depth),mats.creamRender);
    place(plinth,x,bottom/2,depth/2).userData.isSquareCollider = true;
    place(createStoneSill(width + .16, .106, depth + .11, mats), x, bottom, depth / 2);
    panel(glass,x,mid,depth,width,height);
    for (let i=0;i<=cols;i++) {
      const edge = i===0 || i===cols;
      box(white,x+width*(i/cols-.5),mid,depth+.018,edge ? .09 : .057,height,.081);
    }
    for (const side of [-1,1]) {
      const edge = x+side*width/2;
      panel(glass,edge,mid,(depth+.14)/2,depth-.14,height).rotation.y = side*Math.PI/2;
      box(trim,edge,mid,.155,.12,height,.12);
    }
    for (let i=0;i<=rows;i++) {
      const y = bottom+height*i/rows;
      box(white,x,y,depth+.02,width,.052,.07);
      for (const side of [-1,1]) box(white,x+side*width/2,y,depth/2,.048,.052,depth);
    }
  }
  display(-4.38,1.67,.55,2.57,.36,3,2,mats.stone);
  sash(-1.26,1.56,1.55,1.88,.136,true);
  const doorX = -2.89;
  place(createDoor({w:.94,h:1.96,mats,doorMat:dark,hasStep:false}),doorX,.22,.108);
  place(createStoneStep(1.23,.15,.64,mats),doorX,.145,.32);
  box(shadow,doorX,2.405,.153,1.03,.31,.07);
  panel(glass,doorX,2.405,.195,.94,.29);
  for (const [y,h,depth] of [[2.65,.18,.46],[2.77,.072,.54],[2.84,.068,.60]]) {
    box(mats.stone,left,y,depth/2,leftW-.09,h,depth);
  }
  box(iron,left,3.17,.154,.112,.29,.11);
  const pole = place(new THREE.Mesh(new THREE.CylinderGeometry(.014,.022,2.08,8),mats.woodOak),left,3.17,.18);
  // Keep the pole in the vertical plane normal to the frontage.
  const direction = new THREE.Vector3(0, .73, .808).normalize();
  pole.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);
  pole.position.addScaledVector(direction,1.04);

  // Raised draper's entrance alongside the inn. The fascia wording is
  // inferred from the directory listing for Maria Jones.
  display(2.03,2.76,.89,2.76,.61,4,3,dark);
  const cloth = ['#745047','#53665e','#bfa989','#465060'].map(color =>
    new THREE.MeshStandardMaterial({color,roughness:.95}));
  for (let i=0;i<12;i++) {
    const height = .65+.17*Math.sin(i*2.1);
    const roll = place(new THREE.Mesh(new THREE.CylinderGeometry(.086,.086,height,14),cloth[i%4]),
      .87+i*.208,.946+height/2,.34);
    roll.rotation.z = .08;
  }
  box(dark,2.03,2.91,.34,3.16,.31,.68);
  const name = new THREE.MeshStandardMaterial({map:mats.createSignTexture(['M.  J O N E S'],{
    w:1024,h:112,bg:'#29221c',textColor:'#e4c28a',border:null,fontMain:'bold 78px Georgia, serif'
  })});
  panel(name,2.03,2.91,.683,2.97,.30);
  for (const [x,y,width,depth] of [[2.03,3.10,3.31,.79],[4.50,3.18,1.75,.54]]) {
    box(dark,x,y,depth/2,width,.10,depth);
    box(iron,x,y+.063,depth/2,width+.06,.035,depth+.045);
  }
  place(createDoor({w:1.08,h:2.12,mats,doorMat:dark,hasStep:false}),4.50,.79,.07);
  box(mats.stone,4.50,3.046,.15,1.51,.14,.29);
  for (let i=0;i<4;i++) {
    const depth = 1.25-i*.28;
    place(createStoneStep(1.74-i*.085,.26,depth,mats),4.50,.225+i*.145,depth/2);
  }
  const cycle = place(roadster(mats),-.52,.151,.54);
  cycle.rotation.x = -.23;
  setShadow(g, true, true);
  return g;
}

// 5D. Belmont House, 1 Market Square (Ref 544)
function buildBelmontHouse(spec, mats, polyLocal = null) {
  const { w, d, doorXs } = spec;
  const g = new THREE.Group();
  const h = 5.65;
  const cRot = Math.cos(spec.rotY || 0), sRot = Math.sin(spec.rotY || 0);
  const toWorld = (lx, lz) => [spec.x + lx * cRot + lz * sRot, spec.z - lx * sRot + lz * cRot];
  const belBaseY = getFootprintGroundInfo(
    polyLocal ? polyLocal.map(([px, pz]) => toWorld(px, pz)) : [
      toWorld(-w / 2, -d / 2), toWorld(w / 2, -d / 2), toWorld(w / 2, d / 2), toWorld(-w / 2, d / 2)
    ]
  ).baseY;
  const paveLocalY = (lx) => {
    const [wx, wz] = toWorld(lx, d / 2 + 0.24);
    const [kx, kz] = toWorld(lx, d / 2 + 3.6);
    return Math.max(getTerrainHeight(wx, wz) + 0.19, getTerrainHeight(kx, kz) + 0.19) - belBaseY;
  };

  if (polyLocal && polyLocal.length === 4) {
    const body = createPolygonPrism(polyLocal, h, mats, 'brickBrewery', 0.0);
    body.traverse((ch) => { if (ch.isMesh) ch.userData.isSquareCollider = true; });
    g.add(body);
    const [pBL, pBR, pFR, pFL] = polyLocal;
    const roof = createQuadGableRoof({
      pA0: pBL, pA1: pFL,
      pB0: pBR, pB1: pFR,
      yBase: h, pitchH: 2.55,
      overhangEave: 0.22, overhangGable: 0.04,
      roofSet: 'slateTile', gableBrickType: 'brickBrewery', mats
    });
    g.add(roof);
  } else {
    const body = createBrickBox(w, h, d, mats, 'brickBrewery');
    body.position.y = h / 2;
    body.userData.isSquareCollider = true;
    g.add(body);

    // Welsh slate pitched roof with raised brick end parapet gable & chimney stack peeking over the eaves!
    const roof = createGableRoof({
      width: d, length: w, pitchHeight: 2.65,
      overhangX: 0.24, overhangZ: 0.08,
      mats, roofSet: 'slateTile', gableBrickType: 'brickBrewery'
    });
    roof.rotation.y = Math.PI / 2;
    roof.position.y = h;
    g.add(roof);
  }

  const chim = createChimneyStack({ w: 0.78, d: 0.68, h: 1.54, pots: 2, mats });
  chim.position.set(w / 2 - 1.18, h + 1.66, 0);
  g.add(chim);

  // Dimensions below are measured outwards from the Market Square wall.
  const front = new THREE.Group();
  front.position.z = d / 2;
  g.add(front);
  const paint = mats.whitePaint;
  const glass = new THREE.MeshStandardMaterial({ color: 0x313435, roughness: 0.19, metalness: 0.24 });
  function place(mesh, x, y, z) {
    mesh.position.set(x, y, z);
    front.add(mesh);
    return mesh;
  }
  function box(x, y, z, width, height, depth, mat = paint) {
    return place(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat), x, y, z);
  }

  place(createBrickBox(w, 0.52, 0.06, mats), 0, 0.26, 0);
  place(createBrickBox(w, 0.12, 0.10, mats), 0, 3.62, 0);
  for (const side of [-1, 1]) {
    place(createBrickBox(0.25, h, 0.07, mats), side * (w / 2 - 0.13), h / 2, 0);
  }

  // A continuous fret-cut board just below the slate drip edge.
  const fascia = new THREE.Shape();
  fascia.moveTo(0, 0);
  fascia.lineTo(0, -0.1);
  const count = Math.round(w / 0.19);
  for (let i = 0; i < count; i++) {
    fascia.quadraticCurveTo((i + 0.5) * w / count, -0.26, (i + 1) * w / count, -0.1);
  }
  fascia.lineTo(w, 0);
  fascia.closePath();
  place(new THREE.Mesh(new THREE.ExtrudeGeometry(fascia, { depth: 0.035, bevelEnabled: false, curveSegments: 6 }), paint),
    -w / 2, h - 0.06, 0.18);

  function sash(x, y, z, width, height, flush = false) {
    if (flush) {
      const rec = (mesh) => { mesh.renderOrder = RECESSED_WINDOW_ORDER; return mesh; };
      const seatFrame = attachWindowRecess(front, {
        w: width,
        h: height,
        x,
        y,
        backingMat: mats.windowCurtainBacking,
        apertureZ: 0.002,
      });
      const pane = place(new THREE.Mesh(new THREE.PlaneGeometry(width, height), mats.windowGlassPlain), x, y, -0.048);
      markDetailNoShadow(pane);
      for (const side of [-1, 1]) {
        rec(box(x + side * (width / 2 - 0.036), y, -0.031, 0.072, height, 0.022));
        rec(box(x, y + side * (height / 2 - 0.04), -0.031, width, 0.08, 0.022));
      }
      rec(box(x, y, -0.034, width, 0.045, 0.018));
      seatFrame();
      return;
    }
    const backing = box(x, y, z, width, height, 0.04, mats.windowCurtainBacking);
    backing.userData.isWindowBacking = true;
    const pane = place(new THREE.Mesh(new THREE.PlaneGeometry(width, height), mats.windowGlassPlain), x, y, z + 0.036);
    markDetailNoShadow(pane);
    const fZ = z + 0.04;
    const fD = 0.105;
    for (const side of [-1, 1]) {
      box(x + side * (width / 2 - 0.036), y, fZ, 0.072, height, fD);
      box(x, y + side * (height / 2 - 0.04), fZ, width, 0.08, fD);
    }
    box(x, y, z + 0.05, width, 0.045, 0.075);
  }
  for (const x of [-2.42, -0.06, 2.56, 4.5]) {
    sash(x, 4.48, 0, 1.03, 1.62, true);
    place(createStoneSill(1.19, 0.09, 0.28, mats), x, 3.628, 0.015);
    for (const y of [3.75, 3.91]) box(x, y, 0.145, 1.06, 0.025, 0.025);
    for (const dx of [-0.48, 0, 0.48]) {
      box(x + dx, 3.82, 0.145, 0.035, 0.28, 0.035);
      place(new THREE.Mesh(new THREE.OctahedronGeometry(0.045), paint), x + dx, 3.98, 0.145).scale.y = 1.6;
    }
  }

  // The pavement falls from about +0.36 m on the left to +0.18 m
  // at the main entrance. Both open onto the same floor inside.
  const threshold = 0.47;
  const doorHeight = 1.93;
  const spring = threshold + doorHeight + 0.08;

  // Keep the soffit above the fanlight and the ridge below the sills.
  const hoodY = spring + 0.72;
  const trimHeight = hoodY - 0.14 - 2.81;
  // Glazed returns and paired sash fronts beneath one hipped slate hood.
  for (const x of [-2.38, 2.73]) {
    box(x, 2.81 + trimHeight / 2, 0.28, 2.36, trimHeight, 0.56);
    const base = place(createBrickBox(2.32, 0.82, 0.52, mats), x, 0.41, 0.25);
    base.userData.isSquareCollider = true;
    box(x, 0.84, 0.29, 2.46, 0.08, 0.61);
    for (const side of [-1, 1]) {
      sash(x + side * 0.575, 1.84, 0.49, 1.15, 1.94);
      const edge = x + side * 1.12;
      box(edge, 1.84, 0.23, 0.056, 1.94, 0.46, glass);
      box(edge, 1.84, 0.23, 0.08, 0.045, 0.46);
      box(edge, 1.84, 0.05, 0.09, 1.94, 0.1);
    }
  }
  place(createHipRoof({ width: 7.84, depth: 1.56, pitchHeight: 3.58 - hoodY, overhang: 0, mats }), 0.175, hoodY, -0.02);

  const [left, centre, right] = doorXs;
  const archBrick = new THREE.MeshStandardMaterial({ color: 0x954931, roughness: 0.92 });
  function fanlight(x, y, r, brick) {
    const half = Math.PI;
    place(new THREE.Mesh(new THREE.CircleGeometry(r, 32, 0, half), glass), x, y, 0.07);
    place(new THREE.Mesh(new THREE.RingGeometry(r, r + 0.085, 32, 1, 0, half), paint), x, y, 0.16);
    for (let i = -2; i <= 2; i++) {
      const dx = i * r / 3;
      const length = Math.sqrt(r * r - dx * dx);
      box(x + dx, y + length / 2, 0.09, 0.014, length, 0.02, mats.ironDark);
    }
    if (brick) {
      const angle = half / 21;
      for (let i = 0; i < 21; i++) {
        const face = new THREE.RingGeometry(r + 0.085, r + 0.30, 3, 1, i * angle, angle - 0.009);
        place(new THREE.Mesh(face, archBrick), x, y, 0.052);
      }
    }
  }
  // The right-hand passage has its own lower entrance at street level.
  for (const [x, width, base, height] of [[left, 0.94, threshold, doorHeight], [right, 0.74, 0, 2.12]]) {
    box(x, base + height / 2, 0.055, width, height, 0.075);
    const jamb = height + 0.08;
    for (const side of [-1, 1]) box(x + side * (width / 2 + 0.042), base + jamb / 2, 0.09, 0.085, jamb, 0.14);
    box(x, base + height + 0.04, 0.09, width, 0.08, 0.14);
    fanlight(x, base + jamb, width / 2, true);
    box(x - width * 0.39, base + 1.03, 0.12, 0.045, 0.11, 0.06, mats.ironDark);
  }
  box(left, threshold + 1.285, 0.098, 0.69, 1.04, 0.025, glass);
  for (const dx of [-0.19, 0.19]) box(left + dx, threshold + 0.385, 0.11, 0.29, 0.51, 0.04);
  const landing = 0.31;
  place(createStoneStep(1.34, threshold, 0.52, mats), left, threshold / 2, 0.26);
  place(createStoneStep(1.68, landing, 0.84, mats), centre, landing / 2, 0.42);
  place(createStoneStep(1.41, threshold - landing, 0.52, mats), centre, (landing + threshold) / 2, 0.26);
  place(createDoor({ w: 0.9, h: doorHeight, mats, hasStep: false }), centre, threshold, 0.01);
  fanlight(centre, spring, 0.45, false);

  // Victorian cast-iron boot scrapers set on the pavement beside both main front doorsteps
  for (const [sx, sz] of [[left - 0.84, 0.24], [centre + 1.02, 0.26]]) {
    const scraper = createBootScraper(mats);
    scraper.position.set(sx, paveLocalY(sx) + 0.065, sz);
    front.add(scraper);
  }

  const plaque = document.createElement('canvas');
  plaque.width = 384;
  plaque.height = 288;
  const ctx = plaque.getContext('2d');
  ctx.fillStyle = '#142335';
  ctx.beginPath();
  ctx.roundRect(0, 0, 384, 288, 28);
  ctx.fill();
  ctx.fillStyle = '#fff6dd';
  ctx.textAlign = 'center';
  ctx.font = 'bold 61px Georgia, serif';
  ctx.fillText('BELMONT', 192, 125, 344);
  ctx.fillText('HOUSE', 192, 204);
  const map = new THREE.CanvasTexture(plaque);
  map.colorSpace = THREE.SRGBColorSpace;
  place(new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.54),
    new THREE.MeshStandardMaterial({ map, alphaTest: 0.5 })), 1.24, 4.81, 0.045);

  setShadow(g, true, true);
  return g;
}

// 5E. HIGH STREET WEST VICTORIAN TWIN-GABLET & GEORGIAN RESIDENTIAL TERRACE (Ref 555, immediately left/SE of Belmont House)
// Upper storey faithfully matches Princes Risborough High Street architecture:
//   - Right two-thirds (x in [-3.57, +w/2], adjoining Belmont House): weathered red-brick range under a continuous clay-tile
//     gable roof (ridge running straight to the right end), two steeply-pitched clay tile-hung dormer gablets with scrolled white
//     bargeboards, continuous white fret-cut scalloped eaves valance, twin projecting tripartite white bay windows with wrought-iron
//     sill window-box guard rails, wrought-iron wall tie, vertical downpipes, and the corner enamel "High Street" nameplate.
//   - Left third (x in [-w/2, -3.57]): older plain red-brick Georgian frontage under the continuous clay-tile roof meeting a
//     raised brick party parapet at the far left, with a 6-over-6 (12-pane) white sliding sash window, flat pale lintel & sill.
// Ground floor: pure red-brick residential frontage featuring the right-hand "FERNLEIGH" (No. 69) doorway, matching ground-floor
//   tripartite bay windows & central residential door, and a left Georgian 6-over-6 sash & panelled front door.
function buildHighStWestTerrace555(terrace, mats) {
  const { w, d } = terrace;
  const g = new THREE.Group();
  const h = 5.65;
  const pitchH = 2.60;
  const frontZ = d / 2;
  const seamX = -3.57; // Exact OSM boundary between 311833860 (left) and 311833846+311833852 (right twin-gablet range)

  const paint = mats.whitePaint;
  const darkIron = mats.ironDark;
  const curtainMat = (mats.windowCurtainVariants && mats.windowCurtainVariants[0]) || mats.windowCurtainBacking;

  // Compute exact local terrain & pavement top height at any local X along the sloping High Street West frontage
  const cRot = Math.cos(terrace.rotY), sRot = Math.sin(terrace.rotY);
  const toWorld = (lx, lz) => [terrace.x + lx * cRot + lz * sRot, terrace.z - lx * sRot + lz * cRot];
  const baseY = getFootprintGroundInfo([
    toWorld(-w / 2, -d / 2), toWorld(w / 2, -d / 2), toWorld(w / 2, d / 2), toWorld(-w / 2, d / 2)
  ]).baseY;
  const paveLocalY = (lx) => {
    const [wx, wz] = toWorld(lx, frontZ);
    const [kx, kz] = toWorld(lx, frontZ + 3.6);
    const backH = getTerrainHeight(wx, wz);
    const curbH = getTerrainHeight(kx, kz);
    return Math.max(backH + 0.21, curbH + 0.21) - baseY;
  };

  // 1. Main warm red brickwork body (exposed brick running cleanly down to pavement level)
  const body = createBrickBox(w, h, d, mats, 'brickRed');
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);

  // The twin-gablet frontage has slightly darker, weathered brickwork up to the eaves.
  {
    const bandY0 = 4.22;
    const bandH = h - bandY0;
    const bandW = w / 2 - seamX;
    const darkUpperBrickMat = mats.makeScaledBrick(mats.sets.brickBrewery, bandW / 2.2, bandH / 2.2, 0.94).clone();
    darkUpperBrickMat.color.set('#f5eae5');
    const upperBand = new THREE.Mesh(new THREE.BoxGeometry(bandW, bandH, 0.018), darkUpperBrickMat);
    upperBand.position.set(seamX + bandW / 2, bandY0 + bandH / 2, frontZ + 0.008);
    upperBand.receiveShadow = true;
    g.add(upperBand);
  }

  // 2. Continuous weathered clay-tile gable roof: ridge runs straight all the way to the right (+w/2) end adjoining Belmont House
  {
    const roof = createGableRoof({
      width: d,
      length: w,
      pitchHeight: pitchH,
      overhangX: 0.22,
      overhangZ: 0.06,
      mats,
      roofSet: 'clayTile',
      gableBrickType: 'brickBrewery'
    });
    roof.rotation.y = Math.PI / 2;
    roof.position.y = h;
    g.add(roof);

    // Left (-X) raised brick party parapet wall rising above the clay-tile roof (matching far left of photo!)
    const gShape = new THREE.Shape();
    gShape.moveTo(-d / 2, 0);
    gShape.lineTo(d / 2, 0);
    gShape.lineTo(0, pitchH + 0.52);
    gShape.closePath();
    const parapetGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.34, bevelEnabled: false });
    parapetGeo.rotateY(Math.PI / 2);
    const parapet = new THREE.Mesh(parapetGeo, mats.makeScaledBrick(mats.sets.brickBrewery, 2.5, 1.4, 0.92));
    parapet.position.set(-w / 2 - 0.04, h - 0.05, 0);
    parapet.castShadow = true;
    parapet.receiveShadow = true;
    g.add(parapet);

    // Pale stone coping stones along the raised left party parapet slopes
    const copingSlope = Math.hypot(d / 2, pitchH + 0.52);
    const copingAng = Math.atan2(pitchH + 0.52, d / 2);
    for (const side of [-1, 1]) {
      const cope = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, copingSlope + 0.12), mats.stone);
      cope.position.set(-w / 2 + 0.13, h - 0.03 + (pitchH + 0.52) / 2, side * d / 4);
      cope.rotation.x = side * copingAng;
      g.add(cope);
    }

    // Continuous dark terracotta ridge tiles running straight to the right end (+w/2)
    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, w + 0.20, 6), mats.terracotta);
    ridgeCap.rotation.z = Math.PI / 2;
    ridgeCap.position.set(0, h + pitchH + 0.03, 0);
    g.add(ridgeCap);

    // Weathered brick chimney stacks along the ridge (party wall at seamX and mid twin-gablet house)
    for (const cx of [seamX - 0.15, 2.55]) {
      const chim = createChimneyStack({ w: 0.92, d: 0.66, h: 1.95, pots: 2, mats });
      chim.position.set(cx, h + pitchH - 0.62, -0.35);
      g.add(chim);
    }
  }

  // 3. Eaves guttering, plain dark left fascia, white Victorian scalloped eaves valance (right), and downpipes
  {
    // Continuous black half-round cast-iron eaves gutter across full frontage
    addIronGutter(g,mats,[-w/2-.09,h-.02,frontZ+.27],[w/2+.09,h-.02,frontZ+.27]);

    // Plain dark painted eaves fascia on left Georgian section (-w/2 .. seamX)
    const leftW = seamX - (-w / 2);
    const leftFascia = new THREE.Mesh(new THREE.BoxGeometry(leftW, 0.18, 0.08), darkIron);
    leftFascia.position.set(-w / 2 + leftW / 2, h - 0.11, frontZ + 0.13);
    g.add(leftFascia);

    // Signature white-painted fret-cut scalloped Victorian eaves valance across the twin-gablet section (seamX .. +w/2)
    const addScallopedValance = (x0, x1) => {
      const span = x1 - x0;
      if (span < 0.25) return;
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.lineTo(0, -0.10);
      const cnt = Math.max(2, Math.round(span / 0.20));
      for (let i = 0; i < cnt; i++) {
        sh.quadraticCurveTo((i + 0.5) * span / cnt, -0.27, (i + 1) * span / cnt, -0.10);
      }
      sh.lineTo(span, 0);
      sh.closePath();
      const valMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(sh, { depth: 0.036, bevelEnabled: false, curveSegments: 6 }),
        paint
      );
      valMesh.position.set(x0, h - 0.05, frontZ + 0.15);
      g.add(valMesh);
    };

    const gabletXs = [-0.15, 5.15];
    const gW = 3.22;
    const gH = 1.88;

    // Scalloped eaves segments between seam, both gablets, and right hipped corner
    addScallopedValance(seamX, gabletXs[0] - gW / 2 + 0.12);
    addScallopedValance(gabletXs[0] + gW / 2 - 0.12, gabletXs[1] - gW / 2 + 0.12);
    addScallopedValance(gabletXs[1] + gW / 2 - 0.12, w / 2 + 0.08);

    // Two vertical black cast-iron rainwater downpipes with curved 90° shoes seated at local pavement height
    for (const dpX of [seamX - 0.06, w / 2 - 0.14]) {
      const py = paveLocalY(dpX);
      const dp = createDownpipe(h-.02-py, mats, .20);
      dp.position.set(dpX, py, frontZ + 0.07);
      g.add(dp);
    }

    // 4. TWO MATCHING CLAY TILE-HUNG TRIANGULAR DORMER GABLETS + WHITE BARGEBOARDS & TRIPARTITE BAY WINDOWS
    // Procedural weathered dark terracotta/brown overlapping clay tile-hanging material for the gablet tympana
    const tileHangCanvas = document.createElement('canvas');
    tileHangCanvas.width = 256;
    tileHangCanvas.height = 256;
    const tCtx = tileHangCanvas.getContext('2d');
    tCtx.fillStyle = '#4e271c';
    tCtx.fillRect(0, 0, 256, 256);
    const rows = 8, cols = 8;
    const rh = 256 / rows, cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = ((r * 13 + c * 7) & 7) - 3;
        tCtx.fillStyle = `rgb(${102 + shade * 4}, ${50 + shade * 2}, ${35 + shade * 2})`;
        tCtx.fillRect(c * cw + shift + 1, r * rh + 1, cw - 2, rh - 3);
      }
      // Crisp horizontal shadow lap under each overlapping clay tile course
      tCtx.fillStyle = 'rgba(20, 10, 8, 0.58)';
      tCtx.fillRect(0, (r + 1) * rh - 3, 256, 3);
    }
    const tileHangTex = new THREE.CanvasTexture(tileHangCanvas);
    tileHangTex.colorSpace = THREE.SRGBColorSpace;
    tileHangTex.wrapS = tileHangTex.wrapT = THREE.RepeatWrapping;
    tileHangTex.repeat.set(0.65, 0.72);
    const tileHangMat = new THREE.MeshStandardMaterial({ map: tileHangTex, roughness: 0.90 });

    const gHalf = gW / 2;
    const gShape = new THREE.Shape();
    gShape.moveTo(-gHalf, 0);
    gShape.lineTo(gHalf, 0);
    gShape.lineTo(0, gH);
    gShape.closePath();
    const gFaceGeo = new THREE.ShapeGeometry(gShape);
    const gUv = gFaceGeo.attributes.uv;
    const gPos = gFaceGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      gUv.setXY(i, (gPos.getX(i) + gHalf) / gW, gPos.getY(i) / gH);
    }

    const bargeSlope = Math.hypot(gHalf + 0.16, gH + 0.10);
    const bargeAng = Math.atan2(gH + 0.10, gHalf + 0.16);
    const dormDepth = 4.15;

    for (const gx of gabletXs) {
      const dGroup = new THREE.Group();
      dGroup.position.set(gx, h - 0.04, frontZ + 0.16);

      // Clay-tile dormer cross-roof projecting seamlessly back into the main pitched roof
      const dRoof = createGableRoof({
        width: gW + 0.24,
        length: dormDepth,
        pitchHeight: gH + 0.08,
        overhangX: 0.14,
        overhangZ: 0.14,
        mats,
        roofSet: 'clayTile',
        gableBrickType: 'brickBrewery'
      });
      dRoof.position.set(0, -0.02, -dormDepth / 2 + 0.08);
      dGroup.add(dRoof);

      // Weathered brown clay tile-hung triangular tympanum face
      const tymp = new THREE.Mesh(gFaceGeo, tileHangMat);
      tymp.position.set(0, 0, 0.10);
      tymp.castShadow = true;
      tymp.receiveShadow = true;
      dGroup.add(tymp);

      // Bold white-painted Victorian timber bargeboards with overhanging bracket tails
      for (const side of [-1, 1]) {
        const barge = new THREE.Mesh(new THREE.BoxGeometry(bargeSlope + 0.14, 0.19, 0.11), paint);
        barge.position.set(side * (gHalf / 2 + 0.06), gH / 2 + 0.03, 0.16);
        barge.rotation.z = -side * bargeAng;
        dGroup.add(barge);
        // Sculpted white lower bargeboard bracket foot under each eave tail
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.16), paint);
        foot.position.set(side * (gHalf + 0.14), -0.07, 0.14);
        dGroup.add(foot);
      }
      // Small apex ridge finial tile
      const apexCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.28, 6), mats.terracotta);
      apexCap.rotation.x = Math.PI / 2;
      apexCap.position.set(0, gH + 0.14, 0.10);
      dGroup.add(apexCap);

      g.add(dGroup);

      // Projecting white-painted tripartite Victorian bay window directly under each tile-hung gablet
      const bay = new THREE.Group();
      const bayW = 2.74;
      const bayH = 1.72;
      const bayOut = 0.22;
      const bayY = 4.62;
      bay.position.set(gx, bayY, frontZ);

      // Boxed white outer surround + head cornice tucked cleanly under the eaves
      const head = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.16, 0.11, bayOut + 0.12), paint);
      head.position.set(0, bayH / 2 + 0.04, bayOut / 2);
      bay.add(head);
      const sill = createStoneSill(bayW + 0.24, 0.10, bayOut + 0.15, mats);
      sill.position.set(0, -bayH / 2 - 0.04, bayOut / 2 + 0.025);
      bay.add(sill);

      // Recessed curtained backing & glazing across tripartite opening (wide central 1-over-1 + 2 narrow sidelights)
      const backMesh = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.06, bayH - 0.04, bayOut), curtainMat);
      backMesh.position.set(0, 0, bayOut / 2 - 0.02);
      backMesh.userData.isWindowBacking = true;
      bay.add(backMesh);
      const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(bayW - 0.08, bayH - 0.06), mats.windowGlassPlain);
      glassPane.position.set(0, 0, bayOut + 0.005);
      markDetailNoShadow(glassPane);
      bay.add(glassPane);

      // Moulded white outer jambs, two inner tripartite mullions, top/bottom sash rails & central meeting rails
      for (const mx of [-bayW / 2 + 0.04, -0.66, 0.66, bayW / 2 - 0.04]) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.095, bayH, bayOut + 0.06), paint);
        mullion.position.set(mx, 0, bayOut / 2 + 0.01);
        bay.add(mullion);
      }
      for (const my of [bayH / 2 - 0.045, 0.02, -bayH / 2 + 0.045]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.04, my === 0.02 ? 0.055 : 0.075, 0.06), paint);
        rail.position.set(0, my, bayOut + 0.02);
        bay.add(rail);
      }

      // Delicate white-painted Victorian wrought-iron window-box guard rail with decorative finials (matching photo!)
      const guardZ = bayOut + 0.095;
      const guardY = -bayH / 2 + 0.20;
      const guardBar = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.44, 0.028, 0.028), paint);
      guardBar.position.set(0, guardY, guardZ);
      bay.add(guardBar);
      for (const endSide of [-1, 1]) {
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.08, 4), paint);
        tip.rotation.z = -endSide * Math.PI / 2;
        tip.position.set(endSide * (bayW / 2 + 0.25), guardY, guardZ);
        bay.add(tip);
        const stay = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.16), paint);
        stay.position.set(endSide * (bayW / 2 + 0.10), guardY, guardZ - 0.07);
        bay.add(stay);
      }
      for (const fx of [-0.94, 0.0, 0.94]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 0.028), paint);
        post.position.set(fx, -bayH / 2 + 0.15, guardZ);
        bay.add(post);
        const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.046), paint);
        finial.scale.set(0.85, 1.45, 0.85);
        finial.position.set(fx, -bayH / 2 + 0.32, guardZ);
        bay.add(finial);
      }

      g.add(bay);
    }

    // Wrought-iron decorative wall-tie anchor on the brickwork between the two bay windows (matching photo)
    {
      const tieX = 2.45, tieY = 4.10;
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.72, 0.035), darkIron);
      vBar.position.set(tieX, tieY, frontZ + 0.034);
      g.add(vBar);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.035), darkIron);
      hBar.position.set(tieX, tieY + 0.04, frontZ + 0.038);
      g.add(hBar);
    }

    // Historic white enamel "High Street" corner street nameplate at far right (matching photo)
    {
      const sc = document.createElement('canvas');
      sc.width = 384;
      sc.height = 96;
      const sctx = sc.getContext('2d');
      sctx.fillStyle = '#ece9e1';
      sctx.fillRect(0, 0, 384, 96);
      sctx.strokeStyle = '#1f2326';
      sctx.lineWidth = 6;
      sctx.strokeRect(5, 5, 374, 86);
      sctx.fillStyle = '#1d2226';
      sctx.font = 'bold 54px Georgia, serif';
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText('High Street', 192, 50);
      const sTex = new THREE.CanvasTexture(sc);
      sTex.colorSpace = THREE.SRGBColorSpace;
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.21, 0.022),
        [darkIron, darkIron, darkIron, darkIron, new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.45 }), darkIron]
      );
      signMesh.position.set(w / 2 - 0.85, 3.68, frontZ + 0.02);
      g.add(signMesh);
    }
  }

  // 5. UPPER STOREY — LEFT RED-BRICK GEORGIAN SECTION (x in [-w/2, seamX]): recessed wooden 6-over-6 sash (7.5 cm inset) + proud stone sill
  const addGeorgianSixOverSix = (winX, winY, winW, winH) => {
    const gw = new THREE.Group();
    gw.position.set(winX, winY, frontZ);
    const addRec = (mesh) => {
      mesh.renderOrder = RECESSED_WINDOW_ORDER;
      gw.add(mesh);
      return mesh;
    };

    const seatFrame = attachWindowRecess(gw, {
      w: winW,
      h: winH,
      backingMat: curtainMat,
      apertureZ: 0.002,
    });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.08, winH - 0.08), mats.windowGlassPlain);
    pane.position.z = -0.048;
    markDetailNoShadow(pane);
    gw.add(pane);

    // Recessed wooden box frame & meeting rail
    for (const side of [-1, 1]) {
      const jamb = addRec(new THREE.Mesh(new THREE.BoxGeometry(0.075, winH, 0.022), paint));
      jamb.position.set(side * (winW / 2 - 0.0375), 0, -0.031);
      const rail = addRec(new THREE.Mesh(new THREE.BoxGeometry(winW, 0.075, 0.022), paint));
      rail.position.set(0, side * (winH / 2 - 0.0375), -0.031);
    }
    const meet = addRec(new THREE.Mesh(new THREE.BoxGeometry(winW - 0.08, 0.046, 0.018), paint));
    meet.position.set(0, 0.02, -0.034);

    // True 6-over-6 (3 cols × 2 rows per sash) slim wooden glazing bars inset inside the frame
    for (const bx of [-winW / 6, winW / 6]) {
      const vBar = addRec(new THREE.Mesh(new THREE.BoxGeometry(0.022, winH - 0.12, 0.014), paint));
      vBar.position.set(bx, 0, -0.036);
    }
    for (const by of [winH * 0.25, -winH * 0.24]) {
      const hBar = addRec(new THREE.Mesh(new THREE.BoxGeometry(winW - 0.12, 0.022, 0.014), paint));
      hBar.position.set(0, by, -0.036);
    }

    seatFrame();
    // Flush pale stone flat lintel & proud projecting stone sill (tucks cleanly under inset frame!)
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.34, 0.075, 0.016), mats.stone);
    lintel.position.set(0, winH / 2 + 0.048, 0.002);
    gw.add(lintel);
    const sill = createStoneSill(winW + 0.20, 0.095, 0.26, mats, { alignOut: 0.11 });
    sill.position.set(0, -winH / 2 - 0.045, -0.020);
    gw.add(sill);

    g.add(gw);
  };
  addGeorgianSixOverSix(-6.68, 4.54, 1.48, 1.72);

  // 6. GROUND FLOOR — EXPOSED RED-BRICK RESIDENTIAL FRONTAGE (all door thresholds strictly above sloping pavement!)
  const vitMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.90 });
  const redArchMat = new THREE.MeshStandardMaterial({ color: 0x8b4632, roughness: 0.90 });

  // Helper: residential panelled doorway seated above local pavement top with 2 grounded stone steps, brick arch & cast-iron foot scraper
  const addResidentialDoor = (dx, doorColorHex, scraperSide = 1) => {
    const dg = new THREE.Group();
    const dW = 0.96, dH = 2.04;
    const paveY = paveLocalY(dx);
    const thresholdY = Math.max(0.16, paveY + 0.24); // Always >= 24 cm above sloping pavement AND above ground!
    const stepBaseY = paveY - 0.10;
    const stepTotal = thresholdY - stepBaseY;
    dg.position.set(dx, 0, frontZ);

    const doorLeafMat = new THREE.MeshStandardMaterial({ color: doorColorHex, roughness: 0.72 });
    const doorMesh = createDoor({
      w: dW, h: dH, mats, hasFanlight: true, hasStep: false, doorMat: doorLeafMat
    });
    doorMesh.position.set(0, thresholdY, 0.02);
    dg.add(doorMesh);

    // Alternating red & dark vitrified-header segmental brick arch above fanlight
    const archTopY = thresholdY + dH + 0.50;
    const archSpan = dW + 0.28;
    for (let i = 0; i < 11; i++) {
      const t = (i + 0.5) / 11 - 0.5;
      const v = new THREE.Mesh(
        new THREE.BoxGeometry(0.095, 0.21, 0.045),
        (i % 2 === 1) ? vitMat : redArchMat
      );
      v.position.set(t * archSpan, archTopY + 0.08 * (1 - 4 * t * t), 0.022);
      v.rotation.z = -t * 0.26;
      dg.add(v);
    }

    const botH = stepTotal * 0.62;
    const topH = stepTotal - botH;
    const botStep = createStoneStep(dW + 0.34, botH, 0.40, mats);
    botStep.position.set(0, stepBaseY + botH / 2, 0.20);
    botStep.receiveShadow = true;
    dg.add(botStep);
    const topStep = createStoneStep(dW + 0.14, topH, 0.22, mats);
    topStep.position.set(0, thresholdY - topH / 2, 0.11);
    topStep.receiveShadow = true;
    dg.add(topStep);

    // Cast-iron Victorian boot scraper set on the stone pavement beside the doorstep
    const scraper = createBootScraper(mats);
    const scrapOffX = scraperSide * (dW / 2 + 0.34);
    scraper.position.set(scrapOffX, paveLocalY(dx + scrapOffX) + 0.075, 0.22);
    dg.add(scraper);

    g.add(dg);
  };

  // (a) Twin Ground-Floor Projecting Tripartite White Victorian Bay Windows directly below the two upper bays
  for (const bx of [-0.15, 5.15]) {
    const bay = new THREE.Group();
    const bayW = 2.74;
    const bayH = 1.76;
    const bayOut = 0.24;
    const bayY = 1.84;
    const py = paveLocalY(bx);
    bay.position.set(bx, bayY, frontZ);

    // Weathered brick lower apron extending cleanly down into the sloping pavement
    const apronTop = -bayH / 2 - 0.04;
    const apronBot = (py - 0.16) - bayY;
    const apronH = Math.max(0.4, apronTop - apronBot);
    const apron = createBrickBox(bayW + 0.06, apronH, bayOut + 0.06, mats, 'brickRed');
    apron.position.set(0, apronBot + apronH / 2, (bayOut - 0.02) / 2);
    bay.add(apron);

    // Projecting white wooden cornice hood & moulded stone sill
    const head = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.22, 0.12, bayOut + 0.16), paint);
    head.position.set(0, bayH / 2 + 0.06, bayOut / 2 + 0.02);
    bay.add(head);
    const sill = createStoneSill(bayW + 0.20, 0.10, bayOut + 0.13, mats);
    sill.position.set(0, -bayH / 2 - 0.04, bayOut / 2 + 0.015);
    bay.add(sill);

    // Curtained glazing + tripartite wooden mullions & 1-over-1 sash meeting rail
    const backMesh = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.06, bayH - 0.04, bayOut), curtainMat);
    backMesh.position.set(0, 0, bayOut / 2 - 0.02);
    backMesh.userData.isWindowBacking = true;
    bay.add(backMesh);
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(bayW - 0.08, bayH - 0.06), mats.windowGlassPlain);
    glassPane.position.set(0, 0, bayOut + 0.005);
    markDetailNoShadow(glassPane);
    bay.add(glassPane);

    for (const mx of [-bayW / 2 + 0.04, -0.66, 0.66, bayW / 2 - 0.04]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.095, bayH, bayOut + 0.06), paint);
      mullion.position.set(mx, 0, bayOut / 2 + 0.01);
      bay.add(mullion);
    }
    for (const my of [bayH / 2 - 0.045, 0.04, -bayH / 2 + 0.045]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.04, my === 0.04 ? 0.055 : 0.075, 0.06), paint);
      rail.position.set(0, my, bayOut + 0.02);
      bay.add(rail);
    }

    g.add(bay);
  }

  // (b) Central Victorian Residential Front Doorway between the two ground-floor bay windows (under wrought-iron wall-tie)
  addResidentialDoor(2.45, '#1f352a');

  // (c) Far-Right Exposed-Brick Private Entrance ("FERNLEIGH" / No. 69, x = +8.46, right beside the corner downpipe)
  {
    const fd = new THREE.Group();
    const doorCX = 8.46;
    const frameW = 1.18;
    const doorW = 0.88;
    const paveY = paveLocalY(doorCX);
    const stepBase = Math.max(0.14, paveY + 0.28); // Threshold 28 cm above pavement & strictly above ground!
    const groundFoot = paveY - 0.14;
    const doorH = 1.94;
    const jambTop = stepBase + doorH + 0.16;
    const jambH = jambTop - groundFoot;
    const peakRise = 0.11;
    fd.position.set(doorCX, 0, frontZ);

    // Lower grey-stone rendered plinth patch on the right extending cleanly into the sloping pavement
    const renderTop = paveY + 0.84;
    const renderH = renderTop - groundFoot;
    const cornerRender = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, renderH, 0.036),
      new THREE.MeshStandardMaterial({ color: 0x76786f, roughness: 0.92 })
    );
    cornerRender.position.set(0.77, groundFoot + renderH / 2, 0.022);
    fd.add(cornerRender);

    // Alternating red & dark vitrified-header segmental brick arch over the peaked white doorcase
    const archSteps = 13;
    for (let i = 0; i < archSteps; i++) {
      const t = (i + 0.5) / archSteps - 0.5;
      const ax = t * (frameW + 0.04);
      const ay = jambTop + peakRise * (1 - 4 * t * t) + 0.11;
      const tilt = -t * 0.28;
      const voussoir = new THREE.Mesh(
        new THREE.BoxGeometry(0.088, 0.21, 0.05),
        (i % 2 === 1) ? vitMat : redArchMat
      );
      voussoir.position.set(ax, ay, 0.025);
      voussoir.rotation.z = tilt;
      fd.add(voussoir);
    }

    // White-painted outer vertical timber jambs extending cleanly into pavement level
    const jambW = (frameW - doorW) / 2;
    for (const side of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, jambH, 0.09), paint);
      jamb.position.set(side * (doorW / 2 + jambW / 2), groundFoot + jambH / 2, 0.045);
      fd.add(jamb);
    }

    // Shallow-peaked white timber lintel head & frieze board carrying "FERNLEIGH"
    const headShape = new THREE.Shape();
    headShape.moveTo(-frameW / 2, 0);
    headShape.lineTo(frameW / 2, 0);
    headShape.lineTo(frameW / 2, 0.16);
    headShape.lineTo(0, 0.16 + peakRise);
    headShape.lineTo(-frameW / 2, 0.16);
    headShape.closePath();
    const headGeo = new THREE.ExtrudeGeometry(headShape, { depth: 0.10, bevelEnabled: false });
    const headMesh = new THREE.Mesh(headGeo, paint);
    headMesh.position.set(0, stepBase + doorH, 0.0);
    fd.add(headMesh);

    // Subtle projecting white top drip moulding along the two pitched slopes of the lintel cap
    const capSlope = Math.hypot(frameW / 2 + 0.04, peakRise);
    const capAng = Math.atan2(peakRise, frameW / 2);
    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(capSlope, 0.045, 0.14), paint);
      cap.position.set(side * frameW / 4, jambTop + peakRise / 2 + 0.01, 0.065);
      cap.rotation.z = -side * capAng;
      fd.add(cap);
    }

    // "FERNLEIGH" frieze lettering painted on the white head board
    const fc = document.createElement('canvas');
    fc.width = 512;
    fc.height = 96;
    const fctx = fc.getContext('2d');
    fctx.clearRect(0, 0, 512, 96);
    fctx.fillStyle = '#1b1d1f';
    fctx.font = 'bold 54px Georgia, serif';
    fctx.textAlign = 'center';
    fctx.textBaseline = 'middle';
    fctx.fillText('FERNLEIGH', 256, 52);
    const fTex = new THREE.CanvasTexture(fc);
    fTex.colorSpace = THREE.SRGBColorSpace;
    const fernSign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.13),
      new THREE.MeshStandardMaterial({ map: fTex, transparent: true, alphaTest: 0.25, roughness: 0.65 })
    );
    fernSign.position.set(0, stepBase + doorH + 0.085, 0.106);
    fd.add(fernSign);

    // Recessed white-painted vertical-boarded timber door with subtle plank seams & "69" on the top rail
    const doorCanvas = document.createElement('canvas');
    doorCanvas.width = 256;
    doorCanvas.height = 512;
    const dctx = doorCanvas.getContext('2d');
    dctx.fillStyle = '#ebeae4';
    dctx.fillRect(0, 0, 256, 512);
    dctx.strokeStyle = 'rgba(75, 78, 80, 0.38)';
    dctx.lineWidth = 3;
    dctx.strokeRect(10, 14, 236, 486);
    for (let i = 1; i < 6; i++) {
      const gx = 10 + (i / 6) * 236;
      dctx.beginPath();
      dctx.moveTo(gx, 46);
      dctx.lineTo(gx, 496);
      dctx.stroke();
    }
    dctx.strokeStyle = 'rgba(75, 78, 80, 0.26)';
    dctx.lineWidth = 2;
    dctx.beginPath();
    dctx.moveTo(10, 178);
    dctx.lineTo(246, 178);
    dctx.stroke();
    dctx.fillStyle = '#1d1f21';
    dctx.font = 'bold 34px Georgia, serif';
    dctx.textAlign = 'center';
    dctx.textBaseline = 'middle';
    dctx.fillText('69', 128, 30);
    const doorTex = new THREE.CanvasTexture(doorCanvas);
    doorTex.colorSpace = THREE.SRGBColorSpace;
    const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.68 });
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(doorW, doorH, 0.05),
      [paint, paint, paint, paint, doorMat, paint]
    );
    leaf.position.set(0, stepBase + doorH / 2, 0.03);
    fd.add(leaf);

    // Door hardware: dark bronze central letterbox plate, black vertical iron pull handle & brass keyhole escutcheon
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x3b3026, roughness: 0.45, metalness: 0.65 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb6954c, roughness: 0.35, metalness: 0.80 });
    const letterbox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.024), bronzeMat);
    letterbox.position.set(0, stepBase + 1.04, 0.062);
    fd.add(letterbox);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.14, 0.042), darkIron);
    handle.position.set(-0.31, stepBase + 1.15, 0.074);
    fd.add(handle);
    const escutcheon = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 8), brassMat);
    escutcheon.rotation.x = Math.PI / 2;
    escutcheon.position.set(-0.34, stepBase + 0.90, 0.062);
    fd.add(escutcheon);

    // Two weathered pale stone front steps grounded cleanly below the sloping pavement top
    const totalStepH = stepBase - groundFoot;
    const botH = totalStepH * 0.65;
    const topH = totalStepH - botH;
    const botStep = createStoneStep(frameW + 0.08, botH, 0.36, mats);
    botStep.position.set(0, groundFoot + botH / 2, 0.18);
    botStep.receiveShadow = true;
    fd.add(botStep);
    const topStep = createStoneStep(doorW + 0.04, topH, 0.18, mats);
    topStep.position.set(0, stepBase - topH / 2, 0.09);
    topStep.receiveShadow = true;
    fd.add(topStep);

    // Cast-iron Victorian boot scraper beside the left edge of the Fernleigh doorstep
    const fernScraper = createBootScraper(mats);
    const fernScrapX = -0.78;
    fernScraper.position.set(fernScrapX, paveLocalY(doorCX + fernScrapX) + 0.075, 0.22);
    fd.add(fernScraper);

    g.add(fd);
  }

  // (d) Left Georgian Residential Ground Floor (x in [-w/2, seamX]): matching flush 6-over-6 sash + panelled front door
  addGeorgianSixOverSix(-6.68, 1.72, 1.48, 1.76);
  addResidentialDoor(-4.58, '#232b32', -1);

  setShadow(g, true, true);
  return g;
}

// Shop samples face along the window. Each horizontal section measures
// height, toe, back and half-width in metres, from the sole upwards.
function tappingFootwear() {
  const finish = (color,roughness=.48) => new THREE.MeshStandardMaterial({color,roughness});
  const black = finish('#292323',.29), tan = finish('#b46c37'), oxblood = finish('#7d3022',.34);
  const calf = finish('#623820'), cream = finish('#dbbe8d'), elastic = finish('#322827',.95);
  const sole = finish('#211915'), welt = finish('#b38452'), lining = finish('#120e0b',.98);
  const button = new THREE.MeshStandardMaterial({color:'#edc184',metalness:.46,roughness:.31});
  const styles = {
    riding: [black,.027,[[.134,.042,.143,.044],[.24,.038,.15,.056],[.37,.024,.16,.068],[.43,.026,.16,.067]]],
    button: [oxblood,.046,[[.125,.046,.139,.04],[.19,.05,.141,.041],[.27,.035,.155,.053]]],
    work: [tan,.023,[[.12,.029,.149,.054],[.182,.027,.152,.057]]],
    elastic: [calf,.027,[[.118,.039,.145,.046],[.168,.04,.147,.046]]],
    oxford: [oxblood,.021,[]],
    slipper: [black,.054,[]]
  };
  function sample(style, facing) {
    const shoe = new THREE.Group();
    shoe.name = 'Tapping — '+style;
    const [leather,heel,shaft] = styles[style];
    // Lift the waist of the sole over the stacked heel and curl up the toe.
    function point([y,lo,hi,r],angle) {
      const c = Math.cos(angle);
      const x = lo+(hi-lo)*(.5+.5*c);
      const rise = heel*THREE.MathUtils.smoothstep(x,-.042,.085);
      const toe = .012*(1-THREE.MathUtils.smoothstep(x,-.16,-.095));
      const width = r*Math.sin(angle)*(shaft.length && y>.102 ? 1 : 1-.13*c+.12*c*c);
      return new THREE.Vector3(x,y+rise+toe,width);
    }
    function loft(rows,mat,flat=false) {
      const pos=[], idx=[], n=20;
      rows.forEach((row,i)=>{
        for(let j=0;j<n;j++) {
          const p=point(row,2*Math.PI*j/n);
          pos.push(p.x,flat?row[0]:p.y,p.z);
          if(i===0) continue;
          const a=(i-1)*n+j, b=(i-1)*n+(j+1)%n;
          idx.push(a,a+n,b,b,a+n,b+n);
        }
      });
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      shoe.add(new THREE.Mesh(geo,mat));
    }
    function cord(points,r,mat) {
      const curve=new THREE.CatmullRomCurve3(points);
      shoe.add(new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(4,points.length),r,5),mat));
    }
    const base = [.018,-.157,.148,.056];
    loft([[0,.067,.147,.041],[heel+.01,.059,.15,.045]],sole,true);
    loft([[0,-.158,.15,.058],[.012,-.163,.154,.06]],sole);
    loft([[.012,-.163,.154,.06],base],welt);
    const low = style==='slipper';
    const throat = low ? [.051,-.044,.146,.049] : [.086,.02,.147,.05];
    const vamp = [base,[.033,-.156,.149,.056],[.048,-.136,.15,.054],
      low ? [.05,-.09,.15,.051] : [.061,-.076,.151,.053],throat];
    const top = shaft.at(-1) || throat;
    const [y,l,h,r] = top;
    loft(style==='button' ? vamp : [...vamp,...shaft],leather);
    const inside = [y,l+.008,h-.008,r-.007];
    loft([top,[y+.005,l,h,r],inside],style==='riding'?tan:welt);
    loft([inside,[y-.025,(l+h)/2-.001,(l+h)/2+.001,.001]],lining);
    if (style==='riding') loft([[.375,.022,.162,.069],[.427,.024,.162,.069]],tan);
    if (style==='button') {
      loft([throat,...shaft],cream);
      const seam=shaft.map(row=>point(row,1.98*facing));
      cord(seam,.003,calf);
      for(let i=0;i<6;i++) {
        const stud=new THREE.Mesh(new THREE.SphereGeometry(.007,8,6),black);
        stud.position.copy(new THREE.CatmullRomCurve3(seam).getPoint(i/5));
        shoe.add(stud);
      }
    }
    if (style==='elastic') {
      const gore=new THREE.Mesh(new THREE.PlaneGeometry(.043,.074),elastic);
      gore.position.set(.092,.155,.047*facing);
      if (facing<0) gore.rotation.y = Math.PI;
      shoe.add(gore);
    }
    if (low) {
      const buckle=new THREE.Mesh(new THREE.TorusGeometry(.012,.003,5,12),button);
      buckle.position.set(-.066,.054,0);
      buckle.rotation.x=-Math.PI/2;
      shoe.add(buckle);
    }
    if (style==='work'||style==='oxford') {
      const line = [vamp[3],throat,...shaft];
      const count = shaft.length ? 8 : 4;
      const edge = side => new THREE.CatmullRomCurve3(line.map(row=>point(row,Math.PI+side*.42)));
      const edges = [edge(-1),edge(1)], centre=edge(0);
      for(let i=0;i<count;i++) {
        const t=.26+i*.68/count;
        const mid=centre.getPoint(t+.03);
        mid.x-=.003;
        mid.y+=.003;
        cord([edges[i%2].getPoint(t),mid,edges[1-i%2].getPoint(t+.06)],.0024,shaft.length?black:welt);
      }
    }
    return shoe;
  }
  return sample;
}

// No. 2 Market Square, immediately beside Ridley's chemist. The photograph
// cuts off on the left, so preserve the original left bay and entrance.
function buildTappingShop({ w, d, h }, mats) {
  const g = new THREE.Group();
  const front = new THREE.Group();
  front.position.z = d/2;
  g.add(front);
  function place(obj,x,y,z) {
    obj.position.set(x,y,z);
    front.add(obj);
    return obj;
  }
  function box(mat,x,y,z,width,height,depth) {
    return place(new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),mat),x,y,z);
  }
  function panel(mat,x,y,z,width,height) {
    return place(new THREE.Mesh(new THREE.PlaneGeometry(width,height),mat),x,y,z);
  }

  const lime = new THREE.MeshStandardMaterial({color:'#e7e1d2',roughness:.94});
  const body = createBrickBox(w,h,d,mats,'brickWarm');
  body.material[4] = lime;
  body.position.y = h/2;
  body.userData.isSquareCollider = true;
  g.add(body);
  const roof = createGableRoof({width:d,length:w,pitchHeight:2.6,mats,roofSet:'clayTile',gableBrickType:'brickWarm'});
  roof.rotation.y = Math.PI/2;
  roof.position.y = h;
  g.add(roof);
  const stack = createChimneyStack({w:.85,d:.65,h:1.85,pots:2,mats});
  stack.position.set(w*.25,h+2.6*.68,0);
  g.add(stack);
  const left = -w/4;
  for (const x of [left, .63, 2.96]) {
    place(createWindow({w:1.15,h:1.42,style:'sash',mats}),x,h-1.45,.02);
  }
  place(createDoor({w:1.05,h:2.15,mats,doorMat:mats.woodGreen,hasStep:false}),left,.26,.03);
  place(createStoneStep(1.29,.21,.50,mats),left,.156,.25);

  const dark = mats.woodDark, white = mats.whitePaint;
  const recess = new THREE.MeshStandardMaterial({color:'#171412',roughness:.9});
  const glass = mats.windowGlassPlain.clone();
  glass.opacity = .41;
  glass.emissiveIntensity = .03;
  addIronGutter(front,mats,[-w/2,h-.02,.33],[w/2,h-.02,.33]);
  place(createDownpipe(h-.02,mats,.24),w/2-.12,0,.09);

  // A continuous moulded fascia above a multipane display and a
  // shadowed doorway. The lettering is inferred from the directory.
  const start = -1.03, end = w/2-.14, mid = (start+end)/2, span = end-start;
  box(dark,mid,2.94,.214,span,.35,.428);
  box(dark,mid,3.15,.26,span+.14,.085,.53);
  box(mats.ironDark,mid,3.206,.29,span+.18,.032,.59);
  box(dark,mid,2.74,.25,span+.08,.064,.51);
  const fascia = new THREE.MeshStandardMaterial({map:mats.createSignTexture(['R. TAPPING     BOOT & SHOE MAKER'],{
    w:1536,h:104,bg:'#42372b',border:null,textColor:'#d4c39e',fontMain:'bold 65px Georgia, serif'
  })});
  panel(fascia,mid,2.94,.431,span-.12,.32);
  const lining = new THREE.MeshStandardMaterial({color:'#d1c1a2',emissive:'#78684a',emissiveIntensity:.39});
  const doorX = end-.63;
  box(recess,doorX,1.49,.056,1.26,2.49,.09);
  const door = createDoor({w:.97,h:2.02,doorMat:dark,mats,hasStep:false});
  door.traverse(o=>{ if (o.material===white) o.material=dark; });
  place(door,doorX,.255,.094);
  place(createStoneStep(1.26,.193,.56,mats),doorX,.159,.28);
  panel(glass,doorX,2.525,.19,1.02,.28);
  box(dark,end-.065,1.48,.20,.13,2.54,.4);
  const sample = tappingFootwear();
  for (const [a,b] of [[start,.99],[.99,end-1.26]]) {
    const x=(a+b)/2, width=b-a;
    box(lining,x,1.63,.06,width,2.22,.10);
    box(dark,x,.37,.23,width,.56,.46).userData.isSquareCollider=true;
    box(dark,x,.66,.25,width,.075,.52);
    panel(glass,x,1.68,.397,width,2.03);
    for (const edge of [a,b]) box(dark,edge,1.47,.23,.115,2.52,.46);
    for (let i=1;i<3;i++) box(dark,a+i*width/3,1.68,.414,.045,2.05,.046);
    for (const y of [1.43,2.13,2.66]) box(dark,x,y,.418,width,.064,.055);
    // Lift the low shoes above the leaning boards. Centre each sample
    // in a pane so that a glazing bar never cuts across the shoe.
    const stock = a===start
      ? [['oxford','slipper','elastic'],['riding','work','button']]
      : [['slipper','oxford','work'],['elastic','button','riding']];
    for (const [row,styles] of stock.entries()) {
      const y = row===0 ? 1.205 : 1.54;
      box(mats.woodOak,x,y,.24,width-.1,.035,.24);
      styles.forEach((style,i)=>{
        const facing = a===start ? 1 : -1;
        const shoe = place(sample(style,facing),a+(i+.5)*width/3,y+.0175,.25);
        const angle = style==='work' || style==='oxford' ? .54 : .21;
        shoe.rotation.y = facing===1 ? angle : Math.PI-angle;
        if (row===0 && (style==='work' || style==='elastic')) shoe.scale.setScalar(.76);
      });
    }
  }
  // The crop shows pale boards, but their artwork is conjectural.
  const cards = ['#503527','#373f44','#68372d'].map((ink,i)=>{
    const card = document.createElement('canvas');
    card.width = 256;
    card.height = 336;
    const ctx = card.getContext('2d');
    ctx.fillStyle = '#d8ceb0';
    ctx.fillRect(0,0,256,336);
    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.strokeRect(11,11,234,314);
    ctx.textAlign = 'center';
    ctx.font = 'bold 32px Georgia, serif';
    ctx.fillText('R. TAPPING',128,61);
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText(['BOOTS','SHOES','REPAIRS'][i],128,295);
    ctx.fillRect(39,78,178,2);
    ctx.fillRect(39,252,178,2);
    ctx.save();
    if (i===2) { ctx.translate(256,0); ctx.scale(-1,1); }
    const ankle = i===1 ? 167 : 106;
    ctx.beginPath();
    ctx.moveTo(143,ankle);
    ctx.lineTo(203,ankle+3);
    ctx.lineTo(206,228);
    ctx.lineTo(161,228);
    ctx.lineTo(158,214);
    ctx.bezierCurveTo(123,216,98,240,48,222);
    ctx.quadraticCurveTo(35,196,72,194);
    ctx.quadraticCurveTo(132,187,143,ankle);
    ctx.fill();
    ctx.restore();
    const map = new THREE.CanvasTexture(card);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({map,roughness:.98});
  });
  for (let i=0;i<5;i++) {
    const height = .95+.06*Math.sin(i*2);
    const board = place(new THREE.Group(),-.72+i*.805,.17+height*.478,.65);
    board.rotation.x = -.29;
    board.rotation.z = .027*Math.cos(i*3);
    board.add(new THREE.Mesh(new THREE.BoxGeometry(.77,height,.052),dark));
    const inset = new THREE.Mesh(new THREE.PlaneGeometry(.694,height-.08),cards[i%3]);
    inset.position.z=.028;
    board.add(inset);
  }
  setShadow(g,true,true);
  return g;
}

// South Market Square (immediately left/east of Town Farm): Historic 1905 Ivy-Clad Georgian House & Chemist & Stationer ("Whiteleaf")
// Exact match to archival Market Square photograph:
//   - Weathered brick/masonry body (exact OSM trapezoid polyLocal, h = 5.45m eaves) under steep clay-tile roof
//   - Tall chunky brick party-wall chimney on the far left (-X) + slender corbelled brick chimney on the right (+X)
//   - Left section: Double-windowed chemist and stationer with twin projecting
//     multi-pane bay display windows on panelled stallrisers, deeply recessed central doorway, heavy dark timber cornice/fascia,
//     & wide 3-light white casement window on the 1st floor above bare masonry
//   - Right two-thirds: Symmetrical 2-bay Georgian townhouse blanketed in lush dark-green climbing ivy (parted cleanly around
//     2 ground-floor 6-over-6 white sashes, 2 upper 3-light white casements, and the bright white classical triangular-pedimented
//     doorcase with fluted pilasters & twin stone front steps!)
function buildWhiteleafHouseAndShop(w, d, polyLocal, mats) {
  const g = new THREE.Group();
  const h = 5.45;
  const pitchH = 2.85;
  const frontZ = d / 2; // +3.725m (exact front edge of polyLocal!)

  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: '#f2f0ea', roughness: 0.68 });
  const paleDoorMat = new THREE.MeshStandardMaterial({ color: '#cfc8ba', roughness: 0.78 });
  const shopDarkMat = new THREE.MeshStandardMaterial({ color: '#2b2824', roughness: 0.76 });
  const shopPlinthMat = new THREE.MeshStandardMaterial({ color: '#5c554c', roughness: 0.88 });
  const shadowRecessMat = new THREE.MeshStandardMaterial({ color: '#141210', roughness: 0.95 });

  // 1. Main weathered brick/masonry trapezoidal body & steep clay-tile roof matching exact OSM footprint
  if (polyLocal && polyLocal.length === 4) {
    const body = createPolygonPrism(polyLocal, h, mats, 'brickWarm', 0.0);
    body.traverse((ch) => {
      if (ch.isMesh) ch.userData.isSquareCollider = true;
    });
    g.add(body);
    const [pBL, pBR, pFR, pFL] = polyLocal;
    const roof = createQuadGableRoof({
      pA0: pBL, pA1: pFL,
      pB0: pBR, pB1: pFR,
      yBase: h, pitchH,
      roofSet: 'clayTile', gableBrickType: 'brickWarm', mats
    });
    g.add(roof);
  } else {
    const body = createBrickBox(w, h, d, mats, 'brickWarm');
    body.position.y = h / 2;
    body.userData.isSquareCollider = true;
    g.add(body);
    const roof = createGableRoof({
      width: d, length: w, pitchHeight: pitchH,
      overhangX: 0.22, overhangZ: 0.12,
      mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
    });
    roof.rotation.y = Math.PI / 2;
    roof.position.y = h;
    g.add(roof);
  }

  addIronGutter(g,mats,[-w/2,h-.12,frontZ+.24],[w/2,h-.12,frontZ+.24]);

  // Two historic weathered brick chimney stacks matching the archival skyline!
  // (a) Stack at the right edge of the chemist, where the shop meets the house.
  {
    const chL = new THREE.Group();
    const chMat = mats.makeScaledBrick(mats.sets.brickWarm, 1.1, 2.2, 0.92);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.75, 0.92), chMat);
    shaft.position.y = 1.375;
    chL.add(shaft);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.16, 1.04), chMat);
    cap.position.y = 2.78;
    chL.add(cap);
    openBrickFlue([shaft, cap], .74, .48, mats);
    chL.position.set(-1.80, h + pitchH - 0.72, 0.15);
    g.add(chL);
    const tinyPot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.55, 10), mats.terracotta);
    tinyPot.position.set(chL.position.x + 1.20, h + pitchH + 0.18, 0.05);
    g.add(tinyPot);
  }
  // (b) Slender corbelled brick ridge chimney stack over the right-hand house section
  {
    const chR = new THREE.Group();
    const chMat = mats.makeScaledBrick(mats.sets.brickWarm, 0.85, 1.8, 0.92);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.15, 0.74), chMat);
    shaft.position.y = 1.075;
    chR.add(shaft);
    const corb1 = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.13, 0.86), chMat);
    corb1.position.y = 2.18;
    chR.add(corb1);
    const corb2 = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.14, 0.94), chMat);
    corb2.position.y = 2.31;
    chR.add(corb2);
    openBrickFlue([shaft, corb1, corb2], .46, .36, mats);
    chR.position.set(3.55, h + pitchH - 0.72, -0.15);
    g.add(chR);
  }

  // 2. LEFT SECTION: DOUBLE-WINDOWED CHEMIST & STATIONER (x in [-6.35, -1.80], center -4.08)
  {
    const sx = -4.08;
    const shopW = 4.58;
    const bayOut = 0.34;

    // Dark shadowed central recessed shop entrance & panelled shop door (between the twin projecting display windows!)
    const entryBack = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.38, 0.08), shadowRecessMat);
    entryBack.position.set(sx, 1.22, frontZ + 0.02);
    g.add(entryBack);
    const shopDoor = createDoor({ w: 0.84, h: 2.00, mats, doorMat: mats.woodDark, hasStep: false, hasFanlight: false });
    shopDoor.position.set(sx, 0.30, frontZ + 0.05);
    g.add(shopDoor);
    const shopStep = createStoneStep(1.04,.23,.48,mats);
    shopStep.position.set(sx, 0.185, frontZ + 0.24);
    g.add(shopStep);

    // Interpreted Edwardian shop lettering and stock within the existing bays.
    function lettering(parent, lines, width, height, x, y, z, bg, size) {
      const resolution = width < 1 ? 512 : 1536;
      const map = mats.createSignTexture(lines, {
        w: resolution, h: Math.round(resolution * height / width), bg, border: width < 1 ? null : '#b89754',
        textColor: '#ffe4a5', fontMain: 'bold ' + size + 'px Georgia, serif',
        fontSub: 'bold 87px Georgia, serif'
      });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
        new THREE.MeshStandardMaterial({ map, roughness: .64 }));
      panel.position.set(x, y, z);
      parent.add(panel);
    }
    const glass = new THREE.MeshStandardMaterial({
      color: '#c1dcea', transparent: true, opacity: .10, depthWrite: false, roughness: .15
    });
    const paper = new THREE.MeshStandardMaterial({ color: '#f0dfb9' });
    const bindings = ['#693830', '#355357', '#866138', '#343b4d'].map(color =>
      new THREE.MeshStandardMaterial({ color }));
    const bottles = ['#155350', '#71360f', '#183e78', '#582024', '#313e1d'].map(color =>
      new THREE.MeshStandardMaterial({ color, roughness: .17 }));
    for (const bx of [-5.40, -2.76]) {
      const bw = 1.72, stallH = 0.78, winH = 1.60;
      // Solid weathered stone/timber panelled stallriser plinth + sill ledge
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.08, stallH, bayOut + 0.04), shopPlinthMat);
      plinth.position.set(bx, stallH / 2, frontZ + bayOut / 2);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      g.add(plinth);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.18, 0.09, bayOut + 0.12), shopDarkMat);
      sill.position.set(bx, stallH + 0.04, frontZ + bayOut / 2 + 0.03);
      g.add(sill);

      const chemist = bx < sx;
      const bay = new THREE.Group();
      bay.name = chemist ? 'Chemist' : 'Stationer and Gilbey agent';
      bay.position.set(bx, 0, frontZ);
      g.add(bay);
      function block(mat, x, y, z, width, height, depth) {
        const item = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
        item.position.set(x, y, z);
        bay.add(item);
        return item;
      }
      block(shadowRecessMat, 0, 1.66, .025, bw, winH, .04);
      for (const side of [-1, 1]) {
        block(shopDarkMat, side * .835, 1.66, .315, .05, winH, .05);
        block(glass, side * .835, 1.66, .165, .012, 1.5, .25);
      }
      block(glass, 0, 1.66, .334, bw - .10, 1.5, .008);
      for (const y of [.89, 1.24, 1.68, 2.10, 2.43]) {
        block(mats.woodDark, 0, y, .184, bw, .035, .285);
      }

      // Turned glass shoulders, pale labels and corks, set back from the glass.
      function bottle(x, y, r, h, mat, wine = false) {
        const neck = wine ? .64 : .79;
        const profile = [[0,0],[.93,0],[1,.05],[1,neck-.08],[.94,neck],
          [.37,neck+.08],[.37,.93],[.45,.94],[.45,.98],[0,.98]];
        const body = new THREE.LatheGeometry(profile.map(([u,v]) =>
          new THREE.Vector2(u*r, v*h)), 14);
        const shape = new THREE.Mesh(body, mat);
        shape.position.set(x, y, .19);
        bay.add(shape);
        const label = new THREE.Mesh(new THREE.CylinderGeometry(r+.001,r+.001,h*.30,14,1,true,-1.12,2.24),paper);
        label.position.set(x,y+h*.36,.19);
        bay.add(label);
        block(wine ? bindings[0] : mats.woodOak, x, y+h, .19, r*.68, .018, r*.68);
      }
      const headings = chemist ? ['CHEMIST', 'DRUGS', 'PERFUMERY'] : ['BOOKS', 'PAPERS', 'INKS'];
      for (let j = 0; j < 3; j++) {
        const x = (j - 1) * .55;
        lettering(bay, [headings[j]], .495, .214, x, 2.26, .302, '#173933', 65);
        if (chemist) {
          bottle(x, 1.698, .106, .346, bottles[[2,3,0][j]]);
          for (const side of [-1,1]) bottle(x+side*.175,1.698,.045,.21,bottles[1]);
          for (let i = 0; i < 4; i++) {
            bottle(x+(i-1.5)*.12,1.258,.05,.27+.042*((i+j)%3),bottles[(i+j)%3]);
            bottle(x+(i-1.5)*.12,.908,.048,.205+.035*(i%2),bottles[(i+j+1)%3]);
          }
        } else {
          for (let i = 0; i < 7; i++) {
            const spine = x + (i-3)*.066, height = .21 + .036*((i+2*j)%4);
            block(bindings[(i+j)%4],spine,1.698+height/2,.19,.063,height,.174);
            for (const offset of [.04,height-.03]) block(paper,spine,1.698+offset,.278,.056,.006,.003);
          }
          for (let i = 0; i <= j+2; i++) {
            block(paper,x,1.282+i*.048,.19,.36,.044,.19);
            block(bindings[j],x,1.305+i*.048,.19,.37,.006,.20);
          }
          bottle(x,1.402+j*.048,.05,.097,bottles[2]);
          for (let i = -1; i <= 1; i++) bottle(x+i*.145,.908,.046,.288,bottles[4],true);
        }
      }
      if (!chemist) {
        lettering(bay, ['AGENT FOR W. & A. GILBEY LTD.', 'WINE & SPIRIT MERCHANTS'],
          1.62, .414, 0, .505, bayOut+.025, '#562322', 84);
      }
      // 3x4 multi-pane Victorian shop window muntin grid across each display window!
      for (const mx of [-0.28, 0.28]) {
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, winH - 0.08, 0.035), shopDarkMat);
        vBar.position.set(bx + mx, stallH + 0.08 + winH / 2, frontZ + bayOut + 0.018);
        g.add(vBar);
      }
      for (const my of [-0.42, 0.02, 0.44]) {
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.08, 0.036, 0.035), shopDarkMat);
        hBar.position.set(bx, stallH + 0.08 + winH / 2 + my, frontZ + bayOut + 0.018);
        g.add(hBar);
      }
    }

    // Heavy projecting moulded dark timber shopfront cornice + deep flat weathered fascia board above!
    const lowerCornice = new THREE.Mesh(new THREE.BoxGeometry(shopW + 0.22, 0.16, bayOut + 0.18), shopDarkMat);
    lowerCornice.position.set(sx, 2.52, frontZ + (bayOut + 0.10) / 2);
    lowerCornice.castShadow = true;
    g.add(lowerCornice);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(shopW + 0.04, 0.50, 0.16), shopDarkMat);
    fascia.position.set(sx, 2.84, frontZ + 0.09);
    fascia.castShadow = true;
    g.add(fascia);
    const fasciaCap = new THREE.Mesh(new THREE.BoxGeometry(shopW + 0.16, 0.08, 0.22), shopPlinthMat);
    fasciaCap.position.set(sx, 3.12, frontZ + 0.11);
    g.add(fasciaCap);

    // Wide 3-light horizontal white casement window on the 1st floor above the bare shop masonry!
    const shopUpWin = createWindow({ w: 2.24, h: 1.24, style: 'sash', lights: 3, mats, hasArchLintel: false });
    shopUpWin.position.set(-4.35, 4.18, frontZ + 0.03);
    g.add(shopUpWin);
  }

  // 3. RIGHT TWO-THIRDS: IVY-CLAD GEORGIAN TOWNHOUSE (classical white pedimented doorcase + 2-over-2 white windows!)
  // Classical bright-white triangular pedimented front doorcase (x = +2.55) standing crisply proud of the dark ivy!
  {
    const dx = 2.55;
    // Recessed dark vestibule shadow + pale panelled Georgian door
    const recess = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.20, 0.08), shadowRecessMat);
    recess.position.set(dx, 1.26, frontZ + 0.03);
    g.add(recess);
    const hDoor = createDoor({ w: 0.90, h: 2.06, mats, doorMat: paleDoorMat, hasStep: false, hasFanlight: false });
    hDoor.position.set(dx, 0.22, frontZ + 0.06);
    g.add(hDoor);

    // Fluted white classical side pilasters & plinth blocks
    for (const side of [-1, 1]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.38, 0.16), whiteTrimMat);
      pilaster.position.set(dx + side * 0.62, 1.32, frontZ + 0.10);
      pilaster.castShadow = true;
      g.add(pilaster);
      const capBlock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.22), whiteTrimMat);
      capBlock.position.set(dx + side * 0.62, 2.52, frontZ + 0.12);
      g.add(capBlock);
    }
    // Moulded classical entablature frieze & projecting horizontal cornice
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 0.18), whiteTrimMat);
    frieze.position.set(dx, 2.66, frontZ + 0.11);
    g.add(frieze);
    const entCornice = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.10, 0.28), whiteTrimMat);
    entCornice.position.set(dx, 2.80, frontZ + 0.15);
    entCornice.castShadow = true;
    g.add(entCornice);

    // Crisp bright-white triangular classical pediment tympanum & raking cornice!
    const pedW = 1.72, pedH = 0.68;
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-pedW / 2, 0);
    pedShape.lineTo(pedW / 2, 0);
    pedShape.lineTo(0, pedH);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.18, bevelEnabled: false });
    const pedMesh = new THREE.Mesh(pedGeo, whiteTrimMat);
    pedMesh.position.set(dx, 2.83, frontZ + 0.04);
    pedMesh.castShadow = true;
    g.add(pedMesh);
    const rakeLen = Math.hypot(pedW / 2 + 0.08, pedH + 0.05);
    const rakeAng = Math.atan2(pedH, pedW / 2);
    for (const side of [-1, 1]) {
      const rake = new THREE.Mesh(new THREE.BoxGeometry(rakeLen, 0.11, 0.28), whiteTrimMat);
      rake.position.set(dx + side * (pedW / 4), 2.83 + pedH / 2 + 0.04, frontZ + 0.15);
      rake.rotation.z = -side * rakeAng;
      rake.castShadow = true;
      g.add(rake);
    }

    // Two weathered stone front steps
    const step1 = createStoneStep(1.74, 0.11, 0.56, mats);
    step1.position.set(dx, 0.055, frontZ + 0.26);
    step1.receiveShadow = true;
    g.add(step1);
    const step2 = createStoneStep(1.54, 0.11, 0.34, mats);
    step2.position.set(dx, 0.165, frontZ + 0.16);
    step2.receiveShadow = true;
    g.add(step2);
  }

  // Ground-floor flanking flush wooden 6-over-6 Georgian sash windows with proud stone sills
  for (const [wx, ww, wh] of [
    [0.35, 1.38, 1.52],
    [4.72, 1.26, 1.46]
  ]) {
    const gw = createWindow({ w: ww, h: wh, style: 'sash', lights: 2, mats, hasArchLintel: false });
    gw.position.set(wx, 1.56, frontZ + 0.015);
    g.add(gw);
  }

  // 1st-floor paired wide 3-light flush wooden casements directly above the ground sashes (solid ivy over the pediment!)
  for (const [wx, ww, wh] of [
    [0.35, 1.58, 1.28],
    [4.72, 1.46, 1.24]
  ]) {
    const uw = createWindow({ w: ww, h: wh, style: 'sash', lights: 3, mats, hasArchLintel: false });
    uw.position.set(wx, 4.02, frontZ + 0.015);
    g.add(uw);
  }

  // 4. LUSH CLIMBING DARK-GREEN IVY BLANKETING THE ENTIRE RIGHT TWO-THIRDS OF THE HOUSE!
  //    Sweeps diagonally down from the eaves beside the shop upper window (-2.75) & frames all 4 windows & white pediment cleanly!
  g.add(createIvyCluster([
    // Diagonal ivy edge creeping from eaves beside ShopUpWin down to the shopfront cornice!
    [-2.75, 5.10, frontZ + 0.12, 0.95],
    [-2.45, 4.30, frontZ + 0.12, 0.95],
    [-2.00, 3.65, frontZ + 0.12, 0.92],
    // Broad ivy band along the eaves across the whole Georgian house (x = -1.6 .. +6.3)
    [-1.45, 5.12, frontZ + 0.14, 1.15],
    [-0.25, 5.15, frontZ + 0.14, 1.10],
    [ 1.05, 5.15, frontZ + 0.14, 1.15],
    [ 2.55, 5.15, frontZ + 0.14, 1.20],
    [ 3.95, 5.12, frontZ + 0.14, 1.10],
    [ 5.45, 5.10, frontZ + 0.14, 1.15],
    [ 6.28, 5.05, frontZ + 0.12, 0.95],
    // Left ivy pier between Shopfront (-1.80) and HouseWinL / HouseUpL (-0.44)
    [-1.25, 4.05, frontZ + 0.14, 1.10],
    [-1.15, 2.95, frontZ + 0.15, 1.20],
    [-1.18, 1.85, frontZ + 0.14, 1.12],
    [-1.15, 0.78, frontZ + 0.13, 1.05],
    // Central ivy column directly over the white triangular doorway pediment (x = 1.6 .. 3.5, y = 3.5 .. 4.9)
    [ 1.68, 4.25, frontZ + 0.14, 1.05],
    [ 2.55, 4.28, frontZ + 0.15, 1.18],
    [ 3.42, 4.25, frontZ + 0.14, 1.05],
    // Horizontal ivy spandrel bands between ground & 1st-floor windows
    [ 0.35, 2.88, frontZ + 0.14, 1.05],
    [ 4.72, 2.88, frontZ + 0.14, 1.02],
    // Vertical ivy piers flanking the classical white doorcase pilasters
    [ 1.45, 2.10, frontZ + 0.13, 0.86],
    [ 1.45, 0.95, frontZ + 0.13, 0.88],
    [ 3.68, 2.10, frontZ + 0.13, 0.84],
    [ 3.68, 0.95, frontZ + 0.13, 0.86],
    // Lower ground apron ivy beneath both house windows
    [ 0.35, 0.48, frontZ + 0.12, 0.92],
    [ 4.72, 0.48, frontZ + 0.12, 0.90],
    // Rightmost ivy edge pier along seam with Town Farm (x = +5.6 .. +6.4)
    [ 5.95, 4.05, frontZ + 0.14, 1.05],
    [ 5.95, 2.95, frontZ + 0.14, 1.08],
    [ 5.95, 1.80, frontZ + 0.14, 1.08],
    [ 5.95, 0.72, frontZ + 0.13, 1.02]
  ], mats, 0.36, 19057));

  setShadow(g, true, true);
  return g;
}

// Church Street South / SW Market Square Corner: "TOWN FARM" (2.5-Storey Weathered Brick Farmhouse)
// Exact match to historic architecture:
//   - Warm weathered red-and-flare-header brick facade (eaves h = 5.15m) under steep clay-tile roof
//   - Tall slender party-wall brick chimney stack on the far left (-X) + far-left rainwater downpipe
//   - Two pitched-gable brick-fronted clay-tile roof dormers (left & far-right, wide unbroken central roof!)
//   - Three wide 3-light horizontal white cottage casements on 1st floor (tucked right under eaves, solid brick over door!)
//   - Ground floor: 3 wide 3-light cottage casements with distinctive flared white splayed flat-arch lintels & dark sills,
//     weathered cast-iron "CHURCH STREET" nameplate directly underneath the left ground-floor window,
//     tall dark charcoal 6-panel door in white surround with flat stone porch hood, 2 stone steps, lantern & "TOWN FARM" plaque!
function buildTownFarm({ w, d, doorX, stepWidth }, mats) {
  const g = new THREE.Group();
  const h = 5.15;
  const pitchH = 2.85;
  const frontZ = d / 2;

  const brickMat = mats.makeScaledBrick(mats.sets.brickWarm, 5.2, 2.5, 0.92);
  const dormerBrickMat = mats.makeScaledBrick(mats.sets.brickWarm, 1.0, 0.9, 0.92);
  const whiteLintelMat = new THREE.MeshStandardMaterial({ color: '#f2f0ea', roughness: 0.70 });
  const darkSillMat = mats.wornStone.clone();
  darkSillMat.color.set('#3d3b38');
  const charcoalDoorMat = new THREE.MeshStandardMaterial({ color: '#24272a', roughness: 0.62 });

  // 1. Main weathered Buckinghamshire brick farmhouse body + steep clay-tile roof
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData.isSquareCollider = true;
  g.add(body);

  const roof = createGableRoof({
    width: d, length: w, pitchHeight: pitchH,
    overhangX: 0.22, overhangZ: 0.14,
    mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);

  // Dark eaves gutter & far-left rainwater downpipe along seam with Whiteleaf Cross
  addIronGutter(g,mats,[-w/2-.12,h-.02,frontZ+.27],[w/2+.12,h-.02,frontZ+.27]);
  const leftPipe = createDownpipe(h-.02, mats, .20);
  leftPipe.position.set(-w / 2 + 0.14, 0, frontZ + 0.07);
  g.add(leftPipe);

  // Tall slender weathered brick party-wall chimney stack rising on the far left (-X)
  {
    const chG = new THREE.Group();
    const chMat = mats.makeScaledBrick(mats.sets.brickWarm, 0.75, 2.0, 0.92);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.35, 0.98), chMat);
    shaft.position.y = 1.175;
    chG.add(shaft);
    const corb1 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.14, 1.08), chMat);
    corb1.position.y = 2.40;
    chG.add(corb1);
    const corb2 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 1.14), chMat);
    corb2.position.y = 2.52;
    chG.add(corb2);
    openBrickFlue([shaft, corb1, corb2], .34, .58, mats);
    chG.position.set(-w / 2 + 0.56, h + pitchH - 0.72, -0.25);
    g.add(chG);
  }

  // 2. TWO PITCHED-GABLE BRICK-FRONTED CLAY-TILE ROOF DORMERS (left & far-right, unbroken central roof!)
  {
    const dmSillY = h + 0.42;
    const dmFrontZ = frontZ - 0.36;
    const dmDepth = 1.85;
    for (const ds of [
      { x: -3.55, w: 1.24, h: 0.86 },
      { x:  3.95, w: 1.18, h: 0.82 }
    ]) {
      const dmG = new THREE.Group();
      dmG.position.set(ds.x, 0, 0);
      const dmBox = new THREE.Mesh(new THREE.BoxGeometry(ds.w, ds.h + 0.36, dmDepth), dormerBrickMat);
      dmBox.position.set(0, dmSillY + ds.h / 2 - 0.16, dmFrontZ - dmDepth / 2);
      dmBox.castShadow = true;
      dmG.add(dmBox);
      const dmRoof = createGableRoof({
        width: ds.w, length: dmDepth + 0.34, pitchHeight: 0.68,
        overhangX: 0.14, overhangZ: 0.16,
        mats, roofSet: 'clayTile', gableBrickType: 'brickWarm'
      });
      dmRoof.position.set(0, dmSillY + ds.h, dmFrontZ - dmDepth / 2);
      dmG.add(dmRoof);
      const dmWin = createWindow({ w: ds.w - 0.14, h: ds.h - 0.10, style: 'sash', lights: 2, mats, hasArchLintel: false });
      dmWin.position.set(0, dmSillY + ds.h / 2, dmFrontZ + 0.03);
      dmG.add(dmWin);
      g.add(dmG);
    }
  }

  // 3. THREE WIDE 3-LIGHT HORIZONTAL WHITE COTTAGE CASEMENTS ON 1ST FLOOR (tucked right under eaves!)
  for (const [wx, wy, ww, wh] of [
    [-3.65, 4.24, 2.28, 1.16],
    [ 1.45, 4.18, 1.92, 1.06],
    [ 4.85, 4.14, 1.66, 1.04]
  ]) {
    const uw = createWindow({ w: ww, h: wh, style: 'sash', lights: 3, mats, hasArchLintel: false, hasSill: false });
    uw.position.set(wx, wy, frontZ + 0.01);
    g.add(uw);
    // Crisp white moulded cornice header & deep dark stone cill (exact photo!)
    const hdr = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.18, 0.13, 0.05), whiteLintelMat);
    hdr.position.set(wx, wy + wh / 2 + 0.06, frontZ + 0.025);
    g.add(hdr);
    const sill = createStoneSill(ww + 0.26, 0.115, 0.27, mats, { mat: darkSillMat });
    sill.position.set(wx, wy - wh / 2 - 0.055, frontZ - 0.020);
    g.add(sill);
  }

  // Helper: wide 3-light ground-floor cottage casement with distinctive FLARED WHITE TRAPEZOIDAL SPLAYED LINTEL & deep stone cill!
  const addGroundCasement = (wx, wy, ww, wh) => {
    const gw = createWindow({ w: ww, h: wh, style: 'sash', lights: 3, mats, hasArchLintel: false, hasSill: false });
    gw.position.set(wx, wy, frontZ + 0.01);
    g.add(gw);

    // Flared trapezoidal white-painted flat-arch lintel (wider at top than bottom, exact Town Farm signature!)
    const botHalf = ww / 2 + 0.03;
    const topHalf = ww / 2 + 0.22;
    const lh = 0.28;
    const lShape = new THREE.Shape();
    lShape.moveTo(-botHalf, 0);
    lShape.lineTo(botHalf, 0);
    lShape.lineTo(topHalf, lh);
    lShape.lineTo(-topHalf, lh);
    lShape.closePath();
    const lGeo = new THREE.ExtrudeGeometry(lShape, { depth: 0.03, bevelEnabled: false });
    const lMesh = new THREE.Mesh(lGeo, whiteLintelMat);
    lMesh.position.set(wx, wy + wh / 2 + 0.01, frontZ - 0.005);
    lMesh.castShadow = true;
    g.add(lMesh);

    const sill = createStoneSill(ww + 0.26, 0.115, 0.27, mats, { mat: darkSillMat });
    sill.position.set(wx, wy - wh / 2 - 0.055, frontZ - 0.020);
    g.add(sill);
  };

  // 4. GROUND FLOOR: 3 wide 3-light casements + "CHURCH STREET" cast-iron sign + front doorway!
  addGroundCasement(-4.22, 1.56, 2.38, 1.28); // Left ground window
  addGroundCasement( 1.55, 1.54, 1.98, 1.18); // Center-right ground window
  addGroundCasement( 4.85, 1.48, 1.68, 1.08); // Far-right ground window

  // Classic dark cast-iron "CHURCH STREET" street nameplate mounted directly underneath the left ground-floor window!
  const chStSign = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.24, 0.04), mats.signChurchStreetIron);
  chStSign.position.set(-4.22, 0.64, frontZ + 0.03);
  chStSign.castShadow = true;
  g.add(chStSign);

  // Front doorway (left of center, x = -1.48): tall dark charcoal 6-panelled door, white surround, flat stone hood & 2 stone steps!
  {
    const dx = doorX;
    const surround = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.36, 0.09), whiteLintelMat);
    surround.position.set(dx, 1.28, frontZ + 0.02);
    g.add(surround);
    const door = createDoor({ w: 1.04, h: 2.12, mats, doorMat: charcoalDoorMat, hasStep: false, hasFanlight: false });
    door.position.set(dx, 0.22, frontZ + 0.05);
    g.add(door);
    // Flat projecting weathered stone/lead hood canopy on white moulded cornice
    const hoodTrim = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.11, 0.26), whiteLintelMat);
    hoodTrim.position.set(dx, 2.48, frontZ + 0.12);
    g.add(hoodTrim);
    const hoodCap = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.11, 0.34), mats.stone);
    hoodCap.position.set(dx, 2.57, frontZ + 0.15);
    hoodCap.castShadow = true;
    g.add(hoodCap);
    // Two-tier weathered stone front steps
    const step1 = createStoneStep(stepWidth, 0.12, 0.56, mats);
    step1.position.set(dx, 0.06, frontZ + 0.26);
    step1.receiveShadow = true;
    g.add(step1);
    const step2 = createStoneStep(1.52, 0.12, 0.32, mats);
    step2.position.set(dx, 0.18, frontZ + 0.15);
    step2.receiveShadow = true;
    g.add(step2);

    // Small dark "TOWN FARM" house plaque & black wall carriage lantern just left of the front door!
    const tfPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.20, 0.03), mats.signTownFarm);
    tfPlaque.position.set(dx - 0.98, 1.48, frontZ + 0.03);
    g.add(tfPlaque);
    const lanternBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.14), mats.ironDark);
    lanternBack.position.set(dx - 0.96, 1.88, frontZ + 0.08);
    g.add(lanternBack);
    const lanternHead = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.055, 0.20, 6), mats.windowGlassSash);
    lanternHead.position.set(dx - 0.96, 1.86, frontZ + 0.16);
    g.add(lanternHead);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.09, 6), mats.ironDark);
    lanternCap.position.set(dx - 0.96, 2.00, frontZ + 0.16);
    g.add(lanternCap);
  }

  setShadow(g, true, true);
  return g;
}

// Church Street South (opposite The Old Library): Twin Steep Front-Gabled Red-Brick Cottages ("CE-S")
// Exact match to historic 1905 architecture (omitting modern alarm boxes/bins):
//   - Two equal steep red-brick front gables with attic 2-light casements & central valley downpipe
//   - Paired white multi-pane 1st-floor cottage windows (2 per gable)
//   - Left ground: projecting white bay window with hipped clay-tile hood on brick plinth
//   - Right ground: continuous sloping clay-tile lean-to canopy over wide 3-light window & recessed dark-green cottage door
function buildChurchStTwinGables(w, d, mats) {
  const g = new THREE.Group();
  const h = 4.95;
  const pitchH = 2.95;
  const frontZ = d / 2;
  const bayW = w / 2; // 4.325m per gable
  const brickMat = mats.makeScaledBrick(mats.sets.brickBrewery, 3.8, 2.4, 0.92);
  const darkGreenDoorMat = new THREE.MeshStandardMaterial({ color: '#2b4734', roughness: 0.72 });
  const porchPlasterMat = new THREE.MeshStandardMaterial({ color: '#ddd5c4', roughness: 0.90 });

  // Main brick body (split around the recessed right-hand porch alcove so the door sits truly recessed!)
  const bodyUpper = new THREE.Mesh(new THREE.BoxGeometry(w, h - 2.35, d), brickMat);
  bodyUpper.position.set(0, 2.35 + (h - 2.35) / 2, 0);
  bodyUpper.castShadow = true;
  bodyUpper.receiveShadow = true;
  bodyUpper.userData.isSquareCollider = true;
  g.add(bodyUpper);

  // Ground floor left + center up to recessed porch (x in [-w/2, +2.78])
  const leftGroundW = 2.78 - (-w / 2);
  const bodyGL = new THREE.Mesh(new THREE.BoxGeometry(leftGroundW, 2.35, d), brickMat);
  bodyGL.position.set(-w / 2 + leftGroundW / 2, 2.35 / 2, 0);
  bodyGL.castShadow = true;
  bodyGL.receiveShadow = true;
  bodyGL.userData.isSquareCollider = true;
  g.add(bodyGL);

  // Ground floor far-right pier beside recessed porch (x in [+3.92, +w/2])
  const rightPierW = w / 2 - 3.92;
  const bodyGR = new THREE.Mesh(new THREE.BoxGeometry(rightPierW, 2.35, d), brickMat);
  bodyGR.position.set(3.92 + rightPierW / 2, 2.35 / 2, 0);
  bodyGR.castShadow = true;
  bodyGR.receiveShadow = true;
  bodyGR.userData.isSquareCollider = true;
  g.add(bodyGR);

  // Ground floor recessed back wall behind the porch (x in [+2.78, +3.92], recessed 0.50m!)
  const porchDepth = 0.50;
  const porchW = 3.92 - 2.78;
  const porchCx = (2.78 + 3.92) / 2; // +3.35
  const porchBack = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.04, 2.35, d - porchDepth), brickMat);
  porchBack.position.set(porchCx, 2.35 / 2, -porchDepth / 2);
  porchBack.castShadow = true;
  porchBack.receiveShadow = true;
  g.add(porchBack);

  // Pale plastered inner porch cheeks & recessed dark-green panelled cottage doorway + stone step
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.28, porchDepth), porchPlasterMat);
    cheek.position.set(porchCx + side * (porchW / 2 - 0.025), 1.14, frontZ - porchDepth / 2);
    g.add(cheek);
  }
  const recessDoor = createDoor({ w: 0.94, h: 2.08, mats, doorMat: darkGreenDoorMat, hasStep: false, hasFanlight: false });
  recessDoor.position.set(porchCx, 0.14, frontZ - porchDepth + 0.03);
  g.add(recessDoor);
  const pStep1 = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.14, 0.09, 0.36), mats.stone);
  pStep1.position.set(porchCx, 0.045, frontZ + 0.08);
  g.add(pStep1);
  const pStep2 = new THREE.Mesh(new THREE.BoxGeometry(porchW - 0.02, 0.09, porchDepth + 0.06), mats.stone);
  pStep2.position.set(porchCx, 0.125, frontZ - porchDepth / 2 + 0.02);
  g.add(pStep2);

  // Twin side-by-side steep front-facing clay-tile gable roofs & attic cottage casements
  for (const gx of [-bayW / 2, bayW / 2]) {
    const gRoof = createGableRoof({
      width: bayW, length: d, pitchHeight: pitchH,
      overhangX: 0.12, overhangZ: 0.18,
      mats, roofSet: 'clayTile', gableBrickType: 'brickBrewery'
    });
    gRoof.position.set(gx, h, 0);
    g.add(gRoof);

    // Small 2-light white attic cottage casement centered in each steep red-brick gable triangle
    const atticWin = createWindow({ w: 0.72, h: 0.62, style: 'sash', lights: 2, mats, hasArchLintel: false });
    atticWin.position.set(gx, h + 1.12, frontZ + 0.02);
    g.add(atticWin);
  }

  // Dark painted valley rainwater downpipe descending between the two front gables
  // The twin gables discharge along their valley, not across the gable faces.
  addIronGutter(g,mats,[0,h+.21,-frontZ],[0,h+.21,frontZ+.16]);
  const valleyPipe = createDownpipe(h+.21, mats, .08);
  valleyPipe.position.set(0.0, 0, frontZ + 0.08);
  g.add(valleyPipe);

  // 1st-floor paired white multi-pane cottage casements (2 in each gable = 4 total)
  for (const wx of [-3.08, -1.28, 1.28, 3.08]) {
    const uw = createWindow({ w: 1.00, h: 1.24, style: 'sash', lights: 2, mats, hasArchLintel: true });
    uw.position.set(wx, 3.78, frontZ + 0.03);
    g.add(uw);
  }

  // Ground floor LEFT gable: projecting white multi-pane bay window on brick plinth with hipped clay-tile hood
  {
    const bx = -2.22, bw = 2.24, bd = 0.44;
    const stall = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.10, 0.86, bd + 0.06), brickMat);
    stall.position.set(bx, 0.43, frontZ + bd / 2);
    stall.castShadow = true;
    stall.receiveShadow = true;
    g.add(stall);
    const bayF = createWindow({ w: bw, h: 1.24, style: 'sash', lights: 3, mats, hasArchLintel: false });
    bayF.position.set(bx, 1.50, frontZ + bd + 0.02);
    g.add(bayF);
    for (const side of [-1, 1]) {
      const bayS = createWindow({ w: bd, h: 1.24, style: 'sash', lights: 1, mats, hasArchLintel: false });
      bayS.position.set(bx + side * (bw / 2), 1.50, frontZ + bd / 2);
      bayS.rotation.y = side * Math.PI / 2;
      g.add(bayS);
    }
    const hoodMat = mats.makeTiledMat(mats.sets.clayTile, 1.4, 0.8, 0.84, 0.011);
    const bayHood = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.30, 0.011, bd + 0.24), hoodMat);
    bayHood.position.set(bx, 2.30, frontZ + bd / 2 + 0.04);
    bayHood.rotation.x = 0.42;
    bayHood.castShadow = true;
    g.add(bayHood);
    const bayFascia = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.32, 0.11, 0.07), mats.woodDark);
    bayFascia.position.set(bx, 2.18, frontZ + bd + 0.14);
    g.add(bayFascia);
  }

  // Ground floor RIGHT gable: wide 3-light cottage window + continuous sloping clay-tile lean-to canopy over window & porch!
  const rightWin3 = createWindow({ w: 1.90, h: 1.24, style: 'sash', lights: 3, mats, hasArchLintel: false });
  rightWin3.position.set(1.42, 1.46, frontZ + 0.03);
  g.add(rightWin3);

  {
    const hoodW = 4.18, hoodCx = 2.18, hoodD = 0.62;
    const hoodMat = mats.makeTiledMat(mats.sets.clayTile, 2.2, 0.9, 0.84, 0.011);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(hoodW, 0.011, hoodD + 0.16), hoodMat);
    canopy.position.set(hoodCx, 2.48, frontZ + hoodD / 2 - 0.02);
    canopy.rotation.x = 0.56;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    g.add(canopy);
    const canopyFascia = new THREE.Mesh(new THREE.BoxGeometry(hoodW + 0.06, 0.10, 0.07), mats.woodDark);
    canopyFascia.position.set(hoodCx, 2.30, frontZ + hoodD);
    g.add(canopyFascia);
  }

  setShadow(g, true, true);
  return g;
}

// Church Street South (opposite The Old Library): Long 2.5-Storey Red-Brick Range with 4 Gabled Dormers & Open Carriageway ("CE-S-West")
// Exact match to historic 1905 architecture (omitting modern solicitor signage & aerial):
//   - Weathered red-brick frontage with one-end-hipped clay-tile roof, 4 pitched-gable dormers & central brick ridge chimney
//   - Genuine 3D see-through open carriageway tunnel with whitewashed interior walls, cobbled floor & rear wrought-iron gate
//   - 4 large white Georgian 1st-floor sashes (unbroken brickwork over carriageway!)
//   - Ground left: projecting white bay window -> narrow sash -> black door w/ curved stone step -> wide 12-pane sash
//   - Ground right: wide arched 12-pane sash -> natural oak panelled door w/ white fanlight frame -> wide arched 12-pane sash
function buildChurchStCarriageRange(w, d, mats) {
  const g = new THREE.Group();
  const h = 4.92;
  const pitchH = 2.65;
  const frontZ = d / 2;
  const tunnelL = 0.05, tunnelR = 2.05, tunnelH = 2.66;
  const tunnelW = tunnelR - tunnelL; // 2.00m
  const tunnelCx = (tunnelL + tunnelR) / 2; // +1.05m

  const brickMat = mats.makeScaledBrick(mats.sets.brickBrewery, 6.2, 2.4, 0.92);
  const brickUpperMat = mats.makeScaledBrick(mats.sets.brickBrewery, 6.2, 1.15, 0.92);
  const tunnelWallMat = new THREE.MeshStandardMaterial({ color: '#e6e1d6', roughness: 0.90 });
  const blackDoorMat = new THREE.MeshStandardMaterial({ color: '#1b1b1c', roughness: 0.58 });
  const naturalOakMat = new THREE.MeshStandardMaterial({ color: '#8f775b', roughness: 0.80 });
  const whiteFrameMat = new THREE.MeshStandardMaterial({ color: '#f2f0ea', roughness: 0.68 });

  // 1. GROUND FLOOR SPLIT INTO TWO FLANKING BRICK BLOCKS CREATING A GENUINE OPEN CARRIAGEWAY TUNNEL!
  const leftW = tunnelL - (-w / 2); // 8.426m
  const leftGround = new THREE.Mesh(new THREE.BoxGeometry(leftW, tunnelH, d), brickMat);
  leftGround.position.set(-w / 2 + leftW / 2, tunnelH / 2, 0);
  leftGround.castShadow = true;
  leftGround.receiveShadow = true;
  leftGround.userData.isSquareCollider = true;
  g.add(leftGround);

  const rightW = w / 2 - tunnelR; // 6.326m
  const rightGround = new THREE.Mesh(new THREE.BoxGeometry(rightW, tunnelH, d), brickMat);
  rightGround.position.set(tunnelR + rightW / 2, tunnelH / 2, 0);
  rightGround.castShadow = true;
  rightGround.receiveShadow = true;
  rightGround.userData.isSquareCollider = true;
  g.add(rightGround);

  // Continuous solid brick 1st-floor storey bridging cleanly over the open carriageway tunnel!
  const upperH = h - tunnelH;
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), brickUpperMat);
  upperBody.position.set(0, tunnelH + upperH / 2, 0);
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  upperBody.userData.isSquareCollider = true;
  g.add(upperBody);

  // Whitewashed carriageway tunnel side linings, plastered ceiling, dark front lintel beam, paved floor & rear wrought-iron gate
  for (const side of [-1, 1]) {
    const lining = new THREE.Mesh(new THREE.BoxGeometry(0.05, tunnelH - 0.04, d - 0.14), tunnelWallMat);
    lining.position.set(tunnelCx + side * (tunnelW / 2 - 0.025), tunnelH / 2, 0);
    lining.receiveShadow = true;
    g.add(lining);
  }
  const tCeil = new THREE.Mesh(new THREE.BoxGeometry(tunnelW - 0.02, 0.06, d - 0.06), tunnelWallMat);
  tCeil.position.set(tunnelCx, tunnelH - 0.03, 0);
  g.add(tCeil);
  const tLintel = new THREE.Mesh(new THREE.BoxGeometry(tunnelW + 0.16, 0.16, 0.18), mats.woodDark);
  tLintel.position.set(tunnelCx, tunnelH - 0.06, frontZ - 0.04);
  g.add(tLintel);
  // Terrain-draped dry sheltered cobblestone floor running cleanly through the covered carriageway tunnel
  // (draped above sloped Church Street terrain so neither pale stone nor wet road bleeds through!)
  {
    const cfgC = SQUARE_BUILDINGS.southAndChurchEnd.find((b) => b.label === 'CE-S-West');
    const cosC = Math.cos(cfgC.rotY), sinC = Math.sin(cfgC.rotY);
    const toWC = (lx, lz) => [cfgC.x + lx * cosC + lz * sinC, cfgC.z - lx * sinC + lz * cosC];
    const ceswBaseY = getTerrainHeight(...toWC(0, cfgC.d / 2));

    const tGeo = new THREE.PlaneGeometry(tunnelW + 0.04, d + 0.24, 4, 12);
    tGeo.rotateX(-Math.PI / 2);
    const tPos = tGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const lx = tPos.getX(i) + tunnelCx;
      const lz = tPos.getZ(i);
      const [wx, wz] = toWC(lx, lz);
      const localTerrY = getTerrainHeight(wx, wz) - ceswBaseY;
      tPos.setY(i, Math.max(0.035, localTerrY + 0.048));
    }
    tGeo.computeVertexNormals();

    const tCobbleMat = mats.makeTiledMat(mats.sets.cobble, 0.75, 2.15, 0.88, 0.065).clone();
    tCobbleMat.color = new THREE.Color('#cfc4b0');
    tCobbleMat.defines = { ...(tCobbleMat.defines || {}), SITE_SHELTERED: 1 };
    const tFloor = new THREE.Mesh(tGeo, tCobbleMat);
    tFloor.position.set(tunnelCx, 0, 0);
    tFloor.receiveShadow = true;
    g.add(tFloor);
  }
  // Wrought-iron vertical picket courtyard gate visible through the rear of the carriageway tunnel!
  {
    const gz = -d / 2 + 0.45;
    const gateBaseY = 0.16;
    for (const ry of [gateBaseY + 0.35, gateBaseY + 1.48]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(tunnelW - 0.12, 0.05, 0.04), mats.ironDark);
      rail.position.set(tunnelCx, ry, gz);
      g.add(rail);
    }
    for (let i = 0; i < 11; i++) {
      const bx = tunnelL + 0.14 + i * ((tunnelW - 0.28) / 10);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.028, 1.62, 0.028), mats.ironDark);
      bar.position.set(bx, gateBaseY + 0.86, gz);
      g.add(bar);
    }
  }

  // Two cast-iron rainwater downpipes flanking the carriageway opening (exact match to photo!)
  for (const px of [-0.35, 2.35]) {
    const dp = createDownpipe(h, mats, .195);
    dp.position.set(px, 0, frontZ + 0.07);
    g.add(dp);
  }

  // 2. ONE-END-HIPPED WEATHERED CLAY-TILE ROOF (left -X end gabled flush into CE-S, right +X end hipped back!)
  {
    const halfL = w / 2 + 0.16;
    const halfD = d / 2 + 0.22;
    addIronGutter(g,mats,[-halfL,h,halfD+.045],[halfL,h,halfD+.045]);
    const ridgeLeftX = -halfL;
    const ridgeRightX = 6.55; // hipped cleanly just past Dormer #4!
    const roofMat = mats.makeTiledMat(mats.sets.clayTile, 7.6, 2.2, 0.84, 0.011);

    // Build custom watertight 4-face one-end-hipped roof mesh with clean tile UVs
    const verts = [];
    const uvs = [];
    const pushQuad = (a, b, c, dd, uScale = 0.45, vScale = 0.50) => {
      // Two triangles: a-b-c, a-c-dd
      const e1 = new THREE.Vector3().subVectors(b, a);
      const e2 = new THREE.Vector3().subVectors(dd, a);
      const uAxis = e1.clone().normalize();
      const vAxis = new THREE.Vector3().crossVectors(new THREE.Vector3().crossVectors(e1, e2), e1).normalize();
      const mapUV = (p) => [p.clone().sub(a).dot(uAxis) * uScale, p.clone().sub(a).dot(vAxis) * vScale];
      for (const p of [a, b, c, a, c, dd]) {
        verts.push(p.x, p.y, p.z);
        const [u, v] = mapUV(p);
        uvs.push(u, v);
      }
    };
    const pushTri = (a, b, c, uScale = 0.45, vScale = 0.50) => {
      const e1 = new THREE.Vector3().subVectors(b, a);
      const e2 = new THREE.Vector3().subVectors(c, a);
      const uAxis = e1.clone().normalize();
      const vAxis = new THREE.Vector3().crossVectors(new THREE.Vector3().crossVectors(e1, e2), e1).normalize();
      const mapUV = (p) => [p.clone().sub(a).dot(uAxis) * uScale, p.clone().sub(a).dot(vAxis) * vScale];
      for (const p of [a, b, c]) {
        verts.push(p.x, p.y, p.z);
        const [u, v] = mapUV(p);
        uvs.push(u, v);
      }
    };

    const fl = new THREE.Vector3(-halfL, h, halfD);
    const fr = new THREE.Vector3(halfL, h, halfD);
    const bl = new THREE.Vector3(-halfL, h, -halfD);
    const br = new THREE.Vector3(halfL, h, -halfD);
    const rl = new THREE.Vector3(ridgeLeftX, h + pitchH, 0);
    const rr = new THREE.Vector3(ridgeRightX, h + pitchH, 0);

    // Front (+Z) slope, Rear (-Z) slope, Right (+X) hipped end, Left (-X) gable closure
    pushQuad(fl, fr, rr, rl);
    pushQuad(br, bl, rl, rr);
    pushTri(fr, br, rr);

    const roofGeo = new THREE.BufferGeometry();
    roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roofGeo.computeVertexNormals();
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    g.add(roofMesh);

    // Underside eaves soffit board closing the overhang cleanly
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2, 0.08, halfD * 2), mats.woodDark);
    soffit.position.set(0, h - 0.02, 0);
    g.add(soffit);

    // Terracotta ridge tiles along the horizontal ridge + hipped right corner ridge tiles
    const ridgeLen = ridgeRightX - ridgeLeftX;
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, ridgeLen + 0.06, 6), mats.terracotta);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set((ridgeLeftX + ridgeRightX) / 2, h + pitchH + 0.04, 0);
    g.add(ridge);

    for (const corner of [fr, br]) {
      const hipVec = new THREE.Vector3().subVectors(corner, rr);
      const hipBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, hipVec.length(), 6), mats.terracotta);
      hipBeam.position.copy(rr).addScaledVector(hipVec, 0.5);
      hipBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hipVec.clone().normalize());
      g.add(hipBeam);
    }

    // Left (-X) brick gable infill closing the seam cleanly against CE-S
    const lGable = new THREE.Shape();
    lGable.moveTo(-d / 2, h);
    lGable.lineTo(d / 2, h);
    lGable.lineTo(0, h + pitchH - 0.04);
    lGable.closePath();
    const lGableGeo = new THREE.ExtrudeGeometry(lGable, { depth: 0.18, bevelEnabled: false });
    lGableGeo.rotateY(Math.PI / 2);
    const lGableMesh = new THREE.Mesh(lGableGeo, brickMat);
    lGableMesh.position.set(-w / 2, 0, 0);
    g.add(lGableMesh);
  }

  // Central weathered brick ridge chimney stack rising between Dormer #2 & Dormer #3 (no modern aerial!)
  const midChim = createChimneyStack({ w: 0.78, d: 0.66, h: 1.55, pots: 1, mats });
  midChim.position.set(-1.65, h + pitchH - 0.45, -0.05);
  g.add(midChim);

  // 3. FOUR MINIATURE PITCHED-GABLE CLAY-TILE ROOF DORMERS (exact positions & spacing from photo!)
  {
    const dmSpecs = [
      { x: -6.65, w: 1.02, h: 0.72 },
      { x: -3.35, w: 1.02, h: 0.72 },
      { x:  3.45, w: 1.08, h: 0.76 },
      { x:  6.65, w: 1.08, h: 0.76 }
    ];
    const dmSillY = h + 0.52;
    const dmFrontZ = frontZ - 0.46;
    const dmDepth = 1.65;
    for (const ds of dmSpecs) {
      const dmG = new THREE.Group();
      dmG.position.set(ds.x, 0, 0);
      const dmBox = new THREE.Mesh(new THREE.BoxGeometry(ds.w, ds.h + 0.35, dmDepth), brickUpperMat);
      dmBox.position.set(0, dmSillY + ds.h / 2 - 0.16, dmFrontZ - dmDepth / 2);
      dmBox.castShadow = true;
      dmG.add(dmBox);
      const dmRoof = createGableRoof({
        width: ds.w, length: dmDepth + 0.32, pitchHeight: 0.56,
        overhangX: 0.14, overhangZ: 0.16,
        mats, roofSet: 'clayTile', gableBrickType: 'brickBrewery'
      });
      dmRoof.position.set(0, dmSillY + ds.h, dmFrontZ - dmDepth / 2);
      dmG.add(dmRoof);
      const dmWin = createWindow({ w: ds.w - 0.14, h: ds.h - 0.08, style: 'sash', lights: 2, mats, hasArchLintel: false });
      dmWin.position.set(0, dmSillY + ds.h / 2, dmFrontZ + 0.03);
      dmG.add(dmWin);
      g.add(dmG);
    }
  }

  // 4. FOUR LARGE WHITE GEORGIAN 1ST-FLOOR SASH WINDOWS (solid unbroken red brick above carriageway!)
  for (const [wx, ww, wh, lights] of [
    [-6.82, 1.24, 1.48, 2],
    [-3.05, 1.24, 1.48, 2],
    [ 3.72, 1.46, 1.54, 3],
    [ 7.18, 1.48, 1.54, 3]
  ]) {
    const uw = createWindow({ w: ww, h: wh, style: 'sash', lights, mats, hasArchLintel: true });
    uw.position.set(wx, 3.82, frontZ + 0.03);
    g.add(uw);
  }

  // 5. GROUND FLOOR LEFT OF CARRIAGEWAY (x in [-8.38, +0.05])
  // (a) Projecting white multi-pane Georgian bay window on brick stallriser plinth with dark flat cornice cap
  {
    const bx = -6.85, bw = 1.88, bd = 0.42;
    const stall = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.12, 0.72, bd + 0.08), brickMat);
    stall.position.set(bx, 0.36, frontZ + bd / 2);
    stall.castShadow = true;
    stall.receiveShadow = true;
    g.add(stall);
    const bayF = createWindow({ w: bw, h: 1.44, style: 'sash', lights: 3, mats, hasArchLintel: false });
    bayF.position.set(bx, 1.46, frontZ + bd + 0.02);
    g.add(bayF);
    for (const side of [-1, 1]) {
      const bayS = createWindow({ w: bd, h: 1.44, style: 'sash', lights: 1, mats, hasArchLintel: false });
      bayS.position.set(bx + side * (bw / 2), 1.46, frontZ + bd / 2);
      bayS.rotation.y = side * Math.PI / 2;
      g.add(bayS);
    }
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.28, 0.16, bd + 0.22), mats.woodDark);
    cornice.position.set(bx, 2.28, frontZ + bd / 2 + 0.04);
    cornice.castShadow = true;
    g.add(cornice);
  }

  // (b) Second cottage front doorway (in 1905 this was a separate cottage paired beside the black-doored cottage!)
  {
    const dx = -5.02;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.28, 0.07), whiteFrameMat);
    frame.position.set(dx, 1.18, frontZ + 0.02);
    g.add(frame);
    const leftDoor = createDoor({ w: 0.82, h: 1.98, mats, doorMat: mats.woodDark, hasStep: false, hasFanlight: false });
    leftDoor.position.set(dx, 0.10, frontZ + 0.045);
    g.add(leftDoor);
    const transom = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.04), mats.windowGlassSash);
    transom.position.set(dx, 2.18, frontZ + 0.05);
    g.add(transom);
    const step = createStoneStep(1.06, 0.12, 0.34, mats);
    step.position.set(dx, 0.06, frontZ + 0.14);
    step.receiveShadow = true;
    g.add(step);
  }

  // (c) Tall black-painted panelled front door in crisp white surround + semicircular cobbled stone step!
  {
    const dx = -3.72;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.28, 0.07), whiteFrameMat);
    frame.position.set(dx, 1.18, frontZ + 0.02);
    g.add(frame);
    const bDoor = createDoor({ w: 0.90, h: 1.98, mats, doorMat: blackDoorMat, hasStep: false, hasFanlight: false });
    bDoor.position.set(dx, 0.10, frontZ + 0.045);
    g.add(bDoor);
    // Crisp narrow glazed transom above the black door
    const transom = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.04), mats.windowGlassSash);
    transom.position.set(dx, 2.18, frontZ + 0.05);
    g.add(transom);
    // Semicircular weathered stone/cobble doorstep (exact match to photo!)
    const semiStep = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.14, 16, 1, false, -Math.PI / 2, Math.PI), mats.stone);
    semiStep.position.set(dx, 0.07, frontZ + 0.02);
    semiStep.receiveShadow = true;
    g.add(semiStep);
  }

  // (d) Wide white multi-pane cottage sash window right of the black door
  const midWin = createWindow({ w: 1.38, h: 1.36, style: 'sash', lights: 3, mats, hasArchLintel: true });
  midWin.position.set(-1.98, 1.44, frontZ + 0.03);
  g.add(midWin);

  // 6. GROUND FLOOR RIGHT OF CARRIAGEWAY (x in [+2.05, +8.38]) — NO modern solicitor signage!
  // (a) Wide white 12-pane Georgian sash window left of oak doorway
  const rWin1 = createWindow({ w: 1.48, h: 1.48, style: 'sash', lights: 3, mats, hasArchLintel: true });
  rWin1.position.set(3.72, 1.42, frontZ + 0.03);
  g.add(rWin1);

  // (b) Natural weathered oak panelled doorway in crisp white painted surround with shallow arched fanlight transom
  {
    const dx = 5.50;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.28, 0.08), whiteFrameMat);
    frame.position.set(dx, 1.14, frontZ + 0.02);
    g.add(frame);
    const oakDoor = createDoor({ w: 0.98, h: 1.94, mats, doorMat: naturalOakMat, hasStep: false, hasFanlight: false });
    oakDoor.position.set(dx, 0.06, frontZ + 0.05);
    g.add(oakDoor);
    const fanGlass = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.18, 0.04), mats.windowGlassSash);
    fanGlass.position.set(dx, 2.12, frontZ + 0.05);
    g.add(fanGlass);
    const step = createStoneStep(1.24, 0.08, 0.28, mats);
    step.position.set(dx, 0.04, frontZ + 0.12);
    g.add(step);
  }

  // (c) Wide white 12-pane Georgian sash window right of oak doorway
  const rWin2 = createWindow({ w: 1.48, h: 1.48, style: 'sash', lights: 3, mats, hasArchLintel: true });
  rWin2.position.set(7.28, 1.42, frontZ + 0.03);
  g.add(rWin2);

  // (d) The Star Inn's hanging sign, above the oak doorway between the upstairs windows. The board
  // is square to the wall so both faces can be read along Church Street.
  {
    const signX = 5.45, armY = 4.52, armL = 1.42;
    const boardW = 0.88, boardH = 1.10, boardD = 0.05;
    const boardZ = frontZ + 0.86, boardY = armY - 0.14 - boardH / 2;

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.70, 0.04), mats.ironDark);
    plate.position.set(signX, armY - 0.18, frontZ + 0.02);
    g.add(plate);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, armL), mats.ironDark);
    arm.position.set(signX, armY, frontZ + armL / 2);
    g.add(arm);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, Math.hypot(0.40, 0.40)), mats.ironDark);
    strut.position.set(signX, armY - 0.20, frontZ + 0.20);
    strut.rotation.x = -Math.PI / 4;
    g.add(strut);

    const board = new THREE.Mesh(new THREE.BoxGeometry(boardD, boardH, boardW), mats.woodDark);
    board.position.set(signX, boardY, boardZ);
    g.add(board);
    for (const side of [-1, 1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(boardW - 0.06, boardH - 0.06), mats.signStarInn);
      face.position.set(signX + side * (boardD / 2 + 0.004), boardY, boardZ);
      face.rotation.y = side * Math.PI / 2;
      g.add(face);

      const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.03), mats.ironDark);
      hanger.position.set(signX, armY - 0.08, boardZ + side * (boardW / 2 - 0.10));
      g.add(hanger);
    }
  }

  setShadow(g, true, true);
  return g;
}

// Church Street Far West:
// Iconic archival pair of historic Church End buildings separated by a cobbled alleyway!
//   - LEFT: "TIMOTHY EAST LTD — The Garden Shop" — deep whitewashed front-gabled cottage with hand-painted gable signage,
//     tarred plinth, colourful front flowerbed, massive front-right brick chimney + 2 ridge chimneys, & half-timbered side along alley
//   - CENTER: Sloping weathered cobbled alley & protective low stone/timber bollards
//   - RIGHT: Half-timbered weathered red-brick half-hipped (jerkinhead) Tudor cottage with bright white 3-light casements,
//     steep pitched dark timber entrance porch, adjoining right wing with eaves dormer, & left-rear brick chimney
function addChurchEndTimothyEastPair(root, mats) {
  const { timothyEast: shop, churchEndTudor: tudor } = SQUARE_BUILDINGS;

  // Keep joinery in its original facade coordinates. Anchor each facade
  // independently at its surveyed front edge and the local threshold height.
  function placeFacade(cfg, cx, frontZ) {
    const g = new THREE.Group();
    const c = Math.cos(cfg.rotY), s = Math.sin(cfg.rotY);
    const x = cfg.x + cfg.d / 2 * s, z = cfg.z + cfg.d / 2 * c;
    g.position.set(x - cx * c - frontZ * s, getTerrainHeight(x, z), z + cx * s - frontZ * c);
    g.rotation.y = cfg.rotY;
    root.add(g);
    return g;
  }

  // Genuine white-painted brickwork material for Timothy East Ltd (uses KTX2 brick_wall_006 normal relief + SITE_LIMEWASH!)
  const makeWhiteBrickMat = (rx, ry) => {
    const m = mats.makeScaledBrick(mats.sets.brickSilverGrey, rx, ry, 0.90).clone();
    m.userData.finish = 'brickLimewash';
    m.color = new THREE.Color('#f7f6f1');
    return m;
  };
  const whiteBrickTriMat = makeWhiteBrickMat(1 / 2.2, 1 / 2.2);
  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.68 });
  const tarPlinthMat = new THREE.MeshStandardMaterial({ color: '#242220', roughness: 0.88 });
  const darkFrameMat = new THREE.MeshStandardMaterial({ color: '#242422', roughness: 0.76 });
  const brickMat = mats.makeScaledBrick(mats.sets.brickBrewery, 2.8, 2.2, 0.92);
  const soilMat = new THREE.MeshStandardMaterial({ color: '#3b3026', roughness: 0.95 });

  // =========================================================================
  // 1. LEFT BUILDING: TIMOTHY EAST LTD ("The Garden Shop")
  // =========================================================================
  {
    const teW = shop.w;
    const teCx = -4.55, frontZ = 2.742;
    const g = placeFacade(shop, teCx, frontZ);
    const teH = 4.15;
    const tePitch = 3.25; // steep clay-tile gable peaking at 7.40m
    const teD = 8.20;     // main deep range z in [-5.46, +2.74]
    const teCz = frontZ - teD / 2;
    const foot = 1.10;

    // Main white-painted brick cottage body (per-face UV scale so side & front bricks match) + tarred lower plinth band
    const teSideMat = makeWhiteBrickMat(teD / 2.2, (teH + foot) / 2.2);
    const teEndMat = makeWhiteBrickMat(teW / 2.2, (teH + foot) / 2.2);
    const teTopMat = makeWhiteBrickMat(teW / 2.2, teD / 2.2);
    const teBody = new THREE.Mesh(
      new THREE.BoxGeometry(teW, teH + foot, teD),
      [teSideMat, teSideMat, teTopMat, teTopMat, teEndMat, teEndMat]
    );
    teBody.position.set(teCx, (teH - foot) / 2, teCz);
    teBody.castShadow = true;
    teBody.receiveShadow = true;
    teBody.userData.isSquareCollider = true;
    g.add(teBody);

    const tePlinth = new THREE.Mesh(new THREE.BoxGeometry(teW + 0.06, 0.44 + foot, teD + 0.06), tarPlinthMat);
    tePlinth.position.set(teCx, (0.44 - foot) / 2, teCz);
    g.add(tePlinth);

    // Steep front-facing weathered clay-tile gable roof with white-painted brick front & rear gable triangles!
    const teRoof = createGableRoof({
      width: teW, length: teD, pitchHeight: tePitch,
      overhangX: 0.18, overhangZ: 0.14,
      mats, roofSet: 'clayTile', gableBrickType: 'brickSilverGrey'
    });
    if (teRoof.children[3]?.isMesh) teRoof.children[3].material = whiteBrickTriMat;
    teRoof.position.set(teCx, teH, teCz);
    g.add(teRoof);

    // Flush white-painted brick front gable triangle seamlessly continuing the front brick wall
    const gTri = new THREE.Shape();
    gTri.moveTo(-teW / 2 + 0.02, -0.02);
    gTri.lineTo(teW / 2 - 0.02, -0.02);
    gTri.lineTo(0, tePitch - 0.04);
    gTri.closePath();
    const gTriMesh = new THREE.Mesh(new THREE.ShapeGeometry(gTri), whiteBrickTriMat);
    gTriMesh.position.set(teCx, teH, frontZ + 0.012);
    g.add(gTriMesh);

    // Iconic hand-painted "TIMOTHY EAST LTD / COAL, COKE, SALT, FERTILIZERS, SEED & GARDEN SUNDRIES / The Garden Shop" front wall!
    const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(teW - 0.02, teH), mats.signTimothyEastGable);
    signPlane.position.set(teCx, teH / 2, frontZ + 0.008);
    signPlane.userData.isWindowWall = true;
    g.add(signPlane);

    // Ground-floor wide 3-light cottage window on the front gable (recessed 7.5 cm behind painted brick face!)
    const teFrontWin = createWindow({ w: 1.44, h: 1.06, style: 'sash', lights: 3, mats, frameMat: darkFrameMat, hasArchLintel: false });
    teFrontWin.position.set(-5.65, 1.34, frontZ + 0.02);
    g.add(teFrontWin);

    // Rear stepped-down white-painted brick end extension
    const rearD = shop.d - teD + 0.10, rearH = 3.55, rearPitch = 2.35;
    const rearCz = frontZ - teD - rearD / 2 + 0.10;
    const teRearSideMat = makeWhiteBrickMat(rearD / 2.2, (rearH + foot) / 2.2);
    const teRearEndMat = makeWhiteBrickMat(teW / 2.2, (rearH + foot) / 2.2);
    const teRear = new THREE.Mesh(
      new THREE.BoxGeometry(teW, rearH + foot, rearD),
      [teRearSideMat, teRearSideMat, teTopMat, teTopMat, teRearEndMat, teRearEndMat]
    );
    teRear.position.set(teCx, (rearH - foot) / 2, rearCz);
    teRear.castShadow = true;
    teRear.receiveShadow = true;
    teRear.userData.isSquareCollider = true;
    g.add(teRear);
    const teRearRoof = createGableRoof({
      width: teW, length: rearD, pitchHeight: rearPitch,
      overhangX: 0.16, overhangZ: 0.12,
      mats, roofSet: 'clayTile', gableBrickType: 'brickSilverGrey'
    });
    if (teRearRoof.children[3]?.isMesh) teRearRoof.children[3].material = whiteBrickTriMat;
    teRearRoof.position.set(teCx, rearH, rearCz);
    g.add(teRearRoof);

    // RIGHT (+X) ALLEY ELEVATION OF TIMOTHY EAST (x = -2.00, facing +X into the cobbled alleyway!)
    const alleyWallX = teCx + teW / 2;
    // Front whitewashed half: 1st-floor white casement & ground-floor dark-framed 2-light casement
    const aUpWin1 = createWindow({ w: 0.92, h: 0.92, style: 'sash', lights: 2, mats, hasArchLintel: false });
    aUpWin1.position.set(alleyWallX + 0.02, 3.45, frontZ - 1.55);
    aUpWin1.rotation.y = Math.PI / 2;
    g.add(aUpWin1);

    const aGrWin1 = createWindow({ w: 0.96, h: 1.04, style: 'sash', lights: 2, mats, frameMat: darkFrameMat, hasArchLintel: false });
    aGrWin1.position.set(alleyWallX + 0.02, 1.44, frontZ - 1.65);
    aGrWin1.rotation.y = Math.PI / 2;
    g.add(aGrWin1);

    // Middle half-timbered bay along the alley (z in [-5.35, -0.75]): exposed dark oak studs, mid-rail, 2 doors & 2 casements!
    for (const tz of [-0.78, -1.65, -2.75, -3.95, -5.25]) {
      const stud = new THREE.Mesh(new THREE.BoxGeometry(0.09, teH - 0.15, 0.12), mats.woodDark);
      stud.position.set(alleyWallX + 0.03, teH / 2 + 0.05, tz);
      g.add(stud);
    }
    for (const ty of [2.15, teH - 0.12]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 4.60), mats.woodDark);
      rail.position.set(alleyWallX + 0.03, ty, -3.02);
      g.add(rail);
    }
    for (const dz of [-1.20, -4.60]) {
      const aDoor = createDoor({ w: 0.78, h: 1.98, mats, doorMat: mats.woodDark, hasStep: false, hasFanlight: false });
      aDoor.position.set(alleyWallX + 0.04, 0.10, dz);
      aDoor.rotation.y = Math.PI / 2;
      g.add(aDoor);
    }
    const aMidGrWin = createWindow({ w: 0.78, h: 0.80, style: 'sash', lights: 2, mats, hasArchLintel: false });
    aMidGrWin.position.set(alleyWallX + 0.02, 1.46, -2.22);
    aMidGrWin.rotation.y = Math.PI / 2;
    g.add(aMidGrWin);
    const aMidUpWin = createWindow({ w: 0.78, h: 0.84, style: 'sash', lights: 2, mats, hasArchLintel: false });
    aMidUpWin.position.set(alleyWallX + 0.02, 3.38, -2.18);
    aMidUpWin.rotation.y = Math.PI / 2;
    g.add(aMidUpWin);
    // Rear stepped-down bay window facing the alley
    const aRearWin = createWindow({ w: 0.78, h: 1.12, style: 'sash', lights: 2, mats, hasArchLintel: false });
    aRearWin.position.set(alleyWallX + 0.02, 1.72, rearCz);
    aRearWin.rotation.y = Math.PI / 2;
    g.add(aRearWin);

    // The Rising Sun's signs, from the photograph of the pub: a board hung from a timber beam
    // projecting over the alley at the front corner, and a framed notice on the wall below.
    {
      const beamL = 1.70, beamY = teH + 0.20, beamZ = frontZ - 0.10;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(beamL + 0.20, 0.14, 0.12), whiteTrimMat);
      beam.position.set(alleyWallX + (beamL - 0.20) / 2, beamY, beamZ);
      g.add(beam);

      const boardW = 0.98, boardH = 0.64, shoulderH = 0.54, boardD = 0.045;
      const boardX = alleyWallX + 1.06, boardY = beamY - 0.24 - boardH;
      const outline = new THREE.Shape();
      outline.moveTo(-boardW / 2, 0);
      outline.lineTo(boardW / 2, 0);
      outline.lineTo(boardW / 2, shoulderH);
      outline.quadraticCurveTo(0, 2 * boardH - shoulderH, -boardW / 2, shoulderH);
      outline.closePath();
      const board = new THREE.Mesh(
        new THREE.ExtrudeGeometry(outline, { depth: boardD, bevelEnabled: false }), mats.woodDark
      );
      board.position.set(boardX, boardY, beamZ - boardD / 2);
      g.add(board);

      // Lettered on both faces, each reading the right way round
      const faceGeo = new THREE.ShapeGeometry(outline);
      const uv = faceGeo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / boardW + 0.5, uv.getY(i) / boardH);
      for (const side of [1, -1]) {
        const face = new THREE.Mesh(faceGeo, mats.signRisingSun);
        face.position.set(boardX, boardY, beamZ + side * (boardD / 2 + 0.004));
        if (side < 0) face.rotation.y = Math.PI;
        g.add(face);
      }

      const hangerTop = beamY - 0.06, hangerBottom = boardY + shoulderH - 0.05;
      for (const side of [-1, 1]) {
        const hanger = new THREE.Mesh(
          new THREE.BoxGeometry(0.03, hangerTop - hangerBottom, boardD + 0.03), mats.ironDark
        );
        hanger.position.set(boardX + side * (boardW / 2 - 0.05), (hangerTop + hangerBottom) / 2, beamZ);
        g.add(hanger);
      }

      // Centre the notice between the front corner and the upstairs window.
      const noticeW = 0.78, noticeH = 0.54;
      const notice = new THREE.Group();
      notice.position.set(alleyWallX, 2.88, frontZ - 0.57);
      notice.rotation.y = Math.PI / 2;
      const backing = new THREE.Mesh(new THREE.BoxGeometry(noticeW, noticeH, 0.05), darkFrameMat);
      backing.position.z = 0.025;
      notice.add(backing);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(noticeW - 0.08, noticeH - 0.08), mats.signRisingSunNotice);
      panel.position.z = 0.054;
      notice.add(panel);
      g.add(notice);
    }

    // Iconic tall weathered brick chimney perched prominently at the front-right gable roof edge + 2 ridge chimneys!
    const frontChimWidth = 0.92;
    const frontChim = createChimneyStack({ w: frontChimWidth, d: 1.02, h: 4.55, pots: 2, mats, embed: 0.25 });
    // Keep the embedded shaft behind the recessed upstairs window on the alley wall.
    frontChim.position.set(alleyWallX - frontChimWidth / 2 - 0.12, teH - 0.25, frontZ - 1.10);
    g.add(frontChim);

    const midChim = createChimneyStack({ w: 0.96, d: 0.74, h: 2.35, pots: 2, mats });
    midChim.position.set(teCx + 0.20, teH + tePitch - 0.75, frontZ - 4.40);
    g.add(midChim);

    const rearChim = createChimneyStack({ w: 0.72, d: 0.62, h: 1.55, pots: 1, mats });
    rearChim.position.set(teCx + 0.15, rearH + rearPitch - 0.45, rearCz);
    g.add(rearChim);

    // Colourful cottage flowerbed hugging the front street base of Timothy East + climbing ivy on far-left corner!
    const bed = new THREE.Mesh(new THREE.BoxGeometry(teW - 0.35, 0.22, 0.85), soilMat);
    bed.position.set(teCx - 0.10, -0.05, frontZ + 0.46);
    g.add(bed);
    g.add(createIvyCluster([
      [-6.85, 0.30, frontZ + 0.42, 0.52],
      [-5.65, 0.28, frontZ + 0.48, 0.56],
      [-4.35, 0.32, frontZ + 0.48, 0.58],
      [-3.15, 0.28, frontZ + 0.42, 0.52],
      // Dense climbing ivy bush hugging the far-left (-X) corner of Timothy East!
      [teCx - teW / 2 - 0.12, 0.95, frontZ - 0.15, 0.92],
      [teCx - teW / 2 - 0.12, 1.85, frontZ - 0.15, 0.88],
      [teCx - teW / 2 - 0.10, 2.75, frontZ - 0.15, 0.76]
    ], mats, 0.30, 19071));
    // Vibrant red, orange & white cottage flowers dotted through the low front flowerbed
    const flowerCols = [0xc9382a, 0xe26828, 0xf2ebe0, 0xb83024, 0xe88a32];
    const flowerMats = flowerCols.map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82 }));
    for (let i = 0; i < 24; i++) {
      const fx = -6.75 + (i / 23) * 4.15;
      const fz = frontZ + 0.28 + ((i * 37) % 10) * 0.042;
      const fy = 0.24 + ((i * 19) % 5) * 0.05;
      const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), flowerMats[i % flowerMats.length]);
      bloom.position.set(fx, fy, fz);
      g.add(bloom);
    }

    // Iron double yard gates standing just left of Timothy East (far left of photo!)
    {
      const gX = -8.35, gZ = frontZ - 0.20, gW = 2.15, gH = 1.48;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, gH + 0.45, 0.11), mats.ironDark);
        post.position.set(gX + side * (gW / 2), (gH - 0.25) / 2, gZ);
        g.add(post);
      }
      for (const ry of [0.18, gH * 0.52, gH - 0.06]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(gW, 0.04, 0.04), mats.ironDark);
        rail.position.set(gX, ry, gZ);
        g.add(rail);
      }
      for (let i = 0; i < 11; i++) {
        const bx = gX - gW / 2 + 0.12 + i * ((gW - 0.24) / 10);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.025, gH, 0.025), mats.ironDark);
        bar.position.set(bx, gH / 2, gZ);
        g.add(bar);
      }
    }
    setShadow(g, true, true);
  }

  // =========================================================================
  // 2. Tapered cobbled alley and bollards on the Tudor forecourt
  // =========================================================================
  {
    const shape = new THREE.Shape(CHURCH_END_ALLEY.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = subdivideAndDrapeShapeGeo(shape, (x, z) => getTerrainHeight(x, z) + 0.045, 0.8, 0.38);
    const alleyMat = mats.makeTiledMat(mats.sets.cobble, 1, 1, 0.88, 0.065).clone();
    alleyMat.color = new THREE.Color('#c8bea8');
    alleyMat.polygonOffset = true;
    alleyMat.polygonOffsetFactor = -4;
    alleyMat.polygonOffsetUnits = -4;
    const alley = new THREE.Mesh(geo, alleyMat);
    alley.receiveShadow = true;
    root.add(alley);

    // East's Yard — cobbled yard to the left (SE) of Timothy East Ltd, running from Church St through the iron gates!
    const yardShape = new THREE.Shape(EASTS_YARD.map(([x, z]) => new THREE.Vector2(x, -z)));
    const yardGeo = subdivideAndDrapeShapeGeo(yardShape, (x, z) => getTerrainHeight(x, z) + 0.045, 0.9, 0.38);
    const eastsYard = new THREE.Mesh(yardGeo, alleyMat);
    eastsYard.receiveShadow = true;
    root.add(eastsYard);

    const [x, z] = tudor.polyWorld[0];
    const c = Math.cos(tudor.rotY), s = Math.sin(tudor.rotY);
    for (const [along, out, isStone] of [
      [0.1, 1.1, true], [0.8, 0.9, false], [1.5, 0.8, false],
      [3.4, 1.1, true], [5.8, 0.9, false]
    ]) {
      const bx = x + along * c + out * s, bz = z - along * s + out * c;
      const gy = getTerrainHeight(bx, bz);
      const bol = isStone
        ? new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.56, 6), mats.stone)
        : new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.62, 8), mats.woodDark);
      bol.position.set(bx, gy + 0.28, bz);
      bol.castShadow = true;
      root.add(bol);
    }
  }

  // =========================================================================
  // 3. RIGHT BUILDING: HALF-TIMBERED RED-BRICK HALF-HIPPED TUDOR COTTAGE (1.5-storey, upper storey in roof!)
  // =========================================================================
  {
    const tcW = 5.00;
    const tcCx = 3.95; // spans [+1.45, +6.45]
    const tcD = tudor.d;
    const tcFrontZ = tcD / 2;
    const g = placeFacade(tudor, tcCx - tcW / 2 + tudor.w / 2, tcFrontZ);
    const tcCz = tcFrontZ - tcD / 2;
    const tcEavesH = 2.55; // low 1-storey eaves — upper storey sits inside the steep roof & half-hipped gable!
    const tcPitch = 3.20;  // ridge at 5.75m (1.65m lower than Timothy East's 7.40m ridge, matching archival photo!)
    const slopeM = tcPitch / (tcW / 2); // 1.28 rise/run (~52 deg)
    const foot = 1.10;

    // Helper: solid 3D roof slab with clay-tile top, dark-timber underside soffit & dark-timber fascia/verge skirts
    const buildRoofSlab = (polys, roofMat, trimMat, thickness = 0.011) => {
      const grp = new THREE.Group();
      const topVerts = [], topUvs = [];
      const trimVerts = [], trimUvs = [];
      const pushTri = (arr, uArr, a, b, c, ua, ub, uc) => {
        arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        uArr.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
      };
      for (const pts of polys) {
        const a = pts[0], b = pts[1], c = pts[pts.length - 1];
        const e1 = new THREE.Vector3().subVectors(b, a);
        const e2 = new THREE.Vector3().subVectors(c, a);
        const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
        const uAxis = e1.clone().normalize();
        const vAxis = new THREE.Vector3().crossVectors(n, uAxis).normalize();
        const uvOf = (p) => [p.clone().sub(a).dot(uAxis) * 0.45, p.clone().sub(a).dot(vAxis) * 0.48];
        const bot = pts.map((p) => p.clone().addScaledVector(n, -thickness));
        // Top clay-tile face
        for (let i = 1; i < pts.length - 1; i++) {
          pushTri(topVerts, topUvs, a, pts[i], pts[i + 1], uvOf(a), uvOf(pts[i]), uvOf(pts[i + 1]));
        }
        // Bottom dark-timber soffit face (reversed winding)
        for (let i = 1; i < bot.length - 1; i++) {
          pushTri(trimVerts, trimUvs, bot[0], bot[i + 1], bot[i], [0, 0], [1, 0], [0, 1]);
        }
        // Perimeter fascia/verge thickness edges
        for (let i = 0; i < pts.length; i++) {
          const j = (i + 1) % pts.length;
          pushTri(trimVerts, trimUvs, pts[i], bot[i], bot[j], [0, 1], [0, 0], [1, 0]);
          pushTri(trimVerts, trimUvs, pts[i], bot[j], pts[j], [0, 1], [1, 0], [1, 1]);
        }
      }
      const tGeo = new THREE.BufferGeometry();
      tGeo.setAttribute('position', new THREE.Float32BufferAttribute(topVerts, 3));
      tGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
      tGeo.computeVertexNormals();
      const tMesh = new THREE.Mesh(tGeo, roofMat);
      tMesh.castShadow = true;
      tMesh.receiveShadow = true;
      grp.add(tMesh);

      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.Float32BufferAttribute(trimVerts, 3));
      sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(trimUvs, 2));
      sGeo.computeVertexNormals();
      const sMesh = new THREE.Mesh(sGeo, trimMat);
      sMesh.castShadow = true;
      sMesh.receiveShadow = true;
      grp.add(sMesh);
      return grp;
    };

    // Main weathered red-brick ground-floor body (eaves at tcEavesH = 2.55m!)
    const tcBody = new THREE.Mesh(new THREE.BoxGeometry(tcW, tcEavesH + foot, tcD), brickMat);
    tcBody.position.set(tcCx, (tcEavesH - foot) / 2, tcCz);
    tcBody.castShadow = true;
    tcBody.receiveShadow = true;
    tcBody.userData.isSquareCollider = true;
    g.add(tcBody);

    // Half-hipped (jerkinhead) steep clay-tile roof whose slopes pass EXACTLY through wall-plate (tcCx ± tcW/2, tcEavesH)!
    const hipFrac = 0.56;
    const hipY = tcEavesH + tcPitch * hipFrac;         // 4.342m (just above upper-storey gable window!)
    const hipHalfW = (tcW / 2) * (1 - hipFrac);        // 1.10m (exact width on roof plane at hipY!)
    {
      const ovX = 0.24, ovZFront = 0.24, ovZBack = 0.20;
      const halfWOut = tcW / 2 + ovX;
      const eavesYOut = tcEavesH - ovX * slopeM;       // drops downward along exact slope plane -> zero eaves gap!
      const zFront = tcFrontZ + ovZFront;
      const zBack = tcFrontZ - tcD - ovZBack;
      const hipBackZ = zFront - 1.45;
      const rMat = mats.makeTiledMat(mats.sets.clayTile, 2.8, 2.6, 0.84, 0.011);

      const fl = new THREE.Vector3(tcCx - halfWOut, eavesYOut, zFront);
      const fr = new THREE.Vector3(tcCx + halfWOut, eavesYOut, zFront);
      const bl = new THREE.Vector3(tcCx - halfWOut, eavesYOut, zBack);
      const br = new THREE.Vector3(tcCx + halfWOut, eavesYOut, zBack);
      const hl = new THREE.Vector3(tcCx - hipHalfW, hipY, zFront);
      const hr = new THREE.Vector3(tcCx + hipHalfW, hipY, zFront);
      const rF = new THREE.Vector3(tcCx, tcEavesH + tcPitch, hipBackZ);
      const rB = new THREE.Vector3(tcCx, tcEavesH + tcPitch, zBack);

      // Left slope, Right slope, and Front clipped jerkinhead half-hip triangle (crisp 11 mm clay roof tile sheet!)
      g.add(buildRoofSlab([
        [bl, fl, hl, rF, rB],
        [fr, br, rB, rF, hr],
        [hl, hr, rF]
      ], rMat, mats.woodDark, 0.011));

      // Terracotta ridge roll & front jerkinhead hip tiles
      const ridgeLen = hipBackZ - zBack;
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, ridgeLen + 0.08, 6), mats.terracotta);
      ridge.rotation.x = Math.PI / 2;
      ridge.position.set(tcCx, tcEavesH + tcPitch + 0.02, (hipBackZ + zBack) / 2);
      g.add(ridge);
      for (const hp of [hl, hr]) {
        const hv = new THREE.Vector3().subVectors(hp, rF);
        const ht = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, hv.length() + 0.04, 6), mats.terracotta);
        ht.position.copy(rF).addScaledVector(hv, 0.5);
        ht.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hv.clone().normalize());
        g.add(ht);
      }

      // Upper-storey trapezoidal brick front gable wall (sits INSIDE the roof from y = tcEavesH to hipY with zero gap!)
      const gTrap = new THREE.Shape();
      gTrap.moveTo(-tcW / 2, -0.02);
      gTrap.lineTo(tcW / 2, -0.02);
      gTrap.lineTo(hipHalfW - 0.02, hipY - tcEavesH - 0.02);
      gTrap.lineTo(-(hipHalfW - 0.02), hipY - tcEavesH - 0.02);
      gTrap.closePath();
      const gTrapMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(gTrap, { depth: 0.28, bevelEnabled: false }),
        brickMat
      );
      gTrapMesh.position.set(tcCx, tcEavesH, tcFrontZ - 0.28);
      gTrapMesh.castShadow = true;
      gTrapMesh.receiveShadow = true;
      g.add(gTrapMesh);

      // Closed dark-timber soffit plate under the front clipped half-hip eaves overhang
      const hipSoffit = new THREE.Mesh(new THREE.BoxGeometry(hipHalfW * 2, 0.08, ovZFront + 0.22), mats.woodDark);
      hipSoffit.position.set(tcCx, hipY - 0.07, tcFrontZ + ovZFront / 2 - 0.08);
      g.add(hipSoffit);

      // Rear brick gable closure tucked cleanly inside the rear roof planes
      const bTri = new THREE.Shape();
      bTri.moveTo(-tcW / 2, -0.02);
      bTri.lineTo(tcW / 2, -0.02);
      bTri.lineTo(0, tcPitch - 0.06);
      bTri.closePath();
      const bTriMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(bTri, { depth: 0.24, bevelEnabled: false }),
        brickMat
      );
      bTriMesh.position.set(tcCx, tcEavesH, tcFrontZ - tcD);
      g.add(bTriMesh);
    }

    // Heavy rustic dark oak exposed Tudor half-timber framing across ground floor & upper roof gable!
    const tZ = tcFrontZ + 0.035;
    // Main horizontal wall-plate beam at eaves height separating ground floor from upper gable storey
    // (trimmed cleanly inside the steep side roof slopes so neither end pokes through the tiles!)
    const eavesBeam = new THREE.Mesh(new THREE.BoxGeometry(tcW - 0.08, 0.20, 0.11), mats.woodDark);
    eavesBeam.position.set(tcCx, tcEavesH, tZ);
    g.add(eavesBeam);
    // Ground-floor vertical corner & window-flanking oak posts
    for (const tx of [tcCx - tcW / 2 + 0.10, tcCx - 0.92, tcCx + 0.92, tcCx + tcW / 2 - 0.10]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, tcEavesH, 0.11), mats.woodDark);
      post.position.set(tx, tcEavesH / 2, tZ);
      g.add(post);
    }
    // Upper gable (inside roof): horizontal collar beam under half-hip + vertical studs flanking upper window
    const collarY = hipY - 0.14;
    const collarW = (tcW / 2 - (collarY - tcEavesH) / slopeM) * 2;
    const collarBeam = new THREE.Mesh(new THREE.BoxGeometry(collarW, 0.16, 0.11), mats.woodDark);
    collarBeam.position.set(tcCx, collarY, tZ);
    g.add(collarBeam);
    const upperStudH = collarY - tcEavesH;
    for (const side of [-1, 1]) {
      const uStud = new THREE.Mesh(new THREE.BoxGeometry(0.15, upperStudH, 0.11), mats.woodDark);
      uStud.position.set(tcCx + side * 0.92, tcEavesH + upperStudH / 2, tZ);
      g.add(uStud);
      // Exact sloping raking gable timber running flush along each roof edge from eaves up to half-hip!
      const p0 = new THREE.Vector3(tcCx + side * (tcW / 2 - 0.04), tcEavesH, tZ);
      const p1 = new THREE.Vector3(tcCx + side * (hipHalfW - 0.02), hipY - 0.04, tZ);
      const rv = new THREE.Vector3().subVectors(p1, p0);
      const raker = new THREE.Mesh(new THREE.BoxGeometry(0.14, rv.length(), 0.11), mats.woodDark);
      raker.position.copy(p0).addScaledVector(rv, 0.5);
      raker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rv.clone().normalize());
      g.add(raker);
    }

    // Stacked flush wooden 3-light cottage casement windows with proud stone sills: ground floor (y=1.44m) + upper gable (y=3.32m)
    for (const wy of [1.44, 3.32]) {
      const tw = createWindow({ w: 1.62, h: 1.02, style: 'sash', lights: 3, mats, hasArchLintel: false });
      tw.position.set(tcCx, wy, tcFrontZ + 0.012);
      g.add(tw);
    }

    // Lush dark shrub & low flowerbed at the lower-left base of the Tudor cottage!
    g.add(createIvyCluster([
      [tcCx - 1.65, 1.00, tcFrontZ + 0.22, 0.85],
      [tcCx - 1.55, 1.72, tcFrontZ + 0.22, 0.72],
      [tcCx - 0.30, 0.34, tcFrontZ + 0.28, 0.54],
      [tcCx + 0.90, 0.34, tcFrontZ + 0.28, 0.52]
    ], mats, 0.30, 19073));

    // Left-slope weathered brick chimney stack embedded deeply through the roof (y=2.70m -> cap 6.55m, ZERO gap!)
    const tcChim = createChimneyStack({ w: 0.78, d: 0.70, h: 3.85, pots: 1, mats });
    tcChim.position.set(tcCx - 1.35, tcEavesH + 0.15, tcFrontZ - 2.45);
    g.add(tcChim);

    // Steep pitched dark timber & clay-tile entrance porch tucked neatly under the right roof verge!
    {
      const px = tcCx + tcW / 2 - 0.48; // +5.97m right beside ground window & wing junction!
      const porchW = 1.50, porchD = 0.92, porchH = 2.12, porchPitch = 0.96;
      const pDoor = createDoor({ w: 0.94, h: 2.00, mats, doorMat: mats.woodDark, hasStep: false, hasFanlight: false });
      pDoor.position.set(px, 0.12, tcFrontZ + 0.04);
      g.add(pDoor);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, porchH + 0.30, 0.13), mats.woodDark);
        post.position.set(px + side * (porchW / 2 - 0.08), (porchH - 0.10) / 2, tcFrontZ + porchD - 0.08);
        g.add(post);
      }
      // Solid pitched porch roof extending back past tcFrontZ so it embeds cleanly into the house wall
      const pRoofLen = porchD + 0.36;
      const pRoof = createGableRoof({
        width: porchW, length: pRoofLen, pitchHeight: porchPitch,
        overhangX: 0.16, overhangZ: 0.14,
        mats, roofSet: 'clayTile', gableBrickType: 'brickBrewery'
      });
      if (pRoof.children[3]?.isMesh) pRoof.children[3].material = mats.woodDark;
      pRoof.position.set(px, porchH, tcFrontZ + porchD - pRoofLen / 2);
      g.add(pRoof);
    }

    // Adjoining right half-timbered 1.5-storey wing continuing west (x in [+6.45, +9.45], low eaves = 2.55m!)
    {
      const rw = tudor.w - tcW, rLeft = tcCx + tcW / 2, rCx = rLeft + rw / 2, rD = tcD;
      const rPitch = 2.80; // ridge at 5.35m (cleanly below main ridge 5.75m so valley fits seamlessly!)
      const rSlopeM = rPitch / (rD / 2); // 1.00 (45 deg)

      const rBody = new THREE.Mesh(new THREE.BoxGeometry(rw, tcEavesH + foot, rD), brickMat);
      rBody.position.set(rCx, (tcEavesH - foot) / 2, tcFrontZ - rD / 2);
      rBody.castShadow = true;
      rBody.receiveShadow = true;
      rBody.userData.isSquareCollider = true;
      g.add(rBody);

      // Transverse solid clay-tile roof trimmed along the EXACT 3D roof valley with the main gable's right slope!
      const ovZ = 0.24, ovXRight = 0.22;
      const xValleyEaves = rLeft + ovZ * (rSlopeM / slopeM) - 0.06;
      const xValleyRidge = rLeft - (rD / 2) * (rSlopeM / slopeM) - 0.06;
      const xOut = rLeft + rw + ovXRight;
      const zFOut = tcFrontZ + ovZ;
      const zBOut = tcFrontZ - rD - ovZ;
      const zMid = tcFrontZ - rD / 2;
      const rEavesOut = tcEavesH - ovZ * rSlopeM;
      const rRidgeY = tcEavesH + rPitch;
      const rWingMat = mats.makeTiledMat(mats.sets.clayTile, 2.8, 2.2, 0.84, 0.011);

      const rfL = new THREE.Vector3(xValleyEaves, rEavesOut, zFOut);
      const rfR = new THREE.Vector3(xOut, rEavesOut, zFOut);
      const rbL = new THREE.Vector3(xValleyEaves, rEavesOut, zBOut);
      const rbR = new THREE.Vector3(xOut, rEavesOut, zBOut);
      const rrL = new THREE.Vector3(xValleyRidge, rRidgeY, zMid);
      const rrR = new THREE.Vector3(xOut, rRidgeY, zMid);

      g.add(buildRoofSlab([
        [rfL, rfR, rrR, rrL],
        [rbR, rbL, rrL, rrR]
      ], rWingMat, mats.woodDark, 0.011));

      const rRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, xOut - xValleyRidge + 0.04, 6), mats.terracotta);
      rRidge.rotation.z = Math.PI / 2;
      rRidge.position.set((xValleyRidge + xOut) / 2, rRidgeY + 0.02, zMid);
      g.add(rRidge);

      // Right-end brick gable closure at x = rLeft + rw
      const rEndTri = new THREE.Shape();
      rEndTri.moveTo(-rD / 2, -0.02);
      rEndTri.lineTo(rD / 2, -0.02);
      rEndTri.lineTo(0, rPitch - 0.05);
      rEndTri.closePath();
      const rEndMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(rEndTri, { depth: 0.24, bevelEnabled: false }),
        brickMat
      );
      rEndMesh.rotation.y = Math.PI / 2;
      rEndMesh.position.set(rLeft + rw - 0.24, tcEavesH, zMid);
      g.add(rEndMesh);

      // Exposed dark oak wall-plate beam & corner post on the right wing ground floor,
      // seated cleanly beneath the 45-degree clay-tile eaves overhang with zero roof poke-through
      const rBeamTopY = tcEavesH - 0.09; // 2.46m -> 4cm cleanly below roof underside at beam front face
      const rBeamH = 0.16;
      const rBeamZ = tcFrontZ + 0.015;
      const rBeam = new THREE.Mesh(new THREE.BoxGeometry(rw, rBeamH, 0.07), mats.woodDark);
      rBeam.position.set(rCx, rBeamTopY - rBeamH / 2, rBeamZ);
      g.add(rBeam);
      const rPostH = rBeamTopY - rBeamH;
      const rEndPost = new THREE.Mesh(new THREE.BoxGeometry(0.15, rPostH + foot, 0.07), mats.woodDark);
      rEndPost.position.set(rLeft + rw - 0.08, (rPostH - foot) / 2, rBeamZ);
      g.add(rEndPost);

      // Ground-floor 2-light white casement window on the right wing (uninterrupted clay-tile roof above — no dormer!)
      const rGrWin = createWindow({ w: 1.00, h: 1.02, style: 'sash', lights: 2, mats, hasArchLintel: false });
      rGrWin.position.set(rCx + 0.20, 1.44, tcFrontZ + 0.02);
      g.add(rGrWin);

      // Two stacked 2-light white cottage casements on the West gable end wall (downstairs & upstairs)
      for (const wy of [1.44, 3.32]) {
        const gWin = createWindow({ w: 1.18, h: 1.02, style: 'sash', lights: 2, mats, hasArchLintel: false });
        gWin.position.set(rLeft + rw + 0.012, wy, zMid);
        gWin.rotation.y = Math.PI / 2;
        g.add(gWin);
      }
    }
    setShadow(g, true, true);
  }
}

// Opening for Jackman's shop, measured from its centre, and the depth of the recess behind it.
const JACKMAN_SHOP = { inset: 1.70, half: 1.29, top: 2.90, recess: .67 };

// Part of a box, keeping the texture where it lay on the whole of it.
function boxPart(size, from, to) {
  const span = to.map((v,i)=>v-from[i]);
  const geometry = new THREE.BoxGeometry(...span);
  geometry.translate(...from.map((v,i)=>v+span[i]/2));
  const {position,normal,uv} = geometry.attributes;
  for (let i=0;i<position.count;i++) {
    const [x,y,z] = [position.getX(i)/size[0],position.getY(i)/size[1],position.getZ(i)/size[2]];
    const [nx,ny,nz] = [normal.getX(i),normal.getY(i),normal.getZ(i)];
    if (Math.abs(nx)>.5) uv.setXY(i,.5-nx*z,.5+y);
    else if (Math.abs(ny)>.5) uv.setXY(i,.5+x,.5-ny*z);
    else uv.setXY(i,.5+nz*x,.5+y);
  }
  return geometry;
}

// The block behind the shop, hollowed out for its recessed entrance.
function buildJackmanBody(w, h, d, material) {
  const body = new THREE.Group();
  const {inset,half,top,recess} = JACKMAN_SHOP;
  const [l,r,y,z] = [w/2-inset-half,w/2-inset+half,h/2,d/2];
  for (const [from,to] of [[[-w/2,-y,-z],[l,y,z]],[[r,-y,-z],[w/2,y,z]],
    [[l,-y,-z],[r,top-y,z-recess]],[[l,top-y,-z],[r,y,z]]]) {
    const part = new THREE.Mesh(boxPart([w,h,d],from,to),material);
    part.userData.isSquareCollider = from[1] === -y;
    body.add(part);
  }
  return body;
}

// The eaves stop at the parapet, which stands flush with the wall below.
function trimJackmanEaves(roof, w) {
  const slope = roof.children[0], {width:run,height:thick,depth:length} = slope.geometry.parameters;
  const edge = w/2-JACKMAN_SHOP.inset-1.645, cut = .43/Math.cos(slope.rotation.z);
  const size = [run,thick,length], t = thick/2, end = length/2;
  const trimmed = slope.clone();
  slope.geometry = boxPart(size,[-run/2,-t,-end],[run/2,t,edge]);
  trimmed.geometry = boxPart(size,[-run/2+cut,-t,edge],[run/2,t,end]);
  roof.add(trimmed);
}

// South end of the Duke Street row, next to Adcock's. The photograph
// shows a narrow brick shop with splayed glazing behind two turned posts.
function addJackmanFront(g, w, d, h, mats) {
  const front = new THREE.Group();
  front.name = 'Duke Street — Jackman shopfront';
  front.position.z = d/2;
  g.add(front);
  function place(obj,x,y,z,parent=front) {
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function box(mat,x,y,z,width,height,depth,parent) {
    return place(new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),mat),x,y,z,parent);
  }
  const timber = mats.woodDark, iron = mats.ironDark;
  const enamel = new THREE.MeshStandardMaterial({color:'#302621',roughness:.5});
  const shade = new THREE.MeshStandardMaterial({color:'#191619',roughness:.9});
  const glass = mats.windowGlassPlain.clone();
  glass.color.set('#b2c4cc');
  glass.metalness = .42;
  glass.opacity = .48;
  glass.emissiveIntensity = .08;
  const right = w/2, shopW = 3.14, cx = right-shopW/2-.13;
  // One face of brickwork over the whole of this half, with the shop let into it.
  // Above the eaves it carries on as a shallow parapet round the two-light sash.
  const [parapetL,parapetR,parapetTop] = [cx-shopW/2-.075,right-.055,5.64];
  const face = new THREE.Shape([[0,0],[cx-JACKMAN_SHOP.half,0],[cx-JACKMAN_SHOP.half,JACKMAN_SHOP.top],
    [cx+JACKMAN_SHOP.half,JACKMAN_SHOP.top],[cx+JACKMAN_SHOP.half,0],[right,0],[right,h],[parapetR,h],
    [parapetR,parapetTop],[parapetL,parapetTop],[parapetL,h],[0,h]].map(([x,y])=>new THREE.Vector2(x,y)));
  place(new THREE.Mesh(new THREE.ExtrudeGeometry(face,{depth:.12,bevelEnabled:false}),
    mats.makeScaledBrick(mats.sets.brickWarm,1/2.2,1/1.9)),0,0,-.03);
  const parapetW = parapetR-parapetL, parapetX = (parapetR+parapetL)/2;
  place(createBrickBox(parapetW,.70,.27,mats,'brickWarm'),parapetX,parapetTop-.35,-.165);
  box(mats.stone,parapetX,5.68,-.04,parapetW+.13,.09,.53);
  box(iron,parapetX,5.75,-.02,parapetW+.23,.06,.57);
  box(iron,right-.06,2.85,.12,.082,5.55,.09);
  addIronGutter(front,mats,[-right,h-.02,.33],[parapetL,h-.02,.33]);
  addIronGutter(front,mats,[parapetL,5.65,.26],[right,5.65,.26]);
  // Between the two halves of the block, as in Taunt's view of May 1905 (SWOP RHW40304).
  place(createDownpipe(h-.02,mats,.24),-.1,0,.09);
  box(iron,right-.06,5.58,.185,.085,.085,.17);
  // The sill sits just behind the crown of the shop's round pediment.
  const sashY = 4.545;
  const curtain = box(mats.windowCurtainBacking,cx,sashY,.102,1.56,1.65,.018);
  curtain.userData.isWindowBacking = true;
  box(glass,cx,sashY,.12,1.55,1.64,.009);
  for (const side of [-1,1]) {
    box(mats.whitePaint,cx+side*.77,sashY,.144,.065,1.70,.066);
    box(mats.whitePaint,cx,sashY+side*.82,.144,1.58,.061,.066);
  }
  box(mats.whitePaint,cx,sashY,.151,.088,1.64,.076);
  box(mats.whitePaint,cx,sashY,.16,1.52,.042,.055);
  box(mats.stone,cx,sashY-.885,.174,1.76,.094,.21);
  const narrowX = (cx-shopW/2)/2+.28;
  place(createWindow({w:.94,h:1.41,style:'sash',mats}),narrowX,4.01,.11);
  place(createDoor({w:1.0,h:2.14,doorMat:timber,hasStep:false,mats}),narrowX,.25,.11);

  // The splayed windows and door stand in a recess behind the shallow surround.
  // Shallow threshold, with the window display on either side of the door.
  const pilasterW = .30, fasciaTop = 2.93;
  box(shade,cx,1.49,-.58,2*JACKMAN_SHOP.half,2.53,.05);
  place(createStoneStep(shopW,.20,.90,mats),cx,.215,-.19).userData.isSquareCollider = true;
  place(createButcherDisplay(mats,{inner:.54,outer:shopW/2-pilasterW,innerZ:.25,outerZ:.78,floor:.315,head:2.59}),cx,0,-.70);
  // The name follows the directories; "Family Butcher" is the usual wording of the period.
  const signW = shopW-2*pilasterW;
  box(timber,cx,2.745,-.1355,signW,.37,.969);
  place(createButcherSign(signW,.33),cx,2.755,.3525);
  box(enamel,cx,2.575,-.126,signW,.045,.987);
  place(createJackmanSurround({width:shopW,pilasterW,foot:.19,fasciaTop}),cx,0,0);
}

// Generic charming Buckinghamshire Edwardian cottage/shopfront for perimeter & Duke Street
function buildTownhouse({ w = 9.0, d = 6.2, h = 5.6, pitchH = 2.6, brickType = 'brickWarm', roofSet = 'clayTile', hasAwning = false, isRender = false, polyLocal = null, jackman = false, downpipe = null, hasStep = true, mats }) {
  const g = new THREE.Group();
  if (polyLocal && polyLocal.length === 4) {
    const body = createPolygonPrism(polyLocal, h, mats, brickType, 0.0);
    body.traverse((ch) => {
      if (ch.isMesh) {
        if (isRender) ch.material = mats.creamRender;
        ch.userData.isSquareCollider = true;
      }
    });
    g.add(body);
    const [pBL, pBR, pFR, pFL] = polyLocal;
    const roof = createQuadGableRoof({
      pA0: pBL, pA1: pFL,
      pB0: pBR, pB1: pFR,
      yBase: h, pitchH,
      overhangEave: 0.20, overhangGable: 0.04,
      roofSet, gableBrickType: brickType, gableRepeat: 1, gutterEdge: downpipe ? 1 : null, mats
    });
    g.add(roof);
    if (downpipe) {
      const t = downpipe === 'left' ? .025 : .975;
      const pipe = createDownpipe(h-.1, mats, .17);
      pipe.position.set(pFL[0]+(pFR[0]-pFL[0])*t, 0, pFL[1]+(pFR[1]-pFL[1])*t+.08);
      g.add(pipe);
    }
  } else {
    let body;
    if (jackman) {
      body = buildJackmanBody(w, h, d, mats.creamRender);
    } else if (isRender) {
      body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.creamRender);
      body.castShadow = true;
      body.receiveShadow = true;
    } else {
      body = createBrickBox(w, h, d, mats, brickType);
    }
    body.position.y = h / 2;
    body.userData.isSquareCollider = !jackman;
    g.add(body);

    const roof = createGableRoof({
      width: d, length: w, pitchHeight: pitchH,
      mats, roofSet, gableBrickType: brickType
    });
    if (jackman) trimJackmanEaves(roof, w);
    roof.rotation.y = Math.PI / 2;
    roof.position.y = h;
    g.add(roof);
    if (downpipe) {
      addIronGutter(g, mats, [-w/2, h-.02, d/2+.33], [w/2, h-.02, d/2+.33]);
      const pipe = createDownpipe(h-.02, mats, .24);
      pipe.position.set((downpipe === 'left' ? -1 : 1)*(w/2-.12), 0, d/2+.09);
      g.add(pipe);
    }
  }

  const chim = createChimneyStack({ w: 0.85, d: 0.65, h: 1.85, pots: 2, mats });
  chim.position.set(jackman ? w/2-.55 : w * 0.25, h + pitchH * 0.68, 0);
  g.add(chim);

  const bays = Math.max(2, Math.floor(w / 3.1));
  if (jackman) addJackmanFront(g, w, d, h, mats);
  const regularBays = jackman ? bays / 2 : bays;
  for (let i = 0; i < regularBays; i++) {
    const wx = -w / 2 + ((i + 0.5) / bays) * w;
    const uw = createWindow({ w: 1.15, h: 1.42, style: 'sash', mats });
    uw.position.set(wx, h - 1.45, d / 2 + 0.02);
    g.add(uw);

    if (i === 0) {
      const door = createDoor({ w: 1.05, h: 2.15, mats, doorMat: mats.woodGreen, hasStep });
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
    const awning = new THREE.Mesh(new THREE.BoxGeometry(jackman ? 3.26 : w * 0.62, 0.09, 1.45), mats.awningStripe);
    awning.rotation.x = 0.42;
    awning.position.set(jackman ? -w/8 : w * 0.12, 2.55, d / 2 + 0.68);
    awning.castShadow = true;
    g.add(awning);
  }

  setShadow(g, true, true);
  return g;
}

// Helper to build a terrain-conforming subdivided 3D polygon from OS map pixel vertices
function buildMapPolygonMesh(ptsPx, material, yOffset = 0, maxEdge = 3.5, extraYFn = null) {
  const shape = new THREE.Shape();
  ptsPx.forEach(([px, py], idx) => {
    const w = mapToWorld(px, py);
    if (idx === 0) shape.moveTo(w.x, -w.z);
    else shape.lineTo(w.x, -w.z);
  });
  shape.closePath();
  const geo = subdivideAndDrapeShapeGeo(
    shape,
    (wx, wz) => getTerrainHeight(wx, wz) + yOffset + (extraYFn ? extraYFn(wx, wz) : 0),
    maxEdge,
    1.0
  );
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

// Builds the entire Market Square Ground, Malthouse (443), surrounding historic buildings, roads, gardens, gas lamps & Chiltern trees!
export function buildMalthouseAndSquare(mats, colliders) {
  const root = new THREE.Group();
  root.name = 'MarketSquareAndMalthouse';
  const lights = [];

  // 1. Real 1m Environment Agency LiDAR Terrain, Road Network, Burgage Gardens & Sidewalks
  // Cleanly separated vertical strata + polygonOffset draped onto true Princes Risborough topography!
  // Outer Chiltern countryside meadow base
  const meadowBaseMat = new THREE.MeshStandardMaterial({ color: '#4b5e39', roughness: 0.96 });
  meadowBaseMat.defines.SITE_GRASS = 1;
  // Keep the measured 4 m pitch. Continue the perimeter below the horizon
  // so an orbit never exposes the cut edge of the heightfield.
  const meadowGeo = createTerrainPlaneGeometry(400, 400, 100, 100, (wx, wz) => getTerrainHeight(wx, wz) - .14);
  const pos = meadowGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    if (Math.abs(x) > 196) pos.setX(i, Math.sign(x) * 900);
    if (Math.abs(z) > 196) pos.setZ(i, Math.sign(z) * 900);
  }
  meadowGeo.computeVertexNormals();
  const meadowBase = new THREE.Mesh(meadowGeo, meadowBaseMat);
  meadowBase.receiveShadow = true;
  root.add(meadowBase);

  // Warm compacted earth/yard apron under built-up town plots so narrow alleys never show raw grass
  const townYardMat = mats.makeTiledMat(mats.sets.marketGround, 26, 20, 0.94, 0.025).clone();
  townYardMat.defines.SITE_APRON = 1;
  townYardMat.polygonOffset = true;
  townYardMat.polygonOffsetFactor = -1;
  townYardMat.polygonOffsetUnits = -1;
  const townGeo = createTerrainPlaneGeometry(210, 145, 72, 52, (wx, wz) => getTerrainHeight(wx, wz) - 0.08, 16, -4);
  const townBase = new THREE.Mesh(townGeo, townYardMat);
  townBase.position.set(16, 0, -4);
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
    gMat.defines.SITE_GRASS = 1;
    root.add(buildMapPolygonMesh(gp.pts, gMat, -0.035));
  }

  // Road polygons (mainRoads & backLane) are built right after PAVEMENT_RIBBONS below so their
  // smooth parabolic camber and 40cm roadside gutter bed depression align seamlessly to every kerb!

  // Low brick boundary walls dividing the long High Street burgage gardens (439, 436, 434) —
  // aligned to the 1897 OS plot lines and stopping cleanly at the SW edge of Back Lane (never crossing the lane!)
  const burgageWalls = HIGH_STREET_GARDEN_WALLS.flatMap(line =>
    line.slice(1).map((end, i) => [...line[i], ...end]));
  for (const [x0, z0, x1, z1] of burgageWalls) {
    const p0 = { x: x0, z: z0 };
    const p1 = { x: x1, z: z1 };
    const totalLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const ang = Math.atan2(-(p1.z - p0.z), p1.x - p0.x);
    const segs = Math.ceil(totalLen / 5.0);
    const segLen = totalLen / segs;
    for (let s = 0; s < segs; s++) {
      const t = (s + 0.5) / segs;
      const mx = p0.x + (p1.x - p0.x) * t;
      const mz = p0.z + (p1.z - p0.z) * t;
      const my = getTerrainHeight(mx, mz);
      const wall = createBrickBox(segLen + 0.06, 2.05, 0.34, mats, 'brickWarm');
      wall.position.set(mx, my + 0.525, mz);
      wall.rotation.y = ang;
      wall.userData.isSquareCollider = true;
      root.add(wall);
    }
  }

  // Raised cobbled pavements with a separate dressed stone kerb.
  const buildCircularFilletedPolyline = (pts, radii = [], kerbs, stepLen = 0.42) => {
    const out = [];
    const n = pts.length;
    if (n < 2) return pts;
    out.push(pts[0]);
    for (let i = 1; i < n - 1; i++) {
      const prev = pts[i - 1], curr = pts[i], next = pts[i + 1];
      // Surveyed pairs already describe the bend. Retain the actual points
      // so their matching kerb coordinates survive subdivision.
      if (kerbs?.has(curr)) { out.push(curr); continue; }
      const v1x = prev[0] - curr[0], v1z = prev[1] - curr[1];
      const v2x = next[0] - curr[0], v2z = next[1] - curr[1];
      const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
      if (l1 < 0.05 || l2 < 0.05) { out.push(curr); continue; }
      const u1x = v1x / l1, u1z = v1z / l1;
      const u2x = v2x / l2, u2z = v2z / l2;
      const dot = Math.max(-0.9999, Math.min(0.9999, u1x * u2x + u1z * u2z));
      const ang = Math.acos(dot);
      if (Math.PI - ang < 0.02) { out.push(curr); continue; }
      const halfAng = ang / 2;
      const reqR = radii[i - 1] ?? 3.0;
      const maxTrim = Math.min(l1, l2) * 0.46;
      const trim = Math.min(reqR / Math.tan(halfAng), maxTrim);
      const R = trim * Math.tan(halfAng);
      const pStart = [curr[0] + u1x * trim, curr[1] + u1z * trim];
      const pEnd = [curr[0] + u2x * trim, curr[1] + u2z * trim];
      let bx = u1x + u2x, bz = u1z + u2z;
      const bl = Math.hypot(bx, bz) || 1;
      bx /= bl; bz /= bl;
      const centerDist = R / Math.sin(halfAng);
      const cx = curr[0] + bx * centerDist, cz = curr[1] + bz * centerDist;
      const a0 = Math.atan2(pStart[1] - cz, pStart[0] - cx);
      const a1 = Math.atan2(pEnd[1] - cz, pEnd[0] - cx);
      let da = a1 - a0;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const segs = Math.max(5, Math.ceil((Math.abs(da) * R) / stepLen));
      for (let s = 0; s <= segs; s++) {
        const a = a0 + (s / segs) * da;
        out.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]);
      }
    }
    out.push(pts[n - 1]);
    const dense = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const a = dense[dense.length - 1], b = out[i];
      const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (dist < 0.05) continue;
      const steps = Math.max(1, Math.ceil(dist / 1.0));
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        dense.push(k === steps ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return dense;
  };

  // A repeat covers 14 rows on the fallback map, or 8 on the scan at 1.75x.
  const pavementRepeat = 14 * 0.16;
  const gutterRepeat = 1.28; // smaller granite/flint stone setts (~9-10cm) laid cleanly along the 40cm dished gutter!
  // Fade to the actual terrain below the street. Use one longitudinal
  // coordinate for the road crown, gutter, kerb faces and paving.
  function fadeHighStreet(mesh) {
    const pos = mesh.geometry.attributes.position;
    const colors = new Uint8Array(pos.count * 4).fill(255);
    for (let i = 0; i < pos.count; i++) {
      const remaining = highStreetLength - highStreetRun(pos.getX(i), pos.getZ(i));
      // Longwick Road and Aylesbury Road run off the map in the same way.
      const north = THREE.MathUtils.smoothstep(pos.getZ(i), -179, -162);
      colors[i*4 + 3] = Math.round(255 * north * THREE.MathUtils.smoothstep(remaining, 0, 35));
    }
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4, true));
    // MeshStandardMaterial.clone resets custom shader defines, including
    // the granite strip, loose-stone margins and individual door crossings.
    const source = mesh.material;
    mesh.material = source.clone();
    mesh.material.defines = { ...source.defines };
    mesh.material.vertexColors = true;
    // Keep these surfaces in the opaque pass. The post-rain reflection
    // pass needs output alpha for wetness, so fade coverage before shading.
    mesh.material.alphaHash = true;
  }
  const allKerbSegs = [];
  const createCurvedPavementRibbon = (ribbon) => {
    const H_curb = 0.10;
    const kerbWidth = 0.18;
    const backPts = buildCircularFilletedPolyline(ribbon.pts, ribbon.radii, ribbon.kerbs);
    const crossings = (ribbon.crossings || []).map(({site, offset, width}) => {
      const c = Math.cos(site.rotY), s = Math.sin(site.rotY);
      const x = site.x + c*offset + s*site.d/2;
      const z = site.z - s*offset + c*site.d/2;
      // Leave clearance beyond the jambs, then ease up over a metre on either side.
      const half = width/2 + .15;
      return { x, z, half, distance: ([px,pz]) => Math.abs((px-x)*c - (pz-z)*s) };
    });
    // The usual metre spacing is too coarse for the sloping kerb stones.
    // Subdivide only the straight sections beside the carriage entrances.
    for (const {x,z,half} of crossings) {
      for (let i=backPts.length-1; i>0; i--) {
        const [ax,az] = backPts[i-1], [bx,bz] = backPts[i];
        if (Math.hypot(ax-x,az-z) > half+3) continue;
        const count = Math.ceil(Math.hypot(bx-ax,bz-az)/.15);
        for (let k=count-1; k>0; k--) {
          backPts.splice(i,0,[ax+(bx-ax)*k/count, az+(bz-az)*k/count]);
        }
      }
    }
    const curbPts = [];
    const widthsHere = [];
    const arcS = [0];
    for (let i = 1; i < backPts.length; i++) {
      arcS.push(arcS[i - 1] + Math.hypot(backPts[i][0] - backPts[i - 1][0], backPts[i][1] - backPts[i - 1][1]));
    }

    // Optional smooth per-control-point width interpolation along arc length
    let ctrlS = null;
    if (ribbon.widths && ribbon.widths.length === ribbon.pts.length) {
      ctrlS = [0];
      for (let k = 1; k < ribbon.pts.length; k++) {
        ctrlS.push(ctrlS[k - 1] + Math.hypot(ribbon.pts[k][0] - ribbon.pts[k - 1][0], ribbon.pts[k][1] - ribbon.pts[k - 1][1]));
      }
    }
    const totalArc = arcS[arcS.length - 1] || 1;
    const totalCtrl = ctrlS ? (ctrlS[ctrlS.length - 1] || 1) : 1;
    const getWidthAt = (s) => {
      if (!ctrlS) return ribbon.width;
      const sc = (s / totalArc) * totalCtrl;
      for (let k = 0; k < ctrlS.length - 1; k++) {
        if (sc <= ctrlS[k + 1] || k === ctrlS.length - 2) {
          const span = ctrlS[k + 1] - ctrlS[k] || 1;
          const t = Math.max(0, Math.min(1, (sc - ctrlS[k]) / span));
          return ribbon.widths[k] * (1 - t) + ribbon.widths[k + 1] * t;
        }
      }
      return ribbon.width;
    };

    const pointAt = s => {
      if (s <= 0) return backPts[0];
      const i = arcS.findIndex(d => d > s);
      if (i < 0) return backPts[backPts.length - 1];
      const t = (s - arcS[i - 1]) / (arcS[i] - arcS[i - 1]);
      return backPts[i - 1].map((v, k) => v + (backPts[i][k] - v) * t);
    };

    // Start each quarter turn one pavement width from the end. Insert the
    // tangent point between samples so the radius is independent of mesh density.
    const insertTangent = s => {
      const i = arcS.findIndex(d => d >= s);
      if (arcS[i] - s < 0.01) return i;
      if (s - arcS[i - 1] < 0.01) return i - 1;
      backPts.splice(i, 0, pointAt(s));
      arcS.splice(i, 0, s);
      return i;
    };
    const startRet = ribbon.startReturn ?? getWidthAt(0);
    const endRet = ribbon.endReturn ?? getWidthAt(totalArc);
    const first = insertTangent(Math.min(startRet, totalArc * 0.4));
    const last = insertTangent(totalArc - Math.min(endRet, totalArc * 0.4));
    const n = backPts.length;

    // Average the tangent over a width-dependent span so the kerb doesn't
    // double back on tight inside bends. Keep the frontage points fixed.
    const curbS = [0];
    for (let i = 0; i < n; i++) {
      const wHere = getWidthAt(arcS[i]);
      const span = 0.62 * wHere;
      const pPrev = pointAt(arcS[i] - span);
      const pNext = pointAt(arcS[i] + span);
      const tx = pNext[0] - pPrev[0], tz = pNext[1] - pPrev[1];
      const tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      const [bx, bz] = backPts[i];
      const kerb = ribbon.kerbs?.get(backPts[i]) ?? [bx + nx * wHere, bz + nz * wHere];
      widthsHere.push(Math.hypot(kerb[0] - bx, kerb[1] - bz));
      curbPts.push(kerb);
      if (i > 0) {
        const [x, z] = curbPts[i];
        curbS.push(curbS[i - 1] + Math.hypot(x - curbPts[i - 1][0], z - curbPts[i - 1][1]));
      }
    }

    const group = new THREE.Group();

    // Continuous fall away from the buildings towards the road.
    const backY = backPts.map(([x, z]) => getTerrainHeight(x, z));
    const curbY = curbPts.map(([x, z]) => getTerrainHeight(x, z));
    const curbTopY = [];
    const backTopY = [];
    for (let i = 0; i < n; i++) {
      const slopeDrop = Math.max(0.055, Math.min(0.11, widthsHere[i] * 0.032));
      const cTop = curbY[i] + H_curb;
      const bTop = Math.max(backY[i] + H_curb + slopeDrop, cTop + slopeDrop);
      // Keep the frontage height fixed. The paving and bevel share the
      // lowered outer edge, meeting the existing gutter without a step.
      let height = cTop;
      for (const {x,z,half,distance} of crossings) {
        const [px,pz] = curbPts[i];
        if (Math.hypot(px-x,pz-z) > widthsHere[i]+half+2) continue;
        const blend = THREE.MathUtils.smoothstep(distance(curbPts[i]),half,half+1);
        height = Math.min(height, curbY[i] + THREE.MathUtils.lerp(.004,H_curb,blend));
      }
      curbTopY.push(height);
      backTopY.push(bTop);
    }

    // The wall and street edges define the two axes, including their heights,
    // so the return follows the existing crossfall back to the frontage.
    const backs = backPts.map(([x, z], i) => new THREE.Vector3(x, backTopY[i], z));
    const rows = [];
    const addRow = (i, end = i, angle = 0) => {
      const back = backs[i];
      const across = Math.cos(angle), along = Math.sin(angle);
      // Continue the taper of the adjoining kerb through the curve.
      const width = THREE.MathUtils.lerp(widthsHere[i], widthsHere[end], along);
      const outer = new THREE.Vector3(curbPts[i][0], curbTopY[i], curbPts[i][1]);
      outer.lerp(back, 1 - across * width / widthsHere[i]);
      outer.addScaledVector(backs[end].clone().sub(back), along);
      const radius = Math.hypot(outer.x - back.x, outer.z - back.z);
      const prev = rows[rows.length - 1];
      const run = prev ? prev.run + Math.hypot(outer.x - prev.outer.x, outer.z - prev.outer.z) : 0;
      rows.push({ i, back, outer, radius, run, width, across, advance: along * (arcS[end] - arcS[i]), indices: [] });
    };
    const addReturn = (i, end) => {
      const steps = Math.max(20, Math.ceil(widthsHere[i] * Math.PI / 2 / 0.16));
      for (let k = 1; k <= steps; k++) {
        const turn = end === 0 ? steps + 1 - k : k;
        addRow(i, end, turn * Math.PI / (2 * steps));
      }
    };
    if (first > 0) addReturn(first, 0);
    const firstStraight = rows.length;
    for (let i = first; i <= last; i++) addRow(i);
    const lastStraight = rows.length - 1;
    if (last < n - 1) addReturn(last, n - 1);
    // Anchor the joints to the original straight run, then continue them
    // around both curves by the distance travelled along the outer edge.
    const startOffset = rows[firstStraight].run - curbS[first];
    for (const row of rows) row.run -= startOffset;

    const skirtDrop = 0.28;
    const profile = (row, inset, drop = 0) => {
      const p = row.outer.clone().lerp(row.back, inset / row.radius);
      return [p.x, p.y - drop, p.z];
    };

    const topPos = [];
    const topUvs = [];
    const topIdx = [];
    // Keep the Market Square loose-stone margins registered to the old
    // start of the west terrace even as the pavement grows down High Street.
    const runOrigin = ribbon.runOriginIdx != null
      ? ctrlS[ribbon.runOriginIdx]
      : (ribbon.name === 'HighStW_to_SouthSquare_to_TownFarm' ? ctrlS[1] : 0);
    const strips = Math.ceil((Math.max(...widthsHere) - kerbWidth) / 0.45);
    for (let k = 0; k < rows.length; k++) {
      const row = rows[k], prev = rows[k - 1];
      const { i, radius, across, advance, indices } = row;
      for (let j = 0; j <= strips; j++) {
        // All the spokes of a return share one centre vertex.
        if (j === 0 && prev?.i === i) {
          indices.push(prev.indices[0]);
          continue;
        }
        const t = j / strips;
        const r = (radius - kerbWidth) * t;
        // Project onto the uncut path to keep the setts at their normal
        // size as the curved kerb cuts across the rows.
        const s = (arcS[i] + curbS[i]) * 0.5 - runOrigin + advance * r / radius;
        const d = THREE.MathUtils.lerp(widthsHere[i], row.width * (1 - across), r / radius) - kerbWidth;
        const stagger = 0.057 * Math.sin(0.86 * s + 2.48 * d) + 0.031 * Math.sin(1.49 * s - 1.62 * d);
        const drift = 0.018 * Math.sin(1.85 * s + 0.71 * d) * Math.min(1, d);
        const drop = 0.007 * across * Math.sin(Math.PI * t) * (1 + 0.6 * Math.sin(s * 1.72));
        indices.push(topPos.length / 3);
        topPos.push(...profile(row, radius - r, drop));
        topUvs.push((s + stagger) / pavementRepeat, (drift - d) / pavementRepeat);
        if (prev && j > 0) {
          const a = prev.indices[j - 1], b = indices[j - 1];
          topIdx.push(a, prev.indices[j], indices[j]);
          if (a !== b) topIdx.push(a, indices[j], b);
        }
      }
    }
    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
    topGeo.setIndex(topIdx);
    topGeo.computeVertexNormals();
    let paving = mats.pavementRibbon;
    if (ribbon.name === 'HighStW_to_SouthSquare_to_TownFarm') {
      // Retain the unscaled path coordinates through changes in scan quality.
      paving = paving.clone();
      paving.name = 'Market Square and Town Farm setts and loose stone';
      paving.defines.USE_UV = 1;
      paving.defines.SITE_MARKET_WALK = pavementRepeat.toFixed(3);
      // Project onto each frontage so paths stay perpendicular to the doors
      // even through the bend between High Street and Market Square.
      const frontage = label => SQUARE_BUILDINGS.southAndChurchEnd.find(b => b.label === label);
      const axis = (b, offset = 0) => {
        const x = Math.cos(b.rotY), z = -Math.sin(b.rotY);
        return `vec3(${x}, ${z}, ${-b.x * x - b.z * z - offset})`;
      };
      const shop = frontage('544'), terrace = frontage('555'), farm = frontage('TownFarm');
      paving.defines.SHOP_AXIS = axis(shop);
      paving.defines.SHOP_DOORS = `vec3(${shop.doorXs.join(', ')})`;
      // Granite sett crossings straight to all three High Street West residential doorways (-4.58, +2.45, +8.46)
      paving.defines.TERRACE_AXIS = axis(terrace);
      paving.defines.TERRACE_DOORS = 'vec3(-4.58, 2.45, 8.46)';
      paving.defines.FARM_AXIS = axis(farm);
      paving.defines.FARM_WIDTH = farm.w;
      paving.defines.FARM_DOOR = farm.doorX;
      paving.defines.FARM_STEP = farm.stepWidth;
      paving.defines.FARM_PAVING = `vec2(${ribbon.widths.at(-2) - kerbWidth}, ${ribbon.widths.at(-1) - kerbWidth})`;
    }
    const topMesh = new THREE.Mesh(topGeo, paving);
    topMesh.receiveShadow = true;
    group.add(topMesh);

    // Optional flush cobbled inside-corner pocket fills (closes any concave wall-corner triangle behind a wide kerb fillet!)
    if (ribbon.insideCornerFills) {
      for (const corner of ribbon.insideCornerFills) {
        const [cx, cz] = corner.pt;
        const maxR = corner.radius ?? 3.2;
        const arcIdxs = [];
        for (let i = first; i <= last; i++) {
          if (Math.hypot(backs[i].x - cx, backs[i].z - cz) <= maxR) arcIdxs.push(i);
        }
        if (arcIdxs.length >= 2) {
          // Gently slope up from the fillet arc's exact backTopY into the building corner vertex!
          const avgArcY = arcIdxs.reduce((acc, idx) => acc + backs[idx].y, 0) / arcIdxs.length;
          const cornerY = Math.max(getTerrainHeight(cx, cz) + H_curb + 0.08, avgArcY + 0.025);
          const fPos = [cx, cornerY, cz];
          const fUvs = [cx / pavementRepeat, cz / pavementRepeat];
          const fIdx = [];
          for (let k = 0; k < arcIdxs.length; k++) {
            const p = backs[arcIdxs[k]];
            fPos.push(p.x, p.y, p.z);
            fUvs.push(p.x / pavementRepeat, p.z / pavementRepeat);
            if (k > 0) {
              // Ensure upward (+Y) normal for triangle (0, k, k+1)
              const a = backs[arcIdxs[k - 1]], b = backs[arcIdxs[k]];
              const crossY = (a.z - cz) * (b.x - cx) - (a.x - cx) * (b.z - cz);
              if (crossY >= 0) fIdx.push(0, k, k + 1);
              else fIdx.push(0, k + 1, k);
            }
          }
          const fillGeo = new THREE.BufferGeometry();
          fillGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
          fillGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUvs, 2));
          fillGeo.setIndex(fIdx);
          fillGeo.computeVertexNormals();
          const fillMesh = new THREE.Mesh(fillGeo, mats.pavementRibbon);
          fillMesh.receiveShadow = true;
          group.add(fillMesh);
        }
      }
    }

    // The kerb shares the last row's edge. Small bevels catch glancing light
    // on the lip, with a continuous texture from the crown to the road.
    const kerbProfile = [
      [kerbWidth, 0], [kerbWidth - 0.009, -0.003],
      [0.018, 0], [0.005, 0.005], [0, 0.017]
    ];
    const sections = rows.map(row => kerbProfile.map(([inset, drop]) => profile(row, inset, drop)));
    const sidePos = [];
    const sideUvs = [];
    const sideIdx = [];
    const addQuad = (p0, p1, p2, p3, u0, u1, v0, v1, v2 = v1) => {
      const v = sidePos.length / 3;
      sidePos.push(...p0, ...p1, ...p2, ...p3);
      sideUvs.push(u0, v0, u0, v1, u1, v2, u1, v0);
      sideIdx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    };
    const below = ([x, , z]) => [x, getTerrainHeight(x, z) - skirtDrop, z];
    const addFace = (a, b, u0, u1, v = kerbWidth) => {
      const baseA = below(a), baseB = below(b);
      addQuad(a, baseA, baseB, b, u0, u1, v, v + a[1] - baseA[1], v + b[1] - baseB[1]);
    };

    // Carry the bevel, dressed face and block joints all the way round.
    const face = kerbProfile.length - 1;
    for (let j = 0; j < rows.length - 1; j++) {
      const a = sections[j], b = sections[j + 1];
      const u0 = rows[j].run, u1 = rows[j + 1].run;
      for (let k = 1; k < kerbProfile.length; k++) {
        const [inset0, drop0] = kerbProfile[k - 1], [inset1, drop1] = kerbProfile[k];
        addQuad(a[k - 1], a[k], b[k], b[k - 1], u0, u1,
          kerbWidth - inset0 + drop0, kerbWidth - inset1 + drop1);
      }
      addFace(a[face], b[face], u0, u1, kerbWidth + kerbProfile[face][1]);
    }

    // Follow the last radial section at each end to close the building-side
    // skirt flush with the bevel where the return reaches the wall.
    for (let i = first; i < last; i++) {
      addFace(backs[i + 1].toArray(), backs[i].toArray(), arcS[i + 1], arcS[i]);
    }
    for (const j of [0, rows.length - 1]) {
      const edge = rows[j].indices.map(id => topPos.slice(id * 3, id * 3 + 3));
      edge.push(...sections[j].slice(1));
      if (j > 0) edge.reverse();
      let u = j === 0 ? arcS[first] : totalArc;
      for (let k = 1; k < edge.length; k++) {
        const a = edge[k - 1], b = edge[k];
        const length = Math.hypot(a[0] - b[0], a[2] - b[2]);
        addFace(a, b, u, u - length);
        u -= length;
      }
    }

    const sideGeo = new THREE.BufferGeometry();
    sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
    sideGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sideUvs, 2));
    sideGeo.setIndex(sideIdx);
    sideGeo.computeVertexNormals();
    const sideMesh = new THREE.Mesh(sideGeo, mats.pavementKerb);
    sideMesh.castShadow = true;
    sideMesh.receiveShadow = true;
    group.add(sideMesh);

    // 40cm wide small-stone-sett roadside gutter with true recessed shallow concave dish profile for rain run-off!
    // Outer edge (s = 0.40m) sits at 0.000m — 100% FLUSH with the cambered road surface (which starts right at s = 0.40m!).
    const outerGutterPts = [];
    const jStart = ribbon.skipStartGutter ? firstStraight : 0;
    const jEnd = ribbon.skipEndGutter ? lastStraight : rows.length - 1;
    let gutterStartNorm = [0, 1];
    let gutterEndNorm = [0, 1];
    {
      const gPos = [];
      const gUvs = [];
      const gIdx = [];
      // Smooth 7-station concave dish across 0.40m width:
      // 0.004m against granite kerb -> -0.024m recessed concave dish invert -> 0.000m FLUSH with road at s = 0.40m!
      const dishProfile = [
        [-0.015,  0.004], // tucked cleanly into the granite kerb face (9.6cm below 10cm kerb top)
        [ 0.060, -0.010], // inner concave shoulder
        [ 0.140, -0.020], // inner dish curve
        [ 0.200, -0.024], // center invert of 40cm recessed shallow dish (2.4cm deep channel, 12.4cm below kerb top!)
        [ 0.260, -0.020], // outer dish curve
        [ 0.340, -0.010], // outer concave shoulder
        [ 0.400,  0.000]  // outer edge of gutter cobbles — 100% FLUSH with the road surface!
      ];
      const nDish = dishProfile.length;
      const rowNorms = [];
      for (let j = 0; j < rows.length; j++) {
        const pPrev = rows[Math.max(jStart, j - 1)].outer;
        const pNext = rows[Math.min(jEnd, j + 1)].outer;
        const tx = pNext.x - pPrev.x, tz = pNext.z - pPrev.z;
        const tl = Math.hypot(tx, tz) || 1;
        rowNorms.push([-tz / tl, tx / tl]);
      }
      gutterStartNorm = rowNorms[jStart];
      gutterEndNorm = rowNorms[jEnd];

      // Record kerb segments (with outward road normal) so mainRoads camber rises cleanly from s = 0.40m!
      for (let j = jStart; j < jEnd; j++) {
        const a = rows[j].outer, b = rows[j + 1].outer;
        const dx = b.x - a.x, dz = b.z - a.z;
        const l = Math.hypot(dx, dz);
        if (l < 0.02) continue;
        allKerbSegs.push({
          ax: a.x, az: a.z, bx: b.x, bz: b.z,
          nx: -dz / l, nz: dx / l,
          endFade: Math.min(1, Math.max(rows[j].across, rows[j + 1].across) / 0.25)
        });
      }

      // Build smooth concave dish surface & record exact s = 0.40m outer edge for the flush road polygon!
      for (let j = jStart; j <= jEnd; j++) {
        const row = rows[j];
        const [nx, nz] = rowNorms[j];
        const fade = (ribbon.skipStartGutter && j === jStart) || (ribbon.skipEndGutter && j === jEnd)
          ? 1.0
          : Math.min(1, row.across / 0.25); // tapers dish cleanly as kerb return meets building wall
        const u = row.run / gutterRepeat;
        for (let k = 0; k < nDish; k++) {
          const [sRaw, dyRaw] = dishProfile[k];
          const s = sRaw * (0.25 + 0.75 * fade);
          const wx = row.outer.x + nx * s;
          const wz = row.outer.z + nz * s;
          const wy = getTerrainHeight(wx, wz) + dyRaw * fade;
          gPos.push(wx, wy, wz);
          // Center v = 0 right along the dish invert (s = 0.20m)
          gUvs.push(u, (sRaw - 0.20) / gutterRepeat);
          if (k === nDish - 1) outerGutterPts.push([wx, wz]);
        }
        if (j > jStart) {
          const base0 = (j - jStart - 1) * nDish;
          const base1 = (j - jStart) * nDish;
          for (let k = 0; k < nDish - 1; k++) {
            const a0 = base0 + k, a1 = base0 + k + 1;
            const b0 = base1 + k, b1 = base1 + k + 1;
            gIdx.push(a0, a1, b1, a0, b1, b0);
          }
        }
      }

      // Tiny hidden 3cm under-lip tab tucked strictly beneath the flush road edge (prevents any 1px raster seam!)
      const skirtStart = gPos.length / 3;
      for (let j = jStart; j <= jEnd; j++) {
        const row = rows[j];
        const [nx, nz] = rowNorms[j];
        const fade = (ribbon.skipStartGutter && j === jStart) || (ribbon.skipEndGutter && j === jEnd)
          ? 1.0
          : Math.min(1, row.across / 0.25);
        const u = row.run / gutterRepeat;
        const sTop = 0.400 * (0.25 + 0.75 * fade);
        const sBot = 0.435 * (0.25 + 0.75 * fade);
        const x0 = row.outer.x + nx * sTop, z0 = row.outer.z + nz * sTop;
        const x1 = row.outer.x + nx * sBot, z1 = row.outer.z + nz * sBot;
        gPos.push(x0, getTerrainHeight(x0, z0), z0);
        gUvs.push(u, 0.20 / gutterRepeat);
        gPos.push(x1, getTerrainHeight(x1, z1) - 0.008, z1);
        gUvs.push(u, 0.23 / gutterRepeat);
        if (j > jStart) {
          const a0 = skirtStart + (j - jStart - 1) * 2, a1 = a0 + 1;
          const b0 = skirtStart + (j - jStart) * 2, b1 = b0 + 1;
          gIdx.push(a0, a1, b1, a0, b1, b0);
        }
      }

      const gutterGeo = new THREE.BufferGeometry();
      gutterGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
      gutterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUvs, 2));
      gutterGeo.setIndex(gIdx);
      gutterGeo.computeVertexNormals();
      const gutterMesh = new THREE.Mesh(gutterGeo, mats.roadGutter);
      gutterMesh.receiveShadow = true;
      group.add(gutterMesh);
    }

    group.userData.outerGutterPts = outerGutterPts;
    group.userData.gutterStartRow = rows[jStart];
    group.userData.gutterEndRow = rows[jEnd];
    group.userData.gutterStartNorm = gutterStartNorm;
    group.userData.gutterEndNorm = gutterEndNorm;
    return group;
  };

  const gutterByRibbon = new Map();
  const ribbonGroups = new Map();
  for (const ribbon of PAVEMENT_RIBBONS) {
    const ribGroup = createCurvedPavementRibbon(ribbon);
    if (ribbon.startReturn === 0 || ribbon.endReturn === 0) {
      ribGroup.children.forEach(fadeHighStreet);
    }
    gutterByRibbon.set(ribbon.name, ribGroup.userData.outerGutterPts);
    ribbonGroups.set(ribbon.name, ribGroup);
    root.add(ribGroup);
  }

  // Town Farm Cart Entrance: continuous flush 40cm stone-sett gutter bridge across the entrance mouth +
  // lowered cobbled cartway apron running smoothly from road/gutter level right through the Town Farm gates!
  const townFarmGutterOuterPts = [];
  {
    const tfRib = ribbonGroups.get('HighStW_to_SouthSquare_to_TownFarm');
    const ceRib = ribbonGroups.get('ChurchStS_Cottages_to_VineHouse');
    if (tfRib && ceRib) {
      const aRow = tfRib.userData.gutterEndRow;
      const bRow = ceRib.userData.gutterStartRow;
      const aNorm = tfRib.userData.gutterEndNorm;
      const bNorm = ceRib.userData.gutterStartNorm;

      // 1. Continuous 40cm dished stone-sett gutter bridge across the ~3.5m Town Farm entrance mouth (no kerb!)
      const dishProfile = [
        [-0.015,  0.004],
        [ 0.060, -0.010],
        [ 0.140, -0.020],
        [ 0.200, -0.024],
        [ 0.260, -0.020],
        [ 0.340, -0.010],
        [ 0.400,  0.000]
      ];
      const nDish = dishProfile.length;
      const steps = 8;
      const gPos = [];
      const gUvs = [];
      const gIdx = [];
      const spanLen = Math.hypot(bRow.outer.x - aRow.outer.x, bRow.outer.z - aRow.outer.z);
      const bridgeInnerPts = [];

      for (let sIdx = 0; sIdx <= steps; sIdx++) {
        const t = sIdx / steps;
        const ox = aRow.outer.x + (bRow.outer.x - aRow.outer.x) * t;
        const oz = aRow.outer.z + (bRow.outer.z - aRow.outer.z) * t;
        let nx = aNorm[0] + (bNorm[0] - aNorm[0]) * t;
        let nz = aNorm[1] + (bNorm[1] - aNorm[1]) * t;
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl; nz /= nl;
        const u = (aRow.run + spanLen * t) / gutterRepeat;
        bridgeInnerPts.push([ox, oz]);

        for (let k = 0; k < nDish; k++) {
          const [sRaw, dyRaw] = dishProfile[k];
          const wx = ox + nx * sRaw;
          const wz = oz + nz * sRaw;
          const wy = getTerrainHeight(wx, wz) + dyRaw;
          gPos.push(wx, wy, wz);
          gUvs.push(u, (sRaw - 0.20) / gutterRepeat);
          if (k === nDish - 1) townFarmGutterOuterPts.push([wx, wz]);
        }
        if (sIdx > 0) {
          const base0 = (sIdx - 1) * nDish;
          const base1 = sIdx * nDish;
          for (let k = 0; k < nDish - 1; k++) {
            const a0 = base0 + k, a1 = base0 + k + 1;
            const b0 = base1 + k, b1 = base1 + k + 1;
            gIdx.push(a0, a1, b1, a0, b1, b0);
          }
          const prev = bridgeInnerPts[sIdx - 1];
          const dx = ox - prev[0], dz = oz - prev[1];
          const dl = Math.hypot(dx, dz) || 1;
          allKerbSegs.push({
            ax: prev[0], az: prev[1], bx: ox, bz: oz,
            nx: -dz / dl, nz: dx / dl, endFade: 1.0
          });
        }
      }

      // 3cm under-lip tab tucked beneath the flush road edge
      const skirtStart = gPos.length / 3;
      for (let sIdx = 0; sIdx <= steps; sIdx++) {
        const t = sIdx / steps;
        const ox = aRow.outer.x + (bRow.outer.x - aRow.outer.x) * t;
        const oz = aRow.outer.z + (bRow.outer.z - aRow.outer.z) * t;
        let nx = aNorm[0] + (bNorm[0] - aNorm[0]) * t;
        let nz = aNorm[1] + (bNorm[1] - aNorm[1]) * t;
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl; nz /= nl;
        const u = (aRow.run + spanLen * t) / gutterRepeat;
        const x0 = ox + nx * 0.400, z0 = oz + nz * 0.400;
        const x1 = ox + nx * 0.435, z1 = oz + nz * 0.435;
        gPos.push(x0, getTerrainHeight(x0, z0), z0);
        gUvs.push(u, 0.20 / gutterRepeat);
        gPos.push(x1, getTerrainHeight(x1, z1) - 0.008, z1);
        gUvs.push(u, 0.23 / gutterRepeat);
        if (sIdx > 0) {
          const a0 = skirtStart + (sIdx - 1) * 2, a1 = a0 + 1;
          const b0 = skirtStart + sIdx * 2, b1 = b0 + 1;
          gIdx.push(a0, a1, b1, a0, b1, b0);
        }
      }

      const bridgeGutterGeo = new THREE.BufferGeometry();
      bridgeGutterGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
      bridgeGutterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUvs, 2));
      bridgeGutterGeo.setIndex(gIdx);
      bridgeGutterGeo.computeVertexNormals();
      const bridgeGutterMesh = new THREE.Mesh(bridgeGutterGeo, mats.roadGutter);
      bridgeGutterMesh.receiveShadow = true;
      root.add(bridgeGutterMesh);

      // 2. Lowered, flush cobbled cartway apron running smoothly from the gutter lip between the two
      //    curved kerb returns, right through the Town Farm gates and ~7.5m into Town Farm yard!
      //    Tucks strictly behind the kerb returns beneath the flanking raised pavements so zero gap appears.
      const eastTuck = [aRow.outer.x - aNorm[0] * 0.55 + 0.55, aRow.outer.z - aNorm[1] * 0.55];
      const westTuck = [bRow.outer.x - bNorm[0] * 0.55 - 0.55, bRow.outer.z - bNorm[1] * 0.55];
      const cartwayPts = [
        eastTuck,
        [aRow.outer.x, aRow.outer.z],
        [bRow.outer.x, bRow.outer.z],
        westTuck,
        [-35.40, 28.50], // tucks cleanly behind CE-S east wall / right gatepost
        [-32.25, 36.85], // along CE-S east wall deep into Town Farm yard
        [-29.95, 36.15], // across Town Farm yard behind the twin gates
        [-31.65, 28.05]  // along Town Farm west wall / left gatepost
      ];
      const cartShape = new THREE.Shape(cartwayPts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const mouthMidX = (aRow.outer.x + bRow.outer.x) * 0.5;
      const mouthMidZ = (aRow.outer.z + bRow.outer.z) * 0.5;
      const inNx = -(aNorm[0] + bNorm[0]) * 0.5;
      const inNz = -(aNorm[1] + bNorm[1]) * 0.5;
      const inLen = Math.hypot(inNx, inNz) || 1;
      const cartGeo = subdivideAndDrapeShapeGeo(
        cartShape,
        (wx, wz) => {
          // 100% flush with the gutter inner lip (+0.004m) at the street mouth, rising gently to +0.016m inside the yard
          const depthIn = Math.max(0, ((wx - mouthMidX) * inNx + (wz - mouthMidZ) * inNz) / inLen);
          const lift = 0.004 + Math.min(1, depthIn / 3.5) * 0.012;
          return getTerrainHeight(wx, wz) + lift;
        },
        0.55,
        1 / pavementRepeat
      );
      const cartMat = mats.pavementRibbon.clone();
      cartMat.polygonOffset = true;
      cartMat.polygonOffsetFactor = -2;
      cartMat.polygonOffsetUnits = -2;
      const cartMesh = new THREE.Mesh(cartGeo, cartMat);
      cartMesh.receiveShadow = true;
      root.add(cartMesh);
    }
  }

  const distToSegInfo = (px, pz, seg) => {
    const dx = seg.bx - seg.ax, dz = seg.bz - seg.az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - seg.ax) * dx + (pz - seg.az) * dz) / lenSq));
    const cx = seg.ax + t * dx, cz = seg.az + t * dz;
    const rx = px - cx, rz = pz - cz;
    return { dist: Math.hypot(rx, rz), signedOut: rx * seg.nx + rz * seg.nz };
  };

  // Follow the actual kerb at each post, including pavement bends where
  // the direction differs from that of the nearest building.
  function kerbAngleAt(x, z) {
    let nearest = Infinity, angle = 0;
    for (const seg of allKerbSegs) {
      const { dist } = distToSegInfo(x, z, seg);
      if (dist >= nearest) continue;
      nearest = dist;
      angle = Math.atan2(seg.az - seg.bz, seg.bx - seg.ax);
    }
    return angle;
  }

  // Unpaved Edwardian Country Dirt Roads with subtle parabolic road camber (+9.5cm crown draining cleanly
  // to 0.000m FLUSH with the outer edge of every 40cm dished stone-sett gutter — road stops cleanly at s = 0.40m!).
  {
    // Stitch the exact gutter-flush road perimeter from the 6 outer gutter polylines + uncurbed road stretches!
    const segInter2D = (a, b, c, d) => {
      const rx = b[0] - a[0], rz = b[1] - a[1];
      const sx = d[0] - c[0], sz = d[1] - c[1];
      const den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) return null;
      const qpx = c[0] - a[0], qpz = c[1] - a[1];
      const t = (qpx * sz - qpz * sx) / den;
      const u = (qpx * rz - qpz * rx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return [a[0] + t * rx, a[1] + t * rz];
      return null;
    };

    const rawRoadLoop = [
      ...(gutterByRibbon.get('DukeStW_North_of_Entrance') || []).slice().reverse(),
      [-4.5, -47.5], [-2.8, -44.1], // Duke Street West yard entrance mouth between dukeWest[1] and dukeWest[2]
      ...(gutterByRibbon.get('NW_MarketSq_to_DukeStW') || []).slice().reverse(),
      [-12.5, -8.7], [-22.9, 0.8], [-16.3, 5.9], [-27.3, 16.6],
      ...CHURCH_STREET_EDGE,
      ...CHURCH_STREET_SOUTH,
      ...(gutterByRibbon.get('ChurchStS_Cottages_to_VineHouse') || []).slice().reverse(),
      ...townFarmGutterOuterPts.slice().reverse(),
      ...(gutterByRibbon.get('HighStW_to_SouthSquare_to_TownFarm') || []).slice().reverse(),
      ...(gutterByRibbon.get('LionArchSouth_to_HighStE') || []).slice().reverse(),
      ...(gutterByRibbon.get('DukeStE_to_LionArchNorth') || []).slice().reverse(),
      ...DUKE_STREET_JUNCTION
    ];
    const mainRoadWorldLoop = [rawRoadLoop[0]];
    for (let i = 1; i < rawRoadLoop.length; i++) {
      const prev = mainRoadWorldLoop[mainRoadWorldLoop.length - 1];
      if (Math.hypot(rawRoadLoop[i][0] - prev[0], rawRoadLoop[i][1] - prev[1]) > 0.06) {
        mainRoadWorldLoop.push(rawRoadLoop[i]);
      }
    }
    // Cleanly trim any local pinched bends or inner-corner ribbon crossings so the flush road polygon has 0 self-intersections
    let depinched = true;
    while (depinched) {
      depinched = false;
      for (let i = 0; i < mainRoadWorldLoop.length && !depinched; i++) {
        const a = mainRoadWorldLoop[i], b = mainRoadWorldLoop[(i + 1) % mainRoadWorldLoop.length];
        const maxJ = Math.min(mainRoadWorldLoop.length - 1, i + 45);
        for (let j = i + 2; j <= maxJ; j++) {
          if (i === 0 && j === mainRoadWorldLoop.length - 1) continue;
          const c = mainRoadWorldLoop[j], d = mainRoadWorldLoop[(j + 1) % mainRoadWorldLoop.length];
          const hit = segInter2D(a, b, c, d);
          if (hit) {
            mainRoadWorldLoop.splice(i + 1, j - i, hit);
            depinched = true;
            break;
          }
        }
      }
    }

    // Build side-boundary segments of the stitched road loop (skipping the 3 open map-edge end-caps)
    const isMainOpenEndCap = (a, b) => (
      (a === DUKE_STREET_JUNCTION[6] && b === DUKE_STREET_JUNCTION[7]) || // Back Lane mouth
      (a[0] < -105 && b[0] < -105) ||                             // Church St far west limit
      (a[1] < -177 && b[1] < -177) ||                             // Longwick Road & Aylesbury Road far north limits
      (highStreetRun(...a) > highStreetLength - .05 && highStreetRun(...b) > highStreetLength - .05)          // High St far SE limit
    );
    const mainBoundarySegs = [];
    for (let i = 0; i < mainRoadWorldLoop.length; i++) {
      const a = mainRoadWorldLoop[i], b = mainRoadWorldLoop[(i + 1) % mainRoadWorldLoop.length];
      if (isMainOpenEndCap(a, b)) continue;
      mainBoundarySegs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], nx: 0, nz: 0 });
    }

    // Market House veranda footprint (taper camber cleanly to 0 at the cobbled apron perimeter!)
    const mh = MARKET_HALL_LAYOUT;
    const mhCos = Math.cos(mh.rotY), mhSin = Math.sin(mh.rotY);
    const mhHalfW = 6.15, mhHalfD = 5.25;

    const mainRoadCamberY = (wx, wz) => {
      // Distance to nearest road boundary (the flush s = 0.40m gutter edge OR uncurbed street edge!)
      let minEdgeDist = Infinity;
      for (let i = 0; i < mainBoundarySegs.length; i++) {
        const s = mainBoundarySegs[i];
        if (Math.abs(wx - s.ax) > minEdgeDist + 2.5 && Math.abs(wx - s.bx) > minEdgeDist + 2.5) continue;
        if (Math.abs(wz - s.az) > minEdgeDist + 2.5 && Math.abs(wz - s.bz) > minEdgeDist + 2.5) continue;
        const info = distToSegInfo(wx, wz, s);
        if (info.dist < minEdgeDist) minEdgeDist = info.dist;
      }

      // Distance outside Market House cobbled apron
      const mdx = wx - mh.x, mdz = wz - mh.z;
      const mlx = mdx * mhCos - mdz * mhSin;
      const mlz = mdx * mhSin + mdz * mhCos;
      const qx = Math.abs(mlx) - mhHalfW;
      const qz = Math.abs(mlz) - mhHalfD;
      const dMH = Math.hypot(Math.max(0, qx), Math.max(0, qz));

      const dEdge = Math.min(minEdgeDist, dMH);
      // 0.000m right along every flush gutter edge (dEdge = 0), rising smoothly in a parabolic crown to +9.5cm!
      const u = Math.min(1, dEdge / 3.8);
      return 0.095 * (1 - (1 - u) * (1 - u));
    };

    const roadMat = mats.makeTiledMat(mats.sets.marketGround, 0.24, 0.24, 0.93, 0.045).clone();
    roadMat.polygonOffset = true;
    roadMat.polygonOffsetFactor = -3;
    roadMat.polygonOffsetUnits = -3;
    const mainRoadShape = new THREE.Shape();
    mainRoadWorldLoop.forEach(([wx, wz], idx) => {
      if (idx === 0) mainRoadShape.moveTo(wx, -wz);
      else mainRoadShape.lineTo(wx, -wz);
    });
    mainRoadShape.closePath();
    const mainRoadGeo = subdivideAndDrapeShapeGeo(
      mainRoadShape,
      (wx, wz) => getTerrainHeight(wx, wz) + mainRoadCamberY(wx, wz),
      1.6,
      1.0
    );
    const mainRoadMesh = new THREE.Mesh(mainRoadGeo, roadMat);
    fadeHighStreet(mainRoadMesh);
    mainRoadMesh.receiveShadow = true;
    root.add(mainRoadMesh);

    // Back Lane with subtle parabolic camber (+7.5cm crown draining toward both edges)
    const laneWorldPts = ROAD_POLYGONS_PX.backLane.map(([px, py]) => mapToWorld(px, py));
    const laneOpenEndCaps = new Set([laneWorldPts.length / 2 - 1, laneWorldPts.length - 1]);
    const laneSideSegs = [];
    for (let i = 0; i < laneWorldPts.length; i++) {
      if (laneOpenEndCaps.has(i)) continue;
      const a = laneWorldPts[i], b = laneWorldPts[(i + 1) % laneWorldPts.length];
      laneSideSegs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, nx: 0, nz: 0 });
    }
    const backLaneCamberY = (wx, wz) => {
      let dMin = Infinity;
      for (let i = 0; i < laneSideSegs.length; i++) {
        const info = distToSegInfo(wx, wz, laneSideSegs[i]);
        if (info.dist < dMin) dMin = info.dist;
      }
      const u = Math.min(1, dMin / 3.0);
      return 0.075 * (1 - (1 - u) * (1 - u));
    };
    const backLaneMat = roadMat.clone();
    backLaneMat.color = new THREE.Color('#c8ae86');
    backLaneMat.polygonOffsetFactor = -4;
    backLaneMat.polygonOffsetUnits = -4;
    root.add(buildMapPolygonMesh(ROAD_POLYGONS_PX.backLane, backLaneMat, 0.014, 1.4, backLaneCamberY));
  }

  // Flush terrain-draped cobbled forecourt apron sloping gently down from Brewery Cottages wall to High St East pavement
  {
    const apronPts = [
      [17.70, -2.07, 0.145],
      [20.43,  8.95, 0.145],
      [22.45,  7.38, 0.195],
      [21.37,  6.28, 0.195]
    ];
    const apronGeo = new THREE.BufferGeometry();
    const pos = [];
    const uvs = [];
    // Continue the four-metre pavement around the return along the cottages.
    const [x0, z0] = apronPts[0];
    const along = new THREE.Vector2(apronPts[3][0] - x0, apronPts[3][1] - z0).normalize();
    for (const [x, z, dy] of apronPts) {
      pos.push(x, getTerrainHeight(x, z) + dy, z);
      const offset = new THREE.Vector2(x - x0, z - z0);
      uvs.push(along.dot(offset) / pavementRepeat, (along.cross(offset) - 4) / pavementRepeat);
    }
    apronGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    apronGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    // The fourth point is a re-entrant corner. Split here so both faces point up.
    apronGeo.setIndex([0, 1, 3, 1, 2, 3]);
    apronGeo.computeVertexNormals();
    const apronMesh = new THREE.Mesh(apronGeo, mats.pavementRibbon);
    apronMesh.receiveShadow = true;
    root.add(apronMesh);
  }

  // Helper: convert optional world-space OSM polygon into building-local XZ coordinates
  const worldPolyToLocal = (pts, cx, cz, rotY) => {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    return pts.map(([wx, wz]) => {
      const dx = wx - cx, dz = wz - cz;
      return [dx * c - dz * s, dx * s + dz * c];
    });
  };

  // Helper: seat any building solidly on real LiDAR ground at its street-facing threshold + add masonry foundation skirt!
  const seatBuildingOnTerrain = (group, cfg, { polyLocal = null, brickType = 'brickBrewery' } = {}) => {
    const c = Math.cos(cfg.rotY), s = Math.sin(cfg.rotY);
    const toW = (lx, lz) => [cfg.x + lx * c + lz * s, cfg.z - lx * s + lz * c];
    const worldPts = cfg.polyWorld
      ? cfg.polyWorld
      : [
          toW(-cfg.w / 2, -cfg.d / 2),
          toW(cfg.w / 2, -cfg.d / 2),
          toW(cfg.w / 2, cfg.d / 2),
          toW(-cfg.w / 2, cfg.d / 2)
        ];
    const info = getFootprintGroundInfo(worldPts);
    const [fx, fz] = toW(0, cfg.d / 2);
    const frontY = getTerrainHeight(fx, fz);
    // Use front-door threshold elevation so street entrances sit flush with the pavement!
    const baseY = frontY;
    const skirtDepth = Math.max(1.05, (baseY - info.minY) + 0.60);
    group.position.set(cfg.x, baseY, cfg.z);
    group.rotation.y = cfg.rotY;
    const localSkirtPoly = polyLocal || (cfg.polyWorld ? worldPolyToLocal(cfg.polyWorld, cfg.x, cfg.z, cfg.rotY) : null);
    group.add(createFoundationSkirt({
      w: cfg.w,
      d: cfg.d,
      polyLocal: localSkirtPoly,
      depth: skirtDepth,
      mats,
      brickType
    }));
    return baseY;
  };

  // 2. THE MALTHOUSE (Plot 443 — Church End, SW of Market Square!)
  // Positioned directly in world coordinates inside buildMalthouse() from MALTHOUSE_LAYOUT
  const malthouseObj = buildMalthouse(mats);
  malthouseObj.group.userData.isIndustrial = true;
  root.add(malthouseObj.group);

  // 3. GRAND 3-STORY BANK BUILDING (NW corner of Market Square & Duke Street — exact OSM footprint!)
  const bank = buildBankBuilding(mats);
  seatBuildingOnTerrain(bank, SQUARE_BUILDINGS.bank, { brickType: 'brickBrewery' });
  root.add(bank);

  // 3B. SMALL-GABLED LINK BUILDING & SHOP BEHIND MARKET HOUSE (24 Market Square / Michael Graham — exact OSM footprint!)
  const bankLink = buildBankLinkBuilding(mats);
  seatBuildingOnTerrain(bankLink, SQUARE_BUILDINGS.bankLink, { brickType: 'brickWarm' });
  root.add(bankLink);

  // 4. TWIN-GABLED HALF-TIMBERED TUDOR HOUSE ("The Gables" / Stratfords — exact OSM footprint!)
  const animatedTrees = [];
  const tudorHouses = buildTwinGableTudorHouses(mats, animatedTrees);
  seatBuildingOnTerrain(tudorHouses, SQUARE_BUILDINGS.tudor, { brickType: 'brickWarm' });
  root.add(tudorHouses);

  // 5. CREEPER-CLAD 2-STORY HIPPED GEORGIAN HOUSE + CLIPPED PRIVET HEDGE ("The Old Vicarage" — exact OSM footprint!)
  const wisteriaRacemes = [];
  const ivyHouse = buildIvyGeorgianHouse(mats, wisteriaRacemes);
  seatBuildingOnTerrain(ivyHouse, SQUARE_BUILDINGS.ivy, { brickType: 'brickWarm' });
  root.add(ivyHouse);

  // 5B. TALL 2.5-STORY BRICK GABLE HOUSE & HALF-TIMBERED CHURCH STREET COTTAGES (Radhuni — exact OSM footprint!)
  const radhuniGable = buildRadhuniGableHouse(mats);
  seatBuildingOnTerrain(radhuniGable, SQUARE_BUILDINGS.radhuniGable, { brickType: 'brickRed' });
  root.add(radhuniGable);

  const radhuniCott = buildRadhuniCottages(mats);
  const rcCfg = SQUARE_BUILDINGS.radhuniCott;
  // Trim foundation skirt to the ground-floor brick footprint (set back 0.50m beneath the jetty)
  // so it never protrudes like a shelf in front of the cottages or their individual threshold stones.
  const rcGroundPoly = [
    [-rcCfg.w / 2 + 0.02, -rcCfg.d / 2 + 0.02],
    [ rcCfg.w / 2 - 0.02, -rcCfg.d / 2 + 0.02],
    [ rcCfg.w / 2 - 0.02,  rcCfg.d / 2 - 0.52],
    [-rcCfg.w / 2 + 0.02,  rcCfg.d / 2 - 0.52]
  ];
  seatBuildingOnTerrain(radhuniCott, rcCfg, { polyLocal: rcGroundPoly, brickType: 'brickWarm' });
  root.add(radhuniCott);
  root.add(buildChurchEndWell(mats));

  // Vine House and its gabled neighbour share one stepped OSM outline.
  const row = SQUARE_BUILDINGS.churchEndGable;
  const rowOutline = worldPolyToLocal(row.polyWorld, row.x, row.z, row.rotY);
  const pair = buildChurchStreetPair(mats, rowOutline, row.gableW);
  seatBuildingOnTerrain(pair, row, { polyLocal: rowOutline, brickType: 'brickWarm' });
  root.add(pair);
  addChurchEndTimothyEastPair(root, mats);

  // Rear wings and outbuildings from the registered plan.
  for (const [key, wing] of Object.entries(OSM_MARKET_REAR_POLYS)) {
    const isSlate = wing.roofSet ? wing.roofSet === 'slateTile' : key.startsWith('oldVicarage');
    const brickType = wing.brickType || (isSlate ? 'brickBrewery' : 'brickWarm');
    const roofSet = wing.roofSet || (isSlate ? 'slateTile' : 'clayTile');
    const gInfo = getFootprintGroundInfo(wing.pts);
    const wingGroup = new THREE.Group();
    wingGroup.position.y = gInfo.baseY;
    wingGroup.name = key;
    const prism = createPolygonPrism(wing.pts, wing.h, mats, brickType, 0.02);
    prism.traverse((ch) => {
      if (ch.isMesh) {
        if (wing.isRender) ch.material = mats.creamRender;
      }
    });
    wingGroup.add(prism);
    wingGroup.add(createFoundationSkirt({ polyLocal: wing.pts, depth: gInfo.skirtDepth + 0.35, mats, brickType }));
    if (wing.pts.length === 4) {
      const [p0, p1, p2, p3] = wing.pts;
      const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      // Ridge runs cleanly along the longer axis of every rear wing (including struttRear & W.M. Harris Stables/Cart Sheds!)
      const along01to32 = d01 <= d12;
      const roof = along01to32
        ? createQuadGableRoof({ pA0: p0, pA1: p1, pB0: p3, pB1: p2, yBase: wing.h, pitchH: Math.min(2.1, Math.min(d01, d12) * 0.42), roofSet, gableBrickType: brickType, mats })
        : createQuadGableRoof({ pA0: p1, pA1: p2, pB0: p0, pB1: p3, yBase: wing.h, pitchH: Math.min(2.1, Math.min(d01, d12) * 0.42), roofSet, gableBrickType: brickType, mats });
      wingGroup.add(roof);

      // Detailed 1905 Yard Facades on the real 1897 OS W. M. Harris Cart Sheds, Stables & Post Office Rear Wing!
      if (key === 'harrisCartShed' || key === 'harrisStables' || key === 'struttRear') {
        // Outward SW yard-facing edge (p2 -> p3):
        //   harrisCartShed & harrisStables: p2 -> p3 faces SW straight into the wide W. M. Harris coachyard!
        //   struttRear: p2 -> p3 faces SW into the Post Office rear alley!
        const [eA, eB] = [p2, p3];
        const edx = eB[0] - eA[0], edz = eB[1] - eA[1];
        const elen = Math.hypot(edx, edz) || 1;
        const enx = -edz / elen, enz = edx / elen; // outward SW normal for signedAreaXZ < 0 polygon!
        const eRotY = Math.atan2(enx, enz);
        const facePt = (t, out = 0.02) => [eA[0] + edx * t + enx * out, eA[1] + edz * t + enz * out];

        if (key === 'harrisCartShed') {
          // 4 open-fronted dark-oak timber cart bays along the ground floor + upper hayloft loading door & shutters!
          const bays = 4;
          const bayH = 2.48;
          const baySpan = elen - 1.2;
          const bayW = baySpan / bays;
          // Heavy horizontal oak wall-plate lintel beam carrying the upper loft brickwork across all 4 cart bays
          const beam = new THREE.Mesh(new THREE.BoxGeometry(baySpan + 0.35, 0.24, 0.28), mats.woodDark);
          const [bx, bz] = facePt(0.5, 0.04);
          beam.position.set(bx, bayH + 0.10, bz);
          beam.rotation.y = eRotY;
          wingGroup.add(beam);

          // Deep shadowed dark cart bay interiors (warm dark weathered timber shadow, non-emissive!) + sturdy oak support posts & diagonal knee braces
          const darkBayMat = new THREE.MeshStandardMaterial({ color: '#2b231c', roughness: 0.96, metalness: 0.0 });
          for (let bIdx = 0; bIdx < bays; bIdx++) {
            const tMid = (0.6 + (bIdx + 0.5) * bayW) / elen;
            const [cx, cz] = facePt(tMid, 0.02);
            const bayBack = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.24, bayH, 0.08), darkBayMat);
            bayBack.position.set(cx, bayH / 2, cz);
            bayBack.rotation.y = eRotY;
            wingGroup.add(bayBack);
          }
          for (let pIdx = 0; pIdx <= bays; pIdx++) {
            const tPost = (0.6 + pIdx * bayW) / elen;
            const [px, pz] = facePt(tPost, 0.08);
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.20, bayH + 0.06, 0.20), mats.woodDark);
            post.position.set(px, bayH / 2, pz);
            post.rotation.y = eRotY;
            post.castShadow = true;
            wingGroup.add(post);
            // Diagonal oak knee braces under the lintel beam
            for (const dir of [-1, 1]) {
              if ((pIdx === 0 && dir === -1) || (pIdx === bays && dir === 1)) continue;
              const brace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.65, 0.11), mats.woodDark);
              const tB = tPost + dir * (0.28 / elen);
              const [brx, brz] = facePt(tB, 0.08);
              brace.position.set(brx, bayH - 0.22, brz);
              brace.rotation.order = 'YXZ';
              brace.rotation.y = eRotY;
              brace.rotation.z = -dir * 0.72;
              wingGroup.add(brace);
            }
          }
          // Upper hayloft timber loading door & twin loft windows above the cart bays
          const [ldx, ldz] = facePt(0.50, 0.04);
          const loftDoor = createDoor({ w: 1.18, h: 1.38, mats, isDouble: true, doorMat: mats.woodOak, hasStep: false, hasFanlight: false });
          loftDoor.position.set(ldx, 2.75, ldz);
          loftDoor.rotation.y = eRotY;
          wingGroup.add(loftDoor);
          for (const tW of [0.22, 0.78]) {
            const [wx, wz] = facePt(tW, 0.03);
            const lw = createWindow({ w: 0.96, h: 0.88, style: 'diamond', lights: 2, mats });
            lw.position.set(wx, 3.35, wz);
            lw.rotation.y = eRotY;
            wingGroup.add(lw);
          }
        } else if (key === 'harrisStables') {
          // 4 classic Victorian Dutch stable half-doors (one upper leaf swung ajar!), diamond stable windows, vents & hayloft openings!
          const doorTs = [0.16, 0.39, 0.62, 0.84];
          for (let i = 0; i < doorTs.length; i++) {
            const [dx, dz] = facePt(doorTs[i], 0.03);
            const bayG = new THREE.Group();
            bayG.position.set(dx, 0, dz);
            bayG.rotation.y = eRotY;
            // Dark non-emissive recessed stable doorway interior
            const stableDarkMat = new THREE.MeshStandardMaterial({ color: '#171310', roughness: 0.96, metalness: 0.0 });
            const recess = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.12, 0.06), stableDarkMat);
            recess.position.set(0, 1.06, -0.01);
            bayG.add(recess);
            // Stone lintel & timber jambs
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 0.14), mats.stone);
            lintel.position.set(0, 2.18, 0.02);
            bayG.add(lintel);
            // Closed bottom Dutch stable half-door with wrought-iron strap hinge
            const lowerLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.06, 0.07), mats.woodOak);
            lowerLeaf.position.set(0, 0.53, 0.03);
            bayG.add(lowerLeaf);
            const hingeL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.09), mats.ironDark);
            hingeL.position.set(-0.24, 0.78, 0.03);
            bayG.add(hingeL);
            // Upper Dutch half-door (bay 1 swung invitingly open onto the brick wall!)
            const upperLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.98, 0.07), mats.woodOak);
            if (i === 1) {
              upperLeaf.position.set(0.76, 1.58, 0.42);
              upperLeaf.rotation.y = -1.25;
            } else {
              upperLeaf.position.set(0, 1.58, 0.03);
            }
            bayG.add(upperLeaf);
            wingGroup.add(bayG);
          }
          // Diamond-leaded stable windows & cast-iron ventilation grates between the stable doors
          for (const tWin of [0.275, 0.505, 0.73]) {
            const [wx, wz] = facePt(tWin, 0.03);
            const sw = createWindow({ w: 1.08, h: 1.02, style: 'diamond', lights: 2, mats });
            sw.position.set(wx, 1.65, wz);
            sw.rotation.y = eRotY;
            wingGroup.add(sw);
            const vent = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.05), mats.ironDark);
            vent.position.set(wx + enx * 0.01, 2.48, wz + enz * 0.01);
            vent.rotation.y = eRotY;
            wingGroup.add(vent);
          }
          // Upper hayloft loading door & flanking hayloft windows
          const [hx, hz] = facePt(0.505, 0.04);
          const hDoor = createDoor({ w: 1.20, h: 1.62, mats, isDouble: true, doorMat: mats.woodGreen, hasStep: false, hasFanlight: false });
          hDoor.position.set(hx, 2.95, hz);
          hDoor.rotation.y = eRotY;
          wingGroup.add(hDoor);
          for (const tLoft of [0.20, 0.80]) {
            const [lx, lz] = facePt(tLoft, 0.03);
            const lw = createWindow({ w: 0.96, h: 1.00, style: 'diamond', lights: 2, mats });
            lw.position.set(lx, 3.72, lz);
            lw.rotation.y = eRotY;
            wingGroup.add(lw);
          }
        } else if (key === 'struttRear') {
          // Georgian/Victorian rear yard sash windows & side service door on the Post Office rear wing facing W. M. Harris yard!
          for (const tW of [0.22, 0.50, 0.78]) {
            const [wx, wz] = facePt(tW, 0.03);
            const winU = createWindow({ w: 1.05, h: 1.32, style: 'sash', lights: 2, mats });
            winU.position.set(wx, 3.85, wz);
            winU.rotation.y = eRotY;
            wingGroup.add(winU);
            if (tW !== 0.50) {
              const winG = createWindow({ w: 1.05, h: 1.40, style: 'sash', lights: 2, mats });
              winG.position.set(wx, 1.55, wz);
              winG.rotation.y = eRotY;
              wingGroup.add(winG);
            }
          }
        }
      }
    }
    root.add(wingGroup);
  }

  // 6. BRICK COTTAGE ROW IMMEDIATELY RIGHT OF LION ARCHWAY (Plot 440, flush with Lion Arch south pier!)
  const frontCottages = buildBreweryFrontCottages(mats);
  seatBuildingOnTerrain(frontCottages, SQUARE_BUILDINGS.frontCottages, { brickType: 'brickBrewery' });
  root.add(frontCottages);

  // Continuing High Street East historic frontage (3 distinct OSM-aligned buildings: 439A, 439B & 436 George & Dragon!)
  for (const hs of SQUARE_BUILDINGS.highStEast) {
    const th = hs.label === '439A'
      ? buildHighStEast439A(hs, mats)
      : hs.label === '439B'
        ? buildHighStEast439B(hs.w, hs.d, mats)
        : hs.label === '436'
          ? buildGeorgeDragon(hs, mats, createFlowerWindowBox, kerbAngleAt)
          : buildTownhouse({
              w: hs.w, d: hs.d, h: hs.h, pitchH: 2.7,
              brickType: hs.brickType, roofSet: 'clayTile',
              hasAwning: hs.hasAwning, isRender: hs.isRender, mats
            });
    seatBuildingOnTerrain(th, hs, { brickType: hs.brickType || 'brickWarm' });
    root.add(th);
  }

  // Further along the existing High Street pavement beyond Hickman’s.
  for (const [site, build] of [[SQUARE_BUILDINGS.westBakery, buildWestBakery],
                               [SQUARE_BUILDINGS.crossKeys, buildCrossKeys]]) {
    const range = build(site, mats);
    seatBuildingOnTerrain(range, site, { brickType: 'brickWarm' });
    root.add(range);
  }

  // Recess every street door and give it a threshold stone, clear of the pavement or road before it.
  const fitThresholds = (building, site, surfaceHeight) => {
    const c = Math.cos(site.rotY), s = Math.sin(site.rotY);
    const doors = [];
    building.traverse(obj => { if (obj.userData.isDoor) doors.push(obj); });
    for (const door of doors) {
      // Doors may hang in a facade group that is offset within the building.
      const offset = new THREE.Vector3();
      for (let p = door.parent; p && p !== building; p = p.parent) offset.add(p.position);
      const ground = (x, z) => {
        const lx = x + offset.x, lz = z + offset.z;
        return getTerrainHeight(site.x + lx*c + lz*s, site.z - lx*s + lz*c);
      };
      recessDoor(door, mats);
      const parts = door.children.length;
      fitYardSteps(door, door.userData.doorWidth, building.position.y, ground, surfaceHeight, mats,
        { landing: .3, clearance: .14, back: .28 });
      // The top stone runs back beneath the door and forms the floor of the recess.
      door.children[parts].userData.isStoneSill = true;
    }
  };

  // Duke Street cottages and shops on both sides of the street.
  for (const ds of [...SQUARE_BUILDINGS.dukeWest, ...SQUARE_BUILDINGS.dukeEast]) {
    const polyLocal = ds.polyWorld ? worldPolyToLocal(ds.polyWorld, ds.x, ds.z, ds.rotY) : null;
    const th = ds.front ? buildDukeStreetHouse(ds, mats) : buildTownhouse({
      w: ds.w, d: ds.d, h: ds.h, pitchH: 2.5,
      brickType: ds.brickType || 'brickRed', roofSet: 'clayTile',
      hasAwning: ds.hasAwning, isRender: ds.isRender, polyLocal, downpipe: ds.downpipe, mats,
      jackman: ds === SQUARE_BUILDINGS.dukeEast[0], hasStep: false
    });
    if (ds.sign === 'crown') {
      const sign = createHangingSign(mats.signCrown, mats);
      sign.position.set(0, 4.75, ds.d / 2);
      th.add(sign);
    }
    seatBuildingOnTerrain(th, ds, { polyLocal, brickType: ds.brickType || 'brickRed' });
    fitThresholds(th, ds, ds.setBack ? -.08 : .16);
    root.add(th);
  }

  // The Buckingham Arms, detached beyond the houses, and the garden fences facing the junction.
  {
    const site = SQUARE_BUILDINGS.buckinghamArms;
    const pub = buildBuckinghamArms(site, mats);
    seatBuildingOnTerrain(pub, site, { brickType: 'brickRed' });
    fitThresholds(pub, site, .1);
    root.add(pub);
  }
  // Openings on the lane side of the smithy range. Only its outline is recorded.
  {
    const { pts } = OSM_MARKET_REAR_POLYS['Back Lane smithy range'];
    const [ax, az] = pts[0], [bx, bz] = pts[3];
    const { baseY } = getFootprintGroundInfo(pts);
    const length = Math.hypot(bx - ax, bz - az);
    const face = new THREE.Group();
    face.position.set(bx, baseY, bz);
    face.rotation.y = Math.atan2(bz - az, ax - bx);
    for (const t of [.2, .62]) {
      const doors = createDoor({ w: 2.2, h: 2.15, mats, doorMat: mats.woodDark, isDouble: true, hasStep: false });
      doors.position.set(length * t, 0, .03);
      face.add(doors);
    }
    for (const t of [.06, .41, .83]) {
      const light = createWindow({ w: .9, h: .9, style: 'casement', lights: 2, mats, hasArchLintel: false });
      light.position.set(length * t, 1.55, .03);
      face.add(light);
    }
    root.add(face);
  }
  for (const line of DUKE_STREET_FENCES) {
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i];
      const count = Math.ceil(Math.hypot(bx - ax, bz - az) / 3);
      for (let k = 0; k < count; k++) {
        const at = t => [ax + (bx - ax) * t, az + (bz - az) * t];
        const [x0, z0] = at(k / count), [x1, z1] = at((k + 1) / count);
        const y0 = getTerrainHeight(x0, z0), y1 = getTerrainHeight(x1, z1);
        const run = Math.hypot(x1 - x0, z1 - z0);
        const panel = createPicketFence(Math.hypot(run, y1 - y0), 1.05, mats);
        panel.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        panel.rotation.set(0, Math.atan2(z0 - z1, x1 - x0), Math.atan2(y1 - y0, run), 'YXZ');
        root.add(panel);
      }
    }
  }

  // 7B. HISTORIC 3-COTTAGE ROW IMMEDIATELY LEFT OF MANAGER'S RESIDENCE ON DUKE STREET EAST (2–6 Duke St)
  {
    const d3 = buildDukeStreetThreeCottages(mats);
    seatBuildingOnTerrain(d3, SQUARE_BUILDINGS.dukeEastCottages, { brickType: 'brickWarm' });
    root.add(d3);
  }

  // Plot 451 brick range immediately north of the Brewery NW range
  {
    const p451 = SQUARE_BUILDINGS.plot451;
    const th = buildTownhouse({
      w: p451.w, d: p451.d, h: p451.h, pitchH: 2.2,
      brickType: 'brickBrewery', roofSet: 'slateTile',
      hasAwning: false, isRender: false, mats
    });
    seatBuildingOnTerrain(th, p451, { brickType: 'brickBrewery' });
    root.add(th);
  }

  // 8. SOUTHERN MARKET SQUARE, HIGH STREET WEST & CHURCH END COTTAGES (Refs 546, 544, 555, 423-426)
  for (const ss of SQUARE_BUILDINGS.southAndChurchEnd) {
    const polyLocal = ss.polyWorld ? worldPolyToLocal(ss.polyWorld, ss.x, ss.z, ss.rotY) : null;
    const th = ss.label === '544'
      ? buildBelmontHouse(ss, mats, polyLocal)
      : ss.label === '555'
        ? buildHighStWestTerrace555(ss, mats)
        : ss.label === 'Whiteleaf'
          ? buildWhiteleafHouseAndShop(ss.w, ss.d, polyLocal, mats)
          : ss.label === 'TownFarm'
            ? buildTownFarm(ss, mats)
            : ss.label === 'CE-S'
              ? buildChurchStTwinGables(ss.w, ss.d, mats)
              : ss.label === 'CE-S-West'
                ? buildChurchStCarriageRange(ss.w, ss.d, mats)
                : ss.label === 'FishChips'
                  ? buildTappingShop(ss, mats)
                  : buildTownhouse({
                  w: ss.w, d: ss.d, h: ss.h, pitchH: ss.isChurchStBrickCorner ? 3.25 : 2.6,
                  brickType: ss.isChurchStBrickCorner ? 'brickBrewery' : 'brickRed',
                  roofSet: 'clayTile',
                  hasAwning: ss.hasAwning, isRender: ss.isRender, polyLocal, mats
                });
    if (ss.isChurchStBrickCorner) {
      // Matching left & right dark timber gateposts and twin plank yard gates framing the Town Farm entry!
      // Spans cleanly from Town Farm's front-right corner (-7.36, 4.12) to CE-S's front-left corner (-4.48, 4.66)
      {
        const lx = -7.36, lz = 4.12;
        const rx = -4.48, rz = 4.66;
        const dx = rx - lx, dz = rz - lz;
        const span = Math.hypot(dx, dz); // ~2.93m
        const gateGroup = new THREE.Group();
        gateGroup.position.set((lx + rx) / 2, 0, (lz + rz) / 2);
        gateGroup.rotation.y = Math.atan2(-dz, dx);

        const postW = 0.28, postH = 2.35, postFoot = 0.45;
        for (const side of [-1, 1]) {
          const px = side * (span / 2);
          const post = new THREE.Mesh(new THREE.BoxGeometry(postW, postH + postFoot, postW), mats.woodDark);
          post.position.set(px, (postH - postFoot) / 2, 0);
          post.castShadow = true;
          post.receiveShadow = true;
          post.userData.isSquareCollider = true;
          gateGroup.add(post);

          // Chamfered pyramidal timber post cap
          const cap = new THREE.Mesh(new THREE.ConeGeometry(postW * 0.78, 0.14, 4), mats.woodDark);
          cap.rotation.y = Math.PI / 4;
          cap.position.set(px, postH + 0.07, 0);
          cap.castShadow = true;
          gateGroup.add(cap);
        }

        // "Town Farm" painted in crisp white with a white border directly near the top of the LEFT gatepost!
        const postSign = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.27), mats.signTownFarmPost);
        postSign.position.set(-span / 2, postH - 0.34, postW / 2 + 0.005);
        gateGroup.add(postSign);

        // Helper: sturdy braced dark timber plank yard gate leaf hinged on its gatepost
        const makeYardGateLeaf = (side) => {
          const leafW = 1.30, leafH = 1.88;
          const pivot = new THREE.Group();
          pivot.position.set(side * (span / 2 - postW / 2), 0.06, 0);
          const dir = -side; // grows inward toward the center of the entrance

          const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.07), mats.woodDark);
          panel.position.set(dir * (leafW / 2), leafH / 2, 0);
          panel.castShadow = true;
          panel.receiveShadow = true;
          pivot.add(panel);

          // Horizontal framing rails & vertical stiles on front/back
          for (const ry of [0.20, leafH * 0.50, leafH - 0.16]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.12, 0.10), mats.woodDark);
            rail.position.set(dir * (leafW / 2), ry, 0);
            pivot.add(rail);
          }
          for (const sx of [0.06, leafW - 0.06]) {
            const stile = new THREE.Mesh(new THREE.BoxGeometry(0.10, leafH, 0.10), mats.woodDark);
            stile.position.set(dir * sx, leafH / 2, 0);
            pivot.add(stile);
          }
          // Wrought-iron strap hinges anchored near the gatepost
          for (const hy of [0.36, leafH - 0.34]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.055, 0.115), mats.ironDark);
            strap.position.set(dir * 0.31, hy, 0);
            pivot.add(strap);
          }
          return pivot;
        };

        const leftGate = makeYardGateLeaf(-1);
        leftGate.rotation.y = 0.22;  // swung slightly inward into Town Farm yard
        gateGroup.add(leftGate);

        const rightGate = makeYardGateLeaf(1);
        rightGate.rotation.y = -0.26; // swung slightly inward into Town Farm yard
        gateGroup.add(rightGate);

        th.add(gateGroup);
      }
    }
    seatBuildingOnTerrain(th, ss, {
      polyLocal,
      brickType: ss.isChurchStBrickCorner ? 'brickBrewery' : (ss.label === 'Whiteleaf' || ss.label === 'TownFarm' ? 'brickWarm' : 'brickRed')
    });
    root.add(th);
  }

  // Fit subtle, distinct per-house Edwardian curtains inside ALL upstairs house windows (1st floor, 2nd floor & attic dormers)
  // across Market Square, Duke Street, High Street & Church Street — measured relative to each house's ground elevation!
  const curtainVariants = mats.windowCurtainVariants || (mats.windowCurtainBacking ? [mats.windowCurtainBacking] : []);
  if (curtainVariants.length > 0) {
    root.updateMatrixWorld(true);
    const tmpWPos = new THREE.Vector3();
    let houseCounter = 0;
    for (const houseGroup of root.children) {
      if (houseGroup.userData && houseGroup.userData.isIndustrial) continue;
      let hasUpstairsWindow = false;
      const houseMat = curtainVariants[houseCounter % curtainVariants.length];
      houseGroup.traverse((obj) => {
        if (obj.isMesh && obj.userData && obj.userData.isWindowBacking) {
          obj.getWorldPosition(tmpWPos);
          if (tmpWPos.y - houseGroup.position.y >= 2.85) {
            obj.material = obj.userData.isPortalBacking ? getPortalBackingMat(houseMat) : houseMat;
            hasUpstairsWindow = true;
          }
        }
      });
      if (hasUpstairsWindow) houseCounter++;
    }
  }

  // 9. VICTORIAN CAST-IRON GAS STREET LAMPS & MARKET SQUARE BENCH (placed mathematically ON the raised flagstone pavements!)
  const placeOnSidewalk = (sw, alongRatio = 0.0, curbInset = 0.36) => {
    const c = Math.cos(sw.rotY), s = Math.sin(sw.rotY);
    const lx = alongRatio * sw.w;
    const lz = sw.d / 2 - curbInset; // measured inward from the outer street curb edge
    return {
      x: sw.x + lx * c + lz * s,
      z: sw.z - lx * s + lz * c,
      rotY: sw.rotY
    };
  };

  // Freestanding gas lampposts: seated cleanly on the raised curved brick-and-cobble pavements inside the stone curb!
  const pavementLampSpecs = [
    // Commercial Hotel — pavement in front of the ground-floor window immediately right of the main doorway
    // Align the ladder rest with the Wheatsheaf's double doors.
    { swIdx: 0, along: 0.33, inset: 0.36, ladderRestY: SQUARE_BUILDINGS.bank.rotY },
    { swIdx: 8, along: -0.40, inset: 0.38 },  // Steep-roofed cottage right of Lion Arch — on the LEFT of the building near Lion Arch pier!
    // Jackman, Busby, Lacey & Bloss, Duke Street east. The kerb here is
    // 25 cm beyond the nominal sidewalk, leaving 35 cm to the lamp centre.
    { swIdx: 24, along: 0, inset: 0.10 },
    { swIdx: 32, along: -0.38, inset: 0.36 }, // South Market Square NE corner (Princes Fish & Chips) turning into High St
    { worldPos: [-21.77, 21.36] }             // Town Farm, left end facing the house, near the Whiteleaf boundary
  ];
  for (const spec of pavementLampSpecs) {
    let lp;
    if (spec.worldPos) {
      lp = { x: spec.worldPos[0], z: spec.worldPos[1] };
    } else {
      const sw = SIDEWALKS[spec.swIdx];
      if (!sw) continue;
      lp = placeOnSidewalk(sw, spec.along, spec.inset);
    }
    const gl = createGasLamp(mats, { ladderRestY: spec.ladderRestY ?? kerbAngleAt(lp.x, lp.z) });
    gl.group.position.set(lp.x, getTerrainHeight(lp.x, lp.z) + (spec.onGround ? 0.0 : 0.13), lp.z);
    root.add(gl.group);
    lights.push(gl.light);
  }

  // Timber Edwardian market bench seated squarely ON the NW Market Square pavement facing Market House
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
  const benchSpot = placeOnSidewalk(SIDEWALKS[1], 0.40, SIDEWALKS[1].d - 0.52);
  bench.position.set(benchSpot.x, getTerrainHeight(benchSpot.x, benchSpot.z) + 0.13, benchSpot.z);
  bench.rotation.y = benchSpot.rotY;
  setShadow(bench, true, true);
  root.add(bench);

  // Historic pavement-mounted "The Wheatsheaf" inn signboard post at the front-left of the Commercial Hotel
  // (stands on the raised cobble pavement between the left party-wall downpipe and the leftmost ground/1st-floor windows!)
  {
    const postSign = new THREE.Group();
    postSign.name = 'Wheatsheaf pavement signboard post';
    const postWoodMat = mats.woodOak;
    const trimDarkMat = mats.woodDark;

    // 1. Solid continuous flared wooden base widening smoothly for support (y = -0.04 .. 0.68m, no loose planks!)
    const footPad = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.06, 8), mats.stone);
    footPad.position.y = -0.01;
    postSign.add(footPad);

    const baseProfile = [
      new THREE.Vector2(0.188, -0.02),
      new THREE.Vector2(0.188, 0.07),
      new THREE.Vector2(0.170, 0.11),
      new THREE.Vector2(0.156, 0.18),
      new THREE.Vector2(0.136, 0.29),
      new THREE.Vector2(0.116, 0.42),
      new THREE.Vector2(0.101, 0.54),
      new THREE.Vector2(0.092, 0.61),
      new THREE.Vector2(0.104, 0.635),
      new THREE.Vector2(0.104, 0.665),
      new THREE.Vector2(0.090, 0.69)
    ];
    const flaredBaseGeo = new THREE.LatheGeometry(baseProfile, 8);
    const flaredBase = new THREE.Mesh(flaredBaseGeo, postWoodMat);
    postSign.add(flaredBase);

    // 2. Tall slightly-tapered natural weathered oak octagonal timber post (y = 0.68 .. 3.22m)
    const shaftH = 2.54;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.090, shaftH, 8), postWoodMat);
    shaft.position.y = 0.68 + shaftH / 2;
    postSign.add(shaft);

    // Turned neck astragal & moulded capital collar supporting the signboard housing
    const neckRing = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.088, 0.05, 10), postWoodMat);
    neckRing.position.y = 2.94;
    postSign.add(neckRing);
    const capCollar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.085, 0.18), postWoodMat);
    capCollar.position.y = 3.19;
    postSign.add(capCollar);

    // Flanking scrolled iron/timber knee brackets bracing the bottom of the signboard frame
    for (const side of [-1, 1]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.036, 0.042), mats.ironDark);
      brace.position.set(side * 0.16, 3.06, 0);
      brace.rotation.z = side * 0.72;
      postSign.add(brace);
      const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12), mats.ironDark);
      scroll.position.set(side * 0.15, 3.12, 0);
      postSign.add(scroll);
    }

    // 3. Double-sided portrait framed signboard (y = 3.23 .. 4.31m) with pendant drops & arched pediment crest!
    const boardW = 0.80, boardH = 1.04, boardD = 0.052;
    const boardCy = 3.23 + boardH / 2; // 3.75m
    const boardMats = [
      trimDarkMat, trimDarkMat,
      trimDarkMat, trimDarkMat,
      mats.signWheatsheafHanging, mats.signWheatsheafHanging
    ];
    const signPanel = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, boardD), boardMats);
    signPanel.position.set(0, boardCy, 0);
    postSign.add(signPanel);

    // Moulded bottom sill rail & side stile pilasters with turned bottom pendant drops
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.16, 0.068, 0.10), postWoodMat);
    botRail.position.set(0, 3.23, 0);
    postSign.add(botRail);
    const botTrim = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.18, 0.024, 0.11), trimDarkMat);
    botTrim.position.set(0, 3.195, 0);
    postSign.add(botTrim);

    for (const side of [-1, 1]) {
      const stileX = side * (boardW / 2 + 0.032);
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.064, boardH + 0.12, 0.092), postWoodMat);
      stile.position.set(stileX, boardCy, 0);
      postSign.add(stile);
      // Dark weathered outer edge moulding & turned corner drop pendant below bottom rail
      const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.014, 0.11, 8), trimDarkMat);
      drop.position.set(stileX, 3.13, 0);
      postSign.add(drop);
      const topFinial = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), trimDarkMat);
      topFinial.position.set(stileX, boardCy + boardH / 2 + 0.07, 0);
      postSign.add(topFinial);
    }

    // Classic shallow segmental-arched Edwardian crest pediment hood & central turned finial
    const pedW = boardW + 0.22;
    const pedH = 0.20;
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-pedW / 2, 0);
    pedShape.lineTo(pedW / 2, 0);
    pedShape.lineTo(pedW / 2, 0.04);
    pedShape.quadraticCurveTo(0, pedH + 0.08, -pedW / 2, 0.04);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.12, bevelEnabled: false, curveSegments: 14 });
    pedGeo.translate(0, 0, -0.06);
    const pediment = new THREE.Mesh(pedGeo, postWoodMat);
    pediment.position.set(0, boardCy + boardH / 2 + 0.02, 0);
    postSign.add(pediment);

    // Exact-fitting dark moulded hood cap hugging the top curve of the arched pediment + central turned finial
    const capShape = new THREE.Shape();
    capShape.moveTo(-pedW / 2 - 0.03, 0.03);
    capShape.quadraticCurveTo(0, pedH + 0.07, pedW / 2 + 0.03, 0.03);
    capShape.lineTo(pedW / 2 + 0.03, 0.075);
    capShape.quadraticCurveTo(0, pedH + 0.125, -pedW / 2 - 0.03, 0.075);
    capShape.closePath();
    const capGeo = new THREE.ExtrudeGeometry(capShape, { depth: 0.15, bevelEnabled: false, curveSegments: 16 });
    capGeo.translate(0, 0, -0.075);
    const crestArch = new THREE.Mesh(capGeo, trimDarkMat);
    crestArch.position.set(0, boardCy + boardH / 2 + 0.02, 0);
    postSign.add(crestArch);

    const centerFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.034, 0.14, 8), postWoodMat);
    centerFinial.position.set(0, boardCy + boardH / 2 + pedH + 0.06, 0);
    postSign.add(centerFinial);
    const centerBall = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), postWoodMat);
    centerBall.position.set(0, boardCy + boardH / 2 + pedH + 0.14, 0);
    postSign.add(centerBall);

    // Seat squarely on the Commercial Hotel / Wheatsheaf front-left cobble pavement inside the kerb
    const signSpot = placeOnSidewalk(SIDEWALKS[0], -0.364, 0.36);
    postSign.position.set(signSpot.x, getTerrainHeight(signSpot.x, signSpot.z) + 0.13, signSpot.z);
    postSign.rotation.y = signSpot.rotY;
    footPad.userData.isSquareCollider = true;
    setShadow(postSign, true, true);
    root.add(postSign);
  }

  // 10. LUSH CHILTERN HILLS TREES FRAMING THE SKYLINE (placed neatly inside gardens & countryside, seated on real terrain!)
  // Map x, map y, height and a stable seed so removing one tree leaves the others unchanged.
  const treePxCoords = [
    // North skyline behind Duke Street East & West gardens (clear of Duke Street road!)
    [380, -52, 14.0, 7], [525, -55, 14.0, 38], [508, -48, 13.0, 69],
    // Plot 562 orchard & Old Vicarage garden NW of Market Square (clear of W. M. Harris cobbled coachyard!)
    [205, 50, 13.5, 100], [220, 155, 12.5, 131], [160, 120, 14.5, 162], [115, 70, 14.0, 193],
    // West and south of the Malthouse and Church End
    [55, 255, 14.5, 224], [52, 320, 13.0, 255], [190, 460, 13.5, 286], [360, 445, 14.0, 317],
    // High Street East burgage gardens (439, 436, 434) + majestic skyline tree framing distant High Street!
    [725, 215, 12.5, 379], [765, 270, 13.5, 410], [815, 230, 13.0, 441], [740, 355, 13.5, 472], [708, 408, 16.5, 503],
    // Beyond Back Lane (NE countryside behind Dray Sheds O & SE of Stable Yard)
    [995, -18, 14.5, 534], [1030, 52, 15.0, 565], [990, 145, 14.0, 596], [640, -15, 13.5, 627]
  ];
  treePxCoords.forEach(([tpx, tpy, th, seed]) => {
    const spot = mapToWorld(tpx, tpy);
    const [tx, tz] = clearRearBuildings(spot.x, spot.z);
    const tree = createChilternTree(mats, th, seed);
    tree.position.set(tx, getTerrainHeight(tx, tz) - 0.18, tz);
    root.add(tree);
    if (tree.userData.canopy) animatedTrees.push(tree);
  });

  malthouseObj.cowlPivot.userData.animated = true;
  for (const tree of animatedTrees) tree.userData.canopy.userData.animated = true;
  for (const { mesh } of wisteriaRacemes) mesh.userData.animated = true;
  if (bank.userData.hangingSignPivot) bank.userData.hangingSignPivot.userData.animated = true;
  setShadow(root, true, true);

  return {
    group: root,
    lights,
    update: (dt, elapsed) => {
      malthouseObj.updateHoist(elapsed);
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
      // Subtle pendulum breeze sway on the Commercial Hotel's hanging Wheatsheaf inn sign
      if (bank.userData && bank.userData.hangingSignPivot) {
        bank.userData.hangingSignPivot.rotation.x = Math.sin(elapsed * 1.15) * 0.028 + Math.sin(elapsed * 2.4) * 0.008;
      }
    },
    registerColliders: () => {
      // Keep the walkable space right up to the curved kiln and splayed link.
      const { kiln, link, wing, yardFence } = MALTHOUSE_LAYOUT;
      for (let i = 1; i < yardFence.length; i++) {
        const [x, z] = yardFence[i - 1], [u, v] = yardFence[i];
        const scale = 0.075 / Math.hypot(u - x, v - z);
        const dx = (z - v) * scale, dz = (u - x) * scale;
        const strip = [[x + dx, z + dz], [u + dx, v + dz], [u - dx, v - dz], [x - dx, z - dz]];
        colliders.addConvex(ensureCW_XZ(strip).map(([a, b]) => maltLocalToWorld(a, b)));
      }
      for (const pts of [kiln, link, wing, MALTHOUSE_LAYOUT.cycleShed]) {
        colliders.addConvex(pts.map(([x, z]) => maltLocalToWorld(x, z)));
      }
      // A bounding box around a diagonal range would close the yard.
      for (const { pts } of Object.values(OSM_MARKET_REAR_POLYS)) {
        colliders.addConvex(ensureCW_XZ(pts).map(([x, z]) => ({ x, z })));
      }
      colliders.addConvex(CHURCH_END_WELL.outline.map(([x, z]) => ({ x, z })));
      root.updateWorldMatrix(true, true);
      root.traverse((child) => {
        if (child.userData && child.userData.isSquareCollider) {
          colliders.addFromObject(child, 0.08, 'SquareBuilding');
        }
      });
    }
  };
}
