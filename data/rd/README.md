# RD Flow 64 캡션·생성 파이프라인 (`data/rd/`)

정본 규격은 `docs/ART_BIBLE.md §4.2~§4.6`(워크플로·캡션 템플릿·품질 게이트), 캡션 문체 규칙은 `docs/RD_PROMPTING.md`.
이 폴더의 JSON 은 **산출물**이다. 캡션 정본은 `tools/rd/captions/*.py`(파이썬 데이터) 이고 `tools/rd/gen_captions.py` 가 검사 후 JSON 으로 쓴다.

## 파일
| 파일 | 내용 | 항목 수 |
|---|---|---|
| `captions_aliens.json` | 일반 적 30 + 정예 12(`elite: true`) | 42 |
| `captions_bosses.json` | 보스 본체 7 + 위성 14 + 다개체 전투 개체 3(`owner`; 신기루 우(허상)·성가대 알토·베이스. 좌(실체)·소프라노는 본체 그림 reuse) | 24 |
| `captions_species.json` | 플레이어 종족 전신 6(오른쪽 바라봄) | 6 |
| `captions_portraits.json` | 흉상: 종족 6 + 보스 7 + NPC 8(`seed_of`·`seed` = 전신 시드 + 1) | 21 |
| `captions_events.json` | 이벤트 일러스트 25(불투명 장면, `opaque: true`, `palette: null`) | 25 |
| `style_test_caps.json` | 2026-12-26 스타일 시험 캡션 6(결과 `out/art/style_test_*.png`) | 6 |
| `picks_<group>.json` | 선별 결과(비전 에이전트가 쓴다, 아래 5단계) | — |

항목 형식(`rd_jobs.py` 가 읽음): `{id: {"caption": str, "palette": [hex…] | null, "note": str, "seed"?: int, …메타}}`.
`palette` 가 null 이면 `palette/trip32.hex` 32색 전체로 잠금. 캐릭터는 ART_BIBLE §4.3.4 잠금 세트(≤ 14색). 캡션에 `background is transparent` 가 있으면 투명 출력, 없으면(이벤트) 불투명.

## 사용법(한 그룹의 한 라운드)
```bash
# 0. 캡션 재생성·검사(단어 120~200, 금지어, 팔레트 ≤14, 외형 블록 공유, 소품 문구 고유성, 색 단어 ⊂ 잠금 세트)
python3 tools/rd/gen_captions.py --check-only      # 검사만
python3 tools/rd/gen_captions.py                   # data/rd/captions_*.json 갱신
python3 tools/assets/build_manifest.py             # data/assets_manifest.json (RD 항목은 캡션이 있어야 status "todo")

# 1. 잡 생성 → queue_rd/<id>[_rN].json (시드 = crc32(id)·10 + 라운드·1000, 캡션 "seed" 가 있으면 그 값 + 라운드·1000)
python3 tools/rd/rd_jobs.py data/rd/captions_aliens.json --out queue_rd --n 8 --round 0 --guidance 3.5 --steps 16
#    일부만:  --only alien_slime_slot,alien_spore_puff

# 2. 클러스터 워커로 보내기 / 받기(이전 게임과 같은 putrd/getrd 스크립트; 결과 = assets_raw/rd/<id>[@rN]_<k>.png + <id>.json)
putrd queue_rd/*.json
getrd assets_raw/rd

# 3. 접촉 시트(행 = 에셋, 열 = 후보 k) → out/rd_pick/<name>_<n>.png + .txt(행 순서 id)
python3 tools/rd/pick_sheets.py aliens_r0 alien_ --rows 6 --scale 3              # 라벨 있음(선별용)
python3 tools/rd/pick_sheets.py aliens_r1 alien_ --suffix @r1 --blind           # 라벨 없음(블라인드 인식 테스트, §4.6.3)

# 4. 선별: 비전 에이전트가 §4.6.1 체크리스트(실루엣·눈·색 수·외곽선·노이즈·구도·방향·톤·캡션 일치·시리즈 일관성)로
#    data/rd/picks_aliens.json 작성: {"round": 0, "picks": {"alien_slime_slot": 3, "alien_spore_puff": -1}, "rounds": {"alien_x": 1}, "notes": {"alien_spore_puff": "눈이 갓 아래로 내려감"}}
#    -1 = 전부 탈락 → 캡션(정본 .py) 수정 → 0 단계부터 라운드 +1 로 반복.

# 5. 수집 → assets/<dir>/<id>.png + <id>.json(seed·round·candidate·colors·off_palette)
python3 tools/rd/rd_collect.py --picks data/rd/picks_aliens.json [--dry]
```
수집 후 `off_palette` 가 0 이 아니면 최근접(Lab) 치환 후 재검수(§2.5). 눈 상자(`eyes`)·애니메이션 띠(`bands`) 기록은 §4.2 6단계·§9.1·§9.6(수집 스크립트 확장 예정, 메모).

## 라운드·후보 수 계획(ART_BIBLE §4.6.2 최소 라운드 기준)
| 그룹 | 항목 | 후보/라운드 | 최소 라운드 | 생성 장수(최소) | 순서·비고 |
|---|---|---|---|---|---|
| 일반 적 `alien_*` (group alien) | 30 | **8** | 2 | 480 | 막 순서(1→2→3). 1라운드 합격이어도 2라운드로 더 나은 후보 탐색 |
| 정예 `alien_*` (group elite) | 12 | **8** | 2 | 192 | 일반 적과 같은 시트에 섞지 않는다(오라 없이도 "정예다움" 확인) |
| 종족 전신 `species_*` | 6 | **12** | 3 | 216 | 가장 오래 보는 그림. 전신 확정 → 초상화 |
| 보스 본체 `boss_*` (group boss) | 7 | **12** | 3 | 252 | 본체 확정 → 위성 |
| 보스 위성 `boss_*_sat*` (group boss_sat) | 14 | 12 | 3 | 504 | 본체 픽과 나란히 놓고 색·눈 일치 확인(§4.3.5-2) |
| 다개체 전투 개체 `boss_*_{r,alto,bass}` (group boss_entity) | 3 | 12 | 3 | 108 | 본체(좌·소프라노) 확정 후, 본체 픽과 같은 시트에서 선별 |
| 초상화 `portrait_*` | 21 | 12 | 3(NPC 2) | 660 | 전신 픽 옆에 두고 선별. seed = 전신 + 1 |
| 이벤트 `event_*` | 25 | **8** | 2 | 400 | 불투명. 64×64 에서 1~2 오브젝트가 읽히는지만 본다(×3 표시) |
| 합계 | 118 | | | ≈ 2,800 장 | 6장/3초 → 생성 시간 ≈ 25분 + 선별 |

라운드 규칙: 라운드 0 시드 = crc32(id)·10, 라운드 N 은 +N·1000(재현). 3라운드 후에도 합격이 없으면 체형 코드를 바꾸거나 코드 드로잉으로 전환하고 `PROGRESS.md` 에 적는다. 그룹마다 최종 픽으로 블라인드 인식 테스트(§4.6.3, 통과율 ≥ 80%) → `out/rd_blind/<group>.md`.

## 캡션 규칙 요약(생성기가 검사하는 것)
- 120~200 단어 영어, ART_BIBLE §4.3.1 순서([정체]·[외형]·[자세/방향]·[구도]·[배경]·[렌더링]). 금지어: pixel art, pixelated, 64x64, sprite, image, picture, cute, creepy, possibly, appears, seems.
- 외형 블록 공유: 종족 전신 ↔ 초상화(`app`), 보스 본체 ↔ 위성 ↔ 초상화(`core`) 는 글자 그대로 같은 문장.
- 소품 문구(`prop`)는 다른 캐릭터 캡션에 나타나지 않는다(실루엣·기억 분리).
- 색 단어는 잠금 세트 안의 색만(`common.WORD`). 외곽선은 항상 "thin dark purple outline".
- 메커닉 → 외형 약속: 행운 깎기 = 검은(dark purple) 고양이·깨진 편자, 징크스 = 깨진 거울, 저주(hex) = 보라 후드, 글리치 = 어긋난/흩어지는 블록·정전기 줄, 틸트 = 기운 소품(후광·왕관), 용해 = 산 방울, 소환 = 새끼/봉오리, 충전(U) = 레버·추.
- 적 42종은 체형 7종(blob 8·cap 4·orb 1·jelly 6·crystal 8·bug 6·cosmic 9) × 잠금 세트 A 6·B 5·C 6·D 7·E 5·F 7·N 6 으로 실루엣·색이 겹치지 않게 배치. 같은 세트는 같은 조우에 2명 이상 등장시키지 않는다(GDD 편성 규칙).
