#!/bin/bash
# VER2b 스모크·감사 일괄(포트 8379, 한 번에 하나, nice 10). 결과는 out/ver2b/smokes.log. usage: bash tools/ver2b_smokes.sh
W=/home/agent/work/tripflip
B=http://127.0.0.1:8379
LOG=$W/out/ver2b/smokes.log
: > $LOG
D="nice -n 10 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3"
run() { echo "=== $*" >> $LOG; timeout 2400 $D "$@" >> $LOG 2>&1; echo "--- exit $?" >> $LOG; }
run tools/smoke_sw1.py BASE=$B VP=pc
run tools/smoke_c1.py
run tools/smoke_t1.py BASE=$B VP=pc
run tools/smoke_fx41.py $B pc
run tools/ui_audit.py $B --quick
run tools/tooltip_audit.py $B --fx41
run tools/layer_audit.py $B
run tools/resume_audit.py $B
run tools/fx56_shots.py $B touch EV_ominous_gift,EV_curse_market
echo "=== DONE" >> $LOG
