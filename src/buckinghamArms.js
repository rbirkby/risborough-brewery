import * as THREE from 'three';
import {
  createBrickBox, createGableRoof, createHipRoof, createChimneyStack, createWindow,
  createDoor, createHangingSign, createDownpipe, addIronGutter, setShadow
} from './archHelpers.js';

// The Buckingham Arms at the Longwick Road fork, before its rebuilding in 1937.
// Plan from the 1897 sheet, elevations from SWOP photograph RHW40269 (1920s).
// The front (+Z) looks back down Duke Street and the tall gable (+X) stands on
// Longwick Road. The roof sign and the painted gable follow the photograph, though they
// may be later than 1905. The hanging sign's lettering is conjectural.
export function buildBuckinghamArms(site, mats, createFlowerWindowBox) {
  const g = new THREE.Group();
  g.name = 'Buckingham Arms';
  const { w, d, h: eave } = site;
  const front = d/2, east = w/2;
  const brick = 'brickRed';
  const apexZ = front - 3.7, apexY = 8.9;
  const backZ = front - 9.2, backY = 3.3;

  const add = (obj, x, y, z, turn = 0) => {
    obj.position.set(x, y, z);
    obj.rotation.y = turn;
    g.add(obj);
    return obj;
  };

  // One section, high at the front and sweeping low at the back, run the full width.
  const profile = new THREE.Shape();
  [[front, 0], [backZ, 0], [backZ, backY], [apexZ, apexY], [front, eave]]
    .forEach(([z, y], i) => profile[i ? 'lineTo' : 'moveTo'](-z, y));
  profile.closePath();
  const shell = new THREE.ExtrudeGeometry(profile, { depth: w, bevelEnabled: false });
  shell.translate(0, 0, -east);
  shell.rotateY(Math.PI/2);
  // Lay the front and back courses level. The extruder runs them up the wall.
  const { position, normal, uv } = shell.attributes;
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(normal.getX(i)) < .5) uv.setXY(i, position.getX(i), position.getY(i));
  }
  const body = new THREE.Mesh(shell, mats.makeScaledBrick(mats.sets[brick], .5, .5));
  body.userData.isSquareCollider = true;
  g.add(body);

  // Tiled slopes, each laid from the eave up to the ridge.
  for (const [z, y, turn] of [[front, eave, 0], [backZ, backY, Math.PI]]) {
    const run = Math.abs(z - apexZ), rise = apexY - y, overhang = .3;
    const length = Math.hypot(run, rise) * (1 + overhang/run);
    const slope = new THREE.Group();
    slope.position.set(0, apexY + .03, apexZ);
    slope.rotation.y = turn;
    const tiles = new THREE.Mesh(new THREE.BoxGeometry(w + .16, .05, length),
      mats.makeTiledMat(mats.sets.clayTile, (w + .16)/2.2, length/2, .84, .011));
    const pitch = Math.atan2(rise, run);
    tiles.rotation.x = pitch;
    tiles.position.set(0, -Math.sin(pitch)*length/2, Math.cos(pitch)*length/2);
    slope.add(tiles);
    g.add(slope);
  }
  const ridge = add(new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, w + .2, 8), mats.terracotta), 0, apexY + .05, apexZ);
  ridge.rotation.z = Math.PI/2;
  addIronGutter(g, mats, [-east, eave - .22, front + .36], [east, eave - .22, front + .36]);
  add(createDownpipe(eave - .3, mats), -east + .18, 0, front + .07);

  // Roof sign along the front eave, facing down Duke Street: three panels between
  // four posts with pointed caps, stayed back to the tiles.
  const signW = w - .3, signH = .86, signY = eave - .02, signZ = front + .16;
  const wood = mats.woodDark;
  add(new THREE.Mesh(new THREE.BoxGeometry(signW, signH, .05),
    [wood, wood, wood, wood, mats.signBuckinghamArmsRoof, wood]), 0, signY + signH/2, signZ);
  add(new THREE.Mesh(new THREE.BoxGeometry(signW, .05, .1), wood), 0, signY + signH + .02, signZ);
  for (let i = 0; i < 4; i++) {
    const x = signW*(i/3 - .5), postH = signH + .42;
    add(new THREE.Mesh(new THREE.BoxGeometry(.1, postH, .1), wood), x, signY - .15 + postH/2, signZ + .03);
    const top = signY - .15 + postH;
    add(new THREE.Mesh(new THREE.BoxGeometry(.16, .04, .16), wood), x, top, signZ + .03);
    add(new THREE.Mesh(new THREE.ConeGeometry(.08, .26, 4), wood), x, top + .15, signZ + .03, Math.PI/4);
    // From the back of the post to the roof 0.75 m behind it.
    const reach = .75, footY = eave + (reach - .16)*(apexY - eave)/3.7, headY = signY + signH - .06;
    const stay = add(new THREE.Mesh(new THREE.BoxGeometry(.03, .03, Math.hypot(reach, headY - footY)), mats.ironDark),
      x, (headY + footY)/2, signZ - reach/2);
    stay.rotation.x = -Math.atan2(headY - footY, reach);
  }

  // Lower range behind, its ridge running into the long rear slope.
  const wingW = 4.6, wingH = 3.1, wingRise = 2.4;
  const wingX = east - .03 - wingW/2, end = -front;
  const wing = add(createBrickBox(wingW, wingH, backZ - end + .1, mats, brick), wingX, wingH/2, (backZ + end + .1)/2);
  wing.userData.isSquareCollider = true;
  const meet = apexZ - (apexY - wingH - wingRise) * (apexZ - backZ)/(apexY - backY);
  add(createGableRoof({
    width: wingW, length: meet - end, pitchHeight: wingRise, overhangX: .02, overhangZ: .04,
    mats, roofSet: 'clayTile', gableBrickType: brick
  }), wingX, wingH, (meet + end)/2);

  // Large stacks at either end of the front range and two slender ones behind.
  for (const [x, z, cw, cd, top, pots, base] of [
    [east - 1.1, apexZ + .55, 1.15, 1.0, 10.7, 1, 8.2],
    [-east + .62, apexZ + .55, 1.05, .9, 10.2, 2, 8.2],
    [east - 1.5, apexZ - 1.5, .6, .6, 10.0, 1, 7.2],
    // against the Longwick Road wall, at the far end
    [east - .38, end + .4, .62, .66, 6.5, 1, wingH + .3]
  ]) add(createChimneyStack({ w: cw, d: cd, h: top - base, pots, mats }), x, base, z);

  // Duke Street elevation. The brick pier between the bays carries two
  // adverts. Retain the existing entrance around the corner on the gable.
  const white = mats.whitePaint;
  const shadow = new THREE.MeshStandardMaterial({color:'#100e0e'});
  const glass = new THREE.MeshStandardMaterial({color:'#96afbc',transparent:true,
    opacity:.085,roughness:.14,metalness:.3,depthWrite:false});
  const linen = new THREE.MeshStandardMaterial({color:'#e3dbc6',roughness:.97});
  const bw=2.64, bd=1.17, sill=.88, head=2.54;
  function bayLight(x,z,rotation,width,split,curtain,lift=0) {
    const frame=add(new THREE.Group(),x,sill,z,rotation);
    const height=head-sill-.14;
    function rail(mat,x,y,z,w,h,d) {
      const bar=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
      bar.position.set(x,y,z);
      frame.add(bar);
    }
    rail(shadow,0,height/2,-.102,width,height,.015);
    for (const side of [-1,1]) {
      rail(wood,side*(width/2-.054),height/2,-.024,.108,height,.13);
      rail(white,side*(width/2-.132),height/2,-.01,.049,height,.041);
    }
    for (const y of [.035,height-.035]) rail(white,0,y,-.01,width-.20,.07,.04);
    // The lower leaf runs behind the upper one. Both meeting rails are
    // visible when the sash is raised, as on the right-hand bay.
    const halfHeight=height/2;
    for(const lower of [false,true]) {
      const y=lower ? lift : halfHeight, depth=lower ? -.032 : -.006;
      const pane=new THREE.Mesh(new THREE.PlaneGeometry(width-.26,halfHeight-.05),glass);
      pane.position.set(0,y+halfHeight/2,depth-.014);
      frame.add(pane);
      rail(white,0,lower ? y+halfHeight : y,depth,width-.21,.046,.025);
      if (lower && lift) rail(white,0,y,depth,width-.21,.048,.024);
      if (split && (!lower || lift)) rail(white,0,y+halfHeight/2,depth,.035,halfHeight,.024);
    }
    if (curtain) {
      const half=curtain==='net';
      const length=height*(half ? .43 : .94);
      const fabric=new THREE.PlaneGeometry((width-.28)*(half?1:.35),length,56,1);
      const p=fabric.attributes.position;
      for(let i=0;i<p.count;i++) {
        p.setZ(i,.011*Math.sin(66*p.getX(i)));
      }
      fabric.computeVertexNormals();
      const cloth=new THREE.Mesh(fabric,linen);
      cloth.position.set(half?0:(width-.28)*.32,.053+length/2,-.065);
      frame.add(cloth);
    }

  }

  for (const side of [-1,1]) {
    const x=side*2.02;
    const upper=add(createWindow({w:1.06,h:1.47,mats,hasArchLintel:false,
      lift:side<0 ? .17 : .09,bars:[[-.22,0,.024,.59],[0,0,.024,.59],[.22,0,.024,.59],[0,0,.86,.024]]
    }),x,4.055,front+.02);
    const cap=createBrickBox(1.22,.124,.08,mats,brick);
    add(cap,x,upper.position.y+.805,front-.036);
    const base=add(createBrickBox(bw,sill,bd,mats,brick),x,sill/2,front+bd/2);
    base.userData.isSquareCollider=true;
    add(new THREE.Mesh(new THREE.BoxGeometry(bw+.10,.085,bd+.065),wood),x,sill,front+bd/2);
    bayLight(x,front+bd,0,bw,true,side>0?'net':'drawn',side>0 ? .245 : 0);
    for(const end of [-1,1]) {
      bayLight(x+end*bw/2,front+bd/2,end*Math.PI/2,bd,false,side>0?'net':'drawn');
    }
    add(createHipRoof({width:bw,depth:bd*2,pitchHeight:.635,ridgeLength:.19,
      overhang:.09,mats,roofSet:'clayTile',soffitMat:wood,rollMat:mats.ironDark,hipRadius:.033}),x,head,front);

    const potX=side*.36, potZ=front+1.01;
    add(new THREE.Mesh(new THREE.CylinderGeometry(.094,.17,.32,12),mats.stone),potX,.235,potZ);
    add(new THREE.Mesh(new THREE.CylinderGeometry(.29,.125,.25,16),mats.ironDark),potX,.52,potZ);
    add(createFlowerWindowBox({w:.36,h:.044,d:.33,boxMat:mats.gardenSoil,
      mats,seed:819+side,palette:'hotel'}),potX,.605,potZ);
  }

  // Only TEAS can be read clearly. Echo the roof lettering on the two
  // smaller trade boards while the original wording is unknown.
  function notice(x,y,width,height,text,colour) {
    const canvas=document.createElement('canvas');
    canvas.width=512;
    canvas.height=440;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=colour;
    ctx.fillRect(0,0,512,440);
    ctx.fillStyle=ctx.strokeStyle='#f7eace';
    ctx.lineWidth=15;
    ctx.strokeRect(12,12,488,416);
    ctx.translate(256,220);
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    if(text==='TEAS') {
      ctx.font='bold 358px sans-serif';
      ctx.fillText(text,0,12,433);
    } else {
      ctx.rotate(-.23);
      ctx.font='bold italic 116px Georgia, serif';
      ctx.fillText('A·B·C',0,-75,346);
      ctx.font='bold italic 174px Georgia, serif';
      ctx.fillText(text,0,62,409);
    }
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=8;
    add(new THREE.Mesh(new THREE.BoxGeometry(width+.052,height+.052,.084),wood),x,y,front+.044);
    add(new THREE.Mesh(new THREE.PlaneGeometry(width,height),
      new THREE.MeshStandardMaterial({map,roughness:.49})),x,y,front+.088);
  }
  notice(0,3.61,1.02,.66,'Ales','#593126');
  notice(0,2.92,.91,.54,'Stout','#293932');
  notice(east-.68,3.02,1.02,.53,'TEAS','#342824');
  const oval=add(new THREE.Mesh(new THREE.SphereGeometry(1,24,16),mats.bronzeBell),0,4.45,front+.067);
  oval.scale.set(.206,.31,.093);
  add(new THREE.Mesh(new THREE.BoxGeometry(.46,.78,.06),wood),east-.64,1.72,front+.04);
  add(new THREE.Mesh(new THREE.BoxGeometry(.40,.70,.016),linen),east-.64,1.72,front+.075);

  // Gable: attic sash, two pairs of windows behind and the door of the rear range.
  const wall = east + .02, faceEast = Math.PI/2;
  add(createWindow({ w: .85, h: 1.35, lift: .15, mats }), wall, 7.1, apexZ, faceEast);
  add(createWindow({ w: 1.0, h: 1.4, lift: .26, mats }), wall, 3.95, front - 6.0, faceEast);
  add(createWindow({ w: 1.0, h: 1.35, lift: .14, mats }), wall, 1.55, front - 1.6, faceEast);
  add(createWindow({ w: 1.0, h: 1.3, lift: .2, mats }), wall, 1.45, front - 5.7, faceEast);
  add(createDoor({ w: .85, h: 1.85, mats, doorMat: mats.woodDark, hasStep: false }), wall - .03, .06, front - 9.9, faceEast);
  add(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), mats.paintBuckinghamArmsGable), east + .006, 5.5, front - 3.65, faceEast);
  add(new THREE.Mesh(new THREE.PlaneGeometry(2.05, .833), mats.paintTeaGardens), east + .006, 3.98, front - 1.55, faceEast);

  // Hung from the front corner over the road, square to anyone coming up Duke Street.
  add(createHangingSign(mats.signBuckinghamArmsHanging, mats, { arm: 1.5 }), east, 5.8, front - .85, faceEast);

  setShadow(g, true, true);
  return g;
}
