#!/usr/bin/env bash
# INTRO4B 임시: 시트·경계 쌍·MAD 일괄 생성
set -e
cd "$(dirname "$0")/../.."
S="nice -n 19 python3 tools/intro3d/_4b_sheet.py"
O=out/intro4b
$S sheet $O/sheet_overview.png 0 1499 30 --cols 10 --cell 192
$S sheet $O/sheet_c3_a.png 330 419 3 --cols 6 --cell 320
$S sheet $O/sheet_c3_b.png 420 509 3 --cols 6 --cell 320
$S sheet $O/sheet_c4_a.png 510 569 2 --cols 6 --cell 320
$S sheet $O/sheet_c4_b.png 570 629 2 --cols 6 --cell 320
$S sheet $O/sheet_c5_a.png 630 764 5 --cols 6 --cell 320
$S sheet $O/sheet_c5_b.png 765 899 5 --cols 6 --cell 320
$S sheet $O/sheet_c6.png 900 1109 7 --cols 6 --cell 320
$S sheet $O/sheet_c7c8.png 1110 1499 13 --cols 6 --cell 320
for p in "179 180" "329 330" "401 402" "455 456" "509 510" "629 630" "899 900" "1109 1110" "1289 1290" "537 539" "552 562" "593 600" "599 601"; do
  set -- $p
  $S pair $O/pair_${1}_${2}.png $1 $2
done
$S mad 0 1499 > $O/mad.txt
echo done
