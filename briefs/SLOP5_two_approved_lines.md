`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/playtest/FIXES.md`(`## SLOP3`·`## SLOP4`)를 읽고 따르라(포트 8374, pt `slop5`). **담당 SLOP5(Sonnet, TDD, 소규모): 주인님 승인 문구 2건 적용.** 질문 금지·커밋 금지. 선행: SLOP4 종료(`.done/SLOP4_apply_approved_story`) 후 시작됨 — SLOP4 의 치환 도구·가드 테스트(`test/tools/slop4_retired.test.js`)를 그대로 재사용·확장한다.

## 적용(정확히 이것만)
1. **R0122** 유물 `REL_croupier_badge` 설명 "직원 배지. 직원은 덜 맞는다. 직원 할인은 없다. 오히려 비싸다." → **"직원 배지. 직원은 덜 맞는다. 직원 할인은 없다."** (마지막 "오히려 비싸다." 삭제). 효과·수치는 그대로(문구만; 실제 가격 규칙이 문구와 맞는지는 확인만 하고 바꾸지 않는다 — 어긋나면 보고).
2. **R0732** 도감 하우스 로어 `lore.bosses.BOSS_the_house` "…규정상 하우스는 항상 이긴다. 오늘까지는." → 마지막 문장 **"오늘까지는." 삭제**("…규정상 하우스는 항상 이긴다."로 끝). SLOP4 에서 엔딩의 같은 줄도 삭제됨 → 게임 전체에서 "오늘까지는" 이 사라진다. S46 `until_today` 규칙·기준선·테스트 기대값 갱신(규칙이 더는 필요 없으면 상한 0 으로 두되 삭제하지 말 것).
3. **하지 않는 것**: R0710 지지 로어(주인님: "한 번 더" 유지), R0711 눌 로어(주인님 결정 대기).
4. 두 원문이 데이터 어디에도 남지 않음을 `slop4_retired.test.js` 허용 목록에 추가(원문 → 새 문구). `FIXES.md` `## SLOP5` 에 한 줄씩 기록.

## 검증
`npm test`·`v2_content_check`·슬롭 린트(`--fail-on error --baseline`)·`smoke_sw1`·`c1`(한 번에 하나씩 `nice`). 최종 응답 5줄 이내.
