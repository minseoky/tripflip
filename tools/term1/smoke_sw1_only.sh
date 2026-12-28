#!/bin/bash
W=/home/agent/work/tripflip
cd $W
timeout 560 nice docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_sw1.py BASE=http://localhost:8312 > out/term1/smoke_sw1_b.log 2>&1; echo "sw1(b) exit $?" >> out/term1/smoke_summary.log
