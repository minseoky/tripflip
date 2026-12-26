#!/bin/sh
# Playwright 도커 실행 래퍼: sh tools/pw.sh <script.py> [KEY=VALUE ...]  (KEY=VALUE 는 스크립트 안에서 환경변수로 적용)
exec docker run --rm --network host -e BASE=http://localhost:8236 \
  -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 "tools/$@"
