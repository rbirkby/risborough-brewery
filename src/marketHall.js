import * as THREE from 'three';
import {
  createBrickBox,
  createWindow,
  createGasLamp,
  setShadow
} from './archHelpers.js';

// Builds an authentic reconstruction of the Princes Risborough Market House / Market Hall (Map Ref 509)
export function buildMarketHall(mats, colliders) {
  const root = new THREE.Group();
  root.name = 'MarketHall';

  // Dimensions matching exact modern Market Square survey (11.64m x 9.88m veranda) while keeping the original 1914 architecture!
  const coreW = 7.64; // along local X
  const coreD = 6.18; // along local Z
  const groundH = 2.85;
  const upperH = 2.35;
  const pierSize = 0.68;

  // 1. Cobblestone raised platform under the Market Hall & veranda (11.64m x 9.88m — exact same Denner Hill cobbles as the Brewery Yard!)
  const verW = coreW + 4.00;
  const verD = coreD + 3.70;
  const plinthCobbleMat = mats.makeTiledMat(mats.sets.cobble, 3.5, 3.0, 0.82, 0.055).clone();
  plinthCobbleMat.color = new THREE.Color('#d2c7b2');
  const plinthMats = [
    mats.stone,
    mats.stone,
    plinthCobbleMat,
    mats.stone,
    mats.stone,
    mats.stone
  ];
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(verW, 0.14, verD), plinthMats);
  plinth.position.y = 0.07;
  plinth.receiveShadow = true;
  root.add(plinth);

  // 2. Ground Floor Open Brick Arcade with Pointed Gothic/Tudor Arches (walkable underneath!)
  const cornerX = coreW / 2 - pierSize / 2;
  const cornerZ = coreD / 2 - pierSize / 2;

  const pierPositions = [
    [-cornerX, -cornerZ],
    [0, -cornerZ],
    [cornerX, -cornerZ],
    [-cornerX, cornerZ],
    [0, cornerZ],
    [cornerX, cornerZ]
  ];

  for (const [px, pz] of pierPositions) {
    const pier = createBrickBox(pierSize, groundH, pierSize, mats, 'brickRed');
    pier.position.set(px, groundH / 2 + 0.14, pz);
    root.add(pier);

    // Stone base plinth per pier
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(pierSize + 0.1, 0.22, pierSize + 0.1), mats.stone);
    pBase.position.set(px, 0.25, pz);
    root.add(pBase);

    // Register individual pier collision so player can walk right through the open arches!
    pier.userData.isCollider = true;
  }

  // Smooth rounded semicircular brick arch spandrels between piers (exact J.W. 1908 drawing & archival photo!)
  const addPointedArchSpandrel = (spanLen, height, thickness, x, y, z, rotY = 0) => {
    const shape = new THREE.Shape();
    const hw = spanLen / 2;
    shape.moveTo(-hw, 0);
    shape.lineTo(-hw, height);
    shape.lineTo(hw, height);
    shape.lineTo(hw, 0);
    // Smooth elliptical/semicircular arch cutout
    const archTop = height - 0.22;
    shape.absellipse(0, 0, hw, archTop, 0, Math.PI, false, 0);

    const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 16 });
    geo.translate(0, 0, -thickness / 2);
    const brickMat = mats.makeScaledBrick(mats.sets.brickRed, 0.45, 0.45);
    const mesh = new THREE.Mesh(geo, brickMat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  // Front (+Z) and Back (-Z) double pointed arches
  const baySpanX = cornerX - pierSize;
  for (const sideZ of [-cornerZ, cornerZ]) {
    addPointedArchSpandrel(baySpanX + 0.08, 1.35, 0.56, -cornerX / 2, 1.64, sideZ, 0);
    addPointedArchSpandrel(baySpanX + 0.08, 1.35, 0.56, cornerX / 2, 1.64, sideZ, 0);
  }
  // Left (-X) and Right (+X) wide single pointed arches
  const baySpanZ = coreD - pierSize * 2;
  for (const sideX of [-cornerX, cornerX]) {
    addPointedArchSpandrel(baySpanZ + 0.08, 1.45, 0.56, sideX, 1.54, 0, Math.PI / 2);
  }

  // Timber ceiling joists visible when looking up inside the Market Hall arcade!
  const arcadeCeiling = new THREE.Mesh(
    new THREE.BoxGeometry(coreW - 0.2, 0.14, coreD - 0.2),
    mats.woodDark
  );
  arcadeCeiling.position.y = groundH + 0.14;
  root.add(arcadeCeiling);

  for (let bx = -coreW / 2 + 0.7; bx <= coreW / 2 - 0.6; bx += 0.85) {
    const joist = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, coreD - 0.3), mats.woodDark);
    joist.position.set(bx, groundH + 0.02, 0);
    root.add(joist);
  }

  // Historic detail from Photo 1 & Photo 2: Wooden ladder leaning cleanly inside the open arcade!
  const ladder = new THREE.Group();
  const ladderLen = 2.94;
  for (const lx of [-0.22, 0.22]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, ladderLen, 0.07), mats.woodOak);
    rail.position.set(lx, ladderLen / 2, 0);
    ladder.add(rail);
  }
  for (let ry = 0.30; ry <= ladderLen - 0.24; ry += 0.32) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), mats.woodOak);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, ry, 0);
    ladder.add(rung);
  }
  // Lean cleanly backward (rotation.x = -0.24 ≈ 14°, standard 1:4 ladder angle) with level rungs (rotation.z = 0)
  // Feet rest flat on plinth (y = 0.14), top rests squarely against the rear brick arch spandrel!
  ladder.position.set(-1.75, 0.14, -coreD / 2 + 1.34);
  ladder.rotation.set(-0.24, 0, 0);
  root.add(ladder);

  // Vintage paper Market Notice posters pinned onto front brick piers (visible in Photo 1!)
  const poster1 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.64), mats.noticePoster);
  poster1.position.set(-cornerX, 1.55, cornerZ + pierSize / 2 + 0.015);
  root.add(poster1);

  const poster2 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.64), mats.noticePoster);
  poster2.position.set(cornerX, 1.55, cornerZ + pierSize / 2 + 0.015);
  root.add(poster2);

  const poster3 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.64), mats.noticePoster);
  poster3.rotation.y = -Math.PI / 2;
  poster3.position.set(-cornerX - pierSize / 2 - 0.015, 1.55, cornerZ);
  root.add(poster3);

  // 3. Wrap-around Lean-To Veranda Skirt Roof & Slender Perimeter Columns (Iconic signature!)
  const skirtYBot = 2.52;
  const skirtYTop = 3.28;
  const slateSkirtMat = mats.makeTiledMat(mats.sets.slateTile, 5, 1.6, 0.72, 0.04);

  // Build 4 mitered trapezoidal veranda roof slopes around the brick core
  const buildVerandaSkirt = () => {
    const g = new THREE.Group();
    const hw0 = coreW / 2 - 0.05, hd0 = coreD / 2 - 0.05;
    const hw1 = verW / 2, hd1 = verD / 2;

    const verts = new Float32Array([
      // Front (+Z)
      -hw1, skirtYBot, hd1,   hw1, skirtYBot, hd1,   hw0, skirtYTop, hd0,
      -hw1, skirtYBot, hd1,   hw0, skirtYTop, hd0,  -hw0, skirtYTop, hd0,
      // Back (-Z)
       hw1, skirtYBot, -hd1, -hw1, skirtYBot, -hd1, -hw0, skirtYTop, -hd0,
       hw1, skirtYBot, -hd1, -hw0, skirtYTop, -hd0,  hw0, skirtYTop, -hd0,
      // Right (+X)
       hw1, skirtYBot, hd1,   hw1, skirtYBot, -hd1,  hw0, skirtYTop, -hd0,
       hw1, skirtYBot, hd1,   hw0, skirtYTop, -hd0,  hw0, skirtYTop, hd0,
      // Left (-X)
      -hw1, skirtYBot, -hd1, -hw1, skirtYBot, hd1,  -hw0, skirtYTop, hd0,
      -hw1, skirtYBot, -hd1, -hw0, skirtYTop, hd0,  -hw0, skirtYTop, -hd0
    ]);

    const uvs = new Float32Array([
      0, 0, 1, 0, 0.82, 1,   0, 0, 0.82, 1, 0.18, 1,
      0, 0, 1, 0, 0.82, 1,   0, 0, 0.82, 1, 0.18, 1,
      0, 0, 1, 0, 0.82, 1,   0, 0, 0.82, 1, 0.18, 1,
      0, 0, 1, 0, 0.82, 1,   0, 0, 0.82, 1, 0.18, 1
    ]);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();

    const skirtMatDouble = slateSkirtMat.clone();
    skirtMatDouble.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geo, skirtMatDouble);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    // Timber eaves fascia & gutter beam along all 4 outer veranda edges
    const fasciaH = 0.14;
    const fFront = new THREE.Mesh(new THREE.BoxGeometry(verW + 0.08, fasciaH, 0.09), mats.woodDark);
    fFront.position.set(0, skirtYBot - 0.04, verD / 2);
    g.add(fFront);
    const fBack = fFront.clone();
    fBack.position.z = -verD / 2;
    g.add(fBack);
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(0.09, fasciaH, verD + 0.08), mats.woodDark);
    fRight.position.set(verW / 2, skirtYBot - 0.04, 0);
    g.add(fRight);
    const fLeft = fRight.clone();
    fLeft.position.x = -verW / 2;
    g.add(fLeft);

    return g;
  };
  root.add(buildVerandaSkirt());

  // Slender perimeter veranda posts (4 along X sides, 3 along Z sides)
  const postX = verW / 2 - 0.14;
  const postZ = verD / 2 - 0.14;
  const postCoords = [
    [-postX, postZ], [-postX / 3, postZ], [postX / 3, postZ], [postX, postZ],
    [-postX, -postZ], [-postX / 3, -postZ], [postX / 3, -postZ], [postX, -postZ],
    [-postX, 0], [postX, 0]
  ];
  for (const [px, pz] of postCoords) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, skirtYBot - 0.14, 10), mats.woodDark);
    col.position.set(px, (skirtYBot + 0.14) / 2, pz);
    col.castShadow = true;
    root.add(col);

    // Small stone plinth shoe at base of each post
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.18), mats.stone);
    shoe.position.set(px, 0.22, pz);
    root.add(shoe);

    // Capital collar
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.16), mats.woodDark);
    cap.position.set(px, skirtYBot - 0.08, pz);
    root.add(cap);
  }

  // 4. Upper Brick Chamber (1st Floor)
  const upperY = groundH + 0.14 + upperH / 2;
  const upperBox = createBrickBox(coreW, upperH, coreD, mats, 'brickRed');
  upperBox.position.y = upperY;
  root.add(upperBox);

  // Projecting brick eaves cornice below main roof
  const eavesCornice = new THREE.Mesh(
    new THREE.BoxGeometry(coreW + 0.38, 0.16, coreD + 0.38),
    mats.whitePaint
  );
  eavesCornice.position.y = groundH + 0.14 + upperH;
  root.add(eavesCornice);

  // Authentic Upper Floor Windows / Louvred Shutters matching all 4 photos!
  // Front (+Z, facing South/Market Square in Photo 1): Dark timber louvred shutter window
  const louvreFront = createWindow({ w: 1.05, h: 1.38, style: 'louvre', mats });
  louvreFront.position.set(0, upperY + 0.08, coreD / 2 + 0.02);
  root.add(louvreFront);

  // Back (-Z): Louvred shutter window
  const louvreBack = createWindow({ w: 1.05, h: 1.38, style: 'louvre', mats });
  louvreBack.position.set(0, upperY + 0.08, -coreD / 2 - 0.02);
  louvreBack.rotation.y = Math.PI;
  root.add(louvreBack);

  // Left (-X, facing West in Photo 3 & 015.png): Crisp white-framed tall sash window!
  const sashWest = createWindow({ w: 1.02, h: 1.42, style: 'sash', mats });
  sashWest.position.set(-coreW / 2 - 0.02, upperY + 0.08, 0);
  sashWest.rotation.y = -Math.PI / 2;
  root.add(sashWest);

  // Right (+X, facing Brewery): Tall white-framed sash window (seen in 015.png)
  const sashEast = createWindow({ w: 0.88, h: 1.42, style: 'sash', mats });
  sashEast.position.set(coreW / 2 + 0.02, upperY + 0.08, 0);
  sashEast.rotation.y = Math.PI / 2;
  root.add(sashEast);

  // 5. Main Hipped Welsh Slate Roof
  const roofBaseY = groundH + 0.14 + upperH + 0.06;
  const roofH = 2.15;
  const roofGeo = new THREE.CylinderGeometry(0.95, Math.hypot(coreW + 0.7, coreD + 0.7) * 0.5, roofH, 4);
  roofGeo.rotateY(Math.PI / 4);
  // Scale to rectangular aspect ratio
  roofGeo.scale((coreW + 0.72) / ((coreW + coreD) * 0.5 + 0.7), 1, (coreD + 0.72) / ((coreW + coreD) * 0.5 + 0.7));
  const hipRoofMat = mats.makeTiledMat(mats.sets.slateTile, 3.5, 2.2, 0.72, 0.05);
  const hipRoof = new THREE.Mesh(roofGeo, hipRoofMat);
  hipRoof.position.y = roofBaseY + roofH / 2;
  hipRoof.castShadow = true;
  hipRoof.receiveShadow = true;
  root.add(hipRoof);

  // 6. Iconic Square Clock & Open Bell Cupola!
  const cupolaY = roofBaseY + roofH - 0.12;
  const cupola = new THREE.Group();
  cupola.position.y = cupolaY;

  // Clock stage box (dark wood / lead clad)
  const clockBox = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.08, 1.38), mats.woodDark);
  clockBox.position.y = 0.54;
  cupola.add(clockBox);

  // Single Circular Clock Face on the Market Square (+Z) front face only (all other 3 faces remain plain dark wood/lead!)
  const clockGeo = new THREE.CircleGeometry(0.46, 24);
  const clockRimGeo = new THREE.TorusGeometry(0.46, 0.04, 8, 24);
  const face = new THREE.Mesh(clockGeo, mats.clockFace);
  face.position.set(0, 0.56, 0.70);
  cupola.add(face);

  const rim = new THREE.Mesh(clockRimGeo, mats.ironDark);
  rim.position.set(0, 0.56, 0.70);
  cupola.add(rim);

  // Live 3D Gilded Turret Clock Hands (continuously synced to current local time!)
  const handGoldMat = new THREE.MeshStandardMaterial({
    color: '#efd17a',
    emissive: new THREE.Color('#5a4212'),
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.78
  });

  const hourHandPivot = new THREE.Group();
  hourHandPivot.position.set(0, 0.56, 0.713);
  {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.275, 0.012), handGoldMat);
    shaft.position.y = 0.082; // extends from -0.055 (counterweight tail) to +0.22 (tip)
    hourHandPivot.add(shaft);
    const spade = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.068, 4), handGoldMat);
    spade.position.y = 0.235;
    spade.scale.set(1, 1, 0.35);
    hourHandPivot.add(spade);
  }
  cupola.add(hourHandPivot);

  const minuteHandPivot = new THREE.Group();
  minuteHandPivot.position.set(0, 0.56, 0.724);
  {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.405, 0.010), handGoldMat);
    shaft.position.y = 0.128; // extends from -0.075 (tail) to +0.33 (tip)
    minuteHandPivot.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.062, 4), handGoldMat);
    tip.position.y = 0.345;
    tip.scale.set(1, 1, 0.35);
    minuteHandPivot.add(tip);
  }
  cupola.add(minuteHandPivot);

  const clockCenterBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.024, 12), handGoldMat);
  clockCenterBoss.rotation.x = Math.PI / 2;
  clockCenterBoss.position.set(0, 0.56, 0.728);
  cupola.add(clockCenterBoss);

  const updateClock = () => {
    const now = new Date();
    const secs = now.getSeconds() + now.getMilliseconds() / 1000;
    const mins = now.getMinutes() + secs / 60;
    const hrs = (now.getHours() % 12) + mins / 60;
    // Clockwise around +Z facing Market Square is negative rotation.z
    minuteHandPivot.rotation.z = -(mins / 60) * Math.PI * 2;
    hourHandPivot.rotation.z = -(hrs / 12) * Math.PI * 2;
  };
  updateClock();

  // Moulded cornice ledge between clock box and open belfry
  const cShelf = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 1.62), mats.whitePaint);
  cShelf.position.y = 1.12;
  cupola.add(cShelf);

  // Open 4-post Belfry stage (dark weathered timber matching archival Market Square panorama!)
  const belfryH = 0.96;
  const bp = 0.50;
  for (const [bx, bz] of [[-bp, -bp], [bp, -bp], [-bp, bp], [bp, bp]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, belfryH, 0.14), mats.woodDark);
    post.position.set(bx, 1.18 + belfryH / 2, bz);
    cupola.add(post);
  }
  const bTop = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 1.26), mats.woodDark);
  bTop.position.y = 1.18 + belfryH;
  cupola.add(bTop);

  // Hanging Bronze Market Bell visible inside open belfry!
  const bellGroup = new THREE.Group();
  bellGroup.position.set(0, 1.18 + belfryH - 0.14, 0);
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.12), mats.woodDark);
  bellGroup.add(yoke);
  const bellCrown = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.bronzeBell);
  bellCrown.position.y = -0.16;
  bellGroup.add(bellCrown);
  const bellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.30, 0.38, 14), mats.bronzeBell);
  bellBody.position.y = -0.35;
  bellGroup.add(bellBody);
  const bellLip = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 8, 16), mats.bronzeBell);
  bellLip.rotation.x = Math.PI / 2;
  bellLip.position.y = -0.54;
  bellGroup.add(bellLip);
  cupola.add(bellGroup);

  // Pyramidal cupola cap & tall iron spire finial
  const capRoof = new THREE.Mesh(new THREE.ConeGeometry(0.98, 0.68, 4), mats.slateRoof);
  capRoof.rotation.y = Math.PI / 4;
  capRoof.position.y = 1.18 + belfryH + 0.40;
  cupola.add(capRoof);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.035, 1.15, 8), mats.ironDark);
  spire.position.y = 1.18 + belfryH + 1.12;
  cupola.add(spire);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), mats.bronzeBell);
  orb.position.y = 1.18 + belfryH + 0.85;
  cupola.add(orb);

  root.add(cupola);

  // 7. Prominent Wrought-Iron Bracket Gas Street Lamp with twin diagonal stay-rods above the central louvre shutter (exact J.W. 1908 drawing!)
  const bracketLamp = createGasLamp(mats, { isWallBracket: true });
  bracketLamp.group.position.set(0, upperY + 0.96, coreD / 2 + 0.28);
  bracketLamp.group.rotation.y = 0;
  root.add(bracketLamp.group);

  // Diagonal wrought-iron stay-rods & central brace supporting the cantilevered Market Hall lamp bracket
  for (const sx of [-1.25, 1.25]) {
    const p0 = new THREE.Vector3(sx, upperY + 0.65, coreD / 2 + 0.04);
    const p1 = new THREE.Vector3(0, upperY + 1.05, coreD / 2 + 0.78);
    const stayLen = p0.distanceTo(p1);
    const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, stayLen, 6), mats.ironDark);
    stay.position.copy(p0).add(p1).multiplyScalar(0.5);
    stay.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    root.add(stay);
  }
  {
    const p0 = new THREE.Vector3(0, upperY - 0.65, coreD / 2 + 0.04);
    const p1 = new THREE.Vector3(0, upperY + 0.92, coreD / 2 + 0.78);
    const braceLen = p0.distanceTo(p1);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, braceLen, 6), mats.ironDark);
    brace.position.copy(p0).add(p1).multiplyScalar(0.5);
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    root.add(brace);
  }

  // Vintage printed white Market Notice posters pasted onto the front brick arcade piers (visible in archival photo!)
  for (const px of [-cornerX, cornerX]) {
    const notice = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.68), mats.noticePoster);
    notice.position.set(px, 1.85, cornerZ + pierSize / 2 + 0.015);
    root.add(notice);
  }

  setShadow(root, true, true);

  return {
    group: root,
    lights: [bracketLamp.light],
    update: updateClock,
    registerColliders: () => {
      root.updateWorldMatrix(true, true);
      root.traverse((child) => {
        if (child.userData && child.userData.isCollider) {
          colliders.addFromObject(child, 0.02, 'MarketHallPier');
        }
      });
    }
  };
}
