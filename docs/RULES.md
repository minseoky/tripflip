# 전투 규칙 사양서 (RULES) — TRIPFLIP

> **[현행 규칙 = `RULES_V2.md`]** 2026-12-28 부터 새 런의 기본은 Rules v2. 이 문서는 **v1(예전 규칙) 정본으로 동결** — 구세이브·진행 중이던 v1 런(스냅샷에 `rulesVersion` 없음 → v1)·`?rules=1`·설정 「새 규칙」 끄기 호환용이다.

- 버전: 1.0 / 작성자: fable / 날짜: 2026-12-26
- 목적: **테스트가 가능한 수준**의 정본 규칙. 테스트 작성자는 이 문서의 번호 항목마다 테스트를 쓰고, 구현자는 이 문서대로 구현한다. 수치 충돌 시 전투 규칙은 이 문서가 정본, 코인·유물·적의 개별 수치는 `GDD.md` 와 `data/*.json` 이 정본, 문법은 `DATA_SCHEMA.md` 가 정본이다.
- 표기: `floor()` 내림, `ceil()` 올림, `clamp(v,lo,hi)`. **모든 게임 수치는 정수**(확률은 0~100 의 정수 퍼센트, 배수는 정수 비로 계산). "소유자"는 상태이상이 붙은 쪽. H=앞면(Heads), T=뒷면(Tails), E=가장자리(Edge).
- 용어 고정: 코인 주머니(덱)=`pouch`, 손=`hand`, 테이블=`table`, 던지기=토스(`toss`), 한 번 더=푸시(`push`), 정산=캐시아웃(`cashout`), 배드 트립=버스트(`bust`), 예측=콜(`call`), 재던지기=리토스(`retoss`), 뒤집기=플립(`flip`), 공명=스트릭(`streak`).

---

## 1. 전투 개체와 기본 수치

| 항목 | 상수 | 값 |
|---|---|---|
| 플레이어 최대 체력 | `species.maxHp` | 종족별 80/65/70/70/70/70(글림/무그/카라파스/지지/눌/에코, +유물 보정; BAL1 2026-12-27 조정) |
| 턴당 모조(에너지) | `BASE_MOJO` | 3 |
| 턴당 드로우 | `BASE_DRAW` | 5 |
| 손 상한 | `HAND_MAX` | 10 |
| 테이블 상한 | `TABLE_MAX` | 10 (초과 토스·복제 불가; ART_BIBLE §5.4 테이블 2줄×5칸) |
| 행운 범위 | `LUCK_MIN/MAX` | −60 ~ +60 |
| 앞면 확률 하한/상한 | `P_MIN/P_MAX` | 5 / 95 (%) |
| 가장자리 기본 확률 | `EDGE_BASE` | 2 (%), 상한 `EDGE_MAX` 50 |
| 트립 안전 임계 | `TRIP_SAFE` | 4 |
| 트립 상한 | `TRIP_MAX` | 12 |
| 배드 트립 확률 단계 | `BUST_STEP` | 20 (%/트립), 상한 `BUST_CAP` 95 |
| 푸시 트립 가산 | `PUSH_TRIP` | 2 (코인 자체 trip 1 + 푸시 1) |
| 턴당 콜 횟수 | `CALLS_PER_TURN` | 1 |
| 콜 성공 배수 | `CALL_MUL` | 3/2 (floor) |
| 공명 보너스 | `STREAK_BONUS` | 2 (스트릭 ≥2 일 때 착지 코인 payout 첫 수치 +2) |
| 적 최대 수 | `ENEMY_MAX` | 3 |
| 소모품 슬롯 | `ITEM_SLOTS` | 3 |
| 방어도·모조 상한 | — | 없음 |

### 1.1 전투 상태(`BattleState`) 필드
```
v, kind("normal"|"elite"|"boss"), turn(1부터), phase("toss"|"enemy"|"over"), outcome(null|"victory"|"defeat"), rng{toss,bust,combat}(스트림 상태 정수),
player{ hp, maxHp, block, mojo, luck, luckBase, trip, tripSafe, callsLeft, statuses{}, visions[], foresight, alive },
enemies[]{ instId, id, slot, hp, maxHp, block, statuses{}, intent, aiState, alive },
drawPile[], hand[], discardPile[], vanishPile[],
table[]  // 이번 턴 던진 코인: { inst, id, face:"H"|"T"|"E", called:null|"H"|"T", hit:null|true|false, pushed:bool, bonus:int, miss:bool, order:int, streakAt:int, temp:bool }
items[], relics[], relicUses{}, modifiers{}, pending(null|선택 대기), lastTurn{ busts, tosses, heads, tails, edges }, stats{ tosses, heads, tails, edges, busts, maxStreak, maxTrip, calls, callHits, killed[] }, log[]
```
코인 인스턴스(주머니 안): `{ inst:"k17", id:"BAS_jab", up:{H:0|1, T:0|1}, merged:false, temp:false }`. `temp:true` 는 전투 중 추가된 코인(전투 종료 시 제거).

### 1.2 코인 데이터 요약(문법은 DATA_SCHEMA §4)
`cost`(모조 0~3), `heads`(앞면 기본 확률 %, 20~80), `edge`(가장자리 % 기본 2), `trip`(토스 시 트립 가산, 기본 1, 0~3), `faces{H,T,E?}` 각 면 = `{ instant:Effect[], payout:Effect[], text }`, `up{H,T}` 면별 강화 덮어쓰기, `retain`, `vanish`(사용 후 소멸), `tags`.

---

## 2. 전투 시작 절차(순서 고정)

1. 적 개체 생성(인카운터 순서 index 0,1,2 = `slot`). `instId = "e"+index`. 적 `combatStart` 트리거(index 순).
2. 플레이어: `block=0, trip=0, luck=luckBase(종족 base + 유물 modifiers.luckBase), tripSafe=TRIP_SAFE+modifiers.tripSafe, callsLeft=0, statuses={}(지속 상태 없음), visions=[], foresight=0, table=[]`. 종족 `combatStart` 패시브 적용.
3. 주머니 전체 인스턴스를 `drawPile` 로 넣고 **셔플(§4.3, `rng.combat`)**.
4. 유물 `combatStart` 트리거(획득 순) → 소모품 영향 없음.
5. 모든 적의 첫 의도 선택(§10, `rng.combat`, index 순).
6. 플레이어 턴 1 시작(§3.1).

---

## 3. 턴 순서

### 3.1 플레이어 턴 시작(순서 고정)
1. `turn += 1`. `table=[]`, `trip=0`, `callsLeft = CALLS_PER_TURN + modifiers.calls`, `foresight` 유지.
2. 방어도: `block = floor(block × keepBlockPct / 100)` (`keepBlockPct` 기본 0, 종족 카라파스 50, 유물 가산; 상한 100).
3. 모조: `mojo = BASE_MOJO + modifiers.mojoPerTurn + (turn==1 ? modifiers.firstTurnMojo : 0)`. 이전 턴 잔여 모조는 버린다.
4. 행운: `luck = clamp(luckBase + modifiers.luckPerTurn, −60, 60)`. (행운은 **턴마다 리셋**되는 이번 턴의 편향치다. 영구 편향은 `luckBase`·`blessed`·`jinx`.)
5. 용해(melt) 틱(§5.6): `melt>0` 이면 체력 `melt` 감소(방어 무시) 후 `melt -= 1`. 체력 0 → 패배.
6. `turnStart` 트리거: 비전(등록 순) → 유물(획득 순) → 종족 패시브.
7. 드로우: `BASE_DRAW + modifiers.drawPerTurn + (turn==1 ? modifiers.firstTurnDraw : 0) − dazed` 장(최소 0, §4.1). 드로우 후 `dazed = 0`.
7a. **[CUR1] 저주 코인 강제 토스**: 손에 있는 `rarity: curse` 코인은 **손에 들어오는 즉시 비용 없이 자동 토스**된다(모조 소모·푸시·콜 없음, `toss` 이벤트 `mode: "auto"`, `auto: true`). 그 외 절차(면 결정·트립 가산·즉시 효과·`tossed` 트리거·배드 트립 판정·터짐 절차)는 §3.3 그대로. 시점 = 7단계 드로우 직후와 모든 행동 직후(전투 중 드로우·`addCoin` 으로 들어오거나 테이블에 자리가 생길 때). 여러 장이면 손 앞쪽부터 차례로, 테이블이 가득이면 손에 남아 다음 기회에 토스된다. 정산 시 테이블 코인과 같이 버려진다. 구현 `flushCurses`(`battle.js`), v1 은 이 항목만 최소 수정했다.
8. 입력 대기(`phase="toss"`).

### 3.2 토스 단계에서 가능한 행동(원자적, 각 행동 후 스냅샷 가능)
| 행동 | 입력 | 조건 |
|---|---|---|
| `toss` | `{inst, call?: "H"\|"T"}` | 손에 있고, `table.length < TABLE_MAX`, 그리고 (`cost ≤ mojo`) 또는 **푸시 조건**(§3.4). `call` 은 `callsLeft ≥ 1` 일 때만. |
| `useItem` | `{slot, target?}` | 소모품 보유. 효과는 즉시(§7 DSL, instant 로만 구성). |
| `cashout` | — | 항상 가능(테이블이 비어 있어도). 정산 후 턴 종료(§3.6). |
| `choose` | `{index}` | `pending` 선택 대기 중(플립 대상 고르기 등)일 때만. |
| `useRelic` | `{relicId}` | `manual` 이 있는 유물(플립 장갑 등)이고 `relicUses[relicId] < perCombat`. 효과는 즉시. |
비전은 수동 발동이 없다(모두 트리거).

### 3.3 토스 절차(한 코인, 원자적)
입력: 손의 코인 `c`, 선택적 `call`.
1. 비용: 푸시가 아니면 `mojo -= cost(c)`. 푸시면 모조 불변, `pushed=true`.
2. 손에서 제거 → 테이블 끝에 추가 `{inst, id, face:null, called:call??null, hit:null, pushed, bonus:0, miss:false, order:table.length}`. `callsLeft -= 1`(콜했을 때).
3. **면 결정**(§6.3): `face ∈ {H,T,E}`. `stats.tosses += 1`, 면별 카운트.
4. **콜 판정**: `called != null` 이면 `hit = (face == called) || face == "E"`. `hit == false` 면 `miss = true`. `stats.calls += 1`, 적중 시 `callHits += 1`, 그리고 `luck = clamp(luck + 5, …)`. 빗나가면 `luck −5`.
5. **트립 가산**: `tripGain = modifiers.noTrip ? 0 : max(0, coin.trip + (pushed ? 1 : 0) − (chill > 0 ? 1 : 0))`, `trip = clamp(trip + tripGain, 0, TRIP_MAX)`. (`chill` 은 토스마다 줄지 않고 턴 종료에 −1.)
6. **스트릭 판정**(§9): 착지 코인의 `streakAt` 계산. `streakAt ≥ 2` 이면 `bonus += STREAK_BONUS + modifiers.streakBonus`; `≥ 3` 이면 추가로 드로우 1; `≥ 4` 이면 추가로 모조 +1; `≥ 5` 이면 추가로 `callsLeft += 1`. 유물·비전·종족 `streak` 트리거.
7. **즉시 효과(instant)**: `miss` 가 아니면 착지 면의 `instant` 효과를 순서대로 해결(§7). E 면은 §11.
7a. **[FX9] 냉정 자기 토스 소급**: 이 토스 시작 시 `chill == 0` 이었고 7단계까지(즉시 효과와 그 트리거) 해결한 뒤 `chill > 0` 이면, 5단계의 `tripGain` 을 냉정 반영 값(`max(0, coin.trip + pushed − 1)`)으로 다시 계산해 **차액만큼 trip 을 되돌린다**(`trip` 이벤트 `cause:'chill'`). 그 결과 이 토스의 실제 증가량이 0 이 되면 9단계 판정은 없다. 근거: 냉정은 "토스마다 트립 가산 −1" — 냉정을 주는 코인이 자기 토스의 트립은 못 막던 직관 위반(진정제 H 는 냉정만 남고 배드 트립, T 의 `trip −1` 은 막는 비일관)을 없앤다. 콜이 빗나가면 즉시 효과가 없으므로 소급도 없다. 이미 냉정이 있었다면(E21·E22) 5단계에서 반영됐으므로 소급 없음. 구현은 `battle.js` 의 `ownTossChill` 한 함수·`CHILL_COUNTS_OWN_TOSS` 스위치 하나(되돌리려면 false).
8. `tossed` 트리거(비전 → 유물; 필터 `face`, `pushed`, `called`).
9. **배드 트립 판정**(§8.2): 토스로 트립이 올라갔고 `trip > tripSafe` 이면 `rng.bust` 1회 소비. 버스트면 §8.4 를 즉시 실행하고 이번 토스 절차를 끝낸다.
10. 각 효과 해결 직후 사망 판정(§13.1). (토스 단계의 instant 효과로 적이 죽을 수 있다: `loseHp` 류.)

### 3.4 푸시(한 번 더) 조건
> [FX2/HW-05] `modifiers.noTrip`(수도승 방석)이 있으면 푸시 불가(`tossCheck` 가 `noPush` 로 거부). 트립이 오르지 않으면 푸시의 대가가 사라져 모조 제한이 무력해지기 때문. 같은 유물은 payoutBonus 3→1, maxHp −10 으로 조정(docs/BALANCE_NOTES.md).

`canPush = hand.length ≥ 1 && hand.every(c => cost(c) > mojo)`. 즉 **모조로 던질 수 있는 코인이 손에 하나도 없을 때** 어떤 손 코인이든 모조 없이 던질 수 있고, 그 토스는 `pushed=true` 로 트립을 `coin.trip + 1` 만큼 올린다. 비용 0 코인이 손에 있으면 푸시가 불가능하다(그 코인은 그냥 던질 수 있으므로).

### 3.5 정산(캐시아웃) 절차(순서 고정)
1. `cashout` 트리거 **전**(`beforeCashout`: 비전 → 유물). 예: "정산 시 테이블의 뒷면을 전부 앞면으로".
2. 트립 배수 확정: `mult = 10 + trip + hype + modifiers.tripMulBonus` (분모 10, §8.3). `stats.maxTrip` 갱신.
3. 테이블 코인을 `order` 순으로, 각 코인의 **payout** 효과를 순서대로 해결(§7). `miss` 코인은 건너뛴다. 각 코인의 첫 번째 `damage|block|heal` 효과의 `n` 에 `bonus` 를 더한다(없으면 bonus 는 버려진다). 콜 적중 코인은 payout 의 `damage|block|heal` 의 `n` 을 `floor(n × 3 / 2)` 로. 트립 배수는 **damage 에만**(§8.3) 적용.
4. 각 효과 해결 직후 사망 판정(§13.1). 승패 결정 시 남은 payout·트리거는 실행하지 않는다.
5. `afterCashout` 트리거(비전 → 유물).
6. 테이블 코인을 모두 버림 더미로(`vanish` 코인은 소멸 더미, `temp` 코인은 제거). `table=[]`.
7. §3.6 으로.

### 3.6 플레이어 턴 종료(순서 고정)
1. `turnEnd` 트리거: 비전 → 유물 → 종족.
2. 손 버림: `retain` 이 아닌 코인 전부 버림 더미(손 순서 유지).
3. 재생: `regen>0` 이면 체력 `+regen`, `regen −= 1`.
4. 플레이어 상태 감소: `weak, vulnerable, frail, blessed, jinx, glitch, chill, hype, tilt` 각 −1(0 미만 불가). `hex` 는 감소하지 않는다(토스로만 소비). `dazed` 는 드로우 시 소거.
5. `trip = 0`, `luck` 유지(다음 턴 시작에 리셋).
6. `phase="enemy"` → §3.7.

### 3.7 적 턴
살아있는 적을 index 오름차순으로, 각 적마다:
1. `block = 0`.
2. 용해 틱(§5.6). 사망 시 나머지 단계 생략. 모든 적 사망 → 승리.
3. 적 `turnStart` 트리거.
4. 행동: `stun>0` 이면 생략하고 `stun −= 1`. 아니면 `intent` 행동의 효과를 순서대로 해결(§7). 대상 기본 `player`.
5. 적 `turnEnd`: 재생, `weak, vulnerable, frail, marked` 각 −1.
6. 다음 의도 선택(§10). 이번 적 턴에 소환된 적은 소환 시점에 의도를 받고 이번 턴에는 행동하지 않는다.

모든 적 처리 후 → 플레이어 턴 시작(§3.1).

---

## 4. 드로우·버림·소멸·셔플

### 4.1 드로우(n장)
n 회 반복: ① 손이 `HAND_MAX` 면 중단(남은 드로우 취소). ② `drawPile` 이 비면 §4.2 리셔플; 그래도 비면 중단. ③ `drawPile.pop()` → 손 끝에 추가.

### 4.2 리셔플
`discardPile` 전체를 `drawPile` 로 옮기고 §4.3 셔플. 그 후 `shuffle` 트리거(유물). 소멸 더미·테이블·손은 섞이지 않는다.

### 4.3 셔플(결정적)
Fisher–Yates: `for i = n−1 downto 1: j = floor(rng.combat.next() × (i+1)); swap(a[i], a[j])`. 드로우는 배열 **끝(pop)**.

### 4.4 버림·소멸·추가
- `discard{n, select}`: `choose` 는 UI 선택(`pending`), `random` 은 `rng.combat` 균등. 손이 n 미만이면 전부.
- `vanish`(소멸): 코인 데이터 `vanish:true` 는 정산 후 소멸 더미로. 효과 `vanishCoin{from:"hand"|"table", select}` 는 즉시 소멸 더미로(테이블 코인은 payout 없이 제거, `order` 재부여 없음 — 빈 자리는 스트릭 계산에서 "없는 것"으로 본다).
- `addCoin{coin, to, n, temp}`: `hand` 에 추가 시 손이 10장이면 버림 더미로. `draw` 는 무작위 위치(`rng.combat`, `floor(r×(len+1))`). `discard` 는 끝에. `table` 은 §7 `clone` 전용.

---

## 5. 상태이상 표(정확한 수치·스택 규칙)

공통: 스택은 정수. `apply{status, n}` 은 더한다(음수면 뺀다). 범위를 벗어나면 잘라낸다. 0 이면 제거(힘·민첩은 음수 허용). 보스 `immune` 목록의 상태는 `apply` 무시. 플레이어 전용/적 전용 표시가 없으면 양쪽 가능.

| # | 키 | 한글 | 종류 | 효과 | 감소 | 범위 |
|---|---|---|---|---|---|---|
| 5.1 | `strength` | 힘 | buff | 공격 피해 1타 `+n` | 없음 | −99~99 |
| 5.2 | `dexterity` | 민첩 | buff | 방어도 획득 `+n` | 없음 | −99~99 |
| 5.3 | `weak` | 약화 | debuff | 소유자의 공격 피해 `floor(d×3/4)` | 소유자 턴 종료 −1 | 0~99 |
| 5.4 | `vulnerable` | 취약 | debuff | 소유자가 받는 공격 피해 `floor(d×3/2)` | 소유자 턴 종료 −1 | 0~99 |
| 5.5 | `frail` | 허약 | debuff | 소유자가 얻는 방어도 `floor(b×3/4)` | 소유자 턴 종료 −1 | 0~99 |
| 5.6 | `melt` | 용해 | debuff | 소유자 턴 시작 시 체력 −n(방어 무시, 보정 없음) 후 n−1 | 턴 시작 틱 | 0~99 |
| 5.7 | `spikes` | 가시 | buff | 소유자가 공격 피해 1타를 받을 때 공격자에게 n 비공격 피해(방어 적용) | 없음 | 0~99 |
| 5.8 | `regen` | 재생 | buff | 소유자 턴 종료 체력 +n 후 n−1 | 턴 종료 틱 | 0~99 |
| 5.9 | `stun` | 기절 | debuff | 적 전용. 다음 행동 생략 | 행동 생략 시 −1 | 0~1 |
| 5.10 | `marked` | 표적 | debuff | 적 전용. 받는 공격 1타마다 피해 `+n`(배율 뒤 가산) | 소유자 턴 종료 −1 | 0~99 |
| 5.11 | `blessed` | 축복 | buff | 플레이어 전용. 앞면 확률 `+5n` | 플레이어 턴 종료 −1 | 0~12 |
| 5.12 | `jinx` | 징크스 | debuff | 플레이어 전용. 앞면 확률 `−5n` | 턴 종료 −1 | 0~12 |
| 5.13 | `glitch` | 글리치 | debuff | 플레이어 전용. 토스 확률 계산에서 행운·축복·징크스 무시(코인 기본값만) | 턴 종료 −1 | 0~9 |
| 5.14 | `hex` | 저주 | debuff | 플레이어 전용. 다음 n 회 토스는 **굴리지 않고 뒷면**(가장자리 판정도 생략, `rng.toss` 소비 없음). 토스마다 −1 | 토스 시 −1 | 0~9 |
| 5.15 | `dazed` | 혼미 | debuff | 플레이어 전용. 다음 턴 드로우 −n | 드로우 후 0 | 0~5 |
| 5.16 | `tilt` | 틸트 | debuff | 플레이어 전용. `tripSafe −n`(계산 시 반영, 최소 0) | 턴 종료 −1 | 0~4 |
| 5.17 | `chill` | 냉정 | buff | 플레이어 전용. 토스마다 트립 가산 −1(최소 0). **그 토스의 즉시 효과로 얻은 냉정도 그 토스에 적용**(§3.3-7a) | 턴 종료 −1 | 0~9 |
| 5.18 | `hype` | 과열 | buff | 플레이어 전용. 트립 배수 분자 `+n`(§8.3: `mult = 10 + trip + hype`) | 턴 종료 −1 | 0~9 |
| 5.19 | — | 비전(vision) | power | 코인 ID 별 스택 `visions:[{id, stacks}]`. 같은 ID 재등록 시 `stacks += 1`. 트리거 효과의 모든 `n` 에 `stacks` 곱. 전투 종료 소거 | 전투 종료 | 1~99 |

아이콘 표시 순서: buff → debuff → 비전, 각 부여 순. 종족 패시브는 상태가 아니라 `modifiers` 로 표현한다.

---

## 6. 확률 계산(정본 수식)

### 6.1 앞면 확률(정수 퍼센트)
```
if glitch > 0:  pH = clamp(coin.heads, P_MIN, P_MAX)
else:           pH = clamp(coin.heads + luck + 5×blessed − 5×jinx + modifiers.headsBonus, P_MIN, P_MAX)
```
`luck` 은 `clamp(…, −60, 60)` 로 이미 잘려 있다. `P_MIN=5, P_MAX=95`. 합성 코인(`merged`)은 `coin.heads + 5` 를 기본값으로 쓴다(상한 95).

### 6.2 가장자리 확률
```
pE = clamp(coin.edge + modifiers.edgeBonus + (merged ? 3 : 0), 0, EDGE_MAX)      // 기본 coin.edge = 2
```
`hex>0` 이면 가장자리 판정 자체가 없다.

### 6.3 면 결정 알고리즘(`rng.toss` 전용)
```
if hex > 0:            hex −= 1; face = "T"            // 난수 소비 없음
else:
  r1 = floor(rng.toss.next() × 100)                     // 0..99
  if r1 < pE:           face = "E"
  else:
    r2 = floor(rng.toss.next() × 100)
    face = (r2 < pH) ? "H" : "T"
```
- 난수는 **항상 2개 이하** 소비. 가장자리면 1개만 소비한다(이후 r2 는 뽑지 않는다).
- `foresight>0` 이면 UI 는 `rng.toss` 상태를 복사해 **다음 두 값**(r1, r2)을 미리 계산해 보여 준다(상태 변화 없음). 표시 형식 "다음 굴림 ◐ 37" — 선택 코인의 pH 와 비교해 H/T 를 미리보기. 토스 1회마다 `foresight −= 1`.
- 리토스(§7 `retoss`)는 같은 알고리즘으로 면을 다시 정하되 `hex` 를 소비하지 않는다(저주는 토스에만 적용).
- 플립(`flip`)은 난수 없이 `H↔T`, `E→H`.

### 6.4 부동소수 규칙
`rng.next()` 는 `[0,1)` 의 double. 퍼센트 비교는 반드시 `floor(r×100)` 의 **정수**와 정수 퍼센트를 비교한다(`r < p/100` 금지 — 플랫폼별 반올림 차이 방지). 모든 배수는 정수 분수로(`floor(n×3/2)`, `floor(n×(10+trip)/10)`).

### 6.5 난수 스트림(런 시드 파생)
`runSeed` 는 32비트 부호 없는 정수(10진 문자열 표기). 스트림 시드 = `fnv1a32(String(runSeed) + "|" + name)` (알고리즘은 `src/shared/rng.js`, mulberry32).
| 스트림 | 사용 지점 |
|---|---|
| `map` | 막 맵 생성, 노드별 인카운터/이벤트 ID 확정 |
| `combat` | 셔플, 가중 AI, 무작위 대상·버림, `addCoin` 삽입 위치, 소환 |
| `toss` | §6.3 면 결정, `retoss` |
| `bust` | §8.2 배드 트립 판정 |
| `rewards` | 골드 범위, 코인 보상 희귀도·선택, 유물·소모품 선택 |
| `shop` | 상점 재고·가격 변동 |
| `events` | 이벤트 확률 분기 |
| `cosmetic` | 연출 전용. 상태에 영향 금지, 저장 안 함 |
전투마다 `toss`·`bust`·`combat` 는 런 스트림 상태를 **이어서** 쓴다(전투 시작 시 재시드하지 않음). 단독 전투(테스트)는 `setup.seed` 로 `deriveSeed(seed, name)` 을 초기 상태로 쓴다. UI·애니메이션은 난수를 소비하지 않는다. 테스트 기본 시드 12345.

---

## 7. 효과 DSL(해결 규칙)

효과 = `{ op, n?, target?, … }`. 코인의 면은 `instant`(착지 즉시) 와 `payout`(정산 시) 두 목록을 가진다. 아래 표의 "단계" 열은 그 op 를 어느 목록에 둘 수 있는지다(I=instant, P=payout, R=런(이벤트·유물·상점), B=적 행동). 잘못된 단계에 둔 op 는 로더가 거부한다.

| op | 인자 | 기본 target | 단계 | 의미 |
|---|---|---|---|---|
| `damage` | `n, times=1, ignoreBlock, nonAttack, scale?, timesScale?` | `enemy`(코인)/`player`(적) | P, B | 공격 피해(§7.1). 트립 배수·콜 배수 적용 대상 |
| `block` | `n, scale?` | `self` | P, B | 방어도(§7.3). 콜 배수 적용, 트립 배수 미적용 |
| `heal` | `n, scale?` | `self` | P, B, R | 회복 `hp=min(maxHp, hp+n)`. 콜 배수 적용 |
| `loseHp` | `n` | `self` | I, P, B, R | 체력 감소(방어·보정 무시) |
| `maxHp` | `n` | `self` | R, P | 최대 체력 ±(현재 체력 동반) |
| `apply` | `status, n, scale?` | `enemy`/`player` | I, P, B | 상태 스택 ±(§5) |
| `cleanse` | `status\|"debuffs"` | `self` | I, P, B | 상태 제거(`debuffs` = 모든 debuff 0) |
| `doubleStatus` | `status` | `enemy` | P | 스택 ×2 |
| `draw` | `n` | — | I | 드로우(§4.1) |
| `mojo` | `n` | — | I | 모조 ±(0 미만 불가, 상한 없음) |
| `luck` | `n` | — | I, B | 행운 ±(clamp ±60). 적 행동이 플레이어 행운을 깎을 때도 이 op |
| `trip` | `n` | — | I | 트립 ±(clamp 0~12). **배드 트립 판정을 하지 않는다**(판정은 토스 절차 9단계에서만) |
| `calls` | `n` | — | I | 이번 턴 콜 횟수 ± |
| `flip` | `target: "last"\|"prev"\|"choose"\|"allTails"\|"allHeads"\|"all"` | — | I | 테이블 코인 면 반전(§7.5). `last` = 이 코인 자신(착지 직후면 자신이 마지막) |
| `retoss` | `target: "last"\|"prev"\|"choose"\|"allTails"` | — | I | 테이블 코인 면 재결정(§6.3) |
| `clone` | `target: "last"\|"prev"`, `n=1` | — | I | 테이블 코인 복제: 같은 ID·같은 면의 `temp` 코인을 테이블 끝에 추가(§7.6) |
| `vanishCoin` | `from: "hand"\|"table"\|"self"`, `n`, `select` | — | I | 소멸(§4.4) |
| `discard` | `n, select` | — | I | 손에서 버림 |
| `addCoin` | `coin, to, n=1, temp=true, up?` | — | I, R | 코인 추가(§4.4). 런 문맥(`R`)에서는 주머니에 영구 추가 |
| `vision` | `triggers: Trigger[]` | — | I | 비전 등록(§5.19). `instant` 의 유일한 op 여야 함 |
| `foresee` | `n` | — | I, R | `foresight += n` |
| `summon` | `enemy, n=1` | — | B | 적 소환(최대 3) |
| `gold` | `n` | — | R, P | 골드 ± |
| `relic` | `kind, id?` | — | R | 유물 획득 |
| `item` | `id?` | — | R | 소모품 획득(슬롯 가득이면 UI 교체 선택) |
| `coinChoice` | `count=3, rarity?, species?` | — | R | 코인 N택1 |
| `upgradeFace` | `scope: "choose"\|"random", face: "H"\|"T"\|"any"` | — | R | 면 강화 |
| `removeCoin` | `scope: "choose"` | — | R | 주머니에서 제거 |
| `mergeCoin` | — | — | R | 합성 UI(§13.4) |
| `transformCoin` | `scope: "choose"\|"random", rarity?` | — | R | 같은 희귀도의 무작위 다른 코인으로 교체(`rng.events`) |
| `combat` | `encounter, rewards?` | — | R | 이벤트 전투 |
| `setFlag` | `flag` | — | R | 런 플래그 |
| `swapFaces` | `scope` | — | R | 코인 1장의 H↔T 면 정의를 영구 교환 |
| `modifier` | `key, n` | — | R | 런 영구 수정자 가산(이벤트) |
| `cancelBust` / `keepTable` | — | — | `beforeBust` 트리거 전용 | §8.4 |
| `rewindTurn` | — | — | 유물 `manual` 전용 | 턴 시작 직후 상태(§3.1-8 시점)로 되돌린다. 난수 상태는 되돌리지 않는다(같은 코인을 다시 던지면 다른 결과). `relicUses` 는 유지 |
| `if` | `cond, then[], else?[]` | — | 전부 | 조건부(§7.7). 단계 제약은 내부 op 에 적용 |
| `repeat` | `n, effects[], scale?` | — | 전부 | 반복 |
인자 기본값·단계 문자의 정본은 DATA_SCHEMA §3.1. 유물·비전·적 트리거 안의 효과(단계 T)는 I·P·B 의 op 를 모두 쓸 수 있고 즉시 해결된다(트립·콜 배수 없음). 소모품도 같다.

### 7.1 공격 피해 1타(공격자 A → 대상 T)
```
d = base + A.strength                           // base = n + 스케일(§7.4) + bonus(코인 첫 수치) 
if called hit (코인 payout):  d = floor(d × 3 / 2)
if 코인 payout:               d = floor(d × mult / 10)     // mult = 10 + trip + hype + modifiers.tripMulBonus (§8.3)
if A.weak > 0:                d = floor(d × 3 / 4)
if T.vulnerable > 0:          d = floor(d × 3 / 2)
if T is enemy:                d = d + T.marked
if T is player:               d = d − modifiers.damageTakenFlat   (보정 전 d ≥ 1 이면 최소 1)
d = max(0, d)
absorbed = min(T.block, d); T.block −= absorbed; hpLoss = d − absorbed; T.hp = max(0, T.hp − hpLoss)
if hpLoss > 0: T 의 damageTaken 트리거
if T.spikes > 0 and A alive: A 가 T.spikes 만큼 비공격 피해(방어 적용)
```
순서가 중요하다: **콜 → 트립 → 약화 → 취약 → 표적 → 감산**. `times ≥ 2` 면 타마다 재계산(힘 변화·방어 소모 반영). 대상 사망 시 남은 타 생략. `allEnemies` 는 index 순 각 적에 전 타수. `randomEnemy` 는 타마다 생존 적 중 `rng.combat` 균등.
표시용 예측(의도·테이블 미리보기)은 같은 식, 방어도만 빼지 않는다. 테이블 미리보기는 현재 `trip` 으로 계산하고 "지금 정산하면" 수치를 보여 준다.

### 7.2 비공격 피해(용해·가시·`loseHp`·버스트 자해·`nonAttack`)
힘·약화·취약·표적·감산·콜·트립 전부 무시. `ignoreBlock:true`(용해·loseHp·버스트) 면 방어도 무시. 가시는 방어 적용.

### 7.3 방어도 획득
```
b = n + bonus(첫 수치일 때) + owner.dexterity
if called hit: b = floor(b × 3 / 2)
if owner.frail > 0: b = floor(b × 3 / 4)
owner.block += max(0, b)
```

### 7.4 스케일링
`N = clamp(n + floor(src × mul / div), min, max)`(`div` 기본 1). 타수 `T = times + floor(src × mul / div)`. `consume:true` 는 계산 직후 소스를 0 으로(적용 전). 소스 목록은 DATA_SCHEMA §3.2(`trip, luck, headsOnTable, tailsOnTable, tableCount, streak, block, mojo, missingHp, strength, handSize, targetStatus:<key>, stacks`).

### 7.5 플립
대상 코인의 `face` 를 `H→T, T→H, E→H` 로. `miss` 코인은 대상이 되지 않는다. 플립 후 새 면의 **instant 효과가 발동**한다(옛 면의 instant 는 되돌리지 않는다). 새 면이 `vision` 이면 등록된다. `bonus`·`called/hit` 는 유지(콜 적중 여부는 재판정하지 않는다). 스트릭은 §9 에 따라 **재계산**된다(보너스는 재지급·회수하지 않는다). `prev` = 테이블에서 자신 바로 앞 코인(없으면 무효, 아무 일도 없음). `choose` 는 `pending` 선택(테이블 1장 이상일 때만, 자신 포함). 선택 대기에는 항상 건너뛰기(`choose{skip:true}`)가 합법이고, 선택지가 자기 자신뿐이면 자동 해소(효과 불발)된다(무한 연쇄 방지). 플립 연쇄 깊이 상한 `MAX_TRIGGER_DEPTH=16`.

### 7.6 복제
`clone` 은 대상 코인과 같은 `id`, 같은 `face`, `up` 동일, `temp:true`, `called:null, bonus:0, pushed:false` 인 코인을 테이블 끝에 추가한다. **instant 효과를 발동하지 않고**(복제는 결과만 복사), 트립을 올리지 않으며, 스트릭은 재계산(보너스 지급 있음 — 복제가 스트릭을 잇는 것이 의도). 추가 직후 `cloned` 트리거(비전 → 유물 → 종족). `TABLE_MAX` 초과면 무시(트리거 없음).

### 7.7 조건
`cond = {var, op, value} | {all:[…]} | {any:[…]} | {not: …} | {pattern: "HHT"}`. `pattern` 은 테이블 면 문자열(`order` 순, `miss` 포함, E 는 "E")의 **접미사 일치**. `var` 목록: 스케일 소스 전부 + `hp, hpPct, turn, enemyCount, targetHp, targetHpPct, face`(현재 코인 면, 1=H 2=T 3=E), `called`(0/1), `hit`(0/1), `pushed`(0/1), `calls`(남은 콜), `trip`, `tripSafe`, `luck`, `foresight`, `gold, maxHp, pouchSize`(런), `hasFlag:<f>`.

### 7.8 트리거 실행 순서와 깊이
트리거 발동 중 발생한 트리거는 **큐에 넣어 현재 효과 목록이 끝난 뒤** 처리(FIFO). 깊이 16 초과 시 무시하고 로그. 승패가 나면 큐를 버린다.

---

## 8. 트립과 배드 트립

### 8.1 트립 게이지
`trip ∈ [0, 12]`. 턴 시작 0. 토스마다 §3.3-5 로 상승. `trip` op 로 ± 가능(판정 없음). 정산·턴 종료 시 0.

### 8.2 배드 트립(버스트) 판정
토스 절차 9단계에서만, 그리고 **그 토스로 trip 이 실제로 증가했을 때만**:
```
safe  = max(0, tripSafe − tilt)
pBust = (trip ≤ safe) ? 0 : min(BUST_CAP, BUST_STEP × (trip − safe))     // 20%/단계, 상한 95
r = floor(rng.bust.next() × 100)
bust = r < pBust
```
`pBust == 0` 이면 **난수를 소비하지 않는다**(테스트 벡터 고정). 판정은 토스 1회당 최대 1회.
여기서 `trip` 은 5단계 가산 직후가 아니라 **판정 직전의 최종 값**(7단계 즉시 효과 `trip` op·8단계 트리거·7a 냉정 소급 반영), `tilt` 도 판정 시점 값이다. 화면의 "다음 토스 배드 n%" 는 이 정의 그대로 면별 드라이런으로 계산한다(계약 `tossOdds`, [FX9]).

| trip | safe 4 | safe 5 | safe 6 |
|---|---|---|---|
| 4 | 0% | 0% | 0% |
| 5 | 20% | 0% | 0% |
| 6 | 40% | 20% | 0% |
| 7 | 60% | 40% | 20% |
| 8 | 80% | 60% | 40% |
| 9 | 95% | 80% | 60% |
| 10~12 | 95% | 95% | 80~95% |

### 8.3 트립 배수
정산 시 `mult = 10 + trip + hype + modifiers.tripMulBonus`(`noTrip` 유물이면 trip 은 항상 0). 공격 피해 1타마다 `d = floor(d × mult / 10)`(§7.1 순서). 방어·회복에는 적용하지 않는다(멈추고 방어하는 선택이 안전해야 하므로).

### 8.4 배드 트립 발생 절차(순서 고정)
1. `beforeBust` 트리거(유물 → 비전 → 종족). `cancelBust` 가 실행되면 이하 생략, `trip = safe`, 테이블 유지. `keepTable` 이 실행되면 2단계에서 테이블을 버리기 **전에** 각 코인 payout 의 `damage|block|heal` 을 `floor(n/2)` 로 정산(§3.5-3 과 같은 절차, 트립 배수는 적용)한다.
2. `lost = table.length`. 테이블의 모든 코인을 버림 더미로(`vanish` 코인은 소멸, `temp` 제거). payout 은 **지급되지 않는다**(keepTable 제외). `table=[]`.
3. 자해: `loseHp(max(1, floor(lost × bustDamagePct / 100)))` (방어 무시, 비공격). `bustDamagePct 0` 이면 자해 없음.
4. `trip = 0`. `stats.busts += 1`.
5. `afterBust` 트리거(비전 → 유물 → 종족. 예: 무그는 자해를 받지 않는 대신 `dazed 1`).
6. 토스 단계는 계속된다(손에 코인이 남았으면 더 던질 수 있다. 트립은 0 부터).

### 8.5 모조와 트립의 관계(설계 의도, 테스트 참조)
기본 모조 3·코인 trip 1 이면 모조 토스만으로 trip 3 ≤ safe 4 — 안전. 첫 푸시 → 5(20%), 둘째 → 7(60%). 모조가 5 인 빌드는 모조 토스만으로 trip 5 가 되어 20% 위험을 안는다(`chill`·`tripSafe` 유물이 짝이 된다).

---

## 9. 공명(스트릭)과 패턴

### 9.1 스트릭 계산
`streakAt(i)` = 테이블 `order` 순에서 **i 번째 코인부터 거꾸로 같은 면(E 는 어느 면과도 같음 = 와일드)이 이어진 개수**(자신 포함). `streak` = `streakAt(마지막)`. 예: `H H T T T` → 3, `H E T` → 3(E 와일드), `T H` → 1. `miss` 코인은 면이 있으므로 포함(면 그대로). 빈 테이블 0. 와일드 규칙: 인접 두 코인 중 하나가 E 면 같다고 본다(`E E` 도 같음). 착지·플립·리토스·클론으로 면이 정해진 코인 i 의 보너스 판정은 `streakAt(i)` 로 한다(중간 코인을 뒤집어도 그 코인 **앞쪽**만 본다). 테이블 코인에 `streakAt` 을 기록한다(스케일 소스 `streakAt`).

### 9.2 스트릭 보너스(§3.3-6, 착지·플립·리토스·클론 직후 1회 평가)
| streak | 보너스 |
|---|---|
| ≥ 2 | 착지 코인 `bonus += 2 + modifiers.streakBonus` |
| ≥ 3 | 추가로 드로우 1 |
| ≥ 4 | 추가로 모조 +1 |
| ≥ 5 | 추가로 `calls += 1` |
보너스는 **착지한(또는 면이 바뀐) 코인에만** 붙는다. 같은 코인이 플립으로 다시 streak≥2 가 되면 다시 받는다(플립 비용이 그 균형). `stats.maxStreak` 갱신. 유물·비전 `streak` 트리거(필터 `min`).

### 9.3 패턴
`cond.pattern` 접미사 일치(§7.7). 콘텐츠에서 쓰는 패턴 어휘: `HH`, `TT`, `HHH`, `TTT`, `HT`, `TH`, `HTH`, `THT`, `HHT`, `TTH`, `E`. 조건 평가 시점은 그 효과가 해결되는 시점의 테이블(instant 면 착지 직후 자신 포함, payout 이면 정산 시 전체).

---

## 10. 적 의도(intent)와 AI

### 10.1 의도 표시
| 아이콘 키 | 조건 | 표시 |
|---|---|---|
| `attack` | `damage` 포함 | 예측 피해 × 타수(§7.1 예측식, 플레이어 방어도 제외) |
| `defend` | `block` | 방패 |
| `buff` | 자기 대상 `apply`(buff)/`heal` | 상향 화살표 |
| `debuff` | 플레이어 대상 `apply`(debuff)/`luck` 음수 | 하향 화살표 |
| `vibe` | `luck`/`apply jinx,hex,glitch,tilt` 등 **확률 간섭** | 소용돌이 눈(배드 바이브 전용) |
| `summon` | `summon` | 더하기 |
| `unknown` | `hidden:true` | 물음표 |
| `stun` | `stun>0` | 지그재그 |
복합: `attack` 우선 + 보조 1개(defend > vibe > debuff > buff).

### 10.2 AI 유형
| 유형 | 규칙 |
|---|---|
| `sequence` | `moves` 순서대로, `loop:true` 반복. `startIndex` 기본 0. |
| `weighted` | `{id,w,maxRepeat}` 가중(`rng.combat`). 직전 `maxRepeat` 회 연속이면 후보 제외; 후보 비면 제외 없이. `r = rng()×Σw`, 누적합 첫 초과. |
| `phased` | `phases[]`. 현재 단계 `until` 이 참이 되는 순간(피해·회복 직후) 전환: ① `onEnter` 즉시 ② 예고 `intent` 를 새 단계 첫 선택으로 교체 ③ `aiState` 초기화. 되돌아가지 않음. |
| `reactive` | `rules:[{when: cond, move}]` 를 위에서부터 평가해 첫 참 규칙의 move, 없으면 `fallback`(AI). `when` 의 var 는 플레이어 상태도 참조(`playerTrip, playerLuck, playerBlock, lastTurnBusts, lastTurnTosses, lastTurnHeads`). 하우스·정예용. |
`hidden:true` 행동은 `unknown`.

### 10.3 적 트리거
`on ∈ {combatStart, turnStart, turnEnd, allyKilled, damageTaken, death, playerBust, playerEdge, playerCashout}`. `playerBust` 는 §8.4-5 시점에 적 트리거도 발동(예: "배드 트립을 보면 힘 +2").

---

## 11. 가장자리(Edge)

1. 착지 면 `E`. `stats.edges += 1`. 연출 "EDGE!".
2. 효과: 코인에 `faces.E` 가 있으면 그 면의 instant/payout. 없으면 **기본 가장자리** = `H.instant` 후 `T.instant`, payout 은 `H.payout` 후 `T.payout`(양면 동시).
3. 콜: 항상 적중(§3.3-4). 스트릭: 와일드(§9.1). 트립 가산: 코인 `trip` 그대로.
4. `edge` 트리거(유물·비전·적 `playerEdge`).
5. 플립으로 E 가 될 수는 없다(`E→H` 만). 리토스로는 될 수 있다.

---

## 12. 콜(예측)

1. 토스 입력에 `call:"H"|"T"`. `callsLeft ≥ 1` 필요. 푸시 토스에도 가능.
2. 판정 §3.3-4. 적중 코인 payout 의 `damage|block|heal` `n` 을 `floor(n×3/2)`(각 효과마다). 빗나간 코인은 `miss`(instant·payout 모두 없음, 테이블에는 남아 스트릭·패턴·`tableCount` 에 포함).
3. `luck ±5` 즉시. 유물 `call` 트리거(필터 `hit`).
4. 손익분기: 콜 없음 1.0 vs 콜 `p×1.5` → **p ≥ 67% 에서 유리**(GDD §13 표 F). 행운 +17 이상이 "콜 빌드"의 문턱이다.

---

## 13. 승리·패배·보상·런 수치

### 13.1 사망 판정
효과 op 하나가 해결될 때마다(다단 타마다). ① `player.hp ≤ 0` → 패배 ② 모든 적 `hp ≤ 0` → 승리. 둘 다면 패배. 적 사망: `death` → `enemyKilled`(유물·비전) → 다른 적 `allyKilled`. 사망 적은 대상·`allEnemies`·`randomEnemy` 에서 제외. 승리 즉시 §13.2. 패배 즉시 런 종료(스냅샷 삭제, 결과 화면).

### 13.2 전투 종료(승리)
1. `combatEnd` 트리거(유물).
2. 상태·비전·방어·트립·행운·테이블 소거, `temp` 코인 제거, 모든 더미 → 주머니(집합). `foresight` 유지하지 않음(0).
3. 체력은 그대로(0 이면 1 로 — 승리와 동시 사망은 패배이므로 실제로는 발생하지 않음).
4. 보상 생성(§13.3) → 보상 화면.

### 13.3 보상(`rng.rewards`, 순서: 골드 → 코인 → 소모품 → 유물)
| 노드 | 골드 | 코인 | 소모품 | 유물 |
|---|---|---|---|---|
| 전투 | `10 + floor(r×9)` (10~18) | 3택1 | 25% 확률 1개 | — |
| 정예 | `25 + floor(r×11)` (25~35) | 3택1 | 50% | 일반 유물 1(자동) |
| 보스 | `70 + floor(r×21)` (70~90) | 희귀 3택1 | — | 보스 유물 3택1 |
| 이벤트 전투 | 이벤트 정의 | | | |
골드 보정 `goldBonusPct` 적용 후 floor. 코인 선택지 생성: 풀 = (`species == null` 이고 `rarity ∈ {common, uncommon, rare}` 이며 `unlock` 을 충족한 코인) ∪ (`species` 가 현재 종족인 코인). 희귀도는 **데이터의 `rarity` 필드**로 판단한다(접두는 참고용). 선택지마다 ① 희귀도 가중치(일반/희귀/전설) 전투 62/31/7, 정예 50/38/12, 보스 0/50/50 (+`rarityDelta`) ② 그 희귀도 풀에서 이미 뽑힌 ID·주머니에 3장 이상인 ID 제외 균등 ③ 비면 전설→희귀→일반 대체. 건너뛰기 가능(건너뛰면 골드 +5).

### 13.4 휴식·상점·합성·제거
- 휴식: 택1 — **회복** `ceil(maxHp×30/100) + restHealBonus` / **강화** 주머니 코인 1장의 한 면(H 또는 T, 미강화 면만) / **합성**(같은 ID 2장 보유 시만 표시).
- 합성: 같은 `id` 두 인스턴스 → 하나 제거, 남은 것 `merged:true, up:{H:1,T:1}`. 합성 코인은 `heads +5`, `edge +3`(§6). 상점에서도 가능(가격 §13.5).
- 상점(`rng.shop`): 코인 5(일반 3·희귀 1·전설 1, 중복 없음), 유물 2(일반 140·보스 200), 소모품 3(40~60), **서비스**: 제거 `60 + 20×이번 런 제거 횟수`, 면 강화 75, 합성 50, 면 교체(`transformCoin` 한 면만 무작위 — "리포지") 45. 가격 = `round(base × (90 + floor(r×21)) / 100)`, 할인 `floor(price×(100−shopDiscountPct)/100)`.
- 코인 가격: 일반 45 / 희귀 70 / 전설 110.

### 13.5 점수
`kills×10 + elites×50 + bosses×200 + floors×5 + hp×2 + floor(gold/2) + edges×25 + maxStreak×15 + (victory ? floor(max(0, 2700−timeSec)/10) : 0)`, 그 뒤 `floor(total × (10 + dose) / 10)`(dose = 난이도 단계 0~10).

---

## 14. 스냅샷(이어하기)
- 저장 시점: 맵 노드 선택 직후, 전투의 **각 행동(toss/useItem/cashout/choose) 처리 완료 시**, 적 턴 완료 시, 보상/상점/휴식/이벤트 선택 직후. `pending` 선택 UI 중에는 직전 행동 완료 상태가 저장되어 있다(선택 중 종료 시 선택 전으로 복원).
- 내용: `runSeed`, 모든 스트림 상태(cosmetic 제외), 막·층·노드 그래프·현재 노드·방문 기록, 주머니(인스턴스·면 강화·합성), 유물, 소모품, 체력/최대 체력/골드, 제거 횟수, 상점 재고(진입 시), 보상 대기, `BattleState` 전체(전투 중), 통계.
- 복원 후 같은 입력 시퀀스는 같은 결과를 내야 한다(테스트: 저장→복원→상태 해시 비교). `foresight` 미리보기는 스트림 상태를 변경하지 않으므로 스냅샷에 영향 없음.

---

## 15. 경계 사례 표(테스트 필수, 입력 → 기대 출력)

기본 전제(명시 없으면): 행운 0, 축복·징크스·글리치 없음, `tripSafe 4`, 코인 `heads 50, edge 2, trip 1`, 모조 3, 손 5, `rng.toss` 는 `scriptedRng` 로 고정.

| # | 사례(입력) | 기대 출력 |
|---|---|---|
| E1 | toss r1=0.01 | 가장자리(E). r2 미소비(사용 난수 1개) |
| E2 | toss r1=0.02 (=2%) | E 아님(`2 < 2` 거짓), r2 소비 |
| E3 | toss r1=0.5, r2=0.49 | H (`49 < 50`) |
| E4 | toss r1=0.5, r2=0.50 | T (`50 < 50` 거짓) |
| E5 | 행운 +10, coin.heads 50, r2=0.59 | H (pH 60) |
| E6 | 행운 +60, coin.heads 50 | pH = 95 (상한) |
| E7 | 행운 −60, coin.heads 50 | pH = 5 (하한) |
| E8 | 축복 2, 징크스 1, 행운 0, heads 50 | pH = 55 |
| E9 | 글리치 1, 행운 +40, heads 40 | pH = 40 (행운 무시) |
| E10 | 저주(hex) 1 토스 | T, `rng.toss` 미소비, hex 0, 가장자리 불가 |
| E11 | 합성 코인 heads 50, edge 2 | pH 55, pE 5 |
| E12 | edge 48 + edgeBonus 10 | pE = 50 (상한) |
| E13 | 모조 3 코인 cost 1 토스 | 모조 2, trip 1, 버스트 판정 없음(`rng.bust` 미소비) |
| E14 | 모조 0, 손에 cost 1 코인만 → toss | 푸시 허용, 모조 0 유지, trip +2 |
| E15 | 모조 0, 손에 cost 0 코인 1장 + cost 1 코인 1장 → cost 1 코인 toss | 거부(BAD_ACTION: 0비용 코인이 있어 푸시 불가), 상태 불변 |
| E16 | 모조 1, 손 전부 cost 2 → toss | 푸시 허용(모조로 던질 코인 없음), 모조 1 유지 |
| E17 | trip 4 → toss(trip 5) rbust=0.19 | 버스트(20%), 테이블 전부 버림, 자해 = 테이블 코인 수, trip 0 |
| E18 | trip 4 → toss(trip 5) rbust=0.20 | 버스트 아님 |
| E19 | trip 3 → toss(trip 4) | pBust 0, `rng.bust` 미소비 |
| E20 | 틸트 2, tripSafe 4, trip 3 | 유효 safe 2 → pBust 20% 판정 |
| E21 | 냉정 1, 코인 trip 1 토스 | trip +0, 버스트 판정 없음 |
| E22 | 냉정 1, 푸시 토스 | trip +1 (2−1) |
| E23 | `trip` op +3 으로 trip 7 | 버스트 판정 없음(op 는 판정하지 않음) |
| E24 | trip 12 에서 toss | trip 12 유지(상한), 판정은 "증가했을 때만" 이므로 **미판정** |
| E25 | 테이블 5장(payout 피해 6×5) trip 5 버스트 | 적 체력 변화 없음, 플레이어 −5(방어 10 있어도 −5) |
| E26 | 보험 유물 보유, 첫 버스트 | 취소, trip = safe(4), 테이블 유지; 두 번째 버스트는 발생 |
| E27 | 무그 종족, 버스트 | 자해 0, dazed 1 |
| E28 | 정산: 피해 6 코인, trip 3 | floor(6×13/10)=7 |
| E29 | 정산: 피해 6, trip 3, 콜 적중 | floor(6×3/2)=9 → floor(9×13/10)=11 |
| E30 | 정산: 방어 6, trip 5, 콜 적중 | 방어 9(트립 배수 없음) |
| E31 | 정산: 피해 6, trip 3, 약화, 적 취약 | 7 → floor(7×3/4)=5 → floor(5×3/2)=7 |
| E32 | 정산: 피해 6, bonus 2(스트릭), 힘 1, trip 0 | (6+2+1)=9 |
| E33 | 정산: 과열(hype) 2, trip 3, 피해 10 | floor(10×15/10)=15 |
| E34 | 콜 H, 착지 T | miss: instant·payout 없음, 행운 −5, callsLeft 0 |
| E35 | 콜 H, 착지 E | 적중, 행운 +5, 양면 발동 ×1.5 |
| E36 | callsLeft 0 에서 call 포함 toss | 거부(BAD_ACTION), 상태 불변 |
| E37 | 테이블 `H H` 뒤 H 착지 | streak 3: bonus 2, 드로우 1 |
| E38 | 테이블 `H E` 뒤 T 착지 | streak 3 (E 와일드): bonus 2, 드로우 1 |
| E39 | 테이블 `T` 뒤 H 착지 | streak 1, 보너스 없음 |
| E40 | 테이블 `H H H H` 뒤 H 착지 | streak 5: bonus 2, 드로우 1, 모조 +1, calls +1 |
| E41 | 테이블 `H T` 에서 마지막 플립 | 면 H, streak 2 → bonus 2 지급, T 면 instant 는 되돌리지 않음, H instant 발동 |
| E42 | miss 코인을 `flip choose` 대상으로 | 선택 불가(후보 제외) |
| E43 | `flip prev` 를 테이블 첫 코인이 사용 | 아무 일도 없음(로그만) |
| E44 | `clone last` 피해 6 H 코인 | 테이블 +1 temp 코인 H, trip 불변, instant 미발동, streak 2 → bonus 2 |
| E45 | `clone` 테이블 10장 | 무시 |
| E46 | TABLE_MAX 10 에서 toss | 거부(BAD_ACTION) |
| E47 | 손 10장에서 드로우 2 | 드로우 0 |
| E48 | 혼미 2, 드로우 5 | 3장 드로우, dazed 0 |
| E49 | 손 0장 모조 3 → cashout | 허용, 정산 없음, 턴 종료 |
| E50 | 정산 중 2번째 코인 피해로 모든 적 사망 | 승리, 3번째 코인 payout 미실행 |
| E51 | instant `loseHp 3` 코인을 hp 3 에서 | 패배 즉시, 정산 없음 |
| E52 | 용해 4 적, 적 턴 시작 | 체력 −4(방어 무시) 후 용해 3, 0 이면 행동 생략 |
| E53 | 가시 2 플레이어, 적 3타 공격 | 적에게 2×3 비공격 피해, 플레이어 hp 0 이 되는 타 이후 가시 없음 |
| E54 | `retoss last` hex 1 보유 | §6.3 정상 굴림(hex 미소비, 가장자리 가능) |
| E55 | foresight 1, 미리보기 호출 2회 | 같은 값, 스트림 상태 불변; 토스 후 foresight 0 |
| E56 | 적 `immune:["stun"]` 에 기절 | 미부여 |
| E57 | 적 3명에서 `summon` | 무시, 같은 행동의 다른 효과는 적용 |
| E58 | 정산 후 턴 종료, `retain` 코인 | 손에 남음 |
| E59 | 전투 종료 시 temp 코인 | 주머니에 없음 |
| E60 | 스냅샷 저장→복원→동일 입력 | 상태 해시 동일 |
| E61 | 시드 12345 `createStreams` | `toss`·`bust` 스트림이 `combat` 과 다름(fnv1a 파생) |
| E62 | 적 `reactive` 규칙 `playerTrip ≥ 5` 참 | 그 move 선택, `rng.combat` 미소비 |
| E63 | 보상 코인 3택1, 주머니에 동일 ID 3장 | 그 ID 는 후보 제외 |
| E64 | 휴식 강화: 양면 강화된 코인 | 선택 불가 |
| E65 | 합성: 같은 ID 2장(한쪽 H 강화) | 1장 남고 `merged`, up {H:1,T:1} |
| E66 | 제거 가격 2회째 | 80 |
| E67 | 점수: kills 10, elites 0, bosses 0, floors 0, hp 50, gold 100, edges 0, maxStreak 0, victory, timeSec 1800, dose 2 | parts 100+0+0+0+100+50+0+0+90 = 340 → floor(340×12/10) = **408** |
| E71 | 중간 코인 플립: 테이블 `T T T H`(4번째 = 방금 착지) 에서 3번째를 H 로 플립 | 3번째 `streakAt` = 1(앞이 T) → 보너스 없음; 4번째는 재평가하지 않음 |
| E72 | `keepTable` 유물, 테이블 피해 6·방어 6, trip 5 에서 버스트 | 피해 floor(3×15/10)=4, 방어 3 지급 후 테이블 상실, 자해 2 |
| E73 | `noTrip` 유물, 토스 5회 | trip 0 유지, 버스트 없음, 배수 10/10 |
| E74 | `rewindTurn` 사용 후 같은 코인 토스 | 손·모조·테이블은 턴 시작 상태, `rng.toss` 는 진행된 상태(결과가 달라질 수 있음) |
| E75 | [FX9] 냉정 0, trip 4, 진정제(H: 냉정 2) H 토스 | trip +1 → 냉정 2 → 소급 −1(`trip` 이벤트 cause chill) → trip 4, 판정 없음(`rng.bust` 미소비) |
| E76 | [FX9] 냉정 0, trip 4, 진정제 T(냉정 1·트립 −1) | +1 → −1(op) → 소급 −1 → trip 3, 판정 없음 |
| E77 | [FX9] 냉정 0, 모조 0 푸시, 금고 T(냉정 1) trip 4 | +2 → 소급 −1 → trip 5, 판정 20% |
| E78 | [FX9] 냉정 0, 진정제에 콜 H → T(빗나감) trip 4 | 즉시 효과 없음 → 소급 없음 → trip 5, 판정 20% |
| E79 | [FX9] 과다복용(H: 트립 +2) trip 3 미리보기 | `tossOdds` bustByFace H 40·T 0, bustPct 40(예전 식 0) — 판정은 즉시 효과 뒤 최종 트립 6 으로 40% |
| E68 | `pattern:"HHT"` 테이블 `T H H T` | 참; 테이블 `H H T H` 거짓 |
| E69 | 콜 적중 코인의 `heal 4` | 6 |
| E70 | `damage n=0 scale by trip mul 2` trip 5 payout | base 10 → 트립 배수 floor(10×15/10)=15 |

> [메모] E67 의 `floors` 값은 테스트가 setup 에서 지정한다(식 검증용).

---

## 16. 데이터 예시(효과 DSL 실제 JSON — DATA_SCHEMA 와 동일 문법)

### 16.1 코인 — 네온 잽(기본)
```json
{ "id": "BAS_jab", "name": "네온 잽", "rarity": "basic", "species": null, "cost": 1, "heads": 50, "edge": 2, "trip": 1, "tags": ["strike"],
  "faces": {
    "H": { "payout": [ { "op": "damage", "n": 6 } ], "text": "피해 6" },
    "T": { "payout": [ { "op": "damage", "n": 3 } ], "text": "피해 3" } },
  "up": { "H": { "payout": [ { "op": "damage", "n": 9 } ], "text": "피해 9" },
          "T": { "payout": [ { "op": "damage", "n": 5 } ], "text": "피해 5" } },
  "art": "coin_bas_jab" }
```
### 16.2 코인 — 거울 코인(플립·리토스)
```json
{ "id": "UNC_mirror", "name": "거울 코인", "rarity": "uncommon", "cost": 0, "heads": 50, "edge": 2, "trip": 1, "tags": ["trick"],
  "faces": {
    "H": { "instant": [ { "op": "flip", "target": "prev" } ], "text": "앞 코인 뒤집기" },
    "T": { "instant": [ { "op": "retoss", "target": "prev" } ], "text": "앞 코인 재던지기" },
    "E": { "instant": [ { "op": "flip", "target": "allTails" } ], "text": "테이블의 뒷면 전부 앞면으로" } },
  "up": { "H": { "instant": [ { "op": "flip", "target": "choose" } ], "text": "코인 하나 뒤집기" },
          "T": { "instant": [ { "op": "retoss", "target": "prev" }, { "op": "draw", "n": 1 } ], "text": "앞 코인 재던지기, 드로우 1" } },
  "art": "coin_unc_mirror" }
```
### 16.3 코인 — 비전(권능형)
```json
{ "id": "RAR_third_eye", "name": "세 번째 눈", "rarity": "rare", "cost": 2, "heads": 50, "edge": 2, "trip": 1, "tags": ["vision"],
  "faces": {
    "H": { "instant": [ { "op": "vision", "triggers": [ { "on": "tossed", "filter": { "face": "H" }, "effects": [ { "op": "luck", "n": 5 } ] } ] } ], "text": "비전: 앞면이 나올 때마다 행운 +5" },
    "T": { "instant": [ { "op": "vision", "triggers": [ { "on": "tossed", "filter": { "face": "T" }, "effects": [ { "op": "trip", "n": -1 } ] } ] } ], "text": "비전: 뒷면이 나올 때마다 트립 −1" } },
  "art": "coin_rar_third_eye" }
```
### 16.4 코인 — 조건·스케일
```json
{ "id": "COM_streak_hammer", "name": "연타 망치", "rarity": "common", "cost": 1, "heads": 50, "edge": 2, "trip": 1, "tags": ["strike","combo"],
  "faces": {
    "H": { "payout": [ { "op": "damage", "n": 4, "scale": { "by": "streak", "mul": 2 } } ], "text": "피해 4 + 공명 ×2" },
    "T": { "payout": [ { "op": "block", "n": 3, "scale": { "by": "streak", "mul": 1 } } ], "text": "방어 3 + 공명" } },
  "art": "coin_com_streak_hammer" }
```
### 16.5 적 — 하우스(최종, reactive)
```json
{ "id": "BOSS_the_house", "name": "하우스", "kind": "boss", "act": 4, "hp": 320, "size": "boss", "immune": ["stun"],
  "moves": {
    "rake":   { "name": "판돈 회수", "effects": [ { "op": "damage", "n": 14, "target": "player" } ] },
    "rig":    { "name": "조작된 동전", "effects": [ { "op": "apply", "status": "hex", "n": 2, "target": "player" }, { "op": "luck", "n": -15 } ] },
    "rules":  { "name": "하우스 룰", "effects": [ { "op": "apply", "status": "glitch", "n": 2, "target": "player" }, { "op": "block", "n": 15, "target": "self" } ] },
    "tilt":   { "name": "틸트 유도", "effects": [ { "op": "apply", "status": "tilt", "n": 2, "target": "player" }, { "op": "damage", "n": 8, "target": "player" } ] },
    "punish": { "name": "탐욕의 대가", "effects": [ { "op": "damage", "n": 9, "times": 3, "target": "player" } ] },
    "deal":   { "name": "새 판", "hidden": true, "effects": [ { "op": "heal", "n": 20, "target": "self" }, { "op": "apply", "status": "strength", "n": 2, "target": "self" } ] },
    "rake2":  { "name": "판돈 회수", "effects": [ { "op": "damage", "n": 18, "target": "player" } ] }
  },
  "ai": { "type": "reactive", "rules": [
      { "when": { "var": "lastTurnBusts", "op": ">=", "value": 1 }, "move": "punish" },
      { "when": { "var": "playerLuck", "op": ">=", "value": 20 }, "move": "rules" } ],
    "fallback": { "type": "phased", "phases": [
      { "id": "p1", "until": { "var": "hpPct", "op": "<=", "value": 50 }, "ai": { "type": "sequence", "loop": true, "moves": ["rig", "rake", "tilt", "rake"] } },
      { "id": "p2", "until": { "var": "hpPct", "op": "<=", "value": 18 }, "onEnter": [ { "op": "apply", "status": "strength", "n": 2, "target": "self" } ], "ai": { "type": "sequence", "loop": true, "moves": ["deal", "punish", "rig", "rake"] } },
      { "id": "p3", "onEnter": [ { "op": "apply", "status": "strength", "n": 3, "target": "self" }, { "op": "apply", "status": "tilt", "n": 2, "target": "player" } ], "ai": { "type": "sequence", "loop": true, "moves": ["rake2", "rules"] } } ] } },
  "triggers": [ { "on": "playerEdge", "effects": [ { "op": "damage", "n": 5, "nonAttack": true, "target": "player" } ] } ],
  "art": "boss_the_house" }
```
### 16.6 유물 — 보험 증서
```json
{ "id": "REL_insurance", "name": "트립 보험 증서", "kind": "common", "text": "전투마다 첫 배드 트립을 무효로 한다.", "art": "relic_insurance",
  "triggers": [ { "on": "beforeBust", "once": true, "effects": [ { "op": "cancelBust" } ] } ] }
```
(`cancelBust` 는 `beforeBust` 트리거 안에서만 허용되는 특수 op — DATA_SCHEMA §3.1.)

---

## 변경 이력
- 2026-12-26 fable: v1.0 최초 작성.
- 2026-12-27 FX9: §3.3-7a 냉정 자기 토스 소급(E75~E78), 미리보기 정의(E79·계약 `tossOdds`). 배드 트립 판정 자체(§8.2)는 통계 감사(docs/BUST_AUDIT.md)로 정상 확인 — 변경 없음.
