// Letters skin pack: the classic typefaces kept, each put onto the tile by its own physical process.
// Every letter is baked once per (style, glyph, ink colour) into a small lit sprite: the glyph is rasterised, a signed
// distance field and the process's own height / ink-thickness fields are built from it, then lit by the one window
// light (upper left). The tile shows through wherever the process leaves it bare. Sprites are cached as blob URLs and
// placed as <image class="upright let">; until a typeface has arrived the letter is plain SVG text in that face.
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

  /* ---------- glyph preparation ---------- */
  // a glyph rasterised at SC px per board unit into a BW×BH-unit box, its em centre at the box centre
  function glyph(ch, css, size, BW, BH, SC, dx = 0, dy = 0) {
    const w = Math.round(BW * SC), h = Math.round(BH * SC), x = scratch(w, h);
    x.font = css.replace('%', (size * SC).toFixed(1) + 'px'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000';
    x.fillText(ch, w / 2 + dx * SC, h / 2 + dy * SC);
    const a = alphaOf(x, w, h), sd = sdf(a, w, h);
    let top = h, bot = 0, lef = w, rig = 0; for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (a[y * w + xx] > 0.5) { if (y < top) top = y; if (y > bot) bot = y; if (xx < lef) lef = xx; if (xx > rig) rig = xx; }
    if (top > bot) { top = h / 2 - 1; bot = h / 2 + 1; lef = w / 2 - 1; rig = w / 2 + 1; }
    return { w, h, a, sd, u: SC, cx: w / 2, cy: h / 2, top, bot, lef, rig };
  }
  const each = (G, pad, fn) => { const { w, h } = G, x0 = Math.max(0, G.lef - pad), x1 = Math.min(w - 1, G.rig + pad), y0 = Math.max(0, G.top - pad), y1 = Math.min(h - 1, G.bot + pad); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fn(x, y, y * w + x); };
  const arr = (G) => new Float32Array(G.w * G.h);

  /* ---------- the processes ---------- */
  // each returns fields { ov, ia, df, sp, spc } for compose(); m is 'L' (pale ink on a dark tile) or 'D' (dark ink)
  const PROC = {
    // screen-printed puff ink: the print swells into a soft matte dome with a foamy skin, casting a little shadow
    puff(G, m, r) {
      const { w, h, a, sd, u } = G, R0 = 1.45 * u, hf = arr(G), seed = r() * 1e6 | 0;
      each(G, 2, (x, y, i) => { if (sd[i] > -1) { const t = Math.min(Math.max(sd[i], 0) / R0, 1); hf[i] = (Math.sqrt(1 - (1 - t) * (1 - t)) * 0.95 * R0 + (fbm(x / (0.28 * u), y / (0.28 * u), seed, 2) - 0.5) * 0.1 * u) * a[i]; } });
      const { lam, nh } = lit(blur(hf, w, h, 1), w, h), S = blur(shift(a, w, h, 0.75 * u, 0.95 * u), w, h, 0.6 * u), ia = arr(G), df = arr(G), sp = arr(G), ov = arr(G);
      for (let i = 0; i < ia.length; i++) {
        ov[i] = -0.36 * S[i] * (1 - a[i]); if (a[i] <= 0) continue;
        ia[i] = a[i]; df[i] = 0.5 + 0.5 * cl(lam[i] / LZ, 0, 1.2) + (m === 'D' ? 0.05 : 0); sp[i] = (m === 'D' ? 0.24 : 0.1) * Math.pow(Math.max(0, nh[i]), 7) * a[i];
      }
      return { ov, ia, df, sp };
    },
    // cloth-bound book cover: the type is hot-stamped with foil, which debosses it; the board pillows round the bite
    foil(G, m, r) {
      const { w, h, a, sd, u } = G, D = 1.0 * u, hf = arr(G), seed = r() * 1e6 | 0;
      each(G, 3 * u, (x, y, i) => { const s = sd[i]; hf[i] = s > 0 ? -D * sm(0, 0.42 * u, s) + (fbm(x / (0.5 * u), y / (0.5 * u), seed, 2) - 0.5) * 0.18 * u : -D * 0.3 * Math.exp(s / (0.55 * u)); });
      const { lam, nh } = lit(hf, w, h), ia = arr(G), df = arr(G), sp = arr(G), ov = arr(G), span = Math.max(G.rig - G.lef, G.bot - G.top) + 1;
      each(G, 3 * u, (x, y, i) => {
        const L = lam[i] / LZ - 1; ov[i] = cl(L * 1.2, -0.4, 0.3) * (1 - a[i]); if (a[i] <= 0) return;
        const g = cl(0.5 + ((G.cx - x) + (G.cy - y) * 0.8) / (1.6 * span)), fl = (fbm(x / (0.9 * u), y / (0.9 * u), seed + 3, 2) - 0.5) * 0.35, pk = Math.pow(Math.max(0, nh[i]), 50);
        ia[i] = a[i];
        if (m === 'L') { df[i] = 0.6 + 0.42 * g + 0.6 * L + fl * 0.2; sp[i] = cl(0.55 * pk + 0.32 * sm(0.6, 0.92, g + fl)) * a[i]; }
        else { df[i] = 1; sp[i] = cl(0.5 * pk + 0.2 * sm(0.55, 0.95, g + fl) + cl(0.5 * L)) * a[i]; }
      });
      return { ov, ia, df, sp };
    },
    // a type slug struck through a woven ribbon: the weave prints into the ink, the strike lands heavier on one side,
    // and ink wicks a hair into the paper fibre
    ribbon(G, m, r) {
      const { a, sd, u } = G, ia = arr(G), th = r() * 6.283, c = Math.cos(th), s = Math.sin(th), seed = r() * 1e6 | 0, p = 1.05 * u;
      each(G, u, (x, y, i) => {
        const su = sd[i] / u; if (su < -0.9) return;
        const fib = fbm(x / (0.3 * u), y / (0.3 * u), seed, 2) - 0.5, cov = sm(-0.3, 0.16, su + fib * 0.5); if (cov <= 0) return;
        const pr = cl((m === 'L' ? 0.97 : 0.93) + 0.15 * (((x - G.cx) * c + (y - G.cy) * s) / (13 * u)) + (fbm(x / (5 * u), y / (5 * u), seed + 5, 2) - 0.5) * 0.22, m === 'L' ? 0.84 : 0.7, 1);
        const wv = Math.cos(6.283 * x / p + vn(x / (4 * u), y / (4 * u), seed + 9) * 2.4) * Math.cos(6.283 * y / p);
        ia[i] = cl(cov * (pr * (0.9 + 0.1 * wv) + 0.12 * Math.exp(-Math.max(0, su) / 0.3)));
      });
      return { ia };
    },
    // felt-tip marker: a dye film that dries darker at its edges (the coffee-ring flow) and streaks along the nib
    marker(G, m, r) {
      const { a, sd, u } = G, ia = arr(G), sp = arr(G), seed = r() * 1e6 | 0, ang = 0.26, c = Math.cos(ang), s = Math.sin(ang);
      each(G, u, (x, y, i) => {
        const su = sd[i] / u; if (su < -0.8) return;
        const cov = sm(-0.2, 0.12, su + (fbm(x / (0.28 * u), y / (0.28 * u), seed, 2) - 0.5) * 0.3); if (cov <= 0) return;
        const X = x * c - y * s, Y = x * s + y * c, st = vn(X / (0.4 * u), Y / (3.2 * u), seed + 4), ring = Math.exp(-Math.max(0, su) / 0.45);
        ia[i] = cov * (m === 'L' ? 0.92 + 0.08 * ring : 0.78 + 0.22 * ring) * (0.93 + 0.09 * st);
        if (m === 'L') sp[i] = 0;
      });
      return { ia, sp };
    },
    // spray paint through a cut stencil: a crisp core, a soft overspray where the card lifted on one side, flung droplets
    spray(G, m, r) {
      const { w, h, a, sd, u } = G, ia = arr(G), seed = r() * 1e6 | 0, ang = r() * 6.283, ox = Math.round(Math.cos(ang) * 0.55 * u), oy = Math.round(Math.sin(ang) * 0.55 * u);
      const B = shift(blur(a, w, h, 1.05 * u), w, h, ox, oy);
      each(G, 4 * u, (x, y, i) => {
        const su = sd[i] / u, core = sm(-0.1, 0.12, su), gr = h2(x, y, seed);
        const dens = 0.9 + (fbm(x / (0.9 * u), y / (0.9 * u), seed + 2, 2) - 0.5) * 0.16 + (gr - 0.5) * 0.1;
        const halo = Math.max(0, B[i] - core), spr = halo * 0.2 + (gr < halo * 0.5 ? 0.55 : 0);
        const far = core <= 0 && h2(x, y, seed + 7) < 0.012 * Math.exp(su / 1.4) ? 0.55 : 0;
        ia[i] = Math.max(core * dens, spr, far);
      });
      return { ia };
    },
    // wood type on a proof press: ink squashed to a dark rim, side grain and salt where the block took too little,
    // and the bite of the impression lighting the letter's lower-right walls
    wood(G, m, r) {
      const { w, h, a, sd, u } = G, ia = arr(G), df = arr(G), sp = arr(G), hf = arr(G), seed = r() * 1e6 | 0;
      each(G, u, (x, y, i) => { hf[i] = -sm(0, 0.45 * u, sd[i]) * 0.5 * u; });
      const { lam } = lit(hf, w, h);
      each(G, u, (x, y, i) => {
        const su = sd[i] / u, fib = h2(x, y, seed) - 0.5;
        const cov = sm(-0.14, 0.14, su + fib * 0.12);
        const gy = y / u + 1.7 * fbm(x / (9 * u), y / (2.5 * u), seed, 2), gl = sm(0.6, 0.97, Math.sin(gy * 6.283 / 1.5) * 0.5 + 0.5) * sm(0.35, 0.7, fbm(x / (5 * u), y / (1.1 * u), seed + 3, 2));
        const salt = sm(0.66, 0.78, fbm(x / (0.45 * u), y / (0.45 * u), seed + 7, 2)), rim = sm(0.6, 0.12, su);
        let dens = 0.94 - (m === 'L' ? 0.13 : 0.2) * gl - (m === 'L' ? 0.32 : 0.45) * salt; dens += (1 - dens) * rim;
        const sq = su < 0 ? 0.34 * Math.exp(su / 0.16) * (0.7 + fib) : 0;
        ia[i] = Math.max(cov * dens, sq);
        const L = lam[i] / LZ - 1; df[i] = 1 + 0.5 * L; sp[i] = m === 'D' ? cl(0.4 * L) * cov : 0;
      });
      return { ia, df, sp };
    },
    // newsprint comic lettering: the black plate's keyline and Ben-Day shadow printed a hair off register from the fill
    comic(G, m, r) {
      const { w, h, a, sd, u } = G, ia = arr(G), ov = arr(G), seed = r() * 1e6 | 0;
      const SH = blur(shift(a, w, h, 1.5 * u, 1.75 * u), w, h, 1), KS = shift(sd, w, h, -0.35 * u, 0.3 * u), p = 1.15 * u, rr = p * 0.36;
      each(G, 3 * u, (x, y, i) => {
        const su = sd[i] / u, fib = fbm(x / (0.3 * u), y / (0.3 * u), seed, 2) - 0.5;
        const cov = sm(-0.18, 0.14, su + fib * 0.22); ia[i] = cov * (0.95 + (fbm(x / (1.2 * u), y / (1.2 * u), seed + 1, 2) - 0.5) * 0.1);
        const X = (x + y) * 0.7071, Y = (y - x) * 0.7071, dx = ((X % p) + p) % p - p / 2, dy = ((Y % p) + p) % p - p / 2;
        const dot = sm(rr + 0.7, rr - 0.7, Math.hypot(dx, dy)) * cl(SH[i] * 1.3);
        let o = -(m === 'L' ? 0.85 : 0.55) * dot;
        if (m === 'L') { const k = KS[i] / u; o = Math.min(o, -0.92 * sm(-0.62, -0.42, k + fib * 0.1)); }
        ov[i] = o;
      });
      return { ov, ia };
    },
    // deco shop-front letters: cut from metal and inlaid flush in a dark channel, edges bevelled; polished nickel
    // mirrors a sky, a horizon and the floor, blackened bronze only catches warm light on its bevels
    inlay(G, m, r) {
      const { w, h, a, sd, u } = G, hf = arr(G), ia = arr(G), df = arr(G), sp = arr(G), ov = arr(G), top = G.top, H = Math.max(1, G.bot - G.top);
      each(G, u, (x, y, i) => { hf[i] = sm(0, 0.55 * u, sd[i]) * 0.5 * u; });
      const { lam, nh } = lit(hf, w, h);
      each(G, u, (x, y, i) => {
        const su = sd[i] / u; ov[i] = su <= 0 ? -0.66 * (1 - sm(0.3, 0.6, -su)) : 0;
        if (a[i] <= 0) return; ia[i] = a[i];
        const v = (y - top) / H, L = lam[i] / LZ - 1, pk = Math.pow(Math.max(0, nh[i]), 40);
        if (m === 'L') { df[i] = 1.02 - 0.13 * sm(0.05, 0.95, v) + 0.26 * L; sp[i] = cl(0.45 * pk) * a[i]; }
        else { df[i] = 1; sp[i] = cl(0.75 * pk + (v < 0.5 ? 0.13 * (1 - 2 * v) : 0) + cl(0.6 * L)) * a[i]; }
      });
      return { ov, ia, df, sp, spc: m === 'L' ? null : [1, 0.82, 0.55] };
    },
    // a broad-nib pen in iron-gall ink: the ink runs down each downstroke and pools, thick and glossy, where the
    // nib lifts; hairlines stay thin and a little translucent
    pen(G, m, r) {
      const { w, h, a, sd, u } = G, pool = arr(G), seed = r() * 1e6 | 0;
      for (let x = Math.max(0, G.lef - 2); x <= Math.min(w - 1, G.rig + 2); x++) {
        let y = Math.max(0, G.top - 2); const ye = Math.min(h, G.bot + 3);
        while (y < ye) { if (a[y * w + x] < 0.5) { y++; continue; } let y1 = y; while (y1 < ye && a[y1 * w + x] >= 0.5) y1++; const pl = Math.min((y1 - y) * 0.55, 2.3 * u); for (let k = y; k < y1; k++) { const t = (k - (y1 - pl)) / pl; pool[k * w + x] = t > 0 ? t * t : 0; } y = y1; }
      }
      const P = blur(pool, w, h, 0.3 * u), ia = arr(G), hf = arr(G), mx = arr(G);
      each(G, u, (x, y, i) => {
        const su = sd[i] / u, cov = sm(-0.2, 0.14, su + (fbm(x / (0.25 * u), y / (0.25 * u), seed, 2) - 0.5) * 0.25); if (cov <= 0) return;
        const th = 1 + 0.9 * P[i] + 0.3 * Math.exp(-Math.max(0, su) / 0.3) + (fbm(x / (1.5 * u), y / (1.5 * u), seed + 2, 2) - 0.5) * 0.3 - 0.25 * sm(1.2, 0.4, su) * (1 - P[i]);
        ia[i] = cov * (1 - Math.exp(-(m === 'L' ? 2.2 : 1.8) * th)); hf[i] = P[i] * cov * 0.9 * u; mx[i] = m === 'D' ? cl(1.15 - th * 0.75) * 0.75 : 0;
      });
      const { nh } = lit(blur(hf, w, h, 0.3 * u), w, h), sp = arr(G);
      each(G, u, (x, y, i) => { if (ia[i] > 0) sp[i] = (m === 'D' ? 0.6 : 0.3) * Math.pow(Math.max(0, nh[i]), 40) * cl(P[i] * 2) * ia[i]; });
      return { ia, sp, mx, mc: [0.36, 0.25, 0.14] };
    },
    // sign-writer's lettering enamel: each line a glossy bead, levelled round, with a sharp window glint and a shadow
    enamel(G, m, r) {
      const { w, h, a, sd, u } = G, R0 = 0.6 * u, hf = arr(G);
      each(G, 2, (x, y, i) => { if (sd[i] > -1) { const t = Math.min(Math.max(sd[i], 0) / R0, 1); hf[i] = Math.sqrt(1 - (1 - t) * (1 - t)) * 0.8 * R0 * a[i]; } });
      const { lam, nh } = lit(hf, w, h), S = blur(shift(a, w, h, 0.45 * u, 0.55 * u), w, h, 0.35 * u), ia = arr(G), df = arr(G), sp = arr(G), ov = arr(G);
      for (let i = 0; i < ia.length; i++) {
        ov[i] = -0.32 * S[i] * (1 - a[i]); if (a[i] <= 0) continue;
        ia[i] = a[i]; df[i] = 0.62 + 0.38 * cl(lam[i] / LZ, 0, 1.3); sp[i] = cl(0.8 * Math.pow(Math.max(0, nh[i]), 55) + 0.1 * Math.pow(Math.max(0, nh[i]), 6)) * a[i];
      }
      return { ov, ia, df, sp };
    },
  };

  /* ---------- the items ---------- */
  // fam/wt/sz are the classic item's face; BW×BH is the sprite box (units); SC px per unit; vars: strike variants;
  // jit: per-tile tilt (deg) and shift (units), as a real hand or machine would leave
  const ITEMS = {
    whisper: { fam: 'Fredoka', wt: 600, sz: 36, lower: true, proc: 'puff', BW: 54, BH: 54 },
    serif: { fam: 'DM Serif Display', wt: 400, sz: 36, proc: 'foil', BW: 56, BH: 56 },
    type: { fam: 'Special Elite', wt: 400, sz: 34, proc: 'ribbon', BW: 52, BH: 52, vars: 3, jit: [1.4, 0.7] },
    hand: { fam: 'Caveat', wt: 700, sz: 42, proc: 'marker', BW: 56, BH: 58, vars: 2, jit: [3, 0.6] },
    stencil: { fam: 'Stardos Stencil', wt: 700, sz: 36, proc: 'spray', BW: 60, BH: 60, vars: 3, jit: [1.5, 0.4] },
    slab: { fam: 'Alfa Slab One', wt: 400, sz: 31, proc: 'wood', BW: 54, BH: 52, vars: 2, jit: [0.8, 0.3] },
    comic: { fam: 'Bangers', wt: 400, sz: 38, proc: 'comic', BW: 56, BH: 58 },
    deco: { fam: 'Limelight', wt: 400, sz: 32, proc: 'inlay', BW: 56, BH: 54 },
    gothic: { fam: 'UnifrakturMaguntia', wt: 400, sz: 36, proc: 'pen', BW: 54, BH: 56 },
    tube: { fam: 'Monoton', wt: 400, sz: 30, proc: 'enamel', BW: 58, BH: 50, SC: 4 },
  };
  const cssOf = (it) => `${it.wt} % "${it.fam}", serif`;
  const glyphs = new Map(), sprites = new Map();
  let firstUse = {};   // ms spent baking, per item (dev: read from the pack)
  function sprite(id, ch, tc, v) {
    const it = ITEMS[id], ink = rgbOf(tc), m = lumOf(ink) > 0.4 ? 'L' : 'D', key = id + '|' + ch + '|' + v + '|' + tc;
    let s = sprites.get(key); if (s) return s;
    const t0 = performance.now(), SC = it.SC || 3, gk = id + '|' + ch;
    let G = glyphs.get(gk); if (!G) { G = glyph(ch, cssOf(it), it.sz, it.BW, it.BH, SC); glyphs.set(gk, G); }
    const F = PROC[it.proc](G, m, rngOf(hs(id, ch, v, m)));
    s = boxed(compose(G.w, G.h, F, ink, F.spc), it.BW, it.BH);
    sprites.set(key, s); firstUse[id] = (firstUse[id] || 0) + performance.now() - t0; return s;
  }
  const textEl = (H, it, ch, x, y, tc) => { const e = H.mk('text', { x: f1(x), y: f1(y), class: 'let', fill: tc, style: `font-family:"${it.fam}",Fredoka,system-ui,sans-serif;font-weight:${it.wt};font-size:${it.sz}px` }); e.textContent = ch; return e; };
  function place(H, s, x, y, rot, cls) {
    const a = { href: s.url, x: f1(x + s.dx - s.w / 2), y: f1(y + s.dy - s.h / 2), width: f1(s.w), height: f1(s.h), class: cls || 'upright let', 'pointer-events': 'none' };
    if (rot) a.transform = `rotate(${f1(rot)} ${f1(x)} ${f1(y)})`;
    return H.mk('image', a);
  }
  function letterOf(id) {
    const it = ITEMS[id];
    return (g, t, H) => {
      const ch = t.letter === '?' ? '?' : it.lower ? t.letter.toLowerCase() : t.letter.toUpperCase();
      const r = it.vars || it.jit ? rngOf(hs(id, t.i, Math.round(t.x), Math.round(t.y), ch)) : null, v = it.vars ? Math.floor(r() * it.vars) : 0;
      const rot = it.jit ? (r() - 0.5) * 2 * it.jit[0] : 0, ox = it.jit ? (r() - 0.5) * 2 * it.jit[1] : 0, oy = it.jit ? (r() - 0.5) * 2 * it.jit[1] : 0;
      const x = t.x + ox, y = t.y - 4 + oy, make = () => place(H, sprite(id, ch, t.tc, v), x, y, rot);
      if (fontReady(it.fam, it.wt, ch)) { g.append(make()); return; }
      const e = textEl(H, it, ch, x, y, t.tc); if (rot) e.setAttribute('transform', `rotate(${f1(rot)} ${f1(x)} ${f1(y)})`); g.append(e); later(e, it.fam, it.wt, ch, make);
    };
  }

  /* ---------- Ransom Note: letters cut from magazines ---------- */
  // glossy coated stock, cut with scissors (the odd edge torn, showing the white core), printed in the magazine's
  // own face and colours (a fine halftone where the stock is tinted), glued down a little proud so it shades the tile
  const RANSOM = ['Special Elite', 'DM Serif Display', 'Bangers', 'Alfa Slab One', 'Caveat', 'Limelight', 'Fredoka', 'Stardos Stencil'];
  const RANSOM_BG = [['#ffffff', '#1d1c1a'], ['#f6e7b4', '#1d1c1a'], ['#1d1c1a', '#ffffff'], ['#ffd1dc', '#7a1131'], ['#d7f0ff', '#12324d'], ['#fff4d6', '#b3261e']];
  const rwt = (f) => (f === 'Caveat' || f === 'Stardos Stencil' ? 700 : f === 'Fredoka' ? 600 : 400);
  function ransomSprite(ch, k, bgI, tilt, seed) {
    const key = 'R|' + ch + '|' + k + '|' + bgI + '|' + tilt + '|' + seed; let s = sprites.get(key); if (s) return s;
    const t0 = performance.now(), SC = 3, BW = 62, BH = 64, w = BW * SC, h = BH * SC, r = rngOf(seed), fam = RANSOM[k], [bgc, fgc] = RANSOM_BG[bgI];
    const bg = rgbOf(bgc), fg = rgbOf(fgc), x = scratch(w, h), rad = tilt * Math.PI / 180, sw = (33 + r() * 5) * SC, sh = (37 + r() * 4) * SC;
    // the scrap: four scissor cuts, each in two or three slightly turning strokes; maybe one edge torn
    const torn = r() < 0.35 ? Math.floor(r() * 4) : -1, pts = [], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * sw / 2 + (r() - 0.5) * 2.4 * SC, b * sh / 2 + (r() - 0.5) * 2.4 * SC]);
    for (let e = 0; e < 4; e++) { const A = C[e], B = C[(e + 1) % 4], n = e === torn ? 16 : 2 + (r() < 0.5 ? 1 : 0); pts.push(A); for (let j = 1; j < n; j++) { const t = j / n + (r() - 0.5) * 0.1 / n, nx = -(B[1] - A[1]), ny = B[0] - A[0], L = Math.hypot(nx, ny), o = (e === torn ? (r() - 0.5) * 1.6 : (r() - 0.5) * 0.7) * SC; pts.push([A[0] + (B[0] - A[0]) * t + nx / L * o, A[1] + (B[1] - A[1]) * t + ny / L * o]); } }
    x.translate(w / 2, h / 2); x.rotate(rad); x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fillStyle = '#000'; x.fill();
    const S = alphaOf(x, w, h), sdS = sdf(S, w, h);
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); x.translate(w / 2, h / 2); x.rotate(rad);
    x.font = `${rwt(fam)} ${(fam === 'Caveat' ? 38 : 30) * SC}px "${fam}", serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; x.fillText(ch, 0, 0);
    const T = alphaOf(x, w, h), SH = blur(shift(S, w, h, 0.8 * SC, 1.15 * SC), w, h, 0.9 * SC);
    const im = x.createImageData(w, h), d = im.data, ca = Math.cos(rad), sa = Math.sin(rad), tint = Math.max(...bg) - Math.min(...bg) > 0.05 || (bg[0] < 0.97 && bg[0] > 0.1);
    const lift = r() * 4 | 0, lx = [-1, 1, 1, -1][lift], ly = [-1, -1, 1, 1][lift];
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const i = y * w + xx, sa_ = S[i]; let R = 0, G = 0, B = 0, A = SH[i] * 0.42 * (1 - sa_);
      if (sa_ > 0) {
        const px = (xx - w / 2) * ca + (y - h / 2) * sa, py = -(xx - w / 2) * sa + (y - h / 2) * ca;   // paper coords
        let k = 1;
        if (tint) { const p = 0.62 * SC, X = (px + py) * 0.7071, Y = (py - px) * 0.7071, dx = ((X % p) + p) % p - p / 2, dy = ((Y % p) + p) % p - p / 2; k = 1 - 0.07 * sm(0.3 * SC, 0.12 * SC, Math.hypot(dx, dy)); }
        const t = T[i]; let c0 = bg[0] * k * (1 - t) + fg[0] * t, c1 = bg[1] * k * (1 - t) + fg[1] * t, c2 = bg[2] * k * (1 - t) + fg[2] * t;
        // coated-paper sheen and the lifted corner's light; the torn edge's white core
        const curl = cl(((px * lx) / sw + (py * ly) / sh) * 0.5 + 0.5), sheen = 0.1 * sm(0.55, 0.95, curl) + 0.05 * (vn(px / (3 * SC), py / (3 * SC), seed) - 0.5);
        const edge = sdS[i] / SC, white = torn >= 0 && edge < 0.65 ? sm(0.65, 0.2, edge) * (fbm(px / (0.4 * SC), py / (0.4 * SC), seed + 3, 2) > 0.42 ? 0.9 : 0) : 0;
        const rim = 1 - sm(0.5, 0, edge) * 0.12, wk = 1 - white, wa = 0.96 * white;
        c0 = cl(c0 * rim + sheen) * wk + wa; c1 = cl(c1 * rim + sheen) * wk + wa; c2 = cl(c2 * rim + sheen) * wk + wa;
        R = c0 * sa_ + R * (1 - sa_); G = c1 * sa_ + G * (1 - sa_); B = c2 * sa_ + B * (1 - sa_); A = sa_ + A * (1 - sa_);
      }
      if (A > 0.002) { const j = i * 4; d[j] = R / A * 255; d[j + 1] = G / A * 255; d[j + 2] = B / A * 255; d[j + 3] = A * 255; }
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    s = boxed(cropOut(x, im, w, h), BW, BH); sprites.set(key, s); firstUse.ransom = (firstUse.ransom || 0) + performance.now() - t0; return s;
  }
  function ransomLetter(g, t, H) {
    const ch = t.letter === '?' ? '?' : t.letter.toUpperCase(), c = ch.charCodeAt(0), i = t.i;
    const k = (i * 7 + c * 3) % RANSOM.length, tilt = ((i * 37 + c) % 17) - 8, bgI = (i * 5 + c) % RANSOM_BG.length, seed = hs('ransom', i, ch), fam = RANSOM[k];
    const x = t.x, y = t.y - 6, make = () => place(H, ransomSprite(ch, k, bgI, tilt, seed), x, y, 0);
    if (fontReady(fam, rwt(fam), ch)) { g.append(make()); return; }
    // while the face loads: the classic scrap
    const gg = H.mk('g', { transform: `rotate(${tilt} ${x} ${y})`, class: 'let' });
    gg.append(H.mk('rect', { x: x - 19, y: y - 23, width: 38, height: 44, rx: 2, fill: RANSOM_BG[bgI][0] }));
    const e = H.mk('text', { x, y, class: 'let', fill: RANSOM_BG[bgI][1], style: `font-family:"${fam}",serif;font-weight:${rwt(fam)};font-size:${fam === 'Caveat' ? 40 : 32}px` }); e.textContent = ch; gg.append(e); g.append(gg);
    later(gg, fam, rwt(fam), ch, make);
  }

  /* ---------- Needlepoint: tent stitches in wool, one per pixel of the bitmap face ---------- */
  const PIX = { fam: 'Press Start 2P', wt: 400, sz: 26 };
  function cellsOf(ch) {
    const k = 'cells|' + ch; let c = glyphs.get(k); if (c) return c;
    const px = 80, w = 140, h = 140, x = scratch(w, h); x.font = `${px}px "${PIX.fam}"`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; x.fillText(ch, 70, 70);
    const a = alphaOf(x, w, h), cs = px / 8, on = [];
    let x0 = w, y0 = h; for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (a[y * w + xx] > 0.5) { if (xx < x0) x0 = xx; if (y < y0) y0 = y; }
    // the em's cell grid, anchored on the glyph's own top-left pixel
    const gx0 = x0, gy0 = y0;
    for (let r = 0; r < 9; r++) for (let q = 0; q < 9; q++) { const sx = Math.round(gx0 + (q + 0.5) * cs), sy = Math.round(gy0 + (r + 0.5) * cs); if (sx < w && sy < h && a[sy * w + sx] > 0.5) on.push([q, r]); }
    const mq = on.length ? Math.max(...on.map((p) => p[0])) + 1 : 1, mr = on.length ? Math.max(...on.map((p) => p[1])) + 1 : 1;
    c = { on, cw: mq, ch: mr, cx: ((x0 + mq * cs / 2) - 70) / cs, cy: ((y0 + mr * cs / 2) - 70) / cs }; glyphs.set(k, c); return c;
  }
  function stitchSprite(ch, tc) {
    const key = 'N|' + ch + '|' + tc; let s = sprites.get(key); if (s) return s;
    const t0 = performance.now(), SC = 4, BW = 40, BH = 40, w = BW * SC, h = BH * SC, cell = PIX.sz / 8 * SC, C = cellsOf(ch), ink = rgbOf(tc), m = lumOf(ink) > 0.4 ? 'L' : 'D';
    const ox = w / 2 + (C.cx - C.cw / 2) * cell, oy = h / 2 + (C.cy - C.ch / 2) * cell;   // the bitmap's top-left, keeping its em centre on the anchor
    const hf = new Float32Array(w * h), cov = new Float32Array(w * h), seed = hs('np', ch);
    for (const [q, rr] of C.on) {
      const cx = ox + (q + 0.5) * cell, cy = oy + (rr + 0.5) * cell, Lh = cell * 0.84, hw0 = cell * 0.45, j = (h2(q, rr, seed) - 0.5) * 0.12;
      for (let y = Math.max(0, Math.floor(cy - cell)); y < Math.min(h, Math.ceil(cy + cell)); y++) for (let x = Math.max(0, Math.floor(cx - cell)); x < Math.min(w, Math.ceil(cx + cell)); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, al = (dx - dy) * 0.7071 / Lh, ac = (dx + dy) * 0.7071;
        if (al <= -1.08 || al >= 1.08) continue;
        const hw = hw0 * (1 - 0.42 * al * al * al * al) * (1 + j), q2 = ac / hw; if (Math.abs(q2) > 1.25) continue;
        const cv = sm(1 + 0.8 / hw, 1 - 0.8 / hw, Math.abs(q2)) * sm(1.08, 0.94, Math.abs(al));
        const ht = Math.sqrt(Math.max(0, 1 - q2 * q2)) * Math.sqrt(Math.max(0, 1 - al * al * al * al)) * cell * 0.36 * (0.9 + 0.1 * Math.cos(6.283 * (al * 2.6 + q2 * 0.55)));
        const i = y * w + x; if (ht > hf[i]) hf[i] = ht; if (cv > cov[i]) cov[i] = cv;
      }
    }
    const { lam, nh } = lit(hf, w, h), S = blur(shift(cov, w, h, 0.5 * SC, 0.65 * SC), w, h, 0.45 * SC), ia = new Float32Array(w * h), df = new Float32Array(w * h), sp = new Float32Array(w * h), ov = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = cov[i]; ov[i] = -0.42 * S[i] * (1 - c);
      const fz = c < 0.5 && c > 0.02 && h2(x, y, seed + 1) < 0.25 ? 0.5 : 0;   // wool fuzz at the edges
      if (c <= 0 && !fz) continue;
      ia[i] = Math.max(c, fz * S[i]); const fib = fbm(x / (0.22 * SC), y / (0.22 * SC), seed + 2, 2);
      df[i] = (0.6 + 0.4 * cl(lam[i] / LZ, 0, 1.25)) * (0.9 + 0.2 * fib); sp[i] = (m === 'D' ? 0.2 : 0.07) * Math.pow(Math.max(0, nh[i]), 5) * c;
    }
    s = boxed(compose(w, h, { ov, ia, df, sp }, ink), BW, BH); sprites.set(key, s); firstUse.pixel = (firstUse.pixel || 0) + performance.now() - t0; return s;
  }
  function stitchLetter(g, t, H) {
    const ch = t.letter === '?' ? '?' : t.letter.toUpperCase(), x = t.x, y = t.y - 4, make = () => place(H, stitchSprite(ch, t.tc), x, y, 0);
    if (fontReady(PIX.fam, PIX.wt, ch)) { g.append(make()); return; }
    const e = textEl(H, PIX, ch, x, y, t.tc); g.append(e); later(e, PIX.fam, PIX.wt, ch, make);
  }

  /* ---------- panel previews: one tile, close up ---------- */
  const PVT = { whisper: ['#4fae9f', 'a'], serif: ['#7a5cb8', 'B'], type: ['#f4b740', 'T'], hand: ['#4b8fc7', 'H'], stencil: ['#d9cf6a', 'S'], slab: ['#e8553f', 'R'], comic: ['#f08a3c', 'K'], deco: ['#5f72c9', 'D'], gothic: ['#d9cf6a', 'G'], tube: ['#e8553f', 'P'], ransom: ['#4fae9f', 'R'], pixel: ['#8cc48a', 'N'] };
  function preview(id) {
    return (H) => {
      const [fill, ch] = PVT[id], tc = lumOf(rgbOf(fill)) > 0.36 ? '#1d1c1a' : '#fff', hex = H.hexPts(0, 4, 47), t = { i: 3, x: 0, y: 4, n: 3, idx: 2, fill, tc, bg: fill, letter: ch.toUpperCase(), sel: false, blind: false, rot: 0 };
      const g = H.mk('g', {}); g.append(H.mk('polygon', { points: hex, fill, stroke: fill, 'stroke-width': 3, 'stroke-linejoin': 'round' }));
      try { (id === 'ransom' ? ransomLetter : id === 'pixel' ? stitchLetter : letterOf(id))(g, t, H); } catch (e) {}
      for (const e of g.querySelectorAll('image')) e.removeAttribute('class');
      return `<svg viewBox="-30 -24 60 45" xmlns="http://www.w3.org/2000/svg">${g.innerHTML}</svg>`;
    };
  }

  const items = {};
  for (const id in ITEMS) items[id] = { font: { letter: letterOf(id) }, preview: preview(id) };
  items.ransom = { font: { letter: ransomLetter }, preview: preview('ransom') };
  items.pixel = { font: { letter: stitchLetter }, preview: preview('pixel') };
  return {
    k: 'font',
    build(H) { this.cost = firstUse; },
    items,
  };
})());
