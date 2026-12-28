#!/bin/bash
# FX33 감사 묶음(포트 8309 서버가 떠 있어야 한다). 결과: out/fx33/audit_*.txt
W=/home/agent/work/tripflip
B=http://127.0.0.1:8309
cd $W
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
timeout 900 $D python3 tools/tooltip_audit.py $B --quick > out/fx33/audit_tooltip.txt 2>&1
echo "tooltip $?" >> out/fx33/audit_done.txt
timeout 900 $D python3 tools/layer_audit.py $B > out/fx33/audit_layer.txt 2>&1
echo "layer $?" >> out/fx33/audit_done.txt
timeout 900 $D python3 tools/ui_audit.py $B > out/fx33/audit_ui.txt 2>&1
echo "ui $?" >> out/fx33/audit_done.txt
timeout 900 $D python3 tools/smoke_sw1.py $B > out/fx33/audit_sw1.txt 2>&1
echo "sw1 $?" >> out/fx33/audit_done.txt
BASE=$B timeout 900 $D python3 tools/smoke_c1.py > out/fx33/audit_c1.txt 2>&1
echo "c1 $?" >> out/fx33/audit_done.txt
timeout 900 $D python3 tools/smoke_t1.py BASE=$B > out/fx33/audit_t1.txt 2>&1
echo "t1 $?" >> out/fx33/audit_done.txt
echo ALLDONE >> out/fx33/audit_done.txt
