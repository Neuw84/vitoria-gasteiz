// Cámara orbital con física: muelles amortiguados, inercia, límites elásticos y vuelos óptimos.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Muelle amortiguado integrado en forma cerrada (Juckett; Holden, "Spring-It-On").
 * Exacto para cualquier dt: no explota ni cambia de tacto a 30 o a 120 Hz.
 */
export class Spring {
  constructor(x) { this.x = this.goal = x; this.v = 0; }
  step(dt, w, z = 1) {
    const c = this.x - this.goal, e = Math.exp(-z * w * dt);
    if (z < 1) {
      const wd = w * Math.sqrt(1 - z * z), j = (this.v + z * w * c) / wd, co = Math.cos(wd * dt), si = Math.sin(wd * dt);
      this.x = this.goal + e * (c * co + j * si);
      this.v = e * ((j * wd - z * w * c) * co - (c * wd + z * w * j) * si);
    } else {
      const j = this.v + w * c;
      this.x = this.goal + e * (c + j * dt);
      this.v = e * (this.v - w * j * dt);
    }
  }
  set(x) { this.x = this.goal = x; this.v = 0; }
}

/** Goma elástica de UIScrollView: cede cada vez menos al pasar del límite. */
export function rubber(x, a, b, dim, c = 0.55) {
  const f = (d) => (d * dim * c) / (dim + c * d);
  return x < a ? a - f(a - x) : x > b ? b + f(x - b) : x;
}

/**
 * Trayectoria óptima de desplazamiento + zoom (van Wijk y Nuij, 2003): se aleja, viaja y
 * se acerca con velocidad percibida constante. u = distancia, w0/w1 = ancho de vista.
 */
export function flightPath(w0, w1, u, rho = 1.35) {
  const r2 = rho * rho;
  if (u < 1e-3 * w0) { const k = Math.sign(w1 - w0) || 1, S = Math.abs(Math.log(w1 / w0)) / rho; return { S, at: (s) => ({ f: S ? s / S : 1, w: w0 * Math.exp(k * rho * s) }) }; }
  const b = (w, g) => (w1 * w1 - w0 * w0 + g * r2 * r2 * u * u) / (2 * w * r2 * u), r = (q) => Math.log(-q + Math.sqrt(q * q + 1));
  const r0 = r(b(w0, 1)), S = (r(b(w1, -1)) - r0) / rho, ch = Math.cosh(r0), sh = Math.sinh(r0);
  return { S, at: (s) => ({ f: w0 / r2 * (ch * Math.tanh(rho * s + r0) - sh) / u, w: w0 * ch / Math.cosh(rho * s + r0) }) };
}

const LIM = { x: [-19000, 19500], z: [-21500, 17000], ld: [Math.log(60), Math.log(32000)], pitch: [5, 89] };
const KEYS = ['x', 'z', 'ld', 'yaw', 'pitch'];

export class Camera {
  constructor(world, s, calm) {
    this.world = world; this.calm = calm; this.s = {};
    for (const [k, v] of Object.entries({ x: s.x, z: s.z, ld: Math.log(s.dist), yaw: s.yaw, pitch: s.pitch })) this.s[k] = new Spring(v);
    this.y = new Spring(world.ground(s.x, s.z) + 12);     // altura del punto mirado
    this.lift = new Spring(0);                            // empuje para no atravesar el terreno
    this.raw = {}; this.held = false; this.flight = null; this.w = 12; this.zeta = 1;
  }
  get x() { return this.s.x.x; } get z() { return this.s.z.x; } get yaw() { return this.s.yaw.x; }
  get pitch() { return clamp(this.s.pitch.x, 1, 89.9); } get dist() { return Math.exp(this.s.ld.x); }

  /** Estado objetivo (sin el retraso del muelle), para anclar el gesto al punto agarrado. */
  target() { const g = (k) => this.s[k].goal; return { x: g('x'), z: g('z'), y: this.y.goal, yaw: g('yaw'), pitch: clamp(g('pitch'), 1, 89.9), dist: Math.exp(g('ld')) }; }

  /** El dedo toca el mapa: se detiene cualquier inercia o vuelo. */
  hold() { this.held = true; this.flight = null; for (const k of KEYS) { this.s[k].set(this.s[k].x); this.raw[k] = this.s[k].x; } this.y.goal = this.y.x; }

  /** Mueve el objetivo; pasado un límite responde como una goma. */
  nudge(d) {
    this.flight = null;
    for (const k in d) {
      const r = (this.raw[k] = (this.held ? this.raw[k] : this.s[k].goal) + d[k]), L = LIM[k];
      this.s[k].goal = !L ? r : this.held ? rubber(r, L[0], L[1], k === 'ld' ? .8 : k === 'pitch' ? 24 : this.dist * .6) : clamp(r, ...L);
    }
    this.w = this.held ? 30 : 13; this.zeta = 1;
  }

  /** Suelta: proyecta la velocidad hacia delante y deja que el muelle frene; fuera de límites, rebota. */
  release() {
    this.held = false; this.zeta = 1;
    let fast = 0, out = false;
    for (const k of KEYS) {
      const s = this.s[k], L = LIM[k], span = k === 'x' || k === 'z' ? this.dist : k === 'ld' ? 1 : 60;
      s.v = clamp(s.v, -4 * span, 4 * span);
      fast = Math.max(fast, Math.abs(s.v) / span);
      const g = s.goal + s.v * .42;
      s.goal = L ? clamp(g, ...L) : g;
      if (L && g !== s.goal) out = true;
    }
    this.w = fast > .04 ? 4.8 : 11;
    if (out) { this.w = 9; this.zeta = .72; }
  }

  flyTo({ x, z, dist, yaw, pitch }) {
    const a = this.target(), u = Math.hypot(x - this.x, z - this.z), turn = ((yaw - this.yaw + 540) % 360 + 360) % 360 - 180;
    if (this.calm) { this.s.x.set(x); this.s.z.set(z); this.s.ld.set(Math.log(dist)); this.s.yaw.set(a.yaw + turn); this.s.pitch.set(pitch); return; }
    const p = flightPath(this.dist, dist, u);
    this.flight = { p, t: 0, T: clamp(p.S / 1.15, .9, 5.5), from: { x: this.x, z: this.z, yaw: this.yaw, pitch: this.pitch }, to: { x, z, yaw: this.yaw + turn, pitch } };
  }

  /** Avanza dt segundos. Devuelve true mientras haya movimiento visible. */
  step(dt) {
    const s = this.s, f = this.flight;
    if (f) {
      f.t = Math.min(f.t + dt, f.T);
      const t = f.t / f.T, e = t * t * t * (t * (6 * t - 15) + 10), q = f.p.at(f.p.S * e), mix = (k) => f.from[k] + (f.to[k] - f.from[k]) * (k === 'x' || k === 'z' ? q.f : e);
      for (const k of ['x', 'z', 'yaw', 'pitch']) s[k].goal = mix(k);
      s.ld.goal = Math.log(q.w);
      this.w = 16; this.zeta = 1;
      if (t === 1) this.flight = null;
    }
    const w = this.calm ? 200 : this.w;
    for (const k of KEYS) s[k].step(dt, w, this.zeta);
    if (!this.held) this.y.goal = this.world.ground(s.x.goal, s.z.goal) + 12;
    this.y.step(dt, this.calm ? 200 : 6);

    let busy = !!f || this.held && this.w > 20;
    const scale = { x: 700 / this.dist, z: 700 / this.dist, ld: 600, yaw: 9, pitch: 9 };
    for (const k of KEYS) {
      const q = s[k], e = Math.abs(q.x - q.goal) * scale[k], v = Math.abs(q.v) * scale[k];
      if (e < .12 && v < 1.2) q.set(q.goal); else busy = true;
    }
    if (Math.abs(this.y.x - this.y.goal) * 700 / this.dist < .12) this.y.set(this.y.goal); else busy = true;

    // colisión suave con el terreno y los edificios
    const c = this.pose(0), need = this.world.inside(c[0], c[2]) ? Math.max(0, this.world.height(c[0], c[2]) + 5 - c[1]) : 0;
    this.lift.goal = need; this.lift.step(dt, need > this.lift.x ? 22 : 5);
    if (need - this.lift.x > 4) this.lift.x = need - 4;
    if (Math.abs(need - this.lift.x) < .05) this.lift.set(need); else busy = true;
    if (this.held && !busy) busy = false;
    return busy;
  }

  axes(s = this) {
    const r = Math.PI / 180, cy = Math.cos(s.yaw * r), sy = Math.sin(s.yaw * r), cp = Math.cos(s.pitch * r), sp = Math.sin(s.pitch * r);
    return { f: [sy * cp, -sp, -cy * cp], r: [cy, 0, sy], u: [sy * sp, cp, -cy * sp] };
  }
  pose(lift = this.lift.x) { const { f } = this.axes(), d = this.dist; return [this.x - f[0] * d, this.y.x - f[1] * d + lift, this.z - f[2] * d]; }
}
