import * as THREE from 'three';
import { supportsHDR } from './quality.js';
import { noiseShader } from './surfaces.js';

// Work in linear HDR until the last pass. Everything is reconstructed from
// the actual camera projection (including postcard lenses and portrait views).
const vertexShader = /* glsl */`
  varying vec2 v;
  void main() {
    v = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

const screen = /* glsl */`
  varying vec2 v;
  uniform highp sampler2D depths;
  uniform sampler2D colour;
  uniform vec2 lens, clip;
  vec3 viewPoint(vec2 uv) {
    // The centres of half-resolution pixels lie on full-resolution texel
    // boundaries. Unproject the exact depth texel sampled, otherwise a one
    // pixel rounding error tilts the road normal and stripes the reflections.
    ivec2 size = textureSize(depths, 0);
    ivec2 pixel = clamp(ivec2(uv * vec2(size) + .001), ivec2(0), size - 1);
    float z = texelFetch(depths, pixel, 0).r;
    vec2 centre = (vec2(pixel) + .5) / vec2(size);
    float distanceZ = clip.x / (1. - z * (1. - clip.x / clip.y));
    return vec3((centre - .5) * lens, -1.) * distanceZ;
  }
`;

// RGB holds additive light. Alpha holds the multiplier for the full resolution
// frame so the reduced resolution pass never softens lettering or fine masonry.
const effectsShader = /* glsl */`
  #include <packing>
  ${screen}
  ${noiseShader}
  uniform vec3 sunDirection, sunColour, reflectedSky;
  uniform highp sampler2DShadow sunDepth;
  uniform mat4 shadowMatrix;
  uniform float diffusion;

  float litAir(vec3 ray, float distanceToSurface, float jitter) {
    vec3 start = (shadowMatrix * vec4(cameraPosition, 1.)).xyz;
    float distanceInAir = min(distanceToSurface, 90.);
    vec3 stepUV = (shadowMatrix * vec4(ray, 0.)).xyz * distanceInAir / float(AIR_STEPS);
    vec3 uv = start + jitter * stepUV;
    float amount = 0.;
    for (int i = 0; i < AIR_STEPS; ++i) {
      amount += texture(sunDepth, uv);
      uv += stepUV;
    }
    return amount / float(AIR_STEPS) * (1. - exp(-distanceInAir * .017));
  }

  // March in view space. Reflections fade into the underlying environment
  // lighting near the screen boundary and where no plausible hit was found.
  vec4 reflectedScene(vec3 p, vec3 reflected) {
    vec3 r = mat3(viewMatrix) * reflected;
    float nearT = 0.;
    for (int j = 0; j < RAY_STEPS; j++) {
      float t = (float(j) + 1.) / float(RAY_STEPS);
      float farT = 3.5 * t + 31. * t * t;
      vec3 point = p + r * farT;
      if (point.z > -clip.x) break;
      vec2 uv = .5 - point.xy / point.z / lens;
      vec2 border = min(uv, 1. - uv);
      float margin = min(border.x, border.y);
      if (margin <= 0.) break;
      float delta = viewPoint(uv).z - point.z;
      if (delta > 0.) {
        // Refine the first crossing to keep rails and window mullions intact.
        for (int k = 0; k < 4; k++) {
          float mid = .5 * (nearT + farT);
          vec3 hit = p + r * mid;
          vec2 screenUV = .5 - hit.xy / hit.z / lens;
          float gap = viewPoint(screenUV).z - hit.z;
          if (gap < 0.) nearT = mid;
          else { farT = mid; uv = screenUV; delta = gap; }
        }
        if (delta < .18 + t) return vec4(texture2D(colour, uv).rgb, smoothstep(0., .05, margin));
        break;
      }
      nearT = farT;
    }
    return vec4(0.);
  }

  void main() {
    vec3 p = viewPoint(v);
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    vec3 ray = normalize(p) * mat3(viewMatrix);
    vec3 world = cameraPosition + p * mat3(viewMatrix);
    float dist = length(p);
    float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float radius = clamp(.9 / -p.z, .008, .13);
    vec2 dir = vec2(cos(jitter * 6.283), sin(jitter * 6.283));
    vec3 glow = vec3(0.);
    float occlusion = 0.;
    for (int i = 0; i < AO_STEPS; ++i) {
      float r = (float(i) + .5) / float(AO_STEPS);
      dir = mat2(-.73737, .67549, -.67549, -.73737) * dir;
      vec2 offset = dir * vec2(lens.y / lens.x, 1.);
      vec3 dp = viewPoint(v + offset * (.001 + radius * r * r)) - p;
      float d = max(length(dp), .0001);
      occlusion += max(0., dot(dp, n) / d - .09) * (1. - smoothstep(.05, 1.25, d));
      glow += min(texture2D(colour, v + offset * r * r * .027).rgb, vec3(12.));
    }
    float shade = 1. - min(occlusion * 1.85 / float(AO_STEPS), .59);
    vec3 add = max(glow / float(AO_STEPS) - .65, vec3(0.)) * diffusion;

    float wet = 1. - texture2D(colour, v).a;
    if (wet > .002 && dist < 36. && (n * mat3(viewMatrix)).y > .94) {
      float mask = wet * (1. - smoothstep(19., 36., dist));
      vec2 ripple = vec2(siteNoise(world.xz * 15.), siteNoise(world.xz * 12.)) - .5;
      vec3 reflection = reflect(ray, normalize(vec3(.016 * ripple.x, 1., .016 * ripple.y)));
      float fresnel = pow(1. - clamp(-ray.y, 0., 1.), 3.);
      vec4 hit = reflectedScene(p, reflection);
      float weight = mask * (.062 + .45 * fresnel);
      shade *= 1. - weight;
      add += weight * mix(reflectedSky, min(hit.rgb, vec3(6.)), hit.a);
    }
    if (cameraPosition.y < 65.) {
      float phase = pow(max(dot(ray, sunDirection), .00001), 5.);
      float scatter = litAir(ray, dist, jitter) * (1. - smoothstep(8., 65., cameraPosition.y));
      add += sunColour * scatter * (.05 + .37 * phase);
    }
    gl_FragColor = vec4(add, shade);
  }
`;

const finishShader = /* glsl */`
  ${screen}
  uniform sampler2D effects;
  uniform mat4 previous;
  uniform bool blur;
  void main() {
    vec3 c = texture2D(colour, v).rgb;
    if (blur) {
      vec4 last = previous * vec4(viewPoint(v), 1.);
      vec2 motion = clamp(v - (last.xy / max(.001, last.w) * .5 + .5), vec2(-.02), vec2(.02));
      for (int i = 1; i <= 3; i++) {
        vec2 d = motion * float(i) * .037;
        c += texture2D(colour, v + d).rgb + texture2D(colour, v - d).rgb;
      }
      c /= 7.;
    }
    vec4 light = texture2D(effects, v);
    gl_FragColor = vec4(c * light.a + light.rgb, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float luma = dot(gl_FragColor.rgb, vec3(.2126,.7152,.0722));
    gl_FragColor.rgb = mix(vec3(luma), gl_FragColor.rgb, .86) * .995 + .007;
  }
`;

export function createPhotography(renderer, camera, env, quality) {
  const direct = { render: scene => renderer.render(scene, camera), prepare: compile => compile(), resize() {}, dispose() {} };
  if (!quality.effects || !supportsHDR(renderer)) return direct;

  const gl = renderer.getContext();
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
  const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type);
  depthTexture.format = THREE.DepthStencilFormat;
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    stencilBuffer: true,
    depthTexture,
    samples: samples?.includes(4) ? 4 : 0
  });
  const lighting = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const previous = new THREE.Matrix4();
  const uniforms = {
    colour: { value: frame.texture }, depths: { value: frame.depthTexture },
    effects: { value: lighting.texture }, previous: { value: new THREE.Matrix4() }, blur: { value: false },
    lens: { value: new THREE.Vector2() }, clip: { value: new THREE.Vector2() },
    sunDepth: { value: null }, shadowMatrix: { value: env.sunLight.shadow.matrix },
    reflectedSky: { value: new THREE.Color() },
    sunDirection: { value: env.sunDirection }, sunColour: { value: new THREE.Color() }, diffusion: { value: 0 }
  };
  const defines = quality.name === 'cinematic' ?
    { AO_STEPS: 20, AIR_STEPS: 24, RAY_STEPS: 28 } :
    { AO_STEPS: 12, AIR_STEPS: 14, RAY_STEPS: 18 };
  const options = { uniforms, vertexShader, depthTest: false, depthWrite: false };
  const effects = new THREE.ShaderMaterial({ ...options, defines, fragmentShader: effectsShader, toneMapped: false });
  const finish = new THREE.ShaderMaterial({ ...options, fragmentShader: finishShader });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), effects);
  quad.frustumCulled = false;
  let history = false;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function resize() {
    const { width, height } = renderer.domElement;
    frame.setSize(width, height);
    lighting.setSize(Math.ceil(width * quality.effects), Math.ceil(height * quality.effects));
    history = false;
  }
  resize();

  function render(scene, tour) {
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    const projection = camera.projectionMatrix.elements;
    uniforms.lens.value.set(2 / projection[0], 2 / projection[5]);
    uniforms.clip.value.set(camera.near, camera.far);
    uniforms.sunDepth.value = env.sunLight.shadow.map?.depthTexture;
    uniforms.sunColour.value.copy(env.sunLight.color).multiplyScalar(env.sunLight.intensity / 3.4);
    uniforms.reflectedSky.value.copy(scene.fog.color).multiplyScalar(.57);
    uniforms.diffusion.value = env.diffusion;
    uniforms.blur.value = tour && history && !reducedMotion.matches;
    uniforms.previous.value.multiplyMatrices(previous, camera.matrixWorld);
    previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    history = tour;
    renderer.setRenderTarget(lighting);
    quad.material = effects;
    renderer.render(quad, camera);
    renderer.setRenderTarget(null);
    quad.material = finish;
    renderer.render(quad, camera);
  }

  // Programs drawn to the linear HDR frame differ from those drawn to the screen.
  function prepare(compile) {
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(frame);
    compile();
    renderer.setRenderTarget(target);
  }

  function dispose() {
    frame.dispose();
    lighting.dispose();
    quad.geometry.dispose();
    effects.dispose();
    finish.dispose();
  }
  return { render, prepare, resize, dispose };
}
