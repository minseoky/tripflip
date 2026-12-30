`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/RULES_V2.md`·`docs/playtest/FIXES.md`(`## FX70`·`## BAL12`)를 읽고 따르라(포트 8371, pt `fx73`). **담당 FX73(Sonnet, TDD): 에코 시작 유물 「쌍둥이 종」의 이중 복제를 단일 복제로 정리.** 주인님 결정(2026-12-30): *"정리해."* (난이도는 DIFF1 현재값 유지 — 이 작업은 난이도 조정이 아니다.) 질문 금지·자율 결정·커밋 금지. **선행: BAL12 종료 후**(밸런스 측정이 끝난 뒤 데이터 변경).

## 사실(FX70 보고 + 현재 데이터 `data/v2/relics.json` `REL_twin_bell`)
- 트리거 3개: ① `tossed H` + `tableCount==1` → `clone last`(**턴의 첫 코인이 앞면이면 복제**) ② `tossed H`, **`once: true`** → `clone last`(옛 종족 패시브에서 온 **전투의 첫 앞면도 복제**) ③ `cloned` → `blessed 1`.
- 전투 첫 턴 첫 코인이 앞면이면 ①이 복제하고, ②가 그 복제본(`last`)을 다시 복제해 판에 같은 코인이 총 3장·축복 2가 된다. 그 외 턴은 ①만 → 복제 1장.
- BAL12 임시 측정(**정정**): ② 를 제거한 변형 60런에서 에코 클리어 **20.0% → 6.7%**(큰 하락, 표본 작음). **주인님 재확인 전까지 이 브리프는 실행하지 않는다(보류).**

## 해야 할 일
1. **② 트리거(`once: true`)를 제거**한다. ①·③ 은 그대로. 문구를 `턴의 첫 앞면은 복제돼요. 복제될 때마다 축복 1.`(해요체, 수치 포함 가드·≤50자) 로. `tuning.json`/`curse_spec.json`/`coin_pool_spec.json`/`species.json`/`text_resolved.json` 등 복제 문구 전수 `grep`(옛 문구 `전투의 첫 앞면도 복제해요`) → 원천 한 곳과 복제본 모두 갱신, 생성기는 멱등.
2. **세이브 호환**: 전투 중 저장은 `battle.x.trigOnce` 카운터 키가 `owner#index` 형식이다(FX70 기록: `s:SP_echo#0` 처럼). 트리거 인덱스가 바뀌므로 **옛 전투 중 세이브 복원이 어긋나지 않는지**(키 매핑·무시) 확인하고, 어긋나면 안전하게 무시하는 처리와 테스트를 넣는다(`resume_audit` 에 에코 전투 상태 포함 확인). 런 단위 modifiers 재계산은 영향 없음.
3. 테스트(먼저): 에코 시작 유물로 전투 첫 턴 첫 코인이 앞면일 때 **복제본이 정확히 1장**(이벤트 로그), 두 번째 턴 이후도 1장, 축복 +1 만, 6종족 동등성 테스트(FX70)에서 에코만 의도 차이로 갱신(차이 허용 목록에 근거 기록), 종족 선택·도감·보상 카드의 문구 줄 수 ≤2.
4. 문서: `docs/RULES_V2.md`·`BALANCE_V2.md`(BAL12 절에 "FX73 단일 복제 적용" 한 줄), `docs/playtest/FIXES.md` `## FX73`.
5. 검증: `npm test`·`v2_content_check`·슬롭 린트·`smoke_sw1`·`c1`·`t1`·`fx41`·`ui_audit`·`tooltip_audit`·`layer_audit`·`resume_audit`. 최종 응답 6줄 이내(변경 내용·복제 장수 테스트 결과·세이브 호환 처리 맨 앞).
