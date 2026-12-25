import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Pieces, glazeTexture } from './jackmanShopfront.js';

// Fittings of an Edwardian butcher's shop for W. E. Jackman's front: large sashes
// thrown up over marble slabs, meat on iron rails inside and out, and glazed tiles
// that could be washed down. General practice of about 1905, not a record of this shop.
// https://buildingourpast.com/2016/11/28/a-spotters-guide-to-historic-butchers-shops/
// https://1900s.org.uk/1900s-butchers.htm

const TAU = Math.PI * 2;

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// Every kind of meat and the tickets share one sheet, so the display is one draw.
const CELL_W = 256, CELL_H = 512;
const cells = { sheep: [0, 0], beef: [1, 0], pork: [2, 0], sausage: [3, 0], cut: [0, 1], fat: [1, 1], ticket: [2, 1], placard: [3, 1] };

function meatSheet() {
  return canvasTexture(CELL_W * 4, CELL_H * 2, ctx => {
    const rand = random(39);
    const cell = (name, base, draw) => {
      const [col, row] = cells[name];
      ctx.save();
      ctx.translate(col * CELL_W, row * CELL_H);
      ctx.beginPath();
      ctx.rect(0, 0, CELL_W, CELL_H);
      ctx.clip();
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, CELL_W, CELL_H);
      draw();
      ctx.restore();
    };
    const streaks = (colours, count, width, alpha) => {
      for (let i = 0; i < count; i++) {
        const x = rand() * CELL_W, y = rand() * CELL_H, length = 30 + rand() * 120;
        ctx.globalAlpha = alpha * (.4 + .6 * rand());
        ctx.strokeStyle = colours[i % colours.length];
        ctx.lineWidth = width * (.3 + rand());
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + (rand() - .5) * 40, y + length / 2, x + (rand() - .5) * 30, y + length);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    // The middle of each carcass cell faces the street: an opened belly with the ribs inside.
    const opening = (left, right, top, bottom, flesh, ribs) => {
      ctx.fillStyle = flesh;
      ctx.beginPath();
      ctx.ellipse((left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2, 0, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.clip();
      // Ribs slope down on both sides of the backbone, faint where flesh covers them.
      const middle = (left + right) / 2;
      ctx.strokeStyle = ribs;
      for (let y = top + (bottom - top) * .32; y < bottom; y += 21 + rand() * 6) {
        for (const edge of [left, right]) {
          ctx.globalAlpha = .16 + rand() * .34;
          ctx.lineWidth = 2.5 + rand() * 4;
          ctx.beginPath();
          ctx.moveTo(middle + (edge - middle) * .12, y - 14);
          ctx.quadraticCurveTo((middle + edge) / 2, y - 6 + rand() * 6, edge, y + 14 + rand() * 6);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = .55;
      ctx.lineWidth = 7;
      ctx.setLineDash([9, 5]);
      ctx.beginPath();
      ctx.moveTo(middle, top + 20);
      ctx.lineTo(middle, bottom - 20);
      ctx.stroke();
      ctx.restore();
    };
    cell('sheep', '#d9c3a6', () => {
      streaks(['#b9604f', '#efe2c8', '#a84a3e'], 90, 7, .42);
      opening(98, 158, 60, 420, '#6b322a', '#c39a80');
    });
    cell('beef', '#6b2c25', () => {
      streaks(['#4c1d19', '#874438', '#cdb691'], 150, 9, .5);
      ctx.fillStyle = '#dcc59c';
      ctx.fillRect(0, 0, 66, CELL_H);
      ctx.fillRect(196, 0, 60, CELL_H);
      opening(76, 184, 190, 470, '#54231d', '#c7a587');
      streaks(['#dccaa6', '#8d4a3c'], 60, 5, .45);
    });
    cell('pork', '#dcb096', () => {
      streaks(['#efd0b6', '#c98570'], 80, 8, .4);
      opening(104, 152, 60, 430, '#8c5145', '#dcb79f');
    });
    cell('sausage', '#a2614a', () => streaks(['#c78a6b', '#7f4233', '#d9ad8c'], 120, 4, .5));
    cell('fat', '#dfcba6', () => streaks(['#efe1c4', '#bd8a6c'], 70, 8, .4));
    cell('cut', '#dfcba6', () => {
      ctx.save();
      ctx.scale(1, 2);
      ctx.fillStyle = '#7a302a';
      ctx.beginPath();
      ctx.arc(128, 128, 108, 0, TAU);
      ctx.fill();
      ctx.restore();
      streaks(['#95483e', '#5c2320', '#dcc4a2'], 60, 5, .55);
      ctx.fillStyle = '#ece0c6';
      ctx.beginPath();
      ctx.ellipse(120, 270, 24, 44, 0, 0, TAU);
      ctx.fill();
    });
    const lettering = (lines, colour) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 6;
      ctx.strokeRect(14, 20, CELL_W - 28, CELL_H - 40);
      ctx.fillStyle = colour;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [text, y, size, stretch] of lines) {
        ctx.save();
        ctx.translate(128, y);
        ctx.scale(1, stretch);
        ctx.font = `bold ${size}px Georgia, serif`;
        ctx.fillText(text, 0, 0, 212);
        ctx.restore();
      }
    };
    cell('ticket', '#efe6cf', () => lettering([['PRIME', 170, 62, 2], ['CUTS', 350, 74, 2]], '#8a231c'));
    cell('placard', '#efe6cf', () => lettering([['HOME', 110, 74, 1.5], ['KILLED', 250, 66, 1.5], ['MEAT', 390, 74, 1.5]], '#1d3423'));
  });
}

class Meat {
  constructor() { this.parts = []; }

  add(geometry, cell, matrix) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    const [col, row] = cells[cell], uv = part.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (col + .02 + .96 * uv.getX(i)) / 4, (1 - row + .01 + .98 * uv.getY(i)) / 2);
    }
    if (matrix) part.applyMatrix4(matrix);
    this.parts.push(part);
  }

  // Rings from top to bottom: [drop, half width, half depth, x, z].
  loft(rings, cell, matrix) {
    const sides = 16, position = [], uv = [], index = [];
    const top = rings[0][0], span = rings[rings.length - 1][0] - top;
    const curve = new THREE.CatmullRomCurve3(rings.map(r => new THREE.Vector3(r[1], r[2], r[0])));
    const offset = new THREE.CatmullRomCurve3(rings.map(r => new THREE.Vector3(r[3] || 0, r[4] || 0, r[0])));
    const steps = (rings.length - 1) * 3;
    for (let i = 0; i <= steps; i++) {
      const size = curve.getPoint(i / steps), move = offset.getPoint(i / steps);
      for (let j = 0; j <= sides; j++) {
        const a = j / sides * TAU;
        position.push(move.x - Math.sin(a) * Math.max(.001, size.x), -size.z, move.y - Math.cos(a) * Math.max(.001, size.y));
        uv.push(j / sides, 1 - (size.z - top) / span);
        if (i < steps && j < sides) {
          const p = i * (sides + 1) + j, q = p + sides + 1;
          index.push(p, q, p + 1, p + 1, q, q + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    this.add(geometry, cell, matrix);
  }

  mesh(material) { return new THREE.Mesh(mergeGeometries(this.parts), material); }
}

function at(x, y, z, turn = 0, scale = 1, tilt = 0) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ')), new THREE.Vector3().setScalar(scale));
}

function hook(metal, x, y, z, drop = .09) {
  metal.taper([[x, y - .012, z - .017], [x, y + .017, z - .008], [x, y + .012, z + .014], [x, y - drop * .5, z + .004],
    [x, y - drop, z - .004], [x, y - drop - .012, z + .016], [x, y - drop + .014, z + .026]], () => .0042, 18, 5);
}

// A dressed sheep or pig, hung by the hind legs from a wooden gambrel.
function hangCarcass(meat, metal, wood, x, rail, z, turn, scale, cell = 'sheep') {
  const y = rail - .09, place = at(x, y, z, turn, scale);
  hook(metal, x, rail, z);
  const gambrel = new THREE.CylinderGeometry(.010, .010, .30, 6);
  gambrel.rotateZ(Math.PI / 2);
  wood.add(gambrel.applyMatrix4(place));
  for (const side of [-1, 1]) {
    meat.loft([[-.025, .010, .010, side * .125], [.06, .019, .018, side * .118], [.17, .050, .046, side * .092],
      [.29, .068, .066, side * .062], [.38, .040, .045, side * .045]], 'fat', place);
    meat.loft([[.74, .020, .020, side * .10, .03], [.83, .032, .030, side * .118, .045], [.93, .018, .018, side * .112, .060],
      [.99, .008, .008, side * .104, .064]], 'fat', place);
  }
  meat.loft([[.24, .050, .045], [.33, .098, .072], [.45, .088, .070], [.58, .112, .088], [.72, .128, .098],
    [.84, .112, .086], [.93, .056, .052], [1.02, .042, .040], [1.04, .012, .012]], cell, place);
}

function hangBeef(meat, metal, x, rail, z, turn, scale) {
  hook(metal, x, rail, z, .11);
  meat.loft([[-.01, .012, .012, .03], [.07, .030, .026, .03], [.18, .098, .062, .02], [.33, .142, .082, 0], [.47, .112, .066, -.02],
    [.62, .142, .072, -.01], [.80, .176, .086, .01], [.95, .160, .082, .02], [1.06, .096, .056, .04], [1.10, .020, .016, .05]],
  'beef', at(x, rail - .11, z, turn, scale));
}

function hangJoint(meat, metal, x, rail, z, turn, scale, cell = 'fat') {
  hook(metal, x, rail, z);
  meat.loft([[-.01, .010, .010], [.08, .018, .017], [.17, .050, .042], [.28, .078, .060], [.38, .070, .056], [.43, .026, .022]],
    cell, at(x, rail - .085, z, turn, scale));
}

function links(meat, points, radius, count) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const length = curve.getLength() / count, up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const t = (i + .5) / count;
    const link = new THREE.CapsuleGeometry(radius, Math.max(.001, length - 2 * radius), 3, 7);
    meat.add(link, 'sausage', new THREE.Matrix4().compose(curve.getPointAt(t),
      new THREE.Quaternion().setFromUnitVectors(up, curve.getTangentAt(t)), new THREE.Vector3(1, 1, 1)));
  }
}

function hangSausages(meat, metal, x, rail, z, width, drop) {
  for (const side of [-1, 1]) hook(metal, x + side * width / 2, rail, z, .06);
  const y = rail - .07;
  links(meat, [[x - width / 2, y, z], [x - width * .36, y - drop * .7, z], [x, y - drop, z],
    [x + width * .36, y - drop * .7, z], [x + width / 2, y, z]], .014, Math.max(6, Math.round(drop * 2.4 / .1)));
}

function roundOfBeef(meat, x, y, z, turn, radius) {
  const place = at(x, y + radius, z, turn);
  const side = new THREE.CylinderGeometry(radius, radius, .13, 18, 1, true);
  side.rotateX(Math.PI / 2);
  meat.add(side, 'fat', place);
  for (const face of [0, Math.PI]) {
    const cut = new THREE.CircleGeometry(radius, 18);
    cut.translate(0, 0, .065);
    cut.rotateY(face);
    meat.add(cut, 'cut', place);
  }
}

function ticket(meat, metal, x, y, z, turn) {
  metal.add(new THREE.CylinderGeometry(.002, .002, .10, 5), x, y + .05, z);
  meat.add(new THREE.PlaneGeometry(.095, .068), 'ticket', at(x, y + .115, z + .004, turn, 1, -.12));
}

function tileTexture() {
  const texture = canvasTexture(512, 512, ctx => {
    const rand = random(1903), size = 128;
    ctx.fillStyle = '#a39d8a';
    ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
      ctx.fillStyle = `hsl(${44 + rand() * 5} ${26 + rand() * 8}% ${80 + rand() * 6}%)`;
      ctx.fillRect(col * size + 1.5, row * size + 1.5, size - 3, size - 3);
    }
    // A small green dot set where every other group of tiles meets.
    ctx.fillStyle = '#2c4a30';
    for (const x of [0, 256, 512]) for (const y of [0, 256, 512]) {
      ctx.beginPath();
      ctx.moveTo(x - 25, y);
      ctx.lineTo(x, y - 25);
      ctx.lineTo(x + 25, y);
      ctx.lineTo(x, y + 25);
      ctx.fill();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// The shop beyond the door: tiled walls, a rail of sides and the counter.
function shopInterior() {
  return canvasTexture(256, 480, ctx => {
    const light = ctx.createLinearGradient(0, 0, 0, 480);
    light.addColorStop(0, '#8b7c5c');
    light.addColorStop(.6, '#75694f');
    light.addColorStop(1, '#3b3325');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 256, 480);
    ctx.strokeStyle = '#4d4433';
    ctx.lineWidth = 1;
    for (let i = 0; i < 480; i += 22) {
      ctx.strokeRect(-1, i, 258, 22);
      ctx.strokeRect(i, -1, 22, 482);
    }
    ctx.fillStyle = '#24372a';
    ctx.fillRect(0, 262, 256, 16);
    ctx.fillStyle = '#1b1814';
    ctx.fillRect(0, 44, 256, 6);
    for (const [x, w, h, colour] of [[48, 27, 205, '#57332a'], [116, 23, 180, '#8d7a62'], [176, 25, 214, '#5c352b'], [230, 20, 172, '#8d7a62']]) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(x, 50);
      ctx.bezierCurveTo(x + w * 1.5, 50 + h * .3, x + w * .5, 50 + h * .45, x + w, 50 + h * .75);
      ctx.quadraticCurveTo(x + w * .6, 50 + h, x, 50 + h);
      ctx.quadraticCurveTo(x - w * .8, 50 + h, x - w, 50 + h * .7);
      ctx.bezierCurveTo(x - w * .4, 50 + h * .45, x - w * 1.4, 50 + h * .3, x, 50);
      ctx.fill();
    }
    ctx.fillStyle = '#4a3623';
    ctx.fillRect(0, 372, 256, 108);
    ctx.fillStyle = '#b9b3a2';
    ctx.fillRect(0, 360, 256, 13);
  });
}

export function createButcherSign(width, height) {
  const map = canvasTexture(2048, Math.round(2048 * height / width), ctx => {
    const h = ctx.canvas.height;
    // Dark letters on a pale ground, as in the period photograph. The smaller words at
    // each end cannot be read there; "Family Butcher" is the usual wording.
    ctx.fillStyle = '#a3a27d';
    ctx.fillRect(0, 0, 2048, h);
    const rand = random(1905);
    for (let i = 0; i < 260; i++) {
      ctx.globalAlpha = .05 + rand() * .07;
      ctx.fillStyle = i % 2 ? '#83845f' : '#bdbb97';
      ctx.fillRect(rand() * 2048, rand() * h, 60 + rand() * 240, 6 + rand() * 30);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const [text, x, size, limit] of [['W. E. JACKMAN', 1024, 178, 1270], ['FAMILY', 205, 78, 280], ['BUTCHER', 1843, 78, 280]]) {
      ctx.save();
      ctx.translate(x, h / 2 + 8);
      ctx.scale(1, 1.3);
      ctx.font = `bold ${size}px Georgia, serif`;
      ctx.lineWidth = size * .05;
      ctx.strokeStyle = '#ddd6b6';
      ctx.strokeText(text, 0, 0, limit);
      ctx.fillStyle = '#1b2417';
      ctx.fillText(text, 0, 0, limit);
      ctx.restore();
    }
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ name: 'Jackman fascia', map, roughness: .45 }));
}

// Origin at the centre of the shop, on the plane of the windows and door, which
// stands back from the pavement. `half` reaches the sides of the recess and `depth`
// the back of the window bed. Photographs of the shop as Jackman's and later as
// Clay's show one wide window, with the door against the right side of the recess.
export function createButcherDisplay(mats, { half, door, doorHalf, depth, sill, floor, head }) {
  const root = new THREE.Group();
  root.name = 'Jackman butcher’s display';
  const paint = new THREE.MeshStandardMaterial({ name: 'Butcher’s green paint', color: '#1c2c1f', roughness: .42 });
  const tiles = new THREE.MeshStandardMaterial({ name: 'Butcher’s wall tiles', map: tileTexture(), roughness: .24 });
  // Daylight reflected about the pale shop, which has no light of its own here.
  tiles.emissive.set('#ffe6c0');
  tiles.emissiveMap = tiles.map;
  tiles.emissiveIntensity = .07;
  const marble = new THREE.MeshStandardMaterial({
    name: 'Butcher’s marble', roughness: .25,
    map: glazeTexture('#dedcd5', ['#c6c5c1', '#eeece6', '#d0ceca'], ['#85878a', '#a3a4a4'], 26)
  });
  const meatFinish = new THREE.MeshStandardMaterial({ name: 'Butcher’s meat', map: meatSheet(), roughness: .52 });
  const glass = mats.windowGlassPlain.clone();
  glass.map = null;
  glass.color.set('#c3d2d4');
  glass.opacity = .16;
  glass.metalness = 0;
  glass.roughness = .08;
  glass.emissiveIntensity = 0;

  const frame = new Pieces(), wall = new Pieces(), slab = new Pieces();
  const iron = new Pieces(), brass = new Pieces(), wood = new Pieces(), bead = new Pieces(), meat = new Meat();
  const slabY = sill, slope = .06, middle = -depth / 2;
  const surface = z => slabY - slope * (z + depth);
  const rail = head - .17;

  // Half-glazed door, with a pierced ventilator over it.
  const leaf = doorHalf - .065, stile = .075, light = 2 * (leaf - stile), sash = 2.43;
  frame.box(door, (floor + head) / 2, -.075, 2 * leaf, head - floor, .05);
  for (const side of [-1, 1]) {
    frame.box(door + side * (leaf - stile / 2), (floor + sash) / 2, -.035, stile, sash - floor, .05);
    frame.box(door + side * (doorHalf - .0325), (floor + head) / 2, -.03, .065, head - floor, .13);
  }
  for (const [y, h] of [[sash - .045, .09], [floor + .70, .10], [floor + .085, .17]]) frame.box(door, y, -.035, light, h, .05);
  frame.box(door, floor + .41, -.045, light - .10, .36, .025);
  const lightLow = floor + .75, lightTop = sash - .09;
  const interior = new THREE.Mesh(new THREE.PlaneGeometry(light, lightTop - lightLow),
    new THREE.MeshStandardMaterial({ name: 'Butcher’s shop interior', map: shopInterior(), roughness: .8 }));
  interior.position.set(door, (lightTop + lightLow) / 2, -.048);
  root.add(interior);
  brass.box(door, floor + .085, -.008, light, .10, .004);
  brass.add(new THREE.SphereGeometry(.028, 10, 8), door - leaf + stile / 2, floor + .80, .018);
  const bars = Math.round(light / .05);
  for (let i = 0; i <= bars; i++) iron.box(door + (i / bars - .5) * light, (sash + head) / 2, -.045, .012, head - sash - .04, .02);

  // One sheet of plate glass in a dark frame with a pale bead.
  const left = -half, right = door - doorHalf, width = right - left, x = (left + right) / 2;
  wall.box(x, (slabY + head) / 2, -depth, width, head - slabY, .012);
  for (const side of [left + .006, right - .006]) wall.box(side, (slabY + head) / 2, middle, .012, head - slabY, depth);
  const bed = new THREE.BoxGeometry(width, .055, depth);
  bed.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, x, 0, 1, -slope, slabY - slope * depth / 2 - .0275, 0, 0, 1, middle, 0, 0, 0, 1));
  slab.add(bed);
  const crown = head - .02, post = .060;
  for (const side of [-1, 1]) {
    frame.box(x + side * (width - post) / 2, (slabY + head) / 2, -.03, post, head - slabY, .085);
    bead.box(x + side * (width / 2 - post - .009), (slabY + crown - .07) / 2, .002, .018, crown - .07 - slabY, .030);
  }
  frame.box(x, crown - .035, -.03, width, .07, .085);
  bead.box(x, crown - .079, .002, width - 2 * post, .018, .030);
  const pane = new THREE.PlaneGeometry(width - 2 * post, crown - .07 - slabY);
  pane.translate(x, (crown - .07 + slabY) / 2, -.012);

  // Everything hangs from one rail inside, where the glass keeps off the dust.
  const inside = new THREE.CylinderGeometry(.013, .013, width, 8);
  inside.rotateZ(Math.PI / 2);
  iron.add(inside, x, rail, -.27);
  hangBeef(meat, iron, -1.02, rail, -.27, .12, .92);
  hangCarcass(meat, iron, wood, -.68, rail, -.27, -.10, .82);
  hangCarcass(meat, iron, wood, -.34, rail, -.27, .10, .90, 'pork');
  hangSausages(meat, iron, -.08, rail, -.27, .19, .46);
  hangJoint(meat, iron, .13, rail, -.27, -.2, 1.05, 'beef');
  hangJoint(meat, iron, .34, rail, -.27, .2, 1.05);
  // Chops laid in overlapping rows along the front of the slab.
  for (let i = 0; i < Math.floor((width - .24) / .055); i++) {
    if (i % 9 > 6) continue;
    const chop = new THREE.CircleGeometry(.044, 12);
    chop.scale(1.2, .85, 1);
    meat.add(chop, 'cut', at(left + .14 + i * .055, surface(-.10) + .022 + i % 2 * .004, -.10, .2, 1, -1.05));
  }
  for (const [px, z, turn, radius] of [[-.84, -.24, .25, .080], [-.20, -.26, -.15, .085], [.26, -.28, -.35, .070]]) {
    roundOfBeef(meat, px, surface(z), z, turn, radius);
  }
  for (const [px, turn] of [[-.62, .15], [.02, -.1], [.40, -.25]]) ticket(meat, iron, px, surface(-.18), -.18, turn);
  links(meat, [[-.02, surface(-.36) + .015, -.36], [.05, surface(-.25) + .015, -.25], [.13, surface(-.33) + .015, -.33],
    [.05, surface(-.38) + .030, -.38]], .015, 5);
  // Card of the kind seen in period photographs, here on the glass of the door.
  meat.add(new THREE.PlaneGeometry(.30, .21), 'placard', at(door, lightTop - .20, -.040));

  // The period photograph shows a shaded lamp hanging in the recess.
  const shade = new THREE.LatheGeometry([[.016, .10], [.030, .085], [.125, .012], [.130, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
  const lamp = new THREE.Mesh(shade, new THREE.MeshStandardMaterial({
    name: 'Enamelled lampshade', color: '#d9d6c8', roughness: .3, side: THREE.DoubleSide
  }));
  lamp.position.set(0, 2.10, .34);
  root.add(lamp);
  iron.add(new THREE.CylinderGeometry(.006, .006, head - 2.19, 6), 0, (head + 2.19) / 2, .34);
  iron.add(new THREE.SphereGeometry(.028, 10, 8), 0, 2.125, .34);

  const window = new THREE.Mesh(pane, glass);
  const ivory = new THREE.MeshStandardMaterial({ name: 'Ivory window bead', color: '#c9c19b', roughness: .35 });
  root.add(window, bead.mesh(ivory, 1), frame.mesh(paint, 1), wall.mesh(tiles, .5), slab.mesh(marble, .7), iron.mesh(mats.ironDark, 1),
    brass.mesh(mats.bronzeBell, 1), wood.mesh(mats.woodOak, 1), meat.mesh(meatFinish));
  return root;
}
