// The picture that glass, ripple, glitch and shatter effects bend.
// Starts as a generated poster; call setImage(file) to use your own.
const listeners = new Set();
let current = null;

function poster() {
  const c = document.createElement('canvas');
  c.width = 1920; c.height = 1200;
  const g = c.getContext('2d');
  g.fillStyle = '#10243f'; g.fillRect(0, 0, 1920, 1200);
  const rings = ['#f4b942', '#ef6f4c', '#d8456b', '#7a3b8f', '#2c4a9a', '#1b8a8f'];
  rings.forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(1330, 640, 620 - i * 98, 0, 7); g.fill(); });
  g.strokeStyle = 'rgba(247,241,223,.16)'; g.lineWidth = 2;
  for (let x = 0; x <= 1920; x += 80) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 1200); g.stroke(); }
  for (let y = 0; y <= 1200; y += 80) { g.beginPath(); g.moveTo(0, y); g.lineTo(1920, y); g.stroke(); }
  g.fillStyle = '#f7f1df'; g.font = '800 232px "Schibsted Grotesk", system-ui, sans-serif'; g.textBaseline = 'alphabetic';
  ['follow', 'the white', 'rabbit'].forEach((w, i) => g.fillText(w, 330, 450 + i * 218));
  return c;
}
export const getImage = () => (current ??= poster());
export function onImage(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export async function setImage(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  current = c;
  listeners.forEach((fn) => fn(c));
}
