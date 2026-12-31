// Draws the land the worker finds: one box per block column, plus a few boxes per tree.
import * as THREE from '../vendor/three.module.min.js';

const FOG = `uniform vec3 fogC; uniform float fogA, fogB;`;
const LIGHT = `uniform vec3 sun, sunC, skyC, groundC; uniform float lit;
  vec3 shine(vec3 n, float shadow){ return mix(groundC, skyC, n.y * .5 + .5) + sunC * max(0., dot(n, sun)) * mix(1., shadow, lit); }`;

export function makeLand(size, sun, seaColor) {
  const N = size * size, S = 0.25, group = new THREE.Group();
  const u = {
    base: { value: 0 }, time: { value: 0 }, paint: { value: 0 }, lit: { value: 0 }, half: { value: size / 2 },
    sun: { value: new THREE.Vector3(...sun) }, sunC: { value: new THREE.Color('#ffd9ae').multiplyScalar(2.1) }, skyC: { value: new THREE.Color('#6f93a5').multiplyScalar(1.05) }, groundC: { value: new THREE.Color('#1c2a33').multiplyScalar(1.6) },
    fogC: { value: new THREE.Color() }, fogA: { value: 100 }, fogB: { value: 300 }, sea: { value: new THREE.Color(seaColor) },
  };
  const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  cube.setIndex([...cube.index.array].filter((_, i) => i < 18 || i >= 24)); // nobody sees the bottom

  const inst = (count, attrs) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', cube.attributes.position); g.setAttribute('normal', cube.attributes.normal); g.setIndex(cube.index);
    for (const [k, a, n, norm] of attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, n, norm));
    g.instanceCount = count;
    return g;
  };
  const pos = new Float32Array(N * 2), hgt = new Float32Array(N), born = new Float32Array(N).fill(1e9), top = new Uint8Array(N * 3).fill(100), under = new Uint8Array(N * 3).fill(90), shade = new Float32Array(N).fill(-999), ao = new Uint8Array(N).fill(255);
  for (let i = 0; i < N; i++) { pos[i * 2] = (i % size) - size / 2; pos[i * 2 + 1] = Math.floor(i / size) - size / 2; }
  const geo = inst(N, [['aP', pos, 2], ['aH', hgt, 1], ['aB', born, 1], ['aT', top, 3, true], ['aU', under, 3, true], ['aS', shade, 1], ['aO', ao, 1, true]]);

  const GROW = `uniform float time, half0, base; float ease(float t){ t = clamp(t, 0., 1.); return 1. - pow(1. - t, 3.); }`.replace('half0', 'half_');
  u.half_ = u.half;
  const land = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute vec2 aP; attribute float aH, aB, aS, aO; attribute vec3 aT, aU; ${GROW}
      varying vec3 vN, vT, vU; varying float vY, vH, vS, vO, vF; varying vec2 vC; varying vec3 vW; flat varying vec2 vI;
      void main(){
        float k = ease((time - aB) / 1.1), h = max(1., aH + 1. - base) * k;
        vec3 p = vec3(aP.x + position.x + .5, position.y * h, aP.y + position.z + .5);
        vN = normal; vT = aT; vU = aU; vH = h; vY = p.y; vS = aS; vO = aO; vI = aP; vW = p + vec3(0., .001, 0.);
        p.y += base; vY = p.y; vH = base + h; vW = p + vec3(0., .001, 0.); vC = aP; vec4 v = modelViewMatrix * vec4(p, 1.); vF = -v.z; gl_Position = projectionMatrix * v;
        if (k <= 0.) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `${FOG} ${LIGHT} uniform float paint, half_;
      varying vec3 vN, vT, vU; varying float vY, vH, vS, vO, vF; varying vec2 vC; varying vec3 vW; flat varying vec2 vI;
      float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){
        float deep = vH - vY; vec3 b = floor(vW - vN * .01);
        float n = h31(b + 7.);
        vec3 rock = mix(vec3(.36,.37,.39), vec3(.19,.19,.22), smoothstep(14., 34., deep + n * 6.));
        vec3 raw = rock * (.9 + n * .2);
        vec3 col = vN.y > .5 || deep < 1. ? vT : deep < 4. ? vU * (.9 + n * .16) : raw;
        // Colour runs outwards from the middle, over the bare stone.
        float r = length(vC) / (half_ * 1.42), on = smoothstep(0., .08, paint * 1.1 - r - n * .04);
        col = lin(mix(raw, col, on));
        float sh = smoothstep(vS - .6, vS + .4, vY);
        float o = vN.y > .5 ? vO : mix(.75, 1.25, clamp(1. - deep / 60., 0., 1.));
        vec3 c = col * shine(vN, sh) * mix(1., o, lit);
        gl_FragColor = vec4(mix(c, fogC, smoothstep(fogA, fogB, vF)), 1.);
      }`,
  }));
  land.frustumCulled = false;

  // Water: one thin box, darker where the ground is deep below it.
  const wet = new THREE.Mesh(inst(N, [['aP', pos, 2], ['aH', hgt, 1]]), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 aP; attribute float aH; uniform float paint, half_, time; varying vec3 vN; varying float vD, vF, vA; varying vec3 vP;
      void main(){
        float d = 62. - aH, edge = max(abs(aP.x + .5), abs(aP.y + .5));
        vec3 p = vec3(aP.x + position.x + .5, aH + 1. + position.y * max(0., d - .12), aP.y + position.z + .5);
        vN = normal; vD = d; vP = p; vec4 v = modelViewMatrix * vec4(p, 1.); vF = -v.z; gl_Position = projectionMatrix * v;
        vA = smoothstep(0., .1, paint * 1.1 - length(aP) / (half_ * 1.42));
        bool side = abs(normal.y) < .5, rim = side && edge > half_ - 1. && dot(normal.xz, aP + .5) > half_ - 1.;
        if (d < 1. || (side && !rim) || vA <= 0.) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `${FOG} ${LIGHT} uniform vec3 sea; uniform float time; varying vec3 vN; varying float vD, vF, vA; varying vec3 vP;
      void main(){
        vec2 b = floor(vP.xz); float w = (sin(b.x * .31 + b.y * .17 + time * .8) + sin(b.x * -.13 + b.y * .37 - time * .6) + sin(b.x * .07 - b.y * .11 + time * .35)) * .5;
        vec3 c = sea * (skyC * 1.6 + sunC * (.25 + .05 * w)) * mix(1., .45, clamp(vD / 22., 0., 1.));
        gl_FragColor = vec4(mix(c, fogC, smoothstep(fogA, fogB, vF)), vA * mix(.62, .93, clamp(vD / 12., 0., 1.)));
      }`,
  }));
  wet.frustumCulled = false;
  wet.renderOrder = 2;

  let wood = null;
  const woodMat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute vec3 aP, aC; attribute vec2 aW; attribute float aD; uniform float paint, half_; varying vec3 vN, vC; varying float vF, vD, vG;
      void main(){
        float k = clamp((paint * 1.1 - .1 - length(aP.xz) / (half_ * 1.42)) * 9., 0., 1.); k = k * k * (3. - 2. * k);
        vec3 p = aP + vec3(position.x * aW.x, position.y * aW.y, position.z * aW.x) * vec3(k, 1., k); p.y = mix(aP.y - 6., p.y, k);
        vN = normal; vC = aC; vD = aD; vG = position.y; vec4 v = modelViewMatrix * vec4(p, 1.); vF = -v.z; gl_Position = projectionMatrix * v;
        if (k <= 0.) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `${FOG} ${LIGHT} varying vec3 vN, vC; varying float vF, vD, vG;
      void main(){ vec3 c = pow(vC, vec3(2.2)) * shine(vN, 1. - vD) * mix(.72, 1.05, vG); gl_FragColor = vec4(mix(c, fogC, smoothstep(fogA, fogB, vF)), 1.); }`,
  });

  group.add(land, wet);
  group.scale.setScalar(S);
  const upd = (...n) => n.forEach(k => { geo.attributes[k].needsUpdate = true; });
  let goal = 0, instant = false, tall = 100;
  return {
    group, scale: S, get tall() { return tall; },
    aim(sun) { u.sun.value.set(...sun); },
    base(y) { u.base.value = y; },
    reset() { born.fill(1e9); goal = u.paint.value = u.lit.value = 0; upd('aB'); if (wood) { group.remove(wood); wood.geometry.dispose(); wood = null; } },
    chunk({ cx, cz, h }, calm) {
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const i = (cz * 16 + z) * size + cx * 16 + x;
        hgt[i] = Math.max(1, h[z * 16 + x]); born[i] = calm ? -10 : u.time.value + ((x * 7 + z * 13) % 11) * 0.02;
      }
      upd('aH', 'aB'); wet.geometry.attributes.aH.needsUpdate = true;
    },
    done(m, calm) {
      top.set(m.top); under.set(m.under); shade.set(m.shade); ao.set(m.ao);
      upd('aT', 'aU', 'aS', 'aO');
      const n = m.trees.length / 9, p = new Float32Array(n * 3), w = new Float32Array(n * 2), c = new Float32Array(n * 3), d = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const q = m.trees.subarray(i * 9, i * 9 + 9);
        p.set([q[0] - size / 2, q[1], q[2] - size / 2], i * 3); w.set([q[3], Math.max(0.5, q[4])], i * 2); c.set(q.subarray(5, 8), i * 3); d[i] = q[8];
      }
      wood = new THREE.Mesh(inst(n, [['aP', p, 3], ['aW', w, 2], ['aC', c, 3], ['aD', d, 1]]), woodMat);
      wood.frustumCulled = false;
      group.add(wood);
      tall = m.high; goal = 1; instant = calm;
      if (calm) u.paint.value = u.lit.value = 1;
    },
    frame(dt, time, fog) {
      u.time.value = time;
      if (goal && u.paint.value < 1.2) u.paint.value = Math.min(1.2, u.paint.value + dt * 0.42);
      if (goal && u.paint.value > 0.25) u.lit.value = Math.min(1, u.lit.value + dt * 0.8);
      u.fogC.value.copy(fog.color); u.fogA.value = fog.near; u.fogB.value = fog.far;
    },
  };
}
