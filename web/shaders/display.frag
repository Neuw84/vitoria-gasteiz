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
layout(std140) uniform Disp_block_0Fragment { Disp _group_0_binding_0_fs; };

uniform highp sampler2D _group_0_binding_1_fs;

uniform highp sampler2D _group_0_binding_2_fs;

layout(location = 0) out vec4 _fs2p_location0;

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
    vec4 fc = gl_FragCoord;
    vec2 uv = vec2(0.0);
    vec3 c = vec3(0.0);
    vec3 o_1 = vec3(0.0);
    bool local = false;
    vec4 _e4 = _group_0_binding_0_fs.b;
    uv = (fc.xy / _e4.xy);
    float _e11 = _group_0_binding_0_fs.a.z;
    if ((_e11 > 0.5)) {
        float _e16 = uv.y;
        uv.y = (1.0 - _e16);
    }
    vec2 px = (vec2(1.0) / vec2(uvec2(textureSize(_group_0_binding_1_fs, 0).xy)));
    vec2 _e28 = uv;
    vec4 _e30 = textureLod(_group_0_binding_1_fs, vec2(_e28), 0.0);
    c = _e30.xyz;
    float _e37 = _group_0_binding_0_fs.a.x;
    if ((_e37 > 0.5)) {
        float _e45 = _group_0_binding_0_fs.a.x;
        local = (_e45 < 1.5);
    } else {
        local = false;
    }
    bool _e49 = local;
    if (_e49) {
        float _e51 = c.x;
        if ((_e51 < -0.01)) {
            float _e63 = uv.y;
            o_1 = mix(vec3(0.8, 0.84, 0.88), vec3(0.55, 0.66, 0.78), (1.0 - _e63));
        } else {
            float _e72 = c.x;
            float _e76 = _group_0_binding_0_fs.a.w;
            vec3 _e80 = heat(((_e72 * _e76) / 15.3));
            float _e82 = c.y;
            float _e85 = c.z;
            o_1 = mix(vec3(0.78, 0.83, 0.87), (_e80 * _e82), _e85);
        }
    } else {
        vec2 _e89 = uv;
        vec4 _e95 = textureLod(_group_0_binding_1_fs, vec2((_e89 + vec2(px.x, 0.0))), 0.0);
        vec2 _e99 = uv;
        vec4 _e105 = textureLod(_group_0_binding_1_fs, vec2((_e99 - vec2(px.x, 0.0))), 0.0);
        vec2 _e110 = uv;
        vec4 _e116 = textureLod(_group_0_binding_1_fs, vec2((_e110 + vec2(0.0, px.y))), 0.0);
        vec2 _e121 = uv;
        vec4 _e127 = textureLod(_group_0_binding_1_fs, vec2((_e121 - vec2(0.0, px.y))), 0.0);
        vec3 b = (0.25 * (((_e95.xyz + _e105.xyz) + _e116.xyz) + _e127.xyz));
        vec3 _e132 = c;
        vec3 _e133 = c;
        vec3 _e137 = c;
        vec3 _e140 = c;
        c = max((_e132 + clamp(((_e133 - b) * 0.35), (-0.15 * _e137), (0.15 * _e140))), vec3(0.0));
        vec2 _e150 = uv;
        vec4 k = textureLod(_group_0_binding_2_fs, vec2(_e150), 0.0);
        vec3 _e153 = c;
        c = ((_e153 * k.w) + k.xyz);
        vec3 _e158 = c;
        float _e162 = _group_0_binding_0_fs.a.y;
        vec3 _e164 = tone((_e158 * _e162));
        o_1 = pow(_e164, vec3(0.45454547));
    }
    float n = (fract((52.982918 * fract(dot(fc.xy, vec2(0.06711056, 0.00583715))))) - 0.5);
    vec3 _e179 = o_1;
    _fs2p_location0 = vec4((_e179 + vec3((n / 255.0))), 1.0);
    return;
}

