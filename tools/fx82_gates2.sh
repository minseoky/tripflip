#!/bin/bash
# FX82 검증 게이트 2차(ui_audit 까지 통과, 나머지)(8391, 순차 nice). 결과 out/fx82/gates.log. 서버는 먼저 bash tools/fx82_srv.sh start.
W=/home/agent/work/tripflip
B=http://127.0.0.1:8391
L=$W/out/fx82/gates2.log
cd $W
: > $L
run() { n=$1; shift; echo "=== $n" >> $L; nice -n 10 "$@" > $W/out/fx82/g_$n.log 2>&1; echo "--- $n exit $?" >> $L; tail -4 $W/out/fx82/g_$n.log >> $L; }
D="docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3"
run tooltip_fx41 $D tools/tooltip_audit.py $B --fx41
run tooltip_fx34 $D tools/tooltip_audit.py $B --fx34
run layer $D tools/layer_audit.py $B
run resume $D tools/resume_audit.py $B
run codex_tip $D tools/codex_tip_audit.py $B
echo ALLDONE >> $L
