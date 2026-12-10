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
    B = { HH: F(), LO: F(), AL: F(), CR: F(), CG: F(), CB: F(), KS: F(), SH: F(), ER: F(), EG: F(), EB: F(), OP: F(), DD: F(), GH: F(), BL: F(), T1: F(), MT: new Uint8Array(CAP), OWN: new Uint8Array(CAP) };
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
    h: 0, lo: 0, al: 0, r: 0, g: 0, b: 0, ks: 0, sh: 10, mt: 0, er: 0, eg: 0, eb: 0, op: 1, post: false };
  function reset() { Q.h = 0; Q.lo = 0; Q.al = 0; Q.r = Q.g = Q.b = 0; Q.ks = 0; Q.sh = 10; Q.mt = 0; Q.er = Q.eg = Q.eb = 0; Q.op = 1; Q.post = false; }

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
    const posts = it.posts ? pts.slice(0, closed ? n : n + 1) : [];
    // the image's extent, in board units
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    const reach = Math.max(it.reach, it.postR || 0), sl = it.hmax / TANE + 1.2, gr = (it.glow || 0) + 2.4;
    x0 -= reach + gr; y0 -= reach + gr; x1 += reach + Math.max(gr, sl * -DX + 1); y1 += reach + Math.max(gr, sl * -DY + 1);
    const W = Math.ceil((x1 - x0) * k), Hh = Math.ceil((y1 - y0) * k), N = W * Hh, b = bufs(N);
    const { HH, LO, AL, CR, CG, CB, KS, SH, ER, EG, EB, OP, DD, GH, BL, T1, MT, OWN } = b;
    HH.fill(0, 0, N); LO.fill(0, 0, N); AL.fill(0, 0, N); OWN.fill(0, 0, N); OP.fill(0, 0, N);
    if (it.emissive) { ER.fill(0, 0, N); EG.fill(0, 0, N); EB.fill(0, 0, N); }
    Q.n = n; Q.tot = tot; Q.SL = SL; Q.seed = seedKey; Q.k = k;
    Q.ends = ends;   // rope: what meets each end (read-only), for a material that draws something at a junction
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
      }
    }
    const tA = performance.now();
    // ---- ambient occlusion: how much stands up round each point ----
    for (let p = 0; p < N; p++) GH[p] = LO[p] > 1.2 ? HH[p] * 0.12 : HH[p] * (OP[p] > 0.5 ? 1 : OP[p] * 2);
    boxBlur(GH, BL, T1, W, Hh, Math.max(1, Math.round(1.6 * k)));
    // ---- pass 2: light ----
    const out = new Uint8ClampedArray(N * 4), dt = 0.42, sdx = DX * k * dt, sdy = DY * k * dt;
    const hmax = it.hmax, PEN = it.pen || 1, SHI = it.sha || SHA, AOI = it.aoa || AOA;   // rope: aoa, an opt-in ground occlusion strength for tall round walls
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
        const hc = HH[p], hl = i > 0 && AL[p - 1] > 0 ? HH[p - 1] : hc, hr = i < W - 1 && AL[p + 1] > 0 ? HH[p + 1] : hc;
        const hu = j > 0 && AL[p - W] > 0 ? HH[p - W] : hc, hd = j < Hh - 1 && AL[p + W] > 0 ? HH[p + W] : hc;
        let nx = -(hr - hl) * k * 0.5, ny = -(hd - hu) * k * 0.5, nz = 1; const nl = Math.sqrt(nx * nx + ny * ny + 1); nx /= nl; ny /= nl; nz /= nl;
        const vis = march(i, j, hc + 0.06), ao = 1 - 0.55 * c01((BL[p] - hc) / 3.2);
        const ndl = Math.max(0, nx * LX + ny * LY + nz * LZ), mt = MT[p];
        const cr = CR[p], cg = CG[p], cb = CB[p];
        if (mt === 1) {   // metal: the room reflected, tinted by the metal
          const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, e = env(rx, ry, rz, SH[p], vis) * (0.55 + 0.45 * ao), f = Math.pow(1 - nz, 5);
          R = (cr + (1 - cr) * f) * e; G = (cg + (1 - cg) * f) * e; Bc = (cb + (1 - cb) * f) * e;
          R += cr * 0.08 * ndl * vis; G += cg * 0.08 * ndl * vis; Bc += cb * 0.08 * ndl * vis;
        } else if (mt === 2) {   // velvet: the pile catches light at grazing angles, so the rims glow and the middle is dark
          const sheen = Math.pow(1 - nz, 1.6) * KS[p], lit = AMB * ao + LD * Math.pow(ndl, 1.4) * vis * 0.8, sl2 = 0.35 + 0.85 * Math.sqrt(ndl) * vis;
          R = cr * lit * 0.7 + sheen * (cr * 3.2 + 0.07) * sl2;
          G = cg * lit * 0.7 + sheen * (cg * 3.2 + 0.016) * sl2;
          Bc = cb * lit * 0.7 + sheen * (cb * 3.2 + 0.03) * sl2;
        } else if (mt === 3) {   // ice: frost and bubbles scatter; clear ice shows what is under it; the rim reflects and refracts
          const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, f = 0.03 + 0.97 * Math.pow(1 - nz, 4), rim = sst(0.22, 0.8, 1 - nz);
          const lit = AMB * ao + LD * ndl * vis, e = env(rx, ry, rz, SH[p], vis);
          const rl = 0.12 + 0.6 * ndl * vis;   // the rim: refracting the room, pale where it faces the window
          R = cr * lit * (1 - rim) + rim * rl * 0.42 + f * e * 0.8; G = cg * lit * (1 - rim) + rim * rl * 0.7 + f * e * 0.92; Bc = cb * lit * (1 - rim) + rim * rl * 0.95 + f * e;
          const hv = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), sp = KS[p] * Math.pow(hv, SH[p]) * vis * 3;
          R += sp; G += sp; Bc += sp;
          AL[p] = Math.max(al, rim * 0.85, Math.min(1, f * 1.2), Math.min(1, sp));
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
    const res = { url: bmpURL(out, W, Hh), x: x0, y: y0, w: W / k, h: Hh / k };
    PROF.mat += tA - T0; PROF.light += tB - tA; PROF.px += N; PROF.enc += performance.now() - tB;
    // ---- the glow that lava throws on everything round it, as its own layer ----
    if (it.emissive) {
      const ga = new Uint8ClampedArray(N * 4);
      for (let p = 0; p < N; p++) GH[p] = OWN[p] & 1 ? ER[p] : 0;
      boxBlur(GH, BL, T1, W, Hh, Math.round(it.glow * k * 0.5));
      for (let p = 0; p < N; p++) GH[p] = OWN[p] & 1 ? EG[p] : 0;
      const BG = new Float32Array(N); boxBlur(GH, BG, T1, W, Hh, Math.round(it.glow * k * 0.5));
      for (let p = 0; p < N; p++) {
        if (OWN[p] === 2) continue;
        const hide = 1 - 0.9 * AL[p] * c01(1 - ER[p] * 3), r = BL[p] * 3.4 * hide + ER[p] * 0.5, g = BG[p] * 3.4 * hide + EG[p] * 0.5, m = Math.max(r, g);
        if (m < 0.004) continue;
        const a = c01(m * 1.1), o = p * 4;
        ga[o] = 255; ga[o + 1] = 255 * c01(g / m * 0.9 + 0.02); ga[o + 2] = 255 * c01(g / m * 0.25); ga[o + 3] = a * 255;
      }
      res.glow = bmpURL(ga, W, Hh);
    }
    return res;
  }

  // =====================================================================================================
  //  THE MATERIALS
  // =====================================================================================================
  const aa = (sd, k) => c01(0.5 + sd * k);   // coverage from a signed distance (positive inside)
  const bodyR = (q) => (q.e > 0 && !q.jend ? hyp(q.e, q.d) : Math.abs(q.d));

  // ---- Picket Fence: white-painted pickets nailed alternately either side of the rails (a shadowbox fence), square posts with pyramid caps
  const PAINT = lin('#f3f1ea'), WOOD = lin('#8c7a63');
  function picketPost(q) {   // a square post, its pyramid cap axis-aligned on screen, so every run that reaches it draws it the same
    const ax = Math.abs(q.px), ay = Math.abs(q.py), m = Math.max(ax, ay), hc = 3.6;
    if (m > hc + 0.4) return false;
    const cov = aa(hc - m, q.k), h = 9.3 + 1.15 * (1 - m / hc) - 0.35 * sst(hc - 0.35, hc, m);
    if (cov <= 0 || h < q.h) return false;
    const w = 0.95 + 0.06 * (vn(q.px * 0.7 + 40, q.py * 9) - 0.5) - 0.12 * sst(0.62, 0.8, fbm(q.px * 1.3 + 9, q.py * 1.3, 2)) * sst(hc - 1, hc, m);
    q.h = h; q.al = Math.max(q.al, cov); q.r = PAINT[0] * w; q.g = PAINT[1] * w; q.b = PAINT[2] * w * 0.98; q.ks = 0.12; q.sh = 24; q.post = true;
    return true;
  }
  function matPicket(q) {
    const d = q.d, a = q.a, L = q.L;
    if (Math.abs(d) < 4.6 && a > -0.5 && a < L + 0.5) {
      // two rails, one above the other: one strip from above
      const rw = 1.7, rc = aa(rw - Math.abs(d), q.k);
      if (rc > 0) { const g = 0.93 + 0.05 * vn(q.s * 0.35, d * 5) + 0.03 * vn(q.s * 3, d * 12); q.h = 5.9 + 0.25 * Math.sqrt(c01(1 - (d / rw) ** 2)); q.al = rc; q.r = PAINT[0] * g; q.g = PAINT[1] * g; q.b = PAINT[2] * g; q.ks = 0.08; q.sh = 20; }
      // pickets, spaced evenly between the posts, alternating sides
      const clr = 3.3, av = L - 2 * clr, nP = Math.max(1, Math.round(av / 5.6)), sp = av / nP, u = a - clr, jj = Math.floor(u / sp);
      if (jj >= 0 && jj < nP) {
        const pw = 3.6, lu = u - jj * sp - (sp - pw) / 2, side = ((jj + (q.seg & 1)) & 1) ? 1 : -1, dc = side * (rw + 1.33), th = 1.33;
        const cu = aa(Math.min(lu, pw - lu), q.k), cv = aa(th - Math.abs(d - dc), q.k), cov = cu * cv;
        if (cov > 0) {
          const ridge = 1 - Math.abs(lu - pw / 2) / (pw / 2), h = 7.0 + 2.1 * c01(ridge) - 0.12 * ((d - dc) / th) ** 2;
          if (h > q.h || q.al < 1) {
            const id = q.seg * 31 + jj, wear = sst(0.6, 0.78, fbm(q.x * 1.1 + id * 3.1, q.y * 1.1, 2)) * sst(0.55, 0.15, ridge) * 0.85;
            const g = 0.92 + 0.07 * vn(lu * 0.6 + id * 7, d * 9) + 0.04 * (hs(id, 3) - 0.5);
            const col = [PAINT[0] * g, PAINT[1] * g, PAINT[2] * g * 0.985];
            q.h = Math.max(q.h, h); q.al = Math.max(q.al, cov);
            q.r = col[0] + (WOOD[0] - col[0]) * wear; q.g = col[1] + (WOOD[1] - col[1]) * wear; q.b = col[2] + (WOOD[2] - col[2]) * wear; q.ks = 0.1 * (1 - wear); q.sh = 22;
          }
        }
      }
    }
    if (q.pd < 4) picketPost(q);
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

  // ---- Hedge: clipped box hedge, small glossy leaves in two layers over a dark interior
  const LEAF = ['#3c6d29', '#477c31', '#538a37', '#2f5d22', '#5f9439', '#6e9f3c', '#426f2b'].map(lin), DEEP = lin('#14240e'), NEWG = lin('#8db54a');
  function matHedge(q) {
    const hw = 6.0, r = bodyR(q), x = q.x, y = q.y, hT = 7.2;
    if (r > hw + 1.2) return;
    const canopy = (rr) => (rr < hw ? hT * Math.pow(c01(1 - (rr / hw) ** 4), 0.5) : 0);
    const hb = canopy(Math.min(r, hw * 0.985)) + 0.45 * (fbm(x * 0.35, y * 0.35, 2) - 0.5);
    let best = -1, br = 0, bg = 0, bbb = 0, bks = 0;
    for (let layer = 0; layer < 2; layer++) {
      const c = layer ? 1.2 : 1.35, ox = layer ? 0.5 : 0, gx = x / c + ox, gy = y / c + ox * 0.7, ix = Math.floor(gx - 0.5), iy = Math.floor(gy - 0.5);
      for (let dj = 0; dj <= 1; dj++) for (let di = 0; di <= 1; di++) {
        const cx = ix + di, cy = iy + dj, h1 = hs(cx * 3 + layer * 101, cy * 5 + 7), h2 = hs(cx * 7 + 13, cy * 11 + layer * 37), h3 = hs(cx * 13 + 5, cy * 3 + 91 + layer);
        const lx0 = (cx + 0.28 + 0.44 * h1 - gx) * c, ly0 = (cy + 0.28 + 0.44 * h2 - gy) * c, th = h3 * Math.PI, cs = Math.cos(th), sn = Math.sin(th);
        const lx = lx0 * cs + ly0 * sn, ly = -lx0 * sn + ly0 * cs, len = 0.95 + 0.4 * h1, wid = 0.5 + 0.2 * h2;
        const qq = (lx / len) ** 2 + (ly / wid) ** 2;
        if (qq >= 1) continue;
        if (r > hw - 0.2 + 1.1 * h3 - (layer ? 0.5 : 0)) continue;   // a ragged silhouette, leaf by leaf
        const tilt = (h2 - 0.5) * 0.9, h = hb - layer * 0.75 + 0.42 * Math.sqrt(1 - qq) + tilt * lx * 0.5 + (h1 - 0.5) * 0.5;
        if (h > best) {
          best = h; const pick = LEAF[((h1 * 7.3 + h2 * 3.1) * LEAF.length | 0) % LEAF.length], tip = c01(Math.abs(lx) / len) * 0.25, nw = h3 > 0.86 ? 0.55 : 0;
          const g = (0.9 + 0.2 * h3) * (layer ? 0.72 : 1) * (1 - 0.18 * qq);
          br = (pick[0] + (NEWG[0] - pick[0]) * Math.max(nw, tip * 0.4)) * g; bg = (pick[1] + (NEWG[1] - pick[1]) * Math.max(nw, tip * 0.4)) * g; bbb = (pick[2] + (NEWG[2] - pick[2]) * Math.max(nw, tip * 0.4)) * g;
          bks = layer ? 0.1 : 0.28;
          if (qq > 0.8) { const m = (qq - 0.8) * 2.5 * 0.35; br *= 1 - m; bg *= 1 - m; bbb *= 1 - m; }
        }
      }
    }
    if (best > 0) { q.h = best; q.al = aa(0.6, q.k) * c01((hw + 1.1 - r) * 3); q.r = br; q.g = bg; q.b = bbb; q.ks = bks; q.sh = 42; }
    else if (r < hw - 0.3) { q.h = Math.max(0.5, hb - 1.6); q.al = 1; q.r = DEEP[0]; q.g = DEEP[1]; q.b = DEEP[2]; q.ks = 0; }
  }

  // ---- Rope: three-strand manila, right-hand (Z) laid. Each strand is a helical tube; the top surface is the highest of the
  // three (with deep V grooves where they meet), each strand combed by its yarns, which lie near the rope's axis on the
  // crown because they are twisted the other way, and the yarns streaked by fibres. Stiff fibre ends stand off it.
  // Free ends are whipped in tarred twine and cut to a short brush; where three runs meet, their strands make a crown knot.
  const MANILA = lin('#c9a467'), MANILA2 = lin('#a88a5a'), STRAW = lin('#eedbaa'), TWINE = lin('#3e2a1a'), CUTF = lin('#dcc48e');
  const RP_R = 4.4, RP_C = 2.36, RP_B = 2.2, RP_LAY = 25, RP_YW = 1.2, RP_CORE = 3.0, RP_ENV = 4.6;
  const RP_A = RP_B / Math.cos(Math.atan(TAU * RP_C / RP_LAY));
  const RK = { cc: 2.7, rho: 3.0, rt: 2.25, z: 5.7, A: 1.7 };   // the knot: three strand loops round the junction
  const RS = { k: 0, pt: 0, h2: -1, ext: 0 }, RSN = new Float64Array(3), RCS = new Float64Array(3), RA = new Float64Array(3), RB = new Float64Array(3);
  // the three strands at s: where each is round the axis, laid a little unevenly, each a little thicker or thinner along its length
  function ropeStrands(s, seedA) {
    for (let k = 0; k < 3; k++) {
      const th = TAU * (s / RP_LAY + k / 3 + 0.035 * (vn(s * 0.06 + seedA * 3 + k * 17.3, k * 5.1) - 0.5)), t = 1 + 0.07 * (vn(s * 0.11 + k * 9.7, 3.3 + seedA) - 0.5);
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
    RS.h2 = h2; RS.ext = ext;
    if (Math.abs(d) < RP_CORE) { const zc = RP_R + Math.sqrt(RP_CORE * RP_CORE - d * d); if (zc > best) { best = zc; RS.k = 3; RS.pt = 0; } }
    return best;
  }
  const RP_TONE = [1, 0.91, 1.05, 0.88];   // each strand's own tone: the yarns were not all from one bale
  function ropeShade(q, s, d, h, k, pt, seedA) {   // albedo of a strand at (s, d): yarns, fibres, cavities. Returns the height relief
    const env = RP_R + Math.sqrt(Math.max(0, RP_ENV * RP_ENV - d * d)), depth = env - h, cav = sst(0.2, 1.9, depth);
    const crown = c01(1 - Math.abs(pt) * 1.05);
    const yp = (d + 0.2 * s) / RP_YW + k * 0.37 + seedA, yi = Math.floor(yp), fy = yp - yi, yb = Math.sqrt(c01(1 - (2 * fy - 1) ** 2));
    const yj = hs((yi + 300) & 255, (k * 41 + 7) & 255), fa = s * 0.92 + d * 0.39, fb = -s * 0.39 + d * 0.92;
    const fib = vn(fa * 0.42 + k * 13.7, fb * 3.4), fib2 = vn(fa * 1.4 + 5.3, fb * 7.5 + k * 3);
    const fz = sst(0.66, 0.86, vn(fa * 0.75 + k * 7.1, fb * 8.5 + 3.3)) * (1 - cav) * (0.4 + 0.6 * crown);   // loose fibres lying on the crown, catching the light
    const mix = c01(yj * 1.3 - 0.15) * 0.75;
    const g = (0.68 + 0.36 * fib + 0.14 * fib2) * (0.88 + 0.2 * yb) * (1 - 0.62 * cav) * (0.95 + 0.1 * crown) * (0.94 + 0.12 * yj) * RP_TONE[k];
    let r = (MANILA[0] + (MANILA2[0] - MANILA[0]) * mix) * g, gg = (MANILA[1] + (MANILA2[1] - MANILA[1]) * mix) * g, b = (MANILA[2] + (MANILA2[2] - MANILA[2]) * mix) * g * 0.96;
    const f = fz * 0.4; r += (STRAW[0] - r) * f; gg += (STRAW[1] - gg) * f; b += (STRAW[2] - b) * f;
    q.r = r; q.g = gg; q.b = b; q.ks = 0.04 * (1 - cav) * (0.5 + 0.8 * fib2) + 0.05 * fz; q.sh = 9;
    return (0.28 * yb - 0.14) * (0.35 + 0.65 * crown) * (1 - cav * 0.6) + 0.08 * (fib - 0.5) + 0.05 * fz;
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
      q.r += (STRAW[0] * lit - q.r) * a; q.g += (STRAW[1] * lit - q.g) * a; q.b += (STRAW[2] * lit - q.b) * a; q.ks += 0.06 * a; q.h += 0.06 * a;
    } else {          // over the ground: a whisker held up off it, with its own faint shadow
      q.h = bz; q.lo = bz - 0.25; q.al = a; q.r = STRAW[0] * lit; q.g = STRAW[1] * lit; q.b = STRAW[2] * lit; q.ks = 0.05; q.sh = 12; q.op = 0.45;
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
            q.r = TWINE[0] * g; q.g = TWINE[1] * g; q.b = TWINE[2] * g; q.ks = 0.22 * band; q.sh = 28;
          } else ropeHair(q, s, d, 0);
        } else {
          const end = 0.7 + 0.9 * vn(d * 1.6 + seedA * 7, 3.1) + 0.35 * vn(d * 5.3, 9.2), Rb = RP_R + 0.25 * c01(e - wE);
          if (e < end + 0.4 && ad < Rb + 0.4) {
            const st = vn(d * 4.2 + 3, e * 0.5), st2 = vn(d * 9.5 + 11, e * 0.9), sl = Math.sqrt(c01(1 - (d / Rb) ** 2));
            q.h = RP_R + Rb * sl * (0.9 - 0.18 * c01((e - wE) / 2)) + 0.25 * st;
            q.al = aa(Rb - ad, q.k) * aa(end - e, q.k * 0.8);
            const g = (0.6 + 0.35 * st + 0.2 * st2) * (0.75 + 0.25 * sl);
            q.r = CUTF[0] * g; q.g = CUTF[1] * g; q.b = CUTF[2] * g; q.ks = 0.03; q.sh = 8;
          }
        }
      } else {
        if (ad < RP_ENV + 0.5) {
          ropeStrands(s, seedA);
          let h = ropeBody(d);
          if (ad < RS.ext + 0.4) {
            if (h < 0) h = RP_R;
            h += ropeShade(q, s, d, h, RS.k, RS.pt, seedA);
            if (RS.h2 > 0 && h - RS.h2 < 0.35) { const m = 1 - (h - RS.h2) / 0.35; q.r *= 1 - 0.4 * m; q.g *= 1 - 0.4 * m; q.b *= 1 - 0.4 * m; }   // the crease where two strands press together
            q.h = K ? h * (0.5 + 0.5 * sst(2.5, 6.6, K.rv)) : h; q.al = aa(RS.ext - ad, q.k);
          }
        }
        ropeHair(q, s, d, q.al > 0 ? q.h : 0);
      }
    }
    if (K && K.h > 0) {   // the knot sits over the rope ends
      const along = K.ph * (RK.rho + K.dr * 0.3), sd = K.i * 3.3;
      const yp = (along * 0.62 - K.dr * 0.78) / 0.95 + sd, yi = Math.floor(yp), fy = yp - yi, yb = Math.sqrt(c01(1 - (2 * fy - 1) ** 2));
      const fib = vn(along * 1.1 + sd * 5, K.dr * 3.2 + along * 0.4), fib2 = vn(K.wx * 3.3 + 1.7, K.wy * 3.3);
      const side = Math.abs(K.dr) / RK.rt, kh = K.h + (0.2 * yb - 0.1) * (1 - side) + 0.06 * (fib - 0.5);
      if (q.al <= 0 || kh > q.h) {
        const yj = hs((yi + 77) & 255, (K.i * 29 + 3) & 255), mix = c01(yj * 1.3 - 0.15) * 0.75;
        const g = (0.76 + 0.26 * fib + 0.1 * fib2) * (0.9 + 0.14 * yb) * (0.94 + 0.12 * yj) * (1 - 0.35 * sst(0.6, 1, side));
        const cr = (MANILA[0] + (MANILA2[0] - MANILA[0]) * mix) * g, cg = (MANILA[1] + (MANILA2[1] - MANILA[1]) * mix) * g, cb = (MANILA[2] + (MANILA2[2] - MANILA[2]) * mix) * g * 0.96;
        const c = K.cov, o = q.al > 0 ? q.al : 0;
        if (o > 0) { q.r += (cr - q.r) * c; q.g += (cg - q.g) * c; q.b += (cb - q.b) * c; } else { q.r = cr; q.g = cg; q.b = cb; }
        q.h = kh; q.lo = 0; q.al = Math.max(o, c); q.ks = 0.05 * (0.6 + 0.8 * fib2); q.sh = 9; q.op = 1;
        if (c > 0.999) q.post = true;   // the inside is drawn by all three runs, so the sector seams never show; the edge by its own run only
      }
    }
    if (K && K.rv < 2.2 && q.al < 1) { q.h = Math.max(q.h, 2.6); q.al = 1; q.r = MANILA2[0] * 0.3; q.g = MANILA2[1] * 0.3; q.b = MANILA2[2] * 0.3; q.ks = 0; q.post = true; }   // deep in the knot's heart
  }

  // ---- Ice: a bar of clear ice, rounded by melting, with a cloudy core of trapped air, bubbles, frost and a crack or two
  const ICE = lin('#e4f4ff');
  function matIce(q) {
    const hw = 4.5, r = bodyR(q), x = q.x, y = q.y;
    const hwv = hw + 0.35 * (fbm(q.s * 0.12 + 4, 0.5, 2) - 0.5);
    if (r > hwv + 0.4) return;
    const pr = c01(1 - (r / hwv) ** 2.4);
    let h = 4.3 * Math.pow(pr, 0.42) + 0.34 * (fbm(x * 0.3, y * 0.3, 3) - 0.5) * pr + 0.05 * vn(x * 2.2, y * 2.2) * pr;
    // what scatters inside: a feathery cloudy core of trapped air, a few bubbles, frost on the skin
    const endF = q.e > -1.5 && !q.jend ? c01(-q.e * 0.4) : 1;
    const core = Math.exp(-(q.d * q.d) / 1.8) * sst(0.3, 0.75, fbm(x * 0.22, y * 0.22, 3)) * (0.7 + 0.3 * vn(x * 1.6, y * 1.6)) * endF;
    let bub = 0;
    { const c = 1.3, gx = x / c, gy = y / c, ix = Math.floor(gx), iy = Math.floor(gy);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const cx = ix + di, cy = iy + dj, h1 = hs(cx * 5 + 3, cy * 7 + 1);
        if (h1 > 0.17) continue;
        const bx = (cx + hs(cx, cy + 50) - gx) * c, by = (cy + hs(cx + 50, cy) - gy) * c, rb = 0.09 + 0.2 * hs(cx + 9, cy + 9), dd = hyp(bx, by);
        if (dd < rb + 0.06) { const ring = sst(rb * 0.55, rb, dd) * (1 - sst(rb, rb + 0.06, dd)), lit = c01(0.5 - (bx * DX + by * DY) / rb); bub = Math.max(bub, ring * (0.45 + 0.55 * lit), dd < rb * 0.5 ? 0.08 : 0); }
      } }
    bub *= c01(1.1 - r / hwv);
    const frost = sst(0.56, 0.74, fbm(x * 0.3 + 7, y * 0.3, 3)) * (0.45 + 0.55 * sst(0.4, 0.7, vn(x * 6.5, y * 6.5))) * (0.45 + 0.55 * (1 - pr));
    let crack = 0;
    { const cp = 15, ci = Math.floor(q.s / cp), cs = (hs(ci, 77) - 0.5) * 1.6, cpos = ci * cp + cp * (0.25 + 0.5 * hs(ci, 78));
      if (hs(ci, 79) < 0.6) { const dist = Math.abs(q.s - cpos - q.d * cs); crack = c01(1 - dist / 0.13) * c01(1 - Math.abs(q.d) / (hw * (0.45 + 0.4 * hs(ci, 80)))); } }
    const sc = Math.min(1, core * 0.6 + bub + frost * 0.85 + crack * 0.75);
    q.h = h - crack * 0.1; q.al = c01(0.28 + 0.12 * pr + sc * 0.66) * aa(hwv - r, q.k);
    q.r = 0.48 + 0.44 * sc; q.g = 0.78 + 0.17 * sc; q.b = 0.95 + 0.05 * sc;
    q.mt = 3; q.ks = 1.0 - frost * 0.7; q.sh = 240 - frost * 200; q.op = 0.5 + 0.45 * sc;
  }

  // ---- Gold Bar: cast ingots laid end to end, satin tops with a stamped cartouche, mirror-bright sloped sides
  const GOLD = [1.0, 0.6, 0.13];
  function matGold(q) {
    if (q.stub) { q.h = 3.8 * aa(4.2 - Math.abs(q.d), q.k); q.al = 0; return; }
    const d = q.d, ad = Math.abs(d), L = q.L;
    const c0 = q.seg === 0 ? (Q_ends0J ? 2.8 : 0.6) : 2.7, c1 = q.seg === q.n - 1 ? (Q_ends1J ? 2.8 : 0.6) : 2.7;
    const av = L - c0 - c1, nb = av > 36 ? 3 : av > 20 ? 2 : 1, gap = 0.9, bl = (av - gap * (nb - 1)) / nb, u = q.a - c0, jj = Math.floor(u / (bl + gap)), lu = u - jj * (bl + gap);
    if (jj < 0 || jj >= nb || lu > bl + 0.3 || lu < -0.3) return;
    const bw = 4.1, eb = Math.min(lu, bl - lu, bw - ad);
    if (eb < -0.3) return;
    const ins = 1.45, Ht = 3.9, rr = 0.35;
    // a frustum, its top edges softened
    let h = eb <= 0 ? 0 : eb < ins - rr ? Ht * eb / ins : eb < ins + rr ? Ht * (ins - rr) / ins + (Ht * rr / ins) * (1 - ((ins + rr - eb) / (2 * rr)) ** 2) * 1 : Ht;
    const top = eb > ins + rr, tu = lu - ins, tl = bl - 2 * ins, tv = d;
    let rough = 380;
    if (top) {
      const id = (q.seg * 7 + jj + (q.seed % 17)) | 0;
      h += 0.16 * (fbm(q.x * 0.9 + id, q.y * 0.9, 3) - 0.5) + 0.05 * (vn(q.x * 4, q.y * 4) - 0.5) - 0.22 * (1 - (2 * tu / tl - 1) ** 2) * (1 - (tv / (bw - ins)) ** 2);
      // the stamped cartouche: a rounded oblong pressed in, with a few struck marks inside
      const cu = Math.abs(tu - tl / 2) - tl * 0.28, cv = Math.abs(tv) - (bw - ins) * 0.5, cdist = Math.max(cu, cv);
      if (cdist < 0) { h -= 0.14 * c01(-cdist * 4); const mk = vn(tu * 2.6 + id * 3, tv * 4.5); if (cdist < -0.25 && mk > 0.62) h += 0.08; }
      rough = 30;
    }
    q.h = h; q.al = aa(eb + 0.05, q.k); q.r = GOLD[0]; q.g = GOLD[1]; q.b = GOLD[2]; q.mt = 1; q.sh = rough;
  }
  let Q_ends0J = false, Q_ends1J = false;

  // ---- Red Thread: two-ply red cotton pulled taut between pearl-headed pins standing in the board
  const RED = lin('#c41f2e'), PEARL = lin('#efe8d8'), STEEL = [0.56, 0.57, 0.58];
  function pin(q) {
    const r = hyp(q.px, q.py), R = 2.6, zc = 8.2;
    if (r < R + 0.3) {
      const hh = Math.sqrt(c01(1 - (r / R) ** 2)) * R, cov = aa(R - r, q.k);
      if (zc + hh > q.h || q.al < 1) {
        q.h = Math.max(q.h, zc + hh); q.lo = r < 0.4 ? 0 : zc - hh; q.al = Math.max(q.al, cov); const g = 0.97 + 0.04 * vn(q.px * 3 + 9, q.py * 3);
        q.r = PEARL[0] * g; q.g = PEARL[1] * g; q.b = PEARL[2] * g; q.ks = 0.75; q.sh = 110; q.mt = 0; q.post = true; q.op = 1;
      }
    }
  }
  function matThread(q) {
    const R = 1.8, zt = 3.8, d = q.d, ad = Math.abs(d), along = q.a, L = q.L;
    if (along > -0.2 && along < L + 0.2 && ad < R + 0.7) {
      if (ad < R) {
        const hh = Math.sqrt(1 - (d / R) ** 2) * R * 0.8, ang = Math.asin(clamp(d / R, -1, 1)), u = q.s / 1.15 + ang / Math.PI, f = fr(u), ply = Math.sqrt(c01(1 - (2 * f - 1) ** 2));
        const fib = vn(q.s * 2.2 + ang * 3, ang * 4 + q.s * 0.3);
        q.h = zt + hh * 0.85 + 0.22 * ply; q.lo = zt - hh; q.al = aa(R - ad, q.k);
        const g = (0.7 + 0.42 * ply) * (0.92 + 0.2 * fib); q.r = RED[0] * g; q.g = RED[1] * g; q.b = RED[2] * g; q.ks = 0.12; q.sh = 18;
      } else {
        const hair = vn(q.s * 1.7, ad * 2) * vn(q.s * 9.1 + 4, d);
        if (hair > 0.46) { q.h = zt + 0.3; q.lo = zt - 0.3; q.al = c01((hair - 0.46) * 3) * 0.6 * c01((R + 0.7 - ad) * 2); q.r = RED[0] * 1.05; q.g = RED[1]; q.b = RED[2]; q.op = 0.25; }
      }
    }
    if (q.pd < 3) pin(q);
  }

  // ---- Lava: a ropy basalt crust, glassy black, split by cracks that glow from orange-white down to red
  function blackbody(t) {   // t 0 (dull red) … 1 (yellow-white), linear light
    if (t < 0.33) { const u = t / 0.33; return [0.25 + 0.6 * u, 0.01 + 0.07 * u, 0.0]; }
    if (t < 0.7) { const u = (t - 0.33) / 0.37; return [0.85 + 0.3 * u, 0.08 + 0.32 * u, 0.0 + 0.03 * u]; }
    const u = (t - 0.7) / 0.3; return [1.15 + 0.3 * u, 0.4 + 0.5 * u, 0.03 + 0.3 * u];
  }
  function matLava(q) {
    const r = bodyR(q), x = q.x, y = q.y, hw = 5.0 + 0.9 * (fbm(q.s * 0.16 + 2, 1.3, 2) - 0.5);
    if (r > hw + 0.4) return;
    const prof = Math.sqrt(c01(1 - (r / hw) ** 2)), hb = 3.4 * Math.pow(prof, 0.6);
    // crust plates: cells of a jittered grid, stretched a little along the flow; the cracks between them glow
    const c = 2.6, gx = x / c, gy = y / c, ix = Math.floor(gx), iy = Math.floor(gy);
    let f1 = 9, f2 = 9, id = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const cx = ix + di, cy = iy + dj, dx = cx + 0.1 + 0.8 * hs(cx * 3 + 1, cy * 7 + 2) - gx, dy = cy + 0.1 + 0.8 * hs(cx * 11 + 5, cy * 5 + 9) - gy, dd = dx * dx + dy * dy;
      if (dd < f1) { f2 = f1; f1 = dd; id = (cx * 37 + cy * 91) & 1023; } else if (dd < f2) f2 = dd;
    }
    const w = (Math.sqrt(f2) - Math.sqrt(f1)) * c, cw = 0.12 + 0.22 * sst(0.3, 0.8, fbm(x * 0.33 + 3, y * 0.33, 2)) + 0.25 * Math.exp(-(q.d * q.d) / 3);
    const chan = Math.abs(q.d) < 1.2 + 1.0 * fbm(q.s * 0.15 + 5, 1, 2) && hs(id, 7) > 0.42;   // the molten channel down the middle: some cells are open melt, the rest crust rafting on it
    const tC = Math.max(c01(1 - w / cw), chan ? 0.8 : 0) * (1 - 0.75 * sst(hw - 1.4, hw - 0.5, r)), plate = Math.sqrt(f1) * c;
    // vesicles, and ropy folds bowed downstream
    const ves = vn(x * 3.2 + 7, y * 3.2), fold = Math.sin((q.s - 0.07 * q.d * q.d) * 2.1 + 2.2 * fbm(x * 0.25, y * 0.25, 2));
    let h = hb + 0.16 * c01(1 - plate / 2) + 0.24 * fold * prof - (ves > 0.8 ? 0.25 : 0) + 0.06 * vn(x * 5, y * 5);
    h += 0.9 * sst(hw - 1.6, hw - 0.45, r) * (1 - sst(hw - 0.45, hw + 0.1, r));   // a chilled levee along the margin, so the edge reads crisp
    h -= 1.1 * Math.pow(tC, 0.7) * (1 - 0.7 * sst(hw - 1.4, hw - 0.5, r));
    const g = 0.8 + 0.45 * hs(id, 3) + 0.3 * vn(x * 1.4, y * 1.4), ox = Math.exp(-w / 0.45) * 0.8 * (1 - sst(hw - 1.6, hw - 0.6, r));
    q.h = h; q.al = aa(hw - r, q.k * 1.6);
    q.r = (0.022 + 0.04 * ox) * g; q.g = (0.021 + 0.01 * ox) * g; q.b = (0.023 + 0.003 * ox) * g;   // glassy basalt, rusty where it is thin by a crack
    q.ks = 0.5 * (1 - tC) * (ves > 0.8 ? 0.25 : 1) * (1 - ox * 0.6); q.sh = 55;
    // heat: white-orange deep in a crack, dull red bleeding into the thin crust beside it and along the margin
    const brk = sst(0.55, 0.85, fbm(q.s * 0.22 + 11, 3, 2)) * sst(1.3, 0, hw - r);
    const heat = Math.max(Math.pow(tC, 0.75), Math.exp(-w / 0.16) * 0.28, brk * 0.8);
    if (heat > 0.02) {
      const sw = fbm(x * 0.8 + 9, y * 0.8, 3), mol = chan ? (1 - 0.75 * sst(hw - 1.4, hw - 0.5, r)) : 0;   // open melt: orange, skinned darker in swirls, yellow where it wells up
      let t = c01(Math.max(tC * (0.62 + 0.3 * prof), brk * 0.55) + 0.06), k = heat * (0.7 + 2.0 * Math.max(tC, brk * 0.6));
      if (mol > 0.05) { t = t * (1 - mol) + mol * (0.38 + 0.42 * sst(0.45, 0.8, sw)); k = k * (1 - mol) + mol * (0.85 + 0.9 * sw); }
      const bb = blackbody(t); q.er = bb[0] * k; q.eg = bb[1] * k; q.eb = bb[2] * k;
      if (tC > 0.2) { const m = 1 - tC; q.r *= m; q.g *= m; q.b *= m; q.ks *= m; }
    }
  }

  // ---- Velvet Rope: crimson velvet over a soft core, sagging between polished brass stanchions, brass ends on the hooks
  const VELV = lin('#a3122c'), BRASS = [0.92, 0.66, 0.27];
  function stanchion(q) {
    const r = hyp(q.px, q.py);
    if (r > 5.6) return;
    // the base on the floor, a shaft, a ball finial
    const Rb = 5.0, Rf = 2.3, zf = 8.3;
    let h = -1, lo = 0, rough = 260, op = 1;
    if (r < Rf) { const hh = Math.sqrt(1 - (r / Rf) ** 2) * Rf; h = zf + hh; lo = r < 1.0 ? 0 : zf - hh; rough = 420; }
    else if (r < 1.05) { h = zf - 1; }
    else if (r < Rb) { h = 1.25 * Math.pow(1 - (r / Rb) ** 2, 0.6) + 0.15; rough = 160; }
    if (h < 0) return;
    if (h <= q.h && q.al >= 1) return;
    if (r >= Rf && q.al > 0 && q.h > h) return;
    q.h = Math.max(h, r < Rf ? h : q.h); q.lo = lo; q.al = aa((r < Rf ? Rf : Rb) - r, q.k) || q.al; q.r = BRASS[0]; q.g = BRASS[1]; q.b = BRASS[2]; q.mt = 1; q.sh = rough; q.post = r < Rf; q.op = op;
    if (r >= Rf && r < Rb) { q.lo = 0; }
  }
  function matVelvet(q) {
    const R = 2.9, d = q.d, ad = Math.abs(d), along = q.a, L = q.L, pr = 2.2;
    if (along > pr - 0.5 && along < L - pr + 0.5 && ad < R + 0.3) {
      const t = along / L, z = 7.2 - 2.6 * 4 * t * (1 - t), hh = Math.sqrt(c01(1 - (d / R) ** 2)) * R, endD = Math.min(along - pr, L - pr - along);
      if (endD < 3.4) {   // the brass end cap that clips onto the stanchion
        const Rc = R * 0.92 + (endD < 0.5 ? -0.6 * (0.5 - endD) : 0), hc = Math.sqrt(c01(1 - (d / Rc) ** 2)) * Rc;
        if (ad < Rc) { q.h = z + hc + (endD > 3.0 ? 0.3 : 0); q.lo = z - hc; q.al = aa(Rc - ad, q.k) * aa(endD + 0.5, q.k); q.r = BRASS[0]; q.g = BRASS[1]; q.b = BRASS[2]; q.mt = 1; q.sh = endD < 0.6 || endD > 2.9 ? 120 : 340; }
      } else if (ad < R) {
        const pile = 0.86 + 0.2 * vn(q.s * 0.3 + d * 0.1, d * 1.6) + 0.16 * (vn(q.x * 7, q.y * 7) - 0.5), crush = vn(q.s * 0.45, d * 0.9);
        q.h = z + hh + 0.05 * pile; q.lo = z - hh; q.al = aa(R - ad, q.k);
        q.r = VELV[0] * pile; q.g = VELV[1] * pile; q.b = VELV[2] * pile; q.mt = 2; q.ks = 0.4 + 0.5 * crush; q.h += 0.06 * (vn(q.x * 7, q.y * 7) - 0.5);
      }
    }
    if (q.pd < 6) stanchion(q);
  }

  // ---- Washi Tape: translucent kozo-fibre paper tape, one torn strip per edge, overlapping at the corners
  const AQUA = [118, 200, 214].map((v) => lin1(v / 255));
  function matWashi(q) {
    let A = 0, r = 0, g = 0, b = 0, lay = 0;
    for (let i = 0; i < q.n; i++) {
      const sd = (q.seed * 7 + i * 131) >>> 0, j1 = hs(sd, 1), j2 = hs(sd, 2), j3 = hs(sd, 3), j4 = hs(sd, 4);
      const rot = (j1 - 0.5) * 0.035, cs = Math.cos(rot), sn = Math.sin(rot), a0 = q.A[i], c0 = q.C[i] - (j2 - 0.5) * 0.9;
      const a = a0 * cs + c0 * sn, c = -a0 * sn + c0 * cs, L = q.SL[i], hw = 6.1, ac = Math.abs(c);
      if (ac > hw + 0.4) continue;
      const e0 = 4.6 + 1.6 * j3, e1 = 4.6 + 1.6 * j4;
      // the torn ends: ragged, feathered with fibres
      const t0 = a + e0 + 1.1 * (fbm(c * 0.45 + sd, 3.3, 3) - 0.5) + 0.5 * Math.abs(c) / hw * (j3 - 0.5), t1 = L + e1 - a + 1.1 * (fbm(c * 0.45 + sd, 7.7, 3) - 0.5) - 0.5 * Math.abs(c) / hw * (j4 - 0.5);
      const te = Math.min(t0, t1);
      if (te < -0.9) continue;
      // kozo fibres: long thin filaments, lying mostly along the paper's machine direction
      const f1 = Math.pow(1 - Math.abs(2 * vn(a * 0.3 + c * 0.07 + sd, c * 2.3 - a * 0.05) - 1), 11), f2 = Math.pow(1 - Math.abs(2 * vn(a * 0.45 - c * 0.2 + 31, c * 2.9 + a * 0.16 + sd) - 1), 13);
      const fibre = f1 * 0.85 + f2 * 0.7, thin = fbm(a * 0.33 + sd, c * 0.33, 3);
      let cov = aa(hw - ac, q.k * 1.5);
      if (te < 0.6) { const ff = vn(c * 4.5 + sd, a * 0.6) * vn(c * 1.7, a * 2.3 + 4); cov *= te < 0 ? (ff > 0.5 - te * 0.3 ? c01((ff - 0.5) * 3) : 0) : c01(te / 0.6 + (ff - 0.5)); }
      if (cov <= 0) continue;
      const al = cov * clamp(0.7 + 0.14 * (thin - 0.5) + 0.22 * fibre, 0, 0.94);
      const wt = 0.95 + 0.12 * (thin - 0.5), gap = Math.exp(-((ac - 2.6) ** 2) / 0.3) * 0.07;
      const cr = AQUA[0] * wt * (1 - gap) + fibre * 0.16, cg = AQUA[1] * wt * (1 - gap) + fibre * 0.15, cb = AQUA[2] * wt * (1 - gap) + fibre * 0.13;
      r = cr * al + r * (1 - al); g = cg * al + g * (1 - al); b = cb * al + b * (1 - al); A = al + A * (1 - al); lay++;
    }
    if (A <= 0) return;
    q.al = A; q.r = r / A; q.g = g / A; q.b = b / A; q.h = 0.1 + 0.06 * lay; q.ks = 0.03; q.sh = 8; q.op = 0.25;
  }

  // =====================================================================================================
  const ITEMS = {
    picket: { mat: matPicket, mode: 'mitre', posts: 1, postR: 4.2, reach: 4.6, hmax: 10.5, sha: 0.68, pen: 0.7 },
    brick: { mat: matBrick, mode: 'mitre', reach: 5.0, hmax: 6.4 },
    hedge: { mat: matHedge, mode: 'round', rho: 7, reach: 7.2, hmax: 8.2 },
    rope: { mat: matRope, mode: 'round', rho: 7, reach: 7.4, hmax: 9.8, sha: 0.56, aoa: 0.56, rechain: 1 },
    ice: { mat: matIce, mode: 'round', rho: 6, reach: 5.0, hmax: 4.9, caustic: 1 },
    gold: { mat: matGold, mode: 'mitre', reach: 4.4, hmax: 4.1 },
    laser: { mat: matThread, mode: 'mitre', posts: 1, postR: 3.0, reach: 2.6, hmax: 10.9, part: false, sha: 0.78, pen: 0.45 },
    lava: { mat: matLava, mode: 'round', rho: 7, reach: 5.8, hmax: 4.2, emissive: true, glow: 5 },
    velvet: { mat: matVelvet, mode: 'mitre', posts: 1, postR: 5.6, reach: 3.3, hmax: 10.7, part: false },
    field: { mat: matWashi, mode: 'mitre', reach: 7.8, hmax: 0.5, part: false },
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
    const key = id + '|' + k + '|' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(';') + '|' + ck(c[0]) + '|' + ck(c[1]);
    return { id, key, pts, c, closed, ox, oy, k };
  }
  function bakeKey(R) {
    let C = CACHE.get(R.key);
    if (!C) {
      const t0 = performance.now(), it = ITEMS[R.id];
      Q_ends0J = !!(R.c[0] && R.c[0].length); Q_ends1J = !!(R.c[1] && R.c[1].length);
      C = bake(it, R.pts, R.closed ? null : R.c, R.k, R.closed, strHash(R.key) % 100000);
      CACHE.set(R.key, C);
      const st = STAT[R.id] || (STAT[R.id] = { n: 0, ms: 0 }); st.n++; st.ms += performance.now() - t0;
    }
    return { url: C.url, glow: C.glow, x: R.ox + C.x, y: R.oy + C.y, w: C.w, h: C.h };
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
    if (im.glow) {   // lava's glow, breathing slowly (more slowly and less under Reduce Motion)
      const gi = mk('image', { href: im.glow, x: f2(im.x), y: f2(im.y), width: f2(im.w), height: f2(im.h), preserveAspectRatio: 'none', style: 'mix-blend-mode:screen;pointer-events:none' });
      const still = H.still(), ph = (Math.abs(im.x * 7 + im.y * 3) % 9).toFixed(1);
      gi.append(mk('animate', { attributeName: 'opacity', values: still ? '1;.8;1' : '1;.55;1', dur: still ? '16s' : '7s', begin: '-' + ph + 's', repeatCount: 'indefinite', calcMode: 'spline', keyTimes: '0;.5;1', keySplines: '.45 0 .55 1;.45 0 .55 1' }));
      g.append(gi);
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
        const t0 = performance.now(), pts = [[-12, 15.5], [6.2, 5], [6.2, -15.5]].map((p) => [p[0] * PS, p[1] * PS]);
        const im0 = runImage(id, pts, [[], []], KP * PS), im = Object.assign({}, im0, { x: im0.x / PS, y: im0.y / PS, w: im0.w / PS, h: im0.h / PS });
        u = `<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"><image href="${im.url}" x="${f2(im.x)}" y="${f2(im.y)}" width="${f2(im.w)}" height="${f2(im.h)}" preserveAspectRatio="none"/>${im.glow ? `<image href="${im.glow}" x="${f2(im.x)}" y="${f2(im.y)}" width="${f2(im.w)}" height="${f2(im.h)}" preserveAspectRatio="none" style="mix-blend-mode:screen"/>` : ''}</svg>`;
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
