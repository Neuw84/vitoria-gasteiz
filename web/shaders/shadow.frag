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
struct SOut {
    vec4 col;
    float dist;
};
const vec2 REG_MIN = vec2(-20096.0, -22864.0);

layout(std140) uniform Uniforms_block_0Fragment { Uniforms _group_0_binding_0_fs; };

uniform highp sampler3D _group_0_binding_10_fs;

layout(location = 0) out vec4 _fs2p_location0;
layout(location = 1) out float _fs2p_location1;

bool inCity(vec2 p) {
    return (max(abs(p.x), abs(p.y)) < 4096.0);
}

float treeMix(vec2 p_3) {
    float _e4 = _group_0_binding_0_fs.tr.w;
    float _e10 = _group_0_binding_0_fs.tr.w;
    float _e15 = _group_0_binding_0_fs.cam.x;
    float _e20 = _group_0_binding_0_fs.cam.y;
    float _e24 = _group_0_binding_0_fs.tr.z;
    float _e30 = _group_0_binding_0_fs.cam.z;
    return (1.0 - smoothstep((_e4 * 0.7), _e10, length(vec3((p_3.x - _e15), (_e20 - _e24), (p_3.y - _e30)))));
}

vec2 hash2_(vec2 p_10) {
    vec3 q_1 = vec3(0.0);
    q_1 = fract((vec3(p_10.xyx) * vec3(0.1031, 0.103, 0.0973)));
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
    float _e10 = _group_0_binding_0_fs.uy.w;
    return fract((_e6 + fract(((_e10 + 1.0) * vec2(0.7548777, 0.5698403)))));
}

vec3 basis(vec3 n, vec3 d_1) {
    float s_1 = ((n.z < 0.0) ? -1.0 : 1.0);
    float a_2 = (-1.0 / (s_1 + n.z));
    float b_2 = ((n.x * n.y) * a_2);
    return (((d_1.x * vec3((1.0 + (((s_1 * n.x) * n.x) * a_2)), (s_1 * b_2), (-(s_1) * n.x))) + (d_1.y * vec3(b_2, (s_1 + ((n.y * n.y) * a_2)), -(n.y)))) + (d_1.z * n));
}

float vnoise(vec2 p_11) {
    vec2 i_3 = floor(p_11);
    vec2 f = fract(p_11);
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
    float _e12 = _group_0_binding_0_fs.sunc.w;
    vec3 bm = (vec3(4e-6, 4.1999997e-6, 4.4000003e-6) * _e12);
    float y = max(d_2.y, 0.0);
    float am = (1.0 / (y + (0.15 * pow((93.885 - degrees(acos(y))), -1.253))));
    vec3 fex = exp((-(((br * 8400.0) + (bm * 1250.0))) * am));
    vec4 _e38 = _group_0_binding_0_fs.sun;
    float mu = dot(d_2, _e38.xyz);
    float pr = (0.0596831 * (1.0 + (mu * mu)));
    float pm = (0.0286479 / pow((1.64 - (1.6 * mu)), 1.5));
    float _e57 = _group_0_binding_0_fs.sun.y;
    float sy = max(_e57, 0.0);
    vec4 _e62 = _group_0_binding_0_fs.sunc;
    vec3 trans = mix(_e62.xyz, vec3(1.0), (0.35 + (0.4 * sy)));
    float _e86 = _group_0_binding_0_fs.sun.w;
    L = (((((trans * ((br * pr) + (bm * pm))) / (br + bm)) * (vec3(1.0) - fex)) * 17.0) * _e86);
    vec3 _e89 = L;
    float _e101 = _group_0_binding_0_fs.sun.w;
    float _e106 = _group_0_binding_0_fs.sun.y;
    L = (_e89 + (((vec3(0.0385, 0.066, 0.11) * (vec3(1.0) - fex)) * _e101) * smoothstep(-0.12, 0.25, _e106)));
    float n_1 = _group_0_binding_0_fs.fw.w;
    vec3 _e116 = L;
    L = (_e116 + (n_1 * (vec3(0.006, 0.01, 0.024) + (vec3(0.02, 0.013, 0.008) * exp((-(y) * 9.0))))));
    vec3 _e133 = L;
    return _e133;
}

vec3 skyUnder(vec3 d_3) {
    float _e4 = _group_0_binding_0_fs.cl.x;
    float _e13 = _group_0_binding_0_fs.cl.y;
    float _e19 = _group_0_binding_0_fs.cl.y;
    float _e23 = _group_0_binding_0_fs.cl.z;
    float _e28 = _group_0_binding_0_fs.cam.y;
    float k_2 = ((0.92 * smoothstep(0.7, 1.0, _e4)) * (1.0 - smoothstep((_e13 - 200.0), (_e19 + _e23), _e28)));
    vec3 _e33 = sky(d_3);
    vec4 _e36 = _group_0_binding_0_fs.cl3_;
    return mix(_e33, (_e36.xyz * 0.6), k_2);
}

vec3 skyView(vec3 d_4) {
    vec3 c_1 = vec3(0.0);
    bool local_8 = false;
    vec3 _e1 = skyUnder(d_4);
    c_1 = _e1;
    vec4 _e5 = _group_0_binding_0_fs.sun;
    float mu_1 = dot(d_4, _e5.xyz);
    vec3 _e8 = c_1;
    vec4 _e11 = _group_0_binding_0_fs.sunc;
    float _e16 = _group_0_binding_0_fs.sun.w;
    c_1 = (_e8 + ((_e11.xyz * _e16) * ((smoothstep(0.99995, 0.99998, mu_1) * 60.0) + (0.5 * pow(max(mu_1, 0.0), 900.0)))));
    float _e35 = _group_0_binding_0_fs.fw.w;
    if ((_e35 > 0.3)) {
        local_8 = (d_4.y > 0.0);
    } else {
        local_8 = false;
    }
    bool _e44 = local_8;
    if (_e44) {
        vec2 g = ((d_4.xz / vec2((d_4.y + 0.35))) * 190.0);
        vec2 _e54 = hash2_(floor(g));
        float s_2 = length(((fract(g) - vec2(0.3)) - (0.4 * _e54)));
        vec3 _e63 = c_1;
        float _e79 = _group_0_binding_0_fs.fw.w;
        c_1 = (_e63 + ((((vec3(0.55, 0.6, 0.7) * step(0.985, _e54.x)) * smoothstep(0.2, 0.0, s_2)) * (_e79 - 0.3)) * smoothstep(0.0, 0.25, d_4.y)));
    }
    vec3 _e89 = c_1;
    return _e89;
}

float remap(float v, float a_1, float b_1) {
    return clamp(((v - a_1) / (b_1 - a_1)), 0.0, 1.0);
}

float cloudDensity(vec3 p_12, bool fine) {
    bool local_9 = false;
    bool local_10 = false;
    float d_5 = 0.0;
    float _e6 = _group_0_binding_0_fs.cl.y;
    float _e11 = _group_0_binding_0_fs.cl.z;
    float h = ((p_12.y - _e6) / _e11);
    if (!((h <= 0.0))) {
        local_9 = (h >= 1.0);
    } else {
        local_9 = true;
    }
    bool _e21 = local_9;
    if (!(_e21)) {
        float _e28 = _group_0_binding_0_fs.cl.x;
        local_10 = (_e28 < 0.01);
    } else {
        local_10 = true;
    }
    bool _e32 = local_10;
    if (_e32) {
        return 0.0;
    }
    float _e38 = _group_0_binding_0_fs.cl2_.x;
    float _e45 = _group_0_binding_0_fs.cl2_.y;
    vec3 q_2 = vec3((p_12.x + _e38), p_12.y, (p_12.z + _e45));
    vec4 w_1 = textureLod(_group_0_binding_10_fs, vec3(vec3((q_2.xz / vec2(41000.0)), 0.37)), 0.0);
    float _e61 = _group_0_binding_0_fs.cl.x;
    float _e70 = _group_0_binding_0_fs.cl.x;
    float _e74 = _group_0_binding_0_fs.cl.x;
    float cov = clamp((_e61 + (((w_1.y - 0.5) * 0.9) * (1.0 - (_e70 * _e74)))), 0.0, 1.0);
    float _e86 = remap(w_1.x, 0.25, 0.75);
    float top = mix(0.35, 1.0, _e86);
    float _e99 = _group_0_binding_0_fs.cl.x;
    float _e105 = _group_0_binding_0_fs.cl.x;
    float prof = (smoothstep(0.0, 0.1, h) * (1.0 - (smoothstep((top * 0.35), top, h) * (1.0 - ((0.55 * _e99) * _e105)))));
    vec4 n_2 = textureLod(_group_0_binding_10_fs, vec3((q_2 / vec3(5900.0, 4300.0, 5900.0))), 0.0);
    float base = mix(n_2.x, n_2.y, 0.18);
    float _e137 = remap((base * prof), (1.0 - (cov * 0.93)), ((1.0 - (cov * 0.97)) + 0.2));
    d_5 = _e137;
    float _e139 = d_5;
    if ((_e139 <= 0.0)) {
        return 0.0;
    }
    if (fine) {
        vec4 e = textureLod(_group_0_binding_10_fs, vec3((q_2 / vec3(1400.0))), 0.0);
        vec4 e2_ = textureLod(_group_0_binding_10_fs, vec3((q_2.zyx / vec3(430.0))), 0.0);
        float er = mix(e.y, e2_.y, 0.42);
        float _e162 = d_5;
        float _e175 = d_5;
        float _e182 = remap(_e162, ((mix(er, (1.0 - er), clamp((1.0 - (h * 5.0)), 0.0, 1.0)) * 0.74) * (1.0 - (0.45 * _e175))), 0.86);
        d_5 = _e182;
    }
    float _e183 = d_5;
    return (_e183 * mix(0.55, 1.25, h));
}

float cloudRay(vec3 p_13, vec3 d_6) {
    float s = 0.0;
    float i_2 = 0.12;
    float _e5 = _group_0_binding_0_fs.cl.y;
    float t0_1 = (max((_e5 - p_13.y), 0.0) / d_6.y);
    float _e15 = _group_0_binding_0_fs.cl.z;
    float seg = (_e15 / d_6.y);
    bool loop_init = true;
    while(true) {
        if (!loop_init) {
            float _e34 = i_2;
            i_2 = (_e34 + 0.19);
        }
        loop_init = false;
        float _e22 = i_2;
        if ((_e22 < 0.9)) {
        } else {
            break;
        }
        {
            float _e25 = s;
            float _e26 = i_2;
            float _e32 = cloudDensity((p_13 + (d_6 * (t0_1 + (seg * _e26)))), false);
            s = (_e25 + _e32);
        }
    }
    float _e37 = s;
    float _e44 = _group_0_binding_0_fs.cl.z;
    float _e52 = _group_0_binding_0_fs.cl.w;
    return mix(1.0, exp(((((-(_e37) * 0.19) * min(seg, (_e44 * 2.5))) * _e52) * 0.2)), 0.94);
}

vec3 shadowBox() {
    vec4 _e2 = _group_0_binding_0_fs.sun;
    float _e7 = _group_0_binding_0_fs.sun.y;
    vec2 k_3 = (_e2.xz / vec2(max(_e7, 0.01)));
    float _e18 = _group_0_binding_0_fs.cl.y;
    return vec3((vec2(384.0, -2384.0) + (k_3 * (_e18 - 950.0))), min(((40960.0 + (1100.0 * max(abs(k_3.x), abs(k_3.y)))) + 400.0), 102400.0));
}

void main() {
    vec4 fc = gl_FragCoord;
    SOut out_ = SOut(vec4(0.0), 0.0);
    vec3 _e1 = shadowBox();
    vec2 b_3 = (_e1.xy + (((fc.xy / vec2(512.0)) - vec2(0.5)) * _e1.z));
    float _e19 = _group_0_binding_0_fs.cl.y;
    vec4 _e24 = _group_0_binding_0_fs.sun;
    float _e26 = cloudRay(vec3(b_3.x, _e19, b_3.y), _e24.xyz);
    out_.col = vec4(_e26, 0.0, 0.0, 1.0);
    out_.dist = 0.0;
    SOut _e33 = out_;
    _fs2p_location0 = _e33.col;
    _fs2p_location1 = _e33.dist;
    return;
}

