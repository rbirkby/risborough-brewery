import * as THREE from 'three';
import {
  createBrickBox,
  createWindow,
  createGasLamp,
  layFlemishBond,
  setShadow
} from './archHelpers.js';
import { MARKET_HALL_LAYOUT } from './mapLayout.js';
import { FLEMISH_BOND } from './textures.js';
import { createFingerBoard } from './guidePost.js';

// Builds an authentic reconstruction of the Princes Risborough Market House (Map Ref 509)
export function buildMarketHall(mats, colliders) {
  const root = new THREE.Group();
  root.name = 'MarketHall';

  // Dimensions matching exact modern Market Square survey (11.64m x 9.88m veranda) while keeping the original 1914 architecture!
  const coreW = 7.64; // along local X
  const coreD = 6.18; // along local Z
  const groundH = 2.85;
  const upperH = 2.35;
  const pierSize = 0.68;

  // 1. Uneven, weathered Denner Hill cobblestone apron under the Market House & 3-sided veranda
  //    (no smart cut-stone rectangular curb — organically mounded cobbles rolling unevenly into the dirt square,
  //     bordered by irregular hand-laid individual sarsen edge stones!)
  const verW = coreW + 4.00;
  const verD = coreD + 3.70;
  const verBackZ = -coreD / 2 - 0.12; // ends cleanly along the -Z (Post Office / west) brick arcade wall
  const plinthD = verD / 2 - verBackZ;
  const plinthCz = (verD / 2 + verBackZ) / 2;
  {
    const plinthCobbleMat = mats.makeTiledMat(mats.sets.cobble, 4.2, 3.2, 0.88, 0.085).clone();
    plinthCobbleMat.color = new THREE.Color('#c8bda8');
    // Sheltered beneath the Market House roof & veranda — keep these cobbles dry (no rain puddles!)
    plinthCobbleMat.defines = { ...(plinthCobbleMat.defines || {}), SITE_SHELTERED: 1 };

    const padX = 0.34;
    const padZ = 0.34;
    const halfW = verW / 2;
    const halfD = plinthD / 2;
    const geo = new THREE.PlaneGeometry(verW + padX * 2, plinthD + padZ * 2, 46, 36);
    geo.rotateX(-Math.PI / 2);

    // Deterministic organic noise for irregular cobbled perimeter & worn surface undulation
    const cobbleNoise = (x, z) => (
      Math.sin(x * 1.9 + z * 1.3) * 0.45 +
      Math.cos(x * 3.7 - z * 2.9 + 1.1) * 0.32 +
      Math.sin(x * 6.3 + z * 5.4 - 0.7) * 0.23
    );

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let lx = pos.getX(i);
      let lz = pos.getZ(i);
      const n = cobbleNoise(lx, lz);
      const n2 = cobbleNoise(lx * 1.6 + 4.2, lz * 1.6 - 3.1);

      // Signed distance outside the inner veranda footprint (with wavy irregular boundary!)
      const edgeJitter = n * 0.13 + n2 * 0.06;
      const dx = Math.abs(lx) - (halfW - 0.06 + edgeJitter);
      const dz = Math.abs(lz) - (halfD - 0.06 + edgeJitter);
      const outDist = Math.hypot(Math.max(0, dx), Math.max(0, dz)) + Math.min(0, Math.max(dx, dz));

      // Wiggle outer perimeter vertices horizontally so the cobble edge is organically uneven (never ruler-straight!)
      if (outDist > -0.25) {
        const edgeBlend = Math.max(0, Math.min(1, (outDist + 0.25) / 0.45));
        lx += Math.sign(lx || 1) * n * 0.09 * edgeBlend;
        lz += Math.sign(lz || 1) * n2 * 0.09 * edgeBlend;
        pos.setX(i, lx);
        pos.setZ(i, lz);
      }

      // Inner cobbles undulate gently around y = 0.14m; outer edge rolls unevenly down into the dirt road (-0.34m)
      let y = 0.142 + n * 0.022 + n2 * 0.012;
      if (outDist > 0) {
        const t = Math.min(1, outDist / 0.40);
        const drop = t * t * (3 - 2 * t);
        y = (0.142 + n * 0.028) * (1 - drop) + (-0.34) * drop;
      }
      pos.setY(i, y);
    }
    geo.computeVertexNormals();

    const cobbleMound = new THREE.Mesh(geo, plinthCobbleMat);
    cobbleMound.position.set(0, 0, plinthCz);
    cobbleMound.receiveShadow = true;
    root.add(cobbleMound);
  }

  // The brickwork is Flemish bond, as in the photograph named beside brickFlemishMarket in textures.js.
  // 2. Ground Floor Open Brick Arcade with Pointed Gothic/Tudor Arches (walkable underneath!)
  const cornerX = coreW / 2 - pierSize / 2;
  const cornerZ = coreD / 2 - pierSize / 2;

  const pierPositions = [
    [-cornerX, -cornerZ],
    [0, -cornerZ],
    [cornerX, -cornerZ],
    [-cornerX, 0],
    [cornerX, 0],
    [-cornerX, cornerZ],
    [0, cornerZ],
    [cornerX, cornerZ]
  ];

  const pierY = groundH / 2 + 0.14;
  for (const [px, pz] of pierPositions) {
    const pier = createBrickBox(pierSize, groundH, pierSize, mats, 'brickFlemishMarket');
    layFlemishBond(pier, pierSize, pierSize, mats); // two pairs of stretcher and header to a face
    pier.position.set(px, pierY, pz);
    root.add(pier);

    // Stone base plinth per pier
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(pierSize + 0.1, 0.22, pierSize + 0.1), mats.stone);
    pBase.position.set(px, 0.25, pz);
    root.add(pBase);

    // Register individual pier collision so player can walk right through the open arches!
    pier.userData.isCollider = true;
  }

  // Smooth rounded semicircular brick arch spandrels between piers (exact J.W. 1908 drawing & archival photo!)
  // They sit flush with the piers, and two rings of header bricks turn over each arch, as in the 2023 photograph.
  const ringSet = mats.sets.brickArchRing;
  const ringMat = mats.makeScaledBrick(ringSet, 1, 1, 0.92).clone();
  ringMat.polygonOffset = true;
  ringMat.polygonOffsetFactor = ringMat.polygonOffsetUnits = -2;
  const ringDepth = 0.115; // one header, measured outwards from the arch
  const ringColumns = ringSet.columns;
  const springY = 1.64, spandrelH = 1.35, archTop = spandrelH - 0.22;
  let archCount = 0;

  const addArchSpandrel = (span, x, z, rotY = 0) => {
    const hw = span / 2, thickness = pierSize;
    const lift = springY - pierY; // measured from the pier centre, so the courses meet
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(-hw, spandrelH);
    shape.lineTo(hw, spandrelH);
    shape.lineTo(hw, 0);
    // Smooth elliptical/semicircular arch cutout
    shape.absellipse(0, 0, hw, archTop, 0, Math.PI, false, 0);

    // A point on the curve lying a given distance outside the arch
    const curvePoint = (angle, outside) => {
      const c = Math.cos(angle), s = Math.sin(angle);
      const nx = c * archTop, ny = s * hw, n = Math.hypot(nx, ny);
      return [hw * c + nx / n * outside, archTop * s + ny / n * outside];
    };
    // Bricks laid from the right-hand springing round to each step of the curve, a whole number in all
    const steps = 64;
    const countBricks = outside => {
      const lengths = [0];
      for (let i = 1; i <= steps; i++) {
        const [ax, ay] = curvePoint((i - 1) / steps * Math.PI, outside);
        const [bx, by] = curvePoint(i / steps * Math.PI, outside);
        lengths.push(lengths[i - 1] + Math.hypot(bx - ax, by - ay));
      }
      const total = lengths[steps];
      return lengths.map(length => length / total * Math.round(total / FLEMISH_BOND.course));
    };

    const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 16 });
    geo.translate(0, lift, -thickness / 2);
    const mesh = new THREE.Mesh(geo, mats.makeScaledBrick(mats.sets.brickFlemishMarket, 1, 1));
    layFlemishBond(mesh, span, thickness, mats);
    // Under the arch the courses run through the wall and meet the bricks of the inner ring.
    const inner = countBricks(0);
    const { position: pos, uv } = geo.attributes;
    const soffit = geo.groups.find(group => group.materialIndex === 1);
    for (let i = soffit.start; i < soffit.start + soffit.count; i++) {
      const angle = Math.atan2((pos.getY(i) - lift) / archTop, pos.getX(i) / hw);
      const step = THREE.MathUtils.clamp(angle / Math.PI, 0, 1) * steps;
      const k = Math.min(steps - 1, Math.floor(step));
      uv.setXY(i, pos.getZ(i) / FLEMISH_BOND.width, THREE.MathUtils.lerp(inner[k], inner[k + 1], step - k) / ringSet.courses);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const arch = new THREE.Group();
    arch.position.set(x, pierY, z);
    arch.rotation.y = rotY;
    arch.add(mesh);

    const verts = [], normals = [], uvs = [], index = [];
    for (const side of [-1, 1]) {
      for (const ring of [0, 1]) {
        const bricks = ring ? countBricks(ringDepth) : inner;
        const column = (archCount * 4 + ring * 2 + (side + 1) / 2) % ringColumns;
        const first = verts.length / 3;
        for (let i = 0; i <= steps; i++) {
          for (const edge of [0, 1]) {
            const [px, py] = curvePoint(i / steps * Math.PI, (ring + edge) * ringDepth);
            verts.push(px, py + lift, side * (thickness / 2 + 0.004));
            normals.push(0, 0, side);
            uvs.push((column + edge) / ringColumns, bricks[i] / ringSet.courses);
          }
          if (i === steps) continue;
          const a = first + i * 2;
          index.push(...(side > 0 ? [a, a + 1, a + 2, a + 1, a + 3, a + 2] : [a, a + 2, a + 1, a + 1, a + 2, a + 3]));
        }
      }
    }
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    ringGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    ringGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    ringGeo.setIndex(index);
    const rings = new THREE.Mesh(ringGeo, ringMat);
    rings.receiveShadow = true;
    arch.add(rings);
    root.add(arch);
    archCount++;
  };

  // Two arches a side. A whole number of brick pairs fits each pier and each arch,
  // so the bond carries on from pier to arch.
  for (const side of [-1, 1]) {
    for (const half of [-1, 1]) {
      addArchSpandrel(cornerX - pierSize, half * cornerX / 2, side * cornerZ);
      addArchSpandrel(cornerZ - pierSize, side * cornerX, half * cornerZ / 2, Math.PI / 2);
    }
  }

  // Timber ceiling joists visible when looking up inside the Market House arcade!
  const arcadeCeiling = new THREE.Mesh(
    new THREE.BoxGeometry(coreW - 0.2, 0.14, coreD - 0.2),
    mats.woodDark
  );
  arcadeCeiling.position.y = groundH + 0.14;
  root.add(arcadeCeiling);

  for (let bx = -coreW / 2 + 0.7; bx <= coreW / 2 - 0.6; bx += 0.85) {
    const joist = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, coreD - 0.3), mats.woodDark);
    joist.position.set(bx, groundH + 0.02, 0);
    root.add(joist);
  }

  // Historic detail from Photo 1 & Photo 2: Wooden ladder leaning cleanly inside the open arcade!
  const ladder = new THREE.Group();
  const ladderLen = 2.94;
  for (const lx of [-0.22, 0.22]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, ladderLen, 0.07), mats.woodOak);
    rail.position.set(lx, ladderLen / 2, 0);
    ladder.add(rail);
  }
  for (let ry = 0.30; ry <= ladderLen - 0.24; ry += 0.32) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), mats.woodOak);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, ry, 0);
    ladder.add(rung);
  }
  // Lean cleanly backward (rotation.x = -0.24 ≈ 14°, standard 1:4 ladder angle) with level rungs (rotation.z = 0)
  // Feet rest flat on plinth (y = 0.14), top rests squarely against the rear brick arch spandrel!
  ladder.position.set(-1.75, 0.14, -coreD / 2 + 1.44);
  ladder.rotation.set(-0.24, 0, 0);
  root.add(ladder);

  // Historic September 1905 West Wycombe Farm Stock Auction Broadsheet posters pinned onto Market House brick piers!
  const poster1 = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.72), mats.marketHallPoster);
  poster1.position.set(-cornerX, 1.56, cornerZ + pierSize / 2 + 0.015);
  root.add(poster1);

  const poster2 = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.72), mats.marketHallPoster);
  poster2.position.set(cornerX, 1.56, cornerZ + pierSize / 2 + 0.015);
  root.add(poster2);

  const poster3 = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.72), mats.marketHallPoster);
  poster3.rotation.y = -Math.PI / 2;
  poster3.position.set(-cornerX - pierSize / 2 - 0.015, 1.56, cornerZ);
  root.add(poster3);

  // 3. 3-Sided Lean-To Veranda Awning Roof & Slender Perimeter Columns (Front +Z, Left -X, Right +X — NO awning on -Z Post Office / west side!)
  const skirtYBot = 2.52;
  const skirtYTop = 3.28;
  const zEnd = -coreD / 2; // square flush termination along the -Z (Post Office / west) brick wall!
  const slateSkirtMat = mats.makeTiledMat(mats.sets.slateTile, 5, 1.6, 0.72, 0.008);

  // Build 3 mitered veranda roof slopes (+Z front, +X right, -X left) overhanging the wooden eaves fascia/soffits & end rafters!
  const buildVerandaSkirt = () => {
    const g = new THREE.Group();
    const hw0 = coreW / 2 - 0.05, hd0 = coreD / 2 - 0.05;
    // Extend proportionally along the exact veranda pitch so the slates cleanly overhang the wooden fascia (~9-10 cm)
    // and all 3 slopes meet at watertight planar corner miters!
    const tExt = 1.07;
    const hw1 = hw0 + (verW / 2 - hw0) * tExt;
    const hd1 = hd0 + (verD / 2 - hd0) * tExt;
    const skirtYEave = skirtYTop - (skirtYTop - skirtYBot) * tExt;
    const zSkirtEnd = zEnd - 0.08; // overhang cleanly past the -Z wooden end-rafters

    const verts = new Float32Array([
      // Front (+Z) — mitered at both front corners
      -hw1, skirtYEave, hd1,   hw1, skirtYEave, hd1,   hw0, skirtYTop, hd0,
      -hw1, skirtYEave, hd1,   hw0, skirtYTop, hd0,  -hw0, skirtYTop, hd0,
      // Right (+X) — mitered at front-right, overhanging -Z end rafter
       hw1, skirtYEave, hd1,   hw1, skirtYEave, zSkirtEnd,  hw0, skirtYTop, zSkirtEnd,
       hw1, skirtYEave, hd1,   hw0, skirtYTop, zSkirtEnd,   hw0, skirtYTop, hd0,
      // Left (-X) — overhanging -Z end rafter, mitered at front-left
      -hw1, skirtYEave, zSkirtEnd, -hw1, skirtYEave, hd1,  -hw0, skirtYTop, hd0,
      -hw1, skirtYEave, zSkirtEnd, -hw0, skirtYTop, hd0,   -hw0, skirtYTop, zSkirtEnd
    ]);

    const uvs = new Float32Array([
      0, 0, 1, 0, 0.82, 1,   0, 0, 0.82, 1, 0.18, 1,
      0, 0, 1, 0, 1.00, 1,   0, 0, 1.00, 1, 0.18, 1,
      0, 0, 1, 0, 0.82, 1,   0, 0, 0.82, 1, 0.00, 1
    ]);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();

    const skirtMatDouble = slateSkirtMat.clone();
    skirtMatDouble.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geo, skirtMatDouble);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    // Timber eaves fascia & soffit beams tucked cleanly underneath the overhanging slate drip edge on all 3 sides!
    const fasciaH = 0.13;
    const fasciaY = skirtYBot - 0.075; // top at skirtYBot - 0.01 (never pokes through slates!)
    const fFront = new THREE.Mesh(new THREE.BoxGeometry(verW + 0.04, fasciaH, 0.09), mats.woodDark);
    fFront.position.set(0, fasciaY, verD / 2 - 0.01);
    g.add(fFront);

    const sideFasciaLen = verD / 2 - zEnd + 0.02;
    const sideFasciaCz = (verD / 2 + zEnd) / 2;
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(0.09, fasciaH, sideFasciaLen), mats.woodDark);
    fRight.position.set(verW / 2 - 0.01, fasciaY, sideFasciaCz);
    g.add(fRight);
    const fLeft = fRight.clone();
    fLeft.position.x = -(verW / 2 - 0.01);
    g.add(fLeft);

    // Clean sloped end-bargeboard rafters tucked under the overhanging -Z slate verge!
    const projW = verW / 2 - hw0;
    const slopeLen = Math.hypot(projW, skirtYTop - skirtYBot);
    const slopeAng = Math.atan2(skirtYTop - skirtYBot, projW);
    for (const side of [-1, 1]) {
      const endRafter = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.02, 0.11, 0.08), mats.woodDark);
      endRafter.position.set(side * (hw0 + verW / 2) / 2, (skirtYBot + skirtYTop) / 2 - 0.068, zEnd);
      endRafter.rotation.z = -side * slopeAng;
      g.add(endRafter);
    }

    return g;
  };
  root.add(buildVerandaSkirt());

  // Slender square timber veranda posts along the 3 awning sides (+Z long front, +X Arch side, -X opposite side — none across -Z back!)
  // Authentic layout:
  //   • Each short side (±X): 4 posts — 1 at each corner + 1 about 2 yards (1.84m) inward from each corner.
  //   • Long front side (+Z): 5 posts — shared front corner posts, 1 about 2 yards inward from each corner, and 1 centered in the middle.
  // Authentic two-tone finish matching archival close-up photo: pitch-tarred lower ~40% finishing in an arched top line
  // on each face, and crisp cream-white painted upper ~60% widening slightly into the square head under the eaves!
  const postX = verW / 2 - 0.14;
  const postZ = verD / 2 - 0.14;
  const postBackZ = zEnd + 0.12;
  const yardOff = 1.84; // ~2 yards inset from each corner post
  const postCoords = [
    // Long front side (+Z): 5 posts (corners, ~1 yd inset from each corner, and center post)
    [-postX, postZ],
    [-postX + yardOff, postZ],
    [0, postZ],
    [postX - yardOff, postZ],
    [postX, postZ],
    // Opposite short side (-X): remaining 3 of 4 posts (front corner already above)
    [-postX, postZ - yardOff],
    [-postX, postBackZ + yardOff],
    [-postX, postBackZ],
    // Arch-facing short side (+X): remaining 3 of 4 posts (front corner already above)
    [postX, postZ - yardOff],
    [postX, postBackZ + yardOff],
    [postX, postBackZ]
  ];
  {
    const pCv = document.createElement('canvas');
    pCv.width = 64;
    pCv.height = 512;
    const pctx = pCv.getContext('2d');
    // Upper ~60%: weathered cream-white painted timber
    pctx.fillStyle = '#ece6d8';
    pctx.fillRect(0, 0, 64, 512);
    // Subtle vertical paint & wood-grain streaks
    for (let x = 0; x < 64; x += 3) {
      pctx.fillStyle = (x % 6 === 0) ? 'rgba(90,82,70,0.06)' : 'rgba(255,253,248,0.08)';
      pctx.fillRect(x, 0, 2, 512);
    }
    // Lower ~39%: dark pitch-tarred timber finishing in the classic arched top crest on each face (exact photo match!)
    const splitY = Math.round(512 * 0.61); // 39% up from bottom
    pctx.fillStyle = '#24201c';
    pctx.beginPath();
    pctx.moveTo(0, 512);
    pctx.lineTo(0, splitY + 14);
    pctx.quadraticCurveTo(32, splitY - 18, 64, splitY + 14);
    pctx.lineTo(64, 512);
    pctx.closePath();
    pctx.fill();
    // Subtle tarred vertical brush sheen in lower section
    for (let x = 2; x < 64; x += 4) {
      pctx.fillStyle = 'rgba(255,250,240,0.035)';
      pctx.fillRect(x, splitY + 6, 1.5, 512 - splitY);
    }
    const postTex = new THREE.CanvasTexture(pCv);
    postTex.colorSpace = THREE.SRGBColorSpace;
    const postShaftMat = new THREE.MeshStandardMaterial({
      map: postTex,
      roughness: 0.72,
      metalness: 0.04
    });
    const postWhiteMat = new THREE.MeshStandardMaterial({ color: '#ece6d8', roughness: 0.76, metalness: 0.02 });
    const postTarMat = new THREE.MeshStandardMaterial({ color: '#24201c', roughness: 0.68, metalness: 0.06 });
    const postSideMats = [postShaftMat, postShaftMat, postWhiteMat, postTarMat, postShaftMat, postShaftMat];

    const postH = skirtYBot - 0.14;
    const shaftGeo = new THREE.BoxGeometry(0.122, postH, 0.122);
    const baseStopGeo = new THREE.BoxGeometry(0.136, 0.34, 0.136);
    const socketGeo = new THREE.BoxGeometry(0.19, 0.16, 0.19);
    const headGeo = new THREE.BoxGeometry(0.146, 0.20, 0.146);

    for (const [px, pz] of postCoords) {
      const col = new THREE.Mesh(shaftGeo, postSideMats);
      col.position.set(px, 0.14 + postH / 2, pz);
      col.castShadow = true;
      col.receiveShadow = true;
      root.add(col);

      // Squared pitch-tarred lower base stop & stone socket pad rooted solidly into the uneven cobbles
      const baseStop = new THREE.Mesh(baseStopGeo, postTarMat);
      baseStop.position.set(px, 0.15, pz);
      baseStop.castShadow = true;
      root.add(baseStop);

      const socket = new THREE.Mesh(socketGeo, mats.stone);
      socket.position.set(px, 0.095, pz);
      root.add(socket);

      // Slightly widened white-painted square capital head meeting the veranda eaves beam cleanly
      const head = new THREE.Mesh(headGeo, postWhiteMat);
      head.position.set(px, skirtYBot - 0.10, pz);
      head.castShadow = true;
      root.add(head);
    }
  }

  // 4. Upper Brick Chamber (1st Floor)
  const upperY = groundH + 0.14 + upperH / 2;
  const upperBox = createBrickBox(coreW, upperH, coreD, mats, 'brickFlemishMarket');
  upperBox.geometry.translate(0, upperY - pierY, 0); // carry the courses up from the piers
  layFlemishBond(upperBox, coreW, coreD, mats);
  upperBox.position.y = pierY;
  root.add(upperBox);

  // Projecting brick eaves cornice below main roof
  const eavesCornice = new THREE.Mesh(
    new THREE.BoxGeometry(coreW + 0.38, 0.16, coreD + 0.38),
    mats.whitePaint
  );
  eavesCornice.position.y = groundH + 0.14 + upperH;
  root.add(eavesCornice);

  // Authentic Upper Floor Windows / Louvred Shutters matching all 4 photos!
  // Front (+Z, facing South/Market Square in Photo 1): Dark timber louvred shutter window
  const louvreFront = createWindow({ w: 1.05, h: 1.38, style: 'louvre', mats });
  louvreFront.position.set(0, upperY + 0.08, coreD / 2 + 0.02);
  root.add(louvreFront);

  // Keep the fixing flush with the brickwork and aim the blade through
  // the centre of Duke Street between the two frontages at z = -28.42.
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.035, .29, .16), mats.ironDark);
  plate.position.set(coreW / 2 + .017, upperY, coreD / 2 - .10);
  root.add(plate);
  const fingerpost = createFingerBoard('THAME & OXFORD', mats);
  fingerpost.position.copy(plate.position);
  fingerpost.position.x += .055;
  fingerpost.position.z -= .055;
  const { x, z, rotY } = MARKET_HALL_LAYOUT;
  const mount = fingerpost.position.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  const dukeX = (3.67 + 11.73) / 2;
  fingerpost.rotation.y = Math.atan2(z + mount.z + 28.42, dukeX - x - mount.x) - rotY;
  root.add(fingerpost);

  // Back (-Z, opposite side to the clock): Small high window (~half size) tucked right at the top just below the eaves!
  const backWinH = 0.68;
  const backTopY = groundH + 0.14 + upperH - 0.12; // just below the eaves cornice underside (5.26m)
  const winBack = createWindow({ w: 0.74, h: backWinH, style: 'sash', lights: 2, mats, hasArchLintel: false });
  winBack.position.set(0, backTopY - backWinH / 2, -coreD / 2 - 0.02);
  winBack.rotation.y = Math.PI;
  root.add(winBack);

  // Left (-X, facing West in Photo 3 & 015.png): Crisp white-framed tall sash window!
  const sashWest = createWindow({ w: 1.02, h: 1.42, style: 'sash', mats });
  sashWest.position.set(-coreW / 2 - 0.02, upperY + 0.08, 0);
  sashWest.rotation.y = -Math.PI / 2;
  root.add(sashWest);

  // Right (+X, facing Brewery): Tall white-framed sash window (seen in 015.png)
  const sashEast = createWindow({ w: 0.88, h: 1.42, style: 'sash', mats });
  sashEast.position.set(coreW / 2 + 0.02, upperY + 0.08, 0);
  sashEast.rotation.y = Math.PI / 2;
  root.add(sashEast);

  // 5. Main Hipped Welsh Slate Roof (shallow Georgian hipped pitch — keeps ridge, clock & bell cupola low and authentic!)
  const roofBaseY = groundH + 0.14 + upperH + 0.06;
  const roofH = 1.35;
  const roofGeo = new THREE.CylinderGeometry(0.95, Math.hypot(coreW + 0.7, coreD + 0.7) * 0.5, roofH, 4);
  roofGeo.rotateY(Math.PI / 4);
  // Scale to rectangular aspect ratio
  roofGeo.scale((coreW + 0.72) / ((coreW + coreD) * 0.5 + 0.7), 1, (coreD + 0.72) / ((coreW + coreD) * 0.5 + 0.7));
  const hipRoofMat = mats.makeTiledMat(mats.sets.slateTile, 3.5, 1.7, 0.72, 0.008);
  const hipRoof = new THREE.Mesh(roofGeo, hipRoofMat);
  hipRoof.position.y = roofBaseY + roofH / 2;
  hipRoof.castShadow = true;
  hipRoof.receiveShadow = true;
  root.add(hipRoof);

  // 6. Iconic Square Clock & Open Bell Cupola!
  const cupolaY = roofBaseY + roofH - 0.12;
  const cupola = new THREE.Group();
  cupola.position.y = cupolaY;

  // Clock stage box (dark wood / lead clad)
  const clockBox = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.08, 1.38), mats.woodDark);
  clockBox.position.y = 0.54;
  cupola.add(clockBox);

  // Single Circular Clock Face on the Market Square (+Z) front face only (all other 3 faces remain plain dark wood/lead!)
  const clockGeo = new THREE.CircleGeometry(0.46, 24);
  const clockRimGeo = new THREE.TorusGeometry(0.46, 0.04, 8, 24);
  const face = new THREE.Mesh(clockGeo, mats.clockFace);
  face.position.set(0, 0.56, 0.70);
  cupola.add(face);

  const rim = new THREE.Mesh(clockRimGeo, mats.ironDark);
  rim.position.set(0, 0.56, 0.70);
  cupola.add(rim);

  // Live 3D Gilded Turret Clock Hands (continuously synced to current local time!)
  const handGoldMat = new THREE.MeshStandardMaterial({
    color: '#efd17a',
    emissive: new THREE.Color('#5a4212'),
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.78
  });

  const hourHandPivot = new THREE.Group();
  hourHandPivot.position.set(0, 0.56, 0.713);
  {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.275, 0.012), handGoldMat);
    shaft.position.y = 0.082; // extends from -0.055 (counterweight tail) to +0.22 (tip)
    hourHandPivot.add(shaft);
    const spade = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.068, 4), handGoldMat);
    spade.position.y = 0.235;
    spade.scale.set(1, 1, 0.35);
    hourHandPivot.add(spade);
  }
  cupola.add(hourHandPivot);

  const minuteHandPivot = new THREE.Group();
  minuteHandPivot.position.set(0, 0.56, 0.724);
  {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.405, 0.010), handGoldMat);
    shaft.position.y = 0.128; // extends from -0.075 (tail) to +0.33 (tip)
    minuteHandPivot.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.062, 4), handGoldMat);
    tip.position.y = 0.345;
    tip.scale.set(1, 1, 0.35);
    minuteHandPivot.add(tip);
  }
  cupola.add(minuteHandPivot);

  const clockCenterBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.024, 12), handGoldMat);
  clockCenterBoss.rotation.x = Math.PI / 2;
  clockCenterBoss.position.set(0, 0.56, 0.728);
  cupola.add(clockCenterBoss);

  const updateClock = () => {
    const now = new Date();
    const secs = now.getSeconds() + now.getMilliseconds() / 1000;
    const mins = now.getMinutes() + secs / 60;
    const hrs = (now.getHours() % 12) + mins / 60;
    // Clockwise around +Z facing Market Square is negative rotation.z
    minuteHandPivot.rotation.z = -(mins / 60) * Math.PI * 2;
    hourHandPivot.rotation.z = -(hrs / 12) * Math.PI * 2;
  };
  updateClock();

  // Moulded cornice ledge between clock box and open belfry
  const cShelf = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 1.62), mats.whitePaint);
  cShelf.position.y = 1.12;
  cupola.add(cShelf);

  // Open 4-post Belfry stage (dark weathered timber matching archival Market Square panorama!)
  const belfryH = 0.96;
  const bp = 0.50;
  for (const [bx, bz] of [[-bp, -bp], [bp, -bp], [-bp, bp], [bp, bp]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, belfryH, 0.14), mats.woodDark);
    post.position.set(bx, 1.18 + belfryH / 2, bz);
    cupola.add(post);
  }
  const bTop = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 1.26), mats.woodDark);
  bTop.position.y = 1.18 + belfryH;
  cupola.add(bTop);

  // Hanging Bronze Market Bell visible inside open belfry!
  const bellGroup = new THREE.Group();
  bellGroup.position.set(0, 1.18 + belfryH - 0.14, 0);
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.12), mats.woodDark);
  bellGroup.add(yoke);
  const bellCrown = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.bronzeBell);
  bellCrown.position.y = -0.16;
  bellGroup.add(bellCrown);
  const bellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.30, 0.38, 14), mats.bronzeBell);
  bellBody.position.y = -0.35;
  bellGroup.add(bellBody);
  const bellLip = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 8, 16), mats.bronzeBell);
  bellLip.rotation.x = Math.PI / 2;
  bellLip.position.y = -0.54;
  bellGroup.add(bellLip);
  cupola.add(bellGroup);

  // Pyramidal cupola cap & authentic Princes Risborough Market House Weather Vane (exact archival photo!)
  const capRoof = new THREE.Mesh(new THREE.ConeGeometry(0.98, 0.68, 4), mats.slateRoof);
  capRoof.rotation.y = Math.PI / 4;
  capRoof.position.y = 1.18 + belfryH + 0.40;
  cupola.add(capRoof);

  // Weather Vane assembly mounted cleanly on the pyramidal cap apex (y = 2.88m local in cupola)
  const apexY = 1.18 + belfryH + 0.74;
  const vaneGroup = new THREE.Group();
  vaneGroup.position.set(0, apexY, 0);

  // Turned pedestal collar & lower bronze/iron orb right atop the pyramidal roof peak
  const baseSocket = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.10, 10), mats.ironDark);
  baseSocket.position.y = 0.03;
  vaneGroup.add(baseSocket);

  const lowerOrb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), mats.bronzeBell);
  lowerOrb.scale.set(1, 1.08, 1);
  lowerOrb.position.y = 0.145;
  vaneGroup.add(lowerOrb);

  // Tall slender vertical wrought-iron spindle rod + crowning upper orb finial
  const spindleH = 1.38;
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.026, spindleH, 8), mats.ironDark);
  spindle.position.y = spindleH / 2 + 0.04;
  vaneGroup.add(spindle);

  const topOrb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), mats.bronzeBell);
  topOrb.position.y = spindleH + 0.07;
  vaneGroup.add(topOrb);

  // Helper: build crisp 3D wrought-iron cardinal letter ('N', 'S', 'E', 'W') from slim metal strokes
  const makeCardinalLetter = (ch) => {
    const lg = new THREE.Group();
    const hL = 0.14, wL = 0.10, t = 0.018, dL = 0.018;
    const bar = (x, y, bw, bh, rz = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, dL), mats.ironDark);
      m.position.set(x, y, 0);
      m.rotation.z = rz;
      lg.add(m);
    };
    if (ch === 'N') {
      bar(-wL / 2, 0, t, hL);
      bar(wL / 2, 0, t, hL);
      bar(0, 0, t, Math.hypot(wL, hL) - 0.01, Math.atan2(wL, hL));
    } else if (ch === 'E') {
      bar(-wL / 2, 0, t, hL);
      bar(0, hL / 2 - t / 2, wL, t);
      bar(-0.01, 0, wL * 0.82, t);
      bar(0, -hL / 2 + t / 2, wL, t);
    } else if (ch === 'S') {
      bar(0, hL / 2 - t / 2, wL, t);
      bar(-wL / 2 + t / 2, hL / 4, t, hL / 2);
      bar(0, 0, wL, t);
      bar(wL / 2 - t / 2, -hL / 4, t, hL / 2);
      bar(0, -hL / 2 + t / 2, wL, t);
    } else if (ch === 'W') {
      const ww = 0.13;
      bar(-ww / 2, 0, t, hL, 0.14);
      bar(-ww * 0.17, -0.01, t, hL * 0.85, -0.18);
      bar(ww * 0.17, -0.01, t, hL * 0.85, 0.18);
      bar(ww / 2, 0, t, hL, -0.14);
    }
    return lg;
  };

  // Fixed Cardinal Compass Cross-Arms aligned to TRUE WORLD COMPASS NORTH (-Z world)!
  const cardinalY = 1.04;
  const armHalf = 0.43;
  const cardinalCross = new THREE.Group();
  cardinalCross.position.y = cardinalY;
  cardinalCross.rotation.y = -MARKET_HALL_LAYOUT.rotY; // counter-rotate Market House angle so N points true North!

  const armNS = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, armHalf * 2, 6), mats.ironDark);
  armNS.rotation.x = Math.PI / 2;
  cardinalCross.add(armNS);
  const armEW = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, armHalf * 2, 6), mats.ironDark);
  armEW.rotation.z = Math.PI / 2;
  cardinalCross.add(armEW);
  const crossCollar = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), mats.ironDark);
  cardinalCross.add(crossCollar);

  // Place N (-Z), S (+Z), E (+X), W (-X) facing cleanly outward from each compass arm
  const nL = makeCardinalLetter('N');
  nL.position.set(0, 0, -armHalf - 0.04);
  nL.rotation.y = Math.PI / 2;
  cardinalCross.add(nL);

  const sL = makeCardinalLetter('S');
  sL.position.set(0, 0, armHalf + 0.04);
  sL.rotation.y = Math.PI / 2;
  cardinalCross.add(sL);

  const eL = makeCardinalLetter('E');
  eL.position.set(armHalf + 0.04, 0, 0);
  cardinalCross.add(eL);

  const wL = makeCardinalLetter('W');
  wL.position.set(-armHalf - 0.04, 0, 0);
  cardinalCross.add(wL);
  vaneGroup.add(cardinalCross);

  // Rotating Wind Vane Pointer Arrow & Ornate Notched Swallowtail Pennant Fin (exact archival silhouette!)
  const vanePivot = new THREE.Group();
  vanePivot.position.y = cardinalY + 0.12;
  const vaneBaseYaw = 0.28; // prevailing SW/W Chiltern breeze alignment matching archival photo!
  vanePivot.rotation.y = vaneBaseYaw;

  const vaneBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.92, 6), mats.ironDark);
  vaneBar.rotation.z = Math.PI / 2;
  vanePivot.add(vaneBar);
  const vaneHub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.05, 8), mats.bronzeBell);
  vanePivot.add(vaneHub);

  // Tapered wrought-iron arrowhead on windward (-X) tip
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-0.56, 0);
  arrowShape.lineTo(-0.34, 0.075);
  arrowShape.lineTo(-0.39, 0);
  arrowShape.lineTo(-0.34, -0.075);
  arrowShape.closePath();
  const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, { depth: 0.016, bevelEnabled: false });
  arrowGeo.translate(0, 0, -0.008);
  vanePivot.add(new THREE.Mesh(arrowGeo, mats.ironDark));

  // Decorative notched swallowtail pennant fin on leeward (+X) tail (matches bold double-notched banner in photo!)
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0.16, 0);
  tailShape.lineTo(0.24, 0.115);
  tailShape.lineTo(0.48, 0.105);
  tailShape.lineTo(0.41, 0.035);
  tailShape.lineTo(0.47, 0);
  tailShape.lineTo(0.41, -0.035);
  tailShape.lineTo(0.48, -0.105);
  tailShape.lineTo(0.24, -0.115);
  tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.016, bevelEnabled: false });
  tailGeo.translate(0, 0, -0.008);
  vanePivot.add(new THREE.Mesh(tailGeo, mats.ironDark));
  vaneGroup.add(vanePivot);

  cupola.add(vaneGroup);
  root.add(cupola);

  // 7. Prominent Wrought-Iron Bracket Gas Street Lamp with twin diagonal stay-rods above the central louvre shutter (exact J.W. 1908 drawing!)
  const bracketLamp = createGasLamp(mats, { isWallBracket: true });
  bracketLamp.group.position.set(0, upperY + 0.96, coreD / 2 + 0.28);
  bracketLamp.group.rotation.y = 0;
  root.add(bracketLamp.group);

  // Diagonal wrought-iron stay-rods & central brace supporting the cantilevered Market House lamp bracket
  for (const sx of [-1.25, 1.25]) {
    const p0 = new THREE.Vector3(sx, upperY + 0.65, coreD / 2 + 0.04);
    const p1 = new THREE.Vector3(0, upperY + 1.05, coreD / 2 + 0.78);
    const stayLen = p0.distanceTo(p1);
    const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, stayLen, 6), mats.ironDark);
    stay.position.copy(p0).add(p1).multiplyScalar(0.5);
    stay.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    root.add(stay);
  }
  {
    const p0 = new THREE.Vector3(0, upperY - 0.65, coreD / 2 + 0.04);
    const p1 = new THREE.Vector3(0, upperY + 0.92, coreD / 2 + 0.78);
    const braceLen = p0.distanceTo(p1);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, braceLen, 6), mats.ironDark);
    brace.position.copy(p0).add(p1).multiplyScalar(0.5);
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    root.add(brace);
  }

  for (const pivot of [hourHandPivot, minuteHandPivot, vanePivot]) pivot.userData.animated = true;
  setShadow(root, true, true);

  return {
    group: root,
    lights: [bracketLamp.light],
    update: (elapsed = 0) => {
      updateClock();
      // Gentle Chiltern morning breeze sway on the swiveling cupola weather vane
      vanePivot.rotation.y = vaneBaseYaw + Math.sin(elapsed * 0.35) * 0.14 + Math.sin(elapsed * 0.82) * 0.05;
    },
    registerColliders: () => {
      root.updateWorldMatrix(true, true);
      root.traverse((child) => {
        if (child.userData && child.userData.isCollider) {
          colliders.addFromObject(child, 0.02, 'MarketHallPier');
        }
      });
    }
  };
}
