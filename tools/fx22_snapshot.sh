#!/bin/bash
# FX22: 밸런스 전/후 비교용 — 현재 작업 트리 사본에서 엔진(src/shared/v2/battle.js)만 HEAD(턴 시작 저주 토스)로 되돌린다.
cd /home/agent/work/tripflip
rm -rf /tmp/fx22_before
mkdir -p /tmp/fx22_before/out
tar --exclude=./out --exclude=./.git --exclude=./node_modules -cf - . | tar -xf - -C /tmp/fx22_before
git show HEAD:src/shared/v2/battle.js > /tmp/fx22_before/src/shared/v2/battle.js
mkdir -p out/fx22
echo ok
