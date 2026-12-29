#!/bin/bash
# DIFF1: 작업 트리는 그대로 두고, data/v2/tuning.json 만 변형 파일로 바꿔 끼운 오버레이 루트로 게임 서버를 띄운다(캡처용).
# 사용: tools/diff1_srv.sh start <포트> <tuningfile>   → PID 를 out/diff1/srv_<포트>.pid 에 쓴다.   tools/diff1_srv.sh stop <포트>
W=/home/agent/work/tripflip
CMD=$1; PORT=$2
mkdir -p "$W/out/diff1"
PIDF="$W/out/diff1/srv_$PORT.pid"
if [ "$CMD" = stop ]; then [ -f "$PIDF" ] && kill "$(cat "$PIDF")" && rm -f "$PIDF" && echo stopped; exit 0; fi
TUN=$(readlink -f "$3")
OV=/tmp/diff1_root_$PORT
rm -rf "$OV"; mkdir -p "$OV/data/v2"
for e in src assets palette package.json; do ln -s "$W/$e" "$OV/$e"; done
for f in "$W"/data/*; do b=$(basename "$f"); [ "$b" = v2 ] || ln -s "$f" "$OV/data/$b"; done
for f in "$W"/data/v2/*; do b=$(basename "$f"); [ "$b" = tuning.json ] || ln -s "$f" "$OV/data/v2/$b"; done
cp "$TUN" "$OV/data/v2/tuning.json"
mkdir -p /tmp/diff1_store_$PORT
PORT=$PORT HOST=127.0.0.1 ROOT_DIR="$OV" STORE_DIR=/tmp/diff1_store_$PORT DEV_MODE=1 COOKIE_SECURE=false nohup node "$W/src/server/server.js" > "$W/out/diff1/srv_$PORT.log" 2>&1 &
echo $! > "$PIDF"
sleep 1
echo "server $PORT pid $(cat "$PIDF") root $OV"
