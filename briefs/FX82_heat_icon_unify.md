`briefs/FX_common.md`·`briefs/CONTEXT.md`·`docs/VOICE.md`·`docs/TERMS.md`·`docs/SLOP_REVIEWER.md`·`docs/playtest/FIXES.md`(`## FX78`·`## FX79`)·`tools/heat_text_audit.mjs` 를 읽고 따르라(포트 8391, pt `fx82`). **담당 FX82(Sonnet, TDD): 열기 상승 표기를 전부 🔥n 으로 통일.** 질문 금지·자율 결정·커밋 금지. 순차 큐(FX81 종료 뒤 시작).

## 주인님 지시(원문): "“과복용” 코인처럼 불꽃아이콘 안 숫자와 “열기 +n" 이 혼용 안되면 좋겠어. 전부 불꽃 아이콘 안 숫자로 대체할 수 있을지 검토해봐" → 검토 결과 보고 후 **"응 그렇게 해"**(추천안 승인).
**표기만 바꾼다. 엔진·데이터의 heat 값·밸런스·열기 규칙은 바꾸지 않는다**(측정 금지).

## 현황(메인이 확인한 사실)
- 한 토스에서 열기는 2경로로 오른다: ① 면 열기(`face.heat`, `actToss` 의 `addHeat`) ② 즉시 효과 `heat` op(`runCoinInstant` → `changeHeat`). 둘 다 같은 상한(`capHeat`)·`noHeat` 를 받고 둘 사이에 터짐 판정이 없어 **합계로 보여 줘도 결과가 같다**(저주 코인의 `curseHeat` 는 면 열기에만 붙는다 — 저주 면은 합치지 않고 기존 표기 유지를 확인).
- 문구 `🔥n ` 접두는 FX78 로 `src/shared/v2/tuning.js` `HEAT_LEAD` 부근에서 유효 heat 로 자동 보정된다. `faceText`(`migrate.js:186` `열기 +${n}`)가 op 를 문구로 만든다. `facecond.js` `HEAT_RE=/^🔥\d+\s*/u`, `migrate.js` 세그먼트(`heat` seg)가 UI 줄을 나눈다.
- `data/v2/coins.json` 706개 면 중 "열기 +n" 문구 22개(기본+강화): 🔥와 같이 있는 7개(`MOG_cap_shield` T·up, `MOG_puffball` H·base·up, `COM_match_box` T·up, `UNC_kiln` T·up, `RAR_overdose` H·base·up) + op 만 있는 15개(`MOG_cap_shield` T·base, `MOG_slow_burn`, `MOG_compost`, `COM_match_box` H·T, `UNC_kiln` T, `UNC_thermostat`(조건 안), `RAR_overdose` T, `MOG_coal_bed` H …). 그 밖에 `data/v2/relics.json` 1곳·`keywords.json` 1곳, 불씨 상태 설명(`src/client/keywords/status_explain.js`, `src/client/battle/v2/model.js`·`tips.js`).

## 새 규칙(추천안, 주인님 승인)
1. **오르는 열기는 전부 🔥n.** 면 문구 앞 접두 🔥 = `face.heat` + **같은 토스의 조건 없는 즉시 heat op 합**. `RAR_overdose` H base = **🔥6**, up = **🔥7**, T base = **🔥2**, up = **🔥3**. "열기 +n" 토막은 문구에서 삭제. 접두가 0 이면 접두 없음(현행).
2. **"열기" 낱말은 현재 열기 값을 가리킬 때만**: "열기 5 이상이면", "피해 4+열기×3", "소진" 등은 **그대로**(🔥로 바꾸지 않는다).
3. **조건·분기 안의 열기 상승**은 그 자리에서 🔥n: `UNC_thermostat` "열기 6 이상이면 식히기 3 혹은 🔥2"(up: 식히기 4 혹은 🔥3). 접두 합산 대상이 **아니다**(조건부이므로). "식히기 n" 은 별도 동사라 그대로.
4. **상태·유물·키워드 문구**: 불씨 "턴 시작 열기 +n" → "턴 시작 🔥n" 등. **해당 텍스트 렌더러가 🔥 토큰(아이콘)을 그리는지 먼저 확인**하고, 그리지 못하는 표면(예: 일부 툴팁·토스트)은 그 표면만 낱말 표기로 남기고 **보고에 표로 적는다**(억지로 렌더러를 크게 고치지 않는다; 작은 수정이면 허용).
5. **잭팟 줄(★ 금색)·업그레이드 면·도감·주머니·상점·보상·패 1탭/2탭·FX79 확률 볼드 줄**에서 같은 규칙. 잭팟 면 자체의 heat 은 0(현행).

## 구현 원칙
- **단일 기준 함수**(예: `displayHeatFor(face)`)를 `src/shared/v2/`에 두고 `tuning.js` 접두 보정·`migrate.js faceText`·`tools/heat_text_audit.mjs`·정적 문구 일괄 갱신 도구(멱등, 두 번 돌려도 같음)가 모두 쓴다. 합산 대상 op 는 `instant` 의 **무조건·양수 `heat`** 만(조건·선택·payout·음수·`up` 별도 계산).
- `heat_text_audit` 에 **"🔥N == face.heat + 무조건 즉시 heat op 합" 검사와 "낱말 '열기 +n' 잔존 0" 검사** 추가, `npm test` 에 재발 방지 테스트(전 면 706개+강화), `v2_content_check` 반영.
- 옛 "열기 +n" 문구 기대값이 있는 테스트·`tools/slop4/edits.json`·문서(`TERMS.md` 열기 표기 규칙·`FIXES.md`)를 갱신한다. `docs/TERMS.md` 에 규칙 1~3 을 한 줄씩 정본으로 추가.
- 슬롭 린트(`--fail-on error --baseline data/slop_baseline.json`)·`v2_content_check`·`npm test`·`smoke_sw1`·`c1`·`t1`·`fx41`·`ui_audit`·`tooltip_audit`(신규 실패만)·`codex_tip_audit`(한 번에 하나씩 `nice`). **밸런스 측정 금지**, 단 결정성 확인용으로 시드 고정 봇 10판을 전/후 돌려 **전투 결과(승패·종료 턴)가 동일**한지만 확인해 보고.
- 캡처 `out/fx82/*.png`(1280·844): 과복용·버섯 방울·껍질 방패 강화·항온기·성냥갑을 상점/보상/패 1탭·2탭/도감/주머니에서 Read 로 확인(겹침·잘림 없음, 🔥 가 낱말과 같이 한 줄에 어색하지 않음). `FIXES.md` `## FX82`에 전/후 표(22면)와 표면별 🔥 지원 표를 기록. 최종 응답 8줄 이내.
