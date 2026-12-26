#!/bin/bash
# 사용: tools/run_agents.sh <브리프 이름...>  (briefs/<이름>.md 를 sonnet 에이전트로 병렬 실행, 로그 logs/<이름>.log, 마커 .done/<이름>)
cd /home/agent/work/rlyeh; mkdir -p logs .done
for n in "$@"; do
  ( cat briefs/$n.md | claude -p "위 작업 지시서대로 수행하라. 질문하지 말 것." --model sonnet --allowedTools "Read,Write,Edit,Bash(python3 *),Bash(ls *),Bash(cat *),Bash(grep *),Bash(cd *),Bash(wc *)" --permission-mode acceptEdits --max-turns 60 --no-session-persistence > logs/$n.log 2>&1; echo done > .done/$n ) &
done
wait
