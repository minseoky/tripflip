#!/bin/bash
# FX77 스모크 2차(root 소유 out/ 디렉터리 때문에 1차에서 권한 오류가 난 5개) — 포트 8382. 결과 out/fx77/smokes2.log
W=/home/agent/work/tripflip
B=http://127.0.0.1:8382
LOG=$W/out/fx77/smokes2.log
: > $LOG
D="nice -n 10 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3"
run() { echo "=== $*" >> $LOG; timeout 2400 $D "$@" >> $LOG 2>&1; echo "--- exit $?" >> $LOG; }
run tools/smoke_t1.py BASE=$B VP=pc
run tools/smoke_fx41.py $B pc
run tools/ui_audit.py $B --quick
run tools/layer_audit.py $B
run tools/resume_audit.py $B
echo "=== DONE" >> $LOG
