import * as THREE from 'three';
import {
  mapToWorld,
  breweryLocalToWorld,
  brewerySeLocalToWorld,
  stablesLocalToWorld,
  BREWERY_LAYOUT,
  BREWERY_PLAN_POLYS,
  STABLES_PLAN_POLYS,
  BREWERY_YARD_SHIFT,
  LION_ARCH_LOCAL,
  maltLocalToWorld
} from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';

const vMap = (px, py, y) => {
  const p = mapToWorld(px, py);
  return new THREE.Vector3(p.x, y, p.z);
};

const vBrew = (lx, y, lz) => {
  const p = breweryLocalToWorld(lx, lz);
  return new THREE.Vector3(p.x, y, p.z);
};

// Shifted brewery yard helper (tracks BREWERY_YARD_SHIFT automatically so camera stays centered in the yard!)
const vYard = (lx, y, lz) => vBrew(lx + BREWERY_YARD_SHIFT.x, y, lz + BREWERY_YARD_SHIFT.z);

// Rotated Lion Arch centerline helper (tracks LION_ARCH_LOCAL.lx/lz/rotY so camera passes dead center through the arch!)
const vArch = (ax, y, az) => {
  const c = Math.cos(LION_ARCH_LOCAL.rotY);
  const s = Math.sin(LION_ARCH_LOCAL.rotY);
  return vBrew(
    LION_ARCH_LOCAL.lx + ax * c + az * s,
    y,
    LION_ARCH_LOCAL.lz - ax * s + az * c
  );
};

const vBrewSe = (sx, y, sz) => {
  const p = brewerySeLocalToWorld(sx, sz);
  return new THREE.Vector3(p.x, y, p.z);
};

const vStables = (nx, y, nz) => {
  const p = stablesLocalToWorld(nx, nz);
  return new THREE.Vector3(p.x, y, p.z);
};

// Malthouse hall local helper (X = width across gable, Z = length along ridge toward +Z entrance gable)
const vMalt = (lx, y, lz) => {
  const p = maltLocalToWorld(lx, lz);
  return new THREE.Vector3(p.x, y, p.z);
};

// Curated Historic & Postcard Viewpoints aligned to the 1910s OS Map, 1914 Survey & Edwardian Postcards!
export const VIEWPOINTS = [
  {
    id: 'postcard',
    name: 'Postcard: Market Square Wide',
    subtitle: 'Historic wide postcard — Tudor Houses, Market House, The Wheatsheaf, Duke St & Lion Arch',
    mode: 'walk',
    pos: new THREE.Vector3(8.2, 1.90, 21.8),
    lookAt: new THREE.Vector3(0.5, 4.4, -12.0),
    fov: 50
  },
  {
    id: 'postcard-west',
    name: 'Postcard: Market Place West',
    subtitle: 'Lloyd Linslade postcard — Old Vicarage hedge on left, Market House center, Lion Arch & 60ft Chimney right',
    mode: 'walk',
    pos: new THREE.Vector3(-23.2, 1.80, 19.6),
    lookAt: new THREE.Vector3(-2.5, 4.4, -4.5),
    fov: 38
  },
  {
    id: 'postcard-south',
    name: 'Postcard: Market Place South',
    subtitle: 'Historic Bucks postcard — Market House left-center, Lion Arch, Brewhouse Chimney & East Cottage right',
    mode: 'walk',
    pos: new THREE.Vector3(-9.8, 1.78, 13.8),
    lookAt: new THREE.Vector3(5.0, 4.5, -3.5),
    fov: 42
  },
  {
    id: 'postcard-harris',
    name: 'Postcard: W. M. Harris & Post Office',
    subtitle: 'Archival facade postcard — Twin-Gabled Tudor House, W. M. Harris trap entrance, Post Office & Market House corner',
    mode: 'walk',
    pos: new THREE.Vector3(-8.6, 1.85, 7.6),
    lookAt: new THREE.Vector3(-16.0, 3.6, -5.8),
    fov: 44
  },
  {
    id: 'postcard-highst',
    name: 'Postcard: High Street Approach',
    subtitle: 'Historic High Street mouth — curved curbs foreground, Tudor Houses left, Market House center & The Wheatsheaf right',
    mode: 'walk',
    pos: new THREE.Vector3(14.8, 1.85, 22.8),
    lookAt: new THREE.Vector3(-1.5, 4.4, -10.5),
    fov: 44
  },
  {
    id: 'lionarch',
    name: 'Beneath the Lion Arch',
    subtitle: 'Red brick archway, red terra cotta lion & solid panelled carriage doors',
    mode: 'walk',
    pos: vArch(-8.8, 1.72, 0.0),
    lookAt: vArch(0.0, 4.8, 0.0)
  },
  {
    id: 'breweryyard',
    name: 'Inside the Brewery Yard',
    subtitle: 'Denner Hill stone yard, angled walled Flower Garden, rounded Copper Room, 4-story Brewhouse with Arches & Back Lane gates',
    mode: 'walk',
    pos: vYard(23.5, 1.72, -1.0),
    lookAt: vYard(44.5, 6.2, 2.0)
  },
  {
    id: 'stables',
    name: 'Rear Stables & Dray Sheds',
    subtitle: 'Lot Two across Back Lane — 7-Stall Stables & Sack Hoist Staging, Cart Shed, Store Room, Sugar Store, Coopers Shop & Dray Sheds',
    mode: 'walk',
    pos: vStables(2.5, 2.05, 12.8),
    lookAt: vStables(20.0, 3.6, 5.5)
  },
  {
    id: 'malthouse',
    name: 'Malthouse & Kiln',
    subtitle: 'Church End (Ref 443) — Brick malthouse with working barley sack hoist and circular malt kiln',
    mode: 'walk',
    pos: vMalt(-16.0, 2.2, 29.0),
    lookAt: vMalt(-1.0, 8.8, 0.5),
    fov: 52
  },
  {
    id: 'aerial',
    name: 'Aerial View',
    subtitle: 'North-up bird’s-eye orbit over Market Square, Brewery, Back Lane & Stables',
    mode: 'aerial',
    target: vMap(560, 195, 2.0),
    radius: 185,
    theta: 0.0,
    phi: 0.34
  },
  {
    id: 'grandtour',
    name: 'Grand Tour',
    subtitle: 'Aerial overview → Market House & Adcock’s → Lion Brewery & Stable Yard → High St (George & Dragon & Cross Keys) → Church St → Repeat',
    mode: 'tour',
    fov: 55
  }
];

// Elevate every walk-mode viewpoint onto the real Princes Risborough 1m LiDAR topography
for (const vp of VIEWPOINTS) {
  if (vp.mode === 'walk') {
    if (vp.pos) vp.pos.y += getTerrainHeight(vp.pos.x, vp.pos.z);
    if (vp.lookAt) vp.lookAt.y += getTerrainHeight(vp.lookAt.x, vp.lookAt.z);
  }
}

export function createWalkerController(camera, domElement, colliders, onViewChange, tourCallbacks = {}) {
  const EYE_HEIGHT = 1.70;
  const WALK_SPEED = 5.4;
  const RUN_SPEED = 9.8;

  let mode = 'walk'; // 'walk' | 'aerial' | 'tour'
  let yaw = 0;
  let pitch = 0;
  let bobTimer = 0;

  // Aerial orbit state
  const aerialTarget = new THREE.Vector3(10, 2, -8);
  let aerialRadius = 74;
  let aerialTheta = 0.62;
  let aerialPhi = 0.72;

  // Smooth transition state between viewpoints
  let transition = null;
  let targetFov = 50;

  // =========================================================================
  // CINEMATIC GRAND TOUR TIMELINE (Continuous C2 Splines + Steadicam Damping:
  // Aerial → Market House / W. M. Harris → Brewery Yard → Stable Yard [gates open!]
  // → Return → Aerial 5s pause on subsequent loops → Repeat)
  // =========================================================================
  const AERIAL_POS = new THREE.Vector3(14.0, 88.0, 52.0);
  const AERIAL_LOOK = new THREE.Vector3(18.0, 2.0, -12.0);
  const MS_START_POS = new THREE.Vector3(-12.2, 1.75, 4.2);
  const MS_START_LOOK = new THREE.Vector3(-7.5, 3.2, -3.5);
  const LION_APPROACH_POS = vArch(-7.5, 1.75, 0.0);
  const LION_APPROACH_LOOK = vArch(0.0, 3.6, 0.0);
  const STABLE_CENTER_POS = vStables(10.8, 1.78, 10.6);
  const STABLE_ARRIVE_LOOK = vStables(11.5, 2.0, -0.5);
  const STABLE_EXIT_LOOK = vStables(-1.5, 1.85, 12.75);
  const MS_RETURN_POS = new THREE.Vector3(4.2, 1.85, -3.5);
  const MS_RETURN_LOOK = new THREE.Vector3(-4.0, 3.6, -1.5);

  const liftPtToTerrain = (v) => (
    v.y < 12.0 ? new THREE.Vector3(v.x, v.y + getTerrainHeight(v.x, v.z), v.z) : v.clone()
  );
  const makeCurve = (pts) => new THREE.CatmullRomCurve3(pts.map(liftPtToTerrain), false, 'centripetal', 0.5);
  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const easeInOutSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);

  // Build a smooth C1-continuous time-warp lookup table mapping normalized time [0..1] -> curve u [0..1]
  // according to a smooth desired speed profile speedFn(u) (faster during high flight, calm walking pace on ground!)
  const buildSmoothWarp = (speedFn, samples = 240) => {
    const cumTime = [0];
    for (let i = 1; i <= samples; i++) {
      const uMid = (i - 0.5) / samples;
      const spd = Math.max(0.08, speedFn(uMid));
      cumTime.push(cumTime[i - 1] + (1 / samples) / spd);
    }
    const total = cumTime[samples];
    for (let i = 0; i <= samples; i++) cumTime[i] /= total;
    return (tNorm) => {
      const t = Math.max(0, Math.min(1, tNorm));
      let lo = 0, hi = samples;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (cumTime[mid] <= t) lo = mid;
        else hi = mid;
      }
      const span = cumTime[hi] - cumTime[lo] || 1;
      const frac = (t - cumTime[lo]) / span;
      return (lo + frac) / samples;
    };
  };

  // Compute approximate arc-length fraction u in [0..1] of a waypoint index along a polyline
  const waypointFraction = (pts, idx) => {
    let total = 0, atIdx = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = pts[i].distanceTo(pts[i - 1]);
      total += d;
      if (i <= idx) atIdx += d;
    }
    return total > 0 ? atIdx / total : 0;
  };

  // The two gates are offset across Back Lane. Work from their surveyed
  // jambs in each site's own coordinates (the brewery polygons already
  // include the yard shift). Share these points on the way back.
  const north = BREWERY_PLAN_POLYS.beerStore.pts[0];
  const south = BREWERY_PLAN_POLYS.fermenting.pts[3];
  const gateX = (north[0] + south[0]) / 2;
  const gateZ = (north[1] + south[1]) / 2;
  const stableZ = (STABLES_PLAN_POLYS.mensRoom.pts[1][1] +
    STABLES_PLAN_POLYS.yard.curvedWallPts.at(-1)[1]) / 2;
  const yardPassage = [
    LION_APPROACH_POS,
    vArch(0, 1.75, 0),
    vArch(5.5, 1.75, 0),
    vYard(14, 1.75, 0.3),
    vBrew(23.5, 1.75, 0.95),
    vBrew(30.5, 1.75, 1.05), // Between the loaded dray and the brewhouse
    vBrew(39.5, 1.75, 0.6),
    vBrew(49, 1.75, 1.1),
    vBrew(gateX - 9, 1.75, gateZ - 0.55),
    vBrew(gateX - 3, 1.75, gateZ - 0.22),
    vBrew(gateX, 1.75, gateZ),
    vStables(-3, 1.75, stableZ),
    vStables(3.8, 1.75, stableZ),
    STABLE_CENTER_POS
  ];

  // ONE unified C2-continuous outbound path: Aerial -> Descent -> Market House (W. M. Harris / Post Office) ->
  // Duke Street (Samuel Adcock's shopfront) -> Lion Arch -> Brewery Yard -> Back Lane -> Stable Yard!
  const outboundPosPts = [
    AERIAL_POS,                               // 0: Aerial overview
    new THREE.Vector3(-2.0, 44.0, 28.0),      // 1: Mid descent
    new THREE.Vector3(-10.5, 13.0, 14.0),     // 2: Low descent into Market Square
    MS_START_POS,                             // 3: Ground arrival SW of Market House
    new THREE.Vector3(-11.8, 1.75, -1.0),     // 4: Between Market House & Stratfords
    new THREE.Vector3(-9.8, 1.75, -5.3),      // 5: Passing W. M. Harris entrance & horse trap
    new THREE.Vector3(-5.9, 1.75, -9.8),      // 6: Passing Princes Risborough Post Office
    new THREE.Vector3(1.5, 1.75, -11.6),      // 7: Rounding NE side of Market House
    new THREE.Vector3(5.8, 1.75, -17.5),      // 8: Entering mouth of Duke Street toward Adcock's
    new THREE.Vector3(5.9, 1.75, -23.5),      // 9: Opposite Samuel Adcock's shopfront & striped awning
    new THREE.Vector3(6.8, 1.75, -26.8),      // 10: Gentle sweep past Adcock's north bay
    new THREE.Vector3(8.2, 1.75, -22.8),      // 11: Curving smoothly back down Duke Street past Adcock's
    new THREE.Vector3(8.5, 1.75, -15.8),      // 12: Gliding past the Manager's Residence
    new THREE.Vector3(9.0, 1.75, -9.0),       // 13: Sweeping smoothly onto Lion Arch
    ...yardPassage                            // 14..27: Lion Arch -> Brewery Yard -> Back Lane -> Stable Yard
  ];
  const outboundLookPts = [
    AERIAL_LOOK,
    new THREE.Vector3(4.0, 5.5, -5.5),
    new THREE.Vector3(-6.5, 3.6, -4.0),
    MS_START_LOOK,
    new THREE.Vector3(-13.8, 2.0, -7.8),      // W. M. Harris entrance & horse trap
    new THREE.Vector3(-12.6, 2.2, -9.2),      // Post Office bow window & doorway sign
    new THREE.Vector3(-3.0, 3.0, -14.5),      // Commercial Hotel & Duke St corner
    new THREE.Vector3(8.5, 3.0, -21.5),       // Sweeping into Duke Street toward Adcock's
    new THREE.Vector3(11.8, 2.8, -24.0),      // Adcock's frontage & part-open striped awning
    new THREE.Vector3(11.9, 2.7, -25.4),      // Directly admiring Samuel Adcock's bays & awning
    new THREE.Vector3(11.9, 2.7, -25.6),      // Holding Adcock's frontage while rounding the loop
    new THREE.Vector3(12.2, 2.9, -20.5),      // Glancing back across Adcock's & Manager's House
    new THREE.Vector3(14.2, 3.2, -10.5),      // Manager's Residence & Lion Brewery facade
    LION_APPROACH_LOOK,                       // Sweeping onto Lion Arch
    LION_APPROACH_LOOK,
    vArch(12.0, 2.5, 0.0),
    vYard(20.0, 2.5, -0.2),
    vYard(28.0, 2.6, -0.4),
    vYard(36.0, 3.2, -0.2),
    vYard(44.0, 4.0, -0.2),
    vYard(52.0, 4.2, -0.5),
    vBrew(gateX, 3.0, gateZ),
    vStables(-3, 2.2, stableZ),
    vStables(-0.3, 1.8, stableZ),               // Watching Stable Yard gates swing open!
    vStables(3.5, 1.9, 12.6),
    vStables(8.5, 2.0, 11.2),
    vStables(11.2, 2.0, 4.0),
    STABLE_ARRIVE_LOOK
  ];

  const uGroundStart = waypointFraction(outboundPosPts, 3);
  const uAdcockStart = waypointFraction(outboundPosPts, 8);
  const uAdcockEnd = waypointFraction(outboundPosPts, 11);
  const uLionStart = waypointFraction(outboundPosPts, 13);
  const uStableGateTrigger = waypointFraction(outboundPosPts, 22);

  const outboundWarp = buildSmoothWarp((u) => {
    // Gentle ease-in out of Aerial View, brisk smooth aerial descent, calm ground walking pace
    // with an unhurried glance past Adcock's, then soft ease-out into Stable Yard!
    const startRamp = 0.25 + 0.75 * smoothstep(0.0, 0.06, u);
    const aerialBoost = 1.0 + 1.85 * (1.0 - smoothstep(uGroundStart * 0.55, uGroundStart * 1.08, u));
    const adcockGlide = 1.0 - 0.22 * smoothstep(uAdcockStart - 0.02, uAdcockStart + 0.02, u) * (1.0 - smoothstep(uAdcockEnd - 0.01, uAdcockEnd + 0.03, u));
    const endRamp = 0.22 + 0.78 * (1.0 - smoothstep(0.92, 1.0, u));
    return startRamp * aerialBoost * adcockGlide * endRamp;
  });

  // ONE unified C2-continuous return path: Stable Yard -> Stable Gates -> Back Lane -> Brewery Yard ->
  // Lion Arch -> High Street SE (The George & Dragon, Owen West's Bakery & The Cross Keys Hotel) ->
  // High Street NW -> Market Square -> Church Street Vista (Old Vicarage climbers) -> Smooth Aerial Rise!
  const returnPosPts = [
    ...yardPassage.slice().reverse(),         // 0..13: Exiting Stable Yard -> Brewery Yard -> Lion Arch
    new THREE.Vector3(12.2, 1.80, 4.4),       // 14: Sweeping cleanly past Market House's SE side toward High St
    new THREE.Vector3(17.6, 1.80, 17.6),      // 15: Entering High Street past Dr. Watson's & T. Jones
    new THREE.Vector3(25.8, 1.82, 29.6),      // 16: Approaching The George & Dragon
    new THREE.Vector3(34.6, 1.82, 40.4),      // 17: Across from The George & Dragon coaching inn & hanging sign
    new THREE.Vector3(40.8, 1.82, 47.4),      // 18: Passing The George & Dragon's projecting shops
    new THREE.Vector3(44.6, 1.82, 51.6),      // 19: Opposite Owen West's Bakery & V-shaped Hovis sign
    new THREE.Vector3(53.1, 1.85, 59.5),      // 20: Opposite The Cross Keys Hotel frontage & hanging sign
    new THREE.Vector3(59.1, 1.85, 64.6),      // 21: Passing Cross Keys' right wing & corner drainpipe
    new THREE.Vector3(62.8, 1.85, 66.8),      // 22: Sweeping turnaround across curved open High St carriageway
    new THREE.Vector3(62.4, 1.85, 64.0),      // 23: Turning back NW toward Cross Keys & High Street vista
    new THREE.Vector3(54.4, 1.85, 58.2),      // 24: Returning NW past Cross Keys & Owen West's Bakery
    new THREE.Vector3(37.4, 1.82, 38.6),      // 25: Gliding back up High Street past The George & Dragon
    new THREE.Vector3(20.2, 1.82, 18.6),      // 26: Re-entering Market Square from High Street
    new THREE.Vector3(10.2, 1.82, 10.8),      // 27: Sweeping across South Market Square
    new THREE.Vector3(2.2, 1.85, 11.4),       // 28: Entering south side of Market Square
    new THREE.Vector3(-5.8, 1.88, 14.2),      // 29: Framing Church Street with The Old Vicarage climbers on the right!
    new THREE.Vector3(-11.6, 1.95, 15.0),     // 30: Lingering look straight down Church Street before rising
    new THREE.Vector3(-6.0, 17.5, 20.5),      // 31: Smooth curved climb cleanly clear of South Square roofs
    new THREE.Vector3(4.5, 48.0, 38.0),       // 32: Mid aerial rise
    AERIAL_POS                                // 33: Aerial overview
  ];
  const returnLookPts = [
    STABLE_EXIT_LOOK,
    vBrew(gateX, 2.0, gateZ),
    vBrew(gateX - 4, 2.2, gateZ),
    vYard(58.0, 2.5, -0.8),
    vYard(48.0, 2.8, -1.2),
    vYard(40.0, 3.0, -1.2),
    vYard(30.0, 2.6, -0.8),
    vYard(20.0, 2.4, -0.2),
    vYard(10.0, 2.4, 0.0),
    vArch(4.0, 2.6, 0.0),
    vArch(0.0, 2.6, 0.0),
    vArch(-6.0, 2.8, 0.0),
    new THREE.Vector3(6.0, 3.2, 2.5),         // Exiting Lion Arch into Market Square
    new THREE.Vector3(16.0, 3.4, 9.0),        // Turning SE toward High Street
    new THREE.Vector3(23.0, 3.4, 15.0),       // Looking down High Street East
    new THREE.Vector3(31.0, 3.5, 25.0),       // Dr. Watson's, T. Jones & George & Dragon ahead
    new THREE.Vector3(41.2, 3.5, 33.8),       // Framing The George & Dragon & hanging sign
    new THREE.Vector3(42.5, 3.4, 34.8),       // Admiring The George & Dragon coaching inn facade
    new THREE.Vector3(48.5, 3.3, 42.8),       // Sweeping across George & Dragon shops toward West's Bakery
    new THREE.Vector3(51.2, 3.8, 45.9),       // Admiring Owen West's Bakery & V-shaped gilt Hovis sign
    new THREE.Vector3(59.1, 3.6, 54.0),       // Framing The Cross Keys Hotel frontage, ivy & hanging sign
    new THREE.Vector3(61.5, 3.7, 56.0),       // Cross Keys right wing, half-hip roof & corner drainpipe
    new THREE.Vector3(59.5, 3.8, 54.5),       // Sweeping back across Cross Keys during turnaround
    new THREE.Vector3(51.5, 3.7, 46.5),       // Looking back NW toward West's Bakery & High Street
    new THREE.Vector3(43.0, 3.6, 37.0),       // Returning NW past Cross Keys, Hovis sign & George & Dragon
    new THREE.Vector3(22.0, 3.8, 20.0),       // Classic Edwardian High Street vista up toward Market Square
    new THREE.Vector3(4.0, 3.6, 8.0),         // Market House coming back into view
    new THREE.Vector3(-6.0, 3.4, 8.5),        // Sweeping across South Market Square
    new THREE.Vector3(-20.0, 3.4, 13.0),      // Sweeping onto The Old Vicarage (climbers) & Church St
    new THREE.Vector3(-46.0, 3.5, 24.5),      // Looking down Church Street with Old Vicarage climbers on the right!
    new THREE.Vector3(-56.0, 3.6, 28.5),      // Full Church Street vista held gently as climb begins
    new THREE.Vector3(-14.0, 4.5, 10.0),
    new THREE.Vector3(8.0, 3.0, -5.0),
    AERIAL_LOOK
  ];

  const uReturnCloseGates = waypointFraction(returnPosPts, 5);
  const uReturnHighSt = waypointFraction(returnPosPts, 15);
  const uReturnCrossKeys = waypointFraction(returnPosPts, 19);
  const uReturnHighStBack = waypointFraction(returnPosPts, 23);
  const uReturnChurchStVista = waypointFraction(returnPosPts, 28);
  const uReturnRiseStart = waypointFraction(returnPosPts, 30);

  const returnWarp = buildSmoothWarp((u) => {
    const startRamp = 0.22 + 0.78 * smoothstep(0.0, 0.06, u);
    // Slightly unhurried pace past The George & Dragon, West's Bakery & Cross Keys Hotel
    const highStGlide = 1.0 - 0.18 * smoothstep(uReturnHighSt - 0.02, uReturnHighSt + 0.02, u) * (1.0 - smoothstep(uReturnHighStBack - 0.01, uReturnHighStBack + 0.03, u));
    // Slight unhurried slow-down while gazing down Church Street before smoothly accelerating up into the Aerial View!
    const churchStPause = 1.0 - 0.35 * smoothstep(uReturnChurchStVista - 0.04, uReturnChurchStVista + 0.03, u) * (1.0 - smoothstep(uReturnRiseStart - 0.01, uReturnRiseStart + 0.05, u));
    const aerialBoost = 1.0 + 1.85 * smoothstep(uReturnRiseStart, Math.min(0.96, uReturnRiseStart + 0.14), u);
    const endRamp = 0.22 + 0.78 * (1.0 - smoothstep(0.92, 1.0, u));
    return startRamp * highStGlide * churchStPause * aerialBoost * endRamp;
  });

  const TOUR_STAGES = [
    {
      name: 'outbound',
      duration: 52.0,
      warp: outboundWarp,
      syncLook: true,
      caption: 'Grand Tour — Descending into Market Square toward the Market House & W. M. Harris',
      posCurve: makeCurve(outboundPosPts),
      lookCurve: makeCurve(outboundLookPts)
    },
    {
      name: 'stableYardLookAround',
      duration: 11.5,
      ease: easeInOutSine,
      caption: 'Grand Tour — Looking around the Stable Yard, Shire Horses & Dray Sheds',
      posCurve: makeCurve([
        STABLE_CENTER_POS,
        vStables(11.7, 1.78, 9.7),
        vStables(12.0, 1.78, 11.2),
        STABLE_CENTER_POS
      ]),
      lookCurve: makeCurve([
        STABLE_ARRIVE_LOOK,
        vStables(21.5, 2.4, 2.2),
        vStables(25.5, 2.0, 16.5),
        vStables(10.0, 1.9, 23.0),
        STABLE_EXIT_LOOK
      ])
    },
    {
      name: 'returnJourney',
      duration: 64.0,
      warp: returnWarp,
      syncLook: true,
      caption: 'Grand Tour — Returning through the Brewery Yard back into Market Square',
      posCurve: makeCurve(returnPosPts),
      lookCurve: makeCurve(returnLookPts)
    },
    {
      name: 'aerialPause',
      duration: 5.0,
      caption: 'Grand Tour — Aerial View (pausing 5 seconds before repeating…)',
      holdPos: AERIAL_POS,
      holdLook: AERIAL_LOOK
    }
  ];

  const tourState = {
    stageIdx: 0,
    stageTime: 0,
    openedStableGatesThisLoop: false,
    closedStableGatesThisLoop: false,
    lastCaption: '',
    lastWasHigh: false
  };
  const tmpTourPos = new THREE.Vector3();
  const tmpTourLook = new THREE.Vector3();
  const smoothedTourPos = new THREE.Vector3();
  const smoothedTourLook = new THREE.Vector3();
  const tmpTourTargetQuat = new THREE.Quaternion();

  function exitTourToManual() {
    if (mode !== 'tour') return;
    targetFov = 50;
    transition = null;
    if (camera.position.y > 18) {
      mode = 'aerial';
      aerialTarget.copy(AERIAL_LOOK);
      const off = camera.position.clone().sub(aerialTarget);
      aerialRadius = Math.max(22, Math.min(220, off.length()));
      aerialPhi = Math.max(0.18, Math.min(1.38, Math.acos(Math.max(-1, Math.min(1, off.y / aerialRadius)))));
      aerialTheta = Math.atan2(off.x, off.z);
    } else {
      mode = 'walk';
      euler.setFromQuaternion(camera.quaternion, 'YXZ');
      yaw = euler.y;
      pitch = Math.max(-1.25, Math.min(1.25, euler.x));
    }
    tourCallbacks.onDynamicAltitude?.(mode === 'aerial');
    tourCallbacks.onTourExit?.(mode);
    if (tourCallbacks.setStableGatesOpen) tourCallbacks.setStableGatesOpen(true, false);
  }

  function startGrandTour() {
    mode = 'tour';
    if (document.pointerLockElement === domElement) {
      document.exitPointerLock();
    }
    // Start moving immediately from the initial aerial shot (only pause 5s on subsequent aerial views!)
    tourState.stageIdx = 0;
    tourState.stageTime = 0;
    tourState.openedStableGatesThisLoop = false;
    tourState.closedStableGatesThisLoop = false;
    tourState.lastCaption = '';
    tourState.lastWasHigh = true;

    smoothedTourPos.copy(AERIAL_POS);
    smoothedTourLook.copy(AERIAL_LOOK);

    // Ensure Lion Arch gates are open and Stable Yard gates start closed so they swing open dramatically on arrival!
    if (tourCallbacks.setLionGatesOpen) tourCallbacks.setLionGatesOpen(true);
    if (tourCallbacks.setStableGatesOpen) tourCallbacks.setStableGatesOpen(false, true);
    if (tourCallbacks.onDynamicAltitude) tourCallbacks.onDynamicAltitude(true);

    // A straight flight from an arbitrary walking position can cut through
    // a roof. Start at the aerial shot even when launched from the menu.
    transition = null;
    camera.position.copy(AERIAL_POS);
    camera.lookAt(AERIAL_LOOK);
  }

  // Input state
  const keys = new Set();
  let isDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let isPointerLocked = false;
  const isMobile = Boolean(tourCallbacks.isMobile);

  // Touch: virtual joystick (move) + finger drag look
  const joystick = { active: false, dx: 0, dy: 0, pointerId: null };
  const lookTouch = { active: false, pointerId: null, lastX: 0, lastY: 0 };
  const joyEl = document.getElementById('joystick');
  const joyKnob = document.getElementById('joystick-knob');
  const joyRadius = 54;

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpLookMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();

  function computeYawPitchFromLookAt(fromPos, targetPos) {
    tmpLookMat.lookAt(fromPos, targetPos, new THREE.Vector3(0, 1, 0));
    tmpQuat.setFromRotationMatrix(tmpLookMat);
    euler.setFromQuaternion(tmpQuat, 'YXZ');
    return { yaw: euler.y, pitch: Math.max(-1.25, Math.min(1.25, euler.x)) };
  }

  function goToViewpoint(id, instant = false) {
    const vp = VIEWPOINTS.find((v) => v.id === id) || VIEWPOINTS[0];
    if (vp.mode === 'tour') instant = true;
    targetFov = vp.fov || 50;
    if (instant && Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    if (vp.mode === 'tour') {
      startGrandTour();
      if (onViewChange) onViewChange(vp, instant);
      tourState.lastCaption = TOUR_STAGES[0].caption;
      tourCallbacks.onTourStatus?.(tourState.lastCaption);
      return;
    }

    // Leaving Grand Tour: restore Stable Yard gates to open for free exploration
    if (mode === 'tour' && tourCallbacks.setStableGatesOpen) {
      tourCallbacks.setStableGatesOpen(true, false);
    }

    if (vp.mode === 'aerial') {
      mode = 'aerial';
      if (document.pointerLockElement === domElement) {
        document.exitPointerLock();
      }
      aerialTarget.copy(vp.target);
      aerialRadius = vp.radius;
      aerialTheta = vp.theta;
      aerialPhi = vp.phi;

      const destPos = new THREE.Vector3(
        aerialTarget.x + aerialRadius * Math.sin(aerialPhi) * Math.sin(aerialTheta),
        aerialTarget.y + aerialRadius * Math.cos(aerialPhi),
        aerialTarget.z + aerialRadius * Math.sin(aerialPhi) * Math.cos(aerialTheta)
      );
      if (instant) {
        camera.position.copy(destPos);
        camera.lookAt(aerialTarget);
        transition = null;
      } else {
        transition = {
          t: 0,
          duration: 1.15,
          startPos: camera.position.clone(),
          endPos: destPos,
          startQuat: camera.quaternion.clone(),
          endQuat: new THREE.Quaternion().setFromRotationMatrix(
            new THREE.Matrix4().lookAt(destPos, aerialTarget, new THREE.Vector3(0, 1, 0))
          )
        };
      }
    } else {
      mode = 'walk';
      const angles = computeYawPitchFromLookAt(vp.pos, vp.lookAt);
      if (instant) {
        camera.position.copy(vp.pos);
        yaw = angles.yaw;
        pitch = angles.pitch;
        euler.set(pitch, yaw, 0, 'YXZ');
        camera.quaternion.setFromEuler(euler);
        transition = null;
      } else {
        const endEuler = new THREE.Euler(angles.pitch, angles.yaw, 0, 'YXZ');
        transition = {
          t: 0,
          duration: 1.05,
          startPos: camera.position.clone(),
          endPos: vp.pos.clone(),
          startQuat: camera.quaternion.clone(),
          endQuat: new THREE.Quaternion().setFromEuler(endEuler),
          endYaw: angles.yaw,
          endPitch: angles.pitch
        };
      }
    }

    if (onViewChange) onViewChange(vp, instant);
  }

  function focusWalkPoint(targetXZ, lookAtPos, instant = false) {
    if (mode === 'tour' && tourCallbacks.setStableGatesOpen) {
      tourCallbacks.setStableGatesOpen(true, false);
    }
    mode = 'walk';
    targetFov = 50;
    const res = colliders.resolve(targetXZ.x, targetXZ.z, 0.55);
    const destPos = new THREE.Vector3(res.x, getTerrainHeight(res.x, res.z) + EYE_HEIGHT, res.z);
    const angles = computeYawPitchFromLookAt(destPos, lookAtPos);
    if (instant) {
      camera.position.copy(destPos);
      yaw = angles.yaw;
      pitch = angles.pitch;
      euler.set(pitch, yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);
      transition = null;
    } else {
      const endEuler = new THREE.Euler(angles.pitch, angles.yaw, 0, 'YXZ');
      transition = {
        t: 0,
        duration: 0.85,
        startPos: camera.position.clone(),
        endPos: destPos,
        startQuat: camera.quaternion.clone(),
        endQuat: new THREE.Quaternion().setFromEuler(endEuler),
        endYaw: angles.yaw,
        endPitch: angles.pitch
      };
    }
  }

  // Keyboard listeners
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (mode === 'tour' && (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' || e.code.startsWith('Arrow'))) {
      exitTourToManual();
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    isDragging = false;
    lookTouch.active = false;
    resetJoystick();
  });

  // Mouse drag look + Pointer Lock support (desktop)
  domElement.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (mode === 'tour') exitTourToManual();
    transition = null;
    isDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    domElement.style.cursor = 'grabbing';
  });

  window.addEventListener('mouseup', (e) => {
    if (e.pointerType === 'touch') return;
    isDragging = false;
    domElement.style.cursor = isPointerLocked ? 'none' : 'grab';
  });

  window.addEventListener('mousemove', (e) => {
    if (e.pointerType === 'touch') return;
    if (isPointerLocked) {
      transition = null;
      if (mode === 'walk') {
        yaw -= e.movementX * 0.0022;
        pitch = Math.max(-1.25, Math.min(1.25, pitch - e.movementY * 0.0022));
      }
      return;
    }
    if (!isDragging) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    if (mode === 'walk') {
      yaw -= dx * 0.0038;
      pitch = Math.max(-1.25, Math.min(1.25, pitch - dy * 0.0038));
    } else {
      aerialTheta -= dx * 0.006;
      aerialPhi = Math.max(0.18, Math.min(1.38, aerialPhi - dy * 0.006));
    }
  });

  // Mouse wheel zoom in Aerial Mode
  domElement.addEventListener('wheel', (e) => {
    if (mode === 'tour' && camera.position.y > 18) {
      exitTourToManual();
    }
    if (mode === 'aerial') {
      e.preventDefault();
      transition = null;
      aerialRadius = Math.max(22, Math.min(220, aerialRadius + e.deltaY * 0.08));
    }
  }, { passive: false });

  // Double-click canvas to toggle immersive Pointer Lock while walking (desktop only)
  if (!isMobile) {
    domElement.addEventListener('dblclick', () => {
      if (mode === 'walk' && document.pointerLockElement !== domElement) {
        domElement.requestPointerLock?.();
      }
    });
  }

  document.addEventListener('pointerlockchange', () => {
    isPointerLocked = document.pointerLockElement === domElement;
    domElement.style.cursor = isPointerLocked ? 'none' : 'grab';
    document.body.classList.toggle('pointer-locked', isPointerLocked);
  });

  function applyLookDelta(dx, dy, walkSens, aerialSens) {
    transition = null;
    if (mode === 'tour') exitTourToManual();
    if (mode === 'walk') {
      yaw -= dx * walkSens;
      pitch = Math.max(-1.25, Math.min(1.25, pitch - dy * walkSens));
    } else {
      aerialTheta -= dx * aerialSens;
      aerialPhi = Math.max(0.18, Math.min(1.38, aerialPhi - dy * aerialSens));
    }
  }

  function setJoystickFromEvent(clientX, clientY) {
    if (!joyEl) return;
    const rect = joyEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let ox = clientX - cx;
    let oy = clientY - cy;
    const len = Math.hypot(ox, oy) || 1;
    if (len > joyRadius) {
      ox = (ox / len) * joyRadius;
      oy = (oy / len) * joyRadius;
    }
    joystick.dx = ox / joyRadius;
    joystick.dy = oy / joyRadius;
    if (joyKnob) {
      joyKnob.style.transform = `translate(${ox}px, ${oy}px)`;
    }
  }

  function resetJoystick() {
    joystick.active = false;
    joystick.pointerId = null;
    joystick.dx = 0;
    joystick.dy = 0;
    if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
    if (joyEl) joyEl.classList.remove('active');
  }

  // Touch look on the canvas (anywhere that is not the joystick / HUD)
  domElement.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' && !isMobile) return;
    if (e.target.closest?.('#joystick, .hud-panel, button')) return;
    if (lookTouch.active) return;
    if (mode === 'tour') exitTourToManual();
    lookTouch.active = true;
    lookTouch.pointerId = e.pointerId;
    lookTouch.lastX = e.clientX;
    lookTouch.lastY = e.clientY;
    try { domElement.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    e.preventDefault();
  }, { passive: false });

  domElement.addEventListener('pointermove', (e) => {
    if (!lookTouch.active || e.pointerId !== lookTouch.pointerId) return;
    const dx = e.clientX - lookTouch.lastX;
    const dy = e.clientY - lookTouch.lastY;
    lookTouch.lastX = e.clientX;
    lookTouch.lastY = e.clientY;
    applyLookDelta(dx, dy, 0.0042, 0.0065);
    e.preventDefault();
  }, { passive: false });

  const endLookTouch = (e) => {
    if (!lookTouch.active || e.pointerId !== lookTouch.pointerId) return;
    lookTouch.active = false;
    lookTouch.pointerId = null;
  };
  domElement.addEventListener('pointerup', endLookTouch);
  domElement.addEventListener('pointercancel', endLookTouch);

  // Virtual joystick for walk / aerial pan
  if (joyEl) {
    joyEl.addEventListener('pointerdown', (e) => {
      if (mode === 'tour') exitTourToManual();
      joystick.active = true;
      joystick.pointerId = e.pointerId;
      joyEl.classList.add('active');
      setJoystickFromEvent(e.clientX, e.clientY);
      try { joyEl.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      e.preventDefault();
      e.stopPropagation();
    }, { passive: false });

    joyEl.addEventListener('pointermove', (e) => {
      if (!joystick.active || e.pointerId !== joystick.pointerId) return;
      setJoystickFromEvent(e.clientX, e.clientY);
      e.preventDefault();
    }, { passive: false });

    const endJoy = (e) => {
      if (e.pointerId !== joystick.pointerId) return;
      resetJoystick();
    };
    joyEl.addEventListener('pointerup', endJoy);
    joyEl.addEventListener('pointercancel', endJoy);
  }

  function requestWalkLock() {
    if (isMobile) {
      if (mode !== 'walk') goToViewpoint('postcard', false);
      return;
    }
    if (mode !== 'walk') {
      goToViewpoint('postcard', false);
    }
    domElement.requestPointerLock?.();
  }

  function update(dt) {
    // Smoothly interpolate lens FOV (restores 50° when walking freely, eases smoothly to telephoto postcard FOVs!)
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4.5);
      camera.updateProjectionMatrix();
    }

    // 1. Active smooth viewpoint glide transition
    if (transition) {
      transition.t = Math.min(1, transition.t + dt / transition.duration);
      // Cubic ease-in-out
      const s = transition.t < 0.5
        ? 4 * transition.t * transition.t * transition.t
        : 1 - Math.pow(-2 * transition.t + 2, 3) / 2;

      camera.position.lerpVectors(transition.startPos, transition.endPos, s);
      camera.quaternion.slerpQuaternions(transition.startQuat, transition.endQuat, s);

      if (transition.t >= 1) {
        if (transition.endYaw !== undefined) {
          yaw = transition.endYaw;
          pitch = transition.endPitch;
        }
        transition = null;
      }
      return;
    }

    if (mode === 'tour') {
      const stage = TOUR_STAGES[tourState.stageIdx];
      tourState.stageTime += dt;
      const rawU = Math.min(1, tourState.stageTime / stage.duration);
      const u = stage.warp ? stage.warp(rawU) : (stage.ease ? stage.ease(rawU) : rawU);

      const setCaption = (msg) => {
        if (tourCallbacks.onTourStatus && msg !== tourState.lastCaption) {
          tourCallbacks.onTourStatus(msg);
          tourState.lastCaption = msg;
        }
      };

      // Contextual live tour captions & Stable Yard gate choreography along the continuous splines
      if (stage.name === 'outbound') {
        if (u >= uStableGateTrigger && !tourState.openedStableGatesThisLoop) {
          tourState.openedStableGatesThisLoop = true;
          if (tourCallbacks.setStableGatesOpen) tourCallbacks.setStableGatesOpen(true, false);
          setCaption('Grand Tour — Opening Stable Yard gates & entering Lot Two');
        } else if (u >= uLionStart && !tourState.openedStableGatesThisLoop) {
          setCaption('Grand Tour — Entering Lion Brewery Yard & heading toward the Stable Yard');
        } else if (u >= uAdcockStart && u < uLionStart) {
          setCaption('Grand Tour — Passing Samuel Adcock’s shopfront in Duke Street');
        } else if (u >= uGroundStart && u < uAdcockStart) {
          setCaption('Grand Tour — Walking past W. M. Harris, the Post Office & around the Market House');
        }
      } else if (stage.name === 'returnJourney') {
        if (u >= uReturnCloseGates && !tourState.closedStableGatesThisLoop) {
          tourState.closedStableGatesThisLoop = true;
          if (tourCallbacks.setStableGatesOpen) tourCallbacks.setStableGatesOpen(false, false);
        }
        if (u >= uReturnRiseStart) {
          setCaption('Grand Tour — Rising back to the Aerial Overview of Princes Risborough');
        } else if (u >= uReturnChurchStVista) {
          setCaption('Grand Tour — Looking down Church Street past The Old Vicarage');
        } else if (u >= uReturnHighStBack) {
          setCaption('Grand Tour — Returning up High Street toward Market Square');
        } else if (u >= uReturnCrossKeys) {
          setCaption('Grand Tour — Passing Owen West’s Bakery & The Cross Keys Hotel');
        } else if (u >= uReturnHighSt) {
          setCaption('Grand Tour — Strolling down High Street past The George & Dragon');
        }
      }

      if (stage.holdPos) {
        tmpTourPos.copy(stage.holdPos);
        tmpTourLook.copy(stage.holdLook);
      } else if (stage.syncLook) {
        const t = stage.posCurve.getUtoTmapping(u);
        stage.posCurve.getPoint(t, tmpTourPos);
        stage.lookCurve.getPoint(t, tmpTourLook);
      } else {
        stage.posCurve.getPointAt(u, tmpTourPos);
        stage.lookCurve.getPointAt(u, tmpTourLook);
      }

      // Subtle natural walking head-bob fading cleanly in/out only when moving near ground level
      const tourAltAboveGround = tmpTourPos.y - getTerrainHeight(tmpTourPos.x, tmpTourPos.z);
      const bobWeight = stage.holdPos ? 0 : (1 - smoothstep(2.0, 4.5, tourAltAboveGround)) * (stage.name === 'stableYardLookAround' ? 0.25 : 1.0);
      if (bobWeight > 0.01) {
        bobTimer += dt * 7.0;
        tmpTourPos.y += Math.sin(bobTimer) * 0.018 * bobWeight;
      }

      // Framerate-independent Steadicam damping on position & gaze eliminates every kink or sudden turn!
      const posAlpha = 1 - Math.exp(-5.8 * dt);
      const lookAlpha = 1 - Math.exp(-3.4 * dt);
      smoothedTourPos.lerp(tmpTourPos, posAlpha);
      smoothedTourLook.lerp(tmpTourLook, lookAlpha);

      camera.position.copy(smoothedTourPos);
      tmpLookMat.lookAt(smoothedTourPos, smoothedTourLook, new THREE.Vector3(0, 1, 0));
      tmpTourTargetQuat.setFromRotationMatrix(tmpLookMat);
      camera.quaternion.slerp(tmpTourTargetQuat, 1 - Math.exp(-4.8 * dt));

      // Keep aerial fog & near-plane dynamically matched to current altitude
      const isHigh = camera.position.y > 18;
      if (isHigh !== tourState.lastWasHigh) {
        tourState.lastWasHigh = isHigh;
        if (tourCallbacks.onDynamicAltitude) tourCallbacks.onDynamicAltitude(isHigh);
      }

      // Advance smoothly to next stage (after 5s aerialPause, repeat immediately from outbound!)
      if (tourState.stageTime >= stage.duration) {
        tourState.stageTime -= stage.duration;
        tourState.stageIdx += 1;
        if (tourState.stageIdx >= TOUR_STAGES.length) {
          tourState.stageIdx = 0; // Loop straight from 5s aerialPause back into outbound descent!
          tourState.openedStableGatesThisLoop = false;
          tourState.closedStableGatesThisLoop = false;
          if (tourCallbacks.setLionGatesOpen) tourCallbacks.setLionGatesOpen(true);
          if (tourCallbacks.setStableGatesOpen) tourCallbacks.setStableGatesOpen(false, true);
        }
        setCaption(TOUR_STAGES[tourState.stageIdx].caption);
      }
      return;
    }

    if (mode === 'aerial') {
      // Smooth orbit + optional WASD / joystick panning in aerial mode
      const panSpeed = 28 * dt;
      const sinT = Math.sin(aerialTheta);
      const cosT = Math.cos(aerialTheta);
      let panF = 0;
      let panR = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) panF += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) panF -= 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) panR -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) panR += 1;
      if (joystick.active) {
        panF += -joystick.dy;
        panR += joystick.dx;
      }
      if (panF !== 0 || panR !== 0) {
        const plen = Math.hypot(panF, panR) || 1;
        panF /= plen;
        panR /= plen;
        aerialTarget.x += (-sinT * panF - cosT * panR) * panSpeed;
        aerialTarget.z += (-cosT * panF + sinT * panR) * panSpeed;
      }

      camera.position.set(
        aerialTarget.x + aerialRadius * Math.sin(aerialPhi) * Math.sin(aerialTheta),
        aerialTarget.y + aerialRadius * Math.cos(aerialPhi),
        aerialTarget.z + aerialRadius * Math.sin(aerialPhi) * Math.cos(aerialTheta)
      );
      camera.lookAt(aerialTarget);
      return;
    }

    // 2. Walk Mode: Apply rotation & WASD / Arrow / joystick movement with wall collision
    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);

    let moveF = 0;
    let moveR = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;
    if (joystick.active) {
      moveF += -joystick.dy;
      moveR += joystick.dx;
    }

    if (moveF !== 0 || moveR !== 0) {
      targetFov = 50;
      tmpForward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
      tmpRight.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

      const len = Math.hypot(moveF, moveR);
      moveF /= len;
      moveR /= len;

      const joyMag = joystick.active ? Math.min(1, Math.hypot(joystick.dx, joystick.dy)) : 0;
      const isFast = keys.has('ShiftLeft') || keys.has('ShiftRight') || joyMag > 0.88;
      const spd = (isFast ? RUN_SPEED : WALK_SPEED) * dt;

      let nx = camera.position.x + (tmpForward.x * moveF + tmpRight.x * moveR) * spd;
      let nz = camera.position.z + (tmpForward.z * moveF + tmpRight.z * moveR) * spd;

      // Clamp to town bounds (Church End & Malthouse across Back Lane to Stables N/P/O; Longwick Road fork to High St)
      nx = Math.max(-105, Math.min(165, nx));
      nz = Math.max(-165, Math.min(80, nz));

      // Smooth sliding collision resolution
      const res = colliders.resolve(nx, nz, 0.44);
      camera.position.x = res.x;
      camera.position.z = res.z;

      // Smoothly follow the real Princes Risborough terrain elevation while walking!
      const groundY = getTerrainHeight(camera.position.x, camera.position.z);
      bobTimer += dt * (isFast ? 12.0 : 8.5);
      camera.position.y = groundY + EYE_HEIGHT + Math.sin(bobTimer) * 0.045;
    } else {
      const groundY = getTerrainHeight(camera.position.x, camera.position.z);
      camera.position.y += (groundY + EYE_HEIGHT - camera.position.y) * Math.min(1, dt * 8);
    }
  }

  return {
    goToViewpoint,
    focusWalkPoint,
    requestWalkLock,
    update,
    getMode: () => mode,
    isTourRunning: () => mode === 'tour' && !transition,
    isTransitioning: () => Boolean(transition),
    isInteracting: () => isDragging || lookTouch.active || joystick.active || keys.size > 0,
    getYaw: () => yaw
  };
}
