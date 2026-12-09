// Counts skin pack: the number of uses left, made as a physical mark on the tile (see skins-src/SKINS.md).
// Each count is baked once per (style, number, ink) into a small lit sprite by the same field-and-light method as the
// letters pack (height field, normals, one window light from the upper left), cached as a blob URL, and placed as
// <image class="upright cnt">. The tile shows through wherever the mark leaves it bare.
defSkins((() => {
  /* ---------- light, noise, small maths ---------- */
  const nrm = (v) => { const m = Math.hypot(v[0], v[1], v[2]); return [v[0] / m, v[1] / m, v[2] / m]; };
  const LG = nrm([-0.55, -0.68, 0.84]), HV = nrm([LG[0], LG[1], LG[2] + 1]), LZ = LG[2];
  const h2 = (x, y, s) => { let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const fbm = (x, y, s, o = 3) => { let t = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { t += vn(x, y, s + i * 17) * a; n += a; x *= 2.03; y *= 2.03; a *= 0.5; } return t / n; };
  const rngOf = (seed) => { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hs = (...a) => { let h = 2166136261; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h >>> 0; };
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const f1 = (v) => Math.round(v * 100) / 100;

  /* ---------- colour ---------- */
  let CCX = null; const rgbMemo = new Map();
  function rgbOf(c) {
    let v = rgbMemo.get(c); if (v) return v;
    let s = String(c || '#000').trim();
    if (!/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(s)) { if (!CCX) CCX = document.createElement('canvas').getContext('2d'); CCX.fillStyle = '#000'; CCX.fillStyle = s; s = CCX.fillStyle; }
    if (s[0] === '#') { if (s.length === 4) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]; const n = parseInt(s.slice(1, 7), 16); v = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
    else { const m = s.match(/[\d.]+/g) || [0, 0, 0]; v = [m[0] / 255, m[1] / 255, m[2] / 255]; }
    rgbMemo.set(c, v); return v;
  }
  const lumOf = (c) => c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);

  /* ---------- canvas, fields ---------- */
  let SCV = null, SX = null;
  const scratch = (w, h) => { if (!SCV) { SCV = document.createElement('canvas'); SX = SCV.getContext('2d', { willReadFrequently: true }); } if (SCV.width !== w || SCV.height !== h) { SCV.width = w; SCV.height = h; } SX.setTransform(1, 0, 0, 1, 0, 0); SX.globalAlpha = 1; SX.globalCompositeOperation = 'source-over'; SX.clearRect(0, 0, w, h); return SX; };
  const alphaOf = (x, w, h) => { const d = x.getImageData(0, 0, w, h).data, a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255; return a; };
  const INF = 1e20;
  function edt1(f, n, d, v, z) {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[r]; }
  }
  // Euclidean distance (px) from each pixel to the nearest pixel whose "in" state is `to`
  function edt(a, w, h, to) {
    const g = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    for (let i = 0; i < g.length; i++) g[i] = (a[i] >= 0.5) === to ? 0 : INF;
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, h, d, v, z); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    const o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, w, d, v, z); for (let x = 0; x < w; x++) o[y * w + x] = Math.sqrt(d[x]); }
    return o;
  }
  // signed distance (px): + inside, − outside, sub-pixel at the edge from coverage
  function sdf(a, w, h) {
    const di = edt(a, w, h, false), dn = edt(a, w, h, true), sd = new Float32Array(w * h);
    for (let i = 0; i < sd.length; i++) { let s = a[i] >= 0.5 ? di[i] - 0.5 : 0.5 - dn[i]; if (s > -0.51 && s < 0.51) s = a[i] - 0.5; sd[i] = s; }
    return sd;
  }
  function blur(src, w, h, r) {
    r = Math.max(1, Math.round(r)); const t = new Float32Array(w * h), o = Float32Array.from(src), k = 1 / (2 * r + 1);
    for (let p = 0; p < 3; p++) {
      for (let y = 0; y < h; y++) { const b = y * w; let acc = 0; for (let x = 0; x < r && x < w; x++) acc += o[b + x]; for (let x = 0; x < w; x++) { if (x + r < w) acc += o[b + x + r]; t[b + x] = acc * k; if (x - r >= 0) acc -= o[b + x - r]; } }
      for (let x = 0; x < w; x++) { let acc = 0; for (let y = 0; y < r && y < h; y++) acc += t[y * w + x]; for (let y = 0; y < h; y++) { if (y + r < h) acc += t[(y + r) * w + x]; o[y * w + x] = acc * k; if (y - r >= 0) acc -= t[(y - r) * w + x]; } }
    }
    return o;
  }
  const shift = (a, w, h, dx, dy) => { dx = Math.round(dx); dy = Math.round(dy); const o = new Float32Array(w * h); for (let y = 0; y < h; y++) { const sy = y - dy; if (sy < 0 || sy >= h) continue; for (let x = 0; x < w; x++) { const sx = x - dx; if (sx >= 0 && sx < w) o[y * w + x] = a[sy * w + sx]; } } return o; };
  // surface normals of a height field (px), as n·L (lam) and n·H (nh, for specular)
  function lit(hf, w, h) {
    const lam = new Float32Array(w * h), nh = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, gx = (hf[x < w - 1 ? i + 1 : i] - hf[x > 0 ? i - 1 : i]) * 0.5, gy = (hf[y < h - 1 ? i + w : i] - hf[y > 0 ? i - w : i]) * 0.5, m = Math.hypot(gx, gy, 1);
      lam[i] = (-gx * LG[0] - gy * LG[1] + LG[2]) / m; nh[i] = (-gx * HV[0] - gy * HV[1] + HV[2]) / m;
    }
    return { lam, nh };
  }
  const blobOf = (c) => { const s = c.toDataURL('image/png'); try { const b = atob(s.slice(s.indexOf(',') + 1)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return URL.createObjectURL(new Blob([u], { type: 'image/png' })); } catch (e) { return s; } };
  // composite the process's fields over a transparent sprite: tile shading (ov: − black, + white), then the ink
  // (alpha ia, colour = ink × df), then a specular glint (sp) in spc
  function compose(w, h, F, ink, spc) {
    const x = scratch(w, h), im = x.createImageData(w, h), d = im.data, { ov, ia, df, sp, mx } = F, S = spc || [1, 1, 1], M = F.mc || ink;
    for (let i = 0, n = w * h; i < n; i++) {
      let R = 0, G = 0, B = 0, A = 0;
      const o = ov ? ov[i] : 0; if (o < 0) A = -o; else if (o > 0) { R = G = B = A = o; }
      const a = ia ? ia[i] : 0;
      if (a > 0) { const k = df ? df[i] : 1, q = mx ? mx[i] : 0, c0 = ink[0] + (M[0] - ink[0]) * q, c1 = ink[1] + (M[1] - ink[1]) * q, c2 = ink[2] + (M[2] - ink[2]) * q; R = Math.min(1, c0 * k) * a + R * (1 - a); G = Math.min(1, c1 * k) * a + G * (1 - a); B = Math.min(1, c2 * k) * a + B * (1 - a); A = a + A * (1 - a); }
      const s = sp ? sp[i] : 0;
      if (s > 0) { R = S[0] * s + R * (1 - s); G = S[1] * s + G * (1 - s); B = S[2] * s + B * (1 - s); A = s + A * (1 - s); }
      if (A > 0.002) { const j = i * 4; d[j] = R / A * 255; d[j + 1] = G / A * 255; d[j + 2] = B / A * 255; d[j + 3] = A * 255; }
    }
    return cropOut(x, im, w, h);
  }
  // encode only the part of the sprite that has anything in it; returns { url, x0, y0, x1, y1 } as fractions of the box
  function cropOut(x, im, w, h) {
    const d = im.data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (d[(y * w + xx) * 4 + 3] > 1) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(w - 1, x1 + 1); y1 = Math.min(h - 1, y1 + 1);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1; x.canvas.width = cw; x.canvas.height = ch; x.putImageData(im, -x0, -y0);
    return { url: blobOf(x.canvas), x0: x0 / w, y0: y0 / h, x1: (x1 + 1) / w, y1: (y1 + 1) / h };
  }
  // a cropped sprite in board units: its size, and its centre's offset from the box centre
  const boxed = (c, BW, BH) => ({ url: c.url, w: BW * (c.x1 - c.x0), h: BH * (c.y1 - c.y0), dx: BW * ((c.x0 + c.x1) / 2 - 0.5), dy: BH * ((c.y0 + c.y1) / 2 - 0.5) });

  /* ---------- fonts: bake only once the real face is in ---------- */
  const fontsIn = new Set();
  function fontReady(fam, wt, ch) {
    const k = wt + ' ' + fam; if (fontsIn.has(k)) return true;
    try {
      if (!document.fonts.check(`${wt} 40px "${fam}"`, ch || 'A')) return false;
      let ok = false; document.fonts.forEach((f) => { if (f.status === 'loaded' && f.family.replace(/["']/g, '') === fam) ok = true; });
      if (ok) fontsIn.add(k); return ok;
    } catch (e) { return true; }
  }
  // letters drawn as plain text while their face loads are swapped for the baked sprite when it arrives
  const waiting = []; let polling = 0;
  function later(el, fam, wt, ch, make) {
    waiting.push({ el, fam, wt, ch, make });
    try { document.fonts.load(`${wt} 40px "${fam}"`, ch).catch(() => {}); } catch (e) {}
    if (polling) return; polling = 1; let n = 0;
    const tick = () => {
      for (let i = waiting.length - 1; i >= 0; i--) { const w = waiting[i]; if (!w.el.isConnected) { waiting.splice(i, 1); continue; } if (fontReady(w.fam, w.wt, w.ch)) { waiting.splice(i, 1); try { w.el.replaceWith(w.make()); } catch (e) {} } }
      if (waiting.length && ++n < 60) setTimeout(tick, 250); else polling = 0;
    };
    setTimeout(tick, 120);
  }


  /* ---------- counts: sprites at 4 px per unit, centred under the letter ---------- */
  const SC = 4, CY = 29, sprites = new Map(), firstUse = {};
  const field = (BW, BH) => ({ w: BW * SC, h: BH * SC, n: BW * SC * BH * SC });
  const keep = (id, key, t0, make) => { let s = sprites.get(key); if (s) return s; s = make(); sprites.set(key, s); firstUse[id] = (firstUse[id] || 0) + performance.now() - t0; return s; };
  const modeOf = (tc) => (lumOf(rgbOf(tc)) > 0.4 ? 'L' : 'D');
  function place(H, s, x, y) { return H.mk('image', { href: s.url, x: f1(x + s.dx - s.w / 2), y: f1(y + s.dy - s.h / 2), width: f1(s.w), height: f1(s.h), class: 'upright cnt', style: 'opacity:1', 'pointer-events': 'none' }); }
  // text masks (canvas text at SC), for the numerals and the label
  function textMask(str, css, size, BW, BH, opt = {}) {
    const { w, h } = field(BW, BH), x = scratch(w, h);
    x.font = css.replace('%', (size * SC).toFixed(1) + 'px'); x.textBaseline = 'alphabetic'; x.fillStyle = '#000';
    const sp = (opt.sp || 0) * SC, sx = opt.sx || 1, ws = [...str].map((c) => x.measureText(c).width * sx), tw = ws.reduce((a, b) => a + b, 0) + sp * (str.length - 1);
    let cx = w / 2 - tw / 2; const by = h / 2 + (opt.base || 0) * SC;
    x.save(); if (opt.rot) { x.translate(w / 2, h / 2); x.rotate(opt.rot); x.translate(-w / 2, -h / 2); }
    [...str].forEach((c, i) => { x.save(); x.translate(cx, by); x.scale(sx, 1); x.fillText(c, 0, 0); x.restore(); cx += ws[i] + sp; });
    x.restore(); return { a: alphaOf(x, w, h), tw: tw / SC };
  }

  /* ---------- Dice Pips: drilled dimples, painted ---------- */
  // each pip is a spherical dimple drilled into the tile and filled with gloss paint; the rim shades the upper-left
  // of the dish, the lower-right of the dish takes the light and a small mirror glint. 1–6 are die faces; 7–12 are a
  // six beside the rest, as a pair of dice
  const FACE = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  function pipsSprite(n, tc) {
    n = Math.max(1, Math.min(12, n | 0));
    return keep('pips', 'P|' + n + '|' + tc, performance.now(), () => {
      const BW = 46, BH = 22, { w, h } = field(BW, BH), p = 5.9 * SC, rp = 2.85 * SC, dep = 1.2 * SC, ink = rgbOf(tc), m = modeOf(tc);
      const faces = n <= 6 ? [[n, 0]] : [[6, -11.2], [n - 6, 11.2]], C = [];
      for (const [f, fx] of faces) for (const [a, b] of FACE[f]) C.push([w / 2 + fx * SC + a * p, h / 2 + b * p]);
      const hf = new Float32Array(w * h), cov = new Float32Array(w * h), paint = new Float32Array(w * h);
      for (const [cx, cy] of C) for (let y = Math.floor(cy - rp - 2); y <= cy + rp + 2; y++) for (let x = Math.floor(cx - rp - 2); x <= cx + rp + 2; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue; const i = y * w + x, rho = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (rho < rp) hf[i] = -dep * (1 - (rho / rp) ** 2);
        cov[i] = Math.max(cov[i], sm(rp + 0.7, rp - 0.7, rho)); paint[i] = Math.max(paint[i], sm(rp * 0.9 + 0.6, rp * 0.9 - 0.6, rho));
      }
      const { lam, nh } = lit(hf, w, h), ov = new Float32Array(w * h), ia = new Float32Array(w * h), df = new Float32Array(w * h), sp = new Float32Array(w * h);
      const lx = -LG[0] / Math.hypot(LG[0], LG[1]), ly = -LG[1] / Math.hypot(LG[0], LG[1]), tanE = LZ / Math.hypot(LG[0], LG[1]);
      for (let i = 0; i < w * h; i++) {
        if (cov[i] <= 0) continue; const x = i % w, y = (i / w) | 0;
        let sh = 0; for (let s = 1; s <= 8; s++) { const d = s * rp * 0.18, xx = Math.round(x - lx * d), yy = Math.round(y - ly * d); if (xx < 0 || yy < 0 || xx >= w || yy >= h) break; if (hf[yy * w + xx] > hf[i] + d * tanE) { sh = 1; break; } }
        const L = lam[i] / LZ; ov[i] = cl((L - 1) * 1.1 - sh * 0.35, -0.6, 0.4) * cov[i] * (1 - paint[i]);
        ia[i] = paint[i]; df[i] = (m === 'D' ? 0.56 + 0.3 * cl(L, 0, 1.3) : 0.72 + 0.4 * cl(L, 0, 1.3)) * (1 - 0.38 * sh);
        sp[i] = paint[i] * (1 - sh) * ((m === 'D' ? 0.5 : 0.75) * Math.pow(Math.max(0, nh[i]), 28) + (m === 'D' ? 0.06 : 0.05) * cl(L - 1, 0, 1));
      }
      return boxed(compose(w, h, { ov, ia, df, sp }, ink), BW, BH);
    });
  }

  /* ---------- Roman: V-cut numerals, painted in the groove ---------- */
  // a letter-cutter's V-cut in the face of the tile: two walls meeting at the stroke's centre line, the lower-right
  // wall lit and the upper-left in shade; the groove is painted, as a gilder or sign-cutter would
  const ROMAN = (n) => { let s = ''; for (const [v, r] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; } return s; };
  function romanSprite(n, tc) {
    return keep('roman', 'R|' + n + '|' + tc, performance.now(), () => {
      const BW = 50, BH = 18, { w, h } = field(BW, BH), ink = rgbOf(tc), m = modeOf(tc), seed = hs('roman', n);
      const { a } = textMask(ROMAN(n), '400 % "DM Serif Display", Georgia, serif', 16, BW, BH, { sp: 0.9, base: 5.4 }), sd = sdf(a, w, h), hf = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) if (sd[i] > 0) { const x = i % w, y = (i / w) | 0; hf[i] = -(sd[i] + (fbm(x / (0.4 * SC), y / (0.4 * SC), seed, 2) - 0.5) * 0.25 * SC) * 1.05; }
      const { lam, nh } = lit(hf, w, h), ov = new Float32Array(w * h), ia = new Float32Array(w * h), df = new Float32Array(w * h), sp = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const s = sd[i] / SC; if (s < -0.8) continue;
        const cov = sm(-0.12, 0.12, s), L = lam[i] / LZ;
        ov[i] = s < 0 ? -0.22 * (1 - sm(0, 0.35, -s)) : 0;   // the arris, a hair darker where the chisel bruised it
        ia[i] = cov; df[i] = m === 'L' ? 0.5 + 0.55 * cl(L, 0, 1.3) : 1 + 0.2 * (L - 1);
        sp[i] = cov * (m === 'D' ? cl(0.42 * (L - 0.75)) + 0.15 * Math.pow(Math.max(0, nh[i]), 20) : 0.2 * Math.pow(Math.max(0, nh[i]), 20));
      }
      return boxed(compose(w, h, { ov, ia, df, sp }, ink), BW, BH);
    });
  }

  /* ---------- Tally Marks: chalk on dark tiles, graphite on pale ---------- */
  // strokes made by hand: each leans and bows a little, starts heavy and lifts off. Chalk catches only the tops of
  // the surface's tooth and leaves a little dust; graphite fills more of it and has a cold metallic sheen
  function tallySprite(n, tc, v) {
    return keep('tally', 'T|' + n + '|' + tc + '|' + v, performance.now(), () => {
      const BW = 56, BH = 20, { w, h } = field(BW, BH), ink = rgbOf(tc), m = modeOf(tc), r = rngOf(hs('tally', n, v, m)), seed = r() * 1e6 | 0;
      const groups = Math.ceil(n / 5), pitch = 17.2, x0 = BW / 2 - ((groups - 1) * pitch) / 2, S = [];
      for (let gi = 0; gi < groups; gi++) {
        const inG = Math.min(5, n - gi * 5), gx = x0 + gi * pitch - 5.1 + (r() - 0.5) * 0.6;
        for (let k = 0; k < Math.min(4, inG); k++) { const lean = (r() - 0.5) * 0.14 + 0.04, x = gx + k * 3.4 + (r() - 0.5) * 0.5, y0 = BH / 2 - 5.6 + (r() - 0.5) * 1.1, y1 = BH / 2 + 5.6 + (r() - 0.5) * 1.1; S.push([x + lean * 6, y0, x - lean * 6, y1, (r() - 0.5) * 0.7]); }
        if (inG === 5) S.push([gx - 2.2, BH / 2 + 3.6 + (r() - 0.5), gx + 3 * 3.4 + 2.4, BH / 2 - 3.4 + (r() - 0.5), (r() - 0.5) * 0.8]);
      }
      const hw = (m === 'L' ? 1.0 : 0.78) * SC, P = new Float32Array(w * h);
      for (const [ax, ay, bx, by, bow] of S) {
        const Ax = ax * SC, Ay = ay * SC, Bx = bx * SC, By = by * SC, dx = Bx - Ax, dy = By - Ay, L2 = dx * dx + dy * dy, Ln = Math.sqrt(L2), nx = -dy / Ln, ny = dx / Ln;
        for (let y = Math.max(0, Math.floor(Math.min(Ay, By) - 3 * SC)); y < Math.min(h, Math.ceil(Math.max(Ay, By) + 3 * SC)); y++) for (let x = Math.max(0, Math.floor(Math.min(Ax, Bx) - 3 * SC)); x < Math.min(w, Math.ceil(Math.max(Ax, Bx) + 3 * SC)); x++) {
          const tu = ((x - Ax) * dx + (y - Ay) * dy) / L2, t = cl(tu), bw = bow * SC * 4 * t * (1 - t), q = (x - Ax - t * dx) * nx + (y - Ay - t * dy) * ny - bw;
          const ends = sm(-0.035, 0.05, tu) * sm(1.035, 0.92, tu), press = (1 - 0.35 * t) * ends, pr = Math.max(0, 1 - (q / hw) ** 2) * press, i = y * w + x;
          if (pr > P[i]) P[i] = pr;
        }
      }
      const ia = new Float32Array(w * h), sp = new Float32Array(w * h), ov = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, p = P[i]; if (p <= 0) continue;
        const tooth = fbm(x / (0.3 * SC), y / (0.3 * SC), seed, 2) * 0.7 + h2(x, y, seed) * 0.3;
        if (m === 'L') { ia[i] = cl(sm(0.2, 0.5, p * 0.95 - (tooth - 0.5) * 0.75) * 0.97 + p * 0.06); ov[i] = 0.07 * sm(0, 0.3, p); }
        else { ia[i] = cl(sm(0.08, 0.32, p - (tooth - 0.5) * 0.4) * 0.94); sp[i] = ia[i] * (0.22 + 0.12 * vn(x / (2 * SC), y / (2 * SC), seed + 3)); }
      }
      return boxed(compose(w, h, { ov, ia, sp }, m === 'L' ? ink.map((c) => c * 0.97) : ink.map((c) => c * 0.8 + 0.06), m === 'D' ? [0.78, 0.8, 0.86] : null), BW, BH);
    });
  }

  /* ---------- Spelled Out: an embossed label-maker tape ---------- */
  // glossy coloured vinyl tape, each letter punched up from behind so the stretched plastic whitens; the tape takes
  // a deep shade of the tile's own hue, so it reads on every tile, and sits a fraction proud, casting a shadow
  const NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
  function tapeOf(bg) {
    const [r, g, b] = rgbOf(bg), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2, s = d < 0.01 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (s < 0.14 || d < 0.06) return [0.11, 0.115, 0.125];
    let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh = (hh * 60 + 360) % 360;
    const S = 0.62, L = hh > 40 && hh < 75 ? 0.2 : 0.26, C = (1 - Math.abs(2 * L - 1)) * S, X = C * (1 - Math.abs((hh / 60) % 2 - 1)), M = L - C / 2;
    const [a, bb, c] = hh < 60 ? [C, X, 0] : hh < 120 ? [X, C, 0] : hh < 180 ? [0, C, X] : hh < 240 ? [0, X, C] : hh < 300 ? [X, 0, C] : [C, 0, X];
    return [a + M, bb + M, c + M];
  }
  function wordsSprite(n, bg, v) {
    const tape = tapeOf(bg), key = 'W|' + n + '|' + tape.map((c) => c.toFixed(2)) + '|' + v;
    return keep('words', key, performance.now(), () => {
      const BW = 52, BH = 18, { w, h } = field(BW, BH), r = rngOf(hs('dymo', n, v)), rot = (r() - 0.5) * 0.05, word = (NUMW[n] || String(n)).toUpperCase();
      const T = textMask(word, '600 % Inter, system-ui, sans-serif', 8.3, BW, BH, { sp: 0.6, sx: 0.8, base: 3, rot }), tw = Math.min(BW - 2, T.tw + 6), th = 10.8;
      const x = scratch(w, h); x.translate(w / 2, h / 2); x.rotate(rot); x.beginPath(); const rx = tw * SC / 2, ry = th * SC / 2, k = 0.7 * SC;
      x.moveTo(-rx + k, -ry); x.lineTo(rx - k, -ry); x.quadraticCurveTo(rx, -ry, rx, -ry + k); x.lineTo(rx, ry - k); x.quadraticCurveTo(rx, ry, rx - k, ry); x.lineTo(-rx + k, ry); x.quadraticCurveTo(-rx, ry, -rx, ry - k); x.lineTo(-rx, -ry + k); x.quadraticCurveTo(-rx, -ry, -rx + k, -ry); x.fillStyle = '#000'; x.fill();
      const A = alphaOf(x, w, h), sdA = sdf(A, w, h), sdT = sdf(T.a, w, h), hf = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) hf[i] = sm(0, 0.8 * SC, sdA[i]) * 0.4 * SC + sm(-0.25 * SC, 0.3 * SC, sdT[i]) * 0.42 * SC * A[i];
      const { lam, nh } = lit(hf, w, h), SH = blur(shift(A, w, h, 0.55 * SC, 0.75 * SC), w, h, 0.55 * SC), ov = new Float32Array(w * h), ia = new Float32Array(w * h), df = new Float32Array(w * h), sp = new Float32Array(w * h), mx = new Float32Array(w * h);
      const ca = Math.cos(rot), sa = Math.sin(rot);
      for (let i = 0; i < w * h; i++) {
        ov[i] = -0.42 * SH[i] * (1 - A[i]); if (A[i] <= 0) continue;
        const xx = i % w - w / 2, yy = ((i / w) | 0) - h / 2, py = (-xx * sa + yy * ca) / (ry), L = lam[i] / LZ, lt = sm(-0.3 * SC, 0.25 * SC, sdT[i]);
        ia[i] = A[i]; mx[i] = lt * (0.86 - 0.18 * sm(0.1 * SC, 0.6 * SC, sdT[i]) * 0); df[i] = (0.85 + 0.35 * (L - 1)) * (lt > 0.5 ? 1 : 1.04 - 0.08 * py);
        sp[i] = A[i] * cl(0.5 * Math.pow(Math.max(0, nh[i]), 45) + 0.16 * sm(-0.55, -0.9, py) * (1 - lt) + 0.05 * (1 - lt));
      }
      return boxed(compose(w, h, { ov, ia, df, sp, mx, mc: [0.95, 0.95, 0.93] }, tape), BW, BH);
    });
  }

  /* ---------- Binary: a row of punched paper tape ---------- */
  // one frame of five-hole tape torn off and laid on the tile: four data channels across the tape (a hole is 1)
  // and the small sprocket hole between the second and third. The tile shows through every hole, so the tape is
  // dark on a pale tile and buff on a dark one; the tape's edge casts a thin crescent of shadow into each hole
  function binarySprite(n, tc, v) {
    n = Math.max(0, Math.min(15, n | 0));
    return keep('binary', 'B|' + n + '|' + tc + '|' + v, performance.now(), () => {
      const BW = 40, BH = 22, { w, h } = field(BW, BH), m = modeOf(tc), r = rngOf(hs('tape', n, v, m)), seed = r() * 1e6 | 0, rot = (r() - 0.5) * 0.07;
      const p = 5.7, hd = 2.15, sk = 1.0, tw = 5 * p + 2.4, th = 14, bits = n.toString(2).padStart(4, '0').slice(-4);
      const paper = m === 'L' ? [0.93, 0.88, 0.75] : [0.17, 0.18, 0.21], ca = Math.cos(rot), sa = Math.sin(rot);
      // channel x positions (units, tape coords): data 0,1 | sprocket | data 2,3
      const cxs = [-2 * p, -p, p, 2 * p], holes = [];
      bits.split('').forEach((b, k) => { if (b === '1') holes.push([cxs[k], 0, hd]); });
      for (const yy of [-p, 0, p]) holes.push([0, yy, sk]);
      const tapeAt = (px, py, tear) => { if (Math.abs(px) > tw / 2) return 0; const e = th / 2 + (tear - 0.5) * 1.3; if (Math.abs(py) > e) return 0; for (const [hx, hy, hr] of holes) if ((px - hx) ** 2 + (py - hy) ** 2 < hr * hr) return 0; return 1; };
      const ia = new Float32Array(w * h), ov = new Float32Array(w * h), df = new Float32Array(w * h), A = new Float32Array(w * h);
      const lx = -LG[0] * 0.42, ly = -LG[1] * 0.42;   // shadow offset (units): the tape lies a little proud of the tile
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, X = (x + 0.5 - w / 2) / SC, Y = (y + 0.5 - h / 2) / SC, px = X * ca + Y * sa, py = -X * sa + Y * ca;
        const tear = fbm(px * 1.6, Math.sign(py) * 3, seed, 3);
        let c = 0; for (let s = 0; s < 4; s++) c += tapeAt(px + ((s & 1) - 0.5) * 0.5 / SC, py + ((s >> 1) - 0.5) * 0.5 / SC, tear); c /= 4;
        A[i] = c; if (c > 0) { ia[i] = c; const fib = fbm(px * 3, py * 3, seed + 2, 3), edge = Math.min(tw / 2 - Math.abs(px), th / 2 - Math.abs(py)); df[i] = (0.94 + 0.12 * (fib - 0.5)) * (1 - 0.06 * cl(1 - edge)) * (1 + 0.04 * (py < 0 ? 1 : -1) * (m === 'L' ? 1 : 2)); }
        if (c < 1) { const sx = px - lx * Math.cos(rot) - ly * Math.sin(rot), sy = py + lx * Math.sin(rot) - ly * Math.cos(rot), s2 = tapeAt(sx, sy, fbm(sx * 1.6, Math.sign(sy) * 3, seed, 3)); ov[i] = -0.5 * s2 * (1 - c); }
      }
      const o2 = blur(ov, w, h, 0.25 * SC); for (let i = 0; i < w * h; i++) ov[i] = o2[i] * (1 - A[i]);
      return boxed(compose(w, h, { ov, ia, df }, paper), BW, BH);
    });
  }

  /* ---------- items ---------- */
  const at = (t) => [t.x, t.y + CY];
  const vOf = (t, k) => hs(t.i, Math.round(t.x), Math.round(t.y)) % k;
  const items = {
    pips: { counts: { count(g, t, H) { const [x, y] = at(t); g.append(place(H, pipsSprite(t.n, t.tc), x, y - 1)); } } },
    tally: { counts: { count(g, t, H) { const [x, y] = at(t); g.append(place(H, tallySprite(t.n, t.tc, vOf(t, 3)), x, y)); } } },
    words: { counts: { count(g, t, H) {
      const [x, y] = at(t), make = () => place(H, wordsSprite(t.n, t.bg || t.fill, vOf(t, 3)), x, y);
      if (fontReady('Inter', 600, 'E')) { g.append(make()); return; }
      const e = H.mk('text', { x, y: y + 2.7, class: 'cnt', fill: t.tc, style: 'font-size:11.5px;letter-spacing:.02em;opacity:1' }); e.textContent = NUMW[t.n] || String(t.n); g.append(e); later(e, 'Inter', 600, 'E', make);
    } } },
    binary: { counts: { count(g, t, H) { const [x, y] = at(t); g.append(place(H, binarySprite(t.n, t.tc, vOf(t, 3)), x, y)); } } },
    roman: { counts: { count(g, t, H) {
      const [x, y] = at(t), make = () => place(H, romanSprite(t.n, t.tc), x, y);
      if (fontReady('DM Serif Display', 400, 'X')) { g.append(make()); return; }
      const e = H.mk('text', { x, y: y + 2.4, class: 'cnt', fill: t.tc, style: 'font-family:"DM Serif Display",Georgia,serif;font-size:16px;letter-spacing:.9px;opacity:1' }); e.textContent = ROMAN(t.n); g.append(e); later(e, 'DM Serif Display', 400, 'X', make);
    } } },
  };
  // panel previews: the foot of a tile, close up
  const PV = { pips: ['#e8553f', 5], roman: ['#4b8fc7', 4], tally: ['#7a5cb8', 7], words: ['#f4b740', 3], binary: ['#4fae9f', 5] };
  for (const id in items) items[id].preview = (H) => {
    const [fill, n] = PV[id], tc = lumOf(rgbOf(fill)) > 0.36 ? '#1d1c1a' : '#fff', g = H.mk('g', {});
    g.append(H.mk('polygon', { points: H.hexPts(0, -29, 47), fill, stroke: fill, 'stroke-width': 3, 'stroke-linejoin': 'round' }));
    try { items[id].counts.count(g, { i: 2, x: 0, y: -29, n, idx: Math.min(n, 9) - 1, fill, tc, bg: fill, letter: 'A', sel: false, blind: false, rot: 0 }, H); } catch (e) {}
    for (const e of g.querySelectorAll('image')) e.removeAttribute('class');
    return `<svg viewBox="-20 -11.5 40 30" xmlns="http://www.w3.org/2000/svg">${g.innerHTML}</svg>`;
  };
  return { k: 'counts', fonts: ['DM Serif Display'], build(H) { this.cost = firstUse; }, items };
})());
