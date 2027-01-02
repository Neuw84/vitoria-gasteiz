// ---------------------------------------------------------------- pase de nubes
// Volumen iluminado por el sol: Beer-Lambert, doble lóbulo Henyey-Greenstein y
// dispersión múltiple aproximada por octavas (Wrenninge). tReg = distancia de la escena actual.

struct COut { @location(0) col: vec4f, @location(1) dist: f32 }

fn hg(mu: f32, g: f32) -> f32 { return 0.0795775 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5); }

fn sunDepth(p: vec3f) -> f32 {
  var s = 0.0;
  var t = 0.0;
  var dt = 32.0;
  for (var i = 0; i < 6; i++) {
    s += cloudDensity(p + u.sun.xyz * (t + dt * 0.5), i < 3) * dt;
    t += dt;
    dt *= 1.75;
  }
  return s;
}

@fragment fn fs(@builtin(position) fc: vec4f) -> COut {
  let px = floor(fc.xy);
  let r = rnd(px, 5.0);
  let j = rnd(px * 0.0 + 7.0, 1.0);
  let uv = (px + j) / u.res.xy * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
  let ro = u.cam.xyz;
  let rd = normalize(u.fw.xyz + uv.x * u.rx.xyz + uv.y * u.uy.xyz);
  let scene = textureSampleLevel(tReg, sLin, fc.xy / u.res.xy, 0.0).x;
  let limit = select(scene, 90000.0, scene > FAR * 0.9);
  var out: COut;
  out.col = vec4f(0.0, 0.0, 0.0, 1.0);
  out.dist = FAR;

  // tramo dentro de la capa
  let ry = select(rd.y, select(-1e-4, 1e-4, rd.y >= 0.0), abs(rd.y) < 1e-4);
  let ta = (u.cl.y - ro.y) / ry;
  let tb = (u.cl.y + u.cl.z - ro.y) / ry;
  let t0 = max(min(ta, tb), 0.0);
  let t1 = min(min(max(ta, tb), limit), 52000.0);
  let mu = dot(rd, u.sun.xyz);
  let sunL = u.sunc.xyz * u.sun.w * 26.0;
  let nightL = vec3f(0.020, 0.018, 0.020) * u.fw.w;
  let phase = vec3f(mix(hg(mu, 0.78), hg(mu, -0.18), 0.45), mix(hg(mu, 0.40), hg(mu, -0.10), 0.5), 0.0796);
  var T = 1.0;
  var L = vec3f(0.0);
  var dsum = 0.0;
  var wsum = 0.0;
  if (t1 > t0 && u.cl.x > 0.01) {
    let steps = u.cl3.w;
    let span = min(t1 - t0, 26000.0);
    let big = clamp(span / steps, 24.0, 300.0);
    var t = t0 + big * r.x;
    var miss = 0;
    for (var i = 0.0; i < steps * 1.6; i += 1.0) {
      if (t > t1 || T < 0.012) { break; }
      let p = ro + rd * t;
      let far = 1.0 + t * 0.00006;
      if (miss > 3) {   // vacío: zancada larga con densidad barata
        if (cloudDensity(p, false) <= 0.0) { t += big * far * 1.5; continue; }
        t = max(t - big * far * 0.9, t0);
        miss = 0;
        continue;
      }
      let st = big * far * 0.55;
      let d = cloudDensity(p, t < 22000.0);
      if (d > 0.002) {
        miss = 0;
        let sig = d * u.cl.w;
        let od = sunDepth(p) * u.cl.w;
        let h = (p.y - u.cl.y) / u.cl.z;
        let ms = exp(-od) * phase.x + 0.50 * exp(-od * 0.30) * phase.y + 0.26 * exp(-od * 0.07) * phase.z;
        let powder = mix(1.0, 1.0 - exp(-od * 2.0 - sig * 90.0), 0.55 * (0.5 - 0.5 * mu));
        let amb = (u.amb.xyz * mix(0.22, 0.90, h) + nightL) * 0.55;
        let S = sunL * ms * powder + amb;
        let e = exp(-sig * st);
        let fog = exp(-t * u.amb.w * 0.55);
        let air = skyUnder(normalize(vec3f(rd.x, max(rd.y, 0.03), rd.z)));
        L += T * (1.0 - e) * mix(air, S, fog);
        dsum += T * (1.0 - e) * t;
        wsum += T * (1.0 - e);
        T *= e;
      } else { miss += 1; }
      t += st;
    }
  }
  // cirros: velo fino y estriado a 8,5 km
  if (u.cl2.z > 0.01 && ry > 0.01 && limit > 80000.0 && ro.y < 8000.0) {
    let t = (8500.0 - ro.y) / ry;
    let q = ((ro + rd * t).xz + u.cl2.xy * 2.0) * mat2x2f(0.94, 0.34, -0.34, 0.94);
    let a = textureSampleLevel(tNoise, sRep, vec3f(q.x / 60000.0, q.y / 14000.0, 0.2), 0.0).x;
    let b = textureSampleLevel(tNoise, sRep, vec3f(q.x / 17000.0, q.y / 2600.0, 0.7), 0.0).x;
    let c = remap(a * 0.72 + b * 0.38, 0.86 - u.cl2.z * 0.42, 1.25) * smoothstep(0.02, 0.16, rd.y) * 0.75;
    let S = sunL * (0.5 * hg(mu, 0.7) + 0.045) + u.amb.xyz * 0.45;
    L += T * c * S;
    T *= 1.0 - c;
  }
  let dist = select(30000.0, dsum / max(wsum, 1e-4), wsum > 0.01);
  out.col = vec4f(min(L, vec3f(30.0)), T);
  out.dist = dist;

  if (u.pcam.w > 0.5 && limit > t0) {
    var huv = fc.xy / u.res.xy;
    var ok = true;
    if (u.res.z < 0.5) {
      let d = ro + rd * dist - u.pcam.xyz;
      let z = dot(d, u.pfw.xyz);
      let q = vec2f(dot(d, u.prx.xyz) * u.prx.w, dot(d, u.puy.xyz) * u.puy.w) / max(z, 1e-3);
      huv = vec2f(q.x, -q.y) * 0.5 + 0.5 + (0.5 - j) / u.res.xy;
      ok = z > 0.0 && max(abs(q.x), abs(q.y)) < 1.0;
    }
    if (ok) { out.col = mix(textureSampleLevel(tHist, sLin, huv, 0.0), out.col, u.cl2.w); }
  }
  return out;
}
