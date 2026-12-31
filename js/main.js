import { CONFIG } from './config.js';
import { ORIGINS, SHOTS } from './origins.js';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const names = Object.keys(ORIGINS);
let world = null, origin = 'nimbus';

// ---- countdown, Eyes and the button ----
// Add ?preview=open or ?preview=2027-01-03 to the address to see the page at another moment.
const unlock = Date.parse(CONFIG.unlock), start = Date.parse(CONFIG.start);
const preview = new URLSearchParams(location.search).get('preview');
const shift = !preview ? 0 : (preview === 'open' ? unlock : Date.parse(preview) || Date.now()) - Date.now();
const now = () => Date.now() + shift;
const isOpen = () => now() >= unlock;
const eyeCount = () => isOpen() ? 12 : Math.min(11, Math.max(0, Math.floor((now() - start) / (unlock - start) * 12)));

const clocks = $$('[data-clock]').map(c => ['days', 'hours', 'minutes', 'seconds'].map(u => {
  const d = make('div'), n = make('span', 'n', '00'), l = make('span', 'u', u);
  d.append(n, l); c.append(d);
  return [n, l, u];
}));
const eyeRow = $('#eyes');
for (let i = 0; i < 12; i++) eyeRow.append(make('i'));

let shownEyes = -1, shownOpen = null;
function tick() {
  const left = Math.max(0, Math.ceil((unlock - now()) / 1000));
  const v = [Math.floor(left / 86400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60];
  for (const c of clocks) c.forEach(([n, l, u], i) => { n.textContent = String(v[i]).padStart(2, '0'); l.textContent = v[i] === 1 ? u.slice(0, -1) : u; });
  const e = eyeCount(), open = isOpen();
  if (e !== shownEyes || open !== shownOpen) {
    shownEyes = e; shownOpen = open;
    $$('i', eyeRow).forEach((x, i) => x.classList.toggle('on', i < e));
    eyeRow.setAttribute('aria-label', `${e} of 12 Eyes placed`);
    world?.setEyes(e, open);
    document.body.classList.toggle('open', open);
    const b = $('#dl'), ready = open && CONFIG.downloadUrl;
    b.disabled = !ready;
    if (open) {
      const l = $('.clock-label'); l.textContent = l.dataset.openText;
      $('.hero-clock .btn').textContent = 'Go to the download';
      $('#dl-h').textContent = 'The portal is open';
      $('#dl-text').textContent = ready ? 'All twelve Eyes are in. Grab the zip and pick your Origin.' : 'All twelve Eyes are in. The file is on its way, look again in a little while.';
      $('#when').textContent = '';
    }
  }
}
$('#dl').addEventListener('click', () => { if (isOpen() && CONFIG.downloadUrl) location.href = CONFIG.downloadUrl; });
{
  const at = new Date(unlock), home = 'Asia/Jakarta';
  const say = tz => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz }).format(at).replace(' at ', ', ');
  const mine = say(undefined);
  $('#when').textContent = `Unlocks on 5 January 2027 at 00:00 Jakarta time (GMT+7).` + (mine === say(home) ? '' : ` That is ${mine} where you are.`);
}
tick();
setInterval(tick, 1000);

// ---- Origins ----
const tabs = $('.tabs'), panels = $('.panels');

// Text like the magic letters in Minecraft: every letter keeps turning into another one of the same width.
// There is nothing to read behind it, only the number of letters in each word.
const MAGIC = 'abcdefghjkmnopqrsuvwxyz0123456789#$%&+-/=?\\^_¢£¥ßøæ';
const magic = [];
function scrambled(tag, cls, words) {
  const e = make(tag, cls);
  e.setAttribute('aria-hidden', 'true');
  const turn = () => { e.textContent = words.map(n => { let s = ''; while (n--) s += MAGIC[Math.random() * MAGIC.length | 0]; return s; }).join(' '); };
  turn();
  magic.push([e, turn]);
  return e;
}
if (!calm) setInterval(() => { if (!document.hidden && shownMagic) for (const [e, turn] of magic) if (e.offsetParent) turn(); }, 60);
let shownMagic = false;
new IntersectionObserver(l => { shownMagic = l.at(-1).isIntersecting; }).observe(panels);
const LOCKED = [[[6], [5, 5, 3, 4], [5, 3, 6, 4, 2, 7, 5, 3, 8, 4, 5, 2, 6, 7, 4]], [[4, 5], [6, 4, 2], [3, 7, 4, 5, 2, 8, 6, 3, 5, 4, 7, 2, 5]]];
for (const id of names) {
  const o = ORIGINS[id];
  const t = make('button', 'tab');
  t.type = 'button'; t.id = 'tab-' + id; t.dataset.o = id;
  t.setAttribute('role', 'tab'); t.setAttribute('aria-controls', 'panel-' + id);
  const ti = make('img'); ti.src = `assets/icons/${o.abilities[0].icon}.png`; ti.alt = ''; ti.width = ti.height = 32;
  t.append(ti, make('span', '', o.name));
  t.addEventListener('click', () => choose(id));
  tabs.append(t);

  const p = make('div', 'panel');
  p.id = 'panel-' + id; p.dataset.o = id;
  p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', t.id);
  p.append(make('h3', '', o.name), make('p', 'line', o.line));
  const ul = make('ul', 'abilities');
  for (const a of o.abilities) {
    const li = make('li'), im = make('img'), d = make('div'), h = make('h4', '', a.name), meta = make('p', 'meta');
    im.src = `assets/icons/${a.icon}.png`; im.alt = ''; im.width = im.height = 48;
    meta.append(make('kbd', '', a.key), make('span', '', `ready again after ${a.wait}`));
    d.append(h, meta, make('p', '', a.text));
    li.append(im, d);
    li.addEventListener('pointerenter', () => world?.highlight(a.icon, true));
    li.addEventListener('pointerleave', () => world?.highlight(a.icon, false));
    ul.append(li);
  }
  for (let q = 0; q < o.locked; q++) {
    const [name, meta, text] = LOCKED[q], li = make('li', 'locked'), box = make('div', 'box'), d = make('div');
    for (const n of ['locked', 'lock']) { const im = make('img', n); im.src = `assets/icons/${n}.png`; im.alt = ''; im.width = im.height = n === 'lock' ? 32 : 48; box.append(im); }
    d.append(make('span', 'only-read', 'Locked ability'), scrambled('h4', '', name), scrambled('p', 'meta', meta), scrambled('p', '', text));
    li.append(box, d);
    li.addEventListener('pointerenter', () => world?.highlight(id + '_locked', true));
    li.addEventListener('pointerleave', () => world?.highlight(id + '_locked', false));
    ul.append(li);
  }
  const two = make('div', 'two');
  for (const [title, list, cls] of [['Always on', o.always, 'good'], ['The catch', o.cost, 'bad']]) {
    const d = make('div', cls), u = make('ul');
    d.append(make('h4', '', title));
    list.forEach(x => u.append(make('li', '', x)));
    d.append(u); two.append(d);
  }
  p.append(ul, two);
  panels.append(p);
}
tabs.addEventListener('keydown', e => {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  e.preventDefault();
  choose(names[(names.indexOf(origin) + d + 4) % 4]);
  $('#tab-' + origin).focus();
});
function choose(id) {
  origin = id;
  document.body.dataset.origin = id;
  $('#origins').dataset.view = id;
  $$('.tab').forEach(t => { const on = t.dataset.o === id; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
  $$('.panel').forEach(p => { p.hidden = p.dataset.o !== id; });
  world?.setOrigin(id);
  place();
}

// ---- pictures ----
const shots = $('#shots'), wheel = $('#wheel');
let shot = 0;
SHOTS.forEach(([f, text], i) => {
  const s = make('div', 'shot'), im = make('img');
  im.dataset.src = `assets/img/${f}.webp`; im.alt = text; im.width = 1920; im.height = 1080; im.decoding = 'async';
  s.append(im); shots.append(s);
  const b = make('button'), t = make('img');
  b.type = 'button'; b.setAttribute('aria-label', text);
  t.src = `assets/img/${f}-s.webp`; t.alt = ''; t.width = 400; t.height = 225; t.loading = 'lazy';
  b.append(t); b.addEventListener('click', () => show(i)); wheel.append(b);
});
function show(i) {
  const n = SHOTS.length;
  shot = (i + n) % n;
  $$('.shot', shots).forEach((s, q) => {
    const im = $('img', s), near = Math.min((q - shot + n) % n, (shot - q + n) % n) <= 1;
    if (near && !im.src && galleryNear) im.src = im.dataset.src;
    s.classList.toggle('on', q === shot);
    s.setAttribute('aria-hidden', q !== shot);
  });
  $$('button', wheel).forEach((b, q) => {
    let d = q - shot;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    b.style.setProperty('--i', d);
    b.classList.toggle('on', d === 0);
    b.setAttribute('aria-current', d === 0);
    b.tabIndex = Math.abs(d) < 4 ? 0 : -1;
  });
  $('#caption').textContent = SHOTS[shot][1];
  const on = $$('button', wheel)[shot];
  if (innerWidth < 820 && galleryNear) wheel.scrollTo({ left: on.offsetLeft - (wheel.clientWidth - on.clientWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
}
let galleryNear = false;
show(0);
$('#prev').addEventListener('click', () => show(shot - 1));
$('#next').addEventListener('click', () => show(shot + 1));
new IntersectionObserver((e, ob) => { if (e.some(x => x.isIntersecting)) { galleryNear = true; show(shot); ob.disconnect(); } }, { rootMargin: '900px' }).observe($('#gallery'));
$('#gallery').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(shot - 1); if (e.key === 'ArrowRight') show(shot + 1); });
{
  let x0 = null;
  shots.addEventListener('pointerdown', e => { x0 = e.clientX; });
  addEventListener('pointerup', e => { if (x0 !== null && Math.abs(e.clientX - x0) > 50) show(shot + (e.clientX < x0 ? 1 : -1)); x0 = null; });
}

// ---- which part of the page are we at ----
const sections = $$('[data-view]');
let spots = [], covers = [], landTop = 1, scrolled = null, heroSeen = -1;
const heroIn = $('.hero-in');
// Everything about sizes is looked up here once, so that scrolling itself only has to compare numbers.
function measure() {
  const box = s => { const r = s.getBoundingClientRect(); return [r.top + scrollY, r.height]; }, ends = s => { const [t, h] = box($(s)); return [t, t + h]; };
  spots = sections.map(box); landTop = $('#land').offsetTop;
  // Parts of the page that hide the 3D picture completely. On a phone the way up is one of them.
  const phone = innerWidth < 820, made = ends('.made');
  covers = [phone ? [ends('.road')[0], made[1]] : made, ends('#gallery')];
  if (phone) covers.push(ends('.origins-in'), ends('.land .col'), ends('.pack .col'));
  place();
}
function place() {
  const y = scrollY + innerHeight / 2, down = scrollY > innerHeight * 0.55;
  if (down !== scrolled) document.body.classList.toggle('scrolled', scrolled = down);
  const seen = Math.max(0, Math.min(1, 1.25 - scrollY / innerHeight * 2.3));
  if (seen !== heroSeen) { heroSeen = seen; heroIn.style.opacity = seen; heroIn.style.visibility = seen ? '' : 'hidden'; }
  if (!world || !spots.length) return;
  world.walk(scrollY / Math.max(1, landTop - innerHeight * 0.62));
  let i = spots.findIndex(([t, h]) => y < t + h);
  if (i < 0) i = spots.length - 1;
  // Hold still inside a section, move over during the screen half around its edge.
  const [t, h] = spots[i], zone = Math.min(innerHeight * 0.45, h / 2);
  const into = y - t, out = t + h - y, view = q => sections[q].dataset.view;
  if (into < zone && i > 0) world.look(view(i - 1), view(i), 0.5 + 0.5 * Math.max(0, into) / zone);
  else if (out < zone && i < spots.length - 1) world.look(view(i), view(i + 1), 0.5 - 0.5 * out / zone);
  else world.look(view(i), view(i), 0);
  world.pause(covers.some(([a, b]) => a <= scrollY && b >= scrollY + innerHeight));
}
addEventListener('scroll', place, { passive: true });
addEventListener('resize', measure);
addEventListener('load', measure);
document.fonts?.ready.then(measure);
new ResizeObserver(measure).observe(document.body);

// ---- mouse: small tilt everywhere, drag the island at the top ----
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
  world?.pointer(x, y);
  if (!calm) { shots.style.setProperty('--x', x); shots.style.setProperty('--y', y); }
});
{
  let id = null, lx = 0, lt = 0, v = 0;
  const areas = [$('.hero'), $('.lookout'), $('.land'), $('.origins'), $('.download')];
  for (const a of areas) a.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('a, button, input, label, p, h2, h3, h4, li, dl')) return;
    id = e.pointerId; lx = e.clientX; lt = e.timeStamp; v = 0;
    document.body.classList.add('dragging');
  });
  addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const dx = -(e.clientX - lx) * 0.28;
    v = dx / Math.max(0.008, (e.timeStamp - lt) / 1000);
    lx = e.clientX; lt = e.timeStamp;
    world?.drag(dx);
  });
  const end = e => { if (e.pointerId !== id) return; id = null; document.body.classList.remove('dragging'); world?.fling(Math.max(-160, Math.min(160, v))); };
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
  addEventListener('scroll', () => { if (id === null) world?.unspin(); }, { passive: true });
}

// ---- the light goes around the cursor, or around a finger ----
{
  const at = (e, on) => world?.hand(e.clientX / innerWidth, 1 - e.clientY / innerHeight, on);
  addEventListener('pointermove', e => at(e, true), { passive: true });
  addEventListener('pointerdown', e => at(e, true), { passive: true });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerType !== 'mouse') at(e, false); });
  document.documentElement.addEventListener('pointerleave', e => at(e, false));
}

// ---- land from a seed ----
const KINDS = { peak: 'High peaks', grove: 'Snowy pine slopes', snowy: 'Snowy plains', snowtaiga: 'Snowy fir forest', snowchestnut: 'Snowy chestnut forest', boreal: 'Larch forest', taiga: 'Spruce forest', highland: 'Highland woods', plains: 'Plains', forest: 'Oak and birch forest', bush: 'Dry bushland', savanna: 'Savanna', wet: 'Wet woodland', jungle: 'Jungle', desert: 'Desert', badlands: 'Badlands' };
const seedIn = $('#seed');
// Minecraft turns a word into a number like this, so words work here too.
const toSeed = s => {
  if (/^[+-]?\d{1,19}$/.test(s)) { const n = BigInt(s); if (n >= -(2n ** 63n) && n < 2n ** 63n) return String(n); }
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return String(h);
};
const randomSeed = () => String(crypto.getRandomValues(new BigInt64Array(1))[0]);
function onLand(m) {
  if (m.kind === 'start') { $('#found-at').textContent = `x ${m.x}, z ${m.z}`; $('#found-top').textContent = $('#found-kind').textContent = '...'; }
  if (m.kind === 'done') {
    $('#found-top').textContent = `Y ${m.high}`;
    $('#found-kind').textContent = KINDS[Object.entries(m.kinds).sort((a, b) => b[1] - a[1])[0][0]];
  }
  if (m.kind === 'error') $('#found-at').textContent = 'This browser could not grow it';
}
let sown = false;
function plant(text) {
  text = text.trim() || randomSeed();
  seedIn.value = text;
  world?.grow(toSeed(text));
}
$('#seed-form').addEventListener('submit', e => { e.preventDefault(); sown = true; plant(seedIn.value); });
$('#seed-new').addEventListener('click', () => { sown = true; plant(''); });
// The first one starts when you get close, so nobody waits for it at the top.
function sow() {
  new IntersectionObserver((list, o) => { if (list.some(q => q.isIntersecting)) { o.disconnect(); if (!sown) plant(seedIn.value || 'jeepack'); } }, { rootMargin: '10% 0px' }).observe($('#land'));
}

choose('nimbus');

// ---- the 3D part comes last, the page already works without it ----
const scene = import('./scene.js')
  .then(m => m.startScene($('#world'), { calm, eyes: eyeCount(), open: isOpen(), onLand }))
  .then(w => { world = w; window.jeepack = w; w.setOrigin(origin); document.body.classList.add('has-world'); measure(); sow(); })
  .catch(err => { console.warn('The 3D view could not start, showing a picture instead.', err); document.body.classList.add('no-world'); });

// ---- the way up and the things we made ----
import('./steps.js').then(async m => {
  const ready = m.startSteps($('.steps')); measure();
  // Get the blocks ready once the first picture stands, so they do not hold up the scrolling later.
  await scene; setTimeout(ready, 900);
});
import('./features.js').then(m => m.startFeatures($('.made')));
