import test from 'node:test';
import assert from 'node:assert/strict';
import { tree, Trees, quota, HABITS, H0, D0, N } from '../web/js/trees.js';

test('cada porte y semilla da un árbol distinto, con el tamaño de referencia', () => {
  const seen = new Set();
  for (let h = 0; h < HABITS.length; h++) for (let s = 0; s < 2; s++) {
    const t = tree(h, s), n = t.vert.byteLength / 20, D = new DataView(t.vert);
    assert.ok(n > 2000 && n < 65536 && t.index instanceof Uint16Array, `vértices del porte ${h}`);
    assert.ok(Math.max(...t.index) < n);
    let top = 0, wide = 0;
    for (let i = 0; i < n; i++) { top = Math.max(top, D.getFloat32(i * 20 + 4, true)); wide = Math.max(wide, Math.hypot(D.getFloat32(i * 20, true), D.getFloat32(i * 20 + 8, true))); }
    assert.ok(Math.abs(top - H0) < .01, `altura ${top}`);
    assert.ok(Math.abs(wide - D0 * .55) < .01, `copa ${wide}`);
    seen.add(`${n},${t.index.length},${D.getFloat32(20 * 500, true)}`);
  }
  assert.equal(seen.size, HABITS.length * 2);
  assert.deepEqual(new Uint8Array(tree(0, 1).vert), new Uint8Array(tree(0, 1).vert));   // misma semilla, mismo árbol
});

function file(list) {   // como trees.bin ya descomprimido: n y columnas x, z, altura, copa y porte
  const n = list.length, b = new Uint8Array(4 + 7 * n), D = new DataView(b.buffer);
  D.setUint32(0, n, true);
  list.forEach(([x, z, h, d, k], i) => { D.setUint16(4 + 2 * i, (x + 4096) * 8, true); D.setUint16(4 + 2 * n + 2 * i, (z + 4096) * 8, true); b[4 + 4 * n + i] = h / .2; b[4 + 5 * n + i] = d / .1; b[4 + 6 * n + i] = k; });
  return b;
}
const world = { ground: (x) => 500 + x * .01 };

test('elige los árboles cercanos y recorta sus copas en la máscara', () => {
  const T = new Trees(file([[10, 20, 8, 6, 0], [40, 20, 12, 4, 2], [300, 300, 10, 5, 1]].sort((a, b) => (a[1] + 4096 >> 6) * 128 + (a[0] + 4096 >> 6) - ((b[1] + 4096 >> 6) * 128 + (b[0] + 4096 >> 6)))), world);
  assert.equal(T.near(0, 0, 100).length, 2);
  const m = T.update([0, 502, 0], 100);
  assert.equal(T.set.length, 2);
  assert.deepEqual(T.tr, [-N / 2, -N / 2, 500, 100]);
  const at = (x, z) => m[((Math.floor(z) + N / 2) * N + Math.floor(x) + N / 2) * 4];
  assert.ok(at(10, 20) > 127 && at(12, 21) > 127, 'dentro de la copa');
  assert.ok(at(20, 20) < 127 && at(-50, -50) === 0, 'fuera');
  assert.equal(m[((20 + N / 2) * N + 100 + N / 2) * 4 + 1], 128 + 4, 'cota del terreno en pasos de 0,25 m');   // 1 m más alto a 100 m
  assert.equal(T.update([3, 502, -2], 100), null, 'sin cambiar de ventana no se rehace');
  assert.equal(T.update([0, 900, 0], 100).some((v) => v), false, 'desde arriba no hay árboles 3D');
  assert.deepEqual(T.tr, [0, 0, 0, 0]);
});

const ahead = { p: [0, 502, 0], f: [0, 0, 1], r: [-1, 0, 0], tx: .7 };
test('las teselas llevan posición, escala y giro de cada ejemplar', () => {
  const T = new Trees(file([[10, 20, 8, 6, 0], [12, 24, 16, 3, 3]]), world), made = [];
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }) };
  const R = { addTile: (t) => { made.push(t); return { id: made.length }; }, freeTile() {} };
  T.update([0, 502, 0], 100);
  const a = T.list(ahead, R);
  assert.equal(made.length, 1, 'una variante nueva por fotograma');
  const b = T.list(ahead, R);
  assert.equal(b.length, 2);
  const k = b.find((t) => Math.abs(t.o[0] - 10) < .01);
  assert.ok(a.length >= 1 && k.kind === 3 && Math.abs(k.o[1] - (500.1 - 502)) < 1e-3 && Math.abs(k.o[2] - 20) < .01);
  assert.ok(Math.abs(k.s[0] - 6 / D0) < 1e-6 && Math.abs(k.s[1] - 8 / H0) < 1e-6 && Math.abs(k.s[2] ** 2 + k.s[3] ** 2 - 1) < 1e-6);
  assert.equal(T.list({ ...ahead, f: [0, 0, -1], r: [1, 0, 0] }, R).length, 0, 'lo de detrás no se dibuja');
  // con más árboles a la vista que el máximo, el radio se ajusta a donde alcanzan y cambia poco a poco
  const many = new Trees(file(Array.from({ length: 50 }, (_, i) => [0, 10 + i, 8, 4, 0])), world); many.update([0, 502, 0], 100);
  many.list(ahead, R, 10); assert.ok(many.R < 100 && many.R > 60, `sin saltos: ${many.R}`);
  for (let i = 0; i < 60; i++) many.list(ahead, R, 10);
  assert.ok(many.tr[3] > 15 && many.tr[3] < 20, `radio ${many.tr[3]}`); assert.ok(many.list(ahead, R, 10).length <= 11);
  delete globalThis.document;
});

test('si la GPU no llega se quitan árboles, y vuelven cuando sobra', () => {
  let n = 120;
  for (let i = 0; i < 3; i++) n = quota(n, Math.min(n, 100), .5, 120);
  assert.ok(n > 8 && n < 60, `baja poco a poco: ${n}`);
  for (let i = 0; i < 20; i++) n = quota(n, n, .5, 120);
  assert.equal(n, 0, 'un móvil que no puede se queda sin ellos');
  assert.equal(quota(0, 0, .8, 120), 0, 'sin margen no vuelven');
  for (let i = 0; i < 60; i++) n = quota(n, n, 1.1, 120);
  assert.equal(n, 120);
  assert.equal(quota(120, 0, .4, 120), 120, 'sin árboles a la vista no se culpa a los árboles');
});
