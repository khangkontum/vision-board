// A framed board on the page: one canvas per piece, placed in % so that it scales with the frame.
import { W, PAD, STICKERS, pickOf, height, size, extra, draw, back, picture, WALLS, fontsOf, vi } from '/core.js';
export const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false)); return e; };
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// the little card of index.html: in the middle until the board can be seen, then small while its pictures arrive
export function loaded() { document.getElementById('load')?.remove(); }
function arriving(all, fonts) {
  const c = document.getElementById('load'); if (!c) return; let n = 0; const say = () => { c.lastElementChild.textContent = vi('Đang dán ảnh', 'Pasting pictures') + ` ${n}/${all.length}`; };
  const late = setTimeout(() => { if (all.length) { c.classList.add('small'); say(); } }, 160); all.forEach(p => p.then(() => { n++; if (c.classList.contains('small')) say(); })); Promise.all([fonts, ...all]).then(() => { clearTimeout(late); loaded(); });
}

export class Board {
  constructor(host) { this.els = new Map(); this.zoom = 1; this.bg = el('canvas', { class: 'bg' }); this.layer = el('div', { class: 'layer' }, this.bg); this.stage = el('div', { class: 'stage' }, this.layer); this.frame = el('div', { class: 'frame' }, this.stage); host.append(this.frame); }
  zoomOf() { return this.zoom; } // how large one piece is being seen
  get unit() { return this.layer.clientWidth / W; }
  // fit inside a box of the window
  fit(x, y, w, h) { const f = parseFloat(getComputedStyle(this.frame).paddingLeft) * 2, k = height(this.doc) / W, a = Math.max(80, Math.min(w - f, (h - f) / k)); Object.assign(this.frame.style, { width: a + f + 'px', height: a * k + f + 'px', left: x + (w - a - f) / 2 + 'px', top: y + (h - a * k - f) / 2 + 'px' }); this.sharpen(); }
  async set(doc, entrance) {
    this.doc = doc; document.body.style.setProperty('--wall', pickOf(WALLS, doc.wall)); this.ground();
    const all = [...new Set(doc.pieces.map(p => p.src).filter(Boolean))].map(s => picture(s).catch(() => 0)); const fonts = fontsOf(doc);
    arriving(all, fonts); this.mute = true; fonts.then(() => { this.mute = false; }); await Promise.race([fonts, new Promise(r => setTimeout(r, 150))]); // pictures don't wait for the lettering
    if (this.mute) { this.sync(entrance); await fonts; } this.ground(); this.sync(entrance);
  }
  get wide() { return Math.min(2000, Math.round(this.layer.clientWidth * (devicePixelRatio || 1) * Math.max(1, this.zoom))) || 800; }
  ground() { const w = this.wide; this.bg.width = w; this.bg.height = Math.round(w * height(this.doc) / W); back(this.bg.getContext('2d'), this.doc, w, this.bg.height); this.bgw = w; }
  sync(entrance) {
    const keep = new Set(this.doc.pieces.map(p => p.i)); for (const [i, e] of this.els) if (!keep.has(i)) { e.remove(); this.els.delete(i); }
    (this.mute ? this.doc.pieces.filter(p => p.src) : this.doc.pieces).forEach((p, n) => { let e = this.els.get(p.i); if (!e) { e = el('canvas', { class: 'pc' }); e.sig = ''; this.els.set(p.i, e); if (entrance && !calm) { e.classList.add('drop'); e.style.setProperty('--n', Math.min(n * (entrance === true ? 30 : 60), 1800) + 'ms'); e.addEventListener('animationend', () => e.classList.remove('drop'), { once: true }); } } if (this.layer.children[n + 1] !== e) this.layer.insertBefore(e, this.layer.children[n + 1] || null); this.place(p); const s = JSON.stringify({ ...p, x: 0, y: 0, r: 0 }); if (e.sig !== s) { e.sig = s; this.render(p); } });
  }
  place(p) { const e = this.els.get(p.i); if (!e) return; const [w, h] = size(p), H = height(this.doc), s = e.style; s.left = p.x + '%'; s.top = p.y / H * 100 + '%'; s.width = w + PAD * 2 + '%'; s.height = (h + (PAD + extra(p)) * 2) / H * 100 + '%'; s.setProperty('--r', p.r + 'deg'); }
  async render(p) {
    const e = this.els.get(p.i); if (!e) return; const run = e.run = (e.run || 0) + 1; let img = null;
    if (p.src) { const q = picture(p.src); img = e.src === p.src ? e.img : null; if (!img) { const late = setTimeout(() => { if (e.run !== run) return; e.classList.add('wait'); if (p.t === 'p') this.paint(e, p, null); else e.classList.add('blank'); }, 90); try { img = await q; } catch { img = null; } clearTimeout(late); if (e.run !== run) return; e.img = img; e.src = p.src; } }
    e.classList.remove('wait', 'blank'); this.paint(e, p, img);
  }
  paint(e, p, img) {
    const [w, h] = size(p), a = w + PAD * 2, b = h + (PAD + extra(p)) * 2, u = Math.min(this.unit * this.zoomOf(p) * Math.min(devicePixelRatio || 1, 2), 1900 / Math.max(a, b)) || 8; e.u = u;
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(a * u)); c.height = Math.max(1, Math.round(b * u)); const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.scale(u, u); draw(g, p, img, u, this.doc);
    e.width = c.width; e.height = c.height; e.getContext('2d').drawImage(c, 0, 0); // swapped in one go, so nothing blinks
  }
  sharpen() { clearTimeout(this.later); this.later = setTimeout(() => { if (!this.doc) return; if (Math.abs(this.wide - this.bgw) > 200) this.ground(); for (const p of this.doc.pieces) { const u = this.unit * this.zoomOf(p) * Math.min(devicePixelRatio || 1, 2), e = this.els.get(p.i); if (e && e.u && (u / e.u > 1.25 || u / e.u < .5)) this.render(p); } }, 180); }
  at(cx, cy) { const r = this.layer.getBoundingClientRect(); return [(cx - r.left) / r.width * W, (cy - r.top) / r.height * height(this.doc)]; }
  // topmost piece under a point of the window; see-through parts don't count
  pick(cx, cy, skip) {
    const [x, y] = this.at(cx, cy);
    for (let n = this.doc.pieces.length - 1; n >= 0; n--) { const p = this.doc.pieces[n]; if (p === skip) continue; const a = -p.r * Math.PI / 180, dx = x - p.x, dy = y - p.y, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a), [w, h] = size(p), m = Math.max(.6, (2.2 - Math.min(w, h)) / 2);
      if (Math.abs(lx) > w / 2 + m || Math.abs(ly) > h / 2 + m + (extra(p) ? 2.4 : 0)) continue;
      if (p.t === 'c' || p.t === 'k' || p.t === 's') { const e = this.els.get(p.i); if (e && e.width > 1) { const k = e.width / (w + PAD * 2), q = Math.max(2, Math.round((p.t === 'k' || STICKERS[p.k]?.doodle ? 1.1 : .5) * k)), X = Math.round((lx + w / 2 + PAD) * k), Y = Math.round((ly + h / 2 + PAD) * k); let hit = false; try { const d = e.getContext('2d').getImageData(X - q, Y - q, q * 2, q * 2).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 110) { hit = true; break; } } catch { hit = true; } if (!hit && p.k !== 'ring') continue; } }
      return p; }
    return null;
  }
}

// ---- little noises, made on the spot ----
let ac, quiet = false; try { quiet = localStorage.getItem('vb-quiet') === '1'; } catch { }
export const isQuiet = () => quiet;
export const setQuiet = q => { quiet = q; try { localStorage.setItem('vb-quiet', q ? '1' : '0'); } catch { } };
export function sound(kind) {
  if (quiet) return; try { ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume(); } catch { return; }
  const t = ac.currentTime, tone = (f, to, d, v, type = 'sine', at = 0) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(to, t + at + d); g.gain.setValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.0001, t + at + d); o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + d); };
  const hiss = (d, v, f, at = 0) => { const n = ac.sampleRate * d | 0, b = ac.createBuffer(1, n, ac.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 1.5 * (.5 + .5 * Math.random()); const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = .8; g.gain.value = v; s.connect(q).connect(g).connect(ac.destination); s.start(t + at); };
  ({ stick: () => { tone(190, 90, .09, .22); hiss(.05, .12, 2200); }, rip: () => hiss(.28, .3, 3400), snip: () => { hiss(.04, .35, 5200); hiss(.05, .35, 4300, .11); tone(2400, 1500, .03, .04, 'square', .11); }, dice: () => [0, .09, .2, .34].forEach(a => hiss(.04, .25, 1500, a)), fall: () => tone(520, 110, .35, .1, 'triangle'), yay: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .22, .08, 'triangle', i * .08)) })[kind]?.();
}

// ---- scraps of paper ----
export function confetti(x, y, n = 130) {
  if (calm) return; const c = el('canvas', { id: 'fx' }), g = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight; document.body.append(c);
  let B = Array.from({ length: n }, (_, i) => { const a = Math.random() * 6.28, v = 4 + Math.random() * 13; return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, a, s: 5 + Math.random() * 10, w: .1 + Math.random() * .25, l: 150, c: ['#e0322b', '#ffc629', '#1463ff', '#3cc3b2', '#ff8fb5', '#fffdf8'][i % 6] }; });
  const go = () => { g.clearRect(0, 0, c.width, c.height); for (const b of B) { b.vx *= .97; b.vy = b.vy * .97 + .32; b.x += b.vx; b.y += b.vy; b.a += b.w; b.l--; g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, Math.cos(b.a * 2.3)); g.globalAlpha = Math.max(0, Math.min(1, b.l / 40)); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 2, b.s, b.s * .7); g.restore(); } B = B.filter(b => b.l > 0); B.length ? requestAnimationFrame(go) : c.remove(); }; go();
}

// boards whose edit key this browser holds
export const mine = () => { try { const l = JSON.parse(localStorage.getItem('vb-mine')); return Array.isArray(l) ? l.filter(b => b && /^[a-z2-7]{16}$/.test(b.id) && /^[a-z2-7]{32}$/.test(b.key)) : []; } catch { return []; } };
export const keep = l => { try { localStorage.setItem('vb-mine', JSON.stringify(l.slice(0, 100))); } catch { } };
// boards of other people that were opened here through their share link
export const seen = () => { try { const l = JSON.parse(localStorage.getItem('vb-seen')); return Array.isArray(l) ? l.filter(b => b && /^[a-z2-7]{16}$/.test(b.share)) : []; } catch { return []; } };
export const forget = (share, now) => { try { localStorage.setItem('vb-seen', JSON.stringify([...now ? [now] : [], ...seen().filter(b => b.share !== share)].slice(0, 100))); } catch { } };
