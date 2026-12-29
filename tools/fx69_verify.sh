#!/bin/bash
# FX69 검증 일괄(포트 8364 서버가 떠 있어야 함). 결과: out/fx69/verify_*.log
D="docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w"
B=http://localhost:8364
O=/home/agent/work/tripflip/out/fx69
timeout 500 $D lunch-pw:1 python3 tools/smoke_sw1.py BASE=$B > $O/verify_sw1.log 2>&1
timeout 500 $D -e BASE=$B lunch-pw:1 python3 tools/smoke_c1.py > $O/verify_c1.log 2>&1
timeout 500 $D lunch-pw:1 python3 tools/smoke_t1.py BASE=$B > $O/verify_t1.log 2>&1
timeout 500 $D lunch-pw:1 python3 tools/tooltip_audit.py $B --fx41 > $O/verify_fx41.log 2>&1
timeout 580 $D lunch-pw:1 python3 tools/ui_audit.py $B --quick > $O/verify_ui.log 2>&1
timeout 580 $D lunch-pw:1 python3 tools/tooltip_audit.py $B --quick > $O/verify_tip.log 2>&1
timeout 580 $D lunch-pw:1 python3 tools/layer_audit.py $B > $O/verify_layer.log 2>&1
timeout 580 $D lunch-pw:1 python3 tools/resume_audit.py $B > $O/verify_resume.log 2>&1
echo done > $O/verify_done
