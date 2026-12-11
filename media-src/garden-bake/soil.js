// Garden soil, built the way it is: crumbs. Rounded aggregates from a millimetre to a centimetre (0.3–3 units),
// packed loosely so deep black voids show between them, gathered here and there into clods. A moisture field decides
// colour and sheen: wet humus near-black and faintly glossy, drier surface crumbs paler, greyer and matte. Organic
// matter in among it: worm casts, rootlets, leaf fragments, bark, husks; mineral grit and a sand grain's glint.
// soil(sc, r, seed, region, opt): region(x, y) gives the base height at (x, y), or null where there's no soil.
'use strict';
const { clamp, mix, norm3, hex, fbm, vnoise } = require('./core');
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const polar = (x, y, a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];

const PAL = {
  wet: [hex('#140d08'), hex('#21160e')], moist: [hex('#2c2018'), hex('#3a2a1e')], dry: [hex('#4a3c30'), hex('#5a4a3c')],
  clay: hex('#5c3220'), grit: hex('#7a7266'), quartz: hex('#d8d2c2'), cast: hex('#2a1c12'),
};

// one crumb. A soil crumb is an aggregate of smaller crumbs, which are aggregates of grains: so a big crumb is drawn
// as a loose cluster of smaller ones (each a shade apart), and the smallest are lumps whose outline and surface are
// broken up by noise at their own scale, with pores. Nothing is a smooth sphere.
const GN = vnoise(4242), GP = vnoise(4243);
function lump(sc, r, x, y, z, rad, col, wet, fl) {
  const ci = sc.px(x), cj = sc.py(y), R = rad * sc.ppu * 1.5; if (ci < -R || cj < -R || ci > sc.W + R || cj > sc.H + R) return;
  const ox = r() * 500, oy = r() * 500, k = 1.7 / rad, sp = wet ? 0.03 + wet * 0.12 : 0.015, sh = wet ? 12 + wet * 14 : 8;
  // height of the lump at local (dx, dy), or -1 outside: a dome whose edge and surface are eaten by noise
  const hAt = (dx, dy) => {
    const n1 = GN(dx * k + ox, dy * k + oy), n2 = GN(dx * k * 2.3 + oy, dy * k * 2.3 + ox), d = Math.hypot(dx, dy) / rad + 0.32 * n1 + 0.16 * n2;
    if (d >= 1) return -1;
    const pore = GP(dx * k * 4.5 + ox, dy * k * 4.5 + oy);
    return rad * fl * (Math.sqrt(1 - d * d) * (1 + 0.18 * n2) - (pore > 0.55 ? (pore - 0.55) * 0.9 : 0));
  };
  const e = 0.35 / sc.ppu;
  for (let j = Math.max(0, Math.floor(cj - R)); j <= Math.min(sc.H - 1, Math.ceil(cj + R)); j++) for (let i = Math.max(0, Math.floor(ci - R)); i <= Math.min(sc.W - 1, Math.ceil(ci + R)); i++) {
    const dx = (i - ci) / sc.ppu, dy = (j - cj) / sc.ppu, h = hAt(dx, dy); if (h < 0) continue;
    const hx = hAt(dx + e, dy), hy = hAt(dx, dy + e), gx = hx < 0 ? -h / e * 0.6 : (hx - h) / e, gy = hy < 0 ? -h / e * 0.6 : (hy - h) / e;
    const n = norm3([-gx, -gy, 1]), pore = GP(dx * k * 4.5 + ox, dy * k * 4.5 + oy);
    const kk = (0.86 + 0.3 * GN(dx * k * 3.1 + ox, dy * k * 3.1)) * (pore > 0.55 ? 0.7 : 1) * (0.75 + 0.25 * Math.min(1, h / (rad * fl * 0.5)));
    sc.put(j * sc.W + i, z + h, mul(col, kk), n, 0, sp, sh);
  }
}
function crumb(sc, r, x, y, z, rad, col, wet, fl = 0.7, depth = 0) {
  if (rad < 0.75 || depth > 1) return lump(sc, r, x, y, z, rad, col, wet, fl);
  // an aggregate: a few big sub-crumbs and many small ones, heaped into a soft, lopsided mound
  const n = Math.round(4 + rad * rad * 2.2), shift = (r() - 0.5) * 0.3;
  for (let m = 0; m < n; m++) {
    const a = r() * 6.283, dd = Math.pow(r(), 0.7) * rad * 0.78, sx = x + Math.cos(a) * dd, sy = y + Math.sin(a) * dd, t = dd / rad;
    const sr = rad * (m < 3 ? 0.42 + r() * 0.12 : 0.18 + r() * 0.2) * (1 - t * 0.35), c = mul(col, 0.88 + r() * 0.24 + shift);
    crumb(sc, r, sx, sy, z + rad * fl * 0.85 * Math.sqrt(Math.max(0, 1 - t * t)) - sr * 0.4, sr, c, wet, fl, depth + 1);
  }
}

function soil(sc, r, seed, region, opt = {}) {
  const nM = fbm(seed + 11, 4), nC = fbm(seed + 12, 3), nO = fbm(seed + 13, 3), nB = vnoise(seed + 14);
  const moist = (x, y) => clamp(0.55 + nM(x * (opt.mf ?? 0.025), y * (opt.mf ?? 0.025)) * 1.1 + (opt.wet ?? 0));
  // the bed beneath the crumbs: dark, finely granular, only seen in the voids
  sc.ground((x, y) => { const z = region(x, y); return z === null ? null : z - 0.6 + nB(x * 1.3, y * 1.3) * 0.15; },
    (x, y) => mul(lerp3(PAL.wet[0], PAL.moist[0], clamp(0.6 - moist(x, y))), 0.7), { sp: 0.05 });
  const W = sc.W / sc.ppu, H = sc.H / sc.ppu, x0 = sc.x0, y0 = sc.y0, minR = opt.minR ?? Math.max(0.28, 0.9 / sc.ppu);
  const colAt = (x, y, wet) => {
    const t = r();
    let c = wet > 0.66 ? lerp3(PAL.wet[0], PAL.wet[1], t) : wet > 0.33 ? lerp3(PAL.moist[0], PAL.moist[1], t) : lerp3(PAL.dry[0], PAL.dry[1], t);
    if (r() < 0.06) c = lerp3(c, PAL.clay, 0.5);           // a reddish clay crumb
    if (r() < 0.02) c = lerp3(c, PAL.grit, 0.4);           // mineral grit
    return c;
  };
  // crumbs: a few big clods, many middling aggregates, a dusting of fine ones, largest first so small ones sit on top
  // clods: mounds built of crumbs, not single lumps
  for (let k = 0; k < Math.round(W * H * (opt.clods ?? 0.004)); k++) {
    const cx = x0 + r() * W, cy = y0 + r() * H, z0 = region(cx, cy); if (z0 === null) continue;
    const R = 1.8 + r() * 2.6, m = moist(cx, cy);
    for (let q = 0; q < R * R * 5; q++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (region(x, y) === null) continue; const wet = clamp(m + (r() - 0.5) * 0.25); crumb(sc, r, x, y, z0 + 1.6 * Math.sqrt(Math.max(0, 1 - (d / R) ** 2)) * (0.6 + R * 0.12), 0.45 + r() * 0.7, colAt(x, y, wet), wet > 0.5 ? (wet - 0.5) * 2 : 0, 0.6 + r() * 0.3); }
  }
  const layers = opt.layers ?? [[0.9, 1.5, 0.1], [0.45, 0.9, 0.5], [minR, 0.45, 1.6]];
  for (const [ra, rb, dens] of layers) {
    if (rb < minR) continue;
    const n = Math.round(W * H * dens * (opt.density ?? 1));
    for (let k = 0; k < n; k++) {
      const x = x0 + r() * W, y = y0 + r() * H, z0 = region(x, y); if (z0 === null) continue;
      const cl = nC(x * 0.08, y * 0.08); if (rb > 1 && cl < -0.15 && r() < 0.7) continue;    // clods gather
      const m = moist(x, y), wet = clamp(m + (r() - 0.5) * 0.3), rad = mix(ra, rb, Math.pow(r(), 1.6));
      crumb(sc, r, x, y, z0 + (r() - 0.3) * 0.5, rad, colAt(x, y, wet), wet > 0.5 ? (wet - 0.5) * 2 : 0, 0.55 + r() * 0.3);
    }
  }
  // worm casts: little heaps of coiled, glossy castings
  for (let k = 0; k < Math.round(W * H * (opt.casts ?? 0.0012)); k++) {
    const cx = x0 + r() * W, cy = y0 + r() * H, z0 = region(cx, cy); if (z0 === null) continue;
    let a = r() * 6.283, px = cx, py = cy, pz = z0 + 0.3;
    for (let m = 0; m < 18 + r() * 14; m++) { crumb(sc, r, px, py, pz, 0.55 + r() * 0.15, mul(PAL.cast, 0.9 + r() * 0.25), 0.7, 0.85); a += 0.9 + (r() - 0.5) * 0.6; [px, py] = polar(px, py, a, 0.6); pz += 0.06; if (r() < 0.12) { px = cx + (r() - 0.5) * 1.5; py = cy + (r() - 0.5) * 1.5; } }
  }
  // organic matter
  const on = (x, y) => region(x, y) !== null;
  for (let k = 0; k < Math.round(W * H * (opt.organic ?? 0.006)); k++) {
    const x = x0 + r() * W, y = y0 + r() * H; if (!on(x, y)) continue; const z = region(x, y) + 0.5 + r() * 0.6, t = r();
    if (t < 0.35) {        // a rootlet: thin, pale, wandering, partly buried
      let a = r() * 6.283, px = x, py = y; const pts = [];
      for (let m = 0; m < 6 + r() * 10; m++) { pts.push([px, py, z - 0.3 + Math.sin(m * 1.3) * 0.35]); a += (r() - 0.5) * 0.7; [px, py] = polar(px, py, a, 0.7); }
      require('./critters').rootlet(sc, r, pts, { r: 0.06 + r() * 0.05, age: r(), dive: 0.6 });
    } else if (t < 0.6) {  // a leaf fragment, half rotted: skeleton veins, torn edges, dark brown to tan
      const a = r() * 6.283, L = 1.5 + r() * 3.5, [tx, ty] = polar(x, y, a, L), base = lerp3(hex('#2e1a0c'), hex('#6a4626'), r());
      sc.leaf([x, y, z], [tx, ty, z + 0.15], L * (0.25 + r() * 0.2), (s, q) => mul(base, (Math.abs(q) < 0.06 || Math.abs(Math.sin((s * 4 + Math.abs(q) * 1.5) * 5)) < 0.1) ? 0.7 : 1), { cup: (r() - 0.5) * 0.3, tr: 0.15, sp: 0.06, cut: (s, q) => Math.sin(s * 23 + q * 7 + a) * Math.sin(q * 11 - s * 5) > 0.55 });
    } else if (t < 0.75) { // a bit of bark or twig
      const a = r() * 6.283, L = 1.5 + r() * 4, [tx, ty] = polar(x, y, a, L);
      sc.stalk([[x, y, z], [tx, ty, z + 0.1]], () => 0.18 + r() * 0.2, () => lerp3(hex('#3a2818'), hex('#5e4830'), r()), { sp: 0.05 });
    } else if (t < 0.9) {  // a husk or seed case
      const a = r() * 6.283; sc.blob([x, y, z], 0.5 + r() * 0.4, 0.3, 0.25, [Math.cos(a), Math.sin(a)], () => lerp3(hex('#7a5a34'), hex('#a8844e'), r()), { sp: 0.2 });
    } else {               // a sand grain or a fleck of quartz that catches the light
      if (r() < 0.4) crumb(sc, r, x, y, z - 0.3, 0.2 + r() * 0.12, PAL.quartz, 0.5, 0.7);
    }
  }
}
// the height of whatever is already at (x, y): small things are set down on top of the soil, not in it
const top = (sc, x, y, rad = 1) => { let z = -1e9; const ci = Math.round(sc.px(x)), cj = Math.round(sc.py(y)), R = Math.ceil(rad * sc.ppu); for (let j = cj - R; j <= cj + R; j += 2) for (let i = ci - R; i <= ci + R; i += 2) if (i >= 0 && j >= 0 && i < sc.W && j < sc.H) z = Math.max(z, sc.h[j * sc.W + i]); return z < -1e8 ? 0 : z; };
module.exports = { soil, crumb, top, PAL };
