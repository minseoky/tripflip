# 기획 수정안 대조 2부 (PLAN2, 2026-12-29) — 이벤트 후속 ~ 미확정 목록

- 담당: PLAN2(Fable). 대상: 웹 v18(`sha-209fc8c` + 작업 트리의 FX46/FX47 미커밋 변경). 읽기 전용 — 코드·데이터는 바꾸지 않았다(스크래치 `out/plan2/*.mjs` 만).
- 판정: ✅ 구현·일치 / 🟡 부분 / ❌ 미구현 / ⚠️ 충돌(기획안과 현재 규칙이 다름). 근거는 **직접 연 파일:줄·데이터 ID·테스트·드라이런**만. 추측은 "확인 필요" 로 적었다.
- 원칙(주인님): 기획과 일치하는 것은 재구현하지 않는다(§17). 수치·명칭·세부 효과는 확정하지 않고 §15 결정표로 넘긴다.
- PLAN1 산출물(`docs/PLAN_REVIEW_20261229.md`)과 같은 열(ID|요구|판정|근거|갭|후보 작업|확정 필요)·같은 규모 기호(S 반나절 이하·M 1~2일·L 3일 이상, 이 문서는 XS 도 씀). 이 문서의 ID 접두는 `P2-`. PLAN1 과 겹치는 주제(캐릭터·몬스터 체력 회복·음성)는 다루지 않았다.
- 작업 트리 주의: 검토 도중 FX46(막 전환 보스 분기)·FX47(샘플 플레이 버그 회귀 테스트)이 병행됐고 검토 끝 무렵 `0955964 release: FX47` 로 커밋됐다. 표의 `[FX46]` 표시는 그 커밋에 들어간 변경이며, 줄 번호는 커밋 직전 작업 트리 기준이다(FX46 변경 파일 외에는 동일).

## 0. 집계

| 판정 | 건수 |
|---|---|
| ✅ 구현·일치(재구현 금지) | 30 (순수 27 + 복합 3: P2-SV-3·P2-UI-11·P2-TX-1) |
| 🟡 부분 | 24 |
| ❌ 미구현 | 21 (장신구 8·스토리/도전 5·기록·도감 4·기타 4) |
| ⚠️ 충돌 | 11 |
| 🟢 버그 5건 — 이미 해결 | 5 (§13, 역방향 표시 불일치 1건 새로 발견) |
| 제안(판정 없음) | 1 (P2-TX-5 린트 규칙) |
| 합계 | 92 |

⚠️ 11건: P2-EV-1(이벤트 지속 효과가 숨은 수정자) · P2-RW-3(대가형 유물이 일반·보스 풀) · P2-CUR-1('칩' 은 금지어·UI 배지·콘텐츠 이름과 충돌) · P2-ST-1(외계 종족 ≠ 인간 변신) · P2-ST-3(엔딩 명언형·첫 클리어=귀환) · P2-ST-6(4막 vs 3막) · P2-ST-7(충돌 문구 목록) · P2-ST-9(진행 사다리 노출) · P2-TK-4(콜 뱃지 = v2 폐기어 '콜' 부활) · P2-CX-5(도감 총량·실루엣이 숨은 콘텐츠 노출) · P2-GX-2(바탕·본문·1/3/4막 배경이 보라 계열).

---

## 1. 이벤트 후속

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-EV-1 | 런 내 지속 효과("가시 1 영구" 류)를 숨은 패시브가 아니라 **대응 고유 유물**로 지급 | ⚠️ | 이벤트의 런 지속 효과 8건이 `run.runMods`/`run.flags` 에만 저장되고 UI 가 목록으로 보여주지 않는다. `src/shared/events.js:424-428`(`modifier` → `r.runMods.push`), `:418-423`(`setFlag` → `r.flags`), `src/client` 전체에서 `runMods` 참조 0건, 유물 트레이·유물 보기는 `run.relics` 만 읽음(`src/client/runscreens/hud.js:41,72,122`, `src/client/scenes/relicview.js:31`). 전수 표는 §1.1 | 기획안 "유물로 지급" ↔ 현재 "숨은 수정자". 특히 `EV_glass_desert`(가시 +1, `data/v2/events.json:1125`), `EV_zen_garden`(safeHeat +1·drawPerTurn −1, `:620-625`), `EV_tarot_slug`(headsBonus +5, `:448`), `EV_moon_pool`(headsBonus −10, `:875`), `EV_mushroom_tea_house`(headsBonus −5, `:173`), `EV_hex_tattoo`(multBonus +20, `:1990`), `EV_pit_boss_office`(flag `skip_final_elite`, `:1433`) | **EV1_hidden_to_relic**(M): 7 `modifier` 효과를 각각 `kind: event` 유물 ID 로 바꾸고 `addRelicDraft` 로 지급(엔진 수정 거의 없음 — 유물 수정자 합산 경로 `expectedModifiers` 가 이미 있음). `setFlag` 1건은 "최종막 정예 생략" 표시만 추가(유물화 여부 결정). 검증: `test/shared/v2/run_dispatch.test.js` 류에 "이벤트 효과 = 유물 1개 추가·modifiers 동일" 속성 테스트 + 유물 보기 캡처 | 새 유물 7개의 **이름·아이콘·문구**(주인님) · 음수 효과(찻집·달 웅덩이)를 "저주 유물(`rarity: curse`)" 로 둘지 |
| P2-EV-2 | 같은 런 같은 이벤트 중복 금지 | ✅ | 맵 생성 `src/shared/runmap.js:142-166`(`usedEvents = new Set(seenEvents)` → 후보 없으면 전투로 대체), 노드 진입 `src/shared/v2/run.js:498-499`(`r.seenEvents.push`), 저주 이벤트 교체 `:415-426`. 테스트 `test/shared/runmap.test.js:425-442`, `test/shared/run.test.js:1424-1430`, `test/shared/v2/curse_run.test.js:263-266` | 없음(재구현 금지) | — | — |
| P2-EV-3 | 같은 런 같은 유물 중복 획득 금지 | ✅ | 정예·보스 보상 `src/shared/v2/run.js:239,265,269`, 보스 3택 `:278-281`, 저주 묶음 `:286`, 상점 진열 `:340`, 이벤트 무작위 유물 `src/shared/events.js:298,311`, 고정 유물 `:122`(보유 시 무시) + 데이터 `require hasRelic == 0`(`events.json:479,525,1314,1451`). 불변식 테스트 `test/shared/run.test.js:163` | 해제·상점 제거한 저주 유물은 다시 나올 수 있음(필터가 현재 보유만 봄) — 기획 위반은 아님 | — | — |
| P2-EV-4 | 선택에 따라 등장하는 **순차 이벤트**(런 내·영구 진행 상태) | ❌ | `hasFlag` 조건 데이터 0건, `setFlag` 1건(`EV_pit_boss_office`, 소비처는 맵 생성 `runmap.js:36,59`), `requires/chain/followup` 키 없음. 엔진은 `hasFlag`(`events.js:34`)·`requireText`(`runscreens/model.js:271`) 를 이미 지원 | 런 내 체인은 데이터만 쓰면 되지만, **영구(스토리) 진행 상태는 세이브에 자리가 없다**(§4 P2-ST-8) | **EV2_chain_events**(S, 런 내): `setFlag`/`hasFlag` 로 2~3단 체인 1종 시범 + `resolveEventNode` 단위 테스트(현재 직접 테스트 0건). 영구 체인은 P2-ST-8 선행 | 체인 소재·단수(주인님) |
| P2-EV-5 | 필수 스토리 진행은 무작위 확률 비의존 | 🟡 | 인트로(`src/client/scenes/runstart.js:7-11`)·엔딩(`src/client/scenes/result.js:203`)은 결정적. 막 보스는 막마다 2종 중 `rng.pick`(`runmap.js:193`)이고 보스 대사 컷은 보스별 1회(`src/client/battle/session.js:97-101`)라 **보스 서사 전부 보기는 확률 의존**(진행 차단은 아님). 이벤트 노드 등장은 40% 등 확률(`acts.json` 층 규칙) | 새 기획의 "필수 스토리 이벤트" 가 생기면 이벤트 노드 확률에 걸리면 안 됨 | 스토리 비트를 **보스 전/후·막 전환 고정 지점**에 두는 방식(FX46 `actBridge` 자리 재사용)이면 추가 엔진 없음 | 필수 비트의 위치(막 전환 vs 고정 노드) |

### 1.1 이벤트 런 지속 효과 전수 (`data/v2/events.json`, 저장 경로는 `src/shared/events.js`)
| 이벤트 | 선택지 | op | 수치 | 저장 | 유물 목록에 보이나 |
|---|---|---|---|---|---|
| EV_mushroom_tea_house | 1 (:169,:173) | maxHp / modifier | +5 / headsBonus −5 | `r.maxHp` / `r.runMods` | 체력 수치만 / **숨김**(코인 툴팁 앞면 % 에만 녹음 `battle/v2/tips.js:44`) |
| EV_tarot_slug | 0 (:448) | modifier | headsBonus +5 | `r.runMods` | **숨김** |
| EV_tarot_slug | 1 / 2 (:459 / :475,:479) | nextCombat / maxHp+relic | 축복 2 / −5·REL_moth_wings | 1회성 / `r.relics` | — / 보임 |
| EV_bad_trip_memory | 0 / 1 (:501 / :521,:525) | maxHp / maxHp+relic | −6 / −10·REL_lucky_sevens | `r.maxHp` / `r.relics` | 체력만 / 보임 |
| EV_zen_garden | 0 (:620,:625) | modifier ×2 | safeHeat +1, drawPerTurn −1 | `r.runMods` | **숨김**(게이지 툴팁 "열기 N까지는 터지지 않아요" 만 `tips.js:29`, 뽑기 −1 은 표시 없음) |
| EV_moon_pool | 0 (:875) | modifier | headsBonus −10 | `r.runMods` | **숨김** |
| EV_jelly_wedding | 0/1/2 (:935/:945/:965) | maxHp / combat / maxHp 50% | +8 / 골드70+코인 / +4 | `r.maxHp` | 체력만 |
| EV_glass_desert | 0 (:1125) | modifier | startSpikes +1 | `r.runMods` → `battle.js:1819` | **숨김**(전투 중 가시 아이콘만, 출처 없음) |
| EV_glitch_altar | 0 (:1365) | maxHp | −8 | `r.maxHp` | 체력만 |
| EV_pit_boss_office | 0 (:1433) | setFlag | `skip_final_elite` | `r.flags` | **숨김**(결과 칩 1회 `runscreens/model.js:290,337`) |
| EV_hex_tattoo | 0 / 1 (:1990,:1995 / :2006) | modifier+relic curse / maxHp | multBonus +20 / +6 | `r.runMods`+`r.relics` / `r.maxHp` | **숨김** / 체력만 |
| 유물 지급형(보임) | EV_coin_well·lost_tourist·coin_collector·cactus_duel·confession_booth·broken_stained_glass(REL_cracked_mirror)·pit_boss_office 1(REL_dealers_eye)·backalley_dealer·overdue_notice·ominous_gift·curse_market·debt_octopus | relic | — | `r.relics` | 보임 |

이벤트 전용 유물(kind event): REL_cracked_mirror·REL_moth_wings·REL_dealers_eye·REL_lucky_sevens + 저주 유물 9종(REL_lead_boots·dull_dial·tight_glove·rip_off_tag·oily_rag·leaky_canteen·thin_shell·blocked_slot·tax_stamp, `rarity: curse`). 1회성(`nextCombat`·`combat.playerStatus`)은 기획의 "런 지속" 이 아니므로 제외.

---

## 2. 보상·유물

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-RW-1 | 일반 전투 기본 보상 = 재화 + 코인 선택, 추가 보상은 확률 | ✅ | `src/shared/v2/constants.js:20-22`(별빛 10–18·코인 3택·가중 62/31/7), 소모품 25% `:21`, 생성 `src/shared/v2/run.js:248-260`, 일반 전투 유물 없음 `:262` | 없음 | — | 수치는 BAL 영역(변경 금지) |
| P2-RW-2 | 정예 보상은 난이도에 비례 | 🟡 | 정예 = 별빛 25–35·소모품 50%·일반 유물 1 자동(`constants.js:20-21,28`, `run.js:262-269`). **kind 별 고정값**이며 적 ID·막·행에 따른 가중 없음 | "비례" 의 기준(정예 체력? 막?) 이 없음 | 보류 — 정예 간 난이도 편차가 실제로 큰지 BAL 봇 지표부터(`tools/bot/autoplay.mjs`) | 비례 축 정의(주인님) |
| P2-RW-3 | 일반 유물은 긍정, 부정 효과는 계약·저주 유물만 | ⚠️ | 보상 풀(`kind: common/boss`)에 음수 수정자 유물 **13종**: common REL_chill_stone(maxHp −8)·REL_tails_charm(headsBonus −5)·REL_mojo_jar(safeHeat −1)·REL_gilded_frame(rarityDelta common −10)·REL_lead_lining / boss REL_house_chip(maxHp −10)·REL_loaded_pouch(drawPerTurn −1)·REL_void_dial(headsBonus −15)·REL_greed_engine(bustDamagePct 300·maxHp −14)·REL_monks_calm(heatCap 4·maxHp −16)·REL_edge_lord(headsBonus −10)·REL_echo_chamber(handMax −2)·REL_infinite_bag(handMax −2)·REL_croupier_badge(shopDiscountPct −20) (`data/v2/relics.json`, `constants.js:28`). 별도 "계약" 종류 없음(grep 0); 저주 유물 9종만 `rarity: curse` | 기획안은 "일반 유물=긍정" — 현재는 **대가형(trade-off) 유물이 일반·보스 풀에 섞여 있음**. 다만 BAL5~BAL10 이 이 대가로 밸런스를 맞춘 상태(`bal8-regression-cause` 메모) | 결정 후 **RW1_relic_kinds**(S~M): `kind: contract` 신설 또는 13종을 저주 풀로 이동 — 밸런스 재검증 필수(BAL 봇) | 대가형 유물을 "계약" 으로 분류할지, 아예 긍정화할지(주인님) |
| P2-RW-4 | 부정 효과 유물은 위험을 인지한 상태에서 선택(카드에 부정 효과 표시) | ✅ | 유물 text 를 이득/대가로 분리해 그림(`src/client/runscreens/model.js:252-260 splitRelicText`), 선택형 카드는 대가 줄이 먼저 자리를 받음(`runscreens/relic_fit.js:80-82`), 접히면 `…`+호버 전체(`runscreens/picker.js:270,345-352`), 유물 보기 `대가:` 줄(`scenes/relicview.js:65-69`), 저주 등급 칩·금 간 테두리(`gfx/relicrarity.js:9,32,69`), FX37 받지 않기(`RULES_V2 FX37`) | 없음(재구현 금지) | — | — |
| P2-RW-5 | 소모품이 위기 대응 외 선제 전략 구성에도 쓰임 | ✅ | `data/v2/items.json` 15종: 위기 대응 5(식힘 캔디·냉정 민트·응급 젤리·거품 포장·해독제) / 선제·전략 10(축복 3종·뒤집기 2·뽑기 2·열기 +3·복제·폭죽) | 효과가 완전히 같은 쌍 3조(mirror_candy=retoss_jelly, mojo_soda=call_token, luck_drop=bless_incense) — 다양성 갭 | **RW2_item_dedupe**(S, 콘텐츠): 중복 3쌍 분화 | 새 효과(주인님) |
| P2-RW-6 | 유물(런 내)과 장신구(영구 해금·도전 모드 장착) 구분 | ❌ | `trinket|장신구|loadout|equip` 코드·테스트 0건; 런을 넘기는 것은 `save.unlocks`(코인·유물 해금·doseMax·daily)뿐(`src/shared/save.js:12,61,113-119`) | 장신구 시스템 전무 → §6 | §6 | §6 |

---

## 3. 재화·세계관

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-CUR-1 | "별빛 조각" → 카지노 세계관의 "칩" 으로 변경 | ⚠️ | 현재 '칩' 은 **S25 금지어**(화폐 별칭 금지: `data/v2/glossary.json:110`, `data/slop_rules.json:44,283`, `docs/TERMS.md:48`, `docs/VOICE.md:16,75`)이고, UI 배지 이름(결과 칩·의도 칩·저주 시점 칩·태그 칩 — 코드 식별자 `chip` 525건/70파일)·콘텐츠 이름(하우스 칩·피의 칩·보험 칩·행동 「칩 던지기」·위성 「칩 더미」「별빛 칩 탑」)·서사("네 칩에 이름을 찍어 둔 건 나야" 등 flavor 11줄, 보스 대사 5줄)에서 **다른 뜻**으로 이미 쓰인다. 화폐 이름 상수 없음(`src/shared/v2/terms.js` 에 화폐 항목 없음), 하드코딩 약 100건/30파일 + 테스트 10건/8파일(§3.1) | 이름을 '칩' 으로 바꾸면 ① 린트·테스트 전면 실패 ② `src/client/scenes/event.js:332` "코인 칩을 누르면 정보" 가 화폐와 즉시 혼동 ③ 유물 「하우스 칩」「피의 칩」·코인 「보험 칩」 이 화폐명을 품음 ④ 적 의도 「칩 던지기」 = 화폐 던지기로 읽힘 ⑤ "칩은 전부 두고 오시길"(하우스) 가 보상 '칩 +n' 과 충돌 | 결정 후 **CUR1_rename**(M): `tools/term_apply.mjs` 표 패턴으로 일괄 치환 + 용어집·린트 규칙(S25 에서 '칩' 제거, UI 배지는 코드명 `chip` 유지·플레이어 문구에서 "배지/표식" 으로) + `hub.js:19` 로어 필터·`tutorial_v2.test.js:170` 갱신 + `curse_spec`→`coins.json`, `keywords.json`→`shared/v2/keywords.js` 재생성 | **재화 이름(주인님)** — §3.2 후보 A/B/C |
| P2-CUR-2 | 전투 코인과 상점 재화의 역할 구분 | ✅ | 코인 = 주머니의 던지는 물건(`data/v2/coins.json`), 재화 = `run.gold`(상점·건너뛰기·이벤트 비용, `keywords.json:384` "상점에서 쓰는 돈"). 코인을 재화로 쓰는 경로 없음(전당포 `EV_pawn_shop` 은 코인→재화 판매) | 이름이 '칩' 이 되면 "코인 ↔ 칩" 구분은 오히려 선명하나 위 충돌이 생김 | — | — |
| P2-CUR-3 | 재화·아이템·몬스터·지역 명칭이 카지노·트립 세계관과 연결 | 🟡 | §3.3 집계: 코인 186 중 카지노 ~28·트립 ~7·추상 ~18·사물 ~133 / 유물 95 중 카지노 ~34·추상 ~7 / 적 45 중 카지노 5·환각 ~8 / 보스 6 중 카지노 3 / 이벤트 32 중 카지노 ~10·환각 ~6·추상 3. **막 이름은 4막(공허 카지노)만 카지노**(`data/v2/acts.json:6,37,69,101`) — 1~3막은 환각·글리치 | 지역 명칭이 기획안 후보(불야성 카지노·침몰 카지노·유리 사막·기록 보관소·폐기물 처리장·주조소·기억 보관 시설·하우스 본점)와 하나도 겹치지 않음(`EV_glass_desert` "유리 사막" 만 어휘 겹침) | §4 스토리 결정에 종속 | 지역 명칭(주인님) |
| P2-CUR-4 | 추상 분위기 명칭 목록 | 🟡 | 코인: 징조·흑점·일식·후광·자정·소등·쉿·본그림자·역행 코인·수줍은 코인·눌러앉은 코인·눈금 없는 다이얼·접힌 시계·블링크·소멸 별·특이점·초신성·곁눈질·별 꿰기 / 유물: 시간 고리·네 번째 선택·메아리 방·왼끝 다이얼·무딘 다이얼·깨진 거울·달 먼지. 운명·공허·가능성·꿈·영혼을 쓴 이름은 0(ID 수준 `fate_dial·void_*` 잔존, '공허' 는 ACT_4 제목뿐) | VOICE §9 규칙(시적 명사 1회) 은 지켜짐. 세계관 연결 강화는 콘텐츠 결정 | 보류 | — |
| P2-CUR-5 | TRIP 복합 의미(여행·환각·플립) | 🟡 | 환각 의미만 명시(`data/flavor.json:116-118,207-208` 트립 캔디·환각 세계), 플립은 제목(`src/client/index.html:8,22`, `credits.js:8`), '여행' 0건, v1 '트립 게이지' 는 폐기어(`data/slop_rules.json:44`). 복합 의미를 **설명하는 문장은 없음** | 기획 의도(복합 의미)를 어디서 드러낼지 미정 | 스토리 개정 시 한 줄(크레딧·인트로)로 — 별도 브리프 불필요 | 드러낼지 여부(주인님) |
| P2-CUR-6 | 트립캔디 = 가상 물질 설정 일치, 약물 미화·실제 약물명 없음 | ✅ | 실제 약물명(마약·대마·LSD·엑스터시·코카인·필로폰·헤로인·환각제·약물·주사) **0건**(data/·src/client·VOICE). 캔디 문구 전수 §14.2. v2 아이템은 「식힘 캔디」(`data/v2/items.json:5`, art 만 `consum_trip_candy`) | 미화 소지: 난이도 '도즈' 이름 "한 알·두 알·…·과다 복용"(`data/v2/acts.json:250-307`), 에필로그 "한 알 더·중독·과다 복용"(`flavor.json:180-197`), 업적 "중독"(`achievements.json:312`), 로어 "캔디를 한 알 더 먹을수록 하우스가 튼튼해진다"(`flavor.json:309`) — **복용 횟수 = 난이도 진행** 구조 | §14 등급 검토 목록으로 이관 | 도즈 명칭 유지 여부(주인님) |

### 3.1 '칩' 현재 용례 (수: 줄 단위, 생성물 제외)
| 분류 | 건수 | 대표 | 개명 시 충돌 |
|---|---|---|---|
| UI "칩"(작은 사각 배지) 코드 식별자 | src/test 467 | `gfx/cursechip.js:27,38,53`(저주 시점 칩), `battle/v2/model.js:98 intentChipParts`(의도 칩), `gfx/stratchip.js:50,55`(태그 칩), `scenes/event.js:72 effectChips`(결과 칩), `gfx/relicrarity.js:62-82`, `keywords/glossary_tab.js:27` | 코드명은 그대로 둬도 됨. 플레이어 문구 1건 `scenes/event.js:332` "코인 칩을 누르면…" 은 충돌 |
| 용어집·린트가 '칩' 을 금지 | glossary 6·slop_rules 6·VOICE 6·TERMS 11 | `data/v2/glossary.json:110`(S25 forbidden `칩(?![가-힣스])`), `data/slop_rules.json:44,283`, `src/client/scenes/hub.js:19` 로어 필터, `test/client/tutorial_v2.test.js:170`(loreTips 에 '칩' 없어야) | **최우선 수정** |
| 콘텐츠 이름 | 16 | 유물 하우스 칩 `data/v2/relics.json:862`·피의 칩 `:1012`(flavor `:1034` "칩 대신 몸으로 건다"), 코인 보험 칩 `coins.json:9526`, 행동 「칩 던지기」 `bosses.json:18`, 위성 「칩 더미」`:106`·「별빛 칩 탑」`:1209` | 유물·코인 이름 개명 또는 화폐 이름을 다른 것으로 |
| 서사·대사(카지노 칩 = 하우스 소유) | flavor 11·lore 1·bosses v2 5·relics 1·acts(v1) 1 | `flavor.json:129,165,174,237-246,251,257`, `lore.json:26`, `bosses.json:115-121,1220` | "하우스가 네 칩을 쥐고 있다" 와 "보상 칩 +12" 가 한 화면에 — 의도된 아이러니로 쓸 수도 있으나 설명 필요 |
| 통계 짧은 라벨 '별빛' | 3 | `src/client/meta/model.js:196,201`, `scenes/hub.js:182` | 같이 교체 |

'별빛 조각' 전수: 126건/44파일(src/client 24·src/shared 6·data v1 24·data v2 41·test 19·docs 4). 문자열을 단언하는 테스트: `test/client/event_summary.test.js:71`, `fx29b.test.js:129`, `runscreens.test.js:101`, `test/shared/v2/reward_result_dup.test.js:25,36`, `keywords.test.js:177`, `keywords_v2.test.js:22`, `glossary.test.js:15`(골드→별빛 조각 금지 맵), `glossary_terms.test.js`, `test/tools/slop_lint.test.js:149,156`, `test/fixtures/slop_cases.json:5,14`.

### 3.2 재화 이름 후보 (확정은 주인님)
| 후보 | 장점 | 단점·충돌 | 추천 |
|---|---|---|---|
| A **칩** | 기획안 원안. 카지노 직결, 두 글자 | §3.1 충돌 5종(린트·UI 배지 문구·유물/코인 이름 3개·적 행동·하우스 대사). 코드 식별자 `chip`(UI 배지) 와 플레이어 용어가 갈라져 앞으로 모든 에이전트가 혼동 | |
| B **하우스 칩**(화폐를 "하우스 칩" 으로, 짧은 라벨 '칩') | 세계관(하우스가 발행한 칩)과 서사("네 칩에 이름" ) 가 **자연스럽게 연결** — 하우스의 칩을 쓰며 하우스와 싸우는 아이러니가 설정이 됨 | 유물 「하우스 칩」(`relics.json:862`) 개명 필요(1건), A 와 같은 린트·배지 문구 수정 | **추천** — A 의 충돌 중 "서사 충돌" 을 설정으로 흡수하고, 짧은 라벨은 '칩' 으로 두면 HUD 폭 문제 없음 |
| C **토큰** | 충돌 0(`토큰` 은 「콜 토큰」 아이템 1건만, 린트 금지어 아님), 카지노·아케이드 어휘 | 기획안 원문("칩") 과 다름, 카지노보다 오락실 느낌 | 대안 |

---

## 4. 스토리 핵심 설정·도입부·구조

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-ST-1 | 주인공 = 인간이 몬스터(외계인) 형태로 변신, 무그 형태로 도착, 직원 무관심 | ⚠️ | 현재 "작은 외계 도박꾼"(`docs/GDD.md:13,41`), 종족 부제 "별눈 외계인·버섯 외계인…"(`data/v2/species.json:6,73,143,222,304,390`), 종족 로어가 각각 별개 존재(`data/lore.json:3-8`, 에코 "원래 둘이었다"). "인간이었다" 설정 0건. 첫 런 무그 고정 없음(PLAN1 영역) | 종족=변신 형태로 재해석 가능하나 텍스트가 전부 "외계인 종족" | **ST1_lore_rewrite**(M, 텍스트): 종족 부제·로어·인트로 2장면·크레딧 | 변신 설정 문구(주인님) |
| P2-ST-2 | 카지노에 두고 온 것은 **기억**, 스스로 맡긴 사실은 후반 공개 | ❌ | 서사 텍스트에 '기억' 설정 없음. 근접 1건: 이벤트 「터짐의 기억」(`data/v2/events.json:490-530`, v1 "기억은 가끔 물건을 돌려준다")·v1 `data/events.json:76` "기억은 남겨 줄게. 기억은 공짜야." — 우연히 호환, 재활용 후보 | 현재 "두고 온 것" = **확률/코인**("하우스 서랍으로 들어갔다" `flavor.json:215`, "되찾을 것은 하나다. 네 코인이 네 것이라는 사실" `:152`) | ST1 에 포함 | 공개 시점(몇 번째 클리어) |
| P2-ST-3 | 진엔딩 = 수용의 시작, 설교 금지 | ⚠️ | 엔딩 마지막 줄 "운은 확률이 아니라 태도였다."(`flavor.json:175`, lg 폰트 `cutscene.js:101`) 는 명언형(VOICE §2 금지 패턴·S01 류) — 같은 문장이 글림 대사(`species.json:53`)·GDD 톤 가이드(`GDD.md:43`)에도. "네 것이다. 처음부터."(`:174`), 후일담 "집에 돌아왔다"(`:183`) 는 **첫 클리어 = 귀환 완결**로 읽힘 | 엔딩은 매 승리 재생(`result.js:203`, `CUT_END` 는 기록만 하고 읽지 않음 `:207`), 클리어 횟수 분기 없음 | **ST2_ending_branches**(M): 1·2·3번째 클리어 엔딩 분기(`CUT_END` 자리 + `stats.wins`/새 카운터) | 3개 엔딩 내용(주인님) |
| P2-ST-4 | 로우폴리 3D 도입 → 2D 전환 | ❌ | WebGL/three 사용 0(`index.html:13` 2D canvas). 후순위(브리프) | — | 로드맵 맨 뒤 | — |
| P2-ST-5 | 반복 런마다 긴 도입 강제 금지 | ✅ | 인트로는 계정당 1회(`src/client/scenes/runstart.js:7-11` `seenCut(CUT_INTRO)`), 건너뛰기 버튼·Esc(`cutscene.js:116`), 4장면 8줄. 보스 대사 컷은 보스별 1회(`battle/session.js:97-101`) | 막 소개 오버레이는 **매 런·매 막**(`runmap.js:305-335`, seen 게이트 없음) — 탭 1회로 넘어가므로 "긴 도입" 은 아님 | (선택) 막 소개에 `seenCut` 게이트 — FX46 과 조율 | — |
| P2-ST-6 | 막 수: 기획안 "3막, 3막 보스 = 하우스" vs 현재 4막 | ⚠️ | `data/v2/acts.json:4-117` 4막(ACT_4 공허 카지노 3층: 휴식·정예·보스), 하드코딩 `src/shared/v2/run.js:223-224`(`r.act === 4` 승리)·`:924`, v1 `src/shared/run.js:196-197,823`, 라벨 `runmap.js:257,314` '최종막'·`codex.js:197` '하우스', 도즈 10 "하우스 체력 400"(`acts.json:306-311`), 업적 `ACH_act3`(bosses≥3, `achievements.json:56-65`), 새 테스트 `test/client/act_text.test.js:30` `mapBosses(4)===['BOSS_the_house']` [FX46] | 3막 통합 시 BAL7/8/10 의 막별 적 체력 곡선(`tuning.json`)·3막 보스 2종(주교 404·성가대) 거취·점수 상수가 함께 흔들림 | **ST3_three_acts**(L, 선행 결정 필수): 데이터(ACT_4 제거, ACT_3 bosses 교체)+하드코딩 4곳+업적+테스트+밸런스 재검증 | 3막 통합 여부·3막 기존 보스 거취(주인님) |
| P2-ST-7 | 현재 서사가 기획안 스토리와 충돌하는 문구 | ⚠️ | §4.1 표 | — | ST1·ST2 | — |
| P2-ST-8 | 저장 구조에 스토리 단계(영구)·런 분리 가능 | 🟡 | 사용자당 단일 JSON 블롭(`src/server/store.js:1,167-170`), 최상위 키 고정·미지 키 거부(`src/shared/save.js:16,86`), `run` 은 별도 키(`:67,327-333`)로 **런/영구 분리는 이미 됨**. 스토리 단계 필드는 없음. 후보 자리: `settings.tutorialSeen`(불리언 64키, `:42-44` — 카운터 불가), `stats.wins`·`records[sp][dose].wins`(`src/shared/unlocks.js:65-68,79`), 새 최상위 `story` 키(TOP_KEYS·validate·defaults·migrate·merge·checkMonotonic 수정, `SAVE_VERSION` 1→2 `src/shared/constants.js:188`). 서버는 같은 `save.js` 로 검증(`src/server/server.js:312-316`) | 도전 모드 승리가 `stats.wins` 에 섞임 → 진엔딩 게이트는 **별도 카운터** 필요 | **SAVE1_story_meta**(S~M): `story:{stage, clears:{major, challenge}}` 키 + migrate + merge(max) + 서버 동일 모듈 | 단계 정의(주인님) |
| P2-ST-9 | 스토리/도전 분리·진엔딩이 도전 해금·주요 클리어 3회·첫 클리어가 최종처럼 보임·진행률/단계/남은 횟수 비표시·도전 UI 진엔딩 전 비노출 | ⚠️ | 첫 승리 전 도즈 숨김은 됨(`speciesselect.js:37-38`). 그러나 노출되는 것: 허브 '열린 난이도 N'(`hub.js:170`), 잠긴 종족 "해금: 업적 「하우스 파산」 — 하우스를 격파한다."(`speciesselect.js:19-26`, `meta/model.js:56,79`), 업적 탭 전체 조건("도즈 10 으로 승리한다" `achievements.json:313,322`, "1/2/3막 보스를 격파한다" `:34,46,58`)(`codex.js:114-141`), 첫 클리어 결과의 "종족 해금: 에코"·"업적 달성 · 하우스 파산" 카드(`unlockcards.js:36-40`), 후일담 제목 "한 알 더/중독/과다 복용"(`flavor.json:180-197`), 결과 `난이도 ${dose}`(`result.js:321`) | 기획 "첫 클리어가 최종처럼" 과 정면 충돌(다음이 있음을 여러 곳에서 암시) | **ST4_hide_ladder**(S): 진엔딩 전 업적·해금 조건 문구 마스킹, 도즈/도전 UI 게이트 | 무엇을 숨기고 무엇을 남길지 |
| P2-ST-10 | 1·2·3번째 주요 런 내용 | ❌ | 분기 없음(§D: 종족·도즈 분기만 `story.js:29-32`) | — | ST2 | 내용(주인님) |

### 4.1 충돌 문구 목록 (현 작업 트리, `[FX46]` = 미커밋 편집본)
| 파일:줄 | 문구 | 충돌 |
|---|---|---|
| `data/flavor.json:118` [FX46] | "돌아가려면 네 개의 환각 세계를 지나야 한다."(커밋본 "세 개의…") — `story.js:89` `slice(0,2)` 라 **현재 화면에 안 뜸(데드 텍스트)** | 막 수 |
| `docs/GDD.md:41` | "세 개의 환각 세계를 지나 공허 카지노에서" | 막 수(3+1) |
| `data/flavor.json:155` [FX46] | "최종막 지배인은 하우스다. 이긴 적이 없어서 규칙이 두꺼워졌다." | 막 수·하우스 구도 |
| `flavor.json:169` / `achievements.json:73-74` | 엔딩 제목·업적 "하우스 파산 — 하우스를 격파한다." | 하우스=격파 대상 |
| `flavor.json:171,117,152` | "하우스가 쥐고 있던 확률이 손가락 사이로…", "그 코인은 전부 하우스 것이다", "되찾을 것은 하나다…" | 하우스=절대 악·되찾기 |
| `flavor.json:215,222-223` | "그걸 계산하던 기계가 하우스 서랍으로 들어갔다고 한다", "하우스는 확률을 팔아. 못 팔면 자기가 가져" "네 몫도 저기 테이블에 쌓여 있어" | 빼앗김 = 피해자 프레임 |
| `lore.json:32`, `bosses.json:1215,1219` | "모든 확률을 쥔 존재… 하우스는 항상 이긴다", "네 운, 처음부터 내 거였어", "가져가. 네 확률." | 하우스 구도 |
| `flavor.json:129,237,241-242`, `lore.json:26` | "칩 뒷면에 이름을 따로 찍는다… 네 칩에도 벌써", "네 칩에 이름 찍어 둔 건 나야", "칩에 손님 이름을 찍는 일" | **"하우스 칩에 이름" ↔ "피해자 아님"**: 현재는 하우스가 일방적으로 표식 → 피해자. "스스로 맡김" 으로 가면 "이름 찍기" 를 **위탁 영수증**으로 재해석하면 충돌이 풀린다(문구만 수정) |
| `flavor.json:175` (+`species.json:53`, `GDD.md:43`) | "운은 확률이 아니라 태도였다." | 설교·명언형 |
| `flavor.json:174,183,161` | "네 것이다. 처음부터.", "집에 돌아왔다. 집은 그대로다.", "긴 낮잠이었네." | 첫 클리어 = 완결 |
| `flavor.json:207-208,116,214`, `GDD.md:41` | "트립 캔디는 한 알만 먹기로 했다/세 알째", "캔디 봉지는 아직 손에 있다", "너무 많이 먹고… 불시착" | 사고형 도착 ↔ 자발적 위탁 |
| `acts.json:250-307`, `flavor.json:180-197,309` | 도즈 "한 알·두 알·…·과다 복용", 후일담, "캔디를 한 알 더 먹을수록…" | 도즈 체계 = 복용 은유(기억 설정과 무관) |
| `species.json:6,73,…`, `lore.json:3-8` | "별눈 외계인", 종족별 독립 로어 | 인간→변신 설정 부재 |
| `data/v2/acts.json:6,37,69,101` | 용해하는 버섯 달·만화경 사막·글리치 성당·공허 카지노 | 지역 후보와 불일치(카지노는 4막만) |

---

## 5. 도전 모드·Trip Depth

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-DP-1 | 도전 모드(AFTER TRIP 후보명)·스토리 내부 Depth 1~3 와 분리 | ❌ | 난이도 축은 **도즈 0~10 단일**(`data/v2/acts.json:247-306`, `src/shared/v2/run.js:32-53`). 'Trip Depth'·'도전 모드' 0건. 일일 도전은 별도 씬(`scenes/daily.js`, 도즈 0~3 고정 `src/shared/daily.js:17`) | 도즈가 "도전 Depth" 의 원형. 모드 구분 필드(`run.mode`) 없음 | **DP1_challenge_mode**(M): `run.mode: 'story'|'challenge'` + 도즈 → Depth 재명명·게이트(진엔딩 후) + 기록 분리 | 명칭(AFTER TRIP?)·Depth 수(주인님) |
| P2-DP-2 | 최초 Trip Depth 1, 완만한 지수 증가 | 🟡 | 도즈 1 적 체력 +10%, 5 보스 +20%/피해 +10%, 10 하우스 400(`acts.json`), 점수 배수 `10+dose`(`run.js:120-121`) — 선형 가산 | "지수" 곡선 아님. 수치는 BAL 영역 | DP1 에서 곡선 재설계는 BAL 브리프로 | 곡선·수치(주인님/BAL) |
| P2-DP-3 | 특정 Depth 진행 불가 방지 | 🟡 | 봇 검증 도구는 있음(`tools/bot/autoplay.mjs`, BOT2 `docs/DEPTH_AUDIT.md`) 이나 도즈별 클리어율 게이트는 없음 | — | **DP2_depth_gate**(S): 도즈 n 별 봇 클리어율 하한 테스트 | 하한값 |
| P2-DP-4 | 일부 Depth 추가 제약·**누적 적용** | ✅ | `doseEffects` 가 1..n 전부 누적(`src/shared/v2/run.js:39-50`: modifiers 합산·스칼라 덮어씀·startCurse·extraElite·sealRelic) | 재구현 금지(이름만 바꾸면 됨) | — | — |
| P2-DP-5 | 최대 해금 Depth 는 캐릭터 간 공유, 캐릭터별 최고 클리어·기록 별도 | ✅ | `unlocks.doseMax` 계정 단일값(`src/shared/save.js:12,118`, `unlocks.js:91`), 종족×도즈 기록 `records[SP][dose]={runs,wins,bestScore,bestTimeSec,bestFloor}`(`save.js:23-25,140-157`, `unlocks.js:62-74`) | UI 는 종족별 도즈 합산만(`meta/model.js:155-164`, `stats.js:77-84`) — 종족별 최고 Depth 미표시 | **DP3_stats_best_depth**(S, UI): 통계 화면에 종족별 최고 도즈 | — |
| P2-DP-6 | 도전 UI 진엔딩 전 비노출 | 🟡 | 도즈 버튼은 첫 승리 전 숨김(`speciesselect.js:37-38,108`), 허브 '열린 난이도' 는 노출(`hub.js:170`) | 게이트 조건이 "첫 승리" 지 "진엔딩" 이 아님 | ST4 | — |

---

## 6. 장신구(trinket) 시스템

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-TK-1 | 영구 해금·선택 장착·스토리 모드 미적용·고유 효과 | ❌ | 시스템 전무(§2 P2-RW-6). 재사용 가능한 엔진 조각: 런 수정자 합산 `expectedModifiers`(`src/shared/events.js:96-98`)·`MODIFIER_DEFAULTS` 29키(`src/shared/v2/constants.js:118-128`)·전투당 1회 수동 유물 `manual.perCombat`/`relicUses`(`src/shared/v2/battle.js:1640,1874,1943`)·`combatStart/tossed/beforeBust` 트리거 | 장신구 효과를 **유물 DSL 그대로**(modifiers+triggers) 쓰면 엔진 신규는 "가방·인접·프리셋" 뿐 | **TK1_trinket_core**(L) §6.1 | 전부(명칭·수치) |
| P2-TK-2 | 그리드 가방 3×2·테트리스 모양·회전/반전 금지·칸 중복 금지·런 시작 후 변경 불가·확장(영구 해금·확장 장신구·자기 칸 사용 금지·제거 시 비활성 X·자동 이동 금지·무효 시작 불가·최대 크기) | ❌ | 없음 | 순수 모듈(`src/shared/bag.js`)로 결정론 검증 가능 | TK1 | 최대 크기·확장 단계 |
| P2-TK-3 | 태그 5종 배경색·인접 효과(변 공유만·대각선 불가·장신구별 중첩 규칙·설명 명시) | ❌ | 없음. 전략 태그 칩 그리기(`gfx/stratchip.js`)·등급 칩 코드가 배경색 패턴 재사용 가능 | — | TK1 | 태그 5종 이름·색 |
| P2-TK-4 | 콜 뱃지(1×1·확정 명칭·전투당 1회·예측 성공 시 해당 면 수치 2배·확률 보정 금지) | ⚠️ | v2 는 **콜(예측) 메커니즘을 삭제**했다(`docs/REDESIGN_V2.md §5.1` "콜 제거", `src/shared/v2/battle.js:1858` `'call' in a → badArg`, `migrate.js:423,507` call 트리거 삭제, 글림 v2 패시브 = `headsBonus`·축복(`data/v2/species.json:4-9`, 글림 `call` 패시브는 v1 전용). v2 키워드 사전에 '콜' 은 폐기어(`data/v2/keywords.json:122`) | 글림과의 중복은 **없음**(v2 에서 콜 자체가 없음). 대신 폐기어 '콜' 을 장신구 이름으로 되살리면 S25·용어집과 충돌(`slop_rules.json:44`) → 용어집 등록·S25 예외 필요. 엔진: 토스 전 예측 입력 → `toss{inst, call:'H'|'T'}` 액션 확장 + `tossed` 트리거에서 `payoutBonus`/면 수치 ×2 — "수치 효과 2배" 의 범위(열기·비용·반복 횟수)는 미확정 | TK1 안의 **TK2_call_badge**(M) | 명칭 확정('콜 뱃지' 는 폐기어 부활)·2배 범위(열기 포함?)·반복 효과 처리 |
| P2-TK-5 | 콜 뱃지+(1×1·콜 뱃지만 장착한 도전 클리어로 해금·인접 시 3회) | ❌ | 없음 | 인접 규칙이 "장신구별 중첩 규칙" 의 첫 사례 | TK2 | — |
| P2-TK-6 | 더블 트립(자율 명칭·Depth 1 클리어 해금·2×1·HP 0 시 런당 1회 50% 부활) | ❌ | 부활 훅 없음(`onDeath` `battle.js:144` 는 적 사망 처리; 플레이어 `preventDeath|revive` 0건). 런당 1회 카운터는 `run.relicUses`(`run.js` REQUIRED_KEYS) 패턴 재사용 가능 | 50% 판정은 `rng.combat` 소비 — 결정론·tossOdds 드라이런과 분리 필요 | TK1 안의 **TK3_double_trip**(S~M) | 명칭·세부(부활 체력·열기 유지?) |
| P2-TK-7 | 프리셋 5개(이름·배치·문자열 복사/붙여넣기·해금·가방 크기 검증·잠긴 실루엣·X·원본 불변·무효 프리셋 시작 불가·수정본 별도 저장) | ❌ | 없음. 세이브는 미지 키 거부(`save.js:86`)라 스키마 확장 필수 | — | **TK4_presets**(M) | 직렬화 형식(제안 §6.2) |
| P2-TK-8 | "룬 장신구" 보류 항목 | ❌ | 레포에 '룬|rune' 0건(브리프 언급만) | — | 보류 유지 | — |

### 6.1 구현 규모·서버 저장 변경 범위
- 규모: TK1 코어 **L**(순수 모듈 bag.js S + 데이터 trinkets.json S + 종족 선택 전 장착 화면 M + 엔진 연결(run 생성 시 modifiers·relic 트리거 합산) S + 결정론 테스트 M), TK2 콜 뱃지 **M**(엔진 액션 확장·예고 표시·tossOdds 드라이런 반영), TK3 더블 트립 **S~M**, TK4 프리셋 **M**. 선행: DP1(도전 모드 구분)·SAVE1(세이브 v2).
- 서버: 저장은 같은 블롭 1개이므로 **엔드포인트 변경 없음**. 바뀌는 것은 공유 모듈 `src/shared/save.js`(TOP_KEYS·validate·defaults·migrateSave v1→v2·mergeSaves(해금은 합집합, 프리셋은 updatedAt 큰 쪽)·checkMonotonic(해금 감소 금지)) 와 `SAVE_VERSION`. 서버가 같은 모듈로 검증(`src/server/server.js:312-316`)하므로 **서버·클라 동시 배포 필수**(구버전 서버는 새 키를 UNKNOWN_KEY 로 거부). 256KB 한도(`constants.js:189`) 안에서 프리셋 5개 × 수십 바이트는 무시 가능.

### 6.2 데이터 구조 초안 (제안만, 확정 아님)
```jsonc
// data/v2/trinkets.json
{ "trinkets": [
  { "id": "TRK_call_badge", "name": "(미정)", "tag": "luck",            // 태그 5종 중 하나(색 매핑은 tuning)
    "shape": [[0,0]],                                                    // 셀 좌표 목록(고정 방향, 회전·반전 없음). 2×1 = [[0,0],[1,0]]
    "unlock": { "ach": "ACH_xxx" } ,                                     // 기존 unlock.ach 규약 재사용(src/shared/unlocks.js)
    "modifiers": {}, "triggers": [], "manual": { "perCombat": 1 },       // 유물 DSL 그대로(validateEffect/Trigger 재사용)
    "adjacency": { "rule": "perNeighbor|once|none", "effect": { "...": 1 }, "text": "인접한 장신구 1개마다 …" },
    "bagExpand": null }                                                   // 확장 장신구면 { "cells": [[3,0],[3,1]] } (자기 칸 사용 금지는 검증기)
] }
// save.trinkets (SAVE_VERSION 2)
{ "unlocked": ["TRK_call_badge"], "bagW": 3, "bagH": 2,
  "bag": [ { "id": "TRK_call_badge", "x": 0, "y": 0 } ],                 // 런 시작 때 run.trinkets 로 복사(런 중 불변)
  "presets": [ { "name": "안전", "code": "TF1:3x2:TRK_call_badge@0,0;TRK_double@1,0", "locked": false } ] }
// 프리셋 문자열: "TF1:<W>x<H>:<id>@<x>,<y>;…" — 버전 접두·가방 크기·배치. 붙여넣기 시 검증(미해금 → 실루엣·X, 겹침/범위 밖 → 무효, 원본은 바꾸지 않고 수정본을 새 슬롯에)
// run.trinkets: [{id,x,y}] — restoreRun 에서 run.modifiers 기대값에 합산(expectedModifiers 확장)
```

---

## 7. 자동 저장·이어하기

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-SV-1 | 상태 확정 시점 저장 | ✅ | 런 화면 액션마다 `commitRun`(`src/client/runscreens/flow.js:38`), 전투 액션마다(`src/client/battle/v2/session.js:310`), 로컬은 즉시 쓰고 서버는 2초 디바운스(`src/client/savesync.js:4,129-139`) | — | — | — |
| P2-SV-2 | 전투 도중 종료 후 이어하기 | ✅ | 전투 상태가 런 스냅샷에 포함(`src/shared/v2/run.js:892-894` REQUIRED_KEYS `battle`), 복원 `src/client/resume.js:9-23`, 검증 `restoreRun`(`run.js:903-948`) | 선택 대기(`pending`) 중에는 저장하지 않음(`session.js:309`, `state.js:26`, `restoreRun` 은 전투 중 pending 을 거부 `run.js:943`) → 새로고침하면 그 선택을 연 행동 **전**으로 돌아감 | — | — |
| P2-SV-3 | 재접속으로 확률 결과 재추첨 불가 | ✅(핵심) / 🟡(선택 창) | RNG 는 시드 스트림 상태값(`src/shared/rng.js:3,27-30,getState/setState`)이 스냅샷에 저장(`run.js:151,159-161,194-196,919-920`). **엔진 드라이런**(`out/plan2/scum.mjs`, 200 시드): 토스 직전 `serializeRun` → `restoreRun` → 같은 코인 토스 = **200/200 같은 면**(재추첨 불가). 다른 코인을 던지면 3/200 만 면이 달라짐(같은 난수 `r2` 를 다른 `pH` 와 비교했을 뿐) | **세이브 스컴 창 2곳**: ① 전투 `choose` 를 여는 코인(`"target":"choose"` 8면, `data/v2/coins.json`)·수동 유물·뒤집기 소모품을 쓴 뒤 새로고침하면 그 행동 전으로 → 결과를 보고 다른 코인을 고를 수 있음(난수 상태는 같아 "재추첨" 이 아니라 "엿보기 후 되돌리기"). ② 런 화면: 이벤트 선택이 `coinChoice` 등 pending 을 열면(`src/shared/events.js:329-351 openPending`, `run.js:715-723`) `commitRun` 이 저장을 건너뛰어(`state.js:24-29`) 새로고침 시 **재화 차감·결과가 되돌아감**(예: 가챠 60 지불 → 코인 보고 → 새로고침 → 60 복구·다시 선택 가능. 같은 선택은 같은 결과) | **SV1_pending_snapshot**(S~M): pending 상태도 저장(`restoreRun` 의 전투 pending 거부 `run.js:943` 완화 + 클라 복원 시 선택 UI 재개) — 기획 "확정 시점 저장" 의 정의를 "행동 직후" 로 | pending 저장 범위 |
| P2-SV-4 | 보상·이벤트 선택·소비 아이템 유지 | ✅ | 보상은 `settleBattle` 에서 생성·저장(`run.js:184-209`, pending 없음), 이벤트 결과 칩 복원 `run.event.fx`(`run.js:757-765`), 아이템 `run.items` | 위 ②의 pending 창 제외 | SV1 | — |
| P2-SV-5 | 애니메이션 상태 저장 불필요 | ✅ | 스냅샷은 엔진 상태만(`serializeRun = JSON.stringify(run)` `run.js:887`), 연출은 `S.dir` 큐(클라) | — | — | — |
| P2-SV-6 | 동시 런 1개·이어하기 또는 포기 후 새 런 | ✅ | `save.run` 슬롯 1개(`save.js:67`), 일일 도전도 같은 슬롯(`GDD §8.4`), 새 런 시작 시 "저장된 런이 있어요. 새로 시작하면 그 런은 사라져요" 확인(`src/client/scenes/speciesselect.js:122-124`), 허브·타이틀 이어하기(`hub.js:101`, `title.js:35,47`) | — | — | — |
| P2-SV-7 | 런 포기 확인 팝업 | ✅ | 지도 "런을 포기할까요?… 최고 기록에는 들어가지 않아요"(`src/client/scenes/runmap.js:71-80,350`), 전투 `S.abandon`(`session.js:423-429`), 포기 런은 기록 제외(`unlocks.js:71`) | — | — | — |
| P2-SV-8 | 영구 데이터와 런 데이터 분리 | ✅ | `run` 키 분리(`save.js:16,67,327-333`), `withRun/clearRun`, 서버는 run 내부 미검사(`save.js:186-189`) | — | — | — |
| P2-SV-9 | (발견) 설정 저장 버그 | ❌ | 연출 속도 "즉시"(`animSpeed 3`, `settings.js:13,62-64`) 는 `validateSave` 허용값 `[1,1.5,2]`(`src/shared/save.js:205`) 에 없어 재로드 때 `repairSave` 가 버리고 1 로 복원·'repaired' 표시(`savesync.js:76-88`; 재현 `out/plan2/anim3.mjs`) | 사용자가 고른 "즉시" 가 매번 풀림 | **FIX_animSpeed3**(XS): 허용값에 3 추가 + 테스트 | — |

---

## 8. 런 종료 결과·통계·기록

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-RS-1 | 결과 화면 18항목 | 🟡 | 있음 10: ①클리어/실패(`result.js:257`) ②막 ③층(`:266`) ④캐릭터(`:188,271-274`) ⑤시간(`meta/model.js:227`) ⑥난이도(`:266,321`) ⑫터짐(`model.js:231`) ⑰사망 원인(`result_cause.js:6-17`, `battle/v2/turnlog.js:51-74`) ⑱새 해금(`unlockcards.js:28-48`, `result.js:336-356`) / 부분 4: ⑧앞·뒷 **개수** 미표시(엔진은 집계 `battle.js:1185-1186`) ⑨앞면률만(`model.js:225-229`) ⑬최고 열기만, 배수 자체 미추적(`battle.js:1459`) ⑮유물 아이콘 최대 6, 이름 없음(`result.js:276-279`) / 없음 4: ⑦코인별 사용 횟수 ⑩누적 피해 ⑪누적 방어 ⑭최종 주머니 목록(`pouchSize` 숫자만 `run.js:139`) / ⑯장신구 해당 없음 | 엔진 stats 키 추가 필요: `RUN_STATS`(`src/shared/v2/constants.js:143-147`) 에 damageDealt·blockGained·maxMult·coinUse{id:n}; 옛 세이브는 0 기본값 패턴(`bossBodyKills` 선례 `run.js:198`) | **RS1_result_stats**(M): 엔진 집계 4종 + 결과 화면 2단(요약/상세) | 상세 탭 구성 |
| P2-RS-2 | 사망 원인에 확률적 실패 vs 판단 실패 구분 | 🟡 | 패인 4분류(적 공격/터짐/상태 피해/바닥) + 마지막 3턴 + 팁(`turnlog.js:51-74`). `bustChecks/bustOdds`(기대 터짐) 는 집계(`battle.js:1357-1358`) 되지만 패인 패널은 쓰지 않음(통계 화면 진행 중 런 한 줄만 `stats.js:122-125`) | "그 토스는 n% 였다" 를 패인에 붙일 데이터는 이미 있음 | RS1 에 포함(S) | — |
| P2-RS-3 | 과거 런 결과 영구 보관·런 기록 메뉴 | ❌ | 세이브에 히스토리 없음(`save.js:16`, `history|pastRuns|runLog` 0건), 런 종료 시 `s.run = null`(`unlocks.js:110`), 유일한 런 단위 기록은 `save.daily[date]`(`save.js:180`, 최대 400일) | 256KB 블롭 한도 — 런당 ~300B 요약이면 200런 ≈ 60KB(가능), 전체 주머니까지 담으면 상한 설계 필요 | **RS2_run_history**(M): `save.history[]`(요약 N건 링버퍼) + 통계 화면 탭 + merge 규칙 | 보관 건수·항목 |
| P2-RS-4 | 캐릭터별 승률·최고 Trip Depth·누적 통계 | 🟡 | 종족별 승률·최고 점수 있음(`stats.js:77-84`), 종족×도즈 기록은 저장되나 최고 도즈 미표시(§5 P2-DP-5) | — | DP3 | — |
| P2-RS-5 | 스토리/도전 통계 분리 | ❌ | 모든 런이 같은 `records/stats`(`unlocks.js:62-84`), 일일만 추가 기록 | DP1 종속 | DP1 | — |
| P2-RS-6 | 밸런스 검증용 수집(서버 runs 테이블) | ❌ | 서버는 사용자당 세이브 블롭 1개(`src/server/store.js:1,164-204`), 라우트 `GET/PUT/DELETE /api/save`·auth·`POST /api/diag`(오류 진단만, `server.js:144-188`)·health(`server.js:333-470`). 런 업로드·분석 엔드포인트 없음 | 의존성 0 서버라 "테이블" 은 ndjson append 가 현실적(`diag.ndjson` 선례) | **RS3_run_telemetry**(M, 선행 결정: 개인정보·옵트아웃): `POST /api/runs` 요약 append + 로컬 집계 스크립트 | 수집 여부·항목(주인님) |

---

## 9. 도감

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-CX-1 | 코인·유물·몬스터·이벤트·장신구 도감 | 🟡 | 탭 6: 코인·유물·소모품·적(일반/정예/보스 필터)·종족·업적(`src/client/meta/model.js:5-16,124`). **이벤트·장신구 도감 없음**(`CODEX_KEYS = coins,relics,items,enemies,species` `save.js:19`; 이벤트는 런 내 `seenEvents` 만) | 이벤트 발견 기록을 세이브에 추가(`codex.events`, CODEX_MAX 512 안) | **CX1_event_codex**(S~M): `codex.events` + 탭 + "발견한 것만" | — |
| P2-CX-2 | 미발견은 실루엣+물음표 | ✅ | 실루엣 틴트 `PAL[3]`(`meta/draw.js:76-94`), `'?'`/`'???'`(`codex.js:120,164-169`) | — | — | — |
| P2-CX-3 | 일반 이벤트는 발견한 것만 | ❌ | 이벤트 도감 자체 없음 | CX1 | CX1 | — |
| P2-CX-4 | 장신구 미해금·조건 표시, 도전 해금 전 비노출 | ❌ | 장신구 없음. 참고로 잠긴 유물·코인·종족은 "해금: 업적 「…」 — 조건" 을 그대로 노출(`model.js:21-23,54-57,76-80`, `codex.js:167`) | TK1 종속 | TK1 | — |
| P2-CX-5 | 히든·스토리 콘텐츠 존재 비노출 | ⚠️ | 헤더 `전체 N%`·탭별 `found/total`(`codex.js:285-296`), 미발견 항목도 격자에 전부 실루엣으로 나열(`model.js:59-84` 가 `listCoins()` 등 전체) → **숨은 항목 수가 드러남**. 조우 전 보스도 실루엣+'???' 로 존재 노출(`flow.js:51`, `test/client/codex_enemies.test.js:6-11`) | 기획 "존재 비노출" 과 충돌 | **CX2_hidden_entries**(S): `hidden: true` 항목은 발견 전 격자·총량에서 제외 | 무엇을 히든으로(주인님) |

---

## 10. UI·UX

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-UI-1 | 시각 위계(HP·열기·터짐 위험·정산 결과 우선) | 🟡 | FX26 정보 위계 중재자(`gfx/infohier.js`, 메모 `fx26-info-hierarchy`) 존재. 위험은 **3곳에 다른 표현**: 게이지 칸마다 `"bust% ×mult"`(`battle/v2/hud.js:52-80`)·던지기 직전 막대 `앞 55% 피해 6 🔥→3 (10%)…이번 토스 터짐 N%`(`oddsbar.js:1-3,69,115`)·손패 배지 `N%`+●■▲(`bustbadge.js:1-26`) | 중복 자체는 의도(주석 `hud.js:74`)지만 기획 "한눈에" 와는 긴장 | 보류(캡처 리뷰 후) | — |
| P2-UI-2 | 테두리·발광·그림자 과다 | 🟡 | `shadowBlur` 0건, 블러 글로우 없음(픽셀 링·팔레트 그룹 `gfx/aura.js:2`). 강조 호출 지점: `battle/director.js` 47·`v2/director.js` 31·`v2/fx.js` 26·`overlay.js` 21·`gfx/fxplayer.js` 19·`renderer.js` 16·`relicfx.js` 15·`aliens.js` 12(§10.1). 흔들림 상한 4px·12틱·초당 1회(`fxplayer.js:18-19,93-98`) | 정량으로는 과다하지 않음. "테두리 과다" 는 코인 희귀도+유형 2중 링(`REDESIGN §4.7`) — 캡처 판단 영역 | — | — |
| P2-UI-3 | "안전"·"대박" 강조 문구 과다·반복 | 🟡 | `'대박!'` 은 ×2.2·잭팟·처치≥2·정예/보스 처치에만(`emphasis.js:12,77-80`, S13 기준 ×2.0 보다 엄격). `'안전'` 은 느낌표 제거됐으나 **15~24% 에서도 작은 글씨로 뜸**(`emphasis.js:71-75` safeMaxPct 15; `v2/director.js:364-374`) — S13 기준 25% 와 어긋남. v1 경로 `'안전!'` 잔존(`tosscinema.js:125,129`, `battle/bust_text.js:41`, v1 전용) | 규칙(S13)과 구현 임계값 불일치 10%p | **UI1_safe_threshold**(XS): `tuning.json emphasis.safeMaxPct` 15→25 또는 S13 을 15 로(결정) | 임계값(주인님) |
| P2-UI-4 | 평범 vs 특별 토스 연출 강도 구분 | ✅ | tier 0~4(`emphasis.js:26-37`: pBust <5/<15/<35/<60/≥60, 터짐 3+, 잭팟 ≥3), tier 별 비행 길이·입력 잠금·소리(`session.js:358-373`), 반복 압축 `repeat [100,70,45]`(`tuning.json:114-136`) — FX25 | 재구현 금지 | — | — |
| P2-UI-5 | 열기 그래프·위험도 한눈에 | ✅ | 게이지 칸별 터짐%·배수 라벨(`v2/model.js:152`, `hud.js:55`), "이 열기에서 터짐 N%"(`hud.js:74-80`) | — | — | — |
| P2-UI-6 | 툴팁 가림 | ✅ | FX34·FX41 완료(메모) | — | — | — |
| P2-UI-7 | 작은 상태 아이콘 이해 | 🟡 | FX21 열기 아이콘·FX31 상태 키워드(브리프 존재) — 상태 8종 툴팁은 `data/v2/keywords.json`. 정량 조사는 이 문서 범위 밖(캡처 필요) | — | 플레이테스트 영역 | — |
| P2-UI-8 | 빈 영역·과밀 | 🟡 | 캡처 판단 영역(FX10 UI 감사 `docs/UI_AUDIT.md` 존재) | — | — | — |
| P2-UI-9 | 한글 픽셀 폰트 가독성·본문/수치에 비픽셀 허용 | ❌ | 캔버스 텍스트는 전부 픽셀 폰트 Galmuri9/11·neodgm(`src/client/text.js:21-25`, 1비트 임계 `:226-269`), 비픽셀은 DOM 스플래시·복구 코드만(`style.css:15,19,51`). 폰트 설정 없음(툴팁 크기만 `gfx/tipfont.js:1-12`, FX36) | 본문·수치용 비픽셀 폰트 옵션 없음 | **UI2_body_font**(M): `text.js` 에 폰트 키 추가(`md_aa`)+설정 토글+AA 글리프 경로(현재 1비트 임계 로직 우회) | 어떤 폰트(라이선스)·기본값 |
| P2-UI-10 | 반복 플레이용 텍스트 축소 | ✅ | S38 로 반복 행동 분위기 문구 제거: `flavor.rest.heal/upgrade/merge = []`, `reward.coin = []`(§10.2) | — | — | — |
| P2-UI-11 | 연출 속도 조절·스킵 | ✅ / 🟡 | 설정 연출 속도 1×/1.5×/2×/즉시 + 전투 중 V 키·버튼(`settings.js:62-64`, `scenes/battle_v2.js:153-158`), 효과 줄이기(OS reduced-motion 자동, `main.js:405`), 연출 중 클릭/Space/Enter 로 `S.dir.skip()`(`battle_v2.js:275,304,308`), 컷신 건너뛰기(`cutscene.js:116`), 보스 대사 탭(`overlay.js:54-58`) | "즉시" 가 저장되지 않는 버그(P2-SV-9). 토스 비행만 건너뛰는 전용 입력은 없음(즉시 모드가 tier≤2 모션 생략 `emphasis.js:86-87`) | FIX_animSpeed3 | — |

### 10.1 강조 연출 호출 지점(행 단위 grep, `src/client`)
| 파일 | shake | flash | pulse | bigText/banner | vignette/zoom/기타 | 합 |
|---|---|---|---|---|---|---|
| battle/director.js(v1, v2 상속) | 6 | 2 | 25 | 9 | vignette 4·shockwave 1 | 47 |
| battle/v2/director.js | 3 | 1 | 8 | 10 | zoom 6·vignette 1·slowmo 1·emphasis 1 | 31 |
| battle/v2/fx.js | 3 | 0 | 2 | 3 | zoom 16(정의)·emphasis 2 | 26 |
| battle/overlay.js | 0 | 7 | 2 | 12 | — | 21 |
| gfx/fxplayer.js | 7 | 0 | 0 | 0 | vignette 10·shockwave 2 | 19 |
| renderer.js / gfx/relicfx.js / gfx/aliens.js | 10 / 0 / 0 | 6 / 15 / 12 | — | — | — | 16 / 15 / 12 |
| battle/hud.js(v1 상단바 재사용) / v2/hud.js / v2/oddsbar.js | — | 1 / 0 / 0 | 9 / 2 / 0 | — | — | 10 / 2 / **0** |

연출 트리거 요약(정본 `battle/v2/emphasis.js`, 상수 `data/v2/tuning.json:114-136`): 일반 토스 tier 0~1 = 열기 pulse·델타 문구만(tier 0 은 소리도 없음, `v2/director.js:138-155,363-366`) / 서스펜스 pBust≥25 = 착지 전 슬로우 1초·마젠타 맥동(`v2/fx.js:7-13,31-54`) / '안전' pBust≥15 scale 1, ≥25 scale 2, tier 4 scale 3 + kaleido·줌(`emphasis.js:71-75`) / '잭팟!' scale 2(`:49-51`) / '터짐!' scale 3·판 녹음 18틱·shake(3,8)·결과 패널 4초(`v2/director.js:356-393`) / '정산' md + mult≥160 sfx_mult_up / '대박!' scale 3·kaleido·shake(4,10)(`:224-230`) / 적 공격 tier(보스 3·정예 2·일반 1, +hpLoss≥15·위기) 예고 21틱→윈드업 12(보스 18)→명중 hitStop·shake(`enemyfx.js:39-51,229-247`) / 보스 단계 `${n}단계!`·줌·kaleido·배경 팔레트 이동(`ambience.js:30`) / 연속 ×n(n≥3 문구).

### 10.2 반복 화면 문구 배열 길이(`data/flavor.json`)
shop.greet 4·browse 7·buy 4·poor 4·remove 5·upgrade 4·merge 3·reforge 4·leave 4·discount 2 / rest.enter 3·**heal 0·upgrade 0·merge 0** / **reward.coin 0** / actIntro 3·2·2·3 / deathLines.byAct 2·3·2·2 / ending.victory 5 / tips 30·loreTips 7.

---

## 11. 그래픽·분위기

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-GX-1 | 일반 vs 보스 전투 배경 구분 | 🟡 | 보스 전용 배경 에셋 **없음**(`battle/geom.js:49` `act>=4 ? bg_final : bg_act+act`). 보스는 코드 오버레이: 비네트 0.8·`BOSS_PHASE [19,8,23,9]` 팔레트(모든 막 공통)·막별 패턴 {1 spores, 2 beams, 3 scan, 4 beams}(`battle/v2/ambience.js:22-31,85-106`), 정예 = 암적 0.22 + 비네트 0.65(`:39,46`) | 구분은 있으나 "보스별" 이 아니라 "막별 패턴 + 공통 팔레트" | **GX1_boss_bg**(M, 아트): 보스별 배경 변형(ART_BIBLE 워크플로) | 보스별 모티프 |
| P2-GX-2 | 보라·마젠타 과다 반복 | ⚠️ | `C.*` 1,024건 중 보라+마젠타 **11.3%**(mauve 23.4·yellow 18.6·white 17.9·cyan 9.9·orange 9.2·green 8.6), 바탕 램프 PAL 0~6 **전부 인디고/보라**(`src/client/text.js:7`), 본문 기본색 mauve_2 201건. 배경 에셋 색 집계(`assets/bg/*.json colors`): 1막 보라·마젠타 **62%**, 2막 32%(난색), 3막 53%, 4막 **58%**(시안·초록 0) | 액센트가 아니라 **바탕·본문·1/3/4막 배경**에서 보라 인상이 옴. 막별 고유 팔레트 파일 없음(`ambience.js:22-27` 하드코딩 SKY) | **GX2_act_palettes**(M~L, 아트): 막별 팔레트 정의 파일 + 1·3·4막 배경 재채색(RD 워크플로) | 막별 주조색(주인님/아트) |
| P2-GX-3 | 지역별 고유 팔레트 | 🟡 | 2막만 난색으로 구분됨, 1·3·4막은 같은 보라 계열(위) | — | GX2 | — |
| P2-GX-4 | 배경이 전경 가독성 저해 | ✅ | mid/near 레이어 `dim 0.12`(`scenes/battle_v2.js:533`, `gfx/sprites.js:495`), 오버레이 알파 ≤0.3·비네트 ≤0.85·하늘 영역만(`ambience.js:6,10-12,110`), HUD 뒤판 0.5~0.9(`v2/hud.js:30-32,105`, `oddsbar.js:97-99`, `enemyfx.js:238-240`), 텍스트 outline(`hud.js:55`) | — | — | — |
| P2-GX-5 | 보스별 등장·공격·피격 연출 | 🟡 | `data/v2/bosses.json` 에 `cutin/fx/aura` 필드 없음; 보스별 고유는 art·초상·위성 2·대사뿐. 등장(타이틀 카드+첫 조우 대사 `v2/session.js:108-118`)·공격(`enemyfx.js:17-28,39-51` 이름 정규식으로 원거리 판정, 보스 수치만 상향)·피격·처치(`battle/director.js:688-696,820-841`)·단계 오라 `fx_aura_trip{1..3}`(`v2/stage.js:120`) 전부 공통 | 보스별 차별화 = 데이터 필드 신설 필요 | **GX3_boss_fx**(M): bosses.json `fx:{enter,attack,hit}` + enemyfx 분기 | 보스별 연출 사양 |
| P2-GX-6 | 토스·정산·터짐 SFX/VFX 구분 | ✅ | SFX id 별개: coin_land/result_heads/tails(`sfx_defs.js:27-30`), edge(잭팟 `:31`), safe/bust(`:45-46`), cashout/cashout_big/mult_up(`:49-51`); VFX 표 §10.1 | 잭팟 전용 id 이름이 `sfx_edge`(v1 이름) — 기능상 문제 없음 | — | — |
| P2-GX-7 | 로우폴리 3D 도입부 | ❌ | WebGL 없음(§4 P2-ST-4) | 후순위 | 로드맵 끝 | — |

---

## 12. AI 슬롭 텍스트

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-TX-1 | 주인님 지적 6건이 현재 데이터에 남아 있는가 | ✅(v2) / 🟡(v1 잔존) | §12.1. v2 플레이어 데이터에서 6건 전부 제거됨. 2건(d "던지는 건 코인이지만" `data/events.json:9`, f "검수했다는 말이 가장 무섭다" `data/events.json:420`)은 **v1 전용 파일**에만 남음 — 새 런은 전부 v2(`src/client/scenes/hub.js:92`, `main.js:356`), 린트는 v1 파일을 `v1-frozen` 으로 제외(`tools/lib/corpus.mjs:4,16,40`) | v1 이어하기 세이브에서만 노출 가능 | (선택) v1 데이터 동결 해제 시 함께 정리 — 브리프 불필요 | — |
| P2-TX-2 | 튜토리얼식 "방금 발생한 건 X야. 이건 ~야" 반복 | 🟡 | v2 전투 카드 4장은 접두 없음(`src/client/explain/concepts_v2.js:1-11`, `explain/index.js:22-24`). v1 카드 **44장**(전투 26 `concepts.js:20-50` + 상태 18 `:54-72`)은 런타임에 템플릿 생성(`concepts.js:110`), 런 화면 5장은 삭제(`:90`). 테스트 `test/client/explain.test.js:43-55,61-62` 가 템플릿을 **계약으로 강제**. 린트 S10 1건 baseline 허용 | v2 화면엔 안 보이나 v1 경로·도움말 사전(`scenes/help.js:95`)로 노출 가능, 테스트 계약이 템플릿을 보호 | **TX1_v1_explain_retire**(S): v1 카드 템플릿 제거 또는 v1 동결 명시 + `explain.test.js` 계약 교체 | v1 동결 범위 |
| P2-TX-3 | 긍정 평가 문구 보존 | ✅ | "한 번에 하나씩. 환불 없음. 익사도 소원으로 칩니다."(`data/v2/events.json:8`, text[0] 로 승격) · 문어 "팔이 여덟이라 여덟 명까지는 동시에 응대해"(`data/flavor.json:6`, `lore.json:35`) · 뽑기 기계(`events.json:668-672`, 농담 해설만 삭제·2문장) · "여기서는 코인을 던지지 않아도 된다. 손이 가끔 혼자 움직인다."(`flavor.json:70`) | `REL_debt_octopus` flavor "팔이 여덟이라 계산이 빠르다" 는 삭제됨(`text_diet.json:4102-4110`) — VOICE §1 "팔 여덟 이야기는 한 대사에 한 번" 과 일관. 뽑기 기계 **몬스터**는 없음(이벤트 전용, enemies/bosses 0건) | — | — |
| P2-TX-4 | 린트 현황 | ✅ | `node tools/slop_lint.mjs --baseline data/slop_baseline.json`: 3,420 문구 · **error 0** · warn 84 · info 6 · baseline 허용 25(S25 v1 라벨 21·S10 1·S12 1·S24 1·S27 1) · stale 0. warn 분포: S15 26·S18 25·S24 9·S13 5·S28 5·S04 4·S09 3 … | S13 warn 5 = `fx.js` "대박!"·`result.js` "신기록!" 등 컨텍스트 없는 `--strings` 보고(실제 게이트는 §10 P2-UI-3) | — | — |
| P2-TX-5 | 추가 린트 규칙 후보 | 제안 | §12.2 S42~S44 — 현재 히트는 S42 4건뿐, S43·S44 는 0건(회귀 게이트용) | — | **TX2_lint_s42_44**(S): 규칙집 §8 절차로 추가, 픽스처 `test/fixtures/slop_cases.json` | 규칙 채택(주인님) |

### 12.1 지적 문구 6건 잔존 표
| # | 구절 | 플레이어 데이터(v2·src/client) | 남은 곳 |
|---|---|---|---|
| a | 코인 세 장이 공중에 | 없음(`data/flavor.json:78` `reward.coin: []`) | `data/text_diet.json:1602` before 기록·`docs/SLOP_RULES.md:20` |
| b | 고르지 않으면 별빛 조각 5 / 환율은 네가 정한다 | 없음(같은 배열) | `text_diet.json:1611`·`SLOP_RULES.md:26` |
| c | 셋 중 하나. 앞면도 보고 | 없음 | `text_diet.json:1573`·`SLOP_RULES.md:32` |
| d | 던지는 건 코인이지만 | **v1 전용** `data/events.json:9`(v2 `data/v2/events.json:7-9` 에 없음) | `text_diet.json:2596` |
| e | 촛불이 상처를 핥는다 | 없음(`flavor.json:73` `rest.heal: []`) | `text_diet.json:1366` |
| f | 검수했다는 말이 가장 무섭다 | **v1 전용** `data/events.json:420` | `text_diet.json:3056`·`docs/TEXT_DIET.md:511` |

### 12.2 신규 규칙 후보(제안)
| ID | 이름 | 기존 규칙이 못 잡는 것 | 정규식 스케치 | 현재 히트 |
|---|---|---|---|---|
| S42 | 무조건 긍정 서술 | S13(배너 6단어)·S27(칭찬 어휘) 밖의 **평가 서술문** — "다행히·무사히·손해 없다·나쁘지 않아·보통 정답·이득이야" | `(다행히\|무사히\|이득이(야\|에요)\|손해(는\|가)? 없\|나쁘지 않(아\|다\|네)\|잘 (풀렸\|됐)\|운이 좋(았\|네)\|보통 정답)` flavor/event/system error, 따옴표 대사 warn | `data/v2/coins.json:4679` "다행히 눌은…", `flavor.json:83`(v1 tip), curse_spec 3 |
| S43 | 화면 수치 재진술 | S26 은 "화면이 무엇인지" 정의문만. HUD 가 보여주는 **값**(체력 N·열기 N·별빛 조각 N)이나 직전 칩 사건을 문장으로 반복 | `(체력\|별빛 조각\|열기\|주머니\|방어)(이\|가\|은\|는)? ?(지금\|현재\|이제)? ?\d+ ?(남\|있\|이야\|이에요\|장)` — 키워드 팁·튜토리얼 1회 지시문 제외 | 0(회귀 게이트) |
| S44 | 추상 명사 결합 | S04 는 조사 결합만. "X의 Y" 두 추상 명사 소유 결합(가능성의 무게·기억의 이자)·추상 주어+구체 동사(가능성이 가라앉는다) | `(가능성\|운명\|의미\|기억\|시간\|태도\|희망\|진실\|자유\|영혼\|존재\|본질)의 (무게\|결\|온도\|질감\|빛\|그림자\|냄새\|맛\|이자\|빚)` + `(가능성\|운명\|기억\|희망\|존재)(이\|가) (가라앉\|떠오르\|흐르\|스며\|녹\|타오르)` | 0(회귀 게이트) |

## 13. 샘플 플레이 버그 5건 현재 상태
FX47 결과(`docs/playtest/FIXES.md:602-609`, 커밋 `0955964`): 5건 모두 FX24 에서 이미 고쳐져 있어 **소스 변경 없이 회귀 테스트 5파일**(`test/shared/v2/fx47_{reward_msg_all,event_odds,map_hp_all,intent_all_effects,exchange_label}.test.js`)만 추가, `npm test` 4,125 통과. 아래는 이 문서가 독립적으로 코드에서 확인한 판정이며 FX47 과 결론이 같다. 한 가지(P2-BG-1 역방향)는 FX47 범위 밖에서 새로 발견했다.

| ID | 사례 | 판정 | 증거 |
|---|---|---|---|
| P2-BG-1 | ① 더블 딥 획득인데 "보상을 건너뛰고 재화" | 🟢 재현 불가(이미 해결) + **역방향 불일치 1건 발견** | 엔진 `src/shared/v2/run.js:506-514` takeCoin → `coinResult.result='picked'`, `:522-529` skipCoins 만 `'skipped'`; 화면 `scenes/reward.js:24-35,89,263-275` 가 `coinResult.result`/`chosen` 만 읽음; 이벤트 결과 칩은 `coinAdded` 이벤트에서(`runscreens/model.js:327`). 금액으로 문구를 추론하는 코드 없음. **역방향**: 이벤트·상점 코인 선택 pending 의 부제 "건너뛰면 별빛 조각 +5"(`runscreens/pending.js:77`)가 항상 뜨지만 엔진은 그 건너뛰기에 재화를 주지 않음(`src/shared/events.js:522` `if (c.skip) break;`, `run.js:724-732`) → **표시 ≠ 실제**(FX47 범위에 포함 권고) |
| P2-BG-2 | ② "전설 15%" vs "희귀 15%" | 🟢 v2 해결 / v1 잔존 | v2 `data/v2/events.json:672,676` 본문·라벨 모두 "희귀 코인 15%", `chance.p 0.15` → `coinChoice rarity:'rare'`(`src/shared/events.js:329-347`) → 표시 = 실제. 퍼센트는 **라벨 문자열에 하드코딩**(데이터)이고 `eventView`(`events.js:59-72`)가 `round(p*100)` 을 따로 냄(`scenes/event.js:145`, `showProb` 켠 때만) — 라벨·엔진 값이 어긋날 수 있는 구조는 남음. "전설" 은 v1 `data/events.json:419,423` 뿐. 부수: `data/v2/text_resolved.json:113` 라벨 "(15%: 희귀 코인 / 아니면 코인 1)" 이 현행과 다름(migrate 전용, 런타임 미사용). FX47 테스트 `fx47_event_odds.test.js` 가 라벨 N% ↔ 몬테카를로 대조 |
| P2-BG-3 | ③ 맵 보스 110 vs 전투 93 | 🟢 이미 해결(FX24-4) | 맵 `scenes/runmap.js:271-272` → `enemyhp.js:5-9` → `runEnemyMaxHp`(`v2/run.js:60-62`) → `enemyMaxHp`(`battle.js:864-873`) = 전투 생성 `makeEnemy`(`:881-886`) 와 **같은 함수**. 실측(`out/plan2/boss_hp2.mjs`, tuning 포함) 슬라임 크루피에 맵 68 = 전투 68. 110×85/100=93.5→93 은 `constants.js:18` 기본 BOSS_HP_PCT 85 + `bosses.json:8` 원 체력 110 — 보고 사례는 FX24-4 이전 빌드. 주의: 테스트 헬퍼 `test/helpers/c1_v2.js:7` 는 tuning 미적용(93), 실제 클라는 `tuning.json:5` 64%·막 배율 `:34-38` |
| P2-BG-4 | ④ 예고 "방해 1" 만, 실제 피해 7 동반 | 🟢 이미 해결(FX24-5·FX28) | `battle.js:1025-1066`: `label` 은 주 아이콘 한 줄(`intentLabel :972-996`)이지만 `parts`(`intentParts :1072-1097`)는 피해·방어·소환·저주·디버프·버프·회복 전부; 클라 `battle/v2/model.js:98-116 intentChipParts` → `stage.js:153-170` 이 parts 전부 그림. 복합 행동 8건(`out/plan2/multi_effect_moves.mjs`: 포자 퍼프·등불 해파리·모래 전갈·스테인드 유령·404 복사·달나방 빛 유혹·모래시계 딜러 패 돌리기·하우스 틸트 유도) 모두 parts 2개. "방해 1" 단독은 chip 이 빈 hidden/unknown 폴백(`model.js:64-65`)뿐. FX28 테스트(`intent_accuracy.test.js:16`)는 피해 수치만 → FX47 `fx47_intent_all_effects.test.js` 가 효과 종류 전체로 확장(겹침 아님, 보완) |
| P2-BG-5 | ⑤ "1:1 교환" 명칭 혼동 | 🟢 v2 해결(TXT1b1) / v1 잔존 | "1:1" 은 v1 `data/events.json:20`(EV_coin_well resultText)뿐. v2 같은 선택지 "코인 한 장을 던져 넣는다 (코인 제거 1, 별빛 조각 +40)"(`data/v2/events.json:13,30`) 로 무엇↔무엇이 드러남. 그 밖 "교환" 은 거울 부스 "앞면↔뒷면 교환, 영구"(`:242`)·깨진 거울(`:1306`) — 면 교환이고 재화 비율 아님. FX47 `fx47_exchange_label.test.js` 가 `\d:\d|등가교환` 금지 게이트 |

---

## 14. BM·등급 표현

| ID | 요구 | 판정 | 근거 | 갭 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P2-BM-1 | 상점·광고·결제 요소 부재(확률형 재화 구매·현금성 보상 없음) | ✅ | ads/iap/NFT/premium/₩ 0건; `결제` 는 고지문뿐(`src/client/scenes/credits.js:14` "실제 돈이 오가지 않고, 결제도 없어요"), 타이틀 "실제 돈이 오가지 않는 가상 코인 게임이에요"(`title.js:83`), 서버 `Permissions-Policy: payment=()`(`src/server/server.js:46`), `crypto` 는 전부 `node:crypto`/`getRandomValues`. 가챠 기계는 **런 내 가상 재화**(`events.json:677-701`) | — | — | — |
| P2-BM-2 | 약물·도박 미화 표현 가능성 목록 | 🟡 | §14.1 | 실제 약물명 0건, "이기면 돈" 류 0건. 눈에 띄는 것은 도즈=복용 횟수 구조·"중독" 업적·하우스 "칩 빌려줄게. 이자는 네 확률"(빚 유도 뉘앙스, `flavor.json:257`, `bosses.json:1220`) | 검토는 추후(확정 아님) | 등급 검토 시 결정 |
| P2-BM-3 | 연령 등급 검토용 표현 | 🟡 | §14.2 | `package.json:5` description 이 v1 어휘("판돈·배드 트립") | 문서 정리 XS | — |

### 14.1 도박·약물 연상 어휘(플레이어 노출, 잭팟 170건은 핵심 키워드라 제외)
| 파일:줄 | 문자열 | 분류 |
|---|---|---|
| `src/client/index.html:7` | "판돈을 쌓고, 열기가 터지기 전에 정산" | 시스템(meta) |
| `src/client/tutorial/battle_copy.js:19-20`, `battle/res_tips.js:86`, `explain/concepts.js:29,36` | "판돈으로 쌓여요", "새 결과가 더 나쁠 수도 있는 도박이야" | 시스템(v1 경로) |
| `src/client/gfx/coinfaces.js:18` | 코인 유형 '도박형' | 시스템(v2) |
| `data/v2/bosses.json:492,503,578,1217`, `enemies.json:2457` | 행동 「올인」「판돈 회수」, "올인. 하우스는 지지 않아." | 대사·행동명 |
| `data/v2/species.json:122,376`, `job_spec.json:21,171` | "판돈 날렸네…", 직업 "그림자 도박사", "잭팟 도박" | 대사·직업명 |
| `data/lore.json:8,23` | "하우스에 판돈으로 들어갔다", "월급은 네 판돈에서 나온다" | 플레이버 |
| `data/flavor.json:257`, `v2/bosses.json:1220` | "다음 런 칩은 빌려줄게. 이자는 네 확률." | 대사(빚 유도) |
| `data/v2/achievements.json:187,312` | 업적 "터짐 중독", "중독" | 시스템 |
| `data/v2/acts.json:250-307`, `flavor.json:180-197,309` | 도즈 "한 알·두 알·…·과다 복용", 후일담, "캔디를 한 알 더" | 시스템·플레이버(복용=난이도) |

### 14.2 트립 캔디·기타 등급 어휘
- 캔디 전수: `flavor.json:207-208`("한 알만 먹기로 했다/세 알째"), `:214`, `:116`, `:309`, `:8,13`(딜러 "캔디는 전투 중에 먹어"), `:180-197`; `data/v2/items.json:5` 「식힘 캔디」; `events.json:752,763`; `lore.json:35`; `coins.json:11800` 「과복용」(RAR_overdose). 전부 가상 물질로 일관.
- 자해: 시스템 문구 "자해 피해 없음/자해 n"(`battle/v2/bustresult.js:30,48`), 유물 "터지면 자해 3배"(`relics.json:903`) / 익사: `events.json:8` "익사도 소원으로 칩니다"(보존 지정 문구) / 죽음: 적 `mechanic` 메모 "빨리 죽이거나"(`enemies.json:550,1254,…` — 노출 여부 확인 필요) / 술·담배 0건(찻집 "한 잔" 은 차) / 피: 「피의 칩」.

---

## 15. 미확정·보류 — 주인님 결정 필요
기획안 원문(19개 목록)은 레포에 없고 브리프에 요약만 있어, 브리프가 "미확정·보류·자율·후보" 로 표시한 항목과 이 대조에서 드러난 결정 사항을 번호로 정리했다(원문 번호와 다를 수 있음).

| # | 항목 | 현재 값 | 선택지 | 추천 |
|---|---|---|---|---|
| 1 | 재화 이름(별빛 조각 → ?) | 별빛 조각(S25 가 '칩' 금지) | A 칩 / B 하우스 칩(라벨 '칩') / C 토큰 | **B** — 서사 충돌을 설정으로 흡수, 유물 1개만 개명 |
| 2 | 도전 모드 이름(AFTER TRIP 후보) | 없음(도즈만) | A AFTER TRIP / B 애프터 트립(한글 표기) / C 하우스 룰 | A(영문 로고형 — 제목 TRIPFLIP 과 짝) |
| 3 | 막 구조 | 4막(하우스 = 4막 3층) | A 3막·하우스=3막 보스(ST3, L) / B 4막 유지·서사만 3+1 로 설명 / C 3막 + 4막을 "진엔딩 전용 짧은 막" | **B 를 1차**(밸런스·테스트 보존), 스토리 확장 단계에서 A 재검토 |
| 4 | 하우스 구도(절대 악 → 중립/제도) | 격파 대상·확률 강탈자 | A 관리자(기억 보관 서비스) / B 중립 심판 / C 유지 | A — "스스로 맡김" 과 직결 |
| 5 | "하우스 칩에 이름" 문구 | 하우스가 일방 표식(피해자 프레임) | A 위탁 영수증으로 재해석(문구 수정) / B 삭제 / C 유지 | A |
| 6 | 엔딩 마지막 줄 "운은 확률이 아니라 태도였다" | 있음(명언형) | A 삭제 / B 장면으로 대체 / C 유지(슬로건 예외) | B |
| 7 | 진엔딩 게이트(주요 클리어 3회의 정의) | 없음(`stats.wins` 합산) | A 스토리 모드 승리 3회 / B 서로 다른 종족 3회 / C 특정 보스 3종 | A(+ 새 카운터, 도전 승리 제외) |
| 8 | 지역 명칭(8 후보 ↔ 현재 4 이름) | 버섯 달·만화경 사막·글리치 성당·공허 카지노 | A 후보로 교체(에셋 재제작) / B 현 이름 유지 + 서사만 카지노 설비로 설명 / C 혼합(3막만 교체) | B 를 1차 |
| 9 | 숨은 이벤트 효과 → 유물 7종 이름·효과 | 수정자 7건 숨김 | A 이벤트 이름에서 파생("유리 가시"…) / B 저주 유물 풀 통합(음수) / C 유지 | A(음수 2건은 `rarity: curse`) |
| 10 | 대가형(음수) 유물 13종의 분류 | common/boss 풀 | A `kind: contract` 신설·카드에 "계약" 표시 / B 저주 풀로 이동 / C 유지 | A(밸런스 보존) |
| 11 | Trip Depth 곡선·수(최초 1, 완만한 지수) | 도즈 0~10 선형 | A 도즈 10단 유지·이름만 / B 5단 지수 / C 10단 지수 재튜닝 | A 1차(BAL 비용 0) |
| 12 | Depth 추가 제약 종류 | 도즈 2·4·8·10 (정예+1·안전선−1·저주 시작·봉인) | 유지 / 재설계 | 유지 |
| 13 | 콜 뱃지 명칭(폐기어 '콜' 부활) | '콜' = S25 폐기어 | A 콜 뱃지(용어집 등록·예외) / B 예측 뱃지 / C 선언 뱃지 | A(기획 확정 명칭이면 용어집에 "예측" 정의로 등록) |
| 14 | 콜 뱃지 2배 범위(열기·비용·반복 횟수) | — | A 피해·방어·회복 수치만 / B 열기 포함 / C 반복 횟수까지 | A |
| 15 | 더블 트립 명칭·세부(부활 체력·열기) | — | A 체력 50%·열기 0·판 비움 / B 체력 1·판 유지 / C 체력 50%·열기 유지 | A |
| 16 | 가방 최대 크기·확장 단계 | — | A 3×2 → 4×2 → 4×3 / B 3×2 → 3×3 → 4×3 | A |
| 17 | 태그 5종 이름·색 | 전략 태그 9종(코인용) 존재 | A 코인 태그 9종에서 5종 고름 / B 새 5종 | A(색·칩 코드 재사용) |
| 18 | 프리셋 문자열 형식 | — | A `TF1:WxH:id@x,y;…`(§6.2) / B base64 JSON | A(사람이 읽음) |
| 19 | 런 기록 보관 건수·항목 | 없음 | A 요약 100건 / B 50건+주머니 | A |
| 20 | 밸런스 수집(서버 업로드) 여부 | 없음(diag 만) | A ndjson 요약 업로드·옵트아웃 / B 로컬 히스토리만 | B 1차 |
| 21 | '안전' 배너 임계값 | 15%(S13 은 25%) | A 25 로 올림 / B S13 을 15 로 | A |
| 22 | 본문·수치 비픽셀 폰트 | 없음 | A 설정 토글(기본 픽셀) / B 기본 비픽셀 | A |
| 23 | 도즈 이름(복용 은유) 유지 | "한 알…과다 복용" | A 유지 / B Depth 번호만 | 등급 검토 후 |
| 24 | 히든 도감 항목 범위 | 전부 노출 | A 하우스·해금 종족·해금 유물 / B 보스 전부 | A |

---

## 16. 구현 로드맵 제안 (원문 우선순위 순서에 현재 상태를 맞춤)

| 원문 단계 | 상태 | 첫 브리프 후보 | 규모 | 종속 | 검증 |
|---|---|---|---|---|---|
| 1 버그·표시 불일치·확률 표시 | 5건 모두 v2 에서 **이미 해결**(§13, FX47 은 회귀 테스트 추가 중) + 이 문서 발견 3건 | **FIX_animSpeed3**(설정 즉시 저장), **UI1_safe_threshold**, 이벤트 코인 건너뛰기 "+5" 표시≠실제(P2-BG-1, FX47 에 편입 권고) | XS | 없음 | `npm test` + `test/client/state.test.js` 회귀, `out/plan2/anim3.mjs` 재실행 |
| 2 코어 검증(확률=표시, 예고=실제) | 끝남(FX28·FX47 속성 테스트 `test/shared/v2/intent_accuracy.test.js`, `fx47_*`) | — | — | — | 기존 테스트 |
| 3 UI/텍스트 | 대부분 끝남(TXT1~3·TERM1·FX25~45) | **UI2_body_font**(비픽셀 폰트 옵션) | M | 폰트 결정(#22) | 캡처 스모크(`tools/pt`) |
| 4 다양성 | 끝남(ENC1·BAL10) + RW2_item_dedupe | S | 콘텐츠 결정 | `v2_content_check`·슬롭 린트 |
| 5 이벤트 중복·고유 유물·순차 이벤트 | 중복 금지 **끝남**(P2-EV-2/3). **곧바로 착수 가능**: EV1_hidden_to_relic(유물 이름만 결정 #9), EV2_chain_events(런 내) | M / S | #9 | run_dispatch 속성 테스트·유물 보기 캡처 |
| 6 스토리/도전 분리 | **선행 결정 필요**(#3·#4·#7) | SAVE1_story_meta → DP1_challenge_mode → ST4_hide_ladder → ST1/ST2 | S / M / S / M | 세이브 v2(서버·클라 동시 배포) | `test/shared/save.test.js` 마이그레이션·merge 테스트, 서버 `test/server` |
| 7 자동 저장·기록·도감 | 자동 저장 **끝남**(P2-SV-1~8). 곧바로 착수 가능: **SV1_pending_snapshot**, **RS1_result_stats**, **CX1_event_codex**; RS2_run_history 는 #19 | S~M / M / S~M / M | RS2 는 SAVE1 | `scum.mjs` 류 결정론 드라이런, 결과 화면 캡처 |
| 8 장신구 | 선행 결정(#13~#18) + SAVE1·DP1 | TK1 → TK2 → TK3 → TK4 | L / M / S~M / M | 6·7 | `src/shared/bag.js` 순수 테스트(배치·인접·프리셋 왕복), 결정론 해시 |
| 9 도전 검증 | 도구 있음(`tools/bot/autoplay.mjs`, DEPTH_AUDIT) | DP2_depth_gate | S | DP1 | 봇 클리어율 하한 테스트 |
| 10 Depth(곡선·제약) | 누적 적용 **끝남**(P2-DP-4) | BAL 브리프(#11) | M | DP1 | BAL 게이트(`tools/bal_gate.sh`) |
| 11 스토리 확장(3막·지역·엔딩 분기) | 선행 결정(#3·#8) | ST3_three_acts(결정 시) · GX2_act_palettes · GX1/GX3 | L / M~L / M | 6 | `act_text.test.js`·밸런스 재검증·캡처 |
| 12 음성 | PLAN1 영역 | — | — | — | — |
| 13 3D 도입 | 후순위, 없음 | — | — | — | — |

**곧바로 착수 가능(결정 불필요)**: FIX_animSpeed3 · UI1(임계값은 25 로 두면 S13 과 일치) · SV1_pending_snapshot · RS1_result_stats · CX1_event_codex · EV2_chain_events(런 내) · DP3_stats_best_depth.
**선행 결정 필요**: EV1(#9) · CUR1(#1) · SAVE1/DP1/ST*(#3·#4·#7) · TK*(#13~18) · RS2(#19) · RS3(#20) · GX2(#8) · UI2(#22).

## 17. 재구현 금지(이미 기획과 일치)
P2-EV-2(이벤트 중복 금지, `runmap.js:142-166`·테스트 3종) · P2-EV-3(유물 중복 금지, 전 경로 필터) · P2-RW-1(일반 보상 구성) · P2-RW-4(부정 효과 카드 표시·받지 않기) · P2-RW-5(소모품 선제 용도 10/15) · P2-CUR-2(코인/재화 역할 분리) · P2-CUR-6(가상 물질·실제 약물명 0) · P2-ST-5(인트로 1회·건너뛰기) · P2-DP-4(도즈 누적 적용) · P2-DP-5(해금 공유·종족별 기록 저장) · P2-SV-1/2/4/5/6/7/8(자동 저장·이어하기·1런·포기 팝업·분리) · P2-SV-3 핵심(RNG 재추첨 불가, 드라이런 200/200) · P2-CX-2(실루엣+?) · P2-UI-4(토스 tier 구분) · P2-UI-5(열기 게이지 칸별 %·배수) · P2-UI-6(툴팁 가림) · P2-UI-10(반복 문구 0) · P2-UI-11(속도 4단·스킵) · P2-GX-4(배경 dim·HUD 뒤판) · P2-GX-6(SFX 분리) · P2-BM-1(BM 부재).
