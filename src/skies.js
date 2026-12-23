import * as THREE from 'three';
import { optionalAsset } from './assets.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

// The three panoramas share the same sun azimuth, ~36 degrees south of east.
// Use the same rotation for the visible sky and Three's prefiltered reflections.
const skies = {
  morning: { file: 'kloofendal_38d_partly_cloudy_puresky', tint: [1.16, 1.19, 1.25], intensity: .37 },
  golden: { file: 'qwantani_sunset_puresky', tint: [1.26, 1.02, .83], intensity: .25 },
  dusk: { file: 'belfast_sunset_puresky', tint: [.17, .21, .38], intensity: .047 }
};
const cache = new Map();

export function loadSky(mode) {
  if (!cache.has(mode)) {
    const url = new URL(`../assets/sky/${skies[mode].file}.hdr`, import.meta.url);
    const promise = optionalAsset('Sky panorama', async () => {
      const texture = await new HDRLoader().loadAsync(url.href);
      texture.mapping = THREE.EquirectangularReflectionMapping;
      texture.wrapS = THREE.RepeatWrapping;
      return texture;
    });
    cache.set(mode, promise);
    promise.then(texture => { if (!texture) cache.delete(mode); });
  }
  return cache.get(mode);
}

export const skyShader = /* glsl */`
  uniform sampler2D skyFrom, skyTo;
  uniform vec4 fromTint, toTint;
  uniform float progress;
  vec3 panorama(sampler2D sky, vec4 tint, vec3 dir, vec3 fallback) {
    if (tint.r == 0.) return fallback;
    vec2 uv = vec2((atan(dir.z, dir.x) + tint.w) / 6.2831853, asin(clamp(dir.y, -1., 1.)) / 3.14159265) + .5;
    return texture2D(sky, uv).rgb * tint.rgb;
  }
`;

export function createSkies(scene, imageLighting, prepareLighting = null) {
  const uniforms = {
    skyFrom: { value: null }, skyTo: { value: null },
    fromTint: { value: new THREE.Vector4() }, toTint: { value: new THREE.Vector4() },
    progress: { value: 1 }
  };
  let generation = 0;
  let intensity = 0;
  async function select(mode, direction, instant) {
    const id = ++generation;
    const texture = await loadSky(mode);
    const show = () => {
      if (id === generation) apply(texture, mode, direction, instant);
    };
    // The first panorama adds image lighting to every material.
    if (prepareLighting && imageLighting && texture && !scene.environment) await prepareLighting(texture, show);
    else show(); // Ignored if another atmosphere was selected while loading.
  }
  function apply(texture, mode, direction, instant) {
    const next = skies[mode];
    const angle = .626 - Math.atan2(direction.z, direction.x);
    uniforms.skyFrom.value = uniforms.skyTo.value;
    uniforms.fromTint.value.copy(uniforms.toTint.value);
    uniforms.skyTo.value = texture;
    uniforms.toTint.value.set(...(texture ? next.tint : [0, 0, 0]), angle);
    uniforms.progress.value = instant ? 1 : 0;
    // Sampling the sky directly still works without a floating-point render target.
    scene.environment = imageLighting ? texture : null;
    scene.environmentRotation.y = angle;
    intensity = scene.environment ? next.intensity : 0;
    if (instant) scene.environmentIntensity = intensity;
  }
  function update(dt) {
    uniforms.progress.value = Math.min(1, uniforms.progress.value + dt * 1.25);
    scene.environmentIntensity += (intensity - scene.environmentIntensity) * Math.min(1, dt * 3);
  }
  return { uniforms, select, update };
}
