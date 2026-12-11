// The garden around the path, leaning in from the edges of the tray: ferns (with croziers), hosta, lady's mantle with
// dew, ivy, forget-me-nots, over a floor of wood sorrel and clover. True scale (1 unit ≈ 3 mm), so a hosta leaf is
// ~60 units long. Each clump is baked for one side (its plants rooted beyond that edge, reaching in), lit as shade
// under the tree (shade.js): soft sky, a bright canopy gap upper left, light glowing through the leaves.
// Every leaf is a real curled sheet (Scene.sheet): arching, drooping, twisting, rolled at the margins, and thin, so
// light comes through it and the shadows it throws on the leaves below are green.
'use strict';
const { Scene, rng, clamp, mix, smooth, hex, vnoise } = require('./core');
const F = require('./flora');
require('./shade');   // Scene.lightShade: these are lit as shade, sc.light({ shade: true })
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const H = hex;
const polar = (x, y, a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];
const { skin, damage, cellEdge, hash, desat, drawBlade } = F;
const NA = vnoise(9201), NB = vnoise(9202), NC = vnoise(9203);
const fr = (x) => x - Math.floor(x);
const line = (d, w) => (d >= w ? 0 : 1 - (d / w) * (d / w));
const BROWN = H('#5a4126');
// how far in a plant rooted at (x, y) may reach: o.inw is the inward unit vector, o.maxIn the allowance (no limit
// outside a clump)
const inward = (o, x, y, px, py) => (o.inw ? (px - x) * o.inw[0] + (py - y) * o.inw[1] : 0);
const room = (o) => o.maxIn ?? 1e9;

// A round-ish leaf as a curled sheet in polar form around its stalk: the parameter q runs once round (from the
// sinus at the back, through the tip, back to the sinus) and s from the stalk out to the margin, so Rof(th) is the
// outline exactly (lobes, teeth and all) and the blade can pleat, dome and droop at the edge. zf(rr, th) is the height
// (rr = 0 at the stalk, 1 at the margin); open: the half-angle of the sinus left open at the back.
function polarSheet(sc, cx, cy, back, Rof, zf, col, opt = {}) {
  const open = opt.open ?? 0, e2 = { rr: 0, th: 0, d: 0, r: 0 };
  const th = (q) => back + Math.PI + q * (Math.PI - open);
  return sc.sheet((s, q) => { const t = th(q), R = Rof(t) * s; return [cx + Math.cos(t) * R, cy + Math.sin(t) * R, zf(s, t)]; },
    (s, q, e) => col(s, th(q), e), { ns: opt.ns ?? 14, nq: opt.nq ?? 120, lt: opt.lt, fz: opt.fz, sp: opt.sp, sh: opt.sh, bump: opt.bump,
      uv: (s, q, e) => { const t = th(q), R = Rof(t); e.u = s * R; e.v = t; e.d = (1 - s) * R; e.th = t; e.rr = s; },
      cut: opt.cut });
}

// hosta: a crown of big ovate-cordate leaves on long channelled petioles. Inner leaves stand up (foreshortened from
// above), outer ones arch out and droop, their tips resting on the soil; every blade is ribbed with arcuate veins sunk
// into grooves, waved at the margin, folded a little along the midrib, and tilted its own way. Slugs have been at a few.
const midTip = (form) => { const { f } = F.bladeForm(form); return f(1, 0); };
function hosta(sc, r, x, y, a, o = {}) {
  const kind = o.kind ?? Math.floor(r() * 3);   // 0 blue-green (glaucous), 1 green with a cream margin, 2 mid green
  const base = [[H('#344c44'), H('#3e564a')], [H('#2a4820'), H('#34522a')], [H('#30501e'), H('#3c5e26')]][kind];
  const nL = o.n ?? 6 + Math.floor(r() * 3), leaves = [];
  for (let k = 0; k < nL; k++) leaves.push({ sp: (k + r() * 0.8) / nL * 2 - 1, up: r() * 0.7 });
  leaves.sort((p, q) => p.up - q.up);   // outer, low leaves first; each next one is laid over them
  for (const lf of leaves) {
    const up = lf.up, b = a + lf.sp * (1.35 + r() * 0.25), lr = rng(hash(x, y, b * 100, 11)), age = lr();
    let sc0 = 1;
    const st0 = 16 + (1 - up) * 16 + lr() * 8, L0 = 40 + lr() * 18 + (1 - up) * 6, w0 = 0.5 + lr() * 0.08;
    const pp = 1.25 - 0.2 * lr(), z0f = 0.75 + 0.2 * up;
    const make = (k) => {
      const st = st0 * k, L = L0 * k, ph = pp, zt = st * Math.sin(ph) * z0f, dh = st * Math.cos(ph) * 0.9;
      const bx = x + Math.cos(b) * dh, by = y + Math.sin(b) * dh;
      return { st, L, zt, bx, by, form: { base: [bx, by, zt], yaw: b + (lr() - 0.5) * 0.25, L, w: L * w0 } };
    };
    const tilt = { pitch: 0.15 + 0.5 * up + (lr() - 0.5) * 0.2, droop: -0.45 - 0.5 * (1 - up) - lr() * 0.3, tipCurl: -0.1 - lr() * 0.2, tipAt: 0.75, floor: 0.6,
      bend: (lr() - 0.5) * 0.5, twist: (lr() - 0.5) * 0.8, roll0: (lr() - 0.5) * 0.35, fold: 0.18 + lr() * 0.16, cup: 0.02 + lr() * 0.06, curl: -0.1 + lr() * 0.25, curlW: 0.15,
      wave: [0.3 + lr() * 0.6, 12 + lr() * 8], seed: lr() * 9 };
    let m = make(1);
    for (let it = 0; it < 4; it++) { const tp = midTip({ ...m.form, ...tilt, prof: (s) => 1 }), inw = inward(o, x, y, tp[0], tp[1]) + 4 + m.form.w * 0.5 * Math.abs(Math.sin(b - (o.inA ?? b))); if (inw <= room(o)) break; sc0 *= Math.max(0.6, room(o) / inw); m = make(sc0); }
    const L = m.L, w = m.form.w;
    // ovate-cordate: the basal lobes curve back round the petiole, broadest a third of the way up, drawn out to a tip
    const sw = 0.32 + lr() * 0.1, prof = (s) => (s < sw ? 0.45 + 0.55 * Math.sin(1.5708 * s / sw) : Math.pow(Math.cos(1.5708 * (s - sw) / (1 - sw)), 0.85)) * (1 - 0.28 * smooth(0.78, 1, s));
    const g = lerp3(base[0], base[1], lr()), mg = kind === 1 ? 0.06 + lr() * 0.06 : 0;
    sc.stalk([[x, y, 0], [mix(x, m.bx, 0.45), mix(y, m.by, 0.45), m.zt * 0.75], [m.bx, m.by, m.zt]], (s) => 1.25 - 0.35 * s, (s) => lerp3(H('#6a7650'), kind === 0 ? H('#56685a') : H('#4e6a34'), s), { tr: 0.4, sp: 0.08, sh: 14 });
    const sk = skin(lr, {
      c: g, var: 0.08, ms: L * 0.22, var2: 0.04, pale: kind === 0 ? H('#5a6e68') : desat(lerp3(g, H('#a8b878'), 0.45), 0.8),
      mid: [0.035 * w, 0.3, 0.2], lat: { kind: 'arc', n: 6 + Math.floor(lr() * 3), c: 0.12, p: 0.85, cos: 6, tone: 0.04, groove: 0.1 },
      pucker: [0.05, 3], micro: [0.006, 0.3], sp: kind === 0 ? 0.04 : 0.22, sh: kind === 0 ? 6 : 26, wax: kind === 0 ? 0.25 : 0.7, waxS: 3, tr: 0.32, trv: 0.3, rag: 0.08, step: 0.28,
      marks: damage(lr, L, w, prof, { holeP: 0.3, holeN: 3, holeR: 0.04, biteP: 0.35, biteR: 0.18, spotP: 0.15 + age * 0.3, spotR: 0.02, spotN: 3, burnP: 0.1 + age * 0.3, burn: 0.08, yellowP: age > 0.85 ? 0.5 : 0, dirtP: 0.25 }),
      tint: (c, s, q, e) => {
        let cc = mul(c, 0.86 + 0.2 * smooth(0, 0.5, s) - 0.08 * smooth(0.3, 0, e.d / w));   // paler toward the tip, darker at the base
        if (kind === 1) { const mm = mg * w * (1 + 0.75 * NA(e.u * 0.15, e.v > 0 ? 3 : 9) + 0.3 * NB(e.u * 0.6, e.v > 0 ? 5 : 2)) + Math.max(0, NB(e.u * 0.4, e.v * 0.1)) * w * 0.08; if (e.d < mm) cc = lerp3(cc, lerp3(H('#9c9c5c'), H('#8a9a58'), clamp(0.5 + NA(e.u * 0.5, e.v * 0.5))), clamp((mm - e.d) / 1.1) * 0.95); else if (e.d < mm + 1.2) cc = lerp3(cc, H('#5a7a3a'), 0.35 * (1 - (e.d - mm) / 1.2)); }
        if (kind === 0) cc = lerp3(cc, H('#5a6c68'), 0.08 + 0.06 * NB(e.u * 0.3, e.v * 0.3));   // bloom
        return cc;
      },
    }, L, w);
    drawBlade(sc, { ...m.form, prof, ...tilt }, sk, { lt: kind === 1 ? 0.4 : 0.32, trRef: 0.32, nq: 30, edge: [0.5, 0.82], over: 4,
      under: (c) => { const l = (c[0] + c[1] + c[2]) / 3; return [mix(c[0], l, 0.4) * 1.35 + 0.01, mix(c[1], l, 0.4) * 1.35 + 0.012, mix(c[2], l, 0.4) * 1.35 + 0.014]; } });
    if (r() < 0.25) F.dew(sc, r, m.bx + Math.cos(b) * L * (0.3 + r() * 0.2), m.by + Math.sin(b) * L * (0.3 + r() * 0.2), 0.7 + r() * 0.8);
  }
}

// fern (male fern / lady fern): a crown of arching fronds. Each frond's stipe rises steeply, scaly and brown at the
// base, and the rachis arches over and down toward its tip, swinging a little sideways and rolling so one side of the
// blade faces up more than the other. Pinnae, alternate, longest a third of the way up and shrinking to a pinnatifid
// tip, slant toward the tip and curve forward; each is cut almost to its midrib into oblong, round-ended pinnules that
// tilt alternately (so every pinnule catches the light its own way), and droops along its length. Young fronds are
// paler and yellower; the oldest have browning, nibbled pinnae. Some pinnae are missing or broken.
function fernFrond(sc, r, x, y, b, L, o, fo) {
  const fd = rng(hash(x, y, b * 1000, 21)), st = L * (0.22 + fd() * 0.08), Lt = st + L, M = 80, ds = Lt / M;
  const p0 = fo.p0, D = fo.droop, bend = fo.bend, roll0 = fo.roll0, twist = fo.twist;
  const P = [], T = [], S = [], U = [];
  let px = x, py = y, pz = 0.5;
  for (let m = 0; m <= M; m++) {
    const t = m / M, ph = Math.max(pz < 1 ? -0.05 : -1.5, p0 - D * Math.pow(t, 1.25)), ps = b + bend * t + 0.06 * NA(t * 3 + fo.seed, 1), ro = roll0 + twist * t;
    const Tt = [Math.cos(ph) * Math.cos(ps), Math.cos(ph) * Math.sin(ps), Math.sin(ph)], S0 = [-Math.sin(ps), Math.cos(ps), 0];
    const U0 = [Tt[1] * S0[2] - Tt[2] * S0[1], Tt[2] * S0[0] - Tt[0] * S0[2], Tt[0] * S0[1] - Tt[1] * S0[0]], cr = Math.cos(ro), sr = Math.sin(ro);
    P.push([px, py, pz]); T.push(Tt); S.push([S0[0] * cr + U0[0] * sr, S0[1] * cr + U0[1] * sr, S0[2] * cr + U0[2] * sr]); U.push([U0[0] * cr - S0[0] * sr, U0[1] * cr - S0[1] * sr, U0[2] * cr - S0[2] * sr]);
    px += Tt[0] * ds; py += Tt[1] * ds; pz = Math.max(0.4, pz + Tt[2] * ds);
  }
  return { P, T, S, U, st, Lt, M, fd };
}
function fern(sc, r, x, y, a, o = {}) {
  const nF = o.n ?? 6 + Math.floor(r() * 3), gP = lerp3(H('#3a5a36'), H('#466a40'), r()), Lb = o.L ?? 95 + r() * 25;
  const fronds = [];
  for (let k = 0; k < nF; k++) {
    const sp = nF > 1 ? (k / (nF - 1)) * 2 - 1 : 0, b = a + sp * (1.0 + r() * 0.35) + (r() - 0.5) * 0.3;
    const up = r();   // inner fronds stand up (shorter from above), outer ones lie out further
    fronds.push({ b, L: Lb * (0.65 + r() * 0.45) * (1 - 0.2 * Math.abs(sp)), age: r(), ox: (r() - 0.5) * 6, oy: (r() - 0.5) * 6, fo: { p0: 0.9 + up * 0.45, droop: 1.7 + r() * 0.8 + up * 0.4, bend: (r() - 0.5) * 0.7, roll0: (r() - 0.5) * 1.1, twist: (r() - 0.5) * 1.4, seed: r() * 50, np: 13 + Math.floor(r() * 8), pa: 1.22 + r() * 0.28 } });
  }
  for (const fr0 of fronds) {
    let L = fr0.L, path;
    for (let it = 0; it < 5; it++) { path = fernFrond(sc, r, x + fr0.ox, y + fr0.oy, fr0.b, L, o, fr0.fo); let mx = 0; for (const p of path.P) mx = Math.max(mx, inward(o, x, y, p[0], p[1])); const lim = room(o) - 3; if (mx <= lim) break; L *= Math.max(0.55, lim / mx); }
    drawFrond(sc, x + fr0.ox, y + fr0.oy, L, path, gP, fr0.age, o, fr0.fo);
  }
  // croziers: young fronds still coiled, pale, furred with brown scales, the first pinnae just loosening below the coil
  const nC = o.croziers ?? (r() < 0.6 ? 1 + Math.floor(r() * 1.6) : 0);
  for (let k = 0; k < nC; k++) {
    const b = a + (r() - 0.5) * 1.6, h0 = 12 + r() * 12, lean = 6 + r() * 14, cr = rng(hash(x, y, k, 23));
    const [sx, sy] = polar(x, y, r() * 6.283, r() * 5), [tx, ty] = polar(sx, sy, b, lean), R0 = 2.0 + cr() * 0.8, tl = 0.6 + cr() * 0.5;   // tl: the coil plane's tilt from upright
    if (o.inw && inward(o, x, y, tx, ty) + R0 * 2 > room(o)) continue;
    const st = []; for (let m = 0; m <= 16; m++) { const t = m / 16; st.push([mix(sx, tx, t * t), mix(sy, ty, t * t), h0 * Math.sin(1.5708 * t)]); }
    const D = [Math.cos(b), Math.sin(b), 0], V = [-Math.sin(b) * Math.sin(tl) * (cr() < 0.5 ? 1 : -1), Math.cos(b) * Math.sin(tl) * 0, Math.cos(tl)];
    const Vn = Math.hypot(...V), U = V.map((v) => v / Vn), C0 = [tx + D[0] * R0 * 0.2, ty + D[1] * R0 * 0.2, h0 - R0 * 0.1], coil = [];
    for (let m = 0; m <= 60; m++) { const t = m / 60, rr = R0 * (1 - 0.82 * t), th = -1.5708 + t * 3.8 * Math.PI; coil.push([C0[0] + rr * (Math.cos(th) * D[0] + Math.sin(th) * U[0]), C0[1] + rr * (Math.cos(th) * D[1] + Math.sin(th) * U[1]), C0[2] + rr * (Math.cos(th) * D[2] + Math.sin(th) * U[2])]); }
    const scaly = (s) => lerp3(H('#5e7432'), H('#6a5834'), clamp(0.35 + 0.35 * NA(s * 25 + k * 7, 5)));
    sc.stalk(st, (s) => 0.75 - 0.15 * s, (s) => lerp3(H('#5a4a2c'), scaly(s), smooth(0, 0.4, s)), { tr: 0.45, sp: 0.05, sh: 10 });
    sc.stalk(coil, (s) => 1.25 * (1 - 0.5 * s), (s) => lerp3(H('#6a8436'), scaly(s), 0.5), { tr: 0.6, sp: 0.03, sh: 6 });
    for (let m = 2; m < 16; m++) for (const sg of [-1, 1]) {   // pinnae unrolling off the lower coil
      const p = coil[m * 2], q = coil[m * 2 + 2], dd = Math.atan2(q[1] - p[1], q[0] - p[0]) + sg * 1.4, pr = rng(hash(p[0], p[1], sg, 24));
      const sk = skin(pr, { c: H('#6a8a34'), var: 0.08, ms: 1.5, pale: H('#a8c070'), mid: [0.12, 0.25, 0.03], micro: [0.006, 0.12], hair: 0.2, hairS: 0.15, sp: 0.04, sh: 10, tr: 0.8, step: 0.08 }, 3, 0.7);
      drawBlade(sc, { base: [p[0], p[1], p[2] + 0.3], yaw: dd, L: (1.4 + pr() * 1.0) * (1.3 - m / 16), w: 0.6, prof: (s) => Math.sin(Math.PI * Math.pow(s, 0.7)), seed: pr() * 9, pitch: 0.1, droop: -1.2, tipCurl: -0.8, fold: 0.9, cup: 0.3 }, sk, { lt: 0.9, trRef: 0.8, fz: 0.4 });
    }
  }
}
function drawFrond(sc, x, y, L, path, gP, age, o, fo = {}) {
  const { P, T, S, U, st, Lt, M, fd } = path, young = age < 0.2, old = age > 0.8;
  const at = (t) => { const fm = Math.min(M - 1e-6, t * M), i = Math.floor(fm), u = fm - i, l = (A) => [mix(A[i][0], A[i + 1][0], u), mix(A[i][1], A[i + 1][1], u), mix(A[i][2], A[i + 1][2], u)]; return [l(P), l(T), l(S), l(U)]; };
  const tb = st / Lt, hue = fd(), g = mul(lerp3(lerp3(gP, hue < 0.5 ? H('#4a6a28') : H('#36583e'), Math.abs(hue - 0.5) * 1.2), young ? H('#628236') : old ? H('#3a5230') : gP, young || old ? 0.6 : 0), 0.9 + fd() * 0.2);
  // the stipe and rachis: brown and scaly at the base, green above
  sc.stalk(P.map((p) => p), (s) => 0.6 - 0.42 * s, (s) => lerp3(lerp3(H('#4a3a28'), H('#5a4c30'), NA(s * 40, 3) * 0.5 + 0.5), lerp3(g, H('#6a7a4c'), 0.35), smooth(0.1, 0.32, s)), { tr: 0.4, sp: 0.06, sh: 14 });
  const Lp = L * (0.25 + fd() * 0.07), Np = fo.np ?? Math.round(15 + fd() * 5), pa0 = fo.pa ?? 1.38;
  for (const sg of [-1, 1]) for (let k = 0; k < Np; k++) {
    const sb = Math.pow(Math.max(0.01, (k + 0.15 + (sg > 0 ? 0.5 : 0) + 0.3 * (fd() - 0.5)) / Np), 0.9); if (sb > 0.985) continue;
    const pr = rng(hash(x, y, k * 2 + (sg > 0 ? 1 : 0), Lt * 10 | 0)), t = tb + (1 - tb) * sb;
    if (pr() < 0.03 + (old ? 0.06 : 0)) continue;   // a lost pinna
    const env = sb < 0.2 ? 0.78 + 0.22 * Math.sin(1.5708 * sb / 0.2) : Math.pow((1 - sb) / 0.8, 0.8);
    const pl = Math.max(1.4, Lp * env * (0.86 + pr() * 0.24)), [Pp, Tt, Ss] = at(t);
    const al = (pa0 - 0.6 * sb) + (pr() - 0.5) * 0.14, ca = Math.cos(al), sa = Math.sin(al);
    const Dv = [Tt[0] * ca + Ss[0] * sa * sg, Tt[1] * ca + Ss[1] * sa * sg, Tt[2] * ca + Ss[2] * sa * sg];
    const yaw = Math.atan2(Dv[1], Dv[0]), pitch = Math.asin(clamp(Dv[2], -1, 1));
    // roll the pinna into the blade's plane: its own side vector should lie in the plane of T and S
    const S0 = [-Math.sin(yaw), Math.cos(yaw), 0], U0 = [Dv[1] * S0[2] - Dv[2] * S0[1], Dv[2] * S0[0] - Dv[0] * S0[2], Dv[0] * S0[1] - Dv[1] * S0[0]];
    const Sd = [-Tt[0] * sa + Ss[0] * ca * sg, -Tt[1] * sa + Ss[1] * ca * sg, -Tt[2] * sa + Ss[2] * ca * sg];
    const roll = Math.atan2(Sd[0] * U0[0] + Sd[1] * U0[1] + Sd[2] * U0[2], Sd[0] * S0[0] + Sd[1] * S0[1] + Sd[2] * S0[2]);
    const ty = Math.atan2(Tt[1], Tt[0]), dyaw = Math.atan2(Math.sin(ty - yaw), Math.cos(ty - yaw));   // curve toward the frond's tip
    // pinnules: oblong, slanted toward the pinna's tip, toothed at the end, cut nearly to the costa at the pinna's base
    const w = Math.max(0.8, pl * 0.18 + 0.4), lob = clamp(w * (0.4 + pr() * 0.08), 0.75, 1.9), ph0 = pr(), sl = 0.3 * w / lob, simple = pl < 4.5;
    const q0 = simple ? 0.75 : 0.08 + 0.3 * sb;
    const prof = (s) => (1 - 0.85 * Math.pow(s, 2.2)) * Math.min(1, 0.6 + s * 7);
    const pin = (s, q, u) => { const aq = Math.abs(q); return u / lob - sl * aq + ph0 + (q < 0 ? 0.45 : 0) + 0.1 * NA(u * 0.6, k * 3 + sg + (q > 0 ? 7 : 0)); };
    const hn = (n, j) => fr(Math.sin(n * 12.9898 + k * 78.233 + sg * 3.1 + j * 37.7) * 43758.5);   // per pinnule
    const pc = lerp3(mul(g, 0.84 + pr() * 0.26 - (sb < 0.15 ? 0.06 : 0)), H('#5a7c44'), (sb > 0.72 ? 0.22 : 0) + pr() * 0.12);
    const sk = skin(pr, {
      c: young ? lerp3(pc, H('#6a8a3c'), 0.35) : pc, var: 0.07, ms: 2.5, var2: 0.05, pale: desat(lerp3(pc, H('#a8bc80'), 0.55), 0.8),
      mid: [0.1, 0.22, 0.05], micro: [0.006, 0.15], sp: 0.05, sh: 12, wax: 0.4, waxS: 1.0, tr: 0.62, trv: 0.3, step: 0.08,
      marks: damage(pr, pl, w, prof, { holeP: 0.02, biteP: old ? 0.12 : 0.03, biteR: 0.7, spotP: 0.04, burnP: (old ? 0.3 : 0.03) + (sb > 0.9 ? 0.1 : 0), burn: 0.5, yellowP: old && sb < 0.3 ? 0.4 : 0.02, dirtP: 0 }),
      tint: (c, s, q, e) => {   // each pinnule's own midvein, and a slightly different tone per pinnule
        if (simple) return c; const ph = pin(s, q, e.u), n = Math.floor(ph), tt = ph - n, aq = Math.abs(q);
        const v = aq > q0 * 0.8 ? line(Math.abs(tt - 0.5) * lob, 0.07) * smooth(1, 0.7, aq) : 0;
        return lerp3(mul(c, 0.9 + 0.2 * hn(n, 6)), H('#9ab27a'), v * 0.3);
      },
    }, pl, w);
    const broken = pr() < 0.03 ? 0.5 + pr() * 0.3 : 1;
    const cut = (s, q, e) => {
      if (s > broken) return true;
      const aq = Math.abs(q); if (aq < q0 || simple) return simple && aq > 0.92 - 0.1 * Math.pow(fr(e.u / (lob * 0.8) + ph0), 2);
      const ph = pin(s, q, e.u), n = Math.floor(ph) + (q < 0 ? 0.5 : 0), tt = ph - Math.floor(ph), lk = 0.8 + 0.2 * hn(n, 1), a = (aq - q0) / (1 - q0) / lk;
      if (a > 1) return true;
      const hw = 0.43 * (1 - 0.25 * a) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, a - 0.6) / 0.4, 2)), 0.6) - 0.06 * Math.pow(fr(a * 5 + hn(n, 2)), 1.5) * smooth(0.2, 0.5, a);
      return Math.abs(tt - 0.5 + 0.04 * (hn(n, 3) - 0.5)) > hw;
    };
    const tiltA = (0.18 + pr() * 0.12) * w, sk2 = pr() * 6.283;
    drawBlade(sc, { base: [Pp[0] + Dv[0] * 0.3, Pp[1] + Dv[1] * 0.3, Pp[2] + 0.15], yaw, L: pl, w, prof, seed: pr() * 9, pitch, droop: -0.25 - pr() * 0.8, tipCurl: -0.3 * pr(),
      bend: Math.sign(dyaw) * (0.1 + pr() * 0.25), twist: (pr() - 0.5) * 0.8, roll0: roll + (pr() - 0.5) * 0.5, fold: 0.06 + pr() * 0.16, cup: 0.12, curl: -0.2, curlW: 0.3, crinkle: [0.04, 2.5],
      lift: simple ? null : (s, q, u, v) => { const ph = pin(s, q, u), n = Math.floor(ph); return tiltA * (0.3 + 1.3 * hn(n, 4)) * Math.sin(6.283 * ph + sk2) * Math.max(0, Math.abs(q) - q0) - 0.25 * w * hn(n, 5) * Math.pow(Math.max(0, Math.abs(q) - q0), 2); } },
      sk, { lt: young ? 0.85 : 0.66, trRef: 0.62, cut, ns: clamp(Math.round(pl / lob * 5), 12, 140), nq: 14, edge: [0.12, 0.88] });
  }
}
// lady's mantle: round, softly hairy leaves, scalloped into nine toothed lobes and pleated along their veins like a
// half-opened fan, cupped so the margin lifts and then droops at the teeth; grey-green and velvety, so water sits on it
// in beads: a pearl in the centre, beads on the teeth and scattered over the blade; the hairs catch the sun
function mantle(sc, r, x, y, a, o = {}) {
  for (let k = 0; k < (o.n ?? 5 + Math.floor(r() * 4)); k++) {
    let dist = 8 + r() * 40; const ang = a + (r() - 0.5) * 1.6, cz = 10 + r() * 10; let R = 13 + r() * 5;
    const lim = room(o) - Math.max(0, Math.cos(ang - (o.inA ?? ang))) * dist; if (lim < R + 2) { R = Math.max(8, lim - 2); if (lim < 10) dist *= 0.6; }
    const [cx, cy] = polar(x, y, ang, dist), NL = 9, rot = r() * 6.283;
    const gv = r(), tilt = [(r() - 0.5) * 0.35, (r() - 0.5) * 0.35], lr = rng(hash(cx, cy, cz, 31)), o1 = lr() * 100, seed = (lr() * 1e9) | 0, age = lr();
    const g = lerp3(H('#2e4a30'), H('#3a5638'), gv), fold = 0.45 + lr() * 0.35;
    const back = Math.atan2(y - cy, x - cx);   // toward the stalk: the open sinus
    sc.stalk([[x, y, 0], [mix(x, cx, 0.5), mix(y, cy, 0.5), cz * 0.9], [cx, cy, cz - 1]], () => 0.5, () => H('#8a9a66'), { tr: 0.5, sp: 0.04, sh: 8 });
    // the outline (lobes, sinuses) shapes the sheet; the fine teeth are cut out of its margin, so the surface stays smooth
    const Rof = (th) => R * (0.9 + 0.1 * Math.pow(Math.abs(Math.cos(NL * (th - rot) / 2)), 0.6));
    const tooth = (th) => { const tp = fr((th - rot) * NL * 7 / 6.283 + 0.15 * NA(th * 3, o1)); return 0.55 * (tp < 0.75 ? tp / 0.75 : (1 - tp) / 0.25) + 0.12; };   // depth in units
    const zf = (rr, th) => cz + 3.0 * Math.pow(rr, 1.3) - 2.6 * Math.pow(smooth(0.7, 1, rr), 1.4) * (0.7 + 0.6 * NA(th * 1.7, o1 + 2))
      - fold * rr * (0.5 + 0.5 * Math.cos(2 * NL * (th - rot) / 2)) * (0.6 + 0.4 * NA(th * 2.5, o1 + 5))   // a valley down each main vein
      + (tilt[0] * Math.cos(th) + tilt[1] * Math.sin(th)) * rr * R + 0.15 * NB(rr * R * 0.4 + o1, th * 3);
    polarSheet(sc, cx, cy, back, Rof, zf, (rr, th, e) => {
      const lx = Math.cos(th) * rr * Rof(th), ly = Math.sin(th) * rr * Rof(th), d = e.d;
      const vph = NL * (th - rot) / 2 + 1.5708, vein = line(Math.abs(Math.sin(vph)) * rr * R, 0.2 + 0.1 * (1 - rr)) * smooth(0.05, 0.2, rr);   // main veins, one to each lobe
      const net = line(cellEdge(lx / 0.9 + o1, ly / 0.9, seed) * 0.9, 0.08) * 0.6;
      let c = mul(g, (0.86 + 0.14 * Math.min(1, rr * 1.6)) * (1 + 0.06 * NA(lx * 0.25 + o1, ly * 0.25) + 0.03 * NB(lx * 0.9, ly * 0.9 + o1)));
      c = lerp3(c, desat(H('#94a87e'), 0.7), vein * 0.35 + net * 0.1);
      if (e.back) c = lerp3(c, H('#8a9a80'), 0.5);
      if (d < tooth(th) + 0.35) c = lerp3(c, H('#9aa68a'), 0.25);   // a silvery rim of hairs
      if (age > 0.7 && d < 1.4 + 1.2 * NA(th * 4, o1) && NA(th * 2.2, o1 + 3) > 0.15) c = lerp3(c, lerp3(H('#8a7a44'), BROWN, 0.5 + 0.5 * NB(th * 9, rr * 6)), 0.6 * (age - 0.7) / 0.3);
      return c;
    }, { open: 0.07, lt: (s) => 0.32 + 0.25 * smooth(0.8, 1, s), fz: 0.25, sp: 0.03, sh: 5, nq: 160, ns: 16, cut: (s, q, e) => e.d < tooth(e.th),
      bump: (s, q, e) => {   // each areole between the sunken veinlets bulges a little
        const ar = (x, y) => Math.min(1, cellEdge(x / 0.9 + o1, y / 0.9, seed) * 0.9 / 0.3), rr = e.u, ct = Math.cos(e.th), st = Math.sin(e.th), lx = ct * rr, ly = st * rr, h0 = ar(lx, ly), k = 0.035 * smooth(0.1, 0.4, s);
        return [(ar(lx - st * 0.15, ly + ct * 0.15) - h0) / 0.15 * k, (ar(lx + ct * 0.15, ly + st * 0.15) - h0) / 0.15 * k];
      } });
    // dew: beads on the teeth, a scatter of small ones over the blade (the hairs hold them up) and a pearl in the middle
    for (let m = 0; m < NL * 7; m++) if (r() < 0.3) { const th = rot + (m + 0.75) * 6.283 / (NL * 7), d = Rof(th) - 0.5; F.dew(sc, r, cx + Math.cos(th) * d, cy + Math.sin(th) * d, 0.3 + r() * 0.2); }
    for (let m = 0, nb = 10 + Math.floor(lr() * 25); m < nb; m++) { const th = lr() * 6.283, d = Math.sqrt(lr()) * R * 0.85; F.dew(sc, lr, cx + Math.cos(th) * d, cy + Math.sin(th) * d, 0.2 + lr() * lr() * 0.6); }
    if (r() < 0.7) F.dew(sc, r, cx + (r() - 0.5) * 2, cy + (r() - 0.5) * 2, 1.2 + r() * 1.2);
  }
}
// ivy: a runner on the ground with dark, leathery, three-to-five-lobed leaves held up on their stalks and tilted each
// its own way; pale veins sunk into a surface that undulates, lobe tips bowing down, so the satin gloss breaks into
// patches instead of one smooth sheen
function ivy(sc, r, x, y, a, o = {}) {
  const n = o.runners ?? 3 + Math.floor(r() * 2);
  for (let k = 0; k < n; k++) { const [sx, sy] = polar(x, y, r() * 6.283, r() * 8); ivyRunner(sc, r, sx, sy, a + (r() - 0.5) * 1.8, { ...o, len: (o.len ?? 110) * (0.6 + r() * 0.6) }); }
}
function ivyRunner(sc, r, x, y, a, o = {}) {
  let px = x, py = y, b = a; const L = o.len ?? 120 + r() * 80, step = 6.5;
  for (let k = 0; k < L / step; k++) {
    b += (r() - 0.5) * 0.4;
    if (o.inw && inward(o, x, y, px, py) > room(o) - 22) { const along = Math.atan2(o.inw[0], -o.inw[1]), al2 = along + Math.PI, d1 = Math.abs(Math.atan2(Math.sin(b - along), Math.cos(b - along))), d2 = Math.abs(Math.atan2(Math.sin(b - al2), Math.cos(b - al2))); b = mix(b, d1 < d2 ? along : al2, 0.5); }   // near the limit, turn along the edge
    const [nx, ny] = polar(px, py, b, step);
    sc.stalk([[px, py, 1.4], [nx, ny, 1.4]], () => 0.4, (s) => lerp3(H('#4a3c26'), H('#3e3e24'), s), { sp: 0.08 });
    if (k > 0) {
      const la = b + (k % 2 ? 1 : -1) * (0.9 + r() * 0.5), [lx, ly] = polar(nx, ny, la, 5), z = 3 + r() * 4, sz = 0.8 + r() * 0.5, gv = r();
      if (o.inw && inward(o, x, y, lx, ly) + 11 * sz > room(o)) { px = nx; py = ny; continue; }
      const lr = rng(hash(lx, ly, z, 41)), o1 = lr() * 100, seed = (lr() * 1e9) | 0, age = lr(), young = sz < 0.95 && lr() < 0.6;
      const g = young ? lerp3(H('#3e6230'), H('#4a6a34'), gv) : lerp3(H('#1e3a1e'), H('#2a4624'), gv);
      sc.stalk([[nx, ny, 1.4], [mix(nx, lx, 0.5), mix(ny, ly, 0.5), z * 0.8 + 0.6], [lx, ly, z]], () => 0.3, () => (lr() < 0.4 ? H('#5a3a2e') : H('#5a6a30')), { sp: 0.1 });
      const lobes = [[0, 11], [0.95, 7.5], [-0.95, 7.5], [1.9, 4], [-1.9, 4]].map(([da, ll]) => [la + da + (lr() - 0.5) * 0.15, ll * sz * (0.9 + lr() * 0.2)]);
      const Rof = (th) => { let m = 0.5 * lobes[0][1]; for (const [ld, ll] of lobes) { let dd = th - ld; dd = Math.abs(Math.atan2(Math.sin(dd), Math.cos(dd))); const f = 1 - dd / 0.75; if (f > 0) m = Math.max(m, ll * Math.pow(f, 0.9)); } return m; };
      const veinA = (th) => { let best = 9; for (const [ld] of lobes) { let dd = th - ld; dd = Math.abs(Math.atan2(Math.sin(dd), Math.cos(dd))); best = Math.min(best, dd); } return best; };
      const dome = 0.5 + lr() * 0.6, und = 0.3 + lr() * 0.2, tx = (lr() - 0.5) * 0.9, ty = (lr() - 0.5) * 0.9, R0 = 11 * sz;
      const zf = (rr, th) => { const rad = rr * Rof(th); return z + 0.7 * rr * R0 * 0.08 - dome * Math.pow(rr, 2) * 0.9 - 0.6 * smooth(0.7, 1, rr) * (1 - smooth(0, 0.3, veinA(th))) * sz
        + und * NA(Math.cos(th) * rad * 0.25 + o1, Math.sin(th) * rad * 0.25) + (tx * Math.cos(th) + ty * Math.sin(th)) * rad - 0.12 * line(veinA(th) * rad, 0.3); };
      const holes = lr() < 0.2 + age * 0.3 ? [[lr() * 6.283, 0.3 + lr() * 0.5, 0.35 + lr() * 0.5]] : [];
      polarSheet(sc, lx, ly, la + Math.PI, Rof, zf, (rr, th, e) => {
        const dist = rr * Rof(th), ex = Math.cos(th) * dist, ey = Math.sin(th) * dist, vd = veinA(th) * dist, d = e.d;
        let c = mul(g, 1 + 0.08 * NA(ex * 0.5 + o1, ey * 0.5) + 0.04 * NB(ex * 1.6, ey * 1.6 + o1));
        const v1 = line(vd, 0.16 * (1.3 - rr)) * smooth(1, 0.3, rr), net = line(cellEdge(ex / 1.1 + o1, ey / 1.1, seed) * 1.1, 0.09);
        c = lerp3(c, young ? H('#a0b088') : H('#6e7e5e'), v1 * (young ? 0.5 : 0.35) + net * (young ? 0.2 : 0.1));
        if (e.back) c = lerp3(c, H('#7a8a5a'), 0.55);
        if (age > 0.75) { const yy = (age - 0.75) * 4 * smooth(2.5, 0, d + 1.5 * NA(ex * 0.4, ey * 0.4 + o1)); c = lerp3(c, H('#6a6a2a'), clamp(yy) * 0.6); }
        if (age > 0.88 && NA(ex * 0.9 + o1, ey * 0.9) > 0.6) c = lerp3(c, mul(BROWN, 0.8), 0.5);
        return c;
      }, { open: 0.05, lt: (s) => (young ? 0.4 : 0.22) + 0.15 * smooth(0.85, 1, s), sp: (s, q, e) => (e.back ? 0.05 : 0.4 * Math.pow(0.5 + 0.5 * NB(Math.cos(e.th) * s * 3 + o1, Math.sin(e.th) * s * 3), 1.5)), sh: 55, nq: 110, ns: 12,
        cut: (s, q, e) => holes.some(([ht, hd, hr]) => { const hx = Math.cos(ht) * hd * 8 * sz, hy = Math.sin(ht) * hd * 8 * sz, dd = e.u; return Math.hypot(Math.cos(e.th) * dd - hx, Math.sin(e.th) * dd - hy) < hr * (1 + 0.3 * Math.sin(e.th * 5)); }) });
    }
    px = nx; py = ny;
  }
}
// forget-me-not: a rosette of soft, hairy, spoon-shaped leaves bowing out from the crown, and arching flower stems
// with a few small leaves and, at the tip, an uncurling spray of sky-blue flowers with yellow eyes (pink in bud)
function forget(sc, r, x, y, a, o = {}) {
  const leafy = (bx, by, bz, yaw, L, w, pitch, droop, lr, young) => {
    const prof = (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.7) * (0.55 + 0.45 * s) / 0.85;
    const sk = skin(lr, { c: mul(young ? H('#4a6c34') : H('#3a5a2c'), 0.88 + lr() * 0.24), var: 0.08, ms: 2.5, pale: H('#7e9a66'), mid: [0.18, 0.22, 0.05], lat: { kind: 'pin', sp: 1.6, ang: 0.9, curl: 0.6, w: 0.08, tone: 0.05, groove: 0.03 },
      micro: [0.01, 0.15], hair: 0.15, hairS: 0.2, sp: 0.03, sh: 6, tr: 0.5, step: 0.1, marks: damage(lr, L, w, prof, { holeP: 0.2, biteP: 0.2, spotP: 0.15, burnP: 0.25, yellowP: 0.15, dirtP: 0.2 }) }, L, w);
    drawBlade(sc, { base: [bx, by, bz], yaw, L, w, prof, seed: lr() * 9, pitch, droop, tipCurl: -0.2, fold: 0.25 + lr() * 0.2, cup: 0.15, curl: -0.25, twist: (lr() - 0.5) * 0.7, wave: [0.15, 3] }, sk, { lt: young ? 0.6 : 0.48, fz: 0.55 });
  };
  const nL = 6 + Math.floor(r() * 5);
  for (let k = 0; k < nL; k++) {   // the rosette
    const yaw = a + (r() - 0.5) * 3.4, lr = rng(hash(x, y, k, 52)); let L = 11 + r() * 7;
    const lim = room(o) - 2, rch = Math.max(0.2, Math.cos(yaw - (o.inA ?? yaw))) * L * 0.85; if (rch > lim) L *= lim / rch;
    leafy(x, y, 1.5 + r() * 2, yaw, L, L * 0.17, 0.5 + r() * 0.4, -1.1 - r() * 0.6, lr, false);
  }
  for (let k = 0; k < 3 + r() * 4; k++) {   // flowering stems
    const ang = a + (r() - 0.5) * 1.9; let dd = 16 + r() * 26; const tz = 10 + r() * 9;
    if (o.inw && Math.cos(ang - (o.inA ?? ang)) * dd > room(o) - 5) dd = Math.max(6, (room(o) - 5) / Math.max(0.3, Math.cos(ang - (o.inA ?? ang))));
    const [tx, ty] = polar(x, y, ang, dd), pts = [];
    for (let m = 0; m <= 12; m++) { const t = m / 12; pts.push([mix(x, tx, t), mix(y, ty, t), tz * Math.sin(Math.PI * 0.5 * Math.min(1, t * 1.6)) * (1 - 0.25 * t * t)]); }
    sc.stalk(pts, (s) => 0.32 - 0.12 * s, (s) => lerp3(H('#56683e'), H('#6a7c48'), s), { tr: 0.5, sp: 0.04 });
    for (let m = 0; m < 2; m++) { const t = 0.35 + m * 0.22, p = pts[Math.round(t * 12)], lr = rng(hash(p[0], p[1], m, 51)); leafy(p[0], p[1], p[2], ang + (m ? 1 : -1) * (0.7 + r() * 0.5), 6 + r() * 3, 1.5, 0.15, -0.8, lr, true); }
    const nf = 6 + Math.floor(r() * 8);
    for (let m = 0; m < nf; m++) {   // the spray: open flowers below, buds curled at the tip
      const t = 0.72 + 0.28 * m / nf, p = pts[Math.round(t * 12)], [fx, fy] = polar(p[0], p[1], r() * 6.283, 0.6 + r() * 1.6), fz = p[2] + 0.6 + r() * 0.8;
      if (m > nf - 3) { sc.blob([fx, fy, fz], 0.45, 0.45, 0.4, [1, 0], () => (r() < 0.5 ? H('#c88aa8') : H('#9a9ac8')), { tr: 0.4, sp: 0.05 }); continue; }
      const rot = r(), fresh = fr(fx * 7 + fy * 3) > 0.25, rad = 1.0 + r() * 0.35;
      for (let q = 0; q < 5; q++) { const [ex, ey] = polar(fx, fy, (q + rot) * 1.2566, rad); sc.leaf([fx, fy, fz], [ex, ey, fz + 0.15], 0.62 * rad, (s) => (s < 0.28 ? H('#efe8c4') : lerp3(fresh ? H('#6e94d4') : H('#9a84c0'), H('#5274c0'), s)), { prof: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.6)), 0.5), cup: 0.12, tr: 0.7, sp: 0.05, sh: 10 }); }
      sc.blob([fx, fy, fz + 0.2], 0.24, 0.24, 0.18, [1, 0], () => H('#e0c040'), { sp: 0.1 });
    }
  }
}
// wood sorrel spreading through the litter: a carpet of the little folded trefoils, thin enough to glow
function sorrelbed(sc, r, x, y, a, o = {}) {
  const n = o.n ?? 6 + Math.floor(r() * 5), R = o.R ?? 16;
  for (let k = 0; k < n; k++) {
    const ang = a + (r() - 0.5) * 2.6, d = Math.sqrt(r()) * R, [px, py] = polar(x, y, ang, d);
    if (o.inw && inward(o, x, y, px, py) > room(o) - 6) continue;
    F.sorrel(sc, r, px, py, 0, { n: 2 + Math.floor(r() * 3), scale: 1.15 });
  }
}
const PLANTS = { hosta, fern, mantle, ivy, forget, sorrelbed };

// A clump rooted beyond one side, reaching in. side: 'top' | 'bottom' | 'left' | 'right'. Along = 240, depth = 140
// (DP). The plants are rooted in the outer opt.hidden (40) units, which mostly sit outside the visible tray; their
// leaves and fronds arch inward, and nothing reaches further than opt.reach (120) units from the sprite's outer edge,
// so the board-facing side ends in natural tips (no fade), 20 units short of the sprite's inner edge. Lush near the
// roots, thinning toward the tips: a few long fronds and leaves reach furthest. The two ends along the edge fade out.
function clump(seed, side, opt = {}) {
  const r = rng(seed), AL = opt.along ?? 240, DP = opt.depth ?? 140, horiz = side === 'top' || side === 'bottom';
  const W = horiz ? AL : DP, Hh = horiz ? DP : AL, sc = new Scene(W, Hh, opt.ppu ?? 2, -W / 2, -Hh / 2); sc.recv = 0;
  const inA = { top: Math.PI / 2, bottom: -Math.PI / 2, left: 0, right: Math.PI }[side], ix = Math.cos(inA), iy = Math.sin(inA);       // the inward direction
  const ROOT = opt.hidden ?? 40, MAXD = opt.reach ?? 120;
  const at = (u, d) => { const ax = -iy, ay = ix; const ox = -ix * DP / 2, oy = -iy * DP / 2; return [ox + ix * d + ax * u, oy + iy * d + ay * u]; };
  const plants = opt.plants || ['hosta', 'fern', 'mantle'];
  const lim = (d0) => ({ inw: [ix, iy], inA, maxIn: MAXD - d0 });
  // the floor of the bed under them: wood sorrel and clover, densest at the roots
  for (let k = 0; k < 7; k++) { const d0 = 3 + Math.pow(r(), 1.4) * (ROOT + 10), [x, y] = at((r() - 0.5) * AL * 0.95, d0); (r() < 0.6 ? PLANTS.sorrelbed : (sc2, r2, x2, y2) => F.clover(sc2, r2, x2, y2, 0, { n: 4 + Math.floor(r2() * 4) }))(sc, r, x, y, inA + (r() - 0.5), lim(d0)); }
  // the plants themselves, spread along the edge (each takes its own stretch, with some jitter)
  plants.forEach((name, k) => {
    const u = ((k + 0.5) / plants.length - 0.5) * AL * 0.78 + (r() - 0.5) * 22, d0 = 6 + r() * (ROOT - 18), [x, y] = at(u, d0);
    PLANTS[name](sc, r, x, y, inA + (r() - 0.5) * 0.5, lim(d0));
  });
  // the two ends along the edge fade out; leaves never cross MAXD, so on the board side only the shadows fade
  for (let j = 0; j < sc.H; j++) for (let i = 0; i < sc.W; i++) {
    const x = sc.ux(i), y = sc.uy(j), d = (x * ix + y * iy) + DP / 2, u = Math.abs(-x * iy + y * ix), p = j * sc.W + i;
    const ends = clamp((AL / 2 - u) / 26), inner = sc.h[p] > 0.5 ? 1 : clamp((DP - 4 - d) / 30);
    sc.am[p] = Math.pow(Math.min(ends, inner), 1.5);
  }
  return { sc, bw: W, bh: Hh };
}
// what grows along each side (two sprites a side: top, right, bottom, left); ferns everywhere, as they reach furthest
const MIX = [['fern', 'hosta', 'mantle', 'fern'], ['hosta', 'fern', 'ivy', 'forget', 'fern'], ['mantle', 'fern', 'hosta', 'fern'], ['fern', 'forget', 'hosta', 'ivy'],
  ['hosta', 'fern', 'mantle', 'fern'], ['ivy', 'fern', 'mantle', 'hosta'], ['fern', 'hosta', 'forget', 'fern'], ['mantle', 'fern', 'ivy', 'fern']];
module.exports = { clump, PLANTS, MIX };
