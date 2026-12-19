import { defineEffect, range, color, addCanvas } from '../lib/core.js';

export default defineEffect({
  id: 'network', name: 'Network', group: 'Space', stack: 'Canvas',
  blurb: 'Dots that link up when they get close. Hold to pull them in.',
  params: [range('count', 'Dots', 20, 320, 150, 5), range('link', 'Link length', 40, 260, 125, 5), range('size', 'Dot size', 0.5, 6, 2, 0.1), range('speed', 'Speed', 0, 4, 0.8, 0.1), range('push', 'Push', 0, 300, 120, 5),
    color('dot', 'Dots', '#fff2cf'), color('line', 'Lines', '#5f8dff'), color('ground', 'Ground', '#0c1330')],
  create(host, params) {
    const canvas = addCanvas(host), g = canvas.getContext('2d'); let W = 1, H = 1, dots = [];
    const make = () => ({ x: Math.random() * W, y: Math.random() * H, a: Math.random() * 6.28, r: 0.5 + Math.random() });
    const build = () => { while (dots.length < params.count) dots.push(make()); dots.length = params.count; };
    return {
      changed(k) { if (k === 'count') build(); },
      resize(w, h, d) { dots.forEach((p) => { p.x *= w / W; p.y *= h / H; }); W = w; H = h; canvas.width = w * d; canvas.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); build(); },
      frame(dt, t, ptr) {
        g.fillStyle = params.ground; g.fillRect(0, 0, W, H);
        for (const p of dots) {
          p.a += (Math.random() - 0.5) * dt * 3; p.x += Math.cos(p.a) * params.speed * 40 * dt; p.y += Math.sin(p.a) * params.speed * 40 * dt;
          const dx = p.x - ptr.sx, dy = p.y - ptr.sy, l = Math.hypot(dx, dy) || 1, f = Math.exp(-((l / (params.push + 1)) ** 2)) * (ptr.down ? -420 : 260) * dt;
          if (params.push) { p.x += dx / l * f; p.y += dy / l * f; }
          if (p.x < -20) p.x = W + 20; if (p.x > W + 20) p.x = -20; if (p.y < -20) p.y = H + 20; if (p.y > H + 20) p.y = -20;
        }
        const L = params.link; g.strokeStyle = params.line; g.lineWidth = 1;
        for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) {
          const dx = dots[i].x - dots[j].x, dy = dots[i].y - dots[j].y, d2 = dx * dx + dy * dy;
          if (d2 < L * L) { g.globalAlpha = 1 - Math.sqrt(d2) / L; g.beginPath(); g.moveTo(dots[i].x, dots[i].y); g.lineTo(dots[j].x, dots[j].y); g.stroke(); }
        }
        g.globalAlpha = 1; g.fillStyle = params.dot;
        for (const p of dots) { g.beginPath(); g.arc(p.x, p.y, params.size * p.r, 0, 7); g.fill(); }
      },
      destroy() { canvas.remove(); },
    };
  },
});
