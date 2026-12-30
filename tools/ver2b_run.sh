#!/bin/bash
# VER2b 실행기: bash tools/ver2b_run.sh <이름> <WxH> <스크립트.py> [인자...] → out/ver2b/<이름>_<WxH>.log (nice 10, 포트 8379)
W=/home/agent/work/tripflip
N=$1; R=$2; S=$3; shift 3
mkdir -p $W/out/ver2b
L=$W/out/ver2b/${N}_$R.log
timeout 280 nice -n 10 docker run --rm --network host -e BASE=http://localhost:8379 -v $W:/w -w /w lunch-pw:1 python3 tools/ver2b_wrap.py $R $S "$@" > $L 2>&1
echo "exit $?" >> $L
echo "PASS=$(grep -c '^PASS' $L) FAIL=$(grep -c '^FAIL ' $L) shots=$(grep -c '^shot' $L)"
grep -E '^FAIL |rror|Traceback' $L | head -8
tail -3 $L
