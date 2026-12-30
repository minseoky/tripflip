`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/PLAN_REVIEW_20261229_part2.md`(§ P2-ST-8·P2-ST-9·P2-DP-1·P2-DP-6·P2-RS-5 와 §15 실행 순서 6번)·`docs/DECISIONS_20261229.md`(7번 진엔딩 게이트=스토리 승리 3회, 도전 모드 이름 AFTER TRIP·Trip Depth 10단)·`src/shared/save.js`·`src/server/store.js`·`src/shared/unlocks.js`·`src/shared/constants.js` 를 읽고 따르라(포트 8376, pt `save1`). **담당 SAVE1(Sonnet, TDD) — 스토리/도전 분리 1단계: 세이브에 `story` 메타 추가(세이브 v2).** 질문 금지·자율 결정·**커밋 금지**. 이 작업은 **다른 에이전트와 병렬 실행하지 않는다**(순차 큐, 주인님 지시).

## 목표
1. 새 최상위 키 `story: { stage, clears: { major, challenge } }`(+ 필요 시 `trueEndingUnlocked`): 스토리 모드 승리 카운터(`clears.major`)와 도전 모드 승리 카운터(`clears.challenge`)를 **분리**. **진엔딩 게이트 = `clears.major >= 3`(도전 승리 제외)** — 게이트 판정 순수 함수 `storyGate(save)`만 만들고 UI 노출은 ST4.
2. `SAVE_VERSION` 1→2, `TOP_KEYS`·`validate`·`defaults`·`migrate`(v1 → v2: 기존 `stats.wins` 에서 스토리 승리 수를 **보수적으로** 이관 — 모든 기존 승리는 스토리 승리로 간주, `challenge:0`)·`merge`(서버·클라 병합)·`checkMonotonic`(카운터는 감소 금지) 수정. **서버는 같은 `save.js` 로 검증**하므로 클라·서버 동시 배포 가능한 호환(구 클라가 v2 세이브를 받아도 깨지지 않거나 서버가 거부 메시지로 안전하게 처리 — 현행 동작을 확인하고 기록). 진행 중인 `run` 키·`rulesVersion`·`records`·`unlocks` 는 그대로.
3. 런 종료(승리) 시 카운터 증가 경로(`run.js` victory 처리·`unlocks.js`)는 아직 모드가 없으므로 **모든 승리를 `major` 로** 올린다(DP1 이 `run.mode` 로 분기). 증가는 한 런당 한 번(새로고침·재전송으로 중복 증가 금지 — 결과 확정 시점 가드).
4. 문서: `docs/GDD.md`·`docs/RULES_V2.md` 저장 절·위키가 아닌 레포 문서만. 

## 테스트(먼저 실패하게)
`test/shared/save.test.js` 확장: v1→v2 마이그레이션(승리 0·1·5, 빈 세이브, 손상 세이브), merge(두 기기 충돌)·단조성·중복 증가 방지·`storyGate` 경계(2/3/4), 서버 `test/server` 검증 경로, 구 클라 호환 시나리오. `npm test`·`v2_content_check`·`smoke_sw1`·`c1`·`t1`·`resume_audit`(한 번에 하나씩 `nice`). 최종 응답 8줄 이내.
