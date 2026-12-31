// Small live 3D pictures inside the page. All of them share one renderer: a scene is drawn there and copied to its
// own canvas, and only the ones on screen are drawn at all.
import * as THREE from '../vendor/three.module.min.js';
import { BITS } from './bits.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
export const rnd = (x, y = 0, s = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 11, 1597334677); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let strip;
export async function loadBits() {
  if (strip) return;
  const img = new Image(); img.src = 'assets/tex/bits.png'; await img.decode(); strip = img;
}
export async function picture(src) { const i = new Image(); i.src = src; await i.decode(); return i; }

const tiles = {};
export function tileCanvas(name) {
  const c = document.createElement('canvas'), i = BITS.indexOf(name); c.width = c.height = 16;
  if (i < 0) throw new Error('No picture of ' + name);
  c.getContext('2d').drawImage(strip, 0, i * 16, 16, 16, 0, 0, 16, 16);
  return c;
}
export function sharp(source) {
  const t = new THREE.CanvasTexture(source);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export const tile = name => tiles[name] ??= sharp(tileCanvas(name));

const GLOW = { shroomlight: 1.1, glowstone: 1.2, magma: 0.9, soul_lantern: 1.5, crying_obsidian: 0.5 };
export function matter(name, more = {}) {
  const m = new THREE.MeshLambertMaterial({ map: tile(name), ...more });
  if (GLOW[name]) { m.emissive.set('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = GLOW[name]; }
  return m;
}
export const cutout = (name, more) => matter(name, { alphaTest: 0.5, side: THREE.DoubleSide, ...more });

// Many blocks of one kind in one go. list: [x, y, z, name]
export function blocks(list) {
  const g = new THREE.Group(), kinds = {}, box = new THREE.BoxGeometry(1, 1, 1), m = new THREE.Matrix4();
  for (const b of list) (kinds[b[3]] ??= []).push(b);
  for (const [name, all] of Object.entries(kinds)) {
    const mats = name === 'grass_block_top' ? ['grass_block_side', 'grass_block_side', name, 'dirt', 'grass_block_side', 'grass_block_side'].map(n => matter(n)) : name === 'farmland_moist' ? ['dirt', 'dirt', name, 'dirt', 'dirt', 'dirt'].map(n => matter(n)) : matter(name);
    const i = new THREE.InstancedMesh(box, mats, all.length), c = new THREE.Color();
    all.forEach((b, k) => { i.setMatrixAt(k, m.makeTranslation(b[0], b[1], b[2])); i.setColorAt(k, c.setScalar((b[4] ?? 1) * (0.9 + rnd(b[0] * 7, b[1] * 5, b[2]) * 0.14))); });
    i.castShadow = i.receiveShadow = true; g.add(i);
  }
  return g;
}

// A flat picture with the thickness of one pixel, like an item in the hand.
export function item(name) {
  const d = tileCanvas(name).getContext('2d').getImageData(0, 0, 16, 16).data, px = [], m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < 256; i++) if (d[i * 4 + 3] > 99) px.push(i);
  const g = new THREE.InstancedMesh(new THREE.BoxGeometry(1 / 16, 1 / 16, 1 / 16), new THREE.MeshLambertMaterial(), px.length);
  px.forEach((p, k) => { g.setMatrixAt(k, m.makeTranslation((p % 16 - 7.5) / 16, (7.5 - (p >> 4)) / 16, 0)); g.setColorAt(k, c.setRGB(d[p * 4] / 255, d[p * 4 + 1] / 255, d[p * 4 + 2] / 255, THREE.SRGBColorSpace)); });
  g.castShadow = true;
  return g;
}

// Bits that fly off a block and fall.
export function chips(scene, name, n = 60, size = 0.09) {
  const geo = new THREE.BoxGeometry(size, size, size), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25 + 0.3, uv.getY(i) * 0.25 + 0.4);
  const mesh = new THREE.InstancedMesh(geo, matter(name, { alphaTest: 0.1 }), n), all = [...Array(n)].map(() => ({ p: V(0, -99, 0), v: V(), life: 0, r: 0 })), o = new THREE.Object3D();
  let next = 0;
  mesh.frustumCulled = false; mesh.castShadow = true; scene.add(mesh);
  return {
    burst(x, y, z, count, speed = 2, spread = 0.4, up = 1.5) {
      while (count--) { const b = all[next = (next + 1) % n], q = () => Math.random() - 0.5; b.p.set(x + q() * spread * 2, y + q() * spread * 2, z + q() * spread * 2); b.v.set(q() * speed, q() * speed + up, q() * speed + speed * 0.4); b.life = 0.5 + Math.random() * 0.6; b.r = Math.random() * 6; }
    },
    tick(dt, floor = -99) {
      all.forEach((b, i) => {
        if (b.life > 0) { b.life -= dt; b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < floor) { b.p.y = floor; b.v.multiplyScalar(0.3); b.v.y = 0; } }
        o.position.copy(b.p); o.rotation.set(b.r, b.r * 2, 0); o.scale.setScalar(b.life > 0 ? Math.min(1, b.life * 5) : 0.0001); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function sun(scene, colour, power, at, size, map = 1024) {
  const l = new THREE.DirectionalLight(colour, power); l.position.set(...at); l.castShadow = true; l.shadow.mapSize.set(map, map);
  Object.assign(l.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.1, far: size * 8 }); l.shadow.bias = -0.0008; l.shadow.normalBias = 0.02; l.shadow.radius = 3;
  scene.add(l, l.target);
  return l;
}

// ---- the shared renderer ----
let gl, bw = 0, bh = 0, dead = false;
const shows = [];
function renderer() {
  if (gl) return gl;
  gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15;
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.setClearColor(0, 0); gl.autoClear = false;
  return gl;
}

// make() gives back { scene, camera, size(w, h), tick(dt, t, mouse), over(ctx, w, h, t), still }. Without a scene it only draws with over().
// plain() is the version for browsers without WebGL; without one the picture set in the style sheet stays.
export function show(canvas, make, flat = false, plain) {
  const s = { canvas, make, flat, plain, on: false, w: 0, h: 0, t: 0, mouse: { x: 0, y: 0, on: false, down: false } };
  shows.push(s);
  new IntersectionObserver(l => { s.on = l.at(-1).isIntersecting; if (s.on) start(s); }, { rootMargin: '120px' }).observe(canvas);
  const at = e => { const r = canvas.getBoundingClientRect(); s.mouse.x = (e.clientX - r.left) / r.width; s.mouse.y = (e.clientY - r.top) / r.height; };
  const area = canvas.closest('[data-touch]') || canvas;
  area.addEventListener('pointermove', e => { at(e); s.mouse.on = e.pointerType === 'mouse' || s.mouse.down; });
  area.addEventListener('pointerdown', e => { at(e); s.mouse.on = s.mouse.down = true; });
  for (const n of ['pointerup', 'pointercancel']) area.addEventListener(n, e => { s.mouse.down = false; if (e.pointerType !== 'mouse') s.mouse.on = false; });
  area.addEventListener('click', () => { s.mouse.click = true; });
  area.addEventListener('pointerleave', () => { s.mouse.on = s.mouse.down = false; });
  return s;
}
async function start(s) {
  if (s.view || s.busy) return;
  s.busy = true;
  try {
    await loadBits();
    if (!s.flat && !gl && !dead) try { renderer(); } catch { dead = true; }
    const make = s.flat || !dead ? s.make : s.plain;
    if (!make) return;
    s.ctx = s.canvas.getContext('2d'); if (s.ctx) s.view = await make(s);
  } catch (e) { console.warn('One of the small pictures could not start.', e); }
}
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  if (document.hidden) return;
  for (const s of shows) if (s.on && s.view) {
    const ratio = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(s.canvas.clientWidth * ratio), h = Math.round(s.canvas.clientHeight * ratio);
    if (!w || !h) continue;
    const fresh = w !== s.w || h !== s.h;
    if (fresh) { s.w = s.canvas.width = w; s.h = s.canvas.height = h; s.view.size?.(w / ratio, h / ratio); }
    if (calm && s.drawn && !fresh) continue;
    s.t += dt;
    if (calm) { for (let i = 0; i < (s.view.still ?? 4) * 30; i++) s.view.tick?.(1 / 30, i / 30, { on: false }); s.t = s.view.still ?? 4; }
    else s.view.tick?.(dt, s.t, s.mouse);
    s.drawn = true; s.mouse.click = false;
    s.ctx.clearRect(0, 0, w, h);
    if (s.view.scene) {
      if (w > bw || h > bh) { bw = Math.max(bw, w); bh = Math.max(bh, h); gl.setSize(bw, bh, false); }
      gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h); gl.setScissorTest(true); gl.clear();
      gl.render(s.view.scene, s.view.camera);
      s.ctx.drawImage(gl.domElement, 0, bh - h, w, h, 0, 0, w, h);
    }
    if (s.view.over) { s.ctx.save(); s.ctx.scale(ratio, ratio); s.view.over(s.ctx, w / ratio, h / ratio, s.t); s.ctx.restore(); }
    s.canvas.classList.add('ready');
  }
}
requestAnimationFrame(frame);
