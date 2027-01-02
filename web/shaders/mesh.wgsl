// Pase previo: rasteriza la malla fotogramétrica a un G-buffer (foto, normal y distancia).
// El pase de escena lo usa como impacto primario y le aplica la misma luz trazada que al resto.
struct Tile { o: vec4f }   // origen de la tesela respecto a la cámara; |w| = 1 malla urbana, 2 malla de 2025; w < 0 en WebGL (imagen invertida)
@group(0) @binding(20) var<uniform> tile: Tile;
@group(0) @binding(21) var tPhoto: texture_2d<f32>;
@group(0) @binding(22) var sPhoto: sampler;

struct MOut { @builtin(position) pos: vec4f, @location(0) d: vec3f, @location(1) uv: vec2f, @location(2) n: vec3f }

@vertex fn vsMesh(@location(0) p: vec3f, @location(1) uv: vec2f, @location(2) n: vec4f) -> MOut {
  var o: MOut;
  let d = p + tile.o.xyz;
  let z = dot(d, u.fw.xyz);
  let j = (0.5 - rnd(vec2f(7.0), 1.0)) / u.res.xy * vec2f(2.0, -2.0);   // mismo jitter que el rayo primario
  let x = dot(d, u.rx.xyz) / dot(u.rx.xyz, u.rx.xyz) + j.x * z;
  let y = dot(d, u.uy.xyz) / dot(u.uy.xyz, u.uy.xyz) + j.y * z;
  o.pos = vec4f(x, y * sign(tile.o.w), 2.0, z);   // z invertida, plano lejano en el infinito
  o.d = d;
  o.uv = uv;
  o.n = n.xyz;
  return o;
}

struct GOut { @location(0) alb: vec4f, @location(1) geo: vec4f }
@fragment fn fsMesh(v: MOut) -> GOut {
  return GOut(vec4f(textureSampleBias(tPhoto, sPhoto, v.uv, -0.4).xyz, 1.5 - 0.5 * abs(tile.o.w)), vec4f(normalize(v.n + vec3f(0.0, 1e-5, 0.0)), length(v.d)));
}
