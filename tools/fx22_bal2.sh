#!/bin/bash
# FX22: 저주 시작 시나리오(CUR1_DOSE=8: 시작 저주 1장) 전/후 + 저주 계측. 정책 a/c0/c/d 중 c0·c·d, 6종족×20시드.
cd /tmp/fx22_before && CUR1_DOSE=8 node tools/bot/depth_audit_v2.mjs --policies c0,c,d --seeds 20 --label fx22d8_before --out /home/agent/work/tripflip/out/fx22/d8_before.json > /home/agent/work/tripflip/out/fx22/d8_before.md 2> /home/agent/work/tripflip/out/fx22/d8_before.err
cd /home/agent/work/tripflip && CUR1_DOSE=8 node tools/bot/depth_audit_v2.mjs --policies c0,c,d --seeds 20 --label fx22d8_after --out out/fx22/d8_after.json > out/fx22/d8_after.md 2> out/fx22/d8_after.err
echo done > out/fx22/bal2_done.txt
