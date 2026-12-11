// The soil a paving stone is bedded in. Drawn over the stone, it hides the foot of the flank seen below the stone's
// lower edges, heaps crumbs against it all round, and here and there spills a few onto the rim, so the stone sits
// in the ground instead of on it. One per stone outline (same seeds as the pavers); transparent everywhere else.
'use strict';
const { Scene, rng, clamp, smooth, fbm } = require('./core');
const { shapeOf, B } = require('./paver');
const { soil } = require('./soil');

function inPoly(pts, x, y) { let c = false; for (let k = 0, m = pts.length - 1; k < pts.length; m = k++) { const [ax, ay] = pts[m], [bx, by] = pts[k]; if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * (bx - ax)) c = !c; } return c; }
function edgeDist(pts, x, y) { let d = 1e9; for (let k = 0, m = pts.length - 1; k < pts.length; m = k++) { const [ax, ay] = pts[m], [bx, by] = pts[k], ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)); d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t)); } return d; }

function skirt(seed, opt = {}) {
  const r = rng(seed + 5), ppu = opt.ppu ?? 6, sc = new Scene(2 * B, 2 * B, ppu, -B, -B), pts = shapeOf(seed);
  const nR = fbm(seed + 31, 3), nS = fbm(seed + 32, 2);
  // the stone itself only casts shade
  sc.curOcc = 1; sc.ground((x, y) => (inPoly(pts, x, y) ? 0 : null), () => [0.5, 0.3, 0.2]); sc.curOcc = 0;
  const reach = (x, y) => 2.6 + nR(x * 0.06, y * 0.06) * 2.2;            // how far out the heaped soil shows, unevenly
  const spill = (x, y) => nS(x * 0.09, y * 0.09) > 0.38;                    // a few places where crumbs lie on the rim
  // dist field, cached: positive outside the stone
  const W = sc.W, H = sc.H, D = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = sc.ux(i), y = sc.uy(j), e = edgeDist(pts, x, y); D[j * W + i] = inPoly(pts, x, y) ? -e : e; }
  const dAt = (x, y) => { const i = Math.round(sc.px(x)), j = Math.round(sc.py(y)); return i < 0 || j < 0 || i >= W || j >= H ? 99 : D[j * W + i]; };
  const region = (x, y) => {
    const d = dAt(x, y);
    if (d > 0) return d < reach(x, y) + 1.5 ? -2.4 + 1.8 * Math.exp(-d / 1.4) : null;   // heaped against the stone's foot
    return d > -1.3 && spill(x, y) ? 0.05 : null;                                         // a few crumbs on the rim
  };
  soil(sc, r, seed + 9, region, { wet: 0.1, organic: 0.003, casts: 0.0006, clods: 0.003, density: 1.1 });
  // fade out into the joint's own soil, which lies under the stone layer
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = j * W + i, d = D[p]; if (d > 0) { const x = sc.ux(i), y = sc.uy(j), R = reach(x, y); sc.am[p] *= 1 - smooth(R, R + 1.5, d); } }
  return { sc, bw: 2 * B, bh: 2 * B, pts };
}
module.exports = { skirt };
