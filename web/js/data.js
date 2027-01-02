// Carga y descompresión de las capas horneadas por tools/bake.py
// la ruta va en index.html porque tools/publish.sh la versiona aparte del código
const url = (n) => new URL(`${document.documentElement.dataset.datos}/${n}`, document.baseURI);

async function bytes(name, onBytes) {
  const r = await fetch(url(name));
  if (!r.ok) throw new Error(`No se pudo cargar ${name} (${r.status})`);
  let body = r.body;
  const count = new TransformStream({ transform(c, k) { onBytes(c.byteLength); k.enqueue(c); } });
  return body.pipeThrough(count);
}

/**
 * Recorre un flujo de bytes fila a fila. Nunca hay una copia descomprimida entera en memoria:
 * en un móvil, el pico de carga es lo que hace que el sistema cierre la pestaña.
 */
async function rows(stream, n, f) {
  const row = new Uint8Array(n), rd = stream.getReader(); let at = 0, y = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    for (let i = 0; i < value.length;) {
      const k = Math.min(n - at, value.length - i);
      row.set(value.subarray(i, i + k), at); at += k; i += k;
      if (at === n) { f(row, y++); at = 0; }
    }
  }
  return y;
}

/** Deshace el predictor de gradiente (e = v - izq - arriba + diagonal), por planos. `half` reduce a la mitad con media 2×2. */
export async function decode8(stream, n, ch, half = false) {
  const m = half ? n >> 1 : n, out = new Uint8Array(m * m * ch), cur = new Uint8Array(n), sum = new Uint16Array(m);
  const got = await rows(stream, n, (e, r) => {
    const y = r % n, c = (r - y) / n; let run = 0;
    if (!y) cur.fill(0);
    for (let x = 0; x < n; x++) { run = (run + e[x]) & 255; cur[x] += run; }
    if (!half) { for (let x = 0, o = y * n * ch + c; x < n; x++, o += ch) out[o] = cur[x]; return; }
    if (y & 1) for (let x = 0, o = (y >> 1) * m * ch + c; x < m; x++, o += ch) out[o] = (sum[x] + cur[2 * x] + cur[2 * x + 1] + 2) >> 2;
    else for (let x = 0; x < m; x++) sum[x] = cur[2 * x] + cur[2 * x + 1];
  });
  if (got !== n * ch) throw new Error('Datos incompletos: recarga la página.');
  return out;
}

/** Igual en 16 bits: primero el plano de bytes bajos, luego el de altos, con signo en zigzag. */
export async function decode16(stream, n) {
  const out = new Uint16Array(n * n);
  const got = await rows(stream, n, (e, r) => {
    if (r < n) { out.set(e, r * n); return; }
    const o = (r - n) * n; let run = 0;
    for (let x = 0; x < n; x++) {
      const z = out[o + x] | (e[x] << 8);
      run = (run + ((z >> 1) ^ -(z & 1))) | 0;
      out[o + x] = r > n ? run + out[o + x - n] : run;
    }
  });
  if (got !== 2 * n) throw new Error('Datos incompletos: recarga la página.');
  return out;
}

const pause = () => new Promise((r) => setTimeout(r, 0));

function halfMax(a, n) {
  const m = n >> 1, o = new Uint16Array(m * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
    const i = 2 * (y * n + x);
    o[y * m + x] = Math.max(a[i], a[i + 1], a[i + n], a[i + n + 1]);
  }
  return o;
}

/**
 * Pirámide de máximos conservadora. El nivel 0 acota la superficie bilineal del texel:
 * máximo 3×3 del terreno + máximo de los objetos que puede alcanzar el filtro.
 */
function maxPyramid(dtm, objMax, n) {
  const l0 = new Uint16Array(n * n);
  const dil = (a) => {
    const t = new a.constructor(n * n), o = new a.constructor(n * n);
    for (let y = 0; y < n; y++) for (let x = 0, i = y * n; x < n; x++, i++)
      t[i] = Math.max(a[i], x ? a[i - 1] : 0, x < n - 1 ? a[i + 1] : 0);
    for (let y = 0; y < n; y++) for (let x = 0, i = y * n; x < n; x++, i++)
      o[i] = Math.max(t[i], y ? t[i - n] : 0, y < n - 1 ? t[i + n] : 0);
    return o;
  };
  const d = dil(dtm);
  for (let i = 0; i < n * n; i++) l0[i] = Math.min(65535, d[i] + objMax[i] + 1);
  const levels = [l0];
  for (let m = n >> 1, prev = l0; m >= 1; m >>= 1) {
    const o = new Uint16Array(m * m), w = m * 2;
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const i = 2 * (y * w + x);
      o[y * m + x] = Math.max(prev[i], prev[i + 1], prev[i + w], prev[i + w + 1]);
    }
    levels.push(o); prev = o;
  }
  return levels;
}

function cityObjMax(obj, roof, meta) {   // de 2 m a 4 m, con un texel de margen del filtro bilineal
  const n = 2048, w = 4096, o = new Uint16Array(n * n), kt = meta.qtree / meta.qz;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, t = 0;
    for (let j = Math.max(0, 2 * y - 1); j <= Math.min(w - 1, 2 * y + 2); j++)
      for (let i = Math.max(0, 2 * x - 1); i <= Math.min(w - 1, 2 * x + 2); i++) {
        const k = j * w + i;
        if (roof[k] > r) r = roof[k];
        if (obj[4 * k + 1] > t) t = obj[4 * k + 1];
      }
    o[y * n + x] = Math.ceil(Math.max(r, t * kt));
  }
  return o;
}

function regObjMax(cov, meta) {
  const n = 2048, o = new Uint16Array(n * n), k = meta.qtree / meta.qz;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let m = 0;
    for (let j = Math.max(0, y - 1); j <= Math.min(n - 1, y + 1); j++)
      for (let i = Math.max(0, x - 1); i <= Math.min(n - 1, x + 1); i++) m = Math.max(m, cov[2 * (j * n + i)]);
    o[y * n + x] = Math.ceil(m * k);
  }
  return o;
}

/** u16 → coma flotante de 16 bits, que sí se filtra por hardware en cualquier GPU. */
export function toHalf(a, k) {
  const lut = new Uint16Array(65536), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 1; i < 65536; i++) { f[0] = i * k; const b = u[0] + 0x1000; lut[i] = (((b >> 23) - 112) << 10) | ((b >> 13) & 1023); }
  const o = new Uint16Array(a.length);
  for (let i = 0; i < a.length; i++) o[i] = lut[a[i]];
  return o;
}

/** Descarga ya la imagen comprimida, pero no la decodifica hasta que se pide. */
/** Inventario de árboles para dibujarlos en 3D (ver trees.js). */
export async function treeFile() {
  const r = await fetch(url('trees.bin'));
  if (!r.ok) throw new Error('trees.bin ' + r.status);
  return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export function picture(name, onBytes = () => {}) {
  const blob = bytes(name + '.webp', onBytes).then((s) => new Response(s, { headers: { 'content-type': 'image/webp' } }).blob());
  blob.catch(() => {});   // el error sale al pedirla
  return async () => createImageBitmap(await blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

/** Máscara de las mallas 3D (tools/mesh.py): celdas de 32 m sobre toda la región; 255 = malla urbana, 128 = solo la de 2025. */
async function coverage() {
  const im = await createImageBitmap(await (await fetch(url('malla.png'))).blob()), c = new OffscreenCanvas(1280, 1280).getContext('2d');
  c.drawImage(im, 0, 0); const p = c.getImageData(0, 0, 1280, 1280).data, o = new Uint8Array(1280 * 1280);
  for (let i = 0; i < o.length; i++) o[i] = p[4 * i];
  return o;
}

/** Las imágenes se devuelven como funciones que las decodifican, para subirlas a la GPU de una en una. */
export async function loadAll(hd, mini, onProgress) {
  const meta = await (await fetch(url('meta.json'))).json();
  const total = (hd ? 40 : 17) * 1e6;
  let got = 0;
  const tick = (n) => { got += n; onProgress(Math.min(0.9, got / total * 0.9)); };
  const gz = async (n) => (await bytes(n, tick)).pipeThrough(new DecompressionStream('gzip'));
  const orto = hd ? ['city_00', 'city_10', 'city_01', 'city_11'] : [mini ? 'city_mini' : 'city_lite'], roofN = hd ? 8192 : 4096;
  const city = orto.map((n) => picture(n, tick)), reg = [picture(hd ? 'reg' : 'reg_lite', tick)];
  const [cityDtm, regDtm, roofFull, obj, sdf, cov, noise0, mask] = await Promise.all([
    gz('city_dtm.bin').then((s) => decode16(s, 2048)), gz('reg_dtm.bin').then((s) => decode16(s, 2048)),
    gz(hd ? 'city_roof_hd.bin' : 'city_roof.bin').then((s) => decode16(s, roofN)), gz('city_obj.bin').then((s) => decode8(s, 4096, 4)),
    gz('city_sdf.bin').then((s) => decode8(s, 8192, 1, !hd)), gz('reg_cov.bin').then((s) => decode8(s, 2048, 2)),
    gz('noise.bin').then(async (s) => new Uint8Array(await new Response(s).arrayBuffer())), coverage(),
  ]);
  const sdfN = hd ? 8192 : 4096, roof = hd ? halfMax(roofFull, roofN) : roofFull;      // copia a 2 m para la pirámide y las consultas en CPU
  onProgress(0.97); await pause();
  const cityMax = maxPyramid(cityDtm, cityObjMax(obj, roof, meta), 2048); await pause();
  const regMax = maxPyramid(regDtm, regObjMax(cov, meta), 2048);
  const N = 96, M = N * N * N, noise = new Uint8Array(M * 2);
  for (let i = 0; i < M; i++) {
    const s = i % N === 0;
    noise[2 * i] = s ? noise0[i] : noise0[i] + noise[2 * i - 2];
    noise[2 * i + 1] = s ? noise0[M + i] : noise0[M + i] + noise[2 * i - 1];
  }
  onProgress(1);
  return { meta, cityDtm, regDtm, obj, roof, roofFull, roofN, sdf, sdfN, cov, cityMax, regMax, noise, noiseN: N, mask, city, cityN: hd ? 8192 : mini ? 2048 : 4096, reg, regN: hd ? 4096 : 2048 };
}
