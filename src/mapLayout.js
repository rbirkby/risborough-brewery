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

// Primary Hero Landmarks
export const MARKET_HALL_LAYOUT = {
  ...mapToWorld(442, 263),
  rotY: 0.43,
  verW: 9.4,
  verD: 8.1
};

export const BREWERY_LAYOUT = {
  ...mapToWorld(520, 208),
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

// SE Brewery Range (a, b, c, d, e, f, G) — converges slightly toward NW range as shown on 1914 surveyor's sketch & OS map!
export const BREWERY_SE_LOCAL = {
  lx: 28.5,
  lz: 11.2,
  rotOffset: 0.085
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

// Stables (N), Harness Room (P) & Dray/Cart Sheds (O — 10'x22' return + 115'x16' main) — ACROSS BACK LANE (NE side!)
// Local +X points NE away from Back Lane; Local +Z points SE parallel to Back Lane.
// Anchor (804, 24) puts O's 115ft length dead on the OS map hatched shed (912..962, 0..50) ending flush at the fence (949, 51)!
export const STABLES_YARD_LAYOUT = {
  ...mapToWorld(804, 24),
  rotY: 0.664,
  stablesN:    { xStart: 0.0,   xEnd: 19.51, zStart: -6.71, zEnd: 0.0,   h: 5.49 }, // 64' x 22' x H18'
  harnessP:    { xStart: 0.0,   xEnd: 2.59,  zStart: 0.0,   zEnd: 4.57,  h: 2.74 }, // 8'6" x 15' x H9'
  shedsOReturn:{ xStart: 19.51, xEnd: 22.56, zStart: -6.71, zEnd: 0.0,   h: 3.66 }, // 10' x 22' x H12'
  shedsO:      { xStart: 22.56, xEnd: 27.44, zStart: -6.71, zEnd: 28.34, h: 3.66 }  // 16' x 115' x H12'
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
    ...mapToWorld(290, 272),
    rotY: -0.67,
    w: 27.0,
    d: 5.2
  }
};

// Surrounding Market Square, Duke Street, High Street & Church End Buildings
export const SQUARE_BUILDINGS = {
  // NW diagonal frontage of Market Square (from Duke St corner SW to Church End)
  bank: { ...mapToWorld(434, 178), rotY: 0.72, w: 14.0, d: 7.6 },
  tudor: { ...mapToWorld(391, 216), rotY: 0.72, w: 14.5, d: 7.2 },
  ivy: { ...mapToWorld(353, 249), rotY: 0.72, w: 12.2, d: 6.6 },

  // East frontage of Market Square / High Street (flush with Lion Arch south pier)
  frontCottages: { ...mapToWorld(554, 246), rotY: -1.07, w: 16.5, d: 6.4 },
  highStEast: [
    { ...mapToWorld(600, 314), rotY: -1.02, w: 21.0, d: 6.6, h: 5.6, brickType: 'brickWarm', hasAwning: true, isRender: false, label: '439' },
    { ...mapToWorld(644, 382), rotY: -1.00, w: 18.5, d: 6.6, h: 5.3, brickType: 'brickRed', hasAwning: false, isRender: true, label: '436' }
  ],

  // Duke Street West & East frontages heading NNW from Market Square
  dukeWest: [
    { ...mapToWorld(450, 118), rotY: 1.72, w: 13.0, d: 6.8, h: 5.8, isRender: false, hasAwning: false },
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

  // South side of Market Square, High Street West & Church End
  southAndChurchEnd: [
    // South side of Market Square (Ref 546)
    { ...mapToWorld(432, 378), rotY: Math.PI + 0.16, w: 21.0, d: 7.6, h: 5.8, isRender: false, hasAwning: true, label: '546' },
    { ...mapToWorld(348, 393), rotY: Math.PI + 0.18, w: 21.0, d: 7.6, h: 5.4, isRender: true, hasAwning: false, label: 'S-W' },
    // West side of High Street heading SSE (Refs 544, 555)
    { ...mapToWorld(504, 405), rotY: 2.38, w: 17.5, d: 7.6, h: 5.6, isRender: false, hasAwning: false, label: '544' },
    { ...mapToWorld(558, 446), rotY: 2.38, w: 16.0, d: 7.6, h: 5.4, isRender: true, hasAwning: true, label: '555' },
    // Church End North cottages (Refs 423-426)
    { ...mapToWorld(264, 333), rotY: 0.36, w: 25.0, d: 6.0, h: 4.8, isRender: false, hasAwning: false, label: '423' },
    // Church End South cottages opposite Malthouse
    { ...mapToWorld(255, 410), rotY: Math.PI + 0.10, w: 22.0, d: 7.2, h: 5.1, isRender: true, hasAwning: false, label: 'CE-S' },
    { ...mapToWorld(150, 416), rotY: Math.PI + 0.02, w: 22.0, d: 7.2, h: 5.0, isRender: false, hasAwning: false, label: 'CE-S2' }
  ]
};

// OS Map Road & Square Polygons (in map pixels, converted to world meters for 3D ground & minimap)
export const ROAD_POLYGONS_PX = {
  // Continuous road network: Market Square + Duke Street + High Street + Church End
  mainRoads: [
    // Duke Street West curb heading South -> NW Market Square curb -> Church End North curb
    [448, -20],
    [475, 178],
    [336, 294],
    [310, 326],
    [206, 364],
    [70, 374],
    // Church End South curb heading East -> South Market Square curb -> High St West curb
    [70, 400],
    [215, 394],
    [315, 378],
    [478, 352],
    [522, 388],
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
  // Back Lane (yellow diagonal lane behind Brewery & High Street burgage plots)
  backLane: [
    [728, -20],
    [774, 42],
    [830, 114],
    [910, 210],
    [985, 296],
    [1018, 272],
    [942, 186],
    [860, 92],
    [774, -20]
  ]
};

// Raised flagstone sidewalk strips aligned to dotted pavement lines on the 1910s OS map
export const SIDEWALKS = [
  // NW Market Square (Bank, Tudor Houses, Ivy House)
  { ...mapToWorld(404, 222), rotY: 0.72, w: 45.0, d: 2.3 },
  // East side of Market Square / High Street (Front Cottages, 439, 436)
  { ...mapToWorld(546, 251), rotY: -1.07, w: 17.5, d: 2.1 },
  { ...mapToWorld(588, 321), rotY: -1.02, w: 22.0, d: 2.1 },
  { ...mapToWorld(632, 389), rotY: -1.00, w: 19.0, d: 2.1 },
  // Duke Street West & East sidewalks
  { ...mapToWorld(464, 80), rotY: 1.72, w: 42.0, d: 1.7 },
  { ...mapToWorld(509, 78), rotY: -1.49, w: 42.0, d: 1.7 },
  // South side of Market Square (546 & S-W)
  { ...mapToWorld(392, 369), rotY: Math.PI + 0.17, w: 42.0, d: 2.2 },
  // High Street West sidewalk (544 & 555)
  { ...mapToWorld(526, 405), rotY: 2.38, w: 28.0, d: 2.0 }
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
  // Plot 451 (B.M. 358.2) green yard/garden strip NW of Brewery M (Beer Store)
  {
    color: '#546b40',
    pts: [[645, 58], [748, 10], [776, 48], [662, 102]]
  },
  // High Street East burgage gardens (439, 436, 434, 432) reaching Back Lane
  {
    color: '#4e663a',
    pts: [[598, 258], [802, 114], [912, 232], [682, 420]]
  },
  // Meadow beyond Back Lane (SE of the Brewery Stables & Cart Yard)
  {
    color: '#556c3e',
    pts: [[846, 76], [960, 52], [1055, 175], [965, 210]]
  }
];
