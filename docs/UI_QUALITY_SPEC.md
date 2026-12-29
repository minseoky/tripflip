# UI 품질 감사·개선 설계서 (UIQ0)

- 작성: Fable (UIQ0, 2026-12-29) · 읽기 전용 감사(코드·데이터 미수정) · 산출물: 이 문서 + `out/uiq0/*.png`
- 근거 문서: `briefs/UIQ0_visual_quality_audit.md`, `docs/PLAN_REVIEW_20261229_part2.md` §10·§11, `docs/ART_BIBLE.md` §2·§6·§7·§9·§11, `docs/DECISIONS_20261229.md`(비픽셀 폰트 = 설정 토글·기본 픽셀, "안전" 배너 임계 25%)
- 도구(이번에 추가, 코드 아님): `tools/uiq0_srv.sh`(포트 8340), `tools/uiq0_shots.py`(전 화면 캡처), `tools/uiq0_palette.mjs`(PNG 직접 디코드 → trip32 계열 비율)
- 원칙: 게임 규칙·수치·데이터 불변, 논리 해상도 640×360 유지, 터치 입력 규칙(FX41) 유지, `reduceFx`·색각 보조 존중, 몬스터·코인 픽셀아트 재생성 금지, trip32 안에서만 색 선택.

---

## 0. 요약

**가장 큰 약점 5개**(근거 캡처는 `out/uiq0/`)

| # | 약점 | 근거 |
|---|---|---|
| 1 | **전투 P0 정보가 흩어지고 작다.** 왼쪽 세로 12줄 열기 표(`95% ×3.6 … 0% ×1.3`)가 화면 왼쪽 1/5 를 차지하는데 글자는 10px 이고, 정작 "지금 터질 확률"은 그 아래 12px 로 한 줄 더 작게 붙는다. 위험 표시가 **3곳**(게이지 칸·손패 배지·던지기 막대)에 다른 말로 나온다. | `battle_a1_normal_heat8_1280x720.png`, `out/fx51/pc_heat3_settle.png` |
| 2 | **보라·마젠타 단일 톤.** 허브는 화면의 61%(바탕 제외 95%), 1·3·최종막 전투 하늘은 바탕 제외 70~89% 가 보라·마젠타다. 지도 배경은 4막이 전부 같은 보라 성운이고 UI 프레임·버튼까지 보라여서 막 구분이 없다. 2막만 난색이 13%. | `hub_idle_1280x720.png`, `map_act1_s4`·`map_act2_s3`·`map_act3_s5`·`map_act4_s2_1280x720.png`, §5 표 |
| 3 | **연출 겹침(강조의 인플레).** 보스 입장 t20 에 「전투 시작」배너 + 타이틀 카드 + 대사 상자 + 「축복 +1」팝이 동시에 뜨고, 보스 처치 순간에는 업적 토스트 3장 + 대사 + 픽셀 흩어짐이 겹친다. 정산 「대박!」큰 글씨가 다음 「적의 턴」배너·보스 기술명과 같은 프레임에 남는다. | `battle_a1_boss_entry_t20`, `battle_a1_boss_kill_t50`, `battle_a2_boss_attack_t90_1280x720.png` |
| 4 | **위계 없는 같은 색 막대.** 내 체력(주황) · 적 체력 2~3개(주황) · 열기 단계 색(주황)이 같은 orange_2/3 이고, 상단 바의 자원 `99`·`1막 2층 1턴` 은 10px 회보라, 빈 소모품 칸은 빨간 점선 상자 3개로 상시 노출된다. 열기 ≥7 불꽃 오라가 체력 바를 가린다. | `battle_a1_normal_heat0`, `battle_a3_boss_heat0`, `battle_a1_normal_heat8_1280x720.png` |
| 5 | **터치(844×390)는 1× 레터박스.** 캔버스가 정수배 규칙 때문에 640×360 그대로 가운데 놓여 좌우 102px 검은 띠가 생기고, 10px 라벨(손패 `●6`·게이지)이 그대로 축소돼 읽기 어렵다. | `battle_a1_normal_heat8_844x390.png`, `map_act1_s4_844x390.png` |

**작업 패키지**(§10): UIQ1 전투 HUD·열기 게이지(L) · UIQ2 막별 팔레트·배경·프레임(L, 아트) · UIQ3 연출 강도 티어(M) · UIQ4 메타 화면 폴리시(L) · UIQ5 타이포·비픽셀 토글(M) · UIQ6 상태·의도 아이콘(S). **1차 병렬**: UIQ2·UIQ3·UIQ5·UIQ6 → **2차 병렬**: UIQ1·UIQ4.

**주인님 선택(§12)**: ① 열기 게이지 위치 A 판 위 가로 띠(추천) / B 왼쪽 세로 압축 · ② 비픽셀 폰트 범위 A 툴팁·설명·수치만(추천) / B 전부 · ③ 1막 보라 정체성 A 유지하고 2~4막만 재채색(추천) / B 4막 모두.

---

## 1. 캡처 세트

`docker run … lunch-pw:1 python3 tools/uiq0_shots.py http://127.0.0.1:8340 pc|touch [섹션]` → `out/uiq0/<화면>_<조건>_<WxH>.png`. 섹션: hub species maps battles acts bosses relic shop rest event result codex pouch settings tutorial cutscene. 전투는 `window.__tf.c1`(freeze/step/setHeat/force) 로 틱 단위 포착.

| 화면 | PC 1280×720 | 터치 844×390 |
|---|---|---|
| 허브·종족 선택 | `hub_idle`·`hub_hover`·`species_idle`·`species_second` | `hub_idle`·`species_*` |
| 지도 1~4막 | `map_act{1..4}_s*`·`map_act*_intro`·`cutscene_act2_note` | `map_act{1..4}_*` |
| 전투 1막 일반 | `battle_a1_normal_{entry_t14,heat0,heat4,heat4_gaugehover,heat8,toss_air,toss_land,settle_t28,settle_t58,after_settle,bust_t26,bust_t56,bust_after,kill_t50,kill_t90,enemyturn_t60,enemyturn_t100}` | 같은 이름 `_844x390` |
| 전투 2·3막 일반 | `battle_a{2,3}_normal_{heat0,heat5}` | — |
| 정예 1·3막 | `battle_a1_elite_heat0`·`battle_a3_elite_{entry_t30,heat0}` | — |
| 보스 1~4막 | `battle_a{1..4}_boss_{entry_t20,entry_t60,heat0,heat7,attack_t90}`·`battle_a1_boss_kill_t50/t90` | `battle_a{1..4}_boss_*` |
| 보상 | `reward_coin_idle`·`reward_coin_hover`·`reward_relic_idle/hover`·`reward_boss_idle` | `reward_*` |
| 상점·휴식·이벤트 | `shop_idle/selected/hover`·`rest_hurt`·`rest_upgrade_pick`·`event_idle/result` | 동일 |
| 결과 | `result_victory_{anim,main,detail}`·`result_bust_{anim,main,detail}`·`result_defeat_{main,after}` | 동일 |
| 도감·주머니·설정·도움말·통계 | `codex_coins/_hover/tab1~3`·`pouch_battle`·`battle_menu_open`·`settings_idle`·`help_idle`·`stats_idle` | `codex_*`·`settings_idle` |
| 튜토리얼·컷신 | `tutorial_step0~2`·`cutscene_intro_0~2`·`cutscene_ending_0~2` | — |

4막 일반·정예 전투는 데이터상 존재하지 않는다(최종막 지도 = 3층, 보스만). 기존 캡처 재사용: `out/fx25/pc_bg_a*_r*.png`(층별 배경 단계), `out/fx51/pc_heat3_settle.png`(감사 시작점).

---

## 2. 화면별 감사

심각도: **S1** 핵심 정보 가독·위계를 깨거나 버그 / **S2** 눈에 띄는 품질 저하 / **S3** 폴리시.

### 2.1 전투(v2)

| 캡처 | 문제(여기가 이렇다) | 심각도 | 개선안 | 소유 파일 |
|---|---|---|---|---|
| `battle_a1_normal_heat8` | 왼쪽 열기 표 12줄(x 2~64, y 36~165): 열기 0~10 전부에 `%·×배수` 10px 라벨. 현재 칸 표식은 1px 흰 점. 시선이 열두 줄을 훑어야 현재 값을 찾는다 | S1 | §4 한 줄 가로 띠 + 큰 숫자 2개(열기·배수 / 터짐%). 전체 표는 호버·길게 누르기 | `battle/v2/hud.js`(GAUGE2·drawHeatGauge), `battle/geom.js`(GAUGE) |
| `battle_a1_normal_heat4_gaugehover` | 게이지 호버 툴팁이 36줄·화면 높이 70% 를 덮고 키워드 패널이 하나 더 뜬다. 숫자 표가 아니라 설명문 | S2 | 툴팁 = 11행 2열 숫자 표(열기·터짐%·배수) + 한 줄 규칙. 설명문은 키워드 패널로만 | `battle/v2/tips.js`, `battle/v2/tipplan.js` |
| `battle_a1_normal_heat0`, `battle_a3_boss_heat0` | 체력 막대: 내 `체력 84/84`(x 60~145, y 104) 와 적 `8/8` ×2(또는 `46/46` ×3)가 같은 orange_2 채움·같은 높이 8px. 위계 0. 적 이름은 발밑 10px 회보라 | S1 | 내 체력 = 폭 112·높이 8·흰 숫자 lg / 적 체력 = 폭 56·높이 5·숫자 sm·채움 mauve_2→orange_2 는 30% 이하에서만 | `battle/stage.js`(drawPlayerOverhead), `battle/v2/stage.js`, `enemyhp.js`, `layout.js`(enemyHp 폭·높이 상수) |
| `battle_a1_normal_heat8` | 열기 ≥7 불꽃 오라(x 60~150, y 100~240)가 체력 막대·캐릭터 얼굴을 가린다. 열기 숨쉬기 틴트까지 겹쳐 플레이어 쪽이 가장 시끄럽다 | S2 | 오라는 발밑·실루엣 바깥 1px 링으로 한정(ART_BIBLE §3-6), 체력 막대 뒤판 불투명 | `gfx/aura.js`, `battle/v2/stage.js` |
| `battle_a1_normal_heat0` 상단 | 자원 `✦99`·`1막 2층 1턴` 10px 회보라, 종족 초상 칸 32×28 에 16px 아이콘, 빈 소모품 칸 3개가 빨간 점선 상자(ui_frame_danger 느낌)로 상시 노출, 메뉴 버튼은 보라 바탕에 흰 줄 3개 | S2 | 상단 바 재배치(§4.2): 빈 칸은 점선 대신 20% 알파 실선, 자원은 아이콘+숫자 md, 초상 칸 제거(플레이어 스프라이트가 있음) | `battle/hud.js`(drawTopBar·itemRect), `battle/geom.js`(ITEM·MENU·GOLD·FLOORINFO) |
| `out/fx51/pc_heat3_settle.png` | 상단 「Shift 를 누른 채 가리키면 자세히 볼 수 있어요」안내가 288×26 큰 상자로 중앙 상단 상시 표시(첫 전투 힌트) | S2 | 힌트는 하단 안내 줄 1줄(이미 `pickHintRow`)로만, 상단 상자 제거 | `battle/v2/hints.js`, `scenes/battle_v2.js` |
| `battle_a1_normal_settle_t28` | 정산 줄 `지금 정산하면 피해 40 · ×3.4`(y 236)가 노란/마젠타 밑줄 1px + 반투명 뒤판 0.6 위에 떠서 글자(orange_3·magenta_3)와 밑줄이 섞인다. 「클릭하면 연출을 건너뛰어요」가 그 바로 아래 한 줄 더 | S2 | §4.3 정산 알약: 불투명 void 뒤판, 왼쪽 3px 단계색 바, 숫자 lg·라벨 sm, 밑줄 제거. 건너뛰기 안내는 첫 2회만 | `battle/v2/hud.js`(drawSettleLine), `battle/v2/hints.js` |
| `battle_a1_normal_heat0` 하단 | 하단 왼쪽(x 0~150, y 250~340)과 중앙(y 244~290)이 비어 있고 `✶1턴` 연속 표시 하나만 떠 있다. 손패는 중앙 아래 32px 코인 + 10px 배지 2줄 | S2 | 하단 왼쪽 = 내 상태 아이콘 띠 + 연속(§4.4), 중앙 띠 = 안내 1줄만 | `battle/v2/handtable.js`, `battle/res_hud.js`(drawStreakNote) |
| `battle_a1_normal_heat0` 손패 | 손패 위 `●4% ●4% ■1% ■2% ●0%` 배지와 코인 아래 `●6/●3` 2줄이 모두 10px·색만 다른 점·네모 | S2 | 배지 = 모양(●■▲)+숫자 sm 유지하되 선택 코인만 md 로 확대, 나머지는 62% 알파(이미 미래 칸에 쓰는 규칙 재사용) | `battle/v2/bustbadge.js`, `battle/v2/handtable.js` |
| `battle_a1_boss_entry_t20` | 보스 입장 t20: 「전투 시작」배너(y 34) + 타이틀 카드(마젠타 가로선 2개·흰 lg×3) + 대사 상자(x 110~530, y 180~255) + 「축복 +1」팝이 한 프레임. P2 중재자(infohier)가 배너·타이틀·대사를 한 종류로 안 센다 | S1 | 순서 고정: 암전 → 타이틀 카드(단독 40틱) → 대사(단독) → 「전투 시작」. 배너·타이틀·대사·토스트를 `P2_ORDER` 에 등록해 동시 1개 | `battle/v2/director.js`(entry), `battle/overlay.js`, `gfx/infohier.js` |
| `battle_a1_boss_kill_t50` | 보스 처치: 업적 토스트 3장(y 20~170 세로 적층) + 대사 상자 + 픽셀 흩어짐 + 흰 플래시. 승리의 주인공(보스 사망)이 토스트에 가린다 | S1 | 전투 중 토스트 금지(결과 화면 「새로 열렸어요」로 이월, 이미 그 칸이 있다). 사망 연출 동안 대사 지연 | `meta/achwatch.js`, `battle/director.js`(doDeath) |
| `battle_a2_boss_attack_t90` | 「적의 턴」배너 + 정산 「대박!」큰 글씨 + 보스 기술명 「패 돌리기」큰 라벨이 동시에. 「대박!」은 56틱 지속이라 다음 단계로 새어 든다 | S1 | 턴 전환에 `overlay.clearBig()`; 큰 글씨는 화면에 1개만(§6 규칙) | `battle/v2/director.js`, `battle/overlay.js` |
| `battle_a1_normal_toss_land` | 안전 통과(82%): 「안전」cyan 큰 글씨 + 만화경 버스트 + 「연속 ×3」+ 판 위 `×2 ×3` 작은 라벨 + 「← 코인 「껍질 방패」」원인 말풍선 — 한 프레임에 글자 덩어리 5개 | S2 | T3 연출 중 보조 글자(원인 말풍선·연속)는 연출 끝난 뒤 큐. 판 위 `×n` 은 코인 아래 숫자에 합침 | `battle/v2/director.js`(doHeat·streakFx), `battle/v2/handtable.js` |
| `battle_a1_normal_bust_after` | 터짐 결과 패널(x 150~380, y 128~206)이 툴팁과 같은 모양(검정 상자·흰 글)이라 "결과" 무게가 없다 | S3 | 패널 왼쪽에 magenta_1 두꺼운 바 + 제목 lg + 수치 lg, 나머지 sm | `battle/v2/bustresult.js` |
| `battle_a1_elite_heat0`, `battle_a3_elite_entry_t30` | 정예 변형 = 붉은 틴트 0.22 + 비네트. 1막 정예 화면은 일반과 거의 같고 3막 정예 입장은 빨간 스캔라인 + 「전투 시작」+ 「정예 — 주교의 그림자」+ 부제 1줄 + 손패 뽑기 연출 동시 | S2 | 정예 = 프레임 색(§5.3) 변경 + 배경 far 램프 −1 + 정예 전용 상단 띠(얇은 orange_1 2px). 입장 글자는 타이틀 1장만 | `battle/v2/ambience.js`, `battle/v2/director.js` |
| `battle_a{1,3,4}_boss_heat0` | 보스 배경 = 같은 막 배경 + 비네트 0.8 + 패턴. 1막 보스는 일반 전투와 하늘·달이 같아 "보스방" 느낌이 비네트뿐. 최종막 보스는 보라+마젠타 82% | S1 | §5.3 보스 변형: far 레이어 램프 치환(막별 보스 조명색) + 프레임 색 + 바닥 띠 교체 | `assets/bg/*`(보스 변형 레이어), `battle/v2/ambience.js`, `battle/geom.js`(actStyle) |
| `battle_a3_boss_heat0` | 3마리 적의 의도 라벨 `공격 10 / 방어 10 / 불씨 1`(y 150~165)이 장미창 위에 겹쳐 대비가 낮고, `← 공격 대상` 화살표가 첫 적 의도와 붙는다 | S2 | 의도 = 둥근 바탕 indigo 불투명 + 아이콘 16 + 숫자 lg; 공격 대상 표시는 발밑 링(cyan_3)으로 | `battle/enemyfx.js`(라벨), `battle/v2/stage.js`, `battle/stage.js` |
| `battle_a4_boss_heat0` | 최종막 하우스: 룰렛·카드·칩이 떠다니는 far 가 밝은 마젠타/보라/오렌지 룰렛이라 상단 HUD 글자(공격 11·징크스 4)와 대비 저하 | S2 | far 룰렛을 L* ≤ 40 으로 낮추고(yellow_2 → orange_1 테두리), 상단 52px 띠는 midnight 불투명 | `assets/bg/bg_final_*`, `tools/bg/gen_bg.py` |
| `battle_menu_open` | 일시 정지 모달: 보라 프레임 + 키보드 안내 2줄 + 버튼 3개(설정이 선택 테두리 노랑) — 기능은 되나 제목만 lg 노랑, 나머지 평범 | S3 | 모달 공통 스타일(§9) | `scenes/battle_v2.js`, `gfx/widgets.js` |
| `tutorial_step0`, `tutorial_step1` | 튜토리얼 카드(x 76~430, y 44~128)가 화면 어둡게(0.6) + 노란 점선 스포트 2개(판·손패). 카드 보라 프레임·노란 제목·보라 「건너뛰기」버튼 | S3 | 스포트라이트는 밝힘(dim 반전) 1개 + 화살표 1개. 카드 프레임은 중립 | `tutorial/spotlight.js`, `tutorial/v2/controller.js` |
| 터치 전부(`*_844x390`, 예: `battle_a3_boss_heat0`·`shop_idle`·`codex_coins`) | 캔버스 640×360 ×1 가운데, 좌우 102px 검정. 10px 글자가 물리적으로 2.5mm. 상점 카드 가격·도감 태그 칩·3마리 보스 의도 라벨이 특히 작다 | S1 | §4.5 터치 규칙: 정수배 유지하되 **세로 꽉 채움 모드**(1.0833× 는 금지) 대신 HUD 큰 숫자 폭을 늘리고 10px 수치를 md 로 승격. 검은 띠는 막 팔레트 색 비네트로 채움(캔버스 밖 CSS 배경) | `viewport.js`, `style.css`, `battle/v2/hud.js` |

### 2.2 메타 화면

| 화면 | 캡처 | 문제 | 심각도 | 개선안 | 소유 파일 |
|---|---|---|---|---|---|
| 허브 | `hub_idle` | 배경 보라 소용돌이(bg_lounge) + 보라 버튼 7개 + 보라 캐릭터 = 보라 95%(바탕 제외). 로고 `TRIPFLIP` 은 좌상단 60×16 으로 작고, 왼쪽 「내 기록」패널은 0 네 줄로 비어 보인다. 하단 팁 줄이 화면 폭 전체 반투명 띠 | S2 | 배경을 lounge 재채색(mauve+cyan+lime 버섯, §5.2 허브), 버튼 = 중립 프레임 + yellow_3 선택 링, 「내 기록」은 런이 0 이면 "첫 런을 시작해 보세요" 빈 상태 일러스트(코인 1개), 로고 ×2 중앙 상단 | `scenes/hub.js`, `assets/bg/bg_lounge_*`, `gfx/widgets.js` |
| 종족 선택 | `species_idle`, `species_second` | 카드 6장(2장 잠김) 보라 프레임, 설명 영역에 10px 줄 5개 + 시작 코인 10개 + 「체력 84」가 오른쪽에 떠 있음. 선택 종족 전신은 왼쪽 아래에 128px 로 작다 | S2 | 선택 종족 ×3(192px) 왼쪽 세로 중앙, 패시브 1줄 lg + 유물 1줄, 시작 코인은 접힘(「자세히」) | `scenes/speciesselect.js` |
| 지도 | `map_act1_s4`…`map_act4_s2` | 4막 배경이 전부 같은 보라 성운(bg_map_act1~3·final 이 색만 미세 차이). 왼쪽 패널 3개(막 정보·보스·길 표시)가 x 20~380 을 차지해 지도는 x 400~870 에 압축. 경로 점선 cyan_3 가 가장 밝은 요소. 최종막은 노드 3개에 빈 화면 | S1 | 막 팔레트 적용(§5), 「길 표시」범례는 첫 방문 1회 후 접힘(아이콘 호버 툴팁), 지도 폭 x 160~560 으로 확장, 최종막은 보스 초상 크게 + 짧은 사다리 | `scenes/runmap.js`, `runscreens/model.js`(placeMap), `assets/bg/bg_map_*` |
| 막 도입 | `cutscene_act2_note` | 지도 위 어둡게(0.85) + 「2막」lg×3 노랑 + 무지개 밑줄 + 본문 4줄 + 쪽지 노랑 — 좋은 편. 단 뒤의 지도 패널이 비쳐 글자와 겹친다 | S3 | 뒤판 불투명 midnight 띠(y 60~300) | `scenes/runmap.js` |
| 보상 코인 | `reward_coin_idle`, `reward_boss_idle` | 카드 3장: 희귀도 링(초록/시안) + 유형 테두리 + 바깥 점묘 오라 + 안쪽 코인 링 = 테두리 4겹. 카드 아래 태그 칩 2개 + 희귀도 줄 + 효과 2~3줄 10px. 오른쪽 유물 패널 3개는 「대가」가 orange_3 로 가장 눈에 띈다 | S2 | 카드 테두리 2겹(희귀도 외곽 1px + 바탕)으로, 오라는 호버 시만. 카드 안에 이름 md·효과 2줄 md, 태그는 아이콘만. 유물 「대가」는 mauve_2 + ⚠ 아이콘 | `scenes/reward.js`, `runscreens/cards.js`, `gfx/relicrarity.js`, `gfx/aura.js` |
| 보상 유물 | `reward_relic_idle` | 「정예 격파!」제목·「코인을 하나 골라요」·「+32 별빛 조각」·「유물을 받을까요?」·「카드를 눌러 받아요」·소모품 패널 — 제목급 글자 5개 | S2 | 제목 1개(「정예 격파」), 금액은 숫자만 lg, 나머지 sm | `scenes/reward.js`, `runscreens/reward_layout.js` |
| 상점 | `shop_idle`, `shop_selected` | 문어 딜러는 좋다. 코인 6칸 각각 48×64 카드 + 가격 + 코인 링 + 선택 툴팁 + 왼쪽 상태 설명 패널 + 하단 상세 패널 → 같은 정보가 3곳. 서비스 버튼 2개가 가장 큰 보라 덩어리 | S2 | 선택 시 하단 상세만, 툴팁은 Shift/길게. 서비스 버튼은 중립 프레임 + 가격만 yellow_2 | `scenes/shop.js` |
| 휴식 | `rest_hurt` | 촛불 일러스트 + 「휴식」제목 + 부제 + 「둘 중 하나만」+ 카드 2장(노랑/보라 프레임). 카드 아이콘 32px, 설명 1줄 — 차분하고 괜찮음. 상단 HUD 와 카드 사이 여백 과다 | S3 | 카드 높이 100→120, 아이콘 ×2, 회복량 lg | `scenes/rest.js` |
| 이벤트 | `event_idle`, `event_result` | 3패널(설명·일러스트·"어떻게 할까요?")+선택지 3줄 보라 버튼. 선택지에 수치·확률이 괄호로 길게. 오른쪽 패널은 2줄만 있고 비어 있음 | S2 | 오른쪽 패널 = 선택지별 결과 미리보기(아이콘+수치), 선택지 버튼은 중립, 확률만 yellow_3 | `scenes/event.js`, `scenes/event_layout.js` |
| 결과 승/패 | `result_victory_main`, `result_defeat_main` | 「승리!」/「패배」lg×3 + 점수 표 12줄 + 총점 + 통계 띠 8칸 + 해금 4칸 + 버튼 5개. 패배 시 총점 `0` 흰색 lg×3 이 가장 크다. 결과 연출 중 「건너뛰기」와 「자세히」라벨이 같은 버튼에 겹쳐 그려진다(`result_defeat_main` 우측 하단 「둘러자세히뷔기」) | S1(겹침)·S2 | 라벨 겹침 버그 수정. 점수는 집계 애니메이션 뒤 한 줄 요약 + 「자세히」로 표를 접음. 패배는 총점 대신 「패인」카드 | `scenes/result.js`, `scenes/result_detail.js` |
| 결과 승리 연출 | `result_victory_anim` | 만화경 버스트 3개 + 떠다니는 코인/칩 스프라이트가 캐릭터·제목 위로 지나가 글자를 가린다 | S2 | 버스트 1개(제목 뒤), 떠다니는 소품은 패널 바깥 영역만 | `scenes/result.js`, `meta/draw.js` |
| 도감 | `codex_coins`, `codex_tab1`, `codex_tab3` | 탭 2줄(6+10) + 태그 칩 10개 + 격자 9열 + 오른쪽 패널. 코인 격자 셀마다 희귀도 링이 켜져 격자가 "링 모음"으로 보임. 적 탭 미발견 실루엣은 좋다 | S2 | 격자 셀에서 희귀도는 우상단 4px 보석만, 링은 호버/선택만. 2차 탭·태그 칩은 접히는 필터 바 | `scenes/codex.js` |
| 주머니 | `pouch_battle` | 전투 중 주머니 보기: 「주머니 10 / 뽑기 5 / 버림 0」탭인데 격자가 **「비어 있어요」**(뽑기 더미 탭이 기본인데 내용이 비어 보임 — 정합 확인 필요) | S2(확인) | 기본 탭 = 주머니 전체, 빈 상태는 코인 실루엣 일러스트 + 이유 1줄 | `scenes/pouchview.js` |
| 설정 | `settings_idle` | 체크박스·슬라이더·탭이 한 패널에 12행, 보라 프레임, 라벨 md. 기능 설명 10px 가 라벨 오른쪽에 길게 | S3 | 섹션 3개(소리/연출/도움)로 구분선, 비픽셀 폰트 토글 추가(UIQ5) | `scenes/settings.js` |
| 도움말·통계 | `help_idle`, `stats_idle` | 도움말은 아이콘+본문 5항목으로 좋다. 통계는 카드 4개 + 종족별 막대 6줄(기록 없음 5줄) | S3 | 기록 없는 종족은 접기 | `scenes/help.js`, `scenes/stats.js` |
| 컷신 | `cutscene_intro_0~2`, `cutscene_ending_0~2` | 인트로: 배경 일러스트 + 검정 상자(x 50~1230, y 450~650) 본문 md 2줄 — 글자가 작고 상자가 크다. 엔딩: 거의 검은 화면 위 흰 글 1줄 | S3 | 본문 lg, 상자 높이 글 줄 수에 맞춤, 장면 전환 페이드 12틱, 엔딩 룰렛 far 를 L* 25 로 | `scenes/cutscene.js` |

---

## 3. 시각 위계 시스템

### 3.1 정보 4단계

| 단계 | 내용 | 글자 | 색 | 위치 | 대비·장식 |
|---|---|---|---|---|---|
| **P0** | 내 체력, 현재 열기·배수, 터짐%(이번 토스 또는 이 열기), 이번 정산 결과(피해·방어·회복·배수) | 숫자 **lg 16px**(핵심 2개는 lg×2 = 32px), 라벨 sm | 숫자 white, 의미색은 **단계색 1개**(열기 단계 cyan_3→yellow_3→orange_3→magenta_3) | 플레이어 머리 위(체력) · 판 상단 띠(열기) · 판 하단 알약(정산) — 모두 **판 주변 반경 120px 안** | 뒤판 void 불투명(알파 ≥ 0.85), 그림자 없음, 발광은 현재 열기 칸 1개만 |
| **P1** | 적 의도(아이콘+수치), 적 체력, 상태 수치 | 의도 숫자 lg, 체력 숫자 sm, 상태 숫자 sm | 의도 = 종류색(공격 orange_3·방어 cyan_3·버프 lime_3·디버프 orange_4·소환 yellow_3), 적 체력 채움 mauve_2(≤30% 에서 orange_2) | 적 머리 위 28px / 발밑 | 둥근 바탕 indigo 불투명, 테두리 없음 |
| **P2** | 손패·판 위 코인, 코인 배지, 선택 링, 안내 1줄 | 배지 sm(선택 코인만 md), 안내 md | 코인 고유색, 선택 링 yellow_3 1px | 하단 중앙 | 비선택 배지 알파 0.62 |
| **P3** | 칩(자원)·막/층/턴·유물·소모품·속도·메뉴·주머니 | sm 10px(수치는 md) | mauve_2, 아이콘 단색 | 상단 바 28px, 하단 모서리 | 뒤판 midnight 0.9, 빈 칸 알파 0.2 실선 |

### 3.2 폰트 크기 그리드(픽셀 폰트 기준)

| 키 | 폰트 | 크기 | 쓰는 곳 | 금지 |
|---|---|---|---|---|
| `sm` | Galmuri9 | 10 | P3 라벨, 배지, 툴팁 보조 | **P0·P1 수치 금지** |
| `md` | Galmuri11 | 12 | 본문, 툴팁 본문, 안내 줄, P3 수치 | 제목 |
| `lg` | neodgm | 16 | P0·P1 수치, 제목, 버튼 | 본문 3줄 이상 |
| `lg×2` | neodgm 정수 2배 | 32 | 열기 배수·터짐% 2개, 결과 제목, 금액 | 동시에 2개 초과 |
| `lg×3` | neodgm 정수 3배 | 48 | T3 배너 1개(「터짐!」「대박!」「승리」) | 동시 1개, 60틱 이내 |

### 3.3 강조색·선·발광·그림자 상한

- **강조색 2개**: `yellow_3`(선택·골드·행운·현재) + **열기 단계색**(의미 변동). 나머지 UI 크롬은 `midnight/indigo` 바탕 + `mauve_1` 선 + `mauve_2/white` 글자. **보라(violet_2/3)·마젠타는 UI 크롬 색에서 제외**(1막 배경·캐릭터·저주 표시에만).
- **테두리**: 패널 외곽 1px 하나. 안쪽 1px 하이라이트는 **선택·활성 패널에만**. 카드는 외곽 1px + 희귀도 보석 4px(ART_BIBLE §7.2 유지), 희귀도 링·유형 링·오라 3겹 금지.
- **발광(네온 링·펄스·오라) 소스 ≤ 2 /프레임**: ① 현재 열기 칸(또는 선택 코인 링) ② 진행 중인 연출 1개. 호버 링은 ①을 대체한다(합 2 유지).
- **점선**: 빈 판 슬롯·다음 열기 예고에만. 빈 소모품 칸·튜토리얼 스포트는 실선 알파 0.2 / 0.8.
- **그림자**: 글자 그림자 1px void 는 **아트 위에 직접 놓인 글자**에만(HUD 뒤판 위 글자는 그림자 없음). 패널 드롭섀도 없음(픽셀 규칙). 캐릭터·코인 발밑 타원만.
- **반투명 뒤판**: P0 ≥ 0.85, P1 1.0(둥근 바탕), P2 0.6, P3 0.9. 배경 틴트 합계 ≤ 0.3(ambience MAX_ALPHA 유지).

---

## 4. 전투 HUD 재배치안

좌표는 640×360 논리 px. 고정 지오메트리(layout.js §18.2: 플레이어 cx 96 · 적 cx 500/440·560/392·488·584 · 바닥 y 236 · 판 슬롯 x 184+36i, y 168/204 · 손패 cy 312 · 정산 버튼 556,298 72×28)는 바꾸지 않는다. 바뀌는 것은 HUD 레이어만.

### 4.1 PC 와이어프레임

```
x:0        60       120      156            352      400      500      560   640
y0  ┌───────────────────────────────────────────────────────────────────────┐
    │ ◆99 ✦1막2층 3턴 │ 유물 ▣▣▣▣▣▣ (x88~)      │ 소모품 ▢▢▢ 1× ≡ (x492~636) │ 28  P3 상단 바(midnight .9)
y28 ├───────────────────────────────────────────────────────────────────────┤
    │                                                                       │
    │      ┌체력 84/84 (lg, 112×8)┐                 ⚔10      🛡10      ✦1   │ 100~124 P1 적 의도(둥근 바탕 16+lg)
y100│      ╔═══════════════╗                        ▂▂▂▂▂ 46   ▂▂▂▂▂ 46     │ 124~132 적 체력 56×5 + sm
    │      ║               ║   [🔥5 ×2.4] ▮▮▮▮▮▯▯▯▯▯ [터짐 26%]              │ y124~142 **열기 띠**(P0)
    │      ║   플레이어     ║   ┌───────────────────────────┐                 │
    │      ║   128×128     ║   │  판 10칸(기존 좌표)        │   적 128×128   │ 146~232 판 패널(기존)
    │      ║               ║   │                           │                 │
y236├──────╚═══════════════╝───┤ ▌피해 40 · 방어 10 · ×2.4 │────────────────┤ 236~252 **정산 알약**(P0, 왼쪽 3px 단계색)
    │ 상태: ✚2 ◆1   연속 ×3      │                           │  적 이름(sm, 호버/2마리↑)  │ 250~268 하단 왼쪽 = 내 상태 띠
y270│                     안내 1줄(md, 중앙, 없으면 비움)                      │ 262~274
    │                 ●6%  ●9%  ▲23%                                         │ 288 배지(선택만 md)
y296│   [주머니]      (코인)(코인)(코인) 32px  cy312                [던지기] [정산]│ 296~340
y360└───────────────────────────────────────────────────────────────────────┘
```

### 4.2 요소별 좌표·규격

| 요소 | 현재 | 제안(x, y, w, h) | 폰트·색 | 비고 |
|---|---|---|---|---|
| 상단 바 | 자원 (8,4) sm · 층 (8,17) sm · 초상 (88?) · 유물 (88,1) 26 피치 · 소모품 (492,0) 28 · 메뉴 (604,3) 32×22 · 속도 (604,47) | 자원 `◆99` (6,8) md · `1막 2층 · 3턴` (54,9) sm · 유물 (120,1) 26 피치 ≤ 12개 · 소모품 (480,2) 28 피치 ×3 · 속도 (572,4) 28×20 · 메뉴 (604,3) 32×22 | mauve_2 / 숫자 white | 초상 칸 삭제(스프라이트가 있음). 빈 소모품 칸 = 실선 알파 0.2, 점선 금지 |
| 내 체력 | 머리 위 폭 112 높이 8, 라벨+숫자 md | (40,100) 112×8, 숫자 `84/84` **lg** 막대 오른쪽 위 (156,96) | 채움 lime_2 → ≤50% yellow_3 → ≤30% orange_3(모양: 막대 끝 ▌눈금) | 적 체력과 색·크기로 분리 |
| **열기 띠** | 왼쪽 세로 12줄 (2,36)~(64,165) | (156,124)~(352,142): 왼쪽 `🔥5 ×2.4` lg (156,124) · 띠 10칸 (214,128) 칸 10×8 피치 12 (총 118) · 오른쪽 `터짐 26%` lg 오른끝 352 | 칸 채움 = 단계색, 현재 칸만 펄스(발광 1), 잔열 칸 점무늬 유지, 다음 토스 예고 칸 = 점선(기존 규칙) | 배수·터짐% 가 lg×1; 선택 코인이 있으면 `터짐` 숫자는 **이번 토스** 값(라벨 `이번 토스`), 없으면 **이 열기**(라벨 `이 열기`) — 3곳 표시를 1곳+손패 배지로 축소 |
| 열기 상세 | 호버 툴팁 36줄 | 호버/길게: 11행 2열 표 `열기 k · 터짐 % · ×배수`(sm, 현재 행 white) + 규칙 1줄 | | 키워드 패널은 Shift/더블탭(FX41 2단) |
| 정산 알약 | (right 352, y 236) 밑줄 1px, 뒤판 0.6 | (156,236) 196×16 void 0.9, 왼쪽 3px 단계색 바, `피해 40 · 방어 10 · ×2.4` 숫자 **lg** 라벨 sm | 피해 orange_3, 방어 cyan_3, 회복 lime_3, 배수 단계색 | 판이 비면 `판이 비었어요` sm mauve_2 만 |
| 적 의도 | 머리 위 16 아이콘 + md 숫자, 흰 글 | (cx−24, 100) 48×20 둥근 바탕 indigo 1.0, 아이콘 16 + 숫자 **lg** | 종류색 §3.1 | 공격 대상 화살표 삭제 → 플레이어 발밑 cyan_3 링 2px |
| 적 체력 | 56×4, dy −8, 숫자 md 위 | (cx−28, 124) 56×5 + `46/46` sm 오른쪽 | 채움 mauve_2, ≤30% orange_2 | 보스는 폭 96×6 + 단계 눈금 |
| 적 이름 | 발밑 sm 항상 | 2마리 이상 또는 호버 시만, (cx, 240) sm mauve_1 | | 보스는 입장 타이틀로 충분 |
| 상태 띠(내) | 발밑 흩어짐 | (8,252)~(150,266): 아이콘 12 + 숫자 sm 알약, 간격 4 | 버프 lime_3 ▲ / 디버프 orange_4 ▼ / 방어 cyan_3 | §8 |
| 연속 | `✶1턴` (85,260) | 상태 띠 오른쪽 `연속 ×3` sm, 3 이상만 | yellow_3 | |
| 안내 줄 | y 262 + y 275 두 줄 가능 | (320,266) 1줄 md 중앙, 없으면 공백 | mauve_2 | infohier `pickHintRow` 1줄 유지 |
| 손패 배지 | y 284 sm 전부 같은 크기 | 선택 코인 배지 md + yellow_3 링, 나머지 sm 알파 0.62 | 모양 ●■▲ 유지 | |
| 버튼 | 던지기 (556,270) · 정산 (556,298) 보라 | 위치 유지, 중립 프레임(midnight + mauve_1 1px) · 정산 활성 = yellow_3 외곽 1px + 라벨 white, 비활성 = 알파 0.4 | | 보라 버튼 제거 |
| 플레이어 열기 오라 | 실루엣 전체 불꽃 | 발밑 그림자 타원을 단계색으로 + 실루엣 바깥 1px 링(≥7), 불꽃 입자는 머리 위가 아니라 발밑 8px 띠 | | 체력 막대 가림 해소 |

### 4.3 왼쪽 열기 열 비움에 따른 이동

왼쪽 x 0~30 은 비운다(배경이 보이게). 플레이어 체력·상태는 위 표대로 플레이어 상자 안/아래로. "이 열기에서 터짐" 소형 텍스트·큰 불꽃 배지·`×1.3` 는 열기 띠로 통합.

### 4.4 터치(844×390 → 1× 640×360) 규칙

- 정수배 유지(픽셀 규칙). 캔버스 바깥 좌우 102px 는 CSS 배경을 **막 팔레트의 바탕색**(§5)으로 채우고 캔버스 가장자리에 1px mauve_1 선 — 검은 띠 대신 "프레임"으로 보이게(`viewport.js`·`style.css`).
- P0 숫자는 터치에서 **lg×2**(열기 배수·터짐% 둘 다 32px): 띠 폭이 모자라므로 띠를 (156,124)~(352,146) 2줄로: 1줄 숫자 `🔥5 ×2.4 ｜ 터짐 26%`, 2줄 10칸 띠.
- 손패 배지는 선택 코인만 md, 나머지 sm 유지(폭 제약). 길게 누르기 → 열기 상세 표(기존 FX41 규칙), 더블탭 → 키워드.
- 버튼 높이 28 유지(터치 영역 40 은 touchRect 가 이미 확장).

---

## 5. 막별 팔레트·배경 계획

### 5.1 측정(`node tools/uiq0_palette.mjs …`, trip32 최근접 분류: bg = T00~02 / purple = T03·04·06·19~21 / magenta = T05·07~10)

| 캡처 | 보라+마젠타(전체) | 바탕 제외 | 난색 | 시안 | 라임 |
|---|---|---|---|---|---|
| hub_idle | 60.8% | **95.1%** | 0.8% | 0.3% | 0.1% |
| species_idle | 30.7% | 78.2% | 4.6% | 2.4% | 0.6% |
| map_act1 / act2 / act3 / act4 | 14.4 / 14.2 / 13.1 / 14.5% | 76.9 / 75.1 / 73.3 / 81.5% | 1.5 / 1.8 / 1.3 / 1.4% | 0.8 / 0.9 / 1.3 / 0.3% | — |
| battle_a1 / a2 / a3 normal(하늘 y52~240) | 37.2 / 37.0 / 36.1% | 70.0 / 69.5 / 75.7% | 2.1 / **13.0** / 1.8% | 1.3 / 1.9 / 2.7% | 7.5 / 0.1 / 5.8% |
| battle_a1 / a2 / a3 / a4 boss(하늘) | 56.1 / 47.3 / 45.0 / 54.8% | **88.8** / 74.0 / 70.2 / **87.7%** | 1.7 / 12.5 / 4.2 / 4.5% | 2.4 / 1.7 / 10.3 / 0.4% | — |
| shop / rest / event / result / codex / settings | 21.7 / 13.9 / 36.1 / 26.0 / 26.3 / 12.7% | 67.9 / 73.1 / 84.7 / 81.7 / 54.3 / 82.8% | | | |

판정: 보라 인상은 ① 배경 far(1·3·최종막), ② 지도 배경 4종 동일, ③ **UI 크롬**(버튼·프레임·탭 = violet_2/3 바탕, PAL 0~6 전부 인디고/보라), ④ 플레이어 글림(보라 캐릭터·유지) 네 겹에서 온다. 2막은 배경만 난색이고 UI 가 보라라 여전히 70%.

### 5.2 목표 비율(바탕 제외 보라+마젠타)

| 화면 | 지금 | 목표 | 수단 |
|---|---|---|---|
| 허브·종족·설정·도감(메타 공통) | 78~95% | **≤ 35%** | 크롬 중립화(§3.3) + 라운지 배경 재채색 |
| 1막 전투·지도 | 70~77% | **≤ 55%** | 1막은 보라 정체성 유지, 크롬만 중립 |
| 2막 | 70~75% | **≤ 20%** | 하늘·바닥 난색 램프, 크롬 난색 프레임 |
| 3막 | 73~76% | **≤ 25%** | 시안·라임 유리, 색수차 선만 마젠타 |
| 최종막 | 82~88% | **≤ 30%**(마젠타 벨벳 허용, 바이올렛 0) | 검정 벨벳 + 금 |
| 보스 변형 | +10~15%p | 막 목표 +5%p 이내 | 보스 조명색을 막 보조색으로 |

### 5.3 막별 팔레트(trip32 인덱스)

| 막 | 주색 2 | 보조색 | 강조 | 바탕 램프(하늘→바닥) | UI 프레임(외곽/내부) | 일반 | 정예 | 보스 |
|---|---|---|---|---|---|---|---|---|
| **1막 용해하는 버섯 달** | violet_3(T20)·magenta_2(T08) | lime_2(T16) 점액·포자 | yellow_3 | midnight→indigo→deep_purple(현행) | deep_purple / violet_2(현행 유지, 유일하게 보라 프레임 허용) | 현행 + 하늘 틴트 유지 | 하늘 orange_1 0.18(현행 0.22) + 프레임 orange_1/yellow_2 | far 달을 **lime_1 로 램프 치환**(녹아내리는 산성 달) + 바닥 띠 lime_1, 프레임 lime_1/lime_3 |
| **2막 만화경 사막** | orange_2(T23)·yellow_2(T26) | cyan_2(T12) 오아시스·그림자 | yellow_3 | **plum(T05)→orange_1(T22)→orange_2** 노을(Bayer 허용, ΔL 12·22) | orange_1 / yellow_2 | 하늘 cyan_1 0.08 아침 → orange_3 0.14 노을(층 단계) | 틴트 magenta_1 0.15(모래 폭풍) + 프레임 plum/magenta_2 | far 만화경을 **cyan_2/cyan_1** 로 반전(밤 사막) + 프레임 cyan_1/cyan_3 |
| **3막 글리치 성당** | cyan_2(T12)·lime_2(T16) | magenta_3(T09) 색수차 선 ≤ 3% | cyan_3 | **void→midnight→cyan_1(T11) Bayer** | cyan_1 / cyan_2 | 스캔라인 현행 | 틴트 orange_1 0.18 + 프레임 orange_1/orange_3 | far 장미창 **magenta_1/orange_1** 로 치환(깨진 유리 역광) + 프레임 magenta_1/magenta_3(저주 보스 유일한 마젠타 프레임) |
| **최종막 하우스** | void(T00)·yellow_2(T26) 금 | magenta_2(T08) 벨벳 ≤ 15% | white | **void→midnight→plum(T05)** 벨벳 | orange_1 / yellow_2(금테) | (없음) | (없음) | 룰렛 far L* ≤ 40(yellow_2→orange_1 테두리, violet_2→plum), 바닥 void, 프레임 금테 + 단계마다 룰렛 1색씩 magenta_3 로 점등 |
| **허브·메타** | mauve_2·indigo | lime_2·cyan_2(라운지 버섯) | yellow_3 | midnight→indigo | mauve_1 / indigo | — | — | — |
| **지도** | 막과 같음 | | | far 램프 −1 | 막 프레임 | | | |

규칙: 막 팔레트는 새 파일 `data/v2/act_palette.json`(막 id → {primary, secondary, accent, frame, bgRamp, boss}) + `src/client/gfx/actpalette.js`(순수 getter)로 두고 ambience·runmap·widgets 가 읽는다. 배경 far 재채색은 인덱스 공간 `shift_table` 로(ART_BIBLE §6.2·§6.4 메모 1), 새 색 0. 캐릭터·코인 재생성 없음. 1막 보라 유지 여부는 §12 ③.

### 5.4 보스 조명·프레임 차별(공통 규칙)

- 입장: 암전 0.6 → far 램프 치환 12틱 크로스(인덱스 LUT 보간은 불가하므로 2단 스냅: 중간 램프 → 목표 램프) → 타이틀 카드.
- 전투 중: 비네트 0.8 → **0.55** 로 낮추고 대신 **far 색 자체**가 보스를 말한다. 단계 전환마다 프레임 내부 1px 색이 단계색으로 바뀐다(현행 BOSS_PHASE 팔레트 이동은 유지하되 색을 막 보조색으로).
- 정예: 틴트 알파 0.22→0.18, 프레임 색 교체, 상단 바 아래 2px 띠(orange_1).

---

## 6. 연출 강도 4단계

### 6.1 단계 상한표

| 단계 | 뜻 | 화면 흔들림 | 플래시·비네트 | 파티클 | 줌 | 문구 | 사운드 | 길이 |
|---|---|---|---|---|---|---|---|---|
| **T0** | 무연출 | 0 | 0 | 코인 착지 spark 2 | 1.0 | 없음 | coin_land + result_heads/tails | 착지 즉시 |
| **T1** | 약(보통 토스·일상 보상·일반 적 공격) | 0 | 0 | ≤ 6 | 1.0 | 열기 델타 `+1 🔥3` md 1개 | + trip_up/down, hit_light | ≤ 24틱 |
| **T2** | 중(좋은 결과·보통 정산·정예 공격·연속 ≥3) | ≤ 2px·6틱 | 비네트 ≤ 10틱(색 1), 플래시 0 | ≤ 12 | ≤ 1.04 | lg×1 1개(`정산 ×2.4 · 피해 36`, `안전`) | + mult_up, cashout, hit_heavy | ≤ 40틱 |
| **T3** | 강(잭팟·고열기 성공·대규모 정산·보스 격파·터짐·보스 단계) | ≤ 4px·12틱, 1회/초 | 비네트 ≤ 12틱, **전면 플래시는 보스 격파 8틱 1회/전투만** | 만화경 버스트 1 + ≤ 24 | ≤ 1.12 | lg×2~3 **1개**(「터짐!」「대박!」「잭팟!」「N단계!」) | cashout_big / bust / edge / boss_phase | ≤ 60틱, 뒤에 쉼 ≥ 12틱 |

공통 규칙: ① 화면에 **큰 글씨(lg×2 이상) 1개** — 새 것이 오면 이전 것을 즉시 지운다(턴 전환·단계 전환에서 `overlay.clearBig()`). ② 배너(「내 턴」「적의 턴」)·타이틀 카드·대사·토스트는 P2 중재자 한 종류로 묶어 동시 1개. ③ 전투 중 업적·해금 토스트 금지(결과 화면으로 이월). ④ `reduceFx` 는 T2 이하로 캡(흔들림 0·플래시 0·버스트 정지 1프레임, ART_BIBLE §11.2). ⑤ 같은 T 연속 반복은 `repeat [100,70,45]` 압축 유지.

### 6.2 현황표(grep: `src/client/battle/v2/{director,fx,emphasis}.js`, `battle/{director,enemyfx,overlay}.js`, `gfx/fxplayer.js`, `renderer.js`, `scenes/result.js`)

| 이벤트 | 현재 연출(코드) | 현재 tier(emphasis.js) | 제안 T | 판정 |
|---|---|---|---|---|
| 토스 pBust < 5% | 열기 펄스·소리 없음 | 0 | T0 | 유지 |
| 토스 5~15% | 소리 safe·델타 문구 | 1 | T1 | 유지 |
| 토스 15~35% 통과 | 「안전」scale 1(y104) cyan_4 | 2 | T2(lg×1) | 유지. 임계 15→**25**(주인님 결정 S13 25%) 반영 시 15~25% 는 T1 |
| 토스 35~60% 통과 | 「안전」scale 2 + 비네트 cyan 10 + 줌 1.04 + 만화경 1 + mult_up | 3 | **T2** | **과다**: 만화경·줌은 T3 전용으로. 「안전」scale 2 + 비네트만 |
| 토스 ≥ 60% 통과 | scale 3 + 줌 1.08 + 만화경 ×2 | 4 | T3 | 유지(가장 특별한 토스) |
| 잭팟(옆면) | 「잭팟!」scale 2 white + 만화경 + 글리치 8 + 비네트 rainbow 10(v1 EDGE 경로 동일) | ≥3 | T3 | 유지. 단 「잭팟!」과 「안전」이 둘 다 뜨지 않게(잭팟만) |
| 터짐 | 「터짐!」scale 3 magenta + `%` 문구 + 판 녹음 18틱 + fx_badtrip ×2 + 줌 1.1 + shake(3,8) + 결과 패널 4초 | 3~4 | T3 | 유지. 결과 패널은 2.5초 후 탭 닫기 |
| 정산 보통(처치 0) | 「정산 ×1.5 · 피해 9」md cyan_4 + 코인 비행 | 1 | T1 | 유지 |
| 정산 처치 1 일반 | 같은 + 처치 연출 | 2 | T2 | 유지 |
| 정산 대박(배수 ≥2.2·정예·2마리·잭팟) | 「대박!」scale 3 magenta + 만화경 ×2 + 줌 1.1 + shake(4,10) + 한 줄 | 3~4 | T3 | 유지. **턴 전환 시 즉시 지움**(현재 56틱 잔존) |
| 보스 처치 | 슬로모 36 + **전면 플래시 8**(screenFlash white) + 줌 1.12 + cashout_big + 만화경 + shake(4,12) + 글리치 6 + 업적 토스트 | 4 | T3 | **과다**: 플래시 유지(1회/전투), 글리치·shake 중 하나만, 토스트 금지 |
| 정예 처치 | 줌 1.06 + shake(2,6) | 3 | T2 | 유지 |
| 적 공격 일반 | 예고 21틱 → 윈드업 12 → 명중 hitStop + shake(2,6) + burst dot 4 | 1(+hpLoss≥15 +1) | T1 | **과다**: 일반 공격 shake 0, 피격 스프라이트 흔들림만 |
| 적 공격 정예/보스 | 보스 윈드업 18 · shake(4,10)·비네트 magenta_1 10(heavy) | 2~3(+위기 +1) | T2/T3 | 보스만 T3 |
| 보스 단계 전환 | 「N단계!」scale 2 + 만화경 ×2 + 글리치 8 + shake(3,10) + 비네트 rainbow 12 + 줌 1.08 + 팔레트 이동 | 3~4 | T3 | **과다**: 5종 동시 → 글리치·팔레트 이동·문구 3종으로 |
| 보스 입장 | 암전 + 타이틀 카드 + 대사 + 「전투 시작」+ 축복 팝(동시) | 4 | T3 | **겹침**: 직렬화(§2.1) |
| 정예 입장 | 붉은 틴트 + 타이틀 + 부제 + 뽑기 | 3 | T2 | 부제 삭제 |
| 턴 시작/적의 턴 배너 | 26px 패널 배너 y34, 14~16틱 대기 | 1 | T1 | 유지, 2턴부터 압축(현행) |
| 연속 ×n | spark + `연속 ×n` md(n≥3) + resonance | 1~3 | T1/T2 | 유지, T3 중에는 큐 |
| 저주 발동 | 「저주!」scale 2 violet_4/orange + 36틱 | — | T2 | 유지(scale 1 로) |
| 배드 트립(v1) | 「배드 트립!」scale 2 + shake(3,8) | v1 | — | v1 동결 |
| 승리/패배 글자 | 「승리!」scale 3 yellow 80틱 / 「패배…」scale 3 magenta 90틱 | — | T3 | 유지, 토스트 뒤로 |
| 결과 화면 승리 | 만화경 ×3(scale 3) + ×2 두 개 + 떠다니는 코인 | — | T3 | 버스트 1개로 |
| 유물 발동 | 프레임 흰 플래시(relicfx) + 펄스 | — | T1 | 유지 |
| 소모품 사용 | 별 burst 6 + 펄스 | — | T1 | 유지 |

**과다 지점 요약**: 35~60% 통과(만화경+줌 → T2 로 강등), 일반 적 공격 흔들림, 보스 단계 전환 5종 동시, 보스 처치 토스트·글리치, 보스 입장 4종 동시, 「대박!」잔존.

### 6.3 SFX 매핑(새 id 없음, `sfx_defs.js` 59종 재배치)

| T | 토스 | 정산 | 터짐·위기 | 적·보스 | UI |
|---|---|---|---|---|---|
| T0 | coin_whoosh·coin_land·result_heads/tails | — | — | — | ui_click |
| T1 | + trip_up/down·safe(작게) | cashout·number_pop | — | hit_light·status_* | ui_hover·draw |
| T2 | safe(크게)·resonance | mult_up·cashout | heartbeat(pBust ≥ 25 서스펜스) | hit_heavy·block | relic_get·upgrade |
| T3 | edge(잭팟) | cashout_big | bust·bust_roll·player_hurt | boss_phase·enemy_die(보스) | achievement(결과 화면만)·unlock |

---

## 7. 타이포 시스템

### 7.1 현행

- 비트맵 3종: `sm` Galmuri9 10px / `md` Galmuri11 12px / `lg` neodgm 16px(`text.js` FONTS, 임계값 1비트 캐시, 정수 좌표, woff2 505K+430K+44K = 980K 로컬 번들).
- FX36 `gfx/tipfont.js`: 툴팁 레벨 normal(제목 lg·본문 md·보조 sm·수치 lg) / large(보조 md). 설정 「툴팁 글자 보통/크게」.
- 큰 글자는 `drawTextScaled` 정수 배(lg×2·×3).

### 7.2 용도 지정(§3.2 와 동일 그리드)

| 용도 | 픽셀(기본) | 비픽셀 토글 ON 때 |
|---|---|---|
| 제목·배너·버튼 라벨 | lg / lg×n | **그대로 픽셀**(정체성) |
| P0·P1 수치 | lg, lg×2 | 비픽셀 숫자 폰트(tabular) 18/32px — 범위 A 포함 |
| 본문(툴팁·도감·이벤트·도움말·컷신) | md | 비픽셀 13px(AA) |
| 보조·배지 | sm | 비픽셀 11px |
| 상단 바 P3 | sm/md | 비픽셀 11px |

### 7.3 비픽셀 폰트 토글 적용 범위(결정 완료: 설정 토글, 기본 픽셀)

- **A(추천) 툴팁 본문·긴 설명·수치만**: 툴팁(`tooltip.js`)·키워드 패널·도감/이벤트/도움말/컷신 본문·P0/P1 수치. 제목·배너·버튼·코인 이름은 픽셀 유지. 이유: 긴 한글 본문과 숫자가 가독성 손실의 90%(캡처: 열기 상세 툴팁 36줄, 이벤트 선택지, 도감 설명)이고, 제목·버튼은 픽셀이 더 또렷하다.
- **B 전체**: 모든 drawText 가 토글을 따름. 구현은 같고 범위만 넓다. 혼용이 싫다면 B.
- **구현 핵심(어느 쪽이든)**: 비픽셀 글자를 640×360 캔버스에 그리면 ×2~×3 정수 확대에서 **흐릿**해진다. 따라서 토글 ON 시 텍스트는 **디바이스 해상도 텍스트 레이어**(같은 캔버스에 `ctx.scale(s)` 후 `font = size*s`, 또는 별도 상단 캔버스)로 그려야 한다. `text.js` 에 `drawText` 분기(`aa: true` → 캐시 없이 직접 fillText, 좌표 ×s 반올림) + `renderer.js` 에 텍스트 패스 1개. 툴팁 폭(`TIP_W 184`)·줄 높이는 FX34 감사 제약이 있으므로 비픽셀 13px 의 측정 폭이 md 12px 측정 폭을 넘지 않게 자간 −0.5px 또는 12.5px 로 맞춘다(폭 초과 시 FX34·tooltip_audit 실패).
- 설정 키: `settings.fontMode: 'pixel' | 'clean'`(기본 `pixel`), 설정 화면 「글자: 픽셀 / 또렷」(UIQ5 가 `scenes/settings.js` 한 줄 추가).

### 7.4 웹폰트 후보(OFL·한글, 정적 파일로 `assets/fonts/` 에 포함 — 외부 URL 금지 규칙 유지)

| 후보 | 라이선스 | 한글 | 번들(추정, 오프라인이라 실측 필요) | 숫자 | 판단 |
|---|---|---|---|---|---|
| **Pretendard** Regular+Bold | SIL OFL 1.1 | 완성형 11,172자 | 전체 woff2 약 600~700 KB/굵기, KS X 1001 2,350자 서브셋 약 250~350 KB | `tnum` 지원 | **추천**: 12~13px 한글 가독성 최상, 숫자 폭 고정 |
| IBM Plex Sans KR | OFL | 2,780자 | 약 600~800 KB/굵기 | 고정폭 아님 | 작은 크기에서 자간 넓음 |
| Noto Sans KR | OFL | 11,172자 | 서브셋 약 400~500 KB | tnum | 무난, 자형이 큼 |
| NanumSquare Neo | OFL | 11,172자 | 약 1 MB | — | 제목용 느낌, 본문엔 무거움 |
| SUIT Variable | OFL | 2,780자 | 가변 1 파일 약 1.5 MB | — | 가변은 과함 |

서브셋은 `pyftsubset`(fonttools)로 로컬 생성(`tools/fonts/subset.sh` 신설 — `out/fonts/*.ttf` 가 이미 있으므로 환경에 fonttools 가 있을 가능성이 높다, 확인 필요). 2,350자 + 숫자·기호·`×·☀☾◆` 포함. 현재 번들 980 KB 에 ~600 KB(Regular+Bold) 추가는 허용 범위.

### 7.5 가독성 비교안(UIQ5 완료 기준)

같은 장면 3개(열기 상세 툴팁·이벤트 선택지·도감 코인 설명)를 픽셀/비픽셀 ×2(PC)·×1(터치 DPR2) 로 캡처해 나란히(`tools/fx36_sbs.py` 패턴 재사용) → `out/uiq5/sbs_*.png`. 통과 기준: 비픽셀 본문이 같은 폭 안에서 줄 수 동일, FX34 툴팁 겹침 0, `tooltip_audit` 통과.

---

## 8. 상태 아이콘·키워드 시각화

현황: 상태 8종(힘·약화·취약·용해·가시·축복·징크스·불씨, `STATUS_INFO_V2`) 12×12 아이콘 + 숫자, 캐릭터 발밑 나열(캡처 `battle_a1_normal_heat0` 의 `축복1`, `battle_a1_boss_heat7` 의 「징크스 4」). 불씨는 tilt 아이콘 대용. 의도 아이콘 16종(`assets/icons/icon_intent_*`).

| 규칙 | 내용 |
|---|---|
| 알약 | 아이콘 12 + 숫자 sm 를 바탕 indigo 1.0 알약(높이 14)에, 간격 4. 숫자 = 겹 수 또는 남은 턴(턴마다 줄어드는 상태는 숫자 옆 ▾ 1px 표식) |
| 색·모양(색각 안전) | 버프 = lime_3 숫자 + 알약 위쪽 **▲** 1px 눈금 / 디버프 = orange_4 숫자 + 아래쪽 **▼** / 확률 계열(축복·징크스) = ☀ 노랑 / ☾ 시안 아이콘 그대로(이미 형태 구분) |
| 첫 노출 | 상태가 처음 붙을 때(런 단위, `tutorialSeen` 비트 재사용 — 64키 한도 주의) 알약 오른쪽에 이름 라벨 sm 을 3초(180틱) 붙임: `징크스 4 · 앞면 −40%p`. 두 번째부터 숫자만 |
| 호버/길게 | 기존 키워드 패널(`data/v2/keywords.json`) |
| 의도 | 둥근 바탕 indigo 1.0 + 아이콘 16 + 수치 lg(§4.2). 공격 수치가 `3×2` 꼴이면 `3 ×2` 로 띄어 lg 유지. 디버프 의도는 아이콘 옆에 상태 아이콘 12 도 같이(무엇이 걸리는지) |
| 에셋 재작업(UIQ6) | 12×12 를 **14×14** 로 키우는 안은 ART_BIBLE 크기 정본 변경이라 하지 않는다. 대신 8종 실루엣 대비 재검(ink_purple 외곽 1px, 내부 ≤ 5색), 불씨 전용 아이콘 1종 추가(`icon_status_ember`), 블라인드 테스트 ≥ 80% |

---

## 9. 화면별 폴리시 목록("프로급" 항목)

| 화면 | 항목 |
|---|---|
| 공통 | 씬 전환 페이드 8틱(void) · 버튼 3상태(normal/hover/pressed: pressed 는 1px 아래 + 바탕 램프 −1) · 호버 시 라벨 색 white→yellow_3 만(링 없음) · 모달은 뒤 0.7 어둡게 + 패널 1개 · 빈 상태 일러스트는 32×32 코인 실루엣 + 1줄 · 스크롤 목록은 8px 트랙 + mauve_1 썸 · 모든 패널 프레임 `ui_frame_panel`(midnight/mauve_1) 로 통일, 보라 `ui_frame_neon` 은 **선택 상태 전용** |
| 허브 | 로고 ×2 중앙 상단(y 24) · 버튼 6개를 오른쪽 1열 → **2열 격자(새 런·일일 도전 크게 / 나머지 작게)** · 캐릭터 발밑 그림자 + idle 보빙 · 「내 기록」빈 상태 · 팁 줄은 상자 안 1줄 · 배경 재채색 |
| 지도 | 노드 아이콘 ×1 → 현재·도달 가능 노드 ×2(현행 유지) + 나머지 알파 0.7 · 경로 점선은 cyan_3 → mauve_2(선택 경로만 cyan_3) · 범례 접기 · 층 진행 사다리(오른쪽 눈금)는 숫자 lg · 노드 호버 시 상대 초상 미리보기 · 스크롤 관성 |
| 보상 | 카드 입장 애니메이션(아래서 8px, 3장 4틱 지연) · 카드 호버 2px 상승 + yellow_3 링 · 카드 테두리 2겹 · 「건너뛰기 +5」는 텍스트 버튼 · 금액 집계 롤링 숫자 |
| 상점 | 재고 카드 호버 상승 · 품절 카드 mauve 치환(ART_BIBLE §7.2) · 구매 시 코인이 주머니 버튼으로 날아감(8틱) · 서비스 버튼 중립 · 가격은 `◆44` 아이콘+숫자 md |
| 휴식 | 촛불 흔들림 유지 · 카드 2장 ×1.2 · 회복 시 체력 막대 롤링 |
| 이벤트 | 일러스트 액자 입장 페이드 · 선택지 호버 시 오른쪽 패널에 결과 미리보기 · 확률 선택지는 코인 아이콘 + `50%` yellow_3 |
| 결과 | 제목 1개 → 총점 롤링(20틱) → 통계 띠 → 해금 카드 순서로 4단 등장 · 「자세히」토글 라벨 겹침 수정 · 패배는 패인 카드 우선 · 버튼 5개 → 주 버튼 1(한 번 더)·보조 4 |
| 도감 | 격자 셀 호버 1px 링만 · 희귀도 링 제거(보석만) · 필터 바 접기 · 선택 코인 ×2 회전 미리보기(기존 coin spin 재사용) · 미발견 실루엣 유지 |
| 주머니 | 기본 탭 = 전체 · 빈 상태 일러스트 · 분포 막대(연속/열기/방어) 는 유지하되 라벨 md |
| 설정 | 섹션 3개 + 구분선 · 토글은 체크박스 대신 스위치 모양(24×12) · 「글자: 픽셀/또렷」추가 |
| 컷신 | 본문 lg · 상자 높이 자동 · 장면 간 페이드 12틱 · 「탭하면 다음」점 표시 유지 |
| 튜토리얼 | 스포트 1개 + 화살표 · 카드 프레임 중립 · 진행 점 5개 유지 |

---

## 10. 작업 패키지 분할

파일 소유권은 겹치지 않는다. 공용 모듈(`text.js`·`gfx/widgets.js`·`gfx/sprites.js`)은 한 패키지만 만지고 나머지는 **읽기만** 한다.

| 패키지 | 내용 | 소유 파일 | 선행 | 병렬 | 완료 기준 | 규모 |
|---|---|---|---|---|---|---|
| **UIQ1 전투 HUD·열기 게이지** | §4 전체(열기 띠, 체력·의도·정산 알약, 상단 바, 상태 띠, 손패 배지, 버튼 중립화, 터치 규칙) | `src/client/battle/v2/hud.js`, `battle/hud.js`, `battle/geom.js`, `battle/v2/oddsbar.js`, `battle/v2/bustbadge.js`, `battle/v2/handtable.js`, `battle/v2/tips.js`, `battle/v2/tipplan.js`, `battle/v2/hints.js`, `battle/v2/stage.js`, `battle/stage.js`, `enemyhp.js`, `battle/res_hud.js`, `battle/v2/bustresult.js`, `scenes/battle_v2.js`(HUD 호출부), `viewport.js`, `style.css`, `test/client/{hud,fx26,c1}*.test.js` | UIQ5(text API `aa`)·UIQ6(아이콘 id) 확정 후, UIQ2 의 `actpalette.js` 인터페이스 확정 후 | 2차(UIQ4 와 병렬) | 캡처 `out/uiq1/battle_{heat0,heat4,heat8,bust,settle,boss}_{1280x720,844x390}` 에서 §4.2 좌표 확인 · `ui_audit.py --only battle_v2` 0 위반 · `layer_audit.py` 0 · `tooltip_audit.py --only battle_v2` 0 · 열기 띠 호버 툴팁 ≤ 14줄 · 렌더 1프레임 ≤ 4ms(`tools/perf_k2.py` 패턴, 1280×720) · `npm test` | **L** |
| **UIQ2 막별 팔레트·배경·프레임** | §5 전체(act_palette 데이터·getter, far 재채색 4막+보스 변형, 지도 배경 4종, 라운지 재채색, 프레임 에셋 색 변형, ambience 색 참조 교체) | `data/v2/act_palette.json`(신규), `src/client/gfx/actpalette.js`(신규), `battle/v2/ambience.js`(보스·정예 배경 변형 id 선택도 여기서 — `battle/geom.js` 의 `actStyle` 은 UIQ1 소유라 건드리지 않는다), `assets/bg/*`, `assets/ui/ui_frame_*`(색 변형 추가), `tools/bg/*`, `tools/sprites/ui_fx.py`, `tools/sprites/test_bg.py`, `test/client/fx25_ambience.test.js` | 없음 | 1차 | `tools/uiq0_palette.mjs` 로 §5.2 목표 비율 달성(막별 전투·지도·허브) · `tools/sprites/test_bg.py`·`test_flash_safety.py` 통과(정숙 영역·점멸) · `smoke_fx25.py pc bg,elite,boss,contrast,reduce` 통과 · 보스 4종 캡처 비교 시트 `out/uiq2/boss_sheet.png` | **L**(아트) |
| **UIQ3 연출 강도 티어** | §6 전체(T 매핑, 큰 글씨 1개 규칙, 배너·타이틀·대사·토스트 직렬화, 토스트 이월, 35~60% 강등, 일반 공격 흔들림 제거, 보스 단계 3종, 결과 버스트 1개) | `battle/v2/emphasis.js`, `battle/v2/director.js`, `battle/director.js`, `battle/v2/fx.js`, `battle/enemyfx.js`, `battle/overlay.js`, `gfx/fxplayer.js`, `renderer.js`(shake/flash 상한), `gfx/infohier.js`(P2 종류 추가), `meta/achwatch.js`, `sfx_defs.js`(매핑만), `data/v2/tuning.json` 의 `emphasis` 블록(연출 노브만), `scenes/result.js` 의 연출 3줄(120~123행)만, `test/client/{fx25,emphasis,infohier}*.test.js` | 없음 | 1차 | `tools/tempo_audit.py before/after` 표(`tempo_table.py`) · `smoke_fx25.py pc tier,kill,boss,elite` 캡처에서 한 프레임 큰 글씨 ≤ 1 자동 검사(overlay 디버그 카운터) · 보스 입장·처치 틱 시퀀스 캡처 `out/uiq3/boss_entry_t*.png` · `fx26` P2 테스트 · 흔들림 로그(`fxplayer.state`) 1회/초 이하 · `npm test` | **M** |
| **UIQ4 메타 화면 폴리시** | §2.2·§9(허브·종족·지도·보상·상점·휴식·이벤트·결과·도감·주머니·컷신·튜토리얼 스포트, 공통 위젯 3상태·프레임 중립화) | `scenes/{hub,speciesselect,runmap,reward,shop,rest,event,event_layout,result,result_detail,result_cause,codex,pouchview,cutscene,help,stats,coindetail,relicview}.js`, `runscreens/*`, `meta/draw.js`, `gfx/widgets.js`, `gfx/relicrarity.js`, `gfx/aura.js`, `gfx/relictray.js`, `tutorial/spotlight.js`, `test/client/{reward,shop,runmap,result,rs1,fx29b}*.test.js` | UIQ2(actpalette)·UIQ5(폰트 API) | 2차(UIQ1 과 병렬) | `ui_audit.py`(전 상태) 0 위반 · `tooltip_audit.py` 0 · `smoke_fx29b`·`rs1_shots`·`fx45_codex_shot` 캡처 재검 · 결과 화면 라벨 겹침 재현 테스트 추가 · 허브 보라 비율 ≤ 35% | **L** |
| **UIQ5 타이포·비픽셀 토글** | §7 전체(폰트 서브셋·번들, `text.js` AA 경로·디바이스 해상도 텍스트, 설정 토글, tipfont 연동, 비교 캡처) | `src/client/text.js`, `gfx/tipfont.js`, `tooltip.js`, `state.js`(설정 키 1개), `scenes/settings.js`, `assets/fonts/*`, `tools/fonts/*`(신규), `test/client/{text,tipfont,fx36}*.test.js` | 없음 | 1차 | `out/uiq5/sbs_*.png` 3장면 비교 · 툴팁 폭/줄 수 픽셀 모드와 동일 · `tooltip_audit.py` 0 · 번들 증가 ≤ 700 KB · `npm test` · 설정 토글 저장/복원 테스트 | **M** |
| **UIQ6 상태·의도 아이콘** | §8 에셋 부분(8종 대비 재검·불씨 아이콘 신설·의도 아이콘 둥근 바탕 재검·블라인드 테스트) | `assets/icons/icon_status_*`, `assets/icons/icon_intent_*`, `tools/sprites/icons*.py`, `data/assets_manifest*`(해당 항목), `out/rd_blind/icons_uiq6.md` | 없음 | 1차 | 시트 `out/uiq6/icons_sheet_x4.png` · 블라인드 ≥ 80% · `pxlib.check_png` 통과 · `asset_audit` 통과 · 그리는 쪽(알약 레이아웃)은 UIQ1 이 맡으므로 **id·크기 불변** | **S** |

**실행 순서**: 1차 병렬 = UIQ2 ∥ UIQ3 ∥ UIQ5 ∥ UIQ6 (서로 파일 없음). 2차 병렬 = UIQ1 ∥ UIQ4 (UIQ1 은 `battle/*`·`viewport`, UIQ4 는 `scenes/*`·`runscreens/*`·`gfx/widgets.js` — `scenes/battle_v2.js` 는 UIQ1 만). 직렬 의존: UIQ5 → UIQ1·UIQ4(텍스트 API), UIQ2 → UIQ1·UIQ4(팔레트 getter), UIQ6 → UIQ1(아이콘 id). UIQ3 은 독립이지만 UIQ1 과 `scenes/battle_v2.js` 를 공유하지 않도록 director 쪽에서만 작업한다.

---

## 11. 금지·주의

- 규칙·수치·데이터(코인·유물·적·보스·열기 표·확률) 불변. `tuning.json` 은 `emphasis` 연출 노브만(UIQ3). 밸런스 중립.
- 640×360 논리 좌표·정수배 확대 유지. `layout.js` §18.2 배치 상수 불변(테스트 계약).
- 터치 입력 규칙(FX41: 탭 선택·더블탭 상세·길게 누르기)·`touchRect` 40px 유지.
- 접근성: 앞/뒤·버프/디버프는 **모양**으로도 구분, `reduceFx` 는 T2 캡, 점멸 §11.1(전면 플래시는 보스 격파 1회), 색각 보조 설정 존중.
- 성능: 발광·오라·틴트 감소는 60fps 에 이득. 비픽셀 텍스트 레이어는 캐시 없이 그리므로 프레임당 텍스트 호출 ≤ 60 개로 제한(툴팁·설명 위주).
- RD Flow 64 몬스터·코인 재생성 금지, trip32 밖 색 금지(팔레트 확장 제안 없음 — 2막 난색 바탕은 plum/orange_1 Bayer 로 충분).
- 다른 에이전트와 같은 트리: 편집 직전 재읽기, 최소 수정, 커밋 금지.

---

## 12. 결정 필요(A/B)

| # | 항목 | A(추천) | B |
|---|---|---|---|
| ① | 열기 게이지 위치 | **판 위 가로 띠**(x 156~352, y 124~142) + 큰 숫자 2개. 왼쪽 열을 비워 배경·플레이어가 보이고 P0 가 판 주변에 모인다 | 왼쪽 세로 10칸 압축(라벨 제거, 폭 12) + 큰 숫자는 그 아래. 변경 폭이 작다 |
| ② | 비픽셀 폰트 범위 | **툴팁 본문·긴 설명·수치만** | 전체 텍스트 |
| ③ | 1막 보라 | **1막은 보라 정체성 유지**(UI 크롬만 중립), 2~4막·허브·지도 재채색 | 4막 전부 재채색(1막 = 라임+바이올렛 비율 반전) |

> [메모] `pouch_battle` 캡처에서 전투 중 주머니 보기가 「비어 있어요」로 보였다(탭 「주머니 10」인데 격자 0/0장). 데이터 정합 문제일 수 있으니 UIQ4 가 재현 후 판단한다(이 문서는 UI 만 다룬다).
> [메모] 「안전」배너 임계 25% 는 주인님 결정으로 확정됐으나 `tuning.json emphasis.safeMaxPct` 는 아직 15 — UIQ3 가 반영한다(UI1_safe_threshold).
