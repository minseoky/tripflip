#!/bin/bash
# FX58 검증 묶음(포트 8354 서버가 떠 있어야 함: bash tools/fx58_srv.sh start). 결과는 out/fx58/verify_*.log
W=/home/agent/work/tripflip
B=http://127.0.0.1:8354
cd $W
run() { # name, script, args...
  n=$1; shift
  timeout 280 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3 "$@" > out/fx58/verify_$n.log 2>&1
  echo "$n rc=$? $(grep -cE '^FAIL|FAIL ' out/fx58/verify_$n.log) fail-lines"
}
run sw1 tools/smoke_sw1.py $B
run c1 tools/smoke_c1.py
run t1 tools/smoke_t1.py $B
run fx41_pc tools/smoke_fx41.py $B pc
run fx41_touch tools/smoke_fx41.py $B touch
run ui_audit tools/ui_audit.py $B
run tooltip_audit tools/tooltip_audit.py $B --fx41
run layer_audit tools/layer_audit.py $B
run resume_audit tools/resume_audit.py $B
