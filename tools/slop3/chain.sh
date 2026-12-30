#!/bin/bash
# SLOP3 검증 체인(한 번에 하나): sw1 이 끝나길 기다린 뒤 c1 → t1 → ui_audit → tooltip_audit → layer_audit → resume_audit → 화면 캡처.
# 결과: out/slop3/chain.log (이름별 PASS/FAIL 요약)
W=/home/agent/work/tripflip
cd $W
until grep -q '^exit' out/slop3/sw1.log 2>/dev/null; do sleep 5; done
echo "sw1: PASS=$(grep -c '^PASS' out/slop3/sw1.log) FAIL=$(grep -c '^FAIL ' out/slop3/sw1.log)" > out/slop3/chain.log
for t in "c1 smoke_c1.py" "t1 smoke_t1.py BASE=http://localhost:8370" "ui_audit ui_audit.py" "tooltip_audit tooltip_audit.py" "layer_audit layer_audit.py" "resume_audit resume_audit.py"; do
  set -- $t
  bash tools/slop3/run.sh "$@" > /tmp/slop3_step.txt 2>&1
  echo "$1: $(head -1 /tmp/slop3_step.txt)  | $(tail -1 out/slop3/$1.log)" >> out/slop3/chain.log
done
mkdir -p out/uiq4
timeout 900 nice -n 10 docker run --rm --network host -e UIQ4_PFX=slop3 -v $W:/w -w /w lunch-pw:1 python3 tools/uiq4_shots.py http://127.0.0.1:8370 pc hub,shop,event,cutscene,acts,result,codex,species > out/slop3/shots_pc.log 2>&1
echo "shots_pc: exit $?" >> out/slop3/chain.log
timeout 900 nice -n 10 docker run --rm --network host -e UIQ4_PFX=slop3 -v $W:/w -w /w lunch-pw:1 python3 tools/uiq4_shots.py http://127.0.0.1:8370 touch hub,shop,event,cutscene,acts,result > out/slop3/shots_touch.log 2>&1
echo "shots_touch: exit $?" >> out/slop3/chain.log
echo "DONE" >> out/slop3/chain.log
