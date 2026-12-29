#!/bin/bash
# FX45: 남은 스모크·감사를 한 줄로 돌린다(서버 8322: bash tools/fx45_srv.sh start). 각 결과는 out/fx45/chain_<이름>.log, 요약은 표준출력.
# usage: bash tools/fx45_chain.sh [이름...]   (이름 생략 시 전부)
W=/home/agent/work/tripflip
cd $W
B=http://localhost:8322
D="docker run --rm --network host -v $W:/w -w /w"
NAMES=${@:-sw1 c1 t1 fx39 fx41 fx42 fx44 fx45 layer resume ui}
for n in $NAMES; do
  L=out/fx45/chain_$n.log
  case $n in
    sw1) timeout 1500 $D lunch-pw:1 python3 tools/smoke_sw1.py BASE=$B > $L 2>&1 ;;
    c1) timeout 1500 $D -e BASE=$B lunch-pw:1 python3 tools/smoke_c1.py > $L 2>&1 ;;
    t1) timeout 1500 $D lunch-pw:1 python3 tools/smoke_t1.py BASE=$B > $L 2>&1 ;;
    fx39) timeout 1500 $D -e BASE=$B lunch-pw:1 python3 tools/smoke_fx39.py pc > $L 2>&1 ;;
    fx41) timeout 1500 $D lunch-pw:1 python3 tools/smoke_fx41.py $B > $L 2>&1 ;;
    fx42) timeout 1500 $D lunch-pw:1 python3 tools/smoke_fx42.py $B > $L 2>&1 ;;
    fx44) timeout 1500 $D lunch-pw:1 python3 tools/smoke_fx44.py $B > $L 2>&1 ;;
    fx45) timeout 2400 $D lunch-pw:1 python3 tools/smoke_fx45.py $B > $L 2>&1 ;;
    layer) timeout 3000 $D lunch-pw:1 python3 tools/layer_audit.py $B > $L 2>&1 ;;
    resume) timeout 3000 $D lunch-pw:1 python3 tools/resume_audit.py $B > $L 2>&1 ;;
    ui) for r in 1280x720 1366x768 1920x1080 844x390 740x360 667x375 390x844; do timeout 3000 $D lunch-pw:1 python3 tools/ui_audit.py $B --res $r >> $L 2>&1; done ;;
  esac
  echo "== $n rc=$? : $(tail -n 2 $L | tr '\n' ' ' | cut -c1-250)"
done
