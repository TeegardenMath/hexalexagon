// A copper marker disc set into each stone, the count stamped into it: bevelled rim, worn bright on the high spots,
// verdigris in the recesses and around the edge. The numeral is drawn live (SVG text) over this sprite.
'use strict';
const { Scene, rng, clamp, mix, norm3, hex, fbm } = require('./core');
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function disc(seed, opt = {}) {
  const r = rng(seed), R = opt.R ?? 8.6, D = 24, sc = new Scene(D, D, opt.ppu ?? 8, -D / 2, -D / 2); sc.recv = 0;
  const nP = fbm(seed + 1, 4), nW = fbm(seed + 2, 3), nS = fbm(seed + 3, 2);
  const zf = (d) => { const e = d / R; return e > 1 ? -1 : 0.9 + (e > 0.82 ? 0.5 * Math.sin((e - 0.82) / 0.18 * Math.PI) : 0) - 0.15 * e * e; };   // a raised rim
  for (let j = 0; j < sc.H; j++) for (let i = 0; i < sc.W; i++) {
    const x = sc.ux(i), y = sc.uy(j), d = Math.hypot(x, y); if (d > R) continue;
    const e = 0.05, z = zf(d), gr = (zf(d + e) - zf(Math.max(0, d - e))) / (2 * e), n = norm3([-gr * x / (d || 1) + nS(x * 0.8, y * 0.8) * 0.06, -gr * y / (d || 1) + nS(x * 0.8 + 9, y * 0.8) * 0.06, 1]);
    const p = nP(x * 0.35, y * 0.35) + (d / R > 0.78 ? 0.35 : 0) + (d / R > 0.95 ? 0.3 : 0), w = nW(x * 0.5, y * 0.5);
    let c = lerp3(hex('#4a2616'), hex('#6e3c22'), clamp(0.5 + w));                       // copper, unevenly darkened
    if (d / R > 0.82 && d / R < 0.95) c = lerp3(c, hex('#a86a44'), 0.5);                 // the rim's crest, rubbed bright
    const pat = clamp((p - 0.45) * 2.0) * 0.8;
    c = lerp3(c, lerp3(hex('#3e6a5c'), hex('#6a9484'), clamp(0.5 + w)), pat);            // verdigris
    sc.put(j * sc.W + i, z, c, n, 0, mix(0.7, 0.08, pat), mix(30, 8, pat));
  }
  return { sc, bw: D, bh: D };
}
module.exports = { disc };
