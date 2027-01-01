import test from 'node:test';
import assert from 'node:assert/strict';
import { readNode, readGlb, Mesh } from '../web/js/mesh.js';

const crs = (o, r) => ({ ESRI_crs: { transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...o, 1], boundingVolume: { box: [0, 0, 0, r, 0, 0, 0, r, 0, 0, 0, r] } } });

test('el árbol acumula orígenes UTM y los pasa al mundo (x este, y cota, z sur)', () => {
  const n = readNode({ geometricError: 10, extensions: crs([525796, 4744196, 500.45], 50), content: { uri: 'L4/a.glb' },
    children: [{ geometricError: 5, extensions: crs([10, 20, 1], 25), content: { uri: 'L3/b.json' } }] }, 'https://x/s/tileset.json', [0, 0, 0]);
  n.o.forEach((v, i) => assert.ok(Math.abs(v - [100, 500, -100][i]) < 1e-6));
  n.kids[0].o.forEach((v, i) => assert.ok(Math.abs(v - [110, 501, -120][i]) < 1e-6));
  assert.equal(n.lv, 4); assert.equal(n.uri, 'https://x/s/L4/a.glb'); assert.equal(n.kids[0].sub.url, 'https://x/s/L3/b.json');
});

test('GLB: ejes, normales hacia arriba y soldadura de vértices duplicados', () => {
  const P = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), T = new Float32Array(12).fill(.5), I = new Uint16Array([0, 1, 2, 3, 4, 5]), img = new Uint8Array(4);
  const views = [P, T, I, img]; let at = 0;
  const bufferViews = views.map((v) => { const b = { buffer: 0, byteOffset: at, byteLength: v.byteLength }; at += v.byteLength; return b; });
  let js = JSON.stringify({ accessors: [{ bufferView: 0, componentType: 5126, count: 6 }, { bufferView: 1, componentType: 5126, count: 6 }, { bufferView: 2, componentType: 5123, count: 6 }], bufferViews,
    images: [{ bufferView: 3, mimeType: 'image/jpeg' }], meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2 }] }] });
  js = js.padEnd(Math.ceil(js.length / 4) * 4);
  const buf = new ArrayBuffer(28 + js.length + at), u = new Uint8Array(buf), d = new DataView(buf);
  d.setUint32(12, js.length, true); u.set(new TextEncoder().encode(js), 20);
  views.forEach((v, i) => u.set(new Uint8Array(v.buffer), 28 + js.length + bufferViews[i].byteOffset));
  const g = readGlb(buf), f = new Float32Array(g.vert), q = new Int8Array(g.vert);
  assert.deepEqual([f[20], f[21], f[22]], [1, 0, -1]);          // norte = -z
  for (let i = 0; i < 6; i++) assert.deepEqual([...q.slice(20 * i + 16, 20 * i + 19)], [0, 127, 0]);
  assert.equal(g.image.size, 4); assert.deepEqual([...g.index], [...I]);
});

test('los hijos solo sustituyen al padre cuando están todos', () => {
  const m = new Mesh({}, false, 700), tile = { bytes: 1 }, v = { p: [0, 100, 0], f: [0, -1, 0], r: [1, 0, 0], u: [0, 0, -1], tx: 1, ty: 1 };
  const node = (x, err, lv, kids, t) => ({ o: [x, 0, 0], c: [x, 0, 0], r: [10, 5, 10], err, lv, uri: 'u' + x, sub: null, kids, tile: t, state: 1, used: 0 });
  const a = node(-10, 1, 3, [], tile), b = node(10, 1, 3, [], null), root = node(0, 10, 4, [a, b], tile);
  m.want = []; m.goal = []; m.k = 500;
  assert.deepEqual(m.visit(root, v, true), [root]); assert.deepEqual(m.want, [b]);
  root.err = 1e4; assert.equal(m.visit(root, v, true), null); root.err = 10;   // demasiado basta: mejor el LiDAR
  b.tile = tile; assert.deepEqual(m.visit(root, v, true), [a, b]);
  a.c = [500, 0, 0]; assert.deepEqual(m.visit(root, v, true), [b]);   // fuera de la vista: ni se pide ni se dibuja
});

test('con la memoria llena no pide más y suelta lo que no se ve', () => {
  const freed = [], m = new Mesh({ freeTile: (t) => freed.push(t) }, true, 20), MB = 2 ** 20;
  const t = (mb) => ({ bytes: mb * MB }), a = { tile: t(8), used: 1, lv: 4 }, b = { tile: t(8), used: 5, lv: 4 };
  m.ready = new Set([a, b]); m.bytes = 16 * MB; m.frame = 5; m.list = [b]; m.goal = [b, { state: 0 }]; m.budget = 23 * MB;
  m.trim(); assert.equal(freed.length, 1); assert.equal(a.tile, null); assert.equal(m.bytes, 8 * MB);
  m.list = []; m.release(); assert.equal(m.bytes, 0);
});

test('si el servicio no responde, reintenta y al final se rinde', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); t.mock.method(console, 'warn', () => {});
  let calls = 0; t.mock.method(globalThis, 'fetch', async () => { calls++; throw new Error('sin red'); });
  const m = new Mesh({ freeTile() {} }, true, 100), v = { ty: 1 }, tick = () => new Promise((r) => setImmediate(r));
  for (let i = 0; i < 3; i++) { m.update(v, 500); await tick(); assert.equal(calls, i + 1); m.update(v, 500); assert.equal(calls, i + 1); t.mock.timers.tick(20000); }
  assert.equal(m.failed, true); assert.equal(m.loading, 0);
});

test('con poca memoria converge a un detalle menor que cabe y cubre la vista', async () => {
  const MB = 2 ** 20, v = { p: [0, 300, 0], f: [0, -1, 0], r: [1, 0, 0], u: [0, 0, -1], tx: .7, ty: .7 }; let id = 0, peak = 0;
  const node = (x, z, r, lv) => ({ o: [x, 0, z], c: [x, 0, z], r: [r, 5, r], err: 2 ** lv, lv, uri: 'u' + id++, sub: null, tile: null, state: 0, used: 0,
    kids: lv ? [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => node(x + a * r / 2, z + b * r / 2, r / 2, lv - 1)) : [] });
  const m = new Mesh({ freeTile() {} }, true, 110); m.root = node(0, 0, 200, 4); m.base = m.tol = 2;
  m.fetchNode = (n) => m.job(n, async () => { await null; n.tile = { bytes: 5 * MB }; m.bytes += 5 * MB; (m.ready ??= new Set()).add(n); });
  for (let i = 0; i < 400; i++) { m.update(v, 800); await new Promise((r) => setImmediate(r)); peak = Math.max(peak, m.bytes); }
  assert.ok(peak <= 110 * MB, `pico ${peak / MB}`); assert.ok(m.list.length > 0, 'sin cobertura'); assert.ok(m.tol > 2);
  const k = m.key; for (let i = 0; i < 60; i++) { m.update(v, 800); await new Promise((r) => setImmediate(r)); } assert.equal(m.key, k, 'oscila');
  m.tol = m.floor = m.base * 6; m.update(v, 800); assert.deepEqual(m.list, []);   // demasiado basto: modelo LiDAR
});
