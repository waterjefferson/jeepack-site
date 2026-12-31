// The live pictures under "Things we made for it", each one shown the way it works in the game.
import { clamp, ease, picture, rnd, show } from './mini.js';

const FONT = '"Jeepack Small Caps", monospace';

// ---- boss ghosts: the box at the edge of the screen, who is down and for how long ----
async function ghosts() {
  const [frame, ...faces] = await Promise.all(['box', 'steve', 'alex'].map(n => picture(`assets/tex/${n}.png`))), LOOP = 24;
  // Name, when they fall.
  const down = [['Steve', 0.6], ['Alex', 5.4]];
  return {
    still: 9,
    over(c, w, h, time) {
      const t = time % LOOP, k = Math.max(2, Math.min(5, Math.floor(w * 0.9 / 104))), bw = 104 * k, bh = 26 * k, e = 4, gap = 6 * k, top = Math.round((h - bh * 2 - gap) / 2);
      c.imageSmoothingEnabled = false; c.textBaseline = 'middle'; c.font = `${8 * k}px ${FONT}`;
      down.forEach(([name, at], i) => {
        const a = Math.min(ease((t - at) / 0.35), 1 - ease((t - 22.6 - i * 0.15) / 0.35)); if (a <= 0) return;
        const x = Math.round((w - bw) / 2 + (1 - a) * bw * 0.35), y = top + i * (bh + gap), skin = faces[i]; c.globalAlpha = a;
        for (const [sx, sw, dx, dw] of [[0, e, 0, e * k], [e, 100 - 2 * e, e * k, bw - 2 * e * k], [100 - e, e, bw - e * k, e * k]]) for (const [sy, sh, dy, dh] of [[0, e, 0, e * k], [e, 38 - 2 * e, e * k, bh - 2 * e * k], [38 - e, e, bh - e * k, e * k]]) c.drawImage(frame, sx, sy, sw, sh, x + dx, y + dy, dw, dh);
        c.drawImage(skin, 8, 8, 8, 8, x + 5 * k, y + 5 * k, 16 * k, 16 * k); c.drawImage(skin, 40, 8, 8, 8, x + 5 * k, y + 5 * k, 16 * k, 16 * k);
        c.fillStyle = '#fff'; c.fillText(name, x + 26 * k, y + 13.5 * k); c.fillStyle = '#dcebf5'; c.textAlign = 'right'; c.fillText(Math.max(1, Math.ceil(20 - (t - at))) + 's', x + bw - 6 * k, y + 13.5 * k); c.textAlign = 'left';
      });
      c.globalAlpha = 1;
    },
  };
}

// ---- stargazing: the real 30 constellations, in their real places ----
async function stargazing() {
  const [data, moon] = await Promise.all([fetch('assets/stars.json').then(r => r.json()), picture('assets/tex/moon.png')]), COLD = '#9fb2d8';
  const all = data.map(([lon, lat, size, colors, stars, lines]) => {
    // The order in which the lines light up: outwards from the first star.
    const when = stars.map(() => 99); when[0] = 0; for (let n = 0; n < stars.length; n++) for (const [a, b] of lines) { when[b] = Math.min(when[b], when[a] + 1); when[a] = Math.min(when[a], when[b] + 1); }
    const far = Math.max(...when.filter(x => x < 99), 1);
    return { lon, lat, size, a: '#' + colors[0], b: '#' + colors.at(-1), stars, lines, when: when.map(x => Math.min(x, far) / far), lit: 0, on: false };
  });
  const field = [...Array(420)].map((_, i) => [rnd(i, 1, 70) * 240 - 120, rnd(i, 2, 70) * 105 - 72, rnd(i, 3, 70) ** 3, rnd(i, 4, 70) * 6.28]);
  // The glow around a star, painted once per colour.
  const shines = {}, shine = col => shines[col] ??= (() => { const p = document.createElement('canvas'); p.width = p.height = 48; const g = p.getContext('2d'), r = g.createRadialGradient(24, 24, 0, 24, 24, 24); r.addColorStop(0, col); r.addColorStop(1, '#0000'); g.fillStyle = r; g.fillRect(0, 0, 48, 48); return p; })();
  let next = 1.2, look = 0, lookY = 0, w = 1, h = 1; const Z = () => Math.max(w / 74, h / 46);
  const place = (lon, lat, x = 0, y = 0, s = 0) => { const z = Z(); return [w / 2 + (lon - look + x * s / 2) * z, h * 0.42 - (lat - lookY + y * s / 2) * z]; };
  return {
    still: 9, size(a, b) { w = a; h = b; },
    tick(dt, t, mouse) {
      const tx = Math.sin(t * 0.045) * 58 + (mouse.on ? (mouse.x - 0.5) * 10 : 0), ty = -13 + Math.sin(t * 0.07) * 16 - (mouse.on ? (mouse.y - 0.5) * 8 : 0); look += (tx - look) * Math.min(1, dt * 2); lookY += (ty - lookY) * Math.min(1, dt * 2);
      const seen = all.filter(c => { const [x, y] = place(c.lon, c.lat); return x > w * 0.1 && x < w * 0.9 && y > h * 0.12 && y < h * 0.66; });
      if ((next -= dt) < 0) { next = 3; const dark = seen.filter(c => !c.on); if (dark.length) dark[Math.floor(Math.random() * dark.length)].on = true; if (all.filter(c => c.on).length > 17) { const old = all.find(c => c.on && !seen.includes(c)); if (old) old.on = false; } }
      if (mouse.on) for (const c of seen) { const [x, y] = place(c.lon, c.lat); if (Math.hypot(x - mouse.x * w, y - mouse.y * h) < c.size * Z() * 0.45) c.on = true; }
      for (const c of all) c.lit = clamp(c.lit + (c.on ? dt / 2.4 : -dt));
    },
    over(c, W, H, t) {
      const z = Z(), sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#05070f'); sky.addColorStop(0.62, '#0d1530'); sky.addColorStop(1, '#22284a'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
      for (const [lon, lat, big, ph] of field) { const [x, y] = place(lon, lat); if (x < 0 || x > W || y > H * 0.9) continue; c.globalAlpha = (0.32 + big * 0.6) * (0.8 + 0.2 * Math.sin(t * 1.6 + ph)); c.fillStyle = '#dfe6ff'; const s = big > 0.6 ? 2 : 1; c.fillRect(Math.round(x), Math.round(y), s, s); }
      c.globalAlpha = 1;
      { const [x, y] = place(0, 0), s = 13 * z, g = c.createRadialGradient(x, y, s * 0.1, x, y, s * 1.3); g.addColorStop(0, '#b9c8ff38'); g.addColorStop(1, '#b9c8ff00'); c.fillStyle = g; c.fillRect(x - s * 1.4, y - s * 1.4, s * 2.8, s * 2.8); c.imageSmoothingEnabled = false; c.globalCompositeOperation = 'screen'; c.globalAlpha = 0.85; c.drawImage(moon, x - s / 2, y - s / 2, s, s); c.globalAlpha = 1; }
      c.lineCap = 'round';
      for (const k of all) {
        const [cx, cy] = place(k.lon, k.lat), r = k.size * z * 0.62; if (cx < -r || cx > W + r || cy < -r || cy > H + r) continue;
        const pts = k.stars.map(([x, y]) => place(k.lon, k.lat, x, y, k.size)), glow = i => clamp((k.lit * 1.35 - k.when[i]) * 4);
        c.globalCompositeOperation = 'source-over';
        for (const [a, b] of k.lines) { const f = Math.min(glow(a), glow(b)), g = c.createLinearGradient(...pts[a], ...pts[b]); g.addColorStop(0, k.a); g.addColorStop(1, k.b); c.strokeStyle = COLD; c.lineWidth = 1; c.globalAlpha = 0.13 * (1 - f); c.beginPath(); c.moveTo(...pts[a]); c.lineTo(...pts[b]); c.stroke(); if (f > 0) { c.strokeStyle = g; c.globalAlpha = 0.5 * f; c.lineWidth = 1.4; c.stroke(); } }
        c.globalCompositeOperation = 'lighter';
        pts.forEach(([x, y], i) => { const f = glow(i), tw = 0.88 + 0.12 * Math.sin(t * 2 + i * 1.7 + k.lon), fresh = clamp(1 - Math.abs(k.lit * 1.35 - k.when[i] - 0.12) * 6) * (k.on ? 1 : 0), s = 1.4 + f * 1.1; const col = f > 0.02 ? (i % 2 ? k.a : k.b) : COLD;
          if (f > 0.02) { const q = (7 + fresh * 9) * (z / 9); c.globalAlpha = (0.3 + fresh * 0.4) * f * tw; c.drawImage(shine(col), x - q, y - q, q * 2, q * 2); }
          c.globalAlpha = (0.38 + 0.57 * f) * tw; c.fillStyle = f > 0.5 ? '#fff' : col; c.fillRect(x - s, y - s, s * 2, s * 2); });
      }
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      // Hills and firs, with a fire for the ones who came to look.
      const u = Math.max(5, Math.round(W / 90)), shift = look * 0.6;
      for (const [far, col, base, lift] of [[0.35, '#0a1126', 0.8, 5], [1, '#04060d', 0.88, 3]]) { c.fillStyle = col; for (let i = -2; i * u < W + u * 3; i++) { const q = i + Math.floor(shift * far), off = (shift * far % 1 + 1) % 1, n = Math.round(Math.sin(q * 0.13) * lift + Math.sin(q * 0.31 + 2) * lift * 0.4), x = (i - off) * u, y = Math.round((H * base) / u) * u - n * u; c.fillRect(x, y, u + 1, H - y); if (rnd(q, 1, far * 10) > 0.82) { const tall = 4 + Math.floor(rnd(q, 2) * 4); for (let j = 0; j < tall; j++) { const half = Math.ceil((j + 1) / 2 * (j % 2 ? 0.8 : 1.1)); c.fillRect(x - (half - 1) * u, y - (tall - j) * u, (half * 2 - 1) * u + 1, u + 1); } } } }
      const fx = W * 0.23, fy = H * 0.965, fg = c.createRadialGradient(fx, fy, 0, fx, fy, u * 11); fg.addColorStop(0, `rgba(255,150,60,${0.3 + Math.sin(t * 9) * 0.03})`); fg.addColorStop(1, '#ff963c00'); c.fillStyle = fg; c.fillRect(fx - u * 11, fy - u * 11, u * 22, u * 22);
      const p = u / 2, person = (x, col) => { c.fillStyle = col; c.fillRect(x, fy - p * 9, p * 3, p * 3); c.fillRect(x, fy - p * 6, p * 3, p * 4); c.fillRect(x, fy - p * 2, p * 5, p * 2); };
      person(fx - u * 5, '#5d3524'); person(fx + u * 3, '#4a2c22'); c.fillStyle = '#ffb45e'; for (let i = 0; i < 4; i++) { const k = 1 + Math.round(1.4 + Math.sin(t * 7 + i * 2)); c.fillRect(fx - p * 2 + i * p, fy - k * p, p, k * p); } c.fillStyle = '#1a0f0a'; c.fillRect(fx - p * 3, fy, p * 6, p);
    },
  };
}

// ---- the quest book: a slow look around its pages ----
const PAGES = [
  ['Building', 'assets/img/book-building.webp', [[0.18, 0.27], [0.49, 0.5], [0.7, 0.3], [0.66, 0.84]], 0.62],
  ['Homestead and Hearth', 'assets/img/book-home.webp', [[0.5, 0.3], [0.75, 0.22], [0.26, 0.4], [0.5, 0.75]], 0.62],
  ['When the End is Neigh', 'assets/img/book-eyes.webp', [[0.18, 0.28], [0.5, 0.42], [0.82, 0.62]], 0.5],
  ['Riverside Angling', 'assets/img/book-fish.webp', [[0.5, 0.2], [0.27, 0.36], [0.74, 0.5], [0.5, 0.78]], 0.62],
];
async function book() {
  const pics = PAGES.map(() => null), load = i => pics[i] ??= picture(PAGES[i][1]).then(p => { pics[i] = p; return p; });
  await load(0); load(1);
  let page = 0, at = [0.4, 0.4], clock = 0, turn = 0, w = 1, h = 1;
  const go = () => { page = (page + 1) % PAGES.length; load(page); load((page + 1) % PAGES.length); clock = 0; at = [...PAGES[page][2][0]]; turn = 0; };
  return {
    still: 1, size(a, b) { w = a; h = b; },
    tick(dt, t, mouse) {
      const stops = PAGES[page][2]; clock += dt; turn = Math.min(1, turn + dt * 2.4);
      if (mouse.click || clock > stops.length * 2.6) go();
      const s = PAGES[page][2][Math.min(stops.length - 1, Math.floor(clock / 2.6))] || at, k = 1 - Math.exp(-dt * 1.7);
      at[0] += ((mouse.on ? 0.1 + mouse.x * 0.8 : s[0]) - at[0]) * k; at[1] += ((mouse.on ? 0.1 + mouse.y * 0.8 : s[1]) - at[1]) * k;
    },
    over(c) {
      c.fillStyle = '#1b1b24'; c.fillRect(0, 0, w, h);
      const p = pics[page]; if (p instanceof Image) {
        const z = Math.max(w / (p.width * PAGES[page][3]), h / p.height * 1.02), pw = p.width * z, ph = p.height * z, hold = (a, room, size) => clamp(room / 2 - a * size, room - size, 0);
        c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'medium'; c.globalAlpha = ease(turn); c.drawImage(p, hold(at[0], w, pw), hold(at[1], h, ph), pw, ph); c.globalAlpha = 1;
      }
      const g = c.createLinearGradient(0, h - 74, 0, h); g.addColorStop(0, '#0000'); g.addColorStop(1, '#000c'); c.fillStyle = g; c.fillRect(0, h - 74, w, 74);
      c.font = `16px ${FONT}`; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.fillText(PAGES[page][0], 18, h - 18);
      PAGES.forEach((_, i) => { c.fillStyle = i === page ? '#fff' : '#fff5'; c.fillRect(w - 18 - (PAGES.length - i) * 14, h - 27, 8, 8); });
    },
  };
}

const ALL = { stargazing, ghosts, book };
export function startFeatures(root) {
  for (const c of root.querySelectorAll('canvas[data-show]')) show(c, ALL[c.dataset.show], true);
}
