#!/bin/bash
# FX13 전체 통과 표 러너: 서버(8263, tools/fx13_srv.sh start)가 떠 있어야 한다. 결과는 out/fx13/<이름>.log, 요약은 out/fx13/summary.txt.
W=/home/agent/work/tripflip; B=http://localhost:8263
cd $W; mkdir -p out/fx13; : > out/fx13/summary.txt
D="docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3"
run() { # 이름 명령...
  n=$1; shift
  timeout 1500 "$@" > out/fx13/$n.log 2>&1; rc=$?
  echo "$n rc=$rc | $(tail -n 2 out/fx13/$n.log | tr '\n' ' ' | cut -c1-160)" >> out/fx13/summary.txt
}
run npm npm test
run k0 $D tools/smoke_k0.py $B
run k2 $D tools/smoke_k2.py full
run k3 $D tools/smoke_k3.py $B all
run k5 $D tools/smoke_k5.py $B
run k6 $D tools/smoke_k6.py BASE=$B
run k7 $D tools/smoke_k7.py BASE=$B
run k8 $D tools/smoke_k8.py $B pc
run k9 $D tools/smoke_k9.py $B /w/out/qa_store_fx13
run k11 $D tools/smoke_k11.py BASE=$B
run k12 $D tools/smoke_k12.py BASE=$B
run k13 $D tools/smoke_k13.py $B all
run k16 $D tools/smoke_k16.py $B
run ui_audit $D tools/ui_audit.py $B
run resume_audit $D tools/resume_audit.py $B
run tooltip_audit $D tools/tooltip_audit.py $B
run fuzz python3 tools/explain_subject_fuzz.py
echo DONE >> out/fx13/summary.txt
