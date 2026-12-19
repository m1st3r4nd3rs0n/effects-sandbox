import { defineEffect, range, color, text } from '../lib/core.js';
import { getImage, onImage } from '../lib/image.js';

const CSS = `
.fx-card-stage{position:absolute;inset:0;display:grid;place-items:center;perspective:1100px;overflow:hidden}
.fx-card{position:relative;width:min(300px,62vw);aspect-ratio:5/7;border-radius:20px;transform-style:preserve-3d;will-change:transform;box-shadow:0 40px 70px -24px rgb(0 0 0/.55)}
.fx-card>*{position:absolute;inset:0;border-radius:inherit}
.fx-card .pic{background-size:cover;background-position:96% 50%}
.fx-card .foil{mix-blend-mode:color-dodge;background:repeating-linear-gradient(115deg,#f36 0 6%,#fd5 9%,#5f9 14%,#4cf 19%,#a6f 25%,#f36 30%);background-size:260% 260%;background-position:var(--fx) var(--fy)}
.fx-card .shine{mix-blend-mode:soft-light;background:radial-gradient(circle at var(--mx) var(--my),#fff,transparent 60%)}
.fx-card .edge{box-shadow:inset 0 0 0 1.5px rgb(255 255 255/.35)}
.fx-card .name{inset:auto 22px 20px;border-radius:0;color:#fff;font:800 30px/1 "Schibsted Grotesk",system-ui,sans-serif;letter-spacing:-.03em;text-shadow:0 2px 14px rgb(0 0 0/.5)}`;

export default defineEffect({
  id: 'card', name: 'Foil card', group: 'Interface', stack: 'CSS', usesImage: true,
  blurb: 'A collectible card that tilts and catches the light. No canvas at all.',
  params: [text('title', 'Name', 'White Rabbit'), range('tilt', 'Tilt', 0, 45, 20, 1), range('depth', 'Name depth', 0, 120, 55, 5), range('foil', 'Foil', 0, 1, 0.38, 0.02), range('shine', 'Shine', 0, 1, 0.8, 0.05), range('scale', 'Size', 0.6, 2, 1.35, 0.05), color('ground', 'Ground', '#c96f4a')],
  create(host, params) {
    const stage = document.createElement('div'); stage.className = 'fx-card-stage';
    stage.innerHTML = `<style>${CSS}</style><div class="fx-card"><div class="pic"></div><div class="foil"></div><div class="shine"></div><div class="edge"></div><div class="name"></div></div>`;
    host.append(stage);
    const card = stage.querySelector('.fx-card'), $ = (c) => card.querySelector(c);
    const show = (img) => { $('.pic').style.backgroundImage = `url(${img.toDataURL('image/jpeg', 0.85)})`; };
    show(getImage()); const off = onImage(show);
    return {
      frame(dt, t, ptr) {
        const clamp = (v) => Math.max(-1, Math.min(1, v)), x = clamp((ptr.sx / ptr.w - 0.5) * 3), y = clamp((ptr.sy / ptr.h - 0.5) * 2.4);
        stage.style.background = params.ground;
        card.style.transform = `scale(${params.scale}) rotateY(${x * params.tilt}deg) rotateX(${-y * params.tilt}deg)`;
        card.style.setProperty('--mx', 50 + x * 50 + '%'); card.style.setProperty('--my', 50 + y * 50 + '%');
        card.style.setProperty('--fx', 50 + x * 45 + '%'); card.style.setProperty('--fy', 50 + y * 45 + '%');
        $('.foil').style.opacity = params.foil * (0.35 + 0.65 * Math.min(1, Math.hypot(x, y))); $('.shine').style.opacity = params.shine;
        $('.name').textContent = params.title; $('.name').style.transform = `translateZ(${params.depth}px)`;
      },
      destroy() { off(); stage.remove(); },
    };
  },
});
