// Offline only. Open bake-sky.html on the same static server as the site.
// Each orthographic depth map tells us which points can see one direction
// of the sky. Accumulate visibility over an equal-area hemisphere, once.
import * as THREE from 'three';
import { buildReconstruction } from '../src/world.js';
import { SKY_GRID } from '../src/skyVisibility.js';

const { origin, size, width, depth, height } = SKY_GRID;
const renderer = new THREE.WebGLRenderer();
const scene = new THREE.Scene();
await buildReconstruction(scene);
scene.traverse(obj => {
  if (obj.userData.animated || (obj.isMesh && !obj.castShadow)) obj.visible = false;
});
scene.overrideMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const center = size.clone().multiplyScalar(.5).add(origin);
const eye = new THREE.OrthographicCamera(-150, 150, 150, -150, 1, 420);
const shadow = new THREE.WebGLRenderTarget(2048, 2048, {
  depthTexture: new THREE.DepthTexture(2048, 2048)
});

// Pack horizontal slices into a 2D target for portable WebGL2 readback.
const columns = 8;
const atlas = new THREE.WebGLRenderTarget(width * columns, depth * height / columns, { depthBuffer: false });
const matrix = new THREE.Matrix4();
const pass = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: {
    sun: { value: matrix }, depths: { value: shadow.depthTexture },
    origin: { value: origin }, size: { value: size }
  },
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform mat4 sun;
    uniform highp sampler2D depths;
    uniform vec3 origin, size;
    void main() {
      vec2 slice = gl_FragCoord.xy / vec2(${width}., ${depth}.);
      float level = dot(floor(slice), vec2(1., ${columns}.));
      vec3 point = origin + size * vec3(fract(slice.x), (level + .5) / ${height}., fract(slice.y));
      vec3 uv = (sun * vec4(point, 1.)).xyz * .5 + .5;
      float visible = step(uv.z - .00016, texture2D(depths, uv.xy).r);
      gl_FragColor = vec4(vec3(visible * (3./255.)), 1.);
    }`,
  transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false
}));
pass.frustumCulled = false;
renderer.autoClear = false;
renderer.setRenderTarget(atlas);
renderer.clear();
const status = document.querySelector('p');
const samples = 85;
for (let i = 0; i < samples; ++i) {
  const y = (i + .5) / samples, r = Math.sqrt(1 - y * y), angle = i * 2.39996323;
  eye.position.set(r * Math.cos(angle), y, r * Math.sin(angle)).multiplyScalar(210).add(center);
  eye.lookAt(center);
  renderer.setRenderTarget(shadow);
  renderer.clear();
  renderer.render(scene, eye);
  matrix.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
  renderer.setRenderTarget(atlas);
  renderer.render(pass, eye);
  status.textContent = `Sky direction ${i + 1} of ${samples}`;
  await new Promise(requestAnimationFrame);
}
const pixels = new Uint8Array(atlas.width * atlas.height * 4);
renderer.readRenderTargetPixels(atlas, 0, 0, atlas.width, atlas.height, pixels);
const data = new Uint8Array(width * depth * height);
for (let y = 0; y < height; ++y) {
  for (let z = 0; z < depth; ++z) {
    const row = (Math.floor(y / columns) * depth + z) * atlas.width + (y % columns) * width;
    for (let x = 0; x < width; ++x) data[(y * depth + z) * width + x] = pixels[(row + x) * 4];
  }
}
if (!data.includes(0) || !data.includes(255)) throw new Error('Invalid bake. Check the WebGL output.');
const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'));
const link = document.createElement('a');
link.href = URL.createObjectURL(await new Response(stream).blob());
link.download = 'sky-visibility.bin';
link.textContent = 'Save sky-visibility.bin in assets/';
status.replaceChildren(link);
renderer.dispose();
