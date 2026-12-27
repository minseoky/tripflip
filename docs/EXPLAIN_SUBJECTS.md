# 해설 카드 주체 감사표 (FX5)

보고: "방금 일어난 일 — 방어도 에서 실제로 방어도를 얻은 건 상대인데 내 체력바를 하이라이트한다."
**근거**: 전투 이벤트(`src/shared/battle.js` `emit`, 계약 §8.12)의 `target` 은 `'player'` 이거나 적 `instId` 둘 중 하나다(`block` L167·L426, `heal` L176, `damage` L204, `status` L131). `stunned`·`phase`·`intent` 는 `instId` 를 쓴다. 감지(`detect.js`)·카드 문구(`concepts.js`)·스포트라이트(`targets.js`)가 이 주체를 이어 받아야 한다.

## 구조(수정 후)
- `conceptsFromEvents` 결과: `{ id, at, subject?, instId?, info? }`. `at === subject` = 사건이 일어난 쪽(`'player'|'enemy'`), 적이면 `instId`. 주체가 없는 사건(내 테이블·게이지·손패 등 내 쪽 UI)은 `at: null`.
- 큐(`logic.js`)는 `subject`·`instId` 를 보존. `battleTargets(S, names, item)` 은 `item.at`/`item.instId` 로 쪽·적을 고르고, 그 적이 없으면 살아 있는 첫 적으로 대체(`subjectEnemy`).
- 문구 주어는 "내/상대". 상태이상은 `info.side` 로 "내가 얻은 / 상대가 얻은 / 상대가 내게 건 / 내가 상대에게 건".
- 개념 수는 tutorialSeen 64키 한도(`test/client/story.test.js`) 때문에 신규 1개(`enemyBlock`)만 늘렸다. 회복은 `heal` 한 개념이 `info.side` 로 본문·대상을 바꾼다.

## 감사표
| 개념 | 이벤트(target 값) | 주체 | 문구 주어(수정 후) | 스포트라이트 | 이전 동작 / 문제 | 수정 |
|---|---|---|---|---|---|---|
| block 방어도 | `block` (`'player'`) | 플레이어 | "내 방어도" | `myBlock` = 내 방어 배지(체력 막대 오른쪽) | 체력 막대 전체(`hp`)를 가리킴 | 방어 배지 전용 사각형 `playerBlockRect` |
| enemyBlock 상대 방어도 | `block` (적 instId) | 적 | "상대의 방어도 획득" | 그 적의 체력 막대 + 방어 배지(`enemyBlock`) | **개념 없음**(적 방어는 무시, 또는 첫 적 하나로 뭉뚱그림) | 신규 개념, instId 로 해당 적 지정 |
| blockHit 방어 차단 | `damage`(`'player'`, blocked>0, attack) | 플레이어 | "내 방어 차단" | 내 체력 막대 | 문구가 주어 없음 | "내" 명시. 적 쪽 차단은 enemyBlock 카드가 설명(한도) |
| heal 회복 | `heal` (`'player'` / 적 instId) | 둘 다 | "내 회복" / "상대의 회복" | 회복한 쪽 체력 막대(`healed`) | 플레이어만 감지, 적 회복 무시 | `info.side` 로 본문·대상 분기 |
| st* 상태이상 18종 | `status`(delta>0) (`'player'` / instId), `stunned`(instId) | 둘 다 | 버프 "내가/상대가 얻은", 디버프 "상대가 내게 건/내가 상대에게 건" | 내 쪽 → 내 발밑 줄, 적 쪽 → **그 적** 발밑 줄 | 적 쪽이 항상 첫 살아 있는 적 | `instId` 전달, 문구 4방향 |
| vibe 확률 간섭 | `intent`(instId, view.vibe) | 적 | (상대 의도) | **그 적** 의도 + 체력 | 첫 적 고정 | `instId` 전달 |
| phase 보스 단계 | `phase`(instId) | 적 | (보스) | **그 보스** 의도 + 체력 | 첫 적 고정 | `instId` 전달 |
| bust 배드 트립 | `bust` | 플레이어(내 코인 소멸) | 내 판돈 | 테이블·게이지 | 적 사건과 혼동 없음 | 변경 없음(`at:null`) |
| overSafe·push·pushReady·edge·callHit·callMiss | `toss`/`mojo` | 플레이어 | 내 토스 | 게이지·모조·콜·마지막 코인 | 문제 없음 | — |
| streak 공명 | `streak` | 플레이어 | 내 코인 | 테이블 | 문제 없음 | — |
| mojoRefill·luck | `mojo`·`luck`(플레이어 전용 값) | 플레이어 | 내 자원 | 모조/행운 | 문제 없음(적이 건 행운 변화도 내 자원 표시가 맞다) | — |
| flip·retoss·clone | 내 효과 이벤트 | 플레이어 | 내 테이블 코인 | 테이블 | 문제 없음 | — |
| bigMult 정산 배수 | `cashoutStart` | 플레이어 | 내 정산 | 게이지·정산 버튼 | 문제 없음 | — |
| item·relic | `itemUsed`·`relicUsed`·`trigger(relic)` | 플레이어 | 내 소지품 | 소모품/유물 줄 | 문제 없음(적 trigger 는 감지 안 함) | — |
| reshuffle·draw | `shuffle`·`draw` | 플레이어 | 내 더미 | 더미/손패 | 문제 없음 | — |
| 적 처치 | `death`(instId) | 적 | — | 카드 없음 | 처치 때 내 체력 하이라이트는 재현되지 않음(`death` 는 감지 안 함) | — |
| 의도(intent)·다중 적 | `intent`(instId) | 적 | — | 그 적 | 위 vibe 와 동일 | — |

불일치 집계: 8건(적 방어 무개념, 방어 배지 대신 체력 막대, 적 회복 무시, 상태이상 적 선택, vibe·phase 적 선택, 문구 주어 없음 ×3 묶음) → 전부 수정.

## 검증
- `test/client/explain_subject.test.js`: 합성 이벤트(적/내 방어·차단·회복·상태 4방향·기절·단계)와 사각형 선택, 실제 전투(방어하는 적 단독/3적 중 e1) 이벤트→카드→사각형.
- `python3 tools/explain_subject_fuzz.py [턴수] [시드수]`: 적 43종·보스 7종·다중 적 25조합 × 시드 2 × 6턴 → 4876 사건 묶음, 카드 후보 7941, **위반 0건**(주체 영역과 겹침·다른 쪽 영역 미침범·적 사건 문구의 '상대').
- 화면: `out/fx5/*.png` (1280×720, 844×390).

## 죽은 대상 (FX8)
카드가 큐에서 기다리는 동안 대상 적이 죽을 수 있다. `targets.js` `resolveDeadSubject(S, item)` 가 카드를 띄우기 직전(`queue.next(resolve)`) 검사한다: 상태이상 개념은 `info.dead` 과거형 문구(중앙·사각형 없음), 그 외 적 전용 개념(enemyBlock·heal·vibe·phase)은 폐기. `battleTargets` 도 죽은 적이 대상이면 `[]` 를 돌려줘 다음 적을 절대 가리키지 않는다.
