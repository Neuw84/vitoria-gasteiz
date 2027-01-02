// Árboles 3D de cerca: los del inventario municipal, generados aquí por porte y semilla (Weber-Penn muy
// simplificado) y dibujados como teselas en el pase de la malla. Una máscara alrededor de la cámara
// recorta en la malla fotogramétrica el bulto de cada árbol sustituido.

const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Altura y copa del árbol de referencia; cada ejemplar lo escala a las suyas. */
export const H0 = 10, D0 = 7;
/** Ventana de la máscara: N téxeles de 1 m, centrada cada STEP metros. */
export const N = 256, STEP = 16;

// shape: radio relativo de la copa según la altura t ∈ [0,1] dentro de ella. Orden: como `habit` en tools/bake.py.
export const HABITS = [
  { name: 'redondeado', base: .28, trunk: .72, shape: (t) => Math.sqrt(Math.max(0, 1 - (2 * t - .95) ** 2)), ang: [75, 18], rise: .25, n1: 26, n2: 7, leaf: .85, k: 4, twist: .12, green: '#56602c', bark: '#5c4f42' },
  { name: 'columnar', base: .12, trunk: 1, shape: (t) => .9 * Math.sin(Math.PI * Math.min(1, t * .85 + .12)) ** .6, ang: [28, 12], rise: .55, n1: 34, n2: 5, leaf: .6, k: 4, twist: .05, green: '#5a6630', bark: '#8b8b80' },
  { name: 'cónico', base: .10, trunk: 1, shape: (t) => 1.02 - t, ang: [95, 55], rise: -.05, n1: 40, n2: 8, leaf: .7, k: 4, twist: .04, flat: 1, green: '#33472b', bark: '#4f4137' },
  { name: 'péndulo', base: .30, trunk: .85, shape: (t) => .9 * Math.sqrt(Math.max(0, 1 - (1.7 * t - .6) ** 2)) + .1, ang: [55, 20], rise: .3, fall: .75, n1: 20, n2: 7, leaf: .5, k: 3, twist: .10, green: '#6a7434', bark: '#cdcabe' },
];

/**
 * Malla de un árbol de referencia: vértices de 20 bytes (posición, uv del atlas, normal y sombreado) e índices.
 * `detail` reparte la misma copa en más hojas pequeñas (2, árboles grandes) o en menos y mayores (0,5, lejos).
 */
export function tree(habit, seed, detail = 1) {
  const K = Math.sqrt(detail), P = { ...HABITS[habit] }; P.n1 = Math.round(P.n1 * K); P.n2 = Math.max(2, Math.round(P.n2 * K)); P.leaf /= K;
  const R = rng(seed * 7919 + habit * 104729 + 13), r = (a = 1, b) => b === undefined ? (R() * 2 - 1) * a : a + R() * (b - a);
  const out = [], idx = [];
  const v = (p, n, uv, shade) => { out.push(p[0], p[1], p[2], uv[0], uv[1], n[0], n[1], n[2], shade); return out.length / 9 - 1; };
  const y0 = H0 * P.base, hc = H0 - y0, mid = [0, y0 + hc * .5, 0];
  const ao = (p) => { const d = Math.hypot(p[0] / (D0 * .5), (p[1] - mid[1]) / (hc * .5), p[2] / (D0 * .5)); return Math.min(1, .35 + .65 * d * d); };

  function tube(pts, rad, sides) {
    const b0 = out.length / 9;
    for (let i = 0; i < pts.length; i++) {
      const d = norm(add(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)], -1));
      const a = norm(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), b = cross(d, a);
      for (let j = 0; j < sides; j++) {
        const f = j / sides * 6.2832, n = add([a[0] * Math.cos(f), a[1] * Math.cos(f), a[2] * Math.cos(f)], b, Math.sin(f));
        v(add(pts[i], n, rad[i]), n, [.25, (i * .37 + j * .11) % 1], .75 + .25 * ao(pts[i]));
      }
    }
    for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < sides; j++) {
      const p = b0 + i * sides + j, q = b0 + i * sides + (j + 1) % sides;
      idx.push(p, q, p + sides, q, q + sides, p + sides);
    }
  }
  function leaves(p, n, size) {   // tarjetas: el recorte de las hojas va en la textura
    for (let i = 0; i < n; i++) {
      const o = add(p, [r(size * .6), r(size * .5), r(size * .6)]), nn = norm([r(), P.flat ? 2.5 : r(), r()]);
      const a = norm(cross(nn, [r(), r(), r()])), b = cross(nn, a), s = size * r(.7, 1.25);
      const n2 = norm(add(norm(add(o, mid, -1)), nn, .35)), shade = Math.min(1, ao(o) * r(.7, 1));
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map((e) => v(add(add(o, a, (e[0] * 2 - 1) * s), b, (e[1] * 2 - 1) * s), n2, [.52 + .46 * e[0], .04 + .92 * e[1]], shade));
      idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  function branch(p, d, len, width, level, seg) {
    const pts = [p], rad = [width], dirs = [d];
    for (let i = 1; i <= seg; i++) {
      const t = i / seg, fall = level > 0 && P.fall ? -P.fall * t * t * 1.6 : 0;
      d = norm(add(add(d, [r(), r(), r()], P.twist * (level ? 1.6 : .2)), [0, 1, 0], level ? P.rise * (1 - t) * .5 + fall : .12));
      p = add(p, d, len / seg); pts.push(p); dirs.push(d);
      rad.push(width * (level ? 1 - .85 * t : 1 - .9 * t ** 1.4) + .01);
    }
    tube(pts, rad, level === 0 ? 7 : level === 1 ? 4 : 3);
    return { pts, rad, dirs };
  }
  const child = (d, ang, az) => {   // gira d un ángulo `ang` hacia el acimut az
    const a = norm(cross(d, Math.abs(d[1]) < .95 ? [0, 1, 0] : [1, 0, 0])), b = cross(d, a);
    return norm(add(add([d[0] * Math.cos(ang), d[1] * Math.cos(ang), d[2] * Math.cos(ang)], a, Math.sin(ang) * Math.cos(az)), b, Math.sin(ang) * Math.sin(az)));
  };

  const T = branch([0, -.3, 0], norm([r(.02), 1, r(.02)]), H0 * P.trunk + (P.trunk < 1 ? .3 : 0), Math.max(.06, H0 * .017 + D0 * .012), 0, 12);
  const at = (y) => { const f = Math.max(0, y + .3) / (H0 * P.trunk + .3) * 12, i = Math.min(11, f | 0), t = f - i; return [add(T.pts[i], add(T.pts[i + 1], T.pts[i], -1), t), T.rad[i]]; };
  let az = R() * 6.28;
  for (let i = 0; i < P.n1; i++) {
    const t = (i + R()) / P.n1 * (P.trunk < 1 ? (H0 * P.trunk - y0) / hc : .97);
    const y = y0 + t * hc, [o, rt] = at(Math.min(y, H0 * P.trunk - .05));
    az += 2.39996 + r(.5);
    const ang = (P.ang[0] + (P.ang[1] - P.ang[0]) * t ** .8 + r(8)) * Math.PI / 180;
    const d = child([0, 1, 0], ang, az), reach = D0 * .5 * P.shape(t) * r(.8, 1.1);
    const len = Math.max(.4, P.trunk < 1 ? Math.hypot(reach, Math.max(0, (y0 + hc * (t + (1 - t) * .75 * Math.cos(ang))) - y)) : reach / Math.max(.35, Math.sin(ang)));
    const B = branch(o, d, len, Math.min(rt * .75, .02 + len * .022), 1, 5);
    for (let j = 0; j < P.n2; j++) {
      const s = r(.25, 1), f = s * 5, k = Math.min(4, f | 0), q = add(B.pts[k], add(B.pts[k + 1], B.pts[k], -1), f - k);
      const C = branch(q, child(B.dirs[k], r(.6, 1.1), R() * 6.28), len * .42 * (1.15 - .6 * s), B.rad[k] * .5, 2, 3);
      for (let m = 1; m <= 3; m++) leaves(C.pts[m], P.k, P.leaf * r(.8, 1.1));
    }
    leaves(B.pts[5], P.k + 1, P.leaf);
  }
  if (P.trunk >= 1) leaves(T.pts[12], 5, P.leaf * .7);

  const n = out.length / 9, vert = new ArrayBuffer(n * 20), D = new DataView(vert), q = (x) => Math.max(-127, Math.min(127, Math.round(x * 127)));
  let top = 0, wide = 0;   // las ramas se pasan del tamaño pedido: se ajusta a la altura y la copa de referencia
  for (let k = 0; k < out.length; k += 9) { top = Math.max(top, out[k + 1]); wide = Math.max(wide, Math.hypot(out[k], out[k + 2])); }
  const fit = [D0 * .55 / wide, H0 / top, D0 * .55 / wide];
  for (let i = 0, k = 0; i < n; i++, k += 9) {
    for (let c = 0; c < 3; c++) { D.setFloat32(i * 20 + c * 4, out[k + c] * fit[c], true); D.setInt8(i * 20 + 16 + c, q(out[k + 5 + c])); }
    D.setUint16(i * 20 + 12, out[k + 3] * 65535, true); D.setUint16(i * 20 + 14, out[k + 4] * 65535, true); D.setInt8(i * 20 + 19, q(out[k + 8]));
  }
  return { vert, index: n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), bytes: n * 20 + idx.length * 4 + 128 * 64 * 5 };
}

/** Atlas de 128×64: corteza a la izquierda y un ramillete de hojas recortado a la derecha. */
export function skin(habit) {
  const P = HABITS[habit], c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d'), R = rng(habit + 5);
  g.fillStyle = P.bark; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${R() < .5 ? '0,0,0' : '255,255,255'},${.05 + R() * .08})`; g.fillRect(R() * 64, R() * 64, 1 + R() * 2, 4 + R() * 14); }
  g.translate(96, 32);
  for (let i = 0; i < 34; i++) {
    const a = R() * 6.28, d = 3 + Math.sqrt(R()) * 23, s = P.flat ? 2.2 : 3.1;
    g.save(); g.rotate(a); g.translate(d, 0); g.rotate((R() - .5) * 2.4);
    g.beginPath(); g.ellipse(0, 0, s * (1.1 + R() * .6), s * (P.flat ? .3 : .6), 0, 0, 6.2832);
    g.fillStyle = P.green; g.fill(); g.fillStyle = `rgba(${R() < .5 ? '0,0,0' : '255,255,160'},${.06 + R() * .14})`; g.fill();
    g.restore();
  }
  return c;
}

const hash = (i) => { let x = Math.imul(i + 1, 0x9E3779B1); x ^= x >>> 15; x = Math.imul(x, 0x85EBCA6B); return ((x ^ x >>> 13) >>> 0) / 4294967296; };

export class Trees {
  /** `bytes`: trees.bin descomprimido (ver `inventory` en tools/bake.py). `world` da la cota del terreno. */
  constructor(bytes, world) {
    const n = this.n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), at = (k, T, w) => new T(bytes.buffer.slice(bytes.byteOffset + 4 + k * n, bytes.byteOffset + 4 + (k + w) * n));
    this.x = at(0, Uint16Array, 2); this.z = at(2, Uint16Array, 2); this.h = at(4, Uint8Array, 1); this.d = at(5, Uint8Array, 1); this.kind = at(6, Uint8Array, 1);
    this.world = world; this.y = new Float32Array(n).fill(NaN);
    this.first = new Uint32Array(128 * 128 + 1);   // el fichero viene ordenado por celdas de 64 m
    for (let i = 0; i < n; i++) this.first[(this.z[i] >> 9) * 128 + (this.x[i] >> 9) + 1]++;
    for (let c = 0; c < 128 * 128; c++) this.first[c + 1] += this.first[c];
    this.tiles = new Map(); this.set = []; this.key = ''; this.tr = [0, 0, 0, 0];
  }
  /** Índices de los árboles a menos de r metros (en planta) del punto, de cerca a lejos. */
  near(x, z, r) {
    const out = [], c0 = Math.max(0, (x - r + 4096) >> 6), c1 = Math.min(127, (x + r + 4096) >> 6);
    for (let cz = Math.max(0, (z - r + 4096) >> 6); cz <= Math.min(127, (z + r + 4096) >> 6); cz++) for (let cx = c0; cx <= c1; cx++) {
      for (let i = this.first[cz * 128 + cx]; i < this.first[cz * 128 + cx + 1]; i++) {
        const d = Math.hypot(this.x[i] / 8 - 4096 - x, this.z[i] / 8 - 4096 - z);
        if (d < r) out.push([d, i]);
      }
    }
    return out.sort((a, b) => a[0] - b[0]).map((e) => e[1]);
  }
  /**
   * Elige los árboles que se dibujan con la cámara en `cam` (hasta `max`, a menos de `r` metros) y rehace la
   * máscara si la ventana cambió. Devuelve la máscara nueva (RGBA, N×N) o null; `tr` queda para el shader.
   */
  update(cam, r, max) {
    const cx = Math.round(cam[0] / STEP) * STEP, cz = Math.round(cam[2] / STEP) * STEP, W = this.world;
    const high = !(Math.max(Math.abs(cx), Math.abs(cz)) < 4096 - N) || cam[1] - W.ground(cx, cz) > r;   // desde arriba no se distinguen: queda la malla
    const key = high ? '' : `${cx},${cz},${r},${max}`;
    if (key === this.key) return null;
    this.key = key; this.set = high ? [] : this.near(cx, cz, Math.min(r, N / 2 - STEP)).slice(0, max);
    if (!this.set.length) { const was = this.tr[3]; this.tr = [0, 0, 0, 0]; return was ? new Uint8Array(N * N * 4) : null; }
    const y0 = W.ground(cx, cz), ox = cx - N / 2, oz = cz - N / 2, m = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j += 2) for (let i = 0; i < N; i += 2) {   // cota del terreno cada 2 m, en pasos de 0,25 m
      const g = Math.max(0, Math.min(255, Math.round((W.ground(ox + i + 1, oz + j + 1) - y0) * 4 + 128)));
      for (const k of [0, 1, N, N + 1]) m[(j * N + i + k) * 4 + 1] = g;
    }
    for (const t of this.set) {      // distancia al borde de cada copa: el filtro bilineal da un recorte más fino que el téxel
      const x = this.x[t] / 8 - 4096 - ox, z = this.z[t] / 8 - 4096 - oz, rad = this.d[t] * .05 + 1.2;   // algo más que la copa: la malla reconstruye mal los árboles finos
      for (let j = Math.max(0, Math.floor(z - rad - 4)); j <= Math.min(N - 1, z + rad + 4); j++) for (let i = Math.max(0, Math.floor(x - rad - 4)); i <= Math.min(N - 1, x + rad + 4); i++) {
        const v = Math.round(Math.max(0, Math.min(1, .5 + (rad - Math.hypot(i + .5 - x, j + .5 - z)) / 8)) * 255), k = (j * N + i) * 4;
        if (v > m[k]) m[k] = v;
      }
    }
    // lo que el LiDAR da por arbolado junto a un árbol elegido es parte de su copa, aunque se salga del círculo
    if (W.object) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4;
      if (m[k] > 0 && m[k] < 200 && W.object(ox + i + .5, oz + j + .5).kind === 'arbolado') m[k] = 200;
    }
    this.tr = [ox, oz, y0, N];
    return m;
  }
  /** Teselas de este fotograma para `R.frame`. Genera como mucho una variante nueva por llamada. */
  list(cam, fw, R) {
    const out = []; let made = false;
    for (const t of this.set) {
      const x = this.x[t] / 8 - 4096, z = this.z[t] / 8 - 4096, o = [x - cam[0], 0, z - cam[2]];
      if (o[0] * fw[0] + o[2] * fw[2] < -30) continue;
      if (Number.isNaN(this.y[t])) this.y[t] = this.world.ground(x, z);
      o[1] = this.y[t] - cam[1];
      // nivel de detalle: los árboles grandes llevan más hojas y menores; a más de 45 m, un escalón menos
      const u = hash(t), lv = (this.d[t] > 90 ? 2 : 1) - (Math.hypot(o[0], o[2]) > 45 ? 1 : 0), v = lv * 16 + this.kind[t] * 4 + Math.floor(u * 4), a = hash(t + 7919) * 6.2832;
      let tile = this.tiles.get(v);
      if (!tile && !made) { made = true; tile = R.addTile({ ...tree(this.kind[t], v & 3, [.4, 1, 2.2][lv]), img: skin(this.kind[t]) }); this.tiles.set(v, tile); }
      if (tile) out.push({ tile, kind: 3, o, s: [this.d[t] * .1 / D0, this.h[t] * .2 / H0, Math.cos(a), Math.sin(a)] });
    }
    return out;
  }
  /** Suelta la memoria de GPU (pestaña en segundo plano o árboles apagados). */
  release(R) { for (const k of this.tiles.values()) R.freeTile(k); this.tiles.clear(); this.key = 'x'; }
}
