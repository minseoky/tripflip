#!/bin/bash
cd /home/agent/work/tripflip
# 서사(문구) 와 세이브 계열을 병렬로, 이후 치환·규칙 변경은 직렬로.
( MAXT=250 bash tools/run_agents.sh fable STORY0_narrative_alignment >/dev/null 2>&1 ) &
( MAXT=250 bash tools/run_agents.sh sonnet SV1_pending_snapshot >/dev/null 2>&1
  MAXT=250 bash tools/run_agents.sh sonnet RS1_result_stats >/dev/null 2>&1
  MAXT=200 bash tools/run_agents.sh sonnet CX1_event_codex >/dev/null 2>&1 ) &
wait
MAXT=300 bash tools/run_agents.sh sonnet CUR1_house_chip_currency >/dev/null 2>&1
MAXT=350 bash tools/run_agents.sh sonnet BUST1_bust_no_exception >/dev/null 2>&1
