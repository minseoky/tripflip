#!/bin/bash
# 큐: FX68·CUR1 종료 후 FX70(종족 패시브 → 시작 유물 통합) 자동 시작 — relics/species/tuning 직렬
cd /home/agent/work/tripflip
until [ -f .done/FX68_bad_vibe_term_unify ] && [ -f .done/CUR1_house_chip_currency ]; do sleep 60; done
MAXT=250 bash tools/run_agents.sh sonnet FX70_species_passive_to_starter_relic >/dev/null 2>&1
