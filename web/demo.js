// The start page's picture. It is public: paper, tape and a dog, never anyone's goals. Free photos in /s are from Unsplash.
import { vi } from '/core.js';
export const STARTERS = ['laut', 'braies', 'cinque', 'venice', 'paris', 'rothen', 'wing', 'map', 'poppies', 'veg', 'mamcom', 'pizza', 'wine', 'croissant', 'laptop'];
export const CUTS = { pug: 0.964, salad: 1, paella: 1 };
export const cover = (ar, w, h, px = .5, py = .5) => { const k = w / h; const cw = ar > k ? k / ar : 1, ch = ar > k ? 1 : ar / k; return [(1 - cw) * px, (1 - ch) * py, cw, ch]; };
export function demo() {
  let n = 0; const id = () => 'd' + n++, T = (s, x, y, f, st, c, r) => ({ i: id(), t: 'x', s, x, y, f, st, c, r }), S = (k, x, y, w, h, c, r) => ({ i: id(), t: 's', k, x, y, w, h, c, r });
  return { name: '', shape: 'wide', back: 'dots', bc: 0, wall: 0, year: new Date().getFullYear(), pieces: [
    S('sheet', 14, 14, 34, 34, 5, -3), S('sheet', 88, 52, 34, 32, 6, 3), S('sheet', 86, 12, 36, 30, 4, 2), S('sheet', 12, 54, 32, 26, 3, 2), S('sun', 31, 37, 40, 46, 2, -2),
    { i: id(), t: 'c', src: '/s/pug.webp', x: 30, y: 37, w: 30, h: 30 / CUTS.pug, r: -3, st: 'sticker', c: 0 }, S('tape', 21, 14.5, 13, 3.4, 6, -24), S('dots', 86, 37, 14, 3.4, 5, 9),
    T(vi('Năm nay\ntui muốn…', 'This year\nI want to…'), 69, 25, 6.4, 'big', 0, 2), T(vi('CẮT', 'CUT'), 61, 46, 5.4, 'mag', 2, -4), T(vi('dán', 'paste'), 78, 49, 6.2, 'brush', 3, 4),
    S('star', 92, 10, 9, 9, 2, 12), S('heart', 91, 57, 9, 8.4, 3, -10), S('flower', 9, 11, 10, 10, 8, 10), S('burst', 10, 54, 11, 11, 2, 0), S('arrow', 50, 11, 15, 8, 1, 14), S('line', 69, 35, 26, 3, 3, 1)] };
}
