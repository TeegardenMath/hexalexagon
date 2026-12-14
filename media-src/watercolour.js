// Watercolour: transparent washes on stretched cold-press. Pigment pools at the rims, blooms where the water crept
// back, blues granulate, and the letters are reserved paper (masking fluid). Port of mockups/media/watercolour.html.
// The preview built every wash with a stack of live SVG turbulence filters; here the same filter maths runs once in
// JS (build) and each wash is a cached sprite per fill colour, so a redraw is a handful of <image>s and paths.
defMedium((() => {
  const ID = 'watercolour', P = 'm-watercolour-';
  // artists' pigments standing in for the game ramp, 1 -> 9
  const PIG = [['#d0457f', 'quinacridone rose'], ['#d8402f', 'cadmium red'], ['#c9894a', 'raw sienna'], ['#d9a94e', 'yellow ochre'], ['#6b8e3a', 'sap green'], ['#2f8a76', 'viridian'], ['#4b9bc8', 'cerulean'], ['#3a4fa8', 'ultramarine'], ['#6e4a34', 'burnt umber']];
  const PAYNES = '#2c3442', SEPIA = '#5b3a24', GRAPHITE = '#55534e', PAPER = '#f7f2e7', BASE = [247, 242, 231], KD = [0.62, 0.58, 0.66];
  const R = 47, SC = 2.5, BOX = 52, N = 260, LSC = 3, LBOX = 32, LN = 192, PXU = 1.35, NV = 3;   // sprite px per unit, box half-size; paper css px per unit; wash variants
  const S = { paperF: null, paperURL: '', tapeH: '', tapeV: '', vars: [], wash: new Map(), lets: new Map(), fontOK: false, ldx: null, ldy: null, geo: new Map(), wait: [], col: new Map() };

  // ---------- small maths ----------
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  const hash = (...a) => { let h = 2166136261; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h >>> 0; };
  const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function rgbOf(c) {   // any CSS colour -> [r,g,b] 0-255 (cached)
    if (S.col.has(c)) return S.col.get(c);
    let m = /^#([0-9a-f]{6})$/i.exec(c), v;
    if (m) { const n = parseInt(m[1], 16); v = [n >> 16, (n >> 8) & 255, n & 255]; }
    else if ((m = /^#([0-9a-f]{3})$/i.exec(c))) v = [...m[1]].map((h) => parseInt(h + h, 16));
    else { const x = cnv(1, 1).getContext('2d'); x.fillStyle = '#808080'; x.fillStyle = c; x.fillRect(0, 0, 1, 1); v = [...x.getImageData(0, 0, 1, 1).data.slice(0, 3)]; }
    S.col.set(c, v); return v;
  }
  const lumOf = (c) => { const v = rgbOf(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722; };
  // pigments that granulate: the greens, blues and violets (as in the preview, where terre verte → violet settle into the tooth)
  const granulates = (c) => { const [r, g, b] = rgbOf(c).map((x) => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 0.2 || mx < 0.08) return false; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; return h > 85 && h < 330; };

  // Perlin gradient noise, the same family feTurbulence uses, so the preview's thresholds carry over
  function noise(seed) {
    const r = rng(seed), p = [...Array(256).keys()], perm = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    return (x, y) => {
      const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, xi = X & 255, yi = Y & 255, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const a = perm[perm[xi] + yi], b = perm[perm[xi + 1] + yi], c = perm[perm[xi] + yi + 1], d = perm[perm[xi + 1] + yi + 1];
      const n0 = gx[a] * fx + gy[a] * fy, n1 = gx[b] * (fx - 1) + gy[b] * fy, n2 = gx[c] * fx + gy[c] * (fy - 1), n3 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
      const s = n0 + (n1 - n0) * u; return s + (n2 + (n3 - n2) * u - s) * v;
    };
  }
  const fbm = (n, x, y, f, o) => { let s = 0, a = 1; for (let i = 0; i < o; i++) { s += n(x * f, y * f) * a; f *= 2; a *= 0.5; } return (s + 1) / 2; };
  const turb = (n, x, y, f, o) => { let s = 0, a = 1; for (let i = 0; i < o; i++) { s += Math.abs(n(x * f, y * f)) * a; f *= 2; a *= 0.5; } return s; };
  // gaussian blur of a float field: three box passes
  function blur(src, w, h, sigma) {
    const n = 3, wi = Math.floor(Math.sqrt((12 * sigma * sigma) / n + 1)), wl = wi % 2 ? wi : wi - 1, wu = wl + 2, m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
    let a = Float32Array.from(src), b = new Float32Array(src.length);
    for (let k = 0; k < n; k++) { const r = ((k < m ? wl : wu) - 1) / 2; box(a, b, w, h, r, 1, w); box(b, a, h, w, r, w, 1); }
    return a;
  }
  function box(s, d, w, h, r, st, line) {   // 1-D running mean along lines of length w (stride st), h lines (line stride)
    const iarr = 1 / (r + r + 1);
    for (let l = 0; l < h; l++) {
      const o = l * line, fv = s[o]; let acc = (r + 1) * fv;
      for (let j = 0; j < r; j++) acc += s[o + Math.min(j, w - 1) * st];
      for (let j = 0; j < w; j++) { acc += s[o + Math.min(j + r, w - 1) * st] - (j - r - 1 >= 0 ? s[o + (j - r - 1) * st] : fv); d[o + j * st] = acc * iarr; }
    }
  }

  // ---------- shapes (as in the preview) ----------
  // a wobbly hexagon the way a brush lays it: rounded corners, uneven sides
  function washPath(cx, cy, r, rnd) {
    const n = 54, Q = [], ph = rnd() * 6.28, ph2 = rnd() * 6.28;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 - Math.PI / 6, seg = ((a + Math.PI / 6) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6;
      let rr = r * Math.cos(Math.PI / 6) / Math.cos(seg);
      rr = Math.min(rr, r * 0.955) + Math.sin(a * 3 + ph) * 0.9 + Math.sin(a * 7 + ph2) * 0.6 + (rnd() - 0.5) * 0.9;
      Q.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    }
    let d = '';
    for (let k = 0; k < n; k++) { const p = Q[k], q = Q[(k + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; d += (k ? ' Q' : 'M' + f1((Q[n - 1][0] + p[0]) / 2) + ',' + f1((Q[n - 1][1] + p[1]) / 2) + ' Q') + f1(p[0]) + ',' + f1(p[1]) + ' ' + f1(m[0]) + ',' + f1(m[1]); }
    return d + 'Z';
  }
  // a brush loop round a tile: one tapered stroke that overlaps where it started
  function loopPath(cx, cy, r, rnd) {
    const n = 64, a0 = rnd() * 6.28, span = Math.PI * 2 + 0.7, C = [];
    for (let k = 0; k <= n; k++) {
      const s = k / n, a = a0 + span * s, seg = (((a + Math.PI / 6) % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6;
      const rr = Math.min(r * Math.cos(Math.PI / 6) / Math.cos(seg), r * 0.96) + s * 2.2 - 1.1 + Math.sin(a * 5 + a0) * 0.5;
      C.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a), 0.5 + 2.6 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.15)), 0.6)]);
    }
    const L = [], Rr = [];
    for (let k = 0; k <= n; k++) { const p = C[Math.max(0, k - 1)], q = C[Math.min(n, k + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, [x, y, w] = C[k]; L.push([x - dy / l * w, y + dx / l * w]); Rr.push([x + dy / l * w, y - dx / l * w]); }
    const sheen = 'M' + C.slice(8, 40).map(([x, y]) => f1(x - 0.7) + ',' + f1(y - 0.8)).join('L');
    return { d: 'M' + L.concat(Rr.reverse()).map((p) => f1(p[0]) + ',' + f1(p[1])).join('L') + 'Z', sheen };
  }
  // the pencil underdrawing: six ruled-ish lines that overshoot the corners
  function pencilPath(cx, cy, r, rnd) {
    const C = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + r * Math.cos(a) + (rnd() - 0.5) * 2.2, cy + r * Math.sin(a) + (rnd() - 0.5) * 2.2]; });
    let d = '';
    for (let k = 0; k < 6; k++) {
      const a = C[k], b = C[(k + 1) % 6], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), e1 = (1 + rnd() * 4) / L, e2 = (1 + rnd() * 4) / L;
      d += `M${f1(a[0] - dx * e1)},${f1(a[1] - dy * e1)}L${f1(b[0] + dx * e2)},${f1(b[1] + dy * e2)}`;
    }
    return d;
  }
  // per-tile geometry, cached: pencil lines and the selection loop are relative to the centre, so rotation reuses them
  function geo(i) {
    let G = S.geo.get(i); if (G) return G;
    const r1 = rng(hash(ID, 'pen', i)), r2 = rng(hash(ID, 'loop', i)), h = hash(ID, 'var', i);
    G = { pen: pencilPath(0, 0, R + 0.5, r1), loop: loopPath(0, 0, R - 5, r2), v: h % NV, flip: (h >> 5) & 1 };
    S.geo.set(i, G); return G;
  }

  // ---------- cold-press paper: periodic value noise -> height map -> raking light from the top left ----------
  function paper(size, seed, base, keepF) {
    const rnd = rng(seed), layer = (cell) => { const n = size / cell, g = Float32Array.from({ length: n * n }, rnd); return (px, py) => { const fx = px / cell, fy = py / cell, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), i0 = (y0 % n) * n, i1 = ((y0 + 1) % n) * n, a = g[i0 + x0 % n], b = g[i0 + (x0 + 1) % n], c = g[i1 + x0 % n], d = g[i1 + (x0 + 1) % n]; return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; }; };
    const L = [[2, 0.3], [4, 0.36], [8, 0.22], [32, 0.12]].map(([c, w]) => [layer(c), w]);
    const h = new Float32Array(size * size), F = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let v = 0; for (const [f, w] of L) v += f(x, y) * w; h[y * size + x] = v; }
    const cv = cnv(size, size), cx = cv.getContext('2d'), im = cx.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, up = h[((y + size - 1) % size) * size + (x + size - 1) % size], s = (h[i] - up) * 2.6, f = 1 + s * 0.2 + (h[i] - 0.5) * 0.05 + (rnd() - 0.5) * 0.014;
      F[i] = f; im.data[i * 4] = base[0] * f; im.data[i * 4 + 1] = base[1] * f; im.data[i * 4 + 2] = base[2] * f; im.data[i * 4 + 3] = 255;
    }
    cx.putImageData(im, 0, 0);
    return keepF ? { F, cv } : { cv };
  }
  // gummed kraft tape: a strip of brown paper with deckled long edges, slightly see-through
  function tape(horiz, seed) {
    const Lg = 384, T = 30, k = paper(192, seed, [214, 186, 146]).cv, cv = horiz ? cnv(Lg, T) : cnv(T, Lg), c = cv.getContext('2d'), rnd = rng(seed + 7);
    if (!horiz) { c.translate(T, 0); c.rotate(Math.PI / 2); }
    c.beginPath(); c.moveTo(0, 3); for (let x = 0; x <= Lg; x += 6) c.lineTo(x, 2 + rnd() * 2.6 + Math.sin(x * 0.11 + seed) * 0.5); for (let x = Lg; x >= 0; x -= 6) c.lineTo(x, T - 2 - rnd() * 2.6 + Math.sin(x * 0.09 + seed) * 0.5); c.closePath(); c.clip();
    c.globalAlpha = 0.84; c.drawImage(k, 0, 0); c.drawImage(k, 192, 0); c.globalAlpha = 1;
    const g = c.createLinearGradient(0, 0, 0, T); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(120,80,40,.12)'); c.fillStyle = g; c.fillRect(0, 0, Lg, T);
    return cv.toDataURL();
  }

  // ---------- the wash: the preview's wc-wash / wc-wash-g filter, computed once per variant ----------
  // Everything in the filter is linear in the fill colour F, so each variant stores per-pixel coefficients and a
  // fill is coloured in one pass: rgb = paper * (F*(c1 + kd*c2) + c3 + kd*c4), alpha al.
  let NZ = null;
  const nz = () => NZ || (NZ = { dR: noise(4), dB: noise(5), blob: noise(17), thin: noise(30), gr: noise(12), gc: noise(40) });
  function variant(v) {
    if (S.vars[v]) return S.vars[v];
    const Z = nz(), rnd = rng(hash(ID, 'wash', v)), d = washPath(0, 0, R, rnd);
    const ca = rnd() * 6.28, dd = 10 + rnd() * 16, ex = Math.cos(ca) * dd, ey = Math.sin(ca) * dd, rx = 20 + rnd() * 10, ry = 15 + rnd() * 10, th = Math.round(rnd() * 180) * Math.PI / 180;
    const ox = 137 + v * 911.3, oy = 59 + v * 577.7, pox = Math.floor(rnd() * 384), poy = Math.floor(rnd() * 384);
    const cv = cnv(N, N), c = cv.getContext('2d'); c.setTransform(SC, 0, 0, SC, N / 2, N / 2); c.fillStyle = '#fff'; c.fill(new Path2D(d));
    const sa = c.getImageData(0, 0, N, N).data, NN = N * N, ct = Math.cos(th), sn = Math.sin(th);
    const A0 = new Float32Array(NN), U0 = new Float32Array(NN), V0 = new Float32Array(NN);
    const fd = 0.36 * R * R + 4 * R * R;
    for (let py = 0, i = 0; py < N; py++) for (let px = 0; px < N; px++, i++) {
      const x = (px + 0.5) / SC - BOX, y = (py + 0.5) / SC - BOX;
      let A = sa[i * 4 + 3] / 255, U = A;
      // wet-in-wet: a drop of stronger pigment charged into the damp wash (radial gradient on a rotated ellipse)
      const xr = x * ct + y * sn, yr = -x * sn + y * ct, q = Math.hypot((xr - ex) / rx, (yr - ey) / ry);
      if (q < 1) { let cA, kc; if (q < 0.5) { const u = q / 0.5; cA = 0.8 - 0.45 * u; kc = 0.72 + 0.08 * u; } else { const u = (q - 0.5) / 0.5; cA = 0.35 * (1 - u); kc = 0.8 + 0.2 * u; } U = kc * cA + U * (1 - cA); A = cA + A * (1 - cA); }
      // the wash thins towards the lower right
      const tf = ((x + R) * 0.6 * R + (y + R) * 2 * R) / fd, fa = (tf <= 0.55 ? 0 : Math.min(1, (tf - 0.55) / 0.45) * 0.32) * A;
      U *= 1 - fa; A = fa + A * (1 - fa);
      A0[i] = A; U0[i] = U; V0[i] = fa;
    }
    // feDisplacementMap: scale 4.5, fractal noise 0.05 x3, R and B channels
    const A = new Float32Array(NN), U = new Float32Array(NN), V = new Float32Array(NN);
    for (let py = 0, i = 0; py < N; py++) for (let px = 0; px < N; px++, i++) {
      const x = (px + 0.5) / SC - BOX + ox, y = (py + 0.5) / SC - BOX + oy;
      let sx = px + 4.5 * (fbm(Z.dR, x, y, 0.05, 3) - 0.5) * SC, sy = py + 4.5 * (fbm(Z.dB, x, y, 0.05, 3) - 0.5) * SC;
      if (sx < 0) sx = 0; if (sy < 0) sy = 0; if (sx > N - 1.001) sx = N - 1.001; if (sy > N - 1.001) sy = N - 1.001;
      const x0 = sx | 0, y0 = sy | 0, tx = sx - x0, ty = sy - y0, j = y0 * N + x0, w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      A[i] = A0[j] * w00 + A0[j + 1] * w10 + A0[j + N] * w01 + A0[j + N + 1] * w11;
      U[i] = U0[j] * w00 + U0[j + 1] * w10 + U0[j + N] * w01 + U0[j + N + 1] * w11;
      V[i] = V0[j] * w00 + V0[j + 1] * w10 + V0[j + N] * w01 + V0[j + N + 1] * w11;
    }
    const Ab = blur(A, N, N, 2.2 * SC), blob = new Float32Array(NN), thin = new Float32Array(NN), gran = new Float32Array(NN);
    for (let py = 0, i = 0; py < N; py++) for (let px = 0; px < N; px++, i++) {
      const x = (px + 0.5) / SC - BOX + ox, y = (py + 0.5) / SC - BOX + oy;
      if (A[i] < 0.002) continue;
      blob[i] = cl(9 * fbm(Z.blob, x, y, 0.024, 4) - 5.1);
      thin[i] = cl(1.25 - 2.4 * fbm(Z.thin, x, y, 0.011, 2));
      const gA = cl(3.2 * turb(Z.gr, x, y, 0.7, 2) - 0.95), cA = cl(3.5 * fbm(Z.gc, x, y, 0.09, 2) - 1.3);
      gran[i] = cl(1.6 * gA * cA);
    }
    const blobB = blur(blob, N, N, 1.1 * SC);
    const mkSet = () => ({ c1: new Float32Array(NN), c2: new Float32Array(NN), c3: new Float32Array(NN), c4: new Float32Array(NN), al: new Float32Array(NN) });
    const sets = [mkSet(), mkSet()];
    for (let py = 0, i = 0; py < N; py++) for (let px = 0; px < N; px++, i++) {
      const Aw = A[i]; if (Aw < 0.002) continue;
      const u = U[i], vv = V[i], rg = cl(1.9 * (Aw - Ab[i])), fr = cl(blobB[i] * (1 - blob[i])), pf = S.paperF[((Math.floor((py / SC) * PXU) + poy) % 384) * 384 + (Math.floor((px / SC) * PXU) + pox) % 384];
      for (let s = 0; s < 2; s++) {
        let a1 = u, a2 = 0, b1 = vv, b2 = 0, al = Aw, t;
        t = 0.28 * thin[i] * Aw; a1 *= 1 - t; a2 *= 1 - t; b1 = t + b1 * (1 - t); b2 *= 1 - t; al = t + al * (1 - t);           // thin2: paler patches
        t = 0.5 * blob[i] * Aw; a1 *= 1 - t; a2 *= 1 - t; b1 = t + b1 * (1 - t); b2 *= 1 - t; al = t + al * (1 - t);             // pale: blooms
        if (s) { const g = gran[i], aL = 0.5 * Aw * g, k = 0.45 * g; a1 *= 1 - aL; a2 = k * u + a2 * (1 - aL); b1 *= 1 - aL; b2 = k * vv + b2 * (1 - aL); al = aL + al * (1 - aL); }   // granulation
        for (const k of [fr, rg]) { const aL = Aw * k; a1 *= 1 - aL; a2 = k * u + a2 * (1 - aL); b1 *= 1 - aL; b2 = k * vv + b2 * (1 - aL); al = aL + al * (1 - aL); }   // bloom fringe, pooled rim
        const o = sets[s], inv = pf / al; o.c1[i] = a1 * inv; o.c2[i] = a2 * inv; o.c3[i] = b1 * inv; o.c4[i] = b2 * inv; o.al[i] = al;
      }
    }
    return (S.vars[v] = sets);
  }
  const webp = (cv) => { const u = cv.toDataURL('image/webp', 0.9); return u.startsWith('data:image/webp') ? u : cv.toDataURL(); };
  function washURL(fill, v) {
    const key = fill + '|' + v; let u = S.wash.get(key); if (u) return u;
    const set = variant(v)[granulates(fill) ? 1 : 0], [r, g, b] = rgbOf(fill).map((x) => x / 255);
    const cv = cnv(N, N), c = cv.getContext('2d'), im = c.createImageData(N, N), D = im.data, { c1, c2, c3, c4, al } = set;
    for (let i = 0, j = 0; i < N * N; i++, j += 4) {
      const a = al[i]; if (a < 0.003) continue;
      D[j] = BASE[0] * (r * (c1[i] + KD[0] * c2[i]) + c3[i] + KD[0] * c4[i]);
      D[j + 1] = BASE[1] * (g * (c1[i] + KD[1] * c2[i]) + c3[i] + KD[1] * c4[i]);
      D[j + 2] = BASE[2] * (b * (c1[i] + KD[2] * c2[i]) + c3[i] + KD[2] * c4[i]);
      D[j + 3] = a * 255;
    }
    c.putImageData(im, 0, 0); u = webp(cv); S.wash.set(key, u); return u;
  }

  // ---------- letters: masking-fluid reserves, baked per letter once the font is in ----------
  function fontReady() {
    if (S.fontOK) return true;
    try { if (document.fonts.check('700 40px Fredoka') && [...document.fonts].some((f) => /Fredoka/.test(f.family) && f.status === 'loaded')) S.fontOK = true; } catch (e) {}
    return S.fontOK;
  }
  function letterDisp() {
    if (S.ldx) return; const Z = nz(), n = LN * LN; S.ldx = new Float32Array(n); S.ldy = new Float32Array(n);
    for (let py = 0, i = 0; py < LN; py++) for (let px = 0; px < LN; px++, i++) { const x = px / LSC + 401, y = py / LSC + 233; S.ldx[i] = 4.5 * (fbm(Z.dR, x, y, 0.05, 3) - 0.5) * LSC; S.ldy[i] = 4.5 * (fbm(Z.dB, x, y, 0.05, 3) - 0.5) * LSC; }
  }
  function letterURL(ch, painted) {
    const key = ch + (painted ? '|d' : '|p'); let u = S.lets.get(key); if (u) return u;
    if (!fontReady()) return null;
    letterDisp();
    const cv = cnv(LN, LN), c = cv.getContext('2d'); c.font = `700 ${40 * LSC}px Fredoka`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000'; c.fillText(ch, LN / 2, LN / 2 + 1.5 * LSC);
    const src = c.getImageData(0, 0, LN, LN).data, n = LN * LN, L0 = new Float32Array(n), L = new Float32Array(n);
    for (let i = 0; i < n; i++) L0[i] = src[i * 4 + 3] / 255;
    for (let py = 0, i = 0; py < LN; py++) for (let px = 0; px < LN; px++, i++) {
      let sx = px + S.ldx[i], sy = py + S.ldy[i]; if (sx < 0) sx = 0; if (sy < 0) sy = 0; if (sx > LN - 1.001) sx = LN - 1.001; if (sy > LN - 1.001) sy = LN - 1.001;
      const x0 = sx | 0, y0 = sy | 0, tx = sx - x0, ty = sy - y0, j = y0 * LN + x0;
      L[i] = L0[j] * (1 - tx) * (1 - ty) + L0[j + 1] * tx * (1 - ty) + L0[j + LN] * (1 - tx) * ty + L0[j + LN + 1] * tx * ty;
    }
    const Lb = blur(L, LN, LN, (painted ? 1.6 : 2.2) * LSC), im = c.createImageData(LN, LN), D = im.data, pk = rgbOf(PAYNES);
    for (let py = 0, i = 0; py < LN; py++) for (let px = 0; px < LN; px++, i++) {
      const l = L[i], j = i * 4;
      if (painted) {   // light tiles: the letter painted in Payne's grey, pooled darker at its edges
        if (l < 0.003) continue; const ring = cl(2.2 * (l - Lb[i])), k = 1 - 0.42 * ring;
        D[j] = pk[0] * k; D[j + 1] = pk[1] * k; D[j + 2] = pk[2] * k; D[j + 3] = 255 * l * (0.76 + 0.24 * ring);
      } else {         // reserved paper, with the wash's pigment pooled hard against it (a darkening rim outside)
        const rim = 0.4 * cl(1.9 * (Lb[i] - l)), a = l + rim * (1 - l); if (a < 0.003) continue;
        const pf = S.paperF[((Math.floor(py / LSC * PXU) + 97) % 384) * 384 + (Math.floor(px / LSC * PXU) + 211) % 384] * l / a;
        D[j] = BASE[0] * pf; D[j + 1] = BASE[1] * pf; D[j + 2] = BASE[2] * pf; D[j + 3] = 255 * a;
      }
    }
    c.putImageData(im, 0, 0); u = cv.toDataURL(); S.lets.set(key, u); return u;
  }
  // until the font arrives: a vector stand-in, swapped for the sprite in place once it loads
  function waitFont() {
    if (S.waiting) return; S.waiting = true;
    const swap = () => {
      if (!fontReady()) return false;
      const w = S.wait; S.wait = []; S.waiting = false;
      for (const [el, ch, pd] of w) {
        if (!el.isConnected) continue; const u = letterURL(ch, pd); if (!u) continue;
        const im = document.createElementNS('http://www.w3.org/2000/svg', 'image');
        for (const k of ['x', 'y', 'width', 'height']) im.setAttribute(k, el.dataset[k]);
        im.setAttribute('href', u); im.setAttribute('class', 'upright'); el.replaceWith(im);
      }
      return true;
    };
    const poll = () => { let n = 0; const iv = setInterval(() => { if (swap() || ++n > 50) { clearInterval(iv); S.waiting = false; } }, 400); };
    try { document.fonts.load('700 40px Fredoka').then(() => { if (!swap()) poll(); }, poll); } catch (e) { poll(); }
  }

  // ---------- brush ribbons for walls ----------
  // the run's centreline with each bend rounded off (r 6), sampled every unit
  function centreline(P) {
    const out = [], push = (x, y) => { const l = out[out.length - 1]; if (!l || Math.hypot(x - l[0], y - l[1]) > 0.05) out.push([x, y]); };
    const seg = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L)); for (let k = 0; k <= n; k++) push(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); };
    let cur = P[0];
    for (let k = 1; k < P.length - 1; k++) {
      const A = P[k - 1], B = P[k], C = P[k + 1], la = Math.hypot(B[0] - A[0], B[1] - A[1]), lb = Math.hypot(C[0] - B[0], C[1] - B[1]);
      const ua = [(B[0] - A[0]) / la, (B[1] - A[1]) / la], ub = [(C[0] - B[0]) / lb, (C[1] - B[1]) / lb], ang = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1])));
      const td = Math.min(6 * Math.tan(ang / 2), la / 2 - 0.5, lb / 2 - 0.5);
      if (td < 0.2) continue;
      const p0 = [B[0] - ua[0] * td, B[1] - ua[1] * td], p1 = [B[0] + ub[0] * td, B[1] + ub[1] * td];
      seg(cur, p0); for (let s = 1; s <= 8; s++) { const t = s / 8, m = 1 - t; push(m * m * p0[0] + 2 * m * t * B[0] + t * t * p1[0], m * m * p0[1] + 2 * m * t * B[1] + t * t * p1[1]); }
      cur = p1;
    }
    seg(cur, P[P.length - 1]);
    const s = [0]; for (let k = 1; k < out.length; k++) s.push(s[k - 1] + Math.hypot(out[k][0] - out[k - 1][0], out[k][1] - out[k - 1][1]));
    const nrm = out.map((_, k) => { const a = out[Math.max(0, k - 1)], b = out[Math.min(out.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
    return { C: out, s, nrm, L: s[s.length - 1] };
  }

  // ---------- the module ----------
  const M = {
    id: ID,
    name: 'Watercolour',
    blurb: 'Transparent washes on stretched cold-press; the letters are bare paper, masked out before the paint went down.',
    fonts: ['Fredoka:wght@700', 'Caveat:wght@700'],
    ramp: PIG.map((p) => p[0]),
    names: { palette: 'Pigment Pans', tray: 'Cold-Press Sheet', finish: 'Wet Wash', font: 'Masking Fluid', counts: 'Pencil Notes', walls: 'Dry Brush', trail: 'Sepia Stroke', party: 'Brush Flick' },

    build(H) {
      const p = paper(384, 7, BASE, true); S.paperF = p.F; S.paperURL = p.cv.toDataURL();
      S.tapeH = tape(true, 40); S.tapeV = tape(false, 42);
      for (let v = 0; v < NV; v++) variant(v);
      for (const f of this.ramp) for (let v = 0; v < NV; v++) washURL(f, v);   // pre-colour our own pigments
      letterDisp();
    },
    defs() {},

    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t, H) {   // a ghost of a wash lifted off, and the pencil lines left behind
        const mk = H.mk, G = geo(t.i), at = { href: washURL('#e2d9c7', G.v), x: t.x - BOX, y: t.y - BOX, width: 2 * BOX, height: 2 * BOX, opacity: 0.32, preserveAspectRatio: 'none' };
        if (S.paperF) g.append(mk('image', at));
        g.append(mk('path', { d: G.pen, transform: `translate(${t.x} ${t.y})`, fill: 'none', stroke: GRAPHITE, 'stroke-width': 0.75, opacity: 0.6, 'stroke-linecap': 'round' }));
      },
      light: true,
      apply(el) {
        const t = 'clamp(15px, 4.3%, 27px)';
        el.style.backgroundColor = PAPER;
        el.style.backgroundImage = `url(${S.tapeH}), url(${S.tapeH}), url(${S.tapeV}), url(${S.tapeV}), linear-gradient(160deg, rgba(255,255,255,.18), rgba(255,255,255,0) 40%, rgba(90,70,40,.06)), url(${S.paperURL})`;
        el.style.backgroundSize = `auto ${t}, auto ${t}, ${t} auto, ${t} auto, 100% 100%, 384px 384px`;
        el.style.backgroundRepeat = 'repeat-x, repeat-x, repeat-y, repeat-y, no-repeat, repeat';
        el.style.backgroundPosition = '0 0, 37px 100%, 0 0, 100% 53px, 0 0, 0 0';
        el.style.borderRadius = '3px';
        el.style.boxShadow = '0 2px 2px rgba(40,32,20,.25), 0 10px 18px rgba(40,32,20,.18)';
        el.style.color = '#3a352c';
      },
    },

    finish: {
      tile(g, t, H) {
        const mk = H.mk, G = geo(t.i), u = washURL(t.fill, G.v);
        const at = { href: u, x: t.x - BOX, y: t.y - BOX, width: 2 * BOX, height: 2 * BOX, preserveAspectRatio: 'none' };
        if (G.flip) at.transform = `matrix(-1 0 0 1 ${f1(2 * t.x)} 0)`;
        g.append(mk('image', at));
        // pencil underdrawing, showing through the transparent wash
        g.append(mk('path', { d: G.pen, transform: `translate(${t.x} ${t.y})`, fill: 'none', stroke: GRAPHITE, 'stroke-width': 0.75, opacity: 0.55, 'stroke-linecap': 'round' }));
        if (t.sel) {   // a quick brushed loop of wet sepia (Chinese white on the darkest washes)
          const dk = lumOf(t.fill) < 0.07, gg = mk('g', { transform: `translate(${t.x} ${t.y})` });
          gg.append(mk('path', { d: G.loop.d, fill: dk ? '#efe8da' : SEPIA, 'fill-opacity': dk ? 0.85 : 0.74, stroke: dk ? '#fffaf0' : '#3a2416', 'stroke-width': 0.9, 'stroke-opacity': 0.8, 'stroke-linejoin': 'round' }));
          gg.append(mk('path', { d: G.loop.sheen, fill: 'none', stroke: '#f6e9d2', 'stroke-width': 0.7, opacity: dk ? 0 : 0.45, 'stroke-linecap': 'round' }));
          g.append(gg);
        }
      },
      ink() { return null; },
    },

    font: {
      letter(g, t, H) {
        const mk = H.mk, ch = t.letter || '?', painted = lumOf(t.bg || t.fill) > 0.58, u = letterURL(ch, painted);
        const box = { x: t.x - LBOX, y: t.y - 5 - LBOX, width: 2 * LBOX, height: 2 * LBOX };
        if (u) { g.append(mk('image', Object.assign({ href: u, class: 'upright' }, box))); return; }
        const e = mk('text', { x: t.x, y: t.y - 5, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'Fredoka, system-ui, sans-serif', 'font-weight': 700, 'font-size': 40, fill: painted ? PAYNES : PAPER, 'fill-opacity': painted ? 0.85 : 1, stroke: painted ? 'none' : 'rgba(20,16,30,.28)', 'stroke-width': 3, 'paint-order': 'stroke', 'stroke-linejoin': 'round' });
        e.textContent = ch; for (const k in box) e.dataset[k] = box[k]; g.append(e); S.wait.push([e, ch, painted]); waitFont();
      },
    },

    counts: {
      count(g, t, H) {   // pencilled into the wash in soft graphite, the way a painter notes a mix
        const dk = lumOf(t.bg || t.fill) < 0.1;
        const e = H.mk('text', { x: t.x, y: t.y + 32, 'text-anchor': 'middle', 'font-family': 'Caveat, cursive', 'font-weight': 700, 'font-size': 24, fill: dk ? '#f3eee2' : '#222328', 'letter-spacing': -1 });
        e.textContent = t.n; g.append(e);
      },
    },

    walls: {
      // one dry-brush stroke of Payne's grey along the whole run: overlapping bristle tracks that break up where the
      // brush runs dry, darker where pigment pooled at the edges, a little thinner and paler towards the tail
      wall(g, pts, H) {
        const mk = H.mk; let Pt = []; for (let i = 0; i + 1 < pts.length; i += 2) Pt.push([pts[i], pts[i + 1]]);
        const ends = [Pt[0], Pt[Pt.length - 1]].map((p) => p[0].toFixed(0) + ',' + p[1].toFixed(0)).sort(), rnd = rng(hash(ID, 'wall', ends[0], ends[1], Pt.length));
        if (rnd() < 0.5) Pt.reverse();
        const ext = (a, b, e) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + (a[0] - b[0]) / l * e, a[1] + (a[1] - b[1]) / l * e]; };
        Pt[0] = ext(Pt[0], Pt[1], 6); Pt[Pt.length - 1] = ext(Pt[Pt.length - 1], Pt[Pt.length - 2], 6);
        const { C, s, nrm, L } = centreline(Pt), tail = Math.min(34, 0.55 * L), ph = rnd() * 6, nC = C.length;
        const hw = (d) => { const u = cl((d - (L - tail)) / tail); return 5.6 * (d < 5 ? 0.75 + 0.05 * d : 1) * (1.02 - 0.35 * Math.pow(u, 2.2)) + Math.sin(d * 0.09 + ph) * 0.25; };
        const dry = (d) => Math.max(cl((d - (L - tail)) / tail), 0.12 * d / L);
        const jit = (amp) => { const a = Float32Array.from({ length: nC }, () => (rnd() - 0.5) * amp), b = new Float32Array(nC); for (let k = 0; k < nC; k++) b[k] = (a[Math.max(0, k - 1)] + a[k] * 2 + a[Math.min(nC - 1, k + 1)]) / 4; return b; };
        const line = (o, J, a0, a1) => { let d = ''; for (let k = 0; k < nC; k++) { if (s[k] < a0 || s[k] > a1) continue; const w = o * 0.86 * hw(s[k]) + J[k]; d += (d ? 'L' : 'M') + f1(C[k][0] + nrm[k][0] * w) + ',' + f1(C[k][1] + nrm[k][1] * w); } return d; };
        const mid = line(0, new Float32Array(nC), 0, L);
        // on a dark tray the stroke goes down on a strip of the same paper, so it still reads between dark tiles
        const tr = typeof document !== 'undefined' && document.querySelector('.tray');
        if (tr && !tr.classList.contains('lighttray')) g.append(mk('path', { d: mid, fill: 'none', stroke: PAPER, 'stroke-width': 16, opacity: 0.85, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        // body: a soft core so the stroke reads solid, then bristles over it
        g.append(mk('path', { d: line(0, new Float32Array(nC), 1, L - tail * 0.45), fill: 'none', stroke: '#283040', 'stroke-width': 8, opacity: 0.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        const nb = 9;
        for (let j = 0; j < nb; j++) {
          const o = -1 + 2 * j / (nb - 1), edge = j === 0 || j === nb - 1, a0 = 4.4 * (1 - Math.sqrt(1 - 0.74 * o * o)) + rnd() * 1.2, a1 = L - rnd() * (2 + 7 * Math.abs(o));
          const d = line(o, jit(edge ? 1.5 : 0.7), a0, a1);
          // dash pattern along the bristle: long wet runs, short dry skips, more of them towards the tail and at the edges
          const da = []; let pos = 0, run = 0;
          while (pos < a1 - a0) {
            const dr = dry(a0 + pos), seg = (dr > 0.35 ? 2 + rnd() * 7 : 6 + rnd() * 24) * (edge ? 0.7 : 1);
            run += seg; pos += seg;
            if (rnd() < (edge ? 0.3 + 0.5 * dr : 0.1 + 0.75 * dr)) { const gp = 0.6 + rnd() * (0.8 + 3 * dr); da.push(f1(run), f1(gp)); pos += gp; run = 0; }
          }
          const at = { d, fill: 'none', stroke: edge ? '#181c25' : PAYNES, 'stroke-width': edge ? 1.8 : 2.5, opacity: edge ? 0.85 : 0.62, 'stroke-linejoin': 'round' };
          if (da.length) at['stroke-dasharray'] = da.join(' ');
          g.append(mk('path', at));
        }
      },
    },

    trail: {
      // a wet sepia stroke, still glistening, through each tile centre, resting in a bead at the brush end. It is a
      // transparent glaze (multiply), so a letter under it keeps its contrast with the wash around it.
      trail(g, pts, H) {
        const mk = H.mk, rnd = rng(77);
        let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
        for (let k = 1; k < pts.length; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k], mx = (x0 + x1) / 2 + (rnd() - 0.5) * 6, my = (y0 + y1) / 2 + (rnd() - 0.5) * 6; d += ` Q${f1(mx)},${f1(my)} ${f1(x1)},${f1(y1)}`; }
        const e = pts[pts.length - 1], rd = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
        g.append(mk('path', Object.assign({ d, stroke: PAPER, 'stroke-width': 15, opacity: 0.28 }, rd)));   // the damp halo a wet stroke lifts (keeps it visible on dark tiles)
        const gg = mk('g', { opacity: 0.78, style: 'mix-blend-mode:multiply' });
        gg.append(mk('path', Object.assign({ d, stroke: '#52321c', 'stroke-width': 11.5 }, rd)));   // pigment pooled at both edges
        gg.append(mk('path', Object.assign({ d, stroke: '#8f6a4b', 'stroke-width': 7.4 }, rd)));    // the lighter glaze between
        gg.append(mk('circle', { cx: e[0], cy: e[1], r: 7.6, fill: '#52321c' })); gg.append(mk('circle', { cx: e[0], cy: e[1], r: 5.2, fill: '#8f6a4b' }));
        g.append(gg);
        g.append(mk('path', Object.assign({ d, stroke: '#f7ecd8', 'stroke-width': 1.6, opacity: 0.38, transform: 'translate(-1.3 -1.6)', 'stroke-dasharray': '26 9 34 12 14 8' }, rd)));   // wet sheen
        g.append(mk('ellipse', { cx: e[0] - 2.4, cy: e[1] - 2.6, rx: 2.2, ry: 1.3, fill: '#f7ecd8', opacity: 0.5, transform: `rotate(-35 ${f1(e[0] - 2.4)} ${f1(e[1] - 2.6)})` }));
      },
    },

    party: {
      // the brush is flicked: sprays of every pigment spatter the sheet and bloom where they land
      start(ctx, W, Ht, cx, cy, H, info) {
        const ramp = (info && info.ramp && info.ramp.length ? info.ramp : M.ramp), bb = info && info.board, sz = bb ? Math.max(260, Math.min(bb.width, bb.height)) : Math.min(W, Ht) * 0.8, sc = sz / 460;
        const rnd = Math.random, drops = [];
        const flicks = [[-0.62, 0.55, -0.42, 0], [0.6, 0.5, -2.65, 240], [-0.25, -0.62, 1.1, 480], [0.62, -0.45, 2.45, 700]];   // origin (board fractions), direction, start
        for (const [fx, fy, dir, t0] of flicks) {
          const ox = cx + fx * sz, oy = cy + fy * sz;
          for (let k = 0; k < 95; k++) {
            const a = dir + (rnd() - 0.5) * 0.85, dist = sz * (0.12 + Math.pow(rnd(), 0.75) * 1.0), big = rnd() < 0.2;
            const r = Math.max(1, (big ? 12 - dist / sz * 5 : 2.8) * (0.4 + rnd() * 0.8)) * sc * 1.3;
            const shp = [rnd() * 6, rnd() * 6, rnd() * 6], c = ramp[(k + Math.floor(t0 / 9)) % ramp.length];
            drops.push({ ox, oy, a, dist, r, big, shp, c, t0: t0 + rnd() * 90, tf: 160 + dist / sz * 380, el: 1 + dist / sz * 0.7, sat: big ? Array.from({ length: 4 + Math.floor(rnd() * 5) }, () => [rnd() * 6.28, 1.3 + rnd() * 1.6, 0.12 + rnd() * 0.2]) : null });
          }
        }
        const blot = (x, y, r, el, rot, shp) => {
          ctx.beginPath();
          for (let k = 0; k <= 20; k++) { const a = k / 20 * 6.283, rr = r * (1 + 0.16 * Math.sin(2 * a + shp[0]) + 0.09 * Math.sin(3 * a + shp[1]) + 0.05 * Math.sin(6 * a + shp[2])), px = rr * Math.cos(a) * el, py = rr * Math.sin(a), cs = Math.cos(rot), sn = Math.sin(rot); const X = x + px * cs - py * sn, Y = y + px * sn + py * cs; if (k) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
          ctx.closePath();
        };
        return {
          dur: 3800, stillT: 1500,
          frame(t, k, fade) {
            ctx.globalCompositeOperation = 'multiply';
            for (const p of drops) {
              const lt = t - p.t0; if (lt < 0) continue;
              const q = Math.min(1, lt / p.tf), e = 1 - (1 - q) * (1 - q), d = p.dist * e, x = p.ox + Math.cos(p.a) * d, y = p.oy + Math.sin(p.a) * d - Math.sin(q * Math.PI) * p.dist * 0.08;
              if (q < 1) {   // in flight: a small streak of pigment
                ctx.globalAlpha = 0.8 * fade; ctx.fillStyle = p.c; blot(x, y, p.r * 0.55, 2.4, p.a, p.shp); ctx.fill(); continue;
              }
              const b = Math.min(1, (lt - p.tf) / 520), g = 1 - Math.pow(1 - b, 3), r = p.r * (0.7 + 0.45 * g);   // landed: the drop spreads and blooms
              ctx.globalAlpha = (0.5 + 0.12 * (1 - g)) * fade; ctx.fillStyle = p.c; blot(x, y, r, p.el, p.a, p.shp); ctx.fill();
              ctx.globalAlpha = 0.55 * g * fade; ctx.strokeStyle = p.c; ctx.lineWidth = Math.max(0.8, r * 0.16); ctx.stroke();   // pigment pooled at the rim
              if (p.big && g > 0.2) {
                ctx.globalAlpha = 0.35 * g * fade; blot(x - r * 0.12, y - r * 0.1, r * 0.48 * g, p.el, p.a + 1, p.shp); ctx.fill();   // a darker heart where it dried last
                for (const [sa, sd, sr] of p.sat) { ctx.globalAlpha = 0.55 * fade; ctx.beginPath(); ctx.arc(x + Math.cos(sa) * r * sd, y + Math.sin(sa) * r * sd, Math.max(0.7, r * sr), 0, 6.3); ctx.fill(); }
              }
            }
            ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade;
          },
        };
      },
    },

    preview: {
      tray: () => '<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"><rect x="-28" y="-21" width="56" height="42" fill="#f4eee1"/><path d="M-22 -8 Q-10 -12 2 -6 T22 2" fill="none" stroke="#3d82c2" stroke-opacity=".16" stroke-width="9" stroke-linecap="round"/><g fill="#d1b48c" fill-opacity=".92"><path d="M-28 -21 H28 V-14.6 Q0 -13.4 -28 -15 Z"/><path d="M-28 -21 H-21.8 Q-22.6 0 -21.6 21 H-28 Z"/></g><path d="M-28 -21 H-21.8 V-14.8 H-28 Z" fill="#b8946a" fill-opacity=".5"/></svg>',
      finish: () => '<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"><rect x="-28" y="-21" width="56" height="42" fill="#f4eee1"/><path d="M0 -18.5 Q2 -18 15.6 -9.6 Q16.6 -8.4 16.2 8.6 Q15.4 10 1 18.2 Q-1 18.8 -15.6 10 Q-16.6 8.6 -16.2 -9 Q-15.4 -10.2 0 -18.5Z" fill="#3d82c2" fill-opacity=".8" stroke="#24507c" stroke-opacity=".6" stroke-width="1.4"/><path d="M-9 -9 Q-3 -13 3 -9 Q8 -10 7 -4 Q10 1 4 3 Q-1 7 -5 2 Q-11 1 -9 -4 Z" fill="#fff" fill-opacity=".2" stroke="#24507c" stroke-opacity=".28" stroke-width=".8"/><path d="M2 8 Q8 5 12 9 Q10 14 4 14 Z" fill="#fff" fill-opacity=".28"/><g fill="#1d3557" fill-opacity=".35"><circle cx="-10" cy="6" r=".6"/><circle cx="-7" cy="9" r=".5"/><circle cx="-11" cy="10" r=".7"/><circle cx="8" cy="-7" r=".5"/><circle cx="11" cy="-3" r=".6"/><circle cx="-3" cy="12" r=".5"/></g><path d="M0 -20 L17.6 -10 V10.4 L0 20.4 L-17.6 10.2 V-10.2 Z" fill="none" stroke="#55534e" stroke-opacity=".45" stroke-width=".5"/></svg>',
      font: () => '<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"><rect x="-28" y="-21" width="56" height="42" fill="#f4eee1"/><rect x="-26" y="-18" width="52" height="36" rx="6" fill="#2f9f93" fill-opacity=".8"/><text x="0" y="1" text-anchor="middle" dominant-baseline="central" font-family="Fredoka,sans-serif" font-weight="700" font-size="30" fill="#f7f2e7" stroke="#123f3a" stroke-opacity=".35" stroke-width="2.6" paint-order="stroke">Aa</text></svg>',
      counts: () => '<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"><rect x="-28" y="-21" width="56" height="42" fill="#f4eee1"/><path d="M-30 -30 L26 -30 Q28 -6 20 12 Q0 20 -30 14 Z" fill="#eeb02c" fill-opacity=".75" stroke="#9a6d12" stroke-opacity=".4" stroke-width="1.2"/><text x="0" y="10" text-anchor="middle" font-family="Caveat,cursive" font-weight="700" font-size="26" fill="#222328">7</text></svg>',
      walls: () => '<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"><rect x="-28" y="-21" width="56" height="42" fill="#f4eee1"/><path d="M-20 -14 L-6 -6 L-6 10 L8 18" fill="none" stroke="#2c3442" stroke-opacity=".8" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path d="M-19 -12.6 L-5 -4.6 L-5 9.4 L8 16.4" fill="none" stroke="#f4eee1" stroke-opacity=".5" stroke-width=".7" stroke-dasharray="6 3 9 4"/><path d="M-21 -16 L-7.4 -8" fill="none" stroke="#1b2029" stroke-width="1"/></svg>',
      trail: () => '<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"><rect x="-28" y="-21" width="56" height="42" fill="#f4eee1"/><g opacity=".8"><path d="M-22 10 Q-12 -10 0 -4 T20 -6" fill="none" stroke="#3b2414" stroke-width="7" stroke-linecap="round"/><path d="M-22 10 Q-12 -10 0 -4 T20 -6" fill="none" stroke="#6b4a31" stroke-width="4.4" stroke-linecap="round"/><circle cx="20" cy="-6" r="5" fill="#3b2414"/><circle cx="20" cy="-6" r="3.4" fill="#6b4a31"/><path d="M-21 8 Q-12 -11 0 -5.4" fill="none" stroke="#f3e2c6" stroke-opacity=".6" stroke-width=".9"/></g></svg>',
      party: () => { const r = rng(314), c = PIG.map((p) => p[0]); let s = ''; for (let k = 0; k < 34; k++) { const a = -0.7 + (r() - 0.5) * 1.1, d = 4 + Math.pow(r(), 0.8) * 52, rr = Math.max(0.6, (r() < 0.15 ? 4 : 1.6) * (0.4 + r() * 0.8)), x = -26 + Math.cos(a) * d, y = 18 + Math.sin(a) * d * 0.75; s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rr * 1.5)}" ry="${f1(rr)}" transform="rotate(-30 ${f1(x)} ${f1(y)})" fill="${c[k % 9]}" fill-opacity=".8"/>`; } return `<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg"><rect x="-28" y="-21" width="56" height="42" fill="#f4eee1"/>${s}</svg>`; },
    },
  };
  return M;
})());
