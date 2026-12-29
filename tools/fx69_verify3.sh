#!/bin/bash
# FX69 검증 3차: 새 저장소 서버에서 sw1·c1 만(게스트 기록이 남으면 "처음 오는 사용자" 시나리오가 깨진다).
D="docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w"
B=http://localhost:8364
O=/home/agent/work/tripflip/out/fx69
timeout 900 $D lunch-pw:1 python3 tools/smoke_sw1.py BASE=$B > $O/verify3_sw1.log 2>&1
timeout 900 $D -e BASE=$B lunch-pw:1 python3 tools/smoke_c1.py > $O/verify3_c1.log 2>&1
echo done > $O/verify3_done
