#!/bin/bash
# 큐: FX60 종료 후 FX63(전체 피해 묶음) → (FX64 기획 완료 대기) → FX65(코인별 타격 연출 구현)
cd /home/agent/work/tripflip
until [ -f .done/FX60_hp_block_bar_colors ]; do sleep 60; done
MAXT=200 bash tools/run_agents.sh sonnet FX63_aoe_simultaneous_damage >/dev/null 2>&1
until [ -f .done/FX64_hit_fx_design ]; do sleep 60; done
MAXT=350 bash tools/run_agents.sh sonnet FX65_hit_fx_implementation >/dev/null 2>&1
