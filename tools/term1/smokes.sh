#!/bin/bash
# TERM1 스모크 묶음(서버 8312 필요: bash tools/term1/srv.sh start). 로그 out/term1/smoke_*.log, 요약 out/term1/smoke_summary.log
W=/home/agent/work/tripflip
B=http://localhost:8312
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
cd $W
mkdir -p out/term1
: > out/term1/smoke_summary.log
timeout 560 nice $D python3 tools/smoke_sw1.py BASE=$B > out/term1/smoke_sw1.log 2>&1; echo "sw1 exit $?" >> out/term1/smoke_summary.log
timeout 560 nice $D env BASE=$B python3 tools/smoke_c1.py > out/term1/smoke_c1.log 2>&1; echo "c1 exit $?" >> out/term1/smoke_summary.log
echo finished >> out/term1/smoke_summary.log
