import { defineEffect, range, color, text } from '../lib/core.js';

export default defineEffect({
  id: 'type', name: 'Elastic type', group: 'Interface', stack: 'JavaScript',
  blurb: 'Letters that swell and lean as you pass. Type your own words.',
  params: [text('words', 'Words', 'touch this'), range('size', 'Size', 4, 20, 10, 0.5), range('reach', 'Reach', 60, 600, 260, 10), range('lift', 'Lift', -80, 80, 34, 2), range('lean', 'Lean', 0, 60, 18, 1),
    range('thin', 'Resting weight', 400, 900, 400, 10), range('thick', 'Near weight', 400, 900, 900, 10), color('ink', 'Ink', '#1f2a1c'), color('hot', 'Near ink', '#e0401f'), color('ground', 'Ground', '#b9d49a')],
  create(host, params) {
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden;line-height:.95;letter-spacing:-.045em;font-family:"Schibsted Grotesk",system-ui,sans-serif;user-select:none;-webkit-user-select:none';
    const line = document.createElement('div'); box.append(line); host.append(box);
    let letters = [], W = 1;
    const build = () => {
      line.textContent = ''; line.setAttribute('role', 'img'); line.setAttribute('aria-label', params.words);
      letters = params.words.split(' ').flatMap((word, i) => {
        if (i) line.append(' ');
        const w = document.createElement('span'); w.style.cssText = 'display:inline-block;white-space:nowrap'; line.append(w);
        return [...word].map((ch) => { const el = document.createElement('span'); el.textContent = ch; el.style.cssText = 'display:inline-block;will-change:transform'; w.append(el); return { el, k: 0 }; });
      });
    };
    build();
    return {
      changed(k) { if (k === 'words') build(); },
      resize(w) { W = w; },
      frame(dt, t, ptr) {
        box.style.background = params.ground; line.style.fontSize = W * params.size / 100 + 'px'; line.style.maxWidth = W * 0.6 + 'px';
        const r = host.getBoundingClientRect(), at = letters.map(({ el }) => { const b = el.parentNode.getBoundingClientRect(); return [b.left - r.left + el.offsetLeft - el.parentNode.offsetLeft + el.offsetWidth / 2, b.top - r.top + b.height / 2]; });
        letters.forEach((l, i) => {
          const dx = at[i][0] - ptr.sx, d = Math.hypot(dx, at[i][1] - ptr.sy), goal = Math.exp(-((d / params.reach) ** 2) * 2);
          l.k += (goal - l.k) * (1 - Math.exp(-dt * 12));
          l.el.style.fontWeight = Math.round(params.thin + (params.thick - params.thin) * l.k);
          l.el.style.transform = `translateY(${-params.lift * l.k}px) rotate(${Math.sign(dx) * Math.min(1, Math.abs(dx) / 80) * params.lean * l.k}deg)`;
          l.el.style.color = `color-mix(in oklab, ${params.hot} ${l.k * 100}%, ${params.ink})`;
        });
      },
      destroy() { box.remove(); },
    };
  },
});
