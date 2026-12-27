#!/bin/sh
# usage (container, cwd px/<scene>): sh ../shoot.sh <gen.py> <name> "<url params>"
# 브리프 생성 → plan → 한 장 캡처(final,depth)
export PX_PORT=${PX_PORT:-8771}
python3 ../$1 > brief.json || exit 1
node /s/scripts/refkit.mjs plan --brief brief.json --out plan.json 2>&1 | grep -E "^(missing|invalid)"
node /s/scripts/shot.mjs "index.html?$3" --out out/$2.png --view final,depth --scale 1 --timeout 150000 2>&1 | head -3
