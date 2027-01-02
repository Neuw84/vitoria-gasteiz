import test from 'node:test';
import assert from 'node:assert/strict';
import { hours, skyAt, describe } from '../web/js/weather.js';

const day = (iso) => Array.from({ length: 24 }, (_, h) => `${iso}T${String(h).padStart(2, '0')}:00`);
const json = (over = {}) => {
  const time = [...day('2027-01-02'), ...day('2027-01-03')], fill = (v) => time.map(() => v);
  return { hourly: { time, cloud_cover_low: fill(0), cloud_cover_mid: fill(0), cloud_cover_high: fill(0), precipitation: fill(0), visibility: fill(30000),
    wind_speed_10m: fill(10), wind_direction_10m: fill(270), ...over } };
};

test('un cielo despejado por horas', () => {
  const t = hours(json());
  assert.deepEqual(Object.keys(t), ['2027-01-02', '2027-01-03']);
  assert.equal(t['2027-01-02'].length, 24);
  const s = skyAt(t, '2027-01-02', 720);
  assert.ok(s.cover < .01 && s.rain === 0 && s.fog === 0);
  assert.equal(s.windDir, 270);
  assert.equal(describe(s), 'despejado');
});

test('las nubes bajas y medias cubren; las altas son cirros', () => {
  const j = json();
  j.hourly.cloud_cover_low = j.hourly.time.map(() => 50); j.hourly.cloud_cover_mid = j.hourly.time.map(() => 50);
  let s = skyAt(hours(j), '2027-01-02', 600);
  assert.ok(Math.abs(s.cover - .75) < 1e-9);
  assert.equal(describe(s), 'muy nuboso');
  const k = json({}); k.hourly.cloud_cover_high = k.hourly.time.map(() => 100);
  s = skyAt(hours(k), '2027-01-02', 600);
  assert.ok(s.cover < .01 && s.cirrus > .9);
  assert.equal(describe(s), 'nubes altas');
});

test('interpola entre horas y enlaza con el día siguiente', () => {
  const j = json();
  j.hourly.wind_speed_10m = j.hourly.time.map((_, i) => i);
  const t = hours(j);
  assert.ok(Math.abs(skyAt(t, '2027-01-02', 630).windSpeed - 10.5) < 1e-9);
  assert.ok(Math.abs(skyAt(t, '2027-01-02', 23 * 60 + 30).windSpeed - 23.5) < 1e-9);   // 23:30 mira a las 00:00 del día 3
  assert.equal(skyAt(t, '2027-01-03', 23 * 60 + 30).windSpeed, 47);                     // sin día siguiente se queda en la última hora
});

test('la lluvia cierra el cielo y la poca visibilidad da bruma', () => {
  const j = json();
  j.hourly.precipitation = j.hourly.time.map(() => 4); j.hourly.visibility = j.hourly.time.map(() => 800);
  const s = skyAt(hours(j), '2027-01-02', 300);
  assert.ok(s.cover >= .75 && s.rain === 1 && s.fog === 1);
  assert.equal(describe(s), 'muy nuboso, lluvia fuerte, niebla');
  assert.equal(describe({ ...s, fog: .9 }), 'muy nuboso, lluvia fuerte, neblina');
});

test('un cambio brusco de una hora se suaviza', () => {
  const j = json();
  j.hourly.cloud_cover_low[12] = 100;
  const t = hours(j)['2027-01-02'];
  assert.ok(Math.abs(t[12].cover - .5) < 1e-9 && Math.abs(t[11].cover - .25) < 1e-9 && t[10].cover === 0);
});

test('sin datos o con huecos no falla', () => {
  assert.deepEqual(hours({}), {});
  assert.equal(skyAt({}, '2027-01-02', 600), null);
  assert.equal(skyAt(null, '2027-01-02', 600), null);
  const j = json(); j.hourly.visibility[5] = null; j.hourly.precipitation[5] = null; j.hourly.cloud_cover_low[5] = null;
  const s = skyAt(hours(j), '2027-01-02', 300);
  assert.ok(Number.isFinite(s.cover) && s.fog === 0 && s.rain === 0);
});
