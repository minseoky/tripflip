# ASSET_GAPS — 에셋 폴백("알파벳 사각형") 제거와 로딩 안정화 (ART1)

근거: `docs/playtest/PLAY2_REVIEW.md` §P1 이미지 로딩. 도구: `tools/asset_audit.mjs`(전수 대조) · `test/assets/asset_coverage.test.js`(게이트) · `tools/smoke_art1.py`(캡처) · `tools/art1_load_probe.py`(로딩 측정).

## 1. 원인 (전수 조사 결과)

| # | 증상 | 원인 | 조치 |
|---|---|---|---|
| A | 메인 화면(타이틀·허브·종족 선택)의 일부 캐릭터가 알파벳 박스 | **아트가 없는 게 아니라 늦게 받는 것.** 종족 스프라이트(`species_*`, 6장)가 "나머지 에셋" 백그라운드 묶음에 들어 있어, 타이틀 첫 프레임엔 `species_glim`·`species_zizi` 가 폴백(`G`·`Z` 박스)이었다. 측정: 준비 시점 상태 `placeholder`. | 종족 스프라이트를 우선 로드 묶음에 포함(작음, 1.4~1.9 KB). 준비 시점 상태 `loaded` 로 확인 |
| B | 뒷골목 딜러 이벤트가 끝날 때까지 알파벳 박스 | **아트 미납**(`pending:true`, 저주 이벤트 7종) + 로더는 `pending` 을 요청 안 함 → 영구 폴백. 이벤트 진입 시 초상을 먼저 받는 코드도 없었다 | 7종 그림(§3), 이벤트 진입 시 초상 우선 요청(`priority 9`), 실패 시 재시도 |
| C | 상점 일부 유물이 알파벳 박스 | ① 유물 `pending` 23종(저주·이벤트 유물) ② **v2 신규 유물 12종은 매니페스트에 항목 자체가 없었다**(`relic_fever_dial` … `relic_copy_stamp`; 가짜 16×16 폴백) | 35종 모두 그림 + 매니페스트 항목 12개 추가, 상점 진입 시 유물·소모품 우선 로드 |
| D | 적 2종(`alien_hex_slug`·`alien_jinx_peddler`) 폴백 | 아트 미납(`pending`) | 2종 그림 |
| E | 첫 접속 로딩 정지 | 개별 요청 **타임아웃 없음**(`Promise.all` 이 한 요청에 영구 대기 가능) · 시작 때 매니페스트·JSON `fetch` 에 타임아웃 없음 · 에셋 ~800개를 한꺼번에 브라우저 큐에 넣어 **급한 요청(지금 화면의 초상)이 수백 개 뒤에 줄 섬** · 서버가 정적 파일을 **압축 없이, ETag 없이**(`no-cache` JS/JSON 은 재방문마다 전부 재전송) 내려줌 | §2 |

## 2. 로더·서버 변경

- `src/client/assets.js`: 개별 요청 **타임아웃 8초**(실패 처리 후 폴백으로 계속 — `load()` 는 항상 끝난다) · **동시 요청 32개 상한 + 우선순위 큐**(`load(filter, { priority })`, 대기 중인 것은 올릴 수 있음) · 같은 에셋 중복 요청 제거·이미 받은 것은 재요청 안 함 · 실패 시 **백오프 재시도**(1.5초·3초, 최대 2회; 성공하면 `get()` 이 자동으로 실물을 준다) · 타임아웃 뒤 늦게 도착한 이미지도 반영 · `stats()`·`busy()`.
- **폴백 모양**: 알파벳 대신 종류별 공용 실루엣(`placeholderOps` — 외계인·유물 보석·이벤트 포털 눈·소모품 병·코인·아이콘 판·배경 띠, trip32 팔레트). 스펙(`placeholderSpec`)의 계약은 그대로.
- `src/client/main.js`: 시작 `fetchJson` 15초 타임아웃 + 1회 재시도(4xx 제외) · 우선 묶음에 `species` 추가 · 백그라운드를 "초반에 보이는 것(유물·소모품·이벤트·적·초상) → 나머지" 2단으로 · 전투 시작 로드는 `priority 8`.
- **전투 진입 지연(부수 발견)**: 전투 씬이 코인 에셋 394장 전부(대부분 쓰지도 않는 엠블럼)를 받을 때까지 기다렸다 — 느린 망·바쁜 머신에서 첫 전투가 수 초 멈춘다. 이제 **몸체 + 이번 주머니 코인의 두 면 엠블럼**만 기다리고(`battle/need_art.js`), 나머지 코인은 뒤에서(`priority 5`) 받으며, 대기에도 **5초 상한**을 둔다(늦는 에셋은 폴백으로 시작해 도착하면 바뀐다). 튜토리얼 전투가 뜨는 데 걸린 시간(로컬, 두 번 평균): 전 ~1.8초 → 후 0.7초 (중간 버전에서 JS 동시 요청 상한 8개가 메인 스레드 처리량을 깎아 ~6초까지 느려졌다가 상한 32 + 이 변경으로 해소).
- `src/server/server.js`: 텍스트 계열(`.js .json .html .svg …`) **gzip**(메모리 캐시) + **ETag/304** + `Vary: Accept-Encoding`. PNG 는 압축 안 함(`max-age=3600` 유지). 테스트 `test/server/static_cache.test.js`.
- 이벤트 장면(`scenes/event.js`)·상점(`scenes/shop.js`)이 진입 때 필요한 아트를 먼저 요청한다.

## 3. 새로 만든 아트 (44종)

| 종류 | 수 | 방식 | 파일 |
|---|---|---|---|
| 유물 아이콘 24×24 (저주·전략·이벤트 저주 유물 23 + v2 신규 12) | 35 | 코드 그리기 | `tools/sprites/relics_c.py`·`relics_d.py` → `assets/relics/` |
| 이벤트 장면 64×64 (뒷골목 딜러·연체 독촉장·저주 사찰·불길한 선물·저주 시장·수금 문어의 밤·저주 문신) | 7 | 코드 그리기 | `tools/sprites/scenes_c.py` → `assets/events/` |
| 적 64×64 (주술사 민달팽이·징크스 상인) | 2 | 코드 그리기 | `tools/sprites/scenes_c.py` → `assets/aliens/` |

- **RD Flow 64 를 쓰지 못했다**: 이 환경에서 `kubectl`·`comfyui-direct:8188` 에 접근할 수 없었다(`kubectl` 는 승인 대기, 호스트 이름 해석 실패). 그래서 생명체·장면도 코드로 그렸다. 매니페스트 `source` 를 `rd → code` 로 정정했다(9종). 나중에 RD 로 교체하려면 같은 ID 로 PNG 만 덮어쓰면 된다. 클러스터는 건드리지 않았다(원복할 것 없음). 라이선스 고지는 그대로.
- 확인 시트: `out/art/missing_relics_a.png`·`missing_relics_b.png`·`missing_scenes.png`(+1x). 시트를 열어 3회 이상 고쳐 그림.
- **약한 것(교체 후보)**: `relic_echo_mold`(코인 두 장이 덩어리로 보임)·`relic_oily_rag`·`relic_dull_dial`·`relic_moon_mask`(초승달 대비)·`relic_lead_lining`·`relic_chalk_line`·`relic_echo_locator`(1x 에서 식별 약함), `event_curse_shrine`(큰 코인이 도넛처럼), `alien_hex_slug`(모자 끝), `alien_jinx_peddler`(회색 짐).

## 4. 전수 대조 결과 (`node tools/asset_audit.mjs`)

참조 출처: 콘텐츠 `data/v2`·`data` 의 `art`/`sprite`/`portrait` 필드, `src/client` 문자열 리터럴, 조립 규칙(`coinrender.assetIdFor`·코인 두 면 엠블럼·종족 초상·보스 초상).

| | 작업 전 | 작업 후 |
|---|---|---|
| 매니페스트 항목 | 813 | 825 (+유물 12) |
| `pending`(아트 미납) | 32 | 0 |
| 폴백으로 보이는 참조 에셋 | 44 (미납 32 + 매니페스트 없음 12) + 늦게 받는 종족 6 | **0** |
| 매니페스트에 없는 ID | 12 | 0 |
| 파일 없음 | 0 | 0 |
| 의도된 폴백 목록(`INTENDED_FALLBACK`) | — | 비어 있음 |

게이트: `test/assets/asset_coverage.test.js` — 폴백 박스 0 · ID 오타 0 · 파일 없음 0 · 해제 누락 0 · PNG 크기가 프레임의 정수배. 새 아트가 늦으면 `pending:true` 로 두는 대신 `INTENDED_FALLBACK` 에 사유와 함께 등록해야 한다(그러면 공용 실루엣으로 표시).

## 5. 첫 로딩 전/후 (`tools/art1_load_probe.py`)

새 브라우저 컨텍스트·캐시 끔·CDP 네트워크 제한(fast = 지연 40ms·1.5MB/s, slow = 150ms·250KB/s). 같은 머신에서 다른 작업이 돌아 **±3~5초 흔들린다**(전/후를 번갈아 2회 측정한 값 포함).

| 측정 | 네트워크 | 준비(s) | 준비 시 요청 | 준비 시 MB | 타이틀 종족 | 전체 완료(s) | 총 요청 | 총 MB |
|---|---|---|---|---|---|---|---|---|
| 전 | fast | 6.3 / 11.3 | 1042 | 5.29 | **폴백** | 96.5 / 102.4 | 1043 | 6.44 |
| 후 | fast | 9.8 / 12.1 | 447 | 2.99 | 실물 | **24.9 / 30.8** | 1087 | 4.26 |
| 전 | slow | 29.7 | 1044 | 5.28 | **폴백** | 120.4 | 1045 | 6.44 |
| 후 | slow | 23.8 | 448 | 3.00 | 실물 | **49.2** | 1088 | 4.26 |

- 준비(타이틀 상호작용 가능) 시간은 고만고만(느린 망에서 −20%), **준비 시 전송량 −43%, 전체 완료 시간 1/3~1/4, 총 전송량 −34%**(gzip).
- "준비 시 요청 447" 중 에셋은 ~175개(UI·아이콘·이펙트·로고·종족·코인 몸체)이고 나머지 ~270개는 **번들링되지 않은 ES 모듈·JSON** — 지연이 큰 망에서 첫 로딩의 대부분은 이 요청 폭포다. 프로덕션(Cloudflare 경유 HTTP/2)에서는 완화되지만, 더 줄이려면 모듈 번들링(`esbuild` 등)이 필요하다(의존성 0 정책과 충돌해 이번에는 하지 않음).
- 로딩 정지 재현은 못 했다(요청이 영영 안 끝나는 경우는 서버 쪽 일시 지연으로 추정). 대신 어떤 요청이든 8초(에셋)·15초(JSON)에서 끊고 진행하도록 막았다.

## 6. 재현·검수

```
node tools/asset_audit.mjs            # 폴백 박스·ID 오타·파일 없음 (0 이어야 함), --md 로 표
node tools/art1_manifest_sync.mjs     # 새 유물 art 항목 추가 + 파일이 생긴 pending 해제(멱등)
bash tools/art1_srv.sh start|stop     # 8304(작업 트리) · 8305(HEAD 스냅샷, 전/후 비교용)
docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_art1.py BASE=http://localhost:8304 [VP=pc|port]
docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/art1_load_probe.py BASE=... NET=fast|slow TAG=...
```
캡처(`out/art1/`): `pc_title_first`·`pc_hub`·`pc_species`·`pc_shop_relics`·`pc_codex_relics`·`pc_event_dealer`(+저주 이벤트 6종)·`pc_event_fallback`(실패 시 폴백 실루엣)·`pc_event_recovered`.
