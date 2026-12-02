import * as THREE from 'three';
import {
  createBrickBox,
  createWindow,
  createDoor,
  createGableRoof,
  createChimneyStack,
  createDownpipe,
  createGasLamp,
  setShadow
} from './archHelpers.js';
import { BREWERY_SE_LOCAL, STABLES_YARD_LAYOUT } from './mapLayout.js';

// Authentic Oak Beer Cask / Barrel (seen in 016.png!)
function createBeerBarrel(mats, { scale = 1.0, lying = false } = {}) {
  const g = new THREE.Group();
  // Bulged barrel profile using LatheGeometry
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

  // Iron hoops
  for (const [hy, hr] of [[-0.36, 0.262], [-0.18, 0.304], [0.18, 0.304], [0.36, 0.262]]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(hr, 0.014, 6, 16), mats.ironDark);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    g.add(hoop);
  }

  if (lying) {
    g.rotation.z = Math.PI / 2;
    g.position.y = 0.32 * scale;
  } else {
    g.position.y = 0.44 * scale;
  }
  g.scale.setScalar(scale);
  setShadow(g, true, true);
  return g;
}

// Authentic Edwardian Horse-Drawn Wooden Brewery Dray Cart loaded with casks!
function createBreweryDrayCart(mats) {
  const g = new THREE.Group();

  // Flatbed chassis
  const bed = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.14, 1.65), mats.woodDark);
  bed.position.y = 0.92;
  g.add(bed);

  // Side rails
  for (const sz of [-0.78, 0.78]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.12, 0.08), mats.woodOak);
    rail.position.set(0, 1.18, sz);
    g.add(rail);
    for (let sx = -1.4; sx <= 1.45; sx += 0.7) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.07), mats.woodDark);
      post.position.set(sx, 1.05, sz);
      g.add(post);
    }
  }

  // Front driver footboard & shafts
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 1.55), mats.woodDark);
  foot.position.set(-1.52, 1.16, 0);
  foot.rotation.z = 0.25;
  g.add(foot);

  for (const sz of [-0.45, 0.45]) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 2.2, 6), mats.woodOak);
    shaft.rotation.z = Math.PI / 2 + 0.12;
    shaft.position.set(-2.55, 0.76, sz);
    g.add(shaft);
  }

  // Four spoked wooden wheels with iron tires
  const makeWheel = (rad) => {
    const w = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.045, 8, 20), mats.woodOak);
    w.add(rim);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(rad + 0.032, 0.02, 6, 20), mats.ironDark);
    w.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.22, 10), mats.woodDark);
    hub.rotation.x = Math.PI / 2;
    w.add(hub);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, rad * 1.92, 6), mats.woodOak);
      spoke.rotation.z = a;
      w.add(spoke);
    }
    return w;
  };

  for (const [wx, wz, r] of [[-0.95, 0.90, 0.56], [-0.95, -0.90, 0.56], [0.95, 0.90, 0.68], [0.95, -0.90, 0.68]]) {
    const wheel = makeWheel(r);
    wheel.position.set(wx, r, wz);
    g.add(wheel);
  }

  // Load 4 wooden beer casks onto the dray bed
  for (const [bx, bz] of [[-0.65, -0.35], [-0.65, 0.35], [0.45, -0.35], [0.45, 0.35]]) {
    const b = createBeerBarrel(mats, { scale: 0.96, lying: true });
    b.position.set(bx, 1.30, bz);
    b.rotation.y = Math.PI / 2;
    g.add(b);
  }

  setShadow(g, true, true);
  return g;
}

// Helper to build a generic surveyed Brewery Building block with authentic brick, windows, doors & roof
function buildRangeBlock({
  xStart, xEnd, zStart, zEnd, height,
  pitchH = 2.0,
  roofSet = 'slateTile',
  brickType = 'brickBrewery',
  yardFace = 'negZ', // 'negZ' (SE range facing yard) | 'posZ' (NW range facing yard) | 'negX'
  floors = 2,
  windowStyle = 'diamond',
  windowLights = 3,
  hasDoors = true,
  mats,
  label = ''
}) {
  const g = new THREE.Group();
  const lenX = xEnd - xStart;
  const depZ = zEnd - zStart;
  const cx = (xStart + xEnd) / 2;
  const cz = (zStart + zEnd) / 2;

  const body = createBrickBox(lenX, height, depZ, mats, brickType);
  body.position.set(cx, height / 2, cz);
  body.userData.isBreweryCollider = true;
  body.userData.label = label;
  g.add(body);

  // Pitched roof running along X (rotate gableRoof 90° around Y)
  const roof = createGableRoof({
    width: depZ,
    length: lenX,
    pitchHeight: pitchH,
    overhangX: 0.24,
    overhangZ: 0.18,
    mats,
    roofSet,
    gableBrickType: brickType
  });
  roof.rotation.y = Math.PI / 2;
  roof.position.set(cx, height, cz);
  g.add(roof);

  // Yard-facing wall details (windows, doors, rainwater downpipes)
  const faceZ = yardFace === 'negZ' ? zStart - 0.02 : zEnd + 0.02;
  const faceRotY = yardFace === 'negZ' ? Math.PI : 0;

  const numBays = Math.max(1, Math.floor(lenX / 3.4));
  const baySpacing = lenX / (numBays + 0.35);

  for (let f = 0; f < floors; f++) {
    const wy = f === 0 ? 1.75 : (f * (height / floors) + (height / floors) * 0.52);
    if (wy > height - 0.7) continue;

    for (let i = 0; i < numBays; i++) {
      const wx = xStart + (i + 0.68) * baySpacing;
      if (f === 0 && hasDoors && i === 0) {
        const door = createDoor({ w: 1.45, h: 2.35, mats, isDouble: true, doorMat: mats.woodDark });
        door.position.set(wx, 0, faceZ);
        door.rotation.y = faceRotY;
        g.add(door);
      } else {
        const win = createWindow({
          w: windowLights === 3 ? 1.65 : 1.12,
          h: f === 0 ? 1.72 : 1.48,
          style: windowStyle,
          lights: windowLights,
          mats
        });
        win.position.set(wx, wy, faceZ);
        win.rotation.y = faceRotY;
        g.add(win);
      }
    }
  }

  // Cast-iron rainwater downpipe along yard wall (just like 016.png!)
  const pipe = createDownpipe(height, mats);
  pipe.position.set(xStart + 0.55, 0, yardFace === 'negZ' ? zStart - 0.08 : zEnd + 0.08);
  g.add(pipe);

  return g;
}

// Builds the Complete 1914 Valuation Survey (Ref 441) Lion Brewery Complex
// Local coordinates: Origin at Lion Archway center. +X runs deep NE into the brewery yard!
export function buildBreweryComplex(mats, colliders) {
  const root = new THREE.Group();
  root.name = 'LionBreweryComplex';
  const lights = [];

  // 1. Denner Hill Sarsen Stone Yard Paving (Sale Catalogue: "depth of about 230 feet, paved with Denner Hill stone")
  const cobbleMat = mats.makeTiledMat(mats.sets.cobble, 22, 6, 0.82, 0.055).clone();
  cobbleMat.color = new THREE.Color('#d2c7b2'); // warm buff-grey Chiltern Denner Hill sarsen stone
  const mainYard = new THREE.Mesh(new THREE.PlaneGeometry(79, 19), cobbleMat);
  mainYard.rotation.x = -Math.PI / 2;
  mainYard.position.set(39.5, 0.018, 2.8);
  mainYard.receiveShadow = true;
  root.add(mainYard);

  // Central drainage gutter strip & cast-iron grates running down the yard toward Back Lane
  for (let gx = 4; gx < 74; gx += 10) {
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.45), mats.ironDark);
    grate.position.set(gx, 0.024, 0.2);
    root.add(grate);
  }

  // 2. THE BREWERY HOUSE / MANAGER'S RESIDENCE (3-story corner house per 1914 Field Book p.8:
  //    Ground: Hall, Dining R, Kitchen, Scullery; 1st: Drawing R, 1 BR, Bath & WC; 2nd: 3 Bedrooms & Box Room!)
  {
    const bh = new THREE.Group();
    const w = 9.2, d = 8.2, h = 8.4;
    const cx = 4.6, cz = -7.8;

    const body = createBrickBox(w, h, d, mats, 'brickRed');
    body.position.set(cx, h / 2, cz);
    body.userData.isBreweryCollider = true;
    body.userData.label = 'BreweryHouse';
    bh.add(body);

    // Tall pitched slate roof with prominent brick gable facing Market Square (-X)!
    const roof = createGableRoof({
      width: d,
      length: w,
      pitchHeight: 3.4,
      overhangX: 0.25,
      overhangZ: 0.22,
      mats,
      roofSet: 'slateTile',
      gableBrickType: 'brickRed'
    });
    roof.rotation.y = Math.PI / 2;
    roof.position.set(cx, h, cz);
    bh.add(roof);

    // Tall brick chimney right on the Market-Square-facing gable apex (exact match to Photo 1 & 015.png!)
    const gableChimney = createChimneyStack({ w: 1.15, d: 0.82, h: 2.35, pots: 3, mats });
    gableChimney.rotation.y = Math.PI / 2;
    gableChimney.position.set(cx - w / 2 + 0.45, h + 2.45, cz);
    bh.add(gableChimney);

    // Rear chimney stack
    const rearChimney = createChimneyStack({ w: 0.95, d: 0.72, h: 2.0, pots: 2, mats });
    rearChimney.rotation.y = Math.PI / 2;
    rearChimney.position.set(cx + w / 2 - 0.6, h + 2.3, cz);
    bh.add(rearChimney);

    // Market Square (-X) Gable Wall details: angled corner bay window (Photo 1!) + upper sash window
    const bay = new THREE.Group();
    const bayBase = createBrickBox(0.9, 2.75, 2.5, mats, 'brickRed');
    bayBase.position.set(0, 1.38, 0);
    bay.add(bayBase);
    const bayWin = createWindow({ w: 1.9, h: 1.55, style: 'sash', lights: 3, mats });
    bayWin.rotation.y = -Math.PI / 2;
    bayWin.position.set(-0.46, 1.75, 0);
    bay.add(bayWin);
    const bayRoof = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 2.7), mats.slateRoof);
    bayRoof.position.set(0, 2.82, 0);
    bay.add(bayRoof);
    bay.position.set(cx - w / 2 - 0.42, 0, cz - 1.55);
    bh.add(bay);

    // Ground floor shop/office entrance next to archway (visible in 015.png!)
    const officeDoor = createDoor({ w: 1.1, h: 2.25, mats, hasFanlight: true, doorMat: mats.woodGreen });
    officeDoor.rotation.y = -Math.PI / 2;
    officeDoor.position.set(cx - w / 2 - 0.02, 0, cz + 1.65);
    bh.add(officeDoor);

    // 1st & 2nd floor sash windows on Market Square gable face (3-story Manager's Residence!)
    for (const wy of [4.65, 7.05]) {
      const wh = wy > 6 ? 1.32 : 1.55;
      const bhWin1 = createWindow({ w: 1.15, h: wh, style: 'sash', mats });
      bhWin1.rotation.y = -Math.PI / 2;
      bhWin1.position.set(cx - w / 2 - 0.02, wy, cz - 1.35);
      bh.add(bhWin1);

      const bhWin2 = createWindow({ w: 1.15, h: wh, style: 'sash', mats });
      bhWin2.rotation.y = -Math.PI / 2;
      bhWin2.position.set(cx - w / 2 - 0.02, wy, cz + 1.45);
      bh.add(bhWin2);
    }

    // Duke Street (-Z) side windows across all 3 stories
    for (const wx of [cx - 2.3, cx + 0.1, cx + 2.4]) {
      for (const wy of [1.85, 4.65, 7.05]) {
        const sw = createWindow({ w: 1.15, h: wy > 6 ? 1.30 : 1.55, style: 'sash', mats });
        sw.rotation.y = Math.PI;
        sw.position.set(wx, wy, cz - d / 2 - 0.02);
        bh.add(sw);
      }
    }

    root.add(bh);
  }

  // =========================================================================
  // 3. SOUTHEAST RANGE (a–G) — Converging smoothly toward Back Lane per 1914 Surveyor Sketch!
  // =========================================================================
  const seRangeGroup = new THREE.Group();
  seRangeGroup.name = 'BrewerySERange';
  seRangeGroup.position.set(BREWERY_SE_LOCAL.lx, 0, BREWERY_SE_LOCAL.lz);
  seRangeGroup.rotation.y = BREWERY_SE_LOCAL.rotOffset;
  root.add(seRangeGroup);

  // (a) Washing Shed 1 fl (15' x 17' x H10' -> 4.6m x 5.2m x 3.05m)
  seRangeGroup.add(buildRangeBlock({
    xStart: 0.0, xEnd: 4.6, zStart: 2.2, zEnd: 7.4, height: 3.05, pitchH: 1.4,
    roofSet: 'slateTile', brickType: 'brickBrewery', yardFace: 'negZ',
    floors: 1, windowStyle: 'diamond', windowLights: 2, mats, label: 'a: Washing Shed'
  }));

  // (b) Boiler House 1 fl (20' x 20' x H10' -> 6.1m x 6.1m x 3.05m) + barrel vault & vent
  {
    const bhGroup = buildRangeBlock({
      xStart: 4.6, xEnd: 10.7, zStart: 1.4, zEnd: 7.5, height: 3.05, pitchH: 1.1,
      roofSet: 'slateTile', brickType: 'brickChimney', yardFace: 'negZ',
      floors: 1, windowStyle: 'diamond', windowLights: 2, mats, label: 'b: Boiler House'
    });
    seRangeGroup.add(bhGroup);

    const vaultGeo = new THREE.CylinderGeometry(2.25, 2.25, 5.4, 16, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    const vault = new THREE.Mesh(vaultGeo, mats.slateRoof);
    vault.position.set(7.65, 3.65, 4.45);
    vault.castShadow = true;
    seRangeGroup.add(vault);

    const smallVent = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.82, 1.1), mats.woodDark);
    smallVent.position.set(7.2, 6.2, 4.45);
    seRangeGroup.add(smallVent);
    const smallVentRoof = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.52, 4), mats.slateRoof);
    smallVentRoof.rotation.y = Math.PI / 4;
    smallVentRoof.position.set(7.2, 6.88, 4.45);
    seRangeGroup.add(smallVentRoof);
  }

  // THE 60-FOOT TALL TAPERED BRICK CHIMNEY SHAFT ("Shaft 60' high" = 18.3m!!)
  // Positioned on the outer SE flank beside Boiler House (b) & Main Brewhouse (c)
  const chimneyTopSeLocal = new THREE.Vector3(14.5, 18.7, 10.2);
  {
    const ch = new THREE.Group();
    ch.position.set(14.5, 0, 10.2);

    const ped = createBrickBox(2.35, 3.8, 2.35, mats, 'brickChimney');
    ped.position.y = 1.9;
    ped.userData.isBreweryCollider = true;
    ped.userData.label = '60ft Chimney Shaft';
    ch.add(ped);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.25, 2.55), mats.stone);
    collar.position.y = 3.85;
    ch.add(collar);

    const shaftH = 14.3;
    const shaftMat = mats.makeScaledBrick(mats.sets.brickChimney, 2.2, 7.5, 0.90);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.08, shaftH, 12), shaftMat);
    shaft.position.y = 3.95 + shaftH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    ch.add(shaft);

    const crownY = 3.95 + shaftH;
    const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.64, 0.28, 12), mats.brickChimney);
    ring1.position.y = crownY - 0.15;
    ch.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(0.90, 0.78, 0.34, 12), mats.brickChimney);
    ring2.position.y = crownY + 0.14;
    ch.add(ring2);

    const stoneCap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.92, 0.18, 12), mats.stone);
    stoneCap.position.y = crownY + 0.38;
    ch.add(stoneCap);

    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 10), mats.ironDark);
    flue.position.y = crownY + 0.44;
    ch.add(flue);

    setShadow(ch, true, true);
    seRangeGroup.add(ch);
  }

  // (c) MAIN 3-STORY BREWHOUSE TOWER (25' x 29' x H27' -> 7.6m x 8.8m x 8.23m)
  {
    const xStart = 10.7, xEnd = 18.3, zStart = 0.0, zEnd = 8.8, h = 8.23;
    const cx = (xStart + xEnd) / 2, cz = (zStart + zEnd) / 2;

    const bhTower = buildRangeBlock({
      xStart, xEnd, zStart, zEnd, height: h, pitchH: 3.1,
      roofSet: 'slateTile', brickType: 'brickBrewery', yardFace: 'negZ',
      floors: 3, windowStyle: 'diamond', windowLights: 3, mats, label: 'c: Main Brewhouse (3 fls)'
    });
    seRangeGroup.add(bhTower);

    // Painted weathered cream fascia sign on the Market-Square-facing (-X) gable wall
    const signPanel = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 2.05), mats.signBreweryGable);
    signPanel.rotation.y = -Math.PI / 2;
    signPanel.position.set(xStart - 0.03, h - 0.85, cz);
    seRangeGroup.add(signPanel);

    const gableVent = createWindow({ w: 1.25, h: 1.05, style: 'louvre', mats });
    gableVent.rotation.y = -Math.PI / 2;
    gableVent.position.set(xStart - 0.03, h + 1.25, cz);
    seRangeGroup.add(gableVent);

    // ICONIC ROOFTOP WOODEN LOUVRED STEAM LANTERN CUPOLA
    const lantern = new THREE.Group();
    lantern.position.set(cx - 0.8, h + 2.95, cz);

    const lBody = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.25, 2.2), mats.woodDark);
    lBody.position.y = 0.62;
    lantern.add(lBody);

    for (let sy = 0.22; sy <= 1.08; sy += 0.16) {
      const slatX = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.07, 2.28), mats.whitePaint);
      slatX.position.y = sy;
      lantern.add(slatX);
    }

    const lRoof = new THREE.Mesh(new THREE.ConeGeometry(1.95, 0.95, 4), mats.slateRoof);
    lRoof.rotation.y = Math.PI / 4;
    lRoof.position.y = 1.68;
    lantern.add(lRoof);

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.032, 2.3, 6), mats.ironDark);
    rod.position.y = 3.15;
    lantern.add(rod);

    setShadow(lantern, true, true);
    seRangeGroup.add(lantern);

    // Exterior Iron Sack-Hoist Beam & Pulley projecting out over the Brewery Yard on the 3rd floor
    const hoist = new THREE.Group();
    hoist.position.set(cx + 0.6, h - 0.65, zStart);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 1.45), mats.ironDark);
    beam.position.set(0, 0, -0.68);
    hoist.add(beam);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), mats.ironDark);
    brace.rotation.x = -0.65;
    brace.position.set(0, -0.45, -0.45);
    hoist.add(brace);
    const pulley = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 6, 12), mats.ironDark);
    pulley.rotation.y = Math.PI / 2;
    pulley.position.set(0, -0.22, -1.25);
    hoist.add(pulley);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 4.8, 6), mats.woodOak);
    rope.position.set(0, -2.6, -1.25);
    hoist.add(rope);
    seRangeGroup.add(hoist);

    // Wall-mounted gas lantern on Brewhouse (c) facing yard
    const cLamp = createGasLamp(mats, { isWallBracket: true });
    cLamp.group.position.set(cx, 3.6, -0.05);
    cLamp.group.rotation.y = Math.PI;
    seRangeGroup.add(cLamp.group);
    lights.push(cLamp.light);
  }

  // (d) 3-Story Brewery Continuation (1914 Survey: 52' x 18' x 27' -> 15.85m x 5.49m x 8.23m)
  seRangeGroup.add(buildRangeBlock({
    xStart: 18.29, xEnd: 34.14, zStart: 0.0, zEnd: 5.49, height: 8.23, pitchH: 2.3,
    roofSet: 'slateTile', brickType: 'brickBrewery', yardFace: 'negZ',
    floors: 3, windowStyle: 'diamond', windowLights: 3, mats, label: 'd: Brewery Range (3 fls)'
  }));

  // (e) 2-Story Brewery Extension (1914 Survey: 9' x 17' x 19' -> 2.74m x 5.18m x 5.79m)
  seRangeGroup.add(buildRangeBlock({
    xStart: 34.14, xEnd: 36.88, zStart: 0.0, zEnd: 5.18, height: 5.79, pitchH: 1.8,
    roofSet: 'clayTile', brickType: 'brickRed', yardFace: 'negZ',
    floors: 2, windowStyle: 'diamond', windowLights: 2, hasDoors: false, mats, label: 'e: Brewery (2 fls)'
  }));

  // (f) 2-Story Washing Floor (1914 Survey: 25' x 13' x 17' -> 7.62m x 3.96m x 5.18m)
  seRangeGroup.add(buildRangeBlock({
    xStart: 36.88, xEnd: 44.50, zStart: 0.0, zEnd: 3.96, height: 5.18, pitchH: 1.6,
    roofSet: 'clayTile', brickType: 'brickBrewery', yardFace: 'negZ',
    floors: 2, windowStyle: 'diamond', windowLights: 3, mats, label: 'f: Washing Floor (2 fls)'
  }));

  // (g) 2-Story Washing Floor (1914 Survey: 15' x 22' x 17' -> 4.57m x 6.71m x 5.18m) — flush with SW curb of Back Lane!
  seRangeGroup.add(buildRangeBlock({
    xStart: 44.50, xEnd: 49.07, zStart: 0.0, zEnd: 6.71, height: 5.18, pitchH: 1.9,
    roofSet: 'clayTile', brickType: 'brickRed', yardFace: 'negZ',
    floors: 2, windowStyle: 'diamond', windowLights: 2, mats, label: 'g: Washing Floor (Back Lane)'
  }));

  // Barrels stacked neatly outside Main Brewhouse (c) inside seRangeGroup
  [
    [11.6, -0.95, false, 1.05],
    [12.35, -1.02, false, 1.0],
    [13.15, -0.92, true, 1.0],
    [14.0, -0.88, false, 0.94],
    [11.98, -0.98, false, 0.92]
  ].forEach(([bx, bz, lying, sc], idx) => {
    const b = createBeerBarrel(mats, { scale: sc, lying });
    b.position.x = bx;
    b.position.z = bz;
    if (idx === 4) b.position.y += 0.88;
    seRangeGroup.add(b);
  });

  // =========================================================================
  // 4. NORTHWEST RANGE (h, I, k, l, m) — Exact 1914 Valuation Schedule (p.7) & Sale Catalogue!
  //    Total length from behind Manager's Residence (x=9.2) to Back Lane (x=71.8):
  //    h (25'=7.62m) + I (58'=17.68m) + k (34'=10.36m) + l (13'=3.96m) + m (75'=22.86m) = 205ft (62.5m)!
  // =========================================================================

  // (h) Bottling Store — TWO SURVEYED PARTS per 1914 Field Book p.7:
  //     Part 1 (rear/NW recess): 25' x 15' x 10' (7.62m x 4.57m x 3.2m, brick & tile)
  root.add(buildRangeBlock({
    xStart: 9.2, xEnd: 16.82, zStart: -9.2, zEnd: -4.63, height: 3.35, pitchH: 1.45,
    roofSet: 'clayTile', brickType: 'brickWarm', yardFace: 'posZ',
    floors: 1, windowStyle: 'diamond', windowLights: 2, hasDoors: false, mats, label: 'h: Bottling Store Rear (25x15)'
  }));

  //     Part 2 (yard-side beveled front): 20' x 11'6" x 10' (+ 10'6" beveled E end, ~13ft ridge per Sale Catalogue)
  {
    const hGroup = new THREE.Group();
    const hH = 3.65; // ~12-13 ft eaves/ridge matching Sale Catalogue & 1914 survey
    const hShape = new THREE.Shape();
    hShape.moveTo(9.2, 4.63);   // flush against Bottling Store rear wing
    hShape.lineTo(17.3, 4.63);
    hShape.lineTo(14.5, 1.95);  // 10'6" beveled corner tapering from 17'9" W to 10'6" E!
    hShape.lineTo(9.2, 1.95);
    hShape.closePath();

    const hGeo = new THREE.ExtrudeGeometry(hShape, { depth: hH, bevelEnabled: false });
    hGeo.rotateX(-Math.PI / 2);
    const hBrickMat = mats.makeScaledBrick(mats.sets.brickWarm, 0.45, 0.45);
    const hBody = new THREE.Mesh(hGeo, hBrickMat);
    hBody.castShadow = true;
    hBody.receiveShadow = true;
    hGroup.add(hBody);

    const hCol = new THREE.Mesh(new THREE.BoxGeometry(6.8, hH, 2.7));
    hCol.position.set(12.6, hH / 2, -3.3);
    hCol.visible = false;
    hCol.userData.isBreweryCollider = true;
    hCol.userData.label = 'h: Bottling Room (1 fl)';
    hGroup.add(hCol);

    const rShape = new THREE.Shape();
    rShape.moveTo(9.0, 4.75);
    rShape.lineTo(17.5, 4.75);
    rShape.lineTo(14.65, 1.80);
    rShape.lineTo(9.0, 1.80);
    rShape.closePath();
    const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: 0.22, bevelEnabled: false });
    rGeo.rotateX(-Math.PI / 2);
    const rMat = mats.makeTiledMat(mats.sets.clayTile, 0.5, 0.5, 0.80, 0.05);
    const hRoof = new THREE.Mesh(rGeo, rMat);
    hRoof.position.y = hH + 0.02;
    hRoof.castShadow = true;
    hRoof.receiveShadow = true;
    hGroup.add(hRoof);

    const hWin = createWindow({ w: 1.75, h: 1.65, style: 'diamond', lights: 3, mats });
    hWin.position.set(12.4, 1.72, -1.93);
    hGroup.add(hWin);

    const hDoor = createDoor({ w: 1.25, h: 2.25, mats, doorMat: mats.woodDark });
    hDoor.position.set(10.3, 0, -1.93);
    hGroup.add(hDoor);

    const hPipe = createDownpipe(hH, mats);
    hPipe.position.set(14.1, 0, -1.87);
    hGroup.add(hPipe);

    root.add(hGroup);
  }

  // (I) Wine & Spirit Store 1 fl (1914 Survey: B & T, 58' x 12' x 11' -> 17.68m x 3.66m x 3.35m)
  root.add(buildRangeBlock({
    xStart: 16.82, xEnd: 34.50, zStart: -9.2, zEnd: -5.54, height: 3.35, pitchH: 1.4,
    roofSet: 'clayTile', brickType: 'brickBrewery', yardFace: 'posZ',
    floors: 1, windowStyle: 'diamond', windowLights: 3, mats, label: 'I: Wine & Spirit Store (1 fl)'
  }));

  // (k) Hop Loft & Office / 2nd Spirit Store 2 fls (1914 Survey: B & T, 34' x 12' x 16' -> 10.36m x 3.66m x 4.88m)
  root.add(buildRangeBlock({
    xStart: 34.50, xEnd: 44.86, zStart: -9.2, zEnd: -5.54, height: 4.88, pitchH: 1.7,
    roofSet: 'clayTile', brickType: 'brickRed', yardFace: 'posZ',
    floors: 2, windowStyle: 'sash', windowLights: 1, mats, label: 'k: 2nd Spirit Store & Hop Loft (2 fls)'
  }));

  // Exterior wooden step-ladder & loft doorway on Yard face of k (Sale Catalogue: "Loft over approached by step-ladder from the Yard")
  {
    const loftStair = new THREE.Group();
    const doorX = 41.8, wallZ = -5.52, loftY = 2.62;
    const loftDoor = createDoor({ w: 1.05, h: 1.95, mats, doorMat: mats.woodDark });
    loftDoor.position.set(doorX, loftY, wallZ);
    loftStair.add(loftDoor);

    const landing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.95), mats.woodDark);
    landing.position.set(doorX, loftY - 0.04, wallZ + 0.48);
    loftStair.add(landing);
    for (const sx of [-0.58, 0.58]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, loftY, 0.10), mats.woodDark);
      post.position.set(doorX + sx, loftY / 2, wallZ + 0.88);
      loftStair.add(post);
    }

    const runX = 1.75;
    const stairLen = Math.hypot(runX, loftY);
    const stairAng = Math.atan2(loftY, runX);
    for (const sz of [wallZ + 0.20, wallZ + 0.80]) {
      const str = new THREE.Mesh(new THREE.BoxGeometry(stairLen, 0.14, 0.06), mats.woodOak);
      str.position.set(doorX - 0.65 - runX / 2, loftY / 2, sz);
      str.rotation.z = stairAng;
      loftStair.add(str);
    }
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      const t = i / (steps + 1);
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.60), mats.woodOak);
      tread.position.set(doorX - 0.65 - runX * (1 - t), loftY * t, wallZ + 0.50);
      loftStair.add(tread);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(stairLen + 0.1, 0.06, 0.06), mats.woodDark);
    rail.position.set(doorX - 0.65 - runX / 2, loftY / 2 + 0.88, wallZ + 0.84);
    rail.rotation.z = stairAng;
    loftStair.add(rail);
    const botPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.92, 0.09), mats.woodDark);
    botPost.position.set(doorX - 0.65 - runX, 0.46, wallZ + 0.84);
    loftStair.add(botPost);

    setShadow(loftStair, true, true);
    root.add(loftStair);
  }

  // (l) Office 2 fls (1914 Survey: B & T, 17'6" x 13' x 16' -> 3.96m along yard x 5.33m wide x 4.88m)
  root.add(buildRangeBlock({
    xStart: 44.86, xEnd: 48.82, zStart: -9.2, zEnd: -3.87, height: 4.88, pitchH: 1.8,
    roofSet: 'clayTile', brickType: 'brickRed', yardFace: 'posZ',
    floors: 2, windowStyle: 'sash', windowLights: 2, mats, label: 'l: Offices (2 fls)'
  }));

  // (m) Beer Store Range 2 fls (1914 Survey: B & T, 75' x 17'6" x 20' -> 22.86m x 5.33m x 6.10m — reaches Back Lane!)
  root.add(buildRangeBlock({
    xStart: 48.82, xEnd: 71.68, zStart: -9.2, zEnd: -3.87, height: 6.10, pitchH: 2.1,
    roofSet: 'clayTile', brickType: 'brickBrewery', yardFace: 'posZ',
    floors: 2, windowStyle: 'diamond', windowLights: 3, mats, label: 'm: Beer Store (2 fls)'
  }));

  // =========================================================================
  // 5. BREWERY YARD PROPS (Oak Beer Barrels, Dray Cart & Wall Gas Lanterns!)
  // =========================================================================
  const barrelSpots = [
    // Outside Bottling Room (H)
    [10.8, -1.15, false, 1.0],
    [11.55, -1.08, false, 0.95],
    [12.35, -1.12, true, 1.02],
    [13.15, -1.2, false, 0.96],
    // Outside Beer Store (M)
    [48.5, -2.9, false, 1.05],
    [49.3, -2.9, false, 1.05],
    [50.1, -2.95, true, 1.0],
    [51.2, -2.85, false, 0.98]
  ];
  barrelSpots.forEach(([bx, bz, lying, sc]) => {
    const b = createBeerBarrel(mats, { scale: sc, lying });
    b.position.x = bx;
    b.position.z = bz;
    root.add(b);
  });

  // Horse-drawn Brewery Dray Cart #1 parked neatly in the cobblestone yard
  const dray1 = createBreweryDrayCart(mats);
  dray1.position.set(24.0, 0, 1.5);
  dray1.rotation.y = 0.06;
  root.add(dray1);

  // Wall-mounted Victorian Yard Gas Lanterns illuminating the Brewery Yard at dusk!
  for (const [lx, ly, lz, ry] of [
    [11.6, 2.75, -1.94, 0],
    [32.0, 3.6, -5.45, 0],
    [47.0, 3.6, -3.85, 0],
    [68.0, 3.6, -3.85, 0]
  ]) {
    const lamp = createGasLamp(mats, { isWallBracket: true });
    lamp.group.position.set(lx, ly, lz);
    lamp.group.rotation.y = ry;
    root.add(lamp.group);
    lights.push(lamp.light);
  }

  setShadow(root, true, true);

  return {
    group: root,
    lights,
    getChimneyTopWorld: () => {
      seRangeGroup.updateWorldMatrix(true, false);
      return chimneyTopSeLocal.clone().applyMatrix4(seRangeGroup.matrixWorld);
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
// 6. CROSS-BACK-LANE BREWERY STABLE & CART YARD (1914 Survey: N, P & O on NE side of Back Lane!)
//    Directly across Back Lane from Beer Store (M) & Washing Floor (G), linked by the red survey brace.
// =========================================================================
export function buildStablesAcrossBackLane(mats, colliders) {
  const root = new THREE.Group();
  root.name = 'BreweryStablesAcrossBackLane';
  root.position.set(STABLES_YARD_LAYOUT.x, 0, STABLES_YARD_LAYOUT.z);
  root.rotation.y = STABLES_YARD_LAYOUT.rotY;
  const lights = [];

  // Cobblestone Stable & Cart Yard paving meeting the NE curb of Back Lane seamlessly (extended to full 115ft O!)
  const yardCobbleMat = mats.makeTiledMat(mats.sets.cobble, 10, 12, 0.82, 0.055).clone();
  yardCobbleMat.color = new THREE.Color('#cfc4b0');
  const yardMesh = new THREE.Mesh(new THREE.PlaneGeometry(29.0, 36.0), yardCobbleMat);
  yardMesh.rotation.x = -Math.PI / 2;
  yardMesh.position.set(14.0, 0.016, 11.0);
  yardMesh.receiveShadow = true;
  root.add(yardMesh);

  // (N) 2-Story Stables & Hayloft (64' x 22' x H18' -> 19.5m x 6.7m x 5.5m)
  // Runs NE from Back Lane along the NW flank of the Stable Yard
  {
    const ns = STABLES_YARD_LAYOUT.stablesN;
    const sw = ns.xEnd - ns.xStart;
    const sd = ns.zEnd - ns.zStart;
    const cx = (ns.xStart + ns.xEnd) / 2;
    const cz = (ns.zStart + ns.zEnd) / 2;

    const stBody = createBrickBox(sw, ns.h, sd, mats, 'brickRed');
    stBody.position.set(cx, ns.h / 2, cz);
    stBody.userData.isStablesCollider = true;
    stBody.userData.label = 'N: Stables & Hayloft (2 fls)';
    root.add(stBody);

    const stRoof = createGableRoof({
      width: sd, length: sw, pitchHeight: 2.3,
      mats, roofSet: 'clayTile', gableBrickType: 'brickRed'
    });
    stRoof.rotation.y = Math.PI / 2;
    stRoof.position.set(cx, ns.h, cz);
    root.add(stRoof);

    // Stable doors & hayloft pitching doors facing +Z (SE into Stable & Cart Yard)
    for (let sx = 4.2; sx <= 17.5; sx += 4.3) {
      const sdDoor = createDoor({ w: 1.25, h: 2.15, mats, doorMat: mats.woodGreen });
      sdDoor.position.set(sx, 0, ns.zEnd + 0.02);
      root.add(sdDoor);

      const hayWin = createWindow({ w: 1.05, h: 1.15, style: 'louvre', mats });
      hayWin.position.set(sx, 3.9, ns.zEnd + 0.02);
      root.add(hayWin);
    }

    // Back Lane (-X) gable window overlooking the road
    const roadWin = createWindow({ w: 1.1, h: 1.35, style: 'sash', mats });
    roadWin.rotation.y = -Math.PI / 2;
    roadWin.position.set(ns.xStart - 0.02, 3.85, cz);
    root.add(roadWin);

    // Wall gas lantern mounted on Stables facing yard
    const stLamp = createGasLamp(mats, { isWallBracket: true });
    stLamp.group.position.set(9.5, 3.3, ns.zEnd + 0.05);
    stLamp.group.rotation.y = 0;
    root.add(stLamp.group);
    lights.push(stLamp.light);
  }

  // (P) 1-Story Harness Room (15' x 8'6" x H9' -> 4.6m along Back Lane x 2.6m deep x 2.75m)
  // Tucked cleanly into the corner of Stables (N) right along the NE curb of Back Lane!
  {
    const ps = STABLES_YARD_LAYOUT.harnessP;
    const pw = ps.xEnd - ps.xStart;
    const pd = ps.zEnd - ps.zStart;
    const cx = (ps.xStart + ps.xEnd) / 2;
    const cz = (ps.zStart + ps.zEnd) / 2;

    const pBody = createBrickBox(pw, ps.h, pd, mats, 'brickRed');
    pBody.position.set(cx, ps.h / 2, cz);
    pBody.userData.isStablesCollider = true;
    pBody.userData.label = 'P: Harness Room';
    root.add(pBody);

    const pRoof = createGableRoof({
      width: pw, length: pd, pitchHeight: 1.15,
      mats, roofSet: 'clayTile', gableBrickType: 'brickRed'
    });
    pRoof.position.set(cx, ps.h, cz);
    root.add(pRoof);

    // Door & window facing +X (into the Stable Yard)
    const pDoor = createDoor({ w: 0.98, h: 2.05, mats, doorMat: mats.woodDark });
    pDoor.rotation.y = Math.PI / 2;
    pDoor.position.set(ps.xEnd + 0.02, 0, cz - 0.9);
    root.add(pDoor);

    const pWin = createWindow({ w: 0.95, h: 1.05, style: 'sash', mats });
    pWin.rotation.y = Math.PI / 2;
    pWin.position.set(ps.xEnd + 0.02, 1.55, cz + 1.0);
    root.add(pWin);
  }

  // (o) Part 1: Linking Shed Wing (1914 Survey: 10' x 22' x 12' -> 3.05m x 6.71m x 3.66m between N and O!)
  {
    const or = STABLES_YARD_LAYOUT.shedsOReturn;
    const rw = or.xEnd - or.xStart;
    const rd = or.zEnd - or.zStart;
    const cx = (or.xStart + or.xEnd) / 2;
    const cz = (or.zStart + or.zEnd) / 2;

    const rBody = createBrickBox(rw, or.h, rd, mats, 'brickBrewery');
    rBody.position.set(cx, or.h / 2, cz);
    rBody.userData.isStablesCollider = true;
    rBody.userData.label = 'o: Shed Return (10x22)';
    root.add(rBody);

    const rRoof = createGableRoof({
      width: rd, length: rw, pitchHeight: 1.5,
      mats, roofSet: 'clayTile', gableBrickType: 'brickBrewery'
    });
    rRoof.rotation.y = Math.PI / 2;
    rRoof.position.set(cx, or.h, cz);
    root.add(rRoof);
  }

  // (o) Part 2: Open-Fronted Dray & Cart Sheds (1914 Survey: 115' x 16' x 12' -> 35.05m x 4.88m x 3.66m!)
  {
    const os = STABLES_YARD_LAYOUT.shedsO;
    const dep = os.xEnd - os.xStart;
    const lenZ = os.zEnd - os.zStart;
    const cx = (os.xStart + os.xEnd) / 2;
    const cz = (os.zStart + os.zEnd) / 2;
    const sh = os.h;

    // Solid brick rear wall along the NE edge (+X)
    const backWall = createBrickBox(0.45, sh, lenZ, mats, 'brickBrewery');
    backWall.position.set(os.xEnd - 0.22, sh / 2, cz);
    backWall.userData.isStablesCollider = true;
    backWall.userData.label = 'o: Dray & Cart Sheds (115x16)';
    root.add(backWall);

    // End gable walls
    for (const ez of [os.zStart, os.zEnd]) {
      const endWall = createBrickBox(dep, sh, 0.42, mats, 'brickBrewery');
      endWall.position.set(cx, sh / 2, ez);
      endWall.userData.isStablesCollider = true;
      root.add(endWall);
    }

    // Open-fronted heavy timber roof posts facing SW (-X into Stable Yard)
    for (let pz = 0.2; pz <= os.zEnd - 0.4; pz += 3.8) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, sh, 0.22), mats.woodDark);
      post.position.set(os.xStart + 0.22, sh / 2, pz);
      post.castShadow = true;
      root.add(post);
    }

    // Sloped clay-tile shed roof
    const shedRoof = createGableRoof({
      width: dep + 0.45, length: lenZ + 0.45, pitchHeight: 1.5,
      mats, roofSet: 'clayTile', gableBrickType: 'brickBrewery'
    });
    shedRoof.position.set(cx, sh, cz);
    root.add(shedRoof);

    // Oak beer barrels & Dray Cart #2 sheltered inside the Dray Sheds
    for (let bz = 3.0; bz <= 5.4; bz += 0.8) {
      const b = createBeerBarrel(mats, { scale: 1.04, lying: false });
      b.position.set(cx + 0.5, b.position.y, bz);
      root.add(b);
    }
    const dray2 = createBreweryDrayCart(mats);
    dray2.position.set(cx - 0.1, 0, 14.5);
    dray2.rotation.y = Math.PI / 2;
    root.add(dray2);

    // Yard gas lantern mounted on Dray Shed post
    const shedLamp = createGasLamp(mats, { isWallBracket: true });
    shedLamp.group.position.set(os.xStart + 0.1, 3.25, 11.0);
    shedLamp.group.rotation.y = -Math.PI / 2;
    root.add(shedLamp.group);
    lights.push(shedLamp.light);
  }

  // Brick boundary wall closing the SE side of the Stable & Cart Yard (matching OS map fence line!)
  const seWall = createBrickBox(22.6, 2.2, 0.38, mats, 'brickBrewery');
  seWall.position.set(11.3, 1.1, 28.34);
  seWall.userData.isStablesCollider = true;
  root.add(seWall);

  // Brick gate piers flanking the wide open carriage entrance from Back Lane into the Stable Yard
  for (const gz of [5.2, 27.9]) {
    const pier = createBrickBox(0.62, 2.35, 0.62, mats, 'brickRed');
    pier.position.set(0.3, 1.175, gz);
    pier.userData.isStablesCollider = true;
    root.add(pier);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.76), mats.stone);
    cap.position.set(0.3, 2.42, gz);
    root.add(cap);
  }

  // Cast-iron yard Hand Water Pump & Stone Horse Trough right outside the Stables (N)!
  const pump = new THREE.Group();
  pump.position.set(11.5, 0, 1.6);
  const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.25, 10), mats.ironDark);
  pCol.position.y = 0.62;
  pump.add(pCol);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 8), mats.ironDark);
  spout.rotation.z = Math.PI / 2.4;
  spout.position.set(-0.22, 0.92, 0);
  pump.add(spout);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), mats.ironDark);
  handle.rotation.z = -0.5;
  handle.position.set(0.26, 0.98, 0);
  pump.add(handle);
  const trough = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.45, 1.35), mats.stone);
  trough.position.set(-0.55, 0.22, 0);
  pump.add(trough);
  setShadow(pump, true, true);
  root.add(pump);

  setShadow(root, true, true);

  return {
    group: root,
    lights,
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
