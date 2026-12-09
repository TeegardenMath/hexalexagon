#!/usr/bin/env node
// Puzzle codes must never change: a code someone shared, or yesterday's daily, has to rebuild the same board.
// This regenerates a fixed set of codes (old six-character v1 codes, five-character v2 codes, every board layout)
// and compares them with tools/codes.json.
//   node tools/codes.js            check (exit 1 on any difference)
//   node tools/codes.js --update   rewrite codes.json: only for a NEW code format or layout, never to paper over a change
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { load, key, codes } = require('./lib/game');
const FIX = path.join(__dirname, 'codes.json');
const G = load();
const seeds = ['zzqq42', ...codes(24, 6, 12345), ...codes(24, 5, 777)];
for (const L of G.layouts()) if (L !== 'classic') seeds.push(...codes(4, 5, 31 + L.length, L + '-'));
const h = (p) => crypto.createHash('sha1').update(key(p)).digest('hex').slice(0, 16);
const t0 = Date.now(), now = Object.fromEntries(seeds.map((s) => [s, h(G.gen(s))]));
if (process.argv.includes('--update')) { fs.writeFileSync(FIX, JSON.stringify(now, null, 1) + '\n'); console.log(`wrote ${seeds.length} codes to codes.json`); process.exit(0); }
const want = JSON.parse(fs.readFileSync(FIX, 'utf8'));
const diff = Object.keys(want).filter((s) => (s in now ? now[s] : h(G.gen(s))) !== want[s]);
console.log(`${Object.keys(want).length - diff.length} / ${Object.keys(want).length} codes unchanged (${Date.now() - t0} ms)`);
if (diff.length) { console.log('CHANGED:', diff.join(' ')); process.exit(1); }
