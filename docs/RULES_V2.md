# RULES v2 — 구현 기준 규칙서 (E1, 2026-12-27)

REDESIGN_V2 §4(추천안 B)를 **구현으로 확정된 사실**로 정리한 문서다. 코드 계약은 `docs/API_CONTRACT_V2.md`, 테스트는 `test/shared/v2/*`.
**모든 수치의 유일한 정본은 `src/shared/v2/constants.js`** 이다(여기 적힌 숫자는 그 사본이므로, 바꿀 때는 상수 파일 → 이 문서 → `heat.test.js` 순으로 같은 커밋에서 고친다).
콘텐츠 `constants` 로 얕게 덮어 튜닝할 수 있다(`createContent`).

## 1. 상수(기본값)
| 상수 | 값 |
|---|---|
| `HAND_SIZE` / `HAND_MAX` / `TABLE_MAX` | 5 / 10 / 10 |
| `HEAT_MAX` / `HEAT_CARRY_MODE` / `HEAT_DECAY_FLAT` / `HEAT_CARRY_PCT` | 10 / 'flat' / 3 / 50 (**DIFF1: 실제 게임은 `tuning.json` 이 `HEAT_DECAY_FLAT` 을 0 으로 덮어써 열기가 턴이 바뀌어도 그대로 남는다 — 식히기·유물·터짐으로만 내려간다. 되돌리기 = 3**; v8 이후 변경: 턴 사이 열기는 절반이 아니라 3 감소. 'pct' 모드가 v8 규칙, `HEAT_CARRY_PCT` 는 그 모드용) |
| `BUST_PCT[열기 0..10]` | 0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90 (`constants.js` 기본값 — **실제 게임은 `tuning.json` 이 덮어쓴 0, 2, 5, 10, 16, 26, 38, 52, 66, 82, 95**) |
| `MULT_PCT[열기 0..10]` | 100, 110, 120, 140, 160, 180, 200, 220, 240, 270, 300 (기본값 — **실제 게임은 `tuning.json` 의 100, 110, 120, 140, 175, 210, 245, 270, 290, 310, 330**, 최대 ×3.3) |
| `BUST_HP_CAP` | 10 |
| `JACKPOT_BASE` / `JACKPOT_MAX` | 2 / 50 |
| `P_MIN` / `P_MAX` / `BLESS_PCT` | 5 / 95 / 10 |
| `MERGED_HEADS` / `MERGED_JACKPOT` | 5 / 3 |
| `ENEMY_HP_PCT` / `BOSS_HP_PCT` / `ENEMY_DMG_PCT` | 80 / 85 / 100 |
| `ENEMY_MAX` / `ITEM_SLOTS` / `MAX_TRIGGER_DEPTH` | 3 / 3 / 16 |
| `SHOP.service` | `{ upgrade: 75 }`(합성·리포지 없음) |
| `SCORE` | kill 10 · elite 50 · boss 200 · floor 5 · hp×2 · gold÷2 · **jackpot 25 · heat 10** · 시간 보너스 |

## 2. 전투 절차
**시작**: 적 생성(+적 `combatStart`) → 플레이어 초기화(방어 0, 열기 0, 상태 = `playerStatus`, `jinxShield = ignoreFirstJinx`, `startSpikes`) → 주머니 셔플(`rng.combat`) → 유물 `combatStart`(시작 유물 포함 — FX70: 종족 패시브는 시작 유물로 통합돼 종족 트리거는 없다) → 첫 의도 → 턴 1.

**턴 시작**(순서 고정): ① `turn+1` ② 열기 = `clamp(floor(열기×50/100) + 불씨, 0..10)`(턴 1 은 불씨만, `noHeat` 면 0) ③ 방어 = `floor(방어 × keepBlockPct/100)` ④ 용해 틱 ⑤ `turnStart` 트리거 ⑥ 손 보충 `HAND_SIZE + drawPerTurn (+ firstTurnDraw)`(손 상한 10) → **공격 코인 보장(FX17)**: 보충 뒤 손에 공격 코인(어느 면의 instant/payout 에 적 대상 `damage` 가 있는 코인)이 0장이면, 뽑을 더미에서 **가장 먼저 뽑힐 공격 코인 1장**을 손의 마지막 보충 코인과 맞바꾼다(바뀐 코인은 더미 같은 자리로). 난수 소비 없음·더미에 공격 코인이 없으면 그대로·`draw` 이벤트의 inst/id 를 바꿔 새 이벤트는 없다. 끄기: 상수 `ATTACK_HAND_GUARANTEE: false`.

**저주(CURSE_V2, D3)**: `rarity: curse` 코인은 코인마다 **발동 시점 `curse.timing`** 과 **형 `curse.mode`** 를 가진다(설계 정본 `docs/CURSE_V2.md`, 기계 판독 `data/v2/curse_spec.json`). 저주는 직접 던지지 못한다(`rejected reason curseAuto`) — 단 `endTurnHeld` 저주만 직접 던질 수 있다(`toss` 에 `auto` 없음, `curseFired auto:false`, 상한에 세지 않음). 한 플레이어 턴의 자동 발동(네 시점 합, 토스형·고정형)은 **`CURSE_AUTO_CAP`(3)** 회이고 넘는 저주는 손에 남아 턴 종료에 보통 코인처럼 버려진다(상한에 걸린 순간 `curseCapped {turn, remaining}` 한 번). 같은 순간의 저주는 손 앞쪽부터.

| `curse.timing` (칩) | 언제 | 토스형 | 고정형(`mode:fixed`, 면 효과 없음·`curse.effects`) |
|---|---|---|---|
| `firstToss` 첫 토스 뒤 | 판에 코인이 있을 때 행동이 끝난 직후(`flushCurses`, FX22). 판이 비면 기다린다 — 단 손에 저주가 아닌 코인이 없으면 빈 판에도 던진다 | 일반 토스 1~8 단계(`toss{auto,timing}`, 열기·`tossed`·터짐 판정 포함). 판이 가득이면 손에 남는다 | 효과 → 버린 더미(`coinMoved reason curseFixed`) |
| `cashoutEnd` 정산 끝 | `cashoutEnd` 뒤·턴 종료 앞. **빈 판 정산에는 없음** | 빈 판에 토스 1~6 단계(**터짐 판정 없음**) → 모든 정산 끝 저주 뒤 `clearTable('curseEnd')`. 열기는 다음 턴 잔열로 넘어간다 | 효과 → 버린 더미 |
| `onBust` 터질 때 | 실제 터짐(BUST1: 취소되는 터짐은 없다)이 끝나 판·열기가 비워진 직후, 플레이어 생존 시 | 빈 판에 일반 토스 1~8 단계 — 열기가 되살아나고 **판정이 다시 있어 연쇄 터짐 가능**(상한 3·손의 저주 수로 유한) | 효과 → 버린 더미 |
| `endTurnHeld` 손에 남으면 | `turnEnd` 트리거 뒤·손 버림 앞(빈 판 정산에도 발동) | 직접 던지면 일반 토스. 던지지 않고 남기면 `curse.effects`(남기면 효과) 실행 → 버린 더미 | 해당 없음 |

모든 발동은 `curseFired {inst,id,timing,mode,face?,auto}` 이벤트와 같은 이름의 트리거(`filter.timing` 가능)를 낸다 — 토스형은 `tossed` 트리거 직후, 고정형은 효과 직후. 통계 `stats.cursesFired`·`stats.cursesHeld`, 턴 카운터 `turnStats.curseAuto`. 저주 효과로 플레이어가 죽거나 마지막 적이 죽으면 남은 저주는 멈춘다. 저주 코인의 면·효과에는 선택(`choose`)이 없다(로더 `CURSE_CHOOSE`) — 저주 처리 중 `pending` 이 생기는 경로가 없다. 저주 면의 열기는 `max(0, 면 열기 + modifiers.curseHeat)`. 전투 안에서 들어온 저주(`addCoin temp:true`, 적·지원 코인)는 전투 안에서만 존재한다. 적이 거는 저주: `addCoin coin:'randomCurse'`(시점 4종 균등 → 그 시점 저주 중 하나, `rng.combat`), 의도 문구 "저주 n". 새 변수: 스케일 `cursesOnTable`·`curses`, 조건 `cursesInHand`·`cursesOnTable`·`curses`(전투)·`curseRelics`(런), `vanishCoin.tag:'curse'`. 18종 면·시점·EV 는 `docs/CURSE_V2.md §2` 표.

**행동**: `toss{inst,target?}`(손에 있고 판이 가득이 아니면 항상 가능 — 비용·횟수 없음) · `cashout`(항상, 빈 판이면 정산 없이 턴 종료) · `useItem` · `useRelic` · `choose`.

**토스(한 코인, 원자적)**
1. 손 → 판 끝. 2. 면 결정: `pJ = clamp(jackpot + jackpotBonus + (합성 3), 0..50)`(**FX67: 코인 `jackpot = 0` 이면 보너스·합성과 무관하게 항상 0 — "잭팟 없음" 코인**: `RAR_fate_dial`·`ZIZ_rhythm`·`UNC_mirror`, 잭팟 때 양면 효과가 서로 상쇄돼 잭팟이 무의미한 코인), `pH = clamp(heads + (합성 5) + 10×축복 − 10×징크스 + headsBonus, 5..95)`; `r1 < pJ` → J(난수 1개), 아니면 `r2 < pH` → H, 아니면 T(난수 2개; pJ 0 이어도 r1 소비).
3. 열기 가산: J·`noHeat` 면 0, 아니면 면의 `heat`(0..3), 상한 10 으로 자름(`heatAdded` = 실제 오른 양). **방어 면도 열기를 올린다(FX48 명시)**: 실제 게임은 `data/v2/tuning.json` 의 `faceHeatRule.blockMin`(=4)을 적용해, 방어 합이 4 이상인 면에 열기 +1(코인·강화 면 모두, 최대 3)을 붙인다 — 예 `BAS_shell` 앞(방어 6)·강화 앞(9)·강화 뒤(5) 🔥1, 뒤(방어 3) 🔥0. 코인 면의 🔥·토스 전 미리보기(`tossOdds`)·실제 `toss.heatAdded` 는 같은 값이며 `test/shared/v2/fx48_face_heat.test.js` 가 전 코인×앞뒤×강화×종족으로 지킨다. (같은 파일의 `BUST_PCT`·`MULT_PCT` 덮어쓰기가 위 상수 표보다 우선한다 — 실제 값 `heatView().table`.)
4. 연속 기록(J 와일드). 전역 보상 없음. 5. 착지 면 `instant`(J 는 H.instant 다음 T.instant). 6. 트리거 `tossed` → `streak`(≥2) → `jackpot` → 적 `playerJackpot`.
7. **터짐 판정**: J 가 아니고 5·6 단계 뒤 최종 열기 > 0 이면 `p = BUST_PCT[clamp(열기 − safeHeat, 0..10)]`; `p > 0` 이면 `r = rng.bust` 1개, `r < p` 터짐(p = 0 이면 난수·이벤트 없음). 열기가 오르지 않은 토스(식히기·방어)도 열기가 남아 있으면 판정한다.
8. **터짐 절차**(**BUST1, 2026-12-29 주인님 결정 3-B: 터짐에는 예외가 없다. 터지면 판이 전부 사라지고 이번 턴에 쌓인 모든 효과(아직 정산하지 않은 판 위의 피해·방어·회복)를 잃는다. 기본 규칙에 일부 보존·손실 완화 예외를 두지 않는다. 완화 장치는 확률·자해를 줄이는 것뿐이다 — 안전 열기(`safeHeat`)·열기 상한(`heatCap`)·종족 패시브·소모품이 그 범위. 유물이 터짐을 무효로 하거나 판을 보존하거나 되감는 연산(`cancelBust`·`keepTable`·`rewindTurn`)은 삭제됐다. 유물은 터진 *뒤*의 보상(방어·뽑기)만 줄 수 있다**): `beforeBust` 트리거 → `bust` 이벤트 → 판 전부 버림(temp 제거·일회용 소멸) → 자해 `floor(min(판 수,10) × bustDamagePct/100)`(방어 무시, 최소값 없음) → 열기 0·`busts+1` → `afterBust` → 적 `playerBust` → 토스 계속.

**코인별 피해(FX18)**: 정산에서 코인 하나의 피해 = **(면 피해 + 힘) × 배수**(열기 칸의 ×배수 + 종족·유물 `multBonus`) 에 약화 ×0.75·적 취약 ×1.5 를 차례로 적용하고 소수점은 내린다. 판은 **왼쪽(놓은 순서)부터** 한 장씩 정산하며, 앞 코인들로 적이 쓰러지면 **남은 코인은 초과**(정산되지 않음 — 화면에는 회색 `초과`와 "원래 N"). 방어·회복에는 배수가 없다. 화면: 판 코인 아래 숫자 = "지금 정산하면 이 코인이 내는 피해", 코인 호버 = 산식 툴팁, 합계 줄 호버 = "각 코인의 면 피해 합 × 열기 배수". 구현 `cashoutPreview().coins[].{calc,over,wouldDamage}`. **적별 초과(FX48)**: `cashoutPreview().enemies[] = {instId, hpBefore, dealt, blocked, overkill, killed}`(실제 정산의 damage 이벤트를 순서대로 적 체력에서 깎아 센다 — 규칙 변경 없음, 초과는 다른 적에게 이월·분산되지 않는다)와 코인별 `dealt·overkill·kills`. 화면: 적 체력 막대 옆 `−7 처치`, 초과가 코인 몫의 절반 이상이거나(적이 둘 이상 남았는데 한 마리만 처치) 판 코인 아래 `초과 N` 칩(아래 줄에 코인이 있으면 생략), 적·코인 호버 툴팁에 상세(체력 전→후·초과). 속성 테스트 `fx48_overkill_preview.test.js`(무작위 다수 적 전투 1,000개: 미리보기 == 실제).

**정산**: `cashoutStart` → `beforeCashout` → `mult = MULT_PCT[열기] + multBonus`, `stats.maxHeat` 갱신 → 판을 `order` 순으로 payout(첫 `damage|block|heal` 의 `n` 에 보너스: `payoutBonus` + 앞면 `headsPayoutBonus` / 뒷면 `tailsBonus`) → `afterCashout`·적 `playerCashout` → 판 정리 → `cashoutEnd` → **정산 끝 저주 발동(손의 `cashoutEnd` 저주, 손 순서·상한 3, 토스형은 터짐 판정 없이 던져진 뒤 판 정리)** → 턴 종료(`turnEnd` 트리거 → 남은 `endTurnHeld` 저주 발동 → 손 버림 → 상태 −1).
- 피해: `floor(((n+보너스+힘) × mult/100) → 약화 ×3/4 → 취약 ×3/2)`(방어 흡수 → `damageTaken` → 가시 반사). 방어: `floor((n+보너스) × mult/100)` → 약화면 ×3/4 — **FX51(2026-12-29 주인님 결정): 플레이어 코인 payout 의 방어도 피해와 같은 `mult`(열기 배수+`multBonus`)·같은 버림을 받는다**(`blockGain(n, {mult, weak})` 하나가 실제 정산·`cashoutPreview`·예측이 쓰는 산식, 열기 0 은 ×1.0 이라 기존과 같다). 배수가 없는 방어: 적 행동의 방어(예고 포함), 소모품·유물이 주는 방어, `keepBlockPct` 보존. 약화 순서는 피해와 같다(배수 → 약화). 방어 4 이상 면의 열기 +1(`faceHeatRule.blockMin`)은 그대로다. 코인 면 글자("방어 6")는 기준값, 정산 산식은 툴팁·정산 줄에 `면 방어 6 × 배수 1.4 = 방어 8`. 회복: `n+보너스`(배수 없음).
- (BUST1: 터짐 시 절반 정산 `keepTable` 은 삭제 — payout 의 `half` 도 없다.)

**턴 종료**: `turnEnd` 트리거 → 손 전부 버림 → 상태 −1(`weak, vulnerable, blessed, jinx, ember`) → reactive 적 의도 재평가 → **열기는 그대로**. **적 턴**: 방어 0 → 용해 → `turnStart` 트리거 → 행동(DIFF1: 행동에 `heat` 연산이 있으면 **달아오름** — 플레이어 열기가 그만큼 오른다, 상한 10·`heatCap`·`noHeat` 적용, 의도에 불꽃+`+N` 으로 미리 보인다) → 적 상태 −1(`weak, vulnerable`) → 다음 의도.

## 3. 상태 8종
| 키 | 효과 | 감소 | 범위 |
|---|---|---|---|
| strength 힘 | 공격 1타 +n(배수 전) | 없음 | −99..99 |
| weak 약화 | 주는 피해 ×3/4(배수 뒤), 얻는 방어 ×3/4 | 플레이어 턴 종료 / 적 행동 뒤 −1 | 0..99 |
| vulnerable 취약 | 받는 공격 ×3/2 | 같음 | 0..99 |
| melt 용해 | 소유자 턴 시작 체력 −n(방어 무시) 후 n−1 | 틱 | 0..99 |
| spikes 가시 | 공격 1타를 받을 때 공격자에게 n 비공격 피해 | 없음 | 0..99 |
| blessed 축복 | 플레이어 전용, pH +10%p/겹 | 턴 종료 −1 | 0..6 |
| jinx 징크스 | 플레이어 전용, pH −10%p/겹 | 턴 종료 −1 | 0..6 |
| ember 불씨 | 플레이어 전용, 턴 시작 잔열 +n | 턴 종료 −1 | 0..5 |
`emberImmune` 이면 불씨 차단(`statusBlocked immune`), `jinxShield > 0` 이면 징크스 첫 부여 차단(충전 −1).

## 4. 잭팟·뒤집기·복제
- 잭팟(J): 양면 `instant`/`payout` 모두(H → T 순), 열기 +0, 판정 없음, 연속 와일드. **FX76: 코인에 `jackpotEdit` 가 있으면 잭팟 효과는 그 편집을 반영한 목록(`coinView.jackpotFace`)** — `omit`(그 면의 최상위 효과 중 조건이 맞는 것을 뺌)·`flip:'tails'`(직전 코인·이 코인 뒤집기를 뒷면 코인만)·`add`(잭팟 전용 추가 효과, 면 이식이 없을 때만). 면 단위로 해석돼 강화·면 교환·이식이 반영된다. 42종(두 얼굴 동전 등) — 원칙 R1 뒤집기·R2 식히기·R3 대가·R4 셈 보정, 표·근거 `docs/JACKPOT_AUDIT.md`. 화면은 `★ 잭팟: …` 줄. 패턴 조건(`TT` 등)은 J 를 글자 그대로 보아 맞지 않고, 앞면 수·뒷면 수는 J 를 세지 않는다.
- `flip`: H↔T. **FX77: 잭팟(J) 코인은 면이 잠긴다 — 모든 뒤집기 경로(직전·이 코인·전체·고르기)가 J 를 바꾸지 못하고(`flipCoin` 이 아무 일 없이 돌아옴, 이벤트 없음) 고르기 후보에서도 J 는 빠진다. 집계(연속 와일드·앞/뒷면 수 제외)·정산·잭팟 효과는 불변.** 효과에 `onlyFace:'T'`(FX76, 잭팟 편집이 붙임)가 있으면 뒷면인 대상만(없으면 `fizzle face`), 새 면 `instant` 발동, **열기·`heatAdded` 재계산 없음**, 판정 없음. `choose` 는 `pending`. 뒤집은 면이 또 뒤집기 선택을 부르는 연쇄(점멸 코인 2장 등)는 16 번째에서 끊긴다(`pending.chain`, FX17).
- `clone`: temp 코인(`heatAdded 0`), 연속 재계산(`streak` 이벤트) → `cloned` 트리거. 판 가득이면 `fizzle tableFull`.
- 트리거 깊이: 행동이 직접 일으킨 트리거 = 깊이 1, `> 16` 이면 실행하지 않고 `triggerDepth`.

## 5. 미리보기(상태·rng 불변)
- `tossOdds(content, state, {inst, target?})`: 면마다 사본에서 엔진 드라이런(면 rng 강제, 판정 rng 안전 고정) → `heatAdded / heatFinal / check / pBust / mult / cashout`, `bustTotal = round(Σ odds×pBust/10000)`.
- `cashoutPreview`: 정산 1~4 단계 드라이런(코인별 피해·방어·회복은 실제 이벤트 합 — 실제 정산과 정확히 일치).
- `heatView`, `bustOutlook`, `intentView`(아이콘 attack/defend/buff/hinder/summon/unknown).

## 6. 런
`src/shared/v2/run.js`(v1 `run.js` 의 전투 경계만 v2 로 바꾼 사본) + `src/shared/rules.js`(`rulesVersion` 디스패처). 상점 서비스는 강화(75)만, `restMerge/buyMerge/buyReforge` 는 `unknownAction`. 요약 통계는 v1 별칭(`edges = jackpots`, `maxTrip = maxHeat`, …)을 포함한다.

## START1 · 시작 주머니 8개 (2026-12-30)
모든 종족의 시작 주머니 = 네온 잽 4 + 껍질 방패 3 + 종족 특화 코인 1(총 8). 특화: 글림 별자리표 · 무그 불씨 갓 · 카라파스 껍질 박치기 · 지지 스파크 사슬 · 눌 그림자 칼날 · 에코 쌍둥이 코인. 빠진 종족 코인(종족당 5)은 보상·상점·이벤트의 자기 종족 코인 풀에서 일반 규칙대로 나온다(타 종족 코인은 안 나옴). 도감은 시작 주머니 코인만 자동 등록하므로 빠진 코인은 처음 얻을 때 등록된다. 진행 중 런은 저장된 주머니 그대로 이어지고 새 런부터 적용된다. 판 크기 상수(`HAND_SIZE 5`·`TABLE_MAX 10`)는 그대로 — 8장이면 2턴째 첫 뽑기에서 재섞기가 일어난다(밸런스는 후속).

## D4 · 코인 등장 보정 (2026-12-28, F6 `docs/JOB_COINS_V2.md`)
**규칙(플레이어가 보는 것)**: 주머니에 많은 전략의 코인이 보상·상점·선택지에 **조금 더** 자주 나온다. 다른 전략도 항상 나오므로 도중에 갈아탈 수 있다. 전략 태그는 9종(열기·연속·잭팟·복제·방어·상태·뽑기·뒷면·저주) — 코인마다 주 태그 1 + 보조 ≤ 1. 종족마다 직업군 2개(F6 §1)가 있고, 그 종족 전용 코인 중 주 태그가 직업군 태그인 코인이 **직업 코인**(72장 = 기본 제외 183장의 39.3%, 종족당 12).
**계산(결정론)**: 점유율 `share[t] = (Σ[주=t] + 0.5·Σ[보조=t]) / Σ(1 + 0.5·[보조 있음])`(빈 주머니 = 전부 1/9) → 코인 점수 `S = (share[주] + 0.5·share[보조]) / (1 + 0.5·[보조 있음])` → 배율 `m = clamp(1 + A·k_막·(S − 1/9), 0.85, 1.35)`, A = 1.0, 막 계수 k = 0.5 / 1 / 1. 가중치 = `round(1000·m)`. **희귀도 추첨은 그대로**, 같은 희귀도 후보 안에서만 `g.weighted` 로 뽑는다(난수 1개 — 슬롯당 2개 소비는 보정 ON/OFF 가 같다). 덜 쓰는 직업군 태그(종족 직업군 둘 중 점유율이 낮은 쪽)의 코인은 `m ≥ 1`. 저주 등급은 `m = 1`. **자유 슬롯**: 후보 묶음의 마지막 슬롯은 보정 없이 균등, 단 지배 태그(점유율 ≥ 40%)가 있고 앞 슬롯이 전부 그 태그면 비지배 코인에서 고른다(묶음에 비지배 ≥ 1 보장).
**적용 범위**: 전투 보상 코인·상점 코인 진열·이벤트 코인 선택. 제외: 이벤트 `addCoin randomPool`(강제 지급)·저주 딜러·검은 봉투·변환 후보. **v1 런은 보정 없음**(`rulesVersion 1` — `coinBias` 가 null).
**표시**: 코인 카드·툴팁·도감·보상·상점·주머니에 태그 칩(주=채움·보조=윤곽) + 직업 코인 별(종족 색), `m ≥ 1.15` 인 코인에 "내 덱 방향" 반짝 마커(툴팁 `내 덱 방향이에요. 조금 더 자주 나와요`), 주머니 화면에 태그 분포 막대·상위 3 태그·방향 한 줄(`열기 쪽으로 기울었어요 (불장난꾼)`), 보상 제목 옆 ⓘ 도움말, 종족 선택의 직업군 2줄, 코인 도감의 전략 필터(태그 9 + `직업만`).
**상수** `tuning.json jobBias`: `{enabled, A, LOW, HIGH, actScale, dominantShare, secondaryWeight, classFloor, freeSlot, markThreshold}`. BAL6 가 ON/OFF 대조로 검증한다(조정 순서 F6 §7).

## FX28 · 예고 = 실제 행동 · 단계 전환 · 소환 보스 (2026-12-28)
**원인 둘**: ① 예고 수치는 "행동을 고른 순간"의 스냅샷이라, 정산에서 취약·약화가 1 줄거나(`PLAYER_DECAY`) 앞선 적이 취약을 걸거나 같은 행동 안에서 취약을 먼저 걸면(등불 해파리) 실제와 어긋났다. ② 단계 전환은 내 정산 중에 일어나 행동을 새 단계 첫 행동으로 바꿔 놓고 그 턴에 바로 실행해, 화면에 보이던 예고(방어 8 등)와 실제 행동(공격 10 + 부하 소환)이 달랐다.
**예고 규칙**: 예고 수치는 실행과 같은 산식(`attackDamage`·`blockGain`·`scaleEnemyDamage`)에 "적이 움직이기 직전의 상태"를 넣어 계산한다. 반영: 정산 때 플레이어 약화·취약 −1 · 앞선 적이 거는 취약·아군 힘 · 같은 행동 안의 앞 효과 · 적 약화(방어도 ×3/4). 정산 중 바뀐 값(죽음 트리거로 오른 힘·단계 전환·반응형 AI)은 정산 끝에 `intent`(reason `settle`/`react`) 이벤트로 다시 알린다.
**단계 전환**: 체력 임계를 넘으면 그 적은 **그 턴 행동을 건너뛴다**(`phaseSkip` 이벤트). 전환 연출(`phase`·`onEnter` 효과·대사)은 전환 때 일어나고, 새 단계 첫 행동은 즉시 예고(`view.phaseSkip = true`)하되 **다음 턴부터 실행**한다. 한 번에 한 단계만 전환(`advancePhase` maxSteps 1) — 남은 임계는 다음 플레이어 턴 시작에 처리하니 연속 전환은 턴마다 하나. 적이 이미 행동한 뒤(자기 행동 중)에 전환하면 건너뛸 것이 없으니 새 패턴은 다음 턴부터. 상태 필드 `enemy.phaseSkip`(전환~그 적 턴까지만 있음, 없으면 false).
**전환 임박 표시**: `cashoutPreview().phaseShift = [instId…]` — 이번 정산으로 새로 전환될 적. 칩에 "전환 임박! 행동 건너뜀"(깜박임), 전환 후에는 "전환! 이번 턴 쉬어요", 툴팁 한 줄.
**소환 보스**: 소환으로 생긴 개체는 `summoner`(소환자 instId)를 갖는다. `kind: boss` 가 쓰러지면 그 보스가 소환한 부하가 함께 소멸(`death.reason = 'bodyDown'`)하고 전투 승리. party 보스(거울 쌍둥이·합창)는 소환 표식이 없어 현행 그대로. 기록: `run.stats.bossBodyKills`(전투 클리어 `bosses` 와 별개, 졌어도 셈, 옛 세이브는 0), 결과 화면 "보스 격파 ×N · 본체 M".
**조우 다양성(ENC1)**: 일반 전투 조우는 맵 생성 때 같은 경로의 직전 전투 2회 조합과 같은 층의 이미 뽑힌 조합을 가중 풀에서 뺀 뒤 뽑는다(풀이 비면 단계적으로 완화, `rng.pick` 호출 수 불변). 같은 경로 연속 동일 조합 0, 막1 앞 4전투 중복 ≤ 1.
**정산 미리보기 합계**: `cashoutPreview` 가 실제 정산(`actCashout`)과 같은 구간 — `beforeCashout` 트리거 → 코인 정산 → `afterCashout`/`playerCashout` → 판 비우기 → 정산 끝 저주 — 의 피해·방어·회복을 합계에 넣는다(코인 밖 트리거 몫은 `total` 에만). "미리보기 19 ↔ 실제 20" 의 원인은 정산 뒤 유물·저주 트리거 피해가 합계에 빠진 것(코인별 내림은 `settleFormulaLines` 가 이미 설명). 속성 테스트: 무작위 1,000 상태에서 합계 == 실제.

## FX37 · 보상 유물 받지 않기 (2026-12-28)
- 보상 액션 `skipRelic`(reward 화면): 보상의 유물 부분(자동·보스 선택형·저주 유물 해제형)을 받지 않고 닫는다. `taken.relic = true`·`reward.relicSkipped = true`·이벤트 `relicSkipped {from:'reward', auto, ids, gold}`·칩 `RELIC_SKIP_GOLD`(기본 **0** = 보상 없음(FX40, 소모품처럼); 양수로 올리면 그만큼 지급. `skipGoldBonus` 는 코인 건너뛰기에만 붙는다). 이미 받은 뒤·유물이 없는 보상은 `alreadyTaken`.
- 자동 유물(정예·이벤트 common)도 보상 화면에서는 **보류**다 — `reward.relics = [id]`·`relicAuto: true`·`taken.relic: false`, `run.relics` 에는 아직 없다. `takeRelic {index: 0}` 로 받으면 그때 획득(`relicGained`·픽업 효과), `skipRelic` 이면 영영 받지 않는다. 유물 후보 롤은 보상 생성 때 끝나므로 받든 말든 RNG 흐름이 같다(픽업 효과가 RNG 를 쓰는 유물만 그 효과만큼 다르다).
- 해제형(`reward.release`)은 「해제 없이 닫기」로 `skipRelic` 이 된다(저주 유물 그대로). `proceed` 로 그냥 넘어가면 보류 유물은 사라진다(칩 없음) — 봇·시험은 `takeRelic` 을 먼저 해야 유물을 얻는다.

## FX40 · 보상 수령 방식 통일 (2026-12-28)
- 코인·소모품·유물 보상은 모두 **카드를 클릭/탭해 받는다**(마우스 클릭=수령, 터치 첫 탭=강조·한 번 더 탭=수령; 같은 호버 강조·효과음). 받지 않으면 사라진다. 유물만 작은 `받지 않기` 보조 버튼이 있고(확인 창, 칩 없음), 코인은 `건너뛰기 +n` 이 따로 있다. 별도의 `받기` 큰 버튼은 없다.
- 도움말(보상 제목 ⓘ): "카드를 눌러 받아요. 받지 않으면 사라져요."

## SAVE1 · 스토리/도전 분리 1단계 — 세이브 v2 `story` (2026-12-31)
- 새 최상위 키 `story: { stage, clears: { major, challenge }, lastWinKey? }`. `SAVE_VERSION` 1→2. `clears.major` = 스토리 모드 승리 수, `clears.challenge` = 도전 모드 승리 수(별도 카운터라 `stats.wins`·`records[*].wins` 와 섞이지 않는다). `stage` 0~9(정의는 ST4), `lastWinKey`(선택) = 마지막으로 센 런 식별자.
- **진엔딩 게이트**(결정 7번) = `storyGate(save)` ⇔ `story.clears.major >= STORY_GATE_CLEARS(3)`. 도전 승리는 안 셈. 순수 함수만 있고 UI 노출은 ST4.
- **마이그레이션 v1→v2**: `story = { stage: 0, clears: { major: stats.wins, challenge: 0 } }`(모든 기존 승리를 스토리 승리로 — 도전 모드가 없던 때라 보수적·무손실). `stats.wins` 가 없거나 음수·소수·문자열이면 0. 서버·클라가 같은 `migrateSave` 를 쓰며 서버는 GET·409 본문에서도 옛 저장분을 v2 로 올려 내려 준다(클라 `savesync` 도 서버본을 migrate 후 병합).
- **병합**(`mergeSaves`): `stage`·`clears.*` 항목별 max, `lastWinKey` 는 더 새로운 세이브 것. 두 기기가 서로 모르는 승리를 했으면 합이 아니라 max 라 승리가 하나 덜 셀 수 있다(게이트를 앞당기지 않는 안전한 쪽).
- **단조성**(`checkMonotonic`): `stage`·`clears.*` 감소 → `STORY_DECREASED`(서버 PUT 은 409 CONFLICT).
- **증가 경로**: `applyRunEnd` 가 승리(포기 제외) 런마다 `clears.major` +1 — 아직 `run.mode` 가 없어 모든 승리가 major(DP1 이 모드로 분기). 같은 런을 다시 정산해도(새로고침·재전송) `lastWinKey`(런 시드+종족·도즈·시간·점수·층)가 같으면 한 번만 센다. 결과 씬은 정산 직후 `run=null` 로 비우는 기존 가드도 유지.
- **구 클라 호환(현행 동작 확인 기록)**: ① 구 클라(v1 코드)가 v1 블롭을 PUT → 서버 `migrateSave` 가 v2 로 올리고, v1 출처 업로드는 `carryStory` 로 서버 저장분의 `story` 와 항목별 max 를 취해 단조성 위반(409) 없이 받는다. ② 구 클라가 서버의 v2 블롭을 GET → 구 `migrateSave` 가 `FUTURE_VERSION` 을 던져 로컬 읽기가 '손상(새로 시작, 원본 .bak 보관)'으로 처리된다 — 안전하게 실패하나 진행이 보이지 않으므로 **클라·서버는 같은 이미지로 동시 배포**(정적 파일을 서버가 서빙하므로 새로고침하면 새 클라). 열려 있던 구 탭은 새로고침 안내가 필요하다.
- 테스트: `test/shared/save.test.js`(SAVE1 절)·`unlocks.test.js`·`test/server/server.test.js`.

