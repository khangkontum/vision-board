// Pictures on a plain ground (a product on white, a logo on a colour): the ground is found by flooding in
// from the edges, soft shadows included. No model needed, done in a blink.
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function load(img, max) { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(1, max / Math.max(iw, ih)), c = canvas(Math.max(1, Math.round(iw * k)), Math.max(1, Math.round(ih * k))), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); return { c, d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; }
// the colour most of the border has, or null if the border is not one colour
function ground({ d, w, h }) {
  const B = []; const s = Math.max(1, Math.round((w + h) / 500)); for (let x = 0; x < w; x += s) B.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += s) B.push(y * w, y * w + w - 1);
  const mid = k => { const v = B.map(i => d[i * 4 + k]).sort((a, b) => a - b); return v[v.length >> 1]; }, b = [mid(0), mid(1), mid(2)], near = B.filter(i => d[i * 4 + 3] > 250 && Math.abs(d[i * 4] - b[0]) + Math.abs(d[i * 4 + 1] - b[1]) + Math.abs(d[i * 4 + 2] - b[2]) < 30).length;
  return near / B.length > .8 ? b : null;
}
export const isPlain = img => { try { return !!ground(load(img, 300)); } catch { return false; } };
// resolves {canvas,x,y,w,h} like the scissors do, or null when there is no clear thing on a plain ground
export function lift(img) {
  const p = load(img, 1400), b = ground(p); if (!b) return null; const { c, d, w, h } = p, N = w * h, bl = (b[0] + b[1] + b[2]) / 3, out = new Uint8Array(N), Q = new Int32Array(N); let a = 0, z = 0;
  const bb = b[0] * b[0] + b[1] * b[1] + b[2] * b[2] || 1, like = i => { if (bl < 40) return d[i] + d[i + 1] + d[i + 2] < bl * 3 + 45; const k = (d[i] * b[0] + d[i + 1] * b[1] + d[i + 2] * b[2]) / bb; return k > .56 && k < 1.14 && Math.abs(d[i] - k * b[0]) + Math.abs(d[i + 1] - k * b[1]) + Math.abs(d[i + 2] - k * b[2]) < 26; }; // the ground, or the ground in shade
  const push = i => { if (!out[i] && like(i * 4)) { out[i] = 1; Q[z++] = i; } }; for (let x = 0; x < w; x++) { push(x); push(N - 1 - x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  const step = (i, j) => { if (out[j]) return; const p = i * 4, q = j * 4; if (Math.abs(d[p] - d[q]) + Math.abs(d[p + 1] - d[q + 1]) + Math.abs(d[p + 2] - d[q + 2]) < 27 && like(q)) { out[j] = 1; Q[z++] = j; } }; // shade comes on slowly, a thing has an edge
  while (a < z) { const i = Q[a++], x = i % w; if (x) step(i, i - 1); if (x < w - 1) step(i, i + 1); if (i >= w) step(i, i - w); if (i < N - w) step(i, i + w); }
  // keep real things, drop crumbs; what is left of the shade right at the edge goes too
  const id = new Int32Array(N), big = [0]; for (let s = 0; s < N; s++) if (!out[s] && !id[s]) { const n = big.length; a = z = 0; Q[z++] = s; id[s] = n; while (a < z) { const i = Q[a++], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !out[j] && !id[j]) { id[j] = n; Q[z++] = j; } } big.push(z); }
  const top = Math.max(...big.slice(0, 50000)), m = canvas(w, h), mg = m.getContext('2d', { willReadFrequently: true }), I = mg.createImageData(w, h); let n = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < N; i++) { if (out[i] || big[id[i]] < Math.max(40, top * .004)) continue; n++; I.data[i * 4 + 3] = 255; const x = i % w, y = i / w | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  // a thing of nearly the ground's own colour falls apart or loses bits: better left to the smart scissors
  let same = 0; for (let i = 0; i < N; i++) if (I.data[i * 4 + 3] && like(i * 4)) same++; const parts = big.filter(v => v >= Math.max(40, top * .004)).length; if (n < N * .004 || n > N * .93 || (parts > 5 && top < n * .85) || same > n * .08) return null; mg.putImageData(I, 0, 0);
  // soft edge, one pixel in, so that no rim of the old ground stays
  const s = canvas(w, h), sg = s.getContext('2d', { willReadFrequently: true }); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { sg.globalAlpha = 1 / (5 + y * 3 + x + 0); sg.drawImage(m, x, y); } const S = sg.getImageData(0, 0, w, h); for (let i = 3; i < S.data.length; i += 4) S.data[i] = I.data[i] ? Math.max(0, Math.min(255, (S.data[i] - 120) * 1.95)) : 0; sg.putImageData(S, 0, 0);
  const o = canvas(x1 - x0 + 1, y1 - y0 + 1), og = o.getContext('2d'); og.drawImage(s, -x0, -y0); og.globalCompositeOperation = 'source-in'; og.drawImage(c, -x0, -y0); return { canvas: o, x: x0 / w, y: y0 / h, w: o.width / w, h: o.height / h };
}
