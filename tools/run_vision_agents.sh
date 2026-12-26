#!/bin/bash
cd /home/agent/work/rlyeh; mkdir -p logs .done
for n in "$@"; do
  ( cat briefs/$n.md | claude -p "위 작업 지시서대로 수행하라. 질문하지 말 것. 이미지를 직접 열어 보고 판단하라." --model sonnet --allowedTools "Read,Write,Edit,Bash(python3 *),Bash(ls *),Bash(cat *),Bash(grep *),Bash(cd *),Bash(wc *)" --permission-mode acceptEdits --max-turns 80 --no-session-persistence > logs/$n.log 2>&1; echo done > .done/$n ) &
done
wait
