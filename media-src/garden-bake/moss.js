// Cushion moss for the walls: wall screw-moss (Tortula muralis) as it grows between pavers. Thousands of shoots,
// each a spiral of lance-shaped leaves ending in a silvery hair point; red setae holding capsules (young ones
// green-gold under a pale calyptra, ripe ones brown with a red peristome); dew on a few tips.
'use strict';
const { Scene, rng, clamp, mix, smooth, norm3, hex, fbm } = require('./core');

const C = {
  tip: hex('#9fbc34'), tip2: hex('#c8c254'), mid: hex('#4f7a1c'), deep: hex('#16280a'), base: hex('#4a3a1e'), dead: hex('#7a6232'),
  hair: hex('#c9d1b8'), setaB: hex('#3e0e0a'), setaM: hex('#7a1c10'), setaT: hex('#a2501e'),
  capG: hex('#8aa030'), capB: hex('#5e2e10'), caly: hex('#dccf96'), peri: hex('#9a2812'),
};
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
// the wall mosses. Each differs in colour, leaf shape and spread, hair points, cushion form and sporophytes.
const SP = {
  // wall screw-moss: yellow-green rosettes, some silvery hair points, red setae with leaning capsules
  tortula: { ...C, hairP: 0.55, hairL: [0.35, 0.35], L: [1.75, 1.2], w: 0.3, spread: [1.3, 0.8], cup: 0.28, len: [1.8, 1.6], step: 1.15, H: 1, hum: 6, setae: 22, setaL: [3.8, 3.6], tr: 0.62 },
  // grey-cushion moss: tight hoary domes, every leaf ending in a long white hair; short curved setae
  grimmia: { ...C, tip: hex('#6f8a3e'), tip2: hex('#8c9a5e'), mid: hex('#34501c'), deep: hex('#101a06'), hair: hex('#d4d8c4'), hairP: 0.8, hairL: [0.5, 0.4], L: [1.25, 0.95], w: 0.26, spread: [1.0, 0.45], cup: 0.3, len: [1.6, 1.0], step: 0.95, H: 1.15, hum: 9, humR: [2.4, 2.4], setae: 8, setaL: [1.4, 0.8], setaB: hex('#6a5a20'), setaM: hex('#a08a30'), setaT: hex('#c8a848'), tr: 0.5 },
  // silver moss: catkin-like shoots, leaves pressed close, silvery-white tips; nodding wine-red capsules
  bryum: { ...C, tip: hex('#c4ceaa'), tip2: hex('#dfe4cc'), mid: hex('#5e7e40'), deep: hex('#1a2c10'), hairP: 0, L: [0.85, 0.7], w: 0.34, spread: [0.45, 0.22], cup: 0.4, len: [1.2, 0.8], step: 0.8, H: 0.6, hum: 8, setae: 14, setaL: [2.4, 1.4], capB: hex('#5a1a14'), peri: hex('#7a2016'), tr: 0.45 },
  // haircap moss: tall, dark green shoots opening into stars; tall golden setae with hairy hoods
  polytrichum: { ...C, tip: hex('#4e8a2c'), tip2: hex('#6aa034'), mid: hex('#24481a'), deep: hex('#0c1806'), base: hex('#5a3a1a'), hairP: 0, L: [2.6, 2.1], w: 0.19, spread: [1.55, 1.25], cup: 0.35, len: [3.4, 2.2], step: 1.7, H: 1.3, hum: 5, setae: 9, setaL: [7, 4], setaB: hex('#5a2a10'), setaM: hex('#9a5a20'), setaT: hex('#c89040'), caly: hex('#d8b870'), capB: hex('#8a6a30'), tr: 0.55, nLeaves: [16, 8] },
  // redshank: a low, olive carpet under a haze of purple-red setae
  ceratodon: { ...C, tip: hex('#8a9a38'), tip2: hex('#a89c44'), mid: hex('#4a6020'), deep: hex('#18200a'), hairP: 0, L: [1.2, 0.95], w: 0.22, spread: [1.1, 0.7], cup: 0.25, len: [1.3, 0.8], step: 0.9, H: 0.7, hum: 7, setae: 70, setaL: [3.2, 2.6], setaB: hex('#3a0a18'), setaM: hex('#6a1428'), setaT: hex('#8a2a3a'), capB: hex('#3a1420'), peri: hex('#5a1020'), tr: 0.6 },
};

// one shoot: base point, axis, height; leaves spiral up it
function shoot(sc, r, base, axis, len, opt) {
  const S = opt.sp || SP.tortula, nl = S.nLeaves || [11, 7], n = nl[0] + Math.floor(r() * nl[1]), hue = r(), dead = r() < opt.deadP, hairy = r() < S.hairP;
  const tipC = dead ? S.dead : lerp3(S.tip, S.tip2, hue * 0.7), midC = dead ? lerp3(S.dead, S.base, 0.4) : lerp3(S.mid, S.tip, hue * 0.25);
  let ph = r() * 6.283; const tint = opt.tint || [1, 1, 1];
  const ref = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = norm3([axis[1] * ref[2] - axis[2] * ref[1], axis[2] * ref[0] - axis[0] * ref[2], axis[0] * ref[1] - axis[1] * ref[0]]);
  const v = norm3([axis[1] * u[2] - axis[2] * u[1], axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]]);
  for (let k = 0; k < n; k++) {
    const f = 0.3 + 0.7 * k / (n - 1); ph += 2.4;
    const o = [base[0] + axis[0] * len * f, base[1] + axis[1] * len * f, base[2] + axis[2] * len * f];
    const spread = mix(S.spread[0], S.spread[1], f) + (r() - 0.5) * 0.25, out = [u[0] * Math.cos(ph) + v[0] * Math.sin(ph), u[1] * Math.cos(ph) + v[1] * Math.sin(ph), u[2] * Math.cos(ph) + v[2] * Math.sin(ph)];
    const d = norm3([axis[0] * Math.cos(spread) + out[0] * Math.sin(spread), axis[1] * Math.cos(spread) + out[1] * Math.sin(spread), axis[2] * Math.cos(spread) + out[2] * Math.sin(spread)]);
    const L = (mix(S.L[0], S.L[1], f) + (r() - 0.5) * 0.35 * S.L[1]) * opt.scale, w = (S.w + r() * 0.06) * opt.scale;
    const t = [o[0] + d[0] * L, o[1] + d[1] * L, o[2] + d[2] * L - 0.12 * L * (1 - f)];
    const age = 1 - f, shade = 0.75 + r() * 0.35;
    sc.leaf(o, t, w, (s, q) => { const c = lerp3(lerp3(S.deep, midC, Math.min(1, s * 1.6) * (1 - age * 0.5)), tipC, Math.pow(s, 1.6) * (0.4 + 0.6 * f)); const rib = Math.abs(q) < 0.18 ? 0.82 : 1; return [c[0] * shade * rib * tint[0], c[1] * shade * rib * tint[1], c[2] * shade * rib * tint[2]]; },
      { cup: S.cup, tr: dead ? 0.2 : S.tr, sp: 0.12, sh: 24, prof: (s) => Math.sin(Math.PI * Math.pow(s, 0.55)) * (1 - 0.35 * s) });
    if (hairy && f > 0.55 && !dead) {        // the silvery hair point continues the nerve past the leaf tip
      const hl = (S.hairL[0] + r() * S.hairL[1]) * opt.scale, ht = [t[0] + d[0] * hl, t[1] + d[1] * hl, t[2] + d[2] * hl * 0.6];
      sc.stalk([t, ht], (s) => 0.04 * (1 - s * 0.7) * opt.scale, () => S.hair, { tr: 0.4, sp: 0.3, sh: 60 });
    }
  }
}

function seta(sc, r, base, opt) {
  const S = opt.sp || SP.tortula, C = S, az = r() * 6.283, lean = 0.12 + r() * 0.42, L = (S.setaL[0] + r() * S.setaL[1]) * opt.scale, bend = (r() - 0.5) * 0.5;
  const dir = norm3([Math.cos(az) * Math.sin(lean), Math.sin(az) * Math.sin(lean), Math.cos(lean)]);
  const pts = []; for (let k = 0; k <= 14; k++) { const s = k / 14, b = bend * s * s; pts.push([base[0] + dir[0] * L * s + Math.cos(az + 1.57) * b, base[1] + dir[1] * L * s + Math.sin(az + 1.57) * b, base[2] + dir[2] * L * s - 0.6 * s * s * Math.sin(lean)]); }
  const young = r() < 0.4, top = pts[pts.length - 1];
  sc.stalk(pts, (s) => (0.11 - 0.03 * s) * opt.scale, (s) => (s < 0.5 ? lerp3(C.setaB, C.setaM, s * 2) : lerp3(C.setaM, C.setaT, (s - 0.5) * 2 * (young ? 1 : 0.6))), { tr: 0.55, sp: 0.35, sh: 40 });
  // capsule: leaning, ellipsoidal, at the top of the seta; the axis keeps bending the seta's way
  const cl = (0.95 + r() * 0.35) * opt.scale, cw = (0.24 + r() * 0.05) * opt.scale, ax2 = Math.hypot(dir[0], dir[1]) || 1, ax = [dir[0] / ax2, dir[1] / ax2];
  const proj = Math.max(0.35, Math.sin(lean + 0.5)), cc = [top[0] + ax[0] * cl * proj * 0.5, top[1] + ax[1] * cl * proj * 0.5, top[2] + 0.1];
  sc.blob(cc, cl * proj * 0.5 + cw * 0.4, cw, cw * 1.1, ax, (u, v) => {
    if (young) return u > 0.15 ? C.caly : lerp3(C.capG, C.caly, clamp((u + 0.2) * 2));
    return u > 0.82 ? C.peri : lerp3(C.capB, lerp3(C.capB, C.setaT, 0.5), clamp(0.5 - v * 0.5));
  }, { tr: young ? 0.6 : 0.45, sp: 0.5, sh: 50 });
}

function drop(sc, r, c, rad) {        // a dew drop: dark glass with a sharp sun glint and a caustic on the far side
  sc.blob(c, rad, rad * 0.92, rad * 0.8, [1, 0], () => [0.02, 0.03, 0.03], { sp: 2.6, sh: 400 });
  const ci = Math.round(sc.px(c[0] + rad * 0.38)), cj = Math.round(sc.py(c[1] + rad * 0.32)), R = rad * 0.42 * sc.ppu;
  for (let j = Math.floor(cj - R); j <= cj + R; j++) for (let i = Math.floor(ci - R); i <= ci + R; i++) {
    if (i < 0 || j < 0 || i >= sc.W || j >= sc.H) continue; const d = Math.hypot(i - ci, j - cj) / R; if (d > 1) continue;
    const p = (j * sc.W + i) * 3, e = (1 - d * d) * 1.4; sc.em[p] += 1.0 * e; sc.em[p + 1] += 0.95 * e; sc.em[p + 2] += 0.75 * e;
  }
}

// a strip of moss along a wall edge. ang: the edge's direction on screen; len: edge length; the image is centred on
// the edge's midpoint. Returns the scene (not yet lit).
// which species grows where: two or three mosses meet in irregular patches along one cushion
function mixer(seed, kinds) {
  const ks = kinds.map((k) => SP[k]), nA = fbm(seed + 21, 3), nB = fbm(seed + 22, 2);
  return (u, v) => { if (ks.length === 1) return ks[0]; const f = clamp(0.5 + nA(u * 0.11, v * 0.11) * 1.0 + nB(u * 0.5, v * 0.5) * 0.12); return ks[Math.min(ks.length - 1, Math.floor(f * ks.length))]; };
}
function mossEdge(seed, ang, opt = {}) {
  const mixAt = mixer(seed, opt.kinds || ['tortula']), S0 = SP[(opt.kinds || ['tortula'])[0]];
  const S = opt.sp || { ...S0, H: (opt.kinds || ['tortula']).reduce((a, k) => a + SP[k].H, 0) / (opt.kinds || ['tortula']).length, hum: 7 }, r = rng(seed), ppu = opt.ppu ?? 8, L = (opt.len ?? 47) + 2 * (opt.over ?? 8), Wd = 24;
  const ex = Math.cos(ang), ey = Math.sin(ang), nx = -ey, ny = ex;
  const bw = Math.abs(ex) * L + Math.abs(nx) * Wd, bh = Math.abs(ey) * L + Math.abs(ny) * Wd;
  const sc = new Scene(bw, bh, ppu, -bw / 2, -bh / 2); sc.recv = 0;
  const nH = fbm(seed + 1, 3), nW = fbm(seed + 2, 3), nD = fbm(seed + 3, 2);
  const half = L / 2, end = half - 1.5;
  const nE = fbm(seed + 4, 3), hum = Array.from({ length: S.hum }, (_, k) => [-half + 6 + k * (L - 12) / (S.hum - 1) + (r() - 0.5) * 5, (S.humR || [3, 3.5])[0] + r() * (S.humR || [3, 3.5])[1], (r() - 0.5) * 3]);
  const hw = (s) => (7.8 + nW(s * 0.12, 0.5) * 1.8 + nE(s * 0.55, 1.5) * 1.1) * smooth(end + 0.5, end - 7, Math.abs(s)) ** 0.35;
  const hc = (s, q) => {         // a row of hummocks, each a low dome, merging into one cushion
    const w = hw(s); if (w <= 0.2) return -1; const t = 1 - (q / w) ** 2; if (t <= 0) return -1;
    let hm = 0; for (const [c, rad, off] of hum) { const d = ((s - c) / rad) ** 2 + ((q - off) / (w * 0.9)) ** 2; hm = Math.max(hm, Math.exp(-d * 1.1)); }
    return S.H * (1.8 + 4.2 * hm + nH(s * 0.18, q * 0.18) * 0.8) * Math.pow(t, 0.6) * smooth(end + 1, end - 5, Math.abs(s)) ** 0.5 + 0.35;
  };
  const toXY = (s, q) => [ex * s + nx * q, ey * s + ny * q];
  // the crack floor under the moss (only seen through gaps)
  sc.ground((x, y) => { const s = x * ex + y * ey, q = x * nx + y * ny; return hc(s, q) > 0 && Math.abs(q) < 7.2 ? -2.6 + nD(s * 0.3, q * 0.3) * 0.3 : null; }, () => hex('#2a1e12'));
  const nP = fbm(seed + 9, 3), patch = (s, q) => { const v = nP(s * 0.07, q * 0.07); return v > 0.12 ? [1.08, 1.02, 0.7] : v < -0.2 ? [0.78, 0.9, 0.8] : [1, 1, 1]; };
  const shoots = [];
  const step = 1.0 * (opt.scale ?? 1);
  for (let s = -half; s <= half; s += step) for (let q = -11; q <= 11; q += step) {
    const ss = s + (r() - 0.5) * step, qq = q + (r() - 0.5) * step, z = hc(ss, qq); if (z < 0.15) continue;
    shoots.push([ss, qq, z + (r() - 0.5) * 0.9]);
  }
  shoots.sort((a, b) => a[2] - b[2]);       // lower shoots first (higher ones overwrite anyway)
  const scale = opt.scale ?? 1;
  for (const [s, q, z] of shoots) {
    const [x, y] = toXY(s, q), e = 0.4, w = hw(s) || 1;
    const gq = (hc(s, q + e) - hc(s, q - e)) / (2 * e), gs = (hc(s + e, q) - hc(s - e, q)) / (2 * e);
    const gx = ex * gs + nx * gq, gy = ey * gs + ny * gq;
    const axis = norm3([-gx * 1.3 + (r() - 0.5) * 0.6, -gy * 1.3 + (r() - 0.5) * 0.6, 1]);
    const Sp = mixAt(s, q), len = Sp.len[0] + r() * Sp.len[1];
    shoot(sc, r, [x - axis[0] * len, y - axis[1] * len, z - len * axis[2]], axis, len, { scale, sp: Sp, deadP: 0.05 + 0.12 * clamp(Math.abs(q) / w), tint: patch(s, q) });
  }
  // sporophytes
  const nS = Math.round((opt.setae ?? 40) * (L / 63));
  for (let k = 0; k < nS; k++) { const s = (r() * 2 - 1) * (half - 7), q = (r() * 2 - 1) * 4.5, z = hc(s, q); if (z < 1) continue; const [x, y] = toXY(s, q), Sp = mixAt(s, q); if (r() > Sp.setae / 25) continue; seta(sc, r, [x, y, z + 0.1], { scale, sp: Sp }); }
  // clover and the odd other plant tucked into the moss
  const F = require('./flora');
  for (let k = 0; k < (opt.clover ?? Math.floor(r() * 4)); k++) { const s = (r() * 2 - 1) * (half - 9), q = (r() * 2 - 1) * 4, z = hc(s, q); if (z < 0.5) continue; const [x, y] = toXY(s, q); F.clover(sc, r, x, y, z - 1.5, { n: 2 + Math.floor(r() * 3), dew: true }); }
  if (r() < 0.3) { const s = (r() * 2 - 1) * (half - 9), q = (r() * 2 - 1) * 3, z = hc(s, q); const [x, y] = toXY(s, q); F[r() < 0.5 ? 'speedwell' : 'sorrel'](sc, r, x, y, z - 1); }
  for (let k = 0; k < (opt.drops ?? 5); k++) { const s = (r() * 2 - 1) * (half - 8), q = (r() * 2 - 1) * 5, z = hc(s, q); if (z < 1) continue; const [x, y] = toXY(s, q); drop(sc, r, [x, y, z + 0.5], 0.28 + r() * 0.3); }
  return { sc, bw, bh };
}

// a round cushion to sit over a wall's corners and ends (same shoots, same light)
// an irregular clump over a wall's corner or end: several overlapping cushions of mixed mosses, lobed and uneven
function mossKnot(seed, opt = {}) {
  const r = rng(seed), ppu = opt.ppu ?? 8, D = 30, sc = new Scene(D, D, ppu, -D / 2, -D / 2); sc.recv = 0;
  const kinds = opt.kinds || ['tortula'], mixAt = mixer(seed, kinds), nH = fbm(seed + 5, 3), nE = fbm(seed + 6, 3);
  const domes = Array.from({ length: 3 + Math.floor(r() * 3) }, (_, k) => { const a = r() * 6.283, d = k === 0 ? r() * 1.5 : 2.5 + r() * 4; return [Math.cos(a) * d, Math.sin(a) * d, 3 + r() * 3.5, 1.8 + r() * 2.2]; });
  const hc = (x, y) => { let h = -1; for (const [cx, cy, R, H] of domes) { const a = Math.atan2(y - cy, x - cx), RR = R * (1 + nE(Math.cos(a) * 1.5 + cx, Math.sin(a) * 1.5 + cy) * 0.45), d = Math.hypot(x - cx, y - cy) / RR; if (d < 1) h = Math.max(h, H * Math.sqrt(1 - d * d) * (0.85 + nH(x * 0.15, y * 0.15) * 0.3) + 0.4); } return Math.min(h, Math.max(-1, 1 - Math.hypot(x, y) / 13.5) * 40); };
  sc.ground((x, y) => (hc(x, y) > 0 ? -2.6 : null), () => hex('#2a1e14'));
  const pts = []; const step = 0.9;
  for (let y = -D / 2; y <= D / 2; y += step) for (let x = -D / 2; x <= D / 2; x += step) { const xx = x + (r() - 0.5) * step, yy = y + (r() - 0.5) * step, z = hc(xx, yy); if (z > 0.15) pts.push([xx, yy, z]); }
  pts.sort((a, b) => a[2] - b[2]);
  for (const [x, y, z] of pts) { const e = 0.4, gx = (hc(x + e, y) - hc(x - e, y)) / (2 * e), gy = (hc(x, y + e) - hc(x, y - e)) / (2 * e); const S = mixAt(x * 2, y * 2), axis = norm3([-gx * 0.8 + (r() - 0.5) * 0.5, -gy * 0.8 + (r() - 0.5) * 0.5, 1]), len = S.len[0] + r() * S.len[1] * 0.6; shoot(sc, r, [x - axis[0] * len, y - axis[1] * len, z - len * axis[2]], axis, len, { scale: 1, sp: S, deadP: 0.08 }); }
  for (let k = 0; k < 5; k++) { const a = r() * 6.283, d = r() * 6, x = Math.cos(a) * d, y = Math.sin(a) * d, z = hc(x, y), S = mixAt(x * 2, y * 2); if (z > 1 && r() < S.setae / 20) seta(sc, r, [x, y, z + 0.1], { scale: 1, sp: S }); }
  if (r() < 0.35) { const a = r() * 6.283, d = 2 + r() * 4, x = Math.cos(a) * d, y = Math.sin(a) * d; require('./flora').clover(sc, r, x, y, hc(x, y) - 1.2, { n: 2 }); }
  if (r() < 0.5) { const a = r() * 6.283, d = r() * 4, x = Math.cos(a) * d, y = Math.sin(a) * d; drop(sc, r, [x, y, hc(x, y) + 0.5], 0.3 + r() * 0.25); }
  return { sc, bw: D, bh: D };
}
module.exports = { mossEdge, mossKnot, shoot, seta, drop, C, SP };
