#!/bin/bash
# SW1: v1 회귀 스모크 묶음(전부 &rules=1 고정) + v2 기본 경로 신규 스모크. 서버 8278. 로그 out/sw1_logs/log_<이름>.txt, 요약 out/sw1_logs/summary.txt
# (out/sw1 은 도커가 root 로 만들어 쓰기 불가 — 로그는 별도 디렉터리)
# usage: bash tools/sw1_smokes.sh ["이름:스크립트:추가인자 ..."]
W=/home/agent/work/tripflip
cd $W
L=out/sw1_logs
mkdir -p $L
: > $L/summary.txt
B=http://localhost:8278
run() {
  name=$1; shift
  script=$1; shift
  timeout 1500 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3 tools/$script "$@" > $L/log_$name.txt 2>&1
  rc=$?
  echo "$name rc=$rc $(tail -n 1 $L/log_$name.txt | cut -c1-120)" >> $L/summary.txt
}
LIST=${1:-"smoke_sw1:smoke_sw1.py:VP=all smoke_k0:smoke_k0.py smoke_k3:smoke_k3.py smoke_k5:smoke_k5.py smoke_k6:smoke_k6.py smoke_k7:smoke_k7.py smoke_k8:smoke_k8.py smoke_k9:smoke_k9.py smoke_k10:smoke_k10.py smoke_k11:smoke_k11.py smoke_k12:smoke_k12.py smoke_k13:smoke_k13.py smoke_fx1:smoke_fx1.py smoke_t1:smoke_t1.py smoke_c1:smoke_c1.py"}
for item in $LIST; do
  IFS=: read -r name script extra <<< "$item"
  run $name $script $extra
done
echo done >> $L/summary.txt
