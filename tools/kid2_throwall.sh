#!/bin/bash
# KID2 막 던지기: 손패 5칸 자리(800→480)를 오른쪽부터 끌어 올린다(비어 있는 칸은 헛손질). 정산은 누르지 않는다.
P=/home/agent/work/tripflip/tools/pt.sh
$P kid2 drag 800 622 500 400 >/dev/null
$P kid2 wait 800 >/dev/null
$P kid2 drag 720 622 500 400 >/dev/null
$P kid2 wait 800 >/dev/null
$P kid2 drag 640 622 500 400 >/dev/null
$P kid2 wait 800 >/dev/null
$P kid2 drag 560 622 500 400 >/dev/null
$P kid2 wait 800 >/dev/null
$P kid2 drag 480 622 500 400 >/dev/null
$P kid2 wait 800 >/dev/null
$P kid2 shot
