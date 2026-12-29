# 데이터 스키마와 효과 DSL (DATA_SCHEMA) — TRIPFLIP

- 버전: 1.0 / 작성자: fable / 날짜: 2026-12-26
- 모든 콘텐츠는 `data/` 아래 JSON(UTF-8, 주석 없음). 로더(`src/shared/content.js`)는 기동 시 전부 읽어 **스키마 검증**(필수 키·타입·ID 참조 무결성·op 단계 제약)을 하고, 실패 시 파일·ID·이유를 출력하고 중단한다. `test/data_validate.test.js` 가 같은 검증을 수행한다.
- 규칙 해석은 `RULES.md` 가 정본. 여기서는 **문법**만 정의한다. 타입 표기는 TypeScript 유사 표기.

## 0. ID 규칙
정규식 `^[A-Z]+_[a-z0-9_]+$`.
| 접두 | 종류 |
|---|---|
| `BAS_` `CUR_` `COM_` `UNC_` `RAR_` | 코인(기본·저주·일반·희귀·전설) |
| `GLM_` `MOG_` `CAR_` `ZIZ_` `NUL_` `ECH_` | 종족 전용 코인(접두 = 종족 약어) |
| `SP_` | 종족 |
| `REL_` | 유물 |
| `ITM_` | 소모품 |
| `EN_` `EL_` `BOSS_` | 적 일반·정예·보스 |
| `EV_` | 이벤트 |
| `ACH_` | 업적 |
| `AV_` | 아바타 |
| `ACT_` | 막 정의 |
에셋 ID 는 소문자 `종류_슬러그`, 슬러그 = 콘텐츠 ID 전체를 소문자로(`BAS_jab` → `coin_bas_jab`; 엠블럼 파일은 `coin_bas_jab_h/_t`, `EN_slime_slot` → `alien_slime_slot`(접두 `en_` 생략), `BOSS_the_house` → `boss_the_house`, `REL_insurance` → `relic_insurance`, `ITM_` → `item_`, `SP_moog` → `species_moog`/`portrait_moog`, `EV_` → `event_`). 규칙 정본은 `ART_BIBLE.md §12.1`. 코인 인스턴스 ID 는 `k<n>`(런 내 유일), 적 인스턴스 `e<slot>`.

## 1. 파일 목록
| 파일 | 내용 | 최상위 |
|---|---|---|
| `data/coins.json` | 코인 90 | `{ "coins": Coin[] }` |
| `data/species.json` | 종족 6 | `{ "species": Species[] }` |
| `data/relics.json` | 유물 60 | `{ "relics": Relic[] }` |
| `data/items.json` | 소모품 15 | `{ "items": Item[] }` |
| `data/enemies.json` | 일반 30 + 정예 12 + 인카운터 | `{ "enemies": Enemy[], "encounters": EncounterTable }` |
| `data/bosses.json` | 보스 7 | `{ "bosses": Enemy[] }` |
| `data/events.json` | 이벤트 25 | `{ "events": Event[] }` |
| `data/acts.json` | 막 4·층 템플릿·도즈 | `{ "acts": Act[], "doses": Dose[] }` |
| `data/achievements.json` | 업적 30 | `{ "achievements": Achievement[] }` |
| `data/assets_manifest.json` | 에셋 ID → 파일·크기·상태 | `{ "palette": string[], "assets": Asset[] }` |
| `data/constants.json` | 튜닝 상수 | `Constants` |

## 2. 공통 타입
```ts
type Face = "H"|"T"|"E";
type Tag = "strike"|"guard"|"luck"|"trick"|"combo"|"trip"|"vision"|"edge";
type StatusKey = "strength"|"dexterity"|"weak"|"vulnerable"|"frail"|"melt"|"spikes"|"regen"|"stun"|"marked"
               | "blessed"|"jinx"|"glitch"|"hex"|"dazed"|"tilt"|"chill"|"hype";
type Target = "self"|"player"|"enemy"|"allEnemies"|"randomEnemy"|"allAllies"|"owner";
// self: 효과 주체(코인=플레이어, 적 행동=그 적). enemy: 코인 사용 시 선택한 적. owner: 트리거 소유자(비전=플레이어, 적 트리거=그 적).
type Rarity = "basic"|"curse"|"common"|"uncommon"|"rare";
type SpeciesId = "SP_glim"|"SP_moog"|"SP_carapace"|"SP_zizi"|"SP_null"|"SP_echo";
type Phase = "I"|"P";   // instant | payout (코인 면 효과 목록 구분)
```

## 3. 효과 DSL — Effect 객체
모든 효과는 `{ "op": string, ...인자 }`. 숫자 인자는 정수. `target` 생략 시 op 별 기본값. 코인은 `target:"enemy"` = 선택한 적, 적 행동은 `target:"player"` 명시.

### 3.1 op 목록(단계: I=instant, P=payout, R=런, B=적 행동, T=트리거 효과(유물·비전·적 트리거 — I∪P∪B 허용))
| op | 인자(기본값) | 기본 target | 단계 | 비고 |
|---|---|---|---|---|
| `damage` | `n, times=1, ignoreBlock=false, nonAttack=false, scale?, timesScale?` | enemy / player | P, B, T | RULES §7.1 |
| `block` | `n, scale?` | self | P, B, T | §7.3 |
| `heal` | `n, scale?` | self | P, B, R, T | |
| `loseHp` | `n` | self | I, P, B, R, T | |
| `maxHp` | `n` | self | R, P, T | |
| `apply` | `status, n, scale?` | enemy / player | I, P, B, T | `status:"blessed"|"jinx"|"glitch"|"hex"|"dazed"|"tilt"|"chill"|"hype"` 는 target 무시(플레이어) |
| `cleanse` | `status: StatusKey\|"debuffs"` | self | I, P, B, T | |
| `doubleStatus` | `status` | enemy | P, T | |
| `draw` | `n` | — | I, T | |
| `mojo` | `n` | — | I, T | |
| `luck` | `n` | — | I, B, T | |
| `trip` | `n` | — | I, T | 버스트 판정 없음 |
| `calls` | `n` | — | I, T | |
| `flip` | `target: "last"\|"prev"\|"choose"\|"allTails"\|"allHeads"\|"all"` | — | I, T | |
| `retoss` | `target: "last"\|"prev"\|"choose"\|"allTails"` | — | I, T | |
| `clone` | `target: "last"\|"prev", n=1` | — | I, T | |
| `vanishCoin` | `from: "hand"\|"table"\|"self", n=1, select="choose"\|"random"` | — | I, T | |
| `discard` | `n, select="choose"\|"random"` | — | I, T | |
| `addCoin` | `coin: string, to="hand"\|"draw"\|"discard"\|"pouch", n=1, temp=true, up?: {H?:0\|1, T?:0\|1}` | — | I, R, T | R 에서는 `to:"pouch"` 만 |
| `vision` | `triggers: Trigger[]` | — | I | `instant` 의 유일한 op. 트리거 `on` 은 §3.4 중 B 소유 불가 항목 |
| `foresee` | `n` | — | I, R, T | |
| `cancelBust` | — | — | T(`beforeBust` 전용) | RULES §8.4-1 |
| `keepTable` | — | — | T(`beforeBust` 전용) | 버스트 시 테이블 상실 대신 판돈 절반(floor) 지급 후 상실(유물용) |
| `summon` | `enemy, n=1` | — | B, T | |
| `gold` | `n` | — | R, P, T | |
| `relic` | `kind="common"\|"boss"\|"any", id?` | — | R | |
| `item` | `id?` | — | R, T | |
| `coinChoice` | `count=3, rarity?: Rarity, species=true` | — | R | 건너뛰기 가능 |
| `upgradeFace` | `scope="choose"\|"random", face="H"\|"T"\|"any"` | — | R | |
| `removeCoin` | `scope="choose", n=1` | — | R | |
| `mergeCoin` | — | — | R | |
| `transformCoin` | `scope="choose"\|"random", rarity?: Rarity, face?: "H"\|"T"` | — | R | `face` 지정 = 리포지(그 면만 다른 코인의 같은 면으로) |
| `swapFaces` | `scope="choose"` | — | R | H↔T 영구 교환 |
| `combat` | `encounter: string[], rewards?: { gold?: number, coinChoice?: boolean, relic?: "common"\|"boss", item?: boolean }` | — | R | |
| `setFlag` | `flag` | — | R | |
| `modifier` | `key: ModifierKey, n` | — | R | 런 영구 수정자(이벤트 "선 정원" 등) |
| `rewindTurn` | — | — | 유물 `manual` 전용 | RULES §7 표. 턴 시작 상태로 되돌림(난수 제외) |
| `if` | `cond, then: Effect[], else?: Effect[]` | — | 전부 | |
| `repeat` | `n, effects: Effect[], scale?` | — | 전부 | |

### 3.2 스케일 객체
```json
{ "by": "<source>", "mul": 1, "div": 1, "consume": false, "min": 0, "max": 999 }
```
`N = clamp(n + floor(src × mul / div), min, max)`.
| `by` | 값 | consume |
|---|---|---|
| `trip` | 현재 트립 | 예(0 으로) |
| `luck` | 현재 행운(음수 가능 → `abs` 옵션 `"abs": true`) | 예 |
| `streak` | 현재 스트릭(RULES §9.1; payout 에서는 그 코인 위치 기준이 아니라 **정산 시점 테이블 끝 기준** — 콘텐츠 주의) | 아니오 |
| `streakAt` | 그 코인이 착지했을 때의 스트릭(테이블 코인에 `streakAt` 기록) | 아니오 |
| `headsOnTable` / `tailsOnTable` / `edgesOnTable` / `tableCount` | 테이블 면 수(E 는 edges 에만) | 아니오 |
| `block` | 주체 방어도 | 예 |
| `mojo` | 현재 모조 | 예 |
| `missingHp` | `maxHp − hp` | 아니오 |
| `strength` | 주체 힘 | 아니오 |
| `handSize` | 손 수 | 아니오 |
| `callsLeft` | 남은 콜 | 예 |
| `targetStatus:<key>` | 대상 상태 스택 | 예 |
| `stacks` | 비전 스택(비전 트리거 내부, 자동 적용이므로 명시 불필요) | 아니오 |

### 3.3 조건 객체
```json
{ "var": "<source>", "op": ">=", "value": 5 }
{ "all": [cond, cond] }   { "any": [cond, cond] }   { "not": cond }   { "pattern": "HHT" }
```
`var` = §3.2 소스 전부 + `hp, hpPct, turn, enemyCount, targetHp, targetHpPct, face(1=H,2=T,3=E), called, hit, pushed, trip, tripSafe, luck, foresight, lastFace, gold, maxHp, pouchSize, hasFlag:<f>, hasRelic:<id>`. 적 `reactive` AI 전용 추가: `playerTrip, playerLuck, playerBlock, playerHpPct, lastTurnBusts, lastTurnTosses, lastTurnHeads, lastTurnTails, lastTurnEdges`. `op ∈ {"<","<=","==",">=",">","!="}`. `pattern` 은 면 문자열 접미사(RULES §9.3).

### 3.4 트리거 객체
```json
{ "on": "<event>", "filter": { "face": "H", "pushed": true, "called": true, "hit": true, "min": 3, "tag": "strike" }, "effects": Effect[], "once": false }
```
| `on` | 시점(RULES) | 소유 가능 | filter |
|---|---|---|---|
| `combatStart` | §2-1/4 | 유물, 적, 종족 | |
| `turnStart` | §3.1-6 / 적 §3.7-3 | 비전, 유물, 적, 종족 | |
| `turnEnd` | §3.6-1 / 적 §3.7-5 | 비전, 유물, 적, 종족 | |
| `tossed` | §3.3-8 | 비전, 유물, 종족 | `face, pushed, called, hit, tag` (AND) |
| `streak` | §3.3-6 | 비전, 유물, 종족 | `min`(스트릭 ≥ min) |
| `edge` | §11-4 | 비전, 유물 | |
| `call` | §12-3 | 비전, 유물, 종족 | `hit` |
| `cloned` | §7.6 복제 코인이 테이블에 놓인 직후 | 비전, 유물, 종족 | |
| `beforeCashout` / `afterCashout` | §3.5-1 / -5 | 비전, 유물, 종족 | |
| `beforeBust` / `afterBust` | §8.4-1 / -5 | 유물, 비전, 종족 | |
| `shuffle` | §4.2 | 유물 | |
| `enemyKilled` | §13.1 | 유물, 비전 | |
| `allyKilled` / `damageTaken` / `death` | §13.1 / §7.1 | 적(유물은 damageTaken 가능) | |
| `playerBust` / `playerEdge` / `playerCashout` | §10.3 | 적 | |
| `combatEnd` | §13.2-1 | 유물 | |
| `rest` / `pickup` / `shop` | 휴식 직전 / 획득 즉시 1회 / 상점 진입 | 유물 | |
`once:true` 는 전투당 1회. 비전 트리거의 모든 `n` 은 스택 수를 곱한다.

### 3.5 수정자 객체(`modifiers`, 유물·종족·도즈·이벤트 공용, 합산)
```json
{ "maxHp": 12, "mojoPerTurn": 1, "firstTurnMojo": 1, "drawPerTurn": 1, "firstTurnDraw": 0, "handMax": 0, "tableMax": 0,
  "luckBase": 10, "luckPerTurn": 0, "headsBonus": 0, "edgeBonus": 5, "tripSafe": 1, "tripMulBonus": 0,
  "calls": 1, "callMulPct": 0, "streakBonus": 1, "keepBlockPct": 50, "bustDamagePct": 100,
  "tailsBonus": 2, "headsPayoutBonus": 0, "payoutBonus": 0,
  "damageTakenFlat": 0, "damageTakenPct": 100, "shopDiscountPct": 20, "rewardChoices": 1,
  "rarityDelta": { "common": -10, "rare": 10 }, "restHealBonus": 15, "goldBonusPct": 25, "skipGoldBonus": 10,
  "itemSlots": 1, "ignoreFirstVibe": true, "tiltImmune": true, "noTrip": true, "dazedOnBust": 1, "swapAllFaces": true }
```
`once:true` 외에 트리거 객체는 `oncePerTurn?: boolean`, `perTurn?: number`(턴당 n회) 도 가진다(§5).
| 키 | 의미 |
|---|---|
| `tripMulBonus` | 트립 배수 분자 가산(과열과 동일 효과, 영구) |
| `callMulPct` | 콜 배수 150 → `150 + callMulPct`(더블 오어 낫싱 +50) |
| `bustDamagePct` | 버스트 자해 배율(0 = 없음, 200 = 2배) |
| `tailsBonus`/`headsPayoutBonus`/`payoutBonus` | 뒷면/앞면/모든 payout 첫 수치 가산 |
| `damageTakenPct` | 적 전용: 받는 공격 피해 배율(허상) |
| `ignoreFirstVibe` | 전투마다 첫 `hex/jinx/glitch/tilt`·음수 `luck` 1회 무시 |
| `noTrip` | 트립이 오르지 않음(수도승 방석) |
| `dazedOnBust` | 버스트 시 혼미 n(무그) |
| `swapAllFaces` | 모든 코인의 H/T 면 정의를 바꿔 해석(깨진 거울). `heads` 확률은 그대로 |

## 4. 코인(`coins.json`)
```ts
interface FaceDef { instant?: Effect[]; payout?: Effect[]; text: string; }   // 둘 중 하나 이상(저주 H "없음"은 둘 다 빈 배열 허용)
interface Coin {
  id: string; name: string; rarity: Rarity;
  species: SpeciesId | null;        // 종족 전용이면 ID, 아니면 null
  cost: 0|1|2|3; heads: number;     // 20~80 (저주·기본 50)
  edge?: number;                    // 기본 2, 0~50
  trip?: number;                    // 기본 1, 0~3
  tags: Tag[];                      // 1~3개
  faces: { H: FaceDef; T: FaceDef; E?: FaceDef };
  up?: { H?: Partial<FaceDef>; T?: Partial<FaceDef>; E?: Partial<FaceDef>; cost?: number; heads?: number; edge?: number };
                                    // 면별 강화: 해당 면 FaceDef 를 덮어쓴다(부분 병합: instant/payout/text 각각). cost/heads/edge 는 양면 강화(합성) 시에만 적용
  retain?: boolean; vanish?: boolean;
  unlock?: { ach?: string };        // 업적 해금 코인(없으면 처음부터 풀에)
  art: string; flavor?: string;
}
```
검증: `faces.H`·`faces.T` 필수. `instant` 에는 단계 I 허용 op 만, `payout` 에는 P 만(`if/repeat` 내부도 검사). `vision` 은 `instant` 단독. `rarity:"curse"` 는 `up` 금지, `species` null. `species` 가 있으면 접두가 종족 약어와 일치. `E` 면이 없는 코인의 `edge` 는 기본 2 를 넘을 수 있다(양면 동시 발동 강화형).

### 4.1 예시 — 뒷면 특화·조건(눌 먹통 북)
```json
{ "id": "NUL_void_drum", "name": "먹통 북", "rarity": "common", "species": "SP_null", "cost": 2, "heads": 50, "tags": ["strike","combo"],
  "faces": {
    "H": { "payout": [ { "op": "block", "n": 5 } ], "text": "방어 5" },
    "T": { "payout": [ { "op": "if", "cond": { "pattern": "TTT" },
                         "then": [ { "op": "damage", "n": 12, "target": "allEnemies" } ],
                         "else": [ { "op": "damage", "n": 4 } ] } ], "text": "피해 4 (TTT: 모두 12)" } },
  "up": { "H": { "payout": [ { "op": "block", "n": 8 } ], "text": "방어 8" },
          "T": { "payout": [ { "op": "if", "cond": { "pattern": "TTT" }, "then": [ { "op": "damage", "n": 16, "target": "allEnemies" } ], "else": [ { "op": "damage", "n": 6 } ] } ], "text": "피해 6 (TTT: 모두 16)" } },
  "art": "coin_nul_void_drum", "flavor": "두드리면 아무 소리도 안 난다. 그게 소리다." }
```
### 4.2 예시 — 가장자리 전용 면·보존
```json
{ "id": "RAR_golden_edge", "name": "황금 가장자리", "rarity": "rare", "species": null, "cost": 1, "heads": 50, "edge": 20, "tags": ["edge","strike","guard"],
  "faces": {
    "H": { "payout": [ { "op": "damage", "n": 6 } ], "text": "피해 6" },
    "T": { "payout": [ { "op": "block", "n": 6 } ], "text": "방어 6" },
    "E": { "instant": [ { "op": "mojo", "n": 1 } ], "payout": [ { "op": "damage", "n": 12 }, { "op": "block", "n": 12 } ], "text": "피해 12·방어 12·모조 +1" } },
  "up": { "H": { "payout": [ { "op": "damage", "n": 9 } ], "text": "피해 9" }, "T": { "payout": [ { "op": "block", "n": 9 } ], "text": "방어 9" },
          "E": { "payout": [ { "op": "damage", "n": 18 }, { "op": "block", "n": 18 } ], "text": "피해 18·방어 18·모조 +1" } },
  "unlock": { "ach": "ACH_edge_10" }, "art": "coin_rar_golden_edge" }
```
```json
{ "id": "RAR_infinity_coin", "name": "눌러앉은 코인", "rarity": "rare", "species": null, "cost": 1, "heads": 50, "tags": ["strike"], "retain": true,
  "faces": { "H": { "payout": [ { "op": "damage", "n": 7 } ], "text": "피해 7" }, "T": { "payout": [ { "op": "damage", "n": 7 } ], "text": "피해 7" } },
  "up": { "H": { "payout": [ { "op": "damage", "n": 10 } ], "text": "피해 10" }, "T": { "payout": [ { "op": "damage", "n": 10 } ], "text": "피해 10" } },
  "art": "coin_rar_infinity_coin" }
```
### 4.3 예시 — 저주
```json
{ "id": "CUR_lead_slug", "name": "납 조각", "rarity": "curse", "species": null, "cost": 0, "heads": 50, "tags": ["trip"],
  "faces": { "H": { "text": "없음" }, "T": { "instant": [ { "op": "trip", "n": 1 }, { "op": "luck", "n": -5 } ], "text": "트립 +1, 행운 −5" } },
  "art": "coin_cur_lead_slug" }
```

## 5. 종족(`species.json`)
```ts
interface Species {
  id: SpeciesId; name: string; subtitle: string; maxHp: number;      // 50~100
  relic: string;                                                     // 시작 유물(kind:"starter", species 일치)
  pouch: { id: string; count: number }[];                            // 합 10
  // FX70: modifiers·triggers(옛 종족 패시브) 없음 — 종족 효과는 시작 유물(relic)의 modifiers·triggers 에 있다
  unlock: { ach?: string };                                          // 없으면 처음부터
  sprite: string; portrait: string; desc: string; flavor?: string;
}
```
예시(무그):
```json
{ "id": "SP_moog", "name": "무그", "subtitle": "탐욕 배수형", "maxHp": 75, "relic": "REL_spore_cap",
  "pouch": [ { "id": "BAS_jab", "count": 3 }, { "id": "BAS_shell", "count": 2 }, { "id": "BAS_penny", "count": 1 },
             { "id": "MOG_spore_bomb", "count": 1 }, { "id": "MOG_mushroom_drum", "count": 1 }, { "id": "MOG_chill_spore", "count": 1 }, { "id": "MOG_cap_shield", "count": 1 } ],
  "modifiers": { "tripSafe": 1, "bustDamagePct": 0, "dazedOnBust": 1 }, "unlock": {},
  "sprite": "species_moog", "portrait": "portrait_moog", "desc": "안전선 5. 배드 트립 자해 없음(대신 혼미 1)." }
```
지지의 "스트릭 ≥3 시 모조 +1(턴당 1회)" 는 `triggers: [{ "on": "streak", "filter": { "min": 3 }, "oncePerTurn": true, "effects": [ { "op": "mojo", "n": 1 } ] }]` — 트리거 객체는 `oncePerTurn?: boolean` 도 허용(비전·유물 공통). 눌의 "뒷면 착지 시 트립 −1(턴당 2회)" 는 `{ "on": "tossed", "filter": { "face": "T" }, "perTurn": 2, "effects": [ { "op": "trip", "n": -1 } ] }` (`perTurn: n` = 턴당 n회).

## 6. 유물(`relics.json`)·소모품(`items.json`)
```ts
interface Relic {
  id: string; name: string; kind: "starter"|"common"|"boss"|"event"; species?: SpeciesId;   // starter 는 species 필수
  text: string; art: string; flavor?: string;
  triggers?: Trigger[]; modifiers?: Modifiers;
  manual?: { label: string; perCombat: number; effects: Effect[] };   // 수동 버튼(플립 장갑·리토스 토큰·시간 고리). effects 는 단계 I
  unlock?: { ach?: string };
}
interface Item {
  id: string; name: string; text: string; art: string; price: number;   // 40~60
  effects: Effect[];                                                     // 단계 I∪P 의 op(전투 중 즉시 해결, 트립·콜 배수 없음 — 트리거 효과와 같은 규칙). 대상 선택이 필요하면 choose 가 pending 을 만든다
  target?: "none"|"tableCoin";                                           // tableCoin = 선택 코인 대상(flip/retoss choose)
}
```
예시:
```json
{ "id": "REL_mojo_jar", "name": "모조 단지", "kind": "common", "text": "턴당 모조 +1, 안전선 −1.", "art": "relic_mojo_jar",
  "modifiers": { "mojoPerTurn": 1, "tripSafe": -1 } }
```
```json
{ "id": "REL_flip_glove", "name": "플립 장갑", "kind": "common", "text": "전투마다 1회: 테이블 코인 하나를 뒤집는다.", "art": "relic_flip_glove",
  "manual": { "label": "뒤집기", "perCombat": 1, "effects": [ { "op": "flip", "target": "choose" } ] } }
```
```json
{ "id": "ITM_mirror_candy", "name": "거울 사탕", "text": "코인 하나를 뒤집는다.", "art": "item_mirror_candy", "price": 50, "target": "tableCoin",
  "effects": [ { "op": "flip", "target": "choose" } ] }
```

## 7. 적(`enemies.json`, `bosses.json`)
```ts
interface Enemy {
  id: string; name: string; kind: "normal"|"elite"|"boss"; act: 0|1|2|3|4;   // 0=공용, 4=최종
  hp: number; size: "normal"|"elite"|"boss";                                 // 스프라이트는 전부 64×64(ART_BIBLE §4.4). elite = 오라 표시, boss = 본체 + 위성 2
  party?: string[];                                                          // 다개체 보스 대표 항목: 실제 등장 개체 ID 목록(§7 아래 설명)
  immune?: StatusKey[]; modifiers?: { damageTakenPct?: number };
  moves: { [moveId: string]: Move };
  ai: AI;
  triggers?: Trigger[];     // combatStart, turnStart, turnEnd, allyKilled, damageTaken, death, playerBust, playerEdge, playerCashout
  art: string; portrait?: string; flavor?: string;
  lines?: BossLines;        // 보스 대사(FX4/DY-05): 대표 보스(kind "boss", party 의 개체가 아닌 것)는 scene·intro·death·win 필수
                            // 정예(kind "elite")는 { intro } 만(TXT3): 전투 시작 타이틀 카드 `정예 — 이름` 의 부제 1줄(≤40자, 캐릭터 말투, quote 와 다른 문장). 일반 적은 없음
}
interface BossLines {       // 전부 한 줄 문자열(≤ 80자). 컷인은 전투 시작·페이즈 진입·보스 격파 때 초상화와 함께 뜬다(스킵 가능)
  scene: string;            // 등장 서술(전투 시작 띠의 부제)
  intro: string;            // 등장 대사(첫 만남에만 컷인)
  phase2?: string; phase3?: string;   // phased AI 의 2·3단계 진입 대사(phase 수만큼 필수)
  ally?: string;            // 다개체 보스(party)에서 한 개체가 쓰러졌을 때
  edge?: string;            // 가장자리를 봤을 때(하우스, 현재 미사용)
  death: string;            // 격파 한 줄
  win: string;              // 플레이어를 쓰러뜨렸을 때(결과 화면 사망 카드)
}
interface Move { name: string; effects: Effect[]; hidden?: boolean; }           // effects 단계 B
type AI =
  | { type: "sequence"; moves: string[]; loop: boolean; startIndex?: number }
  | { type: "weighted"; moves: { id: string; w: number; maxRepeat?: number }[] }
  | { type: "phased"; phases: { id: string; until?: Cond; onEnter?: Effect[]; ai: AI }[] }
  | { type: "reactive"; rules: { when: Cond; move: string }[]; fallback: AI };
interface EncounterTable {
  [act: "1"|"2"|"3"|"4"]: { weak: string[][]; strong: string[][]; elite: string[][]; boss: string[] };   // boss: 막 보스 후보(1~2)
}
```
예시 인카운터(1막):
```json
"1": { "weak": [["EN_slime_slot"],["EN_spore_puff"],["EN_neon_tadpole","EN_neon_tadpole","EN_neon_tadpole"],["EN_drip_bat","EN_lantern_jelly"]],
       "strong": [["EN_moon_snail"],["EN_gloop_twins","EN_gloop_twins"],["EN_mush_knight"],["EN_cap_dancer","EN_spore_puff"],["EN_puddle_mime"]],
       "elite": [["EL_mush_shaman"],["EL_slot_golem"],["EL_moon_rabbit"],["EL_gloop_mother"]],
       "boss": ["BOSS_slime_croupier","BOSS_moon_moth"] }
```
최종(4): `weak:[]`, `strong:[]`, `elite:[["EL_pit_boss"]]`, `boss:["BOSS_the_house"]`. 쌍둥이·성가대 같은 다개체 보스는 `boss` 항목이 배열의 배열이 아니라 **대표 ID** 이고, 대표 적의 `party: string[]` 필드로 동반 개체를 정의한다(`BOSS_mirage_twins` → `party:["BOSS_mirage_twins_l","BOSS_mirage_twins_r"]`; 대표 ID 자체는 전투에 등장하지 않는 메타 항목, `kind:"boss"`, `hp` 는 합계 표시용).

### 7.1 서사 컷 데이터(`flavor.json`, FX4)
`intro.scenes[]`(첫 런 시작 컷: `{bg?|portrait?, who?, lines[]}` 3~4장면) · `ending.victory.lines`(하우스 격파 3~5줄) · `ending.epilogues`(도즈별 후일담, 첫 줄만 컷 끝에 덧붙임) · `speciesVictory[SP_*]`(종족별 엔딩 한 줄) · `deathLines.{byBoss,byElite,byAct,bySpecies}`(사망 카드: 쓰러뜨린 쪽 한마디 + 종족의 "다음 생에" 한 줄) · `actBridge[ACT_2..4]`(막 전환 때 하우스의 쪽지) · `loreTips[]`(허브 팁에 규칙 팁 2 : 세계관 1 로 섞임). 선택·순수 로직은 `src/client/story.js`, 테스트 `test/client/story.test.js`. '봤음' 기록은 `settings.tutorialSeen` 의 `cutIntro`·`cutEnd`·`cutBoss<보스슬러그>` 키(세이브 스키마 변경 없음, 64키 한도 테스트 포함).

## 8. 이벤트(`events.json`)
```ts
interface Event {
  id: string; name: string; art: string;           // event_<slug>
  text: string[]; acts?: (1|2|3|4)[];               // 등장 막(없으면 1~3 공용)
  choices: {
    label: string; require?: Cond;                  // var: gold, hp, maxHp, pouchSize, hasRelic:<id>, hasFlag:<f>
    refs?: { text: string; nth?: number } & ({ coin: string } | { relic: string } | { item: string } | { cat: string })[];  // FX56: 라벨 속 구절(text, nth 번째 등장) → 가리키면 카드가 뜨는 코인·유물·소모품 id 또는 범주(cat: coin_rare|coin_uncommon|coin_any|coin_curse|xform_rare|xform_uncommon|item_random|<common|uncommon|boss|curse>_relic). 효과(effects·chance 양쪽)가 주는 고정 id·범주는 전부 있어야 한다(test/client/fx56_event_refs.test.js). 정본 도출: client/runscreens/eventrefs.js deriveRefs
    effects: Effect[];                              // 단계 R
    resultText: string;
    chance?: { p: number; effects: Effect[]; resultText: string; else: Effect[]; elseText: string; tossFx?: boolean };  // rng.events, p∈(0,1). tossFx = 코인 토스 연출로 표시
  }[];
}
```
예시:
```json
{ "id": "EV_street_flipper", "name": "길거리 플리퍼", "art": "event_street_flipper",
  "text": ["눈이 세 개인 외계인이 코인을 튕기며 말한다. \"앞이냐 뒤냐. 30 걸어.\""],
  "choices": [
    { "label": "30골드 걸기 (맞으면 90골드)", "require": { "var": "gold", "op": ">=", "value": 30 },
      "effects": [ { "op": "gold", "n": -30 } ],
      "chance": { "p": 0.5, "effects": [ { "op": "gold", "n": 90 } ], "resultText": "맞았다! 외계인이 눈 세 개를 다 감는다.",
                  "else": [], "elseText": "틀렸다. 외계인이 코인을 삼킨다.", "tossFx": true }, "resultText": "" },
    { "label": "거절", "effects": [], "resultText": "\"운이 없는 게 아니라 용기가 없는 거야.\"" } ] }
```

## 9. 막·층 템플릿·도즈(`acts.json`)과 생성된 런 맵
```ts
interface Act { id: "ACT_1"|"ACT_2"|"ACT_3"|"ACT_4"; n: 1|2|3|4; title: string; rows: number;      // 10, 10, 10, 3
                rowTemplates: RowTemplate[];      // 길이 rows−1 (보스 층 제외). 최종: ["rest","elite"]
                bg: string; bgm: string; bossBgm: string; shopkeeper: string; }
type RowTemplate = "combatWeak" | "combatWeakOrEvent" | "shopGuaranteed" | "eliteGuaranteed" | "restGuaranteed" | "combatStrongOrEvent" | "shopOrRestOnly" | "rest" | "elite";
interface Dose { n: 1..10; text: string; modifiers?: Modifiers; enemyHpPct?: number; bossHpPct?: number; bossDmgPct?: number; startGold?: number;
                 extraElite?: boolean; restHealPct?: number; edgeBase?: number; startCurse?: string; enemyStrength?: number; houseHp?: number; sealRelic?: boolean; }
```
생성된 맵(런 스냅샷 안, `rng.map` 으로 결정):
```ts
interface RunMap { act: number; rows: number;
  nodes: { id: string; row: number; col: number; type: "combat"|"elite"|"rest"|"shop"|"event"|"boss";
           next: string[]; encounter?: string[]; event?: string; visited: boolean }[];
  start: string[]; bossId: string; }
```
노드 ID `r<row>c<col>`, 보스 `boss`. 타입 배정 규칙은 GDD §6.1.

## 10. 업적(`achievements.json`)·에셋·상수
```ts
interface Achievement { id: string; name: string; text: string; icon: string;
  cond: { stat: string; op: ">="|"=="; value: number; scope: "run"|"account"|"combat"|"turn" } | { custom: string };   // custom = 엔진 내 이름(예 "all_tails_cashout")
  reward?: { type: "species"|"coin"|"relic"|"avatar"|"title"; id: string }; }
interface Asset { id: string; kind: "coin"|"species"|"portrait"|"alien"|"boss"|"npc"|"relic"|"item"|"icon"|"bg"|"event"|"fx"|"ui"|"logo"|"badge";
  w: number; h: number; file?: string; frames?: number; status: "placeholder"|"generated"|"final"; prompt?: string; license?: string; }
```
`constants.json`(정본 값은 RULES §1·§13):
```json
{ "BASE_MOJO": 3, "BASE_DRAW": 5, "HAND_MAX": 10, "TABLE_MAX": 10, "LUCK_MIN": -60, "LUCK_MAX": 60, "P_MIN": 5, "P_MAX": 95,
  "EDGE_BASE": 2, "EDGE_MAX": 50, "TRIP_SAFE": 4, "TRIP_MAX": 12, "BUST_STEP": 20, "BUST_CAP": 95, "PUSH_TRIP": 2,
  "CALLS_PER_TURN": 1, "CALL_MUL_PCT": 150, "STREAK_BONUS": 2, "ENEMY_MAX": 3, "ITEM_SLOTS": 3, "MAX_TRIGGER_DEPTH": 16,
  "START_GOLD": 99, "REST_HEAL_PCT": 30, "ACT_HEAL_PCT": 25, "REMOVE_BASE": 60, "REMOVE_STEP": 20, "SKIP_GOLD": 5,
  "GOLD": { "normal": [10, 18], "elite": [25, 35], "boss": [70, 90] },
  "ITEM_DROP_PCT": { "normal": 25, "elite": 50 },
  "RARITY_WEIGHTS": { "normal": { "common": 62, "uncommon": 31, "rare": 7 }, "elite": { "common": 50, "uncommon": 38, "rare": 12 }, "boss": { "common": 0, "uncommon": 50, "rare": 50 } },
  "SHOP": { "coinPrice": { "common": 45, "uncommon": 70, "rare": 110 }, "relicPrice": { "common": 140, "boss": 200 }, "coins": [3, 1, 1], "items": 3,
            "service": { "upgrade": 75, "merge": 50, "reforge": 45 } },
  "SCORE": { "kill": 10, "elite": 50, "boss": 200, "floor": 5, "hpMul": 2, "goldDiv": 2, "edge": 25, "streak": 15, "timeBase": 2700, "timeDiv": 10 },
  "RUN_ROWS": { "act": 10, "final": 3 }, "MAP_COLS": 3 }
```

## 11. 세이브 블롭(`/api/save`, 1개 JSON, ≤ 256KB)
```json
{
  "version": 1,
  "updatedAt": 1766700000000,
  "profile": { "nick": "플리퍼", "avatar": "AV_glim", "createdAt": 0, "ageConfirmed": true, "title": null },
  "unlocks": { "species": ["SP_glim","SP_moog","SP_carapace","SP_zizi"], "coins": [], "relics": [], "avatars": ["AV_default"], "titles": [], "doseMax": 0, "daily": false },
  "codex": { "coins": ["BAS_jab"], "relics": [], "items": [], "enemies": ["EN_slime_slot"], "species": ["SP_glim"] },
  "achievements": { "ACH_first_flip": 1766700000000 },
  "records": { "SP_glim": { "0": { "runs": 3, "wins": 1, "bestScore": 2310, "bestTimeSec": 1890, "bestFloor": 33 } } },
  "stats": { "runs": 3, "wins": 1, "tosses": 412, "heads": 215, "tails": 190, "edges": 7, "busts": 11, "calls": 40, "callHits": 27,
             "maxStreak": 5, "maxTrip": 9, "kills": 61, "gold": 1210, "playSec": 5400 },
  "daily": { "2026-12-26": { "score": 1800, "outcome": "defeat", "floor": 21 } },
  "run": null,
  "settings": { "bgm": 0.6, "sfx": 0.8, "fastAnim": false, "reduceFx": false, "fullscreen": false, "scale": "auto", "colorAssist": false, "showProb": true }
}
```
> [메모 QA2] `settings` 에 **선택 키** `tutorialDone`(불리언)이 추가됐다. 없으면 `false`(튜토리얼 미완료)로 간주하며, 위 필수 키 목록과 `DEFAULT_SETTINGS` 는 바뀌지 않는다(옛 세이브·서버 호환).
> [메모 K6] 선택 키 2개 추가: `tutorialHints`(불리언, 없으면 `true` = 런 화면 코치마크 켜짐; "모든 안내 끄기" = `false`)·`tutorialSeen`(객체 `{ 화면키: true }`, 키 `/^[A-Za-z][A-Za-z0-9]{0,23}$/`·값 `true` 만·최대 24개; 화면키 = map·reward·shop·rest·event·pouch·coinDetail·codex). `validateSave`·`setSettings`·`repairSave` 가 처리하고 서버 검증을 그대로 통과한다.

규칙(`src/shared/save.js` 계약): `records` 키 = 종족 ID → 도즈("0"~"10") → 레코드. 병합은 합집합·최대·최소(시간). 단조성 검사: `unlocks`·`codex`·`achievements`·`records.wins/bestScore`·`stats` 누적 항목은 줄어들 수 없다(서버 409). `run` 은 기준(updatedAt 큰 쪽) 채택.

### 11.1 진행 중 런 스냅샷(`run`)
```ts
interface RunSnapshot {
  v: 1; seed: string;                              // runSeed 10진 문자열
  daily?: string;                                  // 일일 도전이면 날짜
  speciesId: SpeciesId; dose: number;
  rng: { map: number; combat: number; toss: number; bust: number; rewards: number; shop: number; events: number };
  act: 1|2|3|4; map: RunMap; nodeId: string | null; visitedNodes: string[];
  hp: number; maxHp: number; gold: number;
  pouch: { cards: CoinInst[]; nextInst: number };   // CoinInst = { inst, id, up:{H,T}, merged }
  relics: string[]; relicUses: { [relicId: string]: number };        // manual 사용 횟수(전투당 리셋은 battle 쪽)
  items: (string|null)[];                                             // 길이 = ITEM_SLOTS + itemSlots
  modifiers: Modifiers;                                               // 유물·종족·도즈·이벤트 합산(캐시; 로드 시 재계산해 검증)
  removals: number; flags: string[]; seenEvents: string[]; seenElites: string[];
  screen: "map"|"battle"|"reward"|"shop"|"rest"|"event"|"over";
  battle: BattleState | null;        // RULES §1.1 (rng 는 run.rng 와 동기화: 전투 중에는 battle.rng 가 정본)
  reward: { gold: number; coins: string[]; item: string|null; relics: string[]; taken: {...} } | null;
  shop: { coins: { id: string; price: number; sold: boolean }[]; relics: {...}[]; items: {...}[]; removeUsed: boolean; upgradeUsed?: boolean /* FX59: 없으면 false, 상점당 면 강화 1회 */ } | null;
  event: { id: string; chosen: number|null; result: string|null } | null;
  pending: { kind: "upgradeFace"|"removeCoin"|"merge"|"transform"|"itemReplace"; … } | null;
  stats: { floors: number; kills: number; elites: number; bosses: number; tosses: number; heads: number; tails: number; edges: number; busts: number; maxStreak: number; maxTrip: number; calls: number; callHits: number; timeMs: number };
  outcome: null | "victory" | "defeat";
}
```
`BattleState` 는 RULES §1.1 의 필드를 그대로 JSON 직렬화한다(`table[]` 의 각 코인 `{inst,id,face,called,hit,pushed,bonus,miss,order,streakAt,temp}` 포함). `foresight` 미리보기 값은 저장하지 않는다(상태로부터 재계산).

## 12. 검증 체크리스트(로더·테스트 공통)
1. 모든 ID 유일, 정규식·접두 규칙 일치. 종족 코인 접두 = 종족 약어.
2. 코인: `faces.H/T` 존재, op 단계 제약(I/P), `vision` 단독, `heads` 20~80(저주·기본 50 허용), `edge` 0~50, `trip` 0~3, `tags` 1~3, `up` 는 면별 1단계, `rarity:"curse"` 는 `up` 없음, `art` 매니페스트 존재(placeholder 허용).
3. 종족: `pouch` 합 10, 모든 코인이 `BAS_` 또는 그 종족 접두, `relic` 존재·`kind:"starter"`·`species` 일치, `maxHp` 50~100.
4. 유물: `starter` 는 `species` 필수. `manual.effects` 는 단계 I. `beforeBust` 트리거에만 `cancelBust/keepTable`. `luckBase` 합이 유물 전체에서 ±15 를 넘는 단일 유물 금지(설계 규칙, 경고).
5. 소모품: `effects` 단계 I∪P, `price` 40~60.
6. 적: `ai` 참조 move 존재, `phased` 마지막 단계 `until` 없음, `reactive.rules[].move` 존재, `summon.enemy` 존재, 인카운터 ID 존재·길이 ≤3, 각 막 `boss` 1~2개, `party` 개체 존재. 적 행동 effects 단계 B.
7. 이벤트: `combat.encounter` 존재, `chance.p ∈ (0,1)`, `acts` ⊆ {1,2,3,4}, effects 단계 R.
8. 막: `rowTemplates.length == rows − 1`, 템플릿 이름 유효. 도즈 1~10 연속.
9. 업적: `reward.id` 존재. 해금 코인(`unlock.ach`)은 어떤 업적의 보상에 반드시 등장.
10. 효과 DSL: 알 수 없는 `op`·`status`·`target`·`by`·`var` 거부. `consume:true` 는 허용 소스만. `pattern` 은 `[HTE]{1,6}`. `scale.div ≥ 1`.
11. 수량: 코인 90·유물 60·소모품 15·적 30+12·보스 7·이벤트 25·종족 6·업적 30 (경고 수준 — MVP 축소 허용).

## 변경 이력
- 2026-12-26 fable: v1.0 최초 작성.
