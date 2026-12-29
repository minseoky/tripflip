#!/bin/bash
# RS1: resume_audit 실행기(out/fx10 이 root 소유라 --user 없이).
W=/home/agent/work/tripflip
docker run --rm --network host -v $W:/w -w /w lunch-pw:1 timeout 500 python3 tools/resume_audit.py http://127.0.0.1:8331 2>&1 | tail -${1:-8}
