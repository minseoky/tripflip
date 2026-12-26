#!/bin/bash
# 사용: tools/run_fable.sh <브리프이름...>  (fable, 병렬)
cd /home/agent/work/tripflip; mkdir -p logs .done
for n in "$@"; do
  ( cat briefs/$n.md | claude -p "위 작업 지시서대로 수행하라. 질문하지 말 것. 이미지를 직접 열어 보고 판단하라." --model fable --allowedTools "Read,Write,Edit,Bash(node *),Bash(python3 *),Bash(ls *),Bash(cat *),Bash(mkdir *),Bash(grep *),Bash(cd *),Bash(wc *),Bash(cp *)" --permission-mode acceptEdits --max-turns 150 --no-session-persistence > logs/$n.log 2>&1; echo done > .done/$n ) &
done
wait
