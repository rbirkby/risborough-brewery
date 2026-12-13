// Shared Princes Risborough Historic Map Layout
// Derived directly from the Princes Risborough 25-inch OS Map (1024 x 446 px crop).
//
// Scale verification (0.255 m/px):
//   - Market House (Ref 509): 36.9 x 31.8 px -> 9.4 m x 8.1 m (exact match to veranda footprint)
//   - Lion Brewery Archway span: 29.0 px -> 7.4 m (exact match between Brewery House & Cottages)
//   - Brewery Plot (Ref 441) Market Sq to Back Lane: 305 px -> 77.8 m (exact match to 1914 survey)
//
// World coordinate system (Three.js):
//   +X = East, -X = West, -Z = North, +Z = South
//   Origin (0, 0) corresponds to map pixel (450, 262) in Market Square beside Market House.

export const MAP_WIDTH_PX = 1024;
export const MAP_HEIGHT_PX = 446;
export const MAP_SCALE = 0.255; // meters per map pixel
export const MAP_ORIGIN_X = 450;
export const MAP_ORIGIN_Y = 262;

export function mapToWorld(px, py) {
  return {
    x: (px - MAP_ORIGIN_X) * MAP_SCALE,
    z: (py - MAP_ORIGIN_Y) * MAP_SCALE
  };
}

export function worldToMapPx(wx, wz) {
  return {
    px: MAP_ORIGIN_X + wx / MAP_SCALE,
    py: MAP_ORIGIN_Y + wz / MAP_SCALE
  };
}

// Modern OpenStreetMap Market Square survey (716 x 728 px, true North up, 0.096 m/px)
// Anchored to Market House center (-2.04, 0.255) so all Market Square buildings match exact modern sizes & positions
// while preserving the untouched 1899 Lion Brewery & Duke Street East frontage on the right.
export const OSM_SCALE = 0.096;
export function osmToWorld(ox, oy) {
  return {
    x: -2.04 + (ox - 525.0) * OSM_SCALE,
    z: 0.255 + (oy - 318.25) * OSM_SCALE
  };
}

// Primary Hero Landmarks
export const MARKET_HALL_LAYOUT = {
  ...osmToWorld(525.0, 318.25),
  rotY: 0.434,
  verW: 11.64,
  verD: 9.88
};

// Main Brewery site (Lion Arch, Manager's Residence, Flower Garden, Brewery ranges & linked Stables/Dray Yard)
// rotated -20° on plan (+20° Three.js rotY: 0.220 -> 0.5691) and shifted north (-2.05m Z) so Lion Arch connects flush to Brewery Cottages' left wall!
export const BREWERY_LAYOUT = {
  x: 19.521,
  z: -6.658,
  rotY: 0.5691
};

// Local transform of the Lion Brewery Archway inside breweryRoot:
// rotated -10.22° so its front face aligns 100% collinear & flush with the front of Brewery Cottages (fcFL [17.894, -2.148]),
// its south pier lies flush along the Brewery Cottages' left wall, and its north pier meets the curved garden wall seamlessly!
export const LION_ARCH_LOCAL = {
  lx: -2.672,
  lz: -0.633,
  rotY: -0.1783
};

// Helper: convert breweryRoot-local (lx, lz) to world (x, z)
export function breweryLocalToWorld(lx, lz) {
  const c = Math.cos(BREWERY_LAYOUT.rotY);
  const s = Math.sin(BREWERY_LAYOUT.rotY);
  return {
    x: BREWERY_LAYOUT.x + lx * c + lz * s,
    z: BREWERY_LAYOUT.z - lx * s + lz * c
  };
}

// Helper: convert world (wx, wz) to breweryRoot-local (lx, lz)
export function worldToBreweryLocal(wx, wz) {
  const dx = wx - BREWERY_LAYOUT.x;
  const dz = wz - BREWERY_LAYOUT.z;
  const c = Math.cos(BREWERY_LAYOUT.rotY);
  const s = Math.sin(BREWERY_LAYOUT.rotY);
  return {
    lx: dx * c - dz * s,
    lz: dx * s + dz * c
  };
}

// Exact 1899 Peyer & Miles Auction Survey Plan (media_1796285906895_22c12cc8.jpg, 1024x447 px)
// Scale verified against Sale Catalogue particulars: 0.4545 ft/px = 0.1385 m/px
// Every building polygon below is digitized directly from the surveyor's original ink lines!
export const PLAN_1899_SCALE = 0.1385;

// Transform Lot One 1899 Survey Plan pixel (px, py) -> breweryRoot local (lx, lz) meters
// Archway center (999, 235) -> (0, 0); +lx runs ENE down yard to Back Lane, -lz runs NNW, +lz runs SSE
export function plan1899ToBreweryLocal(px, py) {
  const rx = (999 - px) * PLAN_1899_SCALE;
  const rz = (235 - py) * PLAN_1899_SCALE;
  const skew = 0.028; // removes subtle paper-scan rotation so yard axis aligns cleanly to OS map
  const c = Math.cos(skew);
  const s = Math.sin(skew);
  return [rx * c - rz * s, rx * s + rz * c];
}

// Transform Lot Two 1899 Survey Plan pixel (px, py) -> stablesRoot local (nx, nz) meters
// Uses the EXACT same scale (0.1385 m/px) & skew (0.028 rad) as Lot One so Back Lane & Lot Two align 1:1 with the 1899 Plan!
export function plan1899ToStablesLocal(px, py) {
  const rx = (414 - px) * PLAN_1899_SCALE;
  const rz = (344 - py) * PLAN_1899_SCALE;
  const skew = 0.028;
  const c = Math.cos(skew);
  const s = Math.sin(skew);
  return [rx * c - rz * s, rx * s + rz * c];
}

const mapPoly1 = (pxPts) => pxPts.map(([px, py]) => plan1899ToBreweryLocal(px, py));
const mapPoly2 = (pxPts) => pxPts.map(([px, py]) => plan1899ToStablesLocal(px, py));

export function polyCentroid(pts) {
  let cx = 0;
  let cz = 0;
  for (const [x, z] of pts) {
    cx += x;
    cz += z;
  }
  return [cx / pts.length, cz / pts.length];
}

// Exact Lot One polygons in breweryRoot local meters (1899 Peyer & Miles Survey Plan source of truth!)
export const BREWERY_PLAN_POLYS = {
  // Rotated Manager's Residence (tilted +12.5° parallel to Market Place frontage!) + Rear Kitchen Wing
  residence:     { h: 8.40, pts: mapPoly1([[951, 269], [1012, 281], [998, 346], [936, 333]]) },
  residenceWing: { h: 4.65, pts: mapPoly1([[907, 299], [944, 299], [936, 333], [907, 331]]) },

  // Walled Flower Garden on the yard side of the NW rear range (extending flush to the curved garden wall & rotated Lion Arch north pier!)
  garden: {
    h: 1.65,
    pts: [
      ...mapPoly1([[791, 289], [792, 270], [848, 257], [866, 257], [886, 260], [907, 260]]),
      [-1.787, -3.573], [-2.220, -4.160], [-2.180, -5.360], [-1.621, -6.419],
      ...mapPoly1([[951, 269], [944, 299], [907, 299], [868, 293], [840, 290]])
    ],
    // Exact yard-facing brick boundary wall segments (from Wine/Spirit corner straight into the back of the rotated Lion Arch north pier)
    yardWallPts: [
      ...mapPoly1([[791, 289], [792, 270], [848, 257], [866, 257], [886, 260], [907, 260]]),
      [-1.787, -3.573]
    ]
  },

  // North-West Range behind Garden -> Wine & Spirit Stores -> Chamfered Office -> Tapered 75ft Beer/Bottling Stores
  bottlingRearW: { h: 3.65, pts: mapPoly1([[868, 293], [907, 299], [907, 331], [868, 323]]) },
  bottlingRearM: { h: 3.65, pts: mapPoly1([[840, 290], [868, 293], [868, 323], [840, 319]]) },
  bottlingRearE: { h: 3.65, pts: mapPoly1([[813, 290], [840, 290], [840, 319], [813, 318]]) },
  wineStore:     { h: 3.35, pts: mapPoly1([[735, 289], [813, 290], [813, 318], [735, 316]]) },
  spiritLoft:    { h: 4.88, pts: mapPoly1([[651, 288], [735, 289], [735, 316], [651, 314]]) },
  office:        { h: 4.88, pts: mapPoly1([[621, 276], [645, 278], [651, 288], [651, 314], [621, 313]]) },
  beerStore:     { h: 6.10, pts: mapPoly1([[456, 264], [621, 276], [621, 313], [456, 306]]) },

  // South-East Production Range — exact trapezoidal footprints widening steadily toward Market Place!
  caskWashing:   { h: 3.05, pts: mapPoly1([[795, 183], [829, 180], [826, 216], [795, 216]]) },
  boilerShed:    { h: 4.95, pts: mapPoly1([[698, 191], [795, 183], [795, 216], [698, 217]]) },
  copperRoom:    { h: 4.65, pts: mapPoly1([[698, 217], [744, 217], [743, 224], [740, 231], [735, 237], [728, 240], [720, 241], [698, 241]]) },
  brewhouse:     { h: 10.6, pts: mapPoly1([[655, 194], [698, 191], [698, 241], [654, 241]]) },
  engineRoom:    { h: 8.32, pts: mapPoly1([[623, 196], [655, 194], [654, 241], [622, 242]]) },
  mashTun:       { h: 8.20, pts: mapPoly1([[548, 200], [623, 196], [622, 242], [548, 242]]) },
  fermenting:    { h: 5.49, pts: mapPoly1([[456, 204], [548, 200], [548, 242], [456, 238]]) },
  tunWingL:      { h: 5.18, pts: mapPoly1([[454, 184], [482, 184], [482, 203], [456, 204]]) }
};

// ---------------------------------------------------------------------------
// Site adjustment (keep Lion Arch local pose fixed):
// 1) Rotate Manager's Residence −8° about its NW corner (opposite to the earlier
//    wrong-way +8°; from that state this is a −16° correction).
// 2) Translate the main yard ranges (incl. kitchen) so the kitchen meets that
//    north wall again.
// ---------------------------------------------------------------------------
export const BREWERY_YARD_SHIFT = { x: 0, z: 0 };
(function adjustResidenceAndYard() {
  const P = BREWERY_PLAN_POLYS;
  // −8° from survey original (= −16° from the previous incorrect +8° pose)
  const ang = (-8 * Math.PI) / 180;
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const pivot = P.residence.pts[2]; // NW corner of residence
  const rotAbout = (pts) => pts.map(([x, z]) => {
    const dx = x - pivot[0];
    const dz = z - pivot[1];
    return [pivot[0] + dx * c + dz * s, pivot[1] - dx * s + dz * c];
  });

  const wingAttach = P.residenceWing.pts[2];
  P.residence.pts = rotAbout(P.residence.pts);
  const newNE = P.residence.pts[3]; // east end of north wall after rotation

  // Shift yard buildings so kitchen attachment lands on the residence north-wall end
  const sx = newNE[0] - wingAttach[0];
  const sz = newNE[1] - wingAttach[1];
  BREWERY_YARD_SHIFT.x = sx;
  BREWERY_YARD_SHIFT.z = sz;
  const xlat = (pts) => pts.map(([x, z]) => [x + sx, z + sz]);

  const yardKeys = [
    'residenceWing',
    'bottlingRearW', 'bottlingRearM', 'bottlingRearE',
    'wineStore', 'spiritLoft', 'office', 'beerStore',
    'caskWashing', 'boilerShed', 'copperRoom', 'brewhouse',
    'engineRoom', 'mashTun', 'fermenting', 'tunWingL'
  ];
  for (const k of yardKeys) P[k].pts = xlat(P[k].pts);

  // Garden polygon: shift yard-side vertices; keep Lion Arch abutment verts fixed;
  // snap the residence-SW link vertex to the rotated house corner.
  // Layout: [0..5 yard wall][6..8 arch abutment][9 residence SW][10..14 rear range]
  const gPts = P.garden.pts;
  for (const i of [0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 14]) {
    gPts[i] = [gPts[i][0] + sx, gPts[i][1] + sz];
  }
  gPts[9] = [P.residence.pts[1][0], P.residence.pts[1][1]];

  const wPts = P.garden.yardWallPts;
  for (let i = 0; i < wPts.length - 1; i++) {
    wPts[i] = [wPts[i][0] + sx, wPts[i][1] + sz];
  }

  // Extend Manager's Residence kitchen wing (residenceWing) west edges (pts[1], pts[2])
  // cleanly into the Manager's Residence rear (+X) brick wall so there is zero gap
  // between the two buildings after the −8° residence rotation.
  {
    const rp = P.residence.pts;
    const [cx, cz] = polyCentroid(rp);
    const rdx = rp[0][0] - rp[1][0];
    const rdz = rp[0][1] - rp[1][1];
    const rw = Math.hypot(rdx, rdz);
    const rd = Math.hypot(rp[1][0] - rp[2][0], rp[1][1] - rp[2][1]);
    const rRotY = Math.atan2(-rdz, rdx);
    const rc = Math.cos(rRotY);
    const rs = Math.sin(rRotY);

    const toBh = ([x, z]) => {
      const ux = x - cx;
      const uz = z - cz;
      return [ux * rc - uz * rs, ux * rs + uz * rc];
    };
    const fromBh = ([bx, bz]) => [
      cx + bx * rc + bz * rs,
      cz - bx * rs + bz * rc
    ];

    const targetBx = rw / 2 - 0.20; // embed 20 cm inside Manager's Residence rear wall
    const extendEdgeToBx = (pStart, pEnd, minBz = -Infinity) => {
      const a = toBh(pStart);
      const b = toBh(pEnd);
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const t = Math.abs(dx) > 1e-6 ? (targetBx - a[0]) / dx : 1;
      const bz = Math.max(minBz, a[1] + dz * t);
      return fromBh([targetBx, bz]);
    };

    const wp = P.residenceWing.pts;
    wp[1] = extendEdgeToBx(wp[0], wp[1]);
    wp[2] = extendEdgeToBx(wp[3], wp[2], -rd / 2 + 0.14);

    // Keep the Flower Garden lawn flush against the Manager's Residence SE corner
    // and the newly joined kitchen-wing corner (zero gap between lawn & buildings).
    gPts[10] = fromBh([rw / 2, rd / 2]);
    gPts[11] = [wp[1][0], wp[1][1]];
  }
})();

// Exact Brewery North-West Range bounding reference (retained for compatibility)
export const BREWERY_NW_BLOCKS = {
  residence:   { xStart: 0.0,   xEnd: 9.4,   zStart: -11.9, zEnd: -3.7,  h: 8.4  },
  garden:      { xStart: 9.4,   xEnd: 16.4,  zStart: -8.2,  zEnd: -1.8,  h: 1.65 },
  bottlingH:   { xStart: 16.4,  xEnd: 27.6,  zStart: -8.2,  zEnd: -3.6,  h: 3.65 },
  wineStore:   { xStart: 27.6,  xEnd: 39.0,  zStart: -7.8,  zEnd: -4.14, h: 3.35 },
  spiritLoft:  { xStart: 39.0,  xEnd: 49.55, zStart: -7.8,  zEnd: -4.14, h: 4.88 },
  officeL:     { xStart: 49.55, xEnd: 53.70, zStart: -7.8,  zEnd: -2.47, h: 4.88 },
  beerStoreM:  { xStart: 53.70, xEnd: 76.56, zStart: -7.8,  zEnd: -2.47, h: 6.10 }
};

// Legacy SE-range local reference (retained for compatibility)
export const BREWERY_SE_LOCAL = {
  lx: 24.4,
  lz: 3.4,
  rotOffset: 0.038
};

export const BREWERY_SE_BLOCKS = {
  caskWashing:  { xStart: 0.0,   xEnd: 4.85,  zStart: 3.05, zEnd: 8.20, h: 3.05 },
  boilerShed:   { xStart: 4.85,  xEnd: 18.05, zStart: 3.05, zEnd: 7.80, h: 3.05 },
  copperRoom:   { xStart: 12.0,  xEnd: 18.05, zStart: 0.0,  zEnd: 3.05, h: 4.65 },
  brewhouse:    { xStart: 18.05, xEnd: 24.00, zStart: 0.0,  zEnd: 6.90, h: 10.6 },
  engineRoom:   { xStart: 24.00, xEnd: 28.15, zStart: 0.0,  zEnd: 6.35, h: 8.23 },
  mashTun:      { xStart: 28.15, xEnd: 38.40, zStart: 0.0,  zEnd: 5.95, h: 8.23 },
  fermenting:   { xStart: 38.40, xEnd: 51.70, zStart: 0.0,  zEnd: 5.10, h: 5.49 },
  tunWingL:     { xStart: 47.80, xEnd: 51.70, zStart: 5.10, zEnd: 8.20, h: 5.18 }
};

// Helper: convert brewery SE-range local (sx, sz) to world (x, z)
export function brewerySeLocalToWorld(sx, sz) {
  const origin = breweryLocalToWorld(BREWERY_SE_LOCAL.lx, BREWERY_SE_LOCAL.lz);
  const rot = BREWERY_LAYOUT.rotY + BREWERY_SE_LOCAL.rotOffset;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return {
    x: origin.x + sx * c + sz * s,
    z: origin.z - sx * s + sz * c
  };
}

// Lot Two: Exact 1899 Peyer & Miles Survey Plan polygons across Back Lane (NE side)
export const STABLES_PLAN_POLYS = {
  stables:     { h: 5.49, pts: mapPoly2([[279, 343], [414, 344], [414, 394], [277, 392]]) },
  cartShed:    { h: 4.65, pts: mapPoly2([[250, 342], [279, 343], [277, 392], [248, 391]]) },
  storeRoom:   { h: 4.82, pts: mapPoly2([[199, 340], [250, 342], [248, 391], [195, 390]]) },
  mensRoom:    { h: 2.74, pts: mapPoly2([[400, 305], [414, 305], [414, 344], [405, 344], [400, 339]]) },
  sugarStore:  { h: 3.66, pts: mapPoly2([[200, 314], [241, 315], [241, 341], [199, 340]]) },
  coveredOpen: { h: 3.66, pts: mapPoly2([[201, 266], [242, 267], [241, 315], [200, 314]]) },
  coopersShop: { h: 3.66, pts: mapPoly2([[201, 242], [243, 243], [242, 267], [201, 266]]) },
  draySheds:   { h: 3.66, pts: mapPoly2([[203, 121], [244, 122], [243, 243], [201, 242]]) },
  shedRangeAll:{ h: 3.66, pts: mapPoly2([[203, 121], [244, 122], [241, 341], [199, 340]]) },
  yard: {
    pts: mapPoly2([
      [244, 122], [275, 119], [312, 120], [352, 127], [385, 137], [412, 148],
      [414, 305], [400, 305], [400, 339], [405, 344], [241, 341]
    ]),
    curvedWallPts: mapPoly2([[244, 122], [275, 119], [312, 120], [352, 127], [385, 137], [412, 148]])
  },
  garden: {
    pts: mapPoly2([
      [57, 98], [215, 79], [407, 79], [412, 148], [385, 137], [352, 127],
      [312, 120], [275, 119], [244, 122], [203, 121], [202, 212], [55, 207]
    ])
  }
};

const _stablesAnchorBrew = plan1899ToBreweryLocal(414, 344);
export const STABLES_YARD_LAYOUT = {
  ...breweryLocalToWorld(_stablesAnchorBrew[0], _stablesAnchorBrew[1]),
  rotY: BREWERY_LAYOUT.rotY,
  stablesN:     { xStart: 0.0,   xEnd: 19.80, zStart: -6.71, zEnd: 0.0,   h: 5.49 },
  cartShed:     { xStart: 19.80, xEnd: 23.65, zStart: -6.71, zEnd: 0.0,   h: 4.65 },
  storeRoom:    { xStart: 23.65, xEnd: 29.15, zStart: -6.71, zEnd: 0.0,   h: 4.65 },
  harnessP:     { xStart: 0.0,   xEnd: 2.59,  zStart: 0.0,   zEnd: 4.57,  h: 2.74 },
  sugarStore:   { xStart: 23.65, xEnd: 29.15, zStart: 0.0,   zEnd: 3.75,  h: 3.66 },
  coveredOpen:  { xStart: 23.65, xEnd: 29.15, zStart: 3.75,  zEnd: 9.85,  h: 3.66 },
  coopersShop:  { xStart: 23.65, xEnd: 29.15, zStart: 9.85,  zEnd: 13.45, h: 3.66 },
  draySheds:    { xStart: 23.65, xEnd: 29.15, zStart: 13.45, zEnd: 30.65, h: 3.66 },
  shedsOFull:   { xStart: 23.65, xEnd: 29.15, zStart: 0.0,   zEnd: 30.65, h: 3.66 }
};

export function stablesLocalToWorld(nx, nz) {
  const c = Math.cos(STABLES_YARD_LAYOUT.rotY);
  const s = Math.sin(STABLES_YARD_LAYOUT.rotY);
  return {
    x: STABLES_YARD_LAYOUT.x + nx * c + nz * s,
    z: STABLES_YARD_LAYOUT.z - nx * s + nz * c
  };
}

// Malthouse (Plot 443) & Circular Malt Kiln
export const MALTHOUSE_LAYOUT = {
  ...mapToWorld(186, 290),
  rotY: -0.60,
  hallW: 15.0,
  hallL: 29.0,
  kilnWorld: mapToWorld(182.5, 208.5),
  kilnR: 4.5,
  wing: {
    ...mapToWorld(254, 242),
    rotY: -0.67,
    w: 15.0,
    d: 5.2
  }
};

// Exact OSM rear-wing polygons in world coordinates (matching modern Market Square plan behind main facades!)
export const OSM_MARKET_REAR_POLYS = {
  // Strutt & Parker rear brick wing extending NW behind Post Office (OSM 199258313 exact!)
  struttRear: {
    h: 5.4,
    brickType: 'brickWarm',
    roofSet: 'clayTile',
    pts: [[-7.961, -19.181], [-20.139, -35.835], [-28.420, -29.690], [-15.953, -12.814]]
  },
  // Stratfords ("The Gables") rear-left L-wing behind the twin-gabled front block (OSM 186237872 exact!)
  stratfordsRear: {
    h: 4.9,
    brickType: 'brickWarm',
    roofSet: 'clayTile',
    pts: [[-26.539, -3.909], [-21.407, -8.228], [-23.959, -11.244], [-29.082, -6.925]]
  },
  // The Old Vicarage stepped rear garden wings extending NW (OSM 186271356 exact!)
  oldVicarageRear1: {
    h: 5.5,
    brickType: 'brickBrewery',
    roofSet: 'slateTile',
    pts: [[-30.362, 11.351], [-23.378, 4.643], [-28.903, -1.103], [-35.885, 5.600]]
  },
  oldVicarageRear2: {
    h: 4.8,
    brickType: 'brickBrewery',
    roofSet: 'slateTile',
    pts: [[-35.885, 5.600], [-32.013, 1.880], [-36.047, -2.316], [-39.922, 1.402]]
  },
  // Radhuni (The Old Library) rear-west extension & rear-east link behind radhuniGable (OSM 186237881 exact!)
  radhuniWestRear: {
    h: 4.6,
    isRender: true,
    roofSet: 'clayTile',
    pts: [[-47.895, 14.864], [-48.728, 12.756], [-42.460, 10.229], [-41.572, 12.803]]
  },
  radhuniEastRear: {
    h: 5.2,
    isRender: true,
    roofSet: 'clayTile',
    pts: [[-33.540, 13.098], [-30.362, 11.351], [-34.661, 6.856], [-36.709, 8.738]]
  },
  // Duke Street rear wings (exact OSM 186237896, 311838149, 311838176!)
  dukeEastRear0: {
    h: 5.0,
    isRender: true,
    roofSet: 'clayTile',
    pts: [[17.381, -37.750], [20.001, -38.095], [18.898, -46.477], [16.271, -46.134]]
  },
  dukeWestRear2: {
    h: 5.0,
    brickType: 'brickWarm',
    roofSet: 'clayTile',
    pts: [[-4.589, -49.193], [-4.072, -47.334], [-17.511, -43.560], [-18.497, -47.078]]
  },
  dukeWestRear3: {
    h: 5.0,
    brickType: 'brickWarm',
    roofSet: 'clayTile',
    pts: [[-25.165, -60.247], [-23.476, -54.180], [-12.995, -57.097], [-15.946, -62.819]]
  },
  // South Market Square, Church Street South & High Street West exact OSM wings (signedAreaXZ < 0 for outward normals!)
  cesRearMid: {
    h: 5.0,
    brickType: 'brickBrewery',
    roofSet: 'clayTile',
    pts: [[-41.403, 36.591], [-45.074, 37.889], [-43.155, 43.294], [-39.488, 41.997]]
  },
  cesRearSouth: {
    h: 5.2,
    brickType: 'brickBrewery',
    roofSet: 'clayTile',
    pts: [[-39.488, 41.997], [-46.288, 44.402], [-44.404, 49.715], [-37.605, 47.310]]
  },
  townFarmRear: {
    h: 5.2,
    brickType: 'brickRed',
    roofSet: 'clayTile',
    pts: [[-28.599, 33.863], [-27.207, 38.861], [-21.904, 37.380], [-23.338, 32.226]]
  },
  whiteleafRearMid: {
    h: 5.5,
    isRender: true,
    roofSet: 'clayTile',
    pts: [[-16.753, 30.634], [-15.167, 39.373], [-9.174, 38.583], [-9.174, 30.911]]
  },
  whiteleafRearEast: {
    h: 5.3,
    isRender: true,
    roofSet: 'clayTile',
    pts: [[-9.174, 30.911], [-9.085, 44.226], [-4.506, 44.750], [-4.823, 31.091]]
  },
  jnpRearBay: {
    h: 5.0,
    brickType: 'brickBrewery',
    roofSet: 'slateTile',
    pts: [[4.734, 29.644], [4.045, 31.870], [7.003, 32.794], [7.713, 30.490]]
  },
  highStWestRear1: {
    h: 5.2,
    brickType: 'brickRed',
    roofSet: 'slateTile',
    pts: [[12.354, 39.072], [5.665, 45.707], [9.003, 49.069], [16.012, 42.138]]
  },
  highStWestRear2: {
    h: 5.2,
    brickType: 'brickRed',
    roofSet: 'slateTile',
    pts: [[16.012, 42.138], [9.003, 49.069], [13.533, 52.620], [20.244, 46.178]]
  },
  highStWestRear3: {
    h: 4.8,
    brickType: 'brickRed',
    roofSet: 'slateTile',
    pts: [[9.003, 49.069], [6.686, 51.128], [10.975, 55.091], [13.533, 52.620]]
  },
  // High Street East 3 buildings exact OSM rear wings (186237873, 186237885, 186237897 George & Dragon!)
  highStEast1RearMain: {
    h: 5.2,
    brickType: 'brickWarm',
    roofSet: 'slateTile',
    pts: [[29.487, 1.627], [38.168, 12.257], [41.269, 9.725], [32.593, -0.903]]
  },
  highStEast1RearSE: {
    h: 4.8,
    brickType: 'brickWarm',
    roofSet: 'slateTile',
    pts: [[38.587, 6.441], [41.269, 9.725], [43.488, 7.914], [40.805, 4.630]]
  },
  highStEast2RearSE: {
    h: 5.2,
    isRender: true,
    roofSet: 'clayTile',
    pts: [[39.186, 19.279], [42.368, 22.903], [44.060, 21.172], [40.964, 17.710]]
  },
  highStEast2RearNW: {
    h: 5.2,
    isRender: true,
    roofSet: 'clayTile',
    pts: [[34.990, 14.500], [37.909, 17.844], [40.854, 15.239], [38.130, 12.211]]
  },
  highStEast2RearLong: {
    h: 4.8,
    isRender: true,
    roofSet: 'clayTile',
    pts: [[38.130, 12.211], [40.854, 15.239], [50.376, 8.003], [47.922, 4.775]]
  },
  highStEast3RearNW: {
    h: 5.1,
    brickType: 'brickRed',
    roofSet: 'clayTile',
    pts: [[43.459, 21.722], [48.411, 27.172], [58.486, 17.999], [53.528, 12.556]]
  }
};

// Surrounding Market Square, Duke Street, High Street & Church End Buildings
// West, North-West & South Market Square buildings mapped 1:1 to exact modern OSM positions, sizes & angles;
// East side (Lion Brewery, frontCottages, High St East, Duke St East) preserved untouched for 1914 Brewery!
// Allow another 3.2 m bay for the second brick cottage in the Church Street
// photograph. Shift the centre along the frontage to keep the east gable fixed.
const libraryExtension = 3.2;
const libraryAngle = 0.3151;

// OSM corners ordered front left, rear left, rear right, front right.
// The two gables face slightly different directions across the alley.
function churchEndHouse(polyWorld) {
  const [[x, z], [bx, bz], [ox, oz], [rx, rz]] = polyWorld;
  return {
    polyWorld, x: (x + ox) / 2, z: (z + oz) / 2,
    rotY: Math.atan2(z - rz, rx - x),
    w: Math.hypot(rx - x, rz - z), d: Math.hypot(bx - x, bz - z)
  };
}

const timothyEast = churchEndHouse([ // OSM 576907970
  [-77.890, 39.696], [-88.143, 48.212], [-91.646, 43.993], [-81.393, 35.477]
]);
const churchEndTudor = churchEndHouse([ // OSM 576907969
  [-85.089, 37.614], [-89.985, 40.575], [-94.398, 33.284], [-89.502, 30.323]
]);
const vineOutline = [ // OSM 186237884, including the recessed entrance bay
  [-74.311, 40.063], [-59.678, 38.850], [-59.892, 36.278],
  [-58.782, 36.189], [-59.306, 29.888], [-75.042, 31.191]
];

// Stop the cobbles level with the rear of the shorter house.
const [shopX, shopZ] = timothyEast.polyWorld[3];
const [endX, endZ] = churchEndTudor.polyWorld[1];
const backX = -Math.sin(timothyEast.rotY), backZ = -Math.cos(timothyEast.rotY);
const alleyDepth = (endX - shopX) * backX + (endZ - shopZ) * backZ;
// Bring the forecourt up to the back edge of the Church Street kerb.
const forecourtCorner = [-86.89, 34.64];
export const CHURCH_END_ALLEY = [
  [shopX, shopZ], [shopX + backX * alleyDepth, shopZ + backZ * alleyDepth],
  [endX, endZ], churchEndTudor.polyWorld[0], forecourtCorner, [-81.35, 34.45]
];

// East's Yard — cobbled coal & garden-sundries yard to the left (SE) of Timothy East Ltd,
// between Vine House's west wall and Timothy East's flank, extending cleanly behind the iron yard gates!
export const EASTS_YARD = [
  [-81.35, 34.45],
  [-74.79, 34.29],
  vineOutline[0],
  [-78.50, 48.80],
  timothyEast.polyWorld[1],
  timothyEast.polyWorld[0],
  timothyEast.polyWorld[3]
];

export const SQUARE_BUILDINGS = {
  // NW Market Square frontage (Duke St corner SW to Church Street) — exact live OSM footprints & angles!
  bank: { x: -1.940, z: -20.594, rotY: 0.7665, w: 12.406, d: 6.440 },
  bankLink: { x: -10.305, z: -13.198, rotY: 0.7259, w: 10.198, d: 6.980 },
  tudor: { x: -19.173, z: -5.559, rotY: 0.6998, w: 13.395, d: 6.980 },
  ivy: { x: -23.322, z: 8.426, rotY: 0.7652, w: 14.207, d: 5.534 },
  radhuniGable: { x: -29.560, z: 14.751, rotY: 0.5544, w: 5.118, d: 6.934 },
  radhuniCott: {
    x: -38.902 - Math.cos(libraryAngle) * libraryExtension / 2,
    z: 16.955 + Math.sin(libraryAngle) * libraryExtension / 2,
    rotY: libraryAngle, w: 15.803 + libraryExtension, d: 9.550, extension: libraryExtension
  },
  timothyEast, churchEndTudor,
  churchEndGable: { polyWorld: vineOutline, x: -67.360, z: 35.018, rotY: 1.6530, w: 8.901, d: 14.683 },

  // East frontage of Market Square / High Street (frontCottages set back 2.2m from High St along 439A NW side wall, BR still touching 439A!)
  frontCottages: { x: 22.072, z: 1.063, rotY: -1.18, w: 9.12, d: 5.28 },
  highStEast: [
    // Building 1 (OSM 186237873): Silver-grey vitrified-header Georgian house with red-brick quoins/lintels, tripartite sashes, blue pedimented door & front steps!
    { x: 29.398, z: 10.559, rotY: -0.8860, w: 13.725, d: 11.436, h: 6.35, brickType: 'brickSilverGrey', hasAwning: false, isRender: false, label: '439A' },
    // Building 2 (OSM 186237885): Taller pale-cream 2.5-story Georgian terrace with twin dormers & canvas sun-awning
    { x: 35.722, z: 21.298, rotY: -0.8503, w: 11.183, d: 7.870, h: 5.95, brickType: 'brickWarm', hasAwning: true, isRender: true, label: '439B' },
    // Building 3 (OSM 186237897): The George & Dragon (74 High Street) — red-brick coaching inn with hanging sign & rear courtyard wing
    { x: 45.462, z: 30.959, rotY: -0.8325, w: 16.361, d: 9.471, h: 5.25, brickType: 'brickRed', hasAwning: true, isRender: false, label: '436' }
  ],

  // Duke Street West & East frontages heading NNW from Market Square (exact modern OSM footprints & angles!)
  dukeWest: [
    {
      x: -0.138, z: -31.703, rotY: 1.7601, w: 7.878, d: 6.236, h: 5.8, isRender: false, hasAwning: false,
      polyWorld: [[-1.906, -24.146], [-4.010, -35.423], [2.183, -36.158], [3.665, -28.421]]
    },
    { x: -1.659, z: -39.848, rotY: 1.7499, w: 8.631, d: 6.245, h: 5.4, isRender: true, hasAwning: false },
    { x: -6.582, z: -53.768, rotY: 1.8444, w: 9.874, d: 10.550, h: 5.6, isRender: false, hasAwning: false },
    { x: -9.742, z: -62.519, rotY: 1.8431, w: 8.668, d: 11.918, h: 5.5, isRender: true, hasAwning: false },
    { x: -11.725, z: -69.654, rotY: 1.8404, w: 6.110, d: 11.918, h: 5.6, isRender: false, hasAwning: false },
    { x: -10.609, z: -75.661, rotY: 1.8443, w: 4.902, d: 6.548, h: 5.2, isRender: false, hasAwning: false }
  ],
  dukeEast: [
    { x: 14.002, z: -38.464, rotY: -1.4398, w: 14.619, d: 6.503, h: 5.3, isRender: true, hasAwning: true },
    { x: 14.722, z: -51.175, rotY: -1.4398, w: 10.397, d: 11.253, h: 5.7, isRender: false, hasAwning: true },
    { x: 12.061, z: -64.435, rotY: -1.3508, w: 13.369, d: 10.431, h: 5.4, isRender: true, hasAwning: false },
    { x: 9.326, z: -77.495, rotY: -1.3518, w: 13.298, d: 10.079, h: 5.2, isRender: false, hasAwning: false }
  ],
  // Duke Street East shop/terrace (left of Manager's Residence) filling the trapezoidal gap to dukeEast[0]!
  dukeEastCottages: {
    x: 14.977, z: -25.346, rotY: -1.5719, w: 10.885, d: 6.50,
    polyWorld: [[18.181, -31.638], [18.181, -22.151], [11.721, -19.907], [11.733, -30.792]]
  },

  // Plot 451 range directly north of Brewery NW range
  plot451: { ...mapToWorld(606, 112), rotY: 0.455, w: 29.0, d: 6.2, h: 5.0, isRender: false, hasAwning: false },

  // South side of Market Square, High Street West & Church Street South (exact modern OSM footprints & angles!)
  southAndChurchEnd: [
    // South Market Square — Princes Original Fish & Chips (OSM 199258315)
    { x: -2.481, z: 27.156, rotY: 3.1017, w: 8.668, d: 8.023, h: 5.8, isRender: false, hasAwning: true, label: 'FishChips' },
    // South Market Square — The Whiteleaf Cross (OSM 199258316 exact flush front trapezoid + rear L-wings!)
    {
      x: -12.793, z: 27.474, rotY: -3.0206, w: 13.281, d: 7.45, h: 6.1, isRender: true, hasAwning: false, label: 'Whiteleaf',
      polyWorld: [[-18.111, 30.768], [-6.975, 30.991], [-6.651, 22.975], [-19.835, 24.578]]
    },
    // South Market Square — Town Farm (OSM 199258318 front block + T-stem rear wing!)
    { x: -25.003, z: 29.354, rotY: -2.8697, w: 12.521, d: 6.426, h: 5.6, isRender: false, hasAwning: false, label: 'TownFarm' },
    // Angled High Street West corner shop — 1 Market Sq / JNP (OSM 186237871 exact chamfered trapezoid + rear bay!)
    {
      x: 6.883, z: 27.611, rotY: 2.8507, w: 11.798, d: 5.424, h: 5.7, isRender: false, hasAwning: true, label: '544',
      polyWorld: [[1.831, 28.742], [9.065, 30.924], [13.312, 26.705], [2.010, 23.321]]
    },
    // Continuing High Street West stepped terrace (OSM 311833852 + 311833846 + 311833860 front range + deep rear wings!)
    { x: 16.904, z: 36.562, rotY: 2.3793, w: 18.811, d: 9.297, h: 5.85, isRender: true, hasAwning: true, label: '555' },
    // Church Street South — 2.5-story weathered red-brick corner house & timber yard gates (OSM 202206947 east corner block!)
    { x: -37.683, z: 34.146, rotY: -2.8016, w: 8.650, d: 9.186, h: 6.4, isRender: false, hasAwning: false, isChurchStBrickCorner: true, label: 'CE-S' },
    // Church Street South — continuing west cottage range flush with CE-S (OSM 202206947 west front range!)
    { x: -50.245, z: 36.718, rotY: -2.8016, w: 16.752, d: 5.657, h: 5.2, isRender: false, hasAwning: false, label: 'CE-S-West' }
  ]
};

// OS Map Road & Square Polygons (in map pixels, converted to world meters for 3D ground & minimap)
export const ROAD_POLYGONS_PX = {
  // Continuous road network: Market Square + Duke Street + High Street + Church End
  mainRoads: [
    // Duke Street West building line heading South (extended all the way past north end of Duke St to z = -98m!)
    [399, -122],
    [418, -48],
    [453, 87],
    [469, 164],
    [401, 228],
    [360, 265],
    [386, 285],
    [343, 327],
    [263, 354],
    [181, 358],
    [113, 359],
    [11, 362],
    // Church Street South curb heading East -> past Tudor Cottage, Timothy East, Vine House & CE-S-West -> South Market Square
    [11, 389],
    [91, 385],
    [109, 401],
    [157, 398],
    [158, 386],
    [217, 380],
    [218, 406],
    [246, 397],
    [320, 372],
    [370, 358],
    [457, 355],
    [502, 368],
    [588, 466],
    // Across High Street to East curb heading North -> Lion Arch -> Duke Street East building line (all the way to z = -98m!)
    [662, 422],
    [612, 354],
    [564, 282],
    [527, 220],
    [514, 192],
    [496, 141],
    [483, 44],
    [462, -63],
    [450, -122]
  ],
  // Back Lane — aligned 1:1 flush between Lot One (Beer Store & Fermenting/Tun) and Lot Two (Stables, Men's Room & Curved Yard Wall)!
  backLane: [
    [693, -30],
    [740, 42],
    [774, 86],
    [800, 125],
    [872, 228],
    [895, 213],
    [824, 109],
    [798, 70],
    [766, 25],
    [720, -47]
  ]
};

// Helper: generate a raised stone flagstone pavement flush along the front (+Z) face of any building!
function makeFrontPavement(b, depth = 2.0, frontOffset = 0.0, extraW = 0.8) {
  const nx = Math.sin(b.rotY);
  const nz = Math.cos(b.rotY);
  const dist = b.d / 2 + frontOffset + depth / 2;
  return {
    x: b.x + nx * dist,
    z: b.z + nz * dist,
    rotY: b.rotY,
    w: b.w + extraW,
    d: depth
  };
}

// Raised flagstone pavements running cleanly in front of EVERY building around Market Square, Duke St, High St & Church St!
export const SIDEWALKS = [
  // NW Market Square & Church Street North (Bank, Bank Link, Stratfords, The Old Vicarage, Radhuni gable & jettied cottages, Church End gable)
  makeFrontPavement(SQUARE_BUILDINGS.bank, 2.2, 0.0, 1.2),
  makeFrontPavement(SQUARE_BUILDINGS.bankLink, 2.2, 0.0, 1.2),
  makeFrontPavement(SQUARE_BUILDINGS.tudor, 2.5, 0.0, 1.2),
  makeFrontPavement(SQUARE_BUILDINGS.ivy, 1.95, 2.22, 1.6),
  makeFrontPavement(SQUARE_BUILDINGS.radhuniGable, 2.1, 0.0, 1.0),
  makeFrontPavement(SQUARE_BUILDINGS.radhuniCott, 2.1, 0.0, 1.0),
  // East side of Market Square & High Street East (Manager's Residence + curved wall, Front Cottages right of Lion Arch, High St East 439A/439B/436)
  { x: 12.215, z: -15.210, rotY: -1.2418, w: 12.4, d: 2.1 },
  makeFrontPavement(SQUARE_BUILDINGS.frontCottages, 4.20, 0.0, 0.9),
  ...SQUARE_BUILDINGS.highStEast.map((b) => makeFrontPavement(b, 3.90, 0.0, 0.8)),
  // Duke Street West & East frontages
  ...SQUARE_BUILDINGS.dukeWest.map((b) => makeFrontPavement(b, 1.85, 0.0, 0.8)),
  ...SQUARE_BUILDINGS.dukeEast.map((b) => makeFrontPavement(b, 1.85, 0.0, 0.8)),
  // South Market Square, High Street West & Church Street South
  ...SQUARE_BUILDINGS.southAndChurchEnd.map((b) =>
    makeFrontPavement(b, b.label && b.label.startsWith('CE-') ? 1.95 : (b.label === 'TownFarm' ? 2.60 : 4.30), 0.0, 0.9)
  )
];

// Continuous smoothly curved street-side pavement ribbons joining adjacent building frontages cleanly around corners!
// Each ribbon runs along the building-side back edge with the street/curb on the right-hand outward normal (+width).
export const PAVEMENT_RIBBONS = [
  {
    name: 'NW_MarketSq_to_DukeStW',
    width: 2.35,
    // Historically, the raised pavement ended at the Post Office (W. M. Harris, Stratfords, Old Vicarage & Church St North had no pavement!)
    pts: [
      [-11.80, -7.20],  // Post Office SW corner (pavement ends cleanly at the Post Office / W. M. Harris seam!)
      [-4.18, -13.97],  // Post Office / Commercial Hotel seam
      [4.76, -22.58],   // Commercial Hotel / Duke St West corner (sweeping corner curve!)
      [3.67, -28.42],   // Commercial Hotel / Duke Street West #1 seam
      [0.65, -44.65],   // Duke Street West #2 north end
      [-8.12, -78.91]   // Duke Street West north end
    ],
    radii: [3.0, 3.0, 2.8, 2.8]
  },
  {
    name: 'DukeStE_to_LionArchNorth',
    width: 2.10,
    pts: [
      [2.96, -82.89],   // Duke Street East north end (exact OSM 311838164)
      [8.47, -55.59],   // Duke Street East mid bend
      [11.73, -30.79],  // Duke Street East south end (exact OSM 186237896)
      [11.72, -19.91],  // Manager's Residence NW corner
      [14.70, -11.19],  // Manager's Residence SW corner
      [15.37, -8.29]    // Return onto the north pier face beyond the curved iron railing
    ],
    radii: [3.2, 2.8, 2.4, 1.8]
  },
  {
    name: 'LionArchSouth_to_HighStE',
    width: 4.00,
    // Building edge follows the Brewery Cottages facade (right of Lion Arch), then High Street East
    widths: [4.20, 4.15, 4.10, 3.90, 3.80, 3.80],
    pts: [
      [17.89, -2.15],   // Brewery Front Cottages FL (Lion Arch side)
      [21.37, 6.28],    // Brewery Front Cottages FR — pavement runs the full cottage frontage
      [20.63, 8.86],    // High St East #1 (439A) NW corner (clear promenade past the 4 front steps)
      [29.31, 19.49],   // 439A / 439B seam
      [36.45, 28.10],   // 439B / George & Dragon (436) seam
      [47.47, 40.20]    // George & Dragon (436) SE end (exact OSM 186237897)
    ],
    radii: [1.6, 4.8, 4.5, 4.5]
  },
  {
    name: 'HighStW_to_SouthSquare_to_TownFarm',
    width: 4.40,
    // Broad Square / High St West promenade tapering smoothly to Town Farm's west gatepost (curbs return cleanly for cart entrance!)
    widths: [3.60, 4.20, 4.60, 4.60, 4.30, 2.25],
    pts: [
      [26.92, 39.70],   // High Street West 555 SE end (exact OSM 311833860)
      [13.31, 26.71],   // High Street West 555 / 544 bend (exact OSM corner)
      [2.01, 23.32],    // Broad sweeping curve from High St West 544 into South Market Square!
      [-6.65, 22.98],   // Fish & Chips / Whiteleaf seam
      [-19.84, 24.58],  // Whiteleaf / Town Farm seam
      [-31.90, 27.94]   // Town Farm west corner (left gatepost of Town Farm cart entrance)
    ],
    radii: [8.0, 8.0, 8.0, 8.0],
    endReturn: 0.85,
    skipEndGutter: true
  },
  {
    name: 'ChurchStS_Cottages_to_VineHouse',
    width: 1.90,
    // Continuous cobbled pavement (~2.05m -> 1.65m along CE-S & CE-S-West) curving seamlessly into Vine House's wrap-around pavement!
    // Historically the raised pavement ends cleanly at the west end of Vine House (no pavement around Timothy East or Church End Tudor!)
    widths: [2.05, 2.00, 1.65, 1.15, 1.10],
    pts: [
      [-35.01, 28.26],  // CE-S east corner (right gatepost of Town Farm cart entrance)
      [-43.29, 31.26],  // CE-S / CE-S-West seam
      vineOutline[3],   // CE-S-West / Vine House inside corner (sweeps smoothly into Vine House!)
      vineOutline[4],   // Vine House NE corner
      vineOutline[5]    // Vine House NW corner (pavement ends cleanly before Timothy East!)
    ],
    radii: [4.0, 2.8, 1.35],
    startReturn: 0.85,
    skipStartGutter: true,
    insideCornerFills: [{ pt: vineOutline[3], radius: 3.15 }]
  }
];

// Green garden / paddock plots shown on the 1910s OS map (507, 508, 451 B.M. 358.2, High St 439/436/434)
export const GARDEN_POLYGONS_PX = [
  // Plot 507 long green garden strip NW of Tudor/Ivy houses
  {
    color: '#4f683c',
    pts: [[200, 32], [248, 0], [380, 194], [336, 232]]
  },
  // Plot 508 paddock behind Malthouse
  {
    color: '#5a6e42',
    pts: [[102, 128], [194, 42], [326, 234], [242, 236], [190, 186]]
  },
  // Plot 451 (B.M. 358.2) green yard/garden strip NW of Brewery M (Beer Store), flush to Back Lane SW curb
  {
    color: '#546b40',
    pts: [[645, 58], [754, 12], [772, 51], [662, 102]]
  },
  // High Street East burgage gardens (439, 436, 434, 432) meeting Back Lane SW curb cleanly
  {
    color: '#4e663a',
    pts: [[598, 258], [800, 111], [824, 163], [895, 225], [682, 420]]
  },
  // Meadow beyond Back Lane (SE of Lot Two Curved Yard Wall & Dray Sheds)
  {
    color: '#556c3e',
    pts: [[830, 119], [945, 86], [1055, 195], [935, 215], [845, 153]]
  }
];
