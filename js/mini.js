// Small live 3D pictures inside the page. All of them share one renderer: a scene is drawn there and copied to its
// own canvas, and only the ones on screen are drawn at all.
import * as THREE from '../vendor/three.module.min.js';
import { BITS } from './bits.js';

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
