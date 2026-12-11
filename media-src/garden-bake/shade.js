// Shade lighting for the garden around the path (scenes with sheets): Scene.lightShade, reached through
// sc.light({ shade: true }), and finishShade. The tree's canopy hides the sun, so the light is
//  - the sky, integrated over the hemisphere in azimuth slices: every leaf above the point lets through its own tinted
//    share (green light under leaves, never black), opaque things block it;
//  - a soft key from the bright gap in the canopy (upper left, like the game's sun, a 12° disc), with soft penumbrae;
//  - the same light coming through leaves lit from behind (warm yellow-green glow, the veins dark);
//  - sky reflected at grazing angles (Fresnel), a broad soft highlight, and light bounced between leaves and off soil.
// Cast shadows on the soil come out as coloured, blurred alpha (out.shc), which finishShade lays under the leaves.
'use strict';
const C = require('./core');
const { Scene, clamp, mix, norm3 } = C;

Scene.prototype.lightShade = function (opt = {}) {
  const { W, H, ppu } = this, h = this.h, n = this.n, out = new Float32Array(W * H * 4), LT = this.lt, LID = this.lid, FZ = this.fz, alb = this.alb, NR = this.nrm;
  const keyEl = (opt.keyEl ?? 38) * Math.PI / 180, keyAz = Math.atan2(-0.5, -0.62), keyR = (opt.keyR ?? 12) * Math.PI / 180;
  const K = [Math.cos(keyEl) * Math.cos(keyAz), Math.cos(keyEl) * Math.sin(keyAz), Math.sin(keyEl)];
  const keyI = opt.key ?? 1.7, skyI = opt.sky ?? 0.7, gam = opt.aoPow ?? 1.6, kgam = opt.keyPow ?? 1.3, glow = opt.glow ?? 1.4, ind = opt.ind ?? 0.35;
  const KC = opt.keyC ?? [1.06, 1.0, 0.86], SC = opt.skyC ?? [0.85, 1.0, 1.1], GC = opt.groundC ?? [0.10, 0.075, 0.05];
  const TK = opt.TK ?? [0.5, 0.78, 0.2];
  const NA = opt.nAz ?? 10, NB = 6, R = (opt.aoR ?? 30) * ppu;
  const bins = []; let E0 = 0;
  for (let b = 0; b < NB; b++) { const th = (b + 0.5) / NB * Math.PI / 2, dth = Math.PI / 2 / NB, L = 0.2 + 0.8 * Math.sin(th) * Math.sin(th); bins.push({ th, c: Math.cos(th), s: Math.sin(th), t: Math.tan(th), w: L * Math.cos(th) * dth }); E0 += L * Math.cos(th) * Math.sin(th) * dth; }
  const Lavg = E0 / bins.reduce((t, B) => t + B.s * Math.cos(B.th) * (Math.PI / 2 / NB), 0);
  E0 *= NA;   // horizontal, unoccluded (sum over azimuths of the slice integral)
  const steps = []; for (let d = 1; d < R; d = d * 1.16 + 0.6) steps.push(d);
  const NS = steps.length, tmin = bins[0].t;
  // per-pixel scratch: entries along a slice
  const eT = new Float32Array(16), eR = new Float32Array(16), eG = new Float32Array(16), eB = new Float32Array(16), eA = new Float32Array(48);
  const TCB = new Float32Array(n * 3); let hmax = 0;
  for (let q = 0; q < n; q++) { if (h[q] > hmax) hmax = h[q]; if (LT[q] > 0) { const k = q * 3, l = LT[q]; TCB[k] = Math.min(1, Math.pow(alb[k], 0.55) * TK[0]) * l; TCB[k + 1] = Math.min(1, Math.pow(alb[k + 1], 0.55) * TK[1]) * l; TCB[k + 2] = Math.min(1, Math.pow(alb[k + 2], 0.55) * TK[2]) * l; } }
  const tcol = (q, o) => { const k = q * 3; o[0] = TCB[k]; o[1] = TCB[k + 1]; o[2] = TCB[k + 2]; };
  const tmp = [0, 0, 0];
  const hash = (i, j) => { let x = Math.imul(i * 374761393 + j * 668265263, 1274126177); x ^= x >>> 13; return ((Math.imul(x, 1103515245) >>> 0) % 4096) / 4096; };
  // key visibility (RGB) with a soft disc: tracks, per leaf crossed, the fraction of the disc it covers
  const KV = [1, 1, 1];
  const kl = Math.hypot(K[0], K[1]), kdx = K[0] / kl, kdy = K[1] / kl, ktan = K[2] / kl, kR = Math.tan(keyR), ktan0 = ktan;
  const ktanR = Math.tan((opt.recvKeyEl ?? 58) * Math.PI / 180);   // the soil's key: higher, so cast shadows stay short (they read as long dark wedges otherwise)
  const keyVis = (i, j, z0, jit, ktan = ktan0) => {
    let v = 1, Rr = 1, G = 1, Bl = 1, rid = 0, rb = 0, t0 = 0, t1 = 0, t2 = 0;
    const flush = () => { if (rid) { Rr *= 1 - rb + rb * t0; G *= 1 - rb + rb * t1; Bl *= 1 - rb + rb * t2; rid = 0; rb = 0; } };
    for (let k = 1 + jit; k < 1e9; k = k * 1.07 + 0.7) {
      const x = Math.round(i + kdx * k), y = Math.round(j + kdy * k); if (x < 0 || y < 0 || x >= W || y >= H) break;
      const du = k / ppu, q = y * W + x, hz = h[q]; if (hz < -1e8) { if (z0 + du * (ktan - kR) > hmax) break; continue; }
      const a = (hz - z0) / du - ktan;   // tan above the disc centre, roughly
      if (a > -kR) {
        const o = clamp((a + kR) / (2 * kR)), oo = o * o * (3 - 2 * o);
        if (LT[q] > 0) { if (LID[q] !== rid) { flush(); rid = LID[q]; tcol(q, tmp); t0 = tmp[0]; t1 = tmp[1]; t2 = tmp[2]; } rb = Math.max(rb, oo); }
        else { v = Math.min(v, 1 - oo); if (v <= 0) { KV[0] = KV[1] = KV[2] = 0; return KV; } }
      }
      if (z0 + du * (ktan - kR) > hmax) break;
    }
    flush(); KV[0] = v * Rr; KV[1] = v * G; KV[2] = v * Bl; return KV;
  };
  // sky: for each azimuth slice, the leaves (and the opaque horizon) above the point; front (n) and back (-n) faces
  const SF = [0, 0, 0], SBk = [0, 0, 0], IN = [0, 0, 0];
  const sky = (i, j, z0, nx, ny, nz, jit, wantBack) => {
    SF[0] = SF[1] = SF[2] = 0; SBk[0] = SBk[1] = SBk[2] = 0; IN[0] = IN[1] = IN[2] = 0;
    for (let a = 0; a < NA; a++) {
      const ph = (a + jit) / NA * 2 * Math.PI, cx = Math.cos(ph), cy = Math.sin(ph);
      let ne = 0, opq = 0, rid = -1;
      for (let s = 0; s < NS; s++) {
        const k = steps[s] * (0.75 + 0.5 * ((jit * 7.3 + s * 0.618) % 1));
        const x = Math.round(i + cx * k), y = Math.round(j + cy * k); if (x < 0 || y < 0 || x >= W || y >= H) break;
        const du = k / ppu; if ((hmax - z0) < du * tmin) break;
        const q = y * W + x, hz = h[q]; if (hz < -1e8) continue;
        const t = (hz - z0 - 0.04 - 0.01 * du) / du; if (t <= 0) continue;
        if (LT[q] > 0) {
          if (LID[q] === rid && ne > 0) { if (t > eA[ne - 1]) eA[ne - 1] = t; continue; }
          if (ne < 16) { tcol(q, tmp); eT[ne] = t; eA[ne] = t; eR[ne] = tmp[0]; eG[ne] = tmp[1]; eB[ne] = tmp[2]; eA[16 + ne] = alb[q * 3 + 1]; ne++; rid = LID[q]; }
        } else if (t > opq) opq = t;
      }
      // integrate the elevation bins: transmission = product over leaves whose top is above the bin's elevation
      const a2 = nx * cx + ny * cy;
      for (let b = 0; b < NB; b++) {
        const B = bins[b], dv = a2 * B.c + nz * B.s; if (dv <= 0 && !wantBack) continue;
        let r = 1, g = 1, bb = 1;
        if (B.t < opq) { r = g = bb = 0; }
        else for (let e = 0; e < ne; e++) if (eA[e] > B.t) { r *= eR[e]; g *= eG[e]; bb *= eB[e]; }
        const blocked = 1 - (r + g + bb) / 3;
        if (dv > 0) { const w = B.w * dv; SF[0] += w * r; SF[1] += w * g; SF[2] += w * bb; IN[0] += w * blocked; }
        else { const w = -B.w * dv; SBk[0] += w * r; SBk[1] += w * g; SBk[2] += w * bb; }
      }
    }
    SF[0] /= E0; SF[1] /= E0; SF[2] /= E0; SBk[0] /= E0; SBk[1] /= E0; SBk[2] /= E0; IN[0] /= E0;
    // the height buffer sees only the top layer, so light reaching a lower one has crossed more leaves than it can
    // count: deepen what it does see (a power on the open fraction)
    if (gam !== 1) { const ref = (0.5 + 0.5 * nz) || 1; for (let c = 0; c < 3; c++) { SF[c] = ref * Math.pow(Math.max(0, SF[c] / ref), gam); SBk[c] = SBk[c] * Math.pow(clamp(SF[c] / ref), gam - 1); } }
  };
  const shc = new Float32Array(W * H * 3); let anyShadow = false;
  const recv = this.recv, E0k = keyI * K[2];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i, z = h[p], o = p * 4, jit = hash(i, j);
    if (z < -1e8 || this.occ[p]) {
      if (this.occ[p] || recv === null) continue;
      sky(i, j, recv, 0, 0, 1, jit, false); const kv = keyVis(i, j, recv, jit * 1.3, ktanR);
      const tot = skyI + E0k, s = [0, 1, 2].map((c) => (skyI * SF[c] + E0k * kv[c]) / tot);
      const mn = Math.min(s[0], s[1], s[2]), al = clamp(1 - mn) * (opt.shadowK ?? 0.8);
      if (al > 0.002) { out[o + 3] = al * this.am[p]; const ref = opt.shadowRef ?? [0.035, 0.026, 0.018]; for (let c = 0; c < 3; c++) shc[p * 3 + c] = ref[c] * (s[c] - mn) / Math.max(al, 1e-3); anyShadow = true; }
      continue;
    }
    const k3 = p * 3, nx = NR[k3], ny = NR[k3 + 1], nz = NR[k3 + 2], c = [alb[k3], alb[k3 + 1], alb[k3 + 2]];
    const thin = LT[p] > 0;
    sky(i, j, z, nx, ny, nz, jit, thin);
    const kv = keyVis(i, j, z + 0.03, jit * 1.7); if (kgam !== 1) { kv[0] = Math.pow(kv[0], kgam); kv[1] = Math.pow(kv[1], kgam); kv[2] = Math.pow(kv[2], kgam); }
    const nk = nx * K[0] + ny * K[1] + nz * K[2];
    const ground = 0.5 - 0.5 * nz;   // the part of the sphere below the horizon this face sees
    // specular: key (broad, soft disc) and the sky reflected at grazing angles
    const hv = norm3([K[0], K[1], K[2] + 1]), nh = Math.max(0, nx * hv[0] + ny * hv[1] + nz * hv[2]), shp = this.sh[p];
    const spv = this.sp[p], F0 = 0.03 + 0.09 * Math.min(0.5, spv), fres = F0 + (1 - F0) * Math.pow(1 - Math.max(0, nz), 5), Rz = 2 * nz * nz - 1;
    const Lr = Rz > 0 ? (0.2 + 0.8 * Rz * Rz) / Lavg : 0.08, vr = clamp((SF[0] * 0.3 + SF[1] * 0.59 + SF[2] * 0.11) / (0.5 + 0.5 * nz) * 1.1);
    const sps = (opt.skySpec ?? 0.8) * fres * Lr * vr * (0.55 + 0.45 * Math.min(1, spv * 6));
    const she = Math.min(shp, 2 / (kR * kR)), spk = (opt.keySpec ?? 0.6) * F0 * (she + 2) / (2 * Math.PI) * Math.pow(nh, she) * (nk > 0 ? 1 : 0);
    for (let ch = 0; ch < 3; ch++) {
      let L = c[ch] * (skyI * SC[ch] * SF[ch] + keyI * KC[ch] * Math.max(0, nk) * kv[ch] + GC[ch] * ground + ind * skyI * SC[ch] * IN[0] * c[ch] * 2.0);
      if (thin) {
        const T = Math.min(1, Math.pow(c[ch], 0.55) * TK[ch]) * LT[p] * glow;
        L += T * (keyI * KC[ch] * Math.max(0, -nk) * kv[ch] + skyI * SC[ch] * SBk[ch]);
        const sheen = FZ[p] * (0.12 + 1.5 * Math.pow(1 - nz, 1.5)) * (0.3 + 0.7 * Math.max(0, nk + 0.35)) * 0.12;
        L += sheen * (skyI * SC[ch] * 0.5 + keyI * KC[ch] * kv[ch] * 0.5);
      }
      L += spk * keyI * KC[ch] * kv[ch] + sps * skyI * SC[ch] + this.em[k3 + ch];
      out[o + ch] = L;
    }
    out[o + 3] = this.am[p];
  }
  // soften the cast shadows (the marches leave streaks): a normalised blur over the soil pixels only
  if (anyShadow) {
    const rad = Math.max(1, Math.round((opt.shadowBlur ?? 1.2) * ppu)), soil = (p) => h[p] < -1e8 && !this.occ[p];
    const A = new Float32Array(n), Wt = new Float32Array(n), C3 = new Float32Array(n * 3);
    for (let p = 0; p < n; p++) if (soil(p)) { const a = out[p * 4 + 3]; A[p] = a; Wt[p] = 1; C3[p * 3] = shc[p * 3] * a; C3[p * 3 + 1] = shc[p * 3 + 1] * a; C3[p * 3 + 2] = shc[p * 3 + 2] * a; }
    const box = (F, st, len, cnt, stride) => { const tmpb = new Float32Array(len); for (let line = 0; line < cnt; line++) { const base = line * stride[0]; let acc = 0; const at = (t) => base + t * stride[1];
      for (let t = -rad; t < len + rad; t++) { const ti = t + rad; if (ti < len) acc += F[at(ti)]; const to = t - rad - 1; if (to >= 0) acc -= F[at(to)]; if (t >= 0 && t < len) tmpb[t] = acc; } for (let t = 0; t < len; t++) F[at(t)] = tmpb[t]; } };
    const blur = (F) => { for (let it = 0; it < 2; it++) { box(F, 0, W, H, [W, 1]); box(F, 0, H, W, [1, W]); } };
    const C0 = new Float32Array(n), C1 = new Float32Array(n), C2 = new Float32Array(n); for (let p = 0; p < n; p++) { C0[p] = C3[p * 3]; C1[p] = C3[p * 3 + 1]; C2[p] = C3[p * 3 + 2]; }
    blur(A); blur(Wt); blur(C0); blur(C1); blur(C2);
    for (let p = 0; p < n; p++) if (soil(p) && Wt[p] > 1e-6) { const a = A[p] / Wt[p], ia = A[p] > 1e-6 ? 1 / A[p] : 0; shc[p * 3] = C0[p] * ia; shc[p * 3 + 1] = C1[p] * ia; shc[p * 3 + 2] = C2[p] * ia; out[p * 4 + 3] = a; }
    out.shc = shc;
  }
  return out;
};

// finish() with coloured shadows (out.shc): shadow-only pixels take the colour the soil turns under the leaves
function finishShade(lit, W, H, f, opt = {}) {
  const shc = lit.shc;
  const covered = (p) => lit[p] !== 0 || lit[p + 1] !== 0 || lit[p + 2] !== 0;
  const w = Math.floor(W / f), hh = Math.floor(H / f), o8 = new Uint8Array(w * hh * 4), ex = opt.exposure ?? 1.0;
  const tm = (x) => { x *= ex; const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e)); };
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0, sa = 0, sr = 0, sg = 0, sb = 0;
    for (let v = 0; v < f; v++) for (let u = 0; u < f; u++) {
      const q = (y * f + v) * W + (x * f + u), p = q * 4, al = lit[p + 3];
      if (al > 0 && covered(p)) { r += tm(lit[p]) * al; g += tm(lit[p + 1]) * al; b += tm(lit[p + 2]) * al; a += al; }
      else if (al > 0) { sa += al; if (shc) { sr += shc[q * 3] * al; sg += shc[q * 3 + 1] * al; sb += shc[q * 3 + 2] * al; } }
    }
    const N = f * f, o = (y * w + x) * 4, cov = a / N, sh = sa / N, al = cov + sh * (1 - cov);
    if (al <= 0) continue;
    // premultiplied: the leaves' colour over the shadow's
    const lr = a > 0 ? r / a : 0, lg = a > 0 ? g / a : 0, lb = a > 0 ? b / a : 0, s0 = sa > 0 ? sr / sa : 0, s1 = sa > 0 ? sg / sa : 0, s2 = sa > 0 ? sb / sa : 0;
    const k1 = cov / al, k2 = sh * (1 - cov) / al;
    o8[o] = Math.round(clamp(lin(lr) * k1 + lin(s0) * k2) * 255); o8[o + 1] = Math.round(clamp(lin(lg) * k1 + lin(s1) * k2) * 255); o8[o + 2] = Math.round(clamp(lin(lb) * k1 + lin(s2) * k2) * 255); o8[o + 3] = Math.round(clamp(al) * 255);
  }
  return { w, h: hh, rgba: o8 };
}
const lin = (v) => C.lin2srgb(v);
module.exports = { finishShade };
