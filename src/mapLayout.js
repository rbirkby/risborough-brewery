// Shared 1910s Ordnance Survey / 1914 Valuation Survey Map Layout
// Derived directly from the Princes Risborough 25-inch OS Map (1024 x 446 px crop).
//
// Scale verification (0.255 m/px):
//   - Market Hall (Ref 509): 36.9 x 31.8 px -> 9.4 m x 8.1 m (exact match to veranda footprint)
//   - Lion Brewery Archway span: 29.0 px -> 7.4 m (exact match between Brewery House & Cottages)
//   - Brewery Plot (Ref 441) Market Sq to Back Lane: 305 px -> 77.8 m (exact match to 1914 survey)
//
// World coordinate system (Three.js):
//   +X = East, -X = West, -Z = North, +Z = South
//   Origin (0, 0) corresponds to map pixel (450, 262) in Market Square beside Market Hall.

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
// Anchored to Market Hall center (-2.04, 0.255) so all Market Square buildings match exact modern sizes & positions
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

const _brewBase = mapToWorld(520, 208);
export const BREWERY_LAYOUT = {
  x: _brewBase.x + 1.080,
  z: _brewBase.z + 1.576,
  rotY: 0.455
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
  residenceWing: { h: 5.40, pts: mapPoly1([[907, 299], [944, 299], [936, 333], [907, 331]]) },

  // Walled Flower Garden on the yard side of the NW rear range (exact 13-vertex angled polygon!)
  garden: {
    h: 1.65,
    pts: mapPoly1([
      [791, 289], [792, 270], [848, 257], [866, 257], [886, 260],
      [907, 260], [1001, 254], [1006, 280], [951, 269], [944, 299],
      [907, 299], [868, 293], [840, 290]
    ]),
    // Exact yard-facing brick boundary wall segments (from Wine/Spirit corner around to Market Place Archway)
    yardWallPts: mapPoly1([
      [791, 289], [792, 270], [848, 257], [866, 257], [886, 260], [907, 260], [1001, 254]
    ])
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
  // Strutt & Parker rear brick wing extending NW behind Michael Graham (bankLink)
  struttRear: {
    h: 5.4,
    pts: [[355, 145], [446, 86], [386, 0], [286, 0]].map(([ox, oy]) => {
      const p = osmToWorld(ox, oy);
      return [p.x, p.z];
    })
  },
  // Stratfords ("The Gables") rear-left L-wing behind the twin-gabled front block
  stratfordsRear: {
    h: 4.9,
    pts: [[229, 232], [280, 185], [308, 215], [257, 262]].map(([ox, oy]) => {
      const p = osmToWorld(ox, oy);
      return [p.x, p.z];
    })
  },
  // The Old Vicarage stepped rear garden wing extending NW behind the hipped Georgian house
  oldVicarageRear1: {
    h: 5.5,
    pts: [[209, 433], [302, 344], [230, 270], [156, 342]].map(([ox, oy]) => {
      const p = osmToWorld(ox, oy);
      return [p.x, p.z];
    })
  },
  oldVicarageRear2: {
    h: 4.8,
    pts: [[178, 398], [218, 360], [158, 282], [118, 320]].map(([ox, oy]) => {
      const p = osmToWorld(ox, oy);
      return [p.x, p.z];
    })
  }
};

// Surrounding Market Square, Duke Street, High Street & Church End Buildings
// West, North-West & South Market Square buildings mapped 1:1 to exact modern OSM positions, sizes & angles;
// East side (Lion Brewery, frontCottages, High St East, Duke St East) preserved untouched for 1914 Brewery!
export const SQUARE_BUILDINGS = {
  // NW Market Square frontage (Duke St corner SW to Church Street) — exact zero-gap historic frontage!
  bank: { x: -2.28, z: -22.67, rotY: 0.765, w: 13.31, d: 6.53 },
  bankLink: { x: -11.537, z: -15.346, rotY: 0.7326, w: 10.468, d: 8.45 },
  tudor: { x: -20.307, z: -6.743, rotY: 0.7326, w: 14.08, d: 7.39 },
  ivy: { x: -24.30, z: 8.50, rotY: 0.768, w: 15.34, d: 7.30 },
  radhuniGable: { x: -31.85, z: 13.57, rotY: 0.335, w: 6.71, d: 6.20 },
  radhuniCott: { x: -42.06, z: 16.89, rotY: 0.330, w: 14.82, d: 8.83 },
  // Creeper-clad whitewashed front-gabled cottage facing straight back ENE up Church Street at the bend (exact Francis Frith photo!)
  churchEndGable: { x: -67.00, z: 32.80, rotY: 1.89, w: 7.80, d: 11.20 },

  // East frontage of Market Square / High Street (100% flush with Lion Arch right pier; shifted +1.91m right leaving 0.96m gap to 439!)
  frontCottages: { x: 26.070, z: -5.824, rotY: -0.9698, w: 11.40, d: 6.60 },
  highStEast: [
    { ...mapToWorld(593, 303), rotY: -1.02, w: 25.0, d: 6.6, h: 6.2, brickType: 'brickWarm', hasAwning: true, isRender: false, label: '439' },
    { ...mapToWorld(644, 382), rotY: -1.00, w: 18.5, d: 6.6, h: 5.3, brickType: 'brickRed', hasAwning: false, isRender: true, label: '436' }
  ],

  // Duke Street West & East frontages heading NNW from Market Square
  dukeWest: [
    { ...mapToWorld(450, 114), rotY: 1.72, w: 12.2, d: 6.8, h: 5.8, isRender: false, hasAwning: false },
    { ...mapToWorld(441, 62), rotY: 1.72, w: 14.5, d: 6.8, h: 5.4, isRender: true, hasAwning: false },
    { ...mapToWorld(433, 10), rotY: 1.72, w: 11.5, d: 6.8, h: 5.6, isRender: false, hasAwning: false }
  ],
  dukeEast: [
    { ...mapToWorld(526, 110), rotY: -1.49, w: 14.0, d: 7.0, h: 5.3, isRender: true, hasAwning: true },
    { ...mapToWorld(520, 50), rotY: -1.49, w: 15.5, d: 7.0, h: 5.7, isRender: false, hasAwning: true },
    { ...mapToWorld(515, 2), rotY: -1.49, w: 11.5, d: 7.0, h: 5.2, isRender: true, hasAwning: false }
  ],

  // Plot 451 range directly north of Brewery NW range
  plot451: { ...mapToWorld(606, 112), rotY: 0.455, w: 29.0, d: 6.2, h: 5.0, isRender: false, hasAwning: false },

  // South side of Market Square, High Street West & Church Street South (exact modern OSM positions & sizes!)
  southAndChurchEnd: [
    // South Market Square — Princes Original Fish & Chips (NE corner of Ref 546)
    { x: -3.05, z: 28.83, rotY: 3.079, w: 9.23, d: 10.75, h: 5.8, isRender: false, hasAwning: true, label: 'FishChips' },
    // South Market Square — The Whiteleaf (wide central building)
    { x: -13.17, z: 30.87, rotY: -3.046, w: 13.12, d: 14.21, h: 6.1, isRender: true, hasAwning: false, label: 'Whiteleaf' },
    // South Market Square — Town Farm (SW corner turning onto Church Street South)
    { x: -25.30, z: 31.56, rotY: -2.865, w: 13.37, d: 11.04, h: 5.6, isRender: false, hasAwning: false, label: 'TownFarm' },
    // Angled High Street West corner shop (Ref 544 turning SE from Fish & Chips)
    { x: 6.47, z: 29.17, rotY: 2.861, w: 11.79, d: 7.87, h: 5.7, isRender: false, hasAwning: true, label: '544' },
    // Continuing High Street West terrace heading SSE (Ref 555)
    { x: 18.20, z: 36.60, rotY: 2.40, w: 19.5, d: 7.6, h: 5.4, isRender: true, hasAwning: true, label: '555' },
    // Church Street South — 2.5-story weathered red-brick corner house & dark timber yard gates (left foreground in Francis Frith photo!)
    { x: -43.03, z: 35.98, rotY: -2.898, w: 15.93, d: 10.75, h: 6.4, isRender: false, hasAwning: false, isChurchStBrickCorner: true, label: 'CE-S' },
    // Continuing Church Street South cottages heading West past the Church End bend
    { ...mapToWorld(122, 412), rotY: Math.PI + 0.04, w: 22.0, d: 7.2, h: 5.0, isRender: false, hasAwning: false, label: 'CE-S2' }
  ]
};

// OS Map Road & Square Polygons (in map pixels, converted to world meters for 3D ground & minimap)
export const ROAD_POLYGONS_PX = {
  // Continuous road network: Market Square + Duke Street + High Street + Church End
  mainRoads: [
    // Duke Street West curb heading South -> NW Market Square curb (wrapping cleanly into Stratfords P courtyard!) -> Church Street North
    [448, -20],
    [469, 164],
    [401, 228],
    [360, 265],
    [386, 285],
    [343, 327],
    [263, 354],
    [70, 374],
    // Church Street South curb heading East -> South Market Square curb (Town Farm / Whiteleaf / Fish & Chips / High St West)
    [70, 400],
    [246, 390],
    [320, 372],
    [370, 358],
    [457, 355],
    [502, 368],
    [588, 466],
    // Across High Street to East curb heading North -> Lion Arch -> Duke Street East curb
    [662, 422],
    [612, 354],
    [564, 282],
    [527, 220],
    [514, 192],
    [504, 100],
    [496, -20]
  ],
  // Back Lane — aligned 1:1 flush between Lot One (Beer Store & Fermenting/Tun) and Lot Two (Stables, Men's Room & Curved Yard Wall)!
  backLane: [
    [722, -60],
    [740, -20],
    [772, 51],
    [788, 84],
    [800, 111],
    [824, 163],
    [895, 225],
    [975, 296],
    [1008, 272],
    [925, 200],
    [845, 153],
    [829, 119],
    [794, 42],
    [785, 22],
    [761, -30],
    [745, -66]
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
  makeFrontPavement(SQUARE_BUILDINGS.churchEndGable, 2.0, 0.0, 1.4),
  // East side of Market Square & High Street East (Manager's Residence + curved wall, Front Cottages right of Lion Arch, High St East 439 & 436)
  { x: 12.860, z: -20.674, rotY: -1.356, w: 13.4, d: 2.1 },
  makeFrontPavement(SQUARE_BUILDINGS.frontCottages, 2.55, 0.0, 0.9),
  ...SQUARE_BUILDINGS.highStEast.map((b) => makeFrontPavement(b, 2.1, 0.0, 0.8)),
  // Duke Street West & East frontages
  ...SQUARE_BUILDINGS.dukeWest.map((b) => makeFrontPavement(b, 1.85, 0.0, 0.8)),
  ...SQUARE_BUILDINGS.dukeEast.map((b) => makeFrontPavement(b, 1.85, 0.0, 0.8)),
  // South Market Square, High Street West & Church Street South (Fish & Chips, Whiteleaf, Town Farm, 544, 555, CE-S, CE-S2)
  ...SQUARE_BUILDINGS.southAndChurchEnd.map((b) => makeFrontPavement(b, 2.1, 0.0, 0.9))
];

// Continuous smoothly curved street-side pavement ribbons joining adjacent building frontages cleanly around corners!
// Each ribbon runs along the building-side back edge with the street/curb on the right-hand outward normal (+width).
export const PAVEMENT_RIBBONS = [
  {
    name: 'NW_MarketSq_to_DukeStW',
    width: 2.35,
    pts: [
      [-48.0, 23.60],   // Church Street North (west end of jettied cottages)
      [-33.8, 18.40],   // Radhuni cottages / gable house seam
      [-25.74, 18.05],  // The Old Vicarage privet hedge SW corner
      [-14.71, 7.39],   // The Old Vicarage privet hedge NE corner (smooth convex curve!)
      [-23.07, 0.71],   // Stratfords / Twin-Gabled Tudor left corner (smooth concave sweep!)
      [-4.82, -15.71],  // Post Office / Commercial Hotel seam
      [4.78, -24.92],   // Commercial Hotel / Duke St West corner (sweeping corner curve!)
      [4.27, -32.21],   // Duke Street West south start
      [-1.85, -70.60]   // Duke Street West north end
    ],
    radii: [3.2, 3.6, 1.8, 3.2, 3.2, 2.8, 3.2]
  },
  {
    name: 'DukeStE_to_LionArchNorth',
    width: 2.10,
    pts: [
      [12.60, -71.90],  // Duke Street East north end
      [16.46, -31.50],  // Duke Street East south end
      [12.46, -27.44],  // Manager's Residence curved wall north corner (shifted with arch!)
      [15.31, -14.35]   // Lion Arch north pier (shifted with arch!)
    ],
    radii: [3.0, 2.8]
  },
  {
    name: 'LionArchSouth_to_HighStE',
    width: 2.35,
    pts: [
      [20.12, -8.66],   // Lion Arch south pier (frontCottages FL — 0.00m gap!)
      [27.11, 1.53],    // Front Cottages + narrow brick yard wall meeting High St East 439 FL
      [40.20, 22.83],   // High St East 439 / 436 seam
      [51.90, 40.50]    // High St East 436 SE end
    ],
    radii: [3.2, 2.8]
  },
  {
    name: 'HighStW_to_SouthSquare_to_ChurchStS',
    width: 2.18,
    pts: [
      [28.20, 40.60],   // High Street West 555 SE end
      [13.45, 27.10],   // High Street West 555 / 544 bend
      [1.90, 23.76],    // Iconic sweeping curve from High St West 544 into Market Square South!
      [-7.32, 23.18],   // Fish & Chips / Whiteleaf seam
      [-20.38, 24.42],  // Whiteleaf / Town Farm seam
      [-33.24, 28.08],  // Town Farm / Church Street South seam
      [-52.30, 32.75]   // Church Street South CE-S west end
    ],
    radii: [4.5, 4.2, 3.4, 3.4, 3.4]
  },
  {
    name: 'ChurchEndGable',
    width: 2.05,
    pts: [
      [-60.24, 35.41],
      [-63.13, 26.68]
    ],
    radii: []
  },
  {
    name: 'ChurchStSFar',
    width: 2.10,
    pts: [
      [-72.60, 34.20],
      [-95.00, 35.10]
    ],
    radii: []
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
