#!/bin/bash
# UIQ5: tooltip_audit 를 또렷 글꼴로(서버 8343 필요). usage: bash tools/uiq5_audit.sh [추가 인자: --quick --only battle_v2 ...]
W=/home/agent/work/tripflip
cd $W
timeout 550 docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 tools/tooltip_audit.py http://127.0.0.1:8343 --clean "$@" 2>&1 | tail -25
