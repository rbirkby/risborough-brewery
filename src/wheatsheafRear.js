import * as THREE from 'three';
import {
  createPolygonPrism, createRoofSlabMesh, createChimneyStack, createWindow,
  createDownpipe, addIronGutter, setShadow
} from './archHelpers.js';

// The buildings behind the Wheatsheaf on Duke Street, after Richard's modern photograph
// looking south from the yard entrance. Heights and openings were measured by solving the
// camera against the OSM footprints. The backs, out of sight in it, are assumed.
//
// Everything is set out from the left end of the street wall: x runs north along it,
// y up from the threshold and z out into the street, so the interior has negative z.

const COURSE = 1.9 / 26;
const FOOT = -.35; // the paint runs down past the sloping pavement

function kit(site, mats) {
  const root = new THREE.Group(), front = new THREE.Group();
  root.name = `Duke Street — ${site.front}`;
  front.position.set(-site.w / 2, 0, site.d / 2);
  root.add(front);
  const place = (obj, x, y, z = 0, turn = 0) => {
    obj.position.set(x, y, z);
    obj.rotation.y = turn;
    front.add(obj);
    return obj;
  };
  const box = (mat, x, y, z, w, h, d) => place(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z);
  const brick = set => mats.makeScaledBrick(mats.sets[set], 1, 1);
  // White-painted brick, with the courses still showing through
  const paint = brick('brickSilverGrey').clone();
  paint.userData.finish = 'brickLimewash';
  paint.color.set('#fbfaf6');

  // Flat wall drawn in metres, with the bricks to scale. It faces the street unless
  // turned: a quarter turn faces north, where the first coordinate is the depth.
  const wall = (points, mat, x = 0, z = 0, turn = 0) => {
    const geo = new THREE.ShapeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(...p))));
    metricUV(geo);
    const mesh = place(new THREE.Mesh(geo, mat), x, 0, z, turn);
    mesh.userData.isWindowWall = true;
    return mesh;
  };
  const facingNorth = (points, mat, x, proud = 0) => wall(points, mat, x + proud, 0, Math.PI / 2);

  const tiles = colour => {
    const mat = mats.makeTiledMat(mats.sets.plainTile, 1, 1, .92, .03).clone();
    mat.color.set(colour);
    return mat;
  };
  const ridgeTiles = mats.terracotta.clone();
  ridgeTiles.color.set('#7d6153');
  // Tiles over a cross-section given as [depth, height] from one eave to the other. The left
  // end may be skewed to meet a wall; the courses count upwards from each eave.
  const roof = (section, ridgeAt, left, right, mat) => {
    for (const [slope, back] of [[section.slice(0, ridgeAt + 1), false], [section.slice(ridgeAt).reverse(), true]]) {
      const position = [], uv = [], index = [];
      let run = 0;
      slope.forEach(([d, y], i) => {
        if (i) run += Math.hypot(d - slope[i - 1][0], y - slope[i - 1][1]);
        for (const x of [left(d), right]) {
          position.push(x, y, -d);
          uv.push((back ? -x : x) / 2.2, run / 2);
        }
        if (i) {
          const k = 2 * i;
          index.push(...(back ? [k - 2, k + 1, k - 1, k - 2, k, k + 1] : [k - 2, k - 1, k + 1, k - 2, k + 1, k]));
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(index);
      geo.computeVertexNormals();
      const top = place(new THREE.Mesh(geo, mat), 0, 0);
      // The boards beneath, seen at the eaves and verge
      const under = geo.clone();
      under.setIndex(index.toReversed());
      under.computeVertexNormals();
      place(new THREE.Mesh(under, mats.woodDark), 0, -.035);
      top.name = 'Tiled roof';
      // Close the edge along the right-hand verge and the eave
      const [ed, ey] = slope[0];
      box(mats.woodDark, (left(ed) + right) / 2, ey - .018, -ed, right - left(ed), .034, .02);
      for (let i = 1; i < slope.length; i++) {
        const [d0, y0] = slope[i - 1], [d1, y1] = slope[i];
        const edge = box(mats.woodDark, right - .01, (y0 + y1) / 2 - .02, -(d0 + d1) / 2,
          .02, .036, Math.hypot(d1 - d0, y1 - y0));
        edge.rotation.x = Math.atan2(y1 - y0, d1 - d0);
      }
    }
    const [d, y] = section[ridgeAt], x0 = left(d);
    const ridge = place(new THREE.Mesh(new THREE.CylinderGeometry(.095, .095, right - x0, 10), ridgeTiles),
      (x0 + right) / 2, y, -d);
    ridge.rotation.z = Math.PI / 2;
  };
  // A stout inner wall for walking into and for casting shadows, just behind the visible faces
  const core = (points, height, set) => {
    const body = createPolygonPrism(points.map(([x, d]) => [x, -d]), height, mats, set, 0);
    body.traverse(obj => { if (obj.isMesh) obj.userData.isSquareCollider = true; });
    front.add(body);
  };
  const sillMat = mats.stone.clone();
  sillMat.color.set('#5d574f');
  const window = (x, y, z, options) => place(createWindow({ mats, hasArchLintel: false, sillMat, ...options }), x, y, z);
  // Glazing bars for a window of the given size, in panes across and up
  const bars = (w, h, across, up, thick = .026) => [
    ...Array.from({ length: across - 1 }, (_, i) => [w * ((i + 1) / across - .5), 0, thick, h - .1]),
    ...Array.from({ length: up - 1 }, (_, i) => [0, h * ((i + 1) / up - .5), w - .1, thick])
  ];
  return { root, front, place, box, brick, paint, wall, facingNorth, tiles, roof, core, window, bars };
}

function metricUV(geo) {
  const { position, uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 2.2, position.getY(i) / 1.9);
}

// Height of a cross-section at some depth
function heightAt(section, depth) {
  const i = Math.min(section.length - 1, Math.max(1, section.findIndex(([d]) => d >= depth)));
  const [[d0, y0], [d1, y1]] = [section[i - 1], section[i]];
  return y0 + (y1 - y0) * (depth - d0) / (d1 - d0);
}

// Nearest the hotel, a steep narrow range with a dormer. Beyond its brick gable the
// house wall stands back above a tiled lean-to and a flat-topped shop bay.
export function buildWheatsheafRange(site, mats) {
  const { w } = site;
  const k = kit(site, mats);
  const { box, wall, facingNorth, paint, place } = k;
  const back = 6.24, link = 2.2, lean = 4.5, setBack = .8;
  const linkEave = 4.97, houseEave = 4.87, leanEave = 3.92, bayTop = 3.3;
  // The hotel's rear wall runs back at an angle from the street
  const hotel = d => -.503 * Math.max(0, d) - .04;

  const linkSection = [[-.16, 4.80], [3.3, 8.6], [back + .16, 5.17]];
  const houseSection = [[setBack - .14, 4.72], [3.9, 8.2], [back + .16, 5.53]];
  k.roof(linkSection, 1, hotel, link + .05, k.tiles('#b4b8a4'));
  k.roof(houseSection, 1, () => link, w + .05, k.tiles('#c4c6b2'));

  k.core([[hotel(back), back - .05], [w - .03, back - .05], [w - .03, setBack + .05], [lean - .05, setBack + .05],
    [lean - .05, .05], [.02, .05]], leanEave - .1, 'brickBrewery');
  k.core([[lean - .1, setBack + .1], [w - .03, setBack + .1], [w - .03, .05], [lean - .1, .05]], bayTop - .06, 'brickBrewery');

  // Street front
  wall([[0, FOOT], [link, FOOT], [link, linkEave], [0, linkEave]], paint);
  wall([[link, FOOT], [lean, FOOT], [lean, leanEave], [link, leanEave]], paint);
  wall([[lean, FOOT], [w, FOOT], [w, bayTop], [lean, bayTop]], paint);
  wall([[link, bayTop - .1], [w, bayTop - .1], [w, houseEave], [link, houseEave]], paint, 0, -setBack);
  facingNorth([[0, bayTop - .1], [setBack, bayTop - .1], [setBack, 4.78], [0, leanEave]], paint, lean);

  // Gables. The brickwork of the first shows in a strip above the lower roof.
  const under = (section, a, b, base) => {
    const inner = section.filter(([d]) => d > a && d < b);
    return [[a, base], [b, base], [b, heightAt(section, b) - .04],
      ...inner.reverse().map(([d, y]) => [d, y - .04]), [a, heightAt(section, a) - .04]];
  };
  facingNorth(under(linkSection, 0, back, leanEave - .1), k.brick('brickBrewery'), link);
  facingNorth([[0, leanEave - .1], [.95, leanEave - .1], [.95, 5.2], [.2, 5.12], [0, linkEave - .02]], paint, link, .006);
  facingNorth(under(houseSection, setBack, back, 0), paint, w);
  // Rear wall
  wall([[-w, 0], [-hotel(back), 0], [-hotel(back), 5.3], [-link, 5.3], [-link, 5.64], [-w, 5.64]],
    k.brick('brickBrewery'), 0, -back, Math.PI);

  // Lean-to roof, with a dark board along its verge
  const vec = (x, y, d) => new THREE.Vector3(x, y, -d);
  const leanTiles = k.tiles('#b2ba98');
  k.front.add(createRoofSlabMesh(vec(link + .02, leanEave - .1, -.14), vec(lean + .06, leanEave - .1, -.14),
    vec(lean + .06, 4.78, setBack), vec(link + .02, 4.78, setBack), .012, leanTiles));
  const slope = Math.atan2(4.78 - leanEave + .1, setBack + .14);
  const verge = box(mats.woodDark, lean + .045, (4.78 + leanEave - .1) / 2 - .075, -(setBack - .14) / 2,
    .035, .15, Math.hypot(4.78 - leanEave + .1, setBack + .14));
  verge.rotation.x = slope;
  box(mats.woodDark, (link + lean) / 2 + .04, leanEave - .13, .125, lean - link + .04, .07, .03);

  // Moulded cornice and lead flat over the bay
  const x0 = lean - .22, x1 = w;
  for (const [y, h, out] of [[3.24, .09, .19], [3.165, .06, .13], [3.10, .07, .07]]) {
    box(paint, (x0 + x1) / 2, y, (out - .1) / 2, x1 - x0, h, out + .1);
  }
  box(mats.stone, (x0 + x1) / 2, 3.30, .06, x1 - x0, .035, .30);
  box(mats.stone, (lean + x1) / 2, 3.295, -setBack / 2, x1 - lean, .03, setBack);
  for (const [y, h, out] of [[4.74, .08, .12], [4.67, .06, .07]]) box(paint, link / 2, y, out / 2, link, h, out);

  // Dormer
  {
    const x = 1.16, half = .46, d = .1, eave = 6.02, apex = 6.66;
    const onRoof = y => (y - heightAt(linkSection, 0)) / ((8.6 - 4.8) / 3.46);
    const sill = heightAt(linkSection, d) - .05;
    wall([[x - half, sill], [x + half, sill], [x + half, eave], [x, apex - .03], [x - half, eave]], paint, 0, -d);
    for (const side of [-1, 1]) {
      const cheek = side > 0
        ? [[d, sill], [onRoof(eave) + .05, eave], [d, eave]]
        : [[-d, sill], [-d, eave], [-onRoof(eave) - .05, eave]];
      wall(cheek, paint, x + side * half, 0, side * Math.PI / 2);
      const low = .07 * (apex - eave) / half;
      const eaveX = x + side * (half + .07);
      const a = vec(eaveX, eave - low, d - .09), b = vec(eaveX, eave - low, onRoof(eave - low) + .05);
      const c = vec(x, apex, onRoof(apex) + .08), e = vec(x, apex, d - .09);
      k.front.add(side > 0 ? createRoofSlabMesh(a, b, c, e, .012, leanTiles) : createRoofSlabMesh(b, a, e, c, .012, leanTiles));
    }
    k.window(x, 5.6, -d + .02, { w: .66, h: .74, bars: k.bars(.66, .74, 2, 2), hasSill: false });
    box(mats.whitePaint, x, 5.19, -d + .04, .84, .05, .1);
  }

  // Openings
  k.window(1.02, 2.22, .02, { w: .82, h: 1.92 });
  k.window(3.36, 1.98, .02, { w: .84, h: 1.36 });
  k.window(6.98, 2.03, .02, { w: 1.44, h: 1.34, lights: 3, bars: k.bars(1.44, 1.34, 6, 3) });
  box(paint, 6.98, 2.78, .012, 1.62, .05, .05);
  k.window(6.92, 4.28, -setBack + .02, { w: .74, h: .92, bars: k.bars(.74, .92, 2, 3) });
  // Louvred shutter, folded back against the wall
  {
    const timber = new THREE.MeshStandardMaterial({ color: '#a58b68', roughness: .9 });
    const x = 6.24, y = 4.28, sw = .5, sh = .96, z = -setBack + .035;
    for (const side of [-1, 1]) {
      box(timber, x + side * (sw / 2 - .03), y, z, .06, sh, .035);
      box(timber, x, y + side * (sh / 2 - .035), z, sw, .07, .035);
    }
    box(timber, x, y, z - .01, sw - .1, sh - .1, .008);
    for (let i = 0; i < 15; i++) {
      box(timber, x, y - sh / 2 + .1 + i * (sh - .2) / 14, z + .002, sw - .11, .045, .008).rotation.x = -.6;
    }
  }

  // Two stacks where the roofs meet
  place(createChimneyStack({ w: .5, d: .5, h: 1.9, pots: 0, mats }), 2.9, 7.95, -3.9);
  place(createChimneyStack({ w: .92, d: .66, h: 1.95, pots: 1, mats }), 3.95, 7.95, -3.9);

  addIronGutter(k.front, mats, [.02, 4.78, .23], [link + .05, 4.78, .23]);
  addIronGutter(k.front, mats, [link + .1, 4.70, -setBack + .21], [w, 4.70, -setBack + .21]);
  place(createDownpipe(4.76, mats, .15), link + .06, 0, .08);
  setShadow(k.root, true, true);
  return k.root;
}

// The low barn beside the yard entrance: painted brick below a deep tiled roof, and a
// north gable of brick and flint, painted only as high as the eaves.
export function buildFlintBarn(site, mats) {
  const { w, d } = site;
  const k = kit(site, mats);
  const { box, wall, facingNorth, paint, place } = k;
  const eave = 3.31, middle = d / 2, ridge = 7.25;
  // The rafters sag a little and the lowest courses kick out
  const half = [[-.2, 3.17], [.28, 3.60], [.9, 4.36], [1.9, 5.64], [middle, ridge]];
  const section = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [d - x, y])];
  k.roof(section, half.length - 1, () => .01, w + .06, k.tiles('#dcd6cc'));

  // The corner by the road is rounded for passing carts, then corbelled out to a square
  const r = .42, roundTop = 2.55, painted = 3.36, paintedTo = 5.1;
  k.core([[.02, d - .04], [w - .04, d - .04], [w - .04, r + .04], [w - r * .55, r * .55],
    [w - r - .04, .04], [.02, .04]], eave - .05, 'brickRed');
  wall([[0, FOOT], [w - r, FOOT], [w - r, eave], [0, eave]], paint);
  const corner = (radius, y, h) => {
    const plan = new THREE.Shape();
    // Drawn with the depth upwards, which the turn below lays back from the street
    plan.moveTo(-r, 0).lineTo(-radius, 0);
    if (radius > .01) plan.absarc(-radius, radius, radius, -Math.PI / 2, 0, false);
    plan.lineTo(0, r).lineTo(-r, r).closePath();
    const geo = new THREE.ExtrudeGeometry(plan, { depth: h, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2);
    // Count the courses up from the threshold, as on the walls either side
    const { position, normal, uv } = geo.attributes;
    for (let i = 0; i < uv.count; i++) {
      const px = position.getX(i), pz = position.getZ(i);
      const along = Math.abs(normal.getY(i)) > .5 ? px : w + px - pz;
      uv.setXY(i, along / 2.2, (position.getY(i) + y) / 1.9);
    }
    place(new THREE.Mesh(geo, paint), w, y);
  };
  corner(r, FOOT, roundTop - FOOT);
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    corner(r * (1 - (i + 1) / steps), roundTop + i * COURSE, i === steps - 1 ? eave - roundTop - i * COURSE : COURSE);
  }

  // Gable: red brick, with a patch of browner brick between two bands of flint
  const outline = section.slice(1, -1).map(([x, y]) => [x, y - .05]);
  facingNorth([[paintedTo, FOOT], [d, FOOT], [d, eave], ...outline.toReversed(), [.05, painted], [paintedTo, painted]],
    k.brick('brickRed'), w);
  facingNorth([[r, FOOT], [paintedTo, FOOT], [paintedTo, painted], [.05, painted], [0, eave], [r, eave]], paint, w);
  facingNorth([[2.3, painted], [4.5, painted], [4.25, 4.6], [3.62, 5.5], [3.1, 6.3], [2.75, 5.75], [2.3, 5.14]],
    k.brick('brickBrewery'), w, .004);
  // Edges of the flintwork as [height, near side, far side], toothed into the brick courses
  const bands = [
    [[painted, .89, 2.39], [4.28, 1.22, 2.38], [5.12, 1.97, 2.42], [6.02, 2.52, 2.90], [6.78, 2.92, 3.08]],
    [[painted, 4.43, 5.80], [4.64, 4.20, 5.02], [5.52, 3.62, 4.13], [6.08, 3.30, 3.73], [6.62, 3.12, 3.34]],
    [[2.05, 5.30, 5.72], [painted, 5.16, 5.85]]
  ];
  let seed = 1897;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const band of bands) {
    const low = Math.round(band[0][0] / COURSE), high = Math.round(band.at(-1)[0] / COURSE);
    const position = [], normal = [], uv = [], index = [];
    for (let row = low; row < high; row++) {
      const y = (row + .5) * COURSE;
      const i = Math.max(1, band.findIndex(([h]) => h >= y));
      const [a, b] = [band[i - 1], band[i]], t = (y - a[0]) / (b[0] - a[0]);
      const tooth = (row >> 1) % 2 ? .055 : -.055;
      const span = (b[2] - a[2]) * t + a[2] - ((b[1] - a[1]) * t + a[1]);
      const reach = Math.min(1, span / .5);
      const l = a[1] + (b[1] - a[1]) * t + (tooth + (random() - .5) * .06) * reach;
      const m = a[2] + (b[2] - a[2]) * t + (tooth + (random() - .5) * .06) * reach;
      const n = position.length / 3;
      for (const [x, yy] of [[l, row], [m, row], [m, row + 1], [l, row + 1]]) {
        position.push(x, yy * COURSE, 0);
        normal.push(0, 0, 1);
        uv.push(x / 1.1, yy * COURSE / 1.1);
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    place(new THREE.Mesh(geo, mats.flintwork), w + .009, 0, 0, Math.PI / 2);
  }
  // The footings follow the rounded corner
  k.root.userData.footprint = [[0, d], [w, d], [w, r], [w - r * .3, r * .3], [w - r, 0], [0, 0]]
    .map(([x, depth]) => [x - w / 2, d / 2 - depth]);
  // Rear wall
  wall([[-w, 0], [0, 0], [0, eave], [-w, eave]], k.brick('brickRed'), 0, -d, Math.PI);

  k.window(1.0, 2.14, .02, { w: .62, h: 1.44 });
  addIronGutter(k.front, mats, [.03, 3.15, .27], [w + .06, 3.15, .27]);
  place(createDownpipe(3.13, mats, .19), .12, 0, .08);
  setShadow(k.root, true, true);
  return k.root;
}
