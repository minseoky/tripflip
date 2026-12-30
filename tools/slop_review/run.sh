#!/usr/bin/env bash
# 슬롭 검수관 패스(SLOP2/SLOP3): 자동 1차 단계(추출 → 린트 → 지표 → 독자 배치)를 한 번에 돌린다.
# 사용: npm run slop:review   (= bash tools/slop_review/run.sh)
# 이 뒤는 모델이 하는 단계다(docs/SLOP_REVIEWER.md §3.3):
#   1) 냉정한 독자: out/slop2/cold_reader_batches/b*.json 을 cold_reader_agent_prompt.md 의 서브에이전트(또는 cold_reader.sh)로 읽힌다
#   2) node tools/slop_review/collect_cold.mjs --print 2
#   3) 검수관이 out/slop2/persona_judgments.json 을 쓴다(판정·코드·근거·대체안)
#   4) node tools/slop_review/verdict.mjs  → out/slop2/verdicts.json + docs/playtest/slop_review_round*.md
# 새 서사·대사 문구는 머지 전에 이 패스를 한 번 돌린다(briefs/FX_common.md 맨 아래).
set -euo pipefail
cd "$(dirname "$0")/../.."

# 이전 라운드 산출물(verdicts.json 이 있는 out/slop2)은 덮어쓰지 않고 보관한다(uid 가 추출기 변경에 따라 달라질 수 있다).
if [ -f out/slop2/verdicts.json ]; then
  prev="out/slop2_prev_$(date +%Y%m%d_%H%M%S)"
  mv out/slop2 "$prev"
  mkdir -p out/slop2
  # 보정 세트·연구 자료는 라운드가 바뀌어도 그대로 쓴다
  cp "$prev/calibration_set.json" out/slop2/ 2>/dev/null || true
  cp -r "$prev/research" out/slop2/research 2>/dev/null || true
  echo "이전 라운드 → $prev"
fi
mkdir -p out/slop2

echo "[1/4] 말뭉치에서 검수 행 추출"
node tools/slop_review/extract.mjs
echo "[2/4] 슬롭 린트(기준선 적용)"
node tools/slop_lint.mjs --baseline data/slop_baseline.json --out out/slop2/lint_base.json --queue out/slop2/lint_queue.json
echo "[3/4] 자동 지표 M-A~M-K"
node tools/slop_review/metrics.mjs
echo "[4/4] 냉정한 독자 배치 만들기"
node tools/slop_review/make_batches.mjs

echo
echo "자동 단계 끝. 다음은 docs/SLOP_REVIEWER.md §3.3 의 독자 → 판정 단계(모델 호출)다."
echo "  배치: out/slop2/cold_reader_batches/   프롬프트: tools/slop_review/cold_reader_agent_prompt.md"
