#!/bin/bash
# 큐: SLOP2(검수관, 지금 시작) / BAL12 종료 후 FX73(에코 단일 복제) → SLOP2 종료 후 SLOP3(판정 적용)
cd /home/agent/work/tripflip
until [ -f .done/BAL12_remeasure_current ]; do sleep 60; done
MAXT=150 bash tools/run_agents.sh sonnet FX73_echo_single_clone >/dev/null 2>&1
until [ -f .done/SLOP2_reviewer_persona ]; do sleep 60; done
MAXT=250 bash tools/run_agents.sh sonnet SLOP3_apply_reviewer_verdicts >/dev/null 2>&1
