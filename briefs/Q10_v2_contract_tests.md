`briefs/K_common.md` 의 공통 규칙과 `briefs/CONTEXT.md` 를 읽어라. **담당 Q10(Opus — TDD 선작성): 「TRIPFLIP Rules v2」 계약서 + 테스트.** 정본은 `docs/REDESIGN_V2.md`(특히 §4 규칙서·§5 제거/통합·§6 데이터 이전·부록 A 상수·부록 B 경계 사례·§9.2 `rulesVersion`/롤백)이다. 사용자(주인님)가 **추천안 B 로 진행**하라고 승인했다. 현행 엔진(`src/shared/*` — **v1, 수정 금지·동결**)과 `docs/API_CONTRACT.md`·`docs/RULES.md`·`test/shared/*`·`test/helpers/*` 를 먼저 읽고 v1 의 계약 문법과 헬퍼 스타일을 그대로 따른다.
## 배치 결정(이미 정해짐 — 따르라)
- v2 엔진은 **새 디렉터리 `src/shared/v2/`** (예: `battle.js`·`toss.js`·`dsl.js`·`content.js`(migrateContentV2 포함)·`run.js` 어댑터·`index.js`). v1 파일은 제자리에서 그대로(동결). v2 는 `rng.js`·`pouch.js`·`save.js` 등 공용 모듈은 import 해 재사용한다. 진입점 `dispatchRun`/`createRun` 은 `run.rulesVersion`(없으면 1)로 v1/v2 를 고른다(`src/shared/rules.js` 신설 예정 — 테스트에서 이 디스패처를 검증).
- v2 데이터는 `data/v2/*.json`(3단계) 이전에는 `migrateContentV2(rawV1Content)` 가 **메모리에서** v2 콘텐츠를 만든다. 테스트는 이 변환 결과로 엔진을 구동한다.
## 해야 할 일
1. **`docs/API_CONTRACT_V2.md`**: v1 계약서의 v2 차분이 아니라 **v2 단독으로 읽히는 완전한 계약**(문서가 길어도 됨, 표 위주). 포함: `BattleState` v2 필드(§4.2), 행동 목록과 입력/거부 사유(`toss{inst,target?}`·`cashout`·`useItem`·`choose`·`useRelic`; `noCoin`/`tableFull`/`wrongPhase` 등 구체 코드), **이벤트 목록**(v2 에서 추가/삭제/변경: `toss`(face·heatAdded·heatAfter)·`heat`·`bustCheck{heat,pBust,r,bust}`·`bust`·`cashoutStart{mult,heat}`·`jackpot`·`streak`(내부)…) 과 **이벤트 묶음 순서**, 효과 DSL v2(op 표: `heat`·`cool`·`draw`·`flip`·`clone`·`block`·`damage`·`heal`·`apply`(상태 8종)·`discard`·`conjure`… — REDESIGN §4.6/§6.1 기준), 조건/스케일 v2(`heat`·`playerHeat`·`streak`·`pattern`), `tossOdds(state,{inst})` 와 `cashoutPreview(state)` 순수 함수 시그니처·반환(앞/뒤 확률·잭팟 확률·면별 열기·터질 확률(면별과 합계·`max`)·예상 피해/방어/배수), RunSnapshot `rulesVersion`, 콘텐츠 스키마 v2(코인 `faces.H/T{heat,payout,instant,text}`·`jackpot`·`type`; 유물/적/이벤트 변경점), 세이브·일일 도전 `rulesVersion` 규칙, `migrateContentV2` 입출력·보고(`manual[]`, `warnings[]`). 모호한 곳은 REDESIGN 의 수치를 그대로 인용하고 **결정을 문서에 명시**.
2. **테스트(실행 가능, 현재는 실패해야 정상 — 구현이 없으므로)**: `test/shared/v2/` 에 `node --test` 스타일로, `test/helpers` 를 재사용·확장(`test/helpers/v2.js`: 최소 콘텐츠 픽스처 빌더 — 코인·적을 손으로 정의해 엔진 단위를 격리). 범위:
   - `toss.test.js`: 면 확률(pH/pJ clamp, 축복/징크스 ±10%p, merged 보정), 난수 소비 순서·개수(J 면은 1개, 그 외 2개; 터짐 판정 `p==0` 이면 `rng.bust` 미소비), 결정성·상태 왕복(JSON)·peek 일치.
   - `heat.test.js`: 열기 가산/식히기 clamp 0..10, 잔열 50%(+불씨), 터짐 표 `BUST_PCT`·`MULT_PCT` 전 구간(0..10) 값 검증, `safeHeat` 유물 보정, **열기>0 이면 열기가 오르지 않은 토스도 판정**(§4.4-7), 잭팟 토스는 판정 없음.
   - `bust.test.js`: 터짐 절차 순서(`beforeBust`→소실→자해 `min(코인 수,10)`→열기 리셋 규칙→`afterBust`), `cancelBust`(보험)·`keepTable` 절반 지급, 자해 사망 판정.
   - `cashout.test.js`: 정산 순서·payout 해결·배수 `MULT_PCT[heat]`(피해에만)·정산 후 열기 처리·빈 판 정산=턴 종료·적 턴과 연결, `cashoutPreview` 가 실제 정산 결과와 일치(속성 테스트: 무작위 판 100개).
   - `status.test.js`: 상태 8종(힘·약화·취약·용해·가시·축복·징크스·불씨) 규칙·스택·감소 시점.
   - `dsl.test.js`: op 별 동작·대상·`scale:heat|streak`·조건 분기·트리거 깊이.
   - `odds.test.js`: `tossOdds` 가 실제 토스 분포와 일치(통계 허용오차로 몬테카를로 N=20,000 고정 시드), 면별/합계 터짐 확률(최종 열기 기준·`max`), 즉시 효과/유물 트리거 포함 드라이런, 부록 B 경계 사례 전부를 **그대로 테스트로**.
   - `flow.test.js`: 한 전투 전체(손 보충·턴 진행·적 의도·승패·보상 연결) 시나리오 5개, 퍼저(무작위 행동 1,000판: 불변식 — 열기 0..10, 판 ≤ 10, 체력 ≥ 0, 이벤트 순서, 결정성).
   - `run_dispatch.test.js`: `rulesVersion` 1/2 디스패치, v1 런이 v2 도입 후에도 **v1 엔진으로 끝까지** 진행, v1 기존 테스트 파일 무수정 통과(이 파일은 `npm test` 로 확인).
   - `migrate.test.js`: §6 변환표를 **패턴별 테스트**로 — op 변환(전부), 면 열기 자동 산정 구간(D≥9→3 등, 경계값), `type` 산정, `tags` 정리, 면 텍스트 재생성 포맷(아이콘 + 효과 나열, 변수 n 금지·한 줄), ID/이름/art/flavor 보존, 코인 90·유물 60·소모품·적 42+보스 7·이벤트 25 **전수 불변식**(모든 코인 H/T 양면 존재·열기 정수 0..3, 모든 op 가 v2 DSL 에 존재, 수동 목록 `manual[]` 개수·ID 가 REDESIGN §6 의 기대 집합과 일치), 마이그레이션 결과가 실제로 v2 엔진에서 **무작위 퍼저로 오류 없이** 돌아가는지 smoke.
   - `keywords_v2.test.js`: v2 키워드 사전 36개 목록과 폐기어(트립·안전선·모조·콜·행운·예지·가장자리·공명(전역 보너스) 등)가 v2 플레이어 문자열에 남지 않는지(데이터 이전 후) 검사하는 **스켈레톤**(구현 후 활성화할 건 `todo`/skip 로 표시하고 사유 기재).
   각 테스트 상단 주석에 근거 REDESIGN 절 번호. 테스트가 구현 세부(내부 함수명)에 묶이지 않도록 **계약서의 공개 API 만** 호출. 현재 상태에서 `node --test test/shared/v2` 가 "모듈 없음"으로 실패하는 것을 확인하고, v1 테스트(`npm test` 중 v2 폴더 제외)는 그대로 통과해야 한다.
3. `docs/TEST_PLAN_V2.md`: 위 테스트 목록·근거·실행법·완료 기준(구현자가 따를 체크리스트). 최종 응답 10줄 이내(계약서 핵심 결정 사항, 테스트 개수, 모호해서 내가 결정한 곳).
`src/` 는 수정하지 않는다(`src/shared/v2/` 포함 — 스텁도 만들지 않는다). 커밋 금지.
