import * as THREE from 'three';
import { setShadow } from './archHelpers.js';
import { DUKE_STREET_GUIDE_POST } from './mapLayout.js';
import { getTerrainHeight } from './terrainData.js';

// A pointed direction board running along +X from its fixing, lettered on both faces.
export function createFingerBoard(text, mats, length = 1.44) {
  const sign = new THREE.Group();
  sign.name = `${text} finger board`;
  const height = .225, thickness = .045;
  const half = height / 2;
  const outline = new THREE.Shape();
  outline.moveTo(0, -half);
  outline.lineTo(length - .09, -half);
  outline.lineTo(length, 0);
  outline.lineTo(length - .09, half);
  outline.lineTo(0, half);
  outline.closePath();
  const paint = new THREE.MeshStandardMaterial({ color: '#e5dbc0', roughness: .87 });
  const board = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, {
    depth: thickness, bevelSize: .004, bevelThickness: .004, bevelSegments: 2
  }), paint);
  board.position.z = -thickness / 2;
  sign.add(board);

  // Turn the reverse inscription independently so both approaches read correctly.
  const panelW = length - .2, panelH = .174;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(1024 * panelW / 1.24);
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#30291f';
  ctx.font = 'bold 120px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, canvas.width / 2, 115, canvas.width - 24);
  const ink = new THREE.CanvasTexture(canvas);
  ink.colorSpace = THREE.SRGBColorSpace;
  ink.anisotropy = 8;
  const lettering = new THREE.MeshStandardMaterial({ map: ink, alphaTest: .32, roughness: .9 });
  const panel = new THREE.PlaneGeometry(panelW, panelH);
  for (const side of [-1, 1]) {
    const label = new THREE.Mesh(panel, lettering);
    label.position.set(length / 2 - .02, 0, side * (thickness / 2 + .006));
    if (side < 0) label.rotation.y = Math.PI;
    sign.add(label);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(.16, .032, .067), mats.ironDark);
    strap.position.set(-.015, side * .075, 0);
    sign.add(strap);
  }
  return sign;
}

// The guide post marked G.P. on the 1897 sheet, where Duke Street divides.
// Only its position is recorded. The striped pillar and circular top follow Richard's
// account of the sign here. The bands were not required until 1933, so they may
// be later than 1905. The dimensions and the places named are conjectural.
export function buildGuidePost(mats) {
  const { x, z, arms } = DUKE_STREET_GUIDE_POST;
  const g = new THREE.Group();
  g.name = 'Duke Street guide post';
  g.position.set(x, getTerrainHeight(x, z) + .14, z); // on the raised pavement

  // A round pillar in equal bands, black at the foot and the head.
  const radius = .075, bands = 11, band = .3, sunk = .3;
  const top = bands * band;
  const black = new THREE.MeshStandardMaterial({ color: '#1d1c1a', roughness: .7 });
  for (let i = 0; i < bands; i++) {
    const bottom = i ? i * band : -sunk, h = (i + 1) * band - bottom;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, h, 20), i % 2 ? mats.whitePaint : black);
    mesh.position.y = bottom + h / 2;
    mesh.userData.isSquareCollider = i === 0;
    g.add(mesh);
  }

  // The ring stands on a collar, edge-on to Duke Street.
  const outer = .21, inner = .13, thick = .04;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(.045, radius + .015, .08, 20), black);
  collar.position.y = top + .04;
  g.add(collar);
  const disc = new THREE.Shape().absarc(0, 0, outer, 0, Math.PI * 2);
  disc.holes.push(new THREE.Path().absarc(0, 0, inner, 0, Math.PI * 2, true));
  const ring = new THREE.Mesh(new THREE.ExtrudeGeometry(disc, {
    depth: thick, bevelSize: .004, bevelThickness: .004, bevelSegments: 2, curveSegments: 32
  }).translate(0, 0, -thick / 2), [mats.whitePaint, black]);
  const [streetX, streetZ] = arms.find(arm => arm.text === 'WYCOMBE').towards;
  ring.position.y = top + .06 + outer;
  ring.rotation.y = Math.atan2(streetX - x, streetZ - z) + Math.PI / 2;
  g.add(ring);

  // One board above another, so that none hides its neighbour.
  arms.forEach(({ text, length, towards: [tx, tz] }, i) => {
    const angle = Math.atan2(z - tz, tx - x);
    const board = createFingerBoard(text, mats, length);
    const reach = radius - .01;
    board.position.set(reach * Math.cos(angle), top - .2 - i * .27, -reach * Math.sin(angle));
    board.rotation.y = angle;
    g.add(board);
  });

  setShadow(g, true, true);
  return g;
}
