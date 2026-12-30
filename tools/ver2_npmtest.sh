#!/bin/bash
# VER2: npm test 전체(nice 10) → out/ver2/npm_test.log
W=/home/agent/work/tripflip
cd $W
nice -n 10 npm test > $W/out/ver2/npm_test.log 2>&1
echo "exit $?" >> $W/out/ver2/npm_test.log
grep -E "^# (tests|pass|fail|cancelled)" $W/out/ver2/npm_test.log
grep -E "^not ok" $W/out/ver2/npm_test.log | head -20
