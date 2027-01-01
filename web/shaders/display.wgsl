// Revelado: mapa tonal, paleta de horas de sol y dithering.
struct Disp { a: vec4f, b: vec4f }   // a: modo, exposición, voltear Y, horas de luz · b: ancho, alto, pasada móvil, -
@group(0) @binding(0) var<uniform> d: Disp;
@group(0) @binding(1) var tCol: texture_2d<f32>;
@group(0) @binding(2) var tCloud: texture_2d<f32>;
@group(0) @binding(3) var sLin: sampler;

struct VOut { @builtin(position) pos: vec4f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  var o: VOut;
  o.pos = vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0.0, 1.0);
  return o;
}

fn heat(t: f32) -> vec3f {   // violeta oscuro → naranja → amarillo claro
  let c0 = vec3f(0.13, 0.07, 0.28); let c1 = vec3f(0.42, 0.12, 0.43); let c2 = vec3f(0.80, 0.28, 0.33);
  let c3 = vec3f(0.97, 0.58, 0.22); let c4 = vec3f(0.99, 0.93, 0.62);
  let x = clamp(t, 0.0, 1.0) * 4.0;
  if (x < 1.0) { return mix(c0, c1, x); }
  if (x < 2.0) { return mix(c1, c2, x - 1.0); }
  if (x < 3.0) { return mix(c2, c3, x - 2.0); }
  return mix(c3, c4, x - 3.0);
}

fn tone(x: vec3f) -> vec3f {   // ajuste fílmico ACES (Narkowicz)
  return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}

@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  var uv = fc.xy / d.b.xy;
  if (d.a.z > 0.5) { uv.y = 1.0 - uv.y; }
  let px = 1.0 / vec2f(textureDimensions(tCol, 0));
  var c = textureSampleLevel(tCol, sLin, uv, 0.0).xyz;
  var o: vec3f;
  if (d.a.x > 0.5 && d.a.x < 1.5) {
    if (c.x < -0.01) { o = mix(vec3f(0.80, 0.84, 0.88), vec3f(0.55, 0.66, 0.78), 1.0 - uv.y); }
    else { o = mix(vec3f(0.78, 0.83, 0.87), heat(c.x * d.a.w / 15.3) * c.y, c.z); }
  } else {
    // enfoque suave para compensar el filtrado del historial
    let b = 0.25 * (textureSampleLevel(tCol, sLin, uv + vec2f(px.x, 0.0), 0.0).xyz + textureSampleLevel(tCol, sLin, uv - vec2f(px.x, 0.0), 0.0).xyz
                  + textureSampleLevel(tCol, sLin, uv + vec2f(0.0, px.y), 0.0).xyz + textureSampleLevel(tCol, sLin, uv - vec2f(0.0, px.y), 0.0).xyz);
    c = max(c + clamp((c - b) * 0.35, -0.15 * c, 0.15 * c), vec3f(0.0));
    let k = textureSampleLevel(tCloud, sLin, uv, 0.0);
    c = c * k.w + k.xyz;
    o = pow(tone(c * d.a.y), vec3f(1.0 / 2.2));
  }
  let n = fract(52.9829189 * fract(dot(fc.xy, vec2f(0.06711056, 0.00583715)))) - 0.5;
  return vec4f(o + n / 255.0, 1.0);
}
