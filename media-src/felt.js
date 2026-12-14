// Felt Board: hand-cut craft felt pressed onto a slate flannel board, like a children's librarian's storytime set.
// Port of mockups/media/felt.html. Every physical piece is cut once on a canvas and memoised:
//   build(): the shared fibre fields, four scissor-cut hex shapes (mask, stitch, bevels, halo, shadow: all colour-free),
//            the flannel tray texture, the wall felt; then the current palette's hexes are baked.
//   per fill colour (lazy): one hex piece per scissor variant, composed from the colour-free layers in a few draws.
//   per letter / count (lazy, once the font is in): black felt letters, cream felt count dots.
defMedium((() => {
  const ID = 'felt', P = 'm-felt-';
  const U = 4;                       // texture px per board unit (letters, dots, walls)
  const HU = 3;                    // texture px per board unit for the hex pieces (the board shows <= ~3 px/unit)
  const FONT = '700 40px Fredoka';
  const RAMP = ['#c2463a', '#e08a5a', '#e6b84a', '#a9b86a', '#4f9a8a', '#8fb8d0', '#3d5a8a', '#c98aa8', '#8a8580'];
  const BOARDCOL = '#5a6371', FLOSS = '#efe4cc', INK = '#2a262c', CREAM = '#f1e9d6';
  const PB = 56, PR = 45.2, LB = 30, DB = 14;
  let K = null, VARS = null, LDISP = null, TRAY = null, WALLURL = null, OFFCUTS = null, PARTY = null, fontAsked = false;
  const HEX = new Map(), LET = new Map(), DOT = new Map(), COL = new Map();

  // ---------- small helpers ----------
  const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const rngOf = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  const hashOf = (...a) => { let h = 2166136261; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h >>> 0; };
  function rgb(c) {                  // any CSS colour -> [r,g,b]
    if (COL.has(c)) return COL.get(c);
    let s = String(c).trim(), out = null;
    if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + s.slice(1).split('').map((q) => q + q).join('');
    if (/^#[0-9a-f]{6}/i.test(s)) out = [1, 3, 5].map((i) => parseInt(s.substr(i, 2), 16));
    else { const x = cnv(1, 1).getContext('2d'); x.fillStyle = '#000'; x.fillStyle = s; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; out = [d[0], d[1], d[2]]; }
    COL.set(c, out); return out;
  }
  const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(',')},${a})`;
  const mix = (c, d, t) => c.map((v, i) => v + (d[i] - v) * t);
  const relLum = (c) => rgb(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
  const blobURL = (c, type = 'image/png', q) => { const b = atob(c.toDataURL(type, q).split(',')[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return URL.createObjectURL(new Blob([u], { type })); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
  const hexXY = (cx, cy, s) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + s * Math.cos(a), cy + s * Math.sin(a)]; });
  const fontReady = () => {         // a loaded bold Fredoka face (fonts.check() alone says yes before the stylesheet has even declared it)
    try { for (const f of document.fonts) if (/fredoka/i.test(f.family) && f.status === 'loaded' && Math.max(...String(f.weight).split(/\s+/).map((w) => (w === 'bold' ? 700 : +w || 400))) >= 650) return true;
      if (!fontAsked) { fontAsked = true; document.fonts.load(FONT).catch(() => {}); } } catch (e) {}
    return false;
  };

  // value noise; with a period it tiles
  function noise2(seed, px = 0, py = 0) {
    const Hs = (i, j) => { if (px) { i = ((i % px) + px) % px; j = ((j % py) + py) % py; } let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 982451653)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    return (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = Hs(i, j), b = Hs(i + 1, j), c = Hs(i, j + 1), d = Hs(i + 1, j + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
  }
  // curly wool fibres: a short crimped bezier each, batched into alpha x width buckets; `wrap` tiles them
  function fibres(x, w, h, u, r, n, colour, len = [1.2, 4.5], wid = [0.13, 0.3], alpha = [0.25, 0.8], wrap = false) {
    const NA = 4, NW = 3, B = Array.from({ length: NA * NW }, () => new Path2D()), m = len[1] * u * 1.4;
    for (let k = 0; k < n; k++) {
      const px = r() * w, py = r() * h, a = r() * 6.283, l = (len[0] + r() * r() * (len[1] - len[0])) * u, c1 = (r() - 0.5) * l * 1.3, c2 = (r() - 0.5) * l * 1.3, ca = Math.cos(a), sa = Math.sin(a), p = B[(r() * NA | 0) * NW + (r() * NW | 0)];
      const xs = [0], ys = [0]; if (wrap) { if (px < m) xs.push(w); if (px > w - m) xs.push(-w); if (py < m) ys.push(h); if (py > h - m) ys.push(-h); }
      for (const ox of xs) for (const oy of ys) { const qx = px + ox, qy = py + oy; p.moveTo(qx, qy); p.bezierCurveTo(qx + ca * l * 0.33 - sa * c1, qy + sa * l * 0.33 + ca * c1, qx + ca * l * 0.66 - sa * c2, qy + sa * l * 0.66 + ca * c2, qx + ca * l, qy + sa * l); }
    }
    x.lineCap = 'round';
    B.forEach((p, i) => { const ia = Math.floor(i / NW), iw = i % NW; x.strokeStyle = colour(r); x.globalAlpha = alpha[0] + (ia + 0.5) / NA * (alpha[1] - alpha[0]); x.lineWidth = (wid[0] + (iw + 0.5) / NW * (wid[1] - wid[0])) * u; x.stroke(p); });
    x.globalAlpha = 1;
  }
  // low-frequency density clouds (felt is never even), white and black, as an alpha canvas that tiles
  function mottle(w, h, cell, seed, amp = 1) {
    const sw = Math.max(5, Math.round(w / cell)), sh = Math.max(5, Math.round(h / cell)), cw = w / sw, ch = h / sh;
    const p1x = Math.max(1, Math.round(sw / 5)), p1y = Math.max(1, Math.round(sh / 5)), p2x = Math.max(1, Math.round(sw / 1.6)), p2y = Math.max(1, Math.round(sh / 1.6));
    const n1 = noise2(seed, p1x, p1y), n2 = noise2(seed + 7, p2x, p2y), s = cnv(sw + 2, sh + 2), x = s.getContext('2d'), im = x.createImageData(sw + 2, sh + 2);
    for (let j = 0; j < sh + 2; j++) for (let i = 0; i < sw + 2; i++) {
      const ii = ((i - 1) % sw + sw) % sw, jj = ((j - 1) % sh + sh) % sh, v = n1(ii * p1x / sw, jj * p1y / sh) * 0.65 + n2(ii * p2x / sw, jj * p2y / sh) * 0.35 - 0.5, o = (j * (sw + 2) + i) * 4, c = v > 0 ? 255 : 0;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = c; im.data[o + 3] = Math.min(255, Math.abs(v) * 255 * 1.6 * amp);
    }
    x.putImageData(im, 0, 0); const out = cnv(w, h), y = out.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(s, -cw, -ch, (sw + 2) * cw, (sh + 2) * ch); return out;
  }
  function fibreKit() {              // built once: the shared fibre fields every piece of felt is made from (all tile seamlessly)
    if (K) return K;
    const S = 640, r = rngOf(4242), L = cnv(S, S), D = cnv(S, S), lx = L.getContext('2d'), dx = D.getContext('2d');
    fibres(dx, S, S, U, r, 26000, () => '#000', [1, 4.2], [0.12, 0.28], [0.12, 0.5], true);
    fibres(lx, S, S, U, r, 22000, () => '#fff', [1, 4.6], [0.1, 0.24], [0.15, 0.7], true);
    dx.filter = `blur(${0.5 * U}px)`; fibres(dx, S, S, U, r, 6000, () => '#000', [2, 6], [0.3, 0.6], [0.1, 0.35], true); dx.filter = 'none';
    return (K = { L, D, M: mottle(S, S, 7 * U, 77), S });
  }
  function patDraw(x, img, ox, oy, alpha, scale = 1, rot = 0) {
    const p = x.createPattern(img, 'repeat'); p.setTransform(new DOMMatrix().translate(ox, oy).rotate(rot).scale(scale));
    x.globalAlpha = alpha; x.fillStyle = p; x.fillRect(0, 0, x.canvas.width, x.canvas.height); x.globalAlpha = 1;
  }
  const tint = (mask, col) => { const c = cnv(mask.width, mask.height), x = c.getContext('2d'); x.drawImage(mask, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c; };
  function edgeOf(mask, r, keep) {   // edge pixels of a mask with outward normals, for stray fibres
    const w = mask.width, h = mask.height, d = mask.getContext('2d').getImageData(0, 0, w, h).data, A = (i, j) => d[(j * w + i) * 4 + 3], E = [];
    for (let j = 3; j < h - 3; j++) for (let i = 3; i < w - 3; i++) { const a = A(i, j); if (a < 110 || a > 250) continue; const gx = A(i + 2, j) - A(i - 2, j), gy = A(i, j + 2) - A(i, j - 2), g = Math.hypot(gx, gy); if (g < 60 || r() > keep) continue; E.push([i, j, -gx / g, -gy / g]); }
    return E;
  }
  function hairPaths(E, r, u) {      // stray hairs breaking the cut line, in 8 tone/length buckets
    const SB = Array.from({ length: 8 }, () => new Path2D());
    for (const [i, j, nx, ny] of E) {
      const long = r() < 0.07, a = Math.atan2(ny, nx) + (r() - 0.5) * (long ? 2.2 : 2.8), l = (long ? 2.5 + r() * 5 : 0.4 + r() * r() * 2.4) * u, b = (r() - 0.5) * l * 0.9, sx = i - Math.cos(a) * 0.7 * u, sy = j - Math.sin(a) * 0.7 * u, p = SB[(long ? 4 : 0) + (r() * 4 | 0)];
      p.moveTo(sx, sy); p.quadraticCurveTo(sx + Math.cos(a) * l / 2 - Math.sin(a) * b, sy + Math.sin(a) * l / 2 + Math.cos(a) * b, sx + Math.cos(a) * l, sy + Math.sin(a) * l);
    }
    return SB;
  }
  function strokeHairs(f, SB, c0, u) { f.lineCap = 'round'; SB.forEach((p, k) => { const tone = 0.84 + (k % 4) * 0.12, long = k >= 4; f.strokeStyle = css(c0.map((v) => v * tone + (tone > 1.1 ? 25 : 0)), long ? 0.75 : 0.65); f.lineWidth = (long ? 0.11 : 0.18) * u; f.stroke(p); }); }
  function bevelLayer(mask, dx, dy, colr, blur, u) { const w = mask.width, h = mask.height, B = cnv(w, h), b = B.getContext('2d'); b.fillStyle = colr; b.fillRect(0, 0, w, h); b.globalCompositeOperation = 'destination-out'; b.filter = `blur(${blur * u}px)`; b.drawImage(mask, dx * u, dy * u); return B; }
  function blurred(mask, blur, u, a = 1) { const c = cnv(mask.width, mask.height), x = c.getContext('2d'); x.filter = `blur(${blur * u}px)`; x.globalAlpha = a; x.drawImage(mask, 0, 0); return c; }
  function pills(f, w, h, c0, r, n, u) {   // little balls of matted fibre
    for (let k = 0; k < n; k++) { const px = r() * w, py = r() * h, pr = (0.5 + r() * 0.9) * u;
      f.fillStyle = css(mix(c0, [0, 0, 0], 0.5), 0.35); f.beginPath(); f.arc(px + 0.3 * u, py + 0.5 * u, pr, 0, 7); f.fill();
      f.fillStyle = css(mix(c0, [255, 255, 255], 0.2), 0.9); f.beginPath(); f.arc(px, py, pr, 0, 7); f.fill();
      f.save(); f.translate(px - pr * 1.6, py - pr * 1.6); fibres(f, pr * 3.2, pr * 3.2, u * 0.6, r, 9, () => css(mix(c0, [255, 255, 255], 0.35)), [0.6, 1.6], [0.12, 0.22], [0.4, 0.9]); f.restore(); }
  }
  // cut a piece of felt in the shape of `mask` (letters, count dots, offcuts, confetti)
  function feltCut(mask, col, seed, o = {}) {
    const u = o.u || U, sc = u / U, Kt = fibreKit(), w = mask.width, h = mask.height, r = rngOf(seed), c0 = rgb(col), lum = (0.3 * c0[0] + 0.59 * c0[1] + 0.11 * c0[2]) / 255;
    const F = cnv(w, h), f = F.getContext('2d');
    f.drawImage(mask, 0, 0); f.globalCompositeOperation = 'source-in'; f.fillStyle = css(c0); f.fillRect(0, 0, w, h);
    f.globalCompositeOperation = 'source-atop';
    const ox = r() * Kt.S, oy = r() * Kt.S;
    patDraw(f, Kt.M, ox, oy, 0.2 + (o.mottle || 0), sc); patDraw(f, Kt.M, ox + 300, oy + 170, 0.14, 0.4 * sc, 37);
    patDraw(f, Kt.D, ox + 91, oy + 37, (0.42 + 0.25 * lum) * (o.dark ?? 1), sc);
    patDraw(f, Kt.L, ox + 13, oy + 211, 0.08 + (1 - lum) * 0.2 + (o.light || 0), sc);
    pills(f, w, h, c0, r, Math.round((w * h) / (u * u) / 900 * (o.pills ?? 1)), u);
    f.globalAlpha = 0.5; f.drawImage(bevelLayer(mask, -0.7, -1.1, '#1a1014', 0.9, u), 0, 0);
    f.globalAlpha = 0.22 + (1 - lum) * 0.1; f.drawImage(bevelLayer(mask, 0.6, 0.9, '#fffaf0', 0.8, u), 0, 0); f.globalAlpha = 1;
    f.globalCompositeOperation = 'source-over';
    const halo = tint(mask, css(c0)); f.globalCompositeOperation = 'destination-over'; f.filter = `blur(${0.45 * u}px)`; f.globalAlpha = 0.6; f.drawImage(halo, 0, 0); f.filter = 'none'; f.globalAlpha = 1; f.globalCompositeOperation = 'source-over';
    strokeHairs(f, hairPaths(edgeOf(mask, r, (o.fuzz ?? 1) * 0.5 / u), r, u), c0, u);
    if (o.decorate) o.decorate(f, r);
    const out = cnv(w, h), x = out.getContext('2d'), Kb = tint(mask, '#120a10');
    for (const [blur, sx, sy, a, grow] of o.shadows || [[0.9, 0.3, 1.0, 0.72], [4.2, 1.4, 3.6, 0.45]]) {
      x.save(); if (o.lift && grow) { const [ax, ay, k] = o.lift; x.translate(ax, ay); x.scale(1 + k * grow, 1 + k * grow); x.translate(-ax, -ay); }
      x.filter = `blur(${blur * u}px)`; x.globalAlpha = a; x.drawImage(Kb, sx * u, sy * u); x.restore(); }
    x.filter = 'none'; x.globalAlpha = 1;
    const wall = o.wall ?? 1.7; if (wall) { const W = cnv(w, h), wx = W.getContext('2d'); wx.drawImage(F, 0, 0); wx.globalCompositeOperation = 'source-atop'; wx.fillStyle = css(mix(c0, [10, 5, 10], 0.45), 0.85); wx.fillRect(0, 0, w, h);
      for (let s = wall; s > 0; s -= 0.35) x.drawImage(W, 0.15 * u * s, s * u); }
    x.drawImage(F, 0, 0);
    return out;
  }
  // perle cotton: two plies twisting, sunk into the felt where it goes through
  function thread(x, path, col, wpx, holes, u) {
    const c = rgb(col);
    if (holes) { x.fillStyle = 'rgba(20,10,14,.45)'; x.filter = `blur(${0.25 * u}px)`; for (const [hx, hy] of holes) { x.beginPath(); x.arc(hx, hy, 0.55 * u, 0, 7); x.fill(); } x.filter = 'none'; }
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.save(); x.filter = `blur(${0.35 * u}px)`; x.strokeStyle = 'rgba(18,8,14,.5)'; x.lineWidth = wpx * 1.35; x.translate(0.25 * u, 0.55 * u); x.stroke(path); x.restore();
    x.strokeStyle = css(mix(c, [60, 45, 40], 0.3)); x.lineWidth = wpx; x.stroke(path);
    x.strokeStyle = css(c); x.lineWidth = wpx * 0.78; x.stroke(path);
    x.setLineDash([0.55 * u, 0.75 * u]); x.strokeStyle = css(mix(c, [255, 255, 255], 0.5), 0.9); x.lineWidth = wpx * 0.36; x.save(); x.translate(-0.12 * u, -0.18 * u); x.stroke(path); x.restore();
    x.lineDashOffset = 0.65 * u; x.strokeStyle = css(mix(c, [60, 40, 30], 0.35), 0.55); x.lineWidth = wpx * 0.5; x.stroke(path); x.setLineDash([]); x.lineDashOffset = 0;
  }

  // ---------- the hex pieces ----------
  function hexContour(seed) {        // wobbly scissor line, softened corners, the odd nick where the scissors restarted
    const r = rngOf(seed), n = noise2(seed % 9973), C = [];
    for (let k = 0; k < 6; k++) { const a = (60 * k - 30 + (r() - 0.5) * 2.4) * Math.PI / 180, rad = PR + (r() - 0.5) * 1.6; C.push([Math.cos(a) * rad, Math.sin(a) * rad]); }
    const Pt = [], nick = Math.floor(r() * 6), nickT = 0.3 + r() * 0.4;
    for (let k = 0; k < 6; k++) {
      const A = C[k], B = C[(k + 1) % 6], L = Math.hypot(B[0] - A[0], B[1] - A[1]), tx = (B[0] - A[0]) / L, ty = (B[1] - A[1]) / L, nx = ty, ny = -tx, rc = 2 + r() * 2.6, bow = (r() - 0.4) * 1.4;
      const kn = [0, 0.3 + (r() - 0.5) * 0.12, 0.66 + (r() - 0.5) * 0.12, 1], ko = [0, (r() - 0.5) * 1.6, (r() - 0.5) * 1.6, 0], snip = (t) => { let i = 1; while (kn[i] < t) i++; const u2 = (t - kn[i - 1]) / (kn[i] - kn[i - 1]); return ko[i - 1] + (ko[i] - ko[i - 1]) * u2; };
      for (let s = rc; s <= L - rc; s += 1) { const t = s / L; let off = (n(k * 11 + s / 5, 2.5) - 0.5) * 0.7 + snip(t) + bow * Math.sin(Math.PI * t); if (k === nick && t > nickT) off -= 0.6;
        Pt.push([A[0] + tx * s + nx * off, A[1] + ty * s + ny * off]); }
      const B2 = C[(k + 2) % 6], L2 = Math.hypot(B2[0] - B[0], B2[1] - B[1]), rc2 = 2.4 + r() * 1.4, p0 = [B[0] - tx * rc, B[1] - ty * rc], p2 = [B[0] + (B2[0] - B[0]) / L2 * rc2, B[1] + (B2[1] - B[1]) / L2 * rc2];
      for (let q = 1; q < 4; q++) { const t = q / 4, u2 = 1 - t; Pt.push([u2 * u2 * p0[0] + 2 * u2 * t * B[0] * 0.985 + t * t * p2[0], u2 * u2 * p0[1] + 2 * u2 * t * B[1] * 0.985 + t * t * p2[1]]); }
    }
    return Pt;
  }
  function blanketPath(Pt, sx, sy, u, r, spacing = 5.6, leg = 4.4) {   // blanket stitch round a closed contour
    const L = [0]; for (let i = 1; i <= Pt.length; i++) L.push(L[i - 1] + Math.hypot(Pt[i % Pt.length][0] - Pt[i - 1][0], Pt[i % Pt.length][1] - Pt[i - 1][1]));
    const T = L[Pt.length], n = Math.round(T / spacing), at = (s) => { s = ((s % T) + T) % T; let i = 1; while (L[i] < s) i++; const a = Pt[i - 1], b = Pt[i % Pt.length], t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    const inset = (p, by) => { const l = Math.hypot(p[0], p[1]); return [p[0] - p[0] / l * by, p[1] - p[1] / l * by]; };
    const path = new Path2D(), holes = [], s0 = r() * spacing, X = (p) => sx + p[0] * u, Y = (p) => sy + p[1] * u;
    let first = true, start = null;
    for (let k = 0; k <= n; k++) {
      const s = s0 + k * T / n + (r() - 0.5) * 0.9, p = inset(at(s), 1.0), lg = leg + (r() - 0.5) * 1.4, a = (r() - 0.5) * 0.22, l = Math.hypot(p[0], p[1]), dx = -p[0] / l, dy = -p[1] / l, ex = dx * Math.cos(a) - dy * Math.sin(a), ey = dx * Math.sin(a) + dy * Math.cos(a);
      if (first) { path.moveTo(X(p), Y(p)); first = false; start = [X(p), Y(p), -dx, -dy]; } else { for (let q = 1; q <= 3; q++) { const pp = inset(at(s - T / n * (1 - q / 4)), 0.9); path.lineTo(X(pp), Y(pp)); } path.lineTo(X(p), Y(p)); }
      if (k < n) { const end = [p[0] + ex * lg, p[1] + ey * lg]; path.moveTo(X(end), Y(end)); path.lineTo(X(p), Y(p)); holes.push([X(end), Y(end)]); }
    }
    return { path, holes, start };
  }
  // the colour-free parts of one scissor variant: mask, stitching, bevels, halo, contact shadow, stray-hair paths
  function prepVariant(v) {
    const u = HU, S = Math.round(2 * PB * u), Pt = hexContour(1000 + v * 7919), m = cnv(S, S), mx = m.getContext('2d'), r = rngOf(hashOf('hexvar', v));
    mx.fillStyle = '#000'; mx.beginPath(); Pt.forEach(([a, b], i) => (i ? mx.lineTo : mx.moveTo).call(mx, S / 2 + a * u, S / 2 + b * u)); mx.closePath(); mx.fill();
    const th = cnv(S, S), tx = th.getContext('2d'), { path, holes, start } = blanketPath(Pt, S / 2, S / 2, u, r, 6.3, 4.6);
    thread(tx, path, FLOSS, 1.3 * u, holes, u);
    if (v % 2) { const [x0, y0, nx, ny] = start, tl = new Path2D(), L2 = (4 + r() * 3) * u, b = (r() - 0.5) * 5 * u;   // the maker's tied-off end: a knot and a short tail
      tl.moveTo(x0, y0); tl.quadraticCurveTo(x0 + nx * L2 * 0.5 - ny * b, y0 + ny * L2 * 0.5 + nx * b, x0 + nx * L2 + ny * b * 0.4, y0 + ny * L2 - nx * b * 0.4); thread(tx, tl, FLOSS, 1.1 * u, null, u);
      tx.fillStyle = 'rgba(20,10,14,.4)'; tx.beginPath(); tx.arc(x0 + 0.3 * u, y0 + 0.6 * u, 1.1 * u, 0, 7); tx.fill(); tx.fillStyle = FLOSS; tx.beginPath(); tx.arc(x0, y0, 1.05 * u, 0, 7); tx.fill(); tx.fillStyle = 'rgba(255,255,255,.6)'; tx.beginPath(); tx.arc(x0 - 0.3 * u, y0 - 0.35 * u, 0.4 * u, 0, 7); tx.fill(); }
    const sh = cnv(S, S), sx = sh.getContext('2d'), Kb = tint(m, '#120a10');
    for (const [blur, ox, oy, a] of [[0.9, 0.3, 1.0, 0.72], [4.2, 1.4, 3.6, 0.45]]) { sx.filter = `blur(${blur * u}px)`; sx.globalAlpha = a; sx.drawImage(Kb, ox * u, oy * u); }
    const Kt = fibreKit(), sc = u / U, ox = r() * Kt.S, oy = r() * Kt.S, layer = (fn) => { const c = cnv(S, S), x = c.getContext('2d'); fn(x); return c; };
    const tM = layer((x) => { patDraw(x, Kt.M, ox, oy, 0.2, sc); patDraw(x, Kt.M, ox + 300, oy + 170, 0.14, 0.4 * sc, 37); });
    const tD = layer((x) => patDraw(x, Kt.D, ox + 91, oy + 37, 1, sc)), tL = layer((x) => patDraw(x, Kt.L, ox + 13, oy + 211, 1, sc));
    const pl = { sh: new Path2D(), lt: new Path2D(), fb: [new Path2D(), new Path2D()] }, nP = Math.round((S * S) / (u * u) / 900);
    for (let k = 0; k < nP; k++) { const px = r() * S, py = r() * S, pr = (0.5 + r() * 0.9) * u;   // pills: little balls of matted fibre
      pl.sh.moveTo(px + 0.3 * u + pr, py + 0.5 * u); pl.sh.arc(px + 0.3 * u, py + 0.5 * u, pr, 0, 7); pl.lt.moveTo(px + pr, py); pl.lt.arc(px, py, pr, 0, 7);
      for (let q = 0; q < 9; q++) { const fx = px - pr * 1.6 + r() * pr * 3.2, fy = py - pr * 1.6 + r() * pr * 3.2, a = r() * 6.283, l = (0.6 + r() * r()) * u * 0.6, c1 = (r() - 0.5) * l * 1.3, ca = Math.cos(a), sa = Math.sin(a), p = pl.fb[q % 2];
        p.moveTo(fx, fy); p.quadraticCurveTo(fx + ca * l * 0.5 - sa * c1, fy + sa * l * 0.5 + ca * c1, fx + ca * l, fy + sa * l); } }
    return { S, u, m, tM, tD, tL, pl, Pt: Pt.filter((_, i) => i % 2 === 0), thread: th, shadow: sh, bvD: bevelLayer(m, -0.7, -1.1, '#1a1014', 0.9, u), bvL: bevelLayer(m, 0.6, 0.9, '#fffaf0', 0.8, u), halo: blurred(m, 0.45, u, 0.6), hairs: hairPaths(edgeOf(m, r, 0.5 / u), r, u) };
  }
  function hexPiece(col, v) {        // one hand-cut, blanket-stitched hex in this colour (memoised per fill x variant)
    const key = col + '|' + v; let url = HEX.get(key); if (url) return url;
    if (!VARS) VARS = [0, 1, 2, 3].map(prepVariant);
    const V = VARS[v], u = V.u, S = V.S, c0 = rgb(col), lum = (0.3 * c0[0] + 0.59 * c0[1] + 0.11 * c0[2]) / 255;
    const F = cnv(S, S), f = F.getContext('2d');
    f.drawImage(V.m, 0, 0); f.globalCompositeOperation = 'source-in'; f.fillStyle = css(c0); f.fillRect(0, 0, S, S);
    f.globalCompositeOperation = 'source-atop';
    f.drawImage(V.tM, 0, 0); f.globalAlpha = 0.42 + 0.25 * lum; f.drawImage(V.tD, 0, 0); f.globalAlpha = 0.08 + (1 - lum) * 0.2; f.drawImage(V.tL, 0, 0); f.globalAlpha = 1;
    f.fillStyle = css(mix(c0, [0, 0, 0], 0.5), 0.35); f.fill(V.pl.sh); f.fillStyle = css(mix(c0, [255, 255, 255], 0.2), 0.9); f.fill(V.pl.lt);
    f.lineCap = 'round'; f.strokeStyle = css(mix(c0, [255, 255, 255], 0.35)); f.lineWidth = 0.1 * u; f.globalAlpha = 0.85; f.stroke(V.pl.fb[0]); f.globalAlpha = 0.55; f.stroke(V.pl.fb[1]); f.globalAlpha = 1;
    f.globalAlpha = 0.5; f.drawImage(V.bvD, 0, 0); f.globalAlpha = 0.22 + (1 - lum) * 0.1; f.drawImage(V.bvL, 0, 0); f.globalAlpha = 1;
    f.globalCompositeOperation = 'destination-over'; f.drawImage(tint(V.halo, css(c0)), 0, 0); f.globalCompositeOperation = 'source-over';
    strokeHairs(f, V.hairs, c0, u);
    f.drawImage(V.thread, 0, 0);
    const out = cnv(S, S), x = out.getContext('2d');
    x.drawImage(V.shadow, 0, 0);
    const W = cnv(S, S), wx = W.getContext('2d'); wx.drawImage(F, 0, 0); wx.globalCompositeOperation = 'source-atop'; wx.fillStyle = css(mix(c0, [10, 5, 10], 0.45), 0.85); wx.fillRect(0, 0, S, S);
    for (let s = 1.7; s > 0; s -= 0.35) x.drawImage(W, 0.15 * u * s, s * u);
    x.drawImage(F, 0, 0);
    url = out.toDataURL(); HEX.set(key, url); return url;
  }

  // ---------- letters: cut from felt with scissors (the outline wobbles), glued on; some have a corner lifting ----------
  function letterDisp(v) {           // the scissors' wobble, as a pixel displacement field per variant
    const S = 2 * LB * U, n1 = noise2(hashOf('ld', v) % 99991), n2 = noise2(hashOf('ld2', v) % 99991), dx = new Int8Array(S * S), dy = new Int8Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { dx[j * S + i] = Math.round((n1(i / (6 * U), j / (6 * U)) - 0.5) * 1.1 * U); dy[j * S + i] = Math.round((n2(i / (6 * U), j / (6 * U)) - 0.5) * 1.1 * U); }
    return { dx, dy };
  }
  function letterPiece(ch, v, col) {
    const key = ch + v + col; let L = LET.get(key); if (L) return L;
    if (!fontReady()) return null;
    if (!LDISP) LDISP = [0, 1, 2].map(letterDisp);
    const S = 2 * LB * U, G = cnv(S, S), g = G.getContext('2d'), D = LDISP[v];
    g.font = `700 ${40 * U}px Fredoka`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(ch, S / 2, S / 2 + 1.5 * U);
    g.lineJoin = 'round'; g.lineWidth = 0.6 * U; g.strokeStyle = '#000'; g.strokeText(ch, S / 2, S / 2 + 1.5 * U);
    const src = g.getImageData(0, 0, S, S).data, m = cnv(S, S), mx = m.getContext('2d'), im = mx.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i, ii = i + D.dx[k], jj = j + D.dy[k], a = ii < 0 || jj < 0 || ii >= S || jj >= S ? 0 : src[(jj * S + ii) * 4 + 3], t = Math.min(1, Math.max(0, (a - 108) / 40));
      im.data[k * 4 + 3] = t * t * (3 - 2 * t) * 255; }
    mx.putImageData(im, 0, 0);
    const sd = hashOf('L', key), r = rngOf(sd + 5), lifts = v === 2, corner = [[0.2, 0.25], [0.8, 0.25], [0.8, 0.8], [0.25, 0.8]][Math.floor(r() * 4)];
    const c = feltCut(m, col, sd + 1, { shadows: [[0.6, 0.2, 0.55, 0.65, 0], [2.4, 0.7, 1.9, 0.38, 1]], wall: 1.2, pills: 0.4, lift: lifts ? [S * (1 - corner[0]), S * (1 - corner[1]), 0.1] : null, light: 0.05 });
    if (lifts) { const x = c.getContext('2d'), gr = x.createRadialGradient(S * corner[0], S * corner[1], 0, S * corner[0], S * corner[1], S * 0.35); gr.addColorStop(0, 'rgba(255,250,240,.24)'); gr.addColorStop(1, 'rgba(255,250,240,0)'); x.globalCompositeOperation = 'source-atop'; x.fillStyle = gr; x.fillRect(0, 0, S, S); }
    L = blobURL(c); LET.set(key, L); return L;
  }
  // ---------- counts: a cream felt dot, the number satin-stitched in black cotton ----------
  function countDot(s) {
    let url = DOT.get(s); if (url) return url;
    if (!fontReady()) return null;
    if (!DOT.size && !DOT.all) { DOT.all = true; for (let n = 1; n <= 12; n++) if (String(n) !== s) countDot(String(n)); }   // the first one bakes them all, so a count going down never stalls
    const S = 2 * DB * U, m = cnv(S, S), mx = m.getContext('2d'), n = noise2(hashOf('c', s) % 99991), R = 10.2;
    mx.beginPath(); for (let k = 0; k <= 48; k++) { const a = k / 48 * 6.283, rr = (R + (n(k / 5, 1) - 0.5) * 0.9) * U; (k ? mx.lineTo : mx.moveTo).call(mx, S / 2 + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr); } mx.fill();
    const decorate = (f, r) => {
      const G = cnv(S, S), g = G.getContext('2d'), fs = s.length > 1 ? 13.6 : 16;
      g.font = `700 ${fs * U}px Fredoka`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (s.length > 1) g.letterSpacing = `${-0.6 * U}px`; g.fillText(s, S / 2, S / 2 + 0.7 * U);
      f.save(); f.filter = `blur(${0.4 * U}px)`; f.globalAlpha = 0.45; f.drawImage(tint(G, '#2a1a1a'), 0.2 * U, 0.5 * U); f.restore();
      const T = cnv(S, S), t = T.getContext('2d'); t.lineCap = 'round';      // satin stitch: tight parallel threads laid across the glyph
      for (let d = -S; d < S * 2; d += 0.52 * U) { const sh = r(); t.strokeStyle = sh < 0.55 ? '#1c191f' : sh < 0.9 ? '#2e2a32' : '#4a4450'; t.lineWidth = 0.5 * U; t.beginPath(); t.moveTo(d, 0); t.lineTo(d - S * 0.7, S); t.stroke(); }
      t.globalCompositeOperation = 'destination-in'; t.drawImage(G, 0, 0);
      f.drawImage(T, 0, 0);
    };
    const c = feltCut(m, '#f1e9d6', hashOf('cd', s), { dark: 0.6, shadows: [[0.5, 0.2, 0.5, 0.6], [1.8, 0.5, 1.4, 0.3]], wall: 0.8, pills: 0, decorate, fuzz: 0.8 });
    url = blobURL(c); DOT.set(s, url); return url;
  }

  // ---------- sheets of felt (tray, walls): tile seamlessly; `units` must be a multiple of 160 (the fibre field's period) ----------
  function feltSheet(col, units, u, seed, o = {}) {
    const Kt = fibreKit(), w = Math.round(units * u), c = cnv(w, w), x = c.getContext('2d'), r = rngOf(seed), c0 = rgb(col), lum = (0.3 * c0[0] + 0.59 * c0[1] + 0.11 * c0[2]) / 255, sc = u / U;
    x.fillStyle = col; x.fillRect(0, 0, w, w);
    x.globalAlpha = 0.3 * (o.mottle ?? 1); x.drawImage(mottle(w, w, 8 * u, seed + 1, 1), 0, 0);
    x.globalAlpha = 0.14 * (o.mottle ?? 1); x.drawImage(mottle(w, w, 26 * u, seed + 2, 1), 0, 0); x.globalAlpha = 1;
    const dk = o.dark ?? 1; patDraw(x, Kt.D, r() * 999, r() * 999, (0.4 + 0.25 * lum) * dk, sc); patDraw(x, Kt.D, r() * 999, r() * 999, 0.2 * dk, sc, 90);
    patDraw(x, Kt.L, r() * 999, r() * 999, 0.1 + (1 - lum) * 0.25 + (o.light || 0), sc); patDraw(x, Kt.L, r() * 999, r() * 999, 0.06 + (1 - lum) * 0.12, sc, 90);
    return c;
  }
  // the flannel board: slate felt, linty and pilled. 2x canvas, shown at 1.45 CSS px per board unit
  function trayTex() {
    const u = 2.9, units = 320, c = feltSheet(BOARDCOL, units, u, 101, { light: 0.06 }), x = c.getContext('2d'), w = c.width, r = rngOf(202), s = 2;
    const offs = (p, m) => [0].concat(p < m ? [w] : [], p > w - m ? [-w] : []), wrapDo = (px, py, m, fn) => { for (const ox of offs(px, m)) for (const oy of offs(py, m)) { x.save(); x.translate(ox, oy); fn(); x.restore(); } };
    const cols = RAMP.concat(['#f2ede4', '#f2ede4', '#f2ede4', '#2a262c']);
    for (let k = 0; k < 75; k++) { const px = r() * w, py = r() * w, a = r() * 6.28, l = (3 + r() * r() * 22) * s, b = (r() - 0.5) * l, col = cols[Math.floor(r() * cols.length)], al = 0.45 + r() * 0.4, lw = (0.35 + r() * 0.3) * s;
      wrapDo(px, py, l + 4, () => {
        x.strokeStyle = col; x.globalAlpha = al; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath(); x.moveTo(px, py);
        x.bezierCurveTo(px + Math.cos(a) * l * 0.3 - Math.sin(a) * b, py + Math.sin(a) * l * 0.3 + Math.cos(a) * b, px + Math.cos(a) * l * 0.7 + Math.sin(a) * b, py + Math.sin(a) * l * 0.7 - Math.cos(a) * b, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }); }
    x.globalAlpha = 1;
    const c0 = rgb(BOARDCOL);
    for (let k = 0; k < 30; k++) { const px = r() * w, py = r() * w, pr = (0.8 + r() * 1.4) * s, seed2 = r() * 1e6 | 0;   // pills
      wrapDo(px, py, pr * 3, () => { const rr = rngOf(seed2);
        x.fillStyle = 'rgba(10,10,20,.35)'; x.beginPath(); x.arc(px + 0.5 * s, py + 0.9 * s, pr, 0, 7); x.fill();
        x.fillStyle = css(mix(c0, [255, 255, 255], 0.22)); x.beginPath(); x.arc(px, py, pr, 0, 7); x.fill();
        x.save(); x.translate(px - pr * 2, py - pr * 2); fibres(x, pr * 4, pr * 4, s, rr, 8, () => css(mix(c0, [255, 255, 255], 0.35)), [0.6, 2], [0.3, 0.5], [0.5, 0.9]); x.restore(); }); }
    return { url: blobURL(c, 'image/jpeg', 0.9), css: units * 1.45 };
  }
  function offcut(col, sz, sd) {     // a scrap left from cutting the set, for the tray's corners
    const rr = rngOf(sd), u = 2.9, m = cnv(sz * 4 * u, sz * 4 * u), mx = m.getContext('2d'), M = m.width / 2; mx.beginPath();
    const n = 3 + Math.floor(rr() * 3); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + rr() * 0.8, rad = sz * u * (0.5 + rr() * 0.9); (k ? mx.lineTo : mx.moveTo).call(mx, M + Math.cos(a) * rad * (k % 2 ? 0.45 : 1.3), M + Math.sin(a) * rad); } mx.closePath(); mx.fill();
    const rot = cnv(m.width, m.height), rx = rot.getContext('2d'); rx.translate(M, M); rx.rotate(rr() * 6.28); rx.drawImage(m, -M, -M);
    return { url: blobURL(feltCut(rot, col, sd, { wall: 0.8, pills: 0, u })), size: sz * 4 * 1.45 };
  }

  // ---------- SVG helpers (walls, trail, selection ring) ----------
  function smoothSegs(Pt, k = 5) {
    const tan = (a, b, len) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, m = Math.min(l / k, len * 0.38); return [dx / l * m, dy / l * m]; }, segs = [];
    for (let i = 0; i < Pt.length - 1; i++) { const p0 = Pt[i - 1] || Pt[i], p1 = Pt[i], p2 = Pt[i + 1], p3 = Pt[i + 2] || p2, len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), t1 = tan(p0, p2, len), t2 = tan(p1, p3, len);
      segs.push([p1, [p1[0] + t1[0], p1[1] + t1[1]], [p2[0] - t2[0], p2[1] - t2[1]], p2]); }
    return segs;
  }
  const segsD = (S) => `M${S[0][0][0].toFixed(1)} ${S[0][0][1].toFixed(1)}` + S.map(([, a, b, c]) => `C${a[0].toFixed(1)} ${a[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`).join('');
  function sampleSegs(segs, step) {
    const out = []; let s = 0, next = 0, prev = null;
    for (const [a, b, c, d] of segs) for (let q = 0; q <= 48; q++) { const t = q / 48, u = 1 - t;
      const x = u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], y = u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1];
      const dx = 3 * u * u * (b[0] - a[0]) + 6 * u * t * (c[0] - b[0]) + 3 * t * t * (d[0] - c[0]), dy = 3 * u * u * (b[1] - a[1]) + 6 * u * t * (c[1] - b[1]) + 3 * t * t * (d[1] - c[1]), l = Math.hypot(dx, dy) || 1;
      if (prev) s += Math.hypot(x - prev[0], y - prev[1]); prev = [x, y];
      if (s >= next) { out.push([x, y, -dy / l, dx / l, s]); next = s + step; } }
    return out;
  }
  function runStitch(g, Pt, closed, col, wd, r, len = [3.4, 4.8], gap = [2.2, 3.1], op = 1) {   // running stitch: holes, cast shadow, thread, ply twist
    if (closed) Pt = Pt.concat([Pt[0]]);
    const L = [0]; for (let i = 1; i < Pt.length; i++) L.push(L[i - 1] + Math.hypot(Pt[i][0] - Pt[i - 1][0], Pt[i][1] - Pt[i - 1][1]));
    const T = L[L.length - 1], at = (s) => { let i = 1; while (i < L.length - 1 && L[i] < s) i++; const a = Pt[i - 1], b = Pt[i], t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    const f = (v) => v.toFixed(2);
    let d = '', h = '', st = '', s = r() * gap[1];
    while (s < T - 1.5) { const l = Math.min(len[0] + r() * (len[1] - len[0]), T - s), a = at(s), m = at(s + l / 2), b = at(s + l), j = (r() - 0.5) * 0.6, dx = b[0] - a[0], dy = b[1] - a[1], dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl, sh = 0.2 * l;
      const c = [m[0] + nx * j, m[1] + ny * j];
      d += `M${f(a[0])} ${f(a[1])}Q${f(c[0])} ${f(c[1])} ${f(b[0])} ${f(b[1])}`; h += `M${f(a[0])} ${f(a[1])}h.01M${f(b[0])} ${f(b[1])}h.01`;
      for (const o of [-0.22, 0.2]) { const q = o * wd; st += `M${f(a[0] + dx / dl * sh + nx * q)} ${f(a[1] + dy / dl * sh + ny * q)}Q${f(c[0] + nx * q)} ${f(c[1] + ny * q)} ${f(b[0] - dx / dl * sh + nx * q)} ${f(b[1] - dy / dl * sh + ny * q)}`; }
      s += l + gap[0] + r() * (gap[1] - gap[0]); }
    const cc = rgb(col), base = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, gg = mk('g', { opacity: op }, g);
    mk('path', { ...base, d: h, stroke: 'rgba(12,6,10,.4)', 'stroke-width': wd * 1.3 }, gg);
    mk('path', { ...base, d, stroke: 'rgba(12,6,10,.42)', 'stroke-width': wd * 1.2, transform: 'translate(.4 .9)', filter: `url(#${P}soft)` }, gg);
    mk('path', { ...base, d, stroke: css(mix(cc, [90, 75, 70], 0.22)), 'stroke-width': wd }, gg);
    mk('path', { ...base, d: st, stroke: css(mix(cc, [255, 255, 255], 0.6)), 'stroke-width': wd * 0.28, transform: 'translate(-.1 -.2)' }, gg);
    return gg;
  }
  const tileR = (t, k) => rngOf(hashOf(ID, k, t.i));

  // ---------- celebration: hole-punched felt dots, hearts and stars tossed onto the board; buttons bounce through ----------
  const SHAPES = [
    (m, s2) => { m.beginPath(); m.arc(0, 0, s2 * 0.7, 0, 7); m.fill(); },
    (m, s2) => { m.beginPath(); m.moveTo(0, s2 * 0.35); m.bezierCurveTo(-s2 * 1.1, -s2 * 0.3, -s2 * 0.45, -s2 * 1.05, 0, -s2 * 0.45); m.bezierCurveTo(s2 * 0.45, -s2 * 1.05, s2 * 1.1, -s2 * 0.3, 0, s2 * 0.35); m.fill(); },
    (m, s2) => { m.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? s2 * 0.45 : s2; m.lineTo(Math.cos(a) * q, Math.sin(a) * q); } m.closePath(); m.fill(); },
  ];
  const PU = 3;                      // sprite px per CSS px for confetti
  function confetti(shape, col) {
    PARTY = PARTY || { bits: new Map(), sil: [], buttons: null };
    const key = shape + col; let b = PARTY.bits.get(key); if (b) return b;
    const sz = shape === 0 ? 6.5 : 8.5, M = cnv(sz * 3.4 * PU, sz * 3.4 * PU), mm = M.getContext('2d');
    mm.translate(M.width / 2, M.height / 2); SHAPES[shape](mm, sz * PU);
    if (!PARTY.sil[shape]) { const s = cnv(M.width, M.height), sx = s.getContext('2d'); sx.filter = `blur(${2 * PU}px)`; sx.drawImage(tint(M, '#120a10'), 0, 0); PARTY.sil[shape] = s; }
    b = feltCut(M, col, hashOf('party', key), { wall: 0.7, pills: 0, u: PU, shadows: [[0.5, 0.2, 0.5, 0.55], [1.6, 0.6, 1.4, 0.3]] });
    PARTY.bits.set(key, b); return b;
  }
  function buttons() {
    if (PARTY.buttons) return PARTY.buttons;
    PARTY.buttons = [['#f2ead6', 7], ['#d8483e', 6.5], ['#3f7fb8', 5.5], ['#f1b437', 6]].map(([col, R0]) => {
      const R = R0 * PU, S = Math.ceil(R * 2 + 8 * PU), c = cnv(S, S), x = c.getContext('2d'), cx = S / 2, cy = S / 2;
      x.fillStyle = col; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
      const g2 = x.createRadialGradient(cx - R * 0.4, cy - R * 0.5, 0, cx, cy, R); g2.addColorStop(0, 'rgba(255,255,255,.55)'); g2.addColorStop(0.6, 'rgba(255,255,255,0)'); g2.addColorStop(1, 'rgba(0,0,0,.25)'); x.fillStyle = g2; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 0.6 * PU; x.beginPath(); x.arc(cx, cy, R * 0.72, 0, 7); x.stroke();
      for (const [hx, hy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.fillStyle = 'rgba(30,15,15,.6)'; x.beginPath(); x.arc(cx + hx * 1.5 * PU, cy + hy * 1.5 * PU, 0.75 * PU, 0, 7); x.fill(); }
      const sh = cnv(S, S), sx = sh.getContext('2d'); sx.filter = `blur(${1.6 * PU}px)`; sx.fillStyle = '#120a10'; sx.beginPath(); sx.arc(cx, cy, R, 0, 7); sx.fill();
      return { c, sh, R: R0 };
    });
    return PARTY.buttons;
  }

  // ---------- panel previews (cheap vector art) ----------
  const hexStr = (cx, cy, s) => hexXY(cx, cy, s).map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const pvHex = (cx, cy, s, col) => `<polygon points="${hexStr(cx + 0.6, cy + 1.4, s)}" fill="#14101a" opacity=".45"/><polygon points="${hexStr(cx, cy + 0.7, s)}" fill="${css(mix(rgb(col), [10, 5, 10], 0.45))}"/><polygon points="${hexStr(cx, cy, s)}" fill="${col}" stroke="${css(mix(rgb(col), [255, 255, 255], 0.15))}" stroke-width=".6" stroke-linejoin="round"/><polygon points="${hexStr(cx, cy, s * 0.84)}" fill="none" stroke="${FLOSS}" stroke-width="${(s * 0.045).toFixed(2)}" stroke-dasharray="${(s * 0.06).toFixed(2)} ${(s * 0.1).toFixed(2)}"/>`;
  const SV = (vb, body) => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

  return {
    id: ID,
    name: 'Felt Board',
    blurb: 'Hand-cut craft felt pressed onto a slate flannel board, like a storytime set.',
    fonts: ['Fredoka:wght@700'],
    ramp: RAMP,
    names: { palette: 'Craft Felt', tray: 'Flannel Board', finish: 'Hand-Cut Felt', font: 'Felt Letters', counts: 'Stitched Dots', walls: 'Pinked Strips', trail: 'Wool Yarn', party: 'Felt Toss' },

    build(H) {
      fibreKit();
      VARS = [0, 1, 2, 3].map(prepVariant);
      TRAY = trayTex();
      // offcuts in the corners, placed as fractions of a 712 x 664 tray (the preview's) so they scale with the tray; clear of the rotate buttons
      OFFCUTS = [[96, 22, RAMP[2], 7, 11], [22, 84, RAMP[6], 4, 12], [690, 84, RAMP[0], 6, 13], [672, 612, RAMP[8], 7, 14], [638, 628, RAMP[4], 4, 15], [48, 616, RAMP[5], 5, 16]]
        .map(([x, y, col, sz, sd]) => { const o = offcut(col, sz, sd), w = o.size / 712, h = o.size / 664; return Object.assign(o, { w, px: (x / 712 - w / 2) / (1 - w), py: (y / 664 - h / 2) / (1 - h) }); });
      WALLURL = blobURL(feltSheet('#242127', 160, U, 31, { light: 0.04 }), 'image/jpeg', 0.9);
      // bake the palette in use now, so the first board is ready
      const rp = (H.ramp && H.ramp()) || RAMP; for (const col of rp.slice(0, 9)) for (let v = 0; v < 4; v++) hexPiece(col, v);
      if (fontReady()) countDot('1');   // the count dots too, if the font is already in
      // the celebration's felt bits are cut in idle time, so solving a puzzle never waits on them
      const todo = []; for (const col of rp.slice(0, 9)) for (let k = 0; k < 3; k++) todo.push([k, col]);
      const idle = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 200));
      const step = (dl) => { while (todo.length && dl.timeRemaining() > 4) { const [k, col] = todo.shift(); confetti(k, col); } if (todo.length) idle(step); else buttons(); };
      idle(step);
    },

    defs(defs, H) {
      const p = mk('pattern', { id: P + 'wall', patternUnits: 'userSpaceOnUse', width: 160, height: 160 }, defs); mk('image', { href: WALLURL, width: 160, height: 160 }, p);
      // felt strip: fibrous edge + contact shadow (one filter, shared by every wall run)
      const f = mk('filter', { id: P + 'strip', x: '-10%', y: '-10%', width: '120%', height: '120%' }, defs);
      mk('feTurbulence', { type: 'fractalNoise', baseFrequency: 1.4, numOctaves: 2, seed: 5, result: 'n' }, f);
      mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 0.7, xChannelSelector: 'R', yChannelSelector: 'G', result: 'fz' }, f);
      mk('feGaussianBlur', { in: 'fz', stdDeviation: 0.5, result: 'b0' }, f);
      mk('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: 2.2, result: 'b1' }, f); mk('feOffset', { in: 'b1', dx: 0.8, dy: 2, result: 'o1' }, f);
      mk('feFuncA', { type: 'linear', slope: 0.6 }, mk('feComponentTransfer', { in: 'o1', result: 's1' }, f));
      mk('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: 0.5, result: 'b2' }, f); mk('feOffset', { in: 'b2', dx: 0.2, dy: 0.6, result: 'o2' }, f);
      mk('feFuncA', { type: 'linear', slope: 0.8 }, mk('feComponentTransfer', { in: 'o2', result: 's2' }, f));
      const m = mk('feMerge', {}, f); ['s1', 's2', 'fz'].forEach((i) => mk('feMergeNode', { in: i }, m));
      mk('feGaussianBlur', { stdDeviation: 1.8 }, mk('filter', { id: P + 'yarnsh', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs));
      const yf = mk('filter', { id: P + 'yarnfuzz', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
      mk('feTurbulence', { type: 'fractalNoise', baseFrequency: 1.1, numOctaves: 2, seed: 9, result: 'n' }, yf); mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 4, xChannelSelector: 'R', yChannelSelector: 'G' }, yf);
      mk('feGaussianBlur', { stdDeviation: 0.5 }, mk('filter', { id: P + 'soft', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs));
      mk('feGaussianBlur', { stdDeviation: 1.1 }, mk('filter', { id: P + 'nap', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs));
      const lg = mk('radialGradient', { id: P + 'lamp', gradientUnits: 'userSpaceOnUse', cx: -129, cy: -158, r: 470 }, defs);   // one lamp over the board, top left
      [[0, '#fff6e6', 0.32], [0.45, '#fff6e6', 0.04], [0.75, '#000', 0.08], [1, '#000', 0.26]].forEach(([o, c, a]) => mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, lg));
      const pg = mk('radialGradient', { id: P + 'ply', cx: 0.42, cy: 0.38, r: 0.62 }, defs);
      [[0, '#fffbf2'], [0.5, '#f1e9d8'], [0.85, '#ddd2bc'], [1, '#c3b79e']].forEach(([o, c]) => mk('stop', { offset: o, 'stop-color': c }, pg));
    },

    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t) {                   // the piece was pulled off: the nap stays pressed flat in its shape, a few snipped thread ends
        const r = tileR(t, 'gone'), d = 'M' + hexXY(t.x, t.y, 44).map((p) => p.map((q) => (q + (r() - 0.5) * 1.5).toFixed(1)).join(' ')).join('L') + 'Z';
        mk('path', { d, fill: '#dfe6f0', opacity: 0.07, filter: `url(#${P}soft)` }, g);
        mk('path', { d, fill: 'none', stroke: '#0a0a14', 'stroke-opacity': 0.28, 'stroke-width': 2.2, filter: `url(#${P}nap)` }, g);
        let s = ''; const Hx = hexXY(t.x, t.y, 42);
        for (let k = 0; k < 6; k++) { const e = Hx[(k * 2) % 6], f = Hx[(k * 2 + 1) % 6], u = r(), x = e[0] + (f[0] - e[0]) * u, y = e[1] + (f[1] - e[1]) * u, a = r() * 6.28;
          s += `M${x.toFixed(1)} ${y.toFixed(1)}q${(Math.cos(a) * 2).toFixed(1)} ${(Math.sin(a) * 2 + 1.2).toFixed(1)} ${(Math.cos(a + 0.7) * 4.5).toFixed(1)} ${(Math.sin(a + 0.7) * 4.5).toFixed(1)}`; }
        mk('path', { d: s, fill: 'none', stroke: 'rgba(10,5,10,.4)', 'stroke-width': 1.3, 'stroke-linecap': 'round', transform: 'translate(.3 .8)' }, g);
        mk('path', { d: s, fill: 'none', stroke: FLOSS, 'stroke-width': 1, 'stroke-linecap': 'round' }, g);
      },
      light: false,
      apply(el) {                    // the flannel board: slate felt wrapped round a board, linty, with offcuts in the corners
        if (!TRAY) return;
        const imgs = [], pos = [], sizes = [];
        for (const o of OFFCUTS) { imgs.push(`url(${o.url})`); pos.push(`${(o.px * 100).toFixed(2)}% ${(o.py * 100).toFixed(2)}%`); sizes.push(`${(o.w * 100).toFixed(2)}% auto`); }
        imgs.push('radial-gradient(105% 105% at 22% 12%, rgba(255,246,230,.32), rgba(255,246,230,.04) 45%, rgba(0,0,0,.08) 75%, rgba(0,0,0,.26))'); pos.push('0 0'); sizes.push('100% 100%');
        imgs.push('radial-gradient(95% 102% at 30% 24%, rgba(255,246,230,.16), rgba(255,246,230,0) 50%, rgba(0,0,10,.28))'); pos.push('0 0'); sizes.push('100% 100%');
        imgs.push(`url(${TRAY.url})`); pos.push('0 0'); sizes.push(`${TRAY.css}px ${TRAY.css}px`);
        el.style.backgroundColor = BOARDCOL;
        el.style.backgroundImage = imgs.join(',');
        el.style.backgroundPosition = pos.join(',');
        el.style.backgroundSize = sizes.join(',');
        el.style.backgroundRepeat = imgs.map((_, i) => (i === imgs.length - 1 ? 'repeat' : 'no-repeat')).join(',');
        el.style.backgroundBlendMode = imgs.map((_, i) => (i === OFFCUTS.length ? 'soft-light' : 'normal')).join(',');
        el.style.borderRadius = '16px';
        el.style.border = 'none';
        el.style.color = '#f1e9d6';
        el.style.boxShadow = 'inset 0 0 12px 3px rgba(0,0,10,.5), inset 0 2px 2px -1px rgba(255,248,235,.14), 0 2px 3px rgba(40,30,20,.35), 0 14px 30px rgba(40,30,20,.32)';
      },
    },

    finish: {
      tile(g, t, H) {
        const v = hashOf(ID, 'v', t.i) % 4, url = hexPiece(t.fill, v), r = tileR(t, 'tile'), rot = ((r() - 0.5) * 6).toFixed(2), dx = ((r() - 0.5) * 2.2).toFixed(2), dy = ((r() - 0.5) * 2.2).toFixed(2);
        mk('image', { href: url, x: t.x - PB, y: t.y - PB, width: 2 * PB, height: 2 * PB, transform: `translate(${dx} ${dy}) rotate(${rot} ${t.x} ${t.y})` }, g);
        // the lamp falls across the face (screen space, so it stays top-left after a rotation)
        const ca = Math.cos(rot * Math.PI / 180), sa = Math.sin(rot * Math.PI / 180), X = t.x + +dx, Y = t.y + +dy;
        mk('path', { d: 'M' + VARS[v].Pt.map(([a, b]) => (X + a * ca - b * sa).toFixed(1) + ' ' + (Y + a * sa + b * ca).toFixed(1)).join('L') + 'Z', fill: `url(#${P}lamp)`, style: 'mix-blend-mode:soft-light' }, g);
        if (t.sel) {                 // a ring of white running stitch tacks the chosen piece down
          const rr = tileR(t, 'ring'), pts = hexXY(t.x, t.y, 38).map(([a, b]) => [a + (rr() - 0.5) * 1.2, b + (rr() - 0.5) * 1.2]);
          runStitch(g, pts, true, '#fbf7ee', 2.7, rr, [5, 6.6], [2.8, 3.8]).setAttribute('class', P + 'ring');
        }
      },
      ink() { return null; },
    },

    font: {
      letter(g, t) {                 // black felt, glued on; white felt on dark tiles
        const r = tileR(t, 'let'), v = r() * 3 | 0, rot = ((r() - 0.5) * 9).toFixed(1), col = relLum(t.bg || t.fill) < 0.1 ? CREAM : INK, url = letterPiece(t.letter, v, col);
        if (url) { mk('image', { href: url, class: P + 'let upright', x: t.x - LB, y: t.y - 8 - LB, width: 2 * LB, height: 2 * LB, transform: `rotate(${rot} ${t.x} ${t.y - 8})` }, g); return; }
        const gg = mk('g', { class: P + 'let upright', transform: `rotate(${rot} ${t.x} ${t.y - 8})`, 'font-family': 'Fredoka, sans-serif', 'font-weight': 700, 'font-size': 40, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
        mk('text', { x: t.x + 0.4, y: t.y - 5.6, fill: 'rgba(18,10,16,.45)' }, gg).textContent = t.letter;
        mk('text', { x: t.x, y: t.y - 6.5, fill: col }, gg).textContent = t.letter;
      },
    },

    counts: {
      count(g, t) {
        const r = tileR(t, 'cnt'), s = String(t.n), url = countDot(s), x = t.x + (r() - 0.5) * 1.5, y = t.y + 25;
        if (url) { mk('image', { href: url, class: P + 'cnt upright', x: x - DB, y: y - DB, width: 2 * DB, height: 2 * DB }, g); return; }
        const gg = mk('g', { class: P + 'cnt upright' }, g);
        mk('circle', { cx: x + 0.3, cy: y + 0.9, r: 10.2, fill: 'rgba(18,10,16,.4)' }, gg); mk('circle', { cx: x, cy: y, r: 10.2, fill: CREAM }, gg);
        mk('text', { x, y: y + 0.7, fill: '#1c191f', 'font-family': 'Fredoka, sans-serif', 'font-weight': 700, 'font-size': s.length > 1 ? 13.6 : 16, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, gg).textContent = s;
      },
    },

    walls: {
      wall(g, w) {                   // one strip of charcoal felt, pinking-sheared both sides, laid along the whole run
        const Pt = []; for (let i = 0; i < w.length; i += 2) Pt.push([w[i], w[i + 1]]);
        const ext = 3.2, a0 = Pt[0], a1 = Pt[1], b0 = Pt[Pt.length - 1], b1 = Pt[Pt.length - 2];
        const e = (p, q) => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + (p[0] - q[0]) / l * ext, p[1] + (p[1] - q[1]) / l * ext]; };
        Pt[0] = e(a0, a1); Pt[Pt.length - 1] = e(b0, b1);
        const r = rngOf(Math.round(w[0] * 31 + w[1] * 17 + 77) + hashOf(w.length)), hw = 6.2, tooth = 3, pitch = 5.4;
        const side = (sg) => { const out = []; let acc = r() * pitch;
          for (let i = 0; i < Pt.length - 1; i++) { const p = Pt[i], q = Pt[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]), tx = (q[0] - p[0]) / L, ty = (q[1] - p[1]) / L, nx = -ty * sg, ny = tx * sg;
            const prev = i > 0 ? Pt[i - 1] : null, next = i < Pt.length - 2 ? Pt[i + 2] : null;
            for (let s = 0; s <= L; s += pitch / 2) { const k = Math.round((acc + s) / (pitch / 2)) % 2, off = hw - (k ? tooth : 0) + (r() - 0.5) * 0.2;
              let ox = nx * off, oy = ny * off;
              if (s < hw && prev) { const pl = Math.hypot(p[0] - prev[0], p[1] - prev[1]), pnx = -(p[1] - prev[1]) / pl * sg, pny = (p[0] - prev[0]) / pl * sg, mx2 = nx + pnx, my2 = ny + pny, ml = Math.hypot(mx2, my2), dot = (mx2 / ml) * nx + (my2 / ml) * ny; if (s < 0.01) { ox = mx2 / ml * off / dot; oy = my2 / ml * off / dot; } }
              if (s > L - hw && next && L - s < 0.01) continue;
              out.push([p[0] + tx * s + ox, p[1] + ty * s + oy]); }
            acc += L; }
          return out; };
        const A = side(1), B = side(-1).reverse(), d = 'M' + A.concat(B).map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z';
        const gg = mk('g', { filter: `url(#${P}strip)` }, g);
        mk('path', { d, fill: `url(#${P}wall)` }, gg);
        mk('path', { d, fill: 'none', stroke: 'rgba(255,255,255,.17)', 'stroke-width': 0.8, 'stroke-linejoin': 'miter', transform: 'translate(-.3 -.5)' }, gg);
        const C = []; for (let i = 0; i < w.length; i += 2) C.push([w[i], w[i + 1]]);
        runStitch(g, C, false, '#77716d', 1.15, r, [3, 3.8], [2.6, 3.4], 0.5);
      },
    },

    trail: {
      trail(g, pts, H, info) {       // chunky two-ply cream wool laid across the board, tucked under the letters
        if (!pts || pts.length < 2) return;
        const r = rngOf(Math.round(pts[0][0] * 3 + pts[0][1] * 5 + pts.length * 101) >>> 0), Pt = [];
        pts.forEach((p, i) => { Pt.push(p); const q = pts[i + 1]; if (q) { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, s = (r() - 0.5) * 0.16 * l; Pt.push([(p[0] + q[0]) / 2 - dy / l * s, (p[1] + q[1]) / 2 + dx / l * s]); } });
        { const a = Pt[0], b = Pt[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; Pt.unshift([a[0] - (b[0] - a[0]) / l * 14, a[1] - (b[1] - a[1]) / l * 14]); }
        { const a = Pt[Pt.length - 1], b = Pt[Pt.length - 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; Pt.push([a[0] - (b[0] - a[0]) / l * 12, a[1] - (b[1] - a[1]) / l * 12]); }
        const SG = smoothSegs(Pt), d = segsD(SG), S = sampleSegs(SG, 0.5), hw = 4.5, per = 7.4;
        mk('path', { d, fill: 'none', stroke: '#0e0709', 'stroke-width': 11, opacity: 0.55, filter: `url(#${P}yarnsh)`, 'stroke-linecap': 'round', transform: 'translate(1.4 3.2)' }, g);
        mk('path', { d, fill: 'none', stroke: '#0e0709', 'stroke-width': 9.4, opacity: 0.35, 'stroke-linecap': 'round', transform: 'translate(.4 1.1)' }, g);
        mk('path', { d, fill: 'none', stroke: '#f3ecdd', 'stroke-width': 12, opacity: 0.4, filter: `url(#${P}yarnfuzz)`, 'stroke-linecap': 'round' }, g);
        mk('path', { d, fill: 'none', stroke: '#a99d85', 'stroke-width': 2 * hw, 'stroke-linecap': 'round' }, g);
        const plies = mk('g', {}, g); let next = 0;   // two plies twisting: each turn shows as a lit lens laid diagonally across the yarn
        for (const [x, y, nx, ny, s] of S) { if (s < next) continue; next = s + per / 2;
          const ang = Math.atan2(nx, -ny) * 180 / Math.PI + 58, j = (r() - 0.5) * 0.3;
          mk('ellipse', { cx: (x + nx * j).toFixed(2), cy: (y + ny * j).toFixed(2), rx: (hw * 1.18).toFixed(2), ry: (per * 0.29).toFixed(2), fill: `url(#${P}ply)`, transform: `rotate(${ang.toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})` }, plies); }
        let hair = '';
        for (let k = 0; k < S.length; k += 4) { const [x, y, nx, ny] = S[k], sgn = r() < 0.5 ? 1 : -1, a = Math.atan2(ny * sgn, nx * sgn) + (r() - 0.5) * 1.6, l = 1.5 + r() * 3.5, sx = x + nx * sgn * hw * 0.8, sy = y + ny * sgn * hw * 0.8;
          hair += `M${sx.toFixed(1)} ${sy.toFixed(1)}q${(Math.cos(a) * l * 0.5 + (r() - 0.5) * 1.5).toFixed(1)} ${(Math.sin(a) * l * 0.5 + (r() - 0.5) * 1.5).toFixed(1)} ${(Math.cos(a) * l).toFixed(1)} ${(Math.sin(a) * l).toFixed(1)}`; }
        for (const [k, dir] of [[S.length - 1, 1], [0, -1]]) { const [x, y, nx, ny] = S[k], tx = ny * dir, ty = -nx * dir;     // cut ends splay open
          for (let m = 0; m < 10; m++) { const a = Math.atan2(ty, tx) + (r() - 0.5) * 1.4, l = 2 + r() * 5, o2 = (r() - 0.5) * 6; hair += `M${(x + nx * o2).toFixed(1)} ${(y + ny * o2).toFixed(1)}q${(Math.cos(a) * l * 0.5 + (r() - 0.5) * 2).toFixed(1)} ${(Math.sin(a) * l * 0.5 + (r() - 0.5) * 2).toFixed(1)} ${(Math.cos(a) * l).toFixed(1)} ${(Math.sin(a) * l).toFixed(1)}`; } }
        mk('path', { d: hair, fill: 'none', stroke: '#f4eddf', 'stroke-width': 0.45, 'stroke-linecap': 'round', opacity: 0.9 }, g);
        // tuck the yarn under the chosen pieces' letters and count dots (and their stitched rings): lay those back on top.
        // Classic letters are styled by `.tile .let` rules, so their clones carry the computed style inline.
        const board = document.getElementById('board'), cells = (info && info.cells) || [], SEL = `.${P}ring, .${P}let, .${P}cnt, .let, .fogq, .cnt`;
        const PROPS = ['font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'fill', 'opacity', 'stroke', 'stroke-width', 'paint-order'];
        if (board) for (const i of cells) {
          const tg = board.querySelector(`g.tile[data-i="${i}"]`); if (!tg) continue;
          const keep = new Set();
          for (const e of tg.querySelectorAll(SEL)) { let n = e; while (n.parentNode && n.parentNode !== tg) n = n.parentNode; if (n.parentNode === tg) keep.add(n); }
          for (const n of tg.children) { if (!keep.has(n)) continue;
            const c = n.cloneNode(true), src = [n, ...n.querySelectorAll('text')], dst = [c, ...c.querySelectorAll('text')];
            src.forEach((e, k) => { if (e.tagName !== 'text' || (e.getAttribute('class') || '').startsWith(P)) return; const cs = getComputedStyle(e); dst[k].setAttribute('style', PROPS.map((q) => `${q}:${cs.getPropertyValue(q)}`).join(';')); });
            if (!c.classList.contains(P + 'ring')) c.classList.add('upright');   // letters and counts stay upright while the board turns
            g.append(c); }
        }
      },
    },

    party: {
      start(ctx, W, Ht, cx, cy, H, info) {
        const rp = (info && info.ramp && info.ramp.length ? info.ramp : RAMP).slice(0, 9), b = (info && info.board) || { left: cx - 240, top: cy - 220, width: 480, height: 440 };
        const r = rngOf(hashOf(ID, 'party', (info && info.words) || '')), bx = b.left - b.width * 0.04, by = b.top - b.height * 0.04, bw = b.width * 1.08, bh = b.height * 1.08;
        const K2 = 1.6 * Math.min(1.25, Math.max(0.7, b.width / 520));   // piece size follows the board
        const bits = [];
        for (let k = 0; k < 64; k++) {
          const shape = k % 3, col = rp[(k * 4) % rp.length], spr = confetti(shape, col), tx = bx + r() * bw, ty = by + r() * bh;
          const x0 = tx + (r() - 0.5) * W * 0.5, y0 = Ht + 60 + r() * 80;
          bits.push({ spr, sil: PARTY.sil[shape], tx, ty, x0, y0, d: r() * 800, f: 650 + r() * 350, arc: 90 + r() * 170, a0: r() * 6.28, a1: (r() - 0.5) * 9, sw: (r() - 0.5) * 30, k2: K2 * (0.85 + r() * 0.3) });
        }
        bits.sort((p, q) => p.d + p.f - (q.d + q.f));
        const btn = buttons().map((B, k) => ({ B, dir: k % 2 ? -1 : 1, y: by + bh * (0.2 + 0.2 * k + (r() - 0.5) * 0.08), d: 150 + k * 260, dur: 3000 + r() * 500, hops: 3 + (k % 2), h: 40 + r() * 30, spin: (r() - 0.5) * 8 }));
        const draw = (img, x, y, s, a) => { const w = img.width / PU * s, h = img.height / PU * s; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore(); };
        return {
          dur: 4000, stillT: 1850,
          frame(t) {
            for (const p of bits) {
              const s = (t - p.d) / p.f; if (s < 0) continue;
              if (s >= 1) { draw(p.spr, p.tx, p.ty, p.k2, p.a0 + p.a1); continue; }
              const e = 1 - (1 - s) * (1 - s), z = 1 - e;   // z: height above the board, 1 in the hand, 0 landed
              const x = p.x0 + (p.tx - p.x0) * e + Math.sin(s * 9) * p.sw * z, y = p.y0 + (p.ty - p.y0) * e - p.arc * Math.sin(Math.PI * s);
              const sc = p.k2 * (1 + 0.9 * z), a = p.a0 + p.a1 * e;
              const ga = ctx.globalAlpha; ctx.globalAlpha = ga * 0.35 * (1 - z * 0.6); draw(p.sil, x + 6 + z * 26, y + 10 + z * 46, sc * (1 + z * 0.2), a); ctx.globalAlpha = ga;
              draw(p.spr, x, y, sc, a);
            }
            for (const q of btn) {
              const s = (t - q.d) / q.dur; if (s < 0 || s > 1) continue;
              const x = q.dir > 0 ? bx - 40 + (bw + 80) * s : bx + bw + 40 - (bw + 80) * s, ph = s * q.hops, hop = Math.abs(Math.sin(Math.PI * ph)) * q.h * Math.pow(0.6, Math.floor(ph)), a = q.spin * s;
              const ga = ctx.globalAlpha; ctx.globalAlpha = ga * (0.5 - Math.min(0.3, hop / 150)); draw(q.B.sh, x + 2 + hop * 0.15, q.y + 3, K2 * (1 + hop / 200), 0); ctx.globalAlpha = ga;
              draw(q.B.c, x, q.y - hop, K2 * 1.1, a);
            }
          },
        };
      },
    },

    preview: {
      tray: () => SV('-28 -21 56 42', `<rect x="-28" y="-21" width="56" height="42" fill="${BOARDCOL}"/><rect x="-28" y="-21" width="56" height="42" fill="none" stroke="#2c323c" stroke-width="5" opacity=".5"/>`
        + `<path d="M-18 -9q4 -3 9 1M6 8q5 2 10 -2M-12 10q2 -4 6 -5M10 -12q3 3 2 7" fill="none" stroke="#f2ede4" stroke-width=".5" opacity=".7"/><path d="M-4 -2q3 1 5 -1" fill="none" stroke="${RAMP[0]}" stroke-width=".6"/>`
        + `<path d="M15 9l6 -2l-1 6l-4 1z" fill="#3a2856" opacity=".5" transform="translate(.5 1)"/><path d="M15 9l6 -2l-1 6l-4 1z" fill="${RAMP[8]}"/><path d="M-22 -15l5 -2l1 4z" fill="${RAMP[2]}"/>`
        + [[-8, 2], [3, -8], [-20, 6], [18, -3], [7, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#7b8492"/>`).join('')),
      finish: () => SV('-28 -21 56 42', `<rect x="-28" y="-21" width="56" height="42" fill="${BOARDCOL}"/>${pvHex(0, -1, 17, RAMP[2])}`),
      font: () => SV('-28 -21 56 42', `<rect x="-28" y="-21" width="56" height="42" fill="${RAMP[4]}"/><g font-family="Fredoka, sans-serif" font-weight="700" font-size="27" text-anchor="middle">`
        + `<text x="-9.4" y="10.8" fill="#14101a" opacity=".45" transform="rotate(-4 -10 0)">A</text><text x="-10" y="10" fill="${INK}" transform="rotate(-4 -10 0)">A</text>`
        + `<text x="11.6" y="10.8" fill="#14101a" opacity=".45" transform="rotate(3 11 0)">B</text><text x="11" y="10" fill="${INK}" transform="rotate(3 11 0)">B</text></g>`),
      counts: () => SV('-28 -21 56 42', `<rect x="-28" y="-21" width="56" height="42" fill="${BOARDCOL}"/>${pvHex(-10, -6, 30, RAMP[5])}<circle cx="2.5" cy="4" r="11" fill="#14101a" opacity=".4"/><circle cx="2" cy="3" r="11" fill="${CREAM}"/>`
        + `<text x="2" y="3.6" fill="#1c191f" font-family="Fredoka, sans-serif" font-weight="700" font-size="16" text-anchor="middle" dominant-baseline="central">3</text>`),
      walls: () => { let a = '', bb = ''; const pts = []; for (let x = -24; x <= 4; x += 2.5) pts.push([x, -6]); for (let y = -6; y <= 20; y += 2.5) pts.push([4, y]);
        pts.forEach(([x, y], i) => { const o = i % 2 ? 3 : 4.5; a += (a ? 'L' : 'M') + (y === -6 && x < 4 ? `${x} ${y - o}` : `${4 + o} ${y}`); bb = (y === -6 && x < 4 ? `L${x} ${y + o}` : `L${4 - o} ${y}`) + bb; });
        return SV('-28 -21 56 42', `<rect x="-28" y="-21" width="56" height="42" fill="${BOARDCOL}"/><g transform="translate(5 1)"><path d="${a}${bb}Z" fill="#14101a" opacity=".45" transform="translate(.8 1.6)"/><path d="${a}${bb}Z" fill="#2e2b31"/><path d="M-22 -6H4V18" fill="none" stroke="#77716d" stroke-width="1" stroke-dasharray="3 2.5" opacity=".6"/></g>`); },
      trail: () => { let e = ''; for (let k = 0; k < 9; k++) { const x = -22 + k * 5.6, y = 8 - k * 2.2 + Math.sin(k) * 0.8; e += `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.1" fill="#f6efe0" stroke="#c3b79e" stroke-width=".5" transform="rotate(${-22 + 58} ${x} ${y})"/>`; }
        return SV('-28 -21 56 42', `<rect x="-28" y="-21" width="56" height="42" fill="${BOARDCOL}"/><path d="M-24 10Q0 1 26 -10" fill="none" stroke="#0e0709" stroke-width="10" opacity=".35" transform="translate(1 2.5)"/><path d="M-24 10Q0 1 26 -10" fill="none" stroke="#a99d85" stroke-width="8.5" stroke-linecap="round"/>${e}`); },
      party: () => SV('-28 -21 56 42', `<rect x="-28" y="-21" width="56" height="42" fill="${BOARDCOL}"/>`
        + `<circle cx="-16" cy="-8" r="4" fill="${RAMP[0]}"/><circle cx="10" cy="10" r="3.6" fill="${RAMP[5]}"/><circle cx="18" cy="-12" r="3.2" fill="${RAMP[2]}"/>`
        + `<path d="M0 3c-6 -4 -3 -9 0 -6c3 -3 6 2 0 6z" fill="${RAMP[7]}" transform="translate(-6 8) scale(1.1)"/><path d="M2 -14l1.6 3.6l3.8 .3l-2.9 2.5l.9 3.8l-3.4 -2l-3.3 2l.9 -3.8l-2.9 -2.5l3.8 -.3z" fill="${RAMP[3]}" transform="translate(4 2)"/>`
        + `<circle cx="20" cy="4" r="5" fill="#f2ead6" stroke="rgba(0,0,0,.2)" stroke-width=".6"/><g fill="#5a3a3a"><circle cx="18.8" cy="2.8" r=".8"/><circle cx="21.2" cy="2.8" r=".8"/><circle cx="18.8" cy="5.2" r=".8"/><circle cx="21.2" cy="5.2" r=".8"/></g>`),
    },
  };
})());
