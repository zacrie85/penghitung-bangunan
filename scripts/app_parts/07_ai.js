/* ================= AI Jaringan Saraf — YOLOv8 (ONNX Runtime Web) =================
 * Mode deteksi "ai": inferensi model YOLOv8-seg (INT8, di-bundle) atau model .onnx
 * milik pengguna, langsung di browser tanpa server. Keluaran mask per bangunan
 * dikonversi menjadi poligon → luas nyata (m²) → hasil/Excel/KML seperti biasa. */

const AI = {
  session: null,
  inputName: null,
  userBytes: null,      // model .onnx milik pengguna (IndexedDB)
  userName: null,
  busy: false,
  shim: false
};

/* ---------- util base64 & IndexedDB ---------- */
async function aiB64Bytes(b64, mime){
  const r = await fetch('data:' + mime + ';base64,' + b64);
  return new Uint8Array(await r.arrayBuffer());
}
function idbOpen(){
  return new Promise((res, rej)=>{
    const rq=indexedDB.open('yb_ai', 1);
    rq.onupgradeneeded=()=>rq.result.createObjectStore('kv');
    rq.onsuccess=()=>res(rq.result);
    rq.onerror=()=>rej(rq.error);
  });
}
async function idbSet(k,v){ const db=await idbOpen(); return new Promise((res,rej)=>{ const tx=db.transaction('kv','readwrite'); tx.objectStore('kv').put(v,k); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); }); }
async function idbGet(k){ const db=await idbOpen(); return new Promise((res,rej)=>{ const tx=db.transaction('kv','readonly'); const rq=tx.objectStore('kv').get(k); rq.onsuccess=()=>res(rq.result); rq.onerror=()=>rej(rq.error); }); }
async function idbDel(k){ const db=await idbOpen(); return new Promise((res,rej)=>{ const tx=db.transaction('kv','readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); }); }

function aiStatus(html){ const el=$('aiStatus'); if (el) el.innerHTML=html; }

/* ---------- inisialisasi runtime (sekali saja, lazy) ---------- */
async function ensureAIReady(){
  if (AI.session) return;
  const ort = window.ort;
  if (!ort) throw new Error('Runtime ONNX gagal dimuat di file ini.');
  aiStatus('⏳ Menyiapkan runtime AI (sekali saja, beberapa detik)…');
  const wasmBlob = new Blob([await aiB64Bytes(AI_WASM_B64, 'application/wasm')], {type:'application/wasm'});
  const mjsBlob  = new Blob([await aiB64Bytes(AI_MJS_B64,  'text/javascript')], {type:'text/javascript'});
  const wU = URL.createObjectURL(wasmBlob), mU = URL.createObjectURL(mjsBlob);
  if (!AI.shim){
    AI.shim = true;
    const orig = window.fetch;
    window.fetch = (input, init)=>{
      const u = String(typeof input==='string' ? input : (input && input.url) || '');
      if (u.endsWith('ort-wasm-simd-threaded.wasm')) return Promise.resolve(new Response(wasmBlob));
      if (u.endsWith('ort-wasm-simd-threaded.mjs'))  return Promise.resolve(new Response(mjsBlob));
      return orig(input, init);
    };
  }
  try { ort.env.wasm.wasmPaths = { wasm: wU, mjs: mU }; } catch(e){ ort.env.wasm.wasmPaths = ''; }
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.simd = true;
  ort.env.wasm.proxy = false;

  aiStatus('⏳ Memuat model YOLOv8 (sekali saja)…');
  await tick();
  let bytes, label;
  if (AI.userBytes){ bytes = AI.userBytes; label = esc(AI.userName||'model.onnx')+' (milik Anda)'; }
  else { bytes = await aiB64Bytes(AI_MODEL_B64, 'application/octet-stream'); label = 'YOLOv8s-seg INT8 bawaan (11 MB)'; }
  AI.session = await ort.InferenceSession.create(bytes, { executionProviders:['wasm'], graphOptimizationLevel:'all' });
  AI.inputName = AI.session.inputNames[0];
  aiStatus('✔ Runtime & model siap — <b>'+label+'</b><br><span class="hint">Deteksi 640×640 per tile · kelas: bangunan · jalankan dari tombol HITUNG BANGUNAN.</span>');
}

/* ---------- pra-proses: bagi kanvas menjadi tile 640×640 (tumpang 128px) ---------- */
function aiStarts(len, T, ov){
  const step=T-ov, ss=[];
  for (let s=0; s<len-T; s+=step) ss.push(s);
  ss.push(Math.max(0, len-T));
  return [...new Set(ss)];
}
function aiTiles(canvas, ts){
  const W=canvas.width, H=canvas.height, T=640, ov=Math.max(32, Math.round(ts*0.2));
  const list=[];
  for (const sy of aiStarts(H, ts, ov)){
    for (const sx of aiStarts(W, ts, ov)){
      const sw=Math.min(ts,W-sx), sh=Math.min(ts,H-sy);
      if (sw>32 && sh>32) list.push({sx, sy, sw, sh});
    }
  }
  return list;
}
function aiTileTensor(canvas, t){
  const S=640;
  const r = (t.sw<S || t.sh<S) ? Math.min(S/t.sw, S/t.sh) : 1;
  const nw=Math.round(t.sw*r), nh=Math.round(t.sh*r);
  const dx=Math.floor((S-nw)/2), dy=Math.floor((S-nh)/2);
  const c=document.createElement('canvas'); c.width=S; c.height=S;
  const cx=c.getContext('2d', {willReadFrequently:true});
  cx.fillStyle='#565b63'; cx.fillRect(0,0,S,S);
  cx.drawImage(canvas, t.sx, t.sy, t.sw, t.sh, dx, dy, nw, nh);
  const d=cx.getImageData(0,0,S,S).data;
  const data=new Float32Array(3*S*S), P=S*S;
  for (let i=0,j=0;i<d.length;i+=4,j++){
    data[j]=d[i]/255; data[P+j]=d[i+1]/255; data[2*P+j]=d[i+2]/255;
  }
  return { data, r, dx, dy };
}

/* ---------- dekode keluaran YOLOv8 ---------- */
function aiSigmoid(x){ return 1/(1+Math.exp(-x)); }
function aiNms(boxes, scores, thr, polys){
  const order=scores.map((s,i)=>[s,i]).sort((a,b)=>b[0]-a[0]).map(p=>p[1]);
  const keep=[];
  while (order.length){
    const i=order.shift(); keep.push(i);
    for (let j=order.length-1;j>=0;j--){
      const k=order[j];
      const xx1=Math.max(boxes[i][0],boxes[k][0]), yy1=Math.max(boxes[i][1],boxes[k][1]);
      const xx2=Math.min(boxes[i][2],boxes[k][2]), yy2=Math.min(boxes[i][3],boxes[k][3]);
      const inter=Math.max(0,xx2-xx1)*Math.max(0,yy2-yy1);
      const a1=(boxes[i][2]-boxes[i][0])*(boxes[i][3]-boxes[i][1]);
      const a2=(boxes[k][2]-boxes[k][0])*(boxes[k][3]-boxes[k][1]);
      const iou=polys ? polyIoU(polys[i], polys[k]) : inter/(a1+a2-inter+1e-9);
      if (iou>thr) order.splice(j,1);
    }
  }
  return keep;
}
/* ---------- geometri OBB: kaliper putar + IoU poligon ---------- */
function aiConvexHull(pts){
  pts=[...pts].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const lower=[], upper=[];
  for (const p of pts){ while (lower.length>=2 && cross(lower[lower.length-2], lower[lower.length-1], p)<=0) lower.pop(); lower.push(p); }
  for (const p of [...pts].reverse()){ while (upper.length>=2 && cross(upper[upper.length-2], upper[upper.length-1], p)<=0) upper.pop(); upper.push(p); }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}
/* Kotak berorientasi berluas-minimum dari poligon — berputar mengikuti arah atap */
function aiMinAreaRect(pts){
  let hull; try { hull=aiConvexHull(pts); } catch(e){ return null; }
  if (!hull || hull.length<3) return null;
  let best=null;
  for (let i=0;i<hull.length;i++){
    const a=hull[i], b=hull[(i+1)%hull.length];
    const dx=b[0]-a[0], dy=b[1]-a[1], L=Math.hypot(dx,dy)||1;
    const ux=dx/L, uy=dy/L, vx=-uy, vy=ux;
    let minU=1e18,maxU=-1e18,minV=1e18,maxV=-1e18;
    for (const p of hull){
      const u=p[0]*ux+p[1]*uy, v=p[0]*vx+p[1]*vy;
      if (u<minU)minU=u; if (u>maxU)maxU=u; if (v<minV)minV=v; if (v>maxV)maxV=v;
    }
    const area=(maxU-minU)*(maxV-minV);
    if (!best || area<best.area) best={area, ux, uy, vx, vy, minU, maxU, minV, maxV};
  }
  if (!best) return null;
  const {ux,uy,vx,vy,minU,maxU,minV,maxV}=best;
  return [
    [minU*ux+minV*vx, minU*uy+minV*vy],
    [maxU*ux+minV*vx, maxU*uy+minV*vy],
    [maxU*ux+maxV*vx, maxU*uy+maxV*vy],
    [minU*ux+maxV*vx, minU*uy+maxV*vy]
  ];
}
function polyArea(p){ let s=0; for (let i=0;i<p.length;i++){ const j=(i+1)%p.length; s+=p[i][0]*p[j][1]-p[j][0]*p[i][1]; } return Math.abs(s)/2; }
function clipConvex(subject, clip){
  let out=subject;
  for (let i=0;i<clip.length;i++){
    const A=clip[i], B=clip[(i+1)%clip.length];
    const inp=out; out=[];
    for (let j=0;j<inp.length;j++){
      const P=inp[j], Q=inp[(j+1)%inp.length];
      const sP=(B[0]-A[0])*(P[1]-A[1])-(B[1]-A[1])*(P[0]-A[0]);
      const sQ=(B[0]-A[0])*(Q[1]-A[1])-(B[1]-A[1])*(Q[0]-A[0]);
      if (sP>=0) out.push(P);
      if ((sP>=0)!==(sQ>=0)){ const t=sP/(sP-sQ); out.push([P[0]+t*(Q[0]-P[0]), P[1]+t*(Q[1]-P[1])]); }
    }
    if (!out.length) break;
  }
  return out;
}
function polyIoU(p1,p2){ const inter=polyArea(clipConvex(p1,p2)); const uni=polyArea(p1)+polyArea(p2)-inter; return inter/(uni+1e-9); }
/* sudut kotak berputar dari cx,cy,w,h,angle (radian) — format keluaran YOLOv8-OBB */
function obbCorners(cx,cy,w,h,ang){
  const ct=Math.cos(ang), st=Math.sin(ang), dx=w/2, dy=h/2;
  return [[dx,dy],[dx,-dy],[-dx,-dy],[-dx,dy]].map(p=>[cx+p[0]*ct-p[1]*st, cy+p[0]*st+p[1]*ct]);
}
function aiDecodeTile(outs, conf){
  const t0=outs[AI.session.outputNames[0]];
  const dims=t0.dims;               // [1, C, 8400]
  const C=dims[1], N=dims[2];
  const d=t0.data;
  const protoOut=AI.session.outputNames[1] ? outs[AI.session.outputNames[1]] : null;
  const isObb = AI.mtype==='obb';
  const isSeg=!!protoOut && !isObb;
  const nc=isObb ? C-5 : (isSeg ? C-4-32 : C-4);
  const boxes=[], scores=[], cls=[], coefs=[];
  for (let a=0;a<N;a++){
    let best=-1, bestS=0;
    for (let c=0;c<nc;c++){
      const s=d[(4+c)*N+a];
      if (s>bestS){ bestS=s; best=c; }
    }
    if (bestS<conf) continue;
    const cx=d[a], cy=d[N+a], w=d[2*N+a], h=d[3*N+a];
    boxes.push([cx-w/2, cy-h/2, cx+w/2, cy+h/2]);
    scores.push(bestS); cls.push(best);
    if (isObb){
      // format OBB: 4 kotak + nc skor + 1 sudut (radian) — sudut di kanal terakhir
      coefs.push(obbCorners(cx, cy, w, h, d[(4+nc)*N+a]));
    } else if (isSeg){
      const cf=new Float32Array(32);
      for (let m=0;m<32;m++) cf[m]=d[(4+nc+m)*N+a];
      coefs.push(cf);
    }
  }
  const keep=isObb ? aiNms(boxes, scores, 0.45, coefs) : aiNms(boxes, scores, 0.45);
  return {
    boxes: keep.map(i=>boxes[i]),
    scores: keep.map(i=>scores[i]),
    cls: keep.map(i=>cls[i]),
    coefs: keep.map(i=>coefs[i]),
    proto: isSeg ? protoOut.data : null,
    protoDims: isSeg ? protoOut.dims : null,
    nc, obb: isObb
  };
}
/* decode mask → komponen → poligon (koordinat tile 640) */
/* isi lubang dalam mask (ala Mapflow: mask bersih, satu poligon utuh per
 * bangunan — bukan blob acak berlubang). BFS dari tepi grid pada piksel
 * latar; piksel latar yang tidak terjangkau dari tepi = lubang → diisi. */
function aiFillMaskHoles(mask, PN, PM){
  const cells=PN*PM, see=new Uint8Array(cells), q=[];
  for (let x=0;x<PN;x++){ q.push(x, (PM-1)*PN+x); }
  for (let y=0;y<PM;y++){ q.push(y*PN, y*PN+PN-1); }
  for (const s of q) if (!mask[s]) see[s]=1;
  let qi=0;
  while (qi<q.length){
    const cur=q[qi++], x=cur%PN, y=(cur-x)/PN;
    if (x>0 && !mask[cur-1] && !see[cur-1]){ see[cur-1]=1; q.push(cur-1); }
    if (x<PN-1 && !mask[cur+1] && !see[cur+1]){ see[cur+1]=1; q.push(cur+1); }
    if (y>0 && !mask[cur-PN] && !see[cur-PN]){ see[cur-PN]=1; q.push(cur-PN); }
    if (y<PM-1 && !mask[cur+PN] && !see[cur+PN]){ see[cur+PN]=1; q.push(cur+PN); }
  }
  for (let p=0;p<cells;p++) if (!mask[p] && !see[p]) mask[p]=1;
}

function aiTilePolygons(det, minPx=6, maxComp=6){
  if (det.obb) return det.coefs.map(c=>[c]); // OBB: 1 kotak berputar per deteksi
  if (!det.proto) return det.boxes.map(b=>[[b[0],b[1]],[b[2],b[1]],[b[2],b[3]],[b[0],b[3]]]); // tanpa seg: persegi dari bbox
  const [P, PC, PM, PN]=[det.protoDims[0], det.protoDims[1], det.protoDims[2], det.protoDims[3]];
  const cells=PM*PN;
  const out=[];
  for (let i=0;i<det.boxes.length;i++){
    const cf=det.coefs[i];
    const mask=new Float32Array(cells);
    for (let c=0;c<PC;c++){
      const w=cf[c]; if (w===0) continue;
      const base=c*cells;
      for (let p=0;p<cells;p++) mask[p]+=w*det.proto[base+p];
    }
    for (let p=0;p<cells;p++) mask[p]=aiSigmoid(mask[p])>0.5 ? 1 : 0;
    aiFillMaskHoles(mask, PN, PM);   // lubang interior → utuhkan poligon bangunan
    // labeling komponen (BFS 4-arah)
    const lab=new Int16Array(cells).fill(-1);
    const comps=[];
    for (let p=0;p<cells;p++){
      if (!mask[p] || lab[p]>=0) continue;
      const id=comps.length, q=[p]; lab[p]=id; let n=0, top=p;
      while (q.length){
        const cur=q.pop(); n++;
        if (cur<top) top=cur;
        const x=cur%PN, y=(cur-x)/PN;
        [[1,0],[0,1],[-1,0],[0,-1]].forEach(dd=>{
          const nx2=x+dd[0], ny2=y+dd[1];
          if (nx2>=0&&nx2<PN&&ny2>=0&&ny2<PM){
            const np=ny2*PN+nx2;
            if (mask[np] && lab[np]<0){ lab[np]=id; q.push(np); }
          }
        });
      }
      comps.push({id, n, start:top});
    }
    comps.sort((a,b)=>b.n-a.n);
    const polys=[];
    for (const comp of comps.slice(0, maxComp)){
      if (comp.n<minPx) break;
      const sx=comp.start%PN, sy=(comp.start-sx)/PN;
      const isComp=(x,y)=>{ const p=y*PN+x; return mask[p] && lab[p]===comp.id; };
      let pts=traceContour(isComp, PN, PM, sx, sy);
      pts=dpSimplify(pts, 1.6);
      if (pts.length>=4) polys.push(pts.map(pt=>[pt[0]*4, pt[1]*4])); // grid 160 → ruang 640
    }
    out.push(polys.length ? polys : [det.boxes[i]]);
  }
  return out;
}

/* ---------- koordinat → dunia nyata ---------- */
function aiTilePolyToCanvas(poly, t, prep){
  return poly.map(pt=>{
    const lx=pt[0], ly=pt[1];
    const mx=((lx-prep.dx)/prep.r)+t.sx, my=((ly-prep.dy)/prep.r)+t.sy;
    return [mx, my];
  });
}
async function aiRunTile(tensor){
  const tensorIn=new ort.Tensor('float32', tensor.data, [1,3,640,640]);
  const feeds={}; feeds[AI.inputName]=tensorIn;
  return await AI.session.run(feeds);
}

/* ---------- pipeline utama ---------- */
async function runAIDetection(){
  if (AI.busy) { toast('Deteksi AI masih berjalan — tunggu sebentar.', 'warn'); return; }
  // ketegasan zoom (ala Mapflow): di bawah z17 akurasi turun drastis
  if (state.dmode!=='image'){
    const z0=Math.round(map.getZoom());
    if (z0<17 && !confirm('Zoom '+z0+' terlalu kasar untuk mode AI (rekomendasi ≥ 18 — akurasi turun drastis di zoom rendah). Tetap lanjutkan?')) return;
  }
  AI.busy=true;
  const t0=Date.now();
  try{
    await ensureAIReady();
    let canvas, world, cap=null;
    if (state.dmode==='image'){
      if (!state.img) throw new Error('Unggah citra dahulu (mode deteksi citra).');
      const MAXW=2400;
      const sc=Math.min(1, MAXW/Math.max(state.img.w, state.img.h));
      canvas=document.createElement('canvas');
      canvas.width=Math.round(state.img.w*sc); canvas.height=Math.round(state.img.h*sc);
      canvas.getContext('2d').drawImage(state.img.img, 0, 0, canvas.width, canvas.height);
      const bb=state.img.overlay.getBounds();
      const mW=llToMerc(bb.getNorth(),bb.getWest()), mE=llToMerc(bb.getNorth(),bb.getEast());
      const mS=llToMerc(bb.getSouth(),bb.getWest());
      world={
        toLL:(x,y)=>{
          const u=x/sc, v=y/sc;
          const fx=u/Math.max(1,state.img.w), fy=v/Math.max(1,state.img.h);
          const mx=mW.x+fx*(mE.x-mW.x), my=mW.y-fy*(mW.y-mS.y);
          const ll=L.Projection.SphericalMercator.unproject(L.point(mx,my));
          return [ll.lat, ll.lng];
        },
        mpp:((mE.x-mW.x)/Math.max(1,state.img.w))/sc
      };
      if (!(world.mpp>0.005 && world.mpp<30)) world.mpp=null;
    } else {
      const z0=Math.round(map.getZoom());
      if (z0<16 && !confirm('Zoom saat ini '+z0+' (rekomendasi ≥ 18 untuk AI). Bangunan kecil bisa terlewat. Tetap lanjutkan?')) return;
      if (!state.boundaryRings && !confirm('Boundary belum di-set. Hitung bangunan AI pada seluruh area yang terlihat di layar?')) return;
      if (state.boundaryRings){
        const bb=boundaryBbox();
        const vb=map.getBounds();
        const inside=vb.getSouth()<=bb.s&&vb.getNorth()>=bb.n&&vb.getWest()<=bb.w&&vb.getEast()>=bb.e;
        if (!inside){
          map.fitBounds([[bb.s,bb.w],[bb.n,bb.e]], {padding:[30,30]});
          await tick(900);
        }
      }
      showProgress('AI: mengambil tile peta…');
      // model dilatih pada citra udara — pakai satelit Esri, bukan peta jalan
      if (state.base!=='sat'){
        state.base='sat';
        [baseOSM, baseEsri, baseCarto].forEach(l=>map.removeLayer(l));
        baseEsri.addTo(map);
        const rb=document.querySelector('input[name=base][value=sat]'); if (rb) rb.checked=true;
        toast('Mode AI otomatis memakai citra satelit Esri — model YOLOv8 dilatih pada citra udara, bukan peta jalan.', 'warn');
      }
      cap=await captureMapCanvas();
      canvas=cap.canvas;
      const lat0=map.getCenter().lat;
      world={
        toLL:(x,y)=>{ const p=L.point(cap.pnw.x+x/cap.scale, cap.pnw.y+y/cap.scale); const ll=map.unproject(p, cap.z); return [ll.lat, ll.lng]; },
        mpp: metersPerPixel(lat0, cap.z)/cap.scale,
        z: cap.z
      };
    }
    const sens=parseFloat($('sens').value);
    const conf=Math.max(0.15, Math.min(0.6, 0.55-0.04*sens));
    // ukuran tile adaptif: naikskala ke ~0.3 m/px (setara zoom 19) agar atap kecil tetap terbaca model
    const aiScale=Math.min(4, Math.max(1, (world.mpp||0.3)/0.3));
    let ts=Math.max(160, Math.round(640/aiScale));
    AI.mtype=(($('aiMType')||{}).value)||'auto';
    const aiBStyle=((document.querySelector('input[name=aiBStyle]:checked')||{}).value)||'poly';
    let tiles=aiTiles(canvas, ts);
    // pengaman area luas: batasi jumlah tile agar waktu tetap wajar
    if (tiles.length>24){
      ts=Math.max(320, Math.ceil(Math.sqrt(canvas.width*canvas.height/24)));
      tiles=aiTiles(canvas, ts);
      toast('Area deteksi besar — resolusi AI dikurangi (tile '+ts+' px) agar waktu tetap wajar. Untuk hasil terbaik, gunakan boundary yang lebih kecil.', 'warn');
    }
    const opts=optsFromUI();
    // per tile: inferensi → dekode → mask → poligon koordinat kanvas
    let cands=[], obbMode=false;
    for (let i=0;i<tiles.length;i++){
      setProgress('AI: menginferensi tile '+(i+1)+'/'+tiles.length+'…');
      await tick();
      const prep=aiTileTensor(canvas, tiles[i]);
      const outs=await aiRunTile(prep);
      const det=aiDecodeTile(outs, conf);
      if (det.obb) obbMode=true;
      if (!det.boxes.length) continue;
      const polyGroups=aiTilePolygons(det); // 1 grup per deteksi, koordinat tile-640
      for (let bi=0; bi<det.boxes.length; bi++){
        const raw=det.boxes[bi];
        const boxC=[ (raw[0]-prep.dx)/prep.r+tiles[i].sx, (raw[1]-prep.dy)/prep.r+tiles[i].sy,
                     (raw[2]-prep.dx)/prep.r+tiles[i].sx, (raw[3]-prep.dy)/prep.r+tiles[i].sy ];
        const polysC=(polyGroups[bi]||[]).map(poly=>aiTilePolyToCanvas(poly, tiles[i], prep));
        cands.push({ boxC, score:det.scores[bi], polysC });
      }
    }
    // NMS lintas-tile pada bbox koordinat kanvas (OBB: IoU poligon berputar)
    const keep=aiNms(cands.map(c=>c.boxC), cands.map(c=>c.score), 0.5, obbMode?cands.map(c=>c.polysC[0]):null);
    setProgress('AI: menyusun hasil…');
    const results=[];
    for (const i of keep){
      const a=cands[i];
      for (let pi=0; pi<a.polysC.length; pi++){
        let canvasPoly=a.polysC[pi];
        // gaya OBB: kotak berputar berluas-minimum dari mask (kaliper putar)
        if (!obbMode && aiBStyle==='obb'){
          const rc=aiMinAreaRect(canvasPoly);
          if (rc && rc.length===4) canvasPoly=rc;
        }
        const ringLL=canvasPoly.map(p=>world.toLL(p[0], p[1]));
        if (ringLL.length<4) continue;
        const luas=ringAreaM2(ringLL);
        if (!(luas>=opts.minM2 && luas<=opts.maxM2)) continue;
        const lat=ringLL.reduce((s,p)=>s+p[0],0)/ringLL.length;
        const lng=ringLL.reduce((s,p)=>s+p[1],0)/ringLL.length;
        if (!pointInBoundary(lat,lng)) continue;
        results.push(makeResult(ringLL, luas, 'AI — YOLOv8 (ONNX)', {conf:Math.round(a.score*100)}));
      }
      if (results.length>=1500) break;
    }
    const mpp=world.mpp;
    addResults(results, { sumber:'AI — YOLOv8 (ONNX, '+(AI.userBytes?'model pribadi':'bawaan INT8')+')', zoom:(world.z||'-'), mpp:mpp });
    const dt=((Date.now()-t0)/1000).toFixed(1);
    if (results.length) toast('AI selesai: '+results.length+' bangunan ('+keep.length+' deteksi mentah) dalam '+dt+' s.', 'ok');
    else {
      const zMsg=(world.z&&world.z<18)?' Zoom ≥18 disarankan untuk mode AI.':'';
      toast('Tidak ada bangunan lolos filter AI di area ini ('+keep.length+' deteksi mentah dari '+cands.length+' kandidat).'+zMsg+' Coba naikkan Sensitivitas, perbesar zoom, atau periksa batas luas min/maks.', 'warn');
    }
  }catch(err){
    console.error(err);
    toast('AI gagal: '+err.message, 'err');
    aiStatus('✖ '+esc(err.message));
  } finally {
    AI.busy=false;
    hideProgress();
  }
}

/* ---------- muat model sendiri (.onnx) ---------- */
$('btnAILoad').addEventListener('click', ()=>$('aiModelFile').click());
$('aiModelFile').addEventListener('change', async (ev)=>{
  const f=ev.target.files && ev.target.files[0];
  if (!f) return;
  try{
    if (f.size > 200*1024*1024) throw new Error('Model >200 MB terlalu besar untuk mode browser.');
    const buf=new Uint8Array(await f.arrayBuffer());
    if (!(buf[0]===0x08 || buf[0]===0x0a)) throw new Error('File bukan ONNX yang valid.');
    AI.userBytes=buf; AI.userName=f.name;
    await idbSet('user_model', {bytes:buf, name:f.name});
    if (AI.session){ try{ await AI.session.release(); }catch(e){} AI.session=null; }
    aiStatus('✔ Model pribadi dimuat: <b>'+esc(f.name)+'</b> ('+(f.size/1048576).toFixed(1)+' MB). Runtime akan dimuat ulang saat deteksi berikutnya.');
    toast('Model "'+f.name+'" siap dipakai. Jalankan HITUNG BANGUNAN.', 'ok');
  }catch(err){ toast('Gagal memuat model: '+err.message, 'err'); }
  ev.target.value='';
});
(async ()=>{
  try{
    const saved=await idbGet('user_model');
    if (saved && saved.bytes){
      AI.userBytes=saved.bytes; AI.userName=saved.name;
      aiStatus('Model pribadi tersimpan: <b>'+esc(saved.name)+'</b> — akan dipakai pada deteksi AI berikutnya. <a href="#" id="aiResetModel">pakai model bawaan lagi</a><br><span class="hint">Model bawaan: YOLOv8s-seg INT8 (11 MB).</span>');
      const rst=document.getElementById('aiResetModel');
      if (rst) rst.addEventListener('click', async (ev)=>{
        ev.preventDefault();
        await idbDel('user_model');
        AI.userBytes=null; AI.userName=null;
        if (AI.session){ try{ await AI.session.release(); }catch(e){} AI.session=null; }
        aiStatus('Kembali ke model bawaan YOLOv8s-seg INT8 (11 MB). Runtime dimuat ulang saat deteksi berikutnya.');
        toast('Model pribadi dihapus — model bawaan dipakai lagi.', 'ok');
      });
    }
  }catch(e){}
})();
if (window.__app) window.__app.AI = AI; // hook diagnostik konsol
