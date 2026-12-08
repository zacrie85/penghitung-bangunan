#!/usr/bin/env bash
# Verifikasi hasil AI v1.3.3: distribusi luas, duplikat centroid, sample poligon
set -uo pipefail
agent-browser close >/dev/null 2>&1 || true
agent-browser open "file:///home/z/my-project/download/Penghitung-Bangunan.html" >/dev/null 2>&1
sleep 12
agent-browser eval "(()=>{const A=window.__app; A.map.setView([-7.8285,110.4030],18); return 'ok';})()" >/dev/null
sleep 7
agent-browser eval "(()=>{const A=window.__app,b=A.map.getBounds();
  A.setBoundaryRings([[[b.getSouth(),b.getWest()],[b.getSouth(),b.getEast()],[b.getNorth(),b.getEast()],[b.getNorth(),b.getWest()],[b.getSouth(),b.getWest()]]]);
  window.__aiDone=false; A.runAIDetection().then(()=>{window.__aiDone=true;}).catch(e=>{window.__aiDone='err:'+e.message;}); return 'started';})()" >/dev/null
for i in 1 2 3 4 5 6 7 8 9; do
  sleep 10
  R=$(agent-browser eval "(()=>String(window.__aiDone))()" 2>&1 | tail -1)
  echo "$R" | grep -q "true\|err:" && break
done
agent-browser eval "(()=>{const A=window.__app, r=A.state.results;
  const ar=r.map(x=>x.luas).sort((a,b)=>a-b);
  const cen={}; let dup=0;
  r.forEach(x=>{const k=x.centroid[0].toFixed(6)+','+x.centroid[1].toFixed(6); if(cen[k])dup++; cen[k]=1;});
  return JSON.stringify({n:r.length, min:Math.round(ar[0]), med:Math.round(ar[ar.length>>1]), p90:Math.round(ar[Math.floor(ar.length*0.9)]), max:Math.round(ar[ar.length-1]), dupCentroid:dup, kecil20:r.filter(x=>x.luas<20).length, besar500:r.filter(x=>x.luas>500).length});})()"
agent-browser errors 2>&1 | head -2
agent-browser close >/dev/null 2>&1 || true
