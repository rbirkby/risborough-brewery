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
    return body;
  }
  function pipe(x,h) {
    const foot = pavement(x);
    place(createDownpipe(h-foot,mats,.18),x,foot,.08);
  }
  function windowAt(x,y,w,h,lights,curtains=false,lift=0) {
    return place(createWindow({w,h,mats,lights,lift,hasArchLintel:false,hasCurtains:curtains}),x,y,.02);
  }
  function wire(points,r,mat=mats.ironDark) {
    const line = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    front.add(new THREE.Mesh(new THREE.TubeGeometry(line,points.length*4,r,7),mat));
  }
  return {root,front,place,box,wall,pipe,windowAt,pavement,wire,level,base};
}

// Painted lettering in the period photograph. The indistinct notices have
// weathered traces of paint rather than invented advertising copy.
function signArtwork(w,h,lines,arched=false,hasBottomBar=true) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round(512*h/w);
  const ctx = canvas.getContext('2d'), H = canvas.height;
  ctx.fillStyle = '#ded0aa';
  ctx.strokeStyle = '#342921';
  ctx.beginPath();
  if (arched) {
    ctx.lineWidth = 32;
    ctx.arc(256,256,244,Math.PI,2*Math.PI);
    ctx.lineTo(500,H-8);
    ctx.lineTo(12,H-8);
  } else {
    // Concave quarter circles centred on the four corners of the paint field.
    const r = Math.min(512,H)*.13;
    ctx.moveTo(r,0);
    ctx.arc(512,0,r,Math.PI,Math.PI/2,true);
    ctx.arc(512,H,r,-Math.PI/2,-Math.PI,true);
    ctx.arc(0,H,r,0,-Math.PI/2,true);
    ctx.arc(0,0,r,Math.PI/2,0,true);
  }
  ctx.closePath();
  ctx.fill();
  if (arched) ctx.stroke();
  ctx.clip();
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillStyle='#372a22';
  for (const [text,y,size,pitch,radius] of lines) {
    if (pitch) {
      // Plain block capitals, set out at an even pitch.
      ctx.font='bold '+size+'px Arial, Helvetica, sans-serif';
      [...text].forEach((letter,i) => {
        const offset = (i-(text.length-1)/2)*pitch;
        if (!radius) return ctx.fillText(letter,256+offset,y*H);
        // Keep the letters tangent to the arc, with y at its crown.
        ctx.save();
        ctx.translate(256,y*H+radius);
        ctx.rotate(offset/radius);
        ctx.fillText(letter,0,-radius);
        ctx.restore();
      });
      continue;
    }
    ctx.font='bold '+size+'px Georgia';
    ctx.fillText(text,256,y*H,446);
  }
  if (arched) {
    if (hasBottomBar) ctx.fillRect(0,H*.845,512,H*.16);
    ctx.fillStyle='#93743c';
    for (const a of [-.64,.64]) {
      ctx.save();
      ctx.translate(256,H*(hasBottomBar ? .16 : .19));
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
    // Broken strokes of faded lettering, with gaps where the paint has worn away.
    const rows = h>w ? 5 : 2;
    let seed = H;
    const rand = () => (seed = seed*16807 % 2147483647)/2147483647;
    for (let i=0;i<rows;i++) {
      const y = H*(.14+.78*i/rows), height = H*.43/rows;
      const count = h>w ? 5+i%3 : 11-i*3;
      const advance = Math.min(408/count,height*.78);
      for (let j=0;j<count;j++) {
        const x = 256+(j-count/2)*advance;
        ctx.strokeStyle = 'rgba(83,49,31,'+(.09+.23*rand())+')';
        ctx.lineWidth = advance*.16;
        ctx.beginPath();
        ctx.moveTo(x,y+height*(.5+.5*rand()));
        ctx.lineTo(x,y+height*rand()*.35);
        if (rand()>.3) ctx.lineTo(x+advance*.65,y);
        ctx.moveTo(x+advance*.64,y+height*rand());
        ctx.lineTo(x+advance*.64,y+height);
        if (rand()>.45) ctx.lineTo(x+advance*.18,y+height);
        ctx.stroke();
      }
    }
  }
  for (let i=0;i<5000;i++) {
    ctx.fillStyle=i%2?'rgba(93,56,31,.09)':'rgba(247,224,175,.17)';
    ctx.fillRect((i*157.33)%512,(i*353.4)%H,3,6);
  }
  return canvas;
}

// Cream lettering on a dark painted board, w x h metres. Each line is
// [text, height of its centre as a fraction of the board, size as a fraction].
function darkBoardMaterial(w,h,lines,pixelsPerMetre) {
  const canvas = document.createElement('canvas');
  const W = canvas.width = Math.round(w*pixelsPerMetre);
  const H = canvas.height = Math.round(h*pixelsPerMetre);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2c241e';
  ctx.fillRect(0,0,W,H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e6d9b4';
  for (const [text,y,size] of lines) {
    ctx.font = 'bold '+Math.round(size*H)+'px Georgia, serif';
    ctx.fillText(text,W/2,y*H,W*.93);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({map,roughness:.88});
}

// Bake the limewash and lettering into the front face only. Keep the original
// brick bond, mortar relief and roughness continuous across the painted areas.
function paintNotices(wall, notices) {
  const front = wall.material[4]; // BoxGeometry +Z
  const {width,height} = wall.geometry.parameters;
  const {image,repeat} = front.map;
  const canvas = document.createElement('canvas');
  canvas.width = image.width * repeat.x;
  canvas.height = image.height * repeat.y;
  const ctx = canvas.getContext('2d');
  // Three.js repeats from the bottom-left of the face.
  for (let y=canvas.height-image.height; y>-image.height; y-=image.height) {
    for (let x=0; x<canvas.width; x+=image.width) ctx.drawImage(image,x,y);
  }
  ctx.scale(canvas.width/width,canvas.height/height);
  ctx.globalAlpha = .78;
  for (const {x,y,w,h,lines=[]} of notices) {
    ctx.drawImage(signArtwork(w,h,lines),x-wall.position.x+(width-w)/2,
      wall.position.y-y+(height-h)/2,w,h);
  }
  front.map = new THREE.CanvasTexture(canvas);
  front.map.colorSpace = THREE.SRGBColorSpace;
  front.map.anisotropy = 8;
  front.defines.SITE_MASONRY = 1;
}

export function buildCrossKeys(site,mats) {
  const {root,front,place,box,wall,pipe,windowAt,pavement,wire,level,base} =
    frontage(site,mats,'Cross Keys Hotel');
  const {w,d} = site, h = 5.7, wingH = 6.32;
  const iron = mats.ironDark, oak = mats.woodDark;
  const [gateL,gateR] = site.passage, gateH = 3.08;
  const wing = 14.24, wingX = (wing+w)/2;
  const mainWall = wall(0,gateL,h,'brickSilverGrey');
  wall(gateL,gateR,h,'brickSilverGrey',gateH);
  wall(gateR,wing,h,'brickSilverGrey');
  const wingWall = wall(wing,w,wingH,'brickSilverGrey');
  // Both ranges meet at the same ridge height. The raised right bay is full-hipped
  // on BOTH its left and right sides, while the lower main range meets the left hip
  // cleanly along twin roof valleys and keeps a full party gable beside West's Bakery.
  const peak = h+2.77, overhang = .22;
  const half = d/2+overhang, rise = peak-wingH, yMain = h-wingH;
  const mainRise = peak-h, side = d/2;
  const startX = wing-.14, endX = w+overhang, hipRun = 1.70;
  const ridgeL = startX+hipRun, ridgeR = endX-hipRun;
  const mainStartX = -.015;
  const zVal = half * (rise / mainRise); // |z| where lower main slope crosses wingH
  const roof = new THREE.Group();
  place(roof,0,wingH,-d/2);
  place(createChimneyStack({w:.86,d:.72,h:1.18,pots:2,mats}),.48,peak,-d/2);

  const brick = mats.makeScaledBrick(mats.sets.brickSilverGrey,.45,.45).clone();
  brick.color.set('#b8aea2');
  // West party gable brickwork beside Owen West's Bakery (none at x = wing or x = w
  // because the raised right section is full-hipped on both sides down to wingH).
  const mainShoulder = mainRise * (1 - side / half);
  const westGable = new THREE.Shape([
    [-side, yMain], [side, yMain], [side, yMain + mainShoulder - .004],
    [0, rise - .004], [-side, yMain + mainShoulder - .004]
  ].map(([x,y])=>new THREE.Vector2(x,y)));
  const westGableGeo = new THREE.ExtrudeGeometry(westGable,{depth:.36,bevelEnabled:false});
  westGableGeo.rotateY(Math.PI/2);
  roof.add(new THREE.Mesh(westGableGeo,brick));

  const tileThick = .011;
  const tiles = mats.makeTiledMat(mats.sets.clayTile,1,1,.84,tileThick);
  const tileEdge = mats.terracotta;
  const soffitMat = mats.woodDark;

  const wingSlope = Math.hypot(half,rise);
  const mainSlope = Math.hypot(half,mainRise);
  const hipSlopeLen = Math.hypot(hipRun,rise);
  // Build each roof plane as a solid 11 mm clay-tile deck with top tiles,
  // perimeter tile edges, and a solid dark underside so overhanging eaves
  // are never back-face culled from street level.
  function panel(points, mode='wing') {
    const n = points.length;
    const basePts = points.map(p => new THREE.Vector3(...p));
    const norm = new THREE.Vector3()
      .subVectors(basePts[1], basePts[0])
      .cross(new THREE.Vector3().subVectors(basePts[2], basePts[0]))
      .normalize();
    const topPts = basePts.map(p => p.clone().addScaledVector(norm, tileThick));
    const uvOf = (p) => mode === 'hip'
      ? [p.z/2.2, (p.y/rise)*hipSlopeLen/2]
      : mode === 'main'
        ? [(p.x-mainStartX)/2.2, ((p.y-yMain)/mainRise)*mainSlope/2]
        : [(p.x-startX)/2.2, (p.y/rise)*wingSlope/2];

    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPts.flatMap(p=>[p.x,p.y,p.z]), 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(basePts.flatMap(uvOf), 2));
    const topIdx = [];
    for (let i = 1; i < n - 1; i++) topIdx.push(0, i, i + 1);
    topGeo.setIndex(topIdx);
    topGeo.computeVertexNormals();
    roof.add(new THREE.Mesh(topGeo, tiles));

    const botGeo = new THREE.BufferGeometry();
    botGeo.setAttribute('position', new THREE.Float32BufferAttribute(basePts.flatMap(p=>[p.x,p.y,p.z]), 3));
    botGeo.setAttribute('uv', new THREE.Float32BufferAttribute(basePts.flatMap(uvOf), 2));
    const botIdx = [];
    for (let i = 1; i < n - 1; i++) botIdx.push(0, i + 1, i);
    botGeo.setIndex(botIdx);
    botGeo.computeVertexNormals();
    roof.add(new THREE.Mesh(botGeo, soffitMat));

    const rimPos = [], rimIdx = [];
    for (let i = 0; i < n; i++) {
      const a = basePts[i], b = basePts[(i + 1) % n];
      const c = topPts[(i + 1) % n], dPt = topPts[i];
      const k = i * 4;
      rimPos.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z, dPt.x,dPt.y,dPt.z);
      rimIdx.push(k, k+1, k+2, k, k+2, k+3);
    }
    const rimGeo = new THREE.BufferGeometry();
    rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(rimPos, 3));
    rimGeo.setIndex(rimIdx);
    rimGeo.computeVertexNormals();
    roof.add(new THREE.Mesh(rimGeo, tileEdge));
    return norm;
  }

  const leftApex = [ridgeL,rise,0], rightApex = [ridgeR,rise,0];
  const FL = [startX,0,half], FR = [endX,0,half], BR = [endX,0,-half], BL = [startX,0,-half];

  // Lower main range slopes stopping cleanly at x = wing along the lower eaves
  // and rising along the valley to meet the raised wing's left hip apex.
  panel([[mainStartX,yMain,half],[wing,yMain,half],[wing,0,zVal],leftApex,[mainStartX,rise,0]], 'main');
  panel([[mainStartX,yMain,-half],[mainStartX,rise,0],leftApex,[wing,0,-zVal],[wing,yMain,-half]], 'main');

  // Raised right section: full-hipped on BOTH left and right sides (4 clay-tile slopes)
  const nFront    = panel([FL, FR, rightApex, leftApex], 'wing');
  const nBack     = panel([BR, BL, leftApex, rightApex], 'wing');
  const nRightHip = panel([FR, BR, rightApex], 'hip');
  const nLeftHip  = panel([BL, FL, leftApex], 'hip');

  // Dark-timber eaves soffits closing all overhanging eaves cleanly back to the brickwork
  for (const sgn of [1, -1]) {
    // Lower main range front & rear eaves soffits
    const mainEave = new THREE.Mesh(new THREE.BoxGeometry(wing - mainStartX, .045, overhang + .02), soffitMat);
    mainEave.position.set((mainStartX + wing)/2, yMain - .022, sgn * (side + overhang/2 - .01));
    roof.add(mainEave);
    // Raised right section front & rear eaves soffits
    const wingEave = new THREE.Mesh(new THREE.BoxGeometry(endX - startX - .02, .045, overhang + .02), soffitMat);
    wingEave.position.set((startX + endX)/2, -.022, sgn * (side + overhang/2 - .01));
    roof.add(wingEave);
  }
  // Raised right section right-hand full-hip eaves soffit (x = w .. endX)
  const rightEave = new THREE.Mesh(new THREE.BoxGeometry(overhang + .02, .045, 2 * half - .02), soffitMat);
  rightEave.position.set(w + overhang/2 - .01, -.022, 0);
  roof.add(rightEave);
  // Raised right section left-hand overhanging eaves soffits above the lower main roof
  for (const sgn of [1, -1]) {
    const leftEaveLen = half - zVal + .12;
    const leftEave = new THREE.Mesh(new THREE.BoxGeometry((wing - startX) + .02, .045, leftEaveLen), soffitMat);
    leftEave.position.set(startX + (wing - startX)/2 + .01, -.022, sgn * (half - leftEaveLen/2 - .01));
    roof.add(leftEave);
  }

  // Seated terracotta ridge, all 4 hip runs & apex bonnet caps
  const addRidgeRun = (aArr, bArr, offsetVec, radius) => {
    const a = new THREE.Vector3(...aArr).add(offsetVec);
    const b = new THREE.Vector3(...bArr).add(offsetVec);
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mats.terracotta);
    cyl.position.copy(a).add(b).multiplyScalar(.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    roof.add(cyl);
  };
  addRidgeRun([mainStartX,rise,0], rightApex, new THREE.Vector3(0, .025, 0), .072);
  addRidgeRun(FR, rightApex, nFront.clone().add(nRightHip).normalize().multiplyScalar(.024), .056);
  addRidgeRun(BR, rightApex, nBack.clone().add(nRightHip).normalize().multiplyScalar(.024),  .056);
  addRidgeRun(FL, leftApex,  nFront.clone().add(nLeftHip).normalize().multiplyScalar(.024),  .056);
  addRidgeRun(BL, leftApex,  nBack.clone().add(nLeftHip).normalize().multiplyScalar(.024),   .056);
  for (const ap of [leftApex, rightApex]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.074, 10, 8), mats.terracotta);
    cap.position.set(ap[0], ap[1] + .022, ap[2]);
    roof.add(cap);
  }

  for (const [a,b,y] of [[0,wing,h],[startX,endX+.04,wingH]]) {
    for (const z of [.26,-d-.26]) {
      addIronGutter(front,mats,[a,y-.04,z],[b,y-.04,z]);
    }
  }
  // Right-hand full-hip eaves gutter feeding the gable-end downpipe just around the corner
  addIronGutter(front,mats,[w+.26,wingH-.04,.26],[w+.26,wingH-.04,-d-.26]);
  pipe(4.52,h-.04);
  pipe(wing-.035,h-.04);
  const gablePipeX = w + .08, gablePipeZ = -.22;
  const gableFoot = level(gablePipeX, gablePipeZ) - base;
  const gablePipe = place(createDownpipe(wingH - .04 - gableFoot, mats, .18), gablePipeX, gableFoot, gablePipeZ);
  gablePipe.rotation.y = Math.PI / 2;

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
  function glaze(win) {
    for (const part of win.children) {
      if (part.material===mats.windowGlassSash) part.material = glazing;
    }
    return (mat,px,py,pz,w,h) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w,h,.012),mat);
      part.position.set(px,py,pz);
      part.renderOrder = RECESSED_WINDOW_ORDER;
      win.add(part);
    };
  }
  // Short cream curtain gathered in folds, hung behind the glass.
  function curtain(detail,cx,z,span,height) {
    for(let j=0;j<12;j++) {
      detail(lace,cx+(j-5.5)*span/12,-height*.19,z+.008*(j%2),
        span/12+.003,height*.53+.013*Math.sin(j));
    }
  }
  function surround(x,y,width,height) {
    for(const side of [-1,1]) {
      place(createBrickBox(.142,height,.032,mats,'brickWarm'),x+side*(width/2+.071),y,-.01);
    }
    arch(x,y+height/2,width);
  }
  function light(x,y,width,height,lights,curtains=false) {
    // A slim lead bar divides each light. The lower windows have
    // short cream curtains behind the glass, drawn to the sides.
    const detail = glaze(windowAt(x,y,width,height,lights,curtains));
    for(let i=0;i<lights;i++) {
      const cx = width*((i+.5)/lights-.5);
      detail(iron,cx,0,-.104,.015,height-.13);
      if(y<3 && (i===0 || i===lights-1)) {
        curtain(detail,cx,-.147,width/lights,height);
      }
    }
    for (let j=1;j<3;j++) {
      detail(iron,0,(j/3-.5)*height,-.105,width-.13,.016);
    }
    surround(x,y,width,height);
  }
  // Vertical sliding sashes, two panes high and `columns` wide in each leaf. The
  // lower leaf is raised by `lift` metres behind the upper, as createWindow sets it.
  function sashes(x,y,width,height,columns,lift) {
    const detail = glaze(windowAt(x,y,width,height,1,true,lift));
    const leafW = width-.1, leafH = (height-.1)/2;
    for (const [cy,z] of [[leafH/2,-.112],[lift-leafH/2,-.138]]) {
      for (let i=1;i<columns;i++) {
        detail(mats.whitePaint,leafW*(i/columns-.5),cy,z,.02,leafH-.06);
      }
      detail(mats.whitePaint,0,cy,z,leafW-.06,.02);
    }
    if (y<3) {
      for (const side of [-1,1]) curtain(detail,side*width/3,-.18,width/3,height);
    }
    surround(x,y,width,height);
  }
  for(const x of [1.99,5.59,9.18,12.68]) light(x,4.48,2.04,1.39,3);
  const upperWingWindowWidth = 1.18, lowerWingWindowWidth = 1.68;
  sashes(wingX,4.94,upperWingWindowWidth,1.94,3,.2);
  sashes(wingX,1.99,lowerWingWindowWidth,2.05,4,.15);
  light(3.55,1.74,1.48,1.64,2,true);
  light(8.34,1.74,2.21,1.64,3,true);
  const doorY = pavement(1.94)+.08;
  place(createDoor({w:1.04,h:2.54-doorY,mats,doorMat:oak,hasStep:false,hasHeadFrame:false}),1.94,doorY,.022);
  place(createStoneStep(1.32,.16,.4,mats),1.94,doorY-.08,.19);
  arch(1.94,2.57,1.18);
  // Richard supplied the wording. The board's size, colours and lettering are guesses.
  const doorSign = {x:1.94, y:3.13, w:1.6, h:.36};
  box(oak,doorSign.x,doorSign.y,.03,doorSign.w+.05,doorSign.h+.05,.06);
  box([oak,oak,oak,oak,darkBoardMaterial(doorSign.w,doorSign.h,[
    ['The only Free House in the district -',.21,.25],
    ['horses and carriages for hire,',.52,.25],
    ['with or without driver',.82,.25]
  ],1024),oak],doorSign.x,doorSign.y,.04,doorSign.w,doorSign.h,.06);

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
  paintNotices(mainWall, [
    {x:10.62,y:1.81,w:1.19,h:2.13,lines:[
      ['FAMILY',.13,86],['AND',.29,51],['COMMERCIAL',.46,76],
      ['HOTEL',.65,92],['GARAGE',.85,89]]},
    // Lettering from a photograph of the right-hand end: "...HEONS", "...A S", "...ATHS".
    // The rest of each word is inferred.
    {x:3.55,y:.49,w:1.56,h:.63,lines:[
      ['LUNCHEONS',.24,46,45],['TEAS',.53,46,66],['BATHS',.82,46,45]]},
    {x:8.34,y:.53,w:1.56,h:.63}
  ]);
  const wingNoticeX = (wing + (wingX - lowerWingWindowWidth/2 - .142)) / 2;
  paintNotices(wingWall, [{x:wingNoticeX,y:1.85,w:.99,h:2.04,lines:[
    ['AGENT',.14,103,87,288],
    ['FOR',.35,74,75],
    ["WETHERED'S",.55,98],
    ['ALES & STOUT',.79,93]
  ]}]);

  // Pale, round-headed projecting sign with a separate suspended dark sub-panel below
  // (leaving the authentic open daylight slot) and the surviving 3-strut wrought-iron bracket.
  // Centre the wall plate on the brick pier between the downpipe and upper window.
  const signX = (wing + wingX - upperWingWindowWidth/2)/2;
  const signZ = 1.54, boomY = 5.64;
  const board = new THREE.Group();
  place(board, signX, 4.62, signZ);
  // Main round-headed upper board (y_local = -0.61 .. +0.888 -> world y = 4.01 .. 5.508)
  const profile = new THREE.Shape();
  profile.moveTo(-.49, -.61);
  profile.lineTo(.49, -.61);
  profile.absarc(0, .398, .49, 0, Math.PI);
  profile.closePath();
  const timber = new THREE.Mesh(new THREE.ExtrudeGeometry(profile,{depth:.06,bevelEnabled:false}),oak);
  timber.rotation.y = Math.PI/2;
  timber.position.x = -.03;
  board.add(timber);
  const words = [['CROSS',.41,134],['KEYS',.62,133],['HOTEL',.83,133]];
  const upperBoardH = 1.515;
  const boardMap = new THREE.CanvasTexture(signArtwork(1.02, upperBoardH, words, true, false));
  boardMap.colorSpace = THREE.SRGBColorSpace;
  boardMap.anisotropy = 8;
  const boardFace = new THREE.MeshStandardMaterial({map:boardMap,alphaTest:.5,roughness:.88});
  for(const side of [-1,1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.02, upperBoardH),boardFace);
    face.rotation.y = side*Math.PI/2;
    face.position.set(side*.035, .148, 0);
    board.add(face);
  }
  // Separate suspended dark-painted lower rectangular panel (world y = 3.70 .. 3.945, crisp ~4 cm open daylight slot!)
  const subPanelMat = new THREE.MeshStandardMaterial({color:'#2c241e',roughness:.88});
  const cyclists = darkBoardMaterial(.98, .225, [['For Cyclists',.53,.62]], 1024);
  box([cyclists, cyclists, subPanelMat, subPanelMat, subPanelMat, subPanelMat],
    signX, 3.822, signZ, .054, .225, .98);

  // Authentic surviving wrought-iron Cross Keys projecting sign bracket:
  // forged horizontal boom (barley-twisted inner section + slim spearhead tip),
  // 3-strut tripod bracing (1 steep centre-lower stay + 2 wide lateral side stays),
  // wall-end S-scrolls crossing the boom, and ornate symmetrical ogee crown scrollwork.
  const ironForged = iron;
  const scrollTube = (yzPts, r = .011, xOff = 0) => {
    const curve = new THREE.CatmullRomCurve3(
      yzPts.map(([y, z]) => new THREE.Vector3(signX + xOff, y, z))
    );
    front.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(18, yzPts.length * 6), r, 7), ironForged));
  };
  const collarRing = (y, z, rad = .032, len = .034) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 10), ironForged);
    m.rotation.x = Math.PI / 2;
    place(m, signX, y, z);
  };
  const addTwistedBar = (pA, pB, coreR = .014, twistR = .012, turns = 14) => {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const len = dir.length();
    const axis = dir.clone().normalize();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(coreR, coreR, len, 8), ironForged);
    rod.position.copy(pA).add(pB).multiplyScalar(.5);
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    front.add(rod);
    const ref = Math.abs(axis.y) < .92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const uVec = new THREE.Vector3().crossVectors(ref, axis).normalize();
    const vVec = new THREE.Vector3().crossVectors(axis, uVec).normalize();
    const steps = Math.max(36, turns * 4);
    const twistPts = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps, ang = f * Math.PI * 2 * turns;
      twistPts.push(
        pA.clone().lerp(pB, f)
          .addScaledVector(uVec, Math.cos(ang) * twistR)
          .addScaledVector(vVec, Math.sin(ang) * twistR)
      );
    }
    front.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(twistPts), steps + 12, .0055, 5), ironForged));
  };

  // Wall mounting backplate & forged main horizontal boom extending out to slim lance finial
  box(ironForged, signX, 5.56, .018, .11, .46, .036);
  box(ironForged, signX, boomY, 1.13, .036, .042, 2.26);
  // Barley-twist decorative wrap along the wall-side section of the horizontal boom (z = 0.28 .. 0.80)
  addTwistedBar(new THREE.Vector3(signX, boomY, .28), new THREE.Vector3(signX, boomY, .80), .019, .017, 7);
  collarRing(boomY, .90, .034, .058);  // Forged boss/collar where the 3 stay struts converge
  // Small vertical forged collar/pin stud just before the spearhead
  box(ironForged, signX, boomY, 2.24, .024, .085, .024);
  // Sleek tapered coaxial 4-sided forged spearhead / lance tip
  const spearBase = new THREE.Mesh(new THREE.CylinderGeometry(.040, .018, .10, 4), ironForged);
  spearBase.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  place(spearBase, signX, boomY, 2.31);
  const spearTip = new THREE.Mesh(new THREE.ConeGeometry(.040, .38, 4), ironForged);
  spearTip.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  place(spearTip, signX, boomY, 2.55);

  // Slim wrought-iron edge frames for upper board & suspended lower panel + hanging straps
  for (const z of [1.045, 2.035]) {
    box(ironForged, signX, 4.52, z, .070, 1.03, .026);  // Upper board side edging
    box(ironForged, signX, 5.33, z, .024, .62, .022);   // Vertical hanging strap up to boom
    collarRing(boomY, z, .028, .028);                   // Hanging eye clamp on boom
    box(ironForged, signX, 5.04, z, .048, .052, .038);  // Forged shackle lug at arch shoulder
    box(ironForged, signX, 3.822, z, .068, .25, .026);  // Lower panel side edging
    box(ironForged, signX, 3.978, z, .034, .072, .024); // Short side link spanning the open daylight gap
  }
  box(ironForged, signX, 4.01, signZ, .076, .028, 1.01);  // Upper board bottom iron rail
  box(ironForged, signX, 3.945, signZ, .072, .024, 1.00); // Suspended lower panel top iron rail
  box(ironForged, signX, 3.70, signZ, .076, .030, 1.01);  // Suspended lower panel bottom iron rail
  // Central top hanging chain-link ring joining the arched signboard peak to the boom
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(.046, .010, 7, 16), ironForged);
  topRing.rotation.y = Math.PI / 2;
  place(topRing, signX, 5.565, signZ);

  // 3-way tripod wind-bracing stays (all barley-twisted wrought iron converging at z = 0.90):
  // 1) Steep centre-lower stay anchored directly below the wall plate (level with bottom of board)
  // 2) Left & right lateral stays splaying wide across the brick pier to side wall lugs
  const tripodAnchors = [
    { x: signX,       y: 3.92, z: .02, topX: signX,       topZ: .86, lugW: .065, lugH: .14, turns: 16 },
    { x: signX - .58, y: 4.68, z: .02, topX: signX - .02, topZ: .91, lugW: .11,  lugH: .055, turns: 14 },
    { x: signX + .54, y: 4.68, z: .02, topX: signX + .02, topZ: .91, lugW: .11,  lugH: .055, turns: 14 }
  ];
  for (const st of tripodAnchors) {
    const pWall = new THREE.Vector3(st.x, st.y, st.z);
    const pKnee = new THREE.Vector3(st.topX, boomY - .02, st.topZ);
    addTwistedBar(pWall, pKnee, .014, .012, st.turns);
    box(ironForged, st.x, st.y, .018, st.lugW, st.lugH, .036);
  }

  // Ornate symmetrical wrought-iron crown crest directly above the arched signboard
  // Central vertical stem with mid bead & open hollow diamond/spade apex ring finial
  box(ironForged, signX, boomY + .28, signZ, .020, .56, .020);
  box(ironForged, signX, boomY + .33, signZ, .032, .028, .032); // Forged mid-stem collar bead
  scrollTube([
    [boomY + .55, signZ],
    [boomY + .59, signZ + .032],
    [boomY + .635, signZ],
    [boomY + .59, signZ - .032],
    [boomY + .55, signZ]
  ], .009);
  for (const s of [-1, 1]) {
    // Upper pointed Gothic/ogee arch sweeping from peak down to mid-stem
    scrollTube([
      [boomY + .55, signZ],
      [boomY + .47, signZ + s * .11],
      [boomY + .39, signZ + s * .13],
      [boomY + .32, signZ + s * .03]
    ], .011);
    // Tiny upward inner curl tucked inside each upper ogee shoulder
    scrollTube([
      [boomY + .46, signZ + s * .09],
      [boomY + .43, signZ + s * .05],
      [boomY + .40, signZ + s * .08]
    ], .008);
    // Wide graceful middle-lower arch curving from central stem out to the boom
    scrollTube([
      [boomY + .32, signZ + s * .02],
      [boomY + .34, signZ + s * .17],
      [boomY + .24, signZ + s * .29],
      [boomY + .04, signZ + s * .33]
    ], .012);
    // Nested inward-curling spiral volute resting cleanly on the boom inside each arch
    scrollTube([
      [boomY + .03, signZ + s * .05],
      [boomY + .03, signZ + s * .18],
      [boomY + .11, signZ + s * .23],
      [boomY + .18, signZ + s * .17],
      [boomY + .14, signZ + s * .11],
      [boomY + .10, signZ + s * .14]
    ], .010);
    // Low horizontal twin-curl wave scroll flanking the outer shoulders over the hanger straps
    scrollTube([
      [boomY + .04, signZ + s * .33],
      [boomY + .11, signZ + s * .38],
      [boomY + .07, signZ + s * .42],
      [boomY + .03, signZ + s * .39]
    ], .010);
    scrollTube([
      [boomY + .04, signZ + s * .42],
      [boomY + .13, signZ + s * .49],
      [boomY + .10, signZ + s * .56],
      [boomY + .03, signZ + s * .54],
      [boomY + .05, signZ + s * .48]
    ], .010);
    // Concave diagonal under-boom spandrel brace + twin delicate curls flanking the sign arch
    scrollTube([
      [boomY - .18, signZ + s * .49],
      [boomY - .10, signZ + s * .42],
      [boomY - .02, signZ + s * .26]
    ], .009);
    scrollTube([
      [boomY - .17, signZ + s * .49],
      [boomY - .22, signZ + s * .44],
      [boomY - .18, signZ + s * .41]
    ], .008);
    scrollTube([
      [boomY - .03, signZ + s * .33],
      [boomY - .09, signZ + s * .34],
      [boomY - .08, signZ + s * .29]
    ], .008);
  }
  // Single tight pig-tail curl hanging directly under the stay-rod boss (inner side)
  scrollTube([
    [boomY - .02, .99],
    [boomY - .09, .95],
    [boomY - .12, .89],
    [boomY - .07, .88],
    [boomY - .05, .92]
  ], .008);

  // Wall-end wrought-iron scrollwork (z = 0.03 .. 0.74, matching the high-res photo):
  // 1) Continuous diagonal S-scroll crossing the boom (upper curl at z=0.62 -> lower curl at z=0.54)
  scrollTube([
    [boomY + .14, .56],
    [boomY + .20, .61],
    [boomY + .16, .68],
    [boomY + .05, .64],
    [boomY - .07, .55],
    [boomY - .17, .57],
    [boomY - .16, .48],
    [boomY - .09, .50]
  ], .011);
  // 2) Sweeping upper wall-arch scroll with high outer volute & small wall-top curl
  scrollTube([
    [boomY + .03, .47],
    [boomY + .18, .44],
    [boomY + .23, .36],
    [boomY + .16, .34],
    [boomY + .13, .38]
  ], .011);
  scrollTube([
    [boomY + .04, .47],
    [boomY + .22, .32],
    [boomY + .27, .16],
    [boomY + .20, .06],
    [boomY + .05, .04],
    [boomY - .16, .04],
    [boomY - .25, .08],
    [boomY - .20, .14],
    [boomY - .14, .10]
  ], .011);
  // Small top wall curl tucked above the wall plate
  scrollTube([
    [boomY + .26, .16],
    [boomY + .32, .11],
    [boomY + .29, .05],
    [boomY + .24, .08]
  ], .009);
  // Curved lower bracket sweeping under the boom from the wall plate toward the diagonal S-scroll
  scrollTube([
    [boomY - .22, .05],
    [boomY - .16, .20],
    [boomY - .06, .36],
    [boomY - .02, .48]
  ], .011);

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
    // Clipped back from the board over the door.
    if(Math.abs(x-doorSign.x)<doorSign.w/2+.32 && Math.abs(y-doorSign.y)<doorSign.h/2+.32) continue;
    leaves.push([x,y,.16,1.05+.15*Math.sin(7*x+3*y)]);
  }
  front.add(createIvyCluster(leaves,mats,.213,521));
  for (const x of [2,6,10,wingX]) {
    for(const y of [1.58,4.19]) place(createWindow({mats,w:1.13,h:1.43,hasArchLintel:false}),x,y,-d-.02).rotation.y=Math.PI;
  }
  setShadow(root,true,true);
  return root;
}

// Historic V-shaped (prow-mounted) openwork wrought-iron & gilt-gold Hovis bakery sign:
// mounted on either side of the upstairs sash window so two identical "H O V I S" +
// "THE GOLDEN BROWN" openwork wings angle forward to meet at a finial post directly
// in front of the window, reading left-to-right from both High Street approaches.
function hovisSign({place,box,wire},mats,cx) {
  const iron = mats.ironDark;
  const goldFace = new THREE.MeshStandardMaterial({
    color: '#f2cc6c', roughness: 0.30, metalness: 0.58
  });
  const goldSide = new THREE.MeshStandardMaterial({
    color: '#c49236', roughness: 0.38, metalness: 0.65
  });
  const ribbonBackMat = new THREE.MeshStandardMaterial({
    color: '#5a4326', roughness: 0.55, metalness: 0.25
  });

  // Geometry of the V straddling the upstairs window (window width 1.18m + sills at cx ± 0.70)
  const halfWallSpan = 0.88; // bolted cleanly to brickwork left & right of the upstairs window
  const wallZ = 0.02;
  const apexZ = 1.24;        // prow meeting point in front of the window centre
  const wingLen = Math.hypot(halfWallSpan, apexZ - wallZ); // ~1.504m per side!
  const yCenter = 4.10;
  const yTopBar = 4.26;
  const yBotBar = 3.94;
  const yRibBar = 3.68;

  // Bolted vertical wrought-iron wall mounting plates on BOTH left and right sides of the upstairs window
  for (const side of [-1, 1]) {
    const wx = cx + side * halfWallSpan;
    box(iron, wx, 4.02, wallZ, 0.082, 1.08, 0.040);
    for (const by of [3.56, 4.02, 4.48]) {
      box(iron, wx, by, wallZ + 0.024, 0.030, 0.030, 0.014);
    }
    // Upper diagonal tension stay from the front apex finial back up to each wall pier above the window
    wire([[wx, 4.86, wallZ], [cx, yTopBar + 0.04, apexZ]], 0.011);
    box(iron, wx, 4.86, wallZ + 0.004, 0.072, 0.072, 0.036);
    // Lower curved wrought-iron scroll brace from lower wall pier up to the underside of the apex
    wire([
      [wx, 3.36, wallZ],
      [cx + side * (halfWallSpan * 0.65), 3.48, wallZ + (apexZ - wallZ) * 0.35],
      [cx + side * (halfWallSpan * 0.28), 3.58, wallZ + (apexZ - wallZ) * 0.72],
      [cx, yRibBar - 0.04, apexZ]
    ], 0.013);
  }

  // Central wrought-iron V-apex corner post & decorative spear/ball finial joining both wings in front of the window
  place(new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 0.94, 10), iron), cx, 4.04, apexZ);
  place(new THREE.Mesh(new THREE.SphereGeometry(0.040, 12, 8), iron), cx, 4.53, apexZ);
  place(new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.11, 8), iron), cx, 4.61, apexZ);
  place(new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), iron), cx, 3.56, apexZ);

  // Shared 3D extruded gilt-gold letter geometries ("H O V I S")
  const extrudeOpts = {
    depth: 0.030,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 20
  };
  const makeLetterGeo = (shape) => {
    const geo = new THREE.ExtrudeGeometry(shape, extrudeOpts);
    geo.translate(0, 0, -extrudeOpts.depth / 2);
    return geo;
  };
  const ribbonShape = (pts2d, halfW, samples = 36) => {
    const curve = new THREE.CatmullRomCurve3(pts2d.map(([px, py]) => new THREE.Vector3(px, py, 0)));
    const left = [], right = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();
      const nx = -tan.y, ny = tan.x;
      left.push([p.x + nx * halfW, p.y + ny * halfW]);
      right.push([p.x - nx * halfW, p.y - ny * halfW]);
    }
    const sh = new THREE.Shape();
    sh.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < left.length; i++) sh.lineTo(left[i][0], left[i][1]);
    for (let i = right.length - 1; i >= 0; i--) sh.lineTo(right[i][0], right[i][1]);
    sh.closePath();
    return sh;
  };

  const letterDefs = [];
  // H
  {
    const s = new THREE.Shape();
    const hw = 0.112, hh = 0.172, st = 0.053, barY0 = -0.022, barY1 = 0.032;
    s.moveTo(-hw, -hh); s.lineTo(-hw + st, -hh); s.lineTo(-hw + st, barY0);
    s.lineTo(hw - st, barY0); s.lineTo(hw - st, -hh); s.lineTo(hw, -hh);
    s.lineTo(hw, hh); s.lineTo(hw - st, hh); s.lineTo(hw - st, barY1);
    s.lineTo(-hw + st, barY1); s.lineTo(-hw + st, hh); s.lineTo(-hw, hh);
    s.closePath();
    letterDefs.push({ geo: makeLetterGeo(s), lx: -0.52 });
  }
  // O
  {
    const s = new THREE.Shape();
    s.absellipse(0, 0, 0.126, 0.174, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absellipse(0, 0, 0.068, 0.116, 0, Math.PI * 2, true);
    s.holes.push(hole);
    letterDefs.push({ geo: makeLetterGeo(s), lx: -0.22 });
  }
  // V
  {
    const s = new THREE.Shape();
    s.moveTo(-0.120, 0.172); s.lineTo(-0.064, 0.172); s.lineTo(0, -0.088);
    s.lineTo(0.064, 0.172); s.lineTo(0.120, 0.172); s.lineTo(0.030, -0.172);
    s.lineTo(-0.030, -0.172);
    s.closePath();
    letterDefs.push({ geo: makeLetterGeo(s), lx: 0.07 });
  }
  // I
  {
    const s = new THREE.Shape();
    const hw = 0.031, hh = 0.172;
    s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh);
    s.closePath();
    letterDefs.push({ geo: makeLetterGeo(s), lx: 0.285 });
  }
  // S
  {
    const s = ribbonShape([
      [ 0.084,  0.120], [ 0.045,  0.150], [-0.020,  0.150], [-0.074,  0.114],
      [-0.078,  0.058], [-0.022,  0.015], [ 0.034, -0.013], [ 0.082, -0.058],
      [ 0.078, -0.118], [ 0.018, -0.150], [-0.050, -0.148], [-0.088, -0.112]
    ], 0.027, 36);
    letterDefs.push({ geo: makeLetterGeo(s), lx: 0.50 });
  }

  // Elaborate 3D multi-folded Edwardian heraldic scroll ribbon ("THE GOLDEN BROWN"):
  // 3 forward-sweeping cream-gold enamel banner panels separated by 2 crisp tucked-under
  // shaded Z-fold pleats and finished at both ends with curled-back swallowtail scroll tails.
  const foldUnderMat = new THREE.MeshStandardMaterial({
    color: '#b68c44', roughness: 0.44, metalness: 0.36
  });
  const tailFrontMat = new THREE.MeshStandardMaterial({
    color: '#e6c986', roughness: 0.38, metalness: 0.28
  });

  const makeBannerMat = (word, fontPx = 92) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 176;
    const ctx = c.getContext('2d');
    // Subtle fold-crease shading (deeper antique gold at fold edges, bright sunlit cream-gold across belly)
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0.00, '#c8a15a');
    grad.addColorStop(0.14, '#f2dfa9');
    grad.addColorStop(0.50, '#fbf0cc');
    grad.addColorStop(0.86, '#efd9a0');
    grad.addColorStop(1.00, '#c29952');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 176);
    // Crisp dark-bronze outer border & delicate gilt inner pinstripe
    ctx.fillStyle = '#3c2414';
    ctx.fillRect(0, 0, 512, 12);
    ctx.fillRect(0, 164, 512, 12);
    ctx.fillStyle = '#a4772c';
    ctx.fillRect(0, 17, 512, 5);
    ctx.fillRect(0, 154, 512, 5);
    // Small ornamental diamond pips near each fold edge
    ctx.fillStyle = '#7b5520';
    for (const dx of [26, 486]) {
      ctx.beginPath();
      ctx.moveTo(dx, 76); ctx.lineTo(dx + 10, 88); ctx.lineTo(dx, 100); ctx.lineTo(dx - 10, 88);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#2a160b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${fontPx}px Georgia, serif`;
    ctx.fillText(word, 256, 91, 418);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.40, metalness: 0.18 });
  };
  const matThe = makeBannerMat('THE', 96);
  const matGolden = makeBannerMat('GOLDEN', 88);
  const matBrown = makeBannerMat('BROWN', 92);

  // Build a solid 3D swept vertical-faced ribbon strip along any 3D CatmullRom path,
  // with smooth outward normals around 180-degree curls and optional swallowtail V-notched ends.
  const addScrollStrip = (parent, {
    pts,
    height = 0.124,
    halfT = 0.008,
    segs = 28,
    frontMat,
    backMat = foldUnderMat,
    edgeMat = goldSide,
    swallowStart = false,
    swallowEnd = false
  }) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const up = new THREE.Vector3(0, 1, 0);
    const fPos = [], fUvs = [], fIdx = [];
    const bPos = [], bIdx = [];
    const rimPos = [], rimIdx = [];
    const sampleFrames = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const n = new THREE.Vector3().crossVectors(tan, up);
      if (n.lengthSq() < 1e-6) n.set(0, 0, 1);
      else n.normalize();
      const hh = height * 0.5;
      const aTop = p.clone().addScaledVector(n, halfT).addScaledVector(up, hh);
      const aBot = p.clone().addScaledVector(n, halfT).addScaledVector(up, -hh);
      const bTop = p.clone().addScaledVector(n, -halfT).addScaledVector(up, hh);
      const bBot = p.clone().addScaledVector(n, -halfT).addScaledVector(up, -hh);
      sampleFrames.push({ p, tan, n, hh, aTop, aBot, bTop, bBot });
      fPos.push(aTop.x, aTop.y, aTop.z, aBot.x, aBot.y, aBot.z);
      fUvs.push(t, 1, t, 0);
      bPos.push(bTop.x, bTop.y, bTop.z, bBot.x, bBot.y, bBot.z);
      rimPos.push(
        aTop.x, aTop.y, aTop.z, bTop.x, bTop.y, bTop.z,
        aBot.x, aBot.y, aBot.z, bBot.x, bBot.y, bBot.z
      );
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      fIdx.push(a, b, d, a, d, c);
      bIdx.push(a, d, b, a, c, d);
      const r = i * 4, nx = (i + 1) * 4;
      rimIdx.push(r, nx, nx + 1, r, nx + 1, r + 1);
      rimIdx.push(r + 2, nx + 3, nx + 2, r + 2, r + 3, nx + 3);
    }

    const addIndexedMesh = (pos, idx, mat, uvs = null) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      parent.add(new THREE.Mesh(g, mat));
    };
    addIndexedMesh(fPos, fIdx, frontMat, fUvs);
    addIndexedMesh(bPos, bIdx, backMat);
    addIndexedMesh(rimPos, rimIdx, edgeMat);

    // Classic forked Edwardian swallowtail ribbon points projecting past curled free ends
    const addSwallowtail = (frame, dirSign) => {
      const out = frame.tan.clone().normalize().multiplyScalar(dirSign * 0.068);
      const notch = frame.tan.clone().normalize().multiplyScalar(dirSign * 0.016);
      const nOff = frame.n.clone().multiplyScalar(halfT);
      const hh = frame.hh;
      const topTip = frame.p.clone().add(out).addScaledVector(up, hh * 0.96);
      const botTip = frame.p.clone().add(out).addScaledVector(up, -hh * 0.96);
      const midIn = frame.p.clone().add(notch);
      const baseTop = frame.p.clone().addScaledVector(up, hh);
      const baseBot = frame.p.clone().addScaledVector(up, -hh);
      const baseMid = frame.p.clone();
      const sPos = [], sIdx = [];
      const pushTri = (v0, v1, v2) => {
        const k = sPos.length / 3;
        sPos.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
        sIdx.push(k, k + 1, k + 2);
      };
      // Upper and lower forked tails on both +N and -N faces
      const a0 = baseTop.clone().add(nOff), a1 = baseMid.clone().add(nOff), a2 = baseBot.clone().add(nOff);
      const at = topTip.clone().add(nOff), am = midIn.clone().add(nOff), ab = botTip.clone().add(nOff);
      const b0 = baseTop.clone().sub(nOff), b1 = baseMid.clone().sub(nOff), b2 = baseBot.clone().sub(nOff);
      const bt = topTip.clone().sub(nOff), bm = midIn.clone().sub(nOff), bb = botTip.clone().sub(nOff);
      if (dirSign > 0) {
        pushTri(a0, a1, at); pushTri(a1, am, at);
        pushTri(a1, a2, ab); pushTri(a1, ab, am);
        pushTri(b0, bt, b1); pushTri(b1, bt, bm);
        pushTri(b1, bb, b2); pushTri(b1, bm, bb);
      } else {
        pushTri(a0, at, a1); pushTri(a1, at, am);
        pushTri(a1, ab, a2); pushTri(a1, am, ab);
        pushTri(b0, b1, bt); pushTri(b1, bm, bt);
        pushTri(b1, b2, bb); pushTri(b1, bb, bm);
      }
      addIndexedMesh(sPos, sIdx, edgeMat);
    };
    if (swallowStart) addSwallowtail(sampleFrames[0], -1);
    if (swallowEnd) addSwallowtail(sampleFrames[sampleFrames.length - 1], 1);
  };

  const buildRibbonMesh = () => {
    const gRib = new THREE.Group();
    // 1. Far-left curled-back swallowtail scroll tail (curls up & behind left end of "THE")
    addScrollStrip(gRib, {
      pts: [
        [-0.54, -0.245, -0.022],
        [-0.64, -0.268, -0.008],
        [-0.665, -0.345, 0.016],
        [-0.61, -0.415, 0.036],
        [-0.55, -0.418, 0.040]
      ],
      height: 0.114,
      segs: 24,
      frontMat: foldUnderMat,
      backMat: tailFrontMat,
      swallowStart: true
    });
    // 2. Front Banner 1 — "THE" (sweeps boldly diagonally UP-RIGHT beneath H & O)
    addScrollStrip(gRib, {
      pts: [
        [-0.56, -0.416, 0.040],
        [-0.45, -0.365, 0.060],
        [-0.35, -0.305, 0.058],
        [-0.26, -0.272, 0.044]
      ],
      height: 0.124,
      segs: 24,
      frontMat: matThe,
      backMat: ribbonBackMat
    });
    // 3. Tucked-under Z-fold pleat 1 (folds sharply back & down behind "THE" into "GOLDEN")
    addScrollStrip(gRib, {
      pts: [
        [-0.26, -0.272, 0.044],
        [-0.232, -0.286, 0.014],
        [-0.315, -0.346, -0.014],
        [-0.365, -0.394, 0.004],
        [-0.325, -0.406, 0.034]
      ],
      height: 0.122,
      segs: 24,
      frontMat: ribbonBackMat,
      backMat: foldUnderMat
    });
    // 4. Front Banner 2 — "GOLDEN" (proud sweeping central arch beneath O & V)
    addScrollStrip(gRib, {
      pts: [
        [-0.33, -0.405, 0.034],
        [-0.17, -0.352, 0.064],
        [ 0.00, -0.336, 0.068],
        [ 0.15, -0.356, 0.056],
        [ 0.255, -0.382, 0.038]
      ],
      height: 0.130,
      segs: 30,
      frontMat: matGolden,
      backMat: ribbonBackMat
    });
    // 5. Tucked-under Z-fold pleat 2 (folds sharply back & UP behind "GOLDEN" into "BROWN")
    addScrollStrip(gRib, {
      pts: [
        [ 0.255, -0.382, 0.038],
        [ 0.285, -0.368, 0.010],
        [ 0.195, -0.304, -0.014],
        [ 0.155, -0.264, 0.006],
        [ 0.205, -0.256, 0.038]
      ],
      height: 0.122,
      segs: 24,
      frontMat: ribbonBackMat,
      backMat: foldUnderMat
    });
    // 6. Front Banner 3 — "BROWN" (high crest under V/I sweeping gracefully DOWN-RIGHT under S)
    addScrollStrip(gRib, {
      pts: [
        [ 0.20, -0.256, 0.038],
        [ 0.33, -0.268, 0.060],
        [ 0.46, -0.312, 0.054],
        [ 0.58, -0.364, 0.036]
      ],
      height: 0.124,
      segs: 24,
      frontMat: matBrown,
      backMat: ribbonBackMat
    });
    // 7. Far-right curled-up swallowtail scroll tail (curls proudly UP & behind right end of "BROWN")
    addScrollStrip(gRib, {
      pts: [
        [ 0.575, -0.362, 0.036],
        [ 0.655, -0.350, 0.018],
        [ 0.670, -0.275, -0.006],
        [ 0.615, -0.222, -0.018],
        [ 0.545, -0.228, -0.024]
      ],
      height: 0.114,
      segs: 24,
      frontMat: tailFrontMat,
      backMat: foldUnderMat,
      swallowEnd: true
    });
    return gRib;
  };

  // Build BOTH angled openwork wings of the V so each side faces out toward High Street & reads left-to-right!
  //   Left wing (side = -1): left end at wall (cx - halfWallSpan, wallZ) -> right end at apex (cx, apexZ)
  //   Right wing (side = +1): left end at apex (cx, apexZ) -> right end at wall (cx + halfWallSpan, wallZ)
  for (const side of [-1, 1]) {
    const pLeft = side < 0 ? [cx - halfWallSpan, wallZ] : [cx, apexZ];
    const pRight = side < 0 ? [cx, apexZ] : [cx + halfWallSpan, wallZ];
    const vx = pRight[0] - pLeft[0];
    const vz = pRight[1] - pLeft[1];
    const wing = new THREE.Group();
    wing.name = side < 0 ? 'Hovis — The Golden Brown (NW wing)' : 'Hovis — The Golden Brown (SE wing)';
    place(wing, (pLeft[0] + pRight[0]) * 0.5, yCenter, (pLeft[1] + pRight[1]) * 0.5);
    wing.rotation.y = Math.atan2(-vz, vx);

    // Open wrought-iron horizontal carrier bars & vertical lattice pickets behind the cut-out letters
    const addBar = (bw, bh, bd, lx, ly, lz = -0.008) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), iron);
      m.position.set(lx, ly, lz);
      wing.add(m);
    };
    addBar(wingLen, 0.026, 0.022, 0, yTopBar - yCenter);
    addBar(wingLen, 0.026, 0.022, 0, yBotBar - yCenter);
    addBar(wingLen - 0.08, 0.018, 0.018, 0, yRibBar - yCenter);

    for (let i = 0; i <= 8; i++) {
      const lx = -wingLen * 0.45 + (i / 8) * (wingLen * 0.90);
      const hBar = (i === 0 || i === 8) ? 0.62 : 0.42;
      const cyBar = (i === 0 || i === 8) ? -0.10 : 0.00;
      addBar(0.013, hBar, 0.013, lx, cyBar);
    }

    // Subtle wrought-iron zigzag lattice inside the open frame (visible between & through H O V I S)
    const addLocalBrace = (pts) => {
      const c = new THREE.CatmullRomCurve3(pts.map(([px, py, pz]) => new THREE.Vector3(px, py, pz)));
      wing.add(new THREE.Mesh(new THREE.TubeGeometry(c, 12, 0.007, 6, false), iron));
    };
    addLocalBrace([[-0.64, -0.16, -0.008], [-0.28, 0.16, -0.008]]);
    addLocalBrace([[-0.28, 0.16, -0.008], [ 0.08, -0.16, -0.008]]);
    addLocalBrace([[ 0.08, -0.16, -0.008], [ 0.40, 0.16, -0.008]]);
    addLocalBrace([[ 0.40, 0.16, -0.008], [ 0.64, -0.16, -0.008]]);
    // Decorative iron scrollwork curls underneath the ribbon bar
    addLocalBrace([[-0.58, -0.42, -0.006], [-0.46, -0.50, -0.006], [-0.34, -0.44, -0.006]]);
    addLocalBrace([[ 0.34, -0.44, -0.006], [ 0.46, -0.50, -0.006], [ 0.58, -0.42, -0.006]]);

    // Mount all 5 freestanding 3D beveled gilt-gold letters "H O V I S" cleanly on the outward side of the lattice
    for (const ld of letterDefs) {
      const letterMesh = new THREE.Mesh(ld.geo, [goldFace, goldSide]);
      letterMesh.position.set(ld.lx, 0.02, 0.012);
      wing.add(letterMesh);
    }

    // Mount the 3D undulating "THE GOLDEN BROWN" scroll ribbon directly underneath H O V I S
    const rib = buildRibbonMesh();
    rib.position.z = 0.014;
    wing.add(rib);
  }
}

export function buildWestBakery(site,mats) {
  const shop = frontage(site,mats,'Owen West’s Bakery');
  const {root,place,box,wall,pipe,windowAt,front,pavement} = shop;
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
  hovisSign(shop,mats,w/2);
  setShadow(root,true,true);
  return root;
}
