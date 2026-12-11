#!/usr/bin/env node
// Bake Garden Path's images:  node media-src/garden-bake/bake.js [what…] [--test]
//   what: moss, knots, cracks, soil (default all).  --test renders one of each, quickly, into out/test-*.png
// PNGs go to media-src/garden-bake/out/; WebP copies (the shipped assets) to media-src/garden-assets/.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { finish, writePNG } = require('./core');
const { mossEdge, mossKnot } = require('./moss');
const OUT = path.join(__dirname, 'out'), ASSETS = path.join(__dirname, '..', 'garden-assets');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(ASSETS, { recursive: true });
const args = process.argv.slice(2), test = args.includes('--test'), what = args.filter((a) => !a.startsWith('--'));
const want = (k) => !what.length || what.includes(k);
const FINAL = 4;   // pixels per board unit in the shipped images (rendered at 2x that and filtered down)

function save(name, made, opt = {}) {
  const t0 = Date.now(), lit = made.sc.light(opt), img = finish(lit, made.sc.W, made.sc.H, opt.f ?? made.sc.ppu / FINAL, opt);
  const png = path.join(OUT, name + '.png'); writePNG(png, img.w, img.h, img.rgba);
  if (!test) execFileSync('cwebp', ['-quiet', '-q', String(opt.q ?? 86), '-alpha_q', '90', '-m', '6', png, '-o', path.join(ASSETS, name + '.webp')]);
  console.log(name, img.w + 'x' + img.h, (Date.now() - t0) + ' ms', test ? '' : fs.statSync(path.join(ASSETS, name + '.webp')).size + ' B');
}
// a pointy-top hexagon's edges run at 90°, 30° and 150° on screen
const ORIENT = [[90, 'v'], [30, 'a'], [150, 'b']];
const MOSS = ['tortula', 'grimmia', 'bryum', 'polytrichum', 'ceratodon'];   // index = species number in the medium
const { SP } = require('./moss');
// walls are mixes: two or three mosses meet along every cushion, with clover tucked in
const MIX = [['tortula', 'bryum', 'ceratodon'], ['grimmia', 'tortula', 'polytrichum'], ['bryum', 'polytrichum'], ['ceratodon', 'grimmia', 'bryum'], ['polytrichum', 'tortula', 'grimmia']];
if (want('moss')) MIX.forEach((k, n) => { for (const [deg, o] of ORIENT) for (let v = 0; v < (test ? 1 : 2); v++) save(`moss${n}-${o}${v}`, mossEdge(1000 + v * 17 + deg + n * 101, deg * Math.PI / 180, { kinds: v ? [...k].reverse() : k })); });
if (want('knots')) MIX.forEach((k, n) => { for (let v = 0; v < (test ? 1 : 3); v++) save(`knot${n}-${v}`, mossKnot(500 + v * 31 + n * 7, { kinds: k })); });
const { crack, bed } = require('./cracks');
if (want('cracks')) {
  const crit = [null, 'woodlouse', 'springtails', null, 'ant', 'beetle', null, 'slug', 'worm', null, 'centipede', 'ladybird'];
  for (const [deg, o] of ORIENT) for (let v = 0; v < (test ? 1 : 12); v++) { save(`crack-${o}${v}`, crack(3000 + v * 23 + deg, deg * Math.PI / 180, { critter: crit[(v + deg / 30) % crit.length] }), { aoR: 3.5, fill: 0.55 }); if (test) break; }
  for (const deg of [30, 90, 150, 210, 270, 330]) for (let v = 0; v < (test ? 1 : 2); v++) { save(`rim-${deg}-${v}`, crack(7000 + v * 29 + deg, deg * Math.PI / 180, { rim: true, kinds: ['clover', 'sorrel', 'speedwell', 'violet', 'clover'] }), { aoR: 3.5, fill: 0.55, exposure: 0.78 }); if (test) break; }
}
const { paver, overlay, REF } = require('./paver');
if (want('pavers')) {
  const shapes = {};
  for (let v = 0; v < (test ? 2 : 16); v++) {
    const t0 = Date.now(), m = paver(9000 + v * 37, { ppu: 6 }), lit = m.sc.light({ aoR: 1.5, shadowLen: 6 }), img = overlay(lit, m.sc, 2, m.inside);   // 3 px per unit
    const png = path.join(OUT, `paver-${v}.png`); writePNG(png, img.w, img.h, img.rgba); shapes[v] = m.pts.map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]);
    if (!test) execFileSync('cwebp', ['-quiet', '-q', '80', '-alpha_q', '85', '-m', '6', png, '-o', path.join(ASSETS, `paver-${v}.webp`)]);
    console.log('paver', v, img.w + 'x' + img.h, Date.now() - t0, 'ms', test ? '' : fs.statSync(path.join(ASSETS, `paver-${v}.webp`)).size + ' B');
  }
  fs.writeFileSync(path.join(test ? OUT : ASSETS, 'paver-shapes.json'), JSON.stringify({ ref: REF, B: require('./paver').B, T: require('./paver').T, shapes }));
}
if (want('bed')) { const t0 = Date.now(), m = bed(4242, 560, 520, { ppu: 3 }), lit = m.sc.light({ aoR: 3, fill: 0.25 }), img = finish(lit, m.sc.W, m.sc.H, 2); const png = path.join(OUT, 'bed.png'); writePNG(png, img.w, img.h, img.rgba);
  if (!test) execFileSync('cwebp', ['-quiet', '-q', '48', '-m', '6', '-sharp_yuv', png, '-o', path.join(ASSETS, 'bed.webp')]); console.log('bed', img.w + 'x' + img.h, Date.now() - t0, 'ms', test ? '' : fs.statSync(path.join(ASSETS, 'bed.webp')).size + ' B'); }
const { hollow } = require('./under');
if (want('hollows')) {
  const shapes = {};
  const { STORIES } = require('./under');
  for (let v = 0; v < (test ? 2 : STORIES.length); v++) { const m = hollow(12000 + v * 41, { story: STORIES[v] }); shapes[v] = m.pts.map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]); save(`hollow-${v}`, m, { aoR: 3, fill: 0.3, q: 80, f: 2, exposure: 0.84 }); }
  fs.writeFileSync(path.join(test ? OUT : ASSETS, 'hollow-shapes.json'), JSON.stringify(shapes));
}
if (want('skirts')) {    // the soil each stone is bedded in, one per paver outline
  const { skirt } = require('./skirt'), n = Object.keys(JSON.parse(fs.readFileSync(path.join(ASSETS, 'paver-shapes.json'))).shapes).length;
  for (let v = 0; v < (test ? 1 : n); v++) save(`skirt-${v}`, skirt(9000 + v * 37), { aoR: 2, fill: 0.45, shadowLen: 8, f: 2, q: 80 });
}
if (want('dapple')) {    // light through the tree overhead: 800 × 800 board units centred on the board
  const { canopy, overlay: dap } = require('./canopy'), c = canopy(77, 800, { ppu: 0.75 }), png = path.join(OUT, 'dapple.png');
  writePNG(png, c.N, c.N, dap(c));
  if (!test) execFileSync('cwebp', ['-quiet', '-q', '70', '-alpha_q', '70', '-m', '6', png, '-o', path.join(ASSETS, 'dapple.webp')]);
  console.log('dapple', c.N, test ? '' : fs.statSync(path.join(ASSETS, 'dapple.webp')).size + ' B');
}
if (want('foliage')) {   // the garden leaning in from each side of the tray: two clumps per side
  // lit as shade (shade.js), 2 px per unit from 4x4 supersamples; q 68 / alpha_q 60 keep the eight under ~240 KB
  const { clump, MIX } = require('./foliage'), { finishShade } = require('./shade'), PX = 2, SS = 4, LO = { shade: true, exposure: 0.85 };
  ['top', 'right', 'bottom', 'left'].forEach((side, n) => { for (let v = 0; v < (test ? 1 : 2); v++) {
    const name = `fol-${side}-${v}`, t0 = Date.now(), m = clump(7000 + n * 13 + v * 101, side, { plants: MIX[n * 2 + v], ppu: PX * SS });
    const img = finishShade(m.sc.light(LO), m.sc.W, m.sc.H, SS, LO), png = path.join(OUT, name + '.png'); writePNG(png, img.w, img.h, img.rgba);
    if (!test) execFileSync('cwebp', ['-quiet', '-q', '68', '-alpha_q', '60', '-m', '6', png, '-o', path.join(ASSETS, name + '.webp')]);
    console.log(name, img.w + 'x' + img.h, (Date.now() - t0) + ' ms', test ? '' : fs.statSync(path.join(ASSETS, name + '.webp')).size + ' B');
  } });
}
if (want('discs')) { const { disc } = require('./tags'); for (let v = 0; v < (test ? 1 : 4); v++) save(`disc-${v}`, disc(8800 + v * 29), { aoR: 1, shadowLen: 4, f: 2, q: 88 }); }
