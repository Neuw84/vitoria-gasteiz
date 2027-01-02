// ---------------------------------------------------------------- materiales

struct Surf { n: vec3f, alb: vec3f, emi: vec3f, water: f32, build: f32, wall: f32 }

fn ortho(p: vec2f, foot: f32) -> vec3f {
  if (inCity(p)) {
    let dim = f32(textureDimensions(tCity, 0).x);
    return textureSampleLevel(tCity, sLin, (p + CITY_HALF) / 8192.0, log2(max(foot * dim / 8192.0, 1.0))).xyz;
  }
  let dim = f32(textureDimensions(tReg, 0).x);
  return textureSampleLevel(tReg, sLin, (p - REG_MIN) / REG_SIZE, log2(max(foot * dim / REG_SIZE, 1.0))).xyz;
}

fn yearColor(y: f32) -> vec3f {   // de antiguo (granate) a reciente (azul)
  if (y < 2.0) { return vec3f(0.35); }
  let t = clamp((y - 90.0) / 130.0, 0.0, 1.0) * 5.0;
  let a = vec3f(0.36, 0.03, 0.10); let b = vec3f(0.78, 0.16, 0.08); let c = vec3f(0.95, 0.52, 0.10);
  let d = vec3f(0.90, 0.82, 0.42); let e = vec3f(0.20, 0.58, 0.60); let f = vec3f(0.07, 0.20, 0.55);
  if (t < 1.0) { return mix(a, b, t); }
  if (t < 2.0) { return mix(b, c, t - 1.0); }
  if (t < 3.0) { return mix(c, d, t - 2.0); }
  if (t < 4.0) { return mix(d, e, t - 3.0); }
  return mix(e, f, t - 4.0);
}

fn sdfGrad(p: vec2f) -> vec2f {
  let e = 1.25;
  return vec2f(sdf(p + vec2f(e, 0.0)) - sdf(p - vec2f(e, 0.0)), sdf(p + vec2f(0.0, e)) - sdf(p - vec2f(0.0, e)));
}

fn attr(p: vec2f) -> vec4f {
  let c = vec2i(clamp((p + CITY_HALF) * 0.5, vec2f(0.0), vec2f(4095.0)));
  return floor(textureLoad(tObj, c, 0) * 255.0 + 0.5);
}

// Fachada procedural: huecos, antepechos, balcones y bajos comerciales según época, plantas y uso del Catastro.
fn facade(s0: Surf, p: vec3f, at: vec4f, nn: vec2f, h: f32, roofH: f32, foot: f32, rd: vec3f) -> Surf {
  var s = s0;
  let year = at.z + 1800.0;
  let bh = hash2(vec2f(at.z * 3.1 + at.w * 7.7, at.x));
  let tan2 = vec2f(-nn.y, nn.x);
  let along = dot(p.xz, tan2);
  let fh = clamp(roofH / max(at.w, 1.0), 2.7, 4.2);
  let fl = h / fh;
  let row = floor(fl);
  let ground0 = step(row, 0.5);
  let bay = mix(2.6, 3.4, bh.y);
  let col = along / bay;
  let fade = clamp(1.45 - foot * 1.1, 0.0, 1.0);
  let low = step(at.w, 2.5) * step(1955.0, year);             // nave o pabellón
  // paleta
  var wall = mix(vec3f(0.60, 0.50, 0.37), vec3f(0.64, 0.60, 0.53), bh.x);
  if (year < 1940.0) { wall = mix(mix(vec3f(0.62, 0.47, 0.28), vec3f(0.58, 0.36, 0.26), bh.y), vec3f(0.62, 0.57, 0.46), bh.x); }
  else if (year < 1990.0 && bh.x > 0.4) { wall = mix(vec3f(0.36, 0.17, 0.11), vec3f(0.50, 0.31, 0.20), bh.y); }
  else if (year > 1994.0 && bh.x > 0.45) { wall = mix(vec3f(0.62, 0.62, 0.60), vec3f(0.28, 0.27, 0.26), bh.y * bh.y); }
  if (low > 0.5) { wall = mix(vec3f(0.55, 0.57, 0.58), vec3f(0.48, 0.44, 0.38), bh.x); }
  let fx = fract(col);
  let fy = fract(fl);
  let aa = clamp(foot / bay * 1.2, 0.02, 0.25);
  let hw = mix(mix(0.20, 0.27, bh.y), 0.43, max(ground0, low * 0.9));
  var top = mix(0.82, 0.86, ground0);
  var bot = mix(select(0.30, 0.06, year < 1940.0), 0.05, ground0);
  if (low > 0.5) { bot = 0.62; top = 0.86; }
  let wu = smoothstep(hw + aa, hw - aa, abs(fx - 0.5));
  let wv = smoothstep(bot - aa, bot + aa, fy) * smoothstep(top + aa, top - aa, fy);
  let has = step(0.5, roofH - h) * step(3.0, roofH);
  let win = mix(0.27, wu * wv, fade) * has;
  let frame = smoothstep(hw + 0.06 + aa, hw + 0.02, abs(fx - 0.5)) * smoothstep(bot - 0.05 - aa, bot - 0.02, fy) * smoothstep(top + 0.05 + aa, top + 0.02, fy) - wu * wv;
  let wid = hash2(vec2f(floor(col), row) + at.xz);
  let slab = smoothstep(0.06, 0.03, fy) + smoothstep(0.96, 0.98, fy);
  var c = wall * (0.92 + 0.16 * vnoise(vec2f(along * 0.7, h * 0.35)));
  c = mix(c, c * 0.72, clamp(slab, 0.0, 1.0) * fade * 0.7);
  c = mix(c, vec3f(0.60, 0.57, 0.52), clamp(frame, 0.0, 1.0) * fade * 0.55);
  // balcón: antepecho claro y sombra propia debajo
  let balc = step(0.55, bh.x) * step(1950.0, year) * (1.0 - low) * (1.0 - ground0) * step(0.5, fract(floor(col) * 0.5));
  let rail = balc * smoothstep(0.34 + aa, 0.34, fy) * fade * has;
  c = mix(c, wall * 1.15 + 0.03, rail * 0.55);
  let glass = win * (1.0 - rail);
  let blind = step(0.72, wid.y) * fade;                       // persianas bajadas
  c = mix(c, mix(vec3f(0.045, 0.055, 0.065), vec3f(0.45, 0.42, 0.37), blind * 0.8), glass * 0.9);
  s.alb = c * (1.0 - 0.30 * smoothstep(1.2, 0.0, h)) * (1.0 - 0.35 * smoothstep(0.7, 0.1, roofH - h));
  // vidrio: reflejo del cielo
  let rf = reflect(rd, s.n);
  let fr = 0.06 + 0.94 * pow(1.0 - max(-dot(rd, s.n), 0.0), 5.0);
  s.emi = sky(normalize(vec3f(rf.x, max(rf.y, 0.05), rf.z))) * fr * glass * (1.0 - blind) * 0.8;
  let lit = mix(0.24, step(mix(0.76, 0.5, ground0), wid.x), fade);
  s.emi += mix(vec3f(1.0, 0.60, 0.27), vec3f(0.95, 0.80, 0.58), step(0.6, wid.y)) * glass * lit * (0.15 + 0.85 * wid.y * wid.y) * u.fw.w * 0.17;
  if (u.rx.w > 1.5) { s.alb = yearColor(at.z) * (1.0 - 0.3 * glass); s.emi *= 0.3; }
  return s;
}

// Farolas sobre asfalto: charcos de luz cada ~24 m.
fn lamps(p: vec3f, alb: vec3f, foot: f32) -> vec3f {
  if (u.fw.w <= 0.05) { return vec3f(0.0); }
  let lum = dot(alb, vec3f(0.3, 0.6, 0.1));
  let gray = smoothstep(0.10, 0.04, max(alb.x, max(alb.y, alb.z)) - min(alb.x, min(alb.y, alb.z))) * smoothstep(0.05, 0.12, lum) * smoothstep(0.55, 0.35, lum);
  let c = floor(p.xz / 24.0);
  let d = p.xz - (c + 0.3 + 0.4 * hash2(c)) * 24.0;
  let pool = mix(0.30, 0.10 + 1.3 * exp(-dot(d, d) / 55.0), clamp(2.0 - foot * 0.3, 0.0, 1.0));
  return vec3f(1.0, 0.66, 0.36) * u.fw.w * 0.045 * gray * pool;
}

fn surface(p: vec3f, rd: vec3f, foot: f32, back: f32) -> Surf {
  var s: Surf;
  s.alb = ortho(p.xz, foot);
  let lum = dot(s.alb, vec3f(0.3, 0.6, 0.1));
  let mode = u.rx.w;
  if (inCity(p.xz)) {
    let sd = sdf(p.xz);
    let g = ground(p.xz);
    let o = objAt(p.xz);
    if (sd > -0.02 && o.x > 0.5) {
      s.build = 1.0;
      let depth = g + o.x - p.y;
      if (depth > 0.25 + back * 0.6 && sd < 0.9 + back) {   // fachada
        let inw = sdfGrad(p.xz);
        let at = attr(p.xz - inw * 0.25);
        let a = (at.x - 1.0) / 254.0 * PI;
        var nn = vec2f(-sin(a), cos(a));
        if (at.x < 0.5 || abs(dot(nn, inw)) < 0.55 * length(inw)) { nn = vec2f(nn.y, -nn.x); }   // esquina: muro perpendicular
        nn *= select(1.0, -1.0, dot(nn, inw) > 0.0);
        s.n = vec3f(nn.x, 0.0, nn.y);
        s.wall = 1.0;
        return facade(s, p, at, nn, p.y - g, o.x, foot, rd);
      }
      let e = 1.0;
      let hx = objAt(p.xz + vec2f(e, 0.0)).x - objAt(p.xz - vec2f(e, 0.0)).x;
      let hz = objAt(p.xz + vec2f(0.0, e)).x - objAt(p.xz - vec2f(0.0, e)).x;
      let gr = vec2f(hx, hz);
      let sl = length(gr);
      if (sl > 3.4) {   // salto entre cubiertas: también es muro (patios, medianeras, torres)
        let inw = gr / sl;
        let up = objAt(p.xz + inw * 1.5).x;
        let at = attr(p.xz + inw * 1.5);
        let a = (at.x - 1.0) / 254.0 * PI;
        var nn = vec2f(-sin(a), cos(a));
        if (abs(dot(nn, inw)) < 0.7) { nn = vec2f(nn.y, -nn.x); }
        nn *= select(1.0, -1.0, dot(nn, inw) > 0.0);
        s.n = vec3f(nn.x, 0.0, nn.y);
        s.wall = 1.0;
        return facade(s, p, at, nn, p.y - g, max(up, p.y - g), foot, rd);
      }
      s.n = normalize(vec3f(-hx, 2.0 * e, -hz));
      if (mode > 1.5) { s.alb = yearColor(attr(p.xz).z); }
      return s;
    }
    let e = max(1.5, foot);
    var gx = ground(p.xz + vec2f(e, 0.0)) - ground(p.xz - vec2f(e, 0.0));
    var gz = ground(p.xz + vec2f(0.0, e)) - ground(p.xz - vec2f(0.0, e));
    if (o.y > 1.2) {   // copa de árbol: relieve menudo para romper la superficie
      let m = 0.5 * (vnoise(p.xz * 0.9) - 0.5) * clamp(1.5 - foot, 0.0, 1.0);
      gx += clamp(objAt(p.xz + vec2f(e, 0.0)).y - objAt(p.xz - vec2f(e, 0.0)).y, -3.5, 3.5) + m * 2.5;
      gz += clamp(objAt(p.xz + vec2f(0.0, e)).y - objAt(p.xz - vec2f(0.0, e)).y, -3.5, 3.5) + m * 2.5;
      let green = vec3f(0.095, 0.140, 0.048) * (0.65 + 0.7 * vnoise(p.xz * 0.35));
      s.alb = mix(green, s.alb, clamp((s.alb.y * 2.0 - s.alb.x - s.alb.z) * 6.0, 0.15, 0.8));
      s.alb *= mix(0.7, 1.15, clamp((p.y - g) / o.y, 0.0, 1.0));
    } else {
      s.water = smoothstep(0.35, 0.65, textureLoad(tObj, vec2i((p.xz + CITY_HALF) * 0.5), 0).z) * step(sd, -0.8);
      s.emi = lamps(p, s.alb, foot) * (1.0 - s.water);
    }
    s.n = normalize(vec3f(-gx, 2.0 * e, -gz));
  } else {
    let uv = (p.xz - REG_MIN) / REG_SIZE;
    let e = max(20.0, foot);
    let k = e / REG_SIZE;
    var gx = ground(p.xz + vec2f(e, 0.0)) - ground(p.xz - vec2f(e, 0.0));
    var gz = ground(p.xz + vec2f(0.0, e)) - ground(p.xz - vec2f(0.0, e));
    let cov = textureSampleLevel(tCov, sLin, uv, 0.0).xy;
    gx += QTREE * 0.6 * (textureSampleLevel(tCov, sLin, uv + vec2f(k, 0.0), 0.0).x - textureSampleLevel(tCov, sLin, uv - vec2f(k, 0.0), 0.0).x);
    gz += QTREE * 0.6 * (textureSampleLevel(tCov, sLin, uv + vec2f(0.0, k), 0.0).x - textureSampleLevel(tCov, sLin, uv - vec2f(0.0, k), 0.0).x);
    s.water = smoothstep(0.4, 0.7, cov.y);
    s.n = normalize(vec3f(-gx, 2.0 * e, -gz));
  }
  if (mode > 1.5) { s.alb = vec3f(lum * 0.6 + 0.12); }
  return s;
}

// ---------------------------------------------------------------- malla fotogramétrica

fn inMesh(p: vec2f) -> bool {
  let c = vec2i(floor((p - REG_MIN) / 32.0));
  return min(c.x, c.y) >= 0 && max(c.x, c.y) < 1280 && textureLoad(tMask, c, 0).x > 0.002;
}

// ¿Está cubierto por la malla todo el tramo a-b? Entonces el campo de alturas no puede tapar nada que la malla no tape.
fn meshSpan(a: vec2f, b: vec2f) -> bool {
  for (var i = 0.0; i < 8.5; i += 1.0) { if (!inMesh(mix(a, b, i / 8.0))) { return false; } }
  return true;
}

// Historial con filtro Catmull-Rom de 5 muestras (Jimenez): reproyectar con bilineal emborrona más en cada fotograma.
fn history(uv: vec2f) -> vec4f {
  let size = vec2f(textureDimensions(tHist, 0));
  let sp = uv * size;
  let tc = floor(sp - 0.5) + 0.5;
  let f = sp - tc;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2;
  let p0 = (tc - 1.0) / size;
  let p3 = (tc + 2.0) / size;
  let p12 = (tc + w2 / w12) / size;
  let c = textureSampleLevel(tHist, sLin, p12, 0.0);
  let a0 = textureSampleLevel(tHist, sLin, vec2f(p12.x, p0.y), 0.0).xyz;
  let a1 = textureSampleLevel(tHist, sLin, vec2f(p0.x, p12.y), 0.0).xyz;
  let a2 = textureSampleLevel(tHist, sLin, vec2f(p3.x, p12.y), 0.0).xyz;
  let a3 = textureSampleLevel(tHist, sLin, vec2f(p12.x, p3.y), 0.0).xyz;
  let s = (c.xyz * (w12.x * w12.y) + a0 * (w12.x * w0.y) + a1 * (w0.x * w12.y) + a2 * (w3.x * w12.y) + a3 * (w12.x * w3.y))
    / (w12.x * w12.y + w12.x * w0.y + w0.x * w12.y + w3.x * w12.y + w12.x * w3.y);
  // acotado al entorno: sin esto los lóbulos negativos se realimentan y oscurecen las sombras
  return vec4f(clamp(s, min(c.xyz, min(min(a0, a1), min(a2, a3))), max(c.xyz, max(max(a0, a1), max(a2, a3)))), c.w);
}

// Fuera del cuadrado LiDAR de la ciudad el campo de alturas no tiene edificios, así que las sombras de los pueblos se
// buscan en la propia malla ya rasterizada: se avanza hacia el sol en espacio de pantalla y se compara con su distancia.
// Solo ve lo que está en pantalla y a menos de 40 m; el resto lo sigue poniendo el relieve.
fn meshVisible(p: vec3f, d: vec3f, r: f32) -> f32 {
  var t = 0.7 + 0.8 * r;
  for (var i = 0; i < 16; i++) {
    let q = p + d * t - u.cam.xyz;
    let z = dot(q, u.fw.xyz);
    if (z < 0.5) { break; }
    let uv = vec2f(dot(q, u.rx.xyz) / dot(u.rx.xyz, u.rx.xyz), dot(q, u.uy.xyz) / dot(u.uy.xyz, u.uy.xyz)) / z;
    if (max(abs(uv.x), abs(uv.y)) >= 1.0) { break; }
    let g = textureLoad(tGeo, vec2i((uv * vec2f(0.5, -0.5) + 0.5) * u.res.xy), 0).w;
    let len = length(q);
    let gap = len - g;
    if (g > 0.0 && gap > 0.25 + 0.003 * len && gap < 10.0 + 0.5 * t) { return 0.0; }
    t *= 1.3;
  }
  return 1.0;
}

// Sombras grabadas en la foto. El sol del vuelo (acimut 210°, altura 49°) se estimó correlando sombras simuladas
// con píxeles oscuros; lo que ese sol no alcanzaba y además es oscuro se aclara hasta su color a plena luz.
// La malla de 2025 se voló en varios días: su sol va por zonas, codificado en la máscara (tools/flight.py).
const FLIGHT = vec3f(-0.3280, 0.7547, 0.5682);
fn flightSun(p: vec2f) -> vec3f {
  let c = clamp(vec2i(floor((p - REG_MIN) / 32.0)), vec2i(0), vec2i(1279));
  let v = i32(textureLoad(tMask, c, 0).x * 255.0 + 0.5) - 1;
  if (v < 0 || v > 191) { return FLIGHT; }
  let az = radians(93.75 + 7.5 * f32(v / 8));
  let el = radians(29.0 + 6.0 * f32(v % 8));
  return vec3f(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
}
fn unshade(alb: vec3f, o: vec3f, n: vec3f, r: vec2f, sun: vec3f, screen: bool) -> vec3f {
  let lum = dot(alb, vec3f(0.3, 0.6, 0.1));
  let dark = smoothstep(0.20, 0.09, lum) * smoothstep(0.012, 0.0, alb.y - max(alb.x, alb.z));   // las copas ya son oscuras de por sí
  if (dark <= 0.0) { return alb; }
  let d = normalize(sun + (vec3f(r.x, r.y, fract(r.x + r.y)) - 0.5) * 0.05);   // difumina el desajuste entre modelo y foto
  var lit = max(dot(n, d), 0.0);
  if (lit > 0.0) { lit *= visible(o, d, 400.0, 60); }
  if (lit > 0.0 && screen) { lit *= meshVisible(o, d, r.x); }
  let gain = mix(1.0, min(1.25 / (0.36 + 1.18 * lit), 3.0), dark);
  let c = alb * gain;
  return mix(c, dot(c, vec3f(0.3, 0.6, 0.1)) * vec3f(1.06, 1.0, 0.90), 0.45 * clamp(gain - 1.0, 0.0, 1.0));   // quita el azul del cielo
}

fn meshSurface(p: vec3f, rd: vec3f, foot: f32, n: vec3f, alb: vec3f) -> Surf {
  var s: Surf;
  s.n = n;
  s.alb = alb;
  let lum = dot(alb, vec3f(0.3, 0.6, 0.1));
  let inn = p.xz - n.xz * 1.5;          // hacia dentro del muro: la huella catastral no casa al centímetro
  var bld = false;
  if (inCity(p.xz)) {
    let sd = sdf(p.xz);
    bld = max(sd, sdf(inn)) > 0.0 && p.y > ground(p.xz) + 2.0;
    s.water = smoothstep(0.35, 0.65, textureLoad(tObj, vec2i((p.xz + CITY_HALF) * 0.5), 0).z) * step(sd, -0.8) * smoothstep(0.8, 0.95, n.y);
    if (!bld && n.y > 0.8) { s.emi = lamps(p, alb, foot) * (1.0 - s.water); }
    if (bld && u.fw.w > 0.05 && abs(n.y) < 0.4) {   // ventanas encendidas
      let at = attr(inn);
      let nn = normalize(n.xz);
      let roofH = objAt(inn).x;
      s.emi = facade(s, p, at, nn, p.y - ground(p.xz), roofH, foot, rd).emi * smoothstep(0.05, 0.4, u.fw.w);
    }
  }
  if (u.rx.w > 1.5) {
    if (bld) { s.alb = yearColor(attr(inn).z) * (0.55 + lum); } else { s.alb = vec3f(lum * 0.6 + 0.12); }
  }
  return s;
}

// Origen de los rayos secundarios: saca el punto de la malla del campo de alturas LiDAR, que difiere alrededor de un metro.
fn freeOrigin(p: vec3f, n: vec3f) -> vec3f {
  if (!inCity(p.xz)) { return p + n * 2.0 + vec3f(0.0, max(height(p.xz) - p.y, 0.0) * step(height(p.xz) - p.y, 4.0), 0.0); }
  var o = p + n * 0.15;
  // suelo bajo una copa: se queda dentro y `fs` busca la luz desde lo alto (subirlo a saltos dejaba rayas en el borde)
  if (n.y > 0.5 && p.y < ground(p.xz) + 1.0 && height(o.xz) > o.y + 0.5 && sdf(o.xz) <= 0.0) { return o; }
  for (var i = 1; i < 5; i++) {
    if (o.y > height(o.xz) + 0.03) { return o; }
    o = p + n * (0.15 + 0.6 * f32(i));
  }
  let sd = sdf(p.xz);
  let up = height(o.xz) - o.y;
  if (sd > 0.0 && sd < 3.0 && up > 2.0) {   // pie de fachada dentro de la huella: sale en horizontal
    let g = sdfGrad(p.xz);
    let q = p.xz - g / max(length(g), 1e-3) * (sd + 0.5);
    return vec3f(q.x, max(p.y, ground(q)) + 0.15, q.y);
  }
  if (up < 2.5 || sd > 0.0) { o.y += max(up, 0.0) + 0.1; }
  return o;
}

fn sunAt(H: f32) -> vec3f {   // dirección al sol para un ángulo horario (corrige la convergencia UTM)
  let y = u.sol.x + u.sol.y * cos(H);
  let e = -u.sol2.x * sin(H);
  let n = u.sol.w * u.sol2.z - u.sol2.x * u.sol2.y * cos(H);
  let a = u.sol2.w;
  return normalize(vec3f(e * cos(a) - n * sin(a), y, -(n * cos(a) + e * sin(a))));
}

// ---------------------------------------------------------------- pase principal

struct FOut { @location(0) col: vec4f, @location(1) dist: f32 }

@fragment fn fs(@builtin(position) fc: vec4f) -> FOut {
  let px = floor(fc.xy);
  let j = rnd(px * 0.0 + 7.0, 1.0);                       // jitter común: antialias temporal
  let uv = (px + j) / u.res.xy * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
  let ro = u.cam.xyz;
  let rd = normalize(u.fw.xyz + uv.x * u.rx.xyz + uv.y * u.uy.xyz);
  let mode = u.rx.w;
  let geo = textureLoad(tGeo, vec2i(fc.xy), 0);
  var h = Hit(geo.w, geo.w, true);
  var mesh = geo.w > 0.0 && meshSpan(ro.xz, ro.xz + rd.xz * geo.w);   // caso habitual: la malla basta y el rayo principal sobra
  dith = rnd(px, 6.0).x;
  if (!mesh) {
    bare = true;
    h = march(ro, rd, 0.5, select(FAR, geo.w, geo.w > 0.0), u.cam.w, 0.9, 220);
    mesh = geo.w > 0.0 && (!h.ok || inMesh(ro.xz + rd.xz * h.t));
    if (mesh) { h = Hit(geo.w, geo.w, true); }
  }
  var col: vec3f;
  let p = ro + rd * h.t;
  let fogd = exp(-h.t * u.amb.w * exp(-max(0.5 * (ro.y + p.y) - 520.0, 0.0) / 900.0));

  if (!h.ok) {
    col = skyView(normalize(vec3f(rd.x, max(rd.y, 0.004), rd.z)));
    if (rd.y < -0.0005) {   // más allá de los datos: llanura perdida en la bruma
      let t = (ro.y - 560.0) / -rd.y;
      let g = vec3f(0.16, 0.15, 0.10) * (u.sunc.xyz * u.sun.w * 3.6 * max(u.sun.y, 0.0) * (1.0 - 0.7 * u.cl.x) + u.amb.xyz * 1.35);
      col = mix(sky(normalize(vec3f(rd.x, 0.03, rd.z))) * 0.85, g, exp(-t * u.amb.w));
    }
    if (mode > 0.5 && mode < 1.5) { col = vec3f(-1.0, 0.0, 0.0); }
  } else {
    let foot = h.t * u.cam.w;
    var s: Surf;
    var o: vec3f;
    var leaf = false;
    var town = false;   // malla de 2025 donde el LiDAR no trae edificios
    if (mesh) {
      bare = false;
      let pix = textureLoad(tPix, vec2i(fc.xy), 0);
      s = meshSurface(p, rd, foot, geo.xyz, pix.xyz);
      o = freeOrigin(p, s.n) + s.n * (foot * 0.5 + h.t * 0.0004);
      town = pix.w < 0.75 && !inCity(p.xz);
      leaf = pix.w > 0.19 && pix.w < 0.4;
      if (leaf) {   // hojas de un árbol 3D: toman el tono de su copa en la ortofoto, si ahí hay vegetación
        let c = ortho(p.xz, 3.0) * vec3f(1.24, 1.20, 0.80);   // hacia el tono de las fotos de la malla, más claras y amarillas que la ortofoto
        let hi = max(c.x, max(c.y, c.z));
        let k = 0.6 * smoothstep(0.12, 0.3, (hi - min(c.x, min(c.y, c.z))) / max(hi, 0.02)) * step(c.z, c.y);
        s.alb = mix(s.alb, c * clamp(dot(s.alb, vec3f(0.3, 0.6, 0.1)) / 0.06, 0.45, 1.3), k);   // 0,06: luminancia media de una hoja en el atlas
      }
      if (mode < 0.5 && pix.w > 0.4) { s.alb = unshade(s.alb, o, s.n, rnd(px, 4.0), select(flightSun(p.xz), FLIGHT, pix.w > 0.75), town); }
    } else {
      s = surface(p, rd, foot / max(-rd.y, 0.25) * 0.7, h.t - h.a);
      bare = false;
      o = ro + rd * h.a + s.n * (select(1.6, 0.06, inCity(p.xz)) + foot * 0.5 + h.t * 0.0004);
    }
    // Bajo las copas: el campo de alturas las trata como columnas macizas. La luz se busca desde lo alto de la copa y se
    // atenúa con lo que hay encima: al suelo llegan manchas de sol; a las hojas, según su profundidad. Vale para toda la
    // malla de fotos, con o sin árboles 3D. Las horas de sol no cuentan esas manchas: bajo una copa hay sombra.
    var thruSun = 1.0;
    var thruSky = 1.0;
    if ((mesh || u.tr.w > 0.0) && inCity(p.xz) && (leaf || mode < 0.5 || mode > 1.5)) {
      let top = height(o.xz);
      if (top > o.y && sdf(o.xz) <= 0.0 && (mesh || inCrown(o.xz))) {
        let deep = top - o.y;
        if (leaf) {
          thruSun = exp(-deep * 0.45);
          thruSky = 0.25 + 0.75 * exp(-deep * 0.30);
        } else {
          let q = p.xz + u.sun.xz / max(u.sun.y, 0.25) * min(deep, 8.0);
          thruSun = 0.06 + 0.8 * smoothstep(0.60, 0.80, 0.55 * vnoise(q * 1.3) + 0.45 * vnoise(q * 3.1 + 7.0));
          // un árbol suelto deja entrar el cielo por los lados; en un bosque, casi nada
          var open = 0.0;
          for (var i = 0; i < 4; i++) {
            let e = vec2f(f32(select(-6, 6, i % 2 == 0)), f32(select(-6, 6, i < 2)));
            open += 0.25 * step(height(o.xz + e), o.y + 2.5);
          }
          let rim = smoothstep(0.3, 2.5, deep);   // el borde inclinado de la copa apenas tapa
          thruSun = mix(1.0, thruSun, rim);
          thruSky = mix(1.0, 0.38 + 0.42 * open, rim);
        }
        o = vec3f(o.x, top + 0.1, o.z);
      }
    }
    let r1 = rnd(px, 2.0);
    let r2 = rnd(px, 3.0);
    if (mode > 0.5 && mode < 1.5) {
      // horas de sol: una hora aleatoria del día por muestra; la media temporal da la integral
      let H = (r1.x * 2.0 - 1.0) * u.sol.z;
      let d = sunAt(H);
      var v = 0.0;
      if (dot(d, s.n) > 0.0) { v = visible(o, d, 9000.0, 110); }
      if (v > 0.0 && town) { v *= meshVisible(o, d, r2.y); }
      let shade = 0.55 + 0.45 * dot(s.n, normalize(vec3f(-0.5, 0.75, 0.3)));
      col = vec3f(v, shade * mix(1.0, 0.72 + dot(s.alb, vec3f(0.5)), 0.6), fogd);
    } else {
      // sol: disco solar muestreado estocásticamente, penumbra físicamente correcta
      var direct = vec3f(0.0);
      if (u.sun.w > 0.0) {
        let rr = 0.0047 * sqrt(r1.x);
        let sd = normalize(u.sun.xyz + basis(u.sun.xyz, vec3f(rr * cos(2.0 * PI * r1.y), rr * sin(2.0 * PI * r1.y), 0.0)));
        var nl = dot(s.n, sd);
        if (leaf) { nl = (nl + 0.35) / 1.35; }   // la hoja deja pasar parte de la luz
        if (nl > 0.0) {
          direct = u.sunc.xyz * u.sun.w * 3.6 * nl * thruSun * cloudShadow(p);
          if (direct.x > 0.002) { direct *= visible(o, sd, 16000.0, 110); }
          if (direct.x > 0.002 && town) { direct *= meshVisible(o, sd, r2.y); }
        }
      }
      // cielo + primer rebote: un rayo coseno por muestra
      let ph = 2.0 * PI * r2.y;
      let sr = sqrt(r2.x);
      let gd = basis(s.n, vec3f(sr * cos(ph), sr * sin(ph), sqrt(max(1.0 - r2.x, 0.0))));
      var ind: vec3f;
      let gh = march(o, gd, 0.05, 260.0, 0.02, 2.0, 40);
      if (gh.ok) {
        let gp = o + gd * gh.t;
        ind = min(ortho(gp.xz, 8.0), vec3f(0.35)) * (u.sunc.xyz * u.sun.w * 0.9 * max(u.sun.y + 0.15, 0.0) + u.amb.xyz * 0.5);
      } else {
        ind = mix(sky(vec3f(gd.x, max(gd.y, 0.02), gd.z)) * 1.35, u.cl3.xyz, u.cl.x * u.cl.x) * select(0.35, 1.0, gd.y > 0.0);
      }
      ind = min(ind, u.amb.xyz * 3.5 + 0.02 + u.cl3.xyz);      // sin luciérnagas del halo solar
      ind = mix(ind, vec3f(dot(ind, vec3f(0.3, 0.5, 0.2))), 0.42);   // la dispersión múltiple blanquea el cielo
      ind *= thruSky;
      col = s.alb * (direct + ind) + s.emi;
      if (s.water > 0.01) {
        let m = vec3f(vnoise(p.xz * 0.45 + 3.0) - 0.5, 0.0, vnoise(p.zx * 0.45 + 9.0) - 0.5) * 0.05 * clamp(2.0 - foot, 0.1, 1.0);
        let wn = normalize(vec3f(0.0, 1.0, 0.0) + m);
        let rf = reflect(rd, wn);
        let fr = 0.02 + 0.98 * pow(1.0 - max(-dot(rd, wn), 0.0), 5.0);
        var refl = sky(normalize(vec3f(rf.x, max(rf.y, 0.02), rf.z)));
        refl += direct * 0.35 * pow(max(dot(rf, u.sun.xyz), 0.0), 350.0) * 30.0;
        col = mix(col, vec3f(0.018, 0.045, 0.050) * (direct + ind) * 1.2 + refl * fr, s.water);
      }
      // perspectiva aérea; la parte directa la recortan las nubes (rayos crepusculares)
      let air = sky(normalize(vec3f(rd.x, 0.03, rd.z))) * 0.85;
      var sh = 1.0;
      if (fogd < 0.985) { sh = cloudShadow(ro + rd * (h.t * r2.x)); }   // de cerca la bruma no llega al 1,5 %: no merece el rayo
      col = mix(mix(u.cl3.xyz * 0.55, air, mix(0.45, 1.0, sh) * (1.0 - 0.6 * u.cl.x * u.cl.x)), col, fogd);
    }
  }
  col = min(col, vec3f(40.0));

  // reproyección del historial
  var n = 0.0;
  var hist = vec3f(0.0);
  if (u.pcam.w > 0.5) {
    if (u.res.z > 0.5) {
      let huv = fc.xy / u.res.xy;
      let hv = textureSampleLevel(tHist, sLin, huv, 0.0);
      hist = hv.xyz;
      n = hv.w;
    } else {
      var d = rd;
      if (h.ok) { d = p - u.pcam.xyz; }
      let z = dot(d, u.pfw.xyz);
      let q = vec2f(dot(d, u.prx.xyz) * u.prx.w, dot(d, u.puy.xyz) * u.puy.w) / max(z, 1e-3);
      // deshace el jitter para no desplazar el historial
      let huv = vec2f(q.x, -q.y) * 0.5 + 0.5 + (0.5 - j) / u.res.xy;
      if (z > 0.0 && max(abs(q.x), abs(q.y)) < 1.0) {
        let hv = history(huv);
        let ht = textureSampleLevel(tHistT, sLin, huv, 0.0).x;
        let dist = select(FAR, length(d), h.ok);
        if (abs(ht - dist) < 1.5 + dist * 0.03) { hist = hv.xyz; n = hv.w; }
      }
    }
  }
  n = min(n, u.pfw.w);
  // primeras muestras: recorta luciérnagas
  var out: FOut;
  out.col = vec4f(mix(hist, col, 1.0 / (n + 1.0)), n + 1.0);
  out.dist = h.t;
  return out;
}
