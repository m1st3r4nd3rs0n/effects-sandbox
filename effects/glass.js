import { defineEffect, range, color } from '../lib/core.js';
import { shaderParts } from '../lib/shader.js';

const FRAG = `
uniform float width, height, radius, bevel, refraction, dispersion, frost, tintAmount; uniform vec3 tint;
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 pic(vec2 px){ return texture(uImage, cover(px / uRes)).rgb; }
vec3 soft(vec2 px){
  if (frost < .01) return pic(px);
  vec3 s = vec3(0.); float r = frost * 14. * uPx, a = hash(gl_FragCoord.xy) * 6.283;
  for (int i = 0; i < 14; i++){ float f = float(i); s += pic(px + vec2(cos(a + f * 2.4), sin(a + f * 2.4)) * r * sqrt((f + .5) / 14.)); }
  return s / 14.;
}
void main(){
  vec2 px = gl_FragCoord.xy, b = vec2(width, height) * .5 * uPx, p = px - uMouse;
  float r = min(radius * uPx, min(b.x, b.y)), d = box(p, b, r), e = uPx;
  vec3 bg = pic(px) * (1. - .34 * exp(-max(box(p + vec2(0., 14. * uPx), b, r), 0.) / (26. * uPx)));
  vec2 n = vec2(box(p + vec2(e, 0), b, r) - box(p - vec2(e, 0), b, r), box(p + vec2(0, e), b, r) - box(p - vec2(0, e), b, r));
  n /= max(length(n), 1e-4);
  // Curved rim: light bends hard at the edge and not at all in the flat middle.
  float rim = 1. - clamp(-d / (bevel * uPx), 0., 1.), bend = 1. - sqrt(max(1. - rim * rim, 0.));
  vec2 off = -n * bend * refraction * uPx;
  vec3 c = vec3(soft(px + off * (1. + dispersion)).r, soft(px + off).g, soft(px + off * (1. - dispersion)).b);
  c = mix(c, tint, tintAmount);
  float light = dot(n, normalize(vec2(-.6, .8)));
  c += (pow(max(light, 0.), 3.) * .75 + pow(max(-light, 0.), 4.) * .4) * smoothstep(.72, 1., rim);
  c += .05 * rim;
  outColor = vec4(mix(bg, c, smoothstep(.75 * uPx, -.75 * uPx, d)), 1.);
}`;
export default defineEffect({
  id: 'glass', name: 'Liquid glass', group: 'Glass', stack: 'GLSL', usesImage: true,
  blurb: 'A thick glass pill you slide over a picture.',
  params: [range('width', 'Width', 60, 700, 380, 5), range('height', 'Height', 60, 500, 190, 5), range('radius', 'Corners', 0, 250, 95, 1),
    range('bevel', 'Rim', 4, 120, 52, 1), range('refraction', 'Bend', -200, 300, 120, 5), range('dispersion', 'Colour split', 0, 0.5, 0.14, 0.01),
    range('frost', 'Frost', 0, 2, 0, 0.05), range('tintAmount', 'Tint amount', 0, 0.8, 0.05, 0.01), color('tint', 'Tint', '#ffffff')],
  create: (host, params) => shaderParts(host, params, FRAG, { image: true }),
});
