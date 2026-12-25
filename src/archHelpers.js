import * as THREE from 'three';
import { FLEMISH_BOND } from './textures.js';

// Shared 2D Oriented Bounding Box (OBB) collision registry for accurate walking around rotated historic buildings!
export class ColliderRegistry {
  constructor() {
    this.boxes = [];
    this.convex = [];
  }

  addOBB(cx, cz, halfW, halfD, rotY = 0, label = '') {
    this.boxes.push({
      cx,
      cz,
      halfW: Math.max(0.05, halfW),
      halfD: Math.max(0.05, halfD),
      cos: Math.cos(rotY),
      sin: Math.sin(rotY),
      label
    });
  }

  // Register a Mesh's exact oriented 2D footprint in world space (handles arbitrary parent rotations cleanly!)
  addFromObject(obj, shrink = 0.06, label = '') {
    obj.updateWorldMatrix(true, false);
    if (!obj.geometry) return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    const lb = obj.geometry.boundingBox;
    if (!lb || lb.isEmpty()) return;

    const localCenter = new THREE.Vector3();
    const localSize = new THREE.Vector3();
    lb.getCenter(localCenter);
    lb.getSize(localSize);

    const worldPos = localCenter.applyMatrix4(obj.matrixWorld);
    const scale = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const tmpPos = new THREE.Vector3();
    obj.matrixWorld.decompose(tmpPos, quat, scale);

    // Extract world Y rotation (local +X projected onto XZ plane)
    const xAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
    const rotY = Math.atan2(-xAxis.z, xAxis.x);

    const halfW = (localSize.x * Math.abs(scale.x)) * 0.5 - shrink;
    const halfD = (localSize.z * Math.abs(scale.z)) * 0.5 - shrink;
    this.addOBB(worldPos.x, worldPos.z, halfW, halfD, rotY, label);
  }

  // Outward unit normals for a convex footprint, clockwise on the XZ plan.
  addConvex(points) {
    this.convex.push(points.map(({ x, z }, i) => {
      const next = points[(i + 1) % points.length];
      const dx = next.x - x, dz = next.z - z;
      const length = Math.hypot(dx, dz);
      return { x, z, nx: dz / length, nz: -dx / length };
    }));
  }

  // Resolve horizontal movement for a player circle of radius r.
  resolve(x, z, r = 0.42) {
    let nx = x;
    let nz = z;
    for (let pass = 0; pass < 3; pass++) {
      for (const edges of this.convex) {
        // A point beyond any offset wall is clear. Otherwise push the
        // walker out along the nearest wall, including at an oblique join.
        let nearest, depth = Infinity;
        for (const edge of edges) {
          const gap = (nx - edge.x) * edge.nx + (nz - edge.z) * edge.nz;
          if (gap >= r) { nearest = null; break; }
          if (r - gap < depth) {
            nearest = edge;
            depth = r - gap;
          }
        }
        if (nearest) {
          nx += depth * nearest.nx;
          nz += depth * nearest.nz;
        }
      }
      for (const b of this.boxes) {
        const dx = nx - b.cx;
        const dz = nz - b.cz;

        // World delta -> Box local frame (for rotation.y = rotY, local +X = (cos, -sin), local +Z = (sin, cos))
        const lx = dx * b.cos - dz * b.sin;
        const lz = dx * b.sin + dz * b.cos;

        const clx = Math.max(-b.halfW, Math.min(lx, b.halfW));
        const clz = Math.max(-b.halfD, Math.min(lz, b.halfD));
        const ox = lx - clx;
        const oz = lz - clz;
        const distSq = ox * ox + oz * oz;

        if (distSq < r * r) {
          let plx = lx;
          let plz = lz;
          if (distSq > 1e-6) {
            const d = Math.sqrt(distSq);
            const push = r - d;
            plx += (ox / d) * push;
            plz += (oz / d) * push;
          } else {
            // Inside box: push out nearest local edge
            const dRight = b.halfW - lx;
            const dLeft = lx + b.halfW;
            const dFront = b.halfD - lz;
            const dBack = lz + b.halfD;
            const m = Math.min(dRight, dLeft, dFront, dBack);
            if (m === dRight) plx = b.halfW + r;
            else if (m === dLeft) plx = -b.halfW - r;
            else if (m === dFront) plz = b.halfD + r;
            else plz = -b.halfD - r;
          }
          // Box local -> World coordinates
          nx = b.cx + plx * b.cos + plz * b.sin;
          nz = b.cz - plx * b.sin + plz * b.cos;
        }
      }
    }
    return { x: nx, z: nz };
  }
}

// Mark fine detail (glass, ivy, lamps, rails, hardware) so later setShadow(root) cannot re-enable casting.
export function markDetailNoShadow(obj) {
  obj.userData.skipShadow = true;
  obj.traverse((child) => {
    child.userData.skipShadow = true;
    if (child.isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });
  return obj;
}

export function setShadow(obj, cast = true, receive = true) {
  obj.traverse((child) => {
    if (!child.isMesh) return;
    if (child.userData.skipShadow) {
      child.castShadow = false;
      child.receiveShadow = false;
      return;
    }
    child.castShadow = cast;
    child.receiveShadow = receive;
  });
  return obj;
}

// After assembly: keep shadows on large solids only — strip transparent / alpha-tested detail casters.
export function stripDetailShadows(root) {
  root.traverse((child) => {
    if (!child.isMesh) return;
    if (child.userData.skipShadow) {
      child.castShadow = false;
      child.receiveShadow = false;
      return;
    }
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.transparent || (m.alphaTest && m.alphaTest > 0)) {
        child.userData.skipShadow = true;
        child.castShadow = false;
        child.receiveShadow = false;
        return;
      }
    }
  });
  return root;
}

// Create a properly scaled brick wall box
export function createBrickBox(w, h, d, mats, brickType = 'brickRed') {
  const set = mats.sets[brickType] || mats.sets.brickRed;
  const rx = Math.max(0.5, w / 2.2);
  const ry = Math.max(0.5, h / 1.9);
  const rz = Math.max(0.5, d / 2.2);
  const matX = mats.makeScaledBrick(set, rz, ry);
  const matZ = mats.makeScaledBrick(set, rx, ry);
  const matTop = mats.stone;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    [matX, matX, matTop, matTop, matZ, matZ]
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Run one set of courses over every Flemish bond face of a w by d house, so the brick
// size and joints carry on from wall to gable, plinth, dormers and stack. A whole
// number of stretcher and header pairs fits the front and the sides.
export function layFlemishBond(house, w, d, mats,
  sets = [mats.sets.brickFlemish, mats.sets.brickFlemishRed, mats.sets.brickFlemishMarket]) {
  const { units, width } = FLEMISH_BOND;
  const repeats = length => Math.round(length * units / width) / units;
  const [acrossX, acrossZ] = [repeats(w) / w, repeats(d) / d];
  const flemishSet = mat => sets.find(set => mat.map?.source === set.map.source);
  const toHouse = new THREE.Matrix4(), point = new THREE.Vector3(), normal = new THREE.Vector3();
  const turn = new THREE.Matrix3();
  house.updateMatrixWorld(true);
  const inverse = house.matrixWorld.clone().invert();
  house.traverse(obj => {
    if (!obj.isMesh || obj.userData.hasOwnBond) return;
    const set = [].concat(obj.material).map(flemishSet).find(Boolean);
    if (!set) return;
    const { position, normal: normals, uv } = obj.geometry.attributes;
    toHouse.multiplyMatrices(inverse, obj.matrixWorld);
    turn.getNormalMatrix(toHouse);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(toHouse);
      normal.fromBufferAttribute(normals, i).applyMatrix3(turn);
      const [nx, ny, nz] = normal.toArray().map(Math.abs);
      const u = nx > nz ? (point.z + d / 2) * acrossZ : (point.x + w / 2) * acrossX;
      // Ledges show the tops of their bricks, so their courses run back into the wall.
      uv.setXY(i, u, (ny > Math.max(nx, nz) ? point.z : point.y) / set.height);
    }
    uv.needsUpdate = true;
    const brick = mats.makeScaledBrick(set, 1, 1, 0.92);
    obj.material = Array.isArray(obj.material)
      ? obj.material.map(mat => flemishSet(mat) ? brick : mat)
      : brick;
  });
}

// Stencil-portal recessed window system: punches a true 3D depth recess behind any flat solid wall so
// non-bay wooden window frames sit genuinely inset 7.5 cm behind the brickwork with real parallax reveals,
// while respecting all foreground occluders and keeping proud stone sills outside the opening.
let _nextWindowPortalId = 0;
export const RECESSED_WINDOW_ORDER = 5000;

const _portalMarkMat = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false,
  depthTest: true,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.ReplaceStencilOp
});

const _portalResetMat = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false,
  depthTest: false,
  stencilWrite: true,
  stencilRef: 0,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilFail: THREE.ReplaceStencilOp,
  stencilZFail: THREE.ReplaceStencilOp,
  stencilZPass: THREE.ReplaceStencilOp
});

// Pushes the depth buffer back across the full stencil aperture even at steep
// downward or oblique viewing angles (where the curtain backing quad would be missed).
const _portalDepthClearMat = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: true,
  depthTest: true,
  depthFunc: THREE.AlwaysDepth,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.EqualStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.KeepStencilOp
});

const _portalBackingCache = new WeakMap();
export function getPortalBackingMat(baseMat) {
  if (!baseMat) return baseMat;
  let cached = _portalBackingCache.get(baseMat);
  if (cached) return cached;
  cached = baseMat.clone();
  cached.depthTest = true;
  cached.depthFunc = THREE.AlwaysDepth;
  cached.depthWrite = true;
  cached.stencilWrite = true;
  cached.stencilRef = 1;
  cached.stencilFunc = THREE.EqualStencilFunc;
  cached.stencilFail = THREE.KeepStencilOp;
  cached.stencilZFail = THREE.KeepStencilOp;
  cached.stencilZPass = THREE.KeepStencilOp;
  _portalBackingCache.set(baseMat, cached);
  return cached;
}

const _portalRevealCache = new WeakMap();
function getPortalRevealMat(baseMat) {
  if (!baseMat) return baseMat;
  let cached = _portalRevealCache.get(baseMat);
  if (cached) return cached;
  cached = baseMat.clone();
  cached.depthTest = true;
  // At an oblique angle the backing no longer covers the full aperture.
  // Replace the remaining wall depth wherever the stencil admits a jamb.
  // Only the inward faces can be visible from outside the opening.
  cached.side = THREE.FrontSide;
  cached.depthFunc = THREE.AlwaysDepth;
  cached.depthWrite = true;
  cached.stencilWrite = true;
  cached.stencilRef = 1;
  cached.stencilFunc = THREE.EqualStencilFunc;
  cached.stencilFail = THREE.KeepStencilOp;
  cached.stencilZFail = THREE.KeepStencilOp;
  cached.stencilZPass = THREE.KeepStencilOp;
  _portalRevealCache.set(baseMat, cached);
  return cached;
}

function makeApertureGeo(w, h, pad = 0, arched = false) {
  if (!arched) return new THREE.PlaneGeometry(w + pad * 2, h + pad * 2);
  const hw = w / 2 + pad;
  const hh = h / 2;
  const r = w / 2 + pad;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh - pad);
  shape.lineTo(hw, -hh - pad);
  shape.lineTo(hw, hh);
  shape.absarc(0, hh, r, 0, Math.PI, false);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 24);
}

const _defaultRevealMat = new THREE.MeshStandardMaterial({
  color: '#a19989',
  roughness: 0.94,
  metalness: 0.0
});

const windowFrames = new WeakMap();

// Match each opening to its actual wall after assembling the street. Different
// builders position their window groups slightly proud of the masonry.
export function finishWindowReveals(scene, mats) {
  const sources = new Set(Object.entries(mats.sets)
    .filter(([key]) => key.startsWith('brick')).map(([,set]) => set.map.source));
  const isWall = mat => sources.has(mat.map?.source) || /^(brick|creamRender)/.test(mat.userData.finish);
  const walls = [], windows = [], sills = [];
  scene.updateMatrixWorld(true);
  scene.traverse(obj => {
    if (windowFrames.has(obj)) windows.push(obj);
    if (obj.isMesh && obj.userData.isStoneSill) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const sBounds = obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld);
      const sOut = new THREE.Vector3().setFromMatrixColumn(obj.matrixWorld, 2).normalize();
      sills.push({ obj, bounds: sBounds.expandByScalar(0.065), out: sOut });
    }
    if (!obj.isMesh || !obj.geometry.attributes.uv) return;
    if (!obj.userData.isWindowWall && ![].concat(obj.material).some(isWall)) return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    const bounds = obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld);
    walls.push({obj,bounds:bounds.expandByScalar(.1)});
  });
  const extendBottom = (mesh, hSpan, drop) => {
    const pos = mesh.geometry.attributes.position;
    if (!pos) return;
    const thresh = -hSpan * 0.25;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      if (py < thresh) pos.setY(i, py - drop);
    }
    pos.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
  };
  for (const mark of windows) {
    const {parts,reveals,botRev,w:winW,h:winH,faceZ,apertureZ,depthClear,backing,reset} = windowFrames.get(mark);
    const centre = new THREE.Vector3().setFromMatrixPosition(mark.matrixWorld);
    const out = new THREE.Vector3().setFromMatrixColumn(mark.matrixWorld,2);
    const scale = out.length();
    out.normalize();
    const ray = new THREE.Raycaster(centre.clone().addScaledVector(out,.04),out.negate(),0,.14);
    const nearby = walls.filter(w => w.bounds.containsPoint(centre)).map(w => w.obj);
    const hit = ray.intersectObjects(nearby,false)[0];
    const wallZ = hit ? apertureZ + (.04-hit.distance)/scale : faceZ+.02;
    for (const part of parts) part.position.z += wallZ - .075/scale - faceZ;
    // Start the cut at the wall, independent of the builder's group offset.
    // Keep a millimetre of clearance for the stencil depth test.
    if (hit) {
      const shift = wallZ + .001/scale - apertureZ;
      for (const mesh of [mark,reset,depthClear,backing,...reveals]) {
        mesh.position.z += shift;
        mesh.updateMatrixWorld(true);
      }
    }

    // If this recessed opening rests on a stone window cill, let the 3D stone cill itself form
    // the entire base of the opening (no brick bottom reveal beneath the recessed wooden frame!).
    const outDir = new THREE.Vector3().setFromMatrixColumn(mark.matrixWorld, 2).normalize();
    const botWorld = new THREE.Vector3(0, -winH / 2, 0).applyMatrix4(mark.matrixWorld);
    const matchedSills = sills.filter(s =>
      (s.obj.parent === mark.parent && Math.abs(s.obj.position.y - (mark.position.y - winH / 2)) < 0.16) ||
      (s.out.dot(outDir) > 0.9 && s.bounds.containsPoint(botWorld))
    );
    let activeReveals = reveals;
    if (matchedSills.length > 0 && botRev) {
      botRev.visible = false;
      activeReveals = reveals.filter(r => r !== botRev);
      // Extend the opening & side jamb reveals slightly into the stone cill thickness so no
      // sliver of brick wall shows between the recessed window frame and the sloped cill top.
      const padBot = 0.036 / scale;
      extendBottom(mark, winH, padBot);
      extendBottom(reset, winH, padBot);
      extendBottom(backing, winH, padBot);
      for (const rev of activeReveals) {
        if (rev.rotation.y) extendBottom(rev, winH, padBot);
      }
      for (const { obj: sillObj } of matchedSills) {
        sillObj.renderOrder = RECESSED_WINDOW_ORDER;
        if (sillObj.userData.alignOut != null && sillObj.parent === mark.parent) {
          const dims = sillObj.userData.sillDims;
          if (hit) {
            sillObj.position.z = wallZ - (dims.d / 2 - sillObj.userData.alignOut) / scale;
          }
          sillObj.position.y = mark.position.y - winH / 2 - (dims.h / 2 - 0.003) / scale;
          sillObj.updateMatrixWorld(true);
        }
      }
    }
    if (!hit?.uv) continue;

    // Unfold the jambs onto the facade triangle so the brick courses and
    // mortar joints turn the corner without stretching or restarting.
    const material = hit.object.material;
    const wall = Array.isArray(material) ? material[hit.face.materialIndex] : material;
    if (!hit.object.userData.isWindowWall && !isWall(wall)) continue;
    const {position,uv} = hit.object.geometry.attributes;
    const indices = [hit.face.a,hit.face.b,hit.face.c];
    const vertices = indices.map(i => new THREE.Vector3().fromBufferAttribute(position,i)
      .applyMatrix4(hit.object.matrixWorld));
    const coords = indices.map(i => new THREE.Vector2().fromBufferAttribute(uv,i));
    const inverse = mark.matrixWorld.clone().invert();
    const p = new THREE.Vector3(), tex = new THREE.Vector2();
    for (const rev of activeReveals) {
      // The arch soffit uses the inside of a cylinder, unlike the flat jambs.
      const finish = getPortalRevealMat(wall);
      if (rev.material.side === THREE.BackSide) {
        rev.material = finish.clone();
        rev.material.side = THREE.BackSide;
      } else {
        rev.material = finish;
      }
      const attr = rev.geometry.attributes;
      const local = inverse.clone().multiply(rev.matrixWorld);
      for (let i=0;i<attr.position.count;i++) {
        p.fromBufferAttribute(attr.position,i).applyMatrix4(local);
        const depth = wallZ-mark.position.z-p.z;
        if (rev.rotation.y) p.x += Math.sign(p.x)*depth;
        else p.y += Math.sign(p.y)*depth;
        p.z = wallZ-mark.position.z;
        p.applyMatrix4(mark.matrixWorld);
        THREE.Triangle.getInterpolation(p,...vertices,...coords,tex);
        attr.uv.setXY(i,tex.x,tex.y);
      }
    }
  }
}

export function attachWindowRecess(g, {
  w,
  h,
  backingMat,
  revealMat = null,
  apertureZ = 0.002,
  recessDepth = .19,
  x = 0,
  y = 0,
  arched = false,
  markBacking = true
}) {
  const order = 200 + (_nextWindowPortalId++) * 4;
  const rMat = getPortalRevealMat(revealMat || _defaultRevealMat);

  // 1. Mark visible aperture pixels in stencil buffer (respects all foreground occluders!)
  const mark = new THREE.Mesh(makeApertureGeo(w, h, 0, arched), _portalMarkMat);
  mark.position.set(x, y, apertureZ);
  mark.renderOrder = order;
  mark.castShadow = false;
  mark.receiveShadow = false;
  g.add(mark);

  // 2. Push depth buffer back across the full stencil aperture (even at steep angles),
  //    then draw interior/curtains ONLY inside stencil == 1
  const depthClear = new THREE.Mesh(
    makeApertureGeo(w, h, 0.85, false),
    _portalDepthClearMat
  );
  depthClear.position.set(x, y, apertureZ - recessDepth - 0.002);
  depthClear.renderOrder = order + 1;
  depthClear.castShadow = false;
  depthClear.receiveShadow = false;
  g.add(depthClear);

  const backing = new THREE.Mesh(
    makeApertureGeo(w, h, 0.04, arched),
    getPortalBackingMat(backingMat)
  );
  backing.position.set(x, y, apertureZ - recessDepth);
  backing.renderOrder = order + 1;
  backing.castShadow = false;
  backing.receiveShadow = false;
  if (markBacking) {
    backing.userData.isWindowBacking = true;
    backing.userData.isPortalBacking = true;
  }
  g.add(backing);

  // 3. Inward-facing masonry reveal walls (stencil-clipped to aperture == 1 so zero outward protrusion!)
  const midZ = apertureZ - recessDepth * 0.5;
  const leftRev = new THREE.Mesh(new THREE.PlaneGeometry(recessDepth, h), rMat);
  leftRev.rotation.y = Math.PI / 2;
  leftRev.position.set(x - w / 2, y, midZ);
  leftRev.renderOrder = order + 2;
  g.add(leftRev);

  const rightRev = new THREE.Mesh(new THREE.PlaneGeometry(recessDepth, h), rMat);
  rightRev.rotation.y = -Math.PI / 2;
  rightRev.position.set(x + w / 2, y, midZ);
  rightRev.renderOrder = order + 2;
  g.add(rightRev);

  const reveals = [leftRev,rightRev];
  if (arched) {
    const rMatBack = rMat.clone();
    rMatBack.side = THREE.BackSide;
    const archSoffit = new THREE.Mesh(
      new THREE.CylinderGeometry(w / 2, w / 2, recessDepth, 24, 1, true, -Math.PI / 2, Math.PI),
      rMatBack
    );
    archSoffit.rotation.x = -Math.PI / 2;
    archSoffit.position.set(x, y + h / 2, midZ);
    archSoffit.renderOrder = order + 2;
    g.add(archSoffit);
    reveals.push(archSoffit);
  } else {
    const topRev = new THREE.Mesh(new THREE.PlaneGeometry(w, recessDepth), rMat);
    topRev.rotation.x = Math.PI / 2;
    topRev.position.set(x, y + h / 2, midZ);
    topRev.renderOrder = order + 2;
    g.add(topRev);
    reveals.push(topRev);
  }

  const botRev = new THREE.Mesh(new THREE.PlaneGeometry(w, recessDepth), rMat);
  botRev.rotation.x = -Math.PI / 2;
  botRev.position.set(x, y - h / 2, midZ);
  botRev.renderOrder = order + 2;
  g.add(botRev);

  // 4. Immediately clear stencil to 0 so no other window can ever see stale stencil bits
  const reset = new THREE.Mesh(makeApertureGeo(w, h, 0.02, arched), _portalResetMat);
  reset.position.set(x, y, apertureZ);
  reset.renderOrder = order + 3;
  reset.castShadow = false;
  reset.receiveShadow = false;
  g.add(reset);

  // Capture only the joinery and glazing added by this window builder.
  // Projecting sills, lintels and flower boxes stay at the facade.
  reveals.push(botRev);
  const start = g.children.length;
  return (faceZ = apertureZ-.022, proppedOpen = false) => {
    const parts = proppedOpen ? [] : g.children.slice(start).filter(o =>
      o.isGroup || o.renderOrder === RECESSED_WINDOW_ORDER || o.material?.transparent);
    windowFrames.set(mark,{parts, reveals, botRev, w, h, faceZ, apertureZ, depthClear, backing, reset});
  };
}

// Lead strips dividing each light into small upright panes, as one flat mesh
const _leadMat = new THREE.MeshStandardMaterial({ color: '#41464b', roughness: 0.7, metalness: 0.3 });
// panes gives the number across and up each light. Those are spaced evenly between the
// frame and mullions that createWindow draws; otherwise the panes are of a usual size.
function createLeading(w, h, lights, transom, panes) {
  const position = [], normal = [], uv = [], index = [];
  const strip = (x0, x1, y0, y1) => {
    const n = position.length / 3;
    position.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    normal.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const half = 0.005, light = w / lights;
  const frame = panes ? 0.075 : 0, mullion = panes ? 0.034 : 0;
  const rows = transom ? [[-h / 2, (transom - 0.5) * h], [(transom - 0.5) * h, h / 2]] : [[frame - h / 2, h / 2 - frame]];
  for (const [bottom, top] of rows) {
    for (let i = 0; i < lights; i++) {
      const left = i * light - w / 2 + (i ? mullion : frame);
      const right = (i + 1) * light - w / 2 - (i < lights - 1 ? mullion : frame);
      const across = panes?.[0] ?? Math.max(2, Math.round(light / 0.15));
      for (let k = 1; k < across; k++) {
        const x = left + k * (right - left) / across;
        strip(x - half, x + half, bottom, top);
      }
    }
    const up = panes?.[1] ?? Math.max(2, Math.round((top - bottom) / 0.19));
    for (let k = 1; k < up; k++) {
      const y = bottom + k * (top - bottom) / up;
      strip(-w / 2, w / 2, y - half, y + half);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  return new THREE.Mesh(geo, _leadMat);
}

const _netMat = new THREE.MeshStandardMaterial({ color: '#d9d4c6', roughness: 0.96 });

// Recessed Architectural Window (wooden frame genuinely inset 7.5 cm behind brickwork reveal, with proud stone sill!)
export function createWindow({
  w = 1.15,
  h = 1.65,
  style = 'sash', // 'sash' | 'diamond' | 'casement' | 'leaded' | 'louvre'
  mats,
  lights = 1,
  transom = 0, // height of a crossbar, as a fraction of the window
  panes = null, // leaded panes [across, up] in each light
  leadMat = _leadMat,
  frameMat = null,
  hasArchLintel = true,
  hasCurtains = false,
  hasSill = true,
  sillMat = null,
  lift = 0, // raise the lower sash by this many metres
  drop = 0, // lower the upper sash by this many metres
  bars = null, // glazing bars as [x, y, width, height] from the middle, instead of the painted ones.
    // An open window repeats them on each sash, from the middle of the sash
  blinds = null // pale blinds or nets, placed the same way
}) {
  const g = new THREE.Group();
  const fMat = frameMat || (style === 'diamond' ? mats.woodDark : mats.whitePaint);
  const glassMat = style === 'diamond' ? mats.windowGlassDiamond
    : style === 'leaded' || bars ? mats.windowGlassPlain : mats.windowGlassSash;

  // Recessed interior backing & 3D brick reveal (frame sits genuinely inset 7.5 cm behind wall face!)
  const backingMat = style === 'louvre'
    ? mats.ironDark
    : (hasCurtains
      ? (mats.windowCurtainBacking || mats.windowInteriorBacking || mats.ironDark)
      : (mats.windowInteriorBacking || mats.ironDark));
  const seatFrame = attachWindowRecess(g, {
    w,
    h,
    backingMat,
    apertureZ: 0.002,
    markBacking: style !== 'louvre'
  });

  // Wooden frame inset 7.5 cm behind brick face
  const frameT = 0.075;
  const depth = 0.022;
  const frameZ = -0.051;
  const addRecessed = (mesh) => {
    mesh.renderOrder = RECESSED_WINDOW_ORDER;
    g.add(mesh);
    return mesh;
  };

  const topBar = addRecessed(new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, frameT, depth), fMat));
  topBar.position.set(0, h / 2 - frameT / 2, frameZ);

  const botBar = addRecessed(new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, frameT, depth), fMat));
  botBar.position.set(0, -h / 2 + frameT / 2, frameZ);

  const leftBar = addRecessed(new THREE.Mesh(new THREE.BoxGeometry(frameT, h, depth), fMat));
  leftBar.position.set(-w / 2 + frameT / 2, 0, frameZ);

  const rightBar = addRecessed(new THREE.Mesh(new THREE.BoxGeometry(frameT, h, depth), fMat));
  rightBar.position.set(w / 2 - frameT / 2, 0, frameZ);

  // Deep weathered stone window cill forming the full base of the window opening
  // (extends 16 cm back into the wall beneath the recessed wooden frame & projects 10 cm proud)
  if (hasSill) {
    const sill = createStoneSill(w + 0.22, 0.105, 0.26, mats, { mat: sillMat, alignOut: 0.10 });
    sill.position.set(0, -h / 2 - 0.050, -0.030);
    g.add(sill);
  }

  // Flush segmental brick arch / stone lintel above opening
  if (hasArchLintel) {
    const lintelMat = style === 'diamond' ? mats.brickChimney : mats.stone;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.20, 0.18, 0.020), lintelMat);
    lintel.position.set(0, h / 2 + 0.088, -0.024);
    g.add(lintel);
  }

  // Interior glazing or recessed louvres
  if (style === 'louvre') {
    const slats = Math.max(6, Math.round(h / 0.14));
    for (let i = 0; i < slats; i++) {
      const sy = -h / 2 + 0.12 + (i / (slats - 1)) * (h - 0.24);
      const slat = addRecessed(new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.075, 0.022), mats.woodDark));
      slat.position.set(0, sy, -0.050);
      slat.rotation.x = 0.42;
    }
  } else {
    // Semi-transparent reflective glass pane seated cleanly inside the recessed wooden frame
    const open = lift > 0 || drop > 0;
    if (open) {
      // Two leaves, the lower sliding behind the upper. Each shows its half of the glazing.
      const leafW = w - 0.10, leafH = (h - 0.10) / 2;
      for (const lower of [false, true]) {
        const geo = new THREE.PlaneGeometry(leafW, leafH);
        const { uv } = geo.attributes;
        for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * .5 + (lower ? 0 : .5));
        const y = lower ? lift - leafH / 2 : leafH / 2 - drop, z = lower ? -0.084 : -0.058;
        const leaf = new THREE.Mesh(geo, glassMat);
        leaf.position.set(0, y, z);
        g.add(leaf);
        for (const side of [-1, 1]) {
          const rail = addRecessed(new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.05, 0.022), fMat));
          rail.position.set(0, y + side * (leafH - 0.05) / 2, z);
          const stile = addRecessed(new THREE.Mesh(new THREE.BoxGeometry(0.045, leafH, 0.022), fMat));
          stile.position.set(side * (leafW - 0.045) / 2, y, z);
        }
        for (const [bx, by, bw, bh] of bars || []) {
          addRecessed(new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.014), fMat)).position.set(bx, y + by, z);
        }
      }
    } else {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.10, h - 0.10), glassMat);
      pane.position.set(0, 0, -0.062);
      g.add(pane);
    }

    // Extra vertical wooden mullions for multi-light windows (inset inside frame)
    if (lights > 1) {
      for (let i = 1; i < lights; i++) {
        const mx = -w / 2 + (i / lights) * w;
        const mullion = addRecessed(new THREE.Mesh(new THREE.BoxGeometry(0.068, h - 0.04, 0.020), fMat));
        mullion.position.set(mx, 0, -0.052);
      }
    }
    if (transom) {
      const bar = addRecessed(new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.060, 0.020), fMat));
      bar.position.set(0, (transom - 0.5) * h, -0.0515);
    }
    if (style === 'leaded') {
      const leading = addRecessed(createLeading(w, h, lights, transom, panes));
      leading.material = leadMat;
      leading.position.z = -0.058;
    }
    for (const [strips, mat, z] of [[open ? null : bars, fMat, -0.054], [blinds, _netMat, open ? -0.082 : -0.058]]) {
      for (const [x, y, sw, sh] of strips || []) {
        addRecessed(new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat)).position.set(x, y, z);
      }
    }
  }

  seatFrame(-.040);
  markDetailNoShadow(g);
  return g;
}

// Victorian / Edwardian Cast-Iron Boot Scraper (freestanding dished mud pan, scrolled standards & worn iron scraping blade)
export function createBootScraper(mats) {
  const g = new THREE.Group();
  g.name = 'Cast-iron boot scraper';
  const iron = mats.ironDark;
  const wornEdgeMat = new THREE.MeshStandardMaterial({
    color: '#5a5f66',
    roughness: 0.34,
    metalness: 0.78
  });
  const mudBedMat = new THREE.MeshStandardMaterial({
    color: '#231e19',
    roughness: 0.96,
    metalness: 0.06
  });

  // 1. Dished cast-iron mud pan with deep grounding skirt (-0.08m -> never floats on sloping cobbles!)
  const panW = 0.34, panD = 0.22;
  const panBase = new THREE.Mesh(new THREE.BoxGeometry(panW - 0.01, 0.095, panD - 0.01), mudBedMat);
  panBase.position.y = -0.035;
  g.add(panBase);

  // Raised cast-iron perimeter lip framing the recessed mud tray cleanly above the cobbles
  const rimH = 0.042, rimT = 0.022;
  for (const s of [-1, 1]) {
    const fbRim = new THREE.Mesh(new THREE.BoxGeometry(panW, rimH, rimT), iron);
    fbRim.position.set(0, 0.022, s * (panD / 2 - rimT / 2));
    g.add(fbRim);
    const lrRim = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, panD - rimT * 2), iron);
    lrRim.position.set(s * (panW / 2 - rimT / 2), 0.022, 0);
    g.add(lrRim);
  }

  // 2. Flanking Victorian cast-iron standards with scrolled side ears & turned ball finials
  const postX = 0.132;
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.185, 0.028), iron);
    post.position.set(s * postX, 0.115, 0);
    g.add(post);

    // Subtle scrolled volute ear flanking each upright
    const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 6, 12, Math.PI * 1.45), iron);
    scroll.position.set(s * (postX + 0.015), 0.155, 0);
    scroll.rotation.z = s > 0 ? -0.45 : Math.PI + 0.45;
    g.add(scroll);

    const footScroll = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.040, 0.044), iron);
    footScroll.position.set(s * postX, 0.046, 0);
    g.add(footScroll);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 6), iron);
    finial.position.set(s * postX, 0.215, 0);
    g.add(finial);
  }

  // 3. Heavy horizontal wrought-iron scraping blade with worn metallic top edge
  const blade = new THREE.Mesh(new THREE.BoxGeometry(postX * 2, 0.052, 0.012), iron);
  blade.position.set(0, 0.125, 0);
  g.add(blade);

  const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(postX * 2 - 0.01, 0.009, 0.009), wornEdgeMat);
  bladeEdge.position.set(0, 0.154, 0);
  g.add(bladeEdge);

  return g;
}

// Cast-iron wall ventilating grating (cellar / adjoining-premises air intake)
export function createVentGrating({
  w = 0.58,
  h = 0.38,
  mats,
  bars = 5
} = {}) {
  const g = new THREE.Group();
  const frameT = 0.045;
  const depth = 0.09;

  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), mats.ironDark);
  back.position.set(0, 0, -0.01);
  g.add(back);

  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, frameT, depth), mats.ironDark);
  top.position.set(0, h / 2 - frameT / 2, 0.02);
  g.add(top);
  const bot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, frameT, depth), mats.ironDark);
  bot.position.set(0, -h / 2 + frameT / 2, 0.02);
  g.add(bot);
  const left = new THREE.Mesh(new THREE.BoxGeometry(frameT, h, depth), mats.ironDark);
  left.position.set(-w / 2 + frameT / 2, 0, 0.02);
  g.add(left);
  const right = new THREE.Mesh(new THREE.BoxGeometry(frameT, h, depth), mats.ironDark);
  right.position.set(w / 2 - frameT / 2, 0, 0.02);
  g.add(right);

  const barCount = Math.max(3, bars);
  for (let i = 0; i < barCount; i++) {
    const by = -h / 2 + 0.08 + (i / (barCount - 1)) * (h - 0.16);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.028, 0.04), mats.ironDark);
    bar.position.set(0, by, 0.035);
    g.add(bar);
  }

  // Thin vertical centre stile
  const stile = new THREE.Mesh(new THREE.BoxGeometry(0.03, h - 0.08, 0.045), mats.ironDark);
  stile.position.set(0, 0, 0.04);
  g.add(stile);

  markDetailNoShadow(g);
  return g;
}

/**
 * Place openings along a CW polygon edge polyline. Each edge is [p0, p1].
 * `items` entries: { kind:'window'|'grating', t, y, w?, h?, style?, lights? }
 * where `t` is 0..1 along the concatenated edge length.
 */
export function placeOpeningsAlongEdges(group, edges, items, mats, groundFn = null) {
  let total = 0;
  const segs = edges.map(([p0, p1]) => {
    const dx = p1[0] - p0[0];
    const dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz) || 1e-6;
    const seg = { p0, p1, dx, dz, len, nx: dz / len, nz: -dx / len, start: total };
    total += len;
    return seg;
  });
  if (total < 0.2) return;

  for (const item of items) {
    const dist = Math.min(Math.max(item.t, 0.02), 0.98) * total;
    let seg = segs[segs.length - 1];
    for (const s of segs) {
      if (dist <= s.start + s.len) { seg = s; break; }
    }
    const local = (dist - seg.start) / seg.len;
    const offset = item.offset ?? (item.kind === 'grating' ? 0.03 : 0.018);
    const x = seg.p0[0] + seg.dx * local + seg.nx * offset;
    const z = seg.p0[1] + seg.dz * local + seg.nz * offset;
    const rotY = Math.atan2(seg.nx, seg.nz);
    const yBase = groundFn ? groundFn(x, z) : 0;

    if (item.kind === 'grating') {
      const grate = createVentGrating({
        w: item.w ?? 0.58,
        h: item.h ?? 0.38,
        mats,
        bars: item.bars ?? 5
      });
      grate.position.set(x, yBase + (item.y ?? 0.55), z);
      grate.rotation.y = rotY;
      group.add(grate);
    } else {
      const win = createWindow({
        w: item.w ?? 1.05,
        h: item.h ?? 1.25,
        style: item.style ?? 'diamond',
        lights: item.lights ?? 2,
        mats,
        hasArchLintel: item.hasArchLintel ?? true
      });
      win.position.set(x, yBase + (item.y ?? 1.7), z);
      win.rotation.y = rotY;
      group.add(win);
    }
  }
}

/** Evenly spaced 0..1 parameters inset from ends (count items). */
export function evenEdgeParams(count, inset = 0.08) {
  if (count <= 0) return [];
  if (count === 1) return [0.5];
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(inset + (i / (count - 1)) * (1 - 2 * inset));
  }
  return out;
}

const _stoneSillGeoCache = new Map();

// A weathered, rain-worn limestone window cill forming the structural base beneath
// the window: level rear seat under the recessed wooden frame, sloping cleanly downward
// from the frame out through the masonry reveal to a weathered front drip nose.
export function createStoneSill(w, h, d, mats, { mat = null, alignOut = null } = {}) {
  const key = `${Math.round(w * 200)}_${Math.round(h * 200)}_${Math.round(d * 200)}`;
  let geo = _stoneSillGeoCache.get(key);
  if (!geo) {
    geo = new THREE.BoxGeometry(w, h, d, 14, 3, 8);
    const { position, uv, normal } = geo.attributes;
    const radius = Math.min(0.013, h * 0.18, d * 0.10);
    const half = new THREE.Vector3(w / 2, h / 2, d / 2);
    const core = half.clone().subScalar(radius);
    const min = core.clone().negate();
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    const splayDrop = Math.min(0.044, h * 0.42);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      const top = p.y / h + 0.5;
      for (const axis of ['x', 'y', 'z']) {
        const t = p[axis] / half[axis];
        p[axis] = Math.sign(t) * half[axis] * (1 - (1 - Math.abs(t)) ** 2);
      }
      q.copy(p).clamp(min, core);
      p.sub(q).setLength(radius).add(q);
      // Level seat at the back (along <= 0.30) under the recessed wooden window frame,
      // then a continuous downward weathering slope all the way to the front drip nose.
      const along = THREE.MathUtils.clamp(p.z / d + 0.5, 0, 1);
      const tSlope = Math.max(0, (along - 0.30) / 0.70);
      const span = Math.exp(-Math.pow((p.x + 0.025 * Math.sin(9 * w)) / Math.min(0.45, w * 0.36), 2));
      const rainWash = span * THREE.MathUtils.smoothstep(along, 0.38, 1.0);
      const grain = Math.sin(47 * p.x + 11 * w) * Math.cos(p.z * 59) + 0.45 * Math.sin(83 * p.x - 37 * p.z);
      p.y -= top * (tSlope * splayDrop + rainWash * Math.min(0.007, h * 0.08) + 0.0016 * grain);
      p.z -= top * along * (0.0035 * rainWash + 0.0014 * grain);
      position.setXYZ(i, p.x, p.y, p.z);
      const u = Math.abs(normal.getX(i)) > 0.5 ? p.z : p.x;
      const v = Math.abs(normal.getY(i)) > 0.5 ? -p.z : p.y;
      uv.setXY(i, u * 1.42 + w, v * 1.42 + d);
    }
    geo.computeVertexNormals();
    _stoneSillGeoCache.set(key, geo);
  }
  const sill = new THREE.Mesh(geo, mat || mats.wornStone);
  sill.castShadow = true;
  sill.receiveShadow = true;
  sill.userData.isStoneSill = true;
  sill.userData.sillDims = { w, h, d };
  if (alignOut != null) sill.userData.alignOut = alignOut;
  return sill;
}

// A limestone tread with a rounded nosing and a shallow hollow where
// footsteps cross it. Leave the back level where it meets the door.
export function createStoneStep(w,h,d,mats) {
  const geo = new THREE.BoxGeometry(w,h,d,24,4,10);
  const {position,uv,normal} = geo.attributes;
  const radius = Math.min(.023,h*.28,d*.1);
  const half = new THREE.Vector3(w/2,h/2,d/2);
  const core = half.clone().subScalar(radius);
  const min = core.clone().negate();
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i=0;i<position.count;i++) {
    p.fromBufferAttribute(position,i);
    const along = p.z/d+.5, top = p.y/h+.5;
    const path = Math.exp(-Math.pow((p.x+.035*Math.sin(7*w))/Math.min(.37,w*.32),2));
    const wear = path*THREE.MathUtils.smoothstep(along,.12,.96);
    // Concentrate edge loops on the arris before rounding the box.
    for (const axis of ['x','y','z']) {
      const t = p[axis]/half[axis];
      p[axis] = Math.sign(t)*half[axis]*(1-(1-Math.abs(t))**2);
    }
    q.copy(p).clamp(min,core);
    p.sub(q).setLength(radius).add(q);
    const grain = Math.sin(43*p.x+9*w)*Math.cos(p.z*53)+.5*Math.sin(79*p.x-34*p.z);
    p.y -= top*(wear*Math.min(.024,h*.24)+.0019*grain);
    p.z -= top*along*(.009*wear+.002*grain);
    position.setXYZ(i,p.x,p.y,p.z);
    const u = Math.abs(normal.getX(i))>.5 ? p.z : p.x;
    const v = Math.abs(normal.getY(i))>.5 ? -p.z : p.y;
    uv.setXY(i,u*1.42+w,v*1.42+d);
  }
  geo.computeVertexNormals();
  const step = new THREE.Mesh(geo,mats.wornStone);
  step.receiveShadow = true;
  return step;
}

// Recessed Sculpted 3D Edwardian Paneled Wooden Doorway (real stiles, rails, beveled panels, kickplate & brass hardware!)
export function createDoor({
  w = 1.15,
  h = 2.25,
  mats,
  doorMat = null,
  hasFanlight = false,
  hasPediment = false,
  isDouble = false,
  hasStep = true,
  hasHeadFrame = true
}) {
  const g = new THREE.Group();
  Object.assign(g.userData, { isDoor: true, doorWidth: w, doorHeight: h });
  const dMat = doorMat || mats.woodDark;
  const frameDepth = 0.17;
  const jambW = 0.095;

  // 1. Deep 3D Recessed Timber Door Frame (separate left/right jambs + head architrave so the door sits genuinely recessed!)
  const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, h + 0.08, frameDepth), mats.whitePaint);
  leftJamb.position.set(-w / 2 - jambW / 2 + 0.01, (h + 0.08) / 2, frameDepth / 2 - 0.01);
  g.add(leftJamb);

  const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, h + 0.08, frameDepth), mats.whitePaint);
  rightJamb.position.set(w / 2 + jambW / 2 - 0.01, (h + 0.08) / 2, frameDepth / 2 - 0.01);
  g.add(rightJamb);

  if (hasHeadFrame) {
    const headFrame = new THREE.Mesh(new THREE.BoxGeometry(w + jambW * 2, 0.10, frameDepth + 0.02), mats.whitePaint);
    headFrame.position.set(0, h + 0.04, frameDepth / 2);
    g.add(headFrame);
  }

  // Subtle dark shadow-gap reveal around the recessed door leaf
  const backGap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.03), mats.ironDark);
  backGap.position.set(0, h / 2, 0.025);
  g.add(backGap);

  // Helper to sculpt one authentic raised-and-fielded 4-panel (or 6-panel) Edwardian wooden door leaf
  const addPaneledLeaf = (cx, lw, lh, isRightLeaf) => {
    const lg = new THREE.Group();
    lg.position.set(cx, 0, 0);

    // Recessed inner core slab (sits slightly back so stiles & rails cast real shadows into every panel!)
    const coreZ = 0.052;
    const core = new THREE.Mesh(new THREE.BoxGeometry(lw, lh, 0.055), dMat);
    core.position.set(0, lh / 2, coreZ);
    lg.add(core);

    const stileW = Math.min(0.145, lw * 0.155);
    const midStileW = Math.min(0.115, lw * 0.13);
    const topRailH = Math.min(0.145, lh * 0.07);
    const lockRailH = Math.min(0.185, lh * 0.085);
    const botRailH = Math.min(0.24, lh * 0.11);
    const railZ = coreZ + 0.036;
    const railD = 0.034;

    // Raised outer left & right vertical stiles
    for (const side of [-1, 1]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(stileW, lh, railD), dMat);
      stile.position.set(side * (lw / 2 - stileW / 2), lh / 2, railZ);
      lg.add(stile);
    }

    // Raised top rail, middle lock rail, & tall bottom rail
    const lockY = lh * 0.44;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(lw - stileW * 2 + 0.01, topRailH, railD), dMat);
    topRail.position.set(0, lh - topRailH / 2, railZ);
    lg.add(topRail);

    const lockRail = new THREE.Mesh(new THREE.BoxGeometry(lw - stileW * 2 + 0.01, lockRailH, railD), dMat);
    lockRail.position.set(0, lockY, railZ);
    lg.add(lockRail);

    const botRail = new THREE.Mesh(new THREE.BoxGeometry(lw - stileW * 2 + 0.01, botRailH, railD), dMat);
    botRail.position.set(0, botRailH / 2, railZ);
    lg.add(botRail);

    // Determine 2-column (4-panel) vs 1-column (for narrow leaves) layout
    const twoCols = lw >= 0.72;
    const upperBot = lockY + lockRailH / 2;
    const upperTop = lh - topRailH;
    const lowerBot = botRailH;
    const lowerTop = lockY - lockRailH / 2;

    if (twoCols) {
      // Central vertical muntin dividing left & right panels cleanly
      const upMuntin = new THREE.Mesh(new THREE.BoxGeometry(midStileW, upperTop - upperBot + 0.01, railD), dMat);
      upMuntin.position.set(0, (upperBot + upperTop) / 2, railZ);
      lg.add(upMuntin);
      const loMuntin = new THREE.Mesh(new THREE.BoxGeometry(midStileW, lowerTop - lowerBot + 0.01, railD), dMat);
      loMuntin.position.set(0, (lowerBot + lowerTop) / 2, railZ);
      lg.add(loMuntin);
    }

    // Raised chamfered inner field panels nestled inside each recessed bay (catches raking light like real joinery!)
    const addFieldPanel = (px, py, pw, ph) => {
      if (pw < 0.08 || ph < 0.10) return;
      // Dark subtle shadow molding groove around panel perimeter
      const groove = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.01, ph - 0.01, 0.008), mats.ironDark);
      groove.position.set(px, py, coreZ + 0.029);
      lg.add(groove);
      // Raised central beveled wood panel
      const raised = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.055, ph - 0.055, 0.022), dMat);
      raised.position.set(px, py, coreZ + 0.036);
      lg.add(raised);
    };

    if (twoCols) {
      const colW = (lw - stileW * 2 - midStileW) / 2;
      const colOff = midStileW / 2 + colW / 2;
      for (const side of [-1, 1]) {
        addFieldPanel(side * colOff, (upperBot + upperTop) / 2, colW, upperTop - upperBot);
        addFieldPanel(side * colOff, (lowerBot + lowerTop) / 2, colW, lowerTop - lowerBot);
      }
    } else {
      const colW = lw - stileW * 2;
      addFieldPanel(0, (upperBot + upperTop) / 2, colW, upperTop - upperBot);
      addFieldPanel(0, (lowerBot + lowerTop) / 2, colW, lowerTop - lowerBot);
    }

    // Dark brass/iron bottom kickplate along foot of door leaf
    const kick = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.04, 0.12, 0.012), mats.ironDark);
    kick.position.set(0, 0.08, railZ + railD / 2 + 0.004);
    lg.add(kick);

    // Gleaming Brass Door Hardware (escutcheon backplate + round doorknob + letterbox + ring knocker!)
    const knobSide = isDouble ? (isRightLeaf ? -1 : 1) : 1;
    const knobX = knobSide * (lw / 2 - stileW * 0.52);
    const hwZ = railZ + railD / 2;

    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.14, 0.012), mats.bronzeBell);
    backplate.position.set(knobX, lockY, hwZ + 0.006);
    lg.add(backplate);

    const knobStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.04, 8), mats.bronzeBell);
    knobStem.rotation.x = Math.PI / 2;
    knobStem.position.set(knobX, lockY + 0.015, hwZ + 0.025);
    lg.add(knobStem);

    const knobBall = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mats.bronzeBell);
    knobBall.scale.set(1.0, 1.0, 0.78);
    knobBall.position.set(knobX, lockY + 0.015, hwZ + 0.048);
    lg.add(knobBall);

    // Classic brass horizontal letterbox & upper ring knocker on single residential/shop doors
    if (!isDouble && lw >= 0.75) {
      const letterPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.068, 0.014), mats.bronzeBell);
      letterPlate.position.set(0, lockY, hwZ + 0.007);
      lg.add(letterPlate);
      const letterSlot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.018), mats.ironDark);
      letterSlot.position.set(0, lockY, hwZ + 0.009);
      lg.add(letterSlot);

      // Brass ring door knocker on upper center muntin
      const knockerPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 8), mats.bronzeBell);
      knockerPlate.rotation.x = Math.PI / 2;
      knockerPlate.position.set(0, lh * 0.68, hwZ + 0.007);
      lg.add(knockerPlate);
      const knockerRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 6, 12), mats.bronzeBell);
      knockerRing.position.set(0, lh * 0.68 - 0.04, hwZ + 0.018);
      lg.add(knockerRing);
    }

    g.add(lg);
  };

  if (isDouble) {
    const leafW = (w - 0.06) / 2;
    addPaneledLeaf(-leafW / 2 - 0.01, leafW, h - 0.04, false);
    addPaneledLeaf(leafW / 2 + 0.01, leafW, h - 0.04, true);
    // Crisp dark astragal seam between the two double-door leaves
    const split = new THREE.Mesh(new THREE.BoxGeometry(0.032, h - 0.04, 0.095), mats.ironDark);
    split.position.set(0, h / 2, 0.072);
    g.add(split);
  } else {
    addPaneledLeaf(0, w - 0.04, h - 0.04, false);
  }

  // Stone threshold step (omit when the caller builds a raised stoop / multi-tread steps)
  if (hasStep) {
    const step = createStoneStep(w + 0.3, 0.14, 0.36, mats);
    step.position.set(0, 0.07, 0.14);
    g.add(step);
  }

  if (hasFanlight) {
    const fanFrame = new THREE.Mesh(new THREE.BoxGeometry(w + jambW * 2, 0.44, frameDepth), mats.whitePaint);
    fanFrame.position.set(0, h + 0.28, frameDepth / 2 - 0.01);
    g.add(fanFrame);
    const fanBack = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, 0.34), mats.windowInteriorBacking || mats.ironDark);
    fanBack.position.set(0, h + 0.28, frameDepth - 0.032);
    g.add(fanBack);
    const fan = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, 0.34), mats.windowGlassSash);
    fan.position.set(0, h + 0.28, frameDepth - 0.015);
    g.add(fan);
    for (const bx of [-w * 0.22, w * 0.22]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.36, 0.04), mats.whitePaint);
      bar.position.set(bx, h + 0.28, frameDepth - 0.005);
      g.add(bar);
    }
  }

  if (hasPediment) {
    // Classical Georgian triangular door pediment
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.72, 0);
    shape.lineTo(w * 0.72, 0);
    shape.lineTo(0, 0.52);
    shape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: false });
    const ped = new THREE.Mesh(pedGeo, mats.whitePaint);
    ped.position.set(0, h + (hasFanlight ? 0.52 : 0.10), -0.02);
    g.add(ped);
  }

  setShadow(g, true, true);
  return g;
}

// Pitched Gable Roof with solid gable triangles, overhanging eaves & ridge tiles
export function createGableRoof({
  width, // span across gable (X)
  length, // ridge run length (Z)
  pitchHeight,
  overhangX = 0.28,
  overhangZ = 0.32,
  mats,
  roofSet = 'clayTile',
  gableBrickType = 'brickRed',
  halfTimberGable = false
}) {
  const g = new THREE.Group();
  const halfW = width / 2 + overhangX;
  const slopeLen = Math.hypot(halfW, pitchHeight);
  const angle = Math.atan2(pitchHeight, halfW);
  const fullLen = length + overhangZ * 2;

  const set = mats.sets[roofSet] || mats.sets.clayTile;
  const tileThick = roofSet === 'slateTile' ? 0.008 : 0.011; // Realistic max 11 mm clay tiles / 8 mm Welsh slates
  const roofMat = mats.makeTiledMat(
    set,
    Math.max(1, fullLen / 2.2),
    Math.max(1, slopeLen / 2.0),
    roofSet === 'slateTile' ? 0.72 : 0.84,
    tileThick
  );

  // Two roof slopes (thin 8-11 mm tile deck trimmed slightly at apex so slopes meet cleanly inside the ridge)
  const slopeGeo = new THREE.BoxGeometry(Math.max(0.2, slopeLen - 0.01), tileThick, fullLen);
  const nX = Math.sin(angle) * (tileThick * 0.5);
  const nY = Math.cos(angle) * (tileThick * 0.5);
  const leftSlope = new THREE.Mesh(slopeGeo, roofMat);
  leftSlope.position.set(-halfW / 2 - nX, pitchHeight / 2 + nY, 0);
  leftSlope.rotation.z = angle;
  g.add(leftSlope);

  const rightSlope = new THREE.Mesh(slopeGeo, roofMat);
  rightSlope.position.set(halfW / 2 + nX, pitchHeight / 2 + nY, 0);
  rightSlope.rotation.z = -angle;
  g.add(rightSlope);

  // Ridge beam / half-round ridge tiles seated snugly over the thin roof deck
  const ridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, fullLen + 0.04, 6),
    roofSet === 'slateTile' ? mats.ironDark : mats.terracotta
  );
  ridge.rotation.x = Math.PI / 2;
  ridge.position.set(0, pitchHeight + 0.025, 0);
  g.add(ridge);

  // Gable brick walls rising cleanly up to the underside of the 8-11 mm tile sheet (watertight with zero Z-fighting!)
  const gw = Math.max(0.2, width - 0.03);
  const gh = Math.max(0.1, pitchHeight - 0.015);
  const gl = Math.max(0.1, length - 0.03);
  const eaveWallY = Math.max(0.01, pitchHeight * (1 - (gw / 2) / halfW) - 0.012);
  const triShape = new THREE.Shape();
  triShape.moveTo(-gw / 2, 0.005);
  triShape.lineTo(gw / 2, 0.005);
  triShape.lineTo(gw / 2, eaveWallY);
  triShape.lineTo(0, gh);
  triShape.lineTo(-gw / 2, eaveWallY);
  triShape.closePath();

  const gableMat = halfTimberGable
    ? mats.halfTimber
    : mats.makeScaledBrick(mats.sets[gableBrickType] || mats.sets.brickRed, 0.45, 0.45);

  const gableGeo = new THREE.ExtrudeGeometry(triShape, { depth: gl, bevelEnabled: false });
  gableGeo.translate(0, 0, -gl / 2);
  const gableMesh = new THREE.Mesh(gableGeo, gableMat);
  g.add(gableMesh);

  setShadow(g, true, true);
  return g;
}

// 4-Sided Georgian Hipped Roof with overhanging boxed eaves, ridge roll & 4 diagonal hip rolls
export function createHipRoof({
  width, // frontage along X
  depth, // depth along Z
  pitchHeight,
  ridgeLength = null,
  overhang = 0.40,
  mats,
  soffitMat = mats.whitePaint,
  roofSet = 'slateTile',
  rollMat = roofSet === 'slateTile' ? mats.ironDark : mats.terracotta,
  hipRadius = 0.085
}) {
  const g = new THREE.Group();
  const hw = width / 2 + overhang;
  const hd = depth / 2 + overhang;
  const rh = Math.max(0.05, Math.min(hw - 0.6, (ridgeLength ?? Math.max(0.4, width - depth)) / 2));
  const ph = pitchHeight;

  // Boxed Georgian painted timber eaves soffit / cornice beneath the hipped slate overhang
  const soffit = new THREE.Mesh(
    new THREE.BoxGeometry(hw * 2, 0.16, hd * 2),
    soffitMat
  );
  soffit.position.y = -0.06;
  g.add(soffit);

  // 4 planar hipped roof slopes with world-meter UVs for crisp tile scaling & zero Z-fighting
  const FL = [-hw, 0.02, hd];
  const FR = [hw, 0.02, hd];
  const BR = [hw, 0.02, -hd];
  const BL = [-hw, 0.02, -hd];
  const RL = [-rh, ph + 0.02, 0];
  const RR = [rh, ph + 0.02, 0];

  const pos = [];
  const uvs = [];
  const tileU = 2.4;
  const tileV = 2.1;
  const slopeFB = Math.hypot(hd, ph);
  const slopeLR = Math.hypot(hw - rh, ph);

  const pushTri = (a, b, c, ua, ub, uc) => {
    pos.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
  };

  // Front slope (FL -> FR -> RR -> RL)
  pushTri(FL, FR, RR, [0, 0], [(hw * 2) / tileU, 0], [(hw + rh) / tileU, slopeFB / tileV]);
  pushTri(FL, RR, RL, [0, 0], [(hw + rh) / tileU, slopeFB / tileV], [(hw - rh) / tileU, slopeFB / tileV]);

  // Back slope (BR -> BL -> RL -> RR)
  pushTri(BR, BL, RL, [0, 0], [(hw * 2) / tileU, 0], [(hw + rh) / tileU, slopeFB / tileV]);
  pushTri(BR, RL, RR, [0, 0], [(hw + rh) / tileU, slopeFB / tileV], [(hw - rh) / tileU, slopeFB / tileV]);

  // Right hip triangle (FR -> BR -> RR)
  pushTri(FR, BR, RR, [0, 0], [(hd * 2) / tileU, 0], [hd / tileU, slopeLR / tileV]);

  // Left hip triangle (BL -> FL -> RL)
  pushTri(BL, FL, RL, [0, 0], [(hd * 2) / tileU, 0], [hd / tileU, slopeLR / tileV]);

  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roofGeo.computeVertexNormals();

  const set = mats.sets[roofSet] || mats.sets.slateTile;
  const roofMat = mats.makeTiledMat(set, 1, 1, roofSet === 'slateTile' ? 0.74 : 0.84, roofSet === 'slateTile' ? 0.008 : 0.011);
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  g.add(roofMesh);

  // Lead / terracotta main ridge beam & 4 diagonal hip rolls
  const addRoll = (p1, p2, r = 0.095) => {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    const len = v1.distanceTo(v2);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), rollMat);
    cyl.position.copy(v1).add(v2).multiplyScalar(0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v2.clone().sub(v1).normalize());
    g.add(cyl);
  };
  addRoll(RL, RR, hipRadius + 0.03);
  addRoll(FL, RL, hipRadius);
  addRoll(BL, RL, hipRadius);
  addRoll(FR, RR, hipRadius);
  addRoll(BR, RR, hipRadius);

  setShadow(g, true, true);
  return g;
}

// Aligned brick boxes, ordered from the shaft to the top course. The
// narrower courses can leave exposed shoulders, so retain their ledges.
export function openBrickFlue(layers, width, depth, mats) {
  const head = layers.at(-1);
  const top = head.position.y + head.geometry.parameters.height / 2;
  const flue = new THREE.Group();
  flue.position.set(head.position.x, top, head.position.z);
  head.parent.add(flue);
  const brick = mats.makeScaledBrick(mats.sets.brickChimney, .75, .75, .94);
  const a = width / 2, b = depth / 2;
  for (const part of layers) {
    const geo = part.geometry;
    const { width: w, depth: d, height: h } = geo.parameters;
    // BoxGeometry slot 2 is the upward face. Keep the undersides of
    // projecting corbels visible from the street.
    if (!Array.isArray(part.material)) part.material = Array(6).fill(part.material);
    geo.groups = geo.groups.filter(group => group.materialIndex !== 2);
    const x = w / 2, z = d / 2;
    const rim = new THREE.Shape();
    rim.moveTo(-x,-z).lineTo(-x,z).lineTo(x,z).lineTo(x,-z).closePath();
    const opening = new THREE.Path();
    opening.moveTo(-a,-b).lineTo(a,-b).lineTo(a,b).lineTo(-a,b).closePath();
    rim.holes.push(opening);
    const ledge = new THREE.Mesh(new THREE.ShapeGeometry(rim), brick);
    ledge.rotation.x = -Math.PI / 2;
    ledge.position.y = part.position.y + h / 2 - top;
    flue.add(ledge);
  }

  // Darken the internal brick courses below the lip. Stop in deep
  // shadow before the roof ridge can be seen on vertical flyovers.
  const drop = Math.min(1.1, (top - layers[0].position.y + layers[0].geometry.parameters.height / 2) * .7);
  const lining = new THREE.BoxGeometry(width, drop, depth, 1, 6, 1);
  lining.groups = lining.groups.filter(group => group.materialIndex !== 2 && group.materialIndex !== 3);
  const colors = [];
  for (let i = 0; i < lining.attributes.position.count; i++) {
    const below = drop / 2 - lining.attributes.position.getY(i);
    const value = .012 + .48 * Math.exp(-below * 9);
    colors.push(value, value, value);
  }
  lining.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const soot = brick.clone();
  soot.side = THREE.BackSide;
  soot.vertexColors = true;
  const inner = new THREE.Mesh(lining, Array(6).fill(soot));
  inner.name = 'Open brick flue';
  inner.position.y = -drop / 2;
  flue.add(inner);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ color: 0x050403 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -drop;
  flue.add(shadow);
}

// Traditional Brick Chimney Stack with Corbelled Crown & Terracotta Chimney Pots
export function createChimneyStack({ w = 1.0, d = 0.75, h = 2.1, pots = 2, mats, embed = 1.6 }) {
  const g = new THREE.Group();
  // Extend the brick shaft downward into the roof attic by `embed` so chimneys placed off-ridge
  // or on steep slopes always descend cleanly through the roof tiles and never float!
  const totalH = h + embed;
  const shaft = createBrickBox(w, totalH, d, mats, 'brickChimney');
  shaft.position.y = (h - embed) / 2;
  g.add(shaft);

  // Corbelled brick courses at top
  const c1 = createBrickBox(w + 0.14, 0.14, d + 0.14, mats, 'brickChimney');
  c1.position.y = h - 0.14;
  g.add(c1);

  const c2 = createBrickBox(w + 0.24, 0.16, d + 0.24, mats, 'brickChimney');
  c2.position.y = h;
  g.add(c2);

  if (pots === 0) openBrickFlue([shaft, c1, c2], w - .24, d - .24, mats);

  // Terracotta pots
  for (let i = 0; i < pots; i++) {
    const px = pots === 1 ? 0 : -w * 0.28 + (i / (pots - 1)) * (w * 0.56);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.62, 10), mats.terracotta);
    pot.position.set(px, h + 0.36, 0);
    g.add(pot);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.115, 0.10, 10), mats.terracotta);
    rim.position.set(px, h + 0.66, 0);
    g.add(rim);
  }

  setShadow(g, true, true);
  return g;
}

// Open cast-iron half-round with a rolled lip and joint bands. Endpoints
// are the two ends of the drip line, in the building's own coordinates.
export function addIronGutter(parent, mats, a, b) {
  const run = new THREE.Group();
  run.name = 'Half-round cast-iron gutter';
  run.position.fromArray(a);
  const delta = new THREE.Vector3(...b).sub(run.position);
  const length = delta.length();
  run.rotation.order = 'YXZ';
  run.rotation.y = Math.atan2(delta.x,delta.z);
  run.rotation.x = -Math.asin(delta.y/length);
  parent.add(run);
  function channel(radius, thickness, span) {
    const profile = new THREE.Shape();
    profile.absarc(0,0,radius,Math.PI,2*Math.PI,false);
    profile.lineTo(radius,.012);
    profile.lineTo(radius-thickness,.012);
    profile.absarc(0,0,radius-thickness,2*Math.PI,Math.PI,true);
    profile.lineTo(-radius+thickness,.012);
    profile.lineTo(-radius,.012);
    profile.closePath();
    return new THREE.ExtrudeGeometry(profile,{depth:span,curveSegments:5,bevelEnabled:false});
  }
  run.add(new THREE.Mesh(channel(.077,.009,length),mats.ironDark));
  const band = channel(.085,.009,.042);
  const sections = Math.ceil(length/1.83);
  for (let i=0;i<=sections;i++) {
    const joint = new THREE.Mesh(band,mats.ironDark);
    joint.position.z = (length-.042)*i/sections;
    run.add(joint);
  }
  markDetailNoShadow(run);
}

// Cast-iron rainwater downpipe with hopper, wall brackets & curved discharge shoe above the cobbled pavement!
// A jetty moves the pipe out by `offset` above its height, or the foot sideways by `foot` below it.
export function createDownpipe(height, mats, reach = 0, jetty = null) {
  const rimY = height;
  if (reach) height -= .19;
  const g = new THREE.Group();
  // Stop vertical shaft just above the sloped cobbled pavement & curve outward (+Z) into a compact 90-degree rainwater shoe
  const shoeTopY = Math.min(0.32, height * 0.35);
  const shaftH = Math.max(0.25, height - shoeTopY);
  const offset = jetty?.offset ?? 0, foot = jetty?.foot ?? 0;
  if (jetty) {
    const y = jetty.height - .23;
    const path = new THREE.CurvePath();
    const points = [[foot,shoeTopY,0],[foot,y-.31,0],[0,y,offset],[0,height,offset]]
      .map(point => new THREE.Vector3(...point));
    for (let i=1;i<points.length;i++) {
      path.add(new THREE.LineCurve3(points[i-1],points[i]));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(path,64,.055,8),mats.ironDark));
  } else {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, shaftH, 8), mats.ironDark);
    pipe.position.y = shoeTopY + shaftH / 2;
    g.add(pipe);
  }

  // Socket collar joining the vertical downpipe to the compact 90-degree rainwater shoe
  const shoeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.065, 8), mats.ironDark);
  shoeCollar.position.set(foot, shoeTopY, 0);
  g.add(shoeCollar);

  // Compact true 90-degree quarter-circle cast-iron bend (vertical down -> horizontal outward +Z onto the cobbled pavement!)
  const bendR = 0.095;
  const bendPts = [];
  const segs = 8;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * (Math.PI / 2); // 0 = vertical top, PI/2 = horizontal outward +Z
    bendPts.push(new THREE.Vector3(foot, shoeTopY - Math.sin(a) * bendR, bendR - Math.cos(a) * bendR));
  }
  // Short horizontal discharge spout after the compact 90-degree curve
  bendPts.push(new THREE.Vector3(foot, shoeTopY - bendR, bendR + 0.025));
  const shoeCurve = new THREE.CatmullRomCurve3(bendPts);
  const shoeMesh = new THREE.Mesh(new THREE.TubeGeometry(shoeCurve, 10, 0.055, 8, false), mats.ironDark);
  g.add(shoeMesh);

  // Subtle horizontal cast-iron spout lip at the discharge mouth
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.058, 0.03, 8), mats.ironDark);
  lip.position.set(foot, shoeTopY - bendR, bendR + 0.032);
  lip.rotation.x = Math.PI / 2;
  g.add(lip);

  // Decorative rainwater hopper at top
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.08, 0.28, 4), mats.ironDark);
  hopper.rotation.y = Math.PI / 4;
  hopper.position.set(0,height-.12,offset);
  g.add(hopper);
  if (reach) {
    // Offset the outlet under the eave, returning into the wall hopper.
    const outlet = new THREE.Mesh(new THREE.CylinderGeometry(.052,.052,Math.hypot(reach,.18),10),mats.ironDark);
    outlet.rotation.x = Math.atan2(reach,.18);
    outlet.position.set(0,rimY-.14,offset+reach/2);
    g.add(outlet);
  }

  // Collar brackets
  for (let y = Math.max(1.0, shoeTopY + 0.65); y < height - 0.5; y += 1.6) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 8), mats.ironDark);
    const above = jetty && y >= jetty.height-.23;
    collar.position.set(above ? 0 : foot,y,above ? offset : 0);
    g.add(collar);
  }

  markDetailNoShadow(g);
  return g;
}

// Realistic Semi-Transparent Botanical Climbing Ivy Cluster (matches the feathery leaf-sprig foliage style!)
export function createIvyCluster(points, mats, radiusBase = 0.32, seed = 11) {
  const g = new THREE.Group();
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const leafPlane = new THREE.PlaneGeometry(1, 1);
  const ivyMats = [mats.foliageDark, mats.foliageMid, mats.hedgeLeafDark, mats.hedgeLeafMid];

  for (const [px, py, pz, scaleMult = 1.0] of points) {
    const count = 7 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(leafPlane, ivyMats[Math.floor(rand() * ivyMats.length)]);
      const sz = radiusBase * 2.25 * scaleMult * (0.72 + rand() * 0.56);
      m.scale.set(sz, sz * (0.84 + rand() * 0.32), 1);
      m.position.set(
        px + (rand() - 0.5) * radiusBase * 1.15,
        py + (rand() - 0.5) * radiusBase * 1.45,
        pz + (rand() - 0.5) * radiusBase * 1.35
      );
      m.rotation.set(
        (rand() - 0.5) * 0.72,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.62
      );
      g.add(m);
    }
  }
  markDetailNoShadow(g);
  return g;
}

// Wooden Picket Fence
// Painted board on an iron arm. The wall is at z = 0 and the arm projects along +Z
// with its top at y = 0, so both faces of the board can be read along the street.
export function createHangingSign(face, mats, { w = .9, h = 1.05, arm = 1.4 } = {}) {
  const g = new THREE.Group();
  const box = (mat, x, y, z, bw, bh, bd) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };
  const boardY = -.16 - h/2, boardZ = arm - .1 - w/2;
  box(mats.ironDark, 0, -.2, .02, .12, .7, .04);
  box(mats.ironDark, 0, -.025, arm/2, .05, .05, arm);
  box(mats.ironDark, 0, -.225, .2, .035, .035, .56).rotation.x = -Math.PI/4;
  for (const side of [-1, 1]) box(mats.ironDark, 0, -.1, boardZ + side*(w/2 - .1), .03, .14, .03);
  box([face, face, mats.woodDark, mats.woodDark, mats.woodDark, mats.woodDark], 0, boardY, boardZ, .05, h, w);
  return g;
}

export function createPicketFence(length, height, mats) {
  const g = new THREE.Group();
  const rail1 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.06, 0.05), mats.woodOak);
  rail1.position.set(0, height * 0.3, 0);
  g.add(rail1);

  const rail2 = new THREE.Mesh(new THREE.BoxGeometry(length, 0.06, 0.05), mats.woodOak);
  rail2.position.set(0, height * 0.78, 0);
  g.add(rail2);

  const count = Math.max(4, Math.floor(length / 0.16));
  for (let i = 0; i <= count; i++) {
    const x = -length / 2 + (i / count) * length;
    const picket = new THREE.Mesh(new THREE.BoxGeometry(0.085, height, 0.03), mats.woodOak);
    picket.position.set(x, height / 2, 0.025);
    g.add(picket);
  }
  markDetailNoShadow(g);
  return g;
}

// Victorian Cast-Iron Gas Street Lamp (returns group + light reference)
export function createGasLamp(mats, { isWallBracket = false, ladderRestY = 0, paneText = null } = {}) {
  const g = new THREE.Group();
  let lanternY = 3.72;
  let lanternZ = 0;

  if (!isWallBracket) {
    // Cast-iron pavement post (archival: cylindrical column with decorative collars + ladder-rest crossbar)
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.28, 12), mats.ironDark);
    plinth.position.y = 0.14;
    g.add(plinth);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.72, 12), mats.ironDark);
    base.position.y = 0.64;
    g.add(base);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.55, 12), mats.ironDark);
    post.position.y = 2.22;
    g.add(post);

    // Collar where ladder rest meets the post
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.10, 12), mats.ironDark);
    collar.position.y = 3.38;
    g.add(collar);

    // Prominent horizontal ladder-rest crossbar (lamplighter's ladder bar)
    const rest = new THREE.Group();
    rest.position.y = 3.38;
    rest.rotation.y = ladderRestY;
    g.add(rest);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.04), mats.ironDark);
    rest.add(bar);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), mats.ironDark);
      tip.position.x = side * 0.46;
      rest.add(tip);
    }

    // Neck / lantern seat above the crossbar
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.22, 10), mats.ironDark);
    neck.position.y = 3.54;
    g.add(neck);
  } else {
    // Curved wrought-iron wall bracket (Market House corner & brewery yards)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.45, 0.08), mats.ironDark);
    g.add(plate);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.05, 6), mats.ironDark);
    arm.rotation.x = Math.PI / 2 - 0.35;
    arm.position.set(0, 0.28, 0.48);
    g.add(arm);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.85, 6), mats.ironDark);
    brace.rotation.x = Math.PI / 2 - 0.8;
    brace.position.set(0, -0.05, 0.36);
    g.add(brace);
    lanternY = 0.65;
    lanternZ = 0.92;
  }

  // Four-sided tapered glazed lantern (wider at top — square frustum) + tiered pointed vent cap
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0, lanternY, lanternZ);

  const glassH = 0.44;
  const rTop = 0.195;  // wider top
  const rBot = 0.115;  // narrower base

  // Iron base cup under the glass
  const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(rBot + 0.02, rBot - 0.02, 0.10, 4), mats.ironDark);
  bottomCap.position.y = -glassH / 2 - 0.04;
  bottomCap.rotation.y = Math.PI / 4;
  lanternGroup.add(bottomCap);

  // Glowing square-frustum glass (4-sided cylinder, top wider than base)
  const glassCore = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, glassH, 4),
    mats.lampGlowMat
  );
  glassCore.rotation.y = Math.PI / 4;
  lanternGroup.add(glassCore);

  if (paneText) {
    // Repeat the painted lettering once per tapered face, leaving the
    // original glowing glass underneath responsive to the time of day.
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#291e16';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 82px Georgia, serif';
    paneText.forEach((word,i)=>ctx.fillText(word,128,96+320*(i+.5)/paneText.length,181));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.x = 4;
    map.anisotropy = 8;
    const letters = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop+.002,rBot+.002,glassH,4,1,true),
      new THREE.MeshBasicMaterial({map,alphaTest:.4})
    );
    letters.rotation.y = glassCore.rotation.y;
    lanternGroup.add(letters);
  }

  // Dark iron corner glazing ribs hugging all four tapered edges of the lantern
  const ribLen = Math.hypot(rTop - rBot, glassH) + 0.02;
  const taper = Math.atan2(rTop - rBot, glassH);
  const midR = (rTop + rBot) / 2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const corner = new THREE.Group();
    corner.rotation.y = -a;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.024, ribLen, 0.024), mats.ironDark);
    rib.position.set(midR, 0, 0);
    rib.rotation.z = -taper;
    corner.add(rib);
    lanternGroup.add(corner);
  }

  // Top gallery ring
  const topRing = new THREE.Mesh(new THREE.CylinderGeometry(rTop + 0.025, rTop + 0.01, 0.055, 4), mats.ironDark);
  topRing.position.y = glassH / 2 + 0.02;
  topRing.rotation.y = Math.PI / 4;
  lanternGroup.add(topRing);

  // Tiered pointed ventilator cap (archival photo)
  const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.21, 0.07, 4), mats.ironDark);
  cap1.position.y = glassH / 2 + 0.08;
  cap1.rotation.y = Math.PI / 4;
  lanternGroup.add(cap1);
  const cap2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.125, 0.09, 4), mats.ironDark);
  cap2.position.y = glassH / 2 + 0.155;
  cap2.rotation.y = Math.PI / 4;
  lanternGroup.add(cap2);
  const ventCone = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.15, 4), mats.ironDark);
  ventCone.position.y = glassH / 2 + 0.27;
  ventCone.rotation.y = Math.PI / 4;
  lanternGroup.add(ventCone);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), mats.ironDark);
  finial.position.y = glassH / 2 + 0.36;
  lanternGroup.add(finial);

  const light = new THREE.PointLight('#ffaa44', 0.4, 15, 1.8);
  light.position.set(0, 0, 0);
  lanternGroup.add(light);

  g.add(lanternGroup);
  markDetailNoShadow(g);
  return { group: g, light };
}

// =========================================================================
// EXACT POLYGONAL / TRAPEZOIDAL ARCHITECTURAL BUILDING & PITCHED ROOF BUILDERS
// Enables 1:1 3D reconstruction of non-rectangular historic survey plans!
// =========================================================================

// Ensure 2D (x, z) polygon is clockwise in screen-space (+X right, +Z down) so (+dz, -dx) is ALWAYS outward normal!
export function ensureCW_XZ(pts) {
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % pts.length];
    area2 += x0 * z1 - x1 * z0;
  }
  return area2 >= 0 ? pts.map((p) => [p[0], p[1]]) : pts.slice().reverse().map((p) => [p[0], p[1]]);
}

// Inset a CW (x, z) polygon slightly inward (meters) so abutting buildings never Z-fight
export function insetPolyXZ(pts, inset = 0.015) {
  const cw = ensureCW_XZ(pts);
  if (inset <= 0) return cw;
  let cx = 0, cz = 0;
  for (const [x, z] of cw) { cx += x; cz += z; }
  cx /= cw.length; cz /= cw.length;
  return cw.map(([x, z]) => {
    const dx = x - cx, dz = z - cz;
    const d = Math.hypot(dx, dz) || 1;
    const f = Math.max(0.5, (d - inset) / d);
    return [cx + dx * f, cz + dz * f];
  });
}

// Build a watertight, distortion-free masonry prism from ANY 2D (x, z) polygon with world-scale brick coursing!
export function createPolygonPrism(pts, height, mats, brickType = 'brickBrewery', inset = 0.015) {
  const g = new THREE.Group();
  const poly = insetPolyXZ(pts, inset);
  const set = mats.sets[brickType] || mats.sets.brickRed;

  // One quad per exterior wall edge with world-scale UV tiling (2.2m horiz x 1.9m vert per tile)
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % poly.length];
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.02) continue;
    const nx = (z1 - z0) / len;
    const nz = -(x1 - x0) / len;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      x0, 0, z0,
      x0, height, z0,
      x1, height, z1,
      x1, 0, z1
    ], 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([
      nx, 0, nz,
      nx, 0, nz,
      nx, 0, nz,
      nx, 0, nz
    ], 3));
    const uMax = Math.max(0.4, len / 2.2);
    const vMax = Math.max(0.4, height / 1.9);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([
      0, 0,
      0, vMax,
      uMax, vMax,
      uMax, 0
    ], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);

    const mat = mats.makeScaledBrick(set, 1, 1);
    const wall = new THREE.Mesh(geo, mat);
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);
  }

  // Solid interior top cap tucked 2cm below eaves
  const capShape = new THREE.Shape();
  poly.forEach(([x, z], idx) => {
    if (idx === 0) capShape.moveTo(x, -z);
    else capShape.lineTo(x, -z);
  });
  capShape.closePath();
  const capGeo = new THREE.ShapeGeometry(capShape);
  const cap = new THREE.Mesh(capGeo, mats.stone);
  cap.rotation.x = -Math.PI / 2;
  cap.position.y = height - 0.02;
  cap.receiveShadow = true;
  g.add(cap);

  return g;
}

// Helper: build a thickened 3D quad roof slope slab from 4 corner Vector3s (eave0, eave1, ridge1, ridge0) with planar world-meter UVs!
export function createRoofSlabMesh(p0, p1, p2, p3, thickness, mat) {
  const e1 = new THREE.Vector3().subVectors(p1, p0);
  const e2 = new THREE.Vector3().subVectors(p3, p0);
  const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
  let a = p0, b = p1, c = p2, d = p3;
  if (n.y < 0) {
    n.negate();
    a = p0; b = p3; c = p2; d = p1;
  }
  const off = n.clone().multiplyScalar(thickness);
  const aT = a.clone().add(off), bT = b.clone().add(off), cT = c.clone().add(off), dT = d.clone().add(off);

  const uAxis = new THREE.Vector3().subVectors(p1, p0).normalize();
  const vAxis = new THREE.Vector3().crossVectors(n, uAxis).normalize();
  if (vAxis.y < 0) vAxis.negate(); // always orient v upward from eaves (0) toward ridge (+) so scalloped tiles hang down!
  const uvOf = (pt) => {
    const rel = new THREE.Vector3().subVectors(pt, p0);
    return [rel.dot(uAxis) / 2.2, rel.dot(vAxis) / 2.0];
  };

  const pos = [];
  const uvs = [];
  const idx = [];
  const pushQuad = (q0, q1, q2, q3) => {
    const base = pos.length / 3;
    for (const q of [q0, q1, q2, q3]) {
      pos.push(q.x, q.y, q.z);
      const [u, v] = uvOf(q);
      uvs.push(u, v);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  pushQuad(aT, bT, cT, dT);
  pushQuad(a, d, c, b); // same diagonal (a-c) as top face so twisted trapezoidal roofs never self-intersect!
  pushQuad(a, b, bT, aT);
  pushQuad(b, c, cT, bT);
  pushQuad(c, d, dT, cT);
  pushQuad(d, a, aT, dT);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Build an EXACT fitted pitched gable roof over ANY 4-corner quadrilateral (trapezoid, skewed quad, rectangle)!
// gableA = [pA0, pA1], gableB = [pB0, pB1] so eaves run pA0->pB0 and pA1->pB1, ridge runs mid(A)->mid(B)
export function createQuadGableRoof({
  pA0, pA1, pB0, pB1,
  yBase,
  pitchH = 1.8,
  overhangEave = 0.22,
  overhangGable = 0.02,
  roofSet = 'clayTile',
  gableBrickType = 'brickBrewery',
  mats,
  gutterEdge = null,
  omitGables = false,
  gableRepeat = 0.45 // 1 matches the courses of createBrickBox and createPolygonPrism
}) {
  const g = new THREE.Group();
  const rA = new THREE.Vector3((pA0[0] + pA1[0]) / 2, yBase + pitchH, (pA0[1] + pA1[1]) / 2);
  const rB = new THREE.Vector3((pB0[0] + pB1[0]) / 2, yBase + pitchH, (pB0[1] + pB1[1]) / 2);
  const ridgeDir = new THREE.Vector3().subVectors(rB, rA);
  const ridgeLen = ridgeDir.length();
  const rUnit = ridgeDir.clone().divideScalar(ridgeLen || 1);

  const vA0 = new THREE.Vector3(pA0[0], yBase, pA0[1]);
  const vA1 = new THREE.Vector3(pA1[0], yBase, pA1[1]);
  const vB0 = new THREE.Vector3(pB0[0], yBase, pB0[1]);
  const vB1 = new THREE.Vector3(pB1[0], yBase, pB1[1]);

  const extendSlope = (eavePt, ridgePt, isA) => {
    const downSlope = new THREE.Vector3().subVectors(eavePt, ridgePt);
    const sLen = downSlope.length() || 1;
    const out = eavePt.clone().addScaledVector(downSlope, overhangEave / sLen);
    out.addScaledVector(rUnit, isA ? -overhangGable : overhangGable);
    return out;
  };
  const extendRidge = (ridgePt, eavePt, isA) => {
    const downSlope = new THREE.Vector3().subVectors(eavePt, ridgePt).normalize();
    const out = ridgePt.clone().addScaledVector(downSlope, 0.03);
    out.addScaledVector(rUnit, isA ? -overhangGable : overhangGable);
    return out;
  };

  const set = mats.sets[roofSet] || mats.sets.clayTile;
  const tileThick = roofSet === 'slateTile' ? 0.008 : 0.011; // Max 11 mm clay tiles / 8 mm Welsh slates
  const roofMat = mats.makeTiledMat(set, 1, 1, roofSet === 'slateTile' ? 0.72 : 0.84, tileThick);

  // Slope 1 (eave A0 -> B0) & Slope 2 (eave A1 -> B1)
  const s1 = createRoofSlabMesh(
    extendSlope(vA0, rA, true),
    extendSlope(vB0, rB, false),
    extendRidge(rB, vB0, false),
    extendRidge(rA, vA0, true),
    tileThick,
    roofMat
  );
  g.add(s1);

  const s2 = createRoofSlabMesh(
    extendSlope(vB1, rB, false),
    extendSlope(vA1, rA, true),
    extendRidge(rA, vA1, true),
    extendRidge(rB, vB1, false),
    tileThick,
    roofMat
  );
  g.add(s2);

  // Follow the actual pitched overhang, including skewed brewery yards.
  if (gutterEdge !== null) {
    const point = (eave,ridge,isA) => {
      const edge = extendSlope(eave,ridge,isA);
      const out = eave.clone().sub(ridge);
      out.y = 0;
      return edge.addScaledVector(out.normalize(),.066).toArray();
    };
    addIronGutter(g,mats,point(gutterEdge===0?vA0:vA1,rA,true),
      point(gutterEdge===0?vB0:vB1,rB,false));
  }

  // Ridge cap along exact centerline from rA to rB:
  // Brewery clay roofs get authentic Victorian pale-buff terracotta saddle ridge tiles with crenellated 3-tooth cresting!
  if (roofSet === 'breweryClayTile') {
    const ridgeGroup = new THREE.Group();
    const totalLen = ridgeLen + overhangGable * 2 + 0.04;
    const mid = rA.clone().addScaledVector(ridgeDir, 0.5);
    ridgeGroup.position.set(mid.x, mid.y - 0.01, mid.z);
    // Align ridgeGroup local +X along horizontal ridge direction rUnit
    ridgeGroup.rotation.y = Math.atan2(-rUnit.z, rUnit.x);

    const ridgeMat = mats.buffTerracotta || mats.stone;
    const seamMat = new THREE.MeshStandardMaterial({ color: '#4c493b', roughness: 0.94 });

    // Angled inverted-V buff terracotta saddle ridge profile extruded along full ridge length
    const saddleShape = new THREE.Shape();
    saddleShape.moveTo(-0.24, -0.08);
    saddleShape.lineTo(0, 0.16);
    saddleShape.lineTo(0.24, -0.08);
    saddleShape.lineTo(0.18, -0.14);
    saddleShape.lineTo(0, 0.06);
    saddleShape.lineTo(-0.18, -0.14);
    saddleShape.closePath();
    const saddleGeo = new THREE.ExtrudeGeometry(saddleShape, { depth: totalLen, bevelEnabled: false });
    saddleGeo.translate(0, 0, -totalLen / 2);
    saddleGeo.rotateY(Math.PI / 2);
    const saddleMesh = new THREE.Mesh(saddleGeo, ridgeMat);
    saddleMesh.castShadow = true;
    saddleMesh.receiveShadow = true;
    ridgeGroup.add(saddleMesh);

    // Individual buff terracotta ridge tile mortar joints + ornamental 3-tooth crenellated / battlemented cresting!
    const tileLen = 0.44;
    const tileCount = Math.max(2, Math.round(totalLen / tileLen));
    const actualTileLen = totalLen / tileCount;
    const crestBase = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen - 0.04, 0.07, 0.062),
      ridgeMat
    );
    crestBase.position.set(0, 0.175, 0);
    crestBase.castShadow = true;
    ridgeGroup.add(crestBase);

    // Build all crenellated merlon teeth & tile joint lines efficiently using InstancedMesh (1 draw call each!)
    const merlonGeo = new THREE.BoxGeometry(actualTileLen * 0.18, 0.14, 0.054);
    const totalMerlons = tileCount * 3;
    const merlonInst = new THREE.InstancedMesh(merlonGeo, ridgeMat, totalMerlons);
    merlonInst.castShadow = true;
    merlonInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let mIdx = 0;

    const seamShape = new THREE.Shape();
    seamShape.moveTo(-0.246, -0.082);
    seamShape.lineTo(0, 0.166);
    seamShape.lineTo(0.246, -0.082);
    seamShape.lineTo(0.21, -0.118);
    seamShape.lineTo(0, 0.095);
    seamShape.lineTo(-0.21, -0.118);
    seamShape.closePath();
    const seamGeo = new THREE.ExtrudeGeometry(seamShape, { depth: 0.016, bevelEnabled: false });
    seamGeo.translate(0, 0, -0.008);
    seamGeo.rotateY(Math.PI / 2);
    const seamInst = new THREE.InstancedMesh(seamGeo, seamMat, Math.max(1, tileCount - 1));

    for (let i = 0; i < tileCount; i++) {
      const tileStartX = -totalLen / 2 + i * actualTileLen;
      const tileCenterX = tileStartX + actualTileLen * 0.5;
      // 3 crisp battlemented teeth/merlons per ridge tile (matching the 3-tooth crenellations in the photo!)
      for (const offsetFrac of [-0.26, 0.0, 0.26]) {
        dummy.position.set(tileCenterX + offsetFrac * actualTileLen, 0.27, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        merlonInst.setMatrixAt(mIdx++, dummy.matrix);
      }
      if (i > 0) {
        dummy.position.set(tileStartX, 0, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        seamInst.setMatrixAt(i - 1, dummy.matrix);
      }
    }
    merlonInst.instanceMatrix.needsUpdate = true;
    seamInst.instanceMatrix.needsUpdate = true;
    ridgeGroup.add(merlonInst);
    if (tileCount > 1) ridgeGroup.add(seamInst);

    g.add(ridgeGroup);
  } else {
    // Standard ridge tile cylinder seated snugly along exact centerline from rA to rB
    const ridgeCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, ridgeLen + overhangGable * 2 + 0.06, 6),
      roofSet === 'slateTile' ? mats.ironDark : mats.terracotta
    );
    ridgeCyl.position.copy(rA).addScaledVector(ridgeDir, 0.5);
    ridgeCyl.position.y += 0.02;
    ridgeCyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rUnit);
    ridgeCyl.castShadow = true;
    g.add(ridgeCyl);
  }

  // Two brick gable triangles (inset slightly inward along ridge & below roof so zero Z-fighting!)
  // Callers that supply their own thick parapet walls can pass omitGables: true.
  if (!omitGables) {
    const gableMat = mats.makeScaledBrick(mats.sets[gableBrickType] || mats.sets.brickRed, gableRepeat, gableRepeat);
    gableMat.side = THREE.DoubleSide;
    const addGableTri = (p0, p1, rTop, insetDirSign) => {
      const shift = rUnit.clone().multiplyScalar(insetDirSign * 0.03);
      const a = p0.clone().lerp(p1, 0.015).add(shift);
      const b = p1.clone().lerp(p0, 0.015).add(shift);
      const c = rTop.clone().add(shift);
      c.y -= 0.012;
      const tGeo = new THREE.BufferGeometry();
      tGeo.setAttribute('position', new THREE.Float32BufferAttribute([
        a.x, a.y, a.z,
        b.x, b.y, b.z,
        c.x, c.y, c.z
      ], 3));
      const span = a.distanceTo(b);
      tGeo.setAttribute('uv', new THREE.Float32BufferAttribute([
        0, 0,
        span / 2.2, 0,
        span / 4.4, pitchH / 1.9
      ], 2));
      tGeo.computeVertexNormals();
      const tri = new THREE.Mesh(tGeo, gableMat);
      tri.castShadow = true;
      tri.receiveShadow = true;
      g.add(tri);
    };
    addGableTri(vA0, vA1, rA, +1);
    addGableTri(vB0, vB1, rB, -1);
  }

  return g;
}

// Set a finished door back into the wall like the windows. Call before adding its
// threshold, which stays at the facade. finishWindowReveals then matches the jambs to the wall.
export function recessDoor(door, mats) {
  const { doorWidth, doorHeight } = door.userData;
  const joinery = new THREE.Group();
  joinery.add(...door.children);
  joinery.traverse(obj => { if (obj.isMesh) obj.renderOrder = RECESSED_WINDOW_ORDER; });
  const w = doorWidth + .18, h = doorHeight + .09;
  const seatFrame = attachWindowRecess(door, {
    w, h, y: h/2, backingMat: mats.ironDark, recessDepth: .28, markBacking: false
  });
  door.add(joinery);
  seatFrame(.16); // front of the door frame
}

// The doorway is positioned in its building's horizontal coordinates.
// Sample across the sill and the leading edge of the lowest tread so the
// steps meet the sloping paving while the door and treads stay level.
export function fitYardSteps(door, width, baseY, groundFn, surfaceHeight, mats, { landing = 0.44, clearance = 0.095, back = 0.05 } = {}) {
  const { x, z } = door.position;
  const c = Math.cos(door.rotation.y), s = Math.sin(door.rotation.y);
  const level = (across, out) => groundFn(x + c * across + s * out, z - s * across + c * out)
    + surfaceHeight - baseY;
  const treadWidth = width + 0.30;
  const sample = out => [-0.5, 0, 0.5].map(t => level(t * treadWidth, out));
  const going = 0.30;
  const threshold = Math.max(0, Math.max(...sample(0), ...sample(landing)) + clearance);
  door.position.y = threshold;

  // Preserve the floor of the uphill range where it stands above the yard.
  const count = Math.max(1, Math.ceil((threshold - level(0, landing)) / 0.17));
  const edge = sample(landing + going * (count - 1));
  const rise = (threshold - edge[1]) / count;
  for (let i = 0; i < count; i++) {
    const out = landing + going * i;
    const top = -i * rise;
    const bottom = i === count - 1
      ? Math.min(...edge, ...sample(0)) - threshold - 0.09
      : top - rise;
    const step = createStoneStep(treadWidth + i * 0.08, top - bottom, out + back, mats);
    step.position.set(0, (bottom + top) / 2, (out - back) / 2);
    door.add(step);
  }
}

// Helper: attach windows, doorway & downpipe aligned cleanly to ANY angled wall segment p0 -> p1 (CW order!)
export function decoratePolygonEdge(group, p0, p1, {
  height,
  floors = 1,
  windowStyle = 'diamond',
  windowLights = 2,
  hasDoors = true,
  doorIndex = 0,
  groundFn,
  surfaceHeight,
  firstWindowFloor = 0,
  mats
}) {
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz);
  if (len < 1.5) return;

  // Outward normal for CW (x, z) polygon edge
  const nx = dz / len;
  const nz = -dx / len;
  const rotY = Math.atan2(nx, nz);

  const numBays = Math.max(1, Math.floor(len / 3.4));
  const spacing = len / (numBays + 0.35);

  for (let f = firstWindowFloor; f < floors; f++) {
    const wy = f === 0 ? 1.75 : (f * (height / floors) + (height / floors) * 0.52);
    if (wy > height - 0.72) continue;

    for (let i = 0; i < numBays; i++) {
      const dist = (i + 0.68) * spacing;
      const t = dist / len;
      const wx = p0[0] + dx * t + nx * 0.02;
      const wz = p0[1] + dz * t + nz * 0.02;

      if (f === 0 && hasDoors && i === doorIndex) {
        const door = createDoor({ w: 1.42, h: 2.32, mats, hasStep: !groundFn, isDouble: true, doorMat: mats.woodDark });
        door.position.set(wx, 0, wz);
        door.rotation.y = rotY;
        if (groundFn) fitYardSteps(door, 1.42, group.position.y, groundFn, surfaceHeight, mats);
        group.add(door);
      } else {
        const win = createWindow({
          w: windowLights === 3 ? 1.60 : 1.12,
          h: f === 0 ? 1.68 : 1.44,
          style: windowStyle,
          lights: windowLights,
          mats
        });
        win.position.set(wx, wy, wz);
        win.rotation.y = rotY;
        group.add(win);
      }
    }
  }

  // Cast-iron rainwater downpipe tucked near edge start (shoe pointing cleanly outward along edge normal!)
  const pipeT = Math.min(0.18, 0.55 / len);
  const pipe = createDownpipe(height-.11, mats, .17);
  pipe.position.set(p0[0] + dx * pipeT + nx * 0.08, 0, p0[1] + dz * pipeT + nz * 0.08);
  pipe.rotation.y = Math.atan2(nx, nz);
  group.add(pipe);
}

// Helper: create an invisible oriented collider box fitted cleanly to any polygon's principal axis
export function createPolygonCollider(pts, height, flagName = 'isBreweryCollider', label = 'Building') {
  const cw = ensureCW_XZ(pts);
  let bestLen = 0, bestAng = 0;
  for (let i = 0; i < cw.length; i++) {
    const a = cw[i], b = cw[(i + 1) % cw.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d > bestLen) {
      bestLen = d;
      bestAng = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    }
  }
  const c = Math.cos(bestAng), s = Math.sin(bestAng);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [x, z] of cw) {
    const u = x * c - z * s;
    const v = x * s + z * c;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  const cx = cu * c + cv * s;
  const cz = -cu * s + cv * c;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.2, maxU - minU), height, Math.max(0.2, maxV - minV)));
  mesh.position.set(cx, height / 2, cz);
  mesh.rotation.y = bestAng;
  mesh.visible = false;
  mesh.userData[flagName] = true;
  mesh.userData.label = label;
  return mesh;
}

// Helper: build a subdivided horizontal PlaneGeometry draped seamlessly onto a terrain height function!
export function createTerrainPlaneGeometry(w, d, segX, segZ, heightFn, cx = 0, cz = 0) {
  const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    pos.setY(i, heightFn(cx + lx, cz + lz));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// Helper: triangulate any 2D THREE.Shape (defined in (x, -z) plane), recursively subdivide long edges,
// and drape every vertex smoothly onto heightFn(x, z) with crisp upward normals!
export function subdivideAndDrapeShapeGeo(shape, heightFn, maxEdge = 3.5, uvScale = 1.0) {
  const base = new THREE.ShapeGeometry(shape);
  const bPos = base.attributes.position;
  const bIdx = base.index;
  const isEdgeFn = typeof maxEdge === 'function';

  const tris = [];
  const pushTri = (a, b, c, depth) => {
    const dAB = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dBC = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const dCA = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const longest = Math.max(dAB, dBC, dCA);
    const limit = isEdgeFn
      ? maxEdge((a[0] + b[0] + c[0]) / 3, -(a[1] + b[1] + c[1]) / 3, longest)
      : maxEdge;
    if (longest <= limit || depth >= 18) {
      tris.push(a, b, c);
      return;
    }
    if (dAB >= dBC && dAB >= dCA) {
      const m = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
      pushTri(a, m, c, depth + 1);
      pushTri(m, b, c, depth + 1);
    } else if (dBC >= dCA) {
      const m = [(b[0] + c[0]) * 0.5, (b[1] + c[1]) * 0.5];
      pushTri(a, b, m, depth + 1);
      pushTri(a, m, c, depth + 1);
    } else {
      const m = [(c[0] + a[0]) * 0.5, (c[1] + a[1]) * 0.5];
      pushTri(a, b, m, depth + 1);
      pushTri(m, b, c, depth + 1);
    }
  };

  if (bIdx) {
    for (let i = 0; i < bIdx.count; i += 3) {
      const i0 = bIdx.getX(i), i1 = bIdx.getX(i + 1), i2 = bIdx.getX(i + 2);
      pushTri([bPos.getX(i0), bPos.getY(i0)], [bPos.getX(i1), bPos.getY(i1)], [bPos.getX(i2), bPos.getY(i2)], 0);
    }
  } else {
    for (let i = 0; i < bPos.count; i += 3) {
      pushTri([bPos.getX(i), bPos.getY(i)], [bPos.getX(i + 1), bPos.getY(i + 1)], [bPos.getX(i + 2), bPos.getY(i + 2)], 0);
    }
  }
  base.dispose();

  // Neighbouring triangles share corners at exactly the same coordinates, so
  // work out each height once. The road camber is costly to evaluate.
  const heights = new Map();
  const heightAt = (x, z) => {
    let row = heights.get(x);
    if (!row) heights.set(x, row = new Map());
    let y = row.get(z);
    if (y === undefined) row.set(z, y = heightFn(x, z));
    return y;
  };

  const outPos = new Float32Array(tris.length * 3);
  const outUv = new Float32Array(tris.length * 2);
  for (let i = 0; i < tris.length; i++) {
    const wx = tris[i][0];
    const wz = -tris[i][1];
    outPos[i * 3] = wx;
    outPos[i * 3 + 1] = heightAt(wx, wz);
    outPos[i * 3 + 2] = wz;
    outUv[i * 2] = wx * uvScale;
    outUv[i * 2 + 1] = wz * uvScale;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
  geo.computeVertexNormals();
  return geo;
}

// Helper: solid weathered masonry foundation skirt extending below local y = 0 so buildings never float on sloping ground!
export function createFoundationSkirt({ w = 0, d = 0, polyLocal = null, depth = 1.15, mats, brickType = 'brickBrewery' }) {
  const h = depth + 0.03;
  if (polyLocal && polyLocal.length >= 3) {
    const skirt = createPolygonPrism(polyLocal, h, mats, brickType, 0.015);
    skirt.position.y = -depth;
    return skirt;
  }
  const skirt = createBrickBox(Math.max(0.2, w - 0.03), h, Math.max(0.2, d - 0.03), mats, brickType);
  skirt.position.y = -depth + h / 2;
  return skirt;
}
