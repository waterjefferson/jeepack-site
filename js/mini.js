// Small live pictures inside the page. Only the ones on screen are drawn.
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
// The given tiles as one stack of layers, so a whole wall of different blocks can be drawn in one go.
export function tileStack(names) {
  const data = new Uint8Array(names.length * 1024);
  names.forEach((n, i) => data.set(tileCanvas(n).getContext('2d').getImageData(0, 0, 16, 16).data, i * 1024));
  const t = new THREE.DataArrayTexture(data, 16, 16, names.length);
  return Object.assign(t, { format: THREE.RGBAFormat, colorSpace: THREE.SRGBColorSpace, magFilter: THREE.NearestFilter, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, generateMipmaps: true, needsUpdate: true });
}

const shows = [];
function renderer(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15;
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  gl.setClearColor(0, 0);
  return gl;
}

// make() gives back { scene, camera, size(w, h), tick(dt, t, mouse), over(ctx, w, h, t), still }. Without a scene it only draws with over().
// plain() is the version for browsers without WebGL; without one the picture set in the style sheet stays.
export function show(canvas, make, flat = false, plain) {
  const s = { canvas, make, flat, plain, on: false, w: 0, h: 0, t: 0, mouse: { x: 0, y: 0, on: false, down: false } };
  shows.push(s);
  // Get it ready well before it is on screen, but only draw it while it is.
  new IntersectionObserver((l, o) => { if (l.at(-1).isIntersecting) { o.disconnect(); start(s); } }, { rootMargin: '1200px' }).observe(canvas);
  new IntersectionObserver(l => { s.on = l.at(-1).isIntersecting; }, { rootMargin: '40px' }).observe(canvas);
  new ResizeObserver(l => { const r = l.at(-1).contentRect; s.cw = r.width; s.ch = r.height; }).observe(canvas);
  s.ready = () => start(s);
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
    let make = s.make;
    if (!s.flat) try { s.gl = renderer(s.canvas); } catch { make = s.plain; }
    if (!make) return;
    if (!s.gl) s.ctx = s.canvas.getContext('2d');
    const view = await make(s);
    if (s.gl) { fit(s, view); await s.gl.compileAsync(view.scene, view.camera).catch(() => {}); s.first = true; }
    s.view = view;
  } catch (e) { console.warn('One of the small pictures could not start.', e); }
}
function fit(s, view) {
  const ratio = Math.min(devicePixelRatio || 1, 1.5), w = Math.round((s.cw ?? s.canvas.clientWidth) * ratio), h = Math.round((s.ch ?? s.canvas.clientHeight) * ratio);
  if (!w || !h) return 0;
  if (w !== s.w || h !== s.h) {
    s.w = w; s.h = h; s.drawn = false;
    if (s.gl) s.gl.setSize(w, h, false); else { s.canvas.width = w; s.canvas.height = h; }
    view.size?.(w / ratio, h / ratio);
  }
  return ratio;
}
let last = 0, turn = 0, late = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  if (document.hidden) return;
  // These move slowly. On a phone every second frame is enough, which leaves room for the scrolling.
  late += raw;
  if (innerWidth < 820 && ++turn % 2) return;
  const dt = Math.min(0.05, late); late = 0;
  for (const s of shows) if (s.view && (s.on || s.first)) {
    const ratio = fit(s, s.view), { w, h } = s;
    if (!ratio || calm && s.drawn) continue;
    // The first time is only to get it to the graphics card, so the clock waits until it is seen.
    if (s.first && !s.on) s.view.tick?.(0, 0, { on: false });
    else if (calm) { for (let i = 0; i < (s.view.still ?? 4) * 30; i++) s.view.tick?.(1 / 30, i / 30, { on: false }); s.t = s.view.still ?? 4; s.drawn = true; }
    else { s.t += dt; s.view.tick?.(dt, s.t, s.mouse); }
    s.first = false; s.mouse.click = false;
    if (s.gl) { s.count = (s.count ?? -1) + 1; if (calm || s.count % 2 === 0) s.gl.shadowMap.needsUpdate = true; s.gl.render(s.view.scene, s.view.camera); }
    else { s.ctx.clearRect(0, 0, w, h); s.ctx.save(); s.ctx.scale(ratio, ratio); s.view.over(s.ctx, w / ratio, h / ratio, s.t); s.ctx.restore(); }
    s.canvas.classList.add('ready');
  }
}
requestAnimationFrame(frame);
