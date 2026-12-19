// Runs one fragment shader over the whole element (WebGL2).
// Every parameter becomes a uniform: range/toggle -> float, color -> vec3.
import { addCanvas, hexToRgb } from './core.js';
import { getImage, onImage } from './image.js';

export const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const HEAD = `#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 uRes, uMouse, uVel, uImageRes;
uniform float uTime, uPx;
uniform sampler2D uImage;
// Screen uv (y up) to picture uv, filling the screen like CSS "cover".
vec2 cover(vec2 uv){
  float s = uRes.x / uRes.y, i = uImageRes.x / uImageRes.y;
  vec2 k = s > i ? vec2(1., i / s) : vec2(s / i, 1.);
  return (uv - .5) * k + .5;
}
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
`;

export function createGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) throw new Error('This effect needs WebGL2, which this browser has turned off or does not support.');
  return gl;
}
export function createProgram(gl, frag) {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.bindAttribLocation(prog, 0, 'p');
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const cache = {};
  return { prog, loc: (n) => (cache[n] ??= gl.getUniformLocation(prog, n)) };
}
export function fullscreenTriangle(gl) {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
}
/** Keeps a texture in step with the shared picture. */
export function imageTexture(gl) {
  const tex = gl.createTexture(), size = [1, 1];
  const upload = (img) => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    size[0] = img.width; size[1] = img.height;
  };
  upload(getImage());
  return { tex, size, off: onImage(upload) };
}

export function shaderParts(host, params, body, { image = false, scale = 1 } = {}) {
  const canvas = addCanvas(host), gl = createGL(canvas);
  const { prog, loc } = createProgram(gl, HEAD + body);
  fullscreenTriangle(gl);
  const img = image ? imageTexture(gl) : null;
  let dpr = 1, clock = 0;
  return {
    resize(w, h, d) {
      dpr = d * scale;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    frame(dt, t, ptr) {
      clock += dt * (params.speed ?? 1);
      gl.useProgram(prog);
      gl.uniform2f(loc('uRes'), canvas.width, canvas.height);
      gl.uniform2f(loc('uMouse'), ptr.sx * dpr, canvas.height - ptr.sy * dpr);
      gl.uniform2f(loc('uVel'), ptr.vx / ptr.h, -ptr.vy / ptr.h);
      gl.uniform1f(loc('uTime'), clock);
      gl.uniform1f(loc('uPx'), dpr);
      for (const [k, v] of Object.entries(params)) {
        if (typeof v === 'string' && v[0] === '#') gl.uniform3fv(loc(k), hexToRgb(v));
        else if (typeof v !== 'string') gl.uniform1f(loc(k), +v);
      }
      if (img) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, img.tex);
        gl.uniform1i(loc('uImage'), 0); gl.uniform2f(loc('uImageRes'), ...img.size);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() { img?.off(); gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); },
  };
}
