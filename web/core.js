// The board's paper craft: one set of drawing functions for editing, viewing and the exported picture.
// Board units: every board is 100 wide. A piece is {i,t,x,y,r,...} with x,y at its centre and r in degrees.
export const W = 100, SHAPES = { wide: 64, square: 100, tall: 140, phone: 178 };
export const COLORS = ['#fffdf8', '#1d1a18', '#ffc629', '#e0322b', '#1463ff', '#ffb3cd', '#7fe0d2', '#1b6b60', '#ff7a3d', '#b79bff', '#ecd76e', '#43573f', '#8c5a3c', '#f4a79d', '#8fb8de', '#7a1f2b'];
export const INK = '#1d1a18', PAPER = '#fffdf8';
export const PHOTO_STYLES = ['torn', 'plain', 'pol', 'edge', 'round', 'arch', 'heart', 'flower'], TEXT_STYLES = ['mag', 'hand', 'fat', 'slip', 'big', 'brush', 'type', 'bold', 'letter'], CUT_STYLES = ['sticker', 'line', 'clean'];
export const BACKS = ['paper', 'cork', 'grid', 'dots'];
const HAND = '600 100px "Shantell Sans"', FACES = ['800 italic 100px "Playfair Display"', '400 100px Anton', '400 100px "Dela Gothic One"', '900 100px "Playfair Display"', '400 100px Bungee'], BRUSH = '400 100px Pacifico', BIG = '900 100px "Playfair Display"', CHUNK = '400 100px "Dela Gothic One"', FAT = '800 100px Grandstander', TYPE = '400 100px Tinos', BOLD = '800 100px "Be Vietnam Pro"', LETTER = '400 100px Mynerve';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const height = d => SHAPES[d.shape] || 64;
export const uid = () => Math.random().toString(36).slice(2, 9);
const seedOf = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) % 2147483646 + 1; };
const rng = s => { let n = seedOf(s); return () => (n = n * 16807 % 2147483647) / 2147483647; };
// A colour is a place in a list, or a code like #a1b2c3 that somebody typed.
export const hex = s => { s = String(s ?? '').trim().toLowerCase(); const m = s.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/); if (m) return '#' + m.slice(1, 4).map(n => Math.min(255, +n).toString(16).padStart(2, '0')).join(''); s = s.replace(/^#/, ''); return /^[0-9a-f]{3}$/.test(s) ? '#' + [...s].map(c => c + c).join('') : /^[0-9a-f]{6}$/.test(s) ? '#' + s : ''; };
export const pickOf = (L, c) => typeof c === 'string' ? c : L[c % L.length], hue = c => pickOf(COLORS, c);
const pale = c => { const n = parseInt(hue(c).slice(1), 16); return Math.min(n >> 16, n >> 8 & 255, n & 255) > 238; };
export const dark = c => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 < 140; };
const on = c => dark(c) ? '#fff' : INK;

export const fontsReady = () => Promise.all([HAND, ...FACES, BRUSH, FAT, TYPE, BOLD, LETTER].flatMap(f => ['Aa!', 'ăâđêôơưếộự'].map(s => document.fonts.load(f, s).catch(() => 0))));

// only what this board is written in, so that a shared board doesn't wait for all of them
export const fontsOf = doc => Promise.all(doc.pieces.flatMap(p => p.t === 's' ? [[CHUNK, 'Aa 2027']] : p.t !== 'x' ? [] : (p.st === 'mag' ? FACES : [fontOf(p)]).map(f => [f, p.s + p.s.toLocaleUpperCase()])).map(([f, s]) => document.fonts.load(f, s).catch(() => 0)));

// ---- pictures ----
const SRC = /^(\/s\/[a-z]{1,20}\.webp|\/i\/[a-z2-7]{16}\/[a-z2-7]{16}\.(jpg|png|webp)|blob:.+)$/;
const pics = new Map();
export function picture(src) {
  if (!pics.has(src)) pics.set(src, new Promise((ok, no) => {
    if (!SRC.test(src)) return no(new Error('address'));
    const m = new Image(); m.onload = () => ok(m); m.onerror = () => { pics.delete(src); no(new Error('load')); }; m.src = src;
  }));
  return pics.get(src);
}
export const samePicture = (from, to) => { if (pics.has(from)) pics.set(to, pics.get(from)); };

// A document from the network is only data: keep known fields, numbers in range.
const num = (v, a, b, d) => Number.isFinite(v) ? clamp(v, a, b) : d;
const tint = v => /^#[0-9a-f]{6}$/.test(v) ? v : num(v, 0, 99, 0) | 0;
export function clean(d) {
  d = d && typeof d === 'object' ? d : {};
  const o = { v: 1, name: String(d.name || '').slice(0, 80), shape: SHAPES[d.shape] ? d.shape : 'wide', back: BACKS.includes(d.back) ? d.back : 'paper', bc: tint(d.bc), wall: tint(d.wall), year: num(d.year, 2000, 2200, new Date().getFullYear()) | 0, pieces: [] };
  const seen = new Set();
  for (const p of Array.isArray(d.pieces) ? d.pieces.slice(0, 500) : []) {
    if (!p || !'pcxsk'.includes(p.t) || typeof p.t !== 'string' || p.t.length !== 1) continue;
    const q = { i: /^\w{1,24}$/.test(p.i) && !seen.has(p.i) ? p.i : uid(), t: p.t, x: num(p.x, -40, 140, 50), y: num(p.y, -40, 220, 30), r: num(p.r, -3600, 3600, 0), c: p.k === 'flag' ? num(p.c, 0, 99, 0) | 0 : tint(p.c) };
    seen.add(q.i);
    if ('pcs'.includes(p.t) || p.t === 'k') { q.w = num(p.w, 1, 200, 20); q.h = num(p.h, 1, 200, 20); }
    if (p.t === 'p' || p.t === 'c') { if (!SRC.test(p.src)) continue; q.src = p.src; q.st = String(p.st); q.fl = p.fl ? 1 : 0; }
    if (p.t === 'p') { const c = Array.isArray(p.crop) ? p.crop : []; const w = num(c[2], .01, 1, 1), h = num(c[3], .01, 1, 1); q.crop = [num(c[0], 0, 1 - w, 0), num(c[1], 0, 1 - h, 0), w, h]; }
    if (p.t === 'x') { q.s = String(p.s || '').slice(0, 300); q.st = TEXT_STYLES.includes(p.st) ? p.st : 'hand'; q.f = num(p.f, .5, 40, 4); }
    if (p.t === 's') { if (!STICKERS[p.k]) continue; q.k = p.k; }
    if (p.t === 'k') { q.sw = num(p.sw, .1, 10, .8); q.pts = (Array.isArray(p.pts) ? p.pts : []).slice(0, 4000).map(n => num(n, -1, 2, 0)); if (q.pts.length < 4) continue; }
    o.pieces.push(q);
  }
  return o;
}

// ---- paper edges ----
function teeth(g, w, h, a, b, r) {
  // ragged rectangle: a = base inset, b = depth of the teeth
  const P = [], step = 1.05, n = Math.max(4, Math.round(w / step)), m = Math.max(4, Math.round(h / step)), t = () => a + r() * b;
  for (let i = 0; i < n; i++) P.push([i / n * w, t()]);
  for (let i = 0; i < m; i++) P.push([w - t(), i / m * h]);
  for (let i = n; i > 0; i--) P.push([i / n * w, h - t()]);
  for (let i = m; i > 0; i--) P.push([t(), i / m * h]);
  g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x - w / 2, y - h / 2) : g.moveTo(x - w / 2, y - h / 2)); g.closePath();
}
const shade = (g, u, k = 1) => { g.shadowColor = `rgba(26,13,0,${.36 * k})`; g.shadowBlur = .75 * u; g.shadowOffsetY = .22 * u; };
const noShade = g => { g.shadowColor = 'transparent'; };
const fillShaded = (g, u, c, k) => { g.save(); shade(g, u, k); g.fillStyle = c; g.fill(); g.restore(); };

// ---- words ----
const probe = document.createElement('canvas').getContext('2d');
const width = (f, s) => { probe.font = f; return probe.measureText(s).width / 100; };
function lines(s, max) {
  if (s.includes('\n')) return s.split('\n');
  const w = s.split(/\s+/), fill = m => { const o = []; let l = ''; for (const x of w) { if (l && (l + ' ' + x).length > m) { o.push(l); l = x; } else l = l ? l + ' ' + x : x; } return [...o, l]; };
  const n = fill(max).length; let m = max; while (m > 4 && fill(m - 1).length === n) m--; return fill(m); // as few lines as fit, then lines of even length
}
// Layout of a text piece in em: {w,h,draw(g,u)} where the drawing is centred on 0,0 and one em is one unit.
const fontOf = p => ({ brush: BRUSH, big: BIG, fat: FAT, type: TYPE, bold: BOLD, letter: LETTER })[p.st] || HAND;
function words(p) {
  const s = (p.s || ' ').trim() || ' ', r = rng(p.i), col = hue(p.c);
  if (p.st === 'mag') {
    const L = lines(s.toLocaleUpperCase(), 14).map(l => { const row = [...l.normalize('NFC')].map((c, i) => { if (c === ' ') return { gap: .34 }; const f = FACES[r() * FACES.length | 0], k = (typeof p.c === 'string' ? i : p.c + i * 3) + (r() * 2 | 0); return { c, f, bg: typeof p.c === 'string' ? [p.c, PAPER, p.c, INK][k % 4] : COLORS[k % 10], w: width(f, c) + .26, a: (r() - .5) * .16, y: (r() - .5) * .14, h: 1.36 + r() * .14 }; }); return { row, w: row.reduce((n, c) => n + (c.gap || c.w) - .02, 0) }; });
    const w = Math.max(...L.map(l => l.w)) + .2, h = L.length * 1.52 + .16;
    return { w, h, draw(g, u) {
      L.forEach((l, j) => { let x = -l.w / 2; const y = (j - (L.length - 1) / 2) * 1.52; for (const c of l.row) { if (c.gap) { x += c.gap; continue; }
        g.save(); g.translate(x + c.w / 2, y + c.y); g.rotate(c.a); g.beginPath(); g.moveTo(-c.w / 2, -c.h / 2 + .04); g.lineTo(c.w / 2 - .02, -c.h / 2); g.lineTo(c.w / 2, c.h / 2 - .05); g.lineTo(-c.w / 2 + .03, c.h / 2); g.closePath(); fillShaded(g, u, c.bg, .9); put(g, c.c, c.f, on(c.bg), 0, .09); g.restore(); x += c.w - .02; } });
    } };
  }
  const f = fontOf(p), lh = { brush: 1.5, fat: 1.08, type: 1.22, bold: 1.02, letter: 1.3 }[p.st] || 1.16, L = lines(s, { big: 16, fat: 10, type: 24, letter: 22 }[p.st] || 18), tw = Math.max(...L.map(l => width(f, l))), th = L.length * lh;
  const put3 = (g, c, fn) => L.forEach((l, j) => fn(g, l, f, c, 0, (j - (L.length - 1) / 2) * lh));
  if (p.st === 'slip' || p.st === 'big') {
    const px = p.st === 'big' ? .6 : .62, py = p.st === 'big' ? .34 : .36, w = tw + px * 2, h = th + py * 2;
    // teeth are drawn in board units so that small and large strips tear alike
    return { w, h, draw(g, u) { const k = p.f; g.save(); g.scale(1 / k, 1 / k); teeth(g, w * k, h * k, 0, .55, rng(p.i)); g.restore(); fillShaded(g, u, col); put3(g, on(col), put); } };
  }
  if (p.st === 'type' || p.st === 'bold' || p.st === 'letter') { // small printed or written cards, cut straight
    const w = tw + 1.5, h = th + (p.st === 'bold' ? 1.1 : 1.3), red = p.st === 'letter'; return { w, h, draw(g, u) { const bg = red ? PAPER : p.st === 'bold' ? '#f6e9d8' : '#fff', c = pale(p.c) ? INK : col; g.beginPath(); g.rect(-w / 2, -h / 2, w, h); fillShaded(g, u, bg); if (red) { g.strokeStyle = '#1463ff26'; g.lineWidth = .05; for (let y = -th / 2 + lh * .86; y < h / 2 - .2; y += lh) { g.beginPath(); g.moveTo(-w / 2, y); g.lineTo(w / 2, y); g.stroke(); } } L.forEach((l, j) => { const y = (j - (L.length - 1) / 2) * lh; put(g, l, f, c, p.st === 'type' ? 0 : -w / 2 + .75 + width(f, l) / 2, y + (p.st === 'bold' ? .04 : 0)); }); } };
  }
  if (p.st === 'fat') return { w: tw + .4, h: th + .2, draw(g) { L.forEach((l, j) => { const y = (j - (L.length - 1) / 2) * lh + .08; let x = -width(f, l) / 2; const r = rng(p.i + j); for (const c of l.normalize('NFC')) { const k = width(f, c); g.save(); g.translate(x + k / 2, y + (r() - .5) * .07); g.rotate((r() - .5) * .09); put(g, c, f, col, 0, 0); g.restore(); x += k; } }); } };
  if (p.st === 'brush') return { w: tw + .7, h: th + .3, draw(g, u) { g.save(); shade(g, u, .9); put3(g, PAPER, (g, l, f, c, x, y) => { g.save(); g.translate(x, y); g.scale(.01, .01); g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = c === PAPER && !dark(col) && pale(p.c) ? INK : c; g.strokeText(l, 0, 0); g.restore(); }); g.restore(); put3(g, col, put); } };
  return { w: tw + .5, h: th + .3, draw(g, u) { g.save(); if (!dark(col)) { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = .5 * u; put3(g, col, put); g.shadowBlur = .16 * u; g.shadowOffsetY = .05 * u; } else { g.shadowColor = '#fffdf8'; g.shadowBlur = .4 * u; put3(g, col, put); put3(g, col, put); } put3(g, col, put); g.restore(); } };
}
function put(g, s, f, c, x, y) { g.save(); g.translate(x, y); g.scale(.01, .01); g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); }

// ---- stickers: {w,h, free: sides can be pulled, draw(g,p,u,doc)} ----
const blob = (g, n, a, b, w, h) => { g.beginPath(); for (let i = 0; i <= n * 2; i++) { const t = i / n * Math.PI - Math.PI / 2, k = i % 2 ? b : a; g[i ? 'lineTo' : 'moveTo'](Math.cos(t) * k * w / 2, Math.sin(t) * k * h / 2); } g.closePath(); };
const wobbly = (g, p, c) => { const r = rng(p.i); g.strokeStyle = c; g.lineWidth = Math.min(p.w, p.h) * .045 + .12; g.lineCap = g.lineJoin = 'round'; return r; };
const decal = (g, u, c) => { g.save(); shade(g, u); g.lineJoin = 'round'; g.strokeStyle = PAPER; g.lineWidth = .9; g.stroke(); g.restore(); g.fillStyle = c; g.fill(); };
const tape = pattern => ({ w: 13, h: 3.4, free: 1, c: 2, draw(g, p) {
  const c = hue(p.c), { w, h } = p, n = Math.max(3, Math.round(h / .55)); g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2);
  for (let i = 1; i <= n * 2; i++) g.lineTo(w / 2 - (i % 2 ? .28 : 0), -h / 2 + i / n / 2 * h); for (let i = n * 2; i >= 0; i--) g.lineTo(-w / 2 + (i % 2 ? .28 : 0), -h / 2 + i / n / 2 * h); g.closePath();
  g.save(); g.globalAlpha = .88; g.fillStyle = c; g.fill(); g.clip(); g.globalAlpha = .42; g.fillStyle = dark(c) ? '#fff' : '#fffdf8'; if (pattern === 'dots' && pale(p.c)) g.fillStyle = '#e0322b'; else if (pale(p.c)) g.fillStyle = '#1463ff';
  if (pattern === 'stripe') for (let x = -w / 2 - h; x < w / 2 + h; x += 1.5) { g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + .75, h / 2); g.lineTo(x + .75 + h, -h / 2); g.lineTo(x + h, -h / 2); g.fill(); }
  if (pattern === 'dots') for (let x = -w / 2; x < w / 2; x += 1.3) for (let j = -2; j <= 2; j++) { g.beginPath(); g.arc(x + (j & 1 ? .65 : 0), j * .85, .27, 0, 7); g.fill(); }
  g.restore(); } });
export const STICKERS = {
  tape: tape('stripe'), dots: tape('dots'),
  sheet: { w: 26, h: 20, free: 1, c: 2, draw(g, p, u) { teeth(g, p.w, p.h, 0, .5, rng(p.i)); fillShaded(g, u, hue(p.c)); } },
  sun: { w: 26, h: 26, free: 1, c: 2, draw(g, p, u) { teeth(g, p.w, p.h, 0, .5, rng(p.i)); fillShaded(g, u, hue(p.c)); g.fillStyle = typeof p.c === 'string' ? dark(p.c) ? COLORS[2] : PAPER : COLORS[[3, 2, 8, 0, 5, 3, 4, 2, 0, 2][p.c % 10]]; g.beginPath(); g.arc(0, -p.h * .03, Math.min(p.w, p.h) * .34, 0, 7); g.fill(); } },
  day: { w: 11, h: 11, c: 3, draw(g, p, u, d) {
    const n = new Date(), k = Math.round((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(d.year, 0, 1)) / 864e5) + 1, len = Math.round((Date.UTC(d.year + 1, 0, 1) - Date.UTC(d.year, 0, 1)) / 864e5), c = hue(p.c), T = k < 1 ? [vi('còn', 'in'), 1 - k, vi('ngày', 'days')] : k <= len ? [vi('ngày', 'day'), k, '/ ' + len] : ['', d.year, vi('xong!', 'done!')];
    g.beginPath(); g.arc(0, 0, p.w / 2, 0, 7); fillShaded(g, u, c); g.save(); g.scale(p.w, p.w); const z = (s, k, y) => { g.save(); g.scale(k, k); put(g, String(s), CHUNK, on(c), 0, y / k); g.restore(); }; z(T[0], .13, -.27); z(T[1], String(T[1]).length > 3 ? .25 : .36, .02); z(T[2], .13, .29); g.restore(); } },
  done: { w: 17, h: 9, c: 3, draw(g, p) { const c = hue(p.c), { w, h } = p, r = rng(p.i); g.strokeStyle = c; g.lineWidth = w * .035; g.beginPath(); g.roundRect(-w / 2 + .4, -h / 2 + .4, w - .8, h - .8, w * .05); g.stroke(); g.lineWidth = w * .012; g.beginPath(); g.roundRect(-w / 2 + w * .06, -h / 2 + w * .06, w * .88, h - w * .12, w * .03); g.stroke(); const s = vi('XONG!', 'DONE!'), k = Math.min(w * .78 / width(CHUNK, s), h * .62); g.save(); g.scale(k, k); put(g, s, CHUNK, c, 0, .04); g.restore(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 60; i++) { g.beginPath(); g.arc((r() - .5) * w, (r() - .5) * h, r() * w * .012, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; } },
  heart: { w: 9, h: 8.4, c: 3, draw(g, p, u) { const { w, h } = p; g.beginPath(); g.moveTo(0, h * .46); g.bezierCurveTo(-w * .72, h * .02, -w * .46, -h * .62, 0, -h * .2); g.bezierCurveTo(w * .46, -h * .62, w * .72, h * .02, 0, h * .46); g.closePath(); decal(g, u, hue(p.c)); } },
  star: { w: 9, h: 9, c: 2, draw(g, p, u) { blob(g, 5, .94, .45, p.w, p.h); decal(g, u, hue(p.c)); } },
  flower: { w: 9, h: 9, c: 5, draw(g, p, u) { const R = p.w * .2, c = hue(p.c); g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, x = Math.cos(a) * p.w * .26, y = Math.sin(a) * p.w * .26; g.moveTo(x + R, y); g.arc(x, y, R, 0, 7); } decal(g, u, c); g.fillStyle = COLORS[p.c % 10 === 2 ? 3 : 2]; g.beginPath(); g.arc(0, 0, p.w * .15, 0, 7); g.fill(); } },
  burst: { w: 12, h: 12, c: 8, draw(g, p, u) { blob(g, 14, .96, .74, p.w, p.h); fillShaded(g, u, hue(p.c)); } },
  arrow: { w: 14, h: 8, c: 1, draw(g, p) { const { w, h } = p; wobbly(g, p, hue(p.c)); g.beginPath(); g.moveTo(-w * .46, h * .32); g.bezierCurveTo(-w * .3, -h * .5, w * .1, -h * .4, w * .42, h * .14); g.moveTo(w * .2, h * .2); g.lineTo(w * .44, h * .17); g.lineTo(w * .42, -h * .22); g.stroke(); } },
  ring: { w: 20, h: 10, free: 1, c: 3, draw(g, p) { const r = wobbly(g, p, hue(p.c)), { w, h } = p; g.beginPath(); for (let i = 0; i <= 44; i++) { const t = i / 40 * 6.283 - 2, k = .44 + i * .0008 + Math.sin(i * .7 + r()) * .004; g[i ? 'lineTo' : 'moveTo'](Math.cos(t) * w * k, Math.sin(t) * h * k); } g.stroke(); } },
  line: { w: 22, h: 3, free: 1, c: 3, draw(g, p) { const { w, h } = p; wobbly(g, p, hue(p.c)); g.lineWidth = .7; g.beginPath(); g.moveTo(-w * .47, -h * .1); g.quadraticCurveTo(0, -h * .4, w * .47, -h * .2); g.quadraticCurveTo(0, h * .05, -w * .3, h * .3); g.stroke(); } },
  // shapes that hold words: texts lying on them travel along
  egg: shape(24, 29, 10, (g, w, h) => { g.moveTo(0, -h / 2); g.bezierCurveTo(w * .36, -h / 2, w / 2, -h * .12, w / 2, h * .08); g.bezierCurveTo(w / 2, h * .36, w * .27, h / 2, 0, h / 2); g.bezierCurveTo(-w * .27, h / 2, -w / 2, h * .36, -w / 2, h * .08); g.bezierCurveTo(-w / 2, -h * .12, -w * .36, -h / 2, 0, -h / 2); }),
  dot: shape(20, 20, 3, (g, w, h) => g.ellipse(0, 0, w / 2, h / 2, 0, 0, 7)),
  cloud: shape(24, 17, 0, (g, w, h) => puffs(g, w, h, 11)),
  think: shape(22, 20, 5, (g, w, h) => { g.save(); g.translate(0, -h * .1); puffs(g, w, h * .8, 9); g.restore(); g.moveTo(-w * .12, h * .38); g.arc(-w * .18, h * .38, w * .06, 0, 7); g.moveTo(-w * .24, h * .47); g.arc(-w * .27, h * .47, w * .033, 0, 7); }),
  say: shape(24, 17, 0, (g, w, h) => { const b = h * .32; g.moveTo(-w * .2, h * .32); g.lineTo(-w * .3, h / 2); g.lineTo(-w * .05, h * .32); g.roundRect(-w / 2, -h / 2, w, h * .84, b); }),
  label: shape(24, 11, 2, (g, w, h) => { const n = h * .17; g.moveTo(-w / 2 + n, -h / 2); g.lineTo(w / 2 - n, -h / 2); g.arc(w / 2, -h / 2, n, Math.PI, Math.PI / 2, true); g.lineTo(w / 2, h / 2 - n); g.arc(w / 2, h / 2, n, -Math.PI / 2, Math.PI, true); g.lineTo(-w / 2 + n, h / 2); g.arc(-w / 2, h / 2, n, 0, -Math.PI / 2, true); g.lineTo(-w / 2, -h / 2 + n); g.arc(-w / 2, -h / 2, n, Math.PI / 2, 0, true); g.closePath(); }),
  memo: { w: 17, h: 17, free: 1, c: 2, holds: 1, draw(g, p, u) { const { w, h } = p, c = hue(p.c), f = Math.min(w, h) * .17; g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2, h / 2 - f); g.lineTo(w / 2 - f, h / 2); g.lineTo(-w / 2, h / 2); g.closePath(); fillShaded(g, u, c); g.fillStyle = '#00000024'; g.beginPath(); g.moveTo(w / 2, h / 2 - f); g.lineTo(w / 2 - f, h / 2); g.lineTo(w / 2 - f * .9, h / 2 - f * .9); g.closePath(); g.fill(); } },
  starry: { w: 10, h: 10, c: 10, draw(g, p) { const r = rng(p.i), n = 5; g.fillStyle = g.strokeStyle = hue(p.c); g.beginPath(); for (let i = 0; i < n * 2; i++) { const t = i / n * Math.PI - Math.PI / 2 + (r() - .5) * .16, k = (i % 2 ? .2 : .44) * (1 + (r() - .5) * .16); g[i ? 'lineTo' : 'moveTo'](Math.cos(t) * k * p.w, Math.sin(t) * k * p.h); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = p.w * .07; g.fill(); g.stroke(); } },
  flag: { w: 9.6, h: 6.4, c: 0, draw(g, p, u) { const { w, h } = p; g.beginPath(); g.rect(-w / 2, -h / 2, w, h); fillShaded(g, u, '#fff'); g.save(); g.clip(); g.translate(-w / 2, -h / 2); g.scale(w / 3, h / 2); FLAGS[Object.keys(FLAGS)[p.c % Object.keys(FLAGS).length]](g); g.restore(); } },
};
function shape(w, h, c, path) { return { w, h, c, free: 1, holds: 1, draw(g, p, u) { g.beginPath(); path(g, p.w, p.h); fillShaded(g, u, hue(p.c), .7); } }; }
function puffs(g, w, h, n) { const r = Math.min(w, h) * .2; g.ellipse(0, 0, w / 2 - r, h / 2 - r, 0, 0, 7); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, x = Math.cos(a) * (w / 2 - r), y = Math.sin(a) * (h / 2 - r); g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } }

// little marker drawings, each one line of path in a 24 x 24 box
export const DOODLES = {
  twinkle: 'M12 2.5c.7 6 3 8.5 9 9.5-6 1-8.3 3.5-9 9.5-.7-6-3-8.5-9-9.5 6-1 8.3-3.5 9-9.5z', stars: 'M8 3l1.6 3.6 3.9.4-2.9 2.6.8 3.9L8 11.5l-3.4 2 .8-3.9L2.5 7l3.9-.4zM17.5 12l1.2 2.7 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.4 1.4.6-2.8-2.1-1.9 2.8-.3z', love: 'M12 20C4 14 2.5 10 4 7c1.7-3.3 6-3 8 .6 2-3.6 6.3-3.9 8-.6 1.5 3 0 7-8 13z',
  sunny: 'M12 7.5a4.5 4.5 0 1 0 .1 0zM12 2v2.3M12 19.7V22M2 12h2.3M19.7 12H22M5 5l1.6 1.6M17.4 17.4 19 19M19 5l-1.6 1.6M6.6 17.4 5 19', moon: 'M19.5 14.5A8.5 8.5 0 1 1 10 3.6a7 7 0 0 0 9.5 10.9z', bolt: 'M13.5 2 5 13.5h6L9.5 22 19 9.8h-6.5z', smile: 'M12 2.5a9.5 9.5 0 1 0 .1 0zM8.5 9v1.2M15.5 9v1.2M7.5 14.2c2 3.6 7 3.6 9 0', crown: 'M3 18.5 2.5 7l5.3 4.6L12 4.5l4.2 7.1L21.5 7 21 18.5z', check: 'M3.5 13l5.5 6L21 4.5', nope: 'M5 5l14 14M19 5 5 19', wow: 'M12 3v11.5M12 19.8v.4',
  plane: 'M2.5 12.5 21.5 3l-5 18-5-7.2zM11.5 13.8 21.5 3', camera: 'M3 8h4l2-3h6l2 3h4v11.5H3zM12 10a3.6 3.6 0 1 0 .1 0z', coffee: 'M4 9h13v6.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 11h1.5a2.6 2.6 0 0 1 0 5.2H17M8 2.5c-1 1.5 1 2.3 0 3.8M12.5 2.5c-1 1.5 1 2.3 0 3.8', book: 'M12 6c-2.5-2-6-2.3-9.5-1.8V18.5c3.5-.5 7-.2 9.5 1.8 2.5-2 6-2.3 9.5-1.8V4.2C18 3.7 14.5 4 12 6zM12 6v14', music: 'M9 18V5l11-2v13M9 18a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0zM20 16a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0z', house: 'M3 11.5 12 3.5l9 8M5.5 10v10.5h13V10M10 20.5V14h4v6.5', weight: 'M7 12h10M7 6.5v11M4 8.5v7M17 6.5v11M20 8.5v7M1.8 11v2M22.2 11v2', leaf: 'M4.5 20C4 10 9 4 20.5 3.5 20.5 14 15 19.5 7 17M4.5 20C7 14.5 10.5 11 15 8.5', film: 'M3 10h18v10.5H3zM3 10 2 6l17.5-4 .9 3.9zM7.5 4.7l2 3.7M13 3.5l2 3.6', cash: 'M2 6.5h20v11H2zM12 9.2a2.8 2.8 0 1 0 .1 0zM5 9.5v.1M19 14.5v.1', cap: 'M1.5 9.5 12 4.5l10.5 5L12 14.5zM6 12v5c3.5 2.7 8.5 2.7 12 0v-5M22.5 9.5v6', laptop: 'M5 5h14v10.5H5zM1.8 19h20.4', cake: 'M4 20.5V12h16v8.5zM4 15.5c2.7 2 5.3-1.5 8 0s5.3 2 8 0M12 12V7.5M12 2.5c1.8 2 1.2 3.5 0 3.5s-1.8-1.5 0-3.5',
};
for (const [k, d] of Object.entries(DOODLES)) STICKERS[k] = { w: 8.5, h: 8.5, c: 10, doodle: 1, draw(g, p) { g.scale(p.w / 26, p.h / 26); g.translate(-12, -12); g.strokeStyle = hue(p.c); g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(d)); } };

// flags on a 3 x 2 cloth
const H = (...c) => g => { let y = 0; const n = c.length; for (const k of c) { g.fillStyle = k; g.fillRect(0, y, 3, 2 / n + .01); y += 2 / n; } }, V = (...c) => g => c.forEach((k, i) => { g.fillStyle = k; g.fillRect(i * 3 / c.length, 0, 3 / c.length + .01, 2); }), X = (bg, c, c2) => g => { g.fillStyle = bg; g.fillRect(0, 0, 3, 2); g.fillStyle = c; g.fillRect(.8, 0, c2 ? .5 : .32, 2); g.fillRect(0, .75, 3, c2 ? .5 : .32); if (c2) { g.fillStyle = c2; g.fillRect(.93, 0, .24, 2); g.fillRect(0, .88, 3, .24); } };
const pent = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const t = i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? r * .382 : r; g.lineTo(x + Math.cos(t) * k, y + Math.sin(t) * k); } g.fill(); };
export const FLAGS = {
  vn: g => { H('#da251d')(g); pent(g, 1.5, 1.04, .62, '#ffff00'); }, de: H('#000', '#dd0000', '#ffce00'), fr: V('#0055a4', '#fff', '#ef4135'), it: V('#009246', '#fff', '#ce2b37'), es: g => { H('#aa151b')(g); g.fillStyle = '#f1bf00'; g.fillRect(0, .5, 3, 1); }, nl: H('#ae1c28', '#fff', '#21468b'), at: H('#ed2939', '#fff', '#ed2939'), be: V('#000', '#fae042', '#ed2939'), pl: H('#fff', '#dc143c'), cz: g => { H('#fff', '#d7141a')(g); g.fillStyle = '#11457e'; g.beginPath(); g.moveTo(0, 0); g.lineTo(1.5, 1); g.lineTo(0, 2); g.fill(); },
  ch: g => { H('#da291c')(g); g.fillStyle = '#fff'; g.fillRect(1.3, .4, .4, 1.2); g.fillRect(.9, .8, 1.2, .4); }, dk: X('#c8102e', '#fff'), se: X('#006aa7', '#fecc02'), no: X('#ba0c2f', '#fff', '#00205b'), pt: g => { V('#046a38', '#da291c')(g); g.fillStyle = '#da291c'; g.fillRect(1.2, 0, 1.8, 2); g.fillStyle = '#ffe900'; g.beginPath(); g.arc(1.2, 1, .4, 0, 7); g.fill(); g.fillStyle = '#da291c'; g.fillRect(1, .78, .4, .42); g.fillStyle = '#fff'; g.fillRect(1.08, .86, .24, .26); },
  gb: g => { H('#012169')(g); const l = (c, w, d) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); d.forEach(([a, b, e, f]) => { g.moveTo(a, b); g.lineTo(e, f); }); g.stroke(); }; l('#fff', .4, [[0, 0, 3, 2], [3, 0, 0, 2]]); l('#c8102e', .14, [[0, 0, 3, 2], [3, 0, 0, 2]]); l('#fff', .66, [[1.5, 0, 1.5, 2], [0, 1, 3, 1]]); l('#c8102e', .4, [[1.5, 0, 1.5, 2], [0, 1, 3, 1]]); },
  us: g => { for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#fff' : '#b22234'; g.fillRect(0, i * 2 / 13, 3, 2 / 13 + .01); } g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, 1.2, 14 / 13); for (let j = 0; j < 9; j++) for (let i = 0; i < (j % 2 ? 5 : 6); i++) pent(g, .1 + i * .2 + (j % 2 ? .1 : 0), .11 + j * .107, .045, '#fff'); },
  jp: g => { H('#fff')(g); g.fillStyle = '#bc002d'; g.beginPath(); g.arc(1.5, 1, .6, 0, 7); g.fill(); }, th: g => { H('#a51931')(g); g.fillStyle = '#f4f5f8'; g.fillRect(0, .333, 3, 1.334); g.fillStyle = '#2d2a4a'; g.fillRect(0, .667, 3, .666); },
};
export const FLAG_NAMES = Object.keys(FLAGS);

// ---- one piece ----
export function size(p) { if (p.t === 'x') { const l = words(p); return [l.w * p.f, l.h * p.f]; } return [p.w, p.h]; }
export const PAD = 1.7;
const rims = new Map();
function rimmed(img, key, w, h, u, line) { // the picture with a white sticker rim, as its own canvas
  const px = clamp(Math.round(w * u), 24, 1600), k = key + '|' + (line || '') + Math.round(Math.log2(px) * 4); let c = rims.get(k);
  if (!c) {
    const s = px / w, o = Math.max(1, (line ? .85 : .42) * s), pad = Math.ceil(o + 2), iw = Math.round(w * s), ih = Math.round(h * s), m = document.createElement('canvas'), q = document.createElement('canvas'); m.width = q.width = iw + pad * 2; m.height = q.height = ih + pad * 2;
    const a = q.getContext('2d'), b = m.getContext('2d'); a.drawImage(img, pad, pad, iw, ih); a.globalCompositeOperation = 'source-in'; a.fillStyle = line || PAPER; a.fillRect(0, 0, q.width, q.height);
    const ring = o => { for (let i = 0; i < 28; i++) b.drawImage(q, Math.cos(i * .2244) * o, Math.sin(i * .2244) * o); }; ring(o); if (line) { b.globalCompositeOperation = 'destination-out'; ring(o * .58); b.globalCompositeOperation = 'source-over'; } b.drawImage(img, pad, pad, iw, ih); c = { m, pad: pad / s }; if (rims.size > 60) rims.delete(rims.keys().next().value); rims.set(k, c);
  }
  return c;
}
export function draw(g, p, img, u, doc) { // g: origin at the piece's centre, scaled so that 1 = one board unit; u: device pixels per unit
  const [w, h] = size(p); g.save();
  if (p.t === 'x') { g.scale(p.f, p.f); words(p).draw(g, u); }
  else if (p.t === 's') STICKERS[p.k].draw(g, p, u, doc);
  else if (p.t === 'k') { g.strokeStyle = hue(p.c); g.lineWidth = p.sw; g.lineCap = g.lineJoin = 'round'; const q = p.pts, X = i => (q[i] - .5) * w, Y = i => (q[i + 1] - .5) * h; g.beginPath(); g.moveTo(X(0), Y(0)); for (let i = 2; i < q.length - 2; i += 2) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 2)) / 2, (Y(i) + Y(i + 2)) / 2); g.lineTo(X(q.length - 2 - q.length % 2), Y(q.length - 2 - q.length % 2)); g.stroke(); }
  else if (p.t === 'c' && img) { if (p.fl) g.scale(-1, 1); g.imageSmoothingQuality = 'high'; shade(g, u); if (p.st === 'clean') g.drawImage(img, -w / 2, -h / 2, w, h); else { const c = rimmed(img, p.src, w, h, u, p.st === 'line' ? hue(p.c) : ''); g.drawImage(c.m, -w / 2 - c.pad, -h / 2 - c.pad, w + c.pad * 2, h + c.pad * 2); } }
  else if (p.t === 'p') {
    const b = .55, photo = (x, y, a, z) => { if (!img) { g.fillStyle = '#d8cfc0'; g.fillRect(x, y, a, z); return; } g.save(); g.imageSmoothingQuality = 'high'; if (p.fl) g.scale(-1, 1); const [cx, cy, cw, ch] = p.crop, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; g.drawImage(img, cx * iw, cy * ih, cw * iw, ch * ih, x, y, a, z); g.restore(); };
    if (p.st === 'pol') { g.beginPath(); g.rect(-w / 2 - .8, -h / 2 - .8, w + 1.6, h + 3.6); fillShaded(g, u, PAPER); photo(-w / 2, -h / 2, w, h); }
    else if (p.st === 'edge') { g.beginPath(); g.rect(-w / 2 - b, -h / 2 - b, w + b * 2, h + b * 2); fillShaded(g, u, PAPER); photo(-w / 2, -h / 2, w, h); }
    else if (p.st === 'round') { g.beginPath(); g.ellipse(0, 0, w / 2 + b, h / 2 + b, 0, 0, 7); fillShaded(g, u, PAPER); g.beginPath(); g.ellipse(0, 0, w / 2, h / 2, 0, 0, 7); g.clip(); photo(-w / 2, -h / 2, w, h); }
    else if (OUTLINES[p.st]) { const o = OUTLINES[p.st]; g.beginPath(); o(g, w + b * 2, h + b * 2); fillShaded(g, u, PAPER); g.beginPath(); o(g, w, h); g.clip(); photo(-w / 2, -h / 2, w, h); }
    else if (p.st === 'plain') { g.beginPath(); g.rect(-w / 2, -h / 2, w, h); fillShaded(g, u, PAPER); photo(-w / 2, -h / 2, w, h); }
    else { const r = rng(p.i); teeth(g, w + .8, h + .8, 0, .22, r); fillShaded(g, u, PAPER); teeth(g, w + .8, h + .8, .24, .36, r); g.clip(); photo(-w / 2 - .2, -h / 2 - .2, w + .4, h + .4); }
  }
  g.restore();
}
const OUTLINES = {
  arch: (g, w, h) => { const r = Math.min(w / 2, h); g.moveTo(-w / 2, h / 2); g.lineTo(-w / 2, -h / 2 + r); g.arc(0, -h / 2 + r, r, Math.PI, 0); g.lineTo(w / 2, h / 2); g.closePath(); },
  heart: (g, w, h) => { g.moveTo(0, h / 2); g.bezierCurveTo(-w * .78, h * .02, -w * .5, -h * .68, 0, -h * .27); g.bezierCurveTo(w * .5, -h * .68, w * .78, h * .02, 0, h / 2); g.closePath(); },
  flower: (g, w, h) => { const n = 8, r = .17; g.ellipse(0, 0, w * .36, h * .36, 0, 0, 7); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, x = Math.cos(a) * w * .33, y = Math.sin(a) * h * .33; g.moveTo(x + w * r, y); g.ellipse(x, y, w * r, h * r, 0, 0, 7); } },
};
export const extra = p => p.t === 'p' && p.st === 'pol' ? 3.2 : 0; // room a polaroid's foot needs

// ---- the board itself ----
export const WALLS = ['#1b6b60', '#e9a23b', '#d9534a', '#2f4bd6', '#f3b6c8', '#efe8dc', '#26211f', '#43573f', '#8fb8de', '#7a1f2b'];
export const BOARDS = { paper: ['#efe3d0', '#fffdf8', '#ffc629', '#ffb3cd', '#7fe0d2', '#1463ff', '#1d1a18', '#43573f', '#7a1f2b', '#26344f', '#b9c7a5', '#d9c6e8'], cork: ['#cf9d68', '#b98450', '#dfb98a'], grid: ['#fffdf8', '#ffe9ef', '#e6f6f2', '#1d2b53'], dots: ['#fffdf8', '#ffc629', '#e0322b', '#1b6b60', '#1d1a18'] };
export function back(g, d, w, h) {
  const c = pickOf(BOARDS[d.back], d.bc), u = w / W, r = rng('board'), k = dark(c); g.fillStyle = c; g.fillRect(0, 0, w, h);
  if (d.back === 'cork') for (let i = 0; i < 2600; i++) { g.fillStyle = ['#8a5a2b55', '#f3d3a366', '#6b411c55'][i % 3]; g.beginPath(); g.ellipse(r() * w, r() * h, (.1 + r() * .35) * u, (.08 + r() * .2) * u, r() * 3, 0, 7); g.fill(); }
  if (d.back === 'grid') { g.strokeStyle = k ? '#ffffff2e' : '#1463ff30'; g.lineWidth = .1 * u; for (let x = 2; x < 100; x += 2.5) { g.beginPath(); g.moveTo(x * u, 0); g.lineTo(x * u, h); g.stroke(); } for (let y = 2; y * u < h; y += 2.5) { g.beginPath(); g.moveTo(0, y * u); g.lineTo(w, y * u); g.stroke(); } }
  if (d.back === 'dots') { g.fillStyle = k ? '#ffffff38' : '#1d1a1826'; for (let x = 1.5; x < 100; x += 3) for (let y = 1.5, j = 0; y * u < h; y += 3, j++) { g.beginPath(); g.arc((x + (j & 1 ? 1.5 : 0)) * u, y * u, .42 * u, 0, 7); g.fill(); } }
  if (d.back === 'paper') for (let i = 0; i < 1500; i++) { g.fillStyle = k ? '#ffffff12' : '#5a3a1016'; g.fillRect(r() * w, r() * h, (.1 + r() * .9) * u, .07 * u); }
}
export async function paint(d, w, frame = 0) { // the whole board as one canvas
  await fontsReady(); const u = w / W, h = Math.round(height(d) * u), f = Math.round(frame * u), c = document.createElement('canvas'); c.width = w + f * 2; c.height = h + f * 2; const g = c.getContext('2d');
  if (f) { const l = g.createLinearGradient(0, 0, c.width, c.height); l.addColorStop(0, PAPER); l.addColorStop(1, '#e9e1d3'); g.fillStyle = l; g.fillRect(0, 0, c.width, c.height); }
  g.translate(f, f); g.beginPath(); g.rect(0, 0, w, h); g.clip(); back(g, d, w, h);
  for (const p of d.pieces) { let m = null; if (p.src) m = await picture(p.src).catch(() => null); if (p.t === 'c' && !m) continue;
    const t = document.createElement('canvas'), [pw, ph] = size(p), a = (pw + PAD * 2) * u, b = (ph + PAD * 2 + extra(p) * 2) * u; t.width = Math.ceil(a); t.height = Math.ceil(b); const q = t.getContext('2d'); q.translate(a / 2, b / 2); q.scale(u, u); draw(q, p, m, u, d);
    g.save(); g.translate(p.x * u, p.y * u); g.rotate(p.r * Math.PI / 180); g.drawImage(t, -a / 2, -b / 2); g.restore(); }
  return c;
}

// ---- language: Vietnamese for Vietnamese browsers, else English; can be switched ----
let lang = 'vi'; try { lang = localStorage.getItem('vb-lang') || ''; } catch { lang = ''; }
if (!['vi', 'en'].includes(lang)) lang = (navigator.languages || [navigator.language]).some(l => /^vi/i.test(l)) ? 'vi' : 'en';
export const vi = (a, b) => lang === 'vi' ? a : b;
export const language = () => lang;
export const setLanguage = l => { try { localStorage.setItem('vb-lang', l); } catch { } location.reload(); };
