#!/bin/bash
# usage: bash tools/txt1c_wait.sh <로그 파일> <끝 표식 개수(rc= 줄)>  — 감사 묶음이 끝날 때까지 기다렸다가 로그를 출력한다.
L=${1:-/home/agent/work/tripflip/out/txt1c/audit_summary.log}
N=${2:-7}
while [ "$(grep -c '^rc=' $L)" -lt "$N" ]; do sleep 20; done
cat $L
