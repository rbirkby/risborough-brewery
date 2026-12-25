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

// The bull's head, after Richard's close photograph: a long face with flat, glossy
// cheeks, heavy lids, cupped ears under forward-curving horns, and a shock of wavy
// hair from the poll to between the eyes. Sizes in metres before the pose is applied.
// x runs across the face, y down from the poll and z out from the forehead.
const HEAD_LENGTH = .335, HEAD_TILT = .46;

// Position along the face, half width, front, and how squarely the front is cut.
const HEAD_SECTIONS = [
  [0, .058, .012, .90], [.06, .076, .038, .85], [.15, .086, .056, .78], [.28, .092, .063, .72],
  [.40, .096, .060, .68], [.50, .088, .055, .64], [.61, .073, .050, .62], [.71, .067, .048, .64],
  [.80, .073, .052, .70], [.88, .079, .053, .78], [.95, .076, .046, .84], [1, .068, .034, .90]
];

function headSection(t) {
  let i = 1;
  while (i < HEAD_SECTIONS.length - 1 && HEAD_SECTIONS[i][0] < t) i++;
  const p = HEAD_SECTIONS[Math.max(0, i - 2)], a = HEAD_SECTIONS[i - 1], b = HEAD_SECTIONS[i];
  const q = HEAD_SECTIONS[Math.min(HEAD_SECTIONS.length - 1, i + 1)];
  const u = (t - a[0]) / (b[0] - a[0]);
  const blend = k => {
    const slopeA = (b[k] - p[k]) / (b[0] - p[0]) * (b[0] - a[0]), slopeB = (q[k] - a[k]) / (q[0] - a[0]) * (b[0] - a[0]);
    return a[k] + u * (slopeA + u * (3 * (b[k] - a[k]) - 2 * slopeA - slopeB + u * (2 * (a[k] - b[k]) + slopeA + slopeB)));
  };
  return { half: blend(1), front: blend(2), square: blend(3) };
}

// Raised and hollowed places, mirrored: line from, line to, radius, height.
const HEAD_MODELLING = [
  [[.056, -.112, .062], [.094, -.106, .022], .017, .017],   // brow
  [[.094, -.106, .022], [.104, -.126, -.020], .017, .008],  // temple
  [[.060, -.140, .054], [.070, -.152, .044], .011, -.008],  // inner corner of the eye
  [[.100, -.172, -.010], [.078, -.212, .024], .019, .007],  // cheekbone
  [[.066, -.170, .046], [.058, -.205, .046], .014, -.007],  // hollow by the nose
  [[.076, -.222, -.015], [.070, -.250, -.005], .028, -.007], // behind the muzzle
  [[.048, -.272, .050], [.062, -.280, .038], .013, -.021],  // nostril
  [[.048, -.252, .054], [.070, -.264, .036], .011, .007],   // wing of the nostril
  [[.000, -.352, .024], [.052, -.346, .006], .006, -.009],  // mouth
  [[.052, -.346, .006], [.066, -.322, -.070], .006, -.010],
  [[.000, -.285, .054], [.000, -.322, .046], .008, -.005]   // cleft of the nose
].map(([a, b, radius, height]) => ({ a: new THREE.Vector3(...a), b: new THREE.Vector3(...b), radius, height }));

const headLine = new THREE.Line3(), headNear = new THREE.Vector3(), headPlace = new THREE.Vector3();

// A point on the face: t from the poll to the lips, angle 0 to the right and a quarter turn to the front.
// Past the lips, `close` draws the chin and jaw together underneath, from 0 to 1.
function headPoint(t, angle, target, close = 0) {
  const { half, front, square } = headSection(t);
  const c = Math.cos(angle), s = Math.sin(angle), middle = front - .062;
  let x = Math.sign(c) * Math.abs(c) ** square * half, z, nx = c, nz = s;
  if (s >= 0) z = middle + s ** square * .062;
  else {
    // Jaw and throat run back into the shield, narrowing below the cheeks.
    const depth = .085 + t * HEAD_LENGTH * Math.tan(HEAD_TILT);
    z = middle + s * depth;
    x *= 1 - .30 * s * s * THREE.MathUtils.smoothstep(t, .15, .6);
  }
  // The underside of the jaw is level once the head is tilted out from the wall.
  let y = -t * HEAD_LENGTH + (front - z) * Math.tan(HEAD_TILT) * THREE.MathUtils.smoothstep(t, .55, .97);
  const turn = Math.cos(close * Math.PI / 2), drop = Math.sin(close * Math.PI / 2);
  x *= turn;
  y -= drop * (s > 0 ? .040 : .040 + .012 * s);
  z -= Math.max(0, s) * .034 * (1 - turn);
  nx *= turn;
  nz *= turn;
  headPlace.set(Math.abs(x), y, z);
  let lift = 0;
  for (const { a, b, radius, height } of HEAD_MODELLING) {
    const distance = headLine.set(a, b).closestPointToPoint(headPlace, true, headNear).distanceToSquared(headPlace);
    if (distance < radius * radius * 6) lift += height * Math.exp(-distance / (radius * radius));
  }
  // Folds of skin and hair along the jaw.
  if (s < 0) lift += .0034 * Math.sin(t * 74 + s * 5) * -s * THREE.MathUtils.smoothstep(t, .5, .7);
  return target.set(x + nx * lift, y - drop * lift, z + nz * lift);
}

// Where the forehead or nose lies at a given distance from the centre line.
function headFront(x, t, target) {
  const { half, square } = headSection(t);
  return headPoint(t, Math.acos(THREE.MathUtils.clamp(Math.sign(x) * Math.min(1, Math.abs(x) / half) ** (1 / square), -1, 1)), target);
}

function addBullsHead(bronze, x, y, z) {
  const head = new Pieces();
  const rows = 62, face = 50, sides = 56, vertices = [], faces = [];
  const point = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j < sides; j++) {
      // Crowd the points towards the front, where the modelling is.
      const u = j / sides * TAU;
      headPoint(Math.min(1, i / face), u + .28 * Math.cos(u), point, Math.max(0, i - face) / (rows - face));
      vertices.push(point.x, point.y, point.z);
      if (i < rows) {
        const a = i * sides + j, b = i * sides + (j + 1) % sides;
        faces.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
  }
  for (let j = 1; j < sides - 1; j++) faces.push(0, j + 1, j);
  const skull = new THREE.BufferGeometry();
  skull.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  skull.setIndex(faces);
  skull.computeVertexNormals();
  head.add(skull);

  for (const side of [-1, 1]) {
    const at = (px, py, pz) => [side * px, py, pz];
    // Stout horns, out from the poll and then forward to a blunt tip.
    head.taper([at(.040, -.030, -.022), at(.086, -.020, -.014), at(.132, -.026, .014), at(.162, -.062, .064), at(.170, -.116, .118)],
      t => (.034 - .021 * t ** 1.25) * Math.sqrt(1.02 - Math.max(0, (t - .86) / .14) ** 2), 32, 14);
    // Collar of skin at the root of the horn.
    head.taper([at(.070, -.052, .012), at(.090, -.044, -.004), at(.092, -.034, -.036)], t => .006 + .008 * Math.sin(Math.PI * t), 10, 8);

    // Eyeball between folded lids, looking outwards.
    const angle = side > 0 ? .60 : Math.PI - .60;
    const eye = headPoint(.415, angle, new THREE.Vector3());
    const out = new THREE.Vector3(side * .80, .04, .60).normalize();
    const along = new THREE.Vector3(-side * .52, -.42, .70);
    along.addScaledVector(out, -along.dot(out)).normalize();
    const up = new THREE.Vector3().crossVectors(along, out).multiplyScalar(-side).normalize();
    if (up.y < 0) up.negate();
    const ball = new THREE.SphereGeometry(.0195, 18, 12);
    head.add(ball, eye.x - out.x * .0095, eye.y - out.y * .0095, eye.z - out.z * .0095);
    const lid = (from, to, wide, high, lift, radius) => {
      const points = [];
      for (let i = 0; i <= 8; i++) {
        const a = from + (to - from) * i / 8;
        const bulge = lift * (.35 + .65 * Math.abs(Math.sin(a)));
        points.push(eye.clone().addScaledVector(along, Math.cos(a) * wide).addScaledVector(up, Math.sin(a) * high)
          .addScaledVector(out, bulge).toArray());
      }
      head.taper(points, t => radius * (.55 + .45 * Math.sin(Math.PI * t)), 16, 7);
    };
    lid(-.10, Math.PI + .10, .0276, .0165, .0085, .0066);
    lid(.10, Math.PI - .10, .0350, .0268, .0040, .0074);
    lid(-.05, -Math.PI + .05, .0272, .0140, .0050, .0050);

    // Nostril: a hollow in a rim that curls in on itself.
    const nose = new THREE.Vector3(side * .0570, -.274, .046);
    const face = new THREE.Vector3(side * .62, -.10, .78).normalize();
    const across = new THREE.Vector3(side * .75, .15, -.60);
    across.addScaledVector(face, -across.dot(face)).normalize();
    const rise = new THREE.Vector3().crossVectors(face, across).multiplyScalar(side);
    if (rise.y < 0) rise.negate();
    const curl = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, a = -.9 + t * 4.6, radius = .0175 - .0070 * t ** 2;
      curl.push(nose.clone().addScaledVector(across, Math.cos(a) * radius * 1.15).addScaledVector(rise, Math.sin(a) * radius * .85)
        .addScaledVector(face, -.002 - .004 * t).toArray());
    }
    head.taper(curl, t => .0020 + .0048 * Math.sin(Math.PI * (.10 + .80 * t)), 22, 6);
    addBullsEar(head, side);
  }

  // Wavy locks in overlapping rows, narrowing to a point between the eyes.
  const lockRandom = seeded(1903);
  for (let row = 0; row < 11; row++) {
    const from = -.015 + row * .049, spread = .070 * (1 - (row / 12.5) ** 1.7);
    const count = Math.max(2, Math.round(spread / .0095));
    for (let i = 0; i < count; i++) {
      const u = count > 1 ? (i + (row % 2 ? .5 : 0)) / (count - .5) * 2 - 1 : 0;
      const start = u * spread, sway = (lockRandom() < .5 ? -1 : 1) * (.006 + .005 * lockRandom());
      const length = .110 + .035 * lockRandom(), points = [];
      for (let j = 0; j <= 5; j++) {
        const s = j / 5, t = from + s * length;
        // The tip hooks back on itself like a flame.
        const px = start * (1 + .10 * s) + sway * Math.sin(s * 4.6) + u * .004;
        headFront(px, Math.max(.004, t), point);
        points.push([point.x, point.y + (t < .004 ? .012 : 0), point.z + .004 + .007 * Math.sin(Math.PI * Math.min(1, s * 1.15))]);
      }
      head.taper(points, t => .0012 + .0076 * Math.sin(Math.PI * (.22 + .78 * t)) ** .8, 10, 6, .9);
    }
  }

  const pose = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-HEAD_TILT, 0, 0)), new THREE.Vector3().setScalar(.96));
  for (const part of head.parts) bronze.add(part.applyMatrix4(pose));
}

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// A cupped ear with a thick rolled edge, hanging out and back from below the horn.
function addBullsEar(head, side) {
  const root = new THREE.Vector3(side * .074, -.076, -.022), tip = new THREE.Vector3(side * .164, -.130, -.078);
  const wide = new THREE.Vector3(side * .25, .95, .10).normalize(), deep = new THREE.Vector3(side * .66, -.10, .74).normalize();
  const lengths = 12, widths = 10;
  const place = (u, v, back) => {
    const half = .056 * Math.sin(Math.PI * Math.min(1, .16 + .84 * u)) ** .62;
    const cup = (1 - v * v) * .036 * Math.sin(Math.PI * (.18 + .72 * u)) + back;
    return root.clone().lerp(tip, u).addScaledVector(wide, v * half - .008 * u * u).addScaledVector(deep, -cup);
  };
  for (const back of [0, .007]) {
    const vertices = [], faces = [];
    for (let i = 0; i <= lengths; i++) for (let j = 0; j <= widths; j++) {
      vertices.push(...place(i / lengths, j / widths * 2 - 1, back).toArray());
      if (i < lengths && j < widths) {
        const a = i * (widths + 1) + j, b = a + widths + 1;
        const quad = [a, b, a + 1, a + 1, b, b + 1];
        faces.push(...(side > 0 === (back === 0) ? quad : quad.reverse()));
      }
    }
    const surface = new THREE.BufferGeometry();
    surface.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    surface.setIndex(faces);
    surface.computeVertexNormals();
    head.add(surface);
  }
  const edge = [];
  for (let i = 0; i <= 10; i++) edge.push(place(i / 10, 1, .003).toArray());
  for (let i = 9; i >= 0; i--) edge.push(place(i / 10, -1, .003).toArray());
  head.taper(edge, t => .0052 + .0022 * Math.sin(t * 21), 40, 7);
  // Hair inside the ear.
  for (const v of [-.35, .05, .42]) {
    head.taper([0, .35, .7].map((u, i) => place(.08 + u, v * (1 - .3 * u), -.003 - .002 * i).toArray()), t => .0045 * (1 - t) + .001, 8, 5);
  }
}

// Leaves spring from behind the ears, follow the jaw down the shield and meet at a rosette.
function addShieldFoliage(bronze, x, y, z) {
  const leafRandom = seeded(77);
  for (const side of [-1, 1]) {
    const stem = [[.094, -.120], [.102, -.180], [.098, -.240], [.076, -.300], [.036, -.340], [.004, -.350]];
    const curve = new THREE.CatmullRomCurve3(stem.map(([px, py]) => new THREE.Vector3(x + side * px, y + py, z + .010)));
    bronze.taper(curve.points.map(p => p.toArray()), () => .009, 24, 6);
    for (let i = 0; i < 15; i++) {
      const p = curve.getPointAt((i + .3) / 15), along = curve.getTangentAt((i + .3) / 15);
      const out = new THREE.Vector3(along.y, -along.x, 0).multiplyScalar(i % 2 ? 1 : -1);
      const length = .044 + .016 * leafRandom(), spread = .013 + .011 * leafRandom();
      const tip = p.clone().addScaledVector(along, length).addScaledVector(out, spread * (.5 + leafRandom()));
      const middle = p.clone().addScaledVector(along, length * .5).addScaledVector(out, spread);
      bronze.taper([[p.x, p.y, p.z + .004], [middle.x, middle.y, z + .026], [tip.x, tip.y, z + .017]],
        t => .0015 + .0105 * Math.sin(Math.PI * (.12 + .82 * t)), 8, 6, .7);
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + .3;
    bronze.taper([[x, y - .352, z + .022], [x + Math.cos(a) * .018, y - .352 + Math.sin(a) * .018, z + .040],
      [x + Math.cos(a) * .034, y - .352 + Math.sin(a) * .030, z + .024]], t => .003 + .010 * Math.sin(Math.PI * (.15 + .7 * t)), 8, 6, .7);
  }
  bronze.add(new THREE.SphereGeometry(.013, 10, 8), x, y - .352, z + .042);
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
    for (const [cx, cy, r, turn] of [[.196, .160, .044, 0], [.268, .092, .036, 1.1], [.232, .042, .020, 2.4]]) {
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
  // Deep shield standing proud of the arch, with a ledge and two blocks beneath.
  glaze.box(0, spring + .250, .690, .270, .430, .180);
  glaze.box(0, spring + .026, .700, .300, .026, .230);
  for (const side of [-1, 1]) {
    glaze.box(side * .062, spring - .004, .706, .056, .034, .130);
  }
  // A thick garland hangs below the ledge from either side.
  const swag = [];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI + i / 16 * Math.PI;
    swag.push([Math.cos(a) * .188, spring + .150 + Math.sin(a) * .200, .735 - .045 * Math.abs(Math.cos(a))]);
  }
  relief.taper(swag, t => .015 + .012 * Math.sin(Math.PI * t), 32, 8);
  for (let i = 1; i < 32; i++) {
    const t = i / 32, a = Math.PI + t * Math.PI, out = (i % 2 ? 1 : -1) * .010;
    relief.leaf(Math.cos(a) * (.188 + out), spring + .150 + Math.sin(a) * (.200 + out),
      .750 - .045 * Math.abs(Math.cos(a)), .034, .019, a + Math.PI / 2 + (i % 2 ? .4 : -.4), .018);
  }
}

// A face of olive tiles round sunk sage panels in ivory mouldings, as in Richard's
// photograph of the pilasters. Panels are [left, right, bottom, top]; the period
// photograph shows the same work lining the recess and below the shop window.
function addTiledFace({ glaze, ivory, sage }, { x, z, width, foot, plinth, top, panels, jointsTo = top }) {
  const back = z - .135, half = width / 2;
  const path = (left, right, bottom, up, Kind) => new Kind([[left, bottom], [right, bottom], [right, up], [left, up]]
    .map(([px, py]) => new THREE.Vector2(px, py)));
  const face = path(-half, half, foot, top, THREE.Shape);
  face.holes = panels.map(p => path(...p, THREE.Path));
  glaze.add(new THREE.ExtrudeGeometry(face, { depth: .025, bevelEnabled: false }), x, 0, z - .025);
  glaze.box(x, (foot + top) / 2, (back + z - .025) / 2, width, top - foot, z - .025 - back);

  for (const [left, right, bottom, up] of panels) {
    const mid = x + (left + right) / 2, middle = (bottom + up) / 2, w = right - left, h = up - bottom, flat = .032;
    sage.box(mid, middle, z - .022, w - 2 * flat, h - 2 * flat, .012);
    for (const side of [-1, 1]) {
      ivory.box(mid + side * (w - flat) / 2, middle, z - .019, flat, h, .016);
      ivory.box(mid, middle + side * (h - flat) / 2, z - .019, w, flat, .016);
    }
    // Bold outer roll, a flat, then a fine inner bead.
    for (const [radius, inset, at] of [[.0100, .0110, z - .010], [.0045, .0280, z - .011]]) {
      for (const side of [-1, 1]) {
        ivory.add(new THREE.CylinderGeometry(radius, radius, h - 2 * inset, 10), mid + side * (w / 2 - inset), middle, at);
        const rail = new THREE.CylinderGeometry(radius, radius, w - 2 * inset, 10);
        rail.rotateZ(Math.PI / 2);
        ivory.add(rail, mid, middle + side * (h / 2 - inset), at);
      }
    }
  }

  // Pale joints between the courses, following the face of each part.
  for (let y = plinth + .235; y < jointsTo - .03; y += .235) {
    let from = -half;
    for (const [left, right] of [...panels.filter(p => y > p[2] - .01 && y < p[3] + .01), [half, half]]) {
      if (left - from > .004) ivory.box(x + (from + left) / 2, y, z, left - from, .0025, .0012);
      from = right;
    }
    for (const [left, right, bottom, up] of panels) {
      if (y > bottom + .04 && y < up - .04) glaze.box(x + (left + right) / 2, y, z - .016, right - left - .064, .0022, .0012);
    }
  }
  ivory.box(x, plinth, z, width, .003, .0012);
}

// Richard notes that the pilasters are virtually flush with the walls on either side.
function addPilaster(finishes, x, { foot, plinth, top, panel, width }) {
  const { glaze } = finishes, back = -.02, front = .115, half = width / 2 - .01, opening = half - .057;
  addTiledFace(finishes, { x, z: front, width: width - .02, foot, plinth: plinth + .047, top,
    panels: [[-opening, opening, ...panel]], jointsTo: panel[1] + .09 });
  glaze.box(x, (foot + plinth) / 2, (back + front + .008) / 2, width, plinth - foot, front + .008 - back);
  // Half-round on the front and both returns.
  const roll = new THREE.CapsuleGeometry(.024, width - .012, 5, 12);
  roll.rotateZ(Math.PI / 2);
  glaze.add(roll, x, plinth + .022, front - .002);
  for (const side of [-1, 1]) {
    const end = new THREE.CylinderGeometry(.024, .024, front - back, 12);
    end.rotateX(Math.PI / 2);
    glaze.add(end, x + side * (width / 2 - .006), plinth + .022, (front + back) / 2);
  }
}

// The recess, from the period photograph: two bays of tiles on each side, the inner
// one divided at the level of the sill, and a row of panels below the shop window.
function addRecess({ glaze, ivory, sage }, { inner, foot, plinth, panel, inset, sill, door, soffit }) {
  const split = -.145, lower = [plinth + .095, sill - .180], upper = [sill - .050, soffit - .15];
  for (const side of [-1, 1]) {
    const lining = { glaze: new Pieces(), ivory: new Pieces(), sage: new Pieces() };
    for (const [from, to, rows] of [[.113, split, [panel]], [split, -inset, [lower, upper]]]) {
      const width = from - to, half = width / 2, margin = rows.length > 1 ? .050 : .045;
      addTiledFace(lining, { x: side * (from + to) / 2, z: 0, width, foot, plinth, top: soffit,
        panels: rows.map(row => [-half + margin, half - margin, ...row]) });
    }
    const turn = new THREE.Matrix4().makeRotationY(-side * Math.PI / 2).setPosition(side * (inner / 2 - .008), 0, 0);
    for (const [name, pieces] of Object.entries({ glaze, ivory, sage })) {
      for (const part of lining[name].parts) pieces.parts.push(part.applyMatrix4(turn));
    }
  }
  const left = -inner / 2, width = door - left, count = 4, end = .080, gap = .056;
  const each = (width - 2 * end - (count - 1) * gap) / count, panels = [];
  for (let i = 0; i < count; i++) {
    const from = -width / 2 + end + i * (each + gap);
    panels.push([from, from + each, ...lower]);
  }
  addTiledFace({ glaze, ivory, sage }, { x: left + width / 2, z: -inset, width, foot, plinth, top: sill - .055, panels });
  // Two pale rolls make the sill.
  for (const [y, z, radius] of [[sill - .050, .008, .014], [sill - .012, .022, .012]]) {
    const roll = new THREE.CylinderGeometry(radius, radius, width, 10);
    roll.rotateZ(Math.PI / 2);
    ivory.add(roll, left + width / 2, y, z - inset);
  }
  glaze.box(left + width / 2, sill - .031, -inset - .02, width, .050, .07);
}

// Origin at the centre of the shop, on the wall face. `width` is measured over the pilasters
// `inset` is how far the windows stand back from the wall and `door` the left of the doorway.
export function createJackmanSurround({ width, pilasterW, foot, plinth, fasciaTop, inset, sill, door, soffit }) {
  const glaze = new Pieces(), relief = new Pieces(), ivory = new Pieces(), sage = new Pieces(), bronze = new Pieces();
  const inner = width - 2 * pilasterW, back = .30;
  const cornice = .180, block = fasciaTop + .330;

  // Dentil course below a stepped cornice, which is shallower than the blocks at its ends.
  const top = new Pieces();
  top.box(0, fasciaTop + .032, (.72 + back) / 2, inner, .064, .72 - back);
  const dentils = Math.round(inner / .068);
  for (let i = 0; i < dentils; i++) {
    top.box((i + .5) / dentils * inner - inner / 2, fasciaTop + .038, .802, .040, .050, .164);
  }
  top.moulding([[back, .064], [.888, .064], [.888, .084], [.902, .094], [.930, .102], [.942, .124],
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

  // The profiles above stand about three times as far from the wall as the front really
  // does, judging by the period photograph.
  const wall = .09, depth = .34;
  for (const pieces of [glaze, relief]) pieces.setBack(back, wall, depth);
  top.setBack(back, wall, .25);
  glaze.parts.push(...top.parts);
  const panel = [plinth + .135, fasciaTop - .75];
  for (const side of [-1, 1]) {
    addPilaster({ glaze, ivory, sage }, side * (width - pilasterW) / 2, { foot, plinth, top: fasciaTop, panel, width: pilasterW });
    // A pale double roll finishes the foot of the fascia.
    const roll = new THREE.CylinderGeometry(.013, .013, inner, 10);
    roll.rotateZ(Math.PI / 2);
    ivory.add(roll, 0, soffit + .012 + side * .014, .130 + side * .004);
  }
  addRecess({ glaze, ivory, sage }, { inner, foot, plinth: plinth + .024, panel, inset, sill, door, soffit: soffit - .02 });
  // The shield stands .16 from the wall face; the head hangs forward from it.
  const poll = fasciaTop + cornice + .525;
  addBullsHead(bronze, 0, poll, .328);
  addShieldFoliage(bronze, 0, poll, .253);

  const glazed = new THREE.MeshStandardMaterial({
    name: 'Bottle-green glazed ware', roughness: .27, metalness: 0,
    map: glazeTexture('#373e19', ['#191e0c', '#555e27', '#242c15', '#626229'], ['#6f7140', '#0f120a'], 26)
  });
  // The glaze runs thin over the carving, which shows olive and buff.
  const carved = new THREE.MeshStandardMaterial({
    name: 'Olive glazed relief', roughness: .34, metalness: 0,
    map: glazeTexture('#777049', ['#474b2a', '#958a5c', '#5b5c34', '#a89c6e'], ['#30361f', '#b5aa7e'], 8)
  });
  // Darker and glossier on the head, so that it catches the sky as in the photograph.
  const headGlaze = new THREE.MeshStandardMaterial({
    name: 'Bronze-olive glazed head', roughness: .20, metalness: 0,
    map: glazeTexture('#6b6634', ['#535026', '#7c7741', '#5d5b2b', '#74703c'], [], 0)
  });
  const surround = new THREE.Group();
  surround.name = 'Jackman glazed surround';
  const cream = new THREE.MeshStandardMaterial({
    name: 'Ivory glazed moulding', roughness: .26, map: glazeTexture('#d2caa4', ['#bdb58c', '#dfd8b8', '#c4be98'], ['#8d8763'], 6)
  });
  const pale = new THREE.MeshStandardMaterial({
    name: 'Sage glazed panel', roughness: .22, map: glazeTexture('#9ba384', ['#8f9776', '#a8af93', '#a0a383'], ['#878f72'], 5)
  });
  surround.add(glaze.mesh(glazed, .8), relief.mesh(carved, .4), ivory.mesh(cream, .4), sage.mesh(pale, .5), bronze.mesh(headGlaze, .4));
  return surround;
}
