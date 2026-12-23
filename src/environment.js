import * as THREE from 'three';
import { createSkies, skyShader } from './skies.js';
import { supportsHDR } from './quality.js';

const ATMOSPHERES = {
  golden: {
    name: 'Golden Hour',
    sunPos: new THREE.Vector3(-56, 17, 30),
    sunColor: new THREE.Color('#ffbe78'),
    sunIntensity: 3.1,
    hemiSky: new THREE.Color('#8cb4db'),
    hemiGround: new THREE.Color('#94795e'),
    hemiIntensity: 1.17,
    fillColor: new THREE.Color('#ffd3a6'),
    fillIntensity: 0.32,
    fogColor: new THREE.Color('#d9b691'),
    fogDensity: 0.0046,
    skyTop: new THREE.Color('#355c8c'),
    skyMid: new THREE.Color('#8ba5bd'),
    skyHorizon: new THREE.Color('#f0bd88'),
    sunGlow: new THREE.Color('#ffe0a8'),
    lampIntensity: 4.1,
    windowEmissive: 0.47,
    exposure: 1.08,
    diffusion: 0.24
  },
  morning: {
    name: 'Edwardian Morning',
    sunPos: new THREE.Vector3(52, 48, 34),
    sunColor: new THREE.Color('#ffe3c2'),
    sunIntensity: 3.4,
    hemiSky: new THREE.Color('#b6d4f0'),
    hemiGround: new THREE.Color('#997858'),
    hemiIntensity: 1.12,
    fillColor: new THREE.Color('#cde0f5'),
    fillIntensity: 0.35,
    fogColor: new THREE.Color('#cfdbe3'),
    fogDensity: 0.0052,
    skyTop: new THREE.Color('#4d7fb5'),
    skyMid: new THREE.Color('#9ec0dc'),
    skyHorizon: new THREE.Color('#e6edf2'),
    sunGlow: new THREE.Color('#fff9e8'),
    lampIntensity: 1.35,
    windowEmissive: 0.13,
    exposure: 1.04,
    diffusion: 0.15
  },
  dusk: {
    name: 'Gaslight Dusk',
    sunPos: new THREE.Vector3(-62, 8, 22),
    sunColor: new THREE.Color('#e8844c'),
    sunIntensity: 0.92,
    hemiSky: new THREE.Color('#6280ac'),
    hemiGround: new THREE.Color('#59586b'),
    hemiIntensity: 1.22,
    fillColor: new THREE.Color('#5a79b0'),
    fillIntensity: 0.30,
    fogColor: new THREE.Color('#34435f'),
    fogDensity: 0.0068,
    skyTop: new THREE.Color('#0c1426'),
    skyMid: new THREE.Color('#21304f'),
    skyHorizon: new THREE.Color('#8c4c38'),
    sunGlow: new THREE.Color('#f08242'),
    lampIntensity: 11.5,
    windowEmissive: 1.45,
    exposure: 1.18,
    diffusion: 0.48
  }
};

// Soft circular smoke puff canvas texture
function createSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(225, 220, 212, 0.55)');
  g.addColorStop(0.45, 'rgba(195, 190, 184, 0.26)');
  g.addColorStop(1, 'rgba(170, 165, 160, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Three r188 also reflects the hemisphere light in every physical material. The
// sky panorama already supplies those reflections, so counting both greys the
// foliage and paving. Keep the hemisphere light to diffuse bounce only.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  /vec3 radiance = getIndirectLightRadiance\([^;]*;/, 'vec3 radiance = vec3( 0.0 );');

export function createEnvironment(renderer, scene, mats, gasLights, chimneyTopPos, quality, prepareLighting = null) {
  const shadowMapSize = quality.shadowMapSize || 2048;
  const enableShadows = quality.shadows !== false;

  // Keep the procedural dome as a fallback for failed panorama requests.
  const skies = createSkies(scene, supportsHDR(renderer), prepareLighting);
  const fog = new THREE.FogExp2(ATMOSPHERES.morning.fogColor, ATMOSPHERES.morning.fogDensity);
  scene.fog = fog;
  const skyUniforms = {
    ...skies.uniforms,
    uHaze: { value: fog.color },
    uTopColor: { value: ATMOSPHERES.morning.skyTop.clone() },
    uMidColor: { value: ATMOSPHERES.morning.skyMid.clone() },
    uHorizonColor: { value: ATMOSPHERES.morning.skyHorizon.clone() },
    uSunColor: { value: ATMOSPHERES.morning.sunGlow.clone() },
    uSunDir: { value: ATMOSPHERES.morning.sunPos.clone().normalize() },
    uTime: { value: 0 }
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }
    `,
    fragmentShader: `
      ${skyShader}
      uniform vec3 uHaze;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      vec3 fallbackSky(vec3 dir) {
        float h = clamp(dir.y, 0.0, 1.0);

        // Smooth 3-stop atmospheric sky gradient
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));

        // Soft volumetric English sky clouds
        if (dir.y > 0.03) {
          vec2 cloudUV = dir.xz / (dir.y + 0.24) * 1.15 + vec2(uTime * 0.008, uTime * 0.003);
          float n = fbm(cloudUV);
          float cloudMask = smoothstep(0.47, 0.78, n) * smoothstep(0.03, 0.22, dir.y) * 0.42;
          vec3 cloudCol = mix(uHorizonColor * 1.08, uSunColor * 1.05, 0.45);
          col = mix(col, cloudCol, cloudMask);
        }

        // Solar Mie glow & warm disk (clamp > 0 to avoid GLSL pow(0.0, x) NaN on Metal!)
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0001);
        col += uSunColor * pow(sunAmt, 10.0) * 0.42;
        col += uSunColor * pow(sunAmt, 180.0) * 0.85;

        return col;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 col = vec3(0.);
        if (toTint.r == 0. || (progress < 1. && fromTint.r == 0.)) col = fallbackSky(dir);
        vec3 sky = panorama(skyTo, toTint, dir, col);
        if (progress < 1.) sky = mix(panorama(skyFrom, fromTint, dir, col), sky, smoothstep(0., 1., progress));
        // Match the distant ground colour at the skyline during the descent.
        gl_FragColor = vec4(mix(uHaze, sky, smoothstep(0., .115, dir.y)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(360, 32, 20), skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = 100;
  scene.add(skyDome);

  // 3. Key Sun Directional Light (high-res soft shadows on desktop; lighter map on mobile)
  const sunLight = new THREE.DirectionalLight(ATMOSPHERES.morning.sunColor, ATMOSPHERES.morning.sunIntensity);
  sunLight.target.position.set(14, 3, -16);
  scene.add(sunLight.target);
  const sunDirection = new THREE.Vector3();
  const alignSun = () => {
    sunDirection.copy(sunLight.position).sub(sunLight.target.position).normalize();
    skyUniforms.uSunDir.value.copy(sunDirection);
  };
  const targetPosition = new THREE.Vector3();
  sunLight.castShadow = enableShadows;
  if (enableShadows) {
    sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 380;
    sunLight.shadow.camera.left = -152; // reaches the Buckingham Arms
    sunLight.shadow.camera.right = 126;
    sunLight.shadow.camera.top = 100;
    sunLight.shadow.camera.bottom = -100;
    sunLight.shadow.bias = -0.00011;
    sunLight.shadow.normalBias = 0.045;
  }
  scene.add(sunLight);

  // Sky/Ground Hemisphere bounce light
  const hemiLight = new THREE.HemisphereLight(
    ATMOSPHERES.morning.hemiSky,
    ATMOSPHERES.morning.hemiGround,
    ATMOSPHERES.morning.hemiIntensity
  );
  scene.add(hemiLight);

  // Subtle architectural bounce fill light from opposite angle
  const fillLight = new THREE.DirectionalLight(ATMOSPHERES.morning.fillColor, ATMOSPHERES.morning.fillIntensity);
  fillLight.position.set(40, 18, -32);
  scene.add(fillLight);

  // 4. Drifting Coal Smoke Plume from the 60-Foot Brewery Chimney Shaft!
  const smokeTex = createSmokeTexture();
  const smokeSprites = [];
  const smokeCount = 26;
  for (let i = 0; i < smokeCount; i++) {
    const smMat = new THREE.SpriteMaterial({
      map: smokeTex,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      color: new THREE.Color('#d8d2c8')
    });
    const sp = new THREE.Sprite(smMat);
    const phase = i / smokeCount;
    sp.userData = {
      phase,
      driftSeed: Math.sin(i * 12.9898) * 0.5
    };
    scene.add(sp);
    smokeSprites.push(sp);
  }

  let currentMode = 'morning';
  let targetPreset = ATMOSPHERES.morning;
  let aerialFogMult = 1.0;
  let diffusion = targetPreset.diffusion;
  let exposure = targetPreset.exposure;
  const windowLights = varyWindows(scene, mats);
  let shadowAge = 0;

  function setAerialView(isAerial, instant = false) {
    aerialFogMult = isAerial ? 0.32 : 1.0;
    if (instant) fog.density = targetPreset.fogDensity * aerialFogMult;
  }

  function setAtmosphere(mode, instant = false) {
    if (!Object.hasOwn(ATMOSPHERES, mode)) return;
    currentMode = mode;
    targetPreset = ATMOSPHERES[mode];
    targetPosition.copy(targetPreset.sunPos).setLength(180).add(sunLight.target.position);
    if (instant) {
      diffusion = targetPreset.diffusion;
      exposure = targetPreset.exposure;
      sunLight.position.copy(targetPosition);
      sunLight.shadow.needsUpdate = true;
      sunLight.color.copy(targetPreset.sunColor);
      sunLight.intensity = targetPreset.sunIntensity;
      hemiLight.color.copy(targetPreset.hemiSky);
      hemiLight.groundColor.copy(targetPreset.hemiGround);
      hemiLight.intensity = targetPreset.hemiIntensity;
      fillLight.color.copy(targetPreset.fillColor);
      fillLight.intensity = targetPreset.fillIntensity;
      fog.color.copy(targetPreset.fogColor);
      fog.density = targetPreset.fogDensity * aerialFogMult;
      skyUniforms.uTopColor.value.copy(targetPreset.skyTop);
      skyUniforms.uMidColor.value.copy(targetPreset.skyMid);
      skyUniforms.uHorizonColor.value.copy(targetPreset.skyHorizon);
      skyUniforms.uSunColor.value.copy(targetPreset.sunGlow);
      alignSun();
      mats.windowGlassSash.emissiveIntensity = targetPreset.windowEmissive;
      mats.windowGlassPlain.emissiveIntensity = mats.windowGlassSash.emissiveIntensity;
      mats.windowGlassDiamond.emissiveIntensity = targetPreset.windowEmissive * 1.15;
      mats.lampGlowMat.emissiveIntensity = targetPreset.lampIntensity * 0.65 + 0.5;
      for (const gl of gasLights) gl.intensity = targetPreset.lampIntensity;
    }
    return skies.select(mode, targetPreset.sunPos, instant);
  }

  function update(dt, elapsed, gatesMoving = false, refreshShadows = true) {
    skies.update(dt);
    skyUniforms.uTime.value = elapsed;
    const k = Math.min(1, dt * 2.8);

    // Smoothly interpolate all lighting & sky parameters
    const changing = sunLight.position.distanceToSquared(targetPosition) > .0001;
    if (changing) sunLight.position.lerp(targetPosition, k);
    shadowAge += dt;
    // Redrawing the town's shadows costs a visible hitch while the camera moves.
    // Swaying trees and nodding horses barely shift theirs, so they can wait.
    if (changing || gatesMoving || (refreshShadows && shadowAge > .5)) {
      sunLight.shadow.needsUpdate = true;
      shadowAge = 0;
    }
    sunLight.color.lerp(targetPreset.sunColor, k);
    sunLight.intensity += (targetPreset.sunIntensity - sunLight.intensity) * k;

    hemiLight.color.lerp(targetPreset.hemiSky, k);
    hemiLight.groundColor.lerp(targetPreset.hemiGround, k);
    hemiLight.intensity += (targetPreset.hemiIntensity - hemiLight.intensity) * k;

    fillLight.color.lerp(targetPreset.fillColor, k);
    fillLight.intensity += (targetPreset.fillIntensity - fillLight.intensity) * k;

    fog.color.lerp(targetPreset.fogColor, k);
    fog.density += (targetPreset.fogDensity * aerialFogMult - fog.density) * k;

    skyUniforms.uTopColor.value.lerp(targetPreset.skyTop, k);
    skyUniforms.uMidColor.value.lerp(targetPreset.skyMid, k);
    skyUniforms.uHorizonColor.value.lerp(targetPreset.skyHorizon, k);
    skyUniforms.uSunColor.value.lerp(targetPreset.sunGlow, k);
    alignSun();

    exposure += (targetPreset.exposure - exposure) * k;
    renderer.toneMappingExposure = exposure;
    diffusion += (targetPreset.diffusion - diffusion) * k;

    // Warm window glow & Victorian gas street lamp flicker!
    mats.windowGlassSash.emissiveIntensity += (targetPreset.windowEmissive - mats.windowGlassSash.emissiveIntensity) * k;
    mats.windowGlassPlain.emissiveIntensity = mats.windowGlassSash.emissiveIntensity;
    mats.windowGlassDiamond.emissiveIntensity += (targetPreset.windowEmissive * 1.15 - mats.windowGlassDiamond.emissiveIntensity) * k;
    mats.lampGlowMat.emissiveIntensity += ((targetPreset.lampIntensity * 0.65 + 0.5) - mats.lampGlowMat.emissiveIntensity) * k;

    for (const { glass, original } of windowLights) glass.emissiveIntensity = original.emissiveIntensity;

    for (let i = 0; i < gasLights.length; i++) {
      const flicker = 1.0 + Math.sin(elapsed * 7.5 + i * 2.3) * 0.04 + Math.cos(elapsed * 13.1 + i) * 0.025;
      const desired = targetPreset.lampIntensity * flicker;
      gasLights[i].intensity += (desired - gasLights[i].intensity) * k;
    }

    // Animate drifting chimney coal smoke puffs
    if (chimneyTopPos) {
      for (const sp of smokeSprites) {
        sp.userData.phase = (sp.userData.phase + dt * 0.055) % 1.0;
        const p = sp.userData.phase;
        // Drift gently upward and East-Northeast with the breeze
        sp.position.set(
          chimneyTopPos.x + p * 14.5 + Math.sin(elapsed * 0.6 + p * 5.0) * (0.4 + p * 1.5),
          chimneyTopPos.y + 0.4 + p * 10.5,
          chimneyTopPos.z - p * 6.5 + sp.userData.driftSeed * p * 3.5
        );
        const s = 1.1 + p * 6.2;
        sp.scale.set(s, s * 0.85, 1);
        const fadeIn = Math.min(1, p * 5.5);
        const fadeOut = Math.pow(1 - p, 1.35);
        sp.material.opacity = fadeIn * fadeOut * (currentMode === 'dusk' ? 0.16 : 0.34);
      }
    }
    return changing || skies.uniforms.progress.value < 1;
  }

  sunLight.shadow.autoUpdate = false;

  return {
    setAtmosphere,
    setAerialView,
    sunLight, sunDirection,
    get diffusion() { return diffusion; },
    setShadowSize(size) {
      const shadow = sunLight.shadow;
      if (shadow.mapSize.x === size) return;
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(size, size);
      shadow.needsUpdate = true;
    },
    getAtmosphere: () => currentMode,
    update
  };
}

// A few shared levels keep neighbouring panes consistent without creating
// a unique program/material for each window. The seed is fixed in site space.
function varyWindows(scene, mats) {
  const variants = new Map();
  scene.updateMatrixWorld();
  scene.traverseVisible(obj => {
    const original = obj.material;
    if (original !== mats.windowGlassSash && original !== mats.windowGlassPlain && original !== mats.windowGlassDiamond) return;
    const { x, y, z } = new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld);
    const seed = Math.sin(Math.floor(x / 3) * 12.9 + Math.floor(z / 3) * 17 + Math.floor(y / 3) * 8.13) * 7343;
    const level = Math.floor((seed - Math.floor(seed)) * 5);
    const key = original.id * 5 + level;
    if (!variants.has(key)) {
      const glass = original.clone();
      glass.emissive.multiplyScalar([.08, .23, .62, 1.15, 2.4][level]);
      glass.opacity = .66;
      glass.roughness = .13;
      glass.metalness = .44;
      variants.set(key, { glass, original });
    }
    obj.material = variants.get(key).glass;
  });
  return [...variants.values()];
}
