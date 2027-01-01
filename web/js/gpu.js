// Dos implementaciones del mismo renderizador: WebGPU (WGSL) y WebGL2 (GLSL traducido con naga).
const shader = async (n) => {
  const r = await fetch(new URL(`../shaders/${n}`, import.meta.url));
  if (!r.ok) throw new Error('Shader no encontrado: ' + n);
  return r.text();
};
export const UNIFORMS = 68;

export async function createRenderer(canvas, force) {
  if (force !== 'webgl2' && navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) return await new WebGPU().init(canvas, adapter);
    } catch (e) { console.warn('WebGPU no disponible, se usa WebGL2:', e); }
  }
  return new WebGL2().init(canvas);
}

/** Lista declarativa de texturas estáticas, común a ambos backends (binding → contenido). */
function layers(d) {
  return [
    { b: 1, fmt: 'r16uint', n: 2048, layers: [[d.cityDtm], [d.regDtm]] },
    { b: 2, fmt: 'r16uint', n: 2048, layers: [d.cityMax, d.regMax] },
    { b: 3, fmt: 'rgba8unorm', n: 4096, data: d.obj },
    { b: 4, fmt: 'r8unorm', n: d.sdfN, data: d.sdf },
    { b: 5, fmt: 'rg8unorm', n: 2048, data: d.cov },
    { b: 6, fmt: 'srgb', n: d.city[0].width * (d.city.length > 1 ? 2 : 1), images: d.city },
    { b: 7, fmt: 'srgb', n: d.reg.width, images: [d.reg] },
    { b: 13, fmt: 'r16float', n: d.roofN, data: d.roofF },
    { b: 10, fmt: 'rg8unorm', n: d.noiseN, data: d.noise, vol: true },
  ];
}
const BPP = { r16uint: 2, r16float: 2, rgba8unorm: 4, r8unorm: 1, rg8unorm: 2 };

class WebGPU {
  kind = 'WebGPU'; slots = {}; pending = 0; ms = 0; lost = false;

  async init(canvas, adapter) {
    const D = this.dev = await adapter.requestDevice();
    D.lost.then((i) => { this.lost = i.reason !== 'destroyed'; });
    D.addEventListener('uncapturederror', (e) => console.error(e.error.message));
    this.canvas = canvas;
    this.ctx = canvas.getContext('webgpu');
    const fmt = navigator.gpu.getPreferredCanvasFormat();
    this.ctx.configure({ device: D, format: fmt, alphaMode: 'opaque' });
    const [common, scene, clouds, display, blit] = await Promise.all(['common', 'scene', 'clouds', 'display', 'blit'].map((n) => shader(n + '.wgsl')));
    const F = GPUShaderStage.FRAGMENT;
    const tex = (binding, sampleType = 'float', viewDimension = '2d') => ({ binding, visibility: F, texture: { sampleType, viewDimension } });
    this.sceneL = D.createBindGroupLayout({ entries: [
      { binding: 0, visibility: F, buffer: {} }, tex(1, 'uint', '2d-array'), tex(2, 'uint', '2d-array'),
      ...[3, 4, 5, 6, 7, 8, 9].map((b) => tex(b)), tex(10, 'float', '3d'), { binding: 11, visibility: F, sampler: {} }, { binding: 12, visibility: F, sampler: {} }, tex(13)] });
    this.dispL = D.createBindGroupLayout({ entries: [{ binding: 0, visibility: F, buffer: {} }, tex(1), tex(2), { binding: 3, visibility: F, sampler: {} }] });
    const pipe = (code, layout, targets) => {
      const module = D.createShaderModule({ code });
      return D.createRenderPipelineAsync({
        layout: layout === 'auto' ? layout : D.createPipelineLayout({ bindGroupLayouts: [layout] }),
        vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: targets.map((format) => ({ format })) },
      });
    };
    const mrt = ['rgba16float', 'r16float'];
    [this.pScene, this.pCloud, this.pDisp, this.pBlit] = await Promise.all([
      pipe(common + scene, this.sceneL, mrt), pipe(common + clouds, this.sceneL, mrt), pipe(display, this.dispL, [fmt]), pipe(blit, 'auto', ['rgba8unorm-srgb'])]);
    this.lin = D.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    this.rep = D.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
    const ubo = (n) => D.createBuffer({ size: n * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.u = { scene: ubo(UNIFORMS), cloud: ubo(UNIFORMS), disp: ubo(8) };
    return this;
  }

  upload(data) {
    const D = this.dev, U = GPUTextureUsage;
    this.tex = {};
    for (const l of layers(data)) {
      const srgb = l.fmt === 'srgb', mips = srgb ? Math.log2(l.n) + 1 : l.layers ? l.layers[0].length : 1;
      const t = D.createTexture({
        size: [l.n, l.n, l.vol ? l.n : l.layers ? l.layers.length : 1], dimension: l.vol ? '3d' : '2d', mipLevelCount: mips,
        format: srgb ? 'rgba8unorm-srgb' : l.fmt, usage: U.TEXTURE_BINDING | U.COPY_DST | (srgb ? U.RENDER_ATTACHMENT : 0) });
      if (srgb) {
        l.images.forEach((im, i) => D.queue.copyExternalImageToTexture({ source: im }, { texture: t, origin: [(i & 1) * im.width, (i >> 1) * im.width] }, [im.width, im.height]));
        this.mips(t, mips);
      } else if (l.layers) {
        l.layers.forEach((lv, z) => lv.forEach((a, m) => D.queue.writeTexture({ texture: t, mipLevel: m, origin: [0, 0, z] }, a, { bytesPerRow: (l.n >> m) * 2, rowsPerImage: l.n >> m }, [l.n >> m, l.n >> m])));
      } else D.queue.writeTexture({ texture: t }, l.data, { bytesPerRow: l.n * BPP[l.fmt], rowsPerImage: l.n }, [l.n, l.n, l.vol ? l.n : 1]);
      this.tex[l.b] = t.createView(l.layers ? { dimension: '2d-array' } : {});
    }
  }

  mips(t, n) {
    const e = this.dev.createCommandEncoder();
    for (let m = 1; m < n; m++) {
      const p = e.beginRenderPass({ colorAttachments: [{ view: t.createView({ baseMipLevel: m, mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store' }] });
      p.setPipeline(this.pBlit);
      p.setBindGroup(0, this.dev.createBindGroup({ layout: this.pBlit.getBindGroupLayout(0), entries: [
        { binding: 0, resource: t.createView({ baseMipLevel: m - 1, mipLevelCount: 1 }) }, { binding: 1, resource: this.lin }] }));
      p.draw(3); p.end();
    }
    this.dev.queue.submit([e.finish()]);
  }

  slot(name, w, h) {
    let s = this.slots[name];
    if (s && s.w === w && s.h === h) return s;
    s?.t.forEach((t) => t.destroy());
    const t = ['rgba16float', 'r16float'].map((format) => this.dev.createTexture({ size: [w, h], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT }));
    return (this.slots[name] = { w, h, t, v: t.map((x) => x.createView()) });
  }

  /** i = índice de escritura (0/1); se lee del contrario. */
  frame({ u, uc, ud, i, w, h, cw, ch }) {
    const D = this.dev, r = 1 - i;
    D.queue.writeBuffer(this.u.scene, 0, u); D.queue.writeBuffer(this.u.cloud, 0, uc); D.queue.writeBuffer(this.u.disp, 0, ud);
    const S = this.slot('s' + i, w, h), Sp = this.slots['s' + r] ?? this.slot('s' + r, w, h);
    const e = D.createCommandEncoder();
    const pass = (pipeline, views, group) => {
      const p = e.beginRenderPass({ colorAttachments: views.map((view) => ({ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] })) });
      p.setPipeline(pipeline); p.setBindGroup(0, group); p.draw(3); p.end();
    };
    const group = (ubo, t7, hist) => D.createBindGroup({ layout: this.sceneL, entries: [
      { binding: 0, resource: { buffer: ubo } }, ...[1, 2, 3, 4, 5, 6].map((b) => ({ binding: b, resource: this.tex[b] })), { binding: 7, resource: t7 },
      { binding: 8, resource: hist[0] }, { binding: 9, resource: hist[1] }, { binding: 10, resource: this.tex[10] }, { binding: 11, resource: this.lin }, { binding: 12, resource: this.rep }, { binding: 13, resource: this.tex[13] }] });
    pass(this.pScene, S.v, group(this.u.scene, this.tex[7], Sp.v));
    const C = this.slot('c' + i, cw, ch), Cp = this.slots['c' + r] ?? this.slot('c' + r, cw, ch);
    pass(this.pCloud, C.v, group(this.u.cloud, S.v[1], Cp.v));
    pass(this.pDisp, [this.ctx.getCurrentTexture().createView()], D.createBindGroup({ layout: this.dispL, entries: [
      { binding: 0, resource: { buffer: this.u.disp } }, { binding: 1, resource: S.v[0] }, { binding: 2, resource: C.v[0] }, { binding: 3, resource: this.lin }] }));
    D.queue.submit([e.finish()]);
    const t = performance.now(); this.pending++;
    D.queue.onSubmittedWorkDone().then(() => { this.pending--; this.ms = performance.now() - t; });
  }
}

class WebGL2 {
  kind = 'WebGL2'; slots = {}; pending = 0; ms = 0; lost = false;

  async init(canvas) {
    const g = this.g = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!g) throw new Error('Este navegador no ofrece WebGPU ni WebGL2.');
    if (!g.getExtension('EXT_color_buffer_float') && !g.getExtension('EXT_color_buffer_half_float')) throw new Error('La GPU no admite texturas de coma flotante.');
    canvas.addEventListener('webglcontextlost', () => { this.lost = true; });
    this.canvas = canvas; this.maxTex = g.getParameter(g.MAX_TEXTURE_SIZE);
    g.bindVertexArray(g.createVertexArray());
    const par = g.getExtension('KHR_parallel_shader_compile');
    const prog = async (n) => {
      const [vs, fs] = await Promise.all([shader(n + '.vert'), shader(n + '.frag')]), p = g.createProgram(), sh = [];
      for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); g.attachShader(p, o); sh.push(o); }
      g.linkProgram(p);
      while (par && !g.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 30));
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(n + ': ' + g.getProgramInfoLog(p) + sh.map((o) => g.getShaderInfoLog(o)).join(''));
      g.useProgram(p); g.uniformBlockBinding(p, 0, 0);
      const binds = [];
      for (let b = 1; b < 14; b++) { const l = g.getUniformLocation(p, `_group_0_binding_${b}_fs`); if (l) { g.uniform1i(l, b); binds.push(b); } }
      return { p, binds };
    };
    [this.pScene, this.pCloud, this.pDisp] = await Promise.all(['scene', 'clouds', 'display'].map(prog));
    this.u = g.createBuffer();
    return this;
  }

  upload(data) {
    const g = this.g;
    this.tex = {};
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    const F = { r16float: [g.R16F, g.RED, g.HALF_FLOAT], r16uint: [g.R16UI, g.RED_INTEGER, g.UNSIGNED_SHORT], rgba8unorm: [g.RGBA8, g.RGBA, g.UNSIGNED_BYTE], r8unorm: [g.R8, g.RED, g.UNSIGNED_BYTE], rg8unorm: [g.RG8, g.RG, g.UNSIGNED_BYTE], srgb: [g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE] };
    for (const l of layers(data)) {
      const T = l.vol ? g.TEXTURE_3D : l.layers ? g.TEXTURE_2D_ARRAY : g.TEXTURE_2D, [i, f, t] = F[l.fmt], tex = g.createTexture();
      g.activeTexture(g.TEXTURE0); g.bindTexture(T, tex);
      const mips = l.fmt === 'srgb' ? Math.log2(l.n) + 1 : l.layers ? l.layers[0].length : 1;
      if (T === g.TEXTURE_2D) g.texStorage2D(T, mips, i, l.n, l.n); else g.texStorage3D(T, mips, i, l.n, l.n, l.vol ? l.n : 2);
      if (l.images) { l.images.forEach((im, k) => g.texSubImage2D(T, 0, (k & 1) * im.width, (k >> 1) * im.width, f, t, im)); g.generateMipmap(T); }
      else if (l.layers) l.layers.forEach((lv, z) => lv.forEach((a, m) => g.texSubImage3D(T, m, 0, 0, z, l.n >> m, l.n >> m, 1, f, t, a)));
      else if (l.vol) g.texSubImage3D(T, 0, 0, 0, 0, l.n, l.n, l.n, f, t, l.data);
      else g.texSubImage2D(T, 0, 0, 0, l.n, l.n, f, t, l.data);
      const ui = l.fmt === 'r16uint', w = l.vol ? g.REPEAT : g.CLAMP_TO_EDGE;
      g.texParameteri(T, g.TEXTURE_MIN_FILTER, ui ? g.NEAREST_MIPMAP_NEAREST : mips > 1 ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
      g.texParameteri(T, g.TEXTURE_MAG_FILTER, ui ? g.NEAREST : g.LINEAR);
      for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(T, k, w);
      this.tex[l.b] = [T, tex];
    }
  }

  slot(name, w, h) {
    const g = this.g; let s = this.slots[name];
    if (s && s.w === w && s.h === h) return s;
    if (s) { s.v.forEach((v) => g.deleteTexture(v[1])); g.deleteFramebuffer(s.fb); }
    s = { w, h, fb: g.createFramebuffer() };
    g.bindFramebuffer(g.FRAMEBUFFER, s.fb);
    g.activeTexture(g.TEXTURE0);
    s.v = [g.RGBA16F, g.R16F].map((f, k) => {
      const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, f, w, h);
      for (const p of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, p, g.LINEAR);
      for (const p of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, p, g.CLAMP_TO_EDGE);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + k, g.TEXTURE_2D, t, 0);
      return [g.TEXTURE_2D, t];
    });
    g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
    return (this.slots[name] = s);
  }

  frame({ u, uc, ud, i, w, h, cw, ch }) {
    const g = this.g, r = 1 - i;
    const S = this.slot('s' + i, w, h), Sp = this.slots['s' + r] ?? this.slot('s' + r, w, h);
    const C = this.slot('c' + i, cw, ch), Cp = this.slots['c' + r] ?? this.slot('c' + r, cw, ch);
    const pass = (p, fb, vw, vh, ubo, over) => {
      g.bindFramebuffer(g.FRAMEBUFFER, fb); g.viewport(0, 0, vw, vh); g.useProgram(p.p);
      g.bindBufferBase(g.UNIFORM_BUFFER, 0, this.u); g.bufferData(g.UNIFORM_BUFFER, ubo, g.DYNAMIC_DRAW);
      for (const b of p.binds) { const [T, t] = over[b] ?? this.tex[b]; g.activeTexture(g.TEXTURE0 + b); g.bindTexture(T, t); }
      g.drawArrays(g.TRIANGLES, 0, 3);
    };
    pass(this.pScene, S.fb, w, h, u, { 8: Sp.v[0], 9: Sp.v[1] });
    pass(this.pCloud, C.fb, cw, ch, uc, { 7: S.v[1], 8: Cp.v[0], 9: Cp.v[1] });
    ud[2] = 1;
    pass(this.pDisp, null, this.canvas.width, this.canvas.height, ud, { 1: S.v[0], 2: C.v[0] });
    const f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); g.flush(); this.pending++;
    const poll = () => {
      const s = g.clientWaitSync(f, 0, 0);
      if (s === g.TIMEOUT_EXPIRED) return setTimeout(poll, 2);
      g.deleteSync(f); this.pending--; this.ms = performance.now() - t;
    };
    setTimeout(poll, 1);
  }
}
