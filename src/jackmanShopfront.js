import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Glazed-ware surround of W. E. Jackman's butcher's shop, from Richard's modern
// photograph: wreathed blocks on fluted consoles, a dentil cornice and a round
// pediment with a horned cow's head. The profiles are read from the photograph;
// the sizes are fitted to the width of the shop in the older street view.

const TAU = Math.PI * 2;

// Clouded bottle-green glaze, almost black where it lies thick.
export function glazeTexture(base, clouds, veins, veinCount) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  let seed = 1905;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Draw across the edges as well, so that the glaze repeats without a seam.
  const wrapped = draw => {
    for (const x of [-size, 0, size]) for (const y of [-size, 0, size]) {
      ctx.save();
      ctx.translate(x, y);
      draw();
      ctx.restore();
    }
  };
  for (let i = 0; i < 130; i++) {
    const x = rand() * size, y = rand() * size, r = 18 + rand() * 70;
    const colour = clouds[i % clouds.length], stretch = .35 + rand() * .5, turn = rand() * Math.PI;
    wrapped(() => {
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.scale(1, stretch);
      const cloud = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      cloud.addColorStop(0, colour + '80');
      cloud.addColorStop(1, colour + '00');
      ctx.fillStyle = cloud;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    });
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < veinCount; i++) {
    let x = rand() * size, y = rand() * size, heading = .6 + rand() * .9;
    const points = [[x, y]];
    for (let j = 0; j < 9; j++) {
      heading += (rand() - .5) * .9;
      points.push([x += Math.cos(heading) * 17, y += Math.sin(heading) * 17]);
    }
    const width = .5 + rand() * 1.5, colour = veins[i % veins.length];
    wrapped(() => {
      ctx.strokeStyle = colour + '4c';
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([px, py], j) => j ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
      ctx.stroke();
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// Every piece is collected by finish and merged, so the whole surround costs two draws.
export class Pieces {
  constructor() { this.parts = []; }

  add(geometry, x = 0, y = 0, z = 0) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const name of Object.keys(part.attributes)) {
      if (name !== 'position' && name !== 'normal') part.deleteAttribute(name);
    }
    part.translate(x, y, z);
    this.parts.push(part);
    return part;
  }

  box(x, y, z, w, h, d) { return this.add(new THREE.BoxGeometry(w, h, d), x, y, z); }

  // A moulding running along x. The profile is [projection, height].
  moulding(profile, width, x = 0, y = 0) {
    const shape = new THREE.Shape(profile.map(([z, py]) => new THREE.Vector2(z, py)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geometry.rotateY(-Math.PI / 2);
    return this.add(geometry, x + width / 2, y);
  }

  // Half a ring, as an arch standing on its springing line.
  arch(outer, inner, x, y, back, front, bevel = 0) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outer - bevel, 0, Math.PI, false);
    if (inner) shape.absarc(0, 0, inner + bevel, Math.PI, 0, true);
    shape.closePath();
    return this.add(new THREE.ExtrudeGeometry(shape, {
      depth: front - back - bevel, curveSegments: 28,
      bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3
    }), x, y, back);
  }

  leaf(x, y, z, length, width, angle, depth = width * .6) {
    const geometry = new THREE.SphereGeometry(1, 8, 6);
    geometry.scale(length / 2, width / 2, depth / 2);
    geometry.rotateZ(angle);
    return this.add(geometry, x, y, z);
  }

  // A tube whose radius follows the curve, for horns, scrolls and foliage.
  taper(points, radiusAt, segments = 18, sides = 8, flatten = 1) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const geometry = new THREE.TubeGeometry(curve, segments, 1, sides);
    const position = geometry.attributes.position;
    const v = new THREE.Vector3(), centre = new THREE.Vector3();
    for (let i = 0; i <= segments; i++) {
      curve.getPointAt(i / segments, centre);
      const radius = radiusAt(i / segments);
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        v.fromBufferAttribute(position, k).sub(centre).multiplyScalar(radius);
        position.setXYZ(k, centre.x + v.x, centre.y + v.y, centre.z + v.z * flatten);
      }
    }
    geometry.computeVertexNormals();
    return this.add(geometry);
  }

  // Draw everything made so far in towards the wall, keeping its height and width.
  setBack(from, wall, scale) {
    const matrix = new THREE.Matrix4().makeScale(1, 1, scale).setPosition(0, 0, wall - from * scale);
    for (const part of this.parts) part.applyMatrix4(matrix);
  }

  mesh(material, repeat) {
    const geometry = mergeGeometries(this.parts);
    const { position, normal } = geometry.attributes;
    // Lay the glaze over each face in metres so that no piece stretches it.
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
      uv[i * 2] = (nx > ny && nx > nz ? z : x) / repeat;
      uv[i * 2 + 1] = (ny > nx && ny >= nz ? z : y) / repeat;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return new THREE.Mesh(geometry, material);
  }
}

// The head is lofted from poll to muzzle, then hung forward from the shield.
function addCowHead(glaze, relief, x, y, z) {
  const head = new Pieces(), dark = new Pieces();
  // Position along the face, half width, forehead side, throat side.
  const sections = [
    [0, .036, .014, -.035], [.05, .078, .040, -.060], [.13, .099, .054, -.080],
    [.24, .106, .058, -.090], [.32, .099, .057, -.092], [.43, .079, .053, -.086],
    [.55, .066, .050, -.074], [.67, .061, .048, -.064], [.77, .069, .052, -.062],
    [.87, .079, .055, -.060], [.95, .071, .044, -.050], [1, .042, .016, -.026]
  ];
  const length = .36, sides = 24;
  const vertices = [], faces = [];
  for (const [t, half, front, back] of sections) {
    for (let j = 0; j < sides; j++) {
      const a = j / sides * TAU, c = Math.cos(a), s = Math.sin(a);
      const px = Math.sign(c) * Math.abs(c) ** .8 * half;
      let pz = (front + back) / 2 + Math.sign(s) * Math.abs(s) ** .8 * (front - back) / 2;
      // Hollow the cheeks below the eyes, either side of the nose bone.
      if (s > 0 && t > .33 && t < .75) pz -= .013 * Math.sin(Math.abs(c) * Math.PI);
      vertices.push(px, -t * length, pz);
    }
  }
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      faces.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  for (const [start, flip] of [[0, false], [(sections.length - 1) * sides, true]]) {
    for (let j = 1; j < sides - 1; j++) {
      faces.push(start, ...(flip ? [start + j + 1, start + j] : [start + j, start + j + 1]));
    }
  }
  const skull = new THREE.BufferGeometry();
  skull.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  // The rings run anticlockwise when seen from the poll.
  for (let i = 0; i < faces.length; i += 3) [faces[i + 1], faces[i + 2]] = [faces[i + 2], faces[i + 1]];
  skull.setIndex(faces);
  skull.computeVertexNormals();
  head.add(skull);

  for (const side of [-1, 1]) {
    // Short horns, curving out and then up to the tip.
    head.taper([[side * .050, -.018, -.012], [side * .105, .000, -.010], [side * .158, -.004, .014],
      [side * .196, .008, .044], [side * .210, .034, .074]], t => .030 * (1 - t) ** .6 + .005, 18, 10);
    head.taper([[side * .070, -.060, -.030], [side * .110, -.068, -.026], [side * .150, -.086, -.012],
      [side * .172, -.104, .000]], t => .006 + .023 * Math.sin(Math.PI * Math.min(1, t * .9 + .1)), 12, 8, .5);
    // Eye, with heavy lids above and below.
    dark.add(new THREE.SphereGeometry(.018, 10, 8), side * .087, -.100, .040);
    head.taper([[side * .058, -.092, .056], [side * .078, -.078, .056], [side * .100, -.084, .036],
      [side * .107, -.102, .010]], () => .0088, 10, 6);
    head.taper([[side * .062, -.108, .054], [side * .084, -.120, .046], [side * .103, -.114, .020]], () => .006, 8, 6);
    // Flared nostrils and the corner of the mouth.
    const nostril = new THREE.TorusGeometry(.0145, .0062, 6, 12);
    const hollow = new THREE.SphereGeometry(.0115, 8, 6);
    hollow.scale(1, 1.25, .5);
    hollow.rotateY(side * .75);
    dark.add(hollow, side * .042, -.306, .047);
    nostril.scale(1, 1.25, 1);
    nostril.rotateY(side * .75);
    head.add(nostril, side * .042, -.306, .047);
    head.taper([[side * .008, -.340, .036], [side * .048, -.336, .030], [side * .074, -.316, .000]],
      () => .0055, 10, 6);
  }
  // Rows of tight curls between the horns, falling over the forehead.
  for (const [row, count, spread, depth] of [[.020, 6, .070, .012], [-.004, 7, .080, .044],
    [-.028, 6, .072, .060], [-.052, 5, .054, .064], [-.076, 3, .028, .064]]) {
    for (let i = 0; i < count; i++) {
      const u = count > 1 ? i / (count - 1) * 2 - 1 : 0;
      const curl = new THREE.TorusGeometry(.0115, .0078, 6, 9);
      curl.rotateX((i % 2 ? .5 : -.4));
      curl.rotateY(u * .7);
      head.add(curl, u * spread, row + (i % 2) * .006, depth - .018 * u * u);
    }
  }
  const pose = new THREE.Matrix4().compose(
    new THREE.Vector3(),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-.50, .20, 0, 'YXZ')),
    new THREE.Vector3().setScalar(1.08)
  );
  // Shallow enough to suit the front, but still the boldest part of it.
  pose.premultiply(new THREE.Matrix4().makeScale(1, 1, .62)).setPosition(x, y, z);
  for (const part of head.parts) relief.add(part.applyMatrix4(pose));
  for (const part of dark.parts) glaze.add(part.applyMatrix4(pose));
}

function addWreath(relief, x, y, z) {
  const ring = new THREE.TorusGeometry(.092, .017, 8, 32);
  ring.scale(.92, 1.12, 1);
  relief.add(ring, x, y, z);
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * TAU, out = i % 2 ? .012 : -.010;
    const px = Math.cos(a) * (.092 + out) * .92, py = Math.sin(a) * (.092 + out) * 1.12;
    // The leaves run up both sides to the ribbon at the top.
    relief.leaf(x + px, y + py, z + .014, .040, .021, a + (px > 0 ? 1 : -1) * (Math.PI / 2 - (i % 2 ? .4 : -.4)));
  }
  for (const side of [-1, 1]) {
    relief.leaf(x + side * .030, y + .116, z + .012, .056, .024, side * .45);
    relief.leaf(x + side * .062, y + .104, z + .006, .046, .013, -side * .75);
  }
  relief.leaf(x, y + .106, z + .022, .026, .028, 0, .026);
}

// Fluted S-shaped console below each block, with a leaf at its head.
function addConsole(glaze, relief, x, bottom, top, width) {
  const across = 36, down = 24, back = .30;
  const curve = new THREE.CatmullRomCurve3([[.950, 0], [.975, .16], [.925, .36], [.730, .60], [.510, .82], [.430, 1]]
    .map(([z, t]) => new THREE.Vector3(z, t, 0)));
  const vertices = [], faces = [];
  for (let i = 0; i <= down; i++) {
    const p = curve.getPoint(i / down), y = top - p.y * (top - bottom);
    for (let j = 0; j <= across; j++) {
      const u = j / across * 2 - 1;
      const flute = Math.abs(u) < .84 ? .034 * Math.abs(Math.sin((u / .84 + 1) * Math.PI * 1.5)) ** .8 : 0;
      vertices.push(x + u * width / 2, y, p.x - flute);
      if (i < down && j < across) {
        const a = i * (across + 1) + j, b = a + across + 1;
        faces.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const face = new THREE.BufferGeometry();
  face.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  face.setIndex(faces);
  face.computeVertexNormals();
  glaze.add(face);
  // Solid cheeks close the sides; the core lies behind the flutes.
  const solid = (inset, w, at) => glaze.moulding([[back, bottom],
    ...curve.getPoints(down).map(p => [p.x - inset, top - p.y * (top - bottom)]).reverse(), [back, top]], w, at);
  const cheek = width * .08;
  solid(.036, width - .002, x);
  for (const side of [-1, 1]) solid(.0005, cheek, x + side * (width - cheek) / 2);
  for (let i = -3; i <= 3; i++) {
    const lean = i * .27, reach = .13 - Math.abs(i) * .012;
    relief.taper([[x + i * .010, top - .125, .955], [x + i * .020, top - .06, .974],
      [x + Math.sin(lean) * reach, top - .125 + Math.cos(lean) * reach, .986]],
      t => .005 + .013 * Math.sin(Math.PI * (.15 + .75 * t)), 8, 6, .6);
  }
}

function addPediment(glaze, relief, base) {
  const spring = base + .095, back = .30;
  // Moulded outer arch, plain voussoirs, then the recessed tympanum.
  glaze.arch(.550, .505, 0, spring, back, .770, .012);
  glaze.arch(.520, .455, 0, spring, back, .745, .010);
  glaze.arch(.470, .368, 0, spring, back, .712);
  glaze.arch(.372, 0, 0, spring, back, .645);
  glaze.box(0, base + .048, (.712 + back) / 2, 1.09, .096, .712 - back);
  relief.arch(.372, .354, 0, spring, .640, .706);
  relief.box(0, spring + .008, .672, .74, .016, .066);
  for (let i = 1; i < 10; i++) {
    const a = i / 10 * Math.PI, joint = new THREE.BoxGeometry(.084, .0035, .002);
    joint.rotateZ(a);
    relief.add(joint, Math.cos(a) * .413, spring + Math.sin(a) * .413, .7125);
  }
  for (const side of [-1, 1]) {
    glaze.moulding([[back, 0], [.70, 0], [.70, .05], [.725, .062], [.748, .092], [.765, .096], [.765, .122], [back, .122]],
      .20, side * .645, base);
    // Scrolling acanthus fills the space between the shield and the arch.
    for (const [cx, cy, r, turn] of [[.158, .165, .046, 0], [.250, .098, .040, 1.1], [.180, .062, .028, 2.4]]) {
      const points = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, a = turn + t * 8.2, radius = r * (1 - .78 * t);
        points.push([side * (cx + Math.cos(a) * radius), spring + cy + Math.sin(a) * radius, .656 + .012 * t]);
      }
      relief.taper(points, t => .0115 - .005 * t, 26, 6);
      for (let i = 0; i < 5; i++) {
        const a = turn - .5 + i * .62;
        relief.leaf(side * (cx + Math.cos(a) * r * 1.42), spring + cy + Math.sin(a) * r * 1.42, .654,
          .046, .019, side > 0 ? a + .5 : Math.PI - a - .5, .022);
      }
    }
    relief.taper([[side * .125, spring + .035, .655], [side * .21, spring + .030, .662], [side * .325, spring + .042, .655]],
      t => .016 * (1 - t) + .004, 12, 6);
  }
  // Dark shield with a ledge and two blocks beneath the head.
  glaze.box(0, spring + .180, .660, .225, .330, .040);
  glaze.box(0, spring + .022, .695, .270, .028, .105);
  for (const side of [-1, 1]) {
    glaze.box(side * .106, spring + .185, .684, .014, .300, .014);
    glaze.box(side * .050, spring - .006, .706, .048, .030, .075);
  }
  // A thick garland hangs below the ledge from either side.
  const swag = [];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI + i / 16 * Math.PI;
    swag.push([Math.cos(a) * .172, spring + .100 + Math.sin(a) * .135, .735 - .045 * Math.abs(Math.cos(a))]);
  }
  relief.taper(swag, t => .015 + .012 * Math.sin(Math.PI * t), 32, 8);
  for (let i = 1; i < 32; i++) {
    const t = i / 32, a = Math.PI + t * Math.PI, out = (i % 2 ? 1 : -1) * .010;
    relief.leaf(Math.cos(a) * (.172 + out), spring + .100 + Math.sin(a) * (.135 + out),
      .750 - .045 * Math.abs(Math.cos(a)), .034, .019, a + Math.PI / 2 + (i % 2 ? .4 : -.4), .018);
  }
}

// Tiled pilaster, from Richard's photograph of the shop's side: olive margins round a
// sunk sage-green panel in an ivory moulding, over a half-round and a dark plinth.
// Richard notes that it is virtually flush with the walls on either side.
// The photograph ends below the console, so the top of the panel repeats the foot.
function addPilaster({ glaze, ivory, sage }, x, foot, top, console, width) {
  const back = -.02, front = .115, shaft = width - .02, half = shaft / 2;
  const plinth = foot + .43, panelBottom = plinth + .155, panelTop = console - .095;
  const opening = half - .057, field = opening - .032;
  const slab = (y0, y1, x0, x1, face) => glaze.box(x + (x0 + x1) / 2, (y0 + y1) / 2, (back + face) / 2, x1 - x0, y1 - y0, face - back);
  slab(foot, top, -half, half, front - .025);
  slab(foot, top, -half, -opening, front);
  slab(foot, top, opening, half, front);
  slab(foot, panelBottom, -opening, opening, front);
  slab(panelTop, top, -opening, opening, front);
  slab(foot, plinth, -width / 2, width / 2, front + .008);
  // Half-round on the front and both returns.
  const roll = new THREE.CapsuleGeometry(.024, width - .012, 5, 12);
  roll.rotateZ(Math.PI / 2);
  glaze.add(roll, x, plinth + .022, front - .002);
  for (const side of [-1, 1]) {
    const end = new THREE.CylinderGeometry(.024, .024, front - back, 12);
    end.rotateX(Math.PI / 2);
    glaze.add(end, x + side * (width / 2 - .006), plinth + .022, (front + back) / 2);
  }

  const height = panelTop - panelBottom, middle = (panelTop + panelBottom) / 2;
  sage.box(x, middle, front - .022, field * 2, height, .012);
  // Bold outer roll, a flat, then a fine inner bead.
  const bead = (radius, inset, z) => {
    const across = 2 * (opening - inset), up = height - 2 * inset;
    for (const side of [-1, 1]) {
      ivory.add(new THREE.CylinderGeometry(radius, radius, up, 10), x + side * across / 2, middle, z);
      const rail = new THREE.CylinderGeometry(radius, radius, across, 10);
      rail.rotateZ(Math.PI / 2);
      ivory.add(rail, x, middle + side * up / 2, z);
    }
  };
  for (const side of [-1, 1]) {
    ivory.box(x + side * (opening + field) / 2, middle, front - .019, opening - field, height, .016);
    ivory.box(x, middle + side * (height - opening + field) / 2, front - .019, opening * 2, opening - field, .016);
  }
  bead(.0100, .0110, front - .010);
  bead(.0045, .0280, front - .011);

  // Pale joints between the courses, following the face of each part.
  for (let y = plinth + .235; y < console - .03; y += .235) {
    for (const side of [-1, 1]) ivory.box(x + side * (opening + half) / 2, y, front, half - opening, .0025, .0012);
    if (y > panelBottom + .04 && y < panelTop - .04) glaze.box(x, y, front - .016, field * 2, .0022, .0012);
  }
  ivory.box(x, plinth + .047, front, shaft, .003, .0012);
}

// Origin at the centre of the shop, on the wall face. `width` is measured over the pilasters.
export function createJackmanSurround({ width, pilasterW, foot, fasciaTop }) {
  const glaze = new Pieces(), relief = new Pieces(), ivory = new Pieces(), sage = new Pieces();
  const inner = width - 2 * pilasterW, back = .30;
  const cornice = .180, block = fasciaTop + .330;

  // Dentil course below a stepped cornice.
  glaze.box(0, fasciaTop + .032, .575, inner, .064, .55);
  const dentils = Math.round(inner / .068);
  for (let i = 0; i < dentils; i++) {
    glaze.box((i + .5) / dentils * inner - inner / 2, fasciaTop + .038, .866, .040, .050, .036);
  }
  glaze.moulding([[back, .064], [.888, .064], [.888, .084], [.902, .094], [.930, .102], [.942, .124],
    [.972, .130], [.972, .158], [.985, .166], [.985, cornice], [back, cornice]], inner, 0, fasciaTop);

  for (const side of [-1, 1]) {
    const x = side * (width - pilasterW) / 2;
    addConsole(glaze, relief, x, fasciaTop - .62, fasciaTop - .01, pilasterW - .02);
    // Wreathed block, moulded cap and the round-topped head above it.
    glaze.box(x, fasciaTop + .165, (.945 + back) / 2, pilasterW, .350, .945 - back);
    addWreath(relief, x, fasciaTop + .165, .950);
    const cap = pilasterW + .036;
    glaze.moulding([[back, 0], [.950, 0], [.956, .016], [.980, .026], [.992, .050], [1.008, .054], [1.008, .080], [back, .080]],
      cap, x, block);
    glaze.arch(cap / 2 - .004, cap / 2 - .046, x, block + .080, back, 1.0, .010);
    glaze.arch(cap / 2 - .040, 0, x, block + .080, back, .955);
  }
  addPediment(glaze, relief, fasciaTop + cornice);

  // The profiles above stand twice as far from the wall as the front really does.
  const wall = .09, depth = .5;
  for (const pieces of [glaze, relief]) pieces.setBack(back, wall, depth);
  for (const side of [-1, 1]) {
    addPilaster({ glaze, ivory, sage }, side * (width - pilasterW) / 2, foot, fasciaTop, fasciaTop - .62, pilasterW);
  }
  addCowHead(glaze, relief, 0, fasciaTop + cornice + .480, .345);

  const glazed = new THREE.MeshStandardMaterial({
    name: 'Bottle-green glazed ware', roughness: .27, metalness: 0,
    map: glazeTexture('#373e19', ['#191e0c', '#555e27', '#242c15', '#626229'], ['#6f7140', '#0f120a'], 26)
  });
  // The glaze runs thin over the carving, which shows olive and buff.
  const carved = new THREE.MeshStandardMaterial({
    name: 'Olive glazed relief', roughness: .34, metalness: 0,
    map: glazeTexture('#777049', ['#474b2a', '#958a5c', '#5b5c34', '#a89c6e'], ['#30361f', '#b5aa7e'], 8)
  });
  const surround = new THREE.Group();
  surround.name = 'Jackman glazed surround';
  const cream = new THREE.MeshStandardMaterial({
    name: 'Ivory glazed moulding', roughness: .26, map: glazeTexture('#d2caa4', ['#bdb58c', '#dfd8b8', '#c4be98'], ['#8d8763'], 6)
  });
  const pale = new THREE.MeshStandardMaterial({
    name: 'Sage glazed panel', roughness: .22, map: glazeTexture('#9ba384', ['#8f9776', '#a8af93', '#a0a383'], ['#878f72'], 5)
  });
  surround.add(glaze.mesh(glazed, .8), relief.mesh(carved, .4), ivory.mesh(cream, .4), sage.mesh(pale, .5));
  return surround;
}
