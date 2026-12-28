# V2 코인 풀 확장 반영 보고 (D2, 2026-12-28)

F4 설계(`docs/COIN_POOL_V2.md`, `data/v2/coin_pool_spec.json`)를 `data/v2` 에 반영했다. 이제 **`data/v2/*.json` 이 정본**이다.

## 반영 건수
| 항목 | 건수 |
|---|---|
| 코인 | 90 → **153** (신규 72, 폐기 9) — 공통 basic 3·curse 4·common 82·uncommon 43·rare 21 |
| 종족 전용 코인 | 종족당 **12** × 6 (글림·무그·카라파스·지지·눌·에코) |
| 시작 주머니 | 6종 × 10장. 공통은 네온 잽 ×2·껍질 방패 ×2 뿐, 종족 코인 ×6. **행운 페니(`BAS_penny`)는 주머니에서 제거**(코인 자체는 풀에 남김) |
| 유물 | +12 (`REL_fever_dial` … `REL_copy_stamp`) |
| 에셋 manifest | +144 (`coin_<id>_h/_t`, `status:todo`·`pending:true` — A5 가 생성) |
| 면 텍스트 | 전부 `faceText()` 출력과 일치(spec 텍스트 22면 재생성) |
| 폐기 코인 | `COM_neon_dart`·`COM_heads_hammer`·`UNC_heads_up`·`UNC_tails_tax`·`UNC_jackpot_lever`·`COM_flipflop`·`UNC_chill_pill`·`UNC_marked_card`·`COM_hype_horn` — 다른 데이터 파일의 참조 0(테스트로 확인) |

v1 데이터(`data/*.json`)는 수정하지 않았다(구세이브 호환).

## 도구
- `tools/d2_apply_spec.mjs` — spec → `coins/species/relics.json` + manifest 반영(멱등, `--dry`). 면 텍스트를 `faceText` 로 다시 만들고 24자 초과를 보고한다.
- `tools/migrate_v2.mjs` — **v1→v2 일회성 도구로 격하**. 기본 출력은 `out/migrate_v2/`, `data/v2` 에 쓰려면 `--force-overwrite-canonical`(새 코인·주머니·유물이 사라진다). `--out <dir>` 지원. 입력(`manual_resolved`·`text_resolved`·PRESERVE)은 계속 `data/v2` 에서 읽는다. `tools/m1_dryrun.mjs` 의 "정본과 재생성 차이"는 이제 항상 크게 나온다(정상).
- `tools/v2_content_check.mjs` — 추가 검사: ID 중복, 시작 주머니 합 10·공통=잽/방패뿐·자기 종족, 종족 전용 ≥12, 시작 유물·`addCoin` 참조, 구조 중복률 ≤10%, 코인 ≥150, 면 텍스트 24자 초과를 **오류**로(단 `--memory` 는 v1 이전 점검이라 확장 풀 규칙 제외).
- `tools/lib/coin_sig.mjs` — 구조 시그니처(설계 `meta.sig` 와 153/153 일치).

## 테스트 (신규 3파일, 43개)
- `test/shared/v2/coin_pool.test.js`(15) — 스키마·종족·주머니 규칙(페니 없음)·`tuning.patch` 유효·참조 무결성·구조 중복률(**5.9%**, 같은 시그니처의 2번째 이후 비율. 시그니처 공유 코인 비율로 세면 10.5%)·manifest.
- `test/shared/v2/coin_pool_fuzz.test.js`(4) — 모든 코인 × 앞/뒤/잭팟 강제 × 열기 0/5/10(1377판) + 강화 코인 + 종족 주머니 36판 + 신규 유물 12개 × 8판. 거부·예외·불변식·이벤트 순서 위반 0.
- `test/shared/v2/coin_synergy.test.js`(24) — 지지 연속(스파크 사슬·천둥 박수·과부하·정전기·전류·지그재그), 에코 복제(쌍둥이·울림통·군중·스테레오·메아리 탐지기), 눌 뒷면(나방·한밤중·먹통 북·거울·쉿), 흑점·불씨 갓·등껍질 투척, 유물 5종(주사위 컵·메트로놈·분필 선·거북 대포·열병 다이얼).

## spec 대비 변경·사유
1. **`faceText` 규칙 보강**(`src/shared/v2/migrate.js`, spec `textRules` 3건 + 길이): `면==3` → "잭팟이면", `targetStatus:<k>` → "적 <상태 이름>", `scale.consume` → "(소진)". 24자를 넘으면 "모든 적 " → "전체 ", 그래도 넘으면 else 쪽 " / 피해 N" → " / N"(천둥 박수·과부하·먹통 북·특이점). 기존 migrate 테스트 통과.
2. **`REL_turtle_cannon`** 트리거 `beforeCashout` → `afterCashout`. 방어는 정산 중 payout 에서 쌓이므로 `beforeCashout` 에서는 이번 턴 방어가 0 이라 거의 발동하지 않았다(시나리오 테스트 23번으로 확인).
3. **`CAR_shell_quake` 플레이버**의 "테이블" → "판"(폐기어). 이름·플레이버의 폐기어 검사는 v1 에도 있던 코인의 옛 플레이버("행운"·"테이블"·"가장자리")를 제외한다.
4. 코인 이름 길이는 최대 9자, `RAR_wild_coin` 잭팟 50% 는 설계 의도(검증 상한 50).

## 새 op 필요 사항
없음(spec `newOpsNeeded` 빈 배열, 전수 퍼저 통과).

## 남은 일·메모
- 코인 아트(A5): manifest 144항목이 `pending:true`. 클라이언트는 파일이 없으면 절차적 폴백.
- 클라이언트 `faceText` 는 쓰지 않고 `face.text` 를 그대로 보여 준다 → 이번 텍스트 변경은 데이터만으로 반영된다.
- 도감 코인 탭은 이전과 같은 스크롤 목록이다(ui_audit codex 탭 전부 통과).
- 밸런스(BAL3)는 이 작업 범위 밖: 종족 승률·EV 는 `docs/COIN_POOL_V2.md` 의 시나리오(`decks`)로 검증할 것.

- FX22: 저주 코인(`CUR_*`)의 자동 토스 시점이 "턴 시작"에서 "판이 있을 때, 그 턴 첫 수동 토스 직후"로 바뀌었다(`docs/RULES_V2.md` CUR1). 따라쟁이 곰팡이는 이제 방금 던진 코인을 복제/뒤집는다.
