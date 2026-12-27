#!/bin/sh
# usage (container, cwd px/<scene>): sh ../layers.sh "<url params>"  → out/F(.png/_depth) + L_{far,mid,near}(+depth)
export PX_PORT=${PX_PORT:-8771}
node /s/scripts/shot.mjs "index.html?$1" --out out/F.png --view final,depth --scale 1 --timeout 150000 2>&1 | head -1
for o in far mid near; do node /s/scripts/shot.mjs "index.html?$1&only=$o" --out out/L_$o.png --view final,depth --scale 1 --timeout 150000 2>&1 | head -1; done
