#!/bin/bash
# TXT1c: layer_audit·tooltip_audit·ui_audit·smoke_sw1·smoke_c1·smoke_t1·resume_audit (포트 8290) — 위반 줄만 출력. 로그는 out/txt1c_logs/.
# usage: bash tools/txt1c_audit.sh [이름 ...]   (서버: bash tools/txt1c_srv.sh start)
W=/home/agent/work/tripflip
cd $W
L=out/txt1c_logs
mkdir -p $L
B=http://localhost:8290
LIST=${@:-layer_audit tooltip_audit ui_audit resume_audit smoke_sw1 smoke_c1 smoke_t1}
for T in $LIST; do
  echo "== $T"
  case $T in
    layer_audit|tooltip_audit|ui_audit|resume_audit)
      timeout 1700 docker run --rm --network host -v $W:/w -w /w -e HOME=/tmp lunch-pw:1 python3 tools/$T.py $B > $L/$T.log 2>&1
      echo "rc=$? ok lines: $(grep -c '^ok' $L/$T.log)"
      grep -v '^ok' $L/$T.log | grep -v 'PermissionError\|Traceback\|File "\|json.dump\|\^\^\^\|main()' | head -8 ;;
    smoke_t1)
      timeout 1700 docker run --rm --network host -v $W:/w -w /w --user 1000:1000 -e HOME=/tmp lunch-pw:1 python3 tools/smoke_t1.py BASE=$B VP=pc > $L/$T.log 2>&1
      echo "rc=$?"; tail -3 $L/$T.log ;;
    *)
      timeout 1700 docker run --rm --network host -v $W:/w -w /w --user 1000:1000 -e HOME=/tmp -e BASE=$B lunch-pw:1 python3 tools/$T.py BASE=$B > $L/$T.log 2>&1
      echo "rc=$?"; tail -4 $L/$T.log ;;
  esac
done
