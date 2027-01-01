import test from 'node:test';
import assert from 'node:assert/strict';
import { Spring, rubber, flightPath, Camera } from '../web/js/camera.js';

const flat = { ground: () => 500, height: () => 500, inside: () => true };
const make = () => new Camera(flat, { x: 0, z: 0, dist: 1000, yaw: 0, pitch: 40 }, false);
const near = (a, b, e) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);

test('el muelle no depende del framerate', () => {
  for (const z of [1, 0.7]) {
    const run = (n) => { const s = new Spring(0); s.goal = 10; s.v = 30; for (let i = 0; i < n; i++) s.step(0.5 / n, 8, z); return s; };
    const a = run(1), b = run(60);
    near(a.x, b.x, 1e-9); near(a.v, b.v, 1e-8);
  }
});

test('el vuelo óptimo empieza y termina donde debe, y se aleja a mitad', () => {
  const p = flightPath(500, 800, 12000), a = p.at(0), b = p.at(p.S), m = p.at(p.S / 2);
  near(a.f, 0, 1e-9); near(a.w, 500, 1e-6); near(b.f, 1, 1e-6); near(b.w, 800, 1e-3);
  assert.ok(m.w > 3000);
  const z = flightPath(1000, 200, 0); near(z.at(z.S).w, 200, 1e-6);
});

test('la goma cede pero con resistencia creciente', () => {
  assert.equal(rubber(5, 0, 10, 100), 5);
  const a = rubber(20, 0, 10, 100) - 10, b = rubber(110, 0, 10, 100) - 10;
  assert.ok(a < 10 && b < 100 && b < 10 * a);
});

test('al soltar hay inercia que frena y se detiene', () => {
  const c = make(); c.hold();
  for (let i = 0; i < 20; i++) { c.nudge({ x: 12 }); c.step(1 / 60); }
  const x0 = c.x; c.release();
  let n = 0; while (c.step(1 / 60) && n++ < 600);
  assert.ok(c.x > x0 + 60, `inercia ${c.x - x0}`); assert.ok(n < 300, `frames ${n}`);
});

test('fuera de límites rebota y vuelve dentro', () => {
  const c = make(); c.hold();
  for (let i = 0; i < 30; i++) { c.nudge({ pitch: 4 }); c.step(1 / 60); }
  assert.ok(c.s.pitch.x > 89); c.release();
  let min = 99, n = 0; while (c.step(1 / 60) && n++ < 600) min = Math.min(min, c.s.pitch.x);
  near(c.s.pitch.x, 89, 1e-6); assert.ok(min < 89, 'debe sobrepasar un poco al volver');
});

test('flyTo llega al destino por el giro corto', () => {
  const c = make(); c.s.yaw.set(350); c.flyTo({ x: 5000, z: -3000, dist: 400, yaw: 10, pitch: 25 });
  let n = 0; while (c.step(1 / 60) && n++ < 900);
  near(c.x, 5000, 1); near(c.z, -3000, 1); near(c.dist, 400, 1); near(c.yaw, 370, .1);
});
