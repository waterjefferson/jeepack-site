// The first part of the page: a walk through Jeepack at eye level. River meadow, old forest, lake at dusk.
// t is how far along the walk something is (north, so z = -t). Everything is grown here from noise, nothing is a photo.
import * as THREE from '../vendor/three.module.min.js';
import { PICS } from './scenery-tiles.js';
import { noise } from './island.js';

const L = Object.fromEntries(PICS.map((n, i) => [n, i]));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const rnd = (x, z, s = 0) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s + 11, 1597334677);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const T0 = -26, T1 = 304, END = 181;

// ---- the shape of the land ----
const pathX = t => 5 * Math.sin(t / 34) + 2 * Math.sin(t / 15 + 1);
const riverX = t => pathX(t) - 9.6 + 2.6 * Math.sin(t / 13) - smooth(48, 84, t) * 70;
const lakeT = x => 189 + 4 * Math.sin(x / 11) + 3 * noise(x / 6, 3, 41) - smooth(16, 44, x) * -22 - smooth(20, 46, -x) * 6;
const ISLE = [15, 262];
function height(x, t) {
  const d = x - pathX(t), meadow = 1 - smooth(76, 100, t), forest = smooth(70, 96, t) * (1 - smooth(150, 180, t));
  let h = 1.6 + noise(x / 15, t / 15, 3) * 2.6;
  h += smooth(8, 40, d) * (11 + 15 * noise(x / 21, t / 21, 5)) * mix(0.5, 1, meadow) * (1 - smooth(168, 200, t) * 0.75);
  h += smooth(26, 60, -d) * 12 * noise(x / 24, t / 24, 6) * (1 - smooth(150, 190, t));
  h += forest * (noise(x / 7, t / 7, 8) - 0.4) * 4 * smooth(1.5, 7, Math.abs(d));
  // The path has its own soft ground, so you never walk into a wall.
  h = mix(2.9 + 1.9 * noise(t / 17, 4, 15) + forest * 0.8, h, smooth(2.2, 8.5, Math.abs(d)));
  if (t < 92) { const r = Math.abs(x - riverX(t)), w = 2.1 + noise(t / 6, 1, 9); h = mix(-1.6, h, smooth(w, w + 4.6, r)); }
  const s = t - lakeT(x);
  h = mix(h, -5, smooth(-5, 5, s));
  const i = Math.hypot(x - ISLE[0], (t - ISLE[1]) * 1.15) / (25 + 7 * noise(x / 9, t / 9, 12));
  h = Math.max(h, mix(9 + noise(x / 7, t / 7, 13) * 3, -5, smooth(0.72, 1, i)));
  return Math.round(h);
}
function farHeight(x, t) {
  const back = smooth(290, 420, t), side = smooth(60, 170, Math.abs(x - pathX(Math.min(200, Math.max(0, t)))));
  const n = noise(x / 62, t / 62, 21) * 0.7 + noise(x / 27, t / 27, 22) * 0.3;
  const lake = smooth(170, 205, t) * (1 - smooth(300, 372, t)) * (1 - smooth(95, 170, Math.abs(x - 10)));
  return Math.round(mix(4 + side * 62 * n * n * 1.7 + back * 95 * n * n * 1.5 + noise(x / 6, t / 6, 23) * 5, -6, lake));
}

// ---- what it looks like along the way ----
const AIR = [
  { t: 0, top: '#4f86a0', low: '#ecd6b8', sun: '#ffd19a', i: 2.7, amb: '#93b4c4', a: 0.95, fog: 0.0050, rays: 0.5 },
  { t: 66, top: '#3a8292', low: '#d9cfa4', sun: '#ffd592', i: 2.7, amb: '#88b3a8', a: 0.92, fog: 0.0062, rays: 0.6 },
  { t: 102, top: '#256e74', low: '#86b094', sun: '#ffe09a', i: 3.4, amb: '#6fa595', a: 0.98, fog: 0.011, rays: 0.85 },
  { t: 146, top: '#3d5f8c', low: '#c5a7a0', sun: '#ffc489', i: 2.7, amb: '#8292b4', a: 0.88, fog: 0.008, rays: 0.7 },
  { t: 181, top: '#474a93', low: '#eaa9a4', sun: '#ffab78', i: 2.3, amb: '#8f8abc', a: 0.8, fog: 0.0042, rays: 0.5 },
];

const COMMON = `precision highp sampler2DArray; precision highp float;
  uniform sampler2DArray pics; uniform sampler2D shMap; uniform mat4 shMat;
  uniform vec3 sunD, sunC, skyT, skyL, amb; uniform float fogD, time;
  vec3 skyCol(vec3 d){
    float y = max(d.y, 0.), s = max(dot(d, sunD), 0.);
    vec3 c = mix(skyL, skyT, pow(smoothstep(0., .55, y), .75));
    return c + sunC * (pow(s, 5.) * .06 + pow(s, 40.) * .14);
  }
  vec3 haze(vec3 c, vec3 w){
    vec3 v = w - cameraPosition; float d = length(v), f = 1. - exp(-pow(d * fogD, 1.4));
    vec3 q = normalize(vec3(v.x, max(v.y, 0.) * .5 + d * .03, v.z));
    return mix(c, skyCol(q) * .94, f);
  }
  float shade(vec3 w, vec3 n, float far){
    vec3 q = (shMat * vec4(w + n * .07, 1.)).xyz * .5 + .5;
    vec2 e = abs(q.xy - .5) * 2.; float edge = smoothstep(.82, .98, max(e.x, e.y));
    if (edge >= 1.) return far;
    float s = 0., px = 1. / float(textureSize(shMap, 0).x);
    float a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
    mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
    s += step(q.z - .0011, texture2D(shMap, q.xy + r * vec2(.5, .3) * px).x);
    s += step(q.z - .0011, texture2D(shMap, q.xy + r * vec2(-1.1, .7) * px).x);
    s += step(q.z - .0011, texture2D(shMap, q.xy + r * vec2(.4, -1.6) * px).x);
    s += step(q.z - .0011, texture2D(shMap, q.xy + r * vec2(-.9, -1.) * px).x);
    s += step(q.z - .0011, texture2D(shMap, q.xy + r * vec2(1.8, .9) * px).x);
    return mix(s / 5., far, edge);
  }
  vec3 shine(vec3 al, vec3 w, vec3 n, float ao, float far, float thin){
    float nl = max(dot(n, sunD), 0.), s = shade(w, n, far);
    float back = pow(max(dot(normalize(w - cameraPosition), sunD), 0.), 4.) * thin;
    vec3 a = amb * (.66 + .34 * n.y + .08 * abs(n.x)) * ao;
    return al * (a + sunC * s * (mix(nl, .34 + .4 * nl, thin) + back * .9) * mix(ao, 1., .25));
  }`;

export async function makeScenery({ calm, phone, slow = false }) {
  const HALF = phone ? 44 : 64, thinOut = phone || slow;
  // Building takes a while. Give the page a turn whenever 7 thousandths of a second are used up, so it can still scroll.
  let since = performance.now();
  const pause = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); since = performance.now(); r(); }; c.port2.postMessage(0); });
  const full = () => performance.now() - since > 7;

  // ---- pictures, as one stack of 16 x 16 layers ----
  const img = new Image();
  img.src = 'assets/tex/scenery.png';
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = img.height;
  const g2 = cv.getContext('2d', { willReadFrequently: true });
  g2.drawImage(img, 0, 0);
  const data = new Uint8Array(g2.getImageData(0, 0, 16, img.height).data.buffer);
  for (let l = 0; l < PICS.length; l++) {
    // See-through pixels take the average colour, so far away leaves get no dark rims.
    const a = [0, 0, 0, 0], o = l * 1024;
    for (let i = 0; i < 256; i++) if (data[o + i * 4 + 3] > 99) { for (let k = 0; k < 3; k++) a[k] += data[o + i * 4 + k]; a[3]++; }
    for (let i = 0; i < 256; i++) if (data[o + i * 4 + 3] <= 99) { for (let k = 0; k < 3; k++) data[o + i * 4 + k] = a[k] / a[3]; data[o + i * 4 + 3] = 0; }
  }
  const pics = new THREE.DataArrayTexture(data, 16, 16, PICS.length);
  Object.assign(pics, { format: THREE.RGBAFormat, colorSpace: THREE.SRGBColorSpace, magFilter: THREE.NearestFilter, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, needsUpdate: true });

  // ---- land ----
  const W = HALF * 2 + 2, D = T1 - T0 + 2, H = new Int8Array(W * D), cover = new Float32Array(W * D);
  const at = (x, t) => (Math.min(D - 1, Math.max(0, t - T0 + 1))) * W + Math.min(W - 1, Math.max(0, x + HALF + 1));
  for (let t = T0 - 1; t <= T1; t++) { if (full()) await pause(); for (let x = -HALF - 1; x <= HALF; x++) H[at(x, t)] = height(x, t); }
  const h = (x, t) => H[at(x, t)];
  await pause();

  // The ground is cut into squares, so whatever is beside or behind you is never sent to the graphics card.
  const SLAB = 22, COLS = HALF * 2 / SLAB | 0, ROWS = Math.ceil((T1 - T0) / SLAB), slabs = [];
  for (let i = 0; i < ROWS * COLS; i++) slabs.push({ solid: { p: [], n: [], uv: [], c: [], e: [], i: [] }, plant: [], leaf: [] });
  const slab = (t, x) => slabs[Math.min(ROWS - 1, Math.max(0, Math.floor((t - T0) / SLAB))) * COLS + Math.min(COLS - 1, Math.max(0, Math.floor((x + HALF) / (HALF * 2) * COLS)))];
  const FACE = [
    { n: [0, 1, 0], o: [0, 1, 1], u: [1, 0, 0], v: [0, 0, -1] }, { n: [1, 0, 0], o: [1, 0, 1], u: [0, 0, -1], v: [0, 1, 0] }, { n: [-1, 0, 0], o: [0, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
    { n: [0, 0, 1], o: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, { n: [0, 0, -1], o: [1, 0, 0], u: [-1, 0, 0], v: [0, 1, 0] }, { n: [0, -1, 0], o: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1] },
  ];
  // One side of a block. ao: four corners, col: tint, 1 is as painted. sun: how much light gets there from far away.
  function side(b, f, x, y, z, pic, ao, col = [1, 1, 1], sun = 1, glow = 0, s = 1) {
    const F = FACE[f], k = b.p.length / 3, cs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    cs.forEach(([a, c], q) => {
      b.p.push(x + (F.o[0] + a * F.u[0] + c * F.v[0]) * s, y + (F.o[1] + a * F.u[1] + c * F.v[1]) * s, z + (F.o[2] + a * F.u[2] + c * F.v[2]) * s);
      b.n.push(...F.n); b.uv.push(a * s, (1 - c) * s, pic); b.c.push(col[0], col[1], col[2], ao[q]); b.e.push(sun, glow);
    });
    if (ao[0] + ao[2] > ao[1] + ao[3]) b.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else b.i.push(k + 1, k + 2, k + 3, k + 1, k + 3, k);
  }

  // ---- blocks that are not land: trunks, ruin, castle, mill ----
  const cells = new Map(), key = (x, y, t) => ((x + 256) * 1024 + (t + 64)) * 256 + y + 40;
  const put = (x, y, t, id) => cells.set(key(x, y, t), [x, y, t, id]);
  const block = (x, y, t) => y <= h(x, t) || cells.has(key(x, y, t));

  // How closed in each corner of one side of a block is: the two neighbours along the edges and the one across.
  const DARK = [0.34, 0.55, 0.77, 1];
  function corners(x, y, t, f) {
    const F = FACE[f], a = x + F.n[0], b = y + F.n[1], c = t - F.n[2];
    const s = (p, q) => block(a + p * F.u[0] + q * F.v[0], b + p * F.u[1] + q * F.v[1], c - p * F.u[2] - q * F.v[2]) ? 1 : 0;
    const l = s(-1, 0), r = s(1, 0), d = s(0, -1), u = s(0, 1);
    const k = (e, g, p, q) => DARK[e && g ? 0 : 3 - e - g - s(p, q)];
    return [k(l, d, -1, -1), k(r, d, 1, -1), k(r, u, 1, 1), k(l, u, -1, 1)];
  }

  // ---- trees ----
  const Tint = { oak: [0.42, 0.62, 0.2], dark: [0.27, 0.45, 0.17], fir: [0.32, 0.5, 0.3], cypress: [0.27, 0.42, 0.22], larch: [1.05, 0.56, 0.14], rust: [0.95, 0.34, 0.12], lime: [0.62, 0.78, 0.24], bush: [0.2, 0.36, 0.2] };
  function crown(blobs, pic, tint, t0, small = 1) {
    const set = new Map();
    let lo = 999, hi = -999, cx = 0, cz = 0;
    for (const [x, y, t, r, q = 0.85] of blobs) {
      cx += x; cz += t; lo = Math.min(lo, y - r * q); hi = Math.max(hi, y + r * q);
      const R = Math.ceil(r);
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++)
        if (i * i + (j / q) ** 2 + k * k <= r * r * (0.8 + 0.35 * rnd(x + i, t + k, y + j))) set.set(key(x + i, y + j, t + k), [x + i, y + j, t + k]);
      for (let i = -R; i <= R; i++) for (let k = -R; k <= R; k++) if (i * i + k * k < r * r) cover[at(x + i, t + k)] += 0.5;
    }
    cx /= blobs.length; cz /= blobs.length;
    const v = 0.85 + rnd(Math.round(cx), t0, 5) * 0.3;
    for (const [x, y, t] of set.values()) {
      if (set.has(key(x + 1, y, t)) && set.has(key(x - 1, y, t)) && set.has(key(x, y + 1, t)) && set.has(key(x, y - 1, t)) && set.has(key(x, y, t + 1)) && set.has(key(x, y, t - 1))) continue;
      if (thinOut && rnd(x, t, y + 90) < 0.42) continue;
      const nx = x - cx, ny = (y - (lo + hi) / 2) * 0.8 + 0.6, nz = -(t - cz), l = Math.hypot(nx, ny, nz) || 1, up = (y - lo) / (hi - lo || 1);
      const c = v * (0.86 + rnd(x, t, y) * 0.28);
      // Leaves with other leaves above and around them sit in the shade of the crown.
      let shut = 0; for (const [i, j, k] of [[0, 1, 0], [0, 2, 0], [0, 3, 0], [1, 1, 0], [-1, 1, 0], [0, 1, 1], [0, 1, -1]]) if (set.has(key(x + i, y + j, t + k))) shut++;
      slab(t, x).leaf.push(x + 0.5, y + 0.5, -t + 0.5, nx / l, ny / l, nz / l, tint[0] * c, tint[1] * c, tint[2] * c, (0.55 + 0.45 * up) * (1 - shut * 0.075), pic, rnd(x, t, y + 3), (thinOut ? 1.95 : 1.55) * small);
    }
  }
  const trunk = (x, t, y0, y1, id, wide) => { for (let y = y0; y <= y1; y++) for (let i = 0; i <= wide; i++) for (let k = 0; k <= wide; k++) put(x + i, y, t + k, id); };
  const TREES = {
    cypress(x, t, y) { const n = 12 + Math.floor(rnd(x, t, 1) * 7), b = []; trunk(x, t, y - 1, y + 5, 'spruce_log', 0); for (let i = 4; i < n; i += 1.6) b.push([x, Math.round(y + i), t, 2.5 * Math.sin(Math.PI * (0.22 + 0.72 * (i - 4) / (n - 4))) + 0.5, 1]); crown(b, L.spruce_leaves, Tint.cypress, t); },
    fir(x, t, y) { const n = 17 + Math.floor(rnd(x, t, 1) * 9), b = []; trunk(x, t, y - 1, y + n - 3, 'spruce_log', 0); for (let i = 5; i < n; i += 2) b.push([x, y + i, t, (1 - (i - 5) / (n - 3)) * 4 * (i % 4 === 1 ? 1 : 0.8) + 0.5, 0.55]); crown(b, L.spruce_leaves, Tint.fir, t); },
    larch(x, t, y) { const n = 12 + Math.floor(rnd(x, t, 1) * 7), b = []; trunk(x, t, y - 1, y + n - 3, 'spruce_log', 0); for (let i = 3; i < n; i += 2) b.push([x, y + i, t, (1 - (i - 3) / (n - 1)) * 3.5 + 0.4, 0.6]); crown(b, L.spruce_leaves, rnd(x, t, 6) > 0.35 ? Tint.larch : Tint.rust, t); },
    oak(x, t, y) { const n = 6 + Math.floor(rnd(x, t, 1) * 3); trunk(x, t, y - 1, y + n, 'oak_log', 0); crown([[x, y + n, t, 3.4], [x + 2, y + n - 1, t + 1, 2.5], [x - 1, y + n - 1, t - 2, 2.6]], L.oak_leaves, rnd(x, t, 6) > 0.75 ? Tint.lime : Tint.oak, t); },
    giant(x, t, y) {
      const n = 11 + Math.floor(rnd(x, t, 1) * 6), dark = rnd(x, t, 2) > 0.45, id = dark ? 'dark_oak_log' : 'oak_log';
      trunk(x, t, y - 2, y + n, id, 1);
      for (const [i, k] of [[-1, 0], [2, 1], [0, 2], [1, -1]]) trunk(x + i, t + k, y - 2, y + Math.floor(rnd(x + i, t + k, 4) * 3), id, 0);
      const b = [[x, y + n + 1, t, 4.6, 0.7]];
      for (let q = 0; q < 4; q++) { const a = q * 1.57 + rnd(x, t, q) * 1.2, r = 3.4 + rnd(x, t, q + 7) * 1.4, i = Math.round(Math.cos(a) * r), k = Math.round(Math.sin(a) * r), e = y + n - 2 - Math.floor(rnd(x, t, q + 20) * 3); b.push([x + i, e, t + k, 3.3 + rnd(x, t, q + 30), 0.62]); for (let s = 1; s < r; s++) put(x + Math.round(Math.cos(a) * s), e - 1, t + Math.round(Math.sin(a) * s), id); }
      crown(b, dark ? L.dark_oak_leaves : L.oak_leaves, dark ? Tint.dark : Tint.oak, t);
    },
    bush(x, t, y) { crown([[x, y, t, 1.7 + rnd(x, t, 1) * 1.1, 0.8]], rnd(x, t, 3) > 0.7 ? L.azalea_leaves : L.dark_oak_leaves, rnd(x, t, 3) > 0.7 ? [0.8, 0.85, 0.7] : Tint.bush, t, 0.8); },
  };
  const taken = [];
  const free = (x, t, r) => { for (const [a, b, q] of taken) if (Math.hypot(a - x, b - t) < r + q) return false; return true; };
  const MILL = [Math.round(pathX(60)) + 27, 64], RUIN = [Math.round(pathX(121)), 121];
  taken.push([MILL[0], MILL[1], 9], [RUIN[0], RUIN[1], 6]);
  const flat = (x, t) => Math.max(Math.abs(h(x + 1, t) - h(x - 1, t)), Math.abs(h(x, t + 1) - h(x, t - 1))) < 5;
  for (let q = 0; q < (phone ? 2600 : 4600); q++) {
    const t = Math.floor(T0 + 4 + rnd(q, 1, 50) * (T1 - T0 - 8)), x = Math.floor((rnd(q, 2, 50) - 0.5) * (HALF * 2 - 8)), y = h(x, t) + 1, d = x - pathX(t);
    if (y < 2 || !flat(x, t)) continue;
    const forest = smooth(66, 90, t) * (1 - smooth(148, 164, t)), dusk = t > 150, isle = t > 225, a = Math.abs(d), p = rnd(q, 3, 50);
    let kind = null, r = 3;
    if (isle) { if (Math.hypot(x - ISLE[0], t - ISLE[1]) < 21 || p > 0.5) continue; kind = 'larch'; r = 2; }
    else if (forest > 0.5) { kind = p < 0.62 ? 'giant' : p < 0.8 ? 'fir' : 'bush'; r = kind === 'giant' ? 3 : 2; if (a < (kind === 'bush' ? 5.2 : 5)) continue; }
    else if (dusk) { kind = p < 0.55 ? 'larch' : p < 0.72 ? 'fir' : 'bush'; r = 2.4; if (a < (kind === 'bush' ? 5.5 : 8) || d < 0 && t > 158 || rnd(q, 5, 50) > 0.75) continue; }
    else { kind = d < 0 ? (p < 0.7 ? 'cypress' : 'bush') : y > 7 ? (p < 0.5 ? 'oak' : p < 0.8 ? 'giant' : 'cypress') : p < 0.4 ? 'cypress' : p < 0.7 ? 'oak' : 'bush'; r = kind === 'giant' ? 3.4 : 2.6; if (a < (kind === 'bush' ? 6 : 7.5) || Math.abs(x - riverX(t)) < 5 || rnd(q, 5, 50) > (y > 9 ? 0.6 : 0.16)) continue; }
    // Keep the view to the mill open.
    if (t < 60 && d > 5 && Math.abs((x - pathX(0)) / Math.max(4, t) - (MILL[0] - pathX(0)) / MILL[1]) < 0.13) continue;
    if (!free(x, t, r)) continue;
    taken.push([x, t, r]);
    TREES[kind](x, t, y);
    if (full()) await pause();
  }

  // ---- things people left behind ----
  const brick = (x, y, t) => { const p = rnd(x, t, y + 60); return p > 0.86 ? 'cracked_stone_bricks' : p > 0.62 ? 'mossy_stone_bricks' : p > 0.56 ? 'andesite' : 'stone_bricks'; };
  function tower(cx, ct, r, y0, y1, roof, lights) {
    for (let y = y0; y <= y1 + 1; y++) for (let i = -r - 1; i <= r + 1; i++) for (let k = -r - 1; k <= r + 1; k++) {
      const d = Math.hypot(i, k), rim = y > y1 - 2;
      if (d > (rim ? r + 1.3 : r + 0.4) || d < r - 1.4 && y < y1) continue;
      if (y === y1 + 1 && (d < r - 0.2 || (i + k) & 1)) continue;
      const w = lights && d > r - 0.8 && d < r + 0.5 && (y - y0) % 7 === 5 && (Math.abs(i) < 1 || Math.abs(k) < 1);
      put(cx + i, y, ct + k, w ? 'glowstone' : rim ? 'chiseled_stone_bricks' : brick(cx + i, y, ct + k));
    }
    if (roof) for (let j = 0, R = r + 1; j < R * 2.6; j++) { const q = R * (1 - j / (R * 2.6)) + 0.35; for (let i = -r - 1; i <= r + 1; i++) for (let k = -r - 1; k <= r + 1; k++) { const d = Math.hypot(i, k); if (d <= q && d > q - 1.6) put(cx + i, y1 + 1 + j, ct + k, rnd(i, k, j) > 0.6 ? 'weathered_cut_copper' : 'oxidized_cut_copper'); } }
  }
  {
    // The castle on the lake.
    const [cx, ct] = ISLE, y = 9;
    for (const [i, k, r, up, roof] of [[-13, -11, 3, 17, 1], [13, -11, 3, 15, 1], [-13, 10, 3, 21, 1], [13, 10, 3, 24, 1], [0, 3, 5, 38, 1], [-6, 6, 3, 29, 1], [7, -1, 2, 25, 1]]) tower(cx + i, ct + k, r, y - 8, y + up, roof, true);
    for (let j = -6; j < 10; j++) for (let i = -13; i <= 13; i++) for (const k of [-11, 10]) { const gate = k === -11 && Math.abs(i) < 3 && j < 6 - Math.abs(i); if (!gate && !(j === 9 && i & 1)) put(cx + i, y + j, ct + k, brick(cx + i, y + j, ct + k)); }
    for (let j = -6; j < 10; j++) for (let k = -11; k <= 10; k++) for (const i of [-13, 13]) if (!(j === 9 && k & 1)) put(cx + i, y + j, ct + k, brick(cx + i, y + j, ct + k));
    for (let j = 0; j < 19; j++) for (let i = -8; i <= 8; i++) for (let k = -5; k <= 8; k++) { if (Math.abs(i) < 8 && k > -5 && k < 8 && j < 18) continue; const w = k === -5 && j % 6 > 1 && j % 6 < 5 && (i + 8) % 4 === 2; put(cx + i, y + j, ct + k, w ? 'glowstone' : brick(cx + i, y + j, ct + k)); }
    for (let j = 0; j < 7; j++) for (let i = -9 + j; i <= 9 - j; i++) for (let k = -6; k <= 9; k++) if (Math.abs(i) === 9 - j || k === -6 || k === 9) put(cx + i, y + 19 + j, ct + k, 'deepslate_tiles');
    // A broken bridge that never quite reaches the shore.
    for (let t = 208; t < ct - 11; t++) { const x = cx, arch = Math.abs(((t - 208) % 12) - 6); if (t > 219 && t < 227) continue; for (let i = -2; i <= 2; i++) { put(x + i, 5, t, brick(x + i, 5, t)); if (Math.abs(i) === 2 && t % 2) put(x + i, 6, t, brick(x + i, 6, t)); for (let j = 4; j > 4 - Math.max(0, arch - 1) * 2; j--) put(x + i, j, t, brick(x + i, j, t)); } }
  }
  {
    // A gate in the forest. The walk goes right through it.
    const [x, t] = RUIN, y = Math.min(h(x - 4, t), h(x + 4, t), h(x, t));
    for (let k = 0; k < 2; k++) for (let i = -5; i <= 5; i++) for (let j = -2; j <= 9; j++) {
      const a = Math.abs(i), open = a < 3 && j < 6 || a === 3 && j < 5; if (open) continue;
      if (j > 9 - a * 0.5 - rnd(x + i, k, 7) * 3.4 && (i > 0 || a > 3)) continue;
      put(x + i, y + j, t + k, a === 4 && j === 4 && !k ? 'glowstone' : brick(x + i, y + j, t + k));
    }
    for (const [i, k, n] of [[-7, 1, 3], [8, 0, 2], [-6, -4, 1], [7, 6, 2], [-9, 5, 4]]) for (let j = 0; j <= n; j++) put(x + i, h(x + i, t + k) + j, t + k, 'mossy_cobblestone');
    crown([[x - 4, y + 9, t, 1.9, 0.6], [x + 5, y + 6, t, 1.6, 0.8]], L.oak_leaves, Tint.oak, t, 0.75);
  }
  const millY = h(MILL[0], MILL[1]);
  {
    const [x, t] = MILL;
    for (let j = -4; j < 15; j++) { const r = 3.8 - j * 0.1; for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) { const d = Math.hypot(i, k); if (d <= r + 0.3 && d > r - 1.2) put(x + i, millY + j, t + k, j < 3 ? 'cobblestone' : (j === 6 || j === 11) && !(i && k) ? 'glowstone' : 'calcite'); } }
    for (let j = 0; j < 6; j++) for (let i = -4 + Math.floor(j * 0.8); i <= 4 - Math.floor(j * 0.8); i++) for (let k = -4 + Math.floor(j * 0.8); k <= 4 - Math.floor(j * 0.8); k++) if (Math.hypot(i, k) < 5 - j * 0.8) put(x + i, millY + 15 + j, t + k, 'cut_copper');
  }
  await pause();

  // ---- ground into faces ----
  const G = [1, 1, 1];
  const ruled = (x, t) => 1 - Math.min(0.8, cover[at(x, t)] * 0.45);
  for (let t = T0; t < T1; t++) for (let x = -HALF; x < HALF; x++) {
    if (x === -HALF && full()) await pause();
    const y = h(x, t), b = slab(t, x).solid, z = -t, n = [h(x + 1, t), h(x - 1, t), h(x, t - 1), h(x, t + 1)], low = Math.min(...n);
    const forest = smooth(74, 96, t) * (1 - smooth(146, 166, t)), p = noise(x / 5, t / 5, 31), q = rnd(x, t, 32), d = Math.abs(x - pathX(t));
    let top = 'grass_top', edge = 'grass_side';
    if (y < 1) top = edge = p > 0.6 ? 'sand' : 'gravel';
    else if (y === 1 && p > 0.35) top = edge = q > 0.25 ? 'gravel' : 'coarse_dirt';
    else if (y - low > 4) top = edge = 'stone';
    else if (forest > q && p > 0.58) { top = 'podzol_top'; edge = 'podzol_side'; }
    else if (forest > q && p < 0.24) top = edge = 'moss_block';
    else if (d < 1.7 && q > 0.45 && p > 0.4) top = edge = 'coarse_dirt';
    const green = top === 'sand' ? [0.66, 0.66, 0.68] : top[0] === 'g' && top !== 'gravel' ? [0.9 + p * 0.25 - forest * 0.3, 0.92 + q * 0.08 - forest * 0.1, 0.8 + (1 - p) * 0.35 - forest * 0.1] : G, sun = ruled(x, t);
    const cv = 1 - Math.min(0.35, cover[at(x, t)] * 0.12);
    side(b, 0, x, y, z, L[top], corners(x, y, t, 0).map(a => a * cv), green, sun);
    [[1, 0], [2, 1], [3, 2], [4, 3]].forEach(([f, i]) => {
      for (let e = y; e > n[i] && e > y - 26; e--) {
        const u = y - e, pic = !u ? L[edge] : u < 4 && y - low <= 4 ? L.dirt : rnd(x, t, e) > 0.8 ? L.andesite : L.stone;
        side(b, f, x, e, z, pic, corners(x, e, t, f).map(a => a * cv), u ? G : green, sun);
      }
    });
  }
  await pause();
  const glows = { glowstone: 1 };
  let turn = 0;
  for (const [x, y, t, id] of cells.values()) {
    if (!(++turn & 255) && full()) await pause();
    if (y < h(x, t)) continue;
    const b = slab(t, x).solid, tops = L[id + '_top'] ?? L[id], near = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, 0, 1], [0, -1, 0]];
    near.forEach(([i, j, k], f) => {
      if (block(x + i, y + j, t + k)) return;
      side(b, f, x, y, -t, f === 0 || f === 5 ? tops : L[id], corners(x, y, t, f).map(a => f === 5 ? a * 0.7 : a), G, y > h(x, t) + 12 ? 1 : ruled(x, t), glows[id] || 0);
    });
  }

  // ---- everything that grows on the ground ----
  const grassy = (x, t) => { const p = noise(x / 9, t / 9, 33); return [0.42 + p * 0.2, 0.62 + p * 0.1, 0.24 + (1 - p) * 0.12]; };
  function plant(x, t, y, pic, c = [1, 1, 1], tall = 0, s = 1) {
    const i = Math.floor(x), k = Math.floor(t), v = 0.85 + rnd(i, k, 37) * 0.3;
    slab(t, x).plant.push(x, y, -t + 1, tall, c[0] * v, c[1] * v, c[2] * v, s, pic, rnd(i, k, 38 + tall) * 6.28 * (tall ? 0 : 1) + rnd(i, k, 39) * 6.28, ruled(i, k), 0);
  }
  for (let t = T0; t < 226; t++) for (let x = -HALF; x < HALF; x++) {
    if (x === -HALF && full()) await pause();
    const y = h(x, t), d = Math.abs(x + 0.5 - pathX(t)), q = rnd(x, t, 40), p = noise(x / 7, t / 7, 42), m = noise(x / 4, t / 4, 43);
    if (y < 1 || block(x, y + 1, t)) continue;
    const ground = noise(x / 5, t / 5, 31);
    if (y === 1 && ground > 0.35 && q < 0.9) continue;
    if (d > (thinOut ? 22 : 40) && q < 0.55) continue;
    if (d < 1.3 && q < 0.88) continue;
    const clear = d < 3 || t > 172;
    if (t > 176 && (q < 0.62 || d < 3.4 && q < 0.9)) continue;
    const forest = smooth(74, 96, t) * (1 - smooth(146, 166, t)) > 0.5, dusk = t > 156, jx = x + 0.5 + (rnd(x, t, 44) - 0.5) * 0.45, jt = t + 0.5 + (rnd(x, t, 45) - 0.5) * 0.45, g = grassy(x, t), Y = y + 1;
    const two = (a, b, c, s = 1) => { if (clear) return; plant(jx, jt, Y, L[a], c, 0, s); plant(jx, jt, Y, L[b], c, 1, s); };
    if (forest) {
      const deep = [g[0] * 0.75, g[1] * 0.9, g[2] * 0.95];
      if (p > 0.6 && m > 0.35) { if (q > 0.25) plant(jx, jt, Y, q > 0.85 ? L.allium : L.cornflower, [0.95, 0.85, 1.15]); }
      else if (q > 0.86) two('large_fern_bottom', 'large_fern_top', deep);
      else if (q > 0.55) { if (d > 1.9) plant(jx, jt, Y, L.fern, deep); }
      else if (q > 0.2) plant(jx, jt, Y, L.short_grass, deep);
      else if (q > 0.185) plant(jx, jt, Y, L.sweet_berry_bush_stage3, [0.8, 0.9, 0.8]);
    } else {
      const c = dusk ? [g[0] * 0.95 + 0.06, g[1], g[2] + 0.1] : g;
      if (m > 0.74 && q > 0.35) { const f = p > 0.6 ? 'poppy' : p > 0.45 ? 'oxeye_daisy' : p > 0.3 ? 'allium' : 'cornflower'; plant(jx, jt, Y, L[f]); }
      else if (q > 0.985 && d > 2.4) two('lilac_bottom', 'lilac_top', [0.85, 0.75, 1.15]);
      else if (q > (dusk ? 0.72 : 0.86) && d > 1.6) two('tall_grass_bottom', 'tall_grass_top', c);
      else if (q > 0.78) plant(jx, jt, Y, L.fern, c);
      else if (q > 0.16) plant(jx, jt, Y, L.short_grass, c);
      if (!thinOut && d < 15 && q > 0.3 && q < 0.75) plant(x + rnd(x, t, 46), t + rnd(x, t, 47), Y, L.short_grass, c, 0, 0.8);
    }
  }
  await pause();

  // ---- far hills, in bigger blocks ----
  const farB = { p: [], n: [], uv: [], c: [], e: [], i: [] }, S = 5, FX = phone ? 200 : 290, seen = new Map();
  const fh = (x, t) => { const k = x * 4096 + t; let y = seen.get(k); if (y === undefined) seen.set(k, y = farHeight(x, t)); return y; };
  for (let t = -60; t < 470; t += S) for (let x = -FX; x < FX; x += S) {
    if (x === -FX && full()) await pause();
    if (x >= -HALF && x < HALF && t >= T0 && t < T1 - 4) continue;
    const y = fh(x, t); if (y < -3) continue;
    const steep = Math.max(y - fh(x + S, t), y - fh(x - S, t), y - fh(x, t - S), y - fh(x, t + S)), q = rnd(x, t, 60), trees = noise(x / 30, t / 30, 61) > 0.36 && steep < 14;
    const pic = steep > 15 ? L.stone : trees ? L.moss_block : L.grass_top, a = 0.62 + q * 0.4, c = trees ? [0.5 * a, 0.68 * a, 0.42 * a] : [a, a, a];
    const s = (i, k) => fh(x + i * S, t - k * S) > y + 1 ? 1 : 0, k = (i, j) => { const a = s(i, 0), b = s(0, j); return DARK[a && b ? 0 : 3 - a - b - s(i, j)]; };
    side(farB, 0, x, y - S + 1, -t, pic, [k(-1, 1), k(1, 1), k(1, -1), k(-1, -1)], c, 1, 0, S);
    for (const [f, i, k] of [[1, S, 0], [2, -S, 0], [3, 0, -S], [4, 0, S]]) for (let e = y; e > fh(x + i, t + k) && e > y - 40; e -= S) side(farB, f, x, e - S + 1, -t, pic, e - S <= fh(x + i, t + k) ? [0.6, 0.6, 0.95, 0.95] : [0.9, 0.9, 0.95, 0.95], c, 1, 0, S);
  }

  // ---- wind: a field of springs that moves along with you, pushed by gusts, by you and by the cursor ----
  const F = 64, bend = new Float32Array(F * F * 4), speed = new Float32Array(F * F * 2);
  const fieldTex = new THREE.DataTexture(bend, F, F, THREE.RGBAFormat, THREE.FloatType);
  Object.assign(fieldTex, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
  const wx = new Float64Array(F), sx = new Float64Array(F * 3), cx = new Float64Array(F * 3);
  const touch = { x: 0, z: 0, vx: 0, vz: 0, on: 0 }, me = { x: 0, z: 0 };
  function blow(dt, time) {
    const st = Math.min(dt, 0.033), damp = Math.exp(-st * 2.6);
    // The waves are sines of x plus z. Work out both halves once per row and column, not for all 4096 squares.
    for (let i = 0; i < F; i++) {
      const x = wx[i] = i + F * Math.round((me.x - i) / F);
      sx[i] = Math.sin(x * 0.11); cx[i] = Math.cos(x * 0.11); sx[i + F] = Math.sin(x * 0.043); cx[i + F] = Math.cos(x * 0.043); sx[i + 2 * F] = Math.sin(x * 1.7); cx[i + 2 * F] = Math.cos(x * 1.7);
    }
    for (let j = 0; j < F; j++) {
      const z = j + F * Math.round((me.z - j) / F), a = z * 0.07 - time * 1.25, b = 2 - z * 0.09 - time * 0.72, c = time * 2.6 + z * 0.6;
      const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), sc = Math.sin(c), cc = Math.cos(c), side = Math.cos(time * 2.2 + z * 1.9) * 0.05;
      for (let i = 0; i < F; i++) {
      // Each square of the field belongs to the piece of ground nearest to you.
      const x = wx[i], q = (j * F + i) * 4, v = (j * F + i) * 2;
      const w = sx[i] * ca + cx[i] * sa + sx[i + F] * cb + cx[i + F] * sb, gust = 0.1 + (w > 0 ? w * w : 0) * 0.075;
      let fx = gust + (sx[i + 2 * F] * cc + cx[i + 2 * F] * sc) * 0.05, fz = gust * 0.45 + side;
      if (touch.on) { const dx = x - touch.x, dz = z - touch.z, r = dx * dx + dz * dz; if (r < 14) { const k = (1 - r / 14) * 1.1, l = Math.sqrt(r) + 0.3; fx += k * (dx / l + touch.vx); fz += k * (dz / l + touch.vz); } }
      { const dx = x - me.x, dz = z - me.z, r = dx * dx + dz * dz; if (r < 5) { const k = (1 - r / 5) * 1.3, l = Math.sqrt(r) + 0.2; fx += k * dx / l; fz += k * dz / l; } }
      speed[v] = (speed[v] + (fx - bend[q]) * 26 * st) * damp; speed[v + 1] = (speed[v + 1] + (fz - bend[q + 1]) * 26 * st) * damp;
      bend[q] = Math.max(-0.95, Math.min(0.95, bend[q] + speed[v] * st)); bend[q + 1] = Math.max(-0.95, Math.min(0.95, bend[q + 1] + speed[v + 1] * st));
      }
    }
    fieldTex.needsUpdate = true;
  }

  // ---- materials ----
  const shSize = phone ? 1024 : 2048, shRT = new THREE.WebGLRenderTarget(shSize, shSize, { depthTexture: new THREE.DepthTexture(shSize, shSize, THREE.FloatType) });
  const C = () => new THREE.Color(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const deg = Math.PI / 180, sunDir = V(-Math.sin(31 * deg) * Math.cos(19 * deg), Math.sin(19 * deg), -Math.cos(31 * deg) * Math.cos(19 * deg));
  const U = { pics: { value: pics }, shMap: { value: shRT.depthTexture }, shMat: { value: new THREE.Matrix4() }, sunD: { value: sunDir }, sunC: { value: C() }, skyT: { value: C() }, skyL: { value: C() }, amb: { value: C() }, fogD: { value: 0.006 }, time: { value: 0 }, field: { value: fieldTex }, glow: { value: 1 } };
  const DEPTH = 'void main(){ KEEP gl_FragColor = vec4(1.); }';
  const pair = (vertexShader, frag, keep, more = {}) => [
    new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader: COMMON + frag, ...more }),
    new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader: 'precision highp sampler2DArray; uniform sampler2DArray pics; varying vec3 vU;' + DEPTH.replace('KEEP', keep), ...more, colorWrite: false, side: THREE.DoubleSide }),
  ];
  const solidM = pair(`attribute vec3 uvl; attribute vec4 col; attribute vec2 ext; varying vec3 vU, vN, vW; varying vec4 vC; varying vec2 vE;
    void main(){ vU = uvl; vC = col; vE = ext; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  `uniform float glow; varying vec3 vU, vN, vW; varying vec4 vC; varying vec2 vE;
    void main(){ vec3 a = texture(pics, vU).rgb * vC.rgb; vec3 c = shine(a, vW, normalize(vN), vC.a, vE.x, 0.); c = mix(c, a * vec3(2.6, 1.75, .9) * glow, vE.y); gl_FragColor = vec4(haze(c, vW), 1.); }`, '');
  const plantM = pair(`attribute vec4 aP, aC, aX; uniform sampler2D field; uniform float time; varying vec3 vU, vN, vW; varying vec4 vC;
    void main(){
      float c = cos(aX.y), s = sin(aX.y); vec3 p = position * vec3(aC.w, 1., aC.w); p.xz = mat2(c, s, -s, c) * p.xz;
      float y = (position.y + aP.w) * mix(1., aC.w, .5); p.y = y;
      vec2 b = texture2D(field, (floor(aP.xz + .5) + .5) / 64.).xy; float k = y * y * .62 / (1. + y * .35);
      p.xz += b * k; p.y -= dot(b, b) * k * .42;
      p.xz += vec2(sin(time * 3.1 + aP.x * 5.), cos(time * 2.7 + aP.z * 5.)) * .018 * y;
      vec3 w = aP.xyz + p; vW = w; vU = vec3(uv, aX.x); vN = normalize(vec3(b.x * .5, 1., b.y * .5));
      vC = vec4(aC.rgb, mix(.42, 1.08, clamp(y, 0., 1.))); vC.a *= mix(.7, 1., aX.z); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); vE = aX.z;
    }`.replace('varying vec4 vC;', 'varying vec4 vC; varying float vE;'),
  `varying vec3 vU, vN, vW; varying vec4 vC; varying float vE;
    void main(){ vec4 t = texture(pics, vU); vec2 q = fwidth(vU.xy * 16.); if (t.a * (1. + max(q.x, q.y) * .22) < .42) discard;
      gl_FragColor = vec4(haze(shine(t.rgb * vC.rgb, vW, vN, vC.a, vE, .85), vW), 1.); }`, 'if (texture(pics, vU).a < .4) discard;', { side: THREE.DoubleSide });
  const leafM = pair(`attribute vec4 aP, aC, aX; attribute vec3 aN; uniform sampler2D field; uniform float time; varying vec3 vU, vN, vW; varying vec4 vC;
    vec3 spin(vec3 v, float r){ vec3 a = normalize(vec3(sin(r * 91.), cos(r * 57.) + .3, sin(r * 33. + 2.))); float t = r * 6.283, c = cos(t), s = sin(t); return v * c + cross(a, v) * s + a * dot(a, v) * (1. - c); }
    void main(){
      vec3 p = spin(position * aP.w, aX.y); vec2 b = texture2D(field, (floor(aP.xz / 2.) * 2. + .5) / 64.).xy; float f = aX.y * 6.283;
      vec3 w = aP.xyz + p; w.xz += b * .16 + vec2(sin(time * 1.9 + f), cos(time * 1.6 + f)) * .045; w.y += sin(time * 2.3 + f * 2.) * .03;
      vW = w; vU = vec3(uv * 1.5, aX.x); vN = normalize(aN + normalize(p + .001) * .35); vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`,
  `varying vec3 vU, vN, vW; varying vec4 vC;
    void main(){ vec4 t = texture(pics, vU); vec2 q = fwidth(vU.xy * 16.); if (t.a * (1. + max(q.x, q.y) * .16) < .45) discard;
      gl_FragColor = vec4(haze(shine(t.rgb * vC.rgb, vW, normalize(vN), vC.a, .35 + .65 * vC.a, .6), vW), 1.); }`, 'if (texture(pics, vU).a < .4) discard;', { side: THREE.DoubleSide });

  // ---- meshes ----
  const scene = new THREE.Scene(), solids = [], f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
  const add = (geo, mats, ball) => { geo.boundingSphere = ball || new THREE.Sphere(V(), 1e4); const m = new THREE.Mesh(geo, mats[0]); m.userData.mats = mats; m.frustumCulled = !!ball; scene.add(m); solids.push(m); return m; };
  const solidGeo = b => { const g = new THREE.BufferGeometry(); g.setAttribute('position', f32(b.p, 3)); g.setAttribute('normal', f32(b.n, 3)); g.setAttribute('uvl', f32(b.uv, 3)); g.setAttribute('col', f32(b.c, 4)); g.setAttribute('ext', f32(b.e, 2)); g.setIndex(b.i); return g; };
  const quads = list => { const p = [], uv = [], i = []; list.forEach(([o, u, v], n) => { [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([a, c]) => { p.push(o[0] + a * u[0] + c * v[0], o[1] + a * u[1] + c * v[1], o[2] + a * u[2] + c * v[2]); uv.push(a, 1 - c); }); i.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3); }); return [f32(p, 3), f32(uv, 2), i]; };
  const crossQ = quads([[[-0.36, 0, -0.36], [0.72, 0, 0.72], [0, 1, 0]], [[-0.36, 0, 0.36], [0.72, 0, -0.72], [0, 1, 0]]]);
  const puffQ = quads([[[-0.5, -0.5, 0], [1, 0, 0], [0, 1, 0]], [[0, -0.5, -0.5], [0, 0, 1], [0, 1, 0]], [[-0.5, 0, -0.5], [1, 0, 0], [0, 0, 1]]]);
  const inst = ([p, uv, i], a, n, attrs) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', p); g.setAttribute('uv', uv); g.setIndex(i); const b = new THREE.InstancedInterleavedBuffer(new Float32Array(a), n); attrs.forEach(([k, s, o]) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, s, o))); g.instanceCount = a.length / n; return g; };
  // The ball around a list of points, step numbers apart, with some room for what sways.
  const around = (a, step, room) => {
    const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), p = V();
    for (let i = 0; i < a.length; i += step) { p.set(a[i], a[i + 1], a[i + 2]); lo.min(p); hi.max(p); }
    return new THREE.Sphere(lo.clone().add(hi).multiplyScalar(0.5), lo.distanceTo(hi) / 2 + room);
  };
  // Grass in a mixed order, the same for both halves of a tall plant, so some of it can stay out far away.
  const mixed = a => {
    const all = []; for (let i = 0; i < a.length; i += 12) all.push([rnd(Math.round(a[i] * 64), Math.round(a[i + 2] * 64), 90), i]);
    all.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const o = new Float32Array(a.length); all.forEach(([, i], k) => { for (let q = 0; q < 12; q++) o[k * 12 + q] = a[i + q]; });
    return o;
  };
  const grass = [];
  function thin(more) {
    for (const g of grass) {
      const d = Math.max(0, g.ball.center.distanceTo(camera.position) - g.ball.radius), f = Math.min(1, (1 - smooth(50, 125, d) * 0.55) * more);
      let k = Math.ceil(g.n * f); if (k < g.n && g.o[k * 12 + 3] > 0.5) k++;
      g.geo.instanceCount = k;
    }
  }
  for (const s of slabs) {
    if (full()) await pause();
    if (s.solid.i.length) add(solidGeo(s.solid), solidM, around(s.solid.p, 3, 0.5));
    if (s.plant.length) { const o = mixed(s.plant), ball = around(o, 12, 2.5), geo = inst(crossQ, o, 12, [['aP', 4, 0], ['aC', 4, 4], ['aX', 4, 8]]); add(geo, plantM, ball); grass.push({ geo, ball, o, n: o.length / 12 }); }
    if (s.leaf.length) {
      // x y z nx ny nz r g b ao pic turn size, put in the order the shader wants
      const q = s.leaf, o = new Float32Array(q.length / 13 * 15);
      for (let i = 0, k = 0; i < q.length; i += 13, k += 15) o.set([q[i], q[i + 1], q[i + 2], q[i + 12], q[i + 6], q[i + 7], q[i + 8], q[i + 9], q[i + 10], q[i + 11], 0, 0, q[i + 3], q[i + 4], q[i + 5]], k);
      add(inst(puffQ, o, 15, [['aP', 4, 0], ['aC', 4, 4], ['aX', 4, 8], ['aN', 3, 12]]), leafM, around(o, 15, 2.5));
    }
  }
  const far = add(solidGeo(farB), solidM); far.userData.noShadow = true;
  // Mill sails.
  const sb = { p: [], n: [], uv: [], c: [], e: [], i: [] };
  for (let a = 0; a < 4; a++) for (let r = 1; r < 10; r++) for (let w = 0; w < (r > 2 ? 2 : 1); w++) { const [x, y] = [[r, w], [-w, r], [-r, -w], [w, -r]][a]; for (let f = 0; f < 6; f++) side(sb, f, x - 0.5, y - 0.5, 0, w ? L.calcite : L.dark_oak_planks, [1, 1, 1, 1]); }
  const sails = add(solidGeo(sb), solidM);
  sails.position.set(MILL[0] + 0.5, millY + 13.5, -MILL[1] + 4.6);
  slabs.length = 0;

  // ---- water ----
  const depth = new Uint8Array(W * D); for (let i = 0; i < W * D; i++) depth[i] = Math.min(255, Math.max(0, (0.88 - (H[i] + 1)) * 40));
  const depthTex = new THREE.DataTexture(depth, W, D, THREE.RedFormat); depthTex.unpackAlignment = 1; depthTex.needsUpdate = true;
  // The water is a real mirror: the scene is drawn once more from below the surface, and the waves bend that picture.
  const LEVEL = 0.88, mirRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: phone ? 0 : 2 }), mirCam = new THREE.PerspectiveCamera();
  const waterU = { ...U, deep: { value: depthTex }, mir: { value: mirRT.texture }, mirMat: { value: new THREE.Matrix4() } };
  const clip = new THREE.Vector4(), cq = new THREE.Vector4(), flat3 = new THREE.Plane();
  function mirror(renderer) {
    mirCam.position.copy(camera.position); mirCam.position.y = 2 * LEVEL - camera.position.y;
    mirCam.lookAt(mirCam.position.x + tmp.x, mirCam.position.y - tmp.y, mirCam.position.z + tmp.z);
    mirCam.near = camera.near; mirCam.far = camera.far; mirCam.updateMatrixWorld();
    const M = mirCam.projectionMatrix.copy(camera.projectionMatrix), P = M.elements;
    waterU.mirMat.value.multiplyMatrices(M, mirCam.matrixWorldInverse);
    // Tilt the near plane onto the water, so nothing under it gets in the picture.
    flat3.set(V(0, 1, 0), -LEVEL).applyMatrix4(mirCam.matrixWorldInverse);
    clip.set(flat3.normal.x, flat3.normal.y, flat3.normal.z, flat3.constant);
    cq.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    clip.multiplyScalar(2 / clip.dot(cq)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
    mirCam.projectionMatrixInverse.copy(M).invert();
    water.visible = motes.visible = false;
    renderer.setRenderTarget(mirRT); renderer.clear(); renderer.render(scene, mirCam);
    water.visible = motes.visible = true;
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(700, 620).rotateX(-Math.PI / 2).translate(0, 0.88, -200), new THREE.ShaderMaterial({
    uniforms: waterU, transparent: true,
    vertexShader: 'varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: COMMON + `uniform sampler2D deep, mir; uniform mat4 mirMat; varying vec3 vW;
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
      float wave(vec2 p){ return n2(p * .8 + vec2(time * .35, time * .5)) + n2(p * 1.9 - vec2(time * .6, time * .2)) * .5; }
      void main(){
        vec3 v = normalize(vW - cameraPosition); float d = distance(vW, cameraPosition); vec2 p = floor(vW.xz * 8.) / 8.; p = mix(p, vW.xz, smoothstep(10., 26., d));
        float e = .12, a = wave(p), k = .1 / (1. + d * .02); vec3 n = normalize(vec3((a - wave(p + vec2(e, 0.))) * k / e, 1., (a - wave(p + vec2(0., e))) * k / e));
        vec3 r = reflect(v, n); r.y = abs(r.y); float fr = .16 + .84 * pow(1. - max(dot(-v, n), 0.), 2.2);
        vec4 m = mirMat * vec4(vW, 1.); vec2 mu = m.xy / m.w * .5 + .5 + n.xz * vec2(.12, .26);
        vec2 q = vec2((vW.x + ${(HALF + 1).toFixed(1)}) / ${W.toFixed(1)}, (-vW.z - ${(T0 - 1).toFixed(1)} + 1.) / ${D.toFixed(1)});
        float dp = q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. ? 5. : texture2D(deep, q).x * 6.4;
        float s = shade(vW, vec3(0., 1., 0.), 1.);
        vec3 body = mix(vec3(.05, .2, .2), vec3(.012, .06, .085), clamp(dp / 5., 0., 1.)) * (amb * 1.3 + sunC * .22 * s);
        vec3 c = mix(body, texture2D(mir, clamp(mu, .002, .998)).rgb * .94, fr); c += sunC * pow(max(dot(r, sunD), 0.), 220.) * 1.1 * s;
        gl_FragColor = vec4(haze(c, vW), clamp(.45 + dp * .16 + fr * .7, 0., .98));
      }`,
  }));
  water.frustumCulled = false; water.renderOrder = 2;
  scene.add(water);

  // ---- sky and clouds ----
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: COMMON + 'varying vec3 d; void main(){ vec3 v = normalize(d); vec3 c = skyCol(v); vec3 q = abs(v - sunD * dot(v, sunD)); if (dot(v, sunD) > 0. && max(max(q.x, q.y), q.z) < .034) c = sunC * 1.5; gl_FragColor = vec4(c, 1.); }',
  }));
  // Last of the solid things, so it is only worked out where nothing stands in front of it.
  sky.renderOrder = 1; sky.frustumCulled = false;
  const cl = [], CS = 13;
  for (let z = -46; z < 16; z++) for (let x = -34; x < 34; x++) if (noise(x / 3.4, z / 3.4, 71) * 0.7 + noise(x / 1.5, z / 1.5, 72) * 0.3 > 0.585) cl.push(x * CS, z * CS);
  const cg = new THREE.InstancedBufferGeometry(), cb = new THREE.BoxGeometry(CS + 0.02, 5, CS + 0.02);
  cg.setAttribute('position', cb.attributes.position); cg.setAttribute('normal', cb.attributes.normal); cg.setIndex(cb.index);
  cg.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(cl), 2)); cg.instanceCount = cl.length / 2;
  const clouds = new THREE.Mesh(cg, new THREE.ShaderMaterial({
    uniforms: U, depthWrite: false, transparent: true, side: THREE.FrontSide,
    vertexShader: 'attribute vec2 aP; varying vec3 vN, vW; varying float vH; void main(){ vN = normal; vH = position.y / 5. + .5; vW = position + vec3(aP.x, 104., aP.y); vec4 w = modelMatrix * vec4(vW, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: COMMON + `varying vec3 vN, vW; varying float vH; void main(){ vec3 v = vW - cameraPosition; float d = length(v); vec3 s = skyCol(v / d);
      vec3 c = mix(skyL, vec3(dot(skyL, vec3(.33))), .35) * (vN.y < -.5 ? .74 : mix(.8, 1.12, vH)) + sunC * .05 * max(0., dot(vN, sunD));
      gl_FragColor = vec4(mix(c, s, smoothstep(120., 470., d)), .93); }`,
  }));
  clouds.renderOrder = -2; clouds.frustumCulled = false;
  scene.add(sky, clouds);

  // ---- pollen by day, sparks at dusk, and leaves coming down ----
  const MN = phone ? 90 : 220, mp = new Float32Array(MN * 4);
  for (let i = 0; i < MN; i++) mp.set([Math.random() * 36, Math.random() * 14, Math.random() * 36, Math.random()], i * 4);
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MN * 3), 3)); mg.setAttribute('aP', new THREE.BufferAttribute(mp, 4));
  const moteU = { time: U.time, sunC: U.sunC, px: { value: 1 }, eye: { value: V() }, dusk: { value: 0 } };
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial({
    uniforms: moteU, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aP; uniform float time, px; uniform vec3 eye; varying float vA, vS; void main(){ float s = aP.w; vec3 p = aP.xyz; p.x += time * .5; p.y += s > .7 ? -time * .55 : sin(time * .4 + s * 40.) * .6; p.z += sin(time * .5 + s * 60.) * .8;
      p = mod(p - eye + vec3(18., 4., 18.), vec3(36., 14., 36.)) - vec3(18., 4., 18.) + eye; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(px * (s > .7 ? .11 : .05) / -v.z, 1., 14.); vS = s; vA = smoothstep(18., 9., -v.z) * smoothstep(.5, 1.5, -v.z) * (s > .7 ? 1. : .45 + .4 * sin(time * (1. + s) + s * 50.)); }`,
    fragmentShader: 'varying float vA, vS; uniform vec3 sunC; uniform float dusk; void main(){ if (vA <= 0.01) discard; vec3 c = vS > .7 ? mix(vec3(.12, .2, .05), vec3(.5, .2, .05), dusk) : sunC * .5; gl_FragColor = vec4(c, vA); }',
  }));
  motes.frustumCulled = false; motes.renderOrder = 3;
  scene.add(motes);

  // ---- shadows: seen from the sun, only the part around you ----
  const sunCam = new THREE.OrthographicCamera(-42, 42, 42, -42, 1, 190), lastSh = V(1e9, 0, 0), white = new THREE.Color();
  function shadows(renderer, x, z) {
    if (Math.hypot(x - lastSh.x, z - lastSh.z) < 4) return false;
    lastSh.set(x, 0, z);
    const c = V(x, 4, z - 24);
    sunCam.position.copy(c).addScaledVector(sunDir, 95); sunCam.lookAt(c); sunCam.updateMatrixWorld();
    // Move in whole shadow pixels, or the edges crawl while walking.
    const q = c.clone().applyMatrix4(sunCam.matrixWorldInverse), px = 84 / shSize, o = V().applyMatrix4(sunCam.matrixWorldInverse);
    sunCam.position.add(V(Math.round(o.x / px) * px - o.x, Math.round(o.y / px) * px - o.y, 0).applyQuaternion(sunCam.quaternion).negate()); sunCam.updateMatrixWorld(); void q;
    U.shMat.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
    const hide = [water, sky, clouds, motes, far]; hide.forEach(m => { m.visible = false; });
    for (const m of solids) m.material = m.userData.mats[1];
    U.shMap.value = null;
    renderer.setRenderTarget(shRT); renderer.clear(); renderer.render(scene, sunCam);
    U.shMap.value = shRT.depthTexture;
    for (const m of solids) m.material = m.userData.mats[0];
    hide.forEach(m => { m.visible = true; });
    return true;
  }

  // ---- walking ----
  const camera = new THREE.PerspectiveCamera(58, 1, 0.12, 760);
  const ground = t => { let s = 0, n = 0; for (let a = -3; a <= 3; a++) for (const o of [-0.6, 0.6]) { const k = t + a; s += h(Math.floor(pathX(k) + o), Math.floor(k)) + 1; n++; } return s / n; };
  const LOOK = [[0, 7, 4], [34, 4, 3], [66, -4, 3], [100, -5, 5], [122, 0, 3], [146, 3, 3], [168, -1, 4], [181, 2, 5]];
  const along = (t, i) => { let a = LOOK[0], b = LOOK.at(-1); for (let k = 0; k < LOOK.length - 1; k++) if (t >= LOOK[k][0] && t <= LOOK[k + 1][0]) { a = LOOK[k]; b = LOOK[k + 1]; } return a === b ? a[i] : mix(a[i], b[i], smooth(a[0], b[0], t)); };
  let turnM = 0, dry = true, walked = 0, eyeY = null, yaw = 0, pitch = 0, first = true;
  const c1 = C(), c2 = C(), ray = V(), hit = V(), tmp = V();
  const tone = (t, k, out) => { let i = 0; while (i < AIR.length - 2 && t > AIR[i + 1].t) i++; const a = AIR[i], b = AIR[i + 1], m = smooth(a.t, b.t, t); return typeof a[k] === 'number' ? mix(a[k], b[k], m) : out.set(a[k]).lerp(c2.set(b[k]), m); };

  return {
    scene, camera, U,
    size(W, H, ratio) { camera.aspect = W / H; camera.fov = W / H < 1 ? 70 : 56; camera.updateProjectionMatrix(); const q = ratio * (phone ? 0.45 : 0.55); mirRT.setSize(Math.ceil(W * q), Math.ceil(H * q)); moteU.px.value = H * ratio / 2 / Math.tan(camera.fov * deg / 2); },
    // Coming back from another part of the page: stand there at once, do not run the whole way.
    jump() { first = true; },
    // p: how much of the walk is done, 0 to 1. turn: looking around by dragging. mouse: -0.5 to 0.5
    frame(renderer, air, dt, time, p, turn, mouse, cursor) {
      const want = p * END;
      walked = first || calm ? want : walked + (want - walked) * (1 - Math.exp(-dt * 3.4));
      const t = walked, x = pathX(t), y = ground(t) + 1.72;
      eyeY = eyeY === null || calm ? y : eyeY + (y - eyeY) * (1 - Math.exp(-dt * 6));
      const bob = calm ? 0 : Math.abs(Math.sin(t * 1.15)) * 0.09, breathe = calm ? 0 : Math.sin(time * 0.8) * 0.018;
      const head = Math.atan2(pathX(t + 7) - pathX(t - 1), 8), ease = first || calm ? 1 : 1 - Math.exp(-dt * 5);
      yaw += (head + (along(t, 1) + mouse.x * 13 + turn * 0.8) * deg - yaw) * ease;
      pitch += ((along(t, 2) - mouse.y * 9) * deg - pitch) * ease;
      camera.position.set(x + Math.cos(t * 0.575) * 0.05, eyeY + bob + breathe, -t);
      tmp.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      camera.up.set(0, 1, 0); camera.lookAt(hit.copy(camera.position).add(tmp)); camera.updateMatrixWorld();

      // The cursor reaches out along the ground and pushes the grass away.
      me.x = camera.position.x; me.z = camera.position.z;
      touch.on = 0;
      if (cursor.on) {
        ray.set(cursor.x * 2 - 1, cursor.y * 2 - 1, 0.5).unproject(camera).sub(camera.position).normalize();
        for (let d = 1; d < 30; d += 0.5) { hit.copy(camera.position).addScaledVector(ray, d); if (hit.y < h(Math.floor(hit.x), Math.floor(-hit.z) + 1) + 1.6) { const k = Math.min(1, dt * 8); touch.vx += (Math.max(-3, Math.min(3, (hit.x - touch.x) / Math.max(dt, 0.008) * 0.12)) - touch.vx) * k; touch.vz += (Math.max(-3, Math.min(3, (hit.z - touch.z) / Math.max(dt, 0.008) * 0.12)) - touch.vz) * k; touch.x = hit.x; touch.z = hit.z; touch.on = 1; break; } }
      }
      if (!calm || first) blow(calm ? 0.033 : dt, time);

      U.time.value = time;
      tone(t, 'top', U.skyT.value); tone(t, 'low', U.skyL.value);
      const i = tone(t, 'i'); tone(t, 'sun', c1); U.sunC.value.copy(c1).multiplyScalar(i);
      tone(t, 'amb', U.amb.value); U.amb.value.multiplyScalar(tone(t, 'a') * 1.5);
      U.fogD.value = tone(t, 'fog'); U.glow.value = 1 + smooth(140, 181, t) * 0.7;
      moteU.eye.value.copy(camera.position); moteU.dusk.value = smooth(140, 170, t);
      sky.position.copy(camera.position); clouds.position.x = ((time * 0.9) % 60) - 30; clouds.position.z = -t * 0.8;
      sails.rotation.z = -time * 0.45;
      const shaded = shadows(renderer, camera.position.x, camera.position.z);
      // No water to see in the middle of the forest.
      // The waves remember where the mirror picture was taken from, so every second frame is enough.
      if (t < 88 || t > 122) { if (first || dry || ++turnM > 1 && !shaded || turnM > 2) { thin(0.6); mirror(renderer); turnM = 0; } dry = false; } else dry = true;

      tmp.copy(camera.position).addScaledVector(sunDir, 400).project(camera);
      air.sunP.set(Math.max(-0.15, Math.min(1.15, tmp.x * 0.5 + 0.5)), Math.max(-0.1, Math.min(1.1, tmp.y * 0.5 + 0.5)));
      air.sunC.copy(c1);
      const spot = t > 146 ? tmp.set(ISLE[0], 24, -ISLE[1] + 5) : tmp.set(RUIN[0], h(RUIN[0], RUIN[1]) + 5, -RUIN[1]);
      spot.project(camera);
      const on = spot.z < 1 && Math.abs(spot.x) < 1.4 && Math.abs(spot.y) < 1.4 ? 1 : 0;
      air.lampP.set(spot.x * 0.5 + 0.5, spot.y * 0.5 + 0.5);
      const front = tmp.copy(sunDir).dot(ray.set(0, 0, -1).applyQuaternion(camera.quaternion)) > 0 ? 1 : 0;
      air.set({ sunI: tone(t, 'rays') * front, lampI: 0.7 * on });
      thin(1);
      air.ao(1.7, 45, 120, 1);
      air.render(scene, camera);
      first = false;
    },
  };
}
