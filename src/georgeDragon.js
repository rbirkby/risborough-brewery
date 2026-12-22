import * as THREE from 'three';
import { createBrickBox, createDoor, createGableRoof, createChimneyStack, createWindow,
  createStoneStep, createStoneSill, addIronGutter, createDownpipe, createIvyCluster, createGasLamp, setShadow, attachWindowRecess, RECESSED_WINDOW_ORDER } from './archHelpers.js';
import { roadster } from './kilnYard.js';
import { getTerrainHeight } from './terrainData.js';

// Lettering is painted on the masonry and the projecting inn board. Only
// the legible parts of the two photographs are transcribed.
function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  draw(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, alphaTest: .4, roughness: .85 });
}

function hotelArch() {
  return paint(1024, 512, ctx => {
    ctx.translate(512, 512);
    ctx.strokeStyle = '#efe0c5';
    ctx.lineWidth = 128;
    ctx.beginPath();
    ctx.arc(0, 0, 446, Math.PI, 2 * Math.PI);
    ctx.stroke();
    const letters = 'COMMERCIAL HOTEL';
    ctx.fillStyle = '#38261e';
    ctx.font = 'bold 118px sans-serif';
    for (let i = 0; i < letters.length; i++) {
      ctx.save();
      ctx.rotate(Math.PI * ((i + .5) / letters.length - .5));
      ctx.fillText(letters[i], 0, -441, 79);
      ctx.restore();
    }
  });
}

function innBoard(ctx) {
  // The two large names use condensed block lettering. The small words
  // and brewery line are serifed, with short rules either side of AND.
  const ground = ctx.createLinearGradient(0,0,768,1024);
  ground.addColorStop(0,'#2d2420');
  ground.addColorStop(.52,'#392925');
  ground.addColorStop(1,'#211d1b');
  ctx.fillStyle = ground;
  ctx.fillRect(0,0,768,1024);
  ctx.strokeStyle = '#a99066';
  ctx.lineWidth = 4;
  ctx.strokeRect(40,39,688,946);
  ctx.fillStyle = '#bc9e73';
  for (const x of [111,531]) ctx.fillRect(x,454,126,6);
  for (const x of [80,392]) ctx.fillRect(x,791,296,5);
  ctx.save();
  ctx.translate(384,794);
  ctx.rotate(Math.PI/4);
  ctx.fillRect(-15,-15,30,30);
  ctx.restore();
  for (const [text, font, y, width] of [
    ['The', 'bold 124px Georgia, serif', 114, 240],
    ['GEORGE', '900 222px Arial, sans-serif', 295, 625],
    ['A N D', 'bold 91px Georgia, serif', 458, 239],
    ['DRAGON', '900 222px Arial, sans-serif', 623, 632],
    ['WELLER’S ENTIRE', 'bold 99px Georgia, serif', 889, 634]
  ]) {
    ctx.font = font;
    ctx.fillStyle = '#100e0d';
    ctx.fillText(text,389,y+7,width);
    ctx.fillStyle = '#f0dfbe';
    ctx.fillText(text,384,y,width);
  }
}

export function buildGeorgeDragon(site, mats, createFlowerWindowBox, kerbAngleAt) {
  const { w, d, h, returnW, projection, shopExtension, rotY } = site;
  const root = new THREE.Group();
  root.name = 'George and Dragon, High Street';
  const front = new THREE.Group();
  front.position.z = d / 2;
  root.add(front);
  const left = -w / 2, end = w / 2 - returnW;
  const entry = -3.48, gate = site.cartX;
  const { ironDark: iron, woodDark: oak, whitePaint: white, stone } = mats;
  const gateWood = mats.woodOak.clone();
  gateWood.color.set('#b38b66');
  const shade = new THREE.MeshStandardMaterial({ color: '#191510' });
  const s = Math.sin(rotY), c = Math.cos(rotY);
  const streetPoint = (x,z) => [site.x + x*c + (d/2+z)*s, site.z - x*s + (d/2+z)*c];
  const ground = (x,z) => getTerrainHeight(...streetPoint(x,z));
  const level = ground(0,0);
  const pavement = (x,z) => ground(x,z) - level + .13;

  function place(mesh, x, y, z) {
    mesh.position.set(x,y,z);
    front.add(mesh);
    return mesh;
  }
  function box(mat,x,y,z,width,height,depth) {
    return place(new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),mat),x,y,z);
  }
  function panel(mat,x,y,z,width,height) {
    return place(new THREE.Mesh(new THREE.PlaneGeometry(width,height),mat),x,y,z);
  }
  function curve(points, radius, mat = iron) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    front.add(new THREE.Mesh(new THREE.TubeGeometry(path, 14, radius, 6), mat));
  }

  // Lower tiled neighbour steps out from the slate-roofed inn.
  function range(x, width, height, out, pitch, roofSet) {
    const walls = createBrickBox(width,height,d+out,mats,'brickRed');
    walls.userData.isSquareCollider = true;
    place(walls,x,height/2,(out-d)/2);
    const roof = createGableRoof({width:d+out,length:width,pitchHeight:pitch,
      overhangX:.22,overhangZ:.045,mats,roofSet,gableBrickType:'brickRed'});
    roof.rotation.y = Math.PI/2;
    place(roof,x,height,(out-d)/2);
    return walls;
  }
  const body = range((left+end)/2,end-left,h,0,2.42,'slateTile');
  // The inn drains at the left end of the High Street frontage.
  const gutterY = h-.02, gutterZ = .27;
  const pipeX = left+.15, pipeZ = .08;
  const pipeBase = pavement(pipeX,pipeZ);
  addIronGutter(front,mats,[left-.045,gutterY,gutterZ],[end,gutterY,gutterZ]);
  place(createDownpipe(gutterY-pipeBase,mats,gutterZ-pipeZ),pipeX,pipeBase,pipeZ);

  const shopWidth = returnW + shopExtension;
  range(end+shopWidth/2,shopWidth,5.14,projection,2.55,'clayTile');
  for (const x of [-7.42,-1.05,3.94,8.10,12.04]) {
    place(createChimneyStack({w:.82,d:.62,h:1.75,pots:2,mats}), x, x>end ? 7.20 : 7.28, -d/2);
  }

  // Cut both recesses into one brick face to keep the courses continuous.
  body.geometry.groups = body.geometry.groups.filter(group => group.materialIndex !== 4);
  const facade = new THREE.Shape();
  facade.moveTo(left,0);
  const spring = 2.31, radius = .56;
  facade.lineTo(entry-radius,0);
  facade.lineTo(entry-radius,spring);
  facade.absarc(entry,spring,radius,Math.PI,0,true);
  facade.lineTo(entry+radius,0);
  const half = site.cartWidth/2;
  facade.lineTo(gate-half,0);
  facade.lineTo(gate-half,2.78);
  facade.quadraticCurveTo(gate,3.27,gate+half,2.78);
  facade.lineTo(gate+half,0);
  facade.lineTo(end,0);
  facade.lineTo(end,h);
  facade.lineTo(left,h);
  facade.closePath();
  const face = new THREE.ShapeGeometry(facade,32);
  const {position,uv} = face.attributes;
  for (let i=0; i<position.count; i++) {
    uv.setXY(i,(position.getX(i)-left)/(end-left),position.getY(i)/h);
  }
  front.add(new THREE.Mesh(face,body.material[4]));

  // Shadowed vestibule, fanlight and two bullnosed stone treads.
  box(shade,entry,1.64,-.48,1.28,2.75,.06);
  const soffit = new THREE.CylinderGeometry(radius,radius,.46,32,1,true,Math.PI/2,Math.PI);
  const lining = oak.clone();
  lining.side = THREE.DoubleSide;
  place(new THREE.Mesh(soffit,lining),entry,spring,-.23).rotation.x = Math.PI/2;
  for (const side of [-1,1]) {
    const leaf = box(oak,entry+side*.398,1.35,-.25,.36,1.91,.05);
    leaf.rotation.y = -side*1.02;
  }
  for (const side of [-1,1]) {
    box(oak,entry+side*.58,1.29,-.22,.06,2.58,.46);
    box(oak,entry+side*.50,1.37,-.366,.055,1.96,.08);
  }
  box(oak,entry,spring,-.37,1.05,.055,.075);
  for (const [r,z,mat] of [[.565,.008,oak],[.51,-.37,white]]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(r,.027,6,32,Math.PI),mat);
    place(arch,entry,spring,z);
  }
  for (const angle of [-.75,0,.75]) {
    box(white,entry-.25*Math.sin(angle),spring+.25*Math.cos(angle),-.38,.024,.5,.025).rotation.z=angle;
  }
  const base = pavement(entry,.4);
  for (let i=0; i<2; i++) {
    const depth = .72-i*.31, top = base+.165*(i+1);
    place(createStoneStep(1.54-i*.17,.255,depth+.5,mats),entry,top-.14,(depth-.5)/2);
    box(mats.creamRender,entry,top-.023,(depth-.5)/2,1.61-i*.17,.046,depth+.55);
  }
  panel(hotelArch(),entry,spring+.425,.025,1.70,.85);
  const notices = [
    [entry-1.24,1.57,1.02,.84,['DINNERS','LUNCHEONS','AND TEAS']],
    [entry+1.24,1.57,1.02,.84,['MOTOR GARAGE','AND','STABLING']],
    [.76,1.56,.95,.22,['GOOD STABLING']]
  ];
  for (const [x,y,width,height,lines] of notices) {
    const mat = paint(512,lines.length===1?112:420,ctx=>{
      const height = ctx.canvas.height;
      ctx.fillStyle = '#eee2c8';
      ctx.beginPath();
      ctx.roundRect(0,0,512,height,lines.length===1?4:54);
      ctx.fill();
      ctx.fillStyle = '#291f19';
      ctx.font = 'bold 75px Georgia, serif';
      lines.forEach((line,i)=>ctx.fillText(line,256,(i+.5)*height/lines.length,468));
    });
    panel(mat,x,y,.017,width,height);
  }
  box(oak,entry+.647,1.54,.05,.171,.39,.10);
  box(white,entry+.647,1.54,.105,.143,.314,.014);

  // Paired full-height boarded cart doors set back behind brick reveals.
  box(shade,gate,1.68,-.63,2.92,3.36,.08);
  box(stone,gate,.10,-.29,site.cartWidth,.16,.64);
  for (const side of [-1,1]) {
    const x = gate+side*half/2;
    box(body.material[0],gate+side*(half+.08),1.42,-.32,.16,2.84,.634);
    for (let i=0; i<9; i++) {
      const offset = (i+.5)*half/9;
      const top = 3.03-.25*(offset/half)**2;
      box(gateWood,gate+side*offset,top/2,-.445,half/9-.01,top,.11);
    }
    for (const y of [.58,2.37]) box(iron,x+side*.18,y,-.374,.97,.061,.028);
    box(iron,gate+side*.135,1.33,-.35,.05,.20,.07);
  }
  for (let i=0; i<24; i++) {
    const x = (i-11.5)*half/12;
    box(oak,gate+x,3.064-.245*(x/half)**2,-.21,half/12+.002,.10,.45).rotation.z=-.25*x;
  }
  curve([[gate-half,2.78,0],[gate,3.025,0],[gate+half,2.78,0]],.052,oak);
  for (let i=-12;i<=12;i++) {
    const x = i*.114;
    box(mats.terracotta,gate+x,3.162-.25*(x/half)**2,.027,.108,.21,.064).rotation.z=-.26*x;
  }

  // Pleated half-curtains sit behind the glass and the white glazing bars.
  const lace = paint(512,192,ctx=>{
    for (let i=0;i<512;i++) {
      const light = 71 + 12*Math.sin(i*.17) + 5*Math.sin(i*.35);
      ctx.fillStyle = 'hsl(40, 24%, '+light+'%)';
      ctx.fillRect(i,0,1,192);
    }
    ctx.fillStyle = '#f4edde';
    ctx.fillRect(0,0,512,9);
    for (let i=0;i<512;i+=16) for (let j=16;j<192;j+=16) {
      ctx.fillRect(i,j,4,4);
      ctx.fillRect(i+8,j+8,4,4);
    }
  });
  const pane = mats.windowGlassPlain.clone();
  pane.opacity = .34;
  pane.emissiveIntensity = .045;
  // Recessed sashes (7.5 cm inset behind brick face) with dark outer wooden cases, round head over entrance & proud stone sills.
  const rec = (mesh) => { mesh.renderOrder = RECESSED_WINDOW_ORDER; return mesh; };
  for (const x of [-6.47,entry,-.50,gate]) {
    for (const y of [1.68,4.08]) {
      if (y<2 && (x===gate || x===entry)) continue;
      const arched = x===entry;
      const width = arched ? .87 : 1.24;
      const height = arched ? 1.18 : y<2 ? 1.58 : 1.49;
      const cy = arched ? 4.13 : y;
      const outerW = width + .10;
      const outerH = height + .10;
      const seatFrame = attachWindowRecess(front, {
        w: outerW,
        h: arched ? height + .04 : outerH,
        x,
        y: cy,
        arched,
        backingMat: shade,
        apertureZ: .002,
        markBacking: false
      });
      // Recessed dark oak outer casing
      const caseT = .052;
      for (const side of [-1,1]) {
        rec(box(oak, x + side * (outerW / 2 - caseT / 2), cy, -.028, caseT, outerH, .016));
      }
      rec(box(oak, x, cy - outerH / 2 + caseT / 2, -.028, outerW, caseT, .016));
      if (!arched) rec(box(oak, x, cy + outerH / 2 - caseT / 2, -.028, outerW, caseT, .016));
      if (y < 2) rec(panel(lace, x, cy - height * .32, -.058, width - .08, height * .31));
      panel(pane, x, cy, -.048, width, height);
      for (const side of [-1,1]) {
        rec(box(white, x + side * width / 2, cy, -.034, .043, height, .014));
        rec(box(white, x, cy + side * height / 2, -.034, width + .04, .046, .014));
      }
      const cols = arched ? 2 : 4;
      for (let i=1;i<cols;i++) rec(box(white, x + width * (i / cols - .5), cy, -.038, .022, height, .012));
      for (const offset of [-.20,.065,.285]) {
        rec(box(white, x, cy + offset * height, -.036, width, offset < 0 ? .046 : .022, .014));
      }
      if (arched) panelTop(x, cy + height / 2, width / 2);
      seatFrame();
      // Deep weathered stone window cill extending back beneath the recessed sash frame
      place(createStoneSill(width + .22, .10, .26, mats), x, cy - height / 2 - .048, -.015);
      if (y>2) {
        const planter = createFlowerWindowBox({
          w:width+.13, h:.145, d:.205, mats, boxMat:oak, palette:'hotel',
          seed: 436 + Math.round(x*100)
        });
        place(planter,x,cy-height/2-.01,.16);
      }
    }
  }
  function panelTop(x,y,r) {
    place(new THREE.Mesh(new THREE.CircleGeometry(r,32,0,Math.PI),pane),x,y,-.048);
    rec(place(new THREE.Mesh(new THREE.TorusGeometry(r,.026,6,28,Math.PI),oak),x,y,-.032));
    for (const angle of [-.69,0,.69]) {
      rec(box(white,x-r/2*Math.sin(angle),y+r/2*Math.cos(angle),-.038,.022,r,.012)).rotation.z=angle;
    }
  }
  // Narrow windows on the exposed gable return look back towards the inn.
  const gable = new THREE.Group();
  gable.rotation.y = -Math.PI/2;
  place(gable,end,0,projection/2);
  for (const [y,height] of [[1.58,.91],[3.54,1.28]]) {
    const sash = createWindow({w:.68,h:height,style:'sash',mats,hasArchLintel:false});
    sash.position.set(0,y,.02);
    gable.add(sash);
  }
  // The reverse view along High Street shows a single upper sash, then
  // a pair, over two deep glazed bays with a narrow entry between them.
  const seam = end+returnW;
  const trim = new THREE.MeshStandardMaterial({color:'#382d24',roughness:.79});
  const blind = new THREE.MeshStandardMaterial({color:'#cdc3a9',roughness:.94});
  const back = projection;
  for (const x of [end+2.25,seam+1.58,seam+3.04]) {
    const cy=4.04;
    const fw = 1.14, fh = 1.89, ft = .065;
    const seatFrame = attachWindowRecess(front, {
      w: fw,
      h: fh,
      x,
      y: cy,
      backingMat: blind,
      apertureZ: back + .002,
      markBacking: false
    });
    // Recessed dark timber outer frame
    for (const side of [-1, 1]) {
      rec(box(trim, x + side * (fw / 2 - ft / 2), cy, back - .028, ft, fh, .016));
      rec(box(trim, x, cy + side * (fh / 2 - ft / 2), back - .028, fw, ft, .016));
    }
    panel(pane, x, cy, back - .048, 1.01, 1.73);
    for (const dx of [-.17,.17]) rec(box(white, x + dx, cy, back - .036, .015, 1.73, .012));
    for (const dy of [-.55,-.27,0,.31,.59]) {
      rec(box(dy === 0 ? trim : white, x, cy + dy, back - .035, 1.04, dy === 0 ? .044 : .016, .014));
    }
    seatFrame();
    place(createStoneSill(1.25, .085, .26, mats), x, cy - .985, back - .015);
  }
  addIronGutter(front,mats,[end,5.12,back+.27],[end+shopWidth,5.12,back+.27]);
  place(createDownpipe(5.12,mats,.19),seam,0,back+.08);
  for (const x of [end+.64,seam+.44]) {
    const step = pavement(x,back+.32)+.145;
    place(createDoor({w:.82,h:2.43-step,mats,doorMat:oak,hasStep:false}),x,step,back+.018);
    place(createStoneStep(1.08,.226,.60,mats),x,step-.113,back+.28);
  }
  const bayGlass = pane.clone();
  bayGlass.opacity = .46;
  for (const [x,bw] of [[end+2.39,2.32],[seam+2.58,3.05]]) {
    const depth=.69, outer=back+depth;
    const bottom=1.01, top=2.55;
    const plinth = createBrickBox(bw,bottom,depth,mats,'brickRed');
    plinth.userData.isSquareCollider = true;
    place(plinth,x,bottom/2,back+depth/2);
    box(shade,x,1.78,back+.025,bw,1.54,.05);
    box(stone,x,bottom,back+.36,bw+.135,.096,.81);
    box(oak,x,top,back+.36,bw+.10,.10,.79);
    box(trim,x,2.685,back+.36,bw+.13,.21,.79);
    box(mats.creamRender,x,2.685,outer+.067,bw+.05,.145,.021);
    box(oak,x,2.826,back+.37,bw+.26,.065,.92).rotation.x=.095;
    for (const side of [-1,1]) {
      const edge=x+side*bw/2;
      box(trim,edge,1.78,outer,.075,1.52,.076);
      box(trim,edge,1.78,back+.052,.075,1.52,.09);
      box(trim,edge,2.01,back+.35,.047,.05,depth);
      panel(bayGlass,edge,1.78,back+.35,depth,1.49).rotation.y=side*Math.PI/2;
    }
    panel(bayGlass,x,1.78,outer,bw,1.49);
    box(trim,x,2.01,outer,bw,.049,.05);
    box(trim,x,1.76,back+.32,bw,.032,.57);
    for (let i=1;i<6;i++) {
      box(trim,x-bw/2+i*bw/6,1.78,outer,.033,1.49,.047);
    }
    // A few pale boxes behind the glass, with no conjectural shop lettering.
    for (let i=0;i<4;i++) {
      const stockX=x+bw*(i-1.5)*.21;
      const height=.11+.035*((i+1)%3);
      box(i%2?blind:mats.creamRender,stockX,1.78+height/2,back+.33,.25,height,.23);
      box(oak,stockX,1.78+height,back+.33,.26,.014,.24);
    }
  }

  // Half-barrel planters on raised feet, flanking trained climbing vines.
  const ivy = [];
  for (const side of [-1,1]) {
    const x = entry+side*3.13;
    const y = pavement(x,.42);
    box(oak,x,y+.15,.42,.18,.38,.18);
    place(new THREE.Mesh(new THREE.CylinderGeometry(.31,.26,.38,20),mats.woodOak),x,y+.48,.42);
    for (const i of [-1,0,1]) {
      place(new THREE.Mesh(new THREE.CylinderGeometry(.299+.017*i,.295+.017*i,.032,20),iron),x,y+.48+.13*i,.42);
    }
    place(new THREE.Mesh(new THREE.CylinderGeometry(.29,.29,.03,20),shade),x,y+.674,.42);
    for (let i=0;i<7;i++) {
      const t=i*2.4;
      const tip=[x+.20*Math.sin(t),y+.89+.14*Math.cos(t*3),.42+.16*Math.cos(t)];
      curve([[x,y+.68,.42],[x+.04*Math.sin(t),y+.78,.42],tip],.009,oak);
      ivy.push([...tip,.53]);
    }
    const stem = entry+side*1.95;
    for (let i=-5;i<=5;i++) {
      const drift=i*.112;
      curve([[stem,y,.14],[stem+.075*Math.sin(i),.89,.13],[stem+.16*Math.sin(i*7),1.95,.12],
        [stem+drift*.64,2.72,.106],[stem+drift,3.27+.24*Math.sin(i),.12],
        [stem+drift+.17*Math.cos(i),4.09+.41*Math.cos(i*3),.115]],i===0?.033:.013,oak);
    }
    for (let i=0;i<9;i++) ivy.push([stem+Math.sin(i*8)*.37,3.12+i*.14,.17,.92]);
  }
  for (let i=0;i<21;i++) {
    ivy.push([left+.65+.05*Math.sin(i),.47+i*.223,.17,.90]);
    if (i<10) ivy.push([left+.78+.07*Math.cos(i),.6+i*.45,.16,1.05]);
    if (i<12) ivy.push([.52+.10*Math.cos(i),2.1+i*.23,.16,.89]);
    if (i<10) {
      ivy.push([end+.18,2.34+i*.20,projection+.13,.92]);
      ivy.push([end+.52+i*.06,4.57-.08*i,projection+.13,1.11]);
    }
    if (i<7) ivy.push([left+.7+i*.24,2.88,.17,1.06]);
  }
  front.add(createIvyCluster(ivy,mats,.245,436));

  // The square post stands on the footway, clear of the carriage opening.
  const postX=.53, postZ=2.45;
  const post = box(white,postX,1.57,postZ,.186,3.34,.186);
  post.userData.isSquareCollider=true;
  box(iron,postX,3.20,postZ,.246,.13,.246);
  const board = paint(768,1024,innBoard);
  box([board,board,oak,oak,oak,oak],postX,3.95,postZ,.102,1.39,1.045);
  for (const side of [-1,1]) {
    box(oak,postX,3.95,postZ+side*.512,.134,1.40,.047);
    box(oak,postX,3.95+side*.686,postZ,.134,.043,1.08);
    box(iron,postX,4.704,postZ+side*.45,.033,.12,.036);
  }
  for (const y of [3.24,4.76]) box(iron,postX,y,postZ,.145,.044,1.15);
  for (const z of [postZ-.51,postZ+.51]) {
    curve([[postX,2.93,postZ],[postX,3.18,z],[postX,3.29,z]],.022);
    place(new THREE.Mesh(new THREE.SphereGeometry(.048,10,6),iron),postX,4.81,z);
  }
  // The photograph shows three lines, but the text is indistinct. Use
  // the 1903 directory proprietor and a reconstructed licensing formula.
  const licence = paint(1024,224,ctx=>{
    ctx.fillStyle = '#271e17';
    ctx.fillRect(0,0,1024,224);
    ctx.fillStyle = '#f2e7cd';
    ctx.font = 'bold 79px Georgia, serif';
    ctx.fillText('HERBERT ROBERT BUTTON',512,51,964);
    ctx.font = 'bold 55px Georgia, serif';
    ctx.fillText('LICENSED TO SELL BEER, WINES AND SPIRITS',512,121,964);
    ctx.fillText('TO BE CONSUMED ON THE PREMISES',512,182,964);
  });
  box(oak,entry,3.298,.036,1.04,.24,.072);
  panel(licence,entry,3.298,.075,1,.218).name = 'George and Dragon licence notice';
  // The entrance lamp projects straight into the street. Its wrought iron
  // scrolls all lie in the vertical plane perpendicular to the brickwork.
  box(iron,entry,3.032,.062,.105,.277,.105);
  function scroll(points, radius) {
    const path = new THREE.CatmullRomCurve3(points.map(([z,y]) => new THREE.Vector3(entry,y,z)));
    const tube = new THREE.TubeGeometry(path,points.length*5,radius,8);
    front.add(new THREE.Mesh(tube,iron));
  }
  scroll([[.10,3.105],[.48,3.105],[.52,3.085],[.51,3.05],[.477,3.05],[.474,3.072]],.013);
  scroll([[.93,2.898],[.82,2.944],[.69,3.135],[.595,3.203],[.49,3.198],
    [.43,3.13],[.44,3.047],[.506,3.01],[.574,3.047],[.618,3.046],[.628,3.008],[.6,2.997],[.593,3.019]],.011);
  scroll([[.11,2.962],[.21,3.02],[.33,3.048],[.49,3.009],[.70,2.92],[.91,2.887]],.012);
  scroll([[.505,3.01],[.432,2.98],[.39,2.935],[.34,2.94],[.331,2.977],[.365,2.986],[.37,2.964]],.009);
  scroll([[.106,2.925],[.235,2.77],[.51,2.623],[.743,2.573],[.982,2.573]],.009);
  for (const [z,y] of [[.11,3.105],[.11,2.935],[.49,3.009],[.818,2.928]]) {
    place(new THREE.Mesh(new THREE.SphereGeometry(.023,10,8),iron),entry,y,z);
  }

  // The ink is separate from the shared gaslight material so only the
  // opal glass brightens at dusk. Each pane reads from the outside.
  const ink = paint(512,640,ctx=>{
    ctx.fillStyle = '#241b14';
    for (const [word,y,size] of [['GEORGE',135,135],['AND',273,90],['DRAGON',397,134],['HOTEL',530,122]]) {
      ctx.font = '900 '+size+'px Georgia, serif';
      ctx.fillText(word,256,y,442);
    }
  });
  const lantern = new THREE.Group();
  lantern.name = 'George and Dragon Hotel — entrance lantern';
  place(lantern,entry,2.735,1.055);
  const glass = new THREE.PlaneGeometry(1,.31,1,12);
  const pos = glass.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const half = .133 + pos.getY(i)*.20;
    pos.setXYZ(i,pos.getX(i)*2*half,pos.getY(i),half);
  }
  glass.computeVertexNormals();
  for (let i=0;i<4;i++) {
    const face = new THREE.Group();
    face.rotation.y = i*Math.PI/2;
    lantern.add(face);
    const letters = new THREE.Mesh(glass,ink);
    letters.position.z = .001;
    face.add(new THREE.Mesh(glass,mats.lampGlowMat),letters);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(.016,.33,.016),iron);
    rib.position.set(.133,0,.133);
    rib.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(.2,1,.2).normalize());
    face.add(rib);
  }
  function cap(y,top,bottom,height,mat=iron) {
    const section = new THREE.Mesh(new THREE.CylinderGeometry(top*Math.SQRT2,bottom*Math.SQRT2,height,4),mat);
    section.rotation.y = Math.PI/4;
    section.position.y = y;
    lantern.add(section);
  }
  cap(-.164,.118,.105,.025);
  cap(.163,.19,.173,.024);
  cap(.25,.049,.186,.15,new THREE.MeshStandardMaterial({color:'#978678',metalness:.53,roughness:.56}));
  cap(.332,.05,.055,.014);
  lantern.add(new THREE.PointLight('#ffaa44',.4,15,1.8));
  lantern.traverse(part => { part.userData.skipShadow = true; });
  // The inn rotates the whole lamp, so express the kerb direction locally.
  const lampX = -7.27, lampZ = 3.24;
  const ladderRestY = kerbAngleAt(...streetPoint(lampX, lampZ)) - rotY;
  const lamp = createGasLamp(mats, { ladderRestY });
  lamp.group.scale.setScalar(.88);
  place(lamp.group,lampX,pavement(lampX,lampZ),lampZ);
  const bike = roadster(mats);
  bike.rotation.y = -Math.PI/2;
  place(bike,end-.40,pavement(end-.40,projection*.70),projection*.70);
  bike.rotateX(-.14);
  setShadow(root,true,true);
  return root;
}
