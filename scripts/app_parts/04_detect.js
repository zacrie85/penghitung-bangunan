/* ================= Deteksi: mesin Computer Vision ================= */
function boxMeanOf(I, W1, x, y, half, w, h){
  let x0=x-half, y0=y-half, x1=x+half, y1=y+half;
  if (x0<0)x0=0; if (y0<0)y0=0; if (x1>w-1)x1=w-1; if (y1>h-1)y1=h-1;
  const s = I[(y1+1)*W1+(x1+1)] - I[y0*W1+(x1+1)] - I[(y1+1)*W1+x0] + I[y0*W1+x0];
  return s / ((x1-x0+1)*(y1-y0+1));
}
function morphOpen(mask, w, h, iter){
  let m=mask, tmp=new Uint8Array(w*h);
  for (let it=0; it<iter; it++){
    // erode
    for (let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x;
      tmp[i] = (m[i] && x>0&&m[i-1] && x<w-1&&m[i+1] && y>0&&m[i-w] && y<h-1&&m[i+w] &&
                m[i-w-1]&&m[i-w+1]&&m[i+w-1]&&m[i+w+1]) ? 1 : 0;
    }
    // dilate
    for (let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x;
      m[i] = (tmp[i] || (x>0&&tmp[i-1]) || (x<w-1&&tmp[i+1]) || (y>0&&tmp[i-w]) || (y<h-1&&tmp[i+w]) ||
              tmp[i-w-1]||tmp[i-w+1]||tmp[i+w-1]||tmp[i+w+1]) ? 1 : 0;
    }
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
/* Pipeline utama: ImageData -> komponen bangunan (ruang piksel) */
function detectBuildingsInCanvas(imgData, mpp, opts, boundaryPxRings){
  const w=imgData.width, h=imgData.height, data=imgData.data, N=w*h;
  const gray=new Float32Array(N);
  for (let i=0;i<N;i++){
    const j=i*4;
    gray[i]=0.299*data[j]+0.587*data[j+1]+0.114*data[j+2];
  }
  const W1=w+1;
  const I=new Float64Array(W1*(h+1));
  for (let y=0;y<h;y++){
    let rs=0;
    for (let x=0;x<w;x++){ rs+=gray[y*w+x]; I[(y+1)*W1+(x+1)]=I[y*W1+(x+1)]+rs; }
  }
  const half=(opts.win>>1), k=opts.k;
  const minPx=Math.max(9, opts.minM2/(mpp*mpp));
  const maxPx=opts.maxM2/(mpp*mpp);
  const maxDimPx=opts.maxDimM/mpp;

  const found=[];
  ['bright','dark'].forEach(mode=>{
    let mask=new Uint8Array(N);
    for (let y=0;y<h;y++){
      for (let x=0;x<w;x++){
        const i=y*w+x, v=gray[i], mu=boxMeanOf(I,W1,x,y,half,w,h);
        if (mode==='bright'){ if (v>mu+k) mask[i]=1; }
        else { if (v<mu-k) mask[i]=1; }
      }
    }
    mask=morphOpen(mask,w,h,opts.openIter);
    const {lab, comps}=labelComponents(mask,w,h);
    comps.forEach(c=>{
      const bw=c.maxx-c.minx+1, bh=c.maxy-c.miny+1;
      if (c.n<minPx || c.n>maxPx) return;
      const fill=c.n/(bw*bh);
      if (fill<opts.fillMin) return;
      const aspect=Math.max(bw,bh)/Math.max(1,Math.min(bw,bh));
      if (aspect>4.5) return;
      if (Math.max(bw,bh)>maxDimPx) return;
      if (!pointInRingsPx(c.cx, c.cy, boundaryPxRings)) return;
      // telusuri tepi komponen
      let sy=c.miny, sx=-1;
      outer: for (let y=c.miny;y<=c.maxy;y++){
        for (let x=c.minx;x<=c.maxx;x++){
          if (mask[y*w+x] && lab[y*w+x]===c.id){ sy=y; sx=x; break outer; }
        }
      }
      if (sx<0) return;
      const contour=traceContour((px,py)=>mask[py*w+px]&&lab[py*w+px]===c.id, w, h, sx, sy);
      const poly=dpSimplify(contour, 1.5);
      if (poly.length<3) return;
      found.push({ polyPx:poly, cx:c.cx, cy:c.cy, n:c.n, bw, bh,
        minx:c.minx, maxx:c.maxx, miny:c.miny, maxy:c.maxy, mode });
    });
  });
  // dedupe overlap terang/gelap (objek sama terdeteksi dua kali)
  found.sort((a,b)=>b.n-a.n);
  const kept=[];
  found.forEach(f=>{
    const clash=kept.some(g=>{
      const ix=Math.max(0, Math.min(f.maxx,g.maxx)-Math.max(f.minx,g.minx));
      const iy=Math.max(0, Math.min(f.maxy,g.maxy)-Math.max(f.miny,g.miny));
      const inter=ix*iy;
      const aF=(f.maxx-f.minx)*(f.maxy-f.miny), aG=(g.maxx-g.minx)*(g.maxy-g.miny);
      const smaller=Math.min(aF,aG);
      return smaller>0 && inter/smaller>0.55;
    });
    if (!clash) kept.push(f);
  });
  return kept;
}
