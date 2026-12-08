/* ================= Boundary ================= */
const BND_STYLE = { color:'#c026d3', weight:2.5, fillColor:'#c026d3', fillOpacity:0.10, dashArray:null };

function clearDraw(){
  if (state.drawPreview){ map.removeLayer(state.drawPreview); state.drawPreview=null; }
  state.drawVertices.forEach(v=>map.removeLayer(v)); state.drawVertices=[];
  state.drawPts=[];
}
function setTool(t){
  state.tool = (state.tool===t) ? null : t;
  const draw = state.tool==='draw';
  $('btnDrawB').classList.toggle('active', draw);
  $('btnPickA').classList.toggle('active', state.tool==='pickA');
  $('btnPickB').classList.toggle('active', state.tool==='pickB');
  $('btnSmpL').classList.toggle('active', state.tool==='smpL');
  $('btnSmpD').classList.toggle('active', state.tool==='smpD');
  $('btnSmpN').classList.toggle('active', state.tool==='smpN');
  $('drawTools').classList.toggle('hidden', !draw);
  document.getElementById('map').style.cursor = state.tool ? 'crosshair' : '';
  if (draw) clearDraw();
  if (!state.tool) return;
  const tips = {
    draw: 'Klik pada peta untuk menambah titik boundary (minimal 3 titik), lalu klik ✅ Selesai.',
    pickA: 'Klik lokasi TITIK A pada citra di peta (pilih titik yang jelas, mis. sudut persimpangan).',
    pickB: 'Klik lokasi TITIK B pada citra di peta (pilih titik yang berjauhan dari A, mis. sudut lain).',
    smpL: 'Mode sampel ATAP TERANG aktif — klik 2–5 contoh atap terang di peta/citra. Klik tombol lagi untuk selesai.',
    smpD: 'Mode sampel ATAP GELAP aktif — klik 2–5 contoh atap gelap. Klik tombol lagi untuk selesai.',
    smpN: 'Mode sampel BUKAN BANGUNAN aktif — klik contoh tanah, jalan, rumput, atau pohon (2–5 titik).'
  };
  toast(tips[t]);
}
$('btnDrawB').addEventListener('click', ()=>setTool('draw'));
$('btnCancelDraw').addEventListener('click', ()=>{
  clearDraw();
  if (state.tool==='draw') setTool('draw'); // toggle mode off
});
$('btnUndoPt').addEventListener('click', ()=>{
  state.drawPts.pop(); redrawDraw();
});
$('btnFinishB').addEventListener('click', finishDraw);

function redrawDraw(){
  if (state.drawPreview){ map.removeLayer(state.drawPreview); state.drawPreview=null; }
  state.drawVertices.forEach(v=>map.removeLayer(v)); state.drawVertices=[];
  state.drawPts.forEach(p=>{
    state.drawVertices.push(L.circleMarker(p, {radius:4, color:'#c026d3', weight:2, fillOpacity:1}).addTo(map));
  });
  if (state.drawPts.length>=2){
    state.drawPreview = L.polyline(state.drawPts.concat([state.drawPts[0]]), {color:'#c026d3', weight:2, dashArray:'6 6'}).addTo(map);
  }
}
function finishDraw(){
  if (state.drawPts.length<3){ toast('Minimal 3 titik untuk boundary. Klik peta untuk menambah titik.', 'err'); return; }
  const ring = state.drawPts.map(p=>[p.lat, p.lng]);
  clearDraw();
  setTool('draw'); // toggles off
  setBoundaryRings([ring], true);
}
map.on('click', (e)=>{
  if (state.tool==='draw'){
    state.drawPts.push(e.latlng); redrawDraw();
  } else if (state.tool==='pickA' || state.tool==='pickB'){
    pickImagePoint(state.tool==='pickA' ? 'A' : 'B', e.latlng);
  } else if (state.tool==='smpL' || state.tool==='smpD' || state.tool==='smpN'){
    addSampleClick(state.tool, e.latlng);
  }
});

function setBoundaryRings(rings, fit){
  if (state.boundaryLayer){ map.removeLayer(state.boundaryLayer); state.boundaryLayer=null; }
  state.boundaryRings = rings;
  state.boundaryLayer = L.layerGroup();
  rings.forEach(ring=>{
    L.polygon(ring, {...BND_STYLE, interactive:false}).addTo(state.boundaryLayer);
  });
  state.boundaryLayer.addTo(map);
  let luas=0;
  rings.forEach(r=>luas+=ringAreaM2(r));
  const info=$('bInfo');
  if (luas >= 1e6) info.innerHTML='<b>Boundary aktif</b> — '+rings.length+' area · '+num(luas/1e6,2)+' km²';
  else info.innerHTML='<b>Boundary aktif</b> — '+rings.length+' area · '+num(luas,0)+' m²';
  $('btnFitB').disabled=false;
  if (fit){
    const b=boundaryBbox();
    map.fitBounds([[b.s,b.w],[b.n,b.e]], {padding:[20,20]});
  }
}
function clearBoundary(){
  if (state.boundaryLayer){ map.removeLayer(state.boundaryLayer); state.boundaryLayer=null; }
  state.boundaryRings=null;
  $('bInfo').textContent='Boundary belum ada. Impor file KMZ/KML atau gambar manual di peta.';
  $('btnFitB').disabled=true;
}
$('btnClearB').addEventListener('click', clearBoundary);

/* ---- Impor KMZ / KML ---- */
$('btnImportB').addEventListener('click', ()=> $('fileBoundary').click());
$('fileBoundary').addEventListener('change', async (e)=>{
  const f=e.target.files[0]; e.target.value='';
  if (!f) return;
  try{
    const rings = await parseBoundaryFile(f);
    if (!rings.length){ toast('Tidak ditemukan poligon di file tersebut.', 'err'); return; }
    setBoundaryRings(rings, true);
    toast('Boundary dimuat: '+rings.length+' area (koordinat mengikuti file, akurat di peta).', 'ok');
  }catch(err){
    console.error(err);
    toast('Gagal membaca file: '+err.message, 'err');
  }
});
async function parseBoundaryFile(file){
  let kmlText;
  const name=file.name.toLowerCase();
  if (name.endsWith('.kmz')){
    if (typeof JSZip === 'undefined') throw new Error('JSZip belum termuat — butuh internet saat pertama kali membuka aplikasi.');
    const zip=await JSZip.loadAsync(file);
    const entries=[];
    zip.forEach((path, entry)=>{ if (path.toLowerCase().endsWith('.kml') && !entry.dir) entries.push(entry); });
    if (!entries.length) throw new Error('Tidak ada file .kml di dalam KMZ.');
    kmlText = await entries[0].async('string');
  } else {
    kmlText = await file.text();
  }
  return parseKMLRings(kmlText);
}
function parseKMLRings(kmlText){
  const doc=new DOMParser().parseFromString(kmlText, 'text/xml');
  const rings=[];
  const getNums=(s)=>{
    const out=[];
    String(s).trim().split(/\s+/).forEach(tok=>{
      const p=tok.split(',');
      if (p.length>=2){
        const lng=parseFloat(p[0]), lat=parseFloat(p[1]);
        if (isFinite(lat)&&isFinite(lng)) out.push([lat,lng]);
      }
    });
    return out;
  };
  // Polygon: outerBoundaryIs + innerBoundaryIs (ring dalam diabaikan untuk boundary)
  const polys=Array.from(doc.getElementsByTagName('Polygon'));
  polys.forEach(poly=>{
    const outers=poly.getElementsByTagName('outerBoundaryIs');
    let ring=null;
    if (outers.length){
      const c=outers[0].getElementsByTagName('coordinates');
      if (c.length) ring=getNums(c[0].textContent);
    } else {
      const c=poly.getElementsByTagName('coordinates');
      if (c.length) ring=getNums(c[0].textContent);
    }
    if (ring && ring.length>=3){
      if (ring.length>=4 && ring[0][0]===ring[ring.length-1][0] && ring[0][1]===ring[ring.length-1][1]) ring.pop();
      rings.push(ring);
    }
  });
  // LineString tertutup / tugas boundary berupa garis → dianggap ring
  Array.from(doc.getElementsByTagName('LineString')).forEach(ls=>{
    const c=ls.getElementsByTagName('coordinates');
    if (!c.length) return;
    const ring=getNums(c[0].textContent);
    if (ring && ring.length>=3){
      if (ring.length>=4 && ring[0][0]===ring[ring.length-1][0] && ring[0][1]===ring[ring.length-1][1]) ring.pop();
      rings.push(ring);
    }
  });
  // LinearRing langsung (tanpa Polygon wrapper)
  if (!rings.length){
    Array.from(doc.getElementsByTagName('LinearRing')).forEach(lr=>{
      const c=lr.getElementsByTagName('coordinates');
      if (!c.length) return;
      const ring=getNums(c[0].textContent);
      if (ring && ring.length>=3) rings.push(ring);
    });
  }
  return rings;
}
