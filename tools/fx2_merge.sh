#!/bin/bash
# FX2 캡처용: 새 런 시작 → 지도에서 합성 선택 화면(pouchView merge)을 강제로 열어 미리보기를 본다.
cd /home/agent/work/tripflip
P="tools/pt.sh fx2"
$P reload >/dev/null
$P click 640 390 >/dev/null; $P wait 1200 >/dev/null
$P click 208 146 >/dev/null; $P wait 800 >/dev/null
$P click 1000 670 >/dev/null; $P wait 1500 >/dev/null
$P click 1150 32 >/dev/null; $P wait 1000 >/dev/null
$P eval '(async()=>{const m=await import("/src/shared/pouch.js"); const t=window.__tf; const run=t.ctx.state.run; const groups=m.mergeCandidates(t.ctx.content, run.pouch); t.ctx.scenes.push("pouchView",{mode:"pick",pick:{mode:"merge",kind:"merge",title:"합성할 같은 코인 두 장",groups,required:false}}); return JSON.stringify(groups)})()'
$P wait 1500 >/dev/null
$P info
