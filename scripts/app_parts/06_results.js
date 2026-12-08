/* ================= Hasil ================= */
function polyDimsM(polyLL){
  if (!polyLL.length) return { panjang:0, lebar:0 };
  const lat0=polyLL.reduce((s,p)=>s+p[0],0)/polyLL.length;
  const kx=111320*Math.cos(lat0*Math.PI/180), ky=110574;
  let n=-1e12,s=1e12,w=1e12,e=-1e12;
  polyLL.forEach(p=>{ const x=p[1]*kx, y=p[0]*ky; n=Math.max(n,y); s=Math.min(s,y); w=Math.min(w,x); e=Math.max(e,x); });
  return { panjang:e-w, lebar:n-s };
}
function makeResult(polyLL, luasM2, sumber, extra){
  const dims=polyDimsM(polyLL);
  let lat=0, lng=0;
  polyLL.forEach(p=>{ lat+=p[0]; lng+=p[1]; });
  lat/=polyLL.length; lng/=polyLL.length;
  const r={
    poly: polyLL,
    centroid: [lat, lng],
    luas: luasM2,
    panjang: dims.panjang,
    lebar: dims.lebar,
    keliling: ringPerimeterM(polyLL),
    sumber: sumber || '-'
  };
  if (extra){ r.atap=extra.atap; r.conf=extra.conf; r.shape=extra.shape; r.shapeIoU=extra.iou; }
  return r;
}
function makeResultMulti(outer, holes, sumber){
  const luas=ringAreaM2(outer) - holes.reduce((s,h)=>s+ringAreaM2(h),0);
  const res=makeResult(outer, luas, sumber);
  res.holes=holes;
  return res;
}
function addResults(list, meta){
  // urutkan utara→selatan lalu barat→timur (urutan pembacaan)
  list.sort((a,b)=> b.centroid[0]-a.centroid[0] || a.centroid[1]-b.centroid[1]);
  state.results=list;
  state.lastRunMeta=meta;
  renderResults();
}
function renderResults(){
  state.layerResults.clearLayers();
  const showNum=$('showNum').checked;
  state.results.forEach((r, idx)=>{
    r.num=idx+1;
    const layers=[r.poly].concat(r.holes||[]);
    const poly=L.polygon(layers, {
      color:'#00e5ff', weight:1.6, fillColor:'#00e5ff', fillOpacity:0.14
    }).bindTooltip('<b>Bangunan #'+r.num+'</b><br>Luas ±'+num(r.luas,1)+' m²<br>Panjang × Lebar ±'+num(r.panjang,1)+' × '+num(r.lebar,1)+' m'+
      (r.atap? '<br>Atap: '+r.atap+' · Keyakinan: '+(r.conf!=null?r.conf+'%':'-') : '')+
      (r.shape? '<br>Bentuk: '+r.shape+' (IoU '+Math.round((r.shapeIoU||0)*100)+'%)' : ''), {direction:'top', offset:[0,-8]});
    poly.addTo(state.layerResults);
    if (showNum){
      const bb=ringBbox(r.poly);
      L.marker([bb.n, (bb.w+bb.e)/2], {
        interactive:false,
        icon:L.divIcon({ className:'', html:'<div class="bnum-badge">'+r.num+'</div>', iconSize:[24,15], iconAnchor:[12,15] })
      }).addTo(state.layerResults);
    }
  });
  const totalLuas=state.results.reduce((s,r)=>s+r.luas,0);
  const rata=state.results.length? totalLuas/state.results.length : 0;
  const nT=state.results.filter(r=>r.atap==='Terang').length;
  const nG=state.results.filter(r=>r.atap==='Gelap').length;
  const nS=state.results.filter(r=>r.atap==='Sedang').length;
  const withConf=state.results.filter(r=>r.conf!=null);
  const rataConf=withConf.length? withConf.reduce((s,r)=>s+r.conf,0)/withConf.length : null;
  const meta=state.lastRunMeta||{};
  $('statsBox').innerHTML = state.results.length
    ? '<table>'+
      '<tr><td>Jumlah bangunan</td><td>'+state.results.length+'</td></tr>'+
      '<tr><td>Atap terang / gelap / sedang</td><td>'+nT+' / '+nG+' / '+nS+'</td></tr>'+
      (rataConf!=null? '<tr><td>Keyakinan rata-rata</td><td>'+Math.round(rataConf)+'%</td></tr>' : '')+
      '<tr><td>Total luas atap</td><td>'+num(totalLuas,0)+' m²</td></tr>'+
      '<tr><td>Rata-rata luas</td><td>'+num(rata,1)+' m²</td></tr>'+
      '<tr><td>Sumber</td><td>'+esc(meta.sumber||'-')+'</td></tr>'+
      '<tr><td>Zoom / resolusi</td><td>'+(meta.zoom==='-' ? (meta.mpp?('±'+meta.mpp.toFixed(2)+' m/px'):'-') : ('Z'+meta.zoom+(meta.mpp?(' · ±'+meta.mpp.toFixed(2)+' m/px'):'')))+'</td></tr>'+
      '<tr><td>Waktu</td><td>'+nowStr()+'</td></tr>'+
      '</table>'
    : '<span class="status-warn">Tidak ada bangunan terdeteksi. Perbesar zoom (≥18), periksa boundary, naikkan sensitivitas, atau tambahkan sampel latihan.</span>';
  $('chipCount').textContent=state.results.length+' bangunan';
}
function clearResults(){
  state.results=[]; state.lastRunMeta=null;
  state.layerResults.clearLayers();
  renderResults();
  $('statsBox').textContent='Belum ada hasil. Klik HITUNG BANGUNAN terlebih dahulu.';
}
$('btnClearR').addEventListener('click', clearResults);
$('showNum').addEventListener('change', ()=>{ if (state.results.length) renderResults(); });

/* Tombol HITUNG utama */
$('btnRun').addEventListener('click', async ()=>{
  if (state.dmode==='osm') return runOSM();
  if (state.dmode==='ai') return runAIDetection();
  if (state.dmode==='image') return runDetectionFromImage();
  return runDetectionFromMap();
});

/* ================= Data bangunan OSM (Overpass) ================= */
async function runOSM(){
  showProgress('Mengambil data bangunan OSM…');
  try{
    const bb=state.boundaryRings ? (b=>({s:b.s,w:b.w,n:b.n,e:b.e}))(boundaryBbox())
      : (b=>({s:b.getSouth(),w:b.getWest(),n:b.getNorth(),e:b.getEast()}))(map.getBounds());
    const pad=0.0;
    const q='[out:json][timeout:120];(way["building"]('+(bb.s+pad)+','+(bb.w+pad)+','+(bb.n-pad)+','+(bb.e-pad)+');relation["building"]('+bb.s+','+bb.w+','+bb.n+','+bb.e+'););out geom;';
    const eps=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.private.coffee/api/interpreter'];
    let json=null, lastErr=null;
    for (const ep of eps){
      try{
        const r=await fetch(ep, {method:'POST', body:'data='+encodeURIComponent(q), headers:{'Content-Type':'application/x-www-form-urlencoded'}});
        if (r.ok){ json=await r.json(); break; }
        lastErr=new Error('HTTP '+r.status+' pada '+ep);
      }catch(e){ lastErr=e; }
    }
    if (!json){ toast('Gagal mengambil data OSM (jaringan/endpoint Overpass sedang bermasalah). Coba deteksi citra, atau ulangi nanti. '+(lastErr?lastErr.message:''), 'err'); return; }
    setProgress('Memproses geometri OSM…');
    await tick();
    const list=[];
    (json.elements||[]).forEach(el=>{
      if (el.type==='way' && Array.isArray(el.geometry)){
        const ring=el.geometry.map(g=>[g.lat,g.lon]);
        if (ring.length>=4){
          const r=makeResultMulti(ring, [], 'Data OSM (Overpass)');
          if (r.luas>=1 && pointInBoundary(r.centroid[0], r.centroid[1])) list.push(r);
        }
      } else if (el.type==='relation' && Array.isArray(el.members)){
        const outers=[], inners=[];
        el.members.forEach(m=>{
          if (m.type==='way' && Array.isArray(m.geometry)){
            const ring=m.geometry.map(g=>[g.lat,g.lon]);
            if (ring.length>=4) (m.role==='inner'?inners:outers).push(ring);
          }
        });
        outers.forEach(o=>{
          const holes=inners.filter(h=>pointInRing(h[0][0], h[0][1], o));
          const r=makeResultMulti(o, holes, 'Data OSM (Overpass)');
          if (r.luas>=1 && pointInBoundary(r.centroid[0], r.centroid[1])) list.push(r);
        });
      }
    });
    addResults(list, { sumber:'Data bangunan OSM resmi (Overpass)', zoom:'-', mpp:null });
    toast(list.length+' bangunan OSM dimuat dalam area.', 'ok');
  }catch(err){
    console.error(err);
    toast('Gagal mengambil data OSM: '+err.message, 'err');
  }finally{
    hideProgress();
  }
}

/* ================= Ekspor ================= */
function pad3(n){ return String(n).padStart(3,'0'); }
function kmlRing(ring){
  const r=ring.slice();
  if (r.length>=2 && (r[0][0]!==r[r.length-1][0] || r[0][1]!==r[r.length-1][1])) r.push(r[0]);
  return r.map(p=>p[1].toFixed(7)+','+p[0].toFixed(7)+',0').join(' ');
}
function kmlPlacemark(r){
  let x='<Placemark><name>Bangunan '+pad3(r.num)+'</name>';
  x+='<ExtendedData>'+
     '<Data name="Nomor"><value>'+r.num+'</value></Data>'+
     '<Data name="Luas_m2"><value>'+r.luas.toFixed(1)+'</value></Data>'+
     '<Data name="Panjang_m"><value>'+r.panjang.toFixed(1)+'</value></Data>'+
     '<Data name="Lebar_m"><value>'+r.lebar.toFixed(1)+'</value></Data>'+
     '<Data name="Keliling_m"><value>'+r.keliling.toFixed(1)+'</value></Data>'+
     '<Data name="Jenis_Atap"><value>'+esc(r.atap||'-')+'</value></Data>'+
     '<Data name="Keyakinan_persen"><value>'+(r.conf!=null?r.conf:'-')+'</value></Data>'+
     '<Data name="Sumber"><value>'+esc(r.sumber)+'</value></Data>'+
     '</ExtendedData>';
  x+='<Polygon><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><outerBoundaryIs><LinearRing><coordinates>'+kmlRing(r.poly)+'</coordinates></LinearRing></outerBoundaryIs>';
  (r.holes||[]).forEach(h=>{
    x+='<innerBoundaryIs><LinearRing><coordinates>'+kmlRing(h)+'</coordinates></LinearRing></innerBoundaryIs>';
  });
  x+='</Polygon></Placemark>';
  return x;
}
function buildKML(includeResults, includeBoundary, title){
  let body='';
  if (includeBoundary && state.boundaryRings){
    state.boundaryRings.forEach((ring,i)=>{
      body+='<Placemark><name>Boundary '+(i+1)+'</name><styleUrl>#stBoundary</styleUrl><Polygon><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><outerBoundaryIs><LinearRing><coordinates>'+kmlRing(ring)+'</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>';
    });
  }
  if (includeResults){
    state.results.forEach(r=>{ body+=kmlPlacemark(r); });
  }
  const kml='<?xml version="1.0" encoding="UTF-8"?>\n'+
    '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>'+esc(title)+'</name>'+
    '<Style id="stBuilding"><LineStyle><color>ffe5e500</color><width>2</width></LineStyle><PolyStyle><fill>0</fill></PolyStyle></Style>'+
    '<Style id="stBoundary"><LineStyle><color>ffd326c0</color><width>3</width></LineStyle><PolyStyle><fill>0</fill></PolyStyle></Style>'+
    '<Folder><name>Bangunan ('+state.results.length+')</name>'+body+'</Folder>'+
    '</Document></kml>';
  return kml;
}
function buildBoundaryKML(){
  const kml='<?xml version="1.0" encoding="UTF-8"?>\n'+
    '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Boundary Penghitung Bangunan</name>'+
    '<Style id="stBoundary"><LineStyle><color>ffd326c0</color><width>3</width></LineStyle><PolyStyle><fill>0</fill></PolyStyle></Style>'+
    (state.boundaryRings||[]).map((ring,i)=>'<Placemark><name>Boundary '+(i+1)+'</name><styleUrl>#stBoundary</styleUrl><Polygon><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><outerBoundaryIs><LinearRing><coordinates>'+kmlRing(ring)+'</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>').join('')+
    '</Document></kml>';
  return kml;
}
$('btnExpKml').addEventListener('click', ()=>{
  if (!state.results.length){ toast('Belum ada hasil untuk diekspor.', 'err'); return; }
  download(new Blob([buildKML(true, true, 'Hasil Penghitungan Bangunan')], {type:'application/vnd.google-earth.kml+xml'}), 'hasil-bangunan.kml');
});
$('btnExpKmz').addEventListener('click', async ()=>{
  if (!state.results.length){ toast('Belum ada hasil untuk diekspor.', 'err'); return; }
  if (typeof JSZip==='undefined'){ toast('JSZip belum termuat — pakai Ekspor KML (butuh internet untuk KMZ).', 'err'); return; }
  const zip=new JSZip();
  zip.file('doc.kml', buildKML(true, true, 'Hasil Penghitungan Bangunan'));
  const blob=await zip.generateAsync({type:'blob', compression:'DEFLATE'});
  download(blob, 'hasil-bangunan.kmz');
  toast('KMZ diekspor (berisi '+state.results.length+' bangunan + boundary).', 'ok');
});
$('btnExpBnd').addEventListener('click', ()=>{
  if (!state.boundaryRings){ toast('Boundary belum ada.', 'err'); return; }
  download(new Blob([buildBoundaryKML()], {type:'application/vnd.google-earth.kml+xml'}), 'boundary.kml');
});
$('btnExpXlsx').addEventListener('click', ()=>{
  if (!state.results.length){ toast('Belum ada hasil untuk diekspor.', 'err'); return; }
  const rows=state.results.map(r=>[
    r.num, 'Bangunan '+pad3(r.num),
    Number(r.centroid[0].toFixed(7)), Number(r.centroid[1].toFixed(7)),
    Number(r.luas.toFixed(1)), Number(r.panjang.toFixed(1)), Number(r.lebar.toFixed(1)), Number(r.keliling.toFixed(1)),
    r.atap||'-', r.conf!=null?r.conf:'-', r.sumber, state.lastRunMeta ? state.lastRunMeta.zoom : '-', nowStr()
  ]);
  if (typeof XLSX!=='undefined'){
    const wb=XLSX.utils.book_new();
    const aoa=[['No','Nama','Latitude','Longitude','Luas (m2)','Panjang (m)','Lebar (m)','Keliling (m)','Jenis Atap','Keyakinan (%)','Sumber','Zoom','Waktu']].concat(rows);
    const ws=XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols']=[{wch:5},{wch:14},{wch:12},{wch:12},{wch:10},{wch:11},{wch:10},{wch:11},{wch:11},{wch:12},{wch:26},{wch:7},{wch:17}];
    XLSX.utils.book_append_sheet(wb, ws, 'Bangunan');
    const totLuas=state.results.reduce((s,r)=>s+r.luas,0);
    const sum=XLSX.utils.aoa_to_sheet([
      ['Ringkasan Penghitungan Bangunan'],
      ['Aplikasi', APP_NAME+' (mesin deteksi v2 — gaya SCP)'],
      ['Waktu', nowStr()],
      ['Sumber data', state.lastRunMeta?state.lastRunMeta.sumber:'-'],
      ['Jumlah bangunan', state.results.length],
      ['Atap terang', state.results.filter(r=>r.atap==='Terang').length],
      ['Atap gelap', state.results.filter(r=>r.atap==='Gelap').length],
      ['Total luas atap (m2)', Number(totLuas.toFixed(1))],
      ['Rata-rata luas (m2)', Number((totLuas/Math.max(1,state.results.length)).toFixed(1))],
      ['Luas boundary (m2)', state.boundaryRings? Number(state.boundaryRings.reduce((s,r)=>s+ringAreaM2(r),0).toFixed(1)) : '-']
    ]);
    sum['!cols']=[{wch:24},{wch:30}];
    XLSX.utils.book_append_sheet(wb, sum, 'Ringkasan');
    XLSX.writeFile(wb, 'hasil-bangunan.xlsx');
    toast('Excel diekspor: '+state.results.length+' baris bangunan.', 'ok');
  } else {
    // fallback CSV
    const head='No;Nama;Latitude;Longitude;Luas (m2);Panjang (m);Lebar (m);Keliling (m);Jenis Atap;Keyakinan (%);Sumber;Zoom;Waktu';
    const csv='\uFEFF'+head+'\n'+rows.map(r=>r.map(v=>String(v).replace(/;/g,',')).join(';')).join('\n');
    download(new Blob([csv], {type:'text/csv;charset=utf-8'}), 'hasil-bangunan.csv');
    toast('Pustaka Excel tidak termuat — diekspor sebagai CSV (bisa dibuka Excel).', 'ok');
  }
});

/* ================= Init ================= */
$('btnFitB').disabled=true;
updateChips();
window.__app={ map, state, detect:detectBuildingsInCanvas, buildKML, parseKMLRings,
  captureMapCanvas, runDetectionFromMap, optsFromUI, metersPerPixel, ringAreaM2,
  setBoundaryRings, addResults, makeResult, detectImage:runDetectionFromImage,
  geoPxToLL, geoLLToPx, runAIDetection };
