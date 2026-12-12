import * as THREE from 'three';

// The survey model is assembled from thousands of small, independently positioned
// timbers, bricks, glazing bars, etc. Combine by neighbourhood to keep frustum
// culling useful. Coordinates are relative to the nearest animated pivot.
export function batchArchitecture(scene) {
  scene.updateMatrixWorld(true);
  const batches = new Map();
  const sources = [];

  function visit(obj, anchor, inverse) {
    if (!obj.visible) return;
    if (obj.userData.animated) {
      anchor = obj;
      inverse = anchor.matrixWorld.clone().invert();
    }
    for (const child of obj.children) visit(child, anchor, inverse);
    if (!obj.isMesh || obj === anchor || obj.children.length || obj.isInstancedMesh || obj.isSkinnedMesh) return;

    const geo = obj.geometry;
    if (!geo.attributes.normal || !geo.attributes.uv ||
        Object.keys(geo.attributes).length !== 3 || geo.drawRange.count !== Infinity) return;

    // Glass needs individual depth sorting. Cutout foliage can be batched per canopy.
    const materials = [].concat(obj.material);
    if (materials.some(m => !m || (m.transparent && !m.alphaTest))) return;
    const matrix = new THREE.Matrix4().multiplyMatrices(inverse, obj.matrixWorld);
    if (matrix.determinant() <= 0) return;
    const x = Math.floor(obj.matrixWorld.elements[12] / 24);
    const z = Math.floor(obj.matrixWorld.elements[14] / 24);
    const parts = Array.isArray(obj.material) ? geo.groups : [
      { start: 0, count: geo.index?.count ?? geo.attributes.position.count, materialIndex: 0 }
    ];
    if (!parts.length) return;
    for (const part of parts) {
      const material = materials[part.materialIndex];
      const key = [anchor.id, material.id, x, z, obj.castShadow, obj.receiveShadow, obj.renderOrder].join('/');
      if (!batches.has(key)) batches.set(key, { anchor, material, source: obj, parts: [] });
      batches.get(key).parts.push({ geo, matrix, start: part.start, count: part.count });
    }
    sources.push(obj);
  }

  visit(scene, scene, new THREE.Matrix4());
  for (const obj of sources) obj.removeFromParent();
  for (const { anchor, material, source, parts } of batches.values()) {
    const mesh = new THREE.Mesh(combine(parts), material);
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    mesh.renderOrder = source.renderOrder;
    mesh.matrixAutoUpdate = false;
    anchor.add(mesh);
  }
}

// A single box can contribute to three different materials. Copy only the
// referenced vertices of each part, preserving its normals, winding and UVs.
function combine(parts) {
  const count = parts.reduce((n, p) => n + p.count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const index = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  const v = new THREE.Vector3();
  const n = new THREE.Matrix3();
  const ids = new Map();
  let vertex = 0, cursor = 0;
  for (const { geo, matrix, start, count } of parts) {
    n.getNormalMatrix(matrix);
    ids.clear();
    for (let i = start; i < start + count; i++) {
      const j = geo.index ? geo.index.getX(i) : i;
      if (!ids.has(j)) {
        v.fromBufferAttribute(geo.attributes.position, j).applyMatrix4(matrix).toArray(position, 3 * vertex);
        v.fromBufferAttribute(geo.attributes.normal, j).applyNormalMatrix(n).toArray(normal, 3 * vertex);
        uv[2 * vertex] = geo.attributes.uv.getX(j);
        uv[2 * vertex + 1] = geo.attributes.uv.getY(j);
        ids.set(j, vertex++);
      }
      index[cursor++] = ids.get(j);
    }
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.BufferAttribute(position.slice(0, vertex * 3), 3));
  result.setAttribute('normal', new THREE.BufferAttribute(normal.slice(0, vertex * 3), 3));
  result.setAttribute('uv', new THREE.BufferAttribute(uv.slice(0, vertex * 2), 2));
  result.setIndex(new THREE.BufferAttribute(index, 1));
  return result;
}
