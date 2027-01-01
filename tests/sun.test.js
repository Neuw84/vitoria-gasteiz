import test from 'node:test';
import assert from 'node:assert/strict';
import { sunAt, sunTimes, toLatLon } from '../web/js/geo.js';
import { interpret } from '../web/js/weather.js';

const near = (a, b, e) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);

test('UTM → geográficas en el centro de Vitoria', () => {
  const p = toLatLon(525696, 4744096); near(p.lat, 42.849, .002); near(p.lon, -2.6855, .002);
});
test('altura del sol al mediodía en solsticios y equinoccio', () => {
  for (const [d, el] of [['2026-06-21', 70.6], ['2026-12-21', 23.7], ['2026-03-20', 47.1]]) {
    const t = sunTimes(new Date(d + 'T12:00Z')), s = sunAt(new Date(Date.parse(d + 'T00:00Z') + t.transit * 60000));
    near(s.el * 180 / Math.PI, el, .25); near(s.az, 180, .6);
  }
});
test('orto y ocaso del 21 de junio (6:33 y 21:52 hora local, ±3 min)', () => {
  const t = sunTimes(new Date('2026-06-21T12:00Z')); near(t.rise + 120, 393, 3); near(t.set + 120, 1312, 3);
});
test('textos de Euskalmet', () => {
  near(interpret('Nuboso: entre 4/8 y 5/8 de cielo cubierto').cover, .5625, 1e-9);
  assert.equal(interpret('Lluvia fuerte: precipitación').rain, 1);
  assert.equal(interpret('Nieblas').fog, 1);
  const w = interpret('Despejado', 'El viento del suroeste seguirá siendo intenso, con rachas.');
  assert.equal(w.windDir, 225); assert.equal(w.windSpeed, 22);
});
