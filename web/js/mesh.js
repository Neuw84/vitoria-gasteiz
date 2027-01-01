// Malla fotogramétrica de geoEuskadi (3D Tiles 1.1) por streaming, con selección de detalle por error en pantalla.
import { ORIGIN } from './geo.js';

const ROOT = 'https://www.geo.euskadi.eus/server/rest/services/3d_tiles_VITORIA_2026/3DTilesServer/tileset.json';
const DY = -0.45;        // desfase mediano de la malla respecto al LiDAR (usan geoides distintos)
const ROUGH = 6;         // una tesela con más de 6 veces el error admitido se ve peor que el modelo LiDAR: no se usa ni se pide

/** Convierte un nodo del tileset y su descendencia. `o` = origen UTM acumulado (las rotaciones son la identidad). */
export function readNode(t, url, o) {
  const crs = t.extensions?.ESRI_crs ?? {}, m = crs.transform, b = (crs.boundingVolume ?? t.boundingVolume).box;
  if (m) o = [o[0] + m[12], o[1] + m[13], o[2] + m[14]];
  const half = [0, 1, 2].map((i) => Math.abs(b[3 + i]) + Math.abs(b[6 + i]) + Math.abs(b[9 + i]));
  const uri = t.content && new URL(t.content.uri, url).href, sub = uri?.includes('.json');
  return {
    o: [o[0] - ORIGIN.e, o[2] + DY, ORIGIN.n - o[1]],
    c: [o[0] + b[0] - ORIGIN.e, o[2] + b[2] + DY, ORIGIN.n - o[1] - b[1]], r: [half[0], half[2], half[1]],
    err: t.geometricError, lv: +(uri?.match(/\/L(\d+)\//)?.[1] ?? 99),
    uri: sub ? null : uri, sub: sub ? { url: uri, o } : null,
    kids: t.children?.map((k) => readNode(k, url, o)) ?? [], tile: null, state: 0, used: 0,
  };
}

/** GLB → vértices intercalados de 20 B (posición f32×3, uv unorm16×2, normal snorm8×4), índices e imagen. */
export function readGlb(buf) {
  const v = new DataView(buf), n = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), base = 28 + n;
  const view = (i, T, k) => { const a = j.accessors[i], at = base + (j.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0); return new T(buf.slice(at, at + a.count * k * T.BYTES_PER_ELEMENT)); };
  const p = j.meshes[0].primitives[0], P = view(p.attributes.POSITION, Float32Array, 3), uv = view(p.attributes.TEXCOORD_0, Float32Array, 2);
  const index = view(p.indices, j.accessors[p.indices].componentType === 5125 ? Uint32Array : Uint16Array, 1), count = P.length / 3;
  // normales suaves, soldando los vértices que el atlas de texturas duplica
  const weld = new Map(), id = new Uint32Array(count), N = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = (Math.round(P[3 * i] * 50) + 131072) * 68719476736 + (Math.round(P[3 * i + 1] * 50) + 131072) * 262144 + Math.round(P[3 * i + 2] * 50) + 131072;
    const w = weld.get(k); if (w === undefined) weld.set(k, id[i] = i); else id[i] = w;
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
    const ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[c] - P[a], by = P[c + 1] - P[a + 1], bz = P[c + 2] - P[a + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    for (const q of [a, b, c]) { const w = 3 * id[q / 3]; N[w] += x; N[w + 1] += y; N[w + 2] += z; }
  }
  const vert = new ArrayBuffer(count * 20), f = new Float32Array(vert), s = new Uint16Array(vert), q = new Int8Array(vert);
  for (let i = 0; i < count; i++) {   // este, norte, cota → x, y, z del mundo
    const w = 3 * id[i], l = 127 / (Math.hypot(N[w], N[w + 1], N[w + 2]) || 1);
    f[5 * i] = P[3 * i]; f[5 * i + 1] = P[3 * i + 2]; f[5 * i + 2] = -P[3 * i + 1];
    s[10 * i + 6] = Math.min(1, Math.max(0, uv[2 * i])) * 65535; s[10 * i + 7] = Math.min(1, Math.max(0, uv[2 * i + 1])) * 65535;
    q[20 * i + 16] = N[w] * l; q[20 * i + 17] = N[w + 2] * l; q[20 * i + 18] = -N[w + 1] * l;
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

export class Mesh {
  on = true; root = null; list = []; bytes = 0; loading = 0; down = 0; frame = 0; failed = false; key = '';
  constructor(R, touch) {
    this.R = R; this.budget = (touch ? 220 : 700) * 2 ** 20; this.base = this.tol = touch ? 22 : 14;
  }

  async json(url, o) {
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return readNode((await r.json()).root, url, o);
  }

  /** Elige las teselas para esta vista. Devuelve true si el conjunto ha cambiado. */
  update(v, px) {
    if (!this.on || this.failed) { const c = this.list.length > 0; this.list = []; this.key = ''; return c; }
    this.frame++;
    if (!this.root) { if (!this.loading) this.job({ state: 0 }, async () => { this.root = await this.json(ROOT, [0, 0, 0]); }); return false; }
    this.want = []; this.k = px / (2 * v.ty);
    this.list = this.visit(this.root, v, true) ?? [];
    this.want.sort((a, b) => b.pri - a.pri);
    for (const n of this.want) { if (this.loading >= 6) break; this.fetchNode(n); }
    this.trim();
    const key = this.list.map((n) => n.uri).join(); if (key === this.key) return false;
    this.key = key; return true;
  }

  /** Reemplazo jerárquico: los hijos sustituyen al padre solo cuando cubren toda su parte visible. null = aún sin cobertura: se ve el modelo LiDAR. */
  visit(n, v, ask) {
    const d = box(n, v); if (d < 0) return [];
    n.used = this.frame; n.pri = n.err * this.k / Math.max(d, 1);
    const fine = n.pri <= this.tol || (!n.kids.length && !n.sub);
    const below = (a) => { let out = []; for (const k of n.kids) { const r = this.visit(k, v, a); if (r && out) out.push(...r); else out = null; } return out; };
    if (!fine) {
      if (n.sub && ask) this.want.push(n);
      if (n.kids.length) { const r = below(ask); if (r) return r; }
      if (n.pri > this.tol * ROUGH) return null;
      if (n.tile) return [n];
      if (ask && n.uri && n.lv % 2 === 0) this.want.push(n);   // niveles intermedios alternos: cobertura rápida
      return null;
    }
    if (n.tile) return [n];
    if (ask) this.want.push(n);
    return n.kids.length ? below(false) : null;   // al alejarse, sirve el detalle que ya estaba cargado
  }

  async job(n, f) {
    this.loading++; n.state = 1;
    try { await f(); n.state = 0; n.tries = 0; }
    catch (e) {
      n.tries = (n.tries ?? 0) + 1;
      if (!this.root) { this.failed = true; console.warn('Malla 3D no disponible, se usan las fachadas procedurales:', e.message); }
      else { n.state = 2; if (n.tries < 4) setTimeout(() => { n.state = 0; }, 1500 * 2 ** n.tries); }
    } finally { this.loading--; }
  }

  fetchNode(n) {
    if (n.state) return;
    if (n.sub) return this.job(n, async () => { const { url, o } = n.sub, k = await this.json(url, o); n.kids = [k]; n.sub = null; });
    return this.job(n, async () => {
      const r = await fetch(n.uri); if (!r.ok) throw new Error(`${n.uri}: ${r.status}`);
      const buf = await r.arrayBuffer(); this.down += buf.byteLength;
      const g = readGlb(buf), img = await createImageBitmap(g.image, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const bytes = img.width * img.height * 5.34 + g.vert.byteLength + g.index.byteLength;
      n.tile = this.R.addTile({ ...g, img, bytes }); img.close(); this.bytes += bytes; (this.ready ??= new Set()).add(n);
    });
  }

  /** Mantiene la memoria bajo el límite: descarta lo menos usado y, si no basta, rebaja el detalle. */
  trim() {
    const drop = (n) => { this.R.freeTile(n.tile); this.bytes -= n.tile.bytes; n.tile = null; this.ready.delete(n); };
    if (this.bytes > this.budget) {
      const old = [...this.ready].filter((n) => n.used < this.frame).sort((a, b) => a.used - b.used);
      for (const n of old) { if (this.bytes <= this.budget * .9) break; drop(n); }
      if (this.bytes > this.budget) this.tol = Math.min(this.tol * 1.05, 120);
    }
    const use = this.list.reduce((s, n) => s + n.tile.bytes, 0);
    if (this.tol > this.base && use < this.budget * .35) this.tol = Math.max(this.base, this.tol * .98);
  }
}
