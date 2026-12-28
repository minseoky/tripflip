#!/bin/bash
# D4: 감사가 끝난 뒤 smoke_sw1·c1·t1 을 서버 8288 에 돌린다. 로그 out/d4_logs/*.txt, 요약 out/d4_logs/summary.txt
W=/home/agent/work/tripflip
cd $W
L=out/d4_logs
mkdir -p $L
: > $L/summary.txt
B=http://localhost:8288
until [ -f out/d4/audits.done ]; do sleep 10; done
run() {
  name=$1; shift
  script=$1; shift
  timeout 1500 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3 tools/$script "$@" > $L/log_$name.txt 2>&1
  rc=$?
  echo "$name rc=$rc $(tail -n 1 $L/log_$name.txt | cut -c1-120)" >> $L/summary.txt
}
run smoke_sw1 smoke_sw1.py VP=all
run smoke_c1 smoke_c1.py
run smoke_t1 smoke_t1.py BASE=$B VP=pc
run smoke_d4_pc smoke_d4.py BASE=$B VP=pc
run smoke_d4_land smoke_d4.py BASE=$B VP=land
echo done >> $L/summary.txt
