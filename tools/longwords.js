#!/usr/bin/env node
// How varied are the long words? Generates N random puzzles and counts how often each longest word comes up.
//   node tools/longwords.js [N=200] [seed=99]
const { load, codes } = require('./lib/game');
const G = load(), N = +process.argv[2] || 200, c = {}, lens = {};
const pool = G.dv(2), by = {}; for (const k of pool.pool) { const L = pool.D.words[k].length; by[L] = (by[L] || 0) + 1; }
console.log('anchor pool by length', by);
for (const s of codes(N, 5, +process.argv[3] || 99)) {
  const p = G.gen(s), L = Math.max(...p.targets.map((t) => t.w.length)); lens[L] = (lens[L] || 0) + 1;
  for (const t of p.targets) if (t.w.length === L) c[t.w] = (c[t.w] || 0) + 1;
}
const e = Object.entries(c).sort((x, y) => y[1] - x[1]);
console.log('longest word length', lens, `· ${e.length} different longest words in ${N} puzzles`);
console.log('most repeated:', e.slice(0, 15).map((x) => x.join('×')).join(' '));
