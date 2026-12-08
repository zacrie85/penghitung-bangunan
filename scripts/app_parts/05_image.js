/* ================= Deteksi dari peta saat ini ================= */
function tileUrlFor(base, z, x, y){
  if (base==='sat') return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+z+'/'+y+'/'+x;
  if (base==='carto') return 'https://basemaps.cartocdn.com/rastertiles/voyager/'+z+'/'+x+'/'+y+'.png';
  return 'https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png';
}
async function fetchTile(url){
  try{
    const r=await fetch(url, {mode:'cors'});
    if (!r.ok) throw new Error('http '+r.status);
    const blob=await r.blob();
    return await createImageBitmap(blob);
  }catch(e){
    return await new Promise((res,rej)=>{
      const im=new Image(); im.crossOrigin='anonymous';
      im.onload=()=>res(im); im.onerror=rej; im.src=url;
    });
  }
}
async function captureMapCanvas(){
  const z=Math.round(map.getZoom());
  const b=map.getBounds();
  const pnw=map.project(b.getNorthWest(), z), pse=map.project(b.getSouthEast(), z);
  const fullW=pse.x-pnw.x, fullH=pse.y-pnw.y;
  const scale=Math.min(1, 2200/Math.max(fullW, fullH));
  const w=Math.max(1,Math.ceil(fullW*scale)), h=Math.max(1,Math.ceil(fullH*scale));
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d', {willReadFrequently:true});
  ctx.fillStyle='#9aa3ad'; ctx.fillRect(0,0,w,h);
  const tx0=Math.floor(pnw.x/256), tx1=Math.floor((pse.x-1)/256);
  const ty0=Math.floor(pnw.y/256), ty1=Math.floor((pse.y-1)/256);
  let missing=0, total=0, captureCartoFallback=false;
  const jobs=[];
  for (let ty=ty0; ty<=ty1; ty++){
    for (let tx=tx0; tx<=tx1; tx++){
      const px=(tx*256-pnw.x)*scale, py=(ty*256-pnw.y)*scale, ts=256*scale;
      if (ty<0 || ty>=Math.pow(2,z)){ continue; }
      total++;
      const wx=((tx%Math.pow(2,z))+Math.pow(2,z))%Math.pow(2,z);
      jobs.push((async()=>{
        try {
          const bmp=await fetchTile(tileUrlFor(state.base, z, wx, ty));
          ctx.drawImage(bmp, px, py, ts, ts);
        } catch(e){
          // OSM resmi sering menolak aplikasi (403) — fallback tile CARTO (data OSM sama)
          if (state.base==='osm'){
            try {
              const bmp2=await fetchTile(tileUrlFor('carto', z, wx, ty));
              ctx.drawImage(bmp2, px, py, ts, ts);
              captureCartoFallback=true;
            } catch(e2){ missing++; }
          } else missing++;
        }
      })());
    }
  }
  await Promise.all(jobs);
  if (captureCartoFallback) toast('Tile OSM resmi ditolak (403) — deteksi otomatis memakai tile OSM via CARTO.', 'warn');
  return { canvas, ctx, scale, pnw, z, missing, total };
}
function optsFromUI(){
  const sens=parseFloat($('sens').value);
  return {
    sens: sens,
    win: 25,
    k: Math.round(30 - 2.4*sens),
    minM2: Math.max(1, parseFloat($('minM2').value)||15),
    maxM2: Math.max(20, parseFloat($('maxM2').value)||2000),
    maxDimM: 80
  };
}

/* ================= Sampel latihan (mesin gaya SCP) ================= */
const SMP_LABEL={light:'Atap Terang',dark:'Atap Gelap',non:'Bukan Bangunan'};
const SMP_DOT={light:{color:'#8a6d00',fill:'#ffd54f'},dark:{color:'#0b0f17',fill:'#4b5563'},non:{color:'#14532d',fill:'#16a34a'}};
function currentSamples(){ return state.dmode==='image' ? state.samples.image : state.samples.map; }
function updateSampleInfo(){
  const s=currentSamples();
  const nL=s.light.length, nD=s.dark.length, nN=s.non.length;
  const mode=state.dmode==='image'?'citra':'peta';
  const el=$('smpInfo');
  if (!nL && !nD && !nN){ el.textContent='Belum ada sampel ('+mode+') — mesin klasik dipakai.'; return; }
  let html='<b>Sampel ('+mode+'):</b> 🟡 terang '+nL+' · ⚫ gelap '+nD+' · 🟢 bukan '+nN;
  if ((nL||nD) && !nN) html+='<br>⚠ Tambahkan juga contoh <b>Bukan Bangunan</b> (tanah/jalan/rumput) agar lahan kosong tidak ikut terhitung!';
  if (!(nL||nD) && nN) html+='<br>⚠ Tambahkan contoh <b>atap</b> agar mesin tahu bangunan seperti apa yang dicari.';
  if ((nL||nD) && nN) html+='<br><span class="status-ok">✔ Mesin SCP siap — deteksi akan jauh lebih akurat.</span>';
  el.innerHTML=html;
}
async function getPatch7(latlng){
  // kembalikan ImageData 7x7 di sekitar titik (dari tile peta atau citra terunggah)
  if (state.dmode==='image'){
    if (!state.img) throw new Error('Unggah citra dahulu (mode deteksi citra).');
    const bb=state.img.overlay.getBounds();
    const mW=llToMerc(bb.getNorth(), bb.getWest()), mE=llToMerc(bb.getNorth(), bb.getEast());
    const mN=llToMerc(bb.getNorth(), bb.getWest()), mS=llToMerc(bb.getSouth(), bb.getWest());
    const m=llToMerc(latlng.lat, latlng.lng);
    const fx=(m.x-mW.x)/Math.max(1e-9,(mE.x-mW.x));
    const fy=(mN.y-m.y)/Math.max(1e-9,(mN.y-mS.y));
    const u=fx*state.img.w, v=fy*state.img.h;
    const cnv=document.createElement('canvas'); cnv.width=7; cnv.height=7;
    const cx=cnv.getContext('2d', {willReadFrequently:true});
    cx.drawImage(state.img.img, Math.round(u)-3, Math.round(v)-3, 7, 7, 0, 0, 7, 7);
    return cx.getImageData(0,0,7,7);
  }
  const z=Math.round(map.getZoom());
  const p=map.project(latlng, z);
  const tx=Math.floor(p.x/256), ty=Math.floor(p.y/256);
  const ox=Math.round(p.x-tx*256), oy=Math.round(p.y-ty*256);
  const key=state.base+'|'+z+'|'+tx+'|'+ty;
  if (!state._tileCache || state._tileCache.key!==key){
    const cnv=document.createElement('canvas'); cnv.width=768; cnv.height=768;
    const cx=cnv.getContext('2d', {willReadFrequently:true});
    cx.fillStyle='#9aa3ad'; cx.fillRect(0,0,768,768);
    const jobs=[];
    for (let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const nx=tx+dx, ny=ty+dy;
      if (ny<0 || ny>=Math.pow(2,z)) continue;
      const wx=((nx%Math.pow(2,z))+Math.pow(2,z))%Math.pow(2,z);
      jobs.push(fetchTile(tileUrlFor(state.base, z, wx, ny)).then(
        bmp=>cx.drawImage(bmp,(dx+1)*256,(dy+1)*256), ()=>{}
      ));
    }
    await Promise.all(jobs);
    state._tileCache={key, cnv};
  }
  const px=Math.max(0,Math.min(767,256+ox-3)), py=Math.max(0,Math.min(767,256+oy-3));
  return state._tileCache.cnv.getContext('2d', {willReadFrequently:true}).getImageData(px,py,7,7);
}
async function addSampleClick(tool, latlng){
  const cls= tool==='smpL' ? 'light' : (tool==='smpD' ? 'dark' : 'non');
  try{
    const id7=await getPatch7(latlng);
    const px=[];
    for (let i=0;i<49;i++) px.push([id7.data[i*4], id7.data[i*4+1], id7.data[i*4+2]]);
    const bucket=currentSamples();
    const dot=L.circleMarker(latlng, {radius:5, weight:2, color:SMP_DOT[cls].color, fillColor:SMP_DOT[cls].fill, fillOpacity:0.95}).addTo(state.layerSamples);
    bucket[cls].push({px, at:[latlng.lat, latlng.lng], dot});
    updateSampleInfo();
    toast('Sampel "'+SMP_LABEL[cls]+'" ditambahkan ('+bucket[cls].length+'). Lanjutkan klik contoh lain, atau klik tombolnya lagi untuk selesai.', 'ok');
  }catch(err){
    toast('Gagal mengambil sampel: '+err.message, 'err');
    if (state.tool) setTool(state.tool); // matikan mode
  }
}
function clearSamplesCurrentMode(){
  const mode=state.dmode==='image'?'image':'map';
  const bucket=state.samples[mode];
  ['light','dark','non'].forEach(cls=>{
    bucket[cls].forEach(s=>{ if (s.dot) state.layerSamples.removeLayer(s.dot); });
    bucket[cls]=[];
  });
  updateSampleInfo();
  toast('Sampel mode '+(mode==='image'?'citra':'peta')+' dihapus.');
}
$('btnSmpL').addEventListener('click', ()=>setTool('smpL'));
$('btnSmpD').addEventListener('click', ()=>setTool('smpD'));
$('btnSmpN').addEventListener('click', ()=>setTool('smpN'));
$('btnSmpClear').addEventListener('click', clearSamplesCurrentMode);
async function runDetectionFromMap(){
  const z0=Math.round(map.getZoom());
  if (z0<17 && !confirm('Zoom '+z0+' terlalu kasar — akurasi turun drastis di zoom rendah (berlaku juga untuk Mapflow). Rekomendasi: zoom 18. Tetap lanjutkan?')) return;
  if (!state.boundaryRings && !confirm('Boundary belum di-set. Hitung bangunan pada seluruh area yang terlihat di layar?')) return;
  // pastikan boundary berada dalam tampilan sebelum mengambil tile
  if (state.boundaryRings){
    const bb=boundaryBbox();
    const vb=map.getBounds();
    const inside = vb.getSouth()<=bb.s && vb.getNorth()>=bb.n && vb.getWest()<=bb.w && vb.getEast()>=bb.e;
    if (!inside){
      map.fitBounds([[bb.s,bb.w],[bb.n,bb.e]], {padding:[30,30]});
      const zz=Math.round(map.getZoom());
      if (zz<16) map.setZoom(16);
      await tick(900);
      if (Math.round(map.getZoom())<18 && !confirm('Zoom akhir '+Math.round(map.getZoom())+' (rekomendasi ≥ 18). Lanjutkan deteksi?')) return;
    }
  }
  showProgress('Memuat tile peta…');
  try{
    const z=Math.round(map.getZoom());
    const cap=await captureMapCanvas();
    if (cap.missing>0) toast(cap.missing+' tile gagal dimuat — hasil bisa kurang akurat.', 'err');
    const lat0=map.getCenter().lat;
    const mpp=metersPerPixel(lat0, z)/cap.scale;
    setProgress('Menganalisis citra (terang & gelap)…');
    await tick();
    const imgData=cap.ctx.getImageData(0,0,cap.canvas.width,cap.canvas.height);
    const pxLL=(x,y)=>{
      const lp=L.point(cap.pnw.x + x/cap.scale, cap.pnw.y + y/cap.scale);
      const ll=map.unproject(lp, z);
      return [ll.lat, ll.lng];
    };
    const llPx=(lat,lng)=>{
      const lp=map.project(L.latLng(lat,lng), z);
      return [(lp.x-cap.pnw.x)*cap.scale, (lp.y-cap.pnw.y)*cap.scale];
    };
    const bpx = state.boundaryRings ? state.boundaryRings.map(r=>r.map(p=>llPx(p[0],p[1]))) : null;
    setProgress('Mendeteksi bangunan (mesin v2 — verifikasi bentuk & sampel SCP)…');
    await tick(30);
    const comps=detectBuildingsInCanvas(imgData, mpp, optsFromUI(), bpx, currentSamples());
    setProgress('Menyusun hasil…');
    await tick();
    const list=comps.map(c=>{
      const polyLL=c.polyPx.map(p=>pxLL(p[0],p[1]));
      return makeResult(polyLL, c.n*mpp*mpp, currentBaseName()+' (deteksi citra)', {atap:c.atap, conf:c.conf, shape:c.shape, iou:c.shapeIoU});
    });
    addResults(list, { sumber:'Deteksi citra — '+currentBaseName(), zoom:z, mpp:mpp });
  }catch(err){
    console.error(err);
    toast('Deteksi gagal: '+err.message, 'err');
  }finally{
    hideProgress();
  }
}

/* ================= Citra terunggah + georeferensi ================= */
$('btnImportImg').addEventListener('click', ()=> $('fileImage').click());
$('fileImage').addEventListener('change', async (e)=>{
  const f=e.target.files[0]; e.target.value='';
  if (!f) return;
  try{
    const url=await new Promise((res,rej)=>{
      const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(f);
    });
    const img=await new Promise((res,rej)=>{ const im=new Image(); im.onload=()=>res(im); im.onerror=rej; im.src=url; });
    removeImageOverlay();
    // tempatkan menutupi ~80% tampilan peta (belum tergeoreferensi)
    const b=map.getBounds().pad(-0.12);
    const overlay=L.imageOverlay(url, [[b.getSouth(),b.getWest()],[b.getNorth(),b.getEast()]], {opacity:0.85}).addTo(map);
    state.img={ img, w:img.naturalWidth, h:img.naturalHeight, overlay, url };
    state.geo=null; state.geoPick={A:null,B:null};
    $('latA').value=''; $('lngA').value=''; $('latB').value=''; $('lngB').value='';
    $('imgPanel').classList.remove('hidden');
    $('btnRemoveImg').classList.remove('hidden');
    $('imgInfo').innerHTML='<b>Citra terunggah:</b> '+esc(f.name)+' ('+img.naturalWidth+'×'+img.naturalHeight+' px). Belum tergeoreferensi — lakukan georeferensi di bawah agar koordinat &amp; ekspor akurat.';
    toast('Citra dimuat. Lakukan georeferensi 2 titik agar koordinat akurat.');
  }catch(err){
    toast('Gagal memuat citra: '+err.message, 'err');
  }
});
function removeImageOverlay(){
  if (state.img && state.img.overlay){ map.removeLayer(state.img.overlay); }
  state.img=null; state.geo=null; state.geoPick={A:null,B:null};
  $('imgPanel').classList.add('hidden');
  $('btnRemoveImg').classList.add('hidden');
}
$('btnRemoveImg').addEventListener('click', removeImageOverlay);
$('btnPickA').addEventListener('click', ()=>setTool('pickA'));
$('btnPickB').addEventListener('click', ()=>setTool('pickB'));
function pickImagePoint(which, latlng){
  if (!state.img){ toast('Unggah citra terlebih dahulu.', 'err'); return; }
  // konversi latlng -> piksel citra berdasarkan penempatan overlay saat ini (proyeksi mercator)
  const bb=state.img.overlay.getBounds();
  const mW=llToMerc(bb.getNorth(), bb.getWest()), mE=llToMerc(bb.getNorth(), bb.getEast());
  const mN=llToMerc(bb.getNorth(), bb.getWest()), mS=llToMerc(bb.getSouth(), bb.getWest());
  const m=llToMerc(latlng.lat, latlng.lng);
  const fx=(m.x-mW.x)/Math.max(1e-9,(mE.x-mW.x));
  const fy=(mN.y-m.y)/Math.max(1e-9,(mN.y-mS.y));
  const u=fx*state.img.w, v=fy*state.img.h;
  state.geoPick[which]={ u, v };
  if (which==='A'){ $('btnPickA').classList.remove('active'); }
  else { $('btnPickB').classList.remove('active'); }
  state.tool=null;
  document.getElementById('map').style.cursor='';
  toast('Titik '+which+' dipilih pada citra ('+Math.round(u)+', '+Math.round(v)+'). Isi koordinat aslinya, lalu titik yang lain.');
}
$('btnApplyGeo').addEventListener('click', ()=>{
  if (!state.img){ toast('Unggah citra terlebih dahulu.', 'err'); return; }
  const A=state.geoPick.A, B=state.geoPick.B;
  if (!A || !B){ toast('Pilih titik A dan B pada citra dahulu (klik "Klik di peta").', 'err'); return; }
  const aLat=parseFloat($('latA').value), aLng=parseFloat($('lngA').value);
  const bLat=parseFloat($('latB').value), bLng=parseFloat($('lngB').value);
  if (![aLat,aLng,bLat,bLng].every(Number.isFinite)){
    toast('Isi koordinat latitude & longitude titik A dan B.', 'err'); return;
  }
  const am=llToMerc(aLat,aLng), bm=llToMerc(bLat,bLng);
  const du=B.u-A.u, dv=B.v-A.v;
  if (Math.hypot(du,dv) < 10){ toast('Titik A dan B terlalu berdekatan pada citra — pilih dua titik yang berjauhan.', 'err'); return; }
  const wr=bm.x-am.x, wi=bm.y-am.y;
  const den=du*du+dv*dv;
  // r = (dMerc) / (du - i*dv)  =>  merc = r*(u - i*v) + t
  const rr=(wr*du - wi*dv)/den, ri=(wr*dv + wi*du)/den;
  const tx=am.x - (rr*A.u + ri*A.v);
  const ty=am.y - (ri*A.u - rr*A.v);
  const lat0=(aLat+bLat)/2;
  const mppGround=Math.hypot(rr,ri)*Math.cos(lat0*Math.PI/180);
  if (!(mppGround>0.005 && mppGround<30)){ toast('Resolusi hasil georeferensi tidak masuk akal ('+mppGround.toFixed(3)+' m/px). Periksa koordinat titik A/B.', 'err'); return; }
  state.geo={ rr, ri, tx, ty, W:state.img.w, H:state.img.h, mpp:mppGround };
  // posisikan ulang overlay sesuai transformasi
  const corners=[[0,0],[state.img.w,0],[0,state.img.h],[state.img.w,state.img.h]].map(p=>geoPxToLL(p[0],p[1]));
  const lls=corners.map(c=>L.latLng(c[0],c[1]));
  state.img.overlay.setBounds(L.latLngBounds(lls));
  const rotDeg=Math.atan2(ri,rr)*180/Math.PI;
  $('imgInfo').innerHTML='<b>Citra tergeoreferensi ✔</b> — resolusi ±'+mppGround.toFixed(2)+' m/px'+(Math.abs(rotDeg)>2 ? ' (perhatian: rotasi '+rotDeg.toFixed(1)+'°, tampilan overlay tidak mengikuti rotasi)' : '')+'. Sekarang bisa menjalankan deteksi &amp; ekspor.';
  toast('Georeferensi diterapkan (±'+mppGround.toFixed(2)+' m/px).', 'ok');
});
function geoPxToLL(u, v){
  const g=state.geo;
  const mx=g.rr*u + g.ri*v + g.tx;
  const my=g.ri*u - g.rr*v + g.ty;
  const ll=mercToLL(mx,my);
  return [ll.lat, ll.lng];
}
function geoLLToPx(lat, lng){
  const g=state.geo;
  const m=llToMerc(lat,lng);
  const dx=m.x-g.tx, dy=m.y-g.ty;
  const den=g.rr*g.rr+g.ri*g.ri;
  const u=( g.rr*dx + g.ri*dy)/den;
  const v=(-g.ri*dx + g.rr*dy)/den;
  return [u,v];
}
async function runDetectionFromImage(){
  if (!state.img){ toast('Unggah citra dahulu (Impor Citra).', 'err'); return; }
  if (!state.geo){ toast('Lakukan georeferensi 2 titik dahulu agar koordinat akurat.', 'err'); return; }
  showProgress('Menyiapkan citra…');
  try{
    const img=state.img.img;
    const scale=Math.min(1, 4096/Math.max(img.naturalWidth, img.naturalHeight));
    const w=Math.round(img.naturalWidth*scale), h=Math.round(img.naturalHeight*scale);
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d', {willReadFrequently:true});
    ctx.drawImage(img, 0, 0, w, h);
    const kScale=state.img.w/w; // piksel analisis -> piksel citra asli
    const mpp=state.geo.mpp*kScale;
    setProgress('Menganalisis citra (terang & gelap)…');
    await tick();
    const imgData=ctx.getImageData(0,0,w,h);
    const pxLL=(x,y)=>geoPxToLL(x*kScale, y*kScale);
    const bpx = state.boundaryRings ? state.boundaryRings.map(r=>r.map(p=>geoLLToPx(p[0],p[1]).map(c=>c/kScale))) : null;
    setProgress('Mendeteksi bangunan (mesin v2 — verifikasi bentuk & sampel SCP)…');
    await tick(30);
    const comps=detectBuildingsInCanvas(imgData, mpp, optsFromUI(), bpx, currentSamples());
    setProgress('Menyusun hasil…');
    await tick();
    const list=comps.map(c=>{
      const polyLL=c.polyPx.map(p=>pxLL(p[0],p[1]));
      return makeResult(polyLL, c.n*mpp*mpp, 'Citra terunggah', {atap:c.atap, conf:c.conf, shape:c.shape, iou:c.shapeIoU});
    });
    addResults(list, { sumber:'Deteksi citra terunggah (±'+mpp.toFixed(2)+' m/px)', zoom:'-', mpp:mpp });
  }catch(err){
    console.error(err);
    toast('Deteksi gagal: '+err.message, 'err');
  }finally{
    hideProgress();
  }
}
