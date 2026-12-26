# 작업 FIX1: 엔진 마무리 (sonnet; 질문 금지, 커밋 금지)
먼저 읽어라: `briefs/CONTEXT.md`, `docs/API_CONTRACT.md`(§8 battle·§9 pouch·§11 run·§19), `docs/RULES.md`. 현재 `npm test` 는 2392 중 2개 실패, 그리고 알려진 소프트락 1건이 있다.
1. **실패 2건**: `test/shared/pouch.test.js` 의 transformCandidates 두 건(before() 가 `COM_test_halfup` 을 추가하는데 기대값에 없음)과 `test/shared/run.test.js` 'GDD §6.3 골드 경제'(보스 유물 후보가 없을 때 대체 골드; 계약 §11.5-4 는 보스도 골드 50). **계약서·RULES 를 정본으로** 어느 쪽이 맞는지 판단해, 구현이 계약과 다르면 구현을, 테스트가 계약과 다르면 **테스트의 해당 단언만** 최소 수정(수정 이유를 주석 1줄). 
2. **소프트락**: `UNC_blink`(flip/retoss choose pending)만 선택 가능한 상태에서 선택지가 자기 자신뿐이면 pending 이 영원히 이어진다(도즈 10·SP_null 시드 1001·1003 에서 재현 — `node tools/bot/autoplay.mjs --species SP_null --dose 10 --seeds 4`). 규칙: **선택 대기에는 항상 '건너뛰기/취소'가 합법**이어야 하고, 자기 자신만 대상이면 자동 해소. RULES 를 확인해 맞는 쪽으로 구현하고 `legalActions` 에 skip 액션을 계약대로 추가(계약에 없으면 계약 §8 에 한 줄 추가 + 테스트 추가). 회귀 테스트 추가.
3. **자동 플레이 봇 점검**: `tools/bot/autoplay.mjs` 로 종족 6 × 도즈 0·5·10 × 시드 40 전부가 **오류·소프트락 없이** 끝나는지(타임아웃 가드 포함) 확인. 결과 표를 `docs/BALANCE_LOG.md` 에 기록(승률·평균 도달 층·평균 전투 턴 수·평균 토스 수/턴·배드 트립 비율).
4. `npm test` 전체 통과가 완료 기준. 최종 응답 8줄 이내.
