import { defineEffect, range, toggle } from '../lib/core.js';
import { threeStage } from '../lib/three-stage.js';

export default defineEffect({
  id: 'shatter', name: 'Shatter', group: 'Picture', stack: 'Three.js', usesImage: true,
  blurb: 'Break a picture where you point. Click to blow it apart.',
  params: [range('pieces', 'Pieces', 6, 70, 30, 1), range('reach', 'Reach', 0.2, 4, 1.5, 0.1), range('force', 'Force', 0, 4, 1.5, 0.1), range('spin', 'Tumble', 0, 6, 2.4, 0.1), toggle('follow', 'Follow pointer', true)],
  create(host, params) {
    const s = threeStage(host, { background: '#0d0f14', z: 9 }), { THREE } = s, u = (value) => ({ value });
    let aspect = 1.6, view = 1.6, blast = 0, going = false;
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { map: u(null), uPtr: u(new THREE.Vector3()), uReach: u(1), uForce: u(1), uSpin: u(1), uBlast: u(0), uScale: u(new THREE.Vector2(1, 1)) },
      vertexShader: `attribute vec3 aMid, aRnd; uniform vec3 uPtr; uniform vec2 uScale; uniform float uReach, uForce, uSpin, uBlast; varying vec2 vUv; varying vec3 vPos;
        mat3 rot(vec3 a, float t){ a = normalize(a); float c = cos(t), s = sin(t), i = 1. - c; return mat3(i*a.x*a.x+c, i*a.x*a.y+a.z*s, i*a.x*a.z-a.y*s, i*a.x*a.y-a.z*s, i*a.y*a.y+c, i*a.y*a.z+a.x*s, i*a.x*a.z+a.y*s, i*a.y*a.z-a.x*s, i*a.z*a.z+c); }
        void main(){
          vUv = uv; vec3 k = vec3(uScale, 1.), m = aMid * k, q = (position - aMid) * k; vec2 d = m.xy - uPtr.xy; float l = length(d);
          float f = exp(-l * l / (uReach * uReach)) * (1. - uBlast) + uBlast * (.6 + aRnd.x * 1.2);
          q = rot(aRnd - .5 + .001, f * uSpin * (aRnd.y * 2. - 1.) * 1.6) * q;
          m.xy += d / max(l, .05) * f * uForce * (.25 + aRnd.z * .6) * (1. + uBlast * 2.); m.z += f * uForce * (aRnd.x * 1.7 + .15);
          vec4 v = modelViewMatrix * vec4(m + q, 1.); vPos = v.xyz; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vPos;
        void main(){ vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos))); float l = .25 + .75 * pow(abs(n.z), 1.5) + pow(max(dot(n, normalize(vec3(-.35, .4, .85))), 0.), 50.) * .25 * (1. - smoothstep(.995, 1., abs(n.z)));
          gl_FragColor = vec4(texture2D(map, vUv).rgb * l, 1.);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.frustumCulled = false; s.scene.add(mesh);
    const build = () => {
      const ny = params.pieces, nx = Math.round(ny * 1.6), grid = [], pos = [], uvs = [], mid = [], rnd = [];
      for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) grid.push([(x + (x && x < nx ? (Math.random() - 0.5) * 0.8 : 0)) / nx, (y + (y && y < ny ? (Math.random() - 0.5) * 0.8 : 0)) / ny]);
      const tri = (...p) => { const c = [0, 1].map((i) => (p[0][i] + p[1][i] + p[2][i]) / 3 - 0.5), r = [Math.random(), Math.random(), Math.random()]; p.forEach(([a, b]) => { pos.push(a - 0.5, b - 0.5, 0); uvs.push(a, b); mid.push(...c, 0); rnd.push(...r); }); };
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * (nx + 1) + x, a = grid[i], b = grid[i + 1], c = grid[i + nx + 1], d = grid[i + nx + 2]; if (Math.random() < 0.5) { tri(a, b, c); tri(b, d, c); } else { tri(a, b, d); tri(a, d, c); } }
      mesh.geometry.dispose(); const g = (mesh.geometry = new THREE.BufferGeometry());
      for (const [n, arr, k] of [['position', pos, 3], ['uv', uvs, 2], ['aMid', mid, 3], ['aRnd', rnd, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(arr, k));
    };
    const fit = () => { const h = 2 * Math.tan(THREE.MathUtils.degToRad(22.5)) * 9 * 0.78, w = h * view, k = Math.min(w / aspect, h); mat.uniforms.uScale.value.set(k * aspect, k); };
    mat.uniforms.map.value = s.picture((a) => { aspect = a; fit(); });
    build();
    return {
      changed(k) { if (k === 'pieces') build(); },
      press() { going = true; },
      resize(w, h, d) { view = w / h; s.resize(w, h, d); fit(); },
      frame(dt, t, ptr) {
        blast += ((going ? 1 : 0) - blast) * (1 - Math.exp(-dt * (going ? 5 : 2.2))); if (blast > 0.97) going = false;
        const U = mat.uniforms; U.uBlast.value = blast; U.uReach.value = params.reach; U.uForce.value = params.force; U.uSpin.value = params.spin;
        if (params.follow) s.world(ptr, U.uPtr.value); else U.uPtr.value.set(0, 0, 0);
        s.renderer.render(s.scene, s.camera);
      },
      destroy: s.destroy,
    };
  },
});
