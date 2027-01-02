// Geometría compartida: proyección UTM, sol y consultas de altura en CPU.
export const ORIGIN = { e: 525696, n: 4744096 };          // centro de la ciudad, EPSG:25830
const REG = { x: -20096, z: -22864, s: 40960 };
const rad = Math.PI / 180;

/** EPSG:25830 → lat/lon (serie de Krüger truncada, error < 1 cm). */
export function toLatLon(e, n) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, n_ = f / (2 - f);
  const A = a / (1 + n_) * (1 + n_ ** 2 / 4 + n_ ** 4 / 64);
  const xi = n / (k0 * A), eta = (e - 500000) / (k0 * A);
  const b = [n_ / 2 - 2 * n_ ** 2 / 3, n_ ** 2 / 48];
  const d = [2 * n_ - 2 * n_ ** 2 / 3, 7 * n_ ** 2 / 3];
  let x = xi, y = eta;
  b.forEach((v, i) => { const k = 2 * (i + 1); x -= v * Math.sin(k * xi) * Math.cosh(k * eta); y -= v * Math.cos(k * xi) * Math.sinh(k * eta); });
  const chi = Math.asin(Math.sin(x) / Math.cosh(y));
  let lat = chi;
  d.forEach((v, i) => { lat += v * Math.sin(2 * (i + 1) * chi); });
  return { lat: lat / rad, lon: -3 + Math.atan2(Math.sinh(y), Math.cos(x)) / rad };
}
/** Geocéntricas ETRS89 (EPSG:4978) → [este, norte, altura sobre el elipsoide] en EPSG:25830 (Bowring y serie de Krüger, error < 1 cm). */
export function fromEcef(x, y, z) {
  const a = 6378137, f = 1 / 298.257222101, b = a * (1 - f), e2 = f * (2 - f), k0 = 0.9996, n_ = f / (2 - f);
  const p = Math.hypot(x, y), th = Math.atan2(z * a, p * b);
  const lat = Math.atan2(z + e2 / (1 - e2) * b * Math.sin(th) ** 3, p - e2 * a * Math.cos(th) ** 3), sl = Math.sin(lat);
  const h = p / Math.cos(lat) - a / Math.sqrt(1 - e2 * sl * sl), lon = Math.atan2(y, x) + 3 * rad, e = Math.sqrt(e2);
  const t = Math.sinh(Math.atanh(sl) - e * Math.atanh(e * sl)), xi = Math.atan2(t, Math.cos(lon)), eta = Math.atanh(Math.sin(lon) / Math.hypot(1, t));
  const A = a / (1 + n_) * (1 + n_ ** 2 / 4 + n_ ** 4 / 64), al = [n_ / 2 - 2 * n_ ** 2 / 3 + 5 * n_ ** 3 / 16, 13 * n_ ** 2 / 48 - 3 * n_ ** 3 / 5, 61 * n_ ** 3 / 240];
  let N = xi, E = eta;
  al.forEach((v, i) => { const k = 2 * (i + 1); N += v * Math.sin(k * xi) * Math.cosh(k * eta); E += v * Math.cos(k * xi) * Math.sinh(k * eta); });
  return [500000 + k0 * A * E, k0 * A * N, h];
}
const C = toLatLon(ORIGIN.e, ORIGIN.n);
export const LAT = C.lat, LON = C.lon;
export const CONV = Math.atan(Math.tan((LON + 3) * rad) * Math.sin(LAT * rad));   // convergencia de cuadrícula

/** Posición del sol (algoritmo NOAA). date: Date. Devuelve dirección en ejes del mundo. */
export function sunAt(date) {
  const jd = date / 86400000 + 2440587.5, T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = (357.52911 + T * (35999.05029 - 0.0001537 * T)) * rad;
  const ec = 0.016708634 - T * 0.000042037;
  const c = (1.914602 - T * 0.004817) * Math.sin(M) + 0.019993 * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
  const om = (125.04 - 1934.136 * T) * rad, lam = (L0 + c - 0.00569 - 0.00478 * Math.sin(om)) * rad;
  const eps = (23.439291 - 0.0130042 * T + 0.00256 * Math.cos(om)) * rad;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), y = Math.tan(eps / 2) ** 2, l = L0 * rad;
  const eot = 4 / rad * (y * Math.sin(2 * l) - 2 * ec * Math.sin(M) + 4 * ec * y * Math.sin(M) * Math.cos(2 * l)
    - 0.5 * y * y * Math.sin(4 * l) - 1.25 * ec * ec * Math.sin(2 * M));
  const utcMin = (date % 86400000) / 60000;
  const H = ((utcMin + eot + 4 * LON) / 4 - 180) * rad;
  return { ...sunDir(H, dec), dec, eot, H };
}

/** Dirección al sol para ángulo horario y declinación; x este de cuadrícula, y arriba, z sur. */
export function sunDir(H, dec) {
  const la = LAT * rad, sl = Math.sin(la), cl = Math.cos(la);
  const up = sl * Math.sin(dec) + cl * Math.cos(dec) * Math.cos(H);
  const e = -Math.cos(dec) * Math.sin(H), n = Math.sin(dec) * cl - Math.cos(dec) * sl * Math.cos(H);
  const c = Math.cos(CONV), s = Math.sin(CONV);
  const el = Math.asin(up);
  const ref = el > -0.02 ? 0.00029 / Math.tan(el + 0.0031 / (el + 0.0892)) : 0;      // refracción (Saemundsson aprox.)
  const k = Math.cos(el + ref) / Math.max(Math.cos(el), 1e-6);
  return { dir: [(e * c - n * s) * k, Math.sin(el + ref), -(n * c + e * s) * k], el: el + ref, az: (Math.atan2(e, n) / rad + 360) % 360 };
}

/** Horas (en minutos UTC) de orto y ocaso del día de `date`. */
export function sunTimes(date) {
  const noon = new Date(Math.floor(date / 86400000) * 86400000 + 43200000);
  const s = sunAt(noon), la = LAT * rad;
  const H0 = Math.acos(Math.max(-1, Math.min(1, (Math.sin(-0.833 * rad) - Math.sin(la) * Math.sin(s.dec)) / (Math.cos(la) * Math.cos(s.dec)))));
  const transit = 720 - 4 * LON - s.eot, half = H0 / rad * 4;
  return { rise: transit - half, set: transit + half, transit, H0, dec: s.dec, hours: half / 30 };
}

export class World {
  constructor({ city, reg, noise, roofFull, mask, ...d }) { Object.assign(this, d); }
  city(x, z) { return Math.max(Math.abs(x), Math.abs(z)) < 4096; }
  ground(x, z) {
    const c = this.city(x, z), a = c ? this.cityDtm : this.regDtm;
    const u = c ? (x + 4096) / 4 - .5 : (x - REG.x) / 20 - .5, v = c ? (z + 4096) / 4 - .5 : (z - REG.z) / 20 - .5;
    const i = Math.max(0, Math.min(2046, Math.floor(u))), j = Math.max(0, Math.min(2046, Math.floor(v)));
    const s = Math.max(0, Math.min(1, u - i)), t = Math.max(0, Math.min(1, v - j)), k = j * 2048 + i;
    return this.meta.base + this.meta.qz * ((a[k] * (1 - s) + a[k + 1] * s) * (1 - t) + (a[k + 2048] * (1 - s) + a[k + 2049] * s) * t);
  }
  /** Altura sobre el terreno y atributos en un punto. */
  object(x, z) {
    if (!this.city(x, z)) {
      const i = Math.floor((x - REG.x) / 20), j = Math.floor((z - REG.z) / 20);
      if (i < 0 || j < 0 || i > 2047 || j > 2047) return { h: 0, kind: 'suelo' };
      const k = 2 * (j * 2048 + i), h = this.cov[k] * this.meta.qtree;
      return this.cov[k + 1] > 127 ? { h: 0, kind: 'agua' } : { h, kind: h > 2 ? 'arbolado' : 'suelo' };
    }
    const q = this.sdfN / 8192, s = this.sdf[Math.floor((z + 4096) * q) * this.sdfN + Math.floor((x + 4096) * q)];
    const k = 4 * (Math.floor((z + 4096) / 2) * 4096 + Math.floor((x + 4096) / 2)), o = this.obj;
    if (s > 128) return { h: this.roof[k / 4] * this.meta.qz, kind: 'edificio', year: o[k + 2] > 1 ? o[k + 2] + 1800 : 0, floors: o[k + 3] };
    const h = o[k + 1] * this.meta.qtree;
    return h > 1.5 ? { h, kind: 'arbolado' } : { h: 0, kind: o[k + 2] > 127 ? 'agua' : 'suelo' };
  }
  height(x, z) { return this.ground(x, z) + this.object(x, z).h; }
  inside(x, z) { return x > REG.x + 20 && z > REG.z + 20 && x < REG.x + REG.s - 20 && z < REG.z + REG.s - 20; }
  /** Trazado de rayo con la pirámide de máximos como cota. Devuelve distancia o Infinity. */
  trace(o, d, max = 50000, t = 0.5) {
    for (let i = 0; i < 4000 && t < max; i++) {
      const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t;
      if (y > 1560 && d[1] >= 0) return Infinity;
      if (!this.inside(x, z)) { if (i > 3000) return Infinity; t += 60; continue; }
      const c = this.city(x, z), cs = c ? 4 : 20, u = c ? x + 4096 : x - REG.x, v = c ? z + 4096 : z - REG.z;
      const pyr = c ? this.cityMax : this.regMax;
      let L = 6, step = 0;
      for (; L >= 0; L -= 2) {
        const w = cs << L, n = 2048 >> L, hm = this.meta.base + this.meta.qz * pyr[L][Math.floor(v / w) * n + Math.floor(u / w)];
        const ex = d[0] > 0 ? (w - u % w) / d[0] : d[0] < 0 ? (u % w) / -d[0] : 1e9;
        const ez = d[2] > 0 ? (w - v % w) / d[2] : d[2] < 0 ? (v % w) / -d[2] : 1e9;
        const e = Math.min(ex, ez) + 0.01;
        if (Math.min(y, y + d[1] * e) > hm) { step = e; break; }
      }
      if (step) { t += step; continue; }
      if (y < this.height(x, z)) return t;
      t += c ? 0.7 : 5;
    }
    return Infinity;
  }
  /** Tramos de sol directo de un punto durante un día: [[minUTC, minUTC], ...] */
  sunlight(p, date) {
    const day = Math.floor(date / 86400000) * 86400000, s = sunTimes(date), out = [];
    const o = [p[0], p[1] + 0.4, p[2]]; let cur = null;
    for (let m = Math.ceil(s.rise / 5) * 5; m <= s.set; m += 5) {
      const lit = this.trace(o, sunAt(new Date(day + m * 60000)).dir, 20000, 0.6) === Infinity;
      if (lit) { if (cur) cur[1] = m; else out.push(cur = [m, m]); } else cur = null;
    }
    return out;
  }
}
