# TEST PLAN v2 — 「TRIPFLIP Rules v2」 테스트 계획·구현 체크리스트

- 작성: opus(Q10, TDD 선작성) / 2026-12-27
- 정본: `docs/REDESIGN_V2.md`(추천안 B — 사용자 승인) → 코드 계약 `docs/API_CONTRACT_V2.md` → 테스트 `test/shared/v2/*.test.js`.
- 현재 상태: **구현 없음 → v2 테스트 331개 전부 실패(정상)**. 실패 원인은 한 가지 — `Cannot find module 'src/shared/v2/index.js'`(그리고 `src/shared/rules.js`). v1 테스트 2,839개는 그대로 통과.

## 1. 실행법
| 목적 | 명령 | 기대(지금) | 기대(구현 후) |
|---|---|---|---|
| v2 만 | `node --test test/shared/v2` | 331 중 326 cancelled(모듈 없음) + todo 5, 종료 코드 ≠ 0 | 326 pass + todo 5 |
| 파일 하나 | `node --test test/shared/v2/heat.test.js` | 모듈 없음 | pass |
| 전체(v1 + 클라이언트 + v2) | `npm test` | v1 2,839 pass · v2 11 스위트 not ok | 3,165 pass + todo 5, 60초 이내 |
| 파일별 격리 | `npm run test:iso` | | |
| 파일별 개수 | `node tools/q10_count.mjs` | 표 §2 | |
| 수동 목록 근거 재확인 | `node tools/q10_scan.mjs` | 비전·콜·예지·보유 코인, 유물 수정자·트리거, 적 reactive 변수, 이벤트 op | |
- `test/shared/v2/index.js` 는 `node --test test/shared/v2` 진입점이다(Node 22 는 디렉터리 인자를 모듈 경로로 해석 — `test/index.js` 와 같은 이유). `test/index.js` 는 `*.test.js` 만 모으므로 중복 실행되지 않는다.
- v2 테스트는 `src/` 를 **동적 import**(`test/helpers/v2.js` 의 `loadV2()`/`loadRules()`)하고, 각 파일의 `before()` 는 파일 단위 `describe` 안에 있다 — 한 프로세스 `npm test` 에서 실패한 최상위 `before` 가 다른 파일 테스트를 취소하지 않도록(실제로 겪은 문제).

## 2. 테스트 목록·근거
| 파일 | 개수 | 범위 | REDESIGN 근거 | 계약 |
|---|---|---|---|---|
| `toss.test.js` | 34 | pH(5..95 clamp, 축복·징크스 ±10%p, headsBonus, 합성 +5)·pJ(0..50, 합성 +3)·faceOdds 만분율·rollFace(J 1개 / H·T 2개, pJ 0 이어도 r1 소비)·peekFaces·rollBust(p 0 미소비), 전투 토스의 rng.toss/rng.bust 소비 개수, toss 이벤트 필드(v1 필드 부재), 결정성·JSON 왕복·불변성·peek 일치 | §4.1, §4.4-2, §4.10, V6·V16 | §3, §7.6, §8.1, §10 |
| `heat.test.js` | 36 | 부록 A 표 h=0..10(터짐·배수·잔열), addHeat/carryHeat/bustChance(safe·음수 safe D4)/multPct clamp, 열기 가산·식히기 clamp, 판정 조건(열기 > 0 이면 🔥0 토스도), safeHeat(무그·차가운 돌), heat ≤ safe → 무판정·무소비, 잭팟 무판정, 잔열 50%+불씨, 턴 1 = 불씨, 정산이 열기를 내리지 않음, noHeat 전면 차단, stats.maxHeat(정산 시점) | §4.1, §4.4 턴 시작-2·토스-3·7, 부록 A, V1~V3·V6·V10·V14·V15·V19 | §2.1, §3, §7.5, §7.6, D4·D8·D16·D18·D19 |
| `bust.test.js` | 12 | bustSelfDamage(상한 10·배율·최소값 없음), 터짐 절차와 이벤트 순서(beforeBust → bust → coinMoved → damage(bust) → heat(bust) → afterBust), 방어 무시 자해, 손의 코인 계속 던지기, 판 12장 자해 10, 무그 0, 보험 cancelBust(열기·판 유지, 1회), keepTable 절반 지급(배수 적용), temp 제거·일회용 소멸, 자해 사망 → defeat·wrongPhase, turnStats/lastTurn | §4.4-8, V7·V8·V9·V20 | §3, §7.7, §8.2, D5·D17 |
| `cashout.test.js` | 21 | attackDamage/blockGain(배수는 피해에만, 힘은 배수 전, 약화·취약 순서), V11·V12·V13, payout 순서, cashoutStart(트리거 전 값) vs payout.mult(트리거 후), multBonus, 첫 수치 보너스(payoutBonus·tailsBonus), 잭팟 H→T payout, 빈 판 정산 = 턴 종료(V21), 손 0장 정산, 정산 → 턴 종료 → 적 턴 → 턴 시작 연결, allHeads5, 정산 중 승리 즉시 종료, cashoutPreview(빈 판·§4.5 예시 턴 38 피해·**속성: 무작위 판 100개에서 실제 정산과 정확히 일치**) | §4.4 정산·턴 종료·적 턴, §4.5, V11~V13·V21 | §5.3, §5.4, §7.8, §9.2, D16·D20 |
| `status.test.js` | 25 | 8종 목록·범위·플레이어 전용·감소 목록, v1 상태 11종 → REMOVED_STATUS, 힘·약화(피해·방어)·취약·용해(플레이어·적 틱)·가시(다단 반사)·축복·징크스·불씨 규칙과 감소 시점(플레이어 턴 종료 / 적 행동 뒤), 스택·상한, 플레이어 전용 대상 무시, emberImmune, ignoreFirstJinx(jinxShield) | §4.8, §4.4 턴 시작-4·턴 종료-3, §5.2, V14·V16 | §2.2, §6, §4.3 |
| `dsl.test.js` | 36 | OPS(추가 heat·cool / 삭제 9종)·단계, 검증 코드(REMOVED_OP, OP_STAGE, UNKNOWN_COND_VAR, BAD_PATTERN, UNKNOWN_SCALE_SRC, UNKNOWN_TRIGGER), AI 조건 변수, computeAmount·evalCond(J 문자 그대로), op 동작(heat/cool clamp·판정 없음, draw, 트리거 피해 무배수, block/heal/loseHp, cleanse debuffs, allEnemies, addCoin), V4·V5·유물 트리거의 판정 전 반영, 잭팟 instant H→T, 뒤집기(V17·J→H·noTarget·choose pending 흐름), 복제(V18·tableFull), scale heat/streak, if heat·pattern, 트리거 순서·jackpot 트리거·**깊이 16 정지** | §4.6, §4.4-5·6, V4·V5·V17·V18 | §5, §7.9, D9·D12·D21 |
| `odds.test.js` | 37 | tossOdds 모양·값(면별 heatAdded/heatFinal/pBust/check/mult/cashout, bustByFace·bustMax·bustMin·bustTotal·exact·uncertain), §4.5 토스 4(26%), 즉시 효과·유물 트리거 드라이런, safeHeat·noHeat, null 조건, 불변성, heatView·bustOutlook, **몬테카를로 N=20,000×2(고정 시드)**, **부록 B V1~V23 전부** | §4.4, §4.5, §8 던지기 직전 막대, 부록 B | §9.1·§9.3·§9.4, §18, D6 |
| `flow.test.js` | 18 | 전투 시작(battleStart·손 5·init 의도·셔플), drawPerTurn/firstTurnDraw/손 상한, 전투 시작 트리거, 적 HP 전역 배율(D22), setup 오류 코드, legalActions 순서·대상 변형, 거부 사유(noCoin·badTarget·badArg(call)·unknownAction(push·endTurn)·noItem·noManual·relicUsedUp), 비용 없는 토스, intentView(hinder 통합), **시나리오 5개**(①2턴 승리·리셔플·의도 순환·BattleResult ②패배 ③터진 뒤 계속·정산 ④reactive 보스 열기 벌 ⑤v2 런 노드→전투→보상→코인 획득), **퍼저 1,000판**(불변식·이벤트 순서·합법⇒수락·50판마다 JSON 재생 결정성) | §4.3, §4.4, §4.9, §4.11, §6.5, V22·V23 | §7, §8.2, §9.5, §11, §12 |
| `run_dispatch.test.js` | 18 | RULES_VERSIONS·DEFAULT·rulesVersionOf(없으면 1, 그 밖 BAD_STATE)·engineFor(1) = v1 함수 객체, createRulesContent, createRun 1(v1 결과 그대로·키 추가 없음)/생략/2(v2 RunState), **v1 런을 무작위 행동으로 끝까지(시드 3개) 매 걸음 v1 과 동일**, V24 v1 스냅샷 복원, v2 전투 = v2 엔진, V23 v2 스냅샷 해시, 삭제 런 행동 unknownAction, v2 요약의 v1 통계 별칭·점수(jackpots×25·maxHeat×10), computeScore, 세이브(v1 validateSave 가 v2 런 허용), 일일 rulesVersion | §9.1, §9.2, §4.11, V23·V24 | §12, §13, D13·D25 |
| `migrate.test.js` | 82 | faceHeatFor 경계 22건(D 0/1/5/6/8/9, 다단, allEnemies 1.5배 floor, if 최댓값, repeat, scale 무시, 즉시 trip 가산·상한, coinTrip 2), coinType, faceText(§4.6 예시 6 + op 문구 + scale), **§6.1 op 변환표 27행 패턴별**, 코인 즉시 trip 합산(D23), 유물·소모품 문맥 trip → heat·트리거 edge → jackpot·문구 치환, 코인 필드 삭제·edge → jackpot·강화면·type·tags·텍스트·보존, 수동 규칙(보유·비전·종족), 이전 결과 검증 통과, 결정론·불변·BAD_ARG, 수정자 키 변환표, **실제 데이터 전수**(수량 90/60/15/43/12/25/6, validate errors 0, 코인 불변식, 이름·art·flavor 보존, 모든 op·상태·트리거·수정자 키가 v2 목록 안, **manual[] = MANUAL_EXPECTED 32건**, IDENTITY_REVIEW·UNREACHABLE_ACH 경고, 면 텍스트 형식, 대표 변환, **이전 결과로 v2 퍼저 60판 smoke**) | §6.1~§6.8, §4.6, §4.7 | §14, §15, D3·D10·D21·D23~D25 |
| `keywords_v2.test.js` | 12(todo 5) | KEYWORDS_V2 36(13/8/5/5/5, 고유 35), RETIRED_TERMS, 생성 면 텍스트(픽스처·실제)에 폐기어 없음, 이름 보존 / **todo**: 유물·소모품 문구, 종족 설명, `data/v2/keywords.json`, 클라이언트 금지어 — 3단계·클라이언트 단계 후 활성화(사유는 각 todo 에) | §5.2, §6.3, §6.8, §8 | §16, D14 |
| 합계 | **331** | 실행 326 + todo 5 | | |

헬퍼 `test/helpers/v2.js`(src 비의존): `loadV2`/`loadRules`, 손으로 쓴 최소 v2 콘텐츠 `v2Raw()`(코인 25·종족 2·유물 16·소모품 3·적 10·보스 1, 적 HP 배율 100), 빌더(`coin, face, dmg, blk, heal, heatOp, cool, draw, flipOp, cloneOp, applyOp`), `makeV2Setup`·`startV2`·`arrangeHand`, 난수 고정 `forceFace`/`forceBust`/`tossAs`(실제 mulberry32 상태: H = r1 99·r2 0, T = 99·99, J = r1 0 / 터짐 r 0, 안전 r 99), `advanceState`·`mulberryRng`(소비 개수·peek 대조), `checkV2Invariants`, `checkEventOrder`, `seededPicker`·`fuzzBattle`·`replay`, `walkEffects`.

## 3. 구현자 체크리스트(완료 기준)
구현 순서는 위에서 아래로 — 앞 단계 테스트가 뒤 단계의 기반이다.
- **E1·D1 병렬 주의(계약 D28)**: 테스트는 `src/shared/v2/index.js` 하나만 import 하고, index 는 `./migrate.js` 를 정적 재수출한다. `migrate.js` 가 없으면 v2 테스트 전부가 "모듈 없음"으로 멈추므로 D1 이 `migrateContentV2`·`MANUAL_EXPECTED` 두 export 를 가진 `migrate.js` 를 먼저 둔다. `migrateContentV2` 반환 = `{ content, manual:[{kind,id,reason}], warnings:[{code,kind,id,msg}], counts }`(D26).
- [ ] `src/shared/v2/constants.js` + `index.js` 재수출 → `heat.test.js` 「부록 A 상수 표」·`status.test.js` 「열거형」·`keywords_v2.test.js` 활성분 통과.
- [ ] `toss.js` 순수 함수(§3) → `toss.test.js`·`heat.test.js` 의 순수 함수 describe 통과.
- [ ] `faceText`·`coinType`·`faceHeatFor`(§15) → `migrate.test.js` 앞 세 describe 통과.
- [ ] `content.js`: `validateContent`/`createContent`(§4, v2 검증 코드 포함) → `v2Raw()` 가 검증을 통과해야 나머지 전부가 돈다(실패하면 `createContent` 가 `INVALID_CONTENT` 를 던져 모든 파일의 before 가 실패).
- [ ] `dsl.js`: OPS·검증·`resolveEffects`(§5) → `dsl.test.js` 의 「op 표·검증·computeAmount·op 동작」, `status.test.js` 의 resolveEffects 사례.
- [ ] `battle.js`: 시작·턴·토스·터짐·정산·적 턴(§7) + 이벤트 표(§8) → `toss/heat/bust/cashout/status/dsl/flow.test.js` 전투 사례. 이벤트 묶음 순서(§8.2)는 `checkEventOrder` 와 bust·cashout 순서 테스트가 본다.
- [ ] 미리보기(§9): `tossOdds` 는 **엔진 드라이런**(면 rng 만 강제, 판정 rng 는 안전 고정 — 상태 사본), `cashoutPreview` 는 정산 1~4단계 드라이런 → `odds.test.js` 전부, `cashout.test.js` 속성 테스트.
- [ ] 퍼저 1,000판이 60초 예산 안(목표 < 10초). 느리면 `dispatch` 의 `structuredClone` 횟수를 줄인다(테스트 수치는 바꾸지 말 것).
- [ ] `migrate.js`: `migrateContentV2`·`MANUAL_EXPECTED`(§14) → `migrate.test.js` 전부. **실제 데이터 이전 결과가 `validateContent` errors 0** 이어야 하고 manual[] 이 정확히 32건이어야 한다.
- [ ] `v2/run.js`(§12) + `src/shared/rules.js`(§13) → `run_dispatch.test.js`, `flow.test.js` 시나리오 ⑤.
- [ ] `node --test test/shared/v2` 326 pass + todo 5, `npm test` 전체 통과(v1 2,839 포함), **`git diff --stat test/shared/*.test.js test/helpers/{index,fixtures,assert,rng_stub,battle_setup,content_loader}.js` 가 비어 있음**(v1 테스트 무수정).
- [ ] `src/shared/*.js`(v1) 무수정: `git diff --stat src/shared/*.js` 비어 있음(v1 동결). v2 는 v1 공용 모듈(`rng.js`, `pouch.js`, `runmap.js`, `events.js`, `save.js`, `daily.js`, `enemyai.js`)을 import 만 한다.

## 4. 테스트를 바꿔야 할 때
- 규칙 수치(BAL 튜닝 — `BUST_PCT`, `MULT_PCT`, `HEAT_CARRY_PCT`, 적 HP 배율)는 **콘텐츠 `constants`** 로 바꾼다. 테스트는 부록 A 기본값을 고정하므로, 기본값 자체를 바꾸면 REDESIGN 부록 A → 계약 §2.1 → `heat.test.js` 를 같은 커밋에서 고친다.
- 계약과 테스트가 어긋나 보이면 계약 §19 결정 표를 먼저 확인하고, 새 결정은 표에 행을 추가한 뒤 테스트를 고친다(테스트만 고치지 않는다).
- 수동 33건(REDESIGN 표기; 실제 32건 — 계약 D3)을 `data/v2/` 에 반영하면: `MANUAL_EXPECTED` 는 "이전기가 사람에게 넘기는 목록"이므로 그대로 두고, `keywords_v2.test.js` 의 todo 를 활성화한다.

## 5. 알려진 한계
- 미리보기 속성 테스트는 드라이런 정의상 거의 항등이다 — 실제 회귀 방지력은 고정 수치 사례(§4.5 예시 턴, V11~V13)와 몬테카를로가 담당한다.
- 퍼저는 "무작위 합법 행동"이라 깊은 전략 경로(열기 9~10 유지, 다중 보험 등)는 드물다. 경계는 부록 B 사례가 덮는다.
- 실제 데이터 테스트는 `data/*.json` 이 없으면 skip(`hasRealContent()`), CI 에는 항상 있다.
- 클라이언트(HUD·던지기 직전 막대·서스펜스 연출)는 이 계획 밖(REDESIGN §8 — `test/client/*` 소관).
