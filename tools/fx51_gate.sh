#!/bin/bash
# FX51: 방어 배수 전/후 간이 측정(d 정책, 6종족 × 시드 10 = 60런). 사용: tools/fx51_gate.sh before|after
cd "$(dirname "$0")/.." || exit 2
mkdir -p out/fx51
# before 측정은 opBlock 의 mult 줄에 임시 FX51_OFF 환경변수 가드를 넣어 돌렸다(측정 뒤 제거). 재측정하려면 같은 가드를 임시로 넣을 것.
if [ "$1" = "before" ]; then export FX51_OFF=1; fi
nice -n 12 node tools/bot/depth_audit_v2.mjs --policies d --seeds 10 --seed0 9000 --chunk 4 --workers 2 --label "fx51$1" --out "out/fx51/$1.json" > "out/fx51/$1.log" 2>&1
node tools/bot/bal_gate_check.mjs "out/fx51/$1.json" 25 d > "out/fx51/$1.txt" 2>&1
echo "$1 done"
