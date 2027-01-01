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

async function gunzip(name, onBytes) {
  const s = (await bytes(name, onBytes)).pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

const pause = () => new Promise((r) => setTimeout(r, 0));

/** Deshace el predictor de gradiente: e = v - izq - arriba + diagonal. */
async function decode8(src, n, ch) {
  const out = new Uint8Array(n * n * ch);
  for (let c = 0; c < ch; c++) {
    let s = c * n * n;
    for (let y = 0; y < n; y++) {
      let run = 0, o = y * n * ch + c, up = o - n * ch;
      for (let x = 0; x < n; x++, o += ch, up += ch) {
        run = (run + src[s++]) & 255;
        out[o] = y ? run + out[up] : run;
      }
    }
    await pause();
  }
  return out;
}

function decode16(src, n) {
  const out = new Uint16Array(n * n), hi = n * n;
  for (let y = 0, i = 0; y < n; y++) {
    let run = 0;
    for (let x = 0; x < n; x++, i++) {
      const z = src[i] | (src[i + hi] << 8);
      run = (run + ((z >> 1) ^ -(z & 1))) | 0;
      out[i] = y ? run + out[i - n] : run;
    }
  }
  return out;
}

/** Reduce a la mitad una imagen de un canal (media 2×2). */
function half(a, n) {
  const m = n >> 1, o = new Uint8Array(m * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
    const i = 2 * (y * n + x);
    o[y * m + x] = (a[i] + a[i + 1] + a[i + n] + a[i + n + 1] + 2) >> 2;
  }
  return o;
}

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
function toHalf(a, k) {
  const lut = new Uint16Array(65536), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 1; i < 65536; i++) { f[0] = i * k; const b = u[0] + 0x1000; lut[i] = (((b >> 23) - 112) << 10) | ((b >> 13) & 1023); }
  const o = new Uint16Array(a.length);
  for (let i = 0; i < a.length; i++) o[i] = lut[a[i]];
  return o;
}

async function bitmap(name, onBytes) {
  const b = await new Response(await bytes(name, onBytes)).blob();
  return createImageBitmap(new Blob([b], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

/** Máscara de la malla 3D (tools/mesh.py): 512×512 celdas de 32 m. */
async function coverage() {
  const im = await createImageBitmap(await (await fetch(url('malla.png'))).blob()), c = new OffscreenCanvas(512, 512).getContext('2d');
  c.drawImage(im, 0, 0); const p = c.getImageData(0, 0, 512, 512).data, o = new Uint8Array(512 * 512);
  for (let i = 0; i < o.length; i++) o[i] = p[4 * i];
  return o;
}

export async function loadAll(hd, onProgress) {
  const meta = await (await fetch(url('meta.json'))).json();
  const total = (hd ? 40 : 17) * 1e6;
  let got = 0;
  const tick = (n) => { got += n; onProgress(Math.min(0.9, got / total * 0.9)); };
  const gz = (n) => gunzip(n, tick);
  const orto = hd ? ['city_00', 'city_10', 'city_01', 'city_11'] : ['city_lite'];
  const [dtmC, dtmR, roof0, obj0, sdf0, cov0, noise0, mask, reg, ...city] = await Promise.all([
    gz('city_dtm.bin'), gz('reg_dtm.bin'), gz(hd ? 'city_roof_hd.bin' : 'city_roof.bin'), gz('city_obj.bin'), gz('city_sdf.bin'), gz('reg_cov.bin'), gz('noise.bin'), coverage(),
    bitmap(hd ? 'reg.webp' : 'reg_lite.webp', tick), ...orto.map((n) => bitmap(n + '.webp', tick)),
  ]);
  onProgress(0.92); await pause();
  const cityDtm = decode16(dtmC, 2048), regDtm = decode16(dtmR, 2048);
  const roofN = hd ? 8192 : 4096, roofFull = decode16(roof0, roofN); await pause();
  const roof = hd ? halfMax(roofFull, roofN) : roofFull;      // copia a 2 m para la pirámide y las consultas en CPU
  const obj = await decode8(obj0, 4096, 4);
  onProgress(0.95);
  let sdf = await decode8(sdf0, 8192, 1), sdfN = 8192;
  if (!hd) { sdf = half(sdf, 8192); sdfN = 4096; }
  const cov = await decode8(cov0, 2048, 2);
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
  return { meta, cityDtm, regDtm, obj, roof, roofF: toHalf(roofFull, meta.qz), roofN, sdf, sdfN, cov, cityMax, regMax, noise, noiseN: N, mask, city, reg };
}
