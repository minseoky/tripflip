
## FX77
주인님 확정 3건(잭팟 면 잠금·눌 징크스 유지·주머니 카드 확률). 근거·표 `docs/JACKPOT_AUDIT.md` §7.
- FX77-1 잭팟 코인은 뒤집혀도 잭팟 | 고침 | `battle.js`(`flipCoin` J 이면 이벤트 없이 무시·`coinTargets` 고르기 후보에서 J 제외)·`keywords.json/js` 뒤집기 상세 한 줄·`RULES_V2.md` §4·`TERMS.md` | `test/shared/v2/fx77_flip_lock.test.js`(뒤집기 코인 전수 × 직전 H/T/J × 던진 면, 회귀·결정성·후보), `dsl.test.js`(J → H 기대를 J 유지로), `fx76_jackpot_audit.test.js`(고르기 후보). FX76 의 flip 제외 복원은 판단만(되돌릴 것 없음).
- FX77-2 눌 코인 잭팟 징크스 유지 | 고침 6종 | `tools/fx76/decisions.mjs`→`apply_edits.mjs`(역행 코인·검은 고양이·쉿·자정 = jackpotEdit 삭제, 그림자 외상·그림자 인형 = 징크스만 복구) · 가치 모델 눌 징크스 +2(`jackpot_sim.mjs`), 자기 뒤집기 연쇄는 한 번까지만 셈(강화 점멸 코인 기준 보정) | 잭팟 ≥ max(앞, 뒤) 179/179.
- FX77-3 주머니 하단 카드 앞·뒤·잭팟 + ★ 줄 | 고침 | `pouchview.js`(shopCoinPanel 재사용, 카드 y290·h62, 격자 h188, ★ 줄 한 줄 말줄임) | `test/client/fx77_pouch_odds.test.js`, 캡처 `out/fx77/{before,after}_{pc1280,pc1366,touch}_*.png`(Read 확인, 도구 `tools/fx77_shots.py`·`fx77_srv.sh` 8382).
- 검증: npm test 4812 중 실패 1(dsl 의 옛 J→H 기대, 수정 후 통과) · v2_content_check 오류 0 · smoke_sw1 47/47 · c1 FAILS 0 · t1 27/27 · fx41 FAILS [] · ui_audit 409건 0 · tooltip_audit --fx41 0 · layer_audit 72상태 0 · resume_audit 47상태 0 · codex_tip_audit 0. 1차의 root 소유 out/ 권한 오류 5건은 `tools/fx77_smokes2.sh` 로 재실행해 통과. 슬롭 린트 기본 실행은 error 26(기존 baseline 으로 판단, 테스트 게이트 통과).
