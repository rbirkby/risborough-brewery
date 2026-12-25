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

// One anchor along the fronts of adjoining houses, listed from one end of the row.
function rowFrontAnchor(row) {
  const ends = [row[0], row[row.length - 1]].map(rectFrontAnchor);
  const points = ends.flatMap(a => [a.p0, a.p1]);
  let best = [points[0], points[1]], span = 0;
  for (const p of points.slice(0, 2)) for (const q of points.slice(2)) {
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (length > span) [best, span] = [[p, q], length];
  }
  const nx = ends[0].nx + ends[1].nx, nz = ends[0].nz + ends[1].nz, n = Math.hypot(nx, nz);
  return { p0: best[0], p1: best[1], nx: nx / n, nz: nz / n };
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

// Listing names can reflect later uses of the same premises.
function historicEngland(number, name, grade = 'II') {
  return {
    label: 'Historic England • Grade ' + grade,
    text: `${name} (list entry ${number})`,
    href: `https://historicengland.org.uk/listing/the-list/list-entry/${number}`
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
const highStWestAnchor = rectFrontAnchor(SQUARE_BUILDINGS.southAndChurchEnd[4]);
const george = SQUARE_BUILDINGS.highStEast[2];
const georgeAnchor = edgeAnchor(george.polyWorld[5], george.polyWorld[4], george.rotY);
const georgeShopsAnchor = edgeAnchor(george.polyWorld[3], george.polyWorld[2], george.rotY);
const jonesDraperAnchor = rectFrontAnchor(SQUARE_BUILDINGS.highStEast[1]);
const surgeonAnchor = rectFrontAnchor(SQUARE_BUILDINGS.highStEast[0]);
const barnardAnchor = rectFrontAnchor(SQUARE_BUILDINGS.frontCottages);
const lionAnchor = lionBreweryFrontAnchor();
const adcockAnchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeEastCottages);
const dukeEast0Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeEast[0]);
const dukeEast1Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeEast[1]);
// The census gives the order of the households, not which house each one had.
const dukeEastCottagesAnchor = rowFrontAnchor(SQUARE_BUILDINGS.dukeEast.slice(3, 6));
const dukeWestMidAnchor = rowFrontAnchor(SQUARE_BUILDINGS.dukeWest.slice(3, 7));
const dukeWestLowerAnchor = rowFrontAnchor(SQUARE_BUILDINGS.dukeWest.slice(1, 3));
const dukeWest0Anchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeWest[0]);
const crownAnchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeWest[7]);
const dukeWestNorthAnchor = rowFrontAnchor(SQUARE_BUILDINGS.dukeWest.slice(8));
const dukeEastNorthAnchor = rectFrontAnchor(SQUARE_BUILDINGS.dukeEast[6]);
const buckinghamArmsAnchor = rectFrontAnchor(SQUARE_BUILDINGS.buckinghamArms);

export const MARKET_BUILDINGS = [
  makeBuilding({
    id: 'wheatsheaf',
    shortName: 'The Wheatsheaf',
    zone: 'MARKET PLACE • NW CORNER',
    title: 'The Wheatsheaf P.H.',
    subtitle: 'Later Lloyds Bank',
    anchor: wheatsheafAnchor,
    targetH: 3.8,
    facts: [
      { label: '1901 Census (Sched. 87)', text: 'William Spence (53), Licensed Victualler / Publican (b. Leeds), with wife Sarah and children Maud (21), Arthur (17) and Grace (15).' },
      { label: 'Kelly’s 1903', text: 'Oliver Snelling, Wheatsheaf P.H., Market place (preceded by Edgar Short in 1899 and William Spence in 1901).' },
      { label: 'By 1907–10', text: 'No longer listed as a pub in 1907; taken over by Capital & Counties Bank Ltd. around 1910.' },
      {
        label: 'Full house, 1904',
        text: 'Whitsun visitors on bicycles and in motors filled the town, and some struggled to find a bed. Twenty-five stayed at the Wheatsheaf.',
        links: [
          { text: 'Bucks Herald, 28 May 1904', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19040528&page=2&article=005' }
        ]
      }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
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
      { label: '1901 Census (Sched. 88)', text: 'Thomas Wright (62), House Builder (Employer), with wife Emma and plumber son George Wright (19); adjacent Sched. 89 uninhabited.' },
      { label: 'Kelly’s 1903', text: 'William Wright, sub-postmaster — Post, Money Order, Telegraph, Parcel Post & Savings Bank (moved from Adcock’s after 1901, then to High St by 1907).' },
      { label: 'Kelly’s 1903–07', text: 'Thomas Wright, plumber & glazier, remained listed at Market place in both 1903 and 1907.' }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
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
      { label: '1901 Census (Sched. 90)', text: 'William Martin Harris (38), Saddler & Harness Maker, with wife Alice, four children (Mabel, Martin, Dorothy & Leslie) and domestic servant Ethel Rixon (15).' },
      { label: 'Kelly’s 1903 & 1907', text: 'William Martin Harris, saddler & harness maker & fly proprietor, Market place (“Horses & Traps for Hire”).' },
      { label: 'Heritage Note', text: '17th-century twin-gabled timber-framed house with coach archway leading to rear stables and cart sheds.' },
      {
        label: 'Bolting horse, 1892',
        text: 'A horse Harris was harnessing kicked and bolted. He ran at its head until it crushed him against the churchyard wall and dislocated his wrist.',
        links: [
          { text: 'Bucks Herald, 6 Aug 1892', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F18920806&page=5&article=027' }
        ]
      },
      historicEngland(1332052, 'The Gables')
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
  }),
  makeBuilding({
    id: 'old-vicarage',
    shortName: 'Old Vicarage',
    zone: 'MARKET PLACE • NW SIDE',
    title: 'The Old Vicarage',
    subtitle: 'Dr. Joseph Mackay (1901) & Dr. John Thomson Bell (1903–07)',
    anchor: oldVicarageAnchor,
    targetH: 3.8,
    facts: [
      { label: '1901 Census (Sched. 91)', text: 'Dr. Joseph Boyle Mackay (37), Physician & Surgeon (b. Ireland), with housekeeper Hannah Alcock (23) and servant Annie Cook (16).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Dr. John Thomson Bell, surgeon, Medical Officer & Public Vaccinator (5th District, Wycombe Union) — Market place (1903), Old Vicarage (1907).' },
      { label: 'Practice', text: 'Also medical officer to Bledlow Union Schools and Princes Risborough Post Office.' },
      historicEngland(1159733, 'Premises of JB Heath Limited and The Corner Shop')
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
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
      { label: '1901 Census (Sched. 92)', text: 'Henry Horton (75), Road Labourer, with wife Emma, stepsons Walter (28, farm carter) & Herbert Dowler (19, fruiterer’s carman), and children Alice & James — first house west of Old Vicarage.' },
      { label: 'Kelly’s 1903–07', text: 'Church Street trades included Herbert Hickman (Rising Sun P.H.), Albert Woods (shoemaker) & James Floyd (nurseryman).' },
      { label: 'Architecture', text: 'Brick-fronted gable house with a timber across the front between each storey, carrying the historic enamel “Church Street” nameplate. It was rendered later.' },
      {
        label: 'James Horton',
        text: 'Henry and Emma Horton’s son James, who had worked at a brewery in Richmond, was killed on the Somme on 16 August 1916, aged 26.',
        links: [
          { text: 'Buckinghamshire Remembers', href: 'https://buckinghamshireremembers.org.uk/php_scripts/Cas_Print.php?id=1247' }
        ]
      },
      historicEngland(1125829, 'Trev Childrens Wear')
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
  }),
  makeBuilding({
    id: 'old-library',
    shortName: 'Parrott Hall Cottages',
    zone: 'CHURCH STREET • NORTH SIDE',
    title: 'Parrott Hall Cottages',
    subtitle: '15th-Century Jettied Range (later The Old Library)',
    anchor: radhuniCottAnchor,
    targetH: 3.2,
    viewDist: 7.5,
    facts: [
      { label: '1901 Census (Sched. 93–97)', text: 'Working cottages: Henry Clark (41, farm labourer, with 6 children), dressmaker Sarah Barr (56) & carpenter boarder Charles Wright, and laundress Lydia Fox (65) with grandson George Bowden; two cottages unoccupied (#95, #97).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Neighbouring Church Street beerhouses & trades included Rising Sun P.H. (H. Hickman 1903–07), The Star P.H. (J. Rogers), beer retailer H. Talbot (1907) & R. Wood (dairyman, 1907).' },
      { label: 'Heritage Note', text: 'Grade II listed 15th-century jettied timber-framed and brick cottage range with catslide dormers; later the town library.' },
      historicEngland(1125817, 'Library')
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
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
      { label: 'Malting Trade', text: 'Formerly operated by Lion Brewery founder Thomas Parsons, then acquired by Aylesbury firm North & Randall; parish well stood beside the yard approach.' },
      { label: '1901 Census (Sched. 98a–98b)', text: 'Immediately west at Church End stood pillow lace maker Ellen Danser (48) at Church Cottage and farmer John East (47) at Manor House.' },
      { label: 'Beyond Church End', text: 'Just west lay St Mary’s Church, Manor Farm Lane (Jesse Langstone) and The Butts (schoolmaster James Royston & Mary Shelton).' }
    ],
    source: '1901 Census RG13/1352 • 1897 OS Survey • Local Archives'
  }),
  makeBuilding({
    id: 'church-end-tudor',
    shortName: 'Corner Cottage',
    zone: 'CHURCH END • SOUTH SIDE',
    title: 'Corner Cottage',
    subtitle: 'Timber-Framed Cottage West of The Rising Sun',
    anchor: churchEndTudorAnchor,
    targetH: 3.3,
    viewDist: 6.8,
    facts: [
      { label: '1901 Census (Sched. 103)', text: 'Four-room cottage immediately west of The Rising Sun P.H. (Sched. 104): Henry Busby (61), Painter & Decorator (Employer, b. Princes Risborough), with wife Maria (58, b. Bledlow).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Henry Busby was not listed separately in Kelly’s (unlike Duke Street plumber Charles Busby); his neighbour Herbert Hickman kept The Rising Sun P.H. next door in both 1903 and 1907.' },
      {
        label: 'Runaway horse, 1903',
        text: 'Herbert Hickman’s horse bolted down the High Street with his van and made for the Rising Sun yard. A wheel knocked a hole in Mrs. Busby’s cottage wall, and bricks fell into the room.',
        links: [
          { text: 'Bucks Herald, 9 May 1903', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19030509&page=5&article=018' }
        ]
      },
      historicEngland(1125818, 'Corner Cottage')
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907) • Bucks Herald (1903)'
  }),
  makeBuilding({
    id: 'timothy-east',
    shortName: 'The Rising Sun',
    zone: 'CHURCH END • SOUTH SIDE',
    title: 'The Rising Sun',
    subtitle: 'Public House • Herbert Hickman (1903–07)',
    anchor: timothyEastAnchor,
    targetH: 3.4,
    viewDist: 7.8,
    facts: [
      { label: '1901 Census (Sched. 104)', text: 'Entered as “The Rising Sun P.H” — uninhabited on census night (“In Occupation”), standing between Henry Busby (Sched. 103) and coal merchant Timothy East (Sched. 105).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Listed in both Commercial and County Public Houses as “Hickman Herbert, Rising Sun P.H., Church street” (Herbert moved here from High Street after 1901).' },
      { label: 'Gable Wall & East’s Yard', text: 'The painted gable signage advertised Timothy East’s adjoining coal, hide, skin, manure & G.W./G.C. railway carting yard to the left (Sched. 105: Timothy East, 55, wife Ann, 49, & eight children; Kelly’s 1903 & 1907).' },
      {
        label: 'Closed, 1907',
        text: 'Police told magistrates the pub had hardly a dozen customers a week besides the landlord’s own men. Its licence was not renewed, and £448 17s was paid in compensation. By 1934 it was described as a private house.',
        links: [
          { text: 'Bucks Advertiser, 9 Mar 1907', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0002028%2F19070309&page=6&article=139' },
          { text: 'Bucks Herald, 4 Jan 1908', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19080104&page=6&article=035' },
          { text: 'Bucks Herald, 6 Apr 1934', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19340406&page=15&article=311' }
        ]
      },
      historicEngland(1159544, 'The Old Garden Centre (former Rising Sun)')
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907) • Historic England'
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
      { label: '1901 Census (Sched. 106–108)', text: 'East of Timothy East stood two unoccupied cottages (#106–107) and John Bernard Bailey (59) — the 1901 census enumerator himself — Assistant Overseer, Tax Collector, Clerk, Sexton, Carpenter & Painter, with wife Maria & five children.' },
      { label: 'Kelly’s 1903 & 1907', text: 'John B. Bailey (assistant overseer, sexton & tax collector) and dressmaker daughter Miss Maria Bailey (37) listed on Church Street in both 1903 and 1907.' },
      { label: 'Heritage Note', text: 'Grade II listed 16th/17th-century timber-framed pair famed for the mature grapevine climbing its east gable.' },
      {
        label: 'John B. Bailey',
        text: 'Bailey died in October 1921, aged 79, after 56 years as sexton and parish clerk, 52 in the fire brigade and 39 as assistant overseer.',
        links: [
          { text: 'Bucks Herald, 22 Oct 1921', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19211022&page=8&article=183' }
        ]
      },
      historicEngland(1125819, 'Vine House')
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907) • Historic England'
  }),
  makeBuilding({
    id: 'church-st-south-cottages',
    shortName: 'South Cottages',
    zone: 'CHURCH STREET • SOUTH SIDE',
    title: 'The Star P.H. & South Cottages',
    subtitle: 'Coal Carters’ & Labourers’ Terrace',
    anchor: southCottagesAnchor,
    targetH: 3.3,
    viewDist: 7.2,
    facts: [
      { label: '1901 Census (Sched. 109–111)', text: 'The Star P.H. (Jesse Rogers, 31, general labourer, with wife Annie & 2 sons), coal carter Peter Rogers (46, with wheelwright’s labourer son Francis), and agricultural labourer/carman Harry Fox (57).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Working terrace along Church Street South, near Albert Woods (shoemaker), Rupert Wood (dairyman) and Jesse Rogers (beer retailer, 1903).' },
      {
        label: 'The Star closed, 1929',
        text: 'Police told magistrates the pub sold about one barrel a week. Its owner, the Aylesbury Brewery Company, wanted to keep it, but renewal was refused on 13 June 1929. £450 was paid in compensation, and it was to close by 31 December. By 1934 it was a private house.',
        links: [
          { text: 'Bucks Herald, 8 Mar 1929', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19290308&page=14&article=279' },
          { text: 'Bucks Examiner, 3 Jan 1930', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0002490%2F19300103&page=9&article=133' },
          { text: 'Bucks Herald, 6 Apr 1934', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19340406&page=15&article=311' }
        ]
      },
      historicEngland(1159549, 'The Close and The Old Star')
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907) • Bucks Herald (1929, 1934) • Bucks Examiner (1930)'
  }),
  makeBuilding({
    id: 'wheelwright-house',
    shortName: 'Cromwell House',
    zone: 'CHURCH STREET • SOUTH SIDE',
    title: 'Cromwell House',
    subtitle: 'Simeon Stone & Emma Stanley • West of Town Farm',
    anchor: wheelwrightAnchor,
    targetH: 3.5,
    viewDist: 6.8,
    facts: [
      { label: '1901 Census (Sched. 112)', text: 'Simeon Stone (40), Coal Carter / Carman, with wife Louisa, three children and railway carman brother Fred Stone (33).' },
      { label: '1901 Census (Sched. 113)', text: 'Immediately west of Town Farm (Sched. 114): widow Emma Stanley (63) with young boarders May Gourcoth (13, Camberwell) and Alice Rice (12).' },
      { label: 'Architecture', text: '2.5-storey weathered red-brick house flanked by wide timber yard gates opening onto Church Street.' },
      historicEngland(1125820, 'Cromwell House')
    ],
    source: '1901 Census RG13/1352 • 1897 OS Survey'
  }),
  makeBuilding({
    id: 'town-farm',
    shortName: 'Town Farm',
    zone: 'CHURCH STREET & MARKET PLACE',
    title: 'Town Farm',
    subtitle: 'Daniel Walker Cook (1901) & Arthur Ives (1903–07)',
    anchor: townFarmAnchor,
    targetH: 3.5,
    facts: [
      { label: '1901 Census (Sched. 114)', text: 'Daniel Walker Cook (59), Farmer, with wife Emily (62) and boarder Charles Joseph Seed (37), Managing Brewer (Employer) of Lion Brewery — immediately west of Horace Ridley’s chemist.' },
      { label: 'Kelly’s 1903 & 1907', text: 'Arthur Ives, farmer, served as Secretary of the Princes Risborough Society for the Protection of Property.' },
      historicEngland(1159566, 'Town Farmhouse')
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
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
      { label: '1901 Census (Sched. 115)', text: 'Horace Ridley (59), Chemist & Druggist (Employer, b. Bury St Edmunds), with wife Annie (69) and sister-in-law Julia Cassmore (68).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Horace Ridley, chemist & stationer, & agent for W. & A. Gilbey Limited, wine & spirit merchants, Market place.' },
      { label: 'Heritage Note', text: 'Later became The Whiteleaf Cross pub; Ridley served as secretary of the Princes Risborough Literary Institute.' },
      historicEngland(1310903, 'The Whiteleaf Cross')
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907) • PRAHS'
  }),
  makeBuilding({
    id: 'tapping',
    shortName: 'No. 2 / Tapping',
    zone: 'MARKET PLACE • NO. 2 (SOUTH)',
    title: 'No. 2 Market Square',
    subtitle: 'Richard Tapping — Boot & Shoemaker',
    anchor: tappingAnchor,
    targetH: 3.5,
    facts: [
      { label: '1901 Census (Sched. 116)', text: 'Richard Tapping (43), Bootmaker / Shoemaker, with wife Emily, five children and three London building-trade lodgers (bricklayer, painter & builder’s foreman) — immediately east of Horace Ridley.' },
      { label: 'Kelly’s 1903 & 1907', text: 'Richard Tapping, boot maker, Market place (moved from Longwick before 1900).' },
      { label: 'Heritage Note', text: 'Grade II listed c. 1840 whitewashed building beside Horace Ridley’s chemist shop.' },
      {
        label: 'Two sons lost',
        text: 'George Tapping, 21, of the Royal Bucks Hussars, was killed at Gallipoli on 21 August 1915. His brother Harold, 18, was killed in France on 17 April 1917.',
        links: [
          { text: 'George Tapping', href: 'https://buckinghamshireremembers.org.uk/php_scripts/Cas_Print.php?id=1275' },
          { text: 'Harold Tapping', href: 'https://buckinghamshireremembers.org.uk/php_scripts/Cas_Print.php?id=1276' }
        ]
      },
      historicEngland(1125828, '2 Market Square')
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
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
      { label: '1901 Census (Sched. 117)', text: 'Thomas Wright (39), Post Office Assistant (b. Malpas, Cheshire — distinct from the older house builder at Sched. 88), with wife Annie (40) and daughter Jessie (15).' },
      { label: 'Kelly’s 1903', text: 'Wright Thomas, jeweller & fancy repository, Belmont house.' },
      { label: 'Kelly’s 1907', text: 'Also Registrar of Marriages (High Wycombe sub-district) & Assistant Overseer for Great & Little Kimble, High street.' }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
  }),
  makeBuilding({
    id: 'high-st-west',
    shortName: 'High St West',
    zone: 'HIGH STREET • WEST SIDE',
    title: 'High Street West Terrace',
    subtitle: 'Hopcroft’s Tailor, Jacobs’ Cycle Works & Ayres’ Grocer',
    anchor: highStWestAnchor,
    targetH: 3.6,
    viewDist: 9.0,
    facts: [
      { label: '1901 Census (Sched. 118–119)', text: 'Immediately south of Belmont House: widow Eliza Elizabeth Clark (76, living on own means) and tailor Job Hopcroft (50, Employer) with wife Julia and school-teacher daughter Bertha (13).' },
      { label: '1901 Census (Sched. 120–121)', text: 'George Jacobs (28), Cycle Agent & Blacksmith, with wife Edith & son Fred; and Charlie Ayres (35), Grocer & Pork Butcher, with wife Jinnie and two grocer’s assistants.' },
      { label: 'Continuing South', text: 'Followed down the west side by baker Annie Darvell (Sched. 122), corn dealer Alfred Horwood (123), retired farmer George Stratton (126) and the Omer Pacha P.H. (138).' }
    ],
    source: '1901 Census RG13/1352 • 1897 OS Survey'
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
      { label: 'Architecture', text: 'Upper floor rebuilt in 1824 by John Grubb; served historically as the Town Council Chamber.' },
      {
        label: 'False alarm, May 1900',
        text: 'A rumour that Mafeking had been relieved had a Union Jack hoisted on the roof, guns fired and oranges handed to children. The evening papers showed the news was premature.',
        links: [
          { text: 'Bucks Herald, 19 May 1900', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19000519&page=8&article=051' }
        ]
      },
      {
        label: 'Steamroller, 1901',
        text: 'A steamroller mending Church Street broke one of the Market House posts, and the Parish Council asked the District Council to replace it.',
        links: [
          { text: 'Bucks Herald, 2 Feb 1901', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19010202&page=8&article=196' }
        ]
      },
      historicEngland(1159718, 'Market House', 'II*')
    ],
    source: 'Kelly’s Directory (1903, 1907) • Historic England'
  }),
  makeBuilding({
    id: 'cross-keys',
    shortName: 'Cross Keys Hotel',
    zone: 'HIGH STREET • EAST SIDE',
    title: 'Cross Keys Hotel',
    subtitle: 'High Street • Fred Hargreaves Wright (1901–03)',
    anchor: rectFrontAnchor(SQUARE_BUILDINGS.crossKeys),
    targetH: 3.5, viewDist: 14,
    facts: [
      { label: '1901 Census (Sched. 29)', text: 'Fred Hargreaves Wright at the Cross Keys, adjoining Owen West’s bakery.' },
      { label: 'Kelly’s 1903', text: 'Listed under Hotels as “Wright Fred Hargreaves, Cross Keys hotel, High street”.' },
      { label: 'Kelly’s 1907', text: 'Succeeded under Hotels by “Pridmore James, Cross Keys hotel, High street”.' },
      { label: 'Town Role (Kelly’s 1903 & 1907)', text: 'Hosted the Princes Risborough Agricultural Association’s annual October dinner alternately with the George Hotel.' },
      historicEngland(1159671, 'The Old Cross Keys')
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907) • Historic England'
  }),
  makeBuilding({
    id: 'west-bakery',
    shortName: 'West’s Bakery',
    zone: 'HIGH STREET • EAST SIDE',
    title: 'Owen West’s Bakery',
    subtitle: 'Baker • High Street',
    anchor: rectFrontAnchor(SQUARE_BUILDINGS.westBakery),
    targetH: 2.9, viewDist: 8,
    facts: [
      { label: '1901 Census (Sched. 30A)', text: 'Owen James West, aged 31, baker, lived between Hickman’s and the Cross Keys Hotel.' },
      { label: 'Kelly’s 1903 & 1907', text: 'Listed in both the Commercial and County Bakers sections as “West Owen, baker, High street”.' },
      {
        label: 'Fire, August 1900',
        text: 'Fire broke out in the larder under the stairs, supposedly started by mice gnawing matches. Neighbour Mr. Hickman helped Mrs. West down, and he and Mr. Castle put it out with pails before the fire engine was needed.',
        links: [
          { text: 'Bucks Herald, 1 Sept 1900', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19000901&page=6&article=031' }
        ]
      }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
  }),
  makeBuilding({
    id: 'george-shops',
    shortName: 'Castle & Hickman',
    zone: 'HIGH STREET • EAST SIDE',
    title: 'Castle’s Bootmakers & Hickman’s',
    subtitle: 'Twin High Street Shops South of The George & Dragon',
    anchor: georgeShopsAnchor,
    targetH: 3.3,
    viewDist: 8.5,
    facts: [
      { label: '1901 Census (Sched. 31)', text: 'Left shop (4 rooms, adjoining the George & Dragon): Joseph Farrington Castle (61), Boot Maker (b. Aylesbury), with wife Jane (43, b. Highgate).' },
      { label: '1901 Census (Sched. 30B)', text: 'Right shop (4 rooms): Herbert Hickman (25), Green Fruit Dealer, with wife Julia (28), daughter Emma (2) and widowed mother Ann Hickman (64), Green Fruit Shopkeeper.' },
      { label: 'Kelly’s 1903 & 1907', text: 'Castle had moved to Parkfield by 1903, when Duke St clothier Charles Bloss briefly listed a High Street boot shop; Mrs. Ann Hickman kept her High Street greengrocer’s / shop through 1907 while Herbert took The Rising Sun P.H., Church Street.' }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
  }),
  makeBuilding({
    id: 'george-hotel',
    shortName: 'George Hotel',
    zone: 'HIGH STREET • NO. 74',
    title: 'The George & Dragon Hotel',
    subtitle: 'Herbert Robert Button • Assembly Rooms & Lecture Hall',
    anchor: georgeAnchor,
    targetH: 3.8,
    viewDist: 9.5,
    facts: [
      { label: '1901 Census (Sched. 32)', text: 'Herbert Robert Button (54, widower), Licensed Victualler / Publican (b. Ashfield, Suffolk), with barmaid daughter Annie Blanch Beatrice (19) and daughter Violet (12).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Herbert Robert Button (1903) followed by Walter J. Clark (1907), proprietors of the George Hotel, Assembly Rooms and Lecture Hall.' },
      { label: 'Town Role', text: 'Joint host with the Cross Keys (Sched. 29, Fred Hargreaves Wright) of the Agricultural Association’s annual October dinner.' },
      {
        label: '59 bottles, 1900',
        text: 'Landlord Herbert Button was secretary of the Licensed Victuallers’ Association, whose dinner at Thame saw about 50 people drink 59 bottles of champagne. When the bill reached court, the judge asked how many days they had stayed.',
        links: [
          { text: 'South Bucks Standard, 22 Feb 1901', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0001609%2F19010222&page=7&article=174' }
        ]
      },
      historicEngland(1125826, 'The George and Dragon')
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
  }),
  makeBuilding({
    id: 'george-jones',
    shortName: 'George Jones',
    zone: 'HIGH STREET • EAST SIDE (439B)',
    title: 'George Jones — Draper',
    subtitle: 'Draper’s Shop & Back High Street Cottage',
    anchor: jonesDraperAnchor,
    targetH: 3.6,
    viewDist: 8.5,
    facts: [
      { label: '1901 Census (Sched. 33)', text: 'George Jones (58), Draper Shopkeeper (b. Kingsey), with wife Maria (51) and draper’s assistant daughter Florence Jane (17) — between the George & Dragon and the Surgeon’s House.' },
      { label: '1901 Census (Sched. 34)', text: 'Back High Street House: Thomas Hopcroft (45), Tailor & Postman, with wife Emma and daughters Annie (6), Rose (3) and Hilda (1).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Mrs. Maria Jones continued trading as a draper after George’s tenure.' }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
  }),
  makeBuilding({
    id: 'surgeons-house',
    shortName: 'Surgeon’s House',
    zone: 'MARKET PLACE • SE CORNER',
    title: 'Dr. Frank Spencer Watson',
    subtitle: 'Surgeon’s Georgian House • Market Place & High Street',
    anchor: surgeonAnchor,
    targetH: 3.6,
    facts: [
      { label: '1901 Census (Sched. 35)', text: 'Dr. Frank Spencer Watson (45), Medical Practitioner / Surgeon (b. South Somercotes, Lincs), with daughters Ada Maud (12, b. St Helena, South Africa) & Katharine (5) and domestic servant Annie Saw (16).' },
      { label: 'Position & Architecture', text: 'Vitrified silver-grey header brickwork with red-brick quoins, tripartite sashes and pedimented doorway — immediately south of Mrs. Emma Barnard’s drapery shop (Sched. 36).' },
      historicEngland(1332030, 'Former Barclays Bank')
    ],
    source: '1901 Census RG13/1352 • Conservation Survey'
  }),
  makeBuilding({
    id: 'emma-barnard',
    shortName: 'Friars Cottage',
    zone: 'MARKET PLACE • EAST SIDE',
    title: 'Friars Cottage',
    subtitle: 'Draper, Dressmaker & Milliner',
    anchor: barnardAnchor,
    targetH: 3.5,
    facts: [
      { label: '1901 Census (Sched. 36)', text: 'Emma Barnard (63), Draper & Dressmaker (Employer), with sister Rebecca Elizabeth Barnard (56), Housekeeper.' },
      { label: 'Kelly’s 1903 & 1907', text: 'Barnard Emma (Mrs.), draper & dress maker, Market place.' },
      historicEngland(1332053, 'Friars Cottage')
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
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
      { label: '1901 Census (Sched. 37)', text: 'Uninhabited on census night; Managing Brewer Charles Joseph Seed (37) was boarding across the square at Town Farm (Sched. 114, Church St).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Welch Ale Brewery Ltd., Lion brewery — managed by Charles Joseph Seed (1903, Brewery House) and Edward Clarke (1907); founded by Thomas Rogers Parsons in 1840.' },
      {
        label: 'A fair share, 1901',
        text: 'The brewery was sued over the champagne at a Licensed Victuallers’ dinner in Thame. Manager Charles Seed had promised to pay a fair share, and the company argued that three guineas was enough.',
        links: [
          { text: 'South Bucks Standard, 22 Feb 1901', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0001609%2F19010222&page=7&article=174' }
        ]
      }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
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
    subtitle: 'Grocer, Stationer & Postmaster (to 1901)',
    anchor: adcockAnchor,
    targetH: 3.4,
    viewDist: 7.5,
    facts: [
      { label: '1901 Census (Sched. 38)', text: 'Samuel Adcock (60), Grocer, Stationer & Postmaster, at Post Office, Market Square — with wife Annie (61) and sister Martha (63).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Grocer & stationer, Duke street (1903 & 1907, after the Post Office moved across to William Wright).' },
      { label: 'Neighbours', text: 'Directly south of William Ed Jackman (butcher) and Charles Busby (plumber) on Duke Street East.' },
      { label: 'Henry Taunt, 1908', text: 'Photograph of Mr and Mrs Samuel Adcock (Historic England Archive)', href: 'https://historicengland.org.uk/images-books/photos/item/HT13825' },
      {
        label: 'Dismissed, 1901',
        text: 'Adcock ran the Post Office from 3 February 1865 until a clerk arrived to take over on 3 May 1901. He protested in the Bucks Herald that it had taken 36 years to find him an unfaithful servant.',
        links: [
          { text: 'Bucks Herald, 18 May 1901', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19010518&page=8&article=129' }
        ]
      }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907) • Historic England HT13825'
  }),
  makeBuilding({
    id: 'bloss-hillsden',
    shortName: 'Jackman & Busby',
    zone: 'DUKE STREET • EAST SIDE',
    title: 'Jackman & Busby',
    subtitle: 'Butcher, Plumber & Painter',
    anchor: dukeEast0Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 6.0,
    facts: [
      { label: '1901 Census (Sched. 39–40)', text: 'Directly north of Samuel Adcock: William Ed Jackman (35, butcher, with assistant George Crook) and Charles Busby (38, plumber & painter, with telegraph messenger son Charles).' },
      { label: '1901 Census (Sched. 41–43)', text: 'Continuing north: George Lacey (44, builder, with 6 children), Charles Bloss (58, draper & clothier, with milliner & assistant children) and George Hillsden (81, grocery shopkeeper).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Jackman, Busby, Lacey, Bloss & Son and Hillsden all traded along Duke Street in 1903 and 1907.' }
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
  }),
  makeBuilding({
    id: 'george-lacey',
    shortName: 'Lacey & Syred',
    zone: 'DUKE STREET • EAST SIDE',
    title: 'George Lacey & Thomas Syred',
    subtitle: 'Builder, Ironmonger & Bricklayer on Duke Street',
    anchor: dukeEast1Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.5,
    viewDist: 6.5,
    facts: [
      { label: '1901 Census (Sched. 41–44)', text: 'Builder George Lacey (44, with retired grocer mother-in-law Sarah Gomm), draper Charles Bloss (58), grocer George Hillsden (81) and bricklayer Thomas Syred (47).' },
      { label: 'Kelly’s 1903 & 1907', text: 'George Lacey, builder & ironmonger, and Bloss & Son, clothiers & drapers (sec. of Literary Institute), listed in 1903 and 1907.' }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
  }),
  makeBuilding({
    id: 'bloss-son',
    shortName: 'Bloss & Son',
    zone: 'DUKE STREET • EAST SIDE',
    title: 'Bloss & Son',
    subtitle: 'Drapers, Clothiers & Boot Factors',
    anchor: rectFrontAnchor(SQUARE_BUILDINGS.dukeEast[2].shopFace),
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 2.8,
    viewDist: 9.5,
    facts: [
      { label: 'The shop', text: 'Across the passage from George Lacey’s, Bloss & Son sold lace, shirts, hats and boots. The shop also had a tailoring department.' },
      { label: 'Achille Serre', text: 'Customers could leave garments here for cleaning and dyeing. The shop was the local depot for Achille Serre, cleaners and dyers.' },
      { label: '1901 Census (Sched. 42)', text: 'Charles Bloss, aged 58, was a draper and clothier. His household included a milliner and a shop assistant.' }
    ],
    source: 'Shopfront photograph from Taunt’s Risborough and Round It • 1901 Census RG13/1352 • Kelly’s (1903, 1907)'
  }),
  makeBuilding({
    id: 'duke-east-cottages',
    shortName: 'Duke St East Cottages',
    zone: 'DUKE STREET • EAST SIDE',
    title: 'Duke Street Lace & Trade Cottages',
    subtitle: 'Pillow Lace-Makers, Saddler & Shoemaker',
    anchor: dukeEastCottagesAnchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.3,
    viewDist: 7.0,
    facts: [
      { label: '1901 Census (Sched. 45–48)', text: 'Ann Lacey (70) with pillow lace maker boarder Catherine Chown (61); hay & straw carter George Williams (25); roadman Gaines Aldridge (61); and retired publican Thomas Rutland (69) with dressmaker daughter Nellie (24).' },
      { label: '1901 Census (Sched. 49–50)', text: 'Herbert Bass (32), Saddler & Postman, with wife Alice & son Lionel; and boot & shoemaker Thomas Butler (39) with wife Ellen and four young daughters.' }
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903–1907)'
  }),
  makeBuilding({
    id: 'duke-north-gas',
    shortName: 'North Duke St & Gas Co.',
    zone: 'DUKE STREET • NORTH EAST',
    title: 'North Duke Street & Gas Works',
    subtitle: 'Approach to Aylesbury Road & Gas Light Co. Offices',
    anchor: dukeEastNorthAnchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.3,
    viewDist: 7.0,
    facts: [
      { label: '1901 Census (Sched. 51–52)', text: 'Last cottages before Back Lane & Aylesbury Road: brothers Harry (38, cowman) & Ernest Dorsett (36, carpenter), and widower Thomas Hanwell (81) with house painter grandson Philip Heath (22).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Princes Risborough Gas Light & Coke Co. Ltd. (founded 1865; George Lane, manager) moved its offices to Duke street by 1903, close to the Gas Works.' }
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
  }),
  makeBuilding({
    id: 'buckingham-arms',
    shortName: 'Buckingham Arms',
    zone: 'LONGWICK ROAD • AT THE FORK',
    title: 'Buckingham Arms P.H.',
    subtitle: 'Henry James Rutland • Now the Tesco Car Park',
    anchor: buckinghamArmsAnchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 7.0,
    facts: [
      { label: '1901 Census (Sched. 72)', text: 'Henry James Rutland (39), Publican, with wife Kate Elizabeth (36) and young sons Charles Thomas (8) and Stanley (7).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Henry James Rutland, Buckingham Arms P.H., Duke street — listed in both 1903 and 1907.' },
      {
        label: 'Where it stood',
        text: 'Detached, where Longwick Road and Aylesbury Road divide, and marked P.H. on the 1897 map. In 1929 the police measured it as 71 yards from the Crown and 235 from the Star. It was rebuilt in 1937 and later demolished, and the site is now the Tesco car park.',
        links: [
          { text: 'Bucks Herald, 8 Mar 1929', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19290308&page=14&article=279' },
          { text: 'Closed Pubs', href: 'https://www.closedpubs.co.uk/buckinghamshire/princesrisborough_buckinghamarms.html' }
        ]
      },
      {
        label: 'Stanley Rutland',
        text: 'The publican’s son Stanley, 7 in the 1901 census, was killed at Gallipoli on 21 August 1915, aged 21. George Tapping of Market Square, in the same regiment, died the same day.',
        links: [
          { text: 'Buckinghamshire Remembers', href: 'https://buckinghamshireremembers.org.uk/php_scripts/Cas_Print.php?id=1266' }
        ]
      }
    ],
    source: '1901 Census RG13/1352 • Kelly’s Directory (1903, 1907)'
  }),
  makeBuilding({
    id: 'jacobs-jackman',
    shortName: 'Tapping & Orchard',
    zone: 'DUKE STREET • WEST SIDE',
    title: 'Tapping’s Butcher, Brewery Hands & Constable’s Lodgings',
    subtitle: 'First Houses in from the Buckingham Arms',
    anchor: dukeWestNorthAnchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 7.0,
    facts: [
      { label: '1901 Census (Sched. 73–74)', text: 'The first houses after the Buckingham Arms: hay & straw carter Thomas Foster (33), and butcher Solomon Tapping (60) with cooper lodger Anthony Beasley (57).' },
      { label: '1901 Census (Sched. 75–76)', text: 'Brewer’s labourer Frederick Orchard (26) & dressmaker wife Amber Matilda, and farm carter James Taylor (59).' },
      { label: '1901 Census (Sched. 77–78)', text: 'Jobbing gardener Robert Robbins (44, with railway porter son Robert & 7 younger children); and painter Percy Avery (32), lodging Police Constable Percy Harwood (24).' }
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
  }),
  makeBuilding({
    id: 'duke-west-crown',
    shortName: 'The Crown',
    zone: 'DUKE STREET • WEST SIDE',
    title: 'The Crown P.H.',
    subtitle: 'Duke Street Beerhouse',
    anchor: crownAnchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 6.8,
    facts: [
      { label: '1901 Census (Sched. 79)', text: 'The Crown P.H., kept by carpenter William Counter (31).' },
      { label: 'Kelly’s 1903 & 1907', text: 'The Crown P.H. on Duke Street was kept by John William Hall (1903) and George Jordan (1907).' },
      {
        label: 'Which house?',
        text: 'Placed here by the 1901 census order and by distances given to the magistrates in 1929: 164 yards from the Star and 71 from the Buckingham Arms. Old photographs show its hanging sign, but not the design.',
        links: [
          { text: 'Bucks Herald, 8 Mar 1929', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19290308&page=14&article=279' },
          { text: 'SWOP BFP06553', href: 'https://swop.org.uk/bfp06553/' }
        ]
      }
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
  }),
  makeBuilding({
    id: 'busby-coles',
    shortName: 'Jacobs’ Smithy',
    zone: 'DUKE STREET • WEST SIDE',
    title: 'James Jacobs — Blacksmith',
    subtitle: 'Smithy & Carpenters’ Row South of The Crown',
    anchor: dukeWestMidAnchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 6.5,
    facts: [
      { label: '1901 Census (Sched. 80–82)', text: 'Domestic gardener Harry George Law (35); blacksmith James Jacobs (38, Employer) with wife Edith & son Arthur; and carpenter William Wright (31) with American-born wife Mary (b. Allegheny, U.S.A.).' },
      { label: 'Kelly’s 1903 & 1907', text: 'James Jacobs, blacksmith, traded here in 1903 and 1907; by 1907 vet George Barras M.R.C.V.S. & sanitary inspector Arthur Stevens also had Duke St offices.' },
      {
        label: 'Valentine’s wedding',
        text: 'Jacobs married Edith West on 14 February 1899. Her brother, the baker Owen West, gave her away, and the bride wore heliotrope trimmed with white silk.',
        links: [
          { text: 'Bucks Herald, 25 Feb 1899', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F18990225&page=5&article=114' }
        ]
      }
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
  }),
  makeBuilding({
    id: 'duke-west-lower',
    shortName: 'Giles Rogers & Cottages',
    zone: 'DUKE STREET • WEST SIDE',
    title: 'Barber’s & Laundress’s Cottages',
    subtitle: 'Giles Rogers (Hairdresser), Laundress & Pupil Teacher',
    anchor: dukeWestLowerAnchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.4,
    viewDist: 5.8,
    facts: [
      { label: '1901 Census (Sched. 83–85)', text: 'Laundress Louisa Bass (51); widow Jane Gill (44) with school pupil teacher son Stanley (17) & draper’s boy Cyril (14); and shepherd Robert Rogers (71) with barber son Giles Rogers (37).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Giles Rogers, hairdresser, traded on Duke street in both 1903 and 1907.' },
      {
        label: '“Giley”',
        text: 'Known in the town as Giley, the barber died on 28 December 1916, aged 52. Bootmaker Richard Tapping and draper Charles Bloss were among the mourners.',
        links: [
          { text: 'Bucks Herald, 6 Jan 1917', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19170106&page=2&article=026' }
        ]
      }
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
  }),
  makeBuilding({
    id: 'nottingham',
    shortName: 'H. Nottingham',
    zone: 'DUKE STREET • SW CORNER',
    title: 'Harry Nottingham — Boot Maker',
    subtitle: 'Immediately North of The Wheatsheaf Hotel',
    anchor: dukeWest0Anchor,
    enterRadius: 13.5,
    exitRadius: 15.0,
    targetH: 3.5,
    viewDist: 5.5,
    facts: [
      { label: '1901 Census (Sched. 86)', text: 'Harry Nottingham (49), Boot Maker (Employer), with wife Elizabeth, baker son Frederick (19), school teacher daughter Annie (15), young Hilda (3) and retired housekeeper mother Sarah (85).' },
      { label: 'Kelly’s 1903 & 1907', text: 'Henry / Harry Nottingham, boot maker, Duke street — listed in both 1903 and 1907 right beside The Wheatsheaf (Sched. 87).' },
      {
        label: 'Boot thief, 1904',
        text: 'Elizabeth Nottingham saw a man slip a pair of boots under his jacket at Bloss’s shop opposite and raised the alarm. He threw them at Mr. Rutland’s dog as he fled.',
        links: [
          { text: 'Bucks Herald, 29 Oct 1904', href: 'https://www.findmypast.co.uk/image-viewer?issue=BL%2F0000270%2F19041029&page=6&article=026' }
        ]
      }
    ],
    source: '1901 Census RG13/1352 • Kelly’s (1903, 1907)'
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

function sourceLink(text, href) {
  const link = document.createElement('a');
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = text;
  return link;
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
        if (fact.href) {
          dd.appendChild(sourceLink(fact.text, fact.href));
        } else {
          dd.textContent = fact.text;
        }
        if (fact.links) {
          const sources = document.createElement('span');
          sources.className = 'bp-fact-links';
          sources.append(...fact.links.map((l) => sourceLink(l.text, l.href)));
          dd.appendChild(sources);
        }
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
