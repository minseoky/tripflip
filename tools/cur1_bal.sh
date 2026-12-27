#!/bin/bash
# CUR1: 저주 시작 시나리오 재측정(정책 c·c0, 6종족×20시드). 결과 out/cur1/bal_*.md
cd /home/agent/work/tripflip
mkdir -p out/cur1
CUR1_DOSE=0 node tools/bot/depth_audit_v2.mjs --policies c0,c --seeds 20 --label cur1_dose0 --out out/cur1/bal_dose0.json > out/cur1/bal_dose0.md 2> out/cur1/bal_dose0.err
CUR1_DOSE=8 node tools/bot/depth_audit_v2.mjs --policies c0,c --seeds 20 --label cur1_dose8 --out out/cur1/bal_dose8.json > out/cur1/bal_dose8.md 2> out/cur1/bal_dose8.err
CUR1_DOSE=8 CUR1_NOCURSE=1 node tools/bot/depth_audit_v2.mjs --policies c0,c --seeds 20 --label cur1_dose8nc --out out/cur1/bal_dose8nc.json > out/cur1/bal_dose8nc.md 2> out/cur1/bal_dose8nc.err
echo done > out/cur1/bal_done.txt
