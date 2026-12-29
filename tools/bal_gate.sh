#!/bin/bash
# 배포 게이트(BAL8): 난이도 급락 회귀 감지용 스모크 — 6종족 × d 정책 × 시드 8 = 48런.
# 통과: d 클리어 ≥ 5%(DIFF1 이후 기준, 이전 25%) 이고 런 오류 0. 20% 초과는 경고만.   exit 0 통과 · 1 기준 미달 · 2 실행/입력 오류
#
# ⚠ 표본이 작다(48런: 클리어 35% 일 때 95% 신뢰구간 ±13%p). 정밀 측정이 아니라 "회귀 감지용 하한"이다 —
#   DIFF1 이후 정상 값은 d 15~20% 이므로 5% 하한은 정상일 때 거의 통과(오검출 ≈ 3%), 회귀(≈ 15%)일 때 대부분 걸린다.
#   하한 아래로 나오면 같은 시드로 한 번 더(SEED0 를 바꿔) 돌려 보고, 계속 미달이면 docs/BALANCE_V2.md BAL8 의 측정 절차(60런×2)로 확인할 것.
# 사용: tools/bal_gate.sh [SEED0=9000] [MIN_CLEAR=5] [SEEDS=8]   (CPU 가 바쁘면 nice 15·workers 2 로 약 3~5분)
SEED0="${1:-9000}"; MIN="${2:-5}"; SEEDS="${3:-8}"
cd "$(dirname "$0")/.." || exit 2
OUT="out/bal8/gate_$$.json"
mkdir -p out/bal8
nice -n 15 node tools/bot/depth_audit_v2.mjs --policies d --seeds "$SEEDS" --seed0 "$SEED0" --chunk 4 --workers 2 --label gate --out "$OUT" > "${OUT%.json}.log" 2>&1 || { echo "[bal_gate] 감사 실행 실패 (${OUT%.json}.log)"; exit 2; }
node tools/bot/bal_gate_check.mjs "$OUT" "$MIN" d
RC=$?
rm -f "$OUT" "${OUT%.json}.log"
exit $RC
