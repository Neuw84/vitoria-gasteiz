// Vitoria-Gasteiz 3D — raymarching jerárquico de campos de alturas.
// Única fuente de shaders: WebGPU la usa tal cual y tools/build_shaders.sh la traduce a GLSL ES 3.0.
//
// Mundo en metros: x = este, y = cota, z = sur; origen en el centro de la ciudad.

struct Uniforms {
  cam: vec4f,   // posición, w = ángulo por píxel
  rx: vec4f,    // derecha * tan(fov/2), w = modo (0 natural, 1 horas de sol, 2 año)
  uy: vec4f,    // arriba * tan(fov/2), w = índice de fotograma
  fw: vec4f,    // frente, w = intensidad nocturna
  pcam: vec4f,  // cámara anterior, w = 1 si el historial es válido
  prx: vec4f,   // w = 1/tan²
  puy: vec4f,
  pfw: vec4f,   // w = máximo de muestras acumuladas
  sun: vec4f,   // dirección al sol, w = intensidad
  sunc: vec4f,  // color del sol, w = turbidez
  amb: vec4f,   // luz media del cielo, w = bruma (1/m)
  res: vec4f,   // ancho, alto, 1 si la cámara está quieta, 1 si el mapa de sombras de nubes está al día
  sol: vec4f,   // sin(lat)sin(dec), cos(lat)cos(dec), ángulo horario del orto, sin(dec)
  sol2: vec4f,  // cos(dec), sin(lat), cos(lat), convergencia de la cuadrícula
  cl: vec4f,    // nubes: cobertura 0-1, cota de la base, espesor, extinción (1/m)
  cl2: vec4f,   // desplazamiento por viento x,z, cirros 0-1, mezcla temporal del pase de nubes
  cl3: vec4f,   // luz difusa bajo cubierto rgb, pasos de la marcha
  tr: vec4f,    // máscara de árboles 3D: esquina x,z, cota de referencia, radio en metros (0 = sin árboles)
}

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var tDtm: texture_2d_array<u32>;   // terreno: capa 0 ciudad (4 m), capa 1 región (20 m)
@group(0) @binding(2) var tMax: texture_2d_array<u32>;   // pirámide de máximos, mismas capas
@group(0) @binding(3) var tObj: texture_2d<f32>;         // orientación de muro, árbol, año/agua, plantas
@group(0) @binding(4) var tSdf: texture_2d<f32>;         // distancia con signo a edificios
@group(0) @binding(5) var tCov: texture_2d<f32>;         // región: vegetación, agua
@group(0) @binding(6) var tCity: texture_2d<f32>;        // ortofotos
@group(0) @binding(7) var tReg: texture_2d<f32>;
@group(0) @binding(8) var tHist: texture_2d<f32>;        // acumulación temporal
@group(0) @binding(9) var tHistT: texture_2d<f32>;
@group(0) @binding(10) var tNoise: texture_3d<f32>;      // r: Perlin-Worley, g: Worley fbm
@group(0) @binding(11) var sLin: sampler;
@group(0) @binding(12) var sRep: sampler;
@group(0) @binding(13) var tRoof: texture_2d<f32>;       // altura de cubierta en metros
@group(0) @binding(14) var tPix: texture_2d<f32>;        // malla 3D rasterizada: foto
@group(0) @binding(15) var tGeo: texture_2d<f32>;        // normal y distancia (0 = sin malla)
@group(0) @binding(16) var tMask: texture_2d<f32>;       // celdas de 32 m cubiertas por las mallas (1 = urbana, 0,5 = solo la de 2025)
@group(0) @binding(17) var tShadow: texture_2d<f32>;
@group(0) @binding(18) var tTree: texture_2d<f32>;       // copas de los árboles 3D junto a la cámara: r = 0,5 + distancia al borde / 8 m, g = cota del terreno     // sombra de las nubes (ver shadowBox)

const CITY_HALF = 4096.0;
const REG_MIN = vec2f(-20096.0, -22864.0);   // esquina noroeste de la región respecto al centro
const REG_SIZE = 40960.0;
const BASE = 150.0;
const QZ = 0.05;
const QTREE = 51.0;     // 0.20 * 255
const SDF_K = 7.96875;  // 255 / 32
const TOP_Y = 1560.0;
const FAR = 60000.0;
const PI = 3.14159265;

struct VOut { @builtin(position) pos: vec4f }

@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  var o: VOut;
  o.pos = vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0.0, 1.0);
  return o;
}

// ---------------------------------------------------------------- alturas

fn inCity(p: vec2f) -> bool { return max(abs(p.x), abs(p.y)) < CITY_HALF; }

fn dtmAt(c: vec2i, layer: i32) -> f32 {
  return f32(textureLoad(tDtm, clamp(c, vec2i(0), vec2i(2047)), layer, 0).x);
}

// Bilineal manual: el filtrado por hardware de 8/16 bits dejaría escalones en el terreno.
fn ground(p: vec2f) -> f32 {
  var q: vec2f;
  var layer = 0;
  if (inCity(p)) { q = (p + CITY_HALF) * 0.25 - 0.5; }
  else { q = (p - REG_MIN) * 0.05 - 0.5; layer = 1; }
  let f = floor(q);
  let w = q - f;
  let c = vec2i(f);
  let a = mix(dtmAt(c, layer), dtmAt(c + vec2i(1, 0), layer), w.x);
  let b = mix(dtmAt(c + vec2i(0, 1), layer), dtmAt(c + vec2i(1, 1), layer), w.x);
  return BASE + QZ * mix(a, b, w.y);
}

fn sdf(p: vec2f) -> f32 {  // metros, positivo dentro del edificio
  return (textureSampleLevel(tSdf, sLin, (p + CITY_HALF) / 8192.0, 0.0).x - 128.0 / 255.0) * SDF_K;
}

// Los árboles que se dibujan en 3D dejan de contar en el campo de alturas para el rayo de la vista (`bare`);
// para las sombras siguen ahí.
var<private> bare: bool = false;
// Peso de los árboles 3D en un punto: 1 junto a la cámara y 0 a partir del radio u.tr.w. Árbol y foto se reparten
// los píxeles con el mismo umbral aleatorio, y la acumulación temporal lo convierte en un fundido.
var<private> dith: f32 = 0.5;
fn treeMix(p: vec2f) -> f32 {
  return 1.0 - smoothstep(u.tr.w * 0.7, u.tr.w, length(vec3f(p.x - u.cam.x, u.cam.y - u.tr.z, p.y - u.cam.z)));
}
fn inCrown(p: vec2f) -> bool {
  let uv = (p - u.tr.xy) / 256.0;
  return u.tr.w > 0.0 && min(uv.x, uv.y) > 0.0 && max(uv.x, uv.y) < 1.0 && textureSampleLevel(tTree, sLin, uv, 0.0).x > 0.5 && treeMix(p) > dith;
}
fn crown(p: vec2f) -> bool { return bare && inCrown(p); }

fn objAt(p: vec2f) -> vec2f {
  let uv = (p + CITY_HALF) / 8192.0;
  return vec2f(textureSampleLevel(tRoof, sLin, uv, 0.0).x, select(textureSampleLevel(tObj, sLin, uv, 0.0).y * QTREE, 0.0, crown(p)));
}

fn height(p: vec2f) -> f32 {
  let g = ground(p);
  if (inCity(p)) {
    let uv = (p + CITY_HALF) / 8192.0;
    if (sdf(p) > 0.0) { return g + textureSampleLevel(tRoof, sLin, uv, 0.0).x; }
    return g + select(textureSampleLevel(tObj, sLin, uv, 0.0).y * QTREE, 0.0, crown(p));
  }
  return g + textureSampleLevel(tCov, sLin, (p - REG_MIN) / REG_SIZE, 0.0).x * QTREE;
}

// ---------------------------------------------------------------- recorrido

struct Hit { t: f32, a: f32, ok: bool }   // t = punto de impacto, a = último punto libre

// Recorre la pirámide de máximos: sube de nivel en el vacío, baja al acercarse a algo.
// `near` es el paso mínimo en la ciudad: 0,9 m para lo que se ve y las sombras, más largo para la luz rebotada.
fn march(ro: vec3f, rd0: vec3f, t0: f32, tmax0: f32, lod: f32, near: f32, iters: i32) -> Hit {
  var rd = rd0;
  if (abs(rd.x) < 1e-6) { rd.x = 1e-6; }
  if (abs(rd.z) < 1e-6) { rd.z = 1e-6; }
  let inv = 1.0 / rd.xz;
  let fwd = step(vec2f(0.0), rd.xz);
  let nudge = (fwd * 2.0 - 1.0) * 0.004;
  // caja de la región
  let r1 = (REG_MIN + 1.0 - ro.xz) * inv;
  let r2 = (REG_MIN + REG_SIZE - 1.0 - ro.xz) * inv;
  let rn = min(r1, r2);
  let rf = max(r1, r2);
  var t = max(t0, max(rn.x, rn.y));
  var tmax = min(tmax0, min(rf.x, rf.y));
  if (rd.y > 0.0) { tmax = min(tmax, (TOP_Y - ro.y) / rd.y); }
  else if (ro.y > TOP_Y) { t = max(t, (TOP_Y - ro.y) / rd.y); }
  // caja de la ciudad
  let c1 = (vec2f(-CITY_HALF) - ro.xz) * inv;
  let c2 = (vec2f(CITY_HALF) - ro.xz) * inv;
  let cn = min(c1, c2);
  let cf = max(c1, c2);
  let cityIn = max(cn.x, cn.y);
  let cityHit = cityIn < min(cf.x, cf.y);
  var lvl = select(3, 0, t0 < 0.1);   // un rayo que nace en una superficie empieza por la hoja
  for (var i = 0; i < iters; i++) {
    if (t >= tmax) { break; }
    let q = ro.xz + rd.xz * t + nudge * (1.0 + t * 1e-4);
    let city = inCity(q);
    let org = select(REG_MIN, vec2f(-CITY_HALF), city);
    let cell = select(20.0, 4.0, city) * f32(1u << u32(lvl));
    let c = floor((q - org) / cell);
    let e = (org + (c + fwd) * cell - ro.xz) * inv;
    var te = max(min(e.x, e.y), t);
    if (!city && cityHit && t < cityIn) { te = min(te, cityIn); }
    te = min(te + 0.002 + te * 1e-6, tmax);
    let hm = BASE + QZ * f32(textureLoad(tMax, vec2i(c), select(1, 0, city), lvl).x);
    let y0 = ro.y + rd.y * t;
    if (min(y0, ro.y + rd.y * te) > hm) {
      t = te;
      lvl = min(lvl + 1, 8);
      continue;
    }
    if (rd.y < 0.0 && y0 > hm) { t = max(t, (hm - ro.y) / rd.y); }   // descenso directo al techo de la celda
    if (lvl > 0) { lvl = max(lvl - select(1, 2, lvl > 3), 0); continue; }
    // hoja: muestreo fino del tramo y bisección
    let px = max(t * lod, select(4.0, near, city));
    let n = clamp(ceil((te - t) * length(rd.xz) / px), 1.0, 7.0);
    let dt = (te - t) / n;
    var a = t;
    for (var k = 1.0; k <= n; k += 1.0) {
      var b = t + dt * k;
      var p = ro + rd * b;
      if (p.y < height(p.xz)) {
        for (var j = 0; j < 6; j++) {
          let m = 0.5 * (a + b);
          p = ro + rd * m;
          if (p.y < height(p.xz)) { b = m; } else { a = m; }
        }
        return Hit(b, a, true);
      }
      a = b;
    }
    t = te;
    lvl = 1;
  }
  return Hit(FAR, FAR, false);
}

fn visible(p: vec3f, d: vec3f, far: f32, iters: i32) -> f32 {
  return select(1.0, 0.0, march(p, d, 0.05, far, 0.0015, 0.9, iters).ok);
}

// ---------------------------------------------------------------- azar y muestreo

fn hash2(p: vec2f) -> vec2f {
  var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

fn rnd(px: vec2f, k: f32) -> vec2f {   // secuencia R2 con desfase por píxel
  return fract(hash2(px + k * 61.7) + fract((u.uy.w + 1.0) * vec2f(0.7548776662, 0.5698402910)));
}

fn basis(n: vec3f, d: vec3f) -> vec3f {
  let s = select(1.0, -1.0, n.z < 0.0);
  let a = -1.0 / (s + n.z);
  let b = n.x * n.y * a;
  return d.x * vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x) + d.y * vec3f(b, s + n.y * n.y * a, -n.y) + d.z * n;
}

fn vnoise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i).x, hash2(i + vec2f(1.0, 0.0)).x, w.x),
             mix(hash2(i + vec2f(0.0, 1.0)).x, hash2(i + vec2f(1.0, 1.0)).x, w.x), w.y);
}

// ---------------------------------------------------------------- atmósfera

fn sky(d: vec3f) -> vec3f {
  let br = vec3f(5.8e-6, 13.5e-6, 33.1e-6);
  let bm = vec3f(1.0, 1.05, 1.1) * 4.0e-6 * u.sunc.w;
  let y = max(d.y, 0.0);
  let am = 1.0 / (y + 0.15 * pow(93.885 - degrees(acos(y)), -1.253));
  let fex = exp(-(br * 8400.0 + bm * 1250.0) * am);
  let mu = dot(d, u.sun.xyz);
  let pr = 0.0596831 * (1.0 + mu * mu);
  let pm = 0.0795775 * (1.0 - 0.64) / pow(1.64 - 1.6 * mu, 1.5);
  let sy = max(u.sun.y, 0.0);
  let trans = mix(u.sunc.xyz, vec3f(1.0), 0.35 + 0.4 * sy);
  var L = trans * (br * pr + bm * pm) / (br + bm) * (1.0 - fex) * 17.0 * u.sun.w;
  L += vec3f(0.35, 0.6, 1.0) * 0.11 * (1.0 - fex) * u.sun.w * smoothstep(-0.12, 0.25, u.sun.y);
  // crepúsculo y noche
  let n = u.fw.w;
  L += n * (vec3f(0.006, 0.010, 0.024) + vec3f(0.020, 0.013, 0.008) * exp(-y * 9.0));
  return L;
}

// Cielo visto desde debajo de las nubes: con cubierto total no llega el azul, tampoco por el horizonte.
fn skyUnder(d: vec3f) -> vec3f {
  let k = 0.92 * smoothstep(0.7, 1.0, u.cl.x) * (1.0 - smoothstep(u.cl.y - 200.0, u.cl.y + u.cl.z, u.cam.y));
  return mix(sky(d), u.cl3.xyz * 0.6, k);
}

fn skyView(d: vec3f) -> vec3f {
  var c = skyUnder(d);
  let mu = dot(d, u.sun.xyz);
  c += u.sunc.xyz * u.sun.w * (smoothstep(0.99995, 0.99998, mu) * 60.0 + 0.5 * pow(max(mu, 0.0), 900.0));
  if (u.fw.w > 0.3 && d.y > 0.0) {
    let g = d.xz / (d.y + 0.35) * 190.0;
    let h = hash2(floor(g));
    let s = length(fract(g) - 0.3 - 0.4 * h);
    c += vec3f(0.55, 0.6, 0.7) * step(0.985, h.x) * smoothstep(0.2, 0.0, s) * (u.fw.w - 0.3) * smoothstep(0.0, 0.25, d.y);
  }
  return c;
}

// ---------------------------------------------------------------- nubes

fn remap(v: f32, a: f32, b: f32) -> f32 { return clamp((v - a) / (b - a), 0.0, 1.0); }

// Densidad del cúmulo: forma Perlin-Worley modulada en altura, erosionada con Worley de detalle.
fn cloudDensity(p: vec3f, fine: bool) -> f32 {
  let h = (p.y - u.cl.y) / u.cl.z;
  if (h <= 0.0 || h >= 1.0 || u.cl.x < 0.01) { return 0.0; }
  let q = vec3f(p.x + u.cl2.x, p.y, p.z + u.cl2.y);
  let w = textureSampleLevel(tNoise, sRep, vec3f(q.xz / 41000.0, 0.37), 0.0);
  let cov = clamp(u.cl.x + (w.y - 0.5) * 0.9 * (1.0 - u.cl.x * u.cl.x), 0.0, 1.0);
  let top = mix(0.35, 1.0, remap(w.x, 0.25, 0.75));
  let prof = smoothstep(0.0, 0.10, h) * (1.0 - smoothstep(top * 0.35, top, h) * (1.0 - 0.55 * u.cl.x * u.cl.x));
  let n = textureSampleLevel(tNoise, sRep, q / vec3f(5900.0, 4300.0, 5900.0), 0.0);
  let base = mix(n.x, n.y, 0.18);
  var d = remap(base * prof, 1.0 - cov * 0.93, 1.0 - cov * 0.97 + 0.20);
  if (d <= 0.0) { return 0.0; }
  if (fine) {
    let e = textureSampleLevel(tNoise, sRep, q / 1400.0, 0.0);
    let e2 = textureSampleLevel(tNoise, sRep, q.zyx / 430.0, 0.0);
    let er = mix(e.y, e2.y, 0.42);
    d = remap(d, mix(er, 1.0 - er, clamp(1.0 - h * 5.0, 0.0, 1.0)) * 0.74 * (1.0 - 0.45 * d), 0.86);
  }
  return d * mix(0.55, 1.25, h);
}

fn cloudRay(p: vec3f, d: vec3f) -> f32 {   // transmitancia de la capa hacia d
  let t0 = max(u.cl.y - p.y, 0.0) / d.y;
  let seg = u.cl.z / d.y;
  var s = 0.0;
  for (var i = 0.12; i < 0.9; i += 0.19) { s += cloudDensity(p + d * (t0 + seg * i), false); }
  return mix(1.0, exp(-s * 0.19 * min(seg, u.cl.z * 2.5) * u.cl.w * 0.2), 0.94);
}

// Mapa de sombras de nubes. La sombra en un punto solo depende de por dónde cruza la base de la capa su rayo al sol,
// así que se guarda en 2D (shadow.wgsl). main.js lo hornea cuando el sol, la cobertura y el viento dejan de cambiar.
const SHADOW_N = 512.0;
fn shadowBox() -> vec3f {   // centro xz y lado del cuadrado que cubre el mapa, a la cota de la base
  let k = u.sun.xz / max(u.sun.y, 0.01);
  return vec3f(REG_MIN + 0.5 * REG_SIZE + k * (u.cl.y - 950.0), min(REG_SIZE + 1100.0 * max(abs(k.x), abs(k.y)) + 400.0, 2.5 * REG_SIZE));   // terreno entre 400 y 1500 m
}

fn cloudShadow(p: vec3f) -> f32 {   // transmitancia de las nubes hacia el sol
  if (u.cl.x < 0.01 || u.sun.y < 0.01) { return 1.0; }
  if (u.res.w > 0.5 && p.y < u.cl.y) {
    let box = shadowBox();
    let uv = (p.xz + u.sun.xz * ((u.cl.y - p.y) / u.sun.y) - box.xy) / box.z + 0.5;
    if (max(abs(uv.x - 0.5), abs(uv.y - 0.5)) < 0.49) { return textureSampleLevel(tShadow, sLin, uv, 0.0).x; }
  }
  return cloudRay(p, u.sun.xyz);   // mapa sin hornear, punto por encima de la base o fuera del mapa (sol muy bajo)
}
