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
};
struct VOut {
    vec4 pos;
};
struct Hit {
    float t;
    float a;
    bool ok;
};
struct Surf {
    vec3 n;
    vec3 alb;
    vec3 emi;
    float water;
    float build;
    float wall;
};
struct FOut {
    vec4 col;
    float dist;
};
const vec2 REG_MIN = vec2(-20096.0, -22864.0);

layout(std140) uniform Uniforms_block_0Fragment { Uniforms _group_0_binding_0_fs; };

uniform highp usampler2DArray _group_0_binding_1_fs;

uniform highp usampler2DArray _group_0_binding_2_fs;

uniform highp sampler2D _group_0_binding_3_fs;

uniform highp sampler2D _group_0_binding_4_fs;

uniform highp sampler2D _group_0_binding_5_fs;

uniform highp sampler2D _group_0_binding_6_fs;

uniform highp sampler2D _group_0_binding_7_fs;

uniform highp sampler2D _group_0_binding_8_fs;

uniform highp sampler2D _group_0_binding_9_fs;

uniform highp sampler3D _group_0_binding_10_fs;

uniform highp sampler2D _group_0_binding_13_fs;

layout(location = 0) out vec4 _fs2p_location0;
layout(location = 1) out float _fs2p_location1;

bool inCity(vec2 p) {
    return (max(abs(p.x), abs(p.y)) < 4096.0);
}

float dtmAt(ivec2 c, int layer) {
    uvec4 _e9 = texelFetch(_group_0_binding_1_fs, ivec3(min(max(c, ivec2(0)), ivec2(2047)), layer), 0);
    return float(_e9.x);
}

float ground(vec2 p_1) {
    vec2 q = vec2(0.0);
    int layer_1 = 0;
    bool _e4 = inCity(p_1);
    if (_e4) {
        q = (((p_1 + vec2(4096.0)) * 0.25) - vec2(0.5));
    } else {
        q = (((p_1 - REG_MIN) * 0.05) - vec2(0.5));
        layer_1 = 1;
    }
    vec2 _e21 = q;
    vec2 f = floor(_e21);
    vec2 _e23 = q;
    vec2 w = (_e23 - f);
    ivec2 c_3 = ivec2(f);
    int _e26 = layer_1;
    float _e27 = dtmAt(c_3, _e26);
    int _e32 = layer_1;
    float _e33 = dtmAt((c_3 + ivec2(1, 0)), _e32);
    float a_2 = mix(_e27, _e33, w.x);
    int _e40 = layer_1;
    float _e41 = dtmAt((c_3 + ivec2(0, 1)), _e40);
    int _e46 = layer_1;
    float _e47 = dtmAt((c_3 + ivec2(1, 1)), _e46);
    float b_2 = mix(_e41, _e47, w.x);
    return (150.0 + (0.05 * mix(a_2, b_2, w.y)));
}

float sdf(vec2 p_2) {
    vec4 _e10 = textureLod(_group_0_binding_4_fs, vec2(((p_2 + vec2(4096.0)) / vec2(8192.0))), 0.0);
    return ((_e10.x - 0.5019608) * 7.96875);
}

vec2 objAt(vec2 p_3) {
    vec2 uv = ((p_3 + vec2(4096.0)) / vec2(8192.0));
    vec4 _e10 = textureLod(_group_0_binding_13_fs, vec2(uv), 0.0);
    vec4 _e15 = textureLod(_group_0_binding_3_fs, vec2(uv), 0.0);
    return vec2(_e10.x, (_e15.y * 51.0));
}

float height(vec2 p_4) {
    float _e1 = ground(p_4);
    bool _e2 = inCity(p_4);
    if (_e2) {
        vec2 uv_1 = ((p_4 + vec2(4096.0)) / vec2(8192.0));
        float _e9 = sdf(p_4);
        if ((_e9 > 0.0)) {
            vec4 _e15 = textureLod(_group_0_binding_13_fs, vec2(uv_1), 0.0);
            return (_e1 + _e15.x);
        }
        vec4 _e21 = textureLod(_group_0_binding_3_fs, vec2(uv_1), 0.0);
        return (_e1 + (_e21.y * 51.0));
    }
    vec4 _e34 = textureLod(_group_0_binding_5_fs, vec2(((p_4 - REG_MIN) / vec2(40960.0))), 0.0);
    return (_e1 + (_e34.x * 51.0));
}

Hit march(vec3 ro, vec3 rd0_, float t0_, float tmax0_, float lod, int iters) {
    vec3 rd = vec3(0.0);
    float t = 0.0;
    float tmax = 0.0;
    int lvl = 3;
    int i_1 = 0;
    float te = 0.0;
    bool local_3 = false;
    bool local_4 = false;
    bool local_5 = false;
    float a = 0.0;
    float k = 0.0;
    float b = 0.0;
    vec3 p_5 = vec3(0.0);
    int j = 0;
    rd = rd0_;
    float _e8 = rd.x;
    if ((abs(_e8) < 1e-6)) {
        rd.x = 1e-6;
    }
    float _e15 = rd.z;
    if ((abs(_e15) < 1e-6)) {
        rd.z = 1e-6;
    }
    vec3 _e21 = rd;
    vec2 inv = (vec2(1.0) / _e21.xz);
    vec3 _e28 = rd;
    vec2 fwd = step(vec2(0.0), _e28.xz);
    vec2 nudge = (((fwd * 2.0) - vec2(1.0)) * 0.004);
    vec2 r1_ = ((vec2(-20095.0, -22863.0) - ro.xz) * inv);
    vec2 r2_ = ((vec2(20863.0, 18095.0) - ro.xz) * inv);
    vec2 rn = min(r1_, r2_);
    vec2 rf = max(r1_, r2_);
    t = max(t0_, max(rn.x, rn.y));
    tmax = min(tmax0_, min(rf.x, rf.y));
    float _e63 = rd.y;
    if ((_e63 > 0.0)) {
        float _e66 = tmax;
        float _e71 = rd.y;
        tmax = min(_e66, ((1560.0 - ro.y) / _e71));
    } else {
        if ((ro.y > 1560.0)) {
            float _e77 = t;
            float _e82 = rd.y;
            t = max(_e77, ((1560.0 - ro.y) / _e82));
        }
    }
    vec2 c1_ = ((vec2(-4096.0) - ro.xz) * inv);
    vec2 c2_ = ((vec2(4096.0) - ro.xz) * inv);
    vec2 cn = min(c1_, c2_);
    vec2 cf = max(c1_, c2_);
    float cityIn = max(cn.x, cn.y);
    bool cityHit = (cityIn < min(cf.x, cf.y));
    bool loop_init = true;
    while(true) {
        if (!loop_init) {
            int _e317 = i_1;
            i_1 = (_e317 + 1);
        }
        loop_init = false;
        int _e108 = i_1;
        if ((_e108 < iters)) {
        } else {
            break;
        }
        {
            float _e110 = t;
            float _e111 = tmax;
            if ((_e110 >= _e111)) {
                break;
            }
            vec3 _e114 = rd;
            float _e116 = t;
            float _e119 = t;
            vec2 q_2 = ((ro.xz + (_e114.xz * _e116)) + (nudge * (1.0 + (_e119 * 0.0001))));
            bool _e126 = inCity(q_2);
            vec2 org = (_e126 ? vec2(-4096.0) : REG_MIN);
            int _e135 = lvl;
            float cell = ((_e126 ? 4.0 : 20.0) * float((1u << uint(_e135))));
            vec2 c_4 = floor(((q_2 - org) / vec2(cell)));
            vec2 e = (((org + ((c_4 + fwd) * cell)) - ro.xz) * inv);
            float _e153 = t;
            te = max(min(e.x, e.y), _e153);
            if (!(_e126)) {
                local_3 = cityHit;
            } else {
                local_3 = false;
            }
            bool _e160 = local_3;
            if (_e160) {
                float _e163 = t;
                local_4 = (_e163 < cityIn);
            } else {
                local_4 = false;
            }
            bool _e166 = local_4;
            if (_e166) {
                float _e167 = te;
                te = min(_e167, cityIn);
            }
            float _e169 = te;
            float _e172 = te;
            float _e176 = tmax;
            te = min(((_e169 + 0.002) + (_e172 * 1e-6)), _e176);
            int _e183 = lvl;
            uvec4 _e184 = texelFetch(_group_0_binding_2_fs, ivec3(ivec2(c_4), (_e126 ? 0 : 1)), _e183);
            float hm = (150.0 + (0.05 * float(_e184.x)));
            float _e193 = rd.y;
            float _e194 = t;
            float y0_ = (ro.y + (_e193 * _e194));
            float _e199 = rd.y;
            float _e200 = te;
            if ((min(y0_, (ro.y + (_e199 * _e200))) > hm)) {
                float _e205 = te;
                t = _e205;
                int _e206 = lvl;
                lvl = min((_e206 + 1), 8);
                continue;
            }
            float _e212 = rd.y;
            if ((_e212 < 0.0)) {
                local_5 = (y0_ > hm);
            } else {
                local_5 = false;
            }
            bool _e219 = local_5;
            if (_e219) {
                float _e220 = t;
                float _e224 = rd.y;
                t = max(_e220, ((hm - ro.y) / _e224));
            }
            int _e227 = lvl;
            if ((_e227 > 0)) {
                int _e230 = lvl;
                int _e231 = lvl;
                lvl = max((_e230 - ((_e231 > 3) ? 2 : 1)), 0);
                continue;
            }
            float _e240 = t;
            float px_1 = max((_e240 * lod), (_e126 ? 0.9 : 4.0));
            float _e246 = te;
            float _e247 = t;
            vec3 _e249 = rd;
            float n_2 = clamp(ceil((((_e246 - _e247) * length(_e249.xz)) / px_1)), 1.0, 7.0);
            float _e258 = te;
            float _e259 = t;
            float dt = ((_e258 - _e259) / n_2);
            float _e262 = t;
            a = _e262;
            k = 1.0;
            bool loop_init_1 = true;
            while(true) {
                if (!loop_init_1) {
                    float _e311 = k;
                    k = (_e311 + 1.0);
                }
                loop_init_1 = false;
                float _e266 = k;
                if ((_e266 <= n_2)) {
                } else {
                    break;
                }
                {
                    float _e268 = t;
                    float _e269 = k;
                    b = (_e268 + (dt * _e269));
                    vec3 _e273 = rd;
                    float _e274 = b;
                    p_5 = (ro + (_e273 * _e274));
                    float _e279 = p_5.y;
                    vec3 _e280 = p_5;
                    float _e282 = height(_e280.xz);
                    if ((_e279 < _e282)) {
                        j = 0;
                        bool loop_init_2 = true;
                        while(true) {
                            if (!loop_init_2) {
                                int _e304 = j;
                                j = (_e304 + 1);
                            }
                            loop_init_2 = false;
                            int _e286 = j;
                            if ((_e286 < 6)) {
                            } else {
                                break;
                            }
                            {
                                float _e289 = a;
                                float _e290 = b;
                                float m = (0.5 * (_e289 + _e290));
                                vec3 _e294 = rd;
                                p_5 = (ro + (_e294 * m));
                                float _e298 = p_5.y;
                                vec3 _e299 = p_5;
                                float _e301 = height(_e299.xz);
                                if ((_e298 < _e301)) {
                                    b = m;
                                } else {
                                    a = m;
                                }
                            }
                        }
                        float _e306 = b;
                        float _e307 = a;
                        return Hit(_e306, _e307, true);
                    }
                    float _e310 = b;
                    a = _e310;
                }
            }
            float _e314 = te;
            t = _e314;
            lvl = 1;
        }
    }
    return Hit(60000.0, 60000.0, false);
}

float visible(vec3 p_6, vec3 d_1, float far, int iters_1) {
    Hit _e6 = march(p_6, d_1, 0.05, far, 0.0015, iters_1);
    return (_e6.ok ? 0.0 : 1.0);
}

vec2 hash2_(vec2 p_7) {
    vec3 q_1 = vec3(0.0);
    q_1 = fract((vec3(p_7.xyx) * vec3(0.1031, 0.103, 0.0973)));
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

vec3 basis(vec3 n_1, vec3 d_2) {
    float s_3 = ((n_1.z < 0.0) ? -1.0 : 1.0);
    float a_3 = (-1.0 / (s_3 + n_1.z));
    float b_3 = ((n_1.x * n_1.y) * a_3);
    return (((d_2.x * vec3((1.0 + (((s_3 * n_1.x) * n_1.x) * a_3)), (s_3 * b_3), (-(s_3) * n_1.x))) + (d_2.y * vec3(b_3, (s_3 + ((n_1.y * n_1.y) * a_3)), -(n_1.y)))) + (d_2.z * n_1));
}

float vnoise(vec2 p_8) {
    vec2 i_3 = floor(p_8);
    vec2 f_1 = fract(p_8);
    vec2 w_1 = ((f_1 * f_1) * (vec2(3.0) - (2.0 * f_1)));
    vec2 _e10 = hash2_(i_3);
    vec2 _e16 = hash2_((i_3 + vec2(1.0, 0.0)));
    vec2 _e24 = hash2_((i_3 + vec2(0.0, 1.0)));
    vec2 _e30 = hash2_((i_3 + vec2(1.0, 1.0)));
    return mix(mix(_e10.x, _e16.x, w_1.x), mix(_e24.x, _e30.x, w_1.x), w_1.y);
}

vec3 sky(vec3 d_3) {
    vec3 L = vec3(0.0);
    vec3 br = vec3(5.8e-6, 1.35e-5, 3.31e-5);
    float _e12 = _group_0_binding_0_fs.sunc.w;
    vec3 bm = (vec3(4e-6, 4.1999997e-6, 4.4000003e-6) * _e12);
    float y_1 = max(d_3.y, 0.0);
    float am = (1.0 / (y_1 + (0.15 * pow((93.885 - degrees(acos(y_1))), -1.253))));
    vec3 fex = exp((-(((br * 8400.0) + (bm * 1250.0))) * am));
    vec4 _e38 = _group_0_binding_0_fs.sun;
    float mu = dot(d_3, _e38.xyz);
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
    float n_3 = _group_0_binding_0_fs.fw.w;
    vec3 _e116 = L;
    L = (_e116 + (n_3 * (vec3(0.006, 0.01, 0.024) + (vec3(0.02, 0.013, 0.008) * exp((-(y_1) * 9.0))))));
    vec3 _e133 = L;
    return _e133;
}

vec3 skyView(vec3 d_4) {
    vec3 c_1 = vec3(0.0);
    bool local_6 = false;
    vec3 _e1 = sky(d_4);
    c_1 = _e1;
    vec4 _e5 = _group_0_binding_0_fs.sun;
    float mu_1 = dot(d_4, _e5.xyz);
    vec3 _e8 = c_1;
    vec4 _e11 = _group_0_binding_0_fs.sunc;
    float _e16 = _group_0_binding_0_fs.sun.w;
    c_1 = (_e8 + ((_e11.xyz * _e16) * ((smoothstep(0.99995, 0.99998, mu_1) * 60.0) + (0.5 * pow(max(mu_1, 0.0), 900.0)))));
    float _e35 = _group_0_binding_0_fs.fw.w;
    if ((_e35 > 0.3)) {
        local_6 = (d_4.y > 0.0);
    } else {
        local_6 = false;
    }
    bool _e44 = local_6;
    if (_e44) {
        vec2 g = ((d_4.xz / vec2((d_4.y + 0.35))) * 190.0);
        vec2 _e54 = hash2_(floor(g));
        float s_4 = length(((fract(g) - vec2(0.3)) - (0.4 * _e54)));
        vec3 _e63 = c_1;
        float _e79 = _group_0_binding_0_fs.fw.w;
        c_1 = (_e63 + ((((vec3(0.55, 0.6, 0.7) * step(0.985, _e54.x)) * smoothstep(0.2, 0.0, s_4)) * (_e79 - 0.3)) * smoothstep(0.0, 0.25, d_4.y)));
    }
    vec3 _e89 = c_1;
    return _e89;
}

float remap(float v_1, float a_1, float b_1) {
    return clamp(((v_1 - a_1) / (b_1 - a_1)), 0.0, 1.0);
}

float cloudDensity(vec3 p_9, bool fine) {
    bool local_7 = false;
    bool local_8 = false;
    float d_5 = 0.0;
    float _e6 = _group_0_binding_0_fs.cl.y;
    float _e11 = _group_0_binding_0_fs.cl.z;
    float h_1 = ((p_9.y - _e6) / _e11);
    if (!((h_1 <= 0.0))) {
        local_7 = (h_1 >= 1.0);
    } else {
        local_7 = true;
    }
    bool _e21 = local_7;
    if (!(_e21)) {
        float _e28 = _group_0_binding_0_fs.cl.x;
        local_8 = (_e28 < 0.01);
    } else {
        local_8 = true;
    }
    bool _e32 = local_8;
    if (_e32) {
        return 0.0;
    }
    float _e38 = _group_0_binding_0_fs.cl2_.x;
    float _e45 = _group_0_binding_0_fs.cl2_.y;
    vec3 q_3 = vec3((p_9.x + _e38), p_9.y, (p_9.z + _e45));
    vec4 w_2 = textureLod(_group_0_binding_10_fs, vec3(vec3((q_3.xz / vec2(41000.0)), 0.37)), 0.0);
    float _e61 = _group_0_binding_0_fs.cl.x;
    float _e70 = _group_0_binding_0_fs.cl.x;
    float _e74 = _group_0_binding_0_fs.cl.x;
    float cov = clamp((_e61 + (((w_2.y - 0.5) * 0.9) * (1.0 - (_e70 * _e74)))), 0.0, 1.0);
    float _e86 = remap(w_2.x, 0.25, 0.75);
    float top_1 = mix(0.35, 1.0, _e86);
    float _e99 = _group_0_binding_0_fs.cl.x;
    float _e105 = _group_0_binding_0_fs.cl.x;
    float prof = (smoothstep(0.0, 0.1, h_1) * (1.0 - (smoothstep((top_1 * 0.35), top_1, h_1) * (1.0 - ((0.55 * _e99) * _e105)))));
    vec4 n_4 = textureLod(_group_0_binding_10_fs, vec3((q_3 / vec3(5900.0, 4300.0, 5900.0))), 0.0);
    float base = mix(n_4.x, n_4.y, 0.18);
    float _e137 = remap((base * prof), (1.0 - (cov * 0.93)), ((1.0 - (cov * 0.97)) + 0.2));
    d_5 = _e137;
    float _e139 = d_5;
    if ((_e139 <= 0.0)) {
        return 0.0;
    }
    if (fine) {
        vec4 e_1 = textureLod(_group_0_binding_10_fs, vec3((q_3 / vec3(1400.0))), 0.0);
        vec4 e2_ = textureLod(_group_0_binding_10_fs, vec3((q_3.zyx / vec3(430.0))), 0.0);
        float er = mix(e_1.y, e2_.y, 0.42);
        float _e162 = d_5;
        float _e175 = d_5;
        float _e182 = remap(_e162, ((mix(er, (1.0 - er), clamp((1.0 - (h_1 * 5.0)), 0.0, 1.0)) * 0.74) * (1.0 - (0.45 * _e175))), 0.86);
        d_5 = _e182;
    }
    float _e183 = d_5;
    return (_e183 * mix(0.55, 1.25, h_1));
}

float cloudShadow(vec3 p_10, vec3 d_6) {
    bool local_9 = false;
    float s = 0.0;
    float i_2 = 0.12;
    float _e5 = _group_0_binding_0_fs.cl.x;
    if (!((_e5 < 0.01))) {
        local_9 = (d_6.y < 0.01);
    } else {
        local_9 = true;
    }
    bool _e15 = local_9;
    if (_e15) {
        return 1.0;
    }
    float _e20 = _group_0_binding_0_fs.cl.y;
    float t0_1 = (max((_e20 - p_10.y), 0.0) / d_6.y);
    float _e30 = _group_0_binding_0_fs.cl.z;
    float seg = (_e30 / d_6.y);
    bool loop_init_3 = true;
    while(true) {
        if (!loop_init_3) {
            float _e49 = i_2;
            i_2 = (_e49 + 0.19);
        }
        loop_init_3 = false;
        float _e37 = i_2;
        if ((_e37 < 0.9)) {
        } else {
            break;
        }
        {
            float _e40 = s;
            float _e41 = i_2;
            float _e47 = cloudDensity((p_10 + (d_6 * (t0_1 + (seg * _e41)))), false);
            s = (_e40 + _e47);
        }
    }
    float _e52 = s;
    float _e59 = _group_0_binding_0_fs.cl.z;
    float _e67 = _group_0_binding_0_fs.cl.w;
    return mix(1.0, exp(((((-(_e52) * 0.19) * min(seg, (_e59 * 2.5))) * _e67) * 0.2)), 0.94);
}

vec3 ortho(vec2 p_11, float foot) {
    bool _e2 = inCity(p_11);
    if (_e2) {
        float dim = float(uvec2(textureSize(_group_0_binding_6_fs, 0).xy).x);
        vec4 _e22 = textureLod(_group_0_binding_6_fs, vec2(((p_11 + vec2(4096.0)) / vec2(8192.0))), log2(max(((foot * dim) / 8192.0), 1.0)));
        return _e22.xyz;
    }
    float dim_1 = float(uvec2(textureSize(_group_0_binding_7_fs, 0).xy).x);
    vec4 _e42 = textureLod(_group_0_binding_7_fs, vec2(((p_11 - REG_MIN) / vec2(40960.0))), log2(max(((foot * dim_1) / 40960.0), 1.0)));
    return _e42.xyz;
}

vec3 yearColor(float y) {
    if ((y < 2.0)) {
        return vec3(0.35);
    }
    float t_1 = (clamp(((y - 90.0) / 130.0), 0.0, 1.0) * 5.0);
    vec3 a_4 = vec3(0.36, 0.03, 0.1);
    vec3 b_4 = vec3(0.78, 0.16, 0.08);
    vec3 c_5 = vec3(0.95, 0.52, 0.1);
    vec3 d_7 = vec3(0.9, 0.82, 0.42);
    vec3 e_2 = vec3(0.2, 0.58, 0.6);
    vec3 f_2 = vec3(0.07, 0.2, 0.55);
    if ((t_1 < 1.0)) {
        return mix(a_4, b_4, t_1);
    }
    if ((t_1 < 2.0)) {
        return mix(b_4, c_5, (t_1 - 1.0));
    }
    if ((t_1 < 3.0)) {
        return mix(c_5, d_7, (t_1 - 2.0));
    }
    if ((t_1 < 4.0)) {
        return mix(d_7, e_2, (t_1 - 3.0));
    }
    return mix(e_2, f_2, (t_1 - 4.0));
}

vec2 sdfGrad(vec2 p_12) {
    float _e5 = sdf((p_12 + vec2(1.25, 0.0)));
    float _e9 = sdf((p_12 - vec2(1.25, 0.0)));
    float _e14 = sdf((p_12 + vec2(0.0, 1.25)));
    float _e18 = sdf((p_12 - vec2(0.0, 1.25)));
    return vec2((_e5 - _e9), (_e14 - _e18));
}

vec4 attr(vec2 p_13) {
    ivec2 c_6 = ivec2(clamp(((p_13 + vec2(4096.0)) * 0.5), vec2(0.0), vec2(4095.0)));
    vec4 _e14 = texelFetch(_group_0_binding_3_fs, c_6, 0);
    return floor(((_e14 * 255.0) + vec4(0.5)));
}

Surf facade(Surf s0_, vec3 p_14, vec4 at, vec2 nn, float h, float roofH, float foot_1, vec3 rd_1) {
    Surf s_1 = Surf(vec3(0.0), vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0);
    vec3 wall = vec3(0.0);
    bool local_10 = false;
    bool local_11 = false;
    float top = 0.0;
    float bot = 0.0;
    vec3 c_2 = vec3(0.0);
    s_1 = s0_;
    float year = (at.z + 1800.0);
    vec2 _e21 = hash2_(vec2(((at.z * 3.1) + (at.w * 7.7)), at.x));
    vec2 tan2_ = vec2(-(nn.y), nn.x);
    float along = dot(p_14.xz, tan2_);
    float fh = clamp((roofH / max(at.w, 1.0)), 2.7, 4.2);
    float fl = (h / fh);
    float row = floor(fl);
    float ground0_ = step(row, 0.5);
    float bay = mix(2.6, 3.4, _e21.y);
    float col_1 = (along / bay);
    float fade = clamp((1.45 - (foot_1 * 1.1)), 0.0, 1.0);
    float low = (step(at.w, 2.5) * step(1955.0, year));
    wall = mix(vec3(0.6, 0.5, 0.37), vec3(0.64, 0.6, 0.53), _e21.x);
    if ((year < 1940.0)) {
        wall = mix(mix(vec3(0.62, 0.47, 0.28), vec3(0.58, 0.36, 0.26), _e21.y), vec3(0.62, 0.57, 0.46), _e21.x);
    } else {
        if ((year < 1990.0)) {
            local_10 = (_e21.x > 0.4);
        } else {
            local_10 = false;
        }
        bool _e94 = local_10;
        if (_e94) {
            wall = mix(vec3(0.36, 0.17, 0.11), vec3(0.5, 0.31, 0.2), _e21.y);
        } else {
            if ((year > 1994.0)) {
                local_11 = (_e21.x > 0.45);
            } else {
                local_11 = false;
            }
            bool _e113 = local_11;
            if (_e113) {
                wall = mix(vec3(0.62, 0.62, 0.6), vec3(0.28, 0.27, 0.26), (_e21.y * _e21.y));
            }
        }
    }
    if ((low > 0.5)) {
        wall = mix(vec3(0.55, 0.57, 0.58), vec3(0.48, 0.44, 0.38), _e21.x);
    }
    float fx = fract(col_1);
    float fy = fract(fl);
    float aa = clamp(((foot_1 / bay) * 1.2), 0.02, 0.25);
    float hw = mix(mix(0.2, 0.27, _e21.y), 0.43, max(ground0_, (low * 0.9)));
    top = mix(0.82, 0.86, ground0_);
    bot = mix(((year < 1940.0) ? 0.06 : 0.3), 0.05, ground0_);
    if ((low > 0.5)) {
        bot = 0.62;
        top = 0.86;
    }
    float wu = smoothstep((hw + aa), (hw - aa), abs((fx - 0.5)));
    float _e177 = bot;
    float _e179 = bot;
    float _e182 = top;
    float _e184 = top;
    float wv = (smoothstep((_e177 - aa), (_e179 + aa), fy) * smoothstep((_e182 + aa), (_e184 - aa), fy));
    float has = (step(0.5, (roofH - h)) * step(3.0, roofH));
    float win = (mix(0.27, (wu * wv), fade) * has);
    float _e207 = bot;
    float _e211 = bot;
    float _e216 = top;
    float _e220 = top;
    float frame = (((smoothstep(((hw + 0.06) + aa), (hw + 0.02), abs((fx - 0.5))) * smoothstep(((_e207 - 0.05) - aa), (_e211 - 0.02), fy)) * smoothstep(((_e216 + 0.05) + aa), (_e220 + 0.02), fy)) - (wu * wv));
    vec2 _e231 = hash2_((vec2(floor(col_1), row) + at.xz));
    float slab = (smoothstep(0.06, 0.03, fy) + smoothstep(0.96, 0.98, fy));
    vec3 _e239 = wall;
    float _e245 = vnoise(vec2((along * 0.7), (h * 0.35)));
    c_2 = (_e239 * (0.92 + (0.16 * _e245)));
    vec3 _e252 = c_2;
    vec3 _e253 = c_2;
    c_2 = mix(_e252, (_e253 * 0.72), ((clamp(slab, 0.0, 1.0) * fade) * 0.7));
    vec3 _e263 = c_2;
    c_2 = mix(_e263, vec3(0.6, 0.57, 0.52), ((clamp(frame, 0.0, 1.0) * fade) * 0.55));
    float balc = ((((step(0.55, _e21.x) * step(1950.0, year)) * (1.0 - low)) * (1.0 - ground0_)) * step(0.5, fract((floor(col_1) * 0.5))));
    float rail = (((balc * smoothstep((0.34 + aa), 0.34, fy)) * fade) * has);
    vec3 _e301 = c_2;
    vec3 _e302 = wall;
    c_2 = mix(_e301, ((_e302 * 1.15) + vec3(0.03)), (rail * 0.55));
    float glass = (win * (1.0 - rail));
    float blind = (step(0.72, _e231.y) * fade);
    vec3 _e318 = c_2;
    c_2 = mix(_e318, mix(vec3(0.045, 0.055, 0.065), vec3(0.45, 0.42, 0.37), (blind * 0.8)), (glass * 0.9));
    vec3 _e334 = c_2;
    s_1.alb = ((_e334 * (1.0 - (0.3 * smoothstep(1.2, 0.0, h)))) * (1.0 - (0.35 * smoothstep(0.7, 0.1, (roofH - h)))));
    vec3 _e353 = s_1.n;
    vec3 rf_1 = reflect(rd_1, _e353);
    vec3 _e356 = s_1.n;
    float fr = (0.06 + (0.94 * pow((1.0 - max(-(dot(rd_1, _e356)), 0.0)), 5.0)));
    vec3 _e377 = sky(normalize(vec3(rf_1.x, max(rf_1.y, 0.05), rf_1.z)));
    s_1.emi = ((((_e377 * fr) * glass) * (1.0 - blind)) * 0.8);
    float lit = mix(0.24, step(mix(0.76, 0.5, ground0_), _e231.x), fade);
    vec3 _e393 = s_1.emi;
    float _e419 = _group_0_binding_0_fs.fw.w;
    s_1.emi = (_e393 + (((((mix(vec3(1.0, 0.6, 0.27), vec3(0.95, 0.8, 0.58), step(0.6, _e231.y)) * glass) * lit) * (0.15 + ((0.85 * _e231.y) * _e231.y))) * _e419) * 0.17));
    float _e427 = _group_0_binding_0_fs.rx.w;
    if ((_e427 > 1.5)) {
        vec3 _e432 = yearColor(at.z);
        s_1.alb = (_e432 * (1.0 - (0.3 * glass)));
        vec3 _e439 = s_1.emi;
        s_1.emi = (_e439 * 0.3);
    }
    Surf _e442 = s_1;
    return _e442;
}

Surf surface(vec3 p_15, vec3 rd_2, float foot_2, float back) {
    Surf s_2 = Surf(vec3(0.0), vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0);
    bool local_12 = false;
    bool local_13 = false;
    vec2 nn_1 = vec2(0.0);
    bool local_14 = false;
    vec2 nn_2 = vec2(0.0);
    float gx = 0.0;
    float gz = 0.0;
    float gx_1 = 0.0;
    float gz_1 = 0.0;
    vec3 _e7 = ortho(p_15.xz, foot_2);
    s_2.alb = _e7;
    vec3 _e9 = s_2.alb;
    float lum = dot(_e9, vec3(0.3, 0.6, 0.1));
    float mode = _group_0_binding_0_fs.rx.w;
    bool _e20 = inCity(p_15.xz);
    if (_e20) {
        float _e22 = sdf(p_15.xz);
        float _e24 = ground(p_15.xz);
        vec2 _e26 = objAt(p_15.xz);
        if ((_e22 > -0.02)) {
            local_12 = (_e26.x > 0.5);
        } else {
            local_12 = false;
        }
        bool _e35 = local_12;
        if (_e35) {
            s_2.build = 1.0;
            float depth = ((_e24 + _e26.x) - p_15.y);
            if ((depth > (0.25 + (back * 0.6)))) {
                local_13 = (_e22 < (0.9 + back));
            } else {
                local_13 = false;
            }
            bool _e53 = local_13;
            if (_e53) {
                vec2 _e55 = sdfGrad(p_15.xz);
                vec4 _e60 = attr((p_15.xz - (_e55 * 0.25)));
                float a_5 = (((_e60.x - 1.0) / 254.0) * 3.1415927);
                nn_1 = vec2(-(sin(a_5)), cos(a_5));
                if (!((_e60.x < 0.5))) {
                    vec2 _e79 = nn_1;
                    local_14 = (abs(dot(_e79, _e55)) < (0.55 * length(_e55)));
                } else {
                    local_14 = true;
                }
                bool _e87 = local_14;
                if (_e87) {
                    float _e89 = nn_1.y;
                    float _e91 = nn_1.x;
                    nn_1 = vec2(_e89, -(_e91));
                }
                vec2 _e94 = nn_1;
                vec2 _e95 = nn_1;
                nn_1 = (_e94 * ((dot(_e95, _e55) > 0.0) ? -1.0 : 1.0));
                float _e105 = nn_1.x;
                float _e107 = nn_1.y;
                s_2.n = vec3(_e105, 0.0, _e107);
                s_2.wall = 1.0;
                Surf _e112 = s_2;
                vec2 _e113 = nn_1;
                Surf _e117 = facade(_e112, p_15, _e60, _e113, (p_15.y - _e24), _e26.x, foot_2, rd_2);
                return _e117;
            }
            vec2 _e123 = objAt((p_15.xz + vec2(1.0, 0.0)));
            vec2 _e129 = objAt((p_15.xz - vec2(1.0, 0.0)));
            float hx = (_e123.x - _e129.x);
            vec2 _e136 = objAt((p_15.xz + vec2(0.0, 1.0)));
            vec2 _e142 = objAt((p_15.xz - vec2(0.0, 1.0)));
            float hz = (_e136.x - _e142.x);
            vec2 gr = vec2(hx, hz);
            float sl = length(gr);
            if ((sl > 3.4)) {
                vec2 inw = (gr / vec2(sl));
                vec2 _e155 = objAt((p_15.xz + (inw * 1.5)));
                float up = _e155.x;
                vec4 _e161 = attr((p_15.xz + (inw * 1.5)));
                float a_6 = (((_e161.x - 1.0) / 254.0) * 3.1415927);
                nn_2 = vec2(-(sin(a_6)), cos(a_6));
                vec2 _e174 = nn_2;
                if ((abs(dot(_e174, inw)) < 0.7)) {
                    float _e180 = nn_2.y;
                    float _e182 = nn_2.x;
                    nn_2 = vec2(_e180, -(_e182));
                }
                vec2 _e185 = nn_2;
                vec2 _e186 = nn_2;
                nn_2 = (_e185 * ((dot(_e186, inw) > 0.0) ? -1.0 : 1.0));
                float _e196 = nn_2.x;
                float _e198 = nn_2.y;
                s_2.n = vec3(_e196, 0.0, _e198);
                s_2.wall = 1.0;
                Surf _e203 = s_2;
                vec2 _e204 = nn_2;
                Surf _e210 = facade(_e203, p_15, _e161, _e204, (p_15.y - _e24), max(up, (p_15.y - _e24)), foot_2, rd_2);
                return _e210;
            }
            s_2.n = normalize(vec3(-(hx), (2.0 * 1.0), -(hz)));
            if ((mode > 1.5)) {
                vec4 _e222 = attr(p_15.xz);
                vec3 _e224 = yearColor(_e222.z);
                s_2.alb = _e224;
            }
            Surf _e225 = s_2;
            return _e225;
        }
        float e_3 = max(1.5, foot_2);
        float _e232 = ground((p_15.xz + vec2(e_3, 0.0)));
        float _e237 = ground((p_15.xz - vec2(e_3, 0.0)));
        gx = (_e232 - _e237);
        float _e244 = ground((p_15.xz + vec2(0.0, e_3)));
        float _e249 = ground((p_15.xz - vec2(0.0, e_3)));
        gz = (_e244 - _e249);
        if ((_e26.y > 1.2)) {
            float _e258 = vnoise((p_15.xz * 0.9));
            float m_1 = ((0.5 * (_e258 - 0.5)) * clamp((1.5 - foot_2), 0.0, 1.0));
            float _e269 = gx;
            vec2 _e274 = objAt((p_15.xz + vec2(e_3, 0.0)));
            vec2 _e280 = objAt((p_15.xz - vec2(e_3, 0.0)));
            gx = (_e269 + (clamp((_e274.y - _e280.y), -3.5, 3.5) + (m_1 * 2.5)));
            float _e290 = gz;
            vec2 _e295 = objAt((p_15.xz + vec2(0.0, e_3)));
            vec2 _e301 = objAt((p_15.xz - vec2(0.0, e_3)));
            gz = (_e290 + (clamp((_e295.y - _e301.y), -3.5, 3.5) + (m_1 * 2.5)));
            float _e318 = vnoise((p_15.xz * 0.35));
            vec3 green = (vec3(0.095, 0.14, 0.048) * (0.65 + (0.7 * _e318)));
            vec3 _e326 = s_2.alb;
            float _e329 = s_2.alb.y;
            float _e334 = s_2.alb.x;
            float _e338 = s_2.alb.z;
            s_2.alb = mix(green, _e326, clamp(((((_e329 * 2.0) - _e334) - _e338) * 6.0), 0.15, 0.8));
            vec3 _e347 = s_2.alb;
            s_2.alb = (_e347 * mix(0.7, 1.15, clamp(((p_15.y - _e24) / _e26.y), 0.0, 1.0)));
        } else {
            vec4 _e369 = texelFetch(_group_0_binding_3_fs, ivec2(((p_15.xz + vec2(4096.0)) * 0.5)), 0);
            s_2.water = (smoothstep(0.35, 0.65, _e369.z) * step(_e22, -0.8));
            float _e380 = _group_0_binding_0_fs.fw.w;
            if ((_e380 > 0.05)) {
                float _e385 = s_2.alb.x;
                float _e388 = s_2.alb.y;
                float _e391 = s_2.alb.z;
                float _e396 = s_2.alb.x;
                float _e399 = s_2.alb.y;
                float _e402 = s_2.alb.z;
                float gray = ((smoothstep(0.1, 0.04, (max(_e385, max(_e388, _e391)) - min(_e396, min(_e399, _e402)))) * smoothstep(0.05, 0.12, lum)) * smoothstep(0.55, 0.35, lum));
                vec2 c_7 = floor((p_15.xz / vec2(24.0)));
                vec2 _e426 = hash2_(c_7);
                vec2 d_8 = (p_15.xz - (((c_7 + vec2(0.3)) + (0.4 * _e426)) * 24.0));
                float pool = mix(0.3, (0.1 + (1.3 * exp((-(dot(d_8, d_8)) / 55.0)))), clamp((2.0 - (foot_2 * 0.3)), 0.0, 1.0));
                float _e459 = _group_0_binding_0_fs.fw.w;
                float _e466 = s_2.water;
                s_2.emi = (((((vec3(1.0, 0.66, 0.36) * _e459) * 0.045) * gray) * pool) * (1.0 - _e466));
            }
        }
        float _e471 = gx;
        float _e475 = gz;
        s_2.n = normalize(vec3(-(_e471), (2.0 * e_3), -(_e475)));
    } else {
        vec2 uv_2 = ((p_15.xz - REG_MIN) / vec2(40960.0));
        float e_4 = max(20.0, foot_2);
        float k_2 = (e_4 / 40960.0);
        float _e493 = ground((p_15.xz + vec2(e_4, 0.0)));
        float _e498 = ground((p_15.xz - vec2(e_4, 0.0)));
        gx_1 = (_e493 - _e498);
        float _e505 = ground((p_15.xz + vec2(0.0, e_4)));
        float _e510 = ground((p_15.xz - vec2(0.0, e_4)));
        gz_1 = (_e505 - _e510);
        vec4 _e516 = textureLod(_group_0_binding_5_fs, vec2(uv_2), 0.0);
        vec2 cov_1 = _e516.xy;
        float _e518 = gx_1;
        vec4 _e525 = textureLod(_group_0_binding_5_fs, vec2((uv_2 + vec2(k_2, 0.0))), 0.0);
        vec4 _e533 = textureLod(_group_0_binding_5_fs, vec2((uv_2 - vec2(k_2, 0.0))), 0.0);
        gx_1 = (_e518 + (30.6 * (_e525.x - _e533.x)));
        float _e539 = gz_1;
        vec4 _e546 = textureLod(_group_0_binding_5_fs, vec2((uv_2 + vec2(0.0, k_2))), 0.0);
        vec4 _e554 = textureLod(_group_0_binding_5_fs, vec2((uv_2 - vec2(0.0, k_2))), 0.0);
        gz_1 = (_e539 + (30.6 * (_e546.x - _e554.x)));
        s_2.water = smoothstep(0.4, 0.7, cov_1.y);
        float _e566 = gx_1;
        float _e570 = gz_1;
        s_2.n = normalize(vec3(-(_e566), (2.0 * e_4), -(_e570)));
    }
    if ((mode > 1.5)) {
        s_2.alb = vec3(((lum * 0.6) + 0.12));
    }
    Surf _e582 = s_2;
    return _e582;
}

vec3 sunAt(float H) {
    float _e4 = _group_0_binding_0_fs.sol.x;
    float _e8 = _group_0_binding_0_fs.sol.y;
    float y_2 = (_e4 + (_e8 * cos(H)));
    float _e15 = _group_0_binding_0_fs.sol2_.x;
    float e_5 = (-(_e15) * sin(H));
    float _e22 = _group_0_binding_0_fs.sol.w;
    float _e26 = _group_0_binding_0_fs.sol2_.z;
    float _e31 = _group_0_binding_0_fs.sol2_.x;
    float _e35 = _group_0_binding_0_fs.sol2_.y;
    float n_5 = ((_e22 * _e26) - ((_e31 * _e35) * cos(H)));
    float a_7 = _group_0_binding_0_fs.sol2_.w;
    return normalize(vec3(((e_5 * cos(a_7)) - (n_5 * sin(a_7))), y_2, -(((n_5 * cos(a_7)) + (e_5 * sin(a_7))))));
}

void main() {
    vec4 fc = gl_FragCoord;
    vec3 col = vec3(0.0);
    bool local = false;
    bool local_1 = false;
    float v = 0.0;
    vec3 direct = vec3(0.0);
    vec3 ind = vec3(0.0);
    vec3 refl = vec3(0.0);
    float n = 0.0;
    vec3 hist = vec3(0.0);
    vec3 d = vec3(0.0);
    bool local_2 = false;
    FOut out_ = FOut(vec4(0.0), 0.0);
    vec2 px_2 = floor(fc.xy);
    vec2 _e9 = rnd(((px_2 * 0.0) + vec2(7.0)), 1.0);
    vec4 _e13 = _group_0_binding_0_fs.res;
    vec2 uv_3 = ((((px_2 + _e9) / _e13.xy) * vec2(2.0, -2.0)) + vec2(-1.0, 1.0));
    vec4 _e26 = _group_0_binding_0_fs.cam;
    vec3 ro_1 = _e26.xyz;
    vec4 _e30 = _group_0_binding_0_fs.fw;
    vec4 _e35 = _group_0_binding_0_fs.rx;
    vec4 _e42 = _group_0_binding_0_fs.uy;
    vec3 rd_3 = normalize(((_e30.xyz + (uv_3.x * _e35.xyz)) + (uv_3.y * _e42.xyz)));
    float mode_1 = _group_0_binding_0_fs.rx.w;
    float _e56 = _group_0_binding_0_fs.cam.w;
    Hit _e58 = march(ro_1, rd_3, 0.5, 60000.0, _e56, 220);
    vec3 p_16 = (ro_1 + (rd_3 * _e58.t));
    float _e68 = _group_0_binding_0_fs.amb.w;
    float fogd = exp(((-(_e58.t) * _e68) * exp((-(max(((0.5 * (ro_1.y + p_16.y)) - 520.0), 0.0)) / 900.0))));
    if (!(_e58.ok)) {
        vec3 _e94 = skyView(normalize(vec3(rd_3.x, max(rd_3.y, 0.004), rd_3.z)));
        col = _e94;
        if ((rd_3.y < -0.0005)) {
            float t_2 = ((ro_1.y - 560.0) / -(rd_3.y));
            vec4 _e110 = _group_0_binding_0_fs.sunc;
            float _e115 = _group_0_binding_0_fs.sun.w;
            float _e122 = _group_0_binding_0_fs.sun.y;
            float _e129 = _group_0_binding_0_fs.cl.x;
            vec4 _e137 = _group_0_binding_0_fs.amb;
            vec3 g_1 = (vec3(0.16, 0.15, 0.1) * (((((_e110.xyz * _e115) * 3.6) * max(_e122, 0.0)) * (1.0 - (0.7 * _e129))) + (_e137.xyz * 1.35)));
            vec3 _e148 = sky(normalize(vec3(rd_3.x, 0.03, rd_3.z)));
            float _e155 = _group_0_binding_0_fs.amb.w;
            col = mix((_e148 * 0.85), g_1, exp((-(t_2) * _e155)));
        }
        if ((mode_1 > 0.5)) {
            local = (mode_1 < 1.5);
        } else {
            local = false;
        }
        bool _e166 = local;
        if (_e166) {
            col = vec3(-1.0, 0.0, 0.0);
        }
    } else {
        float _e175 = _group_0_binding_0_fs.cam.w;
        float foot_3 = (_e58.t * _e175);
        Surf _e187 = surface(p_16, rd_3, ((foot_3 / max(-(rd_3.y), 0.25)) * 0.7), (_e58.t - _e58.a));
        bool _e193 = inCity(p_16.xz);
        vec3 o_1 = ((ro_1 + (rd_3 * _e58.a)) + (_e187.n * (((_e193 ? 0.06 : 1.6) + (foot_3 * 0.5)) + (_e58.t * 0.0004))));
        vec2 _e207 = rnd(px_2, 2.0);
        vec2 _e209 = rnd(px_2, 3.0);
        if ((mode_1 > 0.5)) {
            local_1 = (mode_1 < 1.5);
        } else {
            local_1 = false;
        }
        bool _e217 = local_1;
        if (_e217) {
            float _e226 = _group_0_binding_0_fs.sol.z;
            float H_1 = (((_e207.x * 2.0) - 1.0) * _e226);
            vec3 _e228 = sunAt(H_1);
            if ((dot(_e228, _e187.n) > 0.0)) {
                float _e237 = visible(o_1, _e228, 9000.0, 110);
                v = _e237;
            }
            float shade = (0.55 + (0.45 * dot(_e187.n, vec3(-0.5263158, 0.7894737, 0.3157895))));
            float _e248 = v;
            col = vec3(_e248, (shade * mix(1.0, (0.72 + dot(_e187.alb, vec3(0.5))), 0.6)), fogd);
        } else {
            float _e266 = _group_0_binding_0_fs.sun.w;
            if ((_e266 > 0.0)) {
                float rr = (0.0047 * sqrt(_e207.x));
                vec4 _e275 = _group_0_binding_0_fs.sun;
                vec4 _e279 = _group_0_binding_0_fs.sun;
                vec3 _e293 = basis(_e279.xyz, vec3((rr * cos((6.2831855 * _e207.y))), (rr * sin((6.2831855 * _e207.y))), 0.0));
                vec3 sd = normalize((_e275.xyz + _e293));
                float nl = dot(_e187.n, sd);
                if ((nl > 0.0)) {
                    vec4 _e302 = _group_0_binding_0_fs.sunc;
                    float _e307 = _group_0_binding_0_fs.sun.w;
                    vec4 _e314 = _group_0_binding_0_fs.sun;
                    float _e316 = cloudShadow(p_16, _e314.xyz);
                    direct = ((((_e302.xyz * _e307) * 3.6) * nl) * _e316);
                    float _e319 = direct.x;
                    if ((_e319 > 0.002)) {
                        vec3 _e322 = direct;
                        float _e325 = visible(o_1, sd, 16000.0, 110);
                        direct = (_e322 * _e325);
                    }
                }
            }
            float ph = (6.2831855 * _e209.y);
            float sr = sqrt(_e209.x);
            vec3 _e344 = basis(_e187.n, vec3((sr * cos(ph)), (sr * sin(ph)), sqrt(max((1.0 - _e209.x), 0.0))));
            Hit _e350 = march(o_1, _e344, 0.05, 260.0, 0.02, 40);
            if (_e350.ok) {
                vec3 gp = (o_1 + (_e344 * _e350.t));
                vec3 _e357 = ortho(gp.xz, 8.0);
                vec4 _e363 = _group_0_binding_0_fs.sunc;
                float _e368 = _group_0_binding_0_fs.sun.w;
                float _e375 = _group_0_binding_0_fs.sun.y;
                vec4 _e383 = _group_0_binding_0_fs.amb;
                ind = (min(_e357, vec3(0.35)) * ((((_e363.xyz * _e368) * 0.9) * max((_e375 + 0.15), 0.0)) + (_e383.xyz * 0.5)));
            } else {
                vec3 _e395 = sky(vec3(_e344.x, max(_e344.y, 0.02), _e344.z));
                vec4 _e400 = _group_0_binding_0_fs.cl3_;
                float _e405 = _group_0_binding_0_fs.cl.x;
                float _e409 = _group_0_binding_0_fs.cl.x;
                ind = (mix((_e395 * 1.35), _e400.xyz, (_e405 * _e409)) * ((_e344.y > 0.0) ? 1.0 : 0.35));
            }
            vec3 _e419 = ind;
            vec4 _e422 = _group_0_binding_0_fs.amb;
            vec4 _e431 = _group_0_binding_0_fs.cl3_;
            ind = min(_e419, (((_e422.xyz * 3.5) + vec3(0.02)) + _e431.xyz));
            vec3 _e435 = ind;
            vec3 _e436 = ind;
            ind = mix(_e435, vec3(dot(_e436, vec3(0.3, 0.5, 0.2))), 0.42);
            vec3 _e446 = direct;
            vec3 _e447 = ind;
            col = ((_e187.alb * (_e446 + _e447)) + _e187.emi);
            if ((_e187.water > 0.01)) {
                float _e461 = vnoise(((p_16.xz * 0.45) + vec2(3.0)));
                float _e470 = vnoise(((p_16.zx * 0.45) + vec2(9.0)));
                vec3 m_2 = ((vec3((_e461 - 0.5), 0.0, (_e470 - 0.5)) * 0.05) * clamp((2.0 - foot_3), 0.1, 1.0));
                vec3 wn = normalize((vec3(0.0, 1.0, 0.0) + m_2));
                vec3 rf_2 = reflect(rd_3, wn);
                float fr_1 = (0.02 + (0.98 * pow((1.0 - max(-(dot(rd_3, wn)), 0.0)), 5.0)));
                vec3 _e509 = sky(normalize(vec3(rf_2.x, max(rf_2.y, 0.02), rf_2.z)));
                refl = _e509;
                vec3 _e511 = refl;
                vec3 _e512 = direct;
                vec4 _e517 = _group_0_binding_0_fs.sun;
                refl = (_e511 + (((_e512 * 0.35) * pow(max(dot(rf_2, _e517.xyz), 0.0), 350.0)) * 30.0));
                vec3 _e528 = col;
                vec3 _e533 = direct;
                vec3 _e534 = ind;
                vec3 _e539 = refl;
                col = mix(_e528, (((vec3(0.018, 0.045, 0.05) * (_e533 + _e534)) * 1.2) + (_e539 * fr_1)), _e187.water);
            }
            vec3 _e549 = sky(normalize(vec3(rd_3.x, 0.03, rd_3.z)));
            vec3 air = (_e549 * 0.85);
            vec4 _e559 = _group_0_binding_0_fs.sun;
            float _e561 = cloudShadow((ro_1 + (rd_3 * (_e58.t * _e209.x))), _e559.xyz);
            vec4 _e564 = _group_0_binding_0_fs.cl3_;
            float _e574 = _group_0_binding_0_fs.cl.x;
            float _e580 = _group_0_binding_0_fs.cl.x;
            vec3 _e586 = col;
            col = mix(mix((_e564.xyz * 0.55), air, (mix(0.45, 1.0, _e561) * (1.0 - ((0.6 * _e574) * _e580)))), _e586, fogd);
        }
    }
    vec3 _e588 = col;
    col = min(_e588, vec3(40.0));
    float _e600 = _group_0_binding_0_fs.pcam.w;
    if ((_e600 > 0.5)) {
        float _e606 = _group_0_binding_0_fs.res.z;
        if ((_e606 > 0.5)) {
            vec4 _e612 = _group_0_binding_0_fs.res;
            vec2 huv = (fc.xy / _e612.xy);
            vec4 hv = textureLod(_group_0_binding_8_fs, vec2(huv), 0.0);
            hist = hv.xyz;
            n = hv.w;
        } else {
            d = rd_3;
            if (_e58.ok) {
                vec4 _e625 = _group_0_binding_0_fs.pcam;
                d = (p_16 - _e625.xyz);
            }
            vec3 _e628 = d;
            vec4 _e631 = _group_0_binding_0_fs.pfw;
            float z = dot(_e628, _e631.xyz);
            vec3 _e634 = d;
            vec4 _e637 = _group_0_binding_0_fs.prx;
            float _e643 = _group_0_binding_0_fs.prx.w;
            vec3 _e645 = d;
            vec4 _e648 = _group_0_binding_0_fs.puy;
            float _e654 = _group_0_binding_0_fs.puy.w;
            vec2 q_4 = (vec2((dot(_e634, _e637.xyz) * _e643), (dot(_e645, _e648.xyz) * _e654)) / vec2(max(z, 0.001)));
            vec4 _e675 = _group_0_binding_0_fs.res;
            vec2 huv_1 = (((vec2(q_4.x, -(q_4.y)) * 0.5) + vec2(0.5)) + ((vec2(0.5) - _e9) / _e675.xy));
            if ((z > 0.0)) {
                local_2 = (max(abs(q_4.x), abs(q_4.y)) < 1.0);
            } else {
                local_2 = false;
            }
            bool _e691 = local_2;
            if (_e691) {
                vec4 hv_1 = textureLod(_group_0_binding_8_fs, vec2(huv_1), 0.0);
                vec4 _e699 = textureLod(_group_0_binding_9_fs, vec2(huv_1), 0.0);
                float ht = _e699.x;
                vec3 _e701 = d;
                float dist = (_e58.ok ? length(_e701) : 60000.0);
                if ((abs((ht - dist)) < (1.5 + (dist * 0.03)))) {
                    hist = hv_1.xyz;
                    n = hv_1.w;
                }
            }
        }
    }
    float _e715 = n;
    float _e719 = _group_0_binding_0_fs.pfw.w;
    n = min(_e715, _e719);
    vec3 _e723 = hist;
    vec3 _e724 = col;
    float _e725 = n;
    float _e731 = n;
    out_.col = vec4(mix(_e723, _e724, (1.0 / (_e725 + 1.0))), (_e731 + 1.0));
    out_.dist = _e58.t;
    FOut _e737 = out_;
    _fs2p_location0 = _e737.col;
    _fs2p_location1 = _e737.dist;
    return;
}

