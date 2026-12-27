#!/bin/sh
# usage: sh batch.sh <tag> <scene>...   (컨테이너 안) 장면별 far/mid(/near) 레이어를 모두 캡처
tag=$1; shift
for s in "$@"; do
  case $s in
    booth|lounge) sh layers.sh $s ${tag}_$s far=sky,bg3,bg2 mid=bg1 near=surface;;
    *) sh layers.sh $s ${tag}_$s far=sky,bg3,bg2 mid=bg1;;
  esac
done
