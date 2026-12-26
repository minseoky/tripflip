# pixelize — AI 생성 이미지 → 팔레트 픽셀아트 후처리

Pillow + numpy 만 사용. 팔레트는 `palette/trip32.hex`(ART_BIBLE §2 정본 32색, P00~P31, 변경 금지·전 에셋 공용). 램프(§2.1)는 `palette/trip32_ramps.json`. 구 `rlyeh32` 는 `palette/deprecated/`.

```
python3 tools/pixelize/pixelize.py in.png out.png --profile enemy [--grid N] [--palette P] [--no-outline] [--margin 0.03] [--preview 4]
python3 tools/pixelize/score.py a.png b.png ... [--top N] [--json] [--no-occupancy]
python3 tools/pixelize/sheet.py sheet.png a.png b.png ... [--scale 4] [--cols 6]
python3 tools/pixelize/sample.py                              # 대표 시험 원본 12장 → out/px3/, out/px3_sheet.png
python3 tools/pixelize/batch.py manifest.json [--raw assets_raw] [--out assets] [--top 3] [--sheet s.png] [--only id,id]
python3 -m unittest discover -s tools/pixelize/tests -v      # 저장소 루트에서
```

## flat 모드 (기본, `flat.py`) — T5 "군집 먼저, 축소 나중"
detail 은 면적평균으로 먼저 줄인 뒤 팔레트에 매핑해 경계 안티앨리어싱 색이 엉뚱한 팔레트 색(노랑·분홍)으로 떨어져 얼룩이 생겼다. flat 은 원본 해상도에서 색 영역을 먼저 단순화하고 **라벨 맵**을 다수결로 줄인다.
1. 키잉(detail 과 동일 flood-fill) → 피사체 bbox 를 작업 해상도(목표의 ≤8배)로 축소. 색은 전경을 `core`(2)px 침식한 안쪽에서만 평균하고 경계 셀은 이웃 안쪽 색으로 채운다(배경색 혼합 제거).
2. 평탄화: 메디안(5·boss 7·card 7) → Lab 양방향 평균(σ 10, 카드 14, 배경 8; 2회).
3. K-means++(Lab, 시드 0; 캐릭터 11·boss 12·카드 14·bg/event 18) → 가까운 군집(ΔE<12) 병합 → **전이 군집 제거**(두 군집·키잉된 배경색 사이 선분 위의 얇은 띠 = 안티앨리어싱) → trip32 최근접 매핑, 서로 이웃한 비슷한 팔레트색(ΔE<8)은 큰 쪽으로 병합. 메디안이 지운 얇은 선·점의 원본 색도 군집 후보에 넣는다.
4. 다수결 다운샘플(정확한 면적 평균 `area_resize` — PIL BOX 는 1px 선을 놓친다). 셀 안 가장 어두운/밝은 군집이 면적 ≥20%(얼굴 영역 = 상단 40%, 초상화 70%; 몸은 30/40%)이고 명도차 ΔL>25 이면 그 라벨 우선(minority bias), 필터에 지워진 얇은 선은 10~12% 만 있어도 보존, 주변과 명도 대비가 큰 얇은 셀은 알파도 살린다.
5. 정리(≤2px 조각 흡수, 고립 점·구멍) → 램프 최암색 선택적 아웃라인(외곽만).
6. 카드·bg·event: 키잉 없이 같은 방식(얇은 선 보존 끔). `--checker`(bg/event): 셀의 두 최다 라벨이 35~65% 이고 가까운 색이면 체커 디더 2단.
- **T7 해상도 상향**: 크기는 `profiles.json` 이 단일 출처(`tools/assets/sizes.py`). 캐릭터 K=14~15(구 11~12)·메디안 7·정리 면적 3·얼굴/몸 minority 임계(dark/light 0.30, thin 0.20)로 96px 에서 점 노이즈를 줄였다. 실루엣 가장자리 셀의 minority(안티앨리어싱 흰 점)는 최빈 라벨로 되돌린다(`_drop_edge_bias`).
- **전체 프레임 초상화(`portrait`, `"frame": true`, `run_flat_frame`)**: img2img 초상화(1024)를 키잉 없이 정사각 전체로 변환한다. 모서리 배경색 flood-fill 로 배경을 구해(피사체 안의 같은 색은 보존) 피사체만 군집·다수결 축소하고, 배경은 팔레트 최근접 **한 색 한 라벨**로 채운다(조각난 얼룩 0). 윤곽선은 피사체 바깥에만(프레임 가장자리·하단 크롭엔 없음), 배경과 거의 같은 피사체 셀은 배경 라벨로 합친다. 결과는 완전 불투명.
- 도구: `variant_sheet.py in.png out.png --profile portrait '{}' '{"median":5}'`(파라미터 변형 나란히 비교, 병렬), `tools/por_sheet.py`(원본|구 48px|새 96px 시트), `tools/t7_samples.py`·`tools/t7_shots.py`(새 크기 샘플 설치·스크린샷·복원).
- CLI: `pixelize.py in.png out.png --profile enemy [--mode flat|detail|legacy] [--k 11] [--sigma 10] [--median 5] [--checker]`. 파라미터 기본값은 `flat.py DEFAULTS` + `profiles.json` 의 `"flat"`.
- **초상화**: `pixelize.py master.png out.png --profile portrait --crop-head` 또는 `flat.portrait_from_master(img, 96)`. 주 피사체(가장 큰 연결 성분) bbox 상단 `head_frac`(기본 0.55; 치비는 얼굴이 ~55% 까지 내려와 지시서의 42% 는 모자만 남긴다. 머리 폭이 더 넓으면 정사각을 넓힘)을 가로 중심으로 자른다. 잘린 아래쪽엔 윤곽선을 두지 않는다.
- **참조 팔레트**: `palette_report.py master.png -n 8` / `dominant_palette()` → 주요 trip32 색·머리·옷·피부 추정 JSON.
- 도구: `flat_sheet.py`(원본|detail|flat 비교 시트), `variant_stats.py`(t4 변형 N0/N2/P0 별 통계). `collect.py` 기본 모드 flat(`--detail-pixelize`, `--legacy-pixelize`).
- 한계: 구겨진 은박·털·잔디 같은 고주파 질감은 평탄화로도 남는다(σ·메디안을 올리면 눈·입도 약해짐). 가까운 두 색(피부/머리 연한 갈색)이 한 군집으로 합쳐질 수 있다.

## detail 모드 (`detail.py`) — T4
`pixelize.py --mode detail|legacy`(기본 detail). 눈·입 같은 작은 디테일을 살리려고 격자 복원·다수결·k-means 를 쓰지 않는다.
1. **키잉**: 모서리 4곳+변 중앙의 중앙값을 배경색으로, RGB 거리 `tol`(38) 이하를 테두리 flood fill(피사체 내부의 같은 색은 유지, 팔 사이 틈은 외부와 이어진 경우만 배경). 안티앨리어싱 가장자리는 `tol·1.7` 안에서 2px 확장 제거. 알파 입력이 있으면 그대로 사용.
2. **축소**: 채도 `sat`·대비 `con` 보정 → bbox 를 프로필 크기(가장자리 1px=아웃라인 자리)에 비율 유지로 최대 확대 → 알파 가중 면적평균(BOX). 색은 전경을 `core`(2)px 침식한 안쪽에서만 샘플(헤일로 방지), α>`alpha_thr`(0.4) 이진화. 3×3 언샤프(`sharp`)로 눈 윤곽 보존. 발 y 정렬(char), portrait 는 중앙. card/bg/event 는 키잉 없이 중앙 크롭 전체 축소·불투명·아웃라인 없음.
3. **양자화**: Lab 최근접, 사용 빈도 상위 K 색(캐릭터 12·카드 14·bg 20; 이웃과 대비가 큰 픽셀의 색은 가중 `salient`)만 허용.
4. **정리**: 4-이웃이 모두 같은 다른 색인 점·8-이웃 스펙클 제거(ΔL>35 인 눈동자·하이라이트는 보존), 1px 구멍 메우기, 알파 0/255.
5. **아웃라인**: 램프 최암색 선택적 아웃라인(§3) 후 아웃라인 색을 보호하며 색 상한 재적용.
프로필별 기본값은 `profiles.json` 의 `"detail"`(sat 1.05·con 1.1·sharp 1.0, portrait 0.8, card 0.5, bg/event 0). CLI 덮어쓰기: `--sat --con --sharp --tol --max-colors`.
- API: `detail.process_detail(img, profile, palette, params) -> RGBA`, `detail.pixelize_detail(...) -> (P 이미지, info)`(collect 가 사용).
- `detail_sheet.py sheet.png --profile enemy [--variant sat=1.0,sharp=0.8 ...] files...`: 원본|결과×N 비교 시트(파라미터 조정용).
- `score.detail_preservation(ref, out)`: 국소 대비가 큰 작은 영역(눈)이 출력에 남은 비율(0~1). collect 가 `score.detail` 로 기록. `collect.py --legacy-pixelize` 로 이전 방식.
- 한계: 배경과 비슷한 색의 피사체 가장자리·원본에 포함된 광륜/그림자는 피사체로 남는다(단색 배경 생성 필요). (T7 이전) 48px 초상화는 얼굴이 작으면 눈이 2~3px 로 뭉개져 96px 로 키웠다(상반신 대신 얼굴 클로즈업 프롬프트 권장). 얇은 부속품은 α 임계 0.4 로 일부 유지.

## 알고리즘 — legacy (docs/RESEARCH_PIXEL.md §2.2)
1. **배경 키 제거**: 모서리 4곳 색과 CIELAB ΔE<12 이고 가장자리에서 flood fill 로 이어진 영역만 투명(흰/회/녹 단색·완만한 그라데이션 모두). 입력에 알파가 있으면 그대로 사용.
2. **격자 추정**: 인접 픽셀 차 투영의 자기상관 → 격자 폭(실수), 빗살 점수로 오프셋. 신뢰도(`conf`) < 0.12 면 프로필 기본값(1024px 기준)을 해상도에 비례해 사용. `--grid` 로 강제.
3. **셀 최빈색 다운스케일**: 셀마다 5비트 양자화 히스토그램 최빈색(평균 아님). 경계 번짐은 전경 마스크 침식으로 제외. 전처리로 3×3 median.
3b. **셀 평활(`smooth`)**: 3x3 이웃 중 CIELAB 거리 < ΔE 임계인 셀만 평균(양방향). AI 가 그린 디더링·해칭을 평탄화하고 윤곽(더 먼 색)은 보존.
4. **스프라이트별 적응형 팔레트**: 셀 색 병합(ΔE `merge`) → 그 스프라이트의 색을 k-means(LAB, 시드 0, K=`kmeans`)로 군집 → 군집의 가중 중앙값을 전역 팔레트 최근접색에 매핑(같은 색에 걸린 군집은 병합). 평균 대신 중앙값을 쓰는 이유: 가장자리 번짐에 평균이 끌려 색상이 밀림(예: 네온 녹→노랑).
5. **정리**: 3x3 다수결(`major`회; 점·비선형 2이웃 픽셀 치환, 아웃라인색·1px 선 보존) → 고립 제거 → 면적 ≤ `blob` 블롭 병합/삭제.
6. **크롭·맞춤**: 피사체 bbox 크롭 → 캔버스에 비율 유지로 맞춤(확대는 정수배 최근접, 축소는 상자 최빈값). 같은 정리 재적용.
7. **아웃라인**: 바깥 1px, 색은 팔레트 최암색. 원본이 이미 최암색 외곽선(경계 60%↑)이면 안쪽 경계만 보정해 이중 외곽선을 피한다.
8. **저장**: P 모드 PNG, 인덱스 0 = 투명(알파 0/255 만), 팔레트색은 인덱스 1..32.

## 프로필 (`profiles.json`, ART_BIBLE §4·§5.4·§2.2 정본)
| 프로필 | 출력 | bg | 아웃라인 | 발 y | 색 상한 | K | 비고 |
|---|---|---|---|---|---|---|---|
| card | 112×80 | key:auto | O | — | 18 | 12 | 피사체 contain, 투명 배경 |
| enemy | 96×96 | key:auto | O | 90 | 15 | 11 | 왼쪽 바라봄은 **생성 프롬프트**가 책임, 후처리는 정렬만 |
| elite | 112×112 | key:auto | O | 106 | 15 | 12 | |
| boss | 160×160 | key:auto | O | 153 | 16 | 13 | |
| player | 96×96 | key:auto | O | 90 | 15 | 11 | 오른쪽 바라봄(프롬프트), `player_sheet.py` 가 4프레임 시트화 |
| portrait | 96×96 | frame | O | — | 15 | 12 | **키잉 없는 전체 프레임**, 배경은 단색 면 한 라벨(`"frame": true`) |
| master | 128×128 | key:auto | O | 120 | 16 | 12 | 재사용 라이브러리 마스터(탑다운·초상화 파생 기준) |
| bg | 640×360 | none | X | — | 20 | 16 | direct: 중앙 크롭→바이리니어 축소→k-means. `--checker` 로 체커 디더 2단 허용 |
| event | 640×200 | none | X | — | 20 | 16 | bg 와 동일 |
| tile | 16×16 | none | X | — | 10 | 8 | direct, cover |
| icon | 16×16 | key:auto | O | — | 6 | 5 | AI 금지(실험용) |

공통: merge ΔE 10, major 2, smooth 45(캐릭터). `kmeans ≤ max_colors` 이고 마지막에 `limit_colors` 가 사용 색을 상한까지 병합(아웃라인 색 보호).
- **선택적 아웃라인(§3-2)**: 바깥 1px 링의 색 = 맞닿은 4방향 내부 픽셀이 속한 **램프의 최암색**(`outline_table`: 피부 P22·금속 P11·심해 피부 P07·보라 P23·빨강 P21·바다 P00·나무 P22·노랑 P30·초록 P07), 다른 램프가 만나면 더 어두운 쪽. 원본이 이미 어두운 외곽선을 가졌으면(경계 60%↑) 안쪽 이웃 램프로 다시 칠한다(이중 외곽선 없음).
- **크로마키**: `--bg key:auto`(모서리 색) · `key:white|green|magenta|#rrggbb`. 녹/마젠타 키는 가장자리 번짐(spill)을 제거해 네온 핑크·라임으로 양자화되는 것을 막는다.
- **네온 경고**: P05·P25·P26·P19 비율이 10% 를 넘으면 `info["warnings"]` 에 기록(`neon_ratio`).
- 옵션: `--bg`, `--kmeans K`, `--major N`, `--smooth ΔE`, `--cell`, `--merge ΔE`, `--max-colors N`, `--checker` (모두 프로필 값을 덮어씀).
- `compare.py` 는 이전 설정과 현재 설정을 비교하는 T2 도구(구 프로필 크기 가정이 남아 있을 수 있음).

## 매니페스트 (batch.py)
```json
{"assets": [
  {"id": "enemy_goblin", "profile": "enemy", "dir": "enemies",
   "prompt": "pixel art, goblin ...", "model": "animagine-xl-4.0+pixel-art-xl",
   "seeds": [1, 2, 3, 4],
   "pixelize": {"grid": 8, "outline": true, "margin": 0.03}}
]}
```
- 원본은 `assets_raw/<id>_<seed>.png` (seed 는 숫자, id 에 `_` 허용). `seeds` 생략 시 일치하는 모든 시드.
- `dir`: `assets/<dir>/` 하위 폴더. `pixelize`(선택): grid/outline/margin 덮어쓰기.
- 출력: 최고점 `assets/<dir>/<id>.png`, 차점 `<id>.alt1.png`, `<id>.alt2.png`(`--top` 최대 3) + `<id>.json`.
- 메타 JSON: 매니페스트 항목 전체(prompt·model·seeds·추가 키 LoRA/negative/license 등 그대로) + `chosen_seed`, `palette`, `postprocess`(격자·신뢰도·아웃라인·고립 전후·색 수), `score`, `candidates`(시드별 점수), `processed_at`.

## 점수 (score.py)
스펙클 지수(4방향 모두 다른 색인 픽셀 비율)·영역 평탄도(같은 색 4-연결 성분 평균 면적)는 참고 수치로만 출력(총점 미반영). 고립 픽셀(.30, `exp(-30·비율)`) · 가장자리(.25: 돌기·떠다니는 조각·구멍·반투명·끊긴 외곽선) · 점유율(.20: 불투명 15~80%, 프레임 접촉 ×0.7) · 색 수(.15: 6색 이상 만점, 28 초과 감점) · 팔레트 적합(.10). 100 점이 "좋은 그림"은 아니다 — 깨끗함만 본다. 상위 N 후보는 `sheet.py` 로 눈으로 최종 선별할 것.

## 튜닝 가이드
- **격자가 틀리게 잡힘**(`grid_source: auto` 인데 결과가 번짐/모자이크): `--grid` 로 직접 지정. 원본이 격자를 못 지키는 이미지는 `conf` 가 낮아 기본값이 쓰인다.
- **색이 칙칙/파스텔로 쏠림**: 팔레트에 없는 색상대. 프롬프트를 팔레트 계열(청록·슬라임 녹·보라·핑크)로 맞추거나 `L_WEIGHT`(명도 가중, 1.5)를 조정.
- **평탄면이 얼룩덜룩**: `--smooth`(기본 45)·`--merge`(기본 10)를 올리거나 `--kmeans` 를 줄인다. 디테일이 뭉개지면 내린다(0=끔).
- **배경이 남거나 피사체가 깎임**: `--key-thr`(기본 12). 흰 피사체+흰 배경은 녹색 단색 배경으로 생성하는 것이 안전.
- **노이즈가 많은 원본**: 기본 median 이 켜져 있다. 디테일이 날아가면 `--no-denoise`.
- **작은 크기(icon)에서 얼굴 등 디테일 손실**: 상자 최빈값 축소의 한계. 소재를 단순하게 생성하거나 `--grid` 를 키워 셀을 거칠게 잡는다.
- 스프라이트가 캔버스보다 작으면 정수배 확대(픽셀 크기가 2~3px 이 됨). 픽셀 크기를 에셋 간 통일하려면 `--grid` 로 프로필별 일정하게 고정하고 `--margin` 을 조정한다.
