#!/bin/bash
# FX65 스모크·감사 일괄(포트 8360). 결과는 out/fx65/smokes.log 한 파일.  usage: bash tools/fx65_srv.sh start; bash tools/fx65_smokes.sh
W=/home/agent/work/tripflip
B=http://127.0.0.1:8360
LOG=$W/out/fx65/smokes.log
: > $LOG
D="docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3"
run() { echo "=== $*" >> $LOG; timeout 900 $D "$@" >> $LOG 2>&1; echo "--- exit $?" >> $LOG; }
run tools/smoke_sw1.py BASE=$B VP=pc
run tools/smoke_c1.py
run tools/smoke_t1.py BASE=$B VP=pc
run tools/smoke_fx41.py $B pc
run tools/ui_audit.py $B --quick
run tools/tooltip_audit.py $B --fx41
run tools/layer_audit.py $B
run tools/resume_audit.py $B
run tools/smoke_fx65.py $B pc all
run tools/smoke_fx65.py $B touch all
echo "=== DONE" >> $LOG
