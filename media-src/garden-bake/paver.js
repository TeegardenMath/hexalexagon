// Handmade terracotta pavers. Each one is baked as an overlay that goes over the tile's own colour: shading
// (the low sun raking across pits, chips, trowel marks and worn edges), plus what weathering adds (lime bloom,
// kiln flashing, iron specks, lichen, a green film in the shaded corners). The overlay is solved against a mid
// terracotta, so it is exact on that colour and close on any other: dark areas multiply the fill down, light
// areas lift it toward a warm white.
'use strict';
const { Scene, rng, clamp, mix, smooth, norm3, hex, fbm, vnoise, lin2srgb, srgb2lin } = require('./core');
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const RS = 42, B = 48, T = 2.6;   // stone radius (the tiles are 47; the rest is the crack); the image spans ±B units; T: the side face seen below the stone (the camera looks a little down the path)

function shapeOf(seed) {            // a hand-cut hexagon: soft corners, slightly bowed edges, now and then a chip
  const r = rng(seed ^ 0x5bd1), V = [];
  for (let k = 0; k < 6; k++) { const a = (60 * k - 90) * Math.PI / 180 + (r() - 0.5) * 0.035, rr = RS + (r() - 0.5) * 2.4; V.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const pts = [], rc = 6 + r() * 3;
  for (let k = 0; k < 6; k++) {
    const A = V[k], C = V[(k + 1) % 6], L = Math.hypot(C[0] - A[0], C[1] - A[1]), ux = (C[0] - A[0]) / L, uy = (C[1] - A[1]) / L, nx = uy, ny = -ux;
    const bow = (r() - 0.35) * 1.1, wob = r() * 6.28;
    const n = 12; for (let j = 0; j <= n; j++) { const s = rc + (L - 2 * rc) * j / n, f = Math.sin(Math.PI * j / n), w = bow * f + 0.28 * Math.sin(wob + j * 1.9) * f; pts.push([A[0] + ux * s + nx * w, A[1] + uy * s + ny * w]); }
    const D = V[(k + 2) % 6], L2 = Math.hypot(D[0] - C[0], D[1] - C[1]), vx = (D[0] - C[0]) / L2, vy = (D[1] - C[1]) / L2;
    const p0 = [C[0] - ux * rc, C[1] - uy * rc], p2 = [C[0] + vx * rc, C[1] + vy * rc];
    for (let j = 1; j < 6; j++) { const t = j / 6, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; pts.push([a * p0[0] + b * C[0] + c * p2[0], a * p0[1] + b * C[1] + c * p2[1]]); }
  }
  const chips = r() < 0.7 ? (r() < 0.55 ? 1 : 2) : 0;
  for (let c = 0; c < chips; c++) {
    const at = pts[Math.floor(r() * pts.length)], rad = 1.8 + r() * 2.2, l = Math.hypot(at[0], at[1]), cx = at[0] * (1 + 0.6 / l), cy = at[1] * (1 + 0.6 / l);
    for (const p of pts) { const d = Math.hypot(p[0] - cx, p[1] - cy); if (d < rad) { const pl = Math.hypot(p[0], p[1]), push = (rad - d) * 0.9; p[0] -= p[0] / pl * push; p[1] -= p[1] / pl * push; } }
  }
  return pts;
}
// signed distance to a closed polygon (negative inside)
function sdfPoly(pts, W, H, ppu, x0, y0) {
  const out = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0 + (i + 0.5) / ppu, y = y0 + (j + 0.5) / ppu; let d = 1e9, inside = false;
    for (let k = 0, m = pts.length - 1; k < pts.length; m = k++) {
      const [ax, ay] = pts[m], [bx, by] = pts[k], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
      d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
      if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * ex) inside = !inside;
    }
    out[j * W + i] = inside ? -d : d;
  }
  return out;
}
const REF = '#c4683e';   // the terracotta the overlay is solved against

// separable box blur of v over the pixels where m is set, normalised by coverage (so the stone's own edge doesn't
// pull it toward zero); run twice it is close to a gaussian
function blurIn(v, m, W, H, rad, passes = 2) {
  let a = Float32Array.from(v, (x, p) => (m[p] ? x : 0)), w = Float32Array.from(m, (x) => (x ? 1 : 0));
  const run = (src, wt, horiz) => {
    const o = new Float32Array(W * H), ow = new Float32Array(W * H), L = horiz ? W : H, N = horiz ? H : W;
    for (let n = 0; n < N; n++) {
      const at = (k) => (horiz ? n * W + k : k * W + n); let s = 0, sw = 0;
      for (let k = -rad; k <= rad; k++) if (k >= 0 && k < L) { s += src[at(k)]; sw += wt[at(k)]; }
      for (let k = 0; k < L; k++) {
        o[at(k)] = s; ow[at(k)] = sw;
        const add = k + rad + 1, sub = k - rad; if (add < L) { s += src[at(add)]; sw += wt[at(add)]; } if (sub >= 0) { s -= src[at(sub)]; sw -= wt[at(sub)]; }
      }
    }
    return [o, ow];
  };
  for (let k = 0; k < passes; k++) { [a, w] = run(a, w, true); [a, w] = run(a, w, false); const q = new Float32Array(W * H); for (let p = 0; p < W * H; p++) q[p] = w[p] > 1e-6 ? a[p] / w[p] : 0; a = Float32Array.from(q, (x, p) => (m[p] ? x : 0)); w = Float32Array.from(m, (x) => (x ? 1 : 0)); if (k === passes - 1) return q; }
}

// Each stone's history, drawn from its seed: a few large, soft events plus fine grain. Not every stone gets
// everything; every stone gets at least one story.
const HSALT = 0xa50540a8;   // picked so the 16 baked stones share the stories out evenly
function history(seed, salt = HSALT) {
  const R = rng(((seed * 2654435761) ^ salt) >>> 0), pick = (p) => R() < p, ang = () => R() * 6.283;
  const h = {
    age: 0.3 + R() * 0.7,                     // how long it has lain in the garden: wear on the arrises, grime
    coarse: 0.55 + R() * 0.9,                 // the sand in the clay: some stones are smooth, some gritty
    mott: 0.5 + R() * 0.9,                    // how unevenly it took the fire
    flash: pick(0.4) ? 0.45 + R() * 0.45 : R() * 0.2, flashA: ang(),   // kiln flashing: dark on the side that faced the fire
    pits: 70 + R() * 260,
    dirt: 0.25 + R() * 0.75,                  // grime in the pores and pits
    alg: pick(0.35) ? 0.55 + R() * 0.45 : 0.05 + R() * 0.3,   // green-black film along the shaded edge
    haze: pick(0.25) ? 0.3 + R() * 0.7 : 0,   // a faint lime haze in the low parts
    speck: 0.7 + R() * 0.16,                  // iron specks (threshold: higher, fewer)
  };
  // the stories
  h.worn = pick(0.4) ? { c: [(R() - 0.5) * 14, (R() - 0.5) * 14], r: 17 + R() * 12, k: 0.55 + R() * 0.45 } : null;
  h.spall = pick(0.32) ? (() => { const a = ang(), d = 15 + R() * 14; return { c: [Math.cos(a) * d, Math.sin(a) * d], r: 5 + R() * 7, dep: 0.35 + R() * 0.35, terr: pick(0.5), old: R() }; })() : null;
  h.corner = pick(0.3) ? { k: Math.floor(R() * 6), r: 7 + R() * 5, dep: 1.3 + R() * 0.9, old: R() } : null;
  h.salt = pick(0.3) ? { a: (-60 + 60 * Math.floor(R() * 6)) * Math.PI / 180 + (R() - 0.5) * 0.5, reach: 7 + R() * 16, k: 0.55 + R() * 0.45 } : null;
  h.lichen = pick(0.3) ? (() => {
    const a = (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 1.1, d = 25 + R() * 6, sp = R() < 0.55 ? 0 : R() < 0.7 ? 1 : 2, n = 2 + Math.floor(R() * 5), L = [];
    for (let k = 0; k < n; k++) { const b = ang(), e = k ? 2 + R() * 5.5 : 0; L.push({ x: Math.cos(a) * d + Math.cos(b) * e, y: Math.sin(a) * d + Math.sin(b) * e, r: k ? 0.7 + R() * R() * 2.4 : 2 + R() * 2.2, lob: 18 + Math.floor(R() * 12), ph: ang(), sp: R() < 0.8 ? sp : (sp + 1) % 3 }); }
    return L;
  })() : null;
  h.crack = pick(0.18) ? (() => {   // a hairline from the edge: straight on the whole, jagged in detail, sometimes forked
    const a = ang(), g0 = a + Math.PI + (R() - 0.5) * 0.7, walk = (P, g, n) => { for (let k = 0; k < n; k++) { const q = P[P.length - 1], gg = g + (R() - 0.5) * 1.1; P.push([q[0] + Math.cos(gg) * 0.9, q[1] + Math.sin(gg) * 0.9]); } return P; };
    const main = walk([[Math.cos(a) * 40, Math.sin(a) * 40]], g0, 14 + Math.floor(R() * 22)), out = [main];
    if (R() < 0.5) { const at = main[Math.floor(main.length * (0.4 + R() * 0.4))]; out.push(walk([at.slice()], g0 + (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.5), 5 + Math.floor(R() * 8))); }
    return out;
  })() : null;
  h.rust = pick(0.35) ? Array.from({ length: 1 + Math.floor(R() * 4) }, () => { const a = ang(), d = Math.sqrt(R()) * 34; return [Math.cos(a) * d, Math.sin(a) * d, 0.3 + R() * 0.8]; }) : [];
  h.lime = pick(0.4) ? Array.from({ length: 3 + Math.floor(R() * 10) }, () => { const a = ang(), d = Math.sqrt(R()) * 35; return [Math.cos(a) * d, Math.sin(a) * d, 0.2 + R() * 0.5, R() < 0.35]; }) : [];   // lime inclusions; some have popped
  h.holes = Array.from({ length: Math.floor(R() * R() * 5) }, () => { const a = ang(), d = Math.sqrt(R()) * 33; return [Math.cos(a) * d, Math.sin(a) * d, 0.5 + R() * 0.8]; });
  h.nibbles = Array.from({ length: 1 + Math.floor(R() * (2 + h.age * 6)) }, () => [R(), 0.8 + R() * R() * 2.2, 0.5 + R() * 0.6, R() < 0.3]);
  h.patina = 0.3 + R() * 0.7;              // the dull, greyed skin old clay grows where feet don't polish it
  if (!h.worn && !h.spall && !h.corner && !h.salt && !h.lichen) {   // nothing happened to it yet: give it one story
    const k = Math.floor(R() * 3); if (k === 0) h.worn = { c: [0, 0], r: 22, k: 0.8 }; else if (k === 1) h.salt = { a: (30 + 60 * Math.floor(R() * 6)) * Math.PI / 180, reach: 12, k: 0.8 }; else h.corner = { k: Math.floor(R() * 6), r: 9, dep: 1.6, old: R() };
  }
  return h;
}

function paver(seed, opt = {}) {
  const r = rng(seed), ppu = opt.ppu ?? 8, pts = shapeOf(seed), D = 2 * B, hs = history(seed);
  const sc = new Scene(D, D, ppu, -B, -B), W = sc.W, H = sc.H;
  const sd = sdfPoly(pts, W, H, ppu, -B, -B);
  const nMac = fbm(seed + 1, 4), nMid = fbm(seed + 2, 4), nFine = vnoise(seed + 3), nFine2 = vnoise(seed + 4), nMot = fbm(seed + 5, 5), nLime = fbm(seed + 6, 5), nFl = fbm(seed + 7, 3), nAlg = fbm(seed + 8, 4), nSp = vnoise(seed + 9);
  const nPat = fbm(seed + 17, 4), nWear = fbm(seed + 12, 3), nSalt = fbm(seed + 13, 4), nSpl = fbm(seed + 14, 4), nCh = fbm(seed + 16, 3);
  // pits and air holes; trowel arcs
  const pits = []; for (let k = 0; k < hs.pits; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * 36; pits.push([Math.cos(a) * d, Math.sin(a) * d, 0.08 + Math.pow(r(), 3) * 0.55, 0.06 + r() * 0.18]); }
  // spots (rust, lime, deep holes, lichen) keep clear of the letter and its count: a dot beside a letter reads as punctuation
  const clear = (x, y, r) => !(Math.abs(x) < 22 + r && y > -27 - r && y < 32 + r);
  const rust = hs.rust.filter(([x, y, r]) => clear(x, y, r * 3)), lime = hs.lime.filter(([x, y, r]) => clear(x, y, r)), holes = hs.holes.filter(([x, y, r]) => clear(x, y, r));
  const spC = hs.spall && hs.spall.c.slice(); if (spC) for (let k = 0; k < 12 && !clear(spC[0], spC[1], -4) && Math.hypot(spC[0], spC[1]) < 30; k++) { spC[0] *= 1.06; spC[1] *= 1.06; }   // a spall sits out toward the edge, not behind the letter
  for (const [x, y, rad] of holes) pits.push([x, y, rad, 0.6]);
  for (const [x, y, rad, pop] of lime) if (pop) pits.push([x, y, rad * 1.3, 0.3]);
  const arcs = []; for (let k = 0; k < 3 + r() * 4; k++) arcs.push([(r() - 0.5) * 50, (r() - 0.5) * 50, 10 + r() * 30, r() * 6.283, 0.6 + r() * 1.6]);
  const tilt = [(r() - 0.5) * 0.006, (r() - 0.5) * 0.006];
  const segD = (x, y, P) => { let d = 1e9; for (let k = 1; k < P.length; k++) { const [ax, ay] = P[k - 1], [bx, by] = P[k], ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)); d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t)); } return d; };
  // chips: a scoop out of the arris, steep on the inside, falling away toward the edge
  const chips = [];
  for (const [u, rad, dep, fresh] of hs.nibbles) { const q = pts[Math.floor(u * pts.length)], l = Math.hypot(q[0], q[1]); chips.push([q[0] * (1 + 0.4 / l), q[1] * (1 + 0.4 / l), rad, dep, fresh ? 1 : 0.3]); }
  if (hs.corner) { const a = (60 * hs.corner.k - 90) * Math.PI / 180; let best = pts[0], bd = -1e9; for (const q of pts) { const d = q[0] * Math.cos(a) + q[1] * Math.sin(a); if (d > bd) { bd = d; best = q; } } chips.push([best[0] + Math.cos(a) * 1.5, best[1] + Math.sin(a) * 1.5, hs.corner.r, hs.corner.dep, hs.corner.old < 0.35 ? 0.9 : 0.15]); }
  const ref = hex(REF), N = W * H;
  const hgt = new Float32Array(N), alb = new Float32Array(N * 3), inside = new Uint8Array(N);
  // lichen keeps clear of the letter, its count and the stone's edge (a pale dot by a letter reads as punctuation)
  const lich = hs.lichen && hs.lichen.filter((L) => { const i = Math.round((L.x + B) * ppu), j = Math.round((L.y + B) * ppu); return clear(L.x, L.y, L.r) && sd[j * W + i] < -(L.r * 1.35 + 1.5); });
  const DPS = new Float32Array(N), LCL = new Float32Array(N), WEAR = new Float32Array(N), SPL = new Float32Array(N), CHP = new Float32Array(N), FRS = new Float32Array(N), CRK = new Float32Array(N), LCH = new Float32Array(N), LCC = new Float32Array(N), DEP = new Float32Array(N);
  // pass 1: the surface
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i, s = sd[p]; if (s > 0.6) continue; inside[p] = 1;
    const x = -B + (i + 0.5) / ppu, y = -B + (j + 0.5) / ppu, depth = -s, rr = Math.hypot(x, y); DEP[p] = depth;
    // foot wear: a smooth, slightly dished patch where people tread
    const wr = hs.worn ? hs.worn.k * smooth(hs.worn.r, hs.worn.r * 0.45, Math.hypot(x - hs.worn.c[0], y - hs.worn.c[1]) + nWear(x * 0.07, y * 0.07) * 9) : 0; WEAR[p] = wr;
    // body: a gently domed, uneven slab
    let z = 0.25 * (1 - (x * x + y * y) / 1900) + nMac(x * 0.04, y * 0.04) * 0.28 + nMid(x * 0.18, y * 0.18) * 0.07 + x * tilt[0] + y * tilt[1] - wr * 0.16;
    const gr = nFine(x * 1.6, y * 1.6), gr2 = nFine2(x * 4.2, y * 4.2), gr3 = nSp(x * 9, y * 9), gk = hs.coarse * (1 - 0.75 * wr); z += (gr * 0.045 + gr2 * 0.03 + gr3 * 0.012) * gk;
    // the arrises: worn round, more on some runs of edge than others, crumbled where worn most
    const ew = nWear(Math.cos(Math.atan2(y, x)) * 2.2 + 5, Math.sin(Math.atan2(y, x)) * 2.2), BW = clamp(2.2 + hs.age * 1.4 + ew * 2.4 + nMid(x * 0.05 + 9, y * 0.05) * 0.8, 1.6, 6.5);
    const edge = depth < BW ? Math.sqrt(Math.max(0, 1 - ((BW - depth) / BW) ** 2)) : 1; z = z * edge - (1 - edge) * 3.2 + (nMid(x * 0.9, y * 0.9) * 0.15 + nFine(x * 1.3 + 7, y * 1.3) * 0.22 * hs.age + nFine2(x * 3 + 5, y * 3) * 0.08 * hs.age) * (1 - edge);
    for (const [px, py, rad, dp] of pits) { const d = Math.hypot(x - px, y - py); if (d < rad) z -= dp * (1 - 0.6 * wr * (rad < 0.4)) * Math.sqrt(1 - (d / rad) ** 2); }
    for (const [cx, cy, R, a0, w] of arcs) { const d = Math.abs(Math.hypot(x - cx, y - cy) - R); if (d < w) z -= 0.03 * Math.cos(d / w * 1.57) * (1 - wr); }
    // a spall: the fired skin has flaked off, leaving a rough, paler hollow with a sharp lip (sometimes two terraces)
    if (hs.spall) { const S = hs.spall, f = Math.hypot(x - spC[0], y - spC[1]) / S.r + nSpl(x * 0.22, y * 0.22) * 0.55; if (f < 1.05) { const m = smooth(1.02, 0.86, f), t2 = S.terr ? smooth(0.55, 0.42, f + nSpl(x * 0.5 + 3, y * 0.5) * 0.2) : 0; z -= S.dep * (m + 0.5 * t2) - (nFine(x * 2.8, y * 2.8) * 0.06 + nFine2(x * 6, y * 6) * 0.03) * m; SPL[p] = m; } }
    // chips off the arris and the odd broken corner
    for (const [cx, cy, rad, dep, fresh] of chips) { const f = Math.hypot(x - cx, y - cy) / rad + nCh(x * 0.6, y * 0.6) * 0.35; if (f < 1) { const m = smooth(1, 0.8, f), zc = z - dep * (m * 0.55 + 0.45 * (1 - f)) + (nFine(x * 1.6, y * 1.6) * 0.05 + Math.sin(f * rad * 2.2 + nCh(x * 0.9, y * 0.9) * 4) * 0.04) * m; if (zc < z) { z = zc; CHP[p] = Math.max(CHP[p], m); FRS[p] = Math.max(FRS[p], fresh * m); } } }
    // a hairline crack, packed with dirt
    if (hs.crack) { let d = 1e9; for (const P of hs.crack) d = Math.min(d, segD(x, y, P)); const wd = 0.2 + 0.12 * nFine(x * 0.7, y * 0.7); if (d < wd) { const c = 1 - d / wd; z -= 0.25 * c; CRK[p] = c; } }
    // crustose lichen: low rosettes with lobed margins
    if (lich) for (const L of lich) { const dx = x - L.x, dy = y - L.y, d = Math.hypot(dx, dy); if (d > L.r * 1.4) continue; const th = Math.atan2(dy, dx), lb = Math.sin(L.lob * th + L.ph + nMid(Math.cos(th) * 2 + L.y, Math.sin(th) * 2) * 2.5), rr2 = L.r * (1 + 0.035 * lb + 0.3 * nMid(Math.cos(th) * 1.3 + L.x, Math.sin(th) * 1.3 + L.y)); if (d < rr2) { const q = d / rr2, a = smooth(1, 0.8, q); if (a > LCH[p]) { LCH[p] = a; LCC[p] = L.sp + 0.999 * q; LCL[p] = lb; } z += 0.05 * a; } }
    hgt[p] = z;
  }
  // cavities: how far each point sits below its surroundings (fine: pores and pits; broad: the low parts of the stone)
  const ins1 = Uint8Array.from(inside), RF = Math.max(1, Math.round(0.9 * ppu)), RB = Math.round(5 * ppu);
  const bF = blurIn(hgt, ins1, W, H, RF), bB = blurIn(hgt, ins1, W, H, RB, 1);
  // pass 2: colour
  const C = (h) => hex(h), DIRT = C('#2e2218'), PAT = C('#b39a8a'), ALG = C('#3e4c22'), ALG2 = C('#232a16'), SALT = C('#f2eee6'), FL = C('#5a2c18'), IRON = C('#3a1c10'), RUST = C('#8a3c16'), LIME = C('#ece2cc');
  const LC = [[C('#b2ba92'), C('#8a9270'), C('#b08e52')], [C('#d8681e'), C('#c4561a'), C('#a03c12')], [C('#e2dfd4'), C('#c6c3b4'), C('#2e2e2a')]];   // wall lichen (grey-green, tan discs), firedot (orange), a white crust with black discs: margin, centre, fruit
  const fruit = (x, y) => { const g = 0.75, gx = Math.floor(x / g), gy = Math.floor(y / g); let best = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { let h = ((gx + a) * 73856093) ^ ((gy + b) * 19349663) ^ seed; h = Math.imul(h ^ (h >>> 13), 1274126177); const u = ((h >>> 0) & 1023) / 1023, v = ((h >>> 10) & 1023) / 1023, w = ((h >>> 20) & 1023) / 1023; if (w < 0.45) continue; const cx = (gx + a + u) * g, cy = (gy + b + v) * g, rd = 0.16 + 0.14 * w; best = Math.max(best, smooth(rd, rd * 0.6, Math.hypot(x - cx, y - cy))); } return best; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i; if (!inside[p]) continue;
    const x = -B + (i + 0.5) / ppu, y = -B + (j + 0.5) / ppu, depth = DEP[p], z = hgt[p], wr = WEAR[p], rr = Math.hypot(x, y);
    const cavF = clamp((bF[p] - z) * 5), cavB = clamp((bB[p] - z) * 1.6), rim = smooth(0.4, 5 + 3 * hs.age, depth);
    const gr2 = nFine2(x * 4.2, y * 4.2), gr3 = nSp(x * 9, y * 9);
    // the fired clay, as a multiplier on the reference terracotta
    const m = nMot(x * 0.06, y * 0.06) * hs.mott, sand = 1 + (gr2 * 0.07 + gr3 * 0.05) * hs.coarse * (1 - 0.6 * wr);
    let c = [ref[0] * (1 + m * 0.12) * sand, ref[1] * (1 + m * 0.15) * sand, ref[2] * (1 + m * 0.17) * sand];
    const fl = smooth(0.0, 0.6, Math.cos(Math.atan2(y, x) - hs.flashA) * hs.flash + nFl(x * 0.05, y * 0.05) * 0.5 * hs.flash) * smooth(14, 38, rr + nFl(x * 0.1, y * 0.1) * 9);
    c = lerp3(c, FL, fl * 0.7);                                                                        // kiln flashing
    const pat = (hs.worn ? Math.max(clamp(nPat(x * 0.05, y * 0.05) * 1.4 + 0.3), 0.4) * hs.patina * (1 - wr / hs.worn.k) : clamp(nPat(x * 0.05, y * 0.05) * 1.4 + 0.3) * hs.patina) * (0.8 + 0.2 * nFine2(x * 2, y * 2));   // round a trodden middle the untrodden skin stays
    c = lerp3(c, PAT, pat * 0.36); DPS[p] = pat * 0.14;                                                                     // weathered skin: duller, greyer, in broad clouds
    const sp = nSp(x * 3.1, y * 3.1); if (sp > hs.speck) c = lerp3(c, IRON, Math.min(1, (sp - hs.speck) * 3.5));   // iron specks
    for (const [rx, ry, rad] of rust) { const d = Math.hypot(x - rx, y - ry); if (d < rad * 3.2) c = lerp3(c, d < rad ? IRON : RUST, d < rad ? 0.75 * smooth(rad, rad * 0.6, d) + 0.15 : 0.28 * smooth(rad * 3.2, rad, d + nFine(x * 2, y * 2) * rad * 0.6)); }
    for (const [lx, ly, rad, pop] of lime) { const d = Math.hypot(x - lx, y - ly); if (d < rad) c = lerp3(c, pop ? DIRT : LIME, (pop ? 0.4 : 0.75) * smooth(rad, rad * 0.5, d)); }
    if (SPL[p]) { const s = SPL[p], old = hs.spall.old; c = lerp3(c, c.map((v, k) => v * [1.3, 1.17, 1.04][k] * (1 + nFine(x * 3, y * 3) * 0.08)), s * (0.95 - 0.45 * old)); }   // the paler, unweathered clay under the skin
    if (CHP[p]) c = lerp3(c, c.map((v, k) => v * [1.16, 1.1, 1.0][k]), FRS[p] * 0.8);                           // a fresh break is pale; an old one has dirtied over
    // lime haze in the low parts
    if (hs.haze) { const lime = clamp(nLime(x * 0.07, y * 0.07) * 1.2 + 0.1) * hs.haze * (0.35 + cavB * 0.9) * (0.6 + 0.4 * nFine2(x * 2.5, y * 2.5)); c = lerp3(c, C('#d8c8b0'), clamp(lime) * 0.3); }
    // salt bloom: drawn up from the bed by one edge that stays wet, drying at a soft tide line
    if (hs.salt) { const S = hs.salt, u = x * Math.cos(S.a) + y * Math.sin(S.a) + nSalt(x * 0.1, y * 0.1) * 7, front = 37 - S.reach; const sb = smooth(front - 2, front + 9, u) * 0.55 + Math.exp(-(((u - front) / 1.4) ** 2)) * 0.35; const pw = clamp(0.5 + 0.5 * nFine(x * 3.3, y * 3.3) + 0.3 * nFine2(x * 8, y * 8) + cavF * 0.8); const k = clamp(sb * pw * S.k * (1 - 0.6 * wr)) * 0.8 * (0.4 + 0.6 * smooth(0.3, 2.5, depth)); c = lerp3(c, SALT, k); DPS[p] = Math.max(DPS[p], k); }
    // grime: dirt packed into pores and pits, into the low parts and along the arris, and the floor of old breaks
    const dirt = hs.dirt * (cavF * 0.85 * (1 - 0.6 * CHP[p]) * (1 - 0.7 * SPL[p]) + cavB * 0.45 * (1 - wr) + (1 - rim) * (0.5 + (hs.worn ? 0.3 : 0)) * hs.age * (0.6 + 0.8 * nAlg(x * 0.15 + 4, y * 0.15)) + CHP[p] * (1 - FRS[p]) * 0.5 + (SPL[p] ? SPL[p] * hs.spall.old * cavB * 0.8 : 0));
    c = lerp3(c, DIRT, clamp(dirt) * 0.55);
    // a green-black film along the shaded (lower right) edge, deepest in the hollows there
    const alg = clamp(smooth(9, 0.5, depth + nAlg(x * 0.2, y * 0.2) * 2.5) * (0.35 + nAlg(x * 0.12, y * 0.12)) * (0.35 + 0.65 * smooth(-0.2, 0.6, (x + y) / 60)) + cavF * 0.3 * smooth(10, 2, depth)) * hs.alg * (1 - 0.7 * wr);
    c = lerp3(c, lerp3(ALG, ALG2, smooth(0.3, 0.8, alg)), alg * 0.7); DPS[p] = Math.max(DPS[p], alg * 0.35);
    if (CRK[p]) c = lerp3(c, C('#2a180e'), CRK[p] * 0.6);
    if (LCH[p]) {   // lichen: pale lobed margin, a darker, cracked centre with little fruiting discs
      const sp2 = Math.floor(LCC[p]), q = LCC[p] - sp2, [mg, ce, fr] = LC[sp2], ar = nFine(x * 4.5, y * 4.5) + nFine2(x * 9, y * 9) * 0.4;
      let lc = lerp3(ce, mg, smooth(0.35, 0.8, q + nFine(x * 1.5, y * 1.5) * 0.15) * (0.75 + 0.25 * nFine2(x * 4, y * 4)));
      if (q > 0.55) lc = lc.map((v) => v * (0.86 + 0.14 * smooth(-0.6, 0.6, LCL[p])));                // the marginal lobes, radiating, a shade apart
      const fz = fruit(x, y); if (q < 0.72 && fz > 0) lc = lerp3(lc, fr, fz * 0.85);    // fruiting discs, crowded in the older middle
      const gap = q < 0.85 && ar < -0.35 ? 0.55 : 0;                                     // the cracks between areoles show the clay
      const k = LCH[p] * (0.88 - 0.12 * smooth(0.6, 1, q)) * (1 - gap); c = lerp3(c, lc, k); DPS[p] = Math.max(DPS[p], k);
    }
    hgt[p] = z; alb[p * 3] = c[0]; alb[p * 3 + 1] = c[1]; alb[p * 3 + 2] = c[2];
  }
  // the side face: below each stone's lower edges the camera sees a band of its flank, in shade, stained by the soil
  const TP = Math.round(T * ppu), nSide = fbm(seed + 11, 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i; if (inside[p]) continue;
    let d = 0; for (let k = 1; k <= TP && j - k >= 0; k++) if (inside[(j - k) * W + i] === 1) { d = k; break; }
    if (!d) continue;
    const x = -B + (i + 0.5) / ppu, y = -B + (j + 0.5) / ppu, f = d / TP, g = nSide(x * 0.3, y * 0.3), gr = nFine(x * 2.4, y * 2.4);
    let c = lerp3([ref[0] * 0.62, ref[1] * 0.58, ref[2] * 0.56], hex('#24180f'), clamp(0.2 + f * 0.85 + g * 0.3));
    c = lerp3(c, hex('#3a4a1c'), clamp(g * 0.8 - 0.2) * 0.5 * (0.5 + hs.alg));
    c = c.map((v) => v * (1 + gr * 0.12));
    inside[p] = 2; hgt[p] = -3.2 - f * 2.5; alb[p * 3] = c[0]; alb[p * 3 + 1] = c[1]; alb[p * 3 + 2] = c[2];
  }
  const e = 1 / ppu;
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const p = j * W + i; if (!inside[p]) continue;
    if (inside[p] === 2) { sc.put(p, hgt[p], [alb[p * 3], alb[p * 3 + 1], alb[p * 3 + 2]], norm3([0, 0.92, 0.3 + nFine(i * 0.3, j * 0.05) * 0.1]), 0, 0.03, 10); for (let k = 0; k < 3; k++) sc.em[p * 3 + k] = alb[p * 3 + k] * 0.42 * [0.85, 0.9, 1][k]; continue; }   // sky light on the flank
    const I1 = (q) => inside[q] === 1, hx = (I1(p + 1) ? hgt[p + 1] : hgt[p] - 0.6) - (I1(p - 1) ? hgt[p - 1] : hgt[p] - 0.6), hy = (I1(p + W) ? hgt[p + W] : hgt[p] - 0.6) - (I1(p - W) ? hgt[p - W] : hgt[p] - 0.6);
    const wr = WEAR[p], spec = (0.06 + 0.1 * clamp(-hgt[p])) * (1 - 0.7 * LCH[p]) + wr * 0.03, shin = 14 + wr * 6;   // trodden clay takes a soft sheen; lichen is matt
    sc.put(p, hgt[p], [alb[p * 3], alb[p * 3 + 1], alb[p * 3 + 2]], norm3([-hx / (2 * e), -hy / (2 * e), 1]), 0, spec, shin);
  }
  sc.deposit = DPS;
  return { sc, bw: D, bh: D, pts, inside, hist: hs };
}
// lit image -> overlay over the fill: solved so that REF under the overlay gives the lit colour exactly
function overlay(lit, sc, f, inside, opt = {}) {
  const ex = opt.exposure ?? 1, dep = sc.deposit, W = sc.W, w = Math.floor(W / f), h = Math.floor(sc.H / f), o8 = new Uint8Array(w * h * 4);
  const tm = (x) => { x *= ex; const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e)); };
  const F = [1, 3, 5].map((k) => parseInt(REF.slice(k, k + 2), 16) / 255), lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], LF = lum(F);
  const ls = []; for (let p = 0; p < sc.n; p += 7) if (inside[p] && sc.h[p] > -0.3) ls.push(lum([0, 1, 2].map((k) => lin2srgb(tm(lit[p * 4 + k])))));
  ls.sort((a, b) => a - b); const norm = LF / ls[Math.floor(ls.length / 2)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let acc = [0, 0, 0], n = 0, cov = 0, dacc = 0;
    for (let v = 0; v < f; v++) for (let u = 0; u < f; u++) { const p = (y * f + v) * W + (x * f + u); if (!inside[p]) continue; cov++; if (dep) dacc += dep[p]; acc[0] += tm(lit[p * 4]); acc[1] += tm(lit[p * 4 + 1]); acc[2] += tm(lit[p * 4 + 2]); n++; }
    const o = (y * w + x) * 4; if (!n) continue;
    const T = acc.map((v) => clamp(lin2srgb(v / n) * norm)), LT = lum(T); let a, c;
    // deposits (lichen, salt, algae) are their own colour, not light and shade on the clay: they cover the fill more
    // opaquely, so they read the same on any palette
    const ach = dep ? 0.85 * dacc / n : 0;
    if (LT <= LF) { a = Math.max(clamp(1 - LT / LF), ach); c = a > 0.01 ? T.map((t, k) => clamp((t - F[k] * (1 - a)) / a)) : [0, 0, 0]; }
    else { a = Math.max(clamp((LT - LF) / (1 - LF)), ach); c = a > 0.01 ? T.map((t, k) => clamp((t - F[k] * (1 - a)) / a)) : [1, 1, 1];
      const Lc = lum(c), cool = clamp((c[2] - c[0]) * 2.5 + (c[1] - c[0]) * 1.2) * (1 - ach / 0.85); if (cool > 0) c = c.map((v, k) => mix(v, Lc * [1.03, 1, 0.94][k], cool * 0.85)); }   // a faint pale patch solved against terracotta comes out cyan; keep it a warm white
    o8[o] = Math.round(c[0] * 255); o8[o + 1] = Math.round(c[1] * 255); o8[o + 2] = Math.round(c[2] * 255); o8[o + 3] = Math.round(a * 255);
  }
  return { w, h, rgba: o8 };
}
module.exports = { paver, overlay, shapeOf, history, REF, RS, B, T };
