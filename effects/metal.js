import { defineEffect, range, color } from '../lib/core.js';
import { shaderParts } from '../lib/shader.js';

const FRAG = `
uniform float scale, warp, bands, gloss; uniform vec3 tint;
// Two smooth octaves only: fine noise would look like static, not metal.
float soft(vec2 p){ return noise(p) * .68 + noise(p * 1.9 + 7.3) * .32; }
float field(vec2 p){
  vec2 q = vec2(soft(p + uTime * .16), soft(p + vec2(5.2, 1.3) - uTime * .13));
  return soft(p + q * warp);
}
void main(){
  vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y * scale, m = (uMouse - .5 * uRes) / uRes.y * scale;
  vec2 d = p - m; p -= d * .55 * exp(-dot(d, d) * 5. / scale);
  float e = .012, h = field(p);
  vec2 g = vec2(field(p + vec2(e, 0)) - h, field(p + vec2(0, e)) - h) / e;
  vec3 n = normalize(vec3(-g * gloss, 1.));
  float r = n.y * .5 + .5 + n.x * .25;
  float s = .5 + .5 * sin(r * bands + h * 6.);
  vec3 c = mix(vec3(.02, .024, .036), vec3(1.), pow(s, 2.6)) * tint;
  c += tint * .16 * (n.y * .5 + .5);
  c += pow(max(dot(n, normalize(vec3(.35, .7, .6))), 0.), 40.) * .9;
  outColor = vec4(c, 1.);
}`;
export default defineEffect({
  id: 'metal', name: 'Liquid metal', group: 'Liquid', stack: 'GLSL',
  blurb: 'Molten chrome that bulges towards the pointer.',
  params: [range('scale', 'Scale', 0.6, 5, 1.9, 0.1), range('warp', 'Warp', 0, 5, 1.8, 0.1), range('bands', 'Reflections', 2, 30, 15, 0.5),
    range('gloss', 'Depth', 0.2, 3, 0.8, 0.05), range('speed', 'Speed', 0, 4, 1, 0.1), color('tint', 'Tint', '#c9d3ea')],
  create: (host, params) => shaderParts(host, params, FRAG, { scale: 0.75 }),
});
