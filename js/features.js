// The five things under "Things we made for it", each one shown the way it works in the game.
import * as THREE from '../vendor/three.module.min.js';
import { V, blocks, chips, clamp, cutout, ease, item, matter, picture, rnd, sharp, show, sun, tile, tileCanvas } from './mini.js';

const FONT = '"Jeepack Small Caps", monospace';
const lens = (camera, fov) => (w, h) => { camera.aspect = w / h; camera.fov = w / h < 1.45 ? fov * 1.12 : fov; camera.updateProjectionMatrix(); };

// ---- mining: a crack through the vein, from marker to marker ----
function mining() {
  const X = 13, Y = 7, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1.7, 0.1, 60);
  scene.background = new THREE.Color('#07080b');
  // The vein, from left to right. The crack stays on these faces.
  const VEIN = [[3, 3], [4, 3], [5, 3], [5, 4], [6, 4], [7, 4], [7, 3], [8, 3], [9, 3]], isOre = (x, y) => VEIN.findIndex(b => b[0] === x && b[1] === y);
  const wall = [];
  for (let x = -2; x < X + 2; x++) for (let y = -1; y < Y + 1; y++) {
    const near = VEIN.some(b => Math.abs(b[0] - x) + Math.abs(b[1] - y) < 2), out = near ? 0 : rnd(x, y, 1) > 0.72 ? 1 : 0, name = rnd(x, y, 4) > 0.84 ? 'andesite' : rnd(x, y, 5) > 0.9 ? 'coal_ore' : 'stone';
    if (isOre(x, y) < 0) wall.push([x, y, 0, name]);
    if (out) wall.push([x, y, 1, rnd(x, y, 7) > 0.8 ? 'mossy_cobblestone' : 'stone']);
    wall.push([x, y, -1, rnd(x, y, 6) > 0.7 ? 'tuff' : 'deepslate', 0.75]);
  }
  for (let x = -2; x < X + 2; x++) for (let z = 1; z < 4; z++) { if (rnd(x, z, 9) > 0.35 || z === 1) wall.push([x, 0, z, rnd(x, z, 2) > 0.6 ? 'cobblestone' : 'stone']); }
  scene.add(blocks(wall));
  scene.add(new THREE.HemisphereLight('#a9bfe6', '#2a2b34', 1.15));
  sun(scene, '#e9efff', 1.15, [2, 8, 9], 8).target.position.set(6, 3, 0);
  const torch = new THREE.PointLight('#ffa45c', 9, 8, 1.7); torch.position.set(1.4, 4.6, 2.6); scene.add(torch);
  const spark = new THREE.PointLight('#5ff3ea', 0, 4, 1.4); scene.add(spark);
  const box = new THREE.BoxGeometry(1, 1, 1), ores = VEIN.map(([x, y]) => { const m = new THREE.Mesh(box, matter('diamond_ore')); m.position.set(x, y, 0); m.castShadow = m.receiveShadow = true; scene.add(m); return m; });

  // The crack lies on the wall as a second picture, one pixel for each pixel of the blocks.
  const PW = X * 16, PH = Y * 16, paper = document.createElement('canvas'); paper.width = PW; paper.height = PH;
  const g = paper.getContext('2d'), sheet = sharp(paper); sheet.minFilter = THREE.NearestFilter; sheet.generateMipmaps = false;
  const film = new THREE.Mesh(new THREE.PlaneGeometry(X, Y), new THREE.MeshBasicMaterial({ map: sheet, transparent: true, toneMapped: false, depthWrite: false })); film.position.set(X / 2 - 0.5, Y / 2 - 0.5, 0.506); scene.add(film);
  // Pixels: x from the left, y from the bottom.
  const mid = ([x, y]) => [x * 16 + 8, y * 16 + 8], nodes = [], line = [], at = [];
  VEIN.forEach((b, i) => { const [x, y] = mid(b); nodes.push([x + Math.round((rnd(i, 1, 31) - 0.5) * 7) - (i ? 0 : 3), y + Math.round((rnd(i, 2, 31) - 0.5) * 8)]); });
  nodes.forEach((n, i) => {
    if (i) { const p = nodes[i - 1], k = Math.max(Math.abs(n[0] - p[0]), Math.abs(n[1] - p[1])); for (let j = 1; j <= k; j++) { const bend = Math.round(Math.sin(j / k * Math.PI) * (rnd(i, Math.floor(j / 3), 33) - 0.5) * 4), flatter = Math.abs(n[0] - p[0]) >= Math.abs(n[1] - p[1]); line.push([Math.round(p[0] + (n[0] - p[0]) * j / k) + (flatter ? 0 : bend), Math.round(p[1] + (n[1] - p[1]) * j / k) + (flatter ? bend : 0)]); } }
    else line.push(n);
    at.push(line.length - 1);
  });
  // The blue pixels of the ore near the line wake up as the light goes past.
  const pix = tileCanvas('diamond_ore').getContext('2d').getImageData(0, 0, 16, 16).data, specks = [];
  for (const [bx, by] of VEIN) for (let u = 0; u < 16; u++) for (let v = 0; v < 16; v++) {
    const q = (v * 16 + u) * 4; if (pix[q + 2] - pix[q] < 40) continue;
    const x = bx * 16 + u, y = by * 16 + 15 - v; let best = 99, when = 0;
    line.forEach(([a, b], i) => { const d = Math.hypot(a - x, b - y); if (d < best) { best = d; when = i; } });
    if (best < 6.5) specks.push([x, y, when, 1 - best / 9]);
  }
  const block = ([x, y]) => isOre(Math.floor(x / 16), Math.floor(y / 16));
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: tile('hitmark01'), transparent: true, color: '#7dfff6', toneMapped: false, depthWrite: false })), core = mark.clone();
  core.material = mark.material.clone(); core.material.color.set('#ffffff'); core.scale.setScalar(0.5); mark.renderOrder = 2; core.renderOrder = 3; scene.add(mark, core);
  const lamp = new THREE.PointLight('#fff1dd', 5, 6, 1.4); scene.add(lamp);
  const bits = chips(scene, 'diamond_ore', 90, 0.1), pick = item('pickaxe'), arm = new THREE.Group(), drops = VEIN.map(() => { const d = item('diamond'); d.scale.setScalar(0.42); d.visible = false; scene.add(d); return { d, y: 0, v: 0 }; });
  pick.scale.setScalar(1.9); pick.position.set(0, 0.9, 0); pick.rotation.set(0, 0, 0); arm.add(pick); scene.add(arm);

  let step, since, lit, gone, rest, swing = 9, hitAt = -9, pair, aim = V(3, 3, 0.5), run = 0;
  const reset = () => { step = 0; since = 0; lit = 0; gone = 0; rest = 0; pair = run++ % 2 === 1; ores.forEach(m => { m.visible = true; m.scale.setScalar(1); }); };
  reset();
  const world = ([x, y]) => V((x + 0.5) / 16 - 0.5, (y + 0.5) / 16 - 0.5, 0.52), ray = new THREE.Raycaster(), flat = new THREE.Plane(V(0, 0, 1), -0.5), spot = V();
  const last = () => pair ? Math.ceil(nodes.length / 2) : nodes.length;
  function smash(to) { for (; gone < to; gone++) { const i = pair ? [0, 8, 1, 7, 2, 6, 3, 5, 4][gone] : gone, m = ores[i], [x, y] = VEIN[i]; m.visible = false; bits.burst(x, y, 0.4, 12, 3.2, 0.4, 1.4); const q = drops[i]; q.d.visible = true; q.d.position.set(x, y, 0.75 + rnd(i, 3) * 0.7); q.y = y; q.v = 2 + rnd(i, 4) * 1.4; } }
  return {
    scene, camera, still: 7.4, size: lens(camera, 34),
    tick(dt, t, mouse) {
      since += dt; hitAt += dt; swing += dt;
      let end = step >= last();
      if (!end) {
        const target = world(nodes[step]);
        let on = false;
        if (mouse.on) { ray.setFromCamera({ x: mouse.x * 2 - 1, y: 1 - mouse.y * 2 }, camera); if (ray.ray.intersectPlane(flat, spot)) aim.lerp(spot, Math.min(1, dt * 22)); on = aim.distanceTo(target) < 0.3; }
        else { aim.lerp(target, Math.min(1, dt * 5.5)); on = since > 1.05; }
        if (since > 0.72 && on) {
          hitAt = 0; swing = 0; since = 0; step++; spark.position.copy(target).z = 0.9; bits.burst(target.x, target.y, 0.5, 5, 2.4, 0.08, 1);
          if (step % 3 === 0 || step >= last()) smash(pair ? (step >= last() ? 9 : step * 2 - 2) : step >= last() ? 9 : step - 1);
        }
      } else if ((rest += dt) > 3.2) { drops.forEach(q => { q.d.visible = false; }); reset(); }
      end = step >= last();
      const goal = step ? at[Math.min(step, nodes.length - 1)] : 0; lit += (goal - lit) * (1 - Math.exp(-dt * 7)); if (goal - lit < 0.6) lit = goal;

      g.clearRect(0, 0, PW, PH);
      const dot = (x, y, c, a = 1) => { g.globalAlpha = a; g.fillStyle = c; g.fillRect(x, PH - 1 - y, 1, 1); }, there = p => { const b = block(p); return b >= 0 && ores[b].visible; };
      const flash = clamp(1 - hitAt / 0.5);
      line.forEach((p, i) => {
        const other = pair && i >= line.length - 1 - lit; if (i > lit && !other || !there(p)) return;
        dot(p[0], p[1], '#0b1213', 0.95);
        if (!other) { if (rnd(i, 1, 40) > 0.35) dot(p[0], p[1] - 1, '#0b1213', 0.7); if (rnd(i, 2, 41) > 0.75) { const s = rnd(i, 3) > 0.5 ? 1 : -1; for (let k = 1; k < 4; k++) dot(p[0] + (k >> 1), p[1] + s * k, '#10191a', 0.75 - k * 0.12); } }
        const back = other ? i - (line.length - 1 - lit) : lit - i, trail = clamp(1 - back / 15);
        if (trail > 0) dot(p[0], p[1], back < 5 && flash > 0.2 && !other ? '#fff8ee' : '#49f0e4', trail * (other ? 0.45 : 0.95));
      });
      for (const [x, y, when, k] of specks) { const back = lit - when; if (back > 0 && there([x, y])) dot(x, y, '#8ffff4', k * (0.3 + 0.7 * clamp(1 - back / 18))); }
      g.globalAlpha = 1; sheet.needsUpdate = true;

      const ready = since > 0.72 && !end;
      mark.visible = !end; core.visible = ready;
      if (!end) { mark.position.copy(world(nodes[step])); core.position.copy(mark.position).z += 0.004; mark.scale.setScalar(ease(since / 0.25) * (1 + 0.07 * Math.sin(t * 8))); }
      if (hitAt < 0.14 && step > 0) { mark.visible = true; mark.position.copy(world(nodes[step - 1])); mark.material.map = tile('hitmark02'); mark.material.color.set('#ffffff'); mark.scale.setScalar(1.35); }
      else { mark.material.map = tile('hitmark01'); mark.material.color.set('#7dfff6'); }
      spark.intensity = 9 * flash;
      drops.forEach((q, i) => { if (!q.d.visible) return; q.v -= 9 * dt; q.y += q.v * dt; if (q.y < 0.85) { q.y = 0.85; q.v = 0; } q.d.position.y = q.y + Math.sin(t * 2.4 + i) * 0.06; q.d.rotation.y = t * 1.6 + i; });
      bits.tick(dt, 0.55);
      const s = clamp(swing / 0.28), hit = Math.sin(s * Math.PI);
      camera.position.set(6 + (aim.x - 6) * 0.22, 3.25 + (aim.y - 3) * 0.12, 8.6); camera.lookAt(6 + (aim.x - 6) * 0.3, 3.2 + (aim.y - 3) * 0.2, 0);
      if (hitAt < 0.2) camera.position.y -= 0.03 * (1 - hitAt / 0.2);
      lamp.position.copy(camera.position).add(V(0.4, 0.6, -1.8));
      arm.position.copy(camera.position).add(V(1.75 - hit * 0.6, -1.95 + hit * 0.45, -3.4 - hit * 0.5)); arm.rotation.set(-0.3 - hit * 0.5, -0.55, 0.2 + hit * 0.75);
      spot.copy(aim);
    },
    over(c, w, h) { const p = aim.clone().project(camera), x = Math.round((p.x + 1) / 2 * w), y = Math.round((1 - p.y) / 2 * h); c.globalAlpha = 0.85; c.fillStyle = '#fff'; c.fillRect(x - 8, y - 1, 16, 2); c.fillRect(x - 1, y - 8, 2, 16); c.globalAlpha = 1; },
  };
}

// ---- foraging: it grows, blooms, and one cut goes through the whole patch ----
function foraging() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1.7, 0.1, 60), NX = 7, NZ = 3;
  scene.background = new THREE.Color('#86adb4'); scene.fog = new THREE.Fog('#c9b994', 8, 26);
  const ground = [], flora = [];
  for (let x = -12; x < 20; x++) for (let z = -14; z < 6; z++) {
    const field = x >= 0 && x < NX && z <= 0 && z > -NZ, y = z < -5 ? Math.round((rnd(Math.floor(x / 4), Math.floor(z / 3), 2) + (-z - 5) * 0.2) * 1.3) : 0;
    for (let k = Math.max(0, y - 2); k <= y; k++) ground.push([x, k - 0.5, z, field ? 'farmland_moist' : k === y ? 'grass_block_top' : 'dirt']);
    if (!field) { const q = rnd(x, z, 8); if (q > 0.4) flora.push([x + (rnd(x, z, 1) - 0.5) * 0.5, y, z + (rnd(x, z, 3) - 0.5) * 0.5, q > 0.97 ? 'red_mushroom' : q > 0.94 ? 'brown_mushroom' : q > 0.89 ? 'poppy' : q > 0.85 ? 'cornflower' : q > 0.81 ? 'oxeye_daisy' : q > 0.77 ? 'allium' : q > 0.7 ? 'fern' : 'short_grass']); }
  }
  for (const [x, z, n] of [[-5, -9, 4], [3, -11, 5], [12, -8, 4], [16, -12, 5]]) { for (let k = 0; k <= n; k++) ground.push([x, 1.5 + k, z, 'oak_log']); for (let i = -2; i <= 2; i++) for (let j = 0; j < 4; j++) for (let k = -2; k <= 2; k++) if (Math.hypot(i, (j - 1.3) * 1.2, k) < 2.5 - rnd(i + x, k, j) * 0.4) ground.push([x + i, n + 1 + j, z + k, 'oak_leaves']); }
  scene.add(blocks(ground), new THREE.HemisphereLight('#c4dcf0', '#4c5a34', 0.95));
  const s = sun(scene, '#ffcf8e', 2.7, [-8, 6, 6], 12, 2048); s.target.position.set(4, 0, -3);

  const quad = (x, z, a, w = 1) => { const p = new THREE.PlaneGeometry(w, 1); p.translate(0, 0.5, 0); p.rotateY(a); p.translate(x, 0, z); return p; };
  const join = list => { const p = [], n = [], u = [], i = []; list.forEach((q, k) => { p.push(...q.attributes.position.array); u.push(...q.attributes.uv.array); for (let j = 0; j < 4; j++) n.push(0, 1, 0); i.push(...[...q.index.array].map(v => v + k * 4)); }); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); o.setIndex(i); return o; };
  const cross = join([quad(0, 0, Math.PI / 4, 1.2), quad(0, 0, -Math.PI / 4, 1.2)]), crop = join([quad(0, 0.25, 0), quad(0, -0.25, 0), quad(0.25, 0, Math.PI / 2), quad(-0.25, 0, Math.PI / 2)]);
  const kinds = {}, m4 = new THREE.Matrix4(); for (const f of flora) (kinds[f[3]] ??= []).push(f);
  for (const [name, all] of Object.entries(kinds)) { const i = new THREE.InstancedMesh(cross, cutout(name), all.length); all.forEach((f, k) => i.setMatrixAt(k, m4.makeTranslation(f[0], f[1], f[2]))); i.receiveShadow = true; scene.add(i); }
  const looks = [...Array(8)].map((_, i) => cutout('wheat_stage' + i));
  // The upper part of a cut plant, falling over.
  const top = crop.clone(), tp = top.attributes.position, tu = top.attributes.uv; top.setAttribute('uv', tu.clone()); for (let i = 0; i < tp.count; i++) if (tp.getY(i) < 0.5) { tp.setY(i, 0.35); top.attributes.uv.setY(i, 0.35); } top.translate(0, -0.35, 0);
  const plants = [];
  for (let x = 0; x < NX; x++) for (let z = 0; z < NZ; z++) {
    const p = new THREE.Mesh(crop, looks[7]), cut = new THREE.Mesh(top, looks[7]), sheaf = item('wheat'); sheaf.scale.setScalar(0.5);
    p.position.set(x, -0.06, -z); p.castShadow = p.receiveShadow = true; cut.castShadow = true; cut.visible = sheaf.visible = false; scene.add(p, cut, sheaf);
    plants.push({ p, cut, sheaf, x, z, d: Math.hypot(x - 3, z - 1) + rnd(x, z, 4) * 0.3, at: 9, side: rnd(x, z, 5) - 0.5, v: 0 });
  }
  const bits = chips(scene, 'wheat_stage7', 90, 0.07), motes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#fff0b8', size: 0.075, transparent: true, depthWrite: false })), MN = 40;
  motes.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MN * 3), 3)); motes.frustumCulled = false; scene.add(motes);
  const arc = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.55, 40, 1, 0.35, 2.4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, side: THREE.DoubleSide, depthWrite: false })); arc.rotation.x = -Math.PI / 2 + 0.25; arc.position.set(3, 0.55, 0.2); scene.add(arc);
  // Grow for 2.5 seconds, bloom for 0.7, cut.
  const GROW = 2.6, BLOOM = 0.75; let clock = 0, cutAt = -1, orbit = 0;
  return {
    scene, camera, still: 3.1, size: lens(camera, 34),
    tick(dt, t, mouse) {
      clock += dt;
      const press = mouse.click;
      if (cutAt < 0 && clock > GROW && (press || !mouse.on && clock > GROW + BLOOM * 0.8 || clock > GROW + 5)) cutAt = clock;
      const since = cutAt < 0 ? -1 : clock - cutAt; if (since > 3.6) { clock = 0; cutAt = -1; plants.forEach(q => { q.at = 9; q.cut.visible = q.sheaf.visible = false; }); return; }
      const bloom = cutAt < 0 && clock > GROW ? Math.min(1, (clock - GROW) / 0.12) : 0;
      for (const q of plants) {
        const local = clamp((clock - q.d * 0.05) / GROW), stage = Math.min(7, Math.floor(local * 8)), done = since >= 0 && since > q.d * 0.085;
        if (done && q.at === 9) { q.at = q.d * 0.085; q.cut.visible = q.sheaf.visible = true; q.v = 3 + rnd(q.x, q.z, 6); q.sheaf.position.set(q.x, 0.5, -q.z + 0.1); bits.burst(q.x, 0.55, -q.z, 5, 2, 0.25, 1.6); }
        q.p.material = looks[done ? 0 : stage];
        const grown = local * 8 % 1, pop = cutAt < 0 && stage < 7 ? 1 + 0.12 * Math.exp(-grown * 6) : 1 + bloom * (0.13 + 0.035 * Math.sin(t * 9 + q.x));
        const wind = Math.sin(t * 1.7 + q.x * 0.6 - q.z * 0.4) * 0.05; q.p.scale.set(1 + (pop - 1) * 0.6, pop, 1 + (pop - 1) * 0.6); q.p.rotation.set(wind * 0.6, 0, -wind);
        if (done) {
          const a = since - q.at; q.cut.position.set(q.x + q.side * a * 1.1, Math.max(0.08, 0.32 + a * 1.1 - a * a * 3.6), -q.z + a * 0.3); q.cut.rotation.set(Math.min(1.5, a * 2.6), q.side * a * 3, q.side * Math.min(1.5, a * 4)); q.cut.scale.setScalar(clamp((1.9 - a) * 2)); q.cut.visible = a < 1.9;
          q.v -= 9 * dt; const s = q.sheaf; s.position.y = Math.max(0.3 + Math.sin(t * 3 + q.x) * 0.05, s.position.y + q.v * dt); s.rotation.y = t * 1.8 + q.x; s.scale.setScalar(0.5 * clamp((3.4 - since) * 3));
        }
      }
      const mp = motes.geometry.attributes.position; for (let i = 0; i < MN; i++) { const r = (t * 0.7 + rnd(i, 1)) % 1; mp.setXYZ(i, rnd(i, 2) * 7 - 0.5, 0.5 + r * 1.1, -rnd(i, 3) * 3 + 0.6); } mp.needsUpdate = true; motes.material.opacity = bloom;
      const a = clamp(since / 0.26); arc.visible = since >= 0 && a < 1; arc.rotation.z = 2.2 - a * 3.4; arc.scale.setScalar(0.8 + a * 1.5); arc.material.opacity = (1 - a) * 0.75;
      bits.tick(dt, 0.04);
      orbit += ((mouse.on ? mouse.x - 0.5 : Math.sin(t * 0.25) * 0.3) - orbit) * Math.min(1, dt * 3);
      camera.position.set(3 + orbit * 3.4, 2.5, 6.6); camera.lookAt(3 + orbit * 0.5, 0.75, -1.4);
    },
  };
}

// ---- boss ghosts ----
async function ghosts() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1.7, 0.1, 70);
  scene.background = new THREE.Color('#04090c'); scene.fog = new THREE.Fog('#061015', 9, 22);
  const [wi, si, ai, frame] = await Promise.all(['warden', 'steve', 'alex', 'box'].map(n => picture(`assets/tex/${n}.png`)));
  const floor = [];
  for (let x = -11; x < 12; x++) for (let z = -9; z < 7; z++) { const q = rnd(x, z, 1); floor.push([x, -0.5, z, q > 0.45 ? 'sculk' : q > 0.2 ? 'deepslate_tiles' : 'cobbled_deepslate']); if (z < -5 && rnd(x, z, 2) > 0.3 || z === -9) for (let y = 0; y < 2 + rnd(x, z, 3) * 5; y++) floor.push([x, y + 0.5, z, rnd(x, y, z) > 0.75 ? 'sculk' : 'deepslate_bricks']); }
  for (const x of [-6, 6]) for (let y = 0; y < 7; y++) floor.push([x, y + 0.5, -4, y === 0 || y === 6 ? 'polished_deepslate' : 'deepslate_bricks']);
  scene.add(blocks(floor), new THREE.HemisphereLight('#8fc4d2', '#13262e', 1.5));
  sun(scene, '#bfe9f2', 2.2, [4, 10, 7], 9, 2048);
  for (const x of [-4.6, 4.6]) { const l = new THREE.PointLight('#43e0e8', 26, 9, 1.7); l.position.set(x, 1.6, -3); scene.add(l); }

  // Boxes with the skin of the game's own models. All sizes in pixels, 16 to a block.
  const skin = (map, tw, th, mat) => (w, h, d, u, v) => {
    const g = new THREE.BoxGeometry(w / 16, h / 16, d / 16), uv = g.attributes.uv;
    [[u + d + w, v + d, d, h], [u, v + d, d, h], [u + d, v, w, d], [u + d + w, v, w, d], [u + d, v + d, w, h], [u + d * 2 + w, v + d, w, h]].forEach(([a, b, x, y], f) => [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([p, q], i) => uv.setXY(f * 4 + i, (a + p * x) / tw, 1 - (b + q * y) / th)));
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  };
  const limb = (mesh, x, y, z, down) => { const j = new THREE.Group(); j.position.set(x / 16, y / 16, z / 16); mesh.position.y = -down / 16; j.add(mesh); return j; };
  const skins = [si, ai].map(sharp), pale = document.createElement('canvas'); pale.width = pale.height = 64;
  { const g = pale.getContext('2d'); g.filter = 'saturate(.45)'; g.drawImage(si, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#d6ecffa0'; g.fillRect(0, 0, 64, 64); }
  function player(map, pale) {
    const mat = new THREE.MeshLambertMaterial(pale ? { map, transparent: true, opacity: 0.55, color: '#dcefff', emissive: '#a9d6ff', emissiveMap: map, emissiveIntensity: 0.75 } : { map, alphaTest: 0.1 }), b = skin(map, 64, 64, mat), g = new THREE.Group(), body = new THREE.Group();
    const head = limb(b(8, 8, 8, 0, 0), 0, 24, 0, -4), ra = limb(b(4, 12, 4, 40, 16), -6, 22, 0, 4), la = limb(b(4, 12, 4, 32, 48), 6, 22, 0, 4), rl = limb(b(4, 12, 4, 0, 16), -2, 12, 0, 6), ll = limb(b(4, 12, 4, 16, 48), 2, 12, 0, 6), chest = b(8, 12, 4, 16, 16); chest.position.y = 18 / 16;
    if (!pale) { const s = item('sword'); s.scale.setScalar(0.85); s.position.set(0, -0.68, 0.42); s.rotation.set(0, Math.PI / 2, 0.1); ra.add(s); } else g.traverse(o => { o.castShadow = false; });
    body.add(head, ra, la, rl, ll, chest); g.add(body); g.scale.setScalar(0.94); scene.add(g);
    return { g, body, head, ra, la, rl, ll, mat };
  }
  const steve = player(skins[0]), alex = player(skins[1]), ghost = player(sharp(pale), true); ghost.g.traverse(o => { o.castShadow = false; });
  const wmap = sharp(wi), wmat = new THREE.MeshLambertMaterial({ map: wmap, alphaTest: 0.1, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: wmap, emissiveIntensity: 0.75 }), wb = skin(wmap, 128, 128, wmat);
  const boss = new THREE.Group(), trunk = new THREE.Group(), chest = wb(18, 21, 11, 0, 0), wh = limb(wb(16, 16, 10, 0, 32), 0, 34, 0, -8), wr = limb(wb(8, 28, 8, 44, 50), -13, 34, 0, 14), wl = limb(wb(8, 28, 8, 0, 58), 13, 34, 0, 14), lr = limb(wb(6, 13, 6, 76, 48), -6, 13, 0, 6.5), ll = limb(wb(6, 13, 6, 76, 76), 6, 13, 0, 6.5);
  chest.position.y = 23.5 / 16; trunk.add(chest, wh, wr, wl);
  const ear = (u, v, x) => { const g = new THREE.PlaneGeometry(1, 1), uv = g.attributes.uv; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([p, q], i) => uv.setXY(i, (u + p * 16) / 128, 1 - (v + q * 16) / 128)); const m = new THREE.Mesh(g, wmat); m.position.set(x, 1, 0); wh.add(m); };
  ear(52, 32, -1); ear(58, 0, 1);
  boss.add(trunk, lr, ll); boss.scale.setScalar(1.12); scene.add(boss);
  const dust = chips(scene, 'sculk', 80, 0.11), poof = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#dff4ff', size: 0.09, transparent: true, depthWrite: false })), PN = 34;
  poof.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PN * 3), 3)); poof.frustumCulled = false; scene.add(poof);

  const DIES = 3.1, RISES = 4.1, WINS = 13.6, LOOP = 17.5; let slammed = false, fell = false, ghostAt = V(), want = V(), cam = 0;
  const pose = (p, x, z, face, t, busy, hop) => { p.g.position.set(x, hop, z); p.g.rotation.y = face; const w = Math.sin(t * 9) * 0.6 * busy; p.rl.rotation.x = w; p.ll.rotation.x = -w; p.la.rotation.x = w * 0.7; };
  const chop = (p, a) => { p.ra.rotation.x = -0.4 - Math.sin(clamp(a) * Math.PI) * 1.7; };
  return {
    scene, camera, still: 9, size: lens(camera, 34),
    tick(dt, time, mouse) {
      const t = time % LOOP, dead = t > DIES, up = t > RISES && t < WINS + 0.9, won = t > WINS;
      if (t < 0.2) { slammed = fell = false; ghostAt.set(-1.6, 0.4, 2); }
      // The boss.
      const beat = t < DIES + 1 ? t - DIES + 0.55 : (t - 6) % 2.7, raise = won ? 0 : beat > 0 && beat < 0.55 ? ease(beat / 0.45) : beat >= 0.55 && beat < 0.9 ? 1 - (beat - 0.55) / 0.12 : 0, low = !won && beat >= 0.55 && beat < 1.1 ? Math.sin((beat - 0.55) / 0.55 * Math.PI) : 0;
      const sway = Math.sin(t * 1.8) * 0.07, look = dead && !won ? 0.75 : -0.55;
      wr.rotation.x = wl.rotation.x = -Math.max(0, raise) * 2.5 - low * 0.6 + sway; trunk.rotation.x = low * 0.42; wh.rotation.set(sway, Math.sin(t * 0.9) * 0.2, sway);
      boss.rotation.y += (look - boss.rotation.y) * Math.min(1, dt * 3); const down = won ? ease((t - WINS) / 0.9) : 0; boss.position.set(0, -down * 0.2, -1.4); boss.rotation.x = -down * 1.45; boss.visible = t < WINS + 2.2; boss.scale.setScalar(1.12 * (1 - ease((t - WINS - 1.5) / 0.7)) + 0.001);
      if (low > 0.2 && !slammed) { slammed = true; dust.burst(dead ? 1.9 : -1.6, 0.1, 0.6, 16, 3.5, 0.5, 2.5); } if (low === 0) slammed = false;
      // The one who stays alive, and the one who does not.
      const ah = (t * 0.9 + 0.35) % 1, sh = t * 0.95 % 1, ax = 2.1 + Math.sin(t * 0.8) * 0.9, az = 0.9 + Math.cos(t * 0.63) * 0.7;
      pose(alex, ax, az, Math.atan2(-ax, -1.4 - az), t, won ? 0 : 0.8, won ? Math.abs(Math.sin(t * 6)) * 0.35 : Math.max(0, Math.sin(ah * Math.PI * 2)) * 0.28); chop(alex, won ? 0.4 : ah * 3 - 1.3); if (won) { alex.la.rotation.x = -2.8; alex.ra.rotation.x = -2.8; alex.g.rotation.y = 0; }
      const back = t > WINS + 0.9, drop = dead ? ease((t - DIES) / 0.45) : 0;
      if (!dead) { pose(steve, -1.9 + Math.sin(t * 0.9) * 0.6, 0.9, 2.35, t + 1, 0.8, Math.max(0, Math.sin(sh * Math.PI * 2)) * 0.28); chop(steve, sh * 3 - 1.3); steve.body.rotation.z = 0; steve.g.visible = true; }
      else if (!back) { steve.g.position.y = 0; steve.body.rotation.z = drop * 1.5; steve.body.position.y = drop * 0.14; steve.g.visible = t < RISES + 0.2; }
      else { steve.body.rotation.z = steve.body.position.y = 0; steve.g.visible = true; pose(steve, ghostAt.x, 1.4, 0, t, 0, Math.abs(Math.sin(t * 6 + 1)) * 0.3); steve.la.rotation.x = steve.ra.rotation.x = -2.8; }
      const hurt = !dead ? 0 : clamp(1 - (t - DIES) / 0.8); steve.mat.color.setRGB(1, 1 - hurt * 0.65, 1 - hurt * 0.65);
      const flinch = !won && (ah * 3 - 1.3 > 0.4 && ah * 3 - 1.3 < 0.8); wmat.color.set(flinch || down > 0 && down < 1 ? '#ff9a90' : '#ffffff');
      // The ghost flies where you point. Left alone it circles the fight.
      ghost.g.visible = up;
      if (up) {
        if (mouse.on) want.set((mouse.x - 0.5) * 8, clamp((0.8 - mouse.y) * 4.2, 0.1, 3), 1.3); else { const a = (t - RISES) * 0.55 + 3.6; want.set(Math.cos(a) * 3.3, 1.35 + Math.sin(t * 1.3) * 0.35, 0.9 + Math.sin(a) * 1.3); }
        const old = ghostAt.x; ghostAt.lerp(want, 1 - Math.exp(-dt * 1.9)); const lean = clamp((ghostAt.x - old) / Math.max(dt, 0.001) * 0.12, -0.5, 0.5);
        ghost.g.position.copy(ghostAt); ghost.g.position.y += Math.sin(t * 2.1) * 0.08; ghost.body.rotation.z = -lean; ghost.g.rotation.y = Math.atan2(-ghostAt.x, -1.4 - ghostAt.z) + 0; ghost.rl.rotation.x = 0.35 + Math.sin(t * 2) * 0.1; ghost.ll.rotation.x = 0.2 - Math.sin(t * 2) * 0.1; ghost.ra.rotation.x = ghost.la.rotation.x = -0.25 + Math.sin(t * 1.6) * 0.12;
        ghost.mat.opacity = 0.6 * ease((t - RISES) / 0.8) * (1 - ease((t - WINS - 0.4) / 0.5));
      }
      const pp = poof.geometry.attributes.position; for (let i = 0; i < PN; i++) { const r = (t * 0.45 + rnd(i, 1)) % 1; pp.setXYZ(i, ghostAt.x + (rnd(i, 2) - 0.5) * 0.7 * (1 + r), ghostAt.y + 0.7 - r * 1.1, ghostAt.z + (rnd(i, 3) - 0.5) * 0.7); } pp.needsUpdate = true; poof.visible = up; poof.material.opacity = 0.5 * ghost.mat.opacity;
      dust.tick(dt, 0.05);
      cam += ((mouse.on ? (mouse.x - 0.5) * 0.7 : Math.sin(time * 0.2) * 0.4) - cam) * Math.min(1, dt * 2);
      camera.position.set(cam * 2.4, 2.5, 9.2); camera.lookAt(cam * 0.3, 1.75, -0.6);
    },
    // The box at the edge of the screen: who is down, and for how long.
    over(c, w, h, time) {
      const t = time % LOOP, a = Math.min(ease((t - DIES - 0.4) / 0.3), 1 - ease((t - WINS - 0.6) / 0.3)); if (a <= 0) return;
      const k = w > 520 ? 2 : 1.5, bw = 104 * k, bh = 26 * k, x = w - (bw + 14) * a, y = h * 0.14, e = 4;
      c.imageSmoothingEnabled = false;
      for (const [sx, sw, dx, dw] of [[0, e, 0, e * k], [e, 100 - 2 * e, e * k, bw - 2 * e * k], [100 - e, e, bw - e * k, e * k]]) for (const [sy, sh, dy, dh] of [[0, e, 0, e * k], [e, 38 - 2 * e, e * k, bh - 2 * e * k], [38 - e, e, bh - e * k, e * k]]) c.drawImage(frame, sx, sy, sw, sh, x + dx, y + dy, dw, dh);
      c.drawImage(si, 8, 8, 8, 8, x + 5 * k, y + 5 * k, 16 * k, 16 * k); c.drawImage(si, 40, 8, 8, 8, x + 5 * k, y + 5 * k, 16 * k, 16 * k);
      c.font = `${8 * k}px ${FONT}`; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('Steve', x + 26 * k, y + 13.5 * k); c.fillStyle = '#dcebf5'; c.textAlign = 'right'; c.fillText(Math.max(1, Math.ceil(20 - (t - DIES))) + 's', x + bw - 6 * k, y + 13.5 * k); c.textAlign = 'left';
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
          if (f > 0.02) { const q = (7 + fresh * 9) * (z / 9), g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, col); g.addColorStop(1, '#0000'); c.globalAlpha = (0.3 + fresh * 0.4) * f * tw; c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }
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
        c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.globalAlpha = ease(turn); c.drawImage(p, hold(at[0], w, pw), hold(at[1], h, ph), pw, ph); c.globalAlpha = 1;
      }
      const g = c.createLinearGradient(0, h - 74, 0, h); g.addColorStop(0, '#0000'); g.addColorStop(1, '#000c'); c.fillStyle = g; c.fillRect(0, h - 74, w, 74);
      c.font = `16px ${FONT}`; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.fillText(PAGES[page][0], 18, h - 18);
      PAGES.forEach((_, i) => { c.fillStyle = i === page ? '#fff' : '#fff5'; c.fillRect(w - 18 - (PAGES.length - i) * 14, h - 27, 8, 8); });
    },
  };
}

const ALL = { mining, foraging, stargazing, ghosts, book };
export function startFeatures(root) {
  for (const c of root.querySelectorAll('canvas[data-show]')) show(c, ALL[c.dataset.show], c.dataset.show === 'stargazing' || c.dataset.show === 'book');
}
