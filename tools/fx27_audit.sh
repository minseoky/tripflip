#!/bin/bash
# FX27 감사 실행기: bash tools/fx27_audit.sh <이름> <도구.py> [인자...]  → out/fx27/<이름>.log
W=/home/agent/work/tripflip
cd $W
name=$1; shift
timeout 3300 nice docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 "$@" > out/fx27/$name.log 2>&1
echo "$name exit $?" >> out/fx27/summary.log
