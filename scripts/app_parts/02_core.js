/* ============================================================
 * Penghitung Bangunan Otomatis — aplikasi hitung bangunan dari
 * peta OSM / satelit / citra udara & tangkapan Google Earth.
 * Bangunan dihitung otomatis (citra) atau dari data OSM resmi,
 * hanya di dalam boundary, diberi nomor, dan diekspor ke
 * Excel / KML / KMZ.
 * ============================================================ */
(function(){
'use strict';
const $ = (id) => document.getElementById(id);
const APP_NAME = 'Penghitung Bangunan Otomatis';

/* ================= State ================= */
const state = {
  base: 'carto',
  dmode: 'map',
  boundaryRings: null,       // [ [ [lat,lng], ... ], ... ] (rings luar saja)
  boundaryLayer: null,
  layerResults: null,
  results: [],
  tool: null,                // null | 'draw' | 'pickA' | 'pickB'
  drawPts: [],
  drawPreview: null,
  drawVertices: [],
  img: null,                 // {img:Image, w, h, overlay, url}
  geo: null,                 // {rr,ri,tx,ty,W,H} similarity transform px->merc
  geoPick: { A:null, B:null },
  samples: { map:{light:[],dark:[],non:[]}, image:{light:[],dark:[],non:[]} },
  layerSamples: null,
  lastRunMeta: null
};

/* ================= Map ================= */
if (window.__noLeaflet || typeof L === 'undefined') {
  document.body.innerHTML = '<div style="padding:24px;font:14px/1.6 Segoe UI,Arial"><b>File aplikasi tampaknya tidak utuh/rusak.</b><br>Semua pustaka sudah tertanam di dalam file ini — unduh ulang <i>Penghitung-Bangunan.html</i> secara lengkap (±31 MB) lalu buka kembali.</div>';
  return;
}
const map = L.map('map', { zoomControl:true, worldCopyJump:true }).setView([-7.7695, 110.4145], 17);
const baseOSM = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, crossOrigin: true,
  attribution: '&copy; OpenStreetMap contributors'
});
const baseEsri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19, crossOrigin: true,
  attribution: 'Citra &copy; Esri, Maxar, Earthstar Geographics'
});
const baseCarto = L.tileLayer('https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png', {
  maxZoom: 19, crossOrigin: true,
  attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
});
currentBase().addTo(map);
state.layerResults = L.layerGroup().addTo(map);
state.layerSamples = L.layerGroup().addTo(map);
// jika tile peta gagal dimuat berulang kali (jaringan/blokir jaringan lokal):
// OSM resmi → pindah otomatis ke CARTO (data bangunan sama); layer lain →
// beri tahu pengguna memeriksa koneksi. Catatan: dialog login/kunci yang
// muncul berasal dari proxy jaringan pengguna, bukan dari aplikasi ini.
let mapFailCount=0, mapWarned=false, osmAutoSwitched=false;
baseOSM.on('tileerror', ()=>{
  mapFailCount++;
  if (mapFailCount>=6 && !osmAutoSwitched && state.base==='osm'){
    osmAutoSwitched=true;
    state.base='carto';
    map.removeLayer(baseOSM); baseCarto.addTo(map);
    const rb=document.querySelector('input[name=base][value=carto]'); if (rb) rb.checked=true;
    toast('Server OSM resmi tidak terjangkau dari jaringan Anda — otomatis pindah ke "OSM via CARTO" (data sama). Kalau muncul dialog login/kunci, itu permintaan jaringan (kantor/ISP), bukan aplikasi ini.', 'err');
    return;
  }
  if (mapFailCount>=8 && !mapWarned){
    mapWarned=true;
    toast('Tile peta gagal dimuat — periksa koneksi internet, atau coba layer "Satelit Esri" di panel Peta Dasar.', 'err');
  }
});
baseEsri.on('tileerror', ()=>{
  mapFailCount++;
  if (mapFailCount>=8 && !mapWarned){
    mapWarned=true;
    toast('Tile satelit gagal dimuat — periksa koneksi internet Anda.', 'err');
  }
});
baseCarto.on('tileerror', ()=>{
  mapFailCount++;
  if (mapFailCount>=8 && !mapWarned){
    mapWarned=true;
    toast('Tile peta gagal dimuat — periksa koneksi internet, atau coba layer "Satelit Esri".', 'err');
  }
});
/* Server OSM resmi (OSMF) menolak sebagian aplikasi dengan 403 "Access blocked"
 * sesuai kebijakan penggunaan tile. Saat pengguna memilih OSM resmi, uji dulu
 * satu tile; jika ditolak, kembalikan otomatis ke OSM via CARTO (data sama). */
function probeOsmOfficial(){
  const c=map.getCenter(), z=map.getZoom(), n=Math.pow(2,z);
  const x=Math.floor((c.lng+180)/360*n);
  const latR=c.lat*Math.PI/180;
  const y=Math.floor((1-Math.log(Math.tan(latR)+1/Math.cos(latR))/Math.PI)/2*n);
  fetch('https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png', {mode:'cors'}).then(r=>{
    if (r.status===403 || !r.ok){
      toast('Server OSM resmi menolak akses aplikasi (403 "Access blocked"). Otomatis pindah ke "OpenStreetMap via CARTO" — data bangunan tetap OSM.', 'err');
      state.base='carto';
      const rb=document.querySelector('input[name=base][value=carto]');
      if (rb) rb.checked=true;
      map.removeLayer(baseOSM);
      baseCarto.addTo(map);
    }
  }).catch(()=>{ /* jaringan macet → toast tileerror yang menangani */ });
}

function currentBase(){ return state.base === 'sat' ? baseEsri : (state.base === 'carto' ? baseCarto : baseOSM); }
function currentBaseName(){ return state.base === 'sat' ? 'Satelit Esri' : (state.base === 'carto' ? 'OpenStreetMap (via CARTO)' : 'OpenStreetMap (resmi OSMF)'); }

document.querySelectorAll('input[name=base]').forEach(r => r.addEventListener('change', () => {
  state.base = r.value;
  [baseOSM, baseEsri, baseCarto].forEach(l => map.removeLayer(l));
  currentBase().addTo(map);
  if (r.value === 'osm') probeOsmOfficial();
}));

/* ================= Geodesi ================= */
function metersPerPixel(lat, z){ return 156543.03392 * Math.cos(lat*Math.PI/180) / Math.pow(2, z); }
function llToMerc(lat, lng){
  const p = L.Projection.SphericalMercator.project(L.latLng(lat, lng));
  return { x:p.x, y:p.y };
}
function mercToLL(x, y){
  const p = L.Projection.SphericalMercator.unproject(L.point(x, y));
  return { lat:p.lat, lng:p.lng };
}
function haversine(lat1, lng1, lat2, lng2){
  const R=6371000, d=Math.PI/180;
  const dLat=(lat2-lat1)*d, dLng=(lng2-lng1)*d;
  const a=Math.sin(dLat/2)**2 + Math.cos(lat1*d)*Math.cos(lat2*d)*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.sqrt(a));
}
// Luas poligon (ring latlng) dalam m² — aproksimasi equirectangular lokal.
function ringAreaM2(ring){
  if (!ring || ring.length < 3) return 0;
  let lat0=0, lng0=0;
  ring.forEach(p=>{ lat0+=p[0]; lng0+=p[1]; });
  lat0/=ring.length; lng0/=ring.length;
  const kx=111320*Math.cos(lat0*Math.PI/180), ky=110574;
  let s=0;
  for (let i=0;i<ring.length;i++){
    const a=ring[i], b=ring[(i+1)%ring.length];
    s += (a[1]-lng0)*kx*(b[0]-lat0)*ky - (b[1]-lng0)*kx*(a[0]-lat0)*ky;
  }
  return Math.abs(s)/2;
}
function ringPerimeterM(ring){
  let s=0;
  for (let i=0;i<ring.length;i++){
    const a=ring[i], b=ring[(i+1)%ring.length];
    s += haversine(a[0],a[1],b[0],b[1]);
  }
  return s;
}
function ringBbox(ring){
  let n=-90,s=90,w=180,e=-180;
  ring.forEach(p=>{ n=Math.max(n,p[0]); s=Math.min(s,p[0]); w=Math.min(w,p[1]); e=Math.max(e,p[1]); });
  return { n,s,w,e };
}
function pointInRing(lat, lng, ring){
  let inside=false;
  for (let i=0,j=ring.length-1; i<ring.length; j=i++){
    const yi=ring[i][0], xi=ring[i][1], yj=ring[j][0], xj=ring[j][1];
    if (((yi>lat)!==(yj>lat)) && (lng < (xj-xi)*(lat-yi)/(yj-yi)+xi)) inside=!inside;
  }
  return inside;
}
function pointInBoundary(lat, lng){
  if (!state.boundaryRings) return true;
  return state.boundaryRings.some(r => pointInRing(lat, lng, r));
}
function boundaryBbox(){
  const all=[];
  state.boundaryRings.forEach(r=>all.push(...r));
  return ringBbox(all);
}

/* ================= UI umum ================= */
function toast(msg, kind){
  const t=document.createElement('div');
  t.className='toast' + (kind? ' '+kind : '');
  t.textContent=msg;
  $('toasts').appendChild(t);
  setTimeout(()=>{ t.style.opacity='0'; t.style.transition='opacity .4s'; setTimeout(()=>t.remove(),400); }, 5200);
}
function showProgress(txt){ $('progressText').textContent=txt||'Memproses…'; $('progress').classList.remove('hidden'); }
function setProgress(txt){ $('progressText').textContent=txt; }
function hideProgress(){ $('progress').classList.add('hidden'); }
function tick(ms){ return new Promise(res=>setTimeout(res, ms||20)); }
function esc(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function num(v, d){ return (Math.round(v*Math.pow(10,d||2))/Math.pow(10,d||2)).toLocaleString('id-ID'); }
function nowStr(){
  const d=new Date(), p=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());
}
function download(blob, name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=name;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

/* Zoom chip */
function updateChips(){
  const z=map.getZoom(), mpp=metersPerPixel(map.getCenter().lat, z);
  const cz=$('chipZoom');
  cz.textContent='Zoom '+z+' · '+mpp.toFixed(2)+' m/px';
  cz.style.background = z>=18 ? 'rgba(22,163,74,.85)' : (z>=16 ? 'rgba(217,119,6,.85)' : 'rgba(220,38,38,.85)');
  $('zoomHint').innerHTML = z>=18
    ? '<span class="status-ok">✔ Zoom ideal</span> untuk deteksi bangunan (zoom ≥ 18).'
    : (z>=16 ? '<span class="status-warn">⚠ Perbesar ke zoom ≥ 18</span> untuk deteksi paling akurat.'
             : '<span class="status-bad">✖ Zoom terlalu kecil</span> — perbesar peta (zoom ≥ 18) agar bangunan jelas terlihat.');
  $('chipCount').textContent = state.results.length + ' bangunan';
}
map.on('zoomend moveend', updateChips);

/* Menu mobile */
$('btnMenu').addEventListener('click', ()=> $('sidebar').classList.toggle('open'));
map.on('click', ()=>{ if(window.innerWidth<=760) $('sidebar').classList.remove('open'); });

/* Mode deteksi */
document.querySelectorAll('input[name=dmode]').forEach(r => r.addEventListener('change', ()=>{
  state.dmode=r.value;
  const p=$('aiPanel');
  if (p) p.classList.toggle('hidden', r.value!=='ai');
}));

/* Ke boundary */
$('btnFitB').addEventListener('click', ()=>{
  if (!state.boundaryRings){ toast('Boundary belum ada.', 'err'); return; }
  const b=boundaryBbox();
  map.fitBounds([[b.s,b.w],[b.n,b.e]], {padding:[20,20]});
});
