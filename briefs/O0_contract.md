# 작업 O0: API 계약서 + 테스트 헬퍼 골격 (opus)
먼저 **전부** 읽어라: `briefs/CONTEXT.md`, `docs/GDD.md`, `docs/RULES.md`, `docs/DATA_SCHEMA.md`, `docs/ART_BIBLE.md`(§12 에셋 ID·§10 던지기 연출 타임라인만), `tools/bot/coin_ev.js`(확률·EV 계산 참고). 참고 구현(같은 팀의 이전 게임, **구조 모범**): `/home/agent/work/rlyeh/docs/API_CONTRACT.md`, `/home/agent/work/rlyeh/src/shared/*.js`, `/home/agent/work/rlyeh/test/helpers/*`, 이미 복사된 `src/shared/{rng,save,constants}.js`·`src/server/*.js`·`src/client/*`(셸: 서버·인증·세이브 동기화·렌더러·입력·오디오·씬 매니저). 질문하지 말고 완성하라.

너는 **수석 테스트 설계자(TDD)** 다. 산출물 2가지:
1. `docs/API_CONTRACT.md` — 모든 모듈의 **정확한 공개 API 계약**(함수 시그니처·인자·반환 JSON 모양·오류 처리·불변 조건을 예시 JSON 과 함께). 이후 병렬 테스트 작성자(opus)와 구현자(sonnet)의 유일한 인터페이스 합의다. **RULES.md 가 전투 규칙 정본, GDD 가 콘텐츠 정본, DATA_SCHEMA 가 JSON 문법 정본.** 문서 사이의 모순은 계약서 끝 '문서 불일치/결정 사항' 표에 기록(문서 수정 금지).
2. 테스트 헬퍼(소유: 너): `test/helpers/*`(기존 rlyeh 용 헬퍼가 복사돼 있다 — TRIPFLIP 에 맞게 **교체**), 소형 픽스처 `test/fixtures/`(코인 8종·적 3종·유물 2개·종족 1개·시작 주머니 등 테스트용 소형 데이터), `assertDeterministic`, `loadRealContent()`(data/*.json 로더, 파일 없으면 명확한 오류).

## 계약서가 다뤄야 할 모듈(경로 고정)
`src/shared/`(브라우저·Node 공용 ES 모듈, DOM·fs·Date.now·Math.random 금지, 시간·난수는 주입):
- `rng.js` — (이미 있음) 시드 PRNG와 **스트림 분리**(RULES 의 스트림 7개: toss/bust 분리 등), 상태 직렬화·복원. 기존 파일을 읽고 필요한 확장만 계약에 명시.
- `content.js` — `createContent(raw)`/`validateContent(raw)`(ID 참조 무결성·DSL op 단계 제약(instant/payout)·중복·수량 sanity), 코인 조회(강화 병합), 보상 풀 질의(희귀도 가중·종족 전용).
- `dsl.js` — 효과 DSL 해석(DATA_SCHEMA 의 op·target·cond·scale 전부).
- `toss.js` — **확률 계산 순수 함수**: 면 확률(행운·축복·징크스·강제 면·글리치 무시·상·하한·정수 퍼센트), 가장자리 판정, 배드 트립 확률/판정, 콜 판정, 스트릭/패턴(공명) 판정. RULES 수식 그대로, 경계 사례표 74개를 그대로 시험할 수 있게 시그니처 설계.
- `battle.js` — 전투 엔진: `createBattle({content, seed, player, pouch, enemies[], relics[], consumables[], modifiers})`, `getState`, `legalActions(state)`, `dispatch(state, action)`(`toss{coinUid,call?}`, `push{coinUid}`, `settle`, `useItem`, `endTurn`...). 불변성 방침을 **하나로 확정**(권장: dispatch 가 새 상태를 반환, 입력 불변, JSON 직렬화 가능). 손/테이블/주머니/버림/소멸 더미, 모조·행운·트립·콜·스트릭, 정산(캐시아웃) 순서, 배드 트립, 적 의도·행동·vibe, 상태이상, 보스 단계, 승패, 보상 입력 데이터. **이벤트 로그 타입 전체 표**(이름·필드) — 클라이언트 연출은 이 로그만으로 한다(던지기 이벤트는 연출 타임라인에 필요한 모든 값: 코인 uid·결정된 면·확률·가장자리 여부·행운 변화 등 포함).
- `enemyai.js` — 적 의도 선택·패턴·단계 전환(보스 7).
- `pouch.js` — 주머니(덱) 조작: 코인 인스턴스 uid, 추가/제거/면 강화/합성/리포지(RULES 서비스 정의), 통계.
- `runmap.js` — 층 노드 맵 생성(시드 결정론, 막 10층·최종 3층, 분기·노드 종류 제약), `createRun`.
- `run.js` — 런 상태 머신: 맵 이동→전투→보상(코인 3택1·유물·소모품·골드)→휴식→상점(서비스 4)→이벤트(확률 선택지의 토스 연출 데이터)→보스→막 전환→종료·점수, **런 스냅샷 직렬화/복원(이어하기)**, 유물 훅, 도즈(난이도) 수정자.
- `events.js` — 이벤트 선택지 조건·결과 적용(DSL 재사용).
- `achievements.js`, `unlocks.js` — 업적 판정(런 요약 입력)·해금 규칙(GDD §8.2).
- `daily.js` — 일일 시드 도전(날짜→시드·종족 고정, 개인 기록).
- `score.js` — RULES §13.5 점수.
- `save.js` — (기존 파일 존재) **TRIPFLIP 세이브 블롭**(DATA_SCHEMA §11) 생성·검증·마이그레이션·병합·크기 제한·단조성. 기존 rlyeh 용 검증을 교체하는 계약을 적어라(서버 `src/server/*` 가 이 모듈을 쓰는 방식 — 서버 API 엔드포인트 표 포함: 메서드·경로·요청·응답·오류코드·인증·레이트리밋; 서버 쪽은 대부분 그대로 재사용).
`src/client/`: **씬 인터페이스만** 계약(`Scene{enter,update,render,onInput,exit}`, 화면 ID 표는 GDD §3), 클라이언트 순수 로직 모듈(좌표·레이아웃·**던지기 연출 타임라인 계산**(ART_BIBLE §10 의 틱 표를 코드화: 입력=battle 의 toss 이벤트, 출력=틱별 코인 위치·프레임·이펙트 큐), 코인 스프라이트 합성 규칙, 팔레트 사이클링 계산)을 `src/client/*.js` 순수 함수로 분리해 계약(예: `tosscinema.js`, `palettecycle.js`, `coinrender.js`). 나머지 렌더는 Playwright 스모크로 검증한다고 명시.
## 계약서 형식
모듈마다: 목적, 의존, 공개 함수 표, 상태 객체 JSON 예시, 오류 규칙(throw 의 `code` 표), 불변 조건, 결정론 규칙. 전투 이벤트 로그 표. **파일 소유권 표**(모듈 → 테스트 파일 `test/shared/<m>.test.js` → 구현 파일). 40~80KB 도 괜찮다. 정확함이 우선.
## 골격 검증
`node --test test/` 가 오류 없이 돈다(헬퍼+기존 scaffold/palette 테스트 통과). 기존 rlyeh 용 헬퍼가 새 계약과 안 맞으면 지우고 새로 써라. 최종 응답: 계약서 목차 + 핵심 결정 10줄.
