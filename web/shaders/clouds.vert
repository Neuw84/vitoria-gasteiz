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

float remap(float v, float a_1, float b_1) {
    return clamp(((v - a_1) / (b_1 - a_1)), 0.0, 1.0);
}

float hg(float mu, float g) {
    return ((0.0795775 * (1.0 - (g * g))) / pow(((1.0 + (g * g)) - ((2.0 * g) * mu)), 1.5));
}

void main() {
    uint i = uint(gl_VertexID);
    VOut o = VOut(vec4(0.0));
    o.pos = vec4(float(((int((i & 1u)) * 4) - 1)), float(((int((i >> 1u)) * 4) - 1)), 0.0, 1.0);
    VOut _e22 = o;
    gl_Position = _e22.pos;
    return;
}

