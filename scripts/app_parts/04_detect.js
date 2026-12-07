/* ================= Deteksi v2 — mesin "gaya SCP" =================
 * Mengadopsi pendekatan plugin QGIS Semi-Automatic Classification (SCP):
 *  1) klasifikasi terbimbing dari sampel klik pengguna (atap terang,
 *     atap gelap, bukan bangunan) — jarak kelas-minimum dinormalisasi
 *     (mean+std per fitur r,g,b,saturasi,kecerahan);
 *  2) verifikasi bentuk tiap komponen: persegi-panjang via PCA,
 *     solidity (convex hull), aspek rasio, ketajaman tepi (Sobel),
 *     indeks vegetasi ExG (buang pohon/rumput), homogenitas interior;
 *  3) pemecahan blob gabungan lewat erosi bertingkat;
 *  4) parameter skala mengikuti mpp (meter per piksel) -> sadar-zoom.
 * Tanpa DOM — bisa diuji langsung di Node. */

function boxMeanOf(I, W1, x, y, half, w, h){
  let x0=x-half, y0=y-half, x1=x+half, y1=y+half;
  if (x0<0)x0=0; if (y0<0)y0=0; if (x1>w-1)x1=w-1; if (y1>h-1)y1=h-1;
  const s = I[(y1+1)*W1+(x1+1)] - I[y0*W1+(x1+1)] - I[(y1+1)*W1+x0] + I[y0*W1+x0];
  return s / ((x1-x0+1)*(y1-y0+1));
}
function morphOpen(mask, w, h, iter){
  let m=mask, tmp=new Uint8Array(w*h);
  for (let it=0; it<iter; it++){
    // erosi
    for (let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x;
      tmp[i] = (m[i] && x>0&&m[i-1] && x<w-1&&m[i+1] && y>0&&m[i-w] && y<h-1&&m[i+w] &&
                m[i-w-1]&&m[i-w+1]&&m[i+w-1]&&m[i+w+1]) ? 1 : 0;
    }
    // dilasi
    for (let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x;
      m[i] = (tmp[i] || (x>0&&tmp[i-1]) || (x<w-1&&tmp[i+1]) || (y>0&&tmp[i-w]) || (y<h-1&&tmp[i+w]) ||
              tmp[i-w-1]||tmp[i-w+1]||tmp[i+w-1]||tmp[i+w+1]) ? 1 : 0;
    }
  }
  return m;
}
function erodeMask(mask, w, h, iter){
  let m=mask, tmp=new Uint8Array(w*h);
  for (let it=0; it<iter; it++){
    for (let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x;
      tmp[i] = (m[i] && x>0&&m[i-1] && x<w-1&&m[i+1] && y>0&&m[i-w] && y<h-1&&m[i+w] &&
                m[i-w-1]&&m[i-w+1]&&m[i+w-1]&&m[i+w+1]) ? 1 : 0;
    }
    const t=m; m=tmp; tmp=t;
  }
  return m;
}
function labelComponents(mask, w, h){
  const lab=new Int32Array(w*h);
  const comps=[];
  const stack=new Int32Array(w*h);
  for (let i0=0;i0<w*h;i0++){
    if (!mask[i0] || lab[i0]) continue;
    const id=comps.length+1;
    let sp=0; stack[sp++]=i0; lab[i0]=id;
    let n=0, minx=w, maxx=0, miny=h, maxy=0, sx=0, sy=0;
    while (sp>0){
      const i=stack[--sp];
      const x=i%w, y=(i/w)|0;
      n++; sx+=x; sy+=y;
      if (x<minx)minx=x; if (x>maxx)maxx=x; if (y<miny)miny=y; if (y>maxy)maxy=y;
      for (let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if (!dx&&!dy) continue;
        const nx=x+dx, ny=y+dy;
        if (nx<0||ny<0||nx>=w||ny>=h) continue;
        const q=ny*w+nx;
        if (mask[q] && !lab[q]){ lab[q]=id; stack[sp++]=q; }
      }
    }
    comps.push({ id, n, minx, maxx, miny, maxy, cx:sx/n, cy:sy/n });
  }
  return { lab, comps };
}
function traceContour(isComp, w, h, sx, sy){
  const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  const pts=[[sx,sy]];
  let cx=sx, cy=sy, b=4; // backtrack: arah ke piksel sebelumnya (barat)
  let state0=null;
  const maxSteps=Math.min(30000, 4*(w+h)+2000);
  for (let step=0; step<maxSteps; step++){
    let found=-1;
    for (let k=1;k<=8;k++){
      const d=(b+k)%8;
      const nx=cx+dirs[d][0], ny=cy+dirs[d][1];
      if (nx>=0&&ny>=0&&nx<w&&ny<h&&isComp(nx,ny)){ found=d; break; }
    }
    if (found<0) break;
    const d=found;
    const nx=cx+dirs[d][0], ny=cy+dirs[d][1];
    b=(d+4)%8;
    cx=nx; cy=ny;
    const st=cx+','+cy+','+b;
    if (state0===null){ state0=st; continue; }
    if (st===state0) break; // kontur tertutup — keadaan awal berulang
    pts.push([cx,cy]);
  }
  return pts;
}
function dpSimplify(pts, eps){
  if (pts.length>4000){ // pengaman: desimasi sebelum DP agar tidak O(n²) ekstrem
    const stp=Math.ceil(pts.length/4000);
    const dec=[];
    for (let i=0;i<pts.length;i+=stp) dec.push(pts[i]);
    pts=dec;
  }
  const n=pts.length;
  if (n<4) return pts;
  const keep=new Uint8Array(n); keep[0]=1; keep[n-1]=1;
  const sqD=(p,a,b)=>{
    const dx=b[0]-a[0], dy=b[1]-a[1];
    const L2=dx*dx+dy*dy;
    if (L2===0){ const ex=p[0]-a[0], ey=p[1]-a[1]; return ex*ex+ey*ey; }
    let t=((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L2;
    t=Math.max(0, Math.min(1, t));
    const ex=p[0]-a[0]-t*dx, ey=p[1]-a[1]-t*dy;
    return ex*ex+ey*ey;
  };
  const stack=[[0,n-1]];
  while (stack.length){
    const [i0,i1]=stack.pop();
    let dmax=-1, idx=-1;
    for (let i=i0+1;i<i1;i++){
      const d=sqD(pts[i], pts[i0], pts[i1]);
      if (d>dmax){ dmax=d; idx=i; }
    }
    if (dmax > eps*eps){ keep[idx]=1; stack.push([i0,idx],[idx,i1]); }
  }
  const out=[];
  for (let i=0;i<n;i++) if (keep[i]) out.push(pts[i]);
  return out;
}
function pointInRingsPx(x, y, ringsPx){
  if (!ringsPx) return true;
  return ringsPx.some(ring=>{
    let inside=false;
    for (let i=0,j=ring.length-1;i<ring.length;j=i++){
      const yi=ring[i][1], xi=ring[i][0], yj=ring[j][1], xj=ring[j][0];
      if (((yi>y)!==(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi)) inside=!inside;
    }
    return inside;
  });
}
/* ---- geometri bentuk (PCA + convex hull) ---- */
function rotatedRectOfPts(pts){
  if (pts.length<3) return null;
  let sx=0, sy=0;
  for (const p of pts){ sx+=p[0]; sy+=p[1]; }
  const n=pts.length, mx=sx/n, my=sy/n;
  let cxx=0, cyy=0, cxy=0;
  for (const p of pts){ const dx=p[0]-mx, dy=p[1]-my; cxx+=dx*dx; cyy+=dy*dy; cxy+=dx*dy; }
  cxx/=n; cyy/=n; cxy/=n;
  const ang=0.5*Math.atan2(2*cxy, cxx-cyy);
  const c=Math.cos(ang), s=Math.sin(ang);
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
  for (const p of pts){
    const u=p[0]*c+p[1]*s, v=-p[0]*s+p[1]*c;
    if(u<u0)u0=u; if(u>u1)u1=u; if(v<v0)v0=v; if(v>v1)v1=v;
  }
  return { cx:mx, cy:my, w:Math.max(1,u1-u0), h:Math.max(1,v1-v0), angle:ang };
}
function convexHullPts(pts){
  if (pts.length<4) return pts.slice();
  const p=pts.slice().sort((a,b)=> a[0]-b[0] || a[1]-b[1]);
  const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const lower=[];
  for (const pt of p){
    while (lower.length>=2 && cross(lower[lower.length-2], lower[lower.length-1], pt)<=0) lower.pop();
    lower.push(pt);
  }
  const upper=[];
  for (let i=p.length-1;i>=0;i--){
    const pt=p[i];
    while (upper.length>=2 && cross(upper[upper.length-2], upper[upper.length-1], pt)<=0) upper.pop();
    upper.push(pt);
  }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}
/* rect luas-minimum via rotating calipers pada convex hull — frame "asli" bangunan */
function minAreaRectOfPts(pts){
  const hull=convexHullPts(pts);
  if (hull.length<3) return null;
  let best=null;
  for (let i=0;i<hull.length;i++){
    const a=hull[i], b=hull[(i+1)%hull.length];
    const dx=b[0]-a[0], dy=b[1]-a[1];
    const len=Math.hypot(dx,dy);
    if (len<1e-6) continue;
    const ang=Math.atan2(dy,dx);
    const c=Math.cos(-ang), s=Math.sin(-ang);
    let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
    for (const p of pts){
      const u=p[0]*c - p[1]*s, v=p[0]*s + p[1]*c;
      if(u<u0)u0=u; if(u>u1)u1=u; if(v<v0)v0=v; if(v>v1)v1=v;
    }
    const w=Math.max(1,u1-u0), h=Math.max(1,v1-v0), area=w*h;
    if (!best || area<best.area) best={angle:ang, w, h, area, u0, u1, v0, v1};
  }
  return best;
}
function polyAreaShoelace(pts){
  let s=0;
  for (let i=0;i<pts.length;i++){
    const a=pts[i], b=pts[(i+1)%pts.length];
    s += a[0]*b[1]-b[0]*a[1];
  }
  return Math.abs(s)/2;
}
/* ---- model kelas SCP: mean + std fitur [r,g,b,sat,kecerahan] (0..1) ---- */
function buildClassModel(pxList){
  const D=5, mu=new Float64Array(D), sd=new Float64Array(D).fill(0);
  const n=pxList.length;
  if (!n) return null;
  for (const p of pxList){
    const r=p[0]/255, g=p[1]/255, b=p[2]/255;
    const mx=Math.max(r,g,b), mn=Math.min(r,g,b);
    const s= mx>0 ? (mx-mn)/mx : 0;
    const v=0.299*r+0.587*g+0.114*b;
    const f=[r,g,b,s,v];
    for (let k=0;k<D;k++) mu[k]+=f[k];
  }
  for (let k=0;k<D;k++) mu[k]/=n;
  for (const p of pxList){
    const r=p[0]/255, g=p[1]/255, b=p[2]/255;
    const mx=Math.max(r,g,b), mn=Math.min(r,g,b);
    const s= mx>0 ? (mx-mn)/mx : 0;
    const v=0.299*r+0.587*g+0.114*b;
    const f=[r,g,b,s,v];
    for (let k=0;k<D;k++) sd[k]+=(f[k]-mu[k])*(f[k]-mu[k]);
  }
  for (let k=0;k<D;k++) sd[k]=Math.sqrt(sd[k]/n);
  return { mu, sd, n };
}
function distToModel(m, r, g, b, s, v){
  // jarak L1 dinormalisasi (Mahalanobis-lite)
  return Math.abs(r-m.mu[0])/(m.sd[0]+0.05) +
         Math.abs(g-m.mu[1])/(m.sd[1]+0.05) +
         Math.abs(b-m.mu[2])/(m.sd[2]+0.05) +
         Math.abs(s-m.mu[3])/(m.sd[3]+0.05) +
         Math.abs(v-m.mu[4])/(m.sd[4]+0.05);
}
function flattenSamplePatches(patches){
  const out=[];
  for (const p of patches){
    if (p && p.px) for (const q of p.px) out.push(q);
  }
  return out;
}
/* debug opsional: set globalThis.__DETECT_DEBUG=1 sebelum memanggil deteksi */
function ddbg(){
  if (typeof globalThis!=='undefined' && globalThis.__DETECT_DEBUG) console.log('[dbg]', ...arguments);
}

/* ============================================================
 * Modul AI Bentuk Bangunan (v1.2) — boundary mengikuti bangunan
 * Kandidat primitif dipasangkan ke komponen lalu dinilai dengan
 * IoU piksel-akurat terhadap mask; model terbaik yang dipakai:
 *   1) persegi-panjang 4 sudut (sudut dicari ±12° langkah 3°)
 *   2) poligon ortogonal "Manhattan" untuk bangunan L/T/U
 *   3) kontur tersederhana (bentuk tak beraturan)
 * Aturan seleksi memfavoritkan bentuk sederhana sehingga atap
 * berbentuk kotak selalu keluar sebagai kotak yang rapi (bukan
 * segitiga/kontur bergerigi), dan sudut yang terpotong vegetasi/
 * noise dipulihkan mengikuti bentuk bangunan sebenarnya.
 * ============================================================ */
function rotatePts(pts, ang, cx, cy){
  const c=Math.cos(ang), s=Math.sin(ang), out=new Array(pts.length);
  for (let i=0;i<pts.length;i++){
    const dx=pts[i][0]-cx, dy=pts[i][1]-cy;
    out[i]=[cx + dx*c - dy*s, cy + dx*s + dy*c];
  }
  return out;
}
function pointInPolyPx(px, py, poly){
  let inside=false;
  for (let i=0, j=poly.length-1; i<poly.length; j=i++){
    const xi=poly[i][0], yi=poly[i][1], xj=poly[j][0], yj=poly[j][1];
    if (((yi>py)!==(yj>py)) && (px < (xj-xi)*(py-yi)/(yj-yi)+xi)) inside=!inside;
  }
  return inside;
}
function polyRasterStats(isMask, bx0, by0, bx1, by1, poly, w, h){
  const x0=Math.max(0,bx0), y0=Math.max(0,by0), x1=Math.min(w-1,bx1), y1=Math.min(h-1,by1);
  let inter=0, maskN=0, polyN=0;
  for (let y=y0;y<=y1;y++){
    for (let x=x0;x<=x1;x++){
      const im=isMask(x,y);
      const ip=pointInPolyPx(x+0.5, y+0.5, poly);
      if (im){ maskN++; if (ip) inter++; }
      if (ip) polyN++;
    }
  }
  const uni=maskN+polyN-inter;
  return { iou: uni>0 ? inter/uni : 0, inter, maskN, polyN };
}
function rectCornersFromRot(rotPts, grow){
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
  for (const q of rotPts){ if(q[0]<u0)u0=q[0]; if(q[0]>u1)u1=q[0]; if(q[1]<v0)v0=q[1]; if(q[1]>v1)v1=q[1]; }
  u0-=grow; u1+=grow; v0-=grow; v1+=grow;
  return [[u0,v0],[u1,v0],[u1,v1],[u0,v1]];
}
function manhattanPoly(simplePts, theta, cx, cy, nc){
  if (!simplePts || simplePts.length<4) return null;
  const R=rotatePts(simplePts, -theta, cx, cy);
  const segs=[];
  for (let i=0;i<R.length;i++){
    const a=R[i], b=R[(i+1)%R.length];
    const dx=b[0]-a[0], dy=b[1]-a[1];
    const len=Math.hypot(dx,dy);
    if (len<0.5) continue;
    let dir, dev;
    if (Math.abs(dx)>=Math.abs(dy)){ dir='H'; dev=Math.abs(Math.atan2(dy,dx)); }
    else { dir='V'; dev=Math.abs(Math.atan2(dx,dy)); }
    segs.push({dir, len, dev, coord: dir==='H' ? (a[1]+b[1])/2 : (a[0]+b[0])/2});
  }
  if (segs.length<4) return null;
  let tot=0, non=0;
  for (const sg of segs){ tot+=sg.len; if (sg.dev>0.44) non+=sg.len; }  // 0.44 rad ≈ 25°
  if (non/tot>0.25){ ddbg('manhattan', 'tak-ortogonal', (non/tot).toFixed(2)); return null; }
  let refX=0, refY=0;
  for (const p of R){ refX+=p[0]; refY+=p[1]; }
  refX/=R.length; refY/=R.length;
  const lines=[];
  for (const sg of segs){
    if (lines.length && lines[lines.length-1].dir===sg.dir){
      const L=lines[lines.length-1];
      L.coord=(L.coord*L.len + sg.coord*sg.len)/(L.len+sg.len);
      L.len+=sg.len;
    } else lines.push({dir:sg.dir, len:sg.len, coord:sg.coord});
  }
  if (lines.length>2 && lines[0].dir===lines[lines.length-1].dir){
    const f=lines[0], l=lines[lines.length-1];
    f.coord=(f.coord*f.len + l.coord*l.len)/(f.len+l.len);
    f.len+=l.len;
    lines.pop();
  }
  if (lines.length<4 || lines.length%2!==0){ ddbg('manhattan', 'garis', lines.length); return null; }
  // regangkan 1px keluar dari pusat agar tepi kembali ke garis bangunan
  for (const L of lines){
    const ref = L.dir==='H' ? refY : refX;
    L.coord += (L.coord>=ref ? 1 : -1);
  }
  const corners=[];
  for (let i=0;i<lines.length;i++){
    const A=lines[i], B=lines[(i+1)%lines.length];
    if (A.dir==='H' && B.dir==='V') corners.push([B.coord, A.coord]);
    else if (A.dir==='V' && B.dir==='H') corners.push([A.coord, B.coord]);
    else return null;
  }
  const out=rotatePts(corners, theta, cx, cy);
  let ar=0;
  for (let i=0;i<out.length;i++){ const a=out[i], b=out[(i+1)%out.length]; ar+=a[0]*b[1]-b[0]*a[1]; }
  ar=Math.abs(ar)/2;
  if (ar < nc*0.55 || ar > nc*1.7){ ddbg('manhattan', 'luas', ar.toFixed(0), 'nc='+nc); return null; }
  return out;
}
function fitBuildingShape(contour, isCore, c, nc, mpp, w, h){
  const raw=dpSimplify(contour, Math.max(1.2, Math.min(2.5, mpp*2)));
  const raw2=dpSimplify(contour, Math.max(2.4, Math.min(4.5, mpp*4)));
  const mar=minAreaRectOfPts(contour);
  if (!mar) return {kind:'kontur', poly:raw, iou:0};
  const th=mar.angle;
  const bx0=c.minx-4, by0=c.miny-4, bx1=c.maxx+4, by1=c.maxy+4;
  /* kuadran isi di frame kaliper: deteksi kuadran kosong (bentuk L/T/U) */
  const cth=Math.cos(-th), sth=Math.sin(-th);
  const q=[0,0,0,0];
  for (let y=by0;y<=by1;y++){
    for (let x=bx0;x<=bx1;x++){
      if (x<0||y<0||x>=w||y>=h || !isCore(x,y)) continue;
      const u=x*cth - y*sth, v=x*sth + y*cth;
      if (u<mar.u0||u>mar.u1||v<mar.v0||v>mar.v1) continue;
      const uc=(mar.u0+mar.u1)/2, vc=(mar.v0+mar.v1)/2;
      q[(u>=uc?1:0) + (v>=vc?2:0)]++;
    }
  }
  const qArea=(mar.w/2)*(mar.h/2);
  const minQ=Math.min(q[0]/qArea, q[1]/qArea, q[2]/qArea, q[3]/qArea);
  const corGrow=[[mar.u0-1,mar.v0-1],[mar.u1+1,mar.v0-1],[mar.u1+1,mar.v1+1],[mar.u0-1,mar.v1+1]];
  const c2=Math.cos(th), s2=Math.sin(th);
  const rectPoly=corGrow.map(p=>[p[0]*c2 - p[1]*s2, p[0]*s2 + p[1]*c2]);
  const rectStats=polyRasterStats(isCore, bx0, by0, bx1, by1, rectPoly, w, h);
  const coverage=rectStats.inter/Math.max(1,nc);
  const evidence=nc/Math.max(1,mar.w*mar.h);
  let pilih=null;
  if (coverage>=0.88 && evidence>=0.55 && minQ>=0.25){
    pilih={kind:'persegi', poly:rectPoly, iou:rectStats.iou};           // kotak; sudut rusak dipulihkan
  } else {
    const man=manhattanPoly(raw2, th, 0, 0, nc);                        // frame kaliper
    if (man){
      const manStats=polyRasterStats(isCore, bx0, by0, bx1, by1, man, w, h);
      if (manStats.iou>=0.80 && manStats.inter/Math.max(1,nc)>=0.88){
        pilih={kind:'ortogonal', poly:man, iou:manStats.iou};           // L/T/U rapi
      }
    }
    if (!pilih){
      const rawStats=polyRasterStats(isCore, bx0, by0, bx1, by1, raw, w, h);
      pilih={kind:'kontur', poly:raw, iou:rawStats.iou};
    }
  }
  ddbg('bentuk', 'cov='+coverage.toFixed(2), 'bukti='+evidence.toFixed(2), 'minQ='+minQ.toFixed(2), 'th='+(th*180/Math.PI).toFixed(0), 'pilih='+pilih.kind);
  return pilih;
}

/* ============================================================
 * Pipeline utama: ImageData -> daftar bangunan (ruang piksel)
 * samples: { light:[{px:[[r,g,b],...]}, ...], dark:[...], non:[...] }
 * ============================================================ */
function detectBuildingsInCanvas(imgData, mpp, opts, boundaryPxRings, samples){
  const w=imgData.width, h=imgData.height, data=imgData.data, N=w*h;
  opts=opts||{};
  const sens=(opts.sens!=null)?opts.sens:5;

  /* ---------- fitur dasar per piksel ---------- */
  const gray=new Float32Array(N), satA=new Float32Array(N), vegA=new Uint8Array(N), grad=new Float32Array(N);
  let gSum=0, gSumSq=0;
  for (let i=0;i<N;i++){
    const j=i*4, r=data[j], g=data[j+1], b=data[j+2];
    const gr=0.299*r+0.587*g+0.114*b;
    gray[i]=gr; gSum+=gr; gSumSq+=gr*gr;
    const mx=Math.max(r,g,b), mn=Math.min(r,g,b);
    satA[i]= mx>0 ? (mx-mn)/mx : 0;
    vegA[i]= (g>r+8 && g>b+8 && (2*g-r-b)>0.08*255) ? 1 : 0;  // indeks vegetasi ExG
  }
  const gMean=gSum/Math.max(1,N);
  /* statistik scene (ala Mapflow): simpangan standar luminansi citra menentukan
   * ketegasan ambang kontras — scene rendah-kontras (haze/kampung padat)
   * dilonggarkan, scene tajam diperketat sedikit. Dipakai di verifikasi. */
  const gStd=Math.sqrt(Math.max(0, gSumSq/Math.max(1,N) - gMean*gMean));

  /* integral image untuk mean lokal */
  const W1=w+1;
  const I=new Float64Array(W1*(h+1));
  for (let y=0;y<h;y++){
    let rs=0;
    for (let x=0;x<w;x++){ rs+=gray[y*w+x]; I[(y+1)*W1+(x+1)]=I[y*W1+(x+1)]+rs; }
  }
  /* sadar-zoom: jendela mean lokal ~12,5 m fisik; ambang kontras naik
   * saat zoom kasar (mpp besar) agar noise lahan tidak jadi kandidat */
  const win=Math.max(9, Math.min(41, Math.round(12.5/mpp)));
  const half=win>>1;
  const k=Math.round(((opts.k!=null)?opts.k:18)*Math.min(1.5, 0.7+0.3*(mpp/0.5)));

  /* Integral image khusus piksel TERANG (di atas 0.9·gMean) — acuan kontras
   * atap gelap. Rata-rata lokal biasa tidak bisa dipakai untuk sisi gelap:
   * di permukiman padat window-nya ikut menyerap atap-atap gelap tetangga,
   * sehingga interior atap gelap nyaris tak menyimpang (kandidat hanya
   * berupa tepi/cincin → terpecah → ditolak ukuran). Dengan acuan "bagian
   * terang sekitar", interior atap gelap menyimpang penuh dan ikut utuh. */
  const IB=new Float64Array(W1*(h+1)), NB=new Float64Array(W1*(h+1));
  for (let y=0;y<h;y++){
    let rs=0, rn=0;
    for (let x=0;x<w;x++){
      const isB = gray[y*w+x] > gMean*0.9 ? 1 : 0;
      rs += isB ? gray[y*w+x] : 0; rn += isB;
      IB[(y+1)*W1+(x+1)] = IB[y*W1+(x+1)] + rs;
      NB[(y+1)*W1+(x+1)] = NB[y*W1+(x+1)] + rn;
    }
  }
  function brightMeanOf(x, y){
    const x0=Math.max(0,x-half), y0=Math.max(0,y-half), x1=Math.min(w-1,x+half), y1=Math.min(h-1,y+half);
    const s=IB[(y1+1)*W1+(x1+1)]-IB[y0*W1+(x1+1)]-IB[(y1+1)*W1+x0]+IB[y0*W1+x0];
    const n=NB[(y1+1)*W1+(x1+1)]-NB[y0*W1+(x1+1)]-NB[(y1+1)*W1+x0]+NB[y0*W1+x0];
    return n>8 ? s/n : null;
  }

  /* Sobel gradient magnitude (ketajaman tepi) */
  for (let y=1;y<h-1;y++){
    for (let x=1;x<w-1;x++){
      const i=y*w+x;
      const a=gray[i-w-1],bq=gray[i-w],c=gray[i-w+1];
      const d=gray[i-1],f=gray[i+1];
      const gp=gray[i+w-1],gq=gray[i+w],hh=gray[i+w+1];
      const gx=(c+2*f+hh)-(a+2*d+gp);
      const gy=(gp+2*gq+hh)-(a+2*bq+c);
      grad[i]=Math.min(255,(Math.abs(gx)+Math.abs(gy))/8);
    }
  }

  /* ---------- model kelas ---------- */
  const smp=samples||{light:[],dark:[],non:[]};
  const mL=buildClassModel(flattenSamplePatches(smp.light));
  const mD=buildClassModel(flattenSamplePatches(smp.dark));
  const supervised=!!(mL||mD);

  let dR=null, dN=null, F=1;
  let cand=new Uint8Array(N);

  if (supervised){
    // jarak piksel ke kelas atap terang/gelap
    dR=new Float32Array(N).fill(1e9);
    const hasL=!!mL, hasD=!!mD;
    for (let y=0;y<h;y++){
      for (let x=0;x<w;x++){
        const i=y*w+x, j=i*4;
        const r=data[j]/255, g=data[j+1]/255, b=data[j+2]/255, s=satA[i], v=gray[i]/255;
        let d=1e9;
        if (hasL) d=Math.min(d, distToModel(mL,r,g,b,s,v));
        if (hasD) d=Math.min(d, distToModel(mD,r,g,b,s,v));
        dR[i]=d;
      }
    }
    // model "bukan bangunan": dari sampel pengguna, atau otomatis
    let mN=buildClassModel(flattenSamplePatches(smp.non));
    if (!mN){
      // otomatis: piksel jauh dari kelas atap (jarak > 8) diambil sebagai latar
      const bg=[];
      for (let i=0;i<N;i+=9){
        if (dR[i]>8){ const j=i*4; bg.push([data[j],data[j+1],data[j+2]]); }
      }
      if (bg.length<80){ bg.length=0; for (let i=0;i<N;i+=17){ const j=i*4; bg.push([data[j],data[j+1],data[j+2]]); } }
      mN=buildClassModel(bg);
    }
    dN=new Float32Array(N);
    for (let y=0;y<h;y++){
      for (let x=0;x<w;x++){
        const i=y*w+x, j=i*4;
        const r=data[j]/255, g=data[j+1]/255, b=data[j+2]/255, s=satA[i], v=gray[i]/255;
        dN[i]=distToModel(mN,r,g,b,s,v);
      }
    }
    // kandidat: jelas lebih dekat ke kelas atap daripada ke bukan-bangunan
    F=0.55+0.06*sens;
    for (let i=0;i<N;i++){
      if (vegA[i]) continue;                       // vegetasi langsung buang
      if (dR[i]<30 && dR[i]*F<dN[i]) cand[i]=1;
    }
    // tanpa sampel atap gelap: izinkan kandidat gelap dari kontras ke
    // bagian TERANG sekitar (v < brightMean − 0.8k) agar interior atap
    // gelap ikut menjadi kandidat, bukan hanya tepinya
    if (!hasD){
      const kDark2=Math.max(8, k*0.8);
      for (let y=0;y<h;y++){
        for (let x=0;x<w;x++){
          const i=y*w+x;
          if (cand[i]||vegA[i]) continue;
          const bm=brightMeanOf(x,y);
          if (bm!=null && gray[i]<bm-kDark2) cand[i]=1;
        }
      }
    }
  } else {
    // klasik: kontras lokal untuk atap terang (v > mu+k); untuk atap gelap
    // acuannya BAGIAN TERANG sekitar (v < brightMean − 0.75k) — rata-rata
    // lokal biasa menyerap atap gelap tetangga sehingga interior tak lolos
    const kDark=Math.max(8, k*0.75), kD=Math.max(6, k*0.8);
    for (let y=0;y<h;y++){
      for (let x=0;x<w;x++){
        const i=y*w+x;
        if (vegA[i]) continue;
        const v=gray[i], mu=boxMeanOf(I,W1,x,y,half,w,h);
        if (v>mu+k){ cand[i]=1; continue; }
        const bm=brightMeanOf(x,y);
        if (bm!=null ? v<bm-kDark : v<mu-kD) cand[i]=1;
      }
    }
  }

  /* ---------- morfologi (skala mengikuti zoom/mpp) ---------- */
  const openIter=Math.max(1, Math.min(3, Math.round(1.1/mpp)));
  if (typeof globalThis!=='undefined' && globalThis.__DETECT_HOOK) globalThis.__DETECT_HOOK({cand:cand.slice(), w, h, openIter, morphOpen, labelComponents, gray});
  morphOpen(cand,w,h,openIter);

  /* ---------- parameter verifikasi (dari sensitivitas) ---------- */
  const minPx=Math.max(9, (opts.minM2||15)/(mpp*mpp));
  const maxPx=Math.min(N/2, (opts.maxM2||2000)/(mpp*mpp));
  const maxDimPx=Math.min(400,(opts.maxDimM||80))/mpp;
  const rectMin=Math.max(0.34, Math.min(0.6, 0.56-0.03*sens));
  const solidMin=Math.max(0.30, rectMin-0.10);
  const aspectMax=5.5;
  const edgeThr=Math.max(6, 26-1.6*sens);
  const vegFracMax=0.45;
  const homMax=34+2.4*sens;

  const accepted=[];
  function overlapsAccepted(c){
    for (const g of accepted){
      const ix=Math.max(0, Math.min(c.maxx,g.maxx)-Math.max(c.minx,g.minx));
      const iy=Math.max(0, Math.min(c.maxy,g.maxy)-Math.max(c.miny,g.miny));
      if (ix*iy<=0) continue;
      const aF=(c.maxx-c.minx)*(c.maxy-c.miny), aG=(g.maxx-g.minx)*(g.maxy-g.miny);
      if (ix*iy/Math.max(1,Math.min(aF,aG))>0.55) return true;
    }
    return false;
  }

  /* ---- Pemecah barisan (rumah deret/terrace): blob memanjang dipotong
   * pada kolom lebar-minimum (sendi/sela antar rumah) sepanjang sumbu
   * kaliper, tiap potongan diverifikasi ulang penuh. Tanpa ini, barisan
   * atap gelap yang menyatu lewat bayangan ditolak aspek-rasio. ---- */
  function splitElongatedAndVerify(c, lab, mask, level, supervisedMode){
    const pts=[];
    for (let y=c.miny;y<=c.maxy;y++){
      const row=y*w;
      for (let x=c.minx;x<=c.maxx;x++){
        const i=row+x;
        if (lab[i]===c.id) pts.push([x,y]);
      }
    }
    if (pts.length < minPx*2) return false;
    const mar=minAreaRectOfPts(pts);
    if (!mar) return false;
    const aspMar=Math.max(mar.u1-mar.u0, mar.v1-mar.v0)/Math.max(1,Math.min(mar.u1-mar.u0, mar.v1-mar.v0));
    ddbg('split', 'coba', 'asp='+aspMar.toFixed(1), 'n='+pts.length);
    const longU=(mar.u1-mar.u0) >= (mar.v1-mar.v0);
    const cs=Math.cos(-mar.angle), sn=Math.sin(-mar.angle);
    const base=longU?mar.u0:mar.v0;
    const span=longU?(mar.u1-mar.u0):(mar.v1-mar.v0);
    const nCol=Math.max(1,Math.round(span));
    const colN=new Float64Array(nCol+1);
    for (const p of pts){
      const u=p[0]*cs - p[1]*sn, v=p[0]*sn + p[1]*cs;
      const a=longU?u:v;
      colN[Math.max(0,Math.min(nCol,Math.round(a-base)))]++;
    }
    let med=0, nn=0;
    for (let i=0;i<=nCol;i++) if (colN[i]>0){ med+=colN[i]; nn++; }
    if (!nn) return false;
    med/=nn;
    const minSeg=Math.max(6, Math.round(4/mpp));   // potongan minimal ~4 m
    const cuts=[]; let lastCut=-minSeg;
    for (let i=2;i<=nCol-2;i++){
      const zero=colN[i]<=0;
      const dip=!zero && colN[i]<med*0.8 && colN[i]<=colN[i-1] && colN[i]<=colN[i+1];
      if ((zero||dip) && i-lastCut>=minSeg && i>=minSeg && i<=nCol-minSeg){ cuts.push(i); lastCut=i; }
    }
    if (!cuts.length){ ddbg('split', 'tanpa-potong'); return false; }
    const segs=[];
    let st=0;
    for (const cu of cuts.concat([nCol+1])){
      if (cu-st>=minSeg) segs.push([st,cu]);
      st=cu;
    }
    if (segs.length<2){ ddbg('split', 'segs-kurang', segs.length); return false; }
    ddbg('split', 'potong', cuts.length, 'segs='+segs.length);
    const tmpLab=new Int32Array(w*h);
    let any=false;
    for (const [a0,a1] of segs){
      tmpLab.fill(0);
      let n2=0, minx=w, maxx=0, miny=h, maxy=0, sx=0, sy=0;
      for (const p of pts){
        const u=p[0]*cs - p[1]*sn, v=p[0]*sn + p[1]*cs;
        const a=(longU?u:v)-base;
        if (a<a0 || a>=a1) continue;
        const x=p[0], y=p[1];
        tmpLab[y*w+x]=1; n2++; sx+=x; sy+=y;
        if(x<minx)minx=x; if(x>maxx)maxx=x; if(y<miny)miny=y; if(y>maxy)maxy=y;
      }
      if (n2>=minPx && n2<=maxPx){
        verifyComponent({ id:1, n:n2, minx, maxx, miny, maxy, cx:sx/n2, cy:sy/n2 }, tmpLab, mask, level, supervisedMode);
        any=true;
      }
    }
    return any;
  }

  function verifyComponent(c, lab, mask, level, supervisedMode){
    if (c.n<minPx || c.n>maxPx){ ddbg('L'+level, 'ukuran', c.cx.toFixed(0), c.cy.toFixed(0), 'n='+c.n); return; }
    const bw=c.maxx-c.minx+1, bh=c.maxy-c.miny+1;
    if (Math.max(bw,bh)>maxDimPx){ ddbg('L'+level, 'maxDim', c.cx.toFixed(0), c.cy.toFixed(0), bw, bh); return; }
    /* ---- INTI komponen: buang garis tepi/cincin kontras 1-2px ----
     * Cincin kontras di sekitar objek kontras-tras ikut jadi kandidat
     * (mu lokal terseret), sehingga komponen = interior + outline +
     * cincin. Statistik & bentuk dihitung pada inti (erosi-1 via lab). */
    let nc=0, sv=0, sv2=0, vc=0, sR=0, sG=0, sB=0, sS=0, scx=0, scy=0;
    let sx0=-1, sy0=-1;
    for (let y=c.miny;y<=c.maxy;y++){
      const row=y*w;
      for (let x=c.minx;x<=c.maxx;x++){
        const i=row+x;
        if (lab[i]!==c.id) continue;
        const core = x>0&&y>0&&x<w-1&&y<h-1 &&
          lab[i-1]===c.id && lab[i+1]===c.id && lab[i-w]===c.id && lab[i+w]===c.id &&
          lab[i-w-1]===c.id && lab[i-w+1]===c.id && lab[i+w-1]===c.id && lab[i+w+1]===c.id;
        if (!core) continue;
        nc++; sv+=gray[i]; sv2+=gray[i]*gray[i]; vc+=vegA[i];
        const j=i*4; sR+=data[j]; sG+=data[j+1]; sB+=data[j+2]; sS+=satA[i];
        scx+=x; scy+=y;
        if (sx0<0){ sx0=x; sy0=y; }
      }
    }
    if (nc<Math.max(8, minPx*0.6)){ ddbg('L'+level, 'inti-kecil', c.cx.toFixed(0), c.cy.toFixed(0), nc); return; }
    const ccx=scx/nc, ccy=scy/nc;
    const meanV=sv/nc, stdV=Math.sqrt(Math.max(0,sv2/nc-meanV*meanV));
    const vegFrac=vc/nc;
    const meanR=sR/nc, meanG=sG/nc, meanB=sB/nc, meanS=sS/nc;
    if (vegFrac>vegFracMax){ ddbg('L'+level, 'veg', ccx.toFixed(0), ccy.toFixed(0), vegFrac.toFixed(2)); return; }
    /* ---- kontras interior vs lingkungan (bbox luar) — dihitung dini agar
     * penyesuaian khusus atap-gelap berlaku juga pada uji homogenitas ----
     * atap = beda jelas dengan sekitarnya; lahan kosong = nyaris sama */
    let sAll=0, cAll=0;
    for (let y=c.miny;y<=c.maxy;y++){
      const row=y*w;
      for (let x=c.minx;x<=c.maxx;x++){ const i=row+x; cAll++; sAll+=gray[i]; }
    }
    const meanOut=(cAll>nc)?(sAll-sv)/(cAll-nc):meanV;
    const contrast=Math.abs(meanV-meanOut);
    let marginC=0;
    if (supervisedMode && dR && dN){
      const iC=Math.round(ccy)*w+Math.round(ccx);
      marginC=(dN[iC]-dR[iC])/Math.max(1e-3,dN[iC]);
    }
    const darkObj = meanV < meanOut-2;                  // komponen lebih gelap dari lingkungan
    const homMaxEff = darkObj ? homMax*1.3 : homMax;    // atap gelap bertekstur (tile/seng)
    if (stdV>homMaxEff){ ddbg('L'+level, 'homogen', ccx.toFixed(0), ccy.toFixed(0), 'std='+stdV.toFixed(1), 'homMax='+homMaxEff.toFixed(0)); return; }
    // lahan gersang kecoklatan (klasik): syarat bentuk lebih tegas
    const isBrown = !supervisedMode && meanS>0.20 && meanR>meanG && meanG>meanB && (meanR-meanB)>0.12*255;
    const rectMinEff=rectMin+(isBrown?0.12:0);
    /* ---- kontur INTI (bentuk sejati bangunan, tanpa cincin) ---- */
    const isCorePx=(px,py)=>{
      const q=py*w+px;
      if (lab[q]!==c.id) return false;
      return px>0&&py>0&&px<w-1&&py<h-1 &&
        lab[q-1]===c.id && lab[q+1]===c.id && lab[q-w]===c.id && lab[q+w]===c.id &&
        lab[q-w-1]===c.id && lab[q-w+1]===c.id && lab[q+w-1]===c.id && lab[q+w+1]===c.id;
    };
    const contour=traceContour(isCorePx, w, h, sx0, sy0);
    if (contour.length<8){ ddbg('L'+level, 'kontur-pendek', ccx.toFixed(0), ccy.toFixed(0), nc); return; }
    const rr=rotatedRectOfPts(contour);
    if (!rr) return;
    const rectFill=nc/(rr.w*rr.h);
    if (rectFill<rectMinEff){ ddbg('L'+level, 'rectFill', ccx.toFixed(0), ccy.toFixed(0), rectFill.toFixed(2), '<', rectMinEff.toFixed(2), 'brown='+isBrown); return; }
    const aspect=Math.max(rr.w,rr.h)/Math.max(1,Math.min(rr.w,rr.h));
    if (aspect>aspectMax){ ddbg('L'+level, 'aspect', ccx.toFixed(0), ccy.toFixed(0), aspect.toFixed(1)); return; }
    const hull=convexHullPts(contour);
    const solid=nc/Math.max(1,polyAreaShoelace(hull));
    if (solid<solidMin){ ddbg('L'+level, 'solidity', ccx.toFixed(0), ccy.toFixed(0), solid.toFixed(2), '<', solidMin.toFixed(2)); return; }
    // atap gelap di permukiman padat: kontras ke lingkungan sering rendah
    // (dikelilingi bayangan) — ambang dilonggarkan khusus sisi gelap;
    // kompensasinya bentuk tetap dijaga ketat (rectFill/solidity/aspect)
    const contrastMin=Math.max(8, 24-1.2*sens);
    /* ambang adaptif per-scene: bukan angka tetap — mengikuti statistik citra
     * lokal (gStd). Rentang aman 0,68×–1,18× agar tidak over-longgar. */
    const sceneAdapt=Math.max(0.68, Math.min(1.18, gStd/38));
    const contrastMinEff = Math.max(6, (darkObj ? contrastMin*0.72 : contrastMin)*sceneAdapt);
    if (contrast<contrastMinEff && !(supervisedMode && marginC>0.5)){ ddbg('L'+level, 'kontras', ccx.toFixed(0), ccy.toFixed(0), contrast.toFixed(1), '<', contrastMinEff.toFixed(1), 'gelap='+darkObj, 'margin='+marginC.toFixed(2)); return; }
    // ketajaman tepi (skor lunak): sampel gradien pada kontur inti
    let es=0, ec=0;
    for (let i=0;i<contour.length;i+=2){
      const p=contour[i];
      if (p[0]<1||p[1]<1||p[0]>=w-1||p[1]>=h-1) continue;
      es+=grad[p[1]*w+p[0]]; ec++;
    }
    const edgeMean=ec? es/ec : 0;
    if (!pointInRingsPx(ccx, ccy, boundaryPxRings)){ ddbg('L'+level, 'luar-boundary', ccx.toFixed(0), ccy.toFixed(0)); return; }
    if (overlapsAccepted(c)){ ddbg('L'+level, 'tumpang-tindih', ccx.toFixed(0), ccy.toFixed(0), 'dengan', accepted.length); return; }
    /* ---- klasifikasi atap + keyakinan ---- */
    const atap = meanV>gMean*1.06 ? 'Terang' : (meanV<gMean*0.94 ? 'Gelap' : 'Sedang');
    const shapeScore=Math.max(0,Math.min(1,(rectFill-rectMinEff)/Math.max(0.2,(0.92-rectMinEff))));
    const edgeScore=Math.max(0,Math.min(1,edgeMean/55));
    let clsScore;
    if (supervisedMode){
      clsScore=Math.max(0,Math.min(1,0.25+1.3*Math.max(0,marginC)));
    } else {
      clsScore=Math.max(0,Math.min(1,0.25+1.3*Math.min(1,contrast/45)));
    }
    const conf=Math.round(Math.max(35,Math.min(99,45*shapeScore+25*edgeScore+30*clsScore)));
    /* Modul AI Bentuk: pasangkan primitif terbaik (persegi / ortogonal / kontur) */
    const isCompPx=(x,y)=> (x>=0&&y>=0&&x<w&&y<h && lab[y*w+x]===c.id);
    const shapeFit=fitBuildingShape(contour, isCorePx, c, nc, mpp, w, h);
    const poly=shapeFit.poly;
    if (poly.length<3){ ddbg('L'+level, 'poly-pendek', ccx.toFixed(0), ccy.toFixed(0)); return; }
    /* filter luas FINAL pada poligon jadi (ala Mapflow): komponen awal sudah
     * lolos minPx, tapi bentuk akhir bisa menyusut/membesar — cek ulang luas
     * nyata (m²) poligon final, sadar-zoom lewat mpp. */
    const luasFinalM2=polyAreaShoelace(poly)*mpp*mpp;
    if (luasFinalM2<(opts.minM2||15) || luasFinalM2>(opts.maxM2||2000)){ ddbg('L'+level, 'luas-final', ccx.toFixed(0), ccy.toFixed(0), luasFinalM2.toFixed(1)+'m2'); return; }
    accepted.push({ polyPx:poly, cx:ccx, cy:ccy, n:nc, bw, bh,
      minx:c.minx, maxx:c.maxx, miny:c.miny, maxy:c.maxy,
      mode:supervisedMode?'scp':'klasik', atap, conf, rectFill, level,
      shape:shapeFit.kind, shapeIoU:Math.round(shapeFit.iou*100)/100 });
  }

  /* ---------- evaluasi bertingkat (pecah blob gabungan) ----------
   * Di permukiman padat, atap-atap gelap menyatu lewat celah bayangan
   * menjadi blob memanjang (aspek > 5.5). Erosi 1px per tingkat sampai
   * 6 tingkat memisahkannya menjadi bangunan individu. */
  let prev=cand;
  for (let level=0; level<6; level++){
    if (level>0){
      prev=erodeMask(prev,w,h,1);
      if (!prev) break;
    }
    const {lab, comps}=labelComponents(prev,w,h);
    for (const c of comps){
      if (splitElongatedAndVerify(c, lab, prev, level, supervised)) continue;   // barisan → potong & verifikasi tiap potongan
      verifyComponent(c, lab, prev, level, supervised);
    }
    // level berikutnya hanya berguna bila masih ada blob yang ditolak bentuk
  }
  return accepted;
}
