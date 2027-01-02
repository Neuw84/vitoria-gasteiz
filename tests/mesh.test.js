import test from 'node:test';
import assert from 'node:assert/strict';
import { readNode, readGlb, Mesh, geoid } from '../web/js/mesh.js';
import { fromEcef } from '../web/js/geo.js';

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
  root.err = 1e4; const part = m.visit(root, v, true); assert.deepEqual([...part], [a]); assert.equal(part.hole, true); root.err = 10;   // padre demasiado basto: lo que haya, y el LiDAR rellena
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
  const m = new Mesh({ freeTile() {} }, true, 100), v = { p: [0, 100, 0], f: [0, -1, 0], r: [1, 0, 0], u: [0, 0, -1], tx: 1, ty: 1 }, tick = () => new Promise((r) => setImmediate(r));
  for (let i = 0; i < 3; i++) { m.update(v, 500); await tick(); assert.equal(calls, 2 * i + 2); m.update(v, 500); assert.equal(calls, 2 * i + 2); t.mock.timers.tick(20000); }   // dos mallas: la urbana y la de 2025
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
});

test('si ni con poco detalle cabe la vista, renuncia a lo lejano y conserva lo cercano', async () => {
  const MB = 2 ** 20, v = { p: [0, 2, 0], f: [0, 0, -1], r: [1, 0, 0], u: [0, 1, 0], tx: .7, ty: .7 };
  const m = new Mesh({ freeTile() {} }, true, 110);
  const node = (z, more) => ({ o: [0, 0, z], c: [0, 0, z], r: [20, 5, 20], err: .1, lv: 0, uri: 'u' + z, sub: null, tile: null, state: 0, used: 0, kids: [], ...more });
  m.root = node(0, { r: [1e7, 1e7, 1e7], err: 1e9, uri: null, kids: Array.from({ length: 40 }, (_, i) => node(-30 - i * 100)) });   // 40 teselas de 10 MB hasta 4 km
  m.fetchNode = (n) => m.job(n, async () => { await null; n.tile = { bytes: 10 * MB }; m.bytes += 10 * MB; (m.ready ??= new Set()).add(n); });
  const run = async (n) => { for (let i = 0; i < n; i++) { m.update(v, 800); await new Promise((r) => setImmediate(r)); assert.ok(m.bytes <= 110 * MB); } };
  await run(500);
  assert.ok(m.list.some((n) => n.uri === 'u-30') && m.list.length >= 4, `quedan ${m.list.length}`);
  const k = m.key; await run(60); assert.equal(m.key, k, 'oscila');
  v.p = [0, 2, -3900]; await run(500); assert.ok(m.list.length && m.reach > 4000, 'al moverse a un sitio que cabe, recupera el alcance');
});

test('geocéntricas → UTM: coincide con PROJ al milímetro', () => {
  const ref = [[[4678621.24903785, -219452.59283764605, 4315579.801713367], [525696, 4744096, 530]], [[4662528.535156919, -238741.78488384958, 4332813.41783352], [505600, 4766960, 1200]],
    [[4691808.241008034, -199242.6047980916, 4302120.836891757], [546560, 4726000, 400]]];
  for (const [xyz, enh] of ref) fromEcef(...xyz).forEach((c, i) => assert.ok(Math.abs(c - enh[i]) < 1e-3, `${c} ≠ ${enh[i]}`));
});

test('malla de 2025: la matriz a geocéntricas se acumula, la caja pasa al mundo y lo de fuera del mapa se descarta', () => {
  // ejes este, norte y arriba en el centro de la ciudad, como columnas de la transformación
  const lat = 42.849011852286786 * Math.PI / 180, lon = -2.6855130285222018 * Math.PI / 180, sl = Math.sin(lat), cl = Math.cos(lat), so = Math.sin(lon), co = Math.cos(lon);
  const T = [-so, co, 0, 0, -sl * co, -sl * so, cl, 0, cl * co, cl * so, sl, 0, 4678621.24903785, -219452.59283764605, 4315579.801713367, 1];
  const shift = (x, y) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1], bv = { box: [0, 0, 0, 100, 0, 0, 0, 50, 0, 0, 0, 20] };
  const n = readNode({ geometricError: 50, transform: T, boundingVolume: bv, refine: 'ADD', content: { uri: 'L5/a.glb' }, children: [
    { geometricError: 25, transform: shift(1000, 2000), boundingVolume: bv, content: { uri: '../L4/b.glb' } },
    { geometricError: 25, transform: shift(90000, 0), boundingVolume: bv, content: { uri: '../L4/c.glb' } }] }, 'https://x/s/L5/t.json', [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const y = 530 - geoid(0, 0);
  n.c.forEach((c, i) => assert.ok(Math.abs(c - [0, y, 0][i]) < .01, `centro ${n.c}`));
  n.r.forEach((c, i) => assert.ok(Math.abs(c - [100, 20, 50][i]) < 1.5, `caja ${n.r}`));   // la cuadrícula UTM gira 0,2° respecto al norte
  assert.equal(n.add, true); assert.equal(n.kids.length, 1); assert.equal(n.kids[0].lv, 4);
  const k = n.kids[0]; assert.ok(Math.abs(k.c[0] - 1000) < 12 && Math.abs(k.c[2] + 2000) < 12, `hijo ${k.c}`);
});

test('malla de 2025: no se usa donde manda la malla urbana', () => {
  const m = new Mesh({}, false, 700), cells = 1280; m.mask = new Uint8Array(cells * cells).fill(128);
  for (let y = 700; y < 720; y++) for (let x = 600; x < 640; x++) m.mask[y * cells + x] = 255;   // x de -896 a 384, z de -464 a 176
  const node = (c, r) => ({ c, r, m: [1] });
  assert.equal(m.inside(node([-300, 500, -100], [100, 50, 100])), true);
  assert.equal(m.inside(node([350, 500, -100], [100, 50, 100])), false);   // asoma fuera
  assert.equal(m.inside(node([-21000, 500, 0], [100, 50, 100])), false);   // fuera de la región
});
