#!/usr/bin/env bash
# Uji v1.3.3 langkah-demi-langkah (eval kecil; AI di-poll):
# baseline v1.3.2 — Kotagede z18: 92, Depok z17: 109
set -uo pipefail
AB(){ agent-browser "$@"; }
AB close >/dev/null 2>&1 || true
AB open "file:///home/z/my-project/download/Penghitung-Bangunan.html" >/dev/null 2>&1
sleep 12
echo "== setup Kotagede z18"; AB eval "(()=>{const A=window.__app; A.map.setView([-7.8285,110.4030],18); return 'ok';})()"
sleep 7
AB eval "(()=>{const A=window.__app,b=A.map.getBounds();
  A.setBoundaryRings([[[b.getSouth(),b.getWest()],[b.getSouth(),b.getEast()],[b.getNorth(),b.getEast()],[b.getNorth(),b.getWest()],[b.getSouth(),b.getWest()]]]); return 'boundary-ok';})()"
echo "== klasik Kotagede:"; AB eval "(async()=>{const A=window.__app; await A.runDetectionFromMap(); return A.state.results.length;})()"
echo "== setup Depok z17"; AB eval "(()=>{const A=window.__app; A.map.setView([-7.7545,110.4340],17); return 'ok';})()"
sleep 7
AB eval "(()=>{const A=window.__app,b=A.map.getBounds();
  A.setBoundaryRings([[[b.getSouth(),b.getWest()],[b.getSouth(),b.getEast()],[b.getNorth(),b.getEast()],[b.getNorth(),b.getWest()],[b.getSouth(),b.getWest()]]]); return 'boundary-ok';})()"
echo "== klasik Depok:"; AB eval "(async()=>{const A=window.__app; await A.runDetectionFromMap(); return A.state.results.length;})()"
echo "== setup AI Kotagede z18"; AB eval "(()=>{const A=window.__app; A.map.setView([-7.8285,110.4030],18); return 'ok';})()"
sleep 7
AB eval "(()=>{const A=window.__app,b=A.map.getBounds();
  A.setBoundaryRings([[[b.getSouth(),b.getWest()],[b.getSouth(),b.getEast()],[b.getNorth(),b.getEast()],[b.getNorth(),b.getWest()],[b.getSouth(),b.getWest()]]]);
  window.__aiDone=false; A.runAIDetection().then(()=>{window.__aiDone=true;}).catch(e=>{window.__aiDone='err:'+e.message;}); return 'ai-started';})()"
for i in 1 2 3 4 5 6 7 8 9; do
  sleep 10
  R=$(AB eval "(()=>{const A=window.__app; return window.__aiDone===true? ('SELESAI '+A.state.results.length) : String(window.__aiDone);})()" 2>&1 | tail -1)
  echo "poll $i: $R"
  echo "$R" | grep -q "SELESAI\|err:" && break
done
echo "== errors:"; AB errors 2>&1 | head -3
AB close >/dev/null 2>&1 || true
