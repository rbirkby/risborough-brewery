import * as THREE from 'three';
import { createBeerBarrel } from './breweryComplex.js';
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
function roadster(mats) {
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

export function buildKilnYard(mats, hallY, windowFrame) {
  const yard = new THREE.Group();
  yard.name = 'Kiln yard';
  const { link, cycleShed, hallW, hallL } = MALTHOUSE_LAYOUT;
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
  // Six narrow lights across the low room and an open doorway to their right.
  const sash = windowFrame({ w: 1.94, h: 0.96, cols: 6, rows: 2 });
  sash.position.set(2.63, 1.88, 0.02);
  face.add(sash);
  box(face, mats.stone, 2.63, 2.41, 0.045, 2.07, 0.10, 0.13);
  box(face, recess, 4.98, 1.50, 0.015, 1.16, 2.60, 0.035);
  for (const x of [4.38, 5.58]) box(face, dark, x, 1.50, 0.055, 0.095, 2.63, 0.14);
  box(face, iron, width / 2, 2.87, 0.17, width, 0.096, 0.12);
  // A high opening in the enclosed passage, with its lower light tilted out.
  box(yard, recess, -7.95, 6.78, -9.53, 1.26, 1.04, 0.09);
  const hopper = windowFrame({ w: 1.23, h: 0.48, cols: 4, rows: 1 });
  hopper.position.set(-7.95, 6.55, -9.33);
  hopper.rotation.x = -0.61;
  yard.add(hopper);
  const sill = box(yard, mats.stone, -7.95, 6.20, -9.45, 1.39, 0.09, 0.27);
  sill.rotation.x = 0.08;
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
  const gateZ = hallL / 2 - 0.45;
  const leftPost = -13.5, wallPost = -hallW / 2 - 0.09;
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
  for (let i = 0; i < 24; i++) {
    const x = -13.67 - i * 0.18;
    box(yard, oak, x, ground(x, gateZ) + 0.68, gateZ, 0.173, 1.50, 0.07);
  }
  for (const y of [0.40, 1.25]) box(yard, dark, -15.74, y, gateZ - 0.07, 4.32, 0.10, 0.10).userData.isSquareCollider = true;
  return yard;
}
