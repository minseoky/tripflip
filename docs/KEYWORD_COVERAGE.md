# 키워드 설명 적용 범위 감사 (K10)

배경: 사용자 보고 "'축복' 키워드가 아직 무슨 뜻인지 안 나온다". K8 의 키워드 시스템(사전 74개 · 본문 강조 `drawKeywordText` · 옆 패널 `drawKeywordPanel`)은
전투·코인 툴팁·도움말·도감 일부에만 붙어 있었고, 종족 선택 같은 화면의 게임 텍스트("전투 시작 시 축복 2.")는 평문이었다.
방법은 K8 과 같다: 본문은 청록 점선 밑줄, 가리키기/길게 누르기/포커스 시 옆에 패널(최대 5개, 화면 안 배치).
새 헬퍼(`src/client/keywords/draw.js`): `keywordPanelTip(texts)`(tipRegion 콘텐츠 = 패널만), `hasKeywords(texts)`.

범례 — 강조: 본문 밑줄 / 패널: 호버·길게 누르기 패널. ✓ 이미 있음, ● 이번에 추가, — 해당 없음.
검증: `tools/smoke_k10.py`(Playwright, `?debug=1` 훅 `__tf.kwPanel`·`__tf.tipLast`), 캡처 `out/k10/*.png`, 정적 감사 `test/client/keyword_coverage.test.js`.

## 화면별 표

| 화면 | 파일:줄(변경 후) | 텍스트 출처 | 강조 | 패널 | 상태 전→후 |
|---|---|---|---|---|---|
| 종족 선택 — 종족 설명 | scenes/speciesselect.js `desc` 영역 | species.desc | ● | ● (호버/길게) | 평문 → 강조+패널 |
| 종족 선택 — 시작 유물 이름·텍스트 | speciesselect.js 시작 유물 줄 | relic.name/text | ● | ● 유물 툴팁(이름+텍스트)+패널 | 평문 → 강조+툴팁+패널 |
| 종족 선택 — 잠긴 종족 해금 문구 | speciesselect.js | 업적 name/text | ● | ● | 평문 → 강조+패널 |
| 종족 선택 — 도즈 문구·"난이도(도즈)"·"시작 유물"·"시작 주머니" 라벨 | speciesselect.js | doses[].text, 고정 라벨 | ● | ● | 평문 → 강조+패널 |
| 종족 선택 — 시작 주머니 코인 | gfx/coins.js `drawCoinTip` | 코인 면 text | ✓ | ✓ | 유지 |
| 런 HUD 유물·소모품 아이콘 (맵·보상·상점·휴식·이벤트 상단 줄) | runscreens/hud.js `refresh` → widgets `tipRegion` 배열 | relic/item name·text | ✓ | ✓ | 이미 동작(캡처로 확인: HUD 유물 호버 → 「축복」 패널) |
| 런 맵 — 보스 바이브 | scenes/runmap.js | enemy.vibe.text | ● | ● | 평문 → 강조+패널 |
| 런 맵 — 노드 호버 | runscreens/model.js `nodeLines` → `tipRegion` 배열 | 노드 설명 | ✓ | ✓ | 유지 |
| 보상 — 정예 자동 유물 패널 (`drawAutoRelic`) | scenes/reward.js | relic.text | ● | ● | 평문 → 강조+패널 |
| 보상 — 보스 3택1 유물 / 소모품 행 (relicPicker·itemPicker) | runscreens/picker.js `renderRow`·`renderTip` | relic.text/cost, item.text | ● | ● (행 호버·터치 선택) | 평문 → 강조+패널 |
| 보상 — 코인 카드 | runscreens/cards.js, picker `renderCoinCol` | 코인 면 text | ✓ | ✓ (코인 툴팁) | 유지 |
| 상점 — 상품·서비스 상세 | scenes/shop.js | coin/relic/item/svc text | ✓ | ✓ | 유지(K8) |
| 휴식 — 선택 카드 설명·결과 문구 | scenes/rest.js `restTips`·`drawResult` | 고정 설명, 강화 전후 면 text | ● | ● | 평문 → 강조+패널 |
| 이벤트 — 본문·결과 문구·효과 요약 | scenes/event.js `evTips`·`drawLeft`·`drawRight` | events[].text/resultText, 효과 pill | ● 본문·결과 / pill 은 패널만 | ● | 평문 → 강조+패널 |
| 이벤트 — 선택지 라벨 | scenes/event.js `renderChoice` | choices[].label | ✓ | ✓ | 유지(K8) |
| 결과 — 해금 카드(종족·코인·유물·업적) | scenes/result.js `syncCardTips`, meta/unlockcards.js `text` | species.desc / coin 앞·뒷면 / relic.text / ach.text | 툴팁 안 강조 | ● 카드 호버 툴팁+패널 | 이름만 → 이름+설명 툴팁+패널 |
| 허브 — 하단 팁 | scenes/hub.js | flavor.tips[] | ● | ● | 평문 → 강조+패널 |
| 허브 — 종족 이름표·이어하기 카드·기록 | scenes/hub.js | 이름·숫자 | — | — | 키워드 없음(허용 목록) |
| 일일 도전 — 도즈 문구 | scenes/daily.js | doses[].text | ● | ● | 평문 → 강조+패널 |
| 계정 | scenes/account.js | 닉네임·숫자·고정 문구 | — | — | 허용 목록 |
| 통계 | scenes/stats.js | 종족 이름·숫자 | — | — | 허용 목록 |
| 설정 | scenes/settings.js | 고정 설명 | — | — | 허용 목록 |
| 도움말 — 규칙 슬라이드·용어 사전 본문 | scenes/help.js | HELP_CARDS.text, concepts body | ● | ● | 평문 → 강조+패널 |
| 도움말 — 키워드 탭 | keywords/glossary_tab.js | 사전 74개 | — | 전체 | 유지(K8) |
| 도감 — 코인·유물·소모품·종족 설명·적 패턴 | scenes/codex.js | text/desc/mechanic | ✓ | ✓ | 유지(K8) |
| 도감 — 적 배드 바이브 줄·로어·적 대사/flavor | scenes/codex.js | vibe.text, lore.json | ● | ● (로어 쪽 하단 패널) | 평문 → 강조+패널 |
| 도감 — 업적 | scenes/codex.js `renderAch` | ach.text | ✓ | ✓ | 유지(K8) |
| 코인 상세 · 주머니 보기 · 유물 보기 | scenes/{coindetail,pouchview,relicview}.js | 코인/유물 text | ✓ | ✓ | 유지(K8) |
| 전투 — 손패 코인·의도·상태·유물 줄·소모품·자원 | battle/tips.js | 코인/적/유물/상태 text | ✓ | ✓ | 유지(K8); 유물 줄·소모품 호버는 캡처로 재확인 |
| 전투 — 자원 숫자·배너·적 이름·원인 말풍선 | battle/{hud,overlay,stage,res_hud}.js | 숫자·고정 라벨 | — | — | 허용 목록(자원 호버 설명은 tips.js) |
| 업적 토스트 | meta/achwatch.js, result.js `say` | 업적 이름만 | — | — | 이름만(설명은 도감·해금 카드 툴팁) |
| 튜토리얼·해설 카드 | tutorial/*, explain/card.js | 해설 본문 | ✓ | ✓ | 유지(K8) |
| 크레딧·타이틀·부트·로그인 | scenes/{credits,title,boot,login}.js | 고정 문구 | — | — | 허용 목록 |

## 의도적으로 키워드 처리하지 않은 것
- **분위기 대사/설명문(flavor)**: 상점 인사·휴식 대사·유물/코인/적 flavor·퀴트 등은 `주머니`·`테이블` 같은 낱말이 섞여 있어도 규칙 설명이 아니므로 밑줄을 치지 않는다(가독성).
  단, 도감 로어·flavor 는 하단 패널 대상.
- **막 제목/부제**("용해하는 버섯 달" 의 `용해` 등 우연 일치).
- **태그 키워드**(`tag_*` 8개)는 K8 설계상 패널에서 제외(`keywordsFor` 의 `tags:false`) — 사전(도움말 키워드 탭)에서만.
- **사전 전용(게임 데이터 텍스트에 나오지 않음)**: `vanish`·`retain`·`cleanse`. **적 의도류**(`intent_*`)와 `summon`은 해당 적/의도가 나올 때 전투·도감에서 뜬다(스모크는 `intent_attack` 만 실측).

## 정적 감사
`test/client/keyword_coverage.test.js` — `src/client` 에서 `drawText/wrapText/drawTextScaled` 를 부르는 모든 파일이 (a) `keywords/` 헬퍼 사용, (b) `tipRegion` 배열 경로, (c) 사유가 적힌 허용 목록
중 하나에 들어 있어야 한다. 새 파일이 텍스트를 그리기 시작하면 테스트가 분류를 요구한다.

## 런타임 감사
`node tools/k10_sources.mjs`(사전 키워드별 대표 유물/소모품/코인/적/이벤트 선택)로 `out/kw_sources_k10.json` 을 만든 뒤 `tools/smoke_k10.py` 가
경로별로 호버/길게 누르기 → `__tf.kwPanel`(패널에 뜬 id) 또는 `__tf.tipLast`(툴팁 본문)를 읽어 확인한다.
경로: 상태 아이콘(전투) → HUD 유물·소모품 → 전투 손패 코인 → 이벤트 선택지 → 전투 더미 아이콘 → 종족 선택 설명/유물/라벨/도즈.
결과는 `out/k10/kw_coverage_<pc|mobile>.json`.
