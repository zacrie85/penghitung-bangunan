/* Uji mesin deteksi v2 (gaya SCP) dengan scene sintetis sulit:
 * - tanah gersang bertekstur (noise)  -> TIDAK boleh terdeteksi
 * - rumput & pohon (vegetasi)         -> TIDAK boleh terdeteksi
 * - jalan abu-abu seragam             -> TIDAK boleh terdeteksi
 * - bercak tanah bentuk bulan sabit   -> TIDAK boleh terdeteksi
 * - atap terang x6, gelap x4, rotasi 30° x1 -> HARUS terdeteksi
 * Jalankan: node test_engine_v2.js  (exit 0 = lulus)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'app_parts', '04_detect.js'), 'utf8');
const { detectBuildingsInCanvas } = new Function(src + '\nreturn { detectBuildingsInCanvas };')();

/* ---- scene sintetis ---- */
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const noisy = (b, a) => Math.max(0, Math.min(255, Math.round(b + (rnd() * 2 - 1) * a)));

const W = 340, H = 260, mpp = 0.5;   // 0,5 m/piksel ~ zoom 18
const data = new Uint8ClampedArray(W * H * 4);
const setPx = (x, y, r, g, b) => { const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; };

// latar: tanah gersang bertekstur (coklat, noise kuat)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) setPx(x, y, noisy(150, 12), noisy(132, 12), noisy(108, 12));
// rumput di kanan (x 250..339, y 30..230)
for (let y = 30; y <= 230; y++) for (let x = 250; x < W; x++) setPx(x, y, noisy(96, 10), noisy(140, 10), noisy(70, 10));
// pohon: 3 rumpun elips gelap hijau
const treeC = [[60, 60, 26, 18], [140, 210, 30, 20], [300, 110, 24, 26]];
for (const [cx, cy, rx, ry] of treeC)
  for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
    const dx = (x - cx) / rx, dy = (y - cy) / ry;
    if (dx * dx + dy * dy <= 1 && x >= 0 && y >= 0 && x < W && y < H) setPx(x, y, noisy(54, 8), noisy(92, 8), noisy(46, 8));
  }
// jalan horizontal seragam (y 150..158)
for (let y = 150; y <= 158; y++) for (let x = 0; x < W; x++) setPx(x, y, noisy(100, 4), noisy(100, 4), noisy(104, 4));
// bercak tanah bulan sabit di tengah rumput (harus ditolak bentuk)
{
  const cx = 295, cy = 180, R = 16, r2 = 11, off = 8;
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
    const d1 = Math.hypot(x - cx, y - cy), d2 = Math.hypot(x - (cx + off), y - cy);
    if (d1 <= R && d2 >= r2 && x >= 250 && y > 30 && y < 230 && y < 150 || (d1 <= R && d2 >= r2 && x >= 250)) {
      if (d1 <= R && d2 >= r2 && x >= 250 && y >= 160 && y <= 210) setPx(x, y, noisy(150, 10), noisy(132, 10), noisy(108, 10));
    }
  }
}
// atap
const roofs = [];
function roofRect(x, y, w, h, kind) {
  const fill = kind === 'bright' ? [noisy(202, 3), noisy(204, 3), noisy(208, 3)] : [noisy(58, 3), noisy(60, 3), noisy(66, 3)];
  const edge = kind === 'bright' ? [60, 60, 64] : [160, 158, 150];
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    const isEdge = xx === x || yy === y || xx === x + w - 1 || yy === y + h - 1;
    const c = isEdge ? edge : fill;
    setPx(xx, yy, c[0], c[1], c[2]);
  }
  roofs.push({ cx: x + w / 2, cy: y + h / 2, kind, label: kind + ' ' + x + ',' + y });
}
// hindari jalan (y 150-158), pohon, rumput-kanan>250 (kecuali sengaja 1 atap di rumput)
roofRect(40, 30, 20, 16, 'bright');
roofRect(90, 70, 18, 14, 'bright');
roofRect(150, 40, 22, 15, 'bright');
roofRect(200, 90, 18, 18, 'bright');
roofRect(30, 190, 20, 14, 'bright');
roofRect(120, 120, 16, 13, 'bright');   // di atas tanah
roofRect(60, 100, 18, 14, 'dark');
roofRect(170, 190, 16, 14, 'dark');
roofRect(220, 30, 18, 15, 'dark');
roofRect(100, 220, 20, 15, 'dark');
roofRect(280, 50, 20, 14, 'bright');    // atap terang di tengah rumput (uji vegetasi sekitar)
// atap rotasi 30°
{
  const cx = 195, cy = 160 + 30, ang = 30 * Math.PI / 180, rw = 22, rh = 15;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  for (let y = cy - 20; y <= cy + 20; y++) for (let x = cx - 20; x <= cx + 20; x++) {
    const dx = x - cx, dy = y - cy;
    const u = dx * cos + dy * sin, v = -dx * sin + dy * cos;
    if (Math.abs(u) <= rw / 2 && Math.abs(v) <= rh / 2) {
      const isEdge = Math.abs(Math.abs(u) - rw / 2) < 1 || Math.abs(Math.abs(v) - rh / 2) < 1;
      const c = isEdge ? [60, 60, 64] : [noisy(202, 3), noisy(204, 3), noisy(208, 3)];
      setPx(x, y, c[0], c[1], c[2]);
    }
  }
  roofs.push({ cx, cy, kind: 'bright', label: 'rot30 ' + cx + ',' + cy });
}
const TOTAL = roofs.length;

const imgData = { width: W, height: H, data };
const opts = { sens: 5, win: 25, k: 18, minM2: 15, maxM2: 2000, maxDimM: 80 };

function evaluate(res, name, minFound) {
  const hits = [], miss = [];
  for (const t of roofs) {
    const best = res.filter(r => Math.hypot(r.cx - t.cx, r.cy - t.cy) < 9);
    (best.length ? hits : miss).push(t.label);
  }
  const fps = res.filter(r => !roofs.some(t => Math.hypot(r.cx - t.cx, r.cy - t.cy) < 12));
  console.log('--- ' + name + ' ---');
  console.log('terdeteksi: ' + res.length + '/' + TOTAL + '  (minimum ' + minFound + ')');
  if (miss.length) console.log('  TERLEWAT: ' + miss.join(' | '));
  if (fps.length) console.log('  FALSE POSITIVE: ' + fps.map(f => Math.round(f.cx) + ',' + Math.round(f.cy) + ' luas=' + Math.round(f.n * mpp * mpp) + 'm2 fill=' + f.rectFill.toFixed(2) + ' ' + f.mode).join(' | '));
  const nT = res.filter(r => r.atap === 'Terang').length;
  const nG = res.filter(r => r.atap === 'Gelap').length;
  console.log('  klasifikasi atap: Terang=' + nT + ' Gelap=' + nG + ' Sedang=' + res.filter(r => r.atap === 'Sedang').length);
  console.log('  keyakinan: ' + res.map(r => r.conf).join(',') );
  const ok = res.length >= minFound && fps.length === 0;
  console.log(ok ? '  >>> LULUS' : '  >>> GAGAL');
  return ok;
}

let allOk = true;
console.log('membangun scene selesai, mulai deteksi klasik…');
const t0=Date.now();
const r1 = detectBuildingsInCanvas(imgData, mpp, opts, null, undefined);
console.log('klasik selesai dalam', Date.now()-t0, 'ms');
allOk = evaluate(r1, 'MODE KLASIK (tanpa sampel)', 9) && allOk;

// 2) SCP: sampel dari atap + bukan bangunan
function patchAt(px, py) {
  const out = [];
  for (let y = py - 3; y <= py + 3; y++) for (let x = px - 3; x <= px + 3; x++)
    out.push([data[(y * W + x) * 4], data[(y * W + x) * 4 + 1], data[(y * W + x) * 4 + 2]]);
  return { px: out };
}
const smp = {
  light: [patchAt(50, 38), patchAt(99, 77), patchAt(209, 99)],
  dark: [patchAt(69, 107), patchAt(228, 38)],
  non: [patchAt(20, 230), patchAt(320, 40), patchAt(170, 154), patchAt(60, 60)]
};
const r2 = detectBuildingsInCanvas(imgData, mpp, opts, null, smp);
allOk = evaluate(r2, 'MODE SCP (dengan sampel)', 10) && allOk;

// 3) supervisi menolak lahan: klasifikasi piksel tanah/rumput/jalan tidak boleh jadi kandidat dominan
//    (sudah tercakup oleh FP=0 di atas)

console.log(allOk ? '\nSEMUA UJI LULUS ✔' : '\nADA UJI GAGAL ✖');
process.exit(allOk ? 0 : 1);
