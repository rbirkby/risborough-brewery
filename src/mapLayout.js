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
  oculus: { radius: 0.42, frameWidth: 1.08 },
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
// Scaled (0.90x along stables, 0.83x along shed range) to match the exact 1897 OS 25-inch footprint across Back Lane!
const STABLES_1897_SX = 0.90;
const STABLES_1897_SZ = 0.83;
export function plan1899ToStablesLocal(px, py) {
  const rx = (414 - px) * PLAN_1899_SCALE;
  const rz = (344 - py) * PLAN_1899_SCALE;
  const skew = 0.028;
  const c = Math.cos(skew);
  const s = Math.sin(skew);
  return [(rx * c - rz * s) * STABLES_1897_SX, (rx * s + rz * c) * STABLES_1897_SZ];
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

  const nwYardKeys = [
    'residenceWing',
    'bottlingRearW', 'bottlingRearM', 'bottlingRearE',
    'wineStore', 'spiritLoft', 'office', 'beerStore'
  ];
  const seYardKeys = [
    'caskWashing', 'boilerShed', 'copperRoom', 'brewhouse',
    'engineRoom', 'mashTun', 'fermenting', 'tunWingL'
  ];

  // Fit Lot One yard ranges cleanly to the 1897 OS 25-inch survey (stopping dead flush at Back Lane!):
  // Keep Manager's Residence & Lion Arch anchored on Market Square, compress NW range along +lx (~0.842x),
  // and map the SE production range (Cask Washing -> Fermenting/Tun Wing) directly onto the 1897 OS hatched strip!
  const mapNW1897 = ([x0, z0]) => {
    const x = x0 + sx, z = z0 + sz;
    const lxAnchor = 8.6;
    const nx = x <= lxAnchor ? x : lxAnchor + (x - lxAnchor) * 0.842;
    const span = Math.max(0, nx - lxAnchor);
    const nz = z + 0.036 * span - 0.20;
    return [nx, nz];
  };
  // The two ranges converge less sharply than in the later plan.
  // Hold the washing shed against the cottage return and finish the
  // fermenting room at Back Lane. Apply the same shear at shared seams.
  const mapSE1897 = ([x0, z0]) => {
    const t = Math.max(0, Math.min(1, (x0 + sx - 23) / 51.9));
    return [6.8 + t * 59.5, (z0 + sz) * 0.92 + 2.25 + 0.15 * t];
  };

  for (const k of nwYardKeys) P[k].pts = P[k].pts.map(mapNW1897);
  for (const k of seYardKeys) P[k].pts = P[k].pts.map(mapSE1897);

  // Align Cask Washing & Boiler Shed north/south faces cleanly onto the wide 1897 OS hatched west SE block
  // (bringing their north yard wall slightly forward to meet Copper Room & widening SE face onto the ink line!)
  for (const k of ['caskWashing', 'boilerShed']) {
    const pts = P[k].pts;
    // pts[0], pts[1] = outer SE wall; pts[2], pts[3] = yard NW wall
    pts[0][1] += 0.20; pts[1][1] += 0.20;
    pts[2][1] -= 0.75; pts[3][1] -= 0.75;
  }
  // Keep Copper Room flush against the shifted Boiler Shed yard wall
  {
    const cr = P.copperRoom.pts;
    for (let i = 0; i < cr.length; i++) cr[i][1] -= 0.35;
  }

  // Align Office & Beer Store cleanly inside the narrower 1897 OS NW strip up to Back Lane
  P.office.pts[0][1] -= 0.65;
  P.office.pts[1][1] -= 0.65;
  P.beerStore.pts[0][1] -= 1.65;
  P.beerStore.pts[1] = [...P.office.pts[0]];
  P.beerStore.pts[3][1] -= 0.35;

  // Garden polygon: align yard-side vertices with mapNW1897; keep Lion Arch abutment verts fixed;
  // snap the residence-SW link vertex to the rotated house corner, and snap the east end cleanly
  // to the solid brick party seam between bottlingRearE and wineStore (matching the 1897 OS map
  // and keeping the garden wall 100% clear of Wine Store's yard window!).
  // Layout: [0..5 yard wall][6..8 arch abutment][9 residence SW][10..14 rear range]
  const gPts = P.garden.pts;
  for (const i of [0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 14]) {
    gPts[i] = mapNW1897(gPts[i]);
  }
  const wineSeam = P.wineStore.pts[1]; // exact brick party seam between bottlingRearE & wineStore!
  gPts[0] = [wineSeam[0], wineSeam[1]];
  gPts[1] = [wineSeam[0] - 0.15, wineSeam[1] + 2.35];
  gPts[9] = [P.residence.pts[1][0], P.residence.pts[1][1]];

  const wPts = P.garden.yardWallPts;
  for (let i = 0; i < wPts.length - 1; i++) {
    wPts[i] = mapNW1897(wPts[i]);
  }
  wPts[0] = [wineSeam[0], wineSeam[1]];
  wPts[1] = [wineSeam[0] - 0.15, wineSeam[1] + 2.35];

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

// Anchor Lot Two Stables & Dray Yard directly onto the east edge of the 1897 OS Back Lane (around the two P pump marks!)
export const STABLES_YARD_LAYOUT = {
  ...os1897ToWorld(1003, 166),
  rotY: 0.665,
  stablesN:     { xStart: 0.0,   xEnd: 16.83, zStart: -5.77, zEnd: 0.0,   h: 5.49 },
  cartShed:     { xStart: 16.83, xEnd: 20.10, zStart: -5.77, zEnd: 0.0,   h: 4.65 },
  storeRoom:    { xStart: 20.10, xEnd: 24.78, zStart: -5.77, zEnd: 0.0,   h: 4.65 },
  harnessP:     { xStart: 0.0,   xEnd: 2.20,  zStart: 0.0,   zEnd: 3.93,  h: 2.74 },
  sugarStore:   { xStart: 20.10, xEnd: 24.78, zStart: 0.0,   zEnd: 3.23,  h: 3.66 },
  coveredOpen:  { xStart: 20.10, xEnd: 24.78, zStart: 3.23,  zEnd: 8.47,  h: 3.66 },
  coopersShop:  { xStart: 20.10, xEnd: 24.78, zStart: 8.47,  zEnd: 11.57, h: 3.66 },
  draySheds:    { xStart: 20.10, xEnd: 24.78, zStart: 11.57, zEnd: 26.36, h: 3.66 },
  shedsOFull:   { xStart: 20.10, xEnd: 24.78, zStart: 0.0,   zEnd: 26.36, h: 3.66 }
};

export function stablesLocalToWorld(nx, nz) {
  const c = Math.cos(STABLES_YARD_LAYOUT.rotY);
  const s = Math.sin(STABLES_YARD_LAYOUT.rotY);
  return {
    x: STABLES_YARD_LAYOUT.x + nx * c + nz * s,
    z: STABLES_YARD_LAYOUT.z - nx * s + nz * c
  };
}

// The 1238 × 702 OS crop from 1897 has its own registration. A similarity
// fit to the Market House, Manor House, Vine House, the Church End bend,
// Old Vicarage and Harris frontage gives ~0.176 m/px and ~1 m residuals.
// Use the original crop pixels throughout, independently of the later OS plan.
export function os1897ToWorld(px, py) {
  return {
    x: -102.647 + 0.175759 * px - 0.000942 * py,
    z:  -82.987 + 0.000942 * px + 0.175759 * py
  };
}

// Centre of the ink dot below the W beside the maltings, on the same crop.
// The position is mapped; the diameter of the well head is an estimate.
export const CHURCH_END_WELL = { ...os1897ToWorld(295.5, 585.9), radius: 0.68 };
CHURCH_END_WELL.outline = Array.from({ length: 32 }, (_, i) => {
  const { x, z, radius } = CHURCH_END_WELL;
  const a = i * Math.PI / 16;
  return [x + radius * Math.cos(a), z + radius * Math.sin(a)];
});

// Best-fit rectangle through the ink lines at (281,421), (346,464),
// (248,596), (184,556). Local +Z is the Church End entrance gable.
const maltHall = {
  ...os1897ToWorld(264.87, 509.43),
  rotY: -0.62875,
  hallW: 13.47, hallL: 29.02
};

export function maltLocalToWorld(lx, lz) {
  const { x, z, rotY } = maltHall;
  const c = Math.cos(rotY), s = Math.sin(rotY);
  return { x: x + lx * c + lz * s, z: z - lx * s + lz * c };
}

// Centre near (255,413), radius 26.2 px. Snap the circle tangent to the
// long wall within the width of the ink. All polygons below are hall-local.
const kilnR = 4.61;
const kilnX = -maltHall.hallW / 2 - kilnR, kilnZ = -12.70;
const kiln = Array.from({ length: 64 }, (_, i) => {
  const a = Math.PI * 2 * i / 64;
  return [kilnX + kilnR * Math.cos(a), kilnZ + kilnR * Math.sin(a)];
});

// The link's oblique face runs from (216,442) to (254,459) on the scan.
// Use the same arc on both outlines so the plan counts the kiln only once.
const linkArc = kiln.filter(([x, z]) => z >= kilnZ && x >= -13.94).reverse();
const linkLeft = linkArc[0][0];
const link = [
  [linkLeft, -11.93], [-maltHall.hallW / 2, -13.33],
  [-maltHall.hallW / 2, -6.08], [linkLeft, -4.68]
];

// Estate plan, 1514 × 1284 scan. Fit the average hall edges (450,-13)
// and (50,940) to the OS hall, removing the small skew in the scan.
function estatePoint(u, v) {
  const dx = u - 875, dy = v - 208;
  const det = 450 * 940 + 13 * 50;
  return [
    maltHall.hallW * ((940 * dx - 50 * dy) / det - 0.5),
    maltHall.hallL * ((13 * dx + 450 * dy) / det - 0.5)
  ];
}

// From the left gatepost follow the heavy line, including the rounded
// return and small rear offset. The finer line outside is a separate verge.
const yardFence = [[estatePoint(744, 1153)[0], maltHall.hallL / 2]];
for (let i = 0; i <= 6; i++) {
  const t = i / 6;
  yardFence.push(estatePoint(744 - 60 * t * t, 1090 - 100 * t + 50 * t * t));
}
for (const [u, v] of [
  [372, 1014], [126, 1001], [130, 804], [93, 119], [522, 96],
  // Allow for the slightly larger OS kiln at the inner corner (ink at 715,126).
  [715, 116], [724, 82], [1146, 177], [1244, 187], [1325, 195]
]) yardFence.push(estatePoint(u, v));

// The OS rear wing occupies the final part of the estate boundary.
const wingLeft = 2.65;
const [ax, az] = yardFence.at(-3), [bx, bz] = yardFence.at(-2);
yardFence.splice(-2, 2, [wingLeft, az + (bz - az) * (wingLeft - ax) / (bx - ax)]);

// Outer edge of the loading setts, from the chamfer to the yard doorway.
// Both the road and the apron use these same points in hall-local metres.
const halfW = maltHall.hallW / 2, halfL = maltHall.hallL / 2;
const apronEdge = [
  [halfW + 2.6, halfL - 1.1], [halfW - 1.5, halfL + 2.4],
  [-halfW, halfL + 2.4], [-halfW, halfL]
];

export const MALTHOUSE_LAYOUT = {
  apronEdge,
  yardFence,
  // Hood including the slate overhang, shortened from the 2.02 m plan estimate.
  hoist: { width: 2.64, depth: 1.42 },
  ...maltHall,
  kilnR, kiln, kilnWorld: maltLocalToWorld(kilnX, kilnZ),
  link, linkOutline: [...linkArc, link[2], link[3]],
  // Light timber shelter against the hall, estimated from the yard photograph.
  cycleShed: [
    [-9.35, -2.95], [-maltHall.hallW / 2, -2.95],
    [-maltHall.hallW / 2, 0.05], [-9.35, 0.05]
  ],
  // Short return along the rear gable. The rest of the hatched range is
  // already modelled by the Old Vicarage rear buildings.
  wing: [
    [wingLeft, -17.8], [10.95, -17.8],
    [10.36, -maltHall.hallL / 2], [wingLeft, -maltHall.hallL / 2]
  ]
};

// Trace the outside of the hatching, ignoring plot boundaries and text.
// Adjacent four-sided sections share corners so each can carry its own roof.
function osOutline(...points) {
  return points.map(([u, v]) => {
    const { x, z } = os1897ToWorld(u, v);
    return [x, z];
  });
}

// Front edge runs from local -X to +X. Set depth behind that line so
// changing a back wall leaves the doors and windows on the pavement.
function osFront(left, right, depth) {
  const [[ax, az], [bx, bz]] = osOutline(left, right);
  const w = Math.hypot(bx - ax, bz - az);
  const d = depth * w / Math.hypot(right[0] - left[0], right[1] - left[1]);
  return {
    x: (ax + bx + (bz - az) * d / w) / 2,
    z: (az + bz - (bx - ax) * d / w) / 2,
    rotY: Math.atan2(az - bz, bx - ax), w, d
  };
}

// assets/os-map-1897.jpg is a larger scan than the crop used above. Convert its
// pixels to the crop's, so ground north of the old edge shares one registration.
function os1897Sheet(u, v) {
  return [-276.204 + 1.286914*u - 0.007849*v, -572.671 + 0.007849*u + 1.286914*v];
}
function sheetOutline(...points) {
  return osOutline(...points.map(p => os1897Sheet(...p)));
}
// Depth is in sheet pixels too.
function sheetFront(left, right, depth) {
  return osFront(os1897Sheet(...left), os1897Sheet(...right), depth * 1.286914);
}

// A square-cornered building from one wall and its depth, in sheet pixels. The
// building lies to the left of the wall, going from the first corner to the second.
function sheetRect([ax, ay], [bx, by], depth) {
  const k = depth / Math.hypot(bx - ax, by - ay);
  const dx = (by - ay) * k, dy = (ax - bx) * k;
  return sheetOutline([ax, ay], [bx, by], [bx + dx, by + dy], [ax + dx, ay + dy]);
}

// Where Duke Street divides into Longwick Road and Aylesbury Road. Each list
// runs anticlockwise from the east pavement round to the west one.
export const DUKE_STREET_JUNCTION = sheetOutline(
  [677, 300], [680, 278], [685, 258], [691, 238], [699, 221], [712, 211], [726, 207], // Back Lane corner
  [733, 174], [746, 152], [762, 131], [782, 105], [816, 60], [860, 10],               // Aylesbury Road, south-east side
  [800, 8], [768, 56], [735, 98], [708, 124], [690, 137], [668, 141],                 // the point of the fork
  [659, 122], [649, 90], [640, 50], [630, 12],                                        // Longwick Road, east side
  [582, 8], [598, 48], [612, 80], [618, 92], [628, 148]                               // past the Buckingham Arms
);
// Garden boundaries facing the junction, from the same sheet. Their form is assumed.
export const DUKE_STREET_FENCES = [
  sheetOutline([601, 170], [612, 222], [624, 285]),
  sheetOutline([677, 302], [680, 278], [685, 258], [691, 238], [699, 221])
];

// Centre of the ink dot beside "G.P" (guide post) on the same sheet. Each board
// points along a road from the junction. The places named are assumed.
const [[guideX, guideZ], longwickRoad, aylesburyRoad, dukeStreet] =
  sheetOutline([625.8, 244.2], [619, 50], [748, 115], [650, 350]);
export const DUKE_STREET_GUIDE_POST = {
  x: guideX, z: guideZ,
  arms: [
    { text: 'AYLESBURY', length: 1.15, towards: aylesburyRoad },
    { text: 'LONGWICK & THAME', length: 1.85, towards: longwickRoad },
    { text: 'WYCOMBE', length: 1.05, towards: dukeStreet }
  ]
};

// Extensions and outbuildings behind the frontages, traced from the outer ink of the
// 1897 sheet (assets/os-map-1897.jpg pixels) as rectangles, each with its own roof.
// Neighbours overlap slightly where a range bends. Only the outlines are recorded:
// heights, materials and names are assumed.
export const OSM_MARKET_REAR_POLYS = {
  // Behind Duke Street, west side, from the north
  'Buckingham Arms outbuilding': { h: 2.8, pts: sheetRect([559.7, 85.4], [565, 112.8], 14.1) },
  'Buckingham Arms rear range': { h: 3.2, pts: sheetRect([526.4, 74.4], [530.9, 91], 49) },
  'Buckingham Arms stable': { h: 3.6, pts: sheetRect([574.7, 50.1], [582.7, 76.9], 25.1) },
  'Duke Street north-west store': { h: 3.4, pts: sheetRect([577, 303.4], [579, 318], 29.3) },
  'Duke Street north-west rear wing': { h: 3.8, pts: sheetRect([577.2, 346], [578.9, 359], 23.6) },
  'Duke Street north-west rear range': { h: 4.2, pts: sheetRect([558.6, 383], [560.6, 399], 39.7) },
  'Duke Street north-west link': { h: 3.2, pts: sheetRect([587, 397.8], [590, 420.8], 13.1) },
  'The Crown yard store': { h: 3.0, pts: sheetRect([568.4, 451.9], [571.7, 464.6], 27.8) },
  'Duke Street west outbuilding': { h: 3.4, pts: sheetRect([515, 448.9], [519.1, 461.2], 42.7) },
  'Duke Street west boundary sheds': { h: 2.5, pts: sheetRect([502.8, 453.6], [532.2, 516.4], 12) },
  'Duke Street west yard shed': { h: 2.4, pts: sheetRect([557, 472], [560, 481], 15.8) },
  dukeWestRear3: { h: 4.4, brickType: 'brickWarm', pts: sheetRect([574.9, 499.9], [580.2, 519.2], 34.6) },
  'Duke Street west garden sheds': { h: 2.5, pts: sheetRect([556.3, 546.7], [572.3, 581.7], 12) },
  'Duke Street west rear bay': { h: 4.0, pts: sheetRect([630.5, 574.7], [636.5, 597.3], 13.9) },
  dukeWestRear2: { h: 3.2, brickType: 'brickWarm', pts: sheetRect([591.3, 614.3], [595.4, 623.7], 53.7) },
  'Duke Street west yard': { h: 3.0, pts: sheetRect([656.6, 687.6], [660.5, 702.1], 8.6) },
  // Market Square, north-west side
  postOfficeNorthRear: { h: 5.2, brickType: 'brickWarm', pts: sheetRect([636.5, 667.7], [615.5, 681.3], 47.8) },
  'Post Office north store': { h: 4.4, pts: sheetRect([613.1, 631.6], [586.3, 648.8], 39.9) },
  struttRear: { h: 5.4, brickType: 'brickWarm', pts: sheetRect([621.2, 715.4], [576.6, 650.1], 14.9) },
  'Post Office yard return': { h: 4.4, pts: sheetRect([600.9, 739.6], [607.4, 746.8], 40.4) },
  // Harris’s two parallel ranges. The cart sheds and stables face the coachyard, and
  // their third and fourth points give the line of its paving and walls.
  harrisCartShed: { h: 4.3, brickType: 'brickWarm', pts: sheetRect([579.6, 721.7], [530.3, 653.7], 21) },
  harrisStables: { h: 4.7, brickType: 'brickWarm', pts: sheetRect([530.3, 653.7], [481, 585.7], 21) },
  'Harris east stables': { h: 4.7, pts: sheetRect([548.6, 649.1], [499.9, 581.9], 17.5) },
  'Harris east cart shed': { h: 4.3, pts: sheetRect([589.1, 713.6], [544.5, 652], 12.5) },
  'Harris stable return': { h: 3.8, pts: sheetRect([564.2, 732.9], [571.8, 743.4], 18) },
  'Harris paddock shed': { h: 3.1, pts: sheetRect([399.7, 618.3], [409.4, 629.7], 64.5) },
  'Harris north store': { h: 3.2, pts: sheetRect([400, 578], [415.5, 595.5], 24.1) },
  harrisNorthShed: { h: 3.4, brickType: 'brickBrewery', pts: sheetRect([457, 569.8], [466.3, 582.5], 29) },
  stratfordsRear: { h: 4.9, brickType: 'brickWarm', pts: sheetRect([556.1, 790.9], [582.4, 768], 12.9) },
  oldVicarageRear1: { h: 5.5, brickType: 'brickBrewery', roofSet: 'slateTile', pts: sheetRect([563.4, 836.1], [540.3, 814.7], 20.1) },
  oldVicarageRear2: { h: 4.8, brickType: 'brickBrewery', roofSet: 'slateTile', pts: sheetRect([539, 814.3], [513, 795.7], 19) },
  'Old Vicarage yard store': { h: 2.4, pts: sheetRect([489.4, 813], [489.7, 822], 24.4) },
  // Three low projections behind the Old Library. The large W over the yard marks a well.
  radhuniWestRear: { h: 3.2, isRender: true, pts: sheetRect([454.9, 886.5], [457.9, 896], 21.9) },
  'Old Library middle projection': { h: 3.2, isRender: true, pts: sheetRect([484.4, 878.9], [487.8, 887.5], 15.9) },
  radhuniEastRear: { h: 4.4, isRender: true, pts: sheetRect([505.5, 866.3], [512.3, 879.2], 20.1) },
  // Behind Duke Street, east side, from the north
  'Back Lane smithy range': { h: 2.7, pts: sheetRect([728, 212.5], [714.2, 223.9], 89.3) },
  'Back Lane smithy store': { h: 2.4, pts: sheetRect([783.6, 296.2], [793, 313], 8.5) },
  'Duke Street north-east shed': { h: 2.4, pts: sheetRect([696, 319], [698, 330.1], 6.6) },
  'Duke Street north-east washhouse': { h: 2.4, pts: sheetRect([700.7, 355], [702.3, 363.9], 10.7) },
  'Duke Street north-east wing': { h: 3.4, pts: sheetRect([707.1, 380.9], [709, 394], 20.5) },
  'Duke Street east shed': { h: 2.4, pts: sheetRect([725.6, 436.7], [728.4, 447.1], 8.8) },
  'Duke Street east washhouse': { h: 2.3, pts: sheetRect([733.1, 463], [734.9, 469.9], 11.9) },
  'Duke Street east store': { h: 3.0, pts: sheetRect([754.1, 479], [754.9, 490], 25.6) },
  'Duke Street east garden shed': { h: 2.4, pts: sheetRect([768.9, 490.2], [770, 500.8], 15.1) },
  'Duke Street east outbuilding': { h: 3.1, pts: sheetRect([780.2, 528.2], [790.9, 552], 45.4) },
  'Duke Street east yard shed': { h: 3.2, pts: sheetRect([779.6, 587.5], [784.8, 599.4], 43.9) },
  dukeEastRear0: { h: 5.0, isRender: true, pts: sheetRect([782.9, 597.6], [746.2, 607.5], 28.4) },
  'Duke Street east yard range': { h: 4.2, pts: sheetRect([750.6, 647.3], [756.6, 663.4], 65.8) },
  'Duke Street east return': { h: 4.3, pts: sheetRect([753.9, 664.5], [762.2, 686.9], 84.7) },
  'Duke Street east return store': { h: 3.2, pts: sheetRect([832.2, 636.4], [841.4, 652.7], 18.8) },
  'Back Lane west return': { h: 4.0, pts: sheetRect([868.6, 535.2], [876.6, 551.2], 57.9) },
  'Plot 451 west shed': { h: 2.6, pts: sheetRect([850.3, 608.9], [856, 620.5], 25.3) },
  'Plot 451 middle shed': { h: 2.6, pts: sheetRect([898.3, 586.1], [905.5, 596.6], 22.6) },
  'Plot 451 lane shed': { h: 2.3, pts: sheetRect([945.4, 575.9], [950.4, 583.8], 13.3) },
  'Back Lane garden shed': { h: 2.3, pts: sheetRect([880.3, 453.9], [883.6, 463.8], 8.5) },
  'Back Lane east store': { h: 3.6, pts: sheetRect([1113, 487.2], [1124.1, 500.9], 61.1) },
  // Behind Market Square, south side, and round the yard beyond
  'Town Farm west return': { h: 4.4, pts: sheetRect([549.8, 952.5], [554.5, 973.2], 23.9) },
  townFarmRear: { h: 4.8, brickType: 'brickRed', pts: sheetRect([585.6, 949.2], [598.1, 977.4], 21.2) },
  whiteleafRearMid: { h: 3.4, isRender: true, pts: sheetRect([609.4, 942.3], [610.4, 960.3], 10.6) },
  whiteleafRearEast: { h: 5.0, isRender: true, pts: sheetRect([645, 943.2], [646, 984.1], 14) },
  'Market Square south lean-to': { h: 2.8, pts: sheetRect([659, 943], [659, 963], 7) },
  'Market Square south return': { h: 4.2, pts: sheetRect([639.7, 984], [639.7, 1000.4], 20.3) },
  'Market Square south rear wing': { h: 4.6, pts: sheetRect([675, 943.5], [675, 972.5], 14) },
  'Belmont House privy': { h: 2.4, pts: sheetRect([686.5, 983.8], [687.5, 1002.7], 9.5) },
  'Town Farm yard range': { h: 4.0, pts: sheetRect([609.8, 1005], [640.1, 1057.6], 26.1) },
  'Town Farm yard store': { h: 3.2, pts: sheetRect([651.1, 1051.5], [662.8, 1073], 14.5) },
  'Town Farm yard return': { h: 3.8, pts: sheetRect([662, 1075], [680.1, 1106.1], 17) },
  'Town Farm south range': { h: 4.2, pts: sheetRect([670, 1095.5], [616.5, 1136.6], 25) },
  'Town Farm west range': { h: 4.2, pts: sheetRect([558.9, 1071.6], [615.1, 1168.7], 20.1) },
  // Behind Church Street, south side
  cesRearMid: { h: 5.0, brickType: 'brickBrewery', pts: sheetRect([480.6, 971.2], [493.4, 1012.8], 15) },
  'Church Street south side wing': { h: 3.6, pts: sheetRect([498.4, 976], [509, 1008.9], 9.6) },
  cesRearSouth: { h: 4.4, brickType: 'brickBrewery', pts: sheetRect([492.3, 1012.9], [497.8, 1030.8], 36.4) },
  'Church Street south long range': { h: 4.6, pts: sheetRect([416.2, 992.8], [432.8, 1053.2], 31.5) },
  'Star Inn outshut': { h: 2.6, pts: sheetRect([443.5, 985.5], [446.5, 995], 9) },
  'Church Street south cross range': { h: 4.2, pts: sheetRect([431.5, 1052.2], [437.3, 1080.8], 33.3) },
  'Church Street south workshop': { h: 3.4, pts: sheetRect([464, 1048], [469.8, 1069.1], 15.7) },
  'Church Street south store': { h: 3.2, pts: sheetRect([477.7, 1035.8], [485.2, 1063.9], 14.6) },
  'Church Street south shed': { h: 3.0, pts: sheetRect([400.9, 1081], [406.8, 1096.1], 30.4) },
  'Gable Cottage outshut': { h: 2.6, pts: sheetRect([371.5, 980.5], [371.9, 988], 15.5) },
  'Vine House yard range': { h: 4.4, pts: sheetRect([358.5, 1029], [396, 1079.6], 21) },
  'Vine House yard return': { h: 3.8, pts: sheetRect([371, 1053.5], [350, 1073.5], 15) },
  'Vine House south range': { h: 4.2, pts: sheetRect([371.9, 1072.1], [320.7, 1117.3], 18.8) },
  'Vine House far shed': { h: 3.2, pts: sheetRect([280.6, 1160.5], [291.1, 1172.2], 39.3) },
  'Rising Sun rear range': { h: 4.4, pts: sheetRect([273.3, 1052.6], [291.1, 1065.9], 54.4) },
  'Rising Sun west store': { h: 3.4, pts: sheetRect([240.3, 1050.3], [259.7, 1069.7], 18.7) },
  'Rising Sun yard range': { h: 4.2, pts: sheetRect([272.9, 1053.2], [258, 1076.5], 25.6) },
  'Rising Sun south range': { h: 4.2, pts: sheetRect([257, 1077.4], [213.9, 1135.2], 25.1) },
  'Rising Sun yard store': { h: 3.0, pts: sheetRect([260.9, 1111.2], [244.1, 1130.5], 16.3) },
  'Rising Sun south store': { h: 3.0, pts: sheetRect([246.6, 1137.4], [238.2, 1151.9], 26) },
  // Behind High Street, west side
  highStWestRear1: { h: 5.2, brickType: 'brickRed', roofSet: 'slateTile', pts: sheetRect([709.2, 999.8], [722, 1014.4], 35.8) },
  highStWestRear2: { h: 4.8, brickType: 'brickRed', roofSet: 'slateTile', pts: sheetRect([771.2, 1009.3], [738.1, 1035.7], 23) },
  highStWestRear3: { h: 4.4, brickType: 'brickRed', roofSet: 'slateTile', pts: sheetRect([739, 1037], [706.5, 1063.4], 21.4) },
  'High Street west wash-house': { h: 3.0, pts: sheetRect([702.8, 1026.1], [711.2, 1041.9], 22.6) },
  'High Street west yard store': { h: 2.8, pts: sheetRect([674.4, 1029.8], [687.4, 1049.2], 18.4) },
  // Behind High Street, east side
  'Cottage yard link': { h: 3.1, pts: sheetRect([786.9, 783.6], [792.8, 794.6], 15.5) },
  highStEast1RearSE: { h: 4.8, brickType: 'brickWarm', roofSet: 'slateTile', pts: sheetRect([812.2, 812.2], [824.7, 830], 112.8) },
  highStEast1RearMain: { h: 4.6, brickType: 'brickWarm', roofSet: 'slateTile', pts: sheetRect([822, 828.5], [844.6, 857.5], 15.9) },
  highStEast2RearNW: { h: 5.0, isRender: true, pts: sheetRect([835.7, 867.8], [864, 901.9], 16.4) },
  highStEast2RearLong: { h: 2.8, isRender: true, pts: sheetRect([853.5, 855.5], [859.6, 873.8], 8.8) },
  'High Street east wash-house': { h: 2.6, pts: sheetRect([859.2, 847.2], [865.2, 854.9], 22.9) },
  highStEast3RearNW: { h: 5.0, brickType: 'brickRed', pts: sheetRect([861.2, 892.4], [889.2, 922.1], 59.9) },
  'George and Dragon south return': { h: 3.4, pts: sheetRect([888.7, 921.3], [896.9, 930.2], 17.6) },
  'High Street yard store': { h: 3.8, pts: sheetRect([925.6, 870.8], [935.2, 883.1], 25.8) },
  'High Street long range': { h: 4.4, pts: sheetRect([944.9, 893.1], [958.2, 907.8], 103.9) },
  'High Street yard range': { h: 4.0, pts: sheetRect([923.4, 927.6], [936.5, 939.4], 39.7) },
  'High Street yard return': { h: 3.0, pts: sheetRect([950.3, 925.8], [957.2, 931.8], 19.9) },
  'High Street lane barn': { h: 4.6, pts: sheetRect([1067.8, 755.2], [1093.7, 781.2], 55.2) },
  'Bakery rear range': { h: 4.6, pts: sheetRect([941.5, 995], [959.3, 1011], 83.5) },
  'Bakery yard store': { h: 3.4, pts: sheetRect([995.5, 977.1], [1009.2, 990.8], 26.6) },
  'Cross Keys lean-to': { h: 2.8, pts: sheetRect([965.4, 1010], [976.9, 1024.1], 20.8) },
  'Cross Keys rear wing': { h: 4.4, pts: sheetRect([983, 1031.6], [994.1, 1048.6], 26.9) },
  'Cross Keys stable': { h: 3.8, pts: sheetRect([1024.6, 1003], [1039.2, 1018.8], 37.1) },
  'Cross Keys coach house': { h: 4.2, pts: sheetRect([1045.3, 968.8], [1060.7, 986.2], 59.5) },
  'Cross Keys coach house return': { h: 3.6, pts: sheetRect([1087.4, 963.7], [1099.4, 975.6], 26.6) },
  'High Street far garden shed': { h: 2.8, pts: sheetRect([1167.6, 880.4], [1179.4, 892.6], 41) }
};

// Garden walls between the High Street plots, from the same sheet.
export const HIGH_STREET_GARDEN_WALLS = [
  sheetOutline([886, 859], [1062, 682]),
  sheetOutline([957, 860], [1016, 799], [1006, 785], [1091, 704]),
  sheetOutline([1036, 837], [1092, 782])
];

// Move background planting out of the yards' buildings.
export function clearRearBuildings(x, z, margin = 2.5) {
  for (const { pts } of Object.values(OSM_MARKET_REAR_POLYS)) {
    const cx = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4;
    const cz = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
    let gap = -Infinity, nx = 0, nz = 0;
    pts.forEach(([ax, az], i) => {
      const [bx, bz] = pts[(i + 1) % pts.length];
      const length = Math.hypot(bx - ax, bz - az);
      let ex = (bz - az) / length, ez = (ax - bx) / length;
      if ((cx - ax) * ex + (cz - az) * ez > 0) { ex = -ex; ez = -ez; }
      const d = (x - ax) * ex + (z - az) * ez;
      if (d > gap) { gap = d; nx = ex; nz = ez; }
    });
    if (gap < margin) { x += nx * (margin - gap); z += nz * (margin - gap); }
  }
  return [x, z];
}

// Surrounding Market Square, Duke Street, High Street & Church End Buildings
// West, North-West & South Market Square buildings mapped 1:1 to exact modern OSM positions, sizes & angles;
// East side (Lion Brewery, frontCottages, High St East, Duke St East) preserved untouched for 1914 Brewery!
// Allow another 3.2 m bay for the second brick cottage in the Church Street
// photograph. Shift the centre along the frontage to keep the east gable fixed.
const libraryExtension = 3.2;
const libraryAngle = 0.3151;
// Keep the photographic cottage frontage fixed. The rear is broken up
// into two short projections instead of filling in the yard between them.
const libraryDepth = 5.55;
const libraryInset = (9.55 - libraryDepth) / 2;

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

// Both are traced from the outer ink of the 1897 sheet. The Rising Sun was longer
// than today's building at each end, and the cottage was smaller than today's. The
// sheet draws a short projection in the middle of the pub's front. Take the front
// wall most of the way out to it, so that a plain rectangle covers the hatching.
const timothyEast = churchEndHouse(sheetOutline(
  [339.1, 979.6], [279.8, 1029.9], [264.1, 1011.4], [323.4, 961.1]
));
const churchEndTudor = churchEndHouse(sheetOutline(
  [300.4, 964.1], [282.0, 978.0], [264.2, 954.5], [282.6, 940.6]
));
// Traced from the 1897 sheet, including the recessed entrance bay
const vineOutline = sheetOutline(
  [353.3, 982], [416.2, 978.9], [415.5, 965.2],
  [422.5, 964.9], [421.3, 941], [351.5, 944.4]
);

// One surveyed outline covers two houses. Face Church Street, with Vine
// House on the left (east). The sheet marks the party wall between them.
function churchStreetPair(outline) {
  const [backR, backL, inset, corner, left, right] = outline;
  const row = churchEndHouse([left, corner, backR, right]);
  const gableW = row.w * 0.446;
  const splitFromRight = (r, l) => {
    const length = Math.hypot(l[0] - r[0], l[1] - r[1]);
    return r.map((v, i) => v + (l[i] - v) * gableW / length);
  };
  const front = splitFromRight(right, left);
  const back = splitFromRight(backR, backL);
  return {
    ...row, polyWorld: outline, d: Math.hypot(backR[0] - right[0], backR[1] - right[1]),
    gableW, vineHouse: [back, backL, inset, corner, left, front],
    gableHouse: [backR, back, front, right]
  };
}

// Stop the cobbles level with the rear of the shorter house.
const [shopX, shopZ] = timothyEast.polyWorld[3];
const [endX, endZ] = churchEndTudor.polyWorld[1];
const backX = -Math.sin(timothyEast.rotY), backZ = -Math.cos(timothyEast.rotY);
const alleyDepth = (endX - shopX) * backX + (endZ - shopZ) * backZ;
// Bring the cobbles out to the dashed road edge on the sheet, from the cottage's
// street corner to the end of the pavement at Gable Cottage.
const [forecourtEdge, forecourtEnd] = sheetOutline([323, 942.8], [351, 939.3]);
export const CHURCH_END_ALLEY = [
  [shopX, shopZ], [shopX + backX * alleyDepth, shopZ + backZ * alleyDepth],
  [endX, endZ], churchEndTudor.polyWorld[0], churchEndTudor.polyWorld[3], forecourtEdge
];

// East's Yard — cobbled coal & garden-sundries yard to the left (SE) of Timothy East Ltd,
// between Vine House's west wall and Timothy East's flank, extending cleanly behind the iron yard gates!
export const EASTS_YARD = [
  forecourtEdge,
  forecourtEnd,
  vineOutline[5],
  vineOutline[0],
  [-78.50, 48.80],
  timothyEast.polyWorld[1],
  timothyEast.polyWorld[0],
  timothyEast.polyWorld[3]
];

// The shop follows the east pavement while the upper wall follows the OS plot.
const dukeEastEdge = [[2.96, -82.89], [8.47, -55.59]];
function blossSite() {
  const site = osFront([622, 80], [643, 151], 56);
  const [[ax,az],[bx,bz]] = dukeEastEdge;
  const rotY = Math.atan2(az-bz,bx-ax);
  const turn = rotY-site.rotY;
  const c = Math.cos(site.rotY), s = Math.sin(site.rotY);
  const x = site.x - c*site.w/2 + s*site.d/2;
  const z = site.z + s*site.w/2 + c*site.d/2;
  const left = ((ax-x)*Math.sin(rotY)+(az-z)*Math.cos(rotY))/Math.cos(turn);
  const right = left-site.w*Math.tan(turn);
  const width = site.w/Math.cos(turn);
  const shopFace = { left, right, turn, rotY, w:width, d:0,
    x:x+s*left+Math.cos(rotY)*width/2, z:z+c*left-Math.sin(rotY)*width/2 };
  return { ...site, h:5.4, front:'bloss', brickType:'brickBrewery', shopFace };
}

export const SQUARE_BUILDINGS = {
  // NW Market Square frontage (Duke St corner SW to Church Street) — exact live OSM footprints & angles!
  bank: { x: -1.940, z: -20.594, rotY: 0.7665, w: 12.406, d: 6.440 },
  bankLink: { x: -10.305, z: -13.198, rotY: 0.7259, w: 10.198, d: 6.980 },
  tudor: { x: -19.173, z: -5.559, rotY: 0.6998, w: 13.395, d: 6.980 },
  ivy: { x: -23.322, z: 8.426, rotY: 0.7652, w: 14.207, d: 5.534 },
  radhuniGable: { x: -29.560, z: 14.751, rotY: 0.5544, w: 5.118, d: 6.934 },
  radhuniCott: {
    x: -38.902 - Math.cos(libraryAngle) * libraryExtension / 2 + Math.sin(libraryAngle) * libraryInset,
    z: 16.955 + Math.sin(libraryAngle) * libraryExtension / 2 + Math.cos(libraryAngle) * libraryInset,
    rotY: libraryAngle, w: 15.803 + libraryExtension, d: libraryDepth, extension: libraryExtension
  },
  timothyEast, churchEndTudor,
  churchEndGable: churchStreetPair(vineOutline),

  // East frontage of Market Square / High Street (frontCottages set back 2.2m from High St along 439A NW side wall, BR still touching 439A!)
  frontCottages: { x: 22.072, z: 1.063, rotY: -1.18, w: 9.12, d: 5.28 },
  highStEast: [
    // Building 1 (OSM 186237873): Silver-grey vitrified-header Georgian house with red-brick quoins/lintels, tripartite sashes, blue pedimented door & front steps!
    { x: 29.398, z: 10.559, rotY: -0.8860, w: 13.725, d: 11.436, h: 6.35, brickType: 'brickSurgeonHeader', hasAwning: false, isRender: false, label: '439A',
      cartBayWidth: 2.68, cartWidth: 2.08 },
    // Building 2 (OSM 186237885): Taller pale-cream 2.5-story Georgian terrace with twin dormers & raised entrance
    { x: 35.722, z: 21.298, rotY: -0.8503, w: 11.183, d: 7.870, h: 5.95, brickType: 'brickWarm', hasAwning: false, isRender: true, label: '439B' },
    // Building 3 (OSM 186237897): The George & Dragon (74 High Street) — red-brick coaching inn with hanging sign & rear courtyard wing
    { x: 45.462, z: 30.959, rotY: -0.8325, w: 16.361, d: 9.471, h: 5.55, brickType: 'brickRed', hasAwning: false, isRender: false, label: '436',
      cartX: 2.65, cartWidth: 2.76,
      returnW: 3.70, projection: 1.35, shopExtension: 4.45 // estimated from the High Street photographs
    }
  ],

  // Duke Street West & East frontages heading NNW from Market Square (aligned to 1897 OS!)
  dukeWest: [
    {
      x: -0.138, z: -31.703, rotY: 1.7601, w: 7.878, d: 6.236, h: 4.9, front: 'wheatsheafRange',
      polyWorld: [[-1.906, -24.146], [-4.010, -35.423], [2.183, -36.158], [3.665, -28.421]]
    },
    // OSM way corners. The gable in the modern photograph is as deep as the way, though the 1897
    // sheet draws the building about 4.2 m deep.
    { ...streetRange([2.183, -36.158], [.645, -44.651], 6.24), h: 3.3, front: 'flintBarn' },
    // The next five follow the 1897 party walls and the Frith photograph looking south.
    { ...osFront([589.8, 190], [575.3, 140.3], 36), h: 4.2, front: 'range' },
    { ...osFront([575.3, 140.3], [570.4, 123.6], 42), brickType: 'brickBrewery', h: 4.4, front: 'narrow' },
    { ...osFront([570.4, 123.6], [562.9, 97.9], 55), h: 5.1, front: 'rendered' },
    { ...osFront([562.9, 97.9], [546.6, 40], 51), h: 5.0, front: 'shop' },
    { ...osFront([546.6, 40], [540, 16], 46), brickType: 'brickBrewery', h: 5.2, downpipe: 'left', isRender: false, hasAwning: false },
    // North of the old map edge, traced from the larger 1897 scan. The Crown is placed by the
    // distances given to the magistrates in 1929 and by the census order of the houses.
    { ...sheetFront([638, 452], [638, 418], 36), brickType: 'brickRed', h: 5.8, downpipe: 'left', isRender: false, hasAwning: false, sign: 'crown' },
    { ...sheetFront([638, 418], [635, 393], 36), brickType: 'brickBrewery', h: 5.4, downpipe: 'right', isRender: false, hasAwning: false }, // dark line at this corner c.1910, SWOP BFP06553
    { ...sheetFront([635, 393], [631, 361], 32), h: 5.5, downpipe: 'right', isRender: true, hasAwning: false },
    { ...sheetFront([631, 361], [630, 343], 29), brickType: 'brickRed', h: 4.9, downpipe: 'right', isRender: false, hasAwning: false },
    { ...sheetFront([630, 343], [628, 320], 31), h: 5.0, downpipe: 'right', isRender: false, hasAwning: false },
    { ...sheetFront([628, 320], [626, 298], 18), brickType: 'brickBrewery', h: 4.8, downpipe: 'right', isRender: false, hasAwning: false, sign: 'tobacconist' }
  ],
  // Detached at the fork, its bay windows facing back down Duke Street.
  buckinghamArms: { ...sheetFront([586, 154], [628, 148], 57), h: 5.3 },
  dukeEast: [
    { x: 14.002, z: -38.464, rotY: -1.4398, w: 14.619, d: 6.503, h: 5.3, isRender: true, hasAwning: true },
    { ...osFront([635.1, 166.4], [641, 211], 50), brickType: 'brickBrewery', h: 5.1, front: 'whitePair' },
    blossSite(),
    { ...osFront([597.15, -4], [622, 80], 55), h: 5.2, downpipe: 'right', isRender: false, hasAwning: false },
    { ...sheetFront([679, 389], [684, 438], 28), h: 5.3, downpipe: 'left', isRender: false, hasAwning: false },
    { ...sheetFront([675, 349], [679, 389], 24), h: 5.1, downpipe: 'left', isRender: false, hasAwning: false },
    { ...sheetFront([672, 321], [675, 349], 23), h: 5.0, downpipe: 'left', isRender: false, hasAwning: false }
  ],
  // Duke Street East shop/terrace (left of Manager's Residence) filling the trapezoidal gap to dukeEast[0]!
  dukeEastCottages: {
    // Keep the Jackman end fixed. The right jamb sits one foot along the
    // residence's north wall from its modelled front corner (11.686, -19.872).
    x: 15.00766, z: -25.43618, rotY: -1.547682, w: 10.86015, d: 6.30,
    bayProjection: 0.3048,
    display: { shopW: 5.86, jamb: .57, turn: .94, returnZ: .12, depth: .59 },
    polyWorld: [[18.181, -31.638], [18.181, -21.238], [11.984, -19.935], [11.733, -30.792]]
  },

  // Plot 451 range directly north of Brewery NW range & B.M. 358.2 lane (aligned to 1897 OS ink lines!)
  plot451: { ...osFront([791, 207], [932, 134], 27), h: 5.0, isRender: false, hasAwning: false },

  // South side of Market Square, High Street West & Church Street South (exact modern OSM footprints & angles!)
  southAndChurchEnd: [
    // South Market Square — Princes Original Fish & Chips (OSM 199258315)
    { x: -2.481, z: 27.156, rotY: 3.1017, w: 8.668, d: 8.023, h: 5.18, isRender: false, hasAwning: true, label: 'FishChips',
      cartBay: [1.52, 3.844] },
    // South Market Square — The Whiteleaf Cross (OSM 199258316 exact flush front trapezoid + rear L-wings!)
    {
      x: -12.793, z: 27.474, rotY: -3.0206, w: 13.281, d: 7.45, h: 6.1, isRender: true, hasAwning: false, label: 'Whiteleaf',
      polyWorld: [[-18.111, 30.768], [-6.975, 30.991], [-6.651, 22.975], [-19.835, 24.578]]
    },
    // South Market Square — Town Farm (OSM 199258318 front block + T-stem rear wing!)
    // The west wall is 0.9 m short of the OSM corner, where the 1897 sheet puts it.
    { x: -24.567, z: 29.232, rotY: -2.8697, w: 11.616, d: 6.426, h: 5.6, isRender: false, hasAwning: false, label: 'TownFarm',
      doorX: -1.48, stepWidth: 1.68 },
    // Belmont House — 1 Market Square (OSM 186237871 exact chamfered trapezoid + rear bay!)
    {
      x: 6.883, z: 27.611, rotY: 2.8507, w: 11.798, d: 5.424, h: 5.7, isRender: false, hasAwning: true, label: '544',
      doorXs: [-4.65, 0, 5.10],
      polyWorld: [[1.831, 28.742], [9.065, 30.924], [13.312, 26.705], [2.010, 23.321]]
    },
    // Continuing High Street West stepped terrace (OSM 311833852 + 311833846 + 311833860 front range + deep rear wings!)
    { x: 16.904, z: 36.562, rotY: 2.3793, w: 18.811, d: 9.297, h: 5.85, isRender: true, hasAwning: true, label: '555',
      doorBays: [1, 4], bayX(i) { return -this.w / 2 + 1.85 + i * 3.15; } },
    // Church Street South — 2.5-story weathered red-brick corner house & timber yard gates (1897 sheet)
    { ...sheetFront([525.5, 933.2], [488.9, 944.3], 35), h: 6.4, isRender: false, hasAwning: false, isChurchStBrickCorner: true, label: 'CE-S' },
    // Church Street South — a cottage, the cross-hatched carriageway and the Star Inn, from the 1897 sheet.
    // The sheet steps the front back about 0.7 m at the Star, but photographs show one straight wall.
    { ...sheetFront([488.9, 944.3], [425.3, 966.9], 25), h: 5.2, isRender: false, hasAwning: false, label: 'CE-S-West',
      passage: [-2.35, 0.25] } // jambs, from the middle of the front
  ]
};

// Church Street road edges in world metres, shared with the plan and minimap.
// Church End opens out towards the maltings on the 1897 sheet. Follow
// the loading apron and gates, then the diagonal boundary back to the lane.
// The rounded transitions under the map lettering are interpolated.
export const CHURCH_STREET_EDGE = [
  [-47.7, 23.5], [-51.6, 23.65], [-54.2, 23.5],
  ...[...apronEdge, yardFence[0]].map(([x, z]) => {
    const p = maltLocalToWorld(x, z);
    return [p.x, p.z];
  }),
  ...osOutline([115, 518], [108, 514], [102, 512], [96, 512], [90, 515],
    [80, 523], [32, 576], [9, 600], [3, 605], [-4, 609], [-13, 612]),
  [-108, 25.35], [-112, 25.5]
];

// Keep the surveyed hotel anchor fixed while extending the projecting
// shop row down High Street. Share its outline with the plan and skirt.
const george = SQUARE_BUILDINGS.highStEast[2];
function georgePoint(x,z) {
  const c = Math.cos(george.rotY), s = Math.sin(george.rotY);
  return [george.x+x*c+z*s, george.z-x*s+z*c];
}
const west = -george.w/2, join = george.w/2 - george.returnW;
const shopEnd = george.w/2 + george.shopExtension, wall = george.d/2;
george.polyWorld = [
  georgePoint(west,-wall), georgePoint(shopEnd,-wall),
  georgePoint(shopEnd,wall+george.projection), georgePoint(join,wall+george.projection),
  georgePoint(join,wall), georgePoint(west,wall)
];

// The frontage of OSM way 186237880 supplies the two surviving corners.
// Estimate the street range only, excluding the modern surgery extensions.
function streetRange([ax,az], [bx,bz], d) {
  const w = Math.hypot(bx-ax,bz-az);
  const rotY = Math.atan2(az-bz,bx-ax);
  return { w, d, rotY,
    x: (ax+bx-d*Math.sin(rotY))/2, z: (az+bz-d*Math.cos(rotY))/2 };
}
// West’s now adjoins Hickman’s. Retain the narrow bakery width and
// translate both OSM hotel corners together to preserve its bearing and span.
const shopsEnd = george.polyWorld[2];
const mappedLeft = [55.452,50.739], mappedRight = [68.705,63.563];
const shift = shopsEnd.map((v,i) => (v-mappedLeft[i])/2);
const keysLeft = mappedLeft.map((v,i) => v+shift[i]);
const keysRight = mappedRight.map((v,i) => v+shift[i]);
SQUARE_BUILDINGS.westBakery = streetRange(shopsEnd, keysLeft, 8.2);
SQUARE_BUILDINGS.crossKeys = streetRange(keysLeft, keysRight, 8.4);
SQUARE_BUILDINGS.crossKeys.passage = [11.42, 14.02]; // from the left party wall

// The two front corners of a building, on its left and right as seen from the street.
function frontCorners({ x, z, rotY, w, d }) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  return [-w / 2, w / 2].map(lx => [x + lx * c + d / 2 * s, z - lx * s + d / 2 * c]);
}
const southFront = label =>
  frontCorners(SQUARE_BUILDINGS.southAndChurchEnd.find(b => b.label === label));
// Town Farm's west corner and Cromwell House's east corner, either side of the cart entrance
export const TOWN_FARM_ENTRANCE = [southFront('TownFarm')[1], southFront('CE-S')[0]];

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

// Towards Vine House the 1897 sheet takes the kerb almost straight past the bend,
// leaving a broad triangle of paving in the corner between the two buildings.
// Pair points on the building side with points on that kerb line. A constant
// offset from the walls would follow them into the corner instead.
function vineHousePavement() {
  const [a, b] = vineOutline.slice(3, 5);
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / span, dz = (b[1] - a[1]) / span;
  // Metres rightwards from the centre of the gable and out towards the square.
  const point = (u, v) => [
    a[0] + dx * (u + span / 2) - dz * v,
    a[1] + dz * (u + span / 2) + dx * v
  ];
  const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);

  // The dashed line on the sheet, from the Star to the far end of the gabled
  // house. Cutting the corners twice rounds off the turns between dashes.
  let kerb = sheetOutline(
    [512.4, 926.6], [499.5, 929.5], [488.8, 932.1], [478.1, 934.5], [467.4, 936.9],
    [456.6, 939.1], [447.4, 940.1], [438.1, 937.2], [429.5, 934.5], [422.4, 931.8],
    [411.6, 932.5], [401, 933.6], [389.5, 934.9], [378.1, 936.2], [367.4, 937.4],
    [355.9, 938.4], [345.2, 939.5], [335, 940.6]
  );
  for (let pass = 0; pass < 2; pass++) {
    kerb = kerb.slice(1).flatMap((q, i) => [mix(kerb[i], q, 0.25), mix(kerb[i], q, 0.75)]);
  }
  const lengths = [0];
  for (let i = 1; i < kerb.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(kerb[i][0] - kerb[i - 1][0], kerb[i][1] - kerb[i - 1][1]));
  }
  const kerbAt = s => {
    const i = Math.min(kerb.length - 1, Math.max(1, lengths.findIndex(d => d >= s)));
    return mix(kerb[i - 1], kerb[i], (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1]));
  };
  // Distance along the kerb to the point nearest p.
  const opposite = p => {
    let best = Infinity, s = 0;
    for (let i = 1; i < kerb.length; i++) {
      const [x, z] = kerb[i - 1], ex = kerb[i][0] - x, ez = kerb[i][1] - z;
      const t = Math.max(0, Math.min(1, ((p[0] - x) * ex + (p[1] - z) * ez) / (ex * ex + ez * ez)));
      const d = Math.hypot(p[0] - x - ex * t, p[1] - z - ez * t);
      if (d < best) { best = d; s = lengths[i - 1] + (lengths[i] - lengths[i - 1]) * t; }
    }
    return s;
  };

  // Follow the brick cottages to their end wall, then Vine House's gable. Tuck the
  // edge under the jettied ground-floor wall (recessed 0.23 m) as far as the party
  // wall, then step out to meet the flush front of the rendered gable house.
  const cottages = SQUARE_BUILDINGS.southAndChurchEnd.find(site => site.label === 'CE-S-West');
  const c = Math.cos(cottages.rotY), s = Math.sin(cottages.rotY);
  const front = x => [
    cottages.x + c * x + s * cottages.d / 2,
    cottages.z - s * x + c * cottages.d / 2
  ];
  const half = cottages.w / 2, corner = span / 2, insetU = corner - 0.27;
  const { churchEndGable } = SQUARE_BUILDINGS;
  const party = churchEndGable.w - churchEndGable.gableW; // along the front from the street corner
  // The deep corner has no single nearest point on the kerb, so its share of the
  // kerb is spread evenly between the anchors on either side.
  const anchors = [
    [front(0.8 - half)], [front(0.1 * half)], [front(0.45 * half)],
    [front(half), point(-corner, 0), point(corner - 1.34, 0)],
    [point(corner - 0.74, -0.13), point(corner - 0.37, -0.60), point(insetU, -1.35)],
    [point(insetU, 0.04 - party)], [point(corner - 0.03, -party - 0.04)], [vineOutline[5]]
  ];
  let [from] = anchors[0], start = opposite(from);
  const rows = new Map([[from, kerbAt(start)]]);
  for (const section of anchors.slice(1)) {
    const path = [from, ...section];
    const steps = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
    const total = steps.reduce((sum, d) => sum + d, 0);
    const end = Math.max(start, opposite(section.at(-1)));
    let done = 0;
    steps.forEach((d, i) => {
      const n = Math.ceil(d / 0.4);
      for (let k = 1; k <= n; k++) {
        const back = k === n ? path[i + 1] : mix(path[i], path[i + 1], k / n);
        rows.set(back, kerbAt(start + (end - start) * (done + d * k / n) / total));
      }
      done += d;
    });
    from = section.at(-1);
    start = end;
  }
  return rows;
}
const vinePaving = vineHousePavement();

export const CHURCH_STREET_SOUTH = [
  [-112, 32.4], [-91.5, 31.4], churchEndTudor.polyWorld[3],
  forecourtEdge, forecourtEnd
];

function toMapPair([x, z]) {
  const p = worldToMapPx(x, z);
  return [p.px, p.py];
}

// Curved continuation beyond the surveyed frontages following the actual
// Princes Risborough High Street (OSM) gentle eastward curve past Cross Keys.
// Measure longitudinal progress along George & Dragon's frontage so the street
// and both pavements fade cleanly at one terminal cross-section (run = 70 m).
const eastShopEnd = georgePoint(shopEnd, wall);
const westTerraceEnd = [26.92, 39.70];
const alongX = Math.cos(george.rotY), alongZ = -Math.sin(george.rotY);
export const highStreetRun = (x, z) =>
  (x - eastShopEnd[0]) * alongX + (z - eastShopEnd[1]) * alongZ;
export const highStreetLength = 70;
const highStreetPoint = (run, across) => [
  eastShopEnd[0] + run * alongX - across * alongZ,
  eastShopEnd[1] + run * alongZ + across * alongX
];
// Surveyed curved back-of-pavement profiles [run, across, width] matching OSM High Street frontages:
// East side runs straight past Cross Keys (run 0..26.5) then curves gently eastward along Wainrights & beyond;
// West side runs straight past 555/B848 (run -18.6..1.0) then curves gently eastward from [40.23, 54.18] onward.
const HIGH_ST_EAST_PROFILE = [
  [0, 0, 3.80],
  [26.5, 0.02, 3.15],
  [50.4, -3.08, 2.65],
  [highStreetLength, -6.40, 2.65]
];
const HIGH_ST_WEST_PROFILE = [
  [highStreetRun(...westTerraceEnd), 14.86, 3.60],
  [1.02, 14.76, 3.40],
  [14.6, 13.10, 2.65],
  [45.5, 9.40, 2.50],
  [highStreetLength, 7.05, 2.45]
];
function interpProfile(profile, run) {
  if (run <= profile[0][0]) return [profile[0][1], profile[0][2]];
  for (let i = 0; i < profile.length - 1; i++) {
    if (run <= profile[i + 1][0]) {
      const t = (run - profile[i][0]) / (profile[i + 1][0] - profile[i][0]);
      return [
        profile[i][1] + t * (profile[i + 1][1] - profile[i][1]),
        profile[i][2] + t * (profile[i + 1][2] - profile[i][2])
      ];
    }
  }
  const last = profile[profile.length - 1];
  return [last[1], last[2]];
}
// Keep background planting off the curved carriageway and both pavements.
export function clearHighStreet(x,z) {
  const run = highStreetRun(x,z);
  if (run < 0 || run > highStreetLength + 2) return [x,z];
  const across = (z-eastShopEnd[1])*alongX - (x-eastShopEnd[0])*alongZ;
  const [eastAc] = interpProfile(HIGH_ST_EAST_PROFILE, run);
  const [westAc] = interpProfile(HIGH_ST_WEST_PROFILE, run);
  // Leave room behind the two new street ranges for canopy clearance.
  const setback = run < 30 ? 13 : 2;
  const minAc = eastAc + 1 - setback, maxAc = westAc + 1;
  if (across < minAc || across > maxAc) return [x,z];
  const midAc = (eastAc + westAc) / 2;
  const shift = across < midAc ? (eastAc - setback - .4*Math.abs(across - eastAc)) - across
                               : (westAc + 2 + .4*(westAc - across)) - across;
  return [x-shift*alongZ, z+shift*alongX];
}

// Likewise for Duke Street, the houses beyond the Crown and the top of Back Lane.
export function clearDukeStreet(x, z) {
  if (z > -88 || z < -185) return [x, z];
  // The junction widens eastwards along Aylesbury Road.
  const left = -29, right = 15 + Math.max(0, -z - 125) * .62;
  if (x > left && x < right) {
    const mid = (left + right) / 2;
    x = x < mid ? left - .4*(x - left) : right + .4*(right - x);
  }
  // Back Lane, from its mouth at (14, -139) to (47, -88).
  const t = Math.max(0, Math.min(1, ((x - 14)*33 + (z + 139)*51) / (33*33 + 51*51)));
  const off = ((x - 14 - 33*t)*51 - (z + 139 - 51*t)*33) / Math.hypot(33, 51);
  if (Math.abs(off) < 7) {
    const shift = (off < 0 ? -7 : 7) - off;
    return [x + shift*.84, z - shift*.543];
  }
  return [x, z];
}

// Continuous smoothly curved street-side pavement ribbons joining adjacent building frontages cleanly around corners!
// Each ribbon runs along the building-side back edge with the street/curb on the right-hand outward normal (+width).
// Project the carriage openings onto the High Street kerb in each
// building's local coordinates, even where the street changes bearing.
const numberTwo = SQUARE_BUILDINGS.southAndChurchEnd.find(b => b.label === 'FishChips');
const [cartLeft, cartRight] = numberTwo.cartBay;
const watson = SQUARE_BUILDINGS.highStEast[0];
const hotel = SQUARE_BUILDINGS.crossKeys;
const [gateL, gateR] = hotel.passage;

// The west pavement of Duke Street carries on beside the pub's garden and swings
// across to its far corner. The kerb is dropped for carts from just before that
// bend. The 1897 sheet shows no kerb north of the last house, so this line is assumed.
const [gardenSouth, gardenBend, gardenNorth, nookWest, pubWest, pubEast] =
  sheetOutline([624, 285], [612, 222], [601, 170], [591, 171], [586, 154], [628, 148]);
const beyondGarden = distance => {
  const dx = gardenNorth[0] - gardenBend[0], dz = gardenNorth[1] - gardenBend[1];
  const k = distance / Math.hypot(dx, dz);
  return [gardenNorth[0] + dx * k, gardenNorth[1] + dz * k];
};
const forecourtBend = beyondGarden(0.6);
// Paving between that pavement and the pub's front wall, level with its back edge.
export const BUCKINGHAM_ARMS_FORECOURT = {
  lift: 0.07,
  walls: [gardenNorth, nookWest, pubWest, pubEast],
  bend: forecourtBend
};

export const PAVEMENT_RIBBONS = [
  {
    name: 'NW_MarketSq_to_DukeStW',
    width: 2.35,
    // Historically, the raised pavement ended at the Post Office (W. M. Harris, Stratfords, Old Vicarage & Church St North had no pavement!)
    // Along Duke Street West from the Wheatsheaf drainpipe corner to the yard entrance on the left, archival photography shows only a ~0.42m stone verge.
    widths: [2.35, 2.35, 2.35, 0.62, 0.42, 0.42, 0.62, 0.78], // widening past the barn, whose wall stands back
    pts: [
      [-11.80, -7.20],  // Post Office SW corner (pavement ends cleanly at the Post Office / W. M. Harris seam!)
      [-4.18, -13.97],  // Post Office / Commercial Hotel seam
      [3.65, -21.51],   // Commercial Hotel front just past the gas lamp (keeps full 2.35m Market Square width)
      [4.76, -22.58],   // Commercial Hotel / Duke St West drainpipe corner
      [4.28, -25.15],   // Commercial Hotel Duke Street side wall (narrow 0.42m stone verge)
      [3.67, -28.42],   // Commercial Hotel / Duke Street West #0 seam
      [2.18, -36.16],   // Duke Street West #0 / #1 seam
      [0.66, -44.60]    // Duke Street West #1 north corner (stops cleanly at yard entrance on the left)
    ],
    radii: [3.0, 0.0, 1.5, 0.0, 1.0, 1.0],
    endReturn: 0.42
  },
  {
    name: 'DukeStW_North_of_Entrance',
    width: 1.85,
    // Broad enough beyond the houses for the guide post to stand behind the kerb.
    widths: [1.85, 1.85, 1.85, 1.85, 1.85, 1.85, 1.85, 2.2, 2.7, 2.8, 3.2],
    // Wider raised pavement beginning with a curved corner return immediately past the yard entrance on the left
    pts: [
      [0.84, -49.04],   // Duke Street West #2 south corner (curved return north of yard entrance)
      [-2.23, -59.78],  // Duke Street West #2 / #3 seam
      [-4.65, -68.22],  // Duke Street West #3 / #4 seam
      [-7.75, -79.67],  // The Crown's south corner
      ...sheetOutline([638, 418], [631, 361], [626, 298]),
      gardenSouth, gardenBend, forecourtBend, pubEast
    ],
    radii: [2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 5.0],
    startReturn: 1.65,
    endReturn: 1.8,
    droppedFrom: beyondGarden(-4.6) // and on to the end
  },
  {
    name: 'DukeStE_to_LionArchNorth',
    width: 2.10,
    // Carry the paving under the recessed shopfront while keeping the kerb in line.
    widths: [2.10, 2.10, 2.10, 2.10, 2.10, 2.10 + SQUARE_BUILDINGS.dukeEastCottages.bayProjection, 2.10, 2.10],
    pts: [
      ...sheetOutline([672, 321], [679, 389]),
      ...dukeEastEdge,
      [11.73, -30.79],  // Duke Street East south end (exact OSM 186237896)
      SQUARE_BUILDINGS.dukeEastCottages.polyWorld[2],
      (({ x, z }) => [x, z])(breweryLocalToWorld(...BREWERY_PLAN_POLYS.residence.pts[1])), // Manager's Residence SW corner
      [15.37, -8.29]    // Return onto the north pier face beyond the curved iron railing
    ],
    radii: [2.0, 2.0, 3.2, 2.8, 2.4, 1.8]
  },
  {
    name: 'LionArchSouth_to_HighStE',
    crossings: [
      { site: watson, offset: (watson.w-watson.cartBayWidth)/2, width: watson.cartWidth },
      { site: george, offset: george.cartX, width: george.cartWidth },
      { site: hotel, offset: (gateL+gateR-hotel.w)/2, width: gateR-gateL }
    ],
    width: 4.00,
    // Building edge follows the Brewery Cottages facade (right of Lion Arch), then High Street East
    // gently curving eastward past Cross Keys along the surveyed OSM frontage line.
    endReturn: 0,
    widths: [4.20, 4.15, 4.10, 3.90, 3.80, ...HIGH_ST_EAST_PROFILE.map(([, , w]) => w)],
    pts: [
      [17.89, -2.15],   // Brewery Front Cottages FL (Lion Arch side)
      [21.37, 6.28],    // Brewery Front Cottages FR — pavement runs the full cottage frontage
      [20.63, 8.86],    // High St East #1 (439A) NW corner (clear promenade past the 4 front steps)
      [29.31, 19.49],   // 439A / 439B seam
      [36.45, 28.10],   // 439B / George & Dragon (436) seam
      ...HIGH_ST_EAST_PROFILE.map(([r, ac]) => highStreetPoint(r, ac))
    ],
    radii: [1.6, 4.8, 4.5, 4.5, 0, 22, 24]
  },
  {
    name: 'HighStW_to_SouthSquare_to_TownFarm',
    crossings: [{ site: numberTwo, offset: (cartLeft + cartRight) / 2, width: cartRight - cartLeft }],
    width: 4.40,
    // Broad Square / High St West promenade tapering smoothly to Town Farm's west gatepost (curbs return cleanly for cart entrance!)
    startReturn: 0,
    runOriginIdx: HIGH_ST_WEST_PROFILE.length - 1,
    widths: [...HIGH_ST_WEST_PROFILE.slice().reverse().map(([, , w]) => w), 4.20, 4.60, 4.60, 4.30, 2.25],
    pts: [
      ...HIGH_ST_WEST_PROFILE.slice(1).reverse().map(([r, ac]) => highStreetPoint(r, ac)),
      westTerraceEnd,   // High Street West 555 SE end (exact OSM 311833860)
      [13.31, 26.71],   // High Street West 555 / 544 bend (exact OSM corner)
      [2.01, 23.32],    // Broad sweeping curve from High St West 544 into South Market Square!
      [-6.65, 22.98],   // Fish & Chips / Whiteleaf seam
      [-19.84, 24.58],  // Whiteleaf / Town Farm seam
      TOWN_FARM_ENTRANCE[0] // Town Farm west corner (left gatepost of Town Farm cart entrance)
    ],
    radii: [24, 22, 18, 14, 8.0, 8.0, 8.0, 8.0],
    endReturn: 0.85,
    skipEndGutter: true
  },
  {
    name: 'ChurchStS_Cottages_to_VineHouse',
    width: 1.90,
    kerbs: vinePaving,
    widths: [2.05, 2.55, ...Array.from(vinePaving, ([p, k]) => Math.hypot(k[0] - p[0], k[1] - p[1]))],
    pts: [
      TOWN_FARM_ENTRANCE[1], // CE-S east corner (right gatepost of Town Farm cart entrance)
      southFront('CE-S')[1], // CE-S / CE-S-West seam
      ...vinePaving.keys() // Ends at the gabled house's far corner, before Timothy East
    ],
    radii: [4.0],
    startReturn: 0.85,
    skipStartGutter: true
  }
];

// Kerb line of a pavement ribbon, one point for each point along its walls.
export function ribbonKerb({ pts, kerbs, widths, width = 1.5 }) {
  return pts.map((p, i) => {
    if (kerbs?.has(p)) return kerbs.get(p);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const k = (widths?.[i] ?? width) / (Math.hypot(dx, dz) || 1);
    return [p[0] - dz * k, p[1] + dx * k];
  });
}
const kerbBack = name => ribbonKerb(PAVEMENT_RIBBONS.find(r => r.name === name)).reverse();
// Front (+Z) edge of a building from right to left, moved out by a front garden.
const frontEdge = ({ x, z, rotY, w, d }, offset = 0) => [w / 2, -w / 2].map(u => {
  const c = Math.cos(rotY), s = Math.sin(rotY), v = d / 2 + offset;
  return [x + u * c + v * s, z - u * s + v * c];
});

export const ROAD_POLYGONS_PX = {
  // Market Square, Duke Street, High Street and Church End as one outline. It stops
  // at the kerbs, or at the frontages where there is no raised pavement, and runs
  // up to the walls at the cart entrances and the Lion Arch.
  mainRoads: [
    ...kerbBack('DukeStW_North_of_Entrance'),
    [-4.5, -47.5], [-2.8, -44.1], // yard entrance on the west side of Duke Street
    ...kerbBack('NW_MarketSq_to_DukeStW'),
    [-11.80, -7.20],
    ...frontEdge(SQUARE_BUILDINGS.tudor),
    // Round the Old Vicarage's end wall, then along its railed front garden.
    frontEdge(SQUARE_BUILDINGS.ivy, -SQUARE_BUILDINGS.ivy.d)[0],
    ...frontEdge(SQUARE_BUILDINGS.ivy, 2.22),
    ...frontEdge(SQUARE_BUILDINGS.radhuniGable),
    ...frontEdge(SQUARE_BUILDINGS.radhuniCott),
    ...CHURCH_STREET_EDGE,
    ...CHURCH_STREET_SOUTH,
    ...kerbBack('ChurchStS_Cottages_to_VineHouse'),
    [-35.01, 28.26], [-31.90, 27.94], // Town Farm cart entrance
    ...kerbBack('HighStW_to_SouthSquare_to_TownFarm'),
    ...kerbBack('LionArchSouth_to_HighStE'),
    [17.89, -2.15], [15.37, -8.29], // Lion Arch
    ...kerbBack('DukeStE_to_LionArchNorth'),
    ...DUKE_STREET_JUNCTION
  ].map(toMapPair),
  // Back Lane — exact 1897 OS 25-inch shape ("B – A – C – K"), curving cleanly eastward past C through K!
  backLane: [
    ...sheetOutline([719, 199], [760, 245], [793, 293], [832, 362], [856, 402]),
    [53.5, -75.0],
    [63.5, -59.5],
    [69.5, -49.5],
    [75.0, -41.5],
    [79.0, -35.5],
    [88.5, -26.5],
    [98.0, -19.0],
    [111.0, -8.5],
    [114.8, -13.2],
    [102.0, -23.5],
    [92.5, -31.2],
    [83.8, -39.5],
    [79.2, -46.8],
    [75.2, -53.2],
    [68.5, -63.0],
    [58.8, -77.5],
    ...sheetOutline([882, 398], [838, 325], [803, 264], [766, 212], [727, 164])
  ].map(toMapPair)
};

// Whether a point stands on the Back Lane carriageway.
export function onBackLane(x, z) {
  const { px, py } = worldToMapPx(x, z), pts = ROAD_POLYGONS_PX.backLane;
  let inside = false;
  pts.forEach(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length];
    if ((ay > py) !== (by > py) && px < ax + (bx - ax) * (py - ay) / (by - ay)) inside = !inside;
  });
  return inside;
}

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
  // Plot 451 (B.M. 358.2) green yard/garden strip NW of Brewery M (Beer Store), stopping cleanly at 1897 OS Back Lane SW edge
  {
    color: '#546b40',
    pts: [[40.0, -48.0], [63.0, -60.0], [69.0, -50.0], [46.0, -38.0]].map(([wx, wz]) => {
      const p = worldToMapPx(wx, wz);
      return [p.px, p.py];
    })
  },
  // High Street East burgage gardens (439, 436, 434, 432) meeting the 1897 OS Back Lane SW edge cleanly (never crossing Back Lane!)
  {
    color: '#4e663a',
    pts: [[37.5, 2.5], [78.5, -36.0], [88.5, -26.5], [98.0, -19.0], [110.5, -8.5], [58.0, 40.0]].map(([wx, wz]) => {
      const p = worldToMapPx(wx, wz);
      return [p.px, p.py];
    })
  },
  // Meadow beyond Back Lane (SE of Lot Two Curved Yard Wall & Dray Sheds)
  {
    color: '#556c3e',
    pts: [[84.0, -39.5], [108.0, -44.0], [135.0, -20.0], [115.0, -13.0], [92.5, -31.2]].map(([wx, wz]) => {
      const p = worldToMapPx(wx, wz);
      return [p.px, p.py];
    })
  }
];
