import * as THREE from 'three';

// Newspaper contents bills for Saturday 2 September 1905, pasted on boards outside
// No. 2 Market Square. The boards in the c.1900 photograph cannot be read. The bills
// follow the layout of ones photographed elsewhere in 1905, and their wording comes from
// that day's papers. The strip along the top of each board names the
// same paper as its bill.
//   Daily Chronicle, p. 5: "Appalling disaster. Express train leaps on to station
//     platform in Essex. 10 killed: 50 injured." (the Cromer express, at Witham)
//   Daily Express, p. 1: "Armistice signed.", "Dynamited in mid-air.", "Cholera scare."
//   Daily Mirror, p. 3: "Terrible disaster to a seaside express. Eleven killed.",
//     "Eye-witness's vivid story." Its front page showed the type of engine.
//   Bucks Herald, p. 6: Risborough news of the Loosley sisters' visit after more than
//     half a century in America, and of a fitter's fall from the bridge at Kingsey. The
//     paper printed only "American Visitors" and "Accident", so these lines are adapted.
const GOTHIC = 'Impact, "Haettenschweiler", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const SANS = '"Helvetica Neue", Arial, sans-serif';
const SLAB = 'Rockwell, "Roboto Slab", Georgia, serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const BLACKLETTER = '"Old English Text MT", "UnifrakturCook", "Luminari", Georgia, serif';
const INK = '#211d1a';

const W = 512, H = 832, STRIP = 104;

// Lines are [text, cap height, width as a fraction of the bill, font]; 0 is a rule.
export const NEWS_BILLS = [
  {
    strip: ['DAILY CHRONICLE', '#26364c', SLAB], title: ['DAILY', 'CHRONICLE', SLAB], paper: '#e9dfc3', ink: INK,
    lines: [['APPALLING', 74, .9, GOTHIC], ['DISASTER', 74, .84, GOTHIC], 0, ['EXPRESS TRAIN LEAPS', 42, .9, SANS],
      ['ON TO PLATFORM', 42, .78, SANS], 0, ['10 KILLED', 78, .8, GOTHIC], ['50 INJURED', 60, .8, GOTHIC], ['ONE HALFPENNY', 22, .56, SANS]]
  },
  {
    strip: ['Daily Express', '#5b2620', BLACKLETTER], title: ['DAILY', 'EXPRESS', GOTHIC], paper: '#e6d3a4', ink: '#6f211b',
    lines: [['ARMISTICE', 92, .92, SLAB], ['SIGNED', 92, .7, SLAB], 0, ['DYNAMITED', 70, .88, GOTHIC],
      ['IN MID-AIR', 70, .8, GOTHIC], 0, ['CHOLERA SCARE', 62, .9, SANS]]
  },
  {
    strip: ['The Daily Mirror', '#2f4030', SERIF], title: ['THE DAILY', 'MIRROR', SERIF], paper: '#ece4cf', ink: INK,
    lines: [['TERRIBLE DISASTER', 54, .92, GOTHIC], ['TO SEASIDE EXPRESS', 40, .88, SANS], 'engine',
      ['ELEVEN KILLED', 58, .86, GOTHIC], ['EYE-WITNESS’S STORY', 36, .84, SANS]]
  },
  {
    strip: ['BUCKS HERALD', '#26364c', SERIF], title: ['THE', 'BUCKS HERALD', SERIF], paper: '#e4dcc6', ink: '#1f2a44',
    lines: [['RISBOROUGH', 78, .92, SLAB], ['SISTERS’ RETURN', 56, .86, GOTHIC], ['FROM AMERICA', 56, .8, GOTHIC],
      ['AFTER 50 YEARS', 34, .62, SANS], 0, ['BRIDGE ACCIDENT', 60, .9, GOTHIC], ['AT KINGSEY', 52, .62, GOTHIC]]
  }
];

function word(ctx, text, x, baseline, cap, width, font, ink) {
  ctx.save();
  ctx.font = `bold 100px ${font}`;
  const size = ctx.measureText(text);
  ctx.translate(x - width / 2, baseline);
  ctx.scale(width / size.width, cap / ctx.measureText('H').actualBoundingBoxAscent);
  ctx.fillStyle = ink;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// A 4-4-0 express engine seen side-on, printed as a half-tone block
function engine(ctx, x, y, w, h, ink) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#b9ae96';
  ctx.fillRect(0, 0, w, h);
  ctx.scale(w / 300, h / 170);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 142, 300, 4);
  ctx.fillRect(62, 60, 168, 42);
  ctx.fillRect(22, 100, 250, 10);
  ctx.fillRect(24, 38, 52, 64);
  ctx.fillRect(18, 34, 66, 6);
  ctx.fillRect(222, 56, 26, 48);
  ctx.fillRect(228, 24, 13, 34);
  ctx.fillRect(224, 21, 21, 6);
  ctx.beginPath();
  ctx.arc(150, 60, 14, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(268, 104, 8, 16);
  for (const [cx, r] of [[74, 27], [138, 27], [212, 14], [246, 14]]) {
    ctx.beginPath();
    ctx.arc(cx, 142 - r, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b9ae96';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, 142 - r, r - 4, 0, Math.PI * 2);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI / 5, dx = Math.cos(a) * (r - 4), dy = Math.sin(a) * (r - 4);
      ctx.moveTo(cx - dx, 142 - r - dy);
      ctx.lineTo(cx + dx, 142 - r + dy);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#b9ae96';
  ctx.fillRect(40, 48, 24, 20);
  // Smoke drifting back
  ctx.fillStyle = 'rgba(240,234,218,.75)';
  for (const [cx, cy, r] of [[226, 14, 9], [206, 11, 11], [182, 13, 10], [158, 11, 8]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
}

function drawBill(ctx, { strip, title, paper, ink, lines }) {
  // Enamelled strip fixed along the top of the board
  ctx.fillStyle = strip[1];
  ctx.fillRect(0, 0, W, STRIP);
  ctx.strokeStyle = '#cdbb8c';
  ctx.lineWidth = 3;
  ctx.strokeRect(7, 7, W - 14, STRIP - 14);
  word(ctx, strip[0], W / 2, 73, 44, W * .86, strip[2], '#e9dfc3');

  // Bare board shows round the pasted bill
  ctx.fillStyle = '#4b3826';
  ctx.fillRect(0, STRIP, W, H - STRIP);
  const left = 13, top = STRIP + 10, width = W - 26, height = H - top - 14;
  ctx.fillStyle = paper;
  ctx.fillRect(left, top, width, height);

  // Title reversed out of a solid block
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.roundRect(left + 16, top + 14, width - 32, 128, 14);
  ctx.fill();
  word(ctx, title[0], W / 2, top + 44, 20, title[0].length * 19, SANS, paper);
  word(ctx, title[1], W / 2, top + 126, 66, width * .86, title[2], paper);

  // Spread what space is left evenly between the lines
  const tall = line => line === 0 ? 3 : line === 'engine' ? 190 : line[1];
  const start = top + 142, room = top + height - start;
  const gap = (room - lines.reduce((sum, line) => sum + tall(line), 0)) / (lines.length + 1);
  let y = start + gap;
  for (const line of lines) {
    if (line === 0) {
      ctx.fillStyle = ink;
      ctx.fillRect(W / 2 - 90, y, 180, 3);
    } else if (line === 'engine') {
      engine(ctx, W / 2 - 165, y, 330, 190, ink);
    } else word(ctx, line[0], W / 2, y + line[1], line[1], width * line[2], line[3], ink);
    y += tall(line) + gap;
  }

  // Paste creases and road dust
  ctx.fillStyle = 'rgba(95,72,40,.10)';
  for (let i = 0; i < 26; i++) {
    ctx.fillRect(left + (i * 197) % width, top + (i * 331) % (height - 90), 1.5, 40 + (i * 23) % 50);
  }
  const dust = ctx.createLinearGradient(0, H - 210, 0, H);
  dust.addColorStop(0, 'rgba(110,88,56,0)');
  dust.addColorStop(1, 'rgba(110,88,56,.3)');
  ctx.fillStyle = dust;
  ctx.fillRect(left, H - 210, width, 196);
}

export function newsBillMaterial(bill) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  drawBill(canvas.getContext('2d'), bill);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: .92 });
}
