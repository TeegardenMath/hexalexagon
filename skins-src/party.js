/* Celebrations (k: party): the classic celebrations remade as physical events. One light, from the upper left, everywhere.
   Every frame is a pure function of t (closed-form motion: drag, gravity, terminal velocity), so a still at any t is exact
   and frames may arrive in any order. Sprites are baked lazily per item, the first time it plays, and cached.
   Light phenomena (fireworks, meteors, the disco ball) first dim the room: light needs a dark place to be seen, and
   that reads the same over the light page and the dark one. */
(() => {
  const TAU = Math.PI * 2, PI = Math.PI, { sin, cos, exp, sqrt, abs, min, max, pow, hypot, atan2, floor, round } = Math;
  const rngOf = (seed) => { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const hashS = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k;
  const sst = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hx = (h) => { let s = String(h || '').trim().replace('#', ''); if (s.length === 3) s = s.split('').map((c) => c + c).join(''); const n = parseInt(s.slice(0, 6), 16); return isNaN(n) ? [200, 200, 200] : [n >> 16, (n >> 8) & 255, n & 255]; };
  const L1 = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4); };
  const G1 = (v) => { v = clamp(v, 0, 1); return round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1 / 2.4) - 0.055)); };
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${+a.toFixed(3)})`;
  const mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const nrm = (v) => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const LV = nrm([-0.5, -0.62, 0.6]), HV = nrm([LV[0], LV[1], LV[2] + 1]);   // light, and the half vector to a viewer straight ahead
  const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const M = max(r, g, b), m = min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l]; const s = d / (1 - abs(2 * l - 1)); const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
  const fromHsl = (h, s, l) => { const c = (1 - abs(2 * l - 1)) * s, x = c * (1 - abs((h / 60) % 2 - 1)), m = l - c / 2, k = floor(((h % 360) + 360) % 360 / 60); const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k]; return [(r + m) * 255, (g + m) * 255, (b + m) * 255]; };
  const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = max(1, Math.ceil(w)); c.height = max(1, Math.ceil(h)); return c; };
  const bake = (w, h, fn) => { const c = cnv(w, h), g = c.getContext('2d'), d = g.createImageData(c.width, c.height); fn(d.data, c.width, c.height); g.putImageData(d, 0, 0); return c; };
  const h3 = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y, s) => { const xi = floor(x), yi = floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), a = h3(xi, yi, s), b = h3(xi + 1, yi, s), c = h3(xi, yi + 1, s), d = h3(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const fbm = (x, y, s, o = 4) => { let v = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { v += a * noise(x * f, y * f, s + i * 17); n += a; a *= 0.5; f *= 2.03; } return v / n; };
  const rampOf = (info, H) => { const r = info && info.ramp && info.ramp.length ? info.ramp : (H && H.ramp && H.ramp()) || (H && H.RAMP) || []; return r.length ? r.slice(0, 9) : ['#e8553f', '#f4b740', '#4fae9f', '#5f72c9']; };
  const scaleOf = (ctx) => { const m = ctx.getTransform(); return hypot(m.a, m.b) || 1; };
  const seedOf = (k, info, W, Ht) => rngOf(hashS(k + '|' + ((info && info.words) || '') + '|' + round(W) + 'x' + round(Ht)));
  // the palette's hues as light sources: full-saturation emitters (a near-black or grey palette falls back to the classic pyro colours)
  const vivid = (ramp, n) => {
    const out = [];
    for (const c of ramp) { const [h, s, l] = toHsl(hx(c)); if (s < 0.28 || l < 0.12 || l > 0.93) continue; if (out.every((q) => abs(((q - h + 540) % 360) - 180) > 28)) out.push(h); }
    for (const h of [355, 135, 215, 45, 285]) if (out.length < n && out.every((q) => abs(((q - h + 540) % 360) - 180) > 28)) out.push(h);
    return out.slice(0, n).map((h) => fromHsl(h, 1, 0.6));
  };
  const S = {};   // sprites, baked on first use
  const glow = (c) => {
    const k = 'g' + c.map((v) => v | 0).join(','); if (S[k]) return S[k];
    const g = cnv(64, 64), x = g.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32), w = mixc(c, [255, 255, 255], 0.55);
    gr.addColorStop(0, css(w, 1)); gr.addColorStop(0.1, css(c, 0.7)); gr.addColorStop(0.3, css(c, 0.2)); gr.addColorStop(0.6, css(c, 0.05)); gr.addColorStop(1, css(c, 0));
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return (S[k] = g);
  };
  const blob = () => S.blob || (S.blob = (() => { const g = cnv(64, 64), x = g.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(20,16,12,.55)'); gr.addColorStop(0.45, 'rgba(20,16,12,.38)'); gr.addColorStop(1, 'rgba(20,16,12,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return g; })());
  // smoke: a soft, lumpy puff (fbm-modulated), grey; tinted copies are the same puff lit by a coloured burst
  const smoke = (tint) => {
    const k = 'sm' + (tint ? tint.map((v) => v | 0).join(',') : ''); if (S[k]) return S[k];
    if (!S.sm0) S.sm0 = bake(96, 96, (d, w) => { for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const u = x / w * 2 - 1, v = y / w * 2 - 1, r = hypot(u, v), n = fbm(u * 2.2 + 5, v * 2.2 + 5, 7, 5), a = sst(1, 0.25, r + (n - 0.5) * 0.7) * (0.45 + 0.9 * n); const i = (y * w + x) * 4; d[i] = 158 + n * 40; d[i + 1] = 160 + n * 40; d[i + 2] = 172 + n * 40; d[i + 3] = clamp(a, 0, 1) * 255; } });
    if (!tint) return (S[k] = S.sm0);
    const g = cnv(96, 96), x = g.getContext('2d'); x.drawImage(S.sm0, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = css(tint); x.fillRect(0, 0, 96, 96); return (S[k] = g);
  };
  // the room dims: a night-sky veil over the page, so light can be seen on it
  // (a flat fill: a full-page gradient costs ten times as much where the canvas is rasterised in software)
  const veil = (ctx, W, Ht, a, c) => { if (a <= 0) return; ctx.fillStyle = css(c, a); ctx.fillRect(0, 0, W, Ht); };
  const wordList = (info) => {
    const all = String((info && info.words) || 'SOLVED').toUpperCase().replace(/[^A-Z]/g, '') || 'SOLVED';
    try { if (typeof order !== 'undefined' && Array.isArray(order) && order.length && order.join('').toUpperCase() === all) return order.map((w) => String(w).toUpperCase()); } catch (e) { /* no word breaks: cut it up */ }
    const out = [], r = rngOf(hashS(all)); for (let i = 0; i < all.length;) { const n = min(all.length - i, 4 + floor(r() * 3)); out.push(all.slice(i, i + n)); i += n; } return out;
  };
  // Reduce Motion: the game shows the scene at stillT, +380 and +760 ms and dissolves between them. Past stillT, time
  // runs slower there (each item picks how much), so the three snapshots differ by a gentle drift, not a jump.
  const slow = (H, ST, k) => { const on = !!(H && H.still && H.still()); return (t) => (on && t > ST ? ST + (t - ST) * k : t); };
  const SV = (body, bg) => `<svg viewBox="-28 -21 56 42" xmlns="http://www.w3.org/2000/svg">${bg ? `<rect x="-28" y="-21" width="56" height="42" fill="${bg}"/>` : ''}${body}</svg>`;
  const uid = () => 'pp' + Math.random().toString(36).slice(2, 8);
  const f1 = (v) => (+v).toFixed(1);

  /* ================= Balloons: stretched latex ================= */
  // A latex balloon is a thin, dyed, stretched membrane: light enters on the lit side and lights the far inner wall,
  // so the shadow side glows in a deeper, purer colour (seen through two walls: C²). Toward the rim the line of sight
  // crosses more latex, so the colour deepens. The surface is a glossy elastomer: a soft window reflection and a small hot spot.
  // The neck is unstretched latex (thicker, darker) ending in a rolled knot. Curling ribbon hangs below.
  const BU = { RX: 30, RY: 35, OX: 34, OY: 38, W: 68, H: 92, K: 2 };
  const balloonSpr = (hex) => {
    const key = 'b' + hex; if (S[key]) return S[key];
    const { RX, RY, OX, OY, K } = BU, C = hx(hex).map(L1), KY = RY + 9.2;
    const shade = (n, base, gl, abs1) => {   // latex at normal n: dyed, translucent, glossy
      const [nx, ny, nz] = n, diff = max(0, nx * LV[0] + ny * LV[1] + nz * LV[2]), th = 1 / max(nz, 0.16) - 1, ab = 1 + abs1 * th;
      const side = sst(-0.15, 0.95, -(nx * LV[0] + ny * LV[1]) / 0.8) * (0.3 + 0.7 * nz) * gl;
      const rv = [2 * nz * nx, 2 * nz * ny], F = 0.04 + 0.96 * pow(1 - nz, 5);
      const win = sst(-0.9, -0.72, rv[0]) * (1 - sst(-0.46, -0.28, rv[0])) * sst(-0.94, -0.76, rv[1]) * (1 - sst(-0.48, -0.3, rv[1]));
      const hd = max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), spec = win * (0.55 + 0.8 * F) + pow(hd, 220) * 1.3 + pow(hd, 18) * 0.07 + F * 0.2 + max(0, ny) * pow(1 - nz, 3) * 0.1;
      return base.map((c, i) => pow(c, ab) * (0.1 + 0.78 * diff) + c * pow(c, 0.6) * 1.1 * side + 0.05 * c + spec * [0.96, 0.98, 1][i]);
    };
    const C2 = C.map((c) => pow(c, 1.35));
    const c = bake(BU.W * K, BU.H * K, (d, w, h) => {
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const u = (px + 0.5) / K - OX, v = (py + 0.5) / K - OY; let r = 0, g = 0, b = 0, a = 0;
        const over = (col, al) => { if (al <= 0) return; r = col[0] * al + r * (1 - al); g = col[1] * al + g * (1 - al); b = col[2] * al + b * (1 - al); a = al + a * (1 - al); };
        // knot: a rolled ring of latex
        const lq = hypot(u / 3.3, (v - KY - 2.6) / 1.5); if (lq < 1.2) { const nz = sqrt(max(0, 1 - lq * lq)); over(shade(nrm([u / 3.3, (v - KY - 2.6) / 1.5, nz]), C2, 0.3, 0.2), clamp((1 - lq) * 1.5 * K + 0.5, 0, 1)); }
        const kq = hypot(u / 3.0, (v - KY) / 2.7); if (kq < 1.2) { const nz = sqrt(max(0, 1 - kq * kq)); over(shade(nrm([u / 3.0, (v - KY) / 2.7, nz]), C2, 0.3, 0.2), clamp((1 - kq) * 2.7 * K + 0.5, 0, 1)); }
        // neck: unstretched, so thicker and darker, with fine stretch creases
        const v0 = RY * 0.84, v1 = KY - 1.5;
        if (v > v0 - 1 && v < v1 + 1) { const s = clamp((v - v0) / (v1 - v0), 0, 1), hw = 1.5 + 4.2 * pow(1 - s, 2.4), xn = u / hw; if (abs(xn) < 1.3) { const nz = sqrt(max(0, 1 - xn * xn)); const col = shade(nrm([xn, 0.25, nz]), C2, 0.4, 0.25).map((q) => q * (0.93 + 0.07 * sin(v * 3.1 + xn))); over(col, clamp((hw - abs(u)) * K + 0.5, 0, 1) * clamp((v1 + 0.5 - v) * K, 0, 1)); } }
        // body: an egg-shaped ellipsoid, narrowing toward the neck
        const yn = v / RY; if (abs(yn) < 1.02) { const tap = 1 - 0.15 * pow(max(0, yn), 2) - 0.1 * sst(0.55, 1, yn), xn = u / (RX * tap), rho = hypot(xn, yn); if (rho < 1.02) { const nz = sqrt(max(0, 1 - rho * rho)); over(shade(nrm([xn, yn * 0.97, nz]), C, 1, 0.3), clamp((1 - rho) * 28 * K + 0.5, 0, 1)); } }
        if (a > 0) { const i = (py * w + px) * 4; d[i] = G1(r / a); d[i + 1] = G1(g / a); d[i + 2] = G1(b / a); d[i + 3] = a * 255; }
      }
    });
    return (S[key] = c);
  };
  const balloons = {
    start(ctx, W, Ht, cx, cy, H, info) {
      const D = scaleOf(ctx), r = seedOf('balloons', info, W, Ht), rp = rampOf(info, H), ST = 2500;
      const pal = [...new Set(rp)].sort(() => r() - 0.5).slice(0, 6); if (r() < 0.6) pal.push('#f3efe6');
      const n = clamp(round(W * Ht / 36000), 10, 26), bs = clamp(min(W, Ht) / 820, 0.6, 1.05), B = [], perm = Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5);
      for (let i = 0; i < n; i++) {
        const s = bs * (0.6 + 0.5 * pow(r(), 0.7)), xs = W * (i + 0.2 + 0.6 * r()) / n, ys = Ht * (0.06 + 0.84 * (perm[i] + r()) / n);
        let v = (Ht / 2300) * (0.6 + 0.55 * s / bs); if (ys + v * ST < Ht + 50 * s) v = (Ht + 50 * s - ys) / ST;
        const col = pal[i % pal.length];
        B.push({ s, xs, ys, v, col: hx(col), spr: balloonSpr(col), ph: r() * TAU, w: 0.0011 + r() * 0.0008, sw: 5 + r() * 9, len: 2.2 + r() * 1.4 });
      }
      B.sort((a, b) => a.s - b.s);
      const pos = (b, t) => { const y = b.ys - b.v * (t - ST), x = b.xs + 0.012 * (t - ST) + b.sw * b.s * sin(t * b.w + b.ph); return [x, y, 0.09 * sin(t * b.w + b.ph + 0.9) + 0.03 * sin(t * 0.0021 + b.ph * 2)]; };
      const SH = blob();
      const TS = slow(H, ST, 0.15);
      return {
        dur: 4400, stillT: ST,
        frame(t) {
          t = TS(t);
          const GA = ctx.globalAlpha;
          for (const b of B) {   // soft shadows on the page behind, down and to the right of the light
            const [x, y] = pos(b, t), s = b.s; if (y < -120 * s || y > Ht + 160 * s) continue;
            ctx.globalAlpha = GA * 0.2; ctx.drawImage(SH, x + 16 * s - 36 * s, y + 26 * s - 42 * s, 72 * s, 84 * s);
          }
          ctx.globalAlpha = GA; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          for (const b of B) {
            const [x, y, a] = pos(b, t), s = b.s, k = s; if (y < -120 * s || y > Ht + 160 * s) continue;
            const ca = cos(a), sa = sin(a), kx = x - sa * (BU.RY + 12) * k, ky = y + ca * (BU.RY + 12) * k;
            // curling ribbon: a flat strip curled with scissors, so it zigzags in springy loops
            ctx.setTransform(D, 0, 0, D, 0, 0); ctx.beginPath(); ctx.moveTo(kx, ky); const L = 40 * b.len * s, A = 4.2 * s;
            for (let j = 1; j <= 44; j++) { const q = j / 44, th = j * 0.8 + b.ph + t * 0.0012, am = A * min(1, q * 3); ctx.lineTo(kx + am * sin(th) - sin(a) * L * q * 0.4 + 3 * s * sin(q * 3 + t * 0.0013 + b.ph) * q, ky + L * q + am * 1.05 * cos(th)); }
            ctx.strokeStyle = css(mixc(b.col, [20, 20, 30], 0.35), 0.9); ctx.lineWidth = 1.5 * s; ctx.stroke();
            ctx.strokeStyle = css(mixc(b.col, [255, 255, 255], 0.45), 0.8); ctx.lineWidth = 0.6 * s; ctx.stroke();
            ctx.setTransform(D * ca * k, D * sa * k, -D * sa * k, D * ca * k, D * x, D * y);
            ctx.drawImage(b.spr, -BU.OX, -BU.OY, BU.W, BU.H);
          }
          ctx.setTransform(D, 0, 0, D, 0, 0);
        },
      };
    },
  };

  /* ================= Fireworks: shells over a darkened sky ================= */
  // Stars are pellets of metal salts thrown out of a shell at the top of its climb: they leave at one speed (a sphere,
  // seen as a disc thickest at its rim), lose it fast to air drag, then sink at terminal velocity while they burn.
  // Coloured stars burn white-hot then in their colour; charcoal (willow) stars shed sparks that cool from yellow-white
  // through orange to dull red and droop. Each burst flashes, leaves smoke drifting downwind, and lights it while it burns.
  const fireworks = {
    start(ctx, W, Ht, cx, cy, H, info) {
      const D = scaleOf(ctx), r = seedOf('fireworks', info, W, Ht), cols = vivid(rampOf(info, H), 4), GOLD = [255, 178, 80], ST = 1700;
      const RB = clamp(min(W, Ht) * 0.2, 88, 190), wind = 0.006;
      const xs = [0.24, 0.62, 0.4, 0.8, 0.18, 0.55].map((q) => W * (q + (r() - 0.5) * 0.08)), ys = [0.3, 0.24, 0.38, 0.2, 0.22, 0.32].map((q) => Ht * (q + (r() - 0.5) * 0.06));
      const plan = [[760, 'peony', 0], [1150, 'willow', -1], [1480, 'peony', 1], [2180, 'peony', 2], [2650, 'willow', -1], [3150, 'peony', 3]];
      const shells = plan.map(([at, type, ci], i) => {
        const wil = type === 'willow', R = RB * (wil ? 1.15 : 0.85 + r() * 0.3), tau = wil ? 430 : 330, n = wil ? 64 : 84, col = ci < 0 ? GOLD : cols[ci % cols.length];
        const stars = []; for (let k = 0; k < n; k++) { const z = 2 * r() - 1, th = r() * TAU, q = sqrt(1 - z * z), v = R / tau * (0.93 + 0.14 * r()); stars.push({ vx: q * cos(th) * v, vy: q * sin(th) * v, life: (wil ? 2100 : 1500) * (0.85 + 0.3 * r()), ph: r() * TAU }); }
        const puffs = Array.from({ length: 4 }, () => ({ x: (r() - 0.5) * R * 1.1, y: (r() - 0.5) * R * 0.8, s: 0.5 + r() * 0.35 }));
        return { at, wil, R, tau, col, stars, puffs, x: xs[i], y: ys[i], rise: 650 + r() * 150, vt: wil ? 0.07 : 0.045, x0: xs[i] + (r() - 0.5) * W * 0.06 };
      });
      const P = (sh, s, age) => { const e = 1 - exp(-age / sh.tau); return [sh.x + s.vx * sh.tau * e + wind * age, sh.y + s.vy * sh.tau * e + sh.vt * (age - sh.tau * e)]; };
      const bright = (sh, age) => min(1, age / 40) * (1 - sst((sh.wil ? 1500 : 1100), (sh.wil ? 2300 : 1750), age));
      const TS = slow(H, ST, 0.4);
      return {
        dur: 4400, stillT: ST,
        frame(t) {
          t = TS(t);
          const GA = ctx.globalAlpha;
          veil(ctx, W, Ht, 0.9 * sst(0, 500, t), [6, 9, 23]);
          // smoke first, drifting downwind, lit in the colour of the stars still burning inside it (one draw per puff)
          for (const sh of shells) {
            const age = t - sh.at; if (age < 0 || age > 3600) continue; const b = bright(sh, age), lv = min(3, round(b * 3)), spr = smoke(lv ? mixc([92, 94, 108], sh.col, lv / 3 * 0.75).map((v, i) => v * (1 + lv * 0.25)) : null);
            for (const p of sh.puffs) {
              const rr = sh.R * p.s * (0.45 + 0.4 * sst(0, 2200, age)), x = sh.x + p.x * (0.6 + 0.5 * sst(0, 1500, age)) + wind * 2.2 * age, y = sh.y + p.y + 0.012 * age;
              ctx.globalAlpha = GA * (0.1 + 0.06 * b) * sst(0, 700, age) * (1 - sst(1800, 3600, age)); ctx.drawImage(spr, x - rr, y - rr, rr * 2, rr * 2);
            }
          }
          ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
          for (const sh of shells) {
            const age = t - sh.at, l0 = sh.at - sh.rise;
            if (t > l0 && age < 0) {   // the shell climbing: a decelerating comet of gold sparks
              const s = (t - l0) / sh.rise, e = 1 - pow(1 - s, 2.2), x = mix(sh.x0, sh.x, e), y = mix(Ht + 10, sh.y, e);
              for (let j = 1; j <= 7; j++) { const s2 = max(0, s - j * 0.022), e2 = 1 - pow(1 - s2, 2.2), fl = 0.5 + 0.5 * sin(j * 2.1 + t * 0.03); ctx.globalAlpha = GA * (1 - j / 8) * 0.7 * fl; ctx.drawImage(glow(GOLD), mix(sh.x0, sh.x, e2) - 4, mix(Ht + 10, sh.y, e2) + j * j * 0.5 - 4, 8, 8); }
              ctx.globalAlpha = GA * 0.9; ctx.drawImage(glow([255, 214, 150]), x - 7, y - 7, 14, 14);
              continue;
            }
            if (age < 0) continue;
            const b = bright(sh, age); if (b <= 0) continue;
            if (age < 420) { const f = pow(1 - age / 420, 2); ctx.globalAlpha = GA * 0.32 * f; const R2 = sh.R * (0.7 + age / 600); ctx.drawImage(glow(mixc(sh.col, [255, 255, 255], 0.4)), sh.x - R2, sh.y - R2, R2 * 2, R2 * 2); }
            // trails: past positions of every star, one stroke per age band (sparks shed earlier have cooled and sunk)
            const K = sh.wil ? 9 : 5, dt = sh.wil ? 75 : 36;
            for (let j = K - 1; j >= 0; j--) {
              const a0 = age - j * dt, a1 = age - (j + 1) * dt; if (a0 <= 0) continue; const q = j / K;
              const c = sh.wil ? (q < 0.2 ? [255, 236, 190] : mixc([255, 170, 70], [150, 40, 10], (q - 0.2) / 0.8)) : mixc([255, 255, 255], sh.col, min(1, (age - j * dt) / 260));
              ctx.beginPath(); const sag = sh.wil ? 0.000035 : 0;
              for (const s of sh.stars) { if (a0 > s.life) continue; const p0 = P(sh, s, a0), p1 = P(sh, s, max(0, a1)); ctx.moveTo(p0[0], p0[1] + sag * (j * dt) ** 2); ctx.lineTo(p1[0], p1[1] + sag * ((j + 1) * dt) ** 2); }
              ctx.strokeStyle = css(c, 1); ctx.globalAlpha = GA * b * (sh.wil ? 0.55 * pow(1 - q, 1.3) : 0.7 * (1 - q)); ctx.lineWidth = sh.wil ? 1.6 * (1 - q * 0.5) : 2 * (1 - q * 0.4); ctx.stroke();
            }
            // the burning stars themselves: a white-hot core in a halo of its colour, guttering as it burns out
            const hc = sh.wil ? mixc([255, 230, 170], GOLD, min(1, age / 900)) : mixc([255, 250, 240], sh.col, min(1, age / 220)), gs = glow(hc), gz = sh.wil ? 9 : 15;
            for (const s of sh.stars) {
              if (age > s.life) continue; const p = P(sh, s, age), end = 1 - sst(s.life * 0.7, s.life, age), fl = end < 1 ? 0.75 + 0.25 * sin(age * 0.05 + s.ph) : 1;
              ctx.globalAlpha = GA * b * end * fl; ctx.drawImage(gs, p[0] - gz / 2, p[1] - gz / 2, gz, gz);
            }
          }
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = GA;
        },
      };
    },
  };

  /* ================= Letter Rain: the solved words as wooden tiles ================= */
  // Maple tiles: pale, close-grained wood with darker late-wood lines, the edges sanded round (lit on the upper left,
  // shaded on the lower right), the letter engraved and filled with ink. Each word falls as a row that slowly breaks up:
  // tiles start flat (readable), pick up speed and begin to tumble, showing their edge grain as they turn.
  const TU = 34, TK = 2.4;   // tile size (css px at scale 1) and bake resolution
  const woodTex = (u, v, sd) => { const n = fbm(u * 0.05 + sd, v * 0.18, 31, 3), ring = (v * 0.42 + n * 7 + sd * 3) % 1, late = sst(0.62, 0.95, ring) * 0.13, pore = (h3(floor(u * 1.6), floor(v * 5), sd | 0) - 0.5) * 0.05; return [0.62 * (1 - late + pore) + n * 0.05, 0.45 * (1 - late * 1.2 + pore) + n * 0.04, 0.24 * (1 - late * 1.6 + pore)]; };
  const tileSpr = (ch) => {
    const key = 't' + ch, fontOK = !document.fonts || document.fonts.check('700 30px Fredoka'); if (S[key] && (S[key].ok || !fontOK)) return S[key];
    const N = round(TU * TK), m = cnv(N, N), mx = m.getContext('2d'), sd = hashS(ch) % 97;
    if (ch) { mx.fillStyle = '#000'; mx.font = `700 ${round(N * 0.6)}px Fredoka, "Trebuchet MS", system-ui, sans-serif`; mx.textAlign = 'center'; mx.textBaseline = 'middle'; mx.fillText(ch, N / 2, N * 0.54); }
    const md = mx.getImageData(0, 0, N, N).data, M = new Float32Array(N * N); for (let i = 0; i < N * N; i++) M[i] = md[i * 4 + 3] / 255;
    const Hh = new Float32Array(N * N), cr = N * 0.16, bev = N * 0.11;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {   // height: a rounded slab with a sanded bevel, letter cut in
      const qx = max(abs(x + 0.5 - N / 2) - (N / 2 - cr - 1), 0), qy = max(abs(y + 0.5 - N / 2) - (N / 2 - cr - 1), 0), e = cr - hypot(qx, qy);
      let m2 = 0; if (ch) { for (let k = -1; k <= 1; k++) for (let l = -1; l <= 1; l++) { const xx = clamp(x + l, 0, N - 1), yy = clamp(y + k, 0, N - 1); m2 += M[yy * N + xx]; } m2 /= 9; }
      Hh[y * N + x] = sqrt(sst(-0.5, bev, e)) * bev - m2 * N * 0.05;
    }
    const face = bake(N, N, (d) => {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = y * N + x, qx = max(abs(x + 0.5 - N / 2) - (N / 2 - cr - 1), 0), qy = max(abs(y + 0.5 - N / 2) - (N / 2 - cr - 1), 0), e = cr - hypot(qx, qy); if (e < -1) continue;
        const hx1 = Hh[y * N + min(N - 1, x + 1)] - Hh[y * N + max(0, x - 1)], hy1 = Hh[min(N - 1, y + 1) * N + x] - Hh[max(0, y - 1) * N + x], n = nrm([-hx1 * 0.5, -hy1 * 0.5, 1]);
        const dif = max(0, n[0] * LV[0] + n[1] * LV[1] + n[2] * LV[2]) / LV[2], w = woodTex(x / TK, y / TK, sd), ink = ch ? M[i] : 0, cav = ch ? sst(0, 0.5, M[i]) : 0;
        const sp = pow(max(0, n[0] * HV[0] + n[1] * HV[1] + n[2] * HV[2]), 30) * 0.08 * (1 - ink);
        const col = w.map((c, k) => mix(c, [0.03, 0.022, 0.018][k], ink * 0.94) * (0.18 + 0.82 * dif) * (1 - cav * 0.15) + sp);
        const o = i * 4; d[o] = G1(col[0]); d[o + 1] = G1(col[1]); d[o + 2] = G1(col[2]); d[o + 3] = clamp(e + 0.5, 0, 1) * 255;
      }
    });
    // shading levels for a tile turned toward or away from the light
    const lv = [0.55, 0.75, 0.92, 1.1].map((k) => { const c = cnv(N, N), x = c.getContext('2d'); x.drawImage(face, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = k < 1 ? `rgba(0,0,0,${1 - k})` : `rgba(255,240,220,${k - 1})`; x.fillRect(0, 0, N, N); return c; });
    return (S[key] = { lv, ok: fontOK });
  };
  const tileSide = () => S.tside || (S.tside = (() => { const N = round(TU * TK), c = cnv(N, N), x = c.getContext('2d'); x.fillStyle = '#9b7748'; x.beginPath(); x.roundRect ? x.roundRect(0.5, 0.5, N - 1, N - 1, N * 0.16) : x.rect(0, 0, N, N); x.fill(); return c; })());
  const tileShadow = () => S.tsh || (S.tsh = (() => { const N = round(TU * TK), c = cnv(N * 1.5, N * 1.5), x = c.getContext('2d'); for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(25,18,10,.07)'; const p = N * 0.25 - k * 2.5 + 6, s = N - 12 + k * 5; x.beginPath(); x.roundRect ? x.roundRect(p, p, s, s, N * 0.2 + k * 2) : x.rect(p, p, s, s); x.fill(); } return c; })());
  const letters = {
    start(ctx, W, Ht, cx, cy, H, info) {
      const D = scaleOf(ctx), r = seedOf('letters', info, W, Ht), ST = 1700;
      const words = wordList(info).filter((w) => w.length).slice(0, 24), longest = min(10, max(...words.map((w) => w.length))), ts0 = clamp(min(W * 0.8 / (longest * 1.12), 34), 16, 34);
      const vt = 0.6 * clamp(Ht / 820, 0.6, 1.3), tau = 560, v0 = 0.06, fall = (d) => (d <= 0 ? v0 * d : vt * d + (v0 - vt) * tau * (1 - exp(-d / tau)));
      // rows leave the top at an even rate all through the shower, so at any moment they are spread top to bottom
      const tiles = [], NR = clamp(round(Ht / 30 * clamp(W / 900, 0.6, 1.3)), 10, 34), span = 3300;
      for (let i = 0; i < NR; i++) {
        const w = words[i % words.length].slice(0, 10), ts = ts0 * (0.8 + 0.25 * r()), rowW = w.length * ts * 1.12, side = [0.2, 0.62, 0.38, 0.82, 0.5][i % 5];
        const x0 = clamp(W * (side + (r() - 0.5) * 0.16), rowW / 2 + 8, W - rowW / 2 - 8), rel = -260 + (i + r() * 0.6) * span / NR, y0 = -ts * 1.2, a0 = (r() - 0.5) * 0.16;
        [...w].forEach((ch, k) => tiles.push({ ch, ts, rel: rel + (r() - 0.5) * 60, x: x0 + (k - (w.length - 1) / 2) * ts * 1.12, y0, a0: a0 + (r() - 0.5) * 0.05, wa: (r() - 0.5) * 0.0005, sx: (r() - 0.5) * 0.012 + (k - (w.length - 1) / 2) * 0.0025, wf: 0.0012 + r() * 0.0024, b: r() * PI, sz: (r() - 0.5) * 0.008 }));
      }
      for (const t of tiles) t.spr = tileSpr(t.ch);
      tiles.sort((a, b) => a.ts - b.ts);
      const side = tileSide(), shd = tileShadow(), N = round(TU * TK);
      const TS = slow(H, ST, 0.15);
      return {
        dur: 3900, stillT: ST,
        frame(t) {
          t = TS(t);
          const GA = ctx.globalAlpha, list = [];
          for (const p of tiles) {
            const d = t - p.rel, y = p.y0 + fall(d); if (y < -p.ts * 2 || y > Ht + p.ts * 2) continue;
            const tum = max(0, d - 300), ph = p.wf * tum * tum / 1400, x = p.x + p.sx * max(0, d) + 0.000012 * p.sz * tum * tum, a = p.a0 + p.wa * max(0, d);
            const c = cos(ph), sp = sin(ph), cb = cos(p.b), sb = sin(p.b), nz = c, nx = sb * sp, ny = -cb * sp;   // face normal after a flip by ph about the in-plane axis b
            // projected transform: R(b) · diag(1, |c|) · R(-b) · R(a)
            const ac = abs(c), m11 = cb * cb + sb * sb * ac, m12 = cb * sb * (1 - ac), m22 = sb * sb + cb * cb * ac, ca = cos(a), sa = sin(a);
            list.push({ p, x, y, A: m11 * ca - m12 * sa, B: m12 * ca - m22 * sa, Cc: m11 * sa + m12 * ca, Dd: m12 * sa + m22 * ca, n: c >= 0 ? [nx, ny, nz] : [-nx, -ny, -nz] });
          }
          for (const q of list) { const k = q.p.ts / TU / TK; ctx.globalAlpha = GA * 0.55; ctx.setTransform(D * q.A * k, D * q.Cc * k, D * q.B * k, D * q.Dd * k, D * (q.x + q.p.ts * 0.22), D * (q.y + q.p.ts * 0.34)); ctx.drawImage(shd, -N * 0.75, -N * 0.75); }
          ctx.globalAlpha = GA;
          for (const q of list) {
            const k = q.p.ts / TU / TK, th = q.p.ts * 0.17, ox = -q.n[0] * th, oy = -q.n[1] * th;
            if (abs(q.n[2]) < 0.995) for (const f of [1, 0.5]) { ctx.setTransform(D * q.A * k, D * q.Cc * k, D * q.B * k, D * q.Dd * k, D * (q.x + ox * f), D * (q.y + oy * f)); ctx.drawImage(side, -N / 2, -N / 2); }
            const li = q.n[0] * LV[0] + q.n[1] * LV[1] + q.n[2] * LV[2], lvl = clamp(round((li / LV[2] - 0.35) / 0.65 * 3), 0, 3);
            ctx.setTransform(D * q.A * k, D * q.Cc * k, D * q.B * k, D * q.Dd * k, D * q.x, D * q.y);
            ctx.drawImage(q.n[2] >= 0 ? q.p.spr.lv[lvl] : (S.tback || (S.tback = tileSpr(''))).lv[lvl], -N / 2, -N / 2);
          }
          ctx.setTransform(D, 0, 0, D, 0, 0);
        },
      };
    },
  };

  /* ================= Bubbles: soap film ================= */
  // A bubble is a water film a few hundred nanometres thick. Light reflected from its two faces interferes, so each
  // thickness reflects its own colour; the film drains, so it is thinner (gold, magenta, then black) at the top and
  // thicker below, and it swirls. Reflectance is a few percent face-on and near total at the rim (Fresnel), so the
  // middle is clear and the rim is a ring. The front face mirrors the window upright, up and to the left; the inside of
  // the back face, a concave mirror, shows it again small and inverted, down and to the right. A pop throws droplets.
  const BR = 60;
  const LAM = [[440, 0.30, 0.02, 1.6], [470, 0.05, 0.2, 1.25], [500, 0, 0.6, 0.45], [530, 0.1, 1.0, 0.1], [560, 0.6, 0.95, 0], [590, 1.0, 0.6, 0], [620, 1.05, 0.25, 0], [660, 0.55, 0.05, 0]];
  const LW = LAM.reduce((s, l) => [s[0] + l[1], s[1] + l[2], s[2] + l[3]], [0, 0, 0]);
  const film = (d, cosT, F, out) => { out[0] = out[1] = out[2] = 0; for (const [l, wr, wg, wb] of LAM) { const I = 2 * F * (1 - cos(4 * PI * 1.33 * d * cosT / l)); out[0] += I * wr; out[1] += I * wg; out[2] += I * wb; } out[0] /= LW[0]; out[1] /= LW[1]; out[2] /= LW[2]; return out; };
  const bubbleSpr = (v) => {
    const key = 'bb' + v; if (S[key]) return S[key];
    const N = BR * 2 + 4, C = N / 2, ox = v * 3.7, oy = v * 5.1, age = [0.15, 0.5, 0.85, 0.3, 0.65][v % 5];
    const thick = (x, y, s) => { const sw = fbm(x * 1.3 + ox + s, y * 1.3 + oy + s * 0.7 + x * 0.6, 51, 4), g = (y + 1) / 2; return max(0, (90 + 640 * pow(g, 1.3) + 380 * (sw - 0.5)) * (1 - 0.75 * age * (1 - sst(-0.95, -0.2, y)))); };
    const env = (rx, ry, rz) => 0.45 + 0.3 * max(0, -ry) + 0.1 * max(0, rz);
    const win = (rx, ry, rz) => rz < -0.3 ? 0 : sst(-0.9, -0.82, rx) * (1 - sst(-0.38, -0.3, rx)) * sst(-0.9, -0.82, ry) * (1 - sst(-0.34, -0.26, ry)) * (1 - 0.85 * (1 - sst(0.012, 0.03, abs(rx + 0.62)))) * (1 - 0.85 * (1 - sst(0.012, 0.03, abs(ry + 0.6))));
    const If = [0, 0, 0], Ib = [0, 0, 0];
    const cb = cnv(N, N), cg = cnv(N, N), xb = cb.getContext('2d'), xg = cg.getContext('2d'), db = xb.createImageData(N, N), dg = xg.createImageData(N, N);
    const put = (d, o, c, a, cov) => { const mu = (c[0] + c[1] + c[2]) / 3; c = c.map((q) => max(0, mu + (q - mu) * 1.35)); a = max(a, min(1, max(c[0], c[1], c[2]))); if (a <= 0.002) return; d[o] = G1(c[0] / a); d[o + 1] = G1(c[1] / a); d[o + 2] = G1(c[2] / a); d[o + 3] = clamp(a * cov, 0, 1) * 255; };
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const x = (px + 0.5 - C) / BR, y = (py + 0.5 - C) / BR, r2 = x * x + y * y; if (r2 > 1.04) continue;
      const z = sqrt(max(0.0004, 1 - r2)), sinI = sqrt(min(1, r2)), cosT = sqrt(1 - sinI * sinI / 1.77), F = 0.02 + 0.98 * pow(1 - z, 5), cov = clamp((1 - sqrt(r2)) * BR + 0.5, 0, 1), o = (py * N + px) * 4;
      film(thick(x, y, 0), cosT, F, If); film(thick(-x * 0.9, y, 9.3), cosT, F, Ib);
      const rf = [2 * z * x, 2 * z * y, 2 * z * z - 1], rb = [-rf[0], -rf[1], rf[2]], e1 = env(...rf), e2 = env(...rb) * (1 - F);
      put(db.data, o, [0, 1, 2].map((k) => If[k] * e1 + Ib[k] * e2), clamp(0.5 * (If[0] + If[1] + If[2]) / 3 + 0.35 * (Ib[0] + Ib[1] + Ib[2]) / 3, 0, 1), cov);
      const w1 = win(...rf) * 14, w2 = win(rb[0] * 1.9 + 0.62, rb[1] * 1.9 + 0.6, rb[2]) * 6 * (1 - F);
      if (w1 + w2 > 0) put(dg.data, o, [0, 1, 2].map((k) => (If[k] * 0.7 + F * 0.3 + 0.012) * w1 + (Ib[k] * 0.7 + 0.012) * w2), 0, cov);
    }
    xb.putImageData(db, 0, 0); xg.putImageData(dg, 0, 0);
    return (S[key] = { body: cb, glint: cg });
  };
  const bubbles = {
    start(ctx, W, Ht, cx, cy, H, info) {
      const D = scaleOf(ctx), r = seedOf('bubbles', info, W, Ht), ST = 2400, NV = 4;
      const spr = Array.from({ length: NV }, (_, v) => bubbleSpr(v));
      const n = clamp(round(W * Ht / 24000), 14, 44), sc = clamp(min(W, Ht) / 820, 0.6, 1.1), Bs = [], perm = Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5);
      for (let i = 0; i < n; i++) {
        const rad = sc * (10 + 44 * pow(r(), 1.7)), xs = W * (i + 0.1 + 0.8 * r()) / n, ys = Ht * (0.05 + 0.85 * (perm[i] + r()) / n);
        let v = Ht / 2600 * (0.55 + 0.5 * r()); if (ys + v * ST < Ht + rad * 1.2) v = (Ht + rad * 1.2 - ys) / ST;
        const pop = r() < 0.4 ? ST + 250 + r() * 1700 : (r() < 0.12 ? ST - 120 - r() * 250 : 1e9);
        Bs.push({ rad, xs, ys, v, pop, ph: r() * TAU, w: 0.0008 + r() * 0.0008, sw: 8 + r() * 16, spr: spr[i % NV], rot: (r() - 0.5) * 0.0004, ro: r() * TAU, drops: Array.from({ length: 9 }, (_, k) => ({ a: k / 9 * TAU + r() * 0.5, v: 0.12 + r() * 0.14 })) });
      }
      Bs.sort((a, b) => a.rad - b.rad);
      const pos = (b, t) => [b.xs + b.sw * sin(t * b.w + b.ph) + 0.01 * (t - ST), b.ys - b.v * (t - ST) + 4 * sin(t * b.w * 1.7 + b.ph)];
      const TS = slow(H, ST, 0.2);
      return {
        dur: 4300, stillT: ST,
        frame(t) {
          t = TS(t);
          const GA = ctx.globalAlpha;
          for (const b of Bs) {
            const [x, y] = pos(b, t), R = b.rad;
            if (t >= b.pop) {   // popped: the film snaps back from a hole and flings a ring of droplets that fall
              const a = t - b.pop; if (a > 600) continue; const [x0, y0] = pos(b, b.pop);
              ctx.fillStyle = 'rgba(235,245,255,.9)';
              for (const q of b.drops) { const e = 1 - exp(-a / 140), dx = x0 + cos(q.a) * (R + q.v * 140 * e), dy = y0 + sin(q.a) * (R + q.v * 140 * e) + 0.00035 * a * a; ctx.globalAlpha = GA * (1 - a / 600) * 0.8; ctx.beginPath(); ctx.arc(dx, dy, max(0.6, R * 0.035), 0, TAU); ctx.fill(); }
              continue;
            }
            if (y < -R * 1.3 || y > Ht + R * 1.3) continue;
            const wob = 1 + 0.025 * sin(t * 0.006 + b.ph) * min(1, R / 30), k = R / BR, ro = b.ro + b.rot * t;
            ctx.globalAlpha = GA;
            ctx.setTransform(D * k * wob * cos(ro), D * k * wob * sin(ro), -D * k / wob * sin(ro), D * k / wob * cos(ro), D * x, D * y); ctx.drawImage(b.spr.body, -BR - 2, -BR - 2);
            ctx.setTransform(D * k * wob, 0, 0, D * k / wob, D * x, D * y); ctx.drawImage(b.spr.glint, -BR - 2, -BR - 2);
          }
          ctx.setTransform(D, 0, 0, D, 0, 0); ctx.globalAlpha = GA;
        },
      };
    },
  };

  /* ================= Shooting Stars: a meteor shower ================= */
  // Meteors are grains burning up 100 km up; in a shower they all stream away from one point in the sky (the radiant).
  // Each is a short streak with a white head, a green ionised trail (oxygen and magnesium) and a brief flare as it
  // fragments; the brightest leave a persistent train, a faint green wisp that lingers and is bent by high winds.
  const stars = {
    start(ctx, W, Ht, cx, cy, H, info) {
      const D = scaleOf(ctx), r = seedOf('stars', info, W, Ht), ST = 1500;
      // the sky: a flat night, with the Milky Way as a faint, clumpy band baked small and laid across the diagonal
      const BL = hypot(W, Ht) * 1.1, BW = Ht * 0.42, bang = atan2(Ht * 0.55, W) * -1 + 0.15;
      const band = bake(max(8, round(BL / 8)), max(4, round(BW / 8)), (d, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = y / h, prof = exp(-pow((v - 0.5) * 3.4, 2)) * sst(0, 0.15, u) * sst(1, 0.85, u), n = fbm(u * 14, v * 4, 3, 5), lane = sst(0.35, 0.62, fbm(u * 8 + 3, v * 9, 8, 3)), m = prof * pow(n, 2) * (0.3 + 0.7 * lane); const i = (y * w + x) * 4; d[i] = 170; d[i + 1] = 180; d[i + 2] = 215; d[i + 3] = clamp(m * 1.3, 0, 1) * 255; } });
      const fixed = Array.from({ length: round(W * Ht / 5500) }, () => { const m = pow(r(), 3); return { x: r() * W, y: r() * Ht * 0.95, s: 0.35 + m * 1.1, c: r() < 0.3 ? 2 : r() < 0.5 ? 1 : 0 }; });
      const rad = [W * (0.12 + r() * 0.2), -Ht * 0.3], N = clamp(round(W / 80), 9, 16), M = [];
      for (let i = 0; i < N; i++) {
        const sp = 0.45 + 0.35 * r(), t00 = 120 + r() * 3200, px = W * (0.08 + 0.84 * r()), py = Ht * (0.05 + 0.5 * r());
        const u = nrm([px - rad[0], py - rad[1], 0]), len = min(W, Ht) * (0.25 + 0.35 * r()), dur = len / sp, br = 0.5 + 0.5 * r(), t0 = i < 5 ? ST - dur * (0.25 + 0.14 * i + 0.05 * r()) : t00;
        const tint = [[150, 255, 185], [255, 236, 170], [175, 205, 255]][r() < 0.6 ? 0 : r() < 0.5 ? 1 : 2];
        M.push({ t0, x: px, y: py, u, len, dur, br, tint, flare: r() < 0.55 ? 0.55 + r() * 0.3 : -1, train: br > 0.75 || i < 2, ph: r() * TAU });
      }
      const starCol = ['rgba(255,252,240,', 'rgba(205,222,255,', 'rgba(255,226,190,'];
      const TS = slow(H, ST, 0.15);
      return {
        dur: 4300, stillT: ST,
        frame(t) {
          t = TS(t);
          const GA = ctx.globalAlpha, va = sst(0, 650, t);
          ctx.globalAlpha = GA; veil(ctx, W, Ht, 0.93 * va, [7, 10, 26]); ctx.globalAlpha = GA * 0.2 * va; ctx.setTransform(D * cos(bang), D * sin(bang), -D * sin(bang), D * cos(bang), D * W / 2, D * Ht * 0.42); ctx.drawImage(band, -BL / 2, -BW / 2, BL, BW); ctx.setTransform(D, 0, 0, D, 0, 0);
          for (let c = 0; c < 3; c++) { ctx.beginPath(); for (const s of fixed) if (s.c === c) { ctx.moveTo(s.x + s.s, s.y); ctx.arc(s.x, s.y, s.s, 0, TAU); } ctx.fillStyle = starCol[c] + (0.85 * va * GA).toFixed(3) + ')'; ctx.globalAlpha = 1; ctx.fill(); }
          ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
          for (const m of M) {
            const a = t - m.t0; if (a < 0) continue; const s = a / m.dur;
            if (m.train && s > 0.3) {   // persistent train: a green wisp left behind, spreading and bending in the wind
              const ta = a - m.dur * 0.3, fa = sst(0, 250, ta) * (1 - sst(600, 2300, ta)); if (fa > 0) {
                const e = min(s, 0.95), wv = min(1, ta / 1800); ctx.beginPath();
                for (let k = 0; k <= 10; k++) { const q = 0.15 + (e - 0.15) * k / 10, off = sin(k * 0.5 + m.ph) * 14 * wv + sin(k * 1.3 + m.ph * 2) * 4 * wv; ctx.lineTo(m.x + m.u[0] * m.len * q - m.u[1] * off + 0.008 * ta, m.y + m.u[1] * m.len * q + m.u[0] * off); }
                ctx.strokeStyle = 'rgb(70,200,140)'; for (const [lw, al] of [[18, 0.025], [9, 0.04], [3, 0.05]]) { ctx.globalAlpha = GA * al * fa * m.br * va; ctx.lineWidth = lw * (0.4 + 0.8 * wv); ctx.stroke(); }
              }
            }
            if (s > 1) continue;
            const B = (0.35 + 0.65 * m.br) * pow(sin(PI * min(1, s * 1.08)), 0.6) * (1 + (m.flare > 0 ? 1.6 * exp(-pow((s - m.flare) / 0.05, 2)) : 0));
            const hx2 = m.x + m.u[0] * m.len * s, hy = m.y + m.u[1] * m.len * s, tl = m.len * min(s, 0.32), tx = hx2 - m.u[0] * tl, ty = hy - m.u[1] * tl;
            const g = ctx.createLinearGradient(hx2, hy, tx, ty); g.addColorStop(0, css([255, 255, 255], min(1, B))); g.addColorStop(0.25, css(m.tint, 0.55 * B)); g.addColorStop(1, css(m.tint, 0));
            ctx.globalAlpha = GA * va; ctx.strokeStyle = g; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(hx2, hy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.lineWidth = 1; ctx.stroke();
            ctx.globalAlpha = GA * va * 0.3; ctx.lineWidth = 7; ctx.stroke();
            const gz = 10 + 22 * B; ctx.globalAlpha = GA * va * min(1, B); ctx.drawImage(glow(mixc(m.tint, [255, 255, 255], 0.5)), hx2 - gz / 2, hy - gz / 2, gz, gz);
          }
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = GA;
        },
      };
    },
  };

  /* ================= Hex Burst: the tiles jump off the board ================= */
  // Lacquered hexagonal tiles, real prisms: each leaves its place on the board, tumbles through a whole number of
  // half-turns (so it comes down flat), grows as it rises toward the eye (true perspective), and lands with a small
  // bounce. The top face has a sanded bevel; sides and bevels are each lit by their own normal; shadows on the board
  // fall down and to the right, and soften and shrink away as the tile climbs.
  const hexes = {
    start(ctx, W, Ht, cx, cy, H, info) {
      const D = scaleOf(ctx), r = seedOf('hexes', info, W, Ht), rp = rampOf(info, H).map(hx), b = (info && info.board) || { left: cx - 260, top: cy - 240, width: 520, height: 480 };
      let cells = [], rr = b.width / 11;
      try { const sv = document.getElementById('board'), m = sv && sv.getScreenCTM && sv.getScreenCTM(); if (m && typeof CEN !== 'undefined' && CEN.length) { cells = CEN.map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]); rr = 46 * hypot(m.a, m.b); } } catch (e) { cells = []; }
      if (!cells.length) try {   // no board geometry in scope: read the tiles (and the empty slots) off the page
        const sv = document.getElementById('board'), pts = [], hs = []; for (const el of sv ? sv.querySelectorAll('g.tile, .gonehex') : []) { const q = el.getBoundingClientRect(); if (q.height < 10) continue; const c = [q.left + q.width / 2, q.top + q.height / 2]; if (pts.every((p) => hypot(p[0] - c[0], p[1] - c[1]) > q.height * 0.4)) { const f = el.matches('g.tile') && el.querySelector('[fill^="#"]'); c.push(f && /^#[0-9a-f]{6}$/i.test(f.getAttribute('fill')) ? f.getAttribute('fill') : null); pts.push(c); hs.push(q.height); } }
        if (pts.length >= 7) { cells = pts; hs.sort((x, y) => x - y); rr = hs[hs.length >> 1] * 0.47; }
      } catch (e) { cells = []; }
      if (!cells.length) for (let q = -2; q <= 2; q++) for (let s = -2; s <= 2; s++) { if (abs(q + s) > 2) continue; cells.push([cx + rr * sqrt(3) * (q + s / 2), cy + rr * 1.5 * s]); }
      const F = max(W, Ht) * 1.6, ST = 900, T = cells.map(([x, y, fc]) => {
        const dx = x - cx, dy = y - cy, dl = hypot(dx, dy) || 1, ang = dl < 4 ? r() * TAU : atan2(dy, dx) + (r() - 0.5) * 0.7, sp = 0.05 + r() * 0.12, tf = 1450 + r() * 450;
        return { x, y, d: dl * 0.55 + r() * 60, vx: cos(ang) * sp, vy: sin(ang) * sp - 0.03, tf, zm: F * (0.22 + r() * 0.2), beta: r() * TAU, k: 1 + floor(r() * 3), spin: (r() - 0.5) * 3.5, col: fc ? hx(fc) : rp[floor(r() * rp.length)] };
      });
      const hexV = Array.from({ length: 6 }, (_, i) => { const a = -PI / 2 + i * PI / 3; return [cos(a), sin(a)]; });
      const shHex = S.hsh || (S.hsh = (() => { const c = cnv(96, 96), x = c.getContext('2d'); for (let k = 0; k < 7; k++) { x.fillStyle = 'rgba(20,14,10,.075)'; x.beginPath(); for (let i = 0; i < 6; i++) { const a = -PI / 2 + i * PI / 3, rad = 30 + k * 2.4; x.lineTo(48 + cos(a) * rad, 48 + sin(a) * rad); } x.fill(); } return c; })());
      const mul = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
      const rgbStr = (c, k, sp) => `rgb(${G1(L1(c[0]) * k + sp)},${G1(L1(c[1]) * k + sp)},${G1(L1(c[2]) * k + sp)})`;
      const state = (p, t) => {
        const a = t - p.d; if (a <= 0) return null;
        const s = min(1, a / p.tf), g = 8 * p.zm / (p.tf * p.tf), vz = 0.5 * g * p.tf; let z, ex;
        if (a < p.tf) { z = vz * a - 0.5 * g * a * a; ex = a; } else { const a2 = a - p.tf, t2 = p.tf * 0.22, v2 = 0.5 * g * t2; z = a2 < t2 ? v2 * a2 - 0.5 * g * a2 * a2 : 0; ex = p.tf + 260 * (1 - exp(-a2 / 260)); }
        const th = p.k * PI * s, ps = p.spin * s, cb = cos(p.beta), sb = sin(p.beta), c = cos(th), sn = sin(th), C1 = 1 - c;
        const Ra = [c + cb * cb * C1, cb * sb * C1, sb * sn, cb * sb * C1, c + sb * sb * C1, -cb * sn, -sb * sn, cb * sn, c];
        const cz = cos(ps), sz = sin(ps), M = [cz * Ra[0] - sz * Ra[3], cz * Ra[1] - sz * Ra[4], cz * Ra[2] - sz * Ra[5], sz * Ra[0] + cz * Ra[3], sz * Ra[1] + cz * Ra[4], sz * Ra[2] + cz * Ra[5], Ra[6], Ra[7], Ra[8]];
        return { x: p.x + p.vx * ex, y: p.y + p.vy * ex, z: max(0, z), M };
      };
      const TS = slow(H, ST, 0.2);
      return {
        dur: 3600, stillT: ST,
        frame(t) {
          t = TS(t);
          const GA = ctx.globalAlpha, L = [];
          for (const p of T) { const st = state(p, t); if (st) L.push([p, st]); }
          for (const [p, st] of L) { const h = st.z / p.zm, sc = rr / 30 * (1 + h * 0.5), ox = (0.18 + h * 0.9) * rr, oy = (0.26 + h * 1.3) * rr; ctx.globalAlpha = GA * (0.5 - 0.3 * h); ctx.drawImage(shHex, st.x + ox - 48 * sc, st.y + oy - 48 * sc, 96 * sc, 96 * sc); }
          ctx.globalAlpha = GA; L.sort((a, b) => a[1].z - b[1].z);
          const th = rr * 0.24, cX = W / 2, cY = Ht / 2;
          for (const [p, st] of L) {
            const pf = F / (F - st.z), proj = (v) => { const w = mul(st.M, v); const q = F / (F - st.z - w[2]); return [cX + (st.x + w[0] - cX) * q, cY + (st.y + w[1] - cY) * q]; };
            const top = mul(st.M, [0, 0, 1]), up = top[2] >= 0, zf = up ? th / 2 : -th / 2, nf = up ? top : top.map((v) => -v);
            const out = hexV.map(([x, y]) => proj([x * rr, y * rr, zf])), back = hexV.map(([x, y]) => proj([x * rr, y * rr, -zf]));
            for (let i = 0; i < 6; i++) {   // sides that face the eye
              const j = (i + 1) % 6, mid = [(hexV[i][0] + hexV[j][0]) / 2, (hexV[i][1] + hexV[j][1]) / 2, 0], n = mul(st.M, nrm(mid)); if (n[2] <= 0.01) continue;
              const li = max(0, n[0] * LV[0] + n[1] * LV[1] + n[2] * LV[2]);
              ctx.fillStyle = rgbStr(p.col, 0.16 + 0.55 * li, 0); ctx.beginPath(); ctx.moveTo(...out[i]); ctx.lineTo(...out[j]); ctx.lineTo(...back[j]); ctx.lineTo(...back[i]); ctx.closePath(); ctx.fill();
            }
            const inn = hexV.map(([x, y]) => proj([x * rr * 0.83, y * rr * 0.83, zf + (up ? 1 : -1) * rr * 0.05]));
            for (let i = 0; i < 6; i++) {   // the bevel: six facets tipped out from the face
              const j = (i + 1) % 6, mid = nrm([(hexV[i][0] + hexV[j][0]) * 0.5, (hexV[i][1] + hexV[j][1]) * 0.5, 1.2 * (up ? 1 : -1)]), n = mul(st.M, mid), nn = up ? n : n;
              const li = max(0, nn[0] * LV[0] + nn[1] * LV[1] + nn[2] * LV[2]) / LV[2], sp = pow(max(0, nn[0] * HV[0] + nn[1] * HV[1] + nn[2] * HV[2]), 60) * 0.5;
              ctx.fillStyle = rgbStr(p.col, 0.2 + 0.8 * li, sp); ctx.beginPath(); ctx.moveTo(...out[i]); ctx.lineTo(...out[j]); ctx.lineTo(...inn[j]); ctx.lineTo(...inn[i]); ctx.closePath(); ctx.fill();
            }
            const li = max(0, nf[0] * LV[0] + nf[1] * LV[1] + nf[2] * LV[2]) / LV[2], sp = pow(max(0, nf[0] * HV[0] + nf[1] * HV[1] + nf[2] * HV[2]), 90) * 0.55;
            ctx.fillStyle = rgbStr(p.col, 0.25 + 0.75 * li, sp); ctx.beginPath(); inn.forEach((q) => ctx.lineTo(...q)); ctx.closePath(); ctx.fill();
            // lacquer: a broad soft sheen across the flat face
            const g = ctx.createLinearGradient(inn[5][0], inn[5][1], inn[2][0], inn[2][1]); g.addColorStop(0, `rgba(255,255,255,${(0.16 * li * pf).toFixed(3)})`); g.addColorStop(0.5, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fill();
          }
        },
      };
    },
  };

  /* ================= Ticker Tape: curled paper strips ================= */
  // Ticker tape is a narrow paper ribbon that keeps the curl of its roll. Each strip is modelled in 3D as a curled,
  // slightly twisted band; as it tumbles its width foreshortens to an edge and its two faces swing toward and away
  // from the light. Strips are thrown in, slow to a flutter (terminal velocity), and cast faint shadows on the page.
  // Most are cream newsprint with a printed line of quotes; some are coloured stock.
  const ticker = {
    start(ctx, W, Ht, cx, cy, H, info) {
      const D = scaleOf(ctx), r = seedOf('ticker', info, W, Ht), rp = rampOf(info, H), ST = 2000;
      const PAPER = [[243, 237, 220], [236, 232, 214]], cols = PAPER.concat([...new Set(rp)].sort(() => r() - 0.5).slice(0, 3).map(hx)), LEV = [0.55, 0.72, 0.86, 1];
      const fills = cols.map((c) => LEV.map((k) => `rgb(${G1(L1(c[0]) * k)},${G1(L1(c[1]) * k)},${G1(L1(c[2]) * k)})`));
      const n = clamp(round(W * Ht / 4800), 60, 200), sc = clamp(min(W, Ht) / 820, 0.65, 1.1), Sx = [];
      const v0 = 1.1, tau = 480, trav = (vt, d) => vt * d + (v0 - vt) * tau * (1 - exp(-d / tau));
      for (let i = 0; i < n; i++) {
        const long = i < 7, len = sc * (long ? 130 + r() * 110 : 16 + r() * 26), vt = 0.1 + r() * 0.14, yS = Ht * (-0.05 + 1.02 * r());
        let y0 = yS - trav(vt, ST); if (y0 > -len) y0 = -len - r() * 60;
        const ax = nrm([r() - 0.5, r() - 0.5, r() - 0.5]), ci = r() < 0.72 ? (r() < 0.5 ? 0 : 1) : 2 + floor(r() * (cols.length - 2));
        Sx.push({ len, w: sc * (long ? 5.5 : 3.6 + r() * 1.4), Rc: len * (long ? 0.2 + r() * 0.2 : 0.35 + r() * 0.9) * (r() < 0.5 ? -1 : 1), tw: (r() - 0.5) * (long ? 0.03 : 0.08), x0: r() * W, y0, vt, ax, om: (0.002 + r() * 0.004) * (long ? 0.5 : 1), a0: r() * TAU, sw: 10 + r() * 30, sf: 0.0008 + r() * 0.001, ph: r() * TAU, ci, print: ci < 2 && r() < 0.6, N: long ? 18 : 5 });
      }
      const rot = (ax, an) => { const [x, y, z] = ax, c = cos(an), s = sin(an), C = 1 - c; return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C]; };
      const bins = cols.map(() => LEV.map(() => [])), shadow = [], prints = [];
      const TS = slow(H, ST, 0.25);
      return {
        dur: 4200, stillT: ST,
        frame(t) {
          t = TS(t);
          const GA = ctx.globalAlpha; for (const b of bins) for (const q of b) q.length = 0; shadow.length = 0; prints.length = 0;
          for (const s of Sx) {
            const px = s.x0 + s.sw * sin(t * s.sf + s.ph) + 0.015 * t, py = s.y0 + trav(s.vt, t); if (py < -s.len * 1.2 || py > Ht + s.len * 1.2) continue;
            const M = rot(s.ax, s.a0 + s.om * t), P = [], Wv = [], Nv = [];
            for (let k = 0; k <= s.N; k++) {
              const u = (k / s.N - 0.5) * s.len, al = u / s.Rc, ph = s.tw * u, ca = cos(al), sa = sin(al), cp = cos(ph), sp = sin(ph);
              const c = [s.Rc * sa, 0, s.Rc * (1 - ca)], N0 = [-sa, 0, ca], w = [N0[0] * sp, cp, N0[2] * sp], nn = [N0[0] * cp, -sp, N0[2] * cp];
              const m = (v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
              const cc = m(c), ww = m(w); P.push([px + cc[0], py + cc[1]]); Wv.push([ww[0] * s.w / 2, ww[1] * s.w / 2]); Nv.push(m(nn));
            }
            for (let k = 0; k < s.N; k++) {
              const n0 = Nv[k], f = n0[2] >= 0 ? 1 : -1, li = (n0[0] * LV[0] + n0[1] * LV[1] + n0[2] * LV[2]) * f, lv = clamp(round((li + 0.2) * 2.6), 0, 3);
              const a = P[k], b = P[k + 1], wa = Wv[k], wb = Wv[k + 1], q = [a[0] + wa[0], a[1] + wa[1], b[0] + wb[0], b[1] + wb[1], b[0] - wb[0], b[1] - wb[1], a[0] - wa[0], a[1] - wa[1]];
              bins[s.ci][lv].push(q); shadow.push(q);
              if (s.print && f > 0 && abs(n0[2]) > 0.5) prints.push([a[0], a[1], b[0], b[1]]);
            }
          }
          const quads = (list, dx, dy) => { ctx.beginPath(); for (const q of list) { ctx.moveTo(q[0] + dx, q[1] + dy); ctx.lineTo(q[2] + dx, q[3] + dy); ctx.lineTo(q[4] + dx, q[5] + dy); ctx.lineTo(q[6] + dx, q[7] + dy); ctx.closePath(); } };
          ctx.globalAlpha = GA * 0.12; ctx.fillStyle = '#2a2018'; quads(shadow, 5 * sc, 9 * sc); ctx.fill(); ctx.globalAlpha = GA;
          bins.forEach((b, ci) => b.forEach((list, li) => { if (!list.length) return; ctx.fillStyle = fills[ci][li]; quads(list, 0, 0); ctx.fill(); ctx.strokeStyle = fills[ci][max(0, li - 1)]; ctx.lineWidth = 0.35; ctx.stroke(); }));
          if (prints.length) { ctx.beginPath(); for (const p of prints) { ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); } ctx.setLineDash([1.6, 1.2, 0.8, 2.2]); ctx.strokeStyle = 'rgba(70,58,110,.55)'; ctx.lineWidth = 1.1 * sc; ctx.stroke(); ctx.setLineDash([]); }
        },
      };
    },
  };

  /* ================= Party Poppers: paper cones, streamers, confetti ================= */
  // A popper is a rolled card cone wrapped in printed paper, a foil band at the mouth, a pull-string at the tip. Pulled,
  // a friction charge pops: a puff of smoke, a kick, and a load of paper. Serpentine streamers are paper ribbons wound
  // into tight coils: they fly out along drag-and-gravity arcs, uncoil as they go, and then hang and sink, still springy.
  // Tissue confetti is thrown in a cone, loses its speed almost at once, and flutters down, flipping between its faces.
  const POP = { L: 66, RM: 15.5, RT: 4.2, K: 2.4 };
  const popperSpr = (c1, c2, side) => {
    const key = 'pp' + c1 + c2 + side; if (S[key]) return S[key];
    const { L, RM, RT, K } = POP, W0 = (RM + 3) * 2, H0 = L + 10, A = hx(c1).map(L1), B = hx(c2).map(L1), GO = [0.78, 0.52, 0.16];
    const ang = side * 0.52, lc = cos(-ang), ls = sin(-ang), Lx = LV[0] * lc - LV[1] * ls, Ly = LV[0] * ls + LV[1] * lc, Lz = LV[2];   // the light, in the cone's own frame
    const Hh = nrm([Lx, Ly, Lz + 1]);
    const c = bake(W0 * K, H0 * K, (d, w, h) => {
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const u = (px + 0.5) / K - W0 / 2, v = (py + 0.5) / K - 6, i = (py * w + px) * 4;
        // the cap: a domed tissue disc over the mouth, seen a little from above
        const ce = hypot(u / RM, (v - 0.5) / (RM * 0.36));
        if (v < 1 && ce < 1.04) { const nz = sqrt(max(0, 1 - ce * ce)), n = nrm([u / RM * 0.6, -0.8 - nz * 0.2, 0.5]), li = max(0, n[0] * Lx + n[1] * Ly + n[2] * Lz), fib = 0.92 + 0.08 * fbm(u * 0.9, v * 0.9, 3, 2); const col = B.map((q) => q * (0.35 + 0.75 * li) * fib + 0.04); d[i] = G1(col[0]); d[i + 1] = G1(col[1]); d[i + 2] = G1(col[2]); d[i + 3] = clamp((1 - ce) * RM * K * 0.4 + 0.5, 0, 1) * 255; continue; }
        if (v < 0 || v > L) continue; const q = v / L, rad = RM - (RM - RT) * pow(q, 0.92), xn = u / rad; if (abs(xn) > 1.04) continue;
        const nz = sqrt(max(0, 1 - xn * xn)), n = nrm([xn * nz * 1.0, -(RM - RT) / L * 1.4, nz]), li = max(0, n[0] * Lx + n[1] * Ly + n[2] * Lz), hd = max(0, n[0] * Hh[0] + n[1] * Hh[1] + n[2] * Hh[2]);
        const th = Math.asin(clamp(xn, -1, 1)), foil = v < 7.5, rim = v < 2.2;
        let col;
        if (foil) { const crink = 0.75 + 0.5 * fbm(u * 1.3, v * 2.2, 11, 3); col = GO.map((g2) => g2 * (0.15 + 0.5 * li) + g2 * pow(hd, 18) * 2.4 * crink + pow(hd, 60) * 0.8); if (rim) col = col.map((x2) => x2 * 1.15 + 0.04); }
        else { const st = ((th / PI * 2.2 + v / 8.5) % 1 + 1) % 1, pat = st < 0.5 ? A : [0.86, 0.84, 0.78], edge = sst(0.0, 0.06, abs(st - 0.5)) * sst(0, 0.06, min(st, 1 - st)); col = pat.map((x2) => x2 * (0.12 + 0.88 * li) * (0.88 + 0.12 * edge) + pow(hd, 8) * 0.05); }
        d[i] = G1(col[0]); d[i + 1] = G1(col[1]); d[i + 2] = G1(col[2]); d[i + 3] = clamp((1.04 - abs(xn)) * rad * K * 0.9, 0, 1) * 255;
      }
    });
    return (S[key] = { c, W0, H0 });
  };
  const nova = {
    start(ctx, W, Ht, cx, cy, H, info) {
      const D = scaleOf(ctx), r = seedOf('nova', info, W, Ht), rp = [...new Set(rampOf(info, H))], ST = 1250, sc = clamp(min(W, Ht) / 780, 0.7, 1.2);
      const pick = () => rp[floor(r() * rp.length)], SK = smoke();
      const pops = [-1, 1].map((sd) => {
        const fire = sd < 0 ? 260 : 540, bx = W / 2 + sd * min(W * 0.36, 330), by = Ht - 50 * sc, aim = -PI / 2 - sd * 0.5;
        const c1 = rp[sd < 0 ? 0 : floor(rp.length / 2)] || '#e8553f', c2 = rp[sd < 0 ? floor(rp.length * 0.7) : 1] || '#f4b740';
        const spr = popperSpr(c1, c2, -sd), mx = bx + cos(aim) * POP.L * 0.5 * sc * 1.05, my = by + sin(aim) * POP.L * 0.5 * sc * 1.05;
        const strm = Array.from({ length: 10 }, () => { const a = aim + (r() - 0.5) * 1.1, tau = 430 + r() * 160, v = Ht * (0.42 + 0.3 * r()) / tau; return { a, v, tau, vt: 0.1 + r() * 0.05, len: sc * (110 + r() * 120), col: hx(pick()), rho: sc * (6.5 + r() * 2.5), pitch: sc * (11 + r() * 5), spin: (r() - 0.5) * 0.02, ph: r() * TAU }; });
        const conf = Array.from({ length: 70 }, () => { const a = aim + (r() - 0.5) * 1.0, v = Ht * (0.2 + 0.4 * r()) / 210; return { a, v, tau: 150 + r() * 120, vt: 0.05 + r() * 0.05, fw: 0.004 + r() * 0.006, ff: 0.002 + r() * 0.003, sw: 10 + r() * 22, ph: r() * TAU, rot: r() * TAU, s: sc * (4 + r() * 3.5), col: hx(pick()), round: r() < 0.3 }; });
        return { sd, fire, bx, by, aim, spr, mx, my, strm, conf };
      });
      const traj = (o, p, a) => { const e = 1 - exp(-a / p.tau); return [o.mx + cos(p.a) * p.v * p.tau * e, o.my + sin(p.a) * p.v * p.tau * e + p.vt * (a - p.tau * e)]; };
      const shades = new Map(), shade = (c, k) => { const key = c.join() + k; let s = shades.get(key); if (!s) { s = `rgb(${G1(L1(c[0]) * k)},${G1(L1(c[1]) * k)},${G1(L1(c[2]) * k)})`; shades.set(key, s); } return s; };
      const TS = slow(H, ST, 0.2);
      return {
        dur: 4200, stillT: ST,
        frame(t) {
          t = TS(t);
          const GA = ctx.globalAlpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          for (const o of pops) {
            const a = t - o.fire; if (a < 0) continue;
            for (let k = 0; k < 4; k++) { const e = 1 - exp(-a / (260 + k * 90)), rr = sc * (6 + 34 * e + k * 4), x = o.mx + cos(o.aim + (k - 1.5) * 0.25) * 60 * sc * e * (0.5 + k * 0.3), y = o.my + sin(o.aim + (k - 1.5) * 0.25) * 60 * sc * e - 0.01 * a; ctx.globalAlpha = GA * 0.4 * exp(-a / 650); ctx.drawImage(SK, x - rr, y - rr, rr * 2, rr * 2); }
            ctx.globalAlpha = GA;
            for (const p of o.strm) {   // serpentine: points along the flown path, wound around it in a relaxing coil
              const hd = traj(o, p, a), hang = sst(700, 2600, a), M = Math.ceil(p.len / p.pitch * 7), pts = [];
              let pa = a, prev = hd, acc = 0; const step = p.len / M;
              for (let k = 0; k <= M; k++) {
                const want = k * step; while (acc < want && pa > 0) { pa = max(0, pa - 6); const q = traj(o, p, pa); acc += hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; }
                const along = acc < want ? [o.mx, o.my] : prev, hangP = [hd[0] + sin(k * 0.35 + p.ph + t * 0.0012) * 10 * sc * hang, hd[1] + want * 0.85];
                const cx2 = mix(along[0], hangP[0], hang), cy2 = mix(along[1], hangP[1], hang), nxt = k ? pts[k - 1] : null;
                const dx = nxt ? cx2 - nxt.cx : cos(p.a), dy = nxt ? cy2 - nxt.cy : sin(p.a), dl = hypot(dx, dy) || 1, ea = 1 - exp(-a / 650), ph = want / (p.pitch * (1 + 1.6 * ea)) * TAU + p.ph + p.spin * a, rho = p.rho * (1 - 0.35 * ea) * min(1, want / 12);
                pts.push({ cx: cx2, cy: cy2, x: cx2 - dy / dl * rho * cos(ph) + dx / dl * rho * 0.7 * sin(ph), y: cy2 + dx / dl * rho * cos(ph) + dy / dl * rho * 0.7 * sin(ph), z: sin(ph) });
              }
              if (a < 40) continue;
              for (let pass = 0; pass < 3; pass++) {   // back of the coil, then the edge-on turns, then the front, lit
                ctx.beginPath(); for (let k = 1; k < pts.length; k++) { const z = (pts[k].z + pts[k - 1].z) / 2, bin = z < -0.35 ? 0 : z < 0.35 ? 1 : 2; if (bin !== pass) continue; ctx.moveTo(pts[k - 1].x, pts[k - 1].y); ctx.lineTo(pts[k].x, pts[k].y); }
                ctx.strokeStyle = shade(p.col, [0.5, 0.78, 1.05][pass]); ctx.lineWidth = sc * [3, 1.8, 3.4][pass]; ctx.stroke();
              }
            }
            for (const p of o.conf) {   // tissue confetti
              const e = 1 - exp(-a / p.tau), fl = sst(200, 900, a), x = o.mx + cos(p.a) * p.v * p.tau * e + sin(a * p.ff + p.ph) * p.sw * fl, y = o.my + sin(p.a) * p.v * p.tau * e + p.vt * (a - p.tau * e);
              if (y > Ht + 10) continue; const fc = cos(a * p.fw + p.ph), rt = p.rot + a * p.fw * 0.6, k = 0.6 + 0.45 * abs(fc) * (fc > 0 ? 1 : 0.8);
              ctx.setTransform(D * cos(rt), D * sin(rt), -D * sin(rt) * fc, D * cos(rt) * fc, D * x, D * y); ctx.fillStyle = shade(p.col, +k.toFixed(2));
              if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.s * 0.5, 0, TAU); ctx.fill(); } else ctx.fillRect(-p.s / 2, -p.s * 0.4, p.s, p.s * 0.8);
            }
            ctx.setTransform(D, 0, 0, D, 0, 0);
          }
          for (const o of pops) {   // the poppers, with their kick, and the string pulled from the tip
            const a = t - o.fire, kick = a > 0 ? 7 * sc * exp(-a / 160) * (1 - exp(-a / 18)) : 0, wob = a > 0 ? 0.08 * exp(-a / 260) * sin(a / 55) : 0, rot = o.aim + PI / 2 + wob;
            const x = o.bx - cos(o.aim) * kick, y = o.by - sin(o.aim) * kick, k = sc;
            const tipx = x - cos(o.aim) * POP.L * 0.5 * k, tipy = y - sin(o.aim) * POP.L * 0.5 * k, pull = a > 0 ? min(1, a / 120) : 0;
            ctx.beginPath(); ctx.moveTo(tipx, tipy); ctx.quadraticCurveTo(tipx - o.sd * 6 * k, tipy + 14 * k, tipx + o.sd * (4 - 16 * pull) * k, tipy + (26 + 10 * pull) * k); ctx.strokeStyle = 'rgba(245,240,226,.95)'; ctx.lineWidth = 1.3 * k; ctx.stroke(); ctx.strokeStyle = 'rgba(60,50,40,.35)'; ctx.lineWidth = 0.5 * k; ctx.stroke();
            ctx.setTransform(D * cos(rot) * k, D * sin(rot) * k, -D * sin(rot) * k, D * cos(rot) * k, D * x, D * y);
            ctx.drawImage(o.spr.c, -o.spr.W0 / 2, -POP.L / 2 - 6, o.spr.W0, o.spr.H0);
            if (a > 0) {   // fired: the cap is gone, the mouth is a dark hole with a torn tissue edge
              ctx.fillStyle = '#1a1512'; ctx.beginPath(); ctx.ellipse(0, -POP.L / 2 + 0.6, POP.RM * 0.86, POP.RM * 0.3, 0, 0, TAU); ctx.fill();
              ctx.strokeStyle = 'rgba(255,250,235,.5)'; ctx.lineWidth = 0.8; ctx.stroke();
            }
            ctx.setTransform(D, 0, 0, D, 0, 0);
          }
          ctx.globalAlpha = GA;
        },
      };
    },
  };

  /* ================= Disco Ball: a mirror ball under two spotlights ================= */
  // Hundreds of small flat mirrors glued in rings on a sphere, each set a little askew; the grout shows between them.
  // Each mirror reflects the dark room, except the few that catch a spotlight and blaze. Every mirror also throws its
  // own patch of the spotlight onto the wall behind (the page): the patch lands where the reflected beam meets the wall,
  // is stretched where it strikes at a slant, and grows and dims with distance. The ball turns slowly (about 1 rpm),
  // so the patches sweep together across the room. The room dims as it comes down and the lights warm up.
  const disco = {
    start(ctx, W, Ht, cx, cy, H, info) {
      const D = scaleOf(ctx), r = seedOf('disco', info, W, Ht), ST = 1500;
      const br = clamp(min(W, Ht) * 0.075, 30, 58), bx = W / 2, by0 = clamp(Ht * 0.15, br + 26, 150), NR = 18, F = [];
      for (let j = 0; j < NR; j++) { const lat = -PI / 2 + (j + 0.5) * PI / NR, nj = max(6, round(2 * NR * cos(lat))), off = r() * TAU; for (let k = 0; k < nj; k++) F.push({ lat, lon: off + k * TAU / nj, dl: TAU / nj, dp: PI / NR, jx: (r() - 0.5) * 0.09, jy: (r() - 0.5) * 0.09, sp: r(), tint: r() }); }
      const gel = vivid(rampOf(info, H), 1)[0], lights = [{ d: nrm([0.62, 0.42, -0.66]), c: [255, 240, 214], k: 1 }, { d: nrm([-0.74, -0.06, -0.67]), c: mixc(gel, [255, 255, 255], 0.2), k: 0.85 }];
      const spotSpr = (c) => { const k = 'ds' + c.map((v) => v | 0).join(); if (S[k]) return S[k]; const g = cnv(48, 48), x = g.getContext('2d'); x.filter = 'blur(3px)'; x.fillStyle = css(c, 0.9); x.beginPath(); x.roundRect ? x.roundRect(12, 12, 24, 24, 6) : x.rect(12, 12, 24, 24); x.fill(); x.filter = 'none'; const gr = x.createRadialGradient(24, 24, 2, 24, 24, 22); gr.addColorStop(0, css(c, 0.35)); gr.addColorStop(1, css(c, 0)); x.fillStyle = gr; x.fillRect(0, 0, 48, 48); return (S[k] = g); };
      const flare = S.dflare || (S.dflare = (() => { const g = cnv(64, 64), x = g.getContext('2d'); x.drawImage(glow([255, 250, 235]), 16, 16, 32, 32); x.globalCompositeOperation = 'lighter'; for (const [w, h] of [[30, 1.2], [1.2, 30]]) { const gr = x.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(32 - w, 32 - h, w * 2, h * 2); } return g; })());
      const spots = lights.map((L) => spotSpr(L.c)), Dz = max(W, Ht) * 0.3, om = TAU / 40000;
      const ballY = (t) => { const s = clamp(t / 900, 0, 1), e = 1 - pow(1 - s, 3); return by0 - (1 - e) * (by0 + br + 40) + (t > 900 ? 3 * exp(-(t - 900) / 260) * sin((t - 900) / 95) : 0); };
      const TS = slow(H, ST, 0.5);
      return {
        dur: 4400, stillT: ST,
        frame(t) {
          t = TS(t);
          const GA = ctx.globalAlpha, on = sst(500, 1150, t), by = ballY(t), ps = om * t + 0.4;
          veil(ctx, W, Ht, 0.88 * sst(0, 700, t), [12, 8, 18]);
          // the spotlights' beams, faint in the haze
          ctx.globalCompositeOperation = 'lighter';
          lights.forEach((L, i) => { const sx = bx - L.d[0] * 900, sy = by - L.d[1] * 900, g = ctx.createLinearGradient(sx, sy, bx, by); g.addColorStop(0, css(L.c, 0)); g.addColorStop(1, css(L.c, 0.04 * on)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx - L.d[1] * 30, sy + L.d[0] * 30); ctx.lineTo(bx - L.d[1] * br, by + L.d[0] * br); ctx.lineTo(bx + L.d[1] * br, by - L.d[0] * br); ctx.lineTo(sx + L.d[1] * 30, sy - L.d[0] * 30); ctx.fill(); });
          // the patches each mirror throws on the wall
          const glints = [];
          if (on > 0) for (const f of F) {
            const lo = f.lon + ps, cl = cos(f.lat), n = nrm([cl * sin(lo) + f.jx, sin(f.lat) + f.jy, cl * cos(lo)]);
            lights.forEach((L, li) => {
              const dn = L.d[0] * n[0] + L.d[1] * n[1] + L.d[2] * n[2]; if (dn >= 0) return;
              const rx = L.d[0] - 2 * dn * n[0], ry = L.d[1] - 2 * dn * n[1], rz = L.d[2] - 2 * dn * n[2]; if (rz > -0.12) return;
              const s = Dz / -rz, x = bx + n[0] * br + rx * s, y = by + n[1] * br + ry * s; if (x < -60 || x > W + 60 || y < -60 || y > Ht + 60) return;
              const dist = hypot(rx, ry) * s, el = min(2.4, 1 / -rz), sz = (4 + dist * 0.011) * (0.8 + 0.4 * f.sp), I = L.k * on * (0.45 + 0.55 * sqrt(-dn)) / (1 + pow(dist / (Dz * 2.6), 2)), an = atan2(ry, rx);
              ctx.globalAlpha = GA * min(1, I); ctx.setTransform(D * cos(an) * el * sz / 24, D * sin(an) * el * sz / 24, -D * sin(an) * sz / 24, D * cos(an) * sz / 24, D * x, D * y); ctx.drawImage(spots[li], -24, -24);
            });
          }
          ctx.setTransform(D, 0, 0, D, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = GA;
          // chain and cap
          ctx.lineWidth = 1.3; for (let y = by - br - 6, k = 0; y > -8; y -= 4.6, k++) { ctx.strokeStyle = k % 2 ? 'rgba(150,150,160,.95)' : 'rgba(90,90,100,.95)'; ctx.beginPath(); if (k % 2) ctx.ellipse(bx, y, 1.9, 3, 0, 0, TAU); else { ctx.moveTo(bx, y - 3); ctx.lineTo(bx, y + 3); } ctx.stroke(); }
          const cg = ctx.createLinearGradient(bx - 6, 0, bx + 6, 0); cg.addColorStop(0, '#d9d9de'); cg.addColorStop(0.5, '#7d7f88'); cg.addColorStop(1, '#3d3e45'); ctx.fillStyle = cg; ctx.fillRect(bx - 5, by - br - 7, 10, 8);
          // the ball: grout, then each visible mirror coloured by what it reflects
          ctx.fillStyle = '#121216'; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
          for (const f of F) {
            const lo = f.lon + ps, cl = cos(f.lat); if (cl * cos(lo) < 0.02) continue;
            const n = nrm([cl * sin(lo) + f.jx, sin(f.lat) + f.jy, cl * cos(lo)]), rv = [2 * n[2] * n[0], 2 * n[2] * n[1], 2 * n[2] * n[2] - 1];
            const rc = f.tint < 0.5 ? [1, 0.93, 0.85] : f.tint < 0.75 ? lights[1].c.map((v) => v / 255) : [0.75, 0.8, 1]; let e = [0.018, 0.018, 0.024].map((v, i) => v + (rv[1] > 0 ? 0.06 * rv[1] * [1, 0.85, 0.75][i] : 0.015 * -rv[1]) + 0.42 * pow(f.sp, 5) * rc[i] * on), hot = 0;
            lights.forEach((L) => { const q = -(rv[0] * L.d[0] + rv[1] * L.d[1] + rv[2] * L.d[2]), I = sst(0.975, 0.997, q) * on * 4; if (I > 0) { e = e.map((v, i) => v + I * L.c[i] / 255); hot = max(hot, I); } });
            const corner = (dl, dp) => { const la = f.lat + dp * 0.43, lo2 = lo + dl * 0.43, c2 = cos(la); return [bx + br * c2 * sin(lo2), by + br * sin(la)]; };
            ctx.fillStyle = `rgb(${G1(e[0] * 0.92)},${G1(e[1] * 0.96)},${G1(e[2])})`; ctx.beginPath(); ctx.moveTo(...corner(-f.dl, -f.dp)); ctx.lineTo(...corner(f.dl, -f.dp)); ctx.lineTo(...corner(f.dl, f.dp)); ctx.lineTo(...corner(-f.dl, f.dp)); ctx.fill();
            if (hot > 0.8) glints.push([bx + br * cl * sin(lo), by + br * sin(f.lat), min(1, hot / 3)]);
          }
          const rg = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.35, br * 0.2, bx, by, br); rg.addColorStop(0, 'rgba(255,255,255,0)'); rg.addColorStop(0.8, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,.45)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
          ctx.globalCompositeOperation = 'lighter'; for (const [x, y, k] of glints) { const s = 10 + 22 * k; ctx.globalAlpha = GA * k; ctx.drawImage(flare, x - s / 2, y - s / 2, s, s); }
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = GA;
        },
      };
    },
  };

  /* ================= panel previews (cheap vector art, 56×42) ================= */
  const PV = {
    balloons: () => { const id = uid(); const b = (x, y, s, c, h) => `<path d="M${f1(x)} ${f1(y + 11 * s)}q${f1(3 * s)} ${f1(5 * s)} ${f1(-1 * s)} ${f1(9 * s)}t${f1(1 * s)} ${f1(7 * s)}" stroke="${c}" stroke-width=".7" fill="none"/><ellipse cx="${f1(x + 1.4 * s)}" cy="${f1(y + 1.8 * s)}" rx="${f1(8.6 * s)}" ry="${f1(10.2 * s)}" fill="#000" opacity=".22"/><path d="M${f1(x)} ${f1(y - 10 * s)}c${f1(-6 * s)} 0 ${f1(-8.6 * s)} ${f1(5 * s)} ${f1(-8.6 * s)} ${f1(9 * s)}c0 ${f1(5 * s)} ${f1(4.6 * s)} ${f1(9.5 * s)} ${f1(7.6 * s)} ${f1(10.5 * s)}h${f1(2 * s)}c${f1(3 * s)} ${f1(-1 * s)} ${f1(7.6 * s)} ${f1(-5.5 * s)} ${f1(7.6 * s)} ${f1(-10.5 * s)}c0 ${f1(-4 * s)} ${f1(-2.6 * s)} ${f1(-9 * s)} ${f1(-8.6 * s)} ${f1(-9 * s)}z" fill="url(#${id}${h})"/><path d="M${f1(x - 1.3 * s)} ${f1(y + 10.6 * s)}h${f1(2.6 * s)}l${f1(-0.5 * s)} ${f1(1.6 * s)}h${f1(-1.6 * s)}z" fill="${c}"/><rect x="${f1(x - 5.2 * s)}" y="${f1(y - 6.6 * s)}" width="${f1(2.6 * s)}" height="${f1(3.4 * s)}" rx=".5" fill="#fff" opacity=".75" transform="rotate(-18 ${f1(x)} ${f1(y)})"/>`;
      const g = (h, c, d) => `<radialGradient id="${id}${h}" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="${c}"/><stop offset=".7" stop-color="${d}"/><stop offset="1" stop-color="${d}" stop-opacity=".95"/></radialGradient>`;
      return SV(`<defs>${g('a', '#f37a62', '#a8261a')}${g('b', '#f8cf62', '#b77b0c')}${g('c', '#5fc8b7', '#176b5f')}</defs>${b(-13, -4, 1, '#a8261a', 'a')}${b(13, -6, 0.9, '#b77b0c', 'b')}${b(1, 1, 1.05, '#176b5f', 'c')}`); },
    fireworks: () => { let s = ''; for (let k = 0; k < 22; k++) { const a = k / 22 * TAU, x = -8 + cos(a) * 13, y = -5 + sin(a) * 13 + 2; s += `<path d="M${f1(-8 + cos(a) * 5)} ${f1(-5 + sin(a) * 5)}L${f1(x)} ${f1(y)}" stroke="#ff6a8a" stroke-width=".9" stroke-linecap="round" opacity=".8"/><circle cx="${f1(x)}" cy="${f1(y)}" r="1.1" fill="#ffe1ea"/>`; } for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, x = 15 + cos(a) * 9; s += `<path d="M15 -9Q${f1(15 + cos(a) * 8)} ${f1(-9 + sin(a) * 8)} ${f1(x)} ${f1(-9 + sin(a) * 9 + 9)}" stroke="#ffb54d" stroke-width=".8" fill="none" opacity=".75"/>`; } const id = uid(); return SV(`<defs><radialGradient id="${id}"><stop offset="0" stop-color="#ff7a9a" stop-opacity=".45"/><stop offset="1" stop-color="#ff7a9a" stop-opacity="0"/></radialGradient></defs><circle cx="-8" cy="-3" r="16" fill="url(#${id})"/>${s}`, '#0b1022'); },
    letters: () => { const t = (x, y, a, ch, s) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><rect x="-6.5" y="-5.5" width="14" height="14" rx="2.6" fill="#1b130c" opacity=".3"/><rect x="-7.6" y="-6.6" width="14" height="14" rx="2.6" fill="#8a6538"/><rect x="-8" y="-8" width="14" height="14" rx="2.6" fill="#e9c995"/><path d="M-7 -4.5c3 .4 8 -.5 12 .2M-7 1.5c4 .6 7 -.2 12 .1" stroke="#c99f62" stroke-width=".45" fill="none" opacity=".7"/><text x="-1" y="3.6" font-family="Fredoka,sans-serif" font-weight="700" font-size="10.5" text-anchor="middle" fill="#2a1d12">${ch}</text></g>`; return SV(t(-15, -5, -10, 'W', 1) + t(1, 2, 7, 'O', 1.05) + t(17, -8, -4, 'R', 0.95)); },
    bubbles: () => { const id = uid(), b = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/><path d="M${f1(x - r * 0.62)} ${f1(y - r * 0.2)}a${f1(r * 0.66)} ${f1(r * 0.66)} 0 0 1 ${f1(r * 0.45)} ${f1(-r * 0.45)}" stroke="#fff" stroke-width="${f1(r * 0.13)}" stroke-linecap="round" fill="none" opacity=".85"/><circle cx="${f1(x + r * 0.42)}" cy="${f1(y + r * 0.45)}" r="${f1(r * 0.08)}" fill="#fff" opacity=".6"/>`;
      return SV(`<defs><radialGradient id="${id}"><stop offset=".62" stop-color="#9fe3ff" stop-opacity=".05"/><stop offset=".8" stop-color="#ff8fd8" stop-opacity=".35"/><stop offset=".9" stop-color="#9dffb4" stop-opacity=".45"/><stop offset=".97" stop-color="#ffe08a" stop-opacity=".75"/><stop offset="1" stop-color="#5b6c88" stop-opacity=".9"/></radialGradient></defs>${b(-9, 2, 12)}${b(12, -7, 7.5)}${b(14, 11, 4.5)}${b(-21, -13, 3.5)}`, '#2a3a52'); },
    stars: () => { let s = ''; const id = uid(), r = rngOf(7); for (let k = 0; k < 30; k++) s += `<circle cx="${f1(-28 + r() * 56)}" cy="${f1(-21 + r() * 42)}" r="${f1(0.25 + pow(r(), 3) * 0.7)}" fill="#fff" opacity="${f1(0.4 + r() * 0.6)}"/>`;
      const m = (x1, y1, x2, y2, c, g) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="3.4" stroke-linecap="round" opacity=".16"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="url(#${id}${g})" stroke-width="1.3" stroke-linecap="round"/><circle cx="${x2}" cy="${y2}" r="2.4" fill="${c}" opacity=".35"/><circle cx="${x2}" cy="${y2}" r="1.3" fill="#fff"/>`;
      const lg = (g, c) => `<linearGradient id="${id}${g}" x1="0" x2="1"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset=".75" stop-color="${c}"/><stop offset="1" stop-color="#fff"/></linearGradient>`;
      return SV(`<defs>${lg('a', '#7cffb0')}${lg('b', '#ffe9a8')}</defs><path d="M-28 12Q0 -2 28 -16" stroke="#9fb0e0" stroke-width="12" opacity=".07" fill="none"/>${s}${m(-24, -17, 0, 3, '#7cffb0', 'a')}${m(-6, -20, 15, -5, '#ffe9a8', 'b')}${m(6, 4, 18, 14, '#7cffb0', 'a')}`, '#070b1c'); },
    hexes: () => { const hexp = (x, y, r, sx = 1) => Array.from({ length: 6 }, (_, i) => { const a = -PI / 2 + i * PI / 3; return `${f1(x + cos(a) * r * sx)},${f1(y + sin(a) * r)}`; }).join(' '); const t = (x, y, r, c, d, l, sx) => `<polygon points="${hexp(x + r * 0.4, y + r * 0.6, r * 1.02, sx)}" fill="#000" opacity=".25"/><polygon points="${hexp(x, y + r * 0.22, r, sx)}" fill="${d}"/><polygon points="${hexp(x, y, r, sx)}" fill="${c}"/><polygon points="${hexp(x, y, r * 0.8, sx)}" fill="${l}" opacity=".35"/>`; return SV(t(-14, 4, 9, '#e8553f', '#8e2a1d', '#fff', 1) + t(4, -7, 7.5, '#4fae9f', '#1f6158', '#fff', 0.7) + t(17, 8, 6, '#f4b740', '#9a6a10', '#fff', 1)); },
    ticker: () => { let s = ''; const r = rngOf(11); for (let k = 0; k < 13; k++) { const x = -25 + (k % 7) * 8 + r() * 4, y = -17 + (k > 6 ? 18 : 0) + r() * 10, a = r() * 180, c = k % 5 === 4 ? '#f4b740' : k % 7 === 3 ? '#8fc3ff' : '#f6f0de', l = 7 + r() * 6, cv = (r() - 0.5) * 9;
      const d = `M${f1(-l / 2)} 0q${f1(l / 2)} ${f1(cv)} ${f1(l)} 0`; s += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})"><path d="${d}" stroke="#000" stroke-opacity=".28" stroke-width="2.4" fill="none" transform="translate(.8 1.4)"/><path d="${d}" stroke="${c}" stroke-width="2.2" fill="none"/>${c === '#f6f0de' ? `<path d="${d}" stroke="#5b4e86" stroke-opacity=".5" stroke-width=".5" stroke-dasharray=".8 .7" fill="none"/>` : ''}</g>`; } return SV(s); },
    nova: () => SV(`<defs><linearGradient id="pnv" x1="0" x2="1"><stop offset="0" stop-color="#f68a6e"/><stop offset=".5" stop-color="#e8553f"/><stop offset="1" stop-color="#8c2b1e"/></linearGradient></defs><g transform="rotate(32 -14 13)"><path d="M-19 4H-9L-12 24H-16Z" fill="url(#pnv)"/><path d="M-18.6 6.5L-9.4 9M-18 12L-10.2 14.6M-17.3 17.8L-11 20" stroke="#f3eddc" stroke-width="1.5"/><rect x="-19.4" y="3" width="10.8" height="2.4" fill="#d9a441"/><ellipse cx="-14" cy="3" rx="5.4" ry="1.7" fill="#1a1512"/></g><path d="M-8 -2c4 -2 3 -6 7 -7s3 -5 7 -6" stroke="#4fae9f" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-dasharray="3 1.2"/><path d="M-6 1c5 0 6 -4 10 -3s6 -3 10 -2" stroke="#f4b740" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-dasharray="3 1.2"/><path d="M-10 -5c1 -5 -2 -8 1 -12" stroke="#5f72c9" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-dasharray="3 1.2"/>${[[14, -15, '#e8553f', 30], [20, 2, '#5f72c9', -20], [6, -18, '#fff', 60], [22, -10, '#4fae9f', 10], [2, -12, '#f4b740', -40]].map(([x, y, c, a]) => `<rect x="${x}" y="${y}" width="3.6" height="2.8" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`).join('')}`),
    disco: () => { const id = uid(), r = rngOf(3); let s = ''; const B = 11.5, cy = -3.5;
      for (let j = 0; j < 9; j++) { const l0 = -PI / 2 + j * PI / 9, l1 = l0 + PI / 9, n = max(4, round(18 * cos((l0 + l1) / 2))); for (let k = 0; k < n; k++) { const o0 = -PI / 2 + k * TAU / n + j * 0.3, o1 = o0 + TAU / n; if (cos(o0) < 0 || cos(o1) < 0) continue;
        const P = (la, lo) => `${f1(B * cos(la) * sin(lo))},${f1(cy + B * sin(la))}`, e = 0.08, v = r(); s += `<polygon points="${P(l0 + e, o0 + e)} ${P(l0 + e, o1 - e)} ${P(l1 - e, o1 - e)} ${P(l1 - e, o0 + e)}" fill="${v > 0.94 ? '#fffaf0' : v > 0.88 ? '#ff8fb0' : `rgb(${round(40 + v * 120)},${round(42 + v * 120)},${round(52 + v * 125)})`}"/>`; } }
      const sp = [[-22, 10, '#fff3dc'], [-16, 15, '#fff3dc'], [20, 12, '#ff6d9a'], [24, 3, '#ff6d9a'], [-24, -2, '#fff3dc'], [15, 17, '#ff6d9a'], [-9, 16, '#fff3dc'], [7, 15, '#ff6d9a']].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="3" height="2.2" rx=".7" fill="${c}" opacity=".85"/>`).join('');
      return SV(`<defs><radialGradient id="${id}" cx=".5" cy=".5" r=".5"><stop offset=".75" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient></defs><path d="M0 -21V-15" stroke="#999" stroke-width=".9" stroke-dasharray="1.2 .6"/><rect x="-1.6" y="-16.5" width="3.2" height="2" fill="#aaa"/>${sp}<circle cx="0" cy="${cy}" r="${B}" fill="#101014"/>${s}<circle cx="0" cy="${cy}" r="${B}" fill="url(#${id})"/><g opacity=".9"><circle cx="-4.5" cy="-8" r="1.4" fill="#fff"/><path d="M-4.5 -12v8M-8.5 -8h8" stroke="#fff" stroke-width=".45"/></g>`, '#14101c'); },
  };

  const items = { balloons, fireworks, letters, bubbles, stars, hexes, ticker, nova, disco };
  defSkins({
    k: 'party',
    build() { /* nothing up front: each celebration bakes its own sprites the first time it plays */ },
    items: Object.fromEntries(Object.entries(items).map(([id, p]) => [id, { party: p, preview: PV[id] }])),
  });
})();
