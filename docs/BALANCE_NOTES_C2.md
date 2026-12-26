# 밸런스 메모 C2 — 유물 60 · 소모품 15 · 업적 30 · 상수 (fable, 2026-12-26)

산출물: `data/relics.json`, `data/items.json`, `data/achievements.json`, `data/constants.json`. 검증: `node tools/validate_relics.mjs`(+ 음성 테스트 `tools/validate_relics_selftest.mjs`). 수치는 `node tools/bot/relic_ev.mjs`(RULES §6·§8 수식, `coin_ev.js` 재사용)로 계산했다. 기준 코인 = 네온 잽 6/3(기대 4.6), 기본 안전선 4, 모조 3.

## 1. 설계 요약
| 구분 | 수 | 내용 |
|---|---|---|
| 시작 유물 | 6 | 종족 패시브의 "두 번째 축"(글림 축복, 무그 깊은 트립 회복, 카라파스 뒷면 방어, 지지 공명 피해, 눌 전부 뒷면 과열, 에코 첫 토스 복제) |
| 일반 | 38 | 빌드 변경형 27(안전선·배수·콜·행운·가장자리·복제·플립/리토스 수동·버스트 보험/배터리·패턴·스트릭) + 단순 스탯 11(체력·골드·할인·슬롯·드로우·휴식·회복·보상 선택지) |
| 보스 | 12 | 전부 "강력 + 대가": 모조↔체력, 행운↔드로우, 안전선↔자해 2배, 배수↔출혈, 복제↔손 상한, 가장자리↔앞면 확률, 무트립↔배수 포기 |
| 이벤트 전용 | 4 | 깨진 거울(양면 교환), 나방 날개(축복 4), 딜러의 눈(간섭 1회 무효), 럭키 세븐(트립 7 과열 9) |
빌드 변경형 49 / 단순 스탯 11 (검증기가 절반 초과 시 실패).

## 2. 안전선·모조 유물 — 최적 푸시 수와 턴 기대 피해(표 R1)
| 유물 | 안전선 | 모조 토스 | 최적 푸시 | 최종 트립 | 생존 | 기대 피해 | 기본 대비 | 버스트 자해 기대(hp) |
|---|---|---|---|---|---|---|---|---|
| (없음) | 4 | 3 | 1 | 5 | 80% | 22.1 | 0% | 0.8 |
| REL_chill_stone 안전선 +1 | 5 | 3 | 1 | 5 | 100% | 27.6 | +25% | 0 |
| REL_greed_engine 안전선 +2(자해 2배) | 6 | 3 | 2 | 7 | 80% | 31.3 | +42% | 2.0 |
| REL_mojo_jar 모조 +1·안전선 −1 | 3 | 4 | 0 | 4 | 80% | 20.6 | −7% | 0.8 |
| REL_house_chip 모조 +1(체력 −10) | 4 | 4 | 0 | 4 | 100% | 25.7 | +16% | 0 |
| REL_infinite_bag 모조 −1·드로우 +2 | 4 | 2 | 1 | 4 | 100% | 19.3 | −13% | 0 |
| 도즈 4 안전선 3 | 3 | 3 | 0 | 3 | 100% | 17.9 | −19% | 0 |
읽는 법: 냉정의 돌 하나가 "1회 푸시를 공짜로" 만들고(+25%), 탐욕 엔진은 2회 푸시를 최적으로 바꾸되 버스트 시 자해가 2배(테이블 5장 → 10). 모조 단지는 안전선 −1 때문에 4번째 모조 토스가 이미 20% 위험 — 손 수가 많은 빌드(큰 손·무한 가방)나 냉정(chill)과 짝이 돼야 이득. 무한 가방은 모조가 줄어 단독으로는 손해지만 0비용 조작 코인(거울·플립플롭·별자리표)이 많은 주머니에서 역전한다.

## 3. 배수·콜·행운 유물
**배수(표 R2, 안전 정산 트립 3·코인 3장)**: 핫소스 +7.8%(무대가), 피의 칩 +22.9%(정산마다 −2hp ≈ 전투당 −6), 수도승의 고요 +27.2%(단 푸시 불가 — 1회 푸시 EV 22.1 과 거의 같으므로 "도박을 포기한 대가로 같은 기대값을 안정적으로"가 의도). 공허 눈동자(눌 시작)는 전부 뒷면일 때만 +22.9%.

**럭키 세븐(표 R3)**: 트립 7 정산은 유물 없이는 기대 12.5(안전 17.9 보다 나쁨). 럭키 세븐(과열 9, 배수 2.6)이면 19.1 로 겨우 이득, 냉정의 돌과 함께면 35.9 — "7 에서 멈추는 빌드"가 성립하는 조건이 유물 2개라는 뜻. 과열 상한 9(RULES §5.18) 때문에 GDD 의 +10 대신 +9 를 썼다(§6 참조).

**콜(표 R5)**: 기본 손익분기 67%. 더블 오어 낫싱은 50% 에서 손익분기이지만 빗나감마다 자해 3 — 행운 +17 전에는 체력으로 콜 값을 치른다. 콜러의 반지·예언자의 혀·딜러 장갑(코인)은 횟수만 늘리므로 행운 빌드에서만 가치가 생긴다(의도: 콜은 피니셔).

**행운·뒷면(표 R4, 1회 토스 기대)**:
| 유물 | 잽 6/3 | 포자 폭탄 11/2 | 그림자 칼날 2/8 | 롤리팝 9/0 |
|---|---|---|---|---|
| (없음) | 4.6 | 5.7 | 5.1 | 4.6 |
| 추 달린 코인 +5 | 4.7 | 6.2 | 4.8 | 5.0 |
| 납 주머니 +15(드로우 −1) | 5.0 | 7.1 | 4.2 | 5.9 |
| 뒷면 부적 −5·뒷면 +1 | 5.0 | 6.0 | 6.0 | 4.1 |
| 공허 다이얼 −15·뒷면 +3 | 6.1 | 6.7 | 8.0 | 3.3 |
| 나방 날개 축복 4(첫 턴) | 5.2 | 7.5 | 3.9 | 6.4 |
| 가장자리 연마기 7% | 4.8 | 6.1 | 5.3 | 4.8 |
| 가장자리 군주 17%·앞면 −10 | 5.0 | 6.1 | 6.3 | 4.5 |
납 주머니는 앞면 올인 코인에서 +25%, 뒷면 코인에서 −18% — 손 1장 손실(토스 상한 4)이 대가. 공허 다이얼은 뒷면 코인에서 +57%, 앞면 올인 코인은 폐기. 가장자리 군주는 "양면 동시" 17% 로 뒷면 코인·방어 코인에서도 이득이 나며, 앞면 −10 은 콜 빌드와 충돌하도록 넣은 대가.

## 4. 소량 피해 유물과 소모품(표 R6·R7)
레이저 포인터(앞면마다 1) ≈ 턴 2.0, 뱀장어 코일(공명마다 2) ≈ 턴 3.1, 그림자 주사위(뒷면 ≥3 이면 8) ≈ 턴 2.5(뒷면 빌드 5.2). 모두 1비용 코인 반 장 분량 — 시작 유물·일반 유물 수준으로 맞췄다. 소모품은 골드당 피해 0.2~0.4, 회복 0.3 으로 코인 가격(45골드 ≈ 영구 4.6/토스)보다 비싸게 — 소모품은 "위기 탈출" 용도라 의도.

## 5. 업적 조건 DSL 과 custom 이름(엔진 `achievements.js` 구현 목록)
`cond.stat` 은 scope 별 stats 키(combat/turn: BattleState.stats, run: RunSnapshot.stats, account: save.stats). custom 17종:
| custom | 판정 시점·의미 |
|---|---|
| `all_species_win` | 계정 records 에 6종족 모두 wins ≥ 1 |
| `win_no_bust` | 런 승리 && run.stats.busts == 0 |
| `call_hit_streak_5` | 전투 중 콜 적중 연속 카운터 ≥ 5(빗나가면 0, 전투 간 유지 안 함) |
| `all_tails_cashout_5` / `all_heads_cashout_5` | 정산 시 테이블 ≥ 5장이고 전부 T / 전부 H(E·miss 포함 안 됨) |
| `luck_reach_60` / `luck_reach_m60` | 전투 중 player.luck 이 +60 / −60 에 도달 |
| `run_merges_3` | 한 런 합성 횟수 ≥ 3(휴식·상점·이벤트 합산) |
| `win_pouch_le_8` / `win_pouch_ge_30` | 승리 시 주머니 크기 ≤ 8 / ≥ 30 |
| `boss_kill_turn_1` | kind=boss 전투 승리 && turn == 1 |
| `win_dose_5` / `win_dose_10` | 승리 && dose ≥ 5 / ≥ 10 |
| `daily_runs_7` | save.daily 항목 수 ≥ 7 |
| `win_under_20min` | 승리 && run.stats.timeMs ≤ 1,200,000 |
| `boss_kill_full_hp` | 보스 전투 승리 시 hp == maxHp |
| `codex_coins_full` | save.codex.coins 길이 == 코인 총수(90) |
업적 보상은 스키마대로 1개. 하우스 격파의 "보스 유물 3 해금"은 `REL_time_loop`·`REL_blood_chips`·`REL_echo_chamber` 쪽에 `unlock: {ach: "ACH_house_down"}` 로 표현했다. `ACH_first_bust`·`ACH_streak_8` 의 "도감" 보상은 `type: coin/relic` 으로 두었다(해당 코인·유물은 unlock 이 없으므로 효과는 도감 공개뿐).

## 6. GDD·DATA_SCHEMA 와 달라진 점(의도적 결정)
1. `REL_lucky_sevens`: 과열 +10 → **+9**(RULES §5.18 과열 상한 9). 배수 1.7 → 2.6.
2. `REL_merge_glue`: DATA_SCHEMA §3.5 에는 없는 수정자 키 `mergedEdgeBonus: 5` 를 썼다 — API_CONTRACT §4.5(`src/shared/constants.js` `MODIFIER_DEFAULTS`)가 이 키를 정의한다. `REL_dealers_eye` 도 같은 출처의 `vibeReveal: true`(의도 상세 표시) + `ignoreFirstVibe` 로 표현.
3. `REL_greed_engine`: 자해 ×2 를 `bustDamagePct: 200` 으로 표기. API_CONTRACT §4.5 의 `mul` 결합(100 에서 시작해 `floor(acc × v / 100)`)과 일치 — 무그(0) × 탐욕 엔진(200) = 0.
4. `REL_void_pupil`: GDD §2.2 의 "피해 ×1.3" 대신 §7.6 의 과열 +3(동일 효과, 트립 0 일 때 13/10).
5. `REL_laser_pointer` 는 `nonAttack: true`(약화 1 로 0 이 되는 것을 막음). `REL_eel_coil` 은 공격 피해(힘·표적 시너지).
6. `REL_hex_breaker`(`ignoreFirstVibe`)와 `REL_dealers_eye`(`ignoreFirstVibe` + `vibeReveal`)는 무효 1회가 같고, 딜러의 눈만 의도 상세 표시가 붙는다.
7. 소모품 `art` 는 ART_BIBLE §12.1 의 `consum_<slug>`(DATA_SCHEMA 예시의 `item_` 과 다름 — 매니페스트 작업(AM)이 ART_BIBLE 규칙을 따르므로 맞췄다).
8. `constants.json` 은 `src/shared/constants.js` `DEFAULT_CONSTANTS` 의 키 이름을 그대로 쓰고(`MERGED_HEADS/MERGED_EDGE/RELIC_FALLBACK_GOLD` 포함, 얕은 병합 대상) 거기에 추가: `BUST_DAMAGE_PCT`, `CALL_LUCK_DELTA`, `STREAK_TIERS`, `STATUS_RANGE`, `REWARD_CHOICES`, `POUCH_DUPLICATE_LIMIT`, `SHOP.relics/itemPrice/priceVarPct`, `DOSES`(GDD §6.5 — `data/acts.json` 의 `doses` 와 수치 동일함을 확인), `LUCK_BASE_*`(설계 규칙). 모두 RULES·GDD 숫자 그대로.
9. 업적 아이콘 ID 는 `badge_<id 소문자>`(GDD §11 `badge_` 24×24).
