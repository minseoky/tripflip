#!/usr/bin/env bash
# SLOP2 냉정한 독자(cold reader) 하위 호출.
#   bash tools/slop_review/cold_reader.sh <batch.json> [out_dir]
#   bash tools/slop_review/cold_reader.sh --smoke
# 배치 파일: {"batch":"b01","items":[{"uid":"R0001","scene":"장면 한 줄","text":"문구"}]} (10~15줄 권장)
# 인증: 환경변수 CLAUDE_CODE_OAUTH_TOKEN 을 claude CLI 가 그대로 읽는다. 이 스크립트는 토큰 값을 출력·기록하지 않는다.
# 모델: COLD_READER_MODEL(기본 claude-sonnet-5-5). 결과: <out_dir>/<batch>.json (claude --output-format json 원문) + <batch>.prompt.txt
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
MODEL="${COLD_READER_MODEL:-claude-sonnet-5-5}"
if [ -z "${CLAUDE_CODE_OAUTH_TOKEN:-}" ]; then
  # 토큰이 환경에 없으면 claude CLI 의 저장된 로그인으로 시도한다(값은 어디에도 출력하지 않음).
  echo "cold_reader: CLAUDE_CODE_OAUTH_TOKEN 이 비어 있다 — CLI 저장 자격 증명으로 시도" >&2
fi
if [ "${1:-}" = "--smoke" ]; then
  TMP="$(mktemp -d)"
  printf '%s' '{"batch":"smoke","items":[{"uid":"T1","scene":"게임 시작 첫 화면.","text":"토요일 밤이었다. 트립 캔디는 한 알만 먹기로 했다."}]}' > "$TMP/smoke.json"
  set -- "$TMP/smoke.json" "$TMP"
fi
BATCH_FILE="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
OUT_DIR="${2:-$ROOT/out/slop2/cold_reader_raw}"
mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"
BATCH_ID="$(node -p "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).batch||'batch'" "$BATCH_FILE")"
PROMPT_FILE="$OUT_DIR/$BATCH_ID.prompt.txt"
node "$HERE/cold_prompt.mjs" "$BATCH_FILE" > "$PROMPT_FILE"
SYSTEM="$(cat "$HERE/cold_reader_system.txt")"
PROMPT="$(cat "$PROMPT_FILE")"
# 도구 없음·세션 저장 없음·1턴. 작업 디렉터리는 임시 폴더(레포 CLAUDE.md·메모리가 독자에게 새지 않게).
WORK="$(mktemp -d)"
ERR_FILE="$OUT_DIR/$BATCH_ID.err"
set +e
( cd "$WORK" && claude -p --model "$MODEL" --output-format json --max-turns 1 --tools "" --no-session-persistence \
    --system-prompt "$SYSTEM" "$PROMPT" ) > "$OUT_DIR/$BATCH_ID.json" 2> "$ERR_FILE"
RC=$?
set -e
rm -rf "$WORK"
if [ "$RC" -ne 0 ]; then
  echo "cold_reader[$BATCH_ID]: claude exit $RC — stderr 끝부분:" >&2
  tail -n 5 "$ERR_FILE" | sed -E 's/(sk-ant-[A-Za-z0-9_-]{4})[A-Za-z0-9_-]+/\1…/g' >&2
  exit "$RC"
fi
node -e "const j=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));const r=j.result||'';console.log('cold_reader['+process.argv[2]+']: '+(j.is_error?'ERROR ':'')+r.length+' chars · cost \$'+(j.total_cost_usd??'?')+' · '+(j.duration_ms??'?')+'ms')" "$OUT_DIR/$BATCH_ID.json" "$BATCH_ID"
