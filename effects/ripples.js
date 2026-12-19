import { defineEffect, range, addCanvas } from '../lib/core.js';
import { createGL, createProgram, fullscreenTriangle, imageTexture } from '../lib/shader.js';

const SIM = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uT; uniform vec2 uSize, uDrop; uniform float uAmp, uRad, uDamp;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy), m = ivec2(uSize) - 1; vec2 s = texelFetch(uT, c, 0).rg;
  float n = texelFetch(uT, min(c + ivec2(1,0), m), 0).r + texelFetch(uT, max(c - ivec2(1,0), ivec2(0)), 0).r
          + texelFetch(uT, min(c + ivec2(0,1), m), 0).r + texelFetch(uT, max(c - ivec2(0,1), ivec2(0)), 0).r;
  float h = (n * .5 - s.g) * uDamp;
  h += uAmp * exp(-pow(distance(gl_FragCoord.xy, uDrop) / uRad, 2.));
  o = vec4(clamp(h, -4., 4.), s.r, 0., 1.);
}`;
const VIEW = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uT, uImage; uniform vec2 uRes, uImageRes; uniform float refraction, shine;
void main(){
  vec2 uv = gl_FragCoord.xy / uRes, e = 1. / vec2(textureSize(uT, 0));
  vec2 g = vec2(texture(uT, uv + vec2(e.x, 0)).r - texture(uT, uv - vec2(e.x, 0)).r, texture(uT, uv + vec2(0, e.y)).r - texture(uT, uv - vec2(0, e.y)).r);
  float s = uRes.x / uRes.y, i = uImageRes.x / uImageRes.y;
  vec2 k = s > i ? vec2(1., i / s) : vec2(s / i, 1.);
  vec3 c = texture(uImage, (uv - .5) * k + .5 + g * refraction * .1).rgb;
  vec3 n = normalize(vec3(-g * 3., 1.));
  o = vec4(c * (1. + g.y * .25) + pow(max(dot(n, normalize(vec3(-.4, .6, .7))), 0.), 60.) * shine * smoothstep(.0, .12, length(g)), 1.);
}`;

export default defineEffect({
  id: 'ripples', name: 'Ripples', group: 'Liquid', stack: 'WebGL', usesImage: true,
  blurb: 'Drag a finger through a picture lying under water.',
  params: [range('strength', 'Strength', 0.02, 0.6, 0.16, 0.01), range('radius', 'Drop size', 1, 12, 3, 0.5),
    range('damping', 'Calm', 0.9, 0.998, 0.982, 0.001), range('refraction', 'Bend', 0, 3, 1, 0.05), range('shine', 'Shine', 0, 1.5, 0.5, 0.05)],
  create(host, params) {
    const canvas = addCanvas(host), gl = createGL(canvas);
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Ripples needs float textures, which this graphics card does not offer.');
    gl.getExtension('OES_texture_float_linear');
    const sim = createProgram(gl, SIM), view = createProgram(gl, VIEW);
    fullscreenTriangle(gl);
    const img = imageTexture(gl);
    let a, b, sw, sh, burst = 0, carry = 0;
    const target = () => {
      const tex = gl.createTexture(), fbo = gl.createFramebuffer();
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, sw, sh, 0, gl.RGBA, gl.HALF_FLOAT, null);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo };
    };
    const free = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } };
    return {
      resize(w, h, dpr) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        free(a); free(b);
        sh = 300; sw = Math.max(1, Math.round(300 * w / h));
        a = target(); b = target();
      },
      press() { burst = 1; },
      frame(dt, t, ptr) {
        carry = Math.min(carry + dt * 120, 4); // fixed 120 steps a second on any screen
        gl.useProgram(sim.prog); gl.viewport(0, 0, sw, sh); gl.activeTexture(gl.TEXTURE1);
        const amp = Math.min(1, Math.hypot(ptr.vx, ptr.vy) / 600) * params.strength + burst * params.strength * 5;
        for (; carry >= 1; carry--) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo); gl.bindTexture(gl.TEXTURE_2D, a.tex);
          gl.uniform1i(sim.loc('uT'), 1); gl.uniform2f(sim.loc('uSize'), sw, sh);
          gl.uniform2f(sim.loc('uDrop'), ptr.sx / ptr.w * sw, (1 - ptr.sy / ptr.h) * sh);
          gl.uniform1f(sim.loc('uAmp'), amp); gl.uniform1f(sim.loc('uRad'), params.radius * (burst ? 2 : 1)); gl.uniform1f(sim.loc('uDamp'), params.damping);
          gl.drawArrays(gl.TRIANGLES, 0, 3); [a, b] = [b, a]; burst = 0;
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(view.prog);
        gl.bindTexture(gl.TEXTURE_2D, a.tex); gl.uniform1i(view.loc('uT'), 1);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, img.tex); gl.uniform1i(view.loc('uImage'), 0);
        gl.uniform2f(view.loc('uRes'), canvas.width, canvas.height); gl.uniform2f(view.loc('uImageRes'), ...img.size);
        gl.uniform1f(view.loc('refraction'), params.refraction); gl.uniform1f(view.loc('shine'), params.shine);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      destroy() { img.off(); gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); },
    };
  },
});
