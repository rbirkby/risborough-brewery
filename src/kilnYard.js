import * as THREE from 'three';
import { createBeerBarrel } from './breweryComplex.js';
import { createStoneSill } from './archHelpers.js';
import { MALTHOUSE_LAYOUT, maltLocalToWorld } from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';

function part(group, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function box(g, mat, x, y, z, w, h, d) {
  return part(g, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
}

function rod(g, mat, a, b, radius) {
  const start = new THREE.Vector3(...a);
  const axis = new THREE.Vector3(...b).sub(start);
  const middle = start.addScaledVector(axis, 0.5);
  const tube = part(g, new THREE.CylinderGeometry(radius, radius, axis.length(), 6), mat, ...middle);
  tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
}

// Upright roadster, with the two wheel axles along local Z.
export function roadster(mats) {
  const bike = new THREE.Group();
  const black = mats.ironDark;
  const steel = new THREE.MeshStandardMaterial({ color: 0x98978e, metalness: 0.56, roughness: 0.39 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x252220, roughness: 0.92 });
  const rear = [-0.52, 0.36, 0], front = [0.52, 0.36, 0];
  for (const hub of [rear, front]) {
    part(bike, new THREE.TorusGeometry(0.341, 0.019, 7, 40), tyre, ...hub);
    part(bike, new THREE.TorusGeometry(0.32, 0.009, 5, 40), steel, ...hub);
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12;
      rod(bike, steel, [hub[0], 0.36, i % 2 ? 0.029 : -0.029],
        [hub[0] + Math.cos(angle) * 0.32, 0.36 + Math.sin(angle) * 0.32, 0], 0.0016);
    }
  }
  const crank = [-0.055, 0.29, 0], seat = [-0.20, 0.87, 0], head = [0.34, 0.87, 0];
  const fork = [0.39, 0.73, 0];
  for (const [a, b] of [[seat, head], [seat, crank], [crank, fork], [head, fork],
    [seat, [-0.22, 0.955, 0]], [head, [0.32, 1.035, 0]]]) rod(bike, black, a, b, 0.016);
  for (const side of [-1, 1]) {
    const axle = [rear[0], rear[1], side * 0.04];
    rod(bike, black, axle, seat, 0.011);
    rod(bike, black, axle, crank, 0.011);
    rod(bike, black, fork, [front[0], front[1], side * 0.04], 0.012);
    rod(bike, steel, [0.32, 1.035, 0], [0.31, 1.06, side * 0.22], 0.012);
    rod(bike, mats.woodDark, [0.31, 1.06, side * 0.22], [0.18, 1.05, side * 0.25], 0.017);
    rod(bike, steel, crank, [-0.055, 0.29 + side * 0.15, side * 0.06], 0.01);
    box(bike, black, -0.055, 0.29 + side * 0.15, side * 0.10, 0.07, 0.024, 0.09);
  }
  part(bike, new THREE.TorusGeometry(0.096, 0.009, 5, 24), steel, -0.055, 0.29, 0.05);
  for (const s of [-1, 1]) rod(bike, black, [-0.52, 0.36 + s * 0.04, 0.05],
    [-0.055, 0.29 + s * 0.096, 0.05], 0.006);
  part(bike, new THREE.SphereGeometry(1, 12, 6), mats.woodDark, -0.22, 0.956, 0).scale.set(0.135, 0.034, 0.09);
  return bike;
}

function addKilnWindow(face, mats, glass) {
  const sash = new THREE.Group();
  sash.name = 'Kiln yard twelve-pane window';
  sash.position.set(2.63, 1.88, 0);
  face.add(sash);

  // All dimensions in metres. The glass ends at a straight horizontal head.
  const paneW = .240, paneH = .300, bar = .018, frame = .120;
  const w = 6 * paneW + 5 * bar, h = 2 * paneH + bar;
  const outerW = w + 2 * frame, outerH = h + 2 * frame;
  const paint = mats.whitePaint;
  box(sash, glass, 0, 0, .018, w, h, .028);
  for (const side of [-1, 1]) {
    box(sash, paint, side * (w + frame) / 2, 0, .046, frame, h, .092);
    box(sash, paint, 0, side * (h + frame) / 2, .046, outerW, frame, .092);
  }
  for (let i = -2; i <= 2; i++) {
    box(sash, paint, i * (paneW + bar), 0, .049, bar, h, .036);
  }
  box(sash, paint, 0, 0, .050, w, bar, .036);

  // Separate circular segment on solid brickwork. Leave 45 mm at the spring
  // and a further 1/20 span at the crown.
  const span = outerW + .08, rise = span / 20;
  const radius = span ** 2 / (8 * rise) + rise / 2;
  const angle = Math.asin(span / (2 * radius));
  const arch = new THREE.MeshStandardMaterial({ color: '#392921', roughness: .95 });
  const band = new THREE.RingGeometry(radius, radius + .036, 48, 1,
    Math.PI / 2 - angle, 2 * angle);
  part(sash, band, arch, 0, outerH / 2 + .045 + rise - radius, .012);

  const sill = createStoneSill(outerW + .16, .09, .24, mats);
  sill.position.set(0, -outerH / 2 - .043, .010);
  sash.add(sill);
  box(sash, arch, 0, -outerH / 2 - .105, .014, outerW + .12, .03, .028);
}

export function buildKilnYard(mats, hallY, windowFrame, glass) {
  const yard = new THREE.Group();
  yard.name = 'Kiln yard';
  const { link, cycleShed, hallW, yardFence } = MALTHOUSE_LAYOUT;
  const ground = (x, z) => {
    const pt = maltLocalToWorld(x, z);
    return getTerrainHeight(pt.x, pt.z) - hallY;
  };
  const dark = mats.woodDark, oak = mats.woodOak, iron = mats.ironDark;
  const recess = new THREE.MeshStandardMaterial({ color: '#171613', roughness: 1 });
  const [,, right, left] = link;
  const dx = right[0] - left[0], dz = right[1] - left[1];
  const width = Math.hypot(dx, dz);
  const face = new THREE.Group();
  face.position.set(left[0], 0, left[1]);
  face.rotation.y = Math.atan2(-dz, dx);
  yard.add(face);
  addKilnWindow(face, mats, glass);
  box(face, recess, 4.98, 1.50, 0.015, 1.16, 2.60, 0.035);
  for (const x of [4.38, 5.58]) box(face, dark, x, 1.50, 0.055, 0.095, 2.63, 0.14);
  box(face, iron, width / 2, 2.87, 0.17, width, 0.096, 0.12);
  // A high opening in the enclosed passage, with its lower light tilted out.
  box(yard, recess, -7.95, 6.78, -9.53, 1.26, 1.04, 0.09);
  const hopper = windowFrame({ w: 1.23, h: 0.48, cols: 4, rows: 1 });
  hopper.position.set(-7.95, 6.55, -9.33);
  hopper.rotation.x = -0.61;
  yard.add(hopper);
  const sill = createStoneSill(1.39, 0.09, 0.26, mats);
  sill.position.set(-7.95, 6.20, -9.52);
  sill.rotation.x = 0.08;
  yard.add(sill);
  box(yard, iron, -8.32, 7.42, -9.39, 3.3, 0.09, 0.12);

  // Oak casks on their bilges and one upright by the doorway.
  for (const [x, scale, yaw, lying] of [[1.32, 0.98, 0.55, true], [2.52, 1.15, 0.12, true],
    [3.62, 1.04, -0.15, true], [4.17, 0.94, 0, false]]) {
    const z = lying ? 0.75 : 0.40;
    const cask = createBeerBarrel(mats, { scale, lying });
    cask.position.x = x;
    cask.position.z = z;
    cask.position.y += ground(left[0] + (x * dx - z * dz) / width, left[1] + (x * dz + z * dx) / width);
    cask.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), yaw);
    face.add(cask);
  }

  const [[x0, z0], [x1], [, z1]] = cycleShed;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const top = ground(cx, cz) + 2.01;
  for (const x of [x0, x1 - 0.10]) {
    for (const z of [z0, z1]) box(yard, dark, x, top / 2, z, 0.116, top, 0.116);
    box(yard, dark, x, top - 0.05, cz, 0.105, 0.14, z1 - z0 + 0.24);
  }
  box(yard, dark, cx, top - 0.11, z1, x1 - x0, 0.15, 0.12);
  box(yard, dark, cx, top / 2, z0, x1 - x0, top, 0.09);
  for (const [x, dir] of [[x0, 1], [x1 - 0.10, -1]]) {
    rod(yard, oak, [x, top - 0.51, z1], [x + dir * 0.44, top - 0.10, z1], 0.043);
  }
  for (let i = 0; i < 13; i++) {
    box(yard, dark, x0, top / 2, z0 + 0.11 + i * 0.225, 0.06, top - 0.08, 0.218);
  }
  const sheet = new THREE.MeshStandardMaterial({ color: '#575752', metalness: 0.36, roughness: 0.69 });
  const roof = new THREE.Group();
  roof.position.set(cx - 0.07, top + 0.15, cz);
  roof.rotation.x = 0.09;
  yard.add(roof);
  box(roof, sheet, 0, 0, 0, x1 - x0 + 0.14, 0.065, z1 - z0 + 0.34);
  for (let x = -1.32; x < 1.35; x += 0.09) box(roof, sheet, x, 0.038, 0, 0.026, 0.018, z1 - z0 + 0.34);
  const bike = roadster(mats);
  for (const [x, z, angle] of [[x0 + 0.35, z1 - 0.64, -1.35], [x0 + 0.95, z1 - 0.78, -1.56],
    [x0 + 1.56, z1 - 0.63, -1.74], [x0 + 2.16, z1 - 0.86, -1.82], [x0 - 0.38, z0 + 0.84, -1.25]]) {
    const cycle = bike.clone();
    cycle.position.set(x, ground(x, z), z);
    cycle.rotation.set(0.12, angle, 0, 'YXZ');
    yard.add(cycle);
  }

  // The right gate hinges on the left jamb of a separate pedestrian
  // doorway. Keep the jambs square to the street when the leaves swing in.
  const [leftPost, gateZ] = yardFence[0];
  const wallPost = -hallW / 2 - 0.09;
  const rightPost = wallPost - 1.24;
  const doorX = (rightPost + wallPost) / 2;
  const threshold = ground(doorX, gateZ);
  const door = new THREE.Group();
  door.name = 'Closed malthouse yard pedestrian door';
  door.position.set(doorX, threshold, gateZ);
  yard.add(door);
  const doorW = wallPost - rightPost - 0.18;
  box(door, dark, 0, 2.10, 0, 1.41, 0.14, 0.19);
  box(door, oak, 0, 2.19, 0, 1.43, 0.05, 0.235);
  box(door, mats.stone, 0, -0.025, 0, doorW, 0.11, 0.24);
  box(door, recess, 0, 1.035, -0.03, doorW, 1.99, 0.09).userData.isSquareCollider = true;
  for (let i = 0; i < 8; i++) {
    box(door, oak, (i - 3.5) * doorW / 8, 1.035, 0.033, doorW / 8 - 0.005, 1.95, 0.046);
  }
  for (const y of [0.29, 1.79]) box(door, iron, -0.38, y, 0.064, 0.335, 0.041, 0.019);
  box(door, iron, 0.415, 1.02, 0.065, 0.069, 0.145, 0.022);
  part(door, new THREE.SphereGeometry(0.039, 12, 8), mats.stone, 0.415, 1.045, 0.099);
  // The lettering on the small plate cannot be resolved in the photograph.
  box(door, dark, 0, 1.61, 0.068, 0.46, 0.25, 0.032);
  box(door, oak, 0, 1.61, 0.086, 0.41, 0.20, 0.014);

  const leafW = (rightPost - leftPost) / 2 - 0.12;
  for (const x of [leftPost, rightPost, wallPost]) {
    const base = x === leftPost ? ground(x, gateZ) : threshold;
    box(yard, dark, x, base + 1.04, gateZ, 0.18, 2.32, 0.18).userData.isSquareCollider = true;
    if (x === wallPost) continue;
    const sign = x === leftPost ? 1 : -1;
    const gate = new THREE.Group();
    gate.position.set(x + sign * 0.10, base, gateZ - 0.10);
    gate.rotation.y = sign * 1.31;
    yard.add(gate);
    const mid = sign * leafW / 2;
    box(gate, oak, mid, 1.03, 0, leafW, 1.94, 0.075).userData.isSquareCollider = true;
    for (const y of [0.20, 1.22, 1.92]) box(gate, dark, mid, y, 0, leafW, 0.105, 0.12);
    for (const u of [0.055, leafW - 0.055]) box(gate, dark, sign * u, 1.03, 0, 0.11, 1.98, 0.12);
    if (x === rightPost) {
      for (const y of [1.04, 1.59]) {
        box(gate, mats.stone, mid, y, 0.055, leafW * 0.77, y > 1.3 ? 0.40 : 0.22, 0.033);
      }
    }
  }
  // Follow the surveyed bends. Individual boards follow the ground while
  // the rails slope continuously between posts, even on the tight return.
  const fence = new THREE.Group();
  fence.name = 'Maltings garden boundary';
  yard.add(fence);
  for (let i = 1; i < yardFence.length; i++) {
    const [x, z] = yardFence[i - 1], [ex, ez] = yardFence[i];
    const length = Math.hypot(ex - x, ez - z);
    const run = new THREE.Group();
    run.position.set(x, 0, z);
    run.rotation.y = Math.atan2(z - ez, ex - x);
    fence.add(run);
    const at = t => ground(x + t * (ex - x), z + t * (ez - z));
    const boards = Math.ceil(length / 0.175);
    const pitch = length / boards;
    for (let j = 0; j < boards; j++) {
      const t = (j + 0.5) / boards;
      box(run, oak, length * t, at(t) + 0.72, 0, pitch - 0.006, 1.56, 0.052);
    }
    const spans = Math.ceil(length / 2.25);
    for (let j = 1; j <= spans; j++) {
      const a = (j - 1) / spans, b = j / spans;
      const ya = at(a), yb = at(b);
      box(run, dark, length * b, yb + 0.76, 0, 0.14, 1.68, 0.14);
      for (const height of [0.33, 1.24]) {
        const rail = box(run, dark, length * (a + b) / 2, (ya + yb) / 2 + height,
          0.064, Math.hypot(length / spans, yb - ya), 0.09, 0.075);
        rail.rotation.z = Math.atan2(yb - ya, length / spans);
      }
    }
  }
  furnishMaltYard(yard, mats, ground);
  return yard;
}

// Shared canvas sacks for the cart, storage stacks and operating hoist.
export function createSackMaker(mats) {
  const canvas = [0xb19a71, 0xb9a682, 0x968361].map(color =>
    new THREE.MeshStandardMaterial({ color, roughness: 1, bumpMap: mats.stone.bumpMap, bumpScale: 0.008 }));
  // The grain spreads at the foot. Gather the slack cloth into pleats
  // at the cord and let the two ends of the bottom seam bulge out.
  function shape(pose) {
    const geo = new THREE.LatheGeometry([
      [0,0],[.17,0],[.235,.006],[.272,.035],[.29,.095],[.294,.17],
      [.28,.25],[.275,.31],[.26,.35],[.267,.38],[.255,.44],[.235,.50],
      [.21,.56],[.185,.61],[.155,.66],[.13,.71],[.085,.765],
      [.052,.80],[.049,.82],[.089,.855],[.102,.89],[.069,.895],[0,.86]
    ].map(p => new THREE.Vector2(...p)), 36);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const neck = THREE.MathUtils.smoothstep(y, .4, .8);
      const pleat = Math.sin(7*a + 2*y) + .45*Math.sin(11*a - 5*y);
      const fold = pleat * (.022 + .115*neck) + .035*Math.cos(3*a + 9*y);
      let u = x * (1 + fold) + .03*y + .02*Math.sin(7*y);
      let v = y + .019*Math.sin(2*a + 10*y)*Math.sin(Math.PI*y/.81);
      let w = z * (.79 + fold);
      if (pose === 'hanging') {
        // Round the unsupported bottom and stretch below the fixed knot.
        u *= .94 + .06*neck;
        v -= (.095 - .047*(x*x + z*z)/.09) * (1 - neck);
      } else if (pose === 'stacked') {
        // Local +Z points down when laid flat. Flatten the contact patch
        // and let the loose neck droop over the sacks below.
        u *= .94;
        w = Math.min(.21, w * .93 + .12*neck + .025*Math.sin(4*y));
      }
      pos.setXYZ(i, u, v, w);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const shapes = { upright: shape('upright') };
  return function sack(group, x, y, z, i, pose = 'upright') {
    if (!shapes[pose]) {
      if (pose === 'lifting') {
        const suspended = shape('hanging');
        const geo = shapes.upright.clone();
        geo.morphAttributes.position = [suspended.attributes.position];
        geo.morphAttributes.normal = [suspended.attributes.normal];
        shapes.lifting = geo;
      } else {
        shapes[pose] = shape(pose);
      }
    }
    const bag = new THREE.Group();
    bag.position.set(x, y, z);
    bag.rotation.y = i * 1.7;
    bag.scale.y = 0.95 + 0.065 * Math.sin(i * 4);
    group.add(bag);
    const cloth = part(bag, shapes[pose], canvas[i % 3], 0, 0, 0);
    if (pose === 'lifting') {
      cloth.userData.animated = true;
      bag.setTension = amount => { cloth.morphTargetInfluences[0] = amount; };
    }
    part(bag, new THREE.TorusGeometry(.062, .013, 6, 12), mats.woodDark, .013, .81, pose === 'stacked' ? .118 : 0).rotation.x = Math.PI / 2;
    return bag;
  };
}

// Working equipment is interpretive. Keep the cartway between the gates
// and loading room clear, and store the grain separately from kiln fuel.
function furnishMaltYard(yard, mats, ground) {
  const { woodOak: oak, woodDark: dark, ironDark: iron } = mats;
  const sack = createSackMaker(mats);
  const fuel = new THREE.MeshStandardMaterial({ color: 0x302d2a, roughness: 0.92 });
  function site(name, x, z, yaw = 0) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(x, ground(x, z) + 0.045, z);
    group.rotation.y = yaw;
    yard.add(group);
    return group;
  }
  // Two-wheeled barrow with timber felloes, iron tyres and long handles.
  const cart = site('Loaded malt handcart', -15.9, 1.35, -0.38);
  box(cart, dark, 0, .66, 0, 1.2, .12, 1.84).userData.isSquareCollider = true;
  rod(cart, iron, [-.95,.52,0], [.95,.52,0], .057);
  for (const sign of [-1, 1]) {
    const x = sign * .81;
    for (const [r, tube, mat] of [[.476,.044,oak],[.517,.014,iron]]) {
      part(cart, new THREE.TorusGeometry(r, tube, 6, 32), mat, x,.52,0).rotation.y = Math.PI / 2;
    }
    rod(cart, oak, [x-.105,.52,0], [x+.105,.52,0], .089);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      rod(cart, oak, [x,.52,0], [x,.52+.46*Math.sin(a),.46*Math.cos(a)], .021);
    }
    for (let i = 0; i < 3; i++) {
      box(cart, oak, sign*.58, .8+i*.14, 0, .055,.13,1.82);
      box(cart, oak, 0, .8+i*.14, sign*.91, 1.2,.13,.05);
    }
    for (const z of [-.85,.85]) box(cart, dark, sign*.63,.92,z,.07,.58,.08);
    box(cart, oak, sign*.46,.7,.82,.075,.085,3.42).rotation.x = -.112;
    box(cart, dark, sign*.44,.31,.77,.09,.69,.09);
  }
  for (let i = 0; i < 6; i++) sack(cart, (i%2-.5)*.54,.72,(Math.floor(i/2)-1)*.54,i);

  // Raised, boarded grain chests with hinged lids and iron straps.
  for (let i = 0; i < 3; i++) {
    const bin = site('Covered grain chest', -28.45, -2.8 + i*2.75, Math.PI/2);
    box(bin, dark, 0,.60,0,2.24,1.13,1.32).userData.isSquareCollider = true;
    for (let j = 0; j < 6; j++) box(bin, oak, 0,.22+j*.168,.665,2.27,.16,.055);
    for (const sign of [-1,1]) {
      box(bin, dark, sign*1.07,.53,.7,.12,1.25,.12);
      box(bin, oak, sign*.58,1.21,0,1.14,.10,1.44);
      box(bin, iron, sign*.58,1.27,-.33,.065,.02,.68);
      box(bin, iron, sign*.58,1.11,.724,.075,.25,.024);
    }
  }
  const skids = site('Malt sacks on dunnage', -25.7, 2.4, .18);
  for (const z of [-.48,.48]) box(skids, dark, 0,.049,z,2.56,.15,.15);
  for (let i = 0; i < 8; i++) {
    box(skids, oak, (i-3.5)*.32,.15,0,.307,.06,1.36);
    sack(skids, (i%4-1.5)*.59,.18,i<4 ? -.29 : .29,i);
  }
  box(skids, dark, 0,.105,0,2.48,.09,1.3).userData.isSquareCollider = true;

  // Open-fronted coke bays, with loose pieces spilling down each face.
  const lump = new THREE.DodecahedronGeometry(1);
  let seed = 1897;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const x of [-23.8,-20.25]) {
    const bay = site('Kiln fuel', x,-15.8);
    for (let i = 0; i < 7; i++) {
      box(bay, dark, 0,i*.19,-1.38,3.45,.184,.105);
      for (const sign of [-1,1]) box(bay, oak, sign*1.67,i*.19,0,.1,.184,2.8);
    }
    for (const side of [-1,1]) for (const z of [-1.32,0,1.32]) {
      box(bay, dark, side*1.69,.58,z,.15,1.55,.15);
    }
    box(bay, fuel, 0,.17,-.45,3.28,.55,1.82).userData.isSquareCollider = true;
    const pile = part(bay, new THREE.SphereGeometry(1,16,10), fuel,0,-.14,-.02);
    pile.scale.set(1.65,1.33,1.42);
    for (let j = 0; j < 200; j++) {
      const u = random()*2-1, v = random()*2-1;
      const y = 1.33*Math.sqrt(Math.max(0,1-u*u-v*v))-.14;
      if (y < 0) continue;
      const piece = part(bay, lump, fuel, u*1.55,y,v*1.42-.02);
      piece.scale.set(.09+random()*.13,.07+random()*.11,.13);
      piece.rotation.set(random()*3,random()*3,random()*3);
    }
  }
  const tools = site('Malt rake and shovel', -18.35,-14.1);
  for (const x of [0,.55]) rod(tools, oak, [x,.12,.25],[x-.28,1.78,-.4],.028);
  box(tools, iron, 0,.17,.25,.31,.4,.043).rotation.x = -.4;
  box(tools, oak,.55,.13,.25,.76,.085,.09);
  for (let i = 0; i < 9; i++) box(tools, iron,.23+i*.08,.07,.25,.018,.15,.024);
  for (const [x,z] of [[-27,6],[-26.3,6.22],[-26.65,6.85],[-27.4,6.67],[-25.7,6.8]]) {
    const cask = createBeerBarrel(mats, { scale: .97 });
    site('Empty cooperage', x,z).add(cask);
  }
}
