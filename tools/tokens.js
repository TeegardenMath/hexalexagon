#!/usr/bin/env node
// Recomputes the token bonus table (TOKB in hexalexagon.html) from simulated play, and checks the economy.
// First run a simulated year on three seeds:
//   node tools/achsim.js 365 3 --json --seed 5 ; node tools/achsim.js 365 3 --json --seed 11 ; node tools/achsim.js 365 3 --json --seed 23
// then: node tools/tokens.js            prints the economy summary
//       node tools/tokens.js --table    also prints a TOKB block to paste over the one in hexalexagon.html
// Bonus by median unlock day: within a week +1, a month +2, four months +3, rarer or never +4. Only sections the sim
// really plays are measured; calendar and habit ones it can't reach are capped at +3. Ladder rungs and mode solves
// get their bonus in the game itself (tokOf), not from this table.
const fs = require('fs'), path = require('path'), C = path.join(__dirname, '.cache');
const runs = [5, 11, 23].map((s) => JSON.parse(fs.readFileSync(path.join(C, `unlocks-${s}.json`), 'utf8')));
const D = JSON.parse(fs.readFileSync(path.join(C, 'defs.json'), 'utf8'));
const SIM = new Set(['load', 'reroll', 'hint', 'miss', 'clear', 'word', 'solve', '_meta']);
const MODELLED = new Set(['fi', 'ms', 'sp', 'cr', 'wp', 'wr', 'bd', 'co', 'lk', 'me', 'ca', 'hb']);
const med = (id) => runs.map((r) => (r[id] === undefined ? 1e9 : r[id])).sort((a, b) => a - b)[1];
const cls = (m) => (m < 1 ? 0 : m < 7 ? 1 : m < 30 ? 2 : m < 120 ? 3 : 4);
const table = {}, bonus = {};
for (const d of D) {
  const fired = runs.some((r) => r[d.id] !== undefined), measured = fired || (d.on && SIM.has(d.on));
  let b = MODELLED.has(d.sec) && measured ? cls(med(d.id)) : 0;
  if ((d.sec === 'ca' || d.sec === 'hb') && !fired) b = Math.min(b, 3);
  if (b) (table[b] = table[b] || []).push(d.id);
  bonus[d.id] = Math.min(4, Math.max(b, d.sec === 'md' ? 2 : 0, d.lad && d.tier ? d.tier - 1 : 0));   // as tokOf does in the game
}
const tok = (d, flat) => (d.vis === 'secret' ? 2 : 1) + (flat ? 0 : bonus[d.id]);
const total = (flat) => D.reduce((s, d) => s + tok(d, flat), 0);
const by = (flat) => [1, 7, 30, 90, 365].map((day) => Math.round(runs.reduce((s, r) => s + D.filter((d) => r[d.id] !== undefined && r[d.id] < day).reduce((a, d) => a + tok(d, flat), 0), 0) / runs.length));
console.log(`all ${D.length} achievements pay ${total(false)} tokens (flat 1/2 would be ${total(true)})`);
console.log('simulated player, tokens by day 1/7/30/90/365:', by(false).join(' / '), ' (flat:', by(true).join(' / ') + ')');
// what finishing the capsule collection costs, with the game's real draw rules (keep in step with gachaRoll)
const SIZES = [78, 48, 24, 24], P = [0.55, 0.3, 0.12, 0.03], BACK = [2, 3, 5, 8], PULL = 8, FRESH = 0.8, PITY = 10;
const nets = [...Array(200)].map((_, k) => {
  let s = k * 7 + 3; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x80000000; };
  const pool = []; SIZES.forEach((n, r) => { for (let i = 0; i < n; i++) pool.push({ r }); }); const own = new Set(); let dry = 0, net = 0;
  while (own.size < pool.length) {
    net += PULL; const un = pool.filter((it) => !own.has(it)); let cand;
    if (dry >= PITY - 1) { const u = un.filter((it) => it.r >= 1); cand = u.length ? u : un; }
    else { const left = [0, 1, 2, 3].filter((r) => un.some((it) => it.r === r)), t = left.reduce((a, r) => a + P[r], 0); let x = rnd() * t, i = 0; while (i < left.length - 1 && x >= P[left[i]]) x -= P[left[i++]]; cand = (rnd() < FRESH ? un : pool).filter((it) => it.r === left[i]); }
    const it = cand[Math.floor(rnd() * cand.length)], isNew = !own.has(it); if (isNew) own.add(it); else net -= BACK[it.r]; dry = isNew && it.r >= 1 ? 0 : dry + 1;
  }
  return net;
}).sort((a, b) => a - b);
console.log(`finishing all ${SIZES.reduce((a, b) => a + b)} capsules costs about ${nets[100]} tokens net (10th–90th percentile ${nets[20]}–${nets[180]})`);
if (process.argv.includes('--table')) console.log('\nconst TOKB = {\n' + Object.entries(table).map(([k, v]) => `  ${k}: '${v.join(' ')}',`).join('\n') + '\n};');
