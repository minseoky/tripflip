#!/bin/bash
# INT1: 통합 스모크·감사 묶음(서버 8294 가 떠 있어야 한다). 로그 out/int1_logs/*.txt, 요약 out/int1_logs/summary.txt
W=/home/agent/work/tripflip
cd $W
L=out/int1_logs
mkdir -p $L
: > $L/summary.txt
B=http://localhost:8294
run() {
  name=$1; shift
  script=$1; shift
  timeout 1500 docker run --rm --network host -e BASE=$B -e HOME=/tmp -v $W:/w -w /w lunch-pw:1 python3 tools/$script "$@" > $L/log_$name.txt 2>&1
  rc=$?
  echo "$name rc=$rc $(tail -n 1 $L/log_$name.txt | cut -c1-140)" >> $L/summary.txt
}
node tools/v2_content_check.mjs > $L/log_v2_content_check.txt 2>&1
echo "v2_content_check rc=$? $(tail -n 1 $L/log_v2_content_check.txt | cut -c1-140)" >> $L/summary.txt
run smoke_sw1 smoke_sw1.py BASE=$B VP=all
run smoke_c1 smoke_c1.py
run smoke_t1 smoke_t1.py BASE=$B VP=pc
run smoke_d4 smoke_d4.py BASE=$B VP=pc
run smoke_fx24 smoke_fx24.py BASE=$B
run smoke_k13 smoke_k13.py $B
run ui_audit ui_audit.py $B
run tooltip_audit tooltip_audit.py $B --quick
run layer_audit layer_audit.py $B
run resume_audit resume_audit.py $B
run rest_fuzz rest_fuzz.py $B 30
for k in k0 k3 k5 k6 k7 k8 k10 k11 k12 k14 k15 k16; do
  run smoke_$k smoke_$k.py $B
done
echo done >> $L/summary.txt
