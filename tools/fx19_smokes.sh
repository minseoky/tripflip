#!/bin/bash
# FX19: smoke_k13 / smoke_c1 / smoke_sw1 (포트 8282) 요약. out/ 하위 폴더가 root 소유라 --user 없이 실행.
W=/home/agent/work/tripflip
cd $W
for S in k13 c1 sw1; do
  timeout 280 docker run --rm --network host -v $W:/w -w /w -e HOME=/tmp -e BASE=http://localhost:8282 lunch-pw:1 python3 tools/smoke_$S.py http://localhost:8282 > /tmp/fx19_s_$S.log 2>&1
  echo "$S exit=$? fail=$(grep -c '^FAIL' /tmp/fx19_s_$S.log) pass=$(grep -c '^PASS' /tmp/fx19_s_$S.log)"
  grep '^FAIL\|Error' /tmp/fx19_s_$S.log | head -3
done
