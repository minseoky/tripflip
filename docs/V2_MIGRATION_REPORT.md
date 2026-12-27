# Rules v2 데이터 이전 보고 (자동 생성 — `node tools/v2_content_check.mjs --report`)

- 도구: `tools/migrate_v2.mjs`(data/*.json → data/v2/*.json, 결정적) · `src/shared/v2/migrate.js`(메모리 변환 `migrateContentV2`) · `data/v2/manual_resolved.json`(수동 32건 대체안)
- 점검: `tools/v2_content_check.mjs` — 모든 op·상태·트리거·수정자가 DSL v2 안, 면 열기 정수 0..3, 면 텍스트 한 줄·폐기어/변수 n 없음, validateContent

## 수량(자동 / 수동)

| 데이터 | 전체 | 자동 변환 | 수동(대체안 적용) |
|---|---|---|---|
| coins | 90 | 80 | 10 |
| relics | 60 | 53 | 7 |
| items | 15 | 14 | 1 |
| enemies | 43 | 42 | 1 |
| bosses | 12 | 10 | 2 |
| events | 25 | 20 | 5 |
| species | 6 | 0 | 6 |
| 합계 | 251 | 219 | 32 |

수동 32건(REDESIGN §6.8 의 33건은 비전 코인 실제 5장이라 32건, 결정 D3). 모두 `manual_resolved.json` 로 엔진이 돌아가며, 정체성 검토 필요(needsReview) **15건**: coins/GLM_oracle_eye, coins/UNC_prophecy, coins/COM_call_card, coins/COM_peek_lens, coins/RAR_third_eye, coins/UNC_insurance_chip, coins/RAR_house_key, coins/RAR_dealer_glove, relics/REL_callers_ring, relics/REL_prophets_tongue, relics/REL_double_or_nothing, relics/REL_pair_pin, items/ITM_oracle_lens, events/EV_tarot_slug, events/EV_sand_oracle

## 경고(warnings) 집계

| 코드 | 건수 | 뜻 |
|---|---|---|
| IDENTITY_REVIEW | 4 | 콜·예지를 뽑기로 자동 변환한 비수동 항목 |
| TEXT_LONG | 4 | 면 텍스트 24자 초과 |
| DROPPED_TRIGGER | 4 | call 트리거 등 삭제 |
| SAME_SHAPE | 12 | 구조가 같은 코인(열기 프로필 분화 권장) |
| TEXT_REVIEW | 52 | 유물·소모품 문구 용어 치환·수치 변환 후 재검토 |
| DROPPED_MODIFIER | 7 | 대체 없는 수정자 삭제 |
| UNREACHABLE_ACH | 5 | v2 에서 도달 불가한 업적 |

## 점검 결과(출처: data/v2)

- 코인 유형: {"gamble":27,"safe":48,"prep":15} · 면 열기 분포(코인 면+강화면): {"0":220,"1":54,"2":44,"3":38}
- validateContent: {"ok":true,"errors":0,"warnings":0}
- 오류: 0건
- 키워드 36항목 · 도움말 5문장

### 면 텍스트 24자 초과(TEXT_LONG)

- NUL_void_drum.T: 25자 🔥3 TTT: 모든 적 피해 12 / 피해 4
- NUL_void_drum.upT: 25자 🔥3 TTT: 모든 적 피해 16 / 피해 6
- RAR_singularity.H: 25자 🔥3 뒷면 전부 뒤집기 · 모든 적 피해 20
- RAR_singularity.upH: 25자 🔥3 뒷면 전부 뒤집기 · 모든 적 피해 26

### 폐기어 잔존(플레이어 문구 — 3단계 문구 재검토 대상)

- relics.text: 0건
- items.text: 0건
- species.desc: 0건
- enemies.mechanic: 29건 — EN_spore_puff, EN_moon_snail, EN_prism_hawk, EN_mirage_fox, EN_dune_worm, EN_glass_beetle, EN_fractal_lizard, EN_kaleido_moth, EN_sand_dealer_jr, EN_static_choir_boy, EN_error_gargoyle, EN_glitch_cherub, EN_chroma_wisp, EL_mush_shaman, EL_slot_golem, EL_moon_rabbit, EL_mirror_knight, EL_kaleido_queen, EL_dune_colossus, EL_bishop_shadow, EL_choir_master, EL_glitch_seraph, EL_pit_boss, BOSS_slime_croupier, BOSS_moon_moth, BOSS_mirage_twins_r, BOSS_sand_dealer, BOSS_choir_static, BOSS_choir_static_bass
- events.choices: 1건 — EV_melting_clock

## 알려진 한계·넘기는 일

- 적 `mechanic`(공략 설명) 29건은 콜·행운·트립 을 문장으로 설명해 자동 치환이 불가 — Fable 이 새로 쓴다(수동 reactive 3건만 대체안 적용).
- 유물·소모품 `text` 는 용어 치환 + 축복/징크스 수치 보정만 했다(TEXT_REVIEW). 수치(배수·피해)가 바뀐 곳은 재검토.
- 동형 코인 분화(네온 잽 계열 등, SAME_SHAPE)·보스 대사 중 콜·트립 낱말 4줄은 수동 권장(필수 아님).
- 밸런스(적 체력 ×0.8/×0.85 는 constants ENEMY_HP_PCT/BOSS_HP_PCT)는 BOT2 재조정 대상. 이 이전은 규칙·표현 변환만 한다.
- E1 의존 테스트(재실행 필요): test/shared/v2/migrate.test.js 의 `smoke: 이전 결과로 v2 엔진 무작위 퍼저 60판`(createBattle·dispatch).
