import * as THREE from 'three';
import {
  createBrickBox,
  createIvyCluster,
  setShadow
} from './archHelpers.js';

// Sculpted 3D Recumbent Red Terra Cotta Lion Statue (per Sale Catalogue: "figure of a Lion in red terra cotta")
function createRecumbentLionStatue(mats) {
  const lion = new THREE.Group();
  const mat = mats.terracottaLion;

  // Moulded plinth base directly under the lion
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 2.08), mats.stone);
  base1.position.y = 0.06;
  lion.add(base1);

  const base2 = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.10, 1.94), mat);
  base2.position.y = 0.16;
  lion.add(base2);

  // Note: Local -Z is FRONT (facing left / WNW towards Market Hall just like in 015.png!), +Z is REAR
  const bodyY = 0.21;

  // 1. Muscular Hindquarters & Pelvis resting firmly on the plinth
  const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), mat);
  haunch.scale.set(0.95, 0.82, 1.35);
  haunch.position.set(0, bodyY + 0.26, 0.44);
  lion.add(haunch);

  // Folded rear thighs on both sides
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), mat);
    thigh.scale.set(0.75, 0.92, 1.45);
    thigh.position.set(side * 0.22, bodyY + 0.18, 0.34);
    lion.add(thigh);

    const hindPaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.24, 6, 10), mat);
    hindPaw.rotation.x = Math.PI / 2;
    hindPaw.position.set(side * 0.23, bodyY + 0.08, 0.12);
    lion.add(hindPaw);
  }

  // 2. Tapered Waist / Ribcage / Broad Chest
  const waist = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.48, 8, 14), mat);
  waist.rotation.x = Math.PI / 2 - 0.14;
  waist.position.set(0, bodyY + 0.30, 0.06);
  lion.add(waist);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 14), mat);
  chest.scale.set(0.96, 1.08, 1.05);
  chest.position.set(0, bodyY + 0.44, -0.26);
  lion.add(chest);

  // 3. Extended Forelegs & Carved Paws resting forward along the plinth
  for (const side of [-1, 1]) {
    // Upper shoulder / elbow
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat);
    shoulder.position.set(side * 0.21, bodyY + 0.24, -0.34);
    lion.add(shoulder);

    // Forearm stretching forward
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.46, 6, 10), mat);
    forearm.rotation.x = Math.PI / 2 + 0.06;
    forearm.position.set(side * 0.18, bodyY + 0.11, -0.58);
    lion.add(forearm);

    // Broad carved lion paw
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), mat);
    paw.scale.set(1.0, 0.65, 1.35);
    paw.position.set(side * 0.17, bodyY + 0.075, -0.82);
    lion.add(paw);
  }

  // 4. Sculpted Flowing Mane (layered carved stone ruffs around neck & shoulders)
  const maneCenter = new THREE.Vector3(0, bodyY + 0.56, -0.38);
  const maneMain = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), mat);
  maneMain.scale.set(1.02, 1.12, 1.08);
  maneMain.position.copy(maneCenter);
  lion.add(maneMain);

  // Carved radial mane tufts for unmistakable silhouette
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 1), mat);
    tuft.scale.set(0.85, 1.1, 1.15);
    tuft.position.set(
      maneCenter.x + Math.cos(a) * 0.24,
      maneCenter.y + Math.sin(a) * 0.25,
      maneCenter.z + 0.05 + (i % 2) * 0.06
    );
    lion.add(tuft);
  }

  // 5. Proud Raised Head (turned slightly outward toward Market Square after lion.rotation.y = Math.PI!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, bodyY + 0.74, -0.52);
  headGroup.rotation.y = -0.24; // turns head slightly outward toward Market Square (-X in arch space)

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), mat);
  cranium.scale.set(0.95, 1.02, 1.12);
  headGroup.add(cranium);

  // Brow ridge
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.14), mat);
  brow.position.set(0, 0.06, -0.16);
  headGroup.add(brow);

  // Leonine snout / muzzle
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), mat);
  snout.position.set(0, -0.04, -0.22);
  headGroup.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), mat);
  nose.scale.set(1.2, 0.75, 0.9);
  nose.position.set(0, -0.01, -0.32);
  headGroup.add(nose);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.18), mat);
  jaw.position.set(0, -0.12, -0.19);
  headGroup.add(jaw);

  // Rounded ears peeking from mane
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), mat);
    ear.scale.set(0.8, 1.0, 0.55);
    ear.position.set(side * 0.16, 0.16, 0.03);
    headGroup.add(ear);
  }
  lion.add(headGroup);

  // 6. Curled Carved Tail wrapping over the Market-Square-facing flank
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, bodyY + 0.34, 0.72),
    new THREE.Vector3(0.24, bodyY + 0.24, 0.80),
    new THREE.Vector3(0.32, bodyY + 0.12, 0.62),
    new THREE.Vector3(0.26, bodyY + 0.10, 0.38)
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.045, 8, false), mat);
  lion.add(tail);
  const tailTuft = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mat);
  tailTuft.scale.set(0.9, 0.7, 1.4);
  tailTuft.position.set(0.26, bodyY + 0.10, 0.34);
  lion.add(tailTuft);

  setShadow(lion, true, true);
  return lion;
}

// Builds the Hero Lion Brewery Crow-Stepped Entrance Archway
// Local coordinates:
//   X = thickness axis (-X faces Market Square, +X enters the Brewery Yard)
//   Z = width across the archway (-Z toward Brewery House / North, +Z toward Cottage Row / South)
export function buildLionArchway(mats, colliders) {
  const root = new THREE.Group();
  root.name = 'LionBreweryArchway';

  const depth = 0.96; // thick historic brick archway
  const archSpan = 3.55; // clear carriage opening width
  const archR = archSpan / 2;
  const springY = 2.48; // height where semicircular arch begins
  const totalW = 7.4; // total span between Brewery House & Cottage Row

  // 1. Main Crow-Stepped Brick Archway Wall (Extruded in ZY plane, extruded along X!)
  // Let's build the exact crow-stepped profile from 015.png:
  // Half width = 3.7m, climbing in 6 crisp symmetrical brick steps to a flat top plinth (width 2.2m at y=6.20m)
  const stepProfile = [
    [3.70, 0.0],
    [3.70, 3.35],
    [3.32, 3.35],
    [3.32, 3.82],
    [2.90, 3.82],
    [2.90, 4.30],
    [2.48, 4.30],
    [2.48, 4.78],
    [2.06, 4.78],
    [2.06, 5.26],
    [1.64, 5.26],
    [1.64, 5.74],
    [1.22, 5.74],
    [1.22, 6.20]
  ];

  const archShape = new THREE.Shape();
  // Start bottom-right (+Z) -> climb right steps -> across top -> descend left steps -> bottom-left (-Z)
  archShape.moveTo(archR, 0);
  archShape.lineTo(stepProfile[0][0], stepProfile[0][1]);
  for (let i = 1; i < stepProfile.length; i++) {
    archShape.lineTo(stepProfile[i][0], stepProfile[i][1]);
  }
  // Across top plinth
  for (let i = stepProfile.length - 1; i >= 0; i--) {
    archShape.lineTo(-stepProfile[i][0], stepProfile[i][1]);
  }
  // Come to left pier inner edge
  archShape.lineTo(-archR, 0);
  // Up left pier to springY
  archShape.lineTo(-archR, springY);
  // Semicircular carriage arch opening from left (-archR) over crown to right (+archR)
  archShape.absarc(0, springY, archR, Math.PI, 0, true);
  archShape.lineTo(archR, 0);

  // Authentic open arched aperture directly beneath the Lion plinth (sky visible right through the upper archway!)
  // Cut the brick masonry opening 4cm wider than the limestone inner reveal so the brick and stone reveals are
  // never coplanar (eliminating z-fighting inside the aperture).
  const holeR = 0.34;
  const holeBotY = 5.14;
  const holeSpringY = 5.56;
  const brickClear = 0.04;
  const brickHoleR = holeR + brickClear;
  const brickHoleBotY = holeBotY - brickClear;
  const topHole = new THREE.Path();
  topHole.moveTo(-brickHoleR, brickHoleBotY);
  topHole.lineTo(brickHoleR, brickHoleBotY);
  topHole.lineTo(brickHoleR, holeSpringY);
  topHole.absarc(0, holeSpringY, brickHoleR, 0, Math.PI, false);
  topHole.lineTo(-brickHoleR, brickHoleBotY);
  archShape.holes.push(topHole);

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth,
    bevelEnabled: false,
    curveSegments: 28
  });
  // Center extrusion along Z, then rotate +90° around Y so shape's X becomes world Z and extrusion depth becomes world X!
  archGeo.translate(0, 0, -depth / 2);
  archGeo.rotateY(Math.PI / 2);

  const archBrickMat = mats.makeScaledBrick(mats.sets.brickBrewery, 0.44, 0.44, 0.88);
  const archMesh = new THREE.Mesh(archGeo, archBrickMat);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  root.add(archMesh);

  // Masonry footings under left & right brick piers so the Lion Arch sits solidly into sloping ground
  const pierW = 3.70 - archR;
  for (const side of [-1, 1]) {
    const footing = new THREE.Mesh(new THREE.BoxGeometry(depth - 0.02, 0.90, pierW - 0.02), archBrickMat);
    footing.position.set(0, -0.44, side * (archR + pierW / 2));
    root.add(footing);
  }

  // 2. Limestone Coping Slabs on every Crow-Step & Top Plinth (crisp architectural edge!)
  const copingSteps = [
    { z: 3.51, y: 3.38, w: 0.44 },
    { z: 3.11, y: 3.85, w: 0.48 },
    { z: 2.69, y: 4.33, w: 0.48 },
    { z: 2.27, y: 4.81, w: 0.48 },
    { z: 1.85, y: 5.29, w: 0.48 },
    { z: 1.43, y: 5.77, w: 0.48 }
  ];
  for (const st of copingSteps) {
    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.18, 0.11, st.w), mats.stone);
      slab.position.set(0, st.y, side * st.z);
      root.add(slab);
    }
  }
  // Top plinth coping cap
  const topCoping = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.22, 0.14, 2.58), mats.stone);
  topCoping.position.set(0, 6.24, 0);
  root.add(topCoping);

  // 3. Projecting Voussoir Arch Ring, Keystone & Stone Impost Blocks (on both Front & Rear faces!)
  const voussoirCount = 19;
  for (let i = 0; i < voussoirCount; i++) {
    const t = (i + 0.5) / voussoirCount;
    const angle = Math.PI * (1 - t); // left to right
    const isKeystone = i === Math.floor(voussoirCount / 2);
    const vRad = archR + 0.15;
    const vy = springY + Math.sin(angle) * vRad;
    const vz = -Math.cos(angle) * vRad;

    const vGeo = isKeystone
      ? new THREE.BoxGeometry(depth + 0.16, 0.42, 0.28)
      : new THREE.BoxGeometry(depth + 0.08, 0.30, 0.20);
    const vMesh = new THREE.Mesh(vGeo, isKeystone ? mats.stone : mats.brickWarm);
    vMesh.position.set(0, vy, vz);
    vMesh.rotation.x = angle - Math.PI / 2;
    root.add(vMesh);
  }

  // Moulded stone impost blocks at arch springing line & base plinths on piers
  for (const side of [-1, 1]) {
    const impost = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.16, 0.18, 0.44), mats.stone);
    impost.position.set(0, springY, side * (archR + 0.16));
    root.add(impost);

    // Cast-iron wheel guard bollards protecting the masonry corners from brewery dray wheels!
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.65, 10), mats.ironDark);
    guard.position.set(-depth / 2 - 0.06, 0.32, side * (archR - 0.12));
    root.add(guard);

    // Register solid left & right masonry pier colliders (leaving the 3.55m carriageway completely open!)
    const pierCollider = new THREE.Object3D();
    const dummy = new THREE.Mesh(new THREE.BoxGeometry(depth, 3.0, (totalW / 2 - archR)));
    dummy.position.set(0, 1.5, side * (archR + (totalW / 2 - archR) / 2));
    dummy.visible = false;
    dummy.userData.isArchPierCollider = true;
    root.add(dummy);
  }

  // 4. Recessed Arched White Stone-Framed Plaque & Carved Brewery Frieze (exact match to 015.png!)
  // Horizontal carved nameplate frieze directly above the arch keystone
  const friezeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 2.52), mats.stone);
  friezeFrame.position.set(-depth / 2 - 0.04, 4.74, 0);
  root.add(friezeFrame);

  const friezeSign = new THREE.Mesh(new THREE.PlaneGeometry(2.38, 0.34), mats.signArchFrieze);
  friezeSign.rotation.y = -Math.PI / 2;
  friezeSign.position.set(-depth / 2 - 0.105, 4.74, 0);
  root.add(friezeSign);

  // Authentic Open Arched Aperture with Square Carved Limestone Surround & Corner Spandrels directly beneath the Lion!
  {
    const frameW = 1.04;
    const frameBotY = 5.06;
    const frameTopY = 5.98;
    const fShape = new THREE.Shape();
    fShape.moveTo(-frameW / 2, frameBotY);
    fShape.lineTo(frameW / 2, frameBotY);
    fShape.lineTo(frameW / 2, frameTopY);
    fShape.lineTo(-frameW / 2, frameTopY);
    fShape.closePath();

    // Inner arched cutout matching the brick opening cleanly (sky shines straight through!)
    const fHole = new THREE.Path();
    fHole.moveTo(-holeR, holeBotY);
    fHole.lineTo(holeR, holeBotY);
    fHole.lineTo(holeR, holeSpringY);
    fHole.absarc(0, holeSpringY, holeR, 0, Math.PI, false);
    fHole.lineTo(-holeR, holeBotY);
    fShape.holes.push(fHole);

    const surroundDepth = depth + 0.14; // lines the entire interior reveal & projects crisply on both Market Sq & Yard faces!
    const surroundGeo = new THREE.ExtrudeGeometry(fShape, {
      depth: surroundDepth,
      bevelEnabled: false,
      curveSegments: 28
    });
    surroundGeo.translate(0, 0, -surroundDepth / 2);
    surroundGeo.rotateY(Math.PI / 2);
    const stoneSurround = new THREE.Mesh(surroundGeo, mats.stone);
    stoneSurround.castShadow = true;
    stoneSurround.receiveShadow = true;
    root.add(stoneSurround);
  }

  // 5. THE HERO RECUMBENT LIMESTONE LION STATUE atop the central plinth (facing right / SSE along High Street!)
  const lion = createRecumbentLionStatue(mats);
  lion.position.set(0, 6.31, 0);
  lion.rotation.y = Math.PI;
  root.add(lion);

  // 6. Heavy Double Wooden Brewery Gates (hinged inward so player can walk right through or toggle!)
  const gateH = 2.62;
  const leafW = archR - 0.04;

  const makeGateLeaf = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.14, 0, side * (archR - 0.02));

    const dir = -side; // grows inward toward center z=0
    const leaf = new THREE.Group();

    // Heavy vertical oak frame stiles
    const outerStile = new THREE.Mesh(new THREE.BoxGeometry(0.11, gateH, 0.13), mats.woodDark);
    outerStile.position.set(0, gateH / 2, dir * 0.065);
    leaf.add(outerStile);

    const innerStile = new THREE.Mesh(new THREE.BoxGeometry(0.11, gateH, 0.13), mats.woodDark);
    innerStile.position.set(0, gateH / 2, dir * (leafW - 0.065));
    leaf.add(innerStile);

    // Top, mid, bottom horizontal rails
    for (const ry of [0.18, 1.38, gateH - 0.12]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, leafW), mats.woodDark);
      rail.position.set(0, ry, dir * (leafW / 2));
      leaf.add(rail);
    }

    // Solid panelled lower half with raised bevel panel (Sale Catalogue: "pair of solid panelled doors")
    const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.12, leafW - 0.22), mats.woodOak);
    lowerPanel.position.set(0, 0.78, dir * (leafW / 2));
    leaf.add(lowerPanel);
    const lowerBevel = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.92, leafW - 0.38), mats.woodOak);
    lowerBevel.position.set(0, 0.78, dir * (leafW / 2));
    leaf.add(lowerBevel);

    // Solid panelled upper half with twin recessed Victorian raised panels (no open slats)
    const upperPanel = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.08, leafW - 0.22), mats.woodOak);
    upperPanel.position.set(0, 1.98, dir * (leafW / 2));
    leaf.add(upperPanel);
    // Center vertical muntin dividing upper door leaf into twin solid panels
    const muntin = new THREE.Mesh(new THREE.BoxGeometry(0.105, 1.12, 0.11), mats.woodDark);
    muntin.position.set(0, 1.98, dir * (leafW / 2));
    leaf.add(muntin);
    for (const subOffset of [0.27, 0.73]) {
      const uBevel = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.88, (leafW - 0.44) * 0.44), mats.woodOak);
      uBevel.position.set(0, 1.98, dir * (leafW * subOffset));
      leaf.add(uBevel);
    }

    // Wrought-iron strap hinges
    for (const hy of [0.45, 2.25]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.85), mats.ironDark);
      strap.position.set(0, hy, dir * 0.44);
      leaf.add(strap);
    }

    pivot.add(leaf);
    setShadow(pivot, true, true);
    return pivot;
  };

  const leftGatePivot = makeGateLeaf(-1);
  const rightGatePivot = makeGateLeaf(1);
  // Start swung invitingly open into the brewery yard!
  const openAngle = 1.32;
  leftGatePivot.rotation.y = openAngle;
  rightGatePivot.rotation.y = -openAngle;
  root.add(leftGatePivot);
  root.add(rightGatePivot);

  // 7. Realistic Semi-Transparent Climbing Ivy flowing from the curved wall up the left pier & crow-steps (matching archival panorama!)
  const ivyPts = [
    [-0.56, 2.55, -3.45, 1.25],
    [-0.58, 3.05, -3.22, 1.32],
    [-0.58, 3.52, -2.90, 1.28],
    [-0.56, 4.02, -2.55, 1.22],
    [-0.55, 4.55, -2.15, 1.15],
    [-0.54, 5.08, -1.72, 1.05],
    [-0.54, 5.55, -1.32, 0.92],
    [-0.55, 2.25, -2.85, 1.00],
    [-0.54, 1.65, -3.15, 0.88],
    // Subtle natural climbing ivy accent on the right pier (clear of notice board!)
    [-0.55, 1.55, 3.30, 0.90],
    [-0.56, 2.30, 3.18, 1.00],
    [-0.55, 3.05, 3.02, 0.95],
    [-0.54, 3.60, 2.82, 0.85]
  ];
  root.add(createIvyCluster(ivyPts, mats, 0.31, 41));

  // Vintage white brewery notice board mounted on right pier (visible in 014.png!)
  const pierNotice = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.72), mats.noticePoster);
  pierNotice.rotation.y = -Math.PI / 2;
  pierNotice.position.set(-depth / 2 - 0.015, 1.68, 2.45);
  root.add(pierNotice);

  setShadow(root, true, true);

  // Gate open/close animation controller
  let gatesOpen = true;
  let currentAngle = openAngle;

  return {
    group: root,
    toggleGates: () => {
      gatesOpen = !gatesOpen;
      return gatesOpen;
    },
    setGatesOpen: (open) => {
      gatesOpen = !!open;
      return gatesOpen;
    },
    isGatesOpen: () => gatesOpen,
    update: (dt) => {
      const target = gatesOpen ? openAngle : 0.0;
      currentAngle += (target - currentAngle) * Math.min(1, dt * 4.2);
      leftGatePivot.rotation.y = currentAngle;
      rightGatePivot.rotation.y = -currentAngle;
    },
    registerColliders: () => {
      root.updateWorldMatrix(true, true);
      root.traverse((child) => {
        if (child.userData && child.userData.isArchPierCollider) {
          colliders.addFromObject(child, 0.04, 'LionArchPier');
        }
      });
    }
  };
}
