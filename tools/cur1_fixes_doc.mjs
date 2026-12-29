// CUR1: docs/playtest/FIXES.md 에 자기 섹션을 덧붙인다(멱등).
import fs from 'node:fs';
const f = 'docs/playtest/FIXES.md';
const s = fs.readFileSync(f, 'utf8');
if (!s.includes('\n## CUR1\n')) {
  fs.appendFileSync(f, `
## CUR1
재화 이름 "별빛 조각" → "하우스 칩"(화면 라벨 "칩") — 주인님 결정 2-B(docs/DECISIONS_20261229.md). 표시 문자열만 바꿨다(식별자 \`gold\`·\`shard\`·\`icon_res_shard\`·세이브 키 불변). 치환 도구: tools/cur1_apply.mjs(멱등) · cur1_manual.mjs · cur1_kw.mjs · cur1_relic.mjs.

전수 조사표(옛 이름 "별빛 조각" 141곳 → 0):
| 구역 | 건수 | 처리 |
|---|---|---|
| data/v2/*.json(events 17 · curse_spec 12 · coins 4 · relics 4 · glossary·keywords·acts·constants·bosses) | 46 | "칩 N"·"칩이 …"로 치환. 보스 위성 "별빛 칩 탑" → "칩 탑" |
| src(상점 토스트·보상 문구·HUD 툴팁·이벤트 효과 칩·결과 통계 라벨·도감·허브·크레딧·migrate·keywords) | 약 30 | 치환. 단독 "별빛"(허브·도감 가격·결과 라벨·주석) → "칩" |
| test/·tools/ 스모크·검사 도구 | 약 35 | 기대 문자열 동기화(v1 키워드 사전을 보는 keywords.test.js 는 동결이라 옛 이름 유지) |
| docs(GDD·RULES_V2·TERMS·VOICE·CURSE_V2·API_CONTRACT_V2·CLIENT_API·UI_QUALITY_SPEC·ART_BIBLE) | 약 27 | 치환. 내역 문서(FIXES·playtest/*·PLAN_REVIEW·TEXT_DIET·SLOP_*)·v1 동결 data/*.json 은 제외 |
- 첫 등장 풀이: HUD 재화 툴팁·전투 툴팁 제목 "하우스 칩 — 상점·보상에 쓰는 재화예요", 키워드 shard 이름 "하우스 칩"(짧은 풀이 "상점·보상에 쓰는 재화", "화면에는 줄여서 칩이라고 나와요. 코인과는 달라요.").
- S25: 폐기어 "칩" 에서 재화 표기(\`하우스 칩\`·\`칩 N\`·\`칩 +N\`·\`N 칩\`·\`칩 보상\`) 를 허용하고, 코인을 칩이라 부르는 \`칩을 던진다\`·\`칩 3장\`·"별빛 조각" 은 계속 금지. 용어집 shard 항목(name "하우스 칩", forms 에 "칩 n", 금지 별칭 "별빛 조각"·"별빛"·골드). docs/TERMS.md 에 "하우스 칩 = 재화, 코인 = 전투 도구" 행.
- "칩" 충돌 판정: 보스 대사·패턴("칩 던지기"·"칩 더미"·크루피에 대사) = 하우스 서사 소품이라 유지. 코인 "보험 칩"·유물 "피의 칩" 은 이름 안 단어라 S25 면제 — 유지(남은 충돌, 아래). **개명 1건: 유물 \`REL_house_chip\` "하우스 칩" → "하우스 명찰"**(재화 이름과 글자 그대로 같아서. 효과 문구 "들고 있으면 하우스 사람이 된다"에 맞는 소지품. id·art 불변).
- 남은 충돌: 유물 "피의 칩"·코인 "보험 칩" 이 재화 "칩" 과 한 낱말(이름이라 린트 면제). 결정 필요 시 "피의 징표" 류로 개명 가능. 린트 error 1건(S24 REL_pattern_book "체력 3 회복" — 다른 작업의 미커밋 문구 수정, CUR1 무관).
- 가드 테스트: test/shared/v2/cur1_house_chip.test.js(옛 이름 0건·키워드/용어집 이름·재화 허용/코인 오용 금지·유물 개명).
- 검증: smoke_sw1 47/47 · smoke_t1 27/27 · v2_content_check 오류 0 · 슬롭 린트 error 1(위, 무관) · npm test 4334 중 실패 3→(키워드 2건 수정, 슬롭 게이트 1건=위 S24) · 캡처 out/cur1/*.png(상점·보상·이벤트·HUD 툴팁·도움말, PC 1280×720 + 터치 844×390) 확인. smoke_c1 터치(코인 탭=선택, FX41 이후 탭=정보라 낡음)·smoke_fx45 pc/scr_shop·smoke_fx41 shop_hover(FX57 이 상점 툴팁 제거) 실패는 CUR1 무관. resume_audit DIFF 2(reward_relic_taken_elite/boss, nosave) 무관.
`);
  console.log('appended');
}
