import * as THREE from 'three';

const ATMOSPHERES = {
  golden: {
    name: 'Golden Hour',
    sunPos: new THREE.Vector3(-56, 25, 30),
    sunColor: new THREE.Color('#ffbe78'),
    sunIntensity: 3.1,
    hemiSky: new THREE.Color('#8cb4db'),
    hemiGround: new THREE.Color('#5a4636'),
    hemiIntensity: 0.72,
    fillColor: new THREE.Color('#ffd3a6'),
    fillIntensity: 0.32,
    fogColor: new THREE.Color('#d9b691'),
    fogDensity: 0.0046,
    skyTop: new THREE.Color('#355c8c'),
    skyMid: new THREE.Color('#8ba5bd'),
    skyHorizon: new THREE.Color('#f0bd88'),
    sunGlow: new THREE.Color('#ffe0a8'),
    lampIntensity: 0.55,
    windowEmissive: 0.16,
    exposure: 1.08,
    bloomStrength: 0.24
  },
  morning: {
    name: 'Edwardian Morning',
    sunPos: new THREE.Vector3(52, 34, 34),
    sunColor: new THREE.Color('#fff1dc'),
    sunIntensity: 2.85,
    hemiSky: new THREE.Color('#b6d4f0'),
    hemiGround: new THREE.Color('#6b6358'),
    hemiIntensity: 0.92,
    fillColor: new THREE.Color('#cde0f5'),
    fillIntensity: 0.35,
    fogColor: new THREE.Color('#cfdbe3'),
    fogDensity: 0.0052,
    skyTop: new THREE.Color('#4d7fb5'),
    skyMid: new THREE.Color('#9ec0dc'),
    skyHorizon: new THREE.Color('#e6edf2'),
    sunGlow: new THREE.Color('#fff9e8'),
    lampIntensity: 0.08,
    windowEmissive: 0.04,
    exposure: 1.04,
    bloomStrength: 0.15
  },
  dusk: {
    name: 'Gaslight Dusk',
    sunPos: new THREE.Vector3(-62, 8, 22),
    sunColor: new THREE.Color('#e8844c'),
    sunIntensity: 0.92,
    hemiSky: new THREE.Color('#3c5582'),
    hemiGround: new THREE.Color('#302620'),
    hemiIntensity: 0.65,
    fillColor: new THREE.Color('#5a79b0'),
    fillIntensity: 0.30,
    fogColor: new THREE.Color('#232d42'),
    fogDensity: 0.0068,
    skyTop: new THREE.Color('#0c1426'),
    skyMid: new THREE.Color('#21304f'),
    skyHorizon: new THREE.Color('#8c4c38'),
    sunGlow: new THREE.Color('#f08242'),
    lampIntensity: 4.8,
    windowEmissive: 1.15,
    exposure: 1.18,
    bloomStrength: 0.48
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

export function createEnvironment(scene, mats, gasLights, chimneyTopPos, quality = {}) {
  const shadowMapSize = quality.shadowMapSize || 2048;
  const enableShadows = quality.shadows !== false;

  // 1. Procedural Painterly Atmospheric Sky Dome Shader
  const skyUniforms = {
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
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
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

      void main() {
        vec3 dir = normalize(vWorldDir);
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

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(360, 32, 20), skyMat);
  scene.add(skyDome);

  // 2. Fog
  const fog = new THREE.FogExp2(ATMOSPHERES.morning.fogColor, ATMOSPHERES.morning.fogDensity);
  scene.fog = fog;

  // 3. Key Sun Directional Light (high-res soft shadows on desktop; lighter map on mobile)
  const sunLight = new THREE.DirectionalLight(ATMOSPHERES.morning.sunColor, ATMOSPHERES.morning.sunIntensity);
  sunLight.position.copy(ATMOSPHERES.morning.sunPos);
  sunLight.castShadow = enableShadows;
  if (enableShadows) {
    sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 310;
    sunLight.shadow.camera.left = -105;
    sunLight.shadow.camera.right = 155;
    sunLight.shadow.camera.top = 115;
    sunLight.shadow.camera.bottom = -85;
    sunLight.shadow.bias = -0.00045;
    sunLight.shadow.normalBias = 0.03;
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

  function setAerialView(isAerial) {
    aerialFogMult = isAerial ? 0.32 : 1.0;
  }

  function setAtmosphere(mode, instant = false) {
    if (!ATMOSPHERES[mode]) return;
    currentMode = mode;
    targetPreset = ATMOSPHERES[mode];
    if (instant) {
      sunLight.position.copy(targetPreset.sunPos);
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
      skyUniforms.uSunDir.value.copy(sunLight.position).normalize();
      mats.windowGlassSash.emissiveIntensity = targetPreset.windowEmissive;
      mats.windowGlassDiamond.emissiveIntensity = targetPreset.windowEmissive * 1.15;
      mats.lampGlowMat.emissiveIntensity = targetPreset.lampIntensity * 0.65 + 0.5;
      for (const gl of gasLights) gl.intensity = targetPreset.lampIntensity;
    }
  }

  function update(dt, elapsed, renderer, bloomPass) {
    skyUniforms.uTime.value = elapsed;
    const k = Math.min(1, dt * 2.8);

    // Smoothly interpolate all lighting & sky parameters
    sunLight.position.lerp(targetPreset.sunPos, k);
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
    skyUniforms.uSunDir.value.copy(sunLight.position).normalize();

    if (renderer) {
      renderer.toneMappingExposure += (targetPreset.exposure - renderer.toneMappingExposure) * k;
    }
    if (bloomPass) {
      bloomPass.strength += (targetPreset.bloomStrength - bloomPass.strength) * k;
    }

    // Warm window glow & Victorian gas street lamp flicker!
    mats.windowGlassSash.emissiveIntensity += (targetPreset.windowEmissive - mats.windowGlassSash.emissiveIntensity) * k;
    mats.windowGlassDiamond.emissiveIntensity += (targetPreset.windowEmissive * 1.15 - mats.windowGlassDiamond.emissiveIntensity) * k;
    mats.lampGlowMat.emissiveIntensity += ((targetPreset.lampIntensity * 0.65 + 0.5) - mats.lampGlowMat.emissiveIntensity) * k;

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
  }

  // Apply Edwardian Morning window emissives & gaslight levels immediately on startup
  setAtmosphere('morning', true);

  return {
    setAtmosphere,
    setAerialView,
    getAtmosphere: () => currentMode,
    update
  };
}
