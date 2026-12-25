import * as THREE from 'three';
import {
  createBrickBox, createWindow, createDoor, createStoneStep, createGableRoof, createQuadGableRoof,
  createPolygonPrism, createChimneyStack, openBrickFlue, createDownpipe, addIronGutter,
  attachWindowRecess, setShadow, markDetailNoShadow
} from './archHelpers.js';
import { FLEMISH_BOND } from './textures.js';
import { NEWS_BILLS, newsBillMaterial } from './newspaperBoards.js';

// Horace Ridley's pharmacy and its neighbours on the south side of Market Square,
// from a photograph of about 1900 taken square-on across the road. Positions are scaled
// from it: about 105 pixels a metre along the front, taking Ridley's eaves as 5.45 m.
// Colours are guesses, since the photograph is black and white.
const EAVES = 5.45;
const CREAM = '#ece5d2', SHOP_BLACK = '#1d2220';

function painter(parent, z0) {
  const place = (obj, x, y, z) => {
    obj.position.set(x, y, z0 + z);
    parent.add(obj);
    return obj;
  };
  const box = (mat, x, y, z, w, h, d) => place(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z);
  const panel = (mat, x, y, z, w, h) => place(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), x, y, z);
  return { place, box, panel };
}

function shopMaterials(mats) {
  const paint = (color, roughness = .72) => new THREE.MeshStandardMaterial({ color, roughness });
  const glass = mats.windowGlassPlain.clone();
  glass.map = null;
  glass.opacity = .19;
  glass.roughness = .12;
  glass.metalness = .34;
  glass.color.set('#aec4c4');
  glass.emissiveIntensity = .02;
  glass.side = THREE.DoubleSide;
  return {
    glass,
    ...displayMaterials(),
    dark: paint('#252c29',.44),
    trim: paint('#3d453c',.39),
    brass: mats.bronzeBell,
    cork: paint('#a1784c'),
    recess: paint('#121211', .95),
    white: paint('#efece3', .68),
    cream: paint(CREAM, .8),
    stone: paint('#8d8777', .94),
    step: paint('#cfc9b9', .9),
    paper: paint('#eee5cd', .95),
    tins: ['#a8893f', '#7d3a30', '#46606a', '#d8cba6'].map(c => paint(c, .6)),
    bottles: ['#24584f', '#74401a', '#c9cfc4', '#2b4672'].map(c => paint(c, .18))
  };
}

function canvasMaterial(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: .7 });
}

// Each word is stretched to its painted width: [text, left, right, cap height, font],
// all but the font as fractions of the board.
function signBoard(width, height, words, { bg = SHOP_BLACK, ink = CREAM } = {}) {
  const across = Math.min(2048, Math.round(width * 480));
  return canvasMaterial(across, Math.round(across * height / width), (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle='#a18551';
    ctx.lineWidth=2;
    ctx.strokeRect(4,4,w-8,h-8);
    ctx.shadowColor='#090805';
    ctx.shadowOffsetY=3;
    ctx.fillStyle = ink;
    for (const [text, left, right, cap, font] of words) {
      ctx.save();
      ctx.font = `bold ${100}px ${font}`;
      const size = ctx.measureText(text), rise = size.actualBoundingBoxAscent;
      ctx.translate(left * w, h * (1 + cap) / 2);
      ctx.scale((right - left) * w / size.width, cap * h / rise);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  });
}
const SANS = '"Helvetica Neue", Arial, sans-serif', SLAB = 'Rockwell, "Roboto Slab", Georgia, serif';

// A chemist's pilaster: painted lettering, a hanging carboy, and a mortar and pestle.
// The words cannot be read in the photograph. These are trade phrases of the period,
// chosen to fit the length of each painted line.
function pharmacyPanel() {
  return canvasMaterial(512, 2560, (ctx) => {
    ctx.scale(2, 2);
    ctx.fillStyle = SHOP_BLACK;
    ctx.fillRect(0, 0, 256, 1280);
    const letter = (text, y, width, cap, ink) => {
      ctx.save();
      ctx.font = `bold 100px ${SANS}`;
      const size = ctx.measureText(text);
      ctx.translate(128 - width / 2, y + cap / 2);
      ctx.scale(width / size.width, cap / size.actualBoundingBoxAscent);
      ctx.fillStyle = ink;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    for (const [text, y, width] of [['PURE', 88, 104], ['CHEMICALS', 136, 168], ['& DRUGS', 182, 108]]) letter(text, y, width, 32, CREAM);
    for (const [text, y, width] of [['TOILET', 1022, 126], ['REQUISITES', 1066, 154], ['& SOAPS', 1110, 118]]) letter(text, y, width, 31, CREAM);
    for (const y of [258, 616]) {
      const ground = ctx.createLinearGradient(24, y, 232, y + 340);
      ground.addColorStop(0, '#f2ecdc');
      ground.addColorStop(1, '#ddd2b8');
      ctx.fillStyle = ground;
      ctx.fillRect(24, y, 208, 340);
      ctx.strokeStyle = '#a18551';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(30, y + 6, 196, 328);
    }
    letter('DISPENSARY', 298, 172, 27, SHOP_BLACK);
    letter('PATENT MEDICINES', 655, 176, 25, SHOP_BLACK);

    // Stoppered carboy on its hanger, full of coloured water
    ctx.fillStyle = SHOP_BLACK;
    ctx.fillRect(125, 318, 6, 26);
    ctx.beginPath();
    ctx.ellipse(128, 352, 9, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(114, 364, 28, 6);
    ctx.beginPath();
    ctx.moveTo(119, 370);
    ctx.lineTo(137, 370);
    ctx.lineTo(135, 396);
    ctx.bezierCurveTo(222, 424, 212, 562, 128, 562);
    ctx.bezierCurveTo(44, 562, 34, 424, 121, 396);
    ctx.fill();
    const glow = ctx.createRadialGradient(106, 452, 4, 128, 484, 74);
    glow.addColorStop(0, '#6d8f80');
    glow.addColorStop(.5, '#28483f');
    glow.addColorStop(1, 'rgba(20,34,30,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(128, 486, 62, 68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(244,239,224,.75)';
    ctx.beginPath();
    ctx.ellipse(98, 450, 8, 17, .5, 0, Math.PI * 2);
    ctx.fill();

    // Upright pestle in a footed mortar
    ctx.fillStyle = SHOP_BLACK;
    ctx.beginPath();
    ctx.ellipse(128, 728, 14, 24, 0, 0, Math.PI * 2);
    ctx.ellipse(128, 806, 19, 54, 0, 0, Math.PI * 2);
    ctx.rect(120, 740, 16, 110);
    ctx.fill();
    ctx.fillRect(46, 838, 164, 12);
    ctx.beginPath();
    ctx.moveTo(56, 850);
    ctx.lineTo(200, 850);
    ctx.bezierCurveTo(198, 890, 172, 904, 160, 916);
    ctx.lineTo(178, 930);
    ctx.lineTo(78, 930);
    ctx.lineTo(96, 916);
    ctx.bezierCurveTo(84, 904, 58, 890, 56, 850);
    ctx.fill();
    ctx.strokeStyle = 'rgba(236,229,210,.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(74, 860);
    ctx.quadraticCurveTo(80, 886, 98, 900);
    ctx.stroke();
  });
}

// The panels are boards fixed flat to the wall, just proud of No. 2's white corner strip.
function addPharmacyPilaster({ box, panel }, m, face, x) {
  const z = .075;
  const bottom = -.4, top = 2.34, foot = .34;
  box(m.dark, x, (bottom + top) / 2, z / 2, .44, top - bottom, z);
  panel(face, x, 1.23, z + .002, .42, 2.1);
  for (const side of [-1, 1]) box(m.white, x + side * .235, 1.2, z - .03, .035, 2.1, .05);
  // Stepped foot, and a pale console block below the shop cornice
  box(m.trim, x, (foot + bottom) / 2, z / 2 + .01, .5, foot - bottom, z + .02);
  box(m.trim, x, foot + .025, z / 2 + .005, .47, .05, z + .01);
  box(m.white, x, 2.38, z / 2 + .0125, .48, .07, z + .025);
  box(m.cream, x, 2.6, z / 2, .44, .34, z);
  box(m.white, x, 2.8, z / 2 + .0125, .49, .06, z + .025);
}

// Three lights, each two panes wide and three high, as in all four upstairs windows here.
function casementBars(w, h) {
  const bars = [];
  for (const side of [-1, 1]) bars.push([side * w / 6, 0, .085, h - .06]);
  for (const light of [-1, 0, 1]) bars.push([light * w / 3, 0, .024, h - .1]);
  for (const side of [-1, 1]) bars.push([0, side * (h - .15) / 6, w - .1, .024]);
  return bars;
}

// Illustrative stock and trade cards. The small print in the photograph
// is indistinct, so these are period-style designs, not transcriptions.
function printedStock(title, subtitle, ink, paper, motif) {
  return canvasMaterial(256, 352, (ctx,w,h) => {
    ctx.fillStyle = paper;
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle = ctx.fillStyle = ink;
    ctx.lineWidth = 5;
    ctx.strokeRect(8,8,240,336);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(15,15,226,322);
    ctx.textAlign = 'center';
    ctx.font = 'bold 46px Georgia, serif';
    ctx.fillText(title,128,66,206);
    ctx.font = 'bold 23px Georgia, serif';
    ctx.fillText(subtitle,128,98,202);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(128,184,83,68,0,0,Math.PI*2);
    ctx.stroke();
    ctx.clip();
    ctx.globalAlpha = .76;
    if (motif === 'view') {
      // Engraved skyline with church spire, rooftops and hatched foreground.
      for (let i=0; i<15; i++) ctx.fillRect(38,124+i*4,175,.65);
      for (let i=0; i<9; i++) {
        const x=41+i*20, y=185+Math.sin(11*i)*10;
        ctx.beginPath();
        ctx.moveTo(x,y); ctx.lineTo(x+10,i===3?123:y-12); ctx.lineTo(x+21,y);
        ctx.fill();
        ctx.fillRect(x+2,y,18,215-y);
        ctx.fillStyle=paper;
        ctx.fillRect(x+8,y+4,4,7);
        ctx.fillStyle=ink;
      }
      for (let i=0; i<17; i++) ctx.fillRect(67+19*Math.sin(i*5),215+i*2.1,115+22*Math.sin(i),1);
    } else if (motif==='mortar') {
      ctx.beginPath();
      ctx.moveTo(65,169); ctx.lineTo(191,169);
      ctx.quadraticCurveTo(181,223,128,223);
      ctx.quadraticCurveTo(73,223,65,169);
      ctx.fill();
      ctx.fillRect(60,161,136,6);
      ctx.fillRect(92,224,72,6);
      ctx.translate(132,163);
      ctx.rotate(.74);
      ctx.fillRect(-7,-57,14,62);
      ctx.beginPath(); ctx.arc(0,-48,11,0,Math.PI*2); ctx.fill();
    } else if (motif==='bottle') {
      for(const k of [-1,0,1]) {
        ctx.save();
        ctx.translate(128+k*35,226);
        ctx.scale(1,k ? .81 : 1.14);
        ctx.beginPath();
        ctx.moveTo(-14,0); ctx.lineTo(-14,-51); ctx.lineTo(-5,-67);
        ctx.lineTo(-5,-87); ctx.lineTo(5,-87); ctx.lineTo(5,-67);
        ctx.lineTo(14,-51); ctx.lineTo(14,0); ctx.fill();
        ctx.fillStyle=paper;
        ctx.fillRect(-11,-44,22,26);
        ctx.restore();
      }
    } else if (motif==='cup') {
      ctx.lineWidth=7;
      ctx.beginPath(); ctx.arc(171,180,17,0,Math.PI*2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(74,161); ctx.lineTo(172,161);
      ctx.quadraticCurveTo(166,271,74,197); ctx.fill();
      ctx.fillRect(60,220,135,6);
      ctx.lineWidth=2;
      for(const x of [96,119,142]) {
        ctx.beginPath(); ctx.moveTo(x,155);
        ctx.bezierCurveTo(x+18,143,x-16,141,x+6,128); ctx.stroke();
      }
    } else {
      ctx.font = 'italic bold 114px Georgia, serif';
      ctx.fillText(title[0],128,222);
      for (let i=0; i<24; i++) {
        const a=i*Math.PI/12;
        ctx.fillRect(126+72*Math.cos(a),182+59*Math.sin(a),4,4);
      }
    }
    ctx.restore();
    for (let i=0; i<8; i++) {
      const span = 74+((i*37)%115);
      ctx.fillRect(128-span/2,267+i*6,span,2);
    }
    ctx.fillRect(70,322,116,4);
  });
}

// A long ticket for the narrow places, where the upright cards would be squashed.
function printedLabel(title, subtitle, ink, paper) {
  return canvasMaterial(512, 160, (ctx, w, h) => {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ctx.fillStyle = ink;
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.textAlign = 'center';
    ctx.font = 'bold 74px Georgia, serif';
    ctx.fillText(title, w / 2, 86, w - 60);
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(subtitle, w / 2, 130, w - 90);
  });
}

function displayMaterials() {
  const designs = [
    ['POST CARDS','LOCAL VIEWS','#354332','#e8dfc2','view'],
    ['FRY’S','PURE COCOA','#692b1d','#e9c997','cup'],
    ['NOTE PAPER','& ENVELOPES','#314558','#eee6cf'],
    ['RIDLEY','DISPENSING CHEMIST','#3c2d24','#f1e7d1','mortar'],
    ['CAMWAL','TABLE WATERS','#ebd8ad','#315047','bottle'],
    ['CHOCOLATE','J. S. FRY & SONS','#f4dfb0','#702f24'],
    ['STATIONERY','FINE PAPERS','#512f28','#d7cab2','view']
  ];
  const cards = designs.map(args => printedStock(...args));
  const labels = designs.map(args => printedLabel(...args));
  const interior = canvasMaterial(512,512,(ctx,w,h)=>{
    // Shelving in the shadow behind the window stock.
    ctx.fillStyle='#211911';
    ctx.fillRect(0,0,w,h);
    for(let row=0;row<6;row++) {
      const y=84*(row+1);
      for(let i=0;i<22;i++) {
        const x=24*i, height=26+((i*31+row*17)%42);
        ctx.fillStyle=['#684f33','#4a4434','#89694a','#6b4030','#393532'][(i*7+row)%5];
        ctx.fillRect(x,y-height,19,height);
        ctx.fillStyle='#be9a64';
        ctx.fillRect(x+3,y-height+6,13,2);
        ctx.fillRect(x+3,y-9,13,1);
      }
      ctx.fillStyle='#38281a';
      ctx.fillRect(0,y-6,w,8);
    }
    const shade=ctx.createRadialGradient(245,310,12,245,310,320);
    shade.addColorStop(0,'rgba(15,10,8,.27)');
    shade.addColorStop(1,'rgba(12,9,6,.89)');
    ctx.fillStyle=shade;
    ctx.fillRect(0,0,w,h);
  });
  // Enough gaslight to pick out the shelves behind the stock
  interior.emissive.set('#c79a62');
  interior.emissiveMap = interior.map;
  interior.emissiveIntensity = .4;
  return {cards,labels,interior};
}

function showCard({box,panel},m,index,x,y,z,w,h) {
  box(m.paper,x,y,z-.009,w,h,.016);
  panel((w>h*1.6 ? m.labels : m.cards)[index],x,y,z,w,h);
}

function addBottle({ place }, m, x, y, z, r, h, mat) {
  const jar = r > .07 || h < .21;
  const profile = jar
    ? [[0,0],[.94,0],[1,.08],[1,.76],[.92,.82],[.73,.85],[.73,.95],[0,.95]]
    : [[0,0],[.92,0],[1,.05],[1,.60],[.96,.66],[.8,.71],[.47,.76],[.36,.8],[.36,.93],[.48,.94],[.48,.99],[0,.99]];
  const vessel = new THREE.LatheGeometry(profile.map(([u,v]) => new THREE.Vector2(u*r,v*h)),16);
  place(new THREE.Mesh(vessel,mat),x,y,z);
  const lid = jar ? r*.85 : r*.34;
  place(new THREE.Mesh(new THREE.CylinderGeometry(lid,lid,h*.085,14),jar?m.brass:m.cork),x,y+h*.98,z);
  // Curved label in contact with the glass, including at oblique angles.
  const label = new THREE.CylinderGeometry(r+.001,r+.001,h*.44,16,1,true,-1.12,2.24);
  place(new THREE.Mesh(label,m.cards[jar?1:3]),x,y+h*.35,z);
}

function moulding({box},m,x,y,z,width) {
  box(m.dark,x,y,z,width,.074,.082);
  box(m.trim,x,y+.043,z+.012,width+.024,.021,.098);
  box(m.trim,x,y-.045,z+.006,width,.019,.074);
  box(m.brass,x,y+.014,z+.043,width-.025,.007,.005);
}

// Loose folds along the hanging edge, and how steeply they turn from the light
const BLIND_FOLDS = [[7.3, 0, .5], [16.1, 1.2, .32], [29, .4, .18]];
const blindFold = x => BLIND_FOLDS.reduce((sum, [f, p, a]) => sum + a * Math.sin(x * f + p), 0);
const blindTurn = x => BLIND_FOLDS.reduce((sum, [f, p, a]) => sum + a * f * Math.cos(x * f + p), 0) / 14;

function blindEdgeMaterial(width) {
  // Pale lettering on dark canvas over a painted line, with RIDLEY standing on the line, as
  // photographed. The dark green is a guess.
  const mat = canvasMaterial(2048, 132, (ctx, w, h) => {
    ctx.fillStyle = '#2c3634';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 3) {
      ctx.fillStyle = x % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.10)';
      ctx.fillRect(x, 0, 1, h);
    }
    ctx.fillStyle = CREAM;
    const line = h * .865;
    ctx.fillRect(0, line, w, h * .06);
    for (const [text, left, right, cap, foot] of [
      ['DISPENSING', .008, .354, .6, .045], ['RIDLEY', .366, .722, .76, 0], ['CHEMIST', .734, .988, .6, .045]
    ]) {
      ctx.save();
      ctx.font = `bold 100px ${SLAB}`;
      const size = ctx.measureText(text);
      ctx.translate(left * w, line - foot * h);
      ctx.scale((right - left) * w / size.width, cap * h / size.actualBoundingBoxAscent);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    // The folds, faint at the top where the cloth is held straight
    for (let x = 0; x < w; x += 4) {
      const turn = blindTurn((x / w - .5) * width);
      const fold = ctx.createLinearGradient(0, 0, 0, h), tone = turn > 0 ? '10,12,11' : '236,232,214';
      const strength = Math.abs(turn) * (turn > 0 ? .5 : .13);
      fold.addColorStop(0, `rgba(${tone},${strength * .25})`);
      fold.addColorStop(1, `rgba(${tone},${strength})`);
      ctx.fillStyle = fold;
      ctx.fillRect(x, 0, 4, h);
    }
    // Shade under the roll, and years of soot
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(12,12,10,.62)');
    shade.addColorStop(.3, 'rgba(12,12,10,.12)');
    shade.addColorStop(1, 'rgba(12,12,10,.06)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
  });
  mat.roughness = .96;
  mat.side = THREE.DoubleSide;
  return mat;
}

// A shop blind wound up on its roller under a narrow hood, with the lettered edge hanging loose.
function addRolledBlind({ place, box }, m, mats, x, out, width) {
  const canvas = new THREE.MeshStandardMaterial({ color: '#5d6a63', roughness: .97 });
  const y = 2.774, z = out + .078;
  const rod = (mat, py, pz, radius, length, sides = 20) => {
    const mesh = place(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, sides), mat), x, py, pz);
    mesh.rotation.z = Math.PI / 2;
    return mesh;
  };
  // The roll, a little slack and uneven where the canvas has been wound on
  const roll = new THREE.CylinderGeometry(.06, .06, width, 24, 120);
  const turns = roll.attributes.position;
  for (let i = 0; i < turns.count; i++) {
    const along = turns.getY(i), slack = 1 + .05 * Math.sin(along * 3.1) + .035 * Math.sin(along * 11 + 2 * turns.getX(i) / .06);
    if (Math.hypot(turns.getX(i), turns.getZ(i)) > .01) turns.setXYZ(i, turns.getX(i) * slack, along, turns.getZ(i) * slack);
  }
  roll.computeVertexNormals();
  place(new THREE.Mesh(roll, canvas), x, y, z).rotation.z = Math.PI / 2;
  rod(mats.ironDark, y, z, .017, width + .13, 10);
  // The hood covers only the back of the roll
  box(m.dark, x, 2.85, (out + .03) / 2, width + .2, .02, out + .03);
  for (const side of [-1, 1]) {
    box(mats.ironDark, x + side * (width / 2 + .05), y, out + .05, .014, .15, .13);
  }
  // Wooden lath along the front of the roll, where the hanging edge is nailed on
  const lathY = 2.719, lathZ = out + .122, drop = .262;
  box(m.dark, x, lathY, lathZ, width + .04, .034, .026);
  const edge = new THREE.PlaneGeometry(width, drop, 160, 6);
  const { position } = edge.attributes;
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i), down = .5 - position.getY(i) / drop;
    // The folds open towards the bottom, and the hem hangs a little unevenly
    position.setZ(i, down * (.016 + .02 * blindFold(px)));
    position.setY(i, position.getY(i) - down * (.006 * Math.sin(px * 2.1 + .7) + .005 * blindFold(px)));
  }
  edge.computeVertexNormals();
  const hanging = place(new THREE.Mesh(edge, blindEdgeMaterial(width)), x, lathY - .012 - drop / 2, lathZ + .015);
  hanging.name = 'Lettered edge of the rolled blind';
}

function displayFrame(front,m,x,width,z,bottom,top) {
  const {box}=front;
  for (const side of [-1,1]) {
    const px=x+side*width/2;
    box(m.trim,px,(bottom+top)/2,z+.017,.067,top-bottom,.062);
    box(m.dark,px,(bottom+top)/2,z+.054,.038,top-bottom,.019);
    for (const y of [bottom+.064,top-.064]) {
      box(m.trim,px,y,z+.025,.092,.115,.088);
      box(m.brass,px,y,z+.071,.077,.009,.004);
    }
  }
  moulding(front,m,x,bottom,z+.02,width+.12);
  moulding(front,m,x,top,z+.02,width+.12);
}

function addCreeper(parent, mats, { x0, x1, y0, y1, z, foot, step: ledge, covers }) {
  let seed = 1905;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const tones = [mats.foliageDark, mats.hedgeLeafDark, mats.foliageMid];
  const sheets = tones.map(() => ({ position: [], normal: [], uv: [], index: [] }));
  const turn = new THREE.Euler(), p = new THREE.Vector3();
  // A close layer hides the brick, and a looser one over it gives the surface depth.
  for (const [step, near, depth, tilt, size] of [[.17, .02, .04, .25, .44], [.23, .07, .1, .9, .4]]) {
    for (let gx = x0; gx <= x1; gx += step) {
      for (let gy = y0; gy <= y1; gy += step) {
        const x = gx + (rand() - .5) * step, y = gy + (rand() - .5) * step;
        const tone = rand(), scale = size * (.8 + rand() * .4);
        const face = z + (y < foot + .1 ? ledge : 0), out = face + near + rand() * depth;
        turn.set((rand() - .5) * tilt - .1, (rand() - .5) * tilt, rand() * Math.PI * 2, 'YXZ');
        if (!covers(x, y)) continue;
        const sheet = sheets[tone < .5 ? 0 : tone < .8 ? 1 : 2];
        const first = sheet.position.length / 3;
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          p.set((u - .5) * scale, (v - .5) * scale, 0).applyEuler(turn);
          // Keep tilted corners in front of the wall
          sheet.position.push(x + p.x, y + p.y, Math.max(face + .012, out + p.z));
          p.set(p.x * .9, p.y * .9 + .25, .45).normalize();
          sheet.normal.push(p.x, p.y, p.z);
          sheet.uv.push(u, v);
        }
        sheet.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
  }
  sheets.forEach((sheet, i) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sheet.position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(sheet.normal, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(sheet.uv, 2));
    geo.setIndex(sheet.index);
    const mesh = new THREE.Mesh(geo, tones[i]);
    mesh.name = 'Creeper';
    markDetailNoShadow(mesh);
    parent.add(mesh);
  });
}

// Red brick dressings round a window, after a recent photograph of the same front (now the
// Whiteleaf Cross): a splayed flat arch of rubbed bricks, one and a half bricks tall, and
// jambs of a whole stretcher by turns with a header and a narrow closer.
const DRESSING = { jamb: .23, arch: .33 };
// A plainer arch is a single row of upright bricks, each one brick tall.
const SINGLE_ROW = .22;

// Collects single red bricks into one flat mesh.
function redBrickSheet(mats) {
  const { units } = FLEMISH_BOND;
  const position = [], normal = [], uv = [], index = [];
  let laid = 0;
  // Four corners, anticlockwise from bottom left. Each face shows one drawn brick, joints included.
  // A brick cut along its length shows only the part of the drawing from one height to another.
  const brick = (corners, header, upright = false, from = 0, to = 1) => {
    const row = laid * 3 % 4, i = laid * 5 % units;
    laid++;
    const start = (i + (header ? 2 / 3 : 0) - (row % 2 ? .5 : 0)) / units;
    const end = start + (header ? 1 : 2) / 3 / units, bed = 1 - (row + 1) / 4;
    const low = bed + from / 4, high = bed + to / 4;
    const first = position.length / 3;
    for (const [cx, cy] of corners) {
      position.push(cx, cy, 0);
      normal.push(0, 0, 1);
    }
    uv.push(...(upright ? [start, high, start, low, end, low, end, high] : [start, low, end, low, end, high, start, high]));
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };

  const build = name => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, mats.makeScaledBrick(mats.sets.brickFlemishRed, 1, 1, .92));
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  };
  return { brick, build };
}

export function addBrickSurround({ place }, mats, x, y, w, h, jambs = true, singleRow = false) {
  const { jamb } = DRESSING, { course } = FLEMISH_BOND;
  const arch = singleRow ? SINGLE_ROW : DRESSING.arch;
  const { brick, build } = redBrickSheet(mats);
  const top = h / 2, foot = w / 2 + .05, splay = .12 * arch / DRESSING.arch;
  const count = 2 * Math.round(w / .146) + 1;
  const joint = (k, t) => (2 * k / count - 1) * (foot + splay * t);
  for (let k = 0; k < count; k++) {
    // The cross joint steps up and down from one arch brick to the next.
    for (const [a, b] of singleRow ? [[0, 1]] : k % 2 ? [[0, 1 / 3], [1 / 3, 1]] : [[0, 2 / 3], [2 / 3, 1]]) {
      brick([[joint(k, a), top + a * arch], [joint(k + 1, a), top + a * arch],
        [joint(k + 1, b), top + b * arch], [joint(k, b), top + b * arch]], b - a < .5, true);
    }
  }

  if (jambs) for (const side of [-1, 1]) {
    const lay = (in0, in1, out, y0, y1, header, from, to) => brick(side > 0
      ? [[in0, y0], [out, y0], [out, y1], [in1, y1]]
      : [[-out, y0], [-in0, y0], [-in1, y1], [-out, y1]], header, false, from, to);
    // The courses run through from the wall, and are cut to the slope of the arch beside it.
    const half = w / 2, slope = up => foot + splay * (up - top) / arch;
    for (let k = Math.floor((y - top) / course); k * course < y + top + arch; k++) {
      const bed = k * course - y;
      for (const [low, high, beside] of [[-top, top, false], [top, top + arch, true]]) {
        const y0 = Math.max(bed, low), y1 = Math.min(bed + course, high);
        if (y1 - y0 < .004) continue;
        const cut = [(y0 - bed) / course, (y1 - bed) / course];
        const long = k % 2 === 0;
        if (beside) lay(slope(y0), slope(y1), half + (long ? jamb : .19), y0, y1, y0 > top + arch / 3, ...cut);
        else if (long) lay(half, half, half + jamb, y0, y1, false, ...cut);
        else {
          lay(half, half, half + .112, y0, y1, true, ...cut);
          lay(half + .112, half + .112, half + .168, y0, y1, true, ...cut);
        }
      }
    }
  }

  return place(build('Brick surround'), x, y, .012);
}

// Red bricks up the corner, toothed into the wall like the sides of the windows.
// side is 1 for a right-hand corner and -1 for a left-hand one.
export function addBrickQuoin({ place }, mats, x, bottom, top, side = 1) {
  const { course } = FLEMISH_BOND, { brick, build } = redBrickSheet(mats);
  for (let k = Math.round(bottom / course); (k + 1) * course < top + .001; k++) {
    let right = 0;
    for (const width of k % 2 ? [.112, .112] : [.112, .228]) {
      const [a, b] = side > 0 ? [right - width, right] : [-right, width - right];
      brick([[a, k * course], [b, k * course], [b, (k + 1) * course], [a, (k + 1) * course]], width < .2);
      right -= width;
    }
  }
  return place(build('Brick quoin'), x, 0, .012);
}

// A run of red brick along the front with the given section, drawn as [out from the wall, height].
function addBrickRun({ place }, mats, x0, x1, section) {
  const shape = new THREE.Shape(section.map(([out, y]) => new THREE.Vector2(out, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2);
  const { position, normal, uv } = geo.attributes, { height } = mats.sets.brickFlemishRed;
  for (let i = 0; i < position.count; i++) {
    const level = Math.abs(normal.getY(i)) > .8, end = Math.abs(normal.getX(i)) > .8;
    uv.setXY(i, (end ? position.getZ(i) : position.getX(i) + x1) / FLEMISH_BOND.width,
      (level ? position.getZ(i) : position.getY(i)) / height);
  }
  return place(new THREE.Mesh(geo, mats.makeScaledBrick(mats.sets.brickFlemishRed, 1, 1, .92)), x1, 0, 0);
}

// "Whiteleaf": Ridley's shop on the left third, and the creeper-covered house.
export function buildRidleyHouseAndShop(w, d, polyLocal, mats) {
  const g = new THREE.Group();
  const h = EAVES, pitchH = 2.85, frontZ = d / 2;
  const m = shopMaterials(mats);
  const front = painter(g, frontZ);
  const { place, box, panel } = front;

  const [backRight, backLeft, frontLeft, frontRight] = polyLocal;
  const lower = createPolygonPrism([backLeft,backRight,frontRight,
    [-1.87,frontZ],[-1.87,frontZ-.83],[-6.02,frontZ-.83],[-6.02,frontZ],frontLeft
  ],2.45,mats,'brickWarm',0);
  const upper = createPolygonPrism(polyLocal,h-2.45,mats,'brickWarm',0);
  upper.position.y = 2.45;
  // The front alone is faced with vitreous headers. Its courses are measured from the
  // building's datum, so they carry on from the lower wall to the upper.
  const facing = mats.makeScaledBrick(mats.sets.brickVitreousHeader, 1, 1, .92);
  const { width: bondWidth } = FLEMISH_BOND, bondHeight = mats.sets.brickVitreousHeader.height;
  for(const body of [lower,upper]) {
    body.traverse(o => {
      if(!o.isMesh) return;
      o.userData.isSquareCollider = true;
      const { position, normal, uv } = o.geometry.attributes;
      if(!uv || normal.getZ(0) < .9) return;
      for(let i=0;i<position.count;i++) {
        uv.setXY(i,(position.getX(i)+w/2)/bondWidth,(position.getY(i)+body.position.y)/bondHeight);
      }
      o.material = facing;
    });
    g.add(body);
  }
  g.add(createQuadGableRoof({
    pA0: backRight, pA1: frontRight, pB0: backLeft, pB1: frontLeft,
    yBase: h, pitchH, roofSet: 'clayTile', gableBrickType: 'brickWarm', mats
  }));
  // The gutter is painted white along the shop and the house alike.
  addIronGutter(g, { ...mats, ironDark: m.white }, [-w / 2, h - .12, frontZ + .24], [w / 2, h - .12, frontZ + .24]);

  // A tall plain stack on the front slope between shop and house. The photograph
  // cuts off its top. The broad low one stands behind the ridge.
  for (const [x, z, sw, sd, bottom, top, flue] of [
    [-1.93, .4, .86, 1, h + 1.7, 10.7, [.46, .56]],
    [3.7, -.55, 1.05, .8, h + 1.6, h + pitchH + .5, [.62, .4]]
  ]) {
    const brick = mats.makeScaledBrick(mats.sets.brickWarm, sw / 1.05, (top - bottom) / 1.6, .92);
    const stack = new THREE.Group();
    stack.position.set(x, bottom, z);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(sw, top - bottom, sd), brick);
    shaft.position.y = (top - bottom) / 2;
    const head = new THREE.Mesh(new THREE.BoxGeometry(sw + .09, .16, sd + .09), brick);
    head.position.y = top - bottom - .16;
    stack.add(shaft, head);
    openBrickFlue([head, shaft], ...flue, mats);
    g.add(stack);
  }
  for (const [x, height, r] of [[3.8, .62, .11], [3.4, .2, .1]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(r, r + .02, height, 12), mats.terracotta);
    pot.position.set(x, h + pitchH + .48 + height / 2, -.55);
    g.add(pot);
  }

  // The brickwork stops behind the shop counters. Return the two glazed
  // cases into a sheltered lobby with an inset, half-glazed timber door.
  const out = .34, sx = -3.92;
  const stock = [[-5.29, 1.36], [-2.59, 1.35]];
  const doorZ = -.68;
  // The sloping paving reaches about .32 above the building datum at the
  // high jamb. Allow for the worn hollow along the front of the stone.
  const sill = .425, slabDepth = .27;
  place(createStoneStep(1.26,slabDepth,1.34,mats),sx,sill-slabDepth/2,-.045);
  const panelY = (sill+.97)/2;
  box(m.dark,sx,2.43,-.19,1.5,.1,1.12);
  box(m.recess,sx,1.32,doorZ-.046,1.48,2.25,.075);
  panel(m.interior,sx,1.54,doorZ,.86,1.16);
  panel(m.glass,sx,1.54,doorZ+.028,.88,1.17);
  box(m.dark,sx,panelY,doorZ+.014,.95,.97-sill+.02,.065);
  for(const side of [-1,1]) {
    box(m.trim,sx+side*.476,1.25,doorZ+.046,.082,2.06,.095);
    box(m.trim,sx+side*.226,panelY,doorZ+.054,.39,.97-sill-.12,.03);
    box(m.dark,sx+side*.226,panelY,doorZ+.072,.32,.97-sill-.20,.016);
    box(m.dark,sx+side*.58,1.25,doorZ,.13,2.08,.15);
    const edge=sx+side*.67;
    box(m.dark,edge,.56,-.17,.088,.89,.99);
    box(m.trim,edge,.84,-.15,.102,.07,.98);
    box(m.dark,edge,2.26,-.15,.082,.28,.98);
    panel(m.glass,edge,1.51,-.16,.9,1.3).rotation.y=-side*Math.PI/2;
    for(const z of [-.56,-.14,.28]) box(m.trim,edge,1.55,z,.065,1.44,.041);
    for(const y of [.87,1.32,1.83]) {
      for(let i=0;i<4;i++) addBottle(front,m,edge+side*.134,y+.015,-.46+i*.12,.048,.2+.035*i,m.bottles[i]);
    }
  }
  for(const y of [.97,2.13]) box(m.trim,sx,y,doorZ+.056,.97,.083,.075);
  box(m.trim,sx,1.85,doorZ+.05,.87,.03,.029);
  box(m.brass,sx-.36,1.12,doorZ+.065,.075,.21,.024);
  place(new THREE.Mesh(new THREE.SphereGeometry(.043,14,10),m.brass),sx-.36,1.12,doorZ+.118);
  box(m.dark,sx,2.31,.25,1.32,.19,.055);
  for (const side of [-1, 1]) showCard(front,m,side<0?0:3,sx+side*.22,2.31,.287,.3,.14);

  stock.forEach(([x, width], i) => {
    const left = i === 0;
    box(m.stone, x, .12, out / 2, width + .1, .26, out + .02).userData.isSquareCollider = true;
    box(m.dark, x, .53, out / 2 - .01, width + .1, .6, out);
    box(m.white, x, .47, out - .005, width - .02, .38, .02);
    box(m.dark, x, .83, out / 2 + .02, width + .14, .05, out + .1);
    box(m.white, x, .78, out / 2 + .02, width + .14, .04, out + .07);
    panel(m.interior,x,1.64,-.61,width,1.72);
    box(m.dark,x,1.64,-.63,width,1.7,.02);

    displayFrame(front,m,x,width,out,.83,2.437);
    for (const y of [.3,.65]) box(m.trim,x,y,out+.013,width-.028,.018,.023);
    for (const side of [-1,1]) box(m.trim,x+side*(width/2-.045),.475,out+.013,.022,.365,.021);
    const outer = x + (left ? -1 : 1)*width/2;
    box(m.dark,outer,1.65,-.14,.07,1.62,.96);
    box(m.dark,x,.5,-.33,width,.75,.68);
    box(m.dark,x,2.32,-.25,width,.24,1.04);
    box(m.dark, x, 1.547, out + .005, .028, 1.392, .025);
    box(m.trim,x,2.24,out+.01,width,.028,.038);
    panel(m.glass, x, 1.65, out - .002, width - .05, 1.58);
    // Read as Fry's, though only "CHOCOLATE" on the right is reasonably clear
    panel(signBoard(width, .13, [[left ? 'FRY’S PURE COCOA' : 'FRY’S CHOCOLATE', .06, .94, .72, SANS]]),
      x, 2.32, out - .03, width - .08, .13);
    for (const y of [.87, 1.32, 1.83]) {
      box(m.dark,x,y,-.134,width-.06,.025,.816);
      box(m.brass,x,y,.276,width-.065,.009,.006);
    }
    // A second rank behind fills the shelves, as the photograph shows them
    if (left) {
      for (const [y, set] of [[.883, null], [1.333, [3, 6, 0, 2, 3]], [1.843, [0, 3, 2, 0, 6]]]) {
        if (set) {
          set.forEach((idx, j) => showCard(front, m, idx, x + (j - 2) * .262, y + .2, .01 + .02 * (j % 2), .25, .37 + .02 * (j % 2)));
          continue;
        }
        for (let j = 0; j < 9; j++) {
          const rows = 5 + (j * 5) % 3;
          for (let k = 0; k < rows; k++) box((j + k) % 4 ? m.paper : m.cream, x + (j - 4) * .143, y + .029 + k * .058, -.05, .132, .054, .12);
        }
      }
    } else {
      for (const y of [1.333, 1.843]) for (let j = 0; j < 7; j++) {
        addBottle(front, m, x + (j - 3) * .155, y, .01, .055, .3 + .045 * ((j * 3) % 4), m.bottles[(j * 2 + 1) % 4]);
      }
      // Fry's stand: a pale heading over tins stacked in a dark recess
      box(m.paper, x + .03, 1.235, .19, .56, .1, .016);
      panel(signBoard(.54, .085, [['FRY’S COCOA', .06, .94, .62, SLAB]], { bg: '#e9dcbd', ink: '#692b1d' }), x + .03, 1.235, .2, .54, .085);
      for (let j = 0; j < 7; j++) for (let k = 0; k < 3; k++) {
        box(m.tins[(j + 2 * k) % 4], x + (j - 3) * .165, .94 + k * .108, .03, .145, .1, .13);
        box(m.paper, x + (j - 3) * .165, .94 + k * .108, .097, .1, .045, .003);
      }
    }
    if (left) {
      // Illustrated stationery, upright bindings and piles of folded paper.
      for(let j=0;j<4;j++) {
        const px=x+(j-1.5)*.31;
        for(const [y,idx] of [[1.333,[0,2,6,0][j]],[1.843,[2,6,0,3][j]]]) {
          const height=(y > 1.8 ? .266 : .25)+.035*((idx+2*j)%4);
          const pile = j===1 || (y<1.8 && j===3);
          if (pile) {
            for(let k=0;k<4;k++) box(k%2?m.cream:m.paper,px+.009*Math.cos(k),y+.012+.024*k,.153,.28,.022,.196);
          }
          const cardHeight = height-(pile ? .05 : 0);
          showCard(front,m,idx,px,y+(pile ? .096 : 0)+cardHeight/2,.18+.025*j,.24+.018*(j%3),cardHeight);
        }
      }
      for(let j=0;j<9;j++) {
        const height=.23+.036*((j*3)%4), px=x-.55+j*.079;
        box(m.tins[(j*3)%4],px,.883+height/2,.13,.076,height,.21);
        for(const y of [.918,.883+height-.045]) box(m.brass,px,y,.237,.067,.009,.005);
      }
      for(let j=0;j<6;j++) {
        box(j%2?m.paper:m.cream,x+.37+.012*Math.sin(j),.903+j*.044,.13,.43,.042,.28);
      }
    } else {
      for (let j = 0; j < 8; j++) {
        const px = x + (j - 3.5) * .155;
        addBottle(front, m, px, 1.843, .18, .052, .2 + .05 * ((j * 5) % 3), m.bottles[(j * 3 + 2) % 4]);
        addBottle(front, m, px, 1.333, .18, .048, .19 + .06 * ((j * 7) % 3), m.bottles[j % 4]);
      }
      for (const [dx, cw, ch] of [[-.44, .38, .36], [.02, .4, .2], [.46, .3, .34]]) {
        showCard(front,m,dx<0?1:dx>.3?3:5,x+dx,.885+ch/2,.22,cw,ch);
      }
    }
  });
  // The blind rolled up under the trade board, over a plain fascia
  box(m.dark, sx, 2.59, out / 2, 4.24, .3, out);
  addRolledBlind(front, m, mats, sx, out, 4.2);
  box(m.dark, sx, 3.12, .06, 4.3, .55, .12);
  panel(signBoard(4.2, .47, [['STATIONER & BOOKSELLER', .02, .98, .68, SANS]]), sx, 3.13, .122, 4.2, .47);
  box(m.white, sx, 2.865, .08, 4.24, .035, .15);

  for (const y of [2.865,3.396]) box(m.trim,sx,y,.144,4.34,.037,.091);
  // Tall pale board with a rounded top beside the shop. Its face cannot be read;
  // the shape is that of an enamel advertisement or thermometer.
  {
    const shape = new THREE.Shape();
    shape.moveTo(-.16, 0).lineTo(.16, 0).lineTo(.16, 1.34).absarc(0, 1.34, .16, 0, Math.PI, false).closePath();
    place(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .025, bevelEnabled: false }), m.white), -1.56, .94, .1);
    box(m.dark, -1.56, 1.2, .05, .26, 2.2, .08);
  }

  // Shop's upstairs window with net curtains, and a bricked-up one beside it
  const upstairs = (x, y, ww, wh, blinds) => place(createWindow({
    w: ww, h: wh, mats, hasArchLintel: false, sillMat: m.white, bars: casementBars(ww, wh), blinds
  }), x, y, .015);
  const nets = (ww, wh) => [[-ww / 3, 0, ww / 3 - .1, wh - .14], [ww / 3, 0, ww / 3 - .1, wh - .14], [0, -wh / 3, ww / 3 - .1, wh / 3 - .07]];
  upstairs(-4.58, 4.06, 1.94, 1.22, nets(1.94, 1.22));
  const blind = new THREE.Group();
  attachWindowRecess(blind, {
    w: 1.08, h: 1.18, recessDepth: .07, markBacking: false,
    backingMat: facing
  })();
  // The infill is of the same headers, at the size of those in the wall.
  blind.traverse(o => {
    if(o.material?.map?.source !== facing.map.source) return;
    const { uv } = o.geometry.attributes;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*1.08/bondWidth,uv.getY(i)*1.18/bondHeight);
  });
  place(blind, -2.16, 4.09, .015);

  // House: casements upstairs, and sashes between narrow side lights below
  upstairs(.19, 4.07, 1.86, 1.17, nets(1.86, 1.17));
  upstairs(4.74, 4.02, 1.72, 1.17);
  for (const [x, ww] of [[.17, 1.71], [4.64, 1.6]]) {
    const wh = 1.4;
    place(createWindow({
      w: ww, h: wh, mats, hasArchLintel: false, sillMat: m.white,
      bars: [[-.29 * ww, 0, .13, wh - .06], [.29 * ww, 0, .13, wh - .06], [0, 0, .028, wh - .1], [0, .02, ww - .1, .05]]
    }), x, 1.63, .015);
  }

  // Pedimented doorcase and dark door over pale stone steps
  {
    const x = 2.5, foot = .42;
    box(m.recess, x, foot + 1, .03, 1.1, 2, .06);
    place(createDoor({ w: .9, h: 1.94, mats, doorMat: m.dark, hasStep: false }), x, foot, .04);
    for (const side of [-1, 1]) {
      const px = x + side * .66;
      box(m.white, px, foot + .14, .14, .32, .28, .28);
      box(m.white, px, foot + 1.0, .1, .25, 1.5, .2);
      for (const flute of [-1, 0, 1]) box(m.stone, px + flute * .065, foot + 1.0, .2, .018, 1.36, .004);
      box(m.white, px, foot + 1.8, .13, .31, .1, .26);
    }
    box(m.white, x, 2.37, .11, 1.6, .09, .22);
    box(m.white, x, 2.55, .1, 1.58, .26, .2);
    for (let i = 0; i < 13; i++) box(m.white, x + (i - 6) * .118, 2.64, .22, .06, .06, .05);
    box(m.white, x, 2.75, .2, 1.94, .08, .4);
    const half = .97, rise = .62, slope = Math.atan2(rise, half);
    const tympanum = new THREE.Shape();
    tympanum.moveTo(-half + .1, 0).lineTo(half - .1, 0).lineTo(0, rise - .06).closePath();
    place(new THREE.Mesh(new THREE.ExtrudeGeometry(tympanum, { depth: .1, bevelEnabled: false }), m.white), x, 2.79, 0);
    for (const side of [-1, 1]) {
      const length = Math.hypot(half, rise) + .05;
      box(m.white, x + side * half / 2, 2.79 + rise / 2, .19, length, .07, .38).rotation.z = -side * slope;
      box(m.dark, x + side * half / 2, 2.85 + rise / 2, .2, length + .02, .035, .42).rotation.z = -side * slope;
    }
    const step = place(createStoneStep(1.62, .62, .44, mats), x, foot - .31, .22);
    step.material = m.step;
    place(createStoneStep(1.84, .5, .78, mats), x, -.04, .39);
  }

  // Moulded plinth and dentilled eaves, from Historic England's list entry 1310903. The photograph
  // shows the plinth standing about 40 cm out of the pavement beside the shop. The present-day one
  // shows red brick starting to project just above the arches. The sections are guesses.
  const { course } = FLEMISH_BOND, plinthTop = 8 * course, eaves = 70 * course;
  for (const [x0, x1] of [[-1.8, 1.8], [3.2, w / 2 + .055]]) {
    addBrickRun(front, mats, x0, x1, [[-.03, -.6], [.055, -.6], [.055, plinthTop - course],
      [.052, plinthTop - .045], [.04, plinthTop - .02], [.02, plinthTop - .004], [-.03, plinthTop]]);
  }
  addBrickRun(front, mats, -w / 2, w / 2, [[-.03, eaves], [.012, eaves], [.03, eaves + .02], [.038, eaves + .05],
    [.038, eaves + 2 * course], [.1, eaves + 2 * course], [.112, eaves + 2.4 * course], [.112, eaves + 3 * course], [-.03, eaves + 3 * course]]);
  // Deep shade and soot between the dentils
  const soot = new THREE.MeshStandardMaterial({ color: '#38241c', roughness: .96 });
  box(soot, 0, eaves + 1.5 * course, .03, w, course, .03);
  const teeth = Math.round(w / .21);
  for (let i = 0; i < teeth; i++) {
    const x = ((i + .5) / teeth - .5) * w;
    addBrickRun(front, mats, x - .054, x + .054, [[.03, eaves + course], [.1, eaves + course], [.1, eaves + 2 * course], [.03, eaves + 2 * course]]);
  }

  // Every window on the front, the bricked-up one included: middle, width and height
  const windows = [
    [-4.58, 4.06, 1.94, 1.22], [-2.16, 4.09, 1.08, 1.18], [.19, 4.07, 1.86, 1.17],
    [4.74, 4.02, 1.72, 1.17], [.17, 1.63, 1.71, 1.4], [4.64, 1.63, 1.6, 1.4]
  ];
  // Creeper over the house up to the sides of the windows, as photographed about 1900. It hides
  // the lower arches and stops below the upper ones, where the brick shows up to the eaves.
  const openings = [[1.6, 3.4, -1, 2.72]];
  // It hangs clear of the plinth, and leaves the end corner bare.
  const edge = [[-.4, -.2], [.12, -.1], [.45, -1], [.95, -1.2], [2.6, -1.28], [3.4, -1.42], [4.05, -1.38], [4.3, -1.05], [4.62, -.72], [5.4, -.6]];
  addCreeper(g, mats, {
    x0: -1.5, x1: 6.24, y0: -.2, y1: 4.62, z: frontZ, foot: plinthTop, step: .055,
    covers(x, y) {
      let i = 1;
      while (i < edge.length - 1 && edge[i][0] < y) i++;
      const [ya, xa] = edge[i - 1], [yb, xb] = edge[i];
      if (x < xa + (xb - xa) * (y - ya) / (yb - ya)) return false;
      if (x > 5.95 && y > 3.75) return false;
      // The doorcase's gable
      if (y > 2.6 && y < 3.65 && Math.abs(x - 2.5) < (3.65 - y) * 1.35) return false;
      if (windows.some(([wx, wy, ww, wh]) => {
        const across = Math.abs(x - wx) - ww / 2, above = y - wy - wh / 2;
        return (across < .05 && y > wy - wh / 2 - .1 && above < (wy > 3 ? .04 : -.03)) || (wy > 3 && across < .24 && above > -.02);
      })) return false;
      return !openings.some(([l, r, b, t]) => x > l - .05 && x < r + .05 && y > b - .1 && y < t + .04);
    }
  });

  setShadow(g, true, true);
  g.traverse(o => { if (o.name === 'Creeper') o.castShadow = false; });
  // Flat faces that take shadows but need cast none, so they follow setShadow.
  for (const [x, y, ww, wh] of windows) addBrickSurround(front, mats, x, y, ww, wh);
  addBrickQuoin(front, mats, w / 2, plinthTop, eaves);
  return g;
}

// White blocks with dark joints up the end of a wall
function addWhiteQuoin({ box }, m, x, bottom, top) {
  const course = .405, joint = .022;
  box(m.joint, x, (bottom + top) / 2, .01, .42, top - bottom, .02);
  for (let y = bottom; y < top - .05; y += course) {
    const head = Math.min(y + course - joint, top);
    box(m.white, x, (y + head) / 2, .02, .42, head - y, .05);
  }
}

// No. 2 Market Square. The photograph stops about two thirds of the way along,
// so the left end (its door and fourth upstairs window) is a guess.
export function buildNumberTwo({ w, d, h, cartBay }, mats) {
  const g = new THREE.Group();
  // The eaves come down close over the upstairs windows, lower than next door's. The ridge
  // is about half a metre below Ridley's.
  const pitchH = 7.75 - h;
  const m = shopMaterials(mats);
  m.joint = new THREE.MeshStandardMaterial({ color: '#5d5346', roughness: .96 });
  const front = painter(g, d / 2);
  const { place, box, panel } = front;

  const lime = new THREE.MeshStandardMaterial({ color: '#e7e1d2', roughness: .94 });
  const body = createBrickBox(w, h, d, mats, 'brickWarm');
  body.material[4] = lime;
  body.position.y = h / 2;
  body.userData.isSquareCollider = true;
  g.add(body);
  const roof = createGableRoof({ width: d, length: w, pitchHeight: pitchH, mats, roofSet: 'clayTile', gableBrickType: 'brickWarm' });
  roof.rotation.y = Math.PI / 2;
  roof.position.y = h;
  g.add(roof);
  const stack = createChimneyStack({ w: .8, d: .65, h: .75, pots: 1, mats });
  stack.position.set(-w / 2 + .75, h + pitchH - .1, 0);
  g.add(stack);
  addIronGutter(g, mats, [-w / 2, h - .02, d / 2 + .33], [w / 2, h - .02, d / 2 + .33]);
  place(createDownpipe(h - .02, mats, .24), w / 2 - .47, 0, .09);
  // White corner blocks up both ends. The right-hand strip stands on the chemist's panel, and
  // the left, outside the photograph, is on Richard's word.
  const corner = w / 2 - .215;
  addWhiteQuoin(front, m, corner, 2.83, h);
  addWhiteQuoin(front, m, -corner, 2.83 - 8 * .405, h);

  // Sashes in raised plaster surrounds: two panes over two, with blinds part drawn. As in the
  // photograph, the left one over the shop has its top sash down and the next its bottom sash up.
  // Richard wants them evenly spaced: equal gaps of wall between them, the corner strip and the pipe.
  const sw = .98, sh = 1.44;
  [-2.75, -.95, .85, 2.65].forEach((x, i) => {
    const blinds = [[[0, .3, sw - .1, .4]], [[0, -.42, sw - .16, .5]], [[0, -.27, sw - .1, .54]], [[0, -.36, sw - .1, .66]]][i];
    const sashes = [{}, { drop: .26 }, { lift: .13 }, {}][i];
    place(createWindow({
      w: sw, h: sh, mats, hasArchLintel: false, blinds, ...sashes,
      bars: sashes.drop || sashes.lift ? [[0, 0, .03, sh / 2 - .1]] : [[0, 0, .03, sh - .1], [0, 0, sw - .1, .055]]
    }), x, 4.15, .015);
    for (const side of [-1, 1]) box(lime, x + side * (sw / 2 + .1), 4.15, .02, .12, sh + .06, .045);
  });

  // House door at the unseen end
  place(createDoor({ w: 1.0, h: 2.1, mats, doorMat: mats.woodGreen, hasStep: false }), -3.22, .26, .03);
  place(createStoneStep(1.24, .3, .5, mats), -3.22, .11, .25);

  // Shopfront, from the edge of the photograph's left-hand window to the party wall
  // Only the window cases stand forward. The cart entrance and its two panels lie close to the wall.
  const out = .3, start = -2.42, shopEnd = 1.03, end = cartBay[1];
  for (const [a, b, depth] of [[start, shopEnd, out], [shopEnd, end, .06]]) {
    const middle = (a + b) / 2, span = b - a;
    box(m.white, middle, 3.05, depth / 2 + .04, span, .05, depth + .12);
    box(m.dark, middle, 2.99, depth / 2 + .03, span, .07, depth + .08);
    box(m.dark, middle, 2.68, depth / 2, span, .58, depth);
    moulding(front, m, middle, 2.986, depth + .074, span);
    if (depth === out) moulding(front, m, middle, 2.419, depth + .019, span);
  }
  // CAMWAL was the brand of the Chemists' Aerated and Mineral Waters Association.
  panel(signBoard(2.5, .22, [['CAMWAL TABLE WATERS', .01, .99, .7, SLAB]]), -1.16, 2.57, out + .002, 2.5, .22);
  box(m.dark, start + .04, 1.2, out / 2, .08, 2.45, out);
  // The panels either side of the cart entrance hang level with each other.
  for (const x of [1.27, corner]) addPharmacyPilaster(front, m, pharmacyPanel(), x);

  for (const [a, b, stocked] of [[start + .08, -1.04, false], [-.94, .98, true]]) {
    const x = (a + b) / 2, width = b - a;
    box(m.dark, x, .42, out / 2, width + .1, .92, out).userData.isSquareCollider = true;
    box(m.white, x, .91, out / 2 + .03, width + .1, .06, out + .08);
    panel(m.interior,x,1.66,.012,width,1.48);
    displayFrame(front,m,x,width,out,.91,2.41);
    for (const side of [-1,1]) box(m.trim,x+side*(width/2-.055),.53,out+.012,.036,.57,.021);
    for (const y of [.252,.815]) box(m.trim,x,y,out+.012,width-.11,.035,.021);
    for (const edge of [a, b]) box(m.dark, edge, 1.66, out / 2, .07, 1.5, out);
    panel(m.glass, x, 1.66, out - .01, width, 1.44);
    if (!stocked) {
      box(m.dark, x, 1.72, out, width, .03, .03);
      for (const y of [.966,1.42]) {
        box(m.trim,x,y,.14,width-.04,.024,.252);
        for(let j=0;j<6;j++) addBottle(front,m,x+(j-2.5)*.19,y+.012,.145,.06,.28+.035*(j%3),m.bottles[j%4]);
      }
      continue;
    }
    for (const dx of [-width / 6, width / 6]) box(m.dark, x + dx, 1.66, out, .025, 1.46, .025);
    for (const y of [.95, 1.42]) box(m.dark, x, y, .16, width - .06, .025, .22);
    // Two round plates at the top corners, showcards, jars and bottles
    for (const dx of [-.72, .72]) {
      place(new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .02, 24), m.brass), x + dx, 2.24, .2).rotation.x = Math.PI / 2;
      place(new THREE.Mesh(new THREE.CircleGeometry(.088,24),m.cards[dx<0?1:4]),x+dx,2.24,.212);
    }
    for (const [i,[dx, y, cw, ch]] of [
      [-.24, 2.29, .42, .1], [.24, 2.29, .42, .1], [-.09, 2.02, .13, .36], [.1, 2.02, .14, .36],
      [-.7, 1.96, .2, .11], [.72, 1.93, .36, .09], [-.36, 1.56, .15, .24], [.62, 1.6, .2, .33], [-.33, 1.96, .18, .1]
    ].entries()) showCard(front,m,[4,1,2,6,3,4,1,3,5][i],x+dx,y,.22,cw,ch);
    for(let j=0;j<7;j++) addBottle(front,m,x-.74+j*.245,1.434,.123,.052,.26+.04*(j%4),m.bottles[(j+1)%4]);

    [[-.7, .13, .3], [-.42, .06, .2], [-.2, .06, .28], [.08, .1, .43], [.32, .06, .25], [.55, .09, .2], [.8, .08, .36]]
      .forEach(([dx, r, height], j) => addBottle(front, m, x + dx, .962, .16, r, height, m.bottles[(j * 3 + 2) % 4]));
  }

  // The dark right-hand bay: boarded, with a ring on it and small notices along the top
  const bx = (cartBay[0] + end) / 2, bw = end - cartBay[0];
  box(m.recess, bx, 1.2, .01, bw, 2.5, .02).userData.isSquareCollider = true;
  const leaf = bw / 2 - .03;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) box(mats.woodDark, bx + side * (.02 + leaf * (i + .5) / 5), 1.06, .03, leaf / 5 - .012, 2.0, .03);
    box(m.trim,bx+side*(bw/2-.046),1.15,.035,.087,2.28,.07);
    for(const y of [.51,1.66]) {
      const hinge = bx+side*(bw/2-.373);
      box(mats.ironDark,hinge,y,.05,.55,.055,.012);
      for(const dx of [-.2,0,.2]) place(new THREE.Mesh(new THREE.SphereGeometry(.013,8,6),mats.ironDark),hinge+dx,y,.056);
    }
  }
  box(m.white, bx, 2.8, .065, bw, .025, .04);
  box(m.dark, bx, 2.24, .03, bw, .32, .06);
  // Two close rows of pale tickets with three larger cards among them
  [
    [-.71, 2.115, .57, .055], [-.22, 2.115, .31, .055], [.08, 2.115, .26, .055], [.4, 2.115, .26, .055], [.675, 2.115, .25, .055], [.93, 2.115, .24, .055],
    [-.53, 2.3, .29, .055], [-.21, 2.3, .27, .055], [.06, 2.29, .23, .055], [.7, 2.3, .12, .055],
    [-.84, 2.235, .28, .16], [.42, 2.235, .28, .16], [.92, 2.235, .25, .14]
  ].forEach(([dx, y, cw, ch], i) => showCard(front, m, [0, 2, 3, 1, 6][i % 5], bx + dx, y, .066, cw, ch));
  place(new THREE.Mesh(new THREE.TorusGeometry(.115, .014, 8, 28), mats.bronzeBell), bx - .8, 1.78, .06);

  // Newspaper boards leaning against the front, in the photograph's positions. Its print
  // cannot be read; Richard takes them for newspaper bills (see newspaperBoards.js).
  for (const [x, width, bill] of [[-.8,.55,0],[-.13,.58,1],[.55,.55,2],[2,.6,3]]) {
    const board = place(new THREE.Group(), x, .647, x > 1 ? .17 : .532);
    board.rotation.x = -.20;
    board.rotation.z = .024*Math.sin(x*5);
    board.add(new THREE.Mesh(new THREE.BoxGeometry(width,.92,.042),mats.woodOak));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width-.043,.87),newsBillMaterial(NEWS_BILLS[bill]));
    face.position.z = .022;
    board.add(face);
  }
  setShadow(g, true, true);
  return g;
}
