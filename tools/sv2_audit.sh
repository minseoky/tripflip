#!/bin/bash
# SV2: resume_audit 분할 실행. usage: bash tools/sv2_audit.sh <only-substring>
cd /home/agent/work/tripflip
mkdir -p out/sv2
docker run --rm --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/w -w /w lunch-pw:1 python3 tools/resume_audit.py http://127.0.0.1:8260 --only "$1"
