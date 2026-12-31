// The 3D picture behind the page. First the walk (scenery.js), then the land from a seed, the island and the portal.
import * as THREE from '../vendor/three.module.min.js';
import { buildBlocks, buildInTurns, loadTiles, tileTexture, box, unkey, key } from './blocks.js';
import { makeIsland, makeRock } from './island.js';
import { makeLand } from './land.js';
import { makeLight } from './light.js';
import { makeScenery } from './scenery.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const deg = Math.PI / 180;

// Where the camera stands for each part of the page.
// az: around the island, el: how high, d: how far, at: what it looks at,
// sx / sy: how far the island is moved on screen (0.2 = a fifth of the screen to the right / down)
const LAND_Y = -300;
const VIEWS = {
  // The walk has its own camera. This is only where the view comes down from after it.
  walk: { az: 20, el: 44, d: 190, at: V(0, LAND_Y + 20, 0), sx: 0.1, sy: 0, sky: 'land' },
  world: { az: 38, el: 24, d: 128, at: V(0, LAND_Y + 20, 0), sx: 0.19, sy: 0, sky: 'land' },
  steps: { az: 128, el: -7, d: 76, at: V(0, -3, 0), sx: 0.12, sy: -0.12, sky: 'dusk' },
  nimbus: { az: 232, el: 14, d: 68, at: V(-9, 12, -9), sx: 0.22, sy: 0.03, sky: 'nimbus' },
  dryad: { az: -36, el: 11, d: 64, at: V(-9, 11, 10), sx: 0.22, sy: 0.03, sky: 'dryad' },
  infernal: { az: 46, el: 17, d: 58, at: V(9, 5, 9), sx: 0.22, sy: 0.03, sky: 'infernal' },
  terragolem: { az: 112, el: 10, d: 74, at: V(10, 14, -9), sx: 0.22, sy: 0.02, sky: 'terragolem' },
  gallery: { az: 150, el: 40, d: 70, at: V(0, 0, 0), sx: 0, sy: 0, sky: 'end' },
  download: { az: 366, el: 44, d: 40, at: V(0, 3, 0), sx: 0.2, sy: 0, sky: 'end' },
};
// The air: top, horizon, below. Then the light behind the island: how far to the side of it, how high,
// its colour, how strong the rays are and how strong it lands on the blocks. Last the lamp of that place.
const SKIES = {
  dusk: { air: ['#04080c', '#173a42', '#03070a'], sun: [15, 5, '#ffcf9f', 0.62, 3.1], lamp: [V(10.5, 3, 10.5), 1] },
  land: { air: ['#060b10', '#1d4350', '#04080c'], sun: [-24, 14, '#ffdcb4', 1, 3], lamp: [V(0, LAND_Y, 0), 0] },
  nimbus: { air: ['#050d15', '#2a6175', '#040a10'], sun: [9, 6, '#a9dfee', 0.6, 3], lamp: [V(0.5, 4, 0.5), 0.6] },
  dryad: { air: ['#040a08', '#2c4d33', '#030806'], sun: [-12, 9, '#dfe89a', 0.62, 3], lamp: [V(-8, 9, 12.5), 1] },
  infernal: { air: ['#090304', '#4d1812', '#050202'], sun: [22, 5, '#ff7a4a', 0.45, 2.2], lamp: [V(10.5, 2.4, 10.5), 1.7] },
  terragolem: { air: ['#0b0706', '#573420', '#070403'], sun: [14, 8, '#ffb074', 0.6, 3.1], lamp: [V(10.5, 13, -9.5), 1.2] },
  end: { air: ['#06040c', '#2a1845', '#040208'], sun: [26, 10, '#b48cff', 0.5, 2.2], lamp: [V(0.5, 3, 0.5), 1.6] },
};
const MOTES = { dusk: '#ffd9ae', land: '#ffe0bd', nimbus: '#dff7ff', dryad: '#d6f07e', infernal: '#ff8a3a', terragolem: '#ffbe85', end: '#c792ff' };

export async function startScene(canvas, { calm = false, eyes = 0, open = false, onLand = () => {} } = {}) {
  await loadTiles('assets/tex/blocks.png');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const small = innerWidth < 820, air = makeLight(renderer, small);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 600);
  scene.fog = new THREE.Fog('#173a42', 70, 230);
  // Everything that belongs to the island. The land hangs far below it, so one of the two is always hidden.
  const isle = new THREE.Group();
  scene.add(isle);

  // ---- the walk ----
  const stroll = await makeScenery({ calm, phone: innerWidth < 820 });
  let done = 0;

  // ---- light ----
  const hemi = new THREE.HemisphereLight('#bfe9ee', '#27434a', 0.8);
  const sun = new THREE.DirectionalLight('#ffe2b8', 3.4);
  sun.position.set(34, 46, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 130 });
  sun.shadow.normalBias = 0.06;
  const portalLight = new THREE.PointLight('#a56bff', 0, 26, 1.6);
  portalLight.position.set(0.5, 4.6, 0.5);
  // A soft light that comes along with the camera, so the shaded side never goes dull.
  const fill = new THREE.DirectionalLight('#cfe6f2', 0.5);
  isle.add(portalLight);
  scene.add(hemi, sun, sun.target, fill, fill.target);

  // ---- sky ----
  const skyU = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, stars: { value: 0 }, time: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a,b,c;
      void main(){
        vec3 n = normalize(d); float y = n.y;
        vec3 col = y > 0. ? mix(b, a, smoothstep(0., .34, y)) : mix(b, c, smoothstep(0., .42, -y));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = 10;
  scene.add(sky);
  const sp = [], sk = [];
  for (let i = 0; i < 700; i++) { const y = Math.random() * 1.7 - 0.7, a = Math.random() * 7, q = Math.sqrt(Math.max(0, 1 - y * y)); sp.push(Math.cos(a) * q * 380, y * 380, Math.sin(a) * q * 380); sk.push(Math.random()); }
  const starG = new THREE.BufferGeometry();
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  starG.setAttribute('s', new THREE.Float32BufferAttribute(sk, 1));
  const stars = new THREE.Points(starG, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { stars: skyU.stars, time: skyU.time },
    vertexShader: 'attribute float s; varying float a; uniform float stars, time; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = 1.5 + 3. * s * s; a = stars * (.45 + .4 * sin(time * (.5 + s) + s * 90.)); }',
    fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.95, .93, 1., a); }',
  }));
  stars.renderOrder = -9;
  scene.add(stars);

  // ---- island ----
  // Between the bigger pieces of work the page gets a turn, so it can still scroll.
  const breathe = () => new Promise(r => setTimeout(r));
  await breathe();
  const land = makeIsland();
  await breathe();
  const island = await buildInTurns(land.cells, { lit: true, shadow: true }, breathe);
  await breathe();
  isle.add(island);

  // Lava and water: flat faces with a moving picture.
  const flow = [];
  function liquid(cells, name, color, glow) {
    const tex = tileTexture(name, true), p = [], uv = [], idx = [];
    for (const [x, y, z] of cells) {
      const s = p.length / 3, h = y + 0.86;
      p.push(x, h, z + 1, x + 1, h, z + 1, x + 1, h, z, x, h, z);
      uv.push(x / 2, -z / 2, (x + 1) / 2, -z / 2, (x + 1) / 2, -(z - 1) / 2, x / 2, -(z - 1) / 2);
      idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = glow ? new THREE.MeshBasicMaterial({ map: tex, color }) : new THREE.MeshLambertMaterial({ map: tex, color, transparent: true, opacity: 0.86 });
    isle.add(new THREE.Mesh(g, m));
    flow.push([tex, 0.03, 0.05]);
  }
  liquid(land.lava, 'lava_still', new THREE.Color('#ffb27a').multiplyScalar(3.4), true);
  liquid(land.pond, 'water_still', '#3c8f9e', false);

  // Falls over the edge, fading out at the bottom.
  function fall(x, z, y, w, tall, turn, name, color, alpha) {
    const g = new THREE.PlaneGeometry(w, tall, 1, 8), n = g.attributes.position.count, col = [];
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const t = (g.attributes.position.getY(i) + tall / 2) / tall;
      col.push(c.r, c.g, c.b, alpha * Math.min(1, t * 1.6));
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    const tex = tileTexture(name, true);
    tex.repeat.set(w, tall);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(x, y - tall / 2, z);
    m.rotation.y = turn;
    isle.add(m);
    flow.push([tex, 0, name === 'lava_still' ? 0.35 : 1.3]);
  }
  // Follow the ground outwards until it ends, so a fall always starts at the edge.
  const edge = angle => {
    let r = 8;
    const solid = q => { const x = Math.floor(Math.cos(angle) * q), z = Math.floor(Math.sin(angle) * q); for (let y = -3; y < 4; y++) if (land.cells.has(key(x, y, z))) return true; };
    while (solid(r) && r < 30) r += 0.25;
    return [Math.cos(angle) * (r + 0.35), Math.sin(angle) * (r + 0.35)];
  };
  const lavaEdge = edge(45 * deg), a1 = edge(163 * deg), a2 = edge(200 * deg), a3 = edge(262 * deg);
  fall(lavaEdge[0], lavaEdge[1], 1.7, 2.6, 24, 45 * deg, 'lava_still', new THREE.Color('#ffa766').multiplyScalar(2.6), 1);
  fall(a1[0], a1[1], 1.4, 3, 26, -73 * deg, 'water_flow', '#4b9dab', 0.6);
  fall(a2[0], a2[1], 2, 2, 20, -110 * deg, 'water_flow', '#7db9c6', 0.5);
  fall(a3[0], a3[1], 2, 2.4, 23, 8 * deg, 'water_flow', '#7db9c6', 0.5);

  // ---- soft glows ----
  const gc = document.createElement('canvas');
  gc.width = gc.height = 64;
  const gg = gc.getContext('2d'), grd = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  gg.fillStyle = grd; gg.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(gc);
  const glow = (x, y, z, size, color, opacity) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.position.set(x, y, z); s.scale.setScalar(size); isle.add(s);
    return s;
  };
  glow(10.5, 3, 10.5, 15, '#ff6a1a', 0.16);
  glow(lavaEdge[0], -2, lavaEdge[1], 13, '#ff5a10', 0.14);
  glow(10.5, 13, -9.5, 15, '#ff9a4c', 0.1);
  glow(-8, 9, 12.5, 14, '#ffd98a', 0.08);
  const portalGlow = glow(0.5, 4, 0.5, 14, '#a765ff', 0);

  // ---- portal and the twelve Eyes ----
  const spots = [];
  for (let i = -1; i <= 1; i++) spots.push([i, -2, 0], [2, i, 270], [-i, 2, 180], [-2, -i, 90]);
  spots.sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]));
  const eyeTex = tileTexture('end_portal_frame_eye');
  const eyeMat = new THREE.MeshBasicMaterial({ map: eyeTex, color: new THREE.Color('#d8ffe9').multiplyScalar(1.9) });
  const eyeBoxes = spots.map(([x, z]) => {
    const f = box(1, 0.8125, 1, 'end_portal_frame_side', 'end_portal_frame_top', 'end_stone');
    f.position.set(x + 0.5, 2.406, z + 0.5);
    f.receiveShadow = true;
    isle.add(f);
    const g = new THREE.BoxGeometry(0.5, 0.25, 0.5), uv = g.attributes.uv;
    // The picture has the top of the Eye in the middle and its side at the upper edge.
    for (let q = 0; q < uv.count; q++) {
      const u = uv.getX(q), v = uv.getY(q), t = q >= 8 && q < 16;
      uv.setXY(q, 0.25 + u * 0.5, t ? 0.25 + v * 0.5 : 0.75 + v * 0.25);
    }
    const e = new THREE.Mesh(g, eyeMat);
    e.position.set(x + 0.5, 2.93, z + 0.5);
    isle.add(e);
    return e;
  });
  const portalU = { time: { value: 0 }, open: { value: 0 } };
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.ShaderMaterial({
    uniforms: portalU,
    vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; vec4 p = modelMatrix * vec4(position,1.); w = p.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec2 u; varying vec3 w; uniform float time, open;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23))) * 43758.5453); }
      void main(){
        vec3 col = vec3(.012,.02,.035); vec2 look = w.xz / max(.2, -w.y);
        for (int i = 0; i < 7; i++) {
          float f = float(i), an = f * 1.7, d = 1. + f * .55;
          vec2 p = (u * 3. + look * d * .5); p = mat2(cos(an), -sin(an), sin(an), cos(an)) * p * (3.2 + f * .7) + vec2(0., time * (.1 + .03 * f));
          float s = h(floor(p * 2.) + f * 31.);
          vec3 tint = mix(vec3(.15,.75,.7), vec3(.72,.3,1.), h(floor(p * 2.) + 7.));
          col += step(.86, s) * tint * (.75 - f * .07) * open;
        }
        col += vec3(.16,.05,.3) * open; col *= 1. + .35 * open;
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  portal.rotation.x = -Math.PI / 2;
  portal.position.set(0.5, 2.7, 0.5);
  isle.add(portal);

  // ---- mill on the tower ----
  const mill = new THREE.Group();
  const sails = new Map();
  for (let i = 1; i <= 6; i++) for (const [y, z] of [[i, 0], [-i, 0], [0, i], [0, -i]]) {
    sails.set(key(0, y, z), 'stripped_spruce_log');
    if (i > 1) sails.set(key(0, y + (z ? Math.sign(z) : 0), z + (y ? -Math.sign(y) : 0)), 'white_wool');
  }
  sails.set(key(0, 0, 0), 'copper_block');
  const sail = buildBlocks(sails);
  sail.position.set(0, -0.5, -0.5);
  mill.add(sail);
  mill.position.set(...land.mill);
  isle.add(mill);

  // ---- far islands and mist ----
  const rocks = [[-62, 6, -52, 9, 1], [70, -10, -46, 11, 2], [58, 20, -96, 8, 3], [-96, -16, 12, 12, 4], [88, 10, 50, 8, 5], [-40, -20, 84, 10, 6]].map(([x, y, z, size, s]) => {
    const g = buildBlocks(makeRock(s, size, s === 3 || s === 5 ? 'end' : 'grass'));
    g.position.set(x, y, z);
    isle.add(g);
    return [g, y, s];
  });

  // Soft banks of mist, most of them under the island and a few on the way down to the land.
  const puffs = [], cloudGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 26; i++) {
    const m = new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, fog: false }), s = new THREE.Sprite(m), way = i > 17;
    const w = 44 + (i % 5) * 16;
    s.scale.set(w, w * (way ? 0.4 : 0.26), 1);
    (way ? scene : isle).add(s);
    puffs.push({ s, a: i * 2.4, r: way ? 10 + (i % 3) * 14 : 22 + (i % 6) * 13, y: way ? -60 - (i - 18) * 24 : -30 + (i % 7) * 4.5, v: 0.004 + (i % 3) * 0.003, o: way ? 0.3 : 0.11 + (i % 3) * 0.05 });
  }


  // ---- small things in the air ----
  const N = 260, mp = new Float32Array(N * 3), ms = new Float32Array(N);
  for (let i = 0; i < N; i++) { mp.set([(Math.random() - 0.5) * 64, Math.random() * 44 - 16, (Math.random() - 0.5) * 64], i * 3); ms[i] = Math.random(); }
  const moteG = new THREE.BufferGeometry();
  moteG.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  moteG.setAttribute('s', new THREE.BufferAttribute(ms, 1));
  const moteU = { time: { value: 0 }, dir: { value: 1 }, color: { value: new THREE.Color('#fff') }, px: { value: 1 } };
  const motes = new THREE.Points(moteG, new THREE.ShaderMaterial({
    uniforms: moteU, transparent: true, depthWrite: false,
    vertexShader: `attribute float s; varying float a; uniform float time, dir, px;
      void main(){ vec3 p = position; p.y = mod(p.y + 16. + time * dir * (.5 + s), 44.) - 16.; p.x += sin(time * .4 + s * 40.) * 1.2; p.z += cos(time * .3 + s * 60.) * 1.2;
        vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = px * min(9. / 100. * -v.z, 60. + 90. * s) / -v.z; a = .35 + .55 * sin(time * (.6 + s) + s * 50.); }`,
    fragmentShader: 'varying float a; uniform vec3 color; void main(){ if (a <= 0.) discard; gl_FragColor = vec4(color, a * .85); }',
  }));
  motes.frustumCulled = false;
  scene.add(motes);

  // ---- ability icons as solid pixel blocks ----
  const icons = {};
  async function icon(name) {
    const m = await pixels(name.endsWith('_locked') ? 'locked' : name);
    if (name.endsWith('_locked')) { const lock = await pixels('lock'); lock.visible = true; lock.scale.set(0.72, 0.72, 0.8); lock.position.set(4.6, -4.2, 2.4); m.add(lock); }
    isle.add(m);
    icons[name] = { m, show: 0, big: 0 };
  }
  async function pixels(file) {
    const img = new Image();
    img.src = `assets/icons/${file}.png`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, 16, 16).data, list = [];
    for (let i = 0; i < 256; i++) if (d[i * 4 + 3] > 100) list.push(i);
    const m = new THREE.InstancedMesh(cloudGeo, new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.06 }), list.length);
    const mt = new THREE.Matrix4(), col = new THREE.Color();
    list.forEach((i, q) => {
      const lum = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2], x = i % 16, y = i >> 4, rim = x < 2 || y < 2 || x > 13 || y > 13;
      mt.makeScale(1, 1, rim ? 2.4 : 1.2 + (lum / 765) * 1.6).setPosition(x - 7.5, 7.5 - y, 0);
      m.setMatrixAt(q, mt);
      m.setColorAt(q, col.setRGB(d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255, THREE.SRGBColorSpace));
    });
    m.visible = false;
    return m;
  }
  const SETS = {
    nimbus: [['nimbus_primary', 'nimbus_locked'], V(-10, 24.5, -10)],
    dryad: [['dryad_primary', 'dryad_locked'], V(-9, 22.5, 12)],
    infernal: [['infernal_primary', 'infernal_locked'], V(10, 15, 10)],
    terragolem: [['terragolem_primary', 'terragolem_locked'], V(10, 25.5, -9)],
  };
  await Promise.all(Object.values(SETS).flatMap(s => s[0]).map(icon));

  // ---- eyes and portal state ----
  function setEyes(n, isOpen) {
    eyeBoxes.forEach((e, i) => { e.visible = i < n; });
    const p = isOpen ? 1 : 0;
    portalU.open.value = isOpen ? 1 : 0.1 + 0.012 * n;
    portalLight.intensity = p ? 170 : n * 5;
    portalGlow.material.opacity = p ? 0.75 : n * 0.022;
  }
  setEyes(eyes, open);

  // ---- the land under it all, made from a seed ----
  const landSize = innerWidth < 820 ? 128 : 192, hush = 180 + SKIES.land.sun[0], rise = 33 * deg, landAz = VIEWS.world.az;
  const ground = makeLand(landSize, [0, 1, 0], '#2f7f8f');
  ground.group.position.y = LAND_Y;
  ground.group.visible = false;
  scene.add(ground.group);
  let worker = null, low = 0;
  function grow(seed, at) {
    if (!worker) {
      worker = new Worker(new URL('./land-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: m }) => {
        if (m.kind === 'start') { ground.base(m.base); ground.aim(m.sun); low = m.base; VIEWS.world.az = m.az; }
        if (m.kind === 'chunk') ground.chunk(m, calm);
        if (m.kind === 'done') {
          ground.done(m, calm);
          VIEWS.world.at.y = LAND_Y + (low * 0.35 + 62 * 0.4 + m.high * 0.25) * ground.scale;
          VIEWS.world.d = (landSize < 150 ? 84 : 128) + Math.max(0, m.high - 130) * 0.2;
        }
        onLand(m);
      };
      worker.onerror = e => onLand({ kind: 'error', e });
    }
    ground.reset();
    worker.postMessage({ seed: String(seed), size: landSize, az: landAz, hush, rise, at });
  }

  // ---- camera ----
  const now = { az: 24 - (calm ? 0 : 26), el: 24, d: calm ? 104 : 135, at: V(0, 3, 0), sx: 0, sy: 0.1 };
  const sky3 = SKIES.dusk.air.map(c => new THREE.Color(c)), mote = new THREE.Color(MOTES.dusk);
  let from = 'walk', to = 'walk', mixT = 0, origin = null, spin = 0, spinV = 0, px = 0, py = 0, phone = false, W = 1, H = 1, ratio = 1;

  // How sharp the picture is. Starts at full and goes down only on a device that cannot keep up.
  const SHARP = [1, 0.82, 0.68, 0.56];
  let level = 0, locked = false, helped = false, before = 0;
  const pace = [];
  function size() {
    const w = innerWidth, h = canvas.clientHeight || innerHeight;
    // Phones report a new size each time the address bar slides away. The picture itself stays the same.
    if (w === W && h === H) return;
    W = w; H = h; phone = W < 820;
    fit();
  }
  function fit() {
    ratio = Math.min(devicePixelRatio || 1, phone ? 1.4 : 1.5) * SHARP[level];
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    air.size(W, H, ratio);
    camera.aspect = W / H;
    stroll.size(W, H, ratio);
    moteU.px.value = ratio * (H / 900) * 2.4;
  }
  size();

  const goal = { at: V(0, 0, 0) }, tmp = V(0, 0, 0), c1 = new THREE.Color();
  function view(name) {
    const v = VIEWS[name];
    if (!phone) {
      // Narrow windows see less to the sides, so stand further back.
      return { ...v, d: v.d * Math.max(1, 1.5 / camera.aspect) };
    }
    const own = { walk: [260, 0, -0.1], world: [VIEWS.world.d * 2.05, 0, -0.17], steps: [135, 0, -0.2], download: [66, 0, -0.27], gallery: [110, 0, 0] }[name] || [138, 0, -0.2];
    return { ...v, d: own[0] * Math.max(0.72, 0.47 / camera.aspect), sx: own[1], sy: own[2] };
  }

  // The light follows the view: where it stands, its colour, how strong it is.
  const sunNow = { az: 24 + 193, el: 3, i: 0, p: 3.4, l: 1, c: new THREE.Color('#ffc793'), at: V(10.5, 3, 10.5) }, dir = V(0, 0, 0), lastDir = V(9, 9, 9), c2 = new THREE.Color();
  const hand = { x: 0.5, y: -1, tx: 0.5, ty: -1, r: 0, on: 0 };
  let time = 0, last = performance.now(), paused = false, first = true, far = true, skip = false;
  function frame(t) {
    requestAnimationFrame(frame);
    const raw = (t - last) / 1000, dt = Math.min(0.05, raw);
    last = t;
    if (document.hidden) return;
    if (paused) { chores.shift()?.(); pace.length = 0; return; }
    if (!calm) time += dt;

    // Under about 50 frames a second, go one step less sharp. If two steps do not help, the device has another
    // limit (a phone saving battery stays at 30), so go back to sharp and leave it there.
    // The middle value counts, so a single hiccup changes nothing.
    pace.push(raw);
    if (pace.length === 45) {
      const avg = pace.sort((a, b) => a - b)[22]; pace.length = 0;
      if (!locked && !chores.length) {
        if (level === 0) before = avg;
        if (level === 2 && !helped && avg > before * 0.9) { level = 0; locked = true; fit(); }
        else if (level === 2 && !helped) helped = true;
        else if (avg > 0.0205 && level < SHARP.length - 1) { level++; fit(); }
      }
    }

    const hk = 1 - Math.exp(-dt * 14);
    hand.x += (hand.tx - hand.x) * hk; hand.y += (hand.ty - hand.y) * hk; hand.r += (hand.on - hand.r) * (1 - Math.exp(-dt * 7));
    air.hand.set(hand.x, hand.y); air.set({ handR: 0.001 + hand.r * 0.1 });
    spin += spinV * dt; spinV *= Math.exp(-dt * 2.5);

    // Between the walk and the rest everything goes through a bank of mist.
    const veil = (from === 'walk') !== (to === 'walk') ? Math.max(0, 1 - Math.abs(mixT - 0.5) * 3.4) : 0;
    air.veilC.set('#26323f'); air.set({ veil: Math.min(1, veil * 1.3) });
    if (mixT < 0.5 ? from === 'walk' : to === 'walk') {
      if (!far) stroll.jump();
      stroll.frame(renderer, air, dt, time, done, spin, { x: px, y: py }, hand);
      if (first) canvas.classList.add('ready');
      if (!first) chores.shift()?.();
      first = false; far = true;
      return;
    }
    if (far) { far = false; const v = view('walk'); Object.assign(now, { az: v.az, el: v.el, d: v.d, sx: v.sx, sy: v.sy }); now.at.copy(v.at); skip = true; }

    // Blend the two views we are scrolling between, then follow gently.
    const A = view(from), B = view(to), m = mixT * mixT * (3 - 2 * mixT), L = (a, b) => a + (b - a) * m;
    let az2 = B.az;
    while (az2 - A.az > 180) az2 -= 360;
    while (az2 - A.az < -180) az2 += 360;
    goal.az = L(A.az, az2); goal.el = L(A.el, B.el); goal.d = L(A.d, B.d); goal.sx = L(A.sx, B.sx); goal.sy = L(A.sy, B.sy);
    goal.at.copy(A.at).lerp(B.at, m);
    while (goal.az - now.az > 180) now.az += 360;
    while (goal.az - now.az < -180) now.az -= 360;
    const k = first && calm ? 1 : 1 - Math.exp(-dt * 3.2);
    for (const q of ['az', 'el', 'd', 'sx', 'sy']) now[q] += (goal[q] - now[q]) * k;
    now.at.lerp(goal.at, k);
    if (calm) { Object.assign(now, { az: goal.az, el: goal.el, d: goal.d, sx: goal.sx, sy: goal.sy }); now.at.copy(goal.at); }
    const drift = calm ? 0 : Math.sin(time * 0.12) * 5;
    const az = (now.az + spin + drift + px * 5) * deg, el = (now.el - py * 3) * deg;
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(now.d).add(now.at);
    camera.lookAt(now.at);
    fill.position.copy(camera.position); fill.target.position.copy(now.at);
    camera.setViewOffset(W, H, -now.sx * W, -now.sy * H, W, H);

    sky.position.copy(camera.position); stars.position.copy(camera.position);
    const half = mixT < 0.5 ? A : B, S = SKIES[half.sky], s = S.air, ck = first || skip ? 1 : 1 - Math.exp(-dt * 2.2);
    sky3.forEach((col, i) => col.lerp(c1.set(s[i]), ck));
    skyU.a.value.copy(sky3[0]); skyU.b.value.copy(sky3[1]); skyU.c.value.copy(sky3[2]);
    scene.fog.color.copy(sky3[1]);
    scene.fog.near = now.d + 6; scene.fog.far = now.d + 170;
    hemi.color.copy(sky3[1]).lerp(c1.set('#ffffff'), 0.4);
    hemi.groundColor.copy(sky3[2]).lerp(sky3[1], 0.5);
    const skyName = half.sky;
    mote.lerp(c1.set(MOTES[skyName]), ck);
    moteU.color.value.copy(mote);
    moteU.dir.value = skyName === 'nimbus' ? -1.6 : skyName === 'infernal' ? 2.4 : 0.6;
    skyU.stars.value += ((skyName === 'end' ? 0.9 : skyName === 'dusk' || skyName === 'land' ? 0.4 : 0.15) - skyU.stars.value) * ck;

    // Turn the light to where this part of the page wants it.
    const [off, high, tone, rays, power] = S.sun;
    let want = half.az + 180 + off;
    while (want - sunNow.az > 180) want -= 360;
    while (want - sunNow.az < -180) want += 360;
    sunNow.az += (want - sunNow.az) * ck; sunNow.el += (high - sunNow.el) * ck;
    sunNow.i += (rays - sunNow.i) * ck; sunNow.p += (power - sunNow.p) * ck; sunNow.l += (S.lamp[1] - sunNow.l) * ck;
    sunNow.c.lerp(c1.set(tone), ck); sunNow.at.lerp(S.lamp[0], ck);
    const point = (e, len) => dir.set(Math.sin(sunNow.az * deg) * Math.cos(e), Math.sin(e), Math.cos(sunNow.az * deg) * Math.cos(e)).multiplyScalar(len);
    point(Math.max(sunNow.el, 34) * deg, 66);
    if (dir.distanceTo(lastDir) > 0.7) { lastDir.copy(dir); sun.position.copy(dir); renderer.shadowMap.needsUpdate = isle.visible; }
    sun.color.copy(sunNow.c).lerp(c1.set('#ffffff'), 0.25); sun.intensity = sunNow.p;
    fill.color.copy(sky3[1]).lerp(c1.set('#ffffff'), 0.55);
    camera.updateMatrixWorld();
    tmp.copy(point(sunNow.el * deg, 500)).add(camera.position).project(camera);
    const front = tmp.z < 1 ? 1 : 0;
    air.sunP.set(Math.max(-0.1, Math.min(1.1, tmp.x * 0.5 + 0.5)), Math.max(-0.1, Math.min(1.02, tmp.y * 0.5 + 0.5)));
    tmp.copy(sunNow.at).project(camera);
    const lampOn = tmp.z < 1 && Math.abs(tmp.x) < 1.6 && Math.abs(tmp.y) < 1.6 ? 1 : 0;
    air.lampP.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);
    air.sunC.copy(sunNow.c);
    air.set({ sunI: sunNow.i * front * (phone ? 0.42 : 1), lampI: sunNow.l * lampOn * (open && skyName === 'end' ? 0.6 : 1) });
    skip = false;
    isle.visible = camera.position.y > -190; ground.group.visible = camera.position.y < -90;
    motes.position.y = isle.visible ? 0 : LAND_Y + 24;

    // Things that move by themselves.
    skyU.time.value = portalU.time.value = moteU.time.value = time;
    for (const [tex, vx, vy] of flow) { tex.offset.x = (time * vx) % 1; tex.offset.y = (time * vy) % 1; }
    mill.rotation.x = -time * 0.55;
    for (const c of puffs) {
      const a = c.a + time * c.v;
      c.s.position.set(Math.cos(a) * c.r, c.y + Math.sin(time * 0.2 + c.a) * 0.6, Math.sin(a) * c.r);
      c.s.material.color.copy(sky3[1]).lerp(sunNow.c, 0.18); c.s.material.opacity = c.o * Math.min(1, Math.max(0, c.s.position.distanceTo(camera.position) / 40 - 0.4));
    }
    ground.frame(dt, time, scene.fog);
    for (const [g, y, q] of rocks) g.position.y = y + Math.sin(time * 0.25 + q) * 1.1;
    // Whatever drifts between us and the island shrinks away instead of filling the screen.
    const clear = (o, big = 1) => { const s = Math.min(1, Math.max(0, (o.position.distanceTo(camera.position) / now.d - 0.5) * 4)); o.visible = s > 0.02; if (o.visible) o.scale.setScalar(s * big); };
    for (const [g] of rocks) clear(g);

    // Ability icons above the chosen quarter.
    for (const [o, [names, at]] of Object.entries(SETS)) names.forEach((n, i) => {
      const it = icons[n], want = origin === o && (to === o || from === o) ? 1 : 0;
      it.show += (want - it.show) * (1 - Math.exp(-dt * 6));
      if (calm) it.show = want;
      it.m.visible = it.show > 0.02;
      if (!it.m.visible) return;
      it.bigNow = (it.bigNow || 0) + (it.big - (it.bigNow || 0)) * 0.12;
      const side = i ? 1 : -1, sc = it.show * (0.27 + 0.07 * it.bigNow);
      tmp.set(Math.cos(az), 0, -Math.sin(az)).multiplyScalar(side * 3.5);
      it.m.position.copy(at).add(tmp);
      it.m.position.y += Math.sin(time * 1.4 + i * 2) * 0.35 - (1 - it.show) * 3;
      it.m.rotation.set(0, az + Math.sin(time * 0.9 + i * 1.7) * 0.42 + (1 - it.show) * 3, 0);
      it.m.scale.setScalar(sc);
    });

    air.ao(2.2, 260, 420, 0.8);
    air.render(scene, camera);
    if (first) { first = false; canvas.classList.add('ready'); }
  }

  // ---- get the island and the land ready while you are still walking ----
  // A thing that is drawn for the first time has to be sent to the graphics card, and that takes a moment.
  // Do it one piece per frame in a tiny hidden picture, so nothing stops when you scroll there.
  function prepare() {
    const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), top = scene.children.filter(o => !o.isLight && !o.isGroup && o !== sun.target && o !== fill.target);
    const parts = [...top, ...isle.children.filter(o => !o.isLight), ground.group], all = [...top, ...isle.children, ground.group];
    const drawOnly = part => {
      if (!far) return;
      const seen = all.map(o => o.visible), cull = [], isleOn = isle.visible, auto = renderer.shadowMap.needsUpdate;
      all.forEach(o => { o.visible = o === part || !!o.isLight; }); isle.visible = true; renderer.shadowMap.needsUpdate = false;
      part.traverse(o => { if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } });
      renderer.setRenderTarget(tiny); renderer.render(scene, camera);
      cull.forEach(o => { o.frustumCulled = true; }); all.forEach((o, i) => { o.visible = seen[i]; }); isle.visible = isleOn; renderer.shadowMap.needsUpdate = auto;
    };
    const isleWas = isle.visible, landWas = ground.group.visible;
    isle.visible = ground.group.visible = true;
    renderer.setRenderTarget(tiny);
    const ready = renderer.compileAsync(scene, camera);
    isle.visible = isleWas; ground.group.visible = landWas; renderer.setRenderTarget(null);
    ready.then(() => { chores.push(...parts.map(p => () => drawOnly(p)), () => { tiny.dispose(); }); }, () => {});
  }
  const chores = [() => {}, () => {}, prepare];

  renderer.shadowMap.needsUpdate = true;
  renderer.setRenderTarget(air.main);
  await renderer.compileAsync(stroll.scene, stroll.camera).catch(() => {});
  renderer.setRenderTarget(null);
  last = performance.now();
  requestAnimationFrame(frame);
  addEventListener('resize', size);

  return {
    look(a, b, t) { from = a; to = b; mixT = t; },
    walk(p) { done = Math.min(1, Math.max(0, p)); },
    setOrigin(o) { origin = o; },
    highlight(name, on) { if (icons[name]) icons[name].big = on ? 1 : 0; },
    pointer(x, y) { if (!calm) { px = x; py = y; } },
    drag(dx) { spin += dx; },
    fling(v) { if (!calm) spinV = v; },
    unspin() { spin *= 0.9; if (Math.abs(spin) < 0.05) spin = 0; },
    pause(p) { paused = p; },
    setEyes, grow,
    // Where the cursor is, 0 to 1 from the bottom left. The light goes around it.
    hand(x, y, on) { if (on && hand.r < 0.05) { hand.x = x; hand.y = y; } if (on) { hand.tx = x; hand.ty = y; } hand.on = on ? 1 : 0; },
    info: () => renderer.info.render,
  };
}
