#!/bin/sh
# usage: sh shoot.sh <scene> <tag> [views] [extra params]  (컨테이너 안에서 실행)
S=/s; export PX_PORT=8781
v=${3:-final}
node $S/scripts/shot.mjs "index.html?scene=$1$4" --out shots/$2.png --view $v --scale 1 --strict 2>&1 | tail -8
