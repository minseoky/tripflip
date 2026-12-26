#!/bin/sh
# QA2 전체 스모크를 차례로 실행(서버가 8236 에 떠 있어야 함). 결과 요약만 out/qa2/all_summary.txt 에 남긴다.
cd /home/agent/work/tripflip || exit 1
: > out/qa2/all_summary.txt
for s in smoke_k0.py "smoke_k3.py http://localhost:8236 pc" smoke_k5.py smoke_k2.py auth_qa2.py perf_qa2.py smoke_full.py; do
  echo "== $s" >> out/qa2/all_summary.txt
  sh tools/pw.sh $s > out/qa2/last_run.txt 2>&1
  grep -E "FAIL|통과$" out/qa2/last_run.txt | cut -c1-220 >> out/qa2/all_summary.txt
done
echo ALLDONE >> out/qa2/all_summary.txt
