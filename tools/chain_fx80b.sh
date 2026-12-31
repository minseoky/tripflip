#!/bin/bash
# 릴리스 게이트가 끝난 뒤 FX80b 실행(병렬 금지 규칙)
cd /home/agent/work/tripflip
sleep 60
while pgrep -f "tools/release.sh" >/dev/null; do sleep 30; done
MAXT=120 bash tools/run_agents.sh sonnet FX80b_finish_verification
