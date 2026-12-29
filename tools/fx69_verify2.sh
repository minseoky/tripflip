#!/bin/bash
# FX69 검증 2차: 1차에서 타임아웃·중단된 항목만 하나씩 순서대로(공유 컨테이너라 겹치지 않게).
D="docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w"
B=http://localhost:8364
O=/home/agent/work/tripflip/out/fx69
timeout 900 $D lunch-pw:1 python3 tools/smoke_sw1.py BASE=$B > $O/verify2_sw1.log 2>&1
timeout 900 $D -e BASE=$B lunch-pw:1 python3 tools/smoke_c1.py > $O/verify2_c1.log 2>&1
timeout 1200 $D lunch-pw:1 python3 tools/layer_audit.py $B > $O/verify2_layer.log 2>&1
timeout 1200 $D lunch-pw:1 python3 tools/resume_audit.py $B > $O/verify2_resume.log 2>&1
echo done > $O/verify2_done
