// Shade plants and small animals of the joints, at true scale (1 unit ≈ 3 mm): white clover, wood sorrel, speedwell,
// violet, sycamore seedlings, liverwort with gemma cups, moss mats; woodlice, springtails, a ground beetle, a
// centipede, a young slug, an earthworm surfacing; dew on the leaves. Each function plants one thing at (x, y, z).
'use strict';
const { rng, clamp, mix, smooth, norm3, hex, vnoise } = require('./core');
const { shoot, drop } = require('./moss');
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const H = (h) => hex(h);
const polar = (x, y, a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];

// ---------- leaf skin: what keeps a leaf from looking like moulded plastic ----------
// Real leaves are never one flat colour: veins (paler, sunken), cells and hairs (micro-relief), patchy wax (gloss
// that breaks up), mottling, age, and damage (insect holes, slug bites, brown tips, yellowing, soil splashes).
// skin(rd, P) returns sc.leaf options (col, cut, bump, dz, tr, sp, sh) for one leaf; rd is that leaf's own rng, seeded
// from its position so the scene's main rng sequence (the layout) is untouched. Coordinates are the leaf's own:
// u along from the base, v across from the midrib, in board units.
const NA = vnoise(9101), NB = vnoise(9102), NC = vnoise(9103), NM = vnoise(9104);
const hash = (...a) => { let h = 2166136261; for (const v of a) h = Math.imul(h ^ (Math.round(v * 977) | 0), 16777619); h ^= h >>> 13; return (Math.imul(h, 1274126177) >>> 0) || 1; };
const desat = (c, k) => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return [mix(l, c[0], k), mix(l, c[1], k), mix(l, c[2], k)]; };
const fr = (x) => x - Math.floor(x);
const line = (d, w) => (d >= w ? 0 : 1 - (d / w) * (d / w));
// cellular (Worley F2-F1): small at the boundaries between cells, which is how the fine reticulate veins look
function cellEdge(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    let h = Math.imul(((xi + i) * 374761393) ^ ((yi + j) * 668265263) ^ seed, 1274126177); h ^= h >>> 15;
    const px = xi + i + (h & 1023) / 1023, py = yi + j + ((h >>> 10) & 1023) / 1023, d = (px - x) * (px - x) + (py - y) * (py - y);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return Math.sqrt(d2) - Math.sqrt(d1);
}
const BROWN = H('#5a4126'), STRAW = H('#9a8a4e'), YEL = H('#8a9a3c'), SOIL = H('#3a2a1c');
// damage for one leaf: holes, bites from the margin, necrotic spots. prof(s) is the leaf's outline, L, w its size.
function damage(rd, L, w, prof, o = {}) {
  const m = { holes: [], bites: [], spots: [] };
  const inside = (f) => { const s = 0.18 + rd() * 0.72, pw = prof(s); return [s * L, (rd() * 2 - 1) * pw * w * f]; };
  if (rd() < (o.holeP ?? 0.25)) for (let k = 0, n = 1 + Math.floor(rd() * (o.holeN ?? 3)); k < n; k++) { const [u, v] = inside(0.7); m.holes.push([u, v, (o.holeR ?? 0.08) * w * (0.5 + rd()), rd() * 9]); }
  if (rd() < (o.biteP ?? 0.15)) for (let k = 0, n = 1 + Math.floor(rd() * 1.6); k < n; k++) { const s = 0.3 + rd() * 0.6, sg = rd() < 0.5 ? -1 : 1, r = (o.biteR ?? 0.3) * w * (0.5 + rd() * 0.8); m.bites.push([s * L, sg * (prof(s) * w + r * 0.45), r, rd() * 9]); }
  if (rd() < (o.spotP ?? 0.2)) for (let k = 0, n = 1 + Math.floor(rd() * (o.spotN ?? 3)); k < n; k++) { const [u, v] = inside(0.8); m.spots.push([u, v, (o.spotR ?? 0.07) * w * (0.4 + rd())]); }
  m.burn = rd() < (o.burnP ?? 0.15) ? (0.3 + rd() * 0.7) * (o.burn ?? 0.12) * w : 0;           // a brown, dried margin or tip
  m.yellow = rd() < (o.yellowP ?? 0.1) ? 0.3 + rd() * 0.6 : 0;                                    // ageing, from the margin in
  m.dirt = rd() < (o.dirtP ?? 0) ? 0.5 + rd() * 0.5 : 0;                                            // rain-splashed soil
  return m;
}
// P: c (albedo), var (mottle), ms (mottle size, units), mid [width, tone, groove], lat {kind, n|sp, ang, w, tone, groove},
// net [cell size, width, tone, groove], pale (vein colour), micro [amp, size], hair (0..1), sp, sh, wax (gloss patchiness),
// tr, trv, rag (margin raggedness, units), teeth [spacing, depth], marks (from damage), tint(c, s, q, e, f) hook,
// step (gradient step, units), sharp (an extra sharp, sparse glint layer for wet or waxy leaves)
function skin(rd, P, L, w) {
  const o1 = rd() * 100, o2 = rd() * 100, seed = (rd() * 1e9) | 0, mk = P.marks || { holes: [], bites: [], spots: [] };
  const pale = P.pale || mul(P.c, 1.5), step = P.step ?? 0.06, F = { mid: 0, lat: 0, net: 0 };
  let cx = NaN, cy = NaN, cpw = 1, cd = 0, cv = 0;
  // a wavy margin: the blade rises and falls along its edge
  const wave = (u, d) => (P.wave ? P.wave[0] * Math.sin(u / P.wave[1] * 6.283 + o1 + 0.8 * NA(u / P.wave[1] + o2, 1)) * Math.pow(Math.max(0, 1 - d / (P.wave[2] ?? 0.45 * w)), 2) : 0);
  // vein strengths at (u, v)
  const veins = (u, v) => {
    const av = Math.abs(v);
    F.mid = P.mid ? line(av, P.mid[0] * (1.25 - 0.5 * u / L)) : 0;
    let lat = 0;
    if (P.lat) {
      const la = P.lat, wob = 0.18 * NC(u * 0.9 / w + o1, v * 0.9 / w);
      if (la.kind === 'arc') { const qq = Math.min(1, av / (w * cpw)); const ph = la.n * (Math.pow(qq, la.p ?? 1) - (la.c ?? 1.1) * u / L) + wob; lat = (la.cos ? Math.pow(0.5 + 0.5 * Math.cos(6.283 * (ph + 0.5)), la.cos) : line(Math.abs(fr(ph) - 0.5) * 2, la.w)) * smooth(0, 0.08, u / L); }
      else if (la.kind === 'palm') { const uu = u + (la.off ?? 0), th = Math.atan2(av, uu), r = Math.hypot(av, uu), ph = th / la.dth + wob * 0.5; lat = line(Math.abs(fr(ph + 0.5) - 0.5) * la.dth * r, la.w * (1.2 - 0.6 * r / L)); }
      else { const ph = (u - av * (la.ang ?? 0.8) - (la.curl ?? 0) * av * av / w) / la.sp + wob; lat = line(Math.abs(fr(ph) - 0.5) * la.sp, la.w) * smooth(la.w, la.w * 3 + 0.02 * L, av); }
    }
    F.lat = lat;
    F.net = P.net ? line(cellEdge(u / P.net[0] + o1, v / P.net[0] + o2, seed) * P.net[0], P.net[1]) : 0;
  };
  const height = (u, v) => {
    veins(u, v);
    let hgt = -(P.mid ? P.mid[2] : 0) * F.mid - (P.lat ? P.lat.groove : 0) * F.lat - (P.net ? P.net[3] : 0) * F.net;
    if (P.micro) hgt += P.micro[0] * NB(u / P.micro[1] + o2, v / P.micro[1] + o1);
    if (P.pucker) hgt += P.pucker[0] * NM(u / P.pucker[1] + o1, v / P.pucker[1]);
    if (P.wave) hgt += wave(u, cd - (Math.abs(v) - Math.abs(cv)));
    return hgt;
  };
  const prep = (q, e) => { if (e.x === cx && e.y === cy) return; cx = e.x; cy = e.y; cd = e.d; cv = e.v; cpw = Math.max(0.05, (e.d + Math.abs(e.v)) / w); veins(e.u, e.v); };
  const out = {
    cut(s, q, e) {
      for (const [hu, hv, hr, ph] of mk.holes) { const dx = e.u - hu, dy = e.v - hv, d2 = dx * dx + dy * dy; if (d2 < hr * hr * 2.2) { const a = Math.atan2(dy, dx), rr = hr * (1 + 0.28 * Math.sin(a * 3 + ph) + 0.15 * Math.sin(a * 5 + ph * 2)); if (d2 < rr * rr) return true; } }
      for (const [bu, bv, br, ph] of mk.bites) { const dx = e.u - bu, dy = e.v - bv, d2 = dx * dx + dy * dy; if (d2 < br * br * 1.7) { const a = Math.atan2(dy, dx), rr = br * (1 + 0.12 * Math.sin(a * 7 + ph) + 0.08 * Math.sin(a * 13 + ph)); if (d2 < rr * rr) return true; } }
      if (P.teeth) { const [tsp, td] = P.teeth, t = fr(e.u / tsp + (e.v > 0 ? 0.5 : 0) + 0.25 * NA(e.u * 0.4 + o1, 3)); if (e.d < td * Math.pow(t, P.teethP ?? 1.6)) return true; }
      if (P.rag && e.d < P.rag * (0.5 + 0.5 * NA(e.u * 2.2 / P.rag * 0.1 + o2, e.v > 0 ? 7 : 13))) return true;
      if (mk.burn && s > 0.8 && e.d < mk.burn * 0.5 * (0.5 + NA(e.u * 3 + o1, 2)) && NB(e.u * 5, e.v * 5 + o2) > 0.3) return true;   // dried bits crumble away
      return false;
    },
    col(s, q, e) {
      prep(q, e);
      const u = e.u, v = e.v;
      let c = mul(P.c, 1 + (P.var ?? 0.06) * NA(u / (P.ms ?? 1) + o1, v / (P.ms ?? 1) + o2) + (P.var2 ?? 0.03) * NB(u / ((P.ms ?? 1) * 0.3) + o2, v / ((P.ms ?? 1) * 0.3)));
      const vs = clamp(F.mid * (P.mid ? P.mid[1] : 0) + (P.lat && P.lat.cos ? Math.pow(F.lat, 12 / P.lat.cos) : F.lat) * (P.lat ? P.lat.tone : 0) + F.net * (P.net ? P.net[2] : 0), -1, 1);
      c = vs >= 0 ? lerp3(c, pale, vs) : mul(c, 1 + vs * 0.5);
      if (P.tint) c = P.tint(c, s, q, e, F);
      // ageing and damage
      if (mk.yellow) { const y = mk.yellow * smooth(0.25, -0.35, e.d / w - 0.3 * NA(u * 0.7 / w + o2, v * 0.7 / w)); if (y > 0) c = lerp3(c, mul(YEL, mix(1, c[1] / YEL[1], 0.5)), clamp(y)); }
      if (mk.burn) { const b = smooth(mk.burn * 1.3, mk.burn * 0.4, e.d - mk.burn * 0.6 * NA(u * 2 / w + o1, v * 2 / w)) * smooth(0.45, 0.85, s + 0.15 * NB(u + o1, v)) * smooth(-0.25, 0.25, NA(u * 1.2 / w + o2, v > 0 ? 5 : 11) + (s - 0.85) * 2); if (b > 0) c = lerp3(c, lerp3(BROWN, STRAW, 0.5 + 0.5 * NB(u * 4, v * 4 + o2)), clamp(b)); }
      for (const [su, sv, sr] of mk.spots) { const d = Math.hypot(u - su, v - sv) / sr; if (d < 2.2) c = d < 1 ? lerp3(c, mul(BROWN, 0.85 + 0.3 * NB(u * 9, v * 9)), 0.85) : lerp3(c, YEL, 0.45 * (2.2 - d) / 1.2); }
      for (const [hu, hv, hr] of mk.holes) { const d = Math.hypot(u - hu, v - hv) / hr; if (d < 1.6) c = lerp3(c, BROWN, 0.55 * (1.6 - d) / 0.6); }   // the healed rim of an old hole
      for (const [bu, bv, br] of mk.bites) { const d = Math.hypot(u - bu, v - bv) / br; if (d < 1.25) c = lerp3(c, mul(c, 0.7), (1.25 - d) * 3); }
      if (mk.dirt) { const n = NA(e.x * 2.7 + o1, e.y * 2.7) + 0.6 * NB(e.x * 6.1, e.y * 6.1 + o2); if (n > 1.05 - 0.25 * mk.dirt * (1 - s)) c = lerp3(c, SOIL, 0.75); }
      if (P.hair) { const n = NC(u * 9 / (P.hairS ?? 0.25) + o2, v * 9 / (P.hairS ?? 0.25)); if (n > 0.35) c = lerp3(c, H('#d8dcc8'), P.hair * (n - 0.35) * 1.6); }
      return c;
    },
    bump(s, q, e) {
      prep(q, e); const st = step, a = (height(e.u, e.v + st) - height(e.u, e.v - st)) / (2 * st), b = (height(e.u + st, e.v) - height(e.u - st, e.v)) / (2 * st);
      veins(e.u, e.v); return [a, b];
    },
    tr(s, q, e) { prep(q, e); return clamp((P.tr ?? 0.5) * (1 - 0.45 * Math.max(F.mid, F.lat) - 0.2 * F.net) * (1 + (P.trv ?? 0.25) * NA(e.u * 0.5 / w + o2, e.v * 0.5 / w + o1)) * (mk.burn && e.d < mk.burn ? 0.4 : 1)); },
    sp(s, q, e) { prep(q, e); const wx = P.wax ?? 0.5, n = 0.5 + 0.5 * NB(e.u / (P.waxS ?? 0.6) + o1, e.v / (P.waxS ?? 0.6) + o2); return (P.sp ?? 0.1) * (1 - wx + wx * n * n * 2) * (1 - 0.5 * F.net) * (mk.burn && e.d < mk.burn ? 0.2 : 1); },
    sh: P.sh ?? 20,
  };
  if (P.dz || P.wave) out.dz = (s, q, e) => (P.dz ? P.dz(s, q, e) : 0) + wave(e.u, e.d);
  if (P.edge) out.edge = P.edge;
  return out;
}

// ---------- leaf form: a real, curled 3D blade (drawn with Scene.sheet) ----------
// The midrib starts at base, heading yaw (on screen) and pitch (up from level); it bends down along its length
// (droop, radians in all), curls at the tip (tipCurl: + up, - under), swings sideways (bend) and twists (twist, plus
// a fixed bank roll0). Across it, the blade's own arc length is integrated through a fold at the midrib (fold: +
// margins up, - margins down), steady cupping (cup, radians per half-width) and a roll of the margin (curl: + up and
// in, - under; acting over the outer curlW of the half-width), so a rolled margin really rolls instead of being drawn
// flat and shaded. wave: [height, wavelength] ripples the margin; crinkle: [height, size] buckles the blade.
// prof(s) is the outline (half-width / w). Returns the Scene.sheet options f and uv; e.u, e.v, e.d are the unrolled
// leaf's own coordinates, as skin() expects.
const NW = vnoise(9105), NK = vnoise(9106);
function bladeForm(o) {
  const [bx, by, bz] = o.base, L = o.L, w = o.w, prof = o.prof, M = 40, ds = L / M, ph = o.seed ?? 0;
  const pitch = o.pitch ?? 0, droop = o.droop ?? 0, tip = o.tipCurl ?? 0, tipAt = o.tipAt ?? 0.65, bend = o.bend ?? 0, twist = o.twist ?? 0, roll0 = o.roll0 ?? 0;
  const fold = o.fold ?? 0, cup = o.cup ?? 0, curl = o.curl ?? 0, curlW = o.curlW ?? 0.35, wave = o.wave, crk = o.crinkle;
  // the midrib, sampled
  const MP = [], MT = [], MS = [], MU = [];
  let x = bx, y = by, z = bz;
  for (let m = 0; m <= M; m++) {
    const s = m / M, phi = pitch + droop * s + tip * Math.pow(smooth(tipAt, 1, s), 1.3), psi = o.yaw + bend * s, rho = roll0 + twist * s;
    const T = [Math.cos(phi) * Math.cos(psi), Math.cos(phi) * Math.sin(psi), Math.sin(phi)], S0 = [-Math.sin(psi), Math.cos(psi), 0];
    const U0 = [T[1] * S0[2] - T[2] * S0[1], T[2] * S0[0] - T[0] * S0[2], T[0] * S0[1] - T[1] * S0[0]], cr = Math.cos(rho), sr = Math.sin(rho);
    MP.push([x, y, z]); MT.push(T); MS.push([S0[0] * cr + U0[0] * sr, S0[1] * cr + U0[1] * sr, S0[2] * cr + U0[2] * sr]); MU.push([U0[0] * cr - S0[0] * sr, U0[1] * cr - S0[1] * sr, U0[2] * cr - S0[2] * sr]);
    x += T[0] * ds; y += T[1] * ds; z += T[2] * ds;
  }
  const lerpv = (A, i, t) => [mix(A[i][0], A[i + 1][0], t), mix(A[i][1], A[i + 1][1], t), mix(A[i][2], A[i + 1][2], t)];
  const f = (s, q) => {
    const fm = Math.min(M - 1e-6, s * M), i = Math.floor(fm), t = fm - i, P = lerpv(MP, i, t), S = lerpv(MS, i, t), U = lerpv(MU, i, t);
    const half = w * prof(s), A = Math.abs(q) * half, n = Math.max(2, Math.ceil(A / (w * 0.08))), da = A / n;
    let lat = 0, up = 0;
    for (let k = 0; k < n; k++) { const a = (k + 0.5) * da, th = fold * smooth(0, 0.3 * w, a) + cup * a / w + curl * smooth(1 - curlW, 1, a / Math.max(half, 1e-6)); lat += Math.cos(th) * da; up += Math.sin(th) * da; }
    if (wave) up += wave[0] * Math.sin(s * L / wave[1] * 6.283 + (q > 0 ? 0 : 2.1) + ph) * Math.pow(Math.abs(q), 2);
    if (crk) up += crk[0] * NK(s * L / crk[1] + ph, q * half / crk[1]) * Math.min(1, Math.abs(q) * 3 + 0.2);
    if (o.lift) up += o.lift(s, q, s * L, q * half);   // any extra relief: (s, q, u, v) -> height (pinnules tilting, pleats)
    const sg = q < 0 ? -1 : 1, zz = P[2] + S[2] * lat * sg + U[2] * up;
    return [P[0] + S[0] * lat * sg + U[0] * up, P[1] + S[1] * lat * sg + U[1] * up, o.floor !== undefined ? Math.max(zz, o.floor + 0.15 * Math.abs(q)) : zz];   // a blade that reaches the ground lies on it
  };
  const uv = (s, q, e) => { const half = w * prof(s); e.u = s * L; e.v = q * half; e.d = (1 - Math.abs(q)) * half; };
  return { f, uv };
}
// draw a leaf: form (bladeForm options) + skin options; the underside, where it shows, is paler and duller, and the
// tissue passes most light at thin margins and in young leaves. o.lt: base transmission; o.fz: hairs.
function drawBlade(sc, form, sk, o = {}) {
  const { f, uv } = bladeForm(form), ppu = sc.ppu, lt0 = o.lt ?? 0.55, fz = o.fz ?? 0, w = form.w;
  const under = o.under || ((c) => { const l = (c[0] + c[1] + c[2]) / 3; return [mix(c[0], l, 0.35) * 1.3 + 0.008, mix(c[1], l, 0.35) * 1.3 + 0.008, mix(c[2], l, 0.35) * 1.3 + 0.01]; });
  return sc.sheet(f, (s, q, e) => (e.back ? under(sk.col(s, q, e)) : sk.col(s, q, e)), {
    ns: o.ns ?? clamp(Math.round(form.L * ppu / 2), 10, 72), nq: o.nq ?? clamp(Math.round(w * ppu / 1.2), 8, 32), uv,
    cut: o.cut ? (s, q, e) => o.cut(s, q, e) || sk.cut(s, q, e) : sk.cut, bump: sk.bump, edge: o.edge, over: o.over,
    lt: (s, q, e) => clamp(lt0 * (sk.tr(s, q, e) / Math.max(0.05, o.trRef ?? 0.5)) * (1 + 0.5 * smooth(0.3 * w, 0, e.d))),
    sp: (s, q, e) => sk.sp(s, q, e) * (e.back ? 0.4 : 1), sh: sk.sh, fz: typeof fz === 'function' ? fz : (s, q, e) => fz * (e.back ? 1.3 : 1),
  });
}
// a dew drop on whatever is at (x, y): a lens. Inside it the leaf shows magnified and richer, the rim goes dark
// where it bends the light away, the sun makes a hard glint toward the upper left and focuses to a bright spot on the
// far side.
function dew(sc, r, x, y, rad) {
  const ci = sc.px(x), cj = sc.py(y), R = rad * sc.ppu; if (ci < 0 || cj < 0 || ci >= sc.W || cj >= sc.H) return;
  const c0 = Math.round(cj) * sc.W + Math.round(ci), z0 = sc.h[c0]; if (z0 < -1e8) return;
  const src = [];
  for (let j = Math.floor(cj - R); j <= Math.ceil(cj + R); j++) for (let i = Math.floor(ci - R); i <= Math.ceil(ci + R); i++) {
    if (i < 0 || j < 0 || i >= sc.W || j >= sc.H) continue; const dx = (i - ci) / R, dy = (j - cj) / R, d2 = dx * dx + dy * dy; if (d2 > 1) continue;
    // refraction: the view through the drop is an inverted, magnified bit of what's under its centre
    const si = Math.round(ci - dx * R * 0.45), sj = Math.round(cj - dy * R * 0.45), sp = Math.max(0, Math.min(sc.n - 1, sj * sc.W + si)) * 3;
    const a = [sc.alb[sp], sc.alb[sp + 1], sc.alb[sp + 2]], rim = d2 > 0.6 ? Math.max(0.3, 1 - (d2 - 0.6) * 1.7) : 1.12;
    src.push([j * sc.W + i, z0 + rad * 0.75 * Math.sqrt(1 - d2), [a[0] * rim, a[1] * rim, a[2] * rim], dx, dy]);
  }
  for (const [p, z, c, dx, dy] of src) {
    if (!sc.put(p, z, c, [0, 0, 1], 0.6, 0.05, 20)) continue;
    const k = p * 3, gl = Math.exp(-(((dx + 0.38) ** 2 + (dy + 0.32) ** 2) / 0.012)) * 6, ca = Math.exp(-(((dx - 0.3) ** 2 + (dy - 0.26) ** 2) / 0.05)) * 0.9;
    sc.em[k] += gl + ca; sc.em[k + 1] += gl + ca * 0.95; sc.em[k + 2] += gl + ca * 0.75;
  }
}
// a thin petiole arching from the ground to a leaf's attachment point
const petiole = (sc, x, y, z, tx, ty, tz, rad, col) => sc.stalk([[x, y, z], [mix(x, tx, 0.4), mix(y, ty, 0.4), mix(z, tz, 0.75) + 0.4], [tx, ty, tz]], (s) => rad * (1 - 0.3 * s), () => col, { tr: 0.55, sp: 0.2 });

// white clover: three leaflets on a petiole, broad at the tip, a pale chevron, fine veins. Every leaf is tilted its own
// way; young leaves are smaller, yellower, thinner and still folded up along the midrib like a half-shut book; old
// ones lie flatter, darker and bluish, worn at the edges and nibbled. Leaves at several heights overlap and shade
// each other green.
function clover(sc, r, x, y, z, o = {}) {
  const n = o.n ?? 3 + Math.floor(r() * 5);
  for (let k = 0; k < n; k++) {
    const a = r() * 6.283, d = r() * 4, [cx, cy] = polar(x, y, a, d), cz = z + 1.2 + r() * 3.2, rd = rng(hash(cx, cy, cz, 1)), age = clamp(r() * 0.8 + rd() * 0.4);
    const L = (3.2 + r() * 1.8) * (o.scale ?? 1) * (age < 0.2 ? 0.75 : 1), young = age < 0.22;
    petiole(sc, x + (r() - 0.5), y + (r() - 0.5), z, cx, cy, cz - 0.1, 0.14, H('#7e9658'));
    const g = age < 0.3 ? lerp3(H('#5a7e30'), H('#426e2e'), age / 0.3) : lerp3(H('#426e2e'), H('#2e5430'), (age - 0.3) / 0.7);
    const chev = r() < 0.65 ? (0.35 + 0.65 * rd()) * (age > 0.85 ? 0.6 : 1) : 0, chs = 0.36 + rd() * 0.1, chw = 0.05 + rd() * 0.05;   // the pale V
    const prof = (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 0.5) * (s > 0.95 ? 0.7 : 1);
    const a1 = r() * 6.283, tilt = (r() - 0.5) * 1.1, tdir = r() * 6.283, dirty = cz < z + 2.2 ? 0.45 : 0.08;
    for (let m = 0; m < 3; m++) {
      const b = a1 + m * 2.094 + (r() - 0.5) * 0.25, lr = rng(hash(cx, cy, m, 2)), w = L * 0.5;
      const sk = skin(lr, {
        c: mul(g, 0.94 + lr() * 0.12), var: 0.07, ms: L * 0.35, var2: 0.04, pale: H('#98b46e'),
        mid: [0.025 * L, 0.14, 0.012], lat: { kind: 'pin', sp: L * (0.085 + lr() * 0.02), ang: 0.65, curl: 0.25, w: 0.018 * L, tone: 0.05, groove: 0.006 }, net: [0.35, 0.03, 0.03, 0.004],
        micro: [0.006, 0.09], sp: 0.06, sh: 16, wax: 0.7, waxS: L * 0.15, tr: 0.5, trv: 0.3, rag: 0.05, step: 0.05,
        marks: damage(lr, L, w, prof, { holeP: 0.12 + age * 0.35, holeN: 3, holeR: 0.06, biteP: 0.05 + age * 0.2, biteR: 0.28, spotP: age * 0.25, spotR: 0.05, burnP: age > 0.7 ? 0.5 : 0.05, burn: 0.14, yellowP: age > 0.75 ? 0.45 : 0, dirtP: dirty }),
        tint: chev ? (c, s, q, e) => {   // a soft whitish chevron with a darker inner edge, its arms running out toward the margin
          const aq = Math.abs(q), pos = chs + 0.3 * aq + 0.04 * NA(e.u * 3, e.v * 3), dv = s - pos;
          if (aq > 0.85 || s < 0.22) return c;
          const band = Math.exp(-(dv * dv) / (chw * chw * 0.6)) * smooth(0.8, 0.55, aq) * chev * (0.75 + 0.25 * NB(e.u * 4, e.v * 4)), dark = dv < 0 ? Math.exp(-((dv + chw * 1.6) ** 2) / (chw * chw * 0.6)) * 0.12 * chev : 0;
          return mul(lerp3(c, H('#a4bc80'), band * 0.32), 1 - dark);
        } : null,
      }, L, w);
      drawBlade(sc, { base: [cx, cy, cz], yaw: b, L, w, prof, seed: lr() * 9, pitch: 0.08 + tilt * Math.cos(b - tdir) + (lr() - 0.5) * 0.25, droop: -0.15 - lr() * 0.25, tipCurl: (lr() - 0.6) * 0.5,
        fold: young ? 0.5 + lr() * 0.5 : 0.02 + lr() * 0.1, cup: (lr() - 0.4) * 0.5, curl: (lr() - 0.45) * 0.45, curlW: 0.25, twist: (lr() - 0.5) * 0.4, crinkle: [0.025, 0.9] },
        sk, { lt: young ? 0.75 : 0.5 - age * 0.15, cut: (s, q) => s > 0.95 && Math.abs(q) < 0.1, edge: [0.12, 0.84] });
    }
    if (o.dew !== false && r() < 0.35) dew(sc, r, cx + (r() - 0.5) * L, cy + (r() - 0.5) * L, 0.35 + r() * 0.35);
  }
  if (r() < 0.25) {   // a flower head: a ball of tiny white florets, the older ones pinkish and drooping
    const [fx, fy] = polar(x, y, r() * 6.283, 2 + r() * 3), fz = z + 5 + r() * 2;
    sc.stalk([[x, y, z], [fx, fy, fz]], () => 0.18, () => H('#9ab86a'), { tr: 0.5 });
    sc.blob([fx, fy, fz - 0.2], 1.1, 1.1, 0.9, [1, 0], () => H('#5a6a3a'), { tr: 0.2, sp: 0.02 });   // the receptacle, deep in the head
    for (let k = 0; k < 70; k++) { const a = r() * 6.283, e = Math.acos(1 - r() * 1.5), d = 1.5; const px = fx + Math.cos(a) * Math.sin(e) * d, py = fy + Math.sin(a) * Math.sin(e) * d, pz = fz + Math.cos(e) * d, old = e > 1.05; sc.blob([px, py, pz - 0.25], 0.36, 0.13, 0.14, [Math.cos(a), Math.sin(a)], (u) => (u < -0.4 ? H('#b8c8a0') : old ? H('#d8b8a8') : H('#f2f0e6')), { tr: 0.8, sp: 0.08 }); }
  }
}
// wood sorrel: three heart-shaped leaflets, each folded down from its midrib like a little tent, drooping from the
// top of a red-tinged stalk; so thin the sun comes straight through them
function sorrel(sc, r, x, y, z, o = {}) {
  const n = o.n ?? 3 + Math.floor(r() * 4), S = o.scale ?? 1;
  for (let k = 0; k < n; k++) {
    const [cx, cy] = polar(x, y, r() * 6.283, r() * 3.5 * S), cz = z + (2.5 + r() * 3.5) * S, L = (3 + r() * 1.4) * S;
    petiole(sc, x, y, z, cx, cy, cz, 0.12, H('#9a7060'));
    const gv = r(), a1 = r() * 6.283, rd = rng(hash(cx, cy, cz, 3)), age = clamp(gv * 0.7 + rd() * 0.4), droopy = rd();
    const g = lerp3(H('#4e7c36'), H('#365e32'), age);
    const prof = (s) => (s < 0.72 ? 0.12 + 0.88 * Math.pow(Math.sin(1.5708 * s / 0.72), 0.9) : Math.sqrt(Math.max(0, 1 - ((s - 0.72) / 0.28) ** 2)));   // obcordate: narrow at the stalk, broad and rounded at the end
    for (let m = 0; m < 3; m++) {
      const b = a1 + m * 2.094 + (rd() - 0.5) * 0.2, lr = rng(hash(cx, cy, m, 4)), w = L * 0.62;
      const sk = skin(lr, {
        c: mul(g, 0.95 + lr() * 0.1), var: 0.06, ms: L * 0.4, pale: desat(H('#9cc07a'), 0.85),
        mid: [0.03 * L, 0.3, 0.012], lat: { kind: 'pin', sp: L * 0.13, ang: 0.5, curl: 0.5, w: 0.018 * L, tone: 0.07, groove: 0.004 },
        micro: [0.004, 0.12], hair: 0.05, hairS: 0.18, sp: 0.05, sh: 12, wax: 0.6, tr: 0.62, trv: 0.35, rag: 0.04, step: 0.05,
        tint: (c, s, q, e) => (age > 0.5 && e.d < 0.12 ? lerp3(c, H('#6a4a4a'), (age - 0.5) * (1 - e.d / 0.12)) : c),
        marks: damage(lr, L, w, prof, { holeP: 0.1 + age * 0.2, holeR: 0.05, biteP: 0.08 + age * 0.15, spotP: age * 0.15, burnP: age > 0.7 ? 0.3 : 0.03, yellowP: age > 0.8 ? 0.4 : 0, dirtP: cz < z + 3.2 ? 0.3 : 0 }),
      }, L, w);
      drawBlade(sc, { base: [cx, cy, cz], yaw: b, L, w, prof, seed: lr() * 9, pitch: -0.1 - droopy * 0.3, droop: -0.3 - droopy * 0.5, fold: -(0.12 + droopy * 0.35 + lr() * 0.15), cup: -0.05, curl: -0.15, twist: (lr() - 0.5) * 0.3 },
        sk, { lt: 0.78, trRef: 0.62, cut: (s, q) => Math.abs(q) < 0.3 && s > 0.86 + 0.14 * Math.pow(Math.abs(q) / 0.3, 1.3), fz: 0.15 });
    }
  }
}
// speedwell: small oval, coarsely toothed, hairy leaves in pairs along creeping stems, cupped and rolled under at the
// margins; now and then a blue flower with a white eye
function speedwell(sc, r, x, y, z) {
  let a = r() * 6.283, px = x, py = y;
  const rs = rng(hash(x, y, z, 5)), g = lerp3(H('#4e7a30'), H('#3e6a2c'), rs());
  for (let k = 0; k < 7 + r() * 6; k++) {
    a += (r() - 0.5) * 0.6; const [nx, ny] = polar(px, py, a, 2.3), nz = z + 0.6 + r() * 0.4;
    sc.stalk([[px, py, nz], [nx, ny, nz]], () => 0.1, () => H('#6a7e42'), { tr: 0.4 });
    const old = k < 2 && rs() < 0.6, tip = k > 8;   // the oldest pairs, near the root, are darker and tattier; the newest small and folded
    for (const sg of [-1, 1]) {
      const lr = rng(hash(nx, ny, sg, 6)), L = (tip ? 1.3 : 2.1) * (0.85 + lr() * 0.3), w = L * 0.58, prof = (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.7)), 0.85) * (1 - 0.15 * s);
      const sk = skin(lr, {
        c: mul(old ? mul(g, 0.8) : tip ? lerp3(g, H('#7a9a40'), 0.4) : g, 0.92 + lr() * 0.16), var: 0.08, ms: 0.5, pale: desat(H('#8aaa62'), 0.8),
        mid: [0.08, 0.15, 0.02], lat: { kind: 'pin', sp: 0.42, ang: 0.6, curl: 0.6, w: 0.06, tone: -0.3, groove: 0.08 },
        pucker: [0.09, 0.2], micro: [0.006, 0.05], hair: 0.05, hairS: 0.12, sp: 0.05, sh: 10, wax: 0.5, tr: 0.5, teeth: [0.4, 0.2], teethP: 0.9, step: 0.035,
        marks: damage(lr, L, w, prof, { holeP: old ? 0.35 : 0.08, holeR: 0.1, biteP: old ? 0.25 : 0.05, biteR: 0.35, spotP: old ? 0.3 : 0.05, burnP: old ? 0.4 : 0.05, yellowP: old ? 0.3 : 0, dirtP: 0.35 }),
      }, L, w);
      drawBlade(sc, { base: [nx, ny, nz], yaw: a + sg * (1.2 + lr() * 0.3), L, w, prof, seed: lr() * 9, pitch: 0.2 + lr() * 0.2, droop: -0.35 - lr() * 0.3, tipCurl: -0.2,
        fold: tip ? 0.6 : 0.1, cup: 0.25, curl: -0.45, curlW: 0.22, twist: (lr() - 0.5) * 0.4, crinkle: [0.04, 0.25] }, sk, { lt: tip ? 0.6 : 0.42, fz: 0.3 });
    }
    if (r() < 0.12) { const fz = nz + 1.2; for (let m = 0; m < 4; m++) { const b = m * 1.571 + r() * 0.2, [tx, ty] = polar(nx, ny, b, 0.95); sc.leaf([nx, ny, fz], [tx, ty, fz + 0.1], m === 0 ? 0.42 : 0.55, (s, q) => { if (s < 0.22) return H('#eef0f4'); const st = Math.abs(fr(q * 2.5 + 0.5) - 0.5) < 0.09 && s < 0.8 ? 0.62 : 1; return mul(lerp3(H('#5a72cc'), H('#3a4eb0'), clamp(s * 0.8 - 0.1)), st); }, { prof: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.5), cup: 0.1, tr: 0.8, sp: 0.06, sh: 14 }); } }
    px = nx; py = ny;
  }
}
// violet: a few heart-shaped, dark, crinkled leaves held up on long stalks, cupped, the tip bowing
function violet(sc, r, x, y, z) {
  for (let k = 0; k < 2 + Math.floor(r() * 3); k++) {
    const a = r() * 6.283, [cx, cy] = polar(x, y, a, 1 + r() * 2.5), cz = z + 3 + r() * 3, L = 5 + r() * 2, yaw = a + (r() - 0.5);
    petiole(sc, x, y, z, cx, cy, cz, 0.15, H('#6a7e4a'));
    const gv = r(), lr = rng(hash(cx, cy, cz, 7)), w = L * 0.5, age = clamp(gv * 0.6 + lr() * 0.5);
    const g = lerp3(H('#3a6432'), H('#2c5028'), age);
    const prof = (s) => (s < 0.32 ? Math.pow(Math.sin(1.5708 * s / 0.32), 0.45) : Math.pow(Math.cos(1.5708 * (s - 0.32) / 0.68), 1.05));   // heart-shaped: the round basal lobes reach back past the stalk
    const sk = skin(lr, {
      c: g, var: 0.07, ms: L * 0.3, pale: desat(H('#6e9258'), 0.8),
      mid: [0.03 * L, 0.2, 0.03], lat: { kind: 'palm', off: -0.12 * L, dth: 0.42, w: 0.02 * L, tone: 0.07, groove: 0.03 },
      net: [0.28, 0.035, 0.04, 0.01], pucker: [0.03, 0.35], micro: [0.002, 0.06], sp: 0.12, sh: 26, wax: 0.8, waxS: 0.7, tr: 0.35, teeth: [0.55, 0.13], teethP: 0.7, step: 0.05,
      marks: damage(lr, L, w, prof, { holeP: 0.2 + age * 0.3, holeN: 4, holeR: 0.05, biteP: 0.15 + age * 0.3, biteR: 0.25, spotP: 0.15 + age * 0.3, spotR: 0.04, burnP: age > 0.6 ? 0.35 : 0.05, yellowP: age > 0.75 ? 0.35 : 0, dirtP: 0.15 }),
    }, L, w);
    drawBlade(sc, { base: [cx - Math.cos(yaw) * L * 0.2, cy - Math.sin(yaw) * L * 0.2, cz - 0.3], yaw, L, w, prof, seed: lr() * 9, pitch: 0.3 + lr() * 0.25, droop: -0.6 - lr() * 0.4, tipCurl: -0.25, fold: 0.12, cup: 0.4 + lr() * 0.3, curl: 0.25, twist: (lr() - 0.5) * 0.4, wave: [0.12, 1.6], crinkle: [0.08, 0.7] },
      sk, { lt: 0.38, trRef: 0.35, cut: (s, q) => s < 0.25 && Math.abs(q) < 0.42 * (1 - s / 0.25) });
  }
}
// sycamore seedling: two long strap-shaped seed leaves, the first true leaves just opening between them, still folded
function sycamore(sc, r, x, y, z) {
  const a = r() * 6.283, h = 3 + r() * 1.5, top = [x, y, z + h], rd = rng(hash(x, y, z, 8));
  sc.stalk([[x, y, z], top], () => 0.22, (s) => lerp3(H('#b06a58'), H('#8aa45a'), s), { tr: 0.6 });
  for (const sg of [0, Math.PI]) {
    const prof = (s) => Math.min(1, Math.sin(Math.PI * Math.pow(s, 0.6)) * 1.6);
    const sk = skin(rd, { c: lerp3(H('#3e6a2a'), H('#4a7230'), rd()), var: 0.1, ms: 1.2, pale: H('#7a9c56'), mid: [0.12, 0.3, 0.02], lat: { kind: 'pin', sp: 0.6, ang: 1.6, w: 0.05, tone: 0.1, groove: 0.012 }, micro: [0.006, 0.08], sp: 0.06, sh: 16, tr: 0.5,
      tint: (c, s) => lerp3(c, desat(H('#6e8c3c'), 0.9), smooth(0.5, 1, s) * 0.35), marks: damage(rd, 5.5, 0.9, prof, { holeP: 0.15, biteP: 0.1, burnP: 0.35, burn: 0.3, spotP: 0.1, dirtP: 0.3 }) }, 5.5, 0.9);
    drawBlade(sc, { base: top, yaw: a + sg, L: 5.5, w: 0.9, prof, seed: rd() * 9, pitch: 0.3, droop: -0.4 - rd() * 0.3, fold: 0.12, cup: 0.25, curl: 0.2, twist: (rd() - 0.5) * 0.6 }, sk, { lt: 0.5 });
  }
  for (const sg of [-1.57, 1.57]) {
    const sk = skin(rd, { c: H('#6e8c3a'), var: 0.08, ms: 0.6, pale: H('#94ac64'), mid: [0.06, 0.25, 0.015], lat: { kind: 'pin', sp: 0.35, ang: 0.7, w: 0.03, tone: 0.12, groove: 0.01 }, hair: 0.1, sp: 0.06, sh: 14, tr: 0.8, teeth: [0.35, 0.1],
      tint: (c, s, q, e) => (e.d < 0.15 ? lerp3(c, H('#9a5a40'), 0.35 * (1 - e.d / 0.15)) : c) }, 2.2, 1.2);
    drawBlade(sc, { base: [x, y, top[2] + 0.2], yaw: a + sg, L: 2.2, w: 1.2, prof: (s) => Math.sin(Math.PI * Math.pow(s, 0.65)) * (1 - 0.15 * s), pitch: 0.45, droop: -0.4, fold: 0.6, cup: 0.2 }, sk, { lt: 0.8, trRef: 0.8, fz: 0.2 });
  }
}
// liverwort (Marchantia): flat, forking green lobes with a dark midline, pores, and cups of gemmae
function liverwort(sc, r, x, y, z) {
  const lobe = (bx, by, a, L, depth) => {
    const [tx, ty] = polar(bx, by, a, L);
    sc.leaf([bx, by, z + 0.25], [tx, ty, z + 0.45], 1.1, (s, q) => { const rib = Math.abs(q) < 0.1 ? 0.62 : 1, edge = Math.abs(q) > 0.82 ? 1.3 : 1, pore = (Math.sin(s * 70) * Math.sin(q * 26)) > 0.55 ? 0.9 : 1; return mul(H('#2a5a20'), rib * edge * pore); },
      { prof: (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.45)), 0.35), cup: -0.1, tr: 0.35, sp: 0.55, sh: 44, cut: (s, q) => s > 0.92 && Math.abs(q) < 0.25 });
    if (depth < 2) for (const d of [-0.5, 0.5]) lobe(tx - Math.cos(a) * 0.5, ty - Math.sin(a) * 0.5, a + d + (r() - 0.5) * 0.3, L * (0.75 + r() * 0.15), depth + 1);
    else if (r() < 0.55) { const [gx, gy] = polar(bx, by, a, L * 0.55); sc.blob([gx, gy, z + 0.4], 0.75, 0.75, 0.55, [1, 0], (u, v) => { const d = u * u + v * v; return d < 0.45 ? (Math.sin(u * 12) * Math.sin(v * 12) > 0.2 ? H('#6a9a3a') : H('#183010')) : H('#3c6a28'); }, { sp: 0.3 }); }
  };
  const a = r() * 6.283; lobe(x, y, a, 3 + r(), 0); if (r() < 0.7) lobe(x, y, a + 2.5 + r(), 2.6, 1);
}
// moss mats: low, dense, small shoots (several kinds, by tint)
function mossmat(sc, r, x, y, z, o = {}) {
  const R = o.R ?? 2.5 + r() * 2.5, tint = o.tint ?? [[1, 1, 1], [1.1, 1.05, 0.7], [0.8, 0.95, 0.85], [1.15, 1.15, 1.1]][Math.floor(r() * 4)];
  for (let k = 0; k < R * R * 3; k++) { const [px, py] = polar(x, y, r() * 6.283, Math.sqrt(r()) * R), d = Math.hypot(px - x, py - y) / R, axis = norm3([(px - x) * 0.25 + (r() - 0.5) * 0.4, (py - y) * 0.25 + (r() - 0.5) * 0.4, 1]); shoot(sc, r, [px, py, z - 0.5 + (1 - d * d) * 1.0], axis, 0.9 + r() * 0.6, { scale: 0.8, deadP: 0.08, tint }); }
}
// --- small animals ---
// the animals live in critters.js; re-exported here so callers can keep using F.worm and the rest
const C = require('./critters');
const { woodlouse, springtails, beetle, centipede, slug, worm, ant, ladybird } = C;
// fine pale roots and a rotting leaf fragment lying on the soil
function litter(sc, r, x, y, z) {
  if (r() < 0.5) { let a = r() * 6.283, px = x, py = y; const pts = []; for (let k = 0; k < 10; k++) { pts.push([px, py, z + 0.05]); a += (r() - 0.5) * 0.8; [px, py] = polar(px, py, a, 0.8); } sc.stalk(pts, () => 0.07, () => H('#c8b494'), { tr: 0.3 }); }
  else { const a = r() * 6.283, [tx, ty] = polar(x, y, a, 3 + r() * 3); sc.leaf([x, y, z + 0.1], [tx, ty, z + 0.3], 1.4 + r(), (s, q) => mul(lerp3(H('#4a2e16'), H('#6a4422'), r()), Math.abs(Math.sin((s * 5 + Math.abs(q)) * 6)) < 0.12 ? 0.75 : 1), { cup: -0.1, tr: 0.2, sp: 0.15, cut: (s, q) => Math.sin(s * 13 + q * 3) > 0.92 }); }
}
module.exports = { skin, damage, cellEdge, hash, desat, bladeForm, drawBlade, clover, sorrel, speedwell, violet, sycamore, liverwort, mossmat, woodlouse, springtails, beetle, centipede, slug, worm, ant, ladybird, litter, dew };
