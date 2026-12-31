// The way up: every step is a wall of real blocks that runs through its own colours from the bottom to the top.
import * as THREE from '../vendor/three.module.min.js';
import { PALETTES } from './bits.js';
import { clamp, ease, rnd, show, tileCanvas, tileStack } from './mini.js';

// GLOWS: how strong a block shines by itself. PULSE: these breathe a little.
const FAR = 1500, GLOWS = { shroomlight: 1.1, magma: 0.9, crying_obsidian: 0.5 }, PULSE = new Set(['magma', 'shroomlight', 'crying_obsidian', 'honeycomb_block']);
const NAMES = [...new Set(Object.values(PALETTES).flat())];

export function startSteps(list) {
  const canvas = document.createElement('canvas'), items = [...list.children];
  canvas.className = 'steps-3d'; canvas.setAttribute('aria-hidden', 'true');
  list.append(canvas); list.dataset.touch = '';
  // How many rows each step has. On a phone the wall stands beside the text and is as high as the text.
  const layout = () => {
    const phone = innerWidth < 820, three = !phone && innerWidth <= 1080;
    items.forEach((li, i) => {
      const slot = li.querySelector('.stack');
      if (phone) { slot.style.height = ''; li.style.minHeight = ''; li.style.minHeight = Math.ceil(li.offsetHeight / 32) * 32 + 'px'; return; }
      li.style.minHeight = '';
      const s = li.clientWidth / Math.round(li.clientWidth / 48);
      slot.style.height = (three ? 3 + i % 3 : 4 + i) * s + 'px';
    });
  };
  let wide = innerWidth;
  layout(); addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; layout(); } }); document.fonts?.ready.then(layout);

  return show(canvas, () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), stack = { value: tileStack(NAMES) };
    scene.add(new THREE.HemisphereLight('#c3d2f5', '#2a2230', 1.0));
    const key = new THREE.DirectionalLight('#ffe2bd', 2.15); key.castShadow = true; key.shadow.mapSize.setScalar(innerWidth < 820 ? 1024 : 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 1.2; key.shadow.radius = 4;
    const hand = new THREE.PointLight('#ffd9a0', 0, 260, 0);
    scene.add(key, key.target, hand);
    let cells = [], wall = null, near = null, born = 0, W = 0, H = 0;

    // All blocks are one thing to draw: every block knows its own layer of the stack of pictures.
    // Dark seams where a neighbour stands further out: the corner shading of the game, but for blocks that move.
    const paint = new THREE.MeshLambertMaterial();
    paint.onBeforeCompile = s => {
      s.uniforms.stack = stack;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 near; attribute vec2 pic; varying vec4 vNear; varying vec2 vFace; varying float vFront; flat varying vec2 vPic;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNear = near; vFace = uv; vPic = pic; vFront = step(.5, normal.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray stack; varying vec4 vNear; varying vec2 vFace; varying float vFront; flat varying vec2 vPic;').replace('#include <map_fragment>', `
        vec3 skin = texture(stack, vec3(vFace.x, 1. - vFace.y, vPic.x)).rgb; diffuseColor.rgb *= skin;
        vec4 dist = vec4(vFace.x, 1. - vFace.x, vFace.y, 1. - vFace.y), reach = clamp(vNear, 0., 1.);
        vec4 dark = reach * .62 * exp(-dist * 5.5); diffuseColor.rgb *= mix(1., (1. - dark.x) * (1. - dark.y) * (1. - dark.z) * (1. - dark.w), vFront);
        vec2 rim = min(vFace, 1. - vFace); diffuseColor.rgb *= mix(1., .82 + .18 * smoothstep(0., .07, min(rim.x, rim.y)), vFront);`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += skin * vPic.y;');
    };

    function build() {
      if (wall) { scene.remove(wall); wall.geometry.dispose(); wall.dispose(); }
      cells = [];
      const base = list.getBoundingClientRect(), grid = new Map(), phone = innerWidth < 820;
      items.forEach((li, col) => {
        const r = li.querySelector('.stack').getBoundingClientRect(), pal = PALETTES[li.dataset.blocks];
        const n = Math.max(1, Math.round(r.width / (phone ? 32 : 48))), s = r.width / n, rows = Math.round(r.height / s), x0 = r.left - base.left, foot = base.top - r.bottom;
        for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) for (let k = 0; k < (j === rows - 1 && !phone ? 3 : 1); k++) {
          const f = rows > 1 ? j / (rows - 1) : 1, mix = (rnd(i + col * 9, j, 3) - 0.5) * 1.5 * (j === rows - 1 ? 0.3 : 1);
          const name = pal[Math.round(clamp(f * (pal.length - 1) + mix, 0, pal.length - 1))];
          const c = { x: x0 + (i + 0.5) * s, y: foot + (j + 0.5) * s, s, k, name, col, j, rest: k ? 0 : (rnd(i, j, col) ** 2) * s * 0.34, z: 0, v: 0, wait: phone ? col * 0.15 + j * 0.03 : col * 0.16 + j * 0.07 + rnd(i, j, 8) * 0.12, seed: rnd(i, j, 5) * 6.28 };
          c.at = [Math.round(c.x / s), Math.round(-foot / s) * 0 + j, phone ? col : Math.round(foot / 8)].join();
          if (!k) grid.set(c.at, c);
          cells.push(c);
          c.tone = (0.9 + rnd(c.x, c.j, 2) * 0.16) * (phone ? 1 : 0.42 + 0.58 * ease((c.y + H) / (c.s * 3.2) + 0.12)); c.pulse = PULSE.has(name); c.way = (c.x / W) * 0.7 + (-c.y < H ? 1 + c.y / H : 0) * 0.5;
        }
      });
      for (const c of cells) if (!c.k) { const [a, b, q] = c.at.split(',').map(Number), g = (x, y) => grid.get([x, y, q].join()); c.around = [g(a - 1, b), g(a + 1, b), g(a, b - 1), g(a, b + 1)]; }
      const geo = new THREE.BoxGeometry(1, 1, 1), pic = new Float32Array(cells.length * 2);
      cells.forEach((c, i) => { pic[i * 2] = NAMES.indexOf(c.name); pic[i * 2 + 1] = GLOWS[c.name] || 0; });
      near = new THREE.InstancedBufferAttribute(new Float32Array(cells.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('near', near); geo.setAttribute('pic', new THREE.InstancedBufferAttribute(pic, 2));
      wall = new THREE.InstancedMesh(geo, paint, cells.length); wall.setColorAt(0, new THREE.Color());
      wall.instanceMatrix.setUsage(THREE.DynamicDrawUsage); wall.instanceColor.setUsage(THREE.DynamicDrawUsage);
      wall.castShadow = wall.receiveShadow = true; wall.frustumCulled = false; scene.add(wall);
      key.position.set(W * 0.5 - W * 0.42, H * 0.5, 900); key.target.position.set(W / 2, -H / 2, 0);
      const r = Math.hypot(W, H) / 2 + 40; Object.assign(key.shadow.camera, { left: -r, right: r, top: r * 0.8, bottom: -r * 0.8, near: 10, far: 2600 }); key.shadow.camera.updateProjectionMatrix();
    }

    return {
      scene, camera, still: 6,
      size(w, h) {
        W = w; H = h; layout(); build();
        // The page is the picture plane: a block at depth 0 lands on exactly its own pixels, seen from a little above.
        const ex = w / 2, ey = Math.max(-h * 0.12, -60), n = 100, k = n / FAR;
        camera.position.set(ex, ey, FAR); camera.near = n; camera.far = FAR + 600;
        camera.projectionMatrix.makePerspective(-ex * k, (w - ex) * k, -ey * k, (-h - ey) * k, n, camera.far);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      },
      tick(dt, t, mouse) {
        born += dt;
        const mx = mouse.x * W, my = -mouse.y * H, wave = (t * 0.24) % 1.7 - 0.2;
        hand.position.set(mx, my, 130); hand.intensity += ((mouse.on ? 1.9 : 0) - hand.intensity) * Math.min(1, dt * 7);
        const damp = Math.exp(-dt * 11);
        for (const c of cells) {
          let want = 0;
          if (!c.k) { want = c.rest + Math.sin(t * 0.9 + c.seed + c.x * 0.006) * c.s * 0.1; if (mouse.on) want += Math.exp(-((c.x - mx) ** 2 + (c.y - my) ** 2) / (c.s * c.s * 4.5)) * c.s * 1.25; }
          c.v = (c.v + (want - c.z) * 120 * dt) * damp; c.z += c.v * dt;
        }
        const M = wall.instanceMatrix.array, C = wall.instanceColor.array, N = near.array;
        cells.forEach((c, i) => {
          const a = clamp((born - c.wait) / 0.55), up = a < 1 ? 1 - (1 - a) ** 3 : 1, m = i * 16;
          M[m] = M[m + 5] = M[m + 10] = c.s * Math.max(0.001, up); M[m + 15] = 1;
          M[m + 12] = c.x; M[m + 13] = c.y - (1 - up) * c.s * 2.2; M[m + 14] = c.z - c.s / 2 - c.k * c.s;
          // A slow light climbs the steps, from the first to the last.
          C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = c.tone * (1 + Math.exp(-((c.way - wave) ** 2) * 60) * 0.42) * (c.pulse ? 1 + 0.22 * Math.sin(t * 1.7 + c.seed) : 1);
          if (!c.k) for (let q = 0; q < 4; q++) { const b = c.around[q]; N[i * 4 + q] = b ? (b.z - c.z) / (c.s * 0.3) : 0; }
        });
        wall.instanceMatrix.needsUpdate = wall.instanceColor.needsUpdate = near.needsUpdate = true;
      },
    };
  }, false, () => {
    // Without WebGL: the same colours, flat.
    const pics = {};
    return { size: layout, over(c) {
      const base = list.getBoundingClientRect(), s = innerWidth < 820 ? 32 : 48; c.imageSmoothingEnabled = false;
      items.forEach((li, col) => {
        const r = li.querySelector('.stack').getBoundingClientRect(), pal = PALETTES[li.dataset.blocks], n = Math.round(r.width / s), q = r.width / n, rows = Math.round(r.height / q);
        for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const name = pal[Math.round(clamp(j / Math.max(1, rows - 1) * (pal.length - 1) + (rnd(i + col * 9, j, 3) - 0.5) * 1.5, 0, pal.length - 1))], x = r.left - base.left + i * q, y = r.bottom - base.top - (j + 1) * q; c.drawImage(pics[name] ??= tileCanvas(name), x, y, q + 0.5, q + 0.5); c.fillStyle = `rgba(0,0,0,${0.5 * (1 - j / rows)})`; c.fillRect(x, y, q + 0.5, q + 0.5); }
      });
    } };
  }).ready;
}
