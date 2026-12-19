// Shared by every effect: parameter helpers, the frame loop, pointer tracking.

export const range = (key, label, min, max, value, step = (max - min) / 100) => ({ type: 'range', key, label, min, max, step, value });
export const color = (key, label, value) => ({ type: 'color', key, label, value });
export const toggle = (key, label, value) => ({ type: 'toggle', key, label, value });
export const select = (key, label, options, value = options[0]) => ({ type: 'select', key, label, options, value });
export const text = (key, label, value) => ({ type: 'text', key, label, value });

export const defaults = (params) => Object.fromEntries(params.map((p) => [p.key, p.value]));
export const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/**
 * Wraps an effect so it can be mounted on any element:
 *   const fx = effect.mount(element, { size: 2 });
 *   fx.set('size', 3); fx.pause(); fx.play(); fx.destroy();
 */
export function defineEffect(def) {
  def.mount = (host, options = {}) => {
    const params = { ...defaults(def.params), ...options };
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const parts = def.create(host, params);
    const loop = startLoop(host, parts);
    return {
      params,
      set(key, value) { params[key] = value; parts.changed?.(key, value); },
      pause: loop.pause,
      play: loop.play,
      destroy() { loop.stop(); parts.destroy?.(); },
    };
  };
  return def;
}

function startLoop(host, { frame, resize, press }) {
  // x, y: pointer in CSS pixels. sx, sy: the same, smoothed. vx, vy: smoothed speed.
  const ptr = { x: 0, y: 0, sx: 0, sy: 0, vx: 0, vy: 0, w: 1, h: 1, down: false };
  let lastMove = -1e9, raf = 0, last = 0, time = 0, running = false, stopped = false;

  const measure = () => {
    ptr.w = Math.max(1, host.clientWidth);
    ptr.h = Math.max(1, host.clientHeight);
    resize?.(ptr.w, ptr.h, Math.min(devicePixelRatio || 1, 2));
  };
  const move = (e) => {
    const r = host.getBoundingClientRect();
    ptr.x = e.clientX - r.left;
    ptr.y = e.clientY - r.top;
    lastMove = performance.now();
  };
  const down = (e) => { move(e); ptr.down = true; press?.(ptr); };
  const up = () => { ptr.down = false; };

  measure();
  ptr.x = ptr.sx = ptr.w / 2;
  ptr.y = ptr.sy = ptr.h / 2;
  const observer = new ResizeObserver(() => { if (!stopped) { measure(); if (!running) draw(0); } });
  observer.observe(host);
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerdown', down);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);

  function draw(dt) {
    time += dt;
    // With no pointer around, drift slowly so the effect still shows what it does.
    if (performance.now() - lastMove > 2500) {
      const k = 1 - Math.exp(-dt * 2);
      ptr.x += (ptr.w * (0.5 + 0.22 * Math.sin(time * 0.8)) - ptr.x) * k;
      ptr.y += (ptr.h * (0.5 + 0.24 * Math.sin(time * 1.3)) - ptr.y) * k;
    }
    const k = 1 - Math.exp(-dt * 9), px = ptr.sx, py = ptr.sy;
    ptr.sx += (ptr.x - ptr.sx) * k;
    ptr.sy += (ptr.y - ptr.sy) * k;
    if (dt) {
      ptr.vx += ((ptr.sx - px) / dt - ptr.vx) * k;
      ptr.vy += ((ptr.sy - py) / dt - ptr.vy) * k;
    }
    frame?.(dt, time, ptr);
  }
  function tick(now) {
    raf = requestAnimationFrame(tick);
    // A slow first load can put this frame's timestamp before play(), so never step backwards.
    draw(Math.min(Math.max((now - last) / 1000, 0), 0.05));
    last = now;
  }
  const play = () => { if (running || stopped) return; running = true; last = performance.now(); raf = requestAnimationFrame(tick); };
  const pause = () => { running = false; cancelAnimationFrame(raf); };
  play();

  return {
    play, pause,
    stop() {
      pause(); stopped = true; observer.disconnect();
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerdown', down);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    },
  };
}

export function addCanvas(host) {
  const c = document.createElement('canvas');
  c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  host.append(c);
  return c;
}
