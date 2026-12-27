#!/bin/sh
# usage: sh tools/px_export_all.sh <tag> <scene>...  → assets/bg_px_candidates/<slug>/ 에 레이어 PNG (호스트에서 실행)
tag=$1; shift
for s in "$@"; do
  slug=$s
  d=px/bg/shots/${tag}_$s
  args="far=${d}_far.png"
  [ -f ${d}_mid_depth.png ] && args="$args mid=${d}_mid.png:${d}_mid_depth.png"
  [ -f ${d}_near_depth.png ] && args="$args near=${d}_near.png:${d}_near_depth.png"
  python3 tools/px_export.py assets/bg_px_candidates/$slug $slug $args
done
