import * as THREE from 'three';
import { getTerrainHeight } from './terrainData.js';
import { GARDEN_POLYGONS_PX, mapToWorld, clearHighStreet, clearDukeStreet, clearRearBuildings, onBackLane } from './mapLayout.js';
import { getSharedLeafClusterGeo } from './malthouseAndSquare.js';

// Interpretive background planting. The surveyed town, roads and colliders
// are left alone. Reuse the existing tree cards with a denser distant canopy.
export function addLandscape(scene, mats) {
  let seed = 1905;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const trees = [];
  function grove(x, z, count, spread, height, cleared = false) {
    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2, r = Math.sqrt(rand()) * spread;
      const [tx,tz] = clearRearBuildings(...clearDukeStreet(...clearHighStreet(x + r * Math.cos(angle), z + r * Math.sin(angle))));
      const h = height * (.59 + .5 * rand());
      // No tree stands in the lane; those beside it keep their places.
      if (!cleared && !onBackLane(tx, tz)) trees.push({ x: tx, y: getTerrainHeight(tx, tz) - .26, z: tz, h });
    }
  }

  for (let i = 0; i < 36; ++i) {
    const a = i * 2.39996;
    // Leave space behind the easternmost sheds on Back Lane.
    const setback = Math.cos(a) > 0 && Math.sin(a) < 0 ? 1.09 : 1;
    grove(setback * 157 * Math.cos(a), setback * 130 * Math.sin(a), 10, 14, 17);
  }
  // The yard behind the Cross Keys is open. Its two groves still draw from the
  // seed, so every other tree keeps its place.
  for (const [x, z, cleared] of [[-23,-80], [21,-84], [61,-81], [-67,-50], [-98,-22],
    [-108,5], [-52,53], [-14,63], [65,54,true], [103,13], [131,-31], [139,-69], [88,49,true]]) {
    grove(x, z, 6, 8, 14, cleared);
  }
  for (const plot of GARDEN_POLYGONS_PX) {
    const pts = plot.pts;
    const x = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const y = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const centre = mapToWorld(x, y);
    grove(centre.x, centre.z, 3, 2.7, 7.8);
  }
  // Between the two roads beyond the Buckingham Arms, and closing the view along each.
  for (const [x, z, count, spread, height] of [[8, -167, 5, 5, 12], [12, -184, 6, 8, 15], [-32, -172, 6, 6, 14],
    [-62, -186, 10, 12, 15], [-94, -170, 10, 12, 16], [62, -186, 10, 12, 15], [92, -168, 10, 12, 16]]) {
    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2, r = Math.sqrt(rand()) * spread;
      const [tx, tz] = clearRearBuildings(x + r * Math.cos(angle), z + r * Math.sin(angle));
      trees.push({ x: tx, y: getTerrainHeight(tx, tz) - .26, z: tz, h: height * (.59 + .5 * rand()) });
    }
  }

  const card = document.createElement('canvas');
  card.width = card.height = 512;
  const ctx = card.getContext('2d');
  for (let j = 0; j < 100; j++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 191;
    const x = 256 + r * Math.sin(a), y = 256 + r * Math.cos(a);
    const tone = Math.floor(80 + rand() * 175);
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
    for (let k = 0; k < 40; k++) {
      const f = rand() * Math.PI * 2, d = rand() * 60;
      ctx.beginPath();
      ctx.ellipse(x + d * Math.cos(f), y + d * Math.sin(f), 3 + rand() * 4, 2 + rand() * 2, f, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const leaf = new THREE.MeshLambertMaterial({
    map: new THREE.CanvasTexture(card), side: THREE.DoubleSide, alphaTest: .32
  });
  // Avoid dark streaks from nearly edge-on fronds. The bent normals describe
  // a whole clump of leaves so both sides of a cutout get the same lighting.
  leaf.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <alphatest_fragment>', `
        vec3 plane = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        diffuseColor.a *= smoothstep(.08, .53, abs(dot(plane, normalize(vViewPosition))));
        #include <alphatest_fragment>`)
      .replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        vec3 up = viewMatrix[1].xyz;
        normal = normalize(.55 * normal * faceDirection + up);`);
  };
  const clusters = 17;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.009, .019, .62, 6), mats.treeBark, trees.length);
  const crowns = new THREE.InstancedMesh(getSharedLeafClusterGeo(), leaf, trees.length * clusters);
  const part = new THREE.Object3D();
  trees.forEach(({ x, y, z, h }, i) => {
    part.rotation.set(0, 0, 0);
    part.scale.setScalar(h);
    part.position.set(x, y + h * .31, z);
    part.updateMatrix();
    trunks.setMatrixAt(i, part.matrix);
    const colour = new THREE.Color().setHSL(.185 + .065 * rand(), .35 + .34 * rand(), .047 + .046 * rand());
    for (let k = 0; k < clusters; k++) {
      const a = k * 2.4 + i, r = h * .225 * Math.sqrt(k / clusters), s = h * (.205 + .175 * rand());
      const elevation = .54 + rand() * .29 - .49 * r / h;
      part.position.set(x + r * Math.cos(a), y + h * elevation, z + r * Math.sin(a));
      part.scale.set(s, s * 1.12, s);
      part.rotation.set(rand() - .5, a, rand() - .5);
      part.updateMatrix();
      crowns.setMatrixAt(i * clusters + k, part.matrix);
      crowns.setColorAt(i * clusters + k, colour.clone().multiplyScalar(1.26 * elevation + rand() * .61));
    }
  });
  for (const mesh of [trunks, crowns]) {
    mesh.castShadow = true;
    mesh.receiveShadow = mesh === trunks;
    scene.add(mesh);
  }
}
