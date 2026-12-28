#!/bin/bash
# FX22: 저주 시점 전/후 밸런스(전 종족 × a/c0/c/d × 30시드). 전 = /tmp/fx22_before(엔진만 HEAD), 후 = 현재 트리.
cd /tmp/fx22_before && node tools/bot/depth_audit_v2.mjs --seeds 30 --label fx22_before --out /home/agent/work/tripflip/out/fx22/before.json > /home/agent/work/tripflip/out/fx22/before.md 2> /home/agent/work/tripflip/out/fx22/before.err
cd /home/agent/work/tripflip && node tools/bot/depth_audit_v2.mjs --seeds 30 --label fx22_after --out out/fx22/after.json > out/fx22/after.md 2> out/fx22/after.err
echo done > out/fx22/bal_done.txt
