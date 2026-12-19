// A real React component. The sandbox only hands it new props when a slider moves.
import { createElement as h, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { defineEffect, range, toggle, color } from '../lib/core.js';

const ITEMS = [['Notes', '#f2b632', 'M6 7h12M6 12h12M6 17h7'], ['Music', '#e5486d', 'M9 18V6l10-2v12M9 18a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zm10-2a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z'], ['Maps', '#3aa76d', 'M12 21s7-6.5 7-11.5A7 7 0 005 9.500C5 14.500 12 21 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z'],
  ['Mail', '#3f7fe0', 'M4 6h16v12H4zM4 7l8 6 8-6'], ['Camera', '#6d6a75', 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.500 3.500 0 100-7 3.500 3.500 0 000 7z'], ['Terminal', '#20242c', 'M5 7l5 5-5 5M12 18h7'], ['Photos', '#8a5be0', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4']];

function Dock({ size, zoom, reach, bounce, labels, ground, bar }) {
  const ref = useRef(null), icons = useRef([]), spring = useRef(ITEMS.map(() => ({ v: 0, s: 0 }))), mouse = useRef(null);
  const [hover, setHover] = useState(-1), [open, setOpen] = useState([1]), [hop, setHop] = useState(-1);
  useEffect(() => {
    let raf, last = performance.now();
    const tick = (now) => {
      raf = requestAnimationFrame(tick); const dt = Math.min(Math.max((now - last) / 1000, 0), 1 / 30); last = now;
      const box = ref.current.getBoundingClientRect(), mid = box.left + box.width / 2, slot = size + 12;
      spring.current.forEach((p, i) => {
        const x = mid + (i - (ITEMS.length - 1) / 2) * slot, goal = mouse.current === null ? 0 : Math.exp(-(((mouse.current - x) / reach) ** 2));
        p.s += ((goal - p.v) * 320 - p.s * (36 - bounce * 28)) * dt; p.v += p.s * dt;
        const px = size * (1 + (zoom - 1) * Math.max(0, p.v)); icons.current[i].style.width = icons.current[i].style.height = px + 'px'; icons.current[i].style.borderRadius = px * 0.24 + 'px';
      });
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [size, zoom, reach, bounce]);
  const click = (i) => { setOpen((o) => (o.includes(i) ? o.filter((n) => n !== i) : [...o, i])); setHop(i); };
  return h('div', { style: { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: ground } },
    h('style', null, '@keyframes fx-hop{30%{transform:translateY(-34px)}60%{transform:none}78%{transform:translateY(-11px)}}'),
    h('div', { ref, onPointerMove: (e) => { mouse.current = e.clientX; }, onPointerLeave: () => { mouse.current = null; setHover(-1); },
      style: { display: 'flex', alignItems: 'flex-end', gap: 12, height: size + 26, padding: '0 14px 14px', borderRadius: 24, background: bar, boxShadow: '0 24px 50px -18px rgb(0 0 0/.45)' } },
      ITEMS.map(([name, tint, d], i) => h('button', { key: name, 'aria-label': name, 'aria-pressed': open.includes(i), ref: (el) => { if (el) icons.current[i] = el; }, onClick: () => click(i), onPointerEnter: () => setHover(i), onAnimationEnd: () => setHop(-1),
        style: { position: 'relative', flex: 'none', display: 'grid', placeItems: 'center', padding: 0, border: 0, cursor: 'pointer', color: '#fff', background: tint, width: size, height: size, animation: hop === i ? 'fx-hop .7s ease-out' : 'none' } },
        h('svg', { viewBox: '0 0 24 24', width: '56%', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d })),
        labels && hover === i && h('span', { style: { position: 'absolute', bottom: 'calc(100% + 12px)', padding: '5px 10px', borderRadius: 8, background: '#15171a', font: '600 13px "Schibsted Grotesk",system-ui,sans-serif', whiteSpace: 'nowrap' } }, name),
        open.includes(i) && h('i', { style: { position: 'absolute', bottom: -9, width: 5, height: 5, borderRadius: 9, background: '#15171a' } })))));
}

export default defineEffect({
  id: 'dock', name: 'Springy dock', group: 'Interface', stack: 'React',
  blurb: 'A menu that swells under the pointer. Click an icon to open it.',
  params: [range('size', 'Icon size', 32, 90, 60, 1), range('zoom', 'Zoom', 1, 3, 1.9, 0.05), range('reach', 'Reach', 30, 260, 100, 5), range('bounce', 'Bounce', 0, 1, 0.45, 0.05), toggle('labels', 'Labels', true), color('bar', 'Bar', '#f3efe4'), color('ground', 'Ground', '#7fa8c9')],
  create(host, params) {
    const el = document.createElement('div'); el.style.cssText = 'position:absolute;inset:0'; host.append(el);
    const root = createRoot(el), draw = () => root.render(h(Dock, { ...params })); draw();
    return { changed: draw, destroy() { root.unmount(); el.remove(); } };
  },
});
