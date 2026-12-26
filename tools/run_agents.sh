#!/bin/bash
# 사용: tools/run_agents.sh <model> <brief...>   (병렬; 완료 시 .done/<brief>)
cd /home/agent/work/tripflip; mkdir -p logs .done
M=$1; shift
TOOLS="Read,Write,Edit,Bash(node *),Bash(npm *),Bash(python3 *),Bash(ls *),Bash(cat *),Bash(mkdir *),Bash(grep *),Bash(cd *),Bash(wc *),Bash(cp *),Bash(mv *),Bash(rm *),Bash(sh *),Bash(bash *),Bash(tools/*),Bash(docker run *),Bash(curl *),Bash(kill *),Bash(STORE_DIR=*),Bash(sleep *)"
for n in "$@"; do
  rm -f .done/$n
  ( cat briefs/$n.md | claude -p "위 작업 지시서대로 수행하라. 질문하지 말 것. 이미지를 직접 열어 보고 판단하라. (공통 맥락은 briefs/CONTEXT.md)" --model $M --allowedTools "$TOOLS" --permission-mode acceptEdits --max-turns ${MAXT:-250} --no-session-persistence > logs/$n.log 2>&1; echo done > .done/$n ) &
done
wait
