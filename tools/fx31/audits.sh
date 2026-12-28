#!/bin/bash
# FX31 감사 묶음(서버 8307 가 떠 있어야 함): tooltip·layer·ui·resume·sw1·c1·t1. 로그는 out/fx31/audit_*.log
W=/home/agent/work/tripflip
B=http://127.0.0.1:8307
cd $W
run() { # name cmd...
  n=$1; shift
  echo "== $n"
  timeout 900 "$@" > out/fx31/audit_$n.log 2>&1
  echo "exit $?"; tail -4 out/fx31/audit_$n.log
}
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
[ "$1" = tooltip ] && run tooltip $D python3 tools/tooltip_audit.py $B --quick
[ "$2" != skiplayer ] && run layer $D python3 tools/layer_audit.py $B
run ui $D python3 tools/ui_audit.py $B --quick
run resume $D python3 tools/resume_audit.py $B
run c1 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_c1.py
run t1 $D python3 tools/smoke_t1.py BASE=$B
run sw1 $D python3 tools/smoke_sw1.py $B
