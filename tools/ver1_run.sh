#!/bin/bash
# VER1 감사 실행기: bash tools/ver1_run.sh <이름> <스크립트.py> [인자...]  → out/ver1/<이름>.log (15분 한도, nice 10)
W=/home/agent/work/tripflip
N=$1; shift
S=$1; shift
mkdir -p $W/out/ver1
timeout 900 nice -n 10 docker run --rm --network host -e BASE=http://localhost:8366 -v $W:/w -w /w lunch-pw:1 python3 tools/$S "$@" > $W/out/ver1/$N.log 2>&1
echo "exit $?" >> $W/out/ver1/$N.log
echo "PASS=$(grep -c '^PASS' $W/out/ver1/$N.log) FAIL=$(grep -c '^FAIL ' $W/out/ver1/$N.log)"
grep '^FAIL ' $W/out/ver1/$N.log | head -15
tail -8 $W/out/ver1/$N.log
