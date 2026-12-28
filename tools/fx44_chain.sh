#!/bin/bash
# FX44 검증 체인(포트 8321 서버가 떠 있어야 한다). 결과는 /tmp/fx44_chain.log
D="docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1"
B=http://localhost:8321
: > /tmp/fx44_chain.log
run() { echo "=== $1" >> /tmp/fx44_chain.log; shift; timeout 900 "$@" >> /tmp/fx44_chain.log 2>&1; echo "exit $?" >> /tmp/fx44_chain.log; }
run tooltip_audit $D python3 tools/tooltip_audit.py $B --quick
run layer_audit $D python3 tools/layer_audit.py $B
run ui_audit $D python3 tools/ui_audit.py $B --quick
run smoke_sw1 $D python3 tools/smoke_sw1.py BASE=$B
run smoke_c1 $D env BASE=$B python3 tools/smoke_c1.py
run smoke_t1 $D python3 tools/smoke_t1.py BASE=$B
echo DONE >> /tmp/fx44_chain.log
