// Adapter around fluid-cursor.js, which also works on its own with no modules.
import { defineEffect, range, toggle, addCanvas } from '../lib/core.js';

let loading;
const load = () => (loading ??= new Promise((ok, fail) => {
  if (window.FluidCursor) return ok();
  const s = document.createElement('script');
  s.src = new URL('../fluid-cursor.js', import.meta.url);
  s.onload = ok; s.onerror = () => fail(new Error('fluid-cursor.js did not load.'));
  document.head.append(s);
}));

const CONFIG = { curl: 'CURL', radius: 'SPLAT_RADIUS', force: 'SPLAT_FORCE', fade: 'DENSITY_DISSIPATION', drag: 'VELOCITY_DISSIPATION', colorful: 'COLORFUL' };

export default defineEffect({
  id: 'fluid', name: 'Smoke', group: 'Liquid', stack: 'WebGL',
  blurb: 'A real fluid simulation. Move to stir it, click to burst.',
  params: [
    range('curl', 'Swirl', 0, 60, 20, 1), range('radius', 'Puff size', 0.05, 1, 0.25, 0.01),
    range('force', 'Force', 500, 15000, 6000, 100), range('fade', 'Fade', 0.2, 8, 2.6, 0.1),
    range('drag', 'Drag', 0, 6, 1.6, 0.1), toggle('colorful', 'Rainbow', true),
  ],
  create(host, params) {
    const canvas = addCanvas(host);
    canvas.style.background = '#07080c';
    let sim = null, dead = false;
    load().then(() => {
      if (dead) return;
      const cfg = Object.fromEntries(Object.entries(CONFIG).map(([k, K]) => [K, params[k]]));
      sim = window.FluidCursor.init(canvas, cfg);
      // The sandbox drives the frames, so pausing works; the library normally runs itself.
      cancelAnimationFrame(sim._rafId);
      sim._unbindEvents();
      sim._loop = function () {};
    });
    let color = 0, px, py;
    return {
      changed(k, v) { if (sim) sim.config[CONFIG[k]] = v; },
      resize() { sim?._onResize(); },
      press() { sim?._multipleSplats(5); },
      frame(dt, t, ptr) {
        if (!sim?.gl || !dt) return;
        color += dt;
        if (color > 0.1) { color = 0; sim.pointer.color = sim._generateColor(); }
        const dx = (ptr.x - (px ?? ptr.x)) / ptr.w, dy = -(ptr.y - (py ?? ptr.y)) / ptr.h;
        px = ptr.x; py = ptr.y;
        if (dx || dy) sim._splat(ptr.x / ptr.w, 1 - ptr.y / ptr.h, dx * params.force, dy * params.force, sim.pointer.color);
        sim._step(Math.min(dt, 1 / 60));
        const gl = sim.gl;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        sim._render();
      },
      destroy() { dead = true; sim?.gl?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); },
    };
  },
});
