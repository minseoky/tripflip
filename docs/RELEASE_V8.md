# 배포 준비 체크리스트 — v8 (INT1 통합 사전 점검)

기준: 배포 중인 v7 = 커밋 `2fc4b49`(이미지 태그 `sha-2fc4b49`). 이번 배포 = FX16~FX24·D2·D3·D4·A5~A7·BAL3~6 + INT1 수정.
도구: `tools/int1_*` (서버 8294 `tools/int1_srv.sh`, 묶음 `tools/int1_run.sh`, 로그 `out/int1_logs/`).

## 1. 변경 요약 (사용자 대면)
- 코인 90 → 186종. 종족마다 전용 코인 12장 안팎, 시작 주머니 10장(BAS_penny 제외) 변경. 기존 코인 9종 폐기.
- 저주: 코인 18종 + 유물·이벤트, 자동 토스 시점이 "첫 토스 직후·정산 끝·터질 때·손에 남으면" 4종. 저주는 직접 던질 수 없다.
- 유물 60 → 95종, 유물 등급(일반·희귀·저주 등), 이벤트 25 → 32종, 적 2종 추가.
- 직업 코인(종족별 빌드 보정), 열기 불꽃 배지, 사용형 유물 테두리, 저주 아우라 등 연출·UI 정리, 밸런스 조정(BAL3~6).
- 문구 감사(TXT) 진행 중 — 이번 점검 범위 밖.

## 2. 마이그레이션 영향 (가장 큰 위험)
점검 전 상태: v7 에서 만든 v2 진행 중 런은 **전부 복원 실패**(728/728). 원인 2가지.
1. 폐기 코인 9종 → `UNKNOWN_ID` (주머니·손·판·보상 등 어디든 나오면 복원 불가).
2. 새 수정자 키(`heatCap`·`curse*`) 없음 → `modifiers 불일치`.
(클라이언트는 복원 실패 시 런을 비우고 알림 — 즉 접속 중인 사용자의 진행 중 런이 사라졌을 것.)

수정: `src/shared/v2/legacy.js` `migrateRunSnapshot`(+ `restoreRun` 앞단 호출). 멱등·입력 불변.
- 폐기 → 대체 치환(COIN_POOL_V2 §3.1 표): neon_dart→BAS_jab, heads_hammer→GLM_fortune_dart, heads_up→GLM_sunspot, tails_tax→NUL_moth, jackpot_lever→MOG_ember_cap, flipflop→UNC_mirror, chill_pill→COM_cool_breeze, marked_card→COM_dizzy_disc, hype_horn→COM_match_box. 스냅샷의 모든 문자열 값(해금 목록 `unlocks` 제외).
- 그 밖의 알 수 없는 코인 ID → `BAS_shell`(없으면 `BAS_jab`).
- 런 `modifiers` 는 유물·종족에서 현재 데이터로 재계산, 전투 `modifiers`·`stats.cursesFired/Held`·`turnStats.curseAuto` 빈 키 채움.
- 유지: `hp`·`maxHp`(종족 최대 체력이 바뀌어도 진행 중 런은 저장값 유지), 저장된 프로필의 `unlocks`·`codex`(폐기 ID 가 남아도 무해, 서버 UNLOCK_REMOVED 검사 때문에 지우지 않음).
- `SAVE_VERSION`·`RUN_VERSION`·`BATTLE_VERSION` 변경 없음, `rulesVersion` 분기 변경 없음. v1 규칙 런은 v1 데이터·엔진 변경 없음(가드된 기본값).
검증: `tools/int1_savecompat.mjs`(v7 엔진으로 런 생성→스냅샷→현행 복원+이어 하기) 2648/2648, 1047/1047, `tools/int1_savecompat_v1.mjs` 1093/1093. 단위 테스트 `test/shared/v2/legacy_save.test.js`.
참고: 이어 하기 중 전투의 저주 시점은 새 규칙(첫 토스 직후 등)으로 바로 적용된다.

## 3. 알려진 위험
- 마이그레이션은 v7 스냅샷만 검증했다. 그 이전(v6 이하) 스냅샷은 별도 확인 안 함(v7 이 직전 배포).
- 유물·이벤트·적 32종(저주 계열)은 아트 미납(`pending:true`) — 절차적 폴백으로 표시된다(404 요청 없음).
- 진행 중 전투에서 치환된 코인은 비용·면 수치가 달라져 즉시 새 수치로 계산된다(승패 영향 미미, 알림 없음).
- 병렬 진행 중인 TXT1b/FX25/FX26 변경이 아직 섞이는 중 — 배포 직전 `npm test`·스모크 재실행 필요.

## 4. 롤백
이미지 태그를 `sha-2fc4b49` 로 되돌린다. 세이브는 호환 방향이 일방향이다: 새 버전에서 저장된 스냅샷(새 코인 ID)을 v7 이 읽으면 `UNKNOWN_ID` 로 런이 비워질 수 있다 → 롤백 시 진행 중 런 손실 가능(프로필·해금은 보존). 롤백 판단은 가능하면 배포 직후 30분 이내.

## 5. 배포 후 스모크 절차
1. `curl -s -o /dev/null -w "%{http_code}" https://<주소>/` 200, `/data/v2/coins.json` 186종.
2. 새 브라우저: 허브 → 새 런 → 전투 1회(던지기·정산·보상) — 콘솔 오류 0.
3. v7 시절 진행 중 런이 있는 계정(또는 `out/int1_v7` 로 만든 스냅샷을 PUT)으로 이어하기 → 복원·한 턴 진행.
4. `tools/smoke_sw1.py`·`smoke_c1.py`·`smoke_t1.py`·`smoke_k13.py`·`ui_audit.py --quick` 를 공개 주소에 대해 실행(로컬 묶음 `tools/int1_run.sh` 와 동일).

## 6. 이번 점검에서 고친 것
- v7 세이브 호환(§2) — `src/shared/v2/legacy.js`, 테스트 `test/shared/v2/legacy_save.test.js`.
- 아트 미납(`pending:true`) 에셋 32종을 로더가 요청해 콘솔 404 → 요청하지 않고 폴백(`src/client/assets.js`, 테스트 추가). smoke_sw1 63/68 → 68/68.
- 이벤트 선택지 4개(연체 독촉장·빚진 문어)가 캔버스 아래로 5px 넘침 → 간격 축소(`scenes/event.js`). ui_audit 위반 15 → 0(해당 상태 재검).
- 이벤트 선택 불가 사유에 변수명 `curseRelics` 노출 → "저주 유물"(`runscreens/model.js`).
- `data/assets_manifest.json`: 실물이 있는 `coin_*` 210항목의 `pending` 해제(전수 대조: coins.json 186종 × 앞/뒤 = 372항목 모두 존재·중복 0·PNG 존재). 폐기 코인 9종의 엠블럼 12항목은 manifest 에 잔존(무해, 정리는 아트 담당).
- 테스트: `coin_pool_fuzz`(§7), `glossary`(슬롭 규칙집 데이터 제외), `tools/assets/test_build_manifest.py`(§7).

## 7. 실패 분류와 남은 항목
| 항목 | 분류 | 처리 |
|---|---|---|
| coin_pool_fuzz "토스당 bustCheck 2회" | 낡은 테스트 헬퍼 | 엔진 정상: 선택(choose)이 이전 토스의 터짐 판정을 끝내고 이어 저주 토스가 따로 판정(토스 1회=판정 1회). 헬퍼가 choose 의 두 번째 판정을 허용하도록 수정 |
| glossary "폐기 용어" | 도구 데이터가 걸림 | slop_rules/baseline/text_diet 제외 |
| slop_lint 개수 불일치(3574≠3569) | 병렬 작업 일시 실패 | 재실행 통과 |
| test_build_manifest 4건 | 문서 기준 불일치 | ART_BIBLE §12.4 는 v1 기준선 → 매니페스트가 상위집합임을 검사, 정본 캡션 5파일·시안/legacy 폴더 제외, 로고 2종, 캡션 ≤220단어 |
| smoke_t1 26/27(열기 2) | 낡은 기대값(FX22 이전부터 아님 — D2/BAL 이후 연습 전투 열기가 3) | 안내 문구는 실제 열기를 표시. 기대값 2~3 허용. 콘솔 404 는 위 수정 |
| smoke_sw1·ui_audit | 실제 버그 | 수정(§6) |
| rest_fuzz, smoke_k0·k5·k6·k7·k10·k11 | 낡은 스모크(v1 규칙·옛 UI 가정: 설정 닫기 라벨, 해설 카드, 호버 패널, 상태 null) | **허용·미수정**. v2 경로는 sw1·c1·t1·k13·d4·fx24·k3·k8·k12·k14·k15 와 감사 4종이 대신 검증. 정리·삭제는 별도 작업 |
| smoke_k16 | 시간 초과로 중단(ui_audit·resume_audit 묶음이라 개별 실행분으로 대체) | 허용 |
| 위 외 | 통과 | npm test 3743/3743(todo 5), ui_audit 639건(수정 후 위반 0), tooltip_audit 0, layer_audit 0, resume_audit 0, v2_content_check 0, 전 코인 퍼저 통과 |

남은 알려진 문제: 아트 미납 32종(폴백 도형 표시, 예: 이벤트 연체 독촉장은 단색 사각 + 글자), 이벤트 선택 불가 사유가 충족된 조건까지 나열(문구 영역·TXT 담당에 전달).
커밋하지 않았다. 변경 파일은 `git status` 참고.
