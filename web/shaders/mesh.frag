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
struct Tile {
    vec4 o;
};
struct MOut {
    vec4 pos;
    vec3 d;
    vec2 uv;
    vec3 n;
};
struct GOut {
    vec4 alb;
    vec4 geo;
};
const vec2 REG_MIN = vec2(-20096.0, -22864.0);

layout(std140) uniform Tile_block_0Fragment { Tile _group_0_binding_20_fs; };

uniform highp sampler2D _group_0_binding_21_fs;

smooth in vec3 _vs2fs_location0;
smooth in vec2 _vs2fs_location1;
smooth in vec3 _vs2fs_location2;
layout(location = 0) out vec4 _fs2p_location0;
layout(location = 1) out vec4 _fs2p_location1;

bool inCity(vec2 p_1) {
    return (max(abs(p_1.x), abs(p_1.y)) < 4096.0);
}

vec2 hash2_(vec2 p_8) {
    vec3 q_1 = vec3(0.0);
    q_1 = fract((vec3(p_8.xyx) * vec3(0.1031, 0.103, 0.0973)));
    vec3 _e10 = q_1;
    vec3 _e11 = q_1;
    vec3 _e12 = q_1;
    q_1 = (_e10 + vec3(dot(_e11, (_e12.yzx + vec3(33.33)))));
    vec3 _e20 = q_1;
    vec3 _e22 = q_1;
    vec3 _e25 = q_1;
    return fract(((_e20.xx + _e22.yz) * _e25.zy));
}

vec3 basis(vec3 n_1, vec3 d_1) {
    float s_1 = ((n_1.z < 0.0) ? -1.0 : 1.0);
    float a_2 = (-1.0 / (s_1 + n_1.z));
    float b_2 = ((n_1.x * n_1.y) * a_2);
    return (((d_1.x * vec3((1.0 + (((s_1 * n_1.x) * n_1.x) * a_2)), (s_1 * b_2), (-(s_1) * n_1.x))) + (d_1.y * vec3(b_2, (s_1 + ((n_1.y * n_1.y) * a_2)), -(n_1.y)))) + (d_1.z * n_1));
}

float vnoise(vec2 p_9) {
    vec2 i_3 = floor(p_9);
    vec2 f = fract(p_9);
    vec2 w = ((f * f) * (vec2(3.0) - (2.0 * f)));
    vec2 _e10 = hash2_(i_3);
    vec2 _e16 = hash2_((i_3 + vec2(1.0, 0.0)));
    vec2 _e24 = hash2_((i_3 + vec2(0.0, 1.0)));
    vec2 _e30 = hash2_((i_3 + vec2(1.0, 1.0)));
    return mix(mix(_e10.x, _e16.x, w.x), mix(_e24.x, _e30.x, w.x), w.y);
}

float remap(float v_1, float a_1, float b_1) {
    return clamp(((v_1 - a_1) / (b_1 - a_1)), 0.0, 1.0);
}

void main() {
    MOut v = MOut(gl_FragCoord, _vs2fs_location0, _vs2fs_location1, _vs2fs_location2);
    vec4 _e5 = texture(_group_0_binding_21_fs, vec2(v.uv), -0.4);
    float _e10 = _group_0_binding_20_fs.o.w;
    GOut _tmp_return = GOut(vec4(_e5.xyz, (1.5 - (0.5 * abs(_e10)))), vec4(normalize((v.n + vec3(0.0, 1e-5, 0.0))), length(v.d)));
    _fs2p_location0 = _tmp_return.alb;
    _fs2p_location1 = _tmp_return.geo;
    return;
}

