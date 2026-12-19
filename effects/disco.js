import { defineEffect, range, select, color } from '../lib/core.js';
import { threeStage } from '../lib/three-stage.js';

const SIDE = 46;
export default defineEffect({
  id: 'disco', name: 'Disco floor', group: 'Space', stack: 'Three.js',
  blurb: '2,116 mirrored tiles riding a wave. The pointer lifts them.',
  params: [select('tile', 'Tile', ['Box', 'Ball', 'Diamond']), range('height', 'Wave', 0, 1.6, 0.55, 0.05), range('length', 'Wavelength', 0.5, 6, 2.4, 0.1), range('speed', 'Speed', 0, 5, 1.4, 0.1),
    range('lift', 'Lift', 0, 3, 1.5, 0.1), range('gap', 'Gap', 0, 0.8, 0.12, 0.02), range('roughness', 'Roughness', 0, 1, 0.16, 0.02), color('metal', 'Low', '#4a3df0'), color('peak', 'High', '#ff9a5c')],
  create(host, params) {
    const s = threeStage(host, { env: true, background: '#0c0a16', fov: 38 }), { THREE } = s;
    s.camera.position.set(0, 6.2, 8.6); s.camera.lookAt(0, -0.4, 0);
    s.scene.fog = new THREE.Fog('#0c0a16', 9, 19);
    const geos = { Box: () => new THREE.BoxGeometry(1, 1, 1), Ball: () => new THREE.SphereGeometry(0.5, 16, 12), Diamond: () => new THREE.OctahedronGeometry(0.62) };
    const mat = new THREE.MeshStandardMaterial({ metalness: 1 }), mesh = new THREE.InstancedMesh(geos[params.tile](), mat, SIDE * SIDE);
    mesh.frustumCulled = false; s.scene.add(mesh);
    const o = new THREE.Object3D(), c = new THREE.Color(), lo = new THREE.Color(), hi = new THREE.Color();
    const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
    let clock = 0;
    return {
      changed(k, v) { if (k === 'tile') { mesh.geometry.dispose(); mesh.geometry = geos[v](); } },
      resize: s.resize,
      frame(dt, t, ptr) {
        clock += dt * params.speed; mat.roughness = params.roughness; lo.set(params.metal); hi.set(params.peak);
        ray.setFromCamera(ndc.set(ptr.sx / ptr.w * 2 - 1, 1 - ptr.sy / ptr.h * 2), s.camera); ray.ray.intersectPlane(floor, hit);
        const size = 0.36 * (1 - params.gap);
        for (let i = 0, x = 0; x < SIDE; x++) for (let z = 0; z < SIDE; z++, i++) {
          const px = (x - SIDE / 2 + 0.5) * 0.36, pz = (z - SIDE / 2 + 0.5) * 0.36 - 1, r = Math.hypot(px, pz + 1);
          const w = Math.sin(r * 6.28 / params.length - clock * 2) * 0.6 + Math.sin(px * 1.3 + clock) * 0.4, near = Math.exp(-((px - hit.x) ** 2 + (pz - hit.z) ** 2) * 0.55);
          const y = w * params.height + near * params.lift;
          o.position.set(px, y - 0.4, pz); o.rotation.set(w * 0.7, near * 2, Math.cos(r - clock) * 0.35); o.scale.setScalar(size * (1 + near * 0.5)); o.updateMatrix();
          mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.copy(lo).lerp(hi, Math.min(1, Math.max(0, (w + 1) / 2 * 0.75 + near * 0.8))));
        }
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
        s.renderer.render(s.scene, s.camera);
      },
      destroy() { mesh.dispose(); s.destroy(); },
    };
  },
});
