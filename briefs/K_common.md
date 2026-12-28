# 클라이언트 구현 공통 지침 (sonnet; 질문 금지; 커밋 금지)
먼저 읽어라: `briefs/CONTEXT.md`, `docs/API_CONTRACT.md`(**§18 클라이언트 전체**·§8 battle 이벤트 표·§11 run·§16 save·§17 서버 API), `docs/GDD.md`(§3 화면 목록·§9 UI/UX·§10 사운드), `docs/ART_BIBLE.md`(§4.4 크기·§5.4 전투 표시·§7 UI·§10 던지기 타임라인·§11 접근성), `docs/UI_ASSET_LIST.md`, `data/assets_manifest.json`(에셋 ID·크기·프레임), 이미 구현된 순수 모듈 `src/client/{layout,tosscinema,palettecycle,coinrender,assets,api,savesync,viewport}.js` 와 그 테스트, 셸 `src/client/{main,renderer,input,audio,scenemanager,ui,tooltip,tween,fx,text}.js`, 공유 엔진 `src/shared/*`(run.js 의 `dispatchRun` 등 공개 API).
## 품질 기준 (이 프로젝트의 최우선 가치는 시각 퀄리티)
- 640×360 논리 캔버스, 정수 좌표만(`imageSmoothingEnabled=false`). 모든 화면에 **움직임**(팔레트 사이클링 배경·idle 보빙·깜빡임·호버 반응)이 있어야 한다. 정적인 UI 금지.
- 에셋은 `assets` 로더로 매니페스트 ID 를 통해 사용. 없는 에셋은 절차적 폴백(보라색 사각 X 금지: 폴백도 trip32 팔레트의 깔끔한 도형). 색 직접 하드코딩 금지 — trip32 램프 인덱스 사용.
- 터치(탭·길게 누르기=툴팁·드래그)와 마우스·키보드 모두. 최소 터치 영역 논리 40px. 세로/가로 모바일 대응은 뷰포트가 정수배로 처리(가상 패드는 이 게임엔 불필요; 모든 입력이 포인터 기반).
- **접근성**: `settings.reduceFx` 가 켜지면 번쩍임·글리치·화면 흔들림·사이클링 가속을 끈다(ART_BIBLE §11.2 목록 그대로). 점멸 한도(§11.1) 준수.
- 한국어 UI. 숫자 팝업·툴팁은 가독성 우선(대비 확인).
- 코드 구조: 씬 한 파일 800줄 이하로 유지(넘으면 `src/client/<scene>/*.js` 로 분할). 순수 계산은 모듈로 빼고 단위 테스트(`test/client/*.test.js`) 추가. `npm test` 전체 통과 유지.
## 검증 (필수)
- 로컬 서버: `STORE_DIR=out/qa_store_<담당> PORT=<고유포트> COOKIE_SECURE=false node src/server/server.js` 를 백그라운드로 띄우고, Playwright Docker(`docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/<스크립트>.py`, `bypass_csp=True`, 해상도 1280×720 및 모바일 390×844)로 **화면을 실제로 캡처 → Read 로 열어 눈으로 확인**(겹침·잘림·글자 읽힘·움직임). 최소 3회 반복 개선. 스크린샷은 `out/<담당>/*.png`.
- 스모크 스크립트는 `tools/smoke_<담당>.py`(디버그 훅 `window.__tf` 로 상태 접근 허용). 종료 전 서버 프로세스를 `kill` 로 정리(`pkill -f` 금지).
- 최종 응답 10줄 이내: 만든 화면 목록, 테스트 수, 캡처로 확인한 것/못 한 것, 남은 문제.


## 용어 규칙(2026-12-28 주인님 지시 — 항상 지킬 것)
새 문구·새 용어는 **`docs/TERMS.md`(용어집, 기계 판독 `data/v2/glossary.json`)를 따른다.** 다의어(예: '판'=판매/이번 판/놓는 자리)는 용어집의 정식 형태로만 쓰고(자리는 '판 위'·'판에' 처럼 조사·위치어를 붙여, 한 번의 게임은 '이번 전투/이번 런'), 별칭·약어·조사 없는 명사 묶음('판 코인'·'손 코인'·'정산 피해' 류)을 쓰지 않는다. 새 개념의 이름은 용어집에 먼저 등록한다(`glossary.json` 항목 + `docs/TERMS.md` 표). 엔진이 만드는 문구는 `src/shared/v2/terms.js` 상수에서 조립한다. 린트 S39~S41(`node tools/slop_lint.mjs --strings …`)과 `npm test`(`text_policy`·`glossary_terms`)가 위반을 막는다.
