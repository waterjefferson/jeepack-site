// The island: a quarter for each Origin, an End portal in the middle.
//   Nimbus (-x, -z)   Terragolem (+x, -z)
//   Dryad  (-x, +z)   Infernal   (+x, +z)
import { key } from './blocks.js';

const hash = (x, y, z = 0) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mix = (a, b, t) => a + (b - a) * t;
const soft = t => t * t * (3 - 2 * t);
export function noise(x, y, seed = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y), u = soft(x - x0), v = soft(y - y0);
  return mix(mix(hash(x0, y0, seed), hash(x0 + 1, y0, seed), u), mix(hash(x0, y0 + 1, seed), hash(x0 + 1, y0 + 1, seed), u), v);
}
const pick = (list, r) => list[Math.floor(r * list.length)];

export function makeIsland() {
  const cells = new Map(), tops = new Map();
  const set = (x, y, z, id) => cells.set(key(x, y, z), id);
  const get = (x, y, z) => cells.get(key(x, y, z));
  const fill = (x, y, z, id) => { if (!get(x, y, z)) set(x, y, z, id); };
  const top = (x, z) => tops.get(x + ',' + z);
  const LAVA = [10, 10], POND = [-13, 4];

  // ---- ground ----
  for (let x = -24; x <= 24; x++) for (let z = -24; z <= 24; z++) {
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    const R = 18.5 + 4.5 * noise(Math.cos(a) * 2 + 9, Math.sin(a) * 2 + 9, 3) + noise(x / 2, z / 2, 5) * 1.6 - 1;
    const e = r / R;
    if (e >= 1) continue;
    const wx = x + (noise(z / 4, 1, 7) - 0.5) * 4, wz = z + (noise(x / 4, 2, 8) - 0.5) * 4;
    const q = wx < 0 ? (wz > 0 ? 'd' : 'n') : (wz > 0 ? 'i' : 't');
    const n = noise(x / 5, z / 5, 11), rnd = hash(x, z, 1);
    const calm = Math.min(1, Math.max(0, (r - 6) / 4)) * Math.min(1, Math.min(Math.abs(wx), Math.abs(wz)) / 3.5);

    let h = 1;
    if (q === 'd') h += (n * 3.2 - 0.6) * calm;
    if (q === 'i') h += (n * 2.2 - 0.9) * calm;
    if (q === 'n') h += (Math.max(0, 11.5 - Math.hypot(x + 10.5, z + 10.5) * 1.25) + n * 2.4) * calm;
    if (q === 't') h += (Math.max(0, Math.floor((9.5 - Math.hypot(x - 10, z + 10)) / 2) * 2) + n * 1.2) * calm;
    h = Math.round(h - (e > 0.93 ? 1 : 0));
    tops.set(x + ',' + z, h);

    const deep = Math.round(-2 - (1 - e ** 1.7) * 13 * (0.7 + 0.6 * noise(x / 2.6, z / 2.6, 21)) - hash(x, z, 2) * 2);
    for (let y = deep; y <= h; y++) {
      const under = h - y, ry = hash(x, y, z);
      let id = y < -8 + n * 3 ? 'deepslate' : 'stone';
      if (ry > 0.955) id = pick(['coal_ore', 'iron_ore', 'copper_ore', 'copper_ore', 'diamond_ore'], hash(z, y, x));
      if (q === 'd') id = under === 0 ? 'grass' : under < 4 ? 'dirt' : id;
      if (q === 'i' && under < 9) id = under === 0
        ? (n > 0.52 ? 'crimson_nylium' : rnd > 0.9 ? 'magma' : rnd > 0.5 ? 'blackstone' : 'netherrack')
        : (noise(x / 3, y / 3 + z / 3, 4) > 0.62 ? 'blackstone' : ry > 0.975 ? 'magma' : 'netherrack');
      if (q === 'n' && under < 10) id = under < 2 ? 'snow' : noise((x + z) / 3, y / 2, 6) > 0.55 ? 'packed_ice' : ry > 0.94 ? 'blue_ice' : 'calcite';
      if (q === 't' && under < 11) id = under === 0 && h < 4 ? (rnd > 0.35 ? 'red_sand' : 'packed_mud')
        : ['terracotta', 'orange_terracotta', 'packed_mud', 'terracotta', 'red_terracotta', 'brown_terracotta', 'orange_terracotta', 'white_terracotta'][(y + 40) % 8];
      if (r < 6.6 && y <= 1 && y > -1) id = rnd > 0.7 ? 'mossy_stone_bricks' : rnd > 0.55 ? 'end_stone_bricks' : 'stone_bricks';
      set(x, y, z, id);
    }
    if (r < 6.6) tops.set(x + ',' + z, 1);
  }

  // ---- portal in the middle: steps and four short posts ----
  for (const [x, z] of [[-5, -5], [4, -5], [-5, 4], [4, 4]]) {
    for (let y = 2; y < 5; y++) set(x, y, z, y === 4 ? 'end_stone_bricks' : 'stone_bricks');
    set(x, 5, z, 'glowstone');
  }

  // ---- Dryad: one very big oak, a few small ones, a pond ----
  const blob = (cx, cy, cz, r, leaf, squash = 0.8) => {
    for (let x = -Math.ceil(r); x <= r; x++) for (let y = -Math.ceil(r); y <= r; y++) for (let z = -Math.ceil(r); z <= r; z++) {
      if (x * x + (y / squash) ** 2 + z * z > r * r * (0.78 + 0.4 * hash(cx + x, cy + y, cz + z))) continue;
      const p = hash(x + cx * 7, y, z + cz * 3);
      fill(cx + x, cy + y, cz + z, leaf === 'oak_leaves' && p > 0.93 ? 'flowering_azalea_leaves' : leaf === 'oak_leaves' && p > 0.8 ? 'azalea_leaves' : leaf);
    }
  };
  const bx = -9, bz = 12, by = top(bx, bz) ?? 1;
  for (let y = by - 1; y < by + 12; y++) for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(bx + x, y, bz + z, 'oak_log');
  for (const [x, z] of [[-1, 0], [2, 1], [0, 2], [1, -1]]) for (let y = by - 1; y < by + 3 - Math.abs(x); y++) set(bx + x, y, bz + z, 'oak_log');
  blob(bx, by + 13, bz, 5.2, 'oak_leaves');
  blob(bx - 4, by + 10, bz + 1, 3.4, 'oak_leaves');
  blob(bx + 5, by + 10, bz + 2, 3.3, 'oak_leaves');
  blob(bx + 1, by + 10, bz - 4, 3.2, 'oak_leaves');
  set(bx + 4, by + 7, bz + 2, 'glowstone'); set(bx - 4, by + 7, bz + 1, 'glowstone');
  for (const [x, z, h] of [[-17, 9, 4], [-4, 17, 4], [-16, 0, 3]]) {
    const y = top(x, z);
    if (y === undefined) continue;
    for (let i = 1; i <= h; i++) set(x, y + i, z, 'oak_log');
    blob(x, y + h + 1, z, 2.3, 'azalea_leaves');
  }
  const pond = [];
  for (let x = POND[0] - 4; x < POND[0] + 4; x++) for (let z = POND[1] - 3; z < POND[1] + 4; z++) {
    if (Math.hypot(x - POND[0], (z - POND[1]) * 1.25) > 3.3 || top(x, z) === undefined) continue;
    for (let y = 1; y < 8; y++) cells.delete(key(x, y, z));
    set(x, 0, z, 'moss_block'); set(x, 1, z, 'water');
    tops.set(x + ',' + z, -99); pond.push([x, 1, z]);
  }

  // ---- Infernal: lava lake, basalt columns, a crimson giant ----
  const lava = [];
  const pour = (x, z) => {
    const t = top(x, z);
    if (t === undefined || t < -50 || Math.hypot(x, z) < 7.5) return;
    for (let y = 1; y < 9; y++) cells.delete(key(x, y, z));
    set(x, 0, z, 'magma'); set(x, 1, z, 'lava');
    tops.set(x + ',' + z, -99); lava.push([x, 1, z]);
  };
  for (let x = 4; x < 17; x++) for (let z = 4; z < 17; z++) if (Math.hypot(x - LAVA[0], z - LAVA[1]) + noise(x / 2, z / 2, 9) * 1.6 < 4.4) pour(x, z);
  for (let i = 0; i < 14; i++) for (const o of [0, 1]) pour(LAVA[0] + Math.round(i * 0.72) + o, LAVA[1] + Math.round(i * 0.72));
  for (const [x, z, h] of [[4, 16, 8], [5, 16, 5], [4, 17, 6], [6, 17, 3], [3, 15, 3], [5, 15, 2], [16, 5, 5], [17, 5, 3], [16, 4, 7], [17, 4, 4], [7, 15, 2]]) {
    const t = top(x, z);
    if (t === undefined || t < -50) continue;
    for (let y = t; y <= t + h; y++) set(x, y, z, 'basalt');
  }
  const cx = 14, cz = 3, cy = Math.max(1, top(cx, cz) ?? 1);
  for (let i = 1; i < 9; i++) set(cx, cy + i, cz, 'crimson_stem');
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) for (let y = 0; y < 4; y++) {
    const r = Math.hypot(x, z), rim = y === 0 ? (r > 2.3 && r < 3.7) : r < 3.9 - y * 0.95;
    if (rim) fill(cx + x, cy + 7 + y, cz + z, hash(x, y, z) > 0.9 ? 'shroomlight' : 'nether_wart_block');
  }
  set(cx + 1, cy + 7, cz + 1, 'shroomlight'); set(cx - 1, cy + 7, cz, 'shroomlight');

  // ---- Nimbus: ice spikes and two spruces ----
  for (const [x, z, h, w] of [[-10, -10, 9, 2.4], [-7, -13, 6, 1.6], [-14, -9, 7, 1.7], [-13, -14, 5, 1.5], [-6, -8, 4, 1.1]]) {
    const t = top(x, z);
    if (t === undefined) continue;
    for (let y = -2; y <= h; y++) {
      const r = w * (1 - Math.max(0, y) / (h + 1));
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i, j) <= r) set(x + i, t + y, z + j, hash(x + i, y, z + j) > 0.6 ? 'blue_ice' : 'packed_ice');
    }
  }
  for (const [x, z, h] of [[-18, -5, 8], [-4, -17, 7], [-15, -4, 5]]) {
    const t = top(x, z);
    if (t === undefined) continue;
    for (let y = 1; y < h; y++) set(x, t + y, z, 'spruce_log');
    for (let y = 2; y <= h + 1; y++) {
      const r = y > h - 1 ? 0.5 : (y % 2 ? 1.1 : 2.3) * (1 - y / (h * 2.2));
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (Math.abs(i) + Math.abs(j) <= r + 0.6) fill(x + i, t + y, z + j, 'spruce_leaves');
    }
    set(x, t + h + 2, z, 'snow');
  }

  // ---- Terragolem: a mud brick tower with a copper roof ----
  const tx = 10, tz = -10, ty = (top(tx, tz) ?? 8) + 1;
  for (let y = -2; y < 10; y++) for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    const m = Math.max(Math.abs(x), Math.abs(z)), corner = Math.abs(x) === 3 && Math.abs(z) === 3;
    if (m < 3) { cells.delete(key(tx + x, ty + y, tz + z)); if (y < 0) set(tx + x, ty + y, tz + z, 'mud_bricks'); continue; }
    const window = (y === 2 || y === 3 || y === 7) && (Math.abs(x) === 1 || Math.abs(z) === 1) && !corner;
    set(tx + x, ty + y, tz + z, window ? 'glowstone' : corner ? 'copper_block' : y === 5 ? 'cut_copper' : hash(x, y, z) > 0.8 ? 'packed_mud' : 'mud_bricks');
  }
  for (let i = 0; i < 5; i++) for (let x = -4 + i; x <= 4 - i; x++) for (let z = -4 + i; z <= 4 - i; z++) set(tx + x, ty + 10 + i, tz + z, hash(x, i, z) > 0.75 ? 'oxidized_cut_copper' : 'cut_copper');
  for (const [x, z] of [[17, -5], [6, -17], [16, -13]]) {
    const t = top(x, z);
    if (t === undefined) continue;
    for (let y = 1; y < 4; y++) set(x, t + y, z, y === 3 ? 'copper_block' : 'coal_block');
    if (x === 17) set(x, t + 4, z, 'glowstone');
  }

  // ---- plants ----
  for (const [k, h] of tops) {
    if (h < -50) continue;
    const [x, z] = k.split(',').map(Number), on = get(x, h, z), p = hash(x, z, 33);
    if (get(x, h + 1, z)) continue;
    if (on === 'grass' && p > 0.42) set(x, h + 1, z, p > 0.95 ? 'poppy' : p > 0.91 ? 'oxeye_daisy' : p > 0.87 ? 'dandelion' : p > 0.83 ? 'azure_bluet' : p > 0.74 ? 'fern' : 'short_grass');
    if (on === 'crimson_nylium' && p > 0.6) set(x, h + 1, z, p > 0.9 ? 'crimson_fungus' : 'crimson_roots');
    if (on === 'red_sand' && p > 0.88) set(x, h + 1, z, 'dead_bush');
  }

  return { cells, lava, pond, mill: [tx + 3.6, ty + 6.5, tz + 0.5] };
}

// Small far away islands, so the sky has some depth.
export function makeRock(seed, size, kind) {
  const cells = new Map();
  const R = Math.ceil(size) + 1;
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const e = Math.hypot(x, z) / (size * (0.75 + 0.5 * noise(x / 3 + seed, z / 3, seed)));
    if (e >= 1) continue;
    const h = Math.round(noise(x / 3, z / 3, seed + 1) * 2);
    const deep = Math.round(-(1 - e ** 1.5) * size * 1.5 * (0.6 + 0.7 * noise(x / 2, z / 2, seed + 2))) - 1;
    for (let y = deep; y <= h; y++) cells.set(key(x, y, z), kind === 'end' ? 'end_stone' : y === h ? 'grass' : y > h - 3 ? 'dirt' : 'stone');
  }
  const trunk = kind === 'end' ? 'obsidian' : 'oak_log';
  const tall = Math.round(size * 0.9);
  for (let y = 0; y < tall; y++) cells.set(key(0, y, 0), trunk);
  const r = size * 0.5;
  if (kind !== 'end') for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++)
    if (x * x + y * y * 1.6 + z * z < r * r && !cells.has(key(x, tall + y, z))) cells.set(key(x, tall + y, z), 'oak_leaves');
  return cells;
}
