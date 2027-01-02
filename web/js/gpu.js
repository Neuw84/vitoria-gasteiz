// Dos implementaciones del mismo renderizador: WebGPU (WGSL) y WebGL2 (GLSL traducido con naga).
import { toHalf } from './data.js';

const shader = async (n) => {
  const r = await fetch(new URL(`../shaders/${n}`, import.meta.url));
  if (!r.ok) throw new Error('Shader no encontrado: ' + n);
  return r.text();
};
export const UNIFORMS = 72;

export async function createRenderer(canvas, force) {
  let cause = navigator.gpu ? '' : 'WebGPU: no disponible';
  if (force !== 'webgl2' && navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) return await new WebGPU().init(canvas, adapter);
      cause = 'WebGPU: sin adaptador';
    } catch (e) { cause = 'WebGPU: ' + e.message.split('\n')[0]; console.warn('WebGPU ha fallado, se usa WebGL2:', e); }
  }
  try { return await new WebGL2().init(canvas); }
  catch (e) { throw new Error(cause ? `${e.message} (${cause})` : e.message); }
}

/** Lista declarativa de texturas estáticas, común a ambos backends (binding → contenido). */
function layers(d) {
  return [
    { b: 1, fmt: 'r16uint', n: 2048, layers: [[d.cityDtm], [d.regDtm]] },
    { b: 2, fmt: 'r16uint', n: 2048, layers: [d.cityMax, d.regMax] },
    { b: 3, fmt: 'rgba8unorm', n: 4096, data: d.obj },
    { b: 4, fmt: 'r8unorm', n: d.sdfN, data: d.sdf },
    { b: 5, fmt: 'rg8unorm', n: 2048, data: d.cov },
    { b: 6, fmt: 'srgb', n: d.cityN, images: d.city },
    { b: 7, fmt: 'srgb', n: d.regN, images: d.reg },
    { b: 13, fmt: 'r16float', n: d.roofN, get data() { return toHalf(d.roofFull, d.meta.qz); } },
    { b: 16, fmt: 'r8unorm', n: 1280, data: d.mask },
    { b: 18, fmt: 'rgba8unorm', n: 256, data: new Uint8Array(256 * 256 * 4) },   // copas de los árboles 3D (ver trees.js)
    { b: 10, fmt: 'rg8unorm', n: d.noiseN, data: d.noise, vol: true },
  ];
}
const GEO = ['rgba8unorm-srgb', 'rgba32float'], MAX_TILES = 512, SHADOW_N = 512, ONE = [1, 1, 1, 0];   // SHADOW_N: como en common.wgsl   // G-buffer de la malla: foto | normal y distancia
const BPP = { r16uint: 2, r16float: 2, rgba8unorm: 4, r8unorm: 1, rg8unorm: 2 };

class WebGPU {
  kind = 'WebGPU'; slots = {}; pending = 0; ms = 0; lost = false;

  async init(canvas, adapter) {
    const D = this.dev = await adapter.requestDevice();
    D.lost.then((i) => { this.lost = i.reason !== 'destroyed'; });
    D.addEventListener('uncapturederror', (e) => console.error(e.error.message));
    this.canvas = canvas;
    const fmt = navigator.gpu.getPreferredCanvasFormat();
    const [common, scene, clouds, display, blit, mesh, shadow] = await Promise.all(['common', 'scene', 'clouds', 'display', 'blit', 'mesh', 'shadow'].map((n) => shader(n + '.wgsl')));
    const F = GPUShaderStage.FRAGMENT;
    const tex = (binding, sampleType = 'float', viewDimension = '2d') => ({ binding, visibility: F, texture: { sampleType, viewDimension } });
    this.sceneL = D.createBindGroupLayout({ entries: [
      { binding: 0, visibility: F, buffer: {} }, tex(1, 'uint', '2d-array'), tex(2, 'uint', '2d-array'),
      ...[3, 4, 5, 6, 7, 8, 9].map((b) => tex(b)), tex(10, 'float', '3d'), { binding: 11, visibility: F, sampler: {} }, { binding: 12, visibility: F, sampler: {} }, tex(13), tex(14), tex(15, 'unfilterable-float'), tex(16), tex(17), tex(18)] });
    this.dispL = D.createBindGroupLayout({ entries: [{ binding: 0, visibility: F, buffer: {} }, tex(1), tex(2), { binding: 3, visibility: F, sampler: {} }] });
    const pipe = (code, layout, targets) => {
      const module = D.createShaderModule({ code });
      return D.createRenderPipelineAsync({
        layout: layout === 'auto' ? layout : D.createPipelineLayout({ bindGroupLayouts: [layout] }),
        vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: targets.map((format) => ({ format })) },
      });
    };
    const mrt = ['rgba16float', 'r16float'];
    [this.pScene, this.pCloud, this.pShadow, this.pDisp, this.pBlit] = await Promise.all([
      pipe(common + scene, this.sceneL, mrt), pipe(common + clouds, this.sceneL, mrt), pipe(common + shadow, this.sceneL, mrt), pipe(display, this.dispL, [fmt]), pipe(blit, 'auto', ['rgba8unorm-srgb'])]);
    const M = D.createShaderModule({ code: common + mesh }), V = GPUShaderStage.VERTEX;
    this.meshL = [
      D.createBindGroupLayout({ entries: [{ binding: 0, visibility: V | F, buffer: {} }, { binding: 20, visibility: V | F, buffer: { hasDynamicOffset: true, minBindingSize: 32 } },
        tex(18), tex(21), { binding: 22, visibility: F, sampler: {} }] })];
    this.pMesh = await D.createRenderPipelineAsync({
      layout: D.createPipelineLayout({ bindGroupLayouts: this.meshL }),
      vertex: { module: M, entryPoint: 'vsMesh', buffers: [{ arrayStride: 20, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'unorm16x2' }, { shaderLocation: 2, offset: 16, format: 'snorm8x4' }] }] },
      fragment: { module: M, entryPoint: 'fsMesh', targets: GEO.map((format) => ({ format })) },
      depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' },
    });
    this.aniso = D.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
    this.lin = D.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    this.rep = D.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
    const ubo = (n) => D.createBuffer({ size: n * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.u = { scene: ubo(UNIFORMS), cloud: ubo(UNIFORMS), disp: ubo(8), tiles: ubo(MAX_TILES * 64) };
    // al final: un lienzo con contexto WebGPU ya no admite WebGL2, y el respaldo lo necesita libre
    this.ctx = canvas.getContext('webgpu');
    this.ctx.configure({ device: D, format: fmt, alphaMode: 'opaque' });
    return this;
  }

  /** Sube las capas de una en una; cada imagen se decodifica, se copia y se libera antes de la siguiente. */
  async upload(data) {
    this.tex = {}; this.raw = {};
    for (const l of layers(data)) await this.put(l);
  }
  /** Cambia la ortofoto de la ciudad por otra de lado `n`. */
  async setCity(n, get) {
    const old = this.raw[6]; await this.put({ b: 6, fmt: 'srgb', n, images: [get] });
    await this.dev.queue.onSubmittedWorkDone(); old.destroy();
  }

  async put(l) {
    const D = this.dev, U = GPUTextureUsage;
    const srgb = l.fmt === 'srgb', mips = srgb ? Math.log2(l.n) + 1 : l.layers ? l.layers[0].length : 1;
    const t = D.createTexture({
      size: [l.n, l.n, l.vol ? l.n : l.layers ? l.layers.length : 1], dimension: l.vol ? '3d' : '2d', mipLevelCount: mips,
      format: srgb ? 'rgba8unorm-srgb' : l.fmt, usage: U.TEXTURE_BINDING | U.COPY_DST | (srgb ? U.RENDER_ATTACHMENT : 0) });
    if (srgb) {
      for (const [i, get] of l.images.entries()) {
        const im = await get();
        D.queue.copyExternalImageToTexture({ source: im }, { texture: t, origin: [(i & 1) * im.width, (i >> 1) * im.width] }, [im.width, im.height]);
        await D.queue.onSubmittedWorkDone(); im.close();
      }
      this.mips(t, mips);
    } else if (l.layers) {
      l.layers.forEach((lv, z) => lv.forEach((a, m) => D.queue.writeTexture({ texture: t, mipLevel: m, origin: [0, 0, z] }, a, { bytesPerRow: (l.n >> m) * 2, rowsPerImage: l.n >> m }, [l.n >> m, l.n >> m])));
    } else D.queue.writeTexture({ texture: t }, l.data, { bytesPerRow: l.n * BPP[l.fmt], rowsPerImage: l.n }, [l.n, l.n, l.vol ? l.n : 1]);
    this.tex[l.b] = t.createView(l.layers ? { dimension: '2d-array' } : {});
    this.raw[l.b] = t;
    await D.queue.onSubmittedWorkDone();   // vacía las colas de copia
  }

  /** Sube la máscara de copas de los árboles 3D (RGBA, 256²). */
  treeMask(data) { this.dev.queue.writeTexture({ texture: this.raw[18] }, data, { bytesPerRow: 1024 }, [256, 256]); }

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

  addTile({ vert, index, img, bytes }) {
    const D = this.dev, U = GPUTextureUsage, buf = (data, usage) => {
      const b = D.createBuffer({ size: (data.byteLength + 3) & ~3, usage, mappedAtCreation: true });
      new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer ?? data)); b.unmap(); return b;
    };
    D.pushErrorScope('out-of-memory');
    const mips = Math.floor(Math.log2(Math.max(img.width, img.height))) + 1;
    const t = D.createTexture({ size: [img.width, img.height], mipLevelCount: mips, format: 'rgba8unorm-srgb', usage: U.TEXTURE_BINDING | U.COPY_DST | U.RENDER_ATTACHMENT });
    D.queue.copyExternalImageToTexture({ source: img }, { texture: t }, [img.width, img.height]); this.mips(t, mips);
    const v = buf(vert, GPUBufferUsage.VERTEX), i = buf(index, GPUBufferUsage.INDEX);
    D.popErrorScope().then((e) => { if (e) this.onFull?.(); });
    return { bytes, t, v, i, n: index.length, f: index.BYTES_PER_ELEMENT === 4 ? 'uint32' : 'uint16',
      g: D.createBindGroup({ layout: this.meshL[0], entries: [{ binding: 0, resource: { buffer: this.u.scene } }, { binding: 20, resource: { buffer: this.u.tiles, size: 32 } }, { binding: 18, resource: this.tex[18] },
        { binding: 21, resource: t.createView() }, { binding: 22, resource: this.aniso }] }) };
  }
  freeTile(k) { this.dev.queue.onSubmittedWorkDone().then(() => { k.t.destroy(); k.v.destroy(); k.i.destroy(); }); }

  /** Rasteriza las teselas elegidas; `tiles` = [{ tile, o: origen respecto a la cámara }]. */
  geometry(e, tiles, w, h) {
    let s = this.geo;
    if (s?.w !== w || s?.h !== h) {
      s?.t.forEach((t) => t.destroy());
      const t = [...GEO, 'depth32float'].map((format, i) => this.dev.createTexture({ size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | (i < 2 ? GPUTextureUsage.TEXTURE_BINDING : 0) }));
      s = this.geo = { w, h, t, v: t.map((x) => x.createView()) };
    }
    const U = new Float32Array(Math.max(tiles.length, 1) * 64); tiles.forEach((k, i) => U.set([...k.o, k.kind, ...(k.s ?? ONE)], i * 64));
    this.dev.queue.writeBuffer(this.u.tiles, 0, U);
    const p = e.beginRenderPass({ colorAttachments: [0, 1].map((i) => ({ view: s.v[i], loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] })),
      depthStencilAttachment: { view: s.v[2], depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 } });
    p.setPipeline(this.pMesh);
    tiles.forEach(({ tile: k }, i) => { p.setBindGroup(0, k.g, [i * 256]); p.setVertexBuffer(0, k.v); p.setIndexBuffer(k.i, k.f); p.drawIndexed(k.n); });
    p.end();
    return s.v;
  }

  slot(name, w, h) {
    let s = this.slots[name];
    if (s && s.w === w && s.h === h) return s;
    s?.t.forEach((t) => t.destroy());
    const t = ['rgba16float', 'r16float'].map((format) => this.dev.createTexture({ size: [w, h], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT }));
    return (this.slots[name] = { w, h, t, v: t.map((x) => x.createView()) });
  }

  /** i = índice de escritura (0/1); se lee del contrario. */
  frame({ u, uc, ud, i, w, h, cw, ch, tiles, shadow }) {
    const D = this.dev, r = 1 - i;
    D.queue.writeBuffer(this.u.scene, 0, u); D.queue.writeBuffer(this.u.cloud, 0, uc); D.queue.writeBuffer(this.u.disp, 0, ud);
    const S = this.slot('s' + i, w, h), Sp = this.slots['s' + r] ?? this.slot('s' + r, w, h);
    const e = D.createCommandEncoder(), G = this.geometry(e, tiles.slice(0, MAX_TILES), w, h);
    const pass = (pipeline, views, group) => {
      const p = e.beginRenderPass({ colorAttachments: views.map((view) => ({ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] })) });
      p.setPipeline(pipeline); p.setBindGroup(0, group); p.draw(3); p.end();
    };
    const Sh = this.slot('sh', SHADOW_N, SHADOW_N);   // sombra de nubes: solo se rehace cuando `shadow`
    const group = (ubo, t7, hist, t17 = Sh.v[0]) => D.createBindGroup({ layout: this.sceneL, entries: [
      { binding: 0, resource: { buffer: ubo } }, ...[1, 2, 3, 4, 5, 6].map((b) => ({ binding: b, resource: this.tex[b] })), { binding: 7, resource: t7 },
      { binding: 8, resource: hist[0] }, { binding: 9, resource: hist[1] }, { binding: 10, resource: this.tex[10] }, { binding: 11, resource: this.lin }, { binding: 12, resource: this.rep }, { binding: 13, resource: this.tex[13] },
      { binding: 14, resource: G[0] }, { binding: 15, resource: G[1] }, { binding: 16, resource: this.tex[16] }, { binding: 17, resource: t17 }, { binding: 18, resource: this.tex[18] }] });
    if (shadow) pass(this.pShadow, Sh.v, group(this.u.scene, this.tex[7], Sp.v, this.tex[16]));   // no puede leerse a sí mismo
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
    if (!g) throw new Error('No se ha podido abrir WebGL2.');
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
      g.useProgram(p);
      for (let k = 0; k < g.getProgramParameter(p, g.ACTIVE_UNIFORM_BLOCKS); k++) g.uniformBlockBinding(p, k, g.getActiveUniformBlockName(p, k).startsWith('Tile') ? 1 : 0);
      const binds = [];
      for (let b = 1; b < 24; b++) { const l = g.getUniformLocation(p, `_group_0_binding_${b}_fs`); if (l) { g.uniform1i(l, binds.length); binds.push(b); } }
      return { p, binds };
    };
    [this.pScene, this.pCloud, this.pDisp, this.pMesh, this.pShadow] = await Promise.all(['scene', 'clouds', 'display', 'mesh', 'shadow'].map(prog));
    this.u = g.createBuffer(); this.ut = g.createBuffer(); this.vao = g.getParameter(g.VERTEX_ARRAY_BINDING);
    this.noMesh = !g.getExtension('EXT_color_buffer_float');   // la distancia necesita 32 bits
    this.aniso = g.getExtension('EXT_texture_filter_anisotropic');
    return this;
  }

  /** Sube las capas de una en una; cada imagen se decodifica, se copia y se libera antes de la siguiente. */
  async upload(data) {
    const g = this.g;
    this.tex = {};
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    for (const l of layers(data)) await this.put(l);
  }
  treeMask(data) { const g = this.g; g.activeTexture(g.TEXTURE0); g.bindTexture(...this.tex[18]); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 256, 256, g.RGBA, g.UNSIGNED_BYTE, data); }
  async setCity(n, get) { const old = this.tex[6]; await this.put({ b: 6, fmt: 'srgb', n, images: [get] }); this.g.deleteTexture(old[1]); }

  async put(l) {
    const g = this.g;
    const F = { r16float: [g.R16F, g.RED, g.HALF_FLOAT], r16uint: [g.R16UI, g.RED_INTEGER, g.UNSIGNED_SHORT], rgba8unorm: [g.RGBA8, g.RGBA, g.UNSIGNED_BYTE], r8unorm: [g.R8, g.RED, g.UNSIGNED_BYTE], rg8unorm: [g.RG8, g.RG, g.UNSIGNED_BYTE], srgb: [g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE] };
    const T = l.vol ? g.TEXTURE_3D : l.layers ? g.TEXTURE_2D_ARRAY : g.TEXTURE_2D, [i, f, t] = F[l.fmt], tex = g.createTexture();
    g.activeTexture(g.TEXTURE0); g.bindTexture(T, tex);
    const mips = l.fmt === 'srgb' ? Math.log2(l.n) + 1 : l.layers ? l.layers[0].length : 1;
    if (T === g.TEXTURE_2D) g.texStorage2D(T, mips, i, l.n, l.n); else g.texStorage3D(T, mips, i, l.n, l.n, l.vol ? l.n : 2);
    if (l.images) {
      for (const [k, get] of l.images.entries()) {
        const im = await get(); g.activeTexture(g.TEXTURE0); g.bindTexture(T, tex);
        g.texSubImage2D(T, 0, (k & 1) * im.width, (k >> 1) * im.width, f, t, im); im.close();
      }
      g.generateMipmap(T);
    }
    else if (l.layers) l.layers.forEach((lv, z) => lv.forEach((a, m) => g.texSubImage3D(T, m, 0, 0, z, l.n >> m, l.n >> m, 1, f, t, a)));
    else if (l.vol) g.texSubImage3D(T, 0, 0, 0, 0, l.n, l.n, l.n, f, t, l.data);
    else g.texSubImage2D(T, 0, 0, 0, l.n, l.n, f, t, l.data);
    const ui = l.fmt === 'r16uint', w = l.vol ? g.REPEAT : g.CLAMP_TO_EDGE;
    g.texParameteri(T, g.TEXTURE_MIN_FILTER, ui ? g.NEAREST_MIPMAP_NEAREST : mips > 1 ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
    g.texParameteri(T, g.TEXTURE_MAG_FILTER, ui ? g.NEAREST : g.LINEAR);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(T, k, w);
    this.tex[l.b] = [T, tex]; g.flush(); await new Promise((r) => setTimeout(r, 0));
  }

  addTile({ vert, index, img, bytes }) {
    const g = this.g, a = g.createVertexArray(), v = g.createBuffer(), i = g.createBuffer(), t = g.createTexture();
    g.bindVertexArray(a);
    g.bindBuffer(g.ARRAY_BUFFER, v); g.bufferData(g.ARRAY_BUFFER, vert, g.STATIC_DRAW);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, i); g.bufferData(g.ELEMENT_ARRAY_BUFFER, index, g.STATIC_DRAW);
    [[3, g.FLOAT, 0], [2, g.UNSIGNED_SHORT, 12], [4, g.BYTE, 16]].forEach(([n, T, o], k) => { g.enableVertexAttribArray(k); g.vertexAttribPointer(k, n, T, k > 0, 20, o); });
    g.bindVertexArray(this.vao);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t);
    g.texStorage2D(g.TEXTURE_2D, Math.floor(Math.log2(Math.max(img.width, img.height))) + 1, g.SRGB8_ALPHA8, img.width, img.height);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, img); g.generateMipmap(g.TEXTURE_2D);
    for (const [k, x] of [[g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, x);
    for (let e; (e = g.getError()) && e !== g.CONTEXT_LOST_WEBGL;) if (e === g.OUT_OF_MEMORY) this.onFull?.();
    if (this.aniso) g.texParameterf(g.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return { bytes, a, v, i, t, n: index.length, f: index.BYTES_PER_ELEMENT === 4 ? g.UNSIGNED_INT : g.UNSIGNED_SHORT };
  }
  freeTile(k) { const g = this.g; g.deleteVertexArray(k.a); g.deleteBuffer(k.v); g.deleteBuffer(k.i); g.deleteTexture(k.t); }

  geometry(tiles, u, w, h) {
    const g = this.g; let s = this.geo;
    if (this.noMesh) { w = h = 1; tiles = []; }
    if (s?.w !== w || s?.h !== h) {
      if (s) { s.v.forEach((v) => g.deleteTexture(v[1])); g.deleteRenderbuffer(s.z); g.deleteFramebuffer(s.fb); }
      s = this.geo = { w, h, fb: g.createFramebuffer(), z: g.createRenderbuffer() };
      g.bindFramebuffer(g.FRAMEBUFFER, s.fb); g.activeTexture(g.TEXTURE0);
      s.v = [g.SRGB8_ALPHA8, this.noMesh ? g.RGBA8 : g.RGBA32F].map((f, k) => {
        const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, f, w, h);
        for (const p of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, p, g.NEAREST);
        g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + k, g.TEXTURE_2D, t, 0);
        return [g.TEXTURE_2D, t];
      });
      g.bindRenderbuffer(g.RENDERBUFFER, s.z); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT32F, w, h);
      g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, s.z);
      g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
    }
    g.bindFramebuffer(g.FRAMEBUFFER, s.fb); g.viewport(0, 0, w, h);
    g.clearBufferfv(g.COLOR, 0, [0, 0, 0, 0]); g.clearBufferfv(g.COLOR, 1, [0, 0, 0, 0]); g.clearBufferfv(g.DEPTH, 0, [0]);
    if (!tiles.length) return s.v;
    const p = this.pMesh, A = this.step ??= Math.max(256, g.getParameter(g.UNIFORM_BUFFER_OFFSET_ALIGNMENT)), U = new Float32Array(tiles.length * A / 4);
    tiles.forEach((k, i) => U.set([...k.o, -k.kind, ...(k.s ?? ONE)], i * A / 4));
    g.useProgram(p.p); g.enable(g.DEPTH_TEST); g.depthFunc(g.GREATER);
    g.bindBufferBase(g.UNIFORM_BUFFER, 0, this.u); g.bufferData(g.UNIFORM_BUFFER, u, g.DYNAMIC_DRAW);
    g.bindBuffer(g.UNIFORM_BUFFER, this.ut); g.bufferData(g.UNIFORM_BUFFER, U, g.DYNAMIC_DRAW);
    g.activeTexture(g.TEXTURE0 + p.binds.indexOf(18)); g.bindTexture(...this.tex[18]);
    g.activeTexture(g.TEXTURE0 + p.binds.indexOf(21));
    tiles.forEach(({ tile: k }, i) => { g.bindBufferRange(g.UNIFORM_BUFFER, 1, this.ut, i * A, 32); g.bindTexture(g.TEXTURE_2D, k.t); g.bindVertexArray(k.a); g.drawElements(g.TRIANGLES, k.n, k.f, 0); });
    g.disable(g.DEPTH_TEST); g.bindVertexArray(this.vao);
    return s.v;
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

  frame({ u, uc, ud, i, w, h, cw, ch, tiles, shadow }) {
    const g = this.g, r = 1 - i, Sh = this.slot('sh', SHADOW_N, SHADOW_N);
    const S = this.slot('s' + i, w, h), Sp = this.slots['s' + r] ?? this.slot('s' + r, w, h);
    const C = this.slot('c' + i, cw, ch), Cp = this.slots['c' + r] ?? this.slot('c' + r, cw, ch);
    const pass = (p, fb, vw, vh, ubo, over) => {
      g.bindFramebuffer(g.FRAMEBUFFER, fb); g.viewport(0, 0, vw, vh); g.useProgram(p.p);
      g.bindBufferBase(g.UNIFORM_BUFFER, 0, this.u); g.bufferData(g.UNIFORM_BUFFER, ubo, g.DYNAMIC_DRAW);
      p.binds.forEach((b, k) => { const [T, t] = over[b] ?? this.tex[b]; g.activeTexture(g.TEXTURE0 + k); g.bindTexture(T, t); });
      g.drawArrays(g.TRIANGLES, 0, 3);
    };
    const G = this.geometry(tiles, u, w, h);
    if (shadow) pass(this.pShadow, Sh.fb, SHADOW_N, SHADOW_N, u, {});
    pass(this.pScene, S.fb, w, h, u, { 8: Sp.v[0], 9: Sp.v[1], 14: G[0], 15: G[1], 17: Sh.v[0] });
    pass(this.pCloud, C.fb, cw, ch, uc, { 7: S.v[1], 8: Cp.v[0], 9: Cp.v[1], 17: Sh.v[0] });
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
