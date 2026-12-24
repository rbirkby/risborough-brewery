import * as THREE from 'three';
import { optionalAsset } from './assets.js';
import { SKY_GRID } from './skyVisibility.js';
import { TERRAIN_META, getTerrainHeight } from './terrainData.js';

// The original UVs use a different number of courses per repeat for each material.
// Scale the scans against those UVs so the brickwork stays at architectural scale.
const scans = {
  brickRed:         ['brick_wall_006',        .71, .61, .56],
  brickBuff:        ['brick_wall_006',        .71, .74, 1],
  brickLimewash:    ['brick_wall_006',        .71, .61, 1],
  brickBrewery:     ['brick_wall_09',        1.10, .94, .69, '#ffcab4'],
  brickWarm:        ['factory_brick',        1.60, 1.43, 1.15],
  brickChimney:     ['brick_wall_001',       2.45, 2.20, .65],
  clayTile:         ['clay_roof_tiles',       .53, .47, .86],
  breweryClayTile:  ['clay_roof_tiles',       .53, .47, .69],
  slateTile:        ['roof_slates_02',        .79, .68, .26, '#cadfff'],
  gardenLawn:       ['grass_ground',         .76, .76, 1.22, '#a6ffb6'],
  gardenGravel:     ['gravel_road',          1.1, 2.2, 1.45, '#fff5de'],
  gardenLoam:       ['gravel_road',          1.4, .5, .32, '#bc8964'],
  gardenStone:      ['grey_plaster_02',       .32, .32, 1.45],
  marketGround:     ['gravel_road',          1.68, 1.68, .76, '#d7e5ff'],
  cobble:           ['cobblestone_floor_05', 1.70, 1.70, .83],
  footpath:         ['cobblestone_floor_05', 1.75, 1.75, .94, '#dce9ff'],
  gutter:           ['cobblestone_floor_05', 1.75, 1.75, .84, '#c7d3e4'],
  kerb:             ['grey_plaster_02',       1, 1, 1.05, '#deeaff'],
  woodDark:         ['weathered_brown_planks', 1, 1, .42],
  woodOak:          ['weathered_brown_planks', 1, 1, 1.08],
  creamRender:      ['grey_plaster_02',       1, 1, 1.75]
};

const normalStrength = { gardenLawn: .78, gardenGravel: 1.35, cobble: 1.32, footpath: 1.22, gutter: 1.38, kerb: .87, brickLimewash: .6 };
const roughnessScale = { cobble: .84, footpath: .88, gutter: .80 };
const closeUps = new Set(['brick_wall_006', 'brick_wall_09', 'cobblestone_floor_05', 'gravel_road', 'grass_ground']);
const assets = new URL('../assets/', import.meta.url);
// Stream hero Market Square foreground textures first so close-up surfaces upgrade earliest!
const SCAN_ORDER = [
  'gravel_road', 'cobblestone_floor_05', 'brick_wall_09', 'brick_wall_006',
  'clay_roof_tiles', 'grey_plaster_02', 'roof_slates_02', 'factory_brick',
  'weathered_brown_planks', 'brick_wall_001', 'grass_ground'
];
export const SCAN_TEXTURE_COUNT = new Set(Object.values(scans).map(([id]) => id)).size;

// Variants of a scan share one GPU image, even when their UV transforms differ.
export async function loadScans(renderer, quality, onTexture = null) {
  const results = new Map();
  let loader;
  // A cold start can take longer than one asset timeout. Count inactivity,
  // not the entire download and transcode time for all eleven scan pairs.
  await optionalAsset('Scanned surfaces', async (signal, progress) => {
    const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js');
    if (signal.aborted) return;
    const path = import.meta.resolve('three/addons/libs/basis/');
    loader = new KTX2Loader().detectSupport(renderer).setWorkerLimit(2).setTranscoderPath(path);
    await loader.init();
    if (signal.aborted) return;
    progress();

    async function readMap(path) {
      const response = await fetch(new URL(path, assets), { signal });
      if (!response.ok) throw new Error(`${path} (HTTP ${response.status})`);
      const bytes = await response.arrayBuffer();
      if (signal.aborted) throw signal.reason;
      progress();
      return new Promise((resolve, reject) => loader.parse(bytes, resolve, reject));
    }

    const nameSet = new Set(Object.values(scans).map(([id]) => id));
    const ordered = [
      ...SCAN_ORDER.filter(id => nameSet.has(id)),
      ...[...nameSet].filter(id => !SCAN_ORDER.includes(id))
    ];
    await Promise.all(ordered.map(async id => {
      // Keep the most detail for surfaces close to the walker.
      const secondary = quality.name === 'photographic' && !closeUps.has(id);
      const colour = secondary ? 1024 : quality.colorSize;
      const detail = secondary ? 512 : quality.detailSize;
      const [albedo, relief] = await Promise.allSettled([
        readMap(`${colour}/${id}.ktx2`),
        readMap(`${detail}/${id}-detail.ktx2`)
      ]);
      if (signal.aborted) return;
      if (albedo.status === 'rejected' || relief.status === 'rejected') {
        console.warn('Using procedural surface for', id, albedo.reason || relief.reason);
        return;
      }
      albedo.value.colorSpace = THREE.SRGBColorSpace;
      relief.value.colorSpace = THREE.NoColorSpace;
      const pair = [albedo.value, relief.value];
      for (const tex of pair) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = quality.name === 'mobile' ? 2 : 8;
      }
      results.set(id, pair);
      progress();
      if (onTexture) onTexture(id, pair);
    }));
  }, 60000);
  loader?.dispose();
  return results;
}

// Sample the same 4 m LiDAR grid as the walker. Combining the two bytes in the
// shader keeps centimetre precision and works without float texture filtering.
function terrainMap() {
  const { cols, rows, minX, minZ, step } = TERRAIN_META;
  const bytes = new Uint8Array(cols * rows * 2);
  for (let z = 0; z < rows; z++) {
    for (let x = 0; x < cols; x++) {
      const cm = Math.round((getTerrainHeight(minX + step * x, minZ + step * z) + 10) * 100);
      const i = (z * cols + x) * 2;
      bytes[i] = cm >> 8;
      bytes[i + 1] = cm & 255;
    }
  }
  const texture = new THREE.DataTexture(bytes, cols, rows, THREE.RGFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

// Shared by the PBR shader and the optional screen-space reflections pass.
export const noiseShader = /* glsl */`
  float siteHash(vec2 a) {
    vec3 p = fract(a.xyx * .1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float siteNoise(vec2 a) {
    vec2 i = floor(a), f = fract(a);
    f = f * f * (3. - 2. * f);
    return mix(mix(siteHash(i), siteHash(i + vec2(1,0)), f.x),
               mix(siteHash(i + vec2(0,1)), siteHash(i + 1.), f.x), f.y);
  }
`;

const weatherShader = /* glsl */`
  ${noiseShader}
  uniform sampler2D groundMap;
  uniform float rain;
  float groundHeight(vec2 xz) {
    vec2 grid = (xz - vec2(${TERRAIN_META.minX}., ${TERRAIN_META.minZ}.)) / ${TERRAIN_META.step}.;
    vec2 uv = (grid + 0.5) / vec2(${TERRAIN_META.cols}., ${TERRAIN_META.rows}.);
    return dot(texture2D(groundMap, uv).rg, vec2(256., 1.)) * 2.55 - 10.;
  }
  float wetness(vec2 p) {
    return rain * smoothstep(.46, .79, .54 * siteNoise(p * 1.25) +
      .31 * siteNoise(p * 3.1) + .15 * siteNoise(p * 9.));
  }
`;

function shadeSurface(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader = weatherShader + /* glsl */`
    #ifdef SITE_MARKET_WALK
      uniform sampler2D looseStone;
      uniform sampler2D looseRelief;
      uniform bool looseScan;
    #endif
    #ifdef SITE_AO
      uniform highp sampler3D skyAccess;
      uniform vec3 gridOrigin, gridSize;
    #endif
  ` + shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <roughnessmap_fragment>', /* glsl */`
      #include <roughnessmap_fragment>
      vec3 site = cameraPosition - vViewPosition * mat3(viewMatrix);
      #ifdef SITE_MARKET_WALK
        float gravelCoverage;
      #endif
      #ifdef SITE_SCAN
        vec3 surface = texture2D(normalMap, vNormalMapUv).rgb;
        roughnessFactor = clamp(surface.b * roughnessFactor, .25, 1.);
        #ifdef SITE_BUFF
          // Keep the scan's mortar and weathering, tinted as yellow stock brick.
          vec3 brick = diffuseColor.rgb / diffuse;
          float value = dot(brick, vec3(.2126, .7152, .0722));
          diffuseColor.rgb = diffuse * (.065 + 1.32 * value + .22 * brick);
        #elif defined(SITE_LIMEWASH)
          // Preserve the pale mineral finish and the relief of the underlying courses.
          float value = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
          float wash = .86;
          #ifdef SITE_WORN_WASH
            // The wash has flaked off the lower brickwork at Vine House.
            // Follow the scanned brick faces beneath larger patches of wear.
            float washHeight = site.y - groundHeight(site.xz);
            float wear = .63 * siteNoise(vMapUv * 7.) + .37 * siteNoise(vMapUv * 29.);
            wash *= smoothstep(.35, .68, .28 * washHeight + wear - .20 + .48 * value);
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * (.62 + .95 * value), wash);
          roughnessFactor = max(.75, roughnessFactor);
        #endif
      #endif
      #if defined(SITE_SCAN) || defined(SITE_MASONRY)
        // Large, irregular changes in tone break up small repeating courses.
        vec2 stainCoord = site.xz + site.y * vec2(.67, -.49);
        diffuseColor.rgb *= .79 + .29 * siteNoise(stainCoord * .31) + .13 * siteNoise(stainCoord * 1.7);
      #endif
      #ifdef SITE_MALT_YARD
        // Hall-local metres. A pair of worn wheel paths bends from the
        // gate towards the fuel bays, fading into loose, cindery gravel.
        vec2 yard = vUv / SITE_MALT_YARD;
        float grit = siteNoise(yard * 5.) - .5;
        float mottle = siteNoise(yard * .52) - .5;
        float run = max(0., 14.5 - yard.y);
        float centre = -10.1 - .016 * run * run + mottle * .17;
        float offset = abs(yard.x - centre);
        float track = 1. - smoothstep(.04, .24 + fwidth(offset), abs(offset - .78) + grit * .12);
        float dust = 1. - smoothstep(.7, 2.15, offset + mottle);
        float traffic = smoothstep(-12., -5., yard.y + mottle * 3.);
        float cinders = 1. - smoothstep(2.2, 6., length((yard - vec2(-22., -15.)) * vec2(.74, 1.)) + mottle + grit);
        diffuseColor.rgb *= (1. + .38 * mottle + .15 * grit + traffic * (.24 * dust - .56 * track))
          * mix(vec3(1.), vec3(.32, .36, .42), cinders);
      #endif
      #if defined(SITE_APRON) || defined(SITE_GRASS)
        float turf = .65 + .43 * siteNoise(site.xz * .16) + .31 * siteNoise(site.xz * 1.17)
          + .12 * siteNoise(site.xz * 6.);
        #ifdef SITE_APRON
          vec2 margin = vec2(105., 72.5) - abs(site.xz - vec2(16., -4.));
          float soil = smoothstep(1., 23., min(margin.x, margin.y) + (turf - 1.) * 13.);
          diffuseColor.rgb = mix(vec3(.07, .112, .041) * turf, diffuseColor.rgb * .75, soil);
        #else
          diffuseColor.rgb *= turf;
        #endif
      #endif
      #ifdef SITE_PAVING
        float wet = wetness(site.xz);
        #ifdef SITE_FOOTPATH
          // Sloping setts drain towards the road. A thin film catches the light
          // on their worn faces without turning the entire path into a puddle.
          wet = .10 * rain + .50 * wet;
          #ifdef SITE_SCAN
            // Vary the mineral colour at the scale of the individual setts
            // using unwrapped coordinates, so it carries on across repeats.
            float grain = siteNoise(vMapUv * vec2(7., 8.) - .5) - .5;
            diffuseColor.rgb *= 1. + vec3(.50, .44, .38) * grain;
            float slope = length(2. * surface.rg - 1.);
            wet *= 1. - .55 * smoothstep(.09, .42, slope);
          #endif
          #ifdef SITE_MARKET_WALK
          {
            // Metres along the promenade and in from the kerb. Follow the
            // courses round No. 1 Market Square, ending near the corner.
            vec2 path = vUv * SITE_MARKET_WALK;
            float run = path.x;
            float inset = -path.y;
            float wear = siteNoise(path * 24.) - .5;
            float fringe = .04 + min(.12, fwidth(inset));
            float edge = abs(inset - 1.92) + .055 * wear;
            float margin = smoothstep(.80 - fringe, .80 + fringe, edge);
            float endDist = (30.1 - run) + .14 * wear;
            float corner = smoothstep(-.12, .12, endDist);
            // Keep a 1.44 m strip of setts through both margins at the
            // corner shop (Belmont House) and all three High Street West doorways.
            vec3 point = vec3(site.xz, 1.);
            vec3 doors = abs(vec3(dot(point, SHOP_AXIS)) - SHOP_DOORS);
            vec3 tDoors = abs(vec3(dot(point, TERRACE_AXIS)) - TERRACE_DOORS);
            float entry = min(min(min(doors.x, doors.y), doors.z), min(min(tDoors.x, tDoors.y), tDoors.z));
            margin *= smoothstep(.72 - fringe, .72 + fringe, entry + .045 * wear);
            // The Town Farm walk narrows towards the cart entrance. Leave
            // a full strip of granite from the kerb to the front steps.
            float farmX = dot(point, FARM_AXIS);
            float farm = 1. - smoothstep(-.09, .09, abs(farmX) - .5 * FARM_WIDTH + .08 * wear);
            float t = clamp(.5 + farmX / FARM_WIDTH, 0., 1.);
            float centre = .5 * mix(FARM_PAVING.x, FARM_PAVING.y, t);
            float width = min(.80, centre * .60);
            float side = abs(inset - centre) + .055 * wear;
            float crossing = abs(farmX - FARM_DOOR) - .5 * FARM_STEP + .045 * wear;
            float farmMargin = smoothstep(width - fringe, width + fringe, side)
              * smoothstep(-fringe, fringe, crossing);
            gravelCoverage = corner * margin + farm * farmMargin;
            vec2 gritUv = path / 1.25;
            vec3 grit = texture2D(looseStone, gritUv).rgb;
            vec3 relief = texture2D(looseRelief, gritUv).rgb;
            float tone = dot(grit, vec3(.30, .58, .12));
            vec3 aggregate = mix(grit, vec3(tone), .88) * vec3(1.02, 1., .98);
            aggregate *= (.82 + .27 * siteNoise(site.xz * 2.7) + .38 * wear);
            if (!looseScan) aggregate *= .36;
            // Small broken flints in the fines. Fade individual highlights
            // when a chip becomes too small to resolve from the moving camera.
            vec2 chips = path * vec2(27., 31.);
            chips.x += .47 * floor(chips.y);
            vec2 cell = floor(chips);
            vec2 p = fract(chips) - .5;
            float mineral = siteHash(cell);
            p += .32 * (vec2(siteHash(cell + 22.), siteHash(cell - 17.)) - .5);
            float radius = .13 + .22 * siteHash(cell + 9.);
            float dist = max(length(p), abs(p.x + p.y * (mineral - .5)) * 1.23);
            float aa = min(.45, length(fwidth(path)) * 15.);
            float chip = (1. - smoothstep(radius - aa, radius + aa + .035, dist))
              * (1. - smoothstep(.15, .45, aa));
            aggregate *= 1. + chip * (mineral * 1.65 - .56);
            vec3 granite = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.30,.58,.12))), .52);
            diffuseColor.rgb = mix(diffuseColor.rgb, granite * vec3(1.26,1.32,1.38), max(corner, farm));
            diffuseColor.rgb = mix(diffuseColor.rgb, aggregate, gravelCoverage);
            #ifdef SITE_SCAN
              vec2 gritNormal = looseScan ? relief.rg : vec2(.5);
              surface.rg = mix(surface.rg, gritNormal + p * chip * .48, gravelCoverage);
            #endif
            roughnessFactor = mix(roughnessFactor, .94, gravelCoverage);
            wet *= 1. - .73 * gravelCoverage;
          }
          #endif
        #endif
        #ifdef SITE_GUTTER
          // Shallow dished stone-sett channel: keep individual small granite setts crisp
          // with a gentle damp sheen along the dish centre (never an opaque mirror!).
          float dishCenter = 1. - smoothstep(.04, .24, abs(vMapUv.y));
          wet = .12 * rain + .48 * wet + .14 * rain * dishCenter;
          #ifdef SITE_SCAN
            float grain = siteNoise(vMapUv * vec2(7., 8.) - .5) - .5;
            diffuseColor.rgb *= 1. + vec3(.48, .44, .38) * grain;
            float slope = length(2. * surface.rg - 1.);
            wet *= 1. - .52 * smoothstep(.09, .42, slope);
          #endif
          diffuseColor.rgb *= .78 + .22 * smoothstep(-.29, -.20, vMapUv.y);
        #endif
        diffuseColor.rgb *= 1. - .36 * wet;
        roughnessFactor = mix(roughnessFactor, .29, .85 * wet);
        #if defined(SITE_FOOTPATH) || defined(SITE_GUTTER)
          // Only the wetter patches collect enough water for reflections.
          wet *= .56 * smoothstep(.18, .70, wet);
          #ifdef SITE_FOOTPATH
            diffuseColor.rgb *= .58 + .42 * smoothstep(0., .022, abs(vMapUv.y));
          #endif
        #endif
      #endif
      #ifdef SITE_KERB
        // Metres along the street and around the kerb profile. Each joint
        // continues over the worn arris and down the face of the stone.
        float run = vMapUv.x / .68 + .16 * siteNoise(vec2(vMapUv.x * 1.2, 2.3))
          + .006 * siteNoise(vMapUv * 55.);
        float offset = .68 * (fract(run + .5) - .5);
        float seam = abs(offset);
        float aa = max(.001, .5 * fwidth(vMapUv.x));
        float detail = 1. - smoothstep(.01, .055, aa);
        float joint = (1. - smoothstep(.004 - aa, .008 + aa, seam)) * detail;
        #ifdef SITE_SCAN
          // Roll the stone normals into the recessed joint on either side.
          float rim = 1. - smoothstep(.003, .012 + aa, abs(seam - .007));
          surface.r -= .21 * sign(offset) * rim * (1. - joint) * detail;
        #endif
        float shade = .87 + .24 * siteHash(vec2(floor(run), 8.));
        shade *= .57 + .43 * smoothstep(0., .009, vMapUv.y);
        float grime = smoothstep(.18, .28, vMapUv.y);
        diffuseColor.rgb *= shade * (1. - .74 * joint) * (1. - .37 * grime) * (1. - .19 * rain);
        roughnessFactor = mix(roughnessFactor, .48, .68 * rain * (1. - joint));
      #endif
    `)
    .replace('#include <normal_fragment_maps>', /* glsl */`
      #ifdef SITE_SCAN
        vec2 xy = 2. * surface.rg - 1.;
        vec3 mapNormal = vec3(xy * normalScale, sqrt(max(1. - dot(xy, xy), .001)));
        normal = normalize(tbn * mapNormal);
      #else
        #include <normal_fragment_maps>
        #ifdef SITE_MARKET_WALK
          // Suppress sett joints in the margins before the scans arrive.
          normal = normalize(mix(normal, nonPerturbedNormal, gravelCoverage));
        #endif
      #endif
      vec3 outward = nonPerturbedNormal * mat3(viewMatrix);
      #ifdef SITE_MASONRY
        float height = site.y - groundHeight(site.xz);
        float dirt = .36 + .48 * siteNoise(site.xz * 2.) + .16 * siteNoise(site.xz * 13.);
        float base = (1. - smoothstep(0., .88 * dirt, height)) * dirt * (1. - abs(outward.y));
        diffuseColor.rgb *= 1. - vec3(.61,.54,.51) * base;
      #endif
    `)
    .replace('#include <opaque_fragment>', /* glsl */`
      #include <opaque_fragment>
      #ifdef SITE_PAVING
        // Transmit the puddle mask to the effects target. Only explicitly
        // marked water surfaces, such as the horse trough, stay wet year round.
        gl_FragColor.a = 1. - wet;
      #elif defined(SITE_WATER)
        gl_FragColor.a = 0.;
      #endif
    `)
    .replace('#include <aomap_fragment>', /* glsl */`
      #include <aomap_fragment>
      #ifdef SITE_AO
        vec3 sampleAt = (site + .39 * outward - gridOrigin) / gridSize;
        float sky = texture(skyAccess, sampleAt.xzy).r;
        vec3 edge = min(sampleAt, 1. - sampleAt) * gridSize;
        float coverage = smoothstep(0., 2., min(edge.x, min(edge.y, edge.z)));
        // Walls see roughly half the sky even in the open. Only attenuate
        // bounced light, so direct sun and gas lamps still reach shaded areas.
        float access = clamp(sky / max(.35, .55 + .45 * outward.y), 0., 1.);
        reflectedLight.indirectDiffuse *= mix(1., .19 + .81 * access, coverage);
        reflectedLight.indirectSpecular *= mix(1., .12 + .88 * access, coverage);
      #endif
    `);
}

function createPlaceholderSkyAccess() {
  const tex = new THREE.Data3DTexture(new Uint8Array([255]), 1, 1, 1);
  tex.format = THREE.RedFormat;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createSurfaces(scene, mats, skyAccess, wet, { reserveSkyAO = false } = {}) {
  const hasSkyAO = Boolean(skyAccess || reserveSkyAO);
  let placeholderSky = !skyAccess && reserveSkyAO ? createPlaceholderSkyAccess() : null;
  const uniforms = {
    looseStone: { value: mats.gardenGravel.map },
    looseRelief: { value: mats.gardenGravel.bumpMap },
    looseScan: { value: false },
    groundMap: { value: terrainMap() }, rain: { value: wet ? 1 : 0 },
    skyAccess: { value: skyAccess || placeholderSky }, gridOrigin: { value: SKY_GRID.origin }, gridSize: { value: SKY_GRID.size }
  };
  const sources = new Map();
  for (const key of Object.keys(scans)) {
    if (mats.sets[key]) sources.set(mats.sets[key].map.source, key);
  }
  const materials = new Set();
  scene.traverseVisible(obj => {
    if (obj.isMesh) for (const mat of [].concat(obj.material)) materials.add(mat);
  });
  const slots = [];
  for (const mat of materials) {
    if (!mat.isMeshStandardMaterial || mat.transparent) continue;
    const key = mat.userData.finish || sources.get(mat.map?.source);
    // Drawn bonds that no scan replaces
    if ([mats.sets.brickSilverGrey, mats.sets.brickFlemish, mats.sets.brickFlemishRed, mats.sets.brickFlemishMarket, mats.sets.brickArchRing, mats.sets.brickVitreousHeader, mats.sets.brickSurgeonHeader, mats.sets.flint, mats.sets.plainTile].some(set => mat.map?.source === set.map.source)) mat.defines.SITE_MASONRY = 1;
    if (!key && !hasSkyAO && !mat.defines.SITE_GRASS && !mat.defines.SITE_MASONRY && !mat.defines.SITE_WATER) continue;
    if (hasSkyAO) mat.defines.SITE_AO = 1;
    mat.onBeforeCompile = shader => shadeSurface(shader, uniforms);
    if (!key || !mat.map) continue; // a plain colour has no texture to upgrade
    if (key.startsWith('brick') || key === 'creamRender') mat.defines.SITE_MASONRY = 1;
    if (key === 'footpath') mat.defines.SITE_FOOTPATH = 1;
    if (key === 'gutter') mat.defines.SITE_GUTTER = 1;
    if (key === 'kerb') mat.defines.SITE_KERB = 1;
    if ((key === 'marketGround' || key === 'cobble' || key === 'footpath' || key === 'gutter') && !mat.defines.SITE_APRON && !mat.defines.SITE_SHELTERED) mat.defines.SITE_PAVING = 1;
    slots.push({ mat, key, base: mat.map, color: mat.color.clone() });
  }

  function apply(pack, only = null) {
    const gravel = pack.get('gravel_road');
    if (gravel) {
      uniforms.looseStone.value = gravel[0];
      uniforms.looseRelief.value = gravel[1];
      uniforms.looseScan.value = true;
    }
    for (const { mat, base, key, color } of slots) {
      if (only && !only.has(mat)) continue;
      const [id, x, y, gain, tint] = scans[key];
      const textures = pack.get(id);
      if (!textures) continue;
      const maps = textures.map(source => {
        const map = source.clone();
        map.repeat.set(base.repeat.x * x, base.repeat.y * y);
        map.offset.copy(base.offset);
        map.rotation = base.rotation + (key.startsWith('wood') ? Math.PI / 2 : 0);
        return map;
      });
      // Only release maps owned by this slot. The original procedural maps
      // can still be in use on another material, such as stone trim.
      if (mat.defines.SITE_SCAN) {
        mat.map.dispose();
        mat.normalMap.dispose();
      }
      [mat.map, mat.normalMap] = maps;
      mat.bumpMap = mat.roughnessMap = null;
      if (key === 'brickLimewash') mat.defines.SITE_LIMEWASH = 1;
      if (key === 'brickBuff') mat.defines.SITE_BUFF = 1;
      mat.normalScale.setScalar(normalStrength[key] ?? 1.06);
      mat.roughness = roughnessScale[key] ?? 1;
      mat.color.copy(color).multiplyScalar(gain);
      if (tint) mat.color.multiply(new THREE.Color(tint));
      mat.defines.SITE_SCAN = 1;
      mat.needsUpdate = true;
    }
  }

  // Compile the scanned finishes while the procedural ones stay on show. Nothing
  // is drawn between the two changes, so the scene keeps its current look.
  function prepare(pack, compile) {
    const { looseStone, looseRelief, looseScan } = uniforms;
    const loose = [looseStone, looseRelief, looseScan].map(uniform => [uniform, uniform.value]);
    const before = slots.filter(({ mat, key }) => pack.has(scans[key][0]) && !mat.defines.SITE_SCAN)
      .map(({ mat }) => ({
        mat, color: mat.color.clone(), normalScale: mat.normalScale.clone(),
        values: {
          map: mat.map, normalMap: mat.normalMap, bumpMap: mat.bumpMap, roughnessMap: mat.roughnessMap,
          roughness: mat.roughness, defines: { ...mat.defines }
        }
      }));
    const changed = new Set(before.map(({ mat }) => mat));
    if (changed.size) apply(pack, changed);
    compile(changed);
    for (const { mat, color, normalScale, values } of before) {
      Object.assign(mat, values);
      mat.color.copy(color);
      mat.normalScale.copy(normalScale);
      mat.needsUpdate = true;
    }
    for (const [uniform, value] of loose) uniform.value = value;
    return changed;
  }

  function setSkyAccess(nextTex) {
    if (!nextTex) return;
    uniforms.skyAccess.value = nextTex;
    if (placeholderSky) {
      placeholderSky.dispose();
      placeholderSky = null;
    }
  }

  return { apply, prepare, setSkyAccess, uniforms };
}
