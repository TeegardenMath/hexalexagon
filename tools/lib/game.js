// Loads the game's own puzzle generator and word list straight out of hexalexagon.html, so the tools always test the real thing.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..', '..');
const HTML = path.join(ROOT, 'hexalexagon.html'), WORDS = path.join(ROOT, 'words.json');

function load(html = HTML) {
  const s = fs.readFileSync(html, 'utf8');
  const gen = s.match(/<script type="text\/plain" id="gensrc">([\s\S]*?)<\/script>/)[1];
  const fx = s.slice(s.indexOf('const EXTRA_WORDS'), s.indexOf('function fixList', s.indexOf('const WORD_FIX')));
  const cv = s.match(/function codeVer\(s\) \{[^\n]*\}/)[0];
  const data = JSON.parse(fs.readFileSync(WORDS, 'utf8'));
  const api = new Function('data', gen + '\n' + fx + '\n' + cv + `
const DV = {};
function dv(v) { if (!DV[v]) { const D = loadDict(data.d, data.s); applyFix(D, WORD_FIX); if (v > 1) applyFix(D, WORD_FIX2); DV[v] = { D, pool: anchorPool(D) }; } return DV[v]; }
return { dv, gen: (seed) => { const x = dv(codeVer(seed)); return generate(x.D, x.pool, seed); }, cells: () => { setLayout('classic'); return CELLS.map((c) => c.slice()); }, layouts: () => Object.keys(LAYOUTS) };`)(data);
  // anything that changes puzzles: the generator, the word fixes and the word list
  api.fingerprint = crypto.createHash('sha1').update(gen).update(fx).update(fs.readFileSync(WORDS)).digest('hex').slice(0, 12);
  api.html = s;
  return api;
}
// a puzzle's identity: same letters, same targets, same walls
const key = (p) => p.letters.join('') + '|' + p.targets.map((t) => t.w).join(',') + '|' + JSON.stringify(p.walls);
// a deterministic stream of puzzle codes
function codes(n, len, seed = 777, prefix = '') {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let r = seed; const rnd = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x80000000; };
  return Array.from({ length: n }, () => { let s = ''; for (let j = 0; j < len; j++) s += a[Math.floor(rnd() * a.length)]; return prefix + s; });
}
module.exports = { ROOT, HTML, load, key, codes };
