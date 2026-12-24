import * as THREE from 'three';
import { addBlossShopfront } from './blossShopfront.js';
import {
  createBrickBox, createQuadGableRoof, createChimneyStack, createWindow, createDoor,
  createDownpipe, addIronGutter, setShadow
} from './archHelpers.js';

// George Lacey's north wall. Keep the original brick face as the solid
// backing of the blind windows, with the outer skin at the mapped boundary.
function addLaceyBlindWindows(root, body, {w, h, d}, mats) {
  const inset = .11;
  const {position, normal} = body.geometry.attributes;
  for (let i=0; i<position.count; i++) {
    if (normal.getX(i) < -.99) position.setX(i, -w/2+inset);
  }
  const infill = body.material[1].clone();
  infill.color.multiplyScalar(.70);
  body.material[1] = infill;

  const end = new THREE.Group();
  end.name = 'Lacey — blind windows facing the passage';
  end.position.x = -w/2;
  end.rotation.y = -Math.PI/2;
  root.add(end);
  const face = new THREE.Shape();
  face.moveTo(-d/2,0);
  face.lineTo(d/2,0);
  face.lineTo(d/2,h);
  face.lineTo(-d/2,h);
  face.closePath();

  const half = .58, rise = .135, sill = 3.02, spring = 4.48;
  const radius = (half*half+rise*rise)/(2*rise);
  const angle = Math.asin(half/radius);
  const cy = spring+rise-radius;
  const ring = mats.sets.brickArchRing;
  const headers = mats.makeScaledBrick(ring,1,1).clone();
  headers.color.multiplyScalar(.78);
  for (const [i,x] of [d/2-.96, d/2-2.85, d/2-4.74].entries()) {
    const opening = new THREE.Path();
    opening.moveTo(x-half,sill);
    opening.lineTo(x+half,sill);
    opening.lineTo(x+half,spring);
    if (i === 2) {
      opening.lineTo(x-half,spring);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.38,.105,.14),mats.stone);
      lintel.position.set(x,spring+.0525,-.04);
      end.add(lintel);
    } else {
      const start = Math.PI/2-angle;
      opening.absarc(x,cy,radius,start,start+2*angle,false);
      // Turn a single course of headers around the shallow segmental head.
      const band = new THREE.RingGeometry(radius,radius+.12,24,1,start,2*angle);
      const uv = band.attributes.uv;
      for (let j=0;j<uv.count;j++) {
        uv.setXY(j,(i+Math.floor(j/25))/ring.columns,16*(j%25)/24/ring.courses);
      }
      const arch = new THREE.Mesh(band,headers);
      arch.position.set(x,cy,.004);
      end.add(arch);
    }
    opening.closePath();
    face.holes.push(opening);
  }
  const wall = new THREE.ExtrudeGeometry(face,{depth:inset,bevelEnabled:false});
  const {position:p,normal:n,uv} = wall.attributes;
  for (let i=0;i<p.count;i++) {
    // Wrap the courses into the jambs and across the soffits.
    uv.setXY(i,.5+(p.getX(i)+n.getX(i)*p.getZ(i))/d,
      (p.getY(i)+n.getY(i)*p.getZ(i))/h);
  }
  const skin = new THREE.Mesh(wall,body.material[0]);
  skin.position.z = -inset;
  end.add(skin);
}

// Duke Street houses seen in the Frith view looking south from about z = -82.
// The photograph is of the motor age. Dimensions are scaled from it and the
// footprints come from the 1897 sheet. Work rightwards from the left end of
// each front, with the wall face at z = 0.
export function buildDukeStreetHouse(site, mats) {
  const { w, d, h, brickType = 'brickRed' } = site;
  const root = new THREE.Group(), front = new THREE.Group();
  root.name = `Duke Street — ${site.front}`;
  front.position.set(-w/2, 0, d/2);
  root.add(front);
  const place = (obj, x, y, z = .02, turn = 0) => {
    obj.position.set(x, y, z);
    obj.rotation.y = turn;
    front.add(obj);
    return obj;
  };
  const box = (mat, x, y, z, bw, bh, bd) => place(new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat), x, y, z);
  const sash = (x, y, ww, wh, lift = 0) => place(createWindow({ w: ww, h: wh, lift, mats }), x, y);
  const casement = (x, y, ww, wh) => place(createWindow({ w: ww, h: wh, style: 'casement', lights: 2, mats, hasArchLintel: false }), x, y);
  // Raised onto its threshold stone once the house is seated on the street
  const door = (x, dw = .85, dh = 2.0, doorMat = mats.woodGreen) =>
    place(createDoor({ w: dw, h: dh, mats, doorMat, hasStep: false }), x, 0);
  const stack = (x, base, top, sw, sd, pots) =>
    place(createChimneyStack({ w: sw, d: sd, h: top - base, pots, mats }), x, base, -d/2);
  const pipe = x => place(createDownpipe(h - .1, mats, .17), x, 0, .08);

  function shell({ finish = brickType, roofSet = 'clayTile', pitchH = 2.3, eave = .2 } = {}) {
    const body = createBrickBox(w, h, d, mats, finish);
    body.position.y = h/2;
    body.userData.isSquareCollider = true;
    root.add(body);
    root.add(createQuadGableRoof({
      pA0: [-w/2, -d/2], pA1: [-w/2, d/2], pB0: [w/2, -d/2], pB1: [w/2, d/2],
      yBase: h, pitchH, overhangEave: eave, overhangGable: .04, roofSet,
      gableBrickType: finish, gableRepeat: 1, gutterEdge: 1, mats
    }));
    return body;
  }
  // Finish the street wall only. The gables and back stay in brick.
  const coat = (material, a = 0, b = w) => {
    const skin = box(material, (a + b)/2, h/2, .015, b - a, h, .03);
    skin.userData.isWindowWall = true;
  };
  const smoothRender = colour => {
    const finish = new THREE.MeshStandardMaterial({ color: colour, roughness: .92 });
    finish.defines.SITE_LIMEWASH = 1;
    return finish;
  };
  // White-painted brick, with the courses still showing through
  const paintedBrick = () => {
    const finish = mats.makeScaledBrick(mats.sets.brickSilverGrey, w/2.2, h/1.9).clone();
    finish.userData.finish = 'brickLimewash';
    finish.color.set('#f7f6f1');
    return finish;
  };

  const build = {
    // Long low brick range under a slate roof, with two massive stacks: two pairs of cottages.
    range() {
      shell({ roofSet: 'slateTile', pitchH: 1.95 });
      const mid = w*.485, right = w;
      // Pipes at the middle and north end, as in the Frith and c.1910 views.
      // Openings measured from the middle stack leftwards, then from the right-hand end.
      for (const x of [.55, 2.15, 3.85]) sash(mid - x, 3.32, .7, 1.05, x === 2.15 ? .14 : 0);
      for (const x of [.95, 2.0, 3.05, 4.1]) sash(right - x, 3.32, .7, 1.05, x === 3.05 ? .16 : 0);
      for (const x of [.55, 2.25, 3.9]) sash(mid - x, 1.42, .62, 1.3);
      for (const x of [1.4, 3.1]) door(mid - x, .72, 1.92, mats.woodDark);
      for (const x of [.7, 2.4, 4.1]) sash(right - x, 1.42, .62, 1.3);
      for (const x of [1.55, 3.25]) door(right - x, .72, 1.92);
      stack(mid, 5.4, 7.0, .95, 1.7, 3);
      stack(right - .75, 5.4, 7.15, 1.0, 1.7, 4);
      pipe(mid);
      pipe(right - .08);
    },
    // Narrow brick house with a canopied door.
    narrow() {
      shell({ pitchH: 2.0 });
      for (const x of [.6, w/2, w - .6]) sash(x, 3.45, .62, 1.2);
      sash(.62, 1.42, .72, 1.3);
      pipe(w - .08);
      door(w - .9, .85, 2.0, mats.woodDark);
      box(mats.woodDark, w - .9, 2.62, .3, 1.3, .07, .62);
      for (const side of [-1, 1]) {
        const bracket = box(mats.woodDark, w - .9 + side*.52, 2.42, .2, .06, .06, .46);
        bracket.rotation.x = -Math.PI/4;
      }
    },
    // Rendered house with deep bracketed eaves and three narrow upper lights,
    // over the timber shop window at its right-hand end.
    rendered() {
      shell({ pitchH: 2.1, eave: .5 });
      coat(smoothRender('#d3cbb8'));
      for (const x of [w*.2, w*.5, w*.8]) {
        place(createWindow({ w: .52, h: 1.3, mats, frameMat: mats.woodDark, hasArchLintel: false }), x, 3.95, .04);
      }
      for (let x = .15; x < w; x += .42) box(mats.woodDark, x, h - .1, .2, .07, .1, .4);
      sash(.75, 1.45, .85, 1.35).position.z = .04;
      door(w*.42, .85, 2.05, mats.woodDark);
      // Shop window: brick base, glazed on three sides, with a fascia above.
      const bw = 1.75, bd = .95, x = w - bw/2 - .05, sill = .72, head = 2.42;
      const base = place(createBrickBox(bw, sill, bd, mats, 'brickBrewery'), x, sill/2, bd/2);
      base.userData.isSquareCollider = true;
      const joinery = mats.whitePaint;
      box(mats.windowInteriorBacking, x, (sill + head)/2, bd/2, bw - .3, head - sill, bd - .3);
      const pane = (ww, px, pz, turn) => {
        const g = new THREE.Group(), glassH = head - sill;
        const bar = (bx, by, barW, barH) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(barW, barH, .05), joinery);
          m.position.set(bx, by, 0);
          g.add(m);
        };
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, glassH), mats.windowGlassPlain);
        glass.position.z = -.02;
        g.add(glass);
        for (const s of [-1, 1]) {
          bar(s*(ww/2 - .04), 0, .08, glassH);
          bar(0, s*(glassH/2 - .04), ww, .08);
        }
        for (const t of [-1/6, 1/6]) bar(t*ww, 0, .035, glassH);
        for (const y of [.52, -.36]) bar(0, y, ww, .03);
        return place(g, px, (sill + head)/2, pz, turn);
      };
      pane(bw, x, bd, 0);
      pane(bd, x + bw/2, bd/2, Math.PI/2);
      pane(bd, x - bw/2, bd/2, -Math.PI/2);
      box(mats.woodDark, x, (sill + head)/2 + .16, bd/2, bw + .11, .07, bd + .11);
      box(mats.woodDark, x, sill + .02, bd/2, bw + .12, .06, bd + .12);
      box(mats.woodDark, x, head + .11, bd/2, bw + .12, .24, bd + .12);
      box(mats.ironDark, x, head + .245, bd/2, bw + .22, .04, bd + .2);
    },
    // Brick shop: slate-covered hood on a curved iron bracket, casements above.
    shop() {
      shell({ pitchH: 2.4 });
      for (const t of [.12, .34, .60, .85]) casement(w*t, 3.92, 1.0, 1.2);
      door(.72, .9, 2.05, mats.woodDark);
      const hood = box(mats.slateRoof, .95, 2.80, .4, 1.75, .06, .92);
      hood.rotation.x = .3;
      box(mats.woodDark, .95, 2.70, .72, 1.75, .08, .06);
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(1.75, 1.98, .02), new THREE.Vector3(1.75, 2.48, .1), new THREE.Vector3(1.75, 2.68, .72));
      place(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, .018, 6), mats.ironDark), 0, 0, 0);
      for (const t of [.34, .60]) {
        casement(w*t, 1.45, .95, 1.4);
        // Segmental brick head above each ground-floor light
        const arch = new THREE.Mesh(new THREE.TorusGeometry(.72, .075, 6, 14, 1.5), mats.brickChimney);
        arch.rotation.z = Math.PI/2 - .75;
        arch.scale.z = .4;
        place(arch, w*t, 1.62, .0);
      }
      door(w*.8, .88, 2.05);
      casement(w*.92, 1.45, .8, 1.3);
      stack(w*.42, h + 1.6, h + 3.35, .7, .7, 1);
      stack(w*.86, h + 1.6, h + 3.5, 1.0, .9, 2);
      pipe(.06);
    },
    bloss() {
      shell({ pitchH: 2.5 });
      for (const x of [.135, .46, .795]) {
        place(createWindow({ w: 1.06, h: 1.43, mats, hasArchLintel: false,
          lift: x === .795 ? .12 : 0 }), w*x, 4.39);
      }
      pipe(w*.565);
      stack(w*.75, h+1.7, h+3.35, .95, .8, 2);
      addBlossShopfront(front, site, mats);
    },
    // White-fronted pair at the passage, its north gable left in brick, with a small shop.
    whitePair() {
      const body = shell({ pitchH: 2.7 });
      addLaceyBlindWindows(root, body, site, mats);
      coat(paintedBrick());
      const pair = w*.68; // the two cottages; the shop takes the rest
      for (const [x, ww] of [[1.05, .8], [2.55, .62], [pair - .85, .8]]) sash(x, 3.78, ww, 1.25).position.z = .04;
      for (const x of [.6, pair/2 + .55]) {
        door(x, .8, 1.98, mats.woodDark);
        sash(x + 1.25, 1.45, .8, 1.4).position.z = .04;
      }
      sash((pair + w)/2, 3.78, .95, 1.25).position.z = .04;
      door(pair + .55, .8, 2.0, mats.woodDark);
      place(createWindow({ w: 1.15, h: 1.5, lights: 2, mats }), w - .75, 1.5, .04);
      const awning = box(mats.awningStripe, (pair + w)/2, 2.5, .68, w - pair - .1, .07, 1.4);
      awning.rotation.x = .42;
      pipe(w - .1); // at the south end in the Frith view
      stack(pair, h + 1.9, h + 3.5, .95, .8, 2);
    }
  };
  build[site.front]();
  setShadow(root, true, true);
  return root;
}
