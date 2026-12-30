# API 계약서 v2 (API_CONTRACT_V2) — 「TRIPFLIP Rules v2」

- 버전: 2.0 / 작성자: opus(Q10, TDD 선작성) / 날짜: 2026-12-27
- 근거(정본): `docs/REDESIGN_V2.md`(§4 규칙서·§5 제거/통합·§6 데이터 이전·§9.2 `rulesVersion`·부록 A 상수·부록 B 경계 사례 V1~V24). 사용자 승인: **추천안 B**.
- 이 문서는 **v2 엔진 구현자와 테스트(`test/shared/v2/*`) 사이의 유일한 인터페이스 합의**다. v1 계약서(`docs/API_CONTRACT.md`)의 차분이 아니라 단독으로 읽힌다. v1 과 같은 문법(오류 규칙·불변성·이벤트 표기·거부 응답)을 쓰며, 같은 규칙은 이 문서에 다시 적었다.
- 충돌 시 우선순위: **이 문서 §19 결정 표 > REDESIGN_V2 > 이 문서 본문 > v1 계약서**. REDESIGN 이 침묵하거나 모호한 곳은 §19 에 결정을 적었다. 테스트는 이 문서에 적힌 공개 API·필드·이벤트·오류 코드·난수 소비만 단언한다.
- v1 엔진(`src/shared/*.js`)은 **동결**(수정 금지). v2 는 새 디렉터리 `src/shared/v2/` 에, 규칙 버전 디스패처는 `src/shared/rules.js`(신설)에 둔다.

## 목차
0. 전역 규칙(디렉터리·모듈·오류·결정론·불변성)
1. 파일 소유권·공개 진입점
2. 상수(`V2_CONSTANTS`)·열거형
3. 순수 확률·열기 함수(`toss.js`)
4. 콘텐츠 v2(`content.js`): RawContentV2 스키마·검증·`Content` 객체·수정자
5. 효과 DSL v2(`dsl.js`): op 표·대상·조건·스케일·피해식·트리거
6. 상태 8종
7. 전투 엔진(`battle.js`): setup·`BattleState`·행동·거부 사유·절차
8. 이벤트 로그 v2 — 전체 표·묶음 순서
9. 미리보기 순수 함수: `tossOdds`·`cashoutPreview`·`heatView`·`bustOutlook`·`intentView`
10. 난수 소비 순서
11. 불변 조건
12. 런 어댑터(`v2/run.js`)·`RunState` v2
13. 규칙 버전 디스패처(`src/shared/rules.js`)·세이브·일일 도전
14. 데이터 이전 `migrateContentV2`(§6 변환표의 코드 계약)
15. 면 텍스트 생성 `faceText`·코인 유형 `coinType`·면 열기 `faceHeatFor`
16. 키워드 v2(36)·폐기어
17. 테스트 헬퍼(`test/helpers/v2.js`)
18. 부록 B 경계 사례 → 테스트 위치
19. 결정 표(REDESIGN 이 침묵/모호/불일치한 곳)

---

## 0. 전역 규칙

### 0.1 디렉터리
```
src/shared/*.js            v1 엔진(동결). v2 는 rng.js·pouch.js·runmap.js·events.js·save.js·daily.js·enemyai.js 를 import 해 재사용해도 된다(수정은 금지).
src/shared/v2/index.js     v2 공개 진입점 — 이 문서의 모든 v2 공개 이름을 재수출(테스트는 이 파일만 import)
src/shared/v2/{constants,toss,content,dsl,battle,run,keywords,migrate}.js   권장 분할(구현 자유)
src/shared/rules.js        rulesVersion 디스패처(§13)
data/*.json                v1 데이터(정본, 수정 없음). v2 는 3단계 전까지 migrateContentV2(raw) 가 메모리에서 생성
data/v2/*.json             (3단계) migrate 결과 + 수동 33건 반영본. 생기면 createContent(rawV2) 가 그대로 읽는다
test/shared/v2/*.test.js   v2 테스트. test/helpers/v2.js 헬퍼
```
- 테스트는 `src/shared/v2/index.js` 와 `src/shared/rules.js` 를 **동적 import**(`before()` 안)한다 — 구현 전에도 `npm test` 의 v1 테스트가 영향받지 않도록(`test/index.js` 가 모든 `*.test.js` 를 한 프로세스에서 import 하므로 정적 import 실패는 전체를 죽인다).
- v1 모듈(`src/shared/run.js` 등)은 테스트에서 정적 import 해도 된다(이미 존재).

### 0.2 모듈 형식·금지 API
v1 §0.2 그대로: ESM 이름 export 만, `src/shared/**` 에서 `Math.random`·`Date.now`·DOM·`fs`·`process` 금지, 확률은 정수 %(`floor(r×100)` 비교), 배수는 정수 분수(분모 100), 게임 상태의 모든 수치는 정수.

### 0.3 오류 규칙
| 상황 | 처리 |
|---|---|
| 프로그래머 오류(필수 인자 누락·알 수 없는 ID·잘못된 버전) | `throw` — `Error` 에 문자열 `code`(`BAD_ARG`, `UNKNOWN_ID`, `BAD_STATE`, `INVALID_CONTENT`). 테스트는 `assert.throws(fn, { code })` 만 |
| 게임 규칙상 불가한 입력 | throw 안 함. **입력과 같은 참조** + `events:[{t:'rejected', action, code:'BAD_ACTION', reason}]`(§7.4) |
| 외부 데이터 검증 | `validateX → { ok, errors[], warnings[] }` 는 throw 안 함. `createX/restoreX` 는 실패 시 throw |

### 0.4 결정론
- 같은 콘텐츠 + 같은 rng 상태 + 같은 입력 순서 → 깊은 비교로 같은 상태와 같은 이벤트 배열.
- 전투 스트림은 `toss, bust, combat` 3개(v1 과 같은 `deriveSeed(seed, name)`). **난수 소비 횟수와 순서도 계약**(§10).
- 미리보기(`tossOdds`, `cashoutPreview`, `heatView`, `bustOutlook`, `intentView`)는 상태와 rng 를 바꾸지 않는다(드라이런은 사본에서).

### 0.5 불변성
- 상태를 받는 모든 공개 함수는 입력을 변경하지 않고 새 상태를 반환한다. 거부된 행동은 `res.state === state`.
- 모든 상태는 JSON 직렬화 가능(`JSON.parse(JSON.stringify(s))` 깊은 비교 동일). 계약 예시에 있는 키는 **항상 존재**(값 `null`/`0`/`[]`).
- `Content` 는 상태에 넣지 않는다. 함수는 `content` 를 **첫 인자**로 받는다(§19 D1: 브리프의 `tossOdds(state,{inst})` 는 `tossOdds(content, state, {inst})` 로 확정).

---

## 1. 파일 소유권·공개 진입점

| 공개 이름(`src/shared/v2/index.js` 재수출) | 절 |
|---|---|
| `RULES_VERSION`(=2), `V2_CONSTANTS`, `STATUS_KEYS`, `STATUS_RANGE`, `PLAYER_ONLY_STATUSES`, `PLAYER_DECAY`, `ENEMY_DECAY`, `TAGS`, `FACES`, `PATTERN_RE`, `OPS`, `REMOVED_OPS`, `TRIGGER_EVENTS`, `SCALE_SOURCES`, `COND_VARS`, `AI_COND_VARS`, `MODIFIER_DEFAULTS`, `MODIFIER_COMBINE`, `MODIFIER_KEYS`, `MODIFIER_RENAMES`, `RUN_STATS` | §2 |
| `headsChance`, `jackpotChance`, `faceOdds`, `rollFace`, `peekFaces`, `bustChance`, `rollBust`, `multPct`, `addHeat`, `carryHeat`, `bustSelfDamage`, `facesMatch`, `streakAt`, `streakOf`, `faceString`, `matchPattern` | §3 |
| `validateContent`, `createContent`, `DEFAULT_CONSTANTS_V2` | §4 |
| `evalCond`, `computeAmount`, `attackDamage`, `blockGain`, `resolveEffects`, `validateEffect`, `validateCond`, `validateTrigger` | §5 |
| `createBattle`, `dispatch`, `legalActions`, `canToss`, `battleResult` | §7 |
| `tossOdds`, `cashoutPreview`, `heatView`, `bustOutlook`, `intentView` | §9 |
| `createRun`, `dispatchRun`, `legalRunActions`, `summarizeRun`, `serializeRun`, `restoreRun`, `validateRunSnapshot`, `computeScore` | §12 |
| `migrateContentV2`, `MANUAL_EXPECTED` | §14 |
| `faceText`, `coinType`, `faceHeatFor` | §15 |
| `KEYWORDS_V2`, `RETIRED_TERMS` | §16 |

`src/shared/rules.js`: `RULES_VERSIONS`, `DEFAULT_RULES_VERSION`, `rulesVersionOf`, `engineFor`, `createRulesContent`, `createRun`, `dispatchRun`, `legalRunActions`, `summarizeRun`, `serializeRun`, `restoreRun`, `validateRunSnapshot`, `DAILY_V2_FROM`, `dailyRulesVersion`, `dailySetup`(§13).

| 테스트 파일 | 대상 |
|---|---|
| `test/shared/v2/toss.test.js` | §3 확률·면·난수, 전투 토스의 난수 소비 |
| `test/shared/v2/heat.test.js` | §2 표·§3 열기 함수·§7.6 판정 조건·잔열 |
| `test/shared/v2/bust.test.js` | §7.7 터짐 절차 |
| `test/shared/v2/cashout.test.js` | §7.8 정산·§9.2 `cashoutPreview` |
| `test/shared/v2/status.test.js` | §6 상태 8종 |
| `test/shared/v2/dsl.test.js` | §5 DSL |
| `test/shared/v2/odds.test.js` | §9.1 `tossOdds`·부록 B 전부 |
| `test/shared/v2/flow.test.js` | §7 전체 흐름·§12 보상 연결·퍼저 |
| `test/shared/v2/run_dispatch.test.js` | §13 |
| `test/shared/v2/migrate.test.js` | §14·§15 |
| `test/shared/v2/keywords_v2.test.js` | §16 |

---

## 2. 상수·열거형

### 2.1 `V2_CONSTANTS`(= `DEFAULT_CONSTANTS_V2`; 콘텐츠 `constants` 가 얕은 병합으로 덮을 수 있다)
| 키 | 값 | 비고(REDESIGN) |
|---|---|---|
| `HAND_SIZE` | 5 | §4.1. 턴 시작 손 보충 수 |
| `HAND_MAX` | 10 | 손 상한(+`modifiers.handMax`) |
| `TABLE_MAX` | 10 | 판 상한(+`modifiers.tableMax`) |
| `HEAT_MAX` | 10 | 열기 0..10 |
| `HEAT_CARRY_MODE` | 'flat' | (v8 이후 변경, RULE1) 'flat' = 3 감소, 'pct' = v8 의 절반 |
| `HEAT_DECAY_FLAT` | 3 | 'flat' 모드의 턴당 열기 감소 |
| `HEAT_CARRY_PCT` | 50 | 잔열('pct' 모드 전용) |
| `BUST_PCT` | `[0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90]` | 부록 A, 인덱스 = 열기 |
| `MULT_PCT` | `[100, 110, 120, 140, 160, 180, 200, 220, 240, 270, 300]` | 부록 A |
| `BUST_HP_CAP` | 10 | 자해 상한 |
| `JACKPOT_BASE` / `JACKPOT_MAX` | 2 / 50 | 코인 `jackpot` 기본값 / pJ 상한 |
| `P_MIN` / `P_MAX` | 5 / 95 | pH 범위 |
| `BLESS_PCT` | 10 | 축복·징크스 1겹당 %p |
| `MERGED_HEADS` / `MERGED_JACKPOT` | 5 / 3 | 합성 보정(§19 D7) |
| `ENEMY_MAX` / `ITEM_SLOTS` / `MAX_TRIGGER_DEPTH` | 3 / 3 / 16 | 그대로 |
| `ENEMY_HP_PCT` / `BOSS_HP_PCT` / `ENEMY_DMG_PCT` | 80 / 85 / 100 | §6.5 전역 배율(§7.2) |
| 런 상수 | `START_GOLD 99, REST_HEAL_PCT 30, ACT_HEAL_PCT 25, REMOVE_BASE 60, REMOVE_STEP 20, SKIP_GOLD 5, GOLD, ITEM_DROP_PCT, RARITY_WEIGHTS, RUN_ROWS, MAP_COLS 3, RELIC_FALLBACK_GOLD 50` | v1 값 그대로 |
| `SHOP` | v1 과 같고 `service = { upgrade: 75 }` 만 | §4.11(합성·리포지 삭제) |
| `SCORE` | v1 과 같고 `edge`→`jackpot: 25`, `streak` 삭제, `heat: 10` 추가 | §4.11 |

v1 에서 **삭제**: `BASE_MOJO, BASE_DRAW(→HAND_SIZE), LUCK_MIN, LUCK_MAX, EDGE_BASE(→JACKPOT_BASE), EDGE_MAX(→JACKPOT_MAX), TRIP_SAFE, TRIP_MAX, BUST_STEP, BUST_CAP, PUSH_TRIP, CALLS_PER_TURN, CALL_MUL_PCT, STREAK_BONUS, MERGED_EDGE`.

### 2.2 열거형
| 이름 | 값 |
|---|---|
| `FACES` | `['H','T','J']`(J = 잭팟; 데이터의 면 정의는 H·T 만) |
| `PATTERN_RE` | `/^[HTJ]{1,6}$/`(J 는 문자 그대로 J 만 일치 — 와일드는 스트릭에서만) |
| `TAGS` | `['strike','guard','trick','combo']`(§6.2-4) |
| `STATUS_KEYS` | `['strength','weak','vulnerable','melt','spikes','blessed','jinx','ember']` |
| `STATUS_RANGE` | `strength [-99,99]`, `weak/vulnerable/melt/spikes [0,99]`, `blessed [0,6]`, `jinx [0,6]`, `ember [0,5]` |
| `PLAYER_ONLY_STATUSES` | `['blessed','jinx','ember']` |
| `PLAYER_DECAY` | `['weak','vulnerable','blessed','jinx','ember']`(플레이어 턴 종료 −1) |
| `ENEMY_DECAY` | `['weak','vulnerable']`(그 적의 행동 후 −1) |
| `TARGETS` | `self, player, enemy, allEnemies, randomEnemy, allAllies, owner`(v1 그대로) |
| `RUN_STATS` | §12.3 |

---

## 3. 순수 확률·열기 함수(`toss.js`)

원시 값을 받는 순수 함수. `K` 생략 시 `V2_CONSTANTS`. 모든 반환은 정수.

| 함수 | 정의(REDESIGN §4.4) |
|---|---|
| `headsChance(coin, ctx = {}, K?) → int` | `coin = { heads, merged = false }`, `ctx = { blessed = 0, jinx = 0, headsBonus = 0 }`. `clamp(heads + (merged ? MERGED_HEADS : 0) + BLESS_PCT×blessed − BLESS_PCT×jinx + headsBonus, P_MIN, P_MAX)` (V16) |
| `jackpotChance(coin, ctx = {}, K?) → int` | `coin = { jackpot = JACKPOT_BASE, merged = false }`, `ctx = { jackpotBonus = 0 }`. `clamp(jackpot + jackpotBonus + (merged ? MERGED_JACKPOT : 0), 0, JACKPOT_MAX)` |
| `faceOdds(pH, pJ) → { H, T, J }` | 만분율 정수: `J = pJ×100`, `H = (100−pJ)×pH`, `T = (100−pJ)×(100−pH)`(합 10000) |
| `rollFace({ pH, pJ }, rng) → { face, r1, r2, used }` | `r1 = rng.pct()`; `r1 < pJ` → `J`(used 1, r2 null); 아니면 `r2 = rng.pct()`, `face = r2 < pH ? 'H' : 'T'`(used 2). **pJ = 0 이어도 r1 은 소비한다**. `rng.pct` 가 없으면 `floor(next()×100)` |
| `peekFaces(rngState, pH, pJ, n = 1) → [{ face, r1, r2 }]` | 상태 변화 없이 다음 n 회 `rollFace` 결과(연속 토스 가정) |
| `bustChance(heat, safeHeat = 0, K?) → int` | `heat ≤ 0` → 0. 아니면 `BUST_PCT[clamp(heat − safeHeat, 0, HEAT_MAX)]`(§19 D4: 음수 safeHeat 도 인덱스 clamp) |
| `rollBust(pBust, rng) → { bust, r }` | `pBust == 0` → `{bust:false, r:null}`(**소비 없음**). 아니면 `r = rng.pct()`, `bust = r < pBust`(V2: r=4 → 터짐, r=5 → 안전 at 5%) |
| `multPct(heat, multBonus = 0, K?) → int` | `MULT_PCT[clamp(heat,0,HEAT_MAX)] + multBonus`(분모 100) |
| `addHeat(heat, delta, K?) → int` | `clamp(heat + delta, 0, HEAT_MAX)` |
| `carryHeat(heat, ember = 0, K?) → int` | `clamp(max(0, heat − HEAT_DECAY_FLAT) + ember, 0, HEAT_MAX)`(v8 이후 변경: v8 은 `floor(heat × HEAT_CARRY_PCT / 100)`; `HEAT_CARRY_MODE='pct'` 로 되돌림. V14, 부록 A 잔열 행) |
| `bustSelfDamage(lost, bustDamagePct = 100, K?) → int` | `floor(min(lost, BUST_HP_CAP) × bustDamagePct / 100)`(V7·V8·V9; §19 D5: 최소 1 규칙 없음) |
| `facesMatch(a, b)` | `a === b \|\| a === 'J' \|\| b === 'J'` |
| `streakAt(faces, i)` / `streakOf(faces)` | v1 §6 과 같은 인접 쌍 규칙(J 와일드). 빈 배열·범위 밖 0 |
| `faceString(table)` | 판 순서대로 `face` 연결(`null` 건너뜀) |
| `matchPattern(faceStr, pattern)` | 접미사 일치(J 는 문자 그대로) |

---

## 4. 콘텐츠 v2(`content.js`)

### 4.1 `RawContentV2`(키 = v1 과 같은 파일 이름)
필수: `coins, species, relics, items, enemies, bosses, events, acts`. 선택: `achievements`, `assets_manifest`(있을 때만 에셋 경고), `constants`(`DEFAULT_CONSTANTS_V2` 위에 얕은 병합), 그 밖 키 → `content.extra`.

#### 4.1.1 코인
```json
{ "id":"BAS_jab", "name":"네온 잽", "rarity":"basic", "species":null, "heads":50, "jackpot":2,
  "tags":["strike"], "vanish":false, "type":"gamble",
  "faces":{ "H":{ "heat":2, "instant":[], "payout":[{"op":"damage","n":6}], "text":"🔥2 피해 6" },
            "T":{ "heat":1, "instant":[], "payout":[{"op":"damage","n":3}], "text":"🔥1 피해 3" } },
  "up":{ "H":{ "heat":3, "payout":[{"op":"damage","n":9}], "text":"🔥3 피해 9" }, "T":{ "heat":1, "payout":[{"op":"damage","n":5}], "text":"🔥1 피해 5" } },
  "art":"coin_bas_jab", "flavor":"…" }
```
| 필드 | 규칙 |
|---|---|
| `heads` | 20..80 정수(basic·curse 는 50 고정 허용) |
| `jackpot` | 선택, 기본 `JACKPOT_BASE`(2), 0..50 |
| `tags` | `TAGS` 안, 1..3개 |
| `faces.H`, `faces.T` | 필수. `FaceDef = { heat: 0..3 정수, instant?: Effect[], payout?: Effect[], text: string }`. `faces.E` 금지(`FACE_E`) |
| `up` | 선택. 키 `H, T, heads` 만(`UP_SHAPE`). 면 부분 객체 키 `heat, instant, payout, text` |
| `type` | 선택 `safe\|gamble\|prep`. 없으면 로더가 `coinType`(§15.2)으로 채운다. 있으면 우선 |
| `vanish` | 선택 bool(일회용) |
| `jackpotEdit` | 선택(FX76). 잭팟 효과 = 앞면+뒷면에 이 편집을 적용 — `{ omit?: [{face?: 'H'\|'T', op?, status?, target?, from?}], flip?: 'tails', add?: {instant?, payout?}, rule?: 'R1'…'R4' }`. `omit` 은 그 면(없으면 두 면)의 최상위 효과 중 조건이 모두 맞는 것을 빼고(실제로 있는 효과를 가리켜야 함), `flip:'tails'` 는 직전 코인·이 코인 뒤집기에 `onlyFace:'T'` 를 붙이고, `add` 는 잭팟 때만 뒤에 붙는다(면 이식이 있으면 빠짐). 오류 코드 `JACKPOT_EDIT`. 해석 `migrate.js jackpotPart`(면 단위) → `coinView.jackpotFace {instant, payout, custom}` → 엔진 `faceLists`(J). 표 `docs/JACKPOT_AUDIT.md` |
| 삭제(있으면 `REMOVED_FIELD` error) | `cost, trip, edge, retain, faces.E, up.E, up.cost, up.edge` |

#### 4.1.2 유물·소모품·종족·적·이벤트·막
- 유물: v1 모양(`id,name,kind,species?,text,art,modifiers?,triggers?,manual?,unlock?`). `modifiers` 키는 `MODIFIER_KEYS`(§4.4)만, 트리거 `on` 은 §5.7 표, 효과는 v2 op 만.
- 소모품: v1 모양(`id,name,text,art,price,target,effects`), 효과 stage `ITEM`(= I ∪ P).
- 종족: v1 모양(`id,name,maxHp,relic,pouch,modifiers,triggers?,desc,…`). 주머니 합 10, 코인 `BAS_` 또는 종족 접두.
- 적·보스: v1 모양. 행동 효과 v2 op, `apply` 는 상태 8종, `ai.reactive` 조건은 `AI_COND_VARS`(§5.5), 트리거 `playerEdge` → `playerJackpot`.
- 이벤트: v1 모양. 런 op 그대로(§5.1 R 단계). `nextCombat.status`·`combat.playerStatus` 키는 상태 8종. `modifier.key` 는 `MODIFIER_KEYS`.
- 막·도즈: v1 모양. 도즈 `modifiers` 는 v2 키, `edgeBase` → `jackpotBase`. 도즈 `n` 은 1..k 연속(k ≥ 0).
- 업적: v1 모양·v1 통계 이름 그대로(v1 `RUN_STATS ∪ ACCOUNT_STATS`, `CUSTOM_CONDS`) — v2 요약 통계가 v1 별칭을 내므로(§12.3, D25).

### 4.2 공개 함수
| 함수 | 설명 |
|---|---|
| `validateContent(rawV2) → { ok, errors, warnings }` | throw 안 함. `ok === (errors.length === 0)`. `ValidationError = { code, file, id, path, msg }` |
| `createContent(rawV2, { validate = true, rules } = {}) → Content` | 실패 시 throw `{ code:'INVALID_CONTENT', errors }`. 입력 불변, 반환 깊은 동결. `rules` 는 생략 또는 2(D27) |

### 4.3 검증 코드
v1 §4.3 의 코드 전부(`MISSING_FILE, MISSING_FIELD, BAD_TYPE, BAD_ID_FORMAT, BAD_PREFIX, DUPLICATE_ID, UNKNOWN_REF, BAD_TAG, BAD_ENUM, BAD_RANGE, UNKNOWN_OP, UNKNOWN_STATUS, UNKNOWN_TARGET, UNKNOWN_SCALE_SRC, UNKNOWN_COND_VAR, BAD_COND_OP, BAD_PATTERN, BAD_CONSUME, OP_STAGE, BUST_OP, UNKNOWN_TRIGGER, TRIGGER_OWNER, UP_SHAPE, CURSE_UP, FACE_MISSING, POUCH_SIZE, POUCH_COIN, STARTER_RELIC, AI_MOVE_MISSING, PHASE_LAST_UNTIL, ACT_BOSSES, ROW_TEMPLATES, DOSE_SEQUENCE, MISSING_ASSET(warning), COUNT(warning)`) + v2 전용:
| code | 조건 |
|---|---|
| `REMOVED_FIELD` | §4.1.1 삭제 필드가 있음 |
| `FACE_E` | `faces.E` 또는 `up.E` |
| `BAD_HEAT` | 면 `heat` 가 0..3 정수가 아님(강화면 포함) |
| `REMOVED_OP` | `REMOVED_OPS` 의 op(`luck, trip, calls, retoss, foresee, vision, mojo, doubleStatus, discard`) — `UNKNOWN_OP` 대신 이 코드 |
| `REMOVED_STATUS` | v1 상태 중 v2 에 없는 것(`dexterity, frail, regen, stun, marked, glitch, hex, dazed, tilt, chill, hype`) |
| `BAD_TYPE`(type 필드) | `type ∉ {safe, gamble, prep}` |
`COUNT` 경고 목표: 코인 90·유물 60·소모품 15·적 43·보스 12(개체)·이벤트 25·종족 6.

### 4.4 수정자(`MODIFIER_DEFAULTS`·`MODIFIER_COMBINE`)
| 키 | 기본 | 결합 | 출처 |
|---|---|---|---|
| `maxHp, drawPerTurn, firstTurnDraw, handMax, tableMax, headsBonus, jackpotBonus, safeHeat, multBonus, tailsBonus, headsPayoutBonus, payoutBonus, damageTakenFlat, shopDiscountPct, rewardChoices, restHealBonus, goldBonusPct, skipGoldBonus, itemSlots, startSpikes` | 0 | sum | |
| `bustDamagePct`, `damageTakenPct` | 100 | mul(`floor(acc×v/100)`) | |
| `keepBlockPct` | 0 | pct(합 후 0..100) | |
| `rarityDelta` | `{common:0,uncommon:0,rare:0}` | delta | |
| `ignoreFirstJinx` | 0 | count(true=1) | v1 `ignoreFirstVibe` |
| `emberImmune`, `noHeat`, `swapAllFaces`, `hinderReveal` | false | or | v1 `tiltImmune`, `noTrip`, —, `vibeReveal` |
| `heatCap` | 10 | min | (BAL5 신설) 면 가산·`heat` op·잔열이 이 값을 넘겨 열기를 올리지 못한다(이미 넘은 열기는 깎지 않음). 수도승 방석 = 4 |

`MODIFIER_RENAMES`(이전용, §14): `luckBase→headsBonus`, `luckPerTurn→headsBonus`, `tripSafe→safeHeat`, `tripMulBonus→multBonus(×10)`, `mojoPerTurn→drawPerTurn`, `firstTurnMojo→firstTurnDraw`, `edgeBonus→jackpotBonus`, `mergedEdgeBonus→jackpotBonus`, `noTrip→noHeat`, `tiltImmune→emberImmune`, `ignoreFirstVibe→ignoreFirstJinx`, `vibeReveal→hinderReveal`. 삭제(대체 없음): `calls, callMulPct, streakBonus, dazedOnBust, startForesight`.

### 4.5 `Content` 객체
v1 §4.4 와 같은 멤버: `constants`, `getCoin/hasCoin/listCoins({rarity?,species?,tag?,type?})`, `coinView(inst, {swapAll})`, `getSpecies/listSpecies`, `getRelic/listRelics({kind?})`, `getItem/listItems`, `getEnemy/hasEnemy/listEnemies({kind?,act?})`, `getEncounters(act)`, `getEvent/listEvents({act?})`, `getAct/listActs/getDose/listDoses`, `getAchievement/listAchievements`, `getAsset`, `palette`, `extra`, `aggregateModifiers(list)`, `modifiersFor({speciesId, relics, dose, extra})`, `rewardCoinPool({speciesId, unlockedCoins})`, `relicPool({kind, unlockedRelics})`. 모르는 ID → throw `UNKNOWN_ID`.

`CoinView` v2:
```json
{ "id":"BAS_jab","name":"네온 잽","rarity":"basic","species":null,"heads":50,"jackpot":2,"tags":["strike"],"vanish":false,
  "type":"gamble","merged":false,"swapped":false,"art":"coin_bas_jab",
  "faces":{ "H":{"heat":3,"instant":[],"payout":[{"op":"damage","n":9}],"text":"🔥3 피해 9","up":true,"from":"BAS_jab"},
            "T":{"heat":1,"instant":[],"payout":[{"op":"damage","n":3}],"text":"🔥1 피해 3","up":false,"from":"BAS_jab"} } }
```
- 면 병합: `up[F]==1` 이면 원본 `up[F]` 의 `heat/instant/payout/text` 를 키별 교체. `faceFrom[F]` 가 있으면 그 코인의 면(v1 §4.4.1-1 과 같다). 누락 `instant/payout` 은 `[]`.
- `merged:true` 이면 `up.heads`(있으면)로 `heads` 를 덮어쓴다. 합성 보정 +5/+3 은 **넣지 않는다**(toss 가 `merged` 로 더함).
- `swapped XOR swapAll` 이면 해석된 H·T 면을 통째(열기 포함) 맞바꾼다.
- `type` 은 코인 정의의 값(강화로 바뀌지 않는다, §19 D11).

---

## 5. 효과 DSL v2(`dsl.js`)

### 5.1 op 표(`OPS`: op → 허용 단계 문자. I=instant P=payout B=적 행동 R=런 T=전투 트리거 X=beforeBust 트리거 M=manual 유물)
| op | 인자 | 단계 | 의미(v2) |
|---|---|---|---|
| `damage` | `n, times?, target?, ignoreBlock?, nonAttack?, scale?, timesScale?` | PBT | 공격 피해. **코인 payout 일 때만 열기 배수**(§5.4) |
| `block` | `n, target?, scale?` | PBT | 방어 |
| `heal` | `n, target?` | PBRT | 회복 |
| `loseHp` | `n, target?` | IPBRT | 방어 무시 체력 감소(`damage{kind:'loseHp'}`) |
| `maxHp` | `n` | RPT | |
| `apply` | `status, n, target?` | IPBT | 상태 8종만(§6) |
| `cleanse` | `status \| "debuffs"`, `target?` | IPBT | |
| `draw` | `n` | IT | 손에 코인 +n(모조·콜·예지의 후속) |
| `heat` | `n`, `target?` | ITB | 열기 +n(`addHeat`). **판정 없음** — 토스 7단계가 최종 열기로 판정. `noHeat` 면 0. **적 행동(B)에서는 "달아오름"(DIFF1)**: `{op:'heat', n, target:'player'}` 가 플레이어 열기를 올린다(`heatCap`·`HEAT_MAX` 로 막힘, heat 이벤트 `cause:'enemy'`). 의도 분류 = `hinder`, 라벨 `달아오름 +N` |
| `cool` | `n` | IT | 열기 −n(최소 0) |
| `flip` | `target: last\|prev\|choose\|allTails\|allHeads\|all` | IT | 뒤집기 H↔T, J→H. 새 면 `instant` 발동. **열기·`heatAdded` 재계산 없음**, 판정 없음(V17) |
| `clone` | `target: last\|prev`, `n = 1` | IT | 복제(temp, `heatAdded 0`, instant 없음, 판정 없음)(V18). 복제마다 `clone` → (복제 코인의 연속 ≥ 2 면) `streak` 이벤트 + `streak` 트리거 → `cloned` 트리거. 판 가득이면 `fizzle{reason:'tableFull'}` |
| `vanishCoin` | `from: self\|hand\|table`, `select?`, `n?` | IT | v1 그대로 |
| `addCoin` | `coin, n?, to?, temp?, up?` | IRT | v1 그대로(브리프의 `conjure` 에 해당 — §19 D2) |
| `summon` | `enemy` | BT | v1 그대로 |
| ~~`cancelBust` / `keepTable` / `rewindTurn`~~ | — | — | BUST1(2026-12-30)에서 삭제 — REMOVED_OPS |
| 런 op `gold, relic, item, coinChoice, upgradeFace, removeCoin, mergeCoin, transformCoin, combat, setFlag, swapFaces, modifier, loseRelic, nextCombat, shop` | v1 §12.2 | R(`gold` RPT, `item` RT) | 그대로(`mergeCoin`·`swapFaces` 는 이벤트 전용) |
| `if` | `cond, then, else?` | 전부 | |
| `repeat` | `n, effects` | 전부 | |

`flip`·`clone` 의 `last` = 효과를 낸 코인 자신(코인 문맥) 또는 **판의 마지막 코인**(트리거·소모품·manual 문맥), `prev` = 그 바로 앞 코인(없으면 `fizzle{reason:'noTarget'}`).

`REMOVED_OPS = ['luck','trip','calls','retoss','foresee','vision','mojo','doubleStatus','discard','cancelBust','keepTable','rewindTurn']` — 검증 `REMOVED_OP`. 단계 규칙: `T` 는 op 문자열에 I·P·B·T 중 하나라도 있으면 허용, `X` = T, `M` = I, `ITEM` = I ∪ P.

### 5.2 기본 대상
코인·유물·종족·소모품 문맥: `damage/apply` = `enemy`, `block/heal/loseHp/maxHp/cleanse` = `self`. 적 문맥: `damage/apply` = `player`. `PLAYER_ONLY_STATUSES` 의 `apply` 는 target 을 무시하고 플레이어. 대상 해석 표는 v1 §5.4 그대로(`enemy` 는 `ctx.target`, 죽었으면 첫 생존 적).

### 5.3 순수 평가
| 함수 | 정의 |
|---|---|
| `evalCond(cond, getVar, getFaces = () => "") → bool` | v1 과 같은 문법(`{var,op,value}`/`all`/`any`/`not`/`{pattern}`). 모르는 var → 0 |
| `computeAmount(effect, getVar) → { n, times, consume[] }` | v1 식 그대로(`stacks` 인자 없음). `scale = {by, mul?, div?, min?, max?, abs?, consume?}` |
| `attackDamage(base, o = {}) → int` | `o = { strength=0, mult=null, weak=0, vulnerable=0, takenPct=100, flat=0, toPlayer=false }`. 순서: `d = base + strength` → `mult != null` 이면 `floor(d×mult/100)` → `weak>0` 면 `floor(d×3/4)` → `vulnerable>0` 면 `floor(d×3/2)` → `takenPct≠100` 이면 `floor(d×takenPct/100)` → `toPlayer` 면 `d0=d; d −= flat; if d0 ≥ 1 then d = max(1,d)` → `max(0,d)`. 예: `attackDamage(6,{mult:220})=13`(V11), `attackDamage(6,{mult:140,weak:1,vulnerable:1})=9`(V13) |
| `blockGain(n, o = {}) → int` | `b = n`; `weak>0`(=소유자 약화) 면 `floor(b×3/4)`; `max(0,b)`. **배수 없음**(V12) |

### 5.4 코인 payout 해석(정산)
- `bonus = table[i].bonus + modifiers.payoutBonus + (face H ? headsPayoutBonus : face T ? tailsBonus : 0)`. J 면은 `payoutBonus` 만. 해결 순서상 **첫** `damage|block|heal` 의 `n` 에 더한다(J 는 H.payout 다음 T.payout 이어붙임 기준). 해당 효과가 없으면 소멸.
- 피해: `attackDamage(n + bonus, { strength: 공격자 힘, mult: 정산 mult, weak, vulnerable: 대상 취약, flat })` → 방어 흡수 → `damageTaken` 트리거 → 가시 반사.
- 방어: `blockGain(n + bonus, { weak })`. 회복: `n + bonus`. 배수 없음.
- 트리거·소모품·적 효과: 보너스·배수 없음.

### 5.5 조건·스케일 변수
| 종류 | 이름 |
|---|---|
| `COND_VARS`(전투) | `heat`, `streak`(판 끝 기준), `streakAt`(효과를 낸 코인의 현재 연속), `headsOnTable`, `tailsOnTable`, `jackpotsOnTable`, `tableCount`, `face`(1=H 2=T 3=J, 코인 문맥 아니면 0), `hp`, `hpPct`, `turn`, `enemyCount`, `targetHp`, `targetHpPct`, `block`, `missingHp`, `strength`, `handSize`, `targetStatus:<k>`, `hasFlag:<f>`, `hasRelic:<id>` |
| `COND_VARS`(런) | `gold, hp, maxHp, pouchSize, act, dose, relicCount, pairs, curses, hasFlag:<f>, hasRelic:<id>` |
| `{pattern:"HHT"}` | `matchPattern(faceString(table), p)` |
| `AI_COND_VARS`(적 reactive·until) | `playerHeat, playerBlock, playerHpPct, playerBlessed, lastTurnBusts, lastTurnTosses, lastTurnHeads, lastTurnTails, lastTurnJackpots` + 적 자신의 `hp, hpPct, enemyCount, turn` |
| `SCALE_SOURCES`(→ consume 가능) | `heat`(→0), `streak`, `streakAt`, `headsOnTable`, `tailsOnTable`, `jackpotsOnTable`, `tableCount`, `block`(→0), `missingHp`, `strength`, `handSize`, `targetStatus:<k>`(→ 제거) |
| 삭제(검증 `UNKNOWN_COND_VAR`/`UNKNOWN_SCALE_SRC`) | `luck, calls, called, hit, pushed, trip, tripSafe, foresight, lastFace, playerLuck, playerTrip, mojo, callsLeft, stacks, edgesOnTable, lastTurnEdges` |

`streakAt` 은 상태에 저장하지 않고 **계산 시점의 판**으로 `streakAt(faceString 배열, index)` 를 구한다(§19 D9).

### 5.6 `resolveEffects(content, state, effects, ctx = {}) → { state, events, pending }`
테스트용 공개 창구(v1 §5.5 와 같다). `ctx = { subject='player', owner='player', target=첫 생존 적, coin=null|{inst, face, stage}, source={kind:'system'}, allowChoice=false }`. 입력 불변, 효과를 앞에서부터 해결, op 마다 승패 검사, 생긴 트리거는 FIFO 로 뒤에 처리.

### 5.7 트리거
`TRIGGER_EVENTS`(on → 소유 가능 `r` 유물 `e` 적 `s` 종족):
| on | 소유 | 시점 | filter |
|---|---|---|---|
| `combatStart` | res | 전투 시작 | |
| `turnStart` / `turnEnd` | res | | |
| `tossed` | rs | 토스 6단계 | `face(H\|T\|J)`, `tag` |
| `streak` | rs | 토스 6단계(연속 ≥ 2) | `min` |
| `jackpot` | rs | J 착지(v1 `edge`) | `tag` |
| `cloned` | rs | 복제 직후 | |
| `beforeCashout` / `afterCashout` | rs | 정산 | |
| `beforeBust` / `afterBust` | rs | 터짐 ①⑥ | |
| `shuffle` | r | 리셔플 | |
| `enemyKilled` | r | | |
| `allyKilled`, `death` | e | | |
| `damageTaken` | er | | |
| `playerBust` / `playerJackpot` / `playerCashout` | e | 적 반응 | |
| `combatEnd` | r | 승리 | |
| `rest` / `pickup` / `shop` | r | 런 문맥(R) | |
삭제: `call`, `edge`(→`jackpot`), `playerEdge`(→`playerJackpot`), 비전 소유자 `v`. filter 키는 `face, tag, min` 만(`pushed, called, hit` 삭제). `once`/`oncePerTurn`/`perTurn:n` 유지.
- 소유자 순서: 유물(`relics` 순, 봉인 제외) → 종족(`triggers` 순). 적 트리거는 적 index 순.
- 깊이: 행동이 직접 일으킨 트리거의 효과 = 깊이 1, 깊이 d 의 효과가 일으킨 트리거 = d+1. `d > MAX_TRIGGER_DEPTH` 인 트리거는 실행하지 않고 `triggerDepth{on}`(§19 D12). 승패가 나면 큐 폐기.
- 각 트리거 효과 직전 `trigger{owner, source:'relic'|'species'|'enemy', id, on}`.

---

## 6. 상태 8종(REDESIGN §4.8)
| 키 | 효과(정확한 수치) | 감소 시점 | 범위 |
|---|---|---|---|
| `strength` | 공격 1타 피해 +n(배수 **전**에 더함) | 없음 | −99..99 |
| `weak` | 주는 공격 피해 ×3/4(배수 뒤), 얻는 방어 ×3/4 | 플레이어: 턴 종료 −1 / 적: 그 적 행동 후 −1 | 0..99 |
| `vulnerable` | 받는 공격 피해 ×3/2 | 위와 같음 | 0..99 |
| `melt` | 소유자 턴 시작에 체력 −n(방어 무시, `damage{kind:'melt'}`) 후 n−1 | 틱 | 0..99 |
| `spikes` | 공격(attack 종류) 1타를 받을 때 공격자에게 n 비공격 피해(`kind:'spikes'`) | 없음 | 0..99 |
| `blessed` | 플레이어 전용. pH +10%p/겹 | 플레이어 턴 종료 −1 | 0..6 |
| `jinx` | 플레이어 전용. pH −10%p/겹 | 플레이어 턴 종료 −1 | 0..6 |
| `ember` | 플레이어 전용. 턴 시작 잔열에 +n | 플레이어 턴 종료 −1 | 0..5 |
- 부여: `clamp(기존 + n, 범위)`, 0 이 되면 키 삭제(`status{value:0}`). 같은 키는 겹이 더해진다(스택).
- `emberImmune` 이면 플레이어 `ember` 부여 차단 → `statusBlocked{reason:'immune'}`. `player.jinxShield > 0` 이고 `jinx` 양수 부여면 차단 → `statusBlocked{reason:'jinxShield'}`, 충전 −1. 적 `immune:[...]` 은 v2 상태 키만 의미가 있다.
- 플레이어 전용 상태를 적이 받는 경우는 없다(대상 무시 → 플레이어).

---

## 7. 전투 엔진(`battle.js`)

### 7.1 공개 함수
| 함수 | 설명 |
|---|---|
| `createBattle(content, setup) → { state, events }` | §7.2 시작 절차 + 턴 1 시작까지. `phase:'toss'`(시작 중 승패면 `'over'`) |
| `dispatch(content, state, action) → { state, events }` | 입력 불변. 거부 → 같은 참조 + `[{t:'rejected', action:<type\|null>, code:'BAD_ACTION', reason}]`. `cashout` 은 정산 → 턴 종료 → 적 턴 → 다음 플레이어 턴 시작까지 한 번에(승패 시 그 자리에서 멈춤) |
| `legalActions(content, state) → Action[]` | §7.4 순서 |
| `canToss(content, state, inst) → { ok, reason }` | `reason` = §7.4 거부 사유 또는 null |
| `battleResult(state) → BattleResult \| null` | `state.result` |

### 7.2 `setup`(v1 §8.2 와 같은 모양)
```json
{ "seed":12345, "rng":null, "kind":"normal", "speciesId":null, "player":{"hp":70,"maxHp":70},
  "pouch":[{"inst":"k1","id":"BAS_jab","up":{"H":0,"T":0},"merged":false}], "enemies":["EN_slime_slot"],
  "relics":[], "items":[null,null,null], "modifiers":null, "extraModifiers":[],
  "enemyScale":{"hpPct":100,"bossHpPct":100,"bossDmgPct":100,"strength":0,"houseHp":null,"sealRelic":false},
  "playerStatus":{}, "flags":[] }
```
- `rng:{toss,bust,combat}` 이 있으면 그대로, 없으면 `seed` 로 `deriveSeed`. 둘 다 없으면 `BAD_ARG`. 모르는 ID → `UNKNOWN_ID`. pouch inst 중복 → `BAD_ARG`.
- `modifiers`: 완전한 v2 수정자 집합 또는 null(→ `content.modifiersFor({speciesId, relics})`), 그 위에 `extraModifiers` 합산.
- `playerStatus`: v2 상태 키만(아니면 `BAD_ARG`). `modifiers.startSpikes` 가산.
- 적 HP: 일반·정예 `floor(floor(hp × ENEMY_HP_PCT/100) × hpPct/100)`, 보스 `BOSS_HP_PCT`·`bossHpPct` 로 같은 식. 적 공격 `n` 에 `ENEMY_DMG_PCT`(≠100 일 때 `max(1, floor(n×pct/100))`) 후 보스는 `bossDmgPct` 같은 식.
- **전투 시작 순서**(REDESIGN §4.3): `battleStart` → 적 생성 + 적 `combatStart` 트리거 → 플레이어 초기화(`block 0, heat 0, statuses = playerStatus`, `jinxShield = modifiers.ignoreFirstJinx`) + `startSpikes` → 적 힘(`enemyScale.strength`) → `drawPile = pouch` 를 `rng.combat` 셔플(`shuffle{initial:true}`) → 유물 `combatStart` → 종족 `combatStart` → 첫 의도(index 순, `intent{reason:'init'}`) → 턴 1 시작(§7.5).

### 7.3 `BattleState` v2(턴 1 시작 직후 예)
```json
{
  "v": 2, "rulesVersion": 2, "kind": "normal", "turn": 1, "phase": "toss", "outcome": null,
  "rng": { "toss": 947029827, "bust": 4029786378, "combat": 1 },
  "speciesId": null,
  "player": { "hp":70, "maxHp":70, "block":0, "heat":0, "statuses":{}, "jinxShield":0, "alive":true },
  "enemies": [ { "instId":"e0", "id":"EN_slime_slot", "slot":0, "hp":24, "maxHp":24, "block":0, "statuses":{},
                 "intent":{ "move":"chip" }, "aiState":{ "i":0 }, "alive":true, "spawnedTurn":0 } ],
  "drawPile": [], "hand": [ { "inst":"k1","id":"BAS_jab","up":{"H":0,"T":0},"merged":false,"temp":false } ],
  "discardPile": [], "vanishPile": [],
  "table": [],
  "items": [null,null,null], "relics": [], "relicUses": {}, "sealed": [],
  "modifiers": { "...": "MODIFIER_DEFAULTS 의 모든 키" },
  "enemyScale": { "hpPct":100, "bossHpPct":100, "bossDmgPct":100, "strength":0, "houseHp":null, "sealRelic":false },
  "flags": [], "pending": null, "queue": [],
  "counters": { "temp":0, "enemy":1, "order":0 },
  "turnStats": { "busts":0, "tosses":0, "heads":0, "tails":0, "jackpots":0 },
  "lastTurn":  { "busts":0, "tosses":0, "heads":0, "tails":0, "jackpots":0 },
  "stats": { "tosses":0, "heads":0, "tails":0, "jackpots":0, "busts":0, "bustChecks":0, "bustOdds":0,
             "maxHeat":0, "maxStreak":0, "cashouts":0, "allHeads5":0, "allTails5":0, "killed":[] },
  "goldDelta": 0, "pouchAdds": [], "rewind": null, "result": null, "x": {}
}
```
| 필드 | 규칙 |
|---|---|
| `player.heat` | 0..10 정수. 턴이 바뀌어도 유지(턴 시작 잔열) |
| `player` 삭제 필드 | `mojo, luck, luckBase, trip, tripSafe, callsLeft, visions, foresight, vibeShield` — **키가 없어야 한다** |
| `player.jinxShield` | `ignoreFirstJinx` 충전 수(§6) |
| `table[]` | `{ inst, id, up, merged, temp, face:'H'\|'T'\|'J', heatAdded, bonus, order, target }`(+ 선택 `swapped`, `faceFrom`). 삭제: `called, hit, miss, pushed, streakAt` |
| `heatAdded` | 이 코인의 토스 3단계에서 실제로 오른 양(clamp 반영, J·복제·noHeat 는 0). 뒤집어도 바뀌지 않는다 |
| `stats.maxHeat` | **정산 시점** 열기의 최댓값(REDESIGN §4.4 정산-2, §19 D8) |
| `stats.bustChecks` / `bustOdds` | 판정 횟수 / 판정 `pBust` 합 |
| 그 밖 | v1 §8.3 과 같다(더미 코인 모양, `drawPile` 끝이 맨 위, statuses 0 이면 키 삭제, `pending == null ⇒ queue == []`, `x` 구현 자유) |

### 7.4 행동과 거부 사유
| type | 필드 | 조건(REDESIGN §4.4 표) |
|---|---|---|
| `toss` | `inst`, `target?` | 손에 있음 ∧ `table.length < TABLE_MAX + tableMax`. **그 외 조건 없음**(비용·푸시·콜 없음) |
| `cashout` | — | 항상(판이 비면 정산 없이 턴 종료 — V21) |
| `useItem` | `slot`, `target?` | 소모품 보유. 효과 stage ITEM, `allowChoice` |
| `choose` | `index` 또는 `skip:true` | `pending` 이 있을 때 |
| `useRelic` | `relicId` | `manual` 유물, `relicUses[id] < perCombat`, 봉인 아님 |

거부 `reason`(전부 `code:'BAD_ACTION'`):
| reason | 조건 |
|---|---|
| `wrongPhase` | `phase === 'over'`(전투 종료 후 모든 행동) |
| `pendingChoice` | `pending` 중 `choose` 외 행동 |
| `noPending` | `pending` 없이 `choose` |
| `badChoice` | `index` 가 options 밖 |
| `noCoin` | `toss.inst` 가 손에 없음 |
| `tableFull` | 판 가득(V22) |
| `badTarget` | `target` 이 없거나 죽은 적 |
| `noItem` | 빈 슬롯/슬롯 범위 밖 |
| `noManual` / `relicUsedUp` / `relicSealed` | manual 유물 아님·미보유 / 횟수 소진 / 봉인 |
| `badArg` | 필수 필드 누락·형식 오류, **v1 잔재 필드(`call`)가 있는 `toss`** |
| `unknownAction` | 그 밖의 type(v1 `push`, `endTurn` 포함) |

`legalActions` 순서: (1) over → `[]` (2) pending → options 마다 `{type:'choose', index}` + 마지막 `{type:'choose', skip:true}` (3) 판이 가득이 아니면 손 순서대로 `{type:'toss', inst}`(생존 적 ≥ 2 면 생존 적 index 순 `target` 변형) (4) 사용 가능한 소모품 슬롯 순 `{type:'useItem', slot}`(적 대상 효과 ∧ 적 ≥ 2 면 target 변형) (5) 사용 가능한 manual 유물 `{type:'useRelic', relicId}` (6) 마지막 `{type:'cashout'}`.

### 7.5 턴 시작(REDESIGN §4.4, 순서 고정)
1. `turn += 1`, `turnStart{side:'player', turn}`, `turnStats` 0.
2. 잔열: 턴 1 은 `heat = clamp(ember, 0, 10)`, 그 뒤는 `heat = carryHeat(heat, ember)`. `noHeat` 면 0. 변화 시 `heat{cause:'carry'}`.
3. 방어: `block = floor(block × keepBlockPct / 100)`(변화 시 `blockReset`).
4. 용해 틱.
5. `turnStart` 트리거(유물 → 종족).
6. (FX17) 손 보충 직후 손에 공격 코인(적 대상 `damage` 를 가진 면)이 0장이면 뽑을 더미의 첫 공격 코인과 마지막 보충 코인을 교체(결정적, rng 소비 없음, `draw` 이벤트 inst/id 치환, 상수 `ATTACK_HAND_GUARANTEE=false` 로 끔). 손 보충: `HAND_SIZE + drawPerTurn + (turn==1 ? firstTurnDraw : 0)` 장(최소 0). 드로우 더미가 비면 버림 더미를 `rng.combat` 셔플해 이어서(`shuffle{initial:false}`), 둘 다 비면 `drawStop{reason:'empty'}`. 손 상한(`HAND_MAX + handMax`)이면 `drawStop{reason:'handFull'}`(남은 드로우 버림).
7. 입력 대기.

### 7.6 토스 절차(한 코인, 원자적 — REDESIGN §4.4)
1. 손에서 제거 → 판 끝에 `{inst,id,up,merged,temp,face:null,heatAdded:0,bonus:0,order:++counters.order,target}`(`target` = 입력 또는 첫 생존 적 instId).
2. 면 결정: `pH = headsChance({heads: view.heads, merged}, {blessed, jinx, headsBonus})`, `pJ = jackpotChance({jackpot: view.jackpot, merged}, {jackpotBonus})`, `rollFace({pH,pJ}, rng.toss)`.
3. 열기 가산: `heatAdded = (J ∨ noHeat) ? 0 : addHeat(heat, faces[face].heat) − heat`; `heat += heatAdded`. 통계 `tosses`·`heads/tails/jackpots`(+turnStats).
4. 연속: 판 faces 로 `streakAt` 계산, `stats.maxStreak` 갱신. 전역 보상 없음.
5. 즉시 효과: 착지 면 `instant`(J 면은 H.instant 후 T.instant). `ctx.coin = {inst, face, stage:'I'}`, `allowChoice:true`. 선택 대기면 여기서 멈추고 `choose` 후 이어서 6~9.
6. 트리거: `tossed`(filter face·tag) → (연속 ≥ 2) `streak` → (J) `jackpot` → (J) 적 `playerJackpot`.
7. **터짐 판정**: 이 토스가 J 가 아니고 **5·6단계 뒤 최종 열기 > 0** 이면 `p = bustChance(heat, safeHeat)`; `p > 0` 이면 `rollBust(p, rng.bust)` → `bustCheck`, `stats.bustChecks += 1`, `stats.bustOdds += p`. 열기가 오르지 않은 토스(🔥0 면·식히기 코인)도 열기가 남아 있으면 판정한다(V3·V15). 토스당 최대 1회. `p == 0` 이면 이벤트·난수 없음.
8. 터짐이면 §7.7.
9. 사망 판정은 op 마다(둘 다 죽으면 패배).

`safeHeat = modifiers.safeHeat`(기본 0, 무그 1, 차가운 돌 +1).

### 7.7 터짐 절차(순서 고정 — REDESIGN §4.4-8)
**BUST1(주인님 결정 3-B): 터짐에는 예외가 없다 — 터짐을 취소하거나 판을 보존·절반 정산하거나 되감는 연산은 없다.**
1. `beforeBust` 트리거(유물 → 종족).
2. `lost = table.length`, `bust{inst, lost, insts, selfDamage}`.
4. 판 전부 → 버림 더미(소멸 코인은 소멸 더미, temp 는 제거) `coinMoved{reason:'bust'}`. payout 없음.
5. 자해 `selfDamage = bustSelfDamage(lost, modifiers.bustDamagePct)`, `> 0` 이면 체력 감소(방어 무시, `damage{kind:'bust'}`)(V7·V8·V9).
6. `heat = 0`(`heat{cause:'bust'}`, 0 이 아니었을 때), `stats.busts += 1`, `turnStats.busts += 1`.
7. `afterBust` 트리거 → 적 `playerBust` 트리거.
8. 토스 단계 계속(손의 코인은 더 던질 수 있다 — V7). 체력 0 이면 패배.

### 7.8 정산(`cashout` — REDESIGN §4.4)
판이 비어 있으면 1~5 를 건너뛰고 6(턴 종료)으로(V21, 이벤트 `cashoutStart` 없음, 통계 변화 없음).
1. `cashoutStart{heat, mult, coins}`(트리거 전 값).
2. `beforeCashout` 트리거.
3. `mult = multPct(heat, multBonus)`(트리거 반영 후 열기), `stats.maxHeat = max(…, heat)`, `stats.cashouts += 1`.
4. 판을 `order` 순으로 `payout{inst, id, face, mult, half:false}` + payout 효과(§5.4: 피해에만 `mult`). 대상이 죽었으면 첫 생존 적. 승패 결정 시 즉시 중단.
5. `afterCashout` 트리거 → 적 `playerCashout` → 판 정리(`coinMoved{reason:'cashout'}`) → `cashoutEnd{heat, mult}`. 판 ≥ 5장이고 전부 H 면 `allHeads5 += 1`, 전부 T 면 `allTails5 += 1`.
6. **턴 종료**: `turnEnd{side:'player'}` → `turnEnd` 트리거 → 손 전부 버림(`coinMoved{reason:'endTurn'}`) → 플레이어 `PLAYER_DECAY` −1 → `lastTurn = turnStats` → reactive 적 의도 재평가(`intent{reason:'react'}`) → **열기는 그대로**.
7. **적 턴**(v1 §8.6 과 같다, 기절 없음): 시작 시점 생존 ∧ `spawnedTurn != turn` 적을 index 순으로 `turnStart{side:'enemy', instId}` → 방어 0 → 용해 → 적 `turnStart` 트리거 → `enemyMove{instId, move, name}` + 효과 → `ENEMY_DECAY` −1 → 다음 의도(`intent{reason:'next'}`). 끝나면 `turnEnd{side:'enemy'}` → §7.5.

### 7.9 선택 대기(`pending`)
```json
{ "kind":"flip", "options":["k3","t1"], "source":{"kind":"coin","id":"UNC_mirror","inst":"k7"}, "remaining":1 }
```
| kind | 발생 | options |
|---|---|---|
| `flip` | `flip{target:'choose'}` | 판의 코인(자신 포함). 자기 자신 하나뿐이면 자동(`fizzle{reason:'selfOnly'}`) |
| `vanish` | `vanishCoin{select:'choose'}` | 손/판 코인 |
- 0개 → `fizzle{reason:'noOptions'}`. 코인 instant·소모품·manual 에서만 pending, 트리거·적은 `rng.combat` pick.
- 해소 후 남은 효과 → 토스 절차 6~9 이어서. `choiceRequest{kind, options}` / `choiceMade{kind, inst}` / `choiceSkipped{kind}`.
- 스냅샷: 전투 `pending`(과 `queue`)은 `BattleState` 안에 그대로 저장·복원된다(SV1 — 선택창이 열린 채 저장되며 새로고침해도 같은 후보).

### 7.10 `BattleResult`
v1 §8.14 와 같다: `{ outcome, kind, hp, maxHp, turns, goldDelta, items, pouchAdds, killed, stats, rng, oneTurnBoss, fullHpBoss }`(`stats` = v2 `state.stats` 사본).

---

## 8. 이벤트 로그 v2

모든 이벤트는 `{t, ...필드}`, 표의 필드는 **항상 존재**(해당 없으면 null). 개체 ID = `"player"` 또는 적 instId.

### 8.1 전체 표
| t | 필드 | 시점 / v1 대비 |
|---|---|---|
| `battleStart` | `kind`, `player:{hp,maxHp}`, `enemies:[{instId,id,slot,hp,maxHp}]` | 유지 |
| `turnStart` | `side`, `turn`, `instId` | 유지 |
| `turnEnd` | `side`, `turn` | 유지 |
| `shuffle` | `count`, `initial` | 유지 |
| `draw` | `inst`, `id` | 유지 |
| `drawStop` | `reason:'handFull'\|'empty'`, `remaining` | 유지 |
| **`toss`** | `inst`, `id`, `handIndex`, `tableIndex`, `order`, `target`, `face`, `pH`, `pJ`, `r1`, `r2`, `heatBefore`, `heatAdded`, `heatAfter`, `streakAt`, `bonus` | **변경**: `heatAfter` = 3단계 직후(즉시 효과 전). 삭제: `mode, cost, called, pE, hexUsed, edge, hit, miss, luck*, trip*, safe, foresight, bustRisk` |
| **`heat`** | `value`, `delta`, `cause:'face'\|'op'\|'carry'\|'bust'` | **추가**. 열기가 바뀔 때마다(0 변화 생략) |
| **`jackpot`** | `inst`, `id` | **추가**. J 착지(v1 의 `toss.edge`) |
| `streak` | `inst`, `streakAt` | **변경**(내부): 보상 필드 삭제. 연속 ≥ 2 일 때만 |
| **`bustCheck`** | `inst`, `heat`, `safeHeat`, `pBust`, `r`, `bust` | **변경**: `trip,safe` → `heat,safeHeat`. `pBust > 0` 일 때만 |
| `bust` | `inst`, `lost`, `insts`, `selfDamage`, `kept` | `inst`(터진 토스의 코인) 추가 |
| `flip` | `inst`, `from`, `to` | 유지 |
| `clone` | `inst`, `from`, `face`, `tableIndex` | 유지 |
| `fizzle` | `op`, `reason:'noTarget'\|'noOptions'\|'tableFull'\|'selfOnly'` | `miss` 삭제 |
| `consume` | `src`, `amount` | 유지 |
| **`cashoutStart`** | `heat`, `mult`, `coins` | **변경**: `trip,hype` → `heat` |
| `payout` | `inst`, `id`, `face`, `mult`, `half` | `miss,hit` 삭제, `half` 추가 |
| `cashoutEnd` | `heat`, `mult` | 필드 추가 |
| `damage` | `source`, `target`, `amount`, `blocked`, `hpLoss`, `hp`, `kind:'attack'\|'nonAttack'\|'spikes'\|'melt'\|'loseHp'\|'bust'`, `hits`, `inst` | `hit` 삭제 |
| `block` / `blockReset` / `heal` / `maxHp` | v1 그대로 | |
| `status` | `target`, `status`, `delta`, `value` | 8종만 |
| `statusBlocked` | `target`, `status`, `reason:'immune'\|'jinxShield'` | `vibeShield` → `jinxShield` |
| `coinMoved` | `inst`, `id`, `from`, `to`, `reason:'cashout'\|'bust'\|'endTurn'\|'vanish'\|'temp'` | `discard` 사유 삭제 |
| `coinAdded`, `choiceRequest`, `choiceMade`, `choiceSkipped`, `trigger`, `triggerDepth`, `itemUsed`, `itemGained`, `itemLost`, `relicUsed`, `relicSealed`, `phase`, `summon`, `summonFailed`, `death`, `gold`, `ignored`, `rejected`, `victory`, `defeat` | v1 그대로 | |
| `intent` | `instId`, `move`, `view`, `reason` | `view` = §9.5 IntentView v2 |
| `enemyMove` | `instId`, `move`, `name` | 유지 |
| **삭제** | `mojo`, `luck`, `trip`, `calls`, `foresight`, `retoss`, `vision`, `stunned` | |

### 8.2 묶음 순서(테스트가 단언하는 상대 순서)
- **토스**: `toss` → `heat{cause:'face'}`(가산 ≠ 0) → `jackpot`(J) → `streak`(≥2) → 즉시 효과 이벤트(J 는 H 면 효과 다음 T 면 효과) → `tossed`·`streak`·`jackpot` 트리거 이벤트 → `bustCheck`(판정 시) → 터짐 묶음.
- **터짐**: `beforeBust` 트리거 → `bust` → `coinMoved{reason:'bust'}`×lost → `damage{kind:'bust'}`(> 0) → `heat{cause:'bust'}`(열기 > 0 이었을 때) → `afterBust` 트리거 → 적 `playerBust`.
- **정산**(판 비지 않음): `cashoutStart` → `beforeCashout` 트리거 → (`payout` → 그 코인 효과 이벤트)×판 → `afterCashout` 트리거 → `coinMoved{reason:'cashout'}`× → `cashoutEnd` → 턴 종료 묶음.
- **턴 종료 → 적 턴 → 턴 시작**: `turnEnd{side:'player'}` → `coinMoved{reason:'endTurn'}`× → `status`(감소) → [`intent{reason:'react'}`] → (적마다 `turnStart{side:'enemy'}` → `enemyMove` → 효과 → `intent{reason:'next'}`) → `turnEnd{side:'enemy'}` → `turnStart{side:'player'}` → `heat{cause:'carry'}` → `blockReset` → 용해 → 트리거 → `draw`×n.

**예 — 열기 1, 손 `[k1 BAS_jab]`(H 🔥2 피해 6), r1=99 r2=12 → H, 판정 r=50:**
```json
[
 {"t":"toss","inst":"k1","id":"BAS_jab","handIndex":0,"tableIndex":0,"order":1,"target":"e0","face":"H","pH":50,"pJ":2,
  "r1":99,"r2":12,"heatBefore":1,"heatAdded":2,"heatAfter":3,"streakAt":1,"bonus":0},
 {"t":"heat","value":3,"delta":2,"cause":"face"},
 {"t":"bustCheck","inst":"k1","heat":3,"safeHeat":0,"pBust":10,"r":50,"bust":false}
]
```

---

## 9. 미리보기 순수 함수

모두 입력 불변·난수 상태 불변(사본 드라이런 허용). 결과는 JSON 직렬화 가능.

### 9.1 `tossOdds(content, state, { inst, target? }) → TossOdds | null`
던질 수 없으면(`canToss` 거부, pending, over) `null`.
```json
{ "inst":"k3", "pH":40, "pJ":2, "odds":{"H":3920,"T":5880,"J":200},
  "heatNow":4, "safeHeat":0,
  "faces":{
    "H":{ "odds":3920, "heatAdded":3, "heatFinal":7, "check":true,  "pBust":45, "mult":220, "uncertain":false,
          "cashout":{"damage":38,"block":6,"heal":0} },
    "T":{ "odds":5880, "heatAdded":0, "heatFinal":4, "check":true,  "pBust":15, "mult":160, "uncertain":false,
          "cashout":{"damage":15,"block":6,"heal":0} },
    "J":{ "odds":200,  "heatAdded":0, "heatFinal":4, "check":false, "pBust":0,  "mult":160, "uncertain":false,
          "cashout":{"damage":30,"block":6,"heal":0} } },
  "bustByFace":{"H":45,"T":15,"J":0}, "bustMax":45, "bustMin":0, "bustTotal":26, "exact":false, "uncertain":false }
```
| 필드 | 정의 |
|---|---|
| `pH`, `pJ`, `odds` | §7.6-2 의 값, `faceOdds(pH,pJ)` |
| `heatNow`, `safeHeat` | 현재 열기, `modifiers.safeHeat` |
| `faces[f]` | `odds[f] == 0` 이면 `null`. 아니면 **엔진 드라이런**: 이 코인을 면 `f` 로 강제 착지시키고 토스 1~6단계(즉시 효과·트리거 포함)를 사본에서 실행한 결과. `heatAdded`(3단계), `heatFinal`(7단계 판정 직전 열기), `check`(판정이 일어나는가 = J 아님 ∧ `heatFinal > 0` ∧ `pBust > 0`), `pBust = J ? 0 : bustChance(heatFinal, safeHeat)`, `mult = multPct(heatFinal, multBonus)`, `cashout` = 그 드라이런 상태(터지지 않았다고 가정)에서의 `cashoutPreview(...).total` |
| `uncertain` | 드라이런 중 선택 대기(`choose`)·`randomEnemy`·무작위 선택이 끼어 값이 바뀔 수 있음 |
| `bustByFace` | 면별 `pBust`(나올 수 없는 면 `null`) |
| `bustMax` / `bustMin` | 나올 수 있는 면의 `pBust` 최댓값 / 최솟값 |
| `bustTotal` | 합계 터질 확률 = `Math.round(Σ odds[f] × pBust[f] / 10000)`(정수 %, §19 D6) |
| `exact` | 나올 수 있는 모든 면의 `pBust` 가 같고 `uncertain` 인 면이 없음 |
| `uncertain` | 어느 면이든 `uncertain` |

### 9.2 `cashoutPreview(content, state) → CashoutPreview`
"지금 정산하면": 정산 1~4단계(`beforeCashout` 트리거 포함)를 사본에서 드라이런한 결과. 판이 비면 모든 값 0, `coins:[]`.
```json
{ "heat":7, "mult":220, "coins":[{"inst":"k1","face":"H","damage":13,"block":0,"heal":0}], "total":{"damage":38,"block":6,"heal":0}, "lethal":true }
```
| 필드 | 정의 |
|---|---|
| `heat`, `mult` | 트리거 반영 후 정산 열기·배수(실제 첫 `payout.mult` 와 같다) |
| `coins[i]` | 판 순서. `damage` = 그 코인 payout 이 만든 `damage` 이벤트 `amount`(흡수 전) 합, `block` = `block` 이벤트 `delta` 합(플레이어), `heal` = `heal` 이벤트 `amount` 합 |
| `coins[i].calc` | (FX18, 추가 필드) 피해를 낸 코인의 산식 재료 `{base, hits, strength, mult, weak, vulnerable, blocked}` — `base` = 면 피해(보너스·반감 반영, 힘 제외, 여러 번 때리면 합), `mult` = 그 정산 배수, `blocked` = 적 방어가 흡수한 양. 피해를 못 낸 코인은 `null` |
| `coins[i].over`, `.wouldDamage` | (FX18) 앞 코인들로 적이 이미 쓰러져 **정산되지 않는 코인**이면 `over: true`, `damage: 0`, `wouldDamage` = 적 체력이 충분했다면 냈을 피해(적 체력을 늘린 사본으로 다시 드라이런). 그 밖에는 `over: false`, `wouldDamage == damage` |
| `total` | `coins` 의 합(트리거 효과는 포함하지 않는다 — 코인 payout 만; 초과분은 들어가지 않는다) |
| `lethal` | 드라이런 결과 승리 |
속성(테스트): 같은 상태에서 실제 `cashout` 이 낸 `payout` 직후 이벤트들의 합과 `coins`/`total`/`mult` 가 **정확히 같다**.

### 9.3 `heatView(content, state) → { heat, safeHeat, bustNow, mult, carryNext, table:[{heat, bust, mult}] }`
열기 게이지(HUD). `bustNow = bustChance(heat, safeHeat)`(이번 토스가 열기를 안 올려도 걸리는 확률), `mult = multPct(heat, multBonus)`, `carryNext = carryHeat(heat, 0)`, `table` = h=0..10 각 칸의 `{heat:h, bust: bustChance(h, safeHeat), mult: multPct(h, multBonus)}`.

### 9.4 `bustOutlook(content, state) → { min, max, n } | null`
던질 수 있는 손 코인 전부의 `tossOdds.bustMax` 범위와 개수. 토스 불가(over·pending·손 0·판 가득)면 null.

### 9.5 `intentView(content, state, instId) → IntentView`
```json
{ "icon":"attack", "secondary":"hinder", "damage":7, "times":1, "total":7, "hidden":false, "label":"7" }
```
`icon ∈ attack, defend, buff, hinder, summon, unknown`(REDESIGN §4.9). 분류: `damage` → attack; `block` → defend; 자기·allAllies `apply`(힘·가시)·`heal` → buff; 플레이어 대상 `apply`(약화·취약·용해·징크스·불씨) → **hinder**; `summon` → summon; `hidden` → unknown(수치 null, `hinderReveal` 이면 `secondary` 만 실제). 복합: attack 이면 secondary = (defend > hinder > buff) 첫 존재. `damage` = 첫 공격 1타 예측(적 힘·약화·플레이어 취약·`damageTakenFlat`·배율), `label` ≤ 10자(`"7"`, `"5×2"`, `"방어 8"`, `"힘 +2"`, `"징크스 2"`, `"부하 1"`, `"?"`).

**`parts`(FX24-5)**: 행동의 **모든 구성요소**를 순서(attack → defend → summon → curse → debuff → buff → heal)대로 낸 목록 `[{kind, status|null, n, times?, total?}]`(같은 종류·상태는 합산). DIFF1: `{kind:'heat', status:null, n, gain}` 추가(순서는 curse 와 같은 자리 — debuff 앞) — `n` 은 적힌 수치, `gain` 은 적이 움직일 때 실제로 오를 열기(`min(n, 상한−열기)`, `noHeat`·`heatCap` 반영, 앞선 적의 달아오름 누적). 클라이언트 의도 칩은 `parts` 로 요소마다 아이콘+숫자를 그린다(복합 행동 = 피해+상태 등). `hidden`·`unknown` 은 `[]`.
`enemyMaxHp(content, id, scale)` · `encounterMaxHp(content, id, scale)`(party 보스는 구성원 합계) · `runEnemyMaxHp(content, dose, id)`: 전투 생성(`makeEnemy`)과 지도·도감 표시가 같이 쓰는 적 최대 체력(`ENEMY_HP_PCT`·`BOSS_HP_PCT`·도즈 `hpPct`/`bossHpPct`/`houseHp` 반영).
`run.reward.coinResult`(FX24-1): `{result:'picked', index, id}` | `{result:'skipped', gold}` — 코인 보상 결과의 정본(저장·이어하기에 남음). 이벤트 `rewardPicked{index,id}` · `rewardSkipped{gold}`. `gold` 는 건너뛰어 받은 칩(FX29b: 전투 보상 `reward.gold` 와 따로 표시; 옛 저장엔 없음).

`buyItem{index, replaceSlot?}`(FX29b): 소모품 칸이 가득일 때만 `replaceSlot`(0-based, 비어 있지 않은 칸)을 받아 그 칸을 새 소모품으로 바꾼다 — 값은 그대로 치르고 사라진 소모품은 환불 없음. 이벤트 `itemDiscarded{slot,id}`·`itemGained{slot,id}`·`purchased`. `replaceSlot` 없이 가득이면 기존대로 `itemSlotsFull`, 빈 칸이 있으면 `replaceSlot` 은 무시한다.

---

## 10. 난수 소비 순서
| 스트림 | 소비 |
|---|---|
| `rng.toss` | 토스마다 `rollFace`: **H/T 착지 2개, J 착지 1개**(pJ = 0 이어도 r1 소비). 그 외 금지(뒤집기·복제는 소비 없음) |
| `rng.bust` | `bustCheck` 당 1개(`pBust > 0` 일 때만). J 토스·열기 0·`heat ≤ safeHeat` 면 0개 |
| `rng.combat` | 초기 셔플(n−1) → 첫 의도(weighted 적마다 1) → 이후 발생 순서대로 리셔플·`randomEnemy`·무작위 선택·`addCoin to:draw` 위치·트리거 `item` pick·weighted 의도·소환 |

---

## 11. 불변 조건(테스트 대상)
1. 코인 보존: `hand ∪ drawPile ∪ discardPile ∪ vanishPile ∪ table` inst 집합 = 주머니 ∪ 생성 temp − 제거 temp, 중복 없음.
2. `0 ≤ heat ≤ 10` 정수, `hand.length ≤ HAND_MAX + handMax`, `table.length ≤ TABLE_MAX + tableMax`, `0 ≤ hp ≤ maxHp`, `block ≥ 0`, `jinxShield ≥ 0`, 상태는 8종·범위 안·값 0 키 없음, player 에 삭제 필드 없음.
3. 생존 적 ≤ 3, slot 서로 다름.
4. `phase === 'over'` ⇔ `outcome !== null` ⇔ `result !== null`. over 뒤 모든 행동 `wrongPhase`.
5. `pending !== null` 이면 `choose` 외 행동은 `pendingChoice`.
6. 판 코인 `face ∈ {H,T,J}`, `heatAdded ∈ 0..3`(복제·J 0).
7. JSON 왕복 후 같은 행동열 → 같은 상태·이벤트(V23).

---

## 12. 런 어댑터(`v2/run.js`)·`RunState` v2

### 12.1 함수(v1 §11.1 과 같은 시그니처, 첫 인자는 v2 `Content`)
`createRun(content, { seed, speciesId, dose = 0, daily = null, unlocks })`, `dispatchRun(content, run, action) → { run, events, battleEvents }`, `legalRunActions`, `summarizeRun`, `serializeRun`, `restoreRun`, `validateRunSnapshot`, `computeScore`. 맵·보상·상점·이벤트 절차는 v1 §11 그대로(v1 의 `runmap.js`·`pouch.js`·`events.js` 재사용 가능), 전투만 v2 엔진.

### 12.2 `RunState` v2 = v1 §11.2 와 같은 모양 + 차이
| 키 | v2 |
|---|---|
| `rulesVersion` | **2**(항상 존재) |
| `v` | 1(RUN_VERSION — 스냅샷 모양 버전은 그대로) |
| `modifiers` | v2 `MODIFIER_DEFAULTS` 전 키 |
| `nextCombat` | `{ playerStatus: {} }`(`foresight` 삭제) |
| `shop.services` | `{ upgrade }` 만 |
| `stats` | §12.3 |
| 행동 | v1 표에서 `restMerge`, `buyMerge`, `buyReforge` 삭제 → 거부 `unknownAction`. 나머지 그대로 |

### 12.2a 선택 대기(pending) 저장 — SV1(P2-SV-3)
선택 대기 중 상태도 세이브에 실린다. "엿보고 되돌리기"(코인 뒤집기 선택·이벤트 결제 뒤 새로고침으로 선택 전으로 돌아가 다른 코인을 고르거나 재화를 되찾기) 차단이 목적.
- 저장 시점: 상태를 실질적으로 바꾼 행동이 확정된 직후(`flow.runAct`·전투 `S.act` → `state.commitRun`). `commitRun` 은 `run.pending`·`run.battle.pending` 이 있어도 저장한다(옛 "pending 이면 건너뜀" 폐기). 난수 상태(`run.rng`)·소비된 아이템·재화·확정된 토스 결과가 같은 스냅샷에 들어 있다.
- `restoreRun`: `run.pending` 은 전투 밖에서만 허용(전투 중 `run.pending` 은 전과 같이 `BAD_STATE`). 모양 검사 — `kind ∈ {coinChoice, relicChoice, itemReplace, upgradeFace, removeCoin, merge, transform, swapFaces, loseRelic}`, `rest` 배열, 후보 배열(`coins`/`relics`/`options`). 위반은 `BAD_STATE`. `pending == null` 인 옛 세이브는 그대로 통과(`rulesVersion`·`RUN_VERSION` 불변).
- 클라이언트: `resumeRun` → 씬 진입 때 `createPendingFlow.check()`(보상·이벤트·상점) 와 전투 `makeDisp` 가 `pending` 을 읽어 같은 선택창을 다시 연다. 서버 블롭은 run 내부를 검사하지 않고(256KB 한도, pending ≤ 수 KB) 스키마 변경 없음.

### 12.3 `run.stats` / `RUN_STATS` v2
`floors, kills, elites, bosses, actsCleared, tosses, heads, tails, jackpots, busts, bustChecks, bustOdds, maxStreak, maxHeat, allHeads5, allTails5, merges, oneTurnBoss, fullHpBoss, timeMs`.
`summarizeRun(...).stats` 는 위 키 + `victory, pouchSize, timeSec, dose, doseWin` + **v1 호환 별칭**(업적·해금·세이브 통계 합집합용, REDESIGN §9.2): `edges = jackpots`, `maxTrip = maxHeat`, `maxCashoutTrip = maxHeat`, `calls = 0`, `callHits = 0`, `maxCallStreak = 0`, `maxLuck = 0`, `minLuck = 0`. 즉 v1 `RUN_STATS` 의 모든 키가 존재한다(v1 `achievements.js`·`unlocks.applyRunEnd` 를 그대로 쓸 수 있다).

### 12.4 점수 `computeScore(input, K?)`
v1 §15 와 같은 틀: `parts = { kills×10, elites×50, bosses×200, floors×5, hp×2, floor(gold/2), jackpots×25, heat: maxHeat×10, time }`, `mult = 10 + dose`, `total = floor(base × mult / 10)`(REDESIGN §4.11).

---

## 13. 규칙 버전 디스패처(`src/shared/rules.js`)·세이브·일일

### 13.1 `RulesContent`
`{ v1: Content(v1), v2: ContentV2 | null }`. v1 런은 `v2` 가 없어도 된다. v2 런에 `v2` 가 없으면 throw `BAD_ARG`.

| 함수 | 정의 |
|---|---|
| `RULES_VERSIONS` | `[1, 2]` |
| `DEFAULT_RULES_VERSION` | 새 런 기본값. **2026-12-28 부터 2**(사용자 결정 "v2를 기본값으로", 롤백 = 1 로 되돌림). 스냅샷에 `rulesVersion` 이 없으면 여전히 1(`rulesVersionOf`) — 구세이브·진행 중 v1 런은 v1 로 끝까지 간다 |
| `rulesVersionOf(runOrSnapshot) → 1 \| 2` | `rulesVersion` 키 없음 → **1**. 1·2 외 값 → throw `BAD_STATE` |
| `engineFor(version) → { createRun, dispatchRun, legalRunActions, summarizeRun, serializeRun, restoreRun, validateRunSnapshot }` | 1 → v1 `src/shared/run.js` 의 **같은 함수 객체**, 2 → v2 run.js. 그 밖 → `BAD_ARG` |
| `createRulesContent(raw, { validate = true } = {}) → { v1, v2, migration }` | `v1 = createContent(raw)`(v1), `m = migrateContentV2(raw)`, `v2 = createContentV2(m.content)`, `migration = { manual: m.manual, warnings: m.warnings, counts: m.counts }` |
| `createRun(rc, opts) → { run, events }` | `version = opts.rulesVersion ?? DEFAULT_RULES_VERSION`. 1 → v1 `createRun(rc.v1, opts 의 나머지)` 결과를 **그대로**(키 추가 없음 — 없으면 1 이므로). 2 → v2 `createRun(rc.v2, …)`(`rulesVersion:2`) |
| `dispatchRun(rc, run, action)` / `legalRunActions(rc, run)` / `summarizeRun(rc, run)` | `rulesVersionOf(run)` 의 엔진으로 위임(v1 결과와 깊은 비교 동일) |
| `serializeRun(run)` | 엔진 위임(JSON 문자열) |
| `restoreRun(rc, data)` / `validateRunSnapshot(rc, data)` | `data` 의 `rulesVersion`(없으면 1)으로 엔진 선택(V24) |

### 13.2 세이브(`save.js` — v1 공용; SAVE1 로 `story` 키·`SAVE_VERSION` 2 추가, 아래 불릿 참고)
- `save.run` = RunState(v1 또는 v2). v2 런의 `rulesVersion` 키는 v1 `validateSave` 가 허용한다(run 은 `{v, seed, speciesId, …}` 얕은 검사). 세이브 블롭 `version` 은 SAVE1 부터 2(RULES_V2 'SAVE1' 절).
- `settings.rulesVersion`(새 런 기본 규칙 설정, 1|2)은 save.js 의 선택 키다(없으면 `DEFAULT_RULES_VERSION` = 2; 설정 「새 규칙」 끄기 = 1). 새 런 규칙 우선순위: `opts.rulesVersion`(일일 도전) > URL `?rules=1|2` > `settings.rulesVersion` > 기본값. v2 콘텐츠 로딩이 실패하면(`!REG.v2`) 항상 1 로 폴백.
- `settings.tutorialV2Seen`(선택 bool): 새 규칙 튜토리얼 안내를 이미 봤거나 답함. v1 튜토리얼을 끝낸 사용자(`tutorialDone`)에게 첫 v2 전투 직전 한 번만 묻는다. 서버 PUT/GET 은 `save.run.rulesVersion`·`settings.rulesVersion`·`tutorialV2Seen` 을 그대로 보존한다(`test/server/sw1_rules_default.test.js`).
- 진행 중 런은 스냅샷의 `rulesVersion` 엔진으로 끝까지 간다(롤백해도 v2 런은 v2 로).

### 13.3 일일 도전
| 함수 | 정의 |
|---|---|
| `DAILY_V2_FROM` | v2 일일 도전 시작 날짜 `"YYYY-MM-DD"` 또는 null. **`'2026-12-28'`**(그 전날 12-27 까지는 v1) |
| `dailyRulesVersion(date, { v2From = DAILY_V2_FROM } = {}) → 1 \| 2` | `v2From != null && date >= v2From` 이면 2, 아니면 1(같은 날 모두 같은 규칙) |
| `dailySetup(rc, date, { v2From } = {}) → { date, seed, speciesId, dose, rulesVersion }` | v1 `daily.dailySetup(rc.v1, date)` 결과 + `rulesVersion`. 일일 런은 `createRun(rc, { seed, speciesId, dose, daily: date, rulesVersion })` |

---

## 14. 데이터 이전 `migrateContentV2(rawV1) → { content, manual, warnings, counts }`

- 입력: v1 `RawContent`(§4.1 v1). 입력 불변. 결정론(같은 입력 → 깊은 비교 동일). throw 하지 않는다(입력 모양 오류는 `warnings` 에 `BAD_INPUT`, 해당 항목은 건너뜀). 단 입력이 객체가 아니면 throw `BAD_ARG`.
- 반환 모양은 D1 브리프(`{ content: rawV2, manual: [{kind,id,reason}], warnings: [] }`)와 같고 `counts` 가 추가된다(D26).
- `content`: `RawContentV2`(§4.1). **`validateContent(content).errors` 가 비어 있어야 한다**(수동 항목도 엔진이 돌 수 있는 자동 대체값을 넣는다. REDESIGN 이 대체안을 적어 둔 곳은 그 값을 권장 — D1 의 `data/v2/manual_resolved.json` 이 그 자리).
- `counts = { coins, relics, items, enemies, bosses, events, species }`(출력 개수 = 입력 개수).
  - `manual: ManualItem[]`, `ManualItem = { kind, id, reason }`(정확히 이 세 키), `kind ∈ coins|relics|items|enemies|bosses|events|species`(= RawContent 파일 키), `reason` 코드: `callIdentity`(콜·예지 정체성 코인), `vision`(비전 코인), `retain`(보유 코인), `relicRedesign`, `oracleItem`, `reactiveLuck`(적 reactive 의 `playerLuck`), `eventTerm`(이벤트 예지·혼미·안전선·리포지), `species`(종족 전부).
  - `warnings: Warning[]`, `Warning = { code, kind, id, msg }`: `IDENTITY_REVIEW`(수동 아님 + `calls`/`foresee` 를 `draw` 로 바꾼 코인·유물·소모품), `SAME_SHAPE`(권장 동형 분화), `TEXT_REVIEW`(유물·소모품 `text` 용어 치환 후 재검토), `TEXT_LONG`(생성 면 텍스트 > 24자), `DROPPED_MODIFIER`(대체 없는 수정자 삭제), `DROPPED_TRIGGER`(`call` 트리거 등 삭제), `UNREACHABLE_ACH`(v2 에서 도달 불가 업적 조건), `BAD_INPUT`.
- ID·`name`·`art`·`flavor`·`unlock`·`species`·`rarity`·`heads`·`vanish`·`lines`·`portrait`·`party`·`sprite` 는 **바꾸지 않는다**(P5).

### 14.1 op 변환표(REDESIGN §6.1 — 코인·유물·소모품·적·이벤트·종족·도즈 전부, `if/repeat/vision` 내부 재귀)
| v1 | v2 |
|---|---|
| `trip{n>0}` | `heat{n}`. 단 **코인 면 `instant` 의 `trip{n>0}` 은 면 열기에 합산하고(§15.3) op 는 지운다**(D23 — 예: 납 조각 T `트립 +1·행운 −5` → `🔥1 징크스 1`) |
| `trip{n<0}` | `cool{−n}` |
| `apply chill n` | `cool{n}` |
| `apply hype n` | `heat{n}`(payout·beforeCashout 에서도 `heat` — 단계 규칙상 P 에서 허용되지 않으면 그 효과를 같은 면의 `instant` 끝으로 옮긴다) |
| `luck{n>0}` | `apply blessed max(1, round(n/10))` |
| `luck{n<0}` | `apply jinx max(1, round(−n/10))` |
| `apply blessed n` / `apply jinx n` | `ceil(n/2)` 겹 |
| `apply hex n` | `apply jinx n` |
| `apply glitch n` | `apply jinx 1` |
| `apply tilt n` | `apply ember n` |
| `apply dazed n` | `apply ember 1` |
| `apply frail n` | `apply weak n` |
| `apply marked n` | `apply vulnerable 1` |
| `apply regen n` | `heal{n}`(payout 로 — instant 에 있었으면 같은 면 payout 앞에) |
| `apply dexterity n` | `block{3n}`(payout 로, 위와 같은 이동) |
| `apply stun n` | `apply weak 2` |
| `mojo{n}` / `calls{n}` | `draw{n}` |
| `retoss{target}` | `flip{target}` |
| `foresee{n}` | `draw{1}`(전투 문맥). 런 문맥(이벤트) `foresee{n}` → `nextCombat{status:'blessed', n:1}` |
| `vision{…}` | 수동(자동 대체: 비전 트리거의 효과를 변환해 같은 면 `instant` 에 직접 넣는다) |
| `doubleStatus`, `discard` | 삭제(경고 없음, 사용처 0) |
| 조건 var `trip` / `playerTrip` / `edgesOnTable` / `lastTurnEdges` | `heat` / `playerHeat` / `jackpotsOnTable` / `lastTurnJackpots` |
| 조건 var `luck, playerLuck, called, hit, pushed, calls, foresight, lastFace, tripSafe` | 수동. 자동 대체값은 구현 자유(검증 통과만 요구) — REDESIGN 대체안(§6.5: 스핑크스 `playerBlessed ≥ 1`, 주교 `playerHeat ≥ 5`, 하우스 `playerBlessed ≥ 2`)을 권장 |
| 조건 pattern 의 `E` | `J` |
| 스케일 `trip` / `edgesOnTable` | `heat` / `jackpotsOnTable` |
| 스케일 `luck, mojo, callsLeft, stacks` | 수동(현재 사용처 0) |
| 상태 키(`nextCombat.status`, `combat.playerStatus`, 적 `immune`) | 위 apply 규칙과 같은 대응(값 변환 포함). `immune:['stun']` → `immune:[]` |
| 트리거 `on: edge` / `playerEdge` | `jackpot` / `playerJackpot` |
| 트리거 `on: call` | 삭제 + `DROPPED_TRIGGER`(해당 유물·종족은 수동 목록에 있다) |
| filter `face:'E'` | `face:'J'`. filter `pushed/called/hit` 삭제 |
| 수정자 키 | §4.4 `MODIFIER_RENAMES`(`tripMulBonus n → multBonus 10n`), 같은 키로 모이면 합. 삭제 키 → `DROPPED_MODIFIER` |
| 도즈 `edgeBase` | `jackpotBase` |
| 적 의도 분류 `vibe`/`debuff` | `hinder`(엔진 분류 — 데이터 변경 없음) |

### 14.2 코인(REDESIGN §6.2)
1. `cost, trip, retain, edge(→jackpot), faces.E, up.E, up.cost, up.edge` 제거. `jackpot = edge ?? 2`(항상 기록).
2. 면 열기 = `faceHeatFor(v1Face, { coinTrip })`(§15.3). 강화면(`up.H`, `up.T`)도 각각 산정(강화면에 `payout` 이 없으면 원본 면 payout 기준).
3. op 변환(§14.1).
4. `type = coinType(v2Coin)`(§15.2). `tags` 는 `strike/guard/trick/combo` 만 남긴다. 남는 태그가 0개면 `["trick"]`(§19 D10).
5. 모든 면 `text = faceText(face, { names })`(§15.1). 사람이 쓴 v1 `text` 는 버린다.
- 수동 기대 집합(`MANUAL_EXPECTED.coins`): `GLM_oracle_eye, UNC_prophecy, COM_call_card, COM_peek_lens`(callIdentity), `RAR_third_eye, UNC_insurance_chip, UNC_safety_net, RAR_house_key, RAR_dealer_glove`(vision), `RAR_infinity_coin`(retain) — **10장**(§19 D3: REDESIGN 의 "비전 6·수동 11" 은 실제 데이터 5·10).
- 권장 동형 분화 → `SAME_SHAPE` 경고(수동 목록에 넣지 않는다).

### 14.3 유물·소모품·적·이벤트·종족
| 파일 | 자동 | `MANUAL_EXPECTED` |
|---|---|---|
| relics | 수정자 키 변환, 트리거·효과·조건 변환, `text` 용어 치환(트립→열기, 안전선→식힘, 배드 트립→터짐, 가장자리→잭팟, 모조→뽑기, 공명→연속) + `TEXT_REVIEW` | `REL_callers_ring, REL_prophets_tongue, REL_double_or_nothing, REL_pair_pin, REL_crystal_ball, REL_infinite_bag, REL_monks_calm`(7) |
| items | 효과 변환, `text` 치환 | `ITM_oracle_lens`(1) |
| enemies·bosses | 행동·트리거·`ai` 조건 변환 | `EL_sand_sphinx, BOSS_bishop_404, BOSS_the_house`(3, `reactiveLuck`) |
| events | 런 op 그대로, 효과 내 전투 op·상태·수정자 키 변환 | `EV_tarot_slug, EV_sand_oracle, EV_vending_alien, EV_zen_garden, EV_mirror_booth`(5) |
| species | 수정자·트리거 변환 | 6종 전부 |
| achievements | **그대로**(v2 요약 통계에 v1 별칭이 있고 계정 통계는 v1 세이브 키이므로 — §12.3). v2 에서 도달 불가 조건은 `UNREACHABLE_ACH` 경고: `ACH_trip_12`(maxTrip ≥ 12 > HEAT_MAX), `ACH_call_10`, `ACH_call_streak`, `ACH_luck_60`, `ACH_luck_m60` | — |
| constants | v1 런 상수 유지 + v2 상수 기본값, §2.1 삭제 키 제거, `SHOP.service = {upgrade}` | — |
**수동 탐지 = 규칙 ∪ 지정 목록**(입력에 그 ID 가 있을 때만):
| 파일 | 규칙(어떤 입력에도 적용) | 지정 목록(REDESIGN 판단) |
|---|---|---|
| coins | `vision` op(강화면 포함) 또는 `retain:true` | callIdentity 4장 |
| relics·items | `foresee` op, `call` 트리거, filter `pushed/called/hit`, **대응 없는** 조건 var(`luck, playerLuck, called, hit, pushed, calls, foresight, lastFace, tripSafe` — `trip`·`edgesOnTable` 처럼 이름만 바뀌는 것은 제외), 대체 없는 수정자(`calls, callMulPct, streakBonus, dazedOnBust, startForesight`) | `REL_infinite_bag`, `REL_monks_calm` |
| enemies·bosses | `ai`(reactive·until)·행동 조건의 대응 없는 조건 var | — |
| events | 런 `foresee` op, `modifier.key == 'startForesight'` | `EV_vending_alien`, `EV_zen_garden`, `EV_mirror_booth` |
| species | 전부 | — |
실제 데이터에서 이 합집합은 아래 `MANUAL_EXPECTED` 와 정확히 같다(테스트가 단언).

`MANUAL_EXPECTED`(v2 공개 상수) = `{ coins:[10], relics:[7], items:[1], enemies:[1](EL_sand_sphinx), bosses:[2](BOSS_bishop_404, BOSS_the_house), events:[5], species:[6] }` — 합계 **32건**. 테스트는 `manual` 의 `(kind,id)` 집합이 이것과 같음을 단언한다.

---

## 15. 면 텍스트·유형·면 열기(순수 함수)

### 15.1 `faceText(face, { names = {} } = {}) → string`
`face = { heat, instant?, payout? }`. 형식: `[🔥n ]효과1 · 효과2 …`(REDESIGN §4.6). `heat == 0` 이면 🔥 생략. 효과가 하나도 없으면 효과 자리에 `없음`(예 `없음`, `🔥1 없음`). 효과 순서 = `instant` 다음 `payout`. 한 줄(개행 없음), 변수 기호 `n`·`x`·`X` 를 쓰지 않는다, 숫자는 실제 값. 길이는 코드 포인트 기준(`[...s].length`), 24자 초과면 migrate 가 `TEXT_LONG` 경고.
| op | 문구 |
|---|---|
| `damage n` | `피해 n`; `times t>1` → `피해 n×t`; target `allEnemies` → `모든 적 피해 n`; `randomEnemy` → `무작위 적 피해 n` |
| `block n` / `heal n` / `loseHp n` / `maxHp n` | `방어 n` / `회복 n` / `체력 −n` / `최대 체력 +n` |
| `apply s n` | 대상이 적(기본·`enemy`)이면 `적 <상태> n`, `allEnemies` 면 `모든 적 <상태> n`, 플레이어 전용·`self`·`player` 면 `<상태> n`. 상태명: 힘·약화·취약·용해·가시·축복·징크스·불씨 |
| `cleanse` | `"debuffs"` → `디버프 제거`, 상태 → `<상태> 제거` |
| `draw n` / `heat n` / `cool n` | `뽑기 n` / `열기 +n` / `식히기 n` |
| `flip` | `last` → `이 코인 뒤집기`, `prev` → `앞 코인 뒤집기`, `choose` → `코인 하나 뒤집기`, `allTails` → `뒷면 전부 뒤집기`, `allHeads` → `앞면 전부 뒤집기`, `all` → `판 전부 뒤집기` |
| `clone` | `last` → `자신 복제`(n>1: `자신 복제 n`), `prev` → `앞 코인 복제`(n>1 같은 방식) |
| `vanishCoin` | `from:self` → `소멸`, 그 밖 → `코인 소멸 n` |
| `addCoin` | `<names[coin] ?? '코인'> 추가`(n>1: ` n`) |
| `scale` 붙은 수치 | `<기본 문구>+<소스>`(mul>1 이면 `+<소스>×mul`, div>1 이면 `+<소스>÷div`). 소스명: heat 열기, streak 연속, streakAt 연속, headsOnTable 앞면 수, tailsOnTable 뒷면 수, jackpotsOnTable 잭팟 수, tableCount 판 코인 수, block 방어, missingHp 잃은 체력, strength 힘, handSize 손 코인 수 |
| `if` | `<조건>: <then 문구>` (+ else 있으면 ` / <else 문구>`). 조건: pattern `HH` → `HH`, `var op value` → `<변수명> value 이상/이하/초과/미만/같음` |
| `repeat n` | `(<내부 문구>)×n` |
| 그 밖 | 구현 자유(한 줄·변수 기호 금지 규칙만 지킨다) |
예(테스트 고정): `{heat:2,payout:[damage 6]}` → `🔥2 피해 6`; `{heat:0,payout:[block 6]}` → `방어 6`; `{heat:3,payout:[damage 3 ×3]}` → `🔥3 피해 3×3`; `{heat:0,instant:[draw 1, cool 1]}` → `뽑기 1 · 식히기 1`; `{heat:1,payout:[damage 4, apply weak 1]}` → `🔥1 피해 4 · 적 약화 1`; `{heat:0,instant:[flip prev]}` → `앞 코인 뒤집기`.

### 15.2 `coinType(coin) → 'safe'|'gamble'|'prep'`(REDESIGN §4.7)
`coin.type` 이 있으면 그 값. 아니면 기본 면 H·T 기준: 어느 면이든 `heat ≥ 2` → `gamble`; 양면 `heat == 0` 이고 어느 면 instant 에도 `heat` op 없음 → `safe`; 그 외 → `prep`.

### 15.3 `faceHeatFor(v1Face, { coinTrip = 1 } = {}) → 0..3`(REDESIGN §6.2-2)
`D = Σ(payout 의 damage) n × (times ?? 1) × (target === 'allEnemies' ? 1.5 : 1)`. `if` 는 `max(D(then), D(else))`, `repeat` 는 `n × D(effects)`, `scale` 은 무시(기본 n 만). `Df = floor(D)`; `Df ≥ 9 → 3`, `6..8 → 2`, `1..5 → 1`, `0 → 0`. 그다음 면 `instant` 의 `trip{n>0}` 합을 더하고, `coinTrip === 2` 면 +1, `min(·, 3)`. (경계: D 5 → 1, 6 → 2, 8 → 2, 9 → 3; allEnemies n=4 → 6 → 2, n=3 → 4.5 → 4 → 1)

---

## 16. 키워드 v2·폐기어(REDESIGN §5.2)
`KEYWORDS_V2: { id, term, group }[]` — **36개**, `id` 유일, `group ∈ core(13)|status(8)|coin(5)|intent(5)|run(5)`.
| group | term(순서대로) |
|---|---|
| core | 코인, 면, 잭팟, 던지기, 판, 열기, 배수, 터짐, 정산, 뽑기, 체력, 방어, 피해 |
| status | 힘, 약화, 취약, 용해, 가시, 축복, 징크스, 불씨 |
| coin | 뒤집기, 복제, 연속, 일회용, 식히기 |
| intent | 공격, 방어, 강화, 방해, 소환 |
| run | 칩, 유물, 소모품, 정예, 보스 |
(`방어` 는 core 와 intent 에 각각 있다 — id 는 다르다. §19 D14)

`RETIRED_TERMS`(v2 플레이어 문자열 금지어): `트립, 배드 트립, 안전선, 모조, 푸시, 콜, 행운, 예지, 비전, 가장자리, 에지, 공명, 리토스, 착지, 테이블, 민첩, 허약, 재생, 기절, 표적, 글리치, 혼미, 틸트, 냉정, 과열`. 적용 범위: 생성 면 텍스트(즉시), 유물·소모품·종족 문구·키워드 설명(3단계 데이터 이전 후). **이름(`name`)·`flavor`·이벤트 서사·적 대사는 제외**(P5: 이름 보존 — 예 `행운 페니`, `콜 카드`).

---

## 17. 테스트 헬퍼(`test/helpers/v2.js`) — src 를 정적 import 하지 않는다
| export | 설명 |
|---|---|
| `loadV2() → Promise<module>` / `loadRules() → Promise<module>` | `src/shared/v2/index.js` / `src/shared/rules.js` 동적 import(없으면 원래 `ERR_MODULE_NOT_FOUND` 그대로 던진다 = "모듈 없음") |
| `v2Raw(edit?) → RawContentV2` | 손으로 쓴 최소 v2 콘텐츠(매 호출 새 복사본, `edit(raw)` 로 수정). 적 HP 배율 100(격리) |
| `V2_IDS` | 픽스처 ID 목록 |
| `coin(id, H, T, extra)`, `face(heat, {instant, payout})`, `dmg, blk, heal, heatOp, cool, draw, flipOp, cloneOp, applyOp` | 빌더 |
| `makeV2Setup(overrides)` | 기본 setup(seed 12345, 종족 없음, 70/70, 적 `EN_dummy`(HP 300, 공격 1)) |
| `startV2(V, C, setup?, patch?)` | createBattle → structuredClone → `patch(s)` → s |
| `FACE_R` / `forceFace(s, face)` / `forceBust(s, bust)` | 다음 토스 면(H: r1 99 r2 0, T: 99 99, J: r1 0) / 판정 결과(터짐 r 0, 안전 r 99)를 실제 mulberry32 상태로 고정 |
| `tossAs(V, C, s, inst, face, { bust = false, target })` | 위 둘을 적용하고 `dispatch(toss)` |
| `checkV2Invariants(state, opts)` | §11 1~6 검사 메시지 배열 |
| `checkEventOrder(action, events)` | §8.2 묶음 순서 검사 메시지 배열 |
| `seededPicker(seed)` / `fuzzBattle(V, C, setup, seed, {maxActions, onStep})` / `replay(V, C, state, actions)` | 퍼저용 결정론 선택기 / 무작위 합법 행동 전투(합법 행동이 거부되면 throw) / 행동열 재생 |
| `makePouchV2`, `arrangeHand(s, ids)`, `advanceState(state, n)`, `mulberryRng(state)`, `stateFor(percents)`, `walkEffects` | 주머니 / 손 재배치(셔플 비의존) / mulberry32 n 스텝 / 실제 Rng / `rngStateFor` 캐시 / 효과 트리 순회 |

---

## 18. 부록 B 경계 사례 → 테스트 위치
| 사례 | 파일 |
|---|---|
| V1, V2, V3, V15 | heat.test.js · odds.test.js |
| V4, V5 | odds.test.js · dsl.test.js |
| V6 | toss.test.js · odds.test.js |
| V7, V8, V9, V20 | bust.test.js · odds.test.js |
| V10 | heat.test.js · odds.test.js |
| V11, V12, V13, V21 | cashout.test.js · odds.test.js |
| V14 | heat.test.js · status.test.js · odds.test.js |
| V16 | toss.test.js · odds.test.js |
| V17, V18 | dsl.test.js · odds.test.js |
| V19 | heat.test.js · odds.test.js |
| V22 | flow.test.js · odds.test.js |
| V23 | flow.test.js · odds.test.js |
| V24 | run_dispatch.test.js |
`odds.test.js` 의 「부록 B」 describe 에 V1~V23 이 **하나씩 전부** 있다(V24 는 run_dispatch).

---

## 19. 결정 표

| # | 주제 | REDESIGN | 결정 |
|---|---|---|---|
| D1 | 미리보기 시그니처 | 브리프 `tossOdds(state,{inst})`, `cashoutPreview(state)` | v1 계약 문법(content 첫 인자)을 따라 `tossOdds(content, state, {inst, target?})`, `cashoutPreview(content, state)` |
| D2 | 브리프의 `discard`·`conjure` op | §4.6 `discard` 삭제(사용처 0), `conjure` 없음 | REDESIGN 정본 따름: `discard` 는 `REMOVED_OPS`, `conjure` 는 기존 `addCoin` 이 담당(새 op 없음). §6.4 의 `turnMod` 도 만들지 않는다(`ITM_oracle_lens` 는 수동, 자동 대체 `draw 1`) |
| D3 | 비전 코인 수 | §6.2 "비전 6장(강화면 포함)", 수동 11, 합계 33 | 실제 데이터에 비전 op 가 있는 코인은 5장(강화면 포함 전수 조사). **코인 수동 10, 합계 32**. `MANUAL_EXPECTED` 가 정본 |
| D4 | 음수 `safeHeat`(모조 단지 `tripSafe −1` → `safeHeat −1`) | 침묵 | `BUST_PCT[clamp(heat − safeHeat, 0, 10)]`. 판정 조건은 여전히 `heat > 0` |
| D5 | 자해 최소값 | v1 은 `max(1, …)` | v2 는 `floor(min(lost,10) × pct/100)`, 최소 1 없음(무그 0, `bustDamagePct 50`·1장 → 0) |
| D6 | 합계 터질 확률 | §4.5 예시 27%(잭팟 무시 근사) | `bustTotal = round(Σ odds × pBust / 10000)` — 잭팟 2% 를 포함하면 같은 예가 26% |
| D7 | 합성 보정 | §4.4 pJ +3, pH +5 | 상수 `MERGED_JACKPOT 3`, `MERGED_HEADS 5`. 유물 `mergedEdgeBonus` 는 `jackpotBonus` 로(모든 코인 적용 — 의미 변화, migrate 가 그대로 변환) |
| D8 | `stats.maxHeat` | §4.4 정산-2 에서 갱신, §4.11 점수 `maxHeat×10` | **정산 시점 열기의 최댓값**(터지기 직전 열기는 세지 않는다). 빈 판 정산은 갱신 없음 |
| D9 | 판 코인 `streakAt` | §4.2 "삭제(계산 시점에 산출)" | 상태에 저장하지 않는다. 뒤집기 후 뒤쪽 코인도 현재 판으로 다시 계산(v1 E71 규칙 폐기) |
| D10 | 태그 정리 후 0개 | 침묵 | `["trick"]`(v2 `BAD_TAG` 방지) |
| D11 | 강화면이 유형을 바꾸는가 | 침묵 | 아니다 — `type` 은 기본 면 기준 코인 속성 |
| D12 | 트리거 깊이 계산 | v1 "MAX_TRIGGER_DEPTH 초과" | 행동이 직접 일으킨 트리거 깊이 1부터, `> 16` 이면 무시 + `triggerDepth`(체인 복제 16회 후 정지) |
| D13 | `settings.rulesVersion` | §9.2 "설정으로 찍는다" | v1 `save.js` 동결 때문에 지금은 추가하지 않음. 단계 2 완료 시 선택 키로 추가. 그 전엔 `DEFAULT_RULES_VERSION` + 디버그 플래그 |
| D14 | 키워드 36 의 `방어` 중복 | §5.2 핵심·의도 둘 다 | 항목 36개(id 다름), 고유 용어 35개 |
| D15 | 거부 사유 이름 | v1 `battleOver`, `notInHand` | 브리프 이름 채택: `wrongPhase`, `noCoin`. v1 `noPush/notPush/noCalls/badCall` 삭제, `toss.call` 은 `badArg` |
| D16 | 정산 후 열기 | §4.4 턴 종료 "열기는 유지" | 정산이 열기를 내리지 않는다. 다음 턴 시작에 잔열(`carryHeat`) |
| D17(BUST1 로 폐지) | keepTable 배수 | "현행대로 절반 지급" | 기본 수치(`n + bonus`)를 절반(floor)한 뒤 그 시점 열기 배수를 피해에 적용 |
| D18 | `noHeat` 범위 | §4.4-3 "면 가산 0" | 면 가산·`heat` op·잔열 불씨 모두 0 → 열기가 항상 0, 판정 없음(V19) |
| D19 | 불씨 감소와 V14 | 턴 종료 −1 / V14 "불씨 2 면 5" | 순서 그대로(턴 종료에 −1). V14 의 불씨 2 는 **다음 턴 시작 시점의 겹 수**(예: 적 턴에 걸린 불씨 2) |
| D20 | 빈 판 정산 | V21 "정산 없음, 턴 종료" | `cashoutStart`·`beforeCashout`·통계 없음, 곧바로 턴 종료 묶음 |
| D21 | `apply hype` 의 payout 위치 | §6.1 `heat n` | `heat` op 는 P 단계가 아니므로 같은 면 `instant` 끝으로 옮긴다(트리거 안이면 그대로 — T 허용) |
| D22 | 적 HP 전역 배율 | §6.5 "acts.json enemyHpPct 류" | 상수 `ENEMY_HP_PCT 80`·`BOSS_HP_PCT 85`(콘텐츠 constants 로 덮을 수 있음), 도즈 배율보다 먼저 floor |
| D23 | 코인 즉시 `trip +n` 의 이중 계산 | §6.1 "`trip +n` → `heat n`" + §6.2-2 "즉시 trip +n 은 면 열기에 더한다" | 코인 면에서는 **면 열기 합산만** 하고 op 는 지운다(두 번 오르지 않게). 상한 3 을 넘는 몫은 버린다. 유물·소모품·적·이벤트 문맥은 `heat{n}` op |
| D24 | 적·보스 수 | §2·§6.5 "적 42·보스 7" | 실제 `enemies.json` 43, `bosses.json` 12(보스 7 + 부위·분신 개체). 이전은 입력 수를 그대로 보존(테스트는 입력 수 = 출력 수) |
| D25 | 업적 | §9.2 "jackpots 와 edges 를 같은 업적에 매핑" | 업적 데이터는 그대로 두고 v2 요약 통계에 v1 별칭(`edges = jackpots` 등)을 넣는다(§12.3). 도달 불가 5개는 경고 |
| D26 | `migrateContentV2` 반환 모양 | 침묵(브리프 Q10 "manual[]·warnings[]", 브리프 D1 `{content, manual:[{kind,id,reason}], warnings}`) | D1 브리프 모양 채택 + `counts`. 경고도 `kind` 키 |
| D27 | v2 `createContent` 옵션 | §9.2 "`createContent(raw, { rules: 2 })`" | v2 네임스페이스의 `createContent(rawV2, { validate, rules })` — `rules` 는 있으면 2 여야 하고(아니면 `BAD_ARG`) 없어도 된다(이미 v2 모듈이므로) |
| D28 | `index.js` 와 `migrate.js`(E1·D1 병렬) | — | `index.js` 는 `./migrate.js` 의 `migrateContentV2`·`MANUAL_EXPECTED` 를 **정적 재수출**한다. 테스트는 index 하나만 import 하므로 migrate.js 가 없으면 v2 테스트 전부가 로드 실패한다 → D1 이 `migrate.js` 를 먼저(부분 구현이라도 export 두 개를 갖춰) 둔다 |

> [메모 Q10] REDESIGN §6.2 표의 "비전 코인 6"·§6.8 "코인 수동 11 / 합계 33" 은 실제 `data/coins.json` 과 1 차이(D3). REDESIGN 개정 시 반영 바람.

## 변경 이력
- 2026-12-28 sonnet(RULE1): **턴 사이 열기 유지 = 3 감소**(v8 이후 변경). `carryHeat` = `clamp(max(0, heat − HEAT_DECAY_FLAT) + ember, 0, HEAT_MAX)`, 상수 `HEAT_CARRY_MODE`('flat' 기본 | 'pct' = v8 절반)·`HEAT_DECAY_FLAT`(3) 추가, `HEAT_CARRY_PCT` 는 'pct' 전용으로 유지. 규칙은 턴 시작에 적용돼 세이브 필드 불변. `heatView.carryNext` 값만 새 공식(필드 불변).
- 2026-12-28 sonnet(D3·엔진): **CURSE_V2 전투 엔진(기존 필드·이벤트 불변, 추가만)**. ① 코인 필드 `curse {timing: firstToss|cashoutEnd|onBust|endTurnHeld, mode: toss|fixed, effects?, heldText?}`(저주 필수·비저주 금지, 고정형은 면 효과 비움, 저주의 효과에 `choose` 금지 — 로더 `CURSE_FIELD`·`CURSE_TAG`·`CURSE_FIXED_FACE`·`CURSE_CHOOSE`), 태그 `curse`(저주 필수), `coinView().curse`. ② 이벤트 `curseFired{inst,id,timing,mode,face?,auto}`·`curseCapped{turn,remaining}`, `toss{auto:true,timing}`, `coinMoved reason curseFixed|curseEnd`, `rejected reason curseAuto`(옛 `curseCoin` 대체; `canToss`·`legalActions` 는 `endTurnHeld` 저주만 직접 던지기 허용). ③ 트리거 `curseFired`(소유 `rs`, `filter.timing`), 스케일 `cursesOnTable`·`curses`, 조건 변수 `cursesInHand`·`cursesOnTable`·`curses`(전투)·`curseRelics`(런), 수정자 `curseHeat`(sum)·`curseShopSlot`·`curseRewardOffer`·`curseEvents`·`curseRelicOffer`(or), op 필드 `vanishCoin.tag`·`removeCoin.tag`·`transformCoin.tag`·`relic.rarity`·`loseRelic.rarity`, `addCoin` 의 적 행동(B) 허용 + `coin:'randomCurse'`, 적 의도 `addCoin CUR_*`/`randomCurse` = `hinder`·라벨 "저주 n". ④ 상수 `CURSE_AUTO_CAP 3`·`CURSE_REMOVE_PRICE 35`·`CURSE_RELIC_REMOVE_PRICE 90`·`CURSE_POUCH_SOFTCAP 8`·`CURSE_DEALER_GOLD 45`·`CURSE_REWARD_UPGRADES 1`, `CURSE_CHIPS`·`CURSE_TIMINGS`·`CURSE_MODES`·`RELIC_RARITIES` 열거. ⑤ 상태 `turnStats.curseAuto`·`turnStats.curseCapped`, `stats.cursesFired`·`stats.cursesHeld`(구세이브는 `?? 0`). ⑥ `battleVar(state, ctx, name, content?)` — 네 번째 인자가 있어야 저주 수 변수가 계산된다(없으면 0). ⑦ `faceText(face, {names, curse})` — 고정형 저주면 "<칩>: 효과", 새 문구(칩 ±n·적 회복·저주 소멸·손 코인 n장 소멸·모든 적 힘 +n·저주 수 스케일·`저주 소멸: A / B`), `curseLine(def)`. 규칙 본문은 `docs/RULES_V2.md` 저주 절.
- 2026-12-28 sonnet(D3·런/데이터): **CURSE_V2 런 쪽 추가(기존 필드·이벤트 불변, 추가만)**. ① 유물 `rarity`(`common|uncommon|rare|curse`) 전수·`content.relicRarity(id)`·`listRelics({kind, rarity})`; 상수 `RELIC_RARITY_WEIGHTS`(common 58/32/10, boss 30/70·희귀≥1)·`SHOP.relicPriceByRarity`(120/160/220, 상점 유물 가격은 등급 기준). ② 런 행동 `takeDealer`(shop; 상점 `shop.dealer {id, bonusGold, taken}` 이 있을 때 — 수정자 `curseShopSlot`·주머니 저주 < 8, 일반 코인 진열 1칸 감소; 이벤트 `purchased{kind:'dealer', price:0, bonusGold}`)·`releaseRelic {relicId}`(reward; `reward.release[]` = 보유 저주 유물, 받지 않는 대신 1개 해제 → `relicLost`). ③ `reward.coins[i]` 가 객체 `{curse, upgrades}`(검은 봉투)일 수 있다 — `takeCoin` 이 저주를 주머니에 넣고 `upgradeFace` pending 을 연다; `reward.relics[i]` 가 객체 `{relic, coinChoice:'rare'}`(전당표, 정예·보스)일 수 있다 — `takeRelic` 이 저주 유물을 주고 `coinChoice` pending(3택). 정예에 묶음이 붙으면 `relicAuto:false` 이고 자동 유물은 `relics[0]`. ④ `buyRemove` 가 저주 코인(35 고정, `removals`·일반 제거 가격 불변)·저주 유물(`{relicId}`, 90 고정)도 받는다(한 상점 1회 공유); 상점 필드 `removeCurseCost`·`removeCurseRelicCost`. ⑤ 이벤트: `addCoin coin:'randomCurse'`(18종 시점→종 균등, `rng.events`), `removeCoin/transformCoin tag:'curse'`, `relic rarity`, `loseRelic rarity:'curse'`, 런 변수 `curseRelics`(`runVar(run, name, content)` 3번째 인자); 노드 진입 시 `resolveEventNode`(저주 이벤트 등장 조건·가중, 조건 불충족이면 같은 막의 다른 이벤트로 교체 → `run.event.id` 가 맵의 `node.event` 와 달라질 수 있음). ⑥ 테스트·도구용 `debugReward(content, run, kind)`·`resolveEventNode`(index.js 재수출). 데이터: `tools/d3_apply_coins.mjs`·`tools/d3_apply_relics_events.mjs`(멱등). 공유 `src/shared/events.js`·`pouch.js` 는 v1 동작을 바꾸지 않는 선택 인자(`content` 3번째 인자·`rarity`·`tag`)만 추가.
- 2026-12-28 sonnet(FX22): **저주 자동 토스 시점 변경**. `flushCurses` 는 판(`table`)이 비어 있으면 저주를 던지지 않는다(턴 시작엔 손에 남고, 그 턴 첫 수동 토스의 `conclude` 에서 이어 던진다). 예외: 손에 저주뿐이면 빈 판에서도 던진다. 판이 빈 채 `cashout` 하면 손의 저주는 던져지지 않고 정상 규칙으로 버려진다. 저주 코인을 직접 `toss` 하면 `rejected: curseCoin`(`canToss`·`legalActions`·`tossOdds` 도 같은 기준). `toss` 이벤트 형태(`auto:true`)·열기·터짐 판정은 불변.
- 2026-12-28 sonnet(FX18): `cashoutPreview.coins[i]` 에 필드 **추가만**(`calc`·`over`·`wouldDamage`, §9.2) — 기존 필드·값 불변. 엔진 내부에 드라이런 전용 `env.trace`(payout 피해의 산식 재료 기록; 실제 정산에서는 꺼져 있다).
- 2026-12-27 opus(Q10): v2.0 최초 작성(REDESIGN_V2 추천안 B, 테스트 `test/shared/v2/*` 와 동시 작성).
- 2026-12-27 sonnet(E1): 구현 확정에 따른 차이(구현이 아니라 문서에 기록).
  - `cashoutPreview`: 판이 비어도 `heat`/`mult` 는 현재 값(0 이 아님)을 낸다. HUD 가 열기·배수 표시에 그대로 쓰기 위해서이며 `coins:[]`·`total` 0·`lethal:false` 는 계약대로.
  - `tossOdds(content, state, { inst, target?, skipCashout? })` — 내부용 옵션 `skipCashout`(bustOutlook 이 사용) 추가. 면별 `faces[f]` 에 `odds` 필드도 담는다(§9.1 예시와 같음).
  - `bustOutlook` = `{ min, max, n }`: 손 코인별 `tossOdds.bustMax` 의 최솟값/최댓값.
  - `heatView` 는 `safeHeat` 필드를 추가로 낸다. `intentView` 는 `vibe` 필드를 내지 않는다(`label` 사용).
  - 트리거 깊이(D12): `fire` 시점의 깊이 +1 이 16 을 넘으면 `triggerDepth`. 체인 복제는 정확히 16 회.
  - `jinxShield` 는 부여 출처(적·코인·유물)와 무관하게 첫 징크스를 막는다(v1 `vibeShield` 는 적 출처만).
  - 뒤집기·복제로 연속 ≥ 2 가 되면 `streak` 이벤트와 `streak` 트리거가 나간다(뒤집기 포함).
  - `src/shared/v2/index.js` 는 `migrate.js` 를 최상위 `await import` 로 읽는다(병렬 개발 중 파일 부재만 허용). 3단계에서 정적 재수출로 되돌려도 된다.
  - 테스트 수정 1건: `dsl.test.js` "flip choose → pending" 은 시드 셔플 결과(손 순서)에 기대고 있어 `arrangeHand` 로 손을 고정(`// E1-NOTE`).
- 2026-12-28 sonnet(SW1): **기본 규칙 v2 전환**(사용자 결정). `DEFAULT_RULES_VERSION` 1→2, `DAILY_V2_FROM` null→`'2026-12-28'`(12-27 까지 v1·같은 날 모두 같은 규칙), URL `?rules=1`(예전 규칙)·`?rules=2`, 설정 「새 규칙」(기본 켜짐). 구세이브·진행 중 v1 런은 v1 유지(허브에 「예전 규칙으로 진행 중인 런이에요」 표시). `settings.tutorialV2Seen` 선택 키 추가(save.js). 클라이언트: 도감·결과 카드는 `ctx.viewContent`(런이 없으면 새 런이 따를 규칙의 콘텐츠), 통계·결과 화면 용어를 v2(잭팟·터짐·열기)로, v2 결과 점수 분해(`scoreRows` 의 `jackpots`·`heat` 행). v1 회귀 스모크·감사는 모두 `&rules=1` 로 고정.
- 2026-12-28 sonnet(FX17): **엔진 후속 2건**. ① 턴 시작 손 보충 뒤 손에 공격 코인이 0장이면 뽑을 더미의 첫 공격 코인과 마지막 보충 코인을 맞바꾼다(`ensureAttackInHand`, rng 소비 없음, 상수 `ATTACK_HAND_GUARANTEE` 기본 true, `draw` 이벤트 inst/id 치환) — §7.5 6. ② 소프트락 수정: `UNC_blink` 처럼 flip 선택이 flip 선택을 낳는 연쇄는 `choose` 마다 `coinDepth` 가 초기화돼 끝나지 않았다(2장 이상이면 서로를 무한히 뒤집음). `pending.chain`(flip 연쇄 횟수, 0 이면 키 없음)을 이어 세어 `MAX_TRIGGER_DEPTH`(16) 에 닿으면 `fizzle{op:flip, reason:chainDepth}` 로 끊는다. 테스트 `test/shared/v2/fx17.test.js`.
- 2026-12-28 sonnet(D4): **직업 코인·전략 태그·등장 보정**(F6 `docs/JOB_COINS_V2.md`, 명세 `data/v2/job_spec.json`). 모두 additive.
  - 데이터: 코인 `strat: [주, 보조?]`(`STRAT_TAGS` 9 = `heat streak jackpot clone block status draw tails curse`, 전 코인 필수) · `job?: true` · `jobClass?: "<종족>:<주 태그>"`(`job:true` 일 때 필수, 그 종족 `jobClasses[].tag` 안). 종족 `jobClasses: [{tag, name, line, feel}]` 정확히 2개(태그 서로 다름). 오류 코드 `STRAT_MISSING`·`STRAT_ENUM`·`JOB_CLASS_MISMATCH`·`JOB_CLASSES`. 코인 중 하나라도 `strat` 가 있으면 전부 있어야 한다(없으면 구 데이터 — 마이그레이션 결과·고정 데이터 테스트 — 로 보고 검사·보정을 끈다). 효과 분류 `tags`(trick/strike/guard/combo/curse)는 불변.
  - 코인 186(신규 직업 코인 9: 곁눈질·별 꿰기·운세 팽이·숯 장갑·독 묻은 집게·가시 뿌리기·전기 손·그림자 흥정·젤리 지붕). 시작 주머니 교체 3건(글림 소원 종→곁눈질, 무그 갓 방패→숯 장갑, 눌 그림자 거울→그림자 흥정).
  - `content.jobBias`: 보정 상수(기본 `constants.js` `JOB_BIAS`, `data/v2/tuning.json` 의 `jobBias` 가 덮어씀). `coinView` 가 `strat`·`job`·`jobClass`·`jobInfo{species,speciesName,name,tag}` 를 낸다.
  - 새 모듈 `src/shared/v2/jobbias.js`(순수·결정론): `tagShare(content, cards)` · `coinBias(content, run)`(`rulesVersion≠2`·`enabled:false` 면 `null`) → `{share, dominant, under, k, S(id), mult(id), weight(id), mark(id), prim(id)}` · `pickBiased(g, cands, bias, {free, prev})`(난수 1개, `bias` null 이면 `g.pick`) · `marksOf`.
  - `events.js rollCoinChoices(content, run, g, count, weights, bias = null)`(마지막 슬롯이 자유 슬롯), 이벤트 `coinChoice`(등급 지정형 포함)도 같은 보정. `addCoin randomPool`·저주 딜러·검은 봉투·`transformCoin`·`reforge` 는 제외.
  - `run.reward.coinMarks: boolean[]`(coins 와 같은 길이) · `run.shop.coins[i].mark: boolean` · `pending(coinChoice).coinMarks`(보정이 켜졌을 때) — 굴릴 때 저장해 세이브 복원 뒤에도 같다. v1 런·보정 끔은 필드 없음/false.
  - 난수: 슬롯당 2개(희귀도 `g.weighted` 1 + 코인 1) — 보정 ON/OFF 가 같아 뒤따르는 소모품·유물 굴림이 변하지 않는다. 테스트 `test/shared/v2/job_weights.test.js`(E1~E5·불변식 ①~⑪·퍼저), `test/client/strat.test.js`.
- 2026-12-28 sonnet(FX28): **예고=실제 · 단계 전환 스킵 · 소환 보스 본체 처치**(상세 `docs/RULES_V2.md` FX28). additive.
  - `intentView(content, state, instId)` 가 투영 산식(정산 때 취약·약화 −1, 앞선 적의 취약·힘, 같은 행동 안 앞 효과, 적 약화 방어)을 쓴다. 뷰에 `phaseSkip?: true`. 내부 `intentViewOf(…, opts)` 의 `decay:false` 는 정산 뒤(반응형·`settle`) 재계산용.
  - 이벤트: `phaseSkip { instId, move }`(전환 턴 행동 건너뜀) · `intent.reason` 에 `phaseDone`·`settle` · `death.reason: 'bodyDown'`(본체 처치로 사라진 부하). `phase` 전환은 턴당 적 하나에 한 단계.
  - 상태: `enemy.phaseSkip?: true` · `enemy.summoner?: instId`. `advancePhase(ai, aiState, predicate, maxSteps = Infinity)`.
  - `cashoutPreview` 반환에 `phaseShift: instId[]`, `total` 은 코인 밖 트리거 피해·방어·회복 포함(실제 정산과 항상 일치).
  - 런 통계 `stats.bossBodyKills`(없으면 0) — `RUN_STATS`(v2) 에 추가.
