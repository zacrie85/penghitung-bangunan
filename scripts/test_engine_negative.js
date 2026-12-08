/* Uji negatif + sadar-zoom untuk mesin deteksi v2:
 * A) LAHAN KOSONG MURNI (tanah bertekstur, rumput, pohon, jalan, bercak sabit)
 *    -> HARUS 0 deteksi (keluhan utama pengguna)
 * B) Atap pada 3 skala zoom berbeda (mpp 0.25 / 0.5 / 1.0) -> tetap terdeteksi, 0 FP
 * Jalankan: node test_engine_negative.js (exit 0 = lulus)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'app_parts', '04_detect.js'), 'utf8');
const { detectBuildingsInCanvas } = new Function(src + '\nreturn { detectBuildingsInCanvas };')();

let seed = 999;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const noisy = (b, a) => Math.max(0, Math.min(255, Math.round(b + (rnd() * 2 - 1) * a)));

function buildScene(W, H, withRoofs) {
  const data = new Uint8ClampedArray(W * H * 4);
  const setPx = (x, y, r, g, b) => { const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) setPx(x, y, noisy(150, 12), noisy(132, 12), noisy(108, 12));
  for (let y = 30; y <= H - 30; y++) for (let x = Math.round(W * 0.72); x < W; x++) setPx(x, y, noisy(96, 10), noisy(140, 10), noisy(70, 10));
  const gx = Math.round(W * 0.72);
  // rumpun pohon
  [[0.15, 0.25, 26, 18], [0.4, 0.75, 30, 20], [0.85, 0.42, 24, 26], [0.55, 0.2, 20, 16]].forEach(([fx, fy, rx, ry]) => {
    const cx = Math.round(W * fx), cy = Math.round(H * fy);
    for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1 && x >= 0 && y >= 0 && x < W && y < H) setPx(x, y, noisy(54, 8), noisy(92, 8), noisy(46, 8));
    }
  });
  // jalan
  const ry0 = Math.round(H * 0.58);
  for (let y = ry0; y < ry0 + Math.max(3, Math.round(8)); y++) for (let x = 0; x < W; x++) setPx(x, y, noisy(100, 4), noisy(100, 4), noisy(104, 4));
  // bercak tanah sabit di rumput + bercak tanah memanjang (ladang)
  {
    const cx = Math.round(W * 0.86), cy = Math.round(H * 0.7), R = 16, r2 = 11;
    for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
      const d1 = Math.hypot(x - cx, y - cy), d2 = Math.hypot(x - (cx + 8), y - cy);
      if (d1 <= R && d2 >= r2 && x >= gx) setPx(x, y, noisy(150, 10), noisy(132, 10), noisy(108, 10));
    }
    const fy0 = Math.round(H * 0.2);
    for (let y = fy0; y < fy0 + 14; y++) for (let x = Math.round(W * 0.1); x < Math.round(W * 0.45); x++)
      if ((x + y) % 3 !== 0) setPx(x, y, noisy(146, 14), noisy(128, 14), noisy(104, 14));
  }
  const roofs = [];
  if (withRoofs) {
    const roof = (x, y, w, h, kind) => {
      const fill = kind === 'bright' ? [noisy(202, 3), noisy(204, 3), noisy(208, 3)] : [noisy(58, 3), noisy(60, 3), noisy(66, 3)];
      const edge = kind === 'bright' ? [60, 60, 64] : [160, 158, 150];
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
        const isEdge = xx === x || yy === y || xx === x + w - 1 || yy === y + h - 1;
        const c = isEdge ? edge : fill;
        setPx(xx, yy, c[0], c[1], c[2]);
      }
      roofs.push({ cx: x + w / 2, cy: y + h / 2 });
    };
    // sebaran atap di area tanah (hindari jalan ±3px dan pohon)
    roof(Math.round(W*0.08), Math.round(H*0.08), Math.max(12, Math.round(20*mppFactor)), Math.max(10, Math.round(16*mppFactor)), 'bright');
    roof(Math.round(W*0.25), Math.round(H*0.32), Math.max(12, Math.round(18*mppFactor)), Math.max(10, Math.round(14*mppFactor)), 'bright');
    roof(Math.round(W*0.45), Math.round(H*0.1), Math.max(13, Math.round(22*mppFactor)), Math.max(11, Math.round(15*mppFactor)), 'bright');
    roof(Math.round(W*0.5), Math.round(H*0.75), Math.max(12, Math.round(18*mppFactor)), Math.max(10, Math.round(16*mppFactor)), 'bright');
    roof(Math.round(W*0.2), Math.round(H*0.42), Math.max(11, Math.round(16*mppFactor)), Math.max(10, Math.round(14*mppFactor)), 'dark');
    roof(Math.round(W*0.62), Math.round(H*0.35), Math.max(12, Math.round(18*mppFactor)), Math.max(10, Math.round(14*mppFactor)), 'dark');
    roof(Math.round(W*0.33), Math.round(H*0.85), Math.max(12, Math.round(20*mppFactor)), Math.max(10, Math.round(15*mppFactor)), 'dark');
  }
  return { width: W, height: H, data, roofs };
}
let mppFactor = 1;
const opts = { sens: 5, win: 25, k: 18, minM2: 15, maxM2: 2000, maxDimM: 80 };

function countFP(res, roofs, tol) {
  return res.filter(r => !roofs.some(t => Math.hypot(r.cx - t.cx, r.cy - t.cy) < tol)).length;
}
let ok = true;

/* A) lahan kosong murni -> 0 deteksi */
{
  const sc = buildScene(340, 260, false);
  const r1 = detectBuildingsInCanvas(sc, 0.5, opts, null, undefined);
  console.log('A) LAHAN KOSONG klasik   : ' + r1.length + ' deteksi (harus 0)' + (r1.length === 0 ? ' ✔' : ' ✖ GAGAL'));
  if (r1.length) ok = false;
  const patchAt = (px, py) => { const out = []; for (let y = py - 3; y <= py + 3; y++) for (let x = px - 3; x <= px + 3; x++) out.push([sc.data[(y * 340 + x) * 4], sc.data[(y * 340 + x) * 4 + 1], sc.data[(y * 340 + x) * 4 + 2]]); return { px: out }; };
  const smp = { light: [], dark: [], non: [patchAt(30, 240), patchAt(300, 60), patchAt(170, 152), patchAt(50, 60)] };
  const r2 = detectBuildingsInCanvas(sc, 0.5, opts, null, smp);
  console.log('A) LAHAN KOSONG + sampel : ' + r2.length + ' deteksi (harus 0)' + (r2.length === 0 ? ' ✔' : ' ✖ GAGAL'));
  if (r2.length) ok = false;
}

/* B) sadar-zoom: 3 skala */
for (const [mpp, W, H, minOk] of [[0.25, 680, 520, 6], [0.5, 340, 260, 6], [1.0, 170, 130, 6]]) {
  mppFactor = 0.5 / mpp;
  const sc = buildScene(W, H, true);
  const res = detectBuildingsInCanvas(sc, mpp, opts, null, undefined);
  const fp = countFP(res, sc.roofs, 9 * mppFactor + 3);
  const found = sc.roofs.filter(t => res.some(r => Math.hypot(r.cx - t.cx, r.cy - t.cy) < 9 * mppFactor + 3)).length;
  const line = 'B) mpp=' + mpp.toFixed(2) + ' m/px : ditemukan ' + found + '/' + sc.roofs.length + ', FP=' + fp;
  const pass = found >= minOk && fp === 0;
  console.log(line + (pass ? ' ✔' : ' ✖ GAGAL'));
  if (!pass) { ok = false; res.forEach(r => console.log('   det: ' + r.cx.toFixed(1) + ',' + r.cy.toFixed(1) + ' fill=' + r.rectFill.toFixed(2) + ' n=' + r.n)); }
}

console.log(ok ? '\nSEMUA UJI NEGATIF/ZOOM LULUS ✔' : '\nADA UJI GAGAL ✖');
process.exit(ok ? 0 : 1);
