#!/usr/bin/env node
// Bake Garden Path's snail:  node media-src/garden-bake/bake-snail.js [--test] [--h 0,60] [--out dir] [--ppu 18] [--final 6]
//   snail: snail-0 … snail-5.webp, one per heading (k × 60° on screen, y down), lit by the same fixed sun, each with its
//          own cast shadow as alpha. Prints the crop box of each (board units, relative to the snail's body origin)
//          for the SNAIL table in the medium's TRAIL block.
// --test: PNGs only (into --out, default out/), also a copy composited over terracotta for looking at.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { finish, writePNG } = require('./core');
const { snailScene, lightGloss } = require('./snail');
const args = process.argv.slice(2), test = args.includes('--test');
const optv = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const what = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && ['--h', '--out', '--ppu', '--final'].includes(args[i - 1])));
const want = (k) => !what.length || what.includes(k);
const OUT = optv('out', path.join(__dirname, 'out')), ASSETS = path.join(__dirname, '..', 'garden-assets');
fs.mkdirSync(OUT, { recursive: true });
const FINAL = +optv('final', 6), RENDER = +optv('ppu', 18);    // shipped pixels per board unit; render resolution (box-filtered down)

function crop(img, pad = 2) {
  const { w, h, rgba } = img; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  // keep the box a whole number of half-units so it places cleanly
  const q = FINAL / 2; x0 = Math.floor(x0 / q) * q; y0 = Math.floor(y0 / q) * q; x1 = Math.min(w, Math.ceil((x1 + 1) / q) * q) - 1; y1 = Math.min(h, Math.ceil((y1 + 1) / q) * q) - 1;
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, o = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) o.set(rgba.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x0 + cw) * 4), y * cw * 4);
  return { w: cw, h: ch, rgba: o, x0, y0 };
}
function over(img, bg) {     // composite over a flat colour, for looking at
  const o = new Uint8Array(img.rgba.length);
  for (let i = 0; i < img.rgba.length; i += 4) { const a = img.rgba[i + 3] / 255; for (let k = 0; k < 3; k++) o[i + k] = Math.round(img.rgba[i + k] * a + bg[k] * (1 - a)); o[i + 3] = 255; }
  return { ...img, rgba: o };
}

if (want('snail')) {
  const heads = optv('h', '0,60,120,180,240,300').split(',').map(Number), boxes = {};
  for (const deg of heads) {
    const t0 = Date.now(), sc = snailScene(deg, { ppu: RENDER, scale: 1.1, hand: +optv('hand', -1) }), lit = lightGloss(sc, { shadowLen: 20, aoR: 1.0 }), img = finish(lit, sc.W, sc.H, RENDER / FINAL);
    const c = crop(img), k = Math.round(deg / 60) % 6, name = `snail-${k}`;
    if (c.x0 <= 0 || c.y0 <= 0 || c.x0 + c.w >= img.w || c.y0 + c.h >= img.h) console.log('  WARNING: touches the edge of the window');
    // origin of the scene window is (-D/2 + 3, -D/2 + 3) in units
    const D = 46, ox = -D / 2 + 3, oy = -D / 2 + 3;
    boxes[k] = [+(ox + c.x0 / FINAL).toFixed(2), +(oy + c.y0 / FINAL).toFixed(2), +(c.w / FINAL).toFixed(2), +(c.h / FINAL).toFixed(2)];
    const png = path.join(OUT, name + '.png'); writePNG(png, c.w, c.h, c.rgba);
    if (test) { const v = over(c, [0xcf, 0x7b, 0x47]); writePNG(path.join(OUT, name + '-on.png'), v.w, v.h, v.rgba); }
    else execFileSync('cwebp', ['-quiet', '-q', '88', '-alpha_q', '92', '-m', '6', png, '-o', path.join(ASSETS, name + '.webp')]);
    console.log(name, c.w + 'x' + c.h, (Date.now() - t0) + ' ms', test ? '' : fs.statSync(path.join(ASSETS, name + '.webp')).size + ' B');
  }
  console.log('SNAIL boxes [x, y, w, h] in units:', JSON.stringify(boxes));
  if (!test && heads.length === 6) fs.writeFileSync(path.join(OUT, 'snail-boxes.json'), JSON.stringify(boxes));
}
