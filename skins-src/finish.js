// Finish skins: the classic tile finishes remade as physical tiles, each lit by one window up and to the left.
// Every finish is a per-pixel model (height field -> normals -> light, plus the material's own optics), baked once per
// state and variant into colour-free maps, then composed per fill colour (cheap) into an uncompressed BMP blob: URL that
// the board shows as one <image> per tile. Picked tiles turn to the pale side of the material (the game's cream), keep
// their colour on an edge, and lift: their shadow then falls on the neighbours (the group is moved to the top).
//   pillow  Pillow        an upholstered cushion: stuffed cotton twill, piped seam, gathers at the corners
//   bevel   Bevelled      a machined aluminium tile, dyed by anodising, with diamond-cut chamfers
//   glazed  Glazed Tile   a handmade ceramic tile: thick glaze that pools and breaks at the rim, crazing, the window in it
//   wire    Pencil Outline coloured pencil on a card of drawing paper: wax caught on the paper's tooth
//   sticker Sticker       a die-cut gloss vinyl sticker with its white border, a corner lifting
//   stamp   Rubber Stamp  a rubber-stamp impression on card: ink squeezed to the edges, mottled, salted by the paper
//   gem     Folded Paper  a hexagon folded from kami: mountain creases to the corners, the edges hemmed under
//   wood    Woodgrain     a dyed sycamore tile: flat-sawn figure, end grain drinking the dye at two edges, satin lacquer
//   bubble  Soap Bubble   a surface bubble of dyed solution: thin-film interference, Fresnel rim, window, meniscus
defSkins((() => {
  // ---------- geometry ----------
  const X0 = -47, Y0 = -53, BW = 104, BH = 116;    // the sprite box in board units, about the tile centre
  const KM = 2.3, KP = 1.5;                         // px per board unit: board sprites, panel previews
  const AP = 41.6;                                  // apothem of a tile (the classic polygon, r 47 plus its 3-unit stroke)
  const n3 = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
  const LV = n3(-0.45, -0.64, 0.62), LH = (() => { const l = Math.hypot(LV[0], LV[1]); return [LV[0] / l, LV[1] / l]; })();
  const HV = n3(LV[0], LV[1], LV[2] + 1);           // Blinn half vector for a camera straight above
  const LIFT = { sc: 1.035, ox: -0.8, oy: -1.1 };   // a picked tile: a touch bigger, nudged towards the light
  const CREAM = '#fff6dc';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ---------- colour ----------
  const S2L = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; S2L[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
  let ENC = null;                                   // linear light -> soft shoulder -> sRGB byte, tabled over sqrt(x)
  const encInit = () => { ENC = new Uint8Array(4098); for (let i = 0; i <= 4097; i++) { const u = i / 4096, x = 4 * u * u, t = x < 0.8 ? x : 0.8 + 0.2 * (1 - Math.exp(-(x - 0.8) / 0.2)); const s = t <= 0.0031308 ? 12.92 * t : 1.055 * t ** (1 / 2.4) - 0.055; ENC[i] = clamp(Math.round(s * 255), 0, 255); } };
  const enc = (x) => (x <= 0 ? 0 : x >= 4 ? ENC[4096] : ENC[(Math.sqrt(x * 0.25) * 4096) | 0]);
  let cx2d = null;
  const RGB = new Map();
  function rgbOf(c) {                               // any CSS colour -> [r, g, b] bytes
    c = String(c || '#888888').trim(); if (RGB.has(c)) return RGB.get(c);
    let s = c, out;
    if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + [...s.slice(1)].map((h) => h + h).join('');
    if (/^#[0-9a-f]{6}/i.test(s)) out = [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    else { try { if (!cx2d) cx2d = document.createElement('canvas').getContext('2d'); cx2d.fillStyle = '#888888'; cx2d.fillStyle = s; const f = cx2d.fillStyle; out = f[0] === '#' ? [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16)) : (f.match(/[\d.]+/g) || [136, 136, 136]).slice(0, 3).map(Number); } catch (e) { out = [136, 136, 136]; } }
    RGB.set(c, out); return out;
  }
  const linOf = (c) => rgbOf(c).map((v) => S2L[clamp(Math.round(v), 0, 255)]);
  const lumL = (l) => 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  const hexOf = (l) => '#' + l.map((v) => clamp(Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)), 0, 255).toString(16).padStart(2, '0')).join('');

  // ---------- random + noise ----------
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; };
  const hs = (...a) => { let h = 2166136261; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h >>> 0; };
  function vnoise(seed) {                           // value noise in [0,1]
    const r = rng(seed), p = new Uint8Array(512), V = new Float32Array(256), q = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [q[i], q[j]] = [q[j], q[i]]; }
    for (let i = 0; i < 512; i++) p[i] = q[i & 255]; for (let i = 0; i < 256; i++) V[i] = r();
    return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), X = xi & 255, Y = yi & 255;
      const a = V[p[p[X] + Y]], b = V[p[p[X + 1] + Y]], c = V[p[p[X] + Y + 1]], d = V[p[p[X + 1] + Y + 1]];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  }
  const fbm = (n, x, y, o) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * n(x, y); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 5.3; } return s / t; };
  function worley(seed) {                           // F2 - F1: ~0 on the cell walls (crackle)
    return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const h = Math.imul(((xi + i) * 73856093) ^ ((yi + j) * 19349663) ^ seed, 0x9E3779B1) >>> 0, h2 = Math.imul(h ^ (h >>> 15), 0x85EBCA6B) >>> 0;
        const dx = xi + i + 0.1 + 0.8 * (h & 1023) / 1024 - x, dy = yi + j + 0.1 + 0.8 * (h2 & 1023) / 1024 - y, d = dx * dx + dy * dy;
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
      return Math.sqrt(f2) - Math.sqrt(f1); };
  }
  const ph = (i, j, s) => { let h = Math.imul(i * 374761393 + j * 668265263 ^ s, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ---------- the hexagon ----------
  function sdHex(x, y, a) {                          // exact distance to a pointy-top hexagon of apothem a (negative inside)
    let px = Math.abs(y), py = Math.abs(x);
    const dt = -0.866025404 * px + 0.5 * py;
    if (dt < 0) { px -= 2 * dt * -0.866025404; py -= 2 * dt * 0.5; }
    const lim = 0.577350269 * a, cx = px < -lim ? -lim : px > lim ? lim : px, qx = px - cx, qy = py - a;
    return Math.hypot(qx, qy) * (qy < 0 ? -1 : 1);
  }
  const sdR = (x, y, a, rc) => sdHex(x, y, a - rc) - rc;
  const edgeN = (x, y) => {                          // outward normal of the nearest hexagon side
    const ang = Math.atan2(y, x), k = Math.round((ang / (Math.PI / 3))), a = k * Math.PI / 3;
    return [Math.cos(a), Math.sin(a)];
  };
  const SIDE = Array.from({ length: 6 }, (_, k) => [Math.cos((Math.PI / 3) * k), Math.sin((Math.PI / 3) * k)]);   // outward normals of the six sides
  const CORN = Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 180) * (60 * k - 90); return [Math.cos(a), Math.sin(a)]; });   // top, upper-right, lower-right, bottom, lower-left, upper-left

  // ---------- maps ----------
  function maps(K) {
    const w = Math.round(BW * K), h = Math.round(BH * K), n = w * h;
    return { K, w, h, A: new Float32Array(n), D: new Float32Array(n), S: new Float32Array(n), M: new Float32Array(n), SH: new Float32Array(n), Hg: new Float32Array(n), T: null, SC: null, TN: null };
  }
  function blur(a, w, h, r, passes = 3) {           // box blur, run three times (about a gaussian)
    r = Math.max(1, Math.round(r)); const t = new Float32Array(a.length), d = 2 * r + 1;
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / d; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
      for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / d; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    }
    return a;
  }
  // a cast shadow: every pixel of the body is thrown down-right by its height above the tray, then softened
  const SHC = new Map();                              // shadows that depend only on the outline are shared by every variant
  function shadow(m, base, heights, scale, soft, op, key) {
    const { w, h, K, A, Hg } = m, ck = key && !heights ? key + base + scale + soft + K : null;
    if (ck && SHC.has(ck)) { const b = SHC.get(ck); for (let i = 0; i < b.length; i++) m.SH[i] = 1 - (1 - m.SH[i]) * (1 - Math.min(1, b[i]) * op); return; }
    const b = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const a = A[i]; if (a <= 0) continue;
      const z = (base + (heights ? Hg[i] : 0)) * scale * K, fx = x + -LH[0] * z, fy = y + -LH[1] * z, ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy;
      if (ix < 0 || iy < 0 || ix >= w - 1 || iy >= h - 1) continue;
      const o = iy * w + ix; b[o] += a * (1 - u) * (1 - v); b[o + 1] += a * u * (1 - v); b[o + w] += a * (1 - u) * v; b[o + w + 1] += a * u * v;
    }
    blur(b, w, h, soft * K);
    if (ck) SHC.set(ck, b);
    for (let i = 0; i < b.length; i++) m.SH[i] = 1 - (1 - m.SH[i]) * (1 - Math.min(1, b[i]) * op);
  }
  // normals from the height field (units), into nx, ny, nz arrays
  function normals(m) {
    const { w, h, K, Hg } = m, n = w * h, NX = new Float32Array(n), NY = new Float32Array(n), NZ = new Float32Array(n), k = K / 2;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const gx = (Hg[x < w - 1 ? i + 1 : i] - Hg[x > 0 ? i - 1 : i]) * k, gy = (Hg[y < h - 1 ? i + w : i] - Hg[y > 0 ? i - w : i]) * k, l = Math.sqrt(gx * gx + gy * gy + 1);
      NX[i] = -gx / l; NY[i] = -gy / l; NZ[i] = 1 / l;
    }
    return { NX, NY, NZ };
  }
  // a cavity term: how far a pixel sits below its surroundings (for occlusion, and where glaze pools)
  function cavity(m, r) { const c = Float32Array.from(m.Hg); blur(c, m.w, m.h, r * m.K, 2); for (let i = 0; i < c.length; i++) c[i] -= m.Hg[i]; return c; }
  // every pixel of the sprite: its board position (x, y), index, and where that falls on the tile body (bx, by): a
  // picked tile is drawn a touch bigger and nudged towards the light
  const pix = (m, f, st = m.st) => { const { w, h, K } = m, sc = st ? 1 / LIFT.sc : 1, ox = st ? LIFT.ox : 0, oy = st ? LIFT.oy : 0;
    for (let py = 0, i = 0; py < h; py++) { const y = Y0 + (py + 0.5) / K, by = (y - oy) * sc; for (let px = 0; px < w; px++, i++) { const x = X0 + (px + 0.5) / K; f(x, y, i, (x - ox) * sc, by); } } };

  // the room, as seen in anything glossy: one tall window up and to the left (the light), a pale ceiling, dim walls
  const SKY = n3(LH[0] * 0.33, LH[1] * 0.33, 0.94);  // a skylight a little off the zenith, the same way
  function env(rx, ry, rz) {
    const hl = Math.hypot(rx, ry) || 1e-6, el = Math.atan2(rz, hl), daz = Math.atan2((rx * LH[1] - ry * LH[0]) / hl, (rx * LH[0] + ry * LH[1]) / hl);
    // walls and floor dim, the ceiling paler, the wall round the window lit by it
    let e = el < 0 ? 0.035 : 0.05 + 0.12 * Math.sin(el) + 0.3 * Math.exp(-((daz / 0.85) ** 2)) * (1 - ss(0.9, 1.3, el));
    // the window: from just above the sill to well up the wall, a cross of glazing bars
    const win = (1 - ss(0.36, 0.42, Math.abs(daz))) * ss(0.02, 0.08, el) * (1 - ss(0.95, 1.02, el));
    if (win > 0) e += 6.5 * win * (1 - 0.85 * Math.exp(-(((daz + 0.13) / 0.012) ** 2))) * (1 - 0.85 * Math.exp(-(((el - 0.6) / 0.012) ** 2)));
    const s = rx * SKY[0] + ry * SKY[1] + rz * SKY[2];
    if (s > 0.9) e += 1.2 * ss(0.955, 0.985, s);
    return e;
  }
  const fres = (f0, c) => f0 + (1 - f0) * (1 - c) ** 5;
  const CAMH = 260;                                  // a camera a little way above each tile: the view (and its reflections) sweep across it

  // ---------- compose a sprite for one fill ----------
  function compose(m, fl, o) {
    if (!ENC) encInit();
    const { w, h, A, D, S, M, SH, T, SC, TN } = m, n = w * h, out = new ImageData(w, h), px = out.data, oth = o.other, mul = !!o.mul, tint = o.tint;
    let tab = null;
    if (T) { tab = [new Float32Array(513), new Float32Array(513), new Float32Array(513)]; for (let c = 0; c < 3; c++) { const lf = Math.log(Math.max(1e-4, fl[c])); for (let q = 0; q <= 512; q++) tab[c][q] = Math.exp(lf * q / 128); } }
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const a = A[i], sh = SH[i];
      if (a <= 0.002) { if (sh > 0.002) { px[j + 3] = Math.round(sh * 255); } continue; }
      const mi = M[i]; let r, g, b;
      if (tab) { const q = clamp(T[i] * 128, 0, 512) | 0; r = tab[0][q]; g = tab[1][q]; b = tab[2][q]; } else { r = fl[0]; g = fl[1]; b = fl[2]; }
      if (mul) { r *= oth[0]; g *= oth[1]; b *= oth[2]; }
      r = oth[0] + (r - oth[0]) * mi; g = oth[1] + (g - oth[1]) * mi; b = oth[2] + (b - oth[2]) * mi;
      if (TN) { const t = TN[i]; r *= 1 + (tint[0] - 1) * t; g *= 1 + (tint[1] - 1) * t; b *= 1 + (tint[2] - 1) * t; }
      const d = D[i], s = S[i];
      if (SC) { const k = SC[i]; r = r * d + s * (1 - k + k * fl[0]); g = g * d + s * (1 - k + k * fl[1]); b = b * d + s * (1 - k + k * fl[2]); }
      else { r = r * d + s; g = g * d + s; b = b * d + s; }
      const oa = a + sh * (1 - a), f = a / oa;
      px[j] = enc(r) * f; px[j + 1] = enc(g) * f; px[j + 2] = enc(b) * f; px[j + 3] = Math.round(oa * 255);
    }
    return out;
  }

  // ---------- images: uncompressed BMP blob: URLs for the board (no PNG encode), PNG data: URLs for previews ----------
  const KEEP = [];
  function bmpURL(id) {
    const w = id.width, h = id.height, src = id.data, hdr = 138, size = hdr + w * h * 4, buf = new ArrayBuffer(size), dv = new DataView(buf), u8 = new Uint8Array(buf);
    u8[0] = 0x42; u8[1] = 0x4D; dv.setUint32(2, size, true); dv.setUint32(10, hdr, true);
    dv.setUint32(14, 124, true); dv.setInt32(18, w, true); dv.setInt32(22, -h, true); dv.setUint16(26, 1, true); dv.setUint16(28, 32, true); dv.setUint32(30, 3, true); dv.setUint32(34, w * h * 4, true);
    dv.setInt32(38, 2835, true); dv.setInt32(42, 2835, true); dv.setUint32(54, 0x00FF0000, true); dv.setUint32(58, 0x0000FF00, true); dv.setUint32(62, 0x000000FF, true); dv.setUint32(66, 0xFF000000, true); dv.setUint32(70, 0x73524742, true);
    for (let i = 0, n = w * h * 4; i < n; i += 4) { const d = hdr + i; u8[d] = src[i + 2]; u8[d + 1] = src[i + 1]; u8[d + 2] = src[i]; u8[d + 3] = src[i + 3]; }
    let u; try { u = URL.createObjectURL(new Blob([buf], { type: 'image/bmp' })); } catch (e) { return pngURL(id); }
    try { const im = new Image(); im.src = u; if (im.decode) im.decode().catch(() => {}); KEEP.push(im); } catch (e) {}
    return u;
  }
  function pngURL(id) { const c = document.createElement('canvas'); c.width = id.width; c.height = id.height; c.getContext('2d').putImageData(id, 0, 0); return c.toDataURL('image/png'); }

  // =====================================================================================================
  //  THE MATERIALS. Each model(m, st, v) fills the maps for state st (0 resting, 1 picked) and variant v.
  // =====================================================================================================
  const U = {};

  // ---- Pillow: an upholstered cushion. Cotton twill pulled over a stuffed pad, a piped seam round the edge (the cord
  // stands proud and catches the light), the cover gathering into small folds at each corner, the stitching puckering
  // the seam. Diffuse cloth with a soft fibre sheen; a picked cushion has a cream cover and keeps its coloured piping.
  U.pillow = {
    V: 2, mul: false, other: (st) => linOf(st ? '#f1e8d4' : '#ffffff'),
    model(m, st, v) {
      const nA = vnoise(11 + v), nB = vnoise(23 + v), nS = vnoise(37), r = rng(91 + v * 7), ph0 = Array.from({ length: 6 }, () => r() * 6.28), amp = Array.from({ length: 6 }, () => 0.7 + r() * 0.6);
      const TW = new Float32Array(m.w * m.h);
      pix(m, (x, y, i, bx, by) => {
        const sd = sdR(bx, by, AP, 6.5), d = -sd;
        m.A[i] = sat(0.5 - sd * m.K * (st ? LIFT.sc : 1));
        if (d < -1) return;
        // the folds fanning in from each corner, where the cover gathers
        let fold = 0;
        for (let k = 0; k < 6; k++) { const s = 48 - (bx * CORN[k][0] + by * CORN[k][1]); if (s > 30) continue; const wv = bx * -CORN[k][1] + by * CORN[k][0], th = Math.atan2(wv, Math.max(0.5, s)); fold += amp[k] * 1.1 * Math.cos(th * 6 + ph0[k]) * ss(2.5, 7, s) * Math.exp(-s / 12) * (1 - ss(18, 30, s)); }
        // the pad: the cover stretched over stuffing takes a smooth inflated shape (a product over the six sides: no
        // ridges to the corners), steep at the seam, a full crown, drawn down into the corners
        const dd = Math.max(0, d - 2.7); let gp = 1; const ap = AP - 2.4;
        for (let k = 0; k < 6; k++) gp *= Math.max(0, 1 - (bx * SIDE[k][0] + by * SIDE[k][1]) / ap);
        let hp = 13 * Math.pow(gp, 0.42);
        hp += fold * ss(0, 3, dd);
        const ang = Math.atan2(by, bx);
        hp += 0.28 * Math.sin(ang * 42 + 2 * nS(Math.cos(ang) * 8 + 20, Math.sin(ang) * 8 + 20)) * Math.exp(-dd / 1.8) * ss(0, 0.6, dd);   // puckering at the stitch line
        hp += 0.25 * (fbm(nA, bx / 9, by / 9, 2) - 0.5);                                                       // the stuffing is not even
        // the piping cord: a round bead along the seam
        const pc = 1.45, pd = d - 1.5, cord = pd > -pc && pd < pc ? Math.sqrt(pc * pc - pd * pd) : 0;
        const join = ss(2.4, 3.4, d);
        m.Hg[i] = Math.max(cord + 0.5, hp * join + (1 - join) * 0.4);
        m.M[i] = st ? (d < 3.1 ? 1 : 0) : 1;
        // twill: diagonal ribs (raised, so they take the light), slubby yarn, a little heather in the dye
        const tw = Math.sin((bx - by) * 2.2 + 0.8 * nB(bx * 0.4, by * 0.4)) * 0.5 + 0.5;
        m.Hg[i] += 0.05 * tw * join;
        TW[i] = 0.025 * (tw - 0.5) + 0.06 * (fbm(nB, bx * 0.3, by * 1.8, 2) - 0.5) + 0.035 * (nB(bx * 1.2 + 9, by * 1.2) - 0.5);
      });
      const { NX, NY, NZ } = normals(m), cav = cavity(m, 2.5);
      for (let i = 0; i < m.A.length; i++) {
        if (m.A[i] <= 0) continue;
        const nl = NX[i] * LV[0] + NY[i] * LV[1] + NZ[i] * LV[2], wrap = Math.max(0, (nl + 0.25) / 1.25), ao = sat(1 - cav[i] * 0.22);
        const sheen = 0.12 * (1 - NZ[i]) ** 1.5 * Math.max(0, nl + 0.2);
        m.D[i] = (0.28 * ao * (0.7 + 0.3 * NZ[i]) + 0.95 * wrap) * (1 + TW[i]) + sheen;
        const nh = Math.max(0, NX[i] * HV[0] + NY[i] * HV[1] + NZ[i] * HV[2]);
        m.S[i] = 0.035 * nh ** 14;
      }
      if (st) { shadow(m, 6, true, 0.85, 4.2, 0.4); shadow(m, 2, false, 0.8, 1.6, 0.18, 'pillow' + st); }
      else { shadow(m, 1.6, true, 0.3, 1.9, 0.45); shadow(m, 0.4, false, 0.8, 0.7, 0.35, 'pillow' + st); }
    },
  };

  // ---- Bevelled: a machined aluminium tile, anodised in its colour: a bead-blasted face (matte, a faint sparkle) and
  // six 32-degree chamfers cut afterwards with a diamond tool, so they are bare polished metal mirroring the room: the
  // one facing the window blazes, the far ones go dark. Picked: the face is fly-cut back to bare metal (the cutter's
  // arcs and their anisotropic sheen) and the chamfers keep the colour.
  U.bevel = {
    V: 1, mul: false, other: () => [0.86, 0.87, 0.89],
    model(m, st) {
      const cw = 4.4, slope = 0.62, nG = vnoise(5), FC = [-118, -30];
      m.SC = new Float32Array(m.w * m.h);
      pix(m, (x, y, i, bx, by) => {
        const sd = sdR(bx, by, AP, 1.4), d = -sd;
        const a = sat(0.5 - sd * m.K); m.A[i] = a; if (a <= 0) return;
        const t = ss(cw - 0.45, cw + 0.25, d), sl = slope * (1 - t) * ss(-0.3, 0.5, d) + (1 - ss(0, 0.5, d)) * 2.2 * (1 - t);
        const gx = sdR(bx + 0.05, by, AP, 1.4) - sd, gy = sdR(bx, by + 0.05, AP, 1.4) - sd, gl = Math.hypot(gx, gy) || 1, ox = gx / gl, oy = gy / gl;
        let nx = ox * sl, ny = oy * sl, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
        m.Hg[i] = Math.min(d, cw) * slope;
        const vx = -bx / 420, vy = -by / 420, vl = Math.hypot(vx, vy, 1), Vx = vx / vl, Vy = vy / vl, Vz = 1 / vl;   // the camera's distance: each chamfer's reflection sweeps a little along it
        const vn = Vx * nx + Vy * ny + Vz * nz, rx = 2 * vn * nx - Vx, ry = 2 * vn * ny - Vy, rz = 2 * vn * nz - Vz;
        const ch = 1 - t;                                  // 1 on the chamfer
        const nl = Math.max(0, nx * LV[0] + ny * LV[1] + nz * LV[2]);
        const grain = 0.07 * (nG(bx * 1.3, by * 1.3) - 0.5) + 0.05 * (nG(bx * 3.1 + 40, by * 3.1) - 0.5);
        const spark = ph(Math.round(bx * 2.2), Math.round(by * 2.2), 77) > 0.992 ? 0.5 : 0;
        const grad = 0.5 + 0.5 * clamp(-(bx * LH[0] + by * LH[1]) / 46, -1, 1);
        if (!st) {
          // anodised face: the dyed oxide over metal, very rough: reads as a deep matte colour with a soft coloured sheen
          const face = (0.3 + 0.78 * nl) * (1 + grain) * (0.9 + 0.16 * grad);
          const chS = ch > 0 ? (0.07 + env(rx, ry, rz) * 1.25) * 0.9 * (1 + 0.06 * (nG(d * 9, bx * 0.2 + by * 0.2) - 0.5)) : 0;   // a bright studio: polished metal is only ever as light as what it sees
          m.M[i] = 1 - ch; m.D[i] = face * (1 - ch) + 0.03 * ch;
          m.S[i] = (spark * 0.25 + 0.12 * grad * grad) * (1 - ch) + chS * ch; m.SC[i] = 1 - ch;
        } else {
          // fly-cut bare face: concentric arcs, and the bright radial band where the grooves run across the light
          const qx = bx - FC[0], qy = by - FC[1], ql = Math.hypot(qx, qy), tx = -qy / ql, ty = qx / ql;
          const arc = Math.sin(ql * 2.4) * 0.5 + 0.5, aniso = Math.exp(-(((tx * LH[0] + ty * LH[1]) / 0.2) ** 2));
          const face = (0.42 + 0.22 * grad) * (1 + 0.12 * (arc - 0.5) + 0.6 * grain) + 0.42 * aniso;
          const chS = ch > 0 ? (0.07 + env(rx, ry, rz) * 1.25) * 0.85 : 0;
          m.M[i] = ch; m.D[i] = face * (1 - ch) + 0.05 * ch;
          m.S[i] = chS * ch + spark * 0.1 * (1 - ch); m.SC[i] = ch;
        }
      });
      if (st) { shadow(m, 7, false, 0.85, 4, 0.42, 'bevel' + st); shadow(m, 3, false, 0.8, 1.6, 0.2, 'bevel' + st); }
      else { shadow(m, 2.4, false, 0.85, 1.4, 0.5, 'bevel' + st); shadow(m, 0.5, false, 0.8, 0.6, 0.35, 'bevel' + st); }
    },
  };

  // ---- Glazed Tile: a handmade ceramic tile. A thick glossy glaze over a slightly pillowed body: it runs off the
  // rounded rim (thin there, so the colour breaks pale) and pools in the hollows (deeper colour, Beer-Lambert), with a
  // fine crackle of crazing and the odd pinhole. The window shows in it as a bent reflection on the shoulder.
  // Picked: a cream tin glaze with a painted band of its colour round the rim.
  U.glazed = {
    V: 2, mul: false, other: (st) => linOf(st ? '#f4ecda' : '#efe4cf'),
    model(m, st, v) {
      const nU = vnoise(301 + v), nP = vnoise(333 + v), cr = worley(4049 + v * 31), rr = rng(71 + v);
      const holes = Array.from({ length: 4 }, () => [(rr() - 0.5) * 60, (rr() - 0.5) * 62, 0.35 + rr() * 0.3]);
      const CR = new Float32Array(m.w * m.h), DD = new Float32Array(m.w * m.h);
      m.T = new Float32Array(m.w * m.h);
      pix(m, (x, y, i, bx, by) => {
        const sd = sdR(bx, by, AP, 4), d = -sd;
        m.A[i] = sat(0.5 - sd * m.K); if (d < -1) return;
        const e = 5.2, rim = d < e ? 2.6 * Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2)) : 2.6;
        let hh = rim + 0.9 * (1 - (bx * bx + by * by) / 1900) * ss(1, 8, d) + 0.5 * (fbm(nU, bx / 15, by / 15, 3) - 0.5) * ss(2, 9, d);
        for (const [hx, hy, hr] of holes) { const q = Math.hypot(bx - hx, by - hy); if (q < hr * 2) hh -= 0.14 * Math.exp(-((q / hr) ** 2)); }
        m.Hg[i] = hh; DD[i] = d;
        CR[i] = 1 - ss(0.0, 0.07, cr(bx / 6.5, by / 6.5));
      });
      const { NX, NY, NZ } = normals(m), cav = cavity(m, 4);
      for (let i = 0; i < m.A.length; i++) {
        if (m.A[i] <= 0) continue;
        const d = DD[i], px = i % m.w, py = (i / m.w) | 0, bx = X0 + (px + 0.5) / m.K, by = Y0 + (py + 0.5) / m.K;
        // glaze: thin over the rim, pooled in the hollows
        const thick = clamp(0.95 + 2.2 * cav[i] + 0.12 * (nP(bx / 4, by / 4) - 0.5), 0.6, 1.6) * (0.5 + 0.5 * ss(0.6, 5.5, d));
        const band = st ? ss(3.0, 3.6, d) * (1 - ss(6.6, 7.2, d)) : 1;
        m.M[i] = st ? band : Math.min(1, 0.82 + 0.18 * ss(0.2, 1.8, d));   // at the very lip the glaze is thin enough for the body to show
        m.T[i] = thick;
        const nl = Math.max(0, NX[i] * LV[0] + NY[i] * LV[1] + NZ[i] * LV[2]);
        const ao = sat(1 - Math.max(0, cav[i]) * 0.5);
        m.D[i] = (0.36 * ao + 0.95 * nl) * (1 - CR[i] * (st ? 0.22 : 0.1));
        const vx = -bx / CAMH, vy = -by / CAMH, vl = Math.hypot(vx, vy, 1), Vx = vx / vl, Vy = vy / vl, Vz = 1 / vl;
        const vn = Vx * NX[i] + Vy * NY[i] + Vz * NZ[i], rx = 2 * vn * NX[i] - Vx, ry = 2 * vn * NY[i] - Vy, rz = 2 * vn * NZ[i] - Vz;
        const F = fres(0.045, Math.max(0, vn)), nh = Math.max(0, NX[i] * HV[0] + NY[i] * HV[1] + NZ[i] * HV[2]);
        m.S[i] = F * env(rx, ry, rz) * 2 + 2.2 * nh ** 900 + CR[i] * 0.02 * nl;
      }
      if (st) { shadow(m, 7.5, false, 0.85, 4, 0.42, 'glazed' + st); shadow(m, 3, false, 0.8, 1.6, 0.2, 'glazed' + st); }
      else { shadow(m, 2.5, true, 0.25, 1.5, 0.5); shadow(m, 0.5, false, 0.8, 0.6, 0.35, 'glazed' + st); }
    },
  };

  // paper: a card cut from drawing paper (cartridge), its tooth and fibres, a cut edge with a hair of thickness
  function paperCard(m, st, v, seed, tooth) {
    const nT = vnoise(seed), nF = vnoise(seed + 9), nW = vnoise(seed + 17);
    pix(m, (x, y, i, bx, by) => {
      const sd = sdR(bx, by, AP + 0.6, 2.2) + 0.25 * (nW(bx * 0.7, by * 0.7) - 0.5), d = -sd;
      m.A[i] = sat(0.5 - sd * m.K); if (d < -1) return;
      const t = fbm(nT, bx * 1.05, by * 1.05, 2) * 0.75 + 0.25 * nT(bx * 2.6 + 50, by * 2.6);
      tooth[i] = t;
      m.Hg[i] = 0.9 * ss(0, 0.6, d) + 0.18 * t + 0.35 * (nW(bx / 22, by / 22) - 0.5) + 0.04 * (fbm(nF, bx * 0.25, by * 3.2, 2) - 0.5);
    });
  }
  function paperLight(m, tooth, sheen) {
    const { NX, NY, NZ } = normals(m);
    for (let i = 0; i < m.A.length; i++) {
      if (m.A[i] <= 0) continue;
      const nl = Math.max(0, NX[i] * LV[0] + NY[i] * LV[1] + NZ[i] * LV[2]);
      m.D[i] = (0.4 + 0.92 * nl) * (0.985 + 0.05 * (tooth[i] - 0.5));
      m.S[i] = sheen * Math.max(0, NX[i] * HV[0] + NY[i] * HV[1] + NZ[i] * HV[2]) ** 30;
    }
  }
  const PAPER = '#f5efe1';

  // ---- Pencil Outline: a coloured pencil drawn round a card of cream drawing paper. Wax only catches the tops of the
  // paper's tooth, more as the pressure rises; six strokes, corner to corner, each tapering in and out and overshooting a
  // little, some gone over twice. Picked: the hexagon is coloured in, hatched at a slant, and the outline pressed harder.
  U.wire = {
    V: 3, mul: true, other: () => linOf(PAPER),
    fill: (fl) => { const L = lumL(fl), L2 = L > 0.1 ? 0.1 + (L - 0.1) * 0.4 : L, k = L2 / Math.max(1e-4, L); return fl.map((c) => c * k); },   // a pencil too pale for the paper is drawn a shade deeper (keeping the order of the ramp)
    model(m, st, v) {
      const tooth = new Float32Array(m.w * m.h); paperCard(m, st, v, 501 + v, tooth);
      const r = rng(601 + v * 13), nP = vnoise(611 + v), R0 = 36.6 / 0.866025;
      const strokes = [];
      const add = (ax, ay, bx2, by2, p0, wd) => { const ov1 = 0.5 + r() * 2.6, ov2 = 0.5 + r() * 2.6, dx = bx2 - ax, dy = by2 - ay, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
        strokes.push({ ax: ax - ux * ov1 + (r() - 0.5) * 1.2, ay: ay - uy * ov1 + (r() - 0.5) * 1.2, bx: bx2 + ux * ov2 + (r() - 0.5) * 1.2, by: by2 + uy * ov2 + (r() - 0.5) * 1.2, bow: (r() - 0.5) * 1.3, p: p0, w: wd, s: r() * 50 }); };
      const press = st ? 1.12 : 0.92;
      for (let k = 0; k < 6; k++) { const a = CORN[k], b = CORN[(k + 1) % 6]; add(a[0] * R0, a[1] * R0, b[0] * R0, b[1] * R0, press * (0.85 + r() * 0.3), 1.05); if (r() < 0.45) add(a[0] * R0 + (r() - 0.5) * 1.6, a[1] * R0 + (r() - 0.5) * 1.6, b[0] * R0, b[1] * R0, 0.5 + r() * 0.2, 0.9); }
      for (const s of strokes) { s.dx = s.bx - s.ax; s.dy = s.by - s.ay; s.l2 = s.dx * s.dx + s.dy * s.dy; s.l = Math.sqrt(s.l2); s.nx = -s.dy / s.l; s.ny = s.dx / s.l; }
      m.T = new Float32Array(m.w * m.h);
      const ha = -0.95, hc = Math.cos(ha), hsn = Math.sin(ha), sp = 2.15;   // hatching: lines climbing to the right
      pix(m, (x, y, i, bx, by) => {
        if (m.A[i] <= 0) return;
        let cov = 0, den = 0;
        for (const s of strokes) {
          const qx = bx - s.ax, qy = by - s.ay, t = clamp((qx * s.dx + qy * s.dy) / s.l2, 0, 1), bow = s.bow * 4 * t * (1 - t);
          const dist = Math.abs(qx * s.nx + qy * s.ny - bow), along = t * s.l;
          if (dist > s.w + 0.8) continue;
          const taper = ss(0, 5, along) * ss(0, 6, s.l - along), P = s.p * taper * (0.82 + 0.36 * nP(along / 9 + s.s, 0.5));
          const edge = 1 - ss(s.w * 0.55, s.w + 0.6, dist);
          const c = sat((tooth[i] - (1.02 - P * 0.95)) / 0.18) * edge;
          cov = 1 - (1 - cov) * (1 - c); den = Math.max(den, P);
        }
        if (st) {   // coloured in: hatched strokes, lighter, slanting
          const u = bx * hc + by * hsn, w = -bx * hsn + by * hc, j = Math.round(u / sp), jr = ph(j, 3, 99 + v);
          const off = (jr - 0.5) * 0.7 + 0.35 * Math.sin(w * 0.11 + jr * 6), dist = Math.abs(u - j * sp - off);
          const sdIn = sdHex(bx, by, 36.6 - 0.6 + (ph(j, 5, 7) - 0.5) * 2.4);
          if (sdIn < 1.2 && dist < 0.95) {
            const P = (0.42 + 0.2 * ph(j, 9, 3)) * (1 - ss(-1.5, 1.2, sdIn) * 0.6) * (0.85 + 0.3 * nP(w / 7, j));
            const c = sat((tooth[i] - (1.02 - P * 0.95)) / 0.2) * (1 - ss(0.35, 0.95, dist));
            cov = 1 - (1 - cov) * (1 - c * 0.92); den = Math.max(den, P * 0.8);
          }
        }
        m.M[i] = cov; m.T[i] = 0.55 + 0.75 * den;
      });
      paperLight(m, tooth, 0.03);
      // wax is a little glossy where it lies thick
      for (let i = 0; i < m.A.length; i++) m.S[i] += m.M[i] * 0.012;
      if (st) { shadow(m, 6, false, 0.85, 3.6, 0.42, 'wire' + st); shadow(m, 2.5, false, 0.8, 1.4, 0.2, 'wire' + st); }
      else { shadow(m, 0.9, false, 0.85, 0.9, 0.45, 'wire' + st); shadow(m, 0.25, false, 0.8, 0.5, 0.3, 'wire' + st); }
    },
  };

  // ---- Sticker: a die-cut gloss vinyl sticker: the colour printed on white vinyl, kiss-cut with a white border and
  // round corners, gloss laminate on top that mirrors the room (a long soft reflection, rippled by the vinyl's slight
  // waviness), a hairline edge, and on some a corner starting to lift. Picked: peeled off the sheet and held up,
  // printed the other way about: white face, coloured border.
  U.sticker = {
    V: 3, mul: false, other: () => linOf('#fbfbf8'),
    model(m, st, v) {
      const nW = vnoise(701 + v), ck = [null, 2, 4][v], lift = st ? 0 : 1;
      pix(m, (x, y, i, bx, by) => {
        const sd = sdR(bx, by, AP + 1.4, 6.5), d = -sd;
        m.A[i] = sat(0.5 - sd * m.K); if (d < -1) return;
        const pr = -sdR(bx, by, AP + 1.4 - 4.2, 3.2);
        const print = sat(0.5 + pr * m.K);
        m.M[i] = st ? 1 - print : print;
        let hh = 0.25 + 0.06 * (fbm(nW, bx / 12, by / 12, 2) - 0.5);
        if (ck != null && lift) { const p = bx * CORN[ck][0] + by * CORN[ck][1], s = 50 - p; if (s < 14) hh += 4.2 * (1 - s / 14) ** 2.2; }
        if (st) { const p = bx * CORN[3][0] + by * CORN[3][1], s = 50 - p; if (s < 18) hh += 3 * (1 - s / 18) ** 2; }   // held up: the bottom corner droops back
        m.Hg[i] = hh;
      });
      const { NX, NY, NZ } = normals(m);
      for (let i = 0; i < m.A.length; i++) {
        if (m.A[i] <= 0) continue;
        const px = i % m.w, py = (i / m.w) | 0, bx = X0 + (px + 0.5) / m.K, by = Y0 + (py + 0.5) / m.K;
        const nl = Math.max(0, NX[i] * LV[0] + NY[i] * LV[1] + NZ[i] * LV[2]);
        const vx = -bx / CAMH * 1.6, vy = -by / CAMH * 1.6, vl = Math.hypot(vx, vy, 1), Vx = vx / vl, Vy = vy / vl, Vz = 1 / vl;
        const vn = Vx * NX[i] + Vy * NY[i] + Vz * NZ[i], rx = 2 * vn * NX[i] - Vx, ry = 2 * vn * NY[i] - Vy, rz = 2 * vn * NZ[i] - Vz;
        m.D[i] = 0.4 + 0.95 * nl;
        m.S[i] = fres(0.05, Math.max(0, vn)) * env(rx, ry, rz) * 1.25 + 1.2 * Math.max(0, NX[i] * HV[0] + NY[i] * HV[1] + NZ[i] * HV[2]) ** 700;
      }
      // the vinyl's cut edge: a hair of white catching the light on the upper left, a dark hairline on the lower right
      pix(m, (x, y, i, bx, by) => { const a = m.A[i]; if (a <= 0 || a >= 1) return; const o = edgeN(bx, by), k = o[0] * LH[0] + o[1] * LH[1]; m.D[i] *= 1 + 0.1 * k; });
      if (st) { shadow(m, 7, true, 0.85, 4, 0.4); shadow(m, 3, true, 0.8, 1.6, 0.18); }
      else { shadow(m, 0.25, true, 0.8, 0.9, 0.4); shadow(m, 0.1, false, 0.8, 0.45, 0.25, 'sticker' + st); }
    },
  };

  // ---- Rubber Stamp: a rubber stamp inked and pressed on a card of cream stock. The ink is squeezed to the rim of
  // the rubber (a darker edge and a hair of squash beyond it), thin and mottled in the middle, salted with white where
  // the paper's tooth didn't touch; the pressure falls off to one side; on some the stamp rocked and printed a faint
  // second edge. The die has a dotted keyline cut into it. Picked: a second, outline-only stamp.
  U.stamp = {
    V: 3, mul: true, other: () => linOf('#f6f0e2'),
    model(m, st, v) {
      const tooth = new Float32Array(m.w * m.h); paperCard(m, st, v, 801 + v, tooth);
      const nM = vnoise(811 + v), nE = vnoise(821 + v), r = rng(831 + v * 3), pa = r() * 6.28, rock = v === 1 ? [0.75, -0.55] : v === 2 ? [-0.6, 0.7] : null;
      m.T = new Float32Array(m.w * m.h);
      const IA = 37.2;
      pix(m, (x, y, i, bx, by) => {
        if (m.A[i] <= 0) return;
        const fe = 0.5 * (fbm(nE, bx * 0.9, by * 0.9, 2) - 0.5);
        const sd = sdR(bx, by, IA, 2.6) + fe, d = -sd;
        let cov = sat(0.5 + d * m.K * 0.9);
        // the dotted keyline, cut into the rubber (prints as paper)
        const dk = -sdHex(bx, by, 33.2);
        const edgeLen = (() => { const o = edgeN(bx, by), tx = -o[1], ty = o[0]; return bx * tx + by * ty; })();
        const dot = Math.hypot(dk, ((edgeLen % 3.4) + 3.4) % 3.4 - 1.7);
        if (!st) cov *= ss(0.55, 0.95, dot);
        if (st) cov *= 1 - ss(4.2, 5.0, d);   // outline stamp: a broad rim only
        // ink density: squeezed to the rim, thin and mottled inside, a pressure gradient across
        let den = 1.02 + 0.5 * Math.exp(-Math.max(0, d) / 0.9) + 0.14 * Math.cos(Math.atan2(by, bx) - pa) * Math.hypot(bx, by) / 40;
        const mot = fbm(nM, bx / 3.2, by / 3.2, 3); den -= 0.26 * ss(0.52, 0.8, mot);
        cov *= 1 - 0.7 * ss(0.64, 0.8, tooth[i] * 0.5 + nM(bx * 1.9 + 9, by * 1.9) * 0.5) * ss(1.2, 3, d);   // salting
        cov *= 0.92 + 0.08 * tooth[i];
        // squash: a hair of ink pressed out past the rubber's edge
        const sq = 0.35 * Math.exp(-(((sd - 0.25) / 0.35) ** 2)) * (0.6 + 0.8 * nE(bx * 0.6 + 30, by * 0.6));
        let c2 = 0;
        if (rock) { const s2 = sdR(bx - rock[0], by - rock[1], IA, 2.6) + fe; c2 = 0.32 * Math.exp(-(((s2 + 0.3) / 0.5) ** 2)) * (sd > -0.2 ? 1 : 0.2); }
        const ink = 1 - (1 - cov) * (1 - sq) * (1 - c2);
        m.M[i] = ink; m.T[i] = clamp(den * (cov > 0.05 ? 1 : 0.6), 0.2, 2.2);
      });
      paperLight(m, tooth, 0.02);
      if (st) { shadow(m, 6, false, 0.85, 3.6, 0.42, 'stamp' + st); shadow(m, 2.5, false, 0.8, 1.4, 0.2, 'stamp' + st); }
      else { shadow(m, 0.9, false, 0.85, 0.9, 0.45, 'stamp' + st); shadow(m, 0.25, false, 0.8, 0.5, 0.3, 'stamp' + st); }
    },
  };

  // ---- Folded Paper: a hexagon folded from kami (coloured on one side, white on the other). Mountain creases run from
  // the centre to each corner, so it stands as a shallow six-faceted pyramid; its edges are folds, hemmed under, so they
  // roll the light; the crushed fibres whiten each crease, and a few spare creases from folding it are left in. Picked:
  // turned over: the white side up, the pyramid now a dish, and the coloured hem showing round the rim.
  U.gem = {
    V: 3, mul: false, other: () => linOf('#f8f6f0'),
    model(m, st, v) {
      const nF = vnoise(901 + v), nG = vnoise(907 + v), r = rng(911 + v * 5), spare = [0, 1, 2, 3, 4, 5].filter(() => r() < 0.45), lk = (r() * 6) | 0, la = 0.9 + r() * 0.9, sgn = st ? -1 : 1;
      const CW = new Float32Array(m.w * m.h), LN = new Float32Array(m.w * m.h);
      pix(m, (x, y, i, bx, by) => {
        const sd = sdR(bx, by, AP, 0.9), d = -sd;
        m.A[i] = sat(0.5 - sd * m.K); if (d < -1) return;
        let hh = sgn * 0.27 * Math.min(d, AP - 2) + (st ? 11.5 : 0);
        hh += d < 1.1 ? 0.55 * Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, d) / 1.1) ** 2)) - 0.55 : 0;   // the folded edge rolls under
        hh += -0.06 * ss(2.2, 2.6, d);                                                                    // the hem's edge, felt through the paper
        { const p = bx * CORN[lk][0] + by * CORN[lk][1], s = 48 - p; if (s < 16) hh += la * (1 - s / 16) ** 2; }   // a corner springing up
        hh += 0.05 * (fbm(nG, bx / 6, by / 6, 2) - 0.5) + 0.35 * (fbm(nF, bx / 16 + 7, by / 16, 2) - 0.5);   // paper never lies quite flat
        m.Hg[i] = hh;
        // creases: the six mountains to the corners whiten; spare creases to the edge middles are faint valleys
        let cw = 0, ln = 0;
        for (let k = 0; k < 6; k++) {
          const u = CORN[k], al = bx * u[0] + by * u[1], pe = Math.abs(bx * -u[1] + by * u[0]);
          if (al > 0) cw = Math.max(cw, Math.exp(-((pe / 0.42) ** 2)) * ss(1, 4, al) * (1 - ss(AP + 2, AP + 6, al)));
        }
        for (const k of spare) { const a = (Math.PI / 180) * (60 * k), u = [Math.cos(a), Math.sin(a)], al = bx * u[0] + by * u[1], pe = bx * -u[1] + by * u[0]; if (al > 2 && al < AP - 1) ln = Math.max(ln, Math.exp(-((pe / 0.38) ** 2)) * (0.6 + 0.4 * nG(al / 5, k))); }
        CW[i] = cw; LN[i] = ln;
        m.M[i] = st ? 1 - ss(2.1, 2.7, d) : 1;
      });
      const { NX, NY, NZ } = normals(m);
      for (let i = 0; i < m.A.length; i++) {
        if (m.A[i] <= 0) continue;
        const px = i % m.w, py = (i / m.w) | 0, bx = X0 + (px + 0.5) / m.K, by = Y0 + (py + 0.5) / m.K;
        const nl = Math.max(0, NX[i] * LV[0] + NY[i] * LV[1] + NZ[i] * LV[2]);
        const fib = 0.03 * (fbm(nF, bx * 1.2, by * 1.2, 2) - 0.5) + 0.025 * (nF(bx * 0.3 + 70, by * 3.5) - 0.5);
        m.D[i] = (0.36 + 0.95 * nl) * (1 + fib) * (1 - 0.1 * LN[i]) + 0.22 * CW[i] * (st ? 0.3 : 1);
        m.S[i] = 0.025 * Math.max(0, NX[i] * HV[0] + NY[i] * HV[1] + NZ[i] * HV[2]) ** 20 + 0.04 * CW[i] * nl;
      }
      if (st) { shadow(m, 1, true, 0.5, 3.4, 0.4); shadow(m, 0.5, true, 0.3, 1.2, 0.18); }
      else { shadow(m, 0.6, true, 0.75, 1.1, 0.45); shadow(m, 0.2, true, 0.6, 0.5, 0.3); }
    },
  };

  // ---- Woodgrain: a tile of flat-sawn ash, eased edges, dyed, satin lacquer. The log's pith runs nearly along the
  // board a little way under this face and not quite parallel to it, so the face cuts the growth rings (cones round the
  // pith, never quite round) into nested cathedral arches that flatten into stripes at the sides. Ash is ring-porous:
  // each ring opens with a band of big earlywood vessels, then dense latewood. Dye is a filter over pale cream wood
  // (Beer-Lambert): the open earlywood floods with it (dark, saturated, its pores as dashes along the fibres), the
  // latewood takes less and stays pale; fibre streaks and the odd medullary ray fleck run with the grain; the dye
  // blotches a little. The eased edges cut end grain where they cross the fibres: it drinks dye, goes dark and dull.
  // Satin lacquer: a broad sheen (the room seen through a rough coat), the window a soft streak on the lit edges,
  // pores breaking it. Picked: the face is the bare, undyed ash; the eased edge keeps the dye.
  let WENV = null; const WEN = 32, fr = (x) => x - Math.floor(x);
  function woodEnv() {                                 // the room as satin lacquer sees it: env() blurred over a cone
    WENV = new Float32Array(WEN * WEN); const r = rng(1291), sm = [];
    for (let q = 0; q < 18; q++) { const a = r() * 6.2832, s = 0.34 * Math.sqrt(-2 * Math.log(1 - r() * 0.995)); sm.push([Math.cos(a) * s, Math.sin(a) * s]); }
    for (let j = 0, o = 0; j < WEN; j++) for (let i = 0; i < WEN; i++, o++) {
      let gx = i / (WEN - 1) * 2 - 1, gy = j / (WEN - 1) * 2 - 1; const g = Math.hypot(gx, gy); if (g > 0.999) { gx *= 0.999 / g; gy *= 0.999 / g; }
      const gz = Math.sqrt(Math.max(0, 1 - gx * gx - gy * gy)), hl = Math.hypot(gx, gy) || 1e-6, t1 = [-gy / hl, gx / hl, 0], t2 = [-gz * gx / hl, -gz * gy / hl, hl];
      let s = 0; for (const [a, b] of sm) { const d = n3(gx + a * t1[0] + b * t2[0], gy + a * t1[1] + b * t2[1], gz + b * t2[2]); s += env(d[0], d[1], d[2]); }
      WENV[o] = s / sm.length;
    }
  }
  const wenv = (rx, ry, rz) => { if (rz <= 0) return 0.04; const fx = clamp((rx + 1) * 0.5 * (WEN - 1), 0, WEN - 1.001), fy = clamp((ry + 1) * 0.5 * (WEN - 1), 0, WEN - 1.001), ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy, o = iy * WEN + ix;
    return (WENV[o] * (1 - u) + WENV[o + 1] * u) * (1 - v) + (WENV[o + WEN] * (1 - u) + WENV[o + WEN + 1] * u) * v; };
  // per variant: grain angle, pith offset across the grain, pith depth under the face, its tilt (arch tips point the
  // other way), ring spacing (all in board units, ~0.5 mm)
  const woodSd = (x, y) => {                          // sdR(x, y, AP, 3.2), with sqrt for hypot (hot loop)
    let px = Math.abs(y), py = Math.abs(x); const dt = -0.866025404 * px + 0.5 * py, a = AP - 3.2;
    if (dt < 0) { px += 2 * dt * 0.866025404; py -= dt; }
    const lim = 0.577350269 * a, qx = px - (px < -lim ? -lim : px > lim ? lim : px), qy = py - a;
    return Math.sqrt(qx * qx + qy * qy) * (qy < 0 ? -1 : 1) - 3.2;
  };
  const WOODV = [[0.06, 5, 30, 0.2, 5.4], [1.63, -24, 40, -0.15, 4.8], [1.0, -6, 52, 0.17, 4.4]];
  U.wood = {
    V: 6,
    model(m, st, v) {
      if (!WENV) woodEnv();
      const ro = 2.9, K = m.K, n = m.w * m.h;
      const W3 = m.W3 = new Float32Array(n * 3), DY = m.DY = new Float32Array(n), PO = m.PO = new Float32Array(n), EG = m.EG = new Float32Array(n), LW = m.LW = new Float32Array(n), MH = m.MH = new Float32Array(n);
      if (v >= 3) {
        // more tiles from the same three boards: a piece turned half round (the outline is symmetric), and relit
        const b = getMaps('wood', 0, v - 3, K), ox = Math.round(-2 * X0 * K - 1), oy = Math.round(-2 * Y0 * K - 1), w = m.w, h = m.h;
        pix(m, (x, y, i, bx, by) => {
          const sd = woodSd(bx, by), d = -sd;
          m.A[i] = sat(0.5 - sd * K); if (d < -1) return;
          const q = 1 - Math.min(1, Math.max(0, d) / ro), j = clamp(oy - ((i / w) | 0), 0, h - 1) * w + clamp(ox - i % w, 0, w - 1);
          MH[i] = b.MH[j]; m.Hg[i] = ro * Math.sqrt(1 - q * q) + MH[i];
          W3[i * 3] = b.W3[j * 3]; W3[i * 3 + 1] = b.W3[j * 3 + 1]; W3[i * 3 + 2] = b.W3[j * 3 + 2]; DY[i] = b.DY[j]; PO[i] = b.PO[j]; EG[i] = b.EG[j]; LW[i] = b.LW[j];
        });
      } else {
      const [ang, w0, D0, tilt, spc] = WOODV[v], gc = Math.cos(ang), gs = Math.sin(ang);
      const nA = vnoise(1211 + v), nB = vnoise(1223 + v), nC = vnoise(1231 + v);
      // 1D tables for the slow wanderings: the fibres' sideways drift along the board, the uneven years
      const WT = new Float32Array(322), RT = new Float32Array(802);
      for (let j = 0; j < 322; j++) { const u = j * 0.5 - 80; WT[j] = 1.8 * (nA(u / 55, 7.3) - 0.5) + 0.6 * (nA(u / 17, 2.1) - 0.5); }
      for (let j = 0; j < 802; j++) RT[j] = 0.55 * (nC(j * 0.25 / (spc * 2.4), 3.7 + v) - 0.5);
      const lut = (T, x) => { x = clamp(x, 0, T.length - 2.001); const j = x | 0; return T[j] + (T[j + 1] - T[j]) * (x - j); };
      pix(m, (x, y, i, bx, by) => {
        const sd = woodSd(bx, by), d = -sd;
        m.A[i] = sat(0.5 - sd * K); if (d < -1) return;
        const q = 1 - Math.min(1, Math.max(0, d) / ro), hh = ro * Math.sqrt(1 - q * q);   // the eased edge: a quarter round; q = how far it leans out
        // grain coordinates; the fibres are not dead straight
        const u = bx * gc + by * gs, w = -bx * gs + by * gc + lut(WT, (u + 80) * 2);
        // the rings, in 3D (so they bend over the eased edge): distance to the pith, the rings lobed and wandering
        const dp = Math.max(1.5, D0 + tilt * u + hh - ro), wy = w - w0, rr = Math.sqrt(wy * wy + dp * dp), th = 1.15 * wy / rr;   // ~ the angle round the pith
        const re = rr + 3.4 * (nB(th * 1.7 + 4, u / 60 + 1) - 0.5) + 0.9 * (nB(th * 5 + 9, u / 21) - 0.5);
        const t = re / spc + lut(RT, re * 4), k = Math.floor(t), f = t - k;   // uneven years
        const hk = ph(k, v, 5), ew = 0.2 + 0.12 * hk;
        const E = ss(0, 0.07, f) * (1 - ss(ew * 0.75, ew + 0.17, f)) * (0.8 + 0.3 * fr(hk * 97.3));   // earlywood: sharp start, fading out
        const L = ss(0.5, 0.97, f) + (1 - ss(0, 0.05, f));                                           // latewood, densest at the year's end
        // earlywood vessels: dashes along the fibres, in staggered rows; small scattered ones in the latewood
        const cw = 1.05, iw = Math.floor(w / cw), cu = 7, uo = u + ph(iw, 31, v) * cu, iu = Math.floor(uo / cu), hp = ph(iu, iw, 37 + v), h1 = fr(hp * 61.7);
        const pl = 0.8 + 3.6 * hp * Math.sqrt(hp), hw = 0.17 + 0.12 * h1, uc = iu * cu + 0.3 + pl / 2 + fr(hp * 137.1) * (cu - pl - 0.6), wc = (iw + 0.25 + 0.5 * fr(hp * 251.3)) * cw;
        const du = Math.max(0, Math.abs(uo - uc) - pl / 2 + hw), dw = w - wc, pc = sat((hw - Math.sqrt(du * du + dw * dw)) * K + 0.5);
        const po = pc * sat(1.1 * E + (fr(hp * 389.9) < 0.05 ? 0.35 : 0)) * (0.55 + 0.45 * fr(hp * 521.7));
        // medullary rays: tiny pale spindles along the grain
        const rw = 0.95, jw = Math.floor(w / rw), ru = 3.1, ur = u + ph(jw, 61, v) * ru, ju = Math.floor(ur / ru), rh = ph(ju, jw, 67 + v);
        let ry = 0; if (rh < 0.4) { const a = Math.max(0, Math.abs(ur - (ju + 0.5) * ru) - 0.5 - rh), b = w - (jw + 0.5) * rw; ry = sat((0.16 - Math.sqrt(a * a + b * b)) * K + 0.5); }
        const fib = nC(u / 6, w * 2.3) - 0.5 + 0.5 * (nC(u / 2.2 + 30, w * 5.1) - 0.5), bl = nA(u / 24 + 40, w / 10) - 0.5;
        // end grain on the eased edge: the outward normal of the outline against the fibres, times how far the edge leans
        let eg = 0;
        if (q > 0) { const gx = woodSd(bx + 0.05, by) - sd, gy = woodSd(bx, by + 0.05) - sd, gl = Math.hypot(gx, gy) || 1; eg = (Math.abs(gx * gc + gy * gs) / gl) ** 1.3 * q; }
        MH[i] = -0.05 * E - 0.12 * po + 0.02 * fib; m.Hg[i] = hh + MH[i];
        // pale cream ash, latewood a little browner; pores, rays, end grain
        const lw = 0.2 + 0.6 * L * (1 - E), wr = (0.83 - 0.12 * lw) * (1 + 0.07 * fib), wg = (0.70 - 0.16 * lw) * (1 + 0.08 * fib), wb = (0.49 - 0.17 * lw) * (1 + 0.1 * fib);
        // under dye the wood's cream mostly washes out (the dye is the colour); bare, it is pale cream ash
        const dm = st ? 1 - ss(ro * 0.75, ro * 1.05, d) : 1, dk = (1 - (0.2 + 0.22 * dm) * po) * (1 - 0.13 * (1 - dm) * E) * (1 - 0.3 * eg), lt = 0.12 * ry, sr = 1.12 + 0.15 * dm, sg = 1.23 + 0.22 * dm, sb = 1.45 + 0.45 * dm;
        W3[i * 3] = (wr * dk + (0.87 - wr * dk) * lt) * sr; W3[i * 3 + 1] = (wg * dk * (1 - 0.1 * po) + (0.77 - wg * dk) * lt) * sg; W3[i * 3 + 2] = (wb * dk * (1 - 0.25 * po) + (0.6 - wb * dk) * lt) * sb;
        DY[i] = Math.max(0, 0.8 + 0.62 * E - 0.1 * L + 0.55 * po - 0.15 * ry + 0.2 * bl + 0.14 * fib + 1.3 * eg) * dm * (st ? 1.35 : 1);
        PO[i] = po; EG[i] = eg; LW[i] = L * (1 - E);
      });
      }
      const { NX, NY, NZ } = normals(m);
      for (let i = 0; i < n; i++) {
        if (m.A[i] <= 0) continue;
        const px = i % m.w, py = (i / m.w) | 0, bx = X0 + (px + 0.5) / K, by = Y0 + (py + 0.5) / K, nx = NX[i], ny = NY[i], nz = NZ[i];
        const nl = nx * LV[0] + ny * LV[1] + nz * LV[2], wrap = Math.max(0, (nl + 0.12) / 1.12);
        m.D[i] = (0.32 + 0.95 * wrap) * (1 - 0.15 * PO[i]);
        const vx = -bx / CAMH, vy = -by / CAMH, vl = Math.sqrt(vx * vx + vy * vy + 1), Vx = vx / vl, Vy = vy / vl, Vz = 1 / vl;
        const vn = Vx * nx + Vy * ny + Vz * nz, rx = 2 * vn * nx - Vx, ry = 2 * vn * ny - Vy, rz = 2 * vn * nz - Vz;
        const F = fres(0.04, Math.max(0, vn)), dull = (1 - 0.8 * PO[i]) * (1 - 0.6 * EG[i]) * (0.9 + 0.15 * LW[i]);
        m.S[i] = F * 2.6 * wenv(rx, ry, rz) * dull + 0.012 * (1 - 0.5 * EG[i]);   // satin: the blurred room, and a little haze
      }
      if (st) { shadow(m, 7.5, false, 0.85, 4, 0.42, 'wood' + st); shadow(m, 3, false, 0.8, 1.6, 0.2, 'wood' + st); }
      else { shadow(m, 2.4, false, 0.85, 1.4, 0.5, 'wood' + st); shadow(m, 0.5, false, 0.8, 0.6, 0.35, 'wood' + st); }
    },
    // colour = the wood under it x the dye's transmission (fill ^ uptake), lit, plus the lacquer's sheen
    compose(m, fill, st) {
      if (!ENC) encInit();
      const fl = linOf(fill), { w, h, A, D, S, SH, W3, DY } = m, n = w * h, out = new ImageData(w, h), px = out.data;
      const tab = [0, 1, 2].map((c) => { const t = new Float32Array(513), lf = Math.log(Math.max(2e-4, fl[c])); for (let q = 0; q <= 512; q++) t[q] = Math.exp(lf * q / 128); return t; });
      for (let i = 0, j = 0; i < n; i++, j += 4) {
        const a = A[i], sh = SH[i];
        if (a <= 0.002) { if (sh > 0.002) px[j + 3] = Math.round(sh * 255); continue; }
        const q = Math.min(512, DY[i] * 128) | 0, d = D[i], s = S[i], k = i * 3;
        const oa = a + sh * (1 - a), f = a / oa;
        px[j] = enc(W3[k] * tab[0][q] * d + s) * f; px[j + 1] = enc(W3[k + 1] * tab[1][q] * d + s) * f; px[j + 2] = enc(W3[k + 2] * tab[2][q] * d + s) * f; px[j + 3] = Math.round(oa * 255);
      }
      return out;
    },
  };

  // ---- Soap Bubble: a surface bubble of dyed soap solution, sitting on the tray like one cell of a bubble raft (they
  // pack as hexagons). The dome is a soap film a few hundred nanometres thick: light reflected off its top and bottom
  // faces interferes, so each thickness reflects its own spectrum (computed per wavelength through the CIE observer).
  // The film drains, thin at the crown (silver, then grey; the odd black-film spot) and thick at the foot, where it
  // shows the saturated magenta / gold / cyan / green orders; convection marbles the bands into swirls. Seen from
  // above the foot is at grazing angles, so Fresnel makes the rim the most reflective part. The window shows as a crisp
  // reflection on the shoulder, and again, smaller and upside down, off the inside of the far wall. Where the film meets
  // the tray a meniscus (a Plateau border) of liquid bends the light away: a dark ring with a bright thread on its lit
  // side. The dye pools in the wet footprint: the tile's colour, deeper where the liquid is deeper at the edge.
  // Picked: the bubble is blown full of smoke (milky cream inside, the colour left in the ring at its foot) and lifts.
  let TF = null;                                       // film reflectance: linear RGB by thickness (nm) and cos(incidence)
  const TFN = 300, TFA = 12, TFMAX = 1500, NF = 1.34;
  function tfInit() {
    const g = (l, mu, s1, s2) => { const t = (l - mu) / (l < mu ? s1 : s2); return Math.exp(-0.5 * t * t); };
    const CMF = [];                                     // CIE 1931 observer (Wyman, Sloan & Shirley's fit), 380-780 nm
    for (let l = 380; l <= 780; l += 8) CMF.push([l, 1.056 * g(l, 599.8, 37.9, 31) + 0.362 * g(l, 442, 16, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2), 0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1), 1.217 * g(l, 437, 11.8, 36) + 0.681 * g(l, 459, 26, 13.8)]);
    const rgb = (X, Y, Z) => [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
    const Wt = CMF.reduce((a, c) => [a[0] + c[1], a[1] + c[2], a[2] + c[3]], [0, 0, 0]), WR = rgb(...Wt);   // equal-energy white -> white
    TF = new Float32Array(TFN * TFA * 3);
    for (let a = 0; a < TFA; a++) {
      const ci = Math.max(0.03, a / (TFA - 1)), si = Math.sqrt(1 - ci * ci), ct = Math.sqrt(1 - (si / NF) ** 2);
      const rs = ((ci - NF * ct) / (ci + NF * ct)) ** 2, rp = ((NF * ci - ct) / (NF * ci + ct)) ** 2;
      for (let k = 0; k < TFN; k++) {
        const d = k * TFMAX / (TFN - 1); let X = 0, Y = 0, Z = 0;
        for (const [l, x, y, z] of CMF) {
          const cd = Math.cos(4 * Math.PI * NF * d * ct / l), Rf = (R0) => 2 * R0 * (1 - cd) / (1 + R0 * R0 - 2 * R0 * cd), R = 0.5 * (Rf(rs) + Rf(rp));   // Airy, both faces air/water
          X += R * x; Y += R * y; Z += R * z;
        }
        const c = rgb(X, Y, Z).map((v, j) => v / WR[j]), Lm = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], o = (a * TFN + k) * 3;
        for (let j = 0; j < 3; j++) TF[o + j] = Math.max(0, Lm + (c[j] - Lm) * 1.45);   // a little richer than life
      }
    }
  }
  function film(d, ci, out) {                          // bilinear lookup into TF
    const fk = clamp(d, 0, TFMAX) / TFMAX * (TFN - 1), k = Math.min(TFN - 2, fk | 0), u = fk - k, fa = sat(ci) * (TFA - 1), a = Math.min(TFA - 2, fa | 0), w = fa - a;
    for (let j = 0; j < 3; j++) { const o0 = (a * TFN + k) * 3 + j, o1 = o0 + TFN * 3; out[j] = (TF[o0] * (1 - u) + TF[o0 + 3] * u) * (1 - w) + (TF[o1] * (1 - u) + TF[o1 + 3] * u) * w; }
    return out;
  }
  // the room as a bubble sees it: a bright, soft surround (it is lit all round), the tray dim below, the window crisp
  function benv(rx, ry, rz, crisp) {
    const hl = Math.hypot(rx, ry) || 1e-6, el = Math.atan2(rz, hl), daz = Math.atan2((rx * LH[1] - ry * LH[0]) / hl, (rx * LH[0] + ry * LH[1]) / hl);
    const soft = el < 0 ? 0.1 + 0.08 * ss(-0.3, 0, el) : 0.3 + 0.3 * Math.sin(el) + 0.22 * Math.exp(-((daz / 0.9) ** 2));
    const e = crisp ? 0.012 : 0.07;
    let win = (1 - ss(0.27 - e, 0.27 + e, Math.abs(daz))) * ss(0.07 - e, 0.07 + e, el) * (1 - ss(0.5 - e, 0.5 + e, el));
    if (win > 0) win *= (1 - 0.9 * Math.exp(-(((daz + 0.02) / 0.014) ** 2))) * (1 - 0.9 * Math.exp(-(((el - 0.28) / 0.012) ** 2)));
    return [soft, win];
  }
  const BUB = { TA0: 0.68, cream: [0.94, 0.9, 0.82] };
  U.bubble = {
    V: 3,
    model(m, st, v) {
      if (!TF) tfInit();
      const n = m.w * m.h, HD = 31, ap = AP + 0.6, nW = vnoise(1501 + v * 13), nT = vnoise(1531 + v * 7), nS = vnoise(1553 + v), r = rng(1571 + v * 3);
      for (const k of ['TA', 'TK', 'SM', 'SL', 'MA', 'ER', 'EG', 'EB']) m[k] = new Float32Array(n);
      const TH = new Float32Array(n), DD = new Float32Array(n), OX = new Float32Array(n), OY = new Float32Array(n);
      // a few eddies in the draining film, set near the foot where the bands are
      const ed = Array.from({ length: 4 }, () => { const a = r() * 6.28, q = 22 + r() * 12; return [Math.cos(a) * q, Math.sin(a) * q, 6 + r() * 6, (r() < 0.5 ? -1 : 1) * (1.6 + r() * 1.6)]; });
      const spots = Array.from({ length: 3 }, () => { const a = r() * 6.28, q = r() * 9; return [Math.cos(a) * q - 3, Math.sin(a) * q - 4, 1.2 + r() * 1.6]; });
      pix(m, (x, y, i, bx, by) => {
        const sd = sdR(bx, by, AP, 7), d = -sd;
        m.A[i] = sat(0.5 - sd * m.K * (st ? LIFT.sc : 1)); DD[i] = d;
        if (d < -3.5) return;
        if (d < 3.5) { const gx = sdR(bx + 0.05, by, AP, 7) - sd, gy = sdR(bx, by + 0.05, AP, 7) - sd, gl = Math.hypot(gx, gy) || 1; OX[i] = gx / gl; OY[i] = gy / gl; }
        if (d < -0.2) return;
        // the dome: a film under a little pressure, nearly a hemisphere over its hexagonal foot
        let gp = 1; for (let k = 0; k < 6; k++) gp *= Math.max(0, 1 - (bx * SIDE[k][0] + by * SIDE[k][1]) / ap);
        const z = Math.sqrt(gp); m.Hg[i] = HD * z;
        // the film's thickness: drained thin at the crown, thick at the foot; the iso-thickness bands warped by convection
        let ux = bx, uy = by;
        for (const [ex, ey, er, es] of ed) { const dx = ux - ex, dy = uy - ey, d2 = dx * dx + dy * dy; if (d2 > 9 * er * er) continue; const q = Math.exp(-d2 / (er * er)) * es, c = Math.cos(q), s = Math.sin(q); ux = ex + dx * c - dy * s; uy = ey + dx * s + dy * c; }
        const wx = ux + 16 * (fbm(nW, ux / 24, uy / 24, 2) - 0.5), wy = uy + 16 * (fbm(nW, ux / 24 + 31, uy / 24 + 7, 2) - 0.5);
        const sw = fbm(nT, wx / 22, wy / 22, 2), qq = sat(1 - gp + 0.3 * (sw - 0.5) * (0.4 + 0.6 * (1 - gp)));
        let th = 30 + 640 * Math.pow(qq, 2.7) + 10 * (nS(wx / 6, wy / 6) - 0.5) * (1 - z);
        for (const [sx, sy, sr] of spots) { const q = Math.hypot(bx - sx, by - sy); th *= 1 - 0.8 * (1 - ss(sr * 0.7, sr, q)); }   // black film: too thin to reflect at all
        TH[i] = th;
      });
      const { NX, NY, NZ } = normals(m), F = [0, 0, 0], F2 = [0, 0, 0];
      // the inner reflection: the far wall, seen from inside, is a concave mirror: the window comes back small and
      // upside down, on the side away from the light
      const ix0 = 24, iy0 = 11;
      for (let i = 0; i < n; i++) {
        const d = DD[i]; if (d < -3) continue;
        const px = i % m.w, py = (i / m.w) | 0, bx = X0 + (px + 0.5) / m.K, by = Y0 + (py + 0.5) / m.K, a = m.A[i];
        // the meniscus: a wedge of liquid round the foot. It refracts the dark tray (a dark ring) and its outer slope,
        // facing up and out, catches a fine thread of window light on the lit side; the far side gets a little through
        const ok = OX[i] * LH[0] + OY[i] * LH[1];
        const men = Math.exp(-(((d - 0.5) / 1.25) ** 2));
        m.MA[i] = 0.5 * men * (st ? 0.75 : 1);
        let er = 0, eg = 0, eb = 0;
        const glint = Math.exp(-(((d + 0.55) / 0.42) ** 2)) * ss(0.1, 0.8, ok) * 1.4 + Math.exp(-(((d - 1.6) / 0.5) ** 2)) * ss(0.2, 0.9, -ok) * 0.35;
        er += glint; eg += glint; eb += glint * 1.02;
        if (d > -0.2) {
          const vx = -bx / CAMH, vy = -by / CAMH, vl = Math.hypot(vx, vy, 1), Vx = vx / vl, Vy = vy / vl, Vz = 1 / vl;
          const nx = NX[i], ny = NY[i], nz = NZ[i], vn = Vx * nx + Vy * ny + Vz * nz, rx = 2 * vn * nx - Vx, ry = 2 * vn * ny - Vy, rz = 2 * vn * nz - Vz;
          film(TH[i], vn, F); const fm = (F[0] + F[1] + F[2]) / 3;
          const [soft, win] = benv(rx, ry, rz, true);
          const z = m.Hg[i] / HD, rimW = 0.08 + 0.92 * ss(0.25, 0.8, 1 - z);           // keep the crown (under the letter) quiet
          const G = 2.2, foot = ss(-0.2, 1.2, d);
          er += foot * G * (F[0] * soft * rimW + win * (0.65 * F[0] + 0.35 * fm) * 6.2);
          eg += foot * G * (F[1] * soft * rimW + win * (0.65 * F[1] + 0.35 * fm) * 6.2);
          eb += foot * G * (F[2] * soft * rimW + win * (0.65 * F[2] + 0.35 * fm) * 6.2);
          // the inner reflection, off the concave far wall: a small inverted window, film-coloured, dimmer
          const qx = (bx - ix0) / 0.62, qy = (by - iy0) / 0.62;   // magnified back into the shape of the window seen in the shoulder
          const qn = Math.hypot(qx, qy) / 38;
          if (qn < 1) {
            const nn = n3(qx / 38, qy / 38, Math.sqrt(Math.max(0.02, 1 - qn * qn))), wn = 2 * nn[2] * nn[0], wy2 = 2 * nn[2] * nn[1], wz = 2 * nn[2] * nn[2] - 1;
            const [, w2] = benv(-wn, -wy2, wz, false);          // inverted
            if (w2 > 0) { film(TH[i] * 1.1 + 120, 0.8, F2); const f2m = (F2[0] + F2[1] + F2[2]) / 3; for (let q = 0; q < 3; q++) F2[q] = 0.6 * F2[q] + 0.4 * f2m; const k2 = w2 * 1.3 * foot * (1 - ss(0.75, 1, qn)); er += k2 * F2[0] * G; eg += k2 * F2[1] * G; eb += k2 * F2[2] * G; }
          }
          // picked: blown full of smoke: optical depth follows the path down through the dome; it scatters the light,
          // brighter on the lit side, and curls
          if (st) {
            const curl = fbm(nS, bx / 10 + 3 * (nW(bx / 22, by / 22) - 0.5), by / 10, 3);
            m.SM[i] = (1 - Math.exp(-0.105 * m.Hg[i] * (0.7 + 0.6 * curl))) * foot;
            const nl = nx * LV[0] + ny * LV[1] + nz * LV[2];
            m.SL[i] = 0.84 + 0.16 * nl + 0.08 * (curl - 0.5);
          }
          // the dyed liquid in the footprint, deeper (so darker, Beer-Lambert) towards the meniscus
          m.TA[i] = a * (BUB.TA0 + 0.16 * (1 - ss(1, 9, d)));
          m.TK[i] = 1 - ss(0.5, 7, d);
        }
        m.ER[i] = er; m.EG[i] = eg; m.EB[i] = eb;
      }
      if (st) shadow(m, 6, false, 0.85, 4.5, 0.3, 'bubble' + st);
      else shadow(m, 0.6, false, 0.8, 0.9, 0.2, 'bubble' + st);
      // everything but the dye is the same for every colour: pre-blend it once, as premultiplied layers under and over
      // the dye (shadow under it; smoke, meniscus and the reflected light over it)
      if (!ENC) encInit();
      m.LO = new Float32Array(n * 4);                  // over the dye: premultiplied rgb, alpha
      for (let i = 0; i < n; i++) {
        let r = 0, g = 0, b = 0, A = 0;
        const sm = m.SM[i]; if (sm > 0) { const l = m.SL[i], c = BUB.cream; r = c[0] * l * sm; g = c[1] * l * sm; b = c[2] * l * sm; A = sm; }
        const ma = m.MA[i]; if (ma > 0) { const o = 1 - ma; r = 0.03 * ma + r * o; g = 0.035 * ma + g * o; b = 0.045 * ma + b * o; A = ma + A * o; }
        const er = enc(m.ER[i]) / 255, eg = enc(m.EG[i]) / 255, eb = enc(m.EB[i]) / 255, ae = Math.max(er, eg, eb);
        if (ae > 0) { const o = 1 - ae; r = er + r * o; g = eg + g * o; b = eb + b * o; A = ae + A * o; }   // added light: over whatever is beneath
        const o4 = i * 4; m.LO[o4] = r; m.LO[o4 + 1] = g; m.LO[o4 + 2] = b; m.LO[o4 + 3] = A;
      }
      for (const k of ['SM', 'SL', 'MA', 'ER', 'EG', 'EB', 'Hg', 'D', 'S', 'M']) m[k] = null;
    },
    compose(m, fill, st) {
      if (!ENC) encInit();
      const { w, h, SH, TA, TK, LO } = m, n = w * h, out = new ImageData(w, h), px = out.data;
      const c0 = rgbOf(fill).map((v) => v / 255), fl = linOf(fill), c1 = fl.map((v) => enc(v ** 1.45 * 0.9) / 255);
      for (let i = 0, j = 0; i < n; i++, j += 4) {
        const sh = SH[i], ta = TA[i], la = LO[j + 3];
        if (sh <= 0.002 && ta <= 0 && la <= 0.002) continue;
        let r = 0, g = 0, b = 0, A = sh;                                     // the shadow: black under everything
        if (ta > 0) { const k = TK[i], o = 1 - ta; r = (c0[0] + (c1[0] - c0[0]) * k) * ta; g = (c0[1] + (c1[1] - c0[1]) * k) * ta; b = (c0[2] + (c1[2] - c0[2]) * k) * ta; A = ta + A * o; }
        if (la > 0) { const o = 1 - la; r = LO[j] + r * o; g = LO[j + 1] + g * o; b = LO[j + 2] + b * o; A = la + A * o; }
        if (A <= 0.002) continue;
        px[j] = Math.min(255, r / A * 255); px[j + 1] = Math.min(255, g / A * 255); px[j + 2] = Math.min(255, b / A * 255); px[j + 3] = Math.round(Math.min(1, A) * 255);
      }
      return out;
    },
  };
  // what is behind the letter of a resting bubble: the tray, seen through the dyed liquid
  let TRC = null, TRK = '';
  function trayRGB() {
    const tr = document.querySelector('.tray'); if (!tr) return [40, 48, 64];
    const lt = tr.classList.contains('lighttray'), dk = (() => { try { return matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } })();
    const key = tr.className + '|' + tr.style.cssText + dk; if (key === TRK) return TRC;
    let c = lt ? [236, 231, 218] : [40, 46, 60];
    if (!tr.classList.contains('mtray')) {
      try {
        const cs = getComputedStyle(tr), pick = (s) => { const hx = String(s).match(/#[0-9a-f]{6}/gi); return hx ? rgbOf(hx.length > 1 && dk ? hx[1] : hx[0]) : null; };
        const a = pick(cs.getPropertyValue('--tray')), b = pick(cs.getPropertyValue('--tray2'));
        if (a && b) c = a.map((v, k) => (v + b[k]) / 2);
      } catch (e) {}
    }
    TRK = key; TRC = c; return c;
  }
  function bubbleBg(fill) { const t = trayRGB(), f = rgbOf(fill), a = BUB.TA0; return '#' + t.map((v, k) => clamp(Math.round(v * (1 - a) + f[k] * a), 0, 255).toString(16).padStart(2, '0')).join(''); }
  function bubbleInk(t) {
    if (t.sel) return darkInk;
    const L = lumL(linOf(bubbleBg(t.fill))), cd = (L + 0.05) / (0.0122 + 0.05), cw = 1.05 / (L + 0.05);
    return cd >= cw ? darkInk : '#ffffff';
  }

  // =====================================================================================================
  //  CACHES, the hooks, the used-up slot, previews
  // =====================================================================================================
  const MAPS = new Map(), SPR = new Map(), PV = new Map(), GONE = new Map();
  const stats = { first: {}, maps: 0, sprites: 0, open: null };
  try { if (/[?&]mtest=/.test(location.search)) window.finishSkinStats = stats; } catch (e) {}   // dev only: timings for the test harness
  function getMaps(id, st, v, K) {
    const key = id + st + v + K; let m = MAPS.get(key);
    if (!m) { const t0 = performance.now(); m = maps(K); m.st = st; U[id].model(m, st, v); MAPS.set(key, m); stats.maps += performance.now() - t0; }
    return m;
  }
  function fillLin(id, fill) { const fl = linOf(fill); return U[id].fill ? U[id].fill(fl) : fl; }
  function sprite(id, st, v, fill) {
    const key = id + '|' + st + '|' + v + '|' + fill; let u = SPR.get(key);
    if (u) return u;
    const t0 = performance.now(), I = U[id], m = getMaps(id, st, v, KM);
    u = bmpURL(I.compose ? I.compose(m, fill, st) : compose(m, fillLin(id, fill), { other: I.other(st), mul: I.mul, tint: I.tint }));
    SPR.set(key, u); stats.sprites += performance.now() - t0;
    return u;
  }
  // idle work: what the board will want next (a pick of each live colour, and the next colour down)
  const jobs = [], queued = new Set(); let jobT = null;
  const ric = (f) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(() => f({ timeRemaining: () => 10, didTimeout: false }), 60));
  function queue(key, fn) { if (queued.has(key)) return; queued.add(key); jobs.push(fn); if (!jobT) jobT = ric(run); }
  function run(dl) { jobT = null; const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 10 && (!dl || dl.didTimeout || dl.timeRemaining() > 3)) { try { jobs.shift()(); } catch (e) { console.error(e); } } if (jobs.length) jobT = ric(run); }

  const VAR = (id, t) => (hs('fin', t.i, Math.round(t.x), Math.round(t.y)) % U[id].V);
  const darkInk = '#1d1c1a';
  const f2 = (v) => (+v).toFixed(2);
  function draw(id, g, t, H) {
    const fill = String(t.fill || '#888888'), st = t.sel ? 1 : 0, v = st ? VAR(id, t) % Math.min(U[id].V, 2) : VAR(id, t);
    const t0 = performance.now();
    if (!(id in stats.first)) { stats.first[id] = 0; stats.open = id; setTimeout(() => { stats.open = null; }, 0); }   // the first board drawn in an item: what it cost
    const im = H.mk('image', { href: sprite(id, st, v, fill), x: f2(t.x + X0), y: f2(t.y + Y0), width: BW, height: BH, preserveAspectRatio: 'none' });
    g.append(im);
    if (stats.open === id) stats.first[id] += performance.now() - t0;
    if (st) {
      t.bg = id === 'wire' ? hexOf(linOf(PAPER)) : CREAM;
      g.setAttribute('data-sflift', '1');
      queueMicrotask(() => { const p = g.parentNode; if (p && g.getAttribute('data-sflift') && p.lastElementChild !== g) p.append(g); });   // above its neighbours, so its shadow falls on them
    } else {
      g.removeAttribute('data-sflift');
      if (id === 'wire') t.bg = hexOf(linOf(PAPER));
      if (id === 'bubble') t.bg = bubbleBg(fill);
      queue(id + 'S' + fill + v, () => sprite(id, 1, v % Math.min(U[id].V, 2), fill));
    }
    if (t.n > 1 && H.fill) { const f2c = String(H.fill(t.n - 1)); queue(id + 'N' + f2c + v, () => sprite(id, 0, v, f2c)); }
  }
  function ink(id, t, H) {
    if (id === 'bubble') return bubbleInk(t);
    if (t.sel && id !== 'wire') return darkInk;
    if (id === 'wire') { const p = fillLin('wire', t.fill), L = lumL(p), k = L > 0.07 ? 0.07 / L : 1; return hexOf(p.map((c) => c * k)); }   // the letters pressed in harder
    if (id === 'stamp') { const lw = String(t.tc).toLowerCase(); return lw === '#fff' || lw === '#ffffff' ? '#f7f1e3' : null; }   // knocked out of the ink: the card shows
    return null;
  }

  // ---------- the used-up slot: what the tile leaves behind, baked once (colour-free), for dark and light trays ----------
  const lightTray = () => { const tr = document.querySelector('.tray'); return !!(tr && tr.classList.contains('lighttray')); };
  function goneImage(id, lt) {
    const key = id + lt; let u = GONE.get(key); if (u) return u;
    const K = 2, w = Math.round(BW * K), h = Math.round(BH * K), out = new ImageData(w, h), px = out.data, n1 = vnoise(1301), n2 = vnoise(1307), r = rng(1311);
    const put = (j, rgb, a) => { if (a <= 0.003) return; a = Math.min(1, a); const oa = px[j + 3] / 255, na = a + oa * (1 - a); for (let c = 0; c < 3; c++) px[j + c] = (rgb[c] * a + px[j + c] * oa * (1 - a)) / na; px[j + 3] = na * 255; };
    // how deep a dent the tile left in the tray (heavy tiles press in; paper barely)
    const drops = id === 'bubble' ? Array.from({ length: 9 }, (_, q) => { const a = r() * 6.28, rr = q < 6 ? 28 + r() * 14 : 6 + r() * 20; return { x: Math.cos(a) * rr, y: Math.sin(a) * rr, r: 0.5 + r() * (q < 6 ? 0.9 : 0.6) }; }) : [];
    const deep = { pillow: 0.7, bevel: 1, glazed: 0.6, wire: 0.35, sticker: 0.25, stamp: 0.35, gem: 0.35, wood: 0.85 }[id];
    // a few loose bits: lint threads (pillow), sawdust (wood)
    const bits = Array.from({ length: id === 'pillow' ? 3 : 6 }, () => { const a = r() * 6.28, q = 8 + r() * 28; return { x: Math.cos(a) * q, y: Math.sin(a) * q, a: r() * 6.28, l: id === 'pillow' ? 2.5 + r() * 2.5 : 0.6 + r() * 1, c: id === 'pillow' ? (r() - 0.5) * 0.6 : 0 }; });
    for (let py = 0, j = 0; py < h; py++) for (let qx = 0; qx < w; qx++, j += 4) {
      const x = X0 + (qx + 0.5) / K, y = Y0 + (py + 0.5) / K, sd = sdR(x, y, AP, id === 'bevel' ? 1.4 : 4), d = -sd;
      if (d < -2.5) continue;
      const o = edgeN(x, y), k = o[0] * LH[0] + o[1] * LH[1];      // > 0: this side of the dent faces the light
      const inside = sat(0.5 + d * K), wall = Math.exp(-(((d - 0.8) / 1.0) ** 2));
      if (id === 'bubble') {   // popped: the wet ring the meniscus leaves, a drying skin of solution, a spray of droplets
        const ring = Math.exp(-(((d - 0.5) / 1.1) ** 2));
        put(j, lt ? [30, 32, 40] : [0, 0, 0], ring * (lt ? 0.2 : 0.32));
        put(j, [255, 255, 255], Math.exp(-(((d + 0.2) / 0.45) ** 2)) * ss(0, 0.8, k) * (lt ? 0.45 : 0.32));
        put(j, lt ? [0, 0, 0] : [255, 255, 255], inside * (lt ? 0.03 : 0.025) * (0.6 + 0.8 * n1(x / 9, y / 9)));
        for (const b of drops) {
          const q = Math.hypot(x - b.x, y - b.y); if (q > b.r + 0.8) continue;
          const cov = sat((b.r - q) * K + 0.5), rim = ss(b.r * 0.45, b.r, q), gl = Math.exp(-(((x - b.x + b.r * 0.35) ** 2 + (y - b.y + b.r * 0.4) ** 2) / (b.r * b.r * 0.07)));
          put(j, lt ? [20, 24, 32] : [0, 0, 0], cov * (0.12 + 0.3 * rim));
          put(j, [255, 255, 255], cov * gl * 0.85);
        }
        continue;
      }
      if (id === 'glazed') {   // the setting bed left behind: grey thinset, combed into low ridges by the notched trowel
        if (inside > 0) {
          const u2 = (x + y) * 0.7071, rid = 0.5 + 0.5 * Math.sin(u2 * 1.15 + 0.6 * n2(x / 8, y / 8)), grit = n1(x * 1.8, y * 1.8);
          const lit = 1 + 0.16 * (rid - 0.5) * 2 * Math.sign(Math.cos(u2 * 1.15)) + 0.06 * (grit - 0.5) - 0.3 * Math.exp(-(((d - 0.6) / 1.4) ** 2)) * Math.max(0, k);
          const g0 = lt ? 150 * lit : 60 * (1 + (lit - 1) * 1.6); put(j, [g0, g0 * 0.97, g0 * 0.94], inside * (lt ? 0.5 : 0.5));   // on a dark tray: a dark bed, close to the tray, the combing just showing
        }
        continue;
      }
      if (k > 0) put(j, [0, 0, 0], 0.6 * k * wall * deep * (lt ? 0.5 : 0.8));
      else put(j, [255, 255, 255], -0.55 * k * wall * deep * (lt ? 0.6 : 0.2));
      put(j, [0, 0, 0], inside * (lt ? 0.045 : 0.07) * deep);
      if (id === 'sticker') {   // a few shreds of the white face paper left on the glue, at the edge where it tore
        const edge = 1 - ss(0.5, 4.5, d), tear = ss(0.66, 0.72, fbm(n1, x / 3.2, y / 3.2, 3)) * edge * ss(0.45, 0.6, n2(x / 14, y / 14));
        put(j, [244, 242, 236], inside * tear * 0.9);
        put(j, lt ? [140, 125, 90] : [200, 195, 170], inside * 0.05);
      }
      if (id === 'stamp') { const dm = -sdR(x, y, 37.2, 2.6), ring = Math.exp(-((dm / 0.6) ** 2)) * ss(0.4, 0.7, n1(x / 2, y / 2)); put(j, lt ? [70, 70, 80] : [205, 205, 215], ring * 0.18); }
      if (id === 'gem') { let cw = 0; for (let q = 0; q < 6; q++) { const u2 = CORN[q], al = x * u2[0] + y * u2[1], pe = Math.abs(x * -u2[1] + y * u2[0]); if (al > 3 && d > 1.5) cw = Math.max(cw, Math.exp(-((pe / 0.45) ** 2))); } put(j, lt ? [0, 0, 0] : [255, 255, 255], cw * (lt ? 0.08 : 0.07)); }
      if (id === 'wire') { const dl = Math.abs(-sdHex(x, y, 36.6)), g0 = (1 - ss(0.4, 1.2, dl)) * ss(0.5, 0.75, n1(x * 1.1, y * 1.1)) * ss(0.35, 0.6, n2(x / 10, y / 10)); put(j, lt ? [80, 80, 86] : [225, 225, 232], g0 * 0.28); }
      if (id === 'pillow' || id === 'wood') for (const b of bits) {
        const dx = x - b.x, dy = y - b.y, ca = Math.cos(b.a), sa = Math.sin(b.a), al = dx * ca + dy * sa, pe = -dx * sa + dy * ca - b.c * al * al / 3;
        if (Math.abs(al) > b.l + 1) continue;
        const wdt = id === 'pillow' ? 0.32 : id === 'wood' ? 0.55 : 0.6, cov = sat((wdt - Math.abs(pe)) * K + 0.5) * (1 - ss(b.l - 0.5, b.l + 0.5, Math.abs(al)));
        if (cov > 0) put(j, id === 'pillow' ? (lt ? [150, 140, 125] : [225, 218, 200]) : id === 'wood' ? [214, 186, 140] : [226, 214, 200], cov * 0.85);
      }
    }
    u = bmpURL(out); GONE.set(key, u); return u;
  }

  // ---------- previews: the real tile, baked small, on the panel's slate card ----------
  function preview(id, H) {
    let u = PV.get(id);
    if (!u) { const I = U[id], m = getMaps(id, 0, 0, KP); u = pngURL(I.compose ? I.compose(m, '#4b8fc7', 0) : compose(m, fillLin(id, '#4b8fc7'), { other: I.other(0), mul: I.mul, tint: I.tint })); PV.set(id, u); MAPS.delete(id + 0 + 0 + KP); }
    return `<svg viewBox="-62 -50 128 96" xmlns="http://www.w3.org/2000/svg"><image href="${u}" x="${X0}" y="${Y0}" width="${BW}" height="${BH}" preserveAspectRatio="none"/></svg>`;
  }

  const item = (id) => ({
    finish: {
      tile(g, t, H) { draw(id, g, t, H); },
      gone(g, t, H) { g.append(H.mk('image', { href: goneImage(id, lightTray()), x: f2(t.x + X0), y: f2(t.y + Y0), width: BW, height: BH, preserveAspectRatio: 'none' })); },
      ink(t, H) { return ink(id, t, H); },
    },
    preview: (H) => preview(id, H),
  });
  return {
    k: 'finish',
    name: 'Physical finishes',
    stats,
    build() { encInit(); },
    items: { pillow: item('pillow'), bevel: item('bevel'), glazed: item('glazed'), wire: item('wire'), sticker: item('sticker'), stamp: item('stamp'), gem: item('gem'), wood: item('wood'), bubble: item('bubble') },
  };
})());
