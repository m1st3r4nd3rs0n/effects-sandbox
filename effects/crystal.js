import { defineEffect, range, select, color } from '../lib/core.js';
import { threeStage } from '../lib/three-stage.js';

export default defineEffect({
  id: 'crystal', name: 'Glass object', group: 'Glass', stack: 'Three.js', usesImage: true,
  blurb: 'A solid glass shape with real refraction in front of a picture.',
  params: [select('shape', 'Shape', ['Knot', 'Ring', 'Sphere', 'Gem', 'Capsule']), range('size', 'Size', 0.4, 2, 1.15, 0.05), range('ior', 'Density', 1, 2.3, 1.35, 0.01),
    range('thickness', 'Thickness', 0, 5, 1.6, 0.1), range('dispersion', 'Colour split', 0, 12, 4, 0.5), range('roughness', 'Frost', 0, 0.8, 0.03, 0.01),
    range('spin', 'Spin', 0, 3, 0.5, 0.05), color('tint', 'Tint', '#ffffff')],
  create(host, params) {
    const s = threeStage(host, { env: true }), { THREE } = s;
    s.renderer.toneMapping = THREE.NeutralToneMapping;
    let aspect = 1.6, view = 1.6;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }));
    back.position.z = -3; s.scene.add(back);
    const fit = () => { const h = 2 * Math.tan(THREE.MathUtils.degToRad(22.5)) * 11 * 1.08, w = h * view, k = Math.max(w / aspect, h); back.scale.set(k * aspect, k, 1); };
    back.material.map = s.picture((a) => { aspect = a; fit(); });
    const shapes = {
      Knot: () => new THREE.TorusKnotGeometry(1, 0.36, 220, 36), Ring: () => new THREE.TorusGeometry(1.15, 0.48, 48, 120),
      Sphere: () => new THREE.SphereGeometry(1.45, 96, 64), Gem: () => new THREE.IcosahedronGeometry(1.6, 0), Capsule: () => new THREE.CapsuleGeometry(0.8, 1.5, 24, 64),
    };
    const mat = new THREE.MeshPhysicalMaterial({ transmission: 1, metalness: 0, attenuationDistance: 4 });
    const mesh = new THREE.Mesh(shapes[params.shape](), mat); s.scene.add(mesh);
    const at = new THREE.Vector3();
    return {
      changed(k, v) { if (k === 'shape') { mesh.geometry.dispose(); mesh.geometry = shapes[v](); } },
      resize(w, h, dpr) { s.resize(w, h, Math.min(dpr, 1.5)); view = w / h; fit(); },
      frame(dt, t, ptr) {
        mat.ior = params.ior; mat.thickness = params.thickness; mat.dispersion = params.dispersion; mat.roughness = params.roughness; mat.color.set(params.tint);
        mesh.scale.setScalar(params.size);
        mesh.position.copy(s.world(ptr, at)).multiplyScalar(0.8);
        mesh.rotation.y += dt * params.spin + ptr.vx * dt * 0.002; mesh.rotation.x += dt * params.spin * 0.6 + ptr.vy * dt * 0.002;
        s.renderer.render(s.scene, s.camera);
      },
      destroy: s.destroy,
    };
  },
});
