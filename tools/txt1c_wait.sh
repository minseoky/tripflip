#!/bin/bash
# txt1c_audit.sh 가 일곱 묶음을 다 마칠 때까지 기다렸다가 요약을 출력한다.
L=/home/agent/work/tripflip/out/txt1c/audit_summary.log
while [ "$(grep -c '^rc=' $L)" -lt 7 ]; do sleep 30; done
cat $L
