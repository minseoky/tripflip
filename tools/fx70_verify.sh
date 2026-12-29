#!/bin/bash
# FX70 브라우저 검증 일괄(서버 8365: bash tools/fx70_srv.sh start). 단계별 로그 out/fx70/v_<이름>.log, 요약 out/fx70/verify_summary.txt
cd /home/agent/work/tripflip
B=http://127.0.0.1:8365
D="docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1"
: > out/fx70/verify_summary.txt
run() { # 이름 제한(초) 명령...
  name=$1; lim=$2; shift 2
  timeout "$lim" "$@" > "out/fx70/v_$name.log" 2>&1
  echo "$name exit=$? $(tail -n 2 out/fx70/v_$name.log | tr '\n' ' ' | cut -c1-200)" >> out/fx70/verify_summary.txt
}
run sw1_pc 500 $D python3 tools/smoke_sw1.py BASE=$B VP=pc
run c1 500 env BASE=$B $D python3 tools/smoke_c1.py
run t1 500 $D python3 tools/smoke_t1.py BASE=$B VP=pc
run fx41_pc 400 $D python3 tools/smoke_fx41.py $B pc
run fx41_touch 400 $D python3 tools/smoke_fx41.py $B touch
run ui_audit 580 $D python3 tools/ui_audit.py $B --quick
run tooltip_audit 580 $D python3 tools/tooltip_audit.py $B
run layer_audit 580 $D python3 tools/layer_audit.py $B
run resume_audit 580 $D python3 tools/resume_audit.py $B
echo done >> out/fx70/verify_summary.txt
