`briefs/TXT1a_text_diet_audit.md` 의 기준을 **그대로** 적용한다(먼저 그 브리프와 산출물 `docs/TEXT_DIET.md`·`data/text_diet.json` 을 읽을 것). **담당 TXT1b(Fable): TXT1a 이후에 들어온 신규 문구 감사** — D3(저주 코인 18·지원 10·유물·이벤트 7·등급 칩 문구·저주 안내), D4(직업군 소개·태그 칩·도움말 한 줄·보상 마커 문구·신규 직업 코인 플레이버·시작 주머니 교체분), F4 신규 코인 72 플레이버, FX16~FX24 가 추가한 화면 문구. `data/text_diet.json` 에 **없는 모든 변경·추가 문구**를 같은 판정 체계로 `data/text_diet_new.json` 에 기록(신규 플레이버는 **삭제 우선**: 코인·유물 신규분의 플레이버는 50% 이상 삭제, 남기는 것은 그 코인에서만 성립하는 구체 문구). 저주 이벤트 7종은 TXT1a 의 구조 분류표와 합쳐 **전체 이벤트 32종의 구조 분포**를 다시 점검(같은 구조 3연속 금지). 화자 규칙(시스템 해요체 1종) 위반 0 확인. `docs/TEXT_DIET.md` 에 §추가분 절. 코드·데이터 수정 금지. 최종 응답 8줄 이내.

## 추가(주인님 지시: 규칙 기반 교체 — 슬롯)
- 선행: `docs/SLOP_RULES.md`·`data/slop_rules.json`(TXT2a)와 린트 `tools/slop_lint.mjs`(TXT2b)가 있다. **이 작업은 TXT1a 판정 + 신규 문구 + 린트가 error/warn 으로 잡은 모든 문구**(`out/slop_lint.json` — 먼저 `node tools/slop_lint.mjs --summary` 로 현재 말뭉치 전체를 돌려 TXT1a spec 에 없는 위반을 찾는다)를 대상으로 한다.
- 재작성한 모든 `after` 는 **`tools/slop_lint.mjs --strings` 로 자체 검사해 error 0**(warn 은 사유 있을 때만)이어야 하며, manual 규칙(리뷰 큐 `out/slop_review_queue.json`)은 **네가 직접 판정**해 `data/text_diet_new.json` 에 `{rule, verdict, reason}` 로 기록한다. 린트가 못 잡는 슬롭은 보고(규칙 보완 제안).
- 이벤트 25+7 전체는 규칙 D(구조 반복)를 만족하도록 **전부 다시 읽고** 구조를 돌려 쓴다. 모범 6건은 원문 보존.
- 산출: `data/text_diet_new.json` + `docs/TEXT_DIET.md` §규칙 적용(규칙별 위반 건수 전/후, 해결 방식).

## 추가 결정(주인님 위임): 코인 풀 플레이버는 TXT1a 의 −33% 에서 **40% 이상** 삭제하도록 추가 삭제안을 만든다(효과 문구와 정보가 겹치는 플레이버부터, 모범 12건은 보존). 해설 카드는 해요체, 상점 서비스 정본은 코드의 실제 기능(합성·리포지 등)이며 VOICE 문구를 맞춘다.
