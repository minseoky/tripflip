#!/bin/bash
# D2: smoke_sw1 을 포트 8291 서버(tools/d2_srv.sh)에 대해 실행하고 요약한다. (ui_audit: python3 tools/ui_audit.py http://localhost:8291)
W=/home/agent/work/tripflip
cd $W
timeout 280 docker run --rm --network host -v $W:/w -w /w -e HOME=/tmp lunch-pw:1 python3 tools/smoke_sw1.py BASE=http://localhost:8291 > /tmp/d2_sw1.log 2>&1
echo "sw1 exit=$? pass=$(grep -c '^PASS' /tmp/d2_sw1.log) fail=$(grep -c '^FAIL' /tmp/d2_sw1.log)"
grep '^FAIL\|Error' /tmp/d2_sw1.log | head -5
tail -3 /tmp/d2_sw1.log
