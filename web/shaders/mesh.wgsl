// Pase previo: rasteriza la malla fotogramétrica y los árboles 3D a un G-buffer (color, normal y distancia).
// El pase de escena lo usa como impacto primario y le aplica la misma luz trazada que al resto.
struct Tile {
  o: vec4f,   // origen respecto a la cámara; |w| = 1 malla urbana, 2 malla de 2025, 3 árbol (en el G-buffer: 1, 0,5 y 0,25 hojas o 0,125 corteza); w < 0 en WebGL (imagen invertida)
  s: vec4f,   // árbol: escala horizontal y vertical, coseno y seno del giro. Teselas: 1, 1, 1, 0
}
@group(0) @binding(20) var<uniform> tile: Tile;
@group(0) @binding(21) var tPhoto: texture_2d<f32>;
@group(0) @binding(22) var sPhoto: sampler;

struct MOut { @builtin(position) pos: vec4f, @location(0) d: vec3f, @location(1) uv: vec2f, @location(2) n: vec4f }

@vertex fn vsMesh(@location(0) p: vec3f, @location(1) uv: vec2f, @location(2) n: vec4f) -> MOut {
  var o: MOut;
  let c = tile.s.z;
  let s = tile.s.w;
  let q = vec3f(p.x * tile.s.x, p.y * tile.s.y, p.z * tile.s.x);
  let d = vec3f(c * q.x - s * q.z, q.y, s * q.x + c * q.z) + tile.o.xyz;
  let z = dot(d, u.fw.xyz);
  let j = (0.5 - rnd(vec2f(7.0), 1.0)) / u.res.xy * vec2f(2.0, -2.0);   // mismo jitter que el rayo primario
  let x = dot(d, u.rx.xyz) / dot(u.rx.xyz, u.rx.xyz) + j.x * z;
  let y = dot(d, u.uy.xyz) / dot(u.uy.xyz, u.uy.xyz) + j.y * z;
  o.pos = vec4f(x, y * sign(tile.o.w), 2.0, z);   // z invertida, plano lejano en el infinito
  o.d = d;
  o.uv = uv;
  o.n = vec4f(c * n.x - s * n.z, n.y, s * n.x + c * n.z, n.w);
  return o;
}

struct GOut { @location(0) alb: vec4f, @location(1) geo: vec4f }
@fragment fn fsMesh(v: MOut) -> GOut {
  let t = textureSampleBias(tPhoto, sPhoto, v.uv, -0.4);
  let kind = abs(tile.o.w);
  let w = v.d + u.cam.xyz;
  let uv = (w.xz - u.tr.xy) / 256.0;
  let blend = treeMix(w.xz) - rnd(floor(v.pos.xy), 6.0).x;
  let m = textureSampleLevel(tTree, sPhoto, clamp(uv, vec2f(0.0), vec2f(1.0)), 0.0);
  if (kind > 2.5) {
    if (t.w < 0.4 || blend <= 0.0) { discard; }   // recorte de las hojas y fundido con la foto
    let h = hash2(tile.s.zw * 91.7) - 0.5;      // cada ejemplar, con su matiz
    return GOut(vec4f(t.xyz * (0.25 + 0.75 * v.n.w) * (1.0 + vec3f(0.30 * h.x, 0.16 * h.y, -0.30 * h.x)), select(0.125, 0.25, v.uv.x > 0.5)), vec4f(normalize(v.n.xyz + vec3f(0.0, 1e-5, 0.0)), length(v.d)));
  }
  // el bulto del árbol en la malla de fotos cede el sitio al árbol 3D; por debajo de 1,8 m quedan coches y gente
  if (u.tr.w > 0.0 && blend > 0.0 && m.x > 0.5 && min(uv.x, uv.y) > 0.0 && max(uv.x, uv.y) < 1.0 && w.y > u.tr.z + (m.y * 255.0 - 128.0) * 0.25 + 1.8) { discard; }
  return GOut(vec4f(t.xyz, 1.5 - 0.5 * kind), vec4f(normalize(v.n.xyz + vec3f(0.0, 1e-5, 0.0)), length(v.d)));
}
