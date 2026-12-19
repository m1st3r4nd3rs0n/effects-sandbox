import { defineEffect, range } from '../lib/core.js';
import { shaderParts } from '../lib/shader.js';

const FRAG = `
uniform float shift, lens, blocks, rate, scan;
void main(){
  vec2 uv = gl_FragCoord.xy / uRes, m = uMouse / uRes; float a = uRes.x / uRes.y;
  float near = exp(-dot((uv - m) * vec2(a, 1.), (uv - m) * vec2(a, 1.)) / (lens * lens));
  float t = floor(uTime * 9.), on = step(1. - rate, hash(vec2(t, 1.)));
  float row = floor(uv.y * blocks + hash(vec2(t, 4.)) * 9.), jump = (hash(vec2(row, t)) - .5) * step(.72, hash(vec2(row, t + 3.))) * on;
  uv.x += jump * .16;
  vec2 s = clamp(uVel, -2., 2.) * near * .06 * shift + vec2(jump * .12 + .0025 * shift * near, 0.);
  uv -= clamp(uVel, -2., 2.) * near * .05 * shift;
  vec3 c = vec3(texture(uImage, cover(uv + s)).r, texture(uImage, cover(uv)).g, texture(uImage, cover(uv - s)).b);
  c *= 1. - scan * .5 * (.5 + .5 * sin(gl_FragCoord.y / uPx * 2.1));
  outColor = vec4(c, 1.);
}`;
export default defineEffect({
  id: 'glitch', name: 'Glitch', group: 'Picture', stack: 'GLSL', usesImage: true,
  blurb: 'Colour channels tear apart where you move fast.',
  params: [range('shift', 'Tear', 0, 4, 1.4, 0.1), range('lens', 'Reach', 0.1, 1.5, 0.45, 0.05), range('rate', 'Bursts', 0, 1, 0.16, 0.02),
    range('blocks', 'Slices', 4, 80, 26, 1), range('scan', 'Scan lines', 0, 1, 0.25, 0.05)],
  create: (host, params) => shaderParts(host, params, FRAG, { image: true }),
});
