import { defineEffect, range, select, color } from '../lib/core.js';
import { threeStage } from '../lib/three-stage.js';

const N = 22000, TAU = Math.PI * 2;
const SHAPES = {
  Sphere(u, v) { const y = 1 - 2 * u, r = Math.sqrt(1 - y * y); return [Math.cos(v * TAU) * r * 2.2, y * 2.2, Math.sin(v * TAU) * r * 2.2]; },
  Knot(u, v) {
    const a = u * TAU * 2, r = 1.6 + 0.65 * Math.cos(1.5 * a), b = v * TAU, w = 0.32;
    return [r * Math.cos(a) + w * Math.cos(b) * Math.cos(a), 0.9 * Math.sin(1.5 * a) * 1.4 + w * Math.sin(b), r * Math.sin(a) + w * Math.cos(b) * Math.sin(a)];
  },
  Galaxy(u, v) { const r = Math.sqrt(u) * 3.3, arm = Math.floor(v * 4) / 4 * TAU, j = (v * 4 % 1 - 0.5), a = arm + r * 1.5 + j * 1.1; return [Math.cos(a) * r, (Math.random() - 0.5) * 0.5 * (1 - r / 3.6), Math.sin(a) * r]; },
  Helix(u, v) { const y = (u - 0.5) * 5.4, side = v < 0.46 ? 0 : v < 0.92 ? Math.PI : null, a = y * 1.9; if (side === null) { const k = (v - 0.92) / 0.08 * 2 - 1, s = Math.round(u * 26) / 26, b = (s - 0.5) * 5.4; return [Math.cos(b * 1.9) * k, b, Math.sin(b * 1.9) * k]; } return [Math.cos(a + side) + (Math.random() - 0.5) * 0.16, y, Math.sin(a + side) + (Math.random() - 0.5) * 0.16]; },
  Cube(u, v) { const f = Math.floor(Math.random() * 6), a = (u - 0.5) * 3.2, b = (v - 0.5) * 3.2, c = f % 2 ? 1.6 : -1.6; return f < 2 ? [c, a, b] : f < 4 ? [a, c, b] : [a, b, c]; },
};
const cloud = (name) => { const out = new Float32Array(N * 3); for (let i = 0; i < N; i++) out.set(SHAPES[name](Math.random(), Math.random()), i * 3); return out; };

export default defineEffect({
  id: 'morph', name: 'Particle morph', group: 'Space', stack: 'Three.js',
  blurb: '22,000 points that rebuild themselves. Click for the next shape.',
  params: [select('shape', 'Shape', Object.keys(SHAPES), 'Galaxy'), range('size', 'Point size', 0.5, 6, 2.8, 0.1), range('push', 'Push', 0, 3, 0.5, 0.05), range('noise', 'Drift', 0, 0.6, 0.06, 0.01),
    range('time', 'Morph time', 0.3, 4, 1.6, 0.1), range('spin', 'Spin', 0, 2, 0.3, 0.05), color('inner', 'Inside', '#ffd27a'), color('outer', 'Outside', '#6b5cff')],
  create(host, params) {
    const s = threeStage(host, { background: '#090a12' }), { THREE } = s;
    const geo = new THREE.BufferGeometry(), u = (value) => ({ value });
    const seeds = Float32Array.from({ length: N }, Math.random);
    geo.setAttribute('position', new THREE.BufferAttribute(cloud(params.shape), 3));
    geo.setAttribute('aTo', new THREE.BufferAttribute(geo.attributes.position.array.slice(), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uMix: u(1), uTime: u(0), uSize: u(1), uPush: u(1), uNoise: u(0), uPtr: u(new THREE.Vector3()), uIn: u(new THREE.Color()), uOut: u(new THREE.Color()) },
      vertexShader: `attribute vec3 aTo; attribute float aSeed; uniform float uMix, uTime, uSize, uPush, uNoise; uniform vec3 uPtr; varying float vR;
        void main(){
          float m = smoothstep(0., 1., clamp(uMix * 1.6 - aSeed * .6, 0., 1.));
          vec3 p = mix(position, aTo, m); p += normalize(p + .001) * sin(m * 3.14159) * (.4 + aSeed * 1.6);
          p += uNoise * vec3(sin(uTime + aSeed * 40.), cos(uTime * 1.2 + aSeed * 70.), sin(uTime * .8 + aSeed * 90.));
          vR = length(p) / 3.;
          vec4 w = modelMatrix * vec4(p, 1.); vec2 d = w.xy - uPtr.xy; float l = length(d);
          w.xy += d / max(l, .001) * uPush * exp(-l * l * 2.5);
          vec4 v = viewMatrix * w; gl_Position = projectionMatrix * v; gl_PointSize = uSize * (.5 + aSeed) * 9. / -v.z;
        }`,
      fragmentShader: `uniform vec3 uIn, uOut; varying float vR;
        void main(){ float a = smoothstep(.5, .1, length(gl_PointCoord - .5)); gl_FragColor = vec4(mix(uIn, uOut, smoothstep(.2, .95, vR)), a * .75);
          #include <colorspace_fragment>
        }`,
    });
    const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.rotation.x = 0.6; s.scene.add(points);
    const U = mat.uniforms; let shown = params.shape, dpr = 1;
    const go = (name) => {
      const from = geo.attributes.position, to = geo.attributes.aTo;
      from.array.set(to.array); to.array.set(cloud(name)); from.needsUpdate = to.needsUpdate = true;
      U.uMix.value = 0; shown = name;
    };
    return {
      changed(k, v) { if (k === 'shape') go(v); },
      press() { if (U.uMix.value < 1) return; const names = Object.keys(SHAPES); go(names[(names.indexOf(shown) + 1) % names.length]); },
      resize(w, h, d) { dpr = d; s.resize(w, h, d); },
      frame(dt, t, ptr) {
        U.uMix.value = Math.min(1, U.uMix.value + dt / params.time); U.uTime.value = t; U.uSize.value = params.size * dpr; U.uPush.value = params.push; U.uNoise.value = params.noise;
        U.uIn.value.set(params.inner); U.uOut.value.set(params.outer); s.world(ptr, U.uPtr.value);
        points.rotation.y += dt * params.spin;
        s.renderer.render(s.scene, s.camera);
      },
      destroy: s.destroy,
    };
  },
});
