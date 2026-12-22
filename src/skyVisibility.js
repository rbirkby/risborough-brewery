import * as THREE from 'three';

// Half-metre cells, X fastest, then Z, then height. Shared with tools/bake-sky.html.
export const SKY_GRID = {
  origin: new THREE.Vector3(-96, -4, -176),
  size: new THREE.Vector3(224, 24, 240),
  width: 448, depth: 480, height: 48
};

export async function loadSkyVisibility(renderer, signal) {
  const { width, depth, height } = SKY_GRID;
  const gl = renderer.getContext();
  if (!window.DecompressionStream || gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < Math.max(width, depth, height)) return null;
  const response = await fetch(new URL('../assets/sky-visibility.bin', import.meta.url), { signal });
  if (!response.ok) throw new Error('Sky visibility unavailable');
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length !== width * depth * height) throw new Error('Invalid sky visibility grid');
  const map = new THREE.Data3DTexture(bytes, width, depth, height);
  map.format = THREE.RedFormat;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
