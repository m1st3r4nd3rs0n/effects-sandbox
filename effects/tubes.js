import { defineEffect, range, color } from '../lib/core.js';
import { threeStage } from '../lib/three-stage.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const POINTS = 26;
export default defineEffect({
  id: 'tubes', name: 'Neon tubes', group: 'Space', stack: 'Three.js',
  blurb: 'Glowing cables that chase the pointer and twist around each other.',
  params: [range('count', 'Tubes', 1, 14, 7, 1), range('thickness', 'Thickness', 0.01, 0.25, 0.07, 0.005), range('spread', 'Spread', 0, 1.5, 0.75, 0.05),
    range('lag', 'Length', 0.2, 3, 1.8, 0.1), range('twist', 'Twist', 0, 6, 2.2, 0.1), range('bloom', 'Glow', 0, 2, 0.35, 0.05),
    color('from', 'First', '#ff3d81'), color('to', 'Last', '#3ad6ff')],
  create(host, params) {
    const s = threeStage(host, { background: '#08090e' }), { THREE } = s;
    const composer = new EffectComposer(s.renderer), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 1, 0.45, 0.15);
    composer.addPass(new RenderPass(s.scene, s.camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
    s.trash.push(() => { bloom.dispose(); composer.dispose(); });
    const light = new THREE.PointLight('#ffffff', 45); light.position.set(0, 2, 5); s.scene.add(light);
    const spine = Array.from({ length: POINTS }, () => new THREE.Vector3()), head = new THREE.Vector3();
    let tubes = [];
    const paint = () => tubes.forEach(({ mesh }, i) => {
      const c = new THREE.Color(params.from).lerp(new THREE.Color(params.to), tubes.length > 1 ? i / (tubes.length - 1) : 0);
      mesh.material.color.copy(c); mesh.material.emissive.copy(c);
    });
    const build = () => {
      tubes.forEach(({ mesh }) => { s.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); });
      tubes = Array.from({ length: params.count }, (_, i) => {
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4, emissiveIntensity: 0.4 }));
        mesh.frustumCulled = false; s.scene.add(mesh);
        return { mesh, curve: new THREE.CatmullRomCurve3(spine.map((v) => v.clone())), phase: i / params.count * Math.PI * 2 };
      });
      paint();
    };
    build();
    return {
      changed(k) { if (k === 'count') build(); if (k === 'from' || k === 'to') paint(); },
      resize(w, h, dpr) { s.resize(w, h, dpr); composer.setPixelRatio(dpr); composer.setSize(w, h); },
      frame(dt, t, ptr) {
        s.world(ptr, head);
        spine[0].lerp(head, 1 - Math.exp(-dt * 14));
        for (let i = 1; i < POINTS; i++) spine[i].lerp(spine[i - 1], 1 - Math.exp(-dt * 34 / params.lag));
        for (const { mesh, curve, phase } of tubes) {
          curve.points.forEach((p, j) => {
            const u = j / (POINTS - 1), a = phase + u * params.twist * 3 + t * 1.2, r = params.spread * Math.sin(u * Math.PI * 0.9 + 0.12) + u * params.spread * 0.6;
            p.copy(spine[j]); p.x += Math.cos(a) * r + u * Math.sin(t * 0.7 + phase) * 0.8; p.y += Math.sin(a) * r + u * Math.cos(t * 0.6 + phase) * 0.8; p.z += Math.sin(a * 0.7) * r - u * 1.5;
          });
          curve.updateArcLengths();
          mesh.geometry.dispose();
          mesh.geometry = new THREE.TubeGeometry(curve, 72, params.thickness, 8, false);
        }
        bloom.strength = params.bloom;
        composer.render(dt);
      },
      destroy: s.destroy,
    };
  },
});
