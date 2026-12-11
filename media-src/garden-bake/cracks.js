// What lives in the cracks between the pavers: loam and grit, a few pebbles, liverwort, white clover, pearlwort in
// flower, seedlings, a fairy-bonnet mushroom, grass, a fallen sycamore key or petal, moss tufts, now and then a
// ladybird or an ant. The strips sit under the pavers; the paver edges are in the scene only to cast their shade.
'use strict';
const { Scene, rng, clamp, mix, smooth, norm3, hex, fbm, vnoise } = require('./core');
const { shoot } = require('./moss');
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const pick = (r, a) => { const v = a[Math.floor(r() * a.length)]; return typeof v === 'string' ? hex(v) : v; };

const clover = (sc, r, x, y, z) => {
  const a0 = r() * 6.283, d = 0.6 + r() * 1.4, cx = x + Math.cos(a0) * d, cy = y + Math.sin(a0) * d, cz = z + 1.6 + r() * 1.4;
  sc.stalk([[x, y, z], [mix(x, cx, 0.5), mix(y, cy, 0.5), cz + 0.3], [cx, cy, cz]], () => 0.08, () => hex('#7a9a48'), { tr: 0.5 });
  const g = lerp3(hex('#2f6a1e'), hex('#4b8a2c'), r()), a1 = r() * 6.283, L = 1.5 + r() * 0.5;
  for (let k = 0; k < 3; k++) {
    const a = a1 + k * 2.094 + (r() - 0.5) * 0.2, tip = [cx + Math.cos(a) * L, cy + Math.sin(a) * L, cz + (r() - 0.5) * 0.6];
    sc.leaf([cx, cy, cz], tip, L * 0.5, (s, q) => { const ch = Math.abs(s - (0.5 - 0.22 * Math.abs(q))) < 0.07 && s > 0.25 ? 0.55 : 0; const vein = Math.abs(q) < 0.06 ? 0.85 : 1; return mul(lerp3(g, hex('#b8d39a'), ch), vein); },
      { prof: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.72)), 0.55) * (s > 0.93 ? 0.6 : 1), cup: 0.12, tr: 0.62, sp: 0.18, sh: 30 });
  }
};
const pearlwort = (sc, r, x, y, z) => {
  const n = 12 + Math.floor(r() * 8);
  for (let k = 0; k < n; k++) { const a = r() * 6.283, L = 1.2 + r() * 0.8; sc.leaf([x, y, z + 0.3], [x + Math.cos(a) * L, y + Math.sin(a) * L, z + 0.3 + r() * 0.8], 0.13, (s) => lerp3(hex('#3f7a22'), hex('#7fb83c'), s), { cup: 0.3, tr: 0.55, sp: 0.15 }); }
  for (let f = 0; f < 1 + Math.floor(r() * 2); f++) {
    const a = r() * 6.283, d = 0.6 + r() * 1.2, fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d, fz = z + 1.8 + r() * 0.8;
    sc.stalk([[x, y, z + 0.4], [fx, fy, fz]], () => 0.05, () => hex('#7a9a48'));
    const a1 = r() * 6.283; for (let k = 0; k < 4; k++) { const b = a1 + k * 1.571; sc.leaf([fx, fy, fz], [fx + Math.cos(b) * 0.55, fy + Math.sin(b) * 0.55, fz + 0.12], 0.26, () => hex('#f4f2ea'), { tr: 0.8, sp: 0.1, cup: 0.25 }); }
    sc.blob([fx, fy, fz + 0.1], 0.18, 0.18, 0.12, [1, 0], () => hex('#c8d070'), { tr: 0.3 });
  }
};
const seedling = (sc, r, x, y, z) => {
  const a = r() * 6.283, h = 1.4 + r() * 1, top = [x + (r() - 0.5) * 0.6, y + (r() - 0.5) * 0.6, z + h];
  sc.stalk([[x, y, z], top], () => 0.07, () => hex('#d6d0a8'), { tr: 0.6 });
  for (const sgn of [-1, 1]) { const b = a + (sgn > 0 ? 0 : Math.PI); sc.leaf(top, [top[0] + Math.cos(b) * 1.5, top[1] + Math.sin(b) * 1.5, top[2] + 0.25], 0.55, (s) => lerp3(hex('#8cc048'), hex('#b0d660'), s), { prof: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.7), cup: 0.2, tr: 0.82, sp: 0.2 }); }
};
const mushroom = (sc, r, x, y, z) => {
  const lean = (r() - 0.5) * 0.6, a = r() * 6.283, h = 2.6 + r() * 1.6, top = [x + Math.cos(a) * lean * h, y + Math.sin(a) * lean * h, z + h], R = 1.0 + r() * 0.5;
  sc.stalk([[x, y, z], [mix(x, top[0], 0.5), mix(y, top[1], 0.5), z + h * 0.5], top], () => 0.12, () => hex('#d8ccb8'), { tr: 0.6 });
  const base = lerp3(hex('#9c8670'), hex('#7a6a5e'), r());
  sc.blob([top[0], top[1], top[2] - 0.1], R, R, R * 0.75, [1, 0], (u, v, up) => { const ang = Math.atan2(v, u), st = 0.85 + 0.15 * Math.cos(ang * 22); return mul(lerp3(base, hex('#4a3a2e'), Math.pow(up, 6)), st); }, { tr: 0.6, sp: 0.25, sh: 30 });
};
const samara = (sc, r, x, y, z) => {
  const a = r() * 6.283, L = 3 + r() * 0.8, tip = [x + Math.cos(a) * L, y + Math.sin(a) * L, z + 0.4];
  sc.leaf([x, y, z + 0.3], tip, 0.75, (s, q) => { const vein = (((s * 11 + q * 2.5) % 1) + 1) % 1 < 0.12 ? 0.72 : 1; return mul(lerp3(hex('#b08a4a'), hex('#d8bc78'), s), vein); }, { prof: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.5)), 0.8) * (0.55 + 0.45 * s), cup: 0.05, tr: 0.75, sp: 0.1 });
  sc.blob([x, y, z + 0.3], 0.55, 0.42, 0.45, [Math.cos(a), Math.sin(a)], () => hex('#8a6a3a'), { sp: 0.2 });
};
const petal = (sc, r, x, y, z) => { const a = r() * 6.283; sc.leaf([x, y, z + 0.2], [x + Math.cos(a) * 1.4, y + Math.sin(a) * 1.4, z + 0.35], 0.6, (s) => lerp3(hex('#f0b8c8'), hex('#fbe4ea'), s), { prof: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 0.5), cup: -0.15, tr: 0.85, sp: 0.1 }); };
const liverwort = (sc, r, x, y, z) => {
  const lobe = (bx, by, a, L, depth) => {
    const tx = bx + Math.cos(a) * L, ty = by + Math.sin(a) * L;
    sc.leaf([bx, by, z + 0.25], [tx, ty, z + 0.4], 0.75, (s, q) => { const rib = Math.abs(q) < 0.12 ? 0.7 : 1, edge = Math.abs(q) > 0.8 ? 1.35 : 1, pore = (((s * 20) | 0) + ((q * 5 + 5) | 0)) % 2 ? 1 : 0.93; return mul(hex('#2c5a22'), rib * edge * pore); },
      { prof: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.45)), 0.4), cup: -0.08, tr: 0.32, sp: 0.45, sh: 40 });
    if (depth < 2) for (const d of [-0.45, 0.45]) lobe(tx - Math.cos(a) * 0.4, ty - Math.sin(a) * 0.4, a + d + (r() - 0.5) * 0.3, L * (0.75 + r() * 0.2), depth + 1);
    else if (r() < 0.5) { sc.blob([mix(bx, tx, 0.55), mix(by, ty, 0.55), z + 0.55], 0.4, 0.4, 0.22, [1, 0], (u, v) => (u * u + v * v < 0.4 ? hex('#1a3412') : hex('#3c6a2a')), { sp: 0.3 }); }
  };
  const a = r() * 6.283; lobe(x, y, a, 2.2 + r() * 0.6, 0); if (r() < 0.6) lobe(x, y, a + 2.6, 1.8, 1);
};
const grass = (sc, r, x, y, z) => {
  for (let k = 0; k < 2 + Math.floor(r() * 3); k++) {
    const a = r() * 6.283, L = 5 + r() * 4, mid = [x + Math.cos(a) * L * 0.45, y + Math.sin(a) * L * 0.45, z + 1.6 + r()], tip = [x + Math.cos(a + (r() - 0.5) * 0.4) * L, y + Math.sin(a + (r() - 0.5) * 0.4) * L, z + 0.6 + r()];
    const g = lerp3(hex('#4c7e24'), hex('#7ea83a'), r());
    sc.leaf([x, y, z], mid, 0.22, () => g, { prof: () => 1, cup: 0.3, tr: 0.6, sp: 0.3, sh: 40 });
    sc.leaf(mid, tip, 0.22, (s) => lerp3(g, hex('#b8c070'), s * 0.6), { prof: (s) => 1 - s * 0.9, cup: 0.3, tr: 0.6, sp: 0.3, sh: 40 });
  }
};
const tuft = (sc, r, x, y, z) => { for (let k = 0; k < 6 + Math.floor(r() * 8); k++) { const px = x + (r() - 0.5) * 3, py = y + (r() - 0.5) * 2.4, axis = norm3([(r() - 0.5) * 0.7, (r() - 0.5) * 0.7, 1]), len = 1.4 + r() * 0.8; shoot(sc, r, [px, py, z - 0.4], axis, len, { scale: 0.9, deadP: 0.1 }); } };
const pebble = (sc, r, x, y, z) => { const a = 0.35 + r() * 0.9, b = a * (0.6 + r() * 0.35), c = mul(pick(r, ['#6e6458', '#8a7a64', '#5a5048', '#9a6a4a', '#7a7468']), 0.8 + r() * 0.3); sc.blob([x, y, z - 0.25], a, b, b * 0.7, [Math.cos(r() * 6.28), Math.sin(r() * 6.28)], (u, v) => mul(c, 0.9 + 0.1 * Math.sin(u * 9 + v * 7)), { sp: 0.12, sh: 20 }); };
const ladybird = (sc, r, x, y, z) => {
  const a = r() * 6.283, ax = [Math.cos(a), Math.sin(a)], spots = [[-0.35, -0.45], [-0.35, 0.45], [0.25, -0.5], [0.25, 0.5], [-0.75, 0]];
  sc.blob([x, y, z + 0.1], 1.05, 0.88, 0.75, ax, (u, v) => (Math.abs(v) < 0.04 || spots.some(([su, sv]) => (u - su) ** 2 + (v - sv) ** 2 < 0.05) ? hex('#141010') : hex('#c01a12')), { sp: 1.4, sh: 120 });
  sc.blob([x + ax[0] * 1.05, y + ax[1] * 1.05, z + 0.1], 0.42, 0.5, 0.4, ax, (u, v) => (Math.abs(v) > 0.45 && u > -0.2 ? hex('#efe8da') : hex('#141010')), { sp: 0.6, sh: 60 });
};
const ant = (sc, r, x, y, z) => {
  const a = r() * 6.283, ax = [Math.cos(a), Math.sin(a)], P = (t) => [x + ax[0] * t, y + ax[1] * t, z + 0.35];
  for (const [t, ra, rb] of [[-0.9, 0.55, 0.42], [0, 0.42, 0.24], [0.75, 0.34, 0.32]]) sc.blob(P(t), ra, rb, rb, ax, () => hex('#20140c'), { sp: 0.9, sh: 80 });
  for (const t of [-0.15, 0.05, 0.25]) for (const sg of [-1, 1]) { const b = a + sg * (1.2 + t), o = P(t); sc.stalk([[o[0], o[1], z + 0.35], [o[0] + Math.cos(b) * 0.7, o[1] + Math.sin(b) * 0.7, z + 0.45], [o[0] + Math.cos(b + sg * 0.5) * 1.2, o[1] + Math.sin(b + sg * 0.5) * 1.2, z]], () => 0.05, () => hex('#20140c')); }
};
const KINDS = { clover, pearlwort, seedling, mushroom, samara, petal, liverwort, grass, tuft, ladybird, ant };

// rich, moist loam: near-black brown crumbs, paler grit, flecks of rotting leaf; a slight wet sheen
function loam(seed) {
  const nS = fbm(seed + 1, 4), nC = vnoise(seed + 5), nC2 = vnoise(seed + 6), nG = vnoise(seed + 7), nF = fbm(seed + 3, 3);
  const h = (x, y) => { const c = nC(x * 1.4, y * 1.4), c2 = nC2(x * 3.1, y * 3.1); return Math.max(0, c) * 0.35 + Math.max(0, c2) * 0.15 + nS(x * 0.2, y * 0.2) * 0.4; };
  const col = (x, y) => {
    const v = nS(x * 0.15, y * 0.15), c = nC(x * 1.4, y * 1.4), g = nG(x * 2.6, y * 2.6), f = nF(x * 0.45, y * 0.45);
    let k = lerp3(hex('#1a110a'), hex('#33241a'), clamp(0.45 + v * 0.6 + c * 0.35));
    if (g > 0.72) k = lerp3(k, hex('#7a6a58'), (g - 0.72) * 2.4);           // grit
    if (f > 0.42) k = lerp3(k, hex('#4a3016'), clamp((f - 0.42) * 3));      // leaf mould
    return k;
  };
  return { h, col };
}
const F = require('./flora');
// a crack strip along an edge (or a rim piece, open on the +q side), centred on the edge's midpoint
// a fallen leaf, dry and curled: oak, beech or birch, in browns and ochres, veins standing out
function deadleaf(sc, r, x, y, z) {
  const ph = r() * 6.283, kind = Math.floor(r() * 3), a = r() * 6.283, L = [9, 7, 5][kind] * (0.8 + r() * 0.4), [tx, ty] = polar(x, y, a, L);
  const base = lerp3([hex('#6a4022'), hex('#7a5230'), hex('#86683a')][kind], hex('#3a2414'), r() * 0.6);
  const prof = kind === 0 ? (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.6) * (0.72 + 0.28 * Math.abs(Math.sin(s * 15.7))) : (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 0.7);
  sc.leaf([x, y, z + 0.3], [tx, ty, z + 0.4 + r()], L * (kind === 2 ? 0.34 : 0.3), (s, q) => { const v = Math.abs(q) < 0.05 ? 0.72 : Math.abs(Math.sin((s * 6 + Math.abs(q) * (kind === 1 ? 3 : 1.6)) * Math.PI)) < 0.09 ? 0.8 : 1, m = Math.sin(s * 17 + q * 5 + ph) * Math.sin(q * 13 - s * 9 + ph * 2), sp = Math.sin(s * 41 + ph) * Math.sin(q * 37 - ph) > 0.8 ? 0.5 : 1; return mul(lerp3(base, mul(base, 0.62), clamp(Math.abs(q) ** 3 * 0.9 + m * 0.3 + 0.1)), v * sp * (0.92 + 0.16 * m)); },
    { prof, cup: 0.6 + r() * 0.6, arch: r() * 1.2, tr: 0.25, sp: 0.05, sh: 10, roll: (r() - 0.5) * 0.6, cut: (s, q) => Math.sin(s * 29 + ph * 3) * Math.sin(q * 19 + ph) > 0.93 || (s > 0.9 && r() < 0.0) });
}
const polar = (x, y, a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];
const { soil, top } = require('./soil');
// a joint between two stones (or a rim piece, open on the +q side), centred on the edge's midpoint. Inner joints hold
// no green at all: crumbly loam, fallen leaves, seeds, twigs, worm casts, grit and the odd small animal, so they never
// compete with the moss walls. The rim can be green: it borders the garden.
function crack(seed, ang, opt = {}) {
  const r = rng(seed), ppu = opt.ppu ?? 8, L = 47 + 12, Wd = opt.rim ? 26 : 20;
  const ex = Math.cos(ang), ey = Math.sin(ang), nx = -ey, ny = ex, bw = Math.abs(ex) * L + Math.abs(nx) * Wd, bh = Math.abs(ey) * L + Math.abs(ny) * Wd;
  const sc = new Scene(bw, bh, ppu, -bw / 2, -bh / 2), HW = 7.4, nF = fbm(seed + 5, 3);
  const local = (x, y) => [x * ex + y * ey, x * nx + y * ny];
  const P = (s, q) => [ex * s + nx * q, ey * s + ny * q];
  const floor = (s, q) => -2.9 + 0.5 * (1 - Math.min(1, opt.rim && q > 0 ? 0 : (q / HW) ** 2)) + nF(s * 0.12, q * 0.12) * 0.5 + (opt.rim && q > 0 ? 1.4 * smooth(0, 12, q) : 0);
  // the stones: they only cast shade
  sc.curOcc = 1; sc.ground((x, y) => { const [s, q] = local(x, y); return (q < -HW || (!opt.rim && q > HW)) && Math.abs(s) < L / 2 ? 0 : null; }, () => [0.5, 0.3, 0.2]); sc.curOcc = 0;
  const region = (x, y) => { const [s, q] = local(x, y); return Math.abs(s) <= L / 2 && q >= -HW - 0.6 && (opt.rim || q <= HW + 0.6) ? floor(s, q) : null; };
  soil(sc, r, seed, region, { wet: 0.12 });
  // soft ends (three strips meet at each corner) and, on the rim, a soft outer side
  for (let j = 0; j < sc.H; j++) for (let i = 0; i < sc.W; i++) { const [s, q] = local(sc.ux(i), sc.uy(j)); sc.am[j * sc.W + i] = (1 - smooth(24.5, 29.5, Math.abs(s))) * (opt.rim ? 1 - smooth(1, 10, q) : 1); }
  const at = (s, q, rad = 1.5) => { const [x, y] = P(s, q); return [x, y, top(sc, x, y, rad) - 0.3]; };
  const S = () => (r() - 0.5) * (L - 12), Q = (w = HW - 2) => (r() - 0.5) * 2 * w + (opt.rim ? 2.5 : 0);
  for (let k = 0; k < 1 + r() * 4; k++) deadleaf(sc, r, ...at(S(), Q()));
  for (let k = 0; k < 1 + r() * 3; k++) F.litter(sc, r, ...at(S(), Q()));
  for (let k = 0; k < r() * 4; k++) pebble(sc, r, ...at(S(), Q()));
  if (r() < 0.4) KINDS.samara(sc, r, ...at(S(), Q()));
  if (r() < 0.15) KINDS.mushroom(sc, r, ...at(S(), Q(HW - 3)));
  if (opt.rim) {        // the rim borders the garden: moss and small plants creep in from outside
    for (let k = 0; k < 3 + r() * 3; k++) F.mossmat(sc, r, ...at(S(), HW - 1 + r() * 8));
    const kinds = opt.kinds || ['clover', 'sorrel', 'speedwell', 'violet', 'clover'];
    for (let k = 0; k < 2 + r() * 3; k++) F[kinds[Math.floor(r() * kinds.length)]](sc, r, ...at(S(), 4 + r() * 7));
  }
  if (opt.critter) { const c = Array.isArray(opt.critter) ? opt.critter : [opt.critter]; for (const k of c) F[k](sc, r, ...at(S() * 0.7, Q(3), 3)); }
  return { sc, bw, bh };
}
// the bed around the path: loam, leaf litter, ground cover; seen past the board's rim (background, low resolution)
function bed(seed, wu, hu, opt = {}) {
  const r = rng(seed), sc = new Scene(wu, hu, opt.ppu ?? 4, -wu / 2, -hu / 2), nS = fbm(seed + 1, 5), nC = fbm(seed + 4, 3);
  const floor = (x, y) => nS(x * 0.05, y * 0.05) * 1.6;
  soil(sc, r, seed, floor, { mf: 0.012, organic: 0.004, casts: 0.0008 });
  const area = wu * hu, rnd = () => [(r() - 0.5) * wu, (r() - 0.5) * hu], at = (x, y) => [x, y, top(sc, x, y, 1.5) - 0.3];
  for (let k = 0; k < area / 900; k++) deadleaf(sc, r, ...at(...rnd()));
  for (let k = 0; k < area / 1400; k++) pebble(sc, r, ...at(...rnd()));
  // ground cover thickens in drifts toward the garden: clover and moss where nC is high
  for (let k = 0; k < area / 40; k++) {
    const [x, y] = rnd(), c = nC(x * 0.02, y * 0.02);
    if (c < 0.12 && r() < 0.95) continue;
    const kind = c > 0.3 ? pick2(r, ['clover', 'clover', 'tuft', 'pearlwort']) : pick2(r, ['tuft', 'clover', 'liverwort', 'seedling']);
    KINDS[kind](sc, r, ...at(x, y));
  }
  return { sc, bw: wu, bh: hu };
}
const pick2 = (r, a) => a[Math.floor(r() * a.length)];
module.exports = { crack, bed, loam, KINDS };
