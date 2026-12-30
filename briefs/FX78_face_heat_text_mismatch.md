`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/RULES_V2.md`(열기 가산·FX48)·`docs/TERMS.md`·`docs/VOICE.md`·`docs/playtest/FIXES.md`(`## FX48`·`## FX61`·`## DIFF1`)·`src/shared/v2/tuning.js`(`faceHeatRule`·`faceHeatMap` — 면 열기를 **적용 시점에** 재계산하는 곳, 40~70행)·`src/shared/v2/content.js`·`data/v2/tuning.json`·`tools/heat_text_audit.mjs`(진단 스크립트, 이미 있음)를 읽고 따르라(포트 8383, pt `fx78`). **담당 FX78(Sonnet, TDD) — 코인 면 문구의 열기 표기가 실제 열기와 어긋나는 문제.** 질문 금지·자율 결정·커밋 금지. 순차 큐(병렬 금지).

## 주인님 보고(원문)
*"껍질 방패 코인 하단에는 열기 1 오른다고 써 있는데 코인 설명에는 아무것도 안 써 있어. 이거 뭐야?"*

## 원인(확인됨)
면의 `heat` 는 `tuning.faceHeatRule`(`dmg:[1,4,7]`·`blockMin:4`)·`faceHeatMap` 이 **불러올 때 재계산**하지만, 면의 `text`("🔥N …" 접두)는 `coins.json` 에 박힌 **옛 문자열 그대로**라 어긋난다. 실제 `껍질 방패` 앞면은 방어 6 → 방어 4+ 면은 열기 +1(FX48 규칙)이라 하단 열기 막대·정산은 `heat=1` 로 동작하는데 설명은 `방어 6` 뿐이다. `node tools/heat_text_audit.mjs` 로 전수 확인: **706개 면 중 244개(35%)가 어긋남**(방어 면 139 = 🔥 표기 누락, 피해 면 103 = 표기 숫자가 실제와 다름, 예: `GLM_fortune_dart` 앞면 실제 🔥3 / 설명 🔥2, `BAS_jab` 강화 뒷면 실제 2 / 설명 1, 기타 2). 강화(`up`) 면도 포함. **엔진·밸런스는 맞고(열기는 실제 값대로 쌓임) 표기만 틀렸다 — 규칙을 바꾸지 말고 표기를 실제 값에 맞춘다.**

## 수정 방침
1. **단일 진실원**: 유효 열기(`heat`, 튜닝 반영 후)를 기준으로 면 `text` 의 열기 접두를 **런타임에 정규화**한다. `applyTuning` 끝(또는 `createContent` 직후 한 곳)에서 모든 코인·강화 면에 대해 `text` 앞의 `🔥N ` 를 제거하고 `heat>0` 이면 `🔥{heat} ` 를 붙인다(`heat=0` 은 접두 없음). 문자열 포맷은 기존과 정확히 같게(`🔥2 피해 6`, 조건문 면 `🔥3 연속 2 이상이면 피해 10 혹은 피해 5` 등 FX61 색 구간 파서가 접두를 어떻게 보는지 확인해 회귀 금지). `data/v2/coins.json`·`coin_pool_spec.json`·`job_spec.json` 의 정적 문구도 **같은 결과로 일괄 갱신**(원천 데이터와 런타임 결과가 같도록 — 도구 `tools/heat_text_apply.mjs`, 멱등 필수; `term_apply.mjs` 의 비멱등 사고 재발 금지)하고 `text_resolved.json`·도감·툴팁·튜토리얼·유물/이벤트 문구가 코인 문구를 인용하는 곳(`grep "🔥"`)을 전수 확인.
2. **표시 위치 전수**: 코인 설명을 그리는 모든 곳(전투 코인 툴팁, 상점 하단 패널, 보상 카드, 강화 선택 전·후 미리보기, 합성 미리보기, 주머니 보기, 도감, 이벤트 코인 정보)이 정규화된 문구를 쓰는지 확인한다. 열기 불꽃 아이콘 안 숫자(FX58 배지) 표기와 일치.
3. 면 문구가 길어져 줄바꿈·폭이 달라지는 곳(방어 면에 `🔥1 ` 접두가 새로 붙음 — 139개) 레이아웃 점검: 상점·보상 카드·주머니·도감에서 겹침·잘림 금지(PC 1280·1366, 터치 844). 필요하면 최소 조정.
4. **재발 방지**: `test/shared/v2/heat_text_consistency.test.js` — 모든 코인·강화 면에서 `🔥N`(없으면 0) == 유효 `heat`; 새 코인이 어긋나면 실패. 린트/`v2_content_check` 에도 같은 검사 추가. 튜닝 값(`faceHeatRule`)을 바꿔도 문구가 자동으로 따라가는지 테스트(튜닝을 임시로 바꿔 검사).
5. 키워드·도움말: 열기 설명에 "방어 4 이상 면은 열기 +1" 이 이미 있는지 확인(`keywords.json`·`help.json`·튜토리얼 문구) — 없으면 `열기` 키워드 상세에만 한 줄 추가(자명한 낱말 키워드 규칙·해요체 유지). 규칙 수치 변경 금지.
## 검증
먼저 실패하는 테스트→구현. 도구 `heat_text_audit.mjs` 로 전/후 수치(244→0). `npm test`·`v2_content_check`·슬롭 린트(`--fail-on error --baseline`)·`smoke_sw1`·`c1`·`t1`·`fx41`·`ui_audit`·`tooltip_audit`·`layer_audit`·`resume_audit`·`codex_tip_audit`(한 번에 하나씩 `nice`). 캡처 `out/fx78/*.png`(껍질 방패·네온 잽·글림 운세 다트 — 전투 툴팁·상점 패널·주머니 보기·도감, 3 뷰포트)를 Read 로 확인. 밸런스 측정 금지(표기만 바뀌고 규칙 불변). 최종 응답 8줄 이내(어긋남 244→0·바꾼 파일·레이아웃 조정 맨 앞).
