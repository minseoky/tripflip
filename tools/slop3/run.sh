#!/bin/bash
# SLOP3 감사 실행기: bash tools/slop3/run.sh <이름> <스크립트.py> [인자...]  → out/slop3/<이름>.log (15분 한도, nice 10)
W=/home/agent/work/tripflip
N=$1; shift
S=$1; shift
mkdir -p $W/out/slop3
timeout 900 nice -n 10 docker run --rm --network host -e BASE=http://localhost:8370 -v $W:/w -w /w lunch-pw:1 python3 tools/$S "$@" > $W/out/slop3/$N.log 2>&1
echo "exit $?" >> $W/out/slop3/$N.log
echo "PASS=$(grep -c '^PASS' $W/out/slop3/$N.log) FAIL=$(grep -c '^FAIL ' $W/out/slop3/$N.log)"
grep '^FAIL ' $W/out/slop3/$N.log | head -15
tail -5 $W/out/slop3/$N.log
