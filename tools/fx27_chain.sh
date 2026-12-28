#!/bin/bash
# FX27 검수 묶음(서버 8298 필요: bash tools/fx27_srv.sh start). 로그 out/fx27/<이름>.log, 요약 out/fx27/summary.log
W=/home/agent/work/tripflip
B=http://localhost:8298
cd $W
: > out/fx27/summary.log
a() { bash tools/fx27_audit.sh "$@"; }
a layer tools/layer_audit.py $B
for r in 1280x720 1366x768 1920x1080 844x390 740x360 667x375 390x844; do a ui_$r tools/ui_audit.py $B --res $r; done
for r in 1280x720 844x390 390x844; do a tip_$r tools/tooltip_audit.py $B --res $r; done
a sw1 tools/smoke_sw1.py BASE=$B
a t1 tools/smoke_t1.py BASE=$B
BASE=$B a c1 tools/smoke_c1.py
echo finished >> out/fx27/summary.log
