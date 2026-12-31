// Turns a map of blocks into meshes, lit the way Minecraft does it:
// dark corners where blocks meet, and soft light spreading from lava and lamps.
import * as THREE from '../vendor/three.module.min.js';
import { TILES } from './tiles.js';

export const key = (x, y, z) => ((x + 64) * 128 + (y + 64)) * 128 + (z + 64);
export const unkey = k => [Math.floor(k / 16384) - 64, (Math.floor(k / 128) % 128) - 64, (k % 128) - 64];

const GRASS = 0x86c25a, LEAF = 0x6fae3e, SPRUCE = 0x5f9468;
const FIRE = [1.25, 0.55, 0.18], LAMP = [1.2, 0.8, 0.42];

const cube = (side, top = side, bottom = side, more = {}) => ({ side, top, bottom, ...more });
const plant = (tex, tint) => ({ cross: tex, tint });
const log = n => cube(n, n + '_top', n + '_top');

export const BLOCKS = {
  grass: cube('grass_block_side', 'grass_block_top', 'dirt', { tintTop: GRASS }),
  snowy: cube('grass_block_snow', 'snow', 'dirt'),
  oak_log: log('oak_log'), spruce_log: log('spruce_log'), crimson_stem: log('crimson_stem'),
  basalt: cube('basalt_side', 'basalt_top', 'basalt_top'),
  blackstone: cube('blackstone', 'blackstone_top', 'blackstone_top'),
  crimson_nylium: cube('crimson_nylium_side', 'crimson_nylium', 'netherrack'),
  oak_leaves: cube('oak_leaves', undefined, undefined, { tint: LEAF, leaf: true }),
  spruce_leaves: cube('spruce_leaves', undefined, undefined, { tint: SPRUCE, leaf: true }),
  azalea_leaves: cube('azalea_leaves', undefined, undefined, { leaf: true }),
  flowering_azalea_leaves: cube('flowering_azalea_leaves', undefined, undefined, { leaf: true }),
  shroomlight: cube('shroomlight', undefined, undefined, { light: LAMP }),
  glowstone: cube('glowstone', undefined, undefined, { light: LAMP }),
  magma: cube('magma', undefined, undefined, { light: FIRE, dim: 0.5 }),
  lava: { liquid: true, light: FIRE },
  water: { liquid: true },
  short_grass: plant('short_grass', GRASS), fern: plant('fern', GRASS),
  poppy: plant('poppy'), dandelion: plant('dandelion'), oxeye_daisy: plant('oxeye_daisy'), azure_bluet: plant('azure_bluet'),
  crimson_roots: plant('crimson_roots'), crimson_fungus: plant('crimson_fungus'),
  dead_bush: plant('dead_bush'), amethyst_cluster: plant('amethyst_cluster'),
};
const def = id => BLOCKS[id] || (BLOCKS[id] = cube(id));
const opaque = id => { if (!id) return false; const d = def(id); return !d.cross && !d.liquid && !d.leaf; };
const shades = id => { if (!id) return false; const d = def(id); return !d.cross && !d.liquid; };

// ---- pictures and materials ----
const tiles = {}, materials = {};
export async function loadTiles(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  TILES.forEach((name, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, (i % 16) * 16, Math.floor(i / 16) * 16, 16, 16, 0, 0, 16, 16);
    tiles[name] = c;
  });
}
export function tileTexture(name, repeat = false) {
  const t = new THREE.CanvasTexture(tiles[name]);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// One material for all full blocks and one for everything with holes in it. All pictures are layers of one stack and
// every corner knows its layer, so a whole island is one or two things to draw instead of dozens.
let stack;
function pictures() {
  if (stack) return stack;
  const data = new Uint8Array(TILES.length * 1024);
  TILES.forEach((n, i) => data.set(tiles[n].getContext('2d').getImageData(0, 0, 16, 16).data, i * 1024));
  const t = new THREE.DataArrayTexture(data, 16, 16, TILES.length);
  Object.assign(t, { format: THREE.RGBAFormat, colorSpace: THREE.SRGBColorSpace, magFilter: THREE.NearestFilter, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, generateMipmaps: true, needsUpdate: true });
  return (stack = { value: t });
}
const layered = (m, id) => {
  m.onBeforeCompile = s => {
    s.uniforms.stack = pictures();
    s.vertexShader = 'attribute vec3 aL; attribute float pic; varying vec3 vL, vPic;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = aL; vPic = vec3(uv.x, 1. - uv.y, pic);');
    s.fragmentShader = 'precision highp sampler2DArray; uniform sampler2DArray stack; varying vec3 vL, vPic;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture(stack, vec3(vPic.xy, floor(vPic.z + .5)));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vL * mix(1.15, 3.2, smoothstep(.95, 1.1, min(vL.r, min(vL.g, vL.b))));');
  };
  m.customProgramCacheKey = () => id;
  return m;
};
function material(cut) {
  return materials[cut ? 'cut' : 'full'] ??= layered(new THREE.MeshLambertMaterial({ vertexColors: true, alphaTest: cut ? 0.35 : 0, side: cut ? THREE.DoubleSide : THREE.FrontSide }), 'blocks');
}
const cutShadow = () => materials.shadow ??= layered(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.35, side: THREE.DoubleSide }), 'blockshadow');

// ---- light spreading from lava and lamps ----
function spreadLight(cells) {
  const light = new Map(), RANGE = 9;
  for (const [k, id] of cells) {
    const L = def(id).light;
    if (!L) continue;
    const tag = L === FIRE ? 0 : 1;
    let edge = [k];
    const put = (q, v) => {
      let a = light.get(q);
      if (!a) light.set(q, (a = [0, 0]));
      if (a[tag] >= v) return false;
      a[tag] = v;
      return true;
    };
    put(k, RANGE);
    for (let v = RANGE - 1; v > 0 && edge.length; v--) {
      const next = [];
      for (const q of edge) for (const d of [16384, -16384, 128, -128, 1, -1]) {
        const n = q + d;
        if (!opaque(cells.get(n)) && put(n, v)) next.push(n);
      }
      edge = next;
    }
  }
  return k => {
    const a = light.get(k);
    if (!a) return [0, 0, 0];
    const f = (a[0] / RANGE) ** 2 * 1.15, l = (a[1] / RANGE) ** 2 * 1.1;
    return [0, 1, 2].map(i => Math.max(f * FIRE[i], l * LAMP[i]));
  };
}

const FACES = [
  { n: [1, 0, 0], o: [1, 0, 1], u: [0, 0, -1], v: [0, 1, 0], t: 'side' },
  { n: [-1, 0, 0], o: [0, 0, 0], u: [0, 0, 1], v: [0, 1, 0], t: 'side' },
  { n: [0, 0, 1], o: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], t: 'side' },
  { n: [0, 0, -1], o: [1, 0, 0], u: [-1, 0, 0], v: [0, 1, 0], t: 'side' },
  { n: [0, 1, 0], o: [0, 1, 1], u: [1, 0, 0], v: [0, 0, -1], t: 'top' },
  { n: [0, -1, 0], o: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], t: 'bottom' },
];
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
const AO = [0.42, 0.62, 0.82, 1];
const c = new THREE.Color();

export function buildBlocks(cells, options) {
  const work = building(cells, options);
  for (;;) { const s = work.next(); if (s.done) return s.value; }
}
// The same, but the page gets a turn every few thousandths of a second.
export async function buildInTurns(cells, options, breathe) {
  const work = building(cells, options);
  for (let t = performance.now(); ;) {
    const s = work.next(); if (s.done) return s.value;
    if (performance.now() - t > 7) { await breathe(); t = performance.now(); }
  }
}
function* building(cells, { lit = false, shadow = false } = {}) {
  const at = lit ? spreadLight(cells) : () => [0, 0, 0];
  const parts = {};
  const part = (tex, cut) => { const b = (parts[cut ? 'cut' : 'full'] ||= { cut, pic: 0, t: [], p: [], n: [], uv: [], col: [], l: [], i: [] }); b.pic = TILES.indexOf(tex); return b; };

  let count = 0;
  yield;
  for (const [k, id] of cells) {
    if (!(++count & 127)) yield;
    const d = def(id);
    if (d.liquid) continue;
    const [x, y, z] = unkey(k);

    if (d.cross) {
      const b = part(d.cross, true), L = at(k);
      c.set(d.tint ?? 0xffffff);
      for (const [x0, z0, x1, z1] of [[0.1, 0.1, 0.9, 0.9], [0.1, 0.9, 0.9, 0.1]]) {
        const s = b.p.length / 3;
        b.p.push(x + x0, y, z + z0, x + x1, y, z + z1, x + x1, y + 1, z + z1, x + x0, y + 1, z + z0);
        b.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        for (let q = 0; q < 4; q++) { b.t.push(b.pic); b.n.push(0, 1, 0); b.col.push(c.r, c.g, c.b); b.l.push(...L); }
        b.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
      }
      continue;
    }

    for (const f of FACES) {
      const ox = x + f.n[0], oy = y + f.n[1], oz = z + f.n[2];
      const near = cells.get(key(ox, oy, oz));
      if (opaque(near) || (d.leaf && near === id)) continue;
      const b = part(d[f.t] ?? d.side, d.leaf);
      c.set((f.t === 'top' && d.tintTop) || d.tint || 0xffffff);
      const s = b.p.length / 3, ao = [];
      for (const [cu, cv] of CORNERS) {
        b.p.push(x + f.o[0] + cu * f.u[0] + cv * f.v[0], y + f.o[1] + cu * f.u[1] + cv * f.v[1], z + f.o[2] + cu * f.u[2] + cv * f.v[2]);
        b.t.push(b.pic); b.n.push(...f.n);
        b.uv.push(cu, cv);
        const su = cu * 2 - 1, sv = cv * 2 - 1;
        const k1 = key(ox + su * f.u[0], oy + su * f.u[1], oz + su * f.u[2]);
        const k2 = key(ox + sv * f.v[0], oy + sv * f.v[1], oz + sv * f.v[2]);
        const k3 = k1 + k2 - key(ox, oy, oz);
        const a1 = shades(cells.get(k1)), a2 = shades(cells.get(k2)), a3 = shades(cells.get(k3));
        const a = AO[a1 && a2 ? 0 : 3 - a1 - a2 - a3];
        ao.push(a);
        b.col.push(c.r * a, c.g * a, c.b * a);
        if (d.light) { const m = d.dim ?? 1.12; b.l.push(m, m, m); }
        else if (lit) {
          const q = [at(key(ox, oy, oz)), at(k1), at(k2), at(k3)];
          for (let i = 0; i < 3; i++) b.l.push((q[0][i] + q[1][i] + q[2][i] + q[3][i]) / 4);
        } else b.l.push(0, 0, 0);
      }
      if (ao[0] + ao[2] > ao[1] + ao[3]) b.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
      else b.i.push(s + 1, s + 2, s + 3, s + 1, s + 3, s);
    }
  }

  const group = new THREE.Group();
  for (const b of Object.values(parts)) {
    yield;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.setAttribute('aL', new THREE.Float32BufferAttribute(b.l, 3));
    g.setAttribute('pic', new THREE.Float32BufferAttribute(b.t, 1));
    g.setIndex(b.i);
    const m = new THREE.Mesh(g, material(b.cut));
    if (b.cut) m.customDepthMaterial = cutShadow();
    m.castShadow = m.receiveShadow = shadow;
    group.add(m);
  }
  return group;
}

// One box with its own picture per side, for things that are not full blocks.
export function box(w, h, d, side, top = side, bottom = side) {
  const g = new THREE.BoxGeometry(w, h, d);
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  // Sides lower than a block show the lower part of the picture, not a squashed one.
  const uv = g.attributes.uv;
  for (let i = 0; i < 24; i++) if (i < 8 || i > 15) uv.setY(i, uv.getY(i) * Math.min(1, h));
  const pics = [side, side, top, bottom, side, side].map(p => TILES.indexOf(p));
  g.setAttribute('pic', new THREE.Float32BufferAttribute(Float32Array.from({ length: n }, (_, i) => pics[i >> 2]), 1));
  g.clearGroups();
  return new THREE.Mesh(g, material(false));
}
