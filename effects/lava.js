import { defineEffect, range, color } from '../lib/core.js';
import { shaderParts } from '../lib/shader.js';

const FRAG = `
uniform float count, size, merge, wobble; uniform vec3 hot, cool, ground;
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float map(vec2 p, vec2 m){
  float d = length(p - m) - size * .8;
  for (int i = 0; i < 16; i++){
    if (float(i) >= count) break;
    float f = float(i), s = .35 + .3 * hash(vec2(f, 3.));
    vec2 c = vec2(sin(uTime * s + f * 2.4) * .62 + .12 * sin(uTime * .9 + f), cos(uTime * s * 1.2 + f * 1.7) * .4);
    c.x *= min(1., uRes.x / uRes.y / 1.5); // stay on tall, narrow screens
    d = smin(d, length(p - c) - size * (.5 + .8 * hash(vec2(f, 9.))), merge);
  }
  return d + wobble * .05 * sin(p.x * 14. + uTime * 2.) * sin(p.y * 13. - uTime * 1.6);
}
void main(){
  vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y, m = (uMouse - .5 * uRes) / uRes.y;
  float d = map(p, m), e = .004, w = 1.5 / uRes.y;
  vec2 g = vec2(map(p + vec2(e, 0), m) - d, map(p + vec2(0, e), m) - d) / e;
  float depth = clamp(-d / (size * 1.1), 0., 1.), z = sqrt(1. - pow(1. - depth, 2.));
  vec3 n = normalize(vec3(g * (1. - z), z + .12));
  vec3 c = mix(cool, hot, smoothstep(-.5, .6, p.y + n.y * .45));
  c *= .5 + .65 * max(dot(n, normalize(vec3(-.4, .7, .6))), 0.);
  c += pow(max(dot(n, normalize(vec3(-.35, .65, .68))), 0.), 70.) * .85;
  c += pow(1. - z, 3.) * hot * .45;
  vec3 bg = ground + hot * .16 * exp(-max(d, 0.) * 7.);
  outColor = vec4(mix(bg, c, smoothstep(w, -w, d)), 1.);
}`;
export default defineEffect({
  id: 'lava', name: 'Lava', group: 'Liquid', stack: 'GLSL',
  blurb: 'Blobs that merge and split. You are holding one of them.',
  params: [range('count', 'Blobs', 1, 16, 8, 1), range('size', 'Size', 0.04, 0.25, 0.12, 0.005), range('merge', 'Stickiness', 0.01, 0.6, 0.24, 0.01),
    range('wobble', 'Wobble', 0, 1, 0.12, 0.02), range('speed', 'Speed', 0, 4, 1, 0.1),
    color('hot', 'Top', '#ff8a3d'), color('cool', 'Bottom', '#d01f5b'), color('ground', 'Ground', '#170b1c')],
  create: (host, params) => shaderParts(host, params, FRAG),
});
