#!/bin/bash
# SW1: 감사 묶음(서버 8278 이 떠 있어야 한다). 로그는 /tmp/sw1_*.log. usage: bash tools/sw1_audits.sh [v2|v1|all]
W=/home/agent/work/tripflip
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3"
cd $W
M=${1:-all}
rm -f /tmp/sw1_audits.done
if [ "$M" = v2 ] || [ "$M" = all ]; then
  $D tools/ui_audit.py http://localhost:8278 > /tmp/sw1_audit_v2.log 2>&1
  $D tools/resume_audit.py http://localhost:8278 > /tmp/sw1_resume_v2.log 2>&1
  $D tools/tooltip_audit.py http://localhost:8278 --quick > /tmp/sw1_tip_v2.log 2>&1
fi
if [ "$M" = v1 ] || [ "$M" = all ]; then
  $D tools/ui_audit.py http://localhost:8278 --v1 --quick > /tmp/sw1_audit_v1.log 2>&1
  $D tools/resume_audit.py http://localhost:8278 --v1 > /tmp/sw1_resume_v1.log 2>&1
  $D tools/tooltip_audit.py http://localhost:8278 --v1 --quick > /tmp/sw1_tip_v1.log 2>&1
fi
echo done > /tmp/sw1_audits.done
