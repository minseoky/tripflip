#!/bin/bash
# UIQ5: 픽셀/또렷 캡처 일괄(서버 8343 필요). usage: bash tools/uiq5_run.sh <장면,...|all> [pc|touch ...]
#   예) bash tools/uiq5_run.sh all pc touch   /   bash tools/uiq5_run.sh settings,codex pc
W=/home/agent/work/tripflip
cd $W
only=$1; shift
[ "$only" = all ] && only=""
modes=${@:-pc touch}
for m in $modes; do
  for fm in pixel clean; do
    timeout 280 docker run --rm --network host -e FM=$fm -v $W:/w -w /w lunch-pw:1 python3 tools/uiq5_shots.py http://127.0.0.1:8343 $m $only 2>&1 | grep -E "^(ERR|no target|Traceback|errors|fontMode)"
  done
done
ls out/uiq5/shots | wc -l
