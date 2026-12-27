#!/bin/sh
# usage: sh layers.sh <scene> <tag> far=sky,bg3,bg2 mid=bg1 [near=front]   (컨테이너 안)
S=/s; export PX_PORT=8781
scene=$1; tag=$2; shift 2
for spec in "$@"; do
  name=${spec%%=*}; only=${spec#*=}
  if [ "$name" = far ]; then views=final; else views=final,depth; fi
  node $S/scripts/shot.mjs "index.html?scene=$scene&only=$only" --out shots/${tag}_$name.png --view $views --scale 1 --strict 2>&1 | grep -E "shot: (final|depth|[0-9]+ console)"
done
