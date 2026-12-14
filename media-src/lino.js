// Linocut: after Sybil Andrews and the Grosvenor School, 1930. Separate colour blocks in thin transparent oil inks,
// spoon-burnished onto buff laid tissue, under a Prussian-blue key block cut in swirling V-tool bands.
// Ported from mockups/media/lino.html (the approved preview).
defMedium((() => {
  const ID = 'lino', P = 'm-lino-';
  const PAPER = '#ece2c8', KEY = '#1d2944';            // buff oriental laid tissue; Prussian-blue key block
  const INK = {                                         // the inks (one block each), and how far each block sat off register
    V: { c: '#e3502f', o: [-0.6, -0.4] },   // vermilion
    Vt: { c: '#fbb08e', o: [1.4, -1.0] },   // vermilion let down with tint base
    Y: { c: '#f5b935', o: [0.5, 0.8] },     // chrome yellow
    L: { c: '#efdc5c', o: [-0.4, 0.6] },    // lemon
    Ct: { c: '#e4edf0', o: [1.6, 1.2] },    // cerulean, very thin
    Cm: { c: '#96d0e6', o: [1.6, 1.2] },    // cerulean
    T: { c: '#3ea595', o: [-0.8, 0.5] },    // viridian
    B: { c: '#3f87c7', o: [0.3, -0.7] },    // cobalt
    Rt: { c: '#f4b6e2', o: [-1.5, 1.3] },   // rose, thin
    M: { c: '#b06aa8', o: [-1.5, 1.3] },    // mauve
    Bt: { c: '#a9b8ee', o: [1.2, -1.4] },   // cobalt, thin
  };
  const KOFF = [0.7, 0.5];                              // the key block's own slip
  const STEPS = [['V'], ['Y', 'Vt'], ['Y'], ['L', 'Cm'], ['T'], ['Cm'], ['B'], ['M'], ['B', 'M']];
  const FONT = 'Alfa Slab One';
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mult = (a, b) => toHex(hx(a).map((v, i) => v * hx(b)[i] / 255));
  const norm = (c) => { c = String(c || '').trim().toLowerCase(); if (/^#[0-9a-f]{3}$/.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/.test(c) ? c : null; };
  const shade = (h, f) => { const n = norm(h); return n ? toHex(hx(n).map((v) => v * f)) : h; };
  const RAMP = STEPS.map((s) => (s.length === 1 ? INK[s[0]].c : mult(INK[s[0]].c, INK[s[1]].c)));
  const SQ3 = Math.sqrt(3);
  const rngF = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  const hexXY = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

  // ---------- noise (the table is filled in build) ----------
  let PT = null;
  const TEX = {};   // textures made in build (data URLs)
  const ensurePT = () => { if (PT) return; const r = rngF(90210); PT = new Float32Array(65536); for (let i = 0; i < 65536; i++) PT[i] = r(); };
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const i0 = (xi & 255), i1 = ((xi + 1) & 255), j0 = (yi & 255) << 8, j1 = ((yi + 1) & 255) << 8;
    const a = PT[i0 + j0], b = PT[i1 + j0], c = PT[i0 + j1], d = PT[i1 + j1];
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= 0.5; f *= 2.03; } return s / n; };
  // the same noise, wrapping on a lattice of lx by ly cells (for textures that tile)
  function noiseW(x, y, lx, ly) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const i0 = ((xi % lx) + lx) % lx, i1 = (i0 + 1) % lx, j0 = (((yi % ly) + ly) % ly), j1 = ((j0 + 1) % ly) << 8;
    const a = PT[i0 + (j0 << 8)], b = PT[i1 + (j0 << 8)], c = PT[i0 + j1], d = PT[i1 + j1];
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const PAPER_RGB = hx(PAPER), KEY_RGB = hx(KEY);
  // paper value at canvas pixel (x,y) of a 2x canvas: formation cloud, laid lines, chain lines
  function paperPx(x, y) {
    const cloud = (fbm(x * 0.012, y * 0.012, 4) - 0.5) * 16 + (noise(x * 0.25, y * 0.25) - 0.5) * 6;
    const laid = Math.cos(y * Math.PI * 2 / 4.6) * 2.2 + (noise(x * 0.05, y * 0.7) - 0.5) * 2;
    const cx = ((x % 112) + 112) % 112, chain = Math.exp(-((cx - 56) ** 2) / 14) * 6;
    const k = cloud + laid - chain;
    return [PAPER_RGB[0] + k, PAPER_RGB[1] + k * 0.97, PAPER_RGB[2] + k * 0.9];
  }
  // how much ink a spoon-burnished pass leaves at (x,y): streaky, salty, with laid lines skipping
  function coverage(x, y, strength = 1) {
    const cell = 46, gx = Math.floor(x / cell + noise(x * 0.01, y * 0.01) * 1.4), gy = Math.floor(y / cell + noise(x * 0.01 + 7, y * 0.01) * 1.4);
    const a = PT[((gx & 255) + ((gy & 255) << 8))] * Math.PI;
    const ca = Math.cos(a), sa = Math.sin(a), u = x * ca + y * sa, v = -x * sa + y * ca;
    const stri = noise(u * 0.035, v * 0.6);
    const blot = fbm(x * 0.006, y * 0.006, 3);
    const salt = noise(x * 0.55, y * 0.55) * 0.6 + noise(x * 1.3 + 40, y * 1.3) * 0.4;
    let c = 0.98 - 0.22 * sstep(0.5, 0.75, blot) * strength - 0.16 * sstep(0.58, 0.85, stri) * strength;
    c -= 0.6 * sstep(0.66, 0.78, salt + (blot - 0.5) * 0.25) * strength;
    c -= 0.06 * (0.5 + 0.5 * Math.cos(y * Math.PI * 2 / 4.6)) * strength;
    return Math.max(0.08, Math.min(1, c));
  }
  function fibres(cx, w, h, sc, n, seed, wrap) {
    const r = rngF(seed);
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * h, a = r() * Math.PI * 2, L = (8 + r() * 30) * sc;
      const sty = r() < 0.6 ? 'rgba(255,252,240,.45)' : 'rgba(150,130,95,.18)', lw = (0.5 + r() * 0.7) * sc;
      const j1 = (r() - 0.5) * 8 * sc, j2 = (r() - 0.5) * 8 * sc;
      cx.strokeStyle = sty; cx.lineWidth = lw;
      const offs = wrap ? [-1, 0, 1] : [0];
      for (const ox of offs) for (const oy of offs) {
        const X = x + ox * w, Y = y + oy * h;
        if (wrap && (X + L < -2 || X - L > w + 2 || Y + L < -2 || Y - L > h + 2)) continue;
        cx.beginPath(); cx.moveTo(X, Y); cx.bezierCurveTo(X + Math.cos(a) * L * 0.4 + j1, Y + Math.sin(a) * L * 0.4 + j2, X + Math.cos(a + 0.5) * L * 0.7, Y + Math.sin(a + 0.5) * L * 0.7, X + Math.cos(a) * L, Y + Math.sin(a) * L); cx.stroke();
      }
    }
  }

  // ---------- geometry helpers ----------
  function roughHex(cx, cy, R, r, j = 0.7) {   // a hand-cut hexagon: each side knifed in a few strokes, never quite straight
    const V = hexXY(cx, cy, R).map(([x, y]) => { const a = r() * 6.283, m = r() * j * 1.1; return [x + Math.cos(a) * m, y + Math.sin(a) * m]; });
    let d = '';
    for (let i = 0; i < 6; i++) {
      const [x0, y0] = V[i], [x1, y1] = V[(i + 1) % 6], nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny);
      d += (i ? 'L' : 'M') + x0.toFixed(1) + ',' + y0.toFixed(1);
      for (const f of [0.3, 0.62]) { const o = (r() - 0.5) * 2 * j; d += 'L' + (x0 + (x1 - x0) * f + nx / L * o).toFixed(1) + ',' + (y0 + (y1 - y0) * f + ny / L * o).toFixed(1); }
    }
    return d + 'Z';
  }
  // one V-tool cut: pointed where the tool goes in, swelling, then breaking off; bowed to follow the form
  function vcut(ax, ay, bx, by, w, bow) {
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const p = (t, s) => [ax + dx * t + nx * (bow * 4 * t * (1 - t) + s), ay + dy * t + ny * (bow * 4 * t * (1 - t) + s)];
    const f = (q) => q[0].toFixed(2) + ',' + q[1].toFixed(2);
    const c1 = p(0.55, w * 0.95), c2 = p(0.55, -w * 0.95), e1 = p(0.97, w * 0.35), e2 = p(0.97, -w * 0.25);
    return `M${f([ax, ay])}Q${f(c1)} ${f(e1)}L${f(e2)}Q${f(c2)} ${f([ax, ay])}Z`;
  }
  const seedOf = (H, t, k) => H.hash(ID, k || 0, t.i, Math.round(t.x), Math.round(t.y));

  // ---------- the key block on the tray: rings echoing the board, cut in bands that spiral round it ----------
  const KS = 2.768;      // preview canvas px per board unit (640 px for 462.4 units, at 2x): every noise frequency is in those px
  const RES_MAX = 2;     // block image px per board unit (at most)
  const RINGS = (() => { let rs = null; return () => rs || (rs = Array.from({ length: 80 }, (_, k) => {
    const rr = rngF(k * 131 + 9), segs = []; let a0 = -Math.PI + rr() * 0.5;
    const on = (k % 6) < 4 || (k % 13 === 5);
    while (a0 < Math.PI + 0.4) { const len = 0.22 + rr() * 0.95, gap = 0.02 + rr() * (rr() < 0.25 ? 0.35 : 0.08); segs.push([a0, a0 + len, 0.65 + rr() * 0.8, rr() < 0.5]); a0 += len + gap; }
    return { on, segs, w: 0.26 + rr() * 0.2 };
  })); })();
  // the board's cells sit on a pointy-top hex lattice (spacing S*sqrt3), so "inside a cleared hex" is a lattice lookup
  const latKey = (x, y) => {
    const q = (SQ3 / 3 * x - y / 3) / 50, r = (2 / 3 * y) / 50, s = -q - r;
    let rq = Math.round(q), rr = Math.round(r); const rs = Math.round(s), dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
    if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
    return (rq + 512) * 1024 + (rr + 512);
  };
  // a job that renders the block image a few rows at a time (so it can also run in idle time)
  function blockJob(H, cells, vb) {
    ensurePT();
    const RES = Math.min(RES_MAX, 940 / Math.max(vb.w, vb.h));   // the tray is about as wide whatever the board, so bigger boards need fewer px per unit
    const D = 2, W = Math.max(8, Math.ceil(vb.w * RES)), Hh = Math.max(8, Math.ceil(vb.h * RES)), st = KS / RES;
    const cv = H.canvas(W, Hh), cx = cv.getContext('2d'), im = cx.createImageData(W, Hh), px = im.data;
    const C = cells.map((c) => [c.x * KS, c.y * KS]), IN = new Set(cells.map((c) => latKey(c.x, c.y)));
    const ap = 43.3 * KS, circR = ap / 0.866, kx = -0.866025404, ky = 0.5, kz = 0.577350269;
    const sdHex = (x, y) => {
      let a = Math.abs(y), b = Math.abs(x); const dd = 2 * Math.min(kx * a + ky * b, 0); a -= dd * kx; b -= dd * ky;
      const qx = a - Math.max(-kz * ap, Math.min(kz * ap, a)), qy = b - ap; return Math.hypot(qx, qy) * Math.sign(qy);
    };
    const dist = (x, y) => { let dm = 1e9; for (let i = 0; i < C.length; i++) { const dx = x - C[i][0], dy = y - C[i][1], R2 = dm + circR; if (dm < 1e8 && dx * dx + dy * dy > R2 * R2) continue; const v = sdHex(dx, dy); if (v < dm) dm = v; } return dm; };
    const X0 = vb.x * KS, Y0 = vb.y * KS;
    const B = { l: X0 + 1.2 * KS, t: Y0 + 1.2 * KS, r: X0 + (vb.w - 1.2) * KS, b: Y0 + (vb.h - 1.2) * KS };
    // the slow, smooth fields on a coarse grid; bilinear in between
    const G = 4, gw = Math.ceil(W / G) + 2, gh = Math.ceil(Hh / G) + 2, NF = 7, grid = new Float32Array(gw * gh * NF);
    const gridRow = (j) => { for (let i = 0; i < gw; i++) {
      const x = X0 + (i * G) * st, y = Y0 + (j * G) * st, o = (j * gw + i) * NF;
      grid[o] = dist(x, y); grid[o + 1] = fbm(x * 0.003, y * 0.003, 2); grid[o + 2] = noise(x * 0.01, y * 0.01); grid[o + 3] = noise(x * 0.02, y * 0.02);
      grid[o + 4] = fbm(x * 0.008 + 5, y * 0.008, 2); grid[o + 5] = fbm(x * 0.006, y * 0.006, 3); grid[o + 6] = noise(x * 0.01 + 7, y * 0.01);
    } };
    const F = new Float32Array(NF), rings = RINGS(), SP = 7.2 * D, KC = 12.5, TAU = Math.PI * 2;
    const pixRow = (py) => {
      const gy = py / G, j0 = Math.floor(gy), fy = gy - j0, y = Y0 + py * st, yu = y / KS;
      for (let pxi = 0; pxi < W; pxi++) {
        const gx = pxi / G, i0 = Math.floor(gx), fx = gx - i0, o00 = (j0 * gw + i0) * NF, o10 = o00 + NF, o01 = o00 + gw * NF, o11 = o01 + NF;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        let dmin = grid[o00] * w00 + grid[o10] * w10 + grid[o01] * w01 + grid[o11] * w11;
        if (dmin < -14) continue;                                 // deep inside the cleared hexes: bare paper
        const x = X0 + pxi * st;
        if (dmin < 14) { if (IN.has(latKey(x / KS, yu))) continue; dmin = dist(x, y); if (dmin <= 0) continue; }
        for (let k = 1; k < NF; k++) F[k] = grid[o00 + k] * w00 + grid[o10 + k] * w10 + grid[o01 + k] * w01 + grid[o11 + k] * w11;
        const bi = Math.min(x - B.l, y - B.t, B.r - x, B.b - y) + (F[4] - 0.5) * 7;
        if (bi <= 0) continue;
        // the burnished ink film (coverage, with the slow fields from the grid)
        let c;
        {
          const cgx = Math.floor(x / 46 + F[2] * 1.4), cgy = Math.floor(y / 46 + F[6] * 1.4), a = PT[((cgx & 255) + ((cgy & 255) << 8))] * Math.PI;
          const ca = Math.cos(a), sa = Math.sin(a), u = x * ca + y * sa, v = -x * sa + y * ca, s = 0.8, blot = F[5];
          const stri = noise(u * 0.035, v * 0.6), salt = noise(x * 0.55, y * 0.55) * 0.6 + noise(x * 1.3 + 40, y * 1.3) * 0.4;
          c = 0.98 - 0.22 * sstep(0.5, 0.75, blot) * s - 0.16 * sstep(0.58, 0.85, stri) * s;
          c -= 0.6 * sstep(0.66, 0.78, salt + (blot - 0.5) * 0.25) * s;
          c -= 0.06 * (0.5 + 0.5 * Math.cos(y * TAU / 4.6)) * s;
          c = Math.max(0.08, Math.min(1, c));
        }
        const th = Math.atan2(y, x);
        const q = (dmin - 8 * D) / SP + 2 * (th / TAU) + (F[1] - 0.5) * 1.8, k = Math.floor(q), f = q - k;
        const rim = 7 * D + (noise(x * 0.05, y * 0.05) - 0.5) * 5 * D;
        const kc = KC + Math.sin(th * 9 + F[2] * 4) * 0.7 + (F[3] - 0.5) * 1.5;
        if (q > kc && bi > rim) {          // cleared ground: the roller only kissed the tops of the U-gouge ridges
          const q2 = q * 0.6 + F[2] * 0.6, fq = Math.floor(q2), f2 = q2 - fq, ridge = Math.min(f2, 1 - f2);
          const cc = c;
          c = 0;
          if (ridge < 0.07 + 0.06 * noise(x * 0.06, y * 0.06) && noise(th * 30 + fq * 13, fq * 7.1) > 0.4 && noise(x * 0.3, y * 0.3) > 0.3) c = 0.6 + 0.3 * noise(x * 0.2, y);
          if (q < kc + 0.5 && f > 0.15 && f < 0.85 && noise(th * 50, k) > 0.5) c = cc * 0.9;   // ragged end of the clearing
        } else {
          if (bi < 4 * D) c = Math.min(1, c + 0.12);   // ink squashed thick at the block's edge
          if (k >= 0 && k < rings.length && rings[k].on && bi > rim * 0.8) {
            const R = rings[k]; let tt = th; if (tt < R.segs[0][0]) tt += TAU;
            for (const [a, b, m, rev] of R.segs) if (tt >= a && tt <= b) {
              let u = (tt - a) / (b - a); if (rev) u = 1 - u;
              const prof = sstep(0, 0.4, u) * (1 - 0.85 * sstep(0.9, 1, u)) * (0.9 + 0.2 * Math.sin(u * 5)) * m;
              const hw = R.w * prof * (0.8 + 0.4 * noise(x * 0.03, y * 0.03)), edge = Math.abs(f - 0.5 + (noise(x * 0.08, y * 0.08) - 0.5) * 0.08);
              if (edge < hw / 2) c = 0; break;
            }
          }
        }
        if (c > 0) { const i = (py * W + pxi) * 4; px[i] = KEY_RGB[0]; px[i + 1] = KEY_RGB[1]; px[i + 2] = KEY_RGB[2]; px[i + 3] = Math.round(c * 255); }
      }
    };
    let gj = 0, py = 0;
    return {
      cv,
      next(more) {   // work until more() says stop; true once the image is finished
        while (more()) {
          if (py >= Hh) {
            cx.putImageData(im, 0, 0);
            // paper fibres show through the ink film too
            const fsc = D * RES / KS;
            cx.save(); cx.globalCompositeOperation = 'source-atop'; fibres(cx, W, Hh, fsc, Math.round(500 * (W * Hh * st * st) / (1400 * 1300)), 777, false); cx.restore();
            return true;
          }
          const need = Math.min(gh - 1, Math.floor(py / G) + 1);
          if (gj <= need) { gridRow(gj++); continue; }
          pixRow(py++);
        }
        return false;
      },
    };
  }
  const blocks = new Map();   // layout+view -> { job, done, url, els }
  const blockKey = (cells, vb) => [vb.x, vb.y, vb.w, vb.h].map(Math.round).join(',') + '|' + cells.map((c) => Math.round(c.x) + ',' + Math.round(c.y)).sort().join(';');   // a set: a symmetric board turned is the same block
  function finishBlock(b) {
    b.done = true; const cv = b.job.cv; b.job = null;
    // encode off the main thread where the browser can; the image appears as soon as it is ready
    const set = (u) => { b.url = u; for (const el of b.els) el.setAttribute('href', u); b.els = []; };
    try { if (cv.toBlob && typeof URL !== 'undefined' && URL.createObjectURL) cv.toBlob((bl) => set(bl ? URL.createObjectURL(bl) : cv.toDataURL())); else set(cv.toDataURL()); } catch (e) { set(cv.toDataURL()); }
  }
  function entry(H, cells, vb) {
    const key = blockKey(cells, vb); let b = blocks.get(key);
    if (b) { blocks.delete(key); blocks.set(key, b); return b; }
    b = { job: blockJob(H, cells, vb), done: false, url: null, els: [] };
    blocks.set(key, b);
    while (blocks.size > 9) { const k0 = blocks.keys().next().value, o = blocks.get(k0); blocks.delete(k0); idleQ = idleQ.filter((x) => x !== o); if (o.url && o.url.startsWith('blob:')) try { URL.revokeObjectURL(o.url); } catch (e) {} }
    return b;
  }
  function blockFor(H, cells, vb) {
    const b = entry(H, cells, vb);
    if (!b.done) { b.job.next(() => true); finishBlock(b); idleQ = idleQ.filter((x) => x !== b); }
    return b;
  }
  // after a draw, quietly render the board turned one step either way, so a rotation finds its block ready
  let idleQ = [], idleOn = false;
  function pump() {
    if (idleOn || !idleQ.length) return; idleOn = true;
    const ric = (typeof requestIdleCallback === 'function') ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(() => f({ timeRemaining: () => 10, didTimeout: false }), 50);
    const tick = (dl) => {
      const t0 = performance.now(), more = () => performance.now() - t0 < 10 && (dl.didTimeout || dl.timeRemaining() > 1.5);
      while (idleQ.length && more()) { const b = idleQ[0]; if (b.done) { idleQ.shift(); continue; } if (b.job.next(more)) { finishBlock(b); idleQ.shift(); } }
      if (idleQ.length) ric(tick); else idleOn = false;
    };
    ric(tick);
  }
  function prefetch(H, cells, vb) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const c of cells) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y); }
    const S = H.S || 50, padL = x0 - S - vb.x, padT = y0 - S - vb.y, padR = vb.x + vb.w - (x1 + S), padB = vb.y + vb.h - (y1 + S);
    if (Math.abs(padL - padR) > 0.6 || padL < 0 || padT < 0) return;   // not the framing we can predict
    for (const dir of [1, -1]) {
      const a = Math.PI / 3 * dir, ca = Math.cos(a), sa = Math.sin(a);
      const rc = cells.map((c) => ({ x: +(c.x * ca - c.y * sa).toFixed(3), y: +(c.x * sa + c.y * ca).toFixed(3) }));
      let X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9; for (const c of rc) { X0 = Math.min(X0, c.x); X1 = Math.max(X1, c.x); Y0 = Math.min(Y0, c.y); Y1 = Math.max(Y1, c.y); }
      const nvb = { x: X0 - S - padL, y: Y0 - S - padT, w: X1 - X0 + 2 * S + padL + padR, h: Y1 - Y0 + 2 * S + padT + padB };
      const b = entry(H, rc, nvb); if (!b.done && !idleQ.includes(b)) idleQ.push(b);
    }
    pump();
  }

  // ---------- small vector previews (no textures; they run before build) ----------
  const pvId = () => P + 'pv' + Math.random().toString(36).slice(2, 8);
  const pvHex = (cx, cy, r) => hexXY(cx, cy, r).map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const pvComb = (V, s, n, L, cx, cy) => { const [x0, y0] = V[s], [x1, y1] = V[(s + 1) % 6]; let d = ''; for (let k = 0; k < n; k++) { const f = 0.15 + 0.7 * k / (n - 1), bx = x0 + (x1 - x0) * f, by = y0 + (y1 - y0) * f, ix = cx - bx, iy = cy - by, l = Math.hypot(ix, iy), len = L * (0.4 + 0.6 * Math.sin(Math.PI * k / (n - 1))); d += vcut(bx, by, bx + ix / l * len, by + iy / l * len, 1.3, 0); } return d; };
  function shavingPath(R, r) {   // a gouged strip curling like a spring, as [front path, back path]
    const turns = 2.1 + r() * 0.7, N = 60, W = R * 0.3, len = R * (2.6 + r()), ph = r() * 3, C = [];
    for (let i = 0; i <= N; i++) { const u = i / N, th = u * turns * 6.283, rr = R * (0.55 + 0.45 * (1 - u)); C.push([u * len - len / 2 + Math.cos(th) * rr * 0.5, Math.sin(th) * rr * 0.62, th]); }
    let fr = '', bk = '';
    for (let i = 0; i < N; i++) {
      const [x0, y0, t0] = C[i], [x1, y1] = C[i + 1], tx = x1 - x0, ty = y1 - y0, L = Math.hypot(tx, ty) || 1, nx = -ty / L, ny = tx / L;
      const tw = Math.cos(t0 + ph), w = W * (0.25 + 0.75 * Math.abs(tw)) * Math.min(1, i / 6 + 0.3, (N - i) / 6 + 0.3) / 2;
      const q = `M${(x0 + nx * w).toFixed(1)},${(y0 + ny * w).toFixed(1)}L${(x1 + nx * w).toFixed(1)},${(y1 + ny * w).toFixed(1)}L${(x1 - nx * w).toFixed(1)},${(y1 - ny * w).toFixed(1)}L${(x0 - nx * w).toFixed(1)},${(y0 - ny * w).toFixed(1)}Z`;
      if (Math.sin(t0) < 0) fr += q; else bk += q;
    }
    return [fr, bk];
  }

  return {
    id: ID,
    name: 'Linocut',
    blurb: 'Transparent oil inks burnished onto buff tissue, under a Prussian-blue key cut in swirling V-tool bands.',
    fonts: [FONT],
    ramp: RAMP,
    names: { palette: 'Grosvenor Inks', tray: 'Key Block', finish: 'Burnished Block', font: 'Carved Slab', counts: 'Cut Oval', walls: 'Standing Ridge', trail: 'Key Line', party: 'Lino Shavings' },

    build(H) {
      ensurePT();
      const T = TEX;
      // 1) mottle: paper showing through a thin colour ink (transparent where the ink took)
      { const n = 512, cv = H.canvas(n, n), cx = cv.getContext('2d'), im = cx.createImageData(n, n);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = coverage(x * 1.6 + 300, y * 1.6 + 700, 1.1), p = paperPx(x, y), i = (y * n + x) * 4;
          im.data[i] = p[0]; im.data[i + 1] = p[1]; im.data[i + 2] = p[2]; im.data[i + 3] = Math.round((1 - c) * 235); }
        cx.putImageData(im, 0, 0); T.mottle = cv.toDataURL(); }
      // 2) key ink: Prussian blue, burnished, opaque (letters, walls, counts)
      { const n = 384, cv = H.canvas(n, n), cx = cv.getContext('2d'), im = cx.createImageData(n, n);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = Math.min(1, coverage(x * 1.4 + 1100, y * 1.4 + 90, 0.55) + 0.08), p = paperPx(x, y), i = (y * n + x) * 4;
          for (let k = 0; k < 3; k++) im.data[i + k] = p[k] * (1 - c) + KEY_RGB[k] * c; im.data[i + 3] = 255; }
        cx.putImageData(im, 0, 0); T.key = cv.toDataURL('image/jpeg', 0.9); }
      // 3) the tissue itself, as a tile that repeats (the tray): laid and chain lines, a formation cloud, fibres
      { const n = 512, cv = H.canvas(n, n), cx = cv.getContext('2d'), im = cx.createImageData(n, n);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          let s = 0, a = 0.5, nn = 0; for (let o = 0; o < 4; o++) { const m = 6 << o; s += a * noiseW(x * m / 512 + o * 17, y * m / 512 - o * 9, m, m); nn += a; a *= 0.5; }
          const cloud = (s / nn - 0.5) * 16 + (noiseW(x * 0.25, y * 0.25, 128, 128) - 0.5) * 6;
          const laid = Math.cos(y * Math.PI * 2 / (512 / 111)) * 2.2 + (noiseW(x * 26 / 512, y * 0.5, 26, 256) - 0.5) * 2;
          const cxm = x % 102.4, chain = Math.exp(-((cxm - 51.2) ** 2) / 14) * 6;
          const k = cloud + laid - chain, i = (y * n + x) * 4;
          im.data[i] = PAPER_RGB[0] + k; im.data[i + 1] = PAPER_RGB[1] + k * 0.97; im.data[i + 2] = PAPER_RGB[2] + k * 0.9; im.data[i + 3] = 255;
        }
        cx.putImageData(im, 0, 0); fibres(cx, n, n, 1, 120, 4242, true); T.paper = cv.toDataURL('image/jpeg', 0.92); }
      // 4) the deckle: a frame for border-image, torn tissue fading to nothing at the outer edge
      { const n = 64, e = 12, cv = H.canvas(n, n), cx = cv.getContext('2d'), im = cx.createImageData(n, n);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const i = (y * n + x) * 4, d = Math.min(x, y, n - 1 - x, n - 1 - y);
          const along = d === x || d === n - 1 - x ? y : x;
          const edge = 4.5 + (noise(along * 0.21 + (d === x ? 0 : d === y ? 50 : d === n - 1 - x ? 100 : 150), 3.3) - 0.5) * 6 + (noise(along * 0.9, 9.1) - 0.5) * 2;
          const p = paperPx(x * 2, y * 2), a = sstep(edge - 1.2, edge + 1.2, d);
          im.data[i] = p[0] + 6 * (1 - a); im.data[i + 1] = p[1] + 6 * (1 - a); im.data[i + 2] = p[2] + 4 * (1 - a); im.data[i + 3] = Math.round(255 * a);
        }
        cx.putImageData(im, 0, 0); T.deckle = cv.toDataURL(); T.deckleE = e; }
    },

    defs(defs, H) {
      const T = TEX;
      defs.insertAdjacentHTML('beforeend',
        `<pattern id="${P}mottle" patternUnits="userSpaceOnUse" width="230" height="230"><image href="${T.mottle}" width="230" height="230" preserveAspectRatio="none"/></pattern>` +
        `<pattern id="${P}key" patternUnits="userSpaceOnUse" width="150" height="150"><image href="${T.key}" width="150" height="150" preserveAspectRatio="none"/></pattern>` +
        // the knife: nicked, slightly wandering edges on everything the key block prints
        `<filter id="${P}carve" x="-10%" y="-10%" width="120%" height="120%">` +
        `<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="3" result="w"/>` +
        `<feDisplacementMap in="SourceGraphic" in2="w" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="a"/>` +
        `<feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="1" seed="8" result="n"/>` +
        `<feDisplacementMap in="a" in2="n" scale="1.4" xChannelSelector="R" yChannelSelector="G"/></filter>`);
    },

    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t, H) {   // cleared right down to paper with a U-gouge; the roller kissed the tops of the ridges it left (chatter)
        const r = H.rng(seedOf(H, t, 11)); let d = '';
        const a = -0.45 + r() * 0.25, ca = Math.cos(a), sa = Math.sin(a);
        for (let k = 0; k < 13; k++) {
          const off = -33 + k * 5.4 + (r() - 0.5) * 1.6, half = Math.sqrt(Math.max(0, 40 * 40 - off * off)) * 0.92;
          let c0 = -half + r() * 6;
          while (c0 < half - 4) {
            const len = 8 + r() * 22;
            if (r() < 0.5) {
              const c1 = Math.min(half, c0 + len), ax = t.x + ca * c0 - sa * off, ay = t.y + sa * c0 + ca * off, bx = t.x + ca * c1 - sa * off, by = t.y + sa * c1 + ca * off;
              d += vcut(ax, ay, bx, by, 0.6 + r() * 1.1, (r() - 0.5) * 1.6);
            }
            c0 += len + 2 + r() * 9;
          }
        }
        g.append(H.mk('polygon', { points: H.hexPts(t.x, t.y, H.R), fill: PAPER, 'fill-opacity': 0.4 }));
        g.append(H.mk('path', { d, fill: `url(#${P}key)`, opacity: 0.6, filter: `url(#${P}carve)` }));
      },
      light: true,
      apply(el, H) {
        const T = TEX;
        el.style.background = T.paper ? `url(${T.paper}) 0 0 / 256px 256px, ${PAPER}` : PAPER;
        el.style.backgroundClip = 'padding-box';
        el.style.borderRadius = '2px';
        if (T.deckle) { el.style.border = '6px solid transparent'; el.style.borderImage = `url(${T.deckle}) ${T.deckleE} / 6px round`; }
        el.style.boxShadow = '0 2px 3px rgba(0,0,0,.22), 0 10px 18px rgba(30,20,10,.26)';
        el.style.color = KEY;
      },
      under(g, H, info) {
        const cells = (info && info.cells) || []; if (!cells.length) return;
        let vb = null; const sv = g.ownerSVGElement;
        if (sv && sv.viewBox && sv.viewBox.baseVal && sv.viewBox.baseVal.width > 10) { const b = sv.viewBox.baseVal; vb = { x: b.x, y: b.y, w: b.width, h: b.height }; }
        if (!vb) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const c of cells) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y); } vb = { x: x0 - H.S - 8, y: y0 - H.S - 8, w: x1 - x0 + 2 * H.S + 16, h: y1 - y0 + 2 * H.S + 16 }; }
        const b = blockFor(H, cells, vb);
        prefetch(H, cells, vb);
        const img = H.mk('image', { x: vb.x, y: vb.y, width: vb.w, height: vb.h, preserveAspectRatio: 'none' });
        if (b.url) img.setAttribute('href', b.url); else b.els.push(img);
        g.append(img);
      },
    },

    finish: {
      tile(g, t, H) {
        const r = H.rng(seedOf(H, t)), f = norm(t.fill);
        let si = f ? RAMP.indexOf(f) : -1;
        const blocks = si >= 0 ? STEPS[si].map((k) => [INK[k].c, INK[k].o]) : [[t.fill, INK[STEPS[Math.max(0, Math.min(8, t.idx | 0))][0]].o]];
        // colour blocks: one or two transparent inks, each block a hair off register
        blocks.forEach(([c, o], n) => g.append(H.mk('path', Object.assign({ d: roughHex(t.x + o[0], t.y + o[1], 45.2, r), fill: c, stroke: shade(c, 0.86), 'stroke-width': 1.1, 'stroke-opacity': 0.45 }, n ? { style: 'mix-blend-mode:multiply' } : {}))));
        // the burnished ink film: paper and laid lines grinning through
        g.append(H.mk('path', { d: roughHex(t.x, t.y, 47.5, r, 0.2), fill: `url(#${P}mottle)` }));
        // V-tool cuts in the colour block: a comb of tapering cuts driven in from an edge, long and short in a rhythm,
        // kept off the foot of the tile, where the count sits
        const V = hexXY(t.x, t.y, 45.4);
        let d = '';
        const opts = [[0, 0.1, 0.9], [1, 0.08, 0.5], [2, 0.5, 0.92], [3, 0.1, 0.9], [4, 0.1, 0.9], [5, 0.1, 0.9]];
        const nE = r() < 0.15 ? 0 : 1 + (r() < 0.4), skew = (r() - 0.5) * 0.5;
        for (let q = 0; q < nE; q++) {
          const [s, f0, f1] = opts.splice(Math.floor(r() * opts.length), 1)[0], [x0, y0] = V[s], [x1, y1] = V[(s + 1) % 6];
          const ex = x1 - x0, ey = y1 - y0, L = Math.hypot(ex, ey), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ix = (t.x - mx) / 39.3, iy = (t.y - my) / 39.3;
          const n = Math.round((f1 - f0) * (12 + r() * 4)), Lmax = 9 + r() * 6, mode = Math.floor(r() * 3);
          for (let k = 0; k < n; k++) {
            const u = n > 1 ? k / (n - 1) : 0.5, ff = f0 + (f1 - f0) * (u + (r() - 0.5) * 0.06);
            const len = Lmax * (mode === 0 ? 0.35 + 0.65 * Math.sin(Math.PI * u) : mode === 1 ? 0.3 + 0.7 * u : (k % 2 ? 0.55 : 1)) * (0.8 + r() * 0.4);
            const bx = x0 + ex * ff - ix * 1.2, by = y0 + ey * ff - iy * 1.2, dx = ix + ex / L * skew, dy = iy + ey / L * skew, w = 0.95 + r() * 0.45, tx = bx + dx * len, ty = by + dy * len, bw = (r() - 0.5) * 0.8;
            d += `M${(bx - ex / L * w).toFixed(1)},${(by - ey / L * w).toFixed(1)}Q${((bx + tx) / 2 - ex / L * w * 0.55 + ix * bw).toFixed(1)},${((by + ty) / 2 - ey / L * w * 0.55 + iy * bw).toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}Q${((bx + tx) / 2 + ex / L * w * 0.45).toFixed(1)},${((by + ty) / 2 + ey / L * w * 0.45).toFixed(1)} ${(bx + ex / L * w).toFixed(1)},${(by + ey / L * w).toFixed(1)}Z`;
          }
        }
        // a knife over-cut at one corner
        { const c = V[[3, 4, 5][Math.floor(r() * 3)]], ux = (t.x - c[0]) / 45, uy = (t.y - c[1]) / 45, L = 5 + r() * 4; d += vcut(c[0] + ux, c[1] + uy, c[0] + ux * L + uy * 1.5, c[1] + uy * L - ux * 1.5, 0.9, 0); }
        g.append(H.mk('path', { d, fill: PAPER, opacity: 0.93 }));
        // selected: a ring cut round the picked letter, standing proud in the key
        if (t.sel) {
          const kx = t.x + KOFF[0], ky = t.y + KOFF[1] - 6, sg = H.mk('g', { filter: `url(#${P}carve)` });
          sg.append(H.mk('circle', { cx: kx, cy: ky, r: 24.5, fill: 'none', stroke: PAPER, 'stroke-width': 8 }));
          sg.append(H.mk('circle', { cx: kx, cy: ky, r: 24.5, fill: 'none', stroke: `url(#${P}key)`, 'stroke-width': 3.6 }));
          g.append(sg);
        }
      },
      ink() { return null; },
    },

    font: {
      letter(g, t, H) {   // a slab capital carved into the key; the colour block was cleared a little wide round it, so paper rims it
        const r = H.rng(seedOf(H, t, 3)), kx = t.x + KOFF[0], ky = t.y + KOFF[1], rot = ((r() - 0.5) * 6).toFixed(1);
        const kg = H.mk('g', { filter: `url(#${P}carve)` });
        const e = H.mk('text', { x: kx, y: ky - 5, transform: `rotate(${rot} ${kx} ${ky - 6})`, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': `'${FONT}', Georgia, serif`, 'font-size': 37, fill: `url(#${P}key)`, stroke: PAPER, 'stroke-width': 4.2, 'stroke-linejoin': 'round', 'paint-order': 'stroke' });
        e.textContent = t.letter; kg.append(e); g.append(kg);
      },
    },

    counts: {
      count(g, t, H) {   // numerals cut out of a small oval of key ink at the foot of the tile
        const s = String(t.n), kx = t.x + KOFF[0], ky = t.y + KOFF[1], w = 7.2 + s.length * 4.2, cy = ky + 27.5;
        const cr = H.rng(seedOf(H, t, 5));
        let p = ''; for (let i = 0; i <= 10; i++) { const a = i / 10 * 6.283, rr = 1 + (cr() - 0.5) * 0.1; p += (i ? 'L' : 'M') + (kx + Math.cos(a) * w * rr).toFixed(1) + ',' + (cy + Math.sin(a) * 7.8 * rr).toFixed(1); }
        const kg = H.mk('g', { filter: `url(#${P}carve)` });
        kg.append(H.mk('path', { d: p + 'Z', fill: `url(#${P}key)`, stroke: PAPER, 'stroke-width': 1.6 }));
        const e = H.mk('text', { x: kx, y: cy + 0.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': `'${FONT}', Georgia, serif`, 'font-size': 12.5, fill: PAPER });
        e.textContent = s; kg.append(e); g.append(kg);
      },
    },

    walls: {
      wall(g, pts, H) {   // one long ridge left standing in the key: a single band through every bend
        const p = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let i = 0; i < pts.length; i += 2) { const x = pts[i] + KOFF[0], y = pts[i + 1] + KOFF[1]; p.push(x.toFixed(1) + ',' + y.toFixed(1)); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const kg = H.mk('g', { filter: `url(#${P}carve)` });
        kg.append(H.mk('rect', { x: x0 - 9, y: y0 - 9, width: x1 - x0 + 18, height: y1 - y0 + 18, fill: 'none' }));   // gives the filter a box even when the run is straight
        kg.append(H.mk('polyline', { points: p.join(' '), fill: 'none', stroke: PAPER, 'stroke-opacity': 0.9, 'stroke-width': 12.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));   // the ground cleared either side
        kg.append(H.mk('polyline', { points: p.join(' '), fill: 'none', stroke: `url(#${P}key)`, 'stroke-width': 10.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        g.append(kg);
      },
    },

    trail: {
      trail(g, pts, H) {   // a thin key line, cleared either side, stopping short of each picked letter
        let d = '', x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let i = 1; i < pts.length; i++) {
          let [ax, ay] = pts[i - 1], [bx, by] = pts[i]; ay -= 6; by -= 6;
          const L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
          const sx = ax + ux * 30 + KOFF[0], sy = ay + uy * 30 + KOFF[1], ex = bx - ux * 30 + KOFF[0], ey = by - uy * 30 + KOFF[1];
          d += `M${sx.toFixed(1)},${sy.toFixed(1)}L${ex.toFixed(1)},${ey.toFixed(1)}`;
          x0 = Math.min(x0, sx, ex); x1 = Math.max(x1, sx, ex); y0 = Math.min(y0, sy, ey); y1 = Math.max(y1, sy, ey);
        }
        if (!d) return;
        const kg = H.mk('g', { filter: `url(#${P}carve)` });
        kg.append(H.mk('rect', { x: x0 - 9, y: y0 - 9, width: x1 - x0 + 18, height: y1 - y0 + 18, fill: 'none' }));
        kg.append(H.mk('path', { d, fill: 'none', stroke: PAPER, 'stroke-width': 9.5, 'stroke-linecap': 'round' }));
        kg.append(H.mk('path', { d, fill: 'none', stroke: `url(#${P}key)`, 'stroke-width': 4.4, 'stroke-linecap': 'round' }));
        g.append(kg);
      },
    },

    party: {
      // a shower of curled lino shavings, inked blue on top and raw cork-brown underneath, flicked off the block
      start(ctx, W, Ht, cx, cy, H, info) {
        const R = Math.random, dpr = 2, bb = (info && info.board) || { left: cx - 200, top: cy - 180, width: 400, height: 360 };
        const sprites = [];
        for (let v = 0; v < 10; v++) {
          const r = rngF(v * 19 + 4), Rr = 11 + r() * 6, turns = 2.1 + r() * 0.7, N = 90, Wd = Rr * 0.34, len = Rr * (2.6 + r()), ph = r() * 3;
          const S = Math.ceil((len + Rr * 1.6) * 1.3), a = H.canvas(S * dpr, S * dpr), x = a.getContext('2d');
          x.scale(dpr, dpr); x.translate(S / 2, S / 2);
          const C = []; for (let i = 0; i <= N; i++) { const u = i / N, th = u * turns * 6.283, rr = Rr * (0.55 + 0.45 * (1 - u)); C.push([u * len - len / 2 + Math.cos(th) * rr * 0.5, Math.sin(th) * rr * 0.62, th]); }
          for (let i = 0; i < N; i++) {
            const [x0, y0, t0] = C[i], [x1, y1] = C[i + 1], tx = x1 - x0, ty = y1 - y0, L = Math.hypot(tx, ty) || 1, nx = -ty / L, ny = tx / L;
            const tw = Math.cos(t0 + ph), w = Wd * (0.25 + 0.75 * Math.abs(tw)) * Math.min(1, i / 6 + 0.3, (N - i) / 6 + 0.3) / 2, front = Math.sin(t0) < 0;
            x.fillStyle = front ? (tw > 0 ? '#22304f' : '#2a3a5e') : (tw > 0 ? '#b39468' : '#8e714c'); x.strokeStyle = front ? '#22304f' : '#9c7f57'; x.lineWidth = 0.5;
            x.beginPath(); x.moveTo(x0 + nx * w, y0 + ny * w); x.lineTo(x1 + nx * w, y1 + ny * w); x.lineTo(x1 - nx * w, y1 - ny * w); x.lineTo(x0 - nx * w, y0 - ny * w); x.closePath(); x.fill(); x.stroke();
          }
          const cv = H.canvas(S * dpr, S * dpr), y = cv.getContext('2d');   // the shaving again, with the little shadow it casts
          y.shadowColor = 'rgba(26,18,10,.42)'; y.shadowBlur = 3 * dpr; y.shadowOffsetX = 1 * dpr; y.shadowOffsetY = 2.5 * dpr; y.drawImage(a, 0, 0);
          sprites.push({ cv, S });
        }
        const n = Math.round(Math.min(36, 16 + (bb.width * bb.height) / 16000));
        const ps = Array.from({ length: n }, () => {
          const sx = bb.left + bb.width * (0.12 + R() * 0.76), sy = bb.top + bb.height * (0.15 + R() * 0.7), out = (sx - cx) / Math.max(80, bb.width / 2);
          return { x: sx, y: sy, vx: out * (2 + R() * 3) + (R() - 0.5) * 3, vy: -(4.5 + R() * 6), a: R() * 6.283, va: (R() - 0.5) * 0.22, f: R() * 6.283, vf: 0.06 + R() * 0.12, s: sprites[Math.floor(R() * sprites.length)], sc: 1 + R() * 0.5, t0: R() * 600 };
        });
        return {
          dur: 3600, stillT: 820,
          frame(t, k) {
            for (const p of ps) {
              if (t < p.t0) continue;
              if (!p.live) { p.live = 1; }
              p.vy += 0.24 * k; p.vx *= 0.992 ** k; p.vy *= 0.996 ** k;
              p.x += p.vx * k; p.y += p.vy * k; p.a += p.va * k; p.f += p.vf * k;
              if (p.y > Ht + 60) continue;
              const S = p.s.S * p.sc, fl = Math.cos(p.f);
              ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.scale(1, (fl < 0 ? -1 : 1) * (0.6 + 0.4 * Math.abs(fl)));
              ctx.drawImage(p.s.cv, -S / 2, -S / 2, S, S); ctx.restore();
            }
          },
        };
      },
    },

    preview: {
      tray() {   // a corner of the key block on tissue, with swirling V-tool bands
        let d = ''; const r = rngF(31);
        for (let k = 0; k < 9; k++) { const R0 = 10 + k * 5.2; let a = -0.2 + r() * 0.4; while (a < 1.75) { const l = 0.25 + r() * 0.55, w = 0.6 + r() * 0.9; const p = (aa, rr) => [-34 + Math.cos(aa) * rr, -26 + Math.sin(aa) * rr]; const [ax, ay] = p(a, R0), [bx, by] = p(a + l, R0 + 1.4); d += vcut(ax, ay, bx, by, w, 1.6); a += l + 0.04 + r() * 0.12; } }
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="${PAPER}"/><path d="M-24,-17L23.6,-17.4L24.2,17.2L-23.8,17.5Z" fill="${KEY}"/><path d="${d}" fill="${PAPER}"/><polygon points="${pvHex(14, 8, 15)}" fill="${PAPER}"/><polygon points="${pvHex(14, 8, 13.4)}" fill="#f5b935"/></svg>`;
      },
      finish() {
        const V = hexXY(0, 0, 25);
        return `<svg viewBox="-28 -28 56 56"><polygon points="${pvHex(0.5, 0.5, 25.5)}" fill="#efdc5c"/><polygon points="${pvHex(-0.6, -0.4, 25.5)}" fill="#96d0e6" style="mix-blend-mode:multiply"/><path d="${pvComb(V, 4, 9, 11, 0, 0)}${pvComb(V, 0, 8, 9, 0, 0)}" fill="${PAPER}" opacity=".95"/></svg>`;
      },
      font() {
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="#f5b935"/><g font-family="'${FONT}', Georgia, serif" font-size="27" text-anchor="middle" dominant-baseline="central" fill="${KEY}" stroke="${PAPER}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"><text x="-11" y="1" transform="rotate(-3 -11 1)">Q</text><text x="11" y="1" transform="rotate(2.5 11 1)">r</text></g></svg>`;
      },
      counts() {
        return `<svg viewBox="-30 -36 60 56"><polygon points="${pvHex(0, -8, 26)}" fill="#3ea595"/><ellipse cx="0" cy="8" rx="11.4" ry="7.8" fill="${KEY}" stroke="${PAPER}" stroke-width="1.6"/><text x="0" y="8.6" text-anchor="middle" dominant-baseline="central" font-family="'${FONT}', Georgia, serif" font-size="12.5" fill="${PAPER}">3</text></svg>`;
      },
      walls() {
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="${PAPER}"/><polygon points="${pvHex(-22, -10, 22)}" fill="#e3502f"/><polygon points="${pvHex(22, 6, 22)}" fill="#3f87c7"/><polyline points="-6,-24 -1,-2 16,20" fill="none" stroke="${KEY}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      },
      trail() {
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="#efdc5c"/><circle cx="-14" cy="4" r="9" fill="none" stroke="${PAPER}" stroke-width="4.5"/><circle cx="-14" cy="4" r="9" fill="none" stroke="${KEY}" stroke-width="2"/><circle cx="14" cy="-4" r="9" fill="none" stroke="${PAPER}" stroke-width="4.5"/><circle cx="14" cy="-4" r="9" fill="none" stroke="${KEY}" stroke-width="2"/><path d="M-3,0.9L3,-0.9" stroke="${PAPER}" stroke-width="5" stroke-linecap="round"/><path d="M-3,0.9L3,-0.9" stroke="${KEY}" stroke-width="2.2" stroke-linecap="round"/><text x="-14" y="4.5" text-anchor="middle" dominant-baseline="central" font-family="'${FONT}', Georgia, serif" font-size="11" fill="${KEY}">G</text><text x="14" y="-3.5" text-anchor="middle" dominant-baseline="central" font-family="'${FONT}', Georgia, serif" font-size="11" fill="${KEY}">O</text></svg>`;
      },
      party() {
        const out = []; [[-12, -4, 9, 18], [13, -7, 7.5, -32], [4, 11, 7, 160]].forEach(([x, y, R, rot], i) => { const [fr, bk] = shavingPath(R, rngF(i * 19 + 4)); out.push(`<g transform="translate(${x} ${y}) rotate(${rot})"><path d="${bk}" fill="#a68660" stroke="#9c7f57" stroke-width=".4"/><path d="${fr}" fill="#22304f" stroke="#22304f" stroke-width=".4"/></g>`); });
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="${PAPER}"/>${out.join('')}</svg>`;
      },
    },
  };
})());
