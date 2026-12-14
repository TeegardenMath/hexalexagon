// Skin pack: tray. The classic trays remade as physical surfaces, baked per pixel on first use (height fields → normals →
// one light from the upper left), cached as images and handed to the tray box as background layers. See skins-src/SKINS.md.
defSkins((() => {
  const LX = -0.5, LY = -0.6, LZ = 0.62;                  // the one light: upper left, about 40° up
  const MS = {}, BAKED = {}, PV = {};                      // first-use timings, tray bakes, panel swatches
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const rngOf = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ---------- gradient noise (periodic when px/py are given), fbm, low-res fields ---------- */
  let PM = null, GX = null, GY = null;
  function tables() {
    if (PM) return; PM = new Uint8Array(512); GX = new Float32Array(256); GY = new Float32Array(256);
    const r = rngOf(7331), p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) PM[i] = p[i & 255];
    for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
  }
  function nz(x, y, px = 256, py = 256, s = 0) {
    let ix = Math.floor(x), iy = Math.floor(y); const fx = x - ix, fy = y - iy;
    ix %= px; if (ix < 0) ix += px; iy %= py; if (iy < 0) iy += py;
    const jx = ix + 1 === px ? 0 : ix + 1, jy = iy + 1 === py ? 0 : iy + 1, s0 = s & 255;
    const a = PM[PM[(ix + s0) & 255] + (iy & 255)], b = PM[PM[(jx + s0) & 255] + (iy & 255)], c = PM[PM[(ix + s0) & 255] + (jy & 255)], d = PM[PM[(jx + s0) & 255] + (jy & 255)];
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const va = GX[a] * fx + GY[a] * fy, vb = GX[b] * (fx - 1) + GY[b] * fy, vc = GX[c] * fx + GY[c] * (fy - 1), vd = GX[d] * (fx - 1) + GY[d] * (fy - 1);
    return 1.45 * (va + (vb - va) * ux + (vc - va + (va - vb - vc + vd) * ux) * uy);
  }
  function fbm(x, y, o, s = 0, px = 256, py = 256, g = 0.5) {
    let v = 0, a = 1, n = 0;
    for (let k = 0; k < o; k++) { v += a * nz(x, y, px, py, s + k * 37); n += a; a *= g; x *= 2; y *= 2; px *= 2; py *= 2; }
    return v / n;
  }
  // a smooth field sampled every `st` pixels, read back bilinearly: low-frequency work stays cheap at any size
  function grid(W, H, st, fn) {
    const gw = Math.ceil(W / st) + 2, gh = Math.ceil(H / st) + 2, a = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) a[j * gw + i] = fn(i * st, j * st);
    return { a, gw, st, mx: (gw - 2) * st - 1e-3, my: (gh - 2) * st - 1e-3 };
  }
  function at(G, x, y) {
    x = x < 0 ? 0 : x > G.mx ? G.mx : x; y = y < 0 ? 0 : y > G.my ? G.my : y;
    const fx = x / G.st, fy = y / G.st, i = fx | 0, j = fy | 0, tx = fx - i, ty = fy - j, k = j * G.gw + i, a = G.a;
    return (a[k] * (1 - tx) + a[k + 1] * tx) * (1 - ty) + (a[k + G.gw] * (1 - tx) + a[k + G.gw + 1] * tx) * ty;
  }
  // a periodic noise tile in device pixels (Tw, Th powers of two) for fine detail: one array read per pixel
  // instead of a noise call. fx, fy are cycles per CSS px at S device px per CSS px (rounded to fit the period).
  function ptile(Tw, Th, fx, fy, S, sd) {
    const lx = Math.max(1, Math.round(Tw * fx / S)), ly = Math.max(1, Math.round(Th * fy / S)), a = new Float32Array(Tw * Th);
    for (let j = 0; j < Th; j++) for (let i = 0; i < Tw; i++) a[j * Tw + i] = nz((i + 0.5) / Tw * lx, (j + 0.5) / Th * ly, lx, ly, sd);
    a.w = Tw - 1; a.h = Th - 1; a.sh = Math.log2(Tw); return a;
  }
  const pt = (a, x, y) => a[((y & a.h) << a.sh) | (x & a.w)];
  const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  // per-pixel painter: fn(x, y, o) writes linear-ish 0..255 rgb (and optional alpha in o[3]) into o
  function paint(W, H, fn, alpha) {
    tables();
    const c = cnv(W, H), x = c.getContext('2d'), im = x.createImageData(c.width, c.height), d = im.data, o = [0, 0, 0, 255];
    let k = 0, ds = 0x9e3779b9;
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++, k += 4) {
      o[3] = 255; fn(i, j, o);
      ds ^= ds << 13; ds ^= ds >>> 17; ds ^= ds << 5; const dz = ((ds >>> 0) / 4294967296) - 0.5;   // dither: no banding in dark gradients
      d[k] = o[0] + dz; d[k + 1] = o[1] + dz; d[k + 2] = o[2] + dz; d[k + 3] = alpha ? o[3] : 255;
    }
    x.putImageData(im, 0, 0); return c;
  }
  const jpg = (c, q = 0.9) => c.toDataURL('image/jpeg', q), png = (c) => c.toDataURL('image/png');
  const hexrgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

  /* ---------- wood: growth rings cut by a board, pores along the grain ---------- */
  // u runs along the grain, v across it, in CSS px. A board sawn a little off the log's axis cuts its rings into
  // cathedral arches; earlywood carries the open pores, latewood is the dark dense band.
  function woodFn(o) {
    const r = rngOf(o.seed), vc = o.vc, D0 = o.D0, sl = o.slope, rw = o.ring, ph = r() * 9, sd = o.seed;
    tables(); const LUT = new Float32Array(4096); for (let i = 0; i < 4096; i++) LUT[i] = nz(i * 0.25 * 0.035, 0.5, 256, 256, sd) * 1.4;
    return (u, v, G) => {
      const w = at(G.warp, u, v), wob = at(G.wob, u, v);
      const dv = v - vc + w * o.warpA, D = D0 + sl * u + wob * o.wobA;
      const d = Math.sqrt(dv * dv + D * D);
      // ring width changes year to year (a function of radius only), plus a little local wander
      return d / rw + ph + LUT[Math.min(4095, d * 4 | 0)] + at(G.wan, u, v) * 0.18;
    };
  }
  // the smooth fields of one board, and its ring phase sampled finely enough to interpolate (rows v0..v1 only)
  function woodGrids(W, H, st, o, v0 = -1e9, v1 = 1e9) {
    const s = o.seed, G = {
      warp: grid(W, H, st, (x, y) => fbm(x * o.wf, y * o.wf * 3, 4, s + 1)),
      wob: grid(W, H, st, (x, y) => fbm(x * 0.004, y * 0.01, 2, s + 2)),
      streak: grid(W, H, st, (x, y) => (y < v0 - 12 || y > v1 + 12 ? 0 : fbm(x * 0.003, y * 0.04, 4, s + 3))),
      wan: grid(W, H, Math.min(st, 3), (x, y) => (y < v0 - 6 || y > v1 + 6 ? 0 : nz(x * 0.015, y * 0.09, 256, 256, s + 1))),
    }, f = woodFn(o);
    G.ph = grid(W, H, 1.25, (x, y) => (y < v0 - 4 || y > v1 + 4 ? 0 : f(x, y, G)));
    return G;
  }
  // semi-ring-porous: open earlywood, darkening into dense latewood, a crisp line where the next year starts
  let LATE = null;
  function woodAt(G, u, v, f) {
    if (!LATE) { LATE = new Float32Array(1025); for (let i = 0; i <= 1024; i++) { const t = i / 1024; LATE[i] = Math.pow(sm(0.12, 0.88, t), 1.6) * (1 - sm(0.94, 1, t)); } }
    const p = at(G.ph, u, v), t = p - Math.floor(p); f[0] = t; f[1] = LATE[t * 1024 | 0]; f[2] = at(G.streak, u, v);
  }
  // a wood colour at (u, v): palette o.c = [earlywood, latewood, mineral streak, warm figure], pores as fine dark dashes
  function woodShade(f, u, v, o, out, X, Y, Q) {
    const t = f[0], late = f[1], streak = f[2], c = o.c, sd = o.seed;
    let r = mix(c[0][0], c[1][0], late * o.ringC), g = mix(c[0][1], c[1][1], late * o.ringC), b = mix(c[0][2], c[1][2], late * o.ringC);
    const dk = sm(0.05, 0.45, -streak) * o.streakDk, wm = sm(0.08, 0.5, streak) * (o.warm || 0);
    r = mix(mix(r, c[2][0], dk), c[3][0], wm); g = mix(mix(g, c[2][1], dk), c[3][1], wm); b = mix(mix(b, c[2][2], dk), c[3][2], wm);
    // pores: thin dashes along the grain, crowded in the earlywood
    const pn = Q ? pt(Q[0], X, Y) : nz(u * o.poreU, v * o.poreV, 256, 256, sd + 9), pn2 = Q ? pt(Q[1], X, Y) : nz(u * o.poreU * 0.7, v * o.poreV * 1.3 + 40, 256, 256, sd + 19);
    const thr = o.poreT + late * 0.22, pore = Math.max(sm(thr, thr + 0.16, pn), sm(thr + 0.08, thr + 0.22, pn2) * 0.8) * o.poreA;
    // fibre striations: the satin "silk" that runs with the grain under an oil finish
    const fib = 1 + (Q ? pt(Q[2], X, Y) : nz(u * 0.05, v * 2.4, 256, 256, sd + 11)) * 0.045 + (Q ? pt(Q[3], X, Y) : nz(u * 0.012, v * 0.7, 256, 256, sd + 12)) * 0.05;
    const k = fib * (1 - pore);
    out[0] = r * k; out[1] = g * k; out[2] = b * k;
  }

  const woodTiles = (o, S, w = 512, h = 256) => [ptile(w, h, o.poreU, o.poreV, S, o.seed + 9), ptile(w, h, o.poreU * 0.7, o.poreV * 1.3, S, o.seed + 19), ptile(w, h / 2, 0.05, 2.4, S, o.seed + 11), ptile(w, h / 2, 0.012, 0.7, S, o.seed + 12)];

  // periodic noise over a T x T2 tile: f cycles per CSS px, rounded so the lattice fits the tile exactly
  const pn = (u, v, fx, fy, T, T2, sd) => { const X = Math.max(1, Math.round(fx * T)), Y = Math.max(1, Math.round(fy * T2)); return nz(u * X / T, v * Y / T2, X, Y, sd); };

  /* ---------- light, relief, cells ---------- */
  const HL = Math.hypot(LX, LY, LZ + 1), HX = LX / HL, HY = LY / HL, HZ = (LZ + 1) / HL;
  const dif = (nx, ny, nzz) => (nx * LX + ny * LY + nzz * LZ) / LZ;                       // 1 on a flat face
  const spc = (nx, ny, nzz, p) => { const d = nx * HX + ny * HY + nzz * HZ; return d > 0 ? Math.pow(d, p) : 0; };
  // jittered cells on a torus (n x m, unit size) with weights: a power diagram gives granules of mixed size
  function cells(n, m, seed, jit = 0.85) {
    const r = rngOf(seed), N = n * m, X = new Float32Array(N), Y = new Float32Array(N), R = new Float32Array(N), V = new Float32Array(N);
    for (let k = 0; k < N; k++) { X[k] = 0.5 + (r() - 0.5) * jit; Y[k] = 0.5 + (r() - 0.5) * jit; R[k] = r(); V[k] = r(); }
    return { n, m, X, Y, R, V };
  }
  // F1, F2 and the nearest cell's index for (x, y) in cell units; wt scales the per-cell weight
  function near(C, x, y, wt, o) {
    const ix = Math.floor(x), iy = Math.floor(y); let f1 = 1e9, f2 = 1e9, id = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      let ci = (ix + di) % C.n; if (ci < 0) ci += C.n; let cj = (iy + dj) % C.m; if (cj < 0) cj += C.m;
      const k = cj * C.n + ci, dx = x - (ix + di + C.X[k]), dy = y - (iy + dj + C.Y[k]), d = Math.sqrt(dx * dx + dy * dy) - wt * C.R[k];
      if (d < f1) { f2 = f1; f1 = d; id = k; } else if (d < f2) f2 = d;
    }
    o[0] = f1; o[1] = f2; o[2] = id;
  }
  // a seamless tile, Tw x Th CSS px at S device px per CSS px; fn(u, v, x, y, o) in CSS px and device px
  function tileImg(Tw, Th, S, fn, alpha) {
    const W = Math.round(Tw * S), H = Math.round(Th * S);
    return paint(W, H, (x, y, o) => fn((x + 0.5) * Tw / W, (y + 0.5) * Th / H, x, y, o), alpha);
  }
  // normals from a periodic height field h (W x H), k = slope gain
  function normals(h, W, H, k) {
    const N = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, xl = y * W + (x ? x - 1 : W - 1), xr = y * W + (x < W - 1 ? x + 1 : 0), yu = (y ? y - 1 : H - 1) * W + x, yd = (y < H - 1 ? y + 1 : 0) * W + x;
      let nx = -(h[xr] - h[xl]) * k, ny = -(h[yd] - h[yu]) * k; const l = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      N[i * 3] = nx * l; N[i * 3 + 1] = ny * l; N[i * 3 + 2] = l;
    }
    return N;
  }
  // light reaching each texel of a periodic height field: march toward the light, soft
  function shadow(h, W, H, steps, stepPx, rise) {
    const out = new Float32Array(W * H), lx = LX / Math.hypot(LX, LY), ly = LY / Math.hypot(LX, LY);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const h0 = h[y * W + x]; let occ = 0;
      for (let s = 1; s <= steps; s++) {
        let xx = Math.round(x + lx * s * stepPx) % W, yy = Math.round(y + ly * s * stepPx) % H; if (xx < 0) xx += W; if (yy < 0) yy += H;
        const over = h[yy * W + xx] - (h0 + s * rise); if (over > occ) occ = over;
      }
      out[y * W + x] = 1 - clamp(occ * 2.2, 0, 0.85);
    }
    return out;
  }
  // canvas strokes drawn so they wrap round a T x T tile
  function wrapDo(T, x, y, m, fn) { for (const ox of [0, x < m ? T : 0, x > T - m ? -T : 0]) for (const oy of [0, y < m ? T : 0, y > T - m ? -T : 0]) if ((ox || oy || (ox === 0 && oy === 0))) fn(x + ox, y + oy); }

  /* ---------- borders: a 9-slice image, four rails mitred at the corners ---------- */
  // pix(k, along, d, mitre, out): rail k (0 top, 1 bottom, 2 left, 3 right), `along` its length, `d` in from the outer
  // edge, `mitre` the distance to the corner joint, all in CSS px. The middle M px stretches (or repeats, if periodic).
  function edgeImg(b, S, pix, M = 220) {
    const F = 2 * b + M, N = Math.round(F * S);
    return paint(N, N, (x, y, px) => {
      const X = (x + 0.5) / S, Y = (y + 0.5) / S, dT = Y, dB = F - Y, dL = X, dR = F - X, m = Math.min(dT, dB, dL, dR);
      if (m > b) { px[0] = px[1] = px[2] = 0; return; }
      if (m === dT) pix(0, X, dT, Math.min(dL, dR) - m, px); else if (m === dB) pix(1, X, dB, Math.min(dL, dR) - m, px);
      else if (m === dL) pix(2, Y, dL, Math.min(dT, dB) - m, px); else pix(3, Y, dR, Math.min(dT, dB) - m, px);
    });
  }
  const IN = [[0, 1], [0, -1], [1, 0], [-1, 0]];   // each rail's inward direction
  // a wooden frame: rounded outer edge, flat top, an inner chamfer down to the surface, grain along each rail
  function frameImg(b, S, o) {
    const fo = Object.assign({ vc: -40, D0: 60, slope: 0.01, ring: 3.2, warpA: 4, wobA: 6, wf: 0.006, seed: 5 }, o), F = 2 * b + 180;
    const rails = [0, 1, 2, 3].map((k) => { const oo = Object.assign({}, fo, { seed: fo.seed + k * 13, vc: fo.vc + k * 17 }); return { G: woodGrids(F, b + 2, 4, oo), o: oo }; }), Q = woodTiles(fo, S, 256, 64);
    const prof = o.prof || ((d) => { const e = d / b; return e < 0.22 ? Math.sqrt(1 - ((0.22 - e) / 0.22) ** 2) : e > 0.72 ? 1 - 0.55 * ((e - 0.72) / 0.28) : 1; });
    const col = [0, 0, 0], ff = [0, 0, 0];
    return edgeImg(b, S, (k, along, d, mit, px) => {
      const R = rails[k]; woodAt(R.G, along, d, ff); woodShade(ff, along, d, R.o, col, along * S + k * 61 | 0, d * S + k * 23 | 0, Q);
      const e = 0.35, s = (prof(Math.min(b, d + e)) - prof(Math.max(0, d - e))) / (2 * e) * b * 0.16;
      let nx = -s * IN[k][0], ny = -s * IN[k][1]; const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l;
      const L = clamp(dif(nx, ny, 1 / l), 0.25, 1.6), sp = spc(nx, ny, 1 / l, 40) * (o.gloss || 0.25) * 255;
      const m = L * (mit < 0.5 / S + 0.35 ? 0.55 : 1) * (d > b - 0.6 ? 0.5 : 1);
      px[0] = col[0] * m + sp; px[1] = col[1] * m + sp * 0.9; px[2] = col[2] * m + sp * 0.75;
    }, 180);
  }
  // a row of thread stitches round a 9-slice image (period P, at d in from the edge), drawn after the cloth
  function stitchRows(c, b, S, M, rows, o) {
    const x = c.getContext('2d'), F = 2 * b + M, r = rngOf(o.seed || 3);
    const one = (ax, ay, bx, by) => {
      const j = () => (r() - 0.5) * 0.25, ux = Math.sign(bx - ax) * o.w * 0.5, uy = Math.sign(by - ay) * o.w * 0.5;   // round caps stay inside the stitch length
      ax = (ax + ux + j()) * S; ay = (ay + uy + j()) * S; bx = (bx - ux + j()) * S; by = (by - uy + j()) * S;
      x.lineCap = 'round';
      x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = o.w * 1.25 * S; x.beginPath(); x.moveTo(ax + 0.35 * S, ay + 0.45 * S); x.lineTo(bx + 0.35 * S, by + 0.45 * S); x.stroke();
      x.strokeStyle = o.dark; x.lineWidth = o.w * S; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke();
      x.strokeStyle = o.col; x.lineWidth = o.w * 0.72 * S; x.beginPath(); x.moveTo(ax - 0.12 * S, ay - 0.15 * S); x.lineTo(bx - 0.12 * S, by - 0.15 * S); x.stroke();
      x.strokeStyle = o.hi; x.lineWidth = o.w * 0.28 * S; x.beginPath(); x.moveTo(ax - 0.22 * S, ay - 0.26 * S); x.lineTo(bx - 0.22 * S, by - 0.26 * S); x.stroke();
      x.fillStyle = 'rgba(0,0,0,.55)'; for (const [px, py] of [[ax, ay], [bx, by]]) { x.beginPath(); x.arc(px + 0.1 * S, py + 0.1 * S, o.w * 0.45 * S, 0, 7); x.fill(); }
    };
    for (const d of rows) {
      const P = o.P, L = o.L, n = Math.round(M / P), p = M / n;
      for (let i = 0; i < n; i++) { const a = b + i * p + (p - L) / 2; one(a, d, a + L, d); one(a, F - d, a + L, F - d); one(d, a, d, a + L); one(F - d, a, F - d, a + L); }
      for (let a = b - p + (p - L) / 2; a > d + 0.5; a -= p) { const a2 = Math.max(a, d); for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const X = (v) => (sx > 0 ? v : F - v), Y = (v) => (sy > 0 ? v : F - v);
        one(X(a2), Y(d), X(a2 + L), Y(d)); one(X(d), Y(a2), X(d), Y(a2 + L)); } }
    }
    return c;
  }

  /* ---------- the trays ---------- */
  const T = {};
  // one soft light pool from the upper left, falling off to the lower right (the same lamp on every tray)
  const lamp = (a = 0.14, d = 0.22) => `radial-gradient(130% 120% at 15% 6%, rgba(255,248,232,${a}), rgba(255,248,232,0) 48%, rgba(0,0,0,${(d * 0.5).toFixed(3)}) 78%, rgba(0,0,0,${d}))`;
  function size(el) {
    const w = clamp(el && el.offsetWidth || 560, 90, 700), h = clamp(el && el.offsetHeight || 520, 60, 760);
    const dpr = el && el._dpr || Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    return { w, h, dpr, pv: !!(el && el._pv) };
  }
  function layers(el, L, extra) {
    el.style.backgroundImage = L.map((l) => l[0]).join(',');
    el.style.backgroundSize = L.map((l) => l[1] || '100% 100%').join(',');
    el.style.backgroundPosition = L.map((l) => l[2] || '0 0').join(',');
    el.style.backgroundRepeat = L.map((l) => l[3] || 'no-repeat').join(',');
    el.style.backgroundBlendMode = L.map((l) => l[4] || 'normal').join(',');
    Object.assign(el.style, extra || {});
  }
  // bake once per item (again only if the tray has grown a lot), timing the first use; swatches bake their own small copy
  function baked(id, el, fn) {
    const z = size(el), key = z.pv ? id + ':pv' : id, c = BAKED[key];
    if (c && c.w * c.dpr >= z.w * z.dpr * 0.8) return c;
    tables(); const t0 = performance.now(); const r = fn(z); r.w = z.w; r.dpr = z.dpr; BAKED[key] = r;
    if (!z.pv && MS[id] == null) MS[id] = Math.round(performance.now() - t0);
    return r;
  }
  // tiles are shared by the tray and its swatch (keyed by device scale)
  const TILES = {};
  const tile = (key, S, fn) => TILES[key + '@' + S] || (TILES[key + '@' + S] = fn(S));
  const tS = (z) => (z.pv ? 1 : Math.min(2, z.dpr));
  const mS = (z, cap, px = 1.1e6) => Math.min(z.dpr, cap, Math.sqrt(px / (z.w * z.h)));
  const frameCss = (url, b, S, rep) => ({ border: `${b}px solid transparent`, borderImage: `url(${url}) ${Math.round(b * S)} / ${b}px / 0 ${rep || 'stretch'}` });
  const shadowOut = (k = 1) => `0 1px 1px rgba(0,0,0,${0.3 * k}), 0 3px 6px rgba(20,12,5,${0.28 * k}), 0 14px 30px rgba(20,12,5,${0.28 * k})`;

  // ---- Walnut: three flat-sawn black-walnut boards glued edge to edge, oiled to a satin sheen, in a walnut rim
  const WAL = { c: [[124, 84, 56], [70, 44, 30], [62, 48, 48], [150, 98, 58]], ringC: 0.85, streakDk: 0.55, warm: 0.45, poreU: 0.14, poreV: 2.0, poreT: 0.3, poreA: 0.6 };
  T.walnut = {
    bake(z) {
      const S = mS(z, 1.6, 8e5), W = Math.round(z.w * S), H = Math.round(z.h * S);
      const n = 3, cuts = [0, 0.36, 0.69, 1].map((f) => f * z.h), boards = [];
      for (let k = 0; k < n; k++) {
        const r = rngOf(40 + k * 7), h0 = cuts[k], h1 = cuts[k + 1];
        const o = Object.assign({}, WAL, { seed: 100 + k * 23, vc: h0 + (h1 - h0) * (0.3 + r() * 0.5), D0: 45 + r() * 50, slope: (r() < 0.5 ? -1 : 1) * (0.04 + r() * 0.05), ring: 3.6 + r() * 1.8, warpA: 7, wobA: 8, wf: 0.004 });
        o.D0 += o.slope < 0 ? z.w * -o.slope : 0;
        boards.push({ h0, h1, o, G: woodGrids(z.w, z.h, 6, o, h0, h1), tone: 0.92 + r() * 0.14 });
      }
      const col = [0, 0, 0], ff = [0, 0, 0], Q = woodTiles(boards[0].o, S);
      const c = paint(W, H, (x, y, px) => {
        const u = (x + 0.5) / S, v = (y + 0.5) / S; let k = 0; while (k < n - 1 && v > boards[k].h1) k++;
        const B = boards[k]; woodAt(B.G, u, v, ff); woodShade(ff, u, v, B.o, col, x + k * 173, y, Q);
        const glue = k > 0 && v - B.h0 < 0.45 ? 0.62 : 1, m = B.tone * glue;
        px[0] = col[0] * m; px[1] = col[1] * m; px[2] = col[2] * m;
      });
      const b = z.pv ? 9 : 13, FS = Math.min(2, z.dpr), fr = frameImg(b, FS, Object.assign({}, WAL, { c: [[104, 70, 46], [60, 38, 26], [54, 42, 42], [128, 84, 50]], gloss: 0.18 }));
      return { url: jpg(c, 0.92), frame: jpg(fr, 0.9), b, S: FS };
    },
    apply(el) {
      const B = baked('walnut', el, T.walnut.bake);
      layers(el, [
        ['radial-gradient(70% 55% at 26% 18%, rgba(255,226,190,.16), rgba(255,226,190,0) 70%)', '100% 100%', '0 0', 'no-repeat', 'screen'],
        [lamp(0.05, 0.3)],
        [`url(${B.url})`, 'cover', 'center'],
      ], Object.assign({ backgroundColor: '#3e2516', borderRadius: '4px', color: '#f3e6d6',
        boxShadow: 'inset 3px 4px 5px rgba(20,8,0,.55), inset 1px 1px 1px rgba(0,0,0,.4), ' + shadowOut() }, frameCss(B.frame, B.b, B.S)));
    },
  };

  /* ---------- empty slots: what a used-up tile leaves in each tray (tray.gone, board units; the slot belongs to the
     tray, so any tiles on it leave this). Kept quiet: they read as part of the surface, not as a new object. ---------- */
  const f1 = (v) => v.toFixed(1);
  const slotRng = (H, t, k = 0) => H.rng(H.hash('slot', k, t.i, Math.round(t.x), Math.round(t.y)));
  const ptsOf = (P) => P.map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ');
  // a hexagon pressed into the surface: a tint over the hollow, the wall facing the light in shade, the far wall lit
  function dent(g, H, t, o) {
    const r = o.r || H.R + 0.5, P = H.hexXY(t.x, t.y, r);
    g.append(H.mk('polygon', { points: ptsOf(P), fill: o.fill, 'fill-opacity': o.fa }));
    for (let i = 0; i < 6; i++) {
      const a = P[i], b = P[(i + 1) % 6], mx = (a[0] + b[0]) / 2 - t.x, my = (a[1] + b[1]) / 2 - t.y, d = (mx * LX + my * LY) / Math.hypot(mx, my) / Math.hypot(LX, LY);
      g.append(H.mk('line', { x1: f1(a[0]), y1: f1(a[1]), x2: f1(b[0]), y2: f1(b[1]), stroke: d > 0 ? o.dark : o.lite, 'stroke-opacity': (Math.abs(d) * o.k).toFixed(2), 'stroke-width': o.w, 'stroke-linecap': 'round' }));
    }
  }
  // a hexagon's outline with its corners nudged and extra points along each side, for hand-made or torn edges
  function wobble(t, r, rnd, j, per = 3) {
    const P = []; let H6 = []; for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); H6.push([t.x + r * Math.cos(a), t.y + r * Math.sin(a)]); }
    for (let i = 0; i < 6; i++) { const a = H6[i], b = H6[(i + 1) % 6]; for (let k = 0; k < per; k++) { const u = k / per; P.push([a[0] + (b[0] - a[0]) * u + (rnd() - 0.5) * j, a[1] + (b[1] - a[1]) * u + (rnd() - 0.5) * j]); } }
    return P;
  }
  const SLOT = {
    felt: (g, H, t) => dent(g, H, t, { fill: '#001a0c', fa: 0.12, dark: '#001208', lite: '#9fd8b0', k: 0.4, w: 2 }),   // the baize nap pressed flat
    velvet: (g, H, t) => dent(g, H, t, { fill: '#100006', fa: 0.3, dark: '#000', lite: '#ff8aa4', k: 0.5, w: 2.4 }),   // crushed pile
    midnight: (g, H, t) => dent(g, H, t, { fill: '#00000c', fa: 0.16, dark: '#000006', lite: '#9fb2ea', k: 0.42, w: 1.8 }),   // pressed into the leather
    gum: (g, H, t) => dent(g, H, t, { fill: '#7a1f48', fa: 0.14, dark: '#7a1f48', lite: '#fff3f8', k: 0.7, w: 2.4 }),   // the soft mat still holds the shape
    aurora: (g, H, t) => dent(g, H, t, { fill: '#05030e', fa: 0.2, dark: '#05030e', lite: '#b4f0e6', k: 0.38, w: 1.8 }),   // a shallow crease in the silk
    marble: (g, H, t) => dent(g, H, t, { fill: '#6d6c68', fa: 0.1, dark: '#5d5c58', lite: '#ffffff', k: 0.6, w: 1.6 }),   // a socket cut into the slab
    cork: (g, H, t) => {   // pressed into the cork, and the three pins that held the tile have left their holes
      dent(g, H, t, { fill: '#3a1e08', fa: 0.2, dark: '#2a1404', lite: '#fbe6c4', k: 0.65, w: 2 });
      const rnd = slotRng(H, t), P = H.hexXY(t.x, t.y, H.R - 7);
      for (const i of [5, 1, 3]) { const [x, y] = P[i], dx = (rnd() - 0.5) * 3, dy = (rnd() - 0.5) * 3;
        g.append(H.mk('circle', { cx: f1(x + dx + 0.4), cy: f1(y + dy + 0.5), r: 2, fill: '#fbe6c4', 'fill-opacity': 0.45 }), H.mk('circle', { cx: f1(x + dx), cy: f1(y + dy), r: 1.5, fill: '#1c0e06', 'fill-opacity': 0.85 })); }
    },
    walnut: (g, H, t) => {   // the tile kept the light off: the oil underneath stayed darker than the faded board around it
      for (const [r, a] of [[H.R + 1.5, 0.1], [H.R - 0.5, 0.12], [H.R - 2.5, 0.14]]) g.append(H.mk('polygon', { points: H.hexPts(t.x, t.y, r), fill: '#120600', 'fill-opacity': a, 'stroke-linejoin': 'round' }));
      g.append(H.mk('polygon', { points: H.hexPts(t.x, t.y, H.R + 0.5), fill: 'none', stroke: '#0c0400', 'stroke-opacity': 0.3, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));   // the oil's tide line
    },
    chalk: (g, H, t) => {   // someone traced round the tile in chalk before it went; half wiped since
      // two passes of the chalk, a little apart, each catching the board's grain (tiny breaks, never a dashed line)
      const rnd = slotRng(H, t);
      g.append(H.mk('polygon', { points: ptsOf(wobble(t, H.R + 1, rnd, 1.4, 4)), fill: '#dfe8df', 'fill-opacity': 0.05, stroke: '#eef3ea', 'stroke-opacity': 0.34, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-dasharray': '38 0.7 24 1.1 31 0.5 45 0.9' }),
        H.mk('polygon', { points: ptsOf(wobble(t, H.R + 1.6, rnd, 1.8, 3)), fill: 'none', stroke: '#f4f7f0', 'stroke-opacity': 0.22, 'stroke-width': 1.1, 'stroke-linejoin': 'round', 'stroke-dasharray': '27 0.6 41 1 19 0.8' }));
    },
    graph: (g, H, t) => {   // its outline, pencilled lightly, the corners overshooting as a quick hand does
      const rnd = slotRng(H, t), P = H.hexXY(t.x, t.y, H.R); let d = '';
      for (let i = 0; i < 6; i++) { const a = P[i], b = P[(i + 1) % 6], ux = (b[0] - a[0]) / H.R, uy = (b[1] - a[1]) / H.R, o0 = 1 + rnd() * 2, o1 = 1 + rnd() * 2.5, jy = (rnd() - 0.5) * 0.8;
        d += `M${f1(a[0] - ux * o0)} ${f1(a[1] - uy * o0 + jy)}L${f1(b[0] + ux * o1)} ${f1(b[1] + uy * o1 - jy)}`; }
      g.append(H.mk('path', { d, fill: 'none', stroke: '#5f6672', 'stroke-opacity': 0.42, 'stroke-width': 0.9, 'stroke-linecap': 'round' }));
    },
    denim: (g, H, t) => {   // worn pale round its edges, the way a phone fades a pocket
      g.append(H.mk('polygon', { points: H.hexPts(t.x, t.y, H.R - 1), fill: '#b4c8e2', 'fill-opacity': 0.05, stroke: '#b4c8e2', 'stroke-opacity': 0.1, 'stroke-width': 8, 'stroke-linejoin': 'round' }),
        H.mk('polygon', { points: H.hexPts(t.x, t.y, H.R - 1), fill: 'none', stroke: '#c8d8ec', 'stroke-opacity': 0.2, 'stroke-width': 3, 'stroke-linejoin': 'round' }));
    },
    goldleaf: (g, H, t) => {   // the leaf lifted with the tile: the red bole underneath shows, with a ragged gold edge
      const rnd = slotRng(H, t), P = ptsOf(wobble(t, H.R - 1, rnd, 2.2, 5));
      g.append(H.mk('polygon', { points: P, fill: '#521a10', 'fill-opacity': 0.82, stroke: '#f0d57a', 'stroke-opacity': 0.55, 'stroke-width': 0.9, 'stroke-linejoin': 'round' }));
    },
    stars: (g, H, t) => {   // a darker patch of sky, six faint stars at its corners joined like a constellation
      const rnd = slotRng(H, t), P = H.hexXY(t.x, t.y, H.R - 2).map(([x, y]) => [x + (rnd() - 0.5) * 3, y + (rnd() - 0.5) * 3]);
      g.append(H.mk('polygon', { points: H.hexPts(t.x, t.y, H.R - 2), fill: '#000004', 'fill-opacity': 0.3 }),
        H.mk('polygon', { points: ptsOf(P), fill: 'none', stroke: '#a9b8ee', 'stroke-opacity': 0.26, 'stroke-width': 0.7, 'stroke-linejoin': 'round' }));
      for (const [x, y] of P) g.append(H.mk('circle', { cx: f1(x), cy: f1(y), r: f1(0.9 + rnd() * 0.7), fill: '#e8eeff', 'fill-opacity': 0.85 }));
    },
  };

  // ---- Card Table: green wool baize, napped and brushed one way, in a French-polished mahogany rail
  T.felt = {
    bake(z) {
      const S = z.pv ? 1 : 0.5, W = Math.round(z.w * S), H = Math.round(z.h * S), base = [30, 90, 60];
      const mac = paint(W, H, (x, y, o) => {
        const u = x / S, v = y / S, m = fbm(u * 0.012, v * 0.012, 4, 3) * 0.09 + fbm(u * 0.05, v * 0.05, 3, 4) * 0.05 + fbm(u * 0.0025, v * 0.05, 3, 5) * 0.07;
        o[0] = base[0] * (1 + m); o[1] = base[1] * (1 + m); o[2] = base[2] * (1 + m);
      });
      // the nap: a fine grey fuzz of short fibres lying mostly one way, laid over the colour in overlay
      const TS = tS(z), fib = tile('felt', TS, (S2) => {
        const T2 = 128, c = tileImg(T2, T2, S2, (u, v, X, Y, o) => { const n = pn(u, v, 1.4, 0.8, T2, T2, 18) * 0.55 + pn(u, v, 3.4, 2.4, T2, T2, 19) * 0.45; o[0] = o[1] = o[2] = 128 + n * 16; });
        const x = c.getContext('2d'), r = rngOf(17), A = 0.62; x.lineCap = 'round';
        for (let k = 0, n = S2 < 1.5 ? 3500 : 7000; k < n; k++) {
          const px = r() * T2, py = r() * T2, l = 0.5 + r() * r() * 2.4, a = A + (r() - 0.5) * 1.8, bend = (r() - 0.5) * l * 0.7, lite = r() < 0.5;
          x.strokeStyle = lite ? `rgba(255,255,255,${0.03 + r() * 0.07})` : `rgba(0,0,0,${0.03 + r() * 0.08})`; x.lineWidth = (0.2 + r() * 0.2) * S2;
          wrapDo(T2, px, py, l + 2, (X, Y) => { x.beginPath(); x.moveTo(X * S2, Y * S2); x.quadraticCurveTo((X + Math.cos(a) * l / 2 - Math.sin(a) * bend) * S2, (Y + Math.sin(a) * l / 2 + Math.cos(a) * bend) * S2, (X + Math.cos(a) * l) * S2, (Y + Math.sin(a) * l) * S2); x.stroke(); });
        }
        return jpg(c, 0.9);
      });
      const b = z.pv ? 8 : 12, FS = Math.min(2, z.dpr);
      const fr = frameImg(b, FS, { c: [[112, 50, 34], [74, 32, 24], [60, 30, 28], [128, 62, 40]], ringC: 0.7, streakDk: 0.4, warm: 0.4, poreU: 0.16, poreV: 2.2, poreT: 0.36, poreA: 0.45, gloss: 0.5, seed: 61, ring: 2.6 });
      return { url: jpg(mac, 0.92), fib, b, S: FS, frame: jpg(fr, 0.9) };
    },
    apply(el) {
      const B = baked('felt', el, T.felt.bake);
      layers(el, [[lamp(0.12, 0.34)], [`url(${B.fib})`, '128px 128px', '0 0', 'repeat', 'overlay'], [`url(${B.url})`, 'cover', 'center']],
        Object.assign({ backgroundColor: '#22603f', borderRadius: '3px', color: '#e8f2ea', boxShadow: 'inset 3px 4px 6px rgba(0,10,4,.6), inset 0 0 14px rgba(0,10,4,.35), ' + shadowOut() }, frameCss(B.frame, B.b, B.S)));
    },
  };

  // ---- Midnight: a midnight-blue pebble-grain leather desk pad, saddle-stitched round the edge
  T.midnight = {
    bake(z) {
      const TS = tS(z), grain = tile('leather', TS, (S2) => {
        const Tc = 128, W = Math.round(Tc * S2), C = cells(40, 40, 77, 0.9), h = new Float32Array(W * W), f = [0, 0, 0];
        for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
          const u = (x + 0.5) / W * 40, v = (y + 0.5) / W * 40; near(C, u, v, 0.35, f);
          const e = f[1] - f[0], dome = Math.pow(sm(0, 0.55, e), 0.7) * (0.75 + 0.25 * C.V[f[2]]) * (1 - 0.2 * clamp(f[0]));
          h[y * W + x] = dome + nz(u * 1.7, v * 1.7, 68, 68, 9) * 0.05;
        }
        const N = normals(h, W, W, 1.1 * S2 / 2.2), base = [24, 34, 72];
        return png(paint(W, W, (x, y, o) => {
          const i = y * W + x, nx = N[i * 3], ny = N[i * 3 + 1], nzz = N[i * 3 + 2], d = clamp(dif(nx, ny, nzz), 0.2, 1.7), cr = 0.8 + 0.2 * clamp(h[i] * 1.5);
          const sp = spc(nx, ny, nzz, 10) * 30 + spc(nx, ny, nzz, 40) * 14;
          o[0] = base[0] * d * cr + sp * 0.8; o[1] = base[1] * d * cr + sp * 0.9; o[2] = base[2] * d * cr + sp;
        }));
      });
      const S = z.pv ? 1 : 0.5, W = Math.round(z.w * S), H = Math.round(z.h * S);
      const mac = paint(W, H, (x, y, o) => { const u = x / S, v = y / S, m = 128 + 26 * fbm(u * 0.01, v * 0.01, 4, 21) + 12 * fbm(u * 0.04, v * 0.04, 3, 22); o[0] = o[1] = o[2] = m; });
      // the welt: the leather turned over the edge of the pad, stitched through in navy linen thread
      const b = z.pv ? 8 : 11, FS = Math.min(2, z.dpr), M = 96, gr = cells(30, 30, 5, 0.9), f = [0, 0, 0];
      const edge = edgeImg(b, FS, (k, along, d, mit, px) => {
        near(gr, along / 3.1, d / 3.1 + k * 7.3, 0.18, f); const e = sm(0, 0.42, f[1] - f[0]);
        const roll = d < 3.5 ? Math.sqrt(1 - ((3.5 - d) / 3.5) ** 2) : 1, s = d < 3.5 ? (3.5 - d) / 3.5 * 1.1 : d > b - 1.2 ? -0.6 : 0;
        let nx = -s * IN[k][0], ny = -s * IN[k][1]; const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l;
        const L = clamp(dif(nx, ny, 1 / l), 0.2, 1.6) * (0.78 + 0.22 * e) * (0.7 + 0.3 * roll), sp = spc(nx, ny, 1 / l, 16) * 40;
        px[0] = 26 * L + sp * 0.8; px[1] = 37 * L + sp * 0.9; px[2] = 74 * L + sp;
      }, M);
      stitchRows(edge, b, FS, M, [b * 0.55], { P: 3.2, L: 2.3, w: 0.95, col: '#3c4f86', dark: '#18223f', hi: 'rgba(170,190,240,.55)', seed: 8 });
      return { grain, mac: jpg(mac, 0.9), frame: png(edge), b, S: FS };
    },
    apply(el) {
      const B = baked('midnight', el, T.midnight.bake);
      layers(el, [
        ['radial-gradient(60% 45% at 24% 16%, rgba(150,175,235,.14), rgba(150,175,235,0) 70%)', '100% 100%', '0 0', 'no-repeat', 'screen'],
        [lamp(0.04, 0.34)], [`url(${B.mac})`, 'cover', 'center', 'no-repeat', 'soft-light'], [`url(${B.grain})`, '128px 128px', '0 0', 'repeat'],
      ], Object.assign({ backgroundColor: '#18214a', borderRadius: '10px', color: '#dfe6f7', boxShadow: 'inset 2px 3px 4px rgba(0,0,10,.55), ' + shadowOut() }, frameCss(B.frame, B.b, B.S, 'round')));
    },
  };

  // ---- Corkboard: agglomerated cork granules in a pine frame, pricked by years of drawing pins
  T.cork = {
    light: true,
    bake(z) {
      // sanded agglomerate: granules of bark pressed flat, each its own tone, blending at the joins; the cork's
      // cells show as a fine dark speckle and the gaps between granules as pits that the light finds the far wall of
      const TS = tS(z), gran = tile('cork', TS, (S2) => {
        const Tc = 160, W = Math.round(Tc * S2), n = 44, C = cells(n, n, 31, 0.95), h = new Float32Array(W * W), tn = new Float32Array(W * W), f = [0, 0, 0];
        for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
          const u = (x + 0.5) / W * n, v = (y + 0.5) / W * n;
          near(C, u + pn(u, v, 0.6, 0.6, n, n, 3) * 0.2 + pn(u, v, 2.5, 2.5, n, n, 13) * 0.12, v + pn(u, v, 0.6, 0.6, n, n, 4) * 0.2 + pn(u, v, 2.5, 2.5, n, n, 14) * 0.12, 0.9, f);
          const e = f[1] - f[0], i = y * W + x, k = f[2], pu = (x + 0.5) / S2, pv = (y + 0.5) / S2;
          // pits: where granules failed to meet, and open cells
          const pit = sm(0.1, 0.0, e) * sm(0.55, 0.75, pn(u, v, 0.9, 0.9, n, n, 15) * 0.5 + 0.5) + sm(0.58, 0.72, pn(pu, pv, 0.8, 0.8, Tc, Tc, 17)) * 0.8;
          h[i] = -pit * 1.2 + pn(pu, pv, 1.2, 1.2, Tc, Tc, 5) * 0.06;
          tn[i] = C.R[k] + (C.V[k] - 0.5) * 0.15 * sm(0.15, 0, e);
        }
        const N = normals(h, W, W, 0.9 * S2 / 2);
        const tones = [[198, 150, 100], [188, 140, 92], [206, 160, 110], [174, 126, 82], [214, 172, 122], [154, 108, 68]];
        return png(paint(W, W, (x, y, o) => {
          const i = y * W + x, r = tn[i], t = tones[r < 0.3 ? 0 : r < 0.52 ? 1 : r < 0.72 ? 2 : r < 0.86 ? 3 : r < 0.95 ? 4 : 5];
          const pu = (x + 0.5) / S2, pv = (y + 0.5) / S2, d = clamp(dif(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]), 0.3, 1.4), deep = clamp(-h[i]);
          const spk = 1 - 0.32 * sm(0.42, 0.7, pn(pu, pv, 2.6, 2.6, Tc, Tc, 6)) - 0.18 * sm(0.3, 0.6, pn(pu, pv, 4.2, 4.2, Tc, Tc, 16)) + 0.07 * pn(pu, pv, 0.9, 0.9, Tc, Tc, 26);
          const m = d * spk * (1 - deep * 0.55);
          o[0] = t[0] * m; o[1] = t[1] * m * (1 - deep * 0.08); o[2] = t[2] * m * (1 - deep * 0.15);
        }));
      });
      const S = z.pv ? 1 : 0.5, W = Math.round(z.w * S), H = Math.round(z.h * S), r = rngOf(12);
      // a paler oblong where a postcard kept the light off for years
      const card = { x: z.w * 0.62, y: z.h * 0.66, w: 120, h: 84 };
      const mac = paint(W, H, (x, y, o) => {
        const u = x / S, v = y / S, cardIn = sm(3, -3, Math.max(Math.abs(u - card.x) - card.w / 2, Math.abs(v - card.y) - card.h / 2));
        const m = 128 + 22 * fbm(u * 0.008, v * 0.008, 4, 41) + 10 * fbm(u * 0.03, v * 0.03, 3, 42) + 14 * cardIn; o[0] = o[1] = o[2] = m;
      });
      // pinholes: a dark prick with the crushed lip lit on its far side; clusters where notes were pinned
      let sv = `<svg xmlns='http://www.w3.org/2000/svg' width='${z.w}' height='${z.h}' viewBox='0 0 ${z.w} ${z.h}'>`;
      const hole = (x, y) => { const rr = 0.65 + r() * 0.4; sv += `<circle cx='${(x + 0.35).toFixed(1)}' cy='${(y + 0.4).toFixed(1)}' r='${(rr + 0.45).toFixed(2)}' fill='#f3d2a0' fill-opacity='.35'/><circle cx='${x.toFixed(1)}' cy='${y.toFixed(1)}' r='${rr.toFixed(2)}' fill='#1e1006' fill-opacity='.85'/>`; };
      const notes = Math.round(z.w * z.h / 26000);
      for (let k = 0; k < notes; k++) { const x0 = r() * z.w, y0 = r() * z.h, w = 50 + r() * 90, h = 40 + r() * 70; for (const [dx, dy] of [[0, 0], [w, 0], [0, h], [w, h]]) if (r() < 0.8) hole(x0 + dx + (r() - 0.5) * 3, y0 + dy + (r() - 0.5) * 3); }
      for (const [dx, dy] of [[0, 0], [card.w, 0], [0, card.h], [card.w, card.h]]) hole(card.x - card.w / 2 + 4 + dx * 0.93, card.y - card.h / 2 + 4 + dy * 0.9);
      for (let k = 0; k < notes * 2; k++) { const x0 = r() * z.w, y0 = r() * z.h; hole(x0, y0); if (r() < 0.3) hole(x0 + (r() - 0.5) * 6, y0 + (r() - 0.5) * 6); }
      sv += '</svg>';
      const b = z.pv ? 9 : 14, FS = Math.min(2, z.dpr);
      const fr = frameImg(b, FS, { c: [[230, 194, 140], [178, 118, 62], [196, 150, 100], [236, 200, 146]], ringC: 1, streakDk: 0.25, warm: 0.3, poreU: 0.1, poreV: 2, poreT: 0.5, poreA: 0.15, gloss: 0.12, seed: 23, ring: 4.5, prof: (d) => { const e = d / b; return e < 0.15 ? Math.sqrt(1 - ((0.15 - e) / 0.15) ** 2) : e > 0.8 ? 1 - 0.6 * ((e - 0.8) / 0.2) : 1; } });
      return { gran, mac: jpg(mac, 0.9), pins: 'data:image/svg+xml,' + encodeURIComponent(sv).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29'), b, S: FS, frame: jpg(fr, 0.9) };
    },
    apply(el) {
      const B = baked('cork', el, T.cork.bake);
      layers(el, [[lamp(0.12, 0.26)], [`url(${B.pins})`, '100% 100%'], [`url(${B.mac})`, 'cover', 'center', 'no-repeat', 'soft-light'], [`url(${B.gran})`, '160px 160px', '0 0', 'repeat']],
        Object.assign({ backgroundColor: '#b07c48', borderRadius: '3px', color: '#2b1c10', boxShadow: 'inset 2px 3px 4px rgba(50,25,5,.55), inset 0 0 0 1px rgba(60,30,8,.4), ' + shadowOut() }, frameCss(B.frame, B.b, B.S)));
    },
  };

  // ---- Chalkboard: a green enamelled board wiped with a felt eraser, ghosts of old lessons in the haze, in an oak frame
  T.chalk = {
    bake(z) {
      const S = mS(z, 1.25, 7e5), W = Math.round(z.w * S), H = Math.round(z.h * S), r = rngOf(55);
      const lo = paint(Math.round(z.w / 4), Math.round(z.h / 4), (x, y, o) => { const u = x * 4, v = y * 4, m = 1 + fbm(u * 0.006, v * 0.006, 4, 61) * 0.08 + fbm(u * 0.03, v * 0.03, 3, 62) * 0.04; o[0] = 40 * m; o[1] = 58 * m; o[2] = 49 * m; });
      const c = cnv(W, H), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(lo, 0, 0, W, H);
      // ghosts of chalk writing: a few lines and loops, then wiped
      x.lineCap = 'round'; x.lineJoin = 'round';
      x.fillStyle = 'rgba(235,240,230,.07)'; x.textBaseline = 'middle';
      const lines = ['x² + 3x − 4 = 0', '(x + 4)(x − 1)', 'Homework p. 42', 'θ = 60°', 'Spelling: hexagon', 'a² + b² = c²'];
      for (let k = 0; k < 5; k++) { x.save(); x.translate(z.w * (0.05 + r() * 0.5) * S, z.h * (0.12 + k * 0.18 + r() * 0.06) * S); x.rotate((r() - 0.5) * 0.06); x.font = `${(20 + r() * 10) * S}px "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive`; x.fillText(lines[k % lines.length], 0, 0); x.restore(); }
      x.strokeStyle = 'rgba(235,240,230,.06)'; x.lineWidth = 2 * S; x.beginPath(); x.arc(z.w * 0.72 * S, z.h * 0.3 * S, 60 * S, 0, 6.3); x.stroke();
      // the eraser: a felt block whose streaks follow its stroke, swept in overlapping arcs
      const stamp = cnv(64, 24), sx = stamp.getContext('2d');
      for (let i = 0; i < 24; i++) { sx.fillStyle = `rgba(225,232,222,${(0.25 + 0.75 * r()) * (i > 1 && i < 22 ? 1 : 0.4)})`; sx.fillRect(0, i, 64, 1); }
      sx.globalCompositeOperation = 'destination-in'; const gr = sx.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.2, '#000'); gr.addColorStop(0.8, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = gr; sx.fillRect(0, 0, 64, 24);
      for (let k = 0; k < 9; k++) {
        let px = z.w * (r() * 0.9), py = z.h * (0.08 + r() * 0.84), a = (r() - 0.5) * 0.5, len = 140 + r() * 260, al = 0.018 + r() * 0.03, vert = r() < 0.3;
        if (vert) a += Math.PI / 2;
        for (let s = 0; s < len; s += 3) {
          a += (r() - 0.5) * 0.06; px += Math.cos(a) * 3; py += Math.sin(a) * 3 + (vert ? 0 : Math.sin(s * 0.05) * 1.4);
          x.save(); x.translate(px * S, py * S); x.rotate(a + Math.PI / 2); x.globalAlpha = al; x.drawImage(stamp, -24 * S, -8 * S, 48 * S, 18 * S); x.restore();
        }
      }
      x.globalAlpha = 1;
      // dust settling toward the ledge, and specks
      const dg = x.createLinearGradient(0, H * 0.72, 0, H); dg.addColorStop(0, 'rgba(225,230,220,0)'); dg.addColorStop(1, 'rgba(225,230,220,.1)'); x.fillStyle = dg; x.fillRect(0, 0, W, H);
      for (let k = 0; k < W * H / 900; k++) { const yy = Math.pow(r(), 0.6) * H; x.fillStyle = `rgba(235,240,232,${0.15 + r() * 0.4})`; x.fillRect(r() * W, yy, (0.5 + r()) * S * 0.6, (0.5 + r()) * S * 0.6); }
      const TS = tS(z), grain = tile('slate', TS, (S2) => tileImg(96, 96, S2, (u, v, X, Y, o) => {
        const n = pn(u, v, 0.9, 0.9, 96, 96, 71) * 0.5 + pn(u, v, 2.2, 2.2, 96, 96, 72) * 0.5, m = 128 + n * 22; o[0] = o[1] = o[2] = m;
      }));
      const b = z.pv ? 9 : 14, FS = Math.min(2, z.dpr);
      const fr = frameImg(b, FS, { c: [[150, 112, 72], [116, 82, 50], [106, 84, 62], [164, 122, 78]], ringC: 0.8, streakDk: 0.3, warm: 0.35, poreU: 0.18, poreV: 1.8, poreT: 0.3, poreA: 0.55, gloss: 0.12, seed: 87, ring: 3.4 });
      return { url: jpg(c, 0.92), grain: png(grain), b, S: FS, frame: jpg(fr, 0.9) };
    },
    apply(el) {
      const B = baked('chalk', el, T.chalk.bake);
      layers(el, [[lamp(0.06, 0.3)], [`url(${B.grain})`, '96px 96px', '0 0', 'repeat', 'overlay'], [`url(${B.url})`, 'cover', 'center']],
        Object.assign({ backgroundColor: '#28382f', borderRadius: '3px', color: '#eef2ea', boxShadow: 'inset 3px 4px 6px rgba(0,8,4,.6), ' + shadowOut() }, frameCss(B.frame, B.b, B.S)));
    },
  };

  // ---- Graph Paper: a sheet of cream engineering paper, 5 mm squares with a heavier line every fifth
  T.graph = {
    light: true,
    bake(z) {
      const TS = z.pv ? 1.5 : Math.min(3, z.dpr), Tc = 150;
      const grid0 = tile('graph', TS, (S2) => tileImg(Tc, Tc, S2, (u, v, X, Y, o) => {
        const fib = pn(u, v, 0.35, 1.4, Tc, Tc, 81) * 0.5 + pn(u, v, 1.1, 0.4, Tc, Tc, 82) * 0.5;
        const tooth = pn(u, v, 2.3, 2.3, Tc, Tc, 83);
        let p = 248 + fib * 3 + tooth * 2.5;
        const cov = (q, w) => { const d = Math.abs(q - Math.round(q / 6) * 6); return clamp((w / 2 - d) * S2 + 0.5); };
        const maj = (q) => { const d = Math.abs(q - Math.round(q / 30) * 30); return clamp((0.45 - d) * S2 + 0.5); };
        const ink = 0.82 + 0.18 * tooth + 0.12 * fib, a = Math.max(Math.max(cov(u, 0.42), cov(v, 0.42)) * 0.3, Math.max(maj(u), maj(v)) * 0.55) * ink;
        o[0] = mix(p, 92, a); o[1] = mix(p * 0.995, 156, a); o[2] = mix(p * 0.965, 176, a);
      }));
      const S = z.pv ? 1 : 0.5, W = Math.round(z.w * S), H = Math.round(z.h * S);
      const mac = paint(W, H, (x, y, o) => {   // gentle cockle where the sheet has taken up damp, and a faint grey smudge of graphite
        const u = x / S, v = y / S, ck = fbm(u * 0.006, v * 0.006, 3, 91), ck2 = fbm((u + 1) * 0.006, v * 0.006, 3, 91), m = 128 + (ck2 - ck) * 900 + fbm(u * 0.02, v * 0.02, 3, 92) * 6;
        o[0] = o[1] = o[2] = m;
      });
      return { grid: jpg(grid0, 0.93), mac: jpg(mac, 0.9) };
    },
    apply(el) {
      const B = baked('graph', el, T.graph.bake);
      layers(el, [[lamp(0.0, 0.12)], [`url(${B.mac})`, 'cover', 'center', 'no-repeat', 'soft-light'], [`url(${B.grid})`, '150px 150px', '-1px -1px', 'repeat']],
        { backgroundColor: '#f6f4ec', borderRadius: '2px', border: 'none', color: '#2a3340', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.6), 0 1px 1px rgba(40,30,10,.25), 0 2px 4px rgba(40,30,10,.12), 0 10px 22px rgba(40,30,10,.14)' });
    },
  };

  // ---- Denim: 3/1 right-hand twill, rope-dyed indigo warp over an undyed weft, faded on the high spots, a felled seam round the edge
  function denimPx(u, v, wear, o) {
    const p = 2, cx = Math.floor(u / p), cy = Math.floor(v / p), fx = u / p - cx, fy = v / p - cy, k = ((cx + cy) % 4 + 4) % 4;
    if (k !== 0) {   // warp float: three picks long, a rounded yarn diving under the weft at each end
      const s = ((k - 1) + fy) / 3, a = fx * 2 - 1, ends = 0.5 + 0.5 * Math.sin(Math.PI * s), crown = (1 - a * a) * Math.sin(Math.PI * s);
      const twist = 1 + 0.06 * Math.sin((fx * 1.2 + s * 3 * 0.9) * Math.PI * 4), slub = 1 + 0.3 * nz(cx * 0.75, v * 5 / 128, 96, 5, 3) + 0.08 * nz(cx * 0.375 + 7, v * 26 / 128, 48, 26, 4);
      const L = (0.86 + 0.2 * (1 - a * a) - 0.1 * a) * (0.35 + 0.75 * ends) * twist, core = sm(0.5, 1, crown) * wear;
      o[0] = mix(30 * slub, 150, core) * L; o[1] = mix(50 * slub, 170, core) * L; o[2] = mix(104 * slub, 198, core) * L;
    } else {         // weft showing between the floats: ecru, shaded by the warps either side
      const a = fy * 2 - 1, L = (0.45 + 0.3 * (1 - a * a)) * (0.55 + 0.45 * Math.sin(Math.PI * fx));
      o[0] = 112 * L; o[1] = 122 * L; o[2] = 146 * L;
    }
  }
  T.denim = {
    bake(z) {
      const TS = tS(z), weave = tile('denim', TS, (S2) => tileImg(256, 128, S2, (u, v, X, Y, o) => denimPx(u, v, 0.35 + 0.25 * pn(u, v, 0.05, 0.05, 256, 128, 5), o)));
      const S = z.pv ? 1 : 0.5, W = Math.round(z.w * S), H = Math.round(z.h * S);
      const mac = paint(W, H, (x, y, o) => { const u = x / S, v = y / S, m = 128 + 30 * fbm(u * 0.006, v * 0.006, 4, 101) + 12 * fbm(u * 0.004, v * 0.03, 3, 102); o[0] = o[1] = o[2] = m; });
      // the felled seam: two layers turned under, lighter where the fold has worn, two rows of gold topstitching
      const b = z.pv ? 9 : 14, FS = Math.min(2, z.dpr), M = 96, col = [0, 0, 0];
      const edge = edgeImg(b, FS, (k, along, d, mit, px) => {
        denimPx(along + k * 64, d + k * 16, 0.4, col);
        const fold = d < 3 ? Math.sqrt(1 - ((3 - d) / 3) ** 2) : 1, s = d < 3 ? (3 - d) / 3 * 1.4 : d > b - 1.4 ? -0.9 : 0;
        let nx = -s * IN[k][0], ny = -s * IN[k][1]; const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l;
        const L = clamp(dif(nx, ny, 1 / l), 0.25, 1.5) * (0.75 + 0.25 * fold), wr = sm(3.5, 0.5, d) * 0.5 + (mit < 0.6 ? 0.2 : 0);
        px[0] = mix(col[0], 175, wr) * L; px[1] = mix(col[1], 188, wr) * L; px[2] = mix(col[2], 205, wr) * L;
      }, M);
      stitchRows(edge, b, FS, M, [b * 0.42, b * 0.72], { P: 3.4, L: 2.6, w: 0.9, col: '#e0a446', dark: '#8a5a18', hi: 'rgba(255,236,180,.7)', seed: 4 });
      return { weave: jpg(weave, 0.92), mac: jpg(mac, 0.9), frame: png(edge), b, S: FS };
    },
    apply(el) {
      const B = baked('denim', el, T.denim.bake);
      layers(el, [[lamp(0.08, 0.3)], [`url(${B.mac})`, 'cover', 'center', 'no-repeat', 'soft-light'], [`url(${B.weave})`, '256px 128px', '0 0', 'repeat']],
        Object.assign({ backgroundColor: '#2a4468', borderRadius: '8px', color: '#e8eef8', boxShadow: 'inset 2px 3px 5px rgba(0,5,20,.55), ' + shadowOut() }, frameCss(B.frame, B.b, B.S, 'round')));
    },
  };

  // ---- Bubblegum: a pink silicone mat moulded with round nubs: soft sheen, light glowing through the thin rubber
  T.gum = {
    light: true,
    bake(z) {
      const TS = tS(z), mat = tile('gum', TS, (S2) => {
        const Tw = 88, Th = 76, W = Math.round(Tw * S2), Hh = Math.round(Th * S2), h = new Float32Array(W * Hh), R = 5.6;
        for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
          const u = (x + 0.5) / S2, v = (y + 0.5) / S2; let best = 1e9;
          for (let j = -1; j <= 4; j++) { const cy = j * 19 + 9.5, off = (j & 1) ? 11 : 0; for (let i = -1; i <= 4; i++) { const cx = i * 22 + off + 5.5; const dx = u - cx, dy = v - cy, d = dx * dx + dy * dy; if (d < best) best = d; } }
          const r = Math.sqrt(best), dome = r < R ? Math.pow(1 - (r / R) ** 2, 0.3) : 0, fil = sm(R + 1.6, R - 0.4, r);
          h[y * W + x] = (dome * 0.75 + fil * 0.45) * 2.2 + pn(u, v, 0.8, 0.8, Tw, Th, 7) * 0.02;
        }
        const N = normals(h, W, Hh, S2 / 2 * 0.9), Sh = shadow(h, W, Hh, 8, S2 * 0.7, 0.55);
        return png(paint(W, Hh, (x, y, o) => {
          const i = y * W + x, nx = N[i * 3], ny = N[i * 3 + 1], nzz = N[i * 3 + 2], w = 0.8;
          const d = clamp(((nx * LX + ny * LY + nzz * LZ) / LZ + w) / (1 + w), 0, 1.4) * (0.8 + 0.2 * Sh[i]);
          const sss = clamp(1 - d), sp = spc(nx, ny, nzz, 26) * 70 * (0.4 + 0.6 * Sh[i]) + spc(nx, ny, nzz, 6) * 16;
          const g2 = 0.25 * sss; o[0] = 236 * d + 70 * sss + sp; o[1] = 146 * d - 4 * sss + sp * 0.95 + g2 * 10; o[2] = 188 * d + 30 * sss + sp;
        }));
      });
      const S = z.pv ? 1 : 0.5, W = Math.round(z.w * S), H = Math.round(z.h * S);
      const mac = paint(W, H, (x, y, o) => { const u = x / S, v = y / S, m = 128 + 14 * fbm(u * 0.008, v * 0.008, 3, 111); o[0] = o[1] = o[2] = m; });
      return { mat, mac: jpg(mac, 0.9) };
    },
    apply(el) {
      const B = baked('gum', el, T.gum.bake);
      layers(el, [
        ['radial-gradient(80% 60% at 22% 12%, rgba(255,240,248,.28), rgba(255,240,248,0) 65%)', '100% 100%', '0 0', 'no-repeat', 'soft-light'],
        [lamp(0.0, 0.18)], [`url(${B.mac})`, 'cover', 'center', 'no-repeat', 'soft-light'], [`url(${B.mat})`, '88px 76px', '0 0', 'repeat']],
      { backgroundColor: '#ea92bd', borderRadius: '24px', border: 'none', color: '#5a1838',
        boxShadow: 'inset 2px 2px 1px rgba(255,235,245,.7), inset -2px -3px 3px rgba(150,30,90,.35), inset 0 0 0 1px rgba(170,60,110,.3), 0 2px 2px rgba(120,30,70,.25), 0 6px 14px rgba(120,30,70,.2), 0 16px 30px rgba(60,20,40,.18)' });
    },
  };

  // ---- Velvet: crimson cut-pile velvet on a padded board. Where the pile leans toward the light it lifts and
  // glows; where it leans away it sinks to near black. The edge rolls over the padding and catches the sheen.
  T.velvet = {
    bake(z) {
      const S = mS(z, 1, 6e5), W = Math.round(z.w * S), H = Math.round(z.h * S);
      const tl = Math.hypot(LX, LY), tx = LX / tl, ty = LY / tl;
      const A = grid(z.w, z.h, 4, (x, y) => fbm(x * 0.0045, y * 0.0045, 4, 121) * 3.2);
      const M = grid(z.w, z.h, 3, (x, y) => sm(-0.15, 0.4, fbm(x * 0.009, y * 0.009, 5, 122)) * 0.8 + 0.2 * sm(0.1, 0.5, fbm(x * 0.03, y * 0.03, 3, 123)));
      const U = grid(z.w, z.h, 4, (x, y) => fbm(x * 0.006, y * 0.006, 3, 124));
      const mac = paint(W, H, (x, y, o) => {
        const u = x / S, v = y / S, a = at(A, u, v), m = at(M, u, v), ca = Math.cos(a), sa = Math.sin(a);
        // brushed streaks run with the lean
        const st = nz((u * ca + v * sa) * 0.012, (-u * sa + v * ca) * 0.18, 256, 256, 125) * 0.35;
        const lean = clamp(m + st * m, 0, 1), face = ca * tx + sa * ty;
        const pad = 1 + (at(U, u + 2, v + 2) - at(U, u - 2, v - 2)) * -3;
        const b = clamp((0.42 + lean * (0.62 * face + 0.3)) * pad, 0.08, 1.4);
        // deep crimson in the shadows, a pinker, paler sheen at the top end
        o[0] = b < 0.6 ? mix(30, 112, b / 0.6) : mix(112, 214, (b - 0.6) / 0.8); o[1] = b < 0.6 ? mix(3, 16, b / 0.6) : mix(16, 86, (b - 0.6) / 0.8); o[2] = b < 0.6 ? mix(10, 38, b / 0.6) : mix(38, 108, (b - 0.6) / 0.8);
      });
      const TS = tS(z), pile = tile('velvet', TS, (S2) => {
        const Tc = 96, c = cnv(Tc * S2, Tc * S2), x = c.getContext('2d'), r = rngOf(131);
        for (let k = 0; k < 9000; k++) { const px = r() * Tc, py = r() * Tc, rr = (0.25 + r() * 0.3) * S2, lite = r() < 0.5; x.fillStyle = lite ? `rgba(255,150,170,${0.05 + r() * 0.12})` : `rgba(0,0,0,${0.08 + r() * 0.18})`; x.fillRect(px * S2, py * S2, rr, rr); }
        return png(c);
      });
      return { url: jpg(mac, 0.92), pile };
    },
    apply(el) {
      const B = baked('velvet', el, T.velvet.bake);
      layers(el, [[lamp(0.05, 0.3)], [`url(${B.pile})`, '96px 96px', '0 0', 'repeat'], [`url(${B.url})`, 'cover', 'center']],
        { backgroundColor: '#4a0d1e', borderRadius: '22px', border: 'none', color: '#f6dde3',
          boxShadow: 'inset 5px 6px 9px -3px rgba(255,120,145,.34), inset 2px 2px 3px rgba(255,170,185,.2), inset -6px -7px 12px -2px rgba(10,0,4,.75), inset 0 0 24px rgba(20,0,6,.45), ' + shadowOut() });
    },
  };

  // ---- Marble: a polished slab of Carrara: grey veins wandering through white calcite, blurred where they lie
  // deeper in the stone, a window reflected in the polish
  T.marble = {
    light: true,
    bake(z) {
      const S = mS(z, 1.5, 8e5), W = Math.round(z.w * S), H = Math.round(z.h * S), sc = 0.0042;
      const Q1 = grid(z.w, z.h, 4, (x, y) => fbm(x * sc, y * sc, 4, 141)), Q2 = grid(z.w, z.h, 4, (x, y) => fbm(x * sc + 5.2, y * sc + 1.3, 4, 142));
      // veins: long level lines of a warped ramp (they wander, branch and never close into rings), a fainter crossing set
      const D1 = grid(z.w, z.h, 1.5, (x, y) => (x * 0.55 + y * 0.84) * 0.0065 + 1.3 * at(Q1, x, y) + 0.22 * fbm(x * sc * 2.5 + at(Q2, x, y), y * sc * 2.5, 3, 148));
      const D2 = grid(z.w, z.h, 1.5, (x, y) => (x * 0.9 - y * 0.42) * 0.009 + 1.6 * at(Q2, x, y) + 0.18 * fbm(x * sc * 3, y * sc * 3, 3, 149));
      const VW = grid(z.w, z.h, 6, (x, y) => fbm(x * sc * 2.5, y * sc * 2.5, 3, 150)), MK = grid(z.w, z.h, 6, (x, y) => sm(-0.15, 0.3, fbm(x * sc * 1.8, y * sc * 1.8, 3, 146)));
      const CL = grid(z.w, z.h, 4, (x, y) => fbm(x * sc * 3, y * sc * 3, 5, 145));
      const mac = paint(W, H, (x, y, o) => {
        const u = x / S, v = y / S, d1 = at(D1, u, v), d2 = at(D2, u, v), t1 = Math.abs(d1 - Math.round(d1)), t2 = Math.abs(d2 - Math.round(d2)), vw = at(VW, u, v), mk = at(MK, u, v);
        const w1 = 0.01 + 0.04 * sm(-0.3, 0.6, vw), a1 = sm(-0.45, 0.25, vw);
        const vein = (1 - sm(w1 * 0.3, w1 * 1.7, t1)) * a1, halo = (1 - sm(0, 0.2, t1)) * (0.35 + 0.65 * a1), fine = (1 - sm(0.001, 0.0055, t2)) * mk, fh = (1 - sm(0, 0.05, t2)) * mk;
        const d3 = d1 * 7 + vw * 0.8, t3 = Math.abs(d3 - Math.round(d3)), lets = (1 - sm(0.01, 0.05, t3)) * (1 - sm(0.02, 0.1, t1)) * a1;
        const cl = at(CL, u, v), base = 241 + cl * 8, cloud = sm(0.0, 0.7, cl) * 0.2;
        const g = clamp(vein * 0.44 + halo * 0.26 + lets * 0.26 + fine * 0.22 + fh * 0.1 + cloud);
        o[0] = mix(base, 112, g); o[1] = mix(base - 1, 114, g); o[2] = mix(base - 3, 119, g);
      });
      const TS = tS(z), xtal = tile('marble', TS, (S2) => { const C = cells(96, 96, 147, 1), f = [0, 0, 0]; return tileImg(96, 96, S2, (u, v, X, Y, o) => { near(C, u, v, 0, f); const t = C.V[f[2]], e = sm(0, 0.08, f[1] - f[0]); const m = 128 + (t - 0.5) * 16 - (1 - e) * 6 + (t > 0.985 ? 40 : 0); o[0] = o[1] = o[2] = m; }); });
      return { url: jpg(mac, 0.92), xtal: jpg(xtal, 0.92) };
    },
    apply(el) {
      const B = baked('marble', el, T.marble.bake);
      layers(el, [
        // the window, reflected in the polish
        ['linear-gradient(118deg, rgba(255,255,255,0) 6%, rgba(255,255,255,.34) 13%, rgba(255,255,255,.12) 21%, rgba(255,255,255,0) 27%, rgba(255,255,255,0) 31%, rgba(255,255,255,.16) 34%, rgba(255,255,255,0) 40%)', '100% 100%', '0 0', 'no-repeat', 'soft-light'],
        [lamp(0.0, 0.16)], [`url(${B.xtal})`, '96px 96px', '0 0', 'repeat', 'overlay'], [`url(${B.url})`, 'cover', 'center']],
      { backgroundColor: '#ecebe7', borderRadius: '6px', border: 'none', color: '#2b2b2e',
        boxShadow: 'inset 1px 1px 0 rgba(255,255,255,.95), inset 2px 2px 2px rgba(255,255,255,.6), inset -1px -1px 0 rgba(90,90,95,.35), inset -2px -3px 4px rgba(90,90,95,.2), 0 1px 1px rgba(0,0,0,.3), 0 4px 8px rgba(30,30,35,.22), 0 16px 32px rgba(30,30,35,.22)' });
    },
  };

  // ---- Shot Silk: silk dupioni woven with a teal warp and a violet weft. Each fold shows whichever thread faces
  // you, the slubs catch the light, and a slow sheen travels across as the light moves.
  let SILK = null;
  T.aurora = {
    bake(z) {
      const S = mS(z, 1, 6e5), W = Math.round(z.w * S), H = Math.round(z.h * S);
      const F = grid(z.w, z.h, 2, (x, y) => { const w = fbm(x * 0.0025, y * 0.0025, 3, 151) * 0.9, a = (x * 0.42 + y * 0.91) * 0.03 + w * 3, sw = Math.sin(a), ridge = 1 - Math.abs(Math.sin(a * 0.5 + 0.7)); return sw * 0.35 * (0.6 + 0.6 * fbm(x * 0.004, y * 0.004, 2, 156)) + Math.pow(ridge, 3) * 0.9 * sm(-0.3, 0.4, fbm(x * 0.003 + 3, y * 0.003, 3, 157)) + fbm(x * 0.006, y * 0.006, 3, 152) * 0.25; });
      const mac = paint(W, H, (x, y, o) => {
        const u = x / S, v = y / S, e = 1.5, nx = -(at(F, u + e, v) - at(F, u - e, v)) * 4, ny = -(at(F, u, v + e) - at(F, u, v - e)) * 4, l = 1 / Math.hypot(nx, ny, 1);
        const N0 = nx * l, N1 = ny * l, N2 = l, f = sm(0, 1, 0.5 + (N0 * 0.42 + N1 * 0.91) * 1.7), sh = spc(N0, N1, N2, 9), lit = clamp(dif(N0, N1, N2), 0.2, 1.6);
        const r = mix(26, 104, f), g = mix(88, 34, f), b = mix(100, 112, f), k = 0.4 * lit + sh * 0.75;
        o[0] = r * k + sh * 26; o[1] = g * k + sh * 24; o[2] = b * k + sh * 30;
      });
      const TS = tS(z), slub = tile('silk', TS, (S2) => tileImg(160, 160, S2, (u, v, X, Y, o) => {
        const P = 160 / 176, row = Math.floor(v / P), fy = v / P - row, th = nz(u * 0.05, row * 0.375, 8, 66, 153), sl = sm(0.25, 0.7, th);
        const yarn = 1 - Math.abs(fy * 2 - 1) * (0.5 - sl * 0.3), cross = 0.93 + 0.07 * Math.sin(u * Math.PI * 2 / P);
        const sl2 = sm(0.45, 0.8, th), lip = fy < 0.5 ? 1 : -0.6, m = 128 + (yarn * cross - 0.85) * 26 + sl2 * 40 * lip + (pn(u, v, 0.3, 0.3, 160, 160, 154)) * 10; o[0] = o[1] = o[2] = m;
      }));
      return { url: jpg(mac, 0.92), slub: jpg(slub, 0.92) };
    },
    apply(el, H) {
      const B = baked('aurora', el, T.aurora.bake);
      layers(el, [
        ['linear-gradient(115deg, rgba(60,210,200,0) 30%, rgba(90,225,210,.22) 40%, rgba(255,190,240,.26) 47%, rgba(200,120,255,.18) 54%, rgba(200,120,255,0) 64%)', '300% 300%', 'var(--sk-silk-x, 30%) 50%', 'no-repeat', 'screen'],
        [lamp(0.04, 0.32)], [`url(${B.slub})`, '160px 160px', '0 0', 'repeat', 'overlay'], [`url(${B.url})`, 'cover', 'center']],
      { backgroundColor: '#1d1636', borderRadius: '18px', border: 'none', color: '#efe8ff',
        boxShadow: 'inset 3px 4px 7px -2px rgba(150,255,240,.18), inset -4px -5px 10px -2px rgba(5,0,15,.7), ' + shadowOut() });
      // the travelling sheen: slow and wide, or slower and shorter with Reduce Motion
      if (SILK) { try { SILK.cancel(); } catch (e) {} SILK = null; }
      if (el.animate && window.CSS && CSS.registerProperty) {
        try { CSS.registerProperty({ name: '--sk-silk-x', syntax: '<percentage>', inherits: false, initialValue: '30%' }); } catch (e) {}
        const calm = H && H.still && H.still();
        try {
          SILK = el.animate([{ '--sk-silk-x': calm ? '35%' : '0%' }, { '--sk-silk-x': calm ? '65%' : '100%' }], { duration: calm ? 40000 : 16000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
          const a = SILK, chk = setInterval(() => { if (a !== SILK || !el.isConnected || String(el.style.backgroundPosition).indexOf('--sk-silk-x') < 0) { clearInterval(chk); try { a.cancel(); } catch (e) {} if (a === SILK) SILK = null; } }, 3000);
        } catch (e) {}
      }
    },
  };

  // ---- Gold Leaf: 23-carat loose leaf laid square by square over red bole, each square overlapping the last,
  // burnished with an agate: cracks show the bole, the overlaps a hair of double thickness, the light swims in the metal
  T.goldleaf = {
    bake(z) {
      const S = mS(z, 1.4, 7e5), W = Math.round(z.w * S), H = Math.round(z.h * S), Q = 62, ov = 3, r = rngOf(161);
      const rows = [], nr = Math.ceil(z.h / (Q - ov)) + 1;
      for (let j = 0; j < nr; j++) { const y0 = j * (Q - ov) - 6 + (r() - 0.5) * 3, off = -r() * 30, sq = []; for (let i = 0; i * (Q - ov) + off < z.w + Q; i++) sq.push({ x0: off + i * (Q - ov) + (r() - 0.5) * 2.5, tx: (r() - 0.5) * 0.2, ty: (r() - 0.5) * 0.2, s: r() * 999 | 0, cb: Math.cos(r() * 3.14), sb: 0 }); const q0 = sq[sq.length - 1]; q0.sb = Math.sqrt(1 - q0.cb * q0.cb); rows.push({ y0, sq }); }
      const WR = grid(z.w, z.h, 3, (x, y) => fbm(x * 0.012, y * 0.012, 3, 162)), CK = grid(z.w, z.h, 1, (x, y) => nz(x * 0.045, y * 0.045, 256, 256, 167) + nz(x * 0.11, y * 0.11, 256, 256, 168) * 0.3);
      const CR = grid(z.w, z.h, 1.25, (x, y) => nz(x * 0.06, y * 0.06, 256, 256, 163) + nz(x * 0.25, y * 0.25, 256, 256, 164) * 0.25), RG = grid(z.w, z.h, 1.5, (x, y) => nz(x * 0.4, y * 0.4, 256, 256, 169));
      const CM = grid(z.w, z.h, 6, (x, y) => sm(0.2, 0.5, fbm(x * 0.012, y * 0.012, 3, 165))), KM = grid(z.w, z.h, 6, (x, y) => sm(0, 0.4, fbm(x * 0.01, y * 0.01, 3, 170)));
      const BU = grid(z.w, z.h, 1.5, (x, y) => nz((x * 0.8 + y * 0.6) * 0.01, (y * 0.8 - x * 0.6) * 0.08, 256, 256, 166));
      // the leaf's normal, off the flat: a gentle undulation of the ground, and creases (long fine folds where the
      // leaf crumpled as it was laid, a dark side and a lit side), worked out once on the crease grid
      const gw = CK.gw, NX = Object.assign({}, CK, { a: new Float32Array(CK.a.length) }), NY = Object.assign({}, CK, { a: new Float32Array(CK.a.length) });
      for (let k = gw + 1; k < CK.a.length - gw - 1; k++) {
        const x = k % gw, y = (k / gw) | 0, ck = CK.a[k], cw = 0.035, cz = Math.abs(ck) < cw ? (1 - Math.abs(ck) / cw) * at(KM, x, y) : 0;
        let cx = 0, cy = 0; if (cz > 0) { const gx = CK.a[k + 1] - CK.a[k - 1], gy = CK.a[k + gw] - CK.a[k - gw], gl = Math.hypot(gx, gy) || 1, cs = ck > 0 ? 0.35 : -0.35; cx = cz * cs * gx / gl; cy = cz * cs * gy / gl; }
        NX.a[k] = -(at(WR, x + 1.5, y) - at(WR, x - 1.5, y)) * 0.6 + cx; NY.a[k] = -(at(WR, x, y + 1.5) - at(WR, x, y - 1.5)) * 0.6 + cy;
      }
      let ly = -1, j = 0, i = 0;   // paint runs row by row: the row is found once per scanline, the square walks right
      const mac = paint(W, H, (x, y, o) => {
        const u = x / S, v = y / S; if (y !== ly) { ly = y; j = 0; while (j < rows.length - 1 && rows[j + 1].y0 <= v) j++; i = 0; }
        const R = rows[j]; while (i < R.sq.length - 1 && R.sq[i + 1].x0 <= u) i++;
        const q = R.sq[i], rg = at(RG, u, v) * 0.6, lu = u - q.x0 + rg, lv = v - R.y0 + rg;
        const nx = q.tx * 0.5 + at(NX, u, v), ny = q.ty * 0.5 + at(NY, u, v);
        // the step where this square lies over its neighbour: a bright lip on the edges that face the light
        const lip = Math.max(sm(0.8, 0, lu), sm(0.8, 0, lv)) * (lu > -0.3 && lv > -0.3 ? 1 : 0), shad = lu < 0.3 || lv < 0.3 ? 0.7 : 1;
        // the room reflected in the metal: a window up and to the left, falling across the panel
        const rx = 2 * nx + (u / z.w - 0.3) * 0.55, ry = 2 * ny + (v / z.h - 0.25) * 0.55;
        const env = 0.22 + 1.1 * Math.exp(-(rx * rx + ry * ry) / 0.05) + 0.3 * Math.exp(-((rx - 0.38) ** 2 + (ry - 0.3) ** 2) / 0.12);
        const bur = 1 + at(BU, u, v) * 0.05;
        const I = (env * bur + lip * 0.5) * shad;
        const t = clamp(I / 1.15), hot = sm(1.0, 1.5, I);
        let cr = mix(96, 248, t), cg = mix(64, 196, t), cb = mix(22, 92, t * t);
        cr = mix(cr, 255, hot); cg = mix(cg, 242, hot); cb = mix(cb, 200, hot);
        // cracks and skips in the leaf: the red bole beneath
        const k2 = (1 - sm(0.006, 0.022, Math.abs(at(CR, u, v)))) * at(CM, u, v) * sm(9, 1, Math.min(lu, lv) + at(RG, u * 0.3, v * 0.3) * 4);
        if (k2 > 0) { cr = mix(cr, 120, k2); cg = mix(cg, 42, k2); cb = mix(cb, 26, k2); }
        o[0] = cr; o[1] = cg; o[2] = cb;
      });
      return { url: jpg(mac, 0.92) };
    },
    apply(el) {
      const B = baked('goldleaf', el, T.goldleaf.bake);
      layers(el, [[lamp(0.06, 0.3)], [`url(${B.url})`, 'cover', 'center']],
        { backgroundColor: '#b08a3a', borderRadius: '6px', border: 'none', color: '#3a2508',
          boxShadow: 'inset 1px 1px 0 rgba(255,246,200,.8), inset 3px 3px 4px rgba(255,236,170,.25), inset -2px -2px 3px rgba(60,30,0,.5), inset 0 0 0 1px rgba(90,50,10,.35), ' + shadowOut() });
    },
  };

  // ---- Night Sky: the sky on a moonless night away from town: thousands of stars by magnitude and colour,
  // the Milky Way's star clouds split by dust, airglow low down
  T.stars = {
    bake(z) {
      const S = Math.min(z.dpr, 2, Math.sqrt(1.1e6 / (z.w * z.h))), W = Math.round(z.w * S), H = Math.round(z.h * S), r = rngOf(171);
      const ang = -0.62, ca = Math.cos(ang), sa = Math.sin(ang), bw = Math.max(z.w, z.h) * 0.16;
      const band = (u, v) => { const d = ((u - z.w * 0.5) * sa - (v - z.h * 0.5) * ca + z.w * 0.08) / bw; return Math.exp(-d * d * 0.9); };
      const lo = paint(Math.round(z.w / 3), Math.round(z.h / 3), (x, y, o) => {
        const u = x * 3, v = y * 3, b = band(u, v), cl = sm(-0.25, 0.5, fbm(u * 0.012, v * 0.012, 5, 172)), dust = sm(0.05, 0.4, fbm(u * 0.01 + 3, v * 0.01, 5, 173)) * sm(0.2, 0.9, b);
        const glow = b * (0.3 + 0.7 * cl) * (1 - 0.9 * dust), hz = sm(z.h * 0.45, z.h, v), knot = Math.pow(sm(0.2, 0.7, fbm(u * 0.03, v * 0.03, 3, 174)), 2) * b;
        o[0] = 5 + 3 * hz + glow * 62 + knot * 20; o[1] = 8 + 7 * hz + glow * 58 + knot * 16; o[2] = 20 + 6 * hz + glow * 62 + knot * 12;
      });
      const c = cnv(W, H), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(lo, 0, 0, W, H);
      x.globalCompositeOperation = 'lighter';
      // unresolved stars: a fine dust of points, thickest in the band
      for (let k = 0, n = z.w * z.h * 0.06; k < n; k++) { const u = r() * z.w, v = r() * z.h; if (r() > 0.25 + band(u, v) * 0.75) continue; const a = 0.08 + r() * r() * 0.35; x.fillStyle = `rgba(220,226,255,${a})`; x.fillRect(u * S, v * S, 1, 1); }
      // stars: many faint, few bright; hot blue-white to cool orange
      const temps = [[170, 196, 255], [204, 218, 255], [248, 247, 255], [255, 244, 222], [255, 224, 178], [255, 196, 140]];
      for (let k = 0, n = z.w * z.h * 0.0062; k < n; k++) {
        const u = r() * z.w, v = r() * z.h; if (r() > 0.45 + band(u, v) * 0.55) continue;
        const m = Math.pow(r(), 5.5), t = temps[Math.min(5, Math.floor(Math.pow(r(), 1.1) * 6))], rad = (0.45 + m * 2.4) * S, a = 0.35 + 0.65 * Math.min(1, m * 3 + r() * 0.3);
        const g = x.createRadialGradient(u * S, v * S, 0, u * S, v * S, rad * (m > 0.35 ? 4.5 : 2));
        g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.12, `rgba(${t[0]},${t[1]},${t[2]},${a * 0.9})`); g.addColorStop(m > 0.35 ? 0.3 : 0.5, `rgba(${t[0]},${t[1]},${t[2]},${a * (m > 0.35 ? 0.16 : 0.25)})`); g.addColorStop(1, `rgba(${t[0]},${t[1]},${t[2]},0)`);
        x.fillStyle = g; x.beginPath(); x.arc(u * S, v * S, rad * (m > 0.35 ? 4.5 : 2), 0, 7); x.fill();
      }
      x.globalCompositeOperation = 'source-over';
      return { url: jpg(c, 0.93) };
    },
    apply(el) {
      const B = baked('stars', el, T.stars.bake);
      layers(el, [['radial-gradient(120% 90% at 50% 120%, rgba(40,70,80,.22), rgba(40,70,80,0) 60%)'], [`url(${B.url})`, 'cover', 'center']],
        { backgroundColor: '#070a1a', borderRadius: '22px', border: 'none', color: '#e6ebff', boxShadow: 'inset 0 0 0 1px rgba(160,180,255,.08), inset 0 0 30px rgba(0,0,0,.5), ' + shadowOut(0.9) });
    },
  };

  /* ---------- previews: the same tray, styled the same way, on a small patch ---------- */
  const kebab = (k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  function pvHTML(id) {
    if (PV[id]) return PV[id];
    tables(); const t0 = performance.now(), el = { _pv: true, _dpr: 1.5, offsetWidth: 150, offsetHeight: 112, style: {} };
    try { T[id].apply(el, null); } catch (e) { console.error(e); return ''; }
    const st = Object.entries(el.style).map(([k, v]) => `${kebab(k)}:${String(v).replace(/"/g, "'")}`).join(';');
    PV[id] = `<svg viewBox="0 0 150 112" preserveAspectRatio="xMidYMid slice"><foreignObject x="0" y="0" width="150" height="112"><div xmlns="http://www.w3.org/1999/xhtml" style="width:150px;height:112px;box-sizing:border-box;${st};box-shadow:none"></div></foreignObject></svg>`;
    PV[id + ':ms'] = Math.round(performance.now() - t0);
    return PV[id];
  }

  const items = {};
  for (const id of Object.keys(T)) {
    const m = T[id];
    items[id] = { tray: { light: !!m.light, apply: (el, H) => m.apply(el, H), under: m.under, gone: SLOT[id] ? (g, t, H) => SLOT[id](g, H, t) : undefined }, preview: () => pvHTML(id) };
  }
  return { k: 'tray', ms: MS, pvms: PV, build() { tables(); }, items };
})());
