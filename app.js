import { defaults } from './lib/core.js';
import { setImage } from './lib/image.js';

// [file, name, accent]. Files load only when picked.
const GROUPS = {
  Liquid: [['fluid', 'Smoke', '#b79cff'], ['ripples', 'Ripples', '#56c7e8'], ['metal', 'Liquid metal', '#c9d3ea'], ['lava', 'Lava', '#ff8a3d']],
  Glass: [['glass', 'Liquid glass', '#f4b942'], ['crystal', 'Glass object', '#8fd6d0']],
  Space: [['tubes', 'Neon tubes', '#ff6a9c'], ['morph', 'Particle morph', '#ffd27a'], ['disco', 'Disco floor', '#ff9a5c'], ['network', 'Network', '#8fb0ff']],
  Light: [['aurora', 'Aurora', '#52eeb0'], ['wave', 'Prism wave', '#ffffff'], ['rain', 'Code rain', '#37e06b']],
  Picture: [['glitch', 'Glitch', '#ff7a8a'], ['shatter', 'Shatter', '#f4b942']],
  Interface: [['type', 'Elastic type', '#b9d49a'], ['card', 'Foil card', '#f0926b'], ['dock', 'Springy dock', '#9cc4e4']],
};
const ALL = Object.values(GROUPS).flat();
const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let effect, fx, host, paused = false, turn = 0, tab = 'js';

/* ---------- the list ---------- */
for (const [group, items] of Object.entries(GROUPS)) {
  const box = document.createElement('div'), h = document.createElement('h3');
  h.textContent = group; $('list').append(h, box);
  for (const [id, name] of items) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name; b.dataset.id = id; b.onclick = () => open(id);
    box.append(b);
  }
}

/* ---------- loading an effect ---------- */
async function open(id, options = {}) {
  const mine = ++turn;
  fx?.destroy(); fx = null; host?.remove();
  host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0'; $('stage').append(host);
  say('');
  document.documentElement.style.setProperty('--hue', ALL.find((e) => e[0] === id)[2]);
  document.querySelectorAll('#list button').forEach((b) => {
    const on = b.dataset.id === id; b.setAttribute('aria-current', on);
    if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' });
  });
  let mod;
  try { mod = await import(`./effects/${id}.js`); await document.fonts.load('800 20px "Schibsted Grotesk"'); }
  catch (e) { if (mine === turn) { console.error(e); say('This effect did not load. Check your connection, then pick it again.'); } return; }
  if (mine !== turn) return;
  effect = mod.default;
  const known = Object.fromEntries(effect.params.filter((p) => p.key in options).map((p) => [p.key, read(p, options[p.key])]));
  $('name').textContent = effect.name; $('stack').textContent = effect.stack; $('blurb').textContent = effect.blurb;
  $('imageRow').hidden = !effect.usesImage;
  document.title = `${effect.name} · Effects Sandbox`;
  try { fx = effect.mount(host, known); }
  catch (e) { console.error(e); drawControls({ ...defaults(effect.params), ...known }); say(e.message); return; }
  drawControls(fx.params); setHash();
  setPaused(false);
  if (reduced.matches) setTimeout(() => { if (mine === turn) setPaused(true); }, 900);
}
// Values from a link are strings, and may be anything: keep only what the control allows.
function read(p, v) {
  if (p.type === 'range') return Number.isFinite(+v) ? Math.min(p.max, Math.max(p.min, +v)) : p.value;
  if (p.type === 'toggle') return v === true || v === 'true';
  if (p.type === 'color') return /^#[0-9a-f]{6}$/i.test(v) ? v : p.value;
  if (p.type === 'select') return p.options.includes(v) ? v : p.value;
  return String(v).slice(0, 80);
}
function say(text) { $('message').textContent = text; $('message').hidden = !text; }

/* ---------- controls ---------- */
const format = (p, v) => (p.step >= 1 ? String(Math.round(v)) : (+v).toFixed(p.step < 0.01 ? 3 : p.step < 0.1 ? 2 : p.step < 1 && (p.step * 10) % 1 ? 2 : 1));
function drawControls(values) {
  $('controls').textContent = '';
  for (const p of effect.params) {
    const row = document.createElement('div'), label = document.createElement('label');
    row.className = p.type === 'range' ? 'row' : 'row wide';
    label.textContent = p.label; label.htmlFor = 'c-' + p.key;
    const input = document.createElement(p.type === 'select' ? 'select' : 'input'); input.id = 'c-' + p.key;
    row.append(label, input);
    if (p.type === 'select') { for (const o of p.options) input.add(new Option(o, o)); input.value = values[p.key]; }
    else if (p.type === 'toggle') { input.type = 'checkbox'; input.checked = values[p.key]; }
    else if (p.type === 'range') { Object.assign(input, { type: 'range', min: p.min, max: p.max, step: p.step }); input.value = values[p.key]; }
    else { input.type = p.type; input.value = values[p.key]; }
    const out = p.type === 'range' ? row.appendChild(document.createElement('output')) : null;
    const paint = () => { if (out) { out.textContent = format(p, +input.value); input.style.setProperty('--p', (input.value - p.min) / (p.max - p.min) * 100 + '%'); } };
    paint();
    input.addEventListener('input', () => { fx?.set(p.key, p.type === 'toggle' ? input.checked : p.type === 'range' ? +input.value : input.value); paint(); setHash(); });
    $('controls').append(row);
  }
}
function setAll(values) { for (const [k, v] of Object.entries(values)) if (fx.params[k] !== v) fx.set(k, v); drawControls(fx.params); setHash(); }
const changes = () => Object.fromEntries(effect.params.filter((p) => fx && fx.params[p.key] !== p.value).map((p) => [p.key, fx.params[p.key]]));

function shuffle() {
  if (!fx) return;
  const spin = Math.random() * 360, next = {};
  effect.params.forEach((p, i) => {
    if (p.type === 'range') { // lean towards the default so results stay usable
      const v = p.value + (Math.random() + Math.random() - 1) * (p.max - p.min) * 0.55;
      next[p.key] = +(Math.round(Math.min(p.max, Math.max(p.min, v)) / p.step) * p.step).toFixed(4);
    } else if (p.type === 'select') next[p.key] = p.options[Math.floor(Math.random() * p.options.length)];
    else if (p.type === 'color') next[p.key] = turnHue(p.value, spin + i * 12);
  });
  setAll(next);
}
// Turns the hue and keeps lightness, so dark grounds stay dark and inks stay readable.
function turnHue(hex, deg) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  let h = !d ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + deg + 360) % 360;
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round((l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/* ---------- link to a look ---------- */
let hashTimer;
const hash = () => '#' + new URLSearchParams({ fx: effect.id, ...changes() });
function setHash() { clearTimeout(hashTimer); hashTimer = setTimeout(() => history.replaceState(null, '', hash()), 200); }
function openFromHash() {
  const q = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  open(ALL.some((e) => e[0] === q.fx) ? q.fx : 'fluid', q);
}
addEventListener('hashchange', openFromHash);

/* ---------- code ---------- */
function snippet() {
  const diff = JSON.stringify(changes(), null, 2).replace(/"(\w+)":/g, '$1:').replace(/"/g, "'");
  const comp = effect.name.replace(/(^|\s)(\w)/g, (_, __, c) => c.toUpperCase());
  const three = effect.stack === 'Three.js', react = effect.stack === 'React';
  const needs = three ? `
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"
} }
</script>` : react ? `
<script type="importmap">
{ "imports": {
  "react": "https://esm.sh/react@19.3.1",
  "react-dom/client": "https://esm.sh/react-dom@19.3.1/client?external=react"
} }
</script>` : '';
  const folders = `the effects and lib folders${effect.id === 'fluid' ? ', plus fluid-cursor.js,' : ''}`;
  if (tab === 'js') return [`Copy ${folders} from the repo next to your page. Only the settings you changed are listed.`,
`<div id="fx" style="position: relative; height: 100vh"></div>
${needs}
<script type="module">
  import effect from './effects/${effect.id}.js';

  const fx = effect.mount(document.getElementById('fx'), ${diff.replace(/\n/g, '\n  ')});

  // fx.set('${effect.params[0].key}', value), fx.pause(), fx.play(), fx.destroy()
</script>`.replace('\n\n\n', '\n\n')];
  if (tab === 'react') return [`Copy ${folders} into your project.${three ? ' Then run: npm install three' : ''}`,
`import { useEffect, useRef } from 'react';
import effect from './effects/${effect.id}.js';

const look = ${diff};

export function ${comp}({ options = look, ...props }) {
  const ref = useRef(null);

  useEffect(() => {
    const fx = effect.mount(ref.current, options);
    return () => fx.destroy();
  }, [options]);

  return <div ref={ref} style={{ position: 'relative', height: '100vh' }} {...props} />;
}`];
  return ['The whole effect. It uses the small helpers in the lib folder.', null];
}
const sources = {};
async function drawCode() {
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
  let [note, code] = snippet(); const id = effect.id, t = tab;
  $('note').textContent = note;
  if (code === null) code = await (sources[id] ??= fetch(`./effects/${id}.js`).then((r) => r.text()));
  if (t === tab && id === effect.id) { $('snippet').textContent = code; $('snippet').parentElement.scrollTop = 0; }
}
async function copy(button, text) {
  const was = button.dataset.label ??= button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Copy blocked by the browser'; }
  setTimeout(() => { button.textContent = was; }, 1400);
}

/* ---------- buttons, keys, files ---------- */
function setPaused(v) { paused = v; if (v) fx?.pause(); else fx?.play(); $('pause').textContent = v ? 'Play' : 'Pause'; $('pause').setAttribute('aria-pressed', v); }
function setBare(v) { document.body.classList.toggle('bare', v); $('show').hidden = !v; if (!v) return; wake(); }
let sleep; function wake() { document.body.classList.add('awake'); clearTimeout(sleep); sleep = setTimeout(() => document.body.classList.remove('awake'), 1800); }
const step = (n) => { const i = ALL.findIndex((e) => e[0] === document.querySelector('#list [aria-current=true]')?.dataset.id); open(ALL[(i + n + ALL.length) % ALL.length][0]); };
const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
async function useFile(file) {
  if (!file) return;
  try { await setImage(file); if (!effect.usesImage) await open('glass'); } catch { say('That file is not a picture this browser can open. Try a JPG, PNG or WebP.'); setTimeout(() => say(''), 3500); }
}
$('shuffle').onclick = shuffle;
$('reset').onclick = () => fx && setAll(defaults(effect.params));
$('pause').onclick = () => setPaused(!paused);
$('full').onclick = full;
$('hide').onclick = () => setBare(true);
$('show').onclick = () => setBare(false);
$('image').onclick = () => $('file').click();
$('file').onchange = (e) => { useFile(e.target.files[0]); e.target.value = ''; };
$('code').onclick = () => { if (!fx) return; drawCode(); $('sheet').showModal(); };
$('close').onclick = () => $('sheet').close();
$('sheet').onclick = (e) => { if (e.target === $('sheet')) $('sheet').close(); };
document.querySelectorAll('.tabs button').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; drawCode(); }; });
$('copy').onclick = (e) => copy(e.currentTarget, $('snippet').textContent);
$('link').onclick = (e) => copy(e.currentTarget, location.href.split('#')[0] + hash());
// After a mouse click, let go of the button so Space pauses instead of pressing it again.
addEventListener('click', (e) => { if (e.detail && !$('sheet').open) e.target.closest?.('button')?.blur(); });
addEventListener('pointermove', wake);
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); useFile(e.dataTransfer.files[0]); });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || $('sheet').open || e.target.matches('input, select')) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowdown' || k === 'arrowright') { e.preventDefault(); step(1); }
  else if (k === 'arrowup' || k === 'arrowleft') { e.preventDefault(); step(-1); }
  else if (k === ' ' && !e.target.matches('button')) { e.preventDefault(); setPaused(!paused); }
  else if (k === 'h') setBare(!document.body.classList.contains('bare'));
  else if (k === 'f') full();
  else if (k === 's') shuffle();
});
openFromHash();
