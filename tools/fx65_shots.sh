#!/bin/bash
# FX65 캡처 일괄: 컨테이너에서 원형 묶음별로 찍고(60초 한도 안) 호스트에서 시트로 합친다.
# usage: bash tools/fx65_srv.sh start; bash tools/fx65_shots.sh [pc|touch] [shots|group|boss] [fx,fx,...]
W=/home/agent/work/tripflip
VP=${1:-pc}
MODE=${2:-shots}
LIST=${3:-burst,fire,shock,star pierce,spore,spike,sonic echo,mirror,jackpot,hex shadow,chaos slash,blunt}
cd $W
for G in $LIST; do
  timeout 120 docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_fx65.py http://127.0.0.1:8360 $VP $MODE $G 2>&1 | tail -2
  python3 tools/fx65_sheet.py $VP $MODE | tail -4
done
