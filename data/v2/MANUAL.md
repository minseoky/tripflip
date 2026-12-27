# data/v2 수동 이전 항목 (자동 생성 — tools/migrate_v2.mjs)

수동 32건(MANUAL_EXPECTED). 각 항목은 `data/v2/manual_resolved.json` 의 임시 규칙 기반 대체안으로 엔진이 돌아간다. **needsReview** 는 정체성이 걸려 문구·수치를 다듬어야 한다.

| 종류 | ID | 이유 | needsReview |
|---|---|---|---|
| coins | GLM_oracle_eye | callIdentity(콜·예지가 정체성인 코인) | ✔ |
| coins | COM_call_card | callIdentity(콜·예지가 정체성인 코인) | ✔ |
| coins | COM_peek_lens | callIdentity(콜·예지가 정체성인 코인) | ✔ |
| coins | UNC_insurance_chip | vision(비전 코인(비전 → 즉시 효과)) | ✔ |
| coins | UNC_safety_net | vision(비전 코인(비전 → 즉시 효과)) |  |
| coins | UNC_prophecy | callIdentity(콜·예지가 정체성인 코인) | ✔ |
| coins | RAR_third_eye | vision(비전 코인(비전 → 즉시 효과)) | ✔ |
| coins | RAR_infinity_coin | retain(보유(retain) 코인) |  |
| coins | RAR_house_key | vision(비전 코인(비전 → 즉시 효과)) | ✔ |
| coins | RAR_dealer_glove | vision(비전 코인(비전 → 즉시 효과)) | ✔ |
| relics | REL_crystal_ball | relicRedesign(콜·예지·공명 보너스 기반 유물 재설계) |  |
| relics | REL_callers_ring | relicRedesign(콜·예지·공명 보너스 기반 유물 재설계) | ✔ |
| relics | REL_double_or_nothing | relicRedesign(콜·예지·공명 보너스 기반 유물 재설계) | ✔ |
| relics | REL_pair_pin | relicRedesign(콜·예지·공명 보너스 기반 유물 재설계) | ✔ |
| relics | REL_monks_calm | relicRedesign(콜·예지·공명 보너스 기반 유물 재설계) |  |
| relics | REL_prophets_tongue | relicRedesign(콜·예지·공명 보너스 기반 유물 재설계) | ✔ |
| relics | REL_infinite_bag | relicRedesign(콜·예지·공명 보너스 기반 유물 재설계) |  |
| items | ITM_oracle_lens | oracleItem(예지 소모품) | ✔ |
| species | SP_glim | species(종족 패시브(전부 수동)) |  |
| species | SP_moog | species(종족 패시브(전부 수동)) |  |
| species | SP_carapace | species(종족 패시브(전부 수동)) |  |
| species | SP_zizi | species(종족 패시브(전부 수동)) |  |
| species | SP_null | species(종족 패시브(전부 수동)) |  |
| species | SP_echo | species(종족 패시브(전부 수동)) |  |
| enemies | EL_sand_sphinx | reactiveLuck(적 reactive 의 playerLuck) |  |
| bosses | BOSS_bishop_404 | reactiveLuck(적 reactive 의 playerLuck) |  |
| bosses | BOSS_the_house | reactiveLuck(적 reactive 의 playerLuck) |  |
| events | EV_mirror_booth | eventTerm(이벤트의 예지·혼미·안전선·리포지) |  |
| events | EV_vending_alien | eventTerm(이벤트의 예지·혼미·안전선·리포지) |  |
| events | EV_tarot_slug | eventTerm(이벤트의 예지·혼미·안전선·리포지) | ✔ |
| events | EV_zen_garden | eventTerm(이벤트의 예지·혼미·안전선·리포지) |  |
| events | EV_sand_oracle | eventTerm(이벤트의 예지·혼미·안전선·리포지) | ✔ |

## coins/GLM_oracle_eye — callIdentity

- 현행(v1): 앞 예지 2·콜 +1 / 뒤 예지 1·방어 3 / 가장자리 예지 3·콜 +2·행운 +10
- 적용된 v2: 앞 앞 코인 뒤집기 · 축복 1 / 뒤 뽑기 1 · 방어 3 ⇒ 강화 앞 앞 코인 뒤집기 · 축복 2 / 뒤 뽑기 1 · 방어 5 [safe]
- 권장·메모: 예지·콜 → 앞 코인 뒤집기 · 축복(REDESIGN §6.2 예). 미리보기 눈알 정체성(다음 굴림을 본다)은 사라진다. **[needsReview]**

## coins/COM_call_card — callIdentity

- 현행(v1): 앞 콜 +1 / 뒤 콜 +1·행운 +5
- 적용된 v2: 앞 뽑기 1 / 뒤 뽑기 1 · 축복 1 ⇒ 강화 앞 뽑기 2 / 뒤 뽑기 2 · 축복 1 [safe]
- 권장·메모: 콜 +1 → 뽑기 1(자동 변환과 같다). 콜 카드는 이름만 남는다. **[needsReview]**

## coins/COM_peek_lens — callIdentity

- 현행(v1): 앞 예지 1·드로우 1 / 뒤 예지 1 / 가장자리 예지 2·드로우 1·콜 +1
- 적용된 v2: 앞 뽑기 1 · 식히기 1 / 뒤 식히기 1 ⇒ 강화 앞 뽑기 1 · 식히기 2 / 뒤 식히기 2 [safe]
- 권장·메모: 예지 → 식히기(엿보기 렌즈: 한 걸음 물러나 본다는 뜻으로). **[needsReview]**

## coins/UNC_insurance_chip — vision

- 현행(v1): 앞 비전: 배드 트립 후 회복 4 / 뒤 방어 6
- 적용된 v2: 앞 식히기 10 / 뒤 방어 6 ⇒ 강화 앞 식히기 10 · 뽑기 1 / 뒤 방어 9 [safe]
- 권장·메모: 비전(터짐 후 회복 4) → H 열기 0(식히기 10)로 터짐을 피함(REDESIGN §6.2). 보험 이름 정체성 검토. **[needsReview]**

## coins/UNC_safety_net — vision

- 현행(v1): 앞 비전: 배드 트립 후 방어 10 / 뒤 방어 5·트립 −1
- 적용된 v2: 앞 식히기 2 · 방어 6 / 뒤 식히기 1 · 방어 5 ⇒ 강화 앞 식히기 3 · 방어 9 / 뒤 식히기 1 · 방어 7 [safe]
- 권장·메모: 비전(터짐 후 방어 10) → H 식히기 2·방어 6(터지기 전에 막는 쪽으로).

## coins/UNC_prophecy — callIdentity

- 현행(v1): 앞 예지 3·콜 +1 / 뒤 예지 2 / 가장자리 예지 5·콜 +1·축복 1
- 적용된 v2: 앞 뽑기 1 · 축복 1 / 뒤 축복 1 ⇒ 강화 앞 뽑기 1 · 축복 2 / 뒤 축복 2 [safe]
- 권장·메모: 예지 3·콜 → 뽑기·축복. 점괘 쪽지 정체성(예언) 검토. **[needsReview]**

## coins/RAR_third_eye — vision

- 현행(v1): 앞 비전: 앞면마다 행운 +5 / 뒤 비전: 뒷면마다 트립 −1
- 적용된 v2: 앞 축복 3 / 뒤 식히기 3 ⇒ 강화 앞 축복 4 / 뒤 식히기 3 · 뽑기 1 [safe]
- 권장·메모: 비전 → 즉시 효과: H 축복 3, T 식히기 3(REDESIGN §6.2). 세 번째 눈의 '확률을 본다' 정체성은 축복으로 대체. **[needsReview]**

## coins/RAR_infinity_coin — retain

- 현행(v1): 앞 피해 7 / 뒤 피해 7 / 가장자리 피해 7·자신 복제 (보유)
- 적용된 v2: 앞 🔥2 자신 복제 · 피해 7 / 뒤 🔥2 자신 복제 · 피해 7 ⇒ 강화 앞 🔥2 자신 복제 · 피해 10 / 뒤 🔥2 자신 복제 · 피해 10 [gamble]
- 권장·메모: 보유(retain) 삭제 → '🔥2 피해 7 · 자신 복제' 양면(REDESIGN §6.2). 복제 코인은 열기 0.

## coins/RAR_house_key — vision

- 현행(v1): 앞 비전: 트립 5+ 정산, 모두 피해 15 / 뒤 트립 +3
- 적용된 v2: 앞 🔥3 모든 적 피해 15 / 뒤 🔥3 방어 4 ⇒ 강화 앞 🔥3 모든 적 피해 20 / 뒤 🔥3 식히기 1 · 방어 4 [gamble]
- 권장·메모: 비전(열기 5+ 정산 시 모두 피해 15) → H 🔥3 모든 적 피해 15(REDESIGN §6.2). T 는 v1 의 트립 +3 을 🔥3·방어 4 로. **[needsReview]**

## coins/RAR_dealer_glove — vision

- 현행(v1): 앞 비전: 턴 콜 +1·적중 시 드로우 1 / 뒤 콜 +2
- 적용된 v2: 앞 뽑기 1 · 축복 1 / 뒤 뽑기 2 ⇒ 강화 앞 뽑기 2 · 축복 1 / 뒤 뽑기 3 [safe]
- 권장·메모: 비전(턴 콜 +1·적중 시 뽑기) → 즉시 뽑기·축복. 딜러 장갑의 콜 정체성은 사라진다. **[needsReview]**

## relics/REL_crystal_ball — relicRedesign

- 현행(v1): 전투 시작 시 예지 2.
- 적용된 v2: 전투 시작 시 축복 2.
- 권장·메모: 전투 시작 예지 2 → 축복 2(REDESIGN §6.3).

## relics/REL_callers_ring — relicRedesign

- 현행(v1): 턴당 콜 +1.
- 적용된 v2: 턴당 뽑기 +1.
- 권장·메모: 턴당 콜 +1 → 턴당 뽑기 +1(REDESIGN §6.3). **[needsReview]**

## relics/REL_double_or_nothing — relicRedesign

- 현행(v1): 콜 적중 배수 ×1.5 → ×2. 콜이 빗나가면 체력 3 잃음.
- 적용된 v2: 열기 6 이상으로 정산하면 모든 적에게 피해 8. 터지면 체력 3 잃음.
- 권장·메모: 콜 적중 배수·빗나감 벌 → 열기 6 이상으로 정산 시 모든 적 피해 8, 터지면 체력 −3. 조건부 배수(+0.5) 수정자가 없어 고정 피해로 대체. **[needsReview]**

## relics/REL_pair_pin — relicRedesign

- 현행(v1): 공명 보너스 +1(총 +3).
- 적용된 v2: 연속 2 이상이면 적에게 피해 2.
- 권장·메모: 공명 보너스 +1 → 연속 2 이상일 때 적에게 피해 2(첫 수치 가산 기능이 없어 고정 피해로 대체). **[needsReview]**

## relics/REL_monks_calm — relicRedesign

- 현행(v1): 트립이 오르지 않는다(항상 0, 배수 없음). 모든 정산 첫 수치 +1. 대가: 푸시 불가, 최대 체력 −10.
- 적용된 v2: 열기가 오르지 않는다(항상 0, 배수 없음). 모든 정산 첫 수치 +1. 대가: 최대 체력 −10.
- 권장·메모: noHeat·payoutBonus 1·maxHp −10 유지, 푸시 금지 문구 삭제(REDESIGN §6.3).

## relics/REL_prophets_tongue — relicRedesign

- 현행(v1): 턴 시작 시 예지 1. 턴당 콜 +1.
- 적용된 v2: 턴 시작 시 축복 1, 뽑기 1.
- 권장·메모: 예지·콜 → 턴 시작 축복 1 · 뽑기 1(REDESIGN §6.3). **[needsReview]**

## relics/REL_infinite_bag — relicRedesign

- 현행(v1): 턴당 드로우 +2, 턴당 모조 −1.
- 적용된 v2: 턴당 뽑기 +1, 손 상한 −2.
- 권장·메모: 턴당 뽑기 +2·모조 −1 → 턴당 뽑기 +1, 손 상한 −2(REDESIGN §6.3).

## items/ITM_oracle_lens — oracleItem

- 현행(v1): 예지 3(다음 3회 굴림 미리보기).
- 적용된 v2: 축복 1, 뽑기 1.
- 권장·메모: 예지 3 → 축복 1 · 뽑기 1(턴 한정 잭팟 +20% op 가 없어 단순화, D2). **[needsReview]**

## species/SP_glim — species

- 현행(v1): 행운 기본 +10, 턴당 콜 2회. 행운을 쌓고 예측해서 ×1.5 를 노린다.
- 적용된 v2: 앞면이 잘 나온다
- 권장·메모: REDESIGN §6.7: headsBonus +10, 안테나(전투 시작 축복 2)는 유물 자동 변환.

## species/SP_moog — species

- 현행(v1): 안전선 5, 트립 배수 −0.1. 배드 트립 자해 없음(대신 혼미 1). 한 번 더 던지는 쪽이 늘 조금 싸다.
- 적용된 v2: 터져도 아프지 않고, 열기 한 칸은 공짜
- 권장·메모: REDESIGN §6.7: safeHeat 1, bustDamagePct 0(자동 변환의 multBonus −10 은 뺀다). 포자 갓은 유물 자동 변환.

## species/SP_carapace — species

- 현행(v1): 턴 시작에 방어도 1/4 유지, 전투 시작 가시 1. 방어도를 쌓아 두고 박치기로 바꾼다.
- 적용된 v2: 방어가 남고, 맞으면 되갚는다
- 권장·메모: REDESIGN §6.7: keepBlockPct 25, 전투 시작 가시 1.

## species/SP_zizi — species

- 현행(v1): 턴당 드로우 6. 공명 3 이상이면 모조 +1(턴당 1회). 같은 면을 이어 붙여 공명을 쌓는다.
- 적용된 v2: 같은 면이 이어지면 코인이 는다
- 권장·메모: REDESIGN §6.7: drawPerTurn +1, 연속 3 이상 시 뽑기 1(턴 1회).

## species/SP_null — species

- 현행(v1): 행운 기본 −20, 뒷면 효과의 첫 수치 +2, 뒷면 착지 시 트립 −1(턴당 1회). 뒷면을 기다리는 쪽이 이긴다.
- 적용된 v2: 뒷면이 강하고 뒷면이 식힌다
- 권장·메모: REDESIGN §6.7: headsBonus −20, tailsBonus +2, 뒷면 착지 시 식히기 1(턴 1회).

## species/SP_echo — species

- 현행(v1): 전투마다 첫 콜 적중 코인을 자동 복제. 복제 코인이 테이블에 놓일 때마다 행운 +5. 테이블을 채워서 이긴다.
- 적용된 v2: 앞면 하나가 둘이 된다
- 권장·메모: REDESIGN §6.7: 전투 첫 앞면 코인 자동 복제(once), 복제 코인 놓일 때 축복 1.

## enemies/EL_sand_sphinx — reactiveLuck

- 현행(v1): [행운 15↑ 로 턴 종료 시 글리치 2] 행운 15 이상으로 턴을 끝내면 글리치 2 — 행운은 턴 안에 콜로 다 써 버리거나 애초에 쌓지 않는다. 기준은 턴 종료 시 행운.
- 적용된 v2: [축복이 있으면 턴 종료 시 징크스 2] 축복이 있으면 수수께끼(징크스 2) — 축복은 턴 안에 다 쓰거나 애초에 걸지 않는다. 기준은 적 행동 직전의 축복 겹 수.
- 권장·메모: reactive playerLuck ≥ 15 → playerBlessed ≥ 1(REDESIGN §6.5).

## bosses/BOSS_bishop_404 — reactiveLuck

- 현행(v1): [행운 20↑ 로 턴 종료 시 글리치 2] 행운 20 이상으로 턴을 끝내면 교리(글리치 2) — 행운은 턴 안에 다 쓴다. 설교(약화 2·취약 2) 다음 턴은 방어, HP 절반 패치(회복 25·힘 +2) 뒤 9×3 은 가시·방어로.
- 적용된 v2: [열기 5↑ 로 턴 종료 시 징크스 2] 열기 5 이상으로 턴을 끝내면 교리(징크스 2) — 열기는 정산 전에 식힌다. 설교(약화 2·취약 2) 다음 턴은 방어, HP 절반 패치(회복 25·힘 +2) 뒤 9×3 은 가시·방어로.
- 권장·메모: reactive playerLuck ≥ 20 → playerHeat ≥ 5(REDESIGN §6.5).

## bosses/BOSS_the_house — reactiveLuck

- 현행(v1): [저주 2·행운 −15 / 글리치 2 / 틸트 2] 3단계 확률 조작자 — 배드 트립을 하면 다음 턴 9×3, 행운 20 이상으로 턴을 끝내면 하우스 룰(글리치 2·방어 15), 가장자리가 나오면 5 피해. 안전선 안에서, 행운은 턴 안에 다 쓰고, 틸트 턴엔 두 장만.
- 적용된 v2: [징크스 2 / 불씨 2 / 축복 2↑ 면 하우스 룰] 3단계 확률 조작자 — 터지면 다음 턴 9×3, 축복 2 이상으로 턴을 끝내면 하우스 룰(징크스 2·방어 15), 잭팟이 나오면 5 피해. 열기를 낮게, 축복은 턴 안에 다 쓰고, 불씨 턴엔 두 장만.
- 권장·메모: reactive playerLuck ≥ 20 → playerBlessed ≥ 2(REDESIGN §6.5). lastTurnBusts 규칙은 그대로.

## events/EV_mirror_booth — eventTerm

- 현행(v1): (1) 코인 한 장의 양면을 교환한다 (앞↔뒤 영구) · (2) 코인 한 장의 뒷면을 리포지한다 (뒷면만 무작위 교체) · (3) 거울만 본다
- 적용된 v2: (1) 코인 한 장의 양면을 교환한다 (앞↔뒤 영구) · (2) 코인 한 장의 면을 강화한다 (면 강화) · (3) 거울만 본다
- 권장·메모: 리포지 선택지 → 면 강화(REDESIGN §6.6).

## events/EV_vending_alien — eventTerm

- 현행(v1): (1) 50을 넣는다 (소모품 2) · (2) 발로 찬다 (50%: 소모품 1 / 50%: 혼미 2 로 자판기와 전투) · (3) 그냥 간다
- 적용된 v2: (1) 50을 넣는다 (소모품 2) · (2) 발로 찬다 (50%: 소모품 1 / 50%: 불씨 2 로 자판기와 전투) · (3) 그냥 간다
- 권장·메모: 혼미 2 → 불씨 2(REDESIGN §6.6).

## events/EV_tarot_slug — eventTerm

- 현행(v1): (1) 미래를 본다 (매 전투 시작 예지 +1, 영구) · (2) 미래가 날 좋아하게 한다 (다음 전투를 축복 3 으로 시작) · (3) 날개를 받는다 (나방 날개: 매 전투 축복 4, 최대 체력 −5)
- 적용된 v2: (1) 미래를 본다 (앞면 확률 +5%p, 영구) · (2) 미래가 날 좋아하게 한다 (다음 전투를 축복 2 로 시작) · (3) 날개를 받는다 (나방 날개: 매 전투 축복 2, 최대 체력 −5)
- 권장·메모: 예지 영구 +1 → 앞면 확률 +5%p 영구(전투 시작 축복 영구 수정자가 없어 headsBonus 로 대체). 나방 날개 축복 4 → 2. **[needsReview]**

## events/EV_zen_garden — eventTerm

- 현행(v1): (1) 가르침을 받는다 (안전선 +1, 턴당 드로우 −1) · (2) 모래에 눕는다 (회복 15) · (3) 갈퀴로 낙서한다 (50%: +15 / 50%: 피해 3)
- 적용된 v2: (1) 가르침을 받는다 (열기 한 칸 공짜, 턴당 뽑기 −1) · (2) 모래에 눕는다 (회복 15) · (3) 갈퀴로 낙서한다 (50%: +15 / 50%: 피해 3)
- 권장·메모: 안전선 +1 → safeHeat +1, 드로우 −1 유지(REDESIGN §6.6).

## events/EV_sand_oracle — eventTerm

- 현행(v1): (1) 보스를 묻는다 (이번 막 보스 공개, 예지 2) · (2) 세트를 받는다 (전설 코인 1택 + 저주 코인 1) · (3) 모래를 한 줌 쥔다 (50%: +30 / 50%: 피해 5)
- 적용된 v2: (1) 보스를 묻는다 (이번 막 보스 공개, 다음 전투 축복 2) · (2) 세트를 받는다 (전설 코인 1택 + 저주 코인 1) · (3) 모래를 한 줌 쥔다 (50%: +30 / 50%: 피해 5)
- 권장·메모: 예지 2 → 다음 전투 축복 2(REDESIGN §6.6). **[needsReview]**

## 수동 권장(필수 아님) — 구조가 같은 코인 그룹

- 구조가 같은 코인 3장(BAS_jab, GLM_fortune_dart, COM_heads_hammer) — 열기 프로필로 분화 권장
- 구조가 같은 코인 3장(CAR_shell_slam, COM_streak_hammer, RAR_wild_coin) — 열기 프로필로 분화 권장
- 구조가 같은 코인 6장(ZIZ_spark_chain, ECH_resonator, COM_neon_dart, COM_edge_file, UNC_tails_tax, UNC_heads_up) — 열기 프로필로 분화 권장
