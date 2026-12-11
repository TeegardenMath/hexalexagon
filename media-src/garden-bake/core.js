// Offline renderer for the Garden Path medium (a dev tool; nothing here ships).
// The scene is a top-down height buffer, the same view the game has: every pixel keeps the highest surface over it
// with its albedo, normal, translucency and gloss. Geometry is splatted from small primitives (leaves, stalks,
// ellipsoids, a ground field). Lighting is a low warm sun from the upper left on screen plus a blue sky:
// shadows are ray-marched through the height buffer (so a single seta casts its own thin shadow), sky light is
// occluded by a horizon test, and thin tissue (moss leaves, petals, capsules) lets sunlight through from behind.
// Rendered supersampled and box-filtered down, then written as PNG.
'use strict';
const fs = require('fs'), zlib = require('zlib');

// ---------- PNG ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, c]); }
function writePNG(file, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; ih[10] = 0; ih[11] = 0; ih[12] = 0;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

// ---------- maths ----------
const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; };
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const srgb2lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lin2srgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const hex = (h) => [1, 3, 5].map((i) => srgb2lin(parseInt(h.slice(i, i + 2), 16) / 255));
// value noise (non-periodic), smooth, in [-1,1]
function vnoise(seed) {
  const H = (x, y) => { let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 2 - 1; };
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    return mix(mix(H(xi, yi), H(xi + 1, yi), sx), mix(H(xi, yi + 1), H(xi + 1, yi + 1), sx), sy); };
}
function fbm(seed, oct = 4) { const ns = Array.from({ length: oct }, (_, i) => vnoise(seed + i * 101)); return (x, y) => { let v = 0, a = 1, f = 1, t = 0; for (const n of ns) { v += n(x * f, y * f) * a; t += a; a *= 0.5; f *= 2.03; } return v / t; }; }

// light: low sun from the upper left on screen (screen y points down), plus sky
const SUN = norm3([-0.62, -0.5, 0.6]);
const SUNC = [1.0, 0.86, 0.66].map((v) => v * 2.3);
const SKYC = [0.42, 0.56, 0.86].map((v) => v * 0.5);
const BOUNCE = [0.36, 0.24, 0.14].map((v) => v * 0.25);
const HV = norm3([SUN[0], SUN[1], SUN[2] + 1]);

class Scene {
  // a window of wu x hu board units, x0/y0 at its top-left, ppu pixels per unit (render resolution)
  constructor(wu, hu, ppu, x0 = 0, y0 = 0) {
    this.ppu = ppu; this.W = Math.ceil(wu * ppu); this.H = Math.ceil(hu * ppu); this.x0 = x0; this.y0 = y0;
    const n = this.W * this.H; this.n = n;
    this.h = new Float32Array(n).fill(-1e9); this.alb = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3);
    this.tr = new Float32Array(n); this.sp = new Float32Array(n); this.sh = new Float32Array(n); this.em = new Float32Array(n * 3);
    this.recv = null;   // height of a shadow-receiving plane for empty pixels (the stones), or null
    this.occ = new Uint8Array(n); this.am = new Float32Array(n).fill(1);   // occluder-only pixels (cast shadows, never drawn); alpha multiplier
  }
  px(x) { return (x - this.x0) * this.ppu; } py(y) { return (y - this.y0) * this.ppu; }
  ux(i) { return this.x0 + (i + 0.5) / this.ppu; } uy(j) { return this.y0 + (j + 0.5) / this.ppu; }
  put(i, z, c, n, tr = 0, sp = 0, sh = 20) {
    if (z <= this.h[i]) return; this.h[i] = z; const k = i * 3;
    this.alb[k] = c[0]; this.alb[k + 1] = c[1]; this.alb[k + 2] = c[2];
    this.nrm[k] = n[0]; this.nrm[k + 1] = n[1]; this.nrm[k + 2] = n[2]; this.tr[i] = tr; this.sp[i] = sp; this.sh[i] = sh;
    this.em[k] = this.em[k + 1] = this.em[k + 2] = 0; this.occ[i] = this.curOcc || 0;
    if (this.lt) { this.lt[i] = 0; this.fz[i] = 0; this.lid[i] = 0; }   // thin-tissue channels (only once a sheet has been drawn)
    return true;
  }
  // a flat-ish blade: base b, tip t (3D, units), half-width w; prof(s) shapes the outline along s in 0..1;
  // col(s, q) gives albedo (q is -1..1 across); cup bends the margins up (+) or down (-)
  // Optional surface detail (all off by default; callbacks get (s, q, e) where e is a reused object:
  //   e.x, e.y  board position;  e.u  distance from the base along the leaf (units);  e.v  signed distance from the
  //   midrib (units);  e.d  distance in from the margin (units);  e.L, e.w  the leaf's length and half-width):
  //   col(s, q, e)            albedo (e is passed to every col, so old two-argument callbacks are unaffected)
  //   cut(s, q, e)            true to leave a hole (nibbles, notches, ragged margins)
  //   bump(s, q, e) -> [a, b] extra normal tilt across (toward +q) and along (toward the tip): veins, blisters, hairs
  //   dz(s, q, e)             extra height (puckering, raised veins); also seen by shadows and AO
  //   tr, sp, sh              each may be a function (s, q, e) for per-pixel translucency, gloss and sharpness
  //   edge: [width, k]        multiplies albedo by k at the margin, easing to 1 over width units (a darker, thicker rim)
  leaf(b, t, w, col, opt = {}) {
    const dx = t[0] - b[0], dy = t[1] - b[1], dz = t[2] - b[2], L2 = dx * dx + dy * dy, L = Math.sqrt(L2);
    const dir = norm3([dx, dy, dz]); let side = norm3(cross(dir, [0, 0, 1])); if (!isFinite(side[0]) || Math.hypot(...side) < 0.5) side = [1, 0, 0];
    if (opt.roll) { const c = Math.cos(opt.roll), s = Math.sin(opt.roll), up = cross(side, dir); side = norm3([side[0] * c + up[0] * s, side[1] * c + up[1] * s, side[2] * c + up[2] * s]); }
    let nrm0 = norm3(cross(side, dir)); if (nrm0[2] < 0) nrm0 = nrm0.map((v) => -v);
    const prof = opt.prof || ((s) => Math.sin(Math.PI * Math.pow(s, 0.65)) * (1 - 0.15 * s));
    const cup = opt.cup ?? 0.15, tr = opt.tr ?? 0.5, sp = opt.sp ?? 0.08, shn = opt.sh ?? 18;
    const sw = Math.abs(side[0]) + Math.abs(side[1]);   // projected width factor
    const x0 = Math.min(b[0], t[0]) - w - 0.1, x1 = Math.max(b[0], t[0]) + w + 0.1, y0 = Math.min(b[1], t[1]) - w - 0.1, y1 = Math.max(b[1], t[1]) + w + 0.1;
    const i0 = Math.max(0, Math.floor(this.px(x0))), i1 = Math.min(this.W - 1, Math.ceil(this.px(x1))), j0 = Math.max(0, Math.floor(this.py(y0))), j1 = Math.min(this.H - 1, Math.ceil(this.py(y1)));
    const sx = side[0], sy = side[1], sl2 = sx * sx + sy * sy;
    const e = { x: 0, y: 0, u: 0, v: 0, d: 0, L: Math.hypot(dx, dy, dz), w }, bump = opt.bump, dzf = opt.dz, edge = opt.edge;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = this.ux(i) - b[0], Y = this.uy(j) - b[1];
      // solve X,Y = s*(dx,dy) + q*w*(sx,sy) for s,q (2x2)
      const det = dx * sy * w - dy * sx * w; if (Math.abs(det) < 1e-6) continue;
      const s = (X * sy * w - Y * sx * w) / det, q = (dx * Y - dy * X) / det;
      if (s < 0 || s > 1) continue; const pw = prof(s); if (pw <= 0 || Math.abs(q) > pw) continue;
      const qq = q / pw; e.x = X + b[0]; e.y = Y + b[1]; e.u = s * e.L; e.v = q * w; e.d = (pw - Math.abs(q)) * w;
      if (opt.cut && opt.cut(s, qq, e)) continue; const ar = opt.arch || 0, z = b[2] + dz * s + w * q * side[2] + cup * w * (qq * qq) * pw + ar * 4 * s * (1 - s) + (dzf ? dzf(s, qq, e) : 0);
      const sl = ar ? ar * 4 * (1 - 2 * s) / (L || 1) : 0, rp = opt.ripple ? opt.ripple(s, qq) : 0;   // arch along the leaf; ripple tilts across it
      let n;
      if (bump) { const [ba, bb] = bump(s, qq, e), ta = qq * cup * 2.2 + rp + ba, tb = sl + bb; n = norm3([nrm0[0] - side[0] * ta - dir[0] * tb, nrm0[1] - side[1] * ta - dir[1] * tb, nrm0[2] - side[2] * ta - dir[2] * bb]); }
      else n = norm3([nrm0[0] - side[0] * (qq * cup * 2.2 + rp) - dir[0] * sl, nrm0[1] - side[1] * (qq * cup * 2.2 + rp) - dir[1] * sl, nrm0[2] - side[2] * (qq * cup * 2.2 + rp)]);
      let c = col(s, qq, e); if (edge && e.d < edge[0]) { const k = mix(edge[1], 1, e.d / edge[0]); c = [c[0] * k, c[1] * k, c[2] * k]; }
      this.put(j * this.W + i, z, c, n, typeof tr === 'function' ? tr(s, qq, e) : tr, typeof sp === 'function' ? sp(s, qq, e) : sp, typeof shn === 'function' ? shn(s, qq, e) : shn);
    }
  }
  // A thin sheet of living tissue with real 3D form: f(s, q) -> [x, y, z] maps the parameter square (s 0..1,
  // q opt.q0..opt.q1, default -1..1) onto the curled, twisted, drooping blade. It is tessellated (opt.ns x opt.nq) and
  // rasterised from above, so rolled margins, tips curling under and folds all show, and where the underside faces
  // up e.back is true (draw it paler). Pixels it covers are "thin": light() lets the sun through them, tinted by the
  // tissue, onto whatever lies below (green, stacking shadows), and lights them from behind where they face away
  // from the sun. Callbacks get (s, q, e): e.x, e.y board position, e.back, and whatever opt.uv(s, q, e) fills in
  // (the leaf's own u, v, d, as for leaf()). Options as leaf(): col, cut, bump (tilt across q and along s), edge, sp,
  // sh; plus lt (0..1 or (s, q, e) => ..: how much light the tissue passes; thin margins and young leaves most,
  // veins least) and fz (0..1 or fn: hairs that catch the sun as a soft silvery sheen).
  sheet(f, col, opt = {}) {
    if (!this.lt) { this.lt = new Float32Array(this.n); this.fz = new Float32Array(this.n); this.lid = new Int32Array(this.n); this.nid = 0; }
    const id = ++this.nid, ns = Math.max(1, opt.ns ?? 24), nq = Math.max(1, opt.nq ?? 12), q0 = opt.q0 ?? -1, q1 = opt.q1 ?? 1, ppu = this.ppu;
    const NV = (ns + 1) * (nq + 1), P = new Float32Array(NV * 3), N = new Float32Array(NV * 3), T = new Float32Array(NV * 3), B = new Float32Array(NV * 3);
    const es = 1e-3, eq = 1e-3 * (q1 - q0);
    for (let a = 0; a <= ns; a++) for (let b = 0; b <= nq; b++) {
      const s = a / ns, q = q0 + (q1 - q0) * b / nq, k = (a * (nq + 1) + b) * 3, p = f(s, q);
      P[k] = this.px(p[0]); P[k + 1] = this.py(p[1]); P[k + 2] = p[2];
      const sa = Math.max(0, s - es), sb = Math.min(1, s + es), qa = Math.max(q0, q - eq), qb = Math.min(q1, q + eq);
      const fa = f(sa, q), fb = f(sb, q), ga = f(s, qa), gb = f(s, qb);
      const ts = norm3([fb[0] - fa[0], fb[1] - fa[1], fb[2] - fa[2]]), tq = norm3([gb[0] - ga[0], gb[1] - ga[1], gb[2] - ga[2]]), nn = norm3(cross(ts, tq));
      T[k] = ts[0]; T[k + 1] = ts[1]; T[k + 2] = ts[2]; B[k] = tq[0]; B[k + 1] = tq[1]; B[k + 2] = tq[2]; N[k] = nn[0]; N[k + 1] = nn[1]; N[k + 2] = nn[2];
    }
    const e = { x: 0, y: 0, u: 0, v: 0, d: 1, back: false }, uv = opt.uv, cut = opt.cut, bump = opt.bump, edge = opt.edge;
    const over = opt.over ?? 0;   // drawn over earlier surfaces up to this much higher (a leaf laid on another, never through it)
    const fv = (x, s, q) => (typeof x === 'function' ? x(s, q, e) : x);
    const tri = (A, Bk, C, sA, qA, sB, qB, sC, qC) => {
      const ax = P[A], ay = P[A + 1], bx = P[Bk], by = P[Bk + 1], cx = P[C], cy = P[C + 1];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-9) return;
      const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)), i1 = Math.min(this.W - 1, Math.ceil(Math.max(ax, bx, cx) - 0.5)), j0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5)), j1 = Math.min(this.H - 1, Math.ceil(Math.max(ay, by, cy) - 0.5));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const X = i + 0.5, Y = j + 0.5;
        const w0 = ((bx - X) * (cy - Y) - (by - Y) * (cx - X)) / area, w1 = ((cx - X) * (ay - Y) - (cy - Y) * (ax - X)) / area, w2 = 1 - w0 - w1;
        if (w0 < -1e-5 || w1 < -1e-5 || w2 < -1e-5) continue;
        const p = j * this.W + i, z = w0 * P[A + 2] + w1 * P[Bk + 2] + w2 * P[C + 2]; if (z + over <= this.h[p]) continue;
        const s = w0 * sA + w1 * sB + w2 * sC, q = w0 * qA + w1 * qB + w2 * qC;
        let n = [w0 * N[A] + w1 * N[Bk] + w2 * N[C], w0 * N[A + 1] + w1 * N[Bk + 1] + w2 * N[C + 1], w0 * N[A + 2] + w1 * N[Bk + 2] + w2 * N[C + 2]];
        e.x = this.ux(i); e.y = this.uy(j); e.back = n[2] < 0; if (uv) uv(s, q, e);
        if (cut && cut(s, q, e)) continue;
        if (bump) {
          const [ba, bb] = bump(s, q, e), t = [w0 * T[A] + w1 * T[Bk] + w2 * T[C], w0 * T[A + 1] + w1 * T[Bk + 1] + w2 * T[C + 1], w0 * T[A + 2] + w1 * T[Bk + 2] + w2 * T[C + 2]], bq = [w0 * B[A] + w1 * B[Bk] + w2 * B[C], w0 * B[A + 1] + w1 * B[Bk + 1] + w2 * B[C + 1], w0 * B[A + 2] + w1 * B[Bk + 2] + w2 * B[C + 2]];
          n = [n[0] - bq[0] * ba - t[0] * bb, n[1] - bq[1] * ba - t[1] * bb, n[2] - bq[2] * ba - t[2] * bb];
        }
        n = norm3(n); if (n[2] < 0) n = [-n[0], -n[1], -n[2]];   // shade the face we see
        let c = col(s, q, e); if (edge && e.d < edge[0]) { const k = mix(edge[1], 1, e.d / edge[0]); c = [c[0] * k, c[1] * k, c[2] * k]; }
        const lt = clamp(fv(opt.lt ?? 0.5, s, q));
        if (over > 0 && z <= this.h[p]) this.h[p] = z - 1e-3;   // let put() take it
        if (this.put(p, z, c, n, lt, fv(opt.sp ?? 0.06, s, q), fv(opt.sh ?? 16, s, q))) { this.lt[p] = Math.max(1e-3, lt); this.fz[p] = fv(opt.fz ?? 0, s, q); this.lid[p] = id; }
      }
    };
    for (let a = 0; a < ns; a++) for (let b = 0; b < nq; b++) {
      const k00 = (a * (nq + 1) + b) * 3, k01 = k00 + 3, k10 = k00 + (nq + 1) * 3, k11 = k10 + 3;
      const s0 = a / ns, s1 = (a + 1) / ns, qa = q0 + (q1 - q0) * b / nq, qb = q0 + (q1 - q0) * (b + 1) / nq;
      tri(k00, k10, k11, s0, qa, s1, qa, s1, qb); tri(k00, k11, k01, s0, qa, s1, qb, s0, qb);
    }
    return id;
  }
  // a round stalk along points pts (3D), radius r(s)
  stalk(pts, r, col, opt = {}) {
    const tr = opt.tr ?? 0.25, sp = opt.sp ?? 0.25, shn = opt.sh ?? 30;
    let tot = 0; const seg = []; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); seg.push([a, b, tot, l]); tot += l; }
    for (const [a, b, s0, l] of seg) {
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, rr = Math.max(r(s0 / tot), r((s0 + l) / tot));
      const x0 = Math.min(a[0], b[0]) - rr, x1 = Math.max(a[0], b[0]) + rr, y0 = Math.min(a[1], b[1]) - rr, y1 = Math.max(a[1], b[1]) + rr;
      const i0 = Math.max(0, Math.floor(this.px(x0))), i1 = Math.min(this.W - 1, Math.ceil(this.px(x1))), j0 = Math.max(0, Math.floor(this.py(y0))), j1 = Math.min(this.H - 1, Math.ceil(this.py(y1)));
      const ln = Math.sqrt(l2) || 1, nx = -dy / ln, ny = dx / ln;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const X = this.ux(i) - a[0], Y = this.uy(j) - a[1]; let u = l2 > 1e-9 ? (X * dx + Y * dy) / l2 : 0; u = clamp(u);
        const s = (s0 + u * l) / tot, rad = r(s), px = X - dx * u, py = Y - dy * u, d = Math.hypot(px, py); if (d > rad) continue;
        const q = (px * nx + py * ny) / rad, up = Math.sqrt(Math.max(0, 1 - q * q));
        const z = a[2] + (b[2] - a[2]) * u + up * rad;
        this.put(j * this.W + i, z, col(s), norm3([nx * q, ny * q, up]), tr, sp, shn);
      }
    }
  }
  // an ellipsoid with centre c, radius a along the projected axis ax (2D unit), b across, height hz
  blob(c, a, b, hz, ax, col, opt = {}) {
    const tr = opt.tr ?? 0, sp = opt.sp ?? 0.1, shn = opt.sh ?? 20, R = Math.max(a, b);
    const i0 = Math.max(0, Math.floor(this.px(c[0] - R))), i1 = Math.min(this.W - 1, Math.ceil(this.px(c[0] + R))), j0 = Math.max(0, Math.floor(this.py(c[1] - R))), j1 = Math.min(this.H - 1, Math.ceil(this.py(c[1] + R)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = this.ux(i) - c[0], Y = this.uy(j) - c[1], u = (X * ax[0] + Y * ax[1]) / a, v = (-X * ax[1] + Y * ax[0]) / b, q = u * u + v * v; if (q >= 1) continue;
      const up = Math.sqrt(1 - q), z = c[2] + hz * up;
      const n = norm3([(u * ax[0] - v * ax[1]) * hz / R, (u * ax[1] + v * ax[0]) * hz / R, up]);
      this.put(j * this.W + i, z, col(u, v, up), n, tr, sp, shn);
    }
  }
  // a ground field over the whole window: hf(x,y) height, cf(x,y) albedo
  ground(hf, cf, opt = {}) {
    const e = 0.5 / this.ppu;
    for (let j = 0; j < this.H; j++) for (let i = 0; i < this.W; i++) {
      const x = this.ux(i), y = this.uy(j), z = hf(x, y); if (z === null) continue;
      const n = norm3([-(hf(x + e, y) - hf(x - e, y)) / (2 * e), -(hf(x, y + e) - hf(x, y - e)) / (2 * e), 1]);
      this.put(j * this.W + i, z, cf(x, y), n, 0, opt.sp ?? 0.03, 10);
    }
  }
  // light everything; returns linear RGBA Float32 (alpha = coverage; shadow-only pixels for recv planes)
  light(opt = {}) {
    if (this.lt) return this.lightThin(opt);   // a sheet was drawn: light passes through thin tissue (below)
    const { W, H, ppu } = this, h = this.h, out = new Float32Array(W * H * 4);
    const l2 = Math.hypot(SUN[0], SUN[1]), dxs = -SUN[0] / l2 * -1, dys = -SUN[1] / l2 * -1;   // toward the light in the image plane
    const rise = SUN[2] / l2 / ppu;   // height gained per pixel stepped toward the light
    const maxD = (opt.shadowLen ?? 26) * ppu, soft = opt.soft ?? 7;
    const AOD = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]], aoR = (opt.aoR ?? 2.5) * ppu;
    const recv = this.recv;
    const vis = (i, j, z0) => {
      let v = 1;
      for (let k = 1.5; k < maxD; k += k < 12 ? 1 : 1.6) {
        const x = Math.round(i + dxs * k), y = Math.round(j + dys * k); if (x < 0 || y < 0 || x >= W || y >= H) break;
        const hz = h[y * W + x], rz = z0 + rise * k; if (hz > rz) { const pen = (hz - rz) * soft * ppu / k; v = Math.min(v, clamp(1 - pen)); if (v <= 0) return 0; }
      }
      return v;
    };
    const ao = (i, j, z0) => {
      let a = 0;
      for (const [ax, ay] of AOD) { let m = 0; for (let k = 2; k <= aoR; k *= 1.6) { const x = Math.round(i + ax * k), y = Math.round(j + ay * k); if (x < 0 || y < 0 || x >= W || y >= H) continue; const hz = h[y * W + x]; if (hz > -1e8) m = Math.max(m, (hz - z0) / (k / ppu)); } a += 1 - clamp(Math.atan(m) / 1.15); }
      return a / AOD.length;
    };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const p = j * W + i, z = h[p], o = p * 4;
      if (z < -1e8 || this.occ[p]) {
        if (this.occ[p]) continue;
        if (recv !== null) { const v = vis(i, j, recv), a = ao(i, j, recv); out[o + 3] = clamp((1 - v) * 0.62 + (1 - a) * 0.5); }
        continue;
      }
      const k3 = p * 3, n = [this.nrm[k3], this.nrm[k3 + 1], this.nrm[k3 + 2]], c = [this.alb[k3], this.alb[k3 + 1], this.alb[k3 + 2]];
      const v = vis(i, j, z + 0.02), a = ao(i, j, z), nl = dot(n, SUN), tr = this.tr[p];
      const dif = Math.max(0, nl) * v, wrap = tr > 0 ? Math.max(0, (nl + 0.35) / 1.35) * v : dif;
      const sky = a * (0.55 + 0.45 * n[2]), bn = a * (0.5 - 0.5 * n[2]);
      const back = tr * v * (Math.max(0, -nl) * 0.9 + 0.22);   // sunlight through the tissue
      const fl = opt.fill || 0;   // warm light bounced off the sunlit pavers into a crack
      const spec = this.sp[p] * v * Math.pow(Math.max(0, dot(n, HV)), this.sh[p]);
      for (let ch = 0; ch < 3; ch++) {
        const tc = Math.pow(c[ch], 0.75) * [1.08, 1.05, 0.55][ch];
        out[o + ch] = c[ch] * (SUNC[ch] * (tr > 0 ? mix(dif, wrap, 0.5) : dif) + SKYC[ch] * sky + BOUNCE[ch] * bn + fl * [0.5, 0.3, 0.18][ch] * (0.4 + 0.6 * a)) + tc * SUNC[ch] * back + spec * SUNC[ch] + this.em[k3 + ch];
      }
      out[o + 3] = this.am[p];
    }
    return out;
  }
  // light() for scenes with sheets: the same model, except that thin tissue is not opaque.
  //  - a shadow ray that passes under a leaf picks up that leaf's transmission colour (warm yellow-green, darker on
  //    its veins) once per leaf crossed, so shadows under leaves are green and soft and deepen as leaves stack;
  //  - sky light blocked by a leaf comes through it partly, tinted the same way;
  //  - a leaf whose visible face turns away from the sun glows with the sunlight coming through it;
  //  - hairs (fz) give a soft silvery sheen, strongest where the blade tilts and faces the sun.
  // Opaque occluders behave exactly as in light(). opt.glow scales the transmitted light, opt.sky the sky light (both
  // default 1); a scene may carry its own defaults in sc.lightDefaults.
  lightThin(opt = {}) {
    opt = Object.assign({}, this.lightDefaults, opt);
    if (opt.shade && this.lightShade) return this.lightShade(opt);   // under the tree: soft sky and a bright gap in the canopy (shade.js)
    const { W, H, ppu } = this, h = this.h, out = new Float32Array(W * H * 4), LT = this.lt, LID = this.lid, FZ = this.fz, alb = this.alb;
    const l2 = Math.hypot(SUN[0], SUN[1]), dxs = SUN[0] / l2, dys = SUN[1] / l2, rise = SUN[2] / l2 / ppu;
    const maxD = (opt.shadowLen ?? 26) * ppu, soft = opt.soft ?? 7, glow = opt.glow ?? 1, skyK = opt.sky ?? 1;
    const softL = opt.softLeaf ?? 0.4;   // leaves let light round and through them: their shadows' edges are softer
    const AOD = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]], aoR = (opt.aoR ?? 2.5) * ppu, recv = this.recv;
    const TK = [0.42, 0.66, 0.22], tmp = [0, 0, 0];
    const tcol = (q) => { const k = q * 3, l = LT[q]; tmp[0] = Math.min(1, Math.pow(alb[k], 0.55) * TK[0]) * l; tmp[1] = Math.min(1, Math.pow(alb[k + 1], 0.55) * TK[1]) * l; tmp[2] = Math.min(1, Math.pow(alb[k + 2], 0.55) * TK[2]) * l; };
    const V = [1, 1, 1], AO = [0, 0, 0];
    const vis3 = (i, j, z0) => {
      let v = 1, R = 1, G = 1, Bl = 1, rid = 0, rb = 0, t0 = 0, t1 = 0, t2 = 0;
      const flush = () => { if (rid) { R *= 1 - rb + rb * t0; G *= 1 - rb + rb * t1; Bl *= 1 - rb + rb * t2; rid = 0; rb = 0; } };
      for (let k = 1.5; k < maxD; k += k < 12 ? 1 : 1.6) {
        const x = Math.round(i + dxs * k), y = Math.round(j + dys * k); if (x < 0 || y < 0 || x >= W || y >= H) break;
        const q = y * W + x, hz = h[q], rz = z0 + rise * k;
        if (hz > rz) {
          const pen = (hz - rz) * soft * ppu / k;
          if (LT[q] > 0) { if (LID[q] !== rid) { flush(); rid = LID[q]; tcol(q); t0 = tmp[0]; t1 = tmp[1]; t2 = tmp[2]; } rb = Math.max(rb, clamp(pen * softL)); }
          else { v = Math.min(v, clamp(1 - pen)); if (v <= 0) { V[0] = V[1] = V[2] = 0; return V; } }
        }
      }
      flush(); V[0] = v * R; V[1] = v * G; V[2] = v * Bl; return V;
    };
    const ao3 = (i, j, z0) => {
      let a = 0; AO[0] = AO[1] = AO[2] = 0;
      for (const [ax, ay] of AOD) {
        let m = 0, mq = -1;
        for (let k = 2; k <= aoR; k *= 1.6) { const x = Math.round(i + ax * k), y = Math.round(j + ay * k); if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x, hz = h[q]; if (hz > -1e8) { const sl = (hz - z0) / (k / ppu); if (sl > m) { m = sl; mq = q; } } }
        const ad = 1 - clamp(Math.atan(m) / 1.15); a += ad;
        if (mq >= 0 && LT[mq] > 0) { tcol(mq); const bf = (1 - ad) * 0.8; AO[0] += bf * tmp[0]; AO[1] += bf * tmp[1]; AO[2] += bf * tmp[2]; }
      }
      AO[0] /= AOD.length; AO[1] /= AOD.length; AO[2] /= AOD.length; return a / AOD.length;
    };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const p = j * W + i, z = h[p], o = p * 4;
      if (z < -1e8 || this.occ[p]) {
        if (this.occ[p]) continue;
        if (recv !== null) { const V3 = vis3(i, j, recv), v = V3[0] * 0.3 + V3[1] * 0.59 + V3[2] * 0.11, a = ao3(i, j, recv) + (AO[0] * 0.3 + AO[1] * 0.59 + AO[2] * 0.11); out[o + 3] = clamp((1 - v) * 0.62 + (1 - a) * 0.5); }
        continue;
      }
      const k3 = p * 3, n = [this.nrm[k3], this.nrm[k3 + 1], this.nrm[k3 + 2]], c = [alb[k3], alb[k3 + 1], alb[k3 + 2]];
      const V3 = vis3(i, j, z + 0.02), v0 = V3[0], v1 = V3[1], v2 = V3[2], vv = [v0, v1, v2], a = ao3(i, j, z), nl = dot(n, SUN), tr = this.tr[p];
      const skyk = 0.55 + 0.45 * n[2], bn = a * (0.5 - 0.5 * n[2]), fl = opt.fill || 0, sh0 = this.sp[p] * Math.pow(Math.max(0, dot(n, HV)), this.sh[p]);
      if (LT[p] > 0) {   // living tissue
        const lt = LT[p], front = mix(Math.max(0, nl), Math.max(0, (nl + 0.3) / 1.3), 0.45), bk = Math.max(0, -nl);
        const sheen = FZ[p] * (0.12 + 1.5 * Math.pow(1 - n[2], 1.5)) * Math.max(0, nl + 0.35) * 0.3;
        for (let ch = 0; ch < 3; ch++) {
          const T = Math.min(1, Math.pow(c[ch], 0.55) * TK[ch]) * lt * glow;
          out[o + ch] = c[ch] * (SUNC[ch] * front * vv[ch] + SKYC[ch] * skyK * (a + AO[ch]) * skyk + BOUNCE[ch] * bn + fl * [0.5, 0.3, 0.18][ch] * (0.4 + 0.6 * a))
            + T * SUNC[ch] * bk * vv[ch] + (sh0 + sheen * [0.92, 0.96, 0.9][ch]) * SUNC[ch] * vv[ch] + this.em[k3 + ch];
        }
      } else {
        for (let ch = 0; ch < 3; ch++) {
          const vc = vv[ch], dif = Math.max(0, nl) * vc, wrap = tr > 0 ? Math.max(0, (nl + 0.35) / 1.35) * vc : dif, back = tr * vc * (Math.max(0, -nl) * 0.9 + 0.22);
          const tc = Math.pow(c[ch], 0.75) * [1.08, 1.05, 0.55][ch];
          out[o + ch] = c[ch] * (SUNC[ch] * (tr > 0 ? mix(dif, wrap, 0.5) : dif) + SKYC[ch] * skyK * (a + AO[ch]) * skyk + BOUNCE[ch] * bn + fl * [0.5, 0.3, 0.18][ch] * (0.4 + 0.6 * a)) + tc * SUNC[ch] * back + sh0 * vc * SUNC[ch] + this.em[k3 + ch];
        }
      }
      out[o + 3] = this.am[p];
    }
    // a leaf's margin falls between pixels: blend each sheet pixel on an outline with its neighbours, so edges come
    // out smooth after the box filter instead of stair-stepped (surfaces only; shadow-only pixels are left alone)
    if (opt.aa ?? true) {
      const src = out.slice(), ok = (q) => h[q] > -1e8 && !this.occ[q];
      for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
        const p = j * W + i; if (!(LT[p] > 0)) continue;
        const nb = [p - 1, p + 1, p - W, p + W]; let edge = false; for (const q of nb) if (!ok(q) || LID[q] !== LID[p]) { edge = true; break; }
        if (!edge) continue;
        let r = src[p * 4] * 0.5, g = src[p * 4 + 1] * 0.5, b = src[p * 4 + 2] * 0.5, wsum = 0.5;
        for (const q of nb) if (ok(q)) { r += src[q * 4] * 0.125; g += src[q * 4 + 1] * 0.125; b += src[q * 4 + 2] * 0.125; wsum += 0.125; }
        out[p * 4] = r / wsum; out[p * 4 + 1] = g / wsum; out[p * 4 + 2] = b / wsum;
      }
    }
    return out;
  }
}
// filmic tone map + sRGB, box-downsample by f, to RGBA bytes
function finish(lit, W, H, f, opt = {}) {
  const covered = (p) => lit[p] !== 0 || lit[p + 1] !== 0 || lit[p + 2] !== 0;   // lit surfaces have colour; shadow-only pixels are black
  const w = Math.floor(W / f), hh = Math.floor(H / f), o8 = new Uint8Array(w * hh * 4), ex = opt.exposure ?? 1.0;
  const tm = (x) => { x *= ex; const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e)); };
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0, sa = 0;
    for (let v = 0; v < f; v++) for (let u = 0; u < f; u++) { const p = ((y * f + v) * W + (x * f + u)) * 4, al = lit[p + 3]; if (al > 0 && covered(p)) { const w = al; r += tm(lit[p]) * w; g += tm(lit[p + 1]) * w; b += tm(lit[p + 2]) * w; a += w; } else sa += al; }
    const n = f * f, o = (y * w + x) * 4;
    if (a > 0) { const cov = a / n, sh = sa / n, al = cov + sh * (1 - cov); o8[o] = Math.round(lin2srgb(r / a) * 255 * cov / al); o8[o + 1] = Math.round(lin2srgb(g / a) * 255 * cov / al); o8[o + 2] = Math.round(lin2srgb(b / a) * 255 * cov / al); o8[o + 3] = Math.round(clamp(al) * 255); }
    else { o8[o] = 8; o8[o + 1] = 10; o8[o + 2] = 18; o8[o + 3] = Math.round(clamp(sa / n) * 255); }
  }
  return { w, h: hh, rgba: o8 };
}
module.exports = { Scene, finish, writePNG, rng, clamp, mix, smooth, norm3, cross, dot, hex, vnoise, fbm, SUN, srgb2lin, lin2srgb };
