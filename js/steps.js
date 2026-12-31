// The way up: every step is a wall of real blocks that runs through its own colours from the bottom to the top.
import * as THREE from '../vendor/three.module.min.js';
import { PALETTES } from './bits.js';
import { clamp, ease, matter, rnd, show, tileCanvas } from './mini.js';

const FAR = 1500, GLOWS = new Set(['magma', 'shroomlight', 'crying_obsidian', 'honeycomb_block']);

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
  layout(); addEventListener('resize', layout); document.fonts?.ready.then(layout);

  show(canvas, () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), o = new THREE.Object3D(), tint = new THREE.Color();
    scene.add(new THREE.HemisphereLight('#c3d2f5', '#2a2230', 1.0));
    const key = new THREE.DirectionalLight('#ffe2bd', 2.15); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 1.2; key.shadow.radius = 4;
    const hand = new THREE.PointLight('#ffd9a0', 0, 260, 0);
    scene.add(key, key.target, hand);
    let cells = [], meshes = [], born = 0, W = 0, H = 0;

    // Dark seams where a neighbour stands further out: the corner shading of the game, but for blocks that move.
    const seams = m => {
      m.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 near; varying vec4 vNear; varying vec2 vFace; varying float vFront;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNear = near; vFace = uv; vFront = step(.5, normal.z);');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vNear; varying vec2 vFace; varying float vFront;').replace('#include <map_fragment>', `#include <map_fragment>
          vec4 dist = vec4(vFace.x, 1. - vFace.x, vFace.y, 1. - vFace.y), reach = clamp(vNear, 0., 1.);
          vec4 dark = reach * .62 * exp(-dist * 5.5); diffuseColor.rgb *= mix(1., (1. - dark.x) * (1. - dark.y) * (1. - dark.z) * (1. - dark.w), vFront);
          vec2 rim = min(vFace, 1. - vFace); diffuseColor.rgb *= mix(1., .82 + .18 * smoothstep(0., .07, min(rim.x, rim.y)), vFront);`);
      };
      return m;
    };

    function build() {
      for (const m of meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
      meshes = []; cells = [];
      const base = list.getBoundingClientRect(), kinds = {}, grid = new Map(), phone = innerWidth < 820;
      items.forEach((li, col) => {
        const r = li.querySelector('.stack').getBoundingClientRect(), pal = PALETTES[li.dataset.blocks];
        const n = Math.max(1, Math.round(r.width / (phone ? 32 : 48))), s = r.width / n, rows = Math.round(r.height / s), x0 = r.left - base.left, foot = base.top - r.bottom;
        for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) for (let k = 0; k < (j === rows - 1 && !phone ? 3 : 1); k++) {
          const f = rows > 1 ? j / (rows - 1) : 1, mix = (rnd(i + col * 9, j, 3) - 0.5) * 1.5 * (j === rows - 1 ? 0.3 : 1);
          const name = pal[Math.round(clamp(f * (pal.length - 1) + mix, 0, pal.length - 1))];
          const c = { x: x0 + (i + 0.5) * s, y: foot + (j + 0.5) * s, s, k, name, col, j, f, rest: k ? 0 : (rnd(i, j, col) ** 2) * s * 0.34, z: 0, v: 0, slot: 0, wait: phone ? col * 0.15 + j * 0.03 : col * 0.16 + j * 0.07 + rnd(i, j, 8) * 0.12, seed: rnd(i, j, 5) * 6.28 };
          c.at = [Math.round(c.x / s), Math.round(-foot / s) * 0 + j, phone ? col : Math.round(foot / 8)].join();
          if (!k) grid.set(c.at, c);
          cells.push(c); (kinds[name] ??= []).push(c);
        }
      });
      for (const c of cells) if (!c.k) { const [a, b, q] = c.at.split(',').map(Number), g = (x, y) => grid.get([x, y, q].join()); c.around = [g(a - 1, b), g(a + 1, b), g(a, b - 1), g(a, b + 1)]; }
      for (const [name, all] of Object.entries(kinds)) {
        const geo = new THREE.BoxGeometry(1, 1, 1), m = new THREE.InstancedMesh(geo, seams(matter(name)), all.length);
        geo.setAttribute('near', new THREE.InstancedBufferAttribute(new Float32Array(all.length * 4), 4));
        all.forEach((c, i) => { c.mesh = m; c.slot = i; m.setColorAt(i, tint.setScalar(1)); });
        m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); meshes.push(m);
      }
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
        for (const c of cells) {
          const d2 = mouse.on ? (c.x - mx) ** 2 + (c.y - my) ** 2 : 1e9, push = Math.exp(-d2 / (c.s * c.s * 4.5));
          const want = c.k ? 0 : c.rest + Math.sin(t * 0.9 + c.seed + c.x * 0.006) * c.s * 0.1 + push * c.s * 1.25;
          c.v = (c.v + (want - c.z) * 120 * dt) * Math.exp(-dt * 11); c.z += c.v * dt;
        }
        for (const c of cells) {
          const a = clamp((born - c.wait) / 0.55), up = a < 1 ? 1 - (1 - a) ** 3 : 1;
          o.position.set(c.x, c.y - (1 - up) * c.s * 2.2, c.z - c.s / 2 - c.k * c.s); o.scale.setScalar(c.s * Math.max(0.001, up)); o.updateMatrix(); c.mesh.setMatrixAt(c.slot, o.matrix);
          // A slow light climbs the steps, from the first to the last.
          const lift = Math.exp(-(((c.x / W) * 0.7 + (-c.y < H ? 1 + c.y / H : 0) * 0.5 - wave) ** 2) * 60) * 0.42;
          const foot = 0.42 + 0.58 * ease((c.y + H) / (c.s * 3.2) + 0.12), pulse = GLOWS.has(c.name) ? 1 + 0.22 * Math.sin(t * 1.7 + c.seed) : 1;
          c.mesh.setColorAt(c.slot, tint.setScalar((0.9 + rnd(c.x, c.j, 2) * 0.16) * (innerWidth < 820 ? 1 : foot) * (1 + lift) * pulse));
          if (!c.k) { const q = c.mesh.geometry.attributes.near; q.setXYZW(c.slot, ...c.around.map(b => b ? (b.z - c.z) / (c.s * 0.3) : 0)); }
        }
        for (const m of meshes) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.near.needsUpdate = true; }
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
  });
}
