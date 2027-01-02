import { createRenderer, UNIFORMS } from './gpu.js';
import { loadAll, picture, treeFile } from './data.js';
import { World, sunAt, sunDir, sunTimes, LAT, CONV, ORIGIN, toLatLon } from './geo.js';
import { forecast, interpret, hourly, skyAt, describe } from './weather.js';
import { Camera } from './camera.js';
import { Mesh } from './mesh.js';
import { Trees, quota } from './trees.js';

const $ = (s) => document.querySelector(s), q = new URLSearchParams(location.search);
const rad = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;

// ------------------------------------------------------------------ memoria
// Si la pestaña se cierra sola (falta de memoria) no llega `pagehide` y la marca se queda puesta: la próxima carga pide menos.
const mem = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };
let saver = Math.min(2, +(mem.get('ahorro') ?? 0) + (mem.get('abierto') ? 1 : 0));   // 0 normal, 1 mitad de memoria, 2 sin malla 3D
if (saver > 1 && !mem.get('abierto') && !mem.get('indulto')) { saver = 1; mem.set('indulto', 1); }   // tras una sesión que acabó bien, la malla tiene otra oportunidad (una sola)
if (q.has('ahorro')) saver = +q.get('ahorro');
mem.set('ahorro', saver); mem.set('abierto', 1);
addEventListener('pagehide', () => mem.set('abierto', null));
addEventListener('pageshow', (e) => { if (e.persisted) mem.set('abierto', 1); });
const ram = navigator.deviceMemory ?? (touch ? 4 : 8);   // Safari y Firefox no lo dicen
const meshMB = Math.max(110, (touch ? (ram >= 8 ? 220 : 140) : ram >= 8 ? 600 : 300) / (saver ? 2 : 1));

// ------------------------------------------------------------------ tiempo (hora oficial de Vitoria)
const fmtTZ = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const local = (d) => { const p = Object.fromEntries(fmtTZ.formatToParts(d).map((x) => [x.type, x.value])); return { iso: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute }; };
function toDate(iso, min) {
  const u = Date.parse(iso + 'T00:00:00Z') + min * 60000;
  const off = (d) => { const l = local(new Date(d)); return Date.parse(l.iso + 'T00:00:00Z') + l.min * 60000 - Math.floor(d / 60000) * 60000; };
  return new Date(u - off(u - off(u)));
}
const hhmm = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

// ------------------------------------------------------------------ estado
const now = local(new Date());
const S = {
  iso: q.get('d') ?? now.iso, min: q.has('t') ? +q.get('t') : now.min, playing: false, mode: +(q.get('mode') ?? 0),
  sky: interpret('entre 2/8 y 3/8'), cover: 0.3, fog: 0, path: q.has('path'), names: true, wind: [0, 0],
};
if (!q.has('t')) {   // de noche se abre con la luz de la tarde; «Ahora» lleva a la hora real
  const d = toDate(S.iso, S.min), t = sunTimes(d);
  if (sunAt(d).el < 3 * rad) S.min = local(new Date(Math.floor(toDate(S.iso, 720) / 864e5) * 864e5 + (t.set - 80) * 60000)).min;
}
const at = (e, n) => [e - ORIGIN.e, ORIGIN.n - n];
const PLACES = [   // nombre, este, norte, distancia, rumbo, inclinación, clase
  ['Virgen Blanca', 526705, 4743825, 520, 20, 32], ['Catedral de Santa María', 526789, 4744225, 420, -35, 28],
  ['Catedral Nueva', 526385, 4743692, 420, 60, 30], ['Estación', 526750, 4743290, 480, 0, 30],
  ['Mendizorrotza', 525423, 4742763, 620, -30, 32], ['Buesa Arena', 529279, 4745789, 700, 40, 30],
  ['Humedal de Salburua', 529137, 4745134, 1300, 60, 22], ['Embalse de Ullíbarri-Gamboa', 533900, 4753300, 8500, 20, 20],
  ['Gorbeia', 517810, 4764608, 9000, -20, 14, 'peak'], ['Zaldiaran', 521538, 4738054, 4200, 200, 16, 'peak'],
  ['Kapildui', 537828, 4734954, 7000, 150, 14, 'peak'], ['Aeropuerto de Foronda', 522500, 4748900, 2600, 30, 24],
].map(([name, e, n, dist, yaw, pitch, cls]) => ({ name, p: at(e, n), dist, yaw, pitch, cls }));

// ------------------------------------------------------------------ cámara
const narrow = innerWidth < innerHeight;
const [vx, vz] = at(526705, 4743825);
const start = { x: vx, z: vz, dist: calm ? 1500 : 7500, yaw: calm ? 20 : -30, pitch: calm ? 30 : 48 };
const home = { x: vx, z: vz, dist: narrow ? 1900 : 1500, yaw: 20, pitch: 30 };
let preset = false, cam;
for (const k of ['dist', 'yaw', 'pitch']) if (q.has(k)) { start[k] = +q.get(k); preset = true; }
if (q.has('e')) { [start.x, start.z] = at(+q.get('e'), +q.get('n')); preset = true; }
const FOV = 42 * rad;
// árboles 3D: `arboles=N` fija el número; si no, hasta 250 (120 en táctil) y menos si la GPU no da para tanto
const maxTrees = +(q.get('arboles') ?? (touch ? 120 : 250));
let treesOn = false, nTrees = maxTrees, treesAt = 0;
let W, R, mesh, trees = null, view, n = 0, idx = 0, last = 0, prevView = null, moving = true, stillAt = 0, dirty = true, scale = 0.55, cost = 0, over = 0;
let slow = false, canvasK = 0, canvasAt = 0;
const cloudMap = { baked: '', seen: '', at: 0 };   // mapa de sombras de nubes: qué datos tiene, cuáles se vieron por última vez y cuándo cambiaron   // GPU modesta: 30 fps con más resolución; y lienzo ajustado a lo que se llega a calcular

function buildView(goal) {   // goal: vista a la que se dirige la cámara, para anclar los gestos
  const asp = innerWidth / innerHeight, ty = Math.tan(FOV / 2) * (asp < 1 ? Math.min(1.5, 1 / Math.sqrt(asp)) : 1), tx = ty * asp;
  if (!goal) return { p: cam.pose(), ...cam.axes(), tx, ty };
  const g = cam.target(), a = cam.axes(g), c = [g.x, g.y, g.z];
  return { p: c.map((v, i) => v - a.f[i] * g.dist + (i === 1 ? cam.lift.x : 0)), ...a, tx, ty };
}
const ray = (v, px, py) => {
  const a = (px / innerWidth * 2 - 1) * v.tx, b = (1 - py / innerHeight * 2) * v.ty;
  const d = [0, 1, 2].map((i) => v.f[i] + a * v.r[i] + b * v.u[i]), l = Math.hypot(...d);
  return d.map((c) => c / l);
};
function project(v, p) {
  const d = [p[0] - v.p[0], p[1] - v.p[1], p[2] - v.p[2]], dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], z = dot(v.f);
  return z <= 1 ? null : [(dot(v.r) / z / v.tx * .5 + .5) * innerWidth, (.5 - dot(v.u) / z / v.ty * .5) * innerHeight, Math.hypot(...d)];
}

const goTo = (p) => cam.flyTo({ x: p.p[0], z: p.p[1], dist: p.dist * (narrow ? 1.25 : 1), yaw: p.yaw, pitch: p.pitch });

// ------------------------------------------------------------------ luz (mismas fórmulas que common.wgsl)
const BR = [5.8e-6, 13.5e-6, 33.1e-6], BM = [1, 1.05, 1.1].map((v) => v * 4e-6);
function skyCPU(d, sun, sunc, w, turb, night) {
  const y = Math.max(d[1], 0), am = 1 / (y + .15 * Math.pow(93.885 - Math.acos(y) / rad, -1.253));
  const mu = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2], pr = .0596831 * (1 + mu * mu), pm = .0795775 * .36 / Math.pow(1.64 - 1.6 * mu, 1.5);
  return [0, 1, 2].map((i) => {
    const m = BM[i] * turb, fx = Math.exp(-(BR[i] * 8400 + m * 1250) * am), t = lerp(sunc[i], 1, .35 + .4 * Math.max(sun[1], 0));
    return t * (BR[i] * pr + m * pm) / (BR[i] + m) * (1 - fx) * 17 * w + [.35, .6, 1][i] * .11 * (1 - fx) * w * smooth(-.12, .25, sun[1])
      + night * ([.006, .010, .024][i] + [.020, .013, .008][i] * Math.exp(-y * 9));
  });
}
function lighting(sun) {
  const el = sun.el / rad, turb = 1.1 + S.fog * 3 + S.cover * .5;
  const am = 1 / (Math.sin(Math.max(sun.el, 0)) + .15 * Math.pow(Math.max(el, 0) + 3.885, -1.253));
  const gate = smooth(-.6, 1.2, el), w = smooth(-11, 5, el), night = 1 - smooth(-9, 3, el);
  const sunc = BR.map((b, i) => Math.exp(-(b * 8400 + BM[i] * turb * 1250) * am) * gate);
  const amb = [0, 0, 0]; let k = 0;
  for (const h of [.15, .45, .8]) for (let a = 0; a < 6; a++, k++) {
    const c = Math.sqrt(1 - h * h), s = skyCPU([c * Math.cos(a * 1.0472), h, c * Math.sin(a * 1.0472)], sun.dir, sunc, w, turb, night);
    for (let i = 0; i < 3; i++) amb[i] += s[i] / 18;
  }
  const Y = Math.max(sun.dir[1], 0), rain = S.sky.rain * smooth(.6, .9, S.cover);
  const grey = sunc.map((c, i) => (c * w * 3.6 * Y * .30 + (amb[0] + amb[1] + amb[2]) / 3 * .9 + amb[i] * .15) * (1 - .45 * rain) + night * [.016, .013, .012][i]);
  const lum = (c) => .3 * c[0] + .6 * c[1] + .1 * c[2];
  const E = lerp(lum(sunc) * w * 3.6 * Math.max(Y, .06) + lum(amb), lum(grey), S.cover ** 2);
  return { sunc, w, night, turb, amb, grey, exposure: Math.min(0.72 / Math.pow(E + .035, .72), 5), el };
}

// ------------------------------------------------------------------ fotograma
const U = new Float32Array(UNIFORMS), UC = new Float32Array(UNIFORMS), UD = new Float32Array(8);
let frameNo = 0, L = null, sun = null;
const MAX_STILL = +(q.get('muestras') ?? (touch ? 160 : 256));
const hd = () => R.data.sdfN > 4096;

function draw(ts) {
  requestAnimationFrame(draw);
  const dt = Math.min((ts - last) / 1000, .1); last = ts;
  if (R.lost) return restart();
  if (R.pending > 1 || document.hidden) return;
  if (S.playing) {
    const a = S.sky.windDir * rad, k = S.sky.windSpeed * 35 * dt;   // deriva con el viento previsto, acelerada
    S.wind[0] += Math.sin(a) * k; S.wind[1] -= Math.cos(a) * k;
    S.min += dt * 48; if (S.min >= 1440) S.min -= 1440; syncTime(false); }
  const turned = keys(dt) | cam.step(dt);
  const live = S.playing;
  view = buildView();
  let swap = mesh.update(view, innerHeight * Math.min(devicePixelRatio || 1, 1.5));   // teselas nuevas: se vuelve a acumular sin bajar la resolución
  let wood = [];   // árboles 3D junto a la cámara
  if (trees) {
    const R0 = trees.R, m = trees.update(view.p, treesOn && nTrees ? (touch ? 60 : 100) : 0);
    if (m) R.treeMask(m);
    wood = trees.list(view, R, nTrees);
    if (m || trees.R !== R0 || wood.length !== trees.drawn) swap = true;
    trees.drawn = wood.length;
  }
  syncOrtho();
  if (turned || live || dirty) { moving = true; stillAt = ts; n = 0; } else if (moving && ts - stillAt > 90) { moving = false; n = 0; } else if (swap) n = 0;
  if (!moving && n >= MAX_STILL) return;

  // resolución adaptativa: se mide el coste real por píxel de la GPU
  const dpr = Math.min(devicePixelRatio || 1, saver ? 1.25 : 2), full = innerWidth * innerHeight;
  if (cost && moving) {
    // Si a 60 fps no se llega ni a media resolución, se prefiere nitidez: 30 fps con un tercio más de resolución por eje
    const s60 = Math.sqrt((touch ? 17 : 15) / cost / full);
    if (s60 < .5) slow = true; else if (s60 > .66) slow = false;
    if (ts - treesAt > 250 && !q.has('arboles')) { treesAt = ts; nTrees = quota(nTrees, trees?.drawn && trees.seen, s60, maxTrees); }
    scale = clamp(lerp(scale, s60 * (slow ? 1.36 : 1), .12), .3, Math.min(dpr, 1.25));
  }
  const still = cost ? clamp(Math.sqrt(95 / cost / full), Math.min(scale * 1.15, dpr), dpr) : dpr * .8;
  // El revelado corre a la resolución del lienzo: si la escena no va a llegar a ella, un lienzo mayor solo gasta GPU
  const wantK = cost ? clamp(Math.ceil(still * 4) / 4, 1, dpr) : canvasK;
  if (!moving && (wantK > canvasK || wantK <= canvasK - .5) && ts - canvasAt > 4000) { canvasK = wantK; canvasAt = ts; resize(); }
  const sc = q.has('scale') ? +q.get('scale') : moving ? scale : Math.round(still * 8) / 8;
  const w = Math.max(64, Math.round(innerWidth * sc / 8) * 8), h = Math.max(64, Math.round(innerHeight * sc / 8) * 8);
  const cs = moving ? .6 : .85, cw = Math.round(w * cs), ch = Math.round(h * cs);

  if (!sun || dirty || live) updateSun();
  const v = view, o = prevView ?? v, t2 = (a) => 1 / (a * a);
  const mul = (a, k) => a.map((c) => c * k);
  U.set([
    ...v.p, 2 * v.ty / h, ...mul(v.r, v.tx), S.mode, ...mul(v.u, v.ty), frameNo % 4096, ...v.f, L.night,
    ...o.p, prevView ? 1 : 0, ...mul(o.r, o.tx), t2(o.tx), ...mul(o.u, o.ty), t2(o.ty), ...o.f, 0,
    ...sun.dir, L.w, ...L.sunc, L.turb, ...L.amb, 1.1e-5 + S.cover * 1.2e-5 + S.fog ** 2 * 5e-4 + S.sky.rain * 3e-5 * smooth(.6, .9, S.cover),
    w, h, moving ? 0 : 1, 0,
    Math.sin(LAT * rad) * Math.sin(sun.dec), Math.cos(LAT * rad) * Math.cos(sun.dec), T.H0, Math.sin(sun.dec),
    Math.cos(sun.dec), Math.sin(LAT * rad), Math.cos(LAT * rad), CONV,
    S.cover < .02 ? 0 : S.cover, lerp(1750, 1500, S.cover), lerp(900, 2600, clamp(S.sky.tall + S.cover * .15, 0, 1)), lerp(.026, .034, S.cover) * (1 + S.sky.rain),
    S.wind[0], S.wind[1], S.sky.cirrus, 1, ...L.grey, moving ? (touch ? 26 : 40) : (touch ? 52 : 84),
    ...(trees ? trees.tr : [0, 0, 0, 0]),
  ]);
  // cuántas muestras previas se conservan: pocas en movimiento, todas en reposo
  U[31] = dirty && !turned ? 2 : moving ? (live ? 7 : 12) : n === 0 ? 2 : 400;
  // Sombra de nubes: depende del sol, la capa y el viento. Mientras cambian (día animado, arrastre del reloj) cada píxel
  // marcha por las nubes como siempre; cuando llevan 120 ms quietos se hornea el mapa y pasa a bastar una lectura.
  const sk = [32, 33, 34, 56, 57, 58, 59, 60, 61].map((k) => U[k]).join();
  if (sk !== cloudMap.seen) { cloudMap.seen = sk; cloudMap.at = ts; }
  const shadow = sk !== cloudMap.baked && U[56] >= .01 && U[33] >= .01 && ts - cloudMap.at > 120;
  if (shadow) cloudMap.baked = sk;
  U[47] = sk === cloudMap.baked ? 1 : 0;
  UC.set(U); UC[40 + 4] = cw; UC[41 + 4] = ch; UC[3] = 2 * v.ty / ch;
  UC[63] = prevView ? (moving ? .14 : n === 0 ? .4 : 1 / (n + 1.5)) : 1;
  UD.set([S.mode, L.exposure, 0, T.hours, R.canvas.width, R.canvas.height, moving ? 1 : 0, 0]);
  R.frame({ u: U, uc: UC, ud: UD, i: idx, w, h, cw, ch, shadow, tiles: mesh.list.map((k) => ({ tile: k.tile, kind: k.m ? 2 : 1, o: k.o.map((c, i) => c - v.p[i]) })).concat(wood).sort((a, b) => Math.hypot(...a.o) - Math.hypot(...b.o)) });   // de cerca a lejos: la GPU descarta pronto lo tapado
  if (R.ms) cost = lerp(cost || R.ms / (w * h), R.ms / (w * h) * (moving ? 1 : .8), .15);
  idx ^= 1; frameNo++; n++; prevView = v; dirty = false;
  overlay(ts);
  if (frameNo % 20 === 0) $('#stats').textContent = `${R.kind} · ${w}×${h} · ${R.ms.toFixed(0)} ms · ${moving ? 'en movimiento' : n + ' muestras'}${slow ? ' · 30 fps' : ''}${mesh.on ? ` · ${mesh.list.length} teselas 3D, ${(mesh.down / 1e6).toFixed(0)} MB` : ''}${saver ? ' · ahorro de memoria' : ''}`;
  window.__map = { slow, canvasK, scale, still, frameNo, n, moving, kind: R.kind, ms: R.ms, w, h, tiles: mesh.list.length, trees: trees?.drawn ?? 0, loading: mesh.loading, levels: mesh.list.map((k) => k.lv).join(''), tol: mesh.tol, mem: mesh.bytes / 2 ** 20, budget: mesh.budget / 2 ** 20, reach: mesh.reach, saver, down: mesh.down };
}

/** En el móvil, la ortofoto grande solo se carga si no están las fotos 3D que la tapan (ahorra unos 65 MB de GPU). */
const ortho = { fixed: true, mini: false, busy: false };
async function syncOrtho() {
  const mini = mesh.on && !mesh.failed;
  if (ortho.fixed || ortho.busy || ortho.mini === mini) return;
  ortho.busy = true;
  try { await R.setCity(mini ? 2048 : 4096, picture(mini ? 'city_mini' : 'city_lite')); ortho.mini = mini; dirty = true; }
  catch (e) { console.warn(e); ortho.fixed = true; }
  ortho.busy = false;
}

let T = null;
function updateSun() {
  const d = toDate(S.iso, S.min);
  sun = sunAt(d); T = sunTimes(d); L = lighting(sun);
}

// ------------------------------------------------------------------ rótulos y trayectoria solar
const over2 = $('#over').getContext('2d');
let labels = [], labelClock = 0;
function overlay(ts) {
  const check = ts - labelClock > 180; if (check) labelClock = ts;
  const used = [];
  for (const l of labels) {
    const s = S.names && S.mode !== 1 ? project(view, l.pos) : null;
    let show = s && s[0] > -40 && s[0] < innerWidth + 40 && s[1] > 60 && s[1] < innerHeight && s[2] < (l.cls ? 32000 : 9500) && s[2] > 120;
    if (show && check) {
      const d = l.pos.map((c, i) => (c - view.p[i]) / s[2]);
      l.vis = W.trace(view.p, d, s[2] - 12, 1) === Infinity;
    }
    show &&= l.vis;
    if (show) {
      const b = [s[0] - l.w / 2 - 4, s[1] - 38, s[0] + l.w / 2 + 4, s[1]];
      if (used.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) show = false; else used.push(b);
    }
    if (show) l.el.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`;
    l.el.style.opacity = show ? 1 : 0;
  }
  const c = over2; c.clearRect(0, 0, innerWidth, innerHeight);
  if (S.path) drawPath(c);
  if (mark) { const s = project(view, mark); if (s) { c.beginPath(); c.arc(s[0], s[1], 7, 0, 7); c.lineWidth = 2.5; c.strokeStyle = '#16211d'; c.stroke(); c.lineWidth = 1.5; c.strokeStyle = '#ffc14d'; c.stroke(); } }
}
function drawPath(c) {
  const C = [cam.x, cam.y.x, cam.z], rr = cam.dist * .42, day = toDate(S.iso, 0).getTime();
  const pt = (d) => project(view, d.map((v, i) => C[i] + v * rr));
  const curve = (f, a, b, k) => { c.beginPath(); let on = false; for (let i = 0; i <= k; i++) { const s = pt(f(lerp(a, b, i / k))); if (!s) { on = false; continue; } on ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); on = true; } };
  c.lineJoin = 'round';
  curve((a) => [Math.sin(a), 0, -Math.cos(a)], 0, 2 * Math.PI, 72); c.lineWidth = 1; c.strokeStyle = '#ffffff90'; c.stroke();
  for (const dec of [23.44, -23.44]) {
    const H = Math.acos(clamp(-Math.tan(LAT * rad) * Math.tan(dec * rad), -1, 1));
    curve((h) => sunDir(h, dec * rad).dir, -H, H, 48); c.setLineDash([3, 5]); c.strokeStyle = '#ffffffa0'; c.stroke(); c.setLineDash([]);
  }
  const day2 = (h) => sunDir(h, sun.dec).dir;
  curve(day2, -T.H0, T.H0, 64); c.lineWidth = 5; c.strokeStyle = '#16211d80'; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = '#ffc14d'; c.stroke();
  c.font = '600 12px system-ui'; c.textAlign = 'center';
  for (let h = 4; h < 23; h++) {
    const s = sunAt(new Date(day + h * 3600000)); if (s.el < 0) continue;
    const p = pt(s.dir); if (!p) continue;
    c.beginPath(); c.arc(p[0], p[1], 3, 0, 7); c.fillStyle = '#ffc14d'; c.fill();
    if (h % 2 === 0) { c.lineWidth = 3; c.strokeStyle = '#16211dcc'; c.strokeText(h + ' h', p[0], p[1] - 9); c.fillStyle = '#fff'; c.fillText(h + ' h', p[0], p[1] - 9); }
  }
  const o = pt([0, 0, 0]), p = pt(sun.dir);
  if (o && p && sun.el > 0) {
    c.beginPath(); c.moveTo(o[0], o[1]); c.lineTo(p[0], p[1]); c.lineWidth = 1.5; c.strokeStyle = '#ffc14dc0'; c.stroke();
    c.beginPath(); c.arc(p[0], p[1], 9, 0, 7); c.fillStyle = '#ffdf9a'; c.shadowColor = '#ffb020'; c.shadowBlur = 18; c.fill(); c.shadowBlur = 0;
  }
}

// ------------------------------------------------------------------ entrada
const view$ = $('#view'), ptr = new Map(); let tap = null, pinch = null, grab = null;
const ground = (x, y, h) => {   // punto del plano horizontal de cota h bajo el cursor
  const v = buildView(true), d = ray(v, x, y), t = (h - v.p[1]) / d[1];
  return d[1] < -.01 && t > 0 && t < cam.dist * 8 ? [v.p[0] + d[0] * t, v.p[2] + d[2] * t] : null;
};
function startGrab(x, y) {
  const d = ray(view, x, y), t = W.trace(view.p, d, 40000), h = t < 1e9 ? view.p[1] + d[1] * t : cam.y.x;
  grab = { y: h, p: ground(x, y, h) };
}
const spread = () => { const [a, b] = [...ptr.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
function pan(x, y, dx, dy) {
  const g = grab?.p && ground(x, y, grab.y), m = cam.dist * .5;
  if (g) return cam.nudge({ x: clamp(grab.p[0] - g[0], -m, m), z: clamp(grab.p[1] - g[1], -m, m) });
  const k = cam.dist / innerHeight, c = Math.cos(cam.yaw * rad), s = Math.sin(cam.yaw * rad);   // por encima del horizonte
  cam.nudge({ x: -(dx * c - dy * s) * k, z: -(dx * s + dy * c) * k });
}
view$.addEventListener('pointerdown', (e) => {
  if (!view) return;
  view$.setPointerCapture(e.pointerId); cam.hold();
  ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, rot: e.button === 2 || e.ctrlKey || e.shiftKey || e.button === 1 });
  view$.classList.add('drag');
  if (ptr.size === 1) { tap = { x: e.clientX, y: e.clientY, t: e.timeStamp }; startGrab(e.clientX, e.clientY); }
  else if (ptr.size === 2) { tap = null; pinch = spread(); startGrab(pinch.x, pinch.y); }
});
view$.addEventListener('pointermove', (e) => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.t = e.timeStamp;
  if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 7) tap = null;
  if (tap && ptr.size === 1) return;
  p.x = e.clientX; p.y = e.clientY;
  if (ptr.size === 1) {
    if (p.rot) cam.nudge({ yaw: dx * .25, pitch: dy * .2 }); else pan(p.x, p.y, dx, dy);
  } else if (ptr.size === 2) {   // pellizco: zoom y giro; arrastre vertical de ambos dedos: inclinación
    const s = spread(), da = Math.atan2(Math.sin(s.a - pinch.a), Math.cos(s.a - pinch.a));
    cam.nudge({ ld: Math.log(pinch.d / Math.max(s.d, 10)), yaw: -da / rad, pitch: (s.y - pinch.y) * .2 });
    pinch = s;
  }
});
const up = (e) => {
  if (!ptr.delete(e.pointerId)) return;
  if (tap && e.type === 'pointerup' && e.timeStamp - tap.t < 450 && !ptr.size) inspect(e.clientX, e.clientY);
  tap = null;
  if (ptr.size === 1) { const p = [...ptr.values()][0]; cam.hold(); startGrab(p.x, p.y); }
  else if (!ptr.size) { view$.classList.remove('drag'); cam.release(); }
};
view$.addEventListener('pointerup', up); view$.addEventListener('pointercancel', up);
view$.addEventListener('contextmenu', (e) => e.preventDefault());
view$.addEventListener('wheel', (e) => {
  e.preventDefault();
  const k = clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? .008 : .0015), a = cam.target();
  const g = ground(e.clientX, e.clientY, a.y), f = 1 - clamp(a.dist * Math.exp(k), 60, 32000) / a.dist;
  cam.nudge({ ld: k, ...(g && f > 0 ? { x: (g[0] - a.x) * f, z: (g[1] - a.z) * f } : {}) });   // acerca hacia el cursor
}, { passive: false });
const down = new Set();
view$.addEventListener('keydown', (e) => { if (/^(Arrow|Key[WASDQERF]|Equal|Minus)/.test(e.code)) { down.add(e.code); e.preventDefault(); } });
addEventListener('keyup', (e) => down.delete(e.code)); addEventListener('blur', () => down.clear());
function keys(dt) {
  if (!down.size) return false;
  const k = (...c) => c.some((x) => down.has(x)) ? 1 : 0, v = cam.dist * .9 * dt, c = Math.cos(cam.yaw * rad), s = Math.sin(cam.yaw * rad);
  const f = k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS'), r = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA');
  cam.nudge({ x: (s * f + c * r) * v, z: (-c * f + s * r) * v, yaw: (k('KeyQ') - k('KeyE')) * 60 * dt, pitch: (k('KeyR') - k('KeyF')) * 40 * dt, ld: (k('Minus') - k('Equal')) * 1.4 * dt });
  return true;
}

// ------------------------------------------------------------------ inspección de un punto
let mark = null;
function inspect(x, y) {
  const d = ray(view, x, y), t = W.trace(view.p, d, 45000), box = $('#info');
  if (t === Infinity) { closeInfo(); return; }
  const p = view.p.map((c, i) => c + d[i] * t); mark = p; dirty = true; infoFor = p;
  renderInfo(); box.hidden = false;
}
let infoFor = null, infoKey = '';
function closeInfo() { $('#info').hidden = true; mark = infoFor = null; infoKey = ''; dirty = true; }
function renderInfo() {
  if (!infoFor) return;
  const p = infoFor, o = W.object(p[0], p[2]), g = W.ground(p[0], p[2]), key = S.iso + p;
  const d = toDate(S.iso, 720);
  if (key !== infoKey) {
    infoKey = key;
    const off = (toDate(S.iso, 720) - Date.parse(S.iso + 'T12:00:00Z')) / 60000;
    renderInfo.spans = W.sunlight(p, d).map(([a, b]) => [a - off, b - off]);
    const s = sunTimes(d); renderInfo.day = [s.rise - off, s.set - off];
  }
  const spans = renderInfo.spans, tot = spans.reduce((s, [a, b]) => s + b - a + 5, 0), day = renderInfo.day, pc = (m) => (m / 14.4).toFixed(2) + '%';
  const title = { edificio: o.year ? `Edificio de ${o.year}` : 'Edificio', arbolado: 'Arbolado', agua: 'Agua', suelo: 'A nivel de suelo' }[o.kind];
  const wall = o.kind === 'edificio' && p[1] < g + o.h - 1.2;
  const ll = toLatLon(p[0] + ORIGIN.e, ORIGIN.n - p[2]);
  const sub = o.kind === 'edificio' ? `${o.h.toFixed(0)} m de alto, ${o.floors} ${o.floors === 1 ? 'planta' : 'plantas'}${wall ? `. Fachada, a ${(p[1] - g).toFixed(0)} m del suelo` : '. Cubierta'}`
    : o.kind === 'arbolado' ? `${o.h.toFixed(0)} m de alto` : `${g.toFixed(0)} m de altitud`;
  const fmt = tot < 60 ? `${tot} min` : `${Math.floor(tot / 60)} h${tot % 60 ? ' ' + tot % 60 + ' min' : ''}`;
  $('#info').innerHTML = `<button class="x" aria-label="Cerrar">×</button><h2>${title}</h2><p>${sub}</p>
    <p class="big">${tot ? `${fmt} de sol directo ${S.iso === now.iso ? 'hoy' : 'ese día'}` : 'Sin sol directo ' + (S.iso === now.iso ? 'hoy' : 'ese día')}</p>
    <div class="sunbar"><i class="day" style="left:${pc(day[0])};width:${pc(day[1] - day[0])}"></i>${spans.map(([a, b]) => `<i style="left:${pc(a)};width:${pc(b - a + 5)}"></i>`).join('')}<i class="t" style="left:${pc(S.min)}"></i></div>
    <div class="ticks"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>24 h</span></div>
    <p>${spans.length ? spans.slice(0, 3).map(([a, b]) => `${hhmm(a)}–${hhmm(b + 5)}`).join(', ') + (spans.length > 3 ? '…' : '') + ', con cielo despejado' : ''}</p>
    <p>${ll.lat.toFixed(5)}, ${ll.lon.toFixed(5)}</p>`;
  $('#info .x').onclick = closeInfo;
}

// ------------------------------------------------------------------ interfaz
function syncTime(full = true) {
  $('#clock').textContent = hhmm(S.min); $('#time').value = Math.round(S.min); $('#time').setAttribute('aria-valuetext', hhmm(S.min));
  $('#date').value = S.iso;
  updateSun();
  const el = Math.round(sun.el / rad), card = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'][Math.round(sun.az / 45) % 8];
  $('#sunpos').textContent = el >= 0 ? `Sol a ${el}° al ${card}` : 'Noche';
  drawCurve(); if (infoFor && (full || frameNo % 6 === 0)) renderInfo();
  if (!manual && byHour?.[S.iso]) syncWeather();   // el cielo sigue a la hora
  dirty = true;
}
function drawCurve() {
  const c = $('#curve'), k = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w) return;
  if (c.width !== Math.round(w * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
  const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
  const base = toDate(S.iso, 0).getTime(), hz = h - 20, Y = (el) => hz - el / 72 * (hz - 3), X = (m) => m / 1440 * w;
  const pts = []; for (let m = 0; m <= 1440; m += 12) pts.push([X(m), sunAt(new Date(base + m * 60000)).el / rad]);
  g.save(); g.beginPath(); g.rect(0, 0, w, hz); g.clip();
  g.beginPath(); g.moveTo(0, hz); pts.forEach(([x, e]) => g.lineTo(x, Y(e))); g.lineTo(w, hz);
  g.fillStyle = '#ffc14d30'; g.fill(); g.restore();
  g.beginPath(); pts.forEach(([x, e], i) => { const y = Math.min(Y(e), h - 15 + 0 * i); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.save(); g.beginPath(); g.rect(0, 0, w, hz); g.clip(); g.beginPath(); pts.forEach(([x, e], i) => i ? g.lineTo(x, Y(e)) : g.moveTo(x, Y(e))); g.strokeStyle = '#ffc14d'; g.lineWidth = 2; g.stroke(); g.restore();
  g.strokeStyle = '#ffffff45'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, hz + .5); g.lineTo(w, hz + .5); g.stroke();
  g.fillStyle = '#b4c0b7'; g.font = '11px system-ui'; g.textAlign = 'center';
  for (let t = w < 420 ? 6 : 3; t < 24; t += w < 420 ? 6 : 3) { g.fillText(t + ' h', X(t * 60), h - 4); g.fillRect(X(t * 60), hz, 1, 4); }
  const x = X(S.min), e = sunAt(new Date(base + S.min * 60000)).el / rad;
  g.fillStyle = '#ffffffb0'; g.fillRect(x - .75, 0, 1.5, hz);
  g.beginPath(); g.arc(clamp(x, 7, w - 7), e > 0 ? Math.max(Y(e), 7) : hz, 6.5, 0, 7); g.fillStyle = e > 0 ? '#ffdf9a' : '#8fa0b8'; g.fill();
}
function setSky(s) { S.sky = s; S.cover = s.cover; S.fog = s.fog * .6; syncSky(); }
function syncSky() {
  $('#cover').value = S.cover * 100; $('#coverOut').textContent = Math.round(S.cover * 8) + '/8';
  $('#fog').value = S.fog * 100; $('#fogOut').textContent = Math.round(S.fog * 100) + '%'; dirty = true;
}
let days = [], byHour = null, manual = q.has('cover');   // manual: el usuario ha movido las nubes o la niebla
const say = (t) => { if ($('#wx').textContent !== t) $('#wx').textContent = t; };
const auto = () => { manual = false; syncWeather(); };
function syncWeather() {
  const d = days.find((x) => x.iso === S.iso), h = skyAt(byHour, S.iso, S.min);
  document.querySelectorAll('#days button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.iso === S.iso));
  if (manual) return;
  if (h) { say(`${Math.floor(S.min / 60)} h: ${describe(h)}${d ? `, de ${d.min} a ${d.max} °C. Open-Meteo y Euskalmet` : '. Predicción de Open-Meteo'}`); setSky(h); }
  else if (d) { say(`${d.text}, de ${d.min} a ${d.max} °C. Predicción de Euskalmet`); setSky(d.sky); }
  else $('#wx').textContent = days.length || byHour ? 'Sin predicción para esta fecha: ajusta tú las nubes' : 'Predicción de Euskalmet no disponible: cielo de ejemplo';
}
function setMode(m) {
  S.mode = m; dirty = true;
  document.querySelectorAll('#modes button').forEach((b) => b.setAttribute('aria-checked', +b.dataset.mode === m));
  const l = $('#legend'); l.hidden = !m;
  if (m === 1) l.innerHTML = `Sol directo el ${new Date(S.iso + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'long' })}<div style="background:linear-gradient(90deg,#211247,#6b1f6e,#cc4754,#f79438,#fced9e)"></div><p><span>0 h</span><span>15 h</span></p>`;
  if (m === 2) l.innerHTML = `Año de construcción<div style="background:linear-gradient(90deg,#a1305a,#e37153,#f9bf59,#f3e9ac,#7dc7ca,#4b7ac4)"></div><p><span>antes de 1890</span><span>2020</span></p>`;
}
function bindUI() {
  $('#time').addEventListener('input', (e) => { S.min = +e.target.value; stop(); syncTime(); });
  $('#date').addEventListener('change', (e) => { if (e.target.value) { S.iso = e.target.value; syncTime(); auto(); setMode(S.mode); } });
  const stop = () => { S.playing = false; $('#play').setAttribute('aria-pressed', false); $('#play path').setAttribute('d', 'M8 5v14l11-7z'); };
  $('#play').onclick = () => { S.playing = !S.playing; if (!S.playing) return stop(); $('#play').setAttribute('aria-pressed', true); $('#play path').setAttribute('d', 'M7 5h4v14H7zM13 5h4v14h-4z'); };
  $('#now').onclick = () => { stop(); Object.assign(S, local(new Date())); syncTime(); auto(); };
  $('#north').onclick = () => cam.flyTo({ x: cam.x, z: cam.z, dist: cam.dist, yaw: 0, pitch: cam.pitch });
  $('#menuBtn').onclick = () => { const m = $('#menu'); m.hidden = !m.hidden; $('#menuBtn').setAttribute('aria-expanded', !m.hidden); document.body.classList.toggle('open', !m.hidden); };
  $('#modes').onclick = (e) => { if (e.target.dataset.mode) setMode(+e.target.dataset.mode); };
  $('#path').checked = S.path; $('#path').onchange = (e) => { S.path = e.target.checked; dirty = true; };
  $('#mesh').checked = mesh.on; $('#mesh').disabled = !!R.noMesh;
  $('#mesh').onchange = (e) => { if (e.target.checked && saver > 1) mem.set('ahorro', saver = 1); mesh.on = e.target.checked; try { localStorage.setItem('malla', mesh.on ? 1 : 0); } catch {} dirty = true; note(); };
  $('#trees').checked = treesOn; $('#trees').disabled = !!R.noMesh;
  $('#trees').onchange = (e) => { treesOn = e.target.checked; try { localStorage.setItem('arboles', treesOn ? 1 : 0); } catch {} nTrees = maxTrees || 120; if (treesOn) plant(); else trees?.release(R); dirty = true; };
  // en pantallas estrechas el menú empieza donde acaba la cabecera (el texto del cielo puede ocupar dos líneas)
  new ResizeObserver(() => document.documentElement.style.setProperty('--below', Math.ceil($('.brand').getBoundingClientRect().bottom + 8) + 'px')).observe($('.brand'));
  // que la malla esté apagada no puede pasar inadvertido: se dice por qué y se ofrece encenderla
  $('#note').onclick = () => { if (mesh.failed) mesh.retry(); else { $('#mesh').checked = true; $('#mesh').onchange({ target: $('#mesh') }); } dirty = true; note(); };
  note(); setInterval(note, 2000);
  $('#names').onchange = (e) => { S.names = e.target.checked; dirty = true; };
  $('#cover').oninput = (e) => { manual = true; say('Cielo manual'); S.cover = e.target.value / 100; syncSky(); };
  $('#fog').oninput = (e) => { manual = true; say('Cielo manual'); S.fog = e.target.value / 100; syncSky(); };
  $('#quality').value = localQ(); $('#quality').onchange = (e) => { mem.set('ahorro', 0); try { localStorage.setItem('calidad', e.target.value); } catch {} location.reload(); };
  for (const p of PLACES) {
    const b = document.createElement('button'); b.textContent = p.name;
    b.onclick = () => { goTo(p); if (innerWidth < 700) $('#menuBtn').click(); };
    $('#places').append(b);
    const el = document.createElement('div'); el.className = 'lab ' + (p.cls ?? ''); el.textContent = p.name; $('#labels').append(el);
    let top = 0; for (let i = -12; i <= 12; i += 4) for (let j = -12; j <= 12; j += 4) top = Math.max(top, W.height(p.p[0] + i, p.p[1] + j));
    labels.push({ el, cls: p.cls, pos: [p.p[0], top + (p.cls ? 14 : 6), p.p[1]], vis: false, w: el.offsetWidth });
  }
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { dirty = true; if (document.hidden) { mem.set('abierto', null); mesh.release(); trees?.release(R); } else mem.set('abierto', 1); });   // en segundo plano cerrar es normal
}
function resize() {
  const k = Math.min(devicePixelRatio || 1, 2), kv = canvasK ||= k;
  view$.width = Math.round(innerWidth * kv); view$.height = Math.round(innerHeight * kv);
  const o = $('#over'); o.width = Math.round(innerWidth * k); o.height = Math.round(innerHeight * k); over2.setTransform(k, 0, 0, k, 0, 0);
  prevView = null; dirty = true; drawCurve();
}
function note() {
  const why = R.noMesh ? '' : mesh.failed ? 'Fotos 3D no disponibles: geoEuskadi no responde. Reintentar' : mesh.on ? '' : saver > 1 ? 'Fotos 3D apagadas por falta de memoria. Activar' : 'Fotos 3D apagadas. Activar';
  if ($('#note').textContent !== why) { $('#note').textContent = why; $('#note').hidden = !why; }
}
const localQ = () => { try { return localStorage.getItem('calidad') ?? 'auto'; } catch { return 'auto'; } };
function restart() { if (!restart.on) { restart.on = true; mem.set('ahorro', Math.min(2, saver + 1)); mem.set('abierto', null); $('#loadMsg').textContent = 'La GPU se ha reiniciado. Recargando…'; $('#load').classList.remove('done'); setTimeout(() => location.reload(), 800); } }

const savedTrees = () => { try { return localStorage.getItem('arboles'); } catch { return null; } };
/** Descarga los árboles la primera vez que hacen falta; si falla, queda la malla de fotos. */
function plant() { if (!trees && !plant.on) { plant.on = true; treeFile().then((b) => { trees = new Trees(b, W); dirty = true; }).catch(() => { plant.on = false; }); } }
// ------------------------------------------------------------------ arranque
try {
  if (!('DecompressionStream' in window)) throw new Error('Actualiza el navegador: hace falta una versión de 2023 o posterior.');
  R = await createRenderer(view$, q.get('gpu'));
  const ql = q.get('q') ?? localQ(), hi = !saver && ql === 'hd' || (ql === 'auto' && !saver && !touch && (navigator.deviceMemory ?? 8) >= 8);
  const saved = (() => { try { return localStorage.getItem('malla'); } catch { return null; } })();
  mesh = new Mesh(R, touch, +(q.get('mb') ?? meshMB));
  mesh.on = !R.noMesh && saver < 2 && (q.get('malla') ?? saved ?? '1') !== '0';   // también con datos móviles o ahorro de datos: sin ella el mapa no se reconoce
  const big = hi && (R.maxTex ?? 8192) >= 8192; ortho.fixed = big || !touch; ortho.mini = !ortho.fixed && mesh.on;
  const data = await loadAll(big, ortho.mini, (p) => { $('#bar').value = p; if (p > .9) $('#loadMsg').textContent = 'Construyendo la pirámide de alturas…'; });
  await R.upload(data); R.data = { sdfN: data.sdfN };
  mesh.mask = data.mask;
  W = new World(data);   // se queda solo con lo que consulta la CPU
  treesOn = !R.noMesh && !saver && maxTrees > 0 && (q.has('arboles') || savedTrees() !== '0');
  if (treesOn) plant();
  for (const k in data) data[k] = null;
  cam = new Camera(W, start, calm);
  bindUI(); syncSky(); setMode(S.mode); resize(); syncTime();
  if (q.has('cover')) { S.cover = +q.get('cover'); syncSky(); $('#wx').textContent = 'Cielo manual'; }
  else forecast().then((d) => { days = d; }).catch((e) => console.warn(e)).finally(() => {
    for (const d of days) {
      const b = document.createElement('button'); b.dataset.iso = d.iso; b.title = d.outlook;
      for (const t of [new Date(d.iso + 'T12:00').toLocaleDateString('es', { weekday: 'long' }), d.text, `${d.min}–${d.max}°`]) { const s = document.createElement('span'); s.textContent = t; b.append(s); }
      b.onclick = () => { S.iso = d.iso; syncTime(); auto(); setMode(S.mode); }; $('#days').append(b);
    }
    syncWeather();
  });
  if (!q.has('cover')) hourly().then((t) => { byHour = t; syncWeather(); }).catch((e) => console.warn(e));
  requestAnimationFrame((t) => { last = t; draw(t); });
  if (!preset) cam.flyTo(home);
  $('#load').classList.add('done'); setTimeout(() => $('#load').remove(), 900);
} catch (e) { console.error(e); $('#loadMsg').textContent = 'No se ha podido iniciar el mapa. ' + e.message; $('#bar').remove(); }
