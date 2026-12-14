// Front Matter: an 1880s London book open at its frontispiece. Marbled-paper specimens (Spanish stone, Stormont lace,
// combed Nonpareil, each simulated with Jaffer's mathematical-marbling transforms) pasted down at two corners on aged
// wove plate paper sunk in a plate mark; Caslon letters on oval paper labels with red numerals; a thick-and-thin
// printer's rule for walls; a crimson silk bookmark ribbon for the trail. Ported from mockups/media/marbled.html.
defMedium((() => {
  const ID = 'marbled', P = 'm-marbled-';
  const INK = '#211a14', RED = '#b3321f', LABEL = '#f3ead4', PAPER = '#f1e8d2';
  const FONT = "'Libre Caslon Text',Georgia,'Times New Roman',serif";
  // the bath for each step, as a Victorian marbler would set it: [vein thrown first, dark floated on the bath, a second colour, the ground, the paper]
  const RAMPC = ['#ece2cb', '#d2a24a', '#a8452f', '#c46a7a', '#6b4a32', '#6f8a4a', '#6b7a8c', '#1f4a5c', '#2d3e6e'];
  const DARK = ['#5a1c16', '#5e2a10', '#5a3a0e', '#3e4614', '#21432a', '#0f3438', '#142e52', '#1d2048', '#2a1a40'];
  const SECOND = ['#e6c27a', '#ead9a8', '#b9472f', '#a3442e', '#dcc888', '#d9c48a', '#cfb886', '#c9a95e', '#d0b070'];
  const VEINC = ['#232842', '#2b3350', '#26283c', '#2a2c30', '#8a2a22', '#8c2c24', '#9a2a22', '#8c2a2a', '#2a1830'];
  const FAM = ['spanish', 'stormont', 'nonpareil'];
  const SN = 384, SU = 192;          // a simulated sheet: SN px square, laid down as SU board units (2 px a unit)
  const LV = (() => { const l = [-.6, -.55, .5], n = Math.hypot(...l); return l.map((v) => v / n); })();   // the raking light, upper left
  let HH = null, WTS = null, PAPERS = null, built = false;
  const SHEETS = new Map(), HEXN = new Map(), PATS = new Set();
  const TIME = {};   // build and painting costs (ms), exposed as .timing for the maintainer

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const sq = (a) => a * a;
  const rng = (seed) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  const hash3 = (a, b, c = 0) => ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) >>> 0;
  const f1 = (v) => (+v).toFixed(1);
  const ptsStr = (p) => p.map((q) => f1(q[0]) + ',' + f1(q[1])).join(' ');
  const hexA = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const hexS = (cx, cy, r) => ptsStr(hexA(cx, cy, r));
  const el = (tag, attrs, parent) => { const e = HH.mk(tag, attrs); if (parent) parent.append(e); return e; };
  // a filter's region is a share of its element's bounding box, which is zero-wide for a straight vertical or horizontal
  // run: an invisible frame around the points gives every filtered group a real box
  const frame = (g, pts, pad) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    el('rect', { x: f1(x0 - pad), y: f1(y0 - pad), width: f1(x1 - x0 + 2 * pad), height: f1(y1 - y0 + 2 * pad), fill: 'none' }, g);
  };

  // ---------- periodic value noise (0..1) ----------
  function noise(W, H, octs, seed) {
    const out = new Float32Array(W * H), rnd = rng(seed); let tot = 0;
    for (const o of octs) {
      const gx = o.cx || Math.max(1, Math.round(W / o.c)), gy = o.cy || Math.max(1, Math.round(H / o.c));
      const g = new Float32Array(gx * gy); for (let i = 0; i < g.length; i++) g[i] = rnd();
      const X0 = new Int32Array(W), X1 = new Int32Array(W), TX = new Float32Array(W);
      for (let x = 0; x < W; x++) { const f = x / W * gx, i = Math.floor(f), t = f - i; X0[x] = i % gx; X1[x] = (i + 1) % gx; TX[x] = t * t * (3 - 2 * t); }
      for (let y = 0; y < H; y++) {
        const f = y / H * gy, j = Math.floor(f), t0 = f - j, ty = t0 * t0 * (3 - 2 * t0), r0 = (j % gy) * gx, r1 = ((j + 1) % gy) * gx;
        for (let x = 0; x < W; x++) { const a = g[r0 + X0[x]], b = g[r0 + X1[x]], c = g[r1 + X0[x]], d = g[r1 + X1[x]], tx = TX[x]; const top = a + (b - a) * tx, bot = c + (d - c) * tx; out[y * W + x] += (top + (bot - top) * ty) * o.a; }
      }
      tot += o.a;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }

  // ================= MARBLING: a simulated bath =================
  // After Lu, Jaffer et al., "Mathematical Marbling" (IEEE CG&A 2012): an ink drop of radius r at C moves every earlier
  // point P to C + (P-C)·sqrt(1 + r²/|P-C|²) (area-preserving), squeezing earlier colours into veins; a tine line shears
  // the size along itself by z·u^d. A pixel is coloured by running the operations backwards until it lands in a drop.
  const MB = (() => {
    function batch(drops, N, M, cell, reach = 4.8, pad = 5) {
      for (const d of drops) { d.r2 = d.r * d.r; d.R = d.r * reach + pad; d.R2 = d.R * d.R; d.T = d.R * .38; }
      const G = Math.ceil((N + 2 * M) / cell), lists = Array.from({ length: G * G }, () => []);
      drops.forEach((d, k) => {
        const i0 = Math.max(0, Math.floor((d.x - d.R + M) / cell)), i1 = Math.min(G - 1, Math.floor((d.x + d.R + M) / cell));
        const j0 = Math.max(0, Math.floor((d.y - d.R + M) / cell)), j1 = Math.min(G - 1, Math.floor((d.y + d.R + M) / cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) lists[j * G + i].push(k);
      });
      const n = drops.length, B = { drops, G, M, cell, lists: lists.map((l) => Int32Array.from(l.reverse())), x: new Float64Array(n), y: new Float64Array(n), r: new Float64Array(n), r2: new Float64Array(n), R: new Float64Array(n), R2: new Float64Array(n), T: new Float64Array(n) };
      drops.forEach((d, k) => { B.x[k] = d.x; B.y[k] = d.y; B.r[k] = d.r; B.r2[k] = d.r2; B.R[k] = d.R; B.R2[k] = d.R2; B.T[k] = d.T; });
      return B;
    }
    const XY = new Float64Array(2);   // the point being walked back (a typed array, so the hot loop allocates nothing)
    function back(B, lim0) {
      const G = B.G, M = B.M, cell = B.cell, lists = B.lists, DX = B.x, DY = B.y, Rr = B.r, Rr2 = B.r2, RR = B.R, RR2 = B.R2, TT = B.T;
      let lim = lim0 == null ? DX.length : lim0, ci = -1, L = null, p = 0, x = XY[0], y = XY[1];
      for (;;) {
        const i = Math.floor((x + M) / cell), j = Math.floor((y + M) / cell);
        if (i < 0 || j < 0 || i >= G || j >= G) { XY[0] = x; XY[1] = y; return -1; }
        const c = j * G + i;
        if (c !== ci) { ci = c; L = lists[c]; let lo = 0, hi = L.length; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m] >= lim) lo = m + 1; else hi = m; } p = lo; }
        let moved = false;
        const Ln = L.length;
        for (; p < Ln; p++) {
          const k = L[p], dx = x - DX[k], dy = y - DY[k], q = dx * dx + dy * dy;
          if (q >= RR2[k]) continue;
          const r2 = Rr2[k];
          if (q < r2) { XY[0] = Math.sqrt(q) / Rr[k]; XY[1] = y; return k; }
          const a = Math.sqrt(q); let del = a - Math.sqrt(q - r2); const T = TT[k];
          if (a > T) { const t = (a - T) / (RR[k] - T); del *= 1 - t * t * (3 - 2 * t); }
          const s = (a - del) / a; x = DX[k] + dx * s; y = DY[k] + dy * s; lim = k; p++; moved = true; break;
        }
        if (!moved) { XY[0] = x; XY[1] = y; return -1; }
      }
    }
    // the four nearest tines: u^(m+sp), u^m, u^(sp-m), u^(2sp-m), from one exp (alternate tines pull the other way)
    function tineBack(op) {
      const ax = op.dir === 'y' ? 0 : 1, coord = XY[ax], f = Math.floor((coord - op.x0) / op.sp), m = coord - op.x0 - f * op.sp;
      const A = Math.exp(op.lu * m), U = op.U, B = U / A;
      const s = op.alt ? ((f & 1) ? -1 : 1) * (A - A * U - B + U * B) : A + A * U + B + U * B;
      XY[1 - ax] -= op.z * s;
    }
    function sprinkle(r, out, n, r0, r1, cls, N, M, skew = 1.6) {
      for (let i = 0; i < n; i++) out.push({ x: -M + r() * (N + 2 * M), y: -M + r() * (N + 2 * M), r: r0 + Math.pow(r(), skew) * (r1 - r0), c: cls });
    }
    function sprinkleEven(r, out, T, r0, r1, cls, N, M, skew = 1.3) {
      const mean = (r0 + r1) / 2, sp = Math.sqrt(Math.PI * mean * mean / T), G = Math.ceil((N + 2 * M) / sp), cells = [];
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) cells.push([-M + (i + .5 + (r() - .5) * .9) * sp, -M + (j + .5 + (r() - .5) * .9) * sp]);
      for (let i = cells.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [cells[i], cells[k]] = [cells[k], cells[i]]; }
      for (const [x, y] of cells) out.push({ x, y, r: r0 + Math.pow(r(), skew) * (r1 - r0), c: cls });
    }
    // classes: 0 vein (first thrown, thinnest), 1 dark, 2 second colour, 3 ground (last, largest), 4 white (gall water), 5 lace hole
    function sheet(fam, seed, N) {
      const r = rng(seed), M = fam === 'nonpareil' ? 96 : 64, n = N * N;
      const cls = new Uint8Array(n), fr = new Uint8Array(n), id = new Int32Array(n), aux = new Uint8Array(n);
      const area = sq(N + 2 * M), A = (rr0, rr1, share) => Math.round(share * area / (Math.PI * sq((rr0 + rr1) / 2)));
      let ops = [], main;
      if (fam === 'nonpareil') {
        const D = [];
        for (let pass = 0; pass < 2; pass++) {
          sprinkle(r, D, A(5, 9, .12), 5, 9, 0, N, M);
          sprinkle(r, D, A(6, 10, .2), 6, 10, 1, N, M);
          sprinkle(r, D, A(6, 10, .18), 6, 10, 2, N, M);
          sprinkle(r, D, A(8, 14, .55), 8, 14, 3, N, M);
          sprinkle(r, D, A(3, 6, .05), 3, 6, 4, N, M);
        }
        main = batch(D, N, M, 20, 3.4, 4);
        const sp1 = 44 + r() * 8, sp2 = 22 + r() * 4, sp3 = 13;
        ops = [
          { dir: 'y', x0: r() * sp1, sp: sp1, z: 34, c: 10, alt: true },
          { dir: 'x', x0: r() * sp2, sp: sp2, z: 52, c: 8, alt: true },
          { dir: 'y', x0: r() * sp3, sp: sp3, z: 14, c: 3.2, alt: false },
        ];
        for (const op of ops) { op.lu = Math.log(Math.pow(.5, 1 / op.c)); op.U = Math.exp(op.lu * op.sp); }
      } else {
        const D = [];
        sprinkle(r, D, A(4, 9, .3), 4, 9, 0, N, M);
        sprinkle(r, D, A(6, 14, .4), 6, 14, 2, N, M);
        sprinkleEven(r, D, 1.35, 11, 26, 3, N, M);
        if (fam === 'spanish') sprinkle(r, D, A(2.5, 7, .04), 2.5, 7, 4, N, M, 2.2);
        main = batch(D, N, M, 32);
      }
      let lace = null;
      if (fam === 'stormont') {   // turpentine in the ground colour breaks it into a lace of tiny holes
        const T = [], nz = r() * 100, nT = Math.round(area * .95 / (Math.PI * 4.2));
        for (let i = 0; i < nT; i++) {
          const x = -M + r() * (N + 2 * M), y = -M + r() * (N + 2 * M);
          XY[0] = x; XY[1] = y; const k = back(main); if (k < 0 || main.drops[k].c !== 3 || XY[0] > .93) continue;
          const dens = .5 + .5 * Math.sin(x * .013 + nz) * Math.sin(y * .017 - nz);
          if (r() > .6 + .4 * dens) continue;
          T.push({ x, y, r: 1 + Math.pow(r(), 1.7) * 3.3, c: 5 });
        }
        lace = batch(T, N, M, 10, 3, 1.5);
      }
      // Spanish: the sheet is rocked as it is laid on the size, so the film is picked up in diagonal shaded steps
      const ang = (fam === 'spanish' ? .62 : 0) + r() * .2, ca = Math.cos(ang), sa = Math.sin(ang), per = 25 + r() * 5;
      const jit = new Float32Array(n); for (let k = 0; k < n; k++) jit[k] = r() - .5;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = y * N + x;
        let X = x + .5 + jit[k] * .7, Y = y + .5 + jit[(k * 7 + 3) % n] * .7;
        if (fam === 'spanish') {
          const v = X * -sa + Y * ca, s = X * ca + Y * sa + 6 * Math.sin(v / 47) + 2.5 * Math.sin(v / 13 + 2), ph = ((s / per) % 1 + 1) % 1;
          const sh = ph < .12 ? (ph / .12) * (ph / .12) * (3 - 2 * ph / .12) : Math.pow(1 - (ph - .12) / .88, 2.4);
          aux[k] = Math.round(255 * sh); X -= ca * 2.2 * ph; Y -= sa * 2.2 * ph;
        }
        if (fam === 'nonpareil') { X -= 4 * Math.sin(Y / 83); Y -= 3 * Math.sin(X / 97 + 1); }
        else { X -= 5 * Math.sin(Y / 71 + 2) + 2.5 * Math.sin((X + Y) / 37); Y -= 4 * Math.sin(X / 89) + 2 * Math.sin((X - Y) / 31 + 1); }
        XY[0] = X; XY[1] = Y;
        let hit = -1;
        if (lace) { hit = back(lace); if (hit >= 0) { cls[k] = 5; fr[k] = Math.min(255, XY[0] * 255); id[k] = 100000 + hit; continue; } }
        for (let o = ops.length - 1; o >= 0; o--) tineBack(ops[o]);
        hit = back(main);
        if (hit < 0) { cls[k] = 1; fr[k] = 255; id[k] = -1; continue; }
        cls[k] = main.drops[hit].c; fr[k] = Math.min(255, XY[0] * 255); id[k] = hit;
      }
      return { N, cls, fr, id, aux, fam };
    }
    return { sheet };
  })();

  // Per-pixel paint weights, once per sheet: five paints (vein, dark, second, ground, paper) times a paper-tooth factor.
  // Colouring a sheet for any fill is then five multiply-adds a pixel. The bath's slight bleed (a .42 px blur in the
  // preview) is applied to the weights here, once, since colouring is linear in them.
  const MC = (() => {
    function vnoise(N, cells, seed) {
      const r = rng(seed), g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
      const out = new Float32Array(N * N);
      for (let y = 0; y < N; y++) { const fy = y / N * cells, j = Math.floor(fy), ty = fy - j, sy = ty * ty * (3 - 2 * ty), j0 = j % cells, j1 = (j + 1) % cells;
        for (let x = 0; x < N; x++) { const fx = x / N * cells, i = Math.floor(fx), tx = fx - i, sx = tx * tx * (3 - 2 * tx), i0 = i % cells, i1 = (i + 1) % cells;
          const a = g[j0 * cells + i0], b = g[j0 * cells + i1], c = g[j1 * cells + i0], d = g[j1 * cells + i1]; out[y * N + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy; } }
      return out;
    }
    function weights(S, seed) {
      const { N, cls, fr, id, aux, fam } = S, n = N * N;
      const a = vnoise(N, 6, seed + 1), b = vnoise(N, 21, seed + 2), c2 = vnoise(N, 80, seed + 3), d2 = vnoise(N, 230, seed + 4), e2 = vnoise(N, 320, seed + 5);
      const W = new Float32Array(n * 5), T = new Float32Array(n), rnd = rng(seed + 6), w = new Float32Array(5);
      const to = (j, t) => { for (let q = 0; q < 5; q++) w[q] *= 1 - t; w[j] += t; };
      for (let k = 0; k < n; k++) {
        const c = cls[k], f = fr[k] / 255, m = a[k] * .55 + b[k] * .45 - .5, grain = (c2[k] * .5 + e2[k] * .5 - .5);
        w.fill(0);
        if (c === 3) {
          w[3] = 1;
          to(1, Math.exp(-sq((f - .78) / .1)) * .1 + Math.max(0, m) * .2 + Math.max(0, grain) * .1);
          to(4, Math.max(0, -m) * .22 + (1 - f) * .07 + Math.max(0, -grain) * .08);
          if (f > .87) to(4, Math.pow((f - .87) / .13, 1.5) * .55);
        } else if (c === 5) { w[4] = 1; to(3, .52 + (1 - f) * .16); }
        else if (c === 4) { w[4] = 1; to(3, .05 + f * .22); }
        else if (c === 2) { w[2] = 1; to(4, Math.max(0, -m) * .3 + (f > .8 ? (f - .8) * 1.5 : 0)); to(1, Math.max(0, grain) * .12); }
        else { w[c] = 1; to(1, Math.max(0, m) * .15); }
        const x = k % N, y = (k / N) | 0;
        if (x > 0 && y > 0 && x < N - 1 && y < N - 1) {
          const me = id[k]; let diff = 0, lace = 0;
          if (id[k + 1] !== me) { diff++; if (cls[k + 1] === 5) lace++; }
          if (id[k - 1] !== me) { diff++; if (cls[k - 1] === 5) lace++; }
          if (id[k + N] !== me) { diff++; if (cls[k + N] === 5) lace++; }
          if (id[k - N] !== me) { diff++; if (cls[k - N] === 5) lace++; }
          if (diff && c === 3 && !lace && cls[k + 1] === 3 && cls[k - 1] === 3 && cls[k + N] === 3 && cls[k - N] === 3) to(1, .04);
          if (lace && c === 3) to(1, .2);
        }
        if (fam === 'spanish') { to(1, aux[k] / 255 * .3); to(4, (1 - aux[k] / 255) * .07); }
        let t = 1 - (d2[k] - .5) * .1 - (c2[k] - .5) * .05;
        if (c !== 4 && c !== 5 && rnd() < .0015) t *= .6;
        for (let q = 0; q < 5; q++) W[k * 5 + q] = w[q] * t;
        T[k] = t;
      }
      // the bleed: a separable [.1 .8 .1] kernel (≈ a .42 px gaussian) over the weighted paints
      const tmp = new Float32Array(n * 5), out = new Float32Array(n * 5);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * N + x, l = y * N + Math.max(0, x - 1), r = y * N + Math.min(N - 1, x + 1); for (let q = 0; q < 5; q++) tmp[k * 5 + q] = W[k * 5 + q] * .8 + (W[l * 5 + q] + W[r * 5 + q]) * .1; }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = y * N + x, u = Math.max(0, y - 1) * N + x, d = Math.min(N - 1, y + 1) * N + x; for (let q = 0; q < 5; q++) out[k * 5 + q] = tmp[k * 5 + q] * .8 + (tmp[u * 5 + q] + tmp[d * 5 + q]) * .1; }
      return { N, W: out };
    }
    return { weights, vnoise };
  })();

  // ---------- colour: any fill becomes a bath ----------
  const rgbOf = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const hexOf = (r, g, b) => '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  let nctx = null;
  function hex6(c) {
    if (HEXN.has(c)) return HEXN.get(c);
    let v = String(c || '#888888').trim();
    if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    if (!/^#[0-9a-f]{6}$/i.test(v)) {
      nctx = nctx || document.createElement('canvas').getContext('2d');
      nctx.fillStyle = '#888888'; nctx.fillStyle = v; v = nctx.fillStyle;
      if (!v.startsWith('#')) { const m = v.match(/[\d.]+/g) || [136, 136, 136]; v = hexOf(+m[0], +m[1], +m[2]); }
    }
    v = v.toLowerCase(); HEXN.set(c, v); return v;
  }
  function hsl(hx) {
    const [r, g, b] = rgbOf(hx).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360;
    return [h, s, l];
  }
  function hslHex(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return hexOf((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }
  // the fill is "the heaviest paint thrown" (the ground); the rest of the bath is chosen to sit with it
  function palFor(hx) {
    const i = RAMPC.indexOf(hx); if (i >= 0) return [VEINC[i], DARK[i], SECOND[i], hx, PAPER];
    const [h, s, l] = hsl(hx), grey = s < .14 || (l > .9 && s < .3), warm = h < 95 || h >= 335;
    let vein, dark, second;
    if (l < .26) {          // a near-black ground: the bath's network shows lighter than the stones, the accents pale
      dark = hslHex(h, s * .5, l + .13);
      second = grey ? '#cfc6b0' : '#d9c48a';
      vein = grey ? '#8f8676' : warm ? '#c9a95e' : '#b9472f';
    } else if (l > .84) {   // a near-white ground: a soft dark network, a warm second colour
      dark = hslHex(h, Math.min(s, .35), .32);
      second = grey ? '#a89c86' : hslHex(h + 25, .45, .62);
      vein = grey ? '#3a3630' : '#26283c';
    } else {
      dark = hslHex(h, clamp(s * .75, .2, .62), clamp(.12 + l * .16, .14, .24));
      second = grey ? '#d9d0bc' : (h >= 35 && h < 85 && l > .45) ? '#a8462f' : '#d9c48a';
      vein = grey ? '#2b2824' : warm ? '#26283c' : (h >= 260 && h < 335) ? '#2a1830' : '#8c2c24';
    }
    return [vein, dark, second, hx, PAPER];
  }
  // a sheet coloured for one fill: painted lazily the first time a tile wears that fill, then cached
  function sheet(fam, hx) {
    const key = fam + hx; let S = SHEETS.get(key);
    if (S) return S;
    const t0 = performance.now(), Wt = WTS[FAM.indexOf(fam)], N = Wt.N, W = Wt.W, n = N * N, pal = palFor(hx).map(rgbOf);
    const c = HH.canvas(N, N), x = c.getContext('2d'), im = x.createImageData(N, N), d = im.data;
    const [p0, p1, p2, p3, p4] = pal;
    for (let k = 0; k < n; k++) {
      const j = k * 5, a = W[j], b = W[j + 1], cc = W[j + 2], e = W[j + 3], f = W[j + 4], o = k * 4;
      d[o] = a * p0[0] + b * p1[0] + cc * p2[0] + e * p3[0] + f * p4[0];
      d[o + 1] = a * p0[1] + b * p1[1] + cc * p2[1] + e * p3[1] + f * p4[1];
      d[o + 2] = a * p0[2] + b * p1[2] + cc * p2[2] + e * p3[2] + f * p4[2];
      d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    S = { cv: c, url: c.toDataURL('image/jpeg', .92) };
    SHEETS.set(key, S); TIME.paint = (TIME.paint || 0) + performance.now() - t0; TIME.paints = (TIME.paints || 0) + 1;
    return S;
  }
  function sheetFill(fam, fill) {
    const hx = hex6(fill), id = P + 'sh' + FAM.indexOf(fam) + '-' + hx.slice(1);
    if (!PATS.has(id) || !document.getElementById(id)) {
      const p = el('pattern', { id, patternUnits: 'userSpaceOnUse', width: SU, height: SU }, HH.defs);
      el('image', { href: sheet(fam, hx).url, width: SU, height: SU, preserveAspectRatio: 'none' }, p);
      PATS.add(id);
    }
    return `url(#${id})`;
  }

  // ---------- the page: wove plate paper, lit by one raking light ----------
  // a periodic tile of paper-tooth heights (felted fibres of a wove sheet), lit, on the paper's own colour
  function toothTile(n, seed, amp, alb) {
    const h = noise(n, n, [{ c: 1.3, a: .5 }, { c: 2.8, a: .75 }, { c: 6.5, a: .6 }, { c: 20, a: .4 }], seed);
    const c = HH.canvas(n, n), x = c.getContext('2d', { willReadFrequently: true }), r = rng(seed + 1); x.lineCap = 'round';
    for (let i = 0; i < n * n / 240; i++) {
      const px = r() * n, py = r() * n, a = r() * 6.28, L = 5 + r() * 24, b = (r() - .5) * 9;
      x.strokeStyle = `rgba(255,255,255,${.2 + r() * .5})`; x.lineWidth = .5 + r() * 1;
      x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * L / 2 - Math.sin(a) * b, py + Math.sin(a) * L / 2 + Math.cos(a) * b, px + Math.cos(a) * L, py + Math.sin(a) * L); x.stroke();
    }
    const fd = x.getImageData(0, 0, n, n).data, hv = new Float32Array(n * n);
    for (let k = 0; k < n * n; k++) hv[k] = ((h[k] - .5) * 2.2 + fd[k * 4 + 3] / 255 * .6) * amp;
    const im = x.createImageData(n, n), d = im.data, [lx, ly, lz] = LV;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, gx = (hv[j * n + (i + 1) % n] - hv[j * n + (i + n - 1) % n]) * .5, gy = (hv[((j + 1) % n) * n + i] - hv[((j + n - 1) % n) * n + i]) * .5;
      const f = clamp((-gx * lx - gy * ly + lz) / Math.sqrt(gx * gx + gy * gy + 1) / lz, .6, 1.22);
      d[k * 4] = alb[0] * f; d[k * 4 + 1] = alb[1] * f; d[k * 4 + 2] = alb[2] * f; d[k * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c.toDataURL('image/jpeg', .9);
  }
  // foxing, as conservators sort it: "bullseye" spots (a rust core in a paler ring) and soft "snowflake" blotches, in clusters
  function foxing(x, rect, seed, s, n, near) {
    const r = rng(seed), [x0, y0, x1, y1] = rect;
    const blot = (cx, cy, R, col, a, rough) => {
      for (let q = 0; q < 4; q++) {
        const ox = (r() - .5) * R * rough, oy = (r() - .5) * R * rough, rr = R * (.55 + r() * .5);
        const g = x.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rr);
        g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(.6, `rgba(${col},${a * .45})`); g.addColorStop(1, `rgba(${col},0)`);
        x.fillStyle = g; x.beginPath(); x.ellipse(cx + ox, cy + oy, rr, rr * (.7 + r() * .5), r() * 3, 0, 7); x.fill();
      }
    };
    for (let k = 0; k < n; k++) {
      let u = r(), v = r(); const e = near(u, v, r); u = e[0]; v = e[1];
      const cx = x0 + u * (x1 - x0), cy = y0 + v * (y1 - y0), spread = (8 + r() * 55) * s, m = 1 + Math.floor(Math.pow(r(), 2) * 22);
      for (let i = 0; i < m; i++) {
        const px = cx + (r() + r() + r() - 1.5) * spread, py = cy + (r() + r() + r() - 1.5) * spread;
        if (px < x0 + 2 || py < y0 + 2 || px > x1 - 2 || py > y1 - 2) continue;
        if (r() < .8) { const core = (.35 + Math.pow(r(), 2.5) * 1.5) * s; blot(px, py, core * (2.5 + r() * 2.5), '176,128,74', .1 + r() * .14, .8); blot(px, py, core, '112,62,26', .3 + r() * .4, .5); }
        else blot(px, py, (3 + Math.pow(r(), 2) * 12) * s, '182,140,88', .07 + r() * .1, 1.6);
      }
    }
  }
  function thumb(x, cx, cy, s, ang, a) {
    x.save(); x.translate(cx, cy); x.rotate(ang);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 15 * s); g.addColorStop(0, `rgba(95,80,62,${a * .5})`); g.addColorStop(.7, `rgba(95,80,62,${a})`); g.addColorStop(1, 'rgba(95,80,62,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 11 * s, 15 * s, 0, 0, 7); x.fill();
    x.strokeStyle = `rgba(80,66,50,${a * 1.3})`; x.lineWidth = .45 * s;
    for (let i = 1; i < 11; i++) { x.beginPath(); x.ellipse(1 * s, 2 * s, i * .95 * s, i * 1.3 * s, .2, 3.6 + i * .05, 6.0 + i * .12); x.stroke(); }
    x.restore();
  }
  // the age of the leaf, laid over the whole page (multiplied): blotchy toning from the exposed head, foot and fore-edge
  // (the gutter, on the right, kept pale), the cockle of a once-damp sheet under the raking light, foxing, a thumb, a dog-ear
  function ageSheet() {
    const OW = 500, OH = 560, s = .85, c = HH.canvas(OW, OH), x = c.getContext('2d'), im = x.createImageData(OW, OH), d = im.data;   // ~1 px to 1.15 css px
    const bl = noise(OW, OH, [{ c: 34, a: 1 }, { c: 100, a: .8 }, { c: 300, a: .5 }], 42), rq = rng(43);
    const waves = Array.from({ length: 7 }, () => { const a = rq() * 6.283, l = (90 + rq() * 260) * s; return [Math.cos(a) * 6.283 / l, Math.sin(a) * 6.283 / l, rq() * 6.283, (.5 + rq()) * 1.1 * .425]; });
    const [lx, ly, lz] = LV, Q = 4, QW = OW / Q + 2, QH = Math.ceil(OH / Q) + 2, CF = new Float32Array(QW * QH);
    // the cockle's light on a coarse grid (it is smooth), sampled bilinearly below
    for (let j = 0; j < QH; j++) for (let i = 0; i < QW; i++) {
      let gx = 0, gy = 0; for (const [kx, ky, ph, a] of waves) { const cs = Math.cos(i * Q * kx + j * Q * ky + ph) * a; gx += cs * kx; gy += cs * ky; }
      CF[j * QW + i] = Math.min(1.04, (-gx * lx - gy * ly + lz) / Math.sqrt(gx * gx + gy * gy + 1) / lz) / 1.04;
    }
    for (let j = 0; j < OH; j++) for (let i = 0; i < OW; i++) {
      const k = j * OW + i, b = bl[k], px = i / s, py = j / s, Wp = OW / s, Hp = OH / s;
      const de = Math.min(px, py, Hp - py), dg = Wp - px;
      let tn = (Math.exp(-Math.max(0, de) / 6) * .6 + Math.exp(-Math.max(0, de) / 34) * .32 + .05) * (.5 + b) * (.3 + .7 * sstep(0, 90, dg));
      tn += .07 * sstep(.55, .62, b - de / 500);
      const sy = Hp - py, soil = Math.exp(-Math.sqrt(px * px + sy * sy) / 55) * .2 * (.6 + b * .8);
      const fx = i / Q, fy = j / Q, ci = fx | 0, cj = fy | 0, tx = fx - ci, ty = fy - cj, o = cj * QW + ci;
      const f = (CF[o] + (CF[o + 1] - CF[o]) * tx) * (1 - ty) + (CF[o + QW] + (CF[o + QW + 1] - CF[o + QW]) * tx) * ty;
      d[k * 4] = 255 * (1 - tn * .07 - soil * .16) * f;
      d[k * 4 + 1] = 255 * (1 - tn * .14 - soil * .17) * f;
      d[k * 4 + 2] = 255 * (1 - tn * .3 - soil * .18) * f;
      d[k * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    // a dog-eared corner, long since turned back: soil caught in the crease, its lit lip
    x.strokeStyle = 'rgba(95,78,55,.32)'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(0, OH - 46); x.lineTo(46, OH); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = .8; x.beginPath(); x.moveTo(0, OH - 47.5); x.lineTo(47.5, OH); x.stroke();
    thumb(x, 30, OH - 34, s, -.5, .06);
    foxing(x, [0, 0, OW, OH], 21, s, 22, (u, v, rr) => { const e = rr(); if (e < .3) u = Math.pow(rr(), 2) * .18; else if (e < .45) v = Math.pow(rr(), 2) * .1; else if (e < .62) v = 1 - Math.pow(rr(), 2) * .1; else u = Math.pow(u, 1.5); return [u, v]; });
    return c.toDataURL('image/jpeg', .9);
  }

  // ---------- the labels ----------
  // where a tile sits on the unrotated board, and its lattice cell (centres are offset by the board's centroid, which
  // every cell shares, so a small fixed shift keeps the rounding consistent)
  function cellOf(t) {
    const a = -(t.rot || 0) * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), bx = t.x * c - t.y * s, by = t.x * s + t.y * c;
    const r = Math.floor(by / 75 + .5 + .0123), q = Math.floor(bx / 86.6 - by / 150 + .5 + .0123);
    return [q, r];
  }
  // an oval letterpress label: tall (letter + red numeral) or short (letter only), ruled in black, or reprinted in red once chosen
  function label(g, t, tall) {
    const [q, r] = cellOf(t), hh = hash3(q + 50, r + 50, 3);
    const jx = ((hh % 9) - 4) * .18, jy = (((hh >>> 4) % 9) - 4) * .18, ja = (((hh >>> 8) % 11) - 5) * .55, cy = tall ? t.y : t.y - 4;
    const lg = el('g', { transform: `translate(${(t.x + jx).toFixed(2)} ${(cy + jy).toFixed(2)}) rotate(${ja.toFixed(2)})`, 'data-fmlab': 1, class: 'upright' }, g);
    const ink = t.sel ? RED : INK;
    el('use', { href: `#${P}lab-${tall ? 't' : 's'}-${t.sel ? 'r' : 'k'}` }, lg);
    const p = el('g', { filter: `url(#${P}press)` }, lg);
    el('text', { x: 0, y: tall ? -7.6 : .8, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': FONT, 'font-weight': 700, 'font-size': 27, fill: ink, stroke: ink, 'stroke-width': .35, 'stroke-opacity': .5 }, p).textContent = t.letter;
    if (hh % 3 === 0) el('circle', { cx: ((hh >>> 12) % 21) - 10, cy: (((hh >>> 17) % 2) ? -1 : 1) * ((tall ? 15 : 12) + (hh >>> 19) % 7), r: .7 + ((hh >>> 22) % 5) * .25, fill: '#9a6230', opacity: .38 }, lg);
    return p;
  }
  // offset a polyline by d (mitred), for the thin line of a thick-and-thin rule
  const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; };
  function offsetLine(pts, d) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 1)];
      const n1 = i > 0 ? nrm(a, b) : nrm(b, c), n2 = i < pts.length - 1 ? nrm(b, c) : nrm(a, b);
      let nx = n1[0] + n2[0], ny = n1[1] + n2[1]; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
      const k = d / Math.max(.35, nx * n1[0] + ny * n1[1]); out.push([b[0] + nx * k, b[1] + ny * k]);
    }
    return out;
  }
  // how far from a tile's centre a ribbon of half-width w, leaving in direction u, is still wholly under the label
  // (under both the tall and the short label, since the trail can't know which one the letters drew)
  function tuck(ux, uy, w) {
    const nx = -uy, ny = ux, ok = (d) => {
      for (const sg of [-1, 1]) {
        const px = ux * d + nx * w * sg, py = uy * d + ny * w * sg;
        if (sq(px / 17.6) + sq(py / 25.6) > 1 || sq(px / 17.6) + sq((py + 4) / 21) > 1) return false;
      }
      return true;
    };
    let lo = 0, hi = 30; if (!ok(0)) return 0;
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    return lo;
  }

  // ---------- the celebration's sprites ----------
  function pansySprite(sz, hue) {
    const c = HH.canvas(sz, sz), x = c.getContext('2d'), k = sz / 40; x.translate(sz / 2, sz / 2 - 3 * k); x.scale(k, k);
    const up = hue ? '#6c4a78' : '#7a3f52', lo = hue ? '#b99a48' : '#c4a650';
    for (const [px, py, rx, ry, a, col] of [[-6, -7, 8, 9, -20, up], [6, -7, 8, 9, 20, up], [-8, 2, 7, 7, -50, lo], [8, 2, 7, 7, 50, lo], [0, 6, 8.5, 8, 0, '#c4a650']]) {
      x.save(); x.translate(px, py); x.rotate(a * Math.PI / 180); x.globalAlpha = .88; x.fillStyle = col; x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, 7); x.fill();
      x.globalAlpha = .7; x.strokeStyle = '#5a3a28'; x.lineWidth = .5; x.stroke(); x.restore();
    }
    x.globalAlpha = .7; x.strokeStyle = '#3a2630'; x.lineWidth = .7;
    for (const a of [-50, -20, 0, 20, 50]) { x.beginPath(); x.moveTo(0, 4); x.lineTo(7 * Math.sin(a / 57.3), 4 + 7 * Math.cos(a / 57.3)); x.stroke(); }
    x.globalAlpha = 1; x.fillStyle = '#d6b040'; x.beginPath(); x.arc(0, 2.5, 1.6, 0, 7); x.fill();
    x.strokeStyle = '#6b6a3a'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(0, 10); x.bezierCurveTo(2, 18, -1, 24, 3, 32); x.stroke();
    return c;
  }
  function specimenSprite(fam, fill, R, seed) {
    const S = sheet(fam, hex6(fill)), sz = Math.ceil(R * 2 + 4), c = HH.canvas(sz, sz), x = c.getContext('2d'), r = rng(seed);
    const hp = hexA(sz / 2, sz / 2, R);
    x.save(); x.beginPath(); hp.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.clip();
    const k = SN / SU, src = 47 * 2 * k, sx = (60 + r() * (SU - 120)) * k, sy = (60 + r() * (SU - 120)) * k;
    x.translate(sz / 2, sz / 2); x.rotate(r() * 6.28); x.drawImage(S.cv, sx - src / 2, sy - src / 2, src, src, -R * 1.2, -R * 1.2, R * 2.4, R * 2.4); x.restore();
    x.strokeStyle = 'rgba(255,251,240,.7)'; x.lineWidth = 1; x.beginPath(); hp.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.stroke();
    return c;
  }
  // ---------- previews (cheap vector art for the Style panel) ----------
  const pvId = () => P + 'pv' + Math.random().toString(36).slice(2, 8);
  // a specimen in a few strokes: ground stones packed on the dark bath, veins between, a few small stones and gall spots
  const pvHex = (cx, cy, r, i, id) => {
    const hp = hexS(cx, cy, r), ground = RAMPC[i], dark = DARK[i], second = SECOND[i], vein = VEINC[i], rr = rng(hash3(i + 3, Math.round(r), 11)), sp = r * .44;
    let s = `<clipPath id="${id}"><polygon points="${hp}"/></clipPath><polygon points="${hexS(cx + .6, cy + 1.2, r)}" fill="#3b2412" opacity=".35"/><g clip-path="url(#${id})"><rect x="${f1(cx - r)}" y="${f1(cy - r)}" width="${f1(2 * r)}" height="${f1(2 * r)}" fill="${dark}"/>`;
    for (let gy = -3; gy <= 3; gy++) for (let gx = -3; gx <= 3; gx++) {
      const x = cx + (gx + (gy & 1) * .5) * sp + (rr() - .5) * sp * .3, y = cy + gy * sp * .87 + (rr() - .5) * sp * .3, a = sp * (.47 + rr() * .08);
      s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(a)}" ry="${f1(a * (.85 + rr() * .2))}" fill="${ground}" stroke="#f1e8d2" stroke-opacity=".45" stroke-width="${f1(r * .025)}"/>`;
    }
    for (let k = 0; k < 5; k++) s += `<circle cx="${f1(cx + (rr() - .5) * 1.6 * r)}" cy="${f1(cy + (rr() - .5) * 1.6 * r)}" r="${f1(r * (.06 + rr() * .07))}" fill="${k < 3 ? second : '#f1e8d2'}" stroke="${vein}" stroke-opacity=".5" stroke-width="${f1(r * .02)}"/>`;
    return s + `</g><polygon points="${hexS(cx, cy, r)}" fill="url(#${id}s)" opacity=".8"/><linearGradient id="${id}s" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient><polyline points="${ptsStr(hexA(cx, cy, r).filter((_, j) => j >= 3).concat([hexA(cx, cy, r)[0]]))}" fill="none" stroke="#fffbf0" stroke-opacity=".7" stroke-width="${f1(r * .025)}"/>`;
  };
  const pvLabel = (cx, cy, s, letter, count, sel) => {
    const ink = sel ? RED : INK, rx = 19.5 * s, ry = (count ? 27.6 : 23) * s;
    return `<ellipse cx="${cx + .4 * s}" cy="${cy + .8 * s}" rx="${rx}" ry="${ry}" fill="#3a2410" opacity=".35"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${LABEL}"/>`
      + `<ellipse cx="${cx}" cy="${cy}" rx="${rx - 2.4 * s}" ry="${ry - 2.4 * s}" fill="none" stroke="${ink}" stroke-width="${1.15 * s}"/><ellipse cx="${cx}" cy="${cy}" rx="${rx - 4.2 * s}" ry="${ry - 4.2 * s}" fill="none" stroke="${ink}" stroke-width="${.45 * s}"/>`
      + `<text x="${cx}" y="${cy + (count ? -7.6 : 1) * s}" text-anchor="middle" dominant-baseline="central" font-family="${FONT.replace(/'/g, '&quot;')}" font-weight="700" font-size="${27 * s}" fill="${ink}">${letter}</text>`
      + (count ? `<text x="${cx}" y="${cy + 21.4 * s}" text-anchor="middle" font-family="${FONT.replace(/'/g, '&quot;')}" font-weight="700" font-size="${13.6 * s}" fill="${RED}">${count}</text>` : '');
  };
  const pvRibbon = (pts) => {
    const P0 = ptsStr(pts);
    return `<polyline points="${P0}" fill="none" stroke="#1c0806" stroke-opacity=".3" stroke-width="12.5" transform="translate(1 2)"/><polyline points="${P0}" fill="none" stroke="#5a1010" stroke-width="12.6" stroke-linejoin="round"/><polyline points="${P0}" fill="none" stroke="#f0e2c4" stroke-width="11.6" stroke-linejoin="round"/><polyline points="${P0}" fill="none" stroke="#9a1b24" stroke-width="8.6" stroke-linejoin="round"/><polyline points="${P0}" fill="none" stroke="#e86a6e" stroke-opacity=".45" stroke-width="2" stroke-linejoin="round" transform="translate(-.5 -1.2)"/>`;
  };
  const pvPaper = '<rect x="-40" y="-40" width="80" height="80" fill="#ebe1c8"/>';

  return {
    id: ID,
    name: 'Front Matter',
    blurb: 'An 1880s book open at its frontispiece: marbled specimens tipped in by hand.',
    fonts: ['Libre Caslon Text:wght@400;700'],
    ramp: RAMPC,
    timing: TIME,
    names: { palette: 'Marbler’s Bath', tray: 'Frontispiece', finish: 'Marbled Specimens', font: 'Caslon Labels', counts: 'Red Numerals', walls: 'Printer’s Rule', trail: 'Silk Bookmark', party: 'Pressed Flowers' },

    build(H) {
      HH = H; const T0 = performance.now();
      let t0 = T0;
      // three sheets, one per pattern family, floated drop by drop
      WTS = FAM.map((fam, k) => MC.weights(MB.sheet(fam, 1000 + k * 37, SN), 50 + k * 11));
      TIME.sim = performance.now() - t0; t0 = performance.now();
      // the page: rough wove outside the plate mark, pressed smooth inside it (with the faint film the wiping left)
      PAPERS = { rough: toothTile(320, 31, .4, [237, 228, 204]), smooth: toothTile(320, 32, .17, [232, 221, 194]), age: ageSheet() };
      TIME.paper = performance.now() - t0; t0 = performance.now();

      // small textures for the specimens and labels
      {
        const n = noise(128, 128, [{ c: 1.2, a: 1 }, { c: 3, a: .8 }, { c: 12, a: .6 }], 9), c = H.canvas(128, 128), x = c.getContext('2d'), im = x.createImageData(128, 128);
        for (let i = 0; i < n.length; i++) { const v = n[i] > .5 ? 255 : 0; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = Math.abs(n[i] - .5) * 2 * 150; }
        x.putImageData(im, 0, 0); PAPERS.grain = c.toDataURL();
      }
      {   // the specimens dried with a faint cockle and keep the satin of the size: one shared height field, lit from the upper left
        const n = 320, a = MC.vnoise(n, 4, 71), b = MC.vnoise(n, 9, 72), f = MC.vnoise(n, 110, 73), Hh = new Float32Array(n * n);
        for (let i = 0; i < n * n; i++) Hh[i] = a[i] * 4 + b[i] * .9 + f[i] * .12;
        const c = H.canvas(n, n), x = c.getContext('2d'), im = x.createImageData(n, n), L = [-.55, -.62, .56], Hv = [-.55 / 2, -.62 / 2, (.56 + 1) / 2], hl = Math.hypot(...Hv);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const k = j * n + i, gx = Hh[j * n + (i + 1) % n] - Hh[j * n + (i + n - 1) % n], gy = Hh[((j + 1) % n) * n + i] - Hh[((j + n - 1) % n) * n + i];
          const nx = -gx * .9, ny = -gy * .9, nl = Math.hypot(nx, ny, 1), d = (nx * L[0] + ny * L[1] + L[2]) / nl - L[2];
          const sp = Math.pow(Math.max(0, (nx * Hv[0] + ny * Hv[1] + Hv[2]) / (nl * hl)), 28), v = d * .55 + sp * .16;
          if (v > 0) { im.data[k * 4] = 255; im.data[k * 4 + 1] = 252; im.data[k * 4 + 2] = 244; im.data[k * 4 + 3] = Math.min(255, v * 255); }
          else { im.data[k * 4] = 40; im.data[k * 4 + 1] = 26; im.data[k * 4 + 2] = 12; im.data[k * 4 + 3] = Math.min(255, -v * 170); }
        }
        x.putImageData(im, 0, 0); PAPERS.cockle = c.toDataURL();
      }
      {   // abrasion on the cut edges; a browned starch-paste stain where each corner is tipped down
        const n = 96, c = H.canvas(n, n), x = c.getContext('2d'), r = rng(81);
        for (let i = 0; i < 900; i++) { const a = r() * 6.28, L = .6 + r() * 3.2; x.strokeStyle = `rgba(246,238,218,${.25 + r() * .6})`; x.lineWidth = .5 + r() * 1.1; const px = r() * n, py = r() * n; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * L, py + Math.sin(a) * L); x.stroke(); }
        PAPERS.rub = c.toDataURL();
        const Pn = 96, pc = H.canvas(Pn, Pn), px = pc.getContext('2d'), pim = px.createImageData(Pn, Pn), pn = noise(Pn, Pn, [{ c: 6, a: 1 }, { c: 16, a: .7 }], 82);
        for (let j = 0; j < Pn; j++) for (let i = 0; i < Pn; i++) {
          const k = j * Pn + i, dx = (i - Pn / 2) / (Pn / 2), dy = (j - Pn / 2) / (Pn / 2), rr = Math.hypot(dx, dy * 1.25) + (pn[k] - .5) * .5, edge = Math.exp(-sq((rr - .78) / .05));
          const a = (rr < .8 ? .1 + (pn[k] - .5) * .06 + edge * .26 : edge * .2) * sstep(1, .85, Math.hypot(dx, dy));
          pim.data[k * 4] = 120; pim.data[k * 4 + 1] = 86; pim.data[k * 4 + 2] = 44; pim.data[k * 4 + 3] = clamp(a, 0, 1) * 255;
        }
        px.putImageData(pim, 0, 0); PAPERS.paste = pc.toDataURL();
      }
      TIME.build = performance.now() - T0;
      built = true;
    },

    defs(defs, H) {
      const add = (tag, attrs, parent) => el(tag, attrs, parent || defs);
      const gp = add('pattern', { id: P + 'grain', patternUnits: 'userSpaceOnUse', width: 40, height: 40 }); add('image', { href: PAPERS.grain, width: 40, height: 40 }, gp);
      const ck = add('pattern', { id: P + 'cockle', patternUnits: 'userSpaceOnUse', width: 210, height: 210 }); add('image', { href: PAPERS.cockle, width: 210, height: 210 }, ck);
      const rb = add('pattern', { id: P + 'rub', patternUnits: 'userSpaceOnUse', width: 34, height: 34 }); add('image', { href: PAPERS.rub, width: 34, height: 34 }, rb);
      const ps = add('symbol', { id: P + 'paste', overflow: 'visible' }); add('image', { href: PAPERS.paste, x: -15, y: -11, width: 30, height: 22, opacity: .85 }, ps);
      const lg = add('linearGradient', { id: P + 'lift', x1: 0, y1: 0, x2: 1, y2: 0 });
      [[0, 0], [1, .32]].forEach(([o, a]) => add('stop', { offset: o, 'stop-color': '#fffaf0', 'stop-opacity': a }, lg));
      const sh = add('linearGradient', { id: P + 'sheen', x1: 0, y1: 0, x2: .8, y2: 1 });
      [[0, '#fff', .22], [.4, '#fff', .02], [.75, '#000', .02], [1, '#000', .14]].forEach(([o, c, a]) => add('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, sh));
      const fp = add('filter', { id: P + 'pastef', x: '-30%', y: '-30%', width: '160%', height: '160%' });
      add('feDropShadow', { dx: .3, dy: .7, stdDeviation: .55, 'flood-color': '#3a2410', 'flood-opacity': .5 }, fp);
      const fs = add('filter', { id: P + 'soft', x: '-20%', y: '-20%', width: '140%', height: '140%' }); add('feGaussianBlur', { stdDeviation: 1.3 }, fs);
      const fs2 = add('filter', { id: P + 'soft2', x: '-25%', y: '-25%', width: '150%', height: '150%' }); add('feGaussianBlur', { stdDeviation: 2.6 }, fs2);
      // letterpress: a ragged, not-quite-even impression
      const fpr = add('filter', { id: P + 'press', x: '-10%', y: '-10%', width: '120%', height: '120%' });
      add('feTurbulence', { type: 'fractalNoise', baseFrequency: 1.1, numOctaves: 2, seed: 4, result: 'n' }, fpr);
      add('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: .9, xChannelSelector: 'R', yChannelSelector: 'G' }, fpr);
      // the calm patch under the label: the ground colour, fading out at its edge
      const wg = add('radialGradient', { id: P + 'washg' }); [[0, .9], [.5, .8], [1, 0]].forEach(([o, a]) => add('stop', { offset: o, 'stop-color': '#fff', 'stop-opacity': a }, wg));
      const wm = add('mask', { id: P + 'washm', maskContentUnits: 'objectBoundingBox' }); add('rect', { width: 1, height: 1, fill: `url(#${P}washg)` }, wm);
      // a ribbon's woven rib
      const rib = add('pattern', { id: P + 'rib', patternUnits: 'userSpaceOnUse', width: 1.6, height: 1.6, patternTransform: 'rotate(30)' });
      add('rect', { width: .55, height: 1.6, fill: '#000', opacity: .22 }, rib);
      // blank labels, built once: tall (letter + count), short (letter), and a small roundel for a numeral on its own; ruled in black or red
      for (const [k, rx, ry, r2] of [['t', 19.5, 27.6, 1], ['s', 19.5, 23, 1], ['c', 11.5, 10, 0], ['w', 14, 10, 0]]) for (const [c, ink] of [['k', INK], ['r', RED]]) {
        const sy = add('symbol', { id: `${P}lab-${k}-${c}`, overflow: 'visible' });
        add('ellipse', { rx, ry, fill: LABEL, filter: `url(#${P}pastef)` }, sy);
        add('ellipse', { rx, ry, fill: `url(#${P}grain)`, opacity: .5 }, sy);
        if (r2) {
          add('ellipse', { rx: rx - 2.4, ry: ry - 2.4, fill: 'none', stroke: ink, 'stroke-width': 1.15, opacity: .9 }, sy);
          add('ellipse', { rx: rx - 4.2, ry: ry - 4.2, fill: 'none', stroke: ink, 'stroke-width': .45, opacity: .85 }, sy);
        } else add('ellipse', { rx: rx - 1.9, ry: ry - 1.9, fill: 'none', stroke: ink, 'stroke-width': .8, opacity: .9 }, sy);
      }
    },

    // ---------- Tray: the frontispiece leaf ----------
    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t, H) {
        // the specimen has been lifted: an unfoxed ghost where it sat, dried paste, and a torn scrap of its white core
        const [q, rr] = cellOf(Object.assign({ rot: 0 }, t)), r = rng(hash3(q + 50, rr + 50, 9));
        el('polygon', { points: hexS(t.x + .4, t.y + .3, 47.2), fill: '#b98d52', opacity: .3, filter: `url(#${P}soft)` }, g);
        el('polygon', { points: hexS(t.x, t.y, 44.6), fill: '#f8f2e2', opacity: .62, filter: `url(#${P}soft)` }, g);
        for (let k = 0; k < 4; k++) { const v = hexA(t.x, t.y, 38 + r() * 6)[Math.floor(r() * 6)]; el('ellipse', { cx: f1(v[0] + (r() - .5) * 14), cy: f1(v[1] + (r() - .5) * 14), rx: f1(2 + r() * 4), ry: f1(1.2 + r() * 2), fill: '#c29a5e', opacity: .3, transform: `rotate(${(r() * 180).toFixed(0)} ${f1(v[0])} ${f1(v[1])})` }, g); }
        const an = Math.floor(r() * 6) * 60 - 30, c = hexA(t.x, t.y, 46.4)[Math.floor(r() * 6)], ang = an * Math.PI / 180;
        const fr = [[0, 0], [11, 3], [7, 7], [9, 11], [3, 9], [1, 13]].map(([u, v]) => [c[0] + Math.cos(ang) * u - Math.sin(ang) * v * .2 - (c[0] - t.x) * u * .012, c[1] + Math.sin(ang) * u + (c[1] - t.y) * v * .02 - (c[1] - t.y) * u * .012]);
        el('polygon', { points: ptsStr([c, ...fr.slice(1)].map((p, i) => [p[0] + (t.x - c[0]) * .1 * (i % 2), p[1] + (t.y - c[1]) * .1 * (i % 2)])), fill: '#f2ead6', stroke: '#c9b48c', 'stroke-width': .4 }, g);
      },
      light: true,
      apply(box, H) {
        const L = [], B = [];
        const add = (v, blend) => { L.push(v); B.push(blend || 'normal'); };
        const lit = 'rgba(255,253,244,', shade = 'rgba(78,60,42,';
        // the plate mark: the leaf sunk by the plate, its walls lit from the upper left (top and left in shade, bottom and right catching light)
        add(`linear-gradient(0deg,${lit}.85),${lit}0)) 0 100%/100% 3px no-repeat padding-box border-box`);
        add(`linear-gradient(270deg,${lit}.75),${lit}0)) 100% 0/3px 100% no-repeat padding-box border-box`);
        add(`linear-gradient(180deg,${shade}.55),${shade}.18) 40%,${shade}0)) 0 0/100% 3.5px no-repeat padding-box border-box`);
        add(`linear-gradient(90deg,${shade}.45),${shade}.14) 40%,${shade}0)) 0 0/3.5px 100% no-repeat padding-box border-box`);
        add(`linear-gradient(0deg,${lit}.7),${lit}0)) 0 0/100% 1.5px no-repeat border-box border-box`);   // the lip outside the top edge of the mark catches the light
        // the raking light falls off across the leaf (as in the photograph of the open book)
        add('radial-gradient(ellipse 90% 85% at 38% 34%,rgba(120,95,70,0) 55%,rgba(120,95,70,.1) 100%) border-box', 'multiply');
        add('linear-gradient(100deg,rgba(130,105,80,0) 60%,rgba(130,105,80,.06)) border-box', 'multiply');
        // the leaf falls away into the gutter (the binding is on the right): the light can't reach its depth
        add('linear-gradient(270deg,rgba(25,14,5,.5),rgba(40,24,10,.16) 9px,rgba(40,24,10,0) 28px) border-box', 'multiply');
        add('linear-gradient(270deg,rgba(110,80,50,.12),rgba(110,80,50,0) 150px) border-box', 'multiply');
        // toned dark right at the exposed edges, and the lit edge of the fore-edge
        add('linear-gradient(90deg,rgba(176,126,64,.24),rgba(176,126,64,0) 11px) border-box', 'multiply');
        add('linear-gradient(180deg,rgba(176,126,64,.2),rgba(176,126,64,0) 10px) border-box', 'multiply');
        add('linear-gradient(0deg,rgba(176,126,64,.2),rgba(176,126,64,0) 10px) border-box', 'multiply');
        add(`linear-gradient(90deg,${lit}.55) 0 1px,${lit}0) 1px) border-box`);
        // age: blotchy toning, cockle, foxing, a thumb and a dog-ear, stretched over the leaf
        add(`url(${PAPERS.age}) 0 0/100% 100% no-repeat border-box border-box`, 'multiply');
        // the engraved border cut in the steel: a strong line and a hairline, inside the plate mark
        const rule = (inset, w, a) => {
          const c = `linear-gradient(rgba(30,25,20,${a}),rgba(30,25,20,${a}))`, sz = `calc(100% - ${2 * inset}px)`;
          add(`${c} ${inset}px ${inset}px/${sz} ${w}px no-repeat padding-box border-box`);
          add(`${c} ${inset}px calc(100% - ${inset}px)/${sz} ${w}px no-repeat padding-box border-box`);
          add(`${c} ${inset}px ${inset}px/${w}px ${sz} no-repeat padding-box border-box`);
          add(`${c} calc(100% - ${inset}px) ${inset}px/${w}px ${sz} no-repeat padding-box border-box`);
        };
        rule(7, 1.2, .82); rule(10.5, .7, .62);
        // the paper itself: pressed smooth inside the plate mark, soft rough wove outside it
        add(`url(${PAPERS.smooth}) 0 0/160px 160px repeat padding-box padding-box`);
        add(`url(${PAPERS.rough}) 0 0/160px 160px repeat border-box border-box`);
        box.style.background = L.join(',') + ',#ede4cc';
        box.style.backgroundBlendMode = B.join(',');
        // the leaf's margin outside the plate mark; the page edges stacked beneath it; the green cloth board
        box.style.border = 'clamp(9px, 2.6vw, 18px) solid transparent';
        box.style.borderRadius = '2px';
        const stack = [];
        for (let i = 1; i <= 7; i++) { const tone = 214 - i * 2 + (i % 2 ? -34 : 0); stack.push(`-${i}px 0 0 ${(i * .55).toFixed(2)}px rgb(${tone},${tone - 12},${tone - 40})`); }
        box.style.boxShadow = ['0 0 0 .5px rgba(70,52,30,.35)', ...stack, '-6px 0 0 10px #2f4234', '-6px 0 0 11px #26372b', '0 10px 22px 8px rgba(0,0,0,.4)'].join(',');
        box.style.color = INK;
      },
    },

    // ---------- Finish: marbled specimens, tipped in at two corners ----------
    finish: {
      tile(g, t, H) {
        const [q, r] = cellOf(t), h = hash3(q + 50, r + 50, 7);
        const fam = FAM[((q - r) % 3 + 3) % 3];   // neighbours never share a pattern (a 3-colouring of the hex grid)
        // each is cut from its own part of the sheet, turned as it lay on the cutting board (and turned with the board)
        const rot = (h % 4) * 90 + (((h >>> 7) % 9) - 4) * 2 + (t.rot || 0) * 60, ox = 50 + (h >>> 5) % (SU - 100), oy = 50 + (h >>> 13) % (SU - 100);
        const tw = (((h >>> 9) % 21) - 10) / 10 * 1.2;   // pasted a hair askew
        const lift = t.sel ? 1 : 0, X = t.x - lift * .9, Y = t.y - lift * 1.6;
        // hairline shadow: thin paper, pasted flat (a chosen specimen is lifted off the page, its shadow longer)
        if (lift) el('polygon', { points: hexS(t.x + 2.2, t.y + 3.6, 46.4), fill: '#2a1606', opacity: .5, filter: `url(#${P}soft2)` }, g);
        const sg = el('g', { transform: `rotate(${tw.toFixed(2)} ${f1(X)} ${f1(Y)})` }, g);
        if (!lift) el('polygon', { points: hexS(t.x + .5, t.y + 1, 46.6), fill: '#3b2412', opacity: .45, filter: `url(#${P}soft)` }, sg);
        const a = -rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        const hp = hexA(0, 0, 46.4).map(([x, y]) => [ox + x * ca - y * sa, oy + x * sa + y * ca]);
        const s = el('g', { transform: `translate(${f1(X)} ${f1(Y)}) rotate(${rot}) translate(${-ox} ${-oy})` }, sg);
        el('polygon', { points: ptsStr(hp), fill: sheetFill(fam, t.fill) }, s);
        // a calm patch of the ground colour where the letter and count go, so that anyone's letters read on the marbling
        // (our own labels take it away again: the label is the calm patch)
        el('ellipse', { cx: f1(X), cy: f1(Y - 1), rx: 24, ry: 33, fill: t.fill, mask: `url(#${P}washm)`, 'data-fmwash': 1 }, sg);
        const cx = (h >>> 3) % 210, cy = (h >>> 11) % 210;   // the satin and cockle: shifted, never turned, so its light stays upper left
        el('polygon', { points: hexS(X - cx, Y - cy, 46.2), fill: `url(#${P}cockle)`, transform: `translate(${cx} ${cy})` }, sg);
        el('polygon', { points: hexS(X, Y, 46.2), fill: `url(#${P}sheen)` }, sg);
        const V = hexA(X, Y, 46.4);   // 0 upper right, 1 lower right, 2 bottom, 3 lower left, 4 upper left, 5 top
        el('polygon', { points: hexS(X, Y, 45.2), fill: 'none', stroke: `url(#${P}rub)`, 'stroke-width': 3.2 }, sg);
        el('polyline', { points: ptsStr([V[3], V[4], V[5], V[0]]), fill: 'none', stroke: '#fffbf0', 'stroke-width': lift ? 1.1 : .8, opacity: .8, 'stroke-linejoin': 'round' }, sg);
        el('polyline', { points: ptsStr([V[0], V[1], V[2], V[3]]), fill: 'none', stroke: '#3c2714', 'stroke-width': .7, opacity: .5, 'stroke-linejoin': 'round' }, sg);
        // tipped in with paste at two corners; on some sheets one corner has let go and lifts, throwing a little shadow
        const lc = (h >>> 17) % 3 === 0 ? 1 + ((h >>> 19) % 2) : -1;
        const pc = [(h >>> 21) % 6, ((h >>> 21) % 6 + 2 + ((h >>> 24) % 2)) % 6].filter((v) => v !== lc);
        for (const v of pc) { const [px, py] = V[v], an = Math.atan2(py - Y, px - X) * 180 / Math.PI; el('use', { href: `#${P}paste`, transform: `translate(${f1(px - (px - X) * .2)} ${f1(py - (py - Y) * .2)}) rotate(${an.toFixed(0)}) rotate(90) scale(${(.85 + ((h >>> (v + 3)) % 5) * .08).toFixed(2)})` }, sg); }
        // chosen: lifted off the page, and ruled round in red like a rubricated label (our own label, reprinted red,
        // says it instead and takes this away)
        if (lift) { const fr = el('g', { 'data-fmsel': 1, opacity: .92 }, sg); el('polygon', { points: hexS(X, Y, 40.6), fill: 'none', stroke: LABEL, 'stroke-width': 6, opacity: .8 }, fr); el('polygon', { points: hexS(X, Y, 42.2), fill: 'none', stroke: RED, 'stroke-width': 2.2 }, fr); el('polygon', { points: hexS(X, Y, 38.6), fill: 'none', stroke: RED, 'stroke-width': .8 }, fr); }
        if (lc > 0) {
          const [vx, vy] = V[lc], P1 = V[(lc + 5) % 6], P2 = V[(lc + 1) % 6], at = (Pt, k) => [vx + (Pt[0] - vx) * k, vy + (Pt[1] - vy) * k];
          const A = at(P1, .3), Bp = at(P2, .3), ux = (vx - X) / 46.4, uy = (vy - Y) / 46.4;
          g.insertBefore(el('polygon', { points: ptsStr([A, [vx + ux * 2.6 + 1.6, vy + uy * 2.6 + 2.4], Bp]), fill: '#2a1808', opacity: .5, filter: `url(#${P}soft)` }), sg);
          el('polygon', { points: ptsStr([A, [vx, vy], Bp]), fill: `url(#${P}lift)`, transform: `rotate(${(Math.atan2(uy, ux) * 180 / Math.PI).toFixed(0)} ${f1(vx)} ${f1(vy)})` }, sg);
          el('line', { x1: f1(A[0]), y1: f1(A[1]), x2: f1(Bp[0]), y2: f1(Bp[1]), stroke: '#3c2714', 'stroke-width': .35, opacity: .35 }, sg);
        }
      },
    },

    // ---------- Letters: Caslon capitals on oval paper labels (reprinted in red once chosen) ----------
    font: {
      letter(g, t, H) {
        // on our own specimen, the label replaces the calm patch; a small one is kept where someone else's count may go
        const w = g.querySelector('[data-fmwash]'), fr = g.querySelector('[data-fmsel]');
        if (fr) fr.remove();
        if (w) { w.setAttribute('cy', f1(+w.getAttribute('cy') + 30)); w.setAttribute('rx', 15); w.setAttribute('ry', 10); }
        label(g, t, false);
      },
    },

    // ---------- Counts: a red numeral under the letter ----------
    counts: {
      count(g, t, H) {
        const n = String(t.n), mine = g.querySelector('[data-fmlab]');
        if (mine) {   // our own letter label is on this tile: reprint it tall, with the numeral inside it
          mine.remove();
          const w = g.querySelector('[data-fmwash]'), fr = g.querySelector('[data-fmsel]');
        if (fr) fr.remove(); if (w) w.remove();
          const p = label(g, t, true);
          el('text', { x: 0, y: 21.4, 'text-anchor': 'middle', 'font-family': FONT, 'font-weight': 700, 'font-size': 13.6, fill: RED }, p).textContent = n;
          return;
        }
        // on anyone else's letters: a small oval label of its own, pasted under the letter
        const [q, r] = cellOf(t), hh = hash3(q + 50, r + 50, 5), ja = (((hh >>> 8) % 11) - 5) * .6;
        const lg = el('g', { transform: `translate(${f1(t.x)} ${f1(t.y + 27)}) rotate(${ja.toFixed(1)})`, class: 'upright' }, g);
        el('use', { href: `#${P}lab-${n.length > 1 ? 'w' : 'c'}-${t.sel ? 'r' : 'k'}` }, lg);
        el('text', { x: 0, y: 4.6, 'text-anchor': 'middle', 'font-family': FONT, 'font-weight': 700, 'font-size': 12.6, fill: RED, filter: `url(#${P}press)` }, lg).textContent = n;
      },
    },

    // ---------- Walls: a thick-and-thin printer's rule, mitred at every bend, printed in one pull ----------
    walls: {
      wall(g, w, H) {
        const pts = []; for (let i = 0; i + 1 < w.length; i += 2) pts.push([w[i], w[i + 1]]);
        if (pts.length < 2) return;
        const L = pts.length, ext = (a, b, e) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [b[0] + dx / l * e, b[1] + dy / l * e]; };
        const closed = L > 2 && Math.hypot(pts[0][0] - pts[L - 1][0], pts[0][1] - pts[L - 1][1]) < .5;
        const P2 = closed ? pts.concat([pts[1]]) : [ext(pts[1], pts[0], 3), ...pts.slice(1, -1), ext(pts[L - 2], pts[L - 1], 3)];
        const pg = el('g', { filter: `url(#${P}press)` }, g);
        frame(pg, P2, 9);
        el('polyline', { points: ptsStr(offsetLine(P2, -1.2)), fill: 'none', stroke: '#f3ead4', 'stroke-width': 12.5, 'stroke-linejoin': 'miter', opacity: .9 }, pg);
        el('polyline', { points: ptsStr(offsetLine(P2, -2.2)), fill: 'none', stroke: INK, 'stroke-width': 5.6, 'stroke-linejoin': 'miter' }, pg);
        el('polyline', { points: ptsStr(offsetLine(P2, 2.9)), fill: 'none', stroke: INK, 'stroke-width': 1.3, 'stroke-linejoin': 'miter' }, pg);
      },
    },

    // ---------- Trail: a crimson silk bookmark ribbon, laid under the labels ----------
    trail: {
      trail(g, pts, H, info) {
        // the ribbon runs from label to label and tucks under each, so it never covers a letter (whoever's letters they are);
        // swallow-tailed where it starts
        const segs = [];
        for (let i = 0; i + 1 < pts.length; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay); if (L < 1) continue;
          const ux = (bx - ax) / L, uy = (by - ay) / L, da = tuck(ux, uy, 6.3), db = tuck(-ux, -uy, 6.3);
          if (L - da - db > 1) segs.push([[ax + ux * da, ay + uy * da], [bx - ux * db, by - uy * db]]);
        }
        const [a, b] = pts, L0 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (a[0] - b[0]) / L0, uy = (a[1] - b[1]) / L0, nx = -uy, ny = ux, Wd = 6;
        const d0 = tuck(ux, uy, Wd), E = Math.max(40, d0 + 12), s0 = [a[0] + ux * d0, a[1] + uy * d0];
        const tip = [a[0] + ux * E, a[1] + uy * E], notch = [a[0] + ux * (E - 7), a[1] + uy * (E - 7)];
        const tailP = (w) => ptsStr([[s0[0] + nx * w, s0[1] + ny * w], [tip[0] + nx * w, tip[1] + ny * w], notch, [tip[0] - nx * w, tip[1] - ny * w], [s0[0] - nx * w, s0[1] - ny * w]]);
        const line = (attrs, parent) => { for (const [p, q] of segs) el('line', Object.assign({ x1: f1(p[0]), y1: f1(p[1]), x2: f1(q[0]), y2: f1(q[1]) }, attrs), parent); };
        const sh = el('g', { transform: 'translate(1.2 2.2)', opacity: .45, filter: `url(#${P}soft)` }, g);
        frame(sh, pts.concat([tip]), 14);
        line({ stroke: '#1c0806', 'stroke-width': 12.5 }, sh); el('polygon', { points: tailP(Wd), fill: '#1c0806' }, sh);
        el('polygon', { points: tailP(Wd), fill: '#f0e2c4', stroke: '#5a1010', 'stroke-width': .6 }, g);
        el('polygon', { points: tailP(Wd - 1.6), fill: '#9a1b24' }, g);
        el('polygon', { points: tailP(Wd - 1.6), fill: `url(#${P}rib)` }, g);
        line({ stroke: '#5a1010', 'stroke-width': 12.6 }, g);
        line({ stroke: '#f0e2c4', 'stroke-width': 11.6 }, g);
        line({ stroke: '#9a1b24', 'stroke-width': 8.6 }, g);
        line({ stroke: `url(#${P}rib)`, 'stroke-width': 8.6 }, g);
        const hl = el('g', { transform: 'translate(-.5 -1.2)', opacity: .45 }, g); line({ stroke: '#e86a6e', 'stroke-width': 2 }, hl);
      },
    },

    // ---------- Celebration: the book is given a shake ----------
    party: {
      start(ctx, W, Ht, cx, cy, H, info) {
        HH = HH || H;
        const r = rng(hash3(Math.round(W), Math.round(Ht), (info && info.words || '').length + 7)), bd = info && info.board, bw = bd ? bd.width : Math.min(W, 560), bh = bd ? bd.height : Math.min(Ht, 520);
        const rp = (info && info.ramp && info.ramp.length ? info.ramp : RAMPC), k = clamp(bw / 520, .65, 1.3), items = [];
        // pieces fall out from between the leaves: thrown up and out by the shake, then drifting down, turning over as they go
        const STILL = 1100, piece = (spr, sc, x0, y0, z) => {
          const fl = .004 + r() * .005, ph = (r() < .8 ? (r() - .5) * 1.1 : Math.PI / 1.3 + (r() - .5) * .8) / 1.3 - fl * STILL;   // most land face up in the still frame
          items.push({ spr, sc, x: x0, y: y0, vx: (r() - .5) * 11 * k + (x0 - cx) / bw * 14 * k, vy: -(6 + r() * 9) * k, a: r() * 6.28, va: (r() - .5) * .08, ph, fl, sw: (12 + r() * 22) * k, z });
        };
        if (built) {
          for (let i = 0; i < 12; i++) {
            const fill = rp[(i * 4 + 1) % rp.length], spr = specimenSprite(FAM[i % 3], fill, 28, 300 + i);
            piece(spr, (.55 + r() * .45) * k, cx + (r() - .5) * bw * .8, cy + (r() - .5) * bh * .6, 1);
          }
        }
        for (let i = 0; i < 7; i++) piece(pansySprite(64, i % 2), (.8 + r() * .5) * k, cx + (r() - .5) * bw * .9, cy + (r() - .5) * bh * .7, 2);
        let last = 0;
        const step = (dt) => {
          for (const p of items) {
            p.vy += .22 * dt * k; p.vx *= Math.pow(.985, dt); p.vy *= Math.pow(.95, dt);   // air: paper sails, it does not drop
            p.vy = Math.min(p.vy, (1.6 + p.sc) * k);
            p.ph += p.fl * 16.7 * dt; p.x += (p.vx + Math.cos(p.ph) * p.sw * .05) * dt; p.y += p.vy * dt; p.a += (p.va + Math.sin(p.ph) * .02) * dt;
          }
        };
        const draw = (p) => {
          const fl = Math.cos(p.ph * 1.3), s = p.sc;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.scale(s * (.25 + .75 * Math.abs(fl)), s);
          ctx.shadowColor = 'rgba(40,24,10,.28)'; ctx.shadowBlur = 6; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 5;
          ctx.drawImage(p.spr, -p.spr.width / 2, -p.spr.height / 2);
          if (fl < -.2 && p.z === 1) { ctx.shadowColor = 'transparent'; ctx.globalAlpha = .85; ctx.fillStyle = '#ece2c8'; ctx.beginPath(); hexA(0, 0, 28).forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.fill(); }   // the plain back of the sheet
          ctx.restore();
        };
        return {
          dur: 3800, stillT: 1100,
          frame(t, kf) {
            const dt = Math.max(0, Math.min(4, kf || (t - last) / 16.7)); last = t; step(dt);
            for (const p of items) if (p.z === 1) draw(p);
            for (const p of items) if (p.z === 2) draw(p);
          },
        };
      },
    },

    preview: {
      tray() {
        return `<svg viewBox="-28 -21 56 42">${pvPaper}<rect x="-28" y="-21" width="56" height="42" fill="#d8c49c" opacity=".25"/>`
          + '<rect x="-20" y="-13" width="60" height="50" fill="#f3ecda"/><path d="M-20 37V-13H40" fill="none" stroke="#7a6248" stroke-opacity=".55" stroke-width="1.2"/>'
          + `<rect x="-15.5" y="-8.5" width="60" height="50" fill="none" stroke="${INK}" stroke-width=".9"/><rect x="-13" y="-6" width="60" height="50" fill="none" stroke="${INK}" stroke-width=".4"/>`
          + '<circle cx="-23" cy="9" r="1" fill="#8a5a2a" opacity=".55"/><circle cx="-24.5" cy="14" r=".6" fill="#8a5a2a" opacity=".5"/><circle cx="8" cy="-17" r=".7" fill="#8a5a2a" opacity=".5"/><circle cx="3" cy="9" r=".5" fill="#8a5a2a" opacity=".4"/>'
          + '<rect x="-28" y="-21" width="2.4" height="42" fill="#a07a48" opacity=".3"/></svg>';
      },
      finish() {
        const id = pvId();
        return `<svg viewBox="-28 -21 56 42">${pvPaper}${pvHex(0, 0, 19, 6, id)}</svg>`;
      },
      font() {
        return `<svg viewBox="-28 -21 56 42">${pvPaper}${pvLabel(0, -.5, .7, 'A', '', false)}</svg>`;
      },
      counts() {
        const id = pvId();
        return `<svg viewBox="-28 -21 56 42">${pvPaper}${pvHex(-12, -10, 34, 2, id)}<ellipse cx="4" cy="8" rx="11.5" ry="10" fill="${LABEL}"/><ellipse cx="4" cy="8" rx="9.6" ry="8.1" fill="none" stroke="${INK}" stroke-width=".8"/><text x="4" y="12.6" text-anchor="middle" font-family="&quot;Libre Caslon Text&quot;,Georgia,serif" font-weight="700" font-size="12.6" fill="${RED}">3</text></svg>`;
      },
      walls() {
        const P2 = [[-22, 14], [-4, 4], [-4, -16], [14, -26]], o = (d) => ptsStr(offsetLine(P2, d));
        return `<svg viewBox="-28 -21 56 42">${pvPaper}<polyline points="${o(-1.2)}" fill="none" stroke="#f3ead4" stroke-width="12.5" stroke-linejoin="miter" opacity=".9"/><polyline points="${o(-2.2)}" fill="none" stroke="${INK}" stroke-width="5.6" stroke-linejoin="miter"/><polyline points="${o(2.9)}" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linejoin="miter"/></svg>`;
      },
      trail() {
        const a = [-20, 12], b = [0, 0], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (a[0] - b[0]) / L, uy = (a[1] - b[1]) / L, nx = -uy, ny = ux, E = 16;
        const tail = (w) => ptsStr([[a[0] + nx * w, a[1] + ny * w], [a[0] + ux * E + nx * w, a[1] + uy * E + ny * w], [a[0] + ux * (E - 7), a[1] + uy * (E - 7)], [a[0] + ux * E - nx * w, a[1] + uy * E - ny * w], [a[0] - nx * w, a[1] - ny * w]]);
        return `<svg viewBox="-28 -21 56 42">${pvPaper}<g transform="scale(.82) translate(2 2)"><polygon points="${tail(6)}" fill="#f0e2c4" stroke="#5a1010" stroke-width=".6"/><polygon points="${tail(4.4)}" fill="#9a1b24"/>${pvRibbon([a, b, [40, 0]])}</g></svg>`;
      },
      party() {
        const a = pvId(), b = pvId();
        return `<svg viewBox="-28 -21 56 42">${pvPaper}`
          + `<g transform="translate(-13 -6) rotate(-18) scale(.55 .45)">${pvHex(0, 0, 14, 0, a)}</g>`
          + `<g transform="translate(14 11) rotate(25) scale(.5 .4)">${pvHex(0, 0, 14, 5, b)}</g>`
          + '<g transform="translate(-4 9) rotate(-15) scale(.55)"><ellipse cx="-6" cy="-7" rx="8" ry="9" fill="#6c4a78" transform="rotate(-20 -6 -7)"/><ellipse cx="6" cy="-7" rx="8" ry="9" fill="#6c4a78" transform="rotate(20 6 -7)"/><ellipse cx="-8" cy="2" rx="7" ry="7" fill="#b99a48"/><ellipse cx="8" cy="2" rx="7" ry="7" fill="#b99a48"/><ellipse cx="0" cy="6" rx="8.5" ry="8" fill="#c4a650"/><circle cx="0" cy="2.5" r="1.6" fill="#d6b040"/></g></svg>';
      },
    },
  };
})());
