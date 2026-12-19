/*!
 * fluid-cursor.js
 *
 * A self-contained WebGL fluid-simulation cursor effect: a full-screen
 * Navier–Stokes dye/velocity sim that "splats" color into the field as the
 * mouse (or touch) moves, producing smoky, swirling trails.
 *
 * This is a from-scratch reimplementation of the well-known real-time fluid
 * simulation technique popularized by Pavel Dobryakov's
 * "WebGL-Fluid-Simulation" (MIT licensed, https://github.com/PavelDoGreat/WebGL-Fluid-Simulation),
 * itself based on Jos Stam's "Real-Time Fluid Dynamics for Games" (GDC 2003).
 * Written independently for reuse across projects — no code copied from any
 * site's bundle.
 *
 * Usage:
 *   <canvas id="fluid"></canvas>
 *   <script src="fluid-cursor.js"></script>
 *   <script>
 *     FluidCursor.init(document.getElementById('fluid'), {
 *       // optional overrides, see DEFAULTS below
 *     });
 *   </script>
 *
 * Or see index.html in this folder for a full drop-in demo (fixed
 * full-viewport canvas layered above page content, pointer-events: none,
 * native cursor hidden).
 */
(function (global) {
  'use strict';

  const DEFAULTS = {
    SIM_RESOLUTION: 128,
    DYE_RESOLUTION: 1024,
    DENSITY_DISSIPATION: 3.5,
    VELOCITY_DISSIPATION: 2,
    PRESSURE: 0.8,
    PRESSURE_ITERATIONS: 20,
    CURL: 20,
    SPLAT_RADIUS: 0.2,
    SPLAT_FORCE: 6000,
    COLORFUL: true,
    COLOR_UPDATE_SPEED: 10,
    BACK_COLOR: { r: 0, g: 0, b: 0 },
    TRANSPARENT: true,
    AUTO_SPLAT_ON_START: true,
  };

  function FluidCursor(canvas, userConfig) {
    this.canvas = canvas;
    this.config = Object.assign({}, DEFAULTS, userConfig || {});
    this.pointer = { x: 0, y: 0, dx: 0, dy: 0, moved: false, color: [30, 0, 300] };
    this._lastColorChange = 0;
    this._rafId = null;
    this._lastTime = Date.now();

    this._initGL();
    if (!this.gl) return;

    this._compileShaders();
    this._initFramebuffers();
    this._bindEvents();

    if (this.config.AUTO_SPLAT_ON_START) {
      this._multipleSplats(Math.floor(Math.random() * 10) + 5);
    }

    this._loop();
  }

  FluidCursor.prototype.destroy = function () {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._unbindEvents();
  };

  // ---------------------------------------------------------------------
  // WebGL setup
  // ---------------------------------------------------------------------

  FluidCursor.prototype._initGL = function () {
    const params = {
      alpha: true,
      depth: false,
      stencil: false,
      antialias: false,
      preserveDrawingBuffer: false,
    };
    let gl = this.canvas.getContext('webgl2', params);
    const isWebGL2 = !!gl;
    if (!isWebGL2) {
      gl =
        this.canvas.getContext('webgl', params) ||
        this.canvas.getContext('experimental-webgl', params);
    }
    if (!gl) {
      console.warn('fluid-cursor: WebGL not supported.');
      this.gl = null;
      return;
    }

    let halfFloat, supportLinearFiltering;
    if (isWebGL2) {
      gl.getExtension('EXT_color_buffer_float');
      supportLinearFiltering = gl.getExtension('OES_texture_float_linear');
    } else {
      halfFloat = gl.getExtension('OES_texture_half_float');
      supportLinearFiltering = gl.getExtension('OES_texture_half_float_linear');
    }
    gl.clearColor(0, 0, 0, 1);

    const halfFloatTexType = isWebGL2 ? gl.HALF_FLOAT : halfFloat && halfFloat.HALF_FLOAT_OES;
    let formatRGBA, formatRG, formatR;

    if (isWebGL2) {
      formatRGBA = this._getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, halfFloatTexType);
      formatRG = this._getSupportedFormat(gl, gl.RG16F, gl.RG, halfFloatTexType);
      formatR = this._getSupportedFormat(gl, gl.R16F, gl.RED, halfFloatTexType);
    } else {
      formatRGBA = this._getSupportedFormat(gl, gl.RGBA, gl.RGBA, halfFloatTexType);
      formatRG = formatRGBA;
      formatR = formatRGBA;
    }

    this.gl = gl;
    this.isWebGL2 = isWebGL2;
    this.halfFloatTexType = halfFloatTexType;
    this.formatRGBA = formatRGBA;
    this.formatRG = formatRG;
    this.formatR = formatR;
    this.supportLinearFiltering = !!supportLinearFiltering;
  };

  FluidCursor.prototype._getSupportedFormat = function (gl, internalFormat, format, type) {
    if (!this._supportRenderTextureFormat(gl, internalFormat, format, type)) {
      switch (internalFormat) {
        case gl.R16F:
          return this._getSupportedFormat(gl, gl.RG16F, gl.RG, type);
        case gl.RG16F:
          return this._getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, type);
        default:
          return null;
      }
    }
    return { internalFormat, format };
  };

  FluidCursor.prototype._supportRenderTextureFormat = function (gl, internalFormat, format, type) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    return status === gl.FRAMEBUFFER_COMPLETE;
  };

  // ---------------------------------------------------------------------
  // Shaders
  // ---------------------------------------------------------------------

  const BASE_VERTEX_SHADER = `
    precision highp float;
    attribute vec2 aPosition;
    varying vec2 vUv;
    varying vec2 vL, vR, vT, vB;
    uniform vec2 texelSize;
    void main () {
      vUv = aPosition * 0.5 + 0.5;
      vL = vUv - vec2(texelSize.x, 0.0);
      vR = vUv + vec2(texelSize.x, 0.0);
      vT = vUv + vec2(0.0, texelSize.y);
      vB = vUv - vec2(0.0, texelSize.y);
      gl_Position = vec4(aPosition, 0.0, 1.0);
    }
  `;

  const SHADERS = {
    copy: `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTexture;
      void main () { gl_FragColor = texture2D(uTexture, vUv); }
    `,
    clear: `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTexture;
      uniform float value;
      void main () { gl_FragColor = value * texture2D(uTexture, vUv); }
    `,
    display: `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uTexture;
      void main () {
        vec3 c = texture2D(uTexture, vUv).rgb;
        gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
      }
    `,
    splat: `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uTarget;
      uniform float aspectRatio;
      uniform vec3 color;
      uniform vec2 point;
      uniform float radius;
      void main () {
        vec2 p = vUv - point.xy;
        p.x *= aspectRatio;
        vec3 splat = exp(-dot(p, p) / radius) * color;
        vec3 base = texture2D(uTarget, vUv).xyz;
        gl_FragColor = vec4(base + splat, 1.0);
      }
    `,
    advection: `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uVelocity;
      uniform sampler2D uSource;
      uniform vec2 texelSize;
      uniform float dt;
      uniform float dissipation;
      void main () {
        vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
        vec4 result = texture2D(uSource, coord);
        float decay = 1.0 + dissipation * dt;
        gl_FragColor = result / decay;
      }
    `,
    divergence: `
      precision mediump float;
      varying highp vec2 vUv, vL, vR, vT, vB;
      uniform sampler2D uVelocity;
      void main () {
        float L = texture2D(uVelocity, vL).x;
        float R = texture2D(uVelocity, vR).x;
        float T = texture2D(uVelocity, vT).y;
        float B = texture2D(uVelocity, vB).y;
        float div = 0.5 * (R - L + T - B);
        gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
      }
    `,
    curl: `
      precision mediump float;
      varying highp vec2 vUv, vL, vR, vT, vB;
      uniform sampler2D uVelocity;
      void main () {
        float L = texture2D(uVelocity, vL).y;
        float R = texture2D(uVelocity, vR).y;
        float T = texture2D(uVelocity, vT).x;
        float B = texture2D(uVelocity, vB).x;
        float vort = R - L - T + B;
        gl_FragColor = vec4(0.5 * vort, 0.0, 0.0, 1.0);
      }
    `,
    vorticity: `
      precision highp float;
      varying vec2 vUv, vL, vR, vT, vB;
      uniform sampler2D uVelocity;
      uniform sampler2D uCurl;
      uniform float curl;
      uniform float dt;
      void main () {
        float L = texture2D(uCurl, vL).x;
        float R = texture2D(uCurl, vR).x;
        float T = texture2D(uCurl, vT).x;
        float B = texture2D(uCurl, vB).x;
        float C = texture2D(uCurl, vUv).x;
        vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
        force /= length(force) + 0.0001;
        force *= curl * C;
        force.y *= -1.0;
        vec2 vel = texture2D(uVelocity, vUv).xy;
        gl_FragColor = vec4(vel + force * dt, 0.0, 1.0);
      }
    `,
    pressure: `
      precision mediump float;
      varying highp vec2 vUv, vL, vR, vT, vB;
      uniform sampler2D uPressure;
      uniform sampler2D uDivergence;
      void main () {
        float L = texture2D(uPressure, vL).x;
        float R = texture2D(uPressure, vR).x;
        float T = texture2D(uPressure, vT).x;
        float B = texture2D(uPressure, vB).x;
        float div = texture2D(uDivergence, vUv).x;
        float pressure = (L + R + B + T - div) * 0.25;
        gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
      }
    `,
    gradientSubtract: `
      precision mediump float;
      varying highp vec2 vUv, vL, vR, vT, vB;
      uniform sampler2D uPressure;
      uniform sampler2D uVelocity;
      void main () {
        float L = texture2D(uPressure, vL).x;
        float R = texture2D(uPressure, vR).x;
        float T = texture2D(uPressure, vT).x;
        float B = texture2D(uPressure, vB).x;
        vec2 vel = texture2D(uVelocity, vUv).xy;
        vel -= vec2(R - L, T - B);
        gl_FragColor = vec4(vel, 0.0, 1.0);
      }
    `,
  };

  // ---------------------------------------------------------------------
  // Program helpers
  // ---------------------------------------------------------------------

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('fluid-cursor shader error:', gl.getShaderInfoLog(shader));
    }
    return shader;
  }

  function createProgram(gl, vsSource, fsSource) {
    const program = gl.createProgram();
    gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, vsSource));
    gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('fluid-cursor program link error:', gl.getProgramInfoLog(program));
    }
    const uniforms = {};
    const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < uniformCount; i++) {
      const info = gl.getActiveUniform(program, i);
      uniforms[info.name] = gl.getUniformLocation(program, info.name);
    }
    return { program, uniforms };
  }

  FluidCursor.prototype._compileShaders = function () {
    const gl = this.gl;
    this.programs = {};
    for (const name in SHADERS) {
      this.programs[name] = createProgram(gl, BASE_VERTEX_SHADER, SHADERS[name]);
    }

    // Fullscreen quad
    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]),
      gl.STATIC_DRAW
    );
    this.elemBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.elemBuffer);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint16Array([0, 1, 2, 0, 2, 3]),
      gl.STATIC_DRAW
    );
  };

  FluidCursor.prototype._useProgram = function (name) {
    const gl = this.gl;
    const p = this.programs[name];
    gl.useProgram(p.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    const loc = gl.getAttribLocation(p.program, 'aPosition');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.elemBuffer);
    return p.uniforms;
  };

  FluidCursor.prototype._blit = function (target) {
    const gl = this.gl;
    if (target == null) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } else {
      gl.viewport(0, 0, target.width, target.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };

  // ---------------------------------------------------------------------
  // Framebuffers
  // ---------------------------------------------------------------------

  FluidCursor.prototype._createFBO = function (w, h, internalFormat, format, type, filter) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT);

    return {
      texture,
      fbo,
      width: w,
      height: h,
      attach(id) {
        gl.activeTexture(gl.TEXTURE0 + id);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        return id;
      },
    };
  };

  FluidCursor.prototype._createDoubleFBO = function (w, h, internalFormat, format, type, filter) {
    let fbo1 = this._createFBO(w, h, internalFormat, format, type, filter);
    let fbo2 = this._createFBO(w, h, internalFormat, format, type, filter);
    return {
      width: w,
      height: h,
      get read() {
        return fbo1;
      },
      set read(v) {
        fbo1 = v;
      },
      get write() {
        return fbo2;
      },
      set write(v) {
        fbo2 = v;
      },
      swap() {
        const tmp = fbo1;
        fbo1 = fbo2;
        fbo2 = tmp;
      },
    };
  };

  FluidCursor.prototype._getResolution = function (resolution) {
    const gl = this.gl;
    let aspectRatio = gl.drawingBufferWidth / gl.drawingBufferHeight;
    if (aspectRatio < 1) aspectRatio = 1.0 / aspectRatio;
    const min = Math.round(resolution);
    const max = Math.round(resolution * aspectRatio);
    return gl.drawingBufferWidth > gl.drawingBufferHeight
      ? { width: max, height: min }
      : { width: min, height: max };
  };

  FluidCursor.prototype._initFramebuffers = function () {
    const gl = this.gl;
    const simRes = this._getResolution(this.config.SIM_RESOLUTION);
    const dyeRes = this._getResolution(this.config.DYE_RESOLUTION);
    const filtering = this.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

    this._resizeCanvas();

    this.dye = this._createDoubleFBO(
      dyeRes.width,
      dyeRes.height,
      this.formatRGBA.internalFormat,
      this.formatRGBA.format,
      this.halfFloatTexType,
      filtering
    );
    this.velocity = this._createDoubleFBO(
      simRes.width,
      simRes.height,
      this.formatRG.internalFormat,
      this.formatRG.format,
      this.halfFloatTexType,
      filtering
    );
    this.divergence = this._createFBO(
      simRes.width,
      simRes.height,
      this.formatR.internalFormat,
      this.formatR.format,
      this.halfFloatTexType,
      gl.NEAREST
    );
    this.curlFBO = this._createFBO(
      simRes.width,
      simRes.height,
      this.formatR.internalFormat,
      this.formatR.format,
      this.halfFloatTexType,
      gl.NEAREST
    );
    this.pressure = this._createDoubleFBO(
      simRes.width,
      simRes.height,
      this.formatR.internalFormat,
      this.formatR.format,
      this.halfFloatTexType,
      gl.NEAREST
    );
  };

  FluidCursor.prototype._resizeCanvas = function () {
    const canvas = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor((canvas.clientWidth || canvas.width) * dpr);
    const h = Math.floor((canvas.clientHeight || canvas.height) * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  };

  // ---------------------------------------------------------------------
  // Simulation step
  // ---------------------------------------------------------------------

  FluidCursor.prototype._step = function (dt) {
    const gl = this.gl;
    const cfg = this.config;
    gl.disable(gl.BLEND);

    // curl
    let u = this._useProgram('curl');
    gl.uniform2f(u.texelSize, 1.0 / this.velocity.width, 1.0 / this.velocity.height);
    gl.uniform1i(u.uVelocity, this.velocity.read.attach(0));
    this._blit(this.curlFBO);

    // vorticity
    u = this._useProgram('vorticity');
    gl.uniform2f(u.texelSize, 1.0 / this.velocity.width, 1.0 / this.velocity.height);
    gl.uniform1i(u.uVelocity, this.velocity.read.attach(0));
    gl.uniform1i(u.uCurl, this.curlFBO.attach(1));
    gl.uniform1f(u.curl, cfg.CURL);
    gl.uniform1f(u.dt, dt);
    this._blit(this.velocity.write);
    this.velocity.swap();

    // divergence
    u = this._useProgram('divergence');
    gl.uniform2f(u.texelSize, 1.0 / this.velocity.width, 1.0 / this.velocity.height);
    gl.uniform1i(u.uVelocity, this.velocity.read.attach(0));
    this._blit(this.divergence);

    // clear pressure
    u = this._useProgram('clear');
    gl.uniform1i(u.uTexture, this.pressure.read.attach(0));
    gl.uniform1f(u.value, cfg.PRESSURE);
    this._blit(this.pressure.write);
    this.pressure.swap();

    // pressure iterations
    u = this._useProgram('pressure');
    gl.uniform2f(u.texelSize, 1.0 / this.velocity.width, 1.0 / this.velocity.height);
    gl.uniform1i(u.uDivergence, this.divergence.attach(0));
    for (let i = 0; i < cfg.PRESSURE_ITERATIONS; i++) {
      gl.uniform1i(u.uPressure, this.pressure.read.attach(1));
      this._blit(this.pressure.write);
      this.pressure.swap();
    }

    // gradient subtract
    u = this._useProgram('gradientSubtract');
    gl.uniform2f(u.texelSize, 1.0 / this.velocity.width, 1.0 / this.velocity.height);
    gl.uniform1i(u.uPressure, this.pressure.read.attach(0));
    gl.uniform1i(u.uVelocity, this.velocity.read.attach(1));
    this._blit(this.velocity.write);
    this.velocity.swap();

    // advect velocity
    u = this._useProgram('advection');
    gl.uniform2f(u.texelSize, 1.0 / this.velocity.width, 1.0 / this.velocity.height);
    gl.uniform1i(u.uVelocity, this.velocity.read.attach(0));
    gl.uniform1i(u.uSource, this.velocity.read.attach(0));
    gl.uniform1f(u.dt, dt);
    gl.uniform1f(u.dissipation, cfg.VELOCITY_DISSIPATION);
    this._blit(this.velocity.write);
    this.velocity.swap();

    // advect dye
    gl.uniform2f(u.texelSize, 1.0 / this.velocity.width, 1.0 / this.velocity.height);
    gl.uniform1i(u.uVelocity, this.velocity.read.attach(0));
    gl.uniform1i(u.uSource, this.dye.read.attach(1));
    gl.uniform1f(u.dissipation, cfg.DENSITY_DISSIPATION);
    this._blit(this.dye.write);
    this.dye.swap();
  };

  FluidCursor.prototype._render = function () {
    const gl = this.gl;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);
    const u = this._useProgram('display');
    gl.uniform1i(u.uTexture, this.dye.read.attach(0));
    this._blit(null);
  };

  FluidCursor.prototype._splat = function (x, y, dx, dy, color) {
    const gl = this.gl;
    let u = this._useProgram('splat');
    gl.uniform1i(u.uTarget, this.velocity.read.attach(0));
    gl.uniform1f(u.aspectRatio, this.canvas.width / this.canvas.height);
    gl.uniform2f(u.point, x, y);
    gl.uniform3f(u.color, dx, dy, 0.0);
    gl.uniform1f(u.radius, this.config.SPLAT_RADIUS / 100.0);
    this._blit(this.velocity.write);
    this.velocity.swap();

    u = this._useProgram('splat');
    gl.uniform1i(u.uTarget, this.dye.read.attach(0));
    gl.uniform3f(u.color, color[0], color[1], color[2]);
    this._blit(this.dye.write);
    this.dye.swap();
  };

  FluidCursor.prototype._multipleSplats = function (amount) {
    for (let i = 0; i < amount; i++) {
      const color = this._generateColor();
      color[0] *= 10;
      color[1] *= 10;
      color[2] *= 10;
      const x = Math.random();
      const y = Math.random();
      const dx = 1000 * (Math.random() - 0.5);
      const dy = 1000 * (Math.random() - 0.5);
      this._splat(x, y, dx, dy, color);
    }
  };

  FluidCursor.prototype._generateColor = function () {
    if (!this.config.COLORFUL) return [0.8, 0.4, 1.0];
    const c = this._hsvToRgb(Math.random(), 1.0, 1.0);
    return [c.r, c.g, c.b];
  };

  FluidCursor.prototype._hsvToRgb = function (h, s, v) {
    let r, g, b;
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    switch (i % 6) {
      case 0: r = v; g = t; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break;
      case 5: r = v; g = p; b = q; break;
    }
    return { r, g, b };
  };

  // ---------------------------------------------------------------------
  // Pointer handling
  // ---------------------------------------------------------------------

  FluidCursor.prototype._updatePointer = function (clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width;
    const y = 1.0 - (clientY - rect.top) / rect.height;
    const p = this.pointer;
    if (p.x === 0 && p.y === 0) {
      p.x = x;
      p.y = y;
    }
    p.dx = (x - p.x) * this.config.SPLAT_FORCE;
    p.dy = (y - p.y) * this.config.SPLAT_FORCE;
    p.x = x;
    p.y = y;
    p.moved = Math.abs(p.dx) > 0 || Math.abs(p.dy) > 0;
  };

  FluidCursor.prototype._bindEvents = function () {
    this._onMouseMove = (e) => {
      this._updatePointer(e.clientX, e.clientY);
    };
    this._onTouchMove = (e) => {
      const touches = e.targetTouches;
      for (let i = 0; i < touches.length; i++) {
        this._updatePointer(touches[i].clientX, touches[i].clientY);
      }
    };
    this._onResize = () => {
      if (this._resizeCanvas()) this._initFramebuffers();
    };

    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('touchmove', this._onTouchMove, { passive: true });
    window.addEventListener('resize', this._onResize);
  };

  FluidCursor.prototype._unbindEvents = function () {
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('touchmove', this._onTouchMove);
    window.removeEventListener('resize', this._onResize);
  };

  // ---------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------

  FluidCursor.prototype._loop = function () {
    const now = Date.now();
    let dt = (now - this._lastTime) / 1000;
    dt = Math.min(dt, 1 / 60);
    this._lastTime = now;

    this._lastColorChange += dt;
    if (this._lastColorChange > 1 / this.config.COLOR_UPDATE_SPEED) {
      this._lastColorChange = 0;
      const c = this._generateColor();
      this.pointer.color = [c[0], c[1], c[2]];
    }

    if (this.pointer.moved) {
      this.pointer.moved = false;
      this._splat(
        this.pointer.x,
        this.pointer.y,
        this.pointer.dx,
        this.pointer.dy,
        this.pointer.color
      );
    }

    this._step(dt);
    this._render();

    this._rafId = requestAnimationFrame(() => this._loop());
  };

  // ---------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------

  const api = {
    init(canvas, options) {
      return new FluidCursor(canvas, options);
    },
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.FluidCursor = api;
  }
})(typeof window !== 'undefined' ? window : this);
