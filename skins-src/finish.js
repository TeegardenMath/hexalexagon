// Finish skins: the classic tile finishes remade as physical tiles, each lit by one window up and to the left.
// Every finish is a per-pixel model (height field -> normals -> light, plus the material's own optics), baked once per
// state and variant into colour-free maps, then composed per fill colour (cheap) into an uncompressed BMP blob: URL that
// the board shows as one <image> per tile. Picked tiles turn to the pale side of the material (the game's cream), keep
// their colour on an edge, and lift: their shadow then falls on the neighbours (the group is moved to the top).
//   pillow  Pillow        an upholstered cushion: stuffed cotton twill, piped seam, gathers at the corners
//   bevel   Bevelled      a cast phenolic (Catalin) tile, solid colour through, a machined and polished chamfer
//   glazed  Glazed Tile   a handmade ceramic tile: thick glaze that pools and breaks at the rim, crazing, the window in it
//   wire    Pencil Outline coloured pencil on a card of drawing paper: wax caught on the paper's tooth
//   sticker Sticker       a die-cut gloss vinyl sticker with its white border, a corner lifting
//   stamp   Rubber Stamp  a rubber-stamp impression on card: ink squeezed to the edges, mottled, salted by the paper
//   gem     Folded Paper  a hexagon of kami creased corner to corner three times: a shallow six-facet pyramid, the edges hemmed under
//   wood    Woodgrain     a dyed tile of flat-sawn ash: cathedral arches, porous earlywood drinking the dye, eased edges, satin lacquer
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
  // used-up slots: GONEV[id] = how many variants (one is picked per slot by hashing the slot), GONEF[id] = (lt, gv) => image URL to draw that slot yourself
  const GONEV = { sticker: 3 }, GONEF = {};

  // ---- Pillow: a palm-sized knife-edge cushion: two hexagonal panels of dyed cotton twill sewn round a self-fabric
  // piping cord and stuffed firm. The stuffing pushes the middle up into a broad crown, so the seam (shorter than the
  // curved panel) pulls each side in between the corners, which stick out flatter as dog ears; the cloth the seam
  // can't take gathers into soft folds fanning in from the corners and puckers just inside the seam. The piping is a
  // round bead with a stitched crease where the panel meets it. Cloth optics: light wraps (it scatters in the yarn),
  // the shade goes deeper and richer in the dye, a broad low whitish sheen lies on the slopes facing the window and
  // grows at grazing angles (fibres), and the 2/1 twill's diagonal wales show where the light rakes them. A picked
  // cushion has a cream cover and keeps its coloured piping.
  const pillowBase = new Map();                       // what every variant shares (outline, pad, piping, weave), per state and scale
  function pillowShared(m, st) {
    const key = st + '|' + m.K, got = pillowBase.get(key); if (got) { if (++got.uses >= U.pillow.V) pillowBase.delete(key); return got; }
    const n = m.w * m.h, K = m.K, nB = vnoise(23), A = new Float32Array(n), D = new Float32Array(n).fill(-99), UU = new Float32Array(n), SK = new Uint8Array(n), HB = new Float32Array(n), WV = new Float32Array(n), TW = new Float32Array(n), NP = new Float32Array(n);
    const RC = 5.5, BOW = 2, HL = 24, SEAM = 3.25, PC = 1.55, PD = 1.65, CB = 1.8;   // corner radius, pull-in, half side, stitch line, cord radius, centre, seat
    const P = 1.3, wf = ss(2.1, 3.2, P * K), L6 = Math.log(6) / 0.16;   // the twill's wale pitch (units), faded where the sprite can't hold it
    pix(m, (x, y, i, bx, by) => {
      const sh = sdR(bx, by, AP, RC); if (sh > 2) return;
      // the seam drawn in between the corners
      let sk = 0, best = -1e9; for (let q = 0; q < 6; q++) { const p = bx * SIDE[q][0] + by * SIDE[q][1]; if (p > best) { best = p; sk = q; } }
      const u = bx * -SIDE[sk][1] + by * SIDE[sk][0], sd = sh + (Math.abs(u) < HL ? BOW * (1 - (u / HL) ** 2) : 0), d = -sd;
      // the nap: loose fibre ends standing off the cloth. At the outline they make a soft, ragged halo, not a cut edge
      const fz = d < 2 ? (0.45 * (nB(bx * 2.4 + 50, by * 2.4) - 0.5) + 0.22 * (ph(Math.round(bx * K), Math.round(by * K), 9) - 0.5)) * ss(1.8, 2.3, K) * (1 - ss(0, 2, d)) : 0;
      A[i] = sat(0.5 - (sd + fz) * K * 0.6 * (st ? LIFT.sc : 1));
      if (d < -1.2) return;
      D[i] = d; UU[i] = u; SK[i] = sk;
      // the pad: an inflated shape. A soft maximum over the six sides gives contours that are the hexagon at the seam
      // and round off towards the middle (no ridges to the corners), and leaves the corners lower: dog ears
      let se = 0; for (let k = 0; k < 6; k++) se += Math.exp(0.16 * (bx * SIDE[k][0] + by * SIDE[k][1] - AP));
      const tc = sat((-Math.log(se) / 0.16) / (AP - L6)), dd = Math.max(0, d - SEAM);
      const hp = CB - 0.4 + 12 * Math.pow(1 - (1 - tc) ** 2.2, 0.6) * (1 - Math.exp(-dd / 2.4));   // a soft fill: lower, and the cover rolls into the seam
      // the piping cord, half sunk in the seam; the stitching pulls the panel down into a soft valley against it
      const pd = d - PD, cord = Math.abs(pd) < PC ? CB * 0.8 + 0.75 * Math.sqrt(PC * PC - pd * pd) : 0;
      const lo = d < SEAM - 0.2 ? (d < 0.1 ? 0 : CB * ss(-1, 0.4, d)) : hp, df = cord - lo;
      HB[i] = (cord + lo + Math.sqrt(df * df + 0.5)) / 2;
      // the twill: diagonal wales of yarn floats, broken where the crossing yarn ties them down
      const q = (bx * 0.75 - by * 0.66) / P + 0.35 * nB(bx * 0.09, by * 0.09), fq = Math.floor(q), fr = q - fq, wale = 1 - Math.abs(fr - 0.5) * 2;
      const al = (bx * 0.66 + by * 0.75) / (P * 1.7) + fq * 0.37;
      WV[i] = wf * (wale * wale * (3 - 2 * wale)) * (0.88 + 0.12 * Math.cos(al * 6.2832));
      // yarn: thread-to-thread shade (streaks along the warp and the weft), the odd slub, loose fibre
      TW[i] = 0.035 * (nB(bx * 2.3, by * 0.11) - 0.5) + 0.03 * (nB(bx * 0.12 + 40, by * 2.1) - 0.5) + 0.04 * ss(0.8, 0.9, nB(bx * 1.3 + 90, by * 0.16));
      // the brushed nap over it: a fine soft mottle, tufts that lie this way or that
      NP[i] = 0.6 * (nB(bx * 0.9 + 7, by * 0.9 + 3) - 0.5) + 0.4 * (ph(Math.round(bx * K), Math.round(by * K), 5) - 0.5);
    });
    const b = { A, D, UU, SK, HB, WV, TW, NP, uses: 1, SEAM, HL };
    pillowBase.set(key, b); return b;
  }
  U.pillow = {
    V: 2, mul: false, other: (st) => linOf(st ? '#f2ead8' : '#ffffff'),
    model(m, st, v) {
      const n = m.w * m.h, B = pillowShared(m, st), { D, UU, SK, WV, TW, NP, SEAM, HL } = B, nA = vnoise(11 + v), nC = vnoise(29 + v), nS = vnoise(37 + v), r = rng(91 + v * 7);
      m.A.set(B.A);
      // the corner gathers: two or three tension folds fanning in from each corner
      const folds = CORN.map(() => { const c = 2 + (r() < 0.6 ? 1 : 0), out = []; for (let j = 0; j < c; j++) out.push({ th: (j - (c - 1) / 2) * (0.62 + r() * 0.2) + (r() - 0.5) * 0.22, a: 0.55 + r() * 0.5, l: 11 + r() * 9 }); return out; });
      pix(m, (x, y, i, bx, by) => {
        const d = D[i]; if (d < -1.2) return;
        const dd = Math.max(0, d - SEAM); let hp = 0;
        if (dd > 0) {
          // gathers fanning in from each corner: soft rolls of cloth, widening as they go
          for (let k = 0; k < 6; k++) {
            const s = 46.5 - (bx * CORN[k][0] + by * CORN[k][1]); if (s > 26 || s < 0) continue;
            const w = bx * -CORN[k][1] + by * CORN[k][0];
            for (const f of folds[k]) {
              const along = s * Math.cos(f.th) + w * Math.sin(f.th); if (along < 1.5) continue;
              const pe = -s * Math.sin(f.th) + w * Math.cos(f.th), wd = 1.7 + along * 0.16;
              hp += f.a * Math.exp(-((pe / wd) ** 2)) * ss(1.5, 5, along) * (1 - ss(f.l * 0.55, f.l, along)) * ss(0, 2.5, dd);
            }
          }
          // puckers just inside the seam: the side drawn in, its cloth crowded into small ripples across it
          if (dd < 10) {
            const u = UU[i], sk = SK[i], pv = nS(u * 0.3 + sk * 13, 4.5), pk = Math.sin(u * 1.6 + 3.2 * pv) * ss(0.3, 0.65, nC(u * 0.22 + sk * 7, dd * 0.15 + 2)) * (0.3 + 0.7 * (Math.abs(u) < HL ? 1 - (u / HL) ** 2 : 0));
            hp += 0.32 * pk * Math.exp(-dd / (1.2 + 1.6 * pv)) * ss(0, 0.9, dd);
          }
          // a soft cover over a soft fill slumps: the stuffing is uneven and the cloth lies in broad, shallow rumples
          const rg = ss(0.45, 0.7, nS(bx / 10, by / 10));
          hp += (0.9 * (fbm(nA, bx / 13, by / 13, 2) - 0.5) + (rg > 0 ? 0.45 * rg * Math.sin((bx * 0.8 + by * 0.6) / 3.4 + 5 * nC(bx / 16, by / 16)) : 0)) * ss(0, 4, dd);
        }
        m.Hg[i] = B.HB[i] + hp + 0.03 * WV[i];
        m.M[i] = st ? 1 - ss(SEAM - 0.35, SEAM + 0.1, d) : 1;
      });
      const { NX, NY, NZ } = normals(m), cav = cavity(m, 3), cv2 = cavity(m, 0.9);
      m.T = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        if (m.A[i] <= 0) continue;
        // loose cotton scatters light many times: it wraps far round the form, and the shade stays soft and coloured
        const nl = NX[i] * LV[0] + NY[i] * LV[1] + NZ[i] * LV[2], wrap = Math.max(0, (nl + 0.45) / 1.45);
        const ao = sat(1 - cav[i] * 0.13) * sat(1 - cv2[i] * 0.25), gz = 1 - NZ[i], np = NP[i];
        // no surface lobe (that is a coating). The nap: fibre ends seen side-on where the cloth turns away from the eye
        // scatter the room's light back, a pale soft haze on every steep slope, more on the window's side
        const haze = (0.018 + 0.5 * ss(0.05, 0.45, gz) * (0.09 + 0.22 * Math.max(0, nl + 0.2))) * (1 + 0.6 * np) + 0.012 * WV[i] * Math.max(0, nl);
        m.D[i] = (0.25 * ao + 0.78 * wrap * ao) * (1 + TW[i] + 0.09 * np);
        m.S[i] = haze * (0.5 + 0.5 * ao);
        m.T[i] = 1 + 0.26 * (1 - sat(wrap * 1.3)) + 0.18 * (1 - ao) - 0.35 * sat(haze * 5) + (st ? 0.9 * m.M[i] : 0);   // richer dye in the shade and creases, washed out under the nap's haze; a picked cushion's piping a deeper shade, so it reads even on pastels
      }
      if (st) { shadow(m, 6, true, 0.85, 4.2, 0.4); shadow(m, 2, false, 0.8, 1.6, 0.2, 'pillow' + st); }
      else { shadow(m, 1.2, true, 0.32, 2.6, 0.42); shadow(m, 0.35, false, 0.8, 0.7, 0.4, 'pillow' + st); }
    },
  };
  // the used-up slot. A cushion weighs next to nothing: no dent. Its contact patch kept the dust off, so a faint, soft
  // cleaner footprint remains, a hair of dust at its edge, and the cotton shed a little: a pilled tuft or two of short
  // curled fibre, the odd loose curly fibre, near where its bottom rubbed. Six variants, one picked per slot
  GONEV.pillow = 6;
  GONEF.pillow = (lt, gv) => {
    const K = 2, w = Math.round(BW * K), h = Math.round(BH * K), n = w * h, out = new ImageData(w, h), px = out.data;
    const r = rng(4211 + gv * 977), nF = vnoise(4219 + gv * 31), LD = new Float32Array(n);
    // fibres: short curling strokes splatted into a density map
    const splat = (x, y, rad, a) => {
      const cx = (x - X0) * K, cy = (y - Y0) * K, R = rad * K * 2.2, s2 = 1 / (rad * K) ** 2;
      for (let yy = Math.max(0, Math.floor(cy - R)), y1 = Math.min(h - 1, Math.ceil(cy + R)); yy <= y1; yy++) for (let xx = Math.max(0, Math.floor(cx - R)), x1 = Math.min(w - 1, Math.ceil(cx + R)); xx <= x1; xx++) {
        const dx = xx + 0.5 - cx, dy = yy + 0.5 - cy, i = yy * w + xx; LD[i] = Math.min(1.4, LD[i] + a * Math.exp(-(dx * dx + dy * dy) * s2));
      }
    };
    const fibre = (x, y, ang, len, curl, rad, a) => { let c = curl; for (let t = 0; t < len; t += 0.16) { splat(x, y, rad, a); x += Math.cos(ang) * 0.16; y += Math.sin(ang) * 0.16; ang += c * 0.16; c += (r() - 0.5) * 0.9; } };
    // where things land: near the rim of the contact patch, on a random side
    const spot = (lo, hi) => { for (let q = 0; q < 30; q++) { const a = r() * 6.2832, rr = 12 + r() * 32, x = Math.cos(a) * rr, y = Math.sin(a) * rr, dd = -sdR(x, y, AP - 4, 10); if (dd > lo && dd < hi) return [x, y]; } return [0, 28]; };
    const side = r() * 6.2832, tufts = [1, 2, 0, 3, 1, 2][gv];
    for (let q = 0; q < tufts; q++) {
      let [x, y] = spot(0.5, 7);
      if (q && r() < 0.6) { x = x * 0.7 + Math.cos(side) * 9; y = y * 0.7 + Math.sin(side) * 9; }   // fluff gathers toward the side it was dragged
      const sz = 1 + r() * 1.1, m = 7 + ((r() * 5) | 0);
      splat(x, y, sz * 0.5, 0.75); splat(x + (r() - 0.5) * sz * 0.6, y + (r() - 0.5) * sz * 0.6, sz * 0.3, 0.5);                                                       // the pilled knot
      for (let f = 0; f < m; f++) { const a = r() * 6.2832, o = r() * sz * 0.5; fibre(x + Math.cos(a) * o, y + Math.sin(a) * o, a + (r() - 0.5) * 2.4, sz * (0.9 + r() * 1.4), (r() < 0.5 ? -1 : 1) * (0.8 + r() * 2), 0.14, 0.34); }
    }
    if (gv % 3 !== 2) { const [x, y] = spot(-1, 9); fibre(x, y, r() * 6.2832, 6 + r() * 7, (r() - 0.5) * 0.9, 0.12, 0.5); }   // one loose curly fibre
    // the fluff's shadow: its density thrown down-right and softened
    const SH = new Float32Array(n), ox = Math.round(-LH[0] * 0.7 * K), oy = Math.round(-LH[1] * 0.7 * K);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sx = x - ox, sy = y - oy; if (sx >= 0 && sy >= 0 && sx < w && sy < h) SH[y * w + x] = LD[sy * w + sx]; }
    blur(SH, w, h, 1, 2);
    const fpA = (lt ? 0.035 : 0.05) * (0.7 + 0.3 * r()), rimA = (lt ? 0.05 : 0.04) * (0.6 + 0.6 * r()), lint = lt ? [236, 233, 228] : [214, 209, 200];
    for (let py = 0, i = 0, j = 0; py < h; py++) for (let qx = 0; qx < w; qx++, i++, j += 4) {
      const x = X0 + (qx + 0.5) / K, y = Y0 + (py + 0.5) / K, dc = -sdR(x, y, AP - 4, 10);
      // the footprint: cleaner inside (darker on a dark tray, lighter on paper), a soft patchy line of dust at its edge
      const foot = ss(-3, 4, dc) * fpA * (0.5 + 0.9 * (nF(x / 7, y / 7) - 0.5)), rim = Math.exp(-(((dc + 0.6) / 1.6) ** 2)) * rimA * ss(0.35, 0.75, nF(x / 3 + 40, y / 3));
      let R = 0, G = 0, B = 0, A = 0;
      const lay = (c, a) => { if (a <= 0.002) return; a = Math.min(1, a); R = c[0] * a + R * (1 - a); G = c[1] * a + G * (1 - a); B = c[2] * a + B * (1 - a); A = a + A * (1 - a); };
      lay(lt ? [255, 255, 255] : [0, 0, 0], foot);
      lay(lt ? [120, 112, 100] : [190, 186, 176], rim);
      lay([0, 0, 0], Math.min(1, SH[i]) * (lt ? 0.2 : 0.4));
      const ld = LD[i];
      if (ld > 0.01) {   // the fluff, lit from the upper left: brighter where it rises toward the window
        const gx = LD[qx < w - 1 ? i + 1 : i] - LD[qx > 0 ? i - 1 : i], gy = LD[py < h - 1 ? i + w : i] - LD[py > 0 ? i - w : i], lit = clamp(1 + 0.45 * (gx * -LH[0] + gy * -LH[1]), 0.7, 1.25);
        lay(lint.map((c) => Math.min(255, c * lit)), Math.min(1, ld) * (lt ? 0.75 : 0.8));
      }
      if (A <= 0.002) continue;
      px[j] = R / A; px[j + 1] = G / A; px[j + 2] = B / A; px[j + 3] = A * 255;
    }
    return bmpURL(out);
  };

  // ---- Bevelled: a cast phenolic tile (Catalin, the old "Bakelite" of game pieces), solid colour right through, its
  // top edge machined into a 36-degree chamfer all round and then polished. Each facet turns to the light at its own
  // angle: the one facing the window is the brightest and mirrors the window, the far ones fall into deep, saturated
  // shade (the resin is a touch translucent), crisp mitre lines run into the corners and the lit arrises glint. The
  // face is a deep even colour with a soft gloss sheen from the ceiling. Picked: two-ply stock, a thin ivory layer
  // bonded on the coloured body, so the chamfer cuts through the ivory and shows a crisp ivory-to-colour line.
  U.bevel = {
    V: 1, mul: false, other: () => linOf('#f7eed7'),
    model(m, st) {
      const CW = 6.6, TC = 36 * Math.PI / 180, RA = 0.45, RO = 0.45, RC = 1.0, IVD = 1.9, nW = vnoise(5), nL = vnoise(13);
      const n = m.w * m.h, SS = (m.SS = new Float32Array(n)), K = m.K;
      let oD = 0, oS = 0, oM = 0, oX = 0;
      const shade = (bx, by) => {                     // one sample of the tile top: sets oD, oS, oM, oX
        let k = 0, best = -1e9;
        for (let q = 0; q < 6; q++) { const t = bx * SIDE[q][0] + by * SIDE[q][1]; if (t > best) { best = t; k = q; } }
        const d = Math.max(0, AP - best), gx = SIDE[k][0], gy = SIDE[k][1];
        // the tilt of the surface across the edge: outer arris, flat chamfer, face arris, flat face
        let tl = d < RO ? TC + (1.35 - TC) * (1 - d / RO) : d < CW - RA ? TC : d < CW + RA ? TC * (CW + RA - d) / (2 * RA) : 0;
        if (d > RO && d < CW - RA) tl += 0.012 * Math.sin(d * 7.3 + 3 * nL(bx * 0.15 + k * 9, by * 0.15)) + 0.008 * (nL(d * 2.1, k * 5.7 + (bx - by) * 0.05) - 0.5);   // lap lines along the chamfer
        const st_ = Math.sin(tl);
        let nx = gx * st_, ny = gy * st_, nz = Math.cos(tl);
        if (d >= CW - RA) { const w = ss(CW - RA, CW + 2, d); nx += w * 0.014 * (fbm(nW, bx / 11, by / 11, 2) - 0.5); ny += w * 0.014 * (fbm(nW, bx / 11 + 31, by / 11 + 7, 2) - 0.5); }   // the polish is not perfectly flat
        const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
        const nl = nx * LV[0] + ny * LV[1] + nz * LV[2];
        oD = 0.22 + 1.2 * Math.max(0, nl);
        const vl = Math.hypot(bx, by, CAMH), Vx = -bx / vl, Vy = -by / vl, Vz = CAMH / vl, vn = Vx * nx + Vy * ny + Vz * nz;
        const rx = 2 * vn * nx - Vx, ry = 2 * vn * ny - Vy, rz = 2 * vn * nz - Vz;
        oS = fres(0.045, Math.max(0, vn)) * env(rx, ry, rz) * 1.5;
        const ch = 1 - ss(CW - RA, CW + RA, d);       // on the chamfer
        oX = ch * (0.035 + 0.06 * (1 - sat(nl / 0.5)));  // light scattered up through the thin edge: deep, saturated
        if (st) {                                     // the ivory ply: down to depth IVD below the face, then the colour
          const z = d >= CW ? 0 : (CW - d) * Math.tan(TC);
          oM = ss(IVD - 0.12, IVD + 0.12, z);
          oD *= 1 - 0.22 * Math.exp(-(((z - IVD) / 0.16) ** 2));   // the glue line
          oX *= oM;
        } else oM = 1;
      };
      const so = 0.25 / K, sub = [[-so * 0.5, -so * 1.5], [so * 1.5, -so * 0.5], [so * 0.5, so * 1.5], [-so * 1.5, so * 0.5]];
      pix(m, (x, y, i, bx, by) => {
        const sd = sdR(bx, by, AP, RC), d = -sd;
        const a = sat(0.5 - sd * K * (st ? LIFT.sc : 1)); m.A[i] = a; if (a <= 0) return;
        m.Hg[i] = Math.min(d, CW) * Math.tan(TC);
        if (d > CW + 1.2) { shade(bx, by); m.D[i] = oD; m.S[i] = oS; m.M[i] = oM; SS[i] = oX; return; }
        let D = 0, S = 0, M = 0, X = 0;
        for (const s of sub) { shade(bx + s[0], by + s[1]); D += oD; S += oS; M += oM; X += oX; }
        m.D[i] = D / 4; m.S[i] = S / 4; m.M[i] = M / 4; SS[i] = X / 4;
      });
      // a cast tile casts a firm shadow; picked, it lifts and the shadow spreads onto the neighbours
      if (st) { shadow(m, 7, false, 0.85, 4, 0.42, 'bevel' + st); shadow(m, 3, false, 0.8, 1.6, 0.2, 'bevel' + st); }
      else { shadow(m, 2.8, false, 0.85, 1.4, 0.5, 'bevel' + st); shadow(m, 0.5, false, 0.8, 0.6, 0.38, 'bevel' + st); }
    },
    compose(m, fill, st) {
      if (!ENC) encInit();
      const { w, h, A, D, S, M, SH, SS } = m, out = new ImageData(w, h), px = out.data, fl = linOf(fill), iv = U.bevel.other(st);
      const L = Math.max(0.004, lumL(fl)), deep = fl.map((c) => c * Math.min(1.8, c / L));   // colour after a few bounces in the resin
      for (let i = 0, j = 0; i < w * h; i++, j += 4) {
        const a = A[i], sh = SH[i];
        if (a <= 0.002) { if (sh > 0.002) px[j + 3] = Math.round(sh * 255); continue; }
        const mi = M[i], d = D[i], s = S[i], x = SS[i], oa = a + sh * (1 - a), f = a / oa;
        for (let c = 0; c < 3; c++) { const b = iv[c] + (fl[c] - iv[c]) * mi, dp = iv[c] + (deep[c] - iv[c]) * mi; px[j + c] = enc(b * d + dp * x + s) * f; }
        px[j + 3] = Math.round(oa * 255);
      }
      return out;
    },
  };

  // ---- Glazed Tile: a handmade glossy tile. A pale buff earthenware body (rounded rim, a shallow dish, the waves of a
  // hand-pressed face) under a glass of coloured glaze. The glaze finds its own level: it pools deep in the hollows
  // (more glass, so a deeper, richer colour: Beer-Lambert, light down to the clay and back) and runs thin off the
  // rounded rim, where the colour breaks pale and the clay and its iron specks show through. Its surface is a mirror:
  // the window (glazing bars and all) is seen in it, wobbling over the waves, the rest of the room dim in it. The odd
  // pinhole, faint crazing. Picked: an opaque cream tin glaze, its colour painted round the rim by hand.
  const GLZ = { body: [0.8, 0.71, 0.56], cream: [0.9, 0.84, 0.7], cam: 150, fu: 1.8, wh: 4.4, af: AP - 1.5 };   // fu: the face sits this far up the slab; wh: the side wall seen below it
  function glzEnv(rx, ry, rz) {                     // the room as the glaze sees it: dim walls, a paler ceiling, and in it
    let e = rz < 0 ? 0.02 : 0.035 + 0.11 * rz * rz;  // the skylight, up and to the left: a flat glazed panel with bars, so
    if (rz > 0.05) {                                 // its reflection has straight edges (bent only by the glaze)
      const k = 1 / rz, a = k * (rx * LH[0] + ry * LH[1]), b = k * (rx * LH[1] - ry * LH[0]);
      const win = ss(0.175, 0.19, a) * (1 - ss(3.4, 4.2, a)) * (1 - ss(0.95, 0.98, Math.abs(b)));
      if (win > 0) {
        const bar = 1 - 0.9 * Math.exp(-(((a - 0.62) / 0.03) ** 2));
        const c = rx * LV[0] + ry * LV[1] + rz * LV[2], sun = Math.exp(-(((1 - c) / 0.05) ** 2));
        e += win * bar * (3 + 0.8 * a + 9 * sun);
      }
    }
    return e;
  }
  U.glazed = {
    V: 2,
    model(m, st, v) {
      const { w, h, K } = m, n = w * h, nU = vnoise(301 + v), nP = vnoise(333 + v), nS = vnoise(347 + v), cr = worley(4049 + v * 31), rr = rng(71 + v);
      const holes = Array.from({ length: 3 }, () => [(rr() - 0.5) * 56, (rr() - 0.5) * 60, 0.45 + rr() * 0.35]);
      const B = new Float32Array(n), FF = new Float32Array(n), DD = new Float32Array(n), CR = new Float32Array(n), SP = new Float32Array(n), BD = st ? new Float32Array(n) : null, WU = new Float32Array(n).fill(-1), WX = new Float32Array(n), WY = new Float32Array(n);
      pix(m, (x, y, i, bx, by) => {
        // a slab seen a little from the front: the glazed face, and below its lower edges a strip of the side wall
        const fy = by + GLZ.fu, sd = sdR(bx, fy, GLZ.af, 4), d = -sd; let su = sd;
        if (sd > -0.6 && sd < GLZ.wh && fy > -6) for (let k = 1; k <= 16; k++) {
          const tt = k * GLZ.wh / 16, s2 = sdR(bx, fy - tt, GLZ.af, 4); if (s2 < su) su = s2;
          if (s2 <= 0 && WU[i] < 0) { WU[i] = tt / GLZ.wh; const gx = sdR(bx + 0.05, fy - tt, GLZ.af, 4) - s2, gy = sdR(bx, fy - tt + 0.05, GLZ.af, 4) - s2, gl = Math.hypot(gx, gy) || 1; WX[i] = gx / gl; WY[i] = gy / gl; break; }
        }
        if (WU[i] < 0 && su < 0.6 && sd > -0.6) { WU[i] = 1; WX[i] = 0; WY[i] = 1; }
        m.A[i] = sat(0.5 - su * K * (st ? LIFT.sc : 1)); DD[i] = d; if (d < -1) return;
        // the hand-pressed face: a low lip, a shallow dish inside it, long low waves; the outer edge rounded off
        const F = 2.4 - 0.45 * ss(3.5, 9, d) - 0.25 * ss(9, 26, d) + 1.3 * (fbm(nU, bx / 20, by / 20, 2) - 0.5) * ss(4, 12, d), e = 3.6;
        FF[i] = F; B[i] = F - (d < e ? 2.4 * (1 - Math.sqrt(Math.max(0, 1 - (1 - d / e) ** 2))) : 0);
        CR[i] = 1 - ss(0, 0.06, cr(bx / 7, by / 7));
        const sk = nS(bx * 1.7, by * 1.7); SP[i] = ss(0.9, 0.97, sk) * ss(0.5, 0.7, nP(bx / 9, by / 9));   // iron specks in the clay
        if (BD) { const wob = 0.7 * (nP(bx / 5 + 40, by / 5) - 0.5); BD[i] = ss(1.8, 2.6, d + wob) * (1 - ss(6.6, 7.4, d + wob)); }
      });
      // the glaze: thicker where the body sits below its surroundings, thin where it rounds over the rim
      const Bs = blur(Float32Array.from(FF), w, h, 4 * K, 2), t = new Float32Array(n), S = new Float32Array(n);
      let tr = 0, tn = 0;
      for (let i = 0; i < n; i++) {
        const d = DD[i]; if (d < -1) continue;
        let g = Math.max(0.1, 0.6 + 1.05 * (Bs[i] - FF[i])) * (0.45 + 0.55 * ss(0.2, 2.4, d));
        const px = i % w, py = (i / w) | 0, bx = X0 + (px + 0.5) / K, by = Y0 + (py + 0.5) / K;
        for (const [hx, hy, hr] of holes) { const q = Math.hypot(bx - hx, by - hy); if (q < hr * 3) g *= 1 - 0.75 * Math.exp(-((q / hr) ** 2)); }
        t[i] = g; S[i] = B[i] + 0.9 * g + 0.04 * (nP(bx / 2.2, by / 2.2) - 0.5);   // and a faint orange peel
        if (d > 12) { tr += g; tn++; }
      }
      blur(S, w, h, 2 * K, 2);                       // surface tension: the glass is smoother than the clay
      tr = tr / Math.max(1, tn);
      m.Hg = B; const nb = normals(m); m.Hg = S; const ng = normals(m);
      const T = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        if (m.A[i] <= 0) continue;
        const d = DD[i], px = i % w, py = (i / w) | 0, bx = X0 + (px + 0.5) / K, by = Y0 + (py + 0.5) / K;
        T[i] = t[i] / tr;
        // diffuse: the light goes through the glass to the clay and back: soft, from the body's shape
        const nl = Math.max(0, nb.NX[i] * LV[0] + nb.NY[i] * LV[1] + nb.NZ[i] * LV[2]);
        m.D[i] = (0.3 + 0.74 * nl) / (0.3 + 0.74 * 0.62) * (1 - CR[i] * (st ? 0.16 : 0.05)) * (1 - 0.45 * SP[i] * (1 - ss(0.2, 0.8, T[i])));
        // the mirror: the room in the glass, seen from a camera a little way above
        const NX = ng.NX[i], NY = ng.NY[i], NZ = ng.NZ[i], vx = -bx / GLZ.cam, vy = -by / GLZ.cam, vl = Math.hypot(vx, vy, 1), Vx = vx / vl, Vy = vy / vl, Vz = 1 / vl;
        const vn = Vx * NX + Vy * NY + Vz * NZ, rx = 2 * vn * NX - Vx, ry = 2 * vn * NY - Vy, rz = 2 * vn * NZ - Vz;
        const gl = ss(-0.4, 0.5, d);                     // the glaze rolls on over the edge
        m.S[i] = gl * fres(0.04, Math.max(0, vn)) * glzEnv(rx, ry, rz) + CR[i] * 0.012 * nl;
        const u = WU[i]; if (u < 0) continue;
                // the side wall: bare buff clay in the shade (it faces away from the window), the glaze rolled a little way
        // over its top in an uneven line, darker where it meets the tray
        const ww = sat(0.5 + (-d) * K), gz = 1 - ss(0.3, 0.5, u + 0.16 * (nP(bx / 3, by / 3) - 0.5)), wn = WX[i] * LH[0] + WY[i] * LH[1];
        const dw = (0.3 + 0.2 * wn) * (1 - 0.65 * ss(0.62, 1, u)) * (1 + 0.22 * (nS(bx * 2.4, by * 2.4) - 0.5)) * (1 - 0.1 * gz);
        const sw = gz * (0.02 + 0.4 * Math.exp(-(((u - 0.05) / 0.07) ** 2)));
        m.D[i] += (dw - m.D[i]) * ww; m.S[i] += (sw - m.S[i]) * ww; T[i] += ((st ? 0 : 1.3) * gz - T[i]) * ww; if (BD) BD[i] *= 1 - ww;
      }
      m.T = T; m.M = BD;
      if (st) { shadow(m, 7.5, false, 0.85, 4, 0.42, 'glazed' + st); shadow(m, 3, false, 0.8, 1.6, 0.2, 'glazed' + st); }
      else { shadow(m, 6, true, 0.36, 1.8, 0.6); shadow(m, 0.5, false, 0.8, 0.6, 0.35, 'glazed' + st); }
      m.Hg = null;
    },
    // per colour: clay x (fill / clay)^(depth), so the glaze at its usual depth is exactly the palette colour
    compose(m, fill, st) {
      if (!ENC) encInit();
      const { w, h, A, D, S, SH, T, M } = m, n = w * h, out = new ImageData(w, h), px = out.data, fl = linOf(fill), bo = GLZ.body, cm = GLZ.cream;
      // (a strong colour soon goes opaque: past three-quarters depth it deepens no faster than a middling one)
      const tab = [0, 1, 2].map((c) => { const f = clamp(fl[c], 1e-4, bo[c] * 1.25), lr = Math.log(f / bo[c]), ls = Math.max(lr, -1.3), f3 = f * Math.exp(-0.25 * ls), a = new Float32Array(513);
        for (let q = 0; q <= 512; q++) { const T = q / 128; a[q] = T >= 0.75 ? f * Math.exp(ls * (T - 1)) : Math.min(bo[c], f3 * Math.exp(lr * (T - 0.75))); } return a; });
      for (let i = 0, j = 0; i < n; i++, j += 4) {
        const a = A[i], sh = SH[i];
        if (a <= 0.002) { if (sh > 0.002) px[j + 3] = Math.round(sh * 255); continue; }
        const q = clamp((M ? Math.max(1.5, T[i]) : T[i]) * 128, 0, 512) | 0; let r = tab[0][q], g = tab[1][q], b = tab[2][q];
        if (M) { const k = M[i]; r = cm[0] + (r - cm[0]) * k; g = cm[1] + (g - cm[1]) * k; b = cm[2] + (b - cm[2]) * k; }
        const d = D[i], s = S[i]; r = r * d + s; g = g * d + s; b = b * d + s;
        const oa = a + sh * (1 - a), f = a / oa;
        px[j] = enc(r) * f; px[j + 1] = enc(g) * f; px[j + 2] = enc(b) * f; px[j + 3] = Math.round(oa * 255);
      }
      return out;
    },
  };
  // the used-up slot: the bed of thinset the tile was set in, seen after the tile has been prised off. Combed into
  // ridges by a notched trowel (each slot swept its own way), the ridge tops squashed flat where the tile pressed,
  // carrying the ribs of the tile's back, torn into pulled peaks where mortar stuck to the tile and came away; the
  // furrows trowel-smooth, here and there scraped through to the board; a squeezed bead tracing the old tile edge;
  // sandy grey cement, darker where damp, an air pit or two, crumbs. Matte, lit from the upper left.
  GONEV.glazed = 4;
  GONEF.glazed = (lt, gv) => {
    if (!ENC) encInit();
    const K = 2, w = Math.round(BW * K), h = Math.round(BH * K), n = w * h, out = new ImageData(w, h), px = out.data;
    const r = rng(9001 + gv * 77), nA = vnoise(9011 + gv), nB = vnoise(9029 + gv), nC = vnoise(9041 + gv), nG = vnoise(9059 + gv);
    const th = (gv * 47 + 18 + r() * 25) * Math.PI / 180, ca = Math.cos(th), sa = Math.sin(th), P = 5.6 + r() * 1.2, bend = (r() - 0.5) / 160;
    const col = 0.3 + r() * 0.3, torn = 0.42 + r() * 0.12, rb = (r() - 0.5) * 2;   // how far the ridges collapsed; how much tore away
    const pits = Array.from({ length: 5 + (r() * 4 | 0) }, () => [(r() - 0.5) * 72, (r() - 0.5) * 78, 0.25 + r() * 0.35]);
    const crumbs = Array.from({ length: 3 + (r() * 3 | 0) }, () => { const a = r() * 6.28, q = 30 + r() * 15; return [Math.cos(a) * q, Math.sin(a) * q, 0.35 + r() * 0.5]; });
    const H = new Float32Array(n), AL = new Float32Array(n), AB = new Float32Array(n), LD = new Float32Array(n);
    for (let py = 0, i = 0; py < h; py++) for (let qx = 0; qx < w; qx++, i++) {
      const x = X0 + (qx + 0.5) / K, y = Y0 + (py + 0.5) / K;
      const sd = sdR(x, y, AP - 0.9, 4) + 0.45 * (nA(x / 1.8, y / 1.8) - 0.5) + 0.35 * (nB(x / 8, y / 8) - 0.5), d = -sd;
      let hh = -1, cov = sat(0.5 + d * K);
      // the squeezed bead along the old tile edge, broken in places
      const bead = Math.exp(-(((sdR(x, y, AP, 4) + 0.5 + 0.3 * (nA(x / 1.5, y / 1.5) - 0.5)) / 0.55) ** 2)) * ss(0.25, 0.42, nC(x / 5, y / 5));
      if (d > -1) {
        // the comb: u across the ridges (with the trowel's slight arc and chatter), a square-ish notch profile
        const u0 = x * ca + y * sa, v = -x * sa + y * ca, u = u0 + bend * v * v + 0.35 * (nA(v / 6, u0 / 30) - 0.5), f = u / P - Math.floor(u / P), s = Math.abs(f - 0.5) * P;
        const hw = P * 0.27, rid = 1.25 * (1 - ss(hw - 0.45, hw + 0.45, s));
        // pressed: the tops flatten to a level that wanders over the bed, and spread a little sideways
        // (squashed, a ridge keeps its volume: lower and wider; where the tile's back was hollow they stand untouched)
        const press = sat(col * (0.2 + 2.2 * (nB(x / 13 + 5, y / 13) - 0.3))), lv = 1.25 * (1 - 0.72 * press), wd = Math.min(P * 0.47, hw * 1.25 / lv);
        const prof = 1.25 * (1 - ss(wd - 0.45, wd + 0.45, s)), top = Math.min(prof, lv), land = ss(0.12, 0.35, press) * ss(lv - 0.1, lv - 0.01, prof);
        hh = 0.28 + top;
        // the land: ribs of the tile's back, or torn up into pulled peaks
        const tr = ss(torn - 0.05, torn + 0.05, fbm(nC, x / 6, y / 6, 2)) * land;
        hh += land * (1 - tr) * 0.04 * (nA(x / 3 + rb * 9, y / 3) - 0.5);
        const pk = nG(x * 1.3 + 20, y * 1.3); hh += tr * (0.7 * pk * pk * pk - 0.15);
        LD[i] = land * (1 - tr); AB[i] = tr;
        // the furrows scraped through to the board here and there; ragged where the bed thins out at its edge
        const thin = ss(0.7, 0.8, nB(x / 9 + 30, y / 9)) * (1 - ss(0.1, 0.4, rid));
        cov *= 1 - 0.3 * thin * ss(0, 2, d);
        for (const [cx, cy, cr] of pits) { const q = Math.hypot(x - cx, y - cy); if (q < cr * 2.2) hh -= 0.35 * Math.exp(-((q / cr) ** 2)); }
        hh += 0.05 * (nG(x * 2.2, y * 2.2) - 0.5);                // sand
      }
      if (bead > 0.02) { hh = Math.max(hh, 1.7 * bead + 0.05 * (nG(x * 2.2, y * 2.2) - 0.5)); cov = Math.max(cov, ss(0.08, 0.3, bead)); }
      for (const [cx, cy, cr] of crumbs) { const q = Math.hypot(x - cx, y - cy) / cr; if (q < 1.3) { const b = Math.sqrt(Math.max(0, 1 - q * q)) * cr * 1.3; if (b > hh) hh = b; cov = Math.max(cov, sat((1.05 - q) * cr * K)); } }
      H[i] = hh; AL[i] = cov;
    }
    // light: Lambert from the normals, short shadows thrown down-right by the ridges (march toward the window)
    const L = lumL(linOf(lt ? '#a9a7a0' : '#5a5955')), tz = LV[2] / Math.hypot(LV[0], LV[1]);
    for (let py = 1, i0 = w; py < h - 1; py++, i0 += w) for (let qx = 1; qx < w - 1; qx++) {
      const i = i0 + qx, a = AL[i]; if (a <= 0.004) continue;
      const gx = (H[i + 1] - H[i - 1]) * K / 2, gy = (H[i + w] - H[i - w]) * K / 2, nl = Math.hypot(gx, gy, 1), dl = Math.max(0, (-gx * LV[0] - gy * LV[1] + LV[2]) / nl);
      let sh = 0; for (let t = 0.6; t < 2.6; t += 0.6) { const sx = qx + LH[0] * t * K, sy = py + LH[1] * t * K, j = (sy | 0) * w + (sx | 0); if (j > 0 && j < n && H[j] - H[i] > t * tz) sh = Math.max(sh, Math.min(1, (H[j] - H[i] - t * tz) * 3)); }
      const x = X0 + (qx + 0.5) / K, y = Y0 + (py + 0.5) / K;
      const damp = (0.84 + 0.16 * ss(0.3, 0.75, nC(x / 11, y / 11)) + 0.1 * AB[i]) * (1 - 0.14 * LD[i]);   // paler as it dries and where it tore fresh
      const grain = 1 + 0.16 * (nG(x * 3.1 + 40, y * 3.1) - 0.5) + (ph(qx, py, 91 + gv) > 0.985 ? -0.25 : 0) + (ph(qx, py, 93 + gv) > 0.99 ? 0.2 : 0);
      const v = L * damp * grain * (0.36 + 0.74 * dl * (1 - 0.75 * sh)) / (0.36 + 0.74 * 0.62);
      const sp = LD[i] * 0.03 * Math.max(0, (-gx * HV[0] - gy * HV[1] + HV[2]) / nl) ** 30;
      const j = i * 4, cr = enc(v * 1.0 + sp), cg = enc(v * 0.985 + sp), cb = enc(v * 0.95 + sp);
      px[j] = cr; px[j + 1] = cg; px[j + 2] = cb; px[j + 3] = Math.round(a * 255);
    }
    return bmpURL(out);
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

  // ---- Sticker: a die-cut gloss vinyl sticker stuck down on the tray. White vinyl a tenth of a millimetre thick, the
  // colour printed on it, a clear gloss laminate over everything, kiss-cut with an even white border and round corners.
  // The print is dead flat; what makes it a sticker is the laminate: a clear-coat mirror (F0 0.04) that shows the
  // skylight as a glare with a crisp, wandering edge (the vinyl is never laid quite flat, and the laminate has a fine
  // orange peel), the cut edge rolled over into a hairline of light on the window side and a dark contact line on the
  // other, no shadow where it is stuck. Some have a corner starting to lift (a curl that catches the window as a streak,
  // shades the vinyl under it and throws a soft shadow); trapped air is laid over each tile (stickerBubbles). Picked: peeled off and
  // held up, printed the other way about: white face, coloured border, bowed a little.
  // trapped air: what gets caught under vinyl varies: round pinheads, blisters drawn out along a slight wrinkle, wide
  // flat ones that barely lift, sharp little tents, lobed ones pinned at a few points, a tight cluster of tiny ones.
  // Each is a small height field under the film, lit like the rest (lit side lighter, far side in shade, a glint only
  // where a slope turns far enough to the window), baked lazily per shape, angle and height, and laid over each tile
  // at spots hashed from the tile: 0 to 2 per sticker, each its own shape, size, angle and height
  const STK_CK = [-1, -1, 3, 2];                    // each variant's lifting corner (none, none, bottom, lower right)
  const STKB = new Map();
  const STK_CL = [0, 1, 2].map((k) => { const r = rng(1777 + k * 31); return Array.from({ length: 4 + k }, () => { const a = r() * 6.28, q = 0.25 + r() * 0.5, ri = 0.16 + r() * 0.16; return [Math.cos(a) * q, Math.sin(a) * q, ri]; }); });
  const STK_SH = [   // on a unit disc: u along the axis, v across; height in the same units
    (u, v) => { const q = u * u + v * v; return q < 1 ? (1 - q) ** 2 : 0; },                                                              // pinhead
    (u, v, k) => { const w = v * 2.8 + 0.8 * u * u * (k - 1), q = u * u + w * w; return q < 1 ? (1 - q) ** 1.5 : 0; },                    // blister along a wrinkle, bowed
    (u, v, k) => { const a = Math.atan2(v, u), q = (u * u + v * v) * (1 + 0.18 * Math.sin(2 * a + k * 2.4) + 0.1 * Math.sin(3 * a + k)); return q < 1 ? ss(1, 0, q) : 0; },   // flat and wide, a soft swell
    (u, v) => { const d = Math.hypot(Math.max(0, Math.abs(u) - 0.35) * 1.4, v * 1.8); return d < 1 ? (1 - d) ** 1.3 : 0; },                // tented: a short sharp ridge
    (u, v, k) => { const a = Math.atan2(v, u), q = (u * u + v * v) * (1 + 0.17 * Math.sin(2 * a + k * 2.1) + 0.09 * Math.sin(3 * a + k * 4.3)); return q < 1 ? (1 - q) ** 1.6 : 0; },   // irregular, pinned unevenly
    (u, v, k) => { let h = 0; for (const [cx, cy, ri] of STK_CL[k]) { const q = ((u - cx) ** 2 + (v - cy) ** 2) / (ri * ri); if (q < 1) h = Math.max(h, ri * (1 - q) ** 2); } return h; },   // a cluster
  ];
  const STK_HT = [0.2, 0.1, 0.045, 0.26, 0.17, 0.3];  // each shape's height for its size (a flat one barely lifts; a tent is steep)
  function stickerBubble(s, ai, k, hc) {
    const key = s + '|' + ai + '|' + k + '|' + hc; let u = STKB.get(key); if (u) return u;
    const n = 40, e = 2 / n, out = new ImageData(n, n), px = out.data, th = ai * Math.PI / 6, ct = Math.cos(th), sn = Math.sin(th), Hs = STK_HT[s] * [0.6, 1, 1.5][hc], Hf = new Float32Array(n * n);
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { const X = (x + 0.5) * e - 1, Y = (y + 0.5) * e - 1; Hf[i] = Hs * STK_SH[s](X * ct + Y * sn, -X * sn + Y * ct, k); }
    for (let y = 1, j; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
      const i = y * n + x, gx = (Hf[i + 1] - Hf[i - 1]) / (2 * e), gy = (Hf[i + n] - Hf[i - n]) / (2 * e); if (!gx && !gy) continue;
      const l = Math.hypot(gx, gy, 1), nx = -gx / l, ny = -gy / l, nz = 1 / l;
      const dl = (nx * LV[0] + ny * LV[1] + nz * LV[2]) / LV[2] - 1, gl = ss(0.955, 0.988, nx * HV[0] + ny * HV[1] + nz * HV[2]);
      j = i * 4; px[j] = px[j + 1] = px[j + 2] = dl > 0 || gl > 0.2 ? 255 : 0; px[j + 3] = Math.round(sat(Math.abs(dl) * 0.9 + gl * 0.75) * 255);
    }
    u = bmpURL(out); STKB.set(key, u); return u;
  }
  function stickerBubbles(g, t, H, st) {
    const r = rng(hs('stb', t.i, Math.round(t.x), Math.round(t.y))), nb = [0, 0, 1, 1, 1, 2][(r() * 6) | 0]; if (!nb) return;
    const ck = st ? -1 : STK_CK[VAR('sticker', t)], cd = ck < 0 ? null : CORN[ck], got = [];
    for (let tries = 0; got.length < nb && tries < 14; tries++) {
      const p = r(), sh = p < 0.3 ? 0 : p < 0.5 ? 1 : p < 0.64 ? 2 : p < 0.76 ? 3 : p < 0.9 ? 4 : 5;
      const R = [0.9, 2.2, 2.8, 1.4, 1.8, 1.8][sh] + r() * [1.1, 1.8, 1.8, 1, 1.6, 1.2][sh];
      const a = r() * 6.2832, rr = 23 + r() * 14, x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if ((Math.abs(x) < 18 && y > 4) || sdR(x, y, AP + 1.2, 6) > -(R + 1.2) || (cd && x * cd[0] + y * cd[1] > 30) || got.some((b) => Math.hypot(x - b[0], y - b[1]) < b[2] + R + 3)) continue;   // clear of the count, the cut, a lifting flap, each other
      got.push([x, y, R]);
      const s = st ? LIFT.sc : 1, cx = t.x + (st ? LIFT.ox : 0) + x * s, cy = t.y + (st ? LIFT.oy : 0) + y * s, rs = R * s;
      const href = stickerBubble(sh, sh === 0 ? 0 : (r() * 6) | 0, sh === 1 || sh === 2 || sh >= 4 ? (r() * 3) | 0 : 0, (r() * 3) | 0);
      g.append(H.mk('image', { href, x: f2(cx - rs), y: f2(cy - rs), width: f2(2 * rs), height: f2(2 * rs), preserveAspectRatio: 'none' }));
    }
  }
  U.sticker = {
    V: 4, mul: false, other: () => linOf('#f7f8f5'),
    model(m, st, v) {
      const { K, w } = m, kk = K * (st ? LIFT.sc : 1), n = m.A.length, nW = vnoise(701 + v), nO = vnoise(719 + v), r = rng(733 + v * 17);
      const AC = AP + 1.2, RC = 6, BD = 3.7, HC = 150, tanE = LV[2] / Math.hypot(LV[0], LV[1]);
      // the lifting corner: past a straight peel line the vinyl bends up on an arc of radius CR (resting variants 2, 3)
      const ck = st ? -1 : STK_CK[v], cd = ck < 0 ? null : CORN[ck], PL = 35 + r() * 2, CR = 16 + r() * 3, tx = (r() - 0.5) * 0.03, ty = (r() - 0.5) * 0.03;
      const ED = new Float32Array(n);
      pix(m, (x, y, i, bx, by) => {
        let ux = bx, uy = by, hh = 0.14;
        if (cd) { const s = bx * cd[0] + by * cd[1] - PL; if (s > 0) { const q = Math.min(s, CR * 0.97), arc = CR * Math.asin(q / CR) - q; hh += CR - Math.sqrt(CR * CR - q * q); ux += cd[0] * arc; uy += cd[1] * arc; } }   // foreshortened: the tip pulls in
        const sd = sdR(ux, uy, AC, RC), d = -sd;
        m.A[i] = sat(0.5 - sd * kk); if (d < -1) return;
        const print = sat(0.5 - sdR(ux, uy, AC - BD, RC - BD) * kk);
        m.M[i] = st ? 1 - print : print;
        if (st) { const u = bx * 0.94 + by * 0.34; hh += 2.2 * (u / 46) ** 2 + 1.2 * ss(30, 50, by); }   // held up: bowed, the bottom corner sagging back
        hh += 0.12 * (nW(bx / 15, by / 15) - 0.5) + 0.025 * (nW(bx / 6 + 31, by / 6 + 7) - 0.5) + 0.0012 * (nO(bx * 1.2, by * 1.2) - 0.5);   // laid by hand, never quite flat; orange peel
        m.Hg[i] = hh; ED[i] = d;
      });
      const { NX, NY, NZ } = normals(m), Hg = m.Hg;
      pix(m, (x, y, i, bx, by) => {
        if (m.A[i] <= 0) return;
        let nx = NX[i] - tx * NZ[i], ny = NY[i] - ty * NZ[i], nz = NZ[i];   // each laid a hair off flat
        const d = ED[i];
        { const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
        if (d < 0.9) { const o = edgeN(bx, by), t = 1.4 * (1 - ss(0, 0.9, d)); nx += o[0] * t * nz; ny += o[1] * t * nz; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }   // the laminate rolled over the cut
        // the lifted flap shades the vinyl beside it: march towards the light over the height field
        let occ = 0;
        if (cd && bx * cd[0] + by * cd[1] > PL - 12) {
          const c = i % w, rw = (i / w) | 0, h0 = Hg[i];
          for (let t = 0.5; t < 10; t += 0.5) { const qx = Math.round(c + LH[0] * t * K), qy = Math.round(rw + LH[1] * t * K); if (qx < 0 || qy < 0 || qx >= w || qy >= m.h) break; occ = Math.max(occ, ss(0, 0.3 + 0.12 * t, Hg[qy * w + qx] - h0 - t * tanE)); }
        }
        const nl = Math.max(0, nx * LV[0] + ny * LV[1] + nz * LV[2]);
        // a camera above the tile: the reflection sweeps across it; the skylight's frame is crisp in a mirror
        const vx = -x / HC, vy = -y / HC, vl = Math.hypot(vx, vy, 1), Vx = vx / vl, Vy = vy / vl, Vz = 1 / vl;
        const vn = Vx * nx + Vy * ny + Vz * nz, rx = 2 * vn * nx - Vx, ry = 2 * vn * ny - Vy, rz = 2 * vn * nz - Vz;
        const sk = rx * SKY[0] + ry * SKY[1] + rz * SKY[2], F = fres(0.04, Math.max(0, vn));
        const e = env(rx, ry, rz) + (sk > 0.9 ? 1.7 * ss(0.9625, 0.9675, sk) - 1.2 * ss(0.955, 0.985, sk) : 0);
        m.D[i] = (0.36 + 0.97 * nl * (1 - 0.8 * occ)) * (1 - F);
        m.S[i] = F * e * 1.3;
      });
      if (st) { shadow(m, 7, true, 0.85, 4, 0.4); shadow(m, 3, true, 0.8, 1.6, 0.18); }
      else { if (cd) { shadow(m, 0.2, true, 0.85, 0.5, 0.4); shadow(m, 0.6, true, 0.85, 1.6, 0.3); } else shadow(m, 0.34, false, 0.85, 0.5, 0.4, 'sticker' + st); shadow(m, 0.1, false, 0.8, 0.3, 0.4, 'sticker' + st); }   // the flap's shadow: crisp at the peel line, softer out at the tip
    },
  };

  // ---- Rubber Stamp: a red-rubber die (a solid hexagon, a dotted keyline cut into it) inked on a felt pad and pressed
  // by hand onto a hexagonal tag of cream cotton card. The physics, in order: the card's relief (tooth, plus loose fibres
  // lying in its face); the hand's pressure, heavier to one side; the rubber reaches the tops of the relief and misses
  // its valleys (salt, heavier where the pressure is light), but its edge bulges and prints solid; the pad left the ink
  // blotchy on the rubber and it beaded into a fine reticulation; ink is pushed to the rim (a darker edge) and a hair
  // squeezed past it, wicking out along fibres. Struck by hand: a touch off-centre and off-square, the card dented a hair
  // under the die. Matte: the dye is in the fibres. Picked: a second, outline-only stamp of the same die.
  const STP = new Map();                              // per scale: the card's relief, shared by every variant (each reads its own window)
  function stampPaper(K) {
    let f = STP.get(K); if (f) return f;
    const MG = Math.round(14 * K), w = Math.round(BW * K) + 2 * MG, h = Math.round(BH * K) + 2 * MG, n = w * h;
    const nT = vnoise(861), nW = vnoise(862), nF = [vnoise(863), vnoise(864), vnoise(865)], FA = [0.35, 1.5, 2.6].map((a) => [Math.cos(a), Math.sin(a)]);
    const P = new Float32Array(n), Hp = new Float32Array(n), FB = new Float32Array(n);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const u = x / K, v = y / K, t = fbm(nT, u * 1.1, v * 1.1, 2) * 0.72 + 0.28 * nT(u * 2.7 + 50, v * 2.7);
      let fb = 0;                                     // fibres: long thin ridges lying three ways in the sheet
      for (let k = 0; k < 3; k++) { const c = FA[k], s = u * c[0] + v * c[1], q = -u * c[1] + v * c[0], r = 1 - Math.abs(2 * nF[k](s * 0.22, q * 1.7) - 1), r4 = r * r * r * r; if (r4 > fb) fb = r4; }
      FB[i] = fb; P[i] = 0.74 * t + 0.26 * fb;
      Hp[i] = 0.2 * t + 0.13 * fb + 0.28 * (nW(u / 21, v / 21) - 0.5);
    }
    f = { w, h, MG, P, Hp, FB }; STP.set(K, f); return f;
  }
  let STKO = null;                                   // the card as lit: the colour of a letter knocked out of the ink
  U.stamp = {
    V: 3, mul: true, other: () => linOf('#f6f0e2'),
    // a dark ink shows every thin patch and every speck of salt: for those, the thickness swings are evened out and the
    // salt half-filled, so the letter and count stay crisp on it. A pale ink's picked rim is inked heavier, to read as picked
    compose(m, fill, st) {
      const fl = linOf(fill), L = lumL(fl), k0 = st ? 1 + 0.8 * ss(0.58, 0.8, L) : 1, k = (0.4 + 0.6 * ss(0.01, 0.14, L)) * k0, sf = 0.5 * (1 - ss(0.02, 0.16, L)), o = { other: linOf('#f6f0e2'), mul: true };
      if (k > 0.995 && k0 < 1.005 && sf < 0.005) return compose(m, fl, o);
      const { T, M, DIE } = m, n = T.length, T2 = new Float32Array(n), M2 = new Float32Array(n);
      for (let i = 0; i < n; i++) { T2[i] = k0 + (T[i] - 1) * k; const fm = DIE[i] * sf; M2[i] = M[i] > fm ? M[i] : fm; }
      return compose(Object.assign({}, m, { T: T2, M: M2 }), fl, o);
    },
    model(m, st, v) {
      const PF = stampPaper(m.K), r = rng(831 + v * 7), ow = Math.round(r() * 2 * PF.MG), oh = Math.round(r() * 2 * PF.MG);
      const nE = vnoise(821 + v), nM = vnoise(811 + v), nB = vnoise(851 + v), wM = worley(841 + v * 17);
      const pa = r() * 6.28, pdx = Math.cos(pa), pdy = Math.sin(pa);                  // which way the hand leant
      const rot = (r() - 0.5) * 0.045, rc = Math.cos(rot), rs = Math.sin(rot), ox = (r() - 0.5) * 1.3, oy = (r() - 0.5) * 1.3;
      const IA = 37.2, KA = 33.2, KL = 2 * KA / Math.sqrt(3), KS = KL / 11, RW = 4.6;    // die, keyline, its dot pitch, the picked rim's width
      const tooth = new Float32Array(m.w * m.h), T = (m.T = new Float32Array(m.w * m.h)), DIE = (m.DIE = new Float32Array(m.w * m.h)), w = m.w;
      pix(m, (x, y, i, bx, by) => {
        const sd = sdR(bx, by, AP + 0.6, 2.2), d = -sd;
        m.A[i] = sat(0.5 - sd * m.K * (st ? LIFT.sc : 1)); if (d < -1) return;
        const q = (((i / w) | 0) + oh) * PF.w + (i % w) + ow, P = PF.P[q], fb = PF.FB[q];
        tooth[i] = P;
        let hg = 0.9 * ss(0, 0.6, d) + PF.Hp[q];
        // the die, where the hand put it
        const dx = bx - ox, dy = by - oy, ux = dx * rc + dy * rs, uy = -dx * rs + dy * rc;
        let di = -sdR(ux, uy, IA, 2.6);
        if (st) di = Math.min(di, RW - di);                                            // the outline stamp: a rim only
        hg -= 0.32 * ss(-0.5, 1.2, di);                                                 // dented a hair under the rubber
        m.Hg[i] = hg;
        if (di < -2.5) return;
        // pressure: leaning one way, uneven over the die, and the rubber's edge bulging under it
        const rim = Math.exp(-Math.max(0, di) / 0.8);
        const pr = 0.16 * (ux * pdx + uy * pdy) / 37 + 0.12 * (fbm(nB, ux / 11, uy / 11, 2) - 0.5) * 2 + 0.3 * rim;
        // the rubber meets the tops of the relief: the valleys stay paper (salt)
        const cont = ss(-0.07, 0.07, P - 0.3 + pr);
        // the printed edge: ragged where fibres caught it or a valley let it go
        const e = di + 0.7 * (P - 0.5) + 0.35 * (nE(ux * 0.45, uy * 0.45) - 0.5);
        let cov = sat(0.5 + e * m.K * 0.9);
        // ink load: blotched by the pad, beaded on the rubber, pushed out to the rim
        let den = (0.72 + 0.6 * fbm(nM, ux / 7, uy / 7, 3)) * (0.86 + 0.2 * ss(0.02, 0.4, wM(ux / 1.15, uy / 1.15))) + 0.8 * Math.exp(-Math.max(0, di) / 1.4) + 0.4 * rim * rim;
        if (!st) {                                                                     // the dotted keyline cut into the rubber
          const kd = -sdHex(ux, uy, KA), o = edgeN(ux, uy), al = -ux * o[1] + uy * o[0] + KL / 2, kq = Math.floor(al / KS), dot = Math.hypot(kd, al - (kq + 0.5) * KS);
          const hole = 0.5 + 0.22 * ph(kq, Math.round(Math.atan2(o[1], o[0]) * 2), 871 + v) + 0.3 * (P - 0.5);   // each hole cut by hand, a little different
          cov *= ss(hole - 0.14, hole + 0.14, dot);
          den += 0.45 * Math.exp(-(((dot - hole - 0.2) / 0.32) ** 2));               // ink held at the lip of each hole
        }
        DIE[i] = cov; cov *= cont;
        // squash: a hair of ink squeezed out past the edge, wicking along fibres
        const so = -di; let sq = so > -0.3 ? sat((0.6 * Math.exp(-(((so - 0.15) / 0.38) ** 2)) + 0.75 * fb * Math.exp(-Math.max(0, so) / 0.55)) * ss(-0.3, 0.2, so) * (0.55 + 0.9 * P)) : 0;
        if (v === 2 && !st && di < 0.5) { const g2 = -sdR(ux - 0.75, uy + 0.5, IA, 2.6); sq = Math.max(sq, 0.4 * Math.exp(-(((g2 - 0.3) / 0.4) ** 2)) * (0.4 + P)); }   // this one rocked: a faint second edge
        const ink = 1 - (1 - cov) * (1 - sq);
        m.M[i] = ink;
        T[i] = clamp(ink > 0.001 ? (den * cov + 1.3 * sq * (1 - cov)) / ink : 1, 0.3, 2.2);
      });
      paperLight(m, tooth, 0);
      if (st) { shadow(m, 6, false, 0.85, 3.6, 0.42, 'stamp' + st); shadow(m, 2.5, false, 0.8, 1.4, 0.2, 'stamp' + st); }
      else { shadow(m, 0.9, false, 0.85, 0.9, 0.45, 'stamp' + st); shadow(m, 0.25, false, 0.8, 0.5, 0.3, 'stamp' + st); }
    },
  };

  // ---- Folded Paper: a hexagon of kami (coloured on one face, a white core and back) creased corner to corner three
  // times, all three the same way, so it stands as a shallow six-facet pyramid: six mountain creases from the centre to
  // the corners, the outer edges turned under as a narrow hem. Every facet is a flat plane, so it takes one tone from
  // the window and the tone steps at each crease; the creases are bent, not cut, so a crest catches a hair of light and
  // its dye cracks a little to show the white core. Matte paper with the coated face's broad satin sheen; cloudy
  // formation and pale loose fibres in the sheet. Hand-folded: the centre a touch off, the corners not all at one height,
  // one springing up. Picked: turned over, the white side up, the pyramid now a dish, the coloured hem round the rim.
  const gemFibres = (r, n) => Array.from({ length: n }, () => { const a = r() * 6.283, l = 0.4 + r() * 0.8; return { x: (r() - 0.5) * 92, y: (r() - 0.5) * 100, c: Math.cos(a), s: Math.sin(a), l, w: 0.1 + r() * 0.1, k: r() < 0.65 ? 1 : -1, b: (r() - 0.5) * 0.12 }; });
  U.gem = {
    V: 3, mul: false, other: () => linOf('#f9f7f1'),
    model(m, st, v) {
      const { w, h, K } = m, n = w * h, nF = vnoise(901 + v), nG = vnoise(907 + v), nT = vnoise(913 + v), r = rng(911 + v * 5);
      const RC = AP / 0.8660254, sgn = st ? -1 : 1;
      // the folding: where the creases meet (not quite the middle), how high each crease end stands
      const ox = (r() - 0.5) * 2.4, oy = (r() - 0.5) * 2.4, H0 = 10.5 + r() * 1.2, lk = (r() * 6) | 0;
      const E = [];                                  // the six crease ends, at the corners
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (Math.PI / 3) * k, R = RC - 0.9;
        let z = 1.3 + r() * 0.7;
        if (k === lk) z += 1.4 + r() * 0.8;           // a corner springing up
        E.push({ x: Math.cos(a) * R - ox, y: Math.sin(a) * R - oy, z, bow: 9 + r() * 9 });
      }
      const Hmax = H0 + 1.2;
      const CR = new Float32Array(n), CS = new Float32Array(n), DD = new Float32Array(n), BX = new Float32Array(n), BY = new Float32Array(n);
      pix(m, (x, y, i, bx, by) => {
        const sd = sdR(bx, by, AP, 0.9), d = -sd;
        m.A[i] = sat(0.5 - sd * K * (st ? LIFT.sc : 1)); DD[i] = d; BX[i] = bx; BY[i] = by; if (d < -1) return;
        // which of the six facets: the two crease ends either side of this point, seen from where the creases meet
        const px = bx - ox, py = by - oy;
        let k = 5; for (let q = 0; q < 6; q++) { const a0 = E[q], a1 = E[(q + 1) % 6]; if (a0.x * py - a0.y * px >= 0 && px * a1.y - py * a1.x > 0) { k = q; break; } }
        const e1 = E[k], e2 = E[(k + 1) % 6], det = e1.x * e2.y - e1.y * e2.x, s = (px * e2.y - py * e2.x) / det, t = (e1.x * py - e1.y * px) / det;
        // a flat facet (barycentric over centre and the two ends), bowed a little between its creases
        let z = H0 + s * (e1.z - H0) + t * (e2.z - H0) + Math.max(0, s * t * (1 - s - t)) * (e1.bow + e2.bow) * 0.5 * 0.06;
        z += 0.3 * (fbm(nG, bx / 17 + 3, by / 17, 2) - 0.5);                                  // the sheet never lies quite flat
        if (st) z = Hmax - z;
        // the edge is a fold: it rolls under over the last unit; the hem's inner edge (under it, or on top once turned over)
        z += d < 1.5 ? 0.9 * Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, d) / 1.5) ** 2)) - 0.9 : 0;
        z += st ? 0.08 * (1 - ss(2.3, 2.7, d)) : -0.07 * ss(2.3, 2.7, d);
        m.Hg[i] = z;
        // the creases: how close this point is to each of the two lines bounding its facet
        const L1 = Math.hypot(e1.x, e1.y), L2 = Math.hypot(e2.x, e2.y), p1 = Math.abs(px * e1.y - py * e1.x) / L1, p2 = Math.abs(px * e2.y - py * e2.x) / L2;
        const al1 = (px * e1.x + py * e1.y) / L1, al2 = (px * e2.x + py * e2.y) / L2;
        const mt = p1 < p2 ? [p1, al1, k] : [p2, al2, k + 1];
        const rimFade = 1 - ss(-1.5, 0.5, -d);
        // mountains: the dye layer cracks along the crest, a broken line of white core (on the picked side, no dye)
        const brk = (0.3 + 0.7 * ss(0.3, 0.7, nT(mt[1] / 4.5, mt[2] * 7.3))) * (0.7 + 0.3 * nT(mt[1] / 0.8 + 40, mt[2]));
        CR[i] = Math.exp(-((mt[0] / 0.22) ** 2)) * brk * ss(1.5, 4, mt[1]) * rimFade;
        CS[i] = Math.exp(-((mt[0] / 0.5) ** 2)) * ss(1, 3, mt[1]) * rimFade;
        m.M[i] = st ? 1 - ss(2.1, 2.7, d) : 1;
      });
      // the creases were bent, not cut: round them over (about half a unit), then the paper's own tooth on top
      blur(m.Hg, w, h, 1, 2);
      const FB = new Float32Array(n);                 // loose fibres: > 0 pale undyed strands, < 0 darker ones
      for (const f of gemFibres(r, 380)) {
        const x0 = Math.floor((f.x - f.l - X0) * K), x1 = Math.ceil((f.x + f.l - X0) * K), y0 = Math.floor((f.y - f.l - Y0) * K), y1 = Math.ceil((f.y + f.l - Y0) * K);
        for (let py = Math.max(0, y0); py <= Math.min(h - 1, y1); py++) for (let px = Math.max(0, x0); px <= Math.min(w - 1, x1); px++) {
          const dx = X0 + (px + 0.5) / K - f.x, dy = Y0 + (py + 0.5) / K - f.y, al = dx * f.c + dy * f.s, pe = -dx * f.s + dy * f.c - f.b * al * al;
          const cov = sat((f.w - Math.abs(pe)) * K + 0.5) * (1 - ss(f.l - 0.6, f.l, Math.abs(al)));
          if (cov > 0) FB[py * w + px] += f.k * cov;
        }
      }
      m.T = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        if (m.A[i] <= 0) continue;
        const bx = BX[i], by = BY[i];
        m.Hg[i] += 0.035 * (nG(bx / 0.8, by / 0.8) - 0.5) + 0.02 * (nF(bx / 0.35 + 50, by / 0.35) - 0.5) + 0.01 * Math.max(0, FB[i]);
        m.T[i] = 1 + 0.16 * (fbm(nF, bx / 4.5, by / 4.5, 2) - 0.5) + 0.08 * Math.max(0, -FB[i]) - 0.14 * Math.min(1, Math.max(0, FB[i]));   // formation: the dye a little cloudy, and the odd strand took less of it
      }
      const { NX, NY, NZ } = normals(m), cav = cavity(m, 1.2);
      for (let i = 0; i < n; i++) {
        if (m.A[i] <= 0) continue;
        const nl = Math.max(0, NX[i] * LV[0] + NY[i] * LV[1] + NZ[i] * LV[2]), ao = sat(1 - cav[i] * 0.9);
        const nh = Math.max(0, NX[i] * HV[0] + NY[i] * HV[1] + NZ[i] * HV[2]);
        const fb = FB[i], pale = 0.02 * Math.max(0, Math.min(1, fb)), dark = 0.06 * Math.max(0, Math.min(1, -fb));
        const cr = CR[i];
        m.D[i] = (0.24 * (0.45 + 0.55 * NZ[i]) + 0.92 * nl) * ao * (1 - dark);
        m.S[i] = (0.055 * nh ** 7 + 0.02 * nh ** 40) * (0.8 + 0.4 * nl) + (st ? 0.012 : 0.028) * CS[i] * (0.3 + nl);   // a crease is burnished: a little glossier
        if (!st) m.M[i] = 1 - Math.min(0.8, 0.3 * cr + pale);
        else m.M[i] = m.M[i] * (1 - pale);
        if (st && DD[i] > 2.7) m.D[i] *= 1 - 0.06 * cr;   // the white side: the old crack, just a scuff
      }
      if (st) { shadow(m, 1.2, true, 0.5, 3.4, 0.4); shadow(m, 3, false, 0.8, 1.4, 0.18, 'gem' + st); }
      else { shadow(m, 0.4, true, 0.75, 1.1, 0.45); shadow(m, 0.2, false, 0.8, 0.5, 0.3, 'gem' + st); }
    },
  };

  // the used-up slot: the paper made no dent, but dust settled round it and not under it: a faintly cleaner hexagon a
  // little off its spot and turned, a soft line of dust that built up against its edge, now and then a fibre of lint.
  // Six of them, so neighbouring slots differ.
  GONEV.gem = 6;
  GONEF.gem = (lt, gv) => {
    const K = 2, w = Math.round(BW * K), h = Math.round(BH * K), out = new ImageData(w, h), px = out.data, r = rng(1401 + gv * 31), n1 = vnoise(1409 + gv), n2 = vnoise(1423 + gv);
    const put = (j, rgb, a) => { if (a <= 0.003) return; a = Math.min(1, a); const oa = px[j + 3] / 255, na = a + oa * (1 - a); for (let c = 0; c < 3; c++) px[j + c] = (rgb[c] * a + px[j + c] * oa * (1 - a)) / na; px[j + 3] = na * 255; };
    const ra = (r() - 0.5) * 0.14, ox = (r() - 0.5) * 3, oy = (r() - 0.5) * 3, ca = Math.cos(ra), sa = Math.sin(ra);
    const lint = Array.from({ length: r() * 3 | 0 }, () => { const a = r() * 6.28, q = 6 + r() * 30, an = r() * 6.28; return { x: Math.cos(a) * q, y: Math.sin(a) * q, c: Math.cos(an), s: Math.sin(an), l: 2.2 + r() * 3, k: (r() - 0.5) * 0.12 }; });
    const clean = lt ? [255, 255, 252] : [0, 0, 0], dust = lt ? [90, 88, 80] : [225, 225, 230];
    for (let py = 0, j = 0; py < h; py++) for (let qx = 0; qx < w; qx++, j += 4) {
      const x = X0 + (qx + 0.5) / K, y = Y0 + (py + 0.5) / K, fx = (x - ox) * ca + (y - oy) * sa, fy = -(x - ox) * sa + (y - oy) * ca, d = -sdR(fx, fy, AP, 0.9);
      if (d < -3) continue;
      const cl = sat(0.5 + d * 0.8) * (0.7 + 0.6 * n1(x / 11, y / 11));
      put(j, clean, cl * (lt ? 0.24 : 0.06));
      const rim = Math.exp(-(((d + 0.7) / 0.75) ** 2)) * ss(0.3, 0.6, fbm(n2, fx / 5, fy / 5, 2));
      put(j, dust, rim * (lt ? 0.15 : 0.08));
      for (const f of lint) {
        const dx = x - f.x, dy = y - f.y, al = dx * f.c + dy * f.s, pe = -dx * f.s + dy * f.c - f.k * al * al / 2;
        if (Math.abs(al) > f.l + 1) continue;
        const cv = sat((0.16 - Math.abs(pe)) * K + 0.5) * (1 - ss(f.l - 0.6, f.l, Math.abs(al)));
        if (cv > 0) put(j, lt ? [170, 165, 155] : [215, 212, 204], cv * 0.42);
      }
    }
    return bmpURL(out);
  };

  // ---- Woodgrain: a tile of flat-sawn ash, eased edges, dyed, satin lacquer. The log's pith runs nearly along the
  // board a little way under this face and not quite parallel to it, so the face cuts the growth rings (cones round the
  // pith, never quite round) into nested cathedral arches that flatten into stripes at the sides. Ash is ring-porous:
  // each ring opens with a band of big earlywood vessels, then dense latewood. Dye is a filter over pale cream wood
  // (Beer-Lambert), over a thin washcoat that evens the uptake: the open earlywood still takes a little more (its
  // pores as faint dashes along the fibres), the latewood a little less, so the tile reads as one colour first; fibre streaks and the odd medullary ray fleck run with the grain; the dye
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
        MH[i] = -0.03 * E - 0.06 * po + 0.02 * fib; m.Hg[i] = hh + MH[i];   // a washcoat under the dye half-fills the pores
        // pale cream ash, latewood a little browner; pores, rays, end grain
        const lw = 0.2 + 0.6 * L * (1 - E), wr = (0.83 - 0.12 * lw) * (1 + 0.07 * fib), wg = (0.70 - 0.16 * lw) * (1 + 0.08 * fib), wb = (0.49 - 0.17 * lw) * (1 + 0.1 * fib);
        // under dye the wood's cream mostly washes out (the dye is the colour); bare, it is pale cream ash
        const dm = st ? 1 - ss(ro * 0.75, ro * 1.05, d) : 1, dk = (1 - (0.12 + 0.1 * dm) * po) * (1 - 0.13 * (1 - dm) * E) * (1 - 0.3 * eg), lt = 0.12 * ry, sr = 1.12 + 0.15 * dm, sg = 1.23 + 0.22 * dm, sb = 1.45 + 0.45 * dm;
        W3[i * 3] = (wr * dk + (0.87 - wr * dk) * lt) * sr; W3[i * 3 + 1] = (wg * dk * (1 - 0.1 * po) + (0.77 - wg * dk) * lt) * sg; W3[i * 3 + 2] = (wb * dk * (1 - 0.25 * po) + (0.6 - wb * dk) * lt) * sb;
        DY[i] = Math.max(0, 0.88 + 0.34 * E - 0.05 * L + 0.28 * po - 0.12 * ry + 0.12 * bl + 0.1 * fib + 1.3 * eg) * dm * (st ? 1.35 : 1);
        PO[i] = po; EG[i] = eg; LW[i] = L * (1 - E);
      });
      }
      const { NX, NY, NZ } = normals(m);
      for (let i = 0; i < n; i++) {
        if (m.A[i] <= 0) continue;
        const px = i % m.w, py = (i / m.w) | 0, bx = X0 + (px + 0.5) / K, by = Y0 + (py + 0.5) / K, nx = NX[i], ny = NY[i], nz = NZ[i];
        const nl = nx * LV[0] + ny * LV[1] + nz * LV[2], wrap = Math.max(0, (nl + 0.12) / 1.12);
        m.D[i] = (0.32 + 0.95 * wrap) * (1 - 0.08 * PO[i]);
        const vx = -bx / CAMH, vy = -by / CAMH, vl = Math.sqrt(vx * vx + vy * vy + 1), Vx = vx / vl, Vy = vy / vl, Vz = 1 / vl;
        const vn = Vx * nx + Vy * ny + Vz * nz, rx = 2 * vn * nx - Vx, ry = 2 * vn * ny - Vy, rz = 2 * vn * nz - Vz;
        const F = fres(0.04, Math.max(0, vn)), dull = (1 - 0.5 * PO[i]) * (1 - 0.6 * EG[i]) * (0.9 + 0.15 * LW[i]);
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

  // the used-up slot: the seat the tile sat in. A light tile on a hard tray presses nothing in and the lacquer marks
  // nothing; the floor it covered is clean. What shows is the dust it kept off and the fibre its edges shed, swept
  // outwards by every nudge into a faint grainy line at the foot of the wall: thicker packed into a corner or two,
  // nearly absent along some sides; now and then a single fibre lying near a wall. Different in every slot.
  GONEV.wood = 5;
  GONEF.wood = (lt, gv) => {
    const K = 2, w = Math.round(BW * K), h = Math.round(BH * K), out = new ImageData(w, h), px = out.data, r = rng(1401 + gv * 31), nA = vnoise(1409 + gv), nB = vnoise(1423 + gv * 7);
    const put = (j, rgb, a) => { if (a <= 0.003) return; a = Math.min(1, a); const oa = px[j + 3] / 255, na = a + oa * (1 - a); for (let c = 0; c < 3; c++) px[j + c] = (rgb[c] * a + px[j + c] * oa * (1 - a)) / na; px[j + 3] = na * 255; };
    const sw = Array.from({ length: 6 }, () => (r() < 0.35 ? 0.08 * r() : 0.3 + 0.7 * r()));    // how much dust each side gathered
    const cw = Array.from({ length: 6 }, () => (r() < 0.55 ? 0 : 0.6 + 0.8 * r()));            // corners it packed into (between side k and k+1)
    const fib = Array.from({ length: [0, 1, 2, 0, 1][gv % 5] }, () => {                          // a fibre off the eased edge, near a wall, along it
      const s = (r() * 6) | 0, n = SIDE[s], rd = AP - 1.8 - r() * 2.6, tg = (r() - 0.5) * 34, a = Math.atan2(n[0], -n[1]) + (r() - 0.5) * 0.6;
      return { x: n[0] * rd - n[1] * tg, y: n[1] * rd + n[0] * tg, c: Math.cos(a), s: Math.sin(a), l: 0.7 + r() * 1.3, b: (r() - 0.5) * 0.5 };
    });
    const dc = lt ? [112, 98, 78] : [206, 196, 176], fc = lt ? [176, 148, 104] : [218, 196, 156], deep = 0.85, S3 = Math.PI / 3;
    for (let py = 0, j = 0; py < h; py++) for (let qx = 0; qx < w; qx++, j += 4) {
      const x = X0 + (qx + 0.5) / K, y = Y0 + (py + 0.5) / K, d = -sdR(x, y, AP, 4);
      if (d < -2.5) continue;
      // the seat, shaded as for every finish
      const o = edgeN(x, y), k = o[0] * LH[0] + o[1] * LH[1], inside = sat(0.5 + d * K), wall = Math.exp(-(((d - 0.8) / 1.0) ** 2));
      if (k > 0) put(j, [0, 0, 0], 0.6 * k * wall * deep * (lt ? 0.5 : 0.8));
      else put(j, [255, 255, 255], -0.55 * k * wall * deep * (lt ? 0.6 : 0.2));
      put(j, [0, 0, 0], inside * (lt ? 0.045 : 0.07) * deep);
      if (d < 0.2 || d > 7) continue;
      // the dust line at the foot of the wall
      const an = Math.atan2(y, x), aa = (an / S3 + 6) % 6, i0 = Math.floor(aa), f = aa - i0, i1 = (i0 + 1) % 6;
      const side = sw[i0] + (sw[i1] - sw[i0]) * ss(0.3, 0.7, f), corner = cw[i0] * Math.exp(-(((f - 0.5) / 0.09) ** 2));
      const foot = ss(0.2, 0.9, d), line = foot * Math.exp(-Math.max(0, d - 1.2) / 1.3), pack = foot * Math.exp(-Math.max(0, d - 1.1) / 2.2);
      const brk = ss(0.3, 0.65, nA(an * 9 + 3, 1.7)), grain = 0.3 + 0.7 * ss(0.4, 0.75, nB(x * 1.7, y * 1.7));
      put(j, dc, (side * line * brk + corner * pack * (0.5 + 0.5 * brk)) * grain * (lt ? 0.48 : 0.5));
      for (const b of fib) {
        const dx = x - b.x, dy = y - b.y, al = dx * b.c + dy * b.s; if (Math.abs(al) > b.l + 1) continue;
        const pe = -dx * b.s + dy * b.c - b.b * al * al / b.l, cov = sat((0.32 - Math.abs(pe)) * K + 0.5) * (1 - ss(b.l - 0.4, b.l + 0.3, Math.abs(al)));
        if (cov > 0) put(j, fc, cov * 0.85);
      }
    }
    return bmpURL(out);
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
    if (id === 'sticker') stickerBubbles(g, t, H, st);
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
    if (id === 'stamp') { const lw = String(t.tc).toLowerCase(); return lw === '#fff' || lw === '#ffffff' ? (STKO || (STKO = hexOf(linOf('#f6f0e2').map((c) => c * 0.97)))) : null; }   // knocked out of the ink: the card shows, as lit
    return null;
  }

  // ---------- the used-up slot: what the tile leaves behind, baked once (colour-free), for dark and light trays ----------
  const lightTray = () => { const tr = document.querySelector('.tray'); return !!(tr && tr.classList.contains('lighttray')); };
  function goneImage(id, lt, gv = 0) {
    const key = id + lt + gv; let u = GONE.get(key); if (u) return u;
    if (GONEF[id]) { u = GONEF[id](lt, gv); GONE.set(key, u); return u; }
    const K = 2, w = Math.round(BW * K), h = Math.round(BH * K), out = new ImageData(w, h), px = out.data, n1 = vnoise(1301), n2 = vnoise(1307), r = rng(1311);
    const put = (j, rgb, a) => { if (a <= 0.003) return; a = Math.min(1, a); const oa = px[j + 3] / 255, na = a + oa * (1 - a); for (let c = 0; c < 3; c++) px[j + c] = (rgb[c] * a + px[j + c] * oa * (1 - a)) / na; px[j + 3] = na * 255; };
    // how deep a dent the tile left in the tray (heavy tiles press in; paper barely)
    const drops = id === 'bubble' ? Array.from({ length: 9 }, (_, q) => { const a = r() * 6.28, rr = q < 6 ? 28 + r() * 14 : 6 + r() * 20; return { x: Math.cos(a) * rr, y: Math.sin(a) * rr, r: 0.5 + r() * (q < 6 ? 0.9 : 0.6) }; }) : [];
    const deep = { pillow: 0.7, bevel: 1, glazed: 0.6, wire: 0.35, sticker: 0.25, stamp: 0.35, gem: 0.35, wood: 0.85 }[id];
    // a few loose bits: lint threads (pillow), sawdust (wood)
    const bits = Array.from({ length: id === 'pillow' ? 3 : 6 }, () => { const a = r() * 6.28, q = 8 + r() * 28; return { x: Math.cos(a) * q, y: Math.sin(a) * q, a: r() * 6.28, l: id === 'pillow' ? 2.5 + r() * 2.5 : 0.6 + r() * 1, c: id === 'pillow' ? (r() - 0.5) * 0.6 : 0 }; });
    // sticker: which way this one was peeled (from a corner across), its patches, its lint
    const SP = id === 'sticker' ? CORN[[4, 0, 5][gv]].map((c) => -c) : null, nS = vnoise(1331 + gv), nP = vnoise(1339 + gv * 5), rf = rng(1347 + gv * 13);
    const fib = id === 'sticker' ? Array.from({ length: 2 + gv % 2 }, () => { const a = rf() * 6.28, q = 10 + rf() * 22, an = rf() * 6.28; return { x: Math.cos(a) * q, y: Math.sin(a) * q, c: Math.cos(an), s: Math.sin(an), l: 1.6 + rf() * 2.4, k: (rf() - 0.5) * 0.25 }; }) : [];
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
      if (id === 'sticker') {   // peeled off: the adhesive split, and part stayed: a sticky grey ghost in the sticker's shape,
        // its outer edge the crisp cut line, patchy where the glue let go, its fringes drawn out in strings along the way it
        // was peeled, faint stick-slip bands across that, the strings catching the light; dust banked against the old edge,
        // the footprint fresher than the aged tray round it, a few lint fibres caught in the tack
        const ds = -sdR(x, y, AP + 1.2, 6); if (ds < -2) continue;
        const gin = sat(0.5 + ds * K), al = x * SP[0] + y * SP[1], ac = x * -SP[1] + y * SP[0];
        put(j, lt ? [74, 66, 52] : [190, 192, 196], Math.exp(-(((ds + 0.55) / 0.5) ** 2)) * (0.45 + 0.55 * n2(x / 3 + 40, y / 3)) * (lt ? 0.2 : 0.13));   // dust along the edge
        if (gin <= 0) continue;
        put(j, lt ? [255, 255, 252] : [10, 12, 18], gin * (lt ? 0.16 : 0.045));   // the protected footprint
        const str = nS(al / 7, ac / 1.3), cf = ss(0.36, 0.5, fbm(nP, x / 17 + gv * 7, y / 17, 2) + 0.12 * Math.exp(-ds / 4) + 0.1 * (str - 0.5)), cov = cf * gin, fr = 4 * cf * (1 - cf);   // fr: the torn fringe
        if (cov > 0) {
          const band = 0.88 + 0.12 * Math.sin(al * 1.1 + 3 * nP(al / 8, ac / 8)), lum = ss(0.58, 0.72, nS(al / 10 + 9, ac / 0.7)) * fr * ss(-25, 25, -(x * LH[0] + y * LH[1]));
          put(j, lt ? [128, 118, 98] : [158, 161, 166], cov * band * (1 - 0.3 * fr * str) * (lt ? 0.12 : 0.11));
          put(j, [255, 255, 255], gin * lum * (lt ? 0.45 : 0.22));
        }
        for (const f of fib) { const dx = x - f.x, dy = y - f.y, a2 = dx * f.c + dy * f.s, pe = -dx * f.s + dy * f.c - f.k * a2 * a2; if (Math.abs(a2) < f.l && Math.abs(pe) < 0.7) put(j, lt ? [92, 88, 84] : [205, 203, 198], sat((0.32 - Math.abs(pe)) * K + 0.5) * (1 - ss(f.l - 0.8, f.l, Math.abs(a2))) * 0.75); }
        continue;
      }
      if (k > 0) put(j, [0, 0, 0], 0.6 * k * wall * deep * (lt ? 0.5 : 0.8));
      else put(j, [255, 255, 255], -0.55 * k * wall * deep * (lt ? 0.6 : 0.2));
      put(j, [0, 0, 0], inside * (lt ? 0.045 : 0.07) * deep);
      if (id === 'stamp') { const dm = -sdR(x, y, 37.2, 2.6), ring = Math.exp(-((dm / 0.6) ** 2)) * ss(0.4, 0.7, n1(x / 2, y / 2)); put(j, lt ? [70, 70, 80] : [205, 205, 215], ring * 0.18); }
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
      gone(g, t, H) { g.append(H.mk('image', { href: goneImage(id, lightTray(), GONEV[id] > 1 ? hs('stg', t.i, Math.round(t.x), Math.round(t.y)) % GONEV[id] : 0), x: f2(t.x + X0), y: f2(t.y + Y0), width: BW, height: BH, preserveAspectRatio: 'none' })); },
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
