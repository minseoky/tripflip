`briefs/FX_common.md` 를 먼저 읽고 따르라(포트 8347, pt `sv2`). **담당 SV2(Sonnet, TDD): SV1(선택 대기 상태 저장)의 브라우저 검증과 resume_audit 정비.** 질문 금지·자율 결정·커밋 금지. SV1 은 Node 수준(엔진 직렬화·200 시드 드라이런·서버 테스트)만 검증했고 **브라우저 이어하기 스모크는 한 번도 돌리지 않았다**. 병렬: UIQ 패키지들이 UI 파일을 수정 중이므로 `tools/resume_audit.py`·`tools/ui_audit_page.js` 등 **도구와 테스트만** 고치고 제품 코드는 버그를 증명했을 때만 최소 수정.
## 발견된 문제
- `tools/resume_audit.py` 의 새 상태 `battle_choose_pending`·`pend_open_*`(SV1 이 추가)가 실행되면 `Error: v2 런에는 v2 콘텐츠가 필요하다`(`src/shared/rules.js:15 contentFor` ← `dispatchRun`)로 **ERR**. 상태 만드는 스크립트가 `/src/shared/rules.js` 의 래퍼 `dispatchRun` 을 v2 콘텐츠 없이 부른 **도구 쪽 버그**로 보인다(제품 버그 여부는 확인).
- RS1 보고: `resume_audit` 32건 same, DIFF 1건(이벤트 화면의 `자세히` 위젯), ERR 1건(위 것). DIFF 도 원인 확인(RS1 의 결과 화면 `자세히` 토글인지, 이벤트 화면의 다른 위젯인지).
- `out/fx10`·`out/fx*` 일부 폴더가 docker 쓰기 권한(PermissionError)을 막는다 — 도구 출력 경로를 `out/sv2/` 로 옮기거나 권한 안전하게 만든다(`--user $(id -u):$(id -g)`).
## 해야 할 일
1. 상태 빌더를 고쳐 `battle_choose_pending`·`pend_open_*` 전 상태가 **실제로 돌게** 한다(v2 콘텐츠 로딩 경로 — 다른 상태 스크립트가 쓰는 `__ua.tf()` 훅·`contentV2` 로드 방식 참고). 서버: `bash tools/fx10_srv.sh start`(8260). 실행: `docker run --rm --network host --user $(id -u):$(id -g) -e HOME=/tmp -v $PWD:/w -w /w lunch-pw:1 python3 tools/resume_audit.py http://127.0.0.1:8260`(전체는 시간이 길어 `--only` 로 분할 실행, 시간 초과 시 두세 덩어리로).
2. **실제 사용자 시나리오**를 `tools/smoke_sv2.py` 로: ① 전투에서 `choose` 코인 사용 → 선택창이 뜬 상태에서 새로고침 → 같은 후보 목록·같은 선택 결과, ② 보상 선택창 새로고침(후보 동일, 소비 아이템 유지), ③ 이벤트 선택창·상점·유물 선택 새로고침, ④ **새로고침 10회 반복해도 후보·결과가 변하지 않음**(세이브 스컴 불가), ⑤ 서버 저장→다른 브라우저 컨텍스트에서 이어하기 동일. PC·터치.
3. DIFF 1건(이벤트 `자세히` 위젯)의 원인 규명·수정(복원 후 위젯 라벨이 달라지는 것이 의도(상태 차이)인지 버그인지).
4. `docs/playtest/FIXES.md` `## SV2`, 최종 응답 8줄 이내(ERR·DIFF 해소 여부·새로고침 반복 결과 맨 앞).
