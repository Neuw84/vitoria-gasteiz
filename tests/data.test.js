import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decode8, decode16 } from '../web/js/data.js';

const file = (n) => readFileSync(new URL(`../web/data/${n}`, import.meta.url));
const stream = (n) => new Blob([file(n)]).stream().pipeThrough(new DecompressionStream('gzip'));
const same = (a, b) => assert.ok(Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength)));

// referencia directa, con todo en memoria
function ref8(s, n, ch) {
  const o = new Uint8Array(n * n * ch);
  for (let c = 0, k = 0; c < ch; c++) for (let y = 0; y < n; y++) for (let x = 0, run = 0; x < n; x++) { run = (run + s[k++]) & 255; o[(y * n + x) * ch + c] = run + (y ? o[((y - 1) * n + x) * ch + c] : 0); }
  return o;
}

test('descompresión por filas idéntica a la directa (8 bits, 2 canales)', async () => {
  same(await decode8(stream('reg_cov.bin'), 2048, 2), ref8(gunzipSync(file('reg_cov.bin')), 2048, 2));
});

test('descompresión por filas idéntica a la directa (16 bits)', async () => {
  const s = gunzipSync(file('city_dtm.bin')), n = 2048, o = new Uint16Array(n * n);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0, run = 0; x < n; x++, i++) { const z = s[i] | s[i + n * n] << 8; run = (run + ((z >> 1) ^ -(z & 1))) | 0; o[i] = run + (y ? o[i - n] : 0); }
  same(await decode16(stream('city_dtm.bin'), n), o);
});

test('reducción a la mitad al vuelo', async () => {
  const n = 8192, m = 4096, f = ref8(gunzipSync(file('city_sdf.bin')), n, 1), o = new Uint8Array(m * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const i = 2 * (y * n + x); o[y * m + x] = (f[i] + f[i + 1] + f[i + n] + f[i + n + 1] + 2) >> 2; }
  same(await decode8(stream('city_sdf.bin'), n, 1, true), o);
});

test('un archivo cortado da error en vez de un mapa roto', async () => {
  await assert.rejects(decode8(new Blob([new Uint8Array(100)]).stream(), 64, 1), /incompletos/);
});
