import * as THREE from 'three';

// Shared 2D Oriented Bounding Box (OBB) collision registry for accurate walking around rotated historic buildings!
export class ColliderRegistry {
  constructor() {
    this.boxes = [];
  }

  addOBB(cx, cz, halfW, halfD, rotY = 0, label = '') {
    this.boxes.push({
      cx,
      cz,
      halfW: Math.max(0.05, halfW),
      halfD: Math.max(0.05, halfD),
      cos: Math.cos(rotY),
      sin: Math.sin(rotY),
      label
    });
  }

  // Register a Mesh's exact oriented 2D footprint in world space (handles arbitrary parent rotations cleanly!)
  addFromObject(obj, shrink = 0.06, label = '') {
    obj.updateWorldMatrix(true, false);
    if (!obj.geometry) return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    const lb = obj.geometry.boundingBox;
    if (!lb || lb.isEmpty()) return;

    const localCenter = new THREE.Vector3();
    const localSize = new THREE.Vector3();
    lb.getCenter(localCenter);
    lb.getSize(localSize);

    const worldPos = localCenter.applyMatrix4(obj.matrixWorld);
    const scale = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const tmpPos = new THREE.Vector3();
    obj.matrixWorld.decompose(tmpPos, quat, scale);

    // Extract world Y rotation (local +X projected onto XZ plane)
    const xAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
    const rotY = Math.atan2(-xAxis.z, xAxis.x);

    const halfW = (localSize.x * Math.abs(scale.x)) * 0.5 - shrink;
    const halfD = (localSize.z * Math.abs(scale.z)) * 0.5 - shrink;
    this.addOBB(worldPos.x, worldPos.z, halfW, halfD, rotY, label);
  }

  // Resolve horizontal movement for a player circle of radius r against all OBBs
  resolve(x, z, r = 0.42) {
    let nx = x;
    let nz = z;
    for (let pass = 0; pass < 3; pass++) {
      for (const b of this.boxes) {
        const dx = nx - b.cx;
        const dz = nz - b.cz;

        // World delta -> Box local frame (for rotation.y = rotY, local +X = (cos, -sin), local +Z = (sin, cos))
        const lx = dx * b.cos - dz * b.sin;
        const lz = dx * b.sin + dz * b.cos;

        const clx = Math.max(-b.halfW, Math.min(lx, b.halfW));
        const clz = Math.max(-b.halfD, Math.min(lz, b.halfD));
        const ox = lx - clx;
        const oz = lz - clz;
        const distSq = ox * ox + oz * oz;

        if (distSq < r * r) {
          let plx = lx;
          let plz = lz;
          if (distSq > 1e-6) {
            const d = Math.sqrt(distSq);
            const push = r - d;
            plx += (ox / d) * push;
            plz += (oz / d) * push;
          } else {
            // Inside box: push out nearest local edge
            const dRight = b.halfW - lx;
            const dLeft = lx + b.halfW;
            const dFront = b.halfD - lz;
            const dBack = lz + b.halfD;
            const m = Math.min(dRight, dLeft, dFront, dBack);
            if (m === dRight) plx = b.halfW + r;
            else if (m === dLeft) plx = -b.halfW - r;
            else if (m === dFront) plz = b.halfD + r;
            else plz = -b.halfD - r;
          }
          // Box local -> World coordinates
          nx = b.cx + plx * b.cos + plz * b.sin;
          nz = b.cz - plx * b.sin + plz * b.cos;
        }
      }
    }
    return { x: nx, z: nz };
  }
}

export function setShadow(obj, cast = true, receive = true) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
  return obj;
}

// Create a properly scaled brick wall box
export function createBrickBox(w, h, d, mats, brickType = 'brickRed') {
  const set = mats.sets[brickType] || mats.sets.brickRed;
  const rx = Math.max(0.5, w / 2.2);
  const ry = Math.max(0.5, h / 1.9);
  const rz = Math.max(0.5, d / 2.2);
  const matX = mats.makeScaledBrick(set, rz, ry);
  const matZ = mats.makeScaledBrick(set, rx, ry);
  const matTop = mats.stone;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    [matX, matX, matTop, matTop, matZ, matZ]
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Recessed Architectural Window (sash or diamond-leaded brewery 3-light!)
export function createWindow({
  w = 1.15,
  h = 1.65,
  style = 'sash', // 'sash' | 'diamond' | 'casement' | 'louvre'
  mats,
  lights = 1,
  frameMat = null,
  hasArchLintel = true
}) {
  const g = new THREE.Group();
  const fMat = frameMat || (style === 'diamond' ? mats.woodDark : mats.whitePaint);
  const glassMat = style === 'diamond' ? mats.windowGlassDiamond : mats.windowGlassSash;
  const depth = 0.14;

  // Recessed frame surround
  const frameT = 0.08;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, frameT, depth), fMat);
  topBar.position.set(0, h / 2 - frameT / 2, 0.02);
  g.add(topBar);

  const botBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, frameT, depth), fMat);
  botBar.position.set(0, -h / 2 + frameT / 2, 0.02);
  g.add(botBar);

  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(frameT, h, depth), fMat);
  leftBar.position.set(-w / 2 + frameT / 2, 0, 0.02);
  g.add(leftBar);

  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(frameT, h, depth), fMat);
  rightBar.position.set(w / 2 - frameT / 2, 0, 0.02);
  g.add(rightBar);

  // Projecting stone sill
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.11, 0.22), mats.stone);
  sill.position.set(0, -h / 2 - 0.04, 0.06);
  g.add(sill);

  // Segmental brick arch / stone lintel above
  if (hasArchLintel) {
    const lintelMat = style === 'diamond' ? mats.brickChimney : mats.stone;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.18, 0.12), lintelMat);
    lintel.position.set(0, h / 2 + 0.08, 0.04);
    g.add(lintel);
  }

  // Interior glazing or louvres
  if (style === 'louvre') {
    const back = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, h - 0.1, 0.04), mats.ironDark);
    back.position.set(0, 0, -0.02);
    g.add(back);
    const slats = Math.max(6, Math.round(h / 0.14));
    for (let i = 0; i < slats; i++) {
      const sy = -h / 2 + 0.12 + (i / (slats - 1)) * (h - 0.24);
      const slat = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.08, 0.05), mats.woodDark);
      slat.position.set(0, sy, 0.04);
      slat.rotation.x = 0.42;
      g.add(slat);
    }
  } else {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, h - 0.12), glassMat);
    pane.position.set(0, 0, 0.01);
    g.add(pane);

    // Extra vertical mullions for multi-light windows (e.g., 3-light brewery window in 016.png!)
    if (lights > 1) {
      for (let i = 1; i < lights; i++) {
        const mx = -w / 2 + (i / lights) * w;
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.075, h - 0.06, 0.11), fMat);
        mullion.position.set(mx, 0, 0.03);
        g.add(mullion);
      }
    }
  }

  setShadow(g, true, true);
  return g;
}

// Recessed Wooden Doorway
export function createDoor({
  w = 1.15,
  h = 2.25,
  mats,
  doorMat = null,
  hasFanlight = false,
  hasPediment = false,
  isDouble = false
}) {
  const g = new THREE.Group();
  const dMat = doorMat || mats.woodDark;

  // Frame
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.1, 0.16), mats.whitePaint);
  frame.position.set(0, h / 2, 0.02);
  g.add(frame);

  // Door leaf
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, h - 0.04, 0.10), dMat);
  leaf.position.set(0, h / 2, 0.06);
  g.add(leaf);

  // Subtle recessed panels / center split
  if (isDouble) {
    const split = new THREE.Mesh(new THREE.BoxGeometry(0.04, h - 0.04, 0.12), mats.ironDark);
    split.position.set(0, h / 2, 0.065);
    g.add(split);
  }

  // Stone threshold step
  const step = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.14, 0.36), mats.stone);
  step.position.set(0, 0.07, 0.14);
  g.add(step);

  if (hasFanlight) {
    const fan = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.38, 0.11), mats.windowGlassSash);
    fan.position.set(0, h + 0.22, 0.05);
    g.add(fan);
  }

  if (hasPediment) {
    // Classical Georgian triangular door pediment (like ivy house in Photo 2!)
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.72, 0);
    shape.lineTo(w * 0.72, 0);
    shape.lineTo(0, 0.52);
    shape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: false });
    const ped = new THREE.Mesh(pedGeo, mats.whitePaint);
    ped.position.set(0, h + (hasFanlight ? 0.44 : 0.08), -0.02);
    g.add(ped);
  }

  setShadow(g, true, true);
  return g;
}

// Pitched Gable Roof with solid gable triangles, overhanging eaves & ridge tiles
export function createGableRoof({
  width, // span across gable (X)
  length, // ridge run length (Z)
  pitchHeight,
  overhangX = 0.28,
  overhangZ = 0.32,
  mats,
  roofSet = 'clayTile',
  gableBrickType = 'brickRed',
  halfTimberGable = false
}) {
  const g = new THREE.Group();
  const halfW = width / 2 + overhangX;
  const slopeLen = Math.hypot(halfW, pitchHeight);
  const angle = Math.atan2(pitchHeight, halfW);
  const fullLen = length + overhangZ * 2;

  const set = mats.sets[roofSet] || mats.sets.clayTile;
  const roofMat = mats.makeTiledMat(
    set,
    Math.max(1, fullLen / 2.2),
    Math.max(1, slopeLen / 2.0),
    roofSet === 'slateTile' ? 0.72 : 0.84,
    0.05
  );

  // Two roof slopes
  const slopeGeo = new THREE.BoxGeometry(slopeLen, 0.16, fullLen);
  const leftSlope = new THREE.Mesh(slopeGeo, roofMat);
  leftSlope.position.set(-halfW / 2, pitchHeight / 2 + 0.04, 0);
  leftSlope.rotation.z = angle;
  g.add(leftSlope);

  const rightSlope = new THREE.Mesh(slopeGeo, roofMat);
  rightSlope.position.set(halfW / 2, pitchHeight / 2 + 0.04, 0);
  rightSlope.rotation.z = -angle;
  g.add(rightSlope);

  // Ridge beam / tiles
  const ridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, fullLen + 0.06, 6),
    roofSet === 'slateTile' ? mats.ironDark : mats.terracotta
  );
  ridge.rotation.x = Math.PI / 2;
  ridge.position.set(0, pitchHeight + 0.1, 0);
  g.add(ridge);

  // Gable brick triangles (front & back)
  const triShape = new THREE.Shape();
  triShape.moveTo(-width / 2, 0);
  triShape.lineTo(width / 2, 0);
  triShape.lineTo(0, pitchHeight);
  triShape.closePath();

  const gableMat = halfTimberGable
    ? mats.halfTimber
    : mats.makeScaledBrick(mats.sets[gableBrickType] || mats.sets.brickRed, 0.45, 0.45);

  const gableGeo = new THREE.ExtrudeGeometry(triShape, { depth: length, bevelEnabled: false });
  gableGeo.translate(0, 0, -length / 2);
  const gableMesh = new THREE.Mesh(gableGeo, gableMat);
  g.add(gableMesh);

  setShadow(g, true, true);
  return g;
}

// Traditional Brick Chimney Stack with Corbelled Crown & Terracotta Chimney Pots
export function createChimneyStack({ w = 1.0, d = 0.75, h = 2.1, pots = 2, mats }) {
  const g = new THREE.Group();
  const shaft = createBrickBox(w, h, d, mats, 'brickChimney');
  shaft.position.y = h / 2;
  g.add(shaft);

  // Corbelled brick courses at top
  const c1 = createBrickBox(w + 0.14, 0.14, d + 0.14, mats, 'brickChimney');
  c1.position.y = h - 0.14;
  g.add(c1);

  const c2 = createBrickBox(w + 0.24, 0.16, d + 0.24, mats, 'brickChimney');
  c2.position.y = h;
  g.add(c2);

  // Terracotta pots
  for (let i = 0; i < pots; i++) {
    const px = pots === 1 ? 0 : -w * 0.28 + (i / (pots - 1)) * (w * 0.56);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.62, 10), mats.terracotta);
    pot.position.set(px, h + 0.36, 0);
    g.add(pot);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.115, 0.10, 10), mats.terracotta);
    rim.position.set(px, h + 0.66, 0);
    g.add(rim);
  }

  setShadow(g, true, true);
  return g;
}

// Cast-iron rainwater downpipe with hopper & wall brackets (seen clearly in 016.png!)
export function createDownpipe(height, mats) {
  const g = new THREE.Group();
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, height, 8), mats.ironDark);
  pipe.position.y = height / 2;
  g.add(pipe);

  // Decorative rainwater hopper at top
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.08, 0.28, 4), mats.ironDark);
  hopper.rotation.y = Math.PI / 4;
  hopper.position.y = height - 0.12;
  g.add(hopper);

  // Collar brackets
  for (let y = 1.0; y < height - 0.5; y += 1.6) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 8), mats.ironDark);
    collar.position.y = y;
    g.add(collar);
  }

  setShadow(g, true, false);
  return g;
}

// Organic 3D Climbing Ivy Cluster
export function createIvyCluster(points, mats, radiusBase = 0.32, seed = 11) {
  const g = new THREE.Group();
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const leafGeo = new THREE.DodecahedronGeometry(1, 0);
  const ivyMats = [mats.ivyDark, mats.ivyMid, mats.ivyLight];

  for (const [px, py, pz, scaleMult = 1.0] of points) {
    const count = 8 + Math.floor(rand() * 5);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(leafGeo, ivyMats[Math.floor(rand() * ivyMats.length)]);
      const r = radiusBase * 0.56 * scaleMult * (0.65 + rand() * 0.65);
      m.scale.set(r * (0.9 + rand() * 0.45), r * (0.8 + rand() * 0.4), r * (0.55 + rand() * 0.35));
      m.position.set(
        px + (rand() - 0.5) * radiusBase * 1.65,
        py + (rand() - 0.5) * radiusBase * 1.65,
        pz + (rand() - 0.5) * radiusBase * 0.45
      );
      m.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
  }
  return g;
}

// Wooden Picket Fence
export function createPicketFence(length, height, mats) {
  const g = new THREE.Group();
  const rail1 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.06, 0.05), mats.woodOak);
  rail1.position.set(0, height * 0.3, 0);
  g.add(rail1);

  const rail2 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.06, 0.05), mats.woodOak);
  rail2.position.set(0, height * 0.78, 0);
  g.add(rail2);

  const count = Math.max(4, Math.floor(length / 0.16));
  for (let i = 0; i <= count; i++) {
    const x = -length / 2 + (i / count) * length;
    const picket = new THREE.Mesh(new THREE.BoxGeometry(0.085, height, 0.03), mats.woodOak);
    picket.position.set(x, height / 2, 0.025);
    g.add(picket);
  }
  setShadow(g, true, true);
  return g;
}

// Victorian Cast-Iron Gas Street Lamp (returns group + light reference)
export function createGasLamp(mats, { isWallBracket = false } = {}) {
  const g = new THREE.Group();
  let lanternY = 3.85;
  let lanternZ = 0;

  if (!isWallBracket) {
    // Tapered fluted iron lamppost
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 0.85, 8), mats.ironDark);
    base.position.y = 0.425;
    g.add(base);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.10, 2.7, 8), mats.ironDark);
    post.position.y = 2.15;
    g.add(post);

    // Ladder rest crossbar
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.045, 0.045), mats.ironDark);
    bar.position.y = 3.28;
    g.add(bar);
  } else {
    // Curved wrought-iron wall bracket (mounted on Market Hall corner!)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.45, 0.08), mats.ironDark);
    g.add(plate);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.05, 6), mats.ironDark);
    arm.rotation.x = Math.PI / 2 - 0.35;
    arm.position.set(0, 0.28, 0.48);
    g.add(arm);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.85, 6), mats.ironDark);
    brace.rotation.x = Math.PI / 2 - 0.8;
    brace.position.set(0, -0.05, 0.36);
    g.add(brace);
    lanternY = 0.65;
    lanternZ = 0.92;
  }

  // Hexagonal glazed Victorian lantern head
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0, lanternY, lanternZ);

  const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.12, 6), mats.ironDark);
  bottomCap.position.y = -0.22;
  lanternGroup.add(bottomCap);

  const glassCore = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.14, 0.38, 6), mats.lampGlowMat);
  lanternGroup.add(glassCore);

  // Corner iron ribs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.42, 0.022), mats.ironDark);
    rib.position.set(Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18);
    lanternGroup.add(rib);
  }

  const topHood = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.24, 6), mats.ironDark);
  topHood.position.y = 0.30;
  lanternGroup.add(topHood);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.18, 6), mats.ironDark);
  finial.position.y = 0.48;
  lanternGroup.add(finial);

  const light = new THREE.PointLight('#ffaa44', 0.4, 15, 1.8);
  light.position.set(0, 0, 0);
  lanternGroup.add(light);

  g.add(lanternGroup);
  setShadow(g, true, false);
  return { group: g, light };
}
