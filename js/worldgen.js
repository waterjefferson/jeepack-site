// Runs Minecraft's terrain noise from a seed, with the settings Jeepack uses.
// The settings (assets/worldgen.json) come from Tectonic, the noise is our own code.

// ---- random numbers, 64 bit ----
const M64 = (1n << 64n) - 1n;
const rotl = (x, k) => ((x << k) | (x >> (64n - k))) & M64;
function mix13(z) {
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & M64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & M64;
  return z ^ (z >> 31n);
}
class Xoro {
  constructor(lo, hi) { if (!(lo | hi)) { lo = 0x9e3779b97f4a7c15n; hi = 0x6a09e667f3bcc909n; } this.a = lo; this.b = hi; }
  static seed(s) { const lo = (s & M64) ^ 0x6a09e667f3bcc909n; return new Xoro(mix13(lo), mix13((lo + 0x9e3779b97f4a7c15n) & M64)); }
  next() {
    const a = this.a; let b = this.b;
    const r = (rotl((a + b) & M64, 17n) + a) & M64;
    b ^= a;
    this.a = rotl(a, 49n) ^ b ^ ((b << 21n) & M64);
    this.b = rotl(b, 28n);
    return r;
  }
  double() { return Number(this.next() >> 11n) * 1.1102230246251565e-16; }
  int(n) {
    const N = BigInt(n);
    let m = (this.next() & 0xffffffffn) * N, l = m & 0xffffffffn;
    if (l < N) { const t = ((1n << 32n) - N) % N; while (l < t) { m = (this.next() & 0xffffffffn) * N; l = m & 0xffffffffn; } }
    return Number(m >> 32n);
  }
  fork() { return [this.next(), this.next()]; }
}

// ---- noise ----
const GRAD = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1], [1, 1, 0], [0, -1, 1], [-1, 1, 0], [0, -1, -1]];
const GX = Float64Array.from(GRAD, g => g[0]), GY = Float64Array.from(GRAD, g => g[1]), GZ = Float64Array.from(GRAD, g => g[2]);
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
class Perlin {
  constructor(r) {
    this.x = r.double() * 256; this.y = r.double() * 256; this.z = r.double() * 256;
    const p = this.p = new Uint8Array(512);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 0; i < 256; i++) { const j = r.int(256 - i), t = p[i]; p[i] = p[i + j]; p[i + j] = t; }
    p.copyWithin(256, 0, 256);
  }
  // step and top are only used by the big 3D noise: it moves in steps from one height to the next.
  at(x, y, z, step = 0, top = 0) {
    x += this.x; y += this.y; z += this.z;
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), p = this.p;
    x -= X; y -= Y; z -= Z;
    const a = p[X & 255], b = p[(X + 1) & 255], y0 = Y & 255, z0 = Z & 255, z1 = (Z + 1) & 255, y1 = (Y + 1) & 255;
    const aa = p[(a + y0) & 255], ab = p[(a + y1) & 255], ba = p[(b + y0) & 255], bb = p[(b + y1) & 255];
    const g = (h, u, v, w) => { h &= 15; return GX[h] * u + GY[h] * v + GZ[h] * w; };
    const v = fade(y);
    if (step) y -= Math.floor((top >= 0 && top < y ? top : y) / step + 1e-7) * step;
    const u = fade(x), w = fade(z), X1 = x - 1, Y1 = y - 1, Z1 = z - 1;
    const c00 = g(p[(aa + z0) & 255], x, y, z), c10 = g(p[(ba + z0) & 255], X1, y, z), c01 = g(p[(ab + z0) & 255], x, Y1, z), c11 = g(p[(bb + z0) & 255], X1, Y1, z);
    const d00 = g(p[(aa + z1) & 255], x, y, Z1), d10 = g(p[(ba + z1) & 255], X1, y, Z1), d01 = g(p[(ab + z1) & 255], x, Y1, Z1), d11 = g(p[(bb + z1) & 255], X1, Y1, Z1);
    const k0 = c00 + u * (c10 - c00), k1 = c01 + u * (c11 - c01), k2 = d00 + u * (d10 - d00), k3 = d01 + u * (d11 - d01);
    const n0 = k0 + v * (k1 - k0), n1 = k2 + v * (k3 - k2);
    return n0 + w * (n1 - n0);
  }
}
const wrap = v => v - Math.floor(v / 33554432 + 0.5) * 33554432;
class Normal {
  constructor([first, amps], r, md5) {
    const n = amps.length, make = () => {
      const [lo, hi] = r.fork(), list = [];
      for (let i = 0; i < n; i++) if (amps[i]) {
        const [a, b] = md5('octave_' + (first + i));
        list.push([new Perlin(new Xoro(lo ^ a, hi ^ b)), 2 ** (first + i), amps[i] * 2 ** (n - 1 - i) / (2 ** n - 1)]);
      }
      return list;
    };
    this.a = make(); this.b = make();
    const used = amps.map((v, i) => (v ? i : -1)).filter(i => i >= 0), span = used.at(-1) - used[0];
    this.f = (1 / 6) / (0.1 * (1 + 1 / (span + 1)));
  }
  at(x, y, z) {
    let s = 0;
    for (const [p, f, w] of this.a) s += w * p.at(wrap(x * f), wrap(y * f), wrap(z * f));
    x *= 1.0181268882175227; y *= 1.0181268882175227; z *= 1.0181268882175227;
    for (const [p, f, w] of this.b) s += w * p.at(wrap(x * f), wrap(y * f), wrap(z * f));
    return s * this.f;
  }
}

// The old 3D noise that roughens hills: two noises, and a third that picks between them.
class Blended {
  constructor(r, o) {
    const make = n => Array.from({ length: n }, () => new Perlin(r));
    this.lo = make(16); this.hi = make(16); this.pick = make(8);
    this.s = 684.412 * o.xz_scale; this.v = 684.412 * o.y_scale; this.fs = o.xz_factor; this.fv = o.y_factor; this.smear = this.v * o.smear_scale_multiplier;
  }
  at(x, y, z) {
    x *= this.s; y *= this.v; z *= this.s;
    const X = x / this.fs, Y = y / this.fv, Z = z / this.fs, st = this.smear / this.fv;
    let m = 0, k = 1, a = 0, b = 0;
    for (let i = 0; i < 8; i++, k /= 2) m += this.pick[i].at(wrap(X * k), wrap(Y * k), wrap(Z * k), st * k, Y * k) / k;
    m = (m / 10 + 1) / 2; k = 1;
    for (let i = 0; i < 16; i++, k /= 2) {
      const p = wrap(x * k), q = wrap(y * k), s = wrap(z * k), e = this.smear * k;
      if (m < 1) a += this.lo[i].at(p, q, s, e, y * k) / k;
      if (m > 0) b += this.hi[i].at(p, q, s, e, y * k) / k;
    }
    return (m <= 0 ? a : m >= 1 ? b : a + (b - a) * m) / 512 / 128;
  }
}

// ---- the settings, turned into functions of (x, y, z) ----
// Each node is { f, flat, k }: flat means the height does not matter, k is set when it is a plain number.
export class World {
  constructor(data, seed) {
    this.data = data;
    this.seed = BigInt(seed);
    this.root = Xoro.seed(this.seed).fork();
    this.noises = {}; this.named = {};
    const md5 = data.md5;
    this.md5 = n => { const h = md5[n]; return [BigInt('0x' + h.slice(0, 16)), BigInt('0x' + h.slice(16))]; };
  }
  noise(id) {
    return this.noises[id] ||= (() => {
      const [a, b] = this.md5(id.replace('tectonic:parameter/', 'minecraft:'));
      return new Normal(this.data.noise[id], new Xoro(this.root[0] ^ a, this.root[1] ^ b), this.md5);
    })();
  }
  get(name) { return (this.named[name] ||= this.keep(this.build(this.data.fn[name]))); }

  // Remember the last answers of a flat function per column.
  keep(n) {
    if (n.k !== undefined || !n.flat || n.kept) return n;
    const size = 1024, xs = new Float64Array(size).fill(NaN), zs = new Float64Array(size), v = new Float64Array(size), f = n.f;
    return { flat: true, kept: true, f: (x, y, z) => {
      const i = ((x * 31 + z * 7) >> 2) & (size - 1);
      if (xs[i] === x && zs[i] === z) return v[i];
      const r = f(x, y, z);
      xs[i] = x; zs[i] = z;
      return (v[i] = r);
    } };
  }

  build(o) {
    const K = k => ({ k, flat: true, f: () => k });
    if (typeof o === 'number') return K(o);
    if (typeof o === 'string') return this.get(o);
    const t = o.type.replace('minecraft:', ''), B = v => this.build(v);
    const one = (v, g) => { const a = B(v), f = a.f; return a.k !== undefined ? K(g(a.k)) : { flat: a.flat, f: (x, y, z) => g(f(x, y, z)) }; };
    const two = g => { const a = B(o.argument1), b = B(o.argument2); return a.k !== undefined && b.k !== undefined ? K(g.fold(a.k, b.k)) : { flat: a.flat && b.flat, f: g(a, b) }; };
    const pair = (fold, make) => two(Object.assign(make, { fold }));
    switch (t) {
      case 'constant': return K(o.argument);
      case 'tectonic:config_constant': return K(this.data.config[o.key]);
      case 'add': return pair((a, b) => a + b, ({ f: a, k: ka }, { f: b, k: kb }) => ka === 0 ? b : kb === 0 ? a : ka !== undefined ? (x, y, z) => ka + b(x, y, z) : (x, y, z) => a(x, y, z) + b(x, y, z));
      case 'mul': return pair((a, b) => a * b, ({ f: a, k: ka }, { f: b, k: kb }) => ka === 0 || kb === 0 ? () => 0 : (x, y, z) => { const v = a(x, y, z); return v === 0 ? 0 : v * b(x, y, z); });
      case 'min': return pair(Math.min, ({ f: a }, { f: b }) => (x, y, z) => Math.min(a(x, y, z), b(x, y, z)));
      case 'max': return pair(Math.max, ({ f: a }, { f: b }) => (x, y, z) => Math.max(a(x, y, z), b(x, y, z)));
      case 'abs': return one(o.argument, Math.abs);
      case 'square': return one(o.argument, v => v * v);
      case 'cube': return one(o.argument, v => v * v * v);
      case 'half_negative': return one(o.argument, v => v > 0 ? v : v * 0.5);
      case 'quarter_negative': return one(o.argument, v => v > 0 ? v : v * 0.25);
      case 'squeeze': return one(o.argument, v => { v = Math.max(-1, Math.min(1, v)); return v / 2 - v * v * v / 24; });
      case 'tectonic:invert': return one(o.argument, v => 1 / v);
      case 'clamp': return one(o.input, v => Math.max(o.min, Math.min(o.max, v)));
      case 'tectonic:config_clamp': {
        const a = B(o.input), lo = B(o.min), hi = B(o.max);
        return { flat: a.flat && lo.flat && hi.flat, f: (x, y, z) => Math.min(Math.max(a.f(x, y, z), lo.f(x, y, z)), hi.f(x, y, z)) };
      }
      // Flat functions are worked out once per 4 blocks, like the game does.
      case 'flat_cache': { const a = B(o.argument).f; return this.keep({ flat: true, f: (x, y, z) => a(Math.floor(x / 4) * 4, 0, Math.floor(z / 4) * 4) }); }
      case 'cache_2d': return this.keep(B(o.argument));
      case 'cache_once': {
        const n = B(o.argument); if (n.k !== undefined) return n;
        let X = NaN, Y = 0, Z = 0, v = 0;
        return { flat: n.flat, f: (x, y, z) => { if (x !== X || y !== Y || z !== Z) { v = n.f(x, y, z); X = x; Y = y; Z = z; } return v; } };
      }
      case 'interpolated': case 'blend_density': case 'cache_all_in_cell': return B(o.argument);
      case 'blend_alpha': return K(1);
      case 'blend_offset': return K(0);
      case 'y_clamped_gradient': {
        const { from_y: a, to_y: b, from_value: c, to_value: d } = o;
        return { flat: false, f: (x, y) => c + (d - c) * Math.max(0, Math.min(1, (y - a) / (b - a))) };
      }
      case 'range_choice': {
        const i = B(o.input), a = B(o.when_in_range), b = B(o.when_out_of_range), lo = o.min_inclusive, hi = o.max_exclusive;
        if (i.k !== undefined) return i.k >= lo && i.k < hi ? a : b;
        return { flat: i.flat && a.flat && b.flat, f: (x, y, z) => { const v = i.f(x, y, z); return v >= lo && v < hi ? a.f(x, y, z) : b.f(x, y, z); } };
      }
      case 'noise': { const n = this.noise(o.noise), s = o.xz_scale, v = o.y_scale; return { flat: v === 0, f: (x, y, z) => n.at(x * s, y * v, z * s) }; }
      case 'shift_a': { const n = this.noise(o.argument); return { flat: true, f: (x, y, z) => n.at(x * 0.25, 0, z * 0.25) * 4 }; }
      case 'shift_b': { const n = this.noise(o.argument); return { flat: true, f: (x, y, z) => n.at(z * 0.25, x * 0.25, 0) * 4 }; }
      case 'shifted_noise': {
        const n = this.noise(o.noise), a = B(o.shift_x), b = B(o.shift_y), c = B(o.shift_z), s = o.xz_scale, v = o.y_scale;
        return { flat: v === 0 && a.flat && b.flat && c.flat, f: (x, y, z) => n.at(x * s + a.f(x, y, z), y * v + b.f(x, y, z), z * s + c.f(x, y, z)) };
      }
      case 'tectonic:config_noise': {
        const n = this.noise(o.noise), a = B(o.shift_x).f, c = B(o.shift_z).f, [s, m, q] = this.data.config['noise_' + o.key];
        return { flat: true, f: (x, y, z) => n.at(x * s + a(x, y, z), 0, z * s + c(x, y, z)) * m + q };
      }
      case 'old_blended_noise': {
        const [a, b] = this.md5('minecraft:terrain'), n = new Blended(new Xoro(this.root[0] ^ a, this.root[1] ^ b), o);
        return { flat: false, f: (x, y, z) => n.at(x, y, z) };
      }
      case 'weird_scaled_sampler': {
        const a = B(o.input).f, n = this.noise(o.noise), deep = o.rarity_value_mapper === 'type_2';
        return { flat: false, f: (x, y, z) => {
          const v = a(x, y, z), r = deep ? (v < -0.75 ? 0.5 : v < -0.5 ? 0.75 : v < 0.5 ? 1 : v < 0.75 ? 2 : 3) : (v < -0.5 ? 0.75 : v < 0 ? 1 : v < 0.5 ? 1.5 : 2);
          return r * Math.abs(n.at(x / r, y / r, z / r));
        } };
      }
      case 'lithostitched:fast_noise': return K(0); // only for jungle pillars, which Jeepack has off
      case 'spline': return this.spline(o.spline);
    }
    throw new Error('unknown part ' + o.type);
  }

  spline(s) {
    if (typeof s === 'number') return { k: s, flat: true, f: () => s };
    const c = this.build(s.coordinate), P = s.points, n = P.length;
    const L = Float64Array.from(P, p => p.location), D = Float64Array.from(P, p => p.derivative), V = P.map(p => this.spline(p.value)), F = V.map(v => v.f);
    return { flat: c.flat && V.every(v => v.flat), f: (x, y, z) => {
      const u = c.f(x, y, z);
      let i = -1;
      while (i + 1 < n && u >= L[i + 1]) i++;
      if (i < 0) return D[0] === 0 ? F[0](x, y, z) : F[0](x, y, z) + D[0] * (u - L[0]);
      if (i === n - 1) return D[i] === 0 ? F[i](x, y, z) : F[i](x, y, z) + D[i] * (u - L[i]);
      const w = L[i + 1] - L[i], t = (u - L[i]) / w, a = F[i](x, y, z), b = F[i + 1](x, y, z), e = D[i] * w - (b - a), g = -D[i + 1] * w + (b - a);
      return a + t * (b - a) + t * (1 - t) * (e + t * (g - e));
    } };
  }

  climate(x, z) {
    const r = 'minecraft:overworld/noise_router/', g = n => this.get(r + n).f(x, 0, z);
    return [g('temperature'), g('vegetation'), g('continents'), g('erosion'), g('ridges')];
  }

  // Rough ground height at one place, quick enough to look around for a good spot.
  rough(x, z) {
    const o = this.get('tectonic:terrain_spline/offset/final').f(x, 0, z);
    return (1 + o) * 128;
  }

  // Ground height for size x size blocks. The game works out the density at the corners of
  // 4 x 8 x 4 boxes and fills in the rest between them, so this does the same.
  heights(x0, z0, size) {
    const n = size / 4 + 1, f = this.get('jeepack:density').f, out = new Int16Array(size * size);
    const cols = [], base = -64, H = 66;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i * 4, z = z0 + j * 4, c = new Float32Array(H).fill(1);
      let q = H - 1, solid = 0;
      // From the sky down, until well inside the ground.
      for (; q >= 0; q--) { const v = c[q] = f(x, base + q * 8, z); if (v > 0) { if (++solid > 4) break; } else solid = 0; }
      cols.push(c);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = cols[j * n + i], b = cols[j * n + i + 1], c = cols[(j + 1) * n + i], d = cols[(j + 1) * n + i + 1];
      for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) {
        const U = u / 4, W = v / 4, mix = q => (a[q] * (1 - U) + b[q] * U) * (1 - W) + (c[q] * (1 - U) + d[q] * U) * W;
        let up = mix(H - 1), y = base;
        find: for (let q = H - 2; q >= 0; q--) {
          const lo = mix(q);
          for (let s = 7; s >= 0; s--) if (lo + (up - lo) * s / 8 > 0) { y = base + q * 8 + s; break find; }
          up = lo;
        }
        out[(j * 4 + v) * size + i * 4 + u] = y;
      }
    }
    return out;
  }
}
