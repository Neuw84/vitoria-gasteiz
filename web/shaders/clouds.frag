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
struct COut {
    vec4 col;
    float dist;
};
const vec2 REG_MIN = vec2(-20096.0, -22864.0);

layout(std140) uniform Uniforms_block_0Fragment { Uniforms _group_0_binding_0_fs; };

uniform highp sampler2D _group_0_binding_7_fs;

uniform highp sampler2D _group_0_binding_8_fs;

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
    float s_2 = ((n.z < 0.0) ? -1.0 : 1.0);
    float a_2 = (-1.0 / (s_2 + n.z));
    float b_2 = ((n.x * n.y) * a_2);
    return (((d_1.x * vec3((1.0 + (((s_2 * n.x) * n.x) * a_2)), (s_2 * b_2), (-(s_2) * n.x))) + (d_1.y * vec3(b_2, (s_2 + ((n.y * n.y) * a_2)), -(n.y)))) + (d_1.z * n));
}

float vnoise(vec2 p_11) {
    vec2 i_5 = floor(p_11);
    vec2 f = fract(p_11);
    vec2 w = ((f * f) * (vec2(3.0) - (2.0 * f)));
    vec2 _e10 = hash2_(i_5);
    vec2 _e16 = hash2_((i_5 + vec2(1.0, 0.0)));
    vec2 _e24 = hash2_((i_5 + vec2(0.0, 1.0)));
    vec2 _e30 = hash2_((i_5 + vec2(1.0, 1.0)));
    return mix(mix(_e10.x, _e16.x, w.x), mix(_e24.x, _e30.x, w.x), w.y);
}

vec3 sky(vec3 d_2) {
    vec3 L_1 = vec3(0.0);
    vec3 br = vec3(5.8e-6, 1.35e-5, 3.31e-5);
    float _e12 = _group_0_binding_0_fs.sunc.w;
    vec3 bm = (vec3(4e-6, 4.1999997e-6, 4.4000003e-6) * _e12);
    float y = max(d_2.y, 0.0);
    float am = (1.0 / (y + (0.15 * pow((93.885 - degrees(acos(y))), -1.253))));
    vec3 fex = exp((-(((br * 8400.0) + (bm * 1250.0))) * am));
    vec4 _e38 = _group_0_binding_0_fs.sun;
    float mu_1 = dot(d_2, _e38.xyz);
    float pr = (0.0596831 * (1.0 + (mu_1 * mu_1)));
    float pm = (0.0286479 / pow((1.64 - (1.6 * mu_1)), 1.5));
    float _e57 = _group_0_binding_0_fs.sun.y;
    float sy = max(_e57, 0.0);
    vec4 _e62 = _group_0_binding_0_fs.sunc;
    vec3 trans = mix(_e62.xyz, vec3(1.0), (0.35 + (0.4 * sy)));
    float _e86 = _group_0_binding_0_fs.sun.w;
    L_1 = (((((trans * ((br * pr) + (bm * pm))) / (br + bm)) * (vec3(1.0) - fex)) * 17.0) * _e86);
    vec3 _e89 = L_1;
    float _e101 = _group_0_binding_0_fs.sun.w;
    float _e106 = _group_0_binding_0_fs.sun.y;
    L_1 = (_e89 + (((vec3(0.0385, 0.066, 0.11) * (vec3(1.0) - fex)) * _e101) * smoothstep(-0.12, 0.25, _e106)));
    float n_1 = _group_0_binding_0_fs.fw.w;
    vec3 _e116 = L_1;
    L_1 = (_e116 + (n_1 * (vec3(0.006, 0.01, 0.024) + (vec3(0.02, 0.013, 0.008) * exp((-(y) * 9.0))))));
    vec3 _e133 = L_1;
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
    bool local_15 = false;
    vec3 _e1 = skyUnder(d_4);
    c_1 = _e1;
    vec4 _e5 = _group_0_binding_0_fs.sun;
    float mu_2 = dot(d_4, _e5.xyz);
    vec3 _e8 = c_1;
    vec4 _e11 = _group_0_binding_0_fs.sunc;
    float _e16 = _group_0_binding_0_fs.sun.w;
    c_1 = (_e8 + ((_e11.xyz * _e16) * ((smoothstep(0.99995, 0.99998, mu_2) * 60.0) + (0.5 * pow(max(mu_2, 0.0), 900.0)))));
    float _e35 = _group_0_binding_0_fs.fw.w;
    if ((_e35 > 0.3)) {
        local_15 = (d_4.y > 0.0);
    } else {
        local_15 = false;
    }
    bool _e44 = local_15;
    if (_e44) {
        vec2 g_1 = ((d_4.xz / vec2((d_4.y + 0.35))) * 190.0);
        vec2 _e54 = hash2_(floor(g_1));
        float s_3 = length(((fract(g_1) - vec2(0.3)) - (0.4 * _e54)));
        vec3 _e63 = c_1;
        float _e79 = _group_0_binding_0_fs.fw.w;
        c_1 = (_e63 + ((((vec3(0.55, 0.6, 0.7) * step(0.985, _e54.x)) * smoothstep(0.2, 0.0, s_3)) * (_e79 - 0.3)) * smoothstep(0.0, 0.25, d_4.y)));
    }
    vec3 _e89 = c_1;
    return _e89;
}

float remap(float v, float a_1, float b_1) {
    return clamp(((v - a_1) / (b_1 - a_1)), 0.0, 1.0);
}

float cloudDensity(vec3 p_12, bool fine) {
    bool local_16 = false;
    bool local_17 = false;
    float d_5 = 0.0;
    float _e6 = _group_0_binding_0_fs.cl.y;
    float _e11 = _group_0_binding_0_fs.cl.z;
    float h = ((p_12.y - _e6) / _e11);
    if (!((h <= 0.0))) {
        local_16 = (h >= 1.0);
    } else {
        local_16 = true;
    }
    bool _e21 = local_16;
    if (!(_e21)) {
        float _e28 = _group_0_binding_0_fs.cl.x;
        local_17 = (_e28 < 0.01);
    } else {
        local_17 = true;
    }
    bool _e32 = local_17;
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
    float i_3 = 0.12;
    float _e5 = _group_0_binding_0_fs.cl.y;
    float t0_1 = (max((_e5 - p_13.y), 0.0) / d_6.y);
    float _e15 = _group_0_binding_0_fs.cl.z;
    float seg = (_e15 / d_6.y);
    bool loop_init = true;
    while(true) {
        if (!loop_init) {
            float _e34 = i_3;
            i_3 = (_e34 + 0.19);
        }
        loop_init = false;
        float _e22 = i_3;
        if ((_e22 < 0.9)) {
        } else {
            break;
        }
        {
            float _e25 = s;
            float _e26 = i_3;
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

float hg(float mu, float g) {
    return ((0.0795775 * (1.0 - (g * g))) / pow(((1.0 + (g * g)) - ((2.0 * g) * mu)), 1.5));
}

float sunDepth(vec3 p_15) {
    float s_1 = 0.0;
    float t_2 = 0.0;
    float dt = 32.0;
    int i_4 = 0;
    bool loop_init_1 = true;
    while(true) {
        if (!loop_init_1) {
            int _e38 = i_4;
            i_4 = (_e38 + 1);
        }
        loop_init_1 = false;
        int _e9 = i_4;
        if ((_e9 < 6)) {
        } else {
            break;
        }
        {
            float _e12 = s_1;
            vec4 _e15 = _group_0_binding_0_fs.sun;
            float _e17 = t_2;
            float _e18 = dt;
            int _e24 = i_4;
            float _e27 = cloudDensity((p_15 + (_e15.xyz * (_e17 + (_e18 * 0.5)))), (_e24 < 3));
            float _e28 = dt;
            s_1 = (_e12 + (_e27 * _e28));
            float _e31 = t_2;
            float _e32 = dt;
            t_2 = (_e31 + _e32);
            float _e34 = dt;
            dt = (_e34 * 1.75);
        }
    }
    float _e40 = s_1;
    return _e40;
}

void main() {
    vec4 fc = gl_FragCoord;
    COut out_ = COut(vec4(0.0), 0.0);
    float T = 1.0;
    vec3 L = vec3(0.0);
    float dsum = 0.0;
    float wsum = 0.0;
    bool local = false;
    float t = 0.0;
    int miss = 0;
    float i_1 = 0.0;
    bool local_1 = false;
    bool local_2 = false;
    bool local_3 = false;
    bool local_4 = false;
    bool local_5 = false;
    vec2 huv = vec2(0.0);
    bool ok = true;
    bool local_6 = false;
    vec2 px_1 = floor(fc.xy);
    vec2 _e4 = rnd(px_1, 5.0);
    vec2 _e11 = rnd(((px_1 * 0.0) + vec2(7.0)), 1.0);
    vec4 _e15 = _group_0_binding_0_fs.res;
    vec2 uv = ((((px_1 + _e11) / _e15.xy) * vec2(2.0, -2.0)) + vec2(-1.0, 1.0));
    vec4 _e28 = _group_0_binding_0_fs.cam;
    vec3 ro_1 = _e28.xyz;
    vec4 _e32 = _group_0_binding_0_fs.fw;
    vec4 _e37 = _group_0_binding_0_fs.rx;
    vec4 _e44 = _group_0_binding_0_fs.uy;
    vec3 rd_1 = normalize(((_e32.xyz + (uv.x * _e37.xyz)) + (uv.y * _e44.xyz)));
    vec4 _e54 = _group_0_binding_0_fs.res;
    vec4 _e58 = textureLod(_group_0_binding_7_fs, vec2((fc.xy / _e54.xy)), 0.0);
    float scene = _e58.x;
    float limit = ((scene > 54000.0) ? 90000.0 : scene);
    out_.col = vec4(0.0, 0.0, 0.0, 1.0);
    out_.dist = 60000.0;
    float ry = ((abs(rd_1.y) < 0.0001) ? ((rd_1.y >= 0.0) ? 0.0001 : -0.0001) : rd_1.y);
    float _e88 = _group_0_binding_0_fs.cl.y;
    float ta = ((_e88 - ro_1.y) / ry);
    float _e95 = _group_0_binding_0_fs.cl.y;
    float _e99 = _group_0_binding_0_fs.cl.z;
    float tb = (((_e95 + _e99) - ro_1.y) / ry);
    float t0_2 = max(min(ta, tb), 0.0);
    float t1_ = min(min(max(ta, tb), limit), 52000.0);
    vec4 _e113 = _group_0_binding_0_fs.sun;
    float mu_3 = dot(rd_1, _e113.xyz);
    vec4 _e118 = _group_0_binding_0_fs.sunc;
    float _e123 = _group_0_binding_0_fs.sun.w;
    vec3 sunL = ((_e118.xyz * _e123) * 26.0);
    float _e134 = _group_0_binding_0_fs.fw.w;
    vec3 nightL = (vec3(0.02, 0.018, 0.02) * _e134);
    float _e137 = hg(mu_3, 0.78);
    float _e139 = hg(mu_3, -0.18);
    float _e143 = hg(mu_3, 0.4);
    float _e145 = hg(mu_3, -0.1);
    vec3 phase = vec3(mix(_e137, _e139, 0.45), mix(_e143, _e145, 0.5), 0.0796);
    if ((t1_ > t0_2)) {
        float _e165 = _group_0_binding_0_fs.cl.x;
        local = (_e165 > 0.01);
    } else {
        local = false;
    }
    bool _e169 = local;
    if (_e169) {
        float steps = _group_0_binding_0_fs.cl3_.w;
        float span = min((t1_ - t0_2), 26000.0);
        float big = clamp((span / steps), 24.0, 300.0);
        t = (t0_2 + (big * _e4.x));
        bool loop_init_2 = true;
        while(true) {
            if (!loop_init_2) {
                float _e365 = i_1;
                i_1 = (_e365 + 1.0);
            }
            loop_init_2 = false;
            float _e189 = i_1;
            if ((_e189 < (steps * 1.6))) {
            } else {
                break;
            }
            {
                float _e193 = t;
                if (!((_e193 > t1_))) {
                    float _e198 = T;
                    local_1 = (_e198 < 0.012);
                } else {
                    local_1 = true;
                }
                bool _e202 = local_1;
                if (_e202) {
                    break;
                }
                float _e203 = t;
                vec3 p_16 = (ro_1 + (rd_1 * _e203));
                float _e206 = t;
                float far_1 = (1.0 + (_e206 * 6e-5));
                int _e211 = miss;
                if ((_e211 > 3)) {
                    float _e215 = cloudDensity(p_16, false);
                    if ((_e215 <= 0.0)) {
                        float _e218 = t;
                        t = (_e218 + ((big * far_1) * 1.5));
                        continue;
                    }
                    float _e223 = t;
                    t = max((_e223 - ((big * far_1) * 0.9)), t0_2);
                    miss = 0;
                    continue;
                }
                float st = ((big * far_1) * 0.55);
                float _e233 = t;
                float _e236 = cloudDensity(p_16, (_e233 < 22000.0));
                if ((_e236 > 0.002)) {
                    miss = 0;
                    float _e243 = _group_0_binding_0_fs.cl.w;
                    float sig = (_e236 * _e243);
                    float _e245 = sunDepth(p_16);
                    float _e249 = _group_0_binding_0_fs.cl.w;
                    float od = (_e245 * _e249);
                    float _e255 = _group_0_binding_0_fs.cl.y;
                    float _e260 = _group_0_binding_0_fs.cl.z;
                    float h_1 = ((p_16.y - _e255) / _e260);
                    float ms = (((exp(-(od)) * phase.x) + ((0.5 * exp((-(od) * 0.3))) * phase.y)) + ((0.26 * exp((-(od) * 0.07))) * phase.z));
                    float powder = mix(1.0, (1.0 - exp(((-(od) * 2.0) - (sig * 90.0)))), (0.55 * (0.5 - (0.5 * mu_3))));
                    vec4 _e303 = _group_0_binding_0_fs.amb;
                    vec3 amb = (((_e303.xyz * mix(0.22, 0.9, h_1)) + nightL) * 0.55);
                    vec3 S = (((sunL * ms) * powder) + amb);
                    float e_1 = exp((-(sig) * st));
                    float _e318 = t;
                    float _e323 = _group_0_binding_0_fs.amb.w;
                    float fog = exp(((-(_e318) * _e323) * 0.55));
                    vec3 _e335 = skyUnder(normalize(vec3(rd_1.x, max(rd_1.y, 0.03), rd_1.z)));
                    vec3 _e336 = L;
                    float _e337 = T;
                    L = (_e336 + ((_e337 * (1.0 - e_1)) * mix(_e335, S, fog)));
                    float _e344 = dsum;
                    float _e345 = T;
                    float _e349 = t;
                    dsum = (_e344 + ((_e345 * (1.0 - e_1)) * _e349));
                    float _e352 = wsum;
                    float _e353 = T;
                    wsum = (_e352 + (_e353 * (1.0 - e_1)));
                    float _e358 = T;
                    T = (_e358 * e_1);
                } else {
                    int _e360 = miss;
                    miss = (_e360 + 1);
                }
                float _e363 = t;
                t = (_e363 + st);
            }
        }
    }
    float _e371 = _group_0_binding_0_fs.cl2_.z;
    if ((_e371 > 0.01)) {
        local_2 = (ry > 0.01);
    } else {
        local_2 = false;
    }
    bool _e379 = local_2;
    if (_e379) {
        local_3 = (limit > 80000.0);
    } else {
        local_3 = false;
    }
    bool _e385 = local_3;
    if (_e385) {
        local_4 = (ro_1.y < 8000.0);
    } else {
        local_4 = false;
    }
    bool _e392 = local_4;
    if (_e392) {
        float t_3 = ((8500.0 - ro_1.y) / ry);
        vec4 _e402 = _group_0_binding_0_fs.cl2_;
        vec2 q_3 = (((ro_1 + (rd_1 * t_3)).xz + (_e402.xy * 2.0)) * mat2x2(vec2(0.94, 0.34), vec2(-0.34, 0.94)));
        vec4 _e426 = textureLod(_group_0_binding_10_fs, vec3(vec3((q_3.x / 60000.0), (q_3.y / 14000.0), 0.2)), 0.0);
        float a_3 = _e426.x;
        vec4 _e439 = textureLod(_group_0_binding_10_fs, vec3(vec3((q_3.x / 17000.0), (q_3.y / 2600.0), 0.7)), 0.0);
        float b_3 = _e439.x;
        float _e449 = _group_0_binding_0_fs.cl2_.z;
        float _e455 = remap(((a_3 * 0.72) + (b_3 * 0.38)), (0.86 - (_e449 * 0.42)), 1.25);
        float c_2 = ((_e455 * smoothstep(0.02, 0.16, rd_1.y)) * 0.75);
        float _e464 = hg(mu_3, 0.7);
        vec4 _e472 = _group_0_binding_0_fs.amb;
        vec3 S_1 = ((sunL * ((0.5 * _e464) + 0.045)) + (_e472.xyz * 0.45));
        vec3 _e477 = L;
        float _e478 = T;
        L = (_e477 + ((_e478 * c_2) * S_1));
        float _e482 = T;
        T = (_e482 * (1.0 - c_2));
    }
    float _e486 = dsum;
    float _e487 = wsum;
    float _e491 = wsum;
    float dist = ((_e491 > 0.01) ? (_e486 / max(_e487, 0.0001)) : 30000.0);
    vec3 _e497 = L;
    float _e501 = T;
    out_.col = vec4(min(_e497, vec3(30.0)), _e501);
    out_.dist = dist;
    float _e507 = _group_0_binding_0_fs.pcam.w;
    if ((_e507 > 0.5)) {
        local_5 = (limit > t0_2);
    } else {
        local_5 = false;
    }
    bool _e514 = local_5;
    if (_e514) {
        vec4 _e518 = _group_0_binding_0_fs.res;
        huv = (fc.xy / _e518.xy);
        float _e527 = _group_0_binding_0_fs.res.z;
        if ((_e527 < 0.5)) {
            vec4 _e534 = _group_0_binding_0_fs.pcam;
            vec3 d_7 = ((ro_1 + (rd_1 * dist)) - _e534.xyz);
            vec4 _e539 = _group_0_binding_0_fs.pfw;
            float z = dot(d_7, _e539.xyz);
            vec4 _e544 = _group_0_binding_0_fs.prx;
            float _e550 = _group_0_binding_0_fs.prx.w;
            vec4 _e554 = _group_0_binding_0_fs.puy;
            float _e560 = _group_0_binding_0_fs.puy.w;
            vec2 q_4 = (vec2((dot(d_7, _e544.xyz) * _e550), (dot(d_7, _e554.xyz) * _e560)) / vec2(max(z, 0.001)));
            vec4 _e581 = _group_0_binding_0_fs.res;
            huv = (((vec2(q_4.x, -(q_4.y)) * 0.5) + vec2(0.5)) + ((vec2(0.5) - _e11) / _e581.xy));
            if ((z > 0.0)) {
                local_6 = (max(abs(q_4.x), abs(q_4.y)) < 1.0);
            } else {
                local_6 = false;
            }
            bool _e597 = local_6;
            ok = _e597;
        }
        bool _e598 = ok;
        if (_e598) {
            vec2 _e602 = huv;
            vec4 _e604 = textureLod(_group_0_binding_8_fs, vec2(_e602), 0.0);
            vec4 _e606 = out_.col;
            float _e610 = _group_0_binding_0_fs.cl2_.w;
            out_.col = mix(_e604, _e606, _e610);
        }
    }
    COut _e612 = out_;
    _fs2p_location0 = _e612.col;
    _fs2p_location1 = _e612.dist;
    return;
}

