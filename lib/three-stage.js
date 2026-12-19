// Renderer, scene, camera and clean-up for the Three.js effects.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { addCanvas } from './core.js';
import { getImage, onImage } from './image.js';

export function threeStage(host, { fov = 45, z = 8, background = '#0b0d12', env = false } = {}) {
  const canvas = addCanvas(host);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
  camera.position.z = z;
  const trash = [];
  if (env) {
    const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture;
    trash.push(() => { target.dispose(); pmrem.dispose(); room.dispose?.(); });
  }
  const stage = {
    THREE, renderer, scene, camera, trash,
    resize(w, h, dpr) {
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    },
    /** Pointer position on the z = 0 plane. */
    world(ptr, out = new THREE.Vector3()) {
      const h = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
      return out.set((ptr.sx / ptr.w * 2 - 1) * h * camera.aspect, -(ptr.sy / ptr.h * 2 - 1) * h, 0);
    },
    /** The shared picture as a texture; calls back with its aspect ratio when it changes. */
    picture(onChange) {
      const tex = new THREE.CanvasTexture(getImage());
      tex.colorSpace = THREE.SRGBColorSpace;
      onChange?.(tex.image.width / tex.image.height);
      trash.push(onImage((img) => { tex.dispose(); tex.image = img; tex.needsUpdate = true; onChange?.(img.width / img.height); }), () => tex.dispose());
      return tex;
    },
    destroy() {
      trash.forEach((fn) => fn());
      scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material ?? []).forEach((m) => m.dispose()); });
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
  return stage;
}
