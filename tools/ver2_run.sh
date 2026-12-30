#!/bin/bash
# VER2 캡처/감사 실행기: bash tools/ver2_run.sh <이름> <스크립트.py> [인자...]  → out/ver2/<이름>.log (15분 한도, nice 10, 포트 8369)
W=/home/agent/work/tripflip
N=$1; shift
S=$1; shift
mkdir -p $W/out/ver2
timeout 900 nice -n 10 docker run --rm --network host -e BASE=http://localhost:8369 -v $W:/w -w /w lunch-pw:1 python3 tools/$S "$@" > $W/out/ver2/$N.log 2>&1
echo "exit $?" >> $W/out/ver2/$N.log
echo "PASS=$(grep -c '^PASS' $W/out/ver2/$N.log) FAIL=$(grep -c '^FAIL ' $W/out/ver2/$N.log)"
grep '^FAIL ' $W/out/ver2/$N.log | head -15
tail -8 $W/out/ver2/$N.log
