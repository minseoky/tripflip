#!/bin/bash
# FX24: ui_audit(--quick)·layer_audit·smoke_sw1·smoke_c1 순차 실행(포트 8289). 로그 out/fx24_logs/.
W=/home/agent/work/tripflip
L=$W/out/fx24_logs
cd $W
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
$D python3 tools/ui_audit.py http://localhost:8289 --quick > $L/ui_quick.log 2>&1; echo "ui_audit exit $?" > $L/done.txt
$D python3 tools/layer_audit.py http://localhost:8289 > $L/layer2.log 2>&1; echo "layer_audit exit $?" >> $L/done.txt
$D python3 tools/smoke_sw1.py BASE=http://localhost:8289 > $L/sw1.log 2>&1; echo "smoke_sw1 exit $?" >> $L/done.txt
$D python3 tools/smoke_c1.py BASE=http://localhost:8289 > $L/c1.log 2>&1; echo "smoke_c1 exit $?" >> $L/done.txt
echo ALLDONE >> $L/done.txt
