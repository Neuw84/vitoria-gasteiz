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
const vec3 FLIGHT = vec3(-0.328, 0.7547, 0.5682);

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

uniform highp sampler2D _group_0_binding_14_fs;

uniform highp sampler2D _group_0_binding_15_fs;

uniform highp sampler2D _group_0_binding_16_fs;

uniform highp sampler2D _group_0_binding_17_fs;

uniform highp sampler2D _group_0_binding_18_fs;

bool bare = false;

float dith = 0.5;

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
    float a_3 = mix(_e27, _e33, w.x);
    int _e40 = layer_1;
    float _e41 = dtmAt((c_3 + ivec2(0, 1)), _e40);
    int _e46 = layer_1;
    float _e47 = dtmAt((c_3 + ivec2(1, 1)), _e46);
    float b_3 = mix(_e41, _e47, w.x);
    return (150.0 + (0.05 * mix(a_3, b_3, w.y)));
}

float sdf(vec2 p_2) {
    vec4 _e10 = textureLod(_group_0_binding_4_fs, vec2(((p_2 + vec2(4096.0)) / vec2(8192.0))), 0.0);
    return ((_e10.x - 0.5019608) * 7.96875);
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

bool inCrown(vec2 p_4) {
    bool local_19 = false;
    bool local_20 = false;
    bool local_21 = false;
    bool local_22 = false;
    vec4 _e3 = _group_0_binding_0_fs.tr;
    vec2 uv_1 = ((p_4 - _e3.xy) / vec2(256.0));
    float _e12 = _group_0_binding_0_fs.tr.w;
    if ((_e12 > 0.0)) {
        local_19 = (min(uv_1.x, uv_1.y) > 0.0);
    } else {
        local_19 = false;
    }
    bool _e23 = local_19;
    if (_e23) {
        local_20 = (max(uv_1.x, uv_1.y) < 1.0);
    } else {
        local_20 = false;
    }
    bool _e32 = local_20;
    if (_e32) {
        vec4 _e38 = textureLod(_group_0_binding_18_fs, vec2(uv_1), 0.0);
        local_21 = (_e38.x > 0.5);
    } else {
        local_21 = false;
    }
    bool _e43 = local_21;
    if (_e43) {
        float _e46 = treeMix(p_4);
        float _e48 = dith;
        local_22 = (_e46 > _e48);
    } else {
        local_22 = false;
    }
    bool _e51 = local_22;
    return _e51;
}

bool crown(vec2 p_5) {
    bool local_23 = false;
    bool _e2 = bare;
    if (_e2) {
        bool _e5 = inCrown(p_5);
        local_23 = _e5;
    } else {
        local_23 = false;
    }
    bool _e7 = local_23;
    return _e7;
}

vec2 objAt(vec2 p_6) {
    vec2 uv_2 = ((p_6 + vec2(4096.0)) / vec2(8192.0));
    vec4 _e10 = textureLod(_group_0_binding_13_fs, vec2(uv_2), 0.0);
    vec4 _e15 = textureLod(_group_0_binding_3_fs, vec2(uv_2), 0.0);
    bool _e19 = crown(p_6);
    return vec2(_e10.x, (_e19 ? 0.0 : (_e15.y * 51.0)));
}

float height(vec2 p_7) {
    float _e1 = ground(p_7);
    bool _e2 = inCity(p_7);
    if (_e2) {
        vec2 uv_3 = ((p_7 + vec2(4096.0)) / vec2(8192.0));
        float _e9 = sdf(p_7);
        if ((_e9 > 0.0)) {
            vec4 _e15 = textureLod(_group_0_binding_13_fs, vec2(uv_3), 0.0);
            return (_e1 + _e15.x);
        }
        vec4 _e21 = textureLod(_group_0_binding_3_fs, vec2(uv_3), 0.0);
        bool _e25 = crown(p_7);
        return (_e1 + (_e25 ? 0.0 : (_e21.y * 51.0)));
    }
    vec4 _e37 = textureLod(_group_0_binding_5_fs, vec2(((p_7 - REG_MIN) / vec2(40960.0))), 0.0);
    return (_e1 + (_e37.x * 51.0));
}

Hit march(vec3 ro, vec3 rd0_, float t0_, float tmax0_, float lod, float near, int iters) {
    vec3 rd = vec3(0.0);
    float t = 0.0;
    float tmax = 0.0;
    int lvl = 0;
    int i_2 = 0;
    float te = 0.0;
    bool local_24 = false;
    bool local_25 = false;
    bool local_26 = false;
    float a = 0.0;
    float k = 0.0;
    float b = 0.0;
    vec3 p_8 = vec3(0.0);
    int j = 0;
    rd = rd0_;
    float _e9 = rd.x;
    if ((abs(_e9) < 1e-6)) {
        rd.x = 1e-6;
    }
    float _e16 = rd.z;
    if ((abs(_e16) < 1e-6)) {
        rd.z = 1e-6;
    }
    vec3 _e22 = rd;
    vec2 inv = (vec2(1.0) / _e22.xz);
    vec3 _e29 = rd;
    vec2 fwd = step(vec2(0.0), _e29.xz);
    vec2 nudge = (((fwd * 2.0) - vec2(1.0)) * 0.004);
    vec2 r1_ = ((vec2(-20095.0, -22863.0) - ro.xz) * inv);
    vec2 r2_ = ((vec2(20863.0, 18095.0) - ro.xz) * inv);
    vec2 rn = min(r1_, r2_);
    vec2 rf = max(r1_, r2_);
    t = max(t0_, max(rn.x, rn.y));
    tmax = min(tmax0_, min(rf.x, rf.y));
    float _e64 = rd.y;
    if ((_e64 > 0.0)) {
        float _e67 = tmax;
        float _e72 = rd.y;
        tmax = min(_e67, ((1560.0 - ro.y) / _e72));
    } else {
        if ((ro.y > 1560.0)) {
            float _e78 = t;
            float _e83 = rd.y;
            t = max(_e78, ((1560.0 - ro.y) / _e83));
        }
    }
    vec2 c1_ = ((vec2(-4096.0) - ro.xz) * inv);
    vec2 c2_ = ((vec2(4096.0) - ro.xz) * inv);
    vec2 cn = min(c1_, c2_);
    vec2 cf = max(c1_, c2_);
    float cityIn = max(cn.x, cn.y);
    bool cityHit = (cityIn < min(cf.x, cf.y));
    lvl = ((t0_ < 0.1) ? 0 : 3);
    bool loop_init = true;
    while(true) {
        if (!loop_init) {
            int _e321 = i_2;
            i_2 = (_e321 + 1);
        }
        loop_init = false;
        int _e113 = i_2;
        if ((_e113 < iters)) {
        } else {
            break;
        }
        {
            float _e115 = t;
            float _e116 = tmax;
            if ((_e115 >= _e116)) {
                break;
            }
            vec3 _e119 = rd;
            float _e121 = t;
            float _e124 = t;
            vec2 q_2 = ((ro.xz + (_e119.xz * _e121)) + (nudge * (1.0 + (_e124 * 0.0001))));
            bool _e131 = inCity(q_2);
            vec2 org = (_e131 ? vec2(-4096.0) : REG_MIN);
            int _e140 = lvl;
            float cell = ((_e131 ? 4.0 : 20.0) * float((1u << uint(_e140))));
            vec2 c_4 = floor(((q_2 - org) / vec2(cell)));
            vec2 e = (((org + ((c_4 + fwd) * cell)) - ro.xz) * inv);
            float _e158 = t;
            te = max(min(e.x, e.y), _e158);
            if (!(_e131)) {
                local_24 = cityHit;
            } else {
                local_24 = false;
            }
            bool _e165 = local_24;
            if (_e165) {
                float _e168 = t;
                local_25 = (_e168 < cityIn);
            } else {
                local_25 = false;
            }
            bool _e171 = local_25;
            if (_e171) {
                float _e172 = te;
                te = min(_e172, cityIn);
            }
            float _e174 = te;
            float _e177 = te;
            float _e181 = tmax;
            te = min(((_e174 + 0.002) + (_e177 * 1e-6)), _e181);
            int _e188 = lvl;
            uvec4 _e189 = texelFetch(_group_0_binding_2_fs, ivec3(ivec2(c_4), (_e131 ? 0 : 1)), _e188);
            float hm = (150.0 + (0.05 * float(_e189.x)));
            float _e198 = rd.y;
            float _e199 = t;
            float y0_ = (ro.y + (_e198 * _e199));
            float _e204 = rd.y;
            float _e205 = te;
            if ((min(y0_, (ro.y + (_e204 * _e205))) > hm)) {
                float _e210 = te;
                t = _e210;
                int _e211 = lvl;
                lvl = min((_e211 + 1), 8);
                continue;
            }
            float _e217 = rd.y;
            if ((_e217 < 0.0)) {
                local_26 = (y0_ > hm);
            } else {
                local_26 = false;
            }
            bool _e224 = local_26;
            if (_e224) {
                float _e225 = t;
                float _e229 = rd.y;
                t = max(_e225, ((hm - ro.y) / _e229));
            }
            int _e232 = lvl;
            if ((_e232 > 0)) {
                int _e235 = lvl;
                int _e236 = lvl;
                lvl = max((_e235 - ((_e236 > 3) ? 2 : 1)), 0);
                continue;
            }
            float _e245 = t;
            float px_1 = max((_e245 * lod), (_e131 ? near : 4.0));
            float _e250 = te;
            float _e251 = t;
            vec3 _e253 = rd;
            float n_5 = clamp(ceil((((_e250 - _e251) * length(_e253.xz)) / px_1)), 1.0, 7.0);
            float _e262 = te;
            float _e263 = t;
            float dt = ((_e262 - _e263) / n_5);
            float _e266 = t;
            a = _e266;
            k = 1.0;
            bool loop_init_1 = true;
            while(true) {
                if (!loop_init_1) {
                    float _e315 = k;
                    k = (_e315 + 1.0);
                }
                loop_init_1 = false;
                float _e270 = k;
                if ((_e270 <= n_5)) {
                } else {
                    break;
                }
                {
                    float _e272 = t;
                    float _e273 = k;
                    b = (_e272 + (dt * _e273));
                    vec3 _e277 = rd;
                    float _e278 = b;
                    p_8 = (ro + (_e277 * _e278));
                    float _e283 = p_8.y;
                    vec3 _e284 = p_8;
                    float _e286 = height(_e284.xz);
                    if ((_e283 < _e286)) {
                        j = 0;
                        bool loop_init_2 = true;
                        while(true) {
                            if (!loop_init_2) {
                                int _e308 = j;
                                j = (_e308 + 1);
                            }
                            loop_init_2 = false;
                            int _e290 = j;
                            if ((_e290 < 6)) {
                            } else {
                                break;
                            }
                            {
                                float _e293 = a;
                                float _e294 = b;
                                float m = (0.5 * (_e293 + _e294));
                                vec3 _e298 = rd;
                                p_8 = (ro + (_e298 * m));
                                float _e302 = p_8.y;
                                vec3 _e303 = p_8;
                                float _e305 = height(_e303.xz);
                                if ((_e302 < _e305)) {
                                    b = m;
                                } else {
                                    a = m;
                                }
                            }
                        }
                        float _e310 = b;
                        float _e311 = a;
                        return Hit(_e310, _e311, true);
                    }
                    float _e314 = b;
                    a = _e314;
                }
            }
            float _e318 = te;
            t = _e318;
            lvl = 1;
        }
    }
    return Hit(60000.0, 60000.0, false);
}

float visible(vec3 p_9, vec3 d_1, float far, int iters_1) {
    Hit _e7 = march(p_9, d_1, 0.05, far, 0.0015, 0.9, iters_1);
    return (_e7.ok ? 0.0 : 1.0);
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

vec3 basis(vec3 n_1, vec3 d_2) {
    float s_5 = ((n_1.z < 0.0) ? -1.0 : 1.0);
    float a_4 = (-1.0 / (s_5 + n_1.z));
    float b_4 = ((n_1.x * n_1.y) * a_4);
    return (((d_2.x * vec3((1.0 + (((s_5 * n_1.x) * n_1.x) * a_4)), (s_5 * b_4), (-(s_5) * n_1.x))) + (d_2.y * vec3(b_4, (s_5 + ((n_1.y * n_1.y) * a_4)), -(n_1.y)))) + (d_2.z * n_1));
}

float vnoise(vec2 p_11) {
    vec2 i_7 = floor(p_11);
    vec2 f_1 = fract(p_11);
    vec2 w_1 = ((f_1 * f_1) * (vec2(3.0) - (2.0 * f_1)));
    vec2 _e10 = hash2_(i_7);
    vec2 _e16 = hash2_((i_7 + vec2(1.0, 0.0)));
    vec2 _e24 = hash2_((i_7 + vec2(0.0, 1.0)));
    vec2 _e30 = hash2_((i_7 + vec2(1.0, 1.0)));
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
    float n_6 = _group_0_binding_0_fs.fw.w;
    vec3 _e116 = L;
    L = (_e116 + (n_6 * (vec3(0.006, 0.01, 0.024) + (vec3(0.02, 0.013, 0.008) * exp((-(y_1) * 9.0))))));
    vec3 _e133 = L;
    return _e133;
}

vec3 skyUnder(vec3 d_4) {
    float _e4 = _group_0_binding_0_fs.cl.x;
    float _e13 = _group_0_binding_0_fs.cl.y;
    float _e19 = _group_0_binding_0_fs.cl.y;
    float _e23 = _group_0_binding_0_fs.cl.z;
    float _e28 = _group_0_binding_0_fs.cam.y;
    float k_2 = ((0.92 * smoothstep(0.7, 1.0, _e4)) * (1.0 - smoothstep((_e13 - 200.0), (_e19 + _e23), _e28)));
    vec3 _e33 = sky(d_4);
    vec4 _e36 = _group_0_binding_0_fs.cl3_;
    return mix(_e33, (_e36.xyz * 0.6), k_2);
}

vec3 skyView(vec3 d_5) {
    vec3 c_1 = vec3(0.0);
    bool local_27 = false;
    vec3 _e1 = skyUnder(d_5);
    c_1 = _e1;
    vec4 _e5 = _group_0_binding_0_fs.sun;
    float mu_1 = dot(d_5, _e5.xyz);
    vec3 _e8 = c_1;
    vec4 _e11 = _group_0_binding_0_fs.sunc;
    float _e16 = _group_0_binding_0_fs.sun.w;
    c_1 = (_e8 + ((_e11.xyz * _e16) * ((smoothstep(0.99995, 0.99998, mu_1) * 60.0) + (0.5 * pow(max(mu_1, 0.0), 900.0)))));
    float _e35 = _group_0_binding_0_fs.fw.w;
    if ((_e35 > 0.3)) {
        local_27 = (d_5.y > 0.0);
    } else {
        local_27 = false;
    }
    bool _e44 = local_27;
    if (_e44) {
        vec2 g = ((d_5.xz / vec2((d_5.y + 0.35))) * 190.0);
        vec2 _e54 = hash2_(floor(g));
        float s_6 = length(((fract(g) - vec2(0.3)) - (0.4 * _e54)));
        vec3 _e63 = c_1;
        float _e79 = _group_0_binding_0_fs.fw.w;
        c_1 = (_e63 + ((((vec3(0.55, 0.6, 0.7) * step(0.985, _e54.x)) * smoothstep(0.2, 0.0, s_6)) * (_e79 - 0.3)) * smoothstep(0.0, 0.25, d_5.y)));
    }
    vec3 _e89 = c_1;
    return _e89;
}

float remap(float v_1, float a_1, float b_1) {
    return clamp(((v_1 - a_1) / (b_1 - a_1)), 0.0, 1.0);
}

float cloudDensity(vec3 p_12, bool fine) {
    bool local_28 = false;
    bool local_29 = false;
    float d_6 = 0.0;
    float _e6 = _group_0_binding_0_fs.cl.y;
    float _e11 = _group_0_binding_0_fs.cl.z;
    float h_2 = ((p_12.y - _e6) / _e11);
    if (!((h_2 <= 0.0))) {
        local_28 = (h_2 >= 1.0);
    } else {
        local_28 = true;
    }
    bool _e21 = local_28;
    if (!(_e21)) {
        float _e28 = _group_0_binding_0_fs.cl.x;
        local_29 = (_e28 < 0.01);
    } else {
        local_29 = true;
    }
    bool _e32 = local_29;
    if (_e32) {
        return 0.0;
    }
    float _e38 = _group_0_binding_0_fs.cl2_.x;
    float _e45 = _group_0_binding_0_fs.cl2_.y;
    vec3 q_3 = vec3((p_12.x + _e38), p_12.y, (p_12.z + _e45));
    vec4 w_2 = textureLod(_group_0_binding_10_fs, vec3(vec3((q_3.xz / vec2(41000.0)), 0.37)), 0.0);
    float _e61 = _group_0_binding_0_fs.cl.x;
    float _e70 = _group_0_binding_0_fs.cl.x;
    float _e74 = _group_0_binding_0_fs.cl.x;
    float cov = clamp((_e61 + (((w_2.y - 0.5) * 0.9) * (1.0 - (_e70 * _e74)))), 0.0, 1.0);
    float _e86 = remap(w_2.x, 0.25, 0.75);
    float top_1 = mix(0.35, 1.0, _e86);
    float _e99 = _group_0_binding_0_fs.cl.x;
    float _e105 = _group_0_binding_0_fs.cl.x;
    float prof = (smoothstep(0.0, 0.1, h_2) * (1.0 - (smoothstep((top_1 * 0.35), top_1, h_2) * (1.0 - ((0.55 * _e99) * _e105)))));
    vec4 n_7 = textureLod(_group_0_binding_10_fs, vec3((q_3 / vec3(5900.0, 4300.0, 5900.0))), 0.0);
    float base = mix(n_7.x, n_7.y, 0.18);
    float _e137 = remap((base * prof), (1.0 - (cov * 0.93)), ((1.0 - (cov * 0.97)) + 0.2));
    d_6 = _e137;
    float _e139 = d_6;
    if ((_e139 <= 0.0)) {
        return 0.0;
    }
    if (fine) {
        vec4 e_1 = textureLod(_group_0_binding_10_fs, vec3((q_3 / vec3(1400.0))), 0.0);
        vec4 e2_ = textureLod(_group_0_binding_10_fs, vec3((q_3.zyx / vec3(430.0))), 0.0);
        float er = mix(e_1.y, e2_.y, 0.42);
        float _e162 = d_6;
        float _e175 = d_6;
        float _e182 = remap(_e162, ((mix(er, (1.0 - er), clamp((1.0 - (h_2 * 5.0)), 0.0, 1.0)) * 0.74) * (1.0 - (0.45 * _e175))), 0.86);
        d_6 = _e182;
    }
    float _e183 = d_6;
    return (_e183 * mix(0.55, 1.25, h_2));
}

float cloudRay(vec3 p_13, vec3 d_7) {
    float s_1 = 0.0;
    float i_3 = 0.12;
    float _e5 = _group_0_binding_0_fs.cl.y;
    float t0_1 = (max((_e5 - p_13.y), 0.0) / d_7.y);
    float _e15 = _group_0_binding_0_fs.cl.z;
    float seg = (_e15 / d_7.y);
    bool loop_init_3 = true;
    while(true) {
        if (!loop_init_3) {
            float _e34 = i_3;
            i_3 = (_e34 + 0.19);
        }
        loop_init_3 = false;
        float _e22 = i_3;
        if ((_e22 < 0.9)) {
        } else {
            break;
        }
        {
            float _e25 = s_1;
            float _e26 = i_3;
            float _e32 = cloudDensity((p_13 + (d_7 * (t0_1 + (seg * _e26)))), false);
            s_1 = (_e25 + _e32);
        }
    }
    float _e37 = s_1;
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

float cloudShadow(vec3 p_14) {
    bool local_30 = false;
    bool local_31 = false;
    float _e4 = _group_0_binding_0_fs.cl.x;
    if (!((_e4 < 0.01))) {
        float _e13 = _group_0_binding_0_fs.sun.y;
        local_30 = (_e13 < 0.01);
    } else {
        local_30 = true;
    }
    bool _e17 = local_30;
    if (_e17) {
        return 1.0;
    }
    float _e22 = _group_0_binding_0_fs.res.w;
    if ((_e22 > 0.5)) {
        float _e31 = _group_0_binding_0_fs.cl.y;
        local_31 = (p_14.y < _e31);
    } else {
        local_31 = false;
    }
    bool _e34 = local_31;
    if (_e34) {
        vec3 _e35 = shadowBox();
        vec4 _e39 = _group_0_binding_0_fs.sun;
        float _e44 = _group_0_binding_0_fs.cl.y;
        float _e50 = _group_0_binding_0_fs.sun.y;
        vec2 uv_4 = ((((p_14.xz + (_e39.xz * ((_e44 - p_14.y) / _e50))) - _e35.xy) / vec2(_e35.z)) + vec2(0.5));
        if ((max(abs((uv_4.x - 0.5)), abs((uv_4.y - 0.5))) < 0.49)) {
            vec4 _e76 = textureLod(_group_0_binding_17_fs, vec2(uv_4), 0.0);
            return _e76.x;
        }
    }
    vec4 _e80 = _group_0_binding_0_fs.sun;
    float _e82 = cloudRay(p_14, _e80.xyz);
    return _e82;
}

vec3 ortho(vec2 p_15, float foot) {
    bool _e2 = inCity(p_15);
    if (_e2) {
        float dim = float(uvec2(textureSize(_group_0_binding_6_fs, 0).xy).x);
        vec4 _e22 = textureLod(_group_0_binding_6_fs, vec2(((p_15 + vec2(4096.0)) / vec2(8192.0))), log2(max(((foot * dim) / 8192.0), 1.0)));
        return _e22.xyz;
    }
    float dim_1 = float(uvec2(textureSize(_group_0_binding_7_fs, 0).xy).x);
    vec4 _e42 = textureLod(_group_0_binding_7_fs, vec2(((p_15 - REG_MIN) / vec2(40960.0))), log2(max(((foot * dim_1) / 40960.0), 1.0)));
    return _e42.xyz;
}

vec3 yearColor(float y) {
    if ((y < 2.0)) {
        return vec3(0.35);
    }
    float t_2 = (clamp(((y - 90.0) / 130.0), 0.0, 1.0) * 5.0);
    vec3 a_5 = vec3(0.36, 0.03, 0.1);
    vec3 b_5 = vec3(0.78, 0.16, 0.08);
    vec3 c_5 = vec3(0.95, 0.52, 0.1);
    vec3 d_9 = vec3(0.9, 0.82, 0.42);
    vec3 e_2 = vec3(0.2, 0.58, 0.6);
    vec3 f_2 = vec3(0.07, 0.2, 0.55);
    if ((t_2 < 1.0)) {
        return mix(a_5, b_5, t_2);
    }
    if ((t_2 < 2.0)) {
        return mix(b_5, c_5, (t_2 - 1.0));
    }
    if ((t_2 < 3.0)) {
        return mix(c_5, d_9, (t_2 - 2.0));
    }
    if ((t_2 < 4.0)) {
        return mix(d_9, e_2, (t_2 - 3.0));
    }
    return mix(e_2, f_2, (t_2 - 4.0));
}

vec2 sdfGrad(vec2 p_16) {
    float _e5 = sdf((p_16 + vec2(1.25, 0.0)));
    float _e9 = sdf((p_16 - vec2(1.25, 0.0)));
    float _e14 = sdf((p_16 + vec2(0.0, 1.25)));
    float _e18 = sdf((p_16 - vec2(0.0, 1.25)));
    return vec2((_e5 - _e9), (_e14 - _e18));
}

vec4 attr(vec2 p_17) {
    ivec2 c_6 = ivec2(clamp(((p_17 + vec2(4096.0)) * 0.5), vec2(0.0), vec2(4095.0)));
    vec4 _e14 = texelFetch(_group_0_binding_3_fs, c_6, 0);
    return floor(((_e14 * 255.0) + vec4(0.5)));
}

Surf facade(Surf s0_, vec3 p_18, vec4 at, vec2 nn, float h_1, float roofH, float foot_1, vec3 rd_1) {
    Surf s_2 = Surf(vec3(0.0), vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0);
    vec3 wall = vec3(0.0);
    bool local_32 = false;
    bool local_33 = false;
    float top = 0.0;
    float bot = 0.0;
    vec3 c_2 = vec3(0.0);
    s_2 = s0_;
    float year = (at.z + 1800.0);
    vec2 _e21 = hash2_(vec2(((at.z * 3.1) + (at.w * 7.7)), at.x));
    vec2 tan2_ = vec2(-(nn.y), nn.x);
    float along = dot(p_18.xz, tan2_);
    float fh = clamp((roofH / max(at.w, 1.0)), 2.7, 4.2);
    float fl = (h_1 / fh);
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
            local_32 = (_e21.x > 0.4);
        } else {
            local_32 = false;
        }
        bool _e94 = local_32;
        if (_e94) {
            wall = mix(vec3(0.36, 0.17, 0.11), vec3(0.5, 0.31, 0.2), _e21.y);
        } else {
            if ((year > 1994.0)) {
                local_33 = (_e21.x > 0.45);
            } else {
                local_33 = false;
            }
            bool _e113 = local_33;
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
    float has = (step(0.5, (roofH - h_1)) * step(3.0, roofH));
    float win = (mix(0.27, (wu * wv), fade) * has);
    float _e207 = bot;
    float _e211 = bot;
    float _e216 = top;
    float _e220 = top;
    float frame = (((smoothstep(((hw + 0.06) + aa), (hw + 0.02), abs((fx - 0.5))) * smoothstep(((_e207 - 0.05) - aa), (_e211 - 0.02), fy)) * smoothstep(((_e216 + 0.05) + aa), (_e220 + 0.02), fy)) - (wu * wv));
    vec2 _e231 = hash2_((vec2(floor(col_1), row) + at.xz));
    float slab = (smoothstep(0.06, 0.03, fy) + smoothstep(0.96, 0.98, fy));
    vec3 _e239 = wall;
    float _e245 = vnoise(vec2((along * 0.7), (h_1 * 0.35)));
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
    s_2.alb = ((_e334 * (1.0 - (0.3 * smoothstep(1.2, 0.0, h_1)))) * (1.0 - (0.35 * smoothstep(0.7, 0.1, (roofH - h_1)))));
    vec3 _e353 = s_2.n;
    vec3 rf_1 = reflect(rd_1, _e353);
    vec3 _e356 = s_2.n;
    float fr = (0.06 + (0.94 * pow((1.0 - max(-(dot(rd_1, _e356)), 0.0)), 5.0)));
    vec3 _e377 = sky(normalize(vec3(rf_1.x, max(rf_1.y, 0.05), rf_1.z)));
    s_2.emi = ((((_e377 * fr) * glass) * (1.0 - blind)) * 0.8);
    float lit_1 = mix(0.24, step(mix(0.76, 0.5, ground0_), _e231.x), fade);
    vec3 _e393 = s_2.emi;
    float _e419 = _group_0_binding_0_fs.fw.w;
    s_2.emi = (_e393 + (((((mix(vec3(1.0, 0.6, 0.27), vec3(0.95, 0.8, 0.58), step(0.6, _e231.y)) * glass) * lit_1) * (0.15 + ((0.85 * _e231.y) * _e231.y))) * _e419) * 0.17));
    float _e427 = _group_0_binding_0_fs.rx.w;
    if ((_e427 > 1.5)) {
        vec3 _e432 = yearColor(at.z);
        s_2.alb = (_e432 * (1.0 - (0.3 * glass)));
        vec3 _e439 = s_2.emi;
        s_2.emi = (_e439 * 0.3);
    }
    Surf _e442 = s_2;
    return _e442;
}

vec3 lamps(vec3 p_19, vec3 alb, float foot_2) {
    float _e6 = _group_0_binding_0_fs.fw.w;
    if ((_e6 <= 0.05)) {
        return vec3(0.0);
    }
    float lum = dot(alb, vec3(0.3, 0.6, 0.1));
    float gray = ((smoothstep(0.1, 0.04, (max(alb.x, max(alb.y, alb.z)) - min(alb.x, min(alb.y, alb.z)))) * smoothstep(0.05, 0.12, lum)) * smoothstep(0.55, 0.35, lum));
    vec2 c_7 = floor((p_19.xz / vec2(24.0)));
    vec2 _e47 = hash2_(c_7);
    vec2 d_10 = (p_19.xz - (((c_7 + vec2(0.3)) + (0.4 * _e47)) * 24.0));
    float pool = mix(0.3, (0.1 + (1.3 * exp((-(dot(d_10, d_10)) / 55.0)))), clamp((2.0 - (foot_2 * 0.3)), 0.0, 1.0));
    float _e79 = _group_0_binding_0_fs.fw.w;
    return ((((vec3(1.0, 0.66, 0.36) * _e79) * 0.045) * gray) * pool);
}

Surf surface(vec3 p_20, vec3 rd_2, float foot_3, float back) {
    Surf s_3 = Surf(vec3(0.0), vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0);
    bool local_34 = false;
    bool local_35 = false;
    vec2 nn_1 = vec2(0.0);
    bool local_36 = false;
    vec2 nn_2 = vec2(0.0);
    float gx = 0.0;
    float gz = 0.0;
    float gx_1 = 0.0;
    float gz_1 = 0.0;
    vec3 _e7 = ortho(p_20.xz, foot_3);
    s_3.alb = _e7;
    vec3 _e9 = s_3.alb;
    float lum_1 = dot(_e9, vec3(0.3, 0.6, 0.1));
    float mode = _group_0_binding_0_fs.rx.w;
    bool _e20 = inCity(p_20.xz);
    if (_e20) {
        float _e22 = sdf(p_20.xz);
        float _e24 = ground(p_20.xz);
        vec2 _e26 = objAt(p_20.xz);
        if ((_e22 > -0.02)) {
            local_34 = (_e26.x > 0.5);
        } else {
            local_34 = false;
        }
        bool _e35 = local_34;
        if (_e35) {
            s_3.build = 1.0;
            float depth = ((_e24 + _e26.x) - p_20.y);
            if ((depth > (0.25 + (back * 0.6)))) {
                local_35 = (_e22 < (0.9 + back));
            } else {
                local_35 = false;
            }
            bool _e53 = local_35;
            if (_e53) {
                vec2 _e55 = sdfGrad(p_20.xz);
                vec4 _e60 = attr((p_20.xz - (_e55 * 0.25)));
                float a_6 = (((_e60.x - 1.0) / 254.0) * 3.1415927);
                nn_1 = vec2(-(sin(a_6)), cos(a_6));
                if (!((_e60.x < 0.5))) {
                    vec2 _e79 = nn_1;
                    local_36 = (abs(dot(_e79, _e55)) < (0.55 * length(_e55)));
                } else {
                    local_36 = true;
                }
                bool _e87 = local_36;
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
                s_3.n = vec3(_e105, 0.0, _e107);
                s_3.wall = 1.0;
                Surf _e112 = s_3;
                vec2 _e113 = nn_1;
                Surf _e117 = facade(_e112, p_20, _e60, _e113, (p_20.y - _e24), _e26.x, foot_3, rd_2);
                return _e117;
            }
            vec2 _e123 = objAt((p_20.xz + vec2(1.0, 0.0)));
            vec2 _e129 = objAt((p_20.xz - vec2(1.0, 0.0)));
            float hx = (_e123.x - _e129.x);
            vec2 _e136 = objAt((p_20.xz + vec2(0.0, 1.0)));
            vec2 _e142 = objAt((p_20.xz - vec2(0.0, 1.0)));
            float hz = (_e136.x - _e142.x);
            vec2 gr = vec2(hx, hz);
            float sl = length(gr);
            if ((sl > 3.4)) {
                vec2 inw = (gr / vec2(sl));
                vec2 _e155 = objAt((p_20.xz + (inw * 1.5)));
                float up = _e155.x;
                vec4 _e161 = attr((p_20.xz + (inw * 1.5)));
                float a_7 = (((_e161.x - 1.0) / 254.0) * 3.1415927);
                nn_2 = vec2(-(sin(a_7)), cos(a_7));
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
                s_3.n = vec3(_e196, 0.0, _e198);
                s_3.wall = 1.0;
                Surf _e203 = s_3;
                vec2 _e204 = nn_2;
                Surf _e210 = facade(_e203, p_20, _e161, _e204, (p_20.y - _e24), max(up, (p_20.y - _e24)), foot_3, rd_2);
                return _e210;
            }
            s_3.n = normalize(vec3(-(hx), (2.0 * 1.0), -(hz)));
            if ((mode > 1.5)) {
                vec4 _e222 = attr(p_20.xz);
                vec3 _e224 = yearColor(_e222.z);
                s_3.alb = _e224;
            }
            Surf _e225 = s_3;
            return _e225;
        }
        float e_3 = max(1.5, foot_3);
        float _e232 = ground((p_20.xz + vec2(e_3, 0.0)));
        float _e237 = ground((p_20.xz - vec2(e_3, 0.0)));
        gx = (_e232 - _e237);
        float _e244 = ground((p_20.xz + vec2(0.0, e_3)));
        float _e249 = ground((p_20.xz - vec2(0.0, e_3)));
        gz = (_e244 - _e249);
        if ((_e26.y > 1.2)) {
            float _e258 = vnoise((p_20.xz * 0.9));
            float m_1 = ((0.5 * (_e258 - 0.5)) * clamp((1.5 - foot_3), 0.0, 1.0));
            float _e269 = gx;
            vec2 _e274 = objAt((p_20.xz + vec2(e_3, 0.0)));
            vec2 _e280 = objAt((p_20.xz - vec2(e_3, 0.0)));
            gx = (_e269 + (clamp((_e274.y - _e280.y), -3.5, 3.5) + (m_1 * 2.5)));
            float _e290 = gz;
            vec2 _e295 = objAt((p_20.xz + vec2(0.0, e_3)));
            vec2 _e301 = objAt((p_20.xz - vec2(0.0, e_3)));
            gz = (_e290 + (clamp((_e295.y - _e301.y), -3.5, 3.5) + (m_1 * 2.5)));
            float _e318 = vnoise((p_20.xz * 0.35));
            vec3 green = (vec3(0.095, 0.14, 0.048) * (0.65 + (0.7 * _e318)));
            vec3 _e326 = s_3.alb;
            float _e329 = s_3.alb.y;
            float _e334 = s_3.alb.x;
            float _e338 = s_3.alb.z;
            s_3.alb = mix(green, _e326, clamp(((((_e329 * 2.0) - _e334) - _e338) * 6.0), 0.15, 0.8));
            vec3 _e347 = s_3.alb;
            s_3.alb = (_e347 * mix(0.7, 1.15, clamp(((p_20.y - _e24) / _e26.y), 0.0, 1.0)));
        } else {
            vec4 _e369 = texelFetch(_group_0_binding_3_fs, ivec2(((p_20.xz + vec2(4096.0)) * 0.5)), 0);
            s_3.water = (smoothstep(0.35, 0.65, _e369.z) * step(_e22, -0.8));
            vec3 _e379 = s_3.alb;
            vec3 _e380 = lamps(p_20, _e379, foot_3);
            float _e382 = s_3.water;
            s_3.emi = (_e380 * (1.0 - _e382));
        }
        float _e387 = gx;
        float _e391 = gz;
        s_3.n = normalize(vec3(-(_e387), (2.0 * e_3), -(_e391)));
    } else {
        vec2 uv_5 = ((p_20.xz - REG_MIN) / vec2(40960.0));
        float e_4 = max(20.0, foot_3);
        float k_4 = (e_4 / 40960.0);
        float _e409 = ground((p_20.xz + vec2(e_4, 0.0)));
        float _e414 = ground((p_20.xz - vec2(e_4, 0.0)));
        gx_1 = (_e409 - _e414);
        float _e421 = ground((p_20.xz + vec2(0.0, e_4)));
        float _e426 = ground((p_20.xz - vec2(0.0, e_4)));
        gz_1 = (_e421 - _e426);
        vec4 _e432 = textureLod(_group_0_binding_5_fs, vec2(uv_5), 0.0);
        vec2 cov_1 = _e432.xy;
        float _e434 = gx_1;
        vec4 _e441 = textureLod(_group_0_binding_5_fs, vec2((uv_5 + vec2(k_4, 0.0))), 0.0);
        vec4 _e449 = textureLod(_group_0_binding_5_fs, vec2((uv_5 - vec2(k_4, 0.0))), 0.0);
        gx_1 = (_e434 + (30.6 * (_e441.x - _e449.x)));
        float _e455 = gz_1;
        vec4 _e462 = textureLod(_group_0_binding_5_fs, vec2((uv_5 + vec2(0.0, k_4))), 0.0);
        vec4 _e470 = textureLod(_group_0_binding_5_fs, vec2((uv_5 - vec2(0.0, k_4))), 0.0);
        gz_1 = (_e455 + (30.6 * (_e462.x - _e470.x)));
        s_3.water = smoothstep(0.4, 0.7, cov_1.y);
        float _e482 = gx_1;
        float _e486 = gz_1;
        s_3.n = normalize(vec3(-(_e482), (2.0 * e_4), -(_e486)));
    }
    if ((mode > 1.5)) {
        s_3.alb = vec3(((lum_1 * 0.6) + 0.12));
    }
    Surf _e498 = s_3;
    return _e498;
}

bool inMesh(vec2 p_21) {
    bool local_37 = false;
    bool local_38 = false;
    ivec2 c_8 = ivec2(floor(((p_21 - REG_MIN) / vec2(32.0))));
    if ((min(c_8.x, c_8.y) >= 0)) {
        local_37 = (max(c_8.x, c_8.y) < 1280);
    } else {
        local_37 = false;
    }
    bool _e21 = local_37;
    if (_e21) {
        vec4 _e26 = texelFetch(_group_0_binding_16_fs, c_8, 0);
        local_38 = (_e26.x > 0.002);
    } else {
        local_38 = false;
    }
    bool _e31 = local_38;
    return _e31;
}

bool meshSpan(vec2 a_2, vec2 b_2) {
    float i_4 = 0.0;
    bool loop_init_4 = true;
    while(true) {
        if (!loop_init_4) {
            float _e14 = i_4;
            i_4 = (_e14 + 1.0);
        }
        loop_init_4 = false;
        float _e4 = i_4;
        if ((_e4 < 8.5)) {
        } else {
            break;
        }
        {
            float _e7 = i_4;
            bool _e11 = inMesh(mix(a_2, b_2, (_e7 / 8.0)));
            if (!(_e11)) {
                return false;
            }
        }
    }
    return true;
}

vec4 history(vec2 uv) {
    vec2 size = vec2(uvec2(textureSize(_group_0_binding_8_fs, 0).xy));
    vec2 sp = (uv * size);
    vec2 tc = (floor((sp - vec2(0.5))) + vec2(0.5));
    vec2 f_3 = (sp - tc);
    vec2 w0_ = (f_3 * (vec2(-0.5) + (f_3 * (vec2(1.0) - (0.5 * f_3)))));
    vec2 w1_ = (vec2(1.0) + ((f_3 * f_3) * (vec2(-2.5) + (1.5 * f_3))));
    vec2 w2_ = (f_3 * (vec2(0.5) + (f_3 * (vec2(2.0) - (1.5 * f_3)))));
    vec2 w3_ = ((f_3 * f_3) * (vec2(-0.5) + (0.5 * f_3)));
    vec2 w12_ = (w1_ + w2_);
    vec2 p0_ = ((tc - vec2(1.0)) / size);
    vec2 p3_ = ((tc + vec2(2.0)) / size);
    vec2 p12_ = ((tc + (w2_ / w12_)) / size);
    vec4 c_9 = textureLod(_group_0_binding_8_fs, vec2(p12_), 0.0);
    vec4 _e73 = textureLod(_group_0_binding_8_fs, vec2(vec2(p12_.x, p0_.y)), 0.0);
    vec3 a0_ = _e73.xyz;
    vec4 _e81 = textureLod(_group_0_binding_8_fs, vec2(vec2(p0_.x, p12_.y)), 0.0);
    vec3 a1_ = _e81.xyz;
    vec4 _e89 = textureLod(_group_0_binding_8_fs, vec2(vec2(p3_.x, p12_.y)), 0.0);
    vec3 a2_ = _e89.xyz;
    vec4 _e97 = textureLod(_group_0_binding_8_fs, vec2(vec2(p12_.x, p3_.y)), 0.0);
    vec3 a3_ = _e97.xyz;
    vec3 s_7 = ((((((c_9.xyz * (w12_.x * w12_.y)) + (a0_ * (w12_.x * w0_.y))) + (a1_ * (w0_.x * w12_.y))) + (a2_ * (w3_.x * w12_.y))) + (a3_ * (w12_.x * w3_.y))) / vec3((((((w12_.x * w12_.y) + (w12_.x * w0_.y)) + (w0_.x * w12_.y)) + (w3_.x * w12_.y)) + (w12_.x * w3_.y))));
    return vec4(clamp(s_7, min(c_9.xyz, min(min(a0_, a1_), min(a2_, a3_))), max(c_9.xyz, max(max(a0_, a1_), max(a2_, a3_)))), c_9.w);
}

float meshVisible(vec3 p_22, vec3 d_8, float r) {
    float t_1 = 0.0;
    int i_5 = 0;
    bool local_39 = false;
    bool local_40 = false;
    t_1 = (0.7 + (0.8 * r));
    bool loop_init_5 = true;
    while(true) {
        if (!loop_init_5) {
            int _e113 = i_5;
            i_5 = (_e113 + 1);
        }
        loop_init_5 = false;
        int _e10 = i_5;
        if ((_e10 < 16)) {
        } else {
            break;
        }
        {
            float _e13 = t_1;
            vec4 _e18 = _group_0_binding_0_fs.cam;
            vec3 q_4 = ((p_22 + (d_8 * _e13)) - _e18.xyz);
            vec4 _e23 = _group_0_binding_0_fs.fw;
            float z = dot(q_4, _e23.xyz);
            if ((z < 0.5)) {
                break;
            }
            vec4 _e30 = _group_0_binding_0_fs.rx;
            vec4 _e35 = _group_0_binding_0_fs.rx;
            vec4 _e39 = _group_0_binding_0_fs.rx;
            vec4 _e45 = _group_0_binding_0_fs.uy;
            vec4 _e50 = _group_0_binding_0_fs.uy;
            vec4 _e54 = _group_0_binding_0_fs.uy;
            vec2 uv_6 = (vec2((dot(q_4, _e30.xyz) / dot(_e35.xyz, _e39.xyz)), (dot(q_4, _e45.xyz) / dot(_e50.xyz, _e54.xyz))) / vec2(z));
            if ((max(abs(uv_6.x), abs(uv_6.y)) >= 1.0)) {
                break;
            }
            vec4 _e78 = _group_0_binding_0_fs.res;
            vec4 _e83 = texelFetch(_group_0_binding_15_fs, ivec2((((uv_6 * vec2(0.5, -0.5)) + vec2(0.5)) * _e78.xy)), 0);
            float g_1 = _e83.w;
            float len = length(q_4);
            float gap = (len - g_1);
            if ((g_1 > 0.0)) {
                local_39 = (gap > (0.25 + (0.003 * len)));
            } else {
                local_39 = false;
            }
            bool _e97 = local_39;
            if (_e97) {
                float _e100 = t_1;
                local_40 = (gap < (10.0 + (0.5 * _e100)));
            } else {
                local_40 = false;
            }
            bool _e107 = local_40;
            if (_e107) {
                return 0.0;
            }
            float _e109 = t_1;
            t_1 = (_e109 * 1.3);
        }
    }
    return 1.0;
}

vec3 flightSun(vec2 p_23) {
    bool local_41 = false;
    ivec2 c_10 = min(max(ivec2(floor(((p_23 - REG_MIN) / vec2(32.0)))), ivec2(0)), ivec2(1279));
    vec4 _e15 = texelFetch(_group_0_binding_16_fs, c_10, 0);
    int v_2 = (int(((_e15.x * 255.0) + 0.5)) - 1);
    if (!((v_2 < 0))) {
        local_41 = (v_2 > 191);
    } else {
        local_41 = true;
    }
    bool _e32 = local_41;
    if (_e32) {
        return FLIGHT;
    }
    float az = radians((93.75 + (7.5 * float((v_2 / 8)))));
    float el = radians((29.0 + (6.0 * float((v_2 - 8 * (v_2 / 8))))));
    return vec3((sin(az) * cos(el)), sin(el), (-(cos(az)) * cos(el)));
}

vec3 unshade(vec3 alb_1, vec3 o_2, vec3 n_2, vec2 r_1, vec3 sun, bool screen) {
    float lit = 0.0;
    bool local_42 = false;
    float lum_2 = dot(alb_1, vec3(0.3, 0.6, 0.1));
    float dark = (smoothstep(0.2, 0.09, lum_2) * smoothstep(0.012, 0.0, (alb_1.y - max(alb_1.x, alb_1.z))));
    if ((dark <= 0.0)) {
        return alb_1;
    }
    vec3 d_11 = normalize((sun + ((vec3(r_1.x, r_1.y, fract((r_1.x + r_1.y))) - vec3(0.5)) * 0.05)));
    lit = max(dot(n_2, d_11), 0.0);
    float _e43 = lit;
    if ((_e43 > 0.0)) {
        float _e46 = lit;
        float _e49 = visible(o_2, d_11, 400.0, 60);
        lit = (_e46 * _e49);
    }
    float _e51 = lit;
    if ((_e51 > 0.0)) {
        local_42 = screen;
    } else {
        local_42 = false;
    }
    bool _e57 = local_42;
    if (_e57) {
        float _e58 = lit;
        float _e60 = meshVisible(o_2, d_11, r_1.x);
        lit = (_e58 * _e60);
    }
    float _e62 = lit;
    float gain = mix(1.0, min((1.25 / (0.36 + (1.18 * _e62))), 3.0), dark);
    vec3 c_11 = (alb_1 * gain);
    return mix(c_11, (dot(c_11, vec3(0.3, 0.6, 0.1)) * vec3(1.06, 1.0, 0.9)), (0.45 * clamp((gain - 1.0), 0.0, 1.0)));
}

Surf meshSurface(vec3 p_24, vec3 rd_3, float foot_4, vec3 n_3, vec3 alb_2) {
    Surf s_4 = Surf(vec3(0.0), vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0);
    bool bld = false;
    bool local_43 = false;
    bool local_44 = false;
    bool local_45 = false;
    bool local_46 = false;
    s_4.n = n_3;
    s_4.alb = alb_2;
    float lum_3 = dot(alb_2, vec3(0.3, 0.6, 0.1));
    vec2 inn = (p_24.xz - (n_3.xz * 1.5));
    bool _e21 = inCity(p_24.xz);
    if (_e21) {
        float _e23 = sdf(p_24.xz);
        float _e24 = sdf(inn);
        if ((max(_e23, _e24) > 0.0)) {
            float _e32 = ground(p_24.xz);
            local_43 = (p_24.y > (_e32 + 2.0));
        } else {
            local_43 = false;
        }
        bool _e37 = local_43;
        bld = _e37;
        vec4 _e48 = texelFetch(_group_0_binding_3_fs, ivec2(((p_24.xz + vec2(4096.0)) * 0.5)), 0);
        s_4.water = ((smoothstep(0.35, 0.65, _e48.z) * step(_e23, -0.8)) * smoothstep(0.8, 0.95, n_3.y));
        bool _e61 = bld;
        if (!(_e61)) {
            local_44 = (n_3.y > 0.8);
        } else {
            local_44 = false;
        }
        bool _e69 = local_44;
        if (_e69) {
            vec3 _e71 = lamps(p_24, alb_2, foot_4);
            float _e73 = s_4.water;
            s_4.emi = (_e71 * (1.0 - _e73));
        }
        bool _e77 = bld;
        if (_e77) {
            float _e83 = _group_0_binding_0_fs.fw.w;
            local_45 = (_e83 > 0.05);
        } else {
            local_45 = false;
        }
        bool _e87 = local_45;
        if (_e87) {
            local_46 = (abs(n_3.y) < 0.4);
        } else {
            local_46 = false;
        }
        bool _e95 = local_46;
        if (_e95) {
            vec4 _e96 = attr(inn);
            vec2 nn_3 = normalize(n_3.xz);
            vec2 _e99 = objAt(inn);
            float roofH_1 = _e99.x;
            Surf _e102 = s_4;
            float _e105 = ground(p_24.xz);
            Surf _e107 = facade(_e102, p_24, _e96, nn_3, (p_24.y - _e105), roofH_1, foot_4, rd_3);
            float _e112 = _group_0_binding_0_fs.fw.w;
            s_4.emi = (_e107.emi * smoothstep(0.05, 0.4, _e112));
        }
    }
    float _e120 = _group_0_binding_0_fs.rx.w;
    if ((_e120 > 1.5)) {
        bool _e123 = bld;
        if (_e123) {
            vec4 _e125 = attr(inn);
            vec3 _e127 = yearColor(_e125.z);
            s_4.alb = (_e127 * (0.55 + lum_3));
        } else {
            s_4.alb = vec3(((lum_3 * 0.6) + 0.12));
        }
    }
    Surf _e137 = s_4;
    return _e137;
}

vec3 freeOrigin(vec3 p_25, vec3 n_4) {
    vec3 o_3 = vec3(0.0);
    bool local_47 = false;
    bool local_48 = false;
    bool local_49 = false;
    int i_6 = 1;
    bool local_50 = false;
    bool local_51 = false;
    bool local_52 = false;
    bool _e3 = inCity(p_25.xz);
    if (!(_e3)) {
        float _e9 = height(p_25.xz);
        float _e15 = height(p_25.xz);
        return ((p_25 + (n_4 * 2.0)) + vec3(0.0, (max((_e9 - p_25.y), 0.0) * step((_e15 - p_25.y), 4.0)), 0.0));
    }
    o_3 = (p_25 + (n_4 * 0.15));
    if ((n_4.y > 0.5)) {
        float _e36 = ground(p_25.xz);
        local_47 = (p_25.y < (_e36 + 1.0));
    } else {
        local_47 = false;
    }
    bool _e41 = local_47;
    if (_e41) {
        vec3 _e44 = o_3;
        float _e46 = height(_e44.xz);
        float _e48 = o_3.y;
        local_48 = (_e46 > (_e48 + 0.5));
    } else {
        local_48 = false;
    }
    bool _e53 = local_48;
    if (_e53) {
        vec3 _e56 = o_3;
        float _e58 = sdf(_e56.xz);
        local_49 = (_e58 <= 0.0);
    } else {
        local_49 = false;
    }
    bool _e62 = local_49;
    if (_e62) {
        vec3 _e63 = o_3;
        return _e63;
    }
    bool loop_init_6 = true;
    while(true) {
        if (!loop_init_6) {
            int _e87 = i_6;
            i_6 = (_e87 + 1);
        }
        loop_init_6 = false;
        int _e66 = i_6;
        if ((_e66 < 5)) {
        } else {
            break;
        }
        {
            float _e70 = o_3.y;
            vec3 _e71 = o_3;
            float _e73 = height(_e71.xz);
            if ((_e70 > (_e73 + 0.03))) {
                vec3 _e77 = o_3;
                return _e77;
            }
            int _e78 = i_6;
            o_3 = (p_25 + (n_4 * (0.15 + (0.6 * float(_e78)))));
        }
    }
    float _e90 = sdf(p_25.xz);
    vec3 _e91 = o_3;
    float _e93 = height(_e91.xz);
    float _e95 = o_3.y;
    float up_1 = (_e93 - _e95);
    if ((_e90 > 0.0)) {
        local_50 = (_e90 < 3.0);
    } else {
        local_50 = false;
    }
    bool _e104 = local_50;
    if (_e104) {
        local_51 = (up_1 > 2.0);
    } else {
        local_51 = false;
    }
    bool _e110 = local_51;
    if (_e110) {
        vec2 _e112 = sdfGrad(p_25.xz);
        vec2 q_5 = (p_25.xz - ((_e112 / vec2(max(length(_e112), 0.001))) * (_e90 + 0.5)));
        float _e125 = ground(q_5);
        return vec3(q_5.x, (max(p_25.y, _e125) + 0.15), q_5.y);
    }
    if (!((up_1 < 2.5))) {
        local_52 = (_e90 > 0.0);
    } else {
        local_52 = true;
    }
    bool _e139 = local_52;
    if (_e139) {
        float _e141 = o_3.y;
        o_3.y = (_e141 + (max(up_1, 0.0) + 0.1));
    }
    vec3 _e147 = o_3;
    return _e147;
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
    float n_8 = ((_e22 * _e26) - ((_e31 * _e35) * cos(H)));
    float a_8 = _group_0_binding_0_fs.sol2_.w;
    return normalize(vec3(((e_5 * cos(a_8)) - (n_8 * sin(a_8))), y_2, -(((n_8 * cos(a_8)) + (e_5 * sin(a_8))))));
}

void main() {
    vec4 fc = gl_FragCoord;
    Hit h = Hit(0.0, 0.0, false);
    bool local = false;
    bool mesh = false;
    bool local_1 = false;
    bool local_2 = false;
    vec3 col = vec3(0.0);
    bool local_3 = false;
    Surf s = Surf(vec3(0.0), vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0);
    vec3 o_1 = vec3(0.0);
    bool leaf = false;
    bool town = false;
    bool local_4 = false;
    bool local_5 = false;
    bool local_6 = false;
    float thruSun = 1.0;
    float thruSky = 1.0;
    bool local_7 = false;
    bool local_8 = false;
    bool local_9 = false;
    bool local_10 = false;
    bool local_11 = false;
    bool local_12 = false;
    bool local_13 = false;
    bool local_14 = false;
    float open = 0.0;
    int i_1 = 0;
    bool local_15 = false;
    float v = 0.0;
    bool local_16 = false;
    vec3 direct = vec3(0.0);
    float nl = 0.0;
    bool local_17 = false;
    vec3 ind = vec3(0.0);
    vec3 refl = vec3(0.0);
    float sh = 1.0;
    float n = 0.0;
    vec3 hist = vec3(0.0);
    vec3 d = vec3(0.0);
    bool local_18 = false;
    FOut out_ = FOut(vec4(0.0), 0.0);
    vec2 px_2 = floor(fc.xy);
    vec2 _e9 = rnd(((px_2 * 0.0) + vec2(7.0)), 1.0);
    vec4 _e13 = _group_0_binding_0_fs.res;
    vec2 uv_7 = ((((px_2 + _e9) / _e13.xy) * vec2(2.0, -2.0)) + vec2(-1.0, 1.0));
    vec4 _e26 = _group_0_binding_0_fs.cam;
    vec3 ro_1 = _e26.xyz;
    vec4 _e30 = _group_0_binding_0_fs.fw;
    vec4 _e35 = _group_0_binding_0_fs.rx;
    vec4 _e42 = _group_0_binding_0_fs.uy;
    vec3 rd_4 = normalize(((_e30.xyz + (uv_7.x * _e35.xyz)) + (uv_7.y * _e42.xyz)));
    float mode_1 = _group_0_binding_0_fs.rx.w;
    vec4 geo = texelFetch(_group_0_binding_15_fs, ivec2(fc.xy), 0);
    h = Hit(geo.w, geo.w, true);
    if ((geo.w > 0.0)) {
        bool _e72 = meshSpan(ro_1.xz, (ro_1.xz + (rd_4.xz * geo.w)));
        local = _e72;
    } else {
        local = false;
    }
    bool _e74 = local;
    mesh = _e74;
    vec2 _e78 = rnd(px_2, 6.0);
    dith = _e78.x;
    bool _e80 = mesh;
    if (!(_e80)) {
        bare = true;
        float _e94 = _group_0_binding_0_fs.cam.w;
        Hit _e97 = march(ro_1, rd_4, 0.5, ((geo.w > 0.0) ? geo.w : 60000.0), _e94, 0.9, 220);
        h = _e97;
        if ((geo.w > 0.0)) {
            bool _e104 = h.ok;
            if (!(!(_e104))) {
                float _e112 = h.t;
                bool _e115 = inMesh((ro_1.xz + (rd_4.xz * _e112)));
                local_2 = _e115;
            } else {
                local_2 = true;
            }
            bool _e117 = local_2;
            local_1 = _e117;
        } else {
            local_1 = false;
        }
        bool _e119 = local_1;
        mesh = _e119;
        bool _e120 = mesh;
        if (_e120) {
            h = Hit(geo.w, geo.w, true);
        }
    }
    float _e127 = h.t;
    vec3 p_26 = (ro_1 + (rd_4 * _e127));
    float _e131 = h.t;
    float _e136 = _group_0_binding_0_fs.amb.w;
    float fogd = exp(((-(_e131) * _e136) * exp((-(max(((0.5 * (ro_1.y + p_26.y)) - 520.0), 0.0)) / 900.0))));
    bool _e154 = h.ok;
    if (!(_e154)) {
        vec3 _e163 = skyView(normalize(vec3(rd_4.x, max(rd_4.y, 0.004), rd_4.z)));
        col = _e163;
        if ((rd_4.y < -0.0005)) {
            float t_3 = ((ro_1.y - 560.0) / -(rd_4.y));
            vec4 _e179 = _group_0_binding_0_fs.sunc;
            float _e184 = _group_0_binding_0_fs.sun.w;
            float _e191 = _group_0_binding_0_fs.sun.y;
            float _e198 = _group_0_binding_0_fs.cl.x;
            vec4 _e206 = _group_0_binding_0_fs.amb;
            vec3 g_2 = (vec3(0.16, 0.15, 0.1) * (((((_e179.xyz * _e184) * 3.6) * max(_e191, 0.0)) * (1.0 - (0.7 * _e198))) + (_e206.xyz * 1.35)));
            vec3 _e217 = sky(normalize(vec3(rd_4.x, 0.03, rd_4.z)));
            float _e224 = _group_0_binding_0_fs.amb.w;
            col = mix((_e217 * 0.85), g_2, exp((-(t_3) * _e224)));
        }
        if ((mode_1 > 0.5)) {
            local_3 = (mode_1 < 1.5);
        } else {
            local_3 = false;
        }
        bool _e235 = local_3;
        if (_e235) {
            col = vec3(-1.0, 0.0, 0.0);
        }
    } else {
        float _e241 = h.t;
        float _e245 = _group_0_binding_0_fs.cam.w;
        float foot_5 = (_e241 * _e245);
        bool _e253 = mesh;
        if (_e253) {
            bare = false;
            vec4 pix = texelFetch(_group_0_binding_14_fs, ivec2(fc.xy), 0);
            Surf _e263 = meshSurface(p_26, rd_4, foot_5, geo.xyz, pix.xyz);
            s = _e263;
            vec3 _e265 = s.n;
            vec3 _e266 = freeOrigin(p_26, _e265);
            vec3 _e268 = s.n;
            float _e272 = h.t;
            o_1 = (_e266 + (_e268 * ((foot_5 * 0.5) + (_e272 * 0.0004))));
            if ((pix.w < 0.75)) {
                bool _e284 = inCity(p_26.xz);
                local_4 = !(_e284);
            } else {
                local_4 = false;
            }
            bool _e287 = local_4;
            town = _e287;
            if ((pix.w > 0.19)) {
                local_5 = (pix.w < 0.4);
            } else {
                local_5 = false;
            }
            bool _e297 = local_5;
            leaf = _e297;
            bool _e298 = leaf;
            if (_e298) {
                vec3 _e301 = ortho(p_26.xz, 3.0);
                vec3 c_12 = (_e301 * vec3(1.24, 1.2, 0.8));
                float hi = max(c_12.x, max(c_12.y, c_12.z));
                float k_5 = ((0.6 * smoothstep(0.12, 0.3, ((hi - min(c_12.x, min(c_12.y, c_12.z))) / max(hi, 0.02)))) * step(c_12.z, c_12.y));
                vec3 _e332 = s.alb;
                vec3 _e334 = s.alb;
                s.alb = mix(_e332, (c_12 * clamp((dot(_e334, vec3(0.3, 0.6, 0.1)) / 0.06), 0.45, 1.3)), k_5);
            }
            if ((mode_1 < 0.5)) {
                local_6 = (pix.w > 0.4);
            } else {
                local_6 = false;
            }
            bool _e355 = local_6;
            if (_e355) {
                vec3 _e358 = s.alb;
                vec3 _e359 = o_1;
                vec3 _e361 = s.n;
                vec2 _e363 = rnd(px_2, 4.0);
                vec3 _e365 = flightSun(p_26.xz);
                bool _e371 = town;
                vec3 _e372 = unshade(_e358, _e359, _e361, _e363, ((pix.w > 0.75) ? FLIGHT : _e365), _e371);
                s.alb = _e372;
            }
        } else {
            float _e381 = h.t;
            float _e383 = h.a;
            Surf _e385 = surface(p_26, rd_4, ((foot_5 / max(-(rd_4.y), 0.25)) * 0.7), (_e381 - _e383));
            s = _e385;
            bare = false;
            float _e389 = h.a;
            vec3 _e393 = s.n;
            bool _e395 = inCity(p_26.xz);
            float _e403 = h.t;
            o_1 = ((ro_1 + (rd_4 * _e389)) + (_e393 * (((_e395 ? 0.06 : 1.6) + (foot_5 * 0.5)) + (_e403 * 0.0004))));
        }
        bool _e413 = mesh;
        if (!(_e413)) {
            float _e420 = _group_0_binding_0_fs.tr.w;
            local_7 = (_e420 > 0.0);
        } else {
            local_7 = true;
        }
        bool _e424 = local_7;
        if (_e424) {
            bool _e428 = inCity(p_26.xz);
            local_8 = _e428;
        } else {
            local_8 = false;
        }
        bool _e430 = local_8;
        if (_e430) {
            bool _e433 = leaf;
            if (!(_e433)) {
                local_10 = (mode_1 < 0.5);
            } else {
                local_10 = true;
            }
            bool _e440 = local_10;
            if (!(_e440)) {
                local_11 = (mode_1 > 1.5);
            } else {
                local_11 = true;
            }
            bool _e447 = local_11;
            local_9 = _e447;
        } else {
            local_9 = false;
        }
        bool _e449 = local_9;
        if (_e449) {
            vec3 _e450 = o_1;
            float _e452 = height(_e450.xz);
            float _e454 = o_1.y;
            if ((_e452 > _e454)) {
                vec3 _e458 = o_1;
                float _e460 = sdf(_e458.xz);
                local_12 = (_e460 <= 0.0);
            } else {
                local_12 = false;
            }
            bool _e464 = local_12;
            if (_e464) {
                bool _e467 = mesh;
                if (!(_e467)) {
                    vec3 _e471 = o_1;
                    bool _e473 = inCrown(_e471.xz);
                    local_14 = _e473;
                } else {
                    local_14 = true;
                }
                bool _e475 = local_14;
                local_13 = _e475;
            } else {
                local_13 = false;
            }
            bool _e477 = local_13;
            if (_e477) {
                float _e479 = o_1.y;
                float deep = (_e452 - _e479);
                bool _e481 = leaf;
                if (_e481) {
                    thruSun = exp((-(deep) * 0.45));
                    thruSky = (0.25 + (0.75 * exp((-(deep) * 0.3))));
                } else {
                    vec4 _e497 = _group_0_binding_0_fs.sun;
                    float _e502 = _group_0_binding_0_fs.sun.y;
                    vec2 q_6 = (p_26.xz + ((_e497.xz / vec2(max(_e502, 0.25))) * min(deep, 8.0)));
                    float _e513 = vnoise((q_6 * 1.3));
                    float _e521 = vnoise(((q_6 * 3.1) + vec2(7.0)));
                    thruSun = (0.06 + (0.8 * smoothstep(0.6, 0.8, ((0.55 * _e513) + (0.45 * _e521)))));
                    bool loop_init_7 = true;
                    while(true) {
                        if (!loop_init_7) {
                            int _e570 = i_1;
                            i_1 = (_e570 + 1);
                        }
                        loop_init_7 = false;
                        int _e536 = i_1;
                        if ((_e536 < 4)) {
                        } else {
                            break;
                        }
                        {
                            int _e539 = i_1;
                            int _e548 = i_1;
                            vec2 e_6 = vec2(float((((_e539 - 2 * (_e539 / 2)) == 0) ? 6 : -6)), float(((_e548 < 2) ? 6 : -6)));
                            float _e556 = open;
                            vec3 _e557 = o_1;
                            float _e560 = height((_e557.xz + e_6));
                            float _e562 = o_1.y;
                            open = (_e556 + (0.25 * step(_e560, (_e562 + 2.5))));
                        }
                    }
                    float rim = smoothstep(0.3, 2.5, deep);
                    float _e575 = thruSun;
                    thruSun = mix(1.0, _e575, rim);
                    float _e578 = open;
                    thruSky = mix(1.0, (0.38 + (0.42 * _e578)), rim);
                }
                float _e586 = o_1.x;
                float _e590 = o_1.z;
                o_1 = vec3(_e586, (_e452 + 0.1), _e590);
            }
        }
        vec2 _e593 = rnd(px_2, 2.0);
        vec2 _e595 = rnd(px_2, 3.0);
        if ((mode_1 > 0.5)) {
            local_15 = (mode_1 < 1.5);
        } else {
            local_15 = false;
        }
        bool _e603 = local_15;
        if (_e603) {
            float _e612 = _group_0_binding_0_fs.sol.z;
            float H_1 = (((_e593.x * 2.0) - 1.0) * _e612);
            vec3 _e614 = sunAt(H_1);
            vec3 _e618 = s.n;
            if ((dot(_e614, _e618) > 0.0)) {
                vec3 _e622 = o_1;
                float _e625 = visible(_e622, _e614, 9000.0, 110);
                v = _e625;
            }
            float _e626 = v;
            if ((_e626 > 0.0)) {
                bool _e631 = town;
                local_16 = _e631;
            } else {
                local_16 = false;
            }
            bool _e633 = local_16;
            if (_e633) {
                float _e634 = v;
                vec3 _e635 = o_1;
                float _e637 = meshVisible(_e635, _e614, _e595.y);
                v = (_e634 * _e637);
            }
            vec3 _e640 = s.n;
            float shade = (0.55 + (0.45 * dot(_e640, vec3(-0.5263158, 0.7894737, 0.3157895))));
            float _e650 = v;
            vec3 _e652 = s.alb;
            col = vec3(_e650, (shade * mix(1.0, (0.72 + dot(_e652, vec3(0.5))), 0.6)), fogd);
        } else {
            float _e669 = _group_0_binding_0_fs.sun.w;
            if ((_e669 > 0.0)) {
                float rr = (0.0047 * sqrt(_e593.x));
                vec4 _e678 = _group_0_binding_0_fs.sun;
                vec4 _e682 = _group_0_binding_0_fs.sun;
                vec3 _e696 = basis(_e682.xyz, vec3((rr * cos((6.2831855 * _e593.y))), (rr * sin((6.2831855 * _e593.y))), 0.0));
                vec3 sd = normalize((_e678.xyz + _e696));
                vec3 _e700 = s.n;
                nl = dot(_e700, sd);
                bool _e703 = leaf;
                if (_e703) {
                    float _e704 = nl;
                    nl = ((_e704 + 0.35) / 1.35);
                }
                float _e709 = nl;
                if ((_e709 > 0.0)) {
                    vec4 _e714 = _group_0_binding_0_fs.sunc;
                    float _e719 = _group_0_binding_0_fs.sun.w;
                    float _e723 = nl;
                    float _e725 = thruSun;
                    float _e727 = cloudShadow(p_26);
                    direct = (((((_e714.xyz * _e719) * 3.6) * _e723) * _e725) * _e727);
                    float _e730 = direct.x;
                    if ((_e730 > 0.002)) {
                        vec3 _e733 = direct;
                        vec3 _e734 = o_1;
                        float _e737 = visible(_e734, sd, 16000.0, 110);
                        direct = (_e733 * _e737);
                    }
                    float _e740 = direct.x;
                    if ((_e740 > 0.002)) {
                        bool _e745 = town;
                        local_17 = _e745;
                    } else {
                        local_17 = false;
                    }
                    bool _e747 = local_17;
                    if (_e747) {
                        vec3 _e748 = direct;
                        vec3 _e749 = o_1;
                        float _e751 = meshVisible(_e749, sd, _e595.y);
                        direct = (_e748 * _e751);
                    }
                }
            }
            float ph = (6.2831855 * _e595.y);
            float sr = sqrt(_e595.x);
            vec3 _e759 = s.n;
            vec3 _e771 = basis(_e759, vec3((sr * cos(ph)), (sr * sin(ph)), sqrt(max((1.0 - _e595.x), 0.0))));
            vec3 _e773 = o_1;
            Hit _e779 = march(_e773, _e771, 0.05, 260.0, 0.02, 2.0, 40);
            if (_e779.ok) {
                vec3 _e781 = o_1;
                vec3 gp = (_e781 + (_e771 * _e779.t));
                vec3 _e787 = ortho(gp.xz, 8.0);
                vec4 _e793 = _group_0_binding_0_fs.sunc;
                float _e798 = _group_0_binding_0_fs.sun.w;
                float _e805 = _group_0_binding_0_fs.sun.y;
                vec4 _e813 = _group_0_binding_0_fs.amb;
                ind = (min(_e787, vec3(0.35)) * ((((_e793.xyz * _e798) * 0.9) * max((_e805 + 0.15), 0.0)) + (_e813.xyz * 0.5)));
            } else {
                vec3 _e825 = sky(vec3(_e771.x, max(_e771.y, 0.02), _e771.z));
                vec4 _e830 = _group_0_binding_0_fs.cl3_;
                float _e835 = _group_0_binding_0_fs.cl.x;
                float _e839 = _group_0_binding_0_fs.cl.x;
                ind = (mix((_e825 * 1.35), _e830.xyz, (_e835 * _e839)) * ((_e771.y > 0.0) ? 1.0 : 0.35));
            }
            vec3 _e849 = ind;
            vec4 _e852 = _group_0_binding_0_fs.amb;
            vec4 _e861 = _group_0_binding_0_fs.cl3_;
            ind = min(_e849, (((_e852.xyz * 3.5) + vec3(0.02)) + _e861.xyz));
            vec3 _e865 = ind;
            vec3 _e866 = ind;
            ind = mix(_e865, vec3(dot(_e866, vec3(0.3, 0.5, 0.2))), 0.42);
            vec3 _e875 = ind;
            float _e876 = thruSky;
            ind = (_e875 * _e876);
            vec3 _e879 = s.alb;
            vec3 _e880 = direct;
            vec3 _e881 = ind;
            vec3 _e885 = s.emi;
            col = ((_e879 * (_e880 + _e881)) + _e885);
            float _e888 = s.water;
            if ((_e888 > 0.01)) {
                float _e897 = vnoise(((p_26.xz * 0.45) + vec2(3.0)));
                float _e906 = vnoise(((p_26.zx * 0.45) + vec2(9.0)));
                vec3 m_2 = ((vec3((_e897 - 0.5), 0.0, (_e906 - 0.5)) * 0.05) * clamp((2.0 - foot_5), 0.1, 1.0));
                vec3 wn = normalize((vec3(0.0, 1.0, 0.0) + m_2));
                vec3 rf_2 = reflect(rd_4, wn);
                float fr_1 = (0.02 + (0.98 * pow((1.0 - max(-(dot(rd_4, wn)), 0.0)), 5.0)));
                vec3 _e945 = sky(normalize(vec3(rf_2.x, max(rf_2.y, 0.02), rf_2.z)));
                refl = _e945;
                vec3 _e947 = refl;
                vec3 _e948 = direct;
                vec4 _e953 = _group_0_binding_0_fs.sun;
                refl = (_e947 + (((_e948 * 0.35) * pow(max(dot(rf_2, _e953.xyz), 0.0), 350.0)) * 30.0));
                vec3 _e964 = col;
                vec3 _e969 = direct;
                vec3 _e970 = ind;
                vec3 _e975 = refl;
                float _e979 = s.water;
                col = mix(_e964, (((vec3(0.018, 0.045, 0.05) * (_e969 + _e970)) * 1.2) + (_e975 * fr_1)), _e979);
            }
            vec3 _e986 = sky(normalize(vec3(rd_4.x, 0.03, rd_4.z)));
            vec3 air = (_e986 * 0.85);
            if ((fogd < 0.985)) {
                float _e994 = h.t;
                float _e999 = cloudShadow((ro_1 + (rd_4 * (_e994 * _e595.x))));
                sh = _e999;
            }
            vec4 _e1002 = _group_0_binding_0_fs.cl3_;
            float _e1006 = sh;
            float _e1013 = _group_0_binding_0_fs.cl.x;
            float _e1019 = _group_0_binding_0_fs.cl.x;
            vec3 _e1025 = col;
            col = mix(mix((_e1002.xyz * 0.55), air, (mix(0.45, 1.0, _e1006) * (1.0 - ((0.6 * _e1013) * _e1019)))), _e1025, fogd);
        }
    }
    vec3 _e1027 = col;
    col = min(_e1027, vec3(40.0));
    float _e1039 = _group_0_binding_0_fs.pcam.w;
    if ((_e1039 > 0.5)) {
        float _e1045 = _group_0_binding_0_fs.res.z;
        if ((_e1045 > 0.5)) {
            vec4 _e1051 = _group_0_binding_0_fs.res;
            vec2 huv = (fc.xy / _e1051.xy);
            vec4 hv = textureLod(_group_0_binding_8_fs, vec2(huv), 0.0);
            hist = hv.xyz;
            n = hv.w;
        } else {
            d = rd_4;
            bool _e1062 = h.ok;
            if (_e1062) {
                vec4 _e1065 = _group_0_binding_0_fs.pcam;
                d = (p_26 - _e1065.xyz);
            }
            vec3 _e1068 = d;
            vec4 _e1071 = _group_0_binding_0_fs.pfw;
            float z_1 = dot(_e1068, _e1071.xyz);
            vec3 _e1074 = d;
            vec4 _e1077 = _group_0_binding_0_fs.prx;
            float _e1083 = _group_0_binding_0_fs.prx.w;
            vec3 _e1085 = d;
            vec4 _e1088 = _group_0_binding_0_fs.puy;
            float _e1094 = _group_0_binding_0_fs.puy.w;
            vec2 q_7 = (vec2((dot(_e1074, _e1077.xyz) * _e1083), (dot(_e1085, _e1088.xyz) * _e1094)) / vec2(max(z_1, 0.001)));
            vec4 _e1115 = _group_0_binding_0_fs.res;
            vec2 huv_1 = (((vec2(q_7.x, -(q_7.y)) * 0.5) + vec2(0.5)) + ((vec2(0.5) - _e9) / _e1115.xy));
            if ((z_1 > 0.0)) {
                local_18 = (max(abs(q_7.x), abs(q_7.y)) < 1.0);
            } else {
                local_18 = false;
            }
            bool _e1131 = local_18;
            if (_e1131) {
                vec4 _e1132 = history(huv_1);
                vec4 _e1136 = textureLod(_group_0_binding_9_fs, vec2(huv_1), 0.0);
                float ht = _e1136.x;
                vec3 _e1138 = d;
                bool _e1141 = h.ok;
                float dist = (_e1141 ? length(_e1138) : 60000.0);
                if ((abs((ht - dist)) < (1.5 + (dist * 0.03)))) {
                    hist = _e1132.xyz;
                    n = _e1132.w;
                }
            }
        }
    }
    float _e1153 = n;
    float _e1157 = _group_0_binding_0_fs.pfw.w;
    n = min(_e1153, _e1157);
    vec3 _e1161 = hist;
    vec3 _e1162 = col;
    float _e1163 = n;
    float _e1169 = n;
    out_.col = vec4(mix(_e1161, _e1162, (1.0 / (_e1163 + 1.0))), (_e1169 + 1.0));
    float _e1175 = h.t;
    out_.dist = _e1175;
    FOut _e1176 = out_;
    _fs2p_location0 = _e1176.col;
    _fs2p_location1 = _e1176.dist;
    return;
}

