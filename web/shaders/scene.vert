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


bool inCity(vec2 p) {
    return (max(abs(p.x), abs(p.y)) < 4096.0);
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

vec3 basis(vec3 n_1, vec3 d_2) {
    float s_5 = ((n_1.z < 0.0) ? -1.0 : 1.0);
    float a_3 = (-1.0 / (s_5 + n_1.z));
    float b_3 = ((n_1.x * n_1.y) * a_3);
    return (((d_2.x * vec3((1.0 + (((s_5 * n_1.x) * n_1.x) * a_3)), (s_5 * b_3), (-(s_5) * n_1.x))) + (d_2.y * vec3(b_3, (s_5 + ((n_1.y * n_1.y) * a_3)), -(n_1.y)))) + (d_2.z * n_1));
}

float vnoise(vec2 p_11) {
    vec2 i_7 = floor(p_11);
    vec2 f = fract(p_11);
    vec2 w = ((f * f) * (vec2(3.0) - (2.0 * f)));
    vec2 _e10 = hash2_(i_7);
    vec2 _e16 = hash2_((i_7 + vec2(1.0, 0.0)));
    vec2 _e24 = hash2_((i_7 + vec2(0.0, 1.0)));
    vec2 _e30 = hash2_((i_7 + vec2(1.0, 1.0)));
    return mix(mix(_e10.x, _e16.x, w.x), mix(_e24.x, _e30.x, w.x), w.y);
}

float remap(float v_1, float a_1, float b_1) {
    return clamp(((v_1 - a_1) / (b_1 - a_1)), 0.0, 1.0);
}

vec3 yearColor(float y) {
    if ((y < 2.0)) {
        return vec3(0.35);
    }
    float t_2 = (clamp(((y - 90.0) / 130.0), 0.0, 1.0) * 5.0);
    vec3 a_4 = vec3(0.36, 0.03, 0.1);
    vec3 b_4 = vec3(0.78, 0.16, 0.08);
    vec3 c_3 = vec3(0.95, 0.52, 0.1);
    vec3 d_9 = vec3(0.9, 0.82, 0.42);
    vec3 e = vec3(0.2, 0.58, 0.6);
    vec3 f_1 = vec3(0.07, 0.2, 0.55);
    if ((t_2 < 1.0)) {
        return mix(a_4, b_4, t_2);
    }
    if ((t_2 < 2.0)) {
        return mix(b_4, c_3, (t_2 - 1.0));
    }
    if ((t_2 < 3.0)) {
        return mix(c_3, d_9, (t_2 - 2.0));
    }
    if ((t_2 < 4.0)) {
        return mix(d_9, e, (t_2 - 3.0));
    }
    return mix(e, f_1, (t_2 - 4.0));
}

void main() {
    uint i = uint(gl_VertexID);
    VOut o = VOut(vec4(0.0));
    o.pos = vec4(float(((int((i & 1u)) * 4) - 1)), float(((int((i >> 1u)) * 4) - 1)), 0.0, 1.0);
    VOut _e22 = o;
    gl_Position = _e22.pos;
    return;
}

