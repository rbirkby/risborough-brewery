import * as THREE from 'three';
import {
  createBrickBox, createGableRoof, createHipRoof, createChimneyStack, createWindow,
  createDoor, createStoneStep, createHangingSign, createDownpipe, addIronGutter, setShadow
} from './archHelpers.js';

// The Buckingham Arms at the Longwick Road fork, before its rebuilding in 1937.
// Plan from the 1897 sheet, elevations from SWOP photograph RHW40269 (1920s).
// The front (+Z) looks back down Duke Street and the tall gable (+X) stands on
// Longwick Road. The roof sign and the painted gable follow the photograph, though they
// may be later than 1905. The hanging sign's lettering is conjectural.
export function buildBuckinghamArms(site, mats) {
  const g = new THREE.Group();
  g.name = 'Buckingham Arms';
  const { w, d, h: eave } = site;
  const front = d/2, east = w/2;
  const brick = 'brickWarm';
  const apexZ = front - 3.7, apexY = 8.9;
  const backZ = front - 9.2, backY = 3.3;

  const add = (obj, x, y, z, turn = 0) => {
    obj.position.set(x, y, z);
    obj.rotation.y = turn;
    g.add(obj);
    return obj;
  };

  // One section, high at the front and sweeping low at the back, run the full width.
  const profile = new THREE.Shape();
  [[front, 0], [backZ, 0], [backZ, backY], [apexZ, apexY], [front, eave]]
    .forEach(([z, y], i) => profile[i ? 'lineTo' : 'moveTo'](-z, y));
  profile.closePath();
  const shell = new THREE.ExtrudeGeometry(profile, { depth: w, bevelEnabled: false });
  shell.translate(0, 0, -east);
  shell.rotateY(Math.PI/2);
  // Lay the front and back courses level. The extruder runs them up the wall.
  const { position, normal, uv } = shell.attributes;
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(normal.getX(i)) < .5) uv.setXY(i, position.getX(i), position.getY(i));
  }
  const body = new THREE.Mesh(shell, mats.makeScaledBrick(mats.sets[brick], .5, .5));
  body.userData.isSquareCollider = true;
  g.add(body);

  // Tiled slopes, each laid from the eave up to the ridge.
  for (const [z, y, turn] of [[front, eave, 0], [backZ, backY, Math.PI]]) {
    const run = Math.abs(z - apexZ), rise = apexY - y, overhang = .3;
    const length = Math.hypot(run, rise) * (1 + overhang/run);
    const slope = new THREE.Group();
    slope.position.set(0, apexY + .03, apexZ);
    slope.rotation.y = turn;
    const tiles = new THREE.Mesh(new THREE.BoxGeometry(w + .16, .05, length),
      mats.makeTiledMat(mats.sets.clayTile, (w + .16)/2.2, length/2, .84, .011));
    const pitch = Math.atan2(rise, run);
    tiles.rotation.x = pitch;
    tiles.position.set(0, -Math.sin(pitch)*length/2, Math.cos(pitch)*length/2);
    slope.add(tiles);
    g.add(slope);
  }
  const ridge = add(new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, w + .2, 8), mats.terracotta), 0, apexY + .05, apexZ);
  ridge.rotation.z = Math.PI/2;
  addIronGutter(g, mats, [-east, eave - .22, front + .36], [east, eave - .22, front + .36]);
  add(createDownpipe(eave - .3, mats), -east + .18, 0, front + .07);

  // Roof sign along the front eave, facing down Duke Street: three panels between
  // four posts with pointed caps, stayed back to the tiles.
  const signW = w - .3, signH = .86, signY = eave - .02, signZ = front + .16;
  const wood = mats.woodDark;
  add(new THREE.Mesh(new THREE.BoxGeometry(signW, signH, .05),
    [wood, wood, wood, wood, mats.signBuckinghamArmsRoof, wood]), 0, signY + signH/2, signZ);
  add(new THREE.Mesh(new THREE.BoxGeometry(signW, .05, .1), wood), 0, signY + signH + .02, signZ);
  for (let i = 0; i < 4; i++) {
    const x = signW*(i/3 - .5), postH = signH + .42;
    add(new THREE.Mesh(new THREE.BoxGeometry(.1, postH, .1), wood), x, signY - .15 + postH/2, signZ + .03);
    const top = signY - .15 + postH;
    add(new THREE.Mesh(new THREE.BoxGeometry(.16, .04, .16), wood), x, top, signZ + .03);
    add(new THREE.Mesh(new THREE.ConeGeometry(.08, .26, 4), wood), x, top + .15, signZ + .03, Math.PI/4);
    // From the back of the post to the roof 0.75 m behind it.
    const reach = .75, footY = eave + (reach - .16)*(apexY - eave)/3.7, headY = signY + signH - .06;
    const stay = add(new THREE.Mesh(new THREE.BoxGeometry(.03, .03, Math.hypot(reach, headY - footY)), mats.ironDark),
      x, (headY + footY)/2, signZ - reach/2);
    stay.rotation.x = -Math.atan2(headY - footY, reach);
  }

  // Lower range behind, its ridge running into the long rear slope.
  const wingW = 4.6, wingH = 3.1, wingRise = 2.4;
  const wingX = east - .03 - wingW/2, end = -front;
  const wing = add(createBrickBox(wingW, wingH, backZ - end + .1, mats, brick), wingX, wingH/2, (backZ + end + .1)/2);
  wing.userData.isSquareCollider = true;
  const meet = apexZ - (apexY - wingH - wingRise) * (apexZ - backZ)/(apexY - backY);
  add(createGableRoof({
    width: wingW, length: meet - end, pitchHeight: wingRise, overhangX: .02, overhangZ: .04,
    mats, roofSet: 'clayTile', gableBrickType: brick
  }), wingX, wingH, (meet + end)/2);

  // Large stacks at either end of the front range and two slender ones behind.
  for (const [x, z, cw, cd, top, pots, base] of [
    [east - 1.1, apexZ + .55, 1.15, 1.0, 10.7, 1, 8.2],
    [-east + .62, apexZ + .55, 1.05, .9, 10.2, 2, 8.2],
    [east - 1.5, apexZ - 1.5, .6, .6, 10.0, 1, 7.2],
    // against the Longwick Road wall, at the far end
    [east - .38, end + .4, .62, .66, 6.5, 1, wingH + .3]
  ]) add(createChimneyStack({ w: cw, d: cd, h: top - base, pots, mats }), x, base, z);

  // Front: a sash above each bay, with the door between them.
  for (const side of [-1, 1]) {
    add(createWindow({ w: .95, h: 1.4, lift: side < 0 ? .22 : .12, mats }), side*(east - 1.75), 4.0, front + .02);
    const x = side*(east - 1.2), bw = 2.0, bd = .85, sill = .85, head = 2.45;
    const base = add(createBrickBox(bw, sill, bd, mats, brick), x, sill/2, front + bd/2);
    base.userData.isSquareCollider = true;
    add(new THREE.Mesh(new THREE.BoxGeometry(bw, head - sill, bd), mats.whitePaint), x, (sill + head)/2, front + bd/2);
    const glazing = { h: 1.35, mats, hasArchLintel: false, hasSill: false };
    add(createWindow({ ...glazing, w: 1.7, lights: 2, lift: side < 0 ? .1 : .18 }), x, 1.65, front + bd + .015);
    for (const face of [-1, 1]) {
      add(createWindow({ ...glazing, w: .6, lift: .12 }), x + face*(bw/2 + .015), 1.65, front + bd/2, face*Math.PI/2);
    }
    // The back half of the little hipped roof is inside the wall.
    add(createHipRoof({ width: bw, depth: bd*2, pitchHeight: .72, overhang: .12, mats, roofSet: 'clayTile' }), x, head, front);
  }
  add(createDoor({ w: 1.05, h: 2.1, mats, doorMat: mats.woodGreen, hasStep: false }), 0, .08, front + .02);
  add(createStoneStep(1.5, .12, .4, mats), 0, .05, front + .24);

  // Gable: attic sash, two pairs of windows behind and the door of the rear range.
  const wall = east + .02, faceEast = Math.PI/2;
  add(createWindow({ w: .85, h: 1.35, lift: .15, mats }), wall, 7.1, apexZ, faceEast);
  add(createWindow({ w: 1.0, h: 1.4, lift: .26, mats }), wall, 3.95, front - 6.0, faceEast);
  add(createWindow({ w: 1.0, h: 1.35, lift: .14, mats }), wall, 1.55, front - 1.6, faceEast);
  add(createWindow({ w: 1.0, h: 1.3, lift: .2, mats }), wall, 1.45, front - 5.7, faceEast);
  add(createDoor({ w: .85, h: 1.85, mats, doorMat: mats.woodDark, hasStep: false }), wall - .03, .06, front - 9.9, faceEast);
  add(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), mats.paintBuckinghamArmsGable), east + .006, 5.5, front - 3.65, faceEast);
  add(new THREE.Mesh(new THREE.PlaneGeometry(2.05, .833), mats.paintTeaGardens), east + .006, 3.98, front - 1.55, faceEast);

  // Hung from the front corner over the road, square to anyone coming up Duke Street.
  add(createHangingSign(mats.signBuckinghamArmsHanging, mats, { arm: 1.5 }), east, 5.8, front - .85, faceEast);

  setShadow(g, true, true);
  return g;
}
