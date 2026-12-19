import { defineEffect, range, color, text, addCanvas } from '../lib/core.js';

export default defineEffect({
  id: 'rain', name: 'Code rain', group: 'Light', stack: 'Canvas',
  blurb: 'Falling code that parts around the pointer. Set your own characters.',
  params: [range('size', 'Size', 8, 40, 17, 1), range('speed', 'Speed', 1, 40, 14, 1), range('trail', 'Fade', 0.01, 0.3, 0.03, 0.01), range('clear', 'Clearing', 0, 300, 110, 5),
    color('ink', 'Colour', '#37e06b'), text('glyphs', 'Characters', 'アイウエオカキクケコサシスセソ0123456789')],
  create(host, params) {
    const canvas = addCanvas(host), g = canvas.getContext('2d');
    canvas.style.background = '#030805';
    let W, H, dpr, drops = [], step = 0;
    const build = () => { const n = Math.ceil(W / params.size); drops = Array.from({ length: n }, () => ({ y: (Math.random() * 1.5 - 0.5) * H / params.size, v: 0.5 + Math.random() * 0.8, row: -1e9 })); g.fillStyle = '#030805'; g.fillRect(0, 0, W, H); };
    return {
      changed(k) { if (k === 'size') build(); },
      resize(w, h, d) { W = w; H = h; dpr = d; canvas.width = w * d; canvas.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); build(); },
      frame(dt, t, ptr) {
        step += dt * 60; const fades = Math.min(4, Math.floor(step)); step -= Math.floor(step);
        g.globalAlpha = 1 - Math.pow(1 - params.trail, fades); g.fillStyle = '#030805'; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
        const s = params.size, chars = [...(params.glyphs || '01')];
        g.font = `500 ${s}px "Geist Mono", "Hiragino Sans", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
        drops.forEach((d, i) => {
          d.y += dt * params.speed * d.v; const row = Math.floor(d.y);
          if (row === d.row) return;
          const x = (i + 0.5) * s, y = row * s;
          if (Math.hypot(x - ptr.sx, y - ptr.sy) > params.clear) {
            const ch = () => chars[Math.floor(Math.random() * chars.length)];
            g.fillStyle = '#030805'; g.fillRect(x - s / 2, y - s * 1.5, s, s); g.fillStyle = params.ink; g.fillText(ch(), x, y - s);
            g.fillStyle = '#effff3'; g.fillText(ch(), x, y);
          }
          d.row = row; if (y > H + s * 4) { d.y = -Math.random() * 18; d.row = -1e9; d.v = 0.5 + Math.random() * 0.8; }
        });
      },
      destroy() { canvas.remove(); },
    };
  },
});
