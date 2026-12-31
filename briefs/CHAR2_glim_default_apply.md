`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/CHARACTER_BIBLE.md`(전체, 특히 §1.5·§1.6·§2.5·§3·§4·§7)·`docs/VOICE.md`·`docs/SLOP_REVIEWER.md`·`docs/playtest/slop_review_round1.md`·`docs/DECISIONS_20261230.md`(말미 추가 절)을 읽고 따르라(포트 8385, pt `char2`). **담당 CHAR2(Sonnet, TDD): 글림 기본 캐릭터 설계서의 게임 반영.** 질문 금지·자율 결정·커밋 금지. 순차 큐(병렬 금지). **3D 인트로 쪽(`assets/intro3d`·`docs/INTRO_STORYBOARD.md`·`INTRO3D.md`)은 건드리지 않는다**(INTRO3C 담당).

## 주인님 확정 답(2026-12-31)
- 스토리 기본 캐릭터 = **글림**, **캐릭터 일관성 최우선**. 인트로 C8 = A안(135→360).
- **도착 바닥 = B**(붉은 카펫 + 번호표 줄) → 인트로 문구 T4 의 "발밑은 버섯 갓이다" 가 바뀐다(아래 2번).
- **첫 런 글림 잠금 없음**(기본 포커스만 글림, 다른 종족 선택 제한 없음).
- **유물 「행운 안테나」 아이콘 = 별 끝 안테나로 교체**.
- **보류(적용 금지)**: `data/lore.json:4` 무그 로어 첫 문장 교체(주인님이 원문을 물어본 상태 — 건드리지 않는다).

## 할 일(설계서 §4.2 코드 위치 목록 기준, 먼저 실패하는 테스트)
1. **글림 깜빡임 결함**: `src/client/gfx/aliens.js:12-101,174-188` 의 눈 검출·깜빡임이 별 동공을 눈으로 인식하지 못해 글림이 전 화면에서 "반쪽 깜빡임". 별 동공(흰자 + yellow 오각별)을 눈으로 검출하게 고치고(다른 종족 깜빡임은 픽셀 단위로 불변 — 회귀 테스트로 고정), 재현 `out/char1/glim_blink_sim.png` 와 같은 시뮬로 전/후 비교 캡처 `out/char2/blink_*.png`. 깜빡임 프레임이 고정 특징(별눈 위치·크기)을 깨지 않는지 설계서 §1.3 기준으로 확인.
2. **인트로 2D 문구(B 안 반영)**: `data/flavor.json:211` `intro.scenes[1].lines[1]` "다 녹은 뒤에 눈을 떴다. 발밑은 버섯 갓이다. 거울이 없어서 얼굴은 나중에 알았다." → "발밑은 **카펫이다.**" 로(설계서 §2.5 제안 그대로, 나머지 문장 불변). `intro.scenes[2].lines[0]` 문어 "“녹아서 온 손님은 네가 처음이 아니야. **발판은 밟지 마, 미끄러워.**”" 는 버섯 갓 발판을 전제한 줄이라 **카펫·번호표 바닥에 맞게 최소 수정**(예: "번호표는 밟지 마, 미끄러워." — 문어 딜러 말투·슬롭 검수관 규칙(부정 병렬·명언형 금지, 구체 사물) 준수, 대안 2개를 `FIXES.md` 에 기록하고 하나 선택). 인트로 컷신 렌더 캡처(`out/char2/intro_scene*.png`, PC·터치)로 줄바꿈 확인. 슬롭 린트 기준선·`slop4_retired` 류 가드·`story`/`act_text` 테스트·`v2_content_check` 갱신(옛 문구가 데이터 어디에도 남지 않음 — 복제 파일 `text_resolved.json`·`text_diet*.json` 포함 전수 grep).
3. **종족 선택 기본 포커스**: `src/client/scenes/speciesselect.js:171`·`src/shared/constants.js` — 기본 선택 종족이 **데이터 순서가 아니라 명시 상수**(`DEFAULT_SPECIES = 'SP_glim'`)가 되게 하고, 잠금은 없다(다른 종족 즉시 선택 가능). 테스트: 새 세이브·승리 0/3회·데이터 순서를 바꿔도 기본이 글림. 종족 선택 카드 순서(글림 첫째)는 현행 유지.
4. **첫 실전 전투 축복 힌트 보장**: 튜토리얼은 유물 없이 도는 구조(`tutorial/v2/scenario.js:59`)라 글림의 전투 시작 축복 1 은 첫 실전 전투에서야 나온다. 개념 힌트 `blessed`(`data/v2/concepts_schedule.json:189-193`, trigger `status:blessed`, maxShows 1)가 **글림 첫 실전 전투 첫 턴에 반드시** 뜨는지 시나리오 테스트로 보장(안 뜨는 경로가 있으면 최소 수정). 키워드 `축복` 툴팁 접근도 확인.
5. **유물 「행운 안테나」 아이콘 재작화**: `assets/relics/relic_lucky_antenna.png`·`tools/sprites/relics_a.py:20-30`(코드 생성) — 설계서 §1.6 ③ 의 제안(24×24, 가는 줄기 둘 + 금별 둘 T26/T27, 바탕 violet 머리띠 유지 가능)대로 **별 끝 안테나 둘**. 팔레트 트립32 내, 생성기 멱등(`build_*` 재실행 시 다른 PNG 불변), `tools/sprites/test_icons.py`·`test/client/*relic*icon*` 갱신(기존 2건 실패는 이 작업과 무관 — 유물 95≠60, `relic_coal_tongs` 색 수; 발견 시 그대로 두고 보고). 유물 목록·상점·보상·시작 유물 화면 캡처 `out/char2/relic_*.png` 로 알아보기(3~4배 확대 크롭) 확인 — 글림 초상화·스프라이트의 안테나와 같은 모양으로 읽혀야 한다.
6. **문서 정리(설계서 §3 ○ 항목 중 비-인트로 문서)**: `docs/GDD.md:33,41`(§2.1 "첫 런의 몸은 글림(별눈 둘·안테나 둘)이고 다른 다섯 몸은 이후 '기억해 낸다'" 추가)·`docs/COIN_POOL_V2.md:74`("버섯 모자 · 안전형")·`docs/ART_BIBLE.md:949`(글림 체형 표기 정정)·`docs/DECISIONS_20261229.md` #4 아래 "→ 2026-12-30 대체" 한 줄. 도감·튜토리얼에서 무그를 첫 종족으로 안내하는 문구가 있는지 재확인(설계서는 0건이라 했음).
## 검증
`npm test`·`v2_content_check`·슬롭 린트·`smoke_sw1`·`c1`·`t1`·`fx41`·`ui_audit`·`tooltip_audit`·`layer_audit`·`resume_audit`·`codex_tip_audit`(한 번에 하나씩 `nice`). 밸런스 측정 금지. `docs/playtest/FIXES.md` `## CHAR2` 에 항목·전후 캡처 경로·보류(무그 로어) 표기. 최종 응답 8줄 이내.
