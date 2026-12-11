// Light through a tree overhead. The tree stands up and to the left of the path (where the sun is), so its shade
// falls across the board. Each gap between leaves acts as a pinhole: its patch of sun is an image of the sun's disc,
// a soft ellipse stretched along the light's direction, larger for higher leaves. Two layers: the high crown
// (wide blur, round flecks) and a lower bough (sharper leaf and twig shadows). Output: an RGBA overlay, cool shade
// where leaves block the sun, a faint warm lift in the flecks.
'use strict';
const { rng, clamp, mix, fbm } = require('./core');

const SD = (() => { const x = 0.62, y = 0.5, l = Math.hypot(x, y); return [x / l, y / l]; })();   // shadows fall this way
const ELONG = 1.66;                                                                              // 1 / sin(sun elevation)

function canopy(seed, span, opt = {}) {
  const r = rng(seed), ppu = opt.ppu ?? 1, N = Math.round(span * ppu), x0 = -span / 2;
  const hi = new Float32Array(N * N), lo = new Float32Array(N * N), dens = fbm(seed + 1, 4), dens2 = fbm(seed + 2, 3);
  const plot = (buf, cx, cy, a, b, ang, op) => {        // an ellipse (leaf shadow) in board units
    const ca = Math.cos(ang), sa = Math.sin(ang), R = Math.max(a, b) * ppu + 1, pi = (cx - x0) * ppu, pj = (cy - x0) * ppu;
    for (let j = Math.max(0, Math.floor(pj - R)); j <= Math.min(N - 1, Math.ceil(pj + R)); j++) for (let i = Math.max(0, Math.floor(pi - R)); i <= Math.min(N - 1, Math.ceil(pi + R)); i++) {
      const dx = (i - pi) / ppu, dy = (j - pj) / ppu, u = (dx * ca + dy * sa) / a, v = (-dx * sa + dy * ca) / b; if (u * u + v * v > 1) continue;
      const p = j * N + i; buf[p] = 1 - (1 - buf[p]) * (1 - op);
    }
  };
  // shadows are stretched along SD: a leaf at angle ang with half-sizes a, b casts roughly an ellipse stretched by ELONG
  const leafShadow = (buf, x, y, len, wid, ang, op) => {
    // stretch: transform the leaf's axes by S = I + (ELONG-1) SD SDᵀ and fit an ellipse to the result (approximate)
    const ax = [Math.cos(ang) * len, Math.sin(ang) * len], bx = [-Math.sin(ang) * wid, Math.cos(ang) * wid];
    const st = (v) => { const d = v[0] * SD[0] + v[1] * SD[1]; return [v[0] + (ELONG - 1) * d * SD[0], v[1] + (ELONG - 1) * d * SD[1]]; };
    const A = st(ax), B = st(bx), la = Math.hypot(...A), lb = Math.hypot(...B);
    plot(buf, x, y, Math.max(la, lb), Math.min(la, lb) * 1.05, Math.atan2((la > lb ? A : B)[1], (la > lb ? A : B)[0]), op);
  };
  const stroke = (buf, ax, ay, bx, by, w, op) => { const L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / 1.5); for (let k = 0; k <= n; k++) { const t = k / n; plot(buf, mix(ax, bx, t), mix(ay, by, t), w, w, 0, op); } };
  // a branching limb: each twig end carries a spray of leaves
  const limb = (buf, x, y, ang, len, w, depth, leafy) => {
    const n = Math.ceil(len / 8); let px = x, py = y, a = ang;
    for (let k = 0; k < n; k++) { a += (r() - 0.5) * 0.18; const nx = px + Math.cos(a) * len / n, ny = py + Math.sin(a) * len / n; stroke(buf, px, py, nx, ny, w * (1 - 0.4 * k / n), 0.9); px = nx; py = ny; }
    if (depth <= 0 || w < 0.7) {
      const d = clamp(0.55 + dens(px * 0.006, py * 0.006) * 1.1 + dens2(px * 0.02, py * 0.02) * 0.5);
      const nl = Math.round(leafy * d);
      for (let k = 0; k < nl; k++) { const la = a + (r() - 0.5) * 2.6, dd = 4 + r() * 26; leafShadow(buf, px + Math.cos(la) * dd, py + Math.sin(la) * dd, 6 + r() * 6, 3 + r() * 2.4, la + (r() - 0.5) * 0.8, 0.95); }
      return;
    }
    const kids = 2 + (r() < 0.4 ? 1 : 0);
    for (let k = 0; k < kids; k++) limb(buf, px, py, a + (k - (kids - 1) / 2) * (0.5 + r() * 0.35) + (r() - 0.5) * 0.3, len * (0.62 + r() * 0.2), w * 0.66, depth - 1, leafy);
  };
  // the high crown: a few limb shadows from the trunk off the upper left, then sprays of leaves all over, thick in
  // some places and open in others, so the board gets both deep shade and runs of sun
  const tx = x0 - 120, ty = x0 - 90;
  for (let k = 0; k < (opt.limbs ?? 4); k++) { const a = 0.4 + (k / 3) * 0.8 + (r() - 0.5) * 0.25; limb(hi, tx, ty, a, 200 + r() * 90, 7, 3, 0); }
  const nC = Math.round(span * span / (opt.per ?? 340));
  for (let k = 0; k < nC; k++) {
    const cx = x0 + r() * span, cy = x0 + r() * span, d = clamp(0.5 + dens(cx * 0.005, cy * 0.005) * 1.3 + dens2(cx * 0.018, cy * 0.018) * 0.6 - 0.12 * (cx + cy) / span);
    if (r() > d) continue;
    const a0 = r() * 6.283, nl = 5 + Math.floor(r() * 7);
    for (let m = 0; m < nl; m++) { const la = a0 + (r() - 0.5) * 2.2, dd = r() * 16; leafShadow(hi, cx + Math.cos(la) * dd, cy + Math.sin(la) * dd, 5 + r() * 5, 2.6 + r() * 2, la + (r() - 0.5) * 0.9, 0.8); }
  }
  // a lower bough crossing the board, with sharper shadows
  for (let k = 0; k < (opt.boughs ?? 2); k++) { const sx = x0 + span * (0.15 + r() * 0.5), sy = x0 + span * (0.1 + r() * 0.3); limb(lo, sx, sy, 0.6 + r() * 0.9, 110 + r() * 60, 3.2, 4, 12); }
  // blur each layer with the sun's disc (an ellipse along SD)
  const blur = (buf, rad) => {
    const R = rad * ppu, offs = []; for (let j = -Math.ceil(R * ELONG); j <= Math.ceil(R * ELONG); j++) for (let i = -Math.ceil(R * ELONG); i <= Math.ceil(R * ELONG); i++) { const u = (i * SD[0] + j * SD[1]) / (R * ELONG), v = (-i * SD[1] + j * SD[0]) / R; if (u * u + v * v <= 1) offs.push(j * N + i, i, j); }
    const out = new Float32Array(N * N), cnt = offs.length / 3;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let k = 0; k < offs.length; k += 3) { const ii = Math.min(N - 1, Math.max(0, i + offs[k + 1])), jj = Math.min(N - 1, Math.max(0, j + offs[k + 2])); s += buf[jj * N + ii]; } out[j * N + i] = s / cnt; }
    return out;
  };
  const H = blur(hi, opt.blurHi ?? 9), Lo = blur(lo, opt.blurLo ?? 3.2);
  const light = new Float32Array(N * N); for (let p = 0; p < N * N; p++) light[p] = (1 - H[p]) * (1 - Lo[p] * 0.92);
  return { N, light, span };
}

// RGBA overlay from a light map: shade a cool dark green-grey, flecks a faint warm lift
function overlay(c, opt = {}) {
  const { N, light } = c, out = Buffer.alloc(N * N * 4), sa = opt.shade ?? 0.5, wa = opt.warm ?? 0.1;
  const SH = [10, 20, 22], WM = [255, 230, 176];
  for (let p = 0; p < N * N; p++) {
    const L = clamp((light[p] - 0.08) / 0.84), s = 1 - L;          // 0 = full sun, 1 = full shade
    const aS = sa * Math.pow(s, 0.9), aW = wa * Math.pow(L, 3);
    const a = aS + aW * (1 - aS), q = p * 4;
    if (a <= 0) { out[q + 3] = 0; continue; }
    for (let ch = 0; ch < 3; ch++) out[q + ch] = Math.round((SH[ch] * aS + WM[ch] * aW * (1 - aS)) / a);
    out[q + 3] = Math.round(a * 255);
  }
  return out;
}
module.exports = { canopy, overlay, SD };
