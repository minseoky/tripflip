`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/SLOP_REVIEWER.md`·`docs/playtest/slop_review_round1.md`·`out/slop2/verdicts.json`·`out/slop2/proposed_rules.json`·`docs/VOICE.md`·`docs/SLOP_RULES.md`·`data/slop_rules.json`·`tools/slop_lint.mjs`를 읽고 따르라(포트 8370, pt `slop3`). **담당 SLOP3(Sonnet, TDD): 「슬롭 검수관」 판정(SLOP2 산출물)을 실제 문구에 적용하고 새 규칙을 린트에 병합.** 주인님 지시: *"AI slop 검사해 주는 별도 페르소나 만들어서 … 필터링 한 번 거쳐."* 질문 금지·자율 결정·커밋 금지. **선행: SLOP2 종료 + BAL12 종료 후**(데이터 편집이 BAL12 측정에 영향 주지 않게). 한 번에 하나씩.

## 적용 규칙
1. `verdicts.json` 의 **✂삭제**·**✎수정(대체안이 있는 것)** 만 적용한다. 대체안이 둘이면 **VOICE·TERMS·화자 말투(해요체/반말/평서 `-다`)에 맞고 더 짧은 쪽**을 고르고 근거를 FIXES 에 기록. ✔유지 는 건드리지 않는다.
2. **주인님 결정 필요(적용 금지 — 목록으로 보고)**: STORY0 확인 5건 중 판정이 ✎/✂ 인 것, 세계관 설정(기억·맡김·직원)에 닿는 문구, 엔딩·인트로 서사 줄. 이 항목은 `docs/playtest/FIXES.md` `## SLOP3` 의 "주인님 확인" 표에 **원문 / 검수관 판정 / 제안 문구** 로만 남긴다. (나머지 일반 플레이버·허브 팁·대사의 명백한 슬롭은 적용.)
3. 문구 변경은 **데이터 원천 + 복제 파일 전수**(`data/v2/*.json`·`data/flavor.json`·`coin_pool_spec.json`·`job_spec.json`·`text_resolved.json`·`text_diet*.json` 중 해당, 치환 기록 파일이 재적용 도구의 입력이면 **멱등** 확인, 옛 문구가 되살아나지 않게). 글자 수 한도(코인 24자 등)·키워드 스캔·줄바꿈이 깨지지 않게 `v2_content_check`·`npm test` 통과.
4. 새 슬롭 규칙(`proposed_rules.json`)을 `data/slop_rules.json` 에 병합하고 `docs/SLOP_RULES.md` 갱신, 린트에 구현(`tools/slop_lint.mjs`): **severity 는 `warn` 기본**, 오탐이 없는 정밀 규칙만 `error`. 병합 후 **현재 코퍼스에서 신규 error 0**(있으면 문구 수정 또는 허용 목록 근거 기록), 기준선(`data/slop_baseline.json`) 갱신은 근거와 함께. 새 규칙마다 양성/음성 단위 테스트.
5. `docs/VOICE.md` 부록에 **검수관 이후 추가된 원칙**(예: "2문장 추상 마무리 패턴 금지", 말버릇 반복 상한)이 있으면 8원칙 뒤에 이어서 추가(기존 원칙 번호 유지).
6. **재발 방지**: `tools/slop_review/` 를 `npm run slop:review`(또는 `tools/slop_review/run.sh`)로 다시 돌릴 수 있게 정리하고, 문구 대량 변경 작업 지침(`briefs/FX_common.md` 맨 아래)에 "새 서사·대사 문구는 머지 전에 검수관 패스를 한 번 돌린다" 한 줄 추가.

## 검증
- 먼저 실패하는 테스트: ① 삭제/수정 대상 옛 문구가 데이터 어디에도 남지 않음(전수 grep 가드) ② 새 규칙 양/음성 ③ 슬롭 린트 `--fail-on error --baseline` 통과 ④ 문구 길이·키워드 스캔 회귀 없음.
- `npm test`·`v2_content_check`·슬롭 린트·`smoke_sw1`·`c1`·`t1`·`ui_audit`(텍스트가 바뀐 화면 위주)·`tooltip_audit`·`layer_audit`·`resume_audit`. 허브/인트로/엔딩 화면 캡처(`out/slop3/*.png`)를 Read 로 확인(줄바꿈·잘림). 최종 응답 10줄 이내(적용 건수·삭제 건수·신규 규칙 수·주인님 확인 대기 목록 맨 앞).
