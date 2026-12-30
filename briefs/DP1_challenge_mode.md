`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/PLAN_REVIEW_20261229_part2.md`(§ P2-DP-1~6·P2-RS-5)·`docs/DECISIONS_20261229.md`·`docs/playtest/FIXES.md`(`## SAVE1`)·`src/shared/v2/run.js`·`data/v2/acts.json`(도즈 0~10)·`src/client/scenes/{speciesselect,hub,result}.js`·`src/shared/unlocks.js` 를 읽고 따르라(포트 8377, pt `dp1`). **담당 DP1(Sonnet, TDD) — 스토리/도전 분리 2단계: 도전 모드(AFTER TRIP) 추가.** 질문 금지·자율 결정·커밋 금지. 선행: SAVE1 종료. 순차 큐(다른 에이전트와 병렬 금지).

## 확정된 결정(주인님 12-29)
- 도전 모드 이름 **AFTER TRIP**, 난이도 축 **Trip Depth 1~10**(현행 도즈 0~10 단일 축의 재명명: 도즈 n ↔ Trip Depth n, 누적 규칙 `doseEffects` 1..n **재구현 금지**).
- 스토리 모드는 도즈 0(내부 Depth 없음, 서사 진행: 막 4개 서사만 "3+1"). **도전 모드는 진엔딩(스토리 승리 3회, `storyGate`) 뒤에만 노출·진입**.
- 도전 승리는 진엔딩 게이트 카운터에 포함하지 않는다(SAVE1 `clears.challenge`).

## 할 일
1. `run.mode: 'story' | 'challenge'` 필드를 런 상태(`createRun`)·세이브(`run` 키 직렬화)·결과·기록에 추가(구 세이브는 `story` 로 마이그레이션, 진행 중 런 호환 테스트). 승리 시 `story.clears.major`/`challenge` 분기 증가(SAVE1 의 임시 "모두 major" 경로 교체, 중복 증가 방지 유지).
2. **게이트**: 종족 선택 화면의 도즈 버튼(현재 첫 승리 후 노출)을 **스토리 모드 = 도즈 선택 없음**, **도전 모드 = Trip Depth 선택(진엔딩 후만 모드 선택 노출)** 으로. 일일 도전(`daily.js`)은 별도 유지.
3. **기록 분리**(P2-RS-5): `records[종족][depth]`·`bestScore`·통계 화면이 모드별로 분리되어 표시되도록 통계·도감 모델 최소 수정(큰 UI 재설계 금지 — 탭 또는 구분선 1개).
4. **명칭 반영**: UI 문구 "도즈/난이도 N" → 도전 모드에서는 "Trip Depth N". 스토리 모드 결과 화면에는 난이도 표기 없음(ST4 가 나머지 정리). `docs/TERMS.md`·`glossary.json`·린트 용어 규칙과 일치("도즈"라는 낱말이 플레이어 화면에 남지 않게 grep 확인).
5. 밸런스·상수는 바꾸지 않는다(곡선 재설계는 BAL). 봇(`tools/bot`)은 두 모드를 모두 돌 수 있게 옵션 추가만.

## 테스트·검증
먼저 실패하는 테스트: 모드별 승리 카운터·게이트(2승 → 도전 잠김, 3승 → 열림)·도전 승리가 게이트에 안 들어감·구 세이브 마이그레이션·진행 중 런 이어하기·결과·기록 분리. 캡처 `out/dp1/*.png`(종족 선택 스토리/도전·모드 선택·통계) Read 확인. `npm test`·`v2_content_check`·슬롭 린트·`smoke_sw1`·`c1`·`t1`·`fx41`·`ui_audit`·`tooltip_audit`·`layer_audit`·`resume_audit`·`codex_tip_audit`(한 번에 하나씩 `nice`). 최종 응답 8줄 이내.
