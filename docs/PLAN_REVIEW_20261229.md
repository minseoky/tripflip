# PLAN1 — 기획 수정안 대조 검토 (2026-12-29, 웹 v18 `sha-209fc8c` 기준)

- 담당: fable(PLAN1). 대상: 주인님 "TRIPFLIP 기획 수정안 및 개발 방향" 전반부(개발 방향 ~ 이벤트). 후반부는 PLAN2(`docs/PLAN_REVIEW_20261229_part2.md`).
- 방법: 읽기 전용. 근거는 **직접 연 파일:줄·데이터 ID·테스트**만 적었다(`node` 스캔 스크립트는 `/tmp/plan1/` 에만 두고 레포에는 남기지 않았다). 코드·데이터 수정 0, 커밋 0.
- 주의: 검토 중 작업 트리에 **FX46(막 전환 보스 분기)·FX47(샘플 플레이 버그)** 의 미커밋 수정이 병행되고 있었다(`git status`: `data/flavor.json`·`src/client/scenes/runmap.js`·`src/client/story.js`·`src/shared/v2/run.js`·`test/client/act_text.test.js`·`test/shared/v2/fx47_event_odds.test.js`). 그 영향을 받는 행은 "FX46 진행 중"으로 표시했다.
- 판정 기호: ✅ 구현·일치(**재구현 금지**) / 🟡 부분 / ❌ 미구현 / ⚠️ 충돌(기획안 ≠ 현재 규칙). 규모 S(반나절 이하)·M(1~2일)·L(3일 이상).
- 수치·명칭·세부 효과는 어느 행에서도 확정하지 않았다. "확정 필요" 열의 항목은 전부 **주인님 결정**이다.

## 0. 집계

| 판정 | 건수 |
|---|---|
| ✅ 구현·일치 | 43 |
| 🟡 부분 | 18 |
| ❌ 미구현 | 8 |
| ⚠️ 충돌 | 6 |
| 합계 | 75 (+ 방식 비교 행 P-음성-14 는 판정 없음) |

⚠️ 6건: P-열기-7(터짐 예외 없음 vs 유물·종족 완화) · P-코인-8(동일 코인 다수 vs 보상 3장 상한) · P-캐릭-3(무그=표준 vs 무그 특수 패시브) · P-캐릭-5(인간 주인공 vs 외계 종족 개별 서사) · P-몬스터-8(막 전환 회복 기준: 소실분 vs 최대 체력) · P-음성-10(대사 비지연 vs 컷인 입력 차단).

---

## 1. 개발 방향

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-방향-1 | 웹 = 핵심 재미 검증 | ✅ | 봇 지표 체계 `docs/BALANCE_V2.md`(BAL2~BAL10, `tools/bot/depth_audit_v2.mjs`), 사람 플레이 `docs/playtest/*`, 배포 게이트 `tools/bal_gate.sh`(BAL8) | 없음 — 방향 일치 | 재구현 금지 | — |
| P-방향-2 | Steam 이식 | ❌ | 클라이언트는 브라우저 Canvas ES 모듈(`src/client/main.js`), 계정·세이브가 서버 API(`src/server/server.js`, `src/client/api.js`, `src/client/savesync.js`). 데스크톱 래퍼·오프라인 세이브·Steam SDK 흔적 없음 | 이식 작업 전무. 다만 의존성 0·Canvas 논리 해상도·공유 로직 순수(P-방향-6)라 래퍼 이식의 장벽은 낮다 | **PORT1**(L, 종속: I18N1·AUD1): Electron/Tauri 래퍼 + 로컬 세이브 어댑터(`/api/save` 대체) + 창/전체화면·키 입력 점검 | 이식 시 계정(닉네임·비밀번호) 유지 여부, 로컬 세이브 단일 슬롯 규칙 |
| P-방향-3 | 그래픽보다 재미·깊이 | ✅ | 깊이 목표표 `docs/REDESIGN_V2.md §7.2`, 측정 `BALANCE_V2.md §BAL3·BAL7·BAL10`; 아트는 ART1 이후 코드 드로잉 폴백 허용(`docs/ART_BIBLE.md`) | 없음 | 재구현 금지 | — |
| P-방향-4 | 로직·텍스트 분리(국제화) | 🟡 | **정량(아래 §1.1)**: `src/**` 한국어 문자열 리터럴 **3,153개 / 238파일 중 144파일**, `data/v2/*.json` 한국어 문자열 5,182개 → 데이터 비율 62.2%. 국제화 장애물(§1.2): `faceText`(`src/shared/v2/migrate.js:235`)가 연산 → 한국어 문장 생성, `TERM`·`SOURCE_TERM`(`src/shared/v2/terms.js:5-30`), `STATUS_NAME`·`intentLabel`(`src/shared/v2/battle.js:938-992`), `CURSE_CHIPS`(`src/shared/v2/constants.js:58`), `species_passives.js:1-30`(수정자 → 문장), **`src/client/gfx/facetone.js:51·77·94·139` 가 한국어 면 문구를 정규식으로 되읽어 색·문장 생성**, `josa.js:14-22`(호출 7곳), 24자 규칙 `FACE_LINE_MAX`(`migrate.js:224`, 테스트 `test/shared/v2/coin_pool.test.js:78`) | 텍스트가 코드에 38% 박혀 있고, 생성·파싱 양방향 모두 한국어 전제. `src/shared/v2/content.js`(137)·`dsl.js`(40)·`run.js`(17) 는 대부분 로더 검증 오류문(개발자용)이라 우선순위 낮음 | **I18N1**(L): ① 클라이언트 문자열 테이블 추출(scenes 724·battle 521·explain 216 순) ② `faceText`·`intentLabel`·`species_passives` 를 로캘별 템플릿으로 ③ `facetone.js` 를 면 **데이터(세그먼트 `faceText` 반환값)** 기준으로 바꿔 정규식 파싱 제거 ④ `josa` 를 로캘 훅으로 ⑤ 24자 규칙을 로캘별 폭 규칙으로. 선행 **I18N0**(S): 문자열 인벤토리 문서화(이 표 §1.1 확장) | 대상 언어(영어 우선?), 용어집(`glossary.json`) 다국어 구조, 린트(S39~S41·슬롭 규칙)의 다국어 적용 범위 |
| P-방향-5 | 콘텐츠 데이터 기반 | ✅ | 코인·유물·적·보스·이벤트·종족·소모품·업적·키워드 전부 `data/v2/*.json` + 효과 DSL(`src/shared/v2/dsl.js`), 튜닝 `data/v2/tuning.json`(패치·heatPunish·faceHeatRule), 스펙 재생성 도구(coin_pool_spec·curse_spec·job_spec) | 예외 셋: 키워드 용어 목록 내장 사본 `src/shared/v2/keywords.js:5-20`(`data/v2/keywords.json` 과 테스트로 동기), 종족 패시브 설명 생성 코드(`species_passives.js`), 해설 카드 본문 `src/client/explain/concepts*.js` | 재구현 금지. I18N1 에서 예외 셋을 데이터로 이동 | — |
| P-방향-6 | 언어·플랫폼 비종속 | 🟡 | **플랫폼**: `src/shared/**` 전체에서 `document/window/navigator/localStorage/requestAnimationFrame/AudioContext/fetch/setTimeout` 참조 **0건**(스캔 §1.1), 결정론 시드 RNG(`src/shared/rng.js`). **언어**: `src/shared/v2` 한국어 리터럴 626개(keywords 213·migrate 172·content 137·dsl 40·battle 25·run 17·terms 16) | 논리 계층은 DOM 비종속 ✓, 언어 종속 ✗(P-방향-4) | I18N1 에 포함 | — |

### 1.1 코드 내 한국어 문자열 정량(2026-12-29 스캔, 주석 제외, 리터럴 단위)

| 영역 | 파일 | 한국어 포함 파일 | 리터럴 수 | 성격 |
|---|---|---|---|---|
| `src/client/scenes` | 31 | 28 | 724 | 화면 문구(상점 63·주머니 61·로그인 69·설정 47·결과·보상…) |
| `src/shared/v2` | 13 | 9 | 626 | keywords 213(용어 목록) · migrate 172(`faceText` 생성) · content 137(검증 오류) · dsl 40(검증) · battle 25(의도 라벨·상태 이름) · run 17 · terms 16 |
| `src/client/battle`(v1+v2) | 44 | 29 | 521 | 툴팁·HUD·해설(`v2/model.js` 75·`res_tips` 48·`tips` 46) |
| `src/client/explain` | 9 | 5 | 216 | 해설 카드 본문(`concepts.js` 190 은 v1) |
| `src/client/runscreens` | 10 | 8 | 154 | 노드 설명·보상 결과 문구 |
| `src/client/gfx` | 20 | 9 | 140 | `facetone.js` 44(면 문구 파싱)·`coinfaces.js` 32 |
| `src/shared/content.js`(v1) | 1 | 1 | 117 | 검증 오류 |
| 기타(meta 103·keywords 100·tutorial 88·main 40·species_passives 39·server 32…) | — | — | 575 | |
| **합계** | 238 | 144 | **3,153** | |
| `data/v2/*.json` | 22 | — | **5,182** | coin_pool_spec 1,160·coins 990·curse_spec 556·job_spec 489·glossary 360·enemies 328·events 312·relics 242 … |

### 1.2 국제화 장애물 목록(파일:줄)
1. `src/shared/v2/migrate.js:235 faceText` — 연산(op) 배열을 한국어 세그먼트로 조립(`:160 effectSegs`, `:182 열기 +n`, `:185 직전 코인 복제`). 데이터 `text` 정본도 이 함수 출력(`faceTextPlain :278`).
2. `src/shared/v2/terms.js:5-30` — 용어 상수(판·손·직전 코인…)가 엔진 문구에 직접 삽입.
3. `src/shared/v2/battle.js:938 STATUS_NAME`, `:972-992 intentLabel` — 적 의도 문구를 엔진이 생성.
4. `src/shared/v2/constants.js:58 CURSE_CHIPS` — 저주 시점 칩 문구.
5. `src/client/gfx/facetone.js:23 toneMap·:51 parseFaceText·:77 splitFace·:94(연속 문구 정규식)·:139 faceSentence` — **한국어 문구를 파싱해 의미를 복원**(역방향 종속).
6. `src/client/josa.js:14 josa·:22 josaQ` — 받침 기반 조사. 호출: `strat.js:75`, `scenes/battle_v2.js:490`, `scenes/pouchview.js:297`, `scenes/reward.js:266`, `scenes/shop.js:182`, `scenes/relicview.js:105`, `runscreens/model.js:276`.
7. `src/client/species_passives.js:8-30` — 수정자 → 한국어 문장 생성(종족 선택 화면).
8. 24자 규칙: `migrate.js:224 FACE_LINE_MAX`, `:243-244`(초과 시 "모든 적 "→"전체 "), 경고 `:481 TEXT_LONG`, 테스트 `coin_pool.test.js:70·78`, `status_text_consistency.test.js:107`.
9. 글자 폭 측정은 폰트 기반(`src/client/text.js:59 charWidth·:83 measureText`)이라 언어 비종속 ✓ — 단 `setNoBreakWords`(`:106`)가 한국어 금칙 처리.
10. 린트·용어집(`data/v2/glossary.json`, `docs/SLOP_RULES.md` S01~S41)이 한국어 전용.

---

## 2. 핵심 재미·디자인

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-재미-1 | 전략적 판단 개입 | 🟡 | `BALANCE_V2.md §BAL3 §1`: 정책 격차 a→c0 53.3%p ✔ · c0→c 8.3 ✘(목표 ≥15) · c→d 13.3 ✘(≥15); BAL7 §2: 중위험(M)·고위험(R) 정책이 안전(S)보다 +9.5/+8.4%p | 판단이 보상받는 구조는 있으나 "한 줄 규칙 → 휴리스틱" 격차가 목표 미달(원인 분석 `BALANCE_V2 §5-1`: 정책 c0 정의 문제 포함) | **BAL11**(M, 봇): BAL2 §6-1·4 추천(정책 c0 재정의·d 가치 함수에 열기 반영) 뒤 재측정 | 격차 목표 15%p 유지 여부 |
| P-재미-2 | 운 일변도 지양 | ✅ | 무작위 정책 a 클리어 0.0%·막1 16.9% vs d 36~40%(`BALANCE_V2 §BAL3 §1`, §BAL10 기준선 40.6%) | 없음(막1 a 16.9% 는 목표 ≤10 미달이나 "운만으로 런 클리어" 는 0) | 재구현 금지 | — |
| P-재미-3 | 위험·정산 시점 판단 | ✅ | 정산은 언제나 가능(`src/shared/v2/battle.js` `cashout`, `RULES_V2.md §2 행동`), 토스마다 터짐 판정 `battle.js:1351-1360`, 게이지 "이 열기에서 터짐 n%" `src/client/battle/v2/hud.js:78`; BAL7 §2 정산 열기 분포 | 없음 | 재구현 금지 | — |
| P-재미-4 | 앞면=좋음·뒷면=나쁨 고정 지양 | ✅ | 눌 `headsBonus −20`·`tailsBonus 3`(`data/v2/species.json:302-346`, `tuning.json` 패치), 전략 태그 `tails` 코인 28장(주 태그 13), `NUL_shade_blade` 앞 2/뒤 8; 완성형 "뒷면 전문" 덱 d 65.6%(`BALANCE_V2 §BAL10`) | 없음 | 재구현 금지 | — |
| P-재미-5 | 저위험·고위험 빌드 모두 성립 | 🟡 | BAL7 채택(v2c): S(열기≤3) 13.3% · M(≤5) 22.8 · R(≤7) 21.7 · d 36.1; **열기 7+ 토스 기대값 −9.9(터짐 36%)**, d 정산 열기 7+ 비율 3%(`BALANCE_V2 §BAL7 §2`) | 저위험은 "막히게" 의도된 압력 ✓, 고위험(열기 7+)은 최적 정책도 회피 → 고위험 빌드 미성립. 정산 열기 목표 5~7 vs 실측 3.4 | **BAL11** 과 함께 결정: BAL7 §3-1 의 구조 선택지(① `HEAT_DECAY_FLAT` 3→2 ② 고열기 정산 보너스 신설 ③ 안전 정산 시 적 AI 응징) — 엔진 변경 | 셋 중 어느 구조로 갈지(수치 확정 금지). 추천은 §마무리 |
| P-재미-6 | 특정 빌드·코인이 정답이 되는 것 방지 | 🟡 | BAL10: 완성형 덱 6~8개가 기준선 +12%p 상한 초과(복제 열기 78.9 · 복제 군단 70.0 · 뽑기 순환 66.7 · 뒷면 65.6 · 잭팟 62.2), 패치는 `UNC_duplicator` heads 50→40 한 줄(`BALANCE_V2 §BAL10`) | 원인이 코인 한 장이 아니라 20장 시너지(통째 제거 −8~−15%p) | **BAL12**(M): BAL10 결정 (a) 시너지 코인 일괄 하향 + 막 체력 재보정 / (b) 기준을 "아키타입 평균 ±12%p" 로 변경 | (a)/(b) 선택 |
| P-재미-7 | 규칙을 바꾸는 효과 활용 정도 | ✅ | 코인 186종 중 메커니즘 연산(flip·clone·draw·heat·cool·if·repeat·vanishCoin·addCoin·apply·scale·choose) 보유: 일반 73/92(79%) · 고급 48/51(94%) · 희귀 18/22(82%) · 저주 12/18; 기본 면 연산 빈도 damage 131·apply 117·block 96·draw 64·cool 31·clone 25·flip 23·if 23(`data/v2/coins.json` 스캔) | 비율은 높음. 등급 경향은 P-코인-4 | 재구현 금지 | — |
| P-재미-8 | 시너지(코인·유물·캐릭터 규칙) | ✅ | 아키타입 덱 12개 전부 시작 주머니 +10%p 이상(`BALANCE_V2 §BAL3 §2`, 저주 제외), 유물 트리거 조건 `streak`·`tag`·`heat`(`relics.json`), 종족 트리거(`species.json:184·263·346·428`), 전략 태그 보정(`src/shared/v2/jobbias.js`) | 저주 아키타입만 미달(BAL9 −12.3%p) — PLAN2/BAL 영역 | 재구현 금지 | — |
| P-재미-9 | 실패 이유 이해(운 vs 판단 구분) | 🟡 | `src/client/scenes/result_cause.js:6-17` 은 그리기 전용; 분류는 `src/client/battle/v2/turnlog.js:51-66 defeatCause`(4종: 적 행동·터짐·상태 피해·체력 바닥) + `:69-74 defeatTip`(3종). 표시 `scenes/result.js:199·215·324`. 테스트 `test/client/turnlog.test.js` 만 | **확률적 실패(낮은 %에서 터짐·뒷면 연속)와 판단 실패(높은 열기에서 정산 안 함·방어 0) 구분 없음** — 터짐 확률·열기·정산 시점을 읽지 않는다 | **RES1**(M): 턴 로그의 `bustCheck` 확률·정산 열기·의도 대비 방어를 읽어 "운이 나빴어요(터짐 12%)" / "판단(열기 7에서 한 번 더)" 두 축 표시 + 테스트 | 두 축의 문구·판정 임계(예: 터짐 확률 몇 % 이하를 '불운'으로) |

---

## 3. 열기·터짐

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-열기-1 | 정산 후 열기 일부 유지(RULE1 이월 −3) | ✅ | `src/shared/v2/constants.js:10` `HEAT_CARRY_MODE:'flat', HEAT_DECAY_FLAT:3`, 공식 `src/shared/v2/toss.js:75-79`, 적용 `battle.js:1588`, 테스트 `test/shared/v2/heat_carry.test.js`, 문서 `RULES_V2.md §1` | 없음. 다만 BAL8·BAL7 모두 "`HEAT_DECAY_FLAT` 를 바꾸면 재보정"을 보류 중 | 재구현 금지 | 감소량 3 유지 / 4(RULE1 ②·BAL8 ②) / 2(BAL7 ①) — 주인님 결정 |
| P-열기-2 | 터짐 확률 재조정 | ✅ | `data/v2/tuning.json:7-19` `BUST_PCT [0,2,5,10,16,26,38,52,66,82,95]`(기본 `constants.js:11` 를 `tuning.js:24` 가 덮음), BAL7 v2c 채택 근거 | 조정 자체는 됨. 추가 재조정은 BAL11 | 재구현 금지 | 표 수치는 BAL11 결과로 — 확정 금지 |
| P-열기-3 | 터짐 확률 비선형 가속 | ✅ | 표 증분 2·3·5·6·10·12·14·14·16·13 — 순수 룩업 배열(`toss.js:57` `K.BUST_PCT[clamp(heat−safeHeat)]`), 수식 없음 | 열기 7~10 구간은 증분이 평탄(14·14·16·13) → "가속" 이 상단에서 멈춤. 기획이 상단 가속을 뜻하면 표만 바꾸면 됨(엔진 변경 불필요) | 없음(수치 작업은 BAL11) | 상단 가속 여부 |
| P-열기-4 | 정산 배수 비선형 | ✅ | `tuning.json:20-32` `MULT_PCT [100,110,120,140,175,210,245,270,290,310,330]`, 룩업 `toss.js:67` | 증분 10·10·20·35·35·35·25·20·20·20 — 중간(4~6) 가속, 상단 둔화. 기획 "비선형 증가" 의 모양이 상단 가속이면 현재와 반대 | 없음(BAL11) | 상단 가속 여부(터짐 표와 짝) |
| P-열기-5 | 두 곡선 동시 설계 | ✅ | BAL7 가 ①터짐 완화 ②배수 상향 ③막 체력을 한 라운드에서 동시 채택(`BALANCE_V2 §BAL7 §2 조정`) | 없음 | 재구현 금지(참조) | — |
| P-열기-6 | 고열기 딜레마 | 🟡 | BAL7 §2: 열기 0~3 순이득 +7.4, 4~6 +4.9, **7+ −9.9** → 고열기는 딜레마가 아니라 손해 | 수치만으로는 못 맞춘다는 결론(BAL7 §3-1) | **BAL11**(P-재미-5 와 동일) | 구조 선택지 ①②③ |
| P-열기-7 | 터짐 시 해당 턴 누적 효과 전부 상실·**예외 없음** | ⚠️ | 기본 절차는 판 전부 버림(`battle.js:1398-1407 clearTable 'bust'`). 예외: `REL_insurance` **cancelBust**(`data/v2/relics.json:190-212`, 터짐 무효·판 유지), `REL_curse_bond` **keepTable**(`:1574-1599`, 절반 정산), `REL_time_loop` **rewindTurn**(`:1038-1051`), 무그 `bustDamagePct 0`·`safeHeat 1`(`species.json:111-113`), `REL_greed_engine` safeHeat +2(`:899`), `REL_chill_stone`·`REL_fever_dial` safeHeat +1, `REL_monks_calm` heatCap 4(`:913`), 이벤트 `EV_zen_garden` safeHeat +1(`events.json:618-627`); 소모품·코인에는 없음 | **기획안**: 터짐 = 누적 효과 전부 상실, 기본 규칙에 예외 없음 / **현재**: 기본 규칙은 같으나 유물 2종(무효·절반)·되감기 1종이 상실을 피하고, 종족·유물 5종이 확률·자해를 낮춘다 | **HEAT-EXC1**(S~M, 데이터): 결정에 따라 `cancelBust`·`keepTable` 유물을 "자해 경감·열기 보존" 등 상실 유지형으로 재설계(엔진 op 는 남김), BAL5 재측정 | "예외 없음" 이 (A) 기본 규칙만 (B) 유물·종족 완화까지 금지 중 어느 쪽인지. 무그 자해 0 유지 여부 |

---

## 4. 확률

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-확률-1 | 표시 확률 = 실제 확률(앞면%·터짐%·이벤트%·잭팟%) | ✅ | **코인 면**: `tossOdds`(`battle.js:2065-2099`)가 실제 토스와 같은 `tossChances`(`:1153-1160`, `actToss :1168` 사용)로 pH·pJ 산출, 면별 실제 `actToss` 드라이런(`dryToss :2051-2059`); **터짐**: 판정 `bustChance`(`toss.js:57`) 를 게이지 `heatView`(`battle.js:2107`)·막대·배지가 공유; **몬테카를로 테스트** `test/shared/v2/odds.test.js:151`(N=20,000, 면 ±1.5%p·잭팟 ±0.5%p·터짐 ±1.5%p); **이벤트**: 표시 `src/shared/events.js:70` `chance.p`, 판정 `:495-497` `roll < round(p×100)` 동일 숫자, 라벨 일치 테스트 `test/shared/v2/event_text_consistency.test.js:48-58`; **잭팟**: 막대 `src/client/battle/v2/oddsbar.js:61` 가 `od.odds.J` | 소소: 손 코인 툴팁의 앞면 % 는 무조건부 `round((100−pJ)·pH/100)`(`gfx/coinfaces.js:105`)인데 상태 줄 "앞면 60%→70%"(`battle/v2/tips.js:56`)는 조건부 pH — 같은 화면에 두 기준이 공존. 설정 "확률 표시" 끄면 숨김(`scenes/settings.js:69`) | 재구현 금지. **ODDS-UI1**(S): 두 표기 기준 통일(한 줄 설명) | 통일 기준(잭팟 포함/제외) |
| P-확률-2 | 비표시 확률 보정 허용(보상 등장·다양성) | ✅ | 태그 보정 배율 `m ∈ [0.85, 1.35]`(`src/shared/v2/jobbias.js:62`, 상수 `constants.js:48-51`), 희귀도 추첨 불변(`RULES_V2.md §D4`); 플레이어에게는 숫자 없이 마크만 — `src/client/strat.js:24` "내 주머니 방향이에요. 조금 더 자주 나와요"(`gfx/coins.js:261`, `scenes/reward.js:88`, `shop.js:358`); 조우 다양성 ENC1 비표시(`RULES_V2 §FX28`) | 없음 — 정성 표시(마크)와 실제 방향이 일치(`markThreshold 1.15`) | 재구현 금지 | — |

---

## 5. 전투 정보·예측

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-예측-1 | 정산 미리보기 | ✅ | `cashoutPreview`(`battle.js:1970-2048`), 클라 `src/client/battle/v2/session.js:192`, 판 코인 아래 "지금 정산하면"(`RULES_V2 §FX18`), 합계 호버 `battle/v2/model.js:193` | 없음 | 재구현 금지 | — |
| P-예측-2 | 앞·뒷면 예상 결과 | ✅ | 던지기 직전 막대 `oddsbar.js:54-72` "앞 n% 효과 🔥→h (p%) │ 뒤 … │ 잭팟 n%" | 없음 | 재구현 금지 | — |
| P-예측-3 | 예상 피해·방어·열기·터짐% | ✅ | 막대(위) + 손 코인 배지 `battle/v2/bustbadge.js:1-12`("이 코인을 던지면 터질 확률 N%") + 게이지 `hud.js:78` | 없음 | 재구현 금지 | — |
| P-예측-4 | 미리보기 = 실제 동일 로직 | ✅ | `dryToss` 가 실제 `actToss` 실행(`battle.js:2051-2059`), 정산 미리보기 속성 테스트 "무작위 상태 1,000개: 합계 == 실제" `test/shared/v2/intent_accuracy.test.js:164-207`, 100건판 `cashout.test.js:201`; 예고 = 실제 행동 규칙 `RULES_V2 §FX28` | 없음 | 재구현 금지 | — |
| P-예측-5 | 몬스터 복합 행동의 전 효과 표시 | ✅ | `intentParts`(`battle.js:1072-1096`) 가 공격·방어·회복·소환·저주·상태를 전부 나열, 클라 칩 `battle/v2/stage.js:153-173`(부분마다 아이콘+숫자), 툴팁 `battle/v2/tips.js:144-148` 한 줄씩 | 복합일 때 **단어는 생략**(`stage.js:159 solo`), 아이콘+숫자만. 숨김 행동은 `?`(`battle.js:1033-1036`) | 재구현 금지(단어 생략은 과밀 방지 의도) | — |
| P-예측-6 | UI 과밀 방지 | 🟡 | 위계·툴팁 2단·한 덩어리 배치(FX26·FX34·FX41, `briefs/`), 막대 compact 모드(`oddsbar.js:51`), 툴팁 글자 설정(`settings.js:71`) | 보스 대사 컷인이 화면 중앙 420×78 패널(`battle/overlay.js:211-222`)로 전장을 덮고 입력을 막는다(`battle/v2/session.js:210`) — 대사·음성 도입(§8) 시 과밀 위험 | §8 **VOICE1** 에 "말풍선/자막 띠" 설계 포함 | 대사 표시 위치(적 머리 위 말풍선 vs 하단 자막) |

---

## 6. 코인

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-코인-1 | 앞·뒷면 독립 강화 | ✅ | `src/shared/pouch.js:55-66 upgradeFace(…, face)`(H/T 검사·면별 `up[face]`), 런 액션 `src/shared/v2/run.js:612-633 restUpgrade`·`:696-710 buyUpgrade`, 클라 면 선택 `scenes/rest.js:96`·`scenes/shop.js:133`; v2 휴식에 합성 없음(`rest.js:64-67`) | 없음 | 재구현 금지 | — |
| P-코인-2 | 강화가 수치 증가에 국한되지 않음 | 🟡 | `data/v2/coins.json` 강화 보유 168장 중 **연산 구조 변경 14장(8.3%)**(예 `MOG_chill_spore` T 식히기 1 → 식히기 2·뽑기 1, `NUL_shadow_mirror` T 직전 코인 → 코인 하나 뒤집기, `COM_laser_lollipop` T 없음 → 🔥1 피해 2), 열기 변경 32장(전부 상승), 합 45장(26.8%); 순수 수치 123장(73.2%) | 4장 중 3장이 숫자만 커진다 | **COIN-UP1**(M, 데이터+spec 재생성 `tools/f?/gen` 패턴): 강화면에 효과 변화 추가 — 대상·비율은 결정 후 | 목표 비율, 대상 등급(희귀부터?), 열기 상승을 "변화"로 칠지 |
| P-코인-3 | 등급 평균 강도 경향·희귀 ≠ 항상 우월 | 🟡 | 거친 EV `docs/COIN_POOL_V2.md:601-612`(기본 2.83 · 일반 3.64~3.75 · 고급 4.78~4.85 · 희귀 6.63~7.57, "`:20` BAL3 가 봇으로 다시 잰다"), 봇 측정은 코인 단위만(`BALANCE_V2 §BAL3 §3` 불사조 +13.4%p 등) — 등급별 측정 없음 | 경향은 설계상 존재, "희귀가 항상 우월하지 않다" 는 검증 자료 없음 | **BAL-RAR1**(S, 측정): `--extra` 대조를 등급별 표본으로 집계 | 등급별 허용 격차 |
| P-코인-4 | 높은 등급일수록 메커니즘 변경 효과 | 🟡 | 메커니즘 연산 보유율 일반 79% · 고급 **94%** · 희귀 **82%**(P-재미-7 스캔) | 희귀가 고급보다 낮음(희귀 22장 중 4장이 순수 수치형) | **COIN-RAR1**(S, 데이터): 희귀 순수 수치형 4장 검토 | 바꿀 코인·효과(명칭·수치 확정 금지) |
| P-코인-5 | 공용 + 종족 전용 유지 | ✅ | 공용 81(+기본 3·저주 18) / 전용 글림 15·무그 14·카라파스 14·지지 13·눌 14·에코 14, 풀 규칙 `src/shared/v2/content.js:806-807` | 없음 | 재구현 금지 | — |
| P-코인-6 | 주머니 크기 무제한 | ✅ | 상한 없음: `pouch.js:34-46 addCoin` 검사 없음, `src/shared`·`src/client` 에 `POUCH_MAX`·`pouchMax`·`MAX_POUCH` 0건(전투 상한은 `HAND_MAX 10`·`TABLE_MAX 10` 뿐). 하한도 없음: `pouch.js:48-53 removeCoin`·`run.js:663-694 buyRemove`(제거 1회/상점, 가격 60+20n `constants.json:86-87`) | 하한 0장까지 가능(빈 더미는 `battle.js:592-594 drawStop`). 이벤트 몇 개만 `pouchSize ≥ 6/8` 선택 조건(`events.json:15·112·406·578·885`) | 재구현 금지 | 하한(최소 장수)을 둘지 |
| P-코인-7 | 압축 빌드·다수 빌드 둘 다 성립 | 🟡 | 업적 `ACH_tiny_pouch`(≤8장)·`ACH_big_pouch`(≥30장) 존재(`data/v2/achievements.json:280·289`), 결과 통계 `pouchSize`(`run.js:139`); BAL 측정은 전부 20장 완성형 덱 | 압축/다수 승률 측정 없음 | **BAL-POUCH1**(S, 측정): `--deck` 으로 10장·35장 덱 대조 | 성립 기준(승률 차 허용폭) |
| P-코인-8 | 동일 코인 여러 개 허용 | ⚠️ | 허용 자체는 됨(주머니 중복 제한 없음). **보상·이벤트 선택지는 같은 ID 3장이면 제외**: `src/shared/events.js:184` `countById(run.pouch, id) < 3`(하드코딩, `constants.json:126 POUCH_DUPLICATE_LIMIT 3` 은 **미참조**), 팁 `data/flavor.json:105`; 상점 진열은 이 필터 없음(`run.js:332`) | **기획안**: 동일 코인 여러 개 허용(상한 언급 없음) / **현재**: 4장째부터 보상에서 안 나오고 상점에서만 가능 — 규칙이 경로마다 다름 | **DUP1**(S): 상수 `POUCH_DUPLICATE_LIMIT` 를 실제로 연결하고 보상·상점 한 규칙으로, 팁 문구 동기 | 상한 유지(3)/상향/삭제 |
| P-코인-9 | 전략 태그 유지·태그 비율 보상 보정·완전 고착 방지 | ✅ | 전략 태그 9종 `constants.js:47`, 코인마다 주 1 + 보조 ≤1(`strat` 1개 81장·2개 105장·3개 0), 배율 clamp `jobbias.js:62`(0.85~1.35), 자유 슬롯·지배 태그 규칙 `constants.js:48-51`(`freeSlot`·`dominantShare 0.4`), BAL6 S4 비지배 포함 1.000 | `tags`(유형 칩 strike/guard/trick/combo/curse)는 1~3개로 별개 필드 — 혼동 주의 | 재구현 금지 | — |
| P-코인-10 | 가중치는 플레이테스트로 조정 | 🟡 | 값 `tuning.json:98-113`(A 1·LOW 0.85·HIGH 1.35…), 검증은 봇 ON/OFF 대조(`BALANCE_V2 §BAL6`), 조정 순서 `docs/JOB_COINS_V2.md §7` | 사람 플레이테스트 기록 없음 | 주인님 플레이 후 `JOB_COINS_V2 §7` 순서로 | — |

---

## 7. 캐릭터

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-캐릭-1 | 고유 패시브 | ✅ | `data/v2/species.json`: 글림 `headsBonus 10`(:44)·무그 `safeHeat 1, bustDamagePct 0`(:111-113)·카라파스 `keepBlockPct`+전투 시작 가시(:184)·지지 `drawPerTurn 1`+연속 3 뽑기(:263)·눌 `headsBonus −20, tailsBonus`+뒷면 식히기(:346)·에코 첫 앞면 복제+복제 시 축복(:428); 튜닝 패치 `tuning.json:51-96` | 없음 | 재구현 금지 | — |
| P-캐릭-2 | 시작 체력·주머니 이외의 차이(전투 규칙 변경형) | ✅ | 6/6 종족이 수정자 또는 트리거 보유(위), 시작 주머니는 전부 잽 2·방패 2·전용 6 | 없음 | 재구현 금지 | — |
| P-캐릭-3 | **무그 = 표준 캐릭터** | ⚠️ | 무그는 기본값과 다른 수정자 둘(`safeHeat 1`·`bustDamagePct 0`, 기본 `constants.js:119 safeHeat 0`·`:122 bustDamagePct 100`), 체력 52(`tuning.json`), 설명 "터져도 아프지 않고, 덜 터진다"(`species.json:118`); 수정자·트리거가 전혀 없는 종족은 없음 | **기획안**: 무그가 표준 규칙 캐릭터 / **현재**: 무그는 터짐 규칙을 바꾸는 특수형(가장 "표준"에 가까운 종족도 없음) | **SPEC-MOOG1**(M): 결정에 따라 무그 수정자 제거(표준) + 시작 유물·체력 재보정(BAL 재측정, `experiment.mjs`), 설명·튜토리얼 문구 갱신 | "표준"의 뜻(A 수정자 0 / B 첫 런 기본 종족일 뿐 패시브 유지 / C 다른 종족을 표준으로). 무그 터짐 자해 0 유지 여부(P-열기-7 연동) |
| P-캐릭-4 | **스토리 모드 첫 런 무그 고정·이후 해금** | ❌ | 스토리 모드 없음(`src/client/story.js:1` 는 컷신 선택 모듈). 종족 선택 기본 커서 0 = 글림(`scenes/speciesselect.js:45`), 글림·무그·카라파스·지지 처음부터, 눌 `ACH_act3`·에코 `ACH_house_down`(`species.json:361·453`, `src/shared/unlocks.js:31`); 튜토리얼 종족 글림(`src/client/tutorial/v2/scenario.js:6`) | 첫 런 고정·순차 해금 흐름 부재 | **STORY1**(M): `species.json unlock` 데이터로 해금 조건 확장(이미 `unlock.ach` 구조 있음) + 첫 런 종족 고정 + 선택 화면 잠금 표시 재사용(`speciesselect.js:20-27 unlockHint`) + 튜토리얼 종족 무그로 전환(P-캐릭-3 결정 뒤) | 해금 순서·조건(승리? 막 도달? 업적?), 기존 세이브(이미 해금된 계정) 처리, 일일 도전 종족 고정과의 관계 |
| P-캐릭-5 | 서로 다른 몬스터 형태 = 같은 인간 주인공 | ⚠️ | 인트로는 무명 "나"(`data/flavor.json:202-207` "트립 캔디는 한 알만…"), 기획서는 "작은 외계 도박꾼"(`docs/GDD.md:41`), 종족은 별개 인물로 서술(`species.json:6` "별눈 외계인", `data/lore.json` "카라파스의 갑각에는…", "에코는 원래 둘이었다", `flavor.json deathLines.bySpecies`); "인간"·"변신" 서술 0건 | **기획안**: 한 인간 주인공이 다른 몬스터 형태를 취함 / **현재**: 여섯 외계 종족이 각자 다른 인물 | **LORE1**(L, 텍스트): 세계관 문구 재작성(인트로·종족 소개·lore·사망/승리 대사·GDD §2) + 린트 통과 | 세계관 확정 문구(인간인가, 왜 형태가 바뀌나), 종족 이름 유지 여부 |

---

## 8. 몬스터·보스

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-몬스터-1 | 일반 몬스터 고정 패턴 학습 가능 | 🟡 | 데이터 `data/v2/enemies.json`: 일반 32 중 sequence 28·weighted 3·reactive 1, 정예 13 중 sequence 10·reactive 3(`src/shared/enemyai.js:20` 루프). **튜닝 `heatPunish`**(`tuning.json:39`, `src/shared/v2/tuning.js:76-87`)가 일반·정예 41/45 를 reactive 로 감싸 "열기 ≥4 → 최강 공격 ×130%" | 고정 루프는 유지되나 반응 규칙이 화면에 설명되지 않음(BAL2 §6-6 미해결) → 플레이어가 패턴을 "배울" 단서 부족 | **INT-HP1**(S): 적 툴팁·도감 패턴 힌트에 응징 규칙 한 줄 | heatPunish 유지 여부·문구 |
| P-몬스터-2 | 보스 고정 + 동적 패턴 혼합 | ✅ | `data/v2/bosses.json`: 7보스 모두 단계별 sequence, 반응 규칙은 주교 404 `playerHeat ≥ 5`(`:585`)·하우스 `lastTurnBusts`·`playerBlessed`(`:991`); 파티 보스 2(신기루·성가대) | 보스별로 보면 반응형은 2/7 | 재구현 금지 | 반응 규칙을 더 넣을 보스 |
| P-몬스터-3 | 체력 구간·진행에 따른 페이즈 | 🟡 | 체력 임계 `hpPct ≤ 50`(하우스 50/18 3단계), `advancePhase`(`enemyai.js:57-74`, `battle.js:1106-1127`), 전환 턴 행동 건너뜀 `phaseSkip`(`RULES_V2 §FX28`) | **턴 진행(경과 턴) 기반 페이즈 없음** — 체력 기반만 | 필요 시 **PHASE-T1**(S, 엔진 조건 `turn` 은 이미 조건 변수에 있음) | 진행 기반 페이즈를 둘 보스 |
| P-몬스터-4 | 현재 막의 보스를 막 시작 때부터 표시 | ✅ | 보스는 지도 생성 시 확정 `src/shared/runmap.js:192-197`(`map.bossId`), 지도 왼쪽 패널 "이 막의 보스" `src/client/scenes/runmap.js:264-279`(매 프레임 `:386`), 막 소개 보스별 한 줄 `:320 actIntroLines(…{bossId})`(**FX46 진행 중, 미커밋**), 가드 테스트 `test/client/act_text.test.js`(미커밋) | FX46 커밋 뒤 재확인만 | 재구현 금지 | — |
| P-몬스터-5 | 상세 패턴 비공개 | ✅ | 지도 패널은 이름·초상·체력·분위기만(`runmap.js:264-279`), 도감은 산문 "패턴 힌트"(`scenes/codex.js:204-205`, `bosses.json:15 mechanic`) — 행동 목록 없음 | 없음 | 재구현 금지 | — |
| P-몬스터-6 | 발견한 보스 도감 | ✅ | 도감 '적' 탭에 보스 포함(`src/shared/v2/content.js:712 listEnemies`), 미발견 `???`(`codex.js:166-168`), 발견 기록 `battleStarted`(`src/client/runscreens/flow.js:51`, `src/shared/save.js:62·338-342`) | 가능성(미검증): 파티 보스 구성원(`_l/_r`, `_sop/_alto/_bass`)은 `encounter=[bossId]` 라 개별 발견 안 될 수 있음 | **CODEX-P1**(S): 파티 구성원 발견 처리 확인·테스트 | — |
| P-몬스터-7 | 일반·보스 구분(연출·규칙·난이도) | ✅ | 등장 오버레이 `battle/session.js:94-103`·`overlay.js:175`, BGM `battle/geom.js:51`(`bgm_boss`/`bgm_house`), 단계 연출 `battle/director.js:790-809`, 오라·이름색 `battle/v2/stage.js:120·194`, 강조 등급 `battle/v2/emphasis.js:42·68`; 체력 배율 `BOSS_HP_PCT 64`·막별 `actHpPct`(`tuning.json`) | 없음 | 재구현 금지 | — |
| P-몬스터-8 | 막 이동 시 **소실된 최대 체력의 일부** 회복 | ⚠️ | `src/shared/v2/run.js:598` `addHp(st, floor((r.maxHp × ACT_HEAL_PCT + 99)/100))`, `ACT_HEAL_PCT 25`(`data/v2/constants.json:85`, `constants.js:19`), `addHp` 상한 `src/shared/events.js:141-147` | **기획안**: 소실분(최대 − 현재)의 일부 / **현재**: 최대 체력의 25%(올림)를 현재 체력에 더하고 최대에서 자름 — 거의 만피면 회복이 낭비되고, 빈사면 기획안보다 적게 회복 | **ACTHEAL1**(S, 엔진 한 줄 + 상수명 + `test/shared/v2/run*.test` + 문구 "25% 회복" 전수(`grep ACT_HEAL\|25%`) + `RULES_V2` 갱신) | 기준(소실분 vs 최대)·비율 — 수치 확정 금지, 추후 조정 |

---

## 9. 몬스터 대사·음성

현재 오디오 기반(조사 요약): SFX 전부 WebAudio **합성**(`src/client/sfx_defs.js:1-3` 스펙 → `sfx_render.js:9 renderSfx` → `audio.js:100-113` 버퍼 캐시), 오디오 샘플 파일 0개(`assets/` 에 이미지만, `out/k4/*.wav` 는 오프라인 렌더), BGM 절차 생성 10곡(`bgm_tracks/index.js`, 워커 렌더 `bgm_worker.js`), 믹서 `audio.js:79-88`(압축기 → `bgmBus`·`sfxBus`), 볼륨 키 `{bgm 0.6, sfx 0.8, mute}`(`audio.js:29`, `src/shared/save.js:29`), 설정 화면 항목 `scenes/settings.js:55-81`(배경음악·효과음·소리 끄기·전체 화면·연출 속도·효과 줄이기·색각 보조·확률 표시·화면 배율·툴팁 글자·상황 해설·진단 로그·새 규칙). 적 대사 노출: 보스 등장 1회 컷인(`battle/v2/session.js:109-117`, `seenCut` 게이트), 정예 등장 자막(`:122-126`), 단계 전환·사망(`battle/director.js:806·839`), 패배 카드(`story.js:70`). 데이터: 보스 7 × {scene, intro, phase2, death, win}(+ally 2·phase3 1·edge 1, `bosses.json`), 정예 13 `lines.intro`, 일반 0.

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-음성-1 | 행동 직전 짧은 대사 | ❌ | 대사 시점은 등장·단계·사망뿐(`session.js:109-126`, `director.js:806·839`); 행동 직전 호출 0건; `edge` 대사는 데이터만 있고 호출 없음 | 행동 직전 훅 없음(엔진 `intent` 이벤트는 있음) | **VOICE1**(L, 종속: 결정 ①~④): 적 `lines.act[moveId]`·`taunt[]` 데이터 + 행동 직전 말풍선(비차단) + 블립 | 대사 수(적당 몇 줄), 말투 지침(VOICE.md 확장) |
| P-음성-2 | 성격 반영·말투 차별 | 🟡 | 보스 7종 대사 세트·정예 intro 13(`bosses.json`, `enemies.json`), 일반 32종 대사 0; `voice`·`persona` 필드 0건(`data/v2/*.json`) | 일반 적 성격 정의 없음 | VOICE1 에 포함(데이터 `persona` 필드 신설) | 일반 적에도 대사를 줄지 |
| P-음성-3 | Undertale·동물의 숲식 뭉개진 음성(블립) | 🟡 | `sfx_text_tick`(`sfx_defs.js:81`, 사각파 1500→1300Hz 14ms)이 이벤트 타이핑(`scenes/event.js:397`, 3글자마다)·상점 대사(`scenes/shop.js:495`)에만; 전투 컷인은 무음·타이핑 없음(`overlay.js:211-222`) | 전투 대사 블립 없음, 음성 정체성 없음 | **AUD-BLIP1**(M, 종속 VOICE1): 화자 파라미터 기반 블립 보이스(아래 §9.1 방식 A 추천) | 방식 A/B(§9.1) |
| P-음성-4 | 자체 음성 제작 | ✅ | 외부 샘플 0, 합성 파이프라인 보유(`dsp.js` 보이스 스펙 sine/tri/saw/square/noise·FM·필터) | 없음(기반 충족) | 재구현 금지(기반 재사용) | — |
| P-음성-5 | 몬스터별 음높이·길이·음색·속도 | ❌ | 화자 파라미터 없음; 전역 `PITCH_JITTER 0.35`(`audio.js:16·135-136`)만, `semitones` 인자 미사용 | 데이터 필드·재생 경로 모두 없음 | AUD-BLIP1(데이터 `voice:{pitch, len, wave, rate}` — 값은 결정 후) | 파라미터 축 4개의 범위 |
| P-음성-6 | 글자 출력 동기 재생 | 🟡 | 이벤트·상점은 타이핑 동기(3글자마다 tick), 전투 컷인은 전체 표시 | 전투 대사에 타이핑 없음 | VOICE1 + AUD-BLIP1 | 타이핑 속도(연출 속도 설정 연동) |
| P-음성-7 | 언어 비종속 | ❌ | 현재 tick 은 글자 수 기반(언어 비종속 설계 가능)이나 전투 음성 자체가 없음 | 설계 조건 — 글자 단위 블립이면 자동 충족 | AUD-BLIP1 설계 조건으로 명시 | — |
| P-음성-8 | 웹은 합성·짧은 샘플 | ✅ | 합성 전용 구조(위) | 없음 | 재구현 금지 | — |
| P-음성-9 | 국제화 후에도 음성 정체성 유지 | ❌ | 음성 정체성(화자 파라미터) 부재 | 설계 조건 | AUD-BLIP1(파라미터가 텍스트와 독립이면 충족) | — |
| P-음성-10 | 대사가 행동을 지연시키지 않음 | ⚠️ | 컷인 150틱 표시(`overlay.js:54`), 표시 중 `canAct` 거짓(`battle/v2/session.js:210 !S.overlay.speaking`), 디렉터 대기 96~100틱(`director.js:806·839`); 탭/Esc 스킵(`scenes/battle_v2.js:274·301`). `overlay.js:53` 주석("입력은 막지 않고")과 실제 동작 불일치 | **기획안**: 대사가 행동을 지연시키지 않음 / **현재**: 보스 대사 중 입력 차단·연출 지연 | **VOICE-NB1**(S): 컷인 비차단(입력 허용·대기 틱 제거) 또는 말풍선 전환; 주석 정정 | 컷인 유지(등장 1회만)·행동 대사는 말풍선 — 둘을 구분할지 |
| P-음성-11 | 반복 방지 | ❌ | 키당 고정 문자열 1개(`story.js:53-57 bossLine`), 무작위 선택·최근 반복 회피 없음 | 대사 풀·회피 로직 없음 | VOICE1(최근 n개 제외 선택, 결정론: `rng.cosmetic`) | 풀 크기 |
| P-음성-12 | 행동 예고 UI 대체 금지 | ✅ | 의도 칩 `battle/v2/stage.js:150-187` 과 대사 오버레이 `overlay.js` 가 별개 계층 | 컷인이 전장 중앙(y 178~256)을 가릴 뿐 대체는 아님 | 재구현 금지(VOICE1 설계 원칙으로 유지) | — |
| P-음성-13 | 몬스터 음성 on/off·**별도 볼륨** | ❌ | 설정은 배경음악·효과음·소리 끄기만(`settings.js:55-60`), 버스 2개(`audio.js:79-88`), 저장 키 `{bgm, sfx}`(`save.js:29`) | 음성 버스·설정 키·세이브 마이그레이션 없음 | **AUD-VOICEBUS1**(S): `voiceBus` + 설정 `voice` 슬라이더·토글 + 세이브 기본값(기존 세이브는 기본값 채움) | 기본 볼륨값(확정 금지) |
| P-음성-14 | 구현 방식 후보(합성 블립 vs 샘플) | — | §9.1 | — | — | 방식 선택 |

### 9.1 구현 방식 후보 요약
| 항목 | A. WebAudio 합성 블립(현 `dsp.js` 보이스 확장) | B. 짧은 샘플(화자별 wav/ogg) |
|---|---|---|
| 자산·용량 | 0 바이트(스펙 JSON 수십 줄), 캐시 사전 렌더 경로 재사용(`audio.js:100-113`) | 화자 45~52 × 수 샘플, 수백 KB~MB; 로더·매니페스트 확장 필요 |
| 몬스터별 변주(음높이·길이·음색·속도) | 파라미터 4개로 즉시 생성, 결정론·국제화 무관 | 샘플마다 재녹음 또는 playbackRate 변조(음색 왜곡) |
| 글자 동기 | 글자마다 짧은 보이스 재생(이미 tick 경로 존재) | 샘플 길이가 고정이라 빠른 타이핑에서 겹침 |
| 품질 | 레트로 블립 성격에 적합(Undertale 방식도 합성/짧은 샘플 혼합) | "진짜 목소리" 느낌은 가능하나 컨셉(픽셀·칩튠 BGM)과 충돌 위험 |
| Steam 이식 | 그대로 이식(브라우저 오디오 API 동일) | 파일 번들만 추가 |
| **추천** | **A**(기존 파이프라인·언어 비종속·용량 0) | 보스 전용 시그니처에만 보조 검토 |

---

## 10. 맵·노드

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-맵-1 | 노드 유형 사전 표시 | ✅ | 유형 6종(`src/shared/runmap.js:84-136`), 아이콘·범례 `src/client/runscreens/model.js:10-17`·`scenes/runmap.js:286-292`, 잠긴 노드도 실제 아이콘(3층 앞 0.95·그 뒤 0.5 알파, `runmap.js:221-224`) | 없음 | 재구현 금지 | — |
| P-맵-2 | 이벤트는 물음표 | ✅ | `icon_node_event` 물음표 버섯(`tools/sprites/icons.py:533-540`, `docs/ART_BIBLE.md:497`) | 없음 | 재구현 금지 | — |
| P-맵-3 | 이벤트 내용 비공개 | ✅ | 노드 설명 "무슨 일인지는 들어가 봐야 알아요"(`model.js:13`), `nodeLines :117-126` 이벤트 이름 미표시(FX29b 주석) | 전투 노드는 상대 이름 공개(`상대: …`) — 기획 범위 밖 | 재구현 금지 | — |
| P-맵-4 | 경로 계획 가능 | ✅ | 막 전체 노드 상시 표시(`runmap.js:195`), 호버 경로 미리보기(`:140·163`) | 없음 | 재구현 금지 | — |
| P-맵-5 | 막·층 표시, 스토리 진행률 비표시 | ✅ | "N막 · n/총층 · 남은 m층"(`runmap.js:257-259`), 사다리 `runscreens/progress.js:12-33`, HUD `gfx/relictray.js:56`; `진행률`·퍼센트 표시 0건(도감 완성도 바 제외 `codex.js:294-295`) | 총 막 수는 표시하지 않음(기획과 일치) | 재구현 금지 | — |

---

## 11. 이벤트

| ID | 요구 | 판정 | 근거 | 갭 설명 | 후보 작업 | 확정 필요 |
|---|---|---|---|---|---|---|
| P-이벤트-1 | 주요 비용·위험 선택 전 확인 | ✅ | 라벨에 비용 명기: `data/v2/events.json:513` "(최대 체력 −10, 유물 럭키 세븐)", `:802` "(피해 10, …)", `:1518` "저주 코인 2장을 받는다 (고급 유물 1)", `:166` "(최대 체력 +5, 앞면 확률 −5%p)" | 소소: `EV_street_flipper :82` "30 걸기 (50%: +90 / 50%: 30 잃음)" 는 −30 선차감 뒤 +90 이라 순이득 +60(표기 해석 여지) | 재구현 금지. 문구 1건은 PLAN2/FX 로 | — |
| P-이벤트-2 | 보상·서사 결과 숨김 가능 | ✅ | 범주만 적는 라벨 존재: `:33` "(50%: 유물 / 50%: 피해 8)"(등급 비공개), `:278` "무작위 소모품 2개", `randomCurse`(어느 저주인지 비공개, `EV_sand_oracle`·`EV_confession_booth`·`EV_glitch_altar`) | "?" 표기는 없음(허용 사항) | 재구현 금지 | — |
| P-이벤트-3 | 확률 표시 = 실제 | ✅ | 판정 `src/shared/events.js:495-497`(`roll < round(p×100)`), 표시 `:70`·`scenes/event.js:145`(`${p}%`)·호버 앞/뒷면 `:263-271`, 16개 확률 선택지 전부 라벨 = `chance.p`(테스트 `event_text_consistency.test.js:48-58`) | **FX47 가 `test/shared/v2/fx47_event_odds.test.js` 를 추가 중(미커밋)** — 커밋 뒤 재확인 | 재구현 금지 | — |
| P-이벤트-4 | 런 전체 긍정·부정 효과 | ✅ | 연산 분포(이벤트 32종, 효과 140): gold 25·addCoin 19(저주 16)·relic 16(저주 유물 4)·loseHp 11·coinChoice 10·removeCoin 10·maxHp 8·item 8·heal 7·**modifier 7**·combat 4·upgradeFace 4·loseRelic 2·nextCombat 2·shop 2·transformCoin 2·setFlag 1·mergeCoin 1·swapFaces 1. 런 지속: modifier 7(긍정 4 — `EV_tarot_slug` headsBonus +5·`EV_zen_garden` safeHeat +1·`EV_glass_desert` startSpikes +1·`EV_hex_tattoo` multBonus +20 / 부정 3 — `EV_mushroom_tea_house` −5·`EV_zen_garden` drawPerTurn −1·`EV_moon_pool` −10), maxHp 8(4/4), setFlag 1(`skip_final_elite`), 저주 코인·유물; 적용 `events.js:424-428 runMods` | `run.runMods` 는 클라이언트가 읽지 않아 지속 효과가 **화면에 남지 않음**(1회 칩 `runscreens/model.js:297-305` 뿐) — PLAN2 1번(고유 유물로 지급) 영역 | PLAN2 참조 | — |

---

## 12. 우선순위 제안

**P0 — 충돌·정합 위반(주인님 결정 즉시 필요, 결정 뒤 작업은 대부분 S)**
1. P-열기-7 터짐 예외(HEAT-EXC1) — 결정 A/B 뒤 데이터만.
2. P-몬스터-8 막 전환 회복 기준(ACTHEAL1) — 결정 뒤 엔진 1줄 + 테스트 + 문구.
3. P-코인-8 동일 코인 상한(DUP1) — 상수 연결·경로 통일.
4. P-음성-10 보스 컷인 비차단(VOICE-NB1).
5. P-캐릭-3 무그 표준화(SPEC-MOOG1) — 결정에 따라 BAL 재측정 동반.
6. P-캐릭-5 세계관 문구(LORE1) — 결정 뒤 텍스트 L.

**P1 — 미구현 핵심**
7. STORY1(첫 런 무그 고정·순차 해금) — SPEC-MOOG1 결정 뒤.
8. VOICE1 + AUD-BLIP1 + AUD-VOICEBUS1(행동 직전 대사·블립·별도 볼륨) — 방식 A 추천, 반복 방지·비차단·의도 UI 비대체 원칙 포함.
9. RES1(패인 분석 운/판단 구분).

**P2 — 부분 보강**
10. BAL11(고열기 딜레마·정책 격차, 구조 선택 ①②③) → BAL12(지배 빌드 상한 기준).
11. COIN-UP1(강화 효과 변화 비율)·COIN-RAR1(희귀 메커니즘)·BAL-RAR1·BAL-POUCH1(측정).
12. INT-HP1(열기 응징 규칙 표시)·CODEX-P1·ODDS-UI1·PHASE-T1(선택).

**P3 — 이식 대비**
13. I18N0(인벤토리) → I18N1(문자열 테이블·faceText 템플릿·facetone 파싱 제거·josa 훅) → PORT1(데스크톱 래퍼·로컬 세이브).

## 13. 주인님 결정 필요 항목(임의 확정 금지 — 선택지와 추천 1개)

| # | 항목 | A | B | C | 추천 |
|---|---|---|---|---|---|
| D1 | 터짐 예외 범위(P-열기-7) | 기본 규칙만 예외 없음, 유물·종족 완화 유지 | 유물의 "무효·절반"(cancelBust·keepTable·rewindTurn)만 제거, 확률·자해 완화는 유지 | 모든 완화 제거(무그 자해 0 포함) | **B** — "상실"의 원칙은 지키고 빌드 다양성(safeHeat·heatCap)은 남김 |
| D2 | 막 전환 회복 기준(P-몬스터-8) | 현재(최대 체력 비율) 유지 | 소실분 비율로 변경(비율은 추후) | 소실분 비율 + 최소 보장 | **B**(기획안 원문) — 비율 수치는 BAL 측정 뒤 |
| D3 | 동일 코인 상한(P-코인-8) | 3장 유지, 상점도 같은 규칙 | 상한 삭제 | 상한 상향(예: 보상만 n장) | **A** — 상수 `POUCH_DUPLICATE_LIMIT` 연결로 한 곳에서 바꿀 수 있게 |
| D4 | 무그 "표준"의 뜻(P-캐릭-3) | 수정자 0 인 표준 종족으로 재설계 | 패시브 유지, "첫 런 기본 종족" 의미만 | 표준 역할을 다른(새) 종족에 | **B** — 밸런스 재측정 없이 STORY1 진행 가능. A 면 BAL 재보정 동반 |
| D5 | 첫 런 해금 조건(P-캐릭-4) | 첫 런 완료(승패 무관)마다 1종 해금 | 막 보스 격파·하우스 격파 업적(현행 눌·에코 방식 확장) | 런 수 기준 | **B** — `unlock.ach` 구조 재사용 |
| D6 | 세계관(P-캐릭-5) | 현행 "외계 종족 6" 유지(기획안 철회) | 인간 주인공 + 형태 변신으로 전면 재작성 | 인트로만 인간, 종족 서사는 "형태의 기억"으로 절충 | **C** — 변경 범위 최소(인트로·종족 소개 한 줄) |
| D7 | 고열기 딜레마 구조(P-재미-5·P-열기-6) | `HEAT_DECAY_FLAT` 3→2 | 열기 n 이상 정산 보너스 신설 | 안전 정산 시 적 AI 대응 | **B** — 표시·튜토리얼이 "열기=배수" 한 축으로 남고 BAL8 재보정 범위가 작음 |
| D8 | 지배 빌드 기준(P-재미-6) | 시너지 코인 일괄 하향 + 체력 재보정 | 기준을 아키타입 평균 ±12%p 로 | 상한 상향 | **B** — 측정 재현성(표본 ±10%p) 고려 |
| D9 | 대사 표시 방식(P-음성-1·10) | 컷인 유지 + 비차단 | 적 머리 위 말풍선(의도 칩 아래) | 하단 자막 띠 | **B** — 의도 UI 와 같은 자리라 대체 금지 원칙 확인 쉬움 |
| D10 | 음성 방식(P-음성-14) | 합성 블립 | 샘플 | 혼합(보스만 샘플) | **A** |
| D11 | 음성 볼륨 기본값·세이브 처리(P-음성-13) | 효과음과 같은 기본값 | 별도 기본값 | — | 값 확정 금지(주인님) |
| D12 | 열기 이월 감소량(P-열기-1) | 3 유지 | 4 | 2 | D7 결정과 함께 |
| D13 | 곡선 상단 모양(P-열기-3·4) | 현재(상단 둔화) | 상단 가속 | — | BAL11 측정 뒤 |
| D14 | 강화 효과 변화 목표 비율(P-코인-2) | 현행 27% | 50% | 등급별 차등 | 확정 금지 — 대상 코인 목록 먼저 |
| D15 | 국제화 대상 언어·용어집 구조(P-방향-4) | 영어 1종 | 다수 | — | 확정 금지 |
| D16 | 보상 확률 두 표기 기준(P-확률-1) | 무조건부(잭팟 포함) | 조건부 | — | **A**(막대와 동일) |

## 14. 재구현 금지 목록(기획과 일치 확인)
P-방향-1·3·5 · P-재미-2·3·4·7·8 · P-열기-1·2·3·4·5 · P-확률-1·2 · P-예측-1~5 · P-코인-1·5·6·9 · P-캐릭-1·2 · P-몬스터-2·4·5·6·7 · P-음성-4·8·12 · P-맵-1~5 · P-이벤트-1~4. 문서·테스트에 이미 고정된 것은 `docs/RULES_V2.md`(열기·터짐·미리보기·D4·FX28)·`test/shared/v2/{odds,intent_accuracy,heat_carry,coin_pool,event_text_consistency}.test.js` 참조.
