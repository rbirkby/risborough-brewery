import * as THREE from 'three';

// A single coloured mesh for all the stems, folded leaves and petals.
// Each blade or petal darkens towards its base, inside the clump.
export function gardenPlants(random) {
  const positions = [], colours = [], triangles = [];
  const tau = Math.PI * 2;
  const green = new THREE.Color('#53762c');
  const sage = new THREE.Color('#79906a');
  const gold = new THREE.Color('#d69b39');
  const stem = new THREE.Color('#426022');
  const palette = ['#b72443', '#f5c5bb', '#fff2dc', '#f69969', '#805bbe', '#657cc1'].map(c => new THREE.Color(c));

  function vertex(x, y, z, colour, shade) {
    positions.push(x, y, z);
    colours.push(colour.r * shade, colour.g * shade, colour.b * shade);
    return positions.length / 3 - 1;
  }

  // The ridge and two shoulders give each leaf a crease that catches sunlight.
  function leaf(x, y, z, angle, length, rise, width, colour, light) {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const u = x + dx * length * .53, v = z + dz * length * .53;
    const mid = y + rise * .62 + width * .48;
    const i = vertex(x, y, z, colour, light * .27);
    vertex(u - dz * width, mid, v + dx * width, colour, light * .78);
    vertex(u, mid + width * .32, v, colour, light);
    vertex(u + dz * width, mid, v - dx * width, colour, light * .71);
    vertex(x + dx * length, y + rise, z + dz * length, colour, light);
    triangles.push(i,i+1,i+2, i,i+2,i+3, i+1,i+4,i+2, i+2,i+4,i+3);
  }

  function stalk(x, y, z, dx, h, dz) {
    for (const [u,v] of [[.005,0],[0,.005]]) {
      const i = vertex(x-u, y, z-v, stem, .46);
      vertex(x+u, y, z+v, stem, .46);
      vertex(x+dx+u, y+h, z+dz+v, stem, 1);
      vertex(x+dx-u, y+h, z+dz-v, stem, 1);
      triangles.push(i,i+1,i+2, i,i+2,i+3);
    }
  }

  function flower(x, y, z, r, colour, rose) {
    const turn = random() * tau;
    const layers = rose ? 3 : 1;
    for (let j = 0; j < layers; j++) {
      const radius = r * (1 - j * .26);
      const count = (rose ? 8 : 5) - j;
      for (let k = 0; k < count; k++) {
        const a = turn + j * 1.7 + k * tau / count;
        const dx = Math.cos(a), dz = Math.sin(a);
        const tip = y + r * (.28 + j * .21 + random() * .35 + .32 * Math.sin(a + turn));
        const light = (.82 + random() * .4) * (1 - j * .10);
        const i = vertex(x, y, z, colour, .28);
        for (let t = -1; t <= 1; t++) {
          const u = radius * (1 - .25 * t * t), v = t * radius * .55;
          vertex(x + dx*u - dz*v, tip - .18*r*t*t, z + dz*u + dx*v, colour, light);
        }
        triangles.push(i,i+1,i+2, i,i+2,i+3);
      }
    }
    if (!rose) leaf(x, y + r*.34, z, turn, r*.38, r*.22, r*.29, gold, 1);
  }

  function bush(x, y, z, size, type) {
    const spire = type >= 4;
    const foliage = spire ? sage : green;
    const count = spire ? 7 : 5;
    const angle = random() * tau;
    for (let i = 0; i < count; i++) {
      const a = angle + i * 2.4;
      const radius = size * (.055 + random() * .20);
      const dx = Math.cos(a) * radius, dz = Math.sin(a) * radius;
      const h = size * (.61 + .49 * random()) * (spire ? .94 : .61);
      stalk(x, y, z, dx, h, dz);
      for (let j = 0; j < 10; j++) {
        const t = .07 + j * (spire ? .055 : .085);
        const l = size * (.11 + .13 * random()) * (1 - .45 * t);
        leaf(x+dx*t, y+h*t, z+dz*t, a+j*2.4, l, l*(random()-.18),
          l*(spire ? .115 : .28), foliage, (.44 + random()*.86) * (.45 + t));
      }
      if (spire) {
        for (let j = 0; j < 8; j++) {
          const t = .63 + .052*j, r = size * (.051 - .0036*j);
          flower(x+dx*t+r*.52*Math.cos(j*2.4), y+h*t, z+dz*t+r*.52*Math.sin(j*2.4),
            r, palette[type], false);
        }
      } else {
        flower(x+dx, y+h, z+dz, size*(.053 + random()*.035), palette[type], true);
      }
    }
  }


  function groundcover(x, y, z) {
    for (let j = 0; j < 12; j++) {
      const a = random() * tau;
      const r = .05 + random() * .125;
      leaf(x, y, z, a, r, .02 + random() * .11, .035, green, .52 + random() * .65);
    }
    for (let j = 0; j < 3; j++) {
      const dx = (random() - .5) * .16, dz = (random() - .5) * .16;
      const h = .09 + random() * .085;
      stalk(x, y, z, dx, h, dz);
      flower(x+dx, y+h, z+dz, .022 + random() * .016, palette[2], false);
    }
  }

  function grass(x, y, z) {
    const shade = .88 + random() * .8;
    for (let j = 0; j < 4; j++) {
      const a = random()*tau, dx = Math.cos(a), dz = Math.sin(a);
      const i = vertex(x-dz*.003, y, z+dx*.003, green, .65);
      vertex(x+dz*.003, y, z-dx*.003, green, .65);
      vertex(x+dx*.025, y+.02+random()*.025, z+dz*.025, green, shade);
      triangles.push(i,i+1,i+2);
    }
  }

  function mesh(turf = false) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geo.setIndex(triangles);
    geo.computeVertexNormals();
    // Short turf is lit as a canopy, avoiding black edge-on blades.
    if (turf) {
      for (let i = 0; i < geo.attributes.normal.count; i++) geo.attributes.normal.setXYZ(i, 0, 1, 0);
    }
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true, side: turf ? THREE.FrontSide : THREE.DoubleSide, roughness: .87
    }));
  }
  // Small flints gather in the margins of the gravel path.
  function pebble(x, y, z) {
    const r = .005 + random()*.012;
    const colour = random() < .5 ? flint : sand;
    const i = vertex(x, y+r*.55, z, colour, .9+random()*.6);
    for (let j = 0; j < 4; j++) {
      const a = j*Math.PI/2 + random()*.42;
      vertex(x + Math.cos(a)*r, y-.004, z + Math.sin(a)*r*.8, colour, .56);
      triangles.push(i, i+1+(j+1)%4, i+1+j);
    }
  }
  const flint = new THREE.Color('#827364');
  const sand = new THREE.Color('#d5c099');
  return { bush, grass, groundcover, flower, leaf, stalk, pebble, palette, green, mesh };
}
