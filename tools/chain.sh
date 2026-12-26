#!/bin/sh
# 사용: sh tools/chain.sh <체인이름> "<Q브리프들 공백구분>" "<S브리프>" "<기다릴 done 마커들>"
# 예) sh tools/chain.sh c1 "Q1" "S1" ""
cd /home/agent/work/rlyeh || exit 1
NAME="$1"; QS="$2"; S="$3"; WAITS="$4"
mkdir -p logs .done
TOOLS_Q='Read,Write,Edit,Bash(node *),Bash(ls *),Bash(cat *),Bash(mkdir *),Bash(wc *),Bash(grep *),Bash(cd *)'
TOOLS_S='Read,Write,Edit,Bash(node *),Bash(npm *),Bash(ls *),Bash(cat *),Bash(mkdir *),Bash(wc *),Bash(grep *),Bash(cd *),Bash(cp *),Bash(python3 *)'
for q in $QS; do
  if [ ! -f .done/$q ]; then
    cat briefs/$q.md | claude -p "위 작업 지시서대로 수행하라. 질문하지 말 것." --model opus --allowedTools "$TOOLS_Q" --permission-mode acceptEdits --max-turns 120 --no-session-persistence > logs/$q.log 2>&1
    touch .done/$q
  fi
done
if [ -n "$S" ]; then
  for w in $WAITS; do
    while [ ! -f .done/$w ]; do sleep 20; done
  done
  if [ ! -f .done/$S ]; then
    cat briefs/$S.md | claude -p "위 작업 지시서대로 수행하라. 질문하지 말 것. 모든 테스트가 통과할 때까지 반복하라." --model sonnet --allowedTools "$TOOLS_S" --permission-mode acceptEdits --max-turns 200 --no-session-persistence > logs/$S.log 2>&1
    touch .done/$S
  fi
fi
echo "chain $NAME done $(date +%H:%M)" >> logs/chains.log
