#!/bin/bash
# TRIPFLIP 릴리스 자동화.  usage: bash tools/release.sh "<라벨>" [--dry]
#  게이트(전부 통과해야 진행): npm test 실패 0 · v2_content_check · 로컬 서버 스모크(sw1·c1) → 커밋 → push main → CI 성공 대기
#  → argocd prod 태그 치환 push → 롤아웃 대기 → 공개 주소 스모크(sw1). 공개 스모크 실패 시 이전 태그로 자동 롤백.
# 종료 코드: 0 성공 / 2 게이트 실패(배포 안 함) / 3 CI 실패 / 4 롤아웃 실패 / 5 공개 스모크 실패(롤백함)
W=/home/agent/work/tripflip
WT=/home/agent/work/argocd-wt-rlyeh
LABEL="${1:-release}"
DRY=0; [ "$2" = "--dry" ] && DRY=1
LOG=$W/out/release; mkdir -p $LOG
TS=$(date +%m%d_%H%M); RLOG=$LOG/$TS.log
say() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$RLOG"; }
cd $W || exit 2
exec 9>/tmp/tripflip_release.lock
flock -n 9 || { say "다른 릴리스가 진행 중 — 중단"; exit 2; }

say "== 릴리스 시작: $LABEL (dry=$DRY)"
if [ "$SKIP_GATES" = "1" ]; then say "SKIP_GATES=1 — 게이트 생략(직전 동일 코드 통과분 재배포)"; fi
if [ "$SKIP_GATES" != "1" ]; then
# 1) 게이트: 단위 테스트
say "gate 1/4 npm test"
npm test > $LOG/$TS.npmtest.log 2>&1
FAILN=$(grep -E "^# fail" $LOG/$TS.npmtest.log | awk '{print $3}')
PASSN=$(grep -E "^# pass" $LOG/$TS.npmtest.log | awk '{print $3}')
say "  pass=$PASSN fail=$FAILN"
if [ "${FAILN:-1}" != "0" ]; then
  # 병렬 에이전트가 파일을 쓰는 도중의 일시 실패를 거르기 위해 한 번 더(30초 뒤) 돌린다. 두 번 다 실패해야 진짜 실패.
  say "  재시도(일시 실패 확인) — 30초 대기"; sleep 30
  npm test > $LOG/$TS.npmtest2.log 2>&1
  FAILN2=$(grep -E "^# fail" $LOG/$TS.npmtest2.log | awk '{print $3}')
  PASSN2=$(grep -E "^# pass" $LOG/$TS.npmtest2.log | awk '{print $3}')
  say "  2차 pass=$PASSN2 fail=$FAILN2"
  if [ "${FAILN2:-1}" = "0" ]; then FAILN=0; PASSN=$PASSN2; cp $LOG/$TS.npmtest2.log $LOG/$TS.npmtest.log; fi
fi
if [ "${FAILN:-1}" != "0" ]; then
  say "  GATE FAIL: 테스트 실패 ${FAILN}건"; grep -E "^not ok|^# Subtest" $LOG/$TS.npmtest.log | grep -B0 "^not ok" | head -12 | tee -a "$RLOG"; exit 2
fi
# 2) 게이트: 콘텐츠 검증
say "gate 2/4 v2_content_check"
node tools/v2_content_check.mjs > $LOG/$TS.content.log 2>&1 || { say "  GATE FAIL: 콘텐츠 검증"; tail -8 $LOG/$TS.content.log | tee -a "$RLOG"; exit 2; }
# 3) 게이트: 로컬 서버 스모크
say "gate 3/4 local smoke (sw1, c1)"
PORT=8296
STORE=$W/out/qa_store_rel; rm -rf $STORE; mkdir -p $STORE
BUILD_SHA=rel PORT=$PORT HOST=127.0.0.1 STORE_DIR=$STORE DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/relsrv.log 2>&1 < /dev/null &
SRV=$!; sleep 2
FAILS=0
for S in smoke_sw1 smoke_c1 smoke_fx39; do
  docker run --rm --network host --user $(id -u):$(id -g) -e HOME=/tmp -e BASE=http://127.0.0.1:$PORT -v $W:/w -w /w lunch-pw:1 python3 tools/$S.py http://127.0.0.1:$PORT > $LOG/$TS.$S.log 2>&1
  RC=$?; tail -3 $LOG/$TS.$S.log | sed 's/^/    /' | tee -a "$RLOG"
  if [ $RC -ne 0 ] || grep -qiE "FAILS? *[1-9]|FAILED" $LOG/$TS.$S.log; then FAILS=$((FAILS+1)); say "  $S 실패(rc=$RC)"; fi
done
kill $SRV 2>/dev/null
if [ $FAILS -gt 0 ]; then say "  GATE FAIL: 스모크 ${FAILS}건"; exit 2; fi
# 4) 게이트: 슬롭 린트(error)
say "gate 4/4 slop_lint --fail-on error"
node tools/slop_lint.mjs --fail-on error --baseline data/slop_baseline.json > $LOG/$TS.slop.log 2>&1 || { say "  GATE FAIL: 슬롭 린트 error"; tail -5 $LOG/$TS.slop.log | tee -a "$RLOG"; exit 2; }
fi
say "게이트 전부 통과"
[ $DRY = 1 ] && { say "dry-run 종료(배포 안 함)"; exit 0; }

# 5) 커밋·push·CI
git add -A
git diff --cached --quiet || git commit -q -m "release: $LABEL"
SHA=$(git rev-parse --short=7 HEAD)
say "push main ($SHA)"
git push -q origin main || { say "push 실패"; exit 3; }
say "CI 대기"
OK=0
for i in $(seq 1 60); do
  R=$(gh run list -R minseoky/tripflip --limit 1 --json headSha,status,conclusion -q '.[0] | "\(.headSha[0:7]) \(.status) \(.conclusion)"' 2>/dev/null)
  case "$R" in
    "$SHA completed success") OK=1; break;;
    "$SHA completed "*) say "  CI 실패: $R"; exit 3;;
  esac
  sleep 20
done
[ $OK = 1 ] || { say "CI 시간 초과"; exit 3; }
say "CI 성공"

# 6) argocd prod 태그 치환
cd $WT || exit 4
git fetch -q origin prod && git rebase -q origin/prod || { say "argocd rebase 실패"; exit 4; }
OLD=$(grep -o "tripflip:sha-[0-9a-f]\{7\}" tripflip/base/deployment.yaml | head -1 | sed 's/tripflip:sha-//')
sed -i "s/tripflip:sha-$OLD/tripflip:sha-$SHA/" tripflip/base/deployment.yaml
git add -A tripflip && git commit -q -m "chore(tripflip): $LABEL sha-$SHA"
git merge-base --is-ancestor origin/prod HEAD || { say "prod 와 선형이 아님 — 중단"; exit 4; }
git push -q origin feat/rlyeh:prod || { say "prod push 실패"; exit 4; }
say "prod push 완료 ($OLD → $SHA) — 롤아웃 대기"
ROLL=0
for i in $(seq 1 60); do
  IMG=$(kubectl -n tripflip get deploy tripflip -o jsonpath='{.spec.template.spec.containers[0].image}' 2>/dev/null)
  RDY=$(kubectl -n tripflip get deploy tripflip -o jsonpath='{.status.readyReplicas}/{.status.updatedReplicas}' 2>/dev/null)
  if [ "$IMG" = "ghcr.io/minseoky/tripflip:sha-$SHA" ] && [ "$RDY" = "1/1" ]; then ROLL=1; break; fi
  sleep 20
done
[ $ROLL = 1 ] || { say "롤아웃 시간 초과(이미지=$IMG ready=$RDY)"; exit 4; }
say "롤아웃 완료"

# 7) 공개 스모크 (+실패 시 롤백)
cd $W
# 공개 주소 접속은 가끔 일시적으로 30초 타임아웃이 난다(FX80·INTRO4B 릴리스에서 같은 시나리오 d 부팅 대기 실패, 직후 접속은 정상) → 타임아웃 류는 최대 2번 더 재시도한 뒤에만 롤백한다.
PUB_OK=0
for TRY in 1 2 3; do
  docker run --rm --network host --user $(id -u):$(id -g) -e HOME=/tmp -e BASE=https://tripflip.minseoky.me -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_sw1.py https://tripflip.minseoky.me > $LOG/$TS.public.log 2>&1
  RC=$?; tail -3 $LOG/$TS.public.log | sed 's/^/    /' | tee -a "$RLOG"
  if [ $RC -eq 0 ] && ! grep -qiE "FAILS? *[1-9]|FAILED" $LOG/$TS.public.log; then PUB_OK=1; break; fi
  # 타임아웃이 아닌 판정 실패(PASS 항목 실패)는 재시도하지 않는다
  if ! grep -q "TimeoutError" $LOG/$TS.public.log || grep -q "^FAIL" $LOG/$TS.public.log; then break; fi
  say "공개 스모크 타임아웃($TRY/3) — 90초 뒤 재시도"; cp $LOG/$TS.public.log $LOG/$TS.public.try$TRY.log; sleep 90
done
if [ $PUB_OK -ne 1 ]; then
  say "공개 스모크 실패 → 롤백 $SHA → $OLD"
  cd $WT && sed -i "s/tripflip:sha-$SHA/tripflip:sha-$OLD/" tripflip/base/deployment.yaml && git add -A tripflip && git commit -q -m "revert(tripflip): rollback to sha-$OLD" && git push -q origin feat/rlyeh:prod
  exit 5
fi
say "== 릴리스 성공: $LABEL sha-$SHA ($OLD 에서 교체)"
echo "sha-$SHA $LABEL $(date +%F_%T)" >> $LOG/releases.txt
exit 0
