import * as THREE from 'three';
import {
  SQUARE_BUILDINGS,
  MARKET_HALL_LAYOUT,
  BREWERY_PLAN_POLYS,
  LION_ARCH_LOCAL,
  MALTHOUSE_LAYOUT,
  breweryLocalToWorld,
  stablesLocalToWorld,
  maltLocalToWorld,
  polyCentroid
} from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';

function rectFrontAnchor(b) {
  const nx = Math.sin(b.rotY);
  const nz = Math.cos(b.rotY);
  const tx = Math.cos(b.rotY);
  const tz = -Math.sin(b.rotY);
  const fx = b.x + nx * (b.d / 2);
  const fz = b.z + nz * (b.d / 2);
  const halfSpan = b.w * 0.48;
  return {
    p0: [fx - tx * halfSpan, fz - tz * halfSpan],
    p1: [fx + tx * halfSpan, fz + tz * halfSpan],
    nx,
    nz
  };
}

function edgeAnchor(p0, p1, rotY) {
  return {
    p0,
    p1,
    nx: Math.sin(rotY),
    nz: Math.cos(rotY)
  };
}

function anchorTarget3D(anchor, targetH) {
  const mx = anchor.omni ? anchor.x : (anchor.p0[0] + anchor.p1[0]) * 0.5;
  const mz = anchor.omni ? anchor.z : (anchor.p0[1] + anchor.p1[1]) * 0.5;
  return new THREE.Vector3(mx, getTerrainHeight(mx, mz) + targetH, mz);
}

function anchorViewPos(anchor, dist = 8.5) {
  const mx = (anchor.p0[0] + anchor.p1[0]) * 0.5;
  const mz = (anchor.p0[1] + anchor.p1[1]) * 0.5;
  return { x: mx + anchor.nx * dist, z: mz + anchor.nz * dist };
}

function lionBreweryFrontAnchor() {
  const resCenter = polyCentroid(BREWERY_PLAN_POLYS.residence.pts);
  const resWorld = breweryLocalToWorld(resCenter[0], resCenter[1]);
  const archWorld = breweryLocalToWorld(LION_ARCH_LOCAL.lx, LION_ARCH_LOCAL.lz);
  const rotY = -1.2418;
  return {
    p0: [resWorld.x - 3.2, resWorld.z - 2.0],
    p1: [archWorld.x - 0.8, archWorld.z + 1.8],
    nx: Math.sin(rotY),
    nz: Math.cos(rotY),
    archWorld
  };
}

function makeBuilding(spec) {
  const { anchor, targetH = 3.5, viewDist = 8.5, targetPos, viewPos, ...rest } = spec;
  return {
    ...rest,
    anchor,
    enterRadius: rest.enterRadius ?? 16.0,
    exitRadius: rest.exitRadius ?? 17.5,
    target3D: targetPos ?? anchorTarget3D(anchor, targetH),
    viewPos: viewPos ?? anchorViewPos(anchor, viewDist)
  };
}

function facingSegmentAnchor(p0, p1, towardPt) {
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz) || 1;
  let nx = -dz / len;
  let nz = dx / len;
  const mx = (p0[0] + p1[0]) * 0.5;
  const mz = (p0[1] + p1[1]) * 0.5;
  if ((towardPt.x - mx) * nx + (towardPt.z - mz) * nz < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { p0, p1, nx, nz };
}

function makeLocalBuilding(localToWorld, p0L, p1L, targetL, targetH, viewL, spec) {
  const w0 = localToWorld(p0L[0], p0L[1]);
  const w1 = localToWorld(p1L[0], p1L[1]);
  const t = localToWorld(targetL[0], targetL[1]);
  const v = localToWorld(viewL[0], viewL[1]);
  return makeBuilding({
    ...spec,
    anchor: facingSegmentAnchor([w0.x, w0.z], [w1.x, w1.z], v),
    enterRadius: spec.enterRadius ?? 13.5,
    exitRadius: spec.exitRadius ?? 15.0,
    targetPos: new THREE.Vector3(t.x, getTerrainHeight(t.x, t.z) + targetH, t.z),
    viewPos: { x: v.x, z: v.z }
  });
}

const wheatsheafAnchor = rectFrontAnchor(SQUARE_BUILDINGS.bank);
const postOfficeAnchor = rectFrontAnchor(SQUARE_BUILDINGS.bankLink);
const harrisAnchor = rectFrontAnchor(SQUARE_BUILDINGS.tudor);
const oldVicarageAnchor = rectFrontAnchor(SQUARE_BUILDINGS.ivy);
const radhuniGableAnchor = rectFrontAnchor(SQUARE_BUILDINGS.radhuniGable);
const radhuniCottAnchor = rectFrontAnchor(SQUARE_BUILDINGS.radhuniCott);
const maltHalfW = MALTHOUSE_LAYOUT.hallW / 2;
const maltHalfL = MALTHOUSE_LAYOUT.hallL / 2;
const maltFrontL = maltLocalToWorld(-maltHalfW, maltHalfL);
const maltFrontR = maltLocalToWorld(maltHalfW, maltHalfL);
const maltFrontCenter = maltLocalToWorld(0, maltHalfL);
const malthouseAnchor = edgeAnchor(
  [maltFrontL.x, maltFrontL.z],
  [maltFrontR.x, maltFrontR.z],
  MALTHOUSE_LAYOUT.rotY
);
const churchEndTudorAnchor = edgeAnchor(
  SQUARE_BUILDINGS.churchEndTudor.polyWorld[0],
  SQUARE_BUILDINGS.churchEndTudor.polyWorld[3],
  SQUARE_BUILDINGS.churchEndTudor.rotY
);
const timothyEastAnchor = edgeAnchor(
  SQUARE_BUILDINGS.timothyEast.polyWorld[0],
  SQUARE_BUILDINGS.timothyEast.polyWorld[3],
  SQUARE_BUILDINGS.timothyEast.rotY
);
const vineHouseAnchor = edgeAnchor(
  SQUARE_BUILDINGS.churchEndGable.polyWorld[4],
  SQUARE_BUILDINGS.churchEndGable.polyWorld[5],
  SQUARE_BUILDINGS.churchEndGable.rotY
);
const southCottagesAnchor = rectFrontAnchor(SQUARE_BUILDINGS.southAndChurchEnd[6]);
const wheelwrightAnchor = rectFrontAnchor(SQUARE_BUILDINGS.southAndChurchEnd[5]);
const townFarmAnchor = rectFrontAnchor(SQUARE_BUILDINGS.southAndChurchEnd[2]);
const ridleyAnchor = rectFrontAnchor(SQUARE_BUILDINGS.southAndChurchEnd[1]);
const tappingAnchor = rectFrontAnchor(SQUARE_BUILDINGS.southAndChurchEnd[0]);
const belmontAnchor = rectFrontAnchor(SQUARE_BUILDINGS.southAndChurchEnd[3]);
const georgeAnchor = rectFrontAnchor(SQUARE_BUILDINGS.highStEast[2]);
const surgeonAnchor = rectFrontAnchor(SQUARE_BUILDINGS.highStEast[0]);
const barnardAnchor = rectFrontAnchor(SQUARE_BUILDINGS.frontCottages);
const lionAnchor = lionBreweryFrontAnchor();
const adcockAnchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeEastCottages);
const dukeEast0Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeEast[0]);
const dukeEast1Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeEast[1]);
const dukeEast2Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeEast[2]);
const dukeEast3Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeEast[3]);
const dukeWest5Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeWest[5]);
const dukeWest4Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeWest[4]);
const dukeWest3Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeWest[3]);
const dukeWest2Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeWest[2]);
const dukeWest1Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeWest[1]);
const dukeWest0Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeWest[0]);

export const MARKET_BUILDINGS = [
  makeBuilding({
    id: 'wheatsheaf',
    shortName: 'The Wheatsheaf',
    zone: 'MARKET PLACE • NW CORNER',
    title: 'The Wheatsheaf P.H.',
    subtitle: 'Commercial Hotel (later Lloyds Bank)',
    anchor: wheatsheafAnchor,
    targetH: 3.8,
    facts: [
      { label: 'Kelly’s 1903', text: 'Oliver Snelling, Wheatsheaf P.H., Market place (preceded by Edgar Short in 1899).' },
      { label: '1891 Census (Dw. 89)', text: 'William Sulston (59), Butcher & Publican, with shopman and apprentice.' },
      { label: 'By 1907–10', text: 'No longer listed as a pub in 1907; taken over by Capital & Counties Bank Ltd. around 1910.' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census'
  }),
  makeBuilding({
    id: 'post-office',
    shortName: 'Post Office',
    zone: 'MARKET PLACE • NW SIDE',
    title: 'Princes Risborough Post Office',
    subtitle: 'Sub-Office & Thomas Wright’s Premises',
    anchor: postOfficeAnchor,
    targetH: 3.4,
    viewDist: 6.5,
    facts: [
      { label: 'Kelly’s 1903', text: 'William Wright, sub-postmaster — Post, Money Order, Telegraph, Parcel Post & Savings Bank (moved to High St by 1907).' },
      { label: '1891 Census (Dw. 90)', text: 'Thomas Wright (52), Plumber (Employer), with plumber & carpenter sons.' },
      { label: 'Kelly’s 1903–07', text: 'Thomas Wright, plumber & glazier, remained listed at Market place in both 1903 and 1907.' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census'
  }),
  makeBuilding({
    id: 'harris',
    shortName: 'W. M. Harris',
    zone: 'MARKET PLACE • NW SIDE',
    title: 'W. M. Harris — Harness Maker',
    subtitle: 'The Gables • Saddler & Fly Proprietor',
    anchor: harrisAnchor,
    targetH: 3.6,
    facts: [
      { label: 'Kelly’s 1903 & 1907', text: 'William Martin Harris, saddler & harness maker & fly proprietor, Market place (“Horses & Traps for Hire”).' },
      { label: '1891 Census (Dw. 91)', text: 'Unoccupied in 1891; Harris moved across from No. 2 Market Square (Dw. 118) before 1903.' },
      { label: 'Heritage Note', text: '17th-century twin-gabled timber-framed house with coach archway leading to rear stables.' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census'
  }),
  makeBuilding({
    id: 'old-vicarage',
    shortName: 'Old Vicarage',
    zone: 'MARKET PLACE • NW SIDE',
    title: 'The Old Vicarage',
    subtitle: 'Dr. John Thomson Bell, M.B., B.S.',
    anchor: oldVicarageAnchor,
    targetH: 3.8,
    facts: [
      { label: 'Kelly’s 1903 & 1907', text: 'John Thomson Bell, surgeon, Medical Officer & Public Vaccinator (5th District, Wycombe Union) — Market place (1903), Old Vicarage (1907).' },
      { label: '1891 Census (Dw. 92)', text: 'Dr. Joseph Boyle McKay (29), General Medical Practitioner.' },
      { label: 'Practice', text: 'Also medical officer to Bledlow Union Schools and Princes Risborough Post Office.' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census'
  }),
  makeBuilding({
    id: 'radhuni-gable',
    shortName: 'Church St Corner',
    zone: 'CHURCH STREET • NORTH (EAST END)',
    title: 'Church Street Corner House',
    subtitle: 'East Entrance to Church Street',
    anchor: radhuniGableAnchor,
    targetH: 3.4,
    viewDist: 7.2,
    facts: [
      { label: '1891 Census (Dw. 93)', text: 'Henry Horton (54), General Labourer, with wife Emma and family — first dwelling west of The Old Vicarage (Dw. 92).' },
      { label: 'Kelly’s 1903–07', text: 'Street frontages along Church Street housed Herbert Hickman (Rising Sun P.H.), Albert Woods (shoemaker) & James Floyd (nurseryman).' },
      { label: 'Architecture', text: 'Pale ashlar-rendered gable house carrying the historic enamel “Church Street” nameplate.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911)'
  }),
  makeBuilding({
    id: 'old-library',
    shortName: 'The Old Library',
    zone: 'CHURCH STREET • NORTH SIDE',
    title: 'Church Street Cottages',
    subtitle: '15th-Century Jettied Range (later The Old Library)',
    anchor: radhuniCottAnchor,
    targetH: 3.2,
    viewDist: 7.5,
    facts: [
      { label: '1891 Census (Dw. 94–98)', text: 'Row of working cottages: Abel Rogers (brewer’s labourer), John Poulton (bricklayer), Thomas Austin, Lydia & George Fox (charwoman & gardener) and John Crockett.' },
      { label: 'Kelly’s 1899–1911', text: 'Neighbouring Church Street beerhouses & trades included Rising Sun P.H. (H. Mansbridge 1899; H. Hickman 1903–07), beer retailers (J. Rogers 1903; H. Talbot 1907) & R. Wood (dairyman, 1907).' },
      { label: 'Heritage Note', text: 'Grade II listed 15th-century jettied timber-framed and brick cottage range with catslide dormers; later the town library.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911)'
  }),
  makeBuilding({
    id: 'malthouse',
    shortName: 'The Malthouse',
    zone: 'CHURCH END • REF. 443',
    title: 'Church End Malthouse & Kiln',
    subtitle: 'Barley Malting Floor & Circular Malt Kiln',
    anchor: malthouseAnchor,
    enterRadius: 18.0,
    exitRadius: 20.0,
    targetPos: new THREE.Vector3(
      maltFrontCenter.x,
      getTerrainHeight(maltFrontCenter.x, maltFrontCenter.z) + 5.2,
      maltFrontCenter.z
    ),
    viewPos: maltLocalToWorld(-4.0, maltHalfL + 11.5),
    facts: [
      { label: 'Malting Trade', text: 'Owned by Lion Brewery founder Thomas Parsons until April 1891, when Aylesbury firm North & Randall acquired his malting and beverage interests.' },
      { label: '1891 Census', text: 'Directly across Church Street at Dw. 111 lived George Rogers (36), Maltster, with five children; parish well stood beside the yard approach.' },
      { label: 'Beyond Church End', text: 'Just west lay St Mary’s Church and Manor House (Dw. 100), home of chief landowner George Stratton.' }
    ],
    source: '1891 Census RG12/1143 • 1897 OS Survey • Local Archives'
  }),
  makeBuilding({
    id: 'church-end-tudor',
    shortName: 'Church End Cottage',
    zone: 'CHURCH END • SOUTH SIDE',
    title: 'Church End Tudor Cottage',
    subtitle: 'Timber-Framed Cottages West of East’s Alley',
    anchor: churchEndTudorAnchor,
    targetH: 3.3,
    viewDist: 6.8,
    facts: [
      { label: '1891 Census (Dw. 105–106)', text: 'Immediately west of Timothy East (Dw. 107): Henry Busby (57), Painter, and Owen W. Barnard (37), Bricklayer.' },
      { label: 'Kelly’s 1899', text: 'Edwin Law, beer retailer, was listed at Church End — the historic lane pinch-point approaching St Mary’s Church and The Butts.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s Directory (1899)'
  }),
  makeBuilding({
    id: 'timothy-east',
    shortName: 'Timothy East',
    zone: 'CHURCH END • SOUTH SIDE',
    title: 'Timothy East',
    subtitle: 'Coal, Manure & Railway Carting Agent',
    anchor: timothyEastAnchor,
    targetH: 3.4,
    viewDist: 7.8,
    facts: [
      { label: '1891 Census (Dw. 107)', text: 'Timothy East (45), Coal Merchant & Hide/Skin Dealer, with wife Ann and eight children.' },
      { label: 'Kelly’s 1899–1907', text: 'The only Private Resident listed on Church Street; coal, hide, skin & manure merchant, plus G.W. & G.C. Joint Railway Carting Agent from 1906.' },
      { label: 'Kelly’s 1911', text: 'Expanded into wool & offal merchant (Telephone No. 4 Princes Risborough); Grade II 17th-c. range (later Old Garden Centre).' }
    ],
    source: 'Kelly’s Directory (1899–1911) • 1891 Census'
  }),
  makeBuilding({
    id: 'vine-house',
    shortName: 'Vine House',
    zone: 'CHURCH STREET • SOUTH SIDE',
    title: 'Vine House & Church Street Pair',
    subtitle: 'Grade II 16th-Century House • John B. Bailey’s Neighbourhood',
    anchor: vineHouseAnchor,
    targetH: 3.6,
    viewDist: 7.2,
    facts: [
      { label: '1891 Census (Dw. 108–110)', text: 'Mid-street south side east of Timothy East: Thomas Newell, Joseph Newens, and civic officer John Barnard Bailey (Assistant Overseer, Parish Sexton & Tax Collector).' },
      { label: 'Kelly’s 1899–1911', text: 'John B. Bailey & daughter Miss Maria Bailey (dressmaker) served Church Street for decades; son Francis Bailey became a Church Street florist by 1911.' },
      { label: 'Heritage Note', text: 'Grade II listed 16th/17th-century timber-framed pair famed for the mature grapevine climbing its east gable.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911) • Historic England'
  }),
  makeBuilding({
    id: 'church-st-south-cottages',
    shortName: 'South Cottages',
    zone: 'CHURCH STREET • SOUTH SIDE',
    title: 'Church Street South Cottages',
    subtitle: 'Maltster’s & Coal Labourer’s Terrace',
    anchor: southCottagesAnchor,
    targetH: 3.3,
    viewDist: 7.2,
    facts: [
      { label: '1891 Census (Dw. 111–113)', text: 'George Rogers (36), Maltster (across from the Malthouse); Peter Rogers (35), Coal Labourer (beside East’s Yard); and Harry Fox (47), Miller’s Labourer.' },
      { label: 'Kelly’s 1903–11', text: 'Part of the working terrace along Church Street South, near Albert Woods (shoemaker), Rupert Wood (dairyman) and the Rising Sun P.H.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1903–1911)'
  }),
  makeBuilding({
    id: 'wheelwright-house',
    shortName: 'Wheelwright’s House',
    zone: 'CHURCH STREET • SOUTH SIDE',
    title: 'Wheelwright’s House & Yard',
    subtitle: 'Frederick Brooks • Immediately West of Town Farm',
    anchor: wheelwrightAnchor,
    targetH: 3.5,
    viewDist: 6.8,
    facts: [
      { label: '1891 Census (Dw. 115)', text: 'Frederick Brooks (30), Wheelwright, with wife Ada, three children and mother-in-law Catherine Chowns — directly west of Arthur Ives at Town Farm (Dw. 116).' },
      { label: '1891 Census (Dw. 114)', text: 'Adjacent west: Elizabeth Barber (71, independent means) and granddaughter Minnie Syred (17, dressmaker).' },
      { label: 'Architecture', text: '2.5-storey weathered red-brick house flanked by wide timber yard gates opening onto Church Street.' }
    ],
    source: '1891 Census RG12/1143 • 1897 OS Survey'
  }),
  makeBuilding({
    id: 'town-farm',
    shortName: 'Town Farm',
    zone: 'CHURCH STREET & MARKET PLACE',
    title: 'Town Farm',
    subtitle: 'Arthur Ives — Farmer',
    anchor: townFarmAnchor,
    targetH: 3.5,
    facts: [
      { label: '1891 Census (Dw. 116)', text: 'Arthur Ives (35), Farmer (Employer), with mother Mary Ives (64), Church street — immediately west of Horace Ridley’s chemist.' },
      { label: 'Kelly’s 1903 & 1907', text: 'Arthur Ives served as Secretary of the Princes Risborough Society for the Protection of Property.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911)'
  }),
  makeBuilding({
    id: 'ridley',
    shortName: 'Horace Ridley',
    zone: 'MARKET PLACE • SOUTH SIDE',
    title: 'Horace Ridley — Chemist',
    subtitle: 'Chemist, Stationer & Gilbey’s Wine Agent',
    anchor: ridleyAnchor,
    targetH: 3.5,
    facts: [
      { label: 'Kelly’s 1903 & 1907', text: 'Horace Ridley, chemist & stationer, & agent for W. & A. Gilbey Limited, wine & spirit merchants, Market place.' },
      { label: '1891 Census (Dw. 117)', text: 'Horace Ridley (57), Chemist (Employer), with assistant Herbert Lane and apprentice Charles Lane.' },
      { label: 'Heritage Note', text: 'Later became The Whiteleaf Cross pub; Ridley was secretary of the Literary Institute funded by Lord Rothschild (1891).' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census • PRAHS'
  }),
  makeBuilding({
    id: 'tapping',
    shortName: 'No. 2 / Tapping',
    zone: 'MARKET PLACE • NO. 2 (SOUTH)',
    title: 'No. 2 Market Square',
    subtitle: 'Likely Richard Tapping — Boot Maker (c. 1905)',
    anchor: tappingAnchor,
    targetH: 3.5,
    facts: [
      { label: '1891 Census (Dw. 118)', text: 'William M. Harris (28), Saddler & Harness Maker — before he moved across to The Gables.' },
      { label: 'Kelly’s 1903 & 1907', text: 'Richard Tapping, boot maker, Market place (moved from Longwick between 1894 and 1900; exact door unnumbered in Kelly’s).' },
      { label: 'Heritage Note', text: 'Grade II listed c. 1840 whitewashed building beside Horace Ridley’s chemist shop.' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census'
  }),
  makeBuilding({
    id: 'belmont-house',
    shortName: 'Belmont House',
    zone: 'MARKET PLACE • NO. 1 (SOUTH)',
    title: 'Belmont House',
    subtitle: 'Thomas Wright — Jeweller & Fancy Repository',
    anchor: belmontAnchor,
    targetH: 3.5,
    facts: [
      { label: 'Kelly’s 1903', text: 'Wright Thomas, jeweller & fancy repository, Belmont house.' },
      { label: 'Kelly’s 1907', text: 'Also Registrar of Marriages (High Wycombe sub-district) & Assistant Overseer for Great & Little Kimble, High street.' },
      { label: '1891 Census (Dw. 119)', text: 'Unoccupied in 1891; stands at the junction of Market Square and High Street West.' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census'
  }),
  makeBuilding({
    id: 'market-house',
    shortName: 'Market House',
    zone: 'MARKET PLACE • CENTRE',
    title: 'The Market House',
    subtitle: 'Ref. 509 • Grade II* Civic Centrepiece',
    anchor: { x: MARKET_HALL_LAYOUT.x, z: MARKET_HALL_LAYOUT.z, omni: true },
    enterRadius: 14.0,
    exitRadius: 15.5,
    targetH: 5.2,
    viewPos: { x: 6.8, z: 10.2 },
    facts: [
      { label: 'Kelly’s 1903 & 1907', text: '“Built by John Grubb esq., a former lord of the manor, and has a clock erected by the subscription of the inhabitants.”' },
      { label: 'Markets & Fairs', text: 'Weekly Thursday market beneath the open brick arcades; annual fairs on 6 May and 21 October.' },
      { label: 'Architecture', text: 'Upper floor rebuilt in 1824 by John Grubb; served historically as the Town Council Chamber.' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • Historic England'
  }),
  makeBuilding({
    id: 'george-hotel',
    shortName: 'George Hotel',
    zone: 'HIGH STREET • NO. 74',
    title: 'The George Hotel',
    subtitle: 'George & Dragon & Assembly Rooms',
    anchor: georgeAnchor,
    targetH: 3.8,
    viewDist: 9.5,
    facts: [
      { label: 'Kelly’s 1903', text: 'Herbert Robert Button, George hotel & Assembly Rooms and Lecture Hall, High street (also 1891 Census Dw. 36).' },
      { label: 'Kelly’s 1907', text: 'Walter J. Clark, proprietor of both the George hotel and Assembly Rooms.' },
      { label: 'Town Role', text: 'Joint host with the Cross Keys of the Agricultural Association’s annual October dinner.' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census'
  }),
  makeBuilding({
    id: 'surgeons-house',
    shortName: 'Surgeon’s House',
    zone: 'MARKET PLACE • SE CORNER',
    title: 'Surgeon’s Georgian House',
    subtitle: 'Junction of Market Place & High Street',
    anchor: surgeonAnchor,
    targetH: 3.6,
    facts: [
      { label: '1891 Census (Dw. 39)', text: 'Dr. Henry S. Bolt (43), Surgeon, Market Square — with groom/gardener and servant.' },
      { label: 'Architecture', text: 'Vitrified silver-grey header brickwork with red-brick quoins, tripartite sashes and pedimented doorway.' }
    ],
    source: '1891 Census RG12/1143 • Conservation Survey'
  }),
  makeBuilding({
    id: 'emma-barnard',
    shortName: 'Emma Barnard',
    zone: 'MARKET PLACE • EAST SIDE',
    title: 'Mrs. Emma Barnard — Draper',
    subtitle: 'Draper, Dressmaker & Milliner',
    anchor: barnardAnchor,
    targetH: 3.5,
    facts: [
      { label: 'Kelly’s 1903 & 1907', text: 'Barnard Emma (Mrs.), draper & dress maker, Market place.' },
      { label: '1891 Census (Dw. 40)', text: 'Emma Barnard (53) & sister Mary A. Barnard (50), Drapers & Dressmakers, with daughter Helen (21), Milliner.' },
      { label: 'Position', text: 'Immediately south of the Lion Brewery Arch and north of the Surgeon’s House (Dw. 39).' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census'
  }),
  makeBuilding({
    id: 'lion-brewery',
    shortName: 'Lion Brewery',
    zone: 'MARKET PLACE • EAST SIDE',
    title: 'Lion Steam Brewery',
    subtitle: 'Welch Ale Brewery Ltd. • 15 Market Square',
    anchor: lionAnchor,
    targetPos: new THREE.Vector3(
      lionAnchor.archWorld.x,
      getTerrainHeight(lionAnchor.archWorld.x, lionAnchor.archWorld.z) + 4.9,
      lionAnchor.archWorld.z
    ),
    viewPos: { x: 8.2, z: -3.4 },
    facts: [
      { label: 'Kelly’s 1903 & 1907', text: 'Welch Ale Brewery Ltd., Lion brewery — managed by Charles Joseph Seed (1903, Brewery House) and Edward Clarke (1907); founded by Thomas Rogers Parsons in 1840.' },
      { label: '1891 Census (Dw. 41)', text: 'Listed unoccupied between managers.' },
      { label: 'Entrance Arch', text: 'Red brick carriage arch, sculpted terracotta lion & solid panelled gates.' }
    ],
    source: 'Kelly’s Directory (1903, 1907) • 1891 Census'
  }),
  makeLocalBuilding(breweryLocalToWorld, [-2.4, -14.5], [-2.4, -4.5], [-2.4, -9.5], 4.2, [-10.0, -9.5], {
    id: 'brewery-residence',
    shortName: 'Brewery House',
    zone: 'LION BREWERY • MARKET PLACE',
    title: 'Manager’s Residence (3 Floors)',
    subtitle: 'Brewery House • Flush with Market Place',
    enterRadius: 14.5,
    exitRadius: 16.0,
    facts: [
      { label: '1899 Survey Plan', text: 'Three-storey manager’s residence rotated flush with Market Place, featuring a south first-floor balcony, side bay and rear kitchen wing.' },
      { label: 'Kelly’s 1903', text: 'Occupied by Charles Joseph Seed, manager of Welch Ale Brewery Limited at Lion Brewery.' }
    ],
    source: '1899 Peyer & Miles Survey • Kelly’s Directory (1903)'
  }),
  makeLocalBuilding(breweryLocalToWorld, [3.0, -2.6], [21.5, -2.6], [12.0, -2.8], 1.8, [12.0, 1.8], {
    id: 'brewery-garden',
    shortName: 'Flower Garden',
    zone: 'LION BREWERY • YARD NW',
    title: 'Walled Flower Garden',
    subtitle: 'Private Garden Beside Manager’s Residence',
    facts: [
      { label: '1899 Survey Plan', text: 'Angled brick-walled flower garden beside the yard entrance, laid out with lawn, gravel paths, central sundial and climbing roses.' }
    ],
    source: '1899 Peyer & Miles Survey Plan'
  }),
  makeLocalBuilding(breweryLocalToWorld, [23.0, -4.6], [32.0, -4.6], [27.5, -4.6], 2.5, [27.5, 0.8], {
    id: 'wine-stores',
    shortName: 'Wine & Spirit Stores',
    zone: 'LION BREWERY • LOT ONE (I & k)',
    title: 'Wine & Spirit Stores',
    subtitle: '72-Foot Brick & Tiled North-West Range',
    facts: [
      { label: '1914 Auction Survey', text: 'Refs. I & k: 72-foot brick and clay-tiled wine and spirit store range with iron bottle racks and exterior timber loft ladder.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(breweryLocalToWorld, [20.5, 3.2], [27.8, 3.2], [24.2, 3.2], 3.4, [22.0, -1.2], {
    id: 'copper-boiler',
    shortName: 'Copper & Boiler Shed',
    zone: 'LION BREWERY • YARD SE',
    title: 'Copper Room, Boilers & 60 ft Chimney',
    subtitle: 'Hop Back Room, 43-Foot Boiler Shed & Chimney Shaft',
    facts: [
      { label: 'Copper & Boiler Plant', text: 'Rounded south-west corner brick-and-iron Copper & Hop Back Room adjoining the 43-foot Boiler Shed housing Galloway and Cornish boilers.' },
      { label: '1914 Survey — Chimney', text: '60-foot brick chimney shaft rising directly behind the boiler house, dominating the Market Square skyline.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(breweryLocalToWorld, [27.6, 3.7], [35.0, 3.7], [31.2, 3.7], 5.5, [29.0, -2.0], {
    id: 'brewhouse-tower',
    shortName: 'Brewhouse Tower',
    zone: 'LION BREWERY • LOT ONE (c)',
    title: '4-Storey Brewhouse Tower',
    subtitle: 'Gravity-Fed Brewing Tower with Arches Under',
    facts: [
      { label: '1914 Auction Survey', text: 'Ref. c: Four-storey brick brewhouse tower with open arches beneath, housing the Refrigerator Room and upper cold-liquor tank lofts.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(breweryLocalToWorld, [41.8, -2.6], [45.4, -2.6], [43.6, -2.6], 3.0, [43.6, 1.8], {
    id: 'brewery-office',
    shortName: 'Brewery Office',
    zone: 'LION BREWERY • LOT ONE (l)',
    title: 'Manager’s & Lofty Office',
    subtitle: 'Chamfered 2-Storey Counting House',
    facts: [
      { label: '1914 Auction Survey', text: 'Ref. l: Chamfered two-storey brick office overlooking the main dray yard, fitted with wall safe, ledgers, desks and shelving.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(breweryLocalToWorld, [39.5, 3.9], [51.6, 3.9], [45.5, 3.9], 4.4, [44.5, -1.0], {
    id: 'mash-tun',
    shortName: 'Engine & Mash Tun',
    zone: 'LION BREWERY • LOT ONE (d)',
    title: 'Engine Room & Mash Tun',
    subtitle: '10 HP Ramsden Steam Engine & Malt Hopper (3 Floors)',
    facts: [
      { label: '1914 Auction Survey', text: 'Ref. d: Three-storey production range housing the 10 HP Ramsden steam engine, grist/meal room and overhead malt hopper feeding the mash tun.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(breweryLocalToWorld, [45.5, -1.2], [64.0, -1.2], [55.0, -1.2], 3.4, [55.0, 2.4], {
    id: 'beer-stores',
    shortName: 'Bottling Stores',
    zone: 'LION BREWERY • LOT ONE (m)',
    title: 'Bottling & Beer Stores (2 Floors)',
    subtitle: 'Tapered 75-Foot Range Reaching Back Lane',
    facts: [
      { label: '1914 Auction Survey', text: 'Ref. m: Two-storey tapered 75-foot brick and tiled beer and bottling store running along the north-west boundary all the way to Back Lane.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(breweryLocalToWorld, [51.5, 4.2], [66.0, 4.2], [58.5, 4.2], 3.5, [57.5, 0.2], {
    id: 'fermenting-room',
    shortName: 'Fermenting Room',
    zone: 'LION BREWERY • LOT ONE (f / g)',
    title: 'Fermenting & Tun Room',
    subtitle: '60-Barrel & 15-Barrel Vats & Back Lane Wing',
    facts: [
      { label: '1914 Auction Survey', text: 'Refs. f & g: Fermenting and tun room housing 60-barrel and 15-barrel working vats, with an L-wing and timber yard gates opening onto Back Lane.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(stablesLocalToWorld, [1.7, 0.5], [1.7, 4.2], [1.7, 2.3], 2.0, [8.0, 4.5], {
    id: 'lot2-harness-room',
    shortName: 'Harness Room',
    zone: 'LOT TWO • BACK LANE (p)',
    title: 'Men’s & Harness Room',
    subtitle: 'Chamfered 1-Storey Room at Yard Entrance',
    facts: [
      { label: '1899 & 1914 Survey', text: 'Ref. p: Chamfered single-storey brick men’s and harness room flanking the Back Lane entrance to Lot Two’s stables and dray yard.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(stablesLocalToWorld, [1.0, 0.5], [16.5, 0.5], [8.8, 0.5], 3.4, [8.8, 8.2], {
    id: 'lot2-stables',
    shortName: '7-Stall Stables',
    zone: 'LOT TWO • BACK LANE (n)',
    title: 'Modern 7-Stall Stables (2 Floors)',
    subtitle: 'Dray Horse Stables, Loose Boxes & Hayloft Hoist',
    facts: [
      { label: '1899 & 1914 Survey', text: 'Ref. n: Two-storey brick stables with cast-iron lattice windows, seven dray-horse stalls, loose boxes and upper hayloft sack hoist staging.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(stablesLocalToWorld, [20.4, 1.2], [27.0, 1.2], [23.5, 1.2], 3.0, [20.5, 8.0], {
    id: 'lot2-cart-shed',
    shortName: 'Cart Shed & Store',
    zone: 'LOT TWO • STABLE YARD',
    title: 'Cart Shed & Corner Store Room',
    subtitle: 'Sliding-Door Dray Bay & Loft Store',
    facts: [
      { label: '1899 & 1914 Survey', text: 'Two-division sliding-door Cart Shed adjoining the corner Store Room and upper loft on the far side of the cobbled stable yard.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeLocalBuilding(stablesLocalToWorld, [21.0, 9.4], [26.3, 9.4], [23.5, 9.4], 2.6, [18.5, 4.2], {
    id: 'lot2-coopers-sheds',
    shortName: 'Coopers & Dray Sheds',
    zone: 'LOT TWO • STABLE YARD (o)',
    title: 'Sugar, Open, Coopers & Dray Sheds',
    subtitle: 'South Yard Range & Grass Garden',
    facts: [
      { label: '1899 & 1914 Survey', text: 'Ref. o: Exact 1899 plan bay order — Sugar Store, Covered Open Shed, Coopers’ Shop and Dray Sheds, enclosed by a curved yard wall and grass garden.' }
    ],
    source: '1899 & 1914 Lion Brewery Survey Particulars'
  }),
  makeBuilding({
    id: 'adcock',
    shortName: 'S. Adcock',
    zone: 'MARKET PLACE & DUKE ST CORNER',
    title: 'Samuel Adcock — Grocer',
    subtitle: 'Grocer, Stationer & Former Postmaster',
    anchor: adcockAnchor,
    targetH: 3.4,
    viewDist: 7.5,
    facts: [
      { label: '1891 Census (Dw. 42)', text: 'Samuel Adcock (50), Grocer & Postmaster, Market Square — with apprentice grocer.' },
      { label: 'Kelly’s 1899–1911', text: 'Listed at Post office, Market pl (1899); grocer & stationer, Duke street (1903–07, after Post Office moved across to William Wright); Market place (1911).' },
      { label: 'Neighbours', text: 'Directly south of Charles Bloss (draper) and George Hillsden (grocer) on Duke Street East.' }
    ],
    source: 'Kelly’s Directory (1899–1911) • 1891 Census'
  }),
  makeBuilding({
    id: 'bloss-hillsden',
    shortName: 'Bloss & Hillsden',
    zone: 'DUKE STREET • EAST SIDE',
    title: 'Charles Bloss & George Hillsden',
    subtitle: 'Drapers, Clothiers & Grocers',
    anchor: dukeEast0Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 6.0,
    facts: [
      { label: '1891 Census (Dw. 45–47)', text: 'Directly north of Samuel Adcock: Thomas E. White (builder), Charles Bloss (48, draper, with son & assistant) and George Hillsden (71, grocer, with daughter Martha).' },
      { label: 'Kelly’s 1899–1911', text: 'Charles Bloss / Bloss & Son (clothiers & drapers; sec. of Literary Institute) and George Hillsden (shopkeeper; widow Mrs. Sarah Hillsden, lace maker, in 1911).' },
      { label: 'Nearby Outfitters', text: 'Duke Street also housed Charles F. Henley (outfitter, 1903–07), Mrs. Maria Jones (draper, 1903–11) & Gilbert Watling (grocer, 1911).' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911)'
  }),
  makeBuilding({
    id: 'george-lacey',
    shortName: 'George Lacey',
    zone: 'DUKE STREET • EAST SIDE',
    title: 'George Lacey — Builder & Ironmonger',
    subtitle: 'Builders’ Premises North of Hillsden’s',
    anchor: dukeEast1Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.5,
    viewDist: 6.5,
    facts: [
      { label: 'Kelly’s 1899–1911', text: 'George Lacey, builder & ironmonger, Duke street — listed continuously across 1899, 1903, 1907 and 1911.' },
      { label: '1891 Census (Dw. 48–49)', text: 'Immediately north of George Hillsden (Dw. 47): Thomas Syred (45), Builder, and Obed Lacey (77), Gardener.' }
    ],
    source: 'Kelly’s Directory (1899–1911) • 1891 Census'
  }),
  makeBuilding({
    id: 'duke-east-cottages',
    shortName: 'Duke St East Cottages',
    zone: 'DUKE STREET • EAST SIDE',
    title: 'Duke Street Lace & Trade Cottages',
    subtitle: 'Chiltern Lace-Makers, Dressmakers & Brewery Hands',
    anchor: dukeEast2Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.3,
    viewDist: 7.0,
    facts: [
      { label: '1891 Census (Dw. 50–51)', text: 'John Ray with dressmaker daughter Helen & apprentice Beatrice Lucas; Gains & Eliza Aldridge (lace maker) with 12-year-old beaded lace maker Nellie Dorsett.' },
      { label: '1891 Census (Dw. 52–53)', text: 'Luke Rogers (34), Brewer’s Labourer (later Parkfield beer retailer), and Charlie Ayres (25), Grocer’s Assistant (later High St grocer).' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1903–1907)'
  }),
  makeBuilding({
    id: 'duke-north-gas',
    shortName: 'North Duke St & Gas Co.',
    zone: 'DUKE STREET • NORTH EAST',
    title: 'North Duke Street & Gas Works',
    subtitle: 'Approach to Aylesbury Road & Gas Light Co. Offices',
    anchor: dukeEast3Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.3,
    viewDist: 7.0,
    facts: [
      { label: '1891 Census (Dw. 54–56)', text: 'Last cottages before Aylesbury Road: Elizabeth Crook (57), Nathaniel Poulton (80, bricklayer) & family, and Thomas Hanwell (71).' },
      { label: 'Kelly’s 1903–1911', text: 'Princes Risborough Gas Light & Coke Co. Ltd. (founded 1865; George Lane, manager) moved its offices to Duke street by 1903; gas maker Benjamin Carter lived nearby at Busketts (Dw. 73).' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911)'
  }),
  makeBuilding({
    id: 'buckingham-arms',
    shortName: 'Buckingham Arms',
    zone: 'DUKE STREET • NORTH WEST',
    title: 'Buckingham Arms P.H.',
    subtitle: 'Henry James Rutland • North End of Duke Street',
    anchor: dukeWest5Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 7.0,
    facts: [
      { label: 'Kelly’s 1899–1911', text: 'Henry James Rutland, Buckingham Arms P.H., Duke street — listed continuously from 1899 through 1911.' },
      { label: '1891 Census (Dw. 74)', text: 'Thomas Rutland (59) and son Henry J. Rutland (28), Licensed Victualler — first house on Duke Street south of Busketts / Gas Works (Dw. 73).' },
      { label: 'Heritage Note', text: 'Stood near the Duke Street / Longwick Road entrance; rebuilt in 1937 and later demolished.' }
    ],
    source: 'Kelly’s Directory (1899–1911) • 1891 Census'
  }),
  makeBuilding({
    id: 'jacobs-jackman',
    shortName: 'Jacobs & Jackman',
    zone: 'DUKE STREET • WEST SIDE',
    title: 'Jacobs’ Smithy & Jackman’s Butcher',
    subtitle: 'Blacksmith & Butcher Immediately South of Buckingham Arms',
    anchor: dukeWest4Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 7.0,
    facts: [
      { label: '1891 Census (Dw. 75–76)', text: 'Immediately south of the Rutlands: Mary Jacobs (52, wife of blacksmith James Jacobs) and Solomon Tapping (56, butcher) with baker son Walter.' },
      { label: 'Kelly’s 1899–1911', text: 'James Jacobs (blacksmith, Duke street) and William Edward Jackman (butcher, Duke street) traded here across all four editions 1899–1911.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911)'
  }),
  makeBuilding({
    id: 'duke-west-crown',
    shortName: 'Mid-Duke St & Crown',
    zone: 'DUKE STREET • WEST SIDE',
    title: 'Mid-Duke Street & The Crown P.H.',
    subtitle: 'Schoolmistress, Drayman & Neighbouring Beerhouse',
    anchor: dukeWest3Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 6.8,
    facts: [
      { label: '1891 Census (Dw. 77–79)', text: 'Elizabeth Barefoot (38, schoolmistress), Eliza & Alice Hughes (dressmaker) with brewery drayman Albert Charge, and Frederick Howlett (bricklayer).' },
      { label: 'Kelly’s 1899–1911', text: 'The Crown P.H. on Duke Street was kept by Thomas Morris (1899, also bootmaker), John William Hall (1903), George Jordan (1907) & Frederick Wilkins (1911); Herbert Newitt (cycle agent) joined in 1911.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911)'
  }),
  makeBuilding({
    id: 'busby-coles',
    shortName: 'Busby & Coles',
    zone: 'DUKE STREET • WEST SIDE',
    title: 'Charles Busby & William Coles',
    subtitle: 'Plumber, Glazier & Town Carrier',
    anchor: dukeWest2Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 6.5,
    facts: [
      { label: '1891 Census (Dw. 80–81)', text: 'William Coles (40, carrier to Aylesbury, Thame & Wycombe, with sons Joseph & Thomas) and Charles Busby (28, plumber & painter) with brother Arthur.' },
      { label: 'Kelly’s 1899–1907', text: 'Charles Busby, plumber & glazier, Duke street (1899–1907); by 1907 George Barras M.R.C.V.S. (vet) & Arthur H. Stevens (sanitary inspector) also had Duke St offices.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1907)'
  }),
  makeBuilding({
    id: 'duke-west-lower',
    shortName: 'Lower Duke St West',
    zone: 'DUKE STREET • WEST SIDE',
    title: 'Cooper’s & Constable’s Cottages',
    subtitle: 'Brewery Cooper, Police Constable & Hairdresser',
    anchor: dukeWest1Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 5.8,
    facts: [
      { label: '1891 Census (Dw. 82–86)', text: 'Thomas Crockett, Police Constable Frederick Fisher (30), carpenter Fred White, laundress Louisa Bass, and Dan Stears (35, Cooper — barrel-maker near Lion Brewery).' },
      { label: 'Kelly’s 1899–1907', text: 'Giles Rogers (hairdresser, Duke street, 1899–1907; moved to High St by 1911) and William Hopcroft (baker, 1899) traded along Duke Street.' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911)'
  }),
  makeBuilding({
    id: 'nottingham',
    shortName: 'H. Nottingham',
    zone: 'DUKE STREET • SW CORNER',
    title: 'Harry Nottingham — Boot Maker',
    subtitle: 'Immediately North of The Wheatsheaf P.H.',
    anchor: dukeWest0Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.5,
    viewDist: 5.5,
    facts: [
      { label: '1891 Census (Dw. 87–88)', text: 'Samuel Bass (groom; son Herbert G. Bass, harness maker, later on Bell St) and Harry Nottingham (39, boot maker & dealer) with schoolmaster boarder Charles S. Brice.' },
      { label: 'Kelly’s 1899–1911', text: 'Henry / Harry Nottingham, boot maker, Duke street — listed continuously from 1899 through 1911 right beside The Wheatsheaf (Dw. 89).' }
    ],
    source: '1891 Census RG12/1143 • Kelly’s (1899–1911)'
  })
];

function closestPointOnSegment(px, pz, a, b) {
  const abx = b[0] - a[0];
  const abz = b[1] - a[1];
  const lenSq = abx * abx + abz * abz;
  if (lenSq <= 1e-6) return [a[0], a[1]];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * abx + (pz - a[1]) * abz) / lenSq));
  return [a[0] + abx * t, a[1] + abz * t];
}

export function createBuildingPopoverController({
  camera,
  getMode,
  isTourRunning,
  isTransitioning = () => false,
  onFocusBuilding = null
}) {
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
  }

  const popoverEl = document.getElementById('building-popover');
  const zoneEl = document.getElementById('bp-zone');
  const titleEl = document.getElementById('bp-title');
  const subtitleEl = document.getElementById('bp-subtitle');
  const factsEl = document.getElementById('bp-facts');
  const sourceEl = document.getElementById('bp-source');
  const counterEl = document.getElementById('bp-counter');
  const closeBtn = document.getElementById('bp-close');
  const prevBtn = document.getElementById('bp-prev');
  const nextBtn = document.getElementById('bp-next');

  const calloutSvg = document.getElementById('directory-callout-svg');
  const lineGrad = document.getElementById('bp-line-grad');
  const lineShadow = document.getElementById('bp-line-shadow');
  const lineMain = document.getElementById('bp-line-main');
  const cardPip = document.getElementById('bp-card-pip');
  const targetGroup = document.getElementById('bp-target');
  const pinsLayer = document.getElementById('directory-pins-layer');

  let enabled = true;
  let activeId = null;
  let dismissedId = null;
  let pinnedId = null;
  let lastSelectMs = -Infinity;
  let wasTransitioning = false;

  const pinPos = new THREE.Vector3();
  const pinDir = new THREE.Vector3();
  const curDir = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();

  // Brief smoothing only when jumping between buildings while card is already open
  let smoothAx = 0;
  let smoothAy = 0;
  let hasSmoothAnchor = false;
  let switchSmoothUntil = 0;

  const markerItems = MARKET_BUILDINGS.map((b) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bp-marker';
    btn.setAttribute('aria-label', `Inspect ${b.shortName}`);
    const dot = document.createElement('span');
    dot.className = 'bp-marker-dot';
    dot.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'bp-marker-label';
    label.textContent = b.shortName;
    btn.append(dot, label);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectBuilding(b.id, false);
    });
    pinsLayer?.appendChild(btn);
    return { building: b, btn };
  });

  function openPopover() {
    if (!popoverEl) return;
    if (typeof popoverEl.showPopover === 'function') {
      try {
        if (!popoverEl.matches(':popover-open')) popoverEl.showPopover();
      } catch (_) {
        // Fallback handled via .is-open class
      }
    }
    popoverEl.classList.add('is-open');
  }

  function closePopover() {
    if (!popoverEl) return;
    if (typeof popoverEl.hidePopover === 'function') {
      try {
        if (popoverEl.matches(':popover-open')) popoverEl.hidePopover();
      } catch (_) {
        // Fallback handled via .is-open class
      }
    }
    popoverEl.classList.remove('is-open');
  }

  function renderBuilding(building) {
    if (!popoverEl || !building) return;
    const idx = MARKET_BUILDINGS.findIndex((b) => b.id === building.id);
    if (zoneEl) zoneEl.textContent = building.zone;
    if (titleEl) titleEl.textContent = building.title;
    if (subtitleEl) subtitleEl.textContent = building.subtitle;
    if (counterEl && idx >= 0) {
      counterEl.textContent = `${idx + 1} / ${MARKET_BUILDINGS.length}`;
    }
    if (factsEl) {
      factsEl.replaceChildren();
      for (const fact of building.facts) {
        const row = document.createElement('div');
        row.className = 'bp-fact';
        const dt = document.createElement('dt');
        dt.textContent = fact.label;
        const dd = document.createElement('dd');
        dd.textContent = fact.text;
        row.append(dt, dd);
        factsEl.appendChild(row);
      }
    }
    if (sourceEl) sourceEl.textContent = building.source;
  }

  function showBuilding(building) {
    if (!building) return;
    if (activeId !== building.id) {
      const wasOpen = Boolean(activeId);
      renderBuilding(building);
      activeId = building.id;
      if (wasOpen && hasSmoothAnchor) {
        switchSmoothUntil = performance.now() + 180;
      } else {
        hasSmoothAnchor = false;
        switchSmoothUntil = 0;
      }
    }
    openPopover();
  }

  function hideCallout() {
    calloutSvg?.classList.remove('is-visible');
  }

  function hideMarkers() {
    for (const m of markerItems) {
      m.btn.style.display = 'none';
    }
  }

  function hideCurrent() {
    activeId = null;
    hasSmoothAnchor = false;
    closePopover();
    hideCallout();
  }

  function dismiss() {
    if (activeId) dismissedId = activeId;
    pinnedId = null;
    hideCurrent();
  }

  function selectBuilding(id, moveCamera = false) {
    const target = MARKET_BUILDINGS.find((b) => b.id === id);
    if (!target) return null;
    enabled = true;
    dismissedId = null;
    pinnedId = target.id;
    pinPos.copy(camera.position);
    camera.getWorldDirection(pinDir);
    showBuilding(target);
    if (moveCamera && onFocusBuilding) {
      onFocusBuilding(target);
    }
    updateVisuals();
    return target.id;
  }

  function stepBuilding(delta) {
    const len = MARKET_BUILDINGS.length;
    const curIdx = activeId ? MARKET_BUILDINGS.findIndex((b) => b.id === activeId) : -1;
    const nextIdx = curIdx >= 0 ? (curIdx + delta + len) % len : (delta > 0 ? 0 : len - 1);
    selectBuilding(MARKET_BUILDINGS[nextIdx].id, true);
  }

  closeBtn?.addEventListener('click', dismiss);
  prevBtn?.addEventListener('click', () => stepBuilding(-1));
  nextBtn?.addEventListener('click', () => stepBuilding(1));

  function distanceToAnchor(cx, cz, anchor) {
    if (anchor.omni) {
      return {
        d: Math.hypot(anchor.x - cx, anchor.z - cz),
        frontOk: true
      };
    }
    const [qx, qz] = closestPointOnSegment(cx, cz, anchor.p0, anchor.p1);
    const signedN = (cx - qx) * anchor.nx + (cz - qz) * anchor.nz;
    return {
      d: Math.hypot(cx - qx, cz - qz),
      frontOk: signedN >= -0.8
    };
  }

  function evaluateCandidate() {
    const cx = camera.position.x;
    const cz = camera.position.z;

    let best = null;
    let dismissedStillFocused = false;

    for (const b of MARKET_BUILDINGS) {
      const { d, frontOk } = distanceToAnchor(cx, cz, b.anchor);
      if (!frontOk) continue;

      const radius = (b.id === activeId || b.id === dismissedId) ? b.exitRadius : b.enterRadius;
      if (d > radius) continue;

      tmpProj.copy(b.target3D).project(camera);
      if (tmpProj.z <= -1 || tmpProj.z >= 1) continue;
      if (Math.abs(tmpProj.x) > 0.88 || Math.abs(tmpProj.y) > 0.88) continue;

      const centerDist = Math.hypot(tmpProj.x, tmpProj.y);
      if (centerDist >= 0.62 && !(d < 6.0 && centerDist < 0.82)) continue;

      if (b.id === dismissedId) dismissedStillFocused = true;

      const score = centerDist * 14.0 + d * 0.45 - (b.id === activeId ? 0.65 : 0);
      if (!best || score < best.score) {
        best = { building: b, score };
      }
    }

    if (dismissedId && (!dismissedStillFocused || (best && best.building.id !== dismissedId))) {
      dismissedId = null;
    }

    return best ? best.building : null;
  }

  function updateVisuals() {
    const hudHidden = document.body.classList.contains('hud-hidden');
    const inWalk = getMode() === 'walk' && !isTourRunning();

    if (!enabled || hudHidden || !inWalk) {
      hideCallout();
      hideMarkers();
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = camera.position.x;
    const cz = camera.position.z;

    // 1. Update nearby clickable brass waypoint markers
    for (const { building, btn } of markerItems) {
      if (building.id === activeId) {
        btn.style.display = 'none';
        continue;
      }
      const { d, frontOk } = distanceToAnchor(cx, cz, building.anchor);
      if (!frontOk || d > 26.0) {
        btn.style.display = 'none';
        continue;
      }
      tmpProj.copy(building.target3D).project(camera);
      if (tmpProj.z <= -1 || tmpProj.z >= 1 || Math.abs(tmpProj.x) > 0.94 || Math.abs(tmpProj.y) > 0.94) {
        btn.style.display = 'none';
        continue;
      }
      const sx = (tmpProj.x * 0.5 + 0.5) * w;
      const sy = (-tmpProj.y * 0.5 + 0.5) * h;
      btn.style.display = 'flex';
      btn.style.left = `${sx}px`;
      btn.style.top = `${sy}px`;
    }

    // 2. Update SVG leader line & target reticle for active building
    const activeBuilding = activeId ? MARKET_BUILDINGS.find((b) => b.id === activeId) : null;
    if (!activeBuilding || !calloutSvg || !popoverEl) {
      hideCallout();
      return;
    }

    tmpProj.copy(activeBuilding.target3D).project(camera);
    if (tmpProj.z <= -1 || tmpProj.z >= 1 || Math.abs(tmpProj.x) > 1.04 || Math.abs(tmpProj.y) > 1.04) {
      hideCallout();
      return;
    }

    const rawAx = (tmpProj.x * 0.5 + 0.5) * w;
    const rawAy = (-tmpProj.y * 0.5 + 0.5) * h;
    const now = performance.now();
    if (!hasSmoothAnchor || now >= switchSmoothUntil) {
      smoothAx = rawAx;
      smoothAy = rawAy;
      hasSmoothAnchor = true;
    } else {
      smoothAx += (rawAx - smoothAx) * 0.32;
      smoothAy += (rawAy - smoothAy) * 0.32;
    }
    const ax = smoothAx;
    const ay = smoothAy;

    const rect = popoverEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      hideCallout();
      return;
    }

    let cardX;
    let cardY;
    let c1x;
    let c1y;
    let c2x;
    let c2y;

    if (ax < rect.left - 14) {
      cardX = rect.left;
      cardY = Math.min(rect.bottom - 24, Math.max(rect.top + 24, rect.top + 36));
      const dist = Math.hypot(cardX - ax, cardY - ay);
      const bend = Math.min(95, Math.max(30, dist * 0.32));
      c1x = cardX - bend;
      c1y = cardY;
      c2x = ax + (cardX - ax) * 0.22;
      c2y = ay;
    } else if (ay < rect.top - 14) {
      cardX = Math.max(rect.left + 28, Math.min(rect.right - 28, ax));
      cardY = rect.top;
      const dist = Math.hypot(cardX - ax, cardY - ay);
      const bend = Math.min(80, Math.max(26, dist * 0.34));
      c1x = cardX;
      c1y = cardY - bend;
      c2x = ax;
      c2y = ay + Math.min(60, Math.abs(cardY - ay) * 0.35);
    } else if (ax > rect.right + 14) {
      cardX = rect.right;
      cardY = Math.min(rect.bottom - 24, Math.max(rect.top + 24, rect.top + 36));
      const dist = Math.hypot(cardX - ax, cardY - ay);
      const bend = Math.min(95, Math.max(30, dist * 0.32));
      c1x = cardX + bend;
      c1y = cardY;
      c2x = ax + (cardX - ax) * 0.22;
      c2y = ay;
    } else {
      // Target lies directly behind the card itself
      hideCallout();
      return;
    }

    const pathD = `M ${cardX.toFixed(1)} ${cardY.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${ax.toFixed(1)} ${ay.toFixed(1)}`;
    lineShadow?.setAttribute('d', pathD);
    lineMain?.setAttribute('d', pathD);
    if (lineGrad) {
      lineGrad.setAttribute('x1', cardX.toFixed(1));
      lineGrad.setAttribute('y1', cardY.toFixed(1));
      lineGrad.setAttribute('x2', ax.toFixed(1));
      lineGrad.setAttribute('y2', ay.toFixed(1));
    }
    if (cardPip) {
      cardPip.setAttribute('cx', cardX.toFixed(1));
      cardPip.setAttribute('cy', cardY.toFixed(1));
    }
    targetGroup?.setAttribute('transform', `translate(${ax.toFixed(1)}, ${ay.toFixed(1)})`);
    calloutSvg.classList.add('is-visible');
  }

  function update(force = false) {
    if (!popoverEl) return;

    const hudHidden = document.body.classList.contains('hud-hidden');
    if (!enabled || hudHidden || getMode() !== 'walk' || isTourRunning()) {
      pinnedId = null;
      wasTransitioning = false;
      hideCurrent();
      hideMarkers();
      return;
    }

    const transitioningNow = isTransitioning();
    if (wasTransitioning && !transitioningNow && pinnedId) {
      pinPos.copy(camera.position);
      camera.getWorldDirection(pinDir);
    }
    wasTransitioning = transitioningNow;

    const now = performance.now();
    if (force || now - lastSelectMs >= 60) {
      lastSelectMs = now;

      if (pinnedId) {
        if (!transitioningNow) {
          camera.getWorldDirection(curDir);
          const moved = camera.position.distanceTo(pinPos) > 2.2;
          const turned = curDir.dot(pinDir) < 0.85;
          if (moved || turned) {
            pinnedId = null;
          }
        }
      }

      if (pinnedId) {
        const pinned = MARKET_BUILDINGS.find((b) => b.id === pinnedId);
        if (pinned) {
          showBuilding(pinned);
        } else {
          pinnedId = null;
        }
      }

      if (!pinnedId) {
        const best = evaluateCandidate();
        if (!best || best.id === dismissedId) {
          hideCurrent();
        } else {
          showBuilding(best);
        }
      }
    }

    updateVisuals();
  }

  function setEnabled(on) {
    enabled = Boolean(on);
    if (!enabled) {
      pinnedId = null;
      dismissedId = null;
      hideCurrent();
      hideMarkers();
    } else {
      update(true);
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function showById(id, moveCamera = false) {
    if (!id) {
      pinnedId = null;
      update(true);
      return null;
    }
    return selectBuilding(id, moveCamera);
  }

  return {
    update,
    setEnabled,
    isEnabled: () => enabled,
    toggle,
    dismiss,
    showById,
    getActiveId: () => activeId,
    buildings: MARKET_BUILDINGS
  };
}
