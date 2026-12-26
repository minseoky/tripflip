#!/bin/bash
# pixelcore 실행 도우미(WebGL2 는 lunch-pw 도커의 Chromium+SwiftShader, node 는 호스트 바이너리를 마운트).
# usage: tools/pxbox.sh start            # 컨테이너 기동(한 번)
#        tools/pxbox.sh run <workdir> <cmd...>   # 컨테이너 안에서 workdir 에서 명령 실행(예: node $S/scripts/shot.mjs ...)
#        tools/pxbox.sh stop
# 컨테이너 안 경로: 프로젝트 /w(= ~/work/tripflip), 스킬 /s(= ~/work/ext/pixelcore/skills/pixelcore, 즉 $S), 포트는 호스트 네트워크 공유.
NODE=$(readlink -f /usr/bin/node)
W=/home/agent/work/tripflip
S=/home/agent/work/ext/pixelcore/skills/pixelcore
case "$1" in
  start)
    docker inspect pxbox >/dev/null 2>&1 && docker start pxbox >/dev/null 2>&1 && echo "pxbox up" && exit 0
    docker run -d --name pxbox --network host --shm-size=1g -v $NODE:/usr/local/bin/node:ro -v $W:/w -v $S:/s:ro \
      -e CHROME=/ms-playwright/chromium-1148/chrome-linux/chrome -e HOME=/tmp -e S=/s -e PX_GPU=swiftshader lunch-pw:1 sleep infinity >/dev/null && echo "pxbox started";;
  run) shift; d=$1; shift
    docker exec -w "$d" pxbox sh -c "$*"; rc=$?
    docker exec pxbox chown -R 1000:1000 /w/px 2>/dev/null; exit $rc;;
  stop) docker rm -f pxbox >/dev/null && echo stopped;;
  *) echo "usage: $0 start|run <workdir> <cmd>|stop"; exit 2;;
esac
