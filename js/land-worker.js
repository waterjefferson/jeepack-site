// Works out a piece of Jeepack land off to the side, so the page never stutters.
import { World } from './worldgen.js';

let data = null, job = 0;
const wait = () => new Promise(r => setTimeout(r));
const hash = (x, z, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s, 1597334677);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// ---- what grows where, by temperature and rainfall ----
// Tree cover per kind of land was counted in real Jeepack worlds. top / under are the ground colours.
const T = {
  fir: { shape: 'cone', leaf: '#4b5a36', h: [9, 15] },
  spruce: { shape: 'cone', leaf: '#384f36', h: [8, 13] },
  larch: { shape: 'cone', leaf: '#6d6f3a', h: [8, 13] },
  pine: { shape: 'pine', leaf: '#475d33', h: [10, 16] },
  chestnut: { shape: 'round', leaf: '#77743a', h: [6, 9] },
  oak: { shape: 'round', leaf: '#46682f', h: [5, 9] },
  birch: { shape: 'round', leaf: '#7b9145', h: [6, 9] },
  socotra: { shape: 'flat', leaf: '#5d7440', h: [5, 8] },
  acacia: { shape: 'flat', leaf: '#77853a', h: [5, 8] },
  jungle: { shape: 'round', leaf: '#3a6d28', h: [10, 18] },
  cypress: { shape: 'pine', leaf: '#5b7a4a', h: [8, 13] },
};
const LANDS = {
  peak: ['#dde6ec', '#c3d0da', 0.01, ['spruce']],
  grove: ['#dde6ec', '#6a4a33', 0.36, ['spruce', 'pine', 'spruce']],
  snowy: ['#d5dfe5', '#6a4a33', 0.03, ['fir']],
  snowtaiga: ['#cfdadf', '#6a4a33', 0.42, ['fir', 'fir', 'fir', 'spruce']],
  snowchestnut: ['#d3dce0', '#6a4a33', 0.4, ['chestnut', 'chestnut', 'birch']],
  boreal: ['#5d6b49', '#4f3a2a', 0.5, ['larch', 'fir', 'spruce']],
  taiga: ['#5b7550', '#6a4a33', 0.42, ['spruce', 'fir']],
  highland: ['#5f5a35', '#5a402b', 0.45, ['oak', 'spruce']],
  plains: ['#6c8a45', '#6a4a33', 0.03, ['oak']],
  forest: ['#5b7c3a', '#6a4a33', 0.5, ['oak', 'oak', 'birch']],
  bush: ['#8b8248', '#6d5a3a', 0.29, ['socotra', 'socotra', 'acacia']],
  savanna: ['#94894a', '#70583a', 0.1, ['acacia']],
  wet: ['#4d7a33', '#5a402b', 0.45, ['jungle', 'oak', 'cypress']],
  jungle: ['#477a2b', '#5a402b', 0.62, ['jungle']],
  desert: ['#c9b581', '#b59d6b', 0, []],
  badlands: ['#a9582c', '#99583a', 0.01, ['acacia']],
};
function landAt([t, r, , e], y) {
  if (t < -0.45) return y > 210 ? 'peak' : y > 165 ? 'grove' : r < -0.15 ? 'snowy' : r < 0.12 ? 'snowchestnut' : 'snowtaiga';
  if (t < -0.15) return y > 235 ? 'peak' : r < -0.1 ? 'plains' : r < 0.1 ? 'taiga' : r < 0.3 ? 'boreal' : 'taiga';
  if (t < 0.2) return y > 250 ? 'peak' : r < -0.1 ? 'plains' : r < 0.1 ? 'forest' : 'highland';
  if (t < 0.55) return r < -0.1 ? 'savanna' : r < 0.12 ? 'bush' : r < 0.3 ? 'wet' : 'jungle';
  return e < -0.2 ? 'badlands' : r > 0.3 ? 'savanna' : 'desert';
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const STONE = rgb('#6b6e72'), SAND = rgb('#bfae82'), GRAVEL = rgb('#75726f'), ROCK = rgb('#5b5e63');

// Look around the seed for a place with height, water and something to see.
function look(w, size) {
  let best = null;
  for (let i = 0; i < 140; i++) {
    const a = i * 2.4, d = 200 + i * 34, x = Math.round(Math.cos(a) * d / 16) * 16, z = Math.round(Math.sin(a) * d / 16) * 16;
    let lo = 999, hi = -999, wet = 0, sum = 0;
    for (let q = 0; q < 25; q++) { const h = w.rough(x + (q % 5) * size / 4, z + Math.floor(q / 5) * size / 4); lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; if (h < 61) wet++; }
    const score = Math.min(hi - lo, 110) + (wet > 2 && wet < 12 ? 70 : wet ? 20 : 0) - Math.max(0, wet - 12) * 12 - Math.max(0, sum / 25 - 120) * 0.6 - i * 0.12;
    if (!best || score > best.score) best = { x, z, score, lo };
  }
  return best;
}

// Which of the four sides to look from, so the low side is in front and the hills stand behind it.
function side(w, { x, z }, size, az) {
  let best = 0, low = 1e9;
  for (let r = 0; r < 4; r++) {
    const a = (az + r * 90) * Math.PI / 180;
    let s = 0;
    for (let q = 0; q < 25; q++) { const i = q % 5 - 2, j = Math.floor(q / 5) - 2; s += Math.max(55, w.rough(x + (i + 2) * size / 4, z + (j + 2) * size / 4)) * (i * Math.sin(a) + j * Math.cos(a)); }
    if (s < low) { low = s; best = r; }
  }
  return az + best * 90;
}

onmessage = async ({ data: m }) => {
  const me = ++job, { seed, size, hush, rise } = m;
  data ||= await (await fetch(new URL('../assets/worldgen.json', import.meta.url))).json();
  const w = new World(data, seed), spot = m.at || look(w, 192);
  // Small screens show the middle of the same place.
  if (!m.at) { spot.x += (192 - size) / 2; spot.z += (192 - size) / 2; }
  if (me !== job) return;
  const { x: X, z: Z } = spot, H = new Int16Array(size * size), n = size / 16;
  const az = side(w, spot, size, m.az), to = (az + hush) * Math.PI / 180, sun = [Math.sin(to) * Math.cos(rise), Math.sin(rise), Math.cos(to) * Math.cos(rise)];
  postMessage({ kind: 'start', seed, az, sun, x: X, z: Z, base: Math.max(1, Math.min(48, (spot.lo ?? 40) - 14)) });

  // Chunk by chunk, from the middle outwards.
  const order = [];
  for (let i = 0; i < n * n; i++) order.push([i % n, Math.floor(i / n)]);
  order.sort((a, b) => Math.hypot(a[0] - n / 2 + 0.5, a[1] - n / 2 + 0.5) - Math.hypot(b[0] - n / 2 + 0.5, b[1] - n / 2 + 0.5));
  for (const [cx, cz] of order) {
    const h = w.heights(X + cx * 16, Z + cz * 16, 16);
    for (let z = 0; z < 16; z++) H.set(h.subarray(z * 16, z * 16 + 16), (cz * 16 + z) * size + cx * 16);
    postMessage({ kind: 'chunk', cx, cz, h });
    await wait();
    if (me !== job) return;
  }

  const at = (x, z) => H[Math.max(0, Math.min(size - 1, z)) * size + Math.max(0, Math.min(size - 1, x))];
  const top = new Uint8Array(size * size * 3), under = new Uint8Array(size * size * 3), shade = new Float32Array(size * size), ao = new Uint8Array(size * size);
  const trees = [], kinds = {};
  let high = -999;
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = z * size + x, y = H[i], c = w.climate(X + (x & ~3), Z + (z & ~3));
      if (y > high) high = y;
      // Soft edges between two kinds of land.
      const j = (hash(x, z, 5) - 0.5) * 0.05, id = landAt([c[0] + j, c[1] - j, c[2], c[3]], y + j * 200), L = LANDS[id];
      kinds[id] = (kinds[id] || 0) + 1;
      const drop = Math.max(y - at(x - 1, z), y - at(x + 1, z), y - at(x, z - 1), y - at(x, z + 1), at(x - 1, z) - y, at(x + 1, z) - y, at(x, z - 1) - y, at(x, z + 1) - y);
      const snow = id === 'peak' || id === 'grove' || id.startsWith('snow');
      let a = rgb(L[0]), b = rgb(L[1]), bare = false;
      if (drop > (snow ? 4 : 3) + hash(x >> 1, z >> 1, 8)) { a = snow ? ROCK : STONE; b = STONE; bare = true; }
      else if (y < 62) { a = y > 57 && c[0] > -0.15 ? SAND : GRAVEL; b = GRAVEL; bare = true; }
      else if (y < 65 && c[2] < 0.05 && !snow && c[0] > -0.15) { a = SAND; b = SAND; bare = true; }
      const v = 0.93 + hash(x, z, 2) * 0.12;
      for (let k = 0; k < 3; k++) { top[i * 3 + k] = Math.min(255, a[k] * v); under[i * 3 + k] = Math.min(255, b[k] * v); }

      // Height below which the sun does not reach this column.
      let s = -999;
      for (let k = 1; k < 90; k++) { const h = at(Math.round(x + sun[0] * k), Math.round(z + sun[2] * k)) - k * sun[1]; if (h > s) s = h; if (240 - k * sun[1] < s && k > 8) break; }
      shade[i] = s;
      let o = 0;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) o += Math.min(3, Math.max(0, at(x + dx, z + dz) - y));
      ao[i] = Math.max(70, 255 - o * 7);

      // One try per 5 x 5 blocks keeps the crowns apart.
      const gx = Math.floor((X + x) / 5), gz = Math.floor((Z + z) / 5);
      if (!bare && y >= 63 && L[3].length && x > 2 && z > 2 && x < size - 3 && z < size - 3 && (X + x) - gx * 5 === Math.floor(hash(gx, gz, 3) * 5) && (Z + z) - gz * 5 === Math.floor(hash(gx, gz, 4) * 5) && hash(gx, gz, 6) < L[2] * 1.35) {
        const t = T[L[3][Math.floor(hash(gx, gz, 7) * L[3].length)]], tall = Math.round(t.h[0] + (t.h[1] - t.h[0]) * hash(gx, gz, 9));
        grow(trees, t, x, y + 1, z, tall, rgb(t.leaf).map(q => q * (0.88 + hash(gx, gz, 10) * 0.24)), snow, s > y + 3 ? 1 : 0);
      }
    }
    if (z % 24 === 23) { await wait(); if (me !== job) return; }
  }
  const t = new Float32Array(trees);
  postMessage({ kind: 'done', high, top, under, shade, ao, trees: t, kinds }, [top.buffer, under.buffer, shade.buffer, ao.buffer, t.buffer]);
};

// A tree is a few boxes: x, y, z of the middle bottom, width, height, colour, in the shade or not.
function grow(out, t, x, y, z, h, leaf, snow, dark) {
  const put = (y0, w, tall, c) => out.push(x + 0.5, y + y0, z + 0.5, w, tall, c[0] / 255, c[1] / 255, c[2] / 255, dark);
  const white = [214, 224, 230], tint = snow ? leaf.map((v, i) => v * 0.8 + white[i] * 0.2) : leaf;
  put(0, 1, h - 2, [78, 58, 42]);
  if (t.shape === 'cone') { put(2, 5, 2, tint); put(4, 3, 2, tint); put(6, h > 11 ? 5 : 3, 1.6, tint); put(7.6, 3, h - 8, tint); put(h - 1, 1, 2, snow ? white : tint); }
  if (t.shape === 'pine') { put(h - 6, 5, 2, tint); put(h - 4, 3, 2, tint); put(h - 2, 3, 1.5, tint); if (snow) put(h - 0.5, 1, 1, white); }
  if (t.shape === 'round') { put(h - 4, 5, 2.4, tint); put(h - 1.6, 3, 1.8, tint); }
  if (t.shape === 'flat') { put(h - 2, 6, 1, tint); put(h - 1, 3.6, 0.8, tint); }
}
