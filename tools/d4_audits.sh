#!/bin/bash
# D4: 감사 묶음(서버 8288 이 떠 있어야 한다). 로그는 out/d4/audit_*.log. usage: bash tools/d4_audits.sh
W=/home/agent/work/tripflip
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3"
cd $W
mkdir -p out/d4
rm -f out/d4/audits.done
$D tools/ui_audit.py http://localhost:8288 > out/d4/audit_ui.log 2>&1
$D tools/tooltip_audit.py http://localhost:8288 --quick > out/d4/audit_tip.log 2>&1
$D tools/layer_audit.py http://localhost:8288 > out/d4/audit_layer.log 2>&1
$D tools/resume_audit.py http://localhost:8288 > out/d4/audit_resume.log 2>&1
echo done > out/d4/audits.done
