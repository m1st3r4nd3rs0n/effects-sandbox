import { defineEffect, range, color } from '../lib/core.js';
import { shaderParts } from '../lib/shader.js';

const FRAG = `
uniform float height, folds, glow, grain; uniform vec3 low, mid, high;
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; float a = uRes.x / uRes.y, pull = (uMouse.x / uRes.x - .5) * .5;
  vec3 c = mix(vec3(.012, .02, .05), vec3(.03, .05, .11), uv.y);
  c += step(.9975, hash(floor(gl_FragCoord.xy / uPx / 2.))) * .5 * uv.y;
  for (int i = 0; i < 4; i++){
    float f = float(i), x = uv.x * a * folds * (.6 + f * .22) + f * 7. + pull * (f + 1.);
    float base = .22 + f * .1 + .2 * (fbm(vec2(x * .6, uTime * .12 + f)) - .5) + (uMouse.y / uRes.y - .5) * .12;
    float ray = .45 + .75 * noise(vec2(x * 9. + uTime * .5, uTime * .25 + f)), y = uv.y - base;
    float v = smoothstep(-.02, .03, y) * exp(-max(y, 0.) / (height * ray));
    c += mix(mix(low, mid, smoothstep(0., .22, y)), high, smoothstep(.16, .5, y)) * v * glow * (.5 + .5 * ray) * .55;
  }
  c += (hash(gl_FragCoord.xy + fract(uTime)) - .5) * grain * .2;
  outColor = vec4(1. - exp(-c * 1.35), 1.);
}`;
export default defineEffect({
  id: 'aurora', name: 'Aurora', group: 'Light', stack: 'GLSL',
  blurb: 'Northern lights for a quiet page background.',
  params: [range('height', 'Height', 0.05, 0.6, 0.24, 0.01), range('folds', 'Folds', 0.5, 5, 1.6, 0.1), range('glow', 'Glow', 0.2, 2.5, 1.1, 0.05),
    range('speed', 'Speed', 0, 5, 1.2, 0.1), range('grain', 'Grain', 0, 1, 0.15, 0.05),
    color('low', 'Base', '#3dffa2'), color('mid', 'Middle', '#27a7d8'), color('high', 'Top', '#8d3bd1')],
  create: (host, params) => shaderParts(host, params, FRAG),
});
