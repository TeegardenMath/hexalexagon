// The garden snail (Cornu aspersum) for Garden Path's trail, seen from straight above, crawling. Everything is built
// in the snail's own frame (u forward, v to its right) and placed in the scene at a heading, so the sun (fixed, upper
// left on screen) lights every heading correctly and the shadow falls to the lower right each time.
// - foot: a long soft body, tail tapering to a point behind the shell, head in front; skin of rounded tubercles in
//   oblique grooves (Worley cells), a paler line down the neck, a pale fringe at the sole's edge; wet and glossy.
// - two long eye tentacles with dark eye knobs, two short lower tentacles.
// - shell: a globular dextral shell carried a little to the snail's left, apex to the rear right. Its surface is a
//   logarithmic spiral seen down the axis: convex whorls with sutures, growth lines, the brown bands broken into
//   flames and pale flecks, a pale lip at the aperture, a glossy periostracum.
'use strict';
const { Scene, rng, clamp, mix, smooth, norm3, dot, hex, SUN } = require('./core');

const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// cellular noise: distances to the nearest two feature points (one per unit cell), and that cell's id
function worley(seed) {
  const H = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + seed * 1442695041 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j, px = cx + H(cx, cy, 1), py = cy + H(cx, cy, 2), d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; id = H(cx, cy, 3); } else if (d < f2) f2 = d;
    }
    return [f1, f2, id];
  };
}
// smooth value noise, periodic in x with period px (for functions of an angle); [-1, 1]
function pnoise1(seed, period) {
  const r = rng(seed), L = Array.from({ length: period }, () => r() * 2 - 1);
  return (x) => { const xi = Math.floor(x), f = x - xi, s = f * f * (3 - 2 * f), a = L[((xi % period) + period) % period], b = L[(((xi + 1) % period) + period) % period]; return a + (b - a) * s; };
}
function vnoise(seed) {
  const H = (x, y) => { let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 2 - 1; };
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    return mix(mix(H(xi, yi), H(xi + 1, yi), sx), mix(H(xi, yi + 1), H(xi + 1, yi + 1), sx), sy); };
}

// paint a height field over a box of the scene. hf(x, y) -> z or null; mat(x, y, z) -> [albedo, sp, sh, tr]
function field(sc, box, hf, mat) {
  const e = 0.35 / sc.ppu;
  const i0 = Math.max(0, Math.floor(sc.px(box[0]))), i1 = Math.min(sc.W - 1, Math.ceil(sc.px(box[2]))), j0 = Math.max(0, Math.floor(sc.py(box[1]))), j1 = Math.min(sc.H - 1, Math.ceil(sc.py(box[3])));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = sc.ux(i), y = sc.uy(j), z = hf(x, y); if (z === null || z <= sc.h[j * sc.W + i]) continue;
    const zx1 = hf(x + e, y), zx0 = hf(x - e, y), zy1 = hf(x, y + e), zy0 = hf(x, y - e);
    const gx = (zx1 !== null && zx0 !== null) ? (zx1 - zx0) / (2 * e) : zx1 !== null ? (zx1 - z) / e : zx0 !== null ? (z - zx0) / e : 0;
    const gy = (zy1 !== null && zy0 !== null) ? (zy1 - zy0) / (2 * e) : zy1 !== null ? (zy1 - z) / e : zy0 !== null ? (z - zy0) / e : 0;
    const [c, sp, sh, tr] = mat(x, y, z);
    sc.put(j * sc.W + i, z, c, norm3([-gx, -gy, 1]), tr || 0, sp, sh);
  }
}

const C = {
  skin: hex('#544a41'), skinD: hex('#38302a'), groove: hex('#211b17'), tub: hex('#776a5a'), fleck: hex('#bcae96'),
  head: hex('#463d35'), line: hex('#958670'), fringe: hex('#9d8e78'), sole: hex('#8c8070'),
  tent: hex('#5b5047'), tentT: hex('#3a312b'), eye: hex('#0e0b0a'),
  collar: hex('#cbbd9f'),
  shBase: hex('#6e5534'), shWarm: hex('#5e4228'), shRed: hex('#643c24'), shBand: hex('#22150c'), shBand2: hex('#34200f'), shFleck: hex('#b8955a'), shApex: hex('#6e5844'),
  lip: hex('#e2d6bc'), lipIn: hex('#7a5a3a'),
};

// Catmull-Rom through knots [[x, y], ...] (x ascending); 0 outside
const spline = (K) => (x) => {
  if (x <= K[0][0] || x >= K[K.length - 1][0]) return x === K[0][0] ? K[0][1] : 0;
  let k = 0; while (x > K[k + 1][0]) k++;
  const p0 = K[Math.max(0, k - 1)], p1 = K[k], p2 = K[k + 1], p3 = K[Math.min(K.length - 1, k + 2)], t = (x - p1[0]) / (p2[0] - p1[0]);
  const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0]), m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0]);
  const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
};

// the snail at heading `ang` (radians, screen, y down), body origin at (0, 0); opts: seed, scale
// materials carry a second, sharp specular lobe (sp2/sh2: wet glints) lit in a second pass, see lightGloss
function snail(sc, ang, opt = {}) {
  const S = opt.scale ?? 1, seed = opt.seed ?? 7;
  if (!sc.sp2) {
    sc.sp2 = new Float32Array(sc.n); sc.sh2 = new Float32Array(sc.n).fill(300); sc.curSp2 = 0; sc.curSh2 = 300;
    sc.lo = new Float32Array(sc.n).fill(-1e9); sc.curThick = 0;          // underside of thin things (tentacles), so they cast thin shadows
    const put0 = sc.put.bind(sc);
    sc.put = (i, z, c, n, tr, sp, sh) => { const ok = put0(i, z, c, n, tr, sp, sh); if (ok) { sc.sp2[i] = sc.curSp2; sc.sh2[i] = sc.curSh2; sc.lo[i] = sc.curThick ? z - sc.curThick : -1e9; } return ok; };
  }
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const W = (u, v) => [u * ca - v * sa, u * sa + v * ca];            // local -> scene
  const L = (x, y) => [x * ca + y * sa, -x * sa + y * ca];            // scene -> local
  const W3 = (p) => { const [x, y] = W(p[0], p[1]); return [x, y, p[2]]; };
  const wor = worley(seed), wor2 = worley(seed + 5), nB = vnoise(seed + 9), nE = vnoise(seed + 11);
  const bb = (pts, pad) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [u, v] of pts) { const [x, y] = W(u, v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0 - pad, y0 - pad, x1 + pad, y1 + pad]; };

  // ---- foot and head ----
  const uT = -12.4 * S, uH = 10.9 * S;
  const wK = spline([[-12.4, 0.12], [-11.7, 0.5], [-9.5, 1.2], [-6, 1.85], [-2, 2.02], [2.5, 1.8], [5.5, 1.6], [7.6, 1.62], [8.8, 1.5], [9.8, 1.2], [10.5, 0.75], [10.9, 0]].map(([u, w]) => [u * S, w * S]));
  const hK = spline([[-12.4, 0.2], [-10.5, 0.75], [-7, 1.55], [-3, 1.95], [2, 1.9], [5.5, 1.72], [8.2, 1.92], [9.8, 1.55], [10.9, 0.5]].map(([u, h]) => [u * S, h * S]));
  const halfW = (u) => (u <= uT || u >= uH ? 0 : Math.max(0, wK(u) * (1 + 0.03 * nE(u * 0.8, 3))));
  const tub = (u, v) => wor((u + 0.55 * Math.abs(v)) / (0.38 * S), Math.abs(v) / (0.3 * S) + (v < 0 ? 50 : 0));
  const bodyZ = (u, v) => {
    const w = halfW(u); if (w <= 0) return null; const q = Math.abs(v) / w; if (q >= 1) return null;
    const qd = q / 0.87, dor = qd < 1 ? (1 - qd * qd) ** 0.6 : 0;          // the rounded back
    const fr = 0.2 * S * (1 - smooth(0.88, 1, q));                          // the flat fringe of the sole
    let z = Math.max(hK(u) * dor, fr) + 0.04;
    const [f1, f2] = tub(u, v), g = clamp((f2 - f1) / 0.45);
    z += S * (0.05 * Math.sqrt(g) - 0.018) * dor;                            // tubercles, grooves between
    return Math.max(0.02, z);
  };
  const bodyMat = (u, v, z) => {
    const w = halfW(u), q = Math.abs(v) / (w || 1);
    const [f1, f2, id] = tub(u, v), g = clamp((f2 - f1) / 0.45);
    let c = lerp3(C.skin, C.skinD, clamp(0.4 + nB(u * 0.3, v * 0.45) * 0.45 + 0.3 * smooth(0.45, 0.85, q)));
    if (u > 3 * S) c = lerp3(c, C.head, smooth(3 * S, 9 * S, u) * 0.6);
    c = lerp3(c, C.tub, clamp(g * 1.3 - 0.45) * (0.1 + 0.2 * id));          // tubercle crowns a little paler
    c = lerp3(c, C.groove, (1 - smooth(0.02, 0.2, g)) * 0.35);               // grooves
    const [s1] = wor2(u / (0.42 * S), v / (0.42 * S)); if (s1 < 0.11 && id > 0.6) c = lerp3(c, C.fleck, 0.45 * (1 - smooth(0.06, 0.11, s1)));   // pale specks
    if (u > -1 * S && u < 9.6 * S) c = lerp3(c, C.line, (1 - smooth(0.04, 0.17, q)) * 0.5 * smooth(-1 * S, 2.5 * S, u));   // pale line down the neck
    c = lerp3(c, C.fringe, smooth(0.88, 0.97, q) * 0.5);                    // the foot fringe
    sc.curSp2 = 1.1; sc.curSh2 = 260;
    return [c, 0.32, 30, 0.12];
  };
  field(sc, bb([[uT, -2.3 * S], [uT, 2.3 * S], [uH, -2.3 * S], [uH, 2.3 * S]], 0.5), (x, y) => { const [u, v] = L(x, y); return bodyZ(u, v); }, (x, y, z) => { const [u, v] = L(x, y); return bodyMat(u, v, z); });

  // ---- tentacles ----
  const tentacle = (side, base, az, el, len, r0, r1, bulb, curl) => {
    const pts = [base.slice()]; const n = 18;
    for (let k = 1; k <= n; k++) {
      const s = k / n, a = az * side + curl * side * s * s, e = el - 0.3 * s * s, p = pts[k - 1], d = len / n;
      pts.push([p[0] + Math.cos(e) * Math.cos(a) * d, p[1] + Math.cos(e) * Math.sin(a) * d, p[2] + Math.sin(e) * d]);
    }
    const wp = pts.map(W3);
    sc.curSp2 = 0.9; sc.curSh2 = 220; sc.curThick = 2 * r0;
    sc.stalk(wp, (s) => mix(r0, r1, s ** 0.6) * (1 + 0.06 * Math.sin(s * 47)), (s) => lerp3(C.tent, C.tentT, s ** 1.5), { tr: 0.6, sp: 0.2, sh: 30 });
    if (bulb) {
      const tip = wp[wp.length - 1], pr = wp[wp.length - 2], dx = tip[0] - pr[0], dy = tip[1] - pr[1], dl = Math.hypot(dx, dy) || 1;
      sc.curThick = 2.2 * bulb;
      sc.blob([tip[0], tip[1], tip[2] - bulb * 0.5], bulb * 1.2, bulb, bulb * 1.05, [dx / dl, dy / dl], (bu) => (bu > 0.15 ? C.eye : C.tentT), { sp: 0.4, sh: 60, tr: 0.1 });
    }
    sc.curThick = 0;
  };
  for (const side of [-1, 1]) {
    tentacle(side, [8.8 * S, side * 0.68 * S, hK(8.8 * S) - 0.2 * S], 0.36, 0.62, 6.6 * S, 0.28 * S, 0.12 * S, 0.22 * S, 0.16);
    tentacle(side, [10.0 * S, side * 0.72 * S, 0.75 * S], 0.72, -0.22, 1.35 * S, 0.22 * S, 0.13 * S, 0, 0.2);
  }

  // ---- shell: a tube swept along a logarithmic helicospiral (dextral, about 4.5 whorls), splatted into the height
  // buffer, so the spire, the sutures, the overlap of the whorls and the foreshortened pattern all come out of the
  // geometry. Tube coordinates: th along the coil (0 at the aperture, negative toward the apex), ph around the tube
  // (0 at the periphery, +pi/2 toward the apex side). Spiral bands are functions of ph, growth lines of th.
  const TAU = Math.PI * 2, K = Math.log(opt.wx ?? 2.25) / TAU, RT = opt.rt ?? 0.72, TD = opt.td ?? 1.05, TH0 = -4.4 * TAU;
  const e3 = norm3(opt.axis ?? [-0.4, 0.75, 0.55]);                      // coil axis, toward the apex: to the right, back a little, up
  // note: the scene's frame (x right, y down, z up) is left-handed, so 'hand' is set by eye against photographs
  const hand = opt.hand ?? -1;
  const apd = opt.apd ?? [1, -0.2, -0.7];                               // from the axis to the aperture: front, a little left, down
  const e1 = norm3([apd[0] - dot(apd, e3) * e3[0], apd[1] - dot(apd, e3) * e3[1], apd[2] - dot(apd, e3) * e3[2]]);
  const e2 = [e3[1] * e1[2] - e3[2] * e1[1], e3[2] * e1[0] - e3[0] * e1[2], e3[0] * e1[1] - e3[1] * e1[0]];
  const frame = (th) => { const c = Math.cos(th), s = -hand * Math.sin(th); return [c * e1[0] + s * e2[0], c * e1[1] + s * e2[1], c * e1[2] + s * e2[2]]; };
  const lipR = (th) => 1 + 0.07 * smooth(-0.18, -0.02, th);              // the lip flares a little
  const pt = (th, ph) => {                                               // shell units, before placing
    const rho = Math.exp(K * th), R = frame(th), r = RT * rho * lipR(th), cp = Math.cos(ph), sp = Math.sin(ph);
    const n = [cp * R[0] + sp * e3[0], cp * R[1] + sp * e3[1], cp * R[2] + sp * e3[2]];
    return [rho * R[0] - TD * rho * e3[0] + r * n[0], rho * R[1] - TD * rho * e3[1] + r * n[1], rho * R[2] - TD * rho * e3[2] + r * n[2], n];
  };
  // fit: scale so the shell is opt.size wide, centre it over sc0, rest its lowest point on the body
  const sc0 = [-2.8 * S, -0.5 * S], SZ = (opt.size ?? 12.8) * S;
  let b0 = [1e9, 1e9, 1e9], b1 = [-1e9, -1e9, -1e9];
  for (let th = -2 * TAU; th <= 0; th += 0.05) for (let ph = 0; ph < TAU; ph += 0.1) { const q = pt(th, ph); for (let k = 0; k < 3; k++) { b0[k] = Math.min(b0[k], q[k]); b1[k] = Math.max(b1[k], q[k]); } }
  const sk = SZ / Math.max(b1[0] - b0[0], b1[1] - b0[1]), off = [sc0[0] - (b0[0] + b1[0]) / 2 * sk, sc0[1] - (b0[1] + b1[1]) / 2 * sk, 1.15 * S - b0[2] * sk];
  const gl = pnoise1(seed + 21, 4093), gl2 = pnoise1(seed + 22, 4091), fP = pnoise1(seed + 31, 4079), fl = vnoise(seed + 23), fl2 = vnoise(seed + 24), wear = vnoise(seed + 25), wr2 = vnoise(seed + 26);
  const shellCol = (th, ph) => {
    const tw = -th / TAU;                                                // whorls back from the aperture
    const gro = gl(th * 11), gro2 = gl2(th * 37);
    let c = lerp3(C.shBase, C.shWarm, clamp(0.5 + 0.7 * fl(th * 0.9, ph * 1.5)));
    c = lerp3(c, C.shRed, smooth(0.6, 1.5, ph) * 0.45);
    // dark spiral bands (wavy-edged), broken into flames by pale zigzag streaks that follow the growth lines, and flecked
    const pq = ph + 0.12 * fl(th * 1.3, ph * 1.5 + 5) + 0.05 * fl2(th * 5, ph * 4);
    const bw = (b, wd) => smooth(wd, wd * 0.2, Math.abs(pq - b));
    const B = Math.max(bw(1.3, 0.17) * 0.9, bw(0.8, 0.29), bw(0.2, 0.31), bw(-0.38, 0.26), bw(-0.85, 0.18) * 0.85);
    const zig = 0.3 * Math.abs(((pq * 2.6 + 0.5 * fl(th * 2, ph)) % 2 + 2) % 2 - 1);
    const st = th * 3.6 + zig + 0.9 * fl(th * 0.7 + 7, ph * 1.2);
    const streak = smooth(0.3, 0.7, fP(st)) * smooth(-0.3, 0.3, fl2(th * 1.6, ph * 2.5));
    const fleck = smooth(0.5, 0.75, fl2(th * 9 + 3, ph * 12));
    const pale = Math.max(streak * 0.85, fleck * 0.6);
    c = lerp3(c, lerp3(C.shBand, C.shBand2, clamp(0.5 + gro + 0.5 * fl(th * 3, ph * 3))), B * (1 - pale) * 0.95);
    c = lerp3(c, C.shFleck, pale * smooth(0.1, 0.6, B) * 0.45);
    c = mul3(c, 0.92 + 0.08 * gro + 0.05 * gro2);                        // growth lines
    if (tw > 1.6) c = lerp3(c, lerp3(C.shApex, C.shRed, 0.25 + 0.4 * wear(th, ph)), clamp((tw - 1.6) * 0.45) * 0.85);   // spire: worn, plainer
    const young = smooth(-0.7, -0.3, th);                                // the newest growth behind the lip: plain
    c = lerp3(c, lerp3(C.shWarm, C.shRed, 0.4), young * 0.6);
    c = lerp3(c, C.lip, smooth(-0.12, -0.03, th));                       // the pale lip
    return c;
  };
  {
    const ppu = sc.ppu, stepL = 0.45 / ppu, tr = 0.04;
    for (let th = TH0; th <= 0;) {
      const rho = Math.exp(K * th) * sk, r = RT * rho * lipR(th), dth = stepL / (rho * (1 + RT * 1.1)), nph = Math.max(12, Math.ceil(TAU * r / stepL));
      const sp2 = th < -1.6 * TAU ? 0.2 : 0.4;
      for (let k = 0; k < nph; k++) {
        const ph = -Math.PI + TAU * k / nph, q = pt(th, ph), u = q[0] * sk + off[0], v = q[1] * sk + off[1], z = q[2] * sk + off[2];
        const [x, y] = W(u, v), i = Math.round(sc.px(x) - 0.5), j = Math.round(sc.py(y) - 0.5);
        if (i < 0 || j < 0 || i >= sc.W || j >= sc.H || z <= sc.h[j * sc.W + i]) continue;
        // growth-line ridges and the fine wrinkling of the shell surface tilt the normal a little
        const q2 = pt(th + 0.004, ph), tl = Math.hypot(q2[0] - q[0], q2[1] - q[1], q2[2] - q[2]) || 1, tg = [(q2[0] - q[0]) / tl, (q2[1] - q[1]) / tl, (q2[2] - q[2]) / tl];
        const bump = 0.1 * gl(th * 70 / (1 + 2 * Math.exp(K * th))) + 0.07 * wr2(th * 30, ph * 9), n0 = q[3], n = [n0[0] + tg[0] * bump, n0[1] + tg[1] * bump, n0[2] + tg[2] * bump], [nx, ny] = W(n[0], n[1]);
        sc.curSp2 = sp2; sc.curSh2 = 260;
        sc.put(j * sc.W + i, z, shellCol(th, ph), norm3([nx, ny, n[2]]), tr, 0.06, 10);
      }
      th += dth;
    }
  }
  return sc;
}
// core's light(), with two changes: thin things (sc.lo) only shadow rays that pass through them, not everything below
// (a heightfield would turn a raised tentacle into a wall down to the ground); and a second, sharp specular lobe
// (sp2/sh2) for wet glints and the shell's gloss
function lightGloss(sc, opt = {}) {
  const { W, H, ppu } = sc, h = sc.h, lo = sc.lo, out = new Float32Array(W * H * 4);
  const l2 = Math.hypot(SUN[0], SUN[1]), dxs = SUN[0] / l2, dys = SUN[1] / l2, rise = SUN[2] / l2 / ppu;
  const maxD = (opt.shadowLen ?? 26) * ppu, soft = opt.soft ?? 7;
  const AOD = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]], aoR = (opt.aoR ?? 2.5) * ppu;
  const vis = (i, j, z0) => {
    let v = 1;
    for (let k = 1.5; k < maxD; k += 1) {
      const fx = i + dxs * k, fy = j + dys * k, x0 = Math.floor(fx), y0 = Math.floor(fy); if (x0 < 0 || y0 < 0 || x0 >= W - 1 || y0 >= H - 1) break;
      const rz = z0 + rise * k;
      for (let c4 = 0; c4 < 4; c4++) {     // all four pixels around the ray, so thin things never fall between samples
        const q = (y0 + (c4 >> 1)) * W + x0 + (c4 & 1), hz = h[q];
        if (hz > rz && (!lo || lo[q] < rz)) { const pen = Math.min(hz - rz, lo && lo[q] > -1e8 ? rz - lo[q] : 1e9) * soft * ppu / k; v = Math.min(v, clamp(1 - pen)); if (v <= 0) return 0; }
      }
    }
    return v;
  };
  const ao = (i, j, z0) => {
    let a = 0;
    for (const [ax, ay] of AOD) { let m = 0; for (let k = 2; k <= aoR; k *= 1.6) { const x = Math.round(i + ax * k), y = Math.round(j + ay * k); if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x, hz = h[q]; if (hz > -1e8 && !(lo && lo[q] > z0)) m = Math.max(m, (hz - z0) / (k / ppu)); } a += 1 - clamp(Math.atan(m) / 1.15); }
    return a / AOD.length;
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i, z = h[p], o = p * 4;
    if (z < -1e8) { if (sc.recv !== null) { const v = vis(i, j, sc.recv), a = ao(i, j, sc.recv); out[o + 3] = clamp((1 - v) * (opt.shadowA ?? 0.62) + (1 - a) * 0.5); } continue; }
    const k3 = p * 3, n = [sc.nrm[k3], sc.nrm[k3 + 1], sc.nrm[k3 + 2]], c = [sc.alb[k3], sc.alb[k3 + 1], sc.alb[k3 + 2]];
    const v = vis(i, j, z + 0.02), a = ao(i, j, z), nl = dot(n, SUN), tr = sc.tr[p];
    const dif = Math.max(0, nl) * v, wrap = tr > 0 ? Math.max(0, (nl + 0.35) / 1.35) * v : dif;
    const sky = a * (0.55 + 0.45 * n[2]), bn = a * (0.5 - 0.5 * n[2]);
    const back = tr * v * (Math.max(0, -nl) * 0.9 + 0.22);
    const nh = Math.max(0, dot(n, HV)), spec = v * (sc.sp[p] * Math.pow(nh, sc.sh[p]) + (sc.sp2 ? sc.sp2[p] * Math.pow(nh, sc.sh2[p]) : 0));
    for (let ch = 0; ch < 3; ch++) {
      const tc = Math.pow(c[ch], 0.75) * [1.08, 1.05, 0.55][ch];
      out[o + ch] = c[ch] * (SUNC[ch] * (tr > 0 ? mix(dif, wrap, 0.5) : dif) + SKYC[ch] * sky + BOUNCE[ch] * bn + CLAY[ch] * bn * (opt.clay ?? 1)) + tc * SUNC[ch] * back + spec * SUNC[ch] + sc.em[k3 + ch];
    }
    out[o + 3] = 1;
  }
  return out;
}
const SUNC = [1.0, 0.86, 0.66].map((v) => v * 2.3), SKYC = [0.42, 0.56, 0.86].map((v) => v * 0.5), BOUNCE = [0.36, 0.24, 0.14].map((v) => v * 0.25);
const HV = norm3([SUN[0], SUN[1], SUN[2] + 1]);
const CLAY = [0.62, 0.3, 0.16];      // sunlit terracotta all round, bouncing warm light up into the shaded sides

// a scene holding the snail at a heading (degrees), with room for its shadow; ppu = render resolution
function snailScene(deg, opt = {}) {
  const ppu = opt.ppu ?? 18, D = opt.D ?? 46, sc = new Scene(D, D, ppu, -D / 2 + 3, -D / 2 + 3); sc.recv = 0;
  snail(sc, deg * Math.PI / 180, opt);
  return sc;
}

module.exports = { snail, snailScene, worley, field, lightGloss };
