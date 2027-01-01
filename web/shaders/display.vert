#version 300 es

precision highp float;
precision highp int;

struct Disp {
    vec4 a;
    vec4 b;
};
struct VOut {
    vec4 pos;
};

vec3 heat(float t) {
    vec3 c0_ = vec3(0.13, 0.07, 0.28);
    vec3 c1_ = vec3(0.42, 0.12, 0.43);
    vec3 c2_ = vec3(0.8, 0.28, 0.33);
    vec3 c3_ = vec3(0.97, 0.58, 0.22);
    vec3 c4_ = vec3(0.99, 0.93, 0.62);
    float x_1 = (clamp(t, 0.0, 1.0) * 4.0);
    if ((x_1 < 1.0)) {
        return mix(c0_, c1_, x_1);
    }
    if ((x_1 < 2.0)) {
        return mix(c1_, c2_, (x_1 - 1.0));
    }
    if ((x_1 < 3.0)) {
        return mix(c2_, c3_, (x_1 - 2.0));
    }
    return mix(c3_, c4_, (x_1 - 3.0));
}

vec3 tone(vec3 x) {
    return clamp(((x * ((2.51 * x) + vec3(0.03))) / ((x * ((2.43 * x) + vec3(0.59))) + vec3(0.14))), vec3(0.0), vec3(1.0));
}

void main() {
    uint i = uint(gl_VertexID);
    VOut o = VOut(vec4(0.0));
    o.pos = vec4(float(((int((i & 1u)) * 4) - 1)), float(((int((i >> 1u)) * 4) - 1)), 0.0, 1.0);
    VOut _e22 = o;
    gl_Position = _e22.pos;
    return;
}

