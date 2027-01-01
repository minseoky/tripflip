#!/usr/bin/env bash
# INTRO4B 임시: 손 주석 크롭·손가락 분리 측정·MAD 목록
set -e
cd "$(dirname "$0")/../.."
P="nice -n 19 python3 tools/intro3d/_4b_hand.py"
O=out/intro4b
$P mad --top 40 --thr 6 > $O/mad_summary.txt
$P annot 345 $O/hand_annot_01_c3_reach_f345.png --hand R --note "C3 reach_open: dorsal view, fingers straight"
$P annot 368 $O/hand_annot_02_c3_pinch_f368.png --hand R --note "C3 pinch amber f368"
$P annot 390 $O/hand_annot_03_c3_flip_f390.png --hand R --note "C3 palm flip toward mouth f390"
$P annot 400 $O/hand_annot_04_c3_lefthand_f400.png --hand L --note "C3 left hand rest_open on desk (static 180 f)"
$P annot 480 $O/hand_annot_05_c3_pinch_c_f480.png --hand R --note "C3 pinch cyan f480"
$P annot 520 $O/hand_annot_06_c4_tomouth_f520.png --hand R --note "C4 1P candy to mouth f520"
$P annot 542 $O/hand_annot_07_c4_nearlens_f542.png --hand R --note "C4 hand at lens bottom f542"
$P annot 575 $O/hand_annot_08_c4_reachbag_f575.png --hand R --note "C4 reach bag f575 (rest_open/reach_open)"
$P annot 629 $O/hand_annot_09_c4_hero_f629.png --hand R --note "C4/C5 hero hold_bag f629"
$P annot 680 $O/hand_annot_10_c5_melt_f680.png --hand R --note "C5 melt 1st stage f680"
$P annot 765 $O/hand_annot_11_c5_blob_f765.png --hand R --note "C5 2nd stage f765 (pink lump)"
for f in 345 368 390 480 575 629 660; do $P fingers $f R; done
$P fingers 400 L
echo done
