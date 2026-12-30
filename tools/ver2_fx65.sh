#!/bin/bash
# VER2: FX65 코인별 타격 연출 시트 캡처(포트 8369). usage: bash tools/ver2_fx65.sh [pc|touch] [fx,fx,...]
W=/home/agent/work/tripflip
VP=${1:-pc}
LIST=${2:-burst,fire,shock,star pierce,spore,spike,sonic echo,mirror}
cd $W
IFS=',' read -ra GS <<< "$LIST"
for G in "${GS[@]}"; do
  timeout 120 nice -n 10 docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_fx65.py http://127.0.0.1:8369 $VP shots "$G" 2>&1 | tail -1
  python3 tools/fx65_sheet.py $VP shots | tail -1
done
