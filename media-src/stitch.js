// Cross-stitch: a macro photograph of real work. Two-strand DMC crosses on 14-count Aida, stretched in a beech hoop
// under one window at the upper left. Ported from mockups/media/stitch.html (the approved preview); its shading model,
// cloth, floss, cord, perle and ribbon are kept as they were. What the game changed:
//  - letters and counts are their own sprites (crosses on their own blocks of cloth), laid over a blank stitched tile;
//    on a foreign tile they sit on a small cut patch of Aida instead
//  - the hoop and drum are fitted to whatever board and tray box there is (tray.under measures the box)
//  - on a foreign tray a stitched tile carries its own hexagon of Aida
defMedium((() => {
  const ID = 'stitch', P = 'm-stitch-';
  // ---------------- geometry and the one light ----------------
  const CW = 43.3 / 8, CH = 75 / 14;                          // one Aida block (14-count): 8 per half tile step across, 14 per row step
  const RES = 3.2;                                            // texture px per board unit
  const norm3 = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); };
  const L3 = norm3([-0.5, -0.62, 0.6]);                       // the window: upper left, about 37 degrees above the cloth
  const LXY = Math.hypot(L3[0], L3[1]), LDX = L3[0] / LXY, LDY = L3[1] / LXY, TANE = L3[2] / LXY;
  const HV = norm3([L3[0], L3[1], L3[2] + 1]);
  const ANG0 = Math.atan2(L3[1], L3[0]);
  const RAMP = ['#a6262e', '#d46a4c', '#d9a441', '#8a9a5b', '#4f7a5a', '#5b8aa6', '#2c3e6b', '#7a4a6e', '#3a2a22'];
  const FLOSS = [44, 30, 24], SNOW = [244, 241, 233];        // DMC 3371 black-brown, B5200 snow white

  // ---------------- small helpers ----------------
  const rngf = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  const hexRgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); };
  let normCtx = null;
  const toRgb = (c) => { if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c)) return hexRgb(c); if (!normCtx) normCtx = cnv(1, 1).getContext('2d'); normCtx.fillStyle = '#000'; normCtx.fillStyle = c; const v = normCtx.fillStyle; if (v[0] === '#') return hexRgb(v); const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128]; };
  const rgba = (c, a = 1) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(',')},${a})`;
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const hh = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lin = (v) => Math.pow(v / 255, 2.2), srgb = (v) => 255 * Math.pow(Math.max(0, v), 1 / 2.2);
  const soft = (x) => (x < 0.72 ? x : 0.72 + 0.28 * (1 - Math.exp(-(x - 0.72) / 0.28)));
  const relLum = (c) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const f2 = (v) => (Math.round(v * 100) / 100).toString();
  const NSV = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NSV, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
  const TX = {};                                              // built once
  const cache = new Map();                                    // per fill / letter / wall / scene images
  const remember = (k, v) => { if (cache.size > 900) { let n = 0; for (const key of cache.keys()) { if (n++ > 200) break; cache.delete(key); } } cache.set(k, v); return v; };

  // one shading model for every thread, cord and ribbon: height field -> normal -> wrapped diffuse, cast shadow, occlusion, Kajiya-Kay sheen
  function shadeField(N, W, H, Z, HIT, opt) {
    const { res, tanE = TANE, march = 16, occK = 2.5 } = opt;
    const zat = (x, y, fb) => (x < 0 || y < 0 || x >= W || y >= H ? fb : HIT[y * W + x] ? Z[y * W + x] : fb);
    return (px, py, tx, ty, rid, ao0, gloss) => {
      const i = py * W + px, z = Z[i], fb = z - 0.04 * (opt.fbScale || 1);
      const dzx = (zat(px + 1, py, fb) - zat(px - 1, py, fb)) * res / 2, dzy = (zat(px, py + 1, fb) - zat(px, py - 1, fb)) * res / 2;
      let nx = -dzx, ny = -dzy, nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const ndl = nx * L3[0] + ny * L3[1] + nz * L3[2];
      let occ = 0;
      for (let k = 1; k <= march; k++) {
        const qx = Math.round(px + LDX * k), qy = Math.round(py + LDY * k); if (qx < 0 || qy < 0 || qx >= W || qy >= H) break;
        const j = qy * W + qx; if (!HIT[j]) continue; const over = Z[j] - (z + k / res * tanE); if (over > 0) occ = Math.max(occ, Math.min(1, over * res / occK));
      }
      const shd = 1 - 0.62 * occ, dif = Math.max(0, (ndl + 0.18) / 1.18);
      let t2 = Math.hypot(tx, ty) || 1; tx /= t2; ty /= t2; let tz = -(nx * tx + ny * ty) / nz; t2 = Math.hypot(tx, ty, tz); tx /= t2; ty /= t2; tz /= t2;
      const th = tx * HV[0] + ty * HV[1] + tz * HV[2], kk = Math.sqrt(Math.max(0, 1 - th * th));
      const g = gloss || [40, 0.5, 0.08];
      const spec = (Math.pow(kk, g[0]) * g[1] * (0.3 + 0.7 * rid) + Math.pow(kk, 6) * g[2]) * shd * sstep(-0.05, 0.35, ndl);
      return [(0.1 + 0.98 * dif * shd) * ao0, spec];
    };
  }

  // ================= 1. THE FLOSS: one full cross, two strands of 2-ply mercerised cotton per leg =================
  const SB = 40, SMG = 0.24, SN = Math.round((1 + 2 * SMG) * SB), NV = 14;
  function stitchGeom(seed, railroad) {
    const r = rngf(seed), N = SN, NN = N * N;
    const Z = new Float32Array(NN).fill(-0.12), A = new Float32Array(NN), RID = new Float32Array(NN), DD = new Float32Array(NN), GX = new Float32Array(NN), GY = new Float32Array(NN), PH = new Float32Array(NN), HIT = new Uint8Array(NN);
    const legs = [false, true].map((top) => {
      const j = () => (r() - 0.5) * 0.06, e = 0.04 + r() * 0.03;
      const a = top ? [-0.5 + e + j(), -0.5 + e + j()] : [-0.5 + e + j(), 0.5 - e + j()], b = top ? [0.5 - e + j(), 0.5 - e + j()] : [0.5 - e + j(), -0.5 + e + j()];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = [-u[1], u[0]];
      return { top, a, u, n, len, hw: (top ? 0.335 : 0.28) + r() * 0.04, cross: !railroad && r() < 0.5, bow: (r() - 0.5) * 0.05,
        tw: r() < 0.5 ? 1 : -1, pitch: 0.23 + r() * 0.07, slant: 0.2 + r() * 0.14, sharp: railroad ? 0.6 : 1.3,
        st: [-1, 1].map((sd) => ({ sd, c: 0.5 + (r() - 0.5) * 0.14, rf: 0.92 + r() * 0.16, ph: r() })) };
    });
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const X = (px + 0.5) / SB - 0.5 - SMG, Y = (py + 0.5) / SB - 0.5 - SMG, i = py * N + px;
      let bz = -1e9, hit = false, bd = 0, brid = 0, bgx = 0, bgy = 0, ba = 0, bph = 0;
      for (const L of legs) {
        const qx = X - L.a[0], qy = Y - L.a[1], s = qx * L.u[0] + qy * L.u[1], t = s / L.len, d = qx * L.n[0] + qy * L.n[1];
        if (t < -0.07 || t > 1.07) continue;
        const tc = clamp(t), sn = Math.sin(Math.PI * tc), hw = L.hw * (0.32 + 0.68 * Math.pow(sn, 0.55));
        const endA = t < 0 ? 1 + t / 0.07 : t > 1 ? 1 - (t - 1) / 0.07 : 1;
        let zc = 0.07 * Math.pow(sn, 0.4) - 0.12 * (1 - Math.pow(sn, 0.3));
        zc += L.top ? 0.1 * Math.exp(-(((t - 0.5) / 0.24) ** 2)) : -0.045 * Math.exp(-(((t - 0.5) / 0.22) ** 2));
        for (const q of L.st) {
          const cs = q.sd * q.c * hw * (L.cross ? Math.cos(Math.PI * tc) : 1) + L.bow * sn;
          const sw = 0.5 * hw * q.rf * (L.cross ? 0.85 + 0.15 * Math.abs(Math.cos(Math.PI * tc)) : 1);
          const dd = (d - cs) / sw; if (Math.abs(dd) >= 1) continue;
          const cap = Math.sqrt(1 - dd * dd), rad = sw * 0.72;
          const ph = L.tw * s / L.pitch + dd * L.slant + q.ph * 3 + 0.22 * Math.sin(s * 9 + q.ph * 20), rid = Math.pow(Math.abs(Math.cos(Math.PI * ph)), L.sharp);
          const z = zc + rad * cap * (0.8 + 0.2 * rid) + (L.cross ? q.sd * 0.012 * Math.sin(2 * Math.PI * tc) : 0);
          const al = Math.min(1, (1 - Math.abs(dd)) * sw * SB / 1.1) * endA;
          if (z > bz) { bz = z; hit = true; bd = dd; brid = rid; bph = ph + q.sd * 17; bgx = L.tw * L.u[0] / L.pitch + L.slant * L.n[0] / sw; bgy = L.tw * L.u[1] / L.pitch + L.slant * L.n[1] / sw; }
          ba = Math.max(ba, al);
        }
      }
      if (hit) { Z[i] = bz; HIT[i] = 1; A[i] = ba; DD[i] = bd; RID[i] = brid; GX[i] = bgx; GY[i] = bgy; PH[i] = bph; }
    }
    const sh = shadeField(NN, N, N, Z, HIT, { res: SB, march: 18 }), LUM = new Float32Array(NN), SPC = new Float32Array(NN);
    let sum = 0, wsum = 0;
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const i = py * N + px; if (!HIT[i]) continue;
      const fib = 1 + (hh(Math.floor(PH[i] * 5), Math.floor((DD[i] + 1) * 3.5) + 0.5) - 0.5) * 0.16;
      const ao = (0.66 + 0.34 * RID[i]) * (0.3 + 0.7 * sstep(-0.12, 0.26, Z[i])) * (1 - 0.35 * DD[i] ** 4) * fib;
      const [l, s] = sh(px, py, -GY[i], GX[i], RID[i], ao, railroad ? [30, 0.9, 0.12] : [38, 0.82, 0.09]);
      LUM[i] = l; SPC[i] = s; sum += l * A[i]; wsum += A[i];
    }
    const hairs = []; for (let k = 0; k < 3; k++) hairs.push([r(), r(), r(), r()]);
    return { A, LUM, SPC, mean: sum / wsum, hairs };
  }
  function colourSprite(G, rgb, gain) {
    const c = cnv(SN, SN), x = c.getContext('2d'), img = x.createImageData(SN, SN), D = img.data;
    const al = rgb.map(lin), sc = al.map((v) => v + (1 - v) * 0.6);
    for (let i = 0; i < SN * SN; i++) { if (!G.A[i]) continue;
      for (let k = 0; k < 3; k++) D[i * 4 + k] = srgb(soft(al[k] * G.LUM[i] * gain + G.SPC[i] * sc[k]));
      D[i * 4 + 3] = 255 * G.A[i]; }
    x.putImageData(img, 0, 0);
    x.lineCap = 'round'; x.lineWidth = 0.9;
    for (const [a, b, cc, d] of G.hairs) {
      const px = SN * (0.3 + a * 0.4), py = SN * (0.3 + b * 0.4), an = cc * 6.28, l = SN * (0.08 + d * 0.1);
      x.strokeStyle = rgba(mix(rgb, [255, 255, 255], 0.35), 0.45); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(an) * l, py + Math.sin(an) * l * 0.4, px + Math.cos(an + 0.6) * l * 1.5, py + Math.sin(an + 0.6) * l * 1.5); x.stroke();
    }
    return c;
  }
  function floss() {
    if (TX.geoms) return TX.geoms;
    TX.geoms = Array.from({ length: NV }, (_, k) => stitchGeom(1000 + k * 77, k % 2 === 0));
    TX.gain = 0.92 / (TX.geoms.reduce((a, g) => a + g.mean, 0) / NV);
    TX.shadows = TX.geoms.map((G) => {
      const pad = 8, c = cnv(SN + 2 * pad, SN + 2 * pad), m = cnv(SN, SN), mx = m.getContext('2d'), img = mx.createImageData(SN, SN);
      for (let i = 0; i < SN * SN; i++) img.data[i * 4 + 3] = 255 * G.A[i]; mx.putImageData(img, 0, 0);
      const x = c.getContext('2d'); x.filter = `blur(${0.06 * SB}px)`; x.drawImage(m, pad, pad); return c;
    });
    return TX.geoms;
  }
  const spriteSets = new Map();
  function sprites(rgb) {
    const key = rgb.join(','); let s = spriteSets.get(key);
    if (!s) { floss(); const snow = key === SNOW.join(','); s = TX.geoms.map((G) => colourSprite(G, rgb, TX.gain * (snow ? 1.25 : 1))); spriteSets.set(key, s); }
    return s;
  }
  const SHOFF = [-LDX * 0.22 / TANE, -LDY * 0.22 / TANE];
  // the same sprites, scaled once (high quality) to one block at RES, so stitching a tile is plain blits
  const SPW = (1 + 2 * SMG) * CW * RES, SPH = (1 + 2 * SMG) * CH * RES;
  const shrink = (src, w, h) => { const c = cnv(Math.ceil(w) + 2, Math.ceil(h) + 2), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 1, 1, w, h); return c; };
  const scaledSets = new Map();
  function scaled(rgb) {
    const key = rgb.join(','); let s = scaledSets.get(key);
    if (!s) { s = sprites(rgb).map((c) => shrink(c, SPW, SPH)); scaledSets.set(key, s); }
    return s;
  }
  function scaledShadows() {
    if (TX.sshadows) return TX.sshadows; floss(); const f = SPW / SN;
    return (TX.sshadows = TX.shadows.map((c) => shrink(c, c.width * f, c.height * f * SPH / SPW)));
  }

  // ================= 2. THE CLOTH: 14-count Aida as a height field =================
  const AP = 12;
  const AQ = (() => { const r = rngf(4242), a = []; for (let k = 0; k < AP * AP; k++) a.push([0.1 + r() * 0.045, 1 + (r() - 0.5) * 0.06, (r() - 0.5) * 0.1, (r() - 0.5) * 0.1]); return a; })();
  const ASL = (() => { const r = rngf(99), a = []; for (let k = 0; k < AP * 4; k++) a.push(r() < 0.14 ? 0.4 + r() * 0.6 : 0); return a; })();
  const md = (a) => ((a % AP) + AP) % AP;
  function aidaAt(bx, by) {
    const i = Math.round(bx), j = Math.round(by), fx = bx - i, fy = by - j, q = AQ[md(j) * AP + md(i)];
    const hq = AQ[md(j + (fy < 0 ? 0 : 1)) * AP + md(i + (fx < 0 ? 0 : 1))];
    const ex = 0.5 - Math.abs(fx), ey = 0.5 - Math.abs(fy), dc = Math.hypot(ex + hq[2] * 0.3, ey + hq[3] * 0.3);
    const horiz = ((i + j) & 1) === 0, al = horiz ? fx : fy, ac = horiz ? fy : fx;
    const arch = Math.pow(Math.max(0, Math.cos(Math.PI * al * 0.96)), 0.55);
    const sub = (ac + 0.5) * 4, ridge = Math.pow(Math.abs(Math.sin(Math.PI * sub)), 0.55);
    const slub = ASL[md(horiz ? j : i) * 4 + Math.min(3, Math.floor(sub))] * 0.12;
    const edge = Math.min(ex, ey);
    let h = (0.6 * arch + 0.2 * ridge + slub) * (0.72 + 0.28 * sstep(0.0, 0.13, edge)) + 0.08 * sstep(0.0, 0.1, edge);
    h += (hh(Math.floor(bx * 18), Math.floor(by * 5)) - 0.5) * 0.06;
    const hole = 1 - sstep(hq[0] * 0.7, hq[0] * 1.2, dc);
    return [h * (1 - hole) - 0.8 * hole, hole, q[1]];
  }
  function aidaCanvas() {
    if (TX.aidaC) return TX.aidaC;
    const W = Math.round(AP * CW * RES), H = Math.round(AP * CH * RES), Hh = new Float32Array(W * H), HO = new Float32Array(W * H), TN = new Float32Array(W * H);
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) { const [h, ho, tn] = aidaAt((px + 0.5) / W * AP - 0.5, (py + 0.5) / H * AP - 0.5); const i = py * W + px; Hh[i] = h; HO[i] = ho; TN[i] = tn; }
    const c = cnv(W, H), x = c.getContext('2d'), img = x.createImageData(W, H), D = img.data, base = [242, 237, 224].map(lin), hs = 0.16 * CW * RES;
    const g = (a, b) => Hh[((b + H) % H) * W + ((a + W) % W)];
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const i = py * W + px;
      let nx = -(g(px + 1, py) - g(px - 1, py)) * hs / 2 / (CW * RES / 17), ny = -(g(px, py + 1) - g(px, py - 1)) * hs / 2 / (CH * RES / 17), nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const ndl = nx * L3[0] + ny * L3[1] + nz * L3[2], dif = Math.max(0, (ndl + 0.25) / 1.25);
      const ao = 0.76 + 0.24 * sstep(-0.1, 0.7, Hh[i]);
      const lum = (0.3 + 0.95 * dif) / (0.3 + 0.95 * (L3[2] + 0.25) / 1.25) * ao * TN[i];
      const ho = HO[i];
      for (let k = 0; k < 3; k++) { const v = base[k] * lum * 0.94; D[i * 4 + k] = srgb(soft(v) * (1 - ho * 0.8) + [0.05, 0.042, 0.034][k] * ho * 0.8); }
      D[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return (TX.aidaC = c);
  }
  // the cloth as a canvas fill, with block centres on (i*CW, j*CH) measured from the sprite's own origin (ox, oy in canvas px)
  function clothFill(x, ox, oy, res = RES, rot = 0) {
    const c = aidaCanvas(), p = x.createPattern(c, 'repeat'), sx = AP * CW * res / c.width, sy = AP * CH * res / c.height;
    let m = new DOMMatrix().translate(ox, oy); if (rot) m = m.rotate(rot); m = m.translate(-CW / 2 * res, -CH / 2 * res).scale(sx, sy);
    p.setTransform(m); return p;
  }

  // ================= 3. CHARTING =================
  const hexCells = (R) => { const out = [], hw0 = R * Math.sqrt(3) / 2;
    for (let j = -12; j <= 12; j++) { const ay = Math.abs(j * CH); if (ay >= R) continue; const hw = ay <= R / 2 ? hw0 : hw0 * (R - ay) / (R / 2);
      for (let i = -10; i <= 10; i++) if (Math.abs(i * CW) <= hw - 0.3) out.push([i, j]); }
    return out; };
  const FONT = Object.fromEntries(Object.entries({
    A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.', C: '.###.|#...#|#....|#....|#....|#...#|.###.', D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
    E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....', G: '.###.|#...#|#....|#.###|#...#|#...#|.###.', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
    I: '#####|..#..|..#..|..#..|..#..|..#..|#####', J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..', K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
    M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|##..#|##..#|#.#.#|#..##|#..##|#...#', O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.', P: '####.|#...#|#...#|####.|#....|#....|#....',
    Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#', S: '.###.|#...#|#....|.###.|....#|#...#|.###.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
    U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.', V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..', W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
    Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####', '?': '.###.|#...#|....#|...#.|..#..|.....|..#..',
  }).map(([k, v]) => [k, v.split('|')]));
  const DIG = { 0: '###|#.#|#.#|#.#|###', 1: '.#.|##.|.#.|.#.|###', 2: '###|..#|###|#..|###', 3: '###|..#|.##|..#|###', 4: '#.#|#.#|###|..#|..#', 5: '###|#..|###|..#|###', 6: '###|#..|###|#.#|###', 7: '###|..#|..#|.#.|.#.', 8: '###|#.#|###|#.#|###', 9: '###|#.#|###|..#|###' };
  const letterCells = (L) => { const out = []; (FONT[L] || FONT['?']).forEach((row, r) => [...row].forEach((v, c) => { if (v === '#') out.push([c - 2, r - 6]); })); return out; };
  const digitCells = (str) => { const out = [], n = str.length, i0 = -Math.floor((n * 4 - 1) / 2);
    [...str].forEach((ch, k) => (DIG[ch] || '').split('|').forEach((row, r) => [...row].forEach((v, c) => { if (v === '#') out.push([i0 + k * 4 + c, (n > 1 ? 2 : 3) + r]); }))); return out; };
  const LETTER_CY = -3 * CH;

  // ================= 4. STITCHING: any set of crosses -> one cached canvas, optionally on its own cloth =================
  function holeBlob() {
    if (TX.blob) return TX.blob; const S = 64, c = cnv(S, S), x = c.getContext('2d'), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(20,12,6,.68)'); g.addColorStop(0.4, 'rgba(34,22,12,.34)'); g.addColorStop(1, 'rgba(40,26,14,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); return (TX.blob = c);
  }
  // a frayed outline: points round a polygon with the cut threads wandering a little
  function frayPath(x, poly, r, amp) {
    x.beginPath();
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.ceil(L / 3));
      for (let m = 0; m < n; m++) { const t = m / n, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, w = (r() - 0.5) * amp; const px = a[0] + (b[0] - a[0]) * t + nx * w, py = a[1] + (b[1] - a[1]) * t + ny * w; k || m ? x.lineTo(px, py) : x.moveTo(px, py); }
    }
    x.closePath();
  }
  function roundRectPoly(x0, y0, x1, y1, rr) {
    const out = [], arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const a = a0 + k / 4 * Math.PI / 2; out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } };
    arc(x1 - rr, y0 + rr, -Math.PI / 2); arc(x1 - rr, y1 - rr, 0); arc(x0 + rr, y1 - rr, Math.PI / 2); arc(x0 + rr, y0 + rr, Math.PI); return out;
  }
  // back: null (crosses only: our own drum shows through) | {hex: R} (a cut hexagon of Aida) | {cells: true} (a block of cloth under each cross)
  //       | {patch: [x0, y0, x1, y1]} (a small cut patch of Aida, board units from the origin)
  function stitchedImage(cells, seed, back) {
    let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9; for (const [i, j] of cells) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    const pad = 0.5 + SMG + 0.35;
    let ux0 = (i0 - pad) * CW, uy0 = (j0 - pad) * CH, ux1 = (i1 + pad) * CW, uy1 = (j1 + pad) * CH;
    if (back && back.hex) { const R = back.hex + 4; ux0 = Math.min(ux0, -R * 0.87 - 1); ux1 = Math.max(ux1, R * 0.87 + 4); uy0 = Math.min(uy0, -R - 1); uy1 = Math.max(uy1, R + 4); }
    if (back && back.patch) { const [a, b, c, d] = back.patch; ux0 = Math.min(ux0, a - 2); uy0 = Math.min(uy0, b - 2); ux1 = Math.max(ux1, c + 4); uy1 = Math.max(uy1, d + 4); }
    const uw = ux1 - ux0, uh = uy1 - uy0;
    const c = cnv(Math.ceil(uw * RES), Math.ceil(uh * RES)), x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    const X = (u) => (u - ux0) * RES, Y = (v) => (v - uy0) * RES, br = rngf(seed * 13 + 5);
    if (back && (back.hex || back.patch)) {                    // a cut piece of Aida, lying on whatever is under it: shadow, cloth, a few fibres at the cut
      const poly = back.hex ? Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 180 * (60 * k - 30); return [X(back.hex * Math.cos(a)), Y(back.hex * Math.sin(a))]; })
        : roundRectPoly(X(back.patch[0]), Y(back.patch[1]), X(back.patch[2]), Y(back.patch[3]), 1.6 * RES);
      const amp = 0.55 * RES;
      x.save(); x.filter = `blur(${1.3 * RES}px)`; x.fillStyle = 'rgba(38,24,10,.5)'; x.translate(-LDX * 1.6 * RES, -LDY * 1.6 * RES); frayPath(x, poly, rngf(seed), amp); x.fill(); x.restore();
      frayPath(x, poly, rngf(seed), amp); x.fillStyle = clothFill(x, X(0), Y(0)); x.fill();
      if (back.calm) { x.fillStyle = `rgba(250,247,238,${back.calm})`; x.fill(); }      // a label patch: paler, quieter cloth, so the crosses read at a glance
      x.save(); x.clip(); x.lineWidth = 1.4 * RES; x.strokeStyle = 'rgba(255,252,240,.16)'; x.translate(0.5 * RES, 0.5 * RES); frayPath(x, poly, rngf(seed), amp); x.stroke(); x.restore();
      x.strokeStyle = 'rgba(232,224,204,.85)'; x.lineWidth = 0.35 * RES; x.lineCap = 'round';
      for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2 * RES) continue; const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
        for (let m = 0; m < L / (RES * 7); m++) { if (br() < 0.4) continue; const t = br(), px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t, l = (0.6 + br() * 1.4) * RES; x.beginPath(); x.moveTo(px - nx * 0.4 * RES, py - ny * 0.4 * RES); x.lineTo(px + nx * l + (br() - 0.5) * RES, py + ny * l + (br() - 0.5) * RES); x.stroke(); } }
    }
    if (back && back.cells) { x.fillStyle = clothFill(x, X(0), Y(0)); for (const [i, j] of cells) x.fillRect(X((i - 0.5) * CW) - 0.4, Y((j - 0.5) * CH) - 0.4, CW * RES + 0.8, CH * RES + 0.8); }
    // the stitcher works in rows; each needle-load has its own twist state and tension: flat, shiny railroaded strands or twisted, matte ones
    const order = cells.map((cc, k) => k).sort((a, b) => cells[a][1] - cells[b][1] || cells[a][0] - cells[b][0]), load = new Array(cells.length), lr = rngf(seed * 31 + 7);
    for (let k = 0, left = 0, st = null; k < order.length; k++) { if (left-- <= 0) { st = { flat: lr() < 0.35, ten: 0.985 + lr() * 0.03 }; left = 16 + Math.floor(lr() * 14); } load[order[k]] = st; }
    const per = cells.map(([i, j, rgb], k) => { const r = rngf((seed * 7919 + (i + 64) * 131 + (j + 64) * 977) >>> 0); r(); r();
      const L = load[k], v = 2 * Math.floor(r() * NV / 2) + (L.flat && r() < 0.8 ? 0 : 1);
      return { i, j, S: scaled(rgb), v, dx: (r() - 0.5) * 0.05, dy: (r() - 0.5) * 0.05, s: (0.97 + r() * 0.05) * L.ten }; });
    x.imageSmoothingQuality = 'low';                          // the sprites are already at size: these blits only nudge them by a few per cent
    x.fillStyle = 'rgba(46,30,16,.3)';
    for (const p of per) x.fillRect(X((p.i - 0.5) * CW) - 0.5, Y((p.j - 0.5) * CH) - 0.5, CW * RES + 1, CH * RES + 1);
    const ao = TX.sblob || (TX.sblob = shrink(holeBlob(), 0.62 * CW * RES, 0.62 * CH * RES)), hs = new Set(), bw = 0.62 * CW * RES, bh = 0.62 * CH * RES;
    for (const p of per) for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) { const k = (p.i + a) + ',' + (p.j + b); if (hs.has(k)) continue; hs.add(k);
      x.drawImage(ao, X((p.i + a) * CW) - bw / 2 - 1, Y((p.j + b) * CH) - bh / 2 - 1); }
    const shs = scaledShadows();
    x.globalAlpha = 0.52;
    for (const p of per) { const sp = shs[p.v], cx = X(p.i * CW + (p.dx + SHOFF[0]) * CW), cy = Y(p.j * CH + (p.dy + SHOFF[1]) * CH);
      x.drawImage(sp, cx - sp.width * p.s / 2, cy - sp.height * p.s / 2, sp.width * p.s, sp.height * p.s); }
    x.globalAlpha = 1;
    for (const p of per) { const sp = p.S[p.v], cx = X(p.i * CW + p.dx * CW), cy = Y(p.j * CH + p.dy * CH);
      x.drawImage(sp, cx - sp.width * p.s / 2, cy - sp.height * p.s / 2, sp.width * p.s, sp.height * p.s); }
    return { c, x0: ux0, y0: uy0, w: uw, h: uh };
  }

  // ================= 5. LAID THREAD: cords, perle, floss ends and silk ribbon, shaded per pixel along a path =================
  function filletPts(flat, rad = 6, step = 0.7) {
    const Pp = []; for (let i = 0; i < flat.length; i += 2) Pp.push([flat[i], flat[i + 1]]);
    const key = [Pp[0]];
    for (let i = 1; i < Pp.length - 1; i++) { const a = Pp[i - 1], b = Pp[i], c = Pp[i + 1], d1 = Math.hypot(b[0] - a[0], b[1] - a[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]), rr = Math.min(rad, d1 / 2, d2 / 2);
      const p1 = [b[0] + (a[0] - b[0]) / d1 * rr, b[1] + (a[1] - b[1]) / d1 * rr], p2 = [b[0] + (c[0] - b[0]) / d2 * rr, b[1] + (c[1] - b[1]) / d2 * rr];
      key.push(p1); for (let t = 0.2; t < 1; t += 0.2) { const u = 1 - t; key.push([u * u * p1[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * b[1] + t * t * p2[1]]); } key.push(p2); }
    key.push(Pp[Pp.length - 1]);
    return densify(key, step);
  }
  function densify(key, step = 0.7) {
    const out = [key[0]];
    for (let i = 1; i < key.length; i++) { const a = key[i - 1], b = key[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / step));
      for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
    return out;
  }
  function laidThread(Pp, o) {
    const res = o.res || RES, rad = o.rad, lift = o.lift ?? rad * 0.3, reach = rad * (o.tacks ? 1.9 : 1.1), r = rngf(o.seed || 7);
    const S = [0]; for (let k = 1; k < Pp.length; k++) S.push(S[k - 1] + Math.hypot(Pp[k][0] - Pp[k - 1][0], Pp[k][1] - Pp[k - 1][1]));
    const Lt = S[S.length - 1], zmax = lift + rad, so = (zmax + 0.4) / TANE;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [px, py] of Pp) { a0 = Math.min(a0, px); a1 = Math.max(a1, px); b0 = Math.min(b0, py); b1 = Math.max(b1, py); }
    const pad = reach + so + 2, x0 = a0 - pad, y0 = b0 - pad, W = Math.ceil((a1 - a0 + 2 * pad) * res), H = Math.ceil((b1 - b0 + 2 * pad) * res), NN = W * H;
    const D = new Float32Array(NN).fill(1e9), SS = new Float32Array(NN), UX = new Float32Array(NN), UY = new Float32Array(NN);
    for (let k = 1; k < Pp.length; k++) {
      const [ax, ay] = Pp[k - 1], [bx, by] = Pp[k], l = Math.hypot(bx - ax, by - ay) || 1e-6, ux = (bx - ax) / l, uy = (by - ay) / l;
      const px0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - x0) * res)), px1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + reach - x0) * res));
      const py0 = Math.max(0, Math.floor((Math.min(ay, by) - reach - y0) * res)), py1 = Math.min(H - 1, Math.ceil((Math.max(ay, by) + reach - y0) * res));
      for (let py = py0; py <= py1; py++) for (let px = px0; px <= px1; px++) {
        const X = x0 + (px + 0.5) / res, Y = y0 + (py + 0.5) / res, t = clamp(((X - ax) * ux + (Y - ay) * uy) / l), qx = ax + (bx - ax) * t, qy = ay + (by - ay) * t;
        const d = Math.hypot(X - qx, Y - qy), i = py * W + px;
        if (d < Math.abs(D[i])) { D[i] = (ux * (Y - ay) - uy * (X - ax) >= 0 ? 1 : -1) * d; SS[i] = S[k - 1] + t * l; UX[i] = ux; UY[i] = uy; }
      }
    }
    const tk = []; if (o.tacks) for (let s = o.tacks * (0.45 + r() * 0.2); s < Lt - o.tacks * 0.4; s += o.tacks * (0.88 + r() * 0.24)) tk.push(s);
    const Z = new Float32Array(NN), HIT = new Uint8Array(NN), A = new Float32Array(NN), KIND = new Uint8Array(NN), RID = new Float32Array(NN), DDv = new Float32Array(NN);
    const pl = rad * 1.8, tr = o.tackRad || 0.6;
    for (let i = 0; i < NN; i++) {
      const ad = Math.abs(D[i]); if (ad > reach) continue;
      const s = SS[i], dd = D[i] / rad; let rf = 1, dz = 0;
      if (o.plunge) { const f = Math.min(s, Lt - s); if (f < pl) { const e = sstep(-0.2 * pl, pl, f); rf = 0.45 + 0.55 * e; dz = -(1 - e) * (lift + rad * 0.9); } }
      let z = -1e9, kind = 0, al = 0, rid = 0;
      if (Math.abs(dd) < rf) {
        const c = Math.sqrt(1 - (dd / rf) ** 2), ph = s / o.pitch + dd * o.slant;
        rid = Math.pow(Math.abs(Math.cos(Math.PI * ph)), o.sharp || 0.6);
        z = lift + dz + rad * rf * (o.flat || 0.85) * c * (1 - (o.groove || 0.25) * (1 - rid));
        for (const q of tk) z -= rad * 0.32 * Math.exp(-(((s - q) / (rad * 0.5)) ** 2)) * c;
        kind = 1; al = clamp((rf - Math.abs(dd)) * rad * res / 1.1);
      }
      if (tk.length && Math.abs(dd) < 1.75) {
        let q = tk[0]; for (const v of tk) if (Math.abs(s - v) < Math.abs(s - q)) q = v;
        const a = s - q;
        if (Math.abs(a) < tr) {
          const ct = Math.sqrt(1 - (a / tr) ** 2), ad2 = Math.abs(dd);
          const over = ad2 < 1 ? lift + rad * 0.85 * Math.sqrt(1 - ad2 * ad2) * 0.72 : (lift + tr * 0.5) * (1 - sstep(1.0, 1.7, ad2)) - 0.4 * sstep(1.45, 1.75, ad2);
          const zt = over + tr * 0.8 * ct;
          if (zt > z) { z = zt; kind = 2; al = clamp((tr - Math.abs(a)) * res / 1.1) * (1 - sstep(1.6, 1.75, ad2)); rid = 0.5 + 0.5 * Math.abs(Math.cos(Math.PI * (s / (tr * 1.2) + dd * 3))); }
        }
      }
      if (kind) { Z[i] = z; HIT[i] = 1; KIND[i] = kind; A[i] = al; RID[i] = rid; DDv[i] = dd; }
    }
    const sh = shadeField(NN, W, H, Z, HIT, { res, march: Math.ceil(zmax * res / TANE) + 2, occK: 2.5 / RES * res, fbScale: 1 / 0.04 * 0.4 });
    const col = (cc) => cc.map(lin), cA = col(o.rgb), cT = col(o.tackRgb || [200, 180, 150]);
    const th = cnv(W, H), tx = th.getContext('2d'), img = tx.createImageData(W, H), Dd = img.data, gain = o.gain || 1.35;
    const msk = cnv(W, H), mx = msk.getContext('2d'), mimg = mx.createImageData(W, H);
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const i = py * W + px; if (!HIT[i]) continue;
      const kd = KIND[i], ux = UX[i], uy = UY[i], nxv = -uy, nyv = ux;
      let gx, gy; if (kd === 1) { gx = ux / o.pitch + nxv * o.slant / rad; gy = uy / o.pitch + nyv * o.slant / rad; } else { gx = ux; gy = uy; }
      const ao = (0.62 + 0.38 * RID[i]) * (0.5 + 0.5 * sstep(-rad * 0.6, zmax * 0.9, Z[i])) * (1 - 0.25 * DDv[i] ** 4);
      const [l, s] = sh(px, py, -gy, gx, RID[i], ao, o.gloss);
      const base = kd === 1 ? cA : cT, sc = base.map((v) => v + (1 - v) * 0.6);
      for (let k = 0; k < 3; k++) Dd[i * 4 + k] = srgb(soft(base[k] * l * gain + s * sc[k] * (o.specK || 1)));
      Dd[i * 4 + 3] = 255 * A[i]; mimg.data[i * 4 + 3] = 255 * A[i];
    }
    tx.putImageData(img, 0, 0); mx.putImageData(mimg, 0, 0);
    const out = cnv(W, H), x = out.getContext('2d');
    if (o.plunge) for (const e of [Pp[0], Pp[Pp.length - 1]]) {
      const ex = (e[0] - x0) * res, ey = (e[1] - y0) * res, g = x.createRadialGradient(ex, ey, 0, ex, ey, rad * 1.1 * res);
      g.addColorStop(0, 'rgba(20,12,6,.75)'); g.addColorStop(1, 'rgba(20,12,6,0)'); x.fillStyle = g; x.fillRect(ex - rad * 2 * res, ey - rad * 2 * res, rad * 4 * res, rad * 4 * res); }
    if (o.halo) { x.save(); x.globalAlpha = o.halo; x.filter = `brightness(0) invert(1) blur(${rad * 0.5 * res}px)`; x.drawImage(msk, 0, 0); x.restore(); }
    x.save(); x.globalAlpha = o.shadowA || 0.55; x.filter = `brightness(0) blur(${(rad * 0.28 + zmax * 0.18) * res}px)`;
    x.drawImage(msk, -LDX * (zmax * 0.75) / TANE * res, -LDY * (zmax * 0.75) / TANE * res); x.restore();
    x.drawImage(th, 0, 0);
    return { c: out, x0, y0, w: W / res, h: H / res };
  }

  // ---------------- canvases into the SVG ----------------
  // small canvases are encoded at once (no flicker on a count change); big ones go through toBlob, off the main thread
  function urlOf(o, cb) {
    if (o.url) return o.url;
    if (o.c.width * o.c.height < 60000 || o.sync) { o.url = o.c.toDataURL('image/png'); return o.url; }
    (o.wait = o.wait || []).push(cb);
    if (!o.pending) { o.pending = 1; o.c.toBlob((b) => { o.url = URL.createObjectURL(b); const w = o.wait; o.wait = null; for (const f of w) f(o.url); }); }
    return null;
  }
  function placeImage(g, o, dx = 0, dy = 0, cls) {
    const e = el('image', { x: f2(o.x0 + dx), y: f2(o.y0 + dy), width: f2(o.w), height: f2(o.h), preserveAspectRatio: 'none' }, g);
    if (cls) e.setAttribute('class', cls);
    const u = urlOf(o, (url) => e.setAttribute('href', url)); if (u) e.setAttribute('href', u);
    return e;
  }

  // ================= 6. THE PIECES =================
  const REL = hexCells(47), NVAR = 4;
  // is our own drum under the board right now? (tray.under keeps a live element; the board clears it when the tray changes)
  let drumEl = null;
  const onDrum = () => !!(drumEl && drumEl.isConnected);
  function tileImage(fill, v, own) {
    const key = 't|' + fill + '|' + v + '|' + (own ? 1 : 0);
    let o = cache.get(key); if (o) return o;
    o = stitchedImage(REL.map(([i, j]) => [i, j, toRgb(fill)]), 17 + v * 101, own ? null : { hex: 46.5 }); o.sync = true;   // encoded at once: a recoloured tile never blinks
    return remember(key, o);
  }
  // a chosen tile: white perle no. 5 running stitch round the tile along its outermost holes: over three, under one
  function ringImage() {
    if (TX.ring) return TX.ring;
    const R = 46, V = Array.from({ length: 7 }, (_, k) => { const a = Math.PI / 180 * (60 * k - 90); return [R * Math.cos(a), R * Math.sin(a)]; }), Hs = [];
    const snap = ([px, py]) => [(Math.round(px / CW - 0.5) + 0.5) * CW, (Math.round(py / CH - 0.5) + 0.5) * CH];
    for (let k = 0; k < 6; k++) { const a = V[k], b = V[k + 1], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / CW);
      for (let m = 0; m < n; m++) { const p = snap([a[0] + (b[0] - a[0]) * m / n, a[1] + (b[1] - a[1]) * m / n]), q = Hs[Hs.length - 1]; if (!q || q[0] !== p[0] || q[1] !== p[1]) Hs.push(p); } }
    const parts = [], r = rngf(31);
    for (let k = 0; k + 3 <= Hs.length; k += 4) { const a = Hs[k], b = Hs[(k + 3) % Hs.length], m = [(a[0] + b[0]) / 2 + (r() - 0.5) * 0.5, (a[1] + b[1]) / 2 + (r() - 0.5) * 0.5];
      parts.push(laidThread(densify([a, m, b], 0.5), { rad: 1.55, rgb: [246, 243, 236], lift: 1.9, pitch: 1.5, slant: 1.3, groove: 0.3, plunge: true, seed: k, gain: 1.15, shadowA: 0.62 })); }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of parts) { x0 = Math.min(x0, p.x0); y0 = Math.min(y0, p.y0); x1 = Math.max(x1, p.x0 + p.w); y1 = Math.max(y1, p.y0 + p.h); }
    const c = cnv((x1 - x0) * RES, (y1 - y0) * RES), x = c.getContext('2d'); for (const p of parts) x.drawImage(p.c, (p.x0 - x0) * RES, (p.y0 - y0) * RES);
    return (TX.ring = { c, x0, y0, w: x1 - x0, h: y1 - y0 });
  }
  // a used-up tile: picked back to bare cloth; the blue wash-out pen outline stays on the tops of the threads, a few holes stay opened up
  function goneImage(t, own, ramp) {
    const key = 'g|' + t.x + ',' + t.y + '|' + (own ? 1 : 0); if (cache.has(key)) return cache.get(key);
    const r = rngf(Math.round(t.x * 7 + t.y * 13 + 999)), R0 = 41.5, pad = 7, hw = R0 + pad, W = Math.ceil(2 * hw * RES), Hc = W, c = cnv(W, Hc), x = c.getContext('2d');
    if (!own) {                                                // not on our drum: the slot is a cut hexagon of bare Aida
      const bk = stitchedImage([[0, 0, [0, 0, 0]]], 3, { hex: 46.5 }), bx = bk.c.getContext('2d');
      x.drawImage(bk.c, (bk.x0 + hw) * RES, (bk.y0 + hw) * RES);
      // stitchedImage drew one cross at the centre; cover it with cloth again
      x.fillStyle = clothFill(x, hw * RES, hw * RES); x.fillRect((hw - CW * 0.9) * RES, (hw - CH * 0.9) * RES, CW * 1.8 * RES, CH * 1.8 * RES); void bx;
    }
    const img = x.createImageData(W, Hc), D = img.data;
    const ph = r() * 6.28, opened = new Set(); for (let k = 0; k < 26; k++) opened.add(Math.round((r() - 0.5) * 14) + ',' + Math.round((r() - 0.5) * 14));
    for (let py = 0; py < Hc; py++) for (let px = 0; px < W; px++) {
      const X = -hw + (px + 0.5) / RES, Y = -hw + (py + 0.5) / RES, bx = (t.x + X) / CW, by = (t.y + Y) / CH, [h, hole] = aidaAt(own ? bx : X / CW, own ? by : Y / CH), i = py * W + px;
      const hd = Math.max(Math.abs(X), Math.abs(0.5 * X + 0.866 * Y), Math.abs(0.5 * X - 0.866 * Y)) - R0 * 0.866, an = Math.atan2(Y, X);
      const d = hd + 0.5 * Math.sin(an * 5 + ph) + 0.3 * Math.sin(an * 13 + ph * 2);
      const skip = hh(Math.floor((an + 3.2) * 7), 3) < 0.08 ? 0.2 : 0.7 + 0.3 * hh(Math.floor((an + 3.2) * 40), 5);
      const ink = Math.exp(-((d / 1.05) ** 2)) * skip * sstep(0.08, 0.4, h) * 0.8;
      let a = ink, col = [52, 104, 196];
      if (hd < -2 && hole > 0.05 && opened.has(Math.round(own ? bx : X / CW) - (own ? Math.round(t.x / CW) : 0) + ',' + (Math.round(own ? by : Y / CH) - (own ? Math.round(t.y / CH) : 0)))) { a = Math.max(a, hole * 0.5); col = ink > hole * 0.5 ? col : [30, 22, 16]; }
      if (a > 0.004) { D[i * 4] = col[0]; D[i * 4 + 1] = col[1]; D[i * 4 + 2] = col[2]; D[i * 4 + 3] = 255 * a; }
    }
    const ov = cnv(W, Hc); ov.getContext('2d').putImageData(img, 0, 0); x.drawImage(ov, 0, 0);
    for (let k = 0; k < 5; k++) {                              // floss ends left in the holes
      const i = Math.round((r() - 0.5) * 11), j = Math.round((r() - 0.5) * 11), px = (i + 0.5) * CW, py = (j + 0.5) * CH, a = r() * 6.28, l = 2 + r() * 3.5;
      const fl = laidThread(densify([[px, py], [px + Math.cos(a) * l * 0.5 + (r() - 0.5) * 1.5, py + Math.sin(a) * l * 0.5], [px + Math.cos(a + 0.5) * l, py + Math.sin(a + 0.5) * l]], 0.3), { rad: 0.42, rgb: toRgb(ramp[(k * 4 + 1) % 9] || RAMP[(k * 4 + 1) % 9]), lift: 0.2, pitch: 0.7, slant: 1, seed: k + 3, shadowA: 0.4 });
      x.drawImage(fl.c, (fl.x0 + hw) * RES, (fl.y0 + hw) * RES);
    }
    return remember(key, { c, x0: -hw, y0: -hw, w: 2 * hw, h: 2 * hw });
  }
  // a letter or count in crosses. own: on our stitched tile (each cross on its own block of cloth, replacing the ground crosses);
  // otherwise on a small cut patch of Aida, so it reads on any tile
  // the preview's rule: black-brown on the warm and green skeins, snow white on the blues and violets (and on anything dark)
  const hueOf = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 18) return -1; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
  const darkInk = (fill) => { const c = toRgb(fill), L = relLum(c), h = hueOf(c); if (L < 0.11) return false; if (h >= 188 && h <= 335) return L > 0.42; return true; };
  const inkFor = (fill) => (darkInk(fill) ? FLOSS : SNOW);
  function glyphImage(kind, txt, own, rgb) {
    const key = kind + '|' + txt + '|' + (own ? 1 : 0) + '|' + rgb.join(',');
    if (cache.has(key)) return cache.get(key);
    const cells = kind === 'L' ? letterCells(txt) : digitCells(txt);
    let back = { cells: true };
    if (!own) { let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9; for (const [i, j] of cells) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
      const m = kind === 'L' ? 0.5 : 0.42;
      back = { calm: 0.42, patch: [(i0 - 0.5 - m) * CW, (j0 - 0.5 - m) * CH, (i1 + 0.5 + m) * CW, (j1 + 0.5 + m) * CH] }; }
    const seed = [...txt].reduce((a, ch) => a * 31 + ch.charCodeAt(0), kind === 'L' ? 7 : 3);
    return remember(key, stitchedImage(cells.map(([i, j]) => [i, j, rgb]), seed, back));
  }

  // ================= 7. THE HOOP, fitted to the board and the tray box =================
  const RINGN = 12, DIMN = 7, DIMSTEP = 0.035;
  // the window fall-off of the current scene: veil alpha at a board point (the scene's soft-light canvas carries the same gradient)
  let fall = null;
  const veilAt = (x, y) => { if (!fall) return 0; const t = clamp((Math.hypot(x - fall.cx, y - fall.cy) - fall.r0) / (fall.r1 - fall.r0)); return t < 0.45 ? 0.07 * t / 0.45 : 0.07 + (0.36 - 0.07) * (t - 0.45) / 0.55; };
  function dimFor(g, x, y) { if (!onDrum() || !fall) return; const k = Math.min(DIMN - 1, Math.round(veilAt(x, y) * 0.75 / DIMSTEP)); if (k > 0) g.setAttribute('filter', `url(#${P}dim${k})`); }
  const ringBand = (k) => {
    const f = (k + 0.5) / RINGN, prof = f < 0.14 ? -0.9 : f > 0.8 ? 0.8 : 0, top = Math.sin(Math.PI * Math.min(1, f * 1.1)) * 0.22;
    const base = 0.84 + top + (f < 0.14 ? -0.25 : 0) + (f > 0.8 ? -0.14 * (f - 0.8) / 0.2 : 0), amp = prof * 0.32 * (f > 0.5 ? 1 : -1);
    return { f, base, amp };
  };
  // shared gradients (objectBoundingBox, so they fit any hoop) and the cloth patterns
  function defsMarkup(urlAida) {
    const lx = Math.cos(ANG0), ly = Math.sin(ANG0), gx1 = f2(0.5 - 0.5 * lx), gy1 = f2(0.5 - 0.5 * ly), gx2 = f2(0.5 + 0.5 * lx), gy2 = f2(0.5 + 0.5 * ly);
    let s = `<pattern id="${P}aida" patternUnits="userSpaceOnUse" x="${f2(-CW / 2)}" y="${f2(-CH / 2)}" width="${f2(AP * CW)}" height="${f2(AP * CH)}"><image href="${urlAida}" width="${f2(AP * CW)}" height="${f2(AP * CH)}" preserveAspectRatio="none"/></pattern>`;
    s += `<pattern id="${P}loose" patternUnits="userSpaceOnUse" patternTransform="rotate(-1.4)" x="${f2(-CW / 2 + 2.1)}" y="${f2(-CH / 2 + 1.3)}" width="${f2(AP * CW)}" height="${f2(AP * CH)}"><image href="${urlAida}" width="${f2(AP * CW)}" height="${f2(AP * CH)}" preserveAspectRatio="none"/></pattern>`;
    for (let k = 0; k < RINGN; k++) {
      const { base, amp } = ringBand(k);
      s += `<linearGradient id="${P}rg${k}" gradientUnits="objectBoundingBox" x1="${gx1}" y1="${gy1}" x2="${gx2}" y2="${gy2}">`;
      for (let m = 0; m <= 6; m++) { const v = -1 + m / 3, b = base + amp * v; s += `<stop offset="${f2(m / 6)}" stop-color="${rgba([222 * b, 191 * b, 146 * b])}"/>`; }
      s += '</linearGradient>';
    }
    s += `<linearGradient id="${P}hl" gradientUnits="objectBoundingBox" x1="${gx1}" y1="${gy1}" x2="${gx2}" y2="${gy2}">` + [[0, 0], [0.72, 0], [0.82, 0.03], [0.9, 0.12], [0.96, 0.3], [1, 0.55]].map(([o, a]) => `<stop offset="${o}" stop-color="#fffaec" stop-opacity="${a}"/>`).join('') + '</linearGradient>';
    s += `<linearGradient id="${P}bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3f1ec"/><stop offset=".35" stop-color="#c9c9c6"/><stop offset="1" stop-color="#6d6d6b"/></linearGradient>`;
    s += `<linearGradient id="${P}bolt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5c5c5a"/><stop offset=".3" stop-color="#f6f5f1"/><stop offset=".6" stop-color="#b5b4b0"/><stop offset="1" stop-color="#4a4a48"/></linearGradient>`;
    s += `<linearGradient id="${P}knob" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6a6a68"/><stop offset=".35" stop-color="#fbfaf6"/><stop offset="1" stop-color="#5a5a58"/></linearGradient>`;
    s += `<linearGradient id="${P}steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3e4248"/><stop offset=".22" stop-color="#fdfdfd"/><stop offset=".42" stop-color="#a8adb4"/><stop offset=".8" stop-color="#5e636a"/><stop offset="1" stop-color="#2a2d31"/></linearGradient>`;
    for (let k = 1; k < DIMN; k++) { const v = f2(1 - k * DIMSTEP); s += `<filter id="${P}dim${k}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="linear" slope="${v}"/><feFuncG type="linear" slope="${v}"/><feFuncB type="linear" slope="${f2(1 - k * DIMSTEP * 1.12)}"/></feComponentTransfer></filter>`; }
    s += `<radialGradient id="${P}dive"><stop offset="0" stop-color="rgb(40,24,10)" stop-opacity=".55"/><stop offset="1" stop-color="rgb(40,24,10)" stop-opacity="0"/></radialGradient>`;
    return s;
  }
  // the smallest circle round every tile (all corners of every hexagon), found by a shrinking search: fine for 15-31 tiles
  function enclose(cells) {
    const V = []; for (const c of cells) for (let k = 0; k < 6; k++) { const a = Math.PI / 180 * (60 * k - 30); V.push([c.x + 47 * Math.cos(a), c.y + 47 * Math.sin(a)]); }
    let cx = V.reduce((s, p) => s + p[0], 0) / V.length, cy = V.reduce((s, p) => s + p[1], 0) / V.length;
    const far = (x, y) => { let m = 0; for (const p of V) m = Math.max(m, Math.hypot(p[0] - x, p[1] - y)); return m; };
    let best = far(cx, cy);
    for (let step = 40; step > 0.3; step *= 0.6) for (let moved = true; moved;) { moved = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) { const v = far(cx + dx * step, cy + dy * step); if (v < best - 1e-6) { best = v; cx += dx * step; cy += dy * step; moved = true; } } }
    return { cx, cy, r: best };
  }
  // where a piece of decor can lie: inside the box (clear of its edge), clear of every tile, and either on the drum or outside the ring
  function clearOf(cells, px, py, rad) { for (const c of cells) if (Math.hypot(c.x - px, c.y - py) < 47 + rad) return false; return true; }
  function loose(o, seed, P0) {                                 // a loose length of floss: the same laid-thread model
    return laidThread(P0, Object.assign({ lift: o.rad * 0.4, pitch: o.rad * 1.5, slant: 1.2, groove: 0.3, seed, gain: 1.3 }, o));
  }
  function ortPath(px, py, rot, seed, n = 26, step = 0.9) {
    const r = rngf(seed), Pp = []; let a = rot, x = px, y = py;
    for (let k = 0; k < n; k++) { a += (r() - 0.5) * 0.35 + 0.04; x += Math.cos(a) * step; y += Math.sin(a) * step; Pp.push([x, y]); }
    return Pp;
  }
  function buildScene(cells, B, ramp) {
    const [bx0, by0, bw, bh] = B, bx1 = bx0 + bw, by1 = by0 + bh;
    const hp = enclose(cells), hx = hp.cx, hy = hp.cy, ri = hp.r + 8, ro = ri + 26, rmid = (ri + ro) / 2;
    const r = rngf(9 + Math.round(ri * 10));
    // --- the soft light: one low-res canvas over the box: creases in the slack cloth, the ring's shadows, ripples in the drum, window fall-off
    const SR = 0.7, W = Math.ceil(bw * SR), Hh = Math.ceil(bh * SR), sc = cnv(W, Hh), s = sc.getContext('2d');
    s.setTransform(SR, 0, 0, SR, -bx0 * SR, -by0 * SR);
    const K = 1 / 1.6;                                         // the preview's page px, in board units
    s.save(); s.beginPath(); s.rect(bx0 - 50, by0 - 50, bw + 100, bh + 100); s.arc(hx, hy, ro + 2, 0, Math.PI * 2, true); s.clip();
    const lg = s.createLinearGradient(bx0, by0, bx1, by1); lg.addColorStop(0, 'rgba(255,250,238,.1)'); lg.addColorStop(1, 'rgba(60,40,20,.16)'); s.fillStyle = lg; s.fillRect(bx0, by0, bw, bh);
    for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2 + r() * 0.2, b = a + (r() - 0.5) * 0.18, L1 = ro + 4, L2b = ro + (160 + r() * 260) * K, w = (14 + r() * 26) * K;
      const nx = -Math.sin(a), ny = Math.cos(a), litSide = Math.sign(nx * L3[0] + ny * L3[1]) || 1;
      for (const [col, off, ww] of [['rgba(70,48,22,.30)', 0, w], ['rgba(255,252,244,.32)', litSide * 0.55 * w, w * 0.45]]) {
        s.save(); s.filter = `blur(${ww * 0.45 * SR}px)`; s.strokeStyle = col; s.lineWidth = ww; s.lineCap = 'round'; s.beginPath();
        s.moveTo(hx + Math.cos(a) * L1 + nx * off, hy + Math.sin(a) * L1 + ny * off); s.quadraticCurveTo(hx + Math.cos(a + 0.04) * (L1 + 90 * K) + nx * off, hy + Math.sin(a + 0.04) * (L1 + 90 * K) + ny * off, hx + Math.cos(b) * L2b + nx * off, hy + Math.sin(b) * L2b + ny * off); s.stroke(); s.restore(); }
    }
    s.save(); s.filter = `blur(${16 * K * SR}px)`; s.strokeStyle = 'rgba(40,24,8,.5)'; s.lineWidth = ro - ri + 10 * K; s.beginPath(); s.arc(hx - LDX * 14 * K, hy - LDY * 14 * K, rmid + 4 * K, 0, Math.PI * 2); s.stroke(); s.restore();
    s.restore();
    s.save(); s.beginPath(); s.arc(hx, hy, ri + 3, 0, Math.PI * 2); s.clip();        // inside the drum
    s.save(); s.filter = `blur(${9 * K * SR}px)`; s.strokeStyle = 'rgba(48,32,16,.5)'; s.lineWidth = 30 * K; s.beginPath(); s.arc(hx - LDX * 12 * K, hy - LDY * 12 * K, ri + 13 * K, 0, Math.PI * 2); s.stroke(); s.restore();
    s.save(); s.filter = `blur(${26 * K * SR}px)`; s.strokeStyle = 'rgba(70,52,30,.14)'; s.lineWidth = 40 * K; s.beginPath(); s.arc(hx, hy, ri + 8 * K, 0, Math.PI * 2); s.stroke(); s.restore();
    for (let k = 0; k < 34; k++) {                           // faint ripples running in from the ring, lit on their window side
      const a = r() * 6.28, l0 = ri - 4, l1 = ri - (24 + r() * (k < 8 ? 90 : 46)) * K, w = (5 + r() * 9) * K, nx = -Math.sin(a), ny = Math.cos(a), lit = nx * L3[0] + ny * L3[1];
      for (const [sg, col] of [[1, lit > 0 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.12)'], [-1, lit > 0 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.16)']]) {
        s.save(); s.filter = `blur(${w * 0.45 * SR}px)`; s.strokeStyle = col; s.lineWidth = w * 0.7; s.lineCap = 'round'; s.beginPath();
        s.moveTo(hx + Math.cos(a) * l0 + nx * sg * w * 0.45, hy + Math.sin(a) * l0 + ny * sg * w * 0.45); s.lineTo(hx + Math.cos(a + 0.02) * l1 + nx * sg * w * 0.3, hy + Math.sin(a + 0.02) * l1 + ny * sg * w * 0.3); s.stroke(); s.restore(); }
    }
    s.save(); s.filter = `blur(${40 * K * SR}px)`; for (let k = 0; k < 10; k++) { const a = r() * 6.28, d = r() * ri * 0.8; s.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.04)' : 'rgba(255,255,255,.05)'; s.beginPath(); s.ellipse(hx + Math.cos(a) * d, hy + Math.sin(a) * d, (60 + r() * 80) * K, (30 + r() * 40) * K, r() * 3, 0, 6.28); s.fill(); } s.restore();
    s.restore();
    // window fall-off over everything below the ring (the preview's multiply, as a veil): bright at the upper left, warm grey at the lower right
    const sz = Math.max(bw, bh) / 487, gc = [hx + (-260 * K) * sz * 1.6, hy + (-430 * K) * sz * 1.6];
    const g1 = s.createRadialGradient(gc[0], gc[1], 60 * K * sz, gc[0], gc[1], 1150 * K * sz);
    g1.addColorStop(0, 'rgba(60,40,20,0)'); g1.addColorStop(0.45, 'rgba(60,44,24,.07)'); g1.addColorStop(1, 'rgba(60,40,20,.36)'); s.fillStyle = g1; s.fillRect(bx0, by0, bw, bh);
    // --- decor: the clasp at a free corner, the parked needle, two orts on the drum
    const corners = [[bx0, by1], [bx1, by1], [bx1, by0], [bx0, by0]];          // bottom-left, bottom-right first: the rotate buttons sit in the top corners
    let clasp = null;
    for (const [qx, qy] of corners) { const a = Math.atan2(qy - hy, qx - hx), px = hx + Math.cos(a) * (ro + 22 * K * 1.4), py = hy + Math.sin(a) * (ro + 22 * K * 1.4);
      if (px > bx0 + 16 && px < bx1 - 16 && py > by0 + 16 && py < by1 - 16) { clasp = a; break; } }
    let needle = null;
    for (const [qx, qy] of [corners[1], corners[0]]) {          // on the slack cloth outside the ring, across a free corner
      const a = Math.atan2(qy - hy, qx - hx); if (clasp != null && Math.abs(((a - clasp + 9 * Math.PI) % (2 * Math.PI)) - Math.PI) < 0.3) continue;
      const cd = Math.hypot(qx - hx, qy - hy), dmid = (ro + 14 + cd - 26) / 2, ux = -Math.sin(a), uy = Math.cos(a);
      for (let L = 110; L >= 56; L -= 6) {
        const m = [hx + Math.cos(a) * dmid, hy + Math.sin(a) * dmid], e = [m[0] - ux * L / 2, m[1] - uy * L / 2], t = [m[0] + ux * L / 2, m[1] + uy * L / 2];
        const ok = [e, t, m].every(([px, py]) => px > bx0 + 18 && px < bx1 - 18 && py > by0 + 18 && py < by1 - 18 && Math.hypot(px - hx, py - hy) > ro + 10);
        if (ok) { needle = { E: e, T: t, L }; break; }
      }
      if (needle) break;
    }
    const orts = [];
    for (let k = 0; k < 72 && orts.length < 2; k++) {
      const a = ANG0 + Math.PI * (orts.length ? 1 : 0) + (k % 2 ? 1 : -1) * Math.floor(k / 2) * 0.09, rr = ri - 15;
      const px = hx + Math.cos(a) * rr, py = hy + Math.sin(a) * rr;
      if (px < bx0 + 22 || px > bx1 - 22 || py < by0 + 22 || py > by1 - 22 || !clearOf(cells, px, py, 12)) continue;
      orts.push([px, py, a]);
    }
    // shadows for the clasp and needle go into the soft-light canvas
    if (clasp != null) { s.save(); s.translate(hx + Math.cos(clasp) * (ro - 2), hy + Math.sin(clasp) * (ro - 2)); s.rotate(clasp); s.scale(K, K); s.translate(8, 8); s.filter = `blur(${7 * K * SR}px)`; s.fillStyle = 'rgba(30,18,6,.45)'; s.fillRect(-6, -13, 44, 26); s.fillRect(16, 28, 22, 14); s.restore(); }
    if (needle) { s.save(); s.filter = `blur(${2 * SR}px)`; s.strokeStyle = 'rgba(30,18,6,.5)'; s.lineWidth = 3; s.lineCap = 'round'; s.beginPath(); s.moveTo(needle.E[0] - LDX * 3, needle.E[1] - LDY * 3); s.lineTo(needle.T[0] - LDX * 3, needle.T[1] - LDY * 3); s.stroke(); s.restore(); }
    const shadeURL = sc.toDataURL('image/png');
    // --- the ring itself: vector, so it is sharp at any size
    let ring = '';
    const bandW = (ro - ri) / RINGN + 0.4;
    for (let k = 0; k < RINGN; k++) { const { f } = ringBand(k); ring += `<circle cx="${f2(hx)}" cy="${f2(hy)}" r="${f2(ri + (ro - ri) * f)}" fill="none" stroke="url(#${P}rg${k})" stroke-width="${f2(bandW)}"/>`; }
    const grain = [['rgba(150,100,52,.17)', 0.55, ''], ['rgba(150,100,52,.11)', 0.9, ''], ['rgba(255,240,210,.22)', 0.5, '']];
    for (let k = 0; k < 260; k++) { const rad = ri + 2 + r() * (ro - ri - 4), a = r() * 6.28, len = 0.03 + r() * 0.35, gi = r() < 0.8 ? (r() < 0.5 ? 0 : 1) : 2;
      grain[gi][2] += `M${f2(hx + Math.cos(a) * rad)} ${f2(hy + Math.sin(a) * rad)}A${f2(rad)} ${f2(rad)} 0 0 1 ${f2(hx + Math.cos(a + len) * rad)} ${f2(hy + Math.sin(a + len) * rad)}`; }
    let wav = '';
    for (let k = 0; k < 46; k++) { const a0 = r() * 6.28, len = 0.4 + r() * 1.4, rad0 = ri + 3 + r() * (ro - ri - 6), amp = (1 + r() * 3) * K, fr = 3 + r() * 6;
      for (let t = 0; t <= 1.0001; t += 0.04) { const a = a0 + len * t, rr = Math.min(ro - 2, Math.max(ri + 2, rad0 + Math.sin(t * fr) * amp)); wav += (t ? 'L' : 'M') + f2(hx + Math.cos(a) * rr) + ' ' + f2(hy + Math.sin(a) * rr); } }
    for (const [col, w, d] of grain) if (d) ring += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f2(w)}"/>`;
    ring += `<path d="${wav}" fill="none" stroke="rgba(135,88,42,.15)" stroke-width=".55"/>`;
    ring += `<circle cx="${f2(hx)}" cy="${f2(hy)}" r="${f2(ri + (ro - ri) * 0.72)}" fill="none" stroke="url(#${P}hl)" stroke-width="3"/>`;
    ring += `<circle cx="${f2(hx)}" cy="${f2(hy)}" r="${f2(ro - 0.4)}" fill="none" stroke="rgba(110,72,34,.55)" stroke-width=".8"/>`;
    ring += `<circle cx="${f2(hx)}" cy="${f2(hy)}" r="${f2(ri + 0.35)}" fill="none" stroke="rgba(40,22,8,.75)" stroke-width="1"/>`;
    if (clasp != null) {                                       // the screw clasp, in the preview's own px (scaled into board units)
      const cxp = hx + Math.cos(clasp) * (ro - 2), cyp = hy + Math.sin(clasp) * (ro - 2), gw = (ro - ri) / K;
      let th = ''; for (let y = -29; y < 29; y += 2.2) th += `M22 ${f2(y)}h10v.8h-10z`;
      let kn = ''; for (let x = 17; x < 38; x += 2) kn += `M${x} 28h.8v14h-.8z`;
      ring += `<g transform="translate(${f2(cxp)} ${f2(cyp)}) rotate(${f2(clasp * 180 / Math.PI)}) scale(${f2(K)})">`
        + `<rect x="${f2(-gw - 1)}" y="-1.8" width="${f2(gw + 2)}" height="3.6" fill="#a8977a"/><rect x="${f2(-gw - 1)}" y="-1.8" width="${f2(gw + 2)}" height="1.4" fill="rgba(50,32,14,.45)"/>`
        + `<rect x="-6" y="-13" width="44" height="10" rx="3" fill="url(#${P}bar)"/><rect x="-6" y="3" width="44" height="10" rx="3" fill="url(#${P}bar)"/>`
        + `<rect x="22" y="-30" width="10" height="60" fill="url(#${P}bolt)"/><path d="${th}" fill="rgba(40,40,40,.35)"/>`
        + `<rect x="16" y="28" width="22" height="14" rx="4" fill="url(#${P}knob)"/><path d="${kn}" fill="rgba(50,50,50,.4)"/></g>`;
    }
    // --- pieces that need laid-thread canvases (only inside the board svg; the box edge stays clear of them)
    const imgs = [];
    if (needle) {
      const { E, T, L } = needle, a = Math.atan2(T[1] - E[1], T[0] - E[0]), eye = [E[0] + Math.cos(a) * 5.6, E[1] + Math.sin(a) * 5.6], coral = toRgb(ramp[0] || RAMP[0]);
      const toward = [hx - E[0], hy - E[1]], tl = Math.hypot(...toward), hole = [E[0] + toward[0] / tl * 22 - Math.cos(a) * 14, E[1] + toward[1] / tl * 22 - Math.sin(a) * 14];
      const P1 = []; for (let q = 0; q <= 1.0001; q += 0.03) { const u = 1 - q, c1 = [eye[0] - Math.cos(a) * 20 + toward[0] / tl * 6, eye[1] - Math.sin(a) * 20 + toward[1] / tl * 6]; P1.push([u * u * eye[0] + 2 * u * q * c1[0] + q * q * hole[0], u * u * eye[1] + 2 * u * q * c1[1] + q * q * hole[1]]); }
      imgs.push(loose({ rad: 1.06, rgb: coral }, 41, densify(P1, 0.6)));
      const nx = -Math.sin(a), ny = Math.cos(a), P2 = []; for (let q = 0; q <= 1.0001; q += 0.04) P2.push([eye[0] + Math.cos(a) * 14 * q + nx * (Math.sin(q * 3) * 4 + q * q * 10), eye[1] + Math.sin(a) * 14 * q + ny * (Math.sin(q * 3) * 4 + q * q * 10)]);
      imgs.push(loose({ rad: 1.06, rgb: coral }, 42, densify(P2, 0.6)));
      needle.a = a;
    }
    for (const [px, py, a] of orts) imgs.push(loose({ rad: 0.94, rgb: toRgb(ramp[orts.indexOf(orts.find((o) => o[0] === px)) ? 8 : 5] || RAMP[5]), shadowA: 0.5 }, 3 + imgs.length, ortPath(px - Math.cos(a + 1.6) * 8, py - Math.sin(a + 1.6) * 8, a + 1.6, 3 + imgs.length)));
    let needleSvg = '';
    if (needle) {
      const { E, L, a } = needle, w = (t) => (t < 0.08 ? 1.3 + t * 2.5 : t > 0.86 ? 1.53 - (t - 0.86) / 0.14 * 0.94 : 1.53 - t * 0.22), inA = 0.43, outA = 0.6;
      const body = (x0, x1) => { let d = ''; for (let t = x0; t <= x1 + 1e-6; t += 0.02) d += (d ? 'L' : 'M') + f2(t * L) + ' ' + f2(-w(t)); for (let t = x1; t >= x0 - 1e-6; t -= 0.02) d += 'L' + f2(t * L) + ' ' + f2(w(t)); return d + 'Z'; };
      needleSvg = `<g transform="translate(${f2(E[0])} ${f2(E[1])}) rotate(${f2(a * 180 / Math.PI)})">`
        + [[inA, 0], [outA, 1]].map(([t]) => `<circle cx="${f2(t * L)}" cy="0" r="3.2" fill="url(#${P}dive)"/>`).join('')
        + `<path d="${body(0, inA)}" fill="url(#${P}steel)"/><path d="${body(outA, 1)}" fill="url(#${P}steel)"/>`
        + `<ellipse cx="${f2(L * 0.06)}" cy="0" rx="${f2(L * 0.035)}" ry=".45" fill="#2c2a26"/></g>`;
    }
    const inner = (shade, ringOnly) => `<rect x="${f2(bx0)}" y="${f2(by0)}" width="${f2(bw)}" height="${f2(bh)}" fill="url(#${P}loose)"/>`
      + `<circle cx="${f2(hx)}" cy="${f2(hy)}" r="${f2(ri + 4)}" fill="url(#${P}aida)"/>`
      + `<image href="${shade}" x="${f2(bx0)}" y="${f2(by0)}" width="${f2(W / SR)}" height="${f2(Hh / SR)}" preserveAspectRatio="none"/>` + ring + (ringOnly ? '' : needleSvg);
    // the board's copy (refers to the shared defs) and the tray box's copy (its own defs), drawn in the same units, so they meet at the svg edge
    const frag = el('g', { class: P + 'drum' }); frag.innerHTML = inner(shadeURL, false);
    for (const o of imgs) { const u = o.c.toDataURL('image/png'); el('image', { href: u, x: f2(o.x0), y: f2(o.y0), width: f2(o.w), height: f2(o.h), preserveAspectRatio: 'none' }, frag); }
    const css = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f2(bx0)} ${f2(by0)} ${f2(bw)} ${f2(bh)}" preserveAspectRatio="none"><defs>${defsMarkup(TX.aidaURL)}</defs>${inner(shadeURL, true)}</svg>`;
    return { fall: { cx: gc[0], cy: gc[1], r0: 60 * K * sz, r1: 1150 * K * sz }, frag, css: `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(css)}")`, id: 'k' + Math.round(Math.random() * 1e9) };
  }

  // ================= 8. RIBBON: a 4 mm ivory silk ribbon threaded through the cloth =================
  // it comes up through a hole just past one chosen letter, lies across, and goes down again just short of the next
  function ribbonImage(len, ang, seed, e0, e1) {
    const key = `rb|${Math.round(ang * 573)}|${len.toFixed(1)}|${seed}|${e0.toFixed(1)}|${e1.toFixed(1)}`; if (cache.has(key)) return cache.get(key);
    const r = rngf(seed), res = RES, ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux, hw0 = 6, lift = 2.2, so = (lift + 1.5) / TANE;
    const bx = len * ux, by = len * uy, pad = hw0 + so + 3, x0 = Math.min(0, bx) - pad, y0 = Math.min(0, by) - pad, W = Math.ceil((Math.abs(bx) + 2 * pad) * res), H = Math.ceil((Math.abs(by) + 2 * pad) * res), NN = W * H;
    const Z = new Float32Array(NN), HIT = new Uint8Array(NN), A = new Float32Array(NN), CC = new Float32Array(NN);
    const span = Math.max(1, len - e0 - e1), tw = 0.35 + r() * 0.2, ph = r() * 6.28, amp = 0.5 + r() * 0.1, sag = (r() - 0.5) * 1.6, TP = 3.6;
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const X = x0 + (px + 0.5) / res, Y = y0 + (py + 0.5) / res, s = X * ux + Y * uy;
      if (s < e0 - 1.2 || s > len - e1 + 1.2) continue;
      const g = sstep(e0 - 1, e0 + TP, s) * sstep(len - e1 + 1, len - e1 - TP, s), hw = hw0 * (0.3 + 0.7 * Math.pow(g, 0.6));
      const th = amp * Math.sin(2 * Math.PI * (s - e0) / span * tw + ph) * g, w0 = sag * Math.sin(Math.PI * clamp((s - e0) / span));
      const w = X * nx + Y * ny - w0, c = w / (hw * Math.cos(th)); if (Math.abs(c) >= 1) continue;
      const i = py * W + px, end = Math.min(s - (e0 - 1.2), len - e1 + 1.2 - s);
      Z[i] = lift * Math.pow(g, 0.35) - 1.2 * (1 - g) + c * hw * Math.sin(th) + 0.35 * (1 - c * c) * g + (1 - g) * 0.5 * Math.cos(c * Math.PI * 3.2 + s * 0.4) + 0.18 * g * Math.sin(c * 4.1 + s * 0.13 + ph);
      HIT[i] = 1; CC[i] = c; A[i] = clamp((1 - Math.abs(c)) * hw * res / 1.1) * clamp(end * res / 2);
    }
    const sh = shadeField(NN, W, H, Z, HIT, { res, march: Math.ceil((lift + 2) * res / TANE), fbScale: 10 });
    const base = [236, 226, 204].map(lin), th = cnv(W, H), tx = th.getContext('2d'), img = tx.createImageData(W, H), Dd = img.data, msk = cnv(W, H), mx = msk.getContext('2d'), mimg = mx.createImageData(W, H);
    for (let i = 0; i < NN; i++) { if (!HIT[i]) continue;
      const px = i % W, py = (i / W) | 0, c = CC[i], sel = Math.abs(c) > 0.86 ? 0.88 : 1;
      const fib = 1 + (hh(Math.round((px * ux + py * uy) * 0.05), Math.round((px * nx + py * ny) * 1.6)) - 0.5) * 0.07;
      const [l, s] = sh(px, py, ux, uy, 0.8, (0.78 + 0.22 * sstep(-1, 2.5, Z[i])) * sel * fib, [20, 0.55, 0.14]);
      for (let k = 0; k < 3; k++) Dd[i * 4 + k] = srgb(soft(base[k] * l * 1.18 + s * 0.95));
      Dd[i * 4 + 3] = 255 * A[i]; mimg.data[i * 4 + 3] = 255 * A[i]; }
    tx.putImageData(img, 0, 0); mx.putImageData(mimg, 0, 0);
    const out = cnv(W, H), x = out.getContext('2d');
    for (const sd of [e0 - 0.5, len - e1 + 0.5]) { const ex = (sd * ux - x0) * res, ey = (sd * uy - y0) * res, gg = x.createRadialGradient(ex, ey, 0, ex, ey, 2.6 * res);
      gg.addColorStop(0, 'rgba(18,10,5,.8)'); gg.addColorStop(1, 'rgba(18,10,5,0)'); x.fillStyle = gg; x.fillRect(ex - 3 * res, ey - 3 * res, 6 * res, 6 * res); }
    x.save(); x.globalAlpha = 0.58; x.filter = `brightness(0) blur(${1.1 * res}px)`; x.drawImage(msk, -LDX * lift * 0.9 / TANE * res, -LDY * lift * 0.9 / TANE * res); x.restore();
    x.drawImage(th, 0, 0);
    return remember(key, { c: out, x0, y0, w: W / res, h: H / res });
  }
  // how far along direction (ux, uy) from a ribbon point the ribbon must stay under the cloth: clear of the stitched letter
  // (rows -6..0 about the ribbon line), of a classic letter lower down, and of a two-digit count
  // boxes are relative to the ribbon line (the stitched letter's centre, 16 units above the tile centre)
  const DIVE_BOX = [[-14.8, -20.4, 14.8, 20.4], [-13.5, 0, 13.5, 24]];   // the stitched 5x7 letter; a classic letter (centred lower, a little wider at the foot)
  const diveMemo = new Map();
  function diveAt(ux, uy) {
    const k = Math.round(Math.atan2(uy, ux) * 100); if (diveMemo.has(k)) return diveMemo.get(k);
    const nx = -uy, ny = ux, hw = 4.8, hit = (s) => { for (let w = -hw; w <= hw; w += 1) { const px = ux * s + nx * w, py = uy * s + ny * w; for (const [a, b, c, d] of DIVE_BOX) if (px > a && px < c && py > b && py < d) return true; } return false; };
    let s = 0; for (let q = 60; q >= 0; q -= 0.5) if (hit(q)) { s = q; break; }
    diveMemo.set(k, s + 2.5); return s + 2.5;
  }

  // ================= 9. THE ORTS: snipped floss tails for the celebration =================
  function ortSprites(ramp, dpr) {
    const key = 'orts|' + ramp.join(',') + '|' + dpr; if (cache.has(key)) return cache.get(key);
    const out = [];
    for (let k = 0; k < 27; k++) {
      const rgb = toRgb(ramp[k % 9] || RAMP[k % 9]), r = rngf(70 + k), n = 14 + Math.floor(r() * 18), Pp = ortPath(0, 0, r() * 6.28, 90 + k, n, 1.3);
      const f = laidThread(Pp, { rad: 1.25, rgb, lift: 0.5, pitch: 1.9, slant: 1.2, groove: 0.3, res: 1.6 * dpr, seed: k, shadowA: 0.001, gain: 1.3 });
      const e = Pp[Pp.length - 1], x = f.c.getContext('2d'), a = Math.atan2(e[1] - Pp[Pp.length - 2][1], e[0] - Pp[Pp.length - 2][0]);
      x.save(); x.scale(1.6 * dpr, 1.6 * dpr); x.translate(-f.x0, -f.y0); x.strokeStyle = rgba(mix(rgb, [255, 255, 255], 0.2), 0.8); x.lineWidth = 0.3;
      for (let m = 0; m < 6; m++) { const b = a + (m - 2.5) * 0.24; x.beginPath(); x.moveTo(e[0], e[1]); x.lineTo(e[0] + Math.cos(b) * (2 + r() * 2.5), e[1] + Math.sin(b) * (2 + r() * 2.5)); x.stroke(); }
      x.restore();
      const cxm = Pp.reduce((s, p) => s + p[0], 0) / Pp.length, cym = Pp.reduce((s, p) => s + p[1], 0) / Pp.length;
      const sh = cnv(f.c.width, f.c.height), sx = sh.getContext('2d'); sx.filter = `brightness(0) blur(${1.2 * dpr}px)`; sx.drawImage(f.c, 0, 0);
      out.push({ c: f.c, sh, w: f.w, h: f.h, ox: f.x0 - cxm, oy: f.y0 - cym });
    }
    return remember(key, out);
  }

  // ================= 10. PANEL PREVIEWS: small vector sketches =================
  const uid = () => P + 'pv' + Math.random().toString(36).slice(2, 8);
  const crossPath = (cells, s, ox, oy) => cells.map(([i, j]) => { const x = ox + i * s, y = oy + j * s, h = s * 0.4; return `M${f2(x - h)} ${f2(y - h)}L${f2(x + h)} ${f2(y + h)}M${f2(x - h)} ${f2(y + h)}L${f2(x + h)} ${f2(y - h)}`; }).join('');
  const aidaBg = (id, w, h, x = 0, y = 0, s = 2) => `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><rect width="${s}" height="${s}" fill="#ece4d0"/><circle cx="0" cy="0" r="${f2(s * 0.22)}" fill="#a89a80"/></pattern><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id})"/>`;
  const hexCellsS = (R, s) => { const out = []; for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) { const x = i * s, y = j * s, ay = Math.abs(y), hw = ay <= R / 2 ? R * 0.866 : R * 0.866 * (R - ay) / (R / 2); if (ay < R - s * 0.3 && Math.abs(x) <= hw - s * 0.5) out.push([i, j]); } return out; };
  function pvTile(fill, R, s, letter, n) {
    const cells = hexCellsS(R, s), mark = new Set();
    if (letter) letterCells(letter).forEach(([i, j]) => mark.add(i + ',' + (j + 2)));
    const ground = cells.filter(([i, j]) => !mark.has(i + ',' + j)), ink = cells.filter(([i, j]) => mark.has(i + ',' + j));
    const dark = mix(toRgb(fill), [20, 10, 0], 0.35), lite = mix(toRgb(fill), [255, 255, 255], 0.3);
    let out = `<path d="${crossPath(ground, s, 0, 0)}" stroke="${rgba(dark)}" stroke-width="${f2(s * 0.55)}" stroke-linecap="round"/><path d="${crossPath(ground, s, -s * 0.06, -s * 0.06)}" stroke="${fill}" stroke-width="${f2(s * 0.36)}" stroke-linecap="round"/><path d="${crossPath(ground, s, -s * 0.12, -s * 0.12)}" stroke="${rgba(lite)}" stroke-width="${f2(s * 0.1)}" stroke-linecap="round" opacity=".7"/>`;
    if (ink.length) out += `<path d="${crossPath(ink, s, 0, 0)}" stroke="#2c1e18" stroke-width="${f2(s * 0.5)}" stroke-linecap="round"/>`;
    void n; return out;
  }

  // ================= THE MODULE =================
  return {
    id: ID,
    name: 'Cross-stitch',
    blurb: 'Two strands of cotton floss on 14-count Aida, stretched in a beech hoop under one window.',
    fonts: [],
    ramp: RAMP,
    names: { palette: 'DMC Skeins', tray: 'Beech Hoop', finish: 'Full Crosses', font: 'Stitched Caps', counts: 'Stitched Numerals', walls: 'Couched Cord', trail: 'Silk Ribbon', party: 'Orts Jar' },
    build(H) {
      const t0 = performance.now();
      floss(); aidaCanvas(); holeBlob();
      TX.aidaURL = TX.aidaC.toDataURL('image/png');
      TX.ms = { floss: performance.now() - t0 };
      // every tile of our own skeins, both on our drum and as cut hexagons; the perle ring; encoded off the main thread
      for (const f of RAMP) for (let v = 0; v < NVAR; v++) urlOf(tileImage(f, v, true), () => {});
      TX.ms.tiles = performance.now() - t0;
      const rg = ringImage(); rg.sync = true; urlOf(rg, () => {});
      TX.ms.all = performance.now() - t0;
      document.body.dataset.mstitch = JSON.stringify(TX.ms, (k, v) => (typeof v === 'number' ? Math.round(v) : v));
    },
    defs(defs, H) { defs.insertAdjacentHTML('beforeend', defsMarkup(TX.aidaURL)); },
    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t, H) { placeImage(g, goneImage(t, onDrum(), H.ramp()), t.x, t.y); },
      light: true,
      apply(e, H) {                                            // until the board is measured: plain cloth (tray.under then lays the whole photograph in)
        e.style.background = `#e6dfcc url(${TX.aidaURL}) 0 0/${f2(AP * CW * 1.1)}px ${f2(AP * CH * 1.1)}px`;
        e.style.boxShadow = '0 1px 2px rgba(60,40,15,.25), 0 6px 18px rgba(50,32,12,.18)';
        e.style.color = '#3a3129';
      },
      under(g, H, info) {
        const svg = g.ownerSVGElement, tray = svg && svg.closest('.tray');
        const vb = svg ? svg.viewBox.baseVal : null;
        let B = vb ? [vb.x - 12, vb.y - 12, vb.width + 24, vb.height + 24] : [-260, -240, 520, 480];
        if (tray) { const m = svg.getScreenCTM(), rr = tray.getBoundingClientRect(); if (m && m.a > 0 && rr.width > 0) B = [(rr.left - m.e) / m.a, (rr.top - m.f) / m.d, rr.width / m.a, rr.height / m.d]; }
        B = [Math.floor(B[0]), Math.floor(B[1]), Math.ceil(B[2] + 1), Math.ceil(B[3] + 1)];
        const ramp = H.ramp();
        const key = 'scene|' + B.join(',') + '|' + info.cells.map((c) => Math.round(c.x) + ',' + Math.round(c.y)).join(';') + '|' + ramp[0] + ramp[5] + ramp[8];
        let sc = cache.get(key); if (!sc) { for (const k of [...cache.keys()]) if (k.startsWith('scene|')) cache.delete(k); sc = remember(key, buildScene(info.cells, B, ramp)); }
        drumEl = sc.frag.cloneNode(true); g.append(drumEl); fall = sc.fall;
        if (tray && tray.style.getPropertyValue('--m-stitch') !== sc.id) { tray.style.backgroundImage = sc.css; tray.style.backgroundSize = '100% 100%'; tray.style.backgroundColor = '#e6dfcc'; tray.style.setProperty('--m-stitch', sc.id); }
      },
    },
    finish: {
      tile(g, t, H) {
        const own = onDrum(), v = H.hash(ID, t.i, Math.round(t.x), Math.round(t.y)) % NVAR;
        dimFor(placeImage(g, tileImage(t.fill, v, own), t.x, t.y, P + 't'), t.x, t.y);
        if (t.sel) placeImage(g, ringImage(), t.x, t.y);
      },
      ink(t) { return darkInk(t.fill) ? '#2c1e18' : '#f7f3ea'; },
    },
    font: {
      letter(g, t, H) {
        const own = !!g.querySelector('.' + P + 't'), rgb = own ? inkFor(t.fill) : FLOSS;
        const e = placeImage(g, glyphImage('L', FONT[t.letter] ? t.letter : '?', own, rgb), t.x, t.y); if (own) dimFor(e, t.x, t.y); else e.setAttribute('class', 'upright');   // a loose patch may turn upright; on our tile the crosses sit on the tile's own Aida grid, so they turn with it
      },
    },
    counts: {
      count(g, t, H) {
        const own = !!g.querySelector('.' + P + 't'), rgb = own ? inkFor(t.fill) : FLOSS;
        const o = glyphImage('N', String(t.n), own, rgb);
        if (own) { dimFor(placeImage(g, o, t.x, t.y), t.x, t.y); return; }   // on our tile the crosses sit on the tile's own Aida grid, so they turn with it
        // a loose patch on someone else's tile: other letters fill the middle and hang below it (p, y, g), so the patch
        // shrinks and sits low, where a count usually goes. It may turn upright.
        const k = 0.6, cx = o.x0 + o.w / 2, cy = o.y0 + o.h / 2;
        placeImage(el('g', { class: 'upright', transform: `translate(${f2(t.x)} ${f2(t.y + 33)}) scale(${k}) translate(${f2(-cx)} ${f2(-cy)})` }, g), o);
      },
    },
    walls: {
      wall(g, pts, H) {
        const key = 'w|' + pts.map((v) => Math.round(v * 10)).join(',');
        const o = cache.get(key) || remember(key, laidThread(filletPts(pts, 5), { rad: 3.3, rgb: [52, 36, 28], lift: 0.9, pitch: 4.1, slant: 1.25, groove: 0.38, sharp: 0.7, tacks: 9.5, tackRgb: [214, 192, 156], tackRad: 0.62, plunge: true, seed: Math.round(pts[0] * 13 + pts[1] * 7), gain: 1.6, gloss: [30, 0.55, 0.1] }));
        placeImage(g, o);
      },
    },
    trail: {
      trail(g, pts, H, info) {                                // the ribbon surfaces between chosen letters and dives under each one
        const C = pts.map(([x, y]) => [x, y + LETTER_CY]);
        for (let k = 0; k < C.length - 1; k++) { const a = C[k], b = C[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), ux = Math.cos(ang), uy = Math.sin(ang);
          if (len < 1) continue;
          placeImage(g, ribbonImage(len, ang, 11 + k % 3, diveAt(ux, uy), diveAt(-ux, -uy)), a[0], a[1]); }
      },
    },
    party: {
      start(ctx, W, Ht, cx, cy, H, info) {                    // the orts jar tips over: snipped floss tails tumble out across the hoop
        const dpr = Math.min(2, window.devicePixelRatio || 1), spr = ortSprites(info.ramp || RAMP, dpr), bb = info.board || { left: cx - 250, top: cy - 230, width: 500, height: 460 };
        const sc = Math.max(0.7, Math.min(1.6, bb.width / 480)), r = rngf(Date.now() % 100000 + 7), N = 90;
        const mouth = [bb.left + bb.width * 0.06, bb.top + bb.height * 0.08];
        const ps = Array.from({ length: N }, (_, k) => {
          const a = 0.68 + (r() - 0.5) * 1.25, sp = (3.2 + Math.pow(r(), 0.85) * 8.8) * sc, s = spr[k % spr.length];
          return { s, t0: k * 8 + r() * 50, x: mouth[0] + (r() - 0.5) * 24, y: mouth[1] + (r() - 0.5) * 24, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, z: 35 + r() * 40, vz: 1.8 + r() * 3, rot: r() * 6.28, vr: (r() - 0.5) * 0.4, sc: sc * (0.9 + r() * 0.35), on: false };
        });
        return {
          dur: 3400, stillT: 1100,
          frame(t, k, fade) {
            ctx.save();
            for (const p of ps) {
              if (t < p.t0) continue;
              if (!p.on) { p.on = true; }
              const fr = p.z > 0 ? 0.993 : 0.87;              // in the air they drift; on the cloth they skid and stop
              p.vx *= fr ** k; p.vy *= fr ** k; p.x += p.vx * k; p.y += p.vy * k;
              if (p.z > 0 || p.vz > 0) { p.vz -= 0.3 * k; p.z = Math.max(0, p.z + p.vz * k); if (p.z === 0 && p.vz < 0) { p.vz = Math.abs(p.vz) > 1.5 ? -p.vz * 0.25 : 0; } }
              p.vr *= (p.z > 0 ? 0.995 : 0.85) ** k; p.rot += p.vr * k;
              const lift = 1 + p.z * 0.006, sx = p.s.w * p.sc * lift, sy = p.s.h * p.sc * lift;
              ctx.save(); ctx.translate(p.x - LDX * (2 + p.z * 0.35), p.y - LDY * (2 + p.z * 0.35)); ctx.rotate(p.rot); ctx.globalAlpha = 0.4 * Math.max(0, fade) / (1 + p.z * 0.02);
              ctx.drawImage(p.s.sh, p.s.ox * p.sc * lift, p.s.oy * p.sc * lift, sx, sy); ctx.restore();
              ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.max(0, fade);
              ctx.drawImage(p.s.c, p.s.ox * p.sc * lift, p.s.oy * p.sc * lift, sx, sy); ctx.restore();
            }
            ctx.restore();
          },
        };
      },
    },
    preview: {
      tray() { const id = uid(); return `<svg viewBox="-28 -21 56 42"><defs>${''}</defs><rect x="-28" y="-21" width="56" height="42" fill="#d8ccb0"/>${aidaBg(id, 56, 42, -28, -21, 1.8)}<circle cx="-30" cy="-26" r="48" fill="none" stroke="rgba(50,30,10,.28)" stroke-width="9" transform="translate(2 3)"/><circle cx="-30" cy="-26" r="48" fill="none" stroke="#d9bc8c" stroke-width="8"/><circle cx="-30" cy="-26" r="51.5" fill="none" stroke="#f1dcb4" stroke-width="1.2" opacity=".8"/><circle cx="-30" cy="-26" r="44.2" fill="none" stroke="#7a5430" stroke-width=".8"/><rect x="12" y="10" width="11" height="4" rx="1.4" fill="#c9c9c6" transform="rotate(42 18 12)"/></svg>`; },
      finish() { const id = uid(); return `<svg viewBox="-28 -21 56 42">${aidaBg(id, 56, 42, -28, -21, 1.8)}<g>${pvTile(RAMP[2], 21, 3.6, '', 0)}</g></svg>`; },
      font() { const id = uid(); const cells = letterCells('A').map(([i, j]) => [i, j + 3]); return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="#5a6cc4"/><rect x="-11" y="-15" width="22" height="30" rx="2" fill="rgba(30,20,10,.35)" transform="translate(1.2 1.4)"/>${aidaBg(id, 22, 30, -11, -15, 1.8)}<path d="${crossPath(cells, 3.4, 0, 0)}" stroke="#2c1e18" stroke-width="1.8" stroke-linecap="round"/></svg>`; },
      counts() { const id = uid(); const cells = []; DIG[3].split('|').forEach((row, j) => [...row].forEach((v, i) => { if (v === '#') cells.push([i - 1, j - 2]); })); return `<svg viewBox="-28 -21 56 42">${aidaBg(id, 56, 42, -28, -21, 1.8)}<g transform="translate(-4 -2)">${pvTile(RAMP[4], 24, 3.4, '', 0)}</g><rect x="-10" y="-11" width="17" height="21" rx="1.5" fill="#ece4d0"/><path d="${crossPath(cells, 3.6, -1.5, -0.5)}" stroke="#2c1e18" stroke-width="2" stroke-linecap="round"/></svg>`; },
      walls() { const id = uid(); const d = 'M-22 14L-6 -2L-6 -18'; return `<svg viewBox="-28 -21 56 42">${aidaBg(id, 56, 42, -28, -21, 1.8)}<path d="${d}" fill="none" stroke="rgba(40,24,8,.35)" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round" transform="translate(1.5 2)"/><path d="${d}" fill="none" stroke="#3a2a20" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#8a6a52" stroke-width="3.6" stroke-dasharray="1 2.2" stroke-linejoin="round"/><path d="M-17 7.5l3 3M-10.5 1l3 3M-8.5 -9h5" stroke="#e0caa0" stroke-width="1.4" stroke-linecap="round"/></svg>`; },
      trail() { const id = uid(); return `<svg viewBox="-28 -21 56 42">${aidaBg(id, 56, 42, -28, -21, 1.8)}<path d="M-20 8C-10 2 0 0 6 -4" fill="none" stroke="rgba(40,24,8,.3)" stroke-width="6.5" stroke-linecap="round" transform="translate(1.5 2)"/><path d="M-20 8C-10 2 0 0 6 -4" fill="none" stroke="#efe5cf" stroke-width="6" stroke-linecap="round"/><path d="M-20 8C-10 2 0 0 6 -4" fill="none" stroke="#fffaf0" stroke-width="1.8" stroke-linecap="round" opacity=".9" transform="translate(-.6 -1.2)"/><circle cx="-22" cy="9" r="2.2" fill="#3a2414" opacity=".7"/><circle cx="9" cy="-6" r="2.2" fill="#3a2414" opacity=".7"/></svg>`; },
      party() { const id = uid(); const r = rngf(5); let s = ''; for (let k = 0; k < 9; k++) { let x = -20 + r() * 40, y = -14 + r() * 28, a = r() * 6.28, d = `M${f2(x)} ${f2(y)}`; for (let m = 0; m < 6; m++) { a += (r() - 0.5) * 1.2; x += Math.cos(a) * 2.4; y += Math.sin(a) * 2.4; d += `L${f2(x)} ${f2(y)}`; } s += `<path d="${d}" fill="none" stroke="${RAMP[k]}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`; } return `<svg viewBox="-28 -21 56 42">${aidaBg(id, 56, 42, -28, -21, 1.8)}${s}</svg>`; },
    },
  };
})());
