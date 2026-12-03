/* Uji Modul AI Bentuk Bangunan (v1.2):
 * a) atap persegi           -> poligon keluar KOTAK rapi (≤5 sudut, bukan segitiga/bergerigi)
 * b) atap bentuk L          -> poligon ≥6 sudut yang mengikuti L (IoU tinggi)
 * c) kotak terpotong sudut  -> sudut terpotong DIPULIHKAN (keluar kotak penuh)
 * Jalankan: node test_shape_ai.js (exit 0 = lulus)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'app_parts', '04_detect.js'), 'utf8');
const { detectBuildingsInCanvas, pointInPolyPx } = new Function(src + '\nreturn { detectBuildingsInCanvas, pointInPolyPx };')();

let seed = 777;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const noisy = (b, a) => Math.max(0, Math.min(255, Math.round(b + (rnd() * 2 - 1) * a)));

const W = 340, H = 260, mpp = 0.5;
const data = new Uint8ClampedArray(W * H * 4);
const truth = new Map();   // label -> Set("x,y")
const setPx = (x, y, r, g, b) => { const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) setPx(x, y, noisy(150, 12), noisy(132, 12), noisy(108, 12));

const truthAdd = (label, x, y) => { if (!truth.has(label)) truth.set(label, new Set()); truth.get(label).add(x + ',' + y); };

/* a) atap persegi bersih */
{
  const x0 = 40, y0 = 30, w0 = 24, h0 = 18;
  for (let y = y0; y < y0 + h0; y++) for (let x = x0; x < x0 + w0; x++) {
    const isEdge = x === x0 || y === y0 || x === x0 + w0 - 1 || y === y0 + h0 - 1;
    const c = isEdge ? [60, 60, 64] : [noisy(202, 3), noisy(204, 3), noisy(208, 3)];
    setPx(x, y, c[0], c[1], c[2]);
    truthAdd('kotak', x, y);
  }
}
/* b) atap bentuk L (dua persegi menempel) */
{
  const union = new Set();
  const parts = [[120, 40, 24, 12], [120, 52, 12, 12]];
  for (const [x0, y0, w0, h0] of parts)
    for (let y = y0; y < y0 + h0; y++) for (let x = x0; x < x0 + w0; x++) union.add(x + ',' + y);
  for (const key of union) {
    const [x, y] = key.split(',').map(Number);
    const edge = !union.has((x+1)+','+y) || !union.has((x-1)+','+y) || !union.has(x+','+(y+1)) || !union.has(x+','+(y-1));
    const c = edge ? [60, 60, 64] : [noisy(202, 3), noisy(204, 3), noisy(208, 3)];
    setPx(x, y, c[0], c[1], c[2]);
    truthAdd('bentukL', x, y);
  }
}
/* c) kotak terpotong sudut (mask segitiga-ish) — sudut harus dipulihkan */
{
  const x0 = 200, y0 = 120, w0 = 24, h0 = 18, cut = 12;
  for (let y = y0; y < y0 + h0; y++) for (let x = x0; x < x0 + w0; x++) {
    if ((x - x0) + (y - y0) < cut - 1) continue;            // sudut terpotong vegetasi/noise
    const dx = x - x0, dy = y - y0;
    const isEdge = x === x0 || y === y0 || x === x0 + w0 - 1 || y === y0 + h0 - 1 || (dx + dy) === cut - 1;
    const c = isEdge ? [60, 60, 64] : [noisy(202, 3), noisy(204, 3), noisy(208, 3)];
    setPx(x, y, c[0], c[1], c[2]);
    truthAdd('kotakPenuh', x, y);                            // truth = kotak TANPA potongan
  }
}

const opts = { sens: 5, win: 25, k: 18, minM2: 15, maxM2: 2000, maxDimM: 80 };
const res = detectBuildingsInCanvas({ width: W, height: H, data }, mpp, opts, null, undefined);

function iouVsTruth(poly, label) {
  const tset = truth.get(label);
  let inter = 0, tn = 0, pn = 0;
  for (const key of tset) {
    const [x, y] = key.split(',').map(Number);
    if (pointInPolyPx(x + 0.5, y + 0.5, poly)) inter++;
    tn++;
  }
  // piksel poligon di luar truth (bbox kecil)
  let xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  for (let y = Math.max(0, Math.floor(Math.min(...ys)) - 2); y <= Math.min(H - 1, Math.ceil(Math.max(...ys)) + 2); y++)
    for (let x = Math.max(0, Math.floor(Math.min(...xs)) - 2); x <= Math.min(W - 1, Math.ceil(Math.max(...xs)) + 2); x++) {
      if (tset.has(x + ',' + y)) continue;
      if (pointInPolyPx(x + 0.5, y + 0.5, poly)) pn++;
    }
  return inter / (tn + pn);  // union = truth + (inter + pn) - inter
}
let ok = true;
function near(cx, cy) { return res.find(r => Math.hypot(r.cx - cx, r.cy - cy) < 10); }
function report(name, cond, detail) { console.log(name + ' -> ' + (cond ? 'LULUS ✔' : 'GAGAL ✖') + (cond ? '' : '  ' + detail)); if (!cond) ok = false; }

const a = near(51, 38);
if (a) {
  console.log('a) kotak   : bentuk=' + a.shape + ' IoU_mask=' + a.shapeIoU + ' sudut=' + a.polyPx.length + ' IoU_truth=' + iouVsTruth(a.polyPx, 'kotak').toFixed(3));
  report('a) persegi → kotak rapi', a.shape === 'persegi' && a.polyPx.length <= 5 && iouVsTruth(a.polyPx, 'kotak') >= 0.8, JSON.stringify(a.polyPx));
} else report('a) persegi terdeteksi', false, 'tidak ada deteksi di (51,38)');

const b = near(126, 51);
if (b) {
  console.log('b) bentuk L: bentuk=' + b.shape + ' IoU_mask=' + b.shapeIoU + ' sudut=' + b.polyPx.length + ' IoU_truth=' + iouVsTruth(b.polyPx, 'bentukL').toFixed(3));
  report('b) bentuk L → mengikuti L', b.polyPx.length >= 6 && iouVsTruth(b.polyPx, 'bentukL') >= 0.72, 'sudut=' + b.polyPx.length);
} else report('b) bentuk L terdeteksi', false, 'tidak ada deteksi di (126,51)');

const c = near(211, 128);
if (c) {
  const xs2 = c.polyPx.map(p => p[0]), ys2 = c.polyPx.map(p => p[1]);
  const mnX = Math.min(...xs2), mxX = Math.max(...xs2), mnY = Math.min(...ys2), mxY = Math.max(...ys2);
  console.log('c) kotak terpotong: bentuk=' + c.shape + ' sudut=' + c.polyPx.length + ' bbox=[' + mnX.toFixed(1) + ',' + mnY.toFixed(1) + ' .. ' + mxX.toFixed(1) + ',' + mxY.toFixed(1) + '] (truth 200,120..223,137)');
  report('c) sudut terpotong dipulihkan jadi kotak penuh',
    c.shape === 'persegi' && c.polyPx.length <= 5 &&
    Math.abs(mnX-200)<=1.5 && Math.abs(mxX-223)<=1.5 && Math.abs(mnY-120)<=1.5 && Math.abs(mxY-137)<=1.5,
    JSON.stringify(c.polyPx));
} else report('c) kotak terpotong terdeteksi', false, 'tidak ada deteksi di (211,128)');

console.log(ok ? '\nUJI AI BENTUK LULUS ✔' : '\nADA UJI GAGAL ✖');
process.exit(ok ? 0 : 1);
