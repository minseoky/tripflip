#!/bin/bash
# FX45: 감사 분할 실행(해상도별) — 서버 8322(bash tools/fx45_srv.sh start). usage: bash tools/fx45_audits.sh <tooltip|ui|layer|resume> [res...]
W=/home/agent/work/tripflip
cd $W
kind=$1; shift
mkdir -p out/fx45
RES=${@:-1280x720 1366x768 844x390 667x375}
for r in $RES; do
  case $kind in
    tooltip) timeout 3000 docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 tools/tooltip_audit.py http://localhost:8322 --res $r > out/fx45/tooltip_$r.log 2>&1; cp out/fx12/tooltip_audit.json out/fx45/tooltip_$r.json ;;
    ui) timeout 3000 docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 tools/ui_audit.py http://localhost:8322 --res $r > out/fx45/ui_$r.log 2>&1 ;;
  esac
  tail -1 out/fx45/${kind}_$r.log
done
