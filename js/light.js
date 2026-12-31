// Light you can see in the air. The finished picture is looked at once more: where the sky is open or
// something glows, light runs outwards from it. Whatever is in the way leaves a gap, and so does the cursor.
import * as THREE from '../vendor/three.module.min.js';

const VERT = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const HAND = `uniform vec2 hand; uniform float handR, asp;
  float open(vec2 p){ vec2 d = (p - hand) * vec2(asp, 1.); return smoothstep(handR * .55, handR, length(d)); }`;

export function makeLight(renderer, phone = false) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene();
  quad.frustumCulled = false; sc.add(quad);
  const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const main = rt({ depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }), mask = rt(), raysA = rt(), raysB = rt(), bloomA = rt(), bloomB = rt();
  const hand = { value: new THREE.Vector2(-9, -9) }, handR = { value: 0 }, asp = { value: 1 };
  const shared = { hand, handR, asp };
  const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const sunP = { value: new THREE.Vector2() }, sunI = { value: 0 }, lampP = { value: new THREE.Vector2() }, lampI = { value: 0 };

  // Ambient occlusion: from the depth of the picture, find corners and gaps that little light from the sky gets into.
  const aoA = rt({ format: THREE.RGFormat }), aoB = rt({ format: THREE.RGFormat }), lens = { value: new THREE.Vector4() }, nf = { value: new THREE.Vector2() }, aoR = { value: 1.7 }, aoFar = { value: new THREE.Vector2(45, 120) }, aoI = { value: 1 };
  const mAO = mat(`varying vec2 u; uniform sampler2D dep; uniform vec4 lens; uniform vec2 nf, px, aoFar; uniform float aoR;
    float zed(vec2 p){ return nf.x * nf.y / (nf.y - (nf.y - nf.x) * texture2D(dep, p).x); }
    vec3 pos(vec2 p){ float z = zed(p); return vec3((p * 2. - 1. + lens.zw) / lens.xy * z, -z); }
    void main(){
      vec3 P = pos(u); float z = -P.z;
      if (z > aoFar.y) { gl_FragColor = vec4(1., z, 0., 1.); return; }
      vec3 r = pos(u + vec2(px.x, 0.)) - P, l = P - pos(u - vec2(px.x, 0.)), t = pos(u + vec2(0., px.y)) - P, b = P - pos(u - vec2(0., px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      vec2 R = min(aoR * .5 * lens.xy / z, vec2(.22)); float s = 0., j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      const int N = ${phone ? 10 : 14};
      for (int i = 0; i < N; i++) {
        float k = (float(i) + j) / float(N), a = float(i) * 2.399963 + j * 6.2832;
        vec3 v = pos(clamp(u + vec2(cos(a), sin(a)) * R * k, 0., 1.)) - P; float d = length(v);
        s += max(0., dot(v, n) / (d + .02) - .06 - z * .0008) * max(0., 1. - d * d / (aoR * aoR));
      }
      gl_FragColor = vec4(mix(clamp(1. - s / float(N) * 2.6, 0., 1.), 1., smoothstep(aoFar.x, aoFar.y, z)), z, 0., 1.);
    }`, { dep: { value: main.depthTexture }, lens, nf, aoR, aoFar, px: { value: new THREE.Vector2() } });
  const mSoft = mat(`varying vec2 u; uniform sampler2D pic; uniform vec2 dir;
    void main(){ vec2 c = texture2D(pic, u).xy; float s = c.x, w = 1.;
      for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture2D(pic, u + dir * float(i)).xy; float k = exp(-float(i * i) * .12) * max(0., 1. - abs(q.y - c.y) / (.15 + c.y * .025)); s += q.x * k; w += k; }
      gl_FragColor = vec4(s / w, c.y, 0., 1.); }`, { pic: { value: null }, dir: { value: new THREE.Vector2() } });

  // rgb: things that glow by themselves. a: open sky, brightest around the sun.
  const mMask = mat(`varying vec2 u; uniform sampler2D pic, dep; uniform vec2 sunP; uniform float asp;
    void main(){
      vec3 c = texture2D(pic, u).rgb; float l = max(c.r, max(c.g, c.b)), sky = step(.99999, texture2D(dep, u).x);
      vec2 d = (u - sunP) * vec2(asp, 1.); float r = length(d);
      float halo = exp(-r * r * 30.) * 1.5 + .07 / (1. + r * r * 14.);
      gl_FragColor = vec4(min(c * smoothstep(1., 1.7, l), 6.), sky * halo);
    }`, { pic: { value: main.texture }, dep: { value: main.depthTexture }, sunP, asp });
  const mRays = mat(`varying vec2 u; uniform sampler2D pic; uniform vec2 sunP, lampP; uniform float sunI, lampI; ${HAND}
    float dither(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main(){
      const int N = ${phone ? 26 : 34}; float j = dither(gl_FragCoord.xy), s = 0., w = 0., k = 1.; vec3 g = vec3(0.);
      vec2 a = (sunP - u) * .96 / float(N), b = (lampP - u) * .9 / float(N);
      for (int i = 0; i < N; i++) {
        float t = float(i) + j; vec2 p = u + a * t, q = u + b * t;
        vec2 e = clamp(p, .002, .998);
        s += texture2D(pic, e).a * open(p) * k;
        vec2 o = step(vec2(0.), q) * step(q, vec2(1.));
        g += texture2D(pic, q).rgb * o.x * o.y * open(q) * k;
        w += k; k *= ${phone ? '.957' : '.967'};
      }
      gl_FragColor = vec4(g / w * lampI, s / w * sunI * 1.5 * exp(-length((u - sunP) * vec2(asp, 1.)) * 2.1));
    }`, { pic: { value: mask.texture }, sunP, lampP, sunI, lampI, ...shared });
  const mBlur = mat(`varying vec2 u; uniform sampler2D pic; uniform vec2 dir;
    void main(){ gl_FragColor = texture2D(pic, u) * .204 + (texture2D(pic, u + dir * 1.41) + texture2D(pic, u - dir * 1.41)) * .304 + (texture2D(pic, u + dir * 3.29) + texture2D(pic, u - dir * 3.29)) * .094; }`, { pic: { value: null }, dir: { value: new THREE.Vector2() } });
  const mEnd = mat(`varying vec2 u; uniform sampler2D pic, rays, bloom, occ; uniform vec3 sunC, veilC; uniform float dim, veil, aoI; ${HAND}
    vec3 film(vec3 x){ x *= .82; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main(){
      vec4 r = texture2D(rays, u); r.a /= 1. + r.a * .9; float o = open(u);
      vec3 c = texture2D(pic, u).rgb;
      float ao = mix(1., texture2D(occ, u).x, aoI * (1. - smoothstep(.9, 1.6, max(c.r, c.g)))); c *= mix(vec3(ao), vec3(1.), .12 * vec3(.2, .5, 1.) * (1. - ao));
      c = c * (1. - .1 * r.a) + sunC * r.a + r.rgb * .55 + texture2D(bloom, u).rgb * mix(.35, 1., o) * .55;
      vec2 v = (u - .5) * vec2(1.05, 1.); c *= 1. - dot(v, v) * .85;
      c = mix(c, veilC, veil); c = film(c * dim); float g = dot(c, vec3(.3, .59, .11)); c = mix(vec3(g), c, .93);
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.;
      gl_FragColor = vec4(c, 1.);
    }`, { pic: { value: main.texture }, rays: { value: raysA.texture }, bloom: { value: bloomA.texture }, occ: { value: aoA.texture }, aoI, sunC: { value: new THREE.Color() }, dim: { value: 1 }, veil: { value: 0 }, veilC: { value: new THREE.Color() }, ...shared });

  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam); };
  let w = 4, h = 4, wasLit = true;
  const blur = (a, b, x, y) => {
    mBlur.uniforms.pic.value = a.texture; mBlur.uniforms.dir.value.set(x / a.width, 0); draw(mBlur, b);
    mBlur.uniforms.pic.value = b.texture; mBlur.uniforms.dir.value.set(0, y / a.height); draw(mBlur, a);
  };
  return {
    main, sunP: sunP.value, lampP: lampP.value, sunC: mEnd.uniforms.sunC.value, veilC: mEnd.uniforms.veilC.value, hand: hand.value,
    // r: how far a corner reaches, in blocks. near, far: where it fades out. i: strength
    ao(r, near, far, i) { aoR.value = r; aoFar.value.set(near, far); aoI.value = i; },
    set(o) { if ('sunI' in o) sunI.value = o.sunI; if ('lampI' in o) lampI.value = o.lampI; if ('handR' in o) handR.value = o.handR; if ('veil' in o) mEnd.uniforms.veil.value = o.veil; if ('dim' in o) mEnd.uniforms.dim.value = o.dim; },
    size(W, H, ratio) {
      w = Math.max(2, Math.round(W * ratio)); h = Math.max(2, Math.round(H * ratio)); asp.value = W / H;
      main.setSize(w, h);
      const q = Math.min(1, 480 / Math.min(W, H) / ratio) * 0.75, a = Math.ceil(w * q), b = Math.ceil(h * q);
      for (const t of [aoA, aoB]) t.setSize(Math.ceil(w * 0.55), Math.ceil(h * 0.55));
      for (const t of [mask, raysA, raysB]) t.setSize(a, b);
      for (const t of [bloomA, bloomB]) t.setSize(Math.ceil(a / 2), Math.ceil(b / 2));
    },
    render(scene, camera) {
      renderer.setRenderTarget(main); renderer.render(scene, camera);
      const P = camera.projectionMatrix.elements; lens.value.set(P[0], P[5], P[8], P[9]); nf.value.set(camera.near, camera.far);
      mAO.uniforms.px.value.set(1 / w, 1 / h); draw(mAO, aoA);
      mSoft.uniforms.pic.value = aoA.texture; mSoft.uniforms.dir.value.set(1 / aoA.width, 0); draw(mSoft, aoB);
      mSoft.uniforms.pic.value = aoB.texture; mSoft.uniforms.dir.value.set(0, 1 / aoA.height); draw(mSoft, aoA);
      draw(mMask, mask);
      // No light to draw in the air: leave that step out.
      const lit = sunI.value > 0.004 || lampI.value > 0.004;
      if (lit) { draw(mRays, raysA); blur(raysA, raysB, 1, 1); } else if (wasLit) { renderer.setRenderTarget(raysA); renderer.setClearColor(0, 0); renderer.clear(); renderer.setClearColor(0, 1); }
      wasLit = lit;
      mBlur.uniforms.pic.value = mask.texture; mBlur.uniforms.dir.value.set(1 / mask.width, 0); draw(mBlur, bloomA);
      blur(bloomA, bloomB, 1.6, 1.6); blur(bloomA, bloomB, 3.4, 3.4);
      draw(mEnd, null);
    },
  };
}
