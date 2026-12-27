#!/bin/bash
# FX11 캡처: bash tools/fx11_flow.sh <size 1280x720|844x390> <mouse|touch> <tag> <branch: buy|leave|pass|hand> <seed>
W=/home/agent/work/tripflip
SZ=$1; MODE=$2; TAG=$3; BR=$4; SEED=${5:-7}
S=fx11
VW=${SZ%x*}; VH=${SZ#*x}
OUT=$W/out/fx11; mkdir -p $OUT
P=$W/tools/pt.sh
sh_() { cp "$($P $S shot | python3 -c 'import sys,json;print(json.load(sys.stdin)["shot"])')" "$OUT/$1.png"; }
# canvas(640x360) -> screen
cx() { python3 -c "k=$VH/360; print(int($1*k+($VW-640*k)/2))"; }
cy() { python3 -c "print(int($1*$VH/360))"; }
tap() { if [ "$MODE" = touch ]; then $P $S tap $(cx $1) $(cy $2) >/dev/null; else $P $S click $(cx $1) $(cy $2) >/dev/null; fi; }
$P $S stop >/dev/null
$P $S start http://127.0.0.1:8261 $SZ $MODE >/dev/null
python3 -c "print(open('$W/tools/fx11_inject.js').read().replace('window.__seed || 7', '$SEED'))" > $W/out/fx11/tmp/inj_$SEED.js
$P $S evalfile out/fx11/tmp/inj_$SEED.js | head -c 150; echo
$P $S wait 2200 >/dev/null
tap 264 198   # 해설 카드 "해설 끄기"(있으면)
$P $S wait 400 >/dev/null
sh_ ${TAG}_${BR}_1_choose
case $BR in
  buy|leave) tap 320 254 ;;
  hand) tap 320 286 ;;
  pass) tap 320 318 ;;
esac
$P $S wait 2800 >/dev/null
sh_ ${TAG}_${BR}_2_result
if [ $BR = buy ] || [ $BR = leave ]; then
  tap 556 288            # 상점으로
  $P $S wait 1500 >/dev/null
  sh_ ${TAG}_${BR}_3_shop
  if [ $BR = buy ]; then tap 207 94; if [ "$MODE" = touch ]; then $P $S wait 400 >/dev/null; tap 207 94; fi; else tap 584 320; fi
  $P $S wait 2500 >/dev/null
  sh_ ${TAG}_${BR}_4_end
  tap 556 288            # 계속
else
  tap 556 288
fi
$P $S wait 1200 >/dev/null
sh_ ${TAG}_${BR}_5_after
$P $S stop >/dev/null
