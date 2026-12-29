#!/bin/bash
# BAL10: 디렉터리의 덱 파일 전부를 차례로 측정. 사용: tools/bot/bal10_batch.sh <덱 디렉터리> <결과 디렉터리> [시드수=60] [seed0=8100]
cd "$(dirname "$0")/../.." || exit 1
mkdir -p "$2"
for f in "$1"/*.json; do
  n=$(basename "$f" .json)
  [ -f "$2/$n.done" ] || bash tools/bot/bal10_deck.sh "$f" "$2/$n.json" "${3:-60}" "${4:-8100}"
done
echo done > "$2/all.done"
