// Mallas fotogramétricas de geoEuskadi (3D Tiles 1.1) por streaming, con selección de detalle por error en pantalla:
// la urbana de Vitoria (2026) donde llega y la de toda Euskadi (2025) en el resto del mapa.
import { ORIGIN, fromEcef } from './geo.js';

const HOST = 'https://www.geo.euskadi.eus';
const CITY = HOST + '/server/rest/services/3d_tiles_VITORIA_2026/3DTilesServer/tileset.json';        // malla urbana: UTM, ~4 cm por téxel
const ALL = HOST + '/cartografia/DatosDescarga/Cartografia_Basica/3DTiles/2025/tileset.json';        // toda Euskadi: geocéntricas, ~17 cm
const DY = -0.45;        // desfase mediano de la malla urbana respecto al LiDAR (usan geoides distintos)
const ROUGH = 6;         // una tesela con más de 6 veces el error admitido se ve peor que el modelo LiDAR: no se usa ni se pide
const REG = { x: -20096, z: -22864, s: 40960 }, CELL = 32, CELLS = REG.s / CELL;   // región del mapa y rejilla de data/malla.png
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], Y_UP = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];   // glTF (y arriba) → 3D Tiles (z arriba)

/** Ondulación del geoide: la malla de 2025 da alturas sobre el elipsoide. Plano ajustado con seis zonas llanas (residuo < 0,25 m). */
export const geoid = (x, z) => 51.14 - 8.8e-6 * x + 29.9e-6 * z;
const mul = (a, b) => ONE.map((_, i) => a[i % 4] * b[i - i % 4] + a[4 + i % 4] * b[i - i % 4 + 1] + a[8 + i % 4] * b[i - i % 4 + 2] + a[12 + i % 4] * b[i - i % 4 + 3]);   // matrices 4×4 por columnas
/** Punto local de una tesela geocéntrica → mundo (x este, y cota, z sur). */
const place = (m, x, y, z) => {
  const [e, n, h] = fromEcef(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
  const wx = e - ORIGIN.e, wz = ORIGIN.n - n;
  return [wx, h - geoid(wx, wz), wz];
};

/**
 * Convierte un nodo del tileset y su descendencia. `o` acumula la posición: un origen UTM de tres números en la malla
 * urbana (extensión ESRI_crs, sin rotaciones) o una matriz 4×4 a geocéntricas en la de toda Euskadi.
 */
export function readNode(t, url, o) {
  const ecef = o.length > 3;
  let c, r, at;
  if (ecef) {
    if (t.transform) o = mul(o, t.transform);
    const b = t.boundingVolume.box, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let k = 0; k < 8; k++) {   // las ocho esquinas de la caja, ya en el mundo
      const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1], q = [0, 1, 2].map((i) => b[i] + s[0] * b[3 + i] + s[1] * b[6 + i] + s[2] * b[9 + i]);
      place(o, ...q).forEach((w, i) => { lo[i] = Math.min(lo[i], w); hi[i] = Math.max(hi[i], w); });
    }
    c = lo.map((w, i) => (w + hi[i]) / 2); r = lo.map((w, i) => (hi[i] - w) / 2); at = [...c];
  } else {
    const crs = t.extensions?.ESRI_crs ?? {}, m = crs.transform, b = (crs.boundingVolume ?? t.boundingVolume).box;
    if (m) o = [o[0] + m[12], o[1] + m[13], o[2] + m[14]];
    const half = [0, 1, 2].map((i) => Math.abs(b[3 + i]) + Math.abs(b[6 + i]) + Math.abs(b[9 + i]));
    at = [o[0] - ORIGIN.e, o[2] + DY, ORIGIN.n - o[1]];
    c = [o[0] + b[0] - ORIGIN.e, o[2] + b[2] + DY, ORIGIN.n - o[1] - b[1]]; r = [half[0], half[2], half[1]];
  }
  const uri = t.content && new URL(t.content.uri, url).href, sub = uri?.includes('.json');
  const near = (k) => !ecef || (Math.abs(k.c[0] - REG.x - REG.s / 2) < REG.s / 2 + k.r[0] && Math.abs(k.c[2] - REG.z - REG.s / 2) < REG.s / 2 + k.r[2]);   // fuera del mapa no hay relieve con que iluminarla
  return {
    o: at, c, r, err: t.geometricError, lv: +(uri?.match(/\/L(\d+)\//)?.[1] ?? 99), add: t.refine === 'ADD', m: ecef && !sub ? o : null,
    uri: sub ? null : uri, sub: sub ? { url: uri, o } : null,
    kids: (t.children?.map((k) => readNode(k, url, o)) ?? []).filter(near), tile: null, state: 0, used: 0,
  };
}

/**
 * GLB → vértices intercalados de 20 B (posición f32×3, uv unorm16×2, normal snorm8×4), índices e imagen.
 * `n` = nodo de la malla geocéntrica (los vértices se pasan al mundo uno a uno); `skip(x, z)` = zonas que ya cubre la malla urbana.
 */
export function readGlb(buf, n, skip) {
  const v = new DataView(buf), len = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len))), base = 28 + len;
  const view = (i, T, k) => { const a = j.accessors[i], at = base + (j.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0); return new T(buf.slice(at, at + a.count * k * T.BYTES_PER_ELEMENT)); };
  const p = j.meshes[0].primitives[0], P = view(p.attributes.POSITION, Float32Array, 3), uv = view(p.attributes.TEXCOORD_0, Float32Array, 2);
  let index = view(p.indices, j.accessors[p.indices].componentType === 5125 ? Uint32Array : Uint16Array, 1); const count = P.length / 3;
  if (n?.m) {   // P pasa a ser este, norte y cota respecto al origen de la tesela
    const m = mul(mul(n.m, Y_UP), j.nodes?.[0]?.matrix ?? ONE), out = skip && new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const w = place(m, P[3 * i], P[3 * i + 1], P[3 * i + 2]);
      P[3 * i] = w[0] - n.o[0]; P[3 * i + 1] = n.o[2] - w[2]; P[3 * i + 2] = w[1] - n.o[1];
      if (out) out[i] = skip(w[0], w[2]);
    }
    if (out) { let k = 0; for (let i = 0; i < index.length; i += 3) if (!(out[index[i]] && out[index[i + 1]] && out[index[i + 2]])) { index[k++] = index[i]; index[k++] = index[i + 1]; index[k++] = index[i + 2]; } index = index.slice(0, k); }
  }
  // normales suaves, soldando los vértices que el atlas de texturas duplica
  let far = 1; for (let i = 0; i < P.length; i++) far = Math.max(far, Math.abs(P[i]));
  const weld = new Map(), id = new Uint32Array(count), N = new Float32Array(count * 3), q = Math.min(50, 131000 / far);   // 2 cm, o lo que quepa en 18 bits
  for (let i = 0; i < count; i++) {
    const k = (Math.round(P[3 * i] * q) + 131072) * 68719476736 + (Math.round(P[3 * i + 1] * q) + 131072) * 262144 + Math.round(P[3 * i + 2] * q) + 131072;
    const w = weld.get(k); if (w === undefined) weld.set(k, id[i] = i); else id[i] = w;
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
    const ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[c] - P[a], by = P[c + 1] - P[a + 1], bz = P[c + 2] - P[a + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    for (const q of [a, b, c]) { const w = 3 * id[q / 3]; N[w] += x; N[w + 1] += y; N[w + 2] += z; }
  }
  const vert = new ArrayBuffer(count * 20), f = new Float32Array(vert), s = new Uint16Array(vert), q8 = new Int8Array(vert);
  for (let i = 0; i < count; i++) {   // este, norte, cota → x, y, z del mundo
    const w = 3 * id[i], l = 127 / (Math.hypot(N[w], N[w + 1], N[w + 2]) || 1);
    f[5 * i] = P[3 * i]; f[5 * i + 1] = P[3 * i + 2]; f[5 * i + 2] = -P[3 * i + 1];
    s[10 * i + 6] = Math.min(1, Math.max(0, uv[2 * i])) * 65535; s[10 * i + 7] = Math.min(1, Math.max(0, uv[2 * i + 1])) * 65535;
    q8[20 * i + 16] = N[w] * l; q8[20 * i + 17] = N[w + 2] * l; q8[20 * i + 18] = -N[w + 1] * l;
  }
  const im = j.images[0], bv = j.bufferViews[im.bufferView];
  return { vert, index, image: new Blob([new Uint8Array(buf, base + (bv.byteOffset ?? 0), bv.byteLength)], { type: im.mimeType }) };
}

const box = (n, v) => {   // distancia a la caja, o -1 si queda fuera de la vista
  const d = n.c.map((c, i) => c - v.p[i]), dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], ext = (a) => Math.abs(a[0]) * n.r[0] + Math.abs(a[1]) * n.r[1] + Math.abs(a[2]) * n.r[2];
  if (dot(v.f) + ext(v.f) < 1) return -1;
  for (const [a, t] of [[v.r, v.tx], [v.u, v.ty]]) for (const s of [1, -1]) {
    const pl = v.f.map((f, i) => f * t * 1.02 - s * a[i]);
    if (dot(pl) + ext(pl) < 0) return -1;
  }
  return Math.hypot(...d.map((c, i) => Math.max(0, Math.abs(c) - n.r[i])));
};

const FAR = 60000;             // alcance sin recortar (m): toda la región
const RESERVE = 8 * 2 ** 20;   // lo que puede ocupar una tesela que aún se está descargando
export class Mesh {
  on = true; list = []; bytes = 0; loading = 0; down = 0; frame = 0; failed = false; key = ''; mask = null; sizes = new Map();
  constructor(R, touch, mb) {
    this.R = R; this.budget = mb * 2 ** 20; this.base = this.tol = touch ? 22 : 14; this.slots = touch ? 4 : 6; this.reach = this.span = FAR;
    const group = (more) => ({ o: [0, 0, 0], c: [0, 0, 0], r: [1e7, 1e7, 1e7], err: 1e9, lv: 99, add: true, uri: null, sub: null, kids: [], tile: null, state: 0, used: 0, ...more });
    this.root = group({ kids: [[CITY, [0, 0, 0]], [ALL, ONE]].map(([url, o]) => group({ sub: { url, o }, top: true })) });   // cada malla carga y falla por su cuenta
    R.onFull = () => { this.budget = Math.max(48 * 2 ** 20, Math.min(this.budget, this.bytes) * .7); };   // la GPU no da más de sí
  }

  async json(url, o) {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return readNode((await r.json()).root, url, o);
  }

  /** Elige las teselas para esta vista. Devuelve true si el conjunto ha cambiado. */
  update(v, px) {
    if (!this.on || this.failed) { const c = this.list.length > 0; this.list = []; this.key = ''; this.release(); return c; }
    this.frame++;
    if (v.p.some((c, i) => Math.abs(c - (this.at?.[i] ?? 1e9)) > .5)) { this.at = v.p; this.floor = this.base; this.span = FAR; }
    this.want = []; this.goal = []; this.k = px / (2 * v.ty);
    this.list = this.visit(this.root, v, true);
    this.want.sort((a, b) => b.pri - a.pri);
    this.trim();
    for (const n of this.want) {
      if (this.loading >= this.slots) break;
      if (!n.sub && this.bytes + (this.loading + 1) * RESERVE > this.budget) break;   // primero hay que hacer sitio
      this.fetchNode(n);
    }
    const key = this.list.map((n) => n.uri).join(); if (key === this.key) return false;
    this.key = key; return true;
  }

  /** ¿Cae el nodo entero donde manda la malla urbana? (celdas de data/malla.png a 255) */
  inside(n) {
    const M = this.mask; if (!M) return false;
    const a = [0, 2].map((i) => Math.floor((n.c[i] - n.r[i] - (i ? REG.z : REG.x)) / CELL)), b = [0, 2].map((i) => Math.floor((n.c[i] + n.r[i] - (i ? REG.z : REG.x)) / CELL));
    if (Math.min(...a) < 0 || Math.max(...b) >= CELLS) return false;
    for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) if (M[y * CELLS + x] < 200) return false;
    return true;
  }

  /**
   * Reemplazo jerárquico: los hijos sustituyen al padre solo cuando cubren toda su parte visible. Si el padre no sirve
   * (sin cargar o demasiado basto) se dibuja lo que haya: la lista lleva `hole` y el modelo LiDAR rellena los huecos.
   */
  visit(n, v, ask) {
    if (n.m && (n.empty || (n.in ??= this.inside(n)))) return [];
    const d = box(n, v); if (d < 0 || d > this.reach) return [];   // más allá del alcance, el modelo LiDAR
    n.pri = n.err * this.k / Math.max(d, 1);
    const fine = n.pri <= this.tol || (!n.kids.length && !n.sub), gap = () => Object.assign([], { hole: true });
    const below = (a) => { const out = n.kids.length ? [] : gap(); for (const k of n.kids) { const r = this.visit(k, v, a); out.push(...r); if (r.hole) out.hole = true; } return out; };
    if (!fine) {
      if (n.sub && ask) this.want.push(n);
      const r = below(ask); if (!r.hole || n.pri > this.base * ROUGH) return r;
      if (n.tile) return [n];
      if (ask && n.uri && n.lv % 2 === 0 && !this.tight) this.want.push(n);   // niveles intermedios alternos: cobertura rápida
      return r;
    }
    if (ask) { n.used = this.frame; this.goal.push(n); }
    if (n.tile) return [n];
    if (ask) this.want.push(n);
    return below(false);   // al alejarse, sirve el detalle que ya estaba cargado
  }

  /** Vuelve a intentar las ramas que se dieron por perdidas. */
  retry() { for (const k of this.root?.kids ?? []) if (k.dead) { k.dead = false; k.tries = 0; k.state = 0; } this.failed = false; this.key = ''; }

  async job(n, f) {
    this.loading++; n.state = 1;
    try { await f(); n.state = 0; n.tries = 0; }
    catch (e) {
      n.tries = (n.tries ?? 0) + 1;
      if (n.top && n.tries > 2) { n.dead = true; this.failed = this.root.kids.every((k) => k.dead); console.warn('Malla 3D no disponible, se usa el modelo LiDAR:', e.message); }
      else { n.state = 2; setTimeout(() => { n.state = 0; }, Math.min(1500 * 2 ** n.tries, 30000)); }   // con mala cobertura se sigue intentando
    } finally { this.loading--; }
  }

  fetchNode(n) {
    if (n.state) return;
    if (n.sub) return this.job(n, async () => { const { url, o } = n.sub, k = await this.json(url, o); n.kids = [k]; n.sub = null; });
    return this.job(n, async () => {
      const r = await fetch(n.uri, { signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(`${n.uri}: ${r.status}`);
      const buf = await r.arrayBuffer(); this.down += buf.byteLength;
      if (!this.on) return;
      const g = readGlb(buf, n, n.m && this.mask && ((x, z) => this.mask[Math.floor((z - REG.z) / CELL) * CELLS + Math.floor((x - REG.x) / CELL)] >= 200));
      if (!g.index.length) { n.empty = true; return; }   // todo caía bajo la malla urbana
      const img = await createImageBitmap(g.image, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const bytes = img.width * img.height * 5.34 + g.vert.byteLength + g.index.byteLength;
      n.tile = this.R.addTile({ ...g, img, bytes }); img.close(); this.bytes += bytes;
      const k = n.lv + (n.m ? 100 : 0), s = this.sizes.get(k) ?? [0, 0]; s[0] += bytes; s[1]++; this.sizes.set(k, s); (this.ready ??= new Set()).add(n);
    });
  }

  drop(n) { this.R.freeTile(n.tile); this.bytes -= n.tile.bytes; n.tile = null; this.ready.delete(n); }
  /** Suelta todo lo que no se está dibujando (pestaña oculta o capa apagada). */
  release() { const use = new Set(this.list); for (const n of this.ready ?? []) if (!use.has(n)) this.drop(n); }

  /**
   * Mantiene la memoria bajo el límite. `goal` son las teselas del detalle elegido, estén o no cargadas: si no van a
   * caber se rebaja el detalle y, a partir de cierto punto, el alcance: lo lejano pesa casi igual por basto que sea, y lo
   * que importa es lo que se tiene delante. Si caben pero falta sitio, se suelta el resto, primero lo que no se ve.
   */
  trim() {
    const have = this.goal.filter((n) => n.tile).length, limit = this.budget - RESERVE, mean = this.ready?.size ? this.bytes / this.ready.size : RESERVE / 4;
    const guess = (n) => { const s = this.sizes.get(n.lv + (n.m ? 100 : 0)); return s ? s[0] / s[1] : mean; };   // una tesela ocupa lo que las de su malla y nivel: de 0,3 a 20 MB
    const size = this.goal.reduce((s, n) => s + (n.tile?.bytes ?? guess(n)), 0);
    this.tight = size > this.budget * .5;
    if (size > limit && (have * 4 >= this.goal.length || this.bytes > limit * .5)) {
      if (this.tol < this.base * 4) this.floor = this.tol = Math.min(this.tol * 1.04, this.base * 4); else this.span = this.reach = Math.max(30, Math.min(this.reach, 8000) * .96);
    } else if (size < limit * .65) {   // `floor` y `span` evitan oscilar con la cámara quieta
      if (this.reach < this.span) this.reach = Math.min(this.span, this.reach * 1.03); else if (this.tol > this.floor) this.tol = Math.max(this.floor, this.tol * .97);
    }
    const room = this.goal.some((n) => !n.tile && !n.state) ? RESERVE * (this.loading + 1) : 0;
    if (this.bytes + room <= this.budget) return;
    const shown = new Set(this.list), old = [...this.ready].filter((n) => n.used < this.frame).sort((a, b) => shown.has(a) - shown.has(b) || a.used - b.used);
    for (const n of old) {
      if (shown.has(n)) { if (size > limit) break; this.list = []; }   // un momento de modelo LiDAR mientras entra lo nuevo
      this.drop(n);
      if (this.bytes + room <= this.budget) break;
    }
  }
}
