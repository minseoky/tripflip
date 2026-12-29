#!/bin/bash
# UIQ7 미검증 스모크 일괄(순차). 로그 out/uiq7/logs/*.log, 끝나면 batch1.done
cd /home/agent/work/tripflip
L=out/uiq7/logs
mkdir -p $L
rm -f $L/batch1.done
B=http://127.0.0.1:8348
bash tools/uiq7_py.sh tools/smoke_sw1.py > $L/sw1.log 2>&1
bash tools/uiq7_py.sh tools/smoke_c1.py > $L/c1.log 2>&1
bash tools/uiq7_py.sh tools/smoke_fx41.py $B > $L/fx41.log 2>&1
bash tools/uiq7_py.sh tools/smoke_fx45.py $B > $L/fx45.log 2>&1
bash tools/uiq7_py.sh tools/layer_audit.py $B > $L/layer.log 2>&1
bash tools/uiq7_py.sh tools/tooltip_audit.py $B > $L/tooltip.log 2>&1
bash tools/uiq7_py.sh tools/ui_audit.py $B > $L/ui.log 2>&1
echo done > $L/batch1.done
