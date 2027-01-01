// Reducción 2:1 para generar mipmaps en WebGPU.
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  var o: VOut;
  let p = vec2f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1));
  o.pos = vec4f(p, 0.0, 1.0);
  o.uv = p * vec2f(0.5, -0.5) + 0.5;
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f { return textureSampleLevel(t, s, v.uv, 0.0); }
