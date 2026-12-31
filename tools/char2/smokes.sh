#!/bin/bash
# CHAR2 스모크·감사 순차 실행(포트 8385, 한 번에 하나씩 nice). 결과 out/char2/smokes.log
W=/home/agent/work/tripflip
B=http://127.0.0.1:8385
LOG=$W/out/char2/smokes.log
: > $LOG
D="nice -n 10 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3"
run() { echo "=== $*" >> $LOG; timeout 2400 $D "$@" >> $LOG 2>&1; echo "--- exit $?" >> $LOG; }
run tools/smoke_sw1.py BASE=$B VP=pc
run tools/smoke_c1.py
run tools/smoke_t1.py BASE=$B VP=pc
run tools/smoke_fx41.py $B pc
run tools/tooltip_audit.py $B --fx41
run tools/tooltip_audit.py $B --fx34
run tools/ui_audit.py $B --quick
run tools/layer_audit.py $B
run tools/resume_audit.py $B
run tools/codex_tip_audit.py $B
echo "=== DONE" >> $LOG
