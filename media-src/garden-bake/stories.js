// The set-pieces of the lifted-stone hollows (see under.js). Each takes the hollow's context:
//   c.sc, c.r            the scene and its random stream
//   c.pts                the hollow's outline; c.inPoly(x, y), c.edgeDist(x, y)
//   c.floorZ(x, y)       the floor's height (tunnels and pits already cut into it)
//   c.inside(m) → [x, y] a random point at least m units in from the edge; c.at(m) → [x, y, z]
//   c.grooves            tunnel segments [ax, ay, bx, by, width]; c.pits: [x, y, radius]; c.nest: [x, y, r] or null
//   c.rooms              ants' chambers [x, y, r, angle, aspect]; c.roots: the pale roots under.js laid (or null)
//   c.has(...stories)    whether this hollow's story is one of those; c.wet: 0 (dry) … 1 (sodden); c.wetAt(x, y)
//   c.soil               the soil's name (loam, sodden, clay, gley, sandy, humus, dry, crumbly)
// One story per hollow, read at a glance at 1× (a hollow is ~110 px there, ~1.15 px a unit; 1 unit ≈ 3 mm), with
// the detail for a closer look. Sizes are true to life: a Lasius cocoon 4 mm, an Arion egg 5 mm, a woodlouse 12 mm.
// Each piece leaves sc.storyFocus = [x, y, r] (where the story is) for specimen crops.
'use strict';
const { clamp, mix, smooth, hex, norm3, vnoise, fbm } = require('./core');
const F = require('./flora');
let C = {}; try { C = require('./critters'); } catch (e) { /* flora re-exports them */ }
const { crumb } = require('./soil');
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const polar = (x, y, a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];
const TAU = Math.PI * 2;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// a random stream whose first draw is fixed: the critters take their heading from their first draw
const aim = (r, a) => { let first = true; return () => { if (first) { first = false; return (((a / TAU) % 1) + 1) % 1; } return r(); }; };
const crit = (k) => C[k] || F[k];
// how far a point lies toward the lit side: the sun is low in the upper left, so the wall there shades the floor below
// it and the lower right of a hollow is in full light; a story's focus goes where it can be seen
const lit = (x, y) => clamp((x + y) / 70 + 0.5);
// the best of n random spots at least m in from the edge, by score(x, y)
const best = (c, m, n, score) => { let b = null; for (let t = 0; t < n; t++) { const [x, y] = c.inside(m), v = score(x, y); if (!b || v > b[2]) b = [x, y, v]; } return b; };

// ---------- pixel helpers ----------
const pix = (sc, x, y) => { const i = Math.floor(sc.px(x)), j = Math.floor(sc.py(y)); return i < 0 || j < 0 || i >= sc.W || j >= sc.H ? -1 : j * sc.W + i; };
const topZ = (sc, x, y, d = -5) => { const p = pix(sc, x, y); return p < 0 || sc.h[p] < -1e8 ? d : sc.h[p]; };
const albAt = (sc, x, y) => { const p = pix(sc, x, y); return p < 0 ? [0.03, 0.02, 0.015] : [sc.alb[p * 3], sc.alb[p * 3 + 1], sc.alb[p * 3 + 2]]; };
const box = (sc, x0, y0, x1, y1) => [Math.max(0, Math.floor(sc.px(x0))), Math.max(0, Math.floor(sc.py(y0))), Math.min(sc.W - 1, Math.ceil(sc.px(x1))), Math.min(sc.H - 1, Math.ceil(sc.py(y1)))];

// a thin translucent coat laid over whatever is already there (felt, film, dust): dens(x, y, i, j) is its cover 0…1;
// the surface keeps its own relief (normals flattened a little), takes the coat's colour, and rises by lift
function coat(sc, x0, y0, x1, y1, dens, col, o = {}) {
  const [i0, j0, i1, j1] = box(sc, x0, y0, x1, y1), lift = o.lift ?? 0.04, flat = o.flat ?? 0.3, tr = o.tr ?? 0.3, sp = o.sp ?? 0.04, sh = o.sh ?? 12;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const p = j * sc.W + i; if (sc.h[p] < -1e8 || sc.occ[p]) continue;
    const x = sc.ux(i), y = sc.uy(j); let a = dens(x, y, i, j); if (!(a > 0.004)) continue; a = Math.min(1, a);
    const c = typeof col === 'function' ? col(x, y, a) : col, k = p * 3;
    sc.alb[k] = mix(sc.alb[k], c[0], a); sc.alb[k + 1] = mix(sc.alb[k + 1], c[1], a); sc.alb[k + 2] = mix(sc.alb[k + 2], c[2], a);
    const f = 1 - a * flat, n = norm3([sc.nrm[k] * f, sc.nrm[k + 1] * f, sc.nrm[k + 2]]); sc.nrm[k] = n[0]; sc.nrm[k + 1] = n[1]; sc.nrm[k + 2] = n[2];
    sc.h[p] += lift * a; sc.tr[p] = mix(sc.tr[p], tr, a); sc.sp[p] = mix(sc.sp[p], sp, a); sc.sh[p] = mix(sc.sh[p], sh, a);
  }
}
// a density field over a box of the scene's pixels, built from soft lines and dots, then laid as a coat
function field(sc, x0, y0, x1, y1) {
  const [i0, j0, i1, j1] = box(sc, x0, y0, x1, y1), W = i1 - i0 + 1, H = j1 - j0 + 1, D = new Float32Array(Math.max(1, W * H));
  const add = (ax, ay, bx, by, w, amt, max = false) => {
    const [a0, b0, a1, b1] = box(sc, Math.min(ax, bx) - w, Math.min(ay, by) - w, Math.max(ax, bx) + w, Math.max(ay, by) + w);
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    for (let j = Math.max(b0, j0); j <= Math.min(b1, j1); j++) for (let i = Math.max(a0, i0); i <= Math.min(a1, i1); i++) {
      const X = sc.ux(i) - ax, Y = sc.uy(j) - ay, t = l2 > 1e-9 ? clamp((X * ex + Y * ey) / l2) : 0, d = Math.hypot(X - ex * t, Y - ey * t); if (d >= w) continue;
      const q = d / w, v = amt * (1 - q * q) * (1 - q * q), k = (j - j0) * W + (i - i0); if (max) { if (v > D[k]) D[k] = v; } else D[k] += v;
    }
  };
  return { D, add, at: (i, j) => (i < i0 || j < j0 || i > i1 || j > j1 ? 0 : D[(j - j0) * W + (i - i0)]), x0, y0, x1, y1 };
}

// a root, or any round woody thing lying in the soil: a tube along pts [x, y, z] (z its centre line) with radius rad(s),
// flattened by o.flat (height / width; roots under a stone grow oval), coloured col(s, q, e) where q runs -1…1 across
// (e.u: length along it in units, e.q: q, e.s: s), with o.bump(s, q, e) → [across, along] tilting the normal
function tube(sc, pts, rad, col, o = {}) {
  const flat = o.flat ?? 1, tr = o.tr ?? 0.1, sp = o.sp ?? 0.12, shn = o.sh ?? 20, bump = o.bump, e = { u: 0, q: 0, s: 0, x: 0, y: 0 };
  let tot = 0; const seg = []; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([a, b, tot, l]); tot += l; }
  for (const [a, b, s0, l] of seg) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, rr = Math.max(rad(s0 / tot), rad((s0 + l) / tot)) + 0.05;
    const [i0, j0, i1, j1] = box(sc, Math.min(a[0], b[0]) - rr, Math.min(a[1], b[1]) - rr, Math.max(a[0], b[0]) + rr, Math.max(a[1], b[1]) + rr);
    const ln = Math.sqrt(l2) || 1, nx = -dy / ln, ny = dx / ln, tx = dx / ln, ty = dy / ln;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = sc.ux(i) - a[0], Y = sc.uy(j) - a[1]; const u = l2 > 1e-9 ? clamp((X * dx + Y * dy) / l2) : 0;
      const s = (s0 + u * l) / tot, R = rad(s); if (R <= 0) continue; const px = X - dx * u, py = Y - dy * u, q = (px * nx + py * ny) / R; if (q * q >= 1) continue;
      const up = Math.sqrt(1 - q * q), z = a[2] + (b[2] - a[2]) * u + up * R * flat;
      e.u = s * tot; e.q = q; e.s = s; e.x = sc.ux(i); e.y = sc.uy(j);
      let n0 = nx * q / R, n1 = ny * q / R, n2 = up / (R * flat);
      const ln2 = Math.hypot(n0, n1, n2); n0 /= ln2; n1 /= ln2; n2 /= ln2;
      if (bump) { const [ba, bb] = bump(s, q, e); n0 += nx * ba + tx * bb; n1 += ny * ba + ty * bb; }
      sc.put(j * sc.W + i, z, col(s, q, e), norm3([n0, n1, n2]), typeof tr === 'function' ? tr(s, q, e) : tr, typeof sp === 'function' ? sp(s, q, e) : sp, shn);
    }
  }
}

// a glassy pearl (a slug's egg): a clear jelly sphere. Through its middle the soil beneath shows, inverted, magnified
// and tinted; toward the rim the jelly is thick and shows its own pale colour, and reflects the sky; a sharp sun glint
// at the upper left, the light it gathers glowing on the far (lower right) side, a thin dark contour where the surface
// turns away. milk 0…1 clouds it (older eggs turn opaque white)
function pearl(sc, x, y, z, rad, tint, o = {}) {
  const milk = o.milk ?? 0, ci = sc.px(x), cj = sc.py(y), R = rad * sc.ppu, src = [], MILK = o.milkCol || hex('#e4e0d2');
  for (let j = Math.floor(cj - R); j <= Math.ceil(cj + R); j++) for (let i = Math.floor(ci - R); i <= Math.ceil(ci + R); i++) {
    if (i < 0 || j < 0 || i >= sc.W || j >= sc.H) continue; const dx = (i + 0.5 - ci) / R, dy = (j + 0.5 - cj) / R, d2 = dx * dx + dy * dy; if (d2 >= 1) continue;
    const si = Math.round(ci - dx * R * 0.6), sj = Math.round(cj - dy * R * 0.6), sp3 = clamp(sj * sc.W + si, 0, sc.n - 1) * 3;
    const under = [sc.alb[sp3], sc.alb[sp3 + 1], sc.alb[sp3 + 2]], up = Math.sqrt(1 - d2);
    // the middle is a window onto what lies behind; toward the rim the jelly is thick and takes its own colour
    const thick = smooth(0.45, 1, d2), body = lerp3(lerp3(lerp3(mul(under, 1.3), [0.06, 0.065, 0.07], 0.15), mul(tint, 0.75), 0.18 + thick * 0.42), MILK, milk * (0.6 + 0.4 * up));
    const rim = d2 > 0.9 ? mix(1, 0.55, smooth(0.9, 1, d2)) : 1;
    src.push([j * sc.W + i, z + rad * up, mul(body, rim), [dx * 0.9, dy * 0.9, up], dx, dy, d2]);
  }
  const glow = (o.glow ?? 1) * (1 - milk * 0.7);
  for (const [p, zz, c, n, dx, dy, d2] of src) if (sc.put(p, zz, c, norm3(n), o.tr ?? 0.5, o.sp ?? 3, o.sh ?? 180)) {
    const k3 = p * 3;
    // the sky in its skin, upper left; the light it carries round inside glowing at the rim, most on the far side;
    // the light it focuses, a soft bright patch low on the far side
    const sky = 0.13 * smooth(0.35, 0.85, d2) * (1 - smooth(0.9, 1, d2)) * clamp(-0.1 - (dx + dy) * 0.9) * (1 - milk);
    const ring = 0.3 * smooth(0.3, 0.9, d2) * (1 - smooth(0.94, 1, d2)) * (0.08 + 0.92 * clamp(0.2 + (dx + dy) * 0.8)) * glow;
    const fx = dx - 0.4, fy = dy - 0.36, foc = 0.3 * Math.max(0, 1 - (fx * fx + fy * fy) / 0.16) ** 2 * glow;
    for (let ch = 0; ch < 3; ch++) sc.em[k3 + ch] += sky * [0.55, 0.62, 0.75][ch] + (ring + foc) * (tint[ch] ** 1.3 * 1.6 + [0.03, 0.02, 0][ch]);
  }
}

// ---------- the stories ----------
const STORY = {};

// A fan of white mycelium. It comes out of a rotting twig caught in the wall, spreads over the soil as a few cords
// that fork and fork again, thinning, each wrapped in a felt of fine hyphae, densest at the source and feathering out
// at the advancing margin into a fine plumose fringe. A few tiny pale bonnets have come up where it is thickest.
STORY.fungus = (c) => {
  const { sc, r } = c, nF = fbm(Math.floor(r() * 1e6), 3);
  // the source: a rotten twig lying in from the wall
  const a0 = r() * TAU; let sx = 0, sy = 0; for (let d = 0; d < 48; d += 0.4) { const [x, y] = polar(0, 0, a0, d); if (c.edgeDist(x, y) < 5.5) break; sx = x; sy = y; }
  const fan = a0 + Math.PI + (r() - 0.5) * 0.4, reach = 22 + r() * 6;
  const ta = a0 + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.5), twig = [];
  for (let k = 0; k <= 14; k++) { const t = k / 14, [x, y] = polar(sx, sy, ta, 4.5 - t * 10); twig.push([x, y, c.floorZ(x, y) + 0.05]); }
  const nb = vnoise(Math.floor(r() * 1e6));
  // a bleached, white-rotted stick: the bark mostly gone, the wood split along its grain
  tube(sc, twig, (s) => 0.85 * (1 - 0.15 * s), (s, q, e) => { const g = nb(e.u * 0.35, q * 7), bark = nb(e.u * 0.5 + 40, q * 2) > 0.25; return bark ? mul(hex('#3a2a1c'), 0.9 + 0.2 * g) : mul(lerp3(hex('#806a52'), hex('#a8927a'), 0.5 + 0.5 * g), (Math.abs(Math.sin(q * 9 + g * 2)) < 0.16 ? 0.7 : 1) * (0.8 + 0.2 * Math.sqrt(1 - q * q))); },
    { flat: 0.7, sp: 0.1, sh: 12, bump: (s, q, e) => [0.25 * Math.sin(q * 9 + nb(e.u * 0.35, q * 7) * 2), 0] });
  // cords: a branching walk; every fork thinner and shorter; they lean outward from the source and fray at the tips
  const segs = [], tips = [];
  const grow = (x, y, a, w, len, d0, lvl) => {
    let d = d0, n = 0;
    while (d < len && segs.length < 6000) {
      a += (r() - 0.5) * 0.34 + wrapA(fan - a) * 0.006; const [nx, ny] = polar(x, y, a, 0.5);
      if (c.edgeDist(nx, ny) < 3) break;
      segs.push([x, y, nx, ny, w, d, lvl]); x = nx; y = ny; d += 0.5; n++; w *= 0.992;
      if (n > 2 && lvl < 4 && r() < 0.13) { const s = r() < 0.5 ? -1 : 1; grow(x, y, a + s * (0.4 + r() * 0.5), w * (0.5 + r() * 0.15), d + (len - d) * (0.2 + r() * 0.45) * (lvl ? 0.8 : 1), d, lvl + 1); w *= 0.9; a -= s * 0.08; }
    }
    tips.push([x, y, a, w, d]);
  };
  const nC = 3 + Math.floor(r() * 2);
  for (let k = 0; k < nC; k++) { const [x, y] = polar(sx, sy, ta, (k / (nC - 1) - 0.5) * 5); grow(x, y, fan + (k / (nC - 1) - 0.5) * 2.1 + (r() - 0.5) * 0.3, 0.2 + r() * 0.06, reach * (0.75 + r() * 0.3), 0, 0); }
  const B = reach + 6, core = field(sc, sx - B, sy - B, sx + B, sy + B), halo = field(sc, sx - B, sy - B, sx + B, sy + B);
  for (const [ax, ay, bx, by, w, d] of segs) {
    const t = d / reach;
    core.add(ax, ay, bx, by, w + 0.06, 1, true);                                     // the strand itself
    halo.add(ax, ay, bx, by, 0.35 + w * 2.5 + t * 0.9, 0.42 * (1 - 0.55 * t), true);  // the felt round it, looser further out
  }
  // wadding over the twig and round it, where the fungus is feeding
  for (let k = 0; k < 40; k++) { const t = r(), [x, y] = polar(...polar(sx, sy, ta, 3.5 - t * 7), fan + (r() - 0.5) * 1.6, 0.4 + r() * 2.4); halo.add(x, y, ...polar(x, y, r() * TAU, 0.6 + r()), 0.9 + r() * 0.8, 0.7 - t * 0.3, true); }
  // the advancing margin: each tip frays into a tuft of fine hyphae, splayed forward
  const hypha = (x, y, b, n, amt) => { for (let s = 0; s < n; s++) { const [nx, ny] = polar(x, y, b, 0.3); core.add(x, y, nx, ny, 0.085, amt, true); x = nx; y = ny; b += (r() - 0.5) * 0.45; } };
  for (const [x, y, a] of tips) for (let m = 0; m < 5 + r() * 6; m++) hypha(x, y, a + (r() - 0.5) * 1.5, 3 + r() * 5, 0.75);
  for (const [ax, ay, bx, by, w, d] of segs) if (r() < 0.22) hypha(bx, by, Math.atan2(by - ay, bx - ax) + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.6), 2 + r() * 4, 0.55);
  coat(sc, core.x0, core.y0, core.x1, core.y1, (x, y, i, j) => { const h = halo.at(i, j) * (0.7 + 0.3 * nF(x * 1.3, y * 1.3)), k = core.at(i, j); return 1 - (1 - k) * (1 - h); },
    (x, y, a) => lerp3(hex('#cfc6b0'), hex('#f2eee4'), a), { lift: 0.1, flat: 0.5, tr: 0.5, sp: 0.05, sh: 10 });
  // the main cords stand a little proud, round and faintly silky
  for (const [ax, ay, bx, by, w] of segs) if (w > 0.12) sc.stalk([[ax, ay, topZ(sc, ax, ay) - w * 0.5], [bx, by, topZ(sc, bx, by) - w * 0.5]], () => w * 0.7, () => hex('#f0ece0'), { tr: 0.5, sp: 0.2, sh: 24 });
  // tiny bonnets come up from the wadding: pale, long-stemmed in the dark, caps striate to the margin
  const nM = 2 + Math.floor(r() * 2);
  for (let k = 0; k < nM; k++) { const [x, y] = polar(...polar(sx, sy, ta, 3 - r() * 6), fan + (r() - 0.5) * 2.2, 3.5 + r() * 4); mushroom(sc, r, x, y, topZ(sc, x, y), 0.7 + r() * 0.5 + (k === 0 ? 0.5 : 0)); }
  sc.storyFocus = [...polar(sx, sy, fan, reach * 0.4), reach * 0.62];
};

// a little pale mushroom grown in the dark: a bonnet, the cap a low cone, darker at the top and striate to the margin
function mushroom(sc, r, x, y, z, R = 0.8) {
  const lean = r() * TAU, h = 1.2 + R * 1.6, [tx, ty] = polar(x, y, lean, R * 0.8);
  sc.stalk([[x, y, z], [mix(x, tx, 0.5), mix(y, ty, 0.5), z + h * 0.6], [tx, ty, z + h]], (s) => R * 0.16 * (1 - 0.2 * s), () => hex('#e8e0cc'), { tr: 0.5 });
  const nG = 16 + Math.floor(r() * 8), tint = lerp3(hex('#b09670'), hex('#8e7a60'), r());
  sc.blob([tx, ty, z + h - R * 0.15], R, R, R * 0.6, [Math.cos(lean), Math.sin(lean)], (u, v, up) => {
    const d = Math.hypot(u, v), a = Math.atan2(v, u), stri = Math.abs(Math.sin(a * nG / 2)) < 0.22 && d > 0.35 ? 0.86 : 1;
    return mul(lerp3(mul(tint, 0.6), hex('#d2c6ae'), smooth(0.15, 0.95, d)), stri * (d > 0.93 ? 0.85 : 1));
  }, { tr: 0.45, sp: 0.2, sh: 18 });
}

// Slug eggs: a clutch of glassy pearls heaped in a damp hollow, stuck together, a few strays, one or two gone milky;
// the slug that laid them nearby.
STORY.eggs = (c) => {
  const { sc, r } = c;
  const [cx, cy] = best(c, 12, 30, (x, y) => (c.wetAt ? c.wetAt(x, y) : 1) - c.floorZ(x, y) * 0.1 + lit(x, y) * 0.7), a0 = r() * TAU, ax = [Math.cos(a0), Math.sin(a0)], RX = 5.4 + r() * 0.8, RY = 3.7 + r() * 0.6, eggs = [];
  const tints = [hex('#c8bc8a'), hex('#d0c28c'), hex('#bcbc96'), hex('#ccb880')], tint = tints[Math.floor(r() * tints.length)];
  // pack them: laid in a heap and settled, each pressed against its neighbours (the jelly gives a little), the
  // clutch drawn into an oval; then a few more resting in the dips on top
  const pk = []; for (let k = 0; k < 30; k++) { const t = r() * TAU, d = Math.sqrt(r()); pk.push([Math.cos(t) * d * RX * 0.8, Math.sin(t) * d * RY * 0.8, 0.95 + r() * 0.17]); }
  for (let it = 0; it < 60; it++) {
    for (let i = 0; i < pk.length; i++) for (let j = i + 1; j < pk.length; j++) { const p = pk[i], q = pk[j], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1e-3, want = (p[2] + q[2]) * 0.86; if (d < want) { const m = (want - d) / 2 / d; p[0] -= dx * m; p[1] -= dy * m; q[0] += dx * m; q[1] += dy * m; } }
    for (const p of pk) { p[0] *= 0.985; p[1] *= 0.985 * (RY / RX) ** 0.02; }
  }
  for (const [u, v, rad] of pk) eggs.push([cx + u * ax[0] - v * ax[1], cy + u * ax[1] + v * ax[0], rad, 0]);
  for (let k = 0; k < 6; k++) { const i = Math.floor(r() * pk.length), [u, v] = pk[i]; if (Math.hypot(u / RX, v / RY) > 0.5) continue; const [x, y] = [cx + u * ax[0] - v * ax[1], cy + u * ax[1] + v * ax[0]], [px, py] = polar(x, y, r() * TAU, 0.9); eggs.push([px, py, 0.95 + r() * 0.12, 1]); }
  // strays, rolled a little way off
  for (let k = 0; k < 2 + Math.floor(r() * 3); k++) { const [x, y] = polar(cx, cy, r() * TAU, Math.max(RX, RY) + 1 + r() * 3); eggs.push([x, y, 0.92 + r() * 0.15, 0]); }
  eggs.sort((p, q) => p[3] - q[3]);
  const milky = new Set(); for (let k = 0; k < 1 + Math.floor(r() * 2); k++) milky.add(Math.floor(r() * eggs.length));
  // the film of slime they sit in
  coat(sc, cx - RX - 2, cy - RX - 2, cx + RX + 2, cy + RX + 2, (x, y) => { const u = ((x - cx) * ax[0] + (y - cy) * ax[1]) / (RX + 1.2), v = (-(x - cx) * ax[1] + (y - cy) * ax[0]) / (RY + 1.2); return 0.35 * (1 - smooth(0.6, 1, u * u + v * v)); }, (x, y) => mul(albAt(sc, x, y), 0.85), { lift: 0.02, flat: 0.6, tr: 0, sp: 0.9, sh: 120 });
  for (let k = 0; k < eggs.length; k++) { const [x, y, rad, layer] = eggs[k], z = c.floorZ(x, y) - rad * 0.25 + layer * rad * 1.05; pearl(sc, x, y, z, rad, mul(tint, 0.9 + r() * 0.2), { milk: milky.has(k) ? 0.6 + r() * 0.3 : r() * 0.12 }); }
  // the slug, resting a little way off
  const sa = r() * TAU, [lx, ly] = polar(cx, cy, sa, Math.max(RX, RY) + 7 + r() * 4);
  if (c.edgeDist(lx, ly) > 6) crit('slug')(sc, aim(r, sa + Math.PI / 2 + (r() - 0.5)), lx, ly, c.floorZ(lx, ly));
  sc.storyFocus = [cx, cy, RX + 3];
};

// The ants' nest (Lasius niger, the black garden ant): lift the stone and the brood lies heaped in the warm flat
// chambers right under it, spilling along the galleries, a granular cream mass like spilt rice: cocoons (buff, each
// with the dark meconium spot at one end), pearly comma-shaped larvae, clumps of tiny eggs. Workers swarm over it
// and run the galleries, some already carrying cocoons away below.
function cocoon(sc, r, x, y, z, a, L, tone = r()) {
  const ax = [Math.cos(a), Math.sin(a)], col = tone < 0.12 ? lerp3(hex('#a8987c'), hex('#bcae90'), r()) : lerp3(hex('#d6c6a2'), hex('#e6dac0'), tone), sp = r() < 0.5 ? 1 : -1;
  sc.blob([x, y, z], L / 2, L * 0.25, L * 0.24, ax, (u, v, up) => {
    if (u * sp > 0.78 && Math.abs(v) < 0.55) return hex('#40301f');   // the meconium, dark through the silk
    return mul(col, 0.86 + 0.14 * up + 0.04 * Math.sin(u * 20 + v * 7));
  }, { tr: 0.35, sp: 0.16, sh: 14 });
}
function larva(sc, r, x, y, z, a, L) {
  // a fat comma: a curved row of beads, pearly, the head end small and a little amber
  const bend = (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), n = 5;
  for (let k = 0; k < n; k++) { const t = k / (n - 1), b = a + bend * (t - 0.5), [px, py] = polar(x, y, a, (t - 0.5) * L), [qx, qy] = polar(px, py, a + Math.PI / 2, bend * L * 0.18 * (1 - 4 * (t - 0.5) ** 2)), rr = L * (0.17 + 0.12 * Math.sin(Math.PI * Math.min(1, t * 1.15)));
    sc.blob([qx, qy, z], rr * 1.15, rr, rr * 0.95, [Math.cos(b), Math.sin(b)], (u, v, up) => (k === n - 1 && u > 0.2 ? hex('#d8c09a') : mul(hex('#f0ece2'), 0.86 + 0.14 * up)), { tr: 0.7, sp: 0.55, sh: 60 }); }
}
function eggClump(sc, r, x, y, z, n) { for (let k = 0; k < n; k++) { const [px, py] = polar(x, y, r() * TAU, Math.sqrt(r()) * 0.5), a = r() * TAU; sc.blob([px, py, z + r() * 0.1], 0.13, 0.095, 0.1, [Math.cos(a), Math.sin(a)], () => hex('#f4f2ea'), { tr: 0.6, sp: 0.9, sh: 90 }); } }
// brood spread over a region: inn(x, y) → 0…1 how deep in the brood a point is (0 outside), heaped toward the middle
function brood(c, x0, y0, x1, y1, inn, n, hz) {
  const { sc, r } = c, items = [];
  for (let t = 0; t < n * 60 && items.length < n; t++) {
    const x = mix(x0, x1, r()), y = mix(y0, y1, r()), k = inn(x, y); if (k <= 0 || r() > k * 1.6) continue;
    if (items.some((p) => Math.abs(p[0] - x) < 0.5 && Math.abs(p[1] - y) < 0.5)) continue;
    items.push([x, y, k]);
  }
  items.sort((p, q) => p[2] - q[2]);   // the fringe first, so the heaped middle lies over it
  for (const [px, py, k] of items) {
    const z = c.floorZ(px, py) + hz * k + r() * 0.12, a = r() * TAU, w = r();
    if (w < 0.62) cocoon(sc, r, px, py, z + 0.28, a, 1.15 + r() * 0.3);
    else if (w < 0.88) larva(sc, r, px, py, z + 0.22, a, 0.55 + r() * 0.65);
    else eggClump(sc, r, px, py, z + 0.08, 5 + Math.floor(r() * 9));
  }
}
const nearGal = (c, x, y, d) => { const g = c.grooves.filter(([ax, ay]) => Math.hypot(ax - x, ay - y) < d); return g.length ? g : c.grooves; };
const segD = (x, y, ax, ay, bx, by) => { const ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)); return Math.hypot(x - ax - ex * t, y - ay - ey * t); };
STORY.ants = (c) => {
  const { sc, r } = c, [nx, ny, nr] = c.nest, ant = crit('ant'), nE = fbm(Math.floor(r() * 1e6), 3);
  // the brood: the main chamber, the nearer side chambers, and the galleries close by
  const rooms = (c.rooms || []).filter(([x, y]) => Math.hypot(x - nx, y - ny) < 22).slice(0, 2), gal = c.grooves.filter(([ax, ay]) => Math.hypot(ax - nx, ay - ny) < nr + 7);
  const inn = (x, y) => {
    const e = nE(x * 0.35, y * 0.35) * 0.35; let k = 1 - Math.hypot(x - nx, y - ny) / (nr * 1.05) + e;
    for (const [rx, ry, rr, ra, rh] of rooms) { const u = ((x - rx) * Math.cos(ra) + (y - ry) * Math.sin(ra)) / rr, v = (-(x - rx) * Math.sin(ra) + (y - ry) * Math.cos(ra)) / (rr * rh); k = Math.max(k, 0.8 * (1 - Math.hypot(u, v)) + e); }
    for (const [ax, ay, bx, by, w] of gal) { const d = segD(x, y, ax, ay, bx, by); if (d < w * 1.2) k = Math.max(k, 0.45 * (1 - d / (w * 1.2)) * (1 - Math.hypot(ax - nx, ay - ny) / (nr + 7)) + e * 0.5); }
    return clamp(k * 1.3);
  };
  const B = nr + 9; brood(c, nx - B, ny - B, nx + B, ny + B, inn, 240, 1.1);
  // workers: on the heap, and along the galleries near it, some carrying a cocoon off
  for (let k = 0; k < 9; k++) { const [x, y] = polar(nx, ny, r() * TAU, nr * (0.3 + r() * 0.9)); ant(sc, r, x, y, topZ(sc, x, y) + 0.05); }
  const near = nearGal(c, nx, ny, 16);
  for (let k = 0; k < 8; k++) {
    const g = near[Math.floor(r() * near.length)]; if (!g) break;
    const t = r(), x = mix(g[0], g[2], t), y = mix(g[1], g[3], t), a = Math.atan2(g[3] - g[1], g[2] - g[0]) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.4, z = c.floorZ(x, y);
    ant(sc, aim(r, a), x, y, z);
    if (k < 3) { const [px, py] = polar(x, y, a, 1.6); cocoon(sc, r, px, py, z + 0.75, a + (r() - 0.5) * 0.6, 1.25); }
  }
  sc.storyFocus = [nx, ny, nr + 6];
};
// the same kind of nest a minute after the stone came up: the workers are carrying the brood down out of the light.
// What is left lies in a small heap in the chamber; a file of workers, each with a cocoon in its jaws, runs from it
// along a gallery to the hole where it goes down.
STORY.ants2 = (c) => {
  const { sc, r } = c, [nx, ny, nr] = c.nest, ant = crit('ant'), nE = fbm(Math.floor(r() * 1e6), 3);
  brood(c, nx - nr - 2, ny - nr - 2, nx + nr + 2, ny + nr + 2, (x, y) => clamp((1 - Math.hypot(x - nx, y - ny) / (nr * 0.75) + nE(x * 0.4, y * 0.4) * 0.4) * 1.3), 55, 0.7);
  // the file: follow the gallery that starts nearest the chamber, as far as it goes
  const g0 = c.grooves.reduce((b, g) => (!b || Math.hypot(g[0] - nx, g[1] - ny) < Math.hypot(b[0] - nx, b[1] - ny) ? g : b), null);
  const path = []; if (g0) { let k = c.grooves.indexOf(g0); while (k < c.grooves.length && path.length < 30) { const g = c.grooves[k]; if (path.length && Math.hypot(g[0] - path[path.length - 1][2], g[1] - path[path.length - 1][3]) > 0.3) break; path.push(g); k++; } }
  for (let m = 0; m < path.length; m += 2 + Math.floor(r() * 2)) {
    const g = path[m], a = Math.atan2(g[3] - g[1], g[2] - g[0]) + (r() - 0.5) * 0.3, x = g[0], y = g[1], z = c.floorZ(x, y);
    ant(sc, aim(r, a), x, y, z);
    if (r() < 0.75) { const [px, py] = polar(x, y, a, 1.6); cocoon(sc, r, px, py, z + 0.75, a + (r() - 0.5) * 0.5, 1.25); }
  }
  // a few dropped on the way, and stragglers about the chamber
  for (let k = 0; k < 4 && path.length; k++) { const g = path[Math.floor(r() * path.length)], [x, y] = polar(g[0], g[1], r() * TAU, 0.8 + r()); cocoon(sc, r, x, y, c.floorZ(x, y) + 0.28, r() * TAU, 1.2); }
  for (let k = 0; k < 5; k++) { const [x, y] = polar(nx, ny, r() * TAU, nr * (0.4 + r() * 0.8)); ant(sc, r, x, y, topZ(sc, x, y) + 0.05); }
  const e = path.length ? path[path.length - 1] : [nx, ny];
  sc.storyFocus = [mix(nx, e[0], 0.5), mix(ny, e[1], 0.5), Math.hypot(nx - e[0], ny - e[1]) / 2 + nr + 3];
};

// A tree root: it comes out of the wall on one side and goes back in on the other, woody, a finger thick, grown oval
// under the stone's weight, half sunk in the soil. Reddish-brown bark split in fine lengthwise fissures, with pale
// lenticel dashes across it and a few scuffed patches showing the paler bark beneath, soil dusting its flanks. A side
// root forks off and dives into the floor; fine feeder roots, pale and translucent toward their growing tips, wander
// off it and go down into the soil, the youngest fuzzed with root hairs.
// a fine root along a 2D path, lying in the soil and diving into it at its end: pale, translucent, its tip whitest
function feeder(c, p2, rad, o = {}) {
  const { sc, r } = c, n = p2.length, dive = o.dive ?? 0.35;
  const pts = p2.map(([x, y], k) => { const t = k / (n - 1); return [x, y, c.floorZ(x, y) + rad * 0.1 - (t > 1 - dive ? ((t - 1 + dive) / dive) ** 1.5 * rad * 4 : 0)]; });
  const rl = crit('rootlet'); if (rl && !o.mine) return rl(sc, r, pts, { r: rad, age: o.age ?? 0.45, pallor: o.pallor ?? 0.4, dive: o.dive2 ?? 0.4, ...(o.hairs === false ? { hairs: 0 } : {}), branch: o.branch ?? 0 });
  const base = o.col || hex('#5a4030'), tip = hex('#dccfb4');
  sc.stalk(pts, (s) => rad * (1 - 0.4 * s), (s) => lerp3(base, tip, smooth(0.55, 1, s)), { tr: 0.5, sp: 0.3, sh: 40 });
  if (o.hairs) {   // root hairs: a faint fuzz just behind the tip
    const fd = field(sc, Math.min(...p2.map((p) => p[0])) - 1, Math.min(...p2.map((p) => p[1])) - 1, Math.max(...p2.map((p) => p[0])) + 1, Math.max(...p2.map((p) => p[1])) + 1);
    for (let k = Math.floor(n * 0.45); k < n - 2; k++) { const [x, y] = p2[k], a = Math.atan2(p2[k + 1][1] - y, p2[k + 1][0] - x); for (let m = 0; m < 3; m++) { if (r() < 0.4) continue; const b = a + (r() - 0.5) * 3.4, L = 0.1 + r() * 0.22; fd.add(x, y, ...polar(x, y, b, L), 0.05, 0.5, true); } }
    coat(sc, fd.x0, fd.y0, fd.x1, fd.y1, (x, y, i, j) => fd.at(i, j) * 0.45, hex('#e8e0d0'), { lift: 0.04, flat: 0.2, tr: 0.6, sp: 0.05 });
  }
}
// a wandering 2D path from (x, y) heading a, n steps of len, turning by turn; stops at the wall
function wander(c, x, y, a, n, len, turn, pull = null) {
  const p = [[x, y]]; for (let k = 0; k < n; k++) { a += (c.r() - 0.5) * turn + (pull ? wrapA(pull - a) * 0.05 : 0); [x, y] = polar(x, y, a, len); if (c.edgeDist(x, y) < 2.5) break; p.push([x, y]); } return p;
}
function treeRoot(c, R0) {
  const { sc, r } = c, nb = fbm(Math.floor(r() * 1e6), 3), nl = vnoise(Math.floor(r() * 1e6));
  // the line: a gentle S across the hollow, off-centre, from beyond the wall to beyond the wall
  const a = r() * TAU, off = (r() - 0.5) * 24, [ox, oy] = polar(0, 0, a + Math.PI / 2, off), pts2 = [];
  for (let t = -52; t <= 52; t += 0.7) { const [x, y] = polar(ox, oy, a, t); pts2.push(polar(x, y, a + Math.PI / 2, 14 * nb(t * 0.018, 1.5) + 2.2 * nb(t * 0.07, 6.5) + 0.35 * nl(t * 0.4, 2))); }
  // its depth: half sunk in the floor; under the wall it keeps the floor's level, so the wall hides it
  let zIn = null; const zs = pts2.map(([x, y]) => (c.edgeDist(x, y) > 5 && c.inPoly(x, y) ? c.floorZ(x, y) : null));
  const known = zs.map((z, k) => [z, k]).filter(([z]) => z !== null); if (!known.length) return null;
  const zAt = (k) => { let best = known[0]; for (const q of known) if (Math.abs(q[1] - k) < Math.abs(best[1] - k)) best = q; return zs[k] ?? best[0]; };
  const smoothZ = pts2.map((_, k) => { let s = 0, w = 0; for (let m = -4; m <= 4; m++) { const kk = clamp(k + m, 0, pts2.length - 1); s += zAt(kk); w++; } return s / w; });
  const rad = (s) => R0 * (1.08 - 0.22 * s) * (1 + 0.1 * nb(s * 14, 7.7) + 0.05 * Math.sin(s * 61));
  const pts = pts2.map(([x, y], k) => [x, y, smoothZ[k] - R0 * 0.18]);
  const BARK = [hex('#241810'), hex('#3a281a'), hex('#523a28')], GREY = hex('#4c443c'), UNDER = hex('#6a4028'), DUST = hex('#2e2218');
  // bark: warm brown, mottled, crazed by an irregular network of fine fissures stretched along the root; greyer where
  // the old outer bark has dried; now and then a scuff showing the redder bark beneath; soil dusting the flanks
  const fisAt = (u, th) => Math.min(Math.abs(nb(u * 0.22, th * 2.2)), Math.abs(nb(u * 0.5 + 17, th * 3.5)) * 1.6);
  const bark = (s, q, e) => {
    const th = Math.asin(q), m = nb(e.u * 0.09 + 3, th * 0.6), fis = fisAt(e.u, th);
    let col = lerp3(BARK[0], BARK[2], clamp(0.55 + m * 1.2)); col = lerp3(col, GREY, smooth(0.15, 0.5, nl(e.u * 0.15, th * 0.8 + 2)) * 0.45);
    col = mul(col, mix(0.5, 1, smooth(0.02, 0.09, fis)));
    const sc2 = nb(e.u * 0.35 + 50, th * 1.2); if (sc2 > 0.5 && Math.abs(q) < 0.75) col = lerp3(col, UNDER, smooth(0.5, 0.58, sc2) * 0.55);
    return lerp3(col, DUST, smooth(0.6, 0.95, Math.abs(q)) * 0.7);
  };
  tube(sc, pts, rad, bark, { flat: 0.55, sp: 0.05, sh: 10, bump: (s, q, e) => { const th = Math.asin(q), f = fisAt(e.u, th); return [f < 0.09 ? 0.12 * Math.sign(nb(e.u * 0.22 + 0.3, th * 2.2) - nb(e.u * 0.22, th * 2.2)) : 0, 0.04 * nb(e.u * 0.8, th)]; } });
  // a side root forking off and diving, and fine feeders off both
  const inside = pts.map((p, k) => [p, k]).filter(([p]) => c.edgeDist(p[0], p[1]) > 9);
  const fork = inside[Math.floor(inside.length * (0.3 + r() * 0.4))];
  const lines = [[pts, rad, 1]];
  if (fork) {
    const [[fx, fy], k] = fork, d = Math.atan2(pts[k + 1][1] - fy, pts[k + 1][0] - fx), sg = r() < 0.5 ? 1 : -1, b = d + sg * (0.55 + r() * 0.3);
    const p2 = wander(c, fx, fy, b, 30, 0.7, 0.35, b), n = p2.length, R1 = R0 * 0.4;
    const lp = p2.map(([x, y], m) => { const t = m / Math.max(1, n - 1); return [x, y, mix(smoothZ[k] - R0 * 0.2, c.floorZ(x, y) - R1 * 0.05, Math.min(1, t * 4)) - (t > 0.75 ? ((t - 0.75) / 0.25) ** 1.5 * R1 * 2.2 : 0)]; });
    if (n > 4) { const lr = (s) => R1 * (1 - 0.55 * s); tube(sc, lp, lr, bark, { flat: 0.75, sp: 0.05, sh: 10 }); lines.push([lp, lr, 0.7]); }
  }
  for (const [lp, lr, wgt] of lines) for (let m = 0; m < Math.round(6 * wgt); m++) {
    const k = Math.floor(lp.length * (0.12 + r() * 0.76)), p = lp[k]; if (!p || c.edgeDist(p[0], p[1]) < 5) continue;
    const q = lp[Math.min(lp.length - 1, k + 1)], d = Math.atan2(q[1] - p[1], q[0] - p[0]), sg = r() < 0.5 ? 1 : -1, s = k / lp.length, rr = lr(s);
    const [sx, sy] = polar(p[0], p[1], d + sg * Math.PI / 2, rr * 0.8), path = wander(c, sx, sy, d + sg * (0.9 + r() * 0.6), 8 + r() * 16, 0.5, 0.75);
    if (path.length > 3) { feeder(c, path, 0.12 + r() * 0.08, { age: 0.35 + r() * 0.3, pallor: 0.3, branch: r() < 0.4 ? 1 : 0 }); if (path.length > 10 && r() < 0.6) { const j = Math.floor(path.length * 0.5), [bx, by] = path[j]; feeder(c, wander(c, bx, by, Math.atan2(path[j + 1][1] - by, path[j + 1][0] - bx) + (r() < 0.5 ? 0.8 : -0.8), 5 + r() * 6, 0.5, 0.6), 0.08, { age: 0.1, pallor: 0.5 }); } }
  }
  const mid = inside[Math.floor(inside.length / 2)];
  return mid ? mid[0] : pts[Math.floor(pts.length / 2)];
}
STORY.root = (c) => { const m = treeRoot(c, 2.6 + c.r() * 0.5); if (m) c.sc.storyFocus = [m[0], m[1], 22]; };
STORY.rootworm = (c) => { const m = treeRoot(c, 1.7 + c.r() * 0.3); STORY.worms(c, 1); if (m) c.sc.storyFocus = [m[0], m[1], 22]; };

// Seedlings grown in the dark: seeds that fell into the crack germinated under the stone and grew long, pale and
// thin, lying flat along the soil and all leaning the same way, toward the chink of light under the stone's edge. Each
// still has its split seed coat at the base and a white thread of a root going down; the stem white low down,
// ivory-yellow higher up, ends in a tight hook with the two seed-leaves still folded shut, small and yellow. A white
// runner of couch grass, scale leaves at its nodes, noses across the floor beside them.
function seedling(c, x, y, aL, len, rad, k) {
  const { sc, r } = c, lift = k * 0.04;
  // the seed coat, split, and the root going down from it
  const sa = r() * TAU, coatC = lerp3(hex('#3a2a1c'), hex('#6a4e32'), r());
  sc.blob([x, y, c.floorZ(x, y) + 0.15], 0.55, 0.38, 0.3, [Math.cos(sa), Math.sin(sa)], (u, v) => (Math.abs(v) < 0.12 && u > -0.4 ? hex('#e8e0c8') : mul(coatC, 0.85 + 0.3 * (1 - Math.abs(u)))), { sp: 0.5, sh: 40 });
  feeder(c, wander(c, x, y, aL + Math.PI + (r() - 0.5) * 1.6, 5 + r() * 7, 0.5, 0.7), 0.08, { col: hex('#e0d8c4'), hairs: true, age: 0, pallor: 1, dive: 0.25, dive2: 0.3 });
  // the stem: off along the floor toward the light, wandering
  const p2 = wander(c, x, y, aL + (r() - 0.5) * 1.2, Math.round(len / 0.5), 0.5, 0.32, aL);
  if (p2.length < 6) return;
  // the hook: the last stretch curls back on itself
  let [hx, hy] = p2[p2.length - 1], ha = Math.atan2(hy - p2[p2.length - 2][1], hx - p2[p2.length - 2][0]); const sg = r() < 0.5 ? 1 : -1;
  for (let m = 0; m < 5; m++) { ha += sg * 0.55; [hx, hy] = polar(hx, hy, ha, 0.3); p2.push([hx, hy]); }
  const n = p2.length, pts = p2.map(([px, py], m) => [px, py, c.floorZ(px, py) + rad * 0.6 + lift + (m > n - 6 ? 0.15 : 0)]);
  const col = (s) => lerp3(lerp3(hex('#f2ecdc'), hex('#ece2a6'), smooth(0.15, 0.7, s)), hex('#e2d486'), smooth(0.7, 1, s));
  sc.stalk(pts, (s) => rad * (1 - 0.25 * s), col, { tr: 0.65, sp: 0.3, sh: 36 });
  // the folded seed-leaves at the hook, pressed together; on one or two just parting
  const [tx, ty, tz] = pts[n - 1], la = ha + sg * 0.5, open = r() < 0.3 ? 0.4 : 0.1, L = 1.2 + r() * 0.6, W = 0.38 + r() * 0.14;
  for (const side of [-1, 1]) { const b = la + side * open, [ex, ey] = polar(tx, ty, b, L), [ox, oy] = polar(tx, ty, b + side * Math.PI / 2, W * 0.35);
    sc.leaf([ox, oy, tz + 0.05], [ex, ey, tz + 0.12 + (side > 0 ? 0.08 : 0)], W, (s) => lerp3(hex('#d2c45a'), hex('#e2d676'), s), { cup: 0.4, tr: 0.75, sp: 0.2, sh: 24 }); }
}
function runner(c, x, y, a, len) {
  const { sc, r } = c, p2 = wander(c, x, y, a, Math.round(len / 0.6), 0.6, 0.18); if (p2.length < 8) return;
  const pts = p2.map(([px, py]) => [px, py, c.floorZ(px, py) + 0.2]), n = pts.length, R = 0.34;
  sc.stalk(pts, (s) => R * (s > 0.92 ? (1 - s) / 0.08 * 0.85 + 0.15 : 1), () => hex('#efe8d6'), { tr: 0.5, sp: 0.35, sh: 40 });
  // nodes: a papery scale leaf wrapped round, browning; now and then a pale shoot from it
  for (let m = 4; m < n - 3; m += 4 + Math.floor(r() * 2)) {
    const [px, py, pz] = pts[m], d = Math.atan2(pts[m + 1][1] - py, pts[m + 1][0] - px), [ex, ey] = polar(px, py, d + (r() - 0.5) * 0.3, 1.6 + r() * 0.8);
    sc.leaf([px, py, pz + 0.3], [ex, ey, pz + 0.38], 0.42, (s) => lerp3(hex('#d8c8a0'), hex('#a8906a'), s), { cup: 0.6, tr: 0.6, sp: 0.15 });
    if (r() < 0.3) { const b = d + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.5), [sx, sy] = polar(px, py, b, 3 + r() * 2); sc.leaf([px, py, pz + 0.3], [sx, sy, pz + 0.5], 0.3, (s) => lerp3(hex('#ece4b4'), hex('#ded27a'), s), { cup: 0.5, tr: 0.75, sp: 0.15 }); }
  }
}
STORY.pale = (c) => {
  const { r } = c, aL = r() * TAU, nb = 2 + Math.floor(r() * 2); let k = 0, fx = 0, fy = 0;
  for (let b = 0; b < nb; b++) {
    // a few seeds together, on the far side from the light
    let cx, cy; for (let t = 0; t < 40; t++) { [cx, cy] = c.inside(10); if ((cx * Math.cos(aL) + cy * Math.sin(aL)) < 4) break; }
    fx += cx / nb; fy += cy / nb;
    for (let m = 0; m < 2 + Math.floor(r() * 3); m++) { const [x, y] = polar(cx, cy, r() * TAU, r() * 2.5); seedling(c, x, y, aL, 14 + r() * 20, 0.2 + r() * 0.1, k++); }
  }
  const [rx, ry] = c.inside(12); runner(c, rx, ry, aL + (r() < 0.5 ? 1 : -1) * (0.8 + r() * 0.6), 22 + r() * 14);
  c.sc.storyFocus = [...polar(fx, fy, aL, 10), 24];
};

// Earthworms: the burrow mouths, each with its cast heaped beside it, a coil of extruded soil, glossy and wet, finer
// and darker than the floor; one worm out on the soil, another with its tail still down its burrow; a sheen of slime
// where they have been.
function cast(c, x, y, R) {
  const { sc, r } = c, nb = vnoise(Math.floor(r() * 1e6)), fl = albAt(sc, x + R * 2, y), lum = (fl[0] + fl[1] + fl[2]) / 3, base = lerp3(mul(fl, 1.25), [lum * 1.3, lum * 1.22, lum * 1.1], 0.5), z0 = c.floorZ(x, y);
  // the heap: a rope of soil squeezed out in tight random loops, each lying on what is already there
  const rope = 0.3 + R * 0.07; let px = x, py = y, ang = r() * TAU, curl = (r() < 0.5 ? 1 : -1) * 0.9;
  for (let piece = 0; piece < 5; piece++) {
    const pts = []; for (let k = 0; k < 14 + r() * 10; k++) {
      const d = Math.hypot(px - x, py - y); if (d > R * 0.8) ang += wrapA(Math.atan2(y - py, x - px) - ang) * 0.5;
      ang += curl * (0.35 + r() * 0.5); if (r() < 0.12) curl = -curl; [px, py] = polar(px, py, ang, rope * 1.3);
      pts.push([px, py, Math.max(z0, topZ(sc, px, py, z0)) + rope * 0.55 - 0.05]);
    }
    sc.stalk(pts, (s) => rope * (0.75 + 0.5 * Math.abs(nb(s * 40 + piece * 9, 3))) * (s > 0.9 ? 0.8 : 1), (s) => mul(base, 0.7 + 0.6 * Math.abs(nb(s * 70 + piece * 5, 7))), { tr: 0, sp: 0.1, sh: 14 });
  }
  // loose pellets about its foot
  for (let k = 0; k < 6 + r() * 6; k++) { const [px, py] = polar(x, y, r() * TAU, R * (0.9 + r() * 0.8)); crumb(sc, r, px, py, c.floorZ(px, py) + 0.05, 0.25 + r() * 0.2, mul(base, 0.85 + r() * 0.3), 0.6, 0.7); }
}
STORY.worms = (c, few = 0) => {
  const { sc, r } = c, pits = c.pits.filter(([x, y]) => c.edgeDist(x, y) > 6).sort((a, b) => b[2] + lit(b[0], b[1]) * 1.5 - a[2] - lit(a[0], a[1]) * 1.5);
  let fx = 0, fy = 0, nf = 0;
  for (const [px, py, pr] of pits.slice(0, few ? 1 : 3)) { const [cx, cy] = polar(px, py, r() * TAU, pr + 1.4); cast(c, cx, cy, 1.6 + r() * 0.7); fx += cx; fy += cy; nf++; }
  // worms half out of their burrows, tails still down them (a grown Aporrectodea, 6 to 8 cm: 20 to 27 units), and in
  // the worm hollow one more right out on the soil
  const free = pits.slice(few ? 1 : 3).concat(pits.slice(0, few ? 1 : 3));
  for (let k = 0; k < (few ? 1 : 2); k++) { const p = free[k]; if (!p) break; const a = r() * TAU, z = c.floorZ(...polar(p[0], p[1], a, p[2] + 1)); crit('worm')(sc, aim(r, a), p[0], p[1], z, { len: (few ? 15 : 19) + r() * 6, r: 0.4 + r() * 0.08 }); fx += p[0]; fy += p[1]; nf++; }
  if (!few) { const [x, y] = best(c, 9, 6, lit); crit('worm')(sc, r, x, y, c.floorZ(x, y), { len: 13 + r() * 4, r: 0.36, tailIn: false }); }
  if (nf) sc.storyFocus = [fx / nf, fy / nf, 18];
};

// Woodlice, huddled: a dozen packed close in the damp against the wall, mostly facing the same way, a few riding on
// the others; the pale half-skin one of them has just shed; tiny white young; their droppings everywhere about.
STORY.woodlice = (c) => {
  const { sc, r } = c;
  // a damp spot near the wall
  const [cx, cy] = best(c, 10, 50, (x, y) => (c.edgeDist(x, y) > 15 ? -9 : 0) + (c.wetAt ? c.wetAt(x, y) : 1) * 0.5 + lit(x, y)), toWall = Math.atan2(cy, cx), lice = [];
  for (let t = 0; t < 900 && lice.length < 18; t++) {
    const d = Math.sqrt(r()) * 7.5, [x, y] = polar(cx, cy, r() * TAU, d); if (c.edgeDist(x, y) < 3.5) continue;
    const ride = lice.length > 6 && r() < 0.3;
    if (!ride && lice.some((p) => Math.hypot(p[0] - x, p[1] - y) < 2.3)) continue;
    lice.push([x, y, toWall + (r() - 0.5) * 1.4, ride]);
  }
  // droppings first, so the lice sit over them
  for (let k = 0; k < 40; k++) { const [x, y] = polar(cx, cy, r() * TAU, 2 + Math.sqrt(r()) * 9); if (c.edgeDist(x, y) < 2.5) continue; const a = r() * TAU; sc.blob([x, y, c.floorZ(x, y) + 0.05], 0.22 + r() * 0.08, 0.13, 0.13, [Math.cos(a), Math.sin(a)], () => mul(hex('#1c140e'), 0.8 + r() * 0.5), { sp: 0.15, sh: 20 }); }
  // the shed half-skin (a woodlouse moults its back half first): pale, papery, a dome of overlapping segment plates,
  // open at its front edge
  { const [x, y] = polar(cx, cy, r() * TAU, 4 + r() * 3), a = r() * TAU, [tx, ty] = polar(x, y, a, 2.1), z = c.floorZ(x, y) + 0.1;
    sc.leaf([x, y, z + 0.35], [tx, ty, z + 0.15], 1.2, (s, q) => mul(lerp3(hex('#d4cec2'), hex('#bab2a4'), s), Math.abs(Math.sin(s * 5.5 * Math.PI)) < 0.22 ? 0.7 : 1),
      { prof: (s) => Math.sqrt(Math.max(0, 1 - s * s)) * 0.95 + 0.05, cup: -0.5, tr: 0.6, sp: 0.35, sh: 40, edge: [0.12, 0.8] });
    for (const sg of [-1, 1]) { const [ux, uy] = polar(tx, ty, a + sg * 0.5, 0.2); sc.stalk([[ux, uy, z + 0.15], [...polar(ux, uy, a + sg * 0.25, 0.7), z + 0.1]], () => 0.08, () => hex('#c8c0b0'), { tr: 0.5 }); } }   // the uropods
  const wl = crit('woodlouse');
  for (const [x, y, a, ride] of lice) wl(sc, aim(r, a), x, y, (ride ? topZ(sc, x, y) - 0.3 : c.floorZ(x, y)), { size: r() < 0.25 ? 0.6 + r() * 0.15 : 0.95 + r() * 0.25 });
  // the young: tiny, white, close by the others
  for (let k = 0; k < 4; k++) { const [x, y] = polar(cx, cy, r() * TAU, 3 + r() * 5), a = r() * TAU; sc.blob([x, y, topZ(sc, x, y) + 0.05], 0.55, 0.3, 0.25, [Math.cos(a), Math.sin(a)], (u) => mul(hex('#b8b2a6'), Math.abs(Math.sin((u + 1) * 7)) < 0.2 ? 0.8 : 1), { tr: 0.5, sp: 0.3, sh: 40 }); }
  sc.storyFocus = [cx, cy, 12];
};

// Springtails: a crowd of them, hundreds, on a sodden scrap of leaf gone to lace and on the wet soil round it, with
// more about the water standing in the low spots: grey-white specks, densest on the leaf.
STORY.springtails = (c) => {
  const { sc, r } = c;
  const [cx, cy] = best(c, 10, 40, (x, y) => (c.wetAt ? c.wetAt(x, y) : 1) - c.floorZ(x, y) * 0.2 + lit(x, y) * 0.6), a = r() * TAU, L = 7 + r() * 3, [tx, ty] = polar(cx, cy, a, L), [bx, by] = polar(cx, cy, a + Math.PI, L * 0.15), nv = vnoise(Math.floor(r() * 1e6));
  // the leaf: a skeleton, the soft tissue rotted to lace between the veins, dark and wet
  sc.leaf([bx, by, c.floorZ(bx, by) + 0.08], [tx, ty, c.floorZ(tx, ty) + 0.1], L * 0.42, (s, q, e) => {
    const vein = Math.abs(q) < 0.05 || Math.abs(Math.sin((s * 6 - Math.abs(q) * 2.2) * Math.PI)) < 0.08; return vein ? hex('#5a3e24') : mul(hex('#2e1e12'), 0.8 + 0.4 * nv(e.x * 2, e.y * 2));
  }, { cup: -0.05, tr: 0.3, sp: 0.5, sh: 40, cut: (s, q, e) => { const vein = Math.abs(q) < 0.05 || Math.abs(Math.sin((s * 6 - Math.abs(q) * 2.2) * Math.PI)) < 0.08; return !vein && nv(e.x * 1.4, e.y * 1.4) > 0.05 + 0.5 * (1 - s); } });
  const st = crit('springtails');
  for (let k = 0; k < 16; k++) { const t = r(), [x, y] = polar(...polar(cx, cy, a, t * L * 0.9), r() * TAU, r() * L * 0.3); st(sc, r, x, y, topZ(sc, x, y) - 0.05); }
  for (let k = 0; k < 6; k++) { const [x, y] = polar(cx, cy, r() * TAU, L * (0.6 + r() * 0.8)); if (c.edgeDist(x, y) > 4) st(sc, r, x, y, topZ(sc, x, y) - 0.05); }
  sc.storyFocus = [...polar(cx, cy, a, L * 0.4), L + 3];
};

// A ground beetle, out in the open where the stone was, and the fat white grub of a chafer curled in its cell in the
// soil close by (the C-shape, the brown head and legs, the dark gut showing through the swollen tail); a centipede gone
// half down a tunnel.
function grub(sc, r, x, y, z, a, L) {
  // the body along an arc of about 240°, thickening to the tail
  const span = 4.1, rho = L / span, sg = r() < 0.5 ? 1 : -1, n = 22, [ox, oy] = polar(x, y, a + Math.PI / 2 * sg, rho);
  const at = (t) => { const b = a - Math.PI / 2 * sg + sg * (t - 0.5) * span; return polar(ox, oy, b, rho); };
  for (let k = n - 1; k >= 0; k--) {
    const t = k / (n - 1), [px, py] = at(t), [qx, qy] = at(Math.min(1, t + 0.02)), d = Math.atan2(qy - py, qx - px), rr = L * (0.105 + 0.065 * smooth(0.1, 0.85, t)) * (t > 0.95 ? 0.85 : 1);
    const gut = smooth(0.55, 0.75, t) * (t < 0.97 ? 1 : 0.75), fold = k % 2 ? 0.88 : 1;
    sc.blob([px, py, z + rr * 0.55], rr * 0.95, rr, rr * 0.85, [Math.cos(d), Math.sin(d)], (u, v, up) => mul(lerp3(hex('#ece4d2'), hex('#3e3c3a'), gut * (0.5 + 0.4 * up)), fold * (0.85 + 0.15 * up)), { tr: 0.5 * (1 - gut * 0.6), sp: 0.5, sh: 50 });
  }
  // the head capsule and the three pairs of legs just behind it
  const [hx, hy] = at(-0.04), [h2x, h2y] = at(0.04), hd = Math.atan2(hy - h2y, hx - h2x), hr = L * 0.11;
  sc.blob([hx, hy, z + hr * 0.6], hr * 1.05, hr, hr * 0.8, [Math.cos(hd), Math.sin(hd)], (u) => (u > 0.75 ? hex('#3a2012') : hex('#a8642c')), { sp: 0.9, sh: 70 });
  for (let m = 0; m < 3; m++) { const [lx, ly] = at(0.07 + m * 0.045), [l2x, l2y] = at(0.09 + m * 0.045), d = Math.atan2(l2y - ly, l2x - lx), inw = d - sg * Math.PI / 2;
    sc.stalk([[lx, ly, z + L * 0.12], [...polar(lx, ly, inw + 0.3, L * 0.11), z + L * 0.13], [...polar(lx, ly, inw - 0.1, L * 0.2), z + L * 0.06]], () => L * 0.018, () => hex('#9a5a28'), { sp: 0.5 }); }
}
STORY.beetle = (c) => {
  const { sc, r } = c, [x, y] = best(c, 10, 12, lit), z = c.floorZ(x, y);
  crit('beetle')(sc, r, x, y, z);
  // the grub's cell: a smooth little hollow pressed into the floor, a shade darker
  const [gx, gy] = (() => { let b = null; for (let t = 0; t < 30; t++) { const p = polar(x, y, r() * TAU, 7 + r() * 6); if (c.edgeDist(p[0], p[1]) > 7 && (!b || lit(...p) > lit(...b))) b = p; } return b || c.inside(8); })();
  coat(sc, gx - 4, gy - 4, gx + 4, gy + 4, (px, py) => 0.45 * (1 - smooth(1.5, 3.4, Math.hypot(px - gx, py - gy))), (px, py) => mul(albAt(sc, px, py), 0.6), { lift: 0, flat: 0.5, tr: 0, sp: 0.15, sh: 20 });
  grub(sc, r, gx, gy, c.floorZ(gx, gy) - 0.2, r() * TAU, 9.5 + r() * 2);
  const g = c.grooves.length ? c.grooves[Math.floor(r() * c.grooves.length)] : null;
  if (g) crit('centipede')(sc, aim(r, Math.atan2(g[3] - g[1], g[2] - g[0])), g[0], g[1], c.floorZ(g[0], g[1]) + 0.3); else { const [a, b, zz] = c.at(7); crit('centipede')(sc, r, a, b, zz); }
  sc.storyFocus = [mix(x, gx, 0.5), mix(y, gy, 0.5), Math.hypot(x - gx, y - gy) / 2 + 7];
};
// Dried and cracked: a centipede hunting along a crack, and an old snail shell bleached chalky.
STORY.dry = (c) => {
  const { sc, r } = c, [x, y, z] = c.at(8);
  crit('centipede')(sc, r, x, y, z);
  const [sx, sy] = c.inside(8); shell(sc, r, sx, sy, c.floorZ(sx, sy), 1.6 + r() * 0.6);
  sc.storyFocus = [mix(x, sx, 0.5), mix(y, sy, 0.5), Math.max(10, Math.hypot(x - sx, y - sy) / 2 + 5)];
};
// an empty snail shell lying on its side, seen from above: the whorls a widening spiral, banded, bleached
function shell(sc, r, x, y, z, R) {
  const a0 = r() * TAU, turns = 3.6, band = r() < 0.6;
  const pts = []; for (let k = 0; k <= 120; k++) { const t = k / 120, a = a0 + t * turns * TAU, rr = R * Math.exp((t - 1) * 1.9) * 0.62; pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + 0.3 + t * R * 0.35]); }
  tube(sc, pts, (s) => R * 0.42 * Math.exp((s - 1) * 1.9) + 0.05, (s, q, e) => { const rib = Math.abs(Math.sin(e.u * 9)) < 0.2 ? 0.88 : 1, b = band && Math.abs(q - 0.2) < 0.15 ? 0.55 : 1; return mul(lerp3(hex('#cdbfa6'), hex('#e6dccb'), 0.5 + 0.5 * q), rib * b); }, { flat: 0.9, sp: 0.25, sh: 30 });
}

// one set-piece per story, in drawing order
function setPieces(c) {
  for (const k of Object.keys(STORY)) if (c.has(k)) STORY[k](c);
}

module.exports = { setPieces, mushroom, tube, coat, field, pearl };
