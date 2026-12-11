// Walls skin pack: the ten classic walls remade as physical barriers, seen from straight above under the one window
// light (upper left on screen) that the media use.
// How: each run is rendered once per pixel as a height field with a material (albedo, gloss, metal, velvet, ice,
// emission), then lit: normals from the heights, Lambert + Blinn-Phong or a room reflection for metals, ambient
// occlusion from a blurred height field, and a shadow ray-marched toward the light through [low, high] height spans,
// so raised things (a taut thread, a sagging rope, a pin head) cast detached shadows onto the tiles.
// - Runs are cached by shape and by what meets them at each end (translation-invariant), as uncompressed BMP blob URLs.
// - The game hands over one run at a time. Walls are queued and drawn in a microtask once the whole board's runs are
//   known, so a run knows which ends are three-way junctions: there the three runs split the corner along its bisectors
//   (each draws only its own sector, but casts shadows from all three), and posts and pins are drawn identically by
//   every run that reaches them.
defSkins((() => {
  const hyp = (x, y) => Math.sqrt(x * x + y * y);
  const K = 2.5, KP = 3, PS = 1.45;            // pixels per board unit (board, panel preview); the preview's wall is drawn at 1/PS size                                     // pixels per board unit (board, panel preview)
  const LV = (() => { const v = [-0.45, -0.64, 0.62], l = Math.hypot(...v); return v.map((a) => a / l); })();
  const LX = LV[0], LY = LV[1], LZ = LV[2], LH = hyp(LX, LY), DX = LX / LH, DY = LY / LH, TANE = LZ / LH;
  const HV = (() => { const v = [LX, LY, LZ + 1], l = Math.hypot(...v); return v.map((a) => a / l); })();
  const AMB = 0.36, LD = 1.0, SHA = 0.5, AOA = 0.34;     // ambient, direct, shadow and occlusion strength on the ground
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const sst = (a, b, v) => { const t = c01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const fr = (v) => v - Math.floor(v), mod = (v, m) => v - Math.floor(v / m) * m;
  const lin1 = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lin = (hex) => [1, 3, 5].map((i) => lin1(parseInt(hex.slice(i, i + 2), 16) / 255));
  const SRGB = new Uint8Array(4097);
  for (let i = 0; i <= 4096; i++) { const c = i / 4096; SRGB[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }
  const tone = (c) => (c < 0.82 ? c : 0.82 + 0.18 * (1 - Math.exp(-(c - 0.82) / 0.18)));
  const toS = (c) => SRGB[(c01(tone(c)) * 4096) | 0];
  const strHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

  // ---------- noise: one table of value noise, sampled smoothly (quintic) ----------
  let NT = null;
  function noiseTable() { if (NT) return; NT = new Float32Array(65536); let s = 0x2f6b1d3 >>> 0; for (let i = 0; i < 65536; i++) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; NT[i] = s / 4294967296; } }
  const hs = (i, j) => NT[((j & 255) << 8) | (i & 255)];
  function vn(x, y) {
    const xf = Math.floor(x), yf = Math.floor(y), fx = x - xf, fy = y - yf, ix = xf & 255, iy = yf & 255, ix1 = (ix + 1) & 255, iy1 = (iy + 1) & 255;
    const a = NT[(iy << 8) | ix], b = NT[(iy << 8) | ix1], c = NT[(iy1 << 8) | ix], d = NT[(iy1 << 8) | ix1];
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, o) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y); t += a; x = x * 2.03 + 17.13; y = y * 2.03 + 3.71; a *= 0.5; } return s / t; }

  // ---------- images: uncompressed 32-bit BMP blob URLs (no PNG encode) ----------
  function bmpURL(D, w, h) {
    const hdr = 138, size = hdr + w * h * 4, buf = new ArrayBuffer(size), dv = new DataView(buf), u8 = new Uint8Array(buf);
    u8[0] = 0x42; u8[1] = 0x4D; dv.setUint32(2, size, true); dv.setUint32(10, hdr, true);
    dv.setUint32(14, 124, true); dv.setInt32(18, w, true); dv.setInt32(22, -h, true); dv.setUint16(26, 1, true); dv.setUint16(28, 32, true); dv.setUint32(30, 3, true); dv.setUint32(34, w * h * 4, true);
    dv.setInt32(38, 2835, true); dv.setInt32(42, 2835, true); dv.setUint32(54, 0x00FF0000, true); dv.setUint32(58, 0x0000FF00, true); dv.setUint32(62, 0x000000FF, true); dv.setUint32(66, 0xFF000000, true); dv.setUint32(70, 0x73524742, true);
    for (let i = 0, n = w * h * 4; i < n; i += 4) { const d = hdr + i; u8[d] = D[i + 2]; u8[d + 1] = D[i + 1]; u8[d + 2] = D[i]; u8[d + 3] = D[i + 3]; }
    try { const u = URL.createObjectURL(new Blob([buf], { type: 'image/bmp' })); try { const im = new Image(); im.src = u; if (im.decode) im.decode().catch(() => {}); } catch (e) {} return u; }
    catch (e) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(D, w, h), 0, 0); return c.toDataURL(); }
  }

  // ---------- reflections for metal and ice: a room with a window up and to the left ----------
  function env(rx, ry, rz, shp, vis) {
    const w = rx * LX + ry * LY + rz * LZ, wp = w > 0 ? w : 0;
    let c = rz < 0 ? 0.2 + 0.1 * (1 + rz) : 0.32 + 0.36 * Math.pow(rz, 0.8);          // the table below, the room's walls, the ceiling
    c += 0.3 * wp * wp;                                                                   // brighter toward the window
    c += (3.4 * Math.pow(wp, shp) + 0.7 * Math.pow(wp, shp * 0.12 + 2)) * vis;            // the window itself
    return c;
  }

  // ---------- working buffers, grown as needed ----------
  let CAP = 0, B = null;
  function bufs(n) {
    if (n <= CAP) return B;
    CAP = Math.ceil(n * 1.25);
    const F = () => new Float32Array(CAP);
    B = { HH: F(), LO: F(), AL: F(), CR: F(), CG: F(), CB: F(), KS: F(), SH: F(), ER: F(), EG: F(), EB: F(), OP: F(), DD: F(), GH: F(), BL: F(), T1: F(), UU: F(), VV: F(),   // lava: UU, VV hold a material's q.u, q.v for items with layers
      MT: new Uint8Array(CAP), OWN: new Uint8Array(CAP),
      NX: F(), NY: F(), NZ: F(), VX: F(), VY: F(), VZ: F(), AM: F() };   // picket: the normal and lit point a material gives when its item sets nrm
    return B;
  }
  function boxBlur(src, dst, tmp, W, Hh, r) {   // two box passes each way: close to a gaussian
    for (let pass = 0; pass < 2; pass++) {
      const a = pass ? dst : src;
      for (let j = 0; j < Hh; j++) { const o = j * W; let s = 0; for (let i = -r; i <= r; i++) s += a[o + clamp(i, 0, W - 1)]; for (let i = 0; i < W; i++) { tmp[o + i] = s / (2 * r + 1); s += a[o + Math.min(W - 1, i + r + 1)] - a[o + Math.max(0, i - r)]; } }
      for (let i = 0; i < W; i++) { let s = 0; for (let j = -r; j <= r; j++) s += tmp[clamp(j, 0, Hh - 1) * W + i]; for (let j = 0; j < Hh; j++) { dst[j * W + i] = s / (2 * r + 1); s += tmp[Math.min(Hh - 1, j + r + 1) * W + i] - tmp[Math.max(0, j - r) * W + i]; } }
    }
  }

  // the per-pixel record a material reads and writes
  const Q = { x: 0, y: 0, s: 0, d: 0, a: 0, L: 50, seg: 0, n: 1, e: -1e9, end: -1, jend: false, stub: false, seam: 1e9, tot: 0,
    pd: 1e9, px: 0, py: 0, A: new Float64Array(64), C: new Float64Array(64), SL: null, seed: 0, k: K,
    h: 0, lo: 0, al: 0, r: 0, g: 0, b: 0, ks: 0, sh: 10, mt: 0, er: 0, eg: 0, eb: 0, op: 1, post: false,
    G: null, nx: 0, ny: 0, nz: 1, vx: 0, vy: 0, vz: 0, am: 1 };   // picket: G is the run's geometry; the rest are read only when the item sets nrm
  function reset() { Q.h = 0; Q.lo = 0; Q.al = 0; Q.r = Q.g = Q.b = 0; Q.ks = 0; Q.sh = 10; Q.mt = 0; Q.er = Q.eg = Q.eb = 0; Q.op = 1; Q.post = false; Q.nx = Q.ny = Q.vx = Q.vy = Q.vz = 0; Q.nz = Q.am = 1; }

  // =====================================================================================================
  //  THE RENDERER: one run (pts relative, [[x,y]…]) with what meets each end (ctx[0], ctx[1]: lists of unit directions)
  // =====================================================================================================
  const PROF = { mat: 0, light: 0, px: 0, enc: 0, proc: 0 };
  function bake(it, pts, ctx, k, closed, seedKey) {
    const T0 = performance.now();
    noiseTable();
    const n = pts.length - 1, SX = [], SY = [], UX = [], UY = [], SL = [], AC = [];
    let acc = 0;
    for (let i = 0; i < n; i++) { const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], L = hyp(dx, dy) || 1e-6; SX.push(pts[i][0]); SY.push(pts[i][1]); UX.push(dx / L); UY.push(dy / L); SL.push(L); AC.push(acc); acc += L; }
    const tot = acc;
    // mitre lines at interior vertices
    const MX = new Float64Array(n + 1), MY = new Float64Array(n + 1), INT = new Uint8Array(n + 1);
    const setM = (j, a, b) => { let mx = UX[a] + UX[b], my = UY[a] + UY[b]; const l = hyp(mx, my) || 1; MX[j] = mx / l; MY[j] = my / l; INT[j] = 1; };
    for (let j = 1; j < n; j++) setM(j, j - 1, j);
    if (closed) { setM(0, n - 1, 0); MX[n] = MX[0]; MY[n] = MY[0]; INT[n] = 1; }
    // filleted path for round runs: lines and arcs, with arc length continuous through every bend
    const lines = [], arcs = [];
    if (it.mode === 'round') {
      const tl = new Float64Array(n + 1), rh = new Float64Array(n + 1), th = new Float64Array(n + 1);
      const fil = (j, a, b) => { const cr = UX[a] * UY[b] - UY[a] * UX[b], dt = UX[a] * UX[b] + UY[a] * UY[b], t = Math.atan2(cr, dt); if (Math.abs(t) < 1e-4) return; let tt = it.rho * Math.tan(Math.abs(t) / 2); tt = Math.min(tt, SL[a] * 0.45, SL[b] * 0.45); tl[j] = tt; rh[j] = tt / Math.tan(Math.abs(t) / 2); th[j] = t; };
      for (let j = 1; j < n; j++) fil(j, j - 1, j);
      if (closed) { fil(0, n - 1, 0); tl[n] = tl[0]; }
      let s = 0;
      const arcAt = (j, a) => { if (!tl[j]) return; const sg = th[j] > 0 ? 1 : -1, nx = -UY[a], ny = UX[a], stx = pts[j][0] - UX[a] * tl[j], sty = pts[j][1] - UY[a] * tl[j], cx = stx + nx * rh[j] * sg, cy = sty + ny * rh[j] * sg; arcs.push({ cx, cy, rx: (stx - cx) / rh[j], ry: (sty - cy) / rh[j], rho: rh[j], sw: Math.abs(th[j]), sg, s0: s, seg: a }); s += rh[j] * Math.abs(th[j]); };
      for (let i = 0; i < n; i++) {
        if (i > 0) arcAt(i, i - 1);
        const L = SL[i] - tl[i] - tl[i + 1];
        lines.push({ ax: SX[i] + UX[i] * tl[i], ay: SY[i] + UY[i] * tl[i], ux: UX[i], uy: UY[i], L, s0: s, seg: i }); s += L;
      }
      if (closed) arcAt(0, n - 1);
    }
    // what meets each end
    const ends = [];
    if (!closed) for (const [ei, vi, ux, uy] of [[0, 0, UX[0], UY[0]], [1, n, -UX[n - 1], -UY[n - 1]]]) {
      const dirs = (ctx && ctx[ei]) || [];
      ends.push({ vx: pts[vi][0], vy: pts[vi][1], ux, uy, dirs, j: dirs.length > 0 });
    }
    const jR = it.reach + it.hmax / TANE + 4;
    if (it.prep) it.prep({ pts, n, closed, ends, lines, arcs, seed: seedKey });   // ice: opt-in, once per run before its pixels (frost grows here)
    const posts = it.posts ? pts.slice(0, closed ? n : n + 1) : [];
    // the image's extent, in board units
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    const reach = Math.max(it.reach, it.postR || 0), sl = it.hmax / TANE + 1.2, gr = (it.glow || 0) + 2.4;
    x0 -= reach + gr; y0 -= reach + gr; x1 += reach + Math.max(gr, sl * -DX + 1); y1 += reach + Math.max(gr, sl * -DY + 1);
    const W = Math.ceil((x1 - x0) * k), Hh = Math.ceil((y1 - y0) * k), N = W * Hh, b = bufs(N);
    const { HH, LO, AL, CR, CG, CB, KS, SH, ER, EG, EB, OP, DD, GH, BL, T1, MT, OWN, NX, NY, NZ, VX, VY, VZ, AM } = b;
    HH.fill(0, 0, N); LO.fill(0, 0, N); AL.fill(0, 0, N); OWN.fill(0, 0, N); OP.fill(0, 0, N);
    if (it.emissive) { ER.fill(0, 0, N); EG.fill(0, 0, N); EB.fill(0, 0, N); }
    Q.n = n; Q.tot = tot; Q.SL = SL; Q.seed = seedKey; Q.k = k;
    Q.EN = ends;   // hedge: the run's ends (vertex, direction, whether a junction), read-only, for materials that key texture to a junction
    Q.ends = ends;   // rope: what meets each end (read-only), for a material that draws something at a junction
    Q.G = { pts, n, SX, SY, UX, UY, SL, closed, ends };   // picket: the whole run and what meets its ends, for a material that looks along a slanted ray
    // blocks of 6×6 pixels: skipped when out of reach; the ground is ray-marched only where a shadow can fall
    const BS = 6, BW = Math.ceil(W / BS), BH = Math.ceil(Hh / BS), BLK = new Uint8Array(BW * BH), bR = BS / k * 0.71;
    const reachB = Math.max(it.reach, it.postR || 0);
    const skel = (x, y) => {
      let m = 1e9;
      for (let q = 0; q < n; q++) { const wx = x - SX[q], wy = y - SY[q], t = clamp(wx * UX[q] + wy * UY[q], 0, SL[q]), ex = wx - UX[q] * t, ey = wy - UY[q] * t; m = Math.min(m, ex * ex + ey * ey); }
      return Math.sqrt(m);
    };
    for (let bj = 0; bj < BH; bj++) for (let bi = 0; bi < BW; bi++) {
      const x = x0 + (bi + 0.5) * BS / k, y = y0 + (bj + 0.5) * BS / k, d0 = skel(x, y);
      let c = d0 <= reachB + gr + bR ? 1 : 0;
      for (let f = 0; f <= 4 && !(c & 2); f++) { const tt = sl * f / 4; if (skel(x + DX * tt, y + DY * tt) <= reachB + bR + 0.6) c |= 2; }
      BLK[bj * BW + bi] = c;
    }
    // ---- pass 1: geometry and material ----
    for (let j = 0; j < Hh; j++) {
      const y = y0 + (j + 0.5) / k, fo = ((j / BS) | 0) * BW;
      for (let i = 0; i < W; i++) {
        const bc = BLK[fo + ((i / BS) | 0)];
        if (!bc) continue;
        const x = x0 + (i + 0.5) / k, p = j * W + i;
        let best = 1e9, s = 0, d = 0, a = 0, seg = 0, e = -1e9, end = -1, seam = 1e9;
        if (it.mode === 'round') {
          for (let q = 0; q < lines.length; q++) {
            const ln = lines[q], wx = x - ln.ax, wy = y - ln.ay, t = wx * ln.ux + wy * ln.uy, tc = t < 0 ? 0 : t > ln.L ? ln.L : t;
            const ex = wx - ln.ux * tc, ey = wy - ln.uy * tc, dist = Math.sqrt(ex * ex + ey * ey);
            if (dist < best) {
              best = dist; s = ln.s0 + t; d = -wx * ln.uy + wy * ln.ux; seg = ln.seg; a = t; end = -1; e = -1e9;
              if (!closed) { const isF = ln.seg === 0, isL = ln.seg === n - 1; if (isF && isL) { if (-t > t - ln.L) { e = -t; end = 0; } else { e = t - ln.L; end = 1; } } else if (isF) { e = -t; end = 0; } else if (isL) { e = t - ln.L; end = 1; } }
            }
          }
          for (let q = 0; q < arcs.length; q++) {
            const ar = arcs[q], wx = x - ar.cx, wy = y - ar.cy, r = Math.sqrt(wx * wx + wy * wy), an = Math.atan2(ar.sg * (ar.rx * wy - ar.ry * wx), ar.rx * wx + ar.ry * wy);
            if (an < 0 || an > ar.sw) continue;
            const dist = Math.abs(r - ar.rho);
            if (dist < best) { best = dist; s = ar.s0 + ar.rho * an; d = ar.sg > 0 ? ar.rho - r : r - ar.rho; seg = ar.seg; a = SL[seg]; e = -1e9; end = -1; }
          }
        } else {
          let found = false;
          for (let q = 0; q < n; q++) {
            const wx = x - SX[q], wy = y - SY[q], aq = wx * UX[q] + wy * UY[q], cq = -wx * UY[q] + wy * UX[q];
            Q.A[q] = aq; Q.C[q] = cq;
            if (INT[q] && (x - pts[q][0]) * MX[q] + (y - pts[q][1]) * MY[q] < 0) continue;
            if (INT[q + 1] && (x - pts[q + 1][0]) * MX[q + 1] + (y - pts[q + 1][1]) * MY[q + 1] >= 0) continue;
            let dist = Math.abs(cq);
            if (!closed && q === 0 && aq < 0) dist = hyp(aq, cq);
            if (!closed && q === n - 1 && aq > SL[q]) dist = hyp(aq - SL[q], cq);
            if (dist < best) { best = dist; seg = q; a = aq; d = cq; found = true; }
          }
          if (!found) for (let q = 0; q < n; q++) { const aq = Q.A[q], cq = Q.C[q], tc = clamp(aq, 0, SL[q]), dist = hyp(aq - tc, cq); if (dist < best) { best = dist; seg = q; a = aq; d = cq; } }
          s = AC[seg] + a;
          if (!closed) { const isF = seg === 0, isL = seg === n - 1; if (isF && isL) { if (-a > a - SL[seg]) { e = -a; end = 0; } else { e = a - SL[seg]; end = 1; } } else if (isF) { e = -a; end = 0; } else if (isL) { e = a - SL[seg]; end = 1; } }
          if (INT[seg]) seam = Math.min(seam, Math.abs((x - pts[seg][0]) * MX[seg] + (y - pts[seg][1]) * MY[seg]));
          if (INT[seg + 1]) seam = Math.min(seam, Math.abs((x - pts[seg + 1][0]) * MX[seg + 1] + (y - pts[seg + 1][1]) * MY[seg + 1]));
        }
        // posts
        let pd = 1e9, ppx = 0, ppy = 0;
        for (let q = 0; q < posts.length; q++) { const qx = x - posts[q][0], qy = y - posts[q][1], dd = qx * qx + qy * qy; if (dd < pd) { pd = dd; ppx = qx; ppy = qy; } }
        pd = Math.sqrt(pd);
        // three-way junctions: each run keeps the sector nearest its own direction
        let stub = false;
        if (it.part !== false) for (const E of ends) {
          if (!E.j) continue;
          const wx = x - E.vx, wy = y - E.vy;
          if (wx * wx + wy * wy > jR * jR) continue;
          const own = wx * E.ux + wy * E.uy;
          let mn = 1e9, md = null;
          for (const D of E.dirs) { const sb = (own - (wx * D[0] + wy * D[1])) / hyp(E.ux - D[0], E.uy - D[1]); if (sb < mn) { mn = sb; md = D; } }
          if (mn < 0) { stub = true; a = wx * md[0] + wy * md[1]; d = -wx * md[1] + wy * md[0]; s = a; seg = -1; e = -1e9; end = -1; seam = -mn; best = Math.abs(d); break; }
          seam = Math.min(seam, mn);
        }
        if (e > reach + 0.5 && pd > (it.postR || 0) + 0.5) { OWN[p] = bc & 2 ? 1 : 3; continue; }
        Q.x = x; Q.y = y; Q.s = s; Q.d = d; Q.a = a; Q.L = seg >= 0 ? SL[seg] : 50; Q.seg = seg; Q.e = e; Q.end = end; Q.jend = end >= 0 && ends[end] ? ends[end].j : false;
        Q.stub = stub; Q.seam = seam; Q.pd = pd; Q.px = ppx; Q.py = ppy;
        reset();
        it.mat(Q);
        OWN[p] = stub && !Q.post ? 2 : bc & 2 ? 1 : 3;
        if (Q.al <= 0) { if (Q.h > 0) { HH[p] = Q.h; LO[p] = Q.lo; OP[p] = Q.op; } continue; }
        HH[p] = Q.h; LO[p] = Q.lo; AL[p] = Q.al; OP[p] = Q.op;
        CR[p] = Q.r; CG[p] = Q.g; CB[p] = Q.b; KS[p] = Q.ks; SH[p] = Q.sh; MT[p] = Q.mt; DD[p] = d;
        if (it.emissive) { ER[p] = Q.er; EG[p] = Q.eg; EB[p] = Q.eb; }
        if (it.layers) { b.UU[p] = Q.u; b.VV[p] = Q.v; }   // lava: two spare per-pixel values for the item's own layers
        if (it.nrm) { NX[p] = Q.nx; NY[p] = Q.ny; NZ[p] = Q.nz; VX[p] = Q.vx; VY[p] = Q.vy; VZ[p] = Q.vz; AM[p] = Q.am; }   // picket
      }
    }
    const tA = performance.now();
    // ---- ambient occlusion: how much stands up round each point ----
    for (let p = 0; p < N; p++) GH[p] = LO[p] > 1.2 ? HH[p] * 0.12 : HH[p] * (OP[p] > 0.5 ? 1 : OP[p] * 2);
    boxBlur(GH, BL, T1, W, Hh, Math.max(1, Math.round(1.6 * k)));
    // ---- pass 2: light ----
    const out = new Uint8ClampedArray(N * 4), dt = 0.42, sdx = DX * k * dt, sdy = DY * k * dt;
    const hmax = it.hmax, PEN = it.pen || 1, SHI = it.sha || SHA, AOI = it.aoa || AOA;   // rope, picket: aoa, an opt-in ground occlusion strength
    let hit = -1;
    const march = (i, j, h0) => {
      let vis = 1, fi = i, fj = j, z = h0, t = 0; hit = -1;
      const tmax = (hmax - h0) / TANE;
      while (t < tmax) {
        t += dt; fi += sdx; fj += sdy; z += dt * TANE;
        const ii = Math.round(fi), jj = Math.round(fj);
        if (ii < 0 || jj < 0 || ii >= W || jj >= Hh) break;
        const q = jj * W + ii, top = HH[q];
        if (top <= 0) continue;
        const pen = (0.1 + 0.11 * t) * PEN;
        if (top < z - pen) continue;
        let occ = c01(0.5 + 0.5 * (top - z) / pen);
        const lo = LO[q]; if (lo > 0) occ *= c01(0.5 + 0.5 * (z - lo) / pen);
        occ *= OP[q];
        if (1 - occ < vis) { vis = 1 - occ; hit = q; if (vis < 0.02) return 0; }
      }
      return vis;
    };
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const p = j * W + i;
      const own = OWN[p];
      if (own !== 1 && own !== 3) continue;
      const al = AL[p];
      let R = 0, G = 0, Bc = 0;
      if (al > 0) {
        let nx, ny, nz, vis, ao;
        if (it.nrm) {   // picket: the material gave the normal, and the point it lights (an offset on the ground, a height), already lifted off the surface
          nx = NX[p]; ny = NY[p]; nz = NZ[p];
          const z = VZ[p], si = i + VX[p] * k, sj = j + VY[p] * k, q2 = clamp(Math.round(sj), 0, Hh - 1) * W + clamp(Math.round(si), 0, W - 1);
          vis = march(si, sj, z); ao = (1 - 0.55 * c01((BL[q2] - z) / 3.2)) * AM[p];
        } else {
          const hc = HH[p], hl = i > 0 && AL[p - 1] > 0 ? HH[p - 1] : hc, hr = i < W - 1 && AL[p + 1] > 0 ? HH[p + 1] : hc;
          const hu = j > 0 && AL[p - W] > 0 ? HH[p - W] : hc, hd = j < Hh - 1 && AL[p + W] > 0 ? HH[p + W] : hc;
          nx = -(hr - hl) * k * 0.5; ny = -(hd - hu) * k * 0.5; nz = 1; const nl = Math.sqrt(nx * nx + ny * ny + 1); nx /= nl; ny /= nl; nz /= nl;
          vis = march(i, j, hc + 0.06); ao = 1 - 0.55 * c01((BL[p] - hc) / 3.2);
        }
        const ndl = Math.max(0, nx * LX + ny * LY + nz * LZ), mt = MT[p];
        const cr = CR[p], cg = CG[p], cb = CB[p];
        if (mt === 1 && it.metal) { const m = it.metal(nx, ny, nz, cr, cg, cb, SH[p], KS[p], vis, ao); R = m[0]; G = m[1]; Bc = m[2]; }   // gold: opt-in, an item may shade its own metal
        else if (mt === 1) {   // metal: the room reflected, tinted by the metal
          const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, e = env(rx, ry, rz, SH[p], vis) * (0.55 + 0.45 * ao), f = Math.pow(1 - nz, 5);
          R = (cr + (1 - cr) * f) * e; G = (cg + (1 - cg) * f) * e; Bc = (cb + (1 - cb) * f) * e;
          R += cr * 0.08 * ndl * vis; G += cg * 0.08 * ndl * vis; Bc += cb * 0.08 * ndl * vis;
        } else if (mt === 2) {   // velvet: the pile catches light at grazing angles, so the rims glow and the middle is dark
          // velvet: (only velvet uses mt 2) the pile stands along the normal: face-on, light falls between the fibres and comes back
          // deep and saturated; toward the silhouette you see the fibres' sides, which shine pale rose, most toward the window,
          // a little past the terminator (fibres scatter forward) and faintly from the room on the far side
          const sn2 = 1 - nz * nz, sheen = KS[p] * Math.pow(sn2, 1.3), wl = c01((nx * LX + ny * LY + nz * LZ + 0.3) / 1.3) * vis;
          const lit = AMB * ao + LD * ndl * vis, sl2 = 0.4 * ao + 1.1 * wl;
          R = cr * lit * 0.7 + sheen * (cr * 1.8 + 0.22) * sl2;
          G = cg * lit * 0.7 + sheen * (cg * 1.8 + 0.11) * sl2;
          Bc = cb * lit * 0.7 + sheen * (cb * 1.8 + 0.12) * sl2;
        } else if (mt === 3) {   // ice: frost and bubbles scatter; clear ice shows what is under it; the rim reflects and refracts
          const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, f = 0.03 + 0.97 * Math.pow(1 - nz, 4), rim = sst(0.22, 0.8, 1 - nz);
          const lit = AMB * ao + LD * ndl * vis, e = env(rx, ry, rz, SH[p], vis);
          const rl = 0.12 + 0.6 * ndl * vis;   // the rim: refracting the room, pale where it faces the window
          R = cr * lit * (1 - rim) + rim * rl * 0.42 + f * e * 0.8; G = cg * lit * (1 - rim) + rim * rl * 0.7 + f * e * 0.92; Bc = cb * lit * (1 - rim) + rim * rl * 0.95 + f * e;
          const hv = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), sp = KS[p] * Math.pow(hv, SH[p]) * vis * 3;
          R += sp; G += sp; Bc += sp;
          AL[p] = Math.max(al, rim * 0.85, Math.min(1, f * 1.2), Math.min(1, sp));
        } else if (it.shade) {   // rope: opt-in, an item may light its own plain (mt 0) material, e.g. a fibre bundle with no surface gloss
          const m = it.shade(nx, ny, nz, cr, cg, cb, KS[p], SH[p], vis, ao); R = m[0]; G = m[1]; Bc = m[2];
        } else {
          const lit = AMB * ao + LD * ndl * vis, hv = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), sp = KS[p] * Math.pow(hv, SH[p]) * vis;
          R = cr * lit + sp; G = cg * lit + sp; Bc = cb * lit + sp;
        }
        if (it.emissive) { R += ER[p]; G += EG[p]; Bc += EB[p]; }
      }
      const A1 = AL[p];
      // the ground under and round it: shadow and occlusion (and, for ice, light focused through it)
      let ga = 0, gr2 = 0, gg = 0, gb = 0;
      if (A1 < 0.995) {
        hit = -1; const visG = own === 1 ? march(i, j, 0.02) : 1, sa = SHI * (1 - visG), oa = AOI * c01(BL[p] / 3.4);
        ga = 1 - (1 - sa) * (1 - oa);
        if (it.caustic && hit >= 0 && MT[hit] === 3) {
          const c = Math.exp(-(DD[hit] * DD[hit]) / 1.4) * it.caustic * (1 - OP[hit] * 0.3);
          const la = c01(c * 0.55); gr2 = 0.82 * la; gg = 0.95 * la; gb = 1.0 * la; ga = ga * (1 - la) + la;   // premultiplied
        }
      }
      const o = p * 4;
      if (A1 > 0) {
        const r8 = toS(R), g8 = toS(G), b8 = toS(Bc), A = A1 + ga * (1 - A1);
        if (A <= 0) continue;
        const gw = ga * (1 - A1);
        out[o] = (r8 * A1 + (gr2 > 0 ? 255 * gr2 / Math.max(ga, 1e-3) : 0) * gw) / A; out[o + 1] = (g8 * A1 + (gg > 0 ? 255 * gg / Math.max(ga, 1e-3) : 0) * gw) / A; out[o + 2] = (b8 * A1 + (gb > 0 ? 255 * gb / Math.max(ga, 1e-3) : 0) * gw) / A;
        out[o + 3] = A * 255;
      } else if (ga > 0) {
        out[o] = 255 * gr2 / ga + 6 * (1 - (gr2 + gg + gb) / 3 / ga); out[o + 1] = 255 * gg / ga + 6; out[o + 2] = 255 * gb / ga + 10; out[o + 3] = ga * 255;
        if (gr2 === 0) { out[o] = 8; out[o + 1] = 7; out[o + 2] = 10; }
      }
    }
    const tB = performance.now();
    // lava: extra image layers an item bakes from the run's buffers (lava: its heat on the tiles, and its flowing ripples); it may adjust out first
    const layers = it.layers ? it.layers(b, W, Hh, k, out, it) : null;
    const res = { url: bmpURL(out, W, Hh), x: x0, y: y0, w: W / k, h: Hh / k, layers };
    PROF.mat += tA - T0; PROF.light += tB - tA; PROF.px += N; PROF.enc += performance.now() - tB;
    return res;
  }

  // =====================================================================================================
  //  THE MATERIALS
  // =====================================================================================================
  const aa = (sd, k) => c01(0.5 + sd * k);   // coverage from a signed distance (positive inside)
  const bodyR = (q) => (q.e > 0 && !q.jend ? hyp(q.e, q.d) : Math.abs(q.d));

  // ---- Picket Fence: a white-painted picket fence seen from above and a little in front (from the lower left), the way a tilted
  //      camera sees a model on a table: pointed pickets behind two rails, square posts with pyramid caps at every corner.
  //      Each pixel looks down a slanted ray (a point at height z shows on screen moved z·CT along V) and finds the first board it
  //      meets; the true footprint goes into the height field, so the window throws the long comb of picket shadows on the tiles.
  const PAINT = lin('#f6f3eb');
  const PK_CT = 1.0, PK_WX = PK_CT * 0.5, PK_WY = PK_CT * -0.866;   // up, on screen, is up and to the right
  const PK_PW = 9.4, PK_SP = 14.4, PK_PT = 0.8, PK_HS = 9.6, PK_RISE = 3.0, PK_RT = 1.4, PK_R0 = [1.8, 7.6], PK_R1 = [2.9, 8.7];
  const PK_PH = 2.6, PK_PZ = 12.8, PK_CH = 3.1, PK_CZ = 13.4, PK_CA = 14.6, PK_ZM = 14.7, PK_OBH = 1.6, PK_FZ = 8.7;
  let pkG = null, pkS = [], pkP = [];
  function picketGeom(G) {   // the run's own edges, the first edge of each run that meets an end, and a post at every corner
    pkG = G; pkS = []; pkP = G.pts.slice(0, G.closed ? G.n : G.n + 1);
    const add = (ax, ay, ux, uy, L) => {
      const nx = -uy, ny = ux, wa = Math.abs(PK_WX * ux + PK_WY * uy) < 1e-4 ? 0 : PK_WX * ux + PK_WY * uy, wd = PK_WX * nx + PK_WY * ny, cs = wd < 0 ? 1 : -1;   // cs: the camera's side
      const clr = PK_PH + 0.75, np = Math.max(1, Math.round((L - 2 * clr) / PK_SP)), sp = (L - 2 * clr) / np;
      // across the run: a section seen face on shows its good side, the pickets, with the rails behind; a section seen at a
      // slant shows its rails side, so the two rails run on unbroken past the pickets (each section is nailed to its own posts)
      const rs = Math.abs(wa) < 0.1 ? -cs : cs;
      const P0 = Math.min(0, -rs * PK_PT), P1 = Math.max(0, -rs * PK_PT), Ra = [Math.min(rs * PK_RT, rs * 2 * PK_RT), Math.min(0, rs * PK_RT)], Rb = [Math.max(rs * PK_RT, rs * 2 * PK_RT), Math.max(0, rs * PK_RT)];
      const ob = Math.abs(wa) >= 0.1, hs = ob ? PK_HS + PK_OBH : PK_HS, rise = ob ? 0 : PK_RISE, pw = PK_PW;
      pkS.push({ ax, ay, ux, uy, nx, ny, L, wa, wd, cs, clr, np, sp, P0, P1, Ra, Rb, hs, rise, pw, sl: 2 * rise / pw, nb: ob ? 3 : 2, d0: Math.min(P0, Ra[0], Ra[1]), d1: Math.max(P1, Rb[0], Rb[1]), id: (7 * Math.round(mod(Math.atan2(uy, ux), Math.PI) * 10)) % 97 });   // the same for a section whichever run draws it
    };
    for (let i = 0; i < G.n; i++) add(G.SX[i], G.SY[i], G.UX[i], G.UY[i], G.SL[i]);
    for (const E of G.ends || []) for (const D of E.dirs) add(E.vx, E.vy, D[0], D[1], 50);
  }
  const pkA = (S, j) => S.clr + j * S.sp + (S.sp - S.pw) / 2;
  const pkF = (S, aj, a, z) => S.hs + S.rise * (1 - Math.abs(2 * (a - aj) / S.pw - 1)) - z;   // ≥ 0 under a picket's pointed top
  // the hit: height, normal, kind (1 picket face, 2 picket top, 3 rail, 4 post), which one, where on it
  let pkZ = 0, pkNX = 0, pkNY = 0, pkNZ = 1, pkT = 0, pkJ = 0, pkU = 0, pkV = 0, pkHs = null, pkLo = 0, pkHi = 0;
  function pkSlab(ds, wd, a, b) { if (wd > 0) { pkLo = (ds - b) / wd; pkHi = (ds - a) / wd; } else { pkLo = (ds - a) / wd; pkHi = (ds - b) / wd; } }
  const pkCS = [], pkCP = [];   // what a pixel's rays can meet, found once per pixel
  function pkNear(x, y, m) {
    pkCS.length = 0; pkCP.length = 0;
    for (const S of pkS) {
      const wx = x - S.ax, wy = y - S.ay, as = wx * S.ux + wy * S.uy, ds = wx * S.nx + wy * S.ny, dA = ds - PK_ZM * S.wd, aA = as - PK_ZM * S.wa;
      if (Math.max(ds, dA) + m < S.d0 || Math.min(ds, dA) - m > S.d1 || Math.max(as, aA) + m < -0.5 || Math.min(as, aA) - m > S.L + 0.5) continue;
      pkCS.push(S);
    }
    for (const P of pkP) {
      const rx = x - P[0], ry = y - P[1];
      if (rx + m < -PK_CH || rx - m > PK_CH + PK_ZM * PK_WX || ry - m > PK_CH || ry + m < -PK_CH + PK_ZM * PK_WY) continue;
      pkCP.push(P);
    }
    return pkCS.length + pkCP.length;
  }
  function pkHit(sx, sy) {
    pkZ = -1;
    for (let c = 0; c < pkCS.length; c++) {
      const S = pkCS[c], wx = sx - S.ax, wy = sy - S.ay, as = wx * S.ux + wy * S.uy, ds = wx * S.nx + wy * S.ny, wa = S.wa;
      // pickets: thin boards behind the rails, their tops cut to a point
      pkSlab(ds, S.wd, S.P0, S.P1);
      let lo = Math.max(pkLo, 0), hi = Math.min(pkHi, PK_ZM);
      if (hi > lo && hi > pkZ) {
        const a1 = as - lo * wa, a2 = as - hi * wa, j0 = Math.max(0, Math.floor((Math.min(a1, a2) - S.clr) / S.sp)), j1 = Math.min(S.np - 1, Math.floor((Math.max(a1, a2) - S.clr) / S.sp));
        for (let j = j0; j <= j1; j++) {
          const aj = pkA(S, j);
          let zl = lo, zh = hi, side = 0;
          if (wa === 0) { if (as < aj || as > aj + S.pw) continue; }
          else { const za = (as - aj) / wa, zb = (as - aj - S.pw) / wa; if (Math.min(za, zb) > zl) zl = Math.min(za, zb); if (Math.max(za, zb) < zh) { zh = Math.max(za, zb); side = wa > 0 ? -1 : 1; } }
          if (zh <= zl || zh <= pkZ) continue;
          let z = -1, kind = 1;
          const fh = pkF(S, aj, as - zh * wa, zh);
          if (fh >= 0) z = zh;
          else {   // over the top at the front: the ray comes down onto one of the two cuts of the point
            const zc = wa === 0 ? -1e9 : (as - aj - S.pw / 2) / wa, m = zc > zl && zc < zh ? zc : zl, fm = pkF(S, aj, as - m * wa, m);
            if (fm >= 0) z = m + (zh - m) * fm / (fm - fh);
            else if (m > zl) { const fl = pkF(S, aj, as - zl * wa, zl); if (fl >= 0) z = zl + (m - zl) * fl / (fl - fm); }
            kind = 2;
          }
          if (z <= pkZ) continue;
          pkZ = z; pkT = kind; pkJ = j; pkHs = S; pkU = as - z * wa - aj; pkV = z;
          if (kind === 2) { const s = (pkU < S.pw / 2 ? 1 : -1) * S.sl, l = Math.sqrt(s * s + 1); pkNX = -s * S.ux / l; pkNY = -s * S.uy / l; pkNZ = 1 / l; }
          else if (side && z === zh && zh < hi) { pkNX = side * S.ux; pkNY = side * S.uy; pkNZ = 0; }
          else { pkNX = S.cs * S.nx; pkNY = S.cs * S.ny; pkNZ = 0; }
        }
      }
      // two rails in front of them, running into the posts
      // and, on a section seen at a slant, the boards packed behind them so close that they read as one clean panel
      for (let r = 0; r < S.nb; r++) {
        if (r < 2) pkSlab(ds, S.wd, S.Ra[r], S.Rb[r]); else pkSlab(ds, S.wd, S.P0, S.P1);
        const z0 = r < 2 ? PK_R0[r] : 0, z1 = r < 2 ? PK_R1[r] : PK_FZ, top = pkHi > z1;
        lo = Math.max(pkLo, z0); hi = Math.min(pkHi, z1);
        if (wa !== 0) { const za = as / wa, zb = (as - S.L) / wa; lo = Math.max(lo, Math.min(za, zb)); hi = Math.min(hi, Math.max(za, zb)); }
        else if (as < 0 || as > S.L) continue;
        if (hi > lo && hi > pkZ) {
          pkZ = hi; pkT = r < 2 ? 3 : 5; pkJ = r; pkHs = S; pkU = as - hi * wa; pkV = hi;
          if (top && hi === z1) { pkNX = 0; pkNY = 0; pkNZ = 1; } else { pkNX = S.cs * S.nx; pkNY = S.cs * S.ny; pkNZ = 0; }
        }
      }
    }
    // square posts, axis-aligned on screen so every run that reaches one draws it the same, with a cap board and a pyramid
    for (let c = 0; c < pkCP.length; c++) {
      const rx = sx - pkCP[c][0], ry = sy - pkCP[c][1];
      for (let part = 0; part < 3; part++) {
        const h = part ? PK_CH : PK_PH, z0 = part === 0 ? 0 : part === 1 ? PK_PZ : PK_CZ, z1 = part === 0 ? PK_PZ : part === 1 ? PK_CZ : PK_CA;
        const xb = (rx + h) / PK_WX, yb = (ry - h) / PK_WY, lo = Math.max(z0, (rx - h) / PK_WX, (ry + h) / PK_WY), hi = Math.min(z1, xb, yb);
        if (hi <= lo || hi <= pkZ) continue;
        let z = hi, nx = hi === xb ? -1 : 0, ny = hi === yb ? 1 : 0, nz = nx || ny ? 0 : 1;
        if (part === 2) {   // the pyramid: step down the ray to its first point under the roof, then halve the step
          let a = hi, b = -1; const st = (hi - lo) / 8;
          for (let s = 0; s <= 8; s++) { const zz = hi - s * st; if (pkRoof(rx, ry, zz) >= 0) { b = zz; break; } a = zz; }
          if (b < 0) continue;
          if (b !== hi) {
            for (let it = 0; it < 6; it++) { const mm = (a + b) / 2; if (pkRoof(rx, ry, mm) >= 0) b = mm; else a = mm; }
            z = b; const ex = rx - z * PK_WX, ey = ry - z * PK_WY, s = (PK_CA - PK_CZ) / PK_CH, l = Math.sqrt(s * s + 1);
            if (Math.abs(ex) > Math.abs(ey)) { nx = Math.sign(ex) * s / l; ny = 0; } else { nx = 0; ny = Math.sign(ey) * s / l; } nz = 1 / l;
          }
        }
        if (z > pkZ) { pkZ = z; pkT = 4; pkJ = part; pkHs = null; pkNX = nx; pkNY = ny; pkNZ = nz; pkU = rx - z * PK_WX; pkV = ry - z * PK_WY; }
      }
    }
    return pkZ >= 0;
  }
  const pkRoof = (rx, ry, z) => PK_CA - (PK_CA - PK_CZ) * Math.max(Math.abs(rx - z * PK_WX), Math.abs(ry - z * PK_WY)) / PK_CH - z;
  // the footprint, for shadows: what stands on this point of the ground, from what height to what height
  function pkFoot(q) {
    let h = 0, lo = 0;
    for (const P of pkP) {
      const m = Math.max(Math.abs(q.x - P[0]), Math.abs(q.y - P[1]));
      if (m <= PK_PH) { h = PK_CA - (PK_CA - PK_CZ) * m / PK_CH; lo = 0; break; }
      if (m <= PK_CH) { h = PK_CA - (PK_CA - PK_CZ) * m / PK_CH; lo = PK_PZ; }
    }
    if (h > 0) { q.h = h; q.lo = lo; return; }
    for (const S of pkS) {
      const wx = q.x - S.ax, wy = q.y - S.ay, a = wx * S.ux + wy * S.uy, d = wx * S.nx + wy * S.ny;
      if (d < S.d0 || d > S.d1 || a < 0 || a > S.L) continue;
      if (d >= S.P0 && d <= S.P1) { const j = Math.floor((a - S.clr) / S.sp), aj = pkA(S, j); if (j >= 0 && j < S.np && a >= aj && a <= aj + S.pw) { const t = pkF(S, aj, a, 0); if (t > h) { h = t; lo = 0; } } }
      if (S.nb > 2 && d >= S.P0 && d <= S.P1 && PK_FZ > h) { h = PK_FZ; lo = 0; }
      for (let r = 0; r < 2; r++) if (d >= S.Ra[r] && d <= S.Rb[r] && PK_R1[r] > h) { h = PK_R1[r]; lo = PK_R0[r]; }
    }
    q.h = h; q.lo = lo;
  }
  const PK_SS = [-0.125, -0.375, 0.125, 0.375, 0.375, -0.125, -0.375, 0.125];   // four rays per pixel on a rotated grid, opposite corners first
  function matPicket(q) {
    if (q.G !== pkG) picketGeom(q.G);
    pkFoot(q);
    if (!pkNear(q.x, q.y, 0.6 / q.k)) return;
    let n = 0, cr = 0, nx = 0, ny = 0, nz = 0, vx = 0, vy = 0, vz = 0, am = 0, ks = 0;
    let tot = 4, h0 = null;
    for (let o = 0; o < 8; o += 2) {
      if (o === 4 && h0 && h0[0] === (pkZ >= 0) && (!h0[0] || (h0[1] === pkT && h0[2] === pkJ && h0[3] === pkHs))) { tot = 2; break; }   // both corners agree: the pixel is all one surface
      const hit = pkHit(q.x + PK_SS[o] / q.k, q.y + PK_SS[o + 1] / q.k);
      if (o === 0) h0 = [hit, pkT, pkJ, pkHs];
      if (!hit) continue;
      let fx = pkNX, fy = pkNY, fz = pkNZ, g = 1, kk = 0.1;
      // white paint over pine: the grain shows through as faint streaks and low ridges along each board; the edges are eased
      if (pkT === 1 || pkT === 3 || pkT === 5) {
        const S = pkHs, id = S.id + pkJ * 13.7;
        const gr = pkT !== 3 ? fbm(pkU * 2.6 + id, pkV * 0.16 + id * 0.3, 3) : fbm(pkU * 0.16 + id, (pkV - PK_R0[pkJ]) * 2.6 + id, 3), gs = gr - 0.5;
        g = 0.93 + 0.1 * gr - (pkT !== 3 && pkV < 1.2 ? 0.12 * (1 - pkV / 1.2) : 0);   // a little earth splashed up the foot of each picket
        if (fz === 0 && pkT === 1 && Math.abs(fx * S.ux + fy * S.uy) < 0.5) {
          const eu = Math.min(pkU, S.pw - pkU), et = pkF(S, 0, pkU, pkV), ex = eu < 0.35 ? (pkU < S.pw / 2 ? -1 : 1) * (1 - eu / 0.35) : 0, t = ex * 0.8 + gs * 0.35;
          fx += S.ux * t; fy += S.uy * t; fz = et < 0.35 ? 0.9 * (1 - et / 0.35) : 0;
        } else if (fz === 0 && pkT === 3) {
          const et = PK_R1[pkJ] - pkV, eb = pkV - PK_R0[pkJ];
          fz = (et < 0.3 ? 0.9 * (1 - et / 0.3) : eb < 0.3 ? -0.6 * (1 - eb / 0.3) : 0) + gs * 0.2;
        }
      } else if (pkT === 2) { g = 0.96 + 0.06 * vn(pkU * 5 + pkJ * 7, pkV * 5); kk = 0.06; }   // the cut end grain, sealed by the paint
      else g = 0.95 + 0.07 * fbm(pkU * 0.9 + pkJ * 5, pkV * 3.1, 2);
      const l = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1; fx /= l; fy /= l; fz /= l;
      n++; cr += g; nx += fx; ny += fy; nz += fz; ks += kk;
      vx += -pkZ * PK_WX + fx * 0.45; vy += -pkZ * PK_WY + fy * 0.45; vz += pkZ + fz * 0.45 + 0.06;
      am += fz < 0.5 ? 1.9 : 1;   // a board standing up also takes the light bounced off the bright board in front of it
    }
    if (!n) return;
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, w = cr / n;
    q.al = n / tot; q.post = true;
    q.r = PAINT[0] * w; q.g = PAINT[1] * w; q.b = PAINT[2] * w;
    q.nx = nx / nl; q.ny = ny / nl; q.nz = nz / nl; q.vx = vx / n; q.vy = vy / n; q.vz = vz / n; q.am = am / n; q.ks = ks / n; q.sh = 26;
  }

  // ---- Brick: the top course of a one-brick wall in Flemish bond (header, two stretchers side by side, header…), lime mortar
  const BRICKS = ['#a4472e', '#b4553a', '#93402b', '#bf6440', '#9d4b34', '#ad5135', '#c06a48', '#8a3a27', '#b2492f'].map(lin);
  const BURNT = ['#5c3631', '#4e302f', '#6a3b30'].map(lin), MORTAR = lin('#b9b0a0'), CLAY = lin('#d48a5e');
  function matBrick(q) {
    const hw = 4.8, mj = 0.5, hd = 4.3, st = 9.1, Pd = 2 * mj + hd + st, d = q.d, ad = Math.abs(d);
    let edge = hw - ad;                            // distance to the wall's face
    if (!q.jend && q.e > -10) edge = Math.min(edge, 0.7 - q.e);   // a free end stops just past the corner
    if (edge < -0.3) return;
    const cov = aa(edge, q.k);
    const off = (q.seed % 97) * 0.37, uu = q.s + off, u = mod(uu, Pd), kk = Math.floor(uu / Pd);
    let id = -1, lu = 0, lv = 0, bu = 0, bv = 0;
    if (u >= mj && u < mj + hd) { id = kk * 3; lu = u - mj; bu = hd; lv = d + hw; bv = 2 * hw; }
    else if (u >= 2 * mj + hd) { if (d > mj / 2) { id = kk * 3 + 1; lv = d - mj / 2; bv = hw - mj / 2; } else if (d < -mj / 2) { id = kk * 3 + 2; lv = d + hw; bv = hw - mj / 2; } lu = u - 2 * mj - hd; bu = st; }
    let ed = id >= 0 ? Math.min(lu, bu - lu, lv, bv - lv, edge) : -1;
    if (id >= 0 && q.seam < 1e8) { ed = Math.min(ed, q.seam - 0.26); if (q.seam < 0.26) id = -1; }
    if (id >= 0 && ed > 0) {
      const sd = (id * 7 + (q.seed % 13)) | 0, r1 = hs(sd, 11), r2 = hs(sd, 29), r3 = hs(sd, 47), header = id % 3 === 0;
      const base = header && r3 < 0.42 ? BURNT[(r1 * 3) | 0] : BRICKS[(r1 * BRICKS.length) | 0];
      const mott = 0.84 + 0.3 * fbm(q.x * 0.45 + sd, q.y * 0.45, 3) + 0.14 * (r2 - 0.5), sp = vn(q.x * 3.1 + sd, q.y * 3.1);
      let g = mott * (sp > 0.82 ? 0.62 : sp < 0.12 ? 1.12 : 1);
      // arrises worn round, and chipped: a fresh break shows paler clay
      const chipN = fbm(q.x * 0.9 + sd * 5.3, q.y * 0.9, 2), chip = ed < 1.4 ? sst(0.6, 0.72, chipN + (1.4 - ed) * 0.12) * sst(1.4, 0.2, ed) : 0;
      const bev = ed < 0.5 ? 0.5 * (1 - ed / 0.5) ** 2 : 0;
      q.h = 6.0 + (r2 - 0.5) * 0.25 + (r3 - 0.5) * 0.12 * (lu / Math.max(bu, 1) - 0.5) - bev - chip * 0.9 + 0.07 * (vn(q.x * 4.2, q.y * 4.2) - 0.5) - (sp > 0.86 ? 0.12 : 0);
      let r = base[0] * g, gg = base[1] * g, bb = base[2] * g;
      if (chip > 0) { const c = chip * 0.75; r += (CLAY[0] - r) * c; gg += (CLAY[1] - gg) * c; bb += (CLAY[2] - bb) * c; }
      q.r = r; q.g = gg; q.b = bb; q.al = cov; q.ks = header && base === BURNT[(r1 * 3) | 0] && r3 < 0.42 ? 0.16 : 0.035; q.sh = header && r3 < 0.42 ? 30 : 9;
      if (ed < 0.18) { const m = 1 - ed / 0.18; q.h = q.h * (1 - m) + 5.35 * m; }
    } else {   // mortar, struck a little below the bricks
      const sand = vn(q.x * 5.5, q.y * 5.5), g = 0.86 + 0.2 * sand + 0.08 * fbm(q.x * 0.8, q.y * 0.8, 2);
      q.h = 5.3 + 0.08 * sand - 0.12 * c01(1 - Math.abs(ed) * 2); q.al = cov; q.r = MORTAR[0] * g; q.g = MORTAR[1] * g; q.b = MORTAR[2] * g; q.ks = 0.02; q.sh = 6;
    }
    if (edge < 0.6) q.h -= (0.6 - edge) * 1.2;
  }

  // ---- Hedge: a clipped privet/box hedge seen from a window. It reads as a few big soft masses, one plant or a few
  // merged, with smooth lit crowns; the leaf texture shows at their edges and down the shadowed creases between them.
  // Masses differ in size, height and colour along the run, and stretches go fuller and lighter or thinner and darker.
  // The outline is soft and porous, with the odd sprig, so the shadow it casts is uneven and dappled.
  // Near a three-way junction the masses, clumps and leaves are laid out from the vertex itself, so the three runs agree;
  // runs and junctions each pick one of `vary` looks by where they sit on the board, so equal shapes don't repeat.
  const HEDGE_LEAF = ['#66842d', '#729032', '#819a37', '#5f7f34', '#8ca23e', '#6d8c3e', '#95a942', '#788f34'].map(lin);
  const HEDGE_OLD = lin('#29411f'), HEDGE_DEEP = lin('#101a0d'), HEDGE_NEW = lin('#a9c454'), HEDGE_TR = lin('#c9d84c');
  const HEDGE_HW = 6.4, HEDGE_HT = 6.6, HEDGE_CC = 2.9, HEDGE_LC = 0.88, HEDGE_HUB = 9.5, HEDGE_ML = 7.5;
  const hedgeEnv = (r) => { const u = r / HEDGE_HW; return u >= 1 ? 0 : HEDGE_HT * Math.sqrt(1 - u * u * u); };
  const hedgeSmax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
  const HEDGE_C = { v: -9, id: 0 }, HEDGE_M = { M: -9, top: 0, id: 0, best: -9 };
  // the big masses: soft domes ~7.5 units apart, smoothly merged
  function hedgeClumps(fx, fy, ox, oy, hub, Vx, Vy, holes, best) {   // small clumps on a warped jittered grid in frame (fx, fy); ox, oy: its origin in run coords
    const cc = HEDGE_CC, ix = Math.floor(fx / cc), iy = Math.floor(fy / cc);
    const wx = fx + 1.5 * (vn(fx * 0.55 + 31, fy * 0.55) - 0.5), wy = fy + 1.5 * (vn(fx * 0.55, fy * 0.55 + 57) - 0.5);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const cx = ix + di, cy = iy + dj, h1 = hs(cx * 3 + 11, cy * 5 + 7), h2 = hs(cx * 7 + 13, cy * 11 + 3), h3 = hs(cx * 13 + 5, cy * 3 + 91), h4 = hs(cx * 5 + 77, cy * 7 + 41);
      const px = (cx + 0.15 + 0.7 * h1) * cc, py = (cy + 0.15 + 0.7 * h2) * cc;
      const vd = hyp(px + ox - Vx, py + oy - Vy);
      if (hub ? vd > HEDGE_HUB : vd < HEDGE_HUB) continue;
      if (h1 * h2 < holes) continue;                                  // a missing clump: a hole into the dark interior
      const rad = cc * (0.68 + 0.28 * h3), d2 = ((wx - px) ** 2 + (wy - py) ** 2) / (rad * rad);
      if (d2 > 2.2) continue;
      const v = Math.min(0.15, (h4 - 0.5) * 0.8 - 3.2 * d2 * d2);
      if (v > best.v) { best.v = v; best.id = (cx * 73 + cy * 151 + (hub ? 5 : 0)) | 0; }
    }
  }
  function hedgeMasses(fx, fy, ox, oy, hub, Vx, Vy, M) {
    const cm = HEDGE_ML, ix = Math.floor(fx / cm), iy = Math.floor(fy / cm);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const cx = ix + di, cy = iy + dj, h1 = hs(cx * 5 + 201, cy * 3 + 17), h2 = hs(cx * 11 + 7, cy * 13 + 211), h3 = hs(cx * 7 + 99, cy * 5 + 3), h4 = hs(cx * 3 + 59, cy * 17 + 133);
      const px = (cx + 0.1 + 0.8 * h1) * cm, py = (cy + 0.1 + 0.8 * h2) * cm;
      if (hub ? hyp(px + ox - Vx, py + oy - Vy) > HEDGE_HUB : hyp(px + ox - Vx, py + oy - Vy) < HEDGE_HUB) continue;
      const rad = cm * (0.72 + 0.26 * h3), m = -0.9 + 1.5 * h4 - 2.0 * ((fx - px) ** 2 + (fy - py) ** 2) / (rad * rad);
      M.M = M.M < -8 ? m : hedgeSmax(M.M, m, 1.2);
      if (m > M.best) { M.best = m; M.top = -0.9 + 1.5 * h4; M.id = (cx * 41 + cy * 97 + (hub ? 3 : 0)) | 0; }
    }
  }
  function matHedge(q) {
    const hw = HEDGE_HW, x = q.x, y = q.y, ad = Math.abs(q.d), VR = q.VR || [0, 0, 0];
    // clipped square at a free end, its corners rounded (a superellipse)
    const r = q.e > 0 && !q.jend ? Math.pow(q.e ** 4 + ad ** 4, 0.25) : ad;
    if (r > hw + 2.4) return;
    const sx = (q.seed % 997) * 0.731, sy = ((q.seed / 997) | 0) % 991 * 0.519, sS = (q.seed % 613) * 1.37;
    // the nearest junction vertex, if any, and its own variant
    let Vx = 1e9, Vy = 1e9, vd = 1e9, vv = 0;
    if (q.EN) for (let i = 0; i < q.EN.length; i++) { const E = q.EN[i]; if (!E.j) continue; const dd = hyp(x - E.vx, y - E.vy); if (dd < vd) { vd = dd; Vx = E.vx; Vy = E.vy; vv = VR[i + 1]; } }
    const hubW = sst(HEDGE_HUB - 2, HEDGE_HUB + 5, vd);          // 0 in the hub (shared by every run there), 1 along the run
    // the stretch: fuller and lighter, or thinner and darker, changing slowly along the run (in the hub: the vertex's own)
    const s = q.s, fullR = fbm(s * 0.045 + sS, 7.7 + VR[0] * 3.1, 2), fullH = 0.3 + 0.4 * hs(vv * 13 + 5, 77);
    const full = clamp((fullH + (fullR - fullH) * hubW - 0.5) * 2.2 + 0.5, 0, 1), thin = 1 - full;
    // big masses (each a plant, or a few grown together): soft domes on a jittered grid, laid out like the small clumps
    const M = HEDGE_M; M.M = -9; M.top = 0; M.id = 0; M.best = -9;
    if (vd > HEDGE_HUB - 9) hedgeMasses(x + sx, y + sy, -sx, -sy, false, Vx, Vy, M);
    if (vd < HEDGE_HUB + 9) hedgeMasses(x - Vx + vv * 37.3, y - Vy + vv * 21.1, Vx - vv * 37.3, Vy - vv * 21.1, true, Vx, Vy, M);
    if (M.M < -8) M.M = -2.5;
    const Mv = clamp(M.M, -3.4, 1.0);
    const crease = c01((M.top - Mv - 0.4) / 1.8);                     // how far down a mass's flank or into a crease between masses
    const rim = sst(hw - 2.6, hw, r), edge = Math.max(crease, rim);   // where the leaf texture shows
    // the outline: steady width, a little fuller in full stretches, pinched a little at the creases
    const bulge = 0.3 * (full - 0.5) + 0.6 * clamp(Mv + 0.4, -1, 0.9) + 0.45 * (fbm(x * 0.35 + sx, y * 0.35 + sy, 2) - 0.5);
    const env = hedgeEnv(Math.max(0, r - bulge));
    // small clumps under the masses: strongest at their edges, faint on the crowns
    const C = HEDGE_C; C.v = -9; C.id = 0;
    const holes = (0.006 + 0.05 * thin) * edge;
    if (vd > HEDGE_HUB - 3.5) hedgeClumps(x + sx, y + sy, -sx, -sy, false, Vx, Vy, holes, C);
    if (vd < HEDGE_HUB + 3.5) hedgeClumps(x - Vx + vv * 37.3, y - Vy + vv * 21.1, Vx - vv * 37.3, Vy - vv * 21.1, true, Vx, Vy, holes, C);
    const amp = 0.38 + 0.62 * edge;
    const base = env + Mv + (C.v < -8 ? -3 : C.v) * amp;
    const floor = r < hw - 0.4 ? Math.max(0.4, env - 3.6) : 0;
    // leaves, in the frame of the texture around them
    const hubL = vd < HEDGE_HUB, lx0 = hubL ? x - Vx + vv * 37.3 : x + sx, ly0 = hubL ? y - Vy + vv * 21.1 : y + sy, lc = HEDGE_LC;
    const ix = Math.floor(lx0 / lc), iy = Math.floor(ly0 / lc);
    let top = -1e9, ltx = 0, lty = 0, lid = 0, lq = 1, sprig = false, lh = 0;
    const edgeBand = r > hw + bulge - 0.6;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const cx = ix + di, cy = iy + dj, h1 = hs(cx * 17 + 3, cy * 19 + 29), h2 = hs(cx * 23 + 61, cy * 7 + 13), h3 = hs(cx * 29 + 7, cy * 31 + 101), h4 = hs(cx * 37 + 43, cy * 11 + 59);
      const ex = lx0 - (cx + 0.1 + 0.8 * h1) * lc, ey = ly0 - (cy + 0.1 + 0.8 * h2) * lc, th = h3 * Math.PI, cs = Math.cos(th), sn = Math.sin(th);
      const u = ex * cs + ey * sn, w = -ex * sn + ey * cs, len = 0.6 + 0.16 * h4, wid = 0.34 + 0.08 * h1;
      const qq = (u / len) ** 2 + (w / wid) ** 2;
      if (qq >= 1) continue;
      const isSprig = h4 > 0.955 && h2 > 0.5 && hs(cx * 3 + 1, cy * 5 + 2) > 0.4;
      if (edgeBand && !isSprig && base <= 0) continue;
      const tx = (h2 - 0.5) * 1.3 * amp, ty = (hs(cx * 41 + 5, cy * 43 + 17) - 0.5) * 1.3 * amp;
      const z = (0.12 * h4 + 0.1 * (1 - qq)) * amp + tx * ex + ty * ey;
      if (z > top) { top = z; ltx = tx; lty = ty; lid = (cx * 131 + cy * 17) | 0; lq = qq; sprig = isSprig && (base <= 0.3 || edgeBand); lh = h4; }
    }
    let h, gap = false, cover;
    if (top > -1e8) h = base + top;
    else { h = base - 0.4 * amp; gap = edge > 0.3; }
    if (sprig && r < hw + 0.8 + 1.0 * (lh - 0.95) * 20) { h = Math.max(h, 1.8 + 1.4 * lh + top); cover = c01((1 - lq) * 4); }
    else {
      // a soft, porous outline: the outermost leaves let the ground through, leaf by leaf
      const fz = (hw + bulge - r) * 0.75 + 0.2 + 1.1 * (hs(lid, 61) - 0.5);
      cover = c01(fz) * c01(base * 3);
    }
    if (h < floor) { h = floor; gap = true; }
    if (cover <= 0 || h <= 0) {
      if (floor > 0 && r < hw + bulge - 1.2) { q.h = floor; q.al = 1; q.r = HEDGE_DEEP[0]; q.g = HEDGE_DEEP[1]; q.b = HEDGE_DEEP[2]; }
      return;
    }
    // colour: the leaf's own, but on a crown leaves blend into the mass's tone; darker and older down into the creases
    const depth = sprig ? 0 : Math.max(0, M.top - Mv) * 0.9 + Math.max(0, -C.v) * amp * 0.7 + (gap ? 0.6 : 0);
    const pk = HEDGE_LEAF[((hs(lid, 7) * 9.1 + hs(C.id, 3) * 2.3) * 8 | 0) % 8];
    const tone = 0.9 + 0.22 * hs(M.id, 5) + 0.16 * (full - 0.5), gl = tone * (1 + (0.3 * (hs(lid, 23) - 0.5)) * (0.3 + 0.7 * edge));
    const age = c01(depth / 2.8), ext = Math.exp(-depth * 0.5);
    let cr = (pk[0] + (HEDGE_OLD[0] - pk[0]) * age) * gl, cg = (pk[1] + (HEDGE_OLD[1] - pk[1]) * age) * gl, cb = (pk[2] + (HEDGE_OLD[2] - pk[2]) * age) * gl;
    // each plant its own green: some yellower, some bluer
    const yl = (hs(M.id, 9) - 0.5) * 0.5 + 0.25 * (full - 0.5); cr *= 1 + 0.6 * yl; cb *= 1 - 0.5 * yl;
    // new growth since the last clip: lime, on the fuller plants and on shoots
    const nw = sprig ? 0.3 : c01((M.top - 0.1) / 0.6) * full * (lh > 0.5 ? 0.22 : 0.05) * (1 - age);
    cr += (HEDGE_NEW[0] - cr) * nw; cg += (HEDGE_NEW[1] - cg) * nw; cb += (HEDGE_NEW[2] - cb) * nw;
    // translucency: a leaf tipped away from the window is lit through from behind and glows yellow-green
    const nl = Math.sqrt(ltx * ltx + lty * lty + 1), ndl = (ltx * LX + lty * LY + LZ) / nl, tr = c01((LZ - ndl) / 0.3) * Math.exp(-depth * 1.2) * (gap ? 0 : 1);
    cr += (HEDGE_TR[0] * 0.75 - cr) * tr * 0.5; cg += (HEDGE_TR[1] * 0.75 - cg) * tr * 0.5; cb += (HEDGE_TR[2] * 0.75 - cb) * tr * 0.5;
    const dk = ext * (gap ? 0.7 : 1);
    q.h = h; q.al = cover; q.r = cr * dk; q.g = cg * dk; q.b = cb * dk;
    q.op = 0.45 + 0.55 * c01((hw + bulge - r) / 1.6);              // the fringe is porous: its shadow is dappled and light
    q.ks = gap ? 0 : (0.1 + 0.3 * hs(lid, 41)) * ext * (1 - 0.6 * nw); q.sh = 45;
  }

  // ---- Rope: three-strand manila, right-hand (Z) laid. Each strand is a helical tube; the top surface is the highest of the
  // three (with deep V grooves where they meet), each strand combed by its yarns, which lie near the rope's axis on the
  // crown because they are twisted the other way, and the yarns streaked by fibres. Stiff fibre ends stand off it.
  // Free ends are whipped in tarred twine and cut to a short brush; where three runs meet, their strands make a crown knot.
  const MANILA = lin('#b8925a'), MANILA2 = lin('#9a7d55'), STRAW = lin('#eedbaa'), TWINE = lin('#3e2a1a'), CUTF = lin('#dcc48e');
  const RP_R = 4.4, RP_C = 2.36, RP_B = 2.2, RP_LAY = 25, RP_YW = 1.2, RP_CORE = 3.0, RP_ENV = 4.6;
  const RP_A = RP_B / Math.cos(Math.atan(TAU * RP_C / RP_LAY));
  const RK = { cc: 2.7, rho: 3.0, rt: 2.25, z: 5.7, A: 1.7 };   // the knot: three strand loops round the junction
  const RS = { k: 0, pt: 0, h2: -1, ext: 0 }, RSN = new Float64Array(3), RCS = new Float64Array(3), RA = new Float64Array(3), RB = new Float64Array(3);
  // the three strands at s: where each is round the axis, laid a little unevenly, each a little thicker or thinner along its length
  function ropeStrands(s, seedA, lay) {
    for (let k = 0; k < 3; k++) {
      const th = TAU * (s / lay + k / 3 + 0.06 * (vn(s * 0.06 + seedA * 3 + k * 17.3, k * 5.1) - 0.5) + 0.025 * (vn(s * 0.23 + k * 3.1, seedA + 7) - 0.5));
      const t = 1 + 0.1 * (vn(s * 0.11 + k * 9.7, 3.3 + seedA) - 0.5) + 0.05 * (vn(s * 0.37 + k * 4.3, 8.1) - 0.5);
      RSN[k] = Math.sin(th); RCS[k] = Math.cos(th); RA[k] = RP_A * t; RB[k] = RP_B * t;
    }
  }
  function ropeBody(d) {   // height of the laid rope's top surface at d across (strands from ropeStrands); fills RS
    let best = -1, h2 = -1, ext = RP_CORE;
    const sg = d < 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      const sn = RSN[k], cs = RCS[k], a2 = RA[k] * RA[k], b2 = RB[k] * RB[k], u = d - RP_C * sn;
      ext = Math.max(ext, sg * RP_C * sn + Math.sqrt(a2 * cs * cs + b2 * sn * sn));   // the silhouette on this side, scalloped by the strands
      if (Math.abs(u) > RA[k] + 0.01) continue;
      const A = sn * sn / a2 + cs * cs / b2, Bh = sn * cs * (1 / b2 - 1 / a2), C = u * u * (cs * cs / a2 + sn * sn / b2) - 1, disc = Bh * Bh * u * u - A * C;
      if (disc < 0) continue;
      const w = (-Bh * u + Math.sqrt(disc)) / A, z = RP_R + RP_C * cs + w;
      if (z > best) { h2 = best; best = z; RS.k = k; RS.pt = (u * cs - w * sn) / RA[k]; } else if (z > h2) h2 = z;
    }
    if (h2 > 0) { const m = Math.max(0, 0.9 - (best - h2)) / 0.9; best += m * m * 0.9 / 4; }   // loose fibres fill the bottom of each groove: rounded, not a crisp V
    RS.h2 = h2; RS.ext = ext;
    if (Math.abs(d) < RP_CORE) { const zc = RP_R + Math.sqrt(RP_CORE * RP_CORE - d * d); if (zc > best) { best = zc; RS.k = 3; RS.pt = 0; } }
    return best;
  }
  const RP_TONE = [1, 0.9, 1.06, 0.88];   // each strand's own tone: the yarns were not all from one bale
  function ropeShade(q, s, d, h, k, pt, seedA) {   // albedo of a strand at (s, d): yarns, fibres, cavities. Returns the height relief
    const env = RP_R + Math.sqrt(Math.max(0, RP_ENV * RP_ENV - d * d)), depth = env - h, cav = sst(0.2, 2.0, depth);
    const crown = c01(1 - Math.abs(pt) * 1.05);
    const yp = (d + 0.2 * s) / RP_YW + k * 0.37 + seedA, yi = Math.floor(yp), fy = yp - yi, yb = Math.sqrt(c01(1 - (2 * fy - 1) ** 2));
    const yj = hs((yi + 300) & 255, (k * 41 + 7) & 255), fa = s * 0.92 + d * 0.39, fb = -s * 0.39 + d * 0.92;
    const fib = vn(fa * 0.42 + k * 13.7, fb * 3.4), fib2 = vn(fa * 1.4 + 5.3, fb * 7.5 + k * 3);
    const blot = fbm(s * 0.13 + seedA * 5, d * 0.35 + k * 2.3, 2);   // uneven, dull patches: dirtier and cleaner, older and newer fibre
    const fz = sst(0.62, 0.86, vn(fa * 0.75 + k * 7.1, fb * 8.5 + 3.3)) * (1 - cav);   // loose fibres lying on the crown
    const mix = c01(yj * 1.3 - 0.15 + 0.6 * (blot - 0.5)) * 0.8;
    const g = (0.72 + 0.3 * fib + 0.12 * fib2) * (0.92 + 0.12 * yb) * (1 - 0.5 * cav) * (0.82 + 0.36 * blot) * (0.94 + 0.12 * yj) * RP_TONE[k];
    let r = (MANILA[0] + (MANILA2[0] - MANILA[0]) * mix) * g, gg = (MANILA[1] + (MANILA2[1] - MANILA[1]) * mix) * g, b = (MANILA[2] + (MANILA2[2] - MANILA[2]) * mix) * g * 0.95;
    const f = fz * 0.3; r += (STRAW[0] - r) * f; gg += (STRAW[1] - gg) * f; b += (STRAW[2] - b) * f;
    q.r = r; q.g = gg; q.b = b; q.ks = (0.55 + 0.45 * fz) * (1 - cav * 0.7); q.sh = 0;   // ks: how much fuzz stands proud here (no gloss: see ropeLight)
    return (0.12 * yb - 0.06) * (0.35 + 0.65 * crown) * (1 - cav * 0.6) + 0.06 * (fib - 0.5);
  }
  // how a bundle of natural fibre takes light: no surface gloss at all. Light goes into the fibres and comes out again after
  // scattering, so it wraps softly past the terminator, self-shadows are soft (some light gets through and round), and the more
  // bounces it took the more it is tinted by the fibre: the shade and the grooves go deep warm brown, never grey. The only sheen
  // is from the fuzz at grazing angles, which catches the window as a soft pale halo at the silhouette.
  const RLO = [0, 0, 0];
  function ropeLight(nx, ny, nz, cr, cg, cb, fz, sh, vis, ao) {
    const nl = nx * LX + ny * LY + nz * LZ, v = 0.35 + 0.65 * vis, wrap = c01((nl + 0.5) / 1.5), lt = wrap * wrap * (3 - 2 * wrap) * v;
    const dir = 0.95 * lt, amb = 0.42 * (0.3 + 0.7 * ao), lum = Math.max(0.02, 0.3 * cr + 0.6 * cg + 0.1 * cb);
    const deep = 0.6 * (1 - lt) + 0.5 * (1 - ao);   // shade and crevices: light that bounced many times between fibres, so more saturated
    const er = Math.pow(cr / lum, deep), eg = Math.pow(cg / lum, deep), eb = Math.pow(cb / lum, deep);
    const fuzz = fz * Math.pow(1 - nz, 1.6) * c01(nl + 0.35) * (0.4 + 0.6 * vis) * 0.5;
    RLO[0] = cr * er * (dir + amb) + fuzz * (cr * 0.9 + 0.05); RLO[1] = cg * eg * (dir + amb) + fuzz * (cg * 0.9 + 0.04); RLO[2] = cb * eb * (dir + amb) + fuzz * (cb * 0.9 + 0.02);
    return RLO;
  }
  // stiff fibre ends standing off the rope: short, slightly curved, pale; they catch the window light over the grooves and the
  // ground. A table of 256 cells along the rope, two hairs each: [on, s0, d0, ux, uy, L, curve, z0, droop]
  const RH_CS = 0.85, RH_N = 9;
  let RHT = null;
  function ropeHairs() {
    if (RHT) return RHT;
    RHT = new Float32Array(512 * RH_N);
    for (let c = 0; c < 256; c++) for (let m = 0; m < 2; m++) {
      const iy = m * 113 + 19, h1 = hs(c, iy), h2 = hs(c, iy + 1), h3 = hs(c + 1, iy), h4 = hs(c + 2, iy + 3), o = (c * 2 + m) * RH_N;
      if (h1 > 0.72) continue;
      const d0 = (h2 * 2 - 1) * (RP_ENV - 0.2), out = d0 < 0 ? -1 : 1, ph = (h4 - 0.5) * 2.0 + (Math.abs(d0) > 2.6 ? out * Math.PI / 2 : (h1 > 0.36 ? Math.PI / 2 : -Math.PI / 2));
      RHT[o] = 1; RHT[o + 1] = h3 * RH_CS; RHT[o + 2] = d0; RHT[o + 3] = Math.cos(ph); RHT[o + 4] = Math.sin(ph);
      RHT[o + 5] = 0.8 + 2.0 * (h1 / 0.72) ** 2 * (0.55 + 0.45 * h2); RHT[o + 6] = (h3 - 0.5) * 0.25;
      RHT[o + 7] = RP_R + Math.sqrt(Math.max(0, RP_ENV * RP_ENV - d0 * d0)) + 0.35; RHT[o + 8] = 0.9 * (1 - h2);
    }
    return RHT;
  }
  function ropeHair(q, s, d, hb) {
    if (Math.abs(d) > RP_ENV + 2.8) return;
    const T = ropeHairs(), i0 = Math.floor(s / RH_CS), out = Math.abs(d) > RP_ENV, wk = 0.5 / q.k;
    let bc = 0, bz = 0, bt = 0;
    for (let ci = i0 - 3; ci <= i0 + 3; ci++) for (let m = 0; m < 2; m++) {
      const o = (((ci & 255) << 1) | m) * RH_N;
      if (!T[o]) continue;
      const px = s - ci * RH_CS - T[o + 1], py = d - T[o + 2], ux = T[o + 3], uy = T[o + 4], L = T[o + 5], al = px * ux + py * uy;
      if (al < 0 || al > L) continue;
      const ac = Math.abs(-px * uy + py * ux - T[o + 6] * al * al), t = al / L, w = 0.13 * (1 - 0.5 * t);
      if (ac > w + wk) continue;
      const cov = c01((w + wk - ac) * q.k) * Math.min(1, 2 * w * q.k + 0.2);
      const z = T[o + 7] + 0.15 * t - (out ? T[o + 8] * t : 0);
      if (cov <= 0.02 || z < hb + 0.05) continue;
      if (cov > bc) { bc = cov; bz = z; bt = t; }
    }
    if (bc <= 0) return;
    const a = bc * 0.85 * (1 - 0.3 * bt), lit = 1.08 - 0.25 * bt;
    if (q.al > 0) {   // over the rope: a bright fibre crossing it
      q.r += (STRAW[0] * lit - q.r) * a; q.g += (STRAW[1] * lit - q.g) * a; q.b += (STRAW[2] * lit - q.b) * a; q.ks += 0.5 * a; q.h += 0.04 * a;
    } else {          // over the ground: a whisker held up off it, with its own faint shadow
      q.h = bz; q.lo = bz - 0.25; q.al = a; q.r = STRAW[0] * lit; q.g = STRAW[1] * lit; q.b = STRAW[2] * lit; q.ks = 0.6; q.sh = 0; q.op = 0.45;
    }
  }
  // the crown knot where three runs meet: three strand loops, each round the gap between two ropes, tilted so each passes over
  // the next. Built from coordinates relative to the junction only, so the three runs (each drawing its own sector) agree.
  function ropeKnot(q, E) {
    const wx = q.x - E.vx, wy = q.y - E.vy, rv = hyp(wx, wy);
    if (rv > RK.cc + RK.rho + RK.rt + 0.6) return null;
    let best = -1, bdr = 0, bph = 0, bi = 0, cov = 0;
    const D = [[E.ux, E.uy]].concat(E.dirs);
    for (let i = 0; i < D.length; i++) {
      const bx = -D[i][0], by = -D[i][1], vx = wx - RK.cc * bx, vy = wy - RK.cc * by, r = hyp(vx, vy), dr = r - RK.rho;
      if (Math.abs(dr) > RK.rt + 0.5) continue;
      const ph = Math.atan2(vx * by - vy * bx, vx * bx + vy * by), z = RK.z + RK.A * Math.sin(ph) + Math.sqrt(c01(1 - (dr / RK.rt) ** 2)) * RK.rt;
      if (z > best) { best = z; bdr = dr; bph = ph; bi = i; cov = aa(RK.rt - Math.abs(dr), q.k); }
    }
    return { rv, h: best, dr: bdr, ph: bph, i: bi, cov, wx, wy };
  }
  function matRope(q) {
    const d = q.d, s = q.s, ad = Math.abs(d), e = q.e, free = q.end >= 0 && !q.jend, seedA = (q.seed % 61) * 0.13;
    const lay = RP_LAY * (0.93 + 0.14 * hs((q.seed >> 3) & 255, 41));   // each run laid a little harder or softer
    // the knot, if a junction is near
    let K = null;
    if (q.ends) for (const E of q.ends) if (E.j) { const kk = ropeKnot(q, E); if (kk) { K = kk; break; } }
    if (!(free && e > 2.2) && ad < RP_ENV + 3) {
      if (free && e > -4.3) {   // whipping, then the cut brush
        const wS = -4.1, wE = -0.9;
        if (e < wE) {
          const Rw = RP_R - 0.05 + 0.12 * sst(wS, wS + 0.3, e) * sst(wE, wE - 0.3, e);
          if (ad < Rw + 0.3) {
            const tw = fr((e - wS) / 0.5), band = Math.sqrt(c01(1 - (2 * tw - 1) ** 2)), sl = Math.sqrt(c01(1 - (d / Rw) ** 2));
            q.h = RP_R + Rw * sl + 0.16 * band - 0.6 * (1 - Math.min(sst(wS - 0.05, wS + 0.25, e), sst(wE + 0.05, wE - 0.25, e)));
            q.al = aa(Rw - ad, q.k); const g = (0.55 + 0.5 * band) * (0.9 + 0.2 * vn(d * 3 + 7, e * 2));
            q.r = TWINE[0] * g; q.g = TWINE[1] * g; q.b = TWINE[2] * g; q.ks = 0.15 * band; q.sh = 0;
          } else ropeHair(q, s, d, 0);
        } else {
          const end = 0.7 + 0.9 * vn(d * 1.6 + seedA * 7, 3.1) + 0.35 * vn(d * 5.3, 9.2), Rb = RP_R + 0.25 * c01(e - wE);
          if (e < end + 0.4 && ad < Rb + 0.4) {
            const st = vn(d * 4.2 + 3, e * 0.5), st2 = vn(d * 9.5 + 11, e * 0.9), sl = Math.sqrt(c01(1 - (d / Rb) ** 2));
            q.h = RP_R + Rb * sl * (0.9 - 0.18 * c01((e - wE) / 2)) + 0.25 * st;
            q.al = aa(Rb - ad, q.k) * aa(end - e, q.k * 0.8);
            const g = (0.6 + 0.35 * st + 0.2 * st2) * (0.75 + 0.25 * sl);
            q.r = CUTF[0] * g; q.g = CUTF[1] * g; q.b = CUTF[2] * g; q.ks = 0.8; q.sh = 0;
          }
        }
      } else {
        if (ad < RP_ENV + 0.5) {
          ropeStrands(s, seedA, lay);
          let h = ropeBody(d);
          if (ad < RS.ext + 0.4) {
            if (h < 0) h = RP_R;
            h += ropeShade(q, s, d, h, RS.k, RS.pt, seedA);
            if (RS.h2 > 0 && h - RS.h2 < 0.35) { const m = 1 - (h - RS.h2) / 0.35; q.r *= 1 - 0.4 * m; q.g *= 1 - 0.4 * m; q.b *= 1 - 0.4 * m; }   // the crease where two strands press together
            q.h = K ? h * (0.5 + 0.5 * sst(2.5, 6.6, K.rv)) : h; q.al = aa(RS.ext - ad, q.k);
          }
          if (ad > RS.ext - 0.3 && ad < RS.ext + 1.0) {   // the fuzz halo: a fine felt of fibre ends just past the silhouette, catching the light
            const o = ad - RS.ext, fzn = vn(s * 1.6 + d * 0.4 + seedA, o * 2.5 + (d < 0 ? 31 : 0)) * vn(s * 4.3 - d * 0.7, o * 6 + 5), fa = c01((fzn - 0.12) * 2.2) * c01(1 - o / 1.0) * 0.55;
            if (o > 0 && fa > 0.02 && fa > q.al) { q.h = RP_R + 1.2 * (1 - o); q.lo = q.h - 0.5; q.al = fa; q.r = MANILA[0] * 1.1; q.g = MANILA[1] * 1.08; q.b = MANILA[2] * 1.0; q.ks = 1; q.sh = 0; q.op = 0.25; }
          }
        }
        ropeHair(q, s, d, q.al > 0 ? q.h : 0);
      }
    }
    if (K && K.h > 0) {   // the knot sits over the rope ends
      const along = K.ph * (RK.rho + K.dr * 0.3), sd = K.i * 3.3;
      const yp = (along * 0.62 - K.dr * 0.78) / 0.95 + sd, yi = Math.floor(yp), fy = yp - yi, yb = Math.sqrt(c01(1 - (2 * fy - 1) ** 2));
      const fib = vn(along * 1.1 + sd * 5, K.dr * 3.2 + along * 0.4), fib2 = vn(K.wx * 3.3 + 1.7, K.wy * 3.3);
      const side = Math.abs(K.dr) / RK.rt, kh = K.h + (0.12 * yb - 0.06) * (1 - side) + 0.06 * (fib - 0.5);
      if (q.al <= 0 || kh > q.h) {
        const yj = hs((yi + 77) & 255, (K.i * 29 + 3) & 255), mix = c01(yj * 1.3 - 0.15) * 0.75;
        const g = (0.76 + 0.26 * fib + 0.1 * fib2) * (0.9 + 0.14 * yb) * (0.94 + 0.12 * yj) * (1 - 0.35 * sst(0.6, 1, side));
        const cr = (MANILA[0] + (MANILA2[0] - MANILA[0]) * mix) * g, cg = (MANILA[1] + (MANILA2[1] - MANILA[1]) * mix) * g, cb = (MANILA[2] + (MANILA2[2] - MANILA[2]) * mix) * g * 0.96;
        const c = K.cov, o = q.al > 0 ? q.al : 0;
        if (o > 0) { q.r += (cr - q.r) * c; q.g += (cg - q.g) * c; q.b += (cb - q.b) * c; } else { q.r = cr; q.g = cg; q.b = cb; }
        q.h = kh; q.lo = 0; q.al = Math.max(o, c); q.ks = 0.6 + 0.3 * fib2; q.sh = 0; q.op = 1;
        if (c > 0.999) q.post = true;   // the inside is drawn by all three runs, so the sector seams never show; the edge by its own run only
      }
    }
    if (K && K.rv < 2.2 && q.al < 1) { q.h = Math.max(q.h, 2.6); q.al = 1; q.r = MANILA2[0] * 0.3; q.g = MANILA2[1] * 0.3; q.b = MANILA2[2] * 0.3; q.ks = 0; q.post = true; }   // deep in the knot's heart
  }

  // ---- Ice: hoarfrost seen close, as on a frosted rose petal. Frost grows fastest where the cold edge meets the air, so the
  // joint between two tiles carries a fringe of ice crystals: along the seam itself a dense line of small ones, crossing and
  // overlapping (whiter where they stack), and out of it, standing off both tile edges, fewer, bigger crystals: needles and
  // feathery plates, each a thin clear sliver of ice. The tile shows through them; only their edges (brightest on the side
  // toward the window), a ridge down the middle and now and then one facet's glint catch the light, so the outer fringe is
  // a lacy, see-through border. Either side of it the tiles carry a faint glittering veil of grains, cooler near the joint.
  // The crystals are scattered once per run (icePrep, via the renderer's opt-in prep hook), so no two runs match.
  const ICE_VEIL = lin('#b6c7de'), ICE_XTAL = lin('#f2f6fb');
  const ICE_FR = 1.5, ICE_MAX = 9.4, ICE_CS = 1.5, ICE_GC = 0.75;
  let iceG = null;   // the crystals scattered for the run being baked, binned in a grid
  const iceKey = (ix, iy) => (ix + 1000) * 4096 + iy + 1000;
  // how far the veil reaches from the joint: it wanders along the run, and settles near a junction (jw → 1) so three runs meet cleanly
  const iceV = (s, sd, jw) => 6.2 + (1 - jw) * (1.6 * (vn(s * 0.06 + sd, 1.5) - 0.5) + 0.8 * (vn(s * 0.23 + sd, 5.5) - 0.5));
  // a facet's glint: its normal against the half-vector between the window and the eye (a narrow lobe: few facets line up)
  const iceGlint = (tx, ty) => { const l = Math.sqrt(tx * tx + ty * ty + 1), c = (-tx * HV[0] - ty * HV[1] + HV[2]) / l; return c > 0.9 ? Math.pow(c, 40) : 0; };
  function icePrep(R) {
    const { closed, ends, lines, arcs, seed } = R;
    let st = (seed * 2654435761 + 12345) >>> 0;
    const rnd = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const owns = (x, y) => {   // inside this run's own sector at a junction
      for (const E of ends) {
        if (!E.j) continue;
        const wx = x - E.vx, wy = y - E.vy; if (wx * wx + wy * wy > 300) continue;
        const own = wx * E.ux + wy * E.uy;
        for (const D of E.dirs) if ((own - (wx * D[0] + wy * D[1])) / hyp(E.ux - D[0], E.uy - D[1]) < 0.2) return false;
      }
      return true;
    };
    const S = [], grid = new Map();
    const add = (c) => {
      const r = c.w + 0.3, i0 = Math.floor((Math.min(c.ax, c.bx) - r) / ICE_CS), i1 = Math.floor((Math.max(c.ax, c.bx) + r) / ICE_CS);
      const j0 = Math.floor((Math.min(c.ay, c.by) - r) / ICE_CS), j1 = Math.floor((Math.max(c.ay, c.by) + r) / ICE_CS), id = S.length;
      S.push(c);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const kk = iceKey(i, j); let g = grid.get(kk); if (!g) grid.set(kk, (g = [])); g.push(id); }
    };
    // one crystal, rooted near a tile's edge at (x, y) on side sg (the tile it grows from); (nx, ny) points across the joint.
    // Small ones (the seam line) mostly reach over the gap; big ones lean out over their own tile, and some are feathery
    // plates: a spine with barbs at ±60°, shorter toward the tip. Each piece shares its crystal's facet tilt and brightness.
    const crystal = (x, y, nx, ny, sg, big) => {
      const out = big || rnd() < 0.3, an = Math.atan2(ny * (out ? sg : -sg), nx * (out ? sg : -sg)) + (rnd() - 0.5) * (big ? 1.3 : 1.7);
      const ux = Math.cos(an), uy = Math.sin(an), d0 = (x - R.px) * R.nx + (y - R.py) * R.ny;
      let L = big ? 3.2 + 4.6 * Math.pow(rnd(), 1.4) : 1.3 + 2.2 * Math.pow(rnd(), 1.3);
      const dir = ux * R.nx + uy * R.ny; if (dir * sg > 0.05) L = Math.min(L, (ICE_MAX - 0.6 - Math.abs(d0)) / Math.abs(dir));   // keep clear of the letters
      if (L < 0.8) return;
      const bx = x + ux * L, by = y + uy * L;
      if (!owns(x, y) || !owns(bx, by)) return;
      const w = big ? 1.0 + 0.6 * rnd() : 0.45 + 0.3 * rnd(), el = big ? 0.1 + 0.3 * rnd() : 0.3 + 0.6 * rnd();
      const P = { tx: (rnd() - 0.5) * 1.7, ty: (rnd() - 0.5) * 1.7, lum: 1.0 + 0.25 * rnd(), tg: 0.2 + 0.7 * rnd(), body: big ? 0.08 : 0.3 };
      const h0 = 0.1 + 0.15 * rnd(), dz = L * Math.sin(el);
      add({ ax: x, ay: y, bx, by, w, h0, dz, P, rib: 1 });
      if (big && rnd() < 0.6) {   // feathery: barbs along the spine
        const ba = 0.95 + 0.25 * rnd(), bl = L * (0.4 + 0.2 * rnd());
        for (let u = 0.14 + 0.1 * rnd(), side = rnd() < 0.5 ? -1 : 1; u < 0.86; u += 0.1 + 0.08 * rnd(), side = rnd() < 0.75 ? -side : side) {
          const cx = x + ux * L * u, cy = y + uy * L * u, a2 = an + side * ba, l2 = bl * (1 - u) * (0.65 + 0.5 * rnd());
          if (l2 < 0.6) continue;
          const ex = cx + Math.cos(a2) * l2, ey = cy + Math.sin(a2) * l2;
          if (!owns(ex, ey)) continue;
          add({ ax: cx, ay: cy, bx: ex, by: ey, w: w * 0.6, h0: h0 + dz * u, dz: l2 * 0.2, P, rib: 0 });
        }
      }
    };
    // roots along both edges: a steady line of small crystals, its density breathing a little along the run, and fewer big ones
    const sd0 = seed % 89;
    const fringe = (px, py, nx, ny, s, ds) => {
      R.px = px; R.py = py; R.nx = nx; R.ny = ny;
      const dens = 3.0 * (0.8 + 0.4 * vn(s * 0.11 + sd0, 8.5));
      for (const sg of [-1, 1]) {
        for (let i = 0, m = Math.floor(ds * dens + rnd()); i < m; i++) {
          const d = sg * (0.2 + ICE_FR * Math.pow(rnd(), 1.3)), a = (rnd() - 0.5) * ds;
          crystal(px + nx * d + ny * a, py + ny * d - nx * a, nx, ny, sg, false);
        }
        if (rnd() < ds * 0.36) { const d = sg * (0.6 + 1.6 * rnd()), a = (rnd() - 0.5) * ds; crystal(px + nx * d + ny * a, py + ny * d - nx * a, nx, ny, sg, true); }
      }
    };
    const ds = 0.5;
    for (const l of lines) for (let t = ds / 2; t < l.L; t += ds) fringe(l.ax + l.ux * t, l.ay + l.uy * t, -l.uy, l.ux, l.s0 + t, ds);
    for (const a of arcs) for (let an = ds / 2 / a.rho; an < a.sw; an += ds / a.rho) { const c = Math.cos(a.sg * an), sn = Math.sin(a.sg * an), dx = a.rx * c - a.ry * sn, dy = a.rx * sn + a.ry * c; fringe(a.cx + dx * a.rho, a.cy + dy * a.rho, dx, dy, a.s0 + an * a.rho, ds); }
    for (const E of closed ? [] : ends) if (!E.j) for (let f = 0; f < 14; f++) {   // round a free end, the same fringe on the cap
      const an = (rnd() - 0.5) * Math.PI, c = Math.cos(an), sn = Math.sin(an), dx = -(E.ux * c - E.uy * sn), dy = -(E.ux * sn + E.uy * c), d = 0.2 + ICE_FR * rnd();
      R.px = E.vx; R.py = E.vy; R.nx = dx; R.ny = dy;
      crystal(E.vx + dx * d, E.vy + dy * d, dx, dy, -1, f % 4 === 0);
    }
    iceG = { S, grid };
  }
  function matIce(q) {
    const G = iceG, r = bodyR(q), x = q.x, y = q.y;
    if (r > ICE_MAX + 1 || !G) return;
    const jw = q.jend ? sst(-6, -1.5, q.e) : 0, V = iceV(q.s, q.seed % 89, jw);
    let A = 0, R = 0, Gc = 0, Bc = 0, h = 0, ks = 0.05, sh = 20, op = 0;
    const over = (a, cr, cg, cb, hh, k2, s2, o2) => { if (a <= 0) return; R = cr * a + R * (1 - a); Gc = cg * a + Gc * (1 - a); Bc = cb * a + Bc * (1 - a); A = a + A * (1 - a); h = h * (1 - a) + hh * a; if (a > 0.3) { ks = k2; sh = s2; } op = Math.max(op, o2 * a); };
    // the veil: a thin film of frost, translucent, cooler and denser toward the joint, patchy, fading out across the tile
    const mot = fbm(x * 0.33 + 9, y * 0.33, 3), th = c01(1 - r / (V * (0.7 + 0.6 * mot)));
    const dense = th * th * (3 - 2 * th);
    if (dense > 0) over(0.24 * dense + 0.22 * sst(ICE_FR + 3.0, ICE_FR + 0.8, r), ICE_VEIL[0], ICE_VEIL[1], ICE_VEIL[2], 0.04, 0.05, 20, 0.15);
    // the grains in it: one tiny crystal per small cell, more of them where the veil is thick, each catching light its own way
    // along each tile's edge the grains pack closer (the rime the crystals stand out of)
    const rim = 0.6 * sst(2.4, 1.2, r) * (0.75 + 0.5 * vn(q.s * 0.3 + 4, 2.5));
    {
      const gx = x / ICE_GC, gy = y / ICE_GC, ix = Math.floor(gx), iy = Math.floor(gy);
      const sx = gx - ix < 0.5 ? -1 : 0, sy = gy - iy < 0.5 ? -1 : 0;   // a grain reaches under half a cell past its own: 2×2 cells suffice
      for (let dj = sy; dj <= sy + 1; dj++) for (let di = sx; di <= sx + 1; di++) {
        const cx = ix + di, cy = iy + dj, p = hs(cx * 7 + 3, cy * 11 + 5);
        if (p > 0.15 + 0.8 * dense + rim) continue;
        const ox = cx + hs(cx * 3 + 7, cy * 5 + 1), oy = cy + hs(cx * 5 + 2, cy * 3 + 9), rr = (0.09 + 0.13 * hs(cx * 13 + 4, cy * 2 + 8)) / ICE_GC;
        const dd = Math.sqrt((ox - gx) ** 2 + (oy - gy) ** 2);
        if (dd > rr + 0.6) continue;
        const cv = aa((rr - dd) * ICE_GC, q.k * 1.2); if (cv <= 0) continue;
        const gl = iceGlint((hs(cx * 17 + 1, cy * 19 + 4) - 0.5) * 1.9, (hs(cx * 23 + 6, cy * 7 + 2) - 0.5) * 1.9) * 6;
        const L = 0.8 + 0.3 * hs(cx * 29 + 3, cy * 31 + 1) + gl;
        over(cv * Math.min(1, 0.5 + 0.45 * rim + gl), ICE_XTAL[0] * L, ICE_XTAL[1] * L, ICE_XTAL[2] * L, 0.12 + 0.15 * (1 - dd / rr), 0.05, 20, 0.5);
      }
    }
    // the crystals: each a clear sliver, nearly invisible face-on; its edges (brighter on the side toward the window) and its
    // middle ridge catch the light. Where they overlap, little light gets through: stacks go whiter
    const env = 1.2 * c01(1 - (r / (ICE_FR + 1.4)) ** 2);
    const cell = G.grid.get(iceKey(Math.floor(x / ICE_CS), Math.floor(y / ICE_CS)));
    let tr = 1, lw = 0, ls = 0, lc = 0, cnt = 0, top = 0;
    for (const id of cell || []) {
      const c = G.S[id];
      const vx = c.bx - c.ax, vy = c.by - c.ay, l2 = vx * vx + vy * vy || 1e-9, t = c01(((x - c.ax) * vx + (y - c.ay) * vy) / l2);
      const w = c.w * (1 - 0.8 * t), ex = x - c.ax - vx * t, ey = y - c.ay - vy * t, dd = hyp(ex, ey);
      const cv = aa(w - dd, q.k * 1.3); if (cv <= 0) continue;
      const e = dd / w, P = c.P, sideLit = c01(0.5 + 0.9 * (ex * LX + ey * LY) / (dd + 1e-6) / LH);
      const gl = c.rib ? iceGlint(P.tx, P.ty) * 5 * c01(1 - hyp(x - c.ax - vx * P.tg, y - c.ay - vy * P.tg) / 0.5) : 0;   // one facet, a pinpoint
      const a = Math.min(0.92, cv * (P.body + sst(0.4, 0.92, e) * (0.25 + 0.55 * sideLit) + 0.3 * c.rib * c01(1 - e / 0.22) + gl));
      tr *= 1 - a; lw += a; ls += a * (P.lum * (0.5 + 0.62 * sideLit) + gl); lc += a * (1 - sideLit); cnt++;   // the edge turned from the window refracts the cool room: grey-blue
      top = Math.max(top, 0.35 * (c.h0 + c.dz * t));
    }
    if (cnt) {
      const L = ls / lw, cool = 0.05 * Math.min(3, cnt - 1) + 0.16 * lc / lw;   // light that has wandered down through a stack comes back a little bluer
      over(1 - tr, ICE_XTAL[0] * L * (1 - 1.3 * cool), ICE_XTAL[1] * L * (1 - 0.6 * cool), ICE_XTAL[2] * L, Math.max(env, top, 0.1), 0.3, 60, 0);
      op = Math.max(op, 0.55 * Math.min(1, (1 - tr) * 3));   // clear, but it bends the light away: a faint shadow
    }
    if (A <= 0.003) return;
    q.al = A; q.r = R / A; q.g = Gc / A; q.b = Bc / A; q.h = Math.max(0.02, h); q.ks = ks; q.sh = sh; q.op = op;
  }
  // ---- Gold Bar: polished kilo bars laid end to end, touching at the foot and mitred where runs bend or meet. Each is a
  // frustum with flat facets: a steep foot, planar sides, a tight rounded edge and a top crowned very slightly across its
  // width. Gold has no diffuse light at all: every pixel is the room, mirrored and tinted by gold. The room has hard edges (a
  // bright window with glazing bars, a ceiling dim overhead, dark walls, the lit table and the shaded one), so the flat
  // facets hold crisp-edged blocks of tone, the tight edges carry thin near-white or near-black lines, and the top shows a
  // clean band whose edge wobbles a little with the casting.
  const GOLDW = 6.0, GOLDT = [1.0, 0.62, 0.1];   // base half-width; gold's tint (deepened further in dim reflections, below)
  const GOLDH = 3.9, GOLDK = Math.tan(63 * Math.PI / 180), GOLDF = 0.55;   // height of the top's edge; side slope; edge round
  const GOLDG = [0b111101111001111, 0b000000000000010];   // 3×5 stamp glyphs: 9 and .
  const goldCorner = (e1, e2, r) => (e1 < r && e2 < r ? r - hyp(r - e1, r - e2) : Math.min(e1, e2));   // rounded in plan
  const goldSmin = (a, b, k) => { const t = c01(0.5 + 0.5 * (b - a) / k); return b + (a - b) * t - k * t * (1 - t); };   // a rounded join
  let goldRough = 0.02;
  function matGold(q) {
    const d = q.d, ad = Math.abs(d);
    if (q.stub) { const eb = goldCorner(GOLDW - ad, q.seam, 0.9); if (eb > 0) q.h = Math.min(GOLDH, 0.9 * sst(0, 0.35, eb) + GOLDK * eb); return; }   // the neighbour's bar, for its shadow
    const side = GOLDW - ad;
    if (side < -0.6) return;
    const L = q.L, a = q.a, n = q.n, closed = q.end < 0 && (q.seg === 0 || q.seg === n - 1), OV = 0.9, GAP = 0.3;
    const mS = q.seg > 0 || closed || Q_ends0J, mE = q.seg < n - 1 || closed || Q_ends1J;
    const nb = Math.max(1, Math.round(L / 24)), bl = L / nb, jj = clamp(Math.floor(a / bl), 0, nb - 1), lo = jj * bl, hi = lo + bl;
    const mL = jj === 0 && mS, mR = jj === nb - 1 && mE;
    const eL = jj === 0 ? (mS ? q.seam : a + OV) : a - lo - GAP / 2, eR = jj === nb - 1 ? (mE ? q.seam : L - a + OV) : hi - a - GAP / 2;
    const left = eL < eR, id = (q.seg * 5 + jj + q.seed) % 977, x = q.x, y = q.y;
    // the cast edge is not quite true: a slight waver along it
    const eb = goldCorner(side, left ? eL : eR, (left ? mL : mR) ? 0.9 : 1.7) + 0.07 * (fbm(x * 0.7 + id, y * 0.7, 2) - 0.5);
    if (eb < -0.3) return;
    // planar sides off a steep foot, meeting the top in a tight round
    const sideH = 0.9 * sst(0, 0.35, eb) + GOLDK * eb;
    const cu = a - (lo + hi) / 2, cv = d, tw = GOLDW - GOLDH / GOLDK, tl = bl / 2 - GOLDH / GOLDK;
    // the top: crowned across its width, cast a little out of true, each bar sitting a hair out of level
    let top = GOLDH + 0.7 * (1 - (cv / GOLDW) ** 2) + 0.07 * (fbm(x * 0.22 + id * 1.7, y * 0.22, 2) - 0.5) + 0.02 * (hs(id, 3) - 0.5) * cv + 0.006 * (hs(id, 5) - 0.5) * cu;
    goldRough = 0.015;
    // the struck cartouche: a rounded oblong pressed a little down into the crown, with 999.9 standing in it; it sits a
    // little off-centre and its length varies, bar to bar
    const ch = Math.min(4.4 + 1.2 * hs(id, 9), tl - 1.6 - 0.9 * Math.abs(hs(id, 7) - 0.5) * 2), cw = tw - 1.1, rc = 0.7, cc = cu + (hs(id, 7) - 0.5) * 1.8;
    if (ch > 1.5) {
      const qx = Math.abs(cc) - ch + rc, qy = Math.abs(cv) - cw + rc, sd = hyp(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc;
      if (sd < 0.25) {
        const t = sst(0.25, -0.1, sd);
        top -= 0.1 * t;
        if (sd < -0.3) {
          const gh = Math.min(2.2, cw * 1.25), cs = gh / 5, gwid = cs * 3, pitch = gwid + cs * 1.1, tot = pitch * 5 - cs * 1.1;
          const ux = cc + tot / 2, ci = Math.floor(ux / pitch), lx = ux - ci * pitch, ly = cv + gh / 2;
          if (ci >= 0 && ci < 5 && lx < gwid && ly >= 0 && ly < gh) {
            const col = Math.floor(lx / cs), row = Math.floor(ly / cs), g = GOLDG[ci === 3 ? 1 : 0];
            if ((g >> (14 - row * 3 - col)) & 1) { const ex = Math.min(lx - col * cs, (col + 1) * cs - lx, ly - row * cs, (row + 1) * cs - ly); top += 0.035 * sst(-0.1, 0.25, ex); }
          }
        }
      }
    }
    // a rare ding in the top: a small dent, crisp in a mirror
    { const c = 3.1, gx = x / c + id * 0.37, gy = y / c, ix = Math.floor(gx), iy = Math.floor(gy);
      if (hs(ix * 3 + 7, iy * 5 + 1) < 0.1) { const dx = (gx - ix - 0.5) * c, dy = (gy - iy - 0.5) * c, r2 = (dx * dx + dy * dy) / 0.12; if (r2 < 1) top -= 0.07 * (1 - r2) * (1 - r2); } }
    const h = goldSmin(sideH, top, GOLDF);
    // purity differs a little from bar to bar: a slightly redder or greener gold
    const tv = (hs(id, 11) - 0.5) * 0.05;
    q.h = h; q.al = aa(eb + 0.08, q.k); q.r = GOLDT[0]; q.g = GOLDT[1] + tv; q.b = GOLDT[2] + tv * 0.4; q.mt = 1; q.sh = goldRough;
  }
  // gold's own metal shading: no diffuse at all, only the room mirrored and tinted. The room has hard edges: a wide window up
  // and to the left with glazing bars, a light ceiling overhead with a bright strip toward the window, dark walls, the sunlit
  // table on the window side, the table in the bar's own shadow on the far side and the black crease under the foot. The
  // tint deepens with the reflection's dimness (gold to gold): near-white in the window, orange-gold from the ceiling,
  // brown to near-black from the dark room
  const GOLDM = [0, 0, 0];
  function goldMetal(nx, ny, nz, cr, cg, cb, rough, ks, vis, ao) {
    const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, rh = hyp(rx, ry) || 1e-6, cA = rx * LX + ry * LY + rz * LZ;
    const el = Math.asin(clamp(rz, -1, 1)), cz = (rx * DX + ry * DY) / rh, az = Math.acos(clamp(cz, -1, 1)), sw = 0.025 + rough;
    const sd = (rx * DY - ry * DX) / rh;   // which side of the window's middle
    // the window: 12°–62° up, ±62° across, with a mullion down the middle and a transom across it
    let win = sst(0.21 - sw, 0.21 + sw, el) * (1 - sst(1.08 - sw, 1.08 + sw, el)) * (1 - sst(1.08 - sw, 1.08 + sw, az));
    win *= (1 - 0.92 * (1 - sst(0.03, 0.03 + sw, Math.abs(Math.asin(clamp(sd, -1, 1)))))) * (1 - 0.92 * (1 - sst(0.025, 0.025 + sw, Math.abs(el - 0.66))));
    // the ceiling: a plain light ceiling overhead, a brighter strip toward the window and a dim one away from it; the walls dark
    const hi = sst(1.47 - sw, 1.47 + sw, el), ceil = sst(1.08 - sw, 1.08 + sw, el) * (0.5 * hi + (1 - hi) * (0.18 + 0.85 * sst(0.1, 0.7, cA)));
    const wall = (1 - sst(1.08 - sw, 1.08 + sw, el)) * (0.05 + 0.08 * sst(-0.3, 0.9, cA));
    const room = Math.max(ceil + wall * (1 - win), 0) + 7 * win * vis;
    const ground = (0.03 + 0.24 * sst(0.1, 0.5, cz)) * (1 - 0.9 * sst(0.6, 0.9, -rz));
    const t = sst(-sw, sw, rz), e = (ground * (1 - t) + room * t) * (0.55 + 0.45 * ao);
    const p = clamp(1.58 + 0.52 * Math.log2(0.5 / Math.max(e, 0.01)), 1, 3.2), f = Math.pow(1 - nz, 5);
    const tr = Math.pow(cr, p), tg = Math.pow(cg, p), tb = Math.pow(cb, p);
    GOLDM[0] = (tr + (1 - tr) * f) * e; GOLDM[1] = (tg + (1 - tg) * f) * e; GOLDM[2] = (tb + (1 - tb) * f) * e;
    return GOLDM;
  }
  let Q_ends0J = false, Q_ends1J = false;

  // ---- Red Thread: the detective's evidence board. Red wool yarn, pulled taut and dead straight between map pins at every
  // corner and end, wound round the needle just under the head. It floats well above the board, so its shadow lies clear of
  // it as a second, darker line: thread and shadow together are what the eye reads.
  // The yarn is two plies of wool twisted together: matte (light soaks in and comes back saturated, so it is lit with
  // ropeLight), tonally uneven along its length from the twist, the fibres and the dye, and hairy at the edge. The pins are
  // moulded translucent plastic: a clear colour body with a small, sharp reflection of the window (laserLight).
  const RED = lin('#d81a2a'), LASER_PIN = lin('#d01424'), LASER_PALE = lin('#f2a0a0');
  const LASER_R = 1.75, LASER_ZT = 6.4, LASER_FZ = 1.9, LASER_RH = 4.6, LASER_ZC = 11.0;
  // one point of the yarn: s along it, d across it
  function laserYarn(q, s, d) {
    const sd = (q.seed % 997) * 0.713, ad = Math.abs(d);
    const w = LASER_R * (1 + 0.08 * (vn(s * 0.07 + sd, 3.1) - 0.5));   // spun by hand: a hair thicker here and there
    if (ad < w) {
      const u = d / w, hh = Math.sqrt(1 - u * u) * w;
      // the two plies, seen as slanted bands; a soft groove between them, filled with loose fibre
      const bp = s / 2.7 + u * 0.42 + sd + 0.6 * vn(s * 0.3 + sd, 7.7), k = Math.floor(bp) & 1, fb = bp - Math.floor(bp), crown = Math.sqrt(c01(1 - (2 * fb - 1) ** 2));
      const groove = Math.exp(-(Math.min(fb, 1 - fb) ** 2) / 0.012);
      // fibres in each ply lie the other way across it; the dye takes unevenly along the yarn
      const fa = s * 0.85 - u * w * 1.1, fib = vn(fa * 0.9 + k * 17 + sd, (s * 0.3 + u * w * 1.7) * 3.2), fib2 = vn(fa * 2.3 + 5, u * 6 + s * 0.8);
      const blot = fbm(s * 0.09 + sd * 3, 1.3 + k, 2);
      const g = (0.8 + 0.28 * fib + 0.1 * fib2) * (k ? 0.9 : 1) * (0.84 + 0.32 * blot) * (1 - 0.24 * groove) * (0.93 + 0.07 * crown);
      const fz = sst(0.55, 0.85, fib2) * (1 - groove);
      q.h = LASER_ZT + hh * 0.95 + 0.14 * w * (crown - 0.5) * Math.sqrt(1 - u * u) - 0.18 * groove + 0.05 * (fib - 0.5); q.lo = LASER_ZT - hh; q.al = aa(w - ad, q.k);
      const p = 0.1 * fz;   // loose fibre on the surface scatters a little paler
      q.r = (RED[0] + (LASER_PALE[0] - RED[0]) * p) * g; q.g = (RED[1] + (LASER_PALE[1] - RED[1]) * p) * g; q.b = (RED[2] + (LASER_PALE[2] - RED[2]) * p) * g;
      q.ks = 0.45 + 0.55 * fz; q.sh = 0; q.mt = 0; q.op = 1;   // ks: the fuzz standing proud here, for ropeLight; no gloss
      return true;
    }
    // the hairy edge: ragged, and loose fibres stand out of it and curl, thicker in some stretches than others
    const side = d < 0 ? -1 : 1, rag = w + 0.3 * vn(s * 1.6 + sd, side * 7 + 3) + 0.18 * vn(s * 4.1 + 2, side * 5 + sd), dens = 0.5 + 0.5 * vn(s * 0.06 + sd * 2, 1.7);
    let al = ad < rag ? 0.8 * c01((rag - ad) * 3) : 0, tip = 0;
    const si = Math.floor(s / 0.9), sdi = (q.seed >>> 3) & 255;
    for (let k = si - 2; k <= si + 1; k++) {
      if (hs(k + sdi, 11) > 0.62 * dens) continue;
      const fs = hs(k + sdi, 12) < 0.5 ? -1 : 1, s0 = (k + hs(k + sdi, 13)) * 0.9, an = (hs(k + sdi, 14) - 0.5) * 2.2, Lf = 0.5 + 1.4 * hs(k + sdi, 15);
      const ux = Math.sin(an), uy = fs * Math.cos(an), wx = s - s0, wy = d - fs * (w - 0.35), tr = wx * ux + wy * uy, tc = clamp(tr, 0, Lf);
      const pr = -wx * uy + wy * ux - 0.35 * tc * tc / Lf * (hs(k + sdi, 16) - 0.5), dist = hyp(tr - tc, pr);   // each fibre curls a little
      const a2 = c01(1 - dist / 0.15) * 0.85 * (1 - 0.45 * tc / Lf);
      if (a2 > al) { al = a2; tip = tc / Lf; }
    }
    if (al > 0.02) {
      const p = 0.15 + 0.35 * tip;   // a loose fibre is thin enough for light to come through it: paler toward its tip
      q.h = LASER_ZT + 0.5; q.lo = LASER_ZT - 0.3; q.al = al;
      q.r = RED[0] + (LASER_PALE[0] - RED[0]) * p; q.g = RED[1] + (LASER_PALE[1] - RED[1]) * p; q.b = RED[2] + (LASER_PALE[2] - RED[2]) * p; q.ks = 0.6; q.sh = 0; q.op = 0.25;
    }
    return false;
  }
  // light: wool takes it like rope (ropeLight); the pin heads (sh above 100) are moulded translucent plastic
  const LLO = [0, 0, 0], LE1 = [LY / LH, -LX / LH, 0], LE2 = [LE1[1] * LZ, -LE1[0] * LZ, LE1[0] * LY - LE1[1] * LX];
  function laserLight(nx, ny, nz, cr, cg, cb, ks, sh, vis, ao) {
    if (sh < 100) return ropeLight(nx, ny, nz, cr, cg, cb, ks, sh, vis, ao);
    const nl = nx * LX + ny * LY + nz * LZ, ndl = Math.max(0, nl), lit = AMB * ao + LD * ndl * vis;
    // the window, reflected: a small rectangle with crisp edges where the surface faces halfway to it
    const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, rl = rx * LX + ry * LY + rz * LZ;
    const u1 = rx * LE1[0] + ry * LE1[1], u2 = rx * LE2[0] + ry * LE2[1] + rz * LE2[2];
    const win = rl > 0 ? sst(0.11, 0.08, Math.abs(u1)) * sst(0.15, 0.115, Math.abs(u2)) * (Math.abs(u1) < 0.012 ? 0.75 : 1) * vis * 2.4 : 0;
    const f = 0.04 + 0.96 * Math.pow(1 - nz, 5), room = f * (0.12 + 0.2 * c01(rz)) * ao;   // the room, faintly, toward the rim
    // light that went in on the window side comes out on the far side, deep and saturated: the colour body
    const far = c01(-(nx * DX + ny * DY) * 1.6) * Math.pow(1 - nz, 0.5);
    const tr = 0.95 * far * (0.4 + 0.6 * vis);
    LLO[0] = cr * lit + cr * cr * tr * 1.4 + win + room; LLO[1] = cg * lit + cg * cg * tr + win + room; LLO[2] = cb * lit + cb * cb * tr + win + room;
    return LLO;
  }
  // At a three-way junction all three runs draw the same pin. Only one of them lets it cast its shadow, so the shadow is not
  // laid down three times over: the run that leaves the pin heading between 60° and 180° (exactly one of three hex edges).
  // That run also stands in for the other two threads under the head (at ±120° from its own), so their shadows run on to
  // the needle. laserDir: the way this run leaves the pin, worked out from the pixel's offset; null if not a junction end.
  function laserDir(q) {
    if (!q.jend || q.end < 0) return null;
    const last = q.end === 1, sg = last ? q.n - 1 : 0, a = last ? q.A[sg] - q.SL[sg] : q.A[sg], d = q.C[sg], r2 = q.px * q.px + q.py * q.py;
    if (r2 < 1e-8 || Math.abs(a * a + d * d - r2) > 0.05 * r2 + 0.01) return null;
    const sg2 = last ? -1 : 1;
    return [sg2 * (a * q.px + d * q.py) / r2, sg2 * (a * q.py - d * q.px) / r2];
  }
  function pin(q) {   // the map pin: a function of the offset from the pin only, so every run draws it the same
    const r = hyp(q.px, q.py);
    if (r >= LASER_RH + 0.3) return;
    const hh = Math.sqrt(c01(1 - (r / LASER_RH) ** 2)) * LASER_RH, cov = aa(LASER_RH - r, q.k);
    if (LASER_ZC + hh > q.h || q.al < 1) {
      // under the head the thread runs on to the needle: where it does, the span reaches down to it, so its shadow runs on too
      const dir = laserDir(q);
      let own = true, thr = q.al >= 0.5 && q.op === 1 && q.h > 0 && q.h < LASER_ZC ? q.lo : 1e9;
      if (dir) {
        own = mod(Math.atan2(dir[1], dir[0]) * 57.29578, 360); own = own >= 60 && own < 180; thr = 1e9;
        if (own) for (let k = 0; k < 3; k++) {
          const c = Math.cos(k * TAU / 3), sn = Math.sin(k * TAU / 3), ux = dir[0] * c - dir[1] * sn, uy = dir[0] * sn + dir[1] * c;
          const pr = Math.abs(-q.px * uy + q.py * ux);
          if (q.px * ux + q.py * uy > 0 && pr < LASER_R) thr = Math.min(thr, LASER_ZT - Math.sqrt(LASER_R * LASER_R - pr * pr));
        }
      }
      q.h = Math.max(q.h, LASER_ZC + hh); q.lo = r < 0.45 ? 0 : Math.min(LASER_ZC - hh, thr); q.al = Math.max(q.al, cov);   // lo 0 at the middle: the needle, seen only in the shadow
      q.r = LASER_PIN[0]; q.g = LASER_PIN[1]; q.b = LASER_PIN[2]; q.ks = 0; q.sh = 200; q.mt = 0; q.post = true; q.op = own ? 1 : 0;
    }
  }
  function matThread(q) {
    if (q.a > -0.2 && q.a < q.L + 0.2 && Math.abs(q.d) < LASER_R * 1.04 + LASER_FZ) laserYarn(q, q.s, q.d);
    if (q.pd < LASER_RH + 0.3) pin(q);
  }

  // ---- Lava: a braided lava flow running along the seams, seen from above, the whole board one slope (down the screen).
  // Reference: Charlie's picture of braided lava streams on a volcano's flank. The flow is open: its strands run on through
  // every bend and junction instead of closing up at each, so the walls read as one network. Each run is a bed of black,
  // rough basalt (cooled flow) carrying a braid of molten strands: a trunk that always holds the seam, and side strands that
  // peel off it at shallow angles, alternating from side to side like the bars of a braided river, wander out over the
  // tiles, run alongside and fall back in, or stop in a blunt cooled toe; now and then the trunk parts round a long dark
  // island. Strands taper where they split off upstream and keep their width where they merge downstream, so the braid shows
  // which way it runs. At a three-way junction every run lays out the same strands: the three trunks meet in one pool, and
  // side strands round each corner from one run into the next. At a free end the strands run on side by side under one
  // blunt, rounded front, like the snout of a flow. Colour, as in the picture: a red-orange rim at each strand's chilled
  // edge, a flat orange body under a thin skin streaked along the flow, and yellow in irregular patches and cracks where it
  // runs wide (temperature through Planck's law).
  // The melt's light ripples downstream: three baked layers whose opacities swing 120° apart sum exactly to a travelling
  // wave (Σ (½+½cos(ωt−2πi/3))(1+cos(φ−2πi/3)) = 3/2 + 3/4·cos(φ−ωt)); φ runs with height on the board (every vertex sits
  // on a multiple of 25, so the waves of runs that meet line up), so it always flows downhill.
  const LAVA_T0 = 850, LAVA_T1 = 1500, LAVA_LAM = 12.5, LAVA_RIP = 0.7, LAVA_RHO = 8;
  let LAVA_LUT = null;
  function lavaLUT() {   // kelvin → linear RGB: Planck (Wien) at 610/550/465 nm for the hue; radiance compressed (γ 0.3), as a film's exposure would
    if (LAVA_LUT) return LAVA_LUT;
    const c2 = 0.014388, L = [610e-9, 550e-9, 465e-9], Tr = 1400, ex = 2.3;
    LAVA_LUT = new Float32Array(257 * 3);
    for (let i = 0; i <= 256; i++) {
      const T = LAVA_T0 + (LAVA_T1 - LAVA_T0) * i / 256, raw = L.map((l) => Math.pow(L[0] / l, 5) * Math.exp(c2 / (L[0] * Tr) - c2 / (l * T))), sc = ex * Math.pow(raw[0], 0.3) / raw[0];
      for (let c = 0; c < 3; c++) LAVA_LUT[i * 3 + c] = raw[c] * sc;
    }
    return LAVA_LUT;
  }
  const LV_E = [0, 0, 0];
  function lavaGlow(T, w) {   // add w × the light of a surface at T kelvin to LV_E (fading out below LAVA_T0)
    if (w <= 0 || T <= LAVA_T0 - 120) return;
    const L = lavaLUT(), f = c01((T - LAVA_T0) / (LAVA_T1 - LAVA_T0)) * 256, i = Math.min(255, f | 0), u = f - i, k = w * c01((T - LAVA_T0 + 120) / 120);
    for (let c = 0; c < 3; c++) LV_E[c] += k * (L[i * 3 + c] * (1 - u) + L[i * 3 + 3 + c] * u);
  }
  const LV_ROCK = [0.017, 0.016, 0.017], LV_OX = [0.04, 0.012, 0.004], LV_MELT = [0.03, 0.015, 0.01];
  const lavaSmax = (a, b, k) => { const h = c01(0.5 + 0.5 * (a - b) / k); return b + (a - b) * h + k * h * (1 - h); };
  const LV_NL = 5, LV_AJ = 9, LV_FR = 5, LV_YM = 10;   // lanes (0 the trunk, 1–2 to the +d side, 3–4 to the −d side); a junction's own stretch; corner fillet; furthest out
  // ---- the run's plan, made once per run: where its bends fall on the filleted path, which way each edge runs downhill,
  // what each junction end must match, and the braid's stations (every 11–17 units, and at each bend)
  let LP = null;
  function lavaPlan(q) {
    const G = q.G;
    if (LP && LP.G === G && LP.seed === q.seed) return LP;
    const n = G.n, SL = G.SL, UX = G.UX, UY = G.UY, closed = G.closed, si = q.seed % 241;
    const tl = new Float64Array(n + 1), al = new Float64Array(n + 1);
    const fil = (j, a, b) => { const t = Math.abs(Math.atan2(UX[a] * UY[b] - UY[a] * UX[b], UX[a] * UX[b] + UY[a] * UY[b])); if (t < 1e-4) return; const tt = Math.min(LAVA_RHO * Math.tan(t / 2), SL[a] * 0.45, SL[b] * 0.45); tl[j] = tt; al[j] = tt / Math.tan(t / 2) * t; };
    for (let j = 1; j < n; j++) fil(j, j - 1, j);
    if (closed) { fil(0, n - 1, 0); tl[n] = tl[0]; al[n] = al[0]; }
    const SV = new Float64Array(n + 1);
    let S = 0;
    for (let i = 0; i < n; i++) { if (i > 0) { SV[i] = S + al[i] / 2; S += al[i]; } S += SL[i] - tl[i] - tl[i + 1]; }
    if (closed) { S += al[0]; SV[n] = S - al[0] / 2; SV[0] = SV[n] - S; } else SV[n] = S;
    const FL = []; for (let i = 0; i < n; i++) FL.push(UY[i] > 0.05 ? 1 : UY[i] < -0.05 ? -1 : UX[i] >= 0 ? 1 : -1);   // +1: downhill is toward +s
    // junction ends: the strands every run meeting there lays out the same way (trunk width; per corner, side strands at
    // these offsets), picked by the vertex (Q.VR) and the corner's direction
    const J = [null, null];
    if (!closed) for (let k = 0; k < 2; k++) {
      const E = G.ends[k];
      if (!E || !E.j) continue;
      const pk = Q.VR ? Q.VR[1 + k] : 0, sg = k ? n - 1 : 0, lx = UX[sg], ly = UY[sg], vh = (i, j) => hs((pk * 41 + i * 13 + 7) & 255, j);
      const side = [[], []];   // [−d side, +d side]: [offset, half-width] of each strand rounding that corner
      for (const D of E.dirs) {
        const cr = lx * D[1] - ly * D[0], bi = mod(Math.round(Math.atan2(E.uy + D[1], E.ux + D[0]) / (Math.PI / 3)), 6), h0 = vh(bi, 90), m = h0 < 0.4 ? 0 : h0 < 0.88 ? 1 : 2, list = side[cr > 0 ? 1 : 0];
        let off = 3.5 + 2.2 * vh(bi, 91);
        for (let i = 0; i < m && off < 9.6; i++) { list.push([off, 0.6 + 0.6 * vh(bi, 92 + i)]); off += 2.8 + 1.6 * vh(bi, 94 + i); }
      }
      J[k] = { pk, vx: E.vx, vy: E.vy, s: k ? S : 0, wc: 1.3 + 0.5 * vh(0, 97), side, dirs: E.dirs };
    }
    // the stations
    const P = [];
    // at a free end the strands run on to it side by side and stop together under one blunt, rounded front (in matLava)
    const fE = [!closed && !J[0], !closed && !J[1]];
    const a0 = J[0] ? LV_AJ : 7, a1 = J[1] ? S - LV_AJ : S - 7;
    const marks = [a0];
    for (let j = 1; j < n; j++) if (SV[j] > a0 + 6 && SV[j] < a1 - 6) marks.push(SV[j]);
    marks.push(a1);
    let m = 0;
    const rh = (j) => hs((m * 29 + si * 7 + 3) & 255, j);
    for (let t = 0; t + 1 < marks.length; t++) {
      const A = marks[t], B = marks[t + 1], c = Math.max(1, Math.round((B - A) / 16));
      for (let i = 0; i < c; i++) { const jt = i ? (rh(1) - 0.5) * 0.3 * (B - A) / c : 0; P.push({ s: A + (B - A) * i / c + jt, bend: !i && t > 0 }); m++; }
    }
    P.push({ s: a1, bend: false });
    // lanes at each station: y (offset), w (half-width; 0 where the lane is dry), and, for a strand that ends in a toe, toe = 1
    // (smooth in arc length, so neighbouring stations are alike and the strands run long and straight-ish, not in S-bends)
    const NS = P.length, sn = (v, f, j) => vn(v * f + si * 3.71, j * 7.3 + 0.5);
    for (let t = 0; t < NS; t++) {
      m = t * 3 + 11;
      const St = P[t], Y = new Float64Array(LV_NL), Wd = new Float64Array(LV_NL), toe = new Uint8Array(LV_NL), fix = (t === 0 && J[0]) || (t === NS - 1 && J[1]);
      if (fix) {
        const Jk = t === 0 ? J[0] : J[1];
        Y[0] = 0; Wd[0] = Jk.wc;
        for (let sd = 0; sd < 2; sd++) { const L = Jk.side[sd], g = sd ? 1 : -1, b = sd ? 1 : 3; for (let i = 0; i < 2; i++) if (L[i]) { Y[b + i] = g * L[i][0]; Wd[b + i] = L[i][1]; } }
      } else {
        const v = St.s;
        // the trunk: wide and hot, now and then split into two near-equal streams round a long island; thin rivulets peel
        // off it to either side, run out over the tiles, and fall back in or stop
        Y[0] = St.bend ? 0 : 1.6 * (2 * sn(v, 0.045, 1) - 1); Wd[0] = 1.3 + 1.7 * sn(v, 0.09, 2);
        // (the side strands alternate from side to side, like the bars of a braided river, so the flow meanders and
        // never swells into one lens or arrowhead on an edge)
        const alt = sn(v, 0.075, 3);
        for (let sd = 0; sd < 2; sd++) {
          const g = sd ? 1 : -1, b = sd ? 1 : 3;
          if (sd ? alt > 0.54 : alt < 0.46) {
            Y[b] = Y[0] + g * (Wd[0] + 1.7 + 3.4 * sn(v, 0.06, 5 + sd)); Wd[b] = 0.8 + 0.7 * sn(v, 0.11, 7 + sd);
            if (sn(v, 0.08, 9 + sd) > 0.68) { Y[b + 1] = Y[b] + g * (2.4 + 2.2 * sn(v, 0.06, 11 + sd)); Wd[b + 1] = 0.6 + 0.45 * sn(v, 0.12, 13 + sd); }
          }
        }
        for (let i = 1; i < LV_NL; i++) Y[i] = clamp(Y[i], -LV_YM, LV_YM);
        if (St.bend) for (let i = 0; i < LV_NL; i++) Y[i] = clamp(Y[i], -8.5, 8.5);
        for (let i = 1; i < LV_NL; i++) if (Wd[i] && Math.abs(Y[i]) > 5 && rh(12 + i) < 0.55) toe[i] = 1;
      }
      // a dry lane sits on the strand it will split from or merge into, so it peels off that one
      for (const b of [1, 3]) { if (!Wd[b]) Y[b] = Y[0]; if (!Wd[b + 1]) Y[b + 1] = Y[b]; }
      St.Y = Y; St.W = Wd; St.toe = toe; St.fix = !!fix;
    }
    if (closed && NS > 1) { const A = P[0], B = P[NS - 1]; B.Y = A.Y; B.W = A.W; B.toe = A.toe; }
    // islands: where the trunk swells into a sheet it parts round long, dark islands of crust (centre, half-length, where
    // across the trunk as a fraction of its width, half-width), so it runs as a braid of two streams for a while
    const IS = [];
    for (let v = a0 + 3 + 10 * hs((si * 3) & 255, 150), t = 0; v < a1 - 6; t++) {
      const h = (j) => hs((si * 11 + t * 23 + 5) & 255, j), hl = 5 + 5 * h(151);
      if (h(152) < 0.32 && v + hl < a1 - 2) IS.push([v + hl, hl, 0.5 * (h(153) - 0.5), 0.55 + 0.5 * h(154)]);
      v += 2 * hl + 8 + 16 * h(155);
    }
    LP = { G, seed: q.seed, S, SV, FL, J, P, n, closed, fE, IS, ep: (LP ? LP.ep : 0) + 1 };
    return LP;
  }
  const lavaFlow = (P, s) => { let i = 0; while (i + 1 < P.n && P.SV[i + 1] <= s) i++; return P.FL[i]; };
  // lane i at arc length s: its centre and half-width into LV_T (and, past a toe's end, how far past it)
  const LV_T = new Float64Array(3);
  function lavaLane(P, i, s) {
    const T = P.P, NS = T.length;
    LV_T[2] = 0;
    const k = s <= T[0].s || NS < 2 ? 0 : s >= T[NS - 1].s ? 1 : -1;
    if (k >= 0) {   // beyond the last station: run straight on to the end (to a toe, or back to a thread)
      const C = T[k ? NS - 1 : 0], ps = k ? s - P.S : -s;
      LV_T[0] = C.Y[i]; LV_T[1] = C.W[i];
      if (P.fE[k] && ps > 6) LV_T[1] = 0;   // (past a free end: cut off by the end's cap, in matLava)
      return;
    }
    let m = 0; while (m + 2 < NS && T[m + 1].s <= s) m++;
    const A = T[m], B = T[m + 1], L = B.s - A.s, u = (s - A.s) / L;
    // the centre: a cubic through the stations (Catmull-Rom; level at a junction's own stretch)
    const tg = (t) => { const C = T[t]; if (C.fix || t === 0 || t === NS - 1) return 0; return (T[t + 1].Y[i] - T[t - 1].Y[i]) / (T[t + 1].s - T[t - 1].s); };
    const ya = A.Y[i], yb = B.Y[i], ma = tg(m) * L, mb = tg(m + 1) * L, u2 = u * u, u3 = u2 * u;
    let y = (2 * u3 - 3 * u2 + 1) * ya + (u3 - 2 * u2 + u) * ma + (-2 * u3 + 3 * u2) * yb + (u3 - u2) * mb;
    const wa = A.W[i], wb = B.W[i];
    let w;
    if (wa > 0 && wb > 0) w = wa + (wb - wa) * u * u * (3 - 2 * u);
    else if (wa <= 0 && wb <= 0) w = 0;
    else {
      // a lane that is dry at one end: if that end is upstream it splits off there, thin, and swells downstream; if it is
      // downstream it keeps its width to the strand it merges into, or (a toe) stops short in a blunt end
      const dn = lavaFlow(P, (A.s + B.s) / 2) > 0, wetA = wa > 0, wp = wetA ? wa : wb, ud = wetA ? u : 1 - u;   // ud: how far from the wet end
      if (wetA !== dn) w = wp * Math.pow(c01((1 - ud) / 0.85), 0.6);   // the dry end is upstream: a split
      else if ((wetA ? A : B).toe[i]) {   // a toe: the strand runs on out where it was, and stops
        const yw = wetA ? ya : yb, e = (ud - 0.55) * L;
        y = yw + (y - yw) * 0.2 * c01(ud / 0.55);
        w = wp;
        if (e > 0) LV_T[2] = e;
      } else w = wp * sst(1, 0.86, ud);   // a merge
    }
    LV_T[0] = y; LV_T[1] = w;
  }
  // a junction end: within its own stretch, the trunk holds the seam and each corner's strands hold their offsets, rounding
  // the corner (a fillet of radius LV_FR between this run's arm and the next) up to the corner's bisector
  function lavaJunc(Jk, i, a) {
    if (i === 0) { LV_T[0] = 0; LV_T[1] = Jk.wc; LV_T[2] = 0; return true; }
    const sd = i < 3 ? 1 : 0, L = Jk.side[sd][(i - 1) % 2];
    if (!L) return false;
    const de = L[0], ac = (de + LV_FR) / Math.sqrt(3), off = a >= ac ? de : de + LV_FR - Math.sqrt(Math.max(0, LV_FR * LV_FR - (a - ac) * (a - ac)));
    LV_T[0] = sd ? off : -off; LV_T[1] = L[1]; LV_T[2] = 0;
    return true;
  }
  // everything about a cross-section that depends only on arc length (the lanes' centres, widths and margins, the seam
  // band's width, how far anything reaches to each side) is worked out once per eighth of a unit and kept, so each pixel
  // only measures itself against it. Row: count, reach +d, reach −d, band half-width, trunk centre (NaN: none), then lanes
  const LV_N = 4096, LV_ST = 5 + 4 * (LV_NL + 3), LV_TAG = new Int32Array(LV_N), LV_EPK = new Int32Array(LV_N), LV_R = new Float64Array(LV_N * LV_ST);
  const LV_MG = 0.95;   // the dark margin of chilled rock round every strand
  function lavaRow(P, s, o) {
    const sd = (P.seed % 997) * 0.731;
    let ns = 0, bP = 0, bN = 0;
    const J0 = P.J[0] && s < LV_AJ ? P.J[0] : null, J1 = P.J[1] && s > P.S - LV_AJ ? P.J[1] : null, Jk = J0 || J1;
    const lane = (i, v) => { if (Jk) { if (!lavaJunc(Jk, i, Jk === J0 ? v : P.S - v)) { LV_T[0] = 0; LV_T[1] = 0; LV_T[2] = 0; } } else lavaLane(P, i, v); };
    LV_R[o + 4] = NaN;
    for (let i = 0; i < LV_NL; i++) {
      lane(i, s - 0.6); const y1 = LV_T[0], w1 = LV_T[1]; lane(i, s + 0.6); const y2 = LV_T[0], w2 = LV_T[1]; lane(i, s);
      const w = LV_T[1], ds = LV_T[2];
      if (w < 0.05 || ds > w + LV_MG + 2) continue;
      const sl = w1 > 0 && w2 > 0 ? clamp((y2 - y1) / 1.2, -1.5, 1.5) : 0, st = Math.sqrt(1 + sl * sl), p = o + 5 + 4 * ns++;   // (measured across the seam, a slanting strand is wider)
      LV_R[p] = LV_T[0]; LV_R[p + 1] = w * st; LV_R[p + 2] = LV_MG * st; LV_R[p + 3] = ds;
      if (!i) LV_R[o + 4] = LV_T[0];
      bP = Math.max(bP, LV_T[0] + (w + LV_MG) * st); bN = Math.max(bN, -LV_T[0] + (w + LV_MG) * st);
      if (i || Jk) continue;
      for (const I of P.IS) {   // the trunk swells round an island and parts to pass it
        const u = (s - I[0]) / I[1];
        if (u <= -1 || u >= 1) continue;
        if (ns >= LV_NL + 3) break;
        const f = 1 - u * u, wi = I[3] * f * f, sw = 1 + 0.8 * I[3] * Math.sqrt(f), p2 = o + 5 + 4 * ns++;
        LV_R[p + 1] *= sw; LV_R[p2] = LV_T[0] + I[2] * w * sw; LV_R[p2 + 1] = -wi * st; LV_R[p2 + 2] = 0; LV_R[p2 + 3] = 0;
        bP = Math.max(bP, LV_T[0] + (w * sw + LV_MG) * st); bN = Math.max(bN, -LV_T[0] + (w * sw + LV_MG) * st);
      }
    }
    const jw = Jk ? 1 : P.J[0] && s < LV_AJ + 6 ? sst(LV_AJ + 6, LV_AJ, s) : P.J[1] && s > P.S - LV_AJ - 6 ? sst(LV_AJ + 6, LV_AJ, P.S - s) : 0;
    let band = (2.6 + 0.5 * (fbm(s * 0.11 + sd, 2.1, 2) - 0.5)) * (1 - jw) + 2.6 * jw;   // the seam's band of basalt, steady at a junction
    LV_R[o] = ns; LV_R[o + 1] = Math.max(band, bP); LV_R[o + 2] = Math.max(band, bN); LV_R[o + 3] = band;
  }
  function matLava(q) {
    const d = q.d, s = q.s, x = q.x, y = q.y;
    if (Math.abs(d) > 17) return;
    if (q.stub && q.seam > 3) return;   // deep in a neighbour's sector at a junction: that run draws it (and its shading), not this one
    const P = lavaPlan(q);
    const qs = Math.round(s * 8), sl = qs & (LV_N - 1), o = sl * LV_ST;
    if (LV_TAG[sl] !== qs || LV_EPK[sl] !== P.ep) { lavaRow(P, qs / 8, o); LV_TAG[sl] = qs; LV_EPK[sl] = P.ep; }
    const ns = LV_R[o], band = LV_R[o + 3], yT = LV_R[o + 4];
    if (d > LV_R[o + 1] + 2 || -d > LV_R[o + 2] + 2) return;
    const sd = (q.seed % 997) * 0.731;
    // texture coordinates: the run's own, but near a junction the junction's, so the runs that meet there match
    let wJ = 0, jx = 0, jy = 0, JN = null;
    for (const Jk of P.J) if (Jk) { const dx = x - Jk.vx, dy = y - Jk.vy, w = sst(16, 10, hyp(dx, dy)); if (w > wJ) { wJ = w; jx = dx + 37 * Jk.pk + 11; jy = dy + 23 * Jk.pk + 5; JN = Jk; } }
    const nz = (f, sc, ox, oy) => { const a = f(x * sc + ox + sd, y * sc + oy); return wJ <= 0 ? a : a + (f(jx * sc + ox, jy * sc + oy) - a) * wJ; };
    const f2 = (u, v) => fbm(u, v, 2);
    // ragged, notched edges
    const rf = nz(f2, 0.75, 0, 0), rag = 0.42 * (rf - 0.5) - 0.25 * sst(0.64, 0.78, rf);
    // the strands (a point's depth into the lava is the smooth union of its depth into each, so where they meet they pool),
    // and the bed of basalt they run in: the seam's band, a margin round every strand, and between the trunk and each side
    // strand a web of rock, so the braid's islands are dark (each web ends with its strand, its front sloping back to the trunk)
    let best = -9, rock = band > 0 ? band - Math.abs(d) : -9, toe = 0;
    let hole = 9;
    for (let i = 0, p = o + 5; i < ns; i++, p += 4) {
      const Y = LV_R[p], w = LV_R[p + 1], m = LV_R[p + 2], ds = LV_R[p + 3];
      if (w < 0) { hole = Math.min(hole, Math.abs(d - Y) + w - 0.5 * rag); continue; }   // an island
      const r = hyp(ds, d - Y), v = w - r + rag * Math.min(1, w * 1.5);
      if (ds > 0 && v > -0.5) toe = Math.max(toe, c01(1 - ds / (w + 1)));
      best = i ? lavaSmax(best, v, 0.9) : v;
      rock = lavaSmax(rock, w + m - r, 1.2);
      if (Y === yT || yT !== yT) continue;
      const lo = Math.min(Y, yT), hi = Math.max(Y, yT), web = Math.min(Math.min(d - lo, hi - d) + 0.9 * w + 0.5 * m, w + m - ds + 0.7 * Math.abs(d - Y));
      rock = lavaSmax(rock, web, 1.2);
    }
    if (hole < 9) best = -lavaSmax(-best, -hole, 0.4);
    if (JN) {   // at a junction: the pool where the trunks meet, and the other runs' trunks running into it
      const dx = x - JN.vx, dy = y - JN.vy;
      let jv = JN.wc * 1.2 - hyp(dx, dy);
      for (const D of JN.dirs) { const t = Math.max(0, dx * D[0] + dy * D[1]); if (t < LV_AJ + 4) jv = Math.max(jv, JN.wc - hyp(dx - D[0] * t, dy - D[1] * t)); }
      best = lavaSmax(best, jv + rag * 0.9, 0.9); rock = lavaSmax(rock, jv + LV_MG, 1.2);
    }
    let bed = rock + 1.1 * rag;
    const ps = P.fE[0] && s < 0.5 ? -s : P.fE[1] && s > P.S - 0.5 ? s - P.S : -9;
    if (ps > -1) {   // a free end: one blunt, rounded front over everything (a squarish ellipse), the melt kept inside its rim
      const bp = LV_R[o + 1], bn = LV_R[o + 2], hw = (bp + bn) / 2, md = (bp - bn) / 2, ce = Math.min(hw, 3.4), ee = Math.max(0, ps + 0.4) / ce, dd = Math.abs(d - md) / hw;
      const cap = hw * (1 - Math.pow(Math.pow(ee, 2.6) + Math.pow(dd, 2.6), 1 / 2.6));
      bed = Math.min(bed, cap + 0.9 * rag); best = Math.min(best, cap - 1.1 + 0.6 * rag);
    }
    if (bed < -0.5) return;
    LV_E[0] = LV_E[1] = LV_E[2] = 0;
    q.u = 0; q.v = 0;
    // the basalt: rough at two scales, glassy in facets, scorched brown beside the lava
    const n1 = nz(f2, 0.65, 0, 0), n2 = nz(vn, 2.4, 3, 0);
    const near = sst(-1.2, 0, best);
    let h = (1.3 + 0.4 * n1 + 0.16 * (n2 - 0.5)) * Math.sqrt(c01(bed / 1.3)) + 0.15;
    const g = 0.35 + 1.4 * n1, ox = near * near * 0.6;
    let cr = (LV_ROCK[0] + LV_OX[0] * ox) * g, cg = (LV_ROCK[1] + LV_OX[1] * ox) * g, cb = (LV_ROCK[2] + LV_OX[2] * ox) * g;
    let ks = 0.14, sh = 26;
    if (n2 > 0.74 && near < 0.5) { ks = 0.5; sh = 120; }   // a glassy facet catching the window
    // the chilled margin of each strand: dull red, darkening into the rock
    const mg = c01(1 + best / 0.2);
    if (mg > 0) lavaGlow(900 + 120 * mg, 0.45 * mg * mg);
    // the melt: not a tube lit down its middle but a flat, moving surface: a thin orange skin, chilled dark red at the
    // ragged edge, drawn out along the flow into darker streaks and torn by bright yellow cracks (more of them where the
    // stream is wide and stretching). Along the run the texture is stretched along the flow; near a junction it is the
    // junction's own, the same for every run that meets there
    const a = sst(-0.1, 0.14, best);
    if (a > 0) {
      const body = c01(best / 0.7), wide = c01((best - 1.5) / 1.2);
      const fl = (sc, sx, ox, oc) => { const r = fbm(s * sc * sx + sd + ox, d * sc, oc); return wJ <= 0 ? r : r + (fbm(jx * sc + ox, jy * sc, oc) - r) * wJ; };
      const skin = sst(0.5, 0.72, fl(1.0, 0.18, 5, 1)), rdg = 1 - Math.abs(2 * fl(1.25, 0.3, 19, 2) - 1), rd2 = 1 - Math.abs(2 * fl(2.1, 0.45, 41, 1) - 1);
      const crack = Math.max(sst(0.8, 0.94, rdg), 0.7 * sst(0.86, 0.97, rd2)) * body * (0.35 + 0.65 * wide);
      // (as in Charlie's drawing: a red-orange rim, a flat orange body, and yellow in irregular patches where it runs wide)
      const rim = c01(best / 0.5), yp = sst(0.5, 0.66, fl(0.55, 0.3, 61, 1) + 0.3 * c01((best - 0.7) / 1.4)) * c01((best - 0.45) / 0.5);
      let T = 1000 + 190 * rim - 70 * skin * rim * (1 - yp) + 230 * Math.max(yp, crack) - 150 * toe;   // (a toe runs cooler)
      lavaGlow(T, a);
      h = h * (1 - a) + (1.2 + 0.1 * skin * (1 - crack)) * a;
      cr = cr * (1 - a) + LV_MELT[0] * a; cg = cg * (1 - a) + LV_MELT[1] * a; cb = cb * (1 - a) + LV_MELT[2] * a;
      ks = ks * (1 - a) + 0.12 * a; sh = a > 0.5 ? 60 : sh;
      q.u = TAU * (y / LAVA_LAM + 1.1 * nz(vn, 0.08, 0, 0.3)); q.v = LAVA_RIP * a * (0.3 + 0.7 * body) * (0.6 + 0.4 * crack);
    }
    q.h = h; q.al = aa(bed, q.k * 1.8); q.r = cr; q.g = cg; q.b = cb; q.ks = ks; q.sh = sh;
    q.er = LV_E[0]; q.eg = LV_E[1]; q.eb = LV_E[2];
  }
  // lava: its extra layers, baked with the run. The heat it throws on the tiles round it (a blurred copy of its light), and the
  // three ripple layers that make the melt's skin flow downstream.
  function lavaLayers(b, W, Hh, k, out, it) {
    const { OWN, AL, ER, EG, EB, UU, VV, GH, BL, T1 } = b, N = W * Hh, layers = [], rad = Math.round(it.glow * k * 0.5);
    const BG = new Float32Array(N);
    for (let p = 0; p < N; p++) GH[p] = OWN[p] & 1 ? ER[p] : 0;
    boxBlur(GH, BL, T1, W, Hh, rad);
    for (let p = 0; p < N; p++) GH[p] = OWN[p] & 1 ? EG[p] : 0;
    boxBlur(GH, BG, T1, W, Hh, rad);
    const ga = new Uint8ClampedArray(N * 4);
    for (let p = 0; p < N; p++) {
      if (OWN[p] === 2) continue;
      const hide = 1 - 0.95 * AL[p], r = BL[p] * 6.5 * hide, g = BG[p] * 6.5 * hide;
      if (r < 0.004) continue;
      const o = p * 4; ga[o] = 255; ga[o + 1] = 255 * c01(g / r * 0.85 + 0.05); ga[o + 2] = 255 * c01(g / r * 0.2); ga[o + 3] = 255 * c01(r * 1.05);
    }
    layers.push({ url: bmpURL(ga, W, Hh), blend: 'screen' });
    // the ripples: the melt's light, swelling and fading by ±M/2 (M = q.v of it) in bands that travel downstream. In sRGB that is
    // S0 ± A·cos(φ−ωt) about the static look S0. Layer i adds Δi = Q·(1+cos(φ−2πi/3)) by screen, so its colour is Δi/(1−base); with
    // opacities ½ + ½·m·cos(ωt−2πi/3) the three add 1.5Q + 0.75·m·Q·cos(φ−ωt). So Q = A/0.75, and the base image keeps S0 − 1.5Q.
    const mv = (p) => OWN[p] & 1 && AL[p] > 0 && VV[p] > 0;
    let i0 = W, i1 = -1, j0 = Hh, j1 = -1;   // the ripple layers cover only the channel's box
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) if (mv(j * W + i)) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
    if (i1 < 0) return layers;
    const w2 = i1 - i0 + 1, h2 = j1 - j0 + 1, R = [0, 1, 2].map(() => new Uint8ClampedArray(w2 * h2 * 4)), E3 = [ER, EG, EB], c = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const untone = (y) => (y < 0.82 ? y : 0.82 - 0.18 * Math.log(Math.max(1e-3, 1 - (y - 0.82) / 0.18)));
    for (let p = 0; p < N; p++) {
      if (!mv(p)) continue;
      const o = p * 4, o2 = (((p / W) | 0) - j0) * w2 * 4 + ((p % W) - i0) * 4, ph = UU[p], a = 255 * AL[p];
      for (let ch = 0; ch < 3; ch++) {
        const S0 = out[o + ch] / 255, full = untone(lin1(S0)), M = E3[ch][p] * VV[p];
        const A = Math.min((toS(full + 0.5 * M) - toS(Math.max(0, full - 0.5 * M))) / 510, S0 / 2, 1.5 * (1 - S0)), Q = A / 0.75, bs = S0 - 1.5 * Q;
        out[o + ch] = Math.round(bs * 255);
        for (let i = 0; i < 3; i++) c[i][ch] = bs > 0.996 ? 0 : c01(Q * (1 + Math.cos(ph - TAU * i / 3)) / (1 - bs));
      }
      for (let i = 0; i < 3; i++) { const L = R[i]; L[o2] = 255 * c[i][0]; L[o2 + 1] = 255 * c[i][1]; L[o2 + 2] = 255 * c[i][2]; L[o2 + 3] = a; }
    }
    for (let i = 0; i < 3; i++) layers.push({ url: bmpURL(R[i], w2, h2), blend: 'screen', wave: i, box: [i0 / k, j0 / k, w2 / k, h2 / k] });
    return layers;
  }
  // lava: how a ripple layer fades: opacity ½ + ½·m·cos(2πt/T − 2πi/3). Under Reduce Motion it flows more slowly and less deeply.
  function lavaAnim(L, still) {
    if (L.wave === undefined) return null;
    const T = still ? 10 : 5, m = still ? 0.45 : 1, op = (j) => (0.5 + 0.5 * m * Math.cos(TAU * j / 12)).toFixed(3), vals = [];
    for (let j = 0; j <= 12; j++) vals.push(op(j));
    return { values: vals.join(';'), dur: T + 's', begin: (-(T - T * L.wave / 3)).toFixed(2) + 's', op: op(-4 * L.wave) };
  }

  // ---- Velvet Rope: a plush crimson velvet sleeve over a soft twisted core, hanging in a clear sag between polished brass
  // stanchions (a ball finial on a cup, a domed base), its ends crimped into short brass ferrules whose hooks clip under the
  // finials. From straight above the sag shows in the shading near the ends and in the shadow, which swings in toward the
  // rope mid-span. Proportions: a 50-long edge, so the rope is kept slim and the brass small, and the span reads as a long
  // hanging rope rather than a stubby bolster. At a three-way junction the ground and the ropes are split by sector like any
  // run (part stays on), so each shadow falls once; the brass round the post is drawn whole and identically by every run.
  const VELV = lin('#7c0a20'), BRASS = [0.9, 0.58, 0.13];
  // (board units: a wall edge is 50 long)
  const VR = 3.6, VSAG = 4.6, VBR = 2.9, VBASE = 6.0, VFL = 2.6;      // rope radius, sag mid-span, finial radius, base radius, ferrule length
  const VZA = 8.4, VBZ = VZA + 1.9, VCUP = VZA - 0.6;                 // the hooks' height; the finial's centre; its cup's underside
  const VHK = 0.6, VF0 = VBR + 0.9, VF1 = VF0 + VFL, VFR = VR + 0.3;  // hook rod radius; ferrule from VF0 to VF1 along the rope; its radius
  function velvetTop(q, cov, h, lo) {   // seen from above the highest surface wins; a faint edge never takes over a solid one
    if (cov <= 0) return false;
    const a = q.al, win = a <= 0 || (cov > 0.5 && a <= 0.5) || (h > q.h && (cov > 0.5 || a <= 0.5));
    q.al = Math.max(a, cov);
    if (win) { q.h = h; q.lo = lo; }
    return win;
  }
  function velvetBrass(q, sh, g) { q.r = BRASS[0] * g; q.g = BRASS[1] * g; q.b = BRASS[2] * g; q.mt = 1; q.sh = sh; q.ks = 0; }
  // where brass turns its face sideways (the finial's edge, the base in the cup's lee, a ferrule's flanks) it mirrors the
  // brass and shade beside it, not the bright room: a dark brown line, which also outlines each post on yellow tiles
  function velvetDeep(q) { q.mt = 0; q.r = BRASS[0] * 0.09; q.g = BRASS[1] * 0.08; q.b = BRASS[2] * 0.07; q.ks = 0.25; q.sh = 30; }
  function stanchion(q) {
    const r = hyp(q.px, q.py), k = q.k;
    if (r > VBASE + 0.5) return;
    // the base: a polished dome on the tiles, steep enough at its foot to mirror the dim room, a bead round its rim, lightly scuffed
    const u = r / VBASE, bead = 0.5 * Math.sqrt(c01(1 - ((r - VBASE + 0.5) / 0.5) ** 2));
    const hb = Math.max(0.2 + 2.2 * Math.pow(c01(1 - u * u), 0.85), bead) + 0.03 * (vn(q.px * 1.8 + 50, q.py * 1.8) - 0.5);
    if (velvetTop(q, aa(VBASE - r, k), hb, 0)) { velvetBrass(q, 60, 0.8 + 0.06 * vn(q.px * 1.3, q.py * 1.3 + 9)); if (r < VBR + 0.5) velvetDeep(q); }
    // the ball finial, on a cup over the shaft (the shaft and cup only show in the shadow)
    if (r < VBR + 0.4) { const hh = Math.sqrt(c01(1 - (r / VBR) ** 2)) * VBR * 0.85; if (velvetTop(q, aa(VBR - r, k), VBZ + hh, r < 1.3 ? 0 : VCUP)) { velvetBrass(q, 110, 1); if (r > VBR - 0.35) velvetDeep(q); } }
  }
  // the panel swatch's wall is short (about 30 a side, not 50): draw the whole line there at 0.6 size, so it keeps its proportions
  function matVelvet(q) {
    if (q.k < 3) return velvetRun(q);
    const vs = 0.6, k0 = q.k;
    q.d /= vs; q.a /= vs; q.L /= vs; q.s /= vs; q.pd /= vs; q.px /= vs; q.py /= vs; q.k = k0 * vs;
    velvetRun(q);
    q.k = k0; q.h *= vs; q.lo *= vs;
  }
  function velvetRun(q) {
    const d = q.d, ad = Math.abs(d), k = q.k, L = q.seg >= 0 ? q.L : q.SL[0], a = q.a;
    if (a > -1 && a < L + 1 && ad < VFR + 0.5) {
      // the rope hangs from the ferrule noses: a catenary (a parabola is close enough) between them
      const ea = Math.min(a, L - a), t = c01((a - VF0) / (L - 2 * VF0)), z = VZA - VSAG * 4 * t * (1 - t);
      // the hook: a short brass rod from under the finial into the ferrule's nose
      if (ea > VBR - 0.6 && ea < VF0 + 0.6 && ad < VHK + 0.4) {
        const hh = Math.sqrt(c01(1 - (d / VHK) ** 2)) * VHK, zh = VZA + 0.2;
        if (velvetTop(q, aa(VHK - ad, k) * aa(ea - VBR + 0.6, k), zh + hh, zh - hh)) velvetBrass(q, 300, 0.96);
      }
      // the ferrule: a short brass cup crimped on the rope end, domed nose, one turned groove, a lip where the velvet goes in
      if (ea > VF0 - 0.3 && ea < VF1 + 0.3) {
        let rad = VFR;
        const nose = ea - VF0, nl = 0.8;
        if (nose < nl) rad *= Math.sqrt(c01(1 - ((nl - nose) / nl) ** 2)) * 0.55 + 0.45 * c01(nose / nl + 0.35);
        const gv = (ea - VF0 - VFL * 0.5) / 0.3; if (Math.abs(gv) < 1) rad -= 0.3 * (1 - gv * gv);
        if (ea > VF1 - 0.4) rad += 0.15;
        const cov = aa(rad - ad, k) * aa(VF1 - ea, k) * aa(nose, k);
        if (cov > 0) { const hh = Math.sqrt(c01(1 - (d / rad) ** 2)) * rad; if (velvetTop(q, cov, z + hh, z - hh)) { velvetBrass(q, Math.abs(gv) < 1 ? 40 : 140, Math.abs(gv) < 1 ? 0.75 : 1); if (nose < 0.3 || ad > rad - 0.25) velvetDeep(q); } }
      }
      // the rope: velvet over a stuffed core, pinched where the ferrule grips it and bunched just past, never quite even
      if (ea > VF1 - 0.4) {
        const s = q.seg >= 0 ? q.s : a, pin = Math.exp(-(((ea - VF1) / 1.0) ** 2)), bunch = Math.exp(-(((ea - VF1 - 1.8) / 1.2) ** 2));
        const R = VR * (1 - 0.08 * pin + 0.05 * bunch + 0.05 * (vn(s * 0.07 + 11, q.seed % 37) - 0.5));
        if (ad < R + 0.4) {
          const c = clamp(d / R, -1, 1), hh = Math.sqrt(c01(1 - c * c)) * R, ang = Math.asin(c);
          const crush = fbm(s * 0.11 + 3.1, ang * 1.1 + q.seed % 31, 2), grain = vn(q.x * 1.6, q.y * 1.6) - 0.5;
          // the twisted core shows through as a faint spiral; the sleeve creases a little along its length
          const spiral = Math.sin((s / 7 + ang / TAU) * TAU), crease = vn(s * 0.08 + 7, ang * 0.7);
          const h = z + hh * (1 + 0.06 * spiral - 0.05 * sst(0.62, 0.85, crease)) + 0.03 * grain;
          if (velvetTop(q, aa(R - ad, k * 0.65), h, z - hh)) {
            const g = 0.9 + 0.16 * (crush - 0.5) + 0.07 * grain;
            q.r = VELV[0] * g; q.g = VELV[1] * g; q.b = VELV[2] * g; q.mt = 2; q.ks = 1.0 + 0.4 * (crush - 0.5) + 0.12 * pin; q.sh = 10;
          }
        }
      }
    }
    if (q.pd < VBASE + 0.5) stanchion(q);
    // brass round a post (base, finial, every rope's hook and ferrule) is drawn whole by each run that reaches it
    if (q.al > 0 && q.mt !== 2 && q.pd < VBASE + 0.6) q.post = true;
  }

  // ---- Washi Tape: a coordinated set of five kozo-paper masking tapes in sky, cobalt, mint, lavender and blue-violet, each dyed in
  // the body, printed in white (raindrops, seigaiha waves, a fine grid, little dots) or gold foil (stars), and ruled with a
  // fine deeper line along each slit edge. Each run is laid from one roll of the set, so neighbouring walls differ;
  // each edge is one hand-torn piece, overlapping at the corners. Each piece is a translucent paper layer (cloudy formation,
  // long paler fibres); pieces laid later sit on top, and what lies under a piece is seen through it filtered twice and
  // softened by its scatter, so corners deepen and the colours of two tapes mix where runs meet. The light bodies glow on
  // dark tiles; the ruled lines, the deeper overlaps and the paper's lift shadow hold them on light ones.
  // [body, ruled line, print]: sky with white raindrops, cobalt with white seigaiha, mint with a white grid, lavender with
  // white dots, and blue-violet with gold-foil stars; the lines are each body's own deep tone
  const FSET = [['#8ec6ee', '#2a5fb4', '#ffffff'], ['#6f98de', '#243f96', '#f4f8ff'], ['#86d2bd', '#13605e', '#ffffff'], ['#aba6ea', '#3f3a9c', '#ffffff'], ['#5f83d2', '#22357f', '#e2c06a']];
  const FTAPES = FSET.map(([b, e, p], i) => {
    const B = lin(b);
    return { B, E: lin(e), PC: lin(p), T: B.map((v) => 0.82 * Math.sqrt(v)), foil: i === 4 };
  });
  const fieldCV = new Float64Array(64), fieldA = new Float64Array(64), fieldC = new Float64Array(64), fieldT = new Float64Array(64);
  // the print of tape `kd` at (u along, c across): coverage 0..1, edges softened over `sf`
  function fieldPrint(kd, u, c, o, sf) {
    const st = (d) => c01(0.5 + d / sf);
    if (kd === 0) {   // raindrops, tips pointing across the tape, scattered loosely
      const P = 3.9, col = Math.floor(u / P);
      let best = -9;
      for (let dc = -1; dc <= 1; dc++) for (let rr = -1; rr <= 1; rr++) {
        const cc = col + dc, h1 = hs(cc * 13 + rr * 7 + o, 31), h2 = hs(cc * 5 + rr * 11 + o, 32), h3 = hs(cc * 3 + rr * 17 + o, 33);
        if (h3 < 0.2) continue;
        const x = u - (cc + 0.2 + 0.6 * h1 + (rr & 1) * 0.5) * P, y = c - (rr * 3.3 + (h2 - 0.5) * 1.2), R = 0.62 + 0.22 * h3;
        best = Math.max(best, y > 0 ? R - Math.hypot(x, y) : Math.min(R * (1 + y / (2.6 * R)) - Math.abs(x), y + 2.6 * R) * 0.8);
      }
      return st(best);
    }
    if (kd === 1) {   // seigaiha: rows of overlapping fans of concentric arcs, the lower row in front
      const P = 5.2, R = P / 2, dy = P / 4, j1 = Math.floor((c + R) / dy);
      for (let j = j1; j > j1 - 5; j--) {
        const sh = (j & 1) * P / 2, cx = Math.round((u - sh) / P) * P + sh, d = Math.hypot(u - cx, c - j * dy);
        if (d < R) { const rg = Math.abs(fr(d / (R / 2.5) + 0.5) - 0.5) * R / 2.5; return st(0.2 - rg) * (d > R * 0.2 ? 1 : 0.7); }
      }
      return 0;
    }
    if (kd === 2) {   // a fine grid, every fourth line a little heavier
      const g = 1.8, ga = Math.abs(fr(u / g + 0.5) - 0.5) * g, gc = Math.abs(fr(c / g + 0.5) - 0.5) * g;
      const wa = Math.round(u / g) % 4 ? 0.09 : 0.16, wc = Math.round(c / g) % 4 ? 0.09 : 0.16;
      return Math.max(st(wa - ga), st(wc - gc));
    }
    if (kd === 3) {   // little dots on a half-drop lattice
      const P = 2.9, col = Math.round(u / P);
      let best = -9;
      for (let dc = -1; dc <= 1; dc++) { const cc = col + dc, sh = (cc & 1) * 1.25, cy = Math.round((c - sh) / 2.5) * 2.5 + sh; best = Math.max(best, 0.5 - Math.hypot(u - cc * P, c - cy)); }
      return st(best);
    }
    // gold-foil stars, scattered, each its own size and turn
    const P = 4.6, col = Math.floor(u / P);
    let best = -9;
    for (let dc = -1; dc <= 1; dc++) for (let rr = 0; rr <= 1; rr++) {
      const cc = col + dc, h1 = hs(cc * 13 + rr * 7 + o, 41), h2 = hs(cc * 5 + rr * 11 + o, 42), h3 = hs(cc * 3 + rr * 17 + o, 43);
      const x = u - (cc + 0.15 + 0.7 * h1 + rr * 0.5) * P, y = c - ((rr ? 2.2 : -2.2) + (h2 - 0.5) * 1.4), R = 0.8 + 0.4 * h3;
      const an = Math.atan2(y, x) + h1 * 6.3, rad = R * (0.45 + 0.55 * Math.pow(Math.abs(Math.cos(an * 2.5)), 3));
      best = Math.max(best, (rad - Math.hypot(x, y)) * 0.7);
    }
    return st(best);
  }
  function matWashi(q) {
    const hw = 5.9, n = q.n, kd = q.VR ? q.VR[0] : q.seed % 5, TP = FTAPES[kd];
    let any = 0, foil = 0;
    // pass 1: where each piece lies, and how much paper is there
    for (let i = 0; i < n; i++) {
      fieldCV[i] = 0;
      const sd = (q.seed * 7 + i * 131) >>> 0, j1 = hs(sd, 1), j2 = hs(sd, 2), j3 = hs(sd, 3), j4 = hs(sd, 4);
      const rot = (j1 - 0.5) * 0.03, cs = Math.cos(rot), sn = Math.sin(rot), a0 = q.A[i], c0 = q.C[i] - (j2 - 0.5) * 0.8;
      const a = a0 * cs + c0 * sn, c = -a0 * sn + c0 * cs, L = q.SL[i], ac = Math.abs(c);
      if (ac > hw + 0.4) continue;
      // past a bend the end is torn well beyond the corner, as a hand-laid piece is; at a junction or a free end, less far
      // (the torn tip, fringe included, must stay inside the run's reach)
      const e0 = (i > 0 ? 6 + 1.8 * j3 : Q_ends0J ? 4.4 + 1.2 * j3 : 3.6 + 1.2 * j3), e1 = (i < n - 1 ? 6 + 1.8 * j4 : Q_ends1J ? 4.4 + 1.2 * j4 : 3.6 + 1.2 * j4), o = sd % 211;
      // hand-torn ends: a slanting line, ragged at two scales
      const near0 = a < L / 2, te = near0 ? a + e0 + 0.5 * c * (j3 - 0.5) + 2.6 * (fbm(c * 0.26 + o, 3.3, 3) - 0.5) + 0.7 * (vn(c * 1.6 + o, 8.1) - 0.5)
        : L + e1 - a + 0.5 * c * (j4 - 0.5) + 2.6 * (fbm(c * 0.26 + o, 7.7, 3) - 0.5) + 0.7 * (vn(c * 1.6 + o, 2.9) - 0.5);
      if (te < -2.2) continue;
      fieldA[i] = a; fieldC[i] = c; fieldT[i] = te;
      fieldCV[i] = aa(hw - ac + 0.07 * (vn(a * 2.3 + o, c) - 0.5), q.k * 1.3);
      any = 1;
    }
    if (!any) return;
    // pass 2: composite, bottom piece first
    let A = 0, r = 0, g = 0, b = 0, lay = 0, lift = 0, crease = 0;
    for (let i = 0; i < n; i++) {
      const cov = fieldCV[i];
      if (cov <= 0) continue;
      let above = 0; for (let j = i + 1; j < n; j++) above = Math.max(above, fieldCV[j] * c01(fieldT[j] + 0.5));
      const sd = (q.seed * 7 + i * 131) >>> 0, o = sd % 211, a = fieldA[i], c = fieldC[i], te = fieldT[i], L = q.SL[i];
      // now and then a torn corner lifts off the tile, and a small tented wrinkle runs in from an edge (not under another piece)
      let li = 0, ci = 0;
      if (te > -0.6 && above < 0.3 && hs(sd, 6) < 0.45) {
        const atEnd = hs(sd, 7) < 0.5, sg = hs(sd, 8) < 0.5 ? -1 : 1, Rl = 4 + 2.5 * hs(sd, 9), dd = te + (hw - sg * c);
        if ((atEnd ? a > L / 2 : a < L / 2) && dd < Rl) li = 1.3 * Math.pow(1 - dd / Rl, 1.6) * c01(cov);
      }
      if (above < 0.3 && hs(sd, 10) < 0.4) {
        const sg = hs(sd, 11) < 0.5 ? -1 : 1, th = 1.2 + 0.7 * hs(sd, 12), ax = L * (0.2 + 0.6 * hs(sd, 13)), ct = Math.cos(th), st = Math.sin(th);
        const wa = a - ax, wc = c - sg * hw, along = sg * (-wa * ct - wc * st), dl = -wa * st + wc * ct, len = 4 + 4 * hs(sd, 14);
        if (along > -0.5 && along < len) ci = 0.2 * Math.exp(-dl * dl / 0.3) * sst(len, len * 0.4, along) * cov;
      }
      lift = Math.max(lift, li); crease = Math.max(crease, ci);
      // off the tile there is air under the paper instead of adhesive, so it scatters more: whiter and less see-through
      const air = Math.max(sst(0.03, 0.5, li), sst(0.02, 0.12, ci));
      // the paper: cloudy formation and long kozo fibres lying mostly along the tape
      const form = fbm(a * 0.22 + o, c * 0.22, 2);
      const f1 = Math.pow(1 - Math.abs(2 * vn(a * 0.16 + c * 0.05 + o, c * 1.5 - a * 0.035) - 1), 14);
      const f2 = Math.pow(1 - Math.abs(2 * vn(a * 0.2 - c * 0.1 + 31, c * 1.9 + a * 0.09 + o) - 1), 16);
      const fib = Math.min(1, f1 + f2 * 0.8), grain = vn(a * 3.1 + o, c * 3.1);
      let pa, pr, pg, pb;
      if (te >= 0) {
        pa = cov * clamp(0.86 + 0.12 * (form - 0.5) + 0.1 * fib, 0.74, 0.97) * (0.8 + 0.2 * sst(0, 0.9, te));
        pa += (cov - pa) * 0.6 * air;
        const w = 0.95 + 0.06 * (grain - 0.5) + 0.06 * fib - 0.04 * (form - 0.5) + 0.05 * air;
        // the cut slit edge is compressed by the blade and holds a little more dye: a faint darker hairline
        const wd = w * (1 - 0.2 * sst(0.7, 0.1, hw - Math.abs(c)));
        pr = TP.B[0] * wd; pg = TP.B[1] * wd; pb = TP.B[2] * wd;
        // the print, its laydown a little uneven and thinning where the paper is torn, softened when seen through a piece
        // above: a fine deeper line ruled just inside each slit edge, then the motif in white ink or gold foil
        const ink = sst(-0.1, 0.5, te) * (1 - 0.3 * above), sf = 0.2 + 1.1 * above, lay8 = 0.82 + 0.2 * vn(a * 0.9 + o, c * 0.9);
        const me = c01(0.5 + (0.5 - Math.abs(hw - Math.abs(c) - 0.68)) / sf) * ink * (0.88 + 0.1 * lay8);
        if (me > 0) { pr += (TP.E[0] * w - pr) * me; pg += (TP.E[1] * w - pg) * me; pb += (TP.E[2] * w - pb) * me; pa += (cov - pa) * 0.6 * me; }
        const mw = (TP.foil ? 0.95 : 0.8) * fieldPrint(kd, a + hs(sd, 5) * 40, c, o, sf) * lay8 * ink * c01((hw - Math.abs(c) - 1.5) / 0.2 + 0.5);
        if (mw > 0) { pr += (TP.PC[0] * w - pr) * mw; pg += (TP.PC[1] * w - pg) * mw; pb += (TP.PC[2] * w - pb) * mw; pa += (cov - pa) * 0.6 * mw; if (TP.foil) foil = Math.max(foil, mw * (1 - above)); }
      } else {
        // the torn fringe: loose fibres pulled out past the tear, paler than the sheet and unprinted
        const wisp = Math.pow(1 - Math.abs(2 * vn(c * 2.2 + o, a * 0.45) - 1), 5);
        pa = cov * wisp * 0.85 * sst(-2.2, -0.2, te);
        if (pa < 0.01) continue;
        pr = TP.B[0] * 1.1; pg = TP.B[1] * 1.1; pb = TP.B[2] * 1.1;
      }
      r = pr * pa + r * (1 - pa) * TP.T[0]; g = pg * pa + g * (1 - pa) * TP.T[1]; b = pb * pa + b * (1 - pa) * TP.T[2]; A = pa + A * (1 - pa);
      if (te >= 0) lay++;
    }
    if (A <= 0.003) return;
    q.al = c01(A); q.r = r / A; q.g = g / A; q.b = b / A;
    q.h = 0.2 + 0.08 * Math.max(0, lay - 1) + lift + crease;
    if (lift > 0.06) q.lo = q.h - 0.08;
    // gold foil is a metal leaf: it catches the window where the matte paper does not
    q.ks = 0.02 + 0.55 * foil; q.sh = 6 + 34 * foil; q.op = lift > 0.06 ? 0.55 : 0.32;
  }

  // =====================================================================================================
  const ITEMS = {
    picket: { mat: matPicket, mode: 'mitre', posts: 1, postR: 18, reach: 18, hmax: 14.7, sha: 0.56, pen: 0.7, aoa: 0.75, nrm: true, pvo: [0, 3.5] },
    brick: { mat: matBrick, mode: 'mitre', reach: 5.0, hmax: 6.4 },
    hedge: { mat: matHedge, mode: 'round', rho: 7, reach: 8.4, hmax: 9.4, vary: 4 },
    rope: { mat: matRope, shade: ropeLight, mode: 'round', rho: 7, reach: 7.4, hmax: 9.8, sha: 0.52, pen: 1.4, aoa: 0.58, rechain: 1 },
    ice: { mat: matIce, prep: icePrep, mode: 'round', rho: 4, reach: 9.8, hmax: 2.6, sha: 0.65, aoa: 1.0 },
    gold: { mat: matGold, mode: 'mitre', reach: 6.6, hmax: 4.9, metal: goldMetal, sha: 0.62, rechain: true },
    laser: { mat: matThread, shade: laserLight, mode: 'mitre', posts: 1, postR: 4.9, reach: 3.9, hmax: 15.6, part: false, sha: 0.65, pen: 0.4 },
    lava: { mat: matLava, mode: 'round', rho: LAVA_RHO, reach: 14, hmax: 2.9, emissive: true, glow: 6, layers: lavaLayers, anim: lavaAnim, vary: 8, rechain: true },
    velvet: { mat: matVelvet, mode: 'mitre', posts: 1, postR: 6.0, reach: 4.4, hmax: 13.2, sha: 0.6 },
    field: { mat: matWashi, mode: 'mitre', reach: 7.8, hmax: 1.6, part: false, sha: 0.75, vary: 5 },
  };

  // ---------- one run: normalised (a run and its reverse are the same), cached by shape and by what meets its ends ----------
  const CACHE = new Map(), STAT = {};
  function runKey(id, pts0, ctx, k) {
    let pts = pts0.map((p) => p.slice()), c = [ctx[0], ctx[1]];
    const closed = pts.length > 2 && hyp(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.05;
    const a0 = pts[0], a1 = pts[pts.length - 1];
    if (!closed && (a1[0] < a0[0] - 0.05 || (Math.abs(a1[0] - a0[0]) <= 0.05 && a1[1] < a0[1]))) { pts.reverse(); c = [c[1], c[0]]; }
    const ox = pts[0][0], oy = pts[0][1];
    pts = pts.map((p) => [p[0] - ox, p[1] - oy]);
    const ck = (dirs) => (dirs || []).map((d) => Math.round(Math.atan2(d[1], d[0]) * 57.3 / 5) * 5).sort((x, y) => x - y).join('/');
    let key = id + '|' + k + '|' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(';') + '|' + ck(c[0]) + '|' + ck(c[1]);
    // hedge: opt-in `vary: n`: n looks per shape, picked by where the run and each of its junction vertices sit on the board
    // (a vertex's pick is the same for every run meeting there), handed to the material as Q.VR = [run, end 0, end 1]
    let vr = null;
    const IT = ITEMS[id];
    if (IT && IT.vary) {
      const vh = (x, y) => strHash(Math.round(x) + ',' + Math.round(y)) % IT.vary, pe = pts[pts.length - 1];
      vr = [vh(ox + pe[0] * 0.5 + 0.3, oy + pe[1] * 0.5 + 0.7), c[0] && c[0].length ? vh(ox, oy) : 0, c[1] && c[1].length ? vh(ox + pe[0], oy + pe[1]) : 0];
      key += '|v' + vr.join('.');
    }
    return { id, key, pts, c, closed, ox, oy, k, vr };
  }
  function bakeKey(R) {
    let C = CACHE.get(R.key);
    if (!C) {
      const t0 = performance.now(), it = ITEMS[R.id];
      Q_ends0J = !!(R.c[0] && R.c[0].length); Q_ends1J = !!(R.c[1] && R.c[1].length);
      Q.VR = R.vr || null;   // hedge: see runKey's `vary`
      C = bake(it, R.pts, R.closed ? null : R.c, R.k, R.closed, strHash(R.key) % 100000);
      CACHE.set(R.key, C);
      const st = STAT[R.id] || (STAT[R.id] = { n: 0, ms: 0 }); st.n++; st.ms += performance.now() - t0;
    }
    return { url: C.url, layers: C.layers, anim: ITEMS[R.id].anim, x: R.ox + C.x, y: R.oy + C.y, w: C.w, h: C.h };
  }
  const runImage = (id, pts, ctx, k) => bakeKey(runKey(id, pts, ctx, k));
  // the twelve single-edge walls (3 directions, each end free or a junction) are the commonest new walls: bake them in idle time
  const ric = (f) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(() => f({ timeRemaining: () => 8 }), 120));
  const warmed = new Set();
  function prewarm(id) {
    if (warmed.has(id)) return; warmed.add(id);
    const jobs = [];
    for (const deg of [30, 90, 150]) {
      const a = deg * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], rot = (v, t) => [v[0] * Math.cos(t) - v[1] * Math.sin(t), v[0] * Math.sin(t) + v[1] * Math.cos(t)];
      const pts = [[0, 0], [50 * u[0], 50 * u[1]]], j0 = [rot(u, 2.0944), rot(u, -2.0944)], m = [-u[0], -u[1]], j1 = [rot(m, 2.0944), rot(m, -2.0944)];
      for (const c of [[[], []], [j0, []], [[], j1], [j0, j1]]) jobs.push(runKey(id, pts, c, K));
    }
    const step = (dl) => { while (jobs.length && (dl.timeRemaining() > 6 || dl.didTimeout)) { const R = jobs.shift(); if (!CACHE.has(R.key)) bakeKey(R); if (dl.didTimeout) break; } if (jobs.length) ric(step); };
    ric(step);
  }

  // ---------- the hook: queue this run; once the board's runs are all in, work out the junctions and draw ----------
  let pend = [], sched = false, HREF = null;
  const f2 = (v) => (Math.round(v * 100) / 100).toString();
  function place(g, im, H, fade) {
    const mk = H.mk;
    g.append(mk('image', { href: im.url, x: f2(im.x), y: f2(im.y), width: f2(im.w), height: f2(im.h), preserveAspectRatio: 'none', style: fade ? 'animation:mfade .35s ease-out' : '' }));
    if (im.layers) for (const L of im.layers) {   // lava: an item's extra layers, each optionally fading on a loop
      const A = im.anim && im.anim(L, H.still());
      const bx = L.box || [0, 0, im.w, im.h];   // a layer may cover only part of the run's image (box: x, y, w, h from its corner)
      const li = mk('image', { href: L.url, x: f2(im.x + bx[0]), y: f2(im.y + bx[1]), width: f2(bx[2]), height: f2(bx[3]), preserveAspectRatio: 'none', opacity: A ? A.op : 1, style: 'pointer-events:none' + (L.blend ? ';mix-blend-mode:' + L.blend : '') });
      if (A) li.append(mk('animate', { attributeName: 'opacity', values: A.values, dur: A.dur, begin: A.begin, repeatCount: 'indefinite' }));
      g.append(li);
    }
  }
  // rope: an opt-in (ITEMS.<id>.rechain) for walls that must be one continuous thing. The game chains its runs by rounded
  // coordinates, and now and then splits a run at an ordinary bend, or runs one straight through a three-way junction. This
  // re-chains the board's runs with the same tolerance the junctions use here: a run breaks only where three walls meet or
  // one stops. Each new run is drawn into the <g> of one of the runs it was made from, an old one if it has one (so a run
  // that grows by a new wall doesn't fade out and back in).
  function rechain(runs) {
    const vk = (p) => Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2), segs = [], adj = new Map(), P = new Map();
    for (const r of runs) for (let i = 0; i + 1 < r.p.length; i++) {
      const a = vk(r.p[i]), b = vk(r.p[i + 1]);
      if (a === b) continue;
      if (!P.has(a)) P.set(a, r.p[i]); if (!P.has(b)) P.set(b, r.p[i + 1]);
      segs.push({ a, b, r });
    }
    segs.forEach((s, i) => { for (const k of [s.a, s.b]) { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(i); } });
    const used = new Uint8Array(segs.length), out = [];
    const starts = [...adj.keys()].sort((a, b) => (adj.get(a).length === 2) - (adj.get(b).length === 2));
    for (const s0 of starts) for (;;) {
      let k = s0, i = adj.get(k).find((j) => !used[j]);
      if (i == null) break;
      const p = [P.get(k)], isNew = (r) => !!(r.g.classList && r.g.classList.contains('new'));
      let src = segs[i].r;
      for (;;) { used[i] = 1; const sg = segs[i]; if (isNew(src) && !isNew(sg.r)) src = sg.r; k = sg.a === k ? sg.b : sg.a; p.push(P.get(k)); if (adj.get(k).length !== 2) break; i = adj.get(k).find((j) => !used[j]); if (i == null) break; }
      out.push({ g: src.g, p, id: src.id, H: src.H });
    }
    return out;
  }
  const BUDGET = 45;   // ms of baking per frame; walls beyond it are baked over the next frames and fade in
  let later = [], laterT = 0;
  function flush() {
    sched = false;
    const t0 = performance.now(), runs = pend; pend = [];
    const live = runs.filter((r) => r.g.isConnected);
    let use = live.length ? live : runs;
    if (use.length && ITEMS[use[0].id] && ITEMS[use[0].id].rechain) use = rechain(use);   // rope: opt-in, see rechain()
    const vkey = (x, y) => Math.round(x * 2) + ',' + Math.round(y * 2), vmap = new Map();
    for (const r of use) {
      const p = r.p, n = p.length - 1, closed = hyp(p[0][0] - p[n][0], p[0][1] - p[n][1]) < 0.05;
      r.closed = closed; if (closed) continue;
      const u0 = [p[1][0] - p[0][0], p[1][1] - p[0][1]], u1 = [p[n - 1][0] - p[n][0], p[n - 1][1] - p[n][1]], l0 = hyp(u0[0], u0[1]) || 1, l1 = hyp(u1[0], u1[1]) || 1;
      r.d0 = [u0[0] / l0, u0[1] / l0]; r.d1 = [u1[0] / l1, u1[1] / l1];
      for (const [pt, dd, w] of [[p[0], r.d0, 0], [p[n], r.d1, 1]]) { const kk = vkey(pt[0], pt[1]); if (!vmap.has(kk)) vmap.set(kk, []); vmap.get(kk).push({ r, w, dd }); }
    }
    const miss = [];
    later = later.filter((r) => r.g.isConnected);
    for (const r of use) {
      const p = r.p, n = p.length - 1;
      const ctx = r.closed ? [[], []] : [0, 1].map((w) => (vmap.get(vkey(p[w ? n : 0][0], p[w ? n : 0][1])) || []).filter((o) => !(o.r === r && o.w === w)).map((o) => o.dd));
      r.R = runKey(r.id, p, ctx, K);
      if (CACHE.has(r.R.key)) put(r, false); else miss.push(r);
    }
    for (const r of miss) { if (performance.now() - t0 < BUDGET) put(r, false); else later.push(r); }
    if (later.length && !laterT) laterT = requestAnimationFrame(drain);
    if (use.length) prewarm(use[0].id);
    if (typeof location !== 'undefined' && /mtest=/.test(location.search) && document.body) { document.body.dataset.wallms = (performance.now() - t0).toFixed(1); document.body.dataset.wallprof = JSON.stringify(PROF, (k, v) => (typeof v === 'number' ? Math.round(v) : v)); document.body.dataset.wallstat = JSON.stringify(STAT, (k, v) => (typeof v === 'number' ? Math.round(v) : v)); }
  }
  function put(r, fade) { try { place(r.g, bakeKey(r.R), r.H, fade); } catch (e) { console.error('walls skin', e); } }
  function drain() {
    laterT = 0; const t0 = performance.now();
    while (later.length && performance.now() - t0 < 14) { const r = later.shift(); if (r.g.isConnected) put(r, true); }
    if (later.length) laterT = requestAnimationFrame(drain);
    else if (/mtest=/.test(location.search)) document.body.dataset.wallstat = JSON.stringify(STAT, (k, v) => (typeof v === 'number' ? Math.round(v) : v));
  }
  function wall(id) {
    return {
      wall(g, pts, H) {
        if (!pts || pts.length < 4) return;
        const p = []; for (let i = 0; i + 1 < pts.length; i += 2) p.push([+pts[i], +pts[i + 1]]);
        pend.push({ g, p, id, H }); HREF = H;
        if (!sched) { sched = true; queueMicrotask(flush); }
      },
    };
  }
  // the panel swatch: a short wall bent the way the board bends, at full material scale
  const PV = new Map();
  function preview(id) {
    return (H) => {
      let u = PV.get(id);
      if (!u) {
        const t0 = performance.now(), o = ITEMS[id].pvo || [0, 0];   // picket: pvo nudges the swatch's wall, for a wall that stands up out of its run
        const pts = [[-12, 15.5], [6.2, 5], [6.2, -15.5]].map((p) => [(p[0] + o[0]) * PS, (p[1] + o[1]) * PS]);
        const im0 = runImage(id, pts, [[], []], KP * PS), im = Object.assign({}, im0, { x: im0.x / PS, y: im0.y / PS, w: im0.w / PS, h: im0.h / PS });
        u = `<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"><image href="${im.url}" x="${f2(im.x)}" y="${f2(im.y)}" width="${f2(im.w)}" height="${f2(im.h)}" preserveAspectRatio="none"/>${(im.layers || []).map((L) => { const A = im.anim && im.anim(L, true), bx = (L.box || [0, 0, im0.w, im0.h]).map((v) => v / PS); return `<image href="${L.url}" x="${f2(im.x + bx[0])}" y="${f2(im.y + bx[1])}" width="${f2(bx[2])}" height="${f2(bx[3])}" preserveAspectRatio="none" opacity="${A ? A.op : 1}" style="mix-blend-mode:${L.blend || 'normal'}"/>`; }).join('')}</svg>`;
        PV.set(id, u); (STAT[id] || (STAT[id] = { n: 0, ms: 0 })).preview = performance.now() - t0;
      }
      return u;
    };
  }
  const items = {};
  for (const id of Object.keys(ITEMS)) items[id] = { walls: wall(id), preview: preview(id) };
  return {
    k: 'walls',
    build(H) { noiseTable(); },
    items,
    _stat: STAT, _prof: PROF,
  };
})());
