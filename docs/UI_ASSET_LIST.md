# UI 에셋 목록 (A2) — TRIPFLIP

생성: `python3 tools/sprites/ui.py` · `logo.py` · `ui_fx.py` (결정론). 검수: `ui_review.py`(시트), `ui_mock.py`(한글 목업), `test_ui.py`(unittest).
모든 PNG 는 trip32 인덱스(P 모드, 알파 0/255), 같은 이름 `.json` 메타(`id,kind,size(프레임 크기),frames` + 항목별 필드). 정본 규격 ART_BIBLE §7·§8·§9.6.

## 1. 9-slice 프레임 (24×24, 코너 8, 가운데 8×8 밴드는 행·열 균일 = 테스트로 보장)
| ID | 용도 |
|---|---|
| `ui_frame_panel` | 일반 패널·대화창 (midnight / deep_purple·violet_2) |
| `ui_frame_popup` | 팝업·모달, 3중 테두리 |
| `ui_frame_tooltip` | 툴팁, 가장 어두운 바탕(void) |
| `ui_frame_neon` | 강조·선택된 패널 |
| `ui_frame_dark` | HUD 띠·오버레이 |
| `ui_frame_warm` / `_cool` / `_danger` | 앞면·골드 / 뒷면·방어 / 배드 트립·저주(코너만 해저드 무늬) |
| `ui_poster_frame` | 이벤트 일러스트 액자(가운데 투명, 코너 보석) |
| `ui_toast` (×3: info·good·warn) · `ui_bubble` | 토스트·말풍선 몸통 9-slice 24×24, 꼬리 `ui_bubble_tail` 10×8 ×2 |

## 2. 버튼·컨트롤
| ID | 크기 | 프레임/상태 |
|---|---|---|
| `ui_button` | 24×24 ×4 (9-slice 8) | **normal, hover, disabled, pressed** — 앞 3개는 렌더러 `BUTTON_STATES`(x=0/24/48)와 그대로 호환, pressed 는 x=72(렌더러에 추가 필요). 눌림은 라벨 1px 아래 |
| `ui_checkbox` | 12×12 ×4 | off, on, hover, disabled |
| `ui_tab` | 24×16 ×3 (9-slice 5) | inactive, active(패널과 이어짐), hover |
| `ui_slider_track` | 8×8 ×2 (바탕/채움, bar 와 동일 규격) · `ui_slider_knob` 10×14 ×2 (코인 모양) |
| `ui_scroll_track` 8×24 · `ui_scroll_thumb` 8×24 ×2 | 세로 9-slice 3 |
| `ui_badge_round` 12×12 ×3 · `ui_badge_pill` 16×16 ×2 (9-slice 5, "한 번 더?"용) · `ui_badge_new` 19×9 |
| `ui_cursor` | 16×16 ×3: default(핫스팟 1,1)·throw(8,8)·forbidden(8,8) |

## 3. 게이지
- 가로 `ui_bar_hp / _block / _mojo / _luck / _trip`: 8×8 ×2(바탕 slice 3 / 채움 slice 2, 렌더러 `HP_FRAMES` 규격 그대로, 채움은 (x+1,y+1,w-2,h-2)). 색: 체력 orange_2, 방어 cyan_3, 모조 violet_3, 행운 yellow_3, 트립 magenta_3.
- **트립 게이지(세로 12칸)**: `ui_trip_gauge_bg_s4` / `_s5`(24×116, 안전선 4·5) — 시안 안전선 + 왼쪽 ▶ 포인터, 오른쪽 눈금(4칸마다 긴 눈금), 안전선 위는 위험 구간(plum/ink 해저드 줄무늬 + 주황·마젠타 글리치 조각). `ui_trip_cells`(10×8 ×8: safe_s0..s3, danger_s0..s3) 를 칸마다 `(CELL_X=9, cell_y(k))` 에 그린다(메타 `cell`, `pitch 9`, `bottom_up`). 단계 규칙(메타 `stage_rule`): s0 trip≤safe(시안) · s1 safe+1..+3(위험 칸 마젠타) · s2 +4..9(안전 칸 바이올렛, 위험 칸 주황) · s3 ≥10(안전 칸 마젠타, 위험 칸 주황+글리치 흰 점). `ui_trip_gauge_stage0..3` = 단계별 완성 예시(값 3/6/9/12).
- 맥동(초당 1회)·텍스트는 엔진.

## 4. 슬롯·아이콘
`ui_slot_relic` 26×26 ×3(normal·hover·empty, 24px 아이콘 오프셋 1,1) · `ui_slot_consum` 28×28 ×3(오렌지 테두리, 오프셋 2,2) · `ui_slot_node` 24×24 ×4 링 오버레이(available·current·visited·locked; 16×16 노드 아이콘을 (4,4) 에) · `ui_coin_slot` 32×32 점선 · `ui_slot_empty` 40×40 점선 · `ui_icon_pouch` 24×24(코인 주머니) · `ui_campfire` 32×48 ×3, 6fps(녹아내리는 네온 촛불).

## 5. 이모트·표정·전환·로딩
- `ui_emote_alert|question|heart|angry|sleep|sweat|star` 16×16 (§9.6: 분노=소용돌이, 약화=땀방울).
- `icon_face_smile|shock|cry|angry|eye|glitch|sleep` 12×12 (assets/icons; A1 의 면 아이콘 `icon_face_h/t/e` 와 이름 충돌 없음).
- `fx_wipe_swirl` 160×90 ×16프레임(30fps, ×4 확대 = 640×360). 0=완전 투명, 15=void 로 완전 덮음. 나가는 전환=정방향, 들어오는 전환=역방향. 선두 띠는 ultra_dark/magenta_3·violet_3(2프레임 교대 → 광과민 한도 내: 가는 띠만).
- `ui_loading_coin` 24×24 ×5(앞→3/4→에지→3/4 뒤→뒤), 핑퐁 10fps.

## 6. 로고 (assets/logo)
`logo_main` 320×96 · `logo_sub` 222×23("코인 던지는 우주 도박꾼", neodgm 16px 비트맵) · `logo_small` 80×16(직접 설계한 9×11 글리프). 시안 3종 비교 `out/art/logo_options.png`(A 버블/세로 줄무늬 · B 멜트/대각+열 물결+드립 · C 튜브/가로 줄무늬) → **A 채택**(가장 읽기 쉬움).
**팔레트 사이클링 인덱스**(`logo_main.json`의 `cycle`): `rainbow` [9,24,27,17,13,20] (글자 줄무늬, 6단계/초) · `glow_core` [10,21,14,18] · `glow_halo` [8,19,12,16] (외곽 네온, 같은 위상으로 순환). 그룹 사이 인덱스 겹침 없음, 외곽선(6)·그림자(0)·눈/소용돌이/코인/하이라이트는 고정색. 정지(효과 줄이기)=phase 0 그대로. 글리치는 런타임(§8·§9.4).

## 7. 메모(문서 모순·후속)
> [메모] ART_BIBLE §12.4.10 은 `ui_button` 3상태(72×24)지만 지시서는 4상태 → 96×24 로 만들고 순서를 `normal,hover,disabled,pressed` 로 둬 기존 `BUTTON_STATES` 와 호환시켰다. 렌더러에 `pressed:{x:72}` 추가 필요. 트립 게이지는 §12.4.10 표에 없어 신설(위 §3).
> [메모] 프레임 코너는 ART_BIBLE §7.1 의 "3-2-1-1-1" 대신 좌우대칭이 되는 계단 (4-2-1-1) 을 썼다(비대칭 코너 방지).
> [메모] Galmuri 는 ☾(U+263E) 글리프가 없다(☀ 는 있음). 텍스트 속 ☾ 는 두부(□) 로 나오므로 **면 아이콘 스프라이트**(`icon_face_*`)를 인라인으로 써야 한다. 목업은 글리프를 빼고 "앞/뒤" 만 썼다.
> [메모] assets/fonts 의 Galmuri woff2 는 PIL(FreeType) 이 직접 못 읽는다("broken table"). `fontTools` 로 ttf 변환(`out/fonts/`, `ui_mock.py` 가 자동)하면 PIL 임계값 렌더가 된다. 목업 폰트 크기: Galmuri11=12, Galmuri9=10, neodgm=16.
> [메모] 목업 검수: 본문 white·보조 mauve_2·비활성 버튼은 **바탕을 deep_purple 로 어둡게 + 글자 mauve_2**(바탕 mauve_1 + 글자 mauve_1 은 읽히지 않아 1라운드에서 수정). 화려한 배경 위 직접 텍스트는 void 그림자 1px 로 충분히 읽히나 정보 텍스트는 패널 위에 둘 것.
