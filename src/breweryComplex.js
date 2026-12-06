import * as THREE from 'three';
import {
  createBrickBox,
  createWindow,
  createDoor,
  createGableRoof,
  createChimneyStack,
  createDownpipe,
  createGasLamp,
  setShadow,
  markDetailNoShadow,
  createPolygonPrism,
  createQuadGableRoof,
  decoratePolygonEdge,
  createPolygonCollider,
  placeOpeningsAlongEdges,
  evenEdgeParams
} from './archHelpers.js';
import {
  BREWERY_PLAN_POLYS,
  BREWERY_YARD_SHIFT,
  STABLES_PLAN_POLYS,
  STABLES_YARD_LAYOUT,
  LION_ARCH_LOCAL,
  polyCentroid
} from './mapLayout.js';

// Authentic Oak Beer Cask / Barrel
function createBeerBarrel(mats, { scale = 1.0, lying = false } = {}) {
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

// Helper: build a brick wall segment + optional stone coping from p0 to p1 in 2D (x, z)
function createWallSegment(p0, p1, height, thickness, mats, brickType = 'brickRed', hasCoping = true, colliderFlag = 'isBreweryCollider') {
  const g = new THREE.Group();
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz);
  if (len < 0.08) return g;
  const cx = (p0[0] + p1[0]) / 2;
  const cz = (p0[1] + p1[1]) / 2;
  const rotY = Math.atan2(-dz, dx);

  const wall = createBrickBox(len + thickness * 0.4, height, thickness, mats, brickType);
  wall.position.set(cx, height / 2, cz);
  wall.rotation.y = rotY;
  if (colliderFlag) wall.userData[colliderFlag] = true;
  g.add(wall);

  if (hasCoping) {
    const coping = new THREE.Mesh(new THREE.BoxGeometry(len + thickness * 0.5, 0.10, thickness + 0.08), mats.stone);
    coping.position.set(cx, height + 0.05, cz);
    coping.rotation.y = rotY;
    g.add(coping);
  }
  return g;
}

// Helper: build an exact 4-corner trapezoidal/polygonal range block with exact fitted pitched roof & yard wall windows/doors!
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
  overhangEave = 0.22,
  overhangGable = 0.02,
  colliderFlag = 'isBreweryCollider',
  mats,
  label = ''
}) {
  const g = new THREE.Group();
  g.add(createPolygonPrism(pts, height, mats, brickType, 0.015));
  g.add(createQuadGableRoof({
    pA0: pts[0], pA1: pts[3],
    pB0: pts[1], pB1: pts[2],
    yBase: height,
    pitchH,
    overhangEave,
    overhangGable,
    roofSet,
    gableBrickType: brickType,
    mats
  }));

  if (yardEdgeIdx >= 0) {
    const p0 = pts[yardEdgeIdx];
    const p1 = pts[(yardEdgeIdx + 1) % pts.length];
    decoratePolygonEdge(g, p0, p1, {
      height, floors, windowStyle, windowLights, hasDoors, doorIndex, mats
    });
  }

  g.add(createPolygonCollider(pts, height, colliderFlag, label));
  return g;
}

// Helper: build a flat horizontal polygon mesh in 2D (x, z) space
function createFlatPolyMesh(pts, mat, y) {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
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

  // 1. Denner Hill Sarsen Stone Yard Paving (trimmed neatly inside Brewery plot, elevated & polygon-offset above roads)
  const cobbleMat = mats.makeTiledMat(mats.sets.cobble, 21, 5.5, 0.82, 0.055).clone();
  cobbleMat.color = new THREE.Color('#d2c7b2');
  cobbleMat.polygonOffset = true;
  cobbleMat.polygonOffsetFactor = -4;
  cobbleMat.polygonOffsetUnits = -4;
  const mainYard = new THREE.Mesh(new THREE.PlaneGeometry(75.5, 17.5), cobbleMat);
  mainYard.rotation.x = -Math.PI / 2;
  mainYard.position.set(37.6 + BREWERY_YARD_SHIFT.x, 0.042, 0.4 + BREWERY_YARD_SHIFT.z);
  mainYard.receiveShadow = true;
  root.add(mainYard);

  // Cobbled driveway threshold bridging smoothly under & behind the rotated Lion Archway into the main Brewery Yard
  const archApron = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 6.8), mats.makeTiledMat(mats.sets.cobble, 1.4, 2.0, 0.82, 0.055));
  archApron.rotation.order = 'YXZ';
  archApron.rotation.y = LION_ARCH_LOCAL.rotY;
  archApron.rotation.x = -Math.PI / 2;
  archApron.position.set(
    LION_ARCH_LOCAL.lx + 1.65 * Math.cos(LION_ARCH_LOCAL.rotY),
    0.044,
    LION_ARCH_LOCAL.lz - 1.65 * Math.sin(LION_ARCH_LOCAL.rotY)
  );
  archApron.receiveShadow = true;
  root.add(archApron);

  // Central drainage grates running down the yard toward Back Lane
  for (let gx = 6; gx < 73; gx += 10) {
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.45), mats.ironDark);
    grate.position.set(gx + BREWERY_YARD_SHIFT.x, 0.056, -0.35 + BREWERY_YARD_SHIFT.z);
    root.add(grate);
  }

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

    // Pitched slate roof with ridge running North (-Z) to South (+Z): eaves face Market Place (-X), gable faces South (+Z)!
    const pitchH = 3.15;
    const roof = createGableRoof({
      width: w,
      length: d,
      pitchHeight: pitchH,
      overhangX: 0.34,
      overhangZ: 0.14,
      mats,
      roofSet: 'slateTile',
      gableBrickType: 'brickRed'
    });
    roof.position.set(0, h, 0);
    bh.add(roof);

    // Crisp white-painted timber verge bargeboards on the South (+Z) gable & dark eaves gutter on Market Place (-X)!
    {
      const halfSpan = w / 2 + 0.34;
      const slopeLen = Math.hypot(halfSpan, pitchH);
      const slopeAng = Math.atan2(pitchH, halfSpan);
      for (const side of [-1, 1]) {
        const barge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.08, 0.16, 0.06), mats.whitePaint);
        barge.position.set(side * (halfSpan / 2), h + pitchH / 2 + 0.02, d / 2 + 0.14);
        barge.rotation.z = -side * slopeAng;
        bh.add(barge);
      }
      // Dark fascia board & half-round cast-iron eaves gutter along Market Place (-X) front
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, d + 0.30), mats.ironDark);
      fascia.position.set(-w / 2 - 0.30, h - 0.04, 0);
      bh.add(fascia);
      const gutter = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, d + 0.36, 8), mats.ironDark);
      gutter.rotation.x = Math.PI / 2;
      gutter.position.set(-w / 2 - 0.36, h - 0.06, 0);
      bh.add(gutter);

      // Black rainwater downpipe & two wrought-iron wall tie patress plates on the North (-Z) corner of Market Place face
      const frontPipe = createDownpipe(h - 0.06, mats);
      frontPipe.position.set(-w / 2 - 0.08, 0, -d / 2 + 0.12);
      bh.add(frontPipe);
      for (const py of [3.55, 6.20]) {
        const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 10), mats.ironDark);
        tie.rotation.z = Math.PI / 2;
        tie.position.set(-w / 2 - 0.02, py, -d / 2 + 0.38);
        bh.add(tie);
      }
    }

    // Authentic Corbelled Red-Brick Chimney Stacks on BOTH North (-Z) & South/Arch-Side (+Z) Gable Ends!
    const northChimney = createChimneyStack({ w: 1.32, d: 0.84, h: 2.55, pots: 3, mats });
    northChimney.position.set(-0.45, h + 2.38, -d / 2 + 0.72);
    bh.add(northChimney);

    // Prominent Arch-Side (South +Z) Gable Apex Chimney Stack with 3 Terracotta Pots (exact match to 1914 photo!)
    const southChimney = createChimneyStack({ w: 1.38, d: 0.86, h: 2.15, pots: 3, mats });
    southChimney.position.set(0.0, h + pitchH - 0.55, d / 2 - 0.44);
    bh.add(southChimney);

    // Helper: Lofty Victorian 1st-Floor Window with Signature White-Painted Scalloped Ogee-Arch Surround & Red-Brick Soldier Arch!
    const residenceCurtainMat = (mats.windowCurtainVariants && mats.windowCurtainVariants[1]) || mats.windowCurtainBacking;
    const createScallopedFirstFloorWindow = (winW, winH) => {
      const wg = new THREE.Group();
      // Subtle curtained Drawing Room interior backing behind the semi-transparent glass (prevents brick showing through!)
      const backing = new THREE.Mesh(
        new THREE.PlaneGeometry(winW - 0.12, winH - 0.12),
        residenceCurtainMat || mats.windowInteriorBacking
      );
      backing.position.set(0, 0, 0.006);
      wg.add(backing);

      const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.14, winH - 0.14), mats.windowGlassSash);
      glassPane.position.set(0, 0, 0.032);
      wg.add(glassPane);

      // Fine white Georgian sash glazing bars (vertical center + horizontal meeting rail + shutter louver hints)
      const meetRail = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.12, 0.055, 0.06), mats.whitePaint);
      meetRail.position.set(0, 0.02, 0.04);
      wg.add(meetRail);
      const centerBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, winH - 0.12, 0.05), mats.whitePaint);
      centerBar.position.set(0, 0, 0.035);
      wg.add(centerBar);
      for (const sx of [-winW * 0.24, winW * 0.24]) {
        const subBar = new THREE.Mesh(new THREE.BoxGeometry(0.025, winH - 0.16, 0.04), mats.whitePaint);
        subBar.position.set(sx, 0, 0.03);
        wg.add(subBar);
      }
      for (const sy of [-winH * 0.30, -winH * 0.14, winH * 0.18, winH * 0.33]) {
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.16, 0.022, 0.035), mats.whitePaint);
        hBar.position.set(0, sy, 0.03);
        wg.add(hBar);
      }

      // Signature Extruded White-Painted Victorian Scalloped / Ogee-Arched Timber Canopy Surround!
      const outerW = winW + 0.18;
      const outerH = winH + 0.16;
      const hw = outerW / 2, hh = outerH / 2;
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

      const surGeo = new THREE.ExtrudeGeometry(sShape, { depth: 0.10, bevelEnabled: false, curveSegments: 10 });
      const surround = new THREE.Mesh(surGeo, mats.whitePaint);
      surround.position.z = 0.01;
      wg.add(surround);

      // Moulded white top cornice cap & projecting white painted sill
      const topMold = new THREE.Mesh(new THREE.BoxGeometry(outerW + 0.08, 0.07, 0.15), mats.whitePaint);
      topMold.position.set(0, hh + 0.02, 0.07);
      wg.add(topMold);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(outerW + 0.12, 0.09, 0.18), mats.whitePaint);
      sill.position.set(0, -hh - 0.03, 0.08);
      wg.add(sill);

      // Flat splayed gauged red-brick soldier arch lintel directly above the white header!
      const brickArch = new THREE.Mesh(new THREE.BoxGeometry(outerW + 0.22, 0.24, 0.05), mats.brickWarm);
      brickArch.position.set(0, hh + 0.18, 0.015);
      wg.add(brickArch);

      markDetailNoShadow(wg);
      return wg;
    };

    // Helper: Cleaner, Shorter 2nd-Floor Georgian Sash Window (white painted sill, recessed white frame & upstairs curtains!)
    const createUpperGeorgianWindow = (winW, winH) => {
      const wg = createWindow({ w: winW, h: winH, style: 'sash', mats, hasArchLintel: false, hasCurtains: true });
      // Crisp white painted sill matching the real photo!
      const wSill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.26, 0.11, 0.23), mats.whitePaint);
      wSill.position.set(0, -winH / 2 - 0.04, 0.065);
      wg.add(wSill);
      return wg;
    };

    // GROUND FLOOR Market Place (-X): flat brick frontage — 2 tall 2-over-2 sashes + round-arched door with stone steps
    // (archival oblique photo: no bay window; windows toward Duke St, door toward Lion Arch corner)
    {
      const frontX = -w / 2 - 0.02;
      const plinthH = 0.40;
      const plinth = createBrickBox(0.20, plinthH, d + 0.10, mats, 'brickRed');
      plinth.position.set(-w / 2 - 0.08, plinthH / 2, 0);
      bh.add(plinth);

      const gWinW = 1.02;
      const gWinH = 1.68;
      const gWinY = plinthH + 0.16 + gWinH / 2;
      for (const wz of [-2.15, -0.05]) {
        const gw = createWindow({
          w: gWinW, h: gWinH, style: 'sash', lights: 2, mats, hasArchLintel: false
        });
        // Horizontal meeting rail for authentic 2-over-2 sash
        const meet = new THREE.Mesh(new THREE.BoxGeometry(gWinW - 0.12, 0.05, 0.08), mats.whitePaint);
        meet.position.set(0, 0.02, 0.055);
        gw.add(meet);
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
      const botStep = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.17, doorW + 0.58), mats.stone);
      botStep.position.set(-w / 2 - 0.34, 0.085, doorZ);
      bh.add(botStep);
      const topStep = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, doorW + 0.28), mats.stone);
      topStep.position.set(-w / 2 - 0.22, 0.255, doorZ);
      bh.add(topStep);
    }

    // Market Place (-X) 1ST FLOOR: Two lofty Victorian scalloped ogee-arched Drawing Room windows!
    for (const wz of [-1.75, 1.45]) {
      const f1Win = createScallopedFirstFloorWindow(1.56, 2.18);
      f1Win.rotation.y = -Math.PI / 2;
      f1Win.position.set(-w / 2 - 0.01, 4.48, wz);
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

      // Glazed French doors opening from 1st-floor Drawing Room onto the balcony (positioned 50% of the way toward the Market Square road!)
      const balDoor = createWindow({ w: 1.42, h: 2.02, style: 'sash', lights: 2, mats, hasCurtains: true });
      balDoor.position.set(-bW * 0.25, 1.08, -bD / 2 + 0.03);
      bal.add(balDoor);

      bh.add(bal);
    }

    // North / Duke Street (-Z) side windows across 3 stories (upstairs windows fitted with subtle Manager's Residence curtains!)
    for (const wx of [-2.1, 0.2, 2.4]) {
      for (const wy of [1.85, 4.55, 7.05]) {
        const sw = createWindow({ w: 1.12, h: wy > 6 ? 1.28 : 1.52, style: 'sash', mats, hasCurtains: wy > 3.0 });
        sw.rotation.y = Math.PI;
        sw.position.set(wx, wy, -d / 2 - 0.02);
        bh.add(sw);
      }
    }

    // Apply the Manager's Residence's own muted sage-olive curtain variant across its upstairs windows
    if (residenceCurtainMat) {
      bh.traverse((obj) => {
        if (obj.isMesh && obj.userData && obj.userData.isWindowBacking && obj.material === mats.windowCurtainBacking) {
          obj.material = residenceCurtainMat;
        }
      });
    }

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
        cwGroup.add(createWallSegment(
          curvePts[i], curvePts[i + 1], curvedWallH, 0.36, mats, 'brickRed', true, 'isBreweryCollider'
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

        for (const ry of [0.16, railH]) {
          const railBar = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.035, 0.035), mats.ironDark);
          railBar.position.set((ax + bx) / 2, ry, (az + bz) / 2);
          railBar.rotation.y = rAng;
          cwGroup.add(railBar);
        }
        const pickets = 3;
        for (let p = 0; p < pickets; p++) {
          const pt = (p + 0.5) / pickets;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, railH + 0.06, 6), mats.ironDark);
          post.position.set(ax + (bx - ax) * pt, railH / 2, az + (bz - az) * pt);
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
        const baseY = curvedWallH + 0.12 + t * 0.72;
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

  // 2a. Manager's Residence 2-Story Rear Wing / Kitchen & Scullery (exact 1899 Plan quad behind Flower Garden!)
  root.add(buildQuadRangeBlock({
    pts: P.residenceWing.pts,
    height: P.residenceWing.h,
    pitchH: 1.85,
    roofSet: 'slateTile',
    brickType: 'brickRed',
    yardEdgeIdx: 0,
    floors: 2,
    windowStyle: 'sash',
    windowLights: 2,
    hasDoors: true,
    mats,
    label: "Manager's Residence Rear Wing"
  }));

  // 2b. REALISTIC EDWARDIAN WALLED FLOWER GARDEN — EXACT 13-VERTEX 1899 SURVEY PLAN POLYGON!
  //     Sits on the YARD side of the Residence Wing & Rear Bottling Range, stretching from the tilted
  //     Residence out to the angled yard corner beside Wine & Spirit Stores!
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

    // 1. Exact Polygonal Manicured English Lawn filling the exact 13-vertex 1899 Garden footprint!
    const lawnShape = new THREE.Shape();
    gPts.forEach(([x, z], i) => {
      if (i === 0) lawnShape.moveTo(x, -z);
      else lawnShape.lineTo(x, -z);
    });
    lawnShape.closePath();
    const lawnGeo = new THREE.ExtrudeGeometry(lawnShape, { depth: 0.06, bevelEnabled: false });
    lawnGeo.rotateX(-Math.PI / 2);
    const lawnMat = mats.gardenLawn.clone();
    lawnMat.map = mats.gardenLawn.map.clone();
    lawnMat.map.repeat.set(0.32, 0.32);
    lawnMat.map.needsUpdate = true;
    const lawnMesh = new THREE.Mesh(lawnGeo, lawnMat);
    lawnMesh.position.y = 0.045;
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
    const eDx = gapMid.dx, eDz = gapMid.dz;
    const eNx = gapMid.nx, eNz = gapMid.nz;
    const eLen = 1; // unit tangent — flowerpot offsets use eDx/eLen

    // Build every wall segment, cutting out the mid-wall entrance opening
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
        if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.08) {
          fg.add(createWallSegment(p0, p1, wallH, 0.28, mats, 'brickRed', true, 'isBreweryCollider'));
        }
      }
      acc += len;
    }

    // Short brick jamb piers flanking the mid-wall garden entrance
    const gapA = wallPointAt(gapStart).p;
    const gapB = wallPointAt(gapEnd).p;
    for (const [px, pz] of [gapA, gapB]) {
      const pier = createBrickBox(0.36, wallH + 0.08, 0.36, mats, 'brickRed');
      pier.position.set(px, (wallH + 0.08) / 2, pz);
      pier.userData.isBreweryCollider = true;
      fg.add(pier);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.44), mats.stone);
      cap.position.set(px, wallH + 0.10, pz);
      fg.add(cap);
    }

    // 3. Golden Chiltern Pea-Gravel Winding Garden Path & Stepping Stones inside the polygonal garden!
    const pathY = 0.115;
    const pathCenter = [17.8 + yx, -5.05 + yz];
    // Path from mid-wall entrance through central sundial toward Residence wing
    const pathPts = [
      [eMid[0] - eNx * 0.55, eMid[1] - eNz * 0.55],
      pathCenter,
      [13.4 + yx, -5.65 + yz],
      [9.4 + yx, -6.45 + yz]
    ];
    for (let i = 0; i < pathPts.length - 1; i++) {
      const a = pathPts[i], b = pathPts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(len + 0.35, 0.03, 0.96), mats.gardenGravel);
      strip.position.set((a[0] + b[0]) / 2, pathY, (a[1] + b[1]) / 2);
      strip.rotation.y = ang;
      strip.receiveShadow = true;
      fg.add(strip);

      // Limestone stepping stones set into gravel path
      const steps = Math.max(2, Math.floor(len / 1.05));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.025, 9), mats.stone);
        st.scale.set(1.25, 1.0, 0.85);
        st.position.set(a[0] + (b[0] - a[0]) * t, pathY + 0.018, a[1] + (b[1] - a[1]) * t);
        st.rotation.y = ang;
        st.receiveShadow = true;
        fg.add(st);
      }
    }

    // Circular gravel apron & brick-edged circular Rose Island Bed + Carved Stone Sundial!
    const roseCx = pathCenter[0], roseCz = pathCenter[1];
    const centerRing = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.50, 0.032, 24), mats.gardenGravel);
    centerRing.position.set(roseCx, pathY + 0.004, roseCz);
    centerRing.receiveShadow = true;
    fg.add(centerRing);

    const roundBed = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.94, 0.14, 20), mats.gardenSoil);
    roundBed.position.set(roseCx, 0.14, roseCz);
    roundBed.receiveShadow = true;
    fg.add(roundBed);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const cb = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.15, 0.18), mats.terracotta);
      cb.position.set(roseCx + Math.cos(a) * 0.92, 0.155, roseCz + Math.sin(a) * 0.92);
      cb.rotation.y = -a;
      cb.rotation.z = 0.24;
      fg.add(cb);
    }

    // Carved Limestone Sundial Pedestal in center of rose bed
    {
      const sdPts = [
        new THREE.Vector2(0.01, 0.0), new THREE.Vector2(0.24, 0.0), new THREE.Vector2(0.22, 0.09),
        new THREE.Vector2(0.14, 0.18), new THREE.Vector2(0.10, 0.48), new THREE.Vector2(0.12, 0.72),
        new THREE.Vector2(0.20, 0.84), new THREE.Vector2(0.22, 0.90), new THREE.Vector2(0.01, 0.90)
      ];
      const ped = new THREE.Mesh(new THREE.LatheGeometry(sdPts, 14), mats.stone);
      ped.position.set(roseCx, 0.20, roseCz);
      fg.add(ped);
      const dialPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 14), mats.bronzeBell);
      dialPlate.position.set(roseCx, 1.11, roseCz);
      fg.add(dialPlate);
      const gnomon = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.12, 0.11), mats.bronzeBell);
      gnomon.position.set(roseCx, 1.17, roseCz);
      gnomon.rotation.x = 0.35;
      fg.add(gnomon);
    }

    // 4. Raised Dark-Loam Perimeter Flower Borders + Brick Curbing tucked along the polygonal walls!
    const addAngledBed = (a, b, depth = 0.92, offsetSign = 1) => {
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.8) return;
      const nx = (dz / len) * offsetSign;
      const nz = (-dx / len) * offsetSign;
      const cx = (a[0] + b[0]) / 2 + nx * (depth / 2 + 0.18);
      const cz = (a[1] + b[1]) / 2 + nz * (depth / 2 + 0.18);
      const ang = Math.atan2(-dz, dx);

      const bed = new THREE.Mesh(new THREE.BoxGeometry(len - 0.35, 0.12, depth), mats.gardenSoil);
      bed.position.set(cx, 0.12, cz);
      bed.rotation.y = ang;
      bed.receiveShadow = true;
      fg.add(bed);

      const nBricks = Math.max(4, Math.floor((len - 0.35) / 0.25));
      for (let i = 0; i < nBricks; i++) {
        const t = (i + 0.5) / nBricks;
        const bx = a[0] + dx * t + nx * (depth + 0.18);
        const bz = a[1] + dz * t + nz * (depth + 0.18);
        const br = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.20), mats.terracotta);
        br.position.set(bx, 0.15, bz);
        br.rotation.y = ang;
        br.rotation.z = 0.26;
        fg.add(br);
      }
    };

    // North cottage border along the Bottling Rear Range wall (facing +Z into garden)
    addAngledBed([12.6 + yx, -8.35 + yz], [22.2 + yx, -7.10 + yz], 1.05, -1);
    addAngledBed([22.2 + yx, -7.10 + yz], [28.2 + yx, -6.75 + yz], 0.95, -1);
    // No soil beds / terracotta edging on the yard face of the garden wall (keep the cobbles clear)

    // 5. Realistic Multi-Layer Botanical Perennials, Climbing Roses, Delphiniums, Foxgloves, Hydrangeas & Lavender
    const sprigPlane = new THREE.PlaneGeometry(1, 1);
    const leafMats = [mats.hedgeLeafDark, mats.hedgeLeafMid, mats.hedgeLeafLight, mats.foliageMid, mats.foliageLight];
    const stemMat = new THREE.MeshStandardMaterial({ color: '#395a28', roughness: 0.85 });
    const petalMats = {
      crimson:   new THREE.MeshStandardMaterial({ color: '#9e2838', roughness: 0.72 }),
      blush:     new THREE.MeshStandardMaterial({ color: '#e2a3b0', roughness: 0.70 }),
      cream:     new THREE.MeshStandardMaterial({ color: '#f0e7cf', roughness: 0.72 }),
      apricot:   new THREE.MeshStandardMaterial({ color: '#df985c', roughness: 0.72 }),
      delphBlue: new THREE.MeshStandardMaterial({ color: '#3b5eb8', roughness: 0.74 }),
      delphDeep: new THREE.MeshStandardMaterial({ color: '#5844a6', roughness: 0.74 }),
      lavender:  new THREE.MeshStandardMaterial({ color: '#7e62b5', roughness: 0.76 }),
      hydrangea: new THREE.MeshStandardMaterial({ color: '#8fb4db', roughness: 0.72 }),
      foxglove:  new THREE.MeshStandardMaterial({ color: '#c45488', roughness: 0.72 }),
      marigold:  new THREE.MeshStandardMaterial({ color: '#e09a26', roughness: 0.74 }),
      geranium:  new THREE.MeshStandardMaterial({ color: '#c43228', roughness: 0.72 })
    };

    const addLeafyTuft = (x, y, z, scale = 0.45, matIdx = 1, cards = 4) => {
      for (let i = 0; i < cards; i++) {
        const card = new THREE.Mesh(sprigPlane, leafMats[(matIdx + i) % 3]);
        const s = scale * (0.88 + gRand() * 0.28);
        card.scale.set(s, s * (0.85 + gRand() * 0.25), 1);
        card.position.set(x + (gRand() - 0.5) * scale * 0.28, y + s * 0.36, z + (gRand() - 0.5) * scale * 0.28);
        card.rotation.set((gRand() - 0.5) * 0.45, (i / cards) * Math.PI + gRand() * 0.4, (gRand() - 0.5) * 0.35);
        fg.add(card);
      }
    };

    const addRoseBush = (x, z, petalMat, scale = 1.0) => {
      const baseY = 0.17;
      addLeafyTuft(x, baseY, z, 0.56 * scale, 1, 5);
      const blooms = 4 + Math.floor(gRand() * 3);
      for (let b = 0; b < blooms; b++) {
        const ang = (b / blooms) * Math.PI * 2 + gRand() * 0.6;
        const rad = (0.10 + gRand() * 0.18) * scale;
        const bh = (0.36 + gRand() * 0.34) * scale;
        const bx = x + Math.cos(ang) * rad, bz = z + Math.sin(ang) * rad;
        const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, bh, 5), stemMat);
        cane.position.set((x + bx) / 2, baseY + bh / 2, (z + bz) / 2);
        cane.rotation.set((bz - z) * 0.7, 0, -(bx - x) * 0.7);
        fg.add(cane);
        const outer = new THREE.Mesh(new THREE.DodecahedronGeometry(0.072 * scale, 0), petalMat);
        outer.scale.set(1.1, 0.68, 1.1);
        outer.position.set(bx, baseY + bh, bz);
        fg.add(outer);
        const bud = new THREE.Mesh(new THREE.SphereGeometry(0.042 * scale, 6, 5), petalMat);
        bud.position.set(bx, baseY + bh + 0.025 * scale, bz);
        fg.add(bud);
      }
    };

    const addFlowerSpire = (x, z, petalMat, height = 1.18) => {
      const baseY = 0.17;
      addLeafyTuft(x, baseY, z, 0.42, 0, 3);
      for (let s = 0; s < 3; s++) {
        const sx = x + (gRand() - 0.5) * 0.22, sz = z + (gRand() - 0.5) * 0.22;
        const sh = height * (0.78 + gRand() * 0.32);
        const leanX = (gRand() - 0.5) * 0.12, leanZ = (gRand() - 0.5) * 0.12;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.018, sh, 5), stemMat);
        stem.position.set(sx + leanX * 0.5, baseY + sh / 2, sz + leanZ * 0.5);
        stem.rotation.set(leanZ, 0, -leanX);
        fg.add(stem);
        for (let f = 0; f < 7; f++) {
          const t = f / 6;
          const fy = baseY + sh * (0.42 + t * 0.56);
          const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068 - t * 0.036, 0), petalMat);
          fl.position.set(
            sx + leanX * (0.42 + t * 0.56) + (gRand() - 0.5) * 0.035,
            fy,
            sz + leanZ * (0.42 + t * 0.56) + (gRand() - 0.5) * 0.035
          );
          fg.add(fl);
        }
      }
    };

    const addLavenderBush = (x, z, scale = 1.0) => {
      const baseY = 0.16;
      addLeafyTuft(x, baseY, z, 0.48 * scale, 2, 4);
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2 + gRand() * 0.5;
        const r = (0.04 + gRand() * 0.22) * scale;
        const h = (0.34 + gRand() * 0.18) * scale;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.022 * scale, 0.14 * scale, 5), petalMats.lavender);
        spike.position.set(x + Math.cos(a) * r, baseY + h, z + Math.sin(a) * r);
        spike.rotation.set((gRand() - 0.5) * 0.32, 0, (gRand() - 0.5) * 0.32);
        fg.add(spike);
      }
    };

    const addHydrangea = (x, z, petalMat) => {
      const baseY = 0.17;
      addLeafyTuft(x, baseY, z, 0.72, 1, 5);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + gRand() * 0.4;
        const r = 0.12 + gRand() * 0.16;
        const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115 + gRand() * 0.03, 1), petalMat);
        dome.scale.set(1.1, 0.82, 1.1);
        dome.position.set(x + Math.cos(a) * r, baseY + 0.44 + gRand() * 0.16, z + Math.sin(a) * r);
        fg.add(dome);
      }
    };

    // Plantings along North cottage border (skipping bench alcove around x = 18.0)
    const northSpots = [
      [13.4, -7.85, 'spire', petalMats.delphBlue], [14.4, -7.65, 'hyd', petalMats.hydrangea],
      [15.4, -7.50, 'rose', petalMats.blush],      [16.3, -7.35, 'spire', petalMats.foxglove],
      [20.2, -6.95, 'spire', petalMats.delphDeep], [21.3, -6.82, 'rose', petalMats.crimson],
      [22.6, -6.70, 'hyd', petalMats.cream],       [24.0, -6.55, 'spire', petalMats.delphBlue],
      [25.3, -6.45, 'rose', petalMats.apricot],    [26.7, -6.38, 'spire', petalMats.foxglove]
    ];
    for (const [px, pz, kind, pm] of northSpots) {
      if (!pointInPolyXZ(px, pz, gPts)) continue;
      if (kind === 'spire') addFlowerSpire(px, pz, pm, 1.20);
      else if (kind === 'hyd') addHydrangea(px, pz, pm);
      else addRoseBush(px, pz, pm, 1.04);
      addLavenderBush(px, pz + 0.42, 0.85);
    }

    // Plantings inside the South yard brick wall (roses, lavender, marigolds & geraniums) — skip the entrance gap
    const southSpots = [
      [11.4, -3.72], [13.0, -3.55], [14.8, -3.40], [16.8, -3.22],
      [18.8, -3.05], [20.6, -3.02], [22.6, -3.40], [24.8, -3.82], [26.8, -4.18]
    ];
    southSpots.forEach(([sx0, sz0], i) => {
      const sx = sx0 + yx, sz = sz0 + yz;
      if (!pointInPolyXZ(sx, sz, gPts)) return;
      if (Math.hypot(sx - eMid[0], sz - eMid[1]) < 1.55) return;
      if (i % 2 === 0) {
        addRoseBush(sx, sz, [petalMats.crimson, petalMats.blush, petalMats.apricot, petalMats.cream][i % 4], 0.94);
      } else {
        addLavenderBush(sx, sz, 0.90);
        for (let m = 0; m < 4; m++) {
          const fl = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.052, 0),
            m % 2 === 0 ? petalMats.marigold : petalMats.geranium
          );
          fl.position.set(sx + (gRand() - 0.5) * 0.34, 0.34 + gRand() * 0.12, sz + (gRand() - 0.5) * 0.28);
          fg.add(fl);
        }
      }
    });

    // Front flower border right under the Manager's Residence South 1st-Floor Balcony
    for (const [bx, bz, pm] of [
      [2.2, -3.75, petalMats.crimson],
      [3.8, -3.55, petalMats.hydrangea],
      [5.4, -3.45, petalMats.blush],
      [7.2, -4.10, petalMats.apricot]
    ]) {
      if (pointInPolyXZ(bx, bz, gPts)) {
        if (pm === petalMats.hydrangea) addHydrangea(bx, bz, pm);
        else addRoseBush(bx, bz, pm, 0.96);
      }
    }

    // Climbing Roses on Timber Trellis against the tilted Manager's Residence East Wall!
    {
      const r0 = P.residence.pts[0]; // (6.78, -4.52)
      const r3 = P.residenceWing.pts[1]; // approx (7.6, -8.8)
      const tx0 = r0[0] + 0.18, tz0 = r0[1] - 0.25;
      const tDx = r3[0] - r0[0], tDz = r3[1] - r0[1];
      const tLen = Math.hypot(tDx, tDz);
      const tAng = Math.atan2(-tDz, tDx);
      const trel = new THREE.Group();
      trel.position.set(tx0 + tDx * 0.45, 0, tz0 + tDz * 0.45);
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
      for (let i = 0; i < 14; i++) {
        const rx = (gRand() - 0.5) * tLen * 0.72;
        const ry = 0.45 + gRand() * 1.85;
        const card = new THREE.Mesh(sprigPlane, leafMats[3 + (i % 2)]);
        const s = 0.48 + gRand() * 0.22;
        card.scale.set(s, s, 1);
        card.position.set(rx, ry, 0.08 + gRand() * 0.10);
        trel.add(card);
        if (i % 2 === 0) {
          const bloom = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.068, 0),
            i % 4 === 0 ? petalMats.crimson : petalMats.blush
          );
          bloom.position.set(rx, ry + 0.06, 0.16);
          trel.add(bloom);
        }
      }
      fg.add(trel);
    }

    // Central Circular Rose Island Bed around Sundial
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const pm = [petalMats.crimson, petalMats.cream, petalMats.blush, petalMats.apricot][i];
      addRoseBush(roseCx + Math.cos(a) * 0.52, roseCz + Math.sin(a) * 0.52, pm, 0.78);
    }

    // 6. Edwardian Oak & Wrought-Iron Garden Bench facing the Sundial
    {
      const gBench = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.44), mats.woodOak);
      seat.position.y = 0.45;
      gBench.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.38, 0.055), mats.woodOak);
      back.position.set(0, 0.74, -0.20);
      back.rotation.x = -0.18;
      gBench.add(back);
      for (const lx of [-0.60, 0.60]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.40), mats.ironDark);
        leg.position.set(lx, 0.225, 0);
        gBench.add(leg);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.05, 0.42), mats.ironDark);
        arm.position.set(lx, 0.64, -0.02);
        gBench.add(arm);
      }
      gBench.position.set(18.1 + yx, 0.09, -6.95 + yz);
      gBench.rotation.y = -0.08;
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
    floors: 1, windowStyle: 'diamond', windowLights: 2, mats, label: 'a: Cask Washing Shed'
  }));
  {
    const cwYard = P.caskWashing.pts;
    const tx = (cwYard[2][0] + cwYard[3][0]) / 2;
    const tz = (cwYard[2][1] + cwYard[3][1]) / 2 - 0.72;
    const gTank = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.92, 0.85),
      new THREE.MeshStandardMaterial({ color: '#8f989e', roughness: 0.45, metalness: 0.65 })
    );
    gTank.position.set(tx, 0.46, tz);
    gTank.castShadow = true;
    root.add(gTank);
  }

  // (b) Boiler Shed & Coal Place (tall brick range with curved barrel-vaulted roof rising just underneath the Brewhouse gable sign!)
  {
    const bp = P.boilerShed.pts;
    root.add(buildQuadRangeBlock({
      pts: bp, height: P.boilerShed.h, pitchH: 0.95,
      roofSet: 'slateTile', brickType: 'brickChimney', yardEdgeIdx: 2,
      floors: 2, windowStyle: 'diamond', windowLights: 2, mats, label: 'b: Boiler Shed & Coal Place'
    }));

    // Curved boiler house barrel vault aligned flush along Boiler Shed centerline, crowning at y = 7.10m just under the Brewhouse sign (y = 7.18m)!
    const mA = [(bp[0][0] + bp[3][0]) / 2, (bp[0][1] + bp[3][1]) / 2];
    const mB = [(bp[1][0] + bp[2][0]) / 2, (bp[1][1] + bp[2][1]) / 2];
    const bLen = Math.hypot(mA[0] - mB[0], mA[1] - mB[1]);
    const bAng = Math.atan2(-(mA[1] - mB[1]), mA[0] - mB[0]);
    const bCx = (mA[0] + mB[0]) / 2, bCz = (mA[1] + mB[1]) / 2;

    const vaultGeo = new THREE.CylinderGeometry(2.05, 2.05, bLen - 0.15, 20, 1, false, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    const vault = new THREE.Mesh(vaultGeo, mats.slateRoof);
    vault.position.set(bCx, 5.05, bCz);
    vault.rotation.y = bAng;
    vault.castShadow = true;
    vault.receiveShadow = true;
    root.add(vault);

    const smallVent = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.82, 1.1), mats.woodDark);
    smallVent.position.set(bCx - 2.6, 7.45, bCz);
    root.add(smallVent);
    const smallVentRoof = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.52, 4), mats.slateRoof);
    smallVentRoof.rotation.y = Math.PI / 4;
    smallVentRoof.position.set(bCx - 2.6, 8.12, bCz);
    root.add(smallVentRoof);
  }

  // COPPER & HOP BACK ROOM (exact 8-vertex rounded SW corner footprint from 1899 Plan!)
  {
    const crPts = P.copperRoom.pts;
    const crH = P.copperRoom.h;
    const [crCx, crCz] = polyCentroid(crPts);

    root.add(createPolygonPrism(crPts, crH, mats, 'brickBrewery', 0.02));
    root.add(createPolygonCollider(crPts, crH, 'isBreweryCollider', 'Copper & Hop Back Room'));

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
    root.add(cRoof);

    // Prominent aged copper steam flue hood rising from Copper Room
    const copperPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 2.2, 12), mats.copperAged);
    copperPipe.position.set(crCx + 0.3, crH + 1.2, crCz);
    root.add(copperPipe);
    const copperCap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.42, 12), mats.copperAged);
    copperCap.position.set(crCx + 0.3, crH + 2.45, crCz);
    root.add(copperCap);

    // Yard diamond window on straight yard face (p6 -> p7)
    const cp0 = crPts[6], cp1 = crPts[7];
    const cdx = cp1[0] - cp0[0], cdz = cp1[1] - cp0[1];
    const clen = Math.hypot(cdx, cdz);
    const crWin = createWindow({ w: 1.50, h: 1.55, style: 'diamond', lights: 3, mats });
    crWin.position.set((cp0[0] + cp1[0]) / 2, 2.55, (cp0[1] + cp1[1]) / 2 - 0.03);
    crWin.rotation.y = Math.atan2(cdz / clen, -cdx / clen);
    root.add(crWin);
  }

  // THE 60-FOOT TALL TAPERED BRICK CHIMNEY SHAFT ("Shaft 60' high" = 18.3m, tucked on outer SE flank of Boiler Shed!)
  const chimneyTopLocal = new THREE.Vector3(39.4 + BREWERY_YARD_SHIFT.x, 18.7, 9.4 + BREWERY_YARD_SHIFT.z);
  {
    const ch = new THREE.Group();
    ch.position.set(chimneyTopLocal.x, 0, chimneyTopLocal.z);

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
    root.add(ch);
  }

  // (c) LOFTY 4-STORIED BREWHOUSE TOWER ("BREWHOUSE WITH ARCHES UNDER" — exact 1899 Plan trapezoid!)
  {
    const bp = P.brewhouse.pts;
    const h = P.brewhouse.h;
    const [cx, cz] = polyCentroid(bp);

    root.add(buildQuadRangeBlock({
      pts: bp, height: h, pitchH: 2.9,
      roofSet: 'slateTile', brickType: 'brickBrewery', yardEdgeIdx: 2,
      floors: 4, windowStyle: 'diamond', windowLights: 2, hasDoors: false, mats, label: 'c: 4-Story Brewhouse Tower'
    }));

    // Ground-floor brick arches ("BREWHOUSE WITH ARCHES UNDER") aligned flush on exact yard face p2 -> p3!
    const y0 = bp[2], y1 = bp[3];
    const ydx = y1[0] - y0[0], ydz = y1[1] - y0[1];
    const ylen = Math.hypot(ydx, ydz);
    const ynx = ydz / ylen, ynz = -ydx / ylen;
    const yRotY = Math.atan2(ynx, ynz);

    for (const t of [0.27, 0.73]) {
      const ax = y0[0] + ydx * t + ynx * 0.04;
      const az = y0[1] + ydz * t + ynz * 0.04;
      const archG = new THREE.Group();
      archG.position.set(ax, 0, az);
      archG.rotation.y = yRotY;

      const archRecess = new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.50, 0.14), mats.ironDark);
      archRecess.position.y = 1.25;
      archG.add(archRecess);
      const archRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.13, 8, 16, Math.PI), mats.brickWarm);
      archRing.position.set(0, 2.34, 0.03);
      archG.add(archRing);
      const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.22), mats.stone);
      keystone.position.set(0, 3.36, 0.05);
      archG.add(keystone);
      root.add(archG);
    }

    // Painted weathered cream symmetrical 4-corner scalloped signboard on Market-Square-facing gable wall (p1 -> p2)!
    const g0 = bp[1], g1 = bp[2];
    const gdx = g1[0] - g0[0], gdz = g1[1] - g0[1];
    const glen = Math.hypot(gdx, gdz);
    const gnx = gdz / glen, gnz = -gdx / glen;
    const gRotY = Math.atan2(gnx, gnz);
    const gmx = (g0[0] + g1[0]) / 2, gmz = (g0[1] + g1[1]) / 2;

    const signPanel = new THREE.Mesh(new THREE.PlaneGeometry(5.85, 3.20), mats.signBreweryGable);
    signPanel.rotation.y = gRotY;
    signPanel.position.set(gmx + gnx * 0.045, h - 1.82, gmz + gnz * 0.045);
    root.add(signPanel);

    // Rooftop Wooden Louvred Steam Lantern Cupola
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
    root.add(lantern);

    // Exterior Iron Sack-Hoist Beam & Pulley projecting out over Brewery Yard
    const hoist = new THREE.Group();
    hoist.position.set((y0[0] + y1[0]) / 2, h - 0.75, (y0[1] + y1[1]) / 2);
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
    root.add(hoist);

    // Wall gas lantern on Brewhouse facing yard
    const cLamp = createGasLamp(mats, { isWallBracket: true });
    cLamp.group.position.set((y0[0] + y1[0]) / 2 + ynx * 0.05, 3.85, (y0[1] + y1[1]) / 2 + ynz * 0.05);
    cLamp.group.rotation.y = yRotY;
    root.add(cLamp.group);
    lights.push(cLamp.light);

    // Barrels neatly stacked outside Brewhouse yard face
    for (let i = 0; i < 4; i++) {
      const t = 0.18 + i * 0.22;
      const b = createBeerBarrel(mats, { scale: 0.96 + (i % 2) * 0.06, lying: i === 2 });
      b.position.x = y0[0] + ydx * t + ynx * 0.95;
      b.position.z = y0[1] + ydz * t + ynz * 0.95;
      root.add(b);
    }
  }

  // (d1) Engine Room — 3-Story Trapezoid
  root.add(buildQuadRangeBlock({
    pts: P.engineRoom.pts, height: P.engineRoom.h, pitchH: 2.35,
    roofSet: 'slateTile', brickType: 'brickRed', yardEdgeIdx: 2,
    floors: 3, windowStyle: 'diamond', windowLights: 2, mats, label: 'd: Engine Room (3 fls)'
  }));

  // (d2) Mash Tun & Hopper — 3-Story Trapezoid
  root.add(buildQuadRangeBlock({
    pts: P.mashTun.pts, height: P.mashTun.h, pitchH: 2.25,
    roofSet: 'slateTile', brickType: 'brickBrewery', yardEdgeIdx: 2,
    floors: 3, windowStyle: 'diamond', windowLights: 3, mats, label: 'd: Mash Tun & Hopper (3 fls)'
  }));

  // (f/g) Fermenting & Tun Room — 2-Story Trapezoid reaching Back Lane
  root.add(buildQuadRangeBlock({
    pts: P.fermenting.pts, height: P.fermenting.h, pitchH: 1.85,
    roofSet: 'clayTile', brickType: 'brickBrewery', yardEdgeIdx: 2,
    floors: 2, windowStyle: 'diamond', windowLights: 3, mats, label: 'f/g: Fermenting & Tun Room (2 fls)'
  }));

  // (g-wing) SE Back Lane L-Wing of Fermenting & Tun Room
  root.add(buildQuadRangeBlock({
    pts: P.tunWingL.pts, height: P.tunWingL.h, pitchH: 1.45,
    roofSet: 'clayTile', brickType: 'brickRed', yardEdgeIdx: 0,
    floors: 2, windowStyle: 'diamond', windowLights: 2, hasDoors: false, mats, label: 'g: Tun Room Back Lane L-Wing'
  }));

  // =========================================================================
  // 4. NORTH-WEST RANGE — EXACT 1899 SURVEY PLAN POLYGONS!
  //    Rear Bottling Range behind Garden -> Wine & Spirit Stores -> Chamfered Office -> Tapered 75ft Beer/Bottling Stores
  // =========================================================================
  root.add(buildQuadRangeBlock({
    pts: P.bottlingRearW.pts, height: P.bottlingRearW.h, pitchH: 1.4,
    roofSet: 'clayTile', brickType: 'brickWarm', yardEdgeIdx: 0,
    floors: 1, windowStyle: 'diamond', windowLights: 2, hasDoors: false, mats, label: 'h: Bottling Store Rear W'
  }));
  root.add(buildQuadRangeBlock({
    pts: P.bottlingRearM.pts, height: P.bottlingRearM.h + 0.04, pitchH: 1.4,
    roofSet: 'clayTile', brickType: 'brickWarm', yardEdgeIdx: 0,
    floors: 1, windowStyle: 'diamond', windowLights: 2, hasDoors: true, mats, label: 'h: Bottling Store Rear M'
  }));
  root.add(buildQuadRangeBlock({
    pts: P.bottlingRearE.pts, height: P.bottlingRearE.h, pitchH: 1.38,
    roofSet: 'clayTile', brickType: 'brickWarm', yardEdgeIdx: 0,
    floors: 1, windowStyle: 'diamond', windowLights: 2, hasDoors: false, mats, label: 'h: Bottling Store Rear E'
  }));

  // (I) Wine Store & 1st Spirit Store (1 fl)
  root.add(buildQuadRangeBlock({
    pts: P.wineStore.pts, height: P.wineStore.h, pitchH: 1.4,
    roofSet: 'clayTile', brickType: 'brickBrewery', yardEdgeIdx: 0,
    floors: 1, windowStyle: 'diamond', windowLights: 3, mats, label: 'I: Wine & 1st Spirit Store (1 fl)'
  }));

  // (k) 2nd Spirit Store & Hop Loft (2 fls) + Exterior Wooden Step-Ladder on exact yard wall!
  root.add(buildQuadRangeBlock({
    pts: P.spiritLoft.pts, height: P.spiritLoft.h, pitchH: 1.7,
    roofSet: 'clayTile', brickType: 'brickRed', yardEdgeIdx: 0,
    floors: 2, windowStyle: 'sash', windowLights: 1, mats, label: 'k: 2nd Spirit Store & Hop Loft (2 fls)'
  }));
  {
    // Place exterior wooden step-ladder & upper loft doorway flush on exact p0->p1 yard face of spiritLoft!
    const sp0 = P.spiritLoft.pts[0], sp1 = P.spiritLoft.pts[1];
    const sdx = sp1[0] - sp0[0], sdz = sp1[1] - sp0[1];
    const slen = Math.hypot(sdx, sdz);
    const snx = sdz / slen, snz = -sdx / slen;
    const sRotY = Math.atan2(snx, snz);

    const loftStair = new THREE.Group();
    loftStair.position.set(sp0[0] + sdx * 0.28, 0, sp0[1] + sdz * 0.28);
    loftStair.rotation.y = sRotY;

    const loftY = 2.62;
    const loftDoor = createDoor({ w: 1.05, h: 1.95, mats, doorMat: mats.woodDark });
    loftDoor.position.set(0, loftY, 0.02);
    loftStair.add(loftDoor);

    const landing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.95), mats.woodDark);
    landing.position.set(0, loftY - 0.04, 0.50);
    loftStair.add(landing);
    for (const sx of [-0.58, 0.58]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, loftY, 0.10), mats.woodDark);
      post.position.set(sx, loftY / 2, 0.90);
      loftStair.add(post);
    }

    const runX = 1.75;
    const stairLen = Math.hypot(runX, loftY);
    const stairAng = Math.atan2(loftY, runX);
    for (const sz of [0.22, 0.82]) {
      const str = new THREE.Mesh(new THREE.BoxGeometry(stairLen, 0.14, 0.06), mats.woodOak);
      str.position.set(-0.65 - runX / 2, loftY / 2, sz);
      str.rotation.z = stairAng;
      loftStair.add(str);
    }
    for (let i = 1; i <= 10; i++) {
      const t = i / 11;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.60), mats.woodOak);
      tread.position.set(-0.65 - runX * (1 - t), loftY * t, 0.52);
      loftStair.add(tread);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(stairLen + 0.1, 0.06, 0.06), mats.woodDark);
    rail.position.set(-0.65 - runX / 2, loftY / 2 + 0.88, 0.86);
    rail.rotation.z = stairAng;
    loftStair.add(rail);
    const botPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.92, 0.09), mats.woodDark);
    botPost.position.set(-0.65 - runX, 0.46, 0.86);
    loftStair.add(botPost);

    setShadow(loftStair, true, true);
    root.add(loftStair);
  }

  // (l) Chamfered 5-Sided Manager's & Lofty Office (2 fls, exact beveled yard corner from 1899 Plan!)
  {
    const op = P.office.pts; // [p0(BL-yard), p1(chamfer-top), p2(chamfer-bot), p3(MP-north), p4(BL-north)]
    const oh = P.office.h;
    root.add(createPolygonPrism(op, oh, mats, 'brickRed', 0.015));
    // Pitched clay-tile roof projecting cleanly over the chamfered corner like an overhanging porch eave!
    const roofB0 = [op[2][0], op[1][1] + (op[1][1] - op[0][1]) * 0.25];
    root.add(createQuadGableRoof({
      pA0: op[0], pA1: op[4],
      pB0: roofB0, pB1: op[3],
      yBase: oh, pitchH: 1.75, overhangEave: 0.22, overhangGable: 0.02,
      roofSet: 'clayTile', gableBrickType: 'brickRed', mats
    }));
    decoratePolygonEdge(root, op[0], op[1], {
      height: oh, floors: 2, windowStyle: 'sash', windowLights: 2, hasDoors: false, mats
    });
    // Entrance doorway tucked right into the beveled chamfer edge (p1 -> p2)!
    const cdx = op[2][0] - op[1][0], cdz = op[2][1] - op[1][1];
    const clen = Math.hypot(cdx, cdz);
    const oDoor = createDoor({ w: 1.05, h: 2.22, mats, doorMat: mats.woodGreen });
    oDoor.position.set((op[1][0] + op[2][0]) / 2 + (cdz / clen) * 0.03, 0, (op[1][1] + op[2][1]) / 2 + (-cdx / clen) * 0.03);
    oDoor.rotation.y = Math.atan2(cdz / clen, -cdx / clen);
    root.add(oDoor);
    root.add(createPolygonCollider(op, oh, 'isBreweryCollider', 'l: Offices (2 fls)'));
  }

  // (m) Tapered 75ft Beer / Bottling Stores (2 fls, exact 1899 Plan widening toward Back Lane!)
  root.add(buildQuadRangeBlock({
    pts: P.beerStore.pts, height: P.beerStore.h, pitchH: 2.1,
    roofSet: 'clayTile', brickType: 'brickBrewery', yardEdgeIdx: 0,
    floors: 2, windowStyle: 'diamond', windowLights: 3, mats, label: 'm: Beer / Bottling Stores (2 fls)'
  }));

  // =========================================================================
  // Survey note openings on adjoining-premises walls (valuation plan points E–F & G–H)
  //   "Six windows in wall E.F." + "6 ventilating gratings in Wall E.F."
  //   "Four windows in wall G.H."
  // =========================================================================
  {
    // Wall E→F outer (north) face: Wine Store → Spirit Loft → Office → Beer/Bottling Store
    // F = wineStore.pts[2], E = beerStore.pts[3]
    const wallEF = [
      [P.wineStore.pts[2], P.wineStore.pts[3]],
      [P.spiritLoft.pts[2], P.spiritLoft.pts[3]],
      [P.office.pts[3], P.office.pts[4]],
      [P.beerStore.pts[2], P.beerStore.pts[3]]
    ];
    const efWins = evenEdgeParams(6, 0.07).map((t) => ({
      kind: 'window', t, y: 1.72, w: 1.08, h: 1.28, style: 'diamond', lights: 2
    }));
    // Gratings offset between windows so they do not stack on the same bay centres
    const efGrates = evenEdgeParams(6, 0.11).map((t) => ({
      kind: 'grating', t: (t + 0.045) % 1, y: 0.52, w: 0.56, h: 0.36
    }));
    placeOpeningsAlongEdges(root, wallEF, [...efWins, ...efGrates], mats);

    // Wall G→H outer (south) face — CW edges so normals face adjoining premises (+Z)
    // G = fermenting.pts[0] (Back Lane), H = brewhouse.pts[1] (boiler junction)
    const wallGH = [
      [P.fermenting.pts[0], P.fermenting.pts[1]],
      [P.mashTun.pts[0], P.mashTun.pts[1]],
      [P.engineRoom.pts[0], P.engineRoom.pts[1]],
      [P.brewhouse.pts[0], P.brewhouse.pts[1]]
    ];
    const ghWins = evenEdgeParams(4, 0.12).map((t) => ({
      kind: 'window', t, y: 1.85, w: 1.15, h: 1.42, style: 'diamond', lights: 2
    }));
    placeOpeningsAlongEdges(root, wallGH, ghWins, mats);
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

  // Oak beer barrels tucked neatly along the Wine Store & Beer Store walls
  for (const [edge, ts] of [
    [[P.wineStore.pts[0], P.wineStore.pts[1]], [[0.22, false, 1.0], [0.30, false, 0.95], [0.38, true, 1.02]]],
    [[P.beerStore.pts[0], P.beerStore.pts[1]], [[0.68, false, 1.05], [0.72, false, 1.02], [0.76, true, 1.0], [0.80, false, 0.96]]]
  ]) {
    for (const [t, lying, sc] of ts) {
      const pt = edgePointAndNormal(edge[0], edge[1], t, 0.72);
      const b = createBeerBarrel(mats, { scale: sc, lying });
      b.position.x = pt.x;
      b.position.z = pt.z;
      root.add(b);
    }
  }

  // Horse-drawn Brewery Dray Cart #1 parked neatly in the cobblestone yard (clear of Copper Room & Flower Garden!)
  const dray1 = createBreweryDrayCart(mats);
  dray1.position.set(30.0 + BREWERY_YARD_SHIFT.x, 0, -0.5 + BREWERY_YARD_SHIFT.z);
  dray1.rotation.y = 0.05;
  root.add(dray1);

  // Wall-mounted Victorian Yard Gas Lanterns mounted FLUSH onto the exact NW building walls!
  for (const [p0, p1, t, ly] of [
    [P.wineStore.pts[0], P.wineStore.pts[1], 0.48, 2.55],
    [P.spiritLoft.pts[0], P.spiritLoft.pts[1], 0.62, 3.55],
    [P.office.pts[0], P.office.pts[1], 0.50, 3.55],
    [P.beerStore.pts[0], P.beerStore.pts[1], 0.25, 3.65]
  ]) {
    const m = edgePointAndNormal(p0, p1, t, 0.025);
    const lamp = createGasLamp(mats, { isWallBracket: true });
    lamp.group.position.set(m.x, ly, m.z);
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
    const gateSpan = Math.max(2.8, (zSouth - zNorth) - 0.56);
    const gateH = 2.65;

    const northPier = createBrickBox(0.55, 2.85, 0.40, mats, 'brickBrewery');
    northPier.position.set(gx, 1.425, zNorth + 0.20);
    northPier.userData.isBreweryCollider = true;
    bg.add(northPier);

    const southPier = createBrickBox(0.55, 2.85, 0.40, mats, 'brickBrewery');
    southPier.position.set(gx, 1.425, zSouth - 0.20);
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

  // 1. Exact Polygonal Denner Hill Stone Paved Yard (with curved SE boundary matching 1899 Plan!)
  const yardCobbleMat = mats.makeTiledMat(mats.sets.cobble, 0.35, 0.35, 0.82, 0.055).clone();
  yardCobbleMat.color = new THREE.Color('#cfc4b0');
  yardCobbleMat.polygonOffset = true;
  yardCobbleMat.polygonOffsetFactor = -4;
  yardCobbleMat.polygonOffsetUnits = -4;
  root.add(createFlatPolyMesh(S.yard.pts, yardCobbleMat, 0.042));

  // 2. Exact Polygonal Lot Two Enclosure of Grass / Garden ("W. EAST ESQ.") wrapping behind Dray Sheds & curved wall!
  const gardenMat = new THREE.MeshStandardMaterial({
    color: '#4f6b3a',
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  root.add(createFlatPolyMesh(S.garden.pts, gardenMat, 0.026));

  // Timber post-and-rail garden fence along the far NE boundary (W. EAST ESQ., pts[11] -> pts[0])
  {
    const f0 = S.garden.pts[11], f1 = S.garden.pts[0];
    const fdx = f1[0] - f0[0], fdz = f1[1] - f0[1];
    const fLen = Math.hypot(fdx, fdz);
    const fAng = Math.atan2(-fdz, fdx);
    const fCount = Math.max(4, Math.floor(fLen / 2.6));
    for (let i = 0; i <= fCount; i++) {
      const t = i / fCount;
      const fp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.15, 0.11), mats.woodDark);
      fp.position.set(f0[0] + fdx * t, 0.575, f0[1] + fdz * t);
      root.add(fp);
    }
    for (const fy of [0.42, 0.92]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(fLen, 0.09, 0.06), mats.woodOak);
      rail.position.set((f0[0] + f1[0]) / 2, fy, (f0[1] + f1[1]) / 2);
      rail.rotation.y = fAng;
      root.add(rail);
    }
  }

  // 3. (n) MODERN 2-STORY 7-STALL STABLES & HAY/STRAW LOFT (exact 1899 Plan trapezoid with REAL open stable doorways & recessed stalls!)
  {
    const stPts = S.stables.pts; // [p0(NE-yard), p1(SW-yard/BackLane), p2(SW-back), p3(NE-back)]
    const h = S.stables.h;
    const wallT = 0.34;
    const dw = 1.26, dh = 2.22;

    // 3 solid outer brick walls (Back Lane gable, NW rear wall, NE party wall)
    root.add(createWallSegment(stPts[1], stPts[2], h, wallT, mats, 'brickRed', false, null));
    root.add(createWallSegment(stPts[2], stPts[3], h, wallT, mats, 'brickRed', false, null));
    root.add(createWallSegment(stPts[3], stPts[0], h, wallT, mats, 'brickRed', false, null));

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

    // Build ground-floor yard brick piers BETWEEN the 4 REAL open stable doorway cutouts!
    const doorDists = [3.1, 7.35, 11.6, 15.85];
    let curS = 0;
    for (const dCenter of doorDists) {
      const segEnd = dCenter - dw / 2;
      if (segEnd - curS > 0.05) {
        root.add(createWallSegment(yardPt(curS), yardPt(segEnd), dh, wallT, mats, 'brickRed', false, null));
      }
      curS = dCenter + dw / 2;
    }
    if (ylen - curS > 0.05) {
      root.add(createWallSegment(yardPt(curS), yardPt(ylen), dh, wallT, mats, 'brickRed', false, null));
    }

    // Continuous solid upper brick wall above all 4 open doorways (y = dh .. h)
    const upperWall = createWallSegment(yardPt(0), yardPt(ylen), h - dh, wallT, mats, 'brickRed', false, null);
    upperWall.position.y = dh;
    root.add(upperWall);

    // Interior hayloft timber floor ceiling & dark stable interior back-drop so open doors show genuine 3D stall depth!
    {
      const stallFloorMat = new THREE.MeshStandardMaterial({ color: '#b49048', roughness: 0.94, metalness: 0.0 });
      const innerStallG = new THREE.Group();
      innerStallG.position.set(y0[0], 0, y0[1]);
      innerStallG.rotation.y = yRotY;

      const strawFloor = new THREE.Mesh(new THREE.BoxGeometry(ylen - 0.5, 0.08, 6.1), stallFloorMat);
      strawFloor.position.set(ylen / 2, 0.04, -3.35);
      strawFloor.receiveShadow = true;
      innerStallG.add(strawFloor);

      const loftCeiling = new THREE.Mesh(new THREE.BoxGeometry(ylen - 0.5, 0.16, 6.2), mats.woodDark);
      loftCeiling.position.set(ylen / 2, 2.65, -3.35);
      innerStallG.add(loftCeiling);

      // Dark oak wooden stall partition walls dividing the stalls inside!
      for (const partX of [1.1, 5.2, 9.45, 13.7, 17.8]) {
        const partWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.20, 4.2), mats.woodDark);
        partWall.position.set(partX, 1.10, -2.35);
        innerStallG.add(partWall);
      }
      root.add(innerStallG);
    }

    root.add(createQuadGableRoof({
      pA0: stPts[0], pA1: stPts[3],
      pB0: stPts[1], pB1: stPts[2],
      yBase: h, pitchH: 2.3, overhangEave: 0.24, overhangGable: 0.02,
      roofSet: 'clayTile', gableBrickType: 'brickRed', mats
    }));
    root.add(createPolygonCollider(stPts, h, 'isStablesCollider', 'n: Modern 7-Stall Stables (2 fls)'));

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

      root.add(bayG);

      if (i < 3) {
        const tw = (dist + 2.12) / ylen;
        const wx = y0[0] + ydx * tw + ynx * 0.02;
        const wz = y0[1] + ydz * tw + ynz * 0.02;
        const latWin = createWindow({ w: 1.22, h: 1.12, style: 'diamond', lights: 2, mats });
        latWin.position.set(wx, 1.82, wz);
        latWin.rotation.y = yRotY;
        root.add(latWin);
        const ventGrate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.06), mats.ironDark);
        ventGrate.position.set(wx + ynx * 0.02, 2.68, wz + ynz * 0.02);
        ventGrate.rotation.y = yRotY;
        root.add(ventGrate);
      }

      if (i !== 2) {
        const hayWin = createWindow({ w: 1.08, h: 1.18, style: 'diamond', lights: 2, mats });
        hayWin.position.set(sx, 4.05, sz);
        hayWin.rotation.y = yRotY;
        root.add(hayWin);
      }
    }

    root.userData.animatedHorses = animatedHorses;

    // Projecting Hay & Straw Loft Timber Staging + Iron Sack Hoist at bay 2!
    {
      const stageT = 11.6 / ylen;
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

      root.add(stageG);
    }

    // Back Lane gable iron lattice window (edge p1 -> p2)
    const bmX = (stPts[1][0] + stPts[2][0]) / 2;
    const bmZ = (stPts[1][1] + stPts[2][1]) / 2;
    const roadWin = createWindow({ w: 1.15, h: 1.35, style: 'diamond', lights: 2, mats });
    roadWin.rotation.y = -Math.PI / 2;
    roadWin.position.set(bmX - 0.02, 3.9, bmZ);
    root.add(roadWin);

    // Wall gas lantern mounted on Stables facing yard
    const stLamp = createGasLamp(mats, { isWallBracket: true });
    stLamp.group.position.set(y0[0] + ydx * 0.40 + ynx * 0.05, 3.3, y0[1] + ydz * 0.40 + ynz * 0.05);
    stLamp.group.rotation.y = yRotY;
    root.add(stLamp.group);
    lights.push(stLamp.light);
  }

  // 4. Two-Division Cart Shed with Sliding Doors & Loft Over (exact 1899 Plan trapezoid!)
  {
    const cp = S.cartShed.pts;
    const ch = S.cartShed.h;
    root.add(createPolygonPrism(cp, ch, mats, 'brickBrewery', 0.018));
    root.add(createQuadGableRoof({
      pA0: cp[0], pA1: cp[3],
      pB0: cp[1], pB1: cp[2],
      yBase: ch, pitchH: 1.70, overhangEave: 0.22, overhangGable: 0.0,
      roofSet: 'clayTile', gableBrickType: 'brickBrewery', mats
    }));
    root.add(createPolygonCollider(cp, ch, 'isStablesCollider', 'Cart Shed (Sliding Doors & Loft)'));

    const cx = (cp[0][0] + cp[1][0]) / 2, cz = (cp[0][1] + cp[1][1]) / 2;
    const track = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.09, 0.09), mats.ironDark);
    track.position.set(cx, 2.55, cz + 0.08);
    root.add(track);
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
    root.add(slideDoorG);
    const loftWin = createWindow({ w: 1.05, h: 1.05, style: 'louvre', mats });
    loftWin.position.set(cx, 3.65, cz + 0.02);
    root.add(loftWin);
  }

  // 5. Corner Store Room (exact 1899 Plan trapezoid tying Stables into NE Shed Range!)
  {
    const sp = S.storeRoom.pts;
    const sh = S.storeRoom.h;
    root.add(createPolygonPrism(sp, sh, mats, 'brickWarm', 0.015));
    root.add(createQuadGableRoof({
      pA0: sp[0], pA1: sp[3],
      pB0: sp[1], pB1: sp[2],
      yBase: sh, pitchH: 1.82, overhangEave: 0.22, overhangGable: 0.02,
      roofSet: 'clayTile', gableBrickType: 'brickWarm', mats
    }));
    root.add(createPolygonCollider(sp, sh, 'isStablesCollider', 'Corner Store Room (Loft over)'));

    // Survey point Z — one window on the store's NE return near corner B
    placeOpeningsAlongEdges(root, [[sp[3], sp[0]]], [{
      kind: 'window', t: 0.42, y: 1.65, w: 1.02, h: 1.22, style: 'diamond', lights: 2
    }], mats);
  }

  // Survey note openings on Lot Two wall A.B. (stables / cart shed / store rear to adjoining premises)
  //   "two windows X & Y in Wall A.B." + "8 ventilating gratings in Wall A.B."
  //   A = stables.pts[2], B = storeRoom.pts[3]; X on stables rear, Y on store rear
  {
    const wallAB = [
      [S.stables.pts[2], S.stables.pts[3]],
      [S.cartShed.pts[2], S.cartShed.pts[3]],
      [S.storeRoom.pts[2], S.storeRoom.pts[3]]
    ];
    const abLenParts = wallAB.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]));
    const abTotal = abLenParts.reduce((s, v) => s + v, 0) || 1;
    // X ≈ mid stables rear; Y ≈ mid store rear (plan labels)
    const tX = (abLenParts[0] * 0.48) / abTotal;
    const tY = (abLenParts[0] + abLenParts[1] + abLenParts[2] * 0.45) / abTotal;
    const abItems = [
      { kind: 'window', t: tX, y: 1.68, w: 1.08, h: 1.28, style: 'diamond', lights: 2 },
      { kind: 'window', t: tY, y: 1.68, w: 1.08, h: 1.28, style: 'diamond', lights: 2 }
    ];
    // Candidate grating stations; skip any that land on X/Y window centres
    const grateCandidates = [];
    for (let i = 0; i < 12 && grateCandidates.length < 8; i++) {
      const t = 0.05 + (i / 11) * 0.90;
      if (Math.abs(t - tX) < 0.045 || Math.abs(t - tY) < 0.045) continue;
      grateCandidates.push(t);
    }
    for (const t of grateCandidates.slice(0, 8)) {
      abItems.push({ kind: 'grating', t, y: 0.48, w: 0.54, h: 0.34 });
    }
    placeOpeningsAlongEdges(root, wallAB, abItems, mats);
  }

  // 6. (p) 1-Story Chamfered Men's / Harness Room (exact 5-vertex 1899 Plan polygon on Back Lane!)
  {
    const mp = S.mensRoom.pts;
    const mh = S.mensRoom.h;
    root.add(createPolygonPrism(mp, mh, mats, 'brickRed', 0.015));
    root.add(createQuadGableRoof({
      pA0: mp[0], pA1: mp[1],
      pB0: [mp[0][0], mp[2][1]], pB1: mp[2],
      yBase: mh, pitchH: 1.12, overhangEave: 0.16, overhangGable: 0.04,
      roofSet: 'clayTile', gableBrickType: 'brickRed', mats
    }));
    root.add(createPolygonCollider(mp, mh, 'isStablesCollider', "p: Men's Room / Harness Room"));

    const mCx = mp[0][0] + 0.02;
    const mCz = (mp[0][1] + mp[4][1]) / 2;
    const pDoor = createDoor({ w: 0.96, h: 2.02, mats, doorMat: mats.woodDark });
    pDoor.rotation.y = Math.PI / 2;
    pDoor.position.set(mCx, 0, mCz - 0.9);
    root.add(pDoor);
    const pWin = createWindow({ w: 0.95, h: 1.05, style: 'diamond', lights: 2, mats });
    pWin.rotation.y = Math.PI / 2;
    pWin.position.set(mCx, 1.55, mCz + 0.9);
    root.add(pWin);
  }

  // 7. (o) NE SHED RANGE (exact tilted 1899 Plan polygon: SUGAR STORE -> COVERED OPEN -> COOPERS SHOP -> DRAY SHEDS!)
  {
    const full = S.shedRangeAll.pts; // [p0(SE-outer), p1(SE-yard), p2(NW-yard), p3(NW-outer)]
    const sh = S.shedRangeAll.h;

    // Continuous pitched clay-tile roof following exact tilted ridge from Store Room to Dray Sheds SE end!
    root.add(createQuadGableRoof({
      pA0: full[0], pA1: full[1],
      pB0: full[3], pB1: full[2],
      yBase: sh, pitchH: 1.55, overhangEave: 0.24, overhangGable: 0.04,
      roofSet: 'clayTile', gableBrickType: 'brickBrewery', mats
    }));

    // Continuous solid brick rear wall along NE outer edge (full[3] -> full[0])
    root.add(createWallSegment(full[3], full[0], sh, 0.40, mats, 'brickBrewery', false, 'isStablesCollider'));
    // SE gable end wall closing Dray Sheds (full[0] -> full[1])
    root.add(createWallSegment(full[0], full[1], sh - 0.02, 0.38, mats, 'brickBrewery', false, 'isStablesCollider'));

    // Helper for enclosed bays (Sugar Store & Coopers Shop) using exact 1899 quad polygons!
    const buildEnclosedBay = (pts, brickType, isCooper, label) => {
      // pts = [SE-outer, SE-yard, NW-yard, NW-outer]; yard front = pts[1]->pts[2]
      root.add(createWallSegment(pts[1], pts[2], sh - 0.04, 0.28, mats, brickType, false, 'isStablesCollider'));
      root.add(createWallSegment(pts[0], pts[1], sh - 0.06, 0.24, mats, brickType, false, null));
      root.add(createWallSegment(pts[3], pts[2], sh - 0.06, 0.24, mats, brickType, false, null));

      const f0 = pts[1], f1 = pts[2];
      const fdx = f1[0] - f0[0], fdz = f1[1] - f0[1];
      const flen = Math.hypot(fdx, fdz);
      const fnx = fdz / flen, fnz = -fdx / flen; // points -X into Stable Yard
      const fRotY = Math.atan2(fnx, fnz);

      const eDoor = createDoor({ w: 1.05, h: 2.15, mats, doorMat: mats.woodDark });
      eDoor.position.set(f0[0] + fdx * 0.72 + fnx * 0.16, 0, f0[1] + fdz * 0.72 + fnz * 0.16);
      eDoor.rotation.y = fRotY;
      root.add(eDoor);

      const eWin = createWindow({ w: 1.08, h: 1.08, style: 'diamond', lights: 2, mats });
      eWin.position.set(f0[0] + fdx * 0.28 + fnx * 0.16, 1.95, f0[1] + fdz * 0.28 + fnz * 0.16);
      eWin.rotation.y = fRotY;
      root.add(eWin);

      if (isCooper) {
        const [ccx, ccz] = polyCentroid(pts);
        const coopChim = createChimneyStack({ w: 0.72, d: 0.72, h: 1.85, pots: 1, mats });
        coopChim.position.set(ccx + 0.6, sh + 1.25, ccz);
        root.add(coopChim);
      }
      root.add(createPolygonCollider(pts, sh, 'isStablesCollider', label));
    };

    // 1) Sugar Store (enclosed)
    buildEnclosedBay(S.sugarStore.pts, 'brickWarm', false, 'o: Sugar Store');

    // 2) Covered Open Store (2 open timber-posted bays)
    {
      const co = S.coveredOpen.pts;
      for (const t of [0.04, 0.50, 0.96]) {
        const px = co[2][0] + (co[1][0] - co[2][0]) * t + 0.18;
        const pz = co[2][1] + (co[1][1] - co[2][1]) * t;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, sh, 0.22), mats.woodDark);
        post.position.set(px, sh / 2, pz);
        post.castShadow = true;
        root.add(post);
      }
    }

    // 3) Coopers Shop (enclosed with stove chimney + cooper's casks outside!)
    buildEnclosedBay(S.coopersShop.pts, 'brickRed', true, 'o: Coopers Shop');
    {
      const cp = S.coopersShop.pts;
      for (let i = 0; i < 4; i++) {
        const t = 0.12 + i * 0.25;
        const b = createBeerBarrel(mats, { scale: 1.04, lying: false });
        b.position.x = cp[2][0] + (cp[1][0] - cp[2][0]) * t - 0.85;
        b.position.z = cp[2][1] + (cp[1][1] - cp[2][1]) * t;
        root.add(b);
      }
    }

    // 4) Dray Sheds (5 open-fronted timber bays sheltering Dray Carts #2 & #3!)
    {
      const ds = S.draySheds.pts;
      const bays = 5;
      for (let b = 0; b <= bays; b++) {
        const t = b / bays;
        const px = ds[2][0] + (ds[1][0] - ds[2][0]) * t + 0.18;
        const pz = ds[2][1] + (ds[1][1] - ds[2][1]) * t;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, sh, 0.22), mats.woodDark);
        post.position.set(px, sh / 2, pz);
        post.castShadow = true;
        root.add(post);
      }
      const [dcx, dcz] = polyCentroid(ds);
      const dray2 = createBreweryDrayCart(mats);
      dray2.position.set(dcx - 0.2, 0, dcz - 3.6);
      dray2.rotation.y = Math.PI / 2;
      root.add(dray2);

      const dray3 = createBreweryDrayCart(mats);
      dray3.position.set(dcx - 0.2, 0, dcz + 3.4);
      dray3.rotation.y = Math.PI / 2;
      root.add(dray3);

      const shedLamp = createGasLamp(mats, { isWallBracket: true });
      shedLamp.group.position.set(ds[2][0] + 0.07, 2.95, ds[2][1]);
      shedLamp.group.rotation.y = -Math.PI / 2 - 0.036;
      root.add(shedLamp.group);
      lights.push(shedLamp.light);
    }
  }

  // 8. Curved SE Brick Boundary Wall following the exact 1899 Plan arc of STONE PAVED YARD!
  {
    const cwPts = S.yard.curvedWallPts;
    for (let i = 0; i < cwPts.length - 1; i++) {
      root.add(createWallSegment(cwPts[i], cwPts[i + 1], 2.2, 0.36, mats, 'brickBrewery', true, 'isStablesCollider'));
    }
  }

  // 9. Back Lane Enclosing Brick Wall + Animated Pair of Close-Boarded Carriage Doors (directly opposite Brewery Back Lane gates!)
  const stableGatePivots = [];
  const stableGateOpenAngle = 1.48;
  let stableGatesOpen = true;
  let currentStableGateAngle = stableGateOpenAngle;
  {
    const blN = S.mensRoom.pts[1]; // exact Back Lane NE curb at SE corner of Men's Room
    const blS = S.yard.curvedWallPts[S.yard.curvedWallPts.length - 1]; // exact Back Lane NE curb at SE end of curved wall
    const gateZ0 = 10.0, gateZ1 = 15.5;
    const xAtZ = (z) => blN[0] + (blS[0] - blN[0]) * ((z - blN[1]) / ((blS[1] - blN[1]) || 1));
    const pG0 = [xAtZ(gateZ0), gateZ0];
    const pG1 = [xAtZ(gateZ1), gateZ1];
    const closedAngle = Math.atan2(pG1[0] - pG0[0], pG1[1] - pG0[1]);

    root.add(createWallSegment(blN, pG0, 2.2, 0.36, mats, 'brickBrewery', true, 'isStablesCollider'));
    root.add(createWallSegment(pG1, blS, 2.2, 0.36, mats, 'brickBrewery', true, 'isStablesCollider'));

    for (const [gp, side] of [[pG0, -1], [pG1, 1]]) {
      const pier = createBrickBox(0.62, 2.45, 0.62, mats, 'brickRed');
      pier.position.set(gp[0], 1.225, gp[1]);
      pier.userData.isStablesCollider = true;
      root.add(pier);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.76), mats.stone);
      cap.position.set(gp[0], 2.52, gp[1]);
      root.add(cap);

      const leafW = 2.52;
      const pivot = new THREE.Group();
      pivot.position.set(gp[0] + 0.14, 0, gp[1]);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.075, 2.25, leafW), mats.woodOak);
      leaf.position.set(0, 1.125, -side * (leafW / 2));
      pivot.add(leaf);
      // Heavy Edwardian timber gate rails, Z-brace & wrought-iron strap hinges on both faces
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

  // 10. Cast-Iron Yard Hand Water Pump & Stone Horse Trough outside Stables (n)
  const pump = new THREE.Group();
  pump.position.set(11.2, 0, 1.8);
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
      if (Math.abs(targetAngle - currentStableGateAngle) > 0.0005) {
        currentStableGateAngle += (targetAngle - currentStableGateAngle) * Math.min(1, dt * 2.2);
        applyStableGateAngles();
      }
      const horses = root.userData.animatedHorses || [];
      for (const h of horses) {
        // Gentle, lifelike Shire horse head nodding & curious look-around from the poll (neck stays 22cm clear of lower door!)
        h.headPivot.rotation.x = h.basePitch + Math.sin(elapsed * 1.10 + h.phase) * 0.055;
        h.headPivot.rotation.y = h.baseYaw + Math.sin(elapsed * 0.52 + h.phase * 1.7) * 0.14;
      }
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
