#!/bin/bash
# 페르소나 플레이테스트 CLI.  usage:
#   tools/pt.sh <세션> start <BASE_URL> <폭x높이> <mouse|touch>    예) tools/pt.sh hw start http://127.0.0.1:8240 1280x720 mouse   (새 런은 v2 기본. 예전 규칙으로 보려면 BASE 에 쿼리: "http://127.0.0.1:8240?rules=1")
#   tools/pt.sh <세션> shot | click X Y | tap X Y | move X Y | drag X1 Y1 X2 Y2 | longpress X Y [ms] | key <KeyName> | type <text> | wait <ms> | reload | resize W H | eval '<js expr>' | info | stop
# 모든 명령은 실행 뒤 스크린샷 경로와 간단한 상태(info: 씬·체력·골드·위젯 목록)를 JSON 으로 출력한다. 스크린샷은 Read 도구로 열어 눈으로 본다.
W=/home/agent/work/tripflip; S=$1; C=$2; shift 2
R=$W/out/pt/$S
if [ "$C" = start ]; then
  BASE=$1; WH=$2; MODE=${3:-mouse}; VW=${WH%x*}; VH=${WH#*x}
  docker rm -f pt-$S >/dev/null 2>&1; rm -rf $R; mkdir -p $R
  docker run -d --name pt-$S --network host --user $(id -u):$(id -g) -e HOME=/tmp -v $W:/w -w /w lunch-pw:1 python3 tools/pt/ptd.py $S $BASE $VW $VH $MODE >/dev/null
  for i in $(seq 1 60); do [ -f $R/ready ] && break; sleep 0.5; done
  [ -f $R/ready ] && echo "session $S ready ($WH $MODE)" || { echo "FAILED to start"; docker logs pt-$S 2>&1 | tail -5; exit 1; }
  exit 0
fi
if [ "$C" = stop ]; then docker rm -f pt-$S >/dev/null 2>&1 && echo stopped; exit 0; fi
ID=$(date +%s%N)
python3 - "$ID" "$C" "$R" "$@" <<'PY'
import json, sys, time, os
id_, a, root, *args = sys.argv[1:]
settle = 0.35
if a in ('wait',): settle = 0.05
json.dump({'id': id_, 'a': a, 'args': args, 'settle': settle}, open(f'{root}/cmd/{id_}.json', 'w'))
t = time.time()
while time.time() - t < 90:
    p = f'{root}/res/{id_}.json'
    if os.path.exists(p):
        time.sleep(0.05); d = json.load(open(p)); os.remove(p)
        if 'info' in d and isinstance(d['info'], dict) and 'widgets' in d['info']:
            d['info']['widgets'] = [f"{w['l']}@{w['x']},{w['y']},{w['w']}x{w['h']}" for w in d['info']['widgets']]
        d['shot']=d.get('shot','').replace('/w/','/home/agent/work/tripflip/'); print(json.dumps(d, ensure_ascii=False)); sys.exit(0)
    time.sleep(0.1)
print('{"ok": false, "err": "timeout"}')
PY
