# Effects Sandbox

Eighteen live web effects with sliders, and the code to use each one on your own site.

**[Open the live demo](https://m1st3r4nd3rs0n.github.io/effects-sandbox/)**

![Effects Sandbox](shot.webp)

## What's inside

| Group | Effects |
|---|---|
| Liquid | Smoke, Ripples, Liquid metal, Lava |
| Glass | Liquid glass, Glass object |
| Space | Neon tubes, Particle morph, Disco floor, Network |
| Light | Aurora, Prism wave, Code rain |
| Picture | Glitch, Shatter |
| Interface | Elastic type, Foil card, Springy dock |

Built with WebGL and GLSL, Three.js, canvas, CSS and React. No build step.

Press **Shuffle** for a surprise, **Get the code** for JavaScript or React, and drop a picture on the page to use your own.

Keys: arrows change effect, `S` shuffles, `Space` pauses, `H` hides the panels, `F` goes full screen.

## Run it

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly won't work, because browsers block JavaScript modules on `file://`.

## Use an effect

Copy the `effects` and `lib` folders next to your page (and `fluid-cursor.js` for Smoke):

```html
<div id="fx" style="position: relative; height: 100vh"></div>
<script type="module">
  import effect from './effects/glass.js';
  const fx = effect.mount(document.getElementById('fx'), { width: 300, frost: 0.5 });
  // fx.set('width', 420), fx.pause(), fx.play(), fx.destroy()
</script>
```

Three.js and React effects also need an import map. **Get the code** includes it.

## Add your own

Make a file in `effects/` that exports `defineEffect({ id, name, stack, params, create })`, then add it to `GROUPS` in `app.js`. The sliders, links and code export are built from `params`. `effects/network.js` is a short one to start from.

## Credits

Every effect here is written from scratch. Smoke follows the technique made popular by Pavel Dobryakov's
[WebGL-Fluid-Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) (MIT), based on Jos Stam's
"Real-Time Fluid Dynamics for Games" (GDC 2003). [Three.js](https://threejs.org) and [React](https://react.dev) are MIT and load from a CDN.

Fonts: Schibsted Grotesk and Geist Mono, both under the SIL Open Font License.

MIT licence.
