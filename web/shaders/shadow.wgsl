// ---------------------------------------------------------------- mapa de sombras de nubes
// Cada téxel es un punto de la base de la capa; guarda la transmitancia desde ahí hacia el sol.

struct SOut { @location(0) col: vec4f, @location(1) dist: f32 }

@fragment fn fs(@builtin(position) fc: vec4f) -> SOut {
  let box = shadowBox();
  let b = box.xy + (fc.xy / SHADOW_N - 0.5) * box.z;
  var out: SOut;
  out.col = vec4f(cloudRay(vec3f(b.x, u.cl.y, b.y), u.sun.xyz), 0.0, 0.0, 1.0);
  out.dist = 0.0;
  return out;
}
