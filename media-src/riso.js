// Risograph: a home-run zine sheet off three drums (Fluorescent Pink, Yellow, Blue) on cheap cream stock.
// Port of mockups/media/riso.html (approved). Every colour is those inks overprinted, solid or in coarse dot
// screens, each drum a little off register (its own shift and its own slight rotation about the sheet centre),
// the Blue drum starving toward the right of the sheet.
defMedium((() => {
  const ID = 'riso', P = 'm-riso-';
  const NS = 'http://www.w3.org/2000/svg';
  // ---------- the three drums (+ S, a custom spot drum for fills from other palettes) ----------
  const INK = { P: [255, 72, 176], Y: [255, 232, 0], B: [0, 120, 191] };
  const PAPER = [244, 240, 229], PAPER_CSS = '#f4f0e5';
  // screen lattice per drum: direction (a,b) and repeats per texture tile (so it tiles seamlessly): ~18°, 45°, ~72°, ~-27°
  const SCR = { P: [3, 1, 20], Y: [1, 1, 45], B: [1, 3, 20], S: [2, -1, 28] };
  // each drum's misregistration in board units: shift + small rotation about the sheet centre
  const REG = { P: [1.7, -1.2, 0.34], Y: [-1.5, 1.5, -0.24], B: [0.5, 0.8, 0.1], S: [-1.3, -0.6, -0.16] };
  // per-drum character: how patchy, how streaky, how speckled
  const CHAR = { P: { mot: 0.30, str: 0.16, spk: 0.80 }, Y: { mot: 0.22, str: 0.10, spk: 0.86 }, B: { mot: 0.34, str: 0.18, spk: 0.76 }, S: { mot: 0.24, str: 0.12, spk: 0.87 } };
  const TU = 240, RES = 2.5, PX = TU * RES;
  // the nine steps, built from the three drums: [drum, coverage %]
  const RECIPE = [
    [['P', 100]], [['P', 100], ['Y', 30]], [['Y', 100], ['P', 50]],
    [['Y', 100]], [['Y', 100], ['B', 20]], [['Y', 70], ['B', 60]],
    [['B', 100]], [['B', 100], ['P', 50]], [['P', 100], ['B', 45]],
  ];
  const NEED = { P: [100, 50, 18], Y: [100, 70, 30], B: [100, 75, 60, 45, 20] };
  const SPOT = [25, 45, 70, 100];   // screens of the custom spot drum (paper-coloured knock-back plates)
  const toHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mixCss = (rc) => {
    const c = PAPER.map((v) => v / 255);
    for (const [k, d] of rc) { const ink = INK[k]; for (let j = 0; j < 3; j++) c[j] *= 1 - (d / 100) * 0.92 * (1 - ink[j] / 255); }
    return toHex(c.map((v) => v * 255));
  };
  const RAMP = RECIPE.map(mixCss);
  const OWN = new Map(RAMP.map((c, i) => [c, i]));
  const rgbOf = (h) => { h = String(h || '#888').trim(); if (h[0] === '#' && h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; const v = parseInt(h.slice(1, 7), 16); return isNaN(v) ? [136, 136, 136] : [v >> 16, (v >> 8) & 255, v & 255]; };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lumOf = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const lab = (c) => { const l = c.map(lin), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); const X = (l[0] * 0.4124 + l[1] * 0.3576 + l[2] * 0.1805) / 0.95047, Y = l[0] * 0.2126 + l[1] * 0.7152 + l[2] * 0.0722, Z = (l[0] * 0.0193 + l[1] * 0.1192 + l[2] * 0.9505) / 1.08883; return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };

  // ---------- noise ----------
  const hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const vn = (x, y, nx, ny, s) => {   // periodic value noise, period nx × ny lattice cells
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const X0 = ((xi % nx) + nx) % nx, X1 = (X0 + 1) % nx, Y0 = ((yi % ny) + ny) % ny, Y1 = (Y0 + 1) % ny;
    const a = hash(X0, Y0, s), b = hash(X1, Y0, s), c = hash(X0, Y1, s), d = hash(X1, Y1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const vnoise = (x, y, s) => vn(x, y, 1e6, 1e6, s);
  const rng = (seed) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  // a canvas as a short blob: URL (keeps ~15 MB of data-URL text out of the shared <defs>); falls back to a data URL
  const blobURL = (cv) => {
    const du = cv.toDataURL('image/png');
    try { const b = atob(du.slice(du.indexOf(',') + 1)), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); return URL.createObjectURL(new Blob([u8], { type: 'image/png' })); } catch (e) { return du; }
  };
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  // ---------- plates (built once) ----------
  const dens = {}, plates = {};   // plates[key] = { cv, url, mean }
  function density(k) {   // the drum's ink-density field, shared by all its screens (same drum, same blotches)
    if (dens[k]) return dens[k];
    const D = new Float32Array(PX * PX), sd = k.charCodeAt(0) * 97, ch = CHAR[k];
    for (let py = 0, i = 0; py < PX; py++) {
      const fy = py / PX;
      for (let px = 0; px < PX; px++, i++) {
        const fx = px / PX;
        const m1 = vn(fx * 4, fy * 4, 4, 4, sd), m2 = vn(fx * 15, fy * 15, 15, 15, sd + 1), m3 = vn(fx * 48, fy * 48, 48, 48, sd + 5);
        let dn = 1 - ch.mot + ch.mot * (0.5 * m1 + 0.3 * m2 + 0.2 * m3);
        const st = vn(fx * 90, fy * 2, 90, 2, sd + 2); dn *= 1 - ch.str * st * st;   // drum streaks along the paper feed
        dn *= 0.84 + 0.16 * hash(px, py, sd + 3);                                      // grain
        const sp = vn(fx * 170, fy * 170, 170, 170, sd + 4);
        if (sp > ch.spk) dn *= 0.12 + (1 - (sp - ch.spk) / (1 - ch.spk)) * 0.2;       // white dropout specks
        D[i] = dn;
      }
    }
    return (dens[k] = D);
  }
  // a TU×TU tileable plate at coverage d%. gap: the paper-coloured knock-back of the spot drum (alpha = no ink)
  function plate(k, d, gap) {
    const key = (gap ? 'g' : k) + d; if (plates[key]) return plates[key];
    const D = density(k), cv = mkCanvas(PX, PX), cx = cv.getContext('2d'), img = cx.createImageData(PX, PX), O = img.data;
    const [a, b, n] = SCR[k], [r, g, bl] = gap ? PAPER : INK[k], cov0 = d / 100, sd = k.charCodeAt(0) * 31 + d, TAU = Math.PI * 2;
    let sum = 0;
    for (let py = 0, i = 0; py < PX; py++) for (let px = 0; px < PX; px++, i++) {
      let cov = 1;
      if (cov0 < 1) {
        const X = px / RES, Y = py / RES, u = n * (a * X + b * Y) / TU, v = n * (-b * X + a * Y) / TU;
        const spot = 0.5 + 0.25 * (Math.cos(TAU * u) + Math.cos(TAU * v));
        const th = 1 - cov0 - 0.04 + (D[i] - 0.85) * 0.25 + (hash(px, py, sd) - 0.5) * 0.09;   // ragged stencil dots
        cov = Math.min(1, Math.max(0, (spot - th) * 5.5 + 0.5));
      }
      const ink = Math.min(1, cov * D[i]); sum += ink;
      const j = i * 4; O[j] = r; O[j + 1] = g; O[j + 2] = bl; O[j + 3] = Math.round(255 * (gap ? 1 - ink : ink));
    }
    cx.putImageData(img, 0, 0);
    return (plates[key] = { cv, url: blobURL(cv), mean: sum / (PX * PX) });
  }
  // cream recycled stock: fibres + flecks
  function stock(c, W, H, S, seed, wrap) {
    const img = c.createImageData(W, H), D = img.data;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const f = x / S, g = y / S;
      const n = wrap
        ? (vn(f / 40, g / 40, W / S / 40, H / S / 40, seed) - 0.5) * 8 + (vn(f / 6, g / 6, W / S / 6, H / S / 6, seed + 1) - 0.5) * 5 + (hash(x, y, seed + 2) - 0.5) * 9
        : (vnoise(f / 40, g / 40, seed) - 0.5) * 8 + (vnoise(f / 6, g / 6, seed + 1) - 0.5) * 5 + (hash(x, y, seed + 2) - 0.5) * 9;
      D[i] = 244 + n; D[i + 1] = 240 + n; D[i + 2] = 228 + n * 1.15; D[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    const R = rng(seed * 7919 + 3), A = W * H / (S * S) / (360 * 360);
    const offs = wrap ? [[-W, 0], [W, 0], [0, -H], [0, H], [0, 0]] : [[0, 0]];
    c.lineCap = 'round';
    for (let k = 0; k < 900 * A; k++) {
      const x = R() * W, y = R() * H, l = (2 + R() * 9) * S, an = R() * 7;
      c.strokeStyle = R() < 0.6 ? `rgba(150,128,96,${0.05 + R() * 0.08})` : 'rgba(255,255,250,.32)'; c.lineWidth = (0.3 + R() * 0.4) * S;
      for (const [ox, oy] of offs) { c.beginPath(); c.moveTo(x + ox, y + oy); c.quadraticCurveTo(x + ox + Math.cos(an + 0.8) * l * 0.5, y + oy + Math.sin(an + 0.8) * l * 0.5, x + ox + Math.cos(an) * l, y + oy + Math.sin(an) * l); c.stroke(); }
    }
    for (let k = 0; k < 520 * A; k++) {
      const t = R(), rr = (0.25 + Math.pow(R(), 3) * 1.1) * S, x = R() * W, y = R() * H;
      c.fillStyle = t < 0.72 ? `rgba(60,48,36,${0.22 + R() * 0.4})` : t < 0.88 ? `rgba(120,96,66,${0.3 + R() * 0.3})` : t < 0.94 ? `rgba(40,110,170,${0.2 + R() * 0.3})` : `rgba(230,80,140,${0.2 + R() * 0.25})`;
      for (const [ox, oy] of offs) { c.beginPath(); c.arc(x + ox, y + oy, rr, 0, 7); c.fill(); }
    }
  }
  // a rubber-stamp inking mask: uneven pressure, a starved edge, pinholes (alpha = ink)
  function stampMask(w, h, seed, S = 2, lo = 0.35) {
    const cv = mkCanvas(w * S, h * S), c = cv.getContext('2d'), img = c.createImageData(cv.width, cv.height), D = img.data, ang = hash(seed, 1, 2) * 6.28;
    for (let y = 0, i = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++, i += 4) {
      const X = x / S, Y = y / S, side = Math.cos(ang) * (X / w - 0.5) + Math.sin(ang) * (Y / h - 0.5);
      let v = 0.55 + 0.5 * vnoise(X / 7, Y / 7, seed) + 0.25 * vnoise(X / 2, Y / 2, seed + 1) - Math.max(0, side) * 0.9;
      if (vnoise(X / 0.9, Y / 0.9, seed + 2) > 0.8) v *= 0.2;
      D[i + 3] = Math.round(255 * Math.max(0, Math.min(1, (v - lo) * 2.4)));
    }
    c.putImageData(img, 0, 0); return cv;
  }
  let paperCv = null, paperUrl = '', paperJpg = '';

  // ---------- SVG helpers ----------
  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const MUL = 'mix-blend-mode:multiply';
  const tex = (k, d) => `url(#${P}${k}${d})`;
  const PAPERF = `url(#${P}paper)`;
  const regT = (k, s = 1) => { const [dx, dy, r] = REG[k]; return `translate(${f1(dx * s)} ${f1(dy * s)}) rotate(${r})`; };
  const regMid = (a, b) => { const A = REG[a], B = REG[b]; return `translate(${f1((A[0] + B[0]) / 2)} ${f1((A[1] + B[1]) / 2)}) rotate(${((A[2] + B[2]) / 2).toFixed(2)})`; };
  // the Blue drum is running dry: its ink thins toward the right of the sheet
  const starve = (k, x) => (k === 'B' ? (1 - 0.24 * Math.min(1, Math.max(0, (x + 30) / 200))).toFixed(2) : '1');
  const hexXY = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const hexStr = (cx, cy, r) => hexXY(cx, cy, r).map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ');
  const wobC = new Map();
  // hand-drawn separations: every drum's shape was drawn separately, so no two outlines match exactly
  function wobHex(cx, cy, r, seed, amp = 0.7) {
    const key = cx + ',' + cy + ',' + r + ',' + seed + ',' + amp; let s = wobC.get(key); if (s) return s;
    const R = rng(seed), cs = hexXY(cx, cy, r).map(([x, y]) => [x + (R() - 0.5) * 2 * amp, y + (R() - 0.5) * 2 * amp]), out = [];
    for (let i = 0; i < 6; i++) {
      const a = cs[i], b = cs[(i + 1) % 6], nx = a[1] - b[1], ny = b[0] - a[0], L = Math.hypot(nx, ny);
      out.push(a);
      for (const f of [0.34, 0.68]) { const o = (R() - 0.5) * 1.6 * amp; out.push([a[0] + (b[0] - a[0]) * f + nx / L * o, a[1] + (b[1] - a[1]) * f + ny / L * o]); }
    }
    s = out.map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ');
    if (wobC.size > 4000) wobC.clear();
    wobC.set(key, s); return s;
  }
  // pts: [x,y,x,y,...] -> one continuous wobbly path through every bend
  function wobLine(pts, seed, amp = 0.6, step = 5) {
    const R = rng(seed), ph = [R() * 7, R() * 7, R() * 7], out = []; let L = 0;
    for (let i = 0; i + 2 < pts.length; i += 2) {
      const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3], len = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / len, ny = (bx - ax) / len, n = Math.max(1, Math.round(len / step));
      for (let j = i ? 1 : 0; j <= n; j++) {
        // the wobble dies away at every bend so the corners stay exactly on the tile edge / centre
        const t = j / n, s = L + len * t, taper = Math.min(1, Math.min(t, 1 - t) * len / 8), o = amp * taper * (Math.sin(s / 9 + ph[0]) * 0.6 + Math.sin(s / 3.7 + ph[1]) * 0.3 + Math.sin(s / 23 + ph[2]) * 0.5);
        out.push([ax + (bx - ax) * t + nx * o, ay + (by - ay) * t + ny * o]);
      }
      L += len;
    }
    return 'M' + out.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L');
  }
  const seedOf = (t, k = 0) => (Math.round(t.x * 13 + t.y * 7 + 5000) * 31 + k * 977) >>> 0;

  // ---------- colour decisions (cached by fill colour) ----------
  // A fill from this medium's own ramp is printed with its own drum recipe. Any other fill is printed exactly,
  // as a custom spot drum: light colours as a coarse screen of a stronger ink, strong colours solid and mottled.
  const sepC = new Map();
  function sepFor(fill) {
    const key = String(fill).toLowerCase(); let s = sepC.get(key); if (s) return s;
    if (OWN.has(key)) s = { own: RECIPE[OWN.get(key)] };
    else {
      const c = rgbOf(key); let pick = null;
      for (const d of SPOT) {
        const m = plates['g' + d] ? plates['g' + d].mean : d / 100 * 0.85;
        const X = c.map((v, j) => PAPER[j] + (v - PAPER[j]) / m);
        if (X.every((v) => v >= -10)) { pick = { d, X }; break; }
      }
      if (!pick) { const m = plates.g100 ? plates.g100.mean : 0.85; pick = { d: 100, X: c.map((v, j) => PAPER[j] + (v - PAPER[j]) / m) }; }
      s = { spot: toHex(pick.X), d: pick.d };
    }
    sepC.set(key, s); return s;
  }
  const drumsOf = (fill) => { const s = sepFor(fill); return s.own ? s.own.map((r) => r[0]) : ['S']; };
  // does bare paper read against this colour? (if not, letters are printed in Blue instead of knocked out)
  const readC = new Map(), PL = lab(PAPER), PLUM = lumOf(PAPER);
  function paperReads(bg) {
    const key = String(bg).toLowerCase(); if (readC.has(key)) return readC.get(key);
    const c = rgbOf(key), L = lab(c), de = Math.hypot(L[0] - PL[0], L[1] - PL[1], L[2] - PL[2]), lu = lumOf(c);
    const con = (Math.max(lu, PLUM) + 0.05) / (Math.min(lu, PLUM) + 0.05), ok = con >= 1.9 || de >= 40;
    readC.set(key, ok); return ok;
  }

  // ---------- tray (CSS background; corner furniture baked once fonts are in) ----------
  const W0 = 565;   // reference tray width: everything is laid out at this width and scales with the tray
  const famReady = (fam) => { try { for (const f of document.fonts) if (f.family.replace(/["']/g, '') === fam && f.status === 'loaded') return true; } catch (e) {} return false; };
  const FAMS = ['Archivo Black', 'Space Mono', 'Rubik Mono One', 'Reenie Beanie'];
  const fontsIn = () => FAMS.every(famReady);
  const trayC = {};
  let thumbs = null;
  function thumbCv(rgb, alpha, seed) {
    const bw = 80, bh = 100, S = 2, cv = mkCanvas(bw * S, bh * S), tc = cv.getContext('2d'), img = tc.createImageData(cv.width, cv.height), D = img.data, [r, g, b] = rgb;
    for (let py = 0, i = 0; py < cv.height; py++) for (let px = 0; px < cv.width; px++, i += 4) {
      const x = px / S - bw / 2, y = py / S - bh / 2, e = (x / 27) ** 2 + (y / 35) ** 2;
      if (e > 1) continue;
      const env = Math.min(1, (1 - e) * 2.2) * Math.max(0, 1.25 * vnoise(x / 13 + 3, y / 13, seed) - 0.15) * (0.75 + 0.25 * Math.cos(x / 9));
      const q1 = Math.hypot(x * 0.95, (y + 5) * 1.12), q2 = (y + 46) + x * 0.18 + (x * x) * 0.004, wB = Math.min(1, Math.max(0, (y - 2) / 16));
      const f = q1 * (1 - wB) + q2 * wB + 5.5 * vnoise(x / 16, y / 16, seed + 1) + 1.4 * vnoise(x / 5, y / 5, seed + 4);
      const ridge = 0.5 + 0.5 * Math.cos(f * 2 * Math.PI / 2.6);
      let ink = Math.min(1, Math.max(0, (ridge - 0.42) * 3.2)) * env;
      if (vnoise(x / 2.2, y / 2.2, seed + 2) < 0.28) ink *= 0.25;
      D[i] = r; D[i + 1] = g; D[i + 2] = b; D[i + 3] = Math.round(255 * Math.min(1, ink * alpha));
    }
    tc.putImageData(img, 0, 0); return cv;
  }
  function inkPat(c, k, d, sc) { const p = c.createPattern(plate(k, d).cv, 'repeat'); try { p.setTransform(new DOMMatrix([sc, 0, 0, sc, 0, 0])); } catch (e) {} return p; }
  // a corner block: w×h reference px, drawn at 2x, with one routine per drum (each drum offset by its misregistration)
  function block(w, h, draw) {
    const S = 2, cv = mkCanvas(w * S, h * S), c = cv.getContext('2d'); c.scale(S, S);
    const pat = {}; for (const k of ['P', 'Y', 'B']) pat[k] = inkPat(c, k, 100, 1.16 / RES);
    const drum = (k, fn, s = 1.6) => { c.save(); c.globalCompositeOperation = 'multiply'; c.translate(REG[k][0] * s, REG[k][1] * s); c.rotate(REG[k][2] * Math.PI / 180); c.fillStyle = c.strokeStyle = pat[k]; fn(); c.restore(); };
    draw(c, drum);
    return cv.toDataURL('image/png');
  }
  const crop = (c, drum, x, y, sx, sy) => { for (const k of ['Y', 'P', 'B']) drum(k, () => { c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + sy * 14); c.lineTo(x + sx * 11, y + sy * 14); c.moveTo(x + sx * 14, y); c.lineTo(x + sx * 14, y + sy * 11); c.stroke(); }); };
  const target = (c, drum, x, y) => { for (const k of ['Y', 'P', 'B']) drum(k, () => { c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, 6.5, 0, 7); c.moveTo(x - 12, y); c.lineTo(x + 12, y); c.moveTo(x, y - 12); c.lineTo(x, y + 12); c.stroke(); }); };
  const spark = (c, drum, x, y, r, ks) => { for (const k of ks) drum(k, () => { c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y); c.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r); c.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y); c.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r); c.fill(); }, 2.2); };
  function trayLayers() {
    const ok = fontsIn(), key = ok ? 'f' : 'n';
    if (trayC[key]) return trayC[key];
    if (!thumbs) thumbs = { blue: thumbCv([25, 105, 180], 0.78, 5), pink: thumbCv([235, 80, 155], 0.42, 9) };
    const mirrorText = (c, fn) => { c.save(); c.filter = 'blur(1.1px)'; c.globalAlpha = 0.07; c.fillStyle = '#4f5f86'; fn(); c.restore(); };
    // top left: crop mark, masthead overprinted on all three drums, register target, doodled sparkles
    const TL = block(300, 150, (c, drum) => {
      crop(c, drum, 7, 7, 1, 1);
      for (const [k, dx, dy] of [['Y', 1, 0.9], ['P', 0.5, -0.3], ['B', 0, 0]]) drum(k, () => { c.font = '12px "Archivo Black", "Arial Black", sans-serif'; c.fillText('HEXALEXAGON', 11 + dx, 72 + dy); }, 0.8);
      drum('B', () => { c.font = '700 6px "Space Mono", monospace'; c.letterSpacing = '1.1px'; c.fillText('ISSUE 06 · 3 DRUMS', 12, 82); });
      target(c, drum, 26, 112);
      spark(c, drum, 206, 17, 8, ['Y', 'P']); spark(c, drum, 222, 31, 4.5, ['P']);
    });
    // top right: crop mark, register target, the EDITION numbering stamp (struck by hand, on the paper), show-through
    const TR = block(300, 170, (c, drum) => {
      crop(c, drum, 293, 7, -1, 1);
      target(c, drum, 274, 112);
      mirrorText(c, () => { c.translate(300, 0); c.scale(-1, 1); c.font = '24px "Archivo Black", sans-serif'; c.fillText('ANSWERS', 14, 150); c.font = '700 8px "Space Mono", monospace'; c.fillText('TO ISSUE 05 · NO PEEKING', 15, 162); });
      const st = mkCanvas(220, 110), s = st.getContext('2d'); s.scale(2, 2);
      s.strokeStyle = s.fillStyle = '#e0379a'; s.lineWidth = 1.7; s.beginPath(); s.roundRect ? s.roundRect(4, 4, 92, 40, 3) : s.rect(4, 4, 92, 40); s.stroke();
      s.font = '700 7.2px "Space Mono", monospace'; s.letterSpacing = '1.6px'; s.fillText('EDITION', 11, 16);
      s.letterSpacing = '0px'; s.font = '12.5px "Rubik Mono One", "Arial Black", sans-serif'; s.fillText('№ 019', 11, 36);
      s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'destination-in'; s.drawImage(stampMask(110, 55, 3, 2, 0.24), 0, 0, 220, 110);
      c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.85; c.translate(232, 74); c.rotate(-7 * Math.PI / 180); c.drawImage(st, -50, -24, 110, 55); c.restore();
    });
    // bottom left: crop mark, register target, colour bar + slug, a doodle, a pink thumbprint off the edge
    const BL = block(300, 200, (c, drum) => {
      const H0 = 200;
      crop(c, drum, 7, H0 - 7, 1, -1);
      target(c, drum, 26, H0 - 98);
      spark(c, drum, 34, H0 - 175, 7, ['P', 'Y']);
      const bar = [[['P', 100]], [['Y', 100]], [['B', 100]], [['P', 100], ['Y', 100]], [['Y', 100], ['B', 100]], [['B', 100], ['P', 100]], [['P', 100], ['Y', 100], ['B', 100]], [['P', 50]], [['B', 45]], [['Y', 30]]];
      bar.forEach((ks, i) => { for (const [k, d] of ks) { const p = inkPat(c, k, d, 1.16 / RES); drum(k, () => { c.fillStyle = p; c.fillRect(32 + i * 11.2, H0 - 31, 10, 9.5); }); } });
      drum('B', () => { c.font = '400 6.4px "Space Mono", monospace'; c.letterSpacing = '1px'; c.fillText('FLUO PINK · YELLOW · BLUE', 32, H0 - 12); });
      c.save(); c.translate(12, H0 - 6); c.rotate(0.75); c.globalCompositeOperation = 'multiply'; c.drawImage(thumbs.pink, -40, -50, 80, 100); c.restore();
    });
    // bottom right: crop mark, register target, sparkles, the pencilled edition note, the reverse page showing through
    const BR = block(300, 200, (c, drum) => {
      const H0 = 200;
      crop(c, drum, 293, H0 - 7, -1, -1);
      target(c, drum, 274, H0 - 98);
      spark(c, drum, 252, H0 - 140, 9, ['Y', 'B']); spark(c, drum, 270, H0 - 158, 4.5, ['P']);
      mirrorText(c, () => { c.translate(300, 0); c.scale(-1, 1); c.font = '400 9px "Space Mono", monospace'; ['how to play: trace words', 'across the hexes. each', 'tile counts down. walls', 'block the way. good luck!'].forEach((l, i) => c.fillText(l, 16, H0 - 76 + i * 12)); });
      c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.78; c.fillStyle = '#5e5a55'; c.translate(272, H0 - 10); c.rotate(-2.5 * Math.PI / 180);
      c.font = '17px "Reenie Beanie", cursive'; c.textAlign = 'right'; c.fillText('19/200  — blue drum running dry!', 0, 0); c.restore();
    });
    // the Blue thumbprint where somebody grabbed the sheet by its right edge before the ink was dry
    const TH = (() => { const S = 2, cv = mkCanvas(70 * S, 130 * S), c = cv.getContext('2d'); c.scale(S, S); c.translate(67, 65); c.rotate(-1.95); c.drawImage(thumbs.blue, -40, -50, 80, 100); return cv.toDataURL('image/png'); })();
    // feed-tyre track: the rubber feed wheel picks up wet ink from the last pass and leaves knurled marks down the sheet
    const TY = (() => {
      const S = 2, w = 44, h = 420, cv = mkCanvas(w * S, h * S), c = cv.getContext('2d'), R = rng(4242); c.scale(S, S); c.filter = 'blur(0.7px)';
      for (let y = 4; y < h; y += 5 + R() * 1.6) {
        if (R() < 0.22) continue;
        const a = (0.13 * Math.pow(1 - y / h, 1.5) + 0.01) * (0.4 + R() * 0.8), x = w / 2 + Math.sin(y / 70) * 1.5, wd = 19;
        const l = -wd * (0.3 + R() * 0.7), r = wd * (0.3 + R() * 0.7);
        c.fillStyle = `rgba(${R() < 0.6 ? '225,70,150' : '25,95,165'},${a.toFixed(3)})`;
        c.beginPath(); c.moveTo(x + l, y + 3.4 * -l / wd); c.lineTo(x, y); c.lineTo(x + r, y + 3.4 * r / wd); c.lineTo(x + r, y + 3.4 * r / wd + 1 + R() * 1.4); c.lineTo(x, y + 1.2 + R()); c.lineTo(x + l, y + 3.4 * -l / wd + 1 + R() * 1.4); c.fill();
      }
      return cv.toDataURL('image/png');
    })();
    const pc = (w) => (w / W0 * 100).toFixed(3) + '%';
    const L = [
      [TL, 'left top', pc(300) + ' auto', 'multiply'],
      [TR, 'right top', pc(300) + ' auto', 'multiply'],
      [BL, 'left bottom', pc(300) + ' auto', 'multiply'],
      [BR, 'right bottom', pc(300) + ' auto', 'multiply'],
      [TH, 'right center', pc(70) + ' auto', 'multiply'],
      [TY, '55.3% 0', pc(44) + ' 80%', 'multiply'],
    ];
    const out = {
      ok,
      img: L.map((l) => `url(${l[0]})`).concat(['radial-gradient(ellipse at 42% 38%, rgba(255,252,240,.05) 12%, rgba(70,55,35,.10) 100%)', `url(${paperJpg})`]).join(','),
      pos: L.map((l) => l[1]).concat(['0 0', '0 0']).join(','),
      size: L.map((l) => l[2]).concat(['100% 100%', '360px 360px']).join(','),
      rep: L.map(() => 'no-repeat').concat(['no-repeat', 'repeat']).join(','),
      blend: L.map((l) => l[3]).concat(['normal', 'normal']).join(','),
    };
    return (trayC[key] = out);
  }
  let fontWait = 0;
  function applyTray(e) {
    const t = trayLayers();
    e.style.backgroundColor = PAPER_CSS;
    e.style.backgroundImage = t.img; e.style.backgroundPosition = t.pos; e.style.backgroundSize = t.size; e.style.backgroundRepeat = t.rep; e.style.backgroundBlendMode = t.blend;
    e.style.borderRadius = '3px';
    e.style.boxShadow = '0 0 0 1px rgba(60,50,35,.14), 0 2px 3px rgba(50,40,28,.12), 0 14px 24px -12px rgba(50,40,28,.55)';
    e.style.color = '#1f4f86';
    if (!t.ok) {   // the masthead and stamp are baked into the background: redo them once the faces arrive
      const mine = e.style.backgroundImage, run = ++fontWait;
      try { for (const f of FAMS) document.fonts.load(`16px "${f}"`); } catch (er) {}
      let n = 0;
      const tick = () => { if (run !== fontWait || e.style.backgroundImage !== mine) return; if (fontsIn()) applyTray(e); else if (++n < 60) setTimeout(tick, 250); };
      setTimeout(tick, 250);
    }
  }

  // ---------- the trail runs UNDER the traced tiles' letters and counts ----------
  // The trail layer sits above the tiles, so the marks of each traced tile (whatever font and counts are worn) are
  // found by size and position, then (a) punched out of the paper lane with a little trap, and (b) restacked on top
  // of the pink line, so the line visibly passes beneath every letter, through its counters and round its corners.
  const SKIP = new Set(['mask', 'defs', 'clipPath', 'pattern', 'filter', 'linearGradient', 'radialGradient', 'title', 'style', 'desc', 'symbol']);
  const FONTP = ['font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'font-stretch', 'font-variant'];
  const PAINTP = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'mix-blend-mode', 'stroke-linejoin', 'stroke-linecap', 'stroke-dasharray', 'paint-order', 'visibility'];
  function marksOf(tg, cx, cy) {
    const out = [];
    for (const node of tg.children) {
      if (SKIP.has(node.tagName)) continue;
      let b; try { b = node.getBBox(); } catch (e) { continue; }
      if (!b || (!b.width && !b.height) || b.width > 64 || b.height > 64) continue;   // the tile body, not a mark
      const mx = b.x + b.width / 2 - cx, my = b.y + b.height / 2 - cy;
      if (Math.abs(mx) > 30 || my < -36 || my > 40) continue;
      out.push([node, b]);
    }
    return out;
  }
  function cloneMark(node, b, ko, pad) {
    if (ko && node.tagName === 'image') return el('rect', { x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad, rx: pad + 2, fill: '#000' });
    const cl = node.cloneNode(true), src = [node, ...node.querySelectorAll('*')], dst = [cl, ...cl.querySelectorAll('*')];
    for (let i = 0; i < dst.length; i++) {
      const d = dst[i], s = src[i], tag = d.tagName;
      if (SKIP.has(tag)) { if (ko) d.remove(); continue; }
      if (tag === 'tspan' && !ko) continue;
      const cs = getComputedStyle(s);
      if (ko && tag === 'image') { let bb; try { bb = s.getBBox(); } catch (e) { bb = null; } d.replaceWith(bb ? el('rect', { x: bb.x - pad, y: bb.y - pad, width: bb.width + 2 * pad, height: bb.height + 2 * pad, fill: '#000' }) : el('g', {})); continue; }
      let css = '';
      if (ko) {
        const sw = parseFloat(cs.strokeWidth) || 0, hasStroke = cs.stroke && cs.stroke !== 'none';
        css = `fill:#000;stroke:#000;opacity:1;fill-opacity:1;stroke-opacity:1;mix-blend-mode:normal;stroke-dasharray:none;stroke-linejoin:round;stroke-linecap:round;stroke-width:${(hasStroke ? sw : 0) + pad * 2}px;`;
        d.removeAttribute('mask'); d.removeAttribute('filter');
      } else if (tag !== 'g') for (const p of PAINTP) css += `${p}:${cs.getPropertyValue(p)};`;
      else css = `opacity:${cs.opacity};mix-blend-mode:${cs.mixBlendMode};`;
      if (tag === 'text' || tag === 'tspan') for (const p of FONTP) css += `${p}:${cs.getPropertyValue(p)};`;
      d.setAttribute('style', css); d.removeAttribute('class');
    }
    return cl;
  }
  let UID = 0;

  // ---------- party ----------
  let stampCv = null;
  // the SOLVED! rubber stamp in stamp-pad pink, struck on a torn slip of the same cream stock (so it reads over any tiles)
  function solvedStamp() {
    if (stampCv && stampCv.ok) return stampCv;
    const S = 2, w = 140, h = 76, st = mkCanvas(w * S, h * S), s = st.getContext('2d'); s.scale(S, S);
    s.strokeStyle = s.fillStyle = '#e0379a';
    const rr = (x, y, ww, hh, r) => { s.beginPath(); if (s.roundRect) s.roundRect(x, y, ww, hh, r); else s.rect(x, y, ww, hh); s.stroke(); };
    s.lineWidth = 2.8; rr(21, 20, 98, 36, 4); s.lineWidth = 1.2; rr(25, 24, 90, 28, 2);
    s.font = '15.5px "Rubik Mono One", "Arial Black", sans-serif'; s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillText('SOLVED!', 70, 39);
    s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'destination-in'; s.drawImage(stampMask(w, h, 31, 2, 0.2), 0, 0, w * S, h * S);
    const cv = mkCanvas(w * S, h * S), c = cv.getContext('2d'); c.scale(S, S);
    const R = rng(606), edge = [[9, 11], [40, 9.5], [72, 11], [104, 9], [131, 10.5], [132.5, 38], [131, 66], [98, 67.5], [66, 65.5], [33, 67], [8, 65.5], [9.5, 38]].map(([x, y]) => [x + (R() - 0.5) * 1.6, y + (R() - 0.5) * 1.6]);
    c.save(); c.shadowColor = 'rgba(50,40,28,.45)'; c.shadowBlur = 6; c.shadowOffsetY = 2.5;
    c.beginPath(); edge.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
    const pp = c.createPattern(paperCv, 'repeat'); try { pp.setTransform(new DOMMatrix([0.5, 0, 0, 0.5, 0, 0])); } catch (e) {}
    c.fillStyle = pp || PAPER_CSS; c.fill(); c.restore();
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.drawImage(st, 0, 0);
    cv.ok = famReady('Rubik Mono One'); stampCv = cv; return cv;
  }

  // ---------- previews (cheap vector art; no build needed) ----------
  const pvId = () => P + 'pv' + Math.random().toString(36).slice(2, 8);
  const svgW = (inner, vb = '-28 -21 56 42') => `<svg viewBox="${vb}" xmlns="${NS}" style="width:100%;height:100%;display:block">${inner}</svg>`;
  const dotPat = (id, col, sp, r, ang) => `<pattern id="${id}" width="${sp}" height="${sp}" patternUnits="userSpaceOnUse" patternTransform="rotate(${ang})"><circle cx="${sp / 2}" cy="${sp / 2}" r="${r}" fill="${col}"/></pattern>`;
  const pvHex = (cx, cy, r) => hexStr(cx, cy, r);
  const C = { P: '#ff48b0', Y: '#ffe800', B: '#0078bf', paper: PAPER_CSS };

  return {
    id: ID,
    name: 'Risograph',
    blurb: 'A zine run off three drums, fluoro pink, yellow and blue, on cheap cream stock, everything a little off register.',
    fonts: ['Archivo Black', 'Space Mono:wght@400;700', 'Rubik Mono One', 'Reenie Beanie'],
    ramp: RAMP,
    names: { palette: 'Riso Inks', tray: 'Zine Stock', finish: 'Misregistered', font: 'Riso Caps', counts: 'Punched Ovals', walls: 'Rich Black', trail: 'Fluoro Line', party: 'Misprints' },

    build(H) {
      const t0 = performance.now();
      for (const k in NEED) for (const d of NEED[k]) plate(k, d);
      for (const d of SPOT) plate('S', d, true);
      paperCv = mkCanvas(720, 720); stock(paperCv.getContext('2d'), 720, 720, 2, 5, true);
      paperUrl = blobURL(paperCv); paperJpg = paperCv.toDataURL('image/jpeg', 0.88);
      sepC.clear();
      this.buildTime = Math.round(performance.now() - t0);
    },
    defs(defs, H) {
      let s = '';
      const pat = (id, url, w, x, y) => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${w}" x="${x}" y="${y}"><image href="${url}" width="${w}" height="${w}" preserveAspectRatio="none"/></pattern>`;
      for (const k in NEED) for (const d of NEED[k]) s += pat(`${P}${k}${d}`, plates[k + d].url, TU, (hash(d, 3, k.charCodeAt(0)) * 97) | 0, (hash(d, 9, k.charCodeAt(0)) * 89) | 0);
      for (const d of SPOT) s += pat(`${P}g${d}`, plates['g' + d].url, TU, (hash(d, 5, 83) * 97) | 0, (hash(d, 7, 83) * 89) | 0);
      s += pat(`${P}paper`, paperUrl, 300, 0, 0);
      defs.insertAdjacentHTML('beforeend', s);
    },

    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t, H) {
        // the slot is just the Blue keyline, drawn dashed, and a ghost of pink screen where the tile was
        g.append(el('polygon', { points: wobHex(t.x, t.y, H.R - 6, seedOf(t, 3)), fill: tex('P', 18), opacity: 0.55, transform: regT('P') }));
        g.append(el('polygon', { points: wobHex(t.x, t.y, H.R - 2, seedOf(t, 9)), fill: 'none', stroke: tex('B', 100), 'stroke-width': 2, 'stroke-dasharray': '4 5', 'stroke-linecap': 'round', transform: regT('B') }));
      },
      light: true,
      apply(e, H) { applyTray(e); },
    },

    finish: {
      tile(g, t, H) {
        const R = H.R, x = t.x, sep = sepFor(t.fill);
        g.append(el('polygon', { points: hexStr(x, t.y, R - 0.6), fill: PAPERF }));
        if (sep.own) {
          for (const [k, d] of sep.own) g.append(el('polygon', { points: wobHex(x, t.y, R - 0.6, seedOf(t, k.charCodeAt(0))), fill: tex(k, d), transform: regT(k), style: MUL, opacity: starve(k, x) }));
        } else {
          const pts = wobHex(x, t.y, R - 0.6, seedOf(t, 83)), tr = regT('S');
          g.append(el('polygon', { points: pts, fill: sep.spot, transform: tr }));
          g.append(el('polygon', { points: pts, fill: `url(#${P}g${sep.d})`, transform: tr }));
        }
        // the Blue key drum: a hand-drawn keyline round the tile
        g.append(el('polygon', { points: wobHex(x, t.y, R - 0.8, seedOf(t, 7), 0.9), fill: 'none', stroke: tex('B', 100), 'stroke-width': 2.1, 'stroke-linejoin': 'round', transform: regT('B'), style: MUL, opacity: starve('B', x) }));
        if (t.sel) {
          // a knocked-out ring just inside the edge, and a fat fluoro-pink ring printed round the outside
          g.append(el('polygon', { points: hexStr(x, t.y, R - 5.5), fill: 'none', stroke: PAPERF, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }));
          const ring = wobHex(x, t.y, R + 2.6, seedOf(t, 11), 0.6);
          g.append(el('polygon', { points: ring, fill: 'none', stroke: PAPERF, 'stroke-width': 5.6, 'stroke-linejoin': 'round' }));
          g.append(el('polygon', { points: ring, fill: 'none', stroke: tex('P', 100), 'stroke-width': 4.2, 'stroke-linejoin': 'round', transform: regT('P'), style: MUL }));
        }
      },
      ink(t, H) { return null; },
    },

    font: {
      letter(g, t, H) {
        const base = { x: t.x, y: t.y - 5, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': '"Archivo Black", "Arial Black", sans-serif', 'font-size': 37 };
        const T = (a) => { const e = el('text', Object.assign({}, base, a)); e.textContent = t.letter; g.append(e); return e; };
        if (paperReads(t.bg)) {
          // knocked out to bare paper: each drum's hole lands a little differently, so the drums fringe the letter
          const ks = drumsOf(t.fill);
          for (const k of ks) T({ fill: PAPERF, transform: regT(k) });
          if (ks.length > 1) {
            const sep = sepFor(t.fill).own;
            for (const [k] of sep) for (const [j, d] of sep) if (j !== k) T({ fill: tex(j, d), transform: regT(k), style: MUL });
            T({ fill: PAPERF, transform: regMid(ks[0], ks[1]) });
          }
          T({ fill: 'none', stroke: tex('B', 100), 'stroke-width': 1.5, 'stroke-linejoin': 'round', transform: regT('B'), style: MUL, opacity: starve('B', t.x) });
        } else {
          // on pale stock there is nothing to knock out to: the letter is overprinted on the Blue and Pink drums
          // (a deep riso indigo where they meet, a pink and a blue fringe where they miss)
          T({ fill: tex('P', 100), transform: regT('P'), style: MUL });
          T({ fill: tex('B', 100), transform: regT('B'), style: MUL });
        }
      },
    },

    counts: {
      count(g, t, H) {
        const s = String(t.n), wide = s.length > 1, ks = drumsOf(t.fill);
        // a punched-out paper oval, the number printed in Blue
        g.append(el('ellipse', { cx: t.x, cy: t.y + 26.5, rx: wide ? 14.5 : 10.5, ry: 9.6, fill: PAPERF, transform: regT(ks[0]) }));
        const e = el('text', { x: t.x + 0.3, y: t.y + 27.4, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': '"Space Mono", "Courier New", monospace', 'font-weight': 700, 'font-size': 15, 'letter-spacing': wide ? -0.6 : 0, fill: tex('B', 100), transform: regT('B'), style: MUL, opacity: starve('B', t.x) });
        e.textContent = s; g.append(e);
      },
    },

    walls: {
      wall(g, pts, H) {
        // ONE continuous run: knocked out of the tiles, then drawn on all three drums (a riso "rich black"),
        // each drum's line drawn by hand on its own separation, so the fringes change colour along the run
        const s0 = Math.round(pts[0] * 17 + pts[1] * 23 + 9000), mx = (pts[0] + pts[pts.length - 2]) / 2;
        g.append(el('path', { d: wobLine(pts, s0, 0.3), fill: 'none', stroke: PAPERF, 'stroke-width': 15, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        for (const k of ['Y', 'P', 'B']) g.append(el('path', { d: wobLine(pts, s0 + k.charCodeAt(0)), fill: 'none', stroke: tex(k, 100), 'stroke-width': 8.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: regT(k), style: MUL, opacity: starve(k, mx) }));
      },
    },

    trail: {
      trail(g, pts, H, info) {
        // one continuous fluoro-pink line through the tile centres, printed down a knocked-out paper lane.
        // It runs under the traced tiles' letters and counts: they punch the lane and are restacked over the line.
        const flat = pts.flat(), d = wobLine(flat, 7771 + flat.length, 0.35, 6), lane = el('g', {}), top = el('g', {});
        const board = typeof document !== 'undefined' && document.getElementById('board');
        if (board && info && info.cells && info.cells.length) {
          const id = P + 'tk' + (++UID), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs) - 60, y0 = Math.min(...ys) - 60;
          const box = { x: x0, y: y0, width: Math.max(...xs) - x0 + 60, height: Math.max(...ys) - y0 + 60 };
          const m = el('mask', Object.assign({ id, maskUnits: 'userSpaceOnUse' }, box)), ko = el('g', {});
          m.append(el('rect', Object.assign({ fill: '#fff' }, box)), ko);
          info.cells.forEach((c, i) => {
            const tg = board.querySelector(`g.tile[data-i="${c}"]`); if (!tg || !pts[i]) return;
            for (const [node, b] of marksOf(tg, pts[i][0], pts[i][1])) { ko.append(cloneMark(node, b, true, 2.4)); top.append(cloneMark(node, b, false)); }
          });
          g.append(m); lane.setAttribute('mask', `url(#${id})`);
        }
        lane.append(el('path', { d, fill: 'none', stroke: PAPERF, 'stroke-width': 13.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        g.append(lane, el('path', { d, fill: 'none', stroke: tex('P', 100), 'stroke-width': 7.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: regT('P'), style: MUL }), top);
      },
    },

    party: {
      start(ctx, W, Ht, cx, cy, H, info) {
        // a three-ink flurry of misregistered hexes, bars, stars and squiggles, and a pink SOLVED! rubber stamp
        const bw = info && info.board && info.board.width ? info.board.width : Math.min(W, Ht) * 0.7, s = Math.max(0.6, Math.min(1.6, bw / 470));
        const pat = {}, mk = (k, d) => { const p = ctx.createPattern(plate(k, d).cv, 'repeat'); try { p.setTransform(new DOMMatrix([0.62 * s, 0, 0, 0.62 * s, 0, 0])); } catch (e) {} return p; };
        for (const k of ['P', 'Y', 'B']) pat[k + 100] = mk(k, 100);
        pat.P50 = mk('P', 50); pat.B60 = mk('B', 60); pat.Y70 = mk('Y', 70);
        const R = rng((Math.random() * 1e9) | 0), mixes = [['P'], ['Y'], ['B'], ['P', 'Y'], ['Y', 'B'], ['B', 'P']], ps = [];
        for (let i = 0; i < 150; i++) {
          const a = R() * Math.PI * 2, sp = (2.5 + Math.pow(R(), 0.7) * 10.5) * s;
          ps.push({ x: cx + (R() - 0.5) * bw * 0.35, y: cy + (R() - 0.5) * bw * 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.85 - 3.2 * s, rot: R() * 6.3, vr: (R() - 0.5) * 0.16, kind: R(), ks: mixes[(R() * 6) | 0], sz: (1 + R() * 0.8) * s * 1.35, dl: R() * 220, scr: R() < 0.35 });
        }
        const st = solvedStamp(), sw = Math.min(W * 0.8, bw * 0.52), sh = sw * 76 / 140, sx = cx + bw * 0.06, sy = cy - bw * 0.03;
        const fill = (p, k) => (p.scr ? (k === 'P' ? pat.P50 : k === 'B' ? pat.B60 : pat.Y70) : pat[k + 100]);
        const shape = (p, k) => {
          const c = ctx, f = fill(p, k);
          if (p.kind < 0.4) { c.fillStyle = f; c.beginPath(); for (let i = 0; i < 6; i++) { const t = Math.PI / 3 * i - Math.PI / 6; c.lineTo(Math.cos(t) * 6.5, Math.sin(t) * 6.5); } c.closePath(); c.fill(); }
          else if (p.kind < 0.65) { c.fillStyle = pat[k + 100]; c.fillRect(-6, -2.4, 12, 4.8); }
          else if (p.kind < 0.85) { c.fillStyle = pat[k + 100]; c.beginPath(); c.moveTo(0, -7); c.lineTo(1.9, -1.9); c.lineTo(7, 0); c.lineTo(1.9, 1.9); c.lineTo(0, 7); c.lineTo(-1.9, 1.9); c.lineTo(-7, 0); c.lineTo(-1.9, -1.9); c.closePath(); c.fill(); }
          else { c.strokeStyle = pat[k + 100]; c.lineWidth = 2.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(-8, 0); for (let i = 1; i <= 4; i++) c.quadraticCurveTo(-8 + (i - 0.5) * 4, i % 2 ? -4.5 : 4.5, -8 + i * 4, 0); c.stroke(); }
        };
        return {
          dur: 3600, stillT: 1150,
          frame(t, k, fade) {
            const c = ctx;
            // the stamp comes down hard at ~0.4 s and stays; the flurry is printed over it
            const a = Math.min(1, Math.max(0, (t - 380) / 130));
            if (a > 0) { const sc = 1 + 0.35 * (1 - a) * (1 - a); c.save(); c.globalAlpha *= a; c.translate(sx, sy); c.rotate(-8 * Math.PI / 180); c.scale(sc, sc); c.drawImage(st, -sw / 2, -sh / 2, sw, sh); c.restore(); }
            c.globalCompositeOperation = 'multiply';
            for (const p of ps) {
              const q = Math.max(0, t - p.dl) / 16.67, tau = 34, e = tau * (1 - Math.exp(-q / tau));
              const x = p.x + p.vx * e, y = p.y + p.vy * e + 0.5 * 0.085 * s * q * q * 0.55, r = p.rot + p.vr * q;
              if (y > Ht + 40) continue;
              for (const kk of p.ks) { c.save(); c.translate(x + REG[kk][0] * 1.5 * s, y + REG[kk][1] * 1.5 * s); c.rotate(r + REG[kk][2] * 0.05); c.scale(p.sz, p.sz); shape(p, kk); c.restore(); }
            }
            c.globalCompositeOperation = 'source-over';
          },
        };
      },
    },

    preview: {
      tray(H) {
        const R = rng(11); let fl = '';
        for (let i = 0; i < 26; i++) fl += `<circle cx="${f1(-27 + R() * 54)}" cy="${f1(-20 + R() * 40)}" r="${f1(0.2 + R() * 0.45)}" fill="${R() < 0.8 ? '#5a4a38' : C.B}" opacity="${f1(0.2 + R() * 0.4)}"/>`;
        const cm = (x, y, sx, sy, col, dx, dy) => `<path d="M${x + dx} ${y + sy * 6 + dy}h${sx * 4}M${x + sx * 6 + dx} ${y + dy}v${sy * 4}" stroke="${col}" stroke-width=".6" fill="none" style="${MUL}"/>`;
        let marks = '';
        for (const [col, dx, dy] of [[C.Y, -0.5, 0.5], [C.P, 0.5, -0.4], [C.B, 0, 0]]) marks += cm(-27, -20, 1, 1, col, dx, dy) + cm(27, -20, -1, 1, col, dx, dy) + cm(-27, 20, 1, -1, col, dx, dy) + cm(27, 20, -1, -1, col, dx, dy) + `<g transform="translate(${18 + dx} ${-1 + dy})" stroke="${col}" stroke-width=".5" fill="none" style="${MUL}"><circle r="2.4"/><path d="M-4.5 0h9M0 -4.5v9"/></g>`;
        const bar = [C.P, C.Y, C.B, '#f44b0d', '#5fae4a', '#5a3a95'].map((c, i) => `<rect x="${-21 + i * 3.6}" y="12" width="3.1" height="3" fill="${c}" style="${MUL}"/>`).join('');
        const head = [[C.Y, 0.5, 0.5], [C.P, 0.25, -0.2], [C.B, 0, 0]].map(([c, dx, dy]) => `<text x="${-21 + dx}" y="${-8 + dy}" font-family="Archivo Black, Arial Black, sans-serif" font-size="5.6" fill="${c}" style="${MUL}">HEXALEXAGON</text>`).join('');
        const stamp = `<g transform="translate(-9 4) rotate(-7)" opacity=".85"><rect x="-10" y="-4.5" width="20" height="9" rx="1" fill="none" stroke="#e0379a" stroke-width=".7"/><text x="0" y=".3" text-anchor="middle" dominant-baseline="central" font-family="Rubik Mono One, Arial Black, sans-serif" font-size="4" fill="#e0379a">№ 019</text></g>`;
        return svgW(`<rect x="-28" y="-21" width="56" height="42" fill="${C.paper}"/>${fl}${marks}${head}${stamp}${bar}<text x="22" y="17" text-anchor="end" font-family="Reenie Beanie, cursive" font-size="5.5" fill="#5e5a55" opacity=".8">19/200</text>`);
      },
      finish(H) {
        const a = pvId(), b = pvId();
        return svgW(`<defs>${dotPat(a, C.P, 2.6, 0.95, 18)}${dotPat(b, C.B, 2.4, 0.6, 72)}</defs><polygon points="${pvHex(0, 0, 18)}" fill="${C.paper}"/><polygon points="${pvHex(-0.7, 0.7, 18)}" fill="${C.Y}" style="${MUL}"/><polygon points="${pvHex(0.8, -0.6, 18)}" fill="url(#${a})" style="${MUL}"/><polygon points="${pvHex(0.3, 0.4, 17.6)}" fill="none" stroke="${C.B}" stroke-width="1.1" style="${MUL}"/>`);
      },
      font(H) {
        const a = pvId(), L = (x, ch) => `<text x="${x - 0.6}" y="${3.6 + 0.6}" fill="#ff8a6a" style="${MUL}">${ch}</text><text x="${x}" y="3.6" fill="${C.paper}">${ch}</text><text x="${x + 0.4}" y="4" fill="none" stroke="${C.B}" stroke-width=".8" style="${MUL}">${ch}</text>`;
        return svgW(`<defs>${dotPat(a, C.P, 2.4, 0.9, 18)}</defs><rect x="-28" y="-21" width="56" height="42" fill="${C.Y}"/><rect x="-28" y="-21" width="56" height="42" fill="url(#${a})" style="${MUL}"/><g font-family="Archivo Black, Arial Black, sans-serif" font-size="24" text-anchor="middle" dominant-baseline="central">${L(-10, 'R')}${L(10, 'Z')}</g>`);
      },
      counts(H) {
        const a = pvId();
        return svgW(`<defs>${dotPat(a, C.P, 2.6, 1.1, 18)}</defs><polygon points="${pvHex(0, -14, 30)}" fill="${C.B}"/><polygon points="${pvHex(0.8, -14.6, 30)}" fill="url(#${a})" style="${MUL}"/><ellipse cx="0.6" cy="4" rx="9.5" ry="8.6" fill="${C.paper}"/><text x="0.8" y="4.8" text-anchor="middle" dominant-baseline="central" font-family="Space Mono, Courier New, monospace" font-weight="700" font-size="13" fill="${C.B}">7</text>`);
      },
      walls(H) {
        const d = 'M-20 -14L-4 -5L-4 13L12 21', lane = `<path d="${d}" stroke="${C.paper}" stroke-width="7.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
        const ink = [[C.Y, -0.8, 0.8], [C.P, 0.8, -0.6], [C.B, 0.2, 0.3]].map(([c, dx, dy]) => `<path d="${d}" transform="translate(${dx} ${dy})" stroke="${c}" stroke-width="4.3" fill="none" stroke-linecap="round" stroke-linejoin="round" style="${MUL}"/>`).join('');
        return svgW(`<polygon points="${pvHex(-25, 4, 24)}" fill="#f49310"/><polygon points="${pvHex(17, -4, 24)}" fill="#147bb0"/>${lane}${ink}`);
      },
      trail(H) {
        const d = 'M-22 8L-2 -6L20 -6', a = pvId();
        return svgW(`<defs>${dotPat(a, C.B, 2.4, 0.8, 72)}</defs><rect x="-28" y="-21" width="56" height="42" fill="#8fb149"/><rect x="-28" y="-21" width="56" height="42" fill="url(#${a})" style="${MUL}"/><path d="${d}" stroke="${C.paper}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" transform="translate(.8 -.6)" stroke="${C.P}" stroke-width="3.8" fill="none" stroke-linecap="round" stroke-linejoin="round" style="${MUL}"/>`);
      },
      party(H) {
        const R = rng(77); let s = '';
        for (let i = 0; i < 16; i++) {
          const x = -25 + R() * 50, y = -18 + R() * 36, a = (R() * 180) | 0, kind = R(), ks = [['P'], ['Y'], ['B'], ['P', 'Y'], ['Y', 'B'], ['B', 'P']][(R() * 6) | 0];
          if (Math.abs(x - 6) < 15 && Math.abs(y - 4) < 8) continue;
          for (const k of ks) {
            const o = { P: [0.7, -0.5], Y: [-0.6, 0.6], B: [0.2, 0.3] }[k], tr = `translate(${f1(x + o[0])} ${f1(y + o[1])}) rotate(${a})`;
            s += kind < 0.45 ? `<polygon points="${pvHex(0, 0, 2.8)}" transform="${tr}" fill="${C[k]}" style="${MUL}"/>` : kind < 0.75 ? `<rect x="-2.6" y="-1" width="5.2" height="2" transform="${tr}" fill="${C[k]}" style="${MUL}"/>` : `<path d="M0-3.4L.9-.9 3.4 0 .9.9 0 3.4-.9.9-3.4 0-.9-.9Z" transform="${tr}" fill="${C[k]}" style="${MUL}"/>`;
          }
        }
        return svgW(`<rect x="-28" y="-21" width="56" height="42" fill="${C.paper}"/>${s}<g transform="translate(6 4) rotate(-8)" style="${MUL}"><rect x="-14" y="-5.5" width="28" height="11" rx="1.4" fill="none" stroke="#e0379a" stroke-width="1"/><text x="0" y=".4" text-anchor="middle" dominant-baseline="central" font-family="Rubik Mono One, Arial Black, sans-serif" font-size="5" fill="#e0379a">SOLVED!</text></g>`);
      },
    },
  };
})());
