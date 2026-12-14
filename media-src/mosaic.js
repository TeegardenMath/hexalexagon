// Mosaic: one thick, domed hex of Venetian smalti per tile, pressed into a gritty lime mortar bed; gold-leaf letters
// under a clear glass cap, engraved counts, brass came walls, a clear glass rod for the trail.
// Ported from mockups/media/mosaic.html (approved after four rounds). The optics are the preview's, unchanged:
// a per-pixel subsurface-scattering model of the glass, lit by one window up and to the left on screen.
// What the port changes:
// - the preview baked the letter into each tile image. Here `finish` renders the blank smalti (cached per fill,
//   variant and lifted state) and `font` renders the gold leaf as its own image (cached per letter, variant and
//   contour), with the cap's Fresnel reflection of the window kept over the leaf so it still reads as under glass.
// - the mortar is one seamless (periodic) texture shared by the tray CSS, the board bed (tray.under) and, when the
//   tray is someone else's, a mortar socket drawn per tile; the mosaic border is a CSS border-image, so it fits any size.
// - the glass rod magnifies only the tiles it lies on (and the bed), by <use> of those tiles' groups, not every layer.
// - walls are cached by shape (translation-invariant), so the same bend anywhere on the board is one image.
// - speed: images are uncompressed BMP blob: URLs (no PNG encode); the bed's shading round a bedded tile is baked into
//   its tile image; the scattering grid is one sample per board unit (it holds only blurred light: <= 11/255 different);
//   the came's shadow is worked out across the strip instead of ray-marched. Idle time pre-renders what comes next.
defMedium((() => {
  const ID = 'mosaic', P = 'm-mosaic-';
  const NSV = 'http://www.w3.org/2000/svg';
  const MOS = ['#efe9dc', '#d6a93a', '#c4633a', '#9e1f24', '#5d2b6b', '#26418f', '#2a9d9a', '#2e7d4f', '#1f1d22'];
  const NERO = '#2a2622', GROUT = [146, 136, 121];

  // ---------- small helpers ----------
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NSV, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  const hashS = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const h2r = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const r2h = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const P2 = (q, dx = 0, dy = 0) => 'M' + q.map((p) => (p[0] + dx).toFixed(2) + ' ' + (p[1] + dy).toFixed(2)).join('L') + 'Z';
  const f2 = (v) => (+v).toFixed(2);
  let normCtx = null;
  const NORM = new Map();
  const norm = (c) => {                                  // any CSS colour -> '#rrggbb'
    if (NORM.has(c)) return NORM.get(c);
    let o = String(c || '#888888').trim();
    if (/^#[0-9a-f]{6}$/i.test(o)) o = o.toLowerCase();
    else if (/^#[0-9a-f]{3}$/i.test(o)) o = '#' + [...o.slice(1)].map((h) => h + h).join('').toLowerCase();
    else { if (!normCtx) normCtx = document.createElement('canvas').getContext('2d'); normCtx.fillStyle = '#888888'; normCtx.fillStyle = o; o = normCtx.fillStyle; if (!/^#[0-9a-f]{6}$/i.test(o)) { const m = o.match(/[\d.]+/g) || [136, 136, 136]; o = r2h(m.slice(0, 3).map(Number)); } }
    NORM.set(c, o); return o;
  };
  const lumHex = (hex) => h2r(hex).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  // images become uncompressed 32-bit BMP blob: URLs. No PNG encode (that cost ~10 ms an image); short hrefs on every redraw
  const KEEP = [];
  function bmpURL(id) {
    const w = id.width, h = id.height, src = id.data, hdr = 138, size = hdr + w * h * 4, buf = new ArrayBuffer(size), dv = new DataView(buf), u8 = new Uint8Array(buf);
    u8[0] = 0x42; u8[1] = 0x4D; dv.setUint32(2, size, true); dv.setUint32(10, hdr, true);
    dv.setUint32(14, 124, true); dv.setInt32(18, w, true); dv.setInt32(22, -h, true); dv.setUint16(26, 1, true); dv.setUint16(28, 32, true); dv.setUint32(30, 3, true); dv.setUint32(34, w * h * 4, true);
    dv.setInt32(38, 2835, true); dv.setInt32(42, 2835, true); dv.setUint32(54, 0x00FF0000, true); dv.setUint32(58, 0x0000FF00, true); dv.setUint32(62, 0x000000FF, true); dv.setUint32(66, 0xFF000000, true); dv.setUint32(70, 0x73524742, true);
    for (let i = 0, n = w * h * 4; i < n; i += 4) { const d = hdr + i; u8[d] = src[i + 2]; u8[d + 1] = src[i + 1]; u8[d + 2] = src[i]; u8[d + 3] = src[i + 3]; }
    let u; try { u = URL.createObjectURL(new Blob([buf], { type: 'image/bmp' })); } catch (e) { const c = canvas(w, h); c.getContext('2d').putImageData(id, 0, 0); u = c.toDataURL(); }
    queue('d' + u, () => { try { const im = new Image(); im.src = u; if (im.decode) im.decode().catch(() => {}); KEEP.push(im); } catch (e) {} });   // decoded ahead, in idle time, so a first show never flashes
    return u;
  }
  const toURL = (cv) => bmpURL(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height));
  // ---------- noise ----------
  function noise2(seed) {                      // value noise, seeded (as in the preview)
    const r = rng(seed), Pm = new Uint8Array(512), V = new Float32Array(256), p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) Pm[i] = p[i & 255]; for (let i = 0; i < 256; i++) V[i] = r();
    return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const h = (i, j) => V[Pm[(Pm[i & 255] + j) & 255]]; const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  }
  const fbm = (n, x, y, o) => { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n(x * f, y * f); t += a; a *= 0.5; f *= 2.03; } return s / t; };
  function noiseP(seed) {                      // the same value noise, periodic: lattice coordinates wrap at `per`
    const r = rng(seed), Pm = new Uint8Array(512), V = new Float32Array(256), p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) Pm[i] = p[i & 255]; for (let i = 0; i < 256; i++) V[i] = r();
    return (x, y, per) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const h = (i, j) => { i = ((i % per) + per) % per; j = ((j % per) + per) % per; return V[Pm[(Pm[i & 255] + (j & 255)) & 255]]; };
      const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  }
  const fbmP = (n, x, y, o, per) => { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n(x * f, y * f, per * f); t += a; a *= 0.5; f *= 2; } return s / t; };

  // =====================================================================================================
  //  THE GLASS (the preview's optical model, unchanged)
  // =====================================================================================================
  const LIGHT = (() => { const v = [-0.45, -0.64, 0.62], l = Math.hypot(...v); return v.map((a) => a / l); })();
  const LD = 1.0, AMB = 0.36;
  const K = 3;
  const GEO = { RI: 42.3, RC: 11, TS: 7, RE: 9, DM: 11, TB: 5, HM: 14, MEN: 1.4, LIFT: 16, N: 1.52 };
  const ETA = 1 / GEO.N;
  const toLin = (v) => Math.pow(v / 255, 2.2), toS = (v) => 255 * Math.pow(Math.max(0, v), 1 / 2.2);
  const tone = (x) => (x < 0.8 ? x : 0.8 + 0.2 * (1 - Math.exp(-(x - 0.8) / 0.2)));
  let TSL = null;                               // toS(tone(x)) as a table over sqrt(x): the per-pixel pow() was a third of a tile's cost
  const tsInit = () => { TSL = new Float32Array(4098); for (let i = 0; i <= 4097; i++) { const u = i / 4096; TSL[i] = toS(tone(4 * u * u)); } };
  const ts = (x) => { if (!(x > 0)) return 0; if (x >= 4) return TSL[4096]; const f = Math.sqrt(x * 0.25) * 4096, i = f | 0; return TSL[i] + (TSL[i + 1] - TSL[i]) * (f - i); };
  function sdHexP(x, y, r) {
    let px = Math.abs(y), py = Math.abs(x);
    const dt = -0.866025404 * px + 0.5 * py;
    if (dt < 0) { px += 2 * dt * 0.866025404; py -= 2 * dt * 0.5; }
    const lim = 0.577350269 * r, cx = px < -lim ? -lim : px > lim ? lim : px, qx = px - cx, qy = py - r;
    return Math.hypot(qx, qy) * (qy < 0 ? -1 : 1);
  }
  const sdR = (x, y) => sdHexP(x, y, GEO.RI - GEO.RC) - GEO.RC;
  const gradSd = (x, y) => { const e = 0.05, gx = sdR(x + e, y) - sdR(x - e, y), gy = sdR(x, y + e) - sdR(x, y - e), l = Math.hypot(gx, gy) || 1; return [gx / l, gy / l]; };
  const WU = (() => { const l = Math.hypot(LIGHT[1], LIGHT[0]); return [LIGHT[1] / l, -LIGHT[0] / l, 0]; })();
  const WV = [WU[1] * LIGHT[2] - WU[2] * LIGHT[1], WU[2] * LIGHT[0] - WU[0] * LIGHT[2], WU[0] * LIGHT[1] - WU[1] * LIGHT[0]];
  function env(rx, ry, rz, sc = 1) {
    let e = 0.07 + 0.30 * Math.pow(Math.max(0, rz), 1.6) + 0.05 * Math.max(0, -(rx * LIGHT[0] + ry * LIGHT[1]));
    const a = rx * LIGHT[0] + ry * LIGHT[1] + rz * LIGHT[2];
    if (a > 0.7) {
      const u = rx * WU[0] + ry * WU[1] + rz * WU[2], v = rx * WV[0] + ry * WV[1] + rz * WV[2];
      const w = (1 - sstep(0.2 * sc, 0.25 * sc, Math.abs(u))) * (1 - sstep(0.26 * sc, 0.32 * sc, Math.abs(v)));
      const mull = (1 - 0.7 * Math.exp(-((u / 0.009) ** 2))) * (1 - 0.7 * Math.exp(-(((v + 0.04) / 0.009) ** 2)));
      e += 11 * w * mull + 0.5 * Math.exp(-(1 - a) / 0.03);
    }
    return e;
  }
  // ---------- five variants of the glass: each pressed in to its own depth and tilt ----------
  const HK = 4, HSPAN = 50, HN = 2 * HSPAN * HK + 1;
  const VARS = [];
  const NV = 5;
  function variant(v) {
    if (VARS[v]) return VARS[v];
    const r = rng(9137 + v * 7919), nz = noise2(311 + v), nz2 = noise2(977 + v);
    const V = { v, tx: [-0.06, 0.05, 0.02, -0.03, 0.065][v % 5] + (r() - 0.5) * 0.02, ty: [0.035, -0.055, 0.06, -0.02, 0.01][v % 5] + (r() - 0.5) * 0.02,
      dz: [-0.9, 0.5, 1.2, -0.2, 0.2][v % 5], nz, nz2, pits: [], bubbles: [], geo: {} };
    for (let i = 0; i < 7; i++) { const a = r() * 6.283, d = 6 + r() * 30; V.pits.push([Math.cos(a) * d, Math.sin(a) * d, 0.5 + r() * r() * 1.3]); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = r() * 33; V.bubbles.push([Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 14, 0.35 + r() * r() * 1.5]); }
    const Hh = new Float32Array(HN * HN);
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) {
      const x = i / HK - HSPAN, y = j / HK - HSPAN, sd = sdR(x, y);
      if (sd > 0) { Hh[j * HN + i] = GEO.TS - sd * 4; continue; }
      const e = -sd, xq = Math.min(1, e / GEO.RE), q = 1 - (1 - xq) ** 3, r2 = (x * x + y * y) / (47.3 * 47.3);
      let h = GEO.TS + V.dz + GEO.RE * q + GEO.DM * Math.max(0, 1 - r2) * q;
      h += V.tx * x + V.ty * y;
      h += 0.3 * (fbm(nz, x / 10 + 7, y / 10, 2) - 0.5) * q;
      for (const p of V.pits) { const d2 = ((x - p[0]) ** 2 + (y - p[1]) ** 2) / (p[2] * p[2]); if (d2 < 1) h -= p[2] * 0.45 * (1 - d2) ** 1.5; }
      Hh[j * HN + i] = h;
    }
    const NX = new Float32Array(HN * HN), NY = new Float32Array(HN * HN), NZ = new Float32Array(HN * HN);
    for (let j = 1; j < HN - 1; j++) for (let i = 1; i < HN - 1; i++) {
      const k = j * HN + i, gx = (Hh[k + 1] - Hh[k - 1]) * HK / 2, gy = (Hh[k + HN] - Hh[k - HN]) * HK / 2, l = Math.hypot(gx, gy, 1);
      NX[k] = -gx / l; NY[k] = -gy / l; NZ[k] = 1 / l;
    }
    V.H = Hh; V.NX = NX; V.NY = NY; V.NZ = NZ;
    VARS[v] = V; return V;
  }
  function samp(G, n, k, span, x, y) {
    let fx = (x + span) * k, fy = (y + span) * k; if (fx < 0) fx = 0; if (fy < 0) fy = 0; if (fx > n - 1.001) fx = n - 1.001; if (fy > n - 1.001) fy = n - 1.001;
    const i = fx | 0, j = fy | 0, ax = fx - i, ay = fy - j, o = j * n + i;
    return (G[o] * (1 - ax) + G[o + 1] * ax) * (1 - ay) + (G[o + n] * (1 - ax) + G[o + n + 1] * ax) * ay;
  }
  const hS = (V, x, y) => samp(V.H, HN, HK, HSPAN, x, y);
  function nS(V, x, y) { const a = samp(V.NX, HN, HK, HSPAN, x, y), b = samp(V.NY, HN, HK, HSPAN, x, y), c = samp(V.NZ, HN, HK, HSPAN, x, y), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; }
  const menTop = (V, x, y) => GEO.HM + GEO.MEN + 2.2 * (fbm(V.nz2, x / 4 + 3, y / 4 + 1, 2) - 0.5) + 1.1 * (fbm(V.nz, x / 1.3 + 17, y / 1.3, 1) - 0.5);
  function menInset(V, x, y) {
    const r2 = (x * x + y * y) / (47.3 * 47.3), q = clamp01((menTop(V, x, y) - GEO.TS - V.dz - V.tx * x - V.ty * y) / (GEO.RE + GEO.DM * Math.max(0, 1 - r2)));
    return GEO.RE * (1 - Math.cbrt(1 - q));
  }
  // ---------- subsurface scattering ----------
  const OPAL = { '#d9442e': 0.45, '#e87a26': 0.62, '#efb12c': 0.8, '#a9b043': 0.74, '#7db474': 0.7, '#2c9a88': 0.55, '#2f7dbf': 0.5, '#4a5ab7': 0.4, '#6e45a3': 0.36, '#2a2622': 0.85 };
  const OPALK = Object.keys(OPAL).map((h) => [h2r(h), OPAL[h]]);
  const TRAVEL = (() => { const l = Math.hypot(LIGHT[0], LIGHT[1]); return [-LIGHT[0] / l, -LIGHT[1] / l]; })();
  const OPT = {};
  function optics(hex) {
    if (OPT[hex]) return OPT[hex];
    const rgb = h2r(hex), lin = rgb.map(toLin);
    let op = OPAL[hex];
    if (op == null) {                         // another palette: take the opalescence of the nearest real smalti colour
      let best = 1e9; for (const [c, o] of OPALK) { const d = (c[0] - rgb[0]) ** 2 + (c[1] - rgb[1]) ** 2 + (c[2] - rgb[2]) ** 2; if (d < best) { best = d; op = o; } }
    }
    const sa = lin.map((v) => -Math.log(Math.min(0.98, Math.max(0.015, v))));
    const ell = sa.map((a) => Math.min(11, Math.max(0.9, 5.6 * (1.15 - op) / Math.sqrt(a + 0.08))));
    const alb = lin.map((v) => v * 1.02 / (LD + AMB));
    return (OPT[hex] = { lin, op, sa, ell, alb });
  }
  const SK = 1, SSPAN = 50, SN = 2 * SSPAN * SK + 1;
  let SLAB = null;
  function entry(V, lift) {
    const key = 'e' + (lift ? 'L' : 'S'); if (V.geo[key]) return V.geo[key];
    const n = SN * SN, A = new Float32Array(n), D0 = new Float32Array(n), D1 = new Float32Array(n), slab = SLAB || new Float32Array(n), w = 0.2, flat = (LIGHT[2] + w) / (1 + w);
    const splat = (G, x, y, e) => { const fx = (x + SSPAN) * SK, fy = (y + SSPAN) * SK, i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= SN - 1 || j >= SN - 1) return;
      const ax = fx - i, ay = fy - j, o = j * SN + i; G[o] += e * (1 - ax) * (1 - ay); G[o + 1] += e * ax * (1 - ay); G[o + SN] += e * (1 - ax) * ay; G[o + SN + 1] += e * ax * ay; };
    for (let j = 0; j < SN; j++) for (let i = 0; i < SN; i++) {
      const x = i / SK - SSPAN, y = j / SK - SSPAN, sd = sdR(x, y), k = j * SN + i; if (sd >= 0) continue;
      slab[k] = 1;
      const h = hS(V, x, y), vis = lift ? 1 : clamp01((h - menTop(V, x, y)) / 0.4 + 0.5);
      if (vis > 0) {
        const [nx, ny, nz] = nS(V, x, y), ci = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
        const T = 1 - (0.04 + 0.96 * (1 - Math.max(0, ci)) ** 5), d = vis * LD * T / 0.96 * Math.max(0, (ci + w) / (1 + w)) / flat;
        A[k] = vis * AMB * (0.6 + 0.4 * nz); D0[k] = d;
        if (d > 0) {
          const c1 = Math.max(0, ci), kk = 1 - ETA * ETA * (1 - c1 * c1), m = ETA * c1 - Math.sqrt(kk);
          const tx = -ETA * LIGHT[0] + m * nx, ty = -ETA * LIGHT[1] + m * ny, tz = -ETA * LIGHT[2] + m * nz;
          let s = Math.max(0, h - 1) / -tz, px = x + tx * s, py = y + ty * s;
          const sp = sdR(px, py); if (sp > -0.5) { const [gx, gy] = gradSd(px, py); px -= gx * (sp + 0.5); py -= gy * (sp + 0.5); }
          splat(D1, px, py, (sp > -0.5 ? 0.7 : 0.85) * d);
        }
      }
      if (lift && sd > -3) { const [gx, gy] = gradSd(x, y); D0[k] += LD * 0.8 * Math.max(0, gx * LIGHT[0] + gy * LIGHT[1]) / Math.hypot(LIGHT[0], LIGHT[1]) * sstep(-3, 0, sd); }
    }
    SLAB = slab;
    return (V.geo[key] = { A, D0, D1, slab });
  }
  function boxBlur3(A, r) {                    // three box passes ~ a Gaussian of sigma ~ r cells
    const n = SN, T = new Float32Array(n * n), out = Float32Array.from(A); r = Math.max(1, Math.round(r)); const inv = 1 / (2 * r + 1), m = n - 1;
    for (let pass = 0; pass < 3; pass++) {
      for (let j = 0; j < n; j++) { const o = j * n; let s = 0; for (let i = -r; i <= r; i++) s += out[o + (i < 0 ? 0 : i > m ? m : i)];
        for (let i = 0; i < n; i++) { T[o + i] = s * inv; const a = i + r + 1, b = i - r; s += out[o + (a > m ? m : a)] - out[o + (b < 0 ? 0 : b)]; } }
      for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += T[(j < 0 ? 0 : j > m ? m : j) * n + i];
        for (let j = 0; j < n; j++) { out[j * n + i] = s * inv; const a = j + r + 1, b = j - r; s += T[(a > m ? m : a) * n + i] - T[(b < 0 ? 0 : b) * n + i]; } }
    }
    return out;
  }
  const SLABB = {};                            // the slab mask blurred, per radius: the same for every variant and colour
  const slabBlur = (q) => SLABB[q] || (SLABB[q] = boxBlur3(SLAB, q));
  const SSSC = new Map();
  function sss(V, hex, lift) {
    const key = V.v + '|' + hex + '|' + (lift ? 1 : 0); if (SSSC.has(key)) return SSSC.get(key);
    const { A, D0, D1 } = entry(V, lift), o = optics(hex), near = [], far = [], shift = [], E = new Float32Array(A.length), E1 = new Float32Array(A.length);
    for (let i = 0; i < E.length; i++) { E[i] = A[i] + 0.45 * o.op * D0[i]; E1[i] = (1 - 0.45 * o.op) * D1[i]; }
    const memo = {};
    const blurN = (r, src = E, tag = '') => { const q = Math.max(1, Math.round(r)); if (memo[tag + q]) return memo[tag + q];
      const a = boxBlur3(src, q), b = slabBlur(q);
      for (let i = 0; i < a.length; i++) a[i] = a[i] / (0.45 + 0.55 * b[i] + 1e-4);
      return (memo[tag + q] = a); };
    for (let c = 0; c < 3; c++) { const l = o.ell[c] * SK, a = Float32Array.from(blurN(0.45 * l)), b = blurN(1.4 * l), d = blurN(0.8 * l + 6, E1, 'd');
      for (let i = 0; i < a.length; i++) a[i] += d[i];
      near.push(a); far.push(b); shift.push(1.1 * o.ell[c]); }
    const out = { near, far, shift };
    SSSC.set(key, out); return out;
  }
  const sampS = (A, x, y) => samp(A, SN, SK, SSPAN, x, y);
  // ---------- the view, per pixel ----------
  const GSPAN = 48, GW = 2 * GSPAN * K, CAP = 2.6;
  function viewBuf(V, lift) {
    const key = 'v' + (lift ? 'L' : 'S'); if (V.geo[key]) return V.geo[key];
    const n = GW * GW, B = { a: new Float32Array(n), lx: new Float32Array(n), ly: new Float32Array(n), nz: new Float32Array(n), neb: new Float32Array(n),
      F: new Float32Array(n), env: new Float32Array(n), nx: new Float32Array(n), ny: new Float32Array(n), bm: new Float32Array(n), ba: new Float32Array(n), hz: new Float32Array(n), thin: new Float32Array(n), away: new Float32Array(n), cr: new Float32Array(n), idx: [] };
    for (let j = 0; j < GW; j++) for (let i = 0; i < GW; i++) {
      const x = (i + 0.5) / K - GSPAN, y = (j + 0.5) / K - GSPAN, sd = sdR(x, y); if (sd > 0.6) continue;
      const h = hS(V, x, y), mt = lift ? 0 : menTop(V, x, y);
      const a = lift ? clamp01(-sd * K + 0.5) : clamp01((h - mt) / 0.3 + 0.5) * clamp01(-sd * K + 0.5);
      if (a <= 0) continue;
      const k = j * GW + i, [nx, ny, nz] = nS(V, x, y);
      const kk = 1 - ETA * ETA * (1 - nz * nz), m = ETA * nz - Math.sqrt(kk), tx = m * nx, ty = m * ny, tz = -ETA + m * nz;
      const s1 = CAP / -tz;
      B.a[k] = a; B.lx[k] = x + tx * s1; B.ly[k] = y + ty * s1; B.nz[k] = nz; B.nx[k] = nx; B.ny[k] = ny;
      B.neb[k] = 0.78 + 0.44 * fbm(V.nz2, x / 7 + 11, y / 5 + 5, 3);
      B.F[k] = 0.04 + 0.96 * (1 - nz) ** 5;
      const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, ra = rx * LIGHT[0] + ry * LIGHT[1] + rz * LIGHT[2];
      B.env[k] = env(rx, ry, rz, 0.55) + 0.55 * Math.exp(-(1 - ra) / 0.16) + 0.3 * Math.max(0, rz) ** 2;
      B.thin[k] = lift ? clamp01(1 - (h - GEO.TS - V.dz) / 9) : clamp01(1 - (h - mt) / 6);
      B.away[k] = clamp01(-(nx * LIGHT[0] + ny * LIGHT[1]) / Math.hypot(LIGHT[0], LIGHT[1]) / Math.max(0.15, Math.hypot(nx, ny)) * 0.5 + 0.5);
      let bm = 1, ba = 0;
      for (const b of V.bubbles) {
        if (b[2] > 3.5) continue;
        const s = b[2] / -tz, qx = x + tx * s - b[0], qy = y + ty * s - b[1], dd = Math.hypot(qx, qy) / b[3];
        if (dd < 1) { bm *= dd > 0.7 ? 0.6 : 1.1; const hx = qx / b[3] + 0.32, hy = qy / b[3] + 0.36; ba += 0.6 * Math.exp(-(hx * hx + hy * hy) / 0.025); }
      }
      let hz = 0, cr = 0;
      if (!lift) {
        const above = h - mt, nn = fbm(V.nz, x / 2.5 + 40, y / 2.5, 2);
        hz = (1 - sstep(0, 0.25 + 1.6 * nn * nn, above)) * 0.55;
        const gr = fbm(V.nz2, x * 1.3 + 9, y * 1.3, 1); if (above < 1.6 && gr > 0.7) { hz = 1; cr = gr; }
      }
      B.hz[k] = hz; B.cr[k] = cr; B.bm[k] = bm; B.ba[k] = ba;
      B.idx.push(k);
    }
    B.idx = Int32Array.from(B.idx);
    return (V.geo[key] = B);
  }
  // ---------- the gold leaf ----------
  let GOLDGRID = null;
  function goldGrid() {
    if (GOLDGRID) return GOLDGRID;
    const n = GW, gx = new Float32Array(n * n), gy = new Float32Array(n * n), nz = noise2(4242);
    const f = (x, y) => fbm(nz, x / 15, y / 15, 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) / K - GSPAN, y = (j + 0.5) / K - GSPAN, k = j * n + i;
      gx[k] = (f(x + 0.3, y) - f(x - 0.3, y)) * 6; gy[k] = (f(x, y + 0.3) - f(x, y - 0.3)) * 6;
    }
    return (GOLDGRID = { gx, gy });
  }
  const LFONT = '900 39px Cinzel';
  const LMASK = new Map();
  function letterMask(ch, cw) {
    const key = ch + '|' + cw; if (LMASK.has(key)) return LMASK.get(key);
    const cv = canvas(GW, GW), x = cv.getContext('2d');
    x.font = `900 ${39 * K}px Cinzel`; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const m = x.measureText(ch), cy = GW / 2 - 5 * K + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    x.lineJoin = 'round'; x.strokeStyle = '#f00'; x.lineWidth = 2 * cw * K; x.strokeText(ch, GW / 2, cy);
    x.fillStyle = '#0f0'; x.fillText(ch, GW / 2, cy);
    const D = x.getImageData(0, 0, GW, GW).data, o = new Float32Array(GW * GW), g = new Float32Array(GW * GW);
    for (let i = 0; i < GW * GW; i++) { o[i] = D[i * 4] / 255; g[i] = D[i * 4 + 1] / 255; }
    let i0 = GW, j0 = GW, i1 = -1, j1 = -1;
    for (let j = 0; j < GW; j++) for (let i = 0; i < GW; i++) { const q = j * GW + i; if (o[q] + g[q] > 0.004) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; } }
    const out = { o, g, bb: i1 < 0 ? null : [i0, j0, i1, j1] }; LMASK.set(key, out); return out;
  }
  const sampG = (A, x, y) => samp(A, GW, K, GSPAN - 0.5 / K, x, y);
  const CONTOUR = { '#efb12c': 2.3, '#a9b043': 2.3 };
  const GROUT_LIN = GROUT.map(toLin), GOLD_LIN = [0.80, 0.47, 0.08], GOLD_SPEC = [1.0, 0.60, 0.10];

  // ---------- one tile, blank: the bed round its foot, the scattering body under the cap, and the surface on top ----------
  // A bedded tile's image spans the whole cell and carries the bed's shading round it (meniscus, crevice, the colour the
  // glass bleeds into the grout) as an overlay, so one image does what the preview did with three. A lifted tile is the glass alone.
  const TILEC = new Map(), LETC = new Map(), UNDERC = new Map(), GONEC = [], WALLC = new Map();
  const TSPAN = 50, TW = 2 * TSPAN * K, TOFF = (TSPAN - GSPAN) * K;
  function ringGeo(V) {                         // per variant, fill-independent: where the bed shades, and where its glow samples the glass
    if (V.geo.ring) return V.geo.ring;
    const idx = [], f0 = [], gw = [], sx = [], sy = [], tot = LD + AMB;
    for (let j = 0; j < TW; j++) for (let i = 0; i < TW; i++) {
      const x = (i + 0.5) / K - TSPAN, y = (j + 0.5) / K - TSPAN, sd = sdR(x, y); if (sd > 8) continue;
      const ins = sd > -8 && sd < 8 ? menInset(V, x, y) : 4, dm = sd + ins; if (dm < -0.4) continue;
      const dmc = Math.max(0, dm), mh = GEO.MEN * Math.exp(-dmc / 1.3), sl = mh / 1.3, [gx, gy] = gradSd(x, y);
      const nl = Math.hypot(sl * gx, sl * gy, 1), menDir = Math.max(0, (sl * gx * LIGHT[0] + sl * gy * LIGHT[1] + LIGHT[2]) / nl) / LIGHT[2];
      const ao = 1 - 0.22 * Math.exp(-dmc / 1.4), crev = 0.5 + 0.5 * sstep(0, 0.7, dm), f = ((LD * menDir + AMB * ao) / tot) * crev, g = 0.3 * Math.exp(-dmc / 0.7), ir = dmc + 3;
      if (Math.abs(f - 1) < 0.002 && g < 0.002) continue;
      idx.push(j * TW + i); f0.push(f); gw.push(g); sx.push(x - gx * ir); sy.push(y - gy * ir);
    }
    return (V.geo.ring = { idx: Int32Array.from(idx), f0: Float32Array.from(f0), gw: Float32Array.from(gw), sx: Float32Array.from(sx), sy: Float32Array.from(sy) });
  }
  function tileImage(hex, v, lift) {
    const key = hex + '|' + v + '|' + (lift ? 1 : 0); if (TILEC.has(key)) return TILEC.get(key);
    const V = variant(v), B = viewBuf(V, lift), S = sss(V, hex, lift), o = optics(hex);
    const W = lift ? GW : TW, off = lift ? 0 : TOFF, D = new Uint8ClampedArray(W * W * 4), out = [0, 0, 0], FM = [0, 0, 0], FS = [0, 0, 0];
    if (!lift) {                                 // the bed's shading round the foot, as one overlay (multiply-like where it darkens, screen-like where it lifts)
      const RG = ringGeo(V), glowK = [0, 1, 2].map((c) => o.alb[c] / GROUT_LIN[c] * 0.5);
      for (let q = 0; q < RG.idx.length; q++) {
        const p = RG.idx[q] * 4, g = RG.gw[q];
        for (let c = 0; c < 3; c++) { const f = RG.f0[q] + (g > 0.002 ? glowK[c] * sampS(S.far[c], RG.sx[q], RG.sy[q]) * g : 0); FM[c] = f < 1 ? f : 1; FS[c] = f > 1 ? Math.min(1, (f - 1) * 0.9) : 0; }
        const am = 1 - Math.min(FM[0], FM[1], FM[2]), as = Math.max(FS[0], FS[1], FS[2]);
        if (am >= as) { if (am < 0.002) continue; for (let c = 0; c < 3; c++) D[p + c] = 255 * (1 - (1 - FM[c]) / am); D[p + 3] = 255 * am; }
        else { for (let c = 0; c < 3; c++) D[p + c] = 255 * FS[c] / as; D[p + 3] = 255 * as; }
      }
    }
    const t6x = TRAVEL[0] * -6, t6y = TRAVEL[1] * -6, trK = [0, 1, 2].map((c) => Math.exp(-o.sa[c] * (0.55 + 0.9 * o.op)));
    const idx = B.idx;
    for (let q = 0; q < idx.length; q++) {
      const k = idx[q], lx = B.lx[k], ly = B.ly[k], nz = B.nz[k], F = B.F[k], neb = B.neb[k];
      const grazing = (lift ? 0.35 : 1) * (1 / Math.max(0.3, nz) - 1), rim = B.thin[k] * B.thin[k] * B.away[k];
      for (let c = 0; c < 3; c++) {
        const sh = S.shift[c], R = 0.5 * sampS(S.near[c], lx, ly) + 0.5 * sampS(S.far[c], lx - TRAVEL[0] * sh, ly - TRAVEL[1] * sh);
        const tr = rim > 0.001 ? trK[c] * sampS(S.far[c], lx + t6x, ly + t6y) : 0;
        const body = o.alb[c] * R * Math.exp(-o.sa[c] * (0.9 * grazing + (neb - 1))) + 3.5 * rim * tr * o.lin[c];
        out[c] = (1 - F) * body * B.bm[k] + F * B.env[k] + B.ba[k];
      }
      const hz = B.hz[k]; if (hz > 0) { const sh = B.cr[k] ? 0.55 + 0.7 * clamp01((B.cr[k] - 0.7) * 8) * (0.4 + 0.6 * B.away[k] ** 0.3) : 1.05;
        for (let c = 0; c < 3; c++) out[c] = out[c] * (1 - hz) + GROUT_LIN[c] * 1.12 * sh * hz; }
      const p = (lift ? k : ((k / GW | 0) + off) * W + (k % GW) + off) * 4, a = B.a[k];
      const r0 = ts(out[0]), g0 = ts(out[1]), b0 = ts(out[2]);
      const ar = D[p + 3] / 255;
      if (ar > 0 && a < 0.999) { const ao = a + ar * (1 - a), w1 = a / ao, w2 = ar * (1 - a) / ao; D[p] = r0 * w1 + D[p] * w2; D[p + 1] = g0 * w1 + D[p + 1] * w2; D[p + 2] = b0 * w1 + D[p + 2] * w2; D[p + 3] = 255 * ao; }
      else { D[p] = r0; D[p + 1] = g0; D[p + 2] = b0; D[p + 3] = 255 * a; }
    }
    const url = bmpURL(new ImageData(D, W, W)); TILEC.set(key, url); return url;
  }
  // ---------- the gold leaf, its own layer: mirror gold with a nero edge, seen through the dome, with the cap's reflection over it ----------
  function letterImage(ch, v, cw) {
    const key = ch + '|' + v + '|' + cw; if (LETC.has(key)) return LETC.get(key);
    const V = variant(v), B = viewBuf(V, false), M = letterMask(ch, cw), G = goldGrid(), out = [0, 0, 0];
    let res = null;
    if (M.bb) {
      const m = 3 * K, i0 = Math.max(0, M.bb[0] - m), j0 = Math.max(0, M.bb[1] - m), i1 = Math.min(GW - 1, M.bb[2] + m), j1 = Math.min(GW - 1, M.bb[3] + m), w = i1 - i0 + 1, h = j1 - j0 + 1;
      const D = new Uint8ClampedArray(w * h * 4);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * GW + i; if (!B.a[k]) continue;
        const lx = B.lx[k], ly = B.ly[k], lo = sampG(M.o, lx, ly), lg = sampG(M.g, lx, ly), a = Math.min(1, lo + lg); if (a < 0.004) continue;
        let glint = 0;
        if (lg > 0.01) { const qx = sampG(G.gx, lx, ly) + B.nx[k] * 1.6, qy = sampG(G.gy, lx, ly) + B.ny[k] * 1.6, ql = Math.hypot(qx, qy, 1), qz = 1 / ql; glint = env(2 * qz * qx / ql, 2 * qz * qy / ql, 2 * qz * qz - 1); }
        const F = B.F[k];
        for (let c = 0; c < 3; c++) {
          const gold = GOLD_LIN[c] * 0.094 + GOLD_SPEC[c] * 2.1 * Math.min(2.2, glint), base = (lg * gold + lo * 0.012) / (lo + lg || 1);
          out[c] = (1 - F) * base * B.bm[k] + F * B.env[k] + B.ba[k];
        }
        const p = ((j - j0) * w + (i - i0)) * 4; D[p] = ts(out[0]); D[p + 1] = ts(out[1]); D[p + 2] = ts(out[2]); D[p + 3] = 255 * a;
      }
      res = { url: bmpURL(new ImageData(D, w, h)), x: i0 / K - GSPAN, y: j0 / K - GSPAN, w: w / K, h: h / K };
    }
    LETC.set(key, res); return res;
  }
  // ---------- the bed round a tile: meniscus, crevice, the colour the glass bleeds into the grout; or a lifted tile's shadow ----------
  const LSPAN = 96, LK = 0.5, LN = 2 * LSPAN * LK + 1;   // the shadow is soft: a sample every two board units is plenty
  function liftShadow(V) {
    if (V.geo.sh) return V.geo.sh;
    const N = LN, vis = new Float32Array(N * N), base = GEO.LIFT, st = 0.6;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / LK - LSPAN, y = j / LK - LSPAN, sd = sdR(x, y);
      if (sd > 64 || x * LIGHT[0] + y * LIGHT[1] > 44) { vis[j * N + i] = 1; continue; }
      let px = x, py = y, pz = GEO.HM, b = 0;
      for (let s = 0; s < 90 && pz < base + 28; s++) { px += LIGHT[0] * st; py += LIGHT[1] * st; pz += LIGHT[2] * st; if (pz > base && sdR(px, py) < 0 && pz < base + hS(V, px, py)) { b = 1; break; } }
      vis[j * N + i] = 1 - b;
    }
    const T = new Float32Array(N * N), r = 1;
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0, c = 0; for (let q = -r; q <= r; q++) { const ii = i + q; if (ii >= 0 && ii < N) { s += vis[j * N + ii]; c++; } } T[j * N + i] = s / c; }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0, c = 0; for (let q = -r; q <= r; q++) { const jj = j + q; if (jj >= 0 && jj < N) { s += T[jj * N + i]; c++; } } vis[j * N + i] = s / c; }
    }
    return (V.geo.sh = vis);
  }
  function liftUnder(v) {                      // the bed round a lifted tile's empty socket, and the shadow the tile throws (fill-independent)
    if (UNDERC.has(v)) return UNDERC.get(v);
    const V = variant(v), vis = liftShadow(V), tot = LD + AMB, USP = LSPAN, UKk = 1.25, UW = Math.round(2 * USP * UKk);
    const im = new ImageData(UW, UW), is = new ImageData(UW, UW), A = im.data, Sd = is.data;
    let anyS = false;
    for (let j = 0; j < UW; j++) for (let i = 0; i < UW; i++) {
      const x = (i + 0.5) / UKk - USP, y = (j + 0.5) / UKk - USP, p = (j * UW + i) * 4, sd = sdR(x, y);
      if (sd > 64 || (x * LIGHT[0] + y * LIGHT[1] > 50 && sd > 3)) continue;
      const ins = sd > -8 && sd < 8 ? menInset(V, x, y) : 4, dm = sd + ins;
      const dmc = Math.max(0, dm), mh = dm < 0 ? 0 : GEO.MEN * Math.exp(-dmc / 1.3), sl = mh / 1.3, [gx, gy] = dmc < 8 ? gradSd(x, y) : [0, 0];
      const nl = Math.hypot(sl * gx, sl * gy, 1), menDir = Math.max(0, (sl * gx * LIGHT[0] + sl * gy * LIGHT[1] + LIGHT[2]) / nl) / LIGHT[2];
      const ao = 1 - 0.5 * Math.exp(-Math.max(0, sd) / 11), v2 = samp(vis, LN, LK, LSPAN, x, y);
      const f = (LD * v2 * menDir + AMB * ao) / tot, am = 1 - Math.min(1, f), as = clamp01((f - 1) * 0.9);
      if (am > 0.002) { A[p] = A[p + 1] = A[p + 2] = 0; A[p + 3] = 255 * am; }   // stored so multiply by f == darken with alpha 1-f
      if (as > 0.002) { Sd[p] = Sd[p + 1] = Sd[p + 2] = 255; Sd[p + 3] = 255 * as; anyS = true; }
    }
    const out = { mul: bmpURL(im), scr: anyS ? bmpURL(is) : null, span: USP };
    UNDERC.set(v, out); return out;
  }
  // ---------- the empty pocket left in the bed when a tile is used up (or prised out) ----------
  function goneImage(v) {
    if (GONEC[v]) return GONEC[v];
    const V = variant(v), span = 50, k = 2, W = 2 * span * k, cv = canvas(W, W);
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, W), D = img.data, nz = noise2(66 + v), alb = GROUT.map(toLin).map((a) => a * 0.78);
    const ca = Math.cos(0.45), sa = Math.sin(0.45);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / k - span, y = (j + 0.5) / k - span, p = (j * W + i) * 4, sd = sdR(x, y); if (sd > 8) continue;
      const ins = menInset(V, x, y), dm = sd + ins;
      if (dm < 0) {
        const u = (x * ca + y * sa) / 2.6, f = u - Math.floor(u);
        const dr = Math.cos(Math.PI * f) * Math.PI / 2.6 * 0.6, nxx = -dr * ca, nyy = -dr * sa, nl = Math.hypot(nxx, nyy, 1);
        const shade = Math.max(0, (nxx * LIGHT[0] + nyy * LIGHT[1] + LIGHT[2]) / nl) / LIGHT[2];
        let px = x, py = y, pz = Math.pow(Math.abs(Math.sin(Math.PI * f)), 0.6) * 0.9 + 0.5 * fbm(nz, x / 2, y / 2, 2), b = 0;
        for (let s = 0; s < 60; s++) { px += LIGHT[0] * 0.5; py += LIGHT[1] * 0.5; pz += LIGHT[2] * 0.5; if (sdR(px, py) + 3 > 0) { b = pz < GEO.HM - 4 ? 1 : 0; break; } }
        const ao = 0.45 + 0.55 * sstep(0, 9, -dm);
        for (let c = 0; c < 3; c++) D[p + c] = toS(alb[c] * (LD * (1 - b) * shade * 0.9 + AMB * ao) / (LD + AMB) * (0.85 + 0.3 * fbm(nz, x / 5, y / 5, 2)) * 1.25);
        D[p + 3] = 255 * clamp01(-dm * 2 + 0.5);
      } else {
        const mh = GEO.MEN * Math.exp(-dm / 1.7), sl = mh / 1.7, [gx, gy] = gradSd(x, y), nl = Math.hypot(sl * gx, sl * gy, 1);
        const f = Math.max(0, (sl * gx * LIGHT[0] + sl * gy * LIGHT[1] + LIGHT[2]) / nl) / LIGHT[2];
        const g = (LD * f + AMB) / (LD + AMB);
        if (g < 1) { D[p] = D[p + 1] = D[p + 2] = 20; D[p + 3] = 255 * (1 - g); } else { D[p] = D[p + 1] = D[p + 2] = 255; D[p + 3] = 255 * Math.min(0.5, (g - 1) * 0.8); }
      }
    }
    return (GONEC[v] = bmpURL(img));
  }
  // ---------- walls: one brass came per run, half-round, set in the joint and lit by the same window ----------
  // Cached by shape (a run and its reverse are the same came), so the same bend anywhere on the board is one image.
  // The came's shadow on the bed is worked out across the strip (a half-cylinder) instead of ray-marched: same soft strip, a tenth of the cost.
  function wallImage(w) {
    let pts = []; for (let i = 0; i + 1 < w.length; i += 2) pts.push([w[i], w[i + 1]]);
    const a0 = pts[0], a1 = pts[pts.length - 1];
    if (a1[0] < a0[0] - 0.05 || (Math.abs(a1[0] - a0[0]) <= 0.05 && a1[1] < a0[1])) pts.reverse();
    const ox = pts[0][0], oy = pts[0][1];
    pts = pts.map((p) => [p[0] - ox, p[1] - oy]);
    const key = pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(';');
    let C = WALLC.get(key);
    if (!C) C = makeWall(pts, key);
    return { url: C.url, x: ox + C.x, y: oy + C.y, w: C.w, h: C.h };
  }
  function makeWall(pts0, key) {
    const pts = pts0.map((p) => p.slice());
    const ext = (a, b, e) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + (a[0] - b[0]) / l * e, a[1] + (a[1] - b[1]) / l * e]; };
    pts[0] = ext(pts[0], pts[1], 1.8); pts[pts.length - 1] = ext(pts[pts.length - 1], pts[pts.length - 2], 1.8);
    const hw = 3.0, top = 2.6, M = 10, k = K, ns = pts.length - 1;
    const x0 = Math.min(...pts.map((p) => p[0])) - M, y0 = Math.min(...pts.map((p) => p[1])) - M, x1 = Math.max(...pts.map((p) => p[0])) + M, y1 = Math.max(...pts.map((p) => p[1])) + M;
    const W = Math.ceil((x1 - x0) * k), Hh = Math.ceil((y1 - y0) * k), D = new Uint8ClampedArray(W * Hh * 4), nz = noise2(hashS(key));
    const SX = new Float32Array(ns), SY = new Float32Array(ns), UX = new Float32Array(ns), UY = new Float32Array(ns), SL = new Float32Array(ns), ACC = new Float32Array(ns);
    let acc = 0; for (let i = 0; i < ns; i++) { SX[i] = pts[i][0]; SY[i] = pts[i][1]; UX[i] = pts[i + 1][0] - pts[i][0]; UY[i] = pts[i + 1][1] - pts[i][1]; SL[i] = Math.hypot(UX[i], UY[i]) || 1; ACC[i] = acc; acc += SL[i]; }
    const brass = [0.78, 0.52, 0.16], tot = LD + AMB, Lh = Math.hypot(LIGHT[0], LIGHT[1]);
    const hc = (dd) => (dd < hw ? top * Math.sqrt(1 - (dd / hw) ** 2) * 0.55 + top * 0.45 : 0);
    const SAMPLES = [0, 0.3 * hw, 0.6 * hw, 0.85 * hw, 0.97 * hw];
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) / k, y = y0 + (j + 0.5) / k;
      let d = 1e9, cx = 0, cy = 0, s = 0;
      for (let q = 0; q < ns; q++) { const L2 = SL[q] * SL[q], t = clamp01(((x - SX[q]) * UX[q] + (y - SY[q]) * UY[q]) / L2), qx = SX[q] + UX[q] * t, qy = SY[q] + UY[q] * t, dq = Math.hypot(x - qx, y - qy); if (dq < d) { d = dq; cx = qx; cy = qy; s = ACC[q] + t * SL[q]; } }
      if (d > hw + 8) continue;
      const p = (j * W + i) * 4, ux = d > 1e-4 ? (x - cx) / d : 0, uy = d > 1e-4 ? (y - cy) / d : 0;
      if (d < hw + 0.5) {                        // the metal
        const dd = Math.min(d, hw * 0.985), hh = Math.sqrt(hw * hw - dd * dd), slope = Math.min(3, dd / hh) * 0.5;
        const wob = 0.25 * (fbm(nz, s / 2.5, d, 2) - 0.5);
        let nx = ux * slope + wob, ny = uy * slope + wob * 0.6, nzz = 1; const nl = Math.hypot(nx, ny, nzz); nx /= nl; ny /= nl; nzz /= nl;
        const tarn = fbm(nz, s / 9 + 3, d / 3, 3), polish = 0.35 + 0.65 * sstep(0.35, 0.7, tarn) * sstep(hw, 0, d);
        const ndl = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nzz * LIGHT[2]), e = env(2 * nzz * nx, 2 * nzz * ny, 2 * nzz * nzz - 1), fr = (1 - nzz) ** 3;
        const rl = Math.max(0, 2 * nzz * (nx * LIGHT[0] + ny * LIGHT[1] + nzz * LIGHT[2]) - LIGHT[2]), lobe = Math.pow(rl, 14) * 2.2 + Math.pow(rl, 3) * 0.35;
        for (let c = 0; c < 3; c++) { const al = brass[c] * (0.55 + 0.45 * polish), f0 = al + (1 - al) * fr; D[p + c] = toS(tone(al * 0.4 * (LD * ndl + AMB) + f0 * (e * 0.6 + lobe) * (0.45 + 0.8 * polish))); }
        D[p + 3] = d >= hw ? 0 : 255 * clamp01((hw - d) * k + 0.5);
        if (D[p + 3] > 250) continue;
      }
      // the bed round it: a small meniscus against the metal, and the came's shadow
      const dm = Math.max(0, d - hw), mh = 1.3 * Math.exp(-dm / 1.0), sl = mh / 1.0;
      const nl = Math.hypot(sl * ux, sl * uy, 1), menDir = Math.max(0, (sl * ux * LIGHT[0] + sl * uy * LIGHT[1] + LIGHT[2]) / nl) / LIGHT[2];
      let vis = 1; const Lp = (ux * LIGHT[0] + uy * LIGHT[1]) / Lh;
      if (Lp < -0.02 && d < hw + 7) { let mg = 1e9; for (const dd of SAMPLES) { if (dd > d) break; const z = mh + (d - dd) / (-Lp * Lh) * LIGHT[2]; mg = Math.min(mg, z - hc(dd)); } vis = mg > 1e8 ? 1 : sstep(-0.35, 0.35, mg); }
      const ao = 1 - 0.3 * Math.exp(-dm / 1.2), g = (LD * vis * menDir + AMB * ao) / tot * (0.7 + 0.3 * sstep(0, 0.5, dm));
      const a0 = D[p + 3] / 255;
      if (g < 1) { const a = (1 - g) * (1 - a0), A = Math.max(1e-3, a0 + a); D[p] = (D[p] * a0 + 18 * a) / A; D[p + 1] = (D[p + 1] * a0 + 14 * a) / A; D[p + 2] = (D[p + 2] * a0 + 10 * a) / A; D[p + 3] = 255 * (a0 + a); }
      else if (a0 === 0) { D[p] = D[p + 1] = D[p + 2] = 255; D[p + 3] = 255 * Math.min(0.45, (g - 1) * 0.8); }
    }
    const out = { url: bmpURL(new ImageData(D, W, Hh)), x: x0, y: y0, w: W / k, h: Hh / k };
    WALLC.set(key, out); return out;
  }

  // =====================================================================================================
  //  THE BED AND THE FRAME
  // =====================================================================================================
  // one seamless tile of mortar: sand, grit, lime lumps, pebbles and air voids as a height field, lit from the upper left
  const TT = 240, TK = 2, TB = 168;            // texture units, pixels per texture unit, board units per tile (the preview's grain at its board scale)
  function mortarTile(T, k, seed, base, o = {}) {
    const w = Math.round(T * k), n = w * w, Hh = new Float32Array(n), A = new Float32Array(n * 3);
    const nz = noiseP(seed), nz2 = noiseP(seed + 1), nz3 = noiseP(seed + 2), B = base, TAU = Math.PI * 2;
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const u = x / k, v = y / k, a = fbmP(nz, u / 60, v / 60, 3, T / 60), b = fbmP(nz2, u / 8, v / 8, 2, T / 8), i = y * w + x;
      const ht = a * 3 + b * 0.9 + Math.sin(TAU * 12 * u / T + fbmP(nz3, u / 30, v / 30, 2, T / 30) * 90 * TAU * 12 / T + TAU * 4 * v / T) * 0.35 * fbmP(nz3, u / 48 + 9, v / 48, 2, T / 48);
      Hh[i] = ht; const t = 0.84 + 0.4 * (a - 0.5) + 0.07 * (b - 0.5);
      A[i * 3] = B[0] * t; A[i * 3 + 1] = B[1] * t; A[i * 3 + 2] = B[2] * t;
    }
    const r = rng(seed + 7);
    const splat = (cx, cy, rad, hgt, col, hard) => {
      const R = rad * k, X = cx * k, Y = cy * k;
      for (let y = Math.floor(Y - R); y <= Math.ceil(Y + R); y++) for (let x = Math.floor(X - R); x <= Math.ceil(X + R); x++) {
        const d = Math.hypot(x - X, y - Y) / R; if (d >= 1) continue; const f = Math.sqrt(1 - d * d), i = (((y % w) + w) % w) * w + (((x % w) + w) % w);
        Hh[i] += hgt * f; if (col) { const m = hard ? 1 : Math.min(1, f * 1.6); for (let c = 0; c < 3; c++) A[i * 3 + c] += (col[c] - A[i * 3 + c]) * m; }
      }
    };
    const sand = [[196, 188, 174], [92, 85, 76], [168, 142, 108], [140, 132, 120], [182, 174, 160], [112, 104, 94]], sw = [0.2, 0.05, 0.2, 0.25, 0.22, 0.08];
    const pick = () => { let u = r(); for (let i = 0; i < sand.length; i++) { u -= sw[i]; if (u < 0) return sand[i]; } return sand[0]; };
    const jit = (c, a) => c.map((v) => v + (r() - 0.5) * a);
    for (let i = 0, N = T * T * 0.55; i < N; i++) splat(r() * T, r() * T, 0.3 + r() * r() * 1.0, 0.5 + r() * 0.9, jit(pick(), 14).map((v, c) => v * 0.55 + B[c] * 0.45));
    for (let i = 0, N = T * T / 1800; i < N; i++) splat(r() * T, r() * T, 0.6 + r() * 1.8, 0.6, [226, 222, 210], false);
    for (let i = 0, N = T * T / 2600; i < N; i++) splat(r() * T, r() * T, 1.4 + r() * 2.4, 1.8 + r() * 1.4, jit(pick(), 24), false);
    for (let i = 0, N = T * T / 750; i < N; i++) { const rad = 0.45 + r() * r() * 2.6; splat(r() * T, r() * T, rad, -2.6 - rad, B.map((v) => v * 0.42), false); }
    const cv = canvas(w, w), img = cv.getContext('2d').createImageData(w, w), D = img.data, L = LIGHT, s = (o.relief ?? 0.55) * k / 2;
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, gx = (Hh[y * w + (x + 1) % w] - Hh[y * w + (x - 1 + w) % w]) * s, gy = (Hh[((y + 1) % w) * w + x] - Hh[((y - 1 + w) % w) * w + x]) * s;
      const len = Math.hypot(gx, gy, 1); let sh = ((-gx * L[0] - gy * L[1] + L[2]) / len) / L[2]; sh = Math.max(0.3, Math.min(1.75, sh));
      for (let c = 0; c < 3; c++) D[i * 4 + c] = A[i * 3 + c] * sh; D[i * 4 + 3] = 255;
    }
    cv.getContext('2d').putImageData(img, 0, 0); return cv;
  }
  function tessera(x, q, col, r, bev = 1, sh = 0.45) {
    const path = (dx = 0, dy = 0) => { x.beginPath(); q.forEach(([a, b], i) => (i ? x.lineTo(a + dx, b + dy) : x.moveTo(a + dx, b + dy))); x.closePath(); };
    x.fillStyle = `rgba(20,14,8,${sh})`; path(0.7 * bev, 0.9 * bev); x.fill();
    const cx = q.reduce((s, p) => s + p[0], 0) / q.length, cy = q.reduce((s, p) => s + p[1], 0) / q.length, R = Math.hypot(q[0][0] - cx, q[0][1] - cy);
    const g = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R), c0 = h2r(col);
    g.addColorStop(0, r2h(c0.map((v) => v * 1.1 + 6))); g.addColorStop(1, r2h(c0.map((v) => v * 0.86)));
    x.fillStyle = g; path(); x.fill();
    x.lineWidth = 0.7 * bev; x.strokeStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.moveTo(q[3][0], q[3][1]); x.lineTo(q[0][0], q[0][1]); x.lineTo(q[1][0], q[1][1]); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.moveTo(q[1][0], q[1][1]); x.lineTo(q[2][0], q[2][1]); x.lineTo(q[3][0], q[3][1]); x.stroke();
  }
  // the frame: three bands of tesserae (nero, travertine, nero) and a brass edge, as a CSS border-image. Each side's
  // tesserae repeat with period E, so `round` lays a whole number of them along any length of side.
  const BS = 34, BE = 120, BK = 2;
  const DARK = ['#25221f', '#2e2a26', '#1c1a18', '#34302b'], TRAV = ['#d8ccb4', '#cbbda1', '#e1d6c1', '#c9b99c'];
  function frameCanvas() {
    const W = 2 * BS + BE, cv = canvas(W * BK, W * BK), x = cv.getContext('2d'); x.scale(BK, BK);
    const r = rng(55), size = 10, gap = 0.13 * size;
    const seq = () => { const L = []; let s = 0; while (s < BE - 4) { const l = size * (0.75 + r() * 0.5); L.push(l); s += l; } const f = BE / s; return L.map((l) => l * f); };
    for (const [bi, cols] of [[0, DARK], [1, TRAV], [2, DARK]]) {
      const i0 = bi * size;
      for (let side = 0; side < 4; side++) {
        const L = seq(), colOf = L.map(() => cols[Math.floor(r() * cols.length)]), jit = L.map(() => [0, 0, 0, 0, 0, 0, 0, 0].map(() => (r() - 0.5) * size * 0.14));
        x.save(); x.beginPath();
        // the band's run along this side (top/bottom runs span the corners; left/right fit between them)
        if (side === 0) x.rect(i0, i0, W - 2 * i0, size); else if (side === 2) x.rect(i0, W - i0 - size, W - 2 * i0, size);
        else if (side === 1) x.rect(W - i0 - size, i0 + size, size, W - 2 * i0 - 2 * size); else x.rect(i0, i0 + size, size, W - 2 * i0 - 2 * size);
        x.clip();
        let a = BS - BE * 2;
        for (let rep = 0; rep < 5; rep++) for (let t = 0; t < L.length; t++) {
          const a0 = a, a1 = a + L[t], j = jit[t]; a = a1;
          let q;
          if (side === 0 || side === 2) { const y = side === 0 ? i0 : W - i0 - size; q = [[a0 + gap + j[0], y + gap + j[1]], [a1 - gap + j[2], y + gap + j[3]], [a1 - gap + j[4], y + size - gap + j[5]], [a0 + gap + j[6], y + size - gap + j[7]]]; }
          else { const xx = side === 3 ? i0 : W - i0 - size; q = [[xx + gap + j[1], a0 + gap + j[0]], [xx + size - gap + j[3], a0 + gap + j[2]], [xx + size - gap + j[5], a1 - gap + j[4]], [xx + gap + j[7], a1 - gap + j[6]]]; }
          tessera(x, q, colOf[t], r, 1, 0.45);
        }
        x.restore();
      }
    }
    x.strokeStyle = '#a98236'; x.lineWidth = 3.4; x.strokeRect(31.7, 31.7, W - 63.4, W - 63.4);
    x.strokeStyle = 'rgba(255,240,190,.85)'; x.lineWidth = 0.9; x.strokeRect(30.8, 30.8, W - 63.4, W - 63.4);
    return cv;
  }

  // =====================================================================================================
  //  STATE, CACHES, IDLE PRE-WARMING
  // =====================================================================================================
  let TEX = null;                               // { mortar, frame } URLs, made in build
  let bedG = null;                              // the bed group tray.under drew this board (when our tray is worn)
  const bedLive = () => !!(bedG && bedG.isConnected);
  const VAR = (t) => hashS(ID + ':' + t.i) % NV;
  const ric = (f) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(() => f({ timeRemaining: () => 12, didTimeout: false }), 80));
  const jobs = [], queued = new Set(); let jobT = null;
  function queue(key, fn) { if (queued.has(key)) return; queued.add(key); jobs.push(fn); if (!jobT) jobT = ric(runJobs); }
  function runJobs(dl) {
    jobT = null; const t0 = performance.now();
    while (jobs.length && (dl && dl.didTimeout ? performance.now() - t0 < 12 : (dl ? dl.timeRemaining() > 5 : performance.now() - t0 < 12))) { try { jobs.shift()(); } catch (e) { console.error(e); } }
    if (jobs.length) jobT = ric(runJobs);
  }
  function warm(t, fill, v, H) {                  // what this tile will need next: lifted (a pick), and one count lower (a found word)
    if (t.sel) queue('S' + fill + v, () => tileImage(fill, v, false));   // picked from the start: it will be set back down
    else queue('L' + fill + v, () => { tileImage(fill, v, true); liftUnder(v); goneImage(v); });
    if (t.n > 1 && H && H.fill) { const f2c = norm(H.fill(t.n - 1)); queue('S' + f2c + v, () => tileImage(f2c, v, false)); }
  }
  function patch(g, x, y, H) {                   // the mortar socket under one tile, when the bed isn't ours already
    mk('polygon', { points: H.hexPts(x, y, H.S + 0.6), fill: `url(#${P}mortar)` }, g);
  }
  function putUnder(g, u, x, y) {
    const S = u.span;
    mk('image', { href: u.mul, x: x - S, y: y - S, width: 2 * S, height: 2 * S, style: 'mix-blend-mode:multiply' }, g);
    if (u.scr) mk('image', { href: u.scr, x: x - S, y: y - S, width: 2 * S, height: 2 * S, style: 'mix-blend-mode:screen' }, g);
  }
  // ---------- gold letters wait for Cinzel: until it has loaded they are SVG text, then they swap to the leaf ----------
  let cinzel = false, fontPoll = null; const pend = new Set();
  function fontOK() {
    if (cinzel) return true;
    try { for (const f of document.fonts) if (/Cinzel/.test(f.family) && f.status === 'loaded' && String(f.weight) === '900') { cinzel = true; break; } } catch (e) {}
    return cinzel;
  }
  function waitFont() {
    if (fontPoll) return; let n = 0;
    const tick = () => {
      fontPoll = null;
      if (fontOK()) { for (const p of pend) { pend.delete(p); if (p.wrap.isConnected) { p.wrap.replaceChildren(); drawLeaf(p.wrap, p.ch, p.v, p.cw, p.x, p.y); } } return; }
      if (++n > 120) return;
      try { document.fonts.load(LFONT, 'AQ').then(() => { if (fontOK() && !fontPoll) fontPoll = setTimeout(tick, 0); }).catch(() => {}); } catch (e) {}
      fontPoll = setTimeout(tick, 250);
    };
    fontPoll = setTimeout(tick, 0);
  }
  function drawLeaf(wrap, ch, v, cw, x, y) {
    const L = letterImage(ch, v, cw); if (!L) return;
    mk('image', { class: 'upright', href: L.url, x: f2(x + L.x), y: f2(y + L.y), width: f2(L.w), height: f2(L.h) }, wrap);   // the game keeps it upright while the board turns
  }

  // ---------- the glass rod ----------
  let uid = 0;
  function rod(g, pts0, cells) {
    const svg = g.ownerSVGElement, tileEl = {};
    if (svg) for (const e of svg.querySelectorAll('g.tile[data-i]')) tileEl[e.getAttribute('data-i')] = e;
    const lifted = cells.length && cells.every((c) => tileEl[c] && tileEl[c].getAttribute('data-mzlift'));
    const pts = pts0.map(([x, y]) => (lifted ? [x - 5, y - 6.5] : [x, y]));
    const R = 6, M = 2.1;
    const seg = []; let cur = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const v = pts[i], last = i === pts.length - 1;
      if (last) { seg.push(['L', cur, v, [cells[i - 1], cells[i]]]); break; }
      const nx = pts[i + 1], l1 = Math.hypot(v[0] - cur[0], v[1] - cur[1]) || 1, l2 = Math.hypot(nx[0] - v[0], nx[1] - v[1]) || 1, r = Math.min(18, l1 / 2.2, l2 / 2.2);
      const a = [v[0] - (v[0] - cur[0]) / l1 * r, v[1] - (v[1] - cur[1]) / l1 * r], b = [v[0] + (nx[0] - v[0]) / l2 * r, v[1] + (nx[1] - v[1]) / l2 * r];
      seg.push(['L', cur, a, [cells[i - 1], cells[i]]]); seg.push(['Q', a, v, b, [cells[i]]]); cur = b;
    }
    let d = `M${f2(pts[0][0])} ${f2(pts[0][1])}`;
    for (const s of seg) d += s[0] === 'L' ? `L${f2(s[2][0])} ${f2(s[2][1])}` : `Q${f2(s[2][0])} ${f2(s[2][1])} ${f2(s[3][0])} ${f2(s[3][1])}`;
    const pieces = [];
    for (const s of seg) {
      if (s[0] === 'L') { pieces.push([s[1], s[2], s[3]]); continue; }
      const Pq = (u) => { const m = 1 - u; return [m * m * s[1][0] + 2 * m * u * s[2][0] + u * u * s[3][0], m * m * s[1][1] + 2 * m * u * s[2][1] + u * u * s[3][1]]; };
      for (let i = 0; i < 6; i++) pieces.push([Pq(i / 6), Pq((i + 1) / 6), s[4]]);
    }
    const e0 = pts[0], e1 = pts[pts.length - 1], Pa = { d, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    const ends = (r, attrs) => { for (const e of [e0, e1]) mk('circle', { cx: f2(e[0]), cy: f2(e[1]), r, ...attrs }, g); };
    // shadow on the tiles below, with the bright line the rod focuses into it
    mk('path', { ...Pa, stroke: '#0c0806', 'stroke-width': 2 * R, opacity: 0.5, transform: 'translate(4.4 6.2)', filter: `url(#${P}b1)` }, g);
    ends(R, { fill: '#0c0806', opacity: 0.5, transform: 'translate(4.4 6.2)', filter: `url(#${P}b1)` });
    mk('path', { ...Pa, stroke: '#fff6dc', 'stroke-width': 1.7, transform: 'translate(5.0 7.0)', filter: `url(#${P}b05)` }, g);
    // the rims: at grazing angles the rod refracts the dark room
    mk('path', { ...Pa, stroke: '#0e0b09', 'stroke-width': 2 * R, opacity: 0.82 }, g); ends(R, { fill: '#0e0b09', opacity: 0.82 });
    // the body: the tiles it lies on (and the bed), seen through it, stretched across the rod
    const bed = svg && svg.querySelector('#' + P + 'bed');
    const ref = (c) => { const e = tileEl[c]; if (!e) return null; if (!e.id) e.id = P + 'tile' + c; return e.id; };
    if (svg) {
      const lens = mk('g', {}, g), defs = mk('defs', {}, lens), ri = R - 2.1;
      const view = (clip, mat, cs) => {
        const ids = [...new Set(cs)].map(ref).filter(Boolean); if (!ids.length && !bed) return;
        const id = P + 'c' + (++uid); const cp = mk('clipPath', { id }, defs); mk(clip[0], clip[1], cp);
        const gg = mk('g', { 'clip-path': `url(#${id})` }, lens), inner = mk('g', { transform: mat }, gg);
        if (bed) mk('use', { href: '#' + P + 'bed' }, inner);
        for (const i of ids) mk('use', { href: '#' + i }, inner);
      };
      for (const [p0, p1, cs] of pieces) {
        const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (l < 1e-3) continue;
        const ux = (p1[0] - p0[0]) / l, uy = (p1[1] - p0[1]) / l, nx = -uy, ny = ux, cx = (p0[0] + p1[0]) / 2, cy = (p0[1] + p1[1]) / 2, k = M - 1;
        const a = 1 + k * nx * nx, b = k * nx * ny, dd = 1 + k * ny * ny, ex = cx - (a * cx + b * cy), fy = cy - (b * cx + dd * cy), ov = 0.35;
        const q = [[p0[0] - ux * ov + nx * ri, p0[1] - uy * ov + ny * ri], [p1[0] + ux * ov + nx * ri, p1[1] + uy * ov + ny * ri], [p1[0] + ux * ov - nx * ri, p1[1] + uy * ov - ny * ri], [p0[0] - ux * ov - nx * ri, p0[1] - uy * ov - ny * ri]];
        view(['path', { d: P2(q) }], `matrix(${a.toFixed(4)} ${b.toFixed(4)} ${b.toFixed(4)} ${dd.toFixed(4)} ${ex.toFixed(3)} ${fy.toFixed(3)})`, cs);
      }
      [[e0, cells[0]], [e1, cells[cells.length - 1]]].forEach(([e, c]) => view(['circle', { cx: f2(e[0]), cy: f2(e[1]), r: ri }], `translate(${f2(e[0])} ${f2(e[1])}) scale(${M}) translate(${f2(-e[0])} ${f2(-e[1])})`, [c]));
    }
    const ri = R - 2.1;
    for (const [w2, op] of [[2 * ri, 0.22], [2 * ri - 1.2, 0.14], [2 * ri - 2.4, 0.08]]) mk('path', { ...Pa, stroke: '#0e0b09', 'stroke-width': w2, opacity: op }, g);
    mk('path', { ...Pa, stroke: '#fffdf4', 'stroke-width': 2 * ri - 4, opacity: 0.12, filter: `url(#${P}b05)` }, g);
    mk('path', { ...Pa, stroke: '#e9edf0', 'stroke-width': 3.4, opacity: 0.8, filter: `url(#${P}b05)` }, g); ends(1.7, { fill: '#e9edf0', opacity: 0.8, filter: `url(#${P}b05)` });
    mk('path', { ...Pa, stroke: '#fbfbf8', 'stroke-width': 1.5 }, g); ends(0.75, { fill: '#fbfbf8' });
    mk('path', { ...Pa, stroke: '#fff', 'stroke-width': 2.2, opacity: 0.18, transform: 'translate(-2.0 -2.8)', filter: `url(#${P}b05)` }, g);
    mk('path', { ...Pa, stroke: '#fff', 'stroke-width': 0.9, opacity: 0.95, transform: 'translate(-2.9 -3.9)' }, g); ends(0.8, { fill: '#fff', transform: 'translate(-3.0 -4.0)' });
  }

  // the bed under the board, lined up with the tray's CSS mortar (redone if the tray is resized, since the game doesn't redraw then)
  let bedEls = null, RO = null, roOn = null;
  function alignBed() {
    const E = bedEls; if (!E || !E.bed.isConnected) return;
    const svg = E.bed.ownerSVGElement; let box = null;
    try {
      const tray = svg && svg.closest('.tray'), m = svg && svg.getScreenCTM();
      if (tray && m && m.a > 0) {
        const r = tray.getBoundingClientRect(), cs = getComputedStyle(tray), bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0, br = parseFloat(cs.borderRightWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
        const L = r.left + bl, T = r.top + bt, Wp = r.width - bl - br, Hp = r.height - bt - bb, a = m.a, sz = TB * a;
        if (Wp > 1 && Hp > 1) {
          const px = (((m.e - L) % sz) + sz) % sz, py = (((m.f - T) % sz) + sz) % sz;
          tray.style.backgroundSize = `100% 100%, ${sz.toFixed(3)}px ${sz.toFixed(3)}px`;
          tray.style.backgroundPosition = `0 0, ${px.toFixed(3)}px ${py.toFixed(3)}px`;
          box = { x: (L - m.e) / a, y: (T - m.f) / a, w: Wp / a, h: Hp / a };
        }
      }
    } catch (e) { box = null; }
    const flat = !box; if (flat) box = { x: -1500, y: -1500, w: 3000, h: 3000 };
    for (const el of [E.bed, E.vig]) { el.setAttribute('x', f2(box.x)); el.setAttribute('y', f2(box.y)); el.setAttribute('width', f2(box.w)); el.setAttribute('height', f2(box.h)); }
    E.vig.setAttribute('visibility', flat ? 'hidden' : 'visible');
    // the same light as the tray's CSS gradient: a touch brighter upper left, darker lower right
    const cx = box.x + 0.3 * box.w, cy = box.y + 0.25 * box.h, rx = 0.99 * box.w, ry = 1.06 * box.h;
    E.gr.setAttribute('cx', f2(cx)); E.gr.setAttribute('cy', f2(cy)); E.gr.setAttribute('r', f2(rx));
    E.gr.setAttribute('gradientTransform', `translate(${f2(cx)} ${f2(cy)}) scale(1 ${(ry / rx).toFixed(4)}) translate(${f2(-cx)} ${f2(-cy)})`);
  }

  // ---------- the engraved count ----------
  function engraved(g, x, y, n, fs = 13.5) {
    const two = String(n).length > 1, s = fs / 13.5;
    const a = { x: f2(x), y: f2(y), 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'Inter, system-ui, sans-serif', 'font-weight': 800, 'font-size': fs, 'letter-spacing': two ? -0.6 : 0 };
    mk('text', { ...a, x: f2(x + 0.55 * s), y: f2(y + 0.65 * s), fill: '#fffaf0', opacity: 0.6 }, g).textContent = n;
    mk('text', { ...a, x: f2(x - 0.4 * s), y: f2(y - 0.45 * s), fill: '#000', opacity: 0.45 }, g).textContent = n;
    mk('text', { ...a, fill: '#1a1511', stroke: 'rgba(245,240,228,.55)', 'stroke-width': 1.3 * s, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }, g).textContent = n;
  }

  // ---------- the celebration's gold: a small leaf texture ----------
  let GOLDSPR = null;
  function goldSprite() {
    if (GOLDSPR) return GOLDSPR;
    const S = 64, c = canvas(S, S), x = c.getContext('2d'), r = rng(13);
    const g = x.createLinearGradient(0, 0, S, S); [['#fff0b8', 0], ['#e6bd5a', 0.22], ['#fff5cf', 0.4], ['#d3a444', 0.62], ['#fbe596', 0.82], ['#ddb055', 1]].forEach(([cc, o]) => g.addColorStop(o, cc));
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) { x.fillStyle = r() < 0.5 ? `rgba(255,245,200,${r() * 0.25})` : `rgba(90,55,10,${r() * 0.2})`; x.fillRect(r() * S, r() * S, 12, 12); }
    return (GOLDSPR = c);
  }

  // =====================================================================================================
  //  PREVIEWS (cheap vector art, no build)
  // =====================================================================================================
  const pid = () => P + 'pv' + Math.random().toString(36).slice(2, 9);
  const VB = 'viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"';
  const hexP = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return (cx + r * Math.cos(a)).toFixed(2) + ',' + (cy + r * Math.sin(a)).toFixed(2); }).join(' ');
  function pvMortar(u, seed) {                   // a speckled lime bed for the previews
    const r = rng(seed); let s = `<rect x="-28" y="-21" width="56" height="42" fill="#8d8576"/>`;
    for (let i = 0; i < 70; i++) { const x = -28 + r() * 56, y = -21 + r() * 42, rr = 0.25 + r() * r() * 0.9, c = ['#b8ae9e', '#6f675b', '#a28c6f', '#cfc7b8', '#5d564c'][Math.floor(r() * 5)]; s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr.toFixed(2)}" fill="${c}" opacity=".8"/>`; }
    return s;
  }
  function pvTile(u, cx, cy, r, col) {            // one domed smalti hex: glow out of the lower-right edge, the window caught upper left
    const c = h2r(col), lite = r2h(c.map((v) => v + (255 - v) * 0.45)), dark = r2h(c.map((v) => v * 0.55)), id = u + 't' + col.slice(1);
    return `<defs><radialGradient id="${id}" cx=".62" cy=".68" r=".72" fx=".7" fy=".76"><stop offset="0" stop-color="${lite}"/><stop offset=".5" stop-color="${col}"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs>
      <polygon points="${hexP(cx + 0.6, cy + 0.9, r + 0.6)}" fill="#3a332b" opacity=".35"/>
      <polygon points="${hexP(cx, cy, r)}" fill="url(#${id})" stroke="${dark}" stroke-width="${(r * 0.12).toFixed(2)}" stroke-linejoin="round"/>
      <polygon points="${hexP(cx, cy, r)}" fill="none" stroke="#b9b09f" stroke-width="${(r * 0.08).toFixed(2)}" stroke-linejoin="round" opacity=".7"/>
      <ellipse cx="${(cx - r * 0.38).toFixed(2)}" cy="${(cy - r * 0.42).toFixed(2)}" rx="${(r * 0.2).toFixed(2)}" ry="${(r * 0.11).toFixed(2)}" fill="#fff" opacity=".9" transform="rotate(-38 ${(cx - r * 0.38).toFixed(2)} ${(cy - r * 0.42).toFixed(2)})"/>`;
  }
  const goldDefs = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".25" stop-color="#e6bd5a"/><stop offset=".45" stop-color="#fff5cf"/><stop offset=".65" stop-color="#c99838"/><stop offset=".85" stop-color="#fbe596"/><stop offset="1" stop-color="#c99a45"/></linearGradient>`;
  const preview = {
    tray() {   // a corner of the bed: nero, travertine, nero, brass
      const u = pid(), r = rng(7); let s = `<svg ${VB}>` + pvMortar(u, 3);
      const t = 3.6, x0 = -28, y0 = -21;
      [[0, DARK], [1, TRAV], [2, DARK]].forEach(([b, cols]) => {
        const o = b * t;
        for (let a = x0 + o; a < 28; ) { const l = t * (0.75 + r() * 0.5), c = cols[Math.floor(r() * cols.length)]; s += `<rect x="${(a + 0.35).toFixed(2)}" y="${(y0 + o + 0.35).toFixed(2)}" width="${(l - 0.7).toFixed(2)}" height="${(t - 0.7).toFixed(2)}" rx=".3" fill="${c}"/>`; a += l; }
        for (let a = y0 + o + t; a < 21; ) { const l = t * (0.75 + r() * 0.5), c = cols[Math.floor(r() * cols.length)]; s += `<rect x="${(x0 + o + 0.35).toFixed(2)}" y="${(a + 0.35).toFixed(2)}" width="${(t - 0.7).toFixed(2)}" height="${(l - 0.7).toFixed(2)}" rx=".3" fill="${c}"/>`; a += l; }
      });
      const e = x0 + 3 * t + 0.7, f = y0 + 3 * t + 0.7;
      s += `<path d="M${e} 21V${f}H28" fill="none" stroke="#a98236" stroke-width="1.3"/><path d="M${e - 0.5} 21V${f - 0.5}H28" fill="none" stroke="#ffefbe" stroke-width=".35" opacity=".85"/>`;
      return s + '</svg>';
    },
    finish() { const u = pid(); return `<svg ${VB}>${pvMortar(u, 4)}${pvTile(u, 0, 0, 18, MOS[5])}</svg>`; },
    font() {
      const u = pid();
      return `<svg ${VB}><defs>${goldDefs(u + 'g')}</defs>
        <text x="-11" y="9" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="900" font-size="27" fill="url(#${u}g)" stroke="${NERO}" stroke-width="2.2" paint-order="stroke" stroke-linejoin="round">G</text>
        <text x="11" y="9" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-weight="900" font-size="27" fill="url(#${u}g)" stroke="${NERO}" stroke-width="2.2" paint-order="stroke" stroke-linejoin="round">Q</text>
        <ellipse cx="-14" cy="-6" rx="3.5" ry="1.4" fill="#fff" opacity=".55" transform="rotate(-35 -14 -6)"/></svg>`;
    },
    counts() {
      const u = pid(), t = (dx, dy, f, o, extra = '') => `<text x="${6 + dx}" y="${8 + dy}" text-anchor="middle" dominant-baseline="central" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="19" fill="${f}" opacity="${o}" ${extra}>3</text>`;
      return `<svg ${VB}>${pvMortar(u, 5)}${pvTile(u, 6, 4, 30, MOS[2])}${t(0.8, 0.9, '#fffaf0', 0.6)}${t(-0.6, -0.6, '#000', 0.45)}${t(0, 0, '#1a1511', 1, 'stroke="rgba(245,240,228,.55)" stroke-width="1.6" paint-order="stroke"')}</svg>`;
    },
    walls() {
      const u = pid(), d = 'M-22 13 L-4 2.6 L-4 -18';
      return `<svg ${VB}>${pvMortar(u, 6)}<defs><filter id="${u}b"><feGaussianBlur stdDeviation=".8"/></filter></defs>
        <path d="${d}" fill="none" stroke="#120e0a" stroke-width="5.5" opacity=".55" transform="translate(1.6 2.2)" filter="url(#${u}b)" stroke-linejoin="round"/>
        <path d="${d}" fill="none" stroke="#7a5516" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${d}" fill="none" stroke="#c4952f" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${d}" fill="none" stroke="#ffe9a8" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" transform="translate(-.7 -.9)"/></svg>`;
    },
    trail() {
      const u = pid(), d = 'M-24 10 L-2 -1 L22 -1';
      return `<svg ${VB}>${pvMortar(u, 8)}${pvTile(u, -14, 6, 15, MOS[0])}${pvTile(u, 14, -2, 15, MOS[6])}<defs><filter id="${u}b"><feGaussianBlur stdDeviation=".5"/></filter></defs>
        <path d="${d}" fill="none" stroke="#0c0806" stroke-width="7" opacity=".45" transform="translate(2 3)" filter="url(#${u}b)" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${d}" fill="none" stroke="#0e0b09" stroke-width="7" opacity=".8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${d}" fill="none" stroke="#d9d3c6" stroke-width="4.4" opacity=".35" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${d}" fill="none" stroke="#eef1f3" stroke-width="2" opacity=".85" stroke-linecap="round" stroke-linejoin="round" filter="url(#${u}b)"/>
        <path d="${d}" fill="none" stroke="#fff" stroke-width=".6" stroke-linecap="round" stroke-linejoin="round" transform="translate(-1.2 -1.7)"/></svg>`;
    },
    party() {
      const u = pid(), r = rng(31); let s = `<svg ${VB}><defs>${goldDefs(u + 'g')}<filter id="${u}d" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>`;
      for (let i = 0; i < 5; i++) s += `<ellipse cx="${(-22 + r() * 44).toFixed(1)}" cy="${(-6 + r() * 12).toFixed(1)}" rx="${(5 + r() * 7).toFixed(1)}" ry="${(3 + r() * 3).toFixed(1)}" fill="#d9d0c0" opacity=".6" filter="url(#${u}d)"/>`;
      for (let i = 0; i < 16; i++) { const cx = -24 + r() * 48, cy = -16 + r() * 32, sz = 1.8 + r() * 2.4, n = 3 + Math.floor(r() * 3), q = [], gold = r() < 0.4;
        for (let j = 0; j < n; j++) { const a = j / n * 6.28 + r() * 0.9, rad = sz * (0.6 + r() * 0.5); q.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]); }
        s += `<path d="${P2(q, 0.5, 0.7)}" fill="#1b140c" opacity=".35"/><path d="${P2(q)}" fill="${gold ? `url(#${u}g)` : MOS[Math.floor(r() * 9)]}" stroke="rgba(0,0,0,.45)" stroke-width=".4"/><circle cx="${(cx - sz * 0.25).toFixed(1)}" cy="${(cy - sz * 0.25).toFixed(1)}" r="${(sz * 0.2).toFixed(2)}" fill="#fff" opacity=".7"/>`; }
      return s + '</svg>';
    },
  };

  // =====================================================================================================
  //  THE MEDIUM
  // =====================================================================================================
  return {
    id: ID,
    name: 'Mosaic',
    blurb: 'Domed Venetian smalti pressed into a gritty lime bed, gold-leaf letters under glass.',
    fonts: ['Cinzel:wght@700;900', 'Inter:wght@800'],
    ramp: MOS,
    names: { palette: 'Venetian Smalti', tray: 'Lime Mortar', finish: 'Domed Smalti', font: 'Gilt Capitals', counts: 'Engraved Numerals', walls: 'Brass Came', trail: 'Glass Rod', party: 'Loose Tesserae' },
    build(H) {
      tsInit();
      const mortar = mortarTile(TT, TK, 1234, GROUT, { relief: 0.7 });
      TEX = { mortar: toURL(mortar), frame: toURL(frameCanvas()) };
      for (let v = 0; v < NV; v++) { const V = variant(v); entry(V, false); viewBuf(V, false); ringGeo(V); }
      goldGrid();
      try { document.fonts.load(LFONT, 'AQ').catch(() => {}); } catch (e) {}
      // the rest waits for idle time: the lifted glass, the shadows a lifted tile throws, the empty pockets
      for (let v = 0; v < NV; v++) {
        queue('vl' + v, () => viewBuf(variant(v), true));
        queue('el' + v, () => entry(variant(v), true));
        queue('sh' + v, () => liftShadow(variant(v)));
        queue('gn' + v, () => goneImage(v));
      }
      for (const w of [[0, 0, 0, 50], [0, 0, 43.3, 25], [0, 0, 43.3, -25]]) queue('w' + w, () => wallImage(w));   // the three straight cames
    },
    defs(defs, H) {
      defs.insertAdjacentHTML('beforeend', `<pattern id="${P}mortar" patternUnits="userSpaceOnUse" x="0" y="0" width="${TB}" height="${TB}"><image href="${TEX.mortar}" x="0" y="0" width="${TB}" height="${TB}" preserveAspectRatio="none"/></pattern>
        <filter id="${P}b1" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.1"/></filter>
        <filter id="${P}b05" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".45"/></filter>
        ${goldDefs(P + 'gold')}`);
    },
    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t, H) {   // used up and prised out: its pocket stays in the bed, combed setting bed at the bottom
        if (!bedLive()) patch(g, t.x, t.y, H);
        mk('image', { href: goneImage(VAR(t)), x: f2(t.x - 50), y: f2(t.y - 50), width: 100, height: 100 }, g);
      },
      light: true,
      apply(el, H) {
        el.style.backgroundColor = '#8f8778';
        el.style.backgroundImage = `radial-gradient(99% 106% at 30% 25%, rgba(255,248,230,.10), rgba(20,12,5,.16)), url(${TEX.mortar})`;
        el.style.backgroundSize = `100% 100%, ${TB}px ${TB}px`;
        el.style.backgroundRepeat = 'no-repeat, repeat';
        el.style.borderRadius = '3px';
        el.style.borderStyle = 'solid'; el.style.borderColor = 'transparent';
        el.style.borderWidth = 'clamp(15px, calc(2.2vw + 8px), 27px)';
        el.style.borderImage = `url(${TEX.frame}) ${BS * BK} / 1 / 0 round`;
        el.style.boxShadow = 'inset 1px 1px 0 rgba(20,14,8,.35), 0 1px 0 rgba(255,255,255,.35), 0 0 0 1px rgba(40,32,24,.5), 0 6px 14px rgba(40,30,20,.35)';
        el.style.color = '#2a241e';
      },
      under(g, H, info) {
        // the bed, in board units, lined up exactly with the tray's CSS mortar so the svg's edge never shows
        bedG = g;
        const gr = mk('radialGradient', { id: P + 'vig', gradientUnits: 'userSpaceOnUse' }, mk('defs', {}, g));
        mk('stop', { offset: 0, 'stop-color': 'rgb(255,248,230)', 'stop-opacity': 0.10 }, gr); mk('stop', { offset: 1, 'stop-color': 'rgb(20,12,5)', 'stop-opacity': 0.16 }, gr);
        bedEls = { bed: mk('rect', { id: P + 'bed', fill: `url(#${P}mortar)` }, g), gr, vig: mk('rect', { fill: `url(#${P}vig)` }, g) };
        alignBed();
        const tray = g.ownerSVGElement && g.ownerSVGElement.closest('.tray');
        if (tray && typeof ResizeObserver === 'function' && roOn !== tray) { if (!RO) RO = new ResizeObserver(() => { if (bedLive()) alignBed(); }); RO.observe(tray); roOn = tray; }
      },
    },
    finish: {
      tile(g, t, H) {
        const v = VAR(t), fill = norm(t.fill), bed = bedLive();
        if (t.sel) {   // prised up out of its socket: the empty socket below, its shadow falling in, the whole rim bare
          g.setAttribute('transform', `translate(${f2(t.x - 5)} ${f2(t.y - 6.5)}) scale(1.04) translate(${f2(-t.x)} ${f2(-t.y)})`);
          g.setAttribute('data-mzlift', '1');
          const base = mk('g', { transform: `translate(${f2(t.x)} ${f2(t.y)}) scale(${(1 / 1.04).toFixed(5)}) translate(${f2(-(t.x - 5))} ${f2(-(t.y - 6.5))})` }, g);
          if (!bed) patch(base, t.x, t.y, H);
          mk('image', { href: goneImage(v), x: f2(t.x - 50), y: f2(t.y - 50), width: 100, height: 100 }, base);
          putUnder(base, liftUnder(v), t.x, t.y);
          mk('image', { href: tileImage(fill, v, true), x: f2(t.x - GSPAN), y: f2(t.y - GSPAN), width: 2 * GSPAN, height: 2 * GSPAN }, g);
          queueMicrotask(() => { const p = g.parentNode; if (p && g.getAttribute('data-mzlift') && p.lastElementChild !== g) p.append(g); });   // above its neighbours, so its shadow falls on them
        } else {
          if (g.hasAttribute('transform')) g.removeAttribute('transform');
          g.removeAttribute('data-mzlift');
          if (!bed) patch(g, t.x, t.y, H);
          mk('image', { href: tileImage(fill, v, false), x: f2(t.x - TSPAN), y: f2(t.y - TSPAN), width: 2 * TSPAN, height: 2 * TSPAN }, g);
        }
        warm(t, fill, v, H);
      },
      ink() { return null; },
    },
    font: {
      letter(g, t, H) {   // gold leaf with a fine nero edge, under the cap: the dome magnifies it a touch and the window glints off it
        const v = VAR(t), ch = t.letter || '?', fill = norm(t.fill || '#888888'), cw = CONTOUR[fill] || (MOS.includes(fill) ? 1.6 : lumHex(fill) > 0.4 ? 2.3 : 1.6);   // a heavier nero edge on light glass
        const wrap = mk('g', { class: P + 'let' }, g);
        if (fontOK()) { drawLeaf(wrap, ch, v, cw, t.x, t.y); return; }
        if (pend.size > 120) for (const p of pend) if (!p.wrap.isConnected) pend.delete(p);
        const tx = mk('text', { x: f2(t.x), y: f2(t.y - 5), 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'Cinzel, Georgia, serif', 'font-weight': 900, 'font-size': 39,
          fill: `url(#${P}gold)`, stroke: NERO, 'stroke-width': 2 * cw, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }, wrap);
        tx.textContent = ch;
        pend.add({ wrap, ch, v, cw, x: t.x, y: t.y }); waitFont();
      },
    },
    counts: {
      count(g, t, H) { engraved(g, t.x, t.y + 25.8, t.n); },   // engraved in the top of the glass, filled with black wax
    },
    walls: {
      wall(g, pts, H) {   // a half-round brass came pressed into the joint, its crown just proud of the bed
        if (!pts || pts.length < 4) return;
        const W = wallImage(pts);
        mk('image', { href: W.url, x: f2(W.x), y: f2(W.y), width: f2(W.w), height: f2(W.h) }, g);
      },
    },
    trail: {
      trail(g, pts, H, info) {   // a clear lampworked glass rod with an opal-white core, bent in the flame at each turn
        if (!pts || pts.length < 2) return;
        const cells = info && info.cells ? info.cells.slice() : [];
        // drawn once the game has put the group in place, so the rod can see (and magnify) the tiles it lies on
        queueMicrotask(() => { if (!g.firstChild) rod(g, pts, cells); });
      },
    },
    party: {
      start(ctx, W, Ht, cx, cy, H, info) {   // the bed gives: gold tesserae and nipped smalti chips skitter across the floor in a puff of grout dust
        info = info || {};
        const r = rng(hashS('mz' + (info.words || '') + W + Ht)), bb = info.board || { left: cx - 220, top: cy - 200, width: 440, height: 400 };
        const pal = (info.ramp && info.ramp.length ? info.ramp : MOS).map(norm), sc = Math.max(0.7, Math.min(1.35, bb.width / 520));
        const gold = ctx.createPattern(goldSprite(), 'repeat');
        const chips = [], puffs = [];
        for (let i = 0; i < 120; i++) {
          const x0 = bb.left + bb.width * (0.12 + 0.76 * r()), y0 = bb.top + bb.height * (0.12 + 0.76 * r());
          const ang = Math.atan2(y0 - cy, x0 - cx) + (r() - 0.5) * 1.1, sp = (170 + r() * 420) * sc, n = 3 + Math.floor(r() * 3), isGold = r() < 0.38, s = (4 + r() * 5) * sc, q = [];
          if (isGold) { const w = s * (0.8 + r() * 0.4), h = s * (0.8 + r() * 0.4); q.push([-w, -h], [w, -h], [w, h], [-w, h]); }
          else for (let j = 0; j < n; j++) { const a = j / n * 6.283 + r() * 0.9, rad = s * (0.65 + r() * 0.55); q.push([Math.cos(a) * rad, Math.sin(a) * rad]); }
          chips.push({ x0, y0, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, lam: 2.4 + r() * 1.4, rot0: r() * 6.283, spin: (r() - 0.5) * 9, hop: (8 + r() * 24) * sc, bt: 0.22 + r() * 0.12, delay: r() * 220, gold: isGold, col: pal[Math.floor(r() * pal.length)], s, q });
        }
        for (let i = 0; i < 18; i++) puffs.push({ x: bb.left + bb.width * (0.08 + 0.84 * r()), y: bb.top + bb.height * (0.08 + 0.84 * r()), R: (45 + r() * 60) * sc, delay: r() * 300, dx: (r() - 0.5) * 40 * sc, dy: (r() - 0.5) * 30 * sc });
        const path = (c, x, y, rot, dx = 0, dy = 0) => { const co = Math.cos(rot), si = Math.sin(rot); ctx.beginPath(); c.q.forEach(([a, b], i) => { const px = x + a * co - b * si + dx, py = y + a * si + b * co + dy; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }); ctx.closePath(); };
        return {
          dur: 3400, stillT: 600,
          frame(t) {
            for (const p of puffs) {   // grout dust
              const u = (t - p.delay) / 2000; if (u <= 0 || u >= 1) continue;
              const rad = p.R * (0.35 + 0.9 * Math.sqrt(u)), a = 0.55 * Math.pow(1 - u, 1.5) * Math.min(1, u * 6), x = p.x + p.dx * u, y = p.y + p.dy * u;
              const gr = ctx.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(206,197,180,${a})`); gr.addColorStop(0.55, `rgba(196,186,168,${a * 0.55})`); gr.addColorStop(1, 'rgba(196,186,168,0)');
              ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.283); ctx.fill();
            }
            for (const c of chips) {
              const tt = Math.max(0, t - c.delay) / 1000, e = (1 - Math.exp(-c.lam * tt)) / c.lam, x = c.x0 + c.vx * e, y = c.y0 + c.vy * e, rot = c.rot0 + c.spin * e;
              const z = c.hop * Math.exp(-tt * 3.2) * Math.abs(Math.sin(Math.PI * tt / c.bt));
              ctx.fillStyle = 'rgba(27,20,12,.38)'; path(c, x, y, rot, 1.2 + z * 0.45, 1.8 + z * 0.65); ctx.fill();
              path(c, x, y - z, rot);
              ctx.fillStyle = c.gold ? gold : c.col; ctx.fill();
              ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.stroke();
              ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(x - c.s * 0.3, y - z - c.s * 0.3, c.s * 0.22, 0, 6.283); ctx.fill();
            }
          },
        };
      },
    },
    preview,
  };
})());
