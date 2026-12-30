`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/UI_QUALITY_SPEC.md`(§2 팔레트·§8 아이콘)·`docs/TERMS.md`·`docs/DECISIONS_20261229.md`(재화 = 하우스 칩)·`docs/playtest/FIXES.md`(`## CUR1`·`## UIQ6`)를 읽고 따르라(포트 8373, pt `fx74`). **담당 FX74(Sonnet, TDD): 재화 아이콘을 「분홍 칩이 쌓인 모양」으로 전역 교체.** 주인님 지시: *"지금 하우스 칩 모양이 옛날 별빛 조각이랑 똑같은데, 전역적으로 분홍 칩이 쌓인 모양으로 바꿔줘."* 질문 금지·자율 결정·커밋 금지. **선행: SLOP4 종료 후**(문구·화면 파일 직렬).

## 현재(확인된 사실)
- 재화 아이콘은 `icon_res_shard`(`assets/icons/icon_res_shard.png/.json`, 별빛 조각 시절 별 모양). 사용처: `src/client/runscreens/hud.js`(119행)·`runscreens/cards.js`(148행)·`battle/hud.js`(64행)·`src/shared/v2/keywords.js`(키워드 `chip` 의 `icon`)·`data/v2/keywords.json`·`data/assets_manifest.json`, 그리고 `grep` 로 더 찾을 것(상점 가격·보상·결과·허브·이벤트 칩·튜토리얼·툴팁 인라인 아이콘·`text.js` 인라인 토큰·도움말). CUR1 이 이름은 「하우스 칩」으로 바꿨지만 아이콘은 그대로다.
- 아이콘은 코드로 그린다(프로젝트 규칙: 코인·UI·아이콘·FX 는 코드 드로잉). 생성기 위치를 먼저 찾을 것: `tools/sprites/ui.py` 등 `grep -rn "res_shard" tools`.

## 목표
1. **새 아이콘 `icon_res_chip`**: **분홍 카지노 칩이 쌓인 모양**(옆에서 본 2~3개 쌓인 원기둥 — 칩 가장자리의 흰 줄무늬(edge spots), 위쪽 칩은 위에서 살짝 보이는 타원 면 + 중앙 원형 인레이). 팔레트는 `UI_QUALITY_SPEC` 의 분홍/마젠타 계열 토큰 + 흰/어두운 외곽선(void)만 사용, 기존 아이콘과 같은 크기(16×16 논리 픽셀 기준 — 기존 `icon_res_shard` 와 동일 치수·앵커)·같은 외곽선 규칙. **배경(어두운 UI 판·밝은 보상 카드·상점 가격 줄) 어디서나 윤곽이 읽혀야 한다**(대비 ≥3:1, 작은 크기에서 3개 쌓임이 뭉개지지 않으면 2개 + 위 1개 살짝 어긋남). 한 장면에서 열기 불꽃·방어 방패·상태 아이콘과 헷갈리지 않게 색이 구분돼야 한다(분홍 = 재화 전용).
2. **전역 교체**: 모든 사용처를 `icon_res_chip` 로 바꾸고, 옛 `icon_res_shard` 는 **v1 규칙(`?rules=1`) 회귀 화면이 쓰는지** 확인해 쓰면 남기고 안 쓰면 제거(매니페스트·`assets_manifest.json`·atlas/로더 포함 일관). 키워드 `칩` 의 아이콘, 도감·도움말 등 텍스트 속 인라인 아이콘 토큰, 숫자와 아이콘 사이 간격·정렬(기존 위치 그대로), 결과 화면 `x칩` 표기, 보상 `+N` 표시, 상점 가격(할인 표시·품절 회색 상태), 이벤트 결과 칩, 튜토리얼 말풍선까지. 색 팔레트(UIQ2 막별 팔레트) 위에서 분홍이 UI 중립 톤과 어울리는지 확인.
3. **획득/소비 연출(있으면)**: 칩이 늘고 줄 때의 숫자 튀는 효과·+N 아이콘이 기존 별 아이콘 기준 하드코딩된 위치·색 상수(`C.yellow_*`)와 충돌하면 분홍 계열로 정리(숫자 색은 가독성 우선 — 흰/노랑 유지 판단은 캡처로).
4. 아이콘 생성기는 **멱등**(재실행해도 같은 PNG), 자산 로더 테스트(`test/client/assets*.test.js`·`data/assets_manifest.json` 검증기 `tools/assets_check*`)와 일관.

## 검증
- 먼저 실패하는 테스트: ① `icon_res_shard` 참조가 v2 화면 코드에 0(허용 목록 상수) ② `icon_res_chip` 크기·앵커가 기존과 같음 ③ 아이콘 PNG 의 분홍 픽셀 비율·외곽선 존재(간단한 픽셀 통계) ④ 모든 사용처가 매니페스트에 등록된 아이콘을 가리킴.
- 캡처 `out/fx74/*.png`(PC 1280·1366, 터치 844): 전투 HUD 재화 표시, 상점(가격 줄·할인·품절), 보상, 결과, 허브, 이벤트 칩, 도감 키워드 `칩`, 튜토리얼 — 아이콘이 쌓인 분홍 칩으로 읽히는지 확대 크롭(3~4배)과 함께 Read 로 확인, 3회 개선 루프(모양·색 조정).
- `npm test`·`v2_content_check`·슬롭 린트·`smoke_sw1`·`c1`·`t1`·`fx41`·`ui_audit`·`tooltip_audit`·`layer_audit`·`resume_audit`. 최종 응답 8줄 이내(교체한 사용처 수·새 아이콘 모양·캡처 경로 맨 앞).
