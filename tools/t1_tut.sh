#!/bin/bash
# T1: (허브에서) 튜토리얼 시작(1280x720 기준 좌표). 타이틀이면 게스트 로그인부터. usage: bash tools/t1_tut.sh
P=/home/agent/work/tripflip/tools/pt.sh
if $P t1 info | grep -q '"scene": "title"'; then
  $P t1 click 640 385 >/dev/null
  $P t1 click 710 450 >/dev/null
  $P t1 wait 1500 >/dev/null
fi
$P t1 click 1072 466 >/dev/null
$P t1 wait 4000
