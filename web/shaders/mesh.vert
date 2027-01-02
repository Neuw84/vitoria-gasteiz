#version 300 es

precision highp float;
precision highp int;

struct Uniforms {
    vec4 cam;
    vec4 rx;
    vec4 uy;
    vec4 fw;
    vec4 pcam;
    vec4 prx;
    vec4 puy;
    vec4 pfw;
    vec4 sun;
    vec4 sunc;
    vec4 amb;
    vec4 res;
    vec4 sol;
    vec4 sol2_;
    vec4 cl;
    vec4 cl2_;
    vec4 cl3_;
    vec4 tr;
};
struct VOut {
    vec4 pos;
};
struct Hit {
    float t;
    float a;
    bool ok;
};
struct Tile {
    vec4 o;
    vec4 s;
};
struct MOut {
    vec4 pos;
    vec3 d;
    vec2 uv;
    vec4 n;
};
struct GOut {
    vec4 alb;
    vec4 geo;
};
const vec2 REG_MIN = vec2(-20096.0, -22864.0);

layout(std140) uniform Uniforms_block_0Vertex { Uniforms _group_0_binding_0_vs; };

layout(std140) uniform Tile_block_1Vertex { Tile _group_0_binding_20_vs; };

layout(location = 0) in vec3 _p2vs_location0;
layout(location = 1) in vec2 _p2vs_location1;
layout(location = 2) in vec4 _p2vs_location2;
smooth out vec3 _vs2fs_location0;
smooth out vec2 _vs2fs_location1;
smooth out vec4 _vs2fs_location2;

bool inCity(vec2 p_1) {
    return (max(abs(p_1.x), abs(p_1.y)) < 4096.0);
}

float treeMix(vec2 p_4) {
    float _e4 = _group_0_binding_0_vs.tr.w;
    float _e10 = _group_0_binding_0_vs.tr.w;
    float _e15 = _group_0_binding_0_vs.cam.x;
    float _e20 = _group_0_binding_0_vs.cam.y;
    float _e24 = _group_0_binding_0_vs.tr.z;
    float _e30 = _group_0_binding_0_vs.cam.z;
    return (1.0 - smoothstep((_e4 * 0.7), _e10, length(vec3((p_4.x - _e15), (_e20 - _e24), (p_4.y - _e30)))));
}

vec2 hash2_(vec2 p_11) {
    vec3 q_1 = vec3(0.0);
    q_1 = fract((vec3(p_11.xyx) * vec3(0.1031, 0.103, 0.0973)));
    vec3 _e10 = q_1;
    vec3 _e11 = q_1;
    vec3 _e12 = q_1;
    q_1 = (_e10 + vec3(dot(_e11, (_e12.yzx + vec3(33.33)))));
    vec3 _e20 = q_1;
    vec3 _e22 = q_1;
    vec3 _e25 = q_1;
    return fract(((_e20.xx + _e22.yz) * _e25.zy));
}

vec2 rnd(vec2 px, float k_1) {
    vec2 _e6 = hash2_((px + vec2((k_1 * 61.7))));
    float _e10 = _group_0_binding_0_vs.uy.w;
    return fract((_e6 + fract(((_e10 + 1.0) * vec2(0.7548777, 0.5698403)))));
}

vec3 basis(vec3 n_1, vec3 d_1) {
    float s_1 = ((n_1.z < 0.0) ? -1.0 : 1.0);
    float a_2 = (-1.0 / (s_1 + n_1.z));
    float b_2 = ((n_1.x * n_1.y) * a_2);
    return (((d_1.x * vec3((1.0 + (((s_1 * n_1.x) * n_1.x) * a_2)), (s_1 * b_2), (-(s_1) * n_1.x))) + (d_1.y * vec3(b_2, (s_1 + ((n_1.y * n_1.y) * a_2)), -(n_1.y)))) + (d_1.z * n_1));
}

float vnoise(vec2 p_12) {
    vec2 i_3 = floor(p_12);
    vec2 f = fract(p_12);
    vec2 w = ((f * f) * (vec2(3.0) - (2.0 * f)));
    vec2 _e10 = hash2_(i_3);
    vec2 _e16 = hash2_((i_3 + vec2(1.0, 0.0)));
    vec2 _e24 = hash2_((i_3 + vec2(0.0, 1.0)));
    vec2 _e30 = hash2_((i_3 + vec2(1.0, 1.0)));
    return mix(mix(_e10.x, _e16.x, w.x), mix(_e24.x, _e30.x, w.x), w.y);
}

vec3 sky(vec3 d_2) {
    vec3 L = vec3(0.0);
    vec3 br = vec3(5.8e-6, 1.35e-5, 3.31e-5);
    float _e12 = _group_0_binding_0_vs.sunc.w;
    vec3 bm = (vec3(4e-6, 4.1999997e-6, 4.4000003e-6) * _e12);
    float y = max(d_2.y, 0.0);
    float am = (1.0 / (y + (0.15 * pow((93.885 - degrees(acos(y))), -1.253))));
    vec3 fex = exp((-(((br * 8400.0) + (bm * 1250.0))) * am));
    vec4 _e38 = _group_0_binding_0_vs.sun;
    float mu = dot(d_2, _e38.xyz);
    float pr = (0.0596831 * (1.0 + (mu * mu)));
    float pm = (0.0286479 / pow((1.64 - (1.6 * mu)), 1.5));
    float _e57 = _group_0_binding_0_vs.sun.y;
    float sy = max(_e57, 0.0);
    vec4 _e62 = _group_0_binding_0_vs.sunc;
    vec3 trans = mix(_e62.xyz, vec3(1.0), (0.35 + (0.4 * sy)));
    float _e86 = _group_0_binding_0_vs.sun.w;
    L = (((((trans * ((br * pr) + (bm * pm))) / (br + bm)) * (vec3(1.0) - fex)) * 17.0) * _e86);
    vec3 _e89 = L;
    float _e101 = _group_0_binding_0_vs.sun.w;
    float _e106 = _group_0_binding_0_vs.sun.y;
    L = (_e89 + (((vec3(0.0385, 0.066, 0.11) * (vec3(1.0) - fex)) * _e101) * smoothstep(-0.12, 0.25, _e106)));
    float n_2 = _group_0_binding_0_vs.fw.w;
    vec3 _e116 = L;
    L = (_e116 + (n_2 * (vec3(0.006, 0.01, 0.024) + (vec3(0.02, 0.013, 0.008) * exp((-(y) * 9.0))))));
    vec3 _e133 = L;
    return _e133;
}

vec3 skyUnder(vec3 d_3) {
    float _e4 = _group_0_binding_0_vs.cl.x;
    float _e13 = _group_0_binding_0_vs.cl.y;
    float _e19 = _group_0_binding_0_vs.cl.y;
    float _e23 = _group_0_binding_0_vs.cl.z;
    float _e28 = _group_0_binding_0_vs.cam.y;
    float k_2 = ((0.92 * smoothstep(0.7, 1.0, _e4)) * (1.0 - smoothstep((_e13 - 200.0), (_e19 + _e23), _e28)));
    vec3 _e33 = sky(d_3);
    vec4 _e36 = _group_0_binding_0_vs.cl3_;
    return mix(_e33, (_e36.xyz * 0.6), k_2);
}

vec3 skyView(vec3 d_4) {
    vec3 c_1 = vec3(0.0);
    bool local_14 = false;
    vec3 _e1 = skyUnder(d_4);
    c_1 = _e1;
    vec4 _e5 = _group_0_binding_0_vs.sun;
    float mu_1 = dot(d_4, _e5.xyz);
    vec3 _e8 = c_1;
    vec4 _e11 = _group_0_binding_0_vs.sunc;
    float _e16 = _group_0_binding_0_vs.sun.w;
    c_1 = (_e8 + ((_e11.xyz * _e16) * ((smoothstep(0.99995, 0.99998, mu_1) * 60.0) + (0.5 * pow(max(mu_1, 0.0), 900.0)))));
    float _e35 = _group_0_binding_0_vs.fw.w;
    if ((_e35 > 0.3)) {
        local_14 = (d_4.y > 0.0);
    } else {
        local_14 = false;
    }
    bool _e44 = local_14;
    if (_e44) {
        vec2 g = ((d_4.xz / vec2((d_4.y + 0.35))) * 190.0);
        vec2 _e54 = hash2_(floor(g));
        float s_2 = length(((fract(g) - vec2(0.3)) - (0.4 * _e54)));
        vec3 _e63 = c_1;
        float _e79 = _group_0_binding_0_vs.fw.w;
        c_1 = (_e63 + ((((vec3(0.55, 0.6, 0.7) * step(0.985, _e54.x)) * smoothstep(0.2, 0.0, s_2)) * (_e79 - 0.3)) * smoothstep(0.0, 0.25, d_4.y)));
    }
    vec3 _e89 = c_1;
    return _e89;
}

float remap(float v_1, float a_1, float b_1) {
    return clamp(((v_1 - a_1) / (b_1 - a_1)), 0.0, 1.0);
}

vec3 shadowBox() {
    vec4 _e2 = _group_0_binding_0_vs.sun;
    float _e7 = _group_0_binding_0_vs.sun.y;
    vec2 k_3 = (_e2.xz / vec2(max(_e7, 0.01)));
    float _e18 = _group_0_binding_0_vs.cl.y;
    return vec3((vec2(384.0, -2384.0) + (k_3 * (_e18 - 950.0))), min(((40960.0 + (1100.0 * max(abs(k_3.x), abs(k_3.y)))) + 400.0), 102400.0));
}

void main() {
    vec3 p = _p2vs_location0;
    vec2 uv = _p2vs_location1;
    vec4 n = _p2vs_location2;
    MOut o_1 = MOut(vec4(0.0), vec3(0.0), vec2(0.0), vec4(0.0));
    float c_2 = _group_0_binding_20_vs.s.z;
    float s_3 = _group_0_binding_20_vs.s.w;
    float _e16 = _group_0_binding_20_vs.s.x;
    float _e22 = _group_0_binding_20_vs.s.y;
    float _e28 = _group_0_binding_20_vs.s.x;
    vec3 q_2 = vec3((p.x * _e16), (p.y * _e22), (p.z * _e28));
    vec4 _e45 = _group_0_binding_20_vs.o;
    vec3 d_7 = (vec3(((c_2 * q_2.x) - (s_3 * q_2.z)), q_2.y, ((s_3 * q_2.x) + (c_2 * q_2.z))) + _e45.xyz);
    vec4 _e50 = _group_0_binding_0_vs.fw;
    float z = dot(d_7, _e50.xyz);
    vec2 _e56 = rnd(vec2(7.0), 1.0);
    vec4 _e62 = _group_0_binding_0_vs.res;
    vec2 j_1 = (((vec2(0.5) - _e56) / _e62.xy) * vec2(2.0, -2.0));
    vec4 _e71 = _group_0_binding_0_vs.rx;
    vec4 _e76 = _group_0_binding_0_vs.rx;
    vec4 _e80 = _group_0_binding_0_vs.rx;
    float x = ((dot(d_7, _e71.xyz) / dot(_e76.xyz, _e80.xyz)) + (j_1.x * z));
    vec4 _e89 = _group_0_binding_0_vs.uy;
    vec4 _e94 = _group_0_binding_0_vs.uy;
    vec4 _e98 = _group_0_binding_0_vs.uy;
    float y_1 = ((dot(d_7, _e89.xyz) / dot(_e94.xyz, _e98.xyz)) + (j_1.y * z));
    float _e109 = _group_0_binding_20_vs.o.w;
    o_1.pos = vec4(x, (y_1 * sign(_e109)), 2.0, z);
    o_1.d = d_7;
    o_1.uv = uv;
    o_1.n = vec4(((c_2 * n.x) - (s_3 * n.z)), n.y, ((s_3 * n.x) + (c_2 * n.z)), n.w);
    MOut _e130 = o_1;
    gl_Position = _e130.pos;
    _vs2fs_location0 = _e130.d;
    _vs2fs_location1 = _e130.uv;
    _vs2fs_location2 = _e130.n;
    return;
}

