import { defineEffect, range } from '../lib/core.js';
import { shaderParts } from '../lib/shader.js';

const FRAG = `
uniform float lines, amplitude, frequency, split, thickness;
void main(){
  vec2 p = (gl_FragCoord.xy * 2. - uRes) / uRes.y, m = (uMouse * 2. - uRes) / uRes.y; vec3 c = vec3(0.);
  float near = exp(-pow(p.x - m.x, 2.) * 2.5);
  for (int i = 0; i < 12; i++){
    if (float(i) >= lines) break;
    float f = float(i) / max(lines, 1.);
    for (int k = 0; k < 3; k++){
      float s = (float(k) - 1.) * split * (1. + near * 1.5);
      float y = sin(p.x * frequency * (1. + f * .25) + uTime * (1. + f * .6) + s + f * 2.6) * amplitude * (1. - f * .55) * (.35 + .65 * cos(p.x * .7));
      y += (m.y - y) * near * .55;
      c[k] += thickness * .006 / (abs(p.y - y) + .0015) * (1. - f * .6);
    }
  }
  outColor = vec4(1. - exp(-c * .9), 1.);
}`;
export default defineEffect({
  id: 'wave', name: 'Prism wave', group: 'Light', stack: 'GLSL',
  blurb: 'White lines that split into colour. The pointer plucks them.',
  params: [range('lines', 'Lines', 1, 12, 4, 1), range('amplitude', 'Height', 0, 1.2, 0.5, 0.02), range('frequency', 'Waves', 0.3, 8, 1.7, 0.1),
    range('split', 'Colour split', 0, 1, 0.16, 0.01), range('thickness', 'Thickness', 0.2, 5, 1.2, 0.1), range('speed', 'Speed', 0, 5, 1, 0.1)],
  create: (host, params) => shaderParts(host, params, FRAG),
});
