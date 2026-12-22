import * as THREE from 'three';
import {
  createBrickBox, createGableRoof, createChimneyStack, createWindow,
  createStoneStep, createDoor, createGasLamp, createDownpipe, addIronGutter,
  createIvyCluster, setShadow, RECESSED_WINDOW_ORDER
} from './archHelpers.js';
import { getTerrainHeight } from './terrainData.js';

// Work rightwards from the left party wall, with the street face at z = 0.
function frontage(site, mats, name) {
  const root = new THREE.Group(), front = new THREE.Group();
  root.name = name;
  front.position.set(-site.w/2,0,site.d/2);
  root.add(front);
  const c = Math.cos(site.rotY), s = Math.sin(site.rotY);
  const level = (x,z) => getTerrainHeight(site.x+(x-site.w/2)*c+(z+site.d/2)*s,
    site.z-(x-site.w/2)*s+(z+site.d/2)*c);
  const base = level(site.w/2,0);
  const pavement = x => level(x,.2)-base+.17;
  function place(obj,x,y,z) {
    obj.position.set(x,y,z);
    front.add(obj);
    return obj;
  }
  const box = (mat,x,y,z,w,h,d) => place(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat),x,y,z);
  function wall(a,b,h,finish,bottom=0) {
    const body = place(createBrickBox(b-a,h-bottom,site.d,mats,finish),(a+b)/2,(h+bottom)/2,-site.d/2);
    if (finish === 'brickSilverGrey') {
      // Weathered grey headers, with the warm red surrounds left distinct.
      body.material = body.material.map(mat => {
        const aged = mat.clone();
        aged.color.set('#b8aea2');
        return aged;
      });
    }
    body.userData.isSquareCollider = bottom === 0;
  }
  function pipe(x,h) {
    const foot = pavement(x);
    place(createDownpipe(h-foot,mats,.18),x,foot,.08);
  }
  function windowAt(x,y,w,h,lights,curtains=false) {
    return place(createWindow({w,h,mats,lights,hasArchLintel:false,hasCurtains:curtains}),x,y,.02);
  }
  function wire(points,r,mat=mats.ironDark) {
    const line = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    front.add(new THREE.Mesh(new THREE.TubeGeometry(line,points.length*4,r,7),mat));
  }
  return {root,front,place,box,wall,pipe,windowAt,pavement,wire,level,base};
}

// Painted boards in the period photograph. The indistinct notices have
// weathered traces of paint rather than invented advertising copy.
function paintedBoard(w,h,lines,arched=false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round(512*h/w);
  const ctx = canvas.getContext('2d'), H = canvas.height;
  ctx.fillStyle = '#ded0aa';
  ctx.strokeStyle = '#342921';
  ctx.lineWidth = arched ? 32 : 5;
  ctx.beginPath();
  if (arched) ctx.arc(256,256,244,Math.PI,2*Math.PI);
  else { ctx.moveTo(0,62); ctx.lineTo(65,0); ctx.lineTo(447,0); ctx.lineTo(512,62); }
  ctx.lineTo(arched?500:512,H-8);
  ctx.lineTo(arched?12:0,H-8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.clip();
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillStyle='#372a22';
  for (const [text,y,size] of lines) {
    ctx.font='bold '+size+'px Georgia';
    ctx.fillText(text,256,y*H,446);
  }
  if (arched) {
    ctx.fillRect(0,H*.845,512,H*.16);
    ctx.fillStyle='#93743c';
    for (const a of [-.64,.64]) {
      ctx.save();
      ctx.translate(256,H*.16);
      ctx.rotate(a);
      ctx.strokeStyle='#77592c';
      ctx.lineWidth=12;
      ctx.beginPath();
      ctx.arc(0,-54,19,0,Math.PI*2);
      ctx.stroke();
      ctx.fillRect(-6,-36,12,107);
      ctx.fillRect(0,42,24,12);
      ctx.fillRect(0,60,21,11);
      ctx.restore();
    }
  }
  if (!lines.length) {
    ctx.fillStyle='rgba(83,49,31,.24)';
    const rows = h>w ? 5 : 2;
    for (let i=0;i<rows;i++) for (let j=0;j<13;j++) {
      const x = 53+j*32, y = H*(.14+.78*i/rows);
      ctx.fillRect(x,y,7,H*.48/rows);
      ctx.fillRect(x,y+(j%3)*4,12+12*Math.sin(i+j),H*.14/rows);
    }
  }
  for (let i=0;i<5000;i++) {
    ctx.fillStyle=i%2?'rgba(93,56,31,.09)':'rgba(247,224,175,.17)';
    ctx.fillRect((i*157.33)%512,(i*353.4)%H,3,6);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w,h),
    new THREE.MeshStandardMaterial({map,alphaTest:.5,roughness:.88}));
}

export function buildCrossKeys(site,mats) {
  const {root,front,place,box,wall,pipe,windowAt,pavement,wire,level,base} =
    frontage(site,mats,'Cross Keys Hotel');
  const {w,d} = site, h = 5.7, wingH = 6.32;
  const iron = mats.ironDark, oak = mats.woodDark;
  const [gateL,gateR] = site.passage, gateH = 3.08;
  const wing = 14.24, wingX = (wing+w)/2;
  wall(0,gateL,h,'brickSilverGrey');
  wall(gateL,gateR,h,'brickSilverGrey',gateH);
  wall(gateR,wing,h,'brickSilverGrey');
  wall(wing,w,wingH,'brickSilverGrey');
  // Full party gable beside West’s. Both ranges meet at the same ridge.
  const peak = h+2.77, overhang = .22;
  const main = createGableRoof({width:d,length:wing,pitchHeight:peak-h,
    overhangX:overhang,overhangZ:.015,mats,gableBrickType:'brickSilverGrey'});
  place(main,wing/2,h,-d/2).rotation.y = Math.PI/2;
  place(createChimneyStack({w:.86,d:.72,h:1.18,pots:2,mats}),.48,peak,-d/2);

  // The raised right range has a half-hip. Clip only the upper half of
  // the end wall and carry both long slopes down to the outer corners.
  const half = d/2+overhang, rise = peak-wingH, cut = rise/2;
  const endX = w+.12, ridgeEnd = endX-1.48, startX = wing-.025;
  const roof = new THREE.Group();
  place(roof,0,wingH,-d/2);
  const brick = mats.makeScaledBrick(mats.sets.brickSilverGrey,.45,.45).clone();
  for (const part of main.children) {
    if (part.geometry?.type === 'ExtrudeGeometry') part.material = brick;
  }
  brick.color.set('#b8aea2');
  const side = d/2, shoulder = rise*(1-side/half);
  const gableProfile = new THREE.Shape([
    [-side,0],[side,0],[side,shoulder],[half/2,cut],[-half/2,cut],[-side,shoulder]
  ].map(([x,y])=>new THREE.Vector2(x,y)));
  const endWall = new THREE.ExtrudeGeometry(gableProfile,{depth:w-wing,bevelEnabled:false});
  endWall.rotateY(Math.PI/2);
  endWall.translate(wing,0,0);
  roof.add(new THREE.Mesh(endWall,brick));
  // Close the small triangular cheek where the eaves step up.
  const cheek = new THREE.ShapeGeometry(new THREE.Shape([
    new THREE.Vector2(-half/2,cut),new THREE.Vector2(0,rise),new THREE.Vector2(half/2,cut)
  ]));
  cheek.rotateY(-Math.PI/2);
  cheek.translate(wing,0,0);
  roof.add(new THREE.Mesh(cheek,brick));
  const tiles = mats.makeTiledMat(mats.sets.clayTile,1,1,.84,.011);

  const slope = Math.hypot(half,rise);
  function panel(points,hip=false) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(points.flatMap(([x,y,z])=>
      hip ? [z/2.2,(y-cut)/cut*Math.hypot(endX-ridgeEnd,cut)/2]
          : [(x-startX)/2.2,y/rise*slope/2]),2));
    geo.setIndex(hip ? [0,1,2] : [0,1,2,0,2,3,0,3,4]);
    geo.computeVertexNormals();
    roof.add(new THREE.Mesh(geo,tiles));
  }
  const apex = [ridgeEnd,rise,0], left = [startX,rise,0];
  const near = [endX,cut,half/2], far = [endX,cut,-half/2];
  panel([[startX,0,half],[endX,0,half],near,apex,left]);
  panel([[startX,0,-half],left,apex,far,[endX,0,-half]]);
  panel([near,far,apex],true);
  for(const point of [left,near,far]) {
    const line = new THREE.LineCurve3(new THREE.Vector3(...point),new THREE.Vector3(...apex));
    roof.add(new THREE.Mesh(new THREE.TubeGeometry(line,1,.078,8),mats.terracotta));
  }
  for (const [a,b,y] of [[0,wing,h],[wing,w,wingH]]) {
    for (const z of [.26,-d-.26]) addIronGutter(front,mats,[a,y-.04,z],[b,y-.04,z]);
  }
  pipe(4.52,h-.04);
  pipe(wing-.035,h-.04);
  pipe(w-.14,wingH-.04);

  // Shallow gauged red arches and red jambs against the vitrified headers.
  const reds = ['#9d4931','#b05a40','#8d422f','#ab5131'].map(color=>
    new THREE.MeshStandardMaterial({color,roughness:.94}));
  function arch(x,y,width) {
    const n = 2*Math.ceil(width/.155)+1, span = width+.26;
    const rise = Math.min(.088,width*.049);
    for(let i=0;i<n;i++) {
      const u = (2*i+1)/n-1;
      const brick = box(reds[(i*7+Math.floor(x))%4],x+span*u/2,y+.102+rise*(1-u*u),
        .008,span/n-.004,.208,.036);
      brick.rotation.z = -Math.atan(4*rise*u/span);
    }
  }
  // The hotel lights use real lead strips instead of the printed sash grid.
  const glazing = mats.windowGlassPlain.clone();
  glazing.emissiveIntensity = .025;
  const lace = new THREE.MeshStandardMaterial({color:'#ede4ca',roughness:.95});
  function light(x,y,width,height,lights,curtains=false) {
    const win = windowAt(x,y,width,height,lights,curtains);
    // A slim lead bar divides each light. The lower windows have
    // short cream curtains behind the glass, drawn to the sides.
    const pane = win.children.find(part=>part.material===mats.windowGlassSash);
    pane.material = glazing;
    function detail(mat,px,py,pz,w,h) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w,h,.012),mat);
      part.position.set(px,py,pz);
      part.renderOrder = RECESSED_WINDOW_ORDER;
      win.add(part);
    }
    for(let i=0;i<lights;i++) {
      const cx = width*((i+.5)/lights-.5);
      detail(iron,cx,0,-.104,.015,height-.13);
      if(y<3 && (i===0 || i===lights-1)) {
        for(let j=0;j<12;j++) {
          detail(lace,cx+(j-5.5)*width/(lights*12),-height*.19,-.147+.008*(j%2),
            width/(lights*12)+.003,height*.53+.013*Math.sin(j));
        }
      }
    }
    const rows = height>1.8 ? 4 : 3;
    for (let j=1;j<rows;j++) {
      detail(iron,0,(j/rows-.5)*height,-.105,width-.13,.016);
    }
    for(const side of [-1,1]) {
      place(createBrickBox(.142,height,.032,mats,'brickWarm'),x+side*(width/2+.071),y,-.01);
    }
    arch(x,y+height/2,width);
  }
  for(const x of [1.99,5.59,9.18,12.68]) light(x,4.48,2.04,1.39,3);
  const upperWingWindowWidth = 1.18;
  light(wingX,4.94,upperWingWindowWidth,1.94,2,true);
  light(wingX,1.99,1.68,2.05,3,true);
  light(3.55,1.74,1.48,1.64,2,true);
  light(8.34,1.74,2.21,1.64,3,true);
  const doorY = pavement(1.94)+.08;
  place(createDoor({w:1.04,h:2.54-doorY,mats,doorMat:oak,hasStep:false,hasHeadFrame:false}),1.94,doorY,.022);
  place(createStoneStep(1.32,.16,.4,mats),1.94,doorY-.08,.19);
  arch(1.94,2.57,1.18);

  // The earlier photograph shows a clear passage under the fourth window.
  const mid = (gateL+gateR)/2, span = gateR-gateL;
  box(oak,mid,gateH+.027,.056,span+.21,.21,.19);
  box(oak,mid,gateH,-d/2,span,.1,d);
  for(const x of [gateL,gateR]) {
    box(oak,x,gateH/2,.024,.105,gateH,.15);
    place(createBrickBox(.27,.56,.32,mats,'brickWarm'),x,.41,.06);
    box(mats.stone,x,.70,.06,.29,.075,.34);
  }
  const drive = mats.makeTiledMat(mats.sets.cobble,1.3,4,.9,.045);
  const start = pavement(mid), end = level(mid,-d)-base+.09;
  const floor = box(drive,mid,(start+end)/2-.06,-d/2,span,.12,d+.12);
  floor.rotation.x = Math.atan2(end-start,d);
  for(let i=0;i<5;i++) box(oak,mid,gateH-.09,-.54-i*1.79,span,.17,.15);
  const lamp = createGasLamp(mats,{isWallBracket:true,paneText:['CROSS','KEYS','HOTEL']});
  place(lamp.group,mid,2.94,.06);
  place(paintedBoard(1.19,2.13,[['FAMILY',.13,86],['AND',.29,51],['COMMERCIAL',.46,76],
    ['HOTEL',.65,92],['GARAGE',.85,89]]),10.62,1.81,.022);
  place(paintedBoard(.99,2.04,[]),14.94,1.85,.022);
  for(const x of [3.55,8.34]) place(paintedBoard(1.56,.63,[]),x,.53,.021);

  // Pale, round-headed projecting sign with a dark rail below the lettering.
  // Centre both iron fixings on the brick pier between the downpipe and upper window.
  const signX = (wing + wingX - upperWingWindowWidth/2)/2;
  const board = new THREE.Group();
  place(board,signX,4.62,1.54);
  const profile = new THREE.Shape();
  profile.moveTo(-.49,-.89);
  profile.lineTo(.49,-.89);
  profile.absarc(0,.398,.49,0,Math.PI);
  profile.closePath();
  const timber = new THREE.Mesh(new THREE.ExtrudeGeometry(profile,{depth:.06,bevelEnabled:false}),oak);
  timber.rotation.y = Math.PI/2;
  timber.position.x = -.03;
  board.add(timber);
  const words = [['CROSS',.35,133],['KEYS',.55,132],['HOTEL',.75,132]];
  for(const side of [-1,1]) {
    const face = paintedBoard(1.02,1.81,words,true);
    face.rotation.y = side*Math.PI/2;
    face.position.x = side*.035;
    board.add(face);
  }
  for (const z of [1.047,2.033]) box(iron,signX,4.38,z,.068,1.34,.04);
  box(iron,signX,3.73,1.54,.083,.05,1.01);
  box(iron,signX,5.64,1.12,.045,.058,2.25);
  for (const z of [1.18,1.90]) box(iron,signX,5.45,z,.028,.37,.028);
  wire([[signX,4.19,0],[signX,4.93,.83],[signX,5.64,1.62]],.023);
  wire([[signX,5.15,.36],[signX,5.46,.18],[signX,5.59,.55],[signX,5.37,.77],
    [signX,5.28,.58],[signX,5.39,.53]],.016);

  // A woody fan beneath a deep band of ivy, trained round the lights.
  for (const [x,tip] of [[6.14,4.77],[6.14,6.94],[9.83,9.91]]) {
    wire([[x,.12,.07],[x-.09,.91,.09],[tip,2.43,.12],[tip-.04,4.9,.10]],.038,oak);
  }
  const leaves = [];
  for(let i=0;i<45;i++) for(let j=0;j<21;j++) {
    const x=.32+i*.241+.057*Math.sin(j*16+i), y=.36+j*.25+.062*Math.cos(i*13+j);
    if(y<2.78 && Math.abs(x-6.07)>.23+y*.30) continue;
    if(y>3.61 && y<5.34 && [1.99,5.59,9.18].some(cx=>Math.abs(cx-x)<1.12)) continue;
    if((x>9.6 && y<3.34) || x>10.9-.21*Math.sin(j*1.9) || (x<2.58 && y<2.94)) continue;
    leaves.push([x,y,.16,1.05+.15*Math.sin(7*x+3*y)]);
  }
  front.add(createIvyCluster(leaves,mats,.213,521));
  for (const x of [2,6,10,wingX]) {
    for(const y of [1.58,4.19]) place(createWindow({mats,w:1.13,h:1.43,hasArchLintel:false}),x,y,-d-.02).rotation.y=Math.PI;
  }
  setShadow(root,true,true);
  return root;
}

export function buildWestBakery(site,mats) {
  const {root,place,box,wall,pipe,windowAt,front,pavement} = frontage(site,mats,'Owen West’s Bakery');
  const {w,d} = site, h = 5.36;
  wall(0,w,h,'brickWarm');
  const roof = createGableRoof({width:d,length:w,pitchHeight:2.36,overhangX:.2,
    overhangZ:0,mats,roofSet:'slateTile',gableBrickType:'brickWarm'});
  place(roof,w/2,h,-d/2).rotation.y = Math.PI/2;
  addIronGutter(front,mats,[0,h-.03,.25],[w,h-.03,.25]);
  pipe(.13,h-.03);
  windowAt(w/2,4.18,1.18,1.51,1,true);
  place(createWindow({mats,w:1.08,h:1.45}),w/2,4.08,-d-.02).rotation.y = Math.PI;
  const green = new THREE.MeshStandardMaterial({color:'#203c34',roughness:.71});
  const glass = mats.windowGlassPlain.clone();
  glass.opacity = .23;
  const dark = new THREE.MeshStandardMaterial({color:'#201811'});
  const crust = ['#a55f29','#cb883d','#995324'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.95}));
  const loaf = new THREE.SphereGeometry(1,13,9);
  const width = w-2.02, x = .29+width/2;
  box(dark,x,1.69,.035,width,1.95,.05);
  box(green,x,.40,.24,width,.80,.47).userData.isSquareCollider = true;
  box(mats.stone,x,.81,.26,width+.19,.083,.56);
  for(let i=0;i<3;i++) {
    const y = .86+.41*i;
    box(mats.woodOak,x,y,.26,width,.03,.39);
    for(let j=0;j<6;j++) {
      const bread = place(new THREE.Mesh(loaf,crust[(i+j)%3]),x+(j-2.5)*width/6,y+.10,.273);
      bread.scale.set(.18-.021*i,.103,.135);
    }
  }
  for(const side of [-1,1]) {
    box(green,x+side*width/2,1.72,.27,.115,1.87,.54);
    box(green,x,1.72+side*.47,.51,width,.04,.04);
  }
  box(glass,x,1.72,.48,width,1.8,.008);
  for(let j=-1;j<=1;j++) box(green,x+j*width/4,1.72,.51,.048,1.8,.065);
  const doorX = w-.91, threshold = pavement(doorX)+.09;
  place(createDoor({mats,w:1.04,h:2.54-threshold,doorMat:green,hasStep:false}),doorX,threshold,.024);
  place(createStoneStep(1.31,.17,.6,mats),doorX,threshold-.085,.3);
  box(green,w/2,2.81,.28,w-.41,.44,.56);
  box(mats.woodDark,w/2,3.06,.32,w-.31,.088,.67);
  const map = mats.createSignTexture(['O. J. WEST  •  BAKER'],{w:1024,h:112,
    fontMain:'bold 78px Georgia',textColor:'#ead7a4',bg:'#203c34',border:null});
  place(new THREE.Mesh(new THREE.PlaneGeometry(w-.53,.41),new THREE.MeshStandardMaterial({map})),w/2,2.81,.565);
  setShadow(root,true,true);
  return root;
}
