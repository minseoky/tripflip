#!/bin/bash
# VER2b 일괄 캡처(포트 8379): bash tools/ver2b_batch.sh [이름,이름,...] [WxH,...]
#  ev(이벤트 칩·결과) shop(면 강화 후 상점) reward(소모품 카드) fx74(분홍 칩) hit(타격 연출 4프레임)
W=/home/agent/work/tripflip
B=http://127.0.0.1:8379
cd $W
IFS=',' read -ra NAMES <<< "${1:-ev,shop,reward,fx74,hit}"
IFS=',' read -ra RES <<< "${2:-1280x720,1366x768,844x390}"
for R in "${RES[@]}"; do
  M=pc; [ "${R%%x*}" -lt 900 ] && M=touch
  for N in "${NAMES[@]}"; do
    echo "== $N $R"
    case $N in
      ev) bash tools/ver2b_run.sh ev $R fx56_shots.py $B $M EV_ominous_gift,EV_gacha_machine,EV_curse_market ;;
      shop) bash tools/ver2b_run.sh shop $R smoke_fx59.py $B $M ;;
      reward) bash tools/ver2b_run.sh reward $R smoke_fx62.py $B $M after ;;
      fx74) bash tools/ver2b_run.sh fx74 $R fx74_shots.py $B ;;
      hit) for G in burst,fire,shock spike,blunt,mirror pierce,star,spore sonic,hex,chaos; do
             bash tools/ver2b_run.sh hit $R smoke_fx65.py $B $M shots $G
             FX65_OUT=$W/out/ver2b/$R/fx65 python3 tools/fx65_sheet.py $M shots | tail -3
           done ;;
    esac
  done
done
