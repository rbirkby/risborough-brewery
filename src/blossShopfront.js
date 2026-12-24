import * as THREE from 'three';
import { createStoneStep } from './archHelpers.js';

function paintedPanel(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  paint(c);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: .48, alphaTest: .38 });
}

function fascia(left, right) {
  let lampOffset;
  const material = paintedPanel(2048, 192, c => {
    c.fillStyle = '#191816';
    c.fillRect(0,0,2048,192);
    c.strokeStyle = '#cea065';
    c.lineWidth = 3;
    c.strokeRect(5,6,2038,180);
    c.font = '900 142px sans-serif';
    c.letterSpacing = '9px';
    // Locate the space before & after the lettering is fitted to the board.
    const title = 'BLOSS & SON';
    const width = c.measureText(title).width;
    const gap = (c.measureText('BLOSS').width + c.measureText('BLOSS ').width)/2;
    lampOffset = (gap/width-.5)*Math.min(width,876)/c.canvas.width;
    for (let i=8;i>=0;i--) {
      c.fillStyle = i ? '#996438' : '#fff2cb';
      c.fillText(title,1024-i,101+i,876);
    }
    c.letterSpacing = '0px';
    // The trade lettering follows an S curve. The fine rules cross back on
    // themselves at opposite ends, forming two open, leaf-shaped flourishes.
    c.font = 'italic 58px "Times New Roman", serif';
    c.fillStyle = c.strokeStyle = '#fff1ce';
    c.lineCap = 'round';
    for (const [x,text] of [[300,left],[1748,right]]) {
      c.save();
      c.translate(x,96);
      c.lineWidth = 2.8;
      c.stroke(new Path2D('M-263 -83 C-107 48 85 -146 259 -42 M-259 42 C-85 146 107 -48 263 83'));
      c.lineWidth = 1.9;
      c.stroke(new Path2D('M-254 -52 Q-157 -116 -40 -26 M40 26 Q157 116 254 52'));

      const tracking = 4;
      const widths = Array.from(text, letter => c.measureText(letter).width);
      const scale = (490-tracking*(text.length-1))/widths.reduce((a,b)=>a+b,0);
      let pos = -245;
      for (const [i,letter] of Array.from(text).entries()) {
        const advance = widths[i]*scale;
        const centre = pos+advance/2;
        const phase = centre*Math.PI/245;
        c.save();
        c.translate(centre, -20*Math.sin(phase));
        c.rotate(Math.atan(-20*Math.PI/245*Math.cos(phase)));
        c.scale(scale,1);
        c.fillText(letter,0,0);
        c.restore();
        pos += advance+tracking;
      }
      c.restore();
    }
  });
  return {material,lampOffset};
}

// Local coordinates start at the left edge of the street elevation.
export function addBlossShopfront(wall, site, mats) {
  const { w, turn, left, right } = site.shopFace;
  const front = new THREE.Group();
  const paint = (color,roughness=.7) => new THREE.MeshStandardMaterial({color,roughness});
  const black = paint('#221e1a',.38), trim = paint('#45372c',.42), brass = paint('#b48c50',.35);
  const paintLeather = paint("#703c26",.42);
  const shade = paint('#100f10'), ivory = paint('#f2e6ca'), white = paint('#fff8e9');
  const cloth = [ivory,paint('#6e3940'),paint('#384757'),paint('#96836a'),paint('#69766b'),white];
  const glass = new THREE.MeshStandardMaterial({color:'#a5c1c8',transparent:true,opacity:.085,
    roughness:.12,metalness:.34,depthWrite:false});
  function mesh(geometry,material,x,y,z) {
    const piece = new THREE.Mesh(geometry,material);
    piece.position.set(x,y,z);
    front.add(piece);
    return piece;
  }
  const box = (m,x,y,z,a,b,d) => mesh(new THREE.BoxGeometry(a,b,d),m,x,y,z);
  const panel = (m,x,y,z,a,b) => mesh(new THREE.PlaneGeometry(a,b),m,x,y,z);
  const sphere = new THREE.SphereGeometry(1,16,10);
  function oval(m,x,y,z,a,b,d) {
    const obj = mesh(sphere,m,x,y,z);
    obj.scale.set(a,b,d);
    return obj;
  }

  // Projecting bed course and individual brick dentils below the gutter.
  const brick = mats.sets.brickBrewery;
  const ledge = mats.makeScaledBrick(brick,site.w/2.2,.08/1.9);
  wall.add(box(ledge,site.w/2,5.12,.027,site.w,.08,.065));
  const dentil = new THREE.BoxGeometry(.13,.14,.115);
  const ends = new THREE.InstancedMesh(dentil,mats.makeScaledBrick(brick,.13/2.2,.14/1.9),Math.floor(site.w/.25));
  for (let i=0;i<ends.count;i++) {
    ends.setMatrixAt(i,new THREE.Matrix4().makeTranslation((i+.5)*site.w/ends.count,5.23,.046));
  }
  wall.add(ends);

  // Keep the corbelling on the building. Bring the glazing, thresholds and
  // fascia forward together to the straight line along the back of the footway.
  const depth = .62;
  front.rotation.y = turn;
  front.position.set(-depth*Math.sin(turn),0,left-depth*Math.cos(turn));
  wall.add(front);
  const wedge = new THREE.Shape();
  wedge.moveTo(0,0);
  wedge.lineTo(site.w,0);
  wedge.lineTo(site.w,-right+depth*Math.cos(turn));
  wedge.lineTo(front.position.x,-front.position.z);
  wedge.closePath();
  const extension = new THREE.Mesh(new THREE.ExtrudeGeometry(wedge,{
    depth:3.43,bevelEnabled:false
  }),black);
  extension.rotation.x=-Math.PI/2;
  extension.userData.isSquareCollider=true;
  wall.add(extension);

  const split = .565*w;
  const crest = paintedPanel(512,128,c=>{
    c.strokeStyle='#897354';
    c.lineWidth=6;
    for (let i=0;i<4;i++) {
      for (const angle of [-.49,.49]) {
        c.beginPath();
        c.ellipse(64+i*128,68,29,61,angle,0,2*Math.PI);
        c.stroke();
      }
    }
  });
  crest.map.wrapS = THREE.RepeatWrapping;
  crest.map.repeat.x = Math.round(w/.76);
  crest.side = THREE.DoubleSide;
  panel(crest,w/2,3.58,.54,w-.18,.2);
  box(black,w/2,3.67,.54,w-.16,.017,.021);
  box(shade,w/2,1.46,.025,w-.08,2.91,.045);
  for (const x of [.115,split,w-.115]) {
    box(black,x,1.78,.32,.21,3.54,.65);
    for (const [y,h,d] of [[.29,.42,.71],[.54,.055,.74],[2.71,.09,.7],[3.49,.08,.75]]) {
      box(trim,x,y,d/2,.26,h,d);
    }
    box(trim,x,1.59,.654,.125,1.94,.027);
  }
  // Two separately lettered fascias, each over a recessed entrance.
  const bays = [];
  for (const [a,b,sign] of [
    [.115,split,fascia('DRAPERS, TAILORS,','AND OUTFITTERS')],
    [split,w-.115,fascia('BOOT FACTORS','CLOTHIERS')]
  ]) {
    const x=(a+b)/2, span=b-a;
    box(black,x,3.05,.30,span-.15,.81,.6);
    panel(sign.material,x,3.015,.605,span-.22,.56);
    if (b === split) addBlossLamp(front,x+sign.lampOffset*(span-.22),mats.ironDark);
    for (const [y,h,d,m] of [[2.68,.085,.66,trim],[2.74,.018,.67,brass],
      [3.31,.05,.65,trim],[3.375,.07,.7,black],[3.44,.055,.77,trim]]) {
      box(m,x,y,d/2,span-.15,h,d);
    }
    const step = createStoneStep(1.32,.26,.79,mats);
    step.position.set(x,.15,.4);
    front.add(step);
    box(trim,x,.56,.086,1.16,.56,.06);
    box(glass,x,1.7,.12,1.09,1.7,.012);
    for (const y of [.84,2.31,2.58]) box(black,x,y,.132,1.14,.066,.058);
    oval(brass,x+.43,1.09,.17,.037,.037,.04);
    for (const side of [-1,1]) {
      box(black,x+side*.56,1.46,.12,.08,2.36,.1);
      const bw=span/2-.76, mid=x+side*(.64+bw/2);
      bays.push({mid,bw});
      box(black,mid,.24,.31,bw,.6,.62).userData.isSquareCollider=true;
      box(trim,mid,.52,.333,bw,.06,.67);
      box(trim,mid,.44,.32,bw,.035,.65);
      box(glass,mid,1.59,.577,bw,2.08,.01);
      for (const j of [-1,1]) {
        const edge=mid+j*bw/2;
        box(black,edge,1.57,.577,.063,2.15,.085);
        box(glass,edge,1.59,.309,.01,2.08,.52);
      }
    }
  }

  // Shirts with turned collars, folded stock and price tickets.
  const [{mid:shirts,bw:sw},{mid:lace,bw:lw},{mid:suits},{mid:boots}] = bays;
  for (const y of [1.057,1.567]) box(trim,shirts,y,.238,sw,.022,.285);
  box(trim,shirts+sw/2+.64,1.016,.08,1.05,.022,.066);
  box(brass,suits,2.32,.27,bays[2].bw,.024,.024);
  const collar = new THREE.ConeGeometry(.085,.135,4);
  for (let i=0;i<6;i++) {
    const x=shirts+(i-2.5)*sw/6;
    for (let j=0;j<2;j++) {
      const y=1.31+j*.51;
      box((i+j)%3 ? ivory:white,x,y,.29,.36,.47,.09);
      box(white,x,y,.343,.022,.43,.015);
      mesh(collar,white,x,y+.16,.36).rotation.z=Math.PI;
      box(trim,x+.08,y+.05,.343,.058,.035,.009);
    }
    for (let j=0;j<4+(i*3)%4;j++) {
      box(cloth[(i+j)%6],x,.582+j*.063,.33,.375,.061,.33).rotation.y=.05*Math.sin(i+j);
    }
  }
  const lettering = paintedPanel(512,140,c=>{
    c.fillStyle='#fff5d8';
    c.font='bold 87px Georgia, serif';
    [...'SHIRTS'].forEach((l,i)=>{
      c.save();
      c.translate(256+(i-2.5)*71,58+6*(i-2.5)**2);
      c.rotate((i-2.5)*.16);
      c.fillText(l,0,0);
      c.restore();
    });
  });
  panel(lettering,shirts,2.33,.56,1.04,.29);

  // Scalloped lace and hanging lengths gathered at the waist.
  const net = paintedPanel(256,256,c=>{
    c.fillStyle='#f8ecd0';
    c.fillRect(0,0,256,256);
    c.globalCompositeOperation='destination-out';
    for(let i=0;i<8;i++) for(let j=0;j<8;j++) {
      c.beginPath();
      c.arc(16+32*i,16+32*j,(i+j)%2 ? 6 : 11,0,Math.PI*2);
      c.fill();
    }
  });
  net.map.wrapS=net.map.wrapT=THREE.RepeatWrapping;
  net.map.repeat.set(2,9);
  net.side=THREE.DoubleSide;
  for (let i=0;i<5;i++) {
    const x=lace+(i-2)*lw/5;
    const folds=new THREE.PlaneGeometry(lw/5,1.91,32,24);
    const pos=folds.attributes.position;
    for(let j=0;j<pos.count;j++) {
      const u=pos.getX(j), v=pos.getY(j);
      const gather=Math.exp(-22*(v+.13-.095*Math.sin(i*5))**2);
      pos.setXYZ(j,u*(1-.7*gather)+.046*Math.sin(i*4)*gather,v+.017*Math.cos(53*u),.037*Math.sin(52*u+i));
    }
    folds.computeVertexNormals();
    mesh(folds,i%2 ? ivory:net,x,1.53,.34);
    box(cloth[3],x+.046*Math.sin(i*4),1.4+.095*Math.sin(i*5),.34,lw*.07,.063,.11);
  }
  box(ivory,lace,2.54,.403,lw,.17,.16);
  for(let i=0;i<24;i++) oval(white,lace+lw*((i+.5)/24-.5),2.46,.46,lw/47,.064,.028);

  // Hats behind the entrance glass and jackets on shirt fronts.
  for (let j=0;j<3;j++) {
    const x=shirts+sw/2+.64+(j-1)*.344;
    oval(ivory,x,1.05,.078,.166,.025,.029);
    oval(cloth[j*2],x,1.103,.079,.113,.092,.03);
    box(trim,x,1.083,.109,.214,.022,.008);
  }
  for (let i=0;i<3;i++) {
    const x=suits+(i-1)*.61;
    box(brass,x,2.21,.27,.018,.22,.018);
    box(cloth[i+1],x,1.45,.266,.45,1.19,.14);
    oval(cloth[i+1],x,2.01,.276,.263,.117,.082);
    const shirt = mesh(collar,white,x,1.92,.364);
    shirt.rotation.z = Math.PI;
    shirt.scale.set(1.48,2.67,1);
    box(trim,x,1.938,.434,.039,.218,.02);
    for (const side of [-1,1]) {
      box(cloth[i+1],x+side*.226,1.58,.28,.108,.92,.142).rotation.z=side*.06;
      box(black,x+side*.105,1.86,.382,.054,.456,.027).rotation.z=-side*.42;
    }
    for(let j=0;j<3;j++) oval(brass,x,1.51-j*.135,.348,.014,.014,.01);
  }
  for(let j=0;j<4;j++) {
    const y=.58+j*.46;
    box(trim,boots,y,.29,bays[3].bw,.035,.43);
    for(let i=0;i<4;i++) {
      const x=boots+(i-1.5)*.45, leather=(i+j)%3 ? black:paintLeather;
      oval(shade,x,y+.044,.31,.167,.025,.069);
      oval(leather,x,y+.092,.31,.156,.051,.065);
      const height=.12+.06*((i+j)%4);
      mesh(new THREE.CylinderGeometry(.065,.081,height,12),leather,x+.077,y+.08+height/2,.31);
      for(let k=0;k<3;k++) box(trim,x+.04,y+.125+.025*k,.372,.059,.008,.008);
    }
  }

  // Trace the enamel plate in the reference photograph's 996px coordinates.
  // The top dips between the shoulders and the lower curves meet in a point.
  const scale = .44/626;
  const plate = new THREE.Shape();
  plate.moveTo(0, -377);
  plate.bezierCurveTo(-85,-326, -313,-391, -313,-196);
  plate.lineTo(-313,280);
  plate.bezierCurveTo(-313,364, -242,393, -164,376);
  plate.bezierCurveTo(-48,354, 48,354, 164,376);
  plate.bezierCurveTo(242,393, 313,364, 313,280);
  plate.lineTo(313,-196);
  plate.bezierCurveTo(313,-391, 85,-326, 0,-377);
  plate.closePath();
  for (const offset of [-164,164]) {
    const eye = new THREE.Path();
    eye.absarc(offset,357,9,0,2*Math.PI);
    plate.holes.push(eye);
    mesh(new THREE.TorusGeometry(.032,.003,8,32),mats.ironDark,
      split,2.683,.99-offset*scale);
  }
  const depot = new THREE.TextureLoader().load(new URL('../assets/achille-serre.svg',import.meta.url).href);
  depot.colorSpace = THREE.SRGBColorSpace;
  depot.anisotropy = 8;
  const enamel = new THREE.MeshStandardMaterial({map:depot,roughness:.23});
  const sign = new THREE.ExtrudeGeometry(plate,{depth:8,bevelEnabled:false,curveSegments:24});
  const {position,normal,uv} = sign.attributes;
  for (let i=0;i<position.count;i++) {
    // Reverse the texture coordinates on the back so both approaches read correctly.
    const x = normal.getZ(i)<0 ? -position.getX(i) : position.getX(i);
    uv.setXY(i,(499+x)/996,(486+position.getY(i))/996);
  }
  sign.translate(0,0,-4);
  sign.scale(scale,scale,scale);
  box(black,split,2.72,.93,.04,.045,.62);
  const plaque = mesh(sign,[enamel,paint('#194d30',.25)],split,2.405,.99);
  plaque.rotation.y = Math.PI/2;
  plaque.name = 'Bloss & Son — Achille Serre enamel agency sign';
}

// The lamp projects from the fascia over the first entrance. Heights
// along the turned profiles are relative to the lip of the reflector.
function addBlossLamp(front,x,iron) {
  const lamp = new THREE.Group();
  lamp.name = 'Bloss & Son — entrance lamp';
  lamp.position.set(x,2.715,1.09);
  front.add(lamp);
  const bronze = new THREE.MeshStandardMaterial({color:'#a77d47',metalness:.58,roughness:.32});
  const cream = new THREE.MeshStandardMaterial({color:'#f1e5c9',roughness:.29});
  const opal = new THREE.MeshStandardMaterial({color:'#fffaf0',emissive:'#8c806b',roughness:.21});
  function part(geometry,material) {
    const obj = new THREE.Mesh(geometry,material);
    lamp.add(obj);
    return obj;
  }
  function turn(material,profile) {
    return part(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),40),material);
  }
  function rod(material,points,radius) {
    const path = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    part(new THREE.TubeGeometry(path,24,radius,8),material);
  }
  // Backplate, swan neck and scroll brace over the hood.
  const plate = turn(iron,[[0,0],[.066,0],[.066,.016],[.052,.02],[.046,.033],[.021,.04],[0,.04]]);
  plate.rotation.x = Math.PI/2;
  plate.position.set(0,.175,-.49);
  rod(iron,[[0,.175,-.47],[0,.23,-.38],[0,.286,-.18],[0,.266,-.025],[0,.203,0]],.013);
  rod(bronze,[[0,.226,-.373],[0,.176,-.302],[0,.166,-.224],[0,.212,-.19],
    [0,.238,-.228],[0,.214,-.255],[0,.201,-.236]],.007);

  // Opal pear, retaining straps and a turned lower bowl.
  turn(opal,[[0,-.315],[.054,-.308],[.081,-.264],[.117,-.202],[.14,-.146],
    [.149,-.096],[.149,-.055],[.14,-.022],[.114,0],[0,.003]]);
  for (const side of [-1,1]) {
    rod(bronze,[[side*.142,0,0],[side*.156,-.088,0],[side*.141,-.168,0],
      [side*.092,-.247,0],[side*.057,-.309,0]],.005);
  }
  turn(bronze,[[0,-.495],[.013,-.488],[.018,-.472],[.012,-.46],[.044,-.451],
    [.045,-.439],[.06,-.433],[.076,-.412],[.081,-.388],[.078,-.363],
    [.065,-.344],[.041,-.333],[.042,-.318],[.068,-.311],[.067,-.298],[0,-.295]]);
  turn(cream,[[.077,-.402],[.084,-.397],[.084,-.38],[.077,-.376]]);
  // Broad shallow reflector, pierced gallery and domed ventilator.
  turn(cream,[[0,-.009],[.13,-.012],[.192,-.023],[.19,-.011],[.15,.009],
    [.102,.023],[.102,.032],[0,.032]]);
  turn(bronze,[[.19,-.024],[.196,-.022],[.196,-.015],[.189,-.012]]);
  turn(iron,[[.089,.029],[.089,.088]]);
  turn(cream,[[.088,.022],[.103,.028],[.102,.038],[.089,.041]]);
  const bar = new THREE.BoxGeometry(.009,.045,.012);
  for(let i=0;i<32;i++) {
    const a=i*Math.PI/16;
    const rib=part(bar,bronze);
    rib.position.set(.093*Math.sin(a),.061,.093*Math.cos(a));
    rib.rotation.y=a;
  }
  turn(cream,[[.086,.08],[.104,.082],[.105,.094],[.079,.109],[.077,.139],
    [.092,.146],[.092,.155],[.064,.163],[.064,.176],[.096,.179],[.094,.19],
    [.075,.207],[.048,.218],[0,.223]]);
  turn(bronze,[[.064,.155],[.069,.158],[.069,.179],[.064,.18]]);
}
