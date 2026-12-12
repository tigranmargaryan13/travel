// Shared GLSL snippets (written for this project).
export const NOISE = /* glsl */ `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1,0)), u.x), mix(hash12(i + vec2(0,1)), hash12(i + vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){ float a = .5, s = 0.; for(int i = 0; i < 4; i++){ s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
// Animated cellular edges -> caustic web
float cellEdge(vec2 p, float t){
  vec2 i = floor(p), f = fract(p);
  float d1 = 8., d2 = 8.;
  for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++){
    vec2 g = vec2(float(x), float(y));
    vec2 o = hash22(i + g);
    o = .5 + .42 * sin(t + 6.2831 * o);
    float d = length(g + o - f);
    if(d < d1){ d2 = d1; d1 = d; } else if(d < d2){ d2 = d; }
  }
  return d2 - d1;
}
float caustics(vec2 p, float t){
  float a = 1. - smoothstep(0.0, 0.16, cellEdge(p, t));
  float b = 1. - smoothstep(0.0, 0.16, cellEdge(p * 1.37 + 3.1, t * 1.21 + 1.7));
  return a * .6 + b * .5 + a * b * 1.2;
}
`;

export const SKY = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;
uniform float uUnder;
uniform vec3 uDeepTop;
vec3 skyColor(vec3 d){
  float h = clamp(d.y, 0., 1.);
  vec3 c = mix(uSkyHorizon, uSkyTop, pow(h, .45));
  float s = max(dot(d, uSunDir), 0.);
  c += uSunColor * (pow(s, 6.) * .22 + pow(s, 48.) * .45);
  return c;
}
float fogFactor(float dist, float k){ float f = uFogDensity * dist * k; return 1. - exp(-f * f); }
`;
