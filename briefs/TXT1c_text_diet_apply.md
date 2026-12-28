`briefs/K_common.md` 를 먼저 읽고 따르라(포트 8290). **담당 TXT1c(Sonnet): 문구 다이어트 적용 — `data/text_diet.json`(TXT1a)와 `data/text_diet_new_*.json` 4개(TXT1b 샤드 1~4)·`docs/text_diet_TXT1b*.md`을 데이터·코드에 반영.** 근거 `docs/playtest/SLOP_REVIEW.md`, `docs/TEXT_DIET.md`.
1. **적용 도구** `tools/text_diet_apply.mjs`(멱등·`--dry-run`·`--report`): spec 의 키를 파일/ID 로 찾아 `before` 가 현재 값과 일치하는지 검증한 뒤 `after` 로 교체(삭제는 필드 제거 또는 빈 값 — 스키마가 허용하도록 아래 2번). `before` 불일치(다른 에이전트가 그새 바꿈)는 **적용하지 않고 목록으로 보고**(강제 덮어쓰기 금지). v1 데이터(`data/*.json` 중 v1 전용)·v1 엔진은 수정 금지.
2. **빈 플레이버 허용**: 플레이버가 없는 코인·유물·적·종족·이벤트 분위기 줄을 UI 가 **자연스럽게 처리**(빈 줄·자리 차지 없이 레이아웃 재배치 — `uiNeeds[]` 목록 전부: 코인 상세·도감·툴팁·이벤트 본문·적 설명·유물 카드), 데이터 검증기(`tools/v2_content_check.mjs`·로더 스키마·기존 "모든 코인에 flavor" 류 테스트)를 `flavor` 선택 필드로 완화하고 **비율 하한 테스트**(전체 플레이버 수 ≤ 이전의 60%, 이벤트 서술 구조 3연속 금지, 시스템 문구에 반말/합쇼체 혼재 0 — `test/shared/v2/text_policy.test.js`)를 추가한다. 이 테스트는 금지 패턴("은 원래 ", "…이지."로 끝나는 추상 선언, "괜찮은 선택", "방금 발생한 건 " 등 spec 의 pattern 목록에서 정규식으로 만들 수 있는 것)을 회귀 방지로 고정.
3. **피드백 배너 조건 변경**(TXT1a §5): 구현 가능한 규칙(숫자)으로 `battle/v2/director.js`·`fx.js` 에 반영, 효과 줄이기·터치 확인, 관련 테스트 갱신(`c1_*`, `fx*`, 연출 타이밍 테스트).
4. **해설·튜토리얼 문구 정리**: 삭제한 해설 카드가 S1 한도·해설 정책 테스트(`explain/*`)와 어긋나지 않게 갱신, 튜토리얼 5단계 흐름은 유지.
5. 모든 `before` 불일치·미적용 건과 이유를 `docs/TEXT_DIET.md` 에 §적용 결과로 기록, 전/후 문구 수 재측정(삭제율 보고).
6. 검증: `npm test` 전체·smoke_sw1·c1·t1·`ui_audit`·`tooltip_audit`·`layer_audit`·resume_audit, 캡처(`out/txt1c/*.png` — 이벤트 3종·코인 상세·유물 카드·도감·상점·보상·지도: 빈 플레이버 레이아웃)를 Read 로 확인 3회 개선. 커밋 금지. 최종 응답 10줄 이내.

## 추가(규칙 게이트)
- 적용 후 `node tools/slop_lint.mjs --fail-on error` 가 **error 0**(baseline 비움)이어야 하고 `npm test` 의 `text_policy` 가 baseline 없이 통과해야 한다. warn 은 규칙집의 상한 이내. 남는 위반이 있으면 목록·사유를 `docs/TEXT_DIET.md` 에 쓰고(임의 허용 금지) 최종 보고에 포함.
- 적용 전·후 린트 요약표(규칙별 건수)와 문구 수·삭제율을 보고.

## 결정(주인님 위임·추천안 확정, 2026-12-28): TXT1a §결정 필요 6건
① 해설 카드 반말 → 해요체로 통일(테스트 계약 변경 허용, 변경 이유 주석) ② 피드백 임계는 TXT1a 안대로(`안전` 15% 미만 무표시·25%↑ 크게, `대박` 열기 7↑ 또는 정예·보스·2마리↑ 처치, `연속` ×3부터; 조건 함수는 FX25 `emphasis.js` 가 정본이면 그것을 호출) ③ 미사용 flavor 배열 8개 삭제 ④ v2 전투가 v1 `bosses.json` 대사를 읽는 `session.js:98` 는 v2 데이터에서 읽도록 정리(v1 데이터 수정 금지, 읽는 쪽만) ⑤ 상점 서비스 정본은 **코드의 실제 기능**(합성·리포지 등)을 따르고 VOICE 문구를 맞춘다 ⑥ 코인 풀 플레이버는 40% 삭제에 못 미치므로 TXT1b 가 추가 삭제안을 만든다(구체적 효과 정보와 겹치는 플레이버부터).
또한 TXT1a 가 발견한 `tosscinema` safe 큐의 "안전!" 이중 렌더 가능성을 확인·수정하고, FX24 가 보고한 `coin_pool_fuzz` 실패(토스당 bustCheck 2회 — 저주 자동 토스 관련 추정)는 이 작업과 별개로 통합 단계에서 다루니 건드리지 말 것.

※ TXT1b 는 4개 샤드(events / coins_relics / world / code_strings)로 병렬 수행되어 `data/text_diet_new_<샤드>.json` 이 4개다. 같은 키가 겹치면 샤드 파일이 TXT1a 보다 우선, 샤드 간 충돌은 보고. 샤드 요약 문서(`docs/text_diet_*.md`)는 `docs/TEXT_DIET.md` 에 합쳐라.
