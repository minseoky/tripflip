#!/bin/bash
# SLOP2 종료 후 SLOP3 (FX73 은 주인님 재확인 전까지 보류)
cd /home/agent/work/tripflip
until [ -f .done/SLOP2_reviewer_persona ]; do sleep 60; done
MAXT=250 bash tools/run_agents.sh sonnet SLOP3_apply_reviewer_verdicts >/dev/null 2>&1
