# API 계약서 (API_CONTRACT) — TRIPFLIP

- 버전: 1.0 / 작성자: opus(O0, 수석 테스트 설계자) / 날짜: 2026-12-26
- 근거: `briefs/CONTEXT.md`, `docs/GDD.md`(콘텐츠 정본), `docs/RULES.md`(전투 규칙 정본), `docs/DATA_SCHEMA.md`(JSON 문법 정본), `docs/ART_BIBLE.md`(§5.3·§6.4·§10·§12).
- 이 문서는 **테스트 작성자(opus)와 구현자(sonnet) 사이의 유일한 인터페이스 합의**다. 여기 적힌 시그니처·반환 모양·오류 코드·불변 조건·난수 소비 순서는 테스트가 단언할 수 있다. 여기 없는 것(내부 헬퍼, `state.x` 아래)은 구현 자유이며 테스트가 의존하면 안 된다.
- 규칙 수치·순서는 RULES 를 다시 쓰지 않고 `RULES §n` 으로 참조한다. 계약과 RULES 가 충돌하면 RULES 가 이긴다. 단 **§20 결정 표**에 적힌 항목(문서가 침묵하거나 서로 모순인 곳)은 이 문서가 이긴다.

## 목차
0. 전역 규칙(디렉터리·모듈 형식·금지 API·오류·결정론·불변성·이름)
1. 파일 소유권 표
2. `constants.js` — 상수·열거형(O0 작성 완료)
3. `rng.js` — 시드 PRNG·스트림 7개
4. `content.js` — 콘텐츠 로드·검증·조회·수정자 합산·보상 풀
5. `dsl.js` — 효과 DSL(조건·스케일·피해식·검증·전투 해석)
6. `toss.js` — 확률·면 결정·버스트·콜·스트릭·패턴 순수 함수
7. `enemyai.js` — 적 의도·패턴·단계 전환
8. `battle.js` — 전투 엔진 + **이벤트 로그 전체 표**
9. `pouch.js` — 코인 주머니
10. `runmap.js` — 막 노드 맵 생성
11. `run.js` — 런 상태 머신·보상·상점·휴식·도즈·스냅샷
12. `events.js` — 이벤트 선택지·런 문맥 DSL
13. `achievements.js` · `unlocks.js` — 업적·해금
14. `daily.js` — 일일 시드 도전
15. `score.js` — 점수
16. `save.js` — 세이브 블롭
17. 서버(`src/server/`) — 엔드포인트 표
18. 클라이언트(`src/client/`) — 씬 인터페이스·순수 함수(던지기 연출 타임라인·팔레트 사이클·코인 합성·레이아웃)
19. 테스트 헬퍼·픽스처·작성 지침·경계 사례 매핑(E1~E74)
20. 문서 불일치 / 결정 사항 표

---

## 0. 전역 규칙

### 0.1 디렉터리
```
package.json            "type":"module", 의존성 0, scripts.test = "node --test test/"
src/shared/*.js         브라우저·Node 공용 순수 ES 모듈
src/server/*.js         Node 22 ESM 서버(의존성 0, rlyeh 셸 재사용)
src/client/*.js         브라우저 ES 모듈(Canvas 2D 640×360), src/client/scenes/*.js
src/client/index.html, style.css
data/*.json             콘텐츠(DATA_SCHEMA §1)
assets/**, palette/*    이미지·팔레트
test/index.js           (O0) `node --test test/` 진입점 — test/**/*.test.js 를 경로 정렬 순으로 import
test/helpers/*.js       (O0) 공용 헬퍼(테스트 파일 아님)
test/fixtures/*.json    (O0) 정본 벡터(rng_vectors.json, shuffle_12345.json)
test/shared/<m>.test.js, test/server/*.test.js, test/client/*.test.js, test/data/*.test.js
tools/smoke.py          Playwright 스모크(렌더·씬 검증)
```
- Node 22 의 `node --test test/` 는 `test/` 를 모듈 경로(`test/index.js`)로 해석한다. 그래서 `test/index.js` 가 `**/*.test.js` 를 한 프로세스에서 import 한다. 파일별 격리 실행은 `npm run test:iso`. **테스트 파일 이름은 반드시 `*.test.js`**, 헬퍼는 그 외 이름.
- 테스트 파일은 import 시점에 부작용(서버 기동·파일 쓰기)을 일으키지 않는다. 서버는 `before()` 안에서 띄운다.
- 아직 구현되지 않은 모듈을 import 하는 테스트는 실패해도 된다(TDD). 단 **헬퍼 모듈은 src 를 정적 import 하지 않는다**(동적 import 만) — 그래야 다른 모듈 테스트가 영향을 받지 않는다.

### 0.2 모듈 형식과 금지 API
- ESM 이름 export 만(기본 export 금지). 상대 경로 + 확장자(`./rng.js`).
- `src/shared/**`: `window`, `document`, DOM, `fs`, `process`, `Buffer`, `Date.now`, `new Date()`(인자 없는), `Math.random`, `crypto.*`, `performance.now` **금지**. 시간은 인자(`now`, `ms`)로, 난수는 rng 상태로 주입. `TextEncoder`·`structuredClone`·`JSON`·`Math.floor` 등은 허용. 날짜 문자열 계산은 `new Date(ms)`(인자 있음)만 허용(daily.js).
- `src/client/**`: 모듈 **최상위**에서 DOM/`window` 접근 금지(함수 안에서만). 순수 함수 모듈(`viewport, layout, tosscinema, palettecycle, coinrender, api, savesync, assets` 의 순수부)은 Node 테스트가 import 한다.
- 부동소수: 확률 비교는 `floor(r×100)`(정수) 와 정수 퍼센트(RULES §6.4). 배수는 정수 분수. 게임 상태의 모든 수치는 정수.

### 0.3 오류 규칙(공통)
| 상황 | 처리 |
|---|---|
| **프로그래머 오류**(필수 인자 누락, 알 수 없는 ID, 잘못된 타입·버전) | `throw` — `Error` 에 문자열 `code`. 테스트는 `assert.throws(fn, { code })` 로만 단언(메시지 금지). |
| **게임 규칙상 불가한 입력**(모조 부족·테이블 가득·지금 못 하는 행동) | throw 하지 않음. **입력과 같은 참조**의 상태 + `events:[{t:'rejected', action, code:'BAD_ACTION', reason}]`. RULES §15 의 "거부(BAD_ACTION)" 가 이것이다. |
| **외부 데이터 검증**(콘텐츠 JSON·세이브·런 스냅샷) | `validateX(...) → { ok, errors[] }` 는 절대 throw 하지 않음. `createX/restoreX` 는 실패 시 throw(`INVALID_CONTENT`·`BAD_STATE` 등, `err.errors` 에 목록). |
공통 throw 코드: `BAD_ARG`(인자 형식), `UNKNOWN_ID`(콘텐츠에 없는 ID), `BAD_STATE`(상태가 계약 모양이 아님/버전 불일치), `NOT_IMPLEMENTED` 금지(구현은 전부 채운다). 모듈별 코드는 각 절.

### 0.4 결정론
- 같은 콘텐츠 + 같은 rng 상태 + 같은 입력 순서 → **깊은 비교로 같은 상태와 같은 이벤트 배열**(배열 순서까지).
- 난수는 RULES §6.5 의 스트림만: `map, combat, toss, bust, rewards, shop, events`(게임 상태) + `cosmetic`(클라이언트 연출 전용, 저장·상태 영향 금지).
- **난수 소비 횟수와 순서도 계약**이다(각 절에 명시). `floor(next()×100)` 비교는 소비 1회.
- UI·연출·미리보기(`foresight` 미리보기, 의도 예측, 테이블 "지금 정산하면" 수치)는 난수를 소비하지 않는다.

### 0.5 불변성(하나로 확정)
- **상태를 받는 모든 공개 함수는 입력을 변경하지 않고 새 상태를 반환한다**(`dispatch(content, state, action) → { state, events }`). 구현은 진입 시 `structuredClone` 후 draft 를 고쳐도 된다.
- 예외: 이름이 `…Mut` 으로 끝나는 함수(§5.5 원시 연산 — battle/run 내부 조립용, 문서에 명시된 것만).
- 모든 상태(전투·런·세이브·맵·주머니)는 **JSON 직렬화 가능**: `JSON.parse(JSON.stringify(s))` 가 `s` 와 깊은 비교로 같다(함수·Map·Set·`undefined` 값·NaN·Infinity 금지). 선택 필드는 "없으면 키 자체가 없다"가 아니라 **계약 예시에 있는 키는 항상 존재**(값 `null`/`0`/`[]`).
- 콘텐츠 객체(`Content`)는 상태에 넣지 않는다. 상태에는 ID 만, 함수는 `content` 를 **첫 인자**로 받는다.
- 거부된 행동은 `res.state === state`(같은 참조).

### 0.6 이름 규칙
- 코인 인스턴스: 런 주머니 `"k1"`, `"k2"` …(런 내 유일, `pouch.nextInst` 카운터). 전투 중 생성(temp: addCoin·clone) `"t1"`, `"t2"` …(전투별 카운터 `counters.temp`).
- 전투 개체: 플레이어 `"player"`, 적 `"e0"`, `"e1"` …(생성 순 증가, 재사용 없음. 소환도 이어서 번호).
- 맵 노드 `"r{row}c{col}"`, 보스 `"boss"`. 날짜 키 `YYYY-MM-DD`(UTC).
- 에셋 ID 는 콘텐츠의 `art`/`sprite`/`portrait` 필드가 정본. 규칙형 파생은 §18.5 `assetIdFor`.

---

## 1. 파일 소유권 표

| 모듈 | 테스트 파일(opus) | 구현 파일(sonnet) | 의존(import) |
|---|---|---|---|
| 상수 | (content 테스트가 간접) | `src/shared/constants.js` (**O0 작성 완료**) | — |
| rng | `test/shared/rng.test.js` | `src/shared/rng.js`(기존 파일 확장) | — |
| content | `test/shared/content.test.js`, `test/data/real_content.test.js` | `src/shared/content.js` | constants, dsl(`validateEffect`,`validateCond`,`validateTrigger`) |
| dsl | `test/shared/dsl.test.js` | `src/shared/dsl.js` | constants, toss, enemyai |
| toss | `test/shared/toss.test.js` | `src/shared/toss.js` | constants |
| enemyai | `test/shared/enemyai.test.js` | `src/shared/enemyai.js` | constants |
| battle | `test/shared/battle.test.js`, `test/shared/battle_edge.test.js`(RULES §15), `test/shared/battle_events.test.js`(이벤트 로그) | `src/shared/battle.js` | constants, rng, toss, dsl, enemyai |
| pouch | `test/shared/pouch.test.js` | `src/shared/pouch.js` | constants |
| runmap | `test/shared/runmap.test.js` | `src/shared/runmap.js` | constants, rng |
| run | `test/shared/run.test.js`, `test/shared/run_snapshot.test.js` | `src/shared/run.js` | constants, rng, battle, pouch, runmap, events, score |
| events | `test/shared/events.test.js` | `src/shared/events.js` | constants, rng, dsl, pouch |
| achievements | `test/shared/achievements.test.js` | `src/shared/achievements.js` | constants |
| unlocks | `test/shared/unlocks.test.js` | `src/shared/unlocks.js` | constants, achievements, daily, save |
| daily | `test/shared/daily.test.js` | `src/shared/daily.js` | rng |
| score | `test/shared/score.test.js` | `src/shared/score.js` | constants |
| save | `test/shared/save.test.js` | `src/shared/save.js`(**rlyeh 판 전면 교체**) | constants |
| server store/auth/limits | `test/server/{store,auth,limits}.test.js` | `src/server/{store,auth,limits}.js`(재사용, 이름만 변경) | node:* |
| server HTTP | `test/server/server.test.js` | `src/server/server.js` | store, auth, limits, `../shared/save.js` |
| client viewport | `test/client/viewport.test.js` | `src/client/viewport.js`(재사용) | — |
| client layout | `test/client/layout.test.js` | `src/client/layout.js`(**교체**) | constants |
| client tosscinema | `test/client/tosscinema.test.js` | `src/client/tosscinema.js`(신규) | constants |
| client palettecycle | `test/client/palettecycle.test.js` | `src/client/palettecycle.js`(신규) | constants |
| client coinrender | `test/client/coinrender.test.js` | `src/client/coinrender.js`(신규) | constants |
| client api / savesync / assets(순수부) | `test/client/{api,savesync,assets}.test.js` | `src/client/{api,savesync,assets}.js`(재사용·키 이름 변경) | `../shared/save.js`, `../shared/rng.js` |
| client 씬·렌더·오디오·입력 | Playwright `tools/smoke.py` | `src/client/{main,renderer,audio,input,scenemanager}.js`, `scenes/*.js` | 위 전부 |
| 헬퍼·픽스처·진입점 | `test/fixtures_selftest.test.js`(O0) | `test/index.js`, `test/helpers/*`, `test/fixtures/*`, `package.json` (**O0**) | — |

- 테스트 작성자는 자기 테스트 파일만 만든다. 픽스처가 부족하면 **테스트 파일 안에서** `fixtureRaw()` 결과를 고쳐 쓴다(헬퍼 수정 금지 — 병렬 충돌 방지). `fixtureContent(raw => {...})` 콜백이 그 용도다.
- 기존 rlyeh 셸 중 계약에 없는 클라이언트 파일(`cardview.js`, `artsizes.js`, `stick.js` 참조 등)은 구현자가 정리한다(삭제 또는 교체). 계약에 없는 것을 테스트하지 않는다.

---

## 2. `constants.js` (O0 작성 완료)

export(값은 파일이 정본): `DEFAULT_CONSTANTS`(DATA_SCHEMA §10 constants.json 전부 + `MERGED_HEADS:5`, `MERGED_EDGE:3`, `RELIC_FALLBACK_GOLD:50`), `ID_RE`, `FLAG_RE`, `ASSET_ID_RE`, `PATTERN_RE`(`^[HTE]{1,6}$`), `FACES`, `TAGS`(8), `RARITIES`(`basic,curse,common,uncommon,rare`), `REWARD_RARITIES`, `SPECIES_IDS`, `SPECIES_PREFIX`(`GLM→SP_glim` …), `COIN_PREFIX_RARITY`(`BAS→basic, CUR→curse, COM→common, UNC→uncommon, RAR→rare`), `STATUS_KEYS`(18), `STATUS_KIND`(buff/debuff), `STATUS_RANGE`, `PLAYER_ONLY_STATUSES`, `ENEMY_ONLY_STATUSES`, `VIBE_STATUSES`(`jinx,hex,glitch,tilt`), `PLAYER_DECAY`, `ENEMY_DECAY`, `TARGETS`, `ENEMY_KINDS`, `ENEMY_SIZES`, `RELIC_KINDS`, `AI_TYPES`, `OPS`(op → 단계 문자열, §5.6), `TRIGGER_EVENTS`(on → 소유 가능 문자 `v`비전 `r`유물 `e`적 `s`종족), `RUN_TRIGGERS`, `SCALE_SOURCES`(소스 → consume 가능), `COND_EXTRA_VARS`, `AI_COND_VARS`, `COND_OPS`, `MODIFIER_DEFAULTS`, `MODIFIER_COMBINE`, `MODIFIER_KEYS`, `RUN_STATS`, `SAVE_STAT_KEYS`, `ACCOUNT_STATS`, `CUSTOM_CONDS`, `ROW_TEMPLATES`, `NODE_TYPES`, `RUN_SCREENS`, `STREAMS`(7), `BATTLE_STREAMS`(`toss,bust,combat`), `LOGICAL_W`(640), `LOGICAL_H`(360), `TICKS_PER_SEC`(60), `BGM_IDS`, `SFX_NAMES`(GDD §10.2 전부), `SAVE_VERSION`(1), `MAX_SAVE_BYTES`(262144), `RUN_VERSION`(1), `BATTLE_VERSION`(1), `DOSE_MAX`(10).

---

## 3. `rng.js` — 시드 PRNG

**목적**: RULES §6.5 mulberry32 + fnv1a32 스트림. **의존**: 없음. 기존 파일에서 **스트림 목록만 확장**한다(`STREAM_NAMES = ['map','combat','toss','bust','rewards','shop','events']`).

| 함수 | 설명 |
|---|---|
| `fnv1a32(str) → uint32` | 코드 포인트 단위 FNV-1a(기존 그대로). |
| `deriveSeed(runSeed, name) → uint32` | `fnv1a32(String(runSeed) + "\|" + name)`. `runSeed` 는 정수 또는 10진 문자열(같은 결과: `String()` 이므로). |
| `createStreams(runSeed) → { map, combat, toss, bust, rewards, shop, events }` | 각 값 = `deriveSeed(runSeed, name)`. **7개**, `cosmetic` 제외. 키 순서 = 위 순서. |
| `createRng(seedOrState) → Rng` | 정수가 아니면 throw `BAD_ARG`. 내부 상태 `a = seedOrState >>> 0`. |
| `mulberry32Step(state) → { value, state }` | 순수 1스텝. |
| `peekValues(state, n) → number[]` | **신규.** 상태 `state` 에서 `n` 개의 `next()` 값을 미리 계산(상태 변화 없음 — 순수). foresight 미리보기용. |

`Rng`(가변 객체 — 함수 안에서만 쓰고 상태는 `getState()` 로 저장):
| 메서드 | 정의 | `next()` 소비 |
|---|---|---|
| `next() → [0,1)` | mulberry32 | 1 |
| `int(min, max)` | 양끝 포함 `min + floor(next()×(max−min+1))`. 정수 아니거나 min>max → `BAD_ARG` | 1 |
| `pct() → 0..99` | **신규.** `floor(next()×100)` (RULES §6.4 비교 전용) | 1 |
| `pick(arr)` | `arr[floor(next()×len)]`, 빈 배열 → `EMPTY` | 1 |
| `shuffle(arr) → 새 배열` | Fisher–Yates `i=n−1…1, j=floor(next()×(i+1))`(RULES §4.3) | `max(0,n−1)` |
| `chance(p)` | `next() < p`(이벤트 확률은 쓰지 않는다 — §12 는 `pct()`) | 1 |
| `weighted(weights)` | `total=Σmax(0,w)`, `r=next()×total`, 누적합이 처음 `r` **초과**하는 인덱스. total 0 → `EMPTY` | 1 |
| `getState()` / `setState(s)` | uint32 | 0 |

**정본 벡터**: `test/fixtures/rng_vectors.json`(fnv 값, 시드 12345 의 7 스트림 시드, `createRng(12345)` next 5개·이후 상태·`int(12,20)`·`pct()` 수열), `test/fixtures/shuffle_12345.json`(`createRng(12345)` 로 `[0..9]` 두 번 연속 shuffle). O0 가 현재 `rng.js` 로 생성했다. RULES E61: `createStreams(12345)` 의 `toss`·`bust` ≠ `combat`.

---

## 4. `content.js` — 콘텐츠 로드·검증·조회

**목적**: `data/*.json` 묶음(`RawContent`)을 검증하고 조회 API 를 제공. 파일 I/O 없음(Node 는 `test/helpers/content_loader.js`, 브라우저는 `main.js` 가 fetch 해서 넘김). **의존**: constants, dsl.

### 4.1 `RawContent`(키 = 파일 이름, 값 = 파일 JSON 그대로)
```json
{
  "coins":   { "coins": [Coin] },
  "species": { "species": [Species] },
  "relics":  { "relics": [Relic] },
  "items":   { "items": [Item] },
  "enemies": { "enemies": [Enemy], "encounters": { "1": {"weak":[["EN_slime_slot"]],"strong":[],"elite":[],"boss":["BOSS_slime_croupier"]} } },
  "bosses":  { "bosses": [Enemy] },
  "events":  { "events": [Event] },
  "acts":    { "acts": [Act], "doses": [Dose] },
  "achievements": { "achievements": [Achievement] },
  "assets_manifest": { "palette": ["#0b0716"], "assets": [Asset] },
  "constants": { "BASE_MOJO": 3 }
}
```
- **필수**: `coins, species, relics, items, enemies, bosses, events, acts`. **선택**: `achievements`(기본 `{achievements:[]}`), `assets_manifest`(없으면 에셋 검사 생략), `constants`(DEFAULT_CONSTANTS 위에 **얕은 병합**; 객체 값(`GOLD` 등)은 통째 교체). 그 밖의 키(`flavor`, `lore` 등)는 무시하되 `content.extra[key]` 로 그대로 노출.

### 4.2 공개 함수
| 함수 | 설명 |
|---|---|
| `validateContent(raw) → { ok, errors: ValidationError[], warnings: ValidationError[] }` | 절대 throw 하지 않음(`null`·숫자도 `ok:false`). `ok === (errors.length === 0)`. |
| `createContent(raw, { validate = true } = {}) → Content` | 검증 실패 시 throw `{ code:'INVALID_CONTENT', errors }`. 입력 불변. 반환 객체·하위 객체는 **깊게 동결**. |

`ValidationError = { code, file, id, path, msg }` — 테스트는 `code`·`file`·`id` 만 단언. `file` = RawContent 키, `id` = 대상 콘텐츠 ID(없으면 null), `path` 예 `"faces.T.payout[0].then[1].op"`.

### 4.3 검증 코드(DATA_SCHEMA §12 전부)
| code | 조건 |
|---|---|
| `MISSING_FILE` | 필수 키 없음/최상위 모양 아님 |
| `MISSING_FIELD` / `BAD_TYPE` | 필수 필드 없음 / 타입 불일치(정수 자리 실수 포함) |
| `BAD_ID_FORMAT` | `ID_RE` 불일치 |
| `BAD_PREFIX` | 접두 규칙 위반: 코인 접두가 `COIN_PREFIX_RARITY` 면 rarity 일치(BAS↔basic, CUR↔curse, COM↔common, UNC↔uncommon, RAR↔rare), 종족 접두면 `species` = `SPECIES_PREFIX[접두]`; 종족 `SP_`, 유물 `REL_`, 소모품 `ITM_`, 적 `EN_`(kind normal)·`EL_`(elite)·`BOSS_`(boss), 이벤트 `EV_`, 업적 `ACH_`, 막 `ACT_` |
| `DUPLICATE_ID` | 같은 파일 안 중복, 또는 enemies ∪ bosses 중복 |
| `UNKNOWN_REF` | 없는 ID 참조: 종족 `pouch[].id`·`relic`, 인카운터 적, `summon.enemy`, `addCoin.coin`(`"randomPool"` 제외), `relic.id`, `item.id`, 이벤트 `combat.encounter[]`, 보스 `party[]`, 막 인카운터 키, `unlock.ach`, 업적 `reward.id`, `hasRelic:<id>` |
| `BAD_TAG` | `TAGS` 밖, 개수 ∉ [1,3] |
| `BAD_ENUM` | rarity·kind·size·target·face·Row 템플릿·`to`·`select`·`scope` 등 열거 밖 |
| `BAD_RANGE` | 코인 `cost∉[0,3]`, `heads∉[20,80]`(basic·curse 는 50 고정 허용), `edge∉[0,50]`, `trip∉[0,3]`; 종족 `maxHp∉[50,100]`; 소모품 `price∉[40,60]`; `chance.p∉(0,1)`; 인카운터 조합 길이 ∉[1,3]; `scale.div<1` |
| `UNKNOWN_OP` / `UNKNOWN_STATUS` / `UNKNOWN_TARGET` / `UNKNOWN_SCALE_SRC` / `UNKNOWN_COND_VAR` / `BAD_COND_OP` / `BAD_PATTERN` | DSL 문법(§5.6) |
| `BAD_CONSUME` | consume 불가 소스에 `consume:true` |
| `OP_STAGE` | 단계에 허용되지 않은 op(§5.6 표). `if/repeat` 내부까지 재귀 |
| `VISION_SHAPE` | `vision` 이 `instant` 의 유일한 op 가 아님, 또는 instant 밖의 vision, 또는 비전 트리거 `on` 이 비전 소유 불가 |
| `BUST_OP` | `cancelBust/keepTable` 이 `beforeBust` 트리거 밖 |
| `UNKNOWN_TRIGGER` / `TRIGGER_OWNER` | `on` 이 표 밖 / 그 소유자(비전·유물·적·종족)가 가질 수 없는 `on`(`TRIGGER_EVENTS`) |
| `UP_SHAPE` | `up` 의 키가 `H,T,E,cost,heads,edge` 밖, 면 부분 객체 키가 `instant,payout,text` 밖, `up.E` 인데 `faces.E` 없음 |
| `CURSE_UP` | `rarity:"curse"` 에 `up` 존재, 또는 curse 의 `species != null` |
| `FACE_MISSING` | `faces.H`/`faces.T` 없음, 또는 FaceDef 에 `text` 없음 |
| `POUCH_SIZE` / `POUCH_COIN` | 종족 `pouch` 합 ≠ 10 / 주머니 코인이 `BAS_` 도 그 종족 접두도 아님 |
| `STARTER_RELIC` | 종족 `relic` 이 `kind:"starter"` 아님 또는 유물 `species` 불일치; starter 유물에 `species` 없음 |
| `AI_MOVE_MISSING` | AI 참조 move 가 `moves` 에 없음, `startIndex` 범위 밖 |
| `PHASE_LAST_UNTIL` | `phased` 마지막 단계에 `until` |
| `ACT_BOSSES` / `ROW_TEMPLATES` / `DOSE_SEQUENCE` | 막 `boss` 수 ∉ [1,2] / `rowTemplates.length != rows−1`·템플릿 이름 오류 / 도즈 `n` 이 1~10 연속이 아님 |
| `MISSING_ASSET` (**warning**) | `art`/`sprite`/`portrait`/`icon` 에셋이 매니페스트에 없음(매니페스트 있을 때만). 코인 `art` 는 `art` 자체 **또는** 엠블럼 `art+"_h"`·`art+"_t"` 둘 다 있으면 존재로 본다(ART §12.1: 코인 파일은 엠블럼 2장) |
| `BAD_ENUM`(수정자) | `modifiers` 에 `MODIFIER_KEYS` 밖 키, 업적 `custom` 이 `CUSTOM_CONDS` 밖, `stat` 이 RUN_STATS/ACCOUNT_STATS 밖 |
| `COUNT` (**warning**) | 수량이 GDD 목표(코인 90·유물 60·소모품 15·적 30+12·보스 7·이벤트 25·종족 6·업적 30)와 다름 |
| `LUCK_RULE` (**warning**) | 단일 유물 `modifiers.luckBase` 절댓값 > 15 |

### 4.4 `Content` 객체(깊게 동결; 알 수 없는 ID → throw `UNKNOWN_ID`, 단 `getAsset` 은 `undefined`)
| 멤버 | 설명 |
|---|---|
| `constants` | 병합된 상수 |
| `getCoin(id) → Coin` / `hasCoin(id)` / `listCoins({ rarity?, species?, tag? } = {}) → Coin[]` | 원본(동결). `species: null` 을 주면 공용 코인만. 순서 = coins.json |
| `coinView(inst, { swapAll = false } = {}) → CoinView` | 아래 §4.4.1. `inst` = `CoinInst` 또는 `{id, up?, merged?, swapped?, faceFrom?}` |
| `getSpecies(id)` / `listSpecies()` | |
| `getRelic(id)` / `listRelics({ kind? })` | |
| `getItem(id)` / `listItems()` | |
| `getEnemy(id)` / `hasEnemy(id)` / `listEnemies({ kind?, act? })` | enemies ∪ bosses |
| `getEncounters(act: 1..4) → { weak, strong, elite, boss }` | 키 없으면 throw `UNKNOWN_ID` |
| `getEvent(id)` / `listEvents({ act? })` | `act` 주면 `acts` 가 없으면 1~3 만, 있으면 포함하는 것만 |
| `getAct(n)` / `listActs()` / `getDose(n)` / `listDoses()` | 도즈 0 은 없음(`getDose(0)` → `null`) |
| `getAchievement(id)` / `listAchievements()` | |
| `getAsset(id) → Asset \| undefined`, `palette: string[]`, `extra: {}` | |
| `aggregateModifiers(list: (Modifiers\|undefined)[]) → Modifiers` | §4.5 |
| `modifiersFor({ speciesId = null, relics = [], dose = 0, extra = [] }) → Modifiers` | `aggregateModifiers([species.modifiers, ...relics 의 modifiers, ...도즈 1..dose 의 modifiers, ...extra])` + 도즈 `edgeBase` 처리(§11.6) |
| `rewardCoinPool({ speciesId, unlockedCoins = [] }) → { common, uncommon, rare }` | RULES §13.3 풀: (`species == null` ∧ rarity ∈ {common,uncommon,rare} ∧ (`unlock` 없음 ∨ id ∈ unlockedCoins)) ∪ (`species == speciesId` 인 코인, 그 `rarity` 버킷에). 각 배열은 coins.json 순서 ID |
| `relicPool({ kind, unlockedRelics = [] }) → string[]` | `kind ∈ common\|boss\|event`, (`unlock` 없음 ∨ 해금) 인 유물 ID, relics.json 순서 |

#### 4.4.1 `CoinView` 병합 규칙
```json
{ "id":"BAS_jab","name":"네온 잽","rarity":"basic","species":null,"cost":1,"heads":50,"edge":2,"trip":1,
  "tags":["strike"],"retain":false,"vanish":false,"merged":false,"swapped":false,"art":"coin_bas_jab",
  "faces":{ "H":{"instant":[],"payout":[{"op":"damage","n":9}],"text":"피해 9","up":true,"from":"BAS_jab"},
            "T":{"instant":[],"payout":[{"op":"damage","n":3}],"text":"피해 3","up":false,"from":"BAS_jab"},
            "E":null },
  "hasEdgeFace":false, "edgeFx":false }
```
1. 면 F∈{H,T}: 원본 = `faceFrom[F]` 가 있으면 **그 코인의** `faces[F]`(강화는 그 코인의 `up[F]`), 없으면 이 코인의 `faces[F]`. `up[F]==1` 이면 원본 `up[F]` 의 `instant/payout/text` 를 **키별 교체**(배열 통째). 누락 `instant/payout` 은 `[]`. `from` = 면 정의를 가져온 코인 ID.
2. E: `faces.E` 가 있으면 같은 방식(`up.E` 는 `up.H==1 && up.T==1` 일 때만, 즉 합성·양면 강화 시 적용). 없으면 `null`(기본 가장자리 = H 후 T, RULES §11).
3. `merged:true` 이면 `up.cost/heads/edge`(있으면) 로 `cost/heads/edge` 를 덮어쓴다. 합성 보너스(+5/+3)는 **CoinView 에 넣지 않는다**(toss.js 가 `merged` 로 더함 — 이중 적용 방지).
4. `swapped XOR swapAll` 이면 해석된 `faces.H` 와 `faces.T` 를 맞바꾼다(`heads` 확률은 그대로).
5. `edge` 기본 2, `trip` 기본 1, `retain/vanish` 기본 false. `edgeFx = hasEdgeFace || edge > EDGE_BASE`(코인 에지 띠 무지개 여부, ART §5.2).

### 4.5 수정자 합산 `aggregateModifiers`
반환은 `MODIFIER_DEFAULTS` 의 **모든 키**를 가진 새 객체. 각 키의 결합(`MODIFIER_COMBINE`, 표에 없으면 `sum`):
| 규칙 | 키 | 계산 |
|---|---|---|
| sum | 나머지 숫자 키 | 합(없으면 0) |
| mul | `bustDamagePct`, `damageTakenPct` | `100` 에서 시작해 값마다 `floor(acc × v / 100)` |
| pct | `keepBlockPct` | 합 후 `clamp(·,0,100)` |
| delta | `rarityDelta` | 희귀도 키별 합 |
| count | `ignoreFirstVibe` | `true` 는 1, 숫자는 그 값, 합(충전 수) |
| or | `tiltImmune`, `noTrip`, `swapAllFaces`, `vibeReveal` | 논리합 |
`aggregateModifiers` 는 알 수 없는 키를 무시한다(콘텐츠 검증이 알 수 없는 수정자 키를 `BAD_ENUM` **error** 로 보고). 입력 배열의 `undefined`/`null` 은 건너뜀.

---

## 5. `dsl.js` — 효과 DSL

**목적**: (a) 조건·스케일·피해식 **순수 함수**, (b) DSL 검증, (c) 전투 draft 에 op 를 적용하는 원시 연산(battle 조립용). 런 문맥 op 해석은 `events.js`(§12). **의존**: constants, toss(스트릭·패턴), enemyai(단계 전환).

### 5.1 순수 평가 함수
| 함수 | 정의 |
|---|---|
| `evalCond(cond, getVar, getFaces = () => "") → bool` | DATA_SCHEMA §3.3. `{var,op,value}` / `{all:[]}`(빈 → true) / `{any:[]}`(빈 → false) / `{not:c}` / `{pattern:"HHT"}` = `toss.matchPattern(getFaces(), p)`. `getVar` 가 `undefined` → 0, bool → 1/0. |
| `computeAmount(effect, getVar, { stacks = 1 } = {}) → { n, times, consume: string[] }` | `n0 = (effect.n ?? 0) × stacks`. `scale` 없으면 `n = n0`; 있으면 `src = getVar(by)`(`abs:true` 면 절댓값), `n = clamp(n0 + floor(src × (mul??1) / (div??1)), min??0, max??999)`. `times = (effect.times ?? 1)` + (`timesScale` 있으면 `floor(src' × mul / div)`, 그 합을 `clamp(·, timesScale.min??0, timesScale.max??999)`). `consume` = consume:true 소스(scale 먼저, timesScale 다음, 중복 제거). floor 는 음수에서도 `Math.floor`. |
| `attackDamage(base, o = {}) → int` | RULES §7.1 **흡수 전** 피해. `o = { strength=0, hit=false, callPct=150, mult=null, weak=0, vulnerable=0, takenPct=100, marked=0, flat=0, toPlayer=false }`. 순서: `d = base + strength` → `hit` 면 `floor(d×callPct/100)` → `mult != null` 이면 `floor(d×mult/10)` → `weak>0` 면 `floor(d×3/4)` → `vulnerable>0` 면 `floor(d×3/2)` → `takenPct != 100` 이면 `floor(d×takenPct/100)` → `+ marked`(적 대상) → `toPlayer` 면 `d0=d; d −= flat; if d0 ≥ 1 then d = max(1, d)` → `max(0, d)`. |
| `blockGain(n, o = {}) → int` | RULES §7.3: `b = n + (o.dex??0)` → hit 면 `floor(b×callPct/100)` → `frail>0` 면 `floor(b×3/4)` → `max(0,b)`. (`n` 은 bonus 포함 값을 호출자가 넘긴다.) |
| `healAmount(n, o = {}) → int` | hit 면 `floor(n×callPct/100)`, `max(0, ·)`. |
| `statusKind(key)`, `clampStatus(key, v)` | `STATUS_KIND` / `STATUS_RANGE` |
| `battleVar(state, ctx, name) → number` | §5.3 |

예(RULES E28~E33·E69·E70): `attackDamage(6,{mult:13})=7`, `attackDamage(6,{hit:true,mult:13})=11`, `blockGain(6,{hit:true})=9`, `attackDamage(6,{mult:13,weak:1,vulnerable:1})=7`, `attackDamage(8,{strength:1,mult:10})=9`, `attackDamage(10,{mult:15})=15`, `healAmount(4,{hit:true})=6`, `computeAmount({op:'damage',n:0,scale:{by:'trip',mul:2}}, v=>v==='trip'?5:0).n=10`.

### 5.2 효과 해석 문맥 `ctx`
```json
{ "subject":"player", "owner":"player", "target":"e0", "stacks":1,
  "coin": { "inst":"k3", "face":"H", "stage":"P", "hit":false, "called":false, "pushed":false, "bonusLeft":2, "half":false },
  "source": { "kind":"coin", "id":"BAS_jab", "inst":"k3" }, "allowChoice": true, "depth": 0 }
```
- `subject`: 효과 주체(`"player"` 또는 적 instId). `owner`: 트리거 소유자. `target`: 선택 적(코인 토스의 `target`, 없으면 첫 생존 적).
- `coin`: 코인 효과일 때만(트리거·적·소모품은 `null`). `stage ∈ I|P`. `bonusLeft` = 아직 소비되지 않은 첫 수치 보너스(§8.7). `half` = keepTable 정산.
- `source.kind ∈ coin | vision | relic | species | enemy | enemyTrigger | phase | item | manual | system`.

### 5.3 전투 변수 `battleVar` 표
| name | 값 |
|---|---|
| `trip`, `luck`, `mojo`, `callsLeft`/`calls`, `tripSafe`(유효 safe = `max(0, tripSafe − tilt)`), `foresight`, `handSize` | 플레이어 |
| `streak` | 테이블 끝 기준 스트릭(`toss.streakOf`) |
| `streakAt` | `ctx.coin` 의 테이블 코인 `streakAt`(코인 문맥 아니면 0) |
| `headsOnTable`, `tailsOnTable`, `edgesOnTable`, `tableCount` | 현재 테이블(miss 포함, 면 기준) |
| `block`, `strength`, `hp`, `maxHp`, `missingHp`, `hpPct`(`floor(hp×100/maxHp)`) | **주체** 기준 |
| `targetHp`, `targetHpPct`, `targetStatus:<k>` | `ctx.target` 개체(없거나 죽으면 0) |
| `turn`, `enemyCount`(생존) | |
| `face`(1=H,2=T,3=E), `called`, `hit`, `pushed` | `ctx.coin`(없으면 0) |
| `lastFace` | 테이블 마지막 코인의 면 코드(빈 테이블 0) |
| `stacks` | `ctx.stacks` |
| `hasRelic:<id>` | 보유 1/0 |
| `playerTrip, playerLuck, playerBlock, playerHpPct, lastTurnBusts, lastTurnTosses, lastTurnHeads, lastTurnTails, lastTurnEdges` | 적 문맥(reactive·until) 전용, `state.lastTurn` |
consume: `trip→0`, `luck→0`, `block→주체 방어 0`, `mojo→0`, `callsLeft→0`, `targetStatus:k → 대상 상태 제거`. 각 consume 마다 이벤트 `consume{src, amount}` + 해당 값 변경 이벤트.

### 5.4 op 의미(RULES §7 보충)
기본 target: 코인·비전·유물·종족·소모품 문맥 `damage/apply/doubleStatus` = `enemy`; 적 문맥 = `player`; `block/heal/loseHp/maxHp/cleanse` = `self`.
| spec | 플레이어 주체 | 적 주체 |
|---|---|---|
| `self`, `owner`(플레이어 소유) | `["player"]` | `[instId]` |
| `player` | `["player"]` | `["player"]` |
| `enemy` | `[ctx.target]`(죽었으면 첫 생존 적; 없으면 `[]`) | `["player"]` |
| `allEnemies` | 생존 적 index 순 | `["player"]` |
| `randomEnemy` | 생존 적 중 `rng.combat` `pick`(타마다) | `["player"]` |
| `allAllies` | `["player"]` | 생존 적 index 순 |
- `damage`: 타마다 `attackDamage` 재계산(코인 payout 이면 `hit`·`mult` 포함, 아니면 둘 다 없음). 첫 수치 보너스는 **이 효과의 첫 타 base 가 아니라 효과의 `n` 에** 더한다(모든 타 동일). `nonAttack/ignoreBlock` 은 RULES §7.2. 적 주체의 공격은 `enemyScale.dmgPct`(§8.2)를 base 에 먼저 적용(`n≥1` 이면 `max(1, floor(n×pct/100))`). 대상 사망 시 남은 타 생략.
- `block`/`heal`: 코인 payout 이면 콜 배수·보너스. 트리거·소모품은 배수 없음.
- `apply`: `PLAYER_ONLY_STATUSES` 는 target 무시 → 플레이어. `ENEMY_ONLY_STATUSES` 가 플레이어로 가면 무시. 면역(`immune`) → `statusBlocked{reason:'immune'}`. 플레이어 `tiltImmune` 이면 tilt 차단(`reason:'immune'`). 플레이어에게 vibe(`VIBE_STATUSES` 양수 apply 또는 음수 `luck` op)가 걸리고 `vibeShield > 0` 이면 차단(`reason:'vibeShield'`, 충전 −1).
- `cleanse{status}`: 그 상태 0. `"debuffs"`: 소유자의 debuff 전부 0(힘·민첩 음수는 그대로).
- `doubleStatus`: 대상 스택 ×2(clamp).
- `draw/mojo/luck/trip/calls`: RULES §7 표(clamp: luck ±60, trip 0~12, mojo·calls ≥ 0).
- `flip/retoss/clone/vanishCoin/discard/addCoin`: battle §8.6. `vision`: §8.8. `foresee`: `foresight += n`.
- `summon`: 생존 적 < `ENEMY_MAX` 일 때만(초과분 `summonFailed`), 비어 있는 가장 작은 slot, `combatStart` 적 트리거, 즉시 의도, `spawnedTurn = turn`.
- `gold`(전투 중): `state.goldDelta += n`. `item`(전투 중 트리거): 빈 슬롯에 추가(없으면 `id` 생략 시 `rng.combat` 으로 소모품 pick; 슬롯 가득이면 버려짐 `itemLost`).
- `cancelBust/keepTable`: §8.9. `rewindTurn`: §8.10.
- 런 전용 op(`relic, coinChoice, upgradeFace, …`)가 전투 문맥에 오면 무시 + 이벤트 `ignored{op}`(검증이 막는 게 정상).

### 5.5 원시 연산(draft 제자리 변경, battle 조립용 — 시그니처는 권장, 테스트 대상 아님)
`env = { content, rngs: { toss: Rng, bust: Rng, combat: Rng }, events: Event[], depth, queue }`. `getEntity`, `drawMut`, `dealDamageMut`, `gainBlockMut`, `applyStatusMut`, `healMut`, `fireTriggersMut(state, on, payload, env)`, `checkOutcomeMut`, `killEnemyMut`, `checkPhasesMut`, `applyEffectMut(state, effect, ctx, env) → { push?, pending? }`.
**공개 순수 래퍼(테스트 대상)**:
| 함수 | 정의 |
|---|---|
| `resolveEffects(content, state, effects, ctx) → { state, events, pending }` | 입력 복제 → 효과를 앞에서부터 해결(`if/repeat` 펼침) → 각 op 후 단계·승패 검사, 승패 결정 시 중단 → 큐의 트리거 처리(§8.11). `pending` 이 생기면 멈춘다(남은 효과는 상태의 `queue` 에). rng 는 `state.rng` 에서 만들고 끝나면 갱신. 테스트용으로 효과 하나를 전투 문맥에서 돌려보는 창구. |

### 5.6 검증(content 가 호출)
| 함수 | 정의 |
|---|---|
| `validateEffect(effect, where) → ValidationError[]` | `where = { stage: 'I'\|'P'\|'B'\|'R'\|'T'\|'X'\|'M'\|'ITEM', file, id, path }`. 단계 허용: 효과 op 의 `OPS` 문자열이 `stage` 를 포함하면 허용. `T` 는 `OPS` 에 I·P·B·T 중 하나라도 있으면 허용(단 `vision` 제외). `X`(beforeBust 트리거) = T + `cancelBust/keepTable`. `M`(manual) = I + `rewindTurn`. `ITEM` = I∪P(vision 제외). 런 문맥 트리거(`pickup/rest/shop`)는 `R`. `if/repeat` 는 내부를 같은 stage 로 재귀. 인자 열거·status·target·scale·cond 검사 포함. |
| `validateCond(cond, { file, id, path, ai = false }) → ValidationError[]` | 알 수 없는 var(`ai:true` 면 `AI_COND_VARS` 허용), op, pattern(`PATTERN_RE`) |
| `validateTrigger(trigger, { owner: 'v'\|'r'\|'e'\|'s', file, id, path }) → ValidationError[]` | `on` 존재·소유 가능, filter 키 ∈ `face,pushed,called,hit,min,tag`, `once/oncePerTurn/perTurn`, effects 를 stage `T`(beforeBust 면 `X`, 런 트리거면 `R`) 로 검증 |

---
## 6. `toss.js` — 확률·면·버스트·콜·스트릭 순수 함수

**목적**: RULES §6·§8·§9·§12 수식을 **그대로** 옮긴 순수 함수. 전투 엔진과 UI(툴팁·"다음 토스 배드 트립 n%"·미리보기)·봇이 같이 쓴다. 상태 객체가 아니라 **원시 값**을 받는다 — RULES §15 경계 사례를 한 줄씩 단언할 수 있게. **의존**: constants. 입력 객체의 생략 키 = 기본값. `K`(상수) 생략 시 `DEFAULT_CONSTANTS`.

| 함수 | 정의(RULES) |
|---|---|
| `headsChance(coin, ctx = {}, K?) → int` | §6.1. `coin = { heads, merged=false }`, `ctx = { luck=0, blessed=0, jinx=0, glitch=0, headsBonus=0 }`. `base = heads + (merged ? MERGED_HEADS : 0)`. `glitch>0` → `clamp(base, P_MIN, P_MAX)`; 아니면 `clamp(base + clamp(luck,LUCK_MIN,LUCK_MAX) + 5×blessed − 5×jinx + headsBonus, P_MIN, P_MAX)`. (E5~E9, E11) |
| `edgeChance(coin, ctx = {}, K?) → int` | §6.2. `coin = { edge=EDGE_BASE, merged=false }`, `ctx = { edgeBonus=0, mergedEdgeBonus=0 }`. `clamp(edge + edgeBonus + (merged ? MERGED_EDGE + mergedEdgeBonus : 0), 0, EDGE_MAX)`. hex 는 보지 않는다. (E11, E12) |
| `faceOdds(pH, pE) → { H, T, E }` | 만분율 정수: `E = pE×100`, `H = (100−pE)×pH`, `T = (100−pE)×(100−pH)`(합 10000). 툴팁·봇용 |
| `rollFace({ pH, pE, hex = 0 }, rng) → { face, r1, r2, used, hexUsed }` | §6.3. `hex>0` → `{face:'T', r1:null, r2:null, used:0, hexUsed:true}`(소비 없음). 아니면 `r1 = rng.pct()`; `r1 < pE` → `E`(used 1, r2 null); 아니면 `r2 = rng.pct()`, `face = r2 < pH ? 'H' : 'T'`(used 2). `rng` 에 `pct` 가 없으면 `floor(next()×100)`. hex 감소는 호출자(battle)가 한다. (E1~E4, E10; 리토스는 `hex:0`, E54) |
| `peekFaces(rngState, pH, pE, n = 1) → [{ face, r1, r2 }]` | foresight 미리보기: `peekValues` 로 상태 변화 없이 다음 n 회 토스 결과(hex 없음 가정). (E55) |
| `effectiveSafe(tripSafe, tilt = 0) → int` | `max(0, tripSafe − tilt)` |
| `bustChance(trip, safe, K?) → int` | `trip ≤ safe ? 0 : min(BUST_CAP, BUST_STEP × (trip − safe))`, `safe` = 유효 safe(§8.2 표, E20) |
| `rollBust(pBust, rng) → { bust, r }` | `pBust == 0` → `{bust:false, r:null}`(**소비 없음**, E19). 아니면 `r = rng.pct()`, `bust = r < pBust`(E17 r=19 → 버스트, E18 r=20 → 아님) |
| `tripGain({ coinTrip = 1, pushed = false, chill = 0, noTrip = false }) → int` | `noTrip ? 0 : max(0, coinTrip + (pushed?1:0) − (chill>0?1:0))` (E21, E22, E73) |
| `addTrip(trip, delta, K?) → int` | `clamp(trip + delta, 0, TRIP_MAX)` |
| `tripMult({ trip = 0, hype = 0, tripMulBonus = 0, noTrip = false }) → int` | 배수 분자(분모 10): `10 + (noTrip ? 0 : trip) + hype + tripMulBonus` (§8.3, E33, E73) |
| `callResult(called, face) → { hit, miss }` | `called == null` → `{hit:null, miss:false}`. 아니면 `hit = face === called \|\| face === 'E'`, `miss = !hit` (E34, E35) |
| `callPct(callMulPct = 0, K?) → int` | `CALL_MUL_PCT + callMulPct` |
| `facesMatch(a, b) → bool` | `a === b \|\| a === 'E' \|\| b === 'E'` |
| `streakAt(faces: string[], i) → int` | §9.1: `i` 에서 거꾸로 인접 쌍 `facesMatch(faces[j−1], faces[j])` 가 이어지는 개수(자신 포함). 빈 배열·범위 밖 → 0. 와일드는 **인접 쌍** 비교(`H E T` → 3, `H H T T T` → 3, `T H` → 1) |
| `streakOf(faces) → int` | `streakAt(faces, len − 1)`, 빈 배열 0 |
| `streakRewards(streak, streakBonusMod = 0, K?) → { bonus, draw, mojo, calls }` | §9.2: `≥2` → `bonus = STREAK_BONUS + mod`; `≥3` → `draw 1`; `≥4` → `mojo 1`; `≥5` → `calls 1`; 미달 0 (E37~E40) |
| `faceString(table) → string` | 테이블 배열 순 `face` 연결(`miss` 포함, `null` 면 건너뜀). 예 `"THHT"` |
| `matchPattern(faceStr, pattern) → bool` | 접미사 일치. `pattern` 의 `E` 는 문자 그대로 E 만(와일드 아님). (E68) |
| `canPush(handCosts: int[], mojo) → bool` | §3.4: `len ≥ 1 && every(c > mojo)` (E14~E16) |
| `tossMode(cost, mojo, handCosts) → 'mojo' \| 'push' \| null` | `cost ≤ mojo` → `'mojo'`; 아니면 `canPush` → `'push'`; 아니면 `null` |
| `bustOddsAfter({ trip, coinTrip, pushed, chill, noTrip, tripSafe, tilt }) → int` | UI "다음 토스 배드 트립 n%": 이 토스 후 trip 에서의 `bustChance`(증가 0 이면 0) |

**불변 조건**: 모든 반환은 정수(확률은 퍼센트). 같은 입력 → 같은 출력. rng 를 받는 함수만 소비하며 횟수는 위 표대로.

---

## 7. `enemyai.js` — 적 의도 선택

**목적**: AI 정의 + `aiState` 로 다음 행동 선택, 단계 전환, 의도 분류. **의존**: constants. 조건은 `predicate(cond) → bool` 콜백(적 문맥 `battleVar`). 모든 함수 순수.

| ai.type | aiState |
|---|---|
| `sequence` | `{ "i": null }` → 선택 후 `{ "i": 2 }` |
| `weighted` | `{ "hist": ["peck","peck"] }`(끝이 최신, 길이 ≤ max(maxRepeat 최댓값, 1)) |
| `phased` | `{ "phase": 0, "sub": <하위 aiState> }` |
| `reactive` | `{ "sub": <fallback aiState> }` |

| 함수 | 정의 |
|---|---|
| `initAiState(ai) → aiState` | 위 표의 초기값(phased 는 `phases[0].ai` 의 init) |
| `chooseMove(ai, aiState, rng, predicate = () => false) → { move, aiState, rule }` | **sequence**: `i===null` → `startIndex??0`, 아니면 `i+1`, 끝 넘으면 `loop ? 0 : 마지막`. rng 0회. **weighted**: 후보 = `maxRepeat` 가 있고 `hist` 마지막 `maxRepeat` 개가 모두 그 ID 인 항목 제외(비면 전체), `rng.weighted(후보 w)` 1회. **phased**: 현재 단계 AI 에 위임. **reactive**: `rules` 를 위에서부터 `predicate(when)`, 첫 참 → `{move, aiState: 입력 그대로, rule: 인덱스}`(rng 0회, fallback **진행 안 함**, E62). 없으면 fallback 위임(`rule:null`). |
| `advancePhase(ai, aiState, predicate) → { aiState, entered: int[] }` | phased(또는 fallback 이 phased 인 reactive): 현재 단계 `until` 이 참인 동안 다음 단계(연쇄 허용, 마지막에서 멈춤), 새 `sub = initAiState`. 그 외 `{aiState, entered:[]}` |
| `currentPhase(ai, aiState) → { index, def } \| null` | |
| `classifyMove(move) → { icon, secondary }` | RULES §10.1. 범주: `damage` → attack; `block` → defend; 자기·allAllies 대상 buff `apply`·`heal` → buff; 플레이어 대상 `apply`(VIBE_STATUSES) 또는 음수 `luck` → **vibe**; 그 밖 플레이어 대상 debuff `apply` → debuff; `summon` → summon. `hidden` → `{icon:'unknown', secondary:null}`. attack 있으면 `icon:'attack'`, secondary = (defend > vibe > debuff > buff) 첫 존재. 없으면 icon = (summon > vibe > defend > debuff > buff) 첫 존재, secondary = 그 순서에서 icon 다음 첫 존재. 없으면 unknown. (`stun` 은 battle 이 덮어씀) |

battle 쪽 규칙(RULES §10.2 보충):
- 단계 전환 검사는 op 해결 직후마다. 전환 시 `phase` → `onEnter`(주체 그 적, `source.kind:'phase'`) → `chooseMove` 로 의도 **교체**(`intent{reason:'phase'}`). 자기 행동 중 전환되면 §3.7-6 을 건너뛴다.
- **reactive 재평가**(§20 #18): 플레이어 턴 종료 직후(적 턴 시작 전) reactive 적마다 rules 평가, 참인 규칙 move 가 현재 의도와 다르면 교체(`intent{reason:'react'}`), fallback 상태 불변.
- 기절로 행동 생략해도 §3.7-6 은 진행.

---

## 8. `battle.js` — 전투 엔진

**목적**: RULES §1~§13.2 상태 머신. **의존**: constants, rng, toss, dsl, enemyai.

### 8.1 공개 함수
| 함수 | 설명 |
|---|---|
| `createBattle(content, setup) → { state, events }` | RULES §2 전체 + 턴 1 시작(§3.1)까지. `phase:"toss"`, `turn:1`(시작 중 승패면 `"over"`) |
| `dispatch(content, state, action) → { state, events }` | 입력 불변. 거부 → 같은 참조 + `[{t:'rejected', action:<type\|null>, code:'BAD_ACTION', reason}]`. `cashout` 은 정산 → 턴 종료 → 적 턴 → 다음 플레이어 턴 시작까지 한 번에(승패 시 그 자리에서 멈춤) |
| `legalActions(content, state) → Action[]` | §8.4 |
| `canToss(content, state, inst) → { ok, reason, mode, cost }` | UI 회색 표시. `mode ∈ 'mojo'\|'push'\|null` |
| `tossOdds(content, state, inst, opts?) → { pH, pE, odds:{H,T,E}, bustPct, tripGain, bustBase, bustMin, bustByFace, bustDetail, bustExpected, bustExact, bustUncertain }` | 툴팁·"다음 토스 배드 트립 n%". 상태 불변, 난수 없음. [FX9] `bustPct` = 면별 **엔진 드라이런**(면 rng 만 강제, 판정 rng 는 안전 고정)으로 얻은 9단계 판정 직전 최종 트립 기준 pBust 의 최댓값(즉시 효과 `trip` op·`tossed`/`call`/`edge` 트리거·틸트·§3.3-7a 냉정 포함). `bustMin` 최솟값, `bustByFace{H,T,E}`(나올 수 없는 면 제외), `bustDetail[face]={pBust,trip,safe,gain,check,miss}`, `bustExpected` 면 확률 가중 평균, `bustExact` = 모든 면 같은 값·불확실 없음, `bustUncertain` = 선택 대기·리토스가 끼어 값이 바뀔 수 있음. `bustBase` = 예전 식(`bustOddsAfter`, 즉시 효과 무시). `opts={call, target}` — 콜이 빗나간 면은 즉시 효과가 없어 값이 달라진다. 던질 수 없는 코인·선택 대기 중엔 드라이런 없이 `bustBase` |
| `bustOutlook(content, state, opts?) → { pct, min, exact, n } \| null` | [FX9] 코인 미선택 HUD: 던질 수 있는 손 코인 전부의 `tossOdds` 범위(푸시·트립 코인 반영). 던질 코인이 없거나 toss 단계가 아니면 null |
| `foresightPreview(content, state, inst) → [{face, r1, r2}] \| null` | `foresight > 0` 이면 `toss.peekFaces(state.rng.toss, pH, pE, 1)`, 아니면 null. 스트림 불변(E55) |
| `cashoutPreview(content, state) → [{ inst, damage, block, heal }]` | "지금 정산하면" 수치(현재 trip·hype·콜·보너스, 방어 미차감, 조건은 현재 테이블). 상태 불변 |
| `intentView(content, state, instId) → IntentView` | §8.13 |
| `battleResult(state) → BattleResult \| null` | `state.result` |
| `createBattleSession(content, setup) → { getState(), dispatch(action) → events, legalActions() }` | UI·봇 편의 래퍼. 테스트는 순수 함수 우선 |

### 8.2 `setup`
```json
{
  "seed": 12345,
  "rng": null,
  "kind": "normal",
  "speciesId": null,
  "player": { "hp": 70, "maxHp": 70 },
  "pouch": [ { "inst":"k1","id":"BAS_jab","up":{"H":0,"T":0},"merged":false } ],
  "enemies": ["EN_slime_slot"],
  "relics": [],
  "items": [null, null, null],
  "modifiers": null,
  "extraModifiers": [],
  "enemyScale": { "hpPct": 100, "bossHpPct": 100, "bossDmgPct": 100, "strength": 0, "houseHp": null, "sealRelic": false },
  "playerStatus": {},
  "flags": []
}
```
- `rng: {toss,bust,combat}`(스트림 상태)가 있으면 그대로, 없으면 `seed`(정수/10진 문자열)로 `deriveSeed(seed, name)`. 둘 다 없으면 throw `BAD_ARG`.
- `kind ∈ normal|elite|boss|event`(기본 normal). `speciesId` 기본 null(종족 수정자·트리거 없음). `enemies` 1~3(보스 대표는 `party` 로 펼친 뒤 1~3). 모르는 ID → `UNKNOWN_ID`. pouch inst 중복 → `BAD_ARG`. 주머니 0장 허용. 브리프의 `consumables` = `items`.
- `modifiers`: **완전한 수정자 집합**(런이 `run.modifiers` 를 넘김). null/생략 → `content.modifiersFor({speciesId, relics})`. `extraModifiers`(부분 수정자 배열, 테스트·이벤트용)는 그 위에 `aggregateModifiers` 로 합친다.
- `items`: 길이 = `ITEM_SLOTS + modifiers.itemSlots` 로 맞춤(짧으면 null 채움, 길면 `BAD_ARG`).
- `enemyScale`(도즈, §11.6): 일반·정예 HP `floor(hp×hpPct/100)`, 보스 HP `floor(hp×bossHpPct/100)`(`houseHp` 가 정수면 `BOSS_the_house` 는 그 값), 보스 공격 `n` 에 `bossDmgPct`(`max(1, floor(n×pct/100))`), 모든 적 전투 시작 힘 `strength`, `sealRelic` = 하우스 3단계 진입 시 봉인.
- `playerStatus`: 전투 시작 플레이어 상태(이벤트 `combat.playerStatus`·`nextCombat`). `modifiers.startSpikes/startForesight` 도 이때 가산.
- `flags`: 런 플래그(`hasFlag:`).

### 8.3 `BattleState`(턴 1 시작 직후 예)
```json
{
  "v": 1, "kind": "normal", "turn": 1, "phase": "toss", "outcome": null,
  "rng": { "toss": 947029827, "bust": 4029786378, "combat": 3061914412 },
  "speciesId": null,
  "player": { "hp":70, "maxHp":70, "block":0, "mojo":3, "luck":0, "luckBase":0, "trip":0, "tripSafe":4,
              "callsLeft":1, "statuses":{}, "visions":[], "foresight":0, "vibeShield":0, "alive":true },
  "enemies": [ { "instId":"e0", "id":"EN_slime_slot", "slot":0, "hp":24, "maxHp":24, "block":0, "statuses":{},
                 "intent":{ "move":"chip" }, "aiState":{ "i":0 }, "alive":true, "spawnedTurn":0 } ],
  "drawPile": [ { "inst":"k4","id":"BAS_jab","up":{"H":0,"T":0},"merged":false,"temp":false } ],
  "hand": [], "discardPile": [], "vanishPile": [],
  "table": [],
  "items": [null, null, null], "relics": [], "relicUses": {}, "sealed": [],
  "modifiers": { "mojoPerTurn": 0, "...": "MODIFIER_DEFAULTS 의 모든 키" },
  "enemyScale": { "hpPct":100, "bossHpPct":100, "bossDmgPct":100, "strength":0, "houseHp":null, "sealRelic":false },
  "flags": [],
  "pending": null, "queue": [],
  "counters": { "temp": 0, "enemy": 1, "order": 0 },
  "turnStats": { "busts":0, "tosses":0, "heads":0, "tails":0, "edges":0 },
  "lastTurn": { "busts":0, "tosses":0, "heads":0, "tails":0, "edges":0 },
  "stats": { "tosses":0, "heads":0, "tails":0, "edges":0, "busts":0, "bustChecks":0, "bustOdds":0, "maxStreak":0, "maxTrip":0, "calls":0, "callHits":0,
             "callStreak":0, "maxCallStreak":0, "maxLuck":0, "minLuck":0, "maxCashoutTrip":0, "allHeads5":0, "allTails5":0,
             "cashouts":0, "killed":[] },
  "goldDelta": 0, "pouchAdds": [],
  "rewind": null,
  "result": null,
  "x": {}
}
```
- (예의 `rng.toss/bust` 는 seed 12345 의 실제 초기값 — 턴 1 시작까지 토스가 없으므로 그대로다. `combat` 은 셔플·드로우 후 값이라 예시일 뿐.)
- `luck` = 이번 턴 행운(§3.1-4 리셋), `luckBase = clamp(modifiers.luckBase, −60, 60)`. `tripSafe = TRIP_SAFE + modifiers.tripSafe`(tilt 미반영 원값). `callsLeft` 턴 시작 `max(0, CALLS_PER_TURN + modifiers.calls)`. `vibeShield` = `modifiers.ignoreFirstVibe`(전투 시작 충전 수).
- `statuses`: `{[StatusKey]: int}`, 0 이면 **키 삭제**, 삽입 순서 = 부여 순.
- `visions`: `[{id, face, up, stacks}]` 등록 순(§8.8).
- 더미 코인: `{inst, id, up:{H,T}, merged, temp}` + 있을 때만 `swapped:true`, `faceFrom:{H?,T?}`. `drawPile` **끝이 맨 위**(pop).
- `table[]`: `{inst, id, up, merged, temp, face, called, hit, miss, pushed, bonus, order, streakAt, target}`(+ 선택 `swapped/faceFrom`). `called ∈ null|H|T`, `hit ∈ null|true|false`, `order` = 전투 카운터 `counters.order` 증가값(§20 #9), `target` = 토스 때 적 instId 또는 null.
- `enemy.intent`: `{move} | null`(사망 시 null). `spawnedTurn`: 소환된 턴(초기 0).
- `relicUses`: `{[relicId]: 이번 전투 manual 사용 횟수}`. `sealed`: 봉인 유물.
- `pending == null ⇒ queue == []`(queue 내부는 불투명).
- `rewind`: §8.10. `rewindTurn` 을 가진 manual 유물이 있을 때만 턴 시작에 저장(없으면 항상 null).
- `goldDelta`(전투 중 gold op), `pouchAdds`(`addCoin temp:false` → `{id, up}` 목록, 런이 영구 추가).
- `x`: 구현 자유(JSON). 트리거 once/perTurn 카운터 등.

### 8.4 행동(Action)과 거부 reason
| type | 필드 | 설명 |
|---|---|---|
| `toss` | `inst`, `call?: "H"\|"T"`, `target?: instId` | RULES §3.3. 모드는 `toss.tossMode` 로 자동(모조 가능 → 모조, 아니면 푸시). `target` 생략 시 첫 생존 적 |
| `push` | `inst`, `call?`, `target?` | 명시적 푸시(브리프 호환). 푸시 조건(§3.4)일 때만(아니면 `notPush`). 결과는 `toss` 와 같다 |
| `cashout` | — | RULES §3.5 → §3.6 → §3.7 → §3.1(브리프의 `settle`/`endTurn` 은 이것 하나로 통합) |
| `useItem` | `slot`, `target?` | 소모품 효과(stage ITEM), `target` = 적 instId |
| `useRelic` | `relicId` | `manual` 유물, `relicUses[id] < perCombat`, 봉인 아님 |
| `choose` | `index` 또는 `skip:true` | `pending.options[index]`. `skip:true` = 건너뛰기(선택 효과 취소, 이벤트 `choiceSkipped{kind}`, 남은 효과는 계속). pending 중에는 **항상 합법** |

거부 `reason`(전부 `code:'BAD_ACTION'`): `battleOver`, `pendingChoice`, `noPending`, `badChoice`, `notInHand`, `tableFull`(E46), `noPush`(비용 > 모조이고 푸시 조건도 아님 — E15), `notPush`, `noCalls`(E36), `badCall`, `badTarget`(없거나 죽은 적), `noItem`, `noManual`, `relicUsedUp`, `relicSealed`, `unknownAction`.

`legalActions` 순서: (1) `phase:"over"` → `[]`. (2) `pending` → options 마다 `{type:'choose', index}` 다음 마지막에 `{type:'choose', skip:true}`. (3) 손 순서대로 던질 수 있는 코인마다(생존 적 ≥2 면 생존 적 index 순 `target` 변형) `call` 없음 → (`callsLeft ≥ 1` 이면) `call:'H'` → `call:'T'`. 모두 `type:'toss'`(push 별칭은 나열하지 않음). 그다음 사용 가능한 소모품 슬롯 순 `{type:'useItem', slot}`(적 대상 효과가 있고 적 ≥2 면 target 변형), 사용 가능한 manual 유물(relics 순), 마지막 `{type:'cashout'}`.

### 8.5 선택 대기(pending)
```json
{ "kind":"flip", "options":["k3","t1"], "source":{ "kind":"coin","id":"UNC_mirror","inst":"k7" }, "remaining": 1 }
```
| kind | 발생 | options | 해소 |
|---|---|---|---|
| `flip` | `flip{target:"choose"}` | 테이블의 **miss 아닌** 코인(자신 포함, E42) | 플립(§8.6) |
| `retoss` | `retoss{target:"choose"}` | miss 아닌 테이블 코인 | 리토스 |
| `discard` | `discard{select:"choose", n}` | 손 코인 | 버림. `remaining` > 0 이면 다시 pending |
| `vanish` | `vanishCoin{from:"hand"\|"table", select:"choose", n}` | 손 / 테이블 코인 | 소멸 |
- options 0개 → pending 없이 무효(`fizzle{reason:'noOptions'}`). `discard/vanish` 는 후보 수 ≤ 남은 수면 전부 즉시 처리. flip/retoss 는 후보 1개여도 pending(플레이어 확인) — 단 그 1개가 효과를 낸 코인 자신이면 자동 해소(`selfOnly`).
- `flip/retoss` 의 `choose` 대상이 **자기 자신 하나뿐**이면 pending 없이 자동 해소(`fizzle{reason:'selfOnly'}`) — UNC_blink 무한 선택 소프트락 방지.
- pending 은 **코인 instant·소모품·manual 유물** 해결 중에만(`ctx.allowChoice`). 트리거·적 행동의 choose 는 `random`(`rng.combat` pick).
- 해소 후 남은 효과(`queue`) → 이어서 토스 절차의 나머지(§3.3-8 `tossed` 트리거 → 9 버스트 판정 …). 이벤트 `choiceRequest{kind, options}` / `choiceMade{kind, inst}`.
- pending 이 있는 상태도 JSON 직렬화 가능해야 한다. RULES §14 "선택 중 종료 시 선택 전으로 복원" 은 **저장 시점 규칙**: 런·클라이언트는 pending 이 null 인 전투 상태만 스냅샷한다.

### 8.6 처리 절차(RULES 대응 + 보충)
- **전투 시작**(§2): `battleStart` → 적 생성(`e0..`, slot = index, 대표 보스는 party 순으로 펼침, HP 에 enemyScale) + 적 `combatStart` 트리거(index 순) → 플레이어 초기화(§2-2) + 종족 `combatStart` 트리거 + `playerStatus`·startSpikes·startForesight + 적 strength → `drawPile = pouch 순서` 를 `rng.combat` 셔플(`shuffle{initial:true}`) → 유물 `combatStart`(relics 순) → 단계 검사 1회(의도 교체 없음) → 첫 의도(index 순, `intent{reason:'init'}`) → 턴 1 시작.
- **턴 시작**(§3.1): `turnStart{side:'player'}` → turn+1·table·trip·callsLeft·turnStats 초기화 → 방어 유지(`blockReset{from,to}`, 변화 있을 때) → 모조(`mojo`) → 행운 리셋(`luck`) → 용해 → `turnStart` 트리거(비전 → 유물 → 종족) → 드로우 `max(0, BASE_DRAW + drawPerTurn + (turn==1 ? firstTurnDraw : 0) − dazed)`(E48) → dazed 제거 → `rewind` 저장 → 입력 대기.
- **토스**(§3.3) 이벤트 순서: `toss`(§8.12, 면·확률·난수·콜·트립·스트릭이 확정된 뒤 한 번) → `mojo`(모조 토스면) → `calls`(콜이면) → `luck`(콜 ±5) → `trip` → `streak` + 보상(`draw`/`mojo`/`calls`) → instant 효과 이벤트 → ([FX9] §3.3-7a 이번 토스로 냉정 0→양수면 `trip{delta:−1, cause:'chill'}`) → `tossed` 트리거 → (E) `edge` 트리거·적 `playerEdge` → (call) `call` 트리거 → `bustCheck`(판정 시) → 버스트면 §8.9.
  - 상태 변경 순서는 RULES §3.3 1~10 그대로이며, 위 이벤트 묶음은 "한 토스의 결과를 먼저 알리고 세부 변화를 뒤에" 내는 표시 순서다. 착지 코인을 테이블 끝에 넣은 뒤 `streakAt` 을 계산·기록한다.
  - instant: `miss` 면 없음. `E` 이고 `faces.E` 없으면 `H.instant` 후 `T.instant`(RULES §11).
  - 통계: `tosses/heads/tails/edges`(+turnStats), `calls`, `callHits`, `callStreak`(적중 +1, 빗나감 0), `maxCallStreak`, `maxStreak`, `maxLuck/minLuck`(행운이 바뀔 때마다, 전투 시작 값 포함), `maxTrip`.
- **플립**(§7.5): H↔T, E→H. miss 대상 불가(`last/prev` 가 miss 면 `fizzle{reason:'miss'}`). 새 면 instant 발동(`ctx.coin` = 대상 코인), `streakAt` 재계산, ≥2 면 그 코인에 §9.2 보상 전부. `allTails/allHeads/all` 은 테이블 순서대로. `prev` = 효과를 낸 코인 바로 앞(없으면 `fizzle{reason:'noTarget'}`, E43). `last` = 효과를 낸 코인 자신.
- **리토스**: `toss.rollFace({pH, pE, hex:0}, rng.toss)`(E54) → `retoss{…}` → 새 면 instant → 스트릭 재평가. 콜 재판정·트립·버스트 없음.
- **복제**(§7.6): `n` 회, 대상과 같은 `id/up/merged/face`(+swapped/faceFrom), `temp:true`, `inst:"t"+(++counters.temp)`, `called:null, hit:null, miss:false, pushed:false, bonus:0`, 새 `order`, `target` 은 대상 것. instant·트립 없음, 스트릭 평가(보너스 있음, E44) → `clone` → `cloned` 트리거. 가득이면 `fizzle{reason:'tableFull'}`(E45).
- **소멸**: `vanishCoin{from:"self"}` = 효과를 낸 테이블 코인을 즉시 소멸 더미로(temp 면 제거). `coinMoved{from:'table', to:'vanish'|'gone', reason:'vanish'}`.
- **addCoin**: 전투 중 `temp` 기본 true. inst 는 항상 `t` 계열. `temp:false` 면 `pouchAdds` 에도 `{id, up}`. `to:"draw"` 위치 `rng.combat` `floor(r×(len+1))`, `to:"hand"` 가 가득이면 버림 더미.
- **정산**(§3.5): `cashoutStart{trip, hype, mult, coins}` → `beforeCashout` 트리거 → `mult` 확정(`toss.tripMult`, beforeCashout 의 hype 반영) → 테이블 순서대로 `payout{…}` + payout 효과 → `afterCashout` 트리거 → 적 `playerCashout` → 테이블 정리(`coinMoved{reason:'cashout'}`) → `cashoutEnd`. 통계: `cashouts+1`, `maxCashoutTrip = max(…, 정산 시 trip)`, 테이블 ≥5장이고 전부 H 면 `allHeads5+1`, 전부 T 면 `allTails5+1`.
  - `cashoutStart.mult` 는 beforeCashout 전 값, 실제 사용 mult 는 첫 `payout` 이벤트의 `mult` 필드로 알린다(`payout.mult`).
  - payout `enemy` 대상의 `target` 이 죽었으면 첫 생존 적(§20 #10).
- **턴 종료**(§3.6): `turnEnd{side:'player'}` → `turnEnd` 트리거 → 손 버림(retain 제외, `coinMoved{reason:'endTurn'}`) → 재생 → 감소(`status`) → `trip=0` → `lastTurn = turnStats` → reactive 재평가 → 적 턴.
- **적 턴**(§3.7): 시작 시점 생존 ∧ `spawnedTurn != turn` 적을 index 순. `turnStart{side:'enemy', instId}` → 방어 0 → 용해(E52) → 적 `turnStart` 트리거 → `stunned`(stun −1) 또는 `enemyMove{instId, move, name}` + 효과 → 재생·감소 → 다음 의도(`intent{reason:'next'}`). 끝나면 `turnEnd{side:'enemy'}` → §3.1.
- **승패**: 매 op 해결 직후(다단 타마다) §13.1(둘 다면 패배). 결정 시 남은 효과·큐·단계 전부 중단(E50, E51).
- **승리 후**(§13.2): 유물 `combatEnd` → `result`. 주머니 정리는 런 담당.

### 8.7 첫 수치 보너스와 배수(RULES §3.5-3, §7.1)
- 코인 payout 에서 **해결 순서상 첫** `damage|block|heal`(`if` 분기·기본 가장자리 H→T 이어붙임 포함)의 `n` 에 `bonus` 를 더한다: `bonus = table.bonus + modifiers.payoutBonus + (면 H ? headsPayoutBonus : 면 T ? tailsBonus : 0)`. E 면은 `payoutBonus` 만. 해당 효과가 없으면 소멸. 다단 `damage` 는 모든 타의 base 에 같은 `n` 이 쓰인다.
- 콜 적중: payout 의 **모든** `damage|block|heal` 에 `callPct`. 트립 배수 `mult` 는 payout `damage` 에만.
- 트리거·소모품·적 효과는 보너스·콜·트립 배수 없음(`ctx.coin == null`).

### 8.8 비전
`vision{triggers}` → `player.visions` 에서 `(id, face)` 가 같으면 `stacks += 1`(정의·up 은 처음 것 유지), 아니면 `{id, face, up: 그 면 강화 0|1, stacks:1}` 추가. 실행 시 트리거 정의 = `content.coinView({id, up:{H:up,T:up}}).faces[face].instant[0].triggers`(기본 가장자리 E 면이면 H·T 각각 등록). 트리거 효과의 `n` 에 stacks 곱. 전투 종료 소거. 이벤트 `vision{id, face, stacks}`.

### 8.9 배드 트립(RULES §8.4)
- 판정: 이번 토스로 trip 이 **실제로 증가**했고(`tripAfter > tripBefore`) `bustChance(trip, 유효 safe) > 0` 일 때만 `rng.bust` 1회(E19, E23, E24). `bustCheck{inst, trip, safe, pBust, r, bust}`.
- 버스트: `beforeBust`(유물 → 비전 → 종족). `cancelBust` → `bustCancelled{by}`, `trip = 유효 safe`, 테이블 유지, 이하 생략(E26). `keepTable` → 테이블 payout 을 `ctx.coin.half = true` 로 정산(첫 수치 보너스까지 더한 base 를 `floor(base/2)` 한 뒤 콜·트립 배수 평소대로, E72) → `bust{lost, insts, selfDamage, kept}` → 테이블 전부 버림/소멸/제거(`coinMoved{reason:'bust'}`) → 자해 `bustDamagePct>0` 이면 `loseHp(max(1, floor(lost×bustDamagePct/100)))`(방어 무시, `damage{kind:'bust'}`, E25) → `trip=0` → `busts+1` → `dazedOnBust>0` 이면 dazed 부여(E27) → `afterBust` 트리거(비전 → 유물 → 종족) → 적 `playerBust`.
- `once:true` 는 전투당 1회(보험 두 번째 버스트는 발생).

### 8.10 manual 유물·되감기
`useRelic{relicId}`: `manual.effects` 를 stage M 으로(`source.kind:'manual'`, allowChoice). `relicUses[id] += 1`, `relicUsed{id, uses}`. `rewindTurn`: `state.rewind` 로 되돌리되 `rng`, `relicUses`, `rewind` 는 현재 값 유지(E74). 이벤트 `rewind{turn}`. `rewind == null` 이면 `fizzle{op:'rewindTurn', reason:'noTarget'}`.

### 8.11 트리거 순서·깊이
- 소유자 순서: 기본 비전 → 유물 → 종족(`beforeBust` 만 유물 → 비전 → 종족). 비전 등록 순, 유물 `relics` 순(봉인 제외), 종족 `triggers` 순. 적 트리거는 적 index 순.
- filter: `face`, `pushed`, `called`, `hit`, `tag`(코인 태그 포함), `min`(streak ≥ min) — AND.
- `once`(전투당), `oncePerTurn`, `perTurn:n` 카운트는 필터 통과 시 증가.
- 트리거 효과 해결 중 생긴 트리거는 FIFO 큐 → 현재 효과 목록 뒤에 처리. 깊이 `MAX_TRIGGER_DEPTH` 초과 → 무시 + `triggerDepth{on}`. 승패가 나면 큐 폐기.
- 각 트리거 효과 직전 `trigger{owner, source:'vision'|'relic'|'species'|'enemy', id, on}`.

### 8.12 이벤트 로그 — 전체 표(클라이언트 연출은 이것만으로 한다)
모든 이벤트는 `{t, ...필드}`. 개체 ID 는 `"player"` 또는 적 instId. 표의 필드는 **항상 존재**(해당 없으면 null). **새 이벤트는 이 표를 먼저 갱신한다.**
| t | 필드 | 시점 |
|---|---|---|
| `battleStart` | `kind`, `player:{hp,maxHp}`, `enemies:[{instId,id,slot,hp,maxHp}]` | createBattle 첫 이벤트 |
| `turnStart` | `side:'player'\|'enemy'`, `turn`, `instId` | |
| `turnEnd` | `side`, `turn` | |
| `shuffle` | `count`, `initial` | |
| `draw` | `inst`, `id` | 1장마다 |
| `drawStop` | `reason:'handFull'\|'empty'`, `remaining` | |
| **`toss`** | `inst`, `id`, `handIndex`, `tableIndex`, `order`, `mode:'mojo'\|'push'`, `cost`, `called`, `target`, `face`, `pH`, `pE`, `r1`, `r2`, `hexUsed`, `edge`, `hit`, `miss`, `luckBefore`, `luckAfter`, `tripBefore`, `tripAfter`, `tripGain`, `safe`, `streakAt`, `bonus`, `foresight`, `bustRisk`(이 토스로 판정이 일어나는지 = `tripAfter>tripBefore && bustChance>0`) | §3.3, 면·콜·트립·스트릭 확정 직후 |
| `bustCheck` | `inst`, `trip`, `safe`, `pBust`, `r`, `bust` | 판정 시 |
| `bust` | `lost`, `insts`, `selfDamage`, `kept` | |
| `bustCancelled` | `by` | |
| `streak` | `inst`, `streakAt`, `bonus`, `draw`, `mojo`, `calls` | streakAt ≥ 2 |
| `flip` | `inst`, `from`, `to` | |
| `retoss` | `inst`, `from`, `face`, `pH`, `pE`, `r1`, `r2` | |
| `clone` | `inst`, `from`, `face`, `tableIndex` | |
| `vision` | `id`, `face`, `stacks` | |
| `fizzle` | `op`, `reason:'noTarget'\|'noOptions'\|'tableFull'\|'miss'\|'selfOnly'` | |
| `mojo` / `luck` / `trip` / `calls` / `foresight` | `value`, `delta` | 값 변화(0 변화 생략) |
| (`trip` 추가 필드) | `cause:'chill'` | [FX9] RULES §3.3-7a: 이번 토스로 얻은 냉정이 그 토스의 트립 가산을 되돌릴 때만. 그 밖의 trip 이벤트엔 없음 |
| `consume` | `src`, `amount` | |
| `cashoutStart` | `trip`, `hype`, `mult`, `coins` | |
| `payout` | `inst`, `id`, `face`, `miss`, `hit`, `mult` | 코인 하나 정산 시작 |
| `cashoutEnd` | — | |
| `damage` | `source`, `target`, `amount`, `blocked`, `hpLoss`, `hp`, `kind:'attack'\|'nonAttack'\|'spikes'\|'melt'\|'loseHp'\|'bust'`, `hit`, `hits`, `inst` | 1타마다(`amount` = 흡수 전) |
| `block` | `target`, `delta`, `value`, `inst` | |
| `blockReset` | `target`, `from`, `to` | |
| `heal` | `target`, `amount`, `hp`, `inst` | 실제 회복 > 0 |
| `maxHp` | `target`, `delta`, `maxHp`, `hp` | |
| `status` | `target`, `status`, `delta`, `value` | value 0 = 제거 |
| `statusBlocked` | `target`, `status`, `reason:'immune'\|'vibeShield'` | |
| `coinMoved` | `inst`, `id`, `from`, `to`, `reason` | `from/to ∈ hand, draw, discard, vanish, table, gone`; `reason ∈ cashout, bust, endTurn, discard, vanish, temp` |
| `coinAdded` | `inst`, `id`, `to`, `temp` | |
| `choiceRequest` | `kind`, `options` | |
| `choiceMade` | `kind`, `inst` | |
| `choiceSkipped` | `kind` | `choose{skip:true}` |
| `trigger` | `owner`, `source`, `id`, `on` | |
| `triggerDepth` | `on` | |
| `itemUsed` / `itemGained` / `itemLost` | `slot`, `id` | |
| `relicUsed` | `id`, `uses` | |
| `relicSealed` | `id` | |
| `rewind` | `turn` | |
| `intent` | `instId`, `move`, `view`, `reason:'init'\|'next'\|'phase'\|'react'\|'summon'` | |
| `enemyMove` | `instId`, `move`, `name` | |
| `stunned` | `instId` | |
| `phase` | `instId`, `phase`, `phaseId` | |
| `summon` | `instId`, `id`, `slot`, `hp`, `maxHp` | |
| `summonFailed` | `id`, `reason:'full'` | E57 |
| `death` | `target`, `id` | |
| `gold` | `delta` | |
| `ignored` | `op` | |
| `rejected` | `action`, `code:'BAD_ACTION'`, `reason` | |
| `victory` / `defeat` | `turn` | |

**예 — 손 `[k1 BAS_jab]`, 모조 3, trip 0, 행운 0, 콜 H, r1=40, r2=12 → H:**
```json
[
 {"t":"toss","inst":"k1","id":"BAS_jab","handIndex":0,"tableIndex":0,"order":1,"mode":"mojo","cost":1,"called":"H","target":"e0",
  "face":"H","pH":50,"pE":2,"r1":40,"r2":12,"hexUsed":false,"edge":false,"hit":true,"miss":false,"luckBefore":0,"luckAfter":5,
  "tripBefore":0,"tripAfter":1,"tripGain":1,"safe":4,"streakAt":1,"bonus":0,"foresight":0,"bustRisk":false},
 {"t":"mojo","value":2,"delta":-1},
 {"t":"calls","value":0,"delta":-1},
 {"t":"luck","value":5,"delta":5},
 {"t":"trip","value":1,"delta":1}
]
```

### 8.13 `IntentView`
```json
{ "icon":"attack", "secondary":"vibe", "damage":7, "times":3, "total":21, "hidden":false, "vibe":true }
```
`icon ∈ attack, defend, buff, debuff, vibe, summon, unknown, stun`. 기절이면 `{icon:'stun', secondary:null, damage:null, times:null, total:null, hidden:false, vibe:false}`. hidden 행동은 `unknown`(수치 null, `vibe` 는 `modifiers.vibeReveal` 이 참일 때만 실제 값, 아니면 false). `damage` = 첫 damage 1타 예측(§7.1 예측식: 적 힘·약화·플레이어 취약·`damageTakenFlat`·`bossDmgPct`, 방어 미차감 — GDD §14 인수 기준 14), `times`, `total` = 모든 damage 합.

### 8.14 `BattleResult`
```json
{ "outcome":"victory", "kind":"normal", "hp":52, "maxHp":70, "turns":3, "goldDelta":0, "items":["ITM_trip_candy",null,null],
  "pouchAdds":[], "killed":[{"id":"EN_slime_slot","kind":"normal"}], "stats":{ "tosses":9 },
  "rng":{ "toss":1, "bust":2, "combat":3 }, "oneTurnBoss":false, "fullHpBoss":false }
```
패배도 채운다(`outcome:"defeat"`, `hp:0`). `stats` = `state.stats` 사본. `oneTurnBoss` = kind boss 승리 ∧ `turns == 1`; `fullHpBoss` = kind boss 승리 ∧ `hp == maxHp`.

### 8.15 불변 조건(테스트 대상)
1. **코인 보존**: `hand ∪ drawPile ∪ discardPile ∪ vanishPile ∪ table` 의 inst 집합 = 주머니 inst ∪ 생성된 temp inst − 제거된 temp inst. 중복 없음.
2. `hand.length ≤ HAND_MAX + handMax`, `table.length ≤ TABLE_MAX + tableMax`, `0 ≤ trip ≤ 12`, `−60 ≤ luck ≤ 60`, `0 ≤ hp ≤ maxHp`, `block ≥ 0`, `mojo ≥ 0`, `callsLeft ≥ 0`, `foresight ≥ 0`, 상태값 ∈ `STATUS_RANGE`, 값 0 인 상태 키 없음.
3. 생존 적 ≤ `ENEMY_MAX`, 생존 적 slot 서로 다름.
4. `phase === "over"` ⇔ `outcome !== null` ⇔ `result !== null`. over 이후 모든 행동 `battleOver`.
5. `pending !== null` 이면 `choose` 외 행동은 `pendingChoice`.
6. 테이블 코인 `streakAt` 은 마지막 평가 시점의 `toss.streakAt` 값(플립된 코인 뒤쪽은 재평가하지 않음, E71).
7. JSON 왕복 후 같은 행동열 → 같은 상태·이벤트(E60).

### 8.16 난수 소비 순서
- `rng.toss`: 토스마다 `rollFace`(0~2), 리토스마다 0~2. 그 외 금지.
- `rng.bust`: `bustCheck` 당 1(pBust>0 일 때만).
- `rng.combat`: 초기 셔플(n−1) → 첫 의도(weighted 적마다 1) → 이후 **발생 순서대로** 리셔플·`randomEnemy`·무작위 discard/vanish/choose·`addCoin to:draw` 위치·트리거 `item` pick·weighted 의도·소환.

---

## 9. `pouch.js` — 코인 주머니

**목적**: 런 주머니(코인 인스턴스 집합) 조작·통계. **의존**: constants. 모든 함수 순수(입력 불변).

`PouchState`(DATA_SCHEMA §11.1 `pouch`):
```json
{ "cards": [ {"inst":"k1","id":"BAS_jab","up":{"H":0,"T":0},"merged":false},
             {"inst":"k7","id":"GLM_star_chart","up":{"H":1,"T":0},"merged":false,"swapped":true},
             {"inst":"k9","id":"BAS_shell","up":{"H":0,"T":0},"merged":false,"faceFrom":{"T":"COM_bubble_shield"}} ],
  "nextInst": 11 }
```
`CoinInst = { inst, id, up:{H:0|1, T:0|1}, merged }` + 선택 키 `swapped:true`(있을 때만), `faceFrom:{H?:id, T?:id}`(비어 있으면 키 없음). 순서 = 획득 순.

| 함수 | 정의 | throw |
|---|---|---|
| `createStartingPouch(content, speciesId) → PouchState` | `species.pouch` 항목 순서대로 `count` 번 펼쳐 `k1…`. `nextInst = 장수 + 1` | `UNKNOWN_ID` |
| `addCoin(content, pouch, id, { up = {H:0,T:0}, merged = false } = {}) → { pouch, inst }` | 끝에 `"k"+nextInst`. curse 는 up 무시(0) | `UNKNOWN_ID` |
| `removeCoin(pouch, inst) → PouchState` | | `NOT_IN_POUCH` |
| `upgradeFace(content, pouch, inst, face) → PouchState` | `up[face] = 1` | `NOT_IN_POUCH`, `BAD_ARG`(face ∉ H,T), `ALREADY_UPGRADED`, `NOT_UPGRADABLE`(curse 또는 `coin.up[face]` 없음) |
| `upgradableFaces(content, pouch) → [{ inst, face }]` | 주머니 순, 코인마다 H 다음 T. 양면 강화 코인은 없음(E64) | |
| `mergeCandidates(content, pouch) → [{ id, insts }]` | merged 아님 ∧ curse 아님 인 인스턴스가 2장 이상인 ID, 첫 등장 순, insts 주머니 순 | |
| `mergeCoins(content, pouch, a, b) → PouchState` | 같은 ID 두 인스턴스 → **주머니에서 앞선 쪽**을 남기고 `merged:true, up:{H:1,T:1}`, 다른 쪽 제거(E65) | `NOT_IN_POUCH`, `SAME_INST`, `NOT_SAME_ID`, `ALREADY_MERGED`, `NOT_UPGRADABLE`(curse) |
| `swapFaces(pouch, inst) → PouchState` | `swapped` 토글(false 가 되면 키 삭제) | `NOT_IN_POUCH` |
| `transformCoin(content, pouch, inst, newId) → PouchState` | 같은 inst 유지, `id = newId`, up/merged/swapped/faceFrom 초기화 | `NOT_IN_POUCH`, `UNKNOWN_ID` |
| `reforgeFace(content, pouch, inst, face, sourceId) → PouchState` | `faceFrom[face] = sourceId`(sourceId == inst.id 면 그 키 삭제). up 유지 | `NOT_IN_POUCH`, `BAD_ARG`, `UNKNOWN_ID` |
| `transformCandidates(content, coinId, { speciesId = null, unlockedCoins = [], rarity = null } = {}) → string[]` | `rarity` 지정이면 그 희귀도, 아니면 coinId 의 희귀도(basic → common). 후보 = `content.rewardCoinPool({speciesId, unlockedCoins})[r]` − coinId. curse 코인은 `[]` | |
| `countById(pouch, id) → int` | | |
| `removeCost(removals, K?) → int` | `REMOVE_BASE + REMOVE_STEP × removals`(0→60, 1→80 — E66) | |
| `pouchStats(content, pouch) → PouchStats` | 아래 | |

```json
{ "size":10, "byRarity":{"basic":6,"curse":0,"common":4,"uncommon":0,"rare":0},
  "byTag":{"strike":3,"guard":2,"luck":5,"trick":0,"combo":0,"trip":0,"vision":0,"edge":0},
  "upgradedFaces":1, "merged":0, "curses":0, "avgCost":0.6, "avgHeads":54, "edgeCoins":0 }
```
`avgCost` = `Math.round(평균×100)/100`(0장이면 0), `avgHeads` = 정수 `floor(Σheads/size)`, `edgeCoins` = CoinView `edgeFx` 인 코인 수. CoinView 기준(merged·up 반영).

---

## 10. `runmap.js` — 막 노드 맵 생성

**목적**: GDD §6.1 맵 생성(시드 결정론). **의존**: constants, rng.

| 함수 | 정의 |
|---|---|
| `generateMap(content, { act, rngState, extraElite = false, seenEvents = [], seenElites = [], flags = [] }) → { map, rngState }` | 아래 알고리즘. 반환 `rngState` = 사용 후 map 스트림 상태 |
| `getNode(map, id) → Node` | 없으면 throw `UNKNOWN_ID` |
| `reachable(map, fromId \| null) → string[]` | null → `map.start`, 아니면 그 노드 `next` |

`RunMap`(DATA_SCHEMA §9):
```json
{ "act":1, "rows":10, "start":["r1c0","r1c1","r1c2"], "bossId":"BOSS_slime_croupier",
  "nodes":[
    {"id":"r1c0","row":1,"col":0,"type":"combat","next":["r2c0","r2c1"],"encounter":["EN_slime_slot"],"event":null,"visited":false},
    {"id":"r2c1","row":2,"col":1,"type":"event","next":["r3c1"],"encounter":null,"event":"EV_street_flipper","visited":false},
    {"id":"boss","row":10,"col":1,"type":"boss","next":[],"encounter":["BOSS_slime_croupier"],"event":null,"visited":false}
  ] }
```
`rows = act.rows`(보스 층 포함). `nodes` 는 (row, col) 오름차순, 보스 마지막. `next` 는 col 오름차순·중복 없음.

**알고리즘(rng.map, 소비 순서 고정)** — 막 1~3:
1. **경로**: `p = 0,1,2` 순, `col = p`(1층). `row = 2 … rows−1`: `do { d = rng.int(−1,1) } while (col+d ∉ [0, MAP_COLS−1])`; `col += d`. 지나간 칸이 노드, 연속 칸이 간선. `rows−1` 층 모든 노드 → `boss`. 1층 노드 = `start`.
2. **타입**: 층 1…rows−1 오름차순, 층 안 col 오름차순, `k` = 그 층 노드 수, 템플릿 = `act.rowTemplates[row−1]`:
   | 템플릿 | 규칙(rng 호출) | 전투 풀 |
   |---|---|---|
   | `combatWeak` | 전부 combat(호출 없음) | weak |
   | `combatWeakOrEvent` | 각 노드 `rng.pct() < 40` → event, 아니면 combat | weak |
   | `shopGuaranteed` | `s = rng.int(0,k−1)` → shop; 나머지 각 `rng.pick(["combat","event"])` | strong |
   | `eliteGuaranteed` | `e = rng.int(0,k−1)` → elite; 나머지 combat(호출 없음) | strong |
   | `restGuaranteed` | `r = rng.int(0,k−1)` → rest; `extraElite && k ≥ 2` 이면 `b = rng.int(0,k−2)` → r 을 뺀 나머지 중 b번째 → elite; 나머지 각 `rng.pick(["combat","event"])` | strong |
   | `combatStrongOrEvent` | 각 `rng.pick(["combat","event"])` | strong |
   | `shopOrRestOnly` | k=1 → rest(호출 없음). k≥2 → `a = rng.int(0,k−1)` rest, `b = rng.int(0,k−2)` 나머지 중 b번째 shop, 나머지 각 `rng.pick(["rest","shop"])` | — |
   | `rest` / `elite` | 전부 그 타입(호출 없음) | strong |
3. **내용**: (row, col) 순으로 — combat → `encounter = rng.pick(enc[pool])`; elite → 이번 맵·`seenElites` 에서 안 쓴 조합(`ids.join(",")`) 중 `rng.pick`, 없으면 전체에서; event → `content.listEvents({act})` 중 이번 맵·`seenEvents` 에 없는 ID 를 `rng.pick`, 없으면 그 노드를 combat(그 층 풀)으로 바꾸고 `rng.pick(enc[pool])`; rest/shop → 없음.
4. **보스**: `bossId = rng.pick(enc.boss)`(후보 1개여도 1회 소비). 노드 `boss`(row = rows, col 1), `encounter = [bossId]`(대표 ID — 전투가 party 로 펼침).

**최종막(act 4)**: 경로 rng 없음. 단일 열 `col 1`: `r1c1`(템플릿[0]), `r2c1`(템플릿[1]) → `boss`. 3단계 내용(정예 pick) → 4단계 보스 pick. `flags` 에 `skip_final_elite` 가 있으면 `r2c1` 을 만들지 않고 `r1c1.next = ["boss"]`(rows 는 그대로 3).

**불변 조건(테스트)**: 층 수, 층당 1~3 노드, 간선은 인접 층·|Δcol| ≤ 1, 보스 외 모든 노드 `next ≥ 1`, 2층 이상 모든 노드는 들어오는 간선 ≥ 1, 템플릿 보장(1층 전부 combat, shopGuaranteed 층 shop ≥ 1, eliteGuaranteed 층 elite ≥ 1, restGuaranteed 층 rest ≥ 1, shopOrRestOnly 층은 rest/shop 만이고 k≥2 면 각 ≥1), 이벤트 ID 중복 없음·`seenEvents` 와 교집합 없음, 같은 입력 → 깊은 비교 동일.

---

## 11. `run.js` — 런 상태 머신

**목적**: 맵 이동 → 전투 → 보상 → 휴식/상점/이벤트 → 보스 → 막 전환 → 종료·점수, 스냅샷(이어하기). 런 상태 = 스냅샷 그 자체(JSON). **의존**: constants, rng, battle, pouch, runmap, events, score.

### 11.1 공개 함수
| 함수 | 설명 |
|---|---|
| `createRun(content, { seed, speciesId, dose = 0, daily = null, unlocks = { coins: [], relics: [] } }) → { run, events }` | `seed` = uint32 정수 또는 10진 문자열(`String` 으로 저장). `speciesId` 없음 → `UNKNOWN_ID`, `dose ∉ [0,10]` 정수 → `BAD_ARG`. 절차: `rng = createStreams(seed)` → 도즈 효과(§11.6) → `relics = [species.relic]` → `modifiers = content.modifiersFor({speciesId, relics, dose})` → `hp = maxHp = species.maxHp + modifiers.maxHp` → `gold = startGold` → `pouch = createStartingPouch` + 도즈 `startCurses` 각각 `addCoin` → 시작 유물 `pickup` 트리거(§12 런 문맥) → `items = null × (ITEM_SLOTS + itemSlots)` → `map = generateMap(act 1, rng.map, extraElite)` → `screen:"map"`. |
| `dispatchRun(content, run, action) → { run, events, battleEvents }` | 입력 불변. 거부 → 같은 참조 + `events:[{t:'rejected', action:<type>, code:'BAD_ACTION', reason, detail}]`, `battleEvents:[]`(`detail` = 전투 거부 reason 또는 null). `battleEvents` = 이번 행동으로 생긴 전투 이벤트(§8.12, 전투 시작 시 `createBattle` 이벤트 포함). |
| `legalRunActions(content, run) → Action[]` | 현재 화면에서 가능한 행동(전투 중이면 `{type:'battle', action}` 로 감싼 `legalActions`; pending 이면 `choose` 후보) |
| `summarizeRun(content, run) → RunSummary` | §11.8. 진행 중에도 호출 가능 |
| `doseEffects(content, dose) → DoseEffects` | §11.6 |
| `gainRelic(content, run, relicId) → { run, events }` | 이미 있으면 그대로. 추가 → 수정자 재계산 → `maxHp` 수정자 변화분 반영(양수면 hp 도 +, 음수면 `hp = min(hp, maxHp)`, maxHp ≥ 1) → `itemSlots` 변화 반영(늘면 null 추가, 줄면 뒤에서 잘라냄) → `pickup` 트리거 |
| `serializeRun(run) → string` / `restoreRun(content, data) → RunState` | `data` = 문자열 또는 객체. `v !== RUN_VERSION`·필수 키 누락·모양 오류 → throw `BAD_STATE`; 콘텐츠에 없는 ID → `UNKNOWN_ID`; 저장된 `modifiers` 가 재계산값(`modifiersFor({speciesId, relics, dose, extra: runMods})`)과 다르면 `BAD_STATE`. |
| `validateRunSnapshot(content, data) → { ok, errors }` | 위 검사를 throw 없이 |
| `runVar(run, name) → number` | §12.2 (events.js 재수출) |

### 11.2 `RunState`(DATA_SCHEMA §11.1 + 계약 확장)
```json
{
  "v": 1, "seed": "12345", "daily": null, "speciesId": "SP_glim", "dose": 0,
  "rng": { "map":1, "combat":2, "toss":3, "bust":4, "rewards":5, "shop":6, "events":7 },
  "act": 1, "map": { "act":1, "rows":10, "start":[], "bossId":"BOSS_slime_croupier", "nodes":[] }, "nodeId": null, "visitedNodes": [],
  "hp": 70, "maxHp": 70, "gold": 99,
  "pouch": { "cards": [], "nextInst": 11 },
  "relics": ["REL_lucky_antenna"], "relicUses": {},
  "items": [null, null, null],
  "modifiers": { "luckBase": 10, "...": "MODIFIER_DEFAULTS 전 키" }, "runMods": [],
  "removals": 0, "flags": [], "seenEvents": [], "seenElites": [],
  "unlocks": { "coins": [], "relics": [] },
  "nextCombat": { "playerStatus": {}, "foresight": 0 },
  "screen": "map",
  "battle": null, "reward": null, "shop": null, "rest": null, "event": null, "pending": null,
  "stats": { "floors":0, "kills":0, "elites":0, "bosses":0, "actsCleared":0, "tosses":0, "heads":0, "tails":0, "edges":0,
             "busts":0, "maxStreak":0, "maxTrip":0, "calls":0, "callHits":0, "maxCallStreak":0, "maxLuck":0, "minLuck":0,
             "maxCashoutTrip":0, "allHeads5":0, "allTails5":0, "merges":0, "oneTurnBoss":0, "fullHpBoss":0, "timeMs":0 },
  "outcome": null,
  "x": {}
}
```
- `rng`: 7 스트림. 전투 중에는 `battle.rng` 가 toss/bust/combat 의 정본이고 **전투 행동마다** `run.rng` 에 복사한다(RULES §14).
- `runMods`: 이벤트 `modifier{key,n}` 누적 `[{key, n}]` — `modifiers` 재계산용. `relicUses` 는 DATA_SCHEMA 호환용으로 항상 `{}`(전투당 리셋은 battle).
- `unlocks`: 런 시작 시 계정 해금 코인·유물(보상 풀 결정).
- `nextCombat`: 다음 전투 시작 시 적용 후 비움(이벤트 `nextCombat`·런 문맥 `foresee`).
- 불변식: `battle != null ⇔ screen == "battle"`, `reward != null ⇔ screen == "reward"`, `shop != null ⇔ screen == "shop"`, `event != null ⇔ screen == "event"`, `rest != null ⇔ screen == "rest"`, `outcome != null ⇔ screen == "over"`, `gold ≥ 0`, `0 ≤ hp ≤ maxHp`, `hp == 0 ⇒ outcome == "defeat"`, `items.length == ITEM_SLOTS + modifiers.itemSlots`, pending 은 전투 중에 없다(`screen=="battle" ⇒ pending == null`).

### 11.3 행동
| type | 화면 | 필드 | 효과 |
|---|---|---|---|
| `selectNode` | map | `node` | `reachable(map, nodeId)` 에 있어야 함(`badNode`). `nodeId = node`, `visitedNodes` 추가, 노드 `visited:true`, `stats.floors += 1`, `nodeEntered`. combat/elite/boss → 전투(§11.4); rest → `rest = {}`, screen rest; shop → 상점 생성(§11.5) + 유물 `shop` 트리거; event → `seenEvents` 추가, `event = {id, chosen:null, result:null, success:null, toss:null}`, screen event |
| `battle` | battle | `action`(§8.4) | 위임. 거부 → 런 거부 `battleRejected`(detail = 전투 reason). 매번 `rng.{toss,bust,combat} = battle.rng`. 승리 → 정산 → 보상(§11.5) → screen reward. 패배 → `hp=0`, `outcome="defeat"`, screen over |
| `takeCoin` | reward | `index` | `addCoin` → `reward.taken.coins = true` |
| `skipCoins` | reward | — | `gold += SKIP_GOLD + skipGoldBonus`, `taken.coins = true` |
| `takeItem` | reward | — | 첫 빈 슬롯에. 빈 슬롯 없으면 pending `itemReplace` |
| `takeRelic` | reward | `index` | 보스 유물 선택 → `gainRelic`, `taken.relic = true` |
| `proceed` | reward / event(결과 후) | — | reward: 보스 보상이면 막 전환(§11.7), 아니면 screen map. 남은 선택은 버린다. event: `result != null` 일 때 → map |
| `restHeal` | rest | — | 유물 `rest` 트리거 → `heal = floor((maxHp × restHealPct + 99)/100) + restHealBonus` → map |
| `restUpgrade` | rest | `inst`, `face` | `rest` 트리거 → `upgradeFace`(불가 → `notUpgradable`) → map |
| `restMerge` | rest | `a`, `b` | `rest` 트리거 → `mergeCoins`(불가 → `notMergeable`) → `stats.merges += 1` → map |
| `buyCoin` / `buyRelic` / `buyItem` | shop | `index` | 가격 ≤ gold(`notEnoughGold`), 미판매(`soldOut`). 코인 → addCoin / 유물 → gainRelic / 소모품 → 빈 슬롯 필요(`itemSlotsFull`). `sold:true`. 특수 상점 `single:true` 면 첫 구매 후 상점 닫힘. 일반 상점은 screen map, **이벤트에서 연 상점은 이벤트 종료창**(아래 `run.x.eventShop`) |
| `buyRemove` | shop | `inst` | `!removeUsed`(`removeUsed`), `removeCost ≤ gold` → 제거, `removals += 1`, `removeUsed = true`, `removeCost` 갱신 |
| `buyUpgrade` | shop | `inst`, `face` | `services.upgrade` 골드 → upgradeFace |
| `buyMerge` | shop | `a`, `b` | `services.merge` → mergeCoins, `merges += 1` |
| `buyReforge` | shop | `inst`, `face` | `services.reforge` → 후보 `transformCandidates`(curse → `notReforgeable`) 중 `rng.shop.pick` → `reforgeFace` |
| `leaveShop` | shop | — | screen map(이벤트 상점은 종료창 `event`, `shopLeaveText`) |
| `eventChoice` | event(`chosen == null`) | `index` | §12 |
| `choose` | (pending) | kind 별 필드(§11.9) | pending 해소 후 남은 효과 계속 |
| `discardItem` | battle·over 제외 | `slot` | `items[slot] = null` |
| `time` | over 제외 | `ms`(정수 ≥ 0) | `stats.timeMs += ms`. 이벤트 없음. pending 중에도 허용 |
| `abandon` | over 제외 | — | `outcome="defeat"`, screen over |
거부 `reason`(`code:'BAD_ACTION'`): `runOver`, `wrongScreen`, `pendingChoice`, `noPending`, `badNode`, `badIndex`, `alreadyTaken`, `notEnoughGold`, `soldOut`, `removeUsed`, `notInPouch`, `notUpgradable`, `notMergeable`, `notReforgeable`, `itemSlotsFull`, `requireFailed`, `battleRejected`, `badArg`, `unknownAction`.

### 11.4 전투 시작·정산
- 시작: `createBattle(content, { rng:{toss,bust,combat}, kind, speciesId, player:{hp,maxHp}, pouch: pouch.cards, enemies: node.encounter, relics, items, modifiers: run.modifiers, enemyScale: doseEffects 에서, playerStatus: nextCombat.playerStatus(+foresight 는 extraModifiers `startForesight`), flags })` → `nextCombat` 비움 → screen battle, 이벤트 `battleStarted{kind, encounter}`. 노드 kind: combat→normal, elite→elite, boss→boss, 이벤트 전투→event.
- 승리 정산: `hp = max(1, result.hp)`, `maxHp`, `gold = max(0, gold + goldDelta)`, `items = result.items`, `pouchAdds` 각각 `addCoin`, 통계 합산(카운트는 합, `max*` 는 최댓값, `minLuck` 은 최솟값), `kills += killed 중 kind normal`(소환 포함), 정예 전투 `elites += 1`, 보스 `bosses += 1`·`actsCleared = act`, `oneTurnBoss/fullHpBoss` 참이면 +1, `seenElites` 에 정예 조합 키 추가, `battle = null`, `battleEnded{outcome}`.
- 패배: `hp = 0`, 통계 합산, `outcome = "defeat"`, `battle = null`, screen over, `runEnded{outcome, summary}`.
- 최종 보스(act 4 boss) 승리: 보상 없이 `outcome = "victory"`, screen over, `runEnded`.

### 11.5 보상·상점 생성
**보상(rng.rewards, 순서: 골드 → 코인 → 소모품 → 유물)**:
1. 골드: normal/elite/boss → `g = rng.int(GOLD[kind])`, `g = floor(g × (100 + goldBonusPct)/100)`, 즉시 `gold += g`. 이벤트 전투 → `rewards.gold`(정수, 호출 없음).
2. 코인: (이벤트 전투는 `rewards.coinChoice` 가 참일 때만) 선택지 수 `3 + rewardChoices`. 가중치 = `RARITY_WEIGHTS[kind]`(event → normal) + `rarityDelta`(음수 0). 선택지마다 ① `rng.weighted([common, uncommon, rare])` ② 후보 = `rewardCoinPool[희귀도]` − 이번 보상에 이미 있음 − `countById ≥ 3`(E63) ③ 비면 rare → uncommon → common 순 대체 ④ `rng.pick`. 전부 비면 중단(선택지 감소).
3. 소모품: normal/elite → `rng.pct() < ITEM_DROP_PCT[kind]` 이면 `rng.pick(전체 소모품 ID)`. boss → 없음(호출 없음). 이벤트 → `rewards.item` 참이면 pick(확률 호출 없음).
4. 유물: elite(또는 이벤트 `rewards.relic:"common"`) → `relicPool(common)` − 보유 중 `rng.pick` → **자동 획득**(`relicAuto:true`), 없으면 골드 `RELIC_FALLBACK_GOLD`. boss(또는 `"boss"`) → `relicPool(boss)` − 보유에서 겹치지 않게 `rng.pick` 최대 3(선택지), 하나도 없으면 골드 50.
```json
{ "kind":"elite", "gold":31, "coins":["COM_streak_hammer","UNC_mirror","GLM_star_chart"], "item":"ITM_trip_candy",
  "relics":["REL_insurance"], "relicAuto":true, "taken":{ "coins":false, "item":false, "relic":true } }
```
`taken.coins` 초기값 = `coins.length == 0`, `taken.item` = `item == null`, `taken.relic` = `relics.length == 0 || relicAuto`.

**상점(rng.shop, 노드 진입 시 1회)**: 가격 공식 `price(base) = floor((base × (90 + rng.int(0,20)) + 50) / 100)` 후 할인 `max(1, floor(price × (100 − shopDiscountPct)/100))`(음수 할인 = 할증).
1. 코인 슬롯 `[common×3, uncommon×1, rare×1]`(`SHOP.coins`): 슬롯마다 후보 = `rewardCoinPool[희귀도]` − 상점에 이미 있음; 비면 생략. `id = rng.pick` → 가격(`coinPrice`).
2. 유물 `[common, boss]`: 후보 = `relicPool(kind)` − 보유. `rng.pick` → 가격(`relicPrice`).
3. 소모품 `SHOP.items` 개: 서로 다른 ID `rng.pick` → 가격(`item.price`).
4. 서비스(할인 없음): `removeCost = removeCost(removals)`, `services = {upgrade, merge, reforge}`(SHOP.service).
```json
{ "coins":[{"id":"COM_streak_hammer","price":47,"sold":false}], "relics":[{"id":"REL_insurance","price":133,"sold":false}],
  "items":[{"id":"ITM_trip_candy","price":41,"sold":false}], "removeCost":60, "removeUsed":false,
  "services":{"upgrade":75,"merge":50,"reforge":45}, "single":false }
```

### 11.6 도즈 `doseEffects(content, dose) → DoseEffects`
도즈 1..dose 를 누적: `modifiers` 는 `aggregateModifiers` 합, 수치 필드(`enemyHpPct, bossHpPct, bossDmgPct, startGold, restHealPct, edgeBase, enemyStrength, houseHp`)는 **그 필드를 정의한 가장 높은 n 의 값**, 불리언(`extraElite, sealRelic`)은 OR, `startCurse` 는 정의된 것 전부 목록.
```json
{ "modifiers": { "tripSafe": -1 }, "enemyHpPct":110, "bossHpPct":120, "bossDmgPct":110, "startGold":60, "extraElite":true,
  "restHealPct":20, "edgeBase":1, "startCurses":["CUR_bad_vibe"], "enemyStrength":1, "houseHp":400, "sealRelic":true }
```
기본(도즈 0): `enemyHpPct 100, bossHpPct 100, bossDmgPct 100, startGold START_GOLD, extraElite false, restHealPct REST_HEAL_PCT, edgeBase EDGE_BASE, startCurses [], enemyStrength 0, houseHp null, sealRelic false`. `edgeBase` 는 `modifiers.edgeBonus += edgeBase − EDGE_BASE` 로 반영(`content.modifiersFor` 가 처리). 전투 `enemyScale = {hpPct: enemyHpPct, bossHpPct, bossDmgPct, strength: enemyStrength, houseHp, sealRelic}`. 봉인: 하우스가 3단계에 진입할 때 `relics` 에서 **마지막(가장 최근) 비 starter 유물** 1개를 `sealed` 에 넣는다(트리거·manual 정지, 수정자는 유지).

### 11.7 막 전환
보스 보상 `proceed` → `act += 1`, `hp = min(maxHp, hp + floor((maxHp × ACT_HEAL_PCT + 99)/100))`, `map = generateMap(act, rng.map, extraElite, seenEvents, flags)`, `nodeId = null`, `visitedNodes = []`, screen map, 이벤트 `actStarted{act}`.

### 11.8 `RunSummary`
```json
{ "outcome":"victory", "victory":true, "speciesId":"SP_glim", "dose":2, "daily":null, "act":4, "floors":33,
  "hp":40, "maxHp":70, "gold":133, "timeSec":1800, "pouchSize":18, "relics":["REL_lucky_antenna"],
  "stats":{ "kills":40, "elites":7, "bosses":4, "actsCleared":4, "edges":3, "maxStreak":5, "busts":2, "...":"run.stats 전부",
            "victory":1, "pouchSize":18, "timeSec":1800, "dose":2, "doseWin":2 },
  "score":{ "total":0, "base":0, "mult":12, "parts":{} } }
```
`timeSec = floor(timeMs/1000)`, `doseWin = victory ? dose : −1`, `score = computeScore({kills, elites, bosses, floors, hp, gold, edges, maxStreak, victory, timeSec, dose})`.

### 11.9 런 pending(선택 대기)
| kind | 발생 | 모양 | `choose` 필드 |
|---|---|---|---|
| `coinChoice` | 이벤트 `coinChoice` | `{kind, coins:[id], skippable:true}` | `{index}` 또는 `{skip:true}` |
| `relicChoice` | 이벤트 `relic` 선택형(예약) | `{kind, relics:[id]}` | `{index}` / `{skip:true}` |
| `upgradeFace` | `upgradeFace{scope:"choose"}` | `{kind, options:[{inst,face}]}` | `{inst, face}` |
| `removeCoin` | `removeCoin{scope:"choose"}` | `{kind, options:[inst], remaining, sameId}` | `{inst}` |
| `merge` | `mergeCoin` | `{kind, options:[{id, insts}]}` | `{a, b}` |
| `transform` | `transformCoin{scope:"choose"}` | `{kind, options:[inst], rarity, face}` | `{inst}` |
| `swapFaces` | `swapFaces` | `{kind, options:[inst]}` | `{inst}` |
| `itemReplace` | 슬롯 가득일 때 소모품 획득 | `{kind, item}` | `{slot}`(그 슬롯을 교체) 또는 `{skip:true}`(새 소모품 버림) |
| `loseRelic` | `loseRelic{scope:"choose"}` | `{kind, options:[relicId], gold}` | `{relicId}` |
- 남은 효과는 `pending.rest`(불투명 배열)에 보관 → 해소 후 이어서 해결. 후보가 0 이면 pending 없이 건너뜀.
- 잘못된 선택 → `badArg`(옵션 밖) 거부.

### 11.10 런 이벤트 표
| t | 필드 |
|---|---|
| `nodeEntered` | `node`, `type` |
| `battleStarted` / `battleEnded` | `kind`, `encounter` / `outcome` |
| `gold` | `delta`, `gold` |
| `hp` | `delta`, `hp`, `maxHp` |
| `relicGained` / `relicLost` | `id` |
| `coinAdded` / `coinRemoved` | `inst`, `id` |
| `coinUpgraded` | `inst`, `id`, `face` |
| `coinMerged` | `inst`, `removed`, `id` |
| `coinTransformed` | `inst`, `from`, `to` |
| `coinReforged` | `inst`, `face`, `from` |
| `coinSwapped` | `inst`, `swapped` |
| `itemGained` / `itemDiscarded` | `slot`, `id` |
| `rewardReady` | `reward` |
| `shopOpened` | `shop` |
| `purchased` | `kind:'coin'\|'relic'\|'item'\|'remove'\|'upgrade'\|'merge'\|'reforge'`, `id`, `price` |
| `restDone` | `choice:'heal'\|'upgrade'\|'merge'`, `amount` |
| `eventStarted` | `id` |
| `eventResult` | `index`, `text`, `success`, `toss` |
| `choiceOpened` | `kind`, `pending` |
| `flagSet` | `flag` |
| `modifierAdded` | `key`, `n` |
| `actStarted` | `act` |
| `runEnded` | `outcome`, `summary` |
| `ignored` | `op` |
| `rejected` | `action`, `code`, `reason`, `detail` |

### 11.11 난수 소비
`rng.map`: generateMap 만. `rng.rewards`: 보상 생성(§11.5 순서)·이벤트 `relic`/`item`/`coinChoice` 후보. `rng.shop`: 상점 생성·리포지. `rng.events`: 이벤트 확률·`transformCoin`·`upgradeFace/removeCoin random`·`addCoin randomPool`·`loseRelic random`. 전투 스트림은 battle 만.

---

## 12. `events.js` — 이벤트·런 문맥 DSL

**목적**: 이벤트 선택지 조건·결과, **런 문맥(R) op 해석기**(이벤트·유물 `pickup/rest/shop` 트리거가 공유). **의존**: constants, rng, dsl(`evalCond`, `computeAmount`), pouch.

### 12.1 함수
| 함수 | 정의 |
|---|---|
| `eventView(content, run, eventId) → { id, name, art, text, choices: [{ label, enabled, chance }] }` | `enabled` = `require` 없음 ∨ `evalCond(require, runVar)`. `chance = {p: round(p×100), tossFx} \| null` |
| `runVar(run, name) → number` | `gold, hp, maxHp, pouchSize, act, dose, relicCount`, `pairs`(mergeCandidates 수), `curses`(curse 코인 수), `hasFlag:<f>`, `hasRelic:<id>`(1/0), 그 외 0 |
| `chooseEventOption(content, run, index) → { run, events, pending, combat, shop }` | `require` 거짓 → throw 하지 않고 `{run(같은 참조), events:[rejected requireFailed]}`. 효과 목록 = `choice.effects` 다음, `chance` 가 있으면 `r = rng.events.pct()`, `success = r < round(p×100)` → `chance.effects` 또는 `chance.else`. `event.toss = tossFx ? { p: round(p×100), r, face: success ? 'H' : 'T' } : null`(클라이언트 토스 연출 데이터 — `buildTossTimeline` 에 넣을 가짜 toss 이벤트로 변환 가능). 결과 문구 = chance 결과에 따라 `resultText`/`elseText`, 없으면 `choice.resultText`. 효과는 `applyRunEffects` 로. |
| `applyRunEffects(content, run, effects, { source }) → { run, events, pending, combat, shop }` | 아래 op 를 순서대로(`if/repeat` 펼침). `pending` 생기면 멈추고 `pending.rest` 에 남은 효과. `combat`(전투 요청 `{encounter, rewards, playerStatus}`)이나 `shop`(특수 상점 요청) 이 나오면 **그 뒤 효과는 버린다**. 패배(hp 0) 시 중단. |

### 12.2 런 문맥 op
| op | 처리 |
|---|---|
| `gold{n}` | `gold = max(0, gold+n)` |
| `heal{n}` / `loseHp{n}` | 회복(≤ maxHp) / 감소 — 0 이 되면 `outcome:"defeat"`, screen over, 중단 |
| `maxHp{n}` | `maxHp = max(1, maxHp+n)`, 양수면 hp 도 +n, 음수면 `hp = min(hp, maxHp)` |
| `addCoin{coin, n=1, up?}` | 주머니에 n 장(`to` 무시·"pouch"). `coin:"randomPool"` 이면 `weights`(기본 normal 가중치) 로 `rng.events.weighted` → 희귀도 → `rewardCoinPool` 에서 `rng.events.pick`(확장) |
| `foresee{n}` | `nextCombat.foresight += n` |
| `relic{kind="any", id?}` | id 면 `gainRelic`. 아니면 `relicPool(kind)`(`any` = common ∪ boss) − 보유에서 `rng.rewards.pick` → gainRelic, 없으면 골드 50 |
| `item{id?}` | id 또는 `rng.rewards.pick(전체)`. 빈 슬롯 없으면 pending `itemReplace` |
| `coinChoice{count=3, rarity?, species=true}` | `rarity` 지정 → 그 희귀도 풀(species=false 면 종족 코인 제외)에서 겹치지 않게 `rng.rewards.pick` count 회; 미지정 → §11.5 코인 절차(normal 가중치, count 개). pending `coinChoice` |
| `upgradeFace{scope, face="any"}` | 후보 `upgradableFaces`(face 필터). choose → pending; random → `rng.events.pick` 후 적용 |
| `removeCoin{scope="choose", n=1, sameId?}` | choose → pending(n 회, `sameId:true` 면 두 번째 선택은 첫 선택과 같은 ID 만 후보 — 확장). `scope:"allCurses"`(확장) → curse 전부 즉시 제거 |
| `mergeCoin` | pending `merge`(후보 없으면 건너뜀) |
| `transformCoin{scope, rarity?, face?}` | 대상: choose → pending, random → `rng.events.pick`. 새 ID = `transformCandidates(…, {rarity})` 에서 `rng.events.pick`. `face` 지정이면 `reforgeFace` |
| `swapFaces{scope="choose"}` | pending |
| `combat{encounter, rewards?, playerStatus?}` | 전투 요청 반환(확장 `playerStatus`). 이후 효과 버림 |
| `setFlag{flag}` | `flags` 추가(중복 없음), `flagSet` |
| `modifier{key, n}` | `runMods.push({key,n})`, 수정자 재계산, `modifierAdded` |
| `loseRelic{scope="choose", gold=0}`(확장) | starter 아닌 보유 유물 중 선택/무작위(`rng.events`) 제거 → 수정자 재계산 → `gold += gold` |
| `nextCombat{status, n}`(확장) | `nextCombat.playerStatus[status] += n` |
| `shop{discountPct=0, single=false}`(확장) | 특수 상점 요청(이번 상점만 `shopDiscountPct` 에 가산). 이후 효과 버림 |
| 그 밖(전투 op) | 무시 + `ignored{op}` |
`if`/`cond` 는 `runVar` 로 평가.

---

## 13. `achievements.js` · `unlocks.js`

### 13.1 `achievements.js`(의존: constants)
업적 조건(DATA_SCHEMA §10): `{stat, op, value, scope}` 또는 `{custom}`.
- `scope: "run" | "combat" | "turn"` → `summary.stats[stat]`(런 요약의 누적·최댓값; combat/turn 범위 값도 요약에 최댓값으로 들어 있다). `scope: "account"` → `accountStats(save)[stat]`.
- [FX9] `battle.stats`·`run.stats` 에 `bustChecks`(배드 트립 판정 횟수)·`bustOdds`(판정 pBust 합 — 기대 배드 트립 = bustOdds/100)가 추가됐다. 업적 조건 이름(RUN_STATS)에는 넣지 않는다. 옛 세이브엔 없을 수 있어 읽는 쪽은 `?? 0`.
- **run 스탯 이름**(= `RunSummary.stats` 키): `floors, kills, elites, bosses, actsCleared, tosses, heads, tails, edges, busts, maxStreak, maxTrip, calls, callHits, maxCallStreak, maxLuck, minLuck, maxCashoutTrip, allHeads5, allTails5, merges, oneTurnBoss, fullHpBoss, victory, pouchSize, timeSec, dose, doseWin`.
- **account 스탯 이름**: `save.stats` 의 키 전부(`runs, wins, tosses, heads, tails, edges, busts, calls, callHits, maxStreak, maxTrip, kills, gold, playSec`) + `speciesWins`(records 에서 wins ≥ 1 인 종족 수), `dailyRuns`(`daily` 키 수), `codexCoins`, `codexRelics`.
- **custom 이름**(정본 = `data/achievements.json`·BALANCE_NOTES_C2 §5, constants `CUSTOM_CONDS`): `all_species_win`(account speciesWins ≥ 6), `win_no_bust`(victory ∧ busts 0), `call_hit_streak_5`(maxCallStreak ≥ 5), `all_tails_cashout_5`(allTails5 ≥ 1), `all_heads_cashout_5`(allHeads5 ≥ 1), `luck_reach_60`(maxLuck ≥ 60), `luck_reach_m60`(minLuck ≤ −60), `run_merges_3`(merges ≥ 3), `win_pouch_le_8`(victory ∧ pouchSize ≤ 8), `win_pouch_ge_30`(victory ∧ pouchSize ≥ 30), `boss_kill_turn_1`(oneTurnBoss ≥ 1), `win_dose_5`/`win_dose_10`(doseWin ≥ 5 / ≥ 10), `daily_runs_7`(account dailyRuns ≥ 7), `win_under_20min`(victory ∧ timeSec ≤ 1200), `boss_kill_full_hp`(fullHpBoss ≥ 1), `codex_coins_full`(account codexCoins ≥ 콘텐츠 코인 총수 — `checkCond` 의 `content` 인자 필요). 모르는 custom → content 검증 `BAD_ENUM`.

| 함수 | 정의 |
|---|---|
| `RUN_STATS`, `ACCOUNT_STATS`, `CUSTOM_CONDS` | 위 이름 목록(배열) — `constants.js` 에 정의, 재수출(content 검증도 사용). save 의 `STAT_KEYS` = constants `SAVE_STAT_KEYS` |
| `accountStats(save) → object` | 위 account 스탯 전부(정수) |
| `checkCond(cond, { summary = null, account, content = null }) → bool` | summary 가 null 이면 run/combat/turn·run 기반 custom 은 false. `codex_coins_full` 은 content 가 null 이면 false |
| `evaluateAchievements(content, { summary = null, save }) → string[]` | `save.achievements` 에 없고 조건이 참인 ID, achievements.json 순 |

### 13.2 `unlocks.js`(의존: constants, achievements, daily(`recordDaily`), save(`addCodex`))
| 함수 | 정의 |
|---|---|
| `computeUnlocks(content, save) → { species, coins, relics, avatars, titles, doseMax, daily }` | 기존 `save.unlocks` ∪ 획득 업적으로 파생: `unlock.ach` 가 획득된 종족·코인·유물, 획득 업적의 `reward`(type species/coin/relic/avatar/title 의 id). 처음부터 해금(`unlock` 없음 또는 `unlock.ach` 없음)인 종족은 항상 포함. 배열 순서 = 콘텐츠 파일 순(avatars/titles 는 기존 순 + 새 항목). `doseMax`·`daily` 는 save 값 그대로 |
| `isSpeciesUnlocked(content, save, id) → bool` | |
| `runUnlocks(content, save) → { coins, relics }` | `createRun` 의 `unlocks` 인자 |
| `applyRunEnd(content, save, summary, { now }) → { save, achievements: string[], unlocked: [{type, id}] }` | 순서: ① `records[speciesId][String(dose)]`: `runs+1`, victory 면 `wins+1`·`bestTimeSec = min`, `bestScore = max(score.total)`, `bestFloor = max(floors)` ② `stats`: `runs+1`, victory 면 `wins+1`, `tosses/heads/tails/edges/busts/calls/callHits/kills` 합, `gold += summary.gold`, `playSec += timeSec`, `maxStreak/maxTrip` 최댓값 ③ daily 면 `recordDaily` ④ `unlocks.daily = true` ⑤ victory 면 `doseMax = max(doseMax, min(10, dose+1))` ⑥ `evaluateAchievements` → `achievements[id] = now` ⑦ `computeUnlocks` 로 unlocks 갱신, 새로 생긴 항목을 `unlocked` 에 ⑧ codex 에 `relics`·`speciesId` 추가 ⑨ `run = null`, `updatedAt = now` |
| `codexSeen(save, { coins, relics, items, enemies, species }) → Save` | 합집합(save.addCodex 와 같음, 재수출) |

---

## 14. `daily.js` — 일일 시드 도전

| 함수 | 정의 |
|---|---|
| `dateKey(nowMs) → "YYYY-MM-DD"` | UTC: `new Date(nowMs).toISOString().slice(0, 10)` |
| `dailySeed(date) → uint32` | `fnv1a32("daily\|" + date)` (GDD §8.4) |
| `dailySetup(content, date) → { date, seed, speciesId, dose }` | `r = createRng(dailySeed(date))`; 후보 = `unlock` 이 없거나 `unlock.ach` 가 없는(처음부터 해금) 종족, species.json 순; `speciesId = 후보[r.int(0, len−1)]`; `dose = r.int(0, 3)`. 소비 2회 |
| `dailyStatus(save, date) → { attempted, record }` | `attempted = save.daily[date] 존재 ∨ save.run?.daily === date` |
| `canStartDaily(save, date) → { ok, reason }` | `reason ∈ null, 'locked'(!unlocks.daily), 'attempted', 'runActive'(save.run != null)` |
| `recordDaily(save, date, { score, outcome, floor }) → Save` | 이미 있으면 같은 참조(하루 1회) |
| `dailyHistory(save) → [{ date, score, outcome, floor }]` | 날짜 내림차순 |
일일 런은 `createRun({seed: dailySeed(date), speciesId, dose, daily: date})` 이며 같은 `run` 슬롯을 쓴다.

---

## 15. `score.js`

| 함수 | 정의 |
|---|---|
| `computeScore({ kills=0, elites=0, bosses=0, floors=0, hp=0, gold=0, edges=0, maxStreak=0, victory=false, timeSec=0, dose=0 }, K?) → { total, base, mult, parts }` | RULES §13.5: `parts = { kills: kills×10, elites: elites×50, bosses: bosses×200, floors: floors×5, hp: hp×2, gold: floor(gold/2), edges: edges×25, streak: maxStreak×15, time: victory ? floor(max(0, 2700 − timeSec)/10) : 0 }`, `base = Σparts`, `mult = 10 + dose`, `total = floor(base × mult / 10)`. 음수·비정수·dose ∉ [0,10] → throw `BAD_ARG`. |
E67: `{kills:10, hp:50, gold:100, victory:true, timeSec:1800, dose:2}` → parts `{kills:100, hp:100, gold:50, time:90, 나머지 0}`, base 340, total **408**. `kills` = 일반 적 개체 처치(소환 포함), `elites`/`bosses` = 승리한 전투 수, `floors` = `stats.floors`(방문 노드 수).

---

## 16. `save.js` — 세이브 블롭(**rlyeh 판 교체**)

**목적**: DATA_SCHEMA §11 블롭 생성·검증·마이그레이션·병합·단조성. 서버와 클라이언트가 같은 모듈. **의존**: constants. 모든 함수 순수.

```json
{ "version":1, "updatedAt":1766700000000,
  "profile":{"nick":"플리퍼","avatar":"AV_default","createdAt":0,"ageConfirmed":true,"title":null},
  "unlocks":{"species":["SP_glim","SP_moog","SP_carapace","SP_zizi"],"coins":[],"relics":[],"avatars":["AV_default"],"titles":[],"doseMax":0,"daily":false},
  "codex":{"coins":[],"relics":[],"items":[],"enemies":[],"species":[]},
  "achievements":{},
  "records":{ "SP_glim":{ "0":{"runs":3,"wins":1,"bestScore":2310,"bestTimeSec":1890,"bestFloor":33} } },
  "stats":{"runs":0,"wins":0,"tosses":0,"heads":0,"tails":0,"edges":0,"busts":0,"calls":0,"callHits":0,"maxStreak":0,"maxTrip":0,"kills":0,"gold":0,"playSec":0},
  "daily":{},
  "run":null,
  "settings":{"bgm":0.6,"sfx":0.8,"fastAnim":false,"animSpeed":1,"reduceFx":false,"fullscreen":false,"scale":"auto","colorAssist":false,"showProb":true} }
```
> [메모 K6] `settings` 선택 키(없어도 유효): `tutorialDone`(불리언)·`tutorialHints`(불리언, 없으면 켜짐)·`tutorialSeen`(`{화면키:true}` ≤ 24개). `validateSave`·`setSettings`·`repairSave` 지원, `DEFAULT_SETTINGS` 는 불변(옛 세이브·서버 호환). 정본 DATA_SCHEMA §11 K6 메모.
| 함수 | 정의 |
|---|---|
| `DEFAULT_UNLOCKS` | `{species:["SP_glim","SP_moog","SP_carapace","SP_zizi"], coins:[], relics:[], avatars:["AV_default"], titles:[], doseMax:0, daily:false}` (동결) |
| `STAT_KEYS` | 위 `stats` 키 14개 |
| `createSave({ nick = "", now = 0, ageConfirmed = false } = {}) → Save` | 위 기본값, `createdAt = updatedAt = now` |
| `validateSave(blob) → { ok, errors:[{path, code}] }` | throw 안 함. 아래 규칙 |
| `saveSize(blob) → int` | UTF-8 바이트 |
| `migrateSave(blob) → Save` | 객체 아님 → throw `BAD_SAVE`. `version > SAVE_VERSION` → `FUTURE_VERSION`. `version` 없음/0 → 누락 최상위 키·하위 키를 기본값으로 채워 v1(알 수 없는 최상위 키는 버림). v1 → 깊은 복사 + `settings.animSpeed` 없으면 1 |
| `mergeSaves(a, b) → Save` | 기준 = `updatedAt` 큰 쪽(같으면 a). `unlocks` 목록 합집합(기준 순서 뒤에 나머지), `doseMax` max, `daily` OR. `codex` 합집합. `achievements` 키 합집합, 값 = 작은 타임스탬프. `records` 종족·도즈별 `runs/wins/bestScore/bestFloor` max, `bestTimeSec` = null 아닌 값 중 min. `stats` 키별 max. `daily` 날짜 합집합(둘 다 있으면 score 큰 쪽). `run`·`settings`·`profile` = 기준(단 `ageConfirmed = a∨b`, `createdAt` = 0 아닌 값 중 min). `updatedAt = max` |
| `checkMonotonic(prev, next) → { ok, errors }` | prev null → ok. `UNLOCK_REMOVED`(unlocks 목록 항목 사라짐, `doseMax` 감소, `daily` true→false), `CODEX_REMOVED`, `ACH_REMOVED`, `RECORD_DECREASED`(runs·wins·bestScore·bestFloor 감소, bestTimeSec 증가/ null 로), `STAT_DECREASED`(stats 키 감소), `DAILY_REMOVED`(날짜 키 사라짐) |
| `withRun(save, run, now)`, `clearRun(save, now)`, `touch(save, now)` | `run` 설정/null, `updatedAt = now` |
| `addCodex(save, { coins, relics, items, enemies, species } = {}) → Save` | 합집합(기존 순서 유지) |
| `setSettings(save, patch, now) → Save` | 알 수 없는 키 → throw `BAD_ARG` |

`validateSave` 규칙(`code`): 최상위 키 정확히 11개(`MISSING_KEY`/`UNKNOWN_KEY`), `version === 1`(`BAD_VERSION`), `updatedAt` 정수 ≥ 0. `profile.nick` 문자열 ≤ 24자, `avatar` `ID_RE`, `createdAt` 정수 ≥ 0, `ageConfirmed` bool, `title` null 또는 `ID_RE`. `unlocks.species` ≤ 16, `coins/relics` ≤ 256, `avatars/titles` ≤ 64 — 각 원소 `ID_RE`·중복 없음(`BAD_VALUE`/`TOO_MANY`); `doseMax` 정수 0~10(`BAD_RANGE`); `daily` bool. `codex.*` 각 ≤ 512 `ID_RE`. `achievements` 키 `ID_RE` ≤ 128 개, 값 정수 ≥ 0. `records` 키 `^SP_[a-z0-9_]+$`, 하위 키 `"0"`~`"10"`, 레코드 `{runs, wins ≤ runs, bestScore, bestTimeSec: 정수|null, bestFloor}` 정수 ≥ 0. `stats` 키 = `STAT_KEYS` 정확히, 값 정수 ≥ 0. `daily` 키 `^\d{4}-\d{2}-\d{2}$`(≤ 400개), 값 `{score: 정수≥0, outcome: "victory"|"defeat", floor: 정수≥0}`. `run` null 또는 `{v: 숫자, seed: 문자열, speciesId: 문자열, ...}`(깊은 검증은 `run.validateRunSnapshot` — 서버는 하지 않음). `settings.bgm/sfx` 0~1 숫자, `fastAnim/reduceFx/fullscreen/colorAssist/showProb` bool, `animSpeed ∈ {1, 1.5, 2}`, `scale ∈ {"auto",2,3,4}`. `saveSize ≤ MAX_SAVE_BYTES`(`TOO_LARGE`, path `""`). path 표기 `"unlocks.coins[3]"`, `"records.SP_glim.0.wins"`.

---

## 17. 서버(`src/server/`) — rlyeh 셸 재사용

서버는 **세이브 블롭을 저장·검증·반환**만 한다(게임 계산은 클라이언트). rlyeh 구현을 그대로 쓰되 아래만 바꾼다: 쿠키 이름 `tf_sid`, 저장 파일 `STORE_DIR/tripflip.json`(+`.prev`), `saves/<uid>.json`, `serviceName:"TRIPFLIP"`, 로그 `msg` 동일. `save.js` import 는 `createSave, validateSave, migrateSave, checkMonotonic, saveSize` 그대로(새 save.js 가 같은 이름을 export).

### 17.1 환경 변수
`PORT`(8080, 0 이면 임의), `HOST`(`0.0.0.0`), `STORE_DIR`(`/data`), `ROOT_DIR`(레포 루트), `COOKIE_SECURE`(`true`, `"false"` 면 생략), `DEV_MODE`(0), `TICK_MS`(60000), `LOCK_MS`(900000). 기동 시 stdout JSON 한 줄 `{"time":…,"msg":"start","port":N}`. SIGTERM/SIGINT → flush 후 종료 0.

### 17.2 공통 HTTP 규칙
- 보안 헤더(모든 응답): CSP `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `Cross-Origin-Opener-Policy: same-origin`. API 는 `Cache-Control: no-store`. **외부 URL 요청 0**.
- 오류 본문 `{"error":{"code","message"}}`. 429 → `Retry-After`, 405 → `Allow`.
- 변경 요청: `Origin` 있으면 host 와 같아야(403 `BAD_ORIGIN`), `Content-Type: application/json`(415 `UNSUPPORTED_MEDIA_TYPE`), 본문 상한 인증 16KB·`PUT /api/save` 300KB(413 `PAYLOAD_TOO_LARGE`), 깨진 JSON 400 `BAD_JSON`, 알 수 없는 본문 키 400 `BAD_REQUEST`.
- 전역 레이트리밋 IP 120회/분(429 `RATE_LIMITED`). 알 수 없는 `/api/*` 404 `NOT_FOUND`, 메서드 불일치 405, 세션 없음 401 `UNAUTHORIZED`, 예외 500 `INTERNAL`.
- 쿠키 `tf_sid=<token>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`(슬라이딩 30일).
- 닉네임 NFC `^[가-힣A-Za-z0-9_-]{2,12}$`(400 `BAD_NICKNAME`), 대소문자 무시 유일(409 `NICKNAME_TAKEN`). 비밀번호 8~64자(400 `WEAK_PASSWORD`).

### 17.3 엔드포인트 표
| 메서드·경로 | 인증 | 요청 | 성공 | 오류 | 레이트리밋 |
|---|---|---|---|---|---|
| `POST /api/auth/register` | 공개 | `{nick, password, ageConfirmed}` | 201 `{user:{nick}, recoveryCode}` + 쿠키. 초기 세이브 `createSave({nick, now:0, ageConfirmed:true})`(updatedAt 0 — 게스트 업로드가 이기도록) | 400 `BAD_REQUEST`/`BAD_NICKNAME`/`WEAK_PASSWORD`/`UNDER14`, 409 `NICKNAME_TAKEN`, 429 | IP 5/시간 |
| `POST /api/auth/login` | 공개 | `{nick, password}` | 200 `{user:{nick}}` + 쿠키 | 401 `BAD_CREDENTIALS`, 429 `LOCKED`(닉별 5회 실패 → 15분)/`RATE_LIMITED` | IP 10/10분 |
| `POST /api/auth/logout` | 공개 | `{}` | 204 + 쿠키 삭제 | | 전역 |
| `POST /api/auth/recover` | 공개 | `{nick, recoveryCode, newPassword}` | 200 `{recoveryCode: 새 코드}`, 전 세션 폐기, 잠금 해제 | 400 `WEAK_PASSWORD`, 401 `BAD_RECOVERY`, 429 | IP 10/10분 + 닉별 5회 |
| `GET /api/me` | 필요 | — | 200 `{user:{nick, createdAt}}` | 401 | 전역 |
| `GET /api/save` | 필요 | — | 200 `{save}` | 401, 500 | 사용자 60/분 |
| `PUT /api/save` | 필요 | `{save}` | 200 `{ok:true, updatedAt}` | 400 `BAD_SAVE`(+`details:[{path,code}]` ≤ 20), 413 `PAYLOAD_TOO_LARGE`/`SAVE_TOO_LARGE`, 409 `CONFLICT`(+`save`: 서버본), 429 | 사용자 60/분 |
| `DELETE /api/save` | 필요 | `{confirm:"진행을 초기화할게요"}` | 200 `{save}`(새 기본, updatedAt = 서버 now) | 400 `BAD_CONFIRM` | 사용자 10/시간 |
| `DELETE /api/account` | 필요 | `{password, confirm:"모든 데이터를 지울게요"}` | 200 `{deleted:{user:1, sessions:n, save:0\|1}}` + 쿠키 삭제 | 400 `BAD_CONFIRM`, 401 `BAD_PASSWORD`, 429 `LOCKED` | 전역 |
| `GET /api/health` | 공개 | — | 200 `{ok:true}` | | 전역 |
| `GET /api/config` | 공개 | — | 200 `{serviceName:"TRIPFLIP", version, dev}` | | 전역 |
| `GET /healthz` | 공개 | — | 200 `{ok:true, users:n}` | | 없음 |

`PUT /api/save` 순서: ① 본문 `{save}` ② `migrateSave`(throw → 400 `BAD_SAVE`) ③ `validateSave`(400) ④ 크기 → 413 `SAVE_TOO_LARGE` ⑤ `updatedAt > now + 300000` → 400(detail `FUTURE_TIMESTAMP`) ⑥ 저장본이 있고 `incoming.updatedAt <= stored.updatedAt` → 409 ⑦ `checkMonotonic(stored, incoming)` 실패 → 409 ⑧ `profile.nick` = 계정 닉, `ageConfirmed = true` 로 덮어쓴 뒤 저장. 클라이언트는 409 → `mergeSaves(local, 서버본)` + `updatedAt = max+1` 재시도.

### 17.4 정적 서빙
`GET/HEAD` 만. `/` → `src/client/index.html`. 허용 접두 `/src/shared/`, `/src/client/`, `/data/`, `/assets/`, `/palette/`. 그 외 404(`/src/server/`, `/test/`, `/docs/`, 점 파일). 경로 검사(`..`·빈 세그먼트·`.` 시작·`^[A-Za-z0-9._-]+$` 밖 → 404). MIME: html/js/json/css/png/webp/svg/ogg/mp3/wav/woff2/ttf/txt. 캐시: html/js/json `no-cache`, 나머지 `public, max-age=3600`.

### 17.5 서버 테스트 하네스
`spawn(process.execPath, ['src/server/server.js'], {env:{PORT:'0', HOST:'127.0.0.1', COOKIE_SECURE:'false', STORE_DIR:<tmp>, ROOT_DIR:<repo>}})`, start 줄에서 포트. `X-Forwarded-For` 로 IP 분리. 헬퍼(`startServer`, `request`)는 테스트 파일 안에.

---

## 18. 클라이언트(`src/client/`)

**테스트 방침**: 단위 테스트는 **순수 함수 모듈**만(`viewport, layout, tosscinema, palettecycle, coinrender, api, savesync, assets` 순수부). 씬·렌더·오디오·입력은 Playwright 스모크(`tools/smoke.py`: 타이틀 → 게스트 → 종족 선택 → 전투 1회(토스·콜·푸시·정산) → 보상 → 로비, 콘솔 에러 0, 외부 요청 0, 스크린샷 비교 없음)로 검증한다(GDD §12.1-6, §14).

### 18.1 씬 인터페이스
```js
// 모든 메서드 선택적
{ enter(ctx, params), update(dt), render(g), onInput(ev), exit() }
```
- `ctx = { content, renderer, assets, audio, api, saveSync, scenes, input, tweens, fx, state }`, `state = { save, run, settings }`(씬이 갱신).
- `update(dt)`: **고정 스텝** `dt = 1/60`(SceneManager 누적기, 프레임당 최대 5스텝). 연출 "틱" = update 호출 1회.
- `render(g)`: 640×360 오프스크린 `CanvasRenderingContext2D`(`imageSmoothingEnabled=false`), 정수 좌표만.
- `onInput(ev)`: 논리 좌표 `{type, x, y, key, button, dx, dy, vy}` — `type ∈ pointerdown, pointerup, pointermove, drag, flick, longpress(400ms), contextmenu, keydown, keyup, wheel`. `flick` = 위로 24px 이상 드래그 후 놓음(`vy` = px/틱, 연출만).
- `SceneManager`(기존 재사용): `register(id, factory)`, `go(id, params)`, `push(id, params)`(오버레이), `pop()`, `current()`, `update(dt)`, `render(g)`, `dispatchInput(ev)`.

씬 ID(GDD §3 화면 대응):
| 씬 ID | 화면 | 씬 ID | 화면 |
|---|---|---|---|
| `boot` | SCR_boot | `event` | SCR_event |
| `title` | SCR_title | `pouchView`(push) | SCR_pouch_view |
| `login` | SCR_login | `relicView`(push) | SCR_relic_view |
| `hub` | SCR_hub | `coinDetail`(push) | SCR_coin_detail |
| `speciesSelect` | SCR_species_select | `codex`(push) | SCR_codex |
| `runMap` | SCR_run_map | `stats`(push) | SCR_stats |
| `battle` | SCR_battle | `settings`(push) | SCR_settings |
| `reward` | SCR_reward | `result` | SCR_result |
| `shop` | SCR_shop | `daily` | SCR_daily |
| `rest` | SCR_rest | `credits`(push) | SCR_credits |
- 전투 씬은 `dispatchRun` 이 돌려준 `battleEvents` 를 **연출 큐**로 재생한다(§18.3 타임라인). 결과는 이미 확정되어 있으므로 연출을 스킵해도 상태는 같다. 상태 저장(`saveSync.set`)은 행동마다, pending 이 null 일 때만.

### 18.2 `layout.js`(순수, **교체**) — GDD §4.4, ART §5.4
| 함수/상수 | 정의 |
|---|---|
| `handLayout(n) → [{ cx, cy, x, y, w:32, h:32, hit:{x,y,w:40,h:44} }]` | `spacing = n ≤ 8 ? 40 : 32`; `cx = floor(320 + (i − (n−1)/2) × spacing)`, `cy = 312`, `x = cx−16`, `y = cy−16`, `hit = {x: cx−20, y: cy−22, w:40, h:44}` |
| `tableSlot(i) → { cx, cy, x, y, w:32, h:32 }` | `col = i % 5`, `row = floor(i / 5)`; `cx = 184 + 36×col`, `cy = row ? 204 : 168`. i ≥ 10 → throw `BAD_ARG` |
| `enemyLayout(enemies: [{ slot, size }]) → [{ cx, cy, x, y, w, h, sats }]` | 생존 적 수 n 의 중심 x: 1 → [500], 2 → [440, 560], 3 → [392, 488, 584](입력 순서 = slot 오름차순으로 배치). 스프라이트 64×64 ×2: `w = h = 128`, `x = cx − 64`, `y = 236 − 128`, `cy = y + 64`. `size:"boss"` 이고 n == 1 이면 `cx = 500` + `sats = [{cx:404, cy:120, w:64, h:64}, {cx:596, cy:120, w:64, h:64}]`, 그 외 `sats = []` |
| `PLAYER` | `{ cx:96, x:32, y:108, w:128, h:128 }` |
| `tripGaugeCells(cells = 12) → [{ x, y, w, h }]` | 아래에서 위로: `x = 8, w = 16, h = 12, y = 232 − (i+1)×14 + 2` |
| `UI` | `{ cashout:{x:556,y:298,w:72,h:28}, callH:{x:48,y:292,w:32,h:20}, callT:{x:48,y:316,w:32,h:20}, mojo:{x:12,y:300,r:6,gap:14}, drawPile:{x:8,y:340,w:28,h:16}, discardPile:{x:604,y:340,w:28,h:16}, items:{x:552,y:4,w:16,h:16,gap:20}, settings:{x:620,y:4,w:16,h:16}, relics:{x:200,y:4,w:16,h:16,gap:18}, hpBar:{x:8,y:6,w:96,h:8}, luck:{x:4,y:34}, enemyHp:{w:56,h:4,dy:-8}, intent:{w:16,h:16,dy:-28} }` |
| `nodeMapLayout(map) → { [nodeId]: { x, y } }` | `y = 336 − (row−1) × 28`, `x = 240 + col × 80`, 보스 `x = 320`. 정수 |
| `hitTest(rects, x, y) → index \| -1` | 반열린 사각형, **뒤에서부터** 검사 |

### 18.3 `tosscinema.js`(순수, 신규) — ART §10 틱 표의 코드화
| 상수 | 값 |
|---|---|
| `TOSS_TICKS` | 97(1× 기준 한 토스 길이) |
| `BLUR_TICKS` | `{ 1:20, 1.5:12, 2:8 }` |
| `DECEL_FRAMES` | `{ H:[8,9,10,11,0], T:[2,3,4,5,6], E:[6,7,8,9,12] }` |
| `BLUR_END_FRAME` | `{ H:7, T:1, E:5 }` |
| `REST_FRAME` / `WOBBLE_FRAME` | `{ H:0, T:6, E:12 }` / `{ H:11, T:5 }` |
| `APEX` | 72 |

`buildTossTimeline(ev, opts) → Timeline`
- `ev` = 전투 `toss` 이벤트(§8.12: `face, hit, miss, called, streakAt, tableIndex, tripAfter, bustRisk`) — 이벤트 토스 연출(§12 `event.toss`)은 `{face, called:null, …}` 최소 필드로 같은 함수를 쓴다.
- `opts = { from:{x,y}, to:{x,y}, speed = 1, reduceFx = false, flick = 0, bust = null }` — `bust` = 같은 토스의 `bustCheck` 이벤트 또는 null. `flick` 0~16(clamp).
- 구간(1× 값, `N = BLUR_TICKS[speed]`, `L = 37 + N` = 착지 틱): 제스처 0~6, 읽힘 7~16, 블러 17~(16+N), 감속 (17+N)~(L−1), 착지 L, 바운스 L+1~L+15, 결과 플래시 L+16~L+23, 팝업 L+19~L+49. `length = L + 50`(1× → 97).

`Timeline = { length, land, frames: Frame[length], cues: Cue[] }`, `Frame = { tick, x, y, scale, frame, shadow: {x, y, w, h} | null }`:
| 틱 | x, y | scale | frame | shadow |
|---|---|---|---|---|
| 0 | `from.x`, `from.y + 2` | 1 | 0 | null |
| 1~6 | `from.x`, `from.y + round(2×(6−t)/6)` | t<6: 1, t=6: 2 | 0 | null |
| 7 ~ L−1 | `u = (t−7)/(L−7)`; `x = round(from.x + (to.x−from.x)×u)`, `y = round(from.y + (to.y−from.y)×u − (APEX+flick)×4u(1−u))` | 2 | 읽힘: `floor((t−7)/2)`; 블러: `(BLUR_END_FRAME[f] − k) mod 12`, `k = 16+N−t`(reduceFx 면 `k = floor((16+N−t)/2)`); 감속: `DECEL_FRAMES[f][floor((t−17−N)/2)]` | `h = round((APEX+flick)×4u(1−u))`, `shadowSize(h)` 를 `to` 위치에 |
| L | `to` | 1 | `REST_FRAME[f]` | `shadowSize(0)` |
| L+1 ~ L+15(H/T) | `to.x`, `to.y − b` — `b` = `[2,4,6,8,6,4,2,0, 2,3,2,1,0, 1,0][t−L−1]` | 1 | L+1~L+8: 홀수 오프셋 `WOBBLE_FRAME[f]`, 짝수 `REST_FRAME[f]`; 이후 REST | `shadowSize(b)` |
| L+1 ~ (E) | `to` | 1 | 12 | `shadowSize(0)` |
| 그 뒤 | `to` | 1 | REST | `shadowSize(0)` |

`shadowSize(h) = { w: round(28 − 12×min(h,72)/72), h: round(6 − 3×min(h,72)/72) }`(coinrender 와 공유, ART §5.3).

`Cue = { tick, kind:'sfx'|'fx'|'ui'|'text'|'screen', id, ...params }` — 틱 오름차순, 같은 틱은 아래 표 순서:
| 틱 | cue |
|---|---|
| 0 | `sfx sfx_coin_pick`, `ui cursorThrow` |
| 7 | `sfx sfx_coin_whoosh`, `fx fx_coin_trail {until: L}` |
| 17 | `sfx sfx_coin_spin {duration: N}` |
| 17+N | `bustRisk` 면 `screen bgSpeed {mul:2, until:L}`, `ui tableBand {color:'orange_3', until:L}` |
| L (H/T) | `sfx sfx_coin_land {semitones: H?2:0}`, `fx fx_spark {dx:-12}`, `fx fx_spark {dx:12}`, `screen tableFlash {ticks:1}`, `ui tripGauge {value: tripAfter}` |
| L (E) | `ui tripGauge {value}` |
| L (bustRisk) | `sfx sfx_bust_roll`, `ui bustRoll {pBust, ticks:18}` |
| L+2 (E) | `fx fx_burst_kaleido`, `screen glitch {ticks:8}`(reduceFx 면 생략), `screen vignette {color:'rainbow', ticks:10}`(reduceFx 생략), `text edge {text:'EDGE!'}`, `sfx sfx_edge` |
| L+6 | `streakAt ≥ 2` 면 `fx resonance {fromIndex: tableIndex−1, toIndex: tableIndex, n: streakAt}`, `sfx sfx_resonance {step: streakAt}` |
| L+8 | `ui instant`(뒤따르는 전투 이벤트 재생 시작 지점) |
| L+9 (H/T) | `sfx sfx_coin_bounce` |
| L+16 (H/T) | `ui rimHighlight {ticks:4}`, `fx fx_ring {color: H?'orange':'cyan', r0:8, r1:24, static: reduceFx}`, `sfx sfx_result_heads`/`sfx_result_tails` |
| L+18 (bust ≠ null) | bust: `fx fx_shockwave`, `screen vignette {color:'magenta_1', ticks:12}`(reduceFx 면 생략), `ui tableMelt {ticks:18}`, `sfx sfx_bust` / 안전: `text safe {text:'안전!'}`, `sfx sfx_safe` |
| L+19 | `text popup {rise:14, ticks:31}`, `sfx sfx_number_pop`; `hit===true` 면 `ui goldRim` + `sfx sfx_call_hit`; `miss` 면 `ui greyX` + `sfx sfx_call_miss` |

| 함수 | 정의 |
|---|---|
| `nextTossStart(prevStart, prevTimeline) → tick` | 파이프라인: `prevStart + prevTimeline.land − 1`(1× 에서 46) |
| `cashoutTimeline({ coins, mult }) → { length, multTicks, steps:[{tick, index}] }` | `multTicks = mult ≥ 13 ? 6 : 0`; 코인 i 는 `tick = multTicks + 12×i`; `length = multTicks + 12×coins` |
| `TURN_BANNER_TICKS` | 20 |
- 순수·결정론: 난수 없음(코스메틱 흔들림은 렌더러 몫). 같은 입력 → 같은 Timeline.

> [메모] Q6(2026-12-27): 위 구간 정의의 "L = 37 + N" 은 오기 — 블러 17~(16+N)·감속 5프레임×2틱·`length = L+50 (1×→97)`·ART §10 착지 47·`nextTossStart` 46 이 모두 **L = 27 + N** 을 가리킨다(1× 47, 1.5× 39, 2× 35). `Frame.shadow` 의 `{x, y}` 는 착지점 중심 `(to.x, to.y)`. `test/client/tosscinema.test.js` 가 이 해석으로 시험한다.

### 18.4 `palettecycle.js`(순수, 신규) — ART §6.4
| 함수/상수 | 정의 |
|---|---|
| `CYCLE_SPEC` | `{ bg_glow:{ticksPerStep:10, maxMul:2}, bg_deep:{ticksPerStep:30, maxMul:2}, rainbow:{ticksPerStep:10, maxMul:1} }` |
| `makeCycles(ramps) → { [group]: { colors:int[], ticksPerStep, maxMul } }` | `ramps` = `palette/trip32_ramps.json` 객체, `colors = ramps.cycle[group]` |
| `gaugeStage(trip, safe, K?) → 0..3` | `p = bustChance(trip, safe)`; `p == 0` → (`trip > 0 && trip ≥ safe` ? 1 : 0); `p ≤ 40` → 2; 그 외 3 |
| `STAGE_QUARTERS` | `[4, 5, 6, 8]`(속도 배율 1, 1.25, 1.5, 2 를 1/4 단위로) |
| `createClock() → { bg_glow:0, bg_deep:0, rainbow:0 }` | 위상(1/4틱 단위 정수) |
| `tickClock(clock, cycles, { ticks = 1, stage = 0, reduceFx = false }) → clock` | 그룹마다 `q = min(STAGE_QUARTERS[stage], 4×maxMul)`; `phase += ticks × q`. reduceFx 면 그대로 반환. 새 객체 |
| `cycleStep(cycle, phase) → int` | `floor(phase / (4 × ticksPerStep)) mod colors.length` |
| `cycleLut(cycles, clock, { groups = ['bg_glow','bg_deep'], reverse = false, reduceFx = false } = {}) → int[32]` | 항등에서 시작, 그룹 순서대로: 위치 p(색의 **첫 등장 위치**)의 색 → `colors[(p + s) mod n]`(reverse 면 `(p − s) mod n`), `s = cycleStep`. reduceFx 면 항등 |
| `rainbowIndex(cycles, clock, offset = 0) → int` | `rainbow.colors[(cycleStep(rainbow, clock.rainbow) + offset) mod 6]` |

### 18.5 `coinrender.js`(순수, 신규) — ART §5
| 함수/상수 | 정의 |
|---|---|
| `COIN_FRAMES[13]` | ART §5.3 표: `{ k, theta, side:'H'\|'T'\|'edge'\|'stand', faceRy, bandH, bandPos:'top'\|'bottom'\|'full'\|'sides'\|null, emblem:'full'\|'squash'\|'dot'\|null }`. 예 `COIN_FRAMES[1] = {k:1, theta:30, side:'H', faceRy:13, bandH:2, bandPos:'top', emblem:'squash'}`, `[12] = {k:12, theta:null, side:'stand', faceRy:0, bandH:0, bandPos:'sides', emblem:null}` |
| `frameSide(k) → 'H'\|'T'\|'edge'\|'stand'` | 0,1,2,10,11 → H; 4~8 → T; 3,9 → edge; 12 → stand |
| `emblemRect(k) → { x, y, w, h } \| null` | 코인 좌상단 기준(32×32): full `(8,8,16,16)`, squash `(8,9,16,14)`, dot `(15,15,2,2)`, 없음 null |
| `emblemAssetId(coinId, face) → string` | `"coin_" + coinId.toLowerCase() + "_" + face.toLowerCase()`(`BAS_jab`,`H` → `coin_bas_jab_h`) |
| `bodyAsset(k, { edgeFx = false, phase = 0 }) → { asset, frame }` | `edgeFx` → `{asset:'coin_body_edge', frame: k + 13 × (phase mod 6)}`, 아니면 `{asset:'coin_body', frame:k}` |
| `coinDrawList(view, { x, y, frame = 0, scale = 1, selected = false, disabled = false, spinning = false, rainbowPhase = 0 }) → DrawOp[]` | `view` = CoinView(+`up`). 순서: ① 몸체 `{kind:'sprite', asset, frame, x, y: y − (selected?2:0), w:32×scale, h:32×scale, recolor: disabled ? 'mauve' : null}` ② 엠블럼(frameSide 가 H/T 이고 emblemRect 있음): `{kind:'sprite', asset: emblemAssetId(view.faces[side].from, side), x: x+rx×scale, y, w, h}`(squash 는 세로만 줄임, dot 는 `{kind:'dot'}`) ③ 그 면이 강화면 `{kind:'emblemRing', face}` ④ selected → `{kind:'ring', color:'yellow_3'}` ⑤ `!spinning` 이고 `up.H` → `{kind:'sprite', asset:'ui_coin_plus', x: x−3, y: y−3}`, `up.T` → `{… x: x+28, y: y−3}` |
| `shadowSize(h)` | §18.3 과 같음 |
| `assetIdFor(kind, id) → string` | 콘텐츠 `art` 가 없을 때의 규칙형: coin → `coin_<lower>`, species → `species_<id 에서 SP_ 뗀 것>`, portrait → `portrait_<…>`, enemy(`EN_`/`EL_`) → `alien_<접두 뗀 것>`, boss → `boss_<…>`, relic → `relic_<…>`, item → `consum_<…>`(ART §12.1, 실제 data/items.json 과 같음), event → `event_<…>`, status → `icon_status_<key>`, intent → `icon_intent_<attack\|defend\|buff\|debuff\|rig(vibe)\|summon\|unknown\|special(stun)>`, node → `icon_node_<battle(combat)\|elite\|event\|shop\|rest\|boss>`, face → `icon_face_<heads\|tails\|edge>` |

> [메모] Q6(2026-12-27): `assetIdFor` 의 intent·face 는 **실제 에셋**(assets/icons, data/assets_manifest.json)을 따른다 — `vibe → icon_intent_vibe`, `stun → icon_intent_stun`(번개 아이콘), face `H/T/E → icon_face_h/t/e`(ART §5.1 메모 ⑦). 위 표의 `rig`·`special`·`heads/tails/edge` 는 존재하지 않는 ID 라 §20#37 의 아이콘 매핑 부분을 대체한다(노드 `combat → battle` 은 그대로). `test/client/coinrender.test.js` 가 파일 존재까지 확인한다.

### 18.6 기타 클라이언트 모듈(재사용·소폭 변경)
- `viewport.js`: rlyeh 그대로(`computeViewport, toLogical, toClient`, 640×360 정수 배율).
- `api.js`: rlyeh 그대로(§17.3 경로, throw 없이 `{ok, status, data|code}`).
- `savesync.js`: rlyeh 그대로, 기본 `key = "tripflip.save"`, `load()` 는 새 `save.js` 의 `migrateSave/validateSave`.
- `assets.js`: `placeholderSpec(asset, palette)`(fnv1a32 색 선택) 그대로, `get(id)` 는 null 을 주지 않음.
- `audio.js`: 이름 목록 = constants `SFX_NAMES`·`BGM_IDS`. SFX 예약 재생 `playSfx(name, { at, semitones })`(`at` = AudioContext 시각, 연출 큐의 틱 → 초).

---

## 19. 테스트 헬퍼·픽스처(O0 작성 완료)·작성 지침

`import { … } from '../helpers/index.js'`(테스트 파일 위치 기준). **헬퍼는 src 를 정적 import 하지 않는다**(동적 import 만).
| export | 파일 | 설명 |
|---|---|---|
| `fixtureRaw() → RawContent` | `fixtures.js` | 소형 콘텐츠(매 호출 새 깊은 복사본). 코인 9(`BAS_jab`, `BAS_shell`, `BAS_penny`, `CUR_lead_slug`, `GLM_star_chart`, `COM_streak_hammer`, `UNC_mirror`, `RAR_third_eye`(비전), `RAR_golden_edge`(E 면·edge 20·`unlock.ach`)), 종족 1(`SP_glim`: 시작 주머니 jab3·shell2·penny1·star_chart4, 유물 `REL_lucky_antenna`, luckBase 10·calls 1), 유물 4(`REL_lucky_antenna` starter, `REL_insurance` beforeBust cancelBust once, `REL_mojo_jar` 수정자, `REL_monks_calm` boss noTrip·payoutBonus 3), 소모품 2(`ITM_trip_candy`, `ITM_mirror_candy` flip choose), 적 3(`EN_slime_slot` sequence A7/D5, `EN_drip_bat` weighted A3×2 / V 징크스, `EL_moon_rabbit` 정예 sequence), 보스 1(`BOSS_the_house` RULES §16.5 그대로: reactive + phased, immune stun, playerEdge), 인카운터 막 1~4, 이벤트 1(`EV_street_flipper` chance tossFx), 막 4(rows 10/10/10/3)·도즈 1~10, 업적 3(`ACH_first_flip`, `ACH_edge_10`(→ RAR_golden_edge), `ACH_house_down`), 매니페스트(모든 art), constants(DATA_SCHEMA §10 전부) |
| `FIXTURE_IDS` | `fixtures.js` | 위 ID 목록 상수(`coins`, `starterPouch`, `enemies`, `relics`, …) |
| `fixtureContent(overrides?) → Promise<Content>` | `content_loader.js` | `createContent(fixtureRaw())`(동적 import; content.js 없으면 code `NOT_IMPLEMENTED_YET` 오류). `overrides(raw)` 로 고친 뒤 생성(반환값이 있으면 그것을 raw 로) |
| `loadRealRaw() → RawContent` / `hasRealContent() → bool` / `loadRealContent() → Promise<Content>` | `content_loader.js` | `data/*.json` 동기 로드. 필수 파일 없으면 throw code `NO_REAL_CONTENT`(메시지에 빠진 파일 목록). JSON 오류 code `BAD_JSON` |
| `stableStringify(v)`, `hashState(v) → string` | `assert.js` | 키 정렬 직렬화, fnv1a32 8자리 16진(E60) |
| `assertDeterministic(fn, { runs = 2, label } = {})` | `assert.js` | `fn(i)` 를 runs 번 → 모두 deepStrictEqual, 첫 결과 반환(async 지원) |
| `assertNotMutated(input, fn, label?)` | `assert.js` | 입력 불변 단언 후 결과 반환 |
| `assertJsonRoundTrip(v, label?)` | `assert.js` | JSON 왕복 동일 |
| `assertRejected(res, prevState, reason?)` | `assert.js` | `res.state === prevState`(또는 `res.run === prevRun`) ∧ `events[0].t === 'rejected'` ∧ `code === 'BAD_ACTION'` ∧ (reason 주면) 일치 |
| `eventsOf(events, t)`, `eventTypes(events)`, `firstEvent(events, t)` | `assert.js` | |
| `checkBattleInvariants(state, { pouchInsts? } = {}) → string[]` | `assert.js` | §8.15 의 1~5 를 계약 필드만으로 검사해 위반 메시지 배열(빈 배열 = 통과) |
| `scriptedRng(values) → Rng` | `rng_stub.js` | `[0,1)` 값을 차례로 내는 가짜 Rng(§3 메서드 전부 + `pct`, 같은 수식). 소진 시 throw `RNG_EXHAUSTED`. `getState()` = 사용 개수 |
| `pctRng(percents) → Rng` | `rng_stub.js` | `pct()`/`next()` 가 정확히 주어진 정수 퍼센트를 내는 Rng(`next = (p + 0.5)/100`) — toss.js 단위 테스트(E1~E4, E17, E18)용 |
| `rngStateFor(percents, { start = 0, limit = 5e6 } = {}) → uint32` | `rng_stub.js` | **실제 mulberry32** 상태 중 다음 `next()` 들이 `floor(×100)` 으로 `percents` 를 차례로 내는 첫 상태(`start` 부터 탐색). 전투 상태 `rng.toss`/`rng.bust` 에 넣어 E1·E17 등을 전투 수준에서 재현. 길이 ≤ 3 권장. 못 찾으면 throw |
| `mulberryNext(state) → { value, state }` | `rng_stub.js` | 헬퍼 내부용 순수 mulberry32(src 비의존) |
| `makePouch(ids, { up = {}, merged = [] } = {}) → CoinInst[]` | `battle_setup.js` | `k1…` 부여. `up` = `{ index: {H,T} }`, `merged` = 인덱스 배열 |
| `makeSetup(overrides?) → BattleSetup` | `battle_setup.js` | 기본: `seed 12345`, kind normal, **speciesId null**(RULES §15 기본 전제: 행운 0·safe 4), player 70/70, pouch = jab×5(k1~k5), 적 `["EN_slime_slot"]`, 유물 `[]`, items `[null,null,null]`, modifiers null. 얕은 병합 |
| `makeRunOptions(overrides?)` | `battle_setup.js` | `{seed: 12345, speciesId: 'SP_glim', dose: 0, daily: null, unlocks: {coins:[], relics:[]}}` |
| `loadFixtureJson(name)` | `index.js` | `test/fixtures/<name>.json` |

정본 벡터: `test/fixtures/rng_vectors.json`, `test/fixtures/shuffle_12345.json`(§3).

### 19.1 테스트 작성 지침
1. RULES 번호·경계 사례 번호를 테스트 이름에(`test('RULES §8.2 E17: rbust 19 → 버스트', …)`). RULES §15 E1~E74 는 아래 매핑 표의 파일에 **하나씩 전부**.
2. 정확한 난수 결과는 (a) 정본 벡터, (b) `pctRng`/`scriptedRng` 로 순수 함수(toss·enemyai·dsl), (c) `rngStateFor` 로 만든 전투 스트림 상태에서만 단언한다. 그 밖(맵 모양·보상 ID·셔플 결과)은 **불변 조건 + 같은 시드 동일성 + 시드 여러 개(≤ 20)에서 성질 유지**로.
3. 특정 상황(손·테이블·상태)은 `structuredClone` 한 상태의 **계약 필드**를 직접 고친 뒤 dispatch 한다. `x`·`queue` 는 만들지 않는다. 손 코인을 원하면 `pouch` 를 그 코인들로만 구성(손 5장 = 주머니 전부)하는 것이 가장 안전하다.
4. 오류는 `code` 로, 이벤트는 `t` 와 계약 필드로. 한국어 문구는 단언하지 않는다.
5. 상태 반환 함수마다 최소 1개 `assertNotMutated` + `assertJsonRoundTrip`. 전투 테스트는 행동 후 `checkBattleInvariants` 가 빈 배열인지 자주 확인.
6. 실제 콘텐츠 테스트(`test/data/real_content.test.js`)는 `hasRealContent()` 가 false 면 skip. 있으면 `validateContent` ok(warnings 허용), 시작 주머니 합 10, 모든 코인 `faces.H/T`, GDD §7 ID 존재(누락은 COUNT 경고로만).
7. 서버 테스트는 실제 프로세스(§17.5). 전체 `node --test test/` 60초 이내.

### 19.2 RULES §15 경계 사례 → 테스트 위치
| 사례 | 모듈·함수 | 테스트 파일 |
|---|---|---|
| E1~E4 | `toss.rollFace`(+ 전투 `rngStateFor`) | toss.test.js, battle_edge.test.js |
| E5~E9 | `toss.headsChance` | toss.test.js |
| E10 | `toss.rollFace({hex:1})` + 전투 hex 감소·`rng.toss` 불변 | toss.test.js, battle_edge.test.js |
| E11, E12 | `headsChance`/`edgeChance`(merged, edgeBonus) | toss.test.js |
| E13~E16 | 전투 toss 모드·거부(`noPush`) / `toss.canPush`·`tossMode` | battle_edge.test.js, toss.test.js |
| E17~E20, E24 | `toss.bustChance/rollBust` + 전투 `bustCheck` | toss.test.js, battle_edge.test.js |
| E21, E22, E73 | `toss.tripGain/tripMult` + 전투 | toss.test.js, battle_edge.test.js |
| E23 | 전투 `trip` op(판정 없음) | battle_edge.test.js |
| E25~E27, E72 | 전투 버스트(자해·보험·무그·keepTable) | battle_edge.test.js |
| E28~E33, E69, E70 | `dsl.attackDamage/blockGain/healAmount/computeAmount` + 전투 정산 | dsl.test.js, battle_edge.test.js |
| E34~E36 | 전투 콜 / `toss.callResult` | battle_edge.test.js, toss.test.js |
| E37~E40 | `toss.streakAt/streakRewards` + 전투 | toss.test.js, battle_edge.test.js |
| E41~E45, E71 | 전투 flip/clone | battle_edge.test.js |
| E46~E51 | 전투(테이블 가득·드로우·혼미·빈 정산·정산 중 승리·instant 사망) | battle_edge.test.js |
| E52, E53, E56, E57 | 전투 적 턴(용해·가시·면역·소환 가득) | battle_edge.test.js |
| E54 | 전투 retoss + hex | battle_edge.test.js |
| E55 | `toss.peekFaces`, `battle.foresightPreview` | toss.test.js, battle_edge.test.js |
| E58, E59 | 전투 retain / 승리 후 temp(`pouchAdds` 없음, 런 주머니 불변) | battle_edge.test.js, run.test.js |
| E60 | 전투·런 스냅샷 해시 | battle_edge.test.js, run_snapshot.test.js |
| E61 | `rng.createStreams` | rng.test.js |
| E62 | `enemyai.chooseMove`(reactive) | enemyai.test.js |
| E63 | 런 보상 | run.test.js |
| E64, E65, E66 | `pouch.upgradableFaces/mergeCoins/removeCost` | pouch.test.js |
| E67 | `score.computeScore` | score.test.js |
| E68 | `toss.matchPattern` | toss.test.js |
| E74 | 전투 rewindTurn | battle_edge.test.js |

---

## 20. 문서 불일치 / 결정 사항

원칙: 전투 규칙은 RULES, 콘텐츠 목록은 GDD, 문법은 DATA_SCHEMA 가 정본. 문서가 침묵하거나 서로 모순인 곳은 아래처럼 **이 계약이 결정**한다(원 문서는 수정하지 않았다).
| # | 위치 | 불일치·공백 | 결정 |
|---|---|---|---|
| 1 | 브리프 `node --test test/` | Node 22 는 디렉터리를 실행하지 않음 | `test/index.js` 진입점이 `**/*.test.js` import. 격리는 `npm run test:iso` |
| 2 | 브리프 `createBattle({content,…})`, `legalActions(state)`, `dispatch(state, action)` | content 는 JSON 상태에 넣을 수 없음 | 순수 함수는 **content 첫 인자**: `createBattle(content, setup)`, `dispatch(content, state, action)`. 브리프의 `getState` 는 `createBattleSession` 에. 브리프 `consumables` = `items` |
| 3 | 브리프 `toss{coinUid}`·`push`·`settle`·`endTurn` vs RULES `toss{inst}`·`cashout` | 이름 | `inst`, `cashout`(턴 종료 포함, 별도 endTurn 없음). `push` 는 별칭(푸시 조건 강제). 모드는 `toss` 가 자동 판정(RULES §3.2) |
| 4 | RULES §1.1 `log[]` | 로그를 상태에 저장 | 상태에 누적하지 않고 `dispatch` 가 `events` 로 반환(스냅샷 크기·불변성) |
| 5 | RULES §6.5 스트림 7개 vs 기존 `rng.js` 5개 | | `toss`, `bust` 추가. `pct()`·`peekValues` 추가 |
| 6 | RULES §1.1 `rng{toss,bust,combat}` vs 런 스트림 | 이중 보관 | 전투 중 `battle.rng` 가 정본, 런은 전투 행동마다 복사 |
| 7 | RULES §3.3-2 `order: table.length` | 소멸 후 같은 order 가 생길 수 있음 | `order` = 전투 카운터 증가값. 표시 위치는 배열 index(`tableIndex`) |
| 8 | RULES §1.1 테이블 코인 필드 | 정산 대상 적이 없음 | 테이블 코인에 `target` 추가, 토스의 `target`(생략 시 첫 생존 적) |
| 9 | RULES §3.5 | 정산 시 기록된 대상이 이미 죽음 | 첫 생존 적으로 재지정(빗나감 없음) |
| 10 | DATA_SCHEMA CoinInst(temp 없음) vs RULES(temp 있음) | | 주머니 = DATA_SCHEMA 모양, 전투 더미 = `temp` 추가. 확장 `swapped`(이벤트 면 교환), `faceFrom`(리포지) — 있을 때만 키 존재 |
| 11 | RULES §6.1 합성 +5 / §6.2 +3 vs DATA_SCHEMA `up.heads/edge` | 이중 적용 위험 | CoinView 는 `up.*`(합성 시)만 반영, +5/+3 은 toss.js 가 `merged` 로 더함 |
| 12 | RULES §5.19 비전 "같은 ID 재등록 시 스택" | 같은 코인의 H 비전과 T 비전이 다름 | 키 = `(id, face)`, 처음 등록한 강화 버전 유지 |
| 13 | RULES §3.5-3 "첫 번째 damage\|block\|heal" | 조건 분기·기본 가장자리 목록에서 "첫" 의 기준 | 해결 순서상 첫 효과. 수정자 보너스(`payoutBonus` 등)도 같은 자리에 더함. E 면은 `payoutBonus` 만 |
| 14 | RULES §8.4 keepTable "floor(n/2)" | n 에 보너스 포함 여부 | 보너스 포함 base 를 절반 → 이후 배수 평소대로(E72 와 일치) |
| 15 | RULES §7.1 / GDD 신기루 쌍둥이 `damageTakenPct` | 적용 순서 | 취약 다음, 표적 전(`attackDamage` 순서 고정) |
| 16 | DATA_SCHEMA §3.5 수정자 합산 | `bustDamagePct 0`(무그) + `×2`(과속 엔진), `keepBlockPct` 누적 | `MODIFIER_COMBINE`: pct 두 개는 100 기준 곱, keepBlockPct 합 후 100 상한, 불리언 OR, `ignoreFirstVibe` 충전 수 |
| 17 | GDD 유물·이벤트 효과가 기존 수정자로 표현 불가 | `REL_merge_glue`, `EV_glass_desert`, `EV_tarot_slug`, `REL_dealers_eye` | 확장 수정자 `mergedEdgeBonus`, `startSpikes`, `startForesight`, `vibeReveal` |
| 18 | RULES §10.2 reactive "지난 턴 배드 트립" | 의도는 적 턴 끝에 정해지므로 1턴 늦게 반응 | reactive 규칙은 **의도 선택 시 + 플레이어 턴 종료 직후** 재평가(교체 `reason:'react'`). 규칙이 고른 행동은 fallback 상태를 진행하지 않음 |
| 19 | RULES §10.1 | 공격 없는 복합 의도의 주 아이콘 | summon > vibe > defend > debuff > buff, 보조는 같은 순서의 다음 |
| 20 | DATA_SCHEMA `ignoreFirstVibe`, `REL_hex_breaker`/`REL_dealers_eye` | 대상 범위 | `VIBE_STATUSES` 양수 apply + 음수 `luck` op(플레이어 대상). 충전 = `player.vibeShield` |
| 21 | DATA_SCHEMA §9 Dose 필드 누적 방식 | 같은 필드 여러 단계 | 수정자는 합, 수치 필드는 가장 높은 도즈의 정의, 불리언 OR, 저주 목록 누적. `edgeBase` → `edgeBonus` 차분. `houseHp` 는 최종값(배율 미적용). `enemyStrength` = 전투 시작 힘. 봉인 = 가장 최근 비 starter 유물의 트리거·manual |
| 22 | GDD §6.1 7층 "정예 + 강한 전투/이벤트" vs 4층 "정예 + 전투" | 같은 템플릿 `eliteGuaranteed` | 둘 다 "나머지 combat"(7층 이벤트 없음) |
| 23 | GDD §6.1 9층 "휴식·상점 각 1 이상" | 노드 1개면 불가 | 휴식 |
| 24 | GDD §6.5 도즈 2 "5층에 정예 보장" | 템플릿 표현 | `restGuaranteed` 층에서 k≥2 면 휴식 다음으로 정예 1 |
| 25 | GDD §6.1 최종막 3층 | 경로 생성 | 단일 열(r1c1 → r2c1 → boss), 경로 rng 없음. 플래그 `skip_final_elite`(핏 보스 사무실) 면 정예 노드 생략 |
| 26 | GDD §6.1 "이벤트 재등장 금지" | 이벤트 소진 | 그 노드는 전투(그 층 풀) |
| 27 | DATA_SCHEMA §8 `chance.p` 실수 | RULES §6.4 정수 비교 | `rng.events.pct() < round(p×100)` |
| 28 | GDD §7.12 이벤트(전당포·코인 수집가·신기루 시장·고해소·타로·자판기 차기·가챠) | DSL op 부족 | 확장 R op `loseRelic`, `nextCombat`, `shop`; `combat.playerStatus`; `removeCoin{sameId}`·`scope:"allCurses"`; `addCoin{coin:"randomPool", weights}`; 런 `foresee` → 다음 전투 예지; 조건 var `pairs, curses, relicCount, act, dose` |
| 29 | RULES §13.4 상점 | 할인 대상·제거 횟수·소모품 슬롯 가득 | 할인은 코인·유물·소모품만(서비스 제외). `REL_croupier_badge` "+20%" = `shopDiscountPct −20`. 제거는 방문당 1회. 소모품 구매는 빈 슬롯 필요 |
| 30 | RULES §13.4 휴식 `ceil(maxHp×30/100)` | 부동소수 | `floor((maxHp×pct + 99)/100)`. 막 전환 25% 도 같은 식 |
| 31 | GDD §6.1 "막 보스 보상 뒤 휴식" vs "막 전환 25%" | | 막 전환마다 25% 회복. 최종 보스 승리는 보상 없이 즉시 victory |
| 32 | RULES §13.3 보스 "희귀 3택1" + 가중치 0/50/50 | | 가중치 0/50/50 그대로(희귀·전설 혼합) |
| 33 | DATA_SCHEMA §11.1 스냅샷 | 보상 풀·이벤트 수정자·다음 전투 효과·통계 확장 | 확장 키 `unlocks`, `runMods`, `nextCombat`, `rest`, `x`, `stats.*`(업적용), `reward.relicAuto/taken`, `shop.services/single`. `relicUses` 는 호환용으로 항상 `{}` |
| 34 | GDD §9.3 연출 속도 1×/1.5×/2× vs DATA_SCHEMA `settings.fastAnim` | | `settings.animSpeed ∈ {1,1.5,2}` 추가(마이그레이션 기본 1), `fastAnim` 유지(UI 는 animSpeed 사용) |
| 35 | rlyeh 서버 이름(`dsr_sid`, `rlyeh.json`) | | `tf_sid`, `tripflip.json`, serviceName `TRIPFLIP`. 정적 루트 `/` → `src/client/index.html` |
| 36 | ART §12.1 `consum_`·유물 24×24·이벤트 64×64 vs DATA_SCHEMA/GDD `item_`·16×16·320×100 | 에셋 ID·크기 | 콘텐츠 `art` 필드가 정본. 실제 `data/items.json` 은 ART 규칙 `consum_<slug>` 를 쓰므로 `assetIdFor('item')` 도 `consum_`. 크기는 매니페스트 `w/h` 를 따른다 |
| 64 | DATA_SCHEMA §10 업적 `custom` 이름 미정 | 계약 초안 이름과 실제 data(C2)가 다름 | **data 이름이 정본**(`CUSTOM_CONDS` 17개, §13.1). 계정 범위 업적(`ACH_first_flip` 등 scope account)은 런 종료 `applyRunEnd` 에서 stats 누적 **후** 평가 |
| 65 | DATA_SCHEMA §9 Act/Dose 필드 | 실제 data 에 `name`(도즈), `subtitle`·`bosses`·`events`·`skipEliteFlag`(막) 등 표시·참고 필드 추가 | 스키마 밖 추가 필드는 **무시**(오류·경고 아님). 엔진이 쓰는 값은 DATA_SCHEMA 필드뿐(막 보스는 `encounters[act].boss`, 정예 생략 플래그 이름은 `skip_final_elite` 고정) |
| 66 | 실제 `data/constants.json` 의 추가 키(`DOSES`, `STATUS_RANGE`, `STREAK_TIERS` 등) | | 얕은 병합으로 `content.constants` 에 노출되지만 엔진의 정본은 RULES·`acts.json doses`·constants.js 열거형. 값이 다르면 content 검증이 `BAD_RANGE` 경고(warning) |
| 37 | ART §12.4.8 의도 `rig`/`special`, 노드 `battle`/`treasure` vs RULES `vibe`/`stun`, NODE_TYPES `combat` | | 엔진 키는 RULES/NODE_TYPES, 아이콘 ID 매핑은 `assetIdFor`(vibe→rig, stun→special, combat→battle). treasure 노드 없음 |
| 38 | ART §10 착지 y=176 vs §5.4 테이블 행 168/204 | | 착지 목표 = `tableSlot(i)` 중심 |
| 39 | ART §10 블러 구간 프레임 위상 | 블러 시작 프레임 불연속 | 블러 마지막 프레임이 `BLUR_END_FRAME` 이 되도록 역산(시작 위상은 결과 따라 달라짐 — 블러라 보이지 않음). reduceFx 는 2틱/프레임, 길이 동일 |
| 40 | GDD §8.4 일일 "종족·도즈는 시드로 고정" | 범위 미정 | 처음부터 해금된 종족 중 1, 도즈 0~3 |
| 41 | GDD §8.3 `ACH_house_down` 보상 "에코 + 보스 유물 3" | `reward` 는 1개 | 해금은 콘텐츠의 `unlock.ach` 로 일반화(종족·코인·유물이 그 업적을 가리키면 해금). `reward` 는 추가 1개 |
| 42 | GDD §8.3 `ACH_first_bust` "코인 도감" 보상 | | reward type coin = 해금 + 도감 추가(잠긴 코인이 아니면 도감만 의미) |
| 43 | RULES §3.2 useItem "instant 로만" vs DATA_SCHEMA "I∪P" | | stage `ITEM` = I∪P(vision 제외), 배수·보너스 없음 |
| 44 | RULES §13.1 "패배 즉시 스냅샷 삭제" | 주체 | 런은 `outcome` 만 설정. 세이브의 `run = null` 은 `unlocks.applyRunEnd`(클라이언트 결과 화면)가 한다 |
| 45 | RULES §14 "pending 중 종료 시 선택 전으로" | 전투 상태는 pending 도 직렬화 가능 | 저장 시점 규칙: pending 이 null 일 때만 스냅샷 |
| 46 | DATA_SCHEMA §3.1 `discard/vanishCoin select` | 트리거·적 행동에서 choose | choose 는 코인 instant·소모품·manual 에서만, 그 외 random(`rng.combat`) |
| 47 | RULES §7 `flip last` "착지 직후면 자신" | 리토스·트리거 문맥의 last | `last` = 효과를 낸 코인 자신(트리거·소모품 문맥이면 테이블 마지막 코인) |
| 48 | RULES §4.4 `addCoin` temp 기본 true | 영구 추가 | `temp:false` → `pouchAdds` → 런 주머니. 런 문맥은 `to:"pouch"` 만 |
| 49 | GDD §4.4 손 최대 표시 8 vs HAND_MAX 10, `REL_echo_chamber` 손 상한 −2 | | 상한 `HAND_MAX + handMax`. 9~10장은 간격 32(§18.2) |
| 50 | DATA_SCHEMA §3.4 `perTurn`/`oncePerTurn` 카운트 시점 | | 필터 통과(발동) 시 증가 |
| 51 | GDD §7.2 "종족 코인은 common 취급 가중치" vs RULES "희귀도는 rarity 필드" | | `rarity` 필드 버킷에 넣는다(종족 코인 데이터가 common 이면 결과 동일) |
| 52 | RULES §13.3 소모품 보상 | 어떤 풀 | 전체 소모품 균등 `rng.rewards.pick` |
| 53 | DATA_SCHEMA `relic{kind:"any"}` | | common ∪ boss(event 제외) |
| 54 | RULES §7 `rewindTurn` | 저장 비용 | `rewindTurn` manual 유물 보유 시에만 `state.rewind` 저장. 되돌림에서 rng·relicUses 유지 |
| 55 | DATA_SCHEMA §10 업적 조건 `stat` 이름 미정 | | `stat` 은 §13.1 `RUN_STATS`/`ACCOUNT_STATS`(실제 data 가 쓰는 stat 은 전부 이 목록 안에 있음을 O0 가 확인), `custom` 은 #64 |
| 56 | DATA_SCHEMA §11 records/stats 병합 | 누적 카운터 병합 | 키별 max(합은 중복 집계 위험) |
| 57 | RULES §13.5 점수 `floors` | 정의 | `stats.floors` = 방문(선택)한 노드 수 |
| 58 | RULES §15 사례 번호 E67~E74 순서 뒤섞임 | | 번호 기준으로 매핑(§19.2). 총 74개 |
| 59 | GDD §6.5 도즈 8 "턴당 콜 0(종족 보정만)" | | 도즈 수정자 `calls −1`, `callsLeft = max(0, …)` |
| 60 | `constants.json` vs `DEFAULT_CONSTANTS` | 이중 정의 | content 가 DEFAULT 위에 얕은 병합. 값이 다르면 data 가 이김(테스트 픽스처는 동일 값) |
| 61 | RULES §2-1/§10.3 적 `combatStart` 와 소환 | | 소환 개체도 생성 직후 `combatStart` 1회 |
| 62 | GDD §7.7 `ITM_firecracker` "비공격" 등 소모품 대상 | 다수 적 | 소모품 `enemy` 대상은 `useItem.target`(생략 시 첫 생존 적) |
| 63 | ART §5.1 강화 표시 "앞면 강화 = 좌상단, 뒷면 = 우상단" vs "우상단 바깥" | | 앞면 좌상단(−3,−3), 뒷면 우상단(+28,−3) |

---

## 변경 이력
- 2026-12-26 opus(O0): v1.0 최초 작성(rlyeh 계약 구조 이식, TRIPFLIP 규칙으로 전면 재작성).

### 이벤트 상점 종료창 (FX11)
- 이벤트 효과 `{op:'shop'}` 로 상점이 열리면 `run.x.eventShop = {id, index, bought:[purchased…]}` 가 생기고 `run.event` 는 null, `run.shop` 에 `discountPct`·`single` 이 들어간다(`shopOpened.shop` 도 동일).
- 상점이 닫히면(`single` 첫 구매·`leaveShop`) 맵으로 가지 않고 `screen='event'`, `run.event = {id, chosen:index, result:<선택지 shopEndText|shopLeaveText>, success:null, toss:null, fx:[purchased…], shopEnd:true}` 로 복귀, `x.eventShop` 삭제. 이후 `proceed` → map. 세이브·이어하기 그대로 복원(이벤트 결과 화면이 `event.fx` 로 칩을 다시 만든다). 일반 이벤트도 `eventChoice`·`choose`(pending 해결)가 일으킨 효과 이벤트(`gold·hp·coinUpgraded·coinRemoved·relicGained…`)를 `run.event.fx` 에 누적한다(FX10) — pending 이 열린 동안은 세이브되지 않으므로(§18.1) 이어하기는 선택 직전으로 돌아간다.
- `data/events.json` 선택지에 `shopEndText`(구매함)·`shopLeaveText`(안 사고 나감) 선택 필드(없으면 기본 문구).
- 새 효과 이벤트: `foresightQueued{n}`, `nextCombatStatus{status,n}`, `combatQueued{encounter,playerStatus}`, `hp{max:true}`(최대 체력 변화).
