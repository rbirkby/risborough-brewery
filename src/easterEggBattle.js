import * as THREE from 'three';
import { breweryLocalToWorld } from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';

// =========================================================================
// SECRET EASTER EGG: "THE GREAT 1905 BREWERY RAID"
// Mercenaries storm Market Square & Lion Brewery Yard, hurling sizzling bombs
// and blowing up oak ale barrels in fireballs, shockwaves & flying staves!
// Zero cost until triggered (secret code: type "boom", Konami code, or 5x title click).
// =========================================================================

// Open navigable waypoint network (Market Square ring around Market House + Brewery Yard!)
const MARKET_RING = [
  [-11.5,  -4.0], // 0: NW Square (Post Office / W. M. Harris)
  [ -4.5,  -8.5], // 1: North of Market House
  [  3.5, -13.5], // 2: Commercial Hotel corner
  [  8.5, -15.5], // 3: Duke St mouth
  [ 10.5,  -8.0], // 4: Manager's Residence / Lion Arch approach
  [ 11.5,  -2.0], // 5: Outside Lion Arch & Brewery Cottages
  [ 12.5,   5.5], // 6: East Square
  [ 10.0,  12.5], // 7: SE Square (High St mouth)
  [  2.0,  14.5], // 8: South Square (Fish & Chips)
  [ -6.5,  15.0], // 9: South Square (Whiteleaf)
  [-14.5,  13.0], // 10: SW Square (Town Farm / Old Vicarage)
  [-15.0,   4.0]  // 11: West of Market House
];

function buildBreweryWaypoints() {
  return [4, 14, 24, 34, 44].map((lx) => {
    const p = breweryLocalToWorld(lx, 0);
    return [p.x, p.z];
  });
}

// Barrel spawn spots across open Market Square & Lion Brewery Yard (guaranteed clear of buildings!)
function buildBarrelSpots() {
  const sq = [
    [  7.0,  10.0],
    [  1.5,  11.5],
    [ -4.5,  12.0],
    [-10.5,  10.5],
    [  9.2,   2.5],
    [  8.8,  -4.5],
    [  5.0, -10.0],
    [ -1.0,  -9.0],
    [ -9.0,  -5.5],
    [-12.5,   3.0],
    [ 11.5,   8.5],
    [  6.0,   6.0],
    [ -1.5,  14.0],
    [  7.5, -13.0]
  ];
  const yard = [6, 12, 19, 27, 35, 42].map((lx, i) => {
    const p = breweryLocalToWorld(lx, (i % 2 === 0 ? 1 : -1) * 1.9);
    return [p.x, p.z];
  });
  return [...sq, ...yard];
}

// Lightweight procedural Web Audio synthesizer (explosions, musket cracks, fuse sizzle)
function createBattleAudio() {
  let ctx = null;
  let noiseBuf = null;
  let muted = false;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = ctx.sampleRate * 1.4;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function gainForDist(dist) {
    return Math.max(0.05, Math.min(1.0, 14 / (10 + dist * 0.65)));
  }

  function playBoom(dist) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const vol = gainForDist(dist) * 0.42;

    // Deep sub-bass thump (78 Hz -> 24 Hz)
    const osc = c.createOscillator();
    const oscG = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(78 + Math.random() * 16, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.42);
    oscG.gain.setValueAtTime(vol * 1.2, now);
    oscG.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(oscG).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.58);

    // Filtered roaring blast noise
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(1400, now);
    flt.frequency.exponentialRampToValueAtTime(160, now + 0.85);
    const ng = c.createGain();
    ng.gain.setValueAtTime(vol * 0.95, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    src.connect(flt).connect(ng).connect(c.destination);
    src.start(now);
    src.stop(now + 1.0);
  }

  function playMusket(dist) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const vol = gainForDist(dist) * 0.16;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1100 + Math.random() * 450, now);
    flt.Q.value = 1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(flt).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + 0.18);
  }

  function playFuse(dist) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const vol = gainForDist(dist) * 0.06;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.setValueAtTime(3600, now);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(flt).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + 0.58);
  }

  return {
    playBoom,
    playMusket,
    playFuse,
    dispose() {
      muted = true;
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    }
  };
}

export function createEasterEggBattle({ scene, camera, lionArch, onToggle }) {
  let active = false;
  let battleGroup = null;
  let audio = null;
  let bannerEl = null;
  let countEl = null;
  let barrelsBlown = 0;

  let shared = null;
  let mercs = [];
  let barrels = [];
  let bombs = [];
  let blasts = [];
  let debris = [];
  let smokes = [];
  let muzzleFlashes = [];
  let flashLights = [];
  let shakeMag = 0;
  let shakeOffset = new THREE.Vector3();

  const allWaypoints = [...MARKET_RING, ...buildBreweryWaypoints()];
  const barrelSpots = buildBarrelSpots();

  function buildSharedResources() {
    // Barrel hazard band canvas texture ("XXX" powder/ale barrel!)
    const bc = document.createElement('canvas');
    bc.width = 256;
    bc.height = 128;
    const bctx = bc.getContext('2d');
    bctx.fillStyle = '#6b4226';
    bctx.fillRect(0, 0, 256, 128);
    // Vertical oak staves
    for (let x = 0; x < 256; x += 16) {
      bctx.fillStyle = (x % 32 === 0) ? '#5b371e' : '#74482a';
      bctx.fillRect(x, 0, 14, 128);
      bctx.fillStyle = '#361f10';
      bctx.fillRect(x + 14, 0, 2, 128);
    }
    // Iron hoops + crimson powder stripe
    bctx.fillStyle = '#242426';
    bctx.fillRect(0, 14, 256, 10);
    bctx.fillRect(0, 104, 256, 10);
    bctx.fillStyle = '#a82218';
    bctx.fillRect(0, 48, 256, 32);
    bctx.fillStyle = '#f5ebd6';
    bctx.font = 'bold 22px Georgia, serif';
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.fillText('XXX  POWDER', 64, 64);
    bctx.fillText('XXX  POWDER', 192, 64);
    const barrelTex = new THREE.CanvasTexture(bc);
    barrelTex.colorSpace = THREE.SRGBColorSpace;
    barrelTex.wrapS = THREE.RepeatWrapping;

    const geos = {
      barrelBody: new THREE.CylinderGeometry(0.32, 0.32, 0.92, 12, 1, false),
      barrelMid: new THREE.CylinderGeometry(0.37, 0.37, 0.44, 12, 1, false),
      barrelHoop: new THREE.TorusGeometry(0.35, 0.022, 6, 14),
      stave: new THREE.BoxGeometry(0.10, 0.46, 0.04),
      hoopShard: new THREE.TorusGeometry(0.28, 0.02, 5, 10, Math.PI * 1.15),
      bomb: new THREE.SphereGeometry(0.12, 8, 8),
      spark: new THREE.DodecahedronGeometry(0.055, 0),
      fireball: new THREE.IcosahedronGeometry(1.0, 2),
      shockRing: new THREE.RingGeometry(0.76, 1.0, 24),
      smoke: new THREE.DodecahedronGeometry(0.65, 1),
      // Mercenary limbs
      torso: new THREE.BoxGeometry(0.42, 0.56, 0.26),
      coatTail: new THREE.CylinderGeometry(0.21, 0.30, 0.42, 8),
      head: new THREE.SphereGeometry(0.15, 10, 8),
      hatBrim: new THREE.CylinderGeometry(0.28, 0.30, 0.04, 10),
      hatCrown: new THREE.CylinderGeometry(0.14, 0.17, 0.17, 10),
      limb: new THREE.BoxGeometry(0.13, 0.50, 0.13),
      boot: new THREE.BoxGeometry(0.14, 0.16, 0.24),
      bandolier: new THREE.BoxGeometry(0.46, 0.07, 0.29),
      musket: new THREE.CylinderGeometry(0.026, 0.036, 1.08, 6),
      muzzle: new THREE.ConeGeometry(0.16, 0.52, 7)
    };
    geos.barrelHoop.rotateX(Math.PI / 2);
    geos.shockRing.rotateX(-Math.PI / 2);

    const mats = {
      barrel: new THREE.MeshStandardMaterial({ map: barrelTex, roughness: 0.78 }),
      barrelGlow: new THREE.MeshStandardMaterial({
        map: barrelTex, roughness: 0.65,
        emissive: new THREE.Color('#ff4800'), emissiveIntensity: 0.0
      }),
      oakStave: new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.85 }),
      iron: new THREE.MeshStandardMaterial({ color: '#26262a', roughness: 0.55, metalness: 0.6 }),
      bomb: new THREE.MeshStandardMaterial({ color: '#1a1a1d', roughness: 0.45, metalness: 0.5 }),
      spark: new THREE.MeshBasicMaterial({ color: '#ffe066' }),
      muzzle: new THREE.MeshBasicMaterial({ color: '#ffdd77', transparent: true, opacity: 0.92 }),
      skin: new THREE.MeshStandardMaterial({ color: '#d8a888', roughness: 0.72 }),
      leather: new THREE.MeshStandardMaterial({ color: '#382518', roughness: 0.80 }),
      boots: new THREE.MeshStandardMaterial({ color: '#1c1816', roughness: 0.70 }),
      // Squad A: Crimson Mercenaries (crimson coats + tan trousers + slouch hats)
      coatRed: new THREE.MeshStandardMaterial({ color: '#8f1d1d', roughness: 0.82 }),
      pantsTan: new THREE.MeshStandardMaterial({ color: '#6e5e49', roughness: 0.88 }),
      // Squad B: Midnight Marauders (charcoal greatcoats + crimson sashes + dark hats)
      coatDark: new THREE.MeshStandardMaterial({ color: '#222831', roughness: 0.84 }),
      sashRed: new THREE.MeshStandardMaterial({ color: '#b8251c', roughness: 0.78 }),
      hat: new THREE.MeshStandardMaterial({ color: '#2a221c', roughness: 0.85 }),
      brass: new THREE.MeshStandardMaterial({ color: '#b68c3a', roughness: 0.4, metalness: 0.75 })
    };

    return { geos, mats, barrelTex };
  }

  function createMercenary(idx) {
    const isRedSquad = idx % 2 === 0;
    const coatMat = isRedSquad ? shared.mats.coatRed : shared.mats.coatDark;
    const pantsMat = isRedSquad ? shared.mats.pantsTan : shared.mats.leather;
    const root = new THREE.Group();

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.86;
    root.add(bodyPivot);

    const torso = new THREE.Mesh(shared.geos.torso, coatMat);
    torso.position.y = 0.28;
    torso.castShadow = true;
    bodyPivot.add(torso);

    const tail = new THREE.Mesh(shared.geos.coatTail, coatMat);
    tail.position.y = -0.06;
    bodyPivot.add(tail);

    // Cross-chest leather bandolier / red marauder sash
    const belt = new THREE.Mesh(shared.geos.bandolier, isRedSquad ? shared.mats.leather : shared.mats.sashRed);
    belt.position.y = 0.30;
    belt.rotation.z = 0.55;
    bodyPivot.add(belt);

    // Head + wide-brimmed mercenary slouch hat
    const head = new THREE.Group();
    head.position.y = 0.72;
    head.add(new THREE.Mesh(shared.geos.head, shared.mats.skin));
    const brim = new THREE.Mesh(shared.geos.hatBrim, shared.mats.hat);
    brim.position.y = 0.11;
    brim.rotation.z = isRedSquad ? 0.12 : -0.14;
    head.add(brim);
    const crown = new THREE.Mesh(shared.geos.hatCrown, shared.mats.hat);
    crown.position.y = 0.19;
    head.add(crown);
    bodyPivot.add(head);

    // Articulated legs
    const legL = new THREE.Group();
    legL.position.set(-0.12, 0.82, 0);
    const legLMesh = new THREE.Mesh(shared.geos.limb, pantsMat);
    legLMesh.position.y = -0.26;
    legL.add(legLMesh);
    const bootL = new THREE.Mesh(shared.geos.boot, shared.mats.boots);
    bootL.position.set(0, -0.54, 0.04);
    legL.add(bootL);
    root.add(legL);

    const legR = new THREE.Group();
    legR.position.set(0.12, 0.82, 0);
    const legRMesh = new THREE.Mesh(shared.geos.limb, pantsMat);
    legRMesh.position.y = -0.26;
    legR.add(legRMesh);
    const bootR = new THREE.Mesh(shared.geos.boot, shared.mats.boots);
    bootR.position.set(0, -0.54, 0.04);
    legR.add(bootR);
    root.add(legR);

    // Articulated arms — right arm carries a brass blunderbuss/musket, left arm throws sizzling bombs!
    const armL = new THREE.Group();
    armL.position.set(-0.27, 0.50, 0);
    const armLMesh = new THREE.Mesh(shared.geos.limb, coatMat);
    armLMesh.position.y = -0.22;
    armL.add(armLMesh);
    // Held glowing bomb/fuse in left hand for bombers
    const heldBomb = new THREE.Mesh(shared.geos.bomb, shared.mats.bomb);
    heldBomb.position.set(0, -0.46, 0.06);
    const heldSpark = new THREE.Mesh(shared.geos.spark, shared.mats.spark);
    heldSpark.position.set(0, 0.13, 0);
    heldBomb.add(heldSpark);
    armL.add(heldBomb);
    bodyPivot.add(armL);

    const armR = new THREE.Group();
    armR.position.set(0.27, 0.50, 0);
    const armRMesh = new THREE.Mesh(shared.geos.limb, coatMat);
    armRMesh.position.y = -0.22;
    armR.add(armRMesh);
    const gun = new THREE.Mesh(shared.geos.musket, shared.mats.iron);
    gun.rotation.x = Math.PI / 2 - 0.15;
    gun.position.set(0, -0.34, 0.36);
    armR.add(gun);
    bodyPivot.add(armR);

    const startIdx = idx % allWaypoints.length;
    const [sx, sz] = allWaypoints[startIdx];
    const ox = sx + (Math.random() - 0.5) * 2.2;
    const oz = sz + (Math.random() - 0.5) * 2.2;
    root.position.set(ox, getTerrainHeight(ox, oz), oz);
    battleGroup.add(root);

    return {
      root, bodyPivot, head, legL, legR, armL, armR, heldBomb, heldSpark,
      isRedSquad,
      wpIdx: (startIdx + 1) % allWaypoints.length,
      targetX: ox, targetZ: oz,
      speed: 3.4 + Math.random() * 1.4,
      stride: Math.random() * Math.PI * 2,
      throwCooldown: 0.8 + Math.random() * 2.4,
      shootCooldown: 1.5 + Math.random() * 3.5,
      throwAnim: 0,
      shootAnim: 0,
      dir: isRedSquad ? 1 : -1,
      inYard: idx >= 9
    };
  }

  function createBarrel(spotIdx) {
    const [bx, bz] = barrelSpots[spotIdx % barrelSpots.length];
    const x = bx + (Math.random() - 0.5) * 0.9;
    const z = bz + (Math.random() - 0.5) * 0.9;
    const gy = getTerrainHeight(x, z);

    const g = new THREE.Group();
    const mat = shared.mats.barrelGlow.clone();
    const body = new THREE.Mesh(shared.geos.barrelBody, mat);
    body.position.y = 0.46;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const bulge = new THREE.Mesh(shared.geos.barrelMid, mat);
    bulge.position.y = 0.46;
    g.add(bulge);
    for (const hy of [0.16, 0.76]) {
      const hoop = new THREE.Mesh(shared.geos.barrelHoop, shared.mats.iron);
      hoop.position.y = hy;
      g.add(hoop);
    }
    g.position.set(x, gy, z);
    g.rotation.y = Math.random() * Math.PI * 2;
    battleGroup.add(g);

    return {
      spotIdx, group: g, mat, x, y: gy, z,
      state: 'intact', // 'intact' | 'lit' | 'respawning'
      fuse: 0,
      respawnTimer: 0
    };
  }

  function throwBomb(merc, barrel) {
    const start = new THREE.Vector3();
    merc.heldBomb.getWorldPosition(start);
    const end = new THREE.Vector3(barrel.x, barrel.y + 0.55, barrel.z);
    const mesh = new THREE.Mesh(shared.geos.bomb, shared.mats.bomb);
    const sp = new THREE.Mesh(shared.geos.spark, shared.mats.spark);
    sp.position.y = 0.13;
    mesh.add(sp);
    mesh.position.copy(start);
    battleGroup.add(mesh);

    const dist = start.distanceTo(end);
    const dur = Math.max(0.45, Math.min(0.95, dist / 11.5));
    bombs.push({
      mesh, spark: sp, start, end, barrel,
      t: 0, dur, arcH: 1.8 + Math.min(2.6, dist * 0.18)
    });
    merc.throwAnim = 0.45;
  }

  function spawnMuzzleFlash(merc) {
    const pos = new THREE.Vector3(0.27, 1.15, 0.92).applyMatrix4(merc.root.matrixWorld);
    const m = new THREE.Mesh(shared.geos.muzzle, shared.mats.muzzle.clone());
    m.position.copy(pos);
    m.rotation.copy(merc.root.rotation);
    m.rotation.x = Math.PI / 2;
    battleGroup.add(m);
    muzzleFlashes.push({ mesh: m, life: 0.12, maxLife: 0.12 });
    audio?.playMusket(pos.distanceTo(camera.position));
  }

  function detonateBarrel(b) {
    b.state = 'respawning';
    b.respawnTimer = 4.5 + Math.random() * 4.5;
    b.group.visible = false;
    b.mat.emissiveIntensity = 0;

    barrelsBlown++;
    if (countEl) countEl.textContent = String(barrelsBlown);

    const origin = new THREE.Vector3(b.x, b.y + 0.5, b.z);
    const camDist = origin.distanceTo(camera.position);
    audio?.playBoom(camDist);

    // Distance-scaled camera screen shake!
    const shake = Math.max(0, Math.min(0.26, 2.6 / (6 + camDist * 0.9)));
    shakeMag = Math.max(shakeMag, shake);

    // Activate one of the pooled orange explosion PointLights!
    const lightSlot = flashLights.reduce((best, l) => (l.life < best.life ? l : best), flashLights[0]);
    if (lightSlot) {
      lightSlot.light.position.set(b.x, b.y + 1.6, b.z);
      lightSlot.light.intensity = 28;
      lightSlot.life = 0.48;
      lightSlot.maxLife = 0.48;
    }

    // 1. Expanding fiery core + outer blast shell
    const coreMat = new THREE.MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0.96 });
    const core = new THREE.Mesh(shared.geos.fireball, coreMat);
    core.position.copy(origin);
    core.scale.setScalar(0.35);
    battleGroup.add(core);

    const outerMat = new THREE.MeshBasicMaterial({ color: '#ff5511', transparent: true, opacity: 0.85 });
    const outer = new THREE.Mesh(shared.geos.fireball, outerMat);
    outer.position.copy(origin);
    outer.scale.setScalar(0.5);
    battleGroup.add(outer);

    // 2. Ground shockwave ring rippling across the square cobbles
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffaa44', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false
    });
    const ring = new THREE.Mesh(shared.geos.shockRing, ringMat);
    ring.position.set(b.x, b.y + 0.14, b.z);
    ring.scale.setScalar(0.4);
    battleGroup.add(ring);

    blasts.push({ core, coreMat, outer, outerMat, ring, ringMat, life: 0.62, maxLife: 0.62 });

    // 3. Flying wooden barrel staves & shattered iron hoops launching into the sky!
    for (let i = 0; i < 14; i++) {
      const isHoop = i >= 11;
      const piece = new THREE.Mesh(
        isHoop ? shared.geos.hoopShard : shared.geos.stave,
        isHoop ? shared.mats.iron : shared.mats.oakStave
      );
      const ang = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = 3.2 + Math.random() * 5.2;
      piece.position.set(b.x + Math.cos(ang) * 0.25, b.y + 0.55 + Math.random() * 0.3, b.z + Math.sin(ang) * 0.25);
      piece.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      battleGroup.add(piece);
      debris.push({
        mesh: piece,
        vx: Math.cos(ang) * spd,
        vy: 5.5 + Math.random() * 6.5,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        life: 2.6 + Math.random() * 1.4
      });
    }

    // 4. Billowing dark smoke plumes rising into the Princes Risborough sky!
    for (let i = 0; i < 6; i++) {
      const smMat = new THREE.MeshStandardMaterial({
        color: i < 2 ? '#443832' : '#262322',
        roughness: 1.0, transparent: true, opacity: 0.72
      });
      const sm = new THREE.Mesh(shared.geos.smoke, smMat);
      sm.position.set(
        b.x + (Math.random() - 0.5) * 1.1,
        b.y + 0.6 + i * 0.25,
        b.z + (Math.random() - 0.5) * 1.1
      );
      sm.scale.setScalar(0.55 + Math.random() * 0.4);
      battleGroup.add(sm);
      smokes.push({
        mesh: sm, mat: smMat,
        vx: (Math.random() - 0.5) * 0.9 + 0.5,
        vy: 1.6 + Math.random() * 1.4,
        vz: (Math.random() - 0.5) * 0.9 - 0.3,
        life: 2.8 + Math.random() * 1.4,
        maxLife: 3.6
      });
    }
  }

  function showBanner() {
    if (bannerEl) bannerEl.remove();
    bannerEl = document.createElement('div');
    bannerEl.id = 'easter-egg-banner';
    bannerEl.className = 'hud-panel';
    bannerEl.innerHTML = `
      <div class="egg-title">EXTRA! EXTRA! &mdash; 1905 BREWERY RAID!</div>
      <div class="egg-sub">Mercenaries are blasting the Lion Brewery ale barrels! &bull; Barrels blown: <strong id="egg-count">0</strong></div>
      <button type="button" id="btn-end-raid" class="pill active">Restore Peace</button>
    `;
    document.body.appendChild(bannerEl);
    countEl = bannerEl.querySelector('#egg-count');
    bannerEl.querySelector('#btn-end-raid').addEventListener('click', () => stop());
  }

  function start() {
    if (active) return;
    active = true;
    barrelsBlown = 0;
    shakeMag = 0;
    shakeOffset.set(0, 0, 0);

    // Open the Lion Brewery carriage gates so mercenaries can raid right into the brewery yard!
    if (lionArch && !lionArch.isGatesOpen()) lionArch.setGatesOpen(true);

    shared = buildSharedResources();
    audio = createBattleAudio();
    battleGroup = new THREE.Group();
    battleGroup.name = 'EasterEggBreweryRaid';
    scene.add(battleGroup);

    // 3 pooled dynamic explosion PointLights (reused so zero runtime shader recompiles!)
    flashLights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xff7722, 0, 26, 1.6);
      l.position.set(0, -50, 0);
      battleGroup.add(l);
      flashLights.push({ light: l, life: 0, maxLife: 0.48 });
    }

    // Spawn 12 running mercenaries (9 in Market Square, 3 raiding inside Brewery Yard!)
    mercs = [];
    for (let i = 0; i < 12; i++) mercs.push(createMercenary(i));

    // Spawn 20 oak powder/ale barrels across Market Square & Brewery Yard
    barrels = [];
    for (let i = 0; i < barrelSpots.length; i++) barrels.push(createBarrel(i));

    bombs = [];
    blasts = [];
    debris = [];
    smokes = [];
    muzzleFlashes = [];

    showBanner();
    // Kick off an immediate opening blast right in Market Square so the action starts instantly!
    const openingBarrel = barrels[0];
    if (openingBarrel) {
      openingBarrel.state = 'lit';
      openingBarrel.fuse = 0.55;
    }
    if (onToggle) onToggle(true);
  }

  let shakeApplied = false;

  function applyShake() {
    if (!active || shakeApplied || shakeMag <= 0.002) return;
    camera.position.add(shakeOffset);
    shakeApplied = true;
  }

  function clearShake() {
    if (!shakeApplied) return;
    camera.position.sub(shakeOffset);
    shakeApplied = false;
  }

  function stop() {
    if (!active) return;
    clearShake();
    active = false;
    shakeOffset.set(0, 0, 0);
    shakeMag = 0;

    if (audio) { audio.dispose(); audio = null; }
    if (bannerEl) { bannerEl.remove(); bannerEl = null; countEl = null; }
    if (battleGroup) {
      scene.remove(battleGroup);
      battleGroup = null;
    }
    if (shared) {
      for (const g of Object.values(shared.geos)) g.dispose();
      for (const m of Object.values(shared.mats)) m.dispose();
      shared.barrelTex.dispose();
      shared = null;
    }
    for (const b of barrels) b.mat.dispose();
    for (const bl of blasts) { bl.coreMat.dispose(); bl.outerMat.dispose(); bl.ringMat.dispose(); }
    for (const sm of smokes) sm.mat.dispose();
    for (const mf of muzzleFlashes) mf.mesh.material.dispose();

    mercs = []; barrels = []; bombs = []; blasts = []; debris = []; smokes = []; muzzleFlashes = []; flashLights = [];
    if (onToggle) onToggle(false);
  }

  function update(dt, elapsed) {
    if (!active) return;

    // 1. Update running mercenaries
    for (const m of mercs) {
      const wpList = m.inYard ? allWaypoints.slice(MARKET_RING.length) : MARKET_RING;
      const [wx, wz] = wpList[m.wpIdx % wpList.length];
      const dx = wx - m.root.position.x;
      const dz = wz - m.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.1) {
        if (m.inYard) {
          m.wpIdx += m.dir;
          if (m.wpIdx >= wpList.length - 1) { m.wpIdx = wpList.length - 1; m.dir = -1; }
          if (m.wpIdx <= 0) { m.wpIdx = 0; m.dir = 1; }
        } else {
          // Occasionally reverse or cut across the square
          if (Math.random() < 0.14) m.dir = -m.dir;
          m.wpIdx = (m.wpIdx + m.dir + wpList.length) % wpList.length;
        }
      } else {
        const vx = (dx / dist) * m.speed;
        const vz = (dz / dist) * m.speed;
        m.root.position.x += vx * dt;
        m.root.position.z += vz * dt;
        m.root.position.y = getTerrainHeight(m.root.position.x, m.root.position.z);
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - m.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        m.root.rotation.y += diff * Math.min(1, dt * 8);
      }

      // Energetic sprinting animation
      m.stride += dt * m.speed * 3.1;
      const swing = Math.sin(m.stride);
      m.legL.rotation.x = swing * 0.72;
      m.legR.rotation.x = -swing * 0.72;
      m.bodyPivot.position.y = 0.86 + Math.abs(Math.cos(m.stride)) * 0.08;
      m.bodyPivot.rotation.x = 0.16; // leaning forward in a sprint!
      m.heldSpark.scale.setScalar(0.8 + Math.sin(elapsed * 28 + m.stride) * 0.35);

      // Arm animations (bomb throw & musket firing)
      if (m.throwAnim > 0) {
        m.throwAnim = Math.max(0, m.throwAnim - dt);
        m.armL.rotation.x = -2.2 * Math.sin((m.throwAnim / 0.45) * Math.PI);
      } else {
        m.armL.rotation.x = -swing * 0.55 - 0.25;
      }

      if (m.shootAnim > 0) {
        m.shootAnim = Math.max(0, m.shootAnim - dt);
        m.armR.rotation.x = -1.35;
      } else {
        m.armR.rotation.x = swing * 0.35 - 0.55;
      }

      // Look for an intact barrel within lobbing range (3m..11m) to blow up!
      m.throwCooldown -= dt;
      if (m.throwCooldown <= 0) {
        let bestB = null, bestD = 11.5;
        for (const b of barrels) {
          if (b.state !== 'intact') continue;
          const bd = Math.hypot(b.x - m.root.position.x, b.z - m.root.position.z);
          if (bd > 2.4 && bd < bestD) { bestD = bd; bestB = b; }
        }
        if (bestB) {
          bestB.state = 'lit';
          bestB.fuse = 1.05; // starts sizzling once bomb lands
          throwBomb(m, bestB);
          m.throwCooldown = 2.4 + Math.random() * 2.8;
        } else {
          m.throwCooldown = 0.6;
        }
      }

      // Occasional musket / blunderbuss volley pop!
      m.shootCooldown -= dt;
      if (m.shootCooldown <= 0) {
        m.shootAnim = 0.28;
        spawnMuzzleFlash(m);
        m.shootCooldown = 2.6 + Math.random() * 4.2;
      }
    }

    // 2. Update airborne sizzling bombs
    for (let i = bombs.length - 1; i >= 0; i--) {
      const bm = bombs[i];
      bm.t += dt;
      const u = Math.min(1, bm.t / bm.dur);
      bm.mesh.position.lerpVectors(bm.start, bm.end, u);
      bm.mesh.position.y += Math.sin(u * Math.PI) * bm.arcH;
      bm.mesh.rotation.x += dt * 9;
      bm.mesh.rotation.z += dt * 7;
      bm.spark.scale.setScalar(0.8 + Math.random() * 0.7);
      if (u >= 1) {
        battleGroup.remove(bm.mesh);
        bombs.splice(i, 1);
        if (bm.barrel.state === 'lit') {
          bm.barrel.fuse = Math.min(bm.barrel.fuse, 0.32);
          audio?.playFuse(bm.end.distanceTo(camera.position));
        }
      }
    }

    // 3. Update barrels (sizzling fuse pulsing -> BOOM -> respawn!)
    for (const b of barrels) {
      if (b.state === 'lit') {
        b.fuse -= dt;
        const pulse = 0.6 + 0.4 * Math.sin(elapsed * 32);
        b.mat.emissiveIntensity = 1.3 * pulse;
        b.group.scale.setScalar(1.0 + 0.06 * pulse);
        if (b.fuse <= 0) {
          b.group.scale.setScalar(1.0);
          detonateBarrel(b);
        }
      } else if (b.state === 'respawning') {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.state = 'intact';
          b.group.visible = true;
          b.group.scale.setScalar(1.0);
        }
      }
    }

    // 4. Update fireballs & ground shockwave rings
    for (let i = blasts.length - 1; i >= 0; i--) {
      const bl = blasts[i];
      bl.life -= dt;
      const u = 1 - Math.max(0, bl.life / bl.maxLife);
      bl.core.scale.setScalar(0.35 + u * 2.4);
      bl.coreMat.opacity = Math.max(0, (1 - u * 1.25));
      bl.outer.scale.setScalar(0.5 + u * 3.6);
      bl.outerMat.opacity = Math.max(0, (1 - u) * 0.85);
      bl.outer.rotation.y += dt * 4;
      bl.ring.scale.setScalar(0.4 + u * 6.4);
      bl.ringMat.opacity = Math.max(0, (1 - u) * 0.75);
      if (bl.life <= 0) {
        battleGroup.remove(bl.core, bl.outer, bl.ring);
        bl.coreMat.dispose(); bl.outerMat.dispose(); bl.ringMat.dispose();
        blasts.splice(i, 1);
      }
    }

    // 5. Update flying barrel staves & iron hoop shards with gravity & ground bounce!
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= dt;
      d.vy -= 16.5 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      const gy = getTerrainHeight(d.mesh.position.x, d.mesh.position.z) + 0.05;
      if (d.mesh.position.y < gy) {
        d.mesh.position.y = gy;
        d.vy = Math.abs(d.vy) * 0.35;
        d.vx *= 0.62;
        d.vz *= 0.62;
        d.rx *= 0.5; d.ry *= 0.5; d.rz *= 0.5;
      }
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
      if (d.life <= 0) {
        battleGroup.remove(d.mesh);
        debris.splice(i, 1);
      }
    }

    // 6. Update rising explosion smoke plumes
    for (let i = smokes.length - 1; i >= 0; i--) {
      const s = smokes[i];
      s.life -= dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.addScalar(dt * 0.85);
      s.mat.opacity = Math.max(0, (s.life / s.maxLife) * 0.65);
      if (s.life <= 0) {
        battleGroup.remove(s.mesh);
        s.mat.dispose();
        smokes.splice(i, 1);
      }
    }

    // 7. Update musket muzzle flashes & pooled explosion PointLights
    for (let i = muzzleFlashes.length - 1; i >= 0; i--) {
      const mf = muzzleFlashes[i];
      mf.life -= dt;
      mf.mesh.material.opacity = Math.max(0, mf.life / mf.maxLife);
      if (mf.life <= 0) {
        battleGroup.remove(mf.mesh);
        mf.mesh.material.dispose();
        muzzleFlashes.splice(i, 1);
      }
    }
    for (const fl of flashLights) {
      if (fl.life > 0) {
        fl.life = Math.max(0, fl.life - dt);
        fl.light.intensity = 28 * Math.pow(fl.life / fl.maxLife, 1.8);
      } else {
        fl.light.intensity = 0;
      }
    }

    // 8. Compute decaying subtle explosion screen-shake (applied only around renderFrame)
    if (shakeMag > 0.002) {
      shakeOffset.set(
        (Math.random() - 0.5) * shakeMag,
        (Math.random() - 0.5) * shakeMag * 0.7,
        (Math.random() - 0.5) * shakeMag
      );
      shakeMag *= Math.exp(-dt * 7.5);
    } else {
      shakeMag = 0;
      shakeOffset.set(0, 0, 0);
    }
  }

  return {
    start,
    stop,
    toggle: () => (active ? stop() : start()),
    isActive: () => active,
    update,
    applyShake,
    clearShake
  };
}
