#!/bin/bash
# 큐: FX59 종료 후 FX62(보상 소모품 태그 가림) 자동 시작 — picker/reward 직렬
cd /home/agent/work/tripflip
until [ -f .done/FX59_shop_upgrade_once_and_flicker ]; do sleep 60; done
MAXT=180 bash tools/run_agents.sh sonnet FX62_reward_item_tag_overlap >/dev/null 2>&1
