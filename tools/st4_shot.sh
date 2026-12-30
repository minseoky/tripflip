#!/bin/bash
# ST4 캡처 보조: bash tools/st4_shot.sh <승리횟수> <이름> <JS 표현식(씬 이동 등)>  — 세이브의 스토리 승리를 바꾸고 표현식 실행 뒤 out/st4/<이름>_w<N>.png 로 복사.
W=/home/agent/work/tripflip
N=$1; NAME=$2; EXPR=$3
bash $W/tools/pt.sh st4 eval "(() => { const c = window.__tf.ctx; const s = JSON.parse(JSON.stringify(c.state.save)); s.story.clears.major = $N; s.records = { SP_glim: { 0: { runs: 4, wins: $N, bestScore: 420, bestTimeSec: 600, bestFloor: 12 } } }; s.unlocks.doseMax = 4; c.state.setSave(s); return 1; })()" >/dev/null
bash $W/tools/pt.sh st4 eval "$EXPR" >/dev/null
sleep 1
SHOT=$(bash $W/tools/pt.sh st4 shot | python3 -I -c "import sys,json; print(json.load(sys.stdin)['shot'])")
mkdir -p $W/out/st4
cp "$SHOT" $W/out/st4/${NAME}_w$N.png
echo "$NAME w$N -> out/st4/${NAME}_w$N.png"
