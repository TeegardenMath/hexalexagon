// The small animals of the garden floor and under the stones: woodlice, springtails, a ground beetle, a centipede,
// a slug, an earthworm, ants and a ladybird; and the pale rootlets they live among. Each animal draws itself at
// (x, y) on a surface at height z: animal(sc, r, x, y, z). rootlet(sc, r, pts, opt) draws one fine root along a path.
//
// The soft ones (worms, slugs, young roots, springtails, legs) scatter light inside: sunlight that enters the lit
// side comes out again on the shadow side and through the thin edges, tinted by the flesh it has passed through.
// The renderer has no subsurface term, so it is written here into the scene's emissive buffer (sc.em) once a body
// is drawn, from each pixel's normal, the sun's direction, the tissue's thickness there and whether the body as a
// whole stands in the sun (a march toward the sun from its top, so a body never shadows its own glow).
'use strict';
const { clamp, mix, smooth, norm3, hex, vnoise, SUN } = require('./core');
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const H = (h) => hex(h);
const polar = (x, y, a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];
const HV = norm3([SUN[0], SUN[1], SUN[2] + 1]), SUNC = [1.0, 0.86, 0.66].map((v) => v * 2.3), SKYC = [0.42, 0.56, 0.86].map((v) => v * 0.5);   // as core.js lights them
const gs = (x) => Math.exp(-x * x);
const hash = (a, b = 0) => { let h = Math.imul((a * 73856093) ^ (b * 19349663), 2654435761); h ^= h >>> 15; return (h >>> 0) / 4294967296; };

// ---------- helpers ----------
// the highest surface within rad of (x, y), or null where nothing is drawn yet
function hAt(sc, x, y, rad = 0.4) {
  let z = -1e9; const ci = Math.round(sc.px(x)), cj = Math.round(sc.py(y)), R = Math.max(1, Math.ceil(rad * sc.ppu)), st = Math.max(1, Math.floor(R / 3));
  for (let j = cj - R; j <= cj + R; j += st) for (let i = ci - R; i <= ci + R; i += st) if (i >= 0 && j >= 0 && i < sc.W && j < sc.H && !sc.occ[j * sc.W + i]) z = Math.max(z, sc.h[j * sc.W + i]);
  return z < -1e8 ? null : z;
}
// where a soft body settles on crumbly ground near (x, y): between the mean and the highest surface within rad
function hBed(sc, x, y, rad, k = 0.5) {
  let t = 0, n = 0, z = -1e9; const ci = Math.round(sc.px(x)), cj = Math.round(sc.py(y)), R = Math.max(1, Math.ceil(rad * sc.ppu)), st = Math.max(1, Math.floor(R / 4));
  for (let j = cj - R; j <= cj + R; j += st) for (let i = ci - R; i <= ci + R; i += st) if (i >= 0 && j >= 0 && i < sc.W && j < sc.H && !sc.occ[j * sc.W + i]) { const h = sc.h[j * sc.W + i]; if (h > -1e8) { t += h; n++; z = Math.max(z, h); } }
  return n ? t / n + k * (z - t / n) : null;
}
// how much sun reaches a point at height z over (x, y): the same soft march toward the sun core.js makes
function sunVis(sc, x, y, z) {
  const l2 = Math.hypot(SUN[0], SUN[1]), dx = SUN[0] / l2, dy = SUN[1] / l2, rise = SUN[2] / l2 / sc.ppu, i0 = sc.px(x), j0 = sc.py(y), maxD = 26 * sc.ppu;
  let v = 1;
  for (let k = 1.5; k < maxD; k += k < 12 ? 1 : 1.6) {
    const X = Math.round(i0 + dx * k), Y = Math.round(j0 + dy * k); if (X < 0 || Y < 0 || X >= sc.W || Y >= sc.H) break;
    const hz = sc.h[Y * sc.W + X], rz = z + rise * k; if (hz > rz) { v = Math.min(v, clamp(1 - (hz - rz) * 7 * sc.ppu / k)); if (v <= 0) return 0; }
  }
  return v;
}
// light scattered inside tissue, written to the emissive buffer of pixel i (whose normal is already set):
// S the colour light takes on passing through, k its strength, thick the tissue's depth there (units), mfp how far
// light travels in it, v the sun on the body. Wrap light carries the terminator round into the shadow side; thin
// places (edges, legs, root hairs) let light straight through.
function scatter(sc, i, S, k, thick, mfp, v, sky = 0.35) {
  const k3 = i * 3, nx = sc.nrm[k3], ny = sc.nrm[k3 + 1], nz = sc.nrm[k3 + 2], nl = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
  const wrap = Math.max(0, (nl + 0.8) / 1.8) - Math.max(0, nl), tr = Math.exp(-thick / mfp);
  const e = v * (wrap * 0.9 + tr * (0.2 + 0.8 * Math.max(0, 0.3 - nl))), s = sky * (0.3 + 0.7 * tr);
  for (let ch = 0; ch < 3; ch++) sc.em[k3 + ch] = k * S[ch] * (SUNC[ch] * e + SKYC[ch] * s);
}
// run fn, returning the pixels it drew; see < 1 lets what was beneath show through (a glassy, half-clear thing)
function record(sc, fn, see = 1) {
  const got = [], had = Object.prototype.hasOwnProperty.call(sc, 'put'), orig = sc.put;
  sc.put = function (i, z, c, ...a) {
    if (see < 1 && z > sc.h[i] && sc.h[i] > -1e8) { const k3 = i * 3; c = [mix(sc.alb[k3], c[0], see), mix(sc.alb[k3 + 1], c[1], see), mix(sc.alb[k3 + 2], c[2], see)]; }
    const ok = orig.call(this, i, z, c, ...a); if (ok) got.push(i); return ok;
  };
  try { fn(); } finally { if (had) sc.put = orig; else delete sc.put; }
  return got;
}
// thin translucent parts (legs, antennae, hairs) drawn as stalks, glowing with colour S
function thin(sc, pts, rad, col, opt, S, k = 0.6, see = 1) {
  const px = record(sc, () => sc.stalk(pts, rad, col, opt), see), m = pts[Math.floor(pts.length / 2)], v = sunVis(sc, m[0], m[1], m[2] + 0.2);
  for (const i of px) scatter(sc, i, S, k, 0.05, 0.25, v, 0.4);
}
// Catmull-Rom through pts, resampled every ~step units
function spline(pts, step) {
  if (pts.length < 2) return pts.slice();
  const out = [], P = (k) => pts[Math.max(0, Math.min(pts.length - 1, k))];
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2), n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let m = 0; m < n; m++) { const t = m / n, t2 = t * t, t3 = t2 * t; out.push([0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3))); }
  }
  out.push(pts[pts.length - 1].slice()); return out;
}
// a smooth winding path of length L setting off along a0, from (x, y) or (mid) centred on it: curvature drifts, so it
// bends like a body, never kinks
function path(r, x, y, L, bend, step, a0, mid) {
  let a = a0, px = 0, py = 0; const k0 = (r() - 0.5) * bend, k1 = (0.5 + r()) * bend, f = 0.25 + r() * 0.3, ph = r() * 6.283, p = [];
  for (let s = 0; s <= L + 1e-6; s += step) { p.push([px, py]); a += (k0 + k1 * Math.sin(s * f + ph)) * step; px += Math.cos(a) * step; py += Math.sin(a) * step; }
  const [mx, my] = mid ? p[Math.floor(p.length / 2)] : [0, 0]; return p.map(([u, v]) => [u - mx + x, v - my + y]);
}

// A soft round body along pts ([x, y, z] centreline): half-width rad(s), height flat(s) times that (a body lying on
// the soil spreads), s 0..1 from the first point. surf(e) dresses each pixel: it reads e.s, e.q (across, -1..1),
// e.u (units along), e.up (0 at the rim, 1 on top), e.x, e.y, and sets e.c (albedo), e.tr, e.sp, e.sh and optionally
// e.ta, e.tb (normal tilt across and along) and e.dz. opt.scat = { S, k, mfp } makes it glow inside;
// opt.halo = [width, darken, sp] wets the ground round it. Returns the resampled centreline.
function tube(sc, pts0, rad, flat, surf, opt = {}) {
  const pts = spline(pts0, opt.step ?? Math.max(0.06, Math.min(0.2, rad(0.5) * 0.6))), n = pts.length, cum = [0];
  for (let k = 1; k < n; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const tot = cum[n - 1] || 1, own = new Map(), e = { c: null }, sc_ = opt.scat, halo = opt.halo, wet = halo ? new Set() : null;
  const vis = sc_ ? pts.map((p, k) => (k % 4 === 0 || k === n - 1 ? sunVis(sc, p[0], p[1], p[2] + rad(cum[k] / tot) * flat(cum[k] / tot) + 0.05) : -1)) : null;
  if (vis) for (let k = 0; k < n; k++) if (vis[k] < 0) vis[k] = vis[k - (k % 4)];
  for (let k = 0; k < n - 1; k++) {
    const a = pts[k], b = pts[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, ln = Math.sqrt(l2) || 1e-6, tx = dx / ln, ty = dy / ln, sx = -ty, sy = tx;
    const s0 = cum[k] / tot, s1 = cum[k + 1] / tot, rr = Math.max(rad(s0), rad(s1)) + (halo ? halo[0] : 0);
    const i0 = Math.max(0, Math.floor(sc.px(Math.min(a[0], b[0]) - rr))), i1 = Math.min(sc.W - 1, Math.ceil(sc.px(Math.max(a[0], b[0]) + rr)));
    const j0 = Math.max(0, Math.floor(sc.py(Math.min(a[1], b[1]) - rr))), j1 = Math.min(sc.H - 1, Math.ceil(sc.py(Math.max(a[1], b[1]) + rr)));
    const slope = (b[2] - a[2]) / ln;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = sc.ux(i) - a[0], Y = sc.uy(j) - a[1]; let u = l2 > 1e-12 ? (X * dx + Y * dy) / l2 : 0;
      if ((u < 0 && k > 0) || (u > 1 && k < n - 2)) continue;   // inner joints belong to the neighbouring segment
      const uc = clamp(u), s = mix(s0, s1, uc), R = rad(s), rx = X - dx * uc, ry = Y - dy * uc, d = Math.hypot(rx, ry);
      if (d > R) { if (wet && d < R + halo[0]) wet.add(j * sc.W + i); continue; }
      const fl = flat(s), q = (rx * sx + ry * sy) / R, up = Math.sqrt(Math.max(0, 1 - (d / R) ** 2));
      e.s = s; e.q = q; e.u = s * tot; e.up = up; e.x = sc.ux(i); e.y = sc.uy(j); e.L = tot; e.ta = 0; e.tb = 0; e.dz = 0; e.tr = 0; e.sp = 0.2; e.sh = 30; e.ex = d / R; e.see = 1;
      surf(e);
      const pi = j * sc.W + i; if (e.see < 1 && sc.h[pi] > -1e8) { const k3 = pi * 3; e.c = [mix(sc.alb[k3], e.c[0], e.see), mix(sc.alb[k3 + 1], e.c[1], e.see), mix(sc.alb[k3 + 2], e.c[2], e.see)]; }   // half-clear: the ground shows through
      const zc = mix(a[2], b[2], uc), z = zc + up * R * fl + e.dz;
      const nn = norm3([rx / R * fl + sx * e.ta + tx * (e.tb - slope * up), ry / R * fl + sy * e.ta + ty * (e.tb - slope * up), up + 0.04]);
      if (sc.put(j * sc.W + i, z, e.c, nn, e.tr, e.sp, e.sh)) own.set(j * sc.W + i, [k, 2 * up * R * fl, Math.fround(z)]);
    }
  }
  if (sc_) for (const [i, [k, th, z]] of own) if (sc.h[i] === z) {
    scatter(sc, i, sc_.S, typeof sc_.k === 'function' ? sc_.k(cum[k] / tot) : sc_.k, th, sc_.mfp, vis[k], sc_.sky ?? 0.35);
    if (opt.sheen) { const k3 = i * 3, hv = Math.max(0, sc.nrm[k3] * HV[0] + sc.nrm[k3 + 1] * HV[1] + sc.nrm[k3 + 2] * HV[2]), w = opt.sheen[0] * vis[k] * Math.pow(hv, opt.sheen[1]); for (let ch = 0; ch < 3; ch++) sc.em[k3 + ch] += SUNC[ch] * w; }   // the broad soft sheen of a wet film
  }
  if (wet) for (const i of wet) if (!own.has(i) && sc.h[i] > -1e8 && !sc.occ[i]) { const k3 = i * 3; sc.alb[k3] *= halo[1]; sc.alb[k3 + 1] *= halo[1]; sc.alb[k3 + 2] *= halo[1]; sc.sp[i] = Math.max(sc.sp[i], halo[2]); sc.sh[i] = Math.max(sc.sh[i], 40); }
  pts.cum = cum; pts.tot = tot; return pts;
}
// a surface over a box: f(x, y) gives { z, c, tr, sp, sh } or null; normals from the height's own slope
function shell(sc, x0, y0, x1, y1, f, g) {
  const e = 0.5 / sc.ppu, px = [];
  for (let j = Math.max(0, Math.floor(sc.py(y0))); j <= Math.min(sc.H - 1, Math.ceil(sc.py(y1))); j++) for (let i = Math.max(0, Math.floor(sc.px(x0))); i <= Math.min(sc.W - 1, Math.ceil(sc.px(x1))); i++) {
    const x = sc.ux(i), y = sc.uy(j), z = f(x, y); if (z === null) continue;
    const zx0 = f(x - e, y), zx1 = f(x + e, y), zy0 = f(x, y - e), zy1 = f(x, y + e);
    const gx = zx0 !== null && zx1 !== null ? (zx1 - zx0) / (2 * e) : 0, gy = zy0 !== null && zy1 !== null ? (zy1 - zy0) / (2 * e) : 0;
    const m = g(x, y, z);
    if (sc.put(j * sc.W + i, z, m.c, norm3([-clamp(gx, -6, 6), -clamp(gy, -6, 6), 1]), m.tr ?? 0, m.sp ?? 0.2, m.sh ?? 30)) px.push([j * sc.W + i, m]);
  }
  return px;
}
// soil crumbs stuck to a body
function crumbsOn(sc, r, pts, rad, n, wet = 0.6) {
  const { crumb, PAL } = require('./soil');
  for (let k = 0; k < n; k++) {   // in little clusters, as they stick in the slime
    const m = Math.floor(r() * (pts.length - 1)), p = pts[m], b = pts[m + 1], R = rad(m / (pts.length - 1)), a = Math.atan2(b[1] - p[1], b[0] - p[0]);
    const [x0, y0] = polar(p[0], p[1], a + Math.PI / 2, (r() - 0.5) * 1.5 * R), col = lerp3(PAL.dry[0], PAL.dry[1], r());
    for (let c = 0; c < 1 + r() * 4; c++) {
      const [x, y] = polar(x0, y0, r() * 6.283, r() * R * 0.5), z = hAt(sc, x, y, 0.03); if (z === null) continue;
      crumb(sc, r, x, y, z - 0.03, 0.035 + r() * 0.06, mul(col, 0.8 + r() * 0.4), wet, 0.5);
    }
  }
}
// ---------- the earthworm ----------
// Lumbricus, seen from above on wet soil: translucent pink-grey flesh over a dark gut, the head end darker and redder
// (the blood vessels show), a swollen pale saddle a quarter of the way back, a slightly flattened tail; fine rings,
// a wet skin with a thin hard highlight running along it, broken by the rings; lying a little sunk into the crumbs,
// one end slipping into a burrow; a few crumbs stuck on.
function worm(sc, r, x, y, z, opt = {}) {
  const a = r() * 6.283, L = opt.len ?? 12 + r() * 5, R = opt.r ?? 0.4 + r() * 0.08, nG = vnoise(Math.floor(r() * 1e6)), rings = Math.round(L * 9.5);
  // its tail still in the burrow at (x, y), the body out along a, head first (index 0)
  const xy = path(r, x, y, L, 0.22, 0.25, a, false).reverse(), dive = r(), headIn = dive < 0.2, tailIn = opt.tailIn ?? true, n = xy.length;
  // sit on the soil: follow its top (smoothed), sunk by a third of the body's height; the burrowing end goes under
  const top = xy.map(([px, py]) => hBed(sc, px, py, R * 1.6, 0.75) ?? z);
  const sm = top.map((_, k) => { let t = 0, w = 0; for (let m = -4; m <= 4; m++) { const q = top[Math.max(0, Math.min(n - 1, k + m))]; t += q; w++; } return t / w; });
  const flat = () => 0.78, sink = R * 0.78 * 0.22;
  const pts = xy.map(([px, py], k) => { const s = k / (n - 1); return [px, py, sm[k] - sink - (tailIn ? smooth(0.84, 1.0, s) : 0) * (R * 4 + 2.5) - (headIn ? smooth(0.12, 0.0, s) : 0) * (R * 4 + 2.5)]; });
  const rad = (s) => R * (0.42 + 0.58 * smooth(0, 0.09, s)) * (1 + 0.12 * smooth(0.17, 0.215, s) * (1 - smooth(0.27, 0.315, s))) * (1 - 0.22 * smooth(0.6, 1, s)) * (s > 0.97 ? Math.sqrt(1 - ((s - 0.97) / 0.03) ** 2) * 0.5 + 0.5 : 1);
  // two kinds: the big red Lumbricus (maroon head end, orange saddle, salmon tail) and the paler lilac-grey field worm
  const red = opt.red ?? r() < 0.55;
  const flesh = red ? lerp3(H('#8a5052'), H('#945a5a'), r()) : lerp3(H('#86707a'), H('#8e767c'), r()), front = red ? H('#4a1c24') : H('#764e5c');
  const gut = red ? H('#3a1a1c') : H('#4a3034'), saddle = red ? lerp3(H('#9a4630'), H('#a4523a'), r()) : lerp3(H('#a07466'), H('#a87e70'), r()), belly = red ? H('#a2685c') : H('#9e8a90');
  const pts2 = tube(sc, pts, rad, flat, (e) => {
    const s = e.s, aq = Math.abs(e.q), cl = smooth(0.18, 0.21, s) * (1 - smooth(0.28, 0.31, s));
    const ring = e.u / L * rings, fr = ring - Math.floor(ring), fur = gs((fr - 0.5) / 0.13) * (1 - cl * 0.85);   // furrow between segments
    // gut: a dark core seen through the flesh, soft-edged, patchy with what it has eaten; strongest behind the saddle
    const gw = 0.42 + 0.08 * nG(e.u * 0.6, 3), g = (1 - smooth(gw * 0.4, gw, aq)) * smooth(0.25, 0.4, s) * (1 - 0.6 * smooth(0.88, 1, s)) * (0.55 + 0.45 * clamp(0.5 + nG(e.u * 1.3, 7)));
    const head = red ? 1 - smooth(0.12, 0.45, s) : 1 - smooth(0.05, 0.3, s), vessel = gs(e.q / 0.12) * (1 - smooth(0.2, 0.7, s)) * 0.5;
    let c = lerp3(flesh, front, head * (red ? 0.95 : 0.7) * (1 - 0.35 * smooth(0.6, 1, aq)));
    c = lerp3(c, gut, g * 0.75 * (1 - cl));
    c = lerp3(c, mul(front, 0.7), vessel * (1 - cl));
    c = lerp3(c, belly, smooth(0.75, 1, aq) * 0.2);
    c = lerp3(c, [c[0] * 0.75, c[1] * 0.45, c[2] * 0.5], smooth(0.45, 1, aq) * 0.7);   // the flanks: seen slantwise through more flesh, deeper and redder
    c = lerp3(c, saddle, cl * (0.55 + 0.2 * (1 - aq)));
    c = mul(c, (1 - 0.14 * gs((fr - 0.5) / 0.08)) * (0.94 + 0.08 * nG(e.u * 4, e.q * 2)));
    // each segment a low ring-bulge: its front half faces forward, its back half back, so the wet highlight breaks into dashes
    e.c = c; e.dz = -0.03 * fur + 0.03 * cl; e.tb = (fr - 0.5) * 0.6 * (1 - 0.75 * cl); e.ta = 0;
    e.tr = 0.18; e.sp = mix(1.8, 0.7, cl) * (1 - 0.5 * fur); e.sh = 130;
  }, { scat: { S: [1.0, 0.32, 0.28], k: (s) => 0.2 * (red ? 0.45 + 0.55 * smooth(0.08, 0.4, s) : 1) * (1 - 0.35 * (smooth(0.25, 0.4, s) * (1 - smooth(0.88, 1, s)))), mfp: 0.28, sky: 0.5 }, halo: [0.15, 0.85, 0.35], sheen: [0.13, 10] });
  crumbsOn(sc, r, pts2, rad, 2 + Math.floor(r() * 4));
  // a burrow's lip where the worm goes in: a ring of loosened crumbs
  const { crumb, PAL } = require('./soil');
  for (const [on, s] of [[tailIn, 0.875], [headIn, 0.1]]) if (on) {   // s: about where the body slips under
    const p = pts2[Math.floor(s * (pts2.length - 1))], bz = hAt(sc, p[0], p[1], 0.8) ?? z;
    const k0 = Math.floor(s * (pts2.length - 1)), dir = s > 0.5 ? -1 : 1;   // spill back over the part still showing
    for (let m = 0; m < 9; m++) {   // soil spilling over the body where it slips in, and a loose ring round the hole
      const q = pts2[Math.max(0, Math.min(pts2.length - 1, k0 + dir * Math.floor(r() * 6)))], over = m < 5;
      const [cx, cy] = polar(q[0], q[1], r() * 6.283, over ? r() * R * 0.9 : R * 1.1 + r() * 0.6), zb = over ? (hAt(sc, cx, cy, 0.05) ?? bz) - 0.12 : bz - 0.35;
      crumb(sc, r, cx, cy, zb, over ? 0.12 + r() * 0.16 : 0.18 + r() * 0.28, lerp3(PAL.wet[1], PAL.moist[1], r()), 0.8, 0.7);
    }
  }
}

// ---------- rootlets ----------
// rootlet(sc, r, pts, opt): one fine root along pts ([x, y, z], z the soil it runs in), from its older end (first
// point) to its growing tip (last point). opt:
//   r       radius at the old end, units (0.07; a hair root 0.03, a feeder root 0.2)
//   age     0 a new white root, glassy and lit from inside, fuzzed with root hairs behind the tip … 1 old, tan, opaque
//   pallor  0 cream … 1 blanched ivory-white (grown in the dark)
//   hairs   root-hair density, 0..1 (default from age); dive 0..1, how much it slips in and out of the soil (0.6)
//   follow  ride the soil already drawn (true; false keeps pts' z exactly). A point the caller sank well below the
//           surface (deeper than 2r + 0.35 under the local mean) is left where it is, so a deliberate dive stays a dive
//   emerge  false to keep the old end above ground (by default it comes up out of the soil over its first 0.6 units)
//   branch  how many lateral roots to grow off the older part (default by length and age)
function rootlet(sc, r, pts0, opt = {}) {
  if (!pts0 || pts0.length < 2) return;
  const age = clamp(opt.age ?? 0.3), pal = clamp(opt.pallor ?? 0.7), R0 = opt.r ?? 0.07, hd = opt.hairs ?? clamp(1.1 - age * 1.3), dive = opt.dive ?? 0.6;
  const nD = vnoise(Math.floor(r() * 1e6)), ph = r() * 50;
  let pts = spline(pts0, 0.25); const n = pts.length; let L = 0; for (let k = 1; k < n; k++) L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  // in and out of the soil: lift it onto the crumbs where it runs over them, sink it in patches (never at the tip)
  let acc = 0;
  pts = pts.map((p, k) => {
    if (k) acc += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]);
    const s = acc / L, top = opt.follow === false ? null : hAt(sc, p[0], p[1], R0 * 1.5 + 0.1);
    const mean = top === null ? null : hBed(sc, p[0], p[1], R0 * 1.5 + 0.3, 0);
    const sunk = top !== null && p[2] < mean - (R0 * 2 + 0.35), base = top === null || sunk ? p[2] : Math.max(p[2], top - R0 * 0.8 - 0.06);   // ride the crumbs, unless sunk on purpose
    const under = Math.max(smooth(0.05, 0.4, nD(acc * 0.32 + ph, 1.7)) * dive, opt.emerge === false ? 0 : smooth(0.6, 0.1, acc)) * (1 - smooth(0.7, 0.92, s));   // the old end comes up out of the soil
    const zd = base - under * (R0 * 1.6 + 0.45);
    return [p[0], p[1], top === null || sunk ? zd : Math.max(zd, mean - R0 * 0.3)];   // under the crumbs (ragged edges), never through the ground beneath them (a clean cut)
  });
  // young tissue is glassy: a white core (the stele) through a clear cortex; old tissue browns and goes opaque
  const ivory = lerp3(H('#b8aa8c'), H('#c4b9a2'), pal), cream = lerp3(H('#a08a68'), H('#ac9e84'), pal), tan = lerp3(H('#8a6a48'), H('#a08868'), pal * 0.5), tipC = H('#b08c58');
  const young = 1 - age, tip = L;
  const rad = (s) => R0 * (1 - 0.45 * s * young) * (s > 0.985 ? 0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - ((s - 0.985) / 0.015) ** 2)) : 1);
  const S = lerp3([1.0, 0.82, 0.55], [1.0, 0.9, 0.72], pal);
  const ctr = tube(sc, pts, rad, () => 0.92, (e) => {
    const toTip = (1 - e.s) * e.L, aq = Math.abs(e.q), y = young * (0.55 + 0.45 * smooth(3, 0.5, toTip)), core = 1 - smooth(0.25, 0.55, aq);
    let c = lerp3(lerp3(cream, tan, age), mul(ivory, mix(0.62, 1.0, core)), y);          // cortex clear, core (the stele) white
    e.see = 1 - y * (1 - core) * 0.7 * smooth(0.1, 0.9, e.ex);                            // young cortex is half clear: the soil shows through its edges
    const capL = Math.max(0.12, R0 * 3.5); c = lerp3(c, tipC, smooth(capL, capL * 0.4, toTip) * (0.4 + 0.5 * young));   // the root cap: a glassy amber point
    const wr = age * (0.5 + 0.5 * Math.sin(e.u * 31 + e.q * 4 + ph)) * Math.sin(e.q * 9 + e.u * 3);   // old bark-like creases
    e.c = mul(c, 0.94 + 0.1 * nD(e.u * 3, e.q * 3) - 0.08 * wr * age); e.ta = 0.25 * wr; e.tb = 0.35 * y * nD(e.u * 9 + ph, 0.5);   // slight unevenness: glints along a wet young root
    e.tr = 0.25 + 0.35 * y; e.sp = mix(0.12, 0.9, y); e.sh = mix(20, 140, y);
  }, { scat: { S, k: (s) => 0.06 + 0.26 * young * (0.6 + 0.4 * s), mfp: mix(0.3, 0.1, age), sky: 0.6 }, step: Math.max(0.04, R0 * 0.5) });
  // root hairs: a fuzz behind the tip, longest a little way back, glassy, running off into the soil
  const hr = Math.max(0.01, 0.42 / sc.ppu), hk = Math.min(1, (R0 * 0.35 / hr) ** 2), cum = ctr.cum, tot = ctr.tot;   // too coarse to draw single hairs? fewer, fainter
  if (hd > 0.02) for (let k = 1; k < ctr.length - 1; k++) {
    const toTip = tot - cum[k], zone = smooth(0.12, 0.6, toTip) * (1 - smooth(2.2 + 2 * young, 4.5 + 3 * young, toTip));
    const per = hd * zone * hk * (cum[k + 1] - cum[k]) * 22; let cnt = Math.floor(per) + (r() < per % 1 ? 1 : 0);
    for (; cnt > 0; cnt--) {
      const p = ctr[k], q = ctr[k + 1], a = Math.atan2(q[1] - p[1], q[0] - p[0]), side = r() < 0.5 ? -1 : 1, b = a + side * (0.7 + r() * 1.5), bend = (r() - 0.5) * 1.4;
      const len = (0.08 + r() * r() * 0.4) * (0.5 + 0.5 * hd) * smooth(0.1, 0.9, toTip), R = rad(cum[k] / tot), cz = p[2] + R * (r() * 1.4 - 0.2);
      const [x1, y1] = polar(p[0], p[1], b, R * 0.85), [x2, y2] = polar(x1, y1, b + bend * 0.5, len * 0.5), [x3, y3] = polar(x2, y2, b + bend, len * 0.5);
      thin(sc, [[x1, y1, cz], [x2, y2, cz - len * 0.2], [x3, y3, cz - len * (0.3 + r() * 0.9)]], () => hr, () => ivory, { tr: 0.5, sp: 0.4, sh: 60 }, S, 0.25, 0.35 * hk + 0.1);
    }
  }
  // laterals off the older part
  const nb = opt.branch ?? (L > 5 && R0 > 0.04 ? Math.floor(L / 5 * (0.3 + age) + r()) : 0);
  for (let b = 0; b < nb; b++) {
    const k = Math.floor((0.1 + r() * 0.5) * ctr.length), p = ctr[k], q = ctr[Math.min(ctr.length - 1, k + 1)], a = Math.atan2(q[1] - p[1], q[0] - p[0]) + (r() < 0.5 ? -1 : 1) * (0.7 + r() * 0.7);
    const bl = 1.5 + r() * Math.min(5, L * 0.4), bp = []; let [bx, by] = [p[0], p[1]], ba = a;
    for (let m = 0; m <= 6; m++) { bp.push([bx, by, p[2]]); ba += (r() - 0.5) * 0.5; [bx, by] = polar(bx, by, ba, bl / 6); }
    rootlet(sc, r, bp, { ...opt, r: R0 * (0.45 + r() * 0.2), age: age * 0.5, branch: 0, follow: opt.follow });
  }
}

// ---------- woodlice ----------
// Oniscus or Porcellio from above: a low oval of seven overlapping armour plates whose back edges ride up over the
// next, flared side plates paler at the rim, a small tail fan with two prongs, a head with eyes and long elbowed
// antennae; leg tips peeping out from under the rim. Oniscus glossy with pale blotches, Porcellio slate and granular.
function woodlouse(sc, r, x, y, z, opt = {}) {
  const a = r() * 6.283, sz = opt.size ?? 0.75 + r() * 0.4, ca = Math.cos(a), sa = Math.sin(a), Lh = 2.2 * sz, B = 1.2 * sz, Hm = 0.62 * sz;
  const onis = r() < 0.5, juv = sz < 0.85 && r() < 0.6, nT = vnoise(Math.floor(r() * 1e6));
  const morph = !onis && r() < 0.15, base = onis ? lerp3(H('#232026'), H('#2a2629'), r()) : morph ? lerp3(H('#32281e'), H('#3a2e22'), r()) : lerp3(H('#1e2028'), H('#26262e'), r()), pale = onis ? H('#7e7468') : H('#4a4a50');   // cool greys: the low sun warms them enough
  const tint = juv ? 0.25 : 0;
  // plate boundaries along un (1 = front): head, 7 pereon plates, 5 small pleon plates, telson
  const cuts = [0.8, 0.62, 0.45, 0.28, 0.12, -0.04, -0.2, -0.36, -0.46, -0.55, -0.63, -0.71, -0.79];
  const seg = (un) => { for (let k = 0; k < cuts.length; k++) if (un > cuts[k]) return [k, k ? cuts[k - 1] : 1.0, cuts[k]]; return [cuts.length, cuts[cuts.length - 1], -1]; };
  const width = (un) => { const w = B * Math.pow(Math.max(0, 1 - un * un), 0.42); return un > 0.8 ? w * (0.8 + 0.2 * smooth(1, 0.8, un)) : un < -0.36 ? w * (un < -0.79 ? 0.42 : 0.7) : w; };
  const g = sunVis(sc, x, y, z + Hm + 0.3), loc = (X, Y) => [((X - x) * ca + (Y - y) * sa) / Lh, -(X - x) * sa + (Y - y) * ca];
  const f = (X, Y) => {
    const [un, v] = loc(X, Y); if (Math.abs(un) >= 1) return null; const w = width(un), q = v / w; if (Math.abs(q) >= 1) return null;
    const [k, f0, f1] = seg(un), t = (f0 - un) / (f0 - f1 || 1);   // t: 0 at the plate's front edge, 1 at its back edge
    const dome = Hm * Math.pow(1 - q * q, 0.55) * Math.pow(Math.max(0, 1 - un * un), 0.25);
    const shingle = k === 0 ? 0 : 0.09 * sz * smooth(0, 1, t) ** 1.5 * (k < 8 ? 1 : 0.6), gran = onis ? 0 : 0.012 * sz * nT(X * 13, Y * 13);
    return z + 0.15 + dome + shingle + gran + (Math.abs(q) > 0.78 ? -0.05 * sz * (Math.abs(q) - 0.78) / 0.22 : 0);
  };
  const px = shell(sc, x - Lh - B, y - Lh - B, x + Lh + B, y + Lh + B, f, (X, Y) => {
    const [un, v] = loc(X, Y), w = width(un), q = v / w, aq = Math.abs(q), [k, f0, f1] = seg(un), t = (f0 - un) / (f0 - f1 || 1);
    let c = base;
    if (onis && k > 0 && k < 8) { const sp = Math.hypot((aq - 0.45 - 0.08 * Math.sin(k * 3.1)) / 0.14, (t - 0.45) / 0.32) + 0.5 * nT(un * 20, q * 9); if (sp < 1) c = lerp3(c, pale, 0.6 * smooth(1, 0.6, sp)); }   // two rows of pale blotches
    else if (morph) c = lerp3(c, H('#5a4430'), clamp(0.3 + nT(X * 9, Y * 9))); else c = mul(c, 0.9 + 0.2 * nT(X * 14, Y * 14));
    c = lerp3(c, pale, smooth(0.8, 0.97, aq) * (k === 0 ? 0.3 : 0.6));        // the pale flared rim
    c = lerp3(c, pale, smooth(0.8, 1, t) * 0.3 * (k > 0 ? 1 : 0));            // each plate's back edge
    c = mul(c, k > 0 ? 0.45 + 0.55 * smooth(0, 0.22, t) : 1);                 // the shadowed groove where it tucks under
    if (k === 0 && aq > 0.55 && aq < 0.85 && un > 0.86 && un < 0.95) c = H('#0c0a0a');   // eyes
    c = lerp3(c, H('#6a625a'), tint);
    return { c, tr: 0.08, sp: onis ? 0.45 : 0.12, sh: onis ? 40 : 14 };
  });
  for (const [i] of px) { const [un, v] = loc(sc.ux(i % sc.W), sc.uy(Math.floor(i / sc.W))), e = smooth(0.8, 1, Math.abs(v) / (width(un) || 1)); if (e > 0) scatter(sc, i, [1.0, 0.8, 0.6], 0.12 * e, 0.05, 0.12, g, 0.2); }   // the thin rim plates let a little light through
  const P = (un, v, dz) => [x + ca * un * Lh - sa * v, y + sa * un * Lh + ca * v, z + dz];
  const legC = lerp3(H('#3a3532'), H('#5a524c'), tint + 0.2);
  for (let k = 0; k < 7; k++) for (const sg of [-1, 1]) {   // seven pairs of leg tips, splayed back and out
    const un = 0.66 - k * 0.15, w = width(un), out = (0.14 + 0.1 * hash(k, sg + 3)) * sz;
    const p0 = P(un, sg * w * 0.7, 0.18), p1 = P(un - 0.03 - k * 0.01, sg * (w + out * 0.5), 0.16), p2 = P(un - 0.06 - k * 0.02, sg * (w + out), 0.02);
    thin(sc, [p0, p1, p2], (s) => 0.06 * sz * (1 - 0.4 * s), () => legC, { tr: 0.3, sp: 0.3, sh: 30 }, [1, 0.82, 0.62], 0.12);
  }
  for (const sg of [-1, 1]) {      // antennae: a stout stalk out to the side, then an elbow and a thin whip forward
    const b0 = a + sg * (0.3 + 0.15 * r()), b1 = b0 + sg * (0.2 + 0.3 * r()), h0 = P(0.97, sg * 0.3 * B, 0.3), h1 = [...polar(h0[0], h0[1], b0, 0.6 * sz), z + 0.4], h2 = [...polar(h1[0], h1[1], b1, 0.4 * sz), z + 0.35], h3 = [...polar(h2[0], h2[1], b1 - sg * 0.25, 0.5 * sz), z + 0.2];
    thin(sc, [h0, h1, h2, h3], (s) => sz * (0.055 - 0.03 * s), (s) => mul(base, 0.85 + 0.2 * Math.abs(Math.sin(s * 14))), { tr: 0.2, sp: 0.3, sh: 30 }, [1, 0.8, 0.6], 0.15);
  }
  for (const sg of [-1, 1]) thin(sc, [P(-0.92, sg * 0.2 * B, 0.2), P(-1.0, sg * 0.26 * B, 0.18), P(-1.06, sg * 0.3 * B, 0.1)], (s) => 0.07 * sz * (1 - 0.6 * s), (s) => lerp3(base, pale, s * 0.6), { tr: 0.2, sp: 0.3 }, [1, 0.85, 0.65], 0.2);
}

// ---------- springtails ----------
// a scatter of springtails, 1–2 mm: slim pale bodies (white Folsomia under stones, pale grey-blue Isotoma) and the odd
// round one, each with two short antennae; soft and faintly translucent.
function springtails(sc, r, x, y, z, opt = {}) {
  const n = opt.n ?? 4 + Math.floor(r() * 7), dark = r() < 0.3;
  for (let k = 0; k < n; k++) {
    const [px, py] = polar(x, y, r() * 6.283, Math.sqrt(r()) * 3), a = r() * 6.283, ax = [Math.cos(a), Math.sin(a)], L = 0.28 + r() * 0.22, round = r() < 0.12;
    const zz = (hAt(sc, px, py, 0.25) ?? z) - 0.02, col = dark ? lerp3(H('#5c6472'), H('#7a8496'), r()) : r() < 0.6 ? lerp3(H('#e6e6ea'), H('#f2f0ea'), r()) : lerp3(H('#aab4c6'), H('#c4ccd8'), r());
    const v = sunVis(sc, px, py, zz + 0.2), S = [0.85, 0.9, 1.0];
    const px1 = record(sc, () => {
      if (round) sc.blob([px, py, zz], L * 0.6, L * 0.55, L * 0.7, ax, (u) => mul(col, 0.9 + 0.1 * u), { tr: 0.35, sp: 0.7, sh: 60 });
      else {
        sc.blob([px, py, zz], L, L * 0.36, L * 0.38, ax, (u, vv) => mul(col, (Math.abs(Math.sin((u + 1) * 7)) < 0.25 ? 0.88 : 1) * (1 - 0.15 * vv * vv)), { tr: 0.35, sp: 0.6, sh: 60 });
        sc.blob([px + ax[0] * L * 1.05, py + ax[1] * L * 1.05, zz], L * 0.3, L * 0.3, L * 0.3, ax, () => mul(col, 0.95), { tr: 0.3, sp: 0.5, sh: 50 });
      }
    });
    for (const i of px1) scatter(sc, i, S, dark ? 0.08 : 0.3, 0.1, 0.25, v, 0.5);
    const hx = px + ax[0] * L * (round ? 0.6 : 1.3), hy = py + ax[1] * L * (round ? 0.6 : 1.3), hr = Math.max(0.012, 0.5 / sc.ppu);
    for (const sg of [-1, 1]) thin(sc, [[hx, hy, zz + L * 0.3], [...polar(hx, hy, a + sg * 0.5, L * 0.5), zz + L * 0.35], [...polar(hx, hy, a + sg * 0.6, L * 0.9), zz + L * 0.2]], () => hr, () => mul(col, 0.8), { tr: 0.4, sp: 0.3 }, S, 0.3);
  }
}

// ---------- ground beetle ----------
// a Pterostichus-like carabid: black and glossy, grooved wing cases with a faint violet sheen at the margin, a squarish
// pronotum with a midline, a small head with jaws and eyes, beaded antennae and long jointed legs.
function beetle(sc, r, x, y, z) {
  const a = r() * 6.283, ca = Math.cos(a), sa = Math.sin(a), blk = H('#121014'), sheen = H('#1e1c2a');
  const P = (u, v, dz = 0) => [x + ca * u - sa * v, y + sa * u + ca * v, z + dz], loc = (X, Y) => [(X - x) * ca + (Y - y) * sa, -(X - x) * sa + (Y - y) * ca];
  const gz = hAt(sc, x, y, 2.5) ?? z;
  // legs first, under everything: femur out, tibia down to the ground, tarsus
  for (const [u0, ang] of [[0.85, 0.75], [0.15, 1.45], [-0.25, 2.3]]) for (const sg of [-1, 1]) {
    const j = (r() - 0.5) * 0.25, b = a + sg * (ang + j), o = P(u0, sg * 0.5, 0.45);
    const k1 = [...polar(o[0], o[1], b, 0.85), z + 0.75], k2 = [...polar(k1[0], k1[1], b + sg * (ang > 2 ? 0.25 : ang < 1 ? -0.35 : 0.15), 1.0), gz + 0.12], k3 = [...polar(k2[0], k2[1], b + sg * (ang > 2 ? 0.35 : ang < 1 ? -0.5 : 0.3), 0.55), gz + 0.04];
    sc.stalk([o, k1], (s) => 0.15 - 0.04 * s, () => blk, { sp: 0.9, sh: 70 }); sc.stalk([k1, k2], (s) => 0.085 - 0.02 * s, () => blk, { sp: 0.7, sh: 60 }); sc.stalk([k2, k3], () => 0.05, () => H('#1c1820'), { sp: 0.5 });
  }

  // elytra: u -2.2..0.25, a truncated oval; striae as grooves
  shell(sc, x - 4, y - 4, x + 4, y + 4, (X, Y) => {
    const [u, v] = loc(X, Y);
    if (u < 0.25 && u > -3.0) { const un = (u + 1.2) / 1.8, w = 1.0 * Math.sqrt(Math.max(0, 1 - Math.max(0, -un) ** 2.2 * 1.0)) * (u > 0 ? 1 - (u / 0.25) * 0.05 : 1); if (Math.abs(v) < w) { const q = v / w, st = Math.abs(Math.sin(q * 4.5 * Math.PI)); return z + 0.3 + 0.85 * Math.sqrt(1 - q * q) * Math.sqrt(Math.max(0, 1 - Math.max(0, -un - 0.2) ** 2)) - 0.025 * gs(st / 0.18) - (Math.abs(q) < 0.02 ? 0.03 : 0); } }
    if (u >= 0.3 && u < 1.45) { const t = (u - 0.3) / 1.15, w = 0.95 * (0.88 + 0.12 * Math.sin(t * Math.PI)) * (t < 0.12 ? 0.85 + t * 1.2 : 1); if (Math.abs(v) < w) { const q = v / w; return z + 0.3 + 0.7 * Math.pow(1 - q * q, 0.4) * (0.9 + 0.1 * Math.sin(t * Math.PI)) - (Math.abs(q) < 0.04 ? 0.03 : 0) + (Math.abs(q) > 0.85 ? 0.04 : 0); } }
    if (u >= 1.5 && u < 2.3) { const t = (u - 1.5) / 0.8, w = 0.62 * Math.sqrt(Math.max(0, 1 - ((t - 0.4) / 0.62) ** 2)); if (Math.abs(v) < w) return z + 0.3 + 0.5 * Math.sqrt(1 - (v / w) ** 2); }
    if (u >= 2.2 && u < 2.75) { for (const sg of [-1, 1]) { const t = (u - 2.2) / 0.55, cv = sg * (0.32 - 0.3 * t * t); if (Math.abs(v - cv) < 0.1 * (1 - t * 0.7)) return z + 0.45; } }   // jaws
    return null;
  }, (X, Y) => { const [u, v] = loc(X, Y), el = u < 0.25, rim = el ? smooth(0.85, 1.05, Math.abs(v)) : 0, eye = u > 1.55 && u < 1.85 && Math.abs(v) > 0.42; return { c: eye ? H('#2a2620') : lerp3(blk, sheen, rim * 0.8), sp: eye ? 0.6 : 1.1, sh: el ? 70 : 90 }; });
  // antennae: eleven beads, curving out and forward
  for (const sg of [-1, 1]) { const pp = []; for (let k = 0; k <= 11; k++) { const t = k / 11; pp.push(P(2.1 + t * 2.0, sg * (0.4 + t * 0.9 + t * t * 0.4), 0.7 - t * 0.3)); } sc.stalk(pp, (s) => 0.07 * (0.75 + 0.25 * Math.abs(Math.sin(s * 11 * Math.PI))), () => H('#1a1614'), { sp: 0.5, sh: 40 }); }
}

// ---------- centipede ----------
// Lithobius: flat, glossy chestnut-amber, fifteen leg-bearing segments whose plates alternate long and short, a broad
// head with beaded antennae and dark-tipped poison claws, fifteen pairs of pale amber legs (translucent), the last pair
// long and trailing.
function centipede(sc, r, x, y, z) {
  const a = r() * 6.283, L = 7.5 + r() * 2, R = 0.5, xy = path(r, x, y, L, 0.35, 0.2, a, false).reverse(), n = xy.length;   // from (x, y) along a, head first
  const top = xy.map(([px, py]) => hAt(sc, px, py, 0.6) ?? z), pts = xy.map(([px, py], k) => { let t = 0; for (let m = -5; m <= 5; m++) t += top[Math.max(0, Math.min(n - 1, k + m))]; return [px, py, t / 11 - 0.08]; });
  // segment boundaries: head 0–0.08, then 15 trunk plates alternating long and short
  const B = [0, 0.085]; for (let k = 0; k < 15; k++) B.push(B[B.length - 1] + (0.915 / 11.25) * (k % 2 ? 0.55 : 0.95) * (k > 12 ? 0.8 : 1));
  const sc_ = 1 / B[B.length - 1]; for (let k = 0; k < B.length; k++) B[k] *= sc_;
  const segOf = (s) => { for (let k = 1; k < B.length; k++) if (s < B[k]) return [k - 1, (s - B[k - 1]) / (B[k] - B[k - 1])]; return [B.length - 2, 1]; };
  const amber = lerp3(H('#3a2418'), H('#44291a'), r()), dark = H('#22140c'), light = H('#6a4228'), headC = H('#52281a');
  const rad = (s) => { const [k, t] = segOf(s); return R * (k === 0 ? 0.88 + 0.12 * Math.sin(t * Math.PI) : (0.86 + 0.14 * Math.sin(t * Math.PI)) * (1 - 0.35 * smooth(0.75, 1, s))) * (s < 0.02 ? 0.85 : 1); };
  const ctr = tube(sc, pts, rad, () => 0.42, (e) => {
    const [k, t] = segOf(e.s), aq = Math.abs(e.q), edge = Math.min(t, 1 - t);
    let c = k === 0 ? headC : k < 3 ? lerp3(headC, amber, 0.5) : amber;
    c = lerp3(c, light, smooth(0.7, 0.98, aq) * 0.5);       // thin flanges glow paler
    c = mul(c, 0.85 + 0.15 * smooth(0.0, 0.5, aq));         // the dark midline
    c = mul(c, (0.75 + 0.25 * smooth(0, 0.12, edge)) * (k > 0 && k % 2 ? 1.05 : 1));
    if (k === 0 && e.s > 0.035 && e.s < 0.06 && aq > 0.5 && aq < 0.8) c = H('#140806');   // eye clusters
    e.c = c; e.tb = (t < 0.15 ? -0.25 : t > 0.85 ? 0.2 : 0) * (k > 0 ? 1 : 0); e.dz = -0.03 * (1 - smooth(0, 0.1, edge)); e.tr = 0.15; e.sp = 1.1; e.sh = 110;
  }, { scat: { S: [1.0, 0.45, 0.15], k: 0.1, mfp: 0.15, sky: 0.3 }, step: 0.1 });
  const at = (s) => { const k = Math.min(ctr.length - 2, Math.floor(s * (ctr.length - 1))), p = ctr[k], q = ctr[k + 1]; return [p, Math.atan2(q[1] - p[1], q[0] - p[0])]; };
  const legC = lerp3(H('#4a3426'), H('#543c2c'), r()), S = [1.0, 0.55, 0.2];
  for (let k = 1; k <= 15; k++) for (const sg of [-1, 1]) {
    const s = (B[k] + B[k + 1]) / 2, [p, d] = at(Math.min(0.995, s)), last = k === 15, w = rad(s);
    const bk = last ? 2.7 : 1.4 + 0.4 * (k / 15) + (r() - 0.5) * 0.3, len = last ? 1.9 : 0.85 + 0.15 * (k / 15);
    const p0 = [...polar(p[0], p[1], d + sg * Math.PI / 2, w * 0.6), p[2] + 0.1], p1 = [...polar(p0[0], p0[1], d + sg * (bk - 0.15), len * 0.5), p[2] + 0.35], p2 = [...polar(p1[0], p1[1], d + sg * (bk + (last ? 0.05 : 0.35)), len * 0.55), (hAt(sc, p1[0], p1[1], 0.3) ?? p[2]) - 0.02];
    thin(sc, [p0, p1, p2], (q) => 0.055 * (1 - 0.45 * q) * (last ? 1.1 : 1), (q) => lerp3(legC, mul(legC, 1.25), q), { tr: 0.45, sp: 0.6, sh: 60 }, S, 0.25);
  }
  const [h, d] = at(0.0);
  for (const sg of [-1, 1]) {     // antennae: ~20 beads, curving outward
    const pp = []; for (let m = 0; m <= 10; m++) { const t = m / 10; pp.push([...polar(h[0], h[1], d + Math.PI + sg * (0.3 + 0.5 * t), 0.2 + t * 2.3), h[2] + 0.3 - t * 0.25]); }
    thin(sc, pp, (s) => 0.05 * (1 - 0.4 * s) * (0.8 + 0.2 * Math.abs(Math.sin(s * 20 * Math.PI))), () => mul(legC, 0.9), { tr: 0.3, sp: 0.6, sh: 60 }, S, 0.2);
    const f0 = [...polar(h[0], h[1], d + Math.PI + sg * 0.9, 0.3), h[2] + 0.2], f1 = [...polar(f0[0], f0[1], d + Math.PI + sg * 0.2, 0.35), h[2] + 0.2], f2 = [...polar(f1[0], f1[1], d + Math.PI - sg * 0.9, 0.25), h[2] + 0.15];
    sc.stalk([f0, f1, f2], () => 0.09, (s) => lerp3(dark, H('#140806'), smooth(0.5, 1, s)), { sp: 0.9, sh: 80 });   // poison claws
  }
}

// ---------- slug ----------
// a young Arion/Deroceras: a soft wet body, the mantle a raised shield over the front third finely ridged like a
// thumbprint with the breathing pore on the right, the back behind it in rows of long tubercles, mottled grey-brown
// with darker bands, the foot fringe paler and translucent; two eye stalks with dark eye-knobs, two short feelers;
// a sheen of slime round it.
function slug(sc, r, x, y, z) {
  const a = r() * 6.283, L = 7 + r() * 2.5, R = 0.95, xy = path(r, x, y, L, 0.18, 0.2, a, true).reverse(), n = xy.length, nM = vnoise(Math.floor(r() * 1e6)), nM2 = vnoise(Math.floor(r() * 1e6));
  const top = xy.map(([px, py]) => hAt(sc, px, py, 0.8) ?? z), pts = xy.map(([px, py], k) => { let t = 0; for (let m = -6; m <= 6; m++) t += top[Math.max(0, Math.min(n - 1, k + m))]; return [px, py, t / 13 - 0.25]; });
  const ari = r() < 0.4, base = ari ? lerp3(H('#3a3029'), H('#463a30'), r()) : lerp3(H('#463e34'), H('#4e463a'), r()), dark = H('#1e1812'), fringe = ari ? H('#8a6438') : H('#8a7e6a'), mantleC = lerp3(base, ari ? H('#2e2620') : H('#54483c'), 0.4);
  const ms0 = 0.06, ms1 = 0.4, pore = r() < 0.5 ? 1 : -1;
  const rad = (s) => R * (0.7 + 0.3 * smooth(0, 0.12, s)) * (1 - 0.82 * smooth(0.5, 1, s) ** 1.4) * (s < 0.02 ? 0.85 : 1);
  tube(sc, pts, rad, (s) => 0.62 + 0.15 * smooth(ms0, ms0 + 0.03, s) * (1 - smooth(ms1 - 0.03, ms1, s)), (e) => {
    const s = e.s, aq = Math.abs(e.q), inM = s > ms0 && s < ms1, mt = (s - ms0) / (ms1 - ms0);
    const band = (ari ? 1 : 0.3) * gs((aq - 0.55) / 0.14), mot = nM(e.u * 2.2, e.q * 3), fleck = nM2(e.u * 7, e.q * 6);
    const net = ari ? 0 : smooth(0.1, 0.02, Math.abs(nM2(e.u * 5, e.q * 4.5))) * 0.55;   // Deroceras's dark network of flecks
    let c = lerp3(base, dark, clamp(band * 0.55 + Math.max(0, mot) * 0.35 + (fleck > 0.5 ? 0.3 : 0) + net));
    let ta = 0, tb = 0, dz = 0;
    if (inM) {
      // the mantle: concentric ridges round a centre a little behind its middle; a lip at its edge
      const cu = (mt - 0.6) * 2.2, cv = e.q * 1.3, rr = Math.hypot(cu, cv), rid = Math.sin(rr * 30), ed = Math.min(mt, 1 - mt, (1 - aq) * 0.5);
      c = mul(lerp3(mantleC, dark, clamp(band * 0.5 + Math.max(0, mot) * 0.45 + (fleck > 0.5 ? 0.3 : 0) + net * 0.6)), 1 + 0.05 * rid);
      ta = 0.05 * rid * (cv / (rr || 1)); tb = 0.05 * rid * (cu / (rr || 1)); dz = 0.06 + 0.015 * rid - 0.05 * (1 - smooth(0, 0.05, ed));
      const pd = Math.hypot((mt - 0.72) * 3, (e.q - pore * 0.62) * 2.4); if (pd < 0.14) { c = mul(dark, 0.6); dz -= 0.04; } else if (pd < 0.22) c = lerp3(c, fringe, 0.4);
      if (ed < 0.02) c = mul(c, 0.7);
    } else if (s > ms1) {
      // tubercles: long grooved lozenges in rows, slanting back from the midline
      const gu = e.u * 3.2 + aq * 3.5, gv = e.q * 7.5, cell = Math.sin(gu) * Math.sin(gv);
      ta = 0.25 * Math.cos(gv) * Math.sin(gu) * Math.sign(e.q || 1); tb = 0.2 * Math.cos(gu) * Math.sin(gv); dz = 0.025 * cell;
      c = mul(c, 0.86 + 0.14 * clamp(cell + 0.5)); if (aq < 0.08 && s > 0.75) { c = mul(c, 1.15); dz += 0.04; }   // the keel
    } else { const gv = e.q * 9 + e.u * 6; ta = 0.15 * Math.cos(gv); c = mul(c, 0.9 + 0.1 * Math.sin(gv)); }   // the head, finely grooved
    c = lerp3(c, fringe, smooth(0.86, 1, aq) * 0.75);
    e.c = c; e.ta = ta; e.tb = tb; e.dz = dz; e.tr = 0.25; e.sp = 1.0; e.sh = 160;
  }, { scat: { S: [1.0, 0.72, 0.5], k: 0.12, mfp: 0.3, sky: 0.4 }, halo: [0.35, 0.82, 0.5], sheen: [0.04, 14], step: 0.12 });
  // the head end's tentacles: upper pair long with dark eye-knobs, lower pair short
  const h = pts[0], q = pts[3], d = Math.atan2(h[1] - q[1], h[0] - q[0]), hz = h[2] + R * 0.6;
  for (const sg of [-1, 1]) {
    const l = 0.9 + r() * 0.4, a = d + sg * (0.3 + r() * 0.15), p0 = [...polar(h[0], h[1], d + sg * 0.6, R * 0.35), hz], p1 = [...polar(p0[0], p0[1], a, l * 0.6), hz + 0.35], p2 = [...polar(p1[0], p1[1], a + sg * 0.1, l * 0.4), hz + 0.55];
    thin(sc, [p0, p1, p2], (s) => 0.085 * (1 - 0.3 * s), (s) => lerp3(mul(base, 0.85), mul(base, 0.6), s), { tr: 0.4, sp: 1.0, sh: 90 }, [1, 0.7, 0.45], 0.3);
    sc.blob([p2[0], p2[1], p2[2]], 0.1, 0.1, 0.1, [1, 0], (u, v) => (Math.hypot(u, v) < 0.6 ? H('#141010') : mul(base, 0.6)), { sp: 1.2, sh: 120 });
    const l0 = [...polar(h[0], h[1], d + sg * 1.0, R * 0.45), hz - 0.2], l1 = [...polar(l0[0], l0[1], d + sg * 0.8, 0.3), hz - 0.25];
    thin(sc, [l0, l1], () => 0.06, () => mul(base, 0.9), { tr: 0.4, sp: 0.9, sh: 80 }, [1, 0.7, 0.45], 0.3);
  }
}

function ant(sc, r, x, y, z) {
  const a = r() * 6.283, ax = [Math.cos(a), Math.sin(a)], P = (t) => [x + ax[0] * t, y + ax[1] * t, z + 0.35];
  for (const [t, ra, rb] of [[-0.9, 0.55, 0.42], [0, 0.42, 0.24], [0.75, 0.34, 0.32]]) sc.blob(P(t), ra, rb, rb, ax, () => H('#20140c'), { sp: 0.9, sh: 80 });
  for (const t of [-0.15, 0.05, 0.25]) for (const sg of [-1, 1]) { const b = a + sg * (1.2 + t), o = P(t); sc.stalk([[o[0], o[1], z + 0.35], [o[0] + Math.cos(b) * 0.7, o[1] + Math.sin(b) * 0.7, z + 0.45], [o[0] + Math.cos(b + sg * 0.5) * 1.2, o[1] + Math.sin(b + sg * 0.5) * 1.2, z]], () => 0.05, () => H('#20140c')); }
}
function ladybird(sc, r, x, y, z) {
  const a = r() * 6.283, ax = [Math.cos(a), Math.sin(a)], spots = [[-0.35, -0.45], [-0.35, 0.45], [0.25, -0.5], [0.25, 0.5], [-0.75, 0]];
  sc.blob([x, y, z + 0.1], 1.05, 0.88, 0.75, ax, (u, v) => (Math.abs(v) < 0.04 || spots.some(([su, sv]) => (u - su) ** 2 + (v - sv) ** 2 < 0.05) ? H('#141010') : H('#c01a12')), { sp: 1.4, sh: 120 });
  sc.blob([x + ax[0] * 1.05, y + ax[1] * 1.05, z + 0.1], 0.42, 0.5, 0.4, ax, (u, v) => (Math.abs(v) > 0.45 && u > -0.2 ? H('#efe8da') : H('#141010')), { sp: 0.6, sh: 60 });
}
module.exports = { woodlouse, springtails, beetle, centipede, slug, worm, ant, ladybird, rootlet, tube, scatter };
