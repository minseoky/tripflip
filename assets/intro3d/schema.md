# INTRO1·INTRO2 씬 데이터 스키마 (timeline.json · glb · 셰이더)

> INTRO3E(2026-12-31) 변경: W6 병합 — 1500 f 평면 정본 `timeline_1500.json`(생성물)·병합 점검·전체 목록 표(§2.5), 기본 트랙 `bag.desk`, 자막 훅 T3 중복 제거.
> INTRO3D(2026-12-31) 변경: C5–C6 트랙(§2.4) — 팔 구간 녹음 `hand.armMelt`(§5.2), 손바닥·손목·소맷부리 물방울 기점, 봉지–점액 결합(`USE_BAGMELT`), 카드 통로 `tunnel.flow`·`tunnel.cards`(뷰 공간 카드 56장 + 접힌 물체 흐름), 물체별 안개 배율 `portal.fogMul`, 책상 봉지 `bag.desk`.
> INTRO3C(2026-12-31) 변경: C7–C8 트랙(§2.3) — 전역 높이 트랙 `lofi.globalHeight`(135→360), 가구 슬라이드·바탕색·도착 바닥 B(카펫 + 번호표)·글림 스프라이트(픽셀 패스 덮기, 정면 채움 순서·돌아서기), 마커 = 글림 실루엣, 자막 훅 T3·T4 슬롯.
> INTRO3A(2026-12-31) 변경: 새 자산(봉투 더미·뒤집힌 액자·쥔 봉지·캔디 b/c 집기·창구·버섯 갓·무그 뒷모습 스프라이트·꺼진 휴대폰 반사) §4.7, 자산 상태 트랙(없으면 기본값), `candies[]`, `silhouetteCanonicalExtra`, 스프라이트 셰이더(§5.8), `lofi.global.height` 기본 135(§5.6.1).
> INTRO2(2026-12-30) 변경: 팔·손 리그(§4.2–4.3 전면 교체), 좌우 손(`hands[]`), 집기 정렬 IK(§4.4), 컵라면 형상·충돌 가드(§4.6), 「칠라스 아트 풍」 lofi(§2·§5.6–5.7), 지표 재정의(§8).

이 문서만 보고 Godot 4 / Unity(URP) 에서 같은 컷을 실시간으로 재구성할 수 있게 쓴다. 정본 구현: `scene/*.js`(three.js r188). 파이썬 참조 구현: `tools/intro3d/timeline_eval.py`(두 구현의 카메라 위치 차는 `frame_metrics` ⑤ 가 매 렌더 검사).

## 1. 좌표계·단위
| 항목 | 값 |
|---|---|
| 손잡이 | 오른손 좌표, **+Y 위**, 카메라는 **-Z** 를 본다(three.js·glTF 와 같음) |
| 원점 | 방 바닥 중심. 방 x ∈ [-1.6, 1.6], z ∈ [-2.0, 2.0], 높이 2.4. 창 벽 = z -2.0 |
| 단위 | 길이 m, 각도: `cam.fov`·`cam.roll`·손떨림 회전·손 포즈·접힘 angle 은 **도**, 셰이더 `room.twist` 는 rad/m |
| 시간 | 프레임 정수(30 fps). 실수 프레임도 평가 가능(잔상·서브프레임) |
| 색 | JSON·코드의 16진수는 sRGB. 조명 계산은 선형(sRGB→선형 변환 후), 마지막에 ACES 근사 톤매핑 + sRGB OETF |
| Godot 변환 | 그대로(+Y 위, -Z 앞). glTF 가져오기 그대로 사용 |
| Unity 변환 | 왼손 좌표 → **z 부호 반전**(glTF 임포터가 자동 처리). timeline 의 벡터를 쓸 때 `new Vector3(x, y, -z)`, 회전 roll 부호도 반전 |

## 2. timeline.json 최상위
| 키 | 형식 | 뜻 |
|---|---|---|
| `meta` | {fps, frames, width, height, seed, logicalGrid} | 30 fps · 450 프레임 · 1920×1080 · PRNG 시드 20261230 · 게임 논리 격자 640×360 |
| `shots[]` | {id, start, end, cutIn, intent} | 편집 단위. `cutIn:true` = 시작 프레임이 하드 컷. S4 는 S3 에서 이어짐(cutIn false) |
| `safeArea.rect1080` | [x0,y0,x1,y1] | 21:9 크롭 안전영역(세로 128..951) |
| `holdFrames` | [448, 449] | 바이트 동일해야 하는 마지막 홀드(게임 첫 장면과 이음 자리) |
| `scene` | 조명·환경 상수 | §6 |
| `post` | {bloomThresh, ghostOffsets} | 블룸 임계(선형 HDR), 잔상 오프셋 프레임 [3, 6] |
| `flicker[]` | {name, shot, frames[], gain[]} | **의도된** 형광등 깜빡임. 그 프레임의 광원 세기 × gain. 지표 ①②③ 예외(프레임과 복귀 +1·+2) |
| `intendedSteps[]` | {name, frame, grid, shadeSteps} | 의도된 단계 변화(픽셀 격자·셰이딩 단계). 지표 예외 |
| `intendedChanges[]` | {name, frames:[a,b], note} | 의도된 연속 변화(예 `side_walls_unfold`: 옆벽이 모서리로 접히며 어둠이 드러남). 지표 ① 은 구간 안 휘도 변화가 한 방향일 때만 예외 |
| `handheld[]` / `handTremor[]` | {axis, amp, hz, phase} | 결정적 손떨림 = Σ amp·sin(2π·hz·f/30 + phase). axis: x,y,z(m) / yaw,pitch,roll(도). **위상이 숫자로 고정** → PRNG 재현 불필요 |
| `handPoses[]` | {name, fingers{index,middle,ring,pinky:[mcp,pip,dip,spread], thumb:[z,roll,flex0,mcp,ip]}} | 손 포즈 라이브러리(도). `hand.pose` 트랙이 실수 인덱스로 이웃 둘을 선형 혼합 |
| `handRestPose` | 정수 | glb 내보내기용 기본 포즈 인덱스 |
| `melt.delays` | {finger: 0..1} | 손가락별 녹기 시작 지연(§5.2) |
| `drips[]` | {finger, frame, grow, color} | 물방울: frame-grow 부터 손끝에서 맺히고 frame 에 떨어져 자유낙하(g = 9.81 m/s²) |
| `candy` | {id, attachFrame, hideFrame, align.range} | 집기: §4.4 |
| `candies[]` | 같은 형식의 배열 | INTRO3A: 캔디 여러 알(C3 세 알). 있으면 `candy` 대신 이것(main.js·collision_check 가 `candyList(tl)`). align 구간은 서로 겹치지 않게 |
| `fold[]` | {id, delay, span, angle} | 물건이 카드로 접힘: §5.3 |
| `audioCues[]` | {name, frame} | **이름만**. 오디오는 영상에 굽지 않는다 |
| `hands[]` | {id, handedness, prefix, melt, restOn?, role} | INTRO2 손 정의. `R`(right, 트랙 접두 `hand.`, 녹음) · `L`(left, `handL.`, 녹지 않음, `restOn` = 책상에 얹기: 손·충돌 캡슐 최저점 = y + gap). 좌우는 `handedness` 하나로만 결정 — `SCENARIO.md` §0 |
| `shots[].hands[]` | {hand, from?, until?, palmX, thumb, dorsalToCamera, armFrom} | 샷별 화면 좌우 정의(시나리오 기계 검사 블록과 같아야 함, 렌더 카메라 투영으로 매 프레임 검사) |
| `silhouetteChecks[]` / `silhouetteCanonical` | {hand, frames, expect, expectMax?} / {pose, expect} | 손 실루엣 테스트 대상(§8 ⑩) |
| `silhouetteCanonicalExtra[]` | {pose, view, bag, expect, expectMax?, why} | INTRO3A 정준 시점 대조군(오른손, 포즈별, `bag` = 쥔 봉지 포함 흰색). 렌더 `silhouette_render.sh` → `canonx_<pose>_<view>_<bag|nobag>_0000.png` |
| `lofi` | {default, steps[], bits[], snapPx, grainMax, scanMax, fog, tex, global} | 「칠라스 아트 풍」 저화질 상수(§5.6). **`default` 한 줄이 취향 조정 지점**. `global` = INTRO2B 전역 저해상도(§5.6.1). **INTRO3 기본 height 135**(3단계, 주인님 확정 2026-12-31), INTRO2 재현은 `render.sh --gh 0` |
| `tracks{}` | 이름 → {interp, keys} | §3 |
| `cuts[]` | {id, start, end, cutIn, shots[], poses?, handDefs?, flicker[], intendedSteps[], intendedChanges[], audioCues[], textHooks[], silhouetteChecks[], candies[], drips[], holdFrames[]} | **INTRO3 컷 단위(c1–c8)** — §2.1. 있으면 렌더·가드가 해석본을 쓴다 |

### 2.1 INTRO3 컷 단위 타임라인(`cuts[]` + `cN.` 트랙 → `scene/cuts.js resolveTimeline`)
전체 인트로(1500 f)는 컷 담당이 병렬로 만든다. 각 담당은 **자기 `cuts[]` 항목 한 줄과 자기 접두 트랙(`c3.hand.wrist` …)만** 편집한다(한 줄씩이라 줄 단위로 겹치지 않음). 해석(순수 함수, 렌더 `main.js`·가드·`tools/intro3d/resolve_timeline.mjs` 공용):
- `meta.frames` = 마지막 컷 end + 1, `shots` = 컷들의 `shots`(없으면 컷 하나), 프레임 목록(`flicker`·`intendedSteps`·`intendedChanges`·`audioCues`·`textHooks`·`silhouetteChecks`·`candies`·`drips`·`holdFrames`) = 컷들의 같은 키를 이어 붙임(스파이크의 같은 키는 쓰지 않음). `candy` = `candies[0]`.
- 트랙 X = 컷 순서대로 `cN.X` 키를 이어 붙임. 키는 자기 컷 [start, end] 안이어야 함(밖이면 오류). 첫 키가 start 보다 늦으면 start 에 같은 값 키를 넣는다. `cutIn` 컷의 첫 키에 `{cut:true}` → 앞 컷과 보간하지 않음(연속 컷 C4→C5·C6→C7→C8 은 cutIn false 로 이어 보간). 어떤 컷이 X 를 정의하지 않으면 직전 값을 그 컷 start 에 유지(앞에 아무도 없으면 스파이크 기본 트랙의 0프레임 값). 보간 방식은 컷끼리 같아야 함.
- **포즈 팔레트** `poses: [이름…]`: 그 컷의 `hand*.pose` 값(오른손·왼손 모두)은 팔레트 색인(인접 색인끼리만 섞이므로 컷마다 순서를 따로). 해석 때 `handPoses` 뒤에 `cN:이름` 으로 복사해 전역 색인으로 바꾼다. 연속 컷 경계에서는 양쪽이 같은 포즈 이름을 들고 있어야 한다(정수 프레임만 평가).
- `handDefs: { L: { restOn: {...} } }` = 손 정의 덮어쓰기(왼손 책상 얹기 프레임).
- 스파이크 재현: `render.sh --spike`(하니스 `?spike=1`), `?patch=` 정지 렌더는 기본적으로 스파이크 쪽(컷 위에 덮으려면 `&cuts=1`). 가드·파이썬 도구는 해석본 JSON(`resolve_timeline.mjs --out …`)을 `--timeline` 으로.
- W6 병합(INTRO3E) 완료: 해석본 = 1500 f 평면 정본 `timeline_1500.json`(§2.5, `intro3e_merge.mjs` 생성).

**C1–C4(INTRO3B) 이 담당이 쓴 키**(생성기 `tools/intro3d/intro3b_build.mjs`, 손편집 금지): c1 카메라·`phone.glow`·`chair/hand/handL.visible`, c2 카메라, c3 카메라·손 R/L 전체·`body.*`·`post.sat/ca`, c4 카메라·손 R·`body.*`·`bag.grab`·`bag.held`·`post.blink`·`post.sat/ca`. 새 포즈 `hold_b`·`hold_c`(집은 채 나머지 세 손가락만 풂)·`rest_open`(C3 왼손, 엄지 옆으로).
**C4 → C5 인계(629, 연속)**: 1인칭 눈 = `body.js` 의자 축 A(−0.66, −0.95) 기준 φ = **121.2°** 돌린 E0, 손 = 스파이크 S3 f215 의 눈 기준 상대 배치를 몸 틀로 옮긴 강체 변환(`intro3b_build.mjs spikeToBody`, 손목 +6.5 cm) + `hold_bag` + `bag.held` 1, `hand.tremor` 0.6, `cam.fov` 60, `cam.shake` 0.6. C5 가 스파이크 S3 트랙(226–)을 재사용하려면 같은 변환(`p → bodyToWorld(spikeToBody(p), φ)`, 방향은 회전만)을 적용한다.

### 2.2 INTRO3B 트랙·상태(자산 상태라 접두 없는 이름 — 컷 트랙 `cN.` 로 넣음)
| 트랙 | 보간 | 뜻 |
|---|---|---|
| `post.blink` | step | 눈꺼풀 0 = 뜸 … 1 = 검정. composite 패스(내부 해상도)에서 위 눈꺼풀 0.62+0.10·b(x)·k, 아래 0.40+0.06·b(x)·k 까지 덮음(b(x) = 1 − (2x−1)²). C4 3·3·3 단계: 553–555 닫힘(0.35·0.7·0.92) · 556–558 검정 · 559–561 뜸(0.75·0.4·0.12) |
| `bag.grab` | step | 책상 봉지가 손에 붙는 프레임(0 = 없음). 그 뒤 봉지 행렬 = H(f)·H(grab)⁻¹(캔디 attach 와 같은 식). `bag.held` 가 켜지면 숨김 |
| `body.yaw` · `body.lean` | qh | 보이지 않는 앉은 사람(`scene/body.js`): 의자 회전 φ(도, 위에서 시계 방향) · 책상 쪽 숙임(m). 렌더에는 영향 없음 — 충돌 가드의 머리 타원체·입 위치 |

추가 필드(INTRO3B, 지표 예외): `intendedSteps[].frames`(여러 프레임 단계 — 깜빡임), `intendedChanges[].maxAbsDL`(단조가 아닌 의도 변화: 구간 안 프레임당 |ΔL| ≤ 값이면 ① 예외 — C4 고개 팬), `shots[].jump: true`(점프컷: 같은 구도에서 손만 바뀌어 ⑦ 영상 컷 검출 기대에서 뺌, 타임라인 cut 키는 그대로).

### 2.3 INTRO3C C7–C8(1110–1499) 트랙·상태 — 생성기 `tools/intro3d/intro3c_build.mjs`(손편집 금지)
C7 = 스파이크 S4(360–449)를 g(s) = 1110 + 2·(s − 360) 로 6 s 리타임(카메라·천장·카펫·옆벽·셰이딩·격자·팔레트·디더·마커), C8 = 새 연출. 새 트랙(없으면 기본값 — 앞 컷·스파이크 렌더 불변):
| 트랙 | 보간 | 뜻 |
|---|---|---|
| `lofi.globalHeight` | step | 전역 내부 높이(1080 기준) — 정적 `lofi.global.height` 를 덮음. C7: 1110 **135** → 1158 180 → 1182 216 → 1206 270 → 1230 **360**(콘티 A안, 의도 단계 `pixel_step_1..4`·변화 `resolution_ramp_up`). 출력 높이의 약수가 아니면(540p 의 216·360) 그 이상인 가장 작은 약수로 올림(`lofi.js globalHeightAt`, 러프 전용 — 1080p·4K 는 정확). 0 = 끔 |
| `wall.tint` | qh | `room_shell`·`wall_back` 재질 배율(선형 RGB, 기본 [1,1,1]). 벽 패치(`counter_plug`)가 따라감. C7–C8 [1,1,1] — 중성화는 분할 톤 0·채도 1.1 로 달성(§2.3 표 아래) |
| `furniture.slide` | qh | 0..1 가구가 화면 밖으로(책상 쪽 물체 −x 3.2 m, 침대 +3.3, 빨래 +3.2, 시계 +2.4 — 이동량은 게임 격자 칸 2hy/360 의 정수배로 반올림). 접힘 중심도 같이 이동 |
| `scene.bg` | qh | 장면 밖 바탕 = 선형 RGB. C8 [0.01643, 0.0108, 0.03581] = 그레이딩(노출 1.15·대비 1.1·ACES) 역산으로 trip32 PAL[1] #120a2a 에 떨어지는 값 |
| `floor.fill` | qh | 0..1 도착 바닥 B: 웅덩이 알파 × (1 − smooth(0, 0.6, t)), 번호표 i 크기 = smooth(0, 1, t·(n+1) − i − 0.5)(창구 쪽부터) |
| `glim.sprite` | step | 1 = 글림 스프라이트 표시(3D 실루엣 마커는 숨김) |
| `glim.fillStage` | linear | 0..6 정면 채움 단계. 텍셀 i 는 fillStage ≥ 순서(`glim_sprites.js GLIM_ORDER`)면 원본 색, 아니면 실루엣 #05030f |
| `glim.view` | step | 0 정면 · 1 실루엣(뒷모습 외곽, 돌아서기 1프레임) · 2 뒷모습 |
| (기존 재사용) `counter.lower` · `carpet.extend` · `marker.form` · `post.exposure` · `post.vignette` · `post.dither` | | C8: 창구 1320–1400, 카펫 z 배율 1 → 1.62(1340–1410, 글림 발밑 z +0.22 를 지남), 마커 1236–1284, 이음 램프 1485–1497(노출 1.15 → 1.43, 비네트 0.25 → 0) |

**글림 스프라이트 = 마지막 픽셀 패스 덮기**(`post.js PIXEL`, 3D 쿼드 아님): 아틀라스 128×64 RGBA(왼쪽 정면 = `species_glim.png` 그대로, 오른쪽 뒷모습 = `glim_sprites_gen.py` 코드 파생, 알파 = 0 투명 / 1 + 순서색인), 칸 = 게임 논리 격자 640×360, 텍셀 2칸(×2). 위치 = 앵커(발 아래 바닥점, `arrival.js GLIM_SPRITE.anchor` (0, 0.004, 0.22))를 직교 카메라로 투영한 칸에 발바닥 행 61 아래변을 맞춰 정수 칸 반올림(`glimRect`) — C8 에서 (256, 218) 고정. 노출 램프·블룸·비네트·팔레트 양자화 **뒤**에 덮으므로 화면의 글림 픽셀 = 원본 ×2 와 바이트 동일(`seam_check.py` 가 매 프레임 확인). Godot/Unity: 최종 합성 뒤 640×360 캔버스 레이어에 스프라이트를 정수배로 그리는 것과 같다.
**C7 시작(1110) = C6 끝(1109) 인계 값**(INTRO3D 가 맞춤): cam.pos (0, 1.9, 1.05) · target (0, 0.95, −2.0) · fov 62 · roll 0 · ortho 0 · shake 0.3 · fog.density 0.6 · fold.amount 1.2 · portal.glow 1.0 · light.flat 0.4 · light.intensity 1.5 · shadowK 0.75 · ceiling.alpha 1 · carpet 0 · post: ca 4 · lens 0.05 · ghost 0.3 · sat 1.3 · split 0.5 · hue 0 · bloom 0.6 · exposure 1.1 · vignette 0.7 · contrast 1.0 · grid 1920 · palMix 0 · room: stretchZ 0.5 · stretchY 0.2 · twist 0 · wobble 0.02 · 손 화면 밖 · 의자 숨김 · 전역 높이 135. `tunnel.flow`(C6 트랙)는 1109 까지 0 으로 돌아와야 한다(C7 은 정의하지 않음 — 물건이 제자리에 있어야 평면화된 방이 읽힌다).
**자막 훅(영상엔 글자 0)**: `textHooks[]` T1 60–170 · T2 470–560(INTRO3B) · **T3 640–760**(C5 구간, 하단 1/3 논리 y 300–340 — C5 컷이 아직 없어 c8 목록에 `owner: "c5"` 로 기록, C5 담당이 옮기면 지움) · **T4 from 1500**(영상 뒤 2D 카드 `intro.scenes[1].lines[1]`, 0프레임 컷).

### 2.4 INTRO3D C5–C6(630–1109) 트랙·상태 — 생성기 `tools/intro3d/intro3d_build.mjs`(손편집 금지)
C5 = C4 끝(629) 1인칭 연속. 손·눈 = 스파이크 S3 트랙을 C4 몸 틀로 옮긴 값(§2.1 변환 `p → bodyToWorld(spikeToBody(p), φ)`, φ = C4 `body.yaw` 끝 값) + C4 히어로 손목 들어올림, 시간 사상 s(f) = 226 + (f − 630)/1.2(1단, f ≤ 720) → 301 + (f − 720)·44/148(2단). 시선은 640–790 에 창 쪽으로 방위 100 %·높낮이 50 %(손·어깨·pole 은 눈 세로축 회전, 손목은 높낮이 85 % 추종), 630–690 에 C4 끝 값과의 차를 0 으로 섞음. C6 = 몸을 떠난 레일(전진·상승 900–975 → C7 시작 자리로) + 카드 통로. **C6 끝 키 = C7 시작 키**(INTRO3C 트랙을 생성기가 직접 읽음 — `intro3d.test.mjs` 가 C7 이 정의한 모든 트랙의 1109 = 1110 을 고정).
| 트랙 | 보간 | 뜻 |
|---|---|---|
| `hand.armMelt` | qh | 0..1 팔 구간 녹음(§5.2). C5: 742 → 884 에 0 → 0.6(전완 중간까지 — 카메라 가까운 소매는 옷 색으로 남음). 없으면 0 |
| `tunnel.flow` | qh | 0..1 접힌 물체(카드가 된 물건)가 뷰 공간에서 카메라 쪽(중심이 카메라 0.7 m 밖일 때만)·양옆·위아래로 흘러감: Δz = max(−c.z − 0.7, 0)·0.6·k, Δx = sign(c.x)·0.9·k, Δy = sign(c.y)·0.35·k, k = flow·(0.55 + 0.45·ph), ph = fold 순서 i·0.618 mod 1. C6 930 → 985 → 1050 → 1100 에 0 |
| `tunnel.cards` | qh | 0..1 카드 통로(`scene/tunnel.js`): 카드 56장(20×28 cm, 앞면 #f2eefa + 무늬 다이아·코인-눈·하트·스페이드, 뒷면 #e0501e + 앰버 테 — trip32 토큰만, 보라 0)이 **뷰 공간** 타원 나선(반지름 0.62–1.15 m × 깊이/1.4, 세로 0.72, 한 바퀴 1.9 rad)에서 z −6 → −0.62 로 흐름. 흐름 위치 P(f) = Σ_{k≤f, cards>0} (1/52)·(0.35 + 0.65·cards(k)), 카드 i 자리 = (시드 상수, P) 의 함수(결정적). 알파 = smooth(0, .22, t)·(1 − smooth(.8, 1, t))·cards, 카메라 ≥ 0.55 m. 안개 배율 0.45·정점색 발광 0.55. C6 918 → 970 → 1088 → 1108 에 0 |
| `portal.fogMul` | qh | 마키(portal_neon·portal_glass) 안개 배율(기본 1) — 벽·바닥·천장이 안개로 꺼지는 동안 마키만 남김. C6 990–1070 0.3, 1109 에 1 |
| `bag.desk` | step | 책상 위 봉지 표시(기본 1). C6 900 에 0 — 손이 화면을 떠나면 `bag.held` 가 꺼져 책상 봉지가 다시 보이던 것을 막음(C7–C8 도 이 값을 이어받음. 1499 이음 프레임 불변 확인) |
| (재사용) `hand.melt`·`hand.dripLen`·`hand.neon`·`room.*`·`fold.amount`·`portal.glow`·`post.*`·`lofi.env`·`fog.density`·`light.*` | | C5: 녹음 0.16 @ 673 · 0.48 @ 719 · 1.0 @ 866, dripLen ≤ 0.22, **lofi.env 1 → 0 @ 630–660**(색 깊이 단계 642 5 → 6 bit · 649 끔 = `lofi_res_up_1/2`; 전역 135 는 그대로), 색수차 0.7 → 2.2 → 6 → 9, 방 왜곡·접힘·마키 콘티 수치. C6: 안개 0.1 → 1.15(1010–1070) → 0.6, 분할 톤 어두운 구간 0.12 |
물방울 16(`c5.drips`, `finger` ∈ 손가락 5 · `palm` · `wrist` · `cuff`): 기점 = `hand.js buildHand().tipInfos[finger]`(손가락은 손끝, 손바닥은 가운데 단면 최저점, 손목은 손목 피부 링 최저점, 소맷부리는 바깥 링 최저점) → `dripAnchorPos`(녹음 변형 뒤). 떨어진 뒤(f ≥ frame)엔 손이 화면을 떠나도 낙하를 이어 그림. 색 = neon_cmy(#34f0ff·#ff4fd8·#ffc48a).
자막 훅 T3(640–760)는 `c5.textHooks` 로 옮김 — c8 목록의 `owner: "c5"` T3 중복은 INTRO3E 병합 때 지웠다(§2.5).

### 2.5 INTRO3E 병합 — 1500 f 정본(W6, 2026-12-31)
- **편집 원본** = `timeline.json` 의 `cuts[]` c1–c8 + `cN.*` 트랙(컷별 생성기 `intro3b_build.mjs`·`intro3d_build.mjs`·`intro3c_build.mjs` 가 자기 컷 줄만 다시 씀, 손편집 금지). 스파이크(INTRO2, 450 f) 최상위 키·트랙은 그대로 남아 `--spike` 재현과 "앞 컷이 정의하지 않은 트랙의 기본값"으로 쓰인다.
- **1500 f 평면 정본** = `assets/intro3d/timeline_1500.json` — `tools/intro3d/intro3e_merge.mjs` 가 `resolveTimeline` 결과를 그대로 쓴 생성물(`meta.generated`). Godot/Unity 재구성·게임 통합(W9: 자막 훅·오디오 큐 프레임)·파이썬 도구(`--timeline`/`--checks`)는 이 파일을 읽는다. `intro3e.test.mjs` 가 원본과 같은지(생성기 재실행 누락) 막는다.
- **병합 점검**(`intro3e_merge.mjs`, 결과 `out/intro3/e/merge_check.json`): 컷·샷 연속(틈·겹침 0) · 목록 이름/id 중복 0 · 목록 항목이 자기 컷 안 · 자막 훅 T1–T4 와 오디오 큐 = 콘티 §3(다른 값은 `AUDIO_DEVIATIONS` 에 근거) · 연속 경계(630·900·1110·1290) 트랙 튐 0(양옆 프레임 차의 3배) · 포즈 이름 연속 · 늦게 시작하는 트랙의 앞 구간 값 = `main.js` 기본값.
- **기본 트랙 `bag.desk`**(step, [[0, 1]]) 추가: c5 가 처음 정의하는 트랙이라 해석기가 c5 첫 값(0)을 0–629 에 번지게 해 **C1–C3 책상 봉지가 사라졌던 결함**(INTRO3D 생성기의 "c6 에만 있는 트랙을 c5 시작에 고정" 단계가 기본값 대신 c6 첫 값을 씀)을 막는다. 생성기도 c5 값을 0 으로 명시.
- 자막 훅 T3 중복(c8 의 `owner: "c5"` 슬롯) 제거 — `intro3c_build.mjs` 에서 지움, 정본은 `c5.textHooks`.
- 콘티와 다르게 정한 큐(담당 가정): `candy_mouth` 538(콘티 540) · `bag_rustle` 582 추가 · `roulette_far` 810(콘티 본문) · `drone_pitch_up` 1040 · `roulette_stop` 1230 · `eye_blink` 1380·1383 · `glim_turn` 1449. 선택 B `desk_bell`(1440)은 D3 = A 라 없음.

아래 표는 `python3 tools/intro3d/intro3e_tables.py` 출력(손편집 금지 — 바뀌면 다시 생성해 교체).

**컷**(`cutTable`, 하드 컷 = `cutIn`):

| 컷 | 프레임 | 길이 | 진입 | 샷 |
|---|---|---|---|---|
| c1 | 0–179 | 180 f | 컷 | C1_room 0–179 |
| c2 | 180–329 | 150 f | 컷 | C2_desk 180–329 |
| c3 | 330–509 | 180 f | 컷 | C3a_amber 330–401 · C3b_magenta 402–455 (점프컷) · C3c_cyan 456–509 (점프컷) |
| c4 | 510–629 | 120 f | 컷 | C4_pov 510–629 |
| c5 | 630–899 | 270 f | 연속 | C5_melt 630–899 |
| c6 | 900–1109 | 210 f | 연속 | C6_tunnel 900–1109 |
| c7 | 1110–1289 | 180 f | 연속 | C7_flatten 1110–1289 |
| c8 | 1290–1499 | 210 f | 연속 | C8_arrive 1290–1499 |

**의도된 flicker**(11건, 지표 ①②③ 예외 — 프레임과 복귀 +1·+2):

| 이름 | 컷 | 프레임 | 광원 배율 |
|---|---|---|---|
| `tube_flicker_a` | c1 | 31–32 | 0.84 · 0.93 |
| `tube_flicker_b` | c1 | 77 | 0.9 |
| `tube_flicker_c` | c1 | 101–103 | 0.92 · 0.8 · 0.94 |
| `tube_flicker_d` | c2 | 318 | 0.88 |
| `tube_flicker_c3a` | c3 | 376 | 0.88 |
| `tube_flicker_jump1` | c3 | 402 | 0.86 |
| `tube_flicker_jump2` | c3 | 456 | 0.86 |
| `tube_flicker_e` | c4 | 560–561 | 0.72 · 0.86 |
| `tube_flicker_f` | c5 | 703 | 0.78 |
| `tube_flicker_g` | c5 | 780–781 | 0.7 · 0.84 |
| `tube_flicker_h` | c5 | 846 | 0.82 |

**의도된 단계**(`intendedSteps`, 14건):

| 이름 | 컷 | 프레임 | 내용 |
|---|---|---|---|
| `blink_close` | c4 | 553–555 | 눈꺼풀 닫힘 3프레임(553–555, post.blink 0.35·0.7·0.92) |
| `blink_black` | c4 | 556–558 | 검은 3프레임(556–558, 눈 감음) |
| `blink_open` | c4 | 559–562 | 눈꺼풀 뜸 3프레임(559–561, 0.75·0.4·0.12) + 562 완전히 뜸 |
| `lofi_res_up_1` | c5 | 642 | bits 6; lofi 램프: 5 bit → 6 bit 색 깊이(전역 240×135 내부 해상도는 그대로 — global 이 더 거칠어 우선) |
| `lofi_res_up_2` | c5 | 649 | bits 0; lofi 램프: 색 깊이 양자화 끔(전역 135 는 그대로) |
| `pixel_step_1` | c7 | 1158 | grid 1600, shadeSteps 8, globalHeight 180 |
| `pixel_step_2` | c7 | 1182 | grid 1280, shadeSteps 6, globalHeight 216 |
| `pixel_step_3` | c7 | 1206 | grid 960, shadeSteps 4, globalHeight 270 |
| `pixel_step_4` | c7 | 1230 | grid 640, shadeSteps 3, globalHeight 360; 해상도 상승 램프 끝 — 전역 내부 높이 360 = 게임 논리 격자 640×360(콘티 A안 resolution_ramp_up) |
| `glim_sprite_on` | c8 | 1380 | 3D 실루엣 마커 → 2D 글림 실루엣(게임 격자 스프라이트)로 교체 + 왼쪽 별눈 점등 |
| `glim_eye_r` | c8 | 1383 | 오른쪽 별눈 점등 |
| `glim_blink` | c8 | 1386–1388 | 별눈 깜빡임 1회(실루엣 2프레임) — 1388 다시 뜸 |
| `glim_fill` | c8 | 1389–1428 | 안테나 별 → 머리(방사) → 옷깃 → 펜던트 단독(1412) → 재킷·다리 → 금화(1425–1428) 텍셀 단위 채움 |
| `glim_turn` | c8 | 1449–1450 | 돌아서기: 1449 실루엣 1프레임 → 1450 뒷모습(측면 자산 없음, CHAR1 §2.4) |

**의도된 연속 변화**(`intendedChanges`, 14건 — `maxAbsDL` 이 있으면 구간 안 프레임당 |ΔL| ≤ 값, 없으면 한 방향일 때 ① 예외):

| 이름 | 프레임 | maxAbsDL | 내용 |
|---|---|---|---|
| `c4_head_turn` | 584–629 | 4 | 룰렛 소리 쪽으로 의자·고개를 121° 돌림(빠른 팬) — 책상 → 벽 → 창으로 평균 휘도가 프레임마다 ≤ 4 바뀜(지표 ① 예외, 튐 아님) |
| `lofi_ramp` | 630–660 | 3 | 녹기 시작(630)부터 1 s: 저화질(안개·거친 텍스처·그레인·디더)이 걷히며 매끈한 환각으로(INTRO2 규약) |
| `c5_hallucination` | 660–899 | 4 | 방이 늘어나고 비틀리며 채도·분할 톤·색수차·잔상이 오름, 물건이 카드로 접히고 창이 마키로 점등(연속 변화) |
| `c5_hand_fall` | 868–899 | 4 | 녹은 손(봉지째)이 화면 아래로 떨어져 나감 |
| `c6_fog_to_black` | 900–1070 | 3 | 안개가 짙어지며 방이 검게 꺼짐(마키만 남음) |
| `c6_tunnel_flow` | 918–1100 | 4 | 카드 통로 — 카드가 흘러와 스쳐 지나감(지표 ② 튐 예외: 카드는 카메라 0.55 m 밖, 알파 페이드) |
| `c6_to_c7` | 1070–1109 | 3 | 안개가 C7 인계 값(0.6)으로 엷어지며 C7 시점으로 |
| `fog_lift` | 1110–1205 | 2 | C6 끝 안개(검정 통로)가 걷히며 평면화되는 방이 드러남 — 평균 휘도 한 방향 상승 |
| `side_walls_unfold` | 1182–1214 | 단조 | 직교 수렴으로 옆벽이 모서리로 접히며 바깥 어둠이 양옆에서 드러남(스파이크 396–412 리타임) |
| `resolution_ramp_up` | 1158–1230 | 6 | 전역 내부 해상도 135→180→216→270→360(콘티 A안). 단계 프레임은 intendedSteps pixel_step_1..4 |
| `furniture_slide` | 1290–1350 | 4 | 가구가 양옆으로 밀려 나감(칸 정수배 이동), 양옆 바탕이 인디고로 |
| `counter_lower` | 1320–1400 | 4 | 마키 하강 → 접수 창구 |
| `floor_fill` | 1340–1420 | 3 | 웅덩이 자리 카펫으로, 번호표가 창구 쪽부터 놓임 |
| `seam_exposure_ramp` | 1485–1497 | 단조 | 이음 노출 램프 +0.3 EV·비네트 0 — 평균 휘도 한 방향 상승(콘티 ⑥) |

**오디오 큐 마커**(`audioCues`, 64개 — 이름만, 영상에 소리 없음):

| 이름 | 프레임 | 컷 |
|---|---|---|
| `amb_room_hum` | 0 | c1 |
| `tube_tick` | 31 · 101 · 318 | c1·c2 |
| `phone_buzz` | 50 | c1 |
| `desk_creak` | 250 | c2 |
| `bag_rustle` | 338 · 582 | c3·c4 |
| `candy_pick` | 368 · 428 · 480 | c3 |
| `candy_mouth` | 396 · 450 · 538 | c3·c4 |
| `roulette_far` | 500 · 600 · 810 | c3·c4·c5 |
| `swallow` | 556 | c4 |
| `melt_drone_in` | 630 | c5 |
| `drip` | 696 · 723 · 756 · 780 · 800 · 812 · 826 · 838 · 850 · 858 · 866 · 872 · 880 · 886 · 892 · 898 (×16) | c5 |
| `marquee_on` | 760 | c5 |
| `fold_snap` | 930 · 941 · 952 · 962 · 973 · 984 · 995 · 1006 · 1017 · 1028 · 1039 · 1050 (×12) | c6 |
| `tunnel_rush` | 990 | c6 |
| `drone_pitch_up` | 1040 | c6 |
| `flatten_whoosh` | 1110 | c7 |
| `pixel_step` | 1158 · 1182 · 1206 · 1230 (×4) | c7 |
| `roulette_stop` | 1230 | c7 |
| `slide_furniture` | 1290 | c8 |
| `lobby_sting` | 1300 | c8 |
| `marquee_lower` | 1320 | c8 |
| `form_fill` | 1380 | c8 |
| `eye_blink` | 1380 · 1383 | c8 |
| `glim_turn` | 1449 | c8 |
| `hold` | 1485 | c8 |

**자막 훅**(`textHooks` — 프레임·문구 키만. 글자는 영상에 굽지 않고 게임이 `flavor.json` 에서 읽어 얹음):

| id | 프레임 | 문구 키 | 자리 |
|---|---|---|---|
| T1 | 60–170 | `intro.scenes[0].lines[0]` | 하단 1/3(논리 y 300–340, 21:9 안전 안) |
| T2 | 470–560 | `intro.scenes[0].lines[1]` | 하단 1/3(논리 y 300–340, 21:9 안전 안) |
| T3 | 640–760 | `intro.scenes[1].lines[0]` | 하단 1/3(논리 y 300–340, 21:9 안전 안) — 봉지가 손에 보이는 구간, 영상 위 오버레이(글자는 게임이 얹음) |
| T4 | 1500–(영상 뒤 카드) | `intro.scenes[1].lines[1]` | 영상 뒤 2D 카드(cutscene 2장면) — 영상 위 글자 0, 0프레임 컷 |

**실루엣 검사**(`silhouetteChecks` + 정준 `silhouetteCanonical`(양손 × 손등/손바닥) + `silhouetteCanonicalExtra`):

| 손 | 프레임 | 기대 | 봉지 | 이유 |
|---|---|---|---|---|
| L | 330 · 380 · 430 · 500 | 5 |  | C3 책상을 짚은 왼손(손등 정면에 가까움) |
| R | 374 · 434 · 486 | ≤ 3 |  | 대조군: 캔디를 집은 손(손가락이 말림) |
| R | 629 | 5 | 포함 | C4 끝 히어로: 봉지를 쥔 손등(네 손가락 + 엄지∪봉지) |
| R | 640 · 660 | 5 | 포함 | C5 1단 녹기 시작한 봉지 쥔 손등(네 손가락 + 엄지∪봉지) — 손끝이 녹아도 손가락 다섯이 읽힘 |
| R | 680 | ≥ 3 | 포함 | C5 녹아 늘어진 손끝 가닥이 이웃 가닥과 닿아 성분이 합쳐짐(의도된 녹음, 시트에서 다섯 가닥 육안 확인) — 하한 3 |
| R 정준 `hold_bag` dorsal | — | 5 | 포함 | 대조군(INTRO3A) |
| R 정준 `hold_bag` dorsal | — | 5 |  | 대조군(INTRO3A) |
| R 정준 `pinch_b` dorsal | — | ≤ 3 |  | 대조군(INTRO3A) |
| R 정준 `pinch_c` dorsal | — | ≤ 3 |  | 대조군(INTRO3A) |

**홀드**(`holdFrames`, 바이트 동일): 1498 · 1499


## 3. 트랙 평가(모든 엔진에서 같은 식)
키 = `[frame, value, opts?]`, value 는 수 또는 벡터(성분별 독립). opts: `{"cut": true}` = 이 키부터 **독립 구간**(앞 구간과 연결 안 함, 컷), `{"stop": true}` = 이 키에서 속도 0.

`interp`:
- `step`: 왼쪽 키 값 유지.
- `linear`: 선형.
- `qh`(기본): **5차 에르미트, 키에서 가속도 0** → 위치·속도·가속도 연속(C2). 구간 [k_i, k_{i+1}], h = f_{i+1}-f_i, s = (f - f_i)/h:
  - p(s) = H0·p_i + H1·h·v_i + H4·h·v_{i+1} + H5·p_{i+1}
  - H0 = 1-10s³+15s⁴-6s⁵, H1 = s-6s³+8s⁴-3s⁵, H4 = -4s³+7s⁴-3s⁵, H5 = 10s³-15s⁴+6s⁵
  - 속도 v_i(단위/프레임): 구간의 첫·끝 키·stop 키 → 0. 그 밖에는 d0=(p_i-p_{i-1})/(f_i-f_{i-1}), d1=(p_{i+1}-p_i)/(f_{i+1}-f_i); **d0·d1 ≤ 0 이면 0**(극값·평탄), 아니면 v = sign(c)·min(|c|, 2·min(|d0|,|d1|)), c = (p_{i+1}-p_{i-1})/(f_{i+1}-f_{i-1}).
- 범위 밖: 첫 키 이전은 첫 값, 끝 키 이후는 끝 값.
- Godot: `Animation` 의 큐빅으로는 같은 곡선이 안 나온다 → 위 식을 GDScript 로 그대로 구현(30줄) 하거나, 30 fps 로 굽힌 값(`out/intro1/camera_path.json` 형식)을 선형 키로 넣는다. Unity: `AnimationCurve` 도 3차라 마찬가지(굽기 권장).

## 4. 트랙 목록
### 4.1 카메라
| 트랙 | 형식 | 뜻 |
|---|---|---|
| `cam.pos` / `cam.target` | vec3 | 위치·주시점. up = +Y 로 lookAt 후 손떨림 회전(yaw→pitch 로컬), 그 다음 roll(로컬 Z) |
| `cam.fov` | 도 | **세로** 시야각 |
| `cam.roll` | 도 | |
| `cam.shake` | 0..1 | `handheld` 진폭 배율 |
| `cam.ortho` | 0..1 | 원근↔직교: **투영 행렬 16성분 선형 보간** P = (1-t)·P_persp + t·P_ortho. P_ortho 반높이 = ‖target-pos‖·tan(fov/2), 반폭 = 반높이·16/9, near 0.05 / far 30. 원근 near 0.03 / far 30. 주시점 평면 크기가 보존된 채 깊이감이 0 으로 수렴(=평면화) |

### 4.2 손
| 트랙 | 뜻 |
|---|---|
손마다 `<prefix>.` 트랙(오른손 `hand.`, 왼손 `handL.`):
| 트랙 | 뜻 |
|---|---|
| `.visible` (step) | 표시 |
| `.wrist` | 손목 관절 목표(월드, IK 목표) |
| `.shoulder` | 어깨 관절 위치(월드) |
| `.pole` | 팔꿈치가 향할 방향(월드, IK 평면) |
| `.pron` | 전완 회내(+)/회외(−) 도. 0 = 중립(엄지 위, 손등이 바깥쪽) |
| `.flex` / `.dev` | 손목 굴곡(+ 손바닥 쪽)/신전(−), 척측(+)/요측(−) 편위 도 |
| `.pose` | `handPoses` 실수 인덱스(이웃 둘 선형) — 손가락 [mcp, pip, dip, spread(척측+)], 엄지 [abd(손바닥 쪽 벌림), flex(손바닥 가로지름, − = 요측 벌림), mcp, ip] |
| `.tremor` | `handTremor` 배율(손목 목표에 더함) |
INTRO1 의 `hand.fwd`·`hand.dorsal`·`hand.arm`(서로 독립된 월드 벡터 — 손목 각을 제한하는 것이 없어 척측 73° 까지 꺾였다)은 없앴다.
| `hand.melt` / `hand.dripLen` / `hand.neon` | 녹아내림 진행 0..1 / 최대 늘어짐(m) / 녹은 부분 네온색 혼합 |

### 4.3 팔·손 리그(코드 `scene/rig.js`·`hand.js`·`actors.js`)
**사슬**: 어깨 S → (2관절 IK) 팔꿈치 E → 손목 W → 손바닥 H → 손가락 MCP·PIP·DIP / 엄지 CMC·MCP·IP.
1. IK: d = |W−S| 를 [|a−b|, a+b] 로 자르고(넘치면 '도달' 위반), x = (a²−b²+d²)/2d, h = √(a²−x²), e = (W−S)/d, p⊥ = normalize(pole − e(pole·e)), **E = S + e·x + p⊥·h** (a 위팔 0.29, b 전완 0.25 m).
2. 전완: a_f = normalize(W−E), 굽힘 평면 법선 n = normalize(p⊥ × e)(팔을 곧게 펴도 정의됨). 중립 손등 L = s·n(바깥쪽), 회내 90° 손등 V = n × a_f(손바닥 아래). **Z_A = cos(pron)·L + sin(pron)·V**, Y_A = a_f, X_A = Y_A × Z_A.
3. 손목: **H = A · Rz(−s·dev) · Rx(−flex)**(편위 = 손등 축, 굴곡 = 편위 뒤 가로축). s = 오른손 +1·왼손 −1.
4. 손가락: P = H·T(s·u, y, z)·Rz(−s·spread), 마디 = Rx(−mcp)·T(L1)·Rx(−pip)·T(L2)·Rx(−dip). 엄지: H·T(cmc)·Rz(s·(38°−flex))·Rx(−(12°+abd))·Ry(−s·roll), roll = 78° + 0.55·flex + 0.25·abd(대립하며 회내 — 지문이 손가락 쪽).
5. 측정(`measureArm`, 렌더 행렬에서 다시 잼 — 트랙 값을 믿지 않음): Y_H 를 A 좌표로 (x,y,z) → flex = asin(−z), dev = atan2(s·x, y), align = acos(y), pron = atan2(Z_A·V, Z_A·L), 팔꿈치 = 180° − ∠(S,E,W), det(A,H,U) = 1.
- **왼손 = 같은 상수를 척측 좌표 u 로 정의하고 x = s·u** — 음수 스케일(미러)은 어디에도 없다. 손바닥 단면은 s<0 일 때 점 순서를 뒤집어 감김이 바깥(테스트: 양손 부호 있는 부피 같음, det +1).

**해부 상수(m, `ANAT`)** — 성인 손 길이 0.186(남녀 평균에 가까운 값, 인체 치수 조사 손 길이 17–20 cm 범위)
| 항목 | 값 | 기준 |
|---|---|---|
| 손바닥 길이(손목 → 중지 MCP) | 0.091 | 중지 길이의 0.9–1.0 배 → 0.96 |
| 손 너비(MCP 높이) | 0.084 | 손 길이의 ≈ 0.45 배 → 0.452 |
| 중지 [근위, 중위, 말단] | 0.045, 0.029, 0.021(합 0.095) | 가장 김 |
| 검지 / 약지 / 소지 | 0.084 / 0.091 / 0.072 | 검지 < 중지 > 약지 > 소지, 약지 ≥ 검지 |
| 마디 비 | 중위/근위 0.55–0.7, 말단/근위 0.42–0.5 | 손가락뼈 길이 비(≈1 : 0.62 : 0.45) |
| MCP 아치 y | 검지 0.088 · 중지 0.091 · 약지 0.0885 · 소지 0.079 | 소지 MCP 가 1.2 cm 근위(너클 아치) |
| 손가락 반폭 / 세로비 | 0.0065–0.0098 / 0.84 | 이웃 손가락 뿌리 사이 0–3 mm(맞닿음) |
| 엄지 [중수골, 근위, 말단] | 0.043, 0.031, 0.025 | 겉으로 보이는 마디 2개 + 무지구 살에 묻힌 중수골, 휴식 끝이 검지 MCP–PIP 높이 |
| 위팔 / 전완 | 0.29 / 0.25 | 어깨–팔꿈치·팔꿈치–손목 관절 간 |
`tools/intro3d/test/anatomy.test.mjs` 가 위 비율을 고정한다.

**관절 가동 범위(도, `LIMITS`)** — 근거: AAOS·AMA 정상 능동 ROM(손목 굴곡 80·신전 70·요측 20·척측 30–35, 전완 회내·회외 80–90, MCP 0–90, PIP 0–100(110), DIP 0–70(80), 엄지 MCP 0–50(55)·IP 0–80)에서 연출상 무리 없어 보이는 쪽으로 조금 좁혔다.
| 관절 | 범위 |
|---|---|
| 손목 굴곡 / 신전 | ≤ 70 / ≤ 60 |
| 손목 척측 / 요측 | ≤ 35 / ≤ 20 |
| 손목 동시(분회전) | (flex/한계)² + (dev/한계)² ≤ 1 — 타원 원뿔(축별 최대를 동시에 쓰지 못함) |
| 전완 회내 / 회외 | ≤ 85 / ≤ 85 |
| 팔꿈치 굽힘 | 5–145(과신전 금지) |
| MCP / PIP / DIP / 벌림 | 0–90 / 0–110 / 0–80 / −15–20(과신전 금지) |
| 엄지 abd / flex / MCP / IP | 0–70 / −15–50 / 0–55 / 0–80 |
| 도달 | 어깨–손목 ≤ 0.54 m(+2 mm) |
| 화면 손목 각 | 전완(E→W)·손바닥(W→중지 MCP) 투영 각 ≤ 80°(두 마디가 화면에서 40 px·20 px 넘을 때) — 카메라에서 '꺾여 보임' 검사 |
`tools/intro3d/rig_check.mjs` 가 450프레임 × 양손 전부 재고(위반 프레임 번호 리포트), `frame_metrics.py` ⑩ 이 합계에 넣는다.

**메시**: 손가락 = 8각 타원 단면(가로 r, 세로 0.84 r) 링 9개(손바닥 속·너클(손등 쪽 1.2 mm 돌출)·근위 중간·PIP·중위 중간·DIP·지문 살(손바닥 쪽 0.6–0.8 mm)·0.8·0.95) + 손끝 부채꼴, 손톱 = 말단 손등 면 0.32–0.88 L3 위 0.5 mm. 엄지 = 무지구 굵은 중수골 링 2 + 근위·말단. 손바닥 = 12점 단면 5장(손등 아치, 손바닥 쪽 무지구·소지구 볼록·가운데 오목, 끝 단면은 MCP 아치를 따라감) + 엄지–검지 물갈퀴. 손목 = 전완 A → 손 H 로 slerp 하며 링 5개(타원 0.058×0.04 → 0.056×0.03, 잘록함). 소매 = 손목 4 cm 뒤 소맷부리 → 전완 → 팔꿈치(전완·위팔 이등분 축) → 위팔(어깨 7 cm 앞까지), 링 둘레 순서는 전완 손등 방향을 평행 이동해 꼬임 없음. 정점 속성(셰이더 입력)은 INTRO1 과 같다: `aTip`(손끝 1·뿌리 0·손바닥 −0.85..−0.07·팔 −2), `aAxis`, `aStrand`, `aLow`, `aDelay`.

### 4.4 집기(캔디)
`candy.attachFrame` 에서 손 행렬 H_a 를 구하고, 그 뒤 캔디 월드 변환 = H_f · H_a⁻¹ · (캔디 정지 변환). `align.range` 동안은 **손목 IK 목표**에 Δ 를 더한다: Δ 는 고정점 반복(6회, 0.01 mm 아래 수렴) Δ ← Δ + (candyRest − pinchPad(attach, Δ)) — 손목을 옮기면 IK 로 팔 자세가 조금 바뀌기 때문(INTRO1 은 손 행렬만 평행이동 → 팔과 어긋날 수 있었음). pinchPad = 엄지·검지 말단 70% 지점 손바닥 쪽 표면의 중점. 집기 포즈는 `tools/intro3d/pinch_world_solve.mjs` 로 푼다(엄지·검지 말단 캡슐이 캔디 구(8.5 mm)에 0–0.3 mm 로 닿고, 다른 마디는 캔디·책상에서 떨어지고, 손목 타원 ≤ 0.85). `hideFrame` 부터 숨김(먹음).

### 4.6 컵라면 세트·충돌 가드(`scene/props.js`·`collide.js`, `tools/intro3d/collision_check.mjs`)
- 형상 하나를 메시와 충돌 검사가 같이 쓴다. 컵 = 바깥 프로파일 + 말린 테(윗면 y 0.107 평평, r 0.0528–0.0548) + 안쪽 벽. 뚜껑 = 반지름 0.058·두께 0.6 mm 판, `crease` u = −0.004 에서 접힘: 먼 쪽 절반은 테 위(아랫면 = 테 윗면, 접힌 선 쪽 1.6 mm 들뜸 = 2차 감쇠 18 mm), 가까운 쪽 날개는 2단(104°, 128°)으로 뒤로 젖혀 말림. 젓가락 = 6각 테이퍼 기둥(손잡이 반지름 3.6 → 끝 2.3 mm, 길이 0.21) 두 짝, 열린 쪽(u 0.0215·0.030) 테 위에 가로로 **얹힘** — 두 접점(테 윗면과 축 투영이 만나는 z = ±√(0.0538² − u²))에서 아랫면이 테에 닿도록 축 높이 = rimTop + r(z)(테이퍼 보정 직선). 손잡이 끝 −z(오른손잡이가 놓은 방향).
- 검사(렌더 전, 450프레임 전수, 월드): 침투 = 캡슐 축 위 표본(0.5 mm) max(r − SDF). SDF: 상자(책상·휴대폰 OBB·봉지 OBB·영수증·침대), 회전체(컵 단면 다각형), 얇은 판(뚜껑 중간면까지 거리 − t/2), 구(캔디), 반공간(바닥·벽). 캡슐: 젓가락 2(테이퍼), 손가락 마디 14 + 손바닥 3(양손), 전완 피부·소매·위팔. 쌍: 젓가락 ↔ 컵·뚜껑·책상·서로·손 전부, 손·팔 ↔ 모든 물체·젓가락·캔디, 집은 캔디 ↔ 엄지·검지(접촉), 같은 손 다른 손가락끼리(피부 눌림 감안 1.0 mm), 양손끼리, 놓인 캔디 ↔ 책상, 물방울 ↔ 바닥·책상·침대(바닥에 닿으면 숨김). 위반 = 침투 > **0.5 mm**.
- 접힘(S3 fold)·방 왜곡은 물체별 뷰 공간 가역 변환이다 — 컵·뚜껑·젓가락은 한 메시(`ramen`)라 같은 변환을 받아 상대 침투가 새로 생기지 않는다(가역 사상은 교차 여부를 보존). 서로 다른 물체가 접힘으로 겹쳐 보이는 것은 의도된 환각이라 재지 않는다.

### 4.7 INTRO3A 새 자산(콘티 §3·§4.1 W1) — 형상 정의 하나를 메시·충돌·테스트가 같이 씀
| 자산(id) | 모듈 | 형상·배치 | 접힘(fold)·스냅 | 충돌 | 상태 트랙 |
|---|---|---|---|---|---|
| 봉투 더미 `envelopes` | `clues.js` ENVELOPES | DL 창 봉투(22×11 cm, 두께 1.4 mm) 4장, 장 사이 0.2 mm, 더미 중심 (−1.165, 0.74, −0.49) yaw 0.25. 윗면을 영역 격자(종이·붉은 띠 32 mm·가는 줄 5 mm·주소 창)로 잘라 칠함 — 데칼 겹면 0. 맨 위 장만 윗변 톱니(뜯김) + 세 번 접은 빈 편지가 38 mm 삐져나옴(끝 8 mm 들림). 글자·숫자·상표 0 | fold `envelopes`(delay 0.11, span 0.4, −20°) · **noSnap**(얇은 겹면) | OBB 5(장 4 + 편지) `envelopeBoxes()` | 없음(항상 보임) |
| 뒤집힌 사진 액자 `photo_frame` | `clues.js` PHOTO_FRAME | A4(8×10") 액자 20×25×2 cm, 선반 −z 끝(중심 (−1.47, 1.371, −1.358), yaw −0.10)에 **앞면을 대고 엎음** — 뒤판(갈색)·받침 다리(17 cm, 58° 벌림 → 끝이 선반 위 15 cm)만 보임. 사진·얼굴 0. 책은 z −1.21 부터(room.js `SHELF_BOOKS_Z0`) | fold `photo_frame`(0.3, 0.6, 15°) · 스냅 유지(경첩 뒷면 생략으로 같은 평면 0) | OBB 2(몸통·받침) `photoFrameBoxes()` | 없음 |
| 쥔 봉지 `bag_held` | `bag_held.js` BAG_HOLD | 구김 메시 316 tri(앞뒤 면 6×10 칸 + 솔기 + 코인-눈 도안), 손 로컬 정점(매 프레임 손 행렬 H). 윗변 뭉치(판 grip 25×17×3 mm)를 **엄지 물갈퀴**(엄지 근위 마디 ↔ 검지 중수골 요측)에 끼우고, 목이 요측으로 나와 몸통이 손바닥 쪽 + 요측 밖 35°(`droopDir`)로 처짐. 크기 10.4×11.8 cm(책상 위 봉지 11×15 cm 의 구겨진 판). 정점색 비례 자체 발광 0.3(`emisVert`) | 접힘 없음(손에 있음) | OBB 3(grip·neck·body, 메시는 OBB 안 — 테스트) `heldBagBoxes()`; grip ↔ `contactCaps`(thumb1·thumb0·palm) 0.3 mm 접촉 허용 | `bag.held` step(1 = 오른손이 쥠, 책상 위 `bag` 숨김) |
| `hold_bag` 포즈 | timeline `handPoses` | 네 손가락 펴짐(present 근처), 엄지 [0.9, 11.1, 1.6, 4.9] — `hold_bag_solve.mjs` 풀이(엄지·손바닥 ↔ 판 0.14/0.16 mm, 다른 손가락 ≥ 8.9 mm, 손등 투영 엄지–검지 틈 9.5 mm·엄지 끝 x −59 mm) | — | — | `hand.pose` 인덱스 7 |
| 캔디 b·c 집기 `pinch_b`·`pinch_c` | `candy_pinch.js`(생성) | attach 프레임의 손목 목표·어깨·pole·회내·굴곡·편위 + 포즈. 어깨·pole 은 앰버 집기(S2 f158)와 같은 몸 자세. `pinch_candy_solve.mjs`(INTRO2 pinch_world_solve 규약): 엄지·검지 말단 ↔ 캔디 0.09–0.17 mm, 장애물(책상·봉지·남은 캔디·휴대폰·영수증·봉투) 여유 ≥ 0.35 mm, 손목 타원 ≤ 0.15, 관절 위반 0 | — | — | `hand.pose` 인덱스 8·9, 키는 C3 담당이 |
| 캔디 위치 | `statics.js` CANDY_REST | **시안(candy_c)을 봉지 위 (−1.29, +0.026, −1.205) → 봉지 입구 밖 책상 (−1.186, 0.7485, −1.338)** 로 옮김(옛 자리는 책상 위 봉지 OBB 안 — 집기 풀이 불가). room.js 가 이 값을 읽음 | 기존 fold | 구 r 8.5 mm | — |
| 창구 `counter` + 벽 패치 `counter_plug` | `arrival.js` COUNTER | 아래 판(붉은 #8a2a1a, 1.4 m × 0.42 m, 깊이 16.5 cm) + 놋쇠 줄·세로 홈 3 · 턱(놋쇠, 6 cm 앞으로) · 창 안쪽 어둠(#120a2a = 게임 바탕) · 유리(#1d1446) + 왼쪽 칸 반달 구멍 · 번호표 함(붉은 상자 12×17×10 cm, 뽑는 구멍 + 흰 번호표 + 단추, 글자 0). `counter.lower` t: 마키(portal_neon)·창틀(window_frame) y −0.62·s(t)(창틀 = 창구의 흰 테), 블라인드 맨 위 날개 축으로 말려 올라감, 창 유리 빛 × (1−s), 몸체 y 스케일 smooth(0.15,1,t)(바닥에서 솟음), 패치 알파 smooth(0.55,1,t)(내려간 창틀 위 창 구멍을 메움, 색 = 벽 재질 uColor 를 따름) | 접힘 없음 | OBB 3(판·턱·함) `counterBoxes()`(`staticShapes({withCounter})`) | `counter.lower` 0..1 |
| 버섯 갓 바닥 `capfloor` | `arrival.js` CAPFLOOR | 낮은 돔(반지름 0.62, 높이 5 cm, 16각 × 고리 4) + 테 밑 띠 + 앰버 점 7(돔 위 1.5 mm 6각). 중심 = 무그 마커 자리 (0, 0.003, −0.6). 색 = floor_cap 토큰 | 접힘 없음 · **noSnap**(점 겹면) | — | `capfloor.fill` 0..1(xyz 스케일 smooth) — 직교 카메라에서 중심을 활성 격자에 정렬 |
| 무그 뒷모습 `moog_sprite` | `moog_back.js`(생성) + `arrival.js` | 64×64 스프라이트(`moog_back_gen.py` — 정면 species_moog 의 비율·팔레트로 부품을 64 격자에 직접 그림, 얼굴·넥타이·포자 없음, trip32 7색, 보라 점 2.1 %). 쿼드 = 단위 평면 [0,1]², 행렬 = `spriteMatrix(gridPlacement(…))` 매 프레임: **텍셀 1 = 게임 격자(logicalGrid 360 행) 1칸**(1080p 3 px), 왼쪽 아래 모서리를 **활성 격자**(post.grid·lofi 내부 해상도 중 거친 쪽; 135 단계면 135 행) 칸 경계에 스냅, 발바닥 행(59) 아래변 = 앵커(갓 꼭대기 (0, 0.053, −0.6)). 무조명·noSnap·최근접 DataTexture(sRGB) | 접힘 없음 | — | `moog.sprite` step(표시) · `moog.fill` 0..1(텍셀 행 단위 아래→위 색, 위는 실루엣 #0a0812) |
| 꺼진 휴대폰 반사 `phone_reflect` | `room.js` PHONE_REFLECT | 화면 위 0.5 mm 비스듬한 띠 2(굵은 24 mm + 가는 5 mm, skew 7 cm), 무조명 #2a3340/#1e2530. `phone.glow` 가 켜지면 화면과 같은 색으로 맞춰 사라짐. 글자·아이콘 0 | fold `phone` 과 같이(foldWith) · noSnap | 휴대폰 OBB 그대로 | `phone.glow`(기존) |
- 자산 상태 트랙은 **없으면 기본값**(`bag.held` 0, `counter.lower` 0, `capfloor.fill` 0, `moog.sprite` 0, `moog.fill` 1) — main.js `A(name, f, d)`. 컷 담당(INTRO3B C4: `bag.held`, INTRO3C C8: 나머지)이 트랙을 넣는다. 트랙 이름에 컷 접두를 붙이지 않은 것은 자산 상태라서(어느 컷에서 바꿔도 같은 의미) — 키는 각 담당 컷 구간에만 둔다.
- 정적 충돌 형상의 정본은 `scene/statics.js`(`staticShapes`, `pinchScene`) — collision_check·집기 풀이·테스트가 같이 씀. 쥔 봉지는 `bag.held` 동안 OBB(손가락 대 TOL, 판 대 contactCaps 0.3 mm)와 메시 정점(대 정적 형상)을 잰다.
- 면 수(스파이크 소품 밀도 비교): 컵라면 472 · 책상 위 봉지 206 · 영수증 32 · **봉투 더미 570(4장)** · **액자 74** · 쥔 봉지 316 · 창구 ≤ 200 · 갓 ≤ 200(테스트 상한).

### 4.5 방·연출
| 트랙 | 뜻 |
|---|---|
| `room.stretchZ`·`stretchY`·`twist`·`wobble` | 뷰 공간 왜곡(§5.4) |
| `fold.amount` | 접힘 전체 진행(물체별 `delay`·`span`) |
| `portal.glow` | 카지노 마키(네온·전구·엠블럼) 알파·밝기, 창 유리 빛 |
| `carpet.extend` | 붉은 카펫이 벽에서 앞으로 펼쳐짐(z 스케일) |
| `marker.form` | 0→0.35 웅덩이(시안→어두운 남색) 퍼짐, 0.3→1 **글림 실루엣 마커**(둥근 머리 + 별 끝 안테나 둘, `room.js GLIM_MARKER` — INTRO3C 가 무그 마커 대체, CHAR1 §2.3)가 섬(y 스케일). 컷 타임라인에서는 마커·웅덩이 자리 = 글림 도착 앵커 |
| `ceiling.alpha` | 천장·형광등·바깥 풍경·**뒷벽**(z +2) 페이드 — 27° 내려다보는 직교에서는 카메라 위·뒤·아래 면이 near 평면 앞에 들어와 화면을 가리므로 S4 에서 0 |
| `chair.visible` (step) | 의자(S1 에서만) |
| `phone.glow` | 휴대폰 화면 알림 빛(글자 없음) |
| `light.intensity` | 형광등 세기(× flicker gain) |
| `light.flat` / `light.flatGain` / `light.shadowK` | 2D 조명 혼합 / 그 밝기 / 그림자 세기 |
| `fog.density` | 지수 안개(1/m) |
| `shade.steps` (step) | 확산광 양자화 단계(≥32 = 연속) |
| `post.*` | §5.5 |

## 5. 셰이더(GLSL 정본 `scene/materials.js`, `scene/post.js`)
### 5.1 변형 순서
로컬 → 월드(modelMatrix) → **[손] 녹아내림(월드)** → 뷰 → **접힘(뷰, 물체 중심)** → **방 왜곡(뷰)** → 투영(§4.1 보간 행렬). 조명은 녹은 뒤 월드 좌표로 계산(접힘·왜곡은 '그림이 휘는' 효과라 음영이 따라가지 않음). 그림자 패스는 녹아내림만 적용.

### 5.2 녹아내림
```
p    = clamp((melt - delay) / max(1 - delay, 1e-3), 0, 1)
front= 1 - 1.45·p                       // 녹는 앞선: 손끝 → 손바닥
m    = clamp((aTip - front) / 0.4, 0, 1)
r    = pos - aAxis;  r.xz *= 1 - 0.5·m·(1 - 0.6·aLow);  r.y *= 1 - 0.25·m
sag  = dripLen · m² · (0.3 + 0.7·aLow) · (0.6 + 0.8·aStrand)
pos' = aAxis + r - (0, sag, 0)          // 월드 -Y(중력) 방향으로만
```
**INTRO3D 팔 구간 녹음**(`uArmMelt` = `hand.armMelt`, 0 이면 위 식 그대로): 손 정점 front = 1 − 1.45·p − 0.8·armMelt. 팔·소매(aTip −2)는 aDelay = 1 + u(u = 1 − 손목에서 거리/0.30, 손목 1 → 팔꿈치 ≈ 0.17 → 위팔 0)로 m = clamp((aDelay − 2 + armMelt)/0.3, 0, 1), aAxis = 링 중심, sag ×0.5(전완 계수), 네온 혼합 ×0.55(옷 색이 남음). 옛 팔 속성(aDelay 1)도 armMelt < 1 이면 m = 0.
**봉지–점액 결합**(`USE_BAGMELT`, 쥔 봉지 재질만): 월드 정점 += uBagSag, y −= uBagDroop·(1 − v)²(v = aBagUV.y, 1 = 쥔 윗변). uBagSag = 판 중심을 손바닥 정점(aTip −0.23, low 0.5, strand 0.5, delay = 손바닥)처럼 녹인 변위, uBagDroop = dripLen·m²·0.3, 네온 혼합 = 0.3·m·neon·v(쥔 윗변만) — `bag_held.js bagMeltAt`.
색: k = smoothstep(0.08, 0.85, m)·neon, 알베도 = mix(피부, neonRamp(aStrand, y), k), 발광 += neonRamp·k·0.35. neonRamp 는 시안(0.010,0.351,0.578)→마젠타(0.584,0.025,0.325)→앰버(0.694,0.352,0.010) 3구간(선형값). **저폴리 유지**: 법선은 화면 미분 cross(dFdx(world), dFdy(world)) — 면이 보인다(Godot: `NORMAL = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)))` 뷰공간 동치, Unity: 같은 ddx/ddy).

### 5.3 접힘(카드)
물체 중심 c(뷰), d = posView - c; d.xz 를 각 angle·k 만큼 회전(뷰 Y 축), d.z *= max(1-k, 0.04)(앞뒤 순서 4% 남김 = z-fighting 방지). k = smoothstep(0,1,(fold.amount - delay)/span).

### 5.4 방 왜곡(뷰 공간, 카메라에서 0.6 m 넘는 곳만)
```
far = max(-z - 0.6, 0)
z  -= far·stretchZ
y  += max(y,0)·stretchY·min(far,3)
(x,y) = rot(twist·far)·(x,y)
x  += wobble·far·sin(-z·2.1 + frame·0.071);  y += wobble·far·0.6·sin(-z·1.7 - frame·0.053 + 1.3)
```

### 5.5 조명·포스트
- 확산: 점광원(형광등) N·L/(1+att·d²) × mix(1-shadowK, 1, 그림자) / 채움광(창 방향 평행광, ×(1-flat)) / 반구 환경(위·아래 색). 2D 조명 diffF = flatGain·(0.3+0.7·max(N·flatDir,0)), flatDir = normalize(-0.5, 0.2, 0.65). `shade.steps<32` 이면 **diffF 만** floor(diffF/flatGain·steps+0.5)/steps·flatGain 로 양자화(점광원 감쇠는 양자화하지 않음 — 움직이는 등치선 방지). 최종 확산 = mix(점광원, diffF, `light.flat`).
- 그림자: 광원 위치에서 아래를 보는 원근(140°, 1:1, near 0.3, far 8) 깊이 2048², 비교 샘플러 3×3(간격 1.6 텍셀), 노멀 오프셋 0.004+0.004·d, 상수 편향 0.0004(NDC).
- 포스트 순서: 장면 HDR(MSAA 4, 출력의 ss=1.5 배 해상도 — 합성에서 출력 1px 안 ±¼px 4점 평균으로 축소; 4K 는 ss 1.0) → 블룸(1/4·1/8 가우스 5탭 2회) → 합성[배럴 휨 uv·(1+lens·r²) → 색수차(R·B 를 반경 방향 ±ca/1080·(0.25+1.6r²)) → 잔상(과거 장면은 형광등 flicker 이득 없이 다시 그림): c·(1-0.32g) + g·(n-3 장면·(0.30,0.95,1.05)·0.36 + n-6 장면·(1.10,0.62,0.20)·0.30) → +블룸 → 노출·틴트 → 채도 → 분할 톤(어두움 시안·중간 마젠타·밝음 앰버, ×split·0.55) → 색상 회전 → ACES 근사 → 대비 pow → 비네트] → 픽셀화·팔레트.
- 픽셀화: 논리 격자 W=`post.grid`(1920 이상이면 없음), 칸마다 4×4 표본 박스 평균(칸 크기는 실수 허용). 팔레트: OKLab 가중 거리(1, 0.8, 0.8) 최근접 trip32, 4×4 Bayer(칸 좌표 고정) 진폭 `post.dither`·0.09, `post.palMix` 로 혼합. palMix<1 이면 칸 고정 해시 ±0.5/255 디더(시간 불변).
- **시간 잡음**: INTRO1 의 디더·해시는 화면 칸 좌표 고정(시간 불변). INTRO2 의 lofi 그레인(§5.6 ④)만 프레임마다 바뀌는데, 시드가 프레임 번호의 결정적 함수라 renderFrame(n) 순수성은 그대로이고, 픽셀마다 독립·평균 0 이라 화면 평균 휘도 요동 이론값 0.0025 레벨(형광등 flicker 2 레벨의 1/800)이다.

### 5.6 「칠라스 아트 풍」 lofi(`scene/lofi.js`·`materials.js`·`post.js`)
강도 v(f) = `lofi.default` × `lofi.env`(f) ∈ [0,1]. 기본 0.55, env = 1(0–226) → 0(256)(5차 에르미트, 녹기 시작 프레임부터 1 s). S4 는 0.
| 성분 | 식(Godot/Unity 이식용) | 기본(0.55) |
|---|---|---|
| ① 내부 해상도 | 단계표 `steps`: v ≥ 0.7 → 높이 270, ≥ 0.4 → 360, ≥ 0.15 → 540, 그 밖 = 출력. 내부 W×H 에 장면을 ×2 슈퍼샘플(MSAA 4)로 그려 2×2 박스로 내리고, 합성·lofi 패스를 내부 해상도에서 한 뒤 **최근접**으로 정수배 확대(번짐 없음). 4K 출력도 같은 640×360 그림을 ×6 | 640×360, ×3 |
| ② 정점 스냅 | 투영 뒤 px = (clip.xy/w·0.5+0.5)·G, px = floor(px+0.5), clip.xy = (px/G·2−1)·w, G = 내부 해상도/snapPx. 그림자 패스·잔상 렌더 제외. 카메라·물체가 서 있으면 지터 0, 움직이면 1 내부 px 단위 계단 | snapPx 1 |
| ③ 디더 + 양자화 | 내부 칸 c: q = floor(clamp(col)·N + bayer4(c))/N, N = 2^bits − 1, col = mix(col, q, 1). bits 표: v ≥ 0.4 → 5, ≥ 0.15 → 6. Bayer 4×4 = (0,8,2,10 / 12,4,14,6 / 3,11,1,9 / 15,7,13,5 + 0.5)/16, 화면(내부 칸) 고정 | 5 bit(31 단계) |
| ④ 그레인·스캔라인 | 그레인: col += (hash(c + (37f mod 997, 91f mod 983)) − 0.5)·grainMax·v(흑백, 양자화 전 — 단계를 1칸씩 흔드는 점). 스캔라인: 출력 px 행 y 에서 y mod k = k−1 이면 col ×= 1 − scanMax·v(시간 불변) | 그레인 ±0.0083, 스캔 5 % |
| ⑤ 거친 텍스처 | 손·무조명 제외: albedo ×= 1 + (hash3(floor(world/cell + 0.5)) − 0.5)·amp·r, r = smoothstep(0, default, v). 월드 고정 5 cm 셀 = 필터링 없는 16 px 텍스처처럼 | ±5 % |
| ⑥ 거리 안개 | col = mix(col, fogColor #0a0d13, smoothstep(1.4, 5.2, 뷰 거리)·0.62·r) — 방 구석·먼 벽이 가라앉음 | 0.62 |
- affine 텍스처 왜곡은 **생략**: 장면이 UV 텍스처가 아니라 면 색 + 월드 고정 셀이라 재현하려면 UV 를 새로 들여야 하고, GLSL ES 3.00 에 `noperspective` 가 없으며, 넓은 벽에서 큰 비틀림은 '고장'으로 읽혀 "너무 심하게 말고"와 충돌.
- 램프 구간의 계단(내부 해상도·색 깊이)은 `intendedSteps` 의 `lofi_res_up_1`(238, 360→540·6bit)·`lofi_res_up_2`(245, 540→출력·양자화 끔)로 이름이 있다. 연속 성분(그레인·스캔라인·안개·텍스처)은 v 에 비례해 매끈하게 줄고, 같은 1 s 동안 색수차가 0.7 → 2.2(→ 300 에 6)로 오른다.
- 비교: v = 0 / 0.3(960×540·6bit) / 0.55(640×360·5bit) / 0.8(480×270·5bit, 그레인·안개 더 강함) — `out/intro2/look_compare_*.png`.

### 5.6.1 전역 저해상도 `lofi.global`(INTRO2B; INTRO3 기본 135)
`lofi.global = {height, aa, snapPx, snapMinGrid, bits, dither}`. **height 0 = 끔**(INTRO2 렌더 바이트 그대로 — `render.sh --gh 0`). **INTRO3 정본 기본값 135**(240×135 ×8, 주인님 확정 2026-12-31). height > 0(출력 높이의 약수 — 1080p 에서 360·270·216·180·135 …)이면 **전 프레임**(램프다운·환각 왜곡·S4 평면화 포함)이:
| 성분 | 식 |
|---|---|
| 내부 해상도 | iw×ih = round(height·W/H)×height, k = H/height. 프레임별 lofi 단계(§5.6 ①)가 더 낮으면 그쪽(더 거친 쪽 우선) |
| 무 AA | `aa:false` → 장면 RT = 내부 해상도 그대로(슈퍼샘플 1×), MSAA 0, Nearest 필터. 합성의 4점 축소는 같은 텍셀을 4번 읽어 점 샘플과 같다. 잔상 RT 도 내부 해상도·Nearest(반해상도 쌍선형 잔상이 윤곽을 되살리지 않게). 블룸만 원래 1/4·1/8 가우스(빛 번짐 자체가 부드러운 효과) |
| 확대 | 합성·lofi 패스는 내부 해상도, 마지막 픽셀화 패스가 최근접 정수배로 출력 |
| 정점 스냅 | 격자 폭 = max(iw/snapPx, snapMinGrid), 높이 = 폭·ih/iw. 기본 snapPx 1·snapMinGrid 640 → 세 단계 모두 640×360 격자(INTRO2 검증값). 240 격자 스냅은 큰 면의 보간 깊이를 수 cm 기울여 `room_shell` 받침면(벽 뒤 4 mm)과 z-fighting(v3 f60 왼벽 얼룩) — 크롤은 래스터 해상도에서 나오므로 스냅을 거칠게 할 필요가 없다 |
| 색 깊이 | bits > 0 이면 모든 프레임 양자화(프레임별 단계와 거친 쪽), `dither` false = 반올림. 기본 0(프레임별 §5.6 ③ 만) |
| S4 격자 | `post.grid` 가 내부 폭보다 고우면 격자 = 내부 픽셀(팔레트 Bayer 가 내부 픽셀을 쪼개지 않게), 더 거칠면 S4 격자 그대로 |
| 그 밖 | 그레인·스캔라인·안개·거친 텍스처는 §5.6 그대로 v 를 따라 램프(녹음 뒤 0). 색수차·렌즈 휨은 같은 파라미터(1080 기준 px)를 내부 해상도 위에서 Nearest 로 |
렌더 덮어쓰기: `render.sh --gh 216`(하니스 `?gh=216`, 스냅 시험 `--gsnap`). 손·젓가락 가드(관절·충돌·실루엣)는 지오메트리·트랙만 읽어 이 옵션과 무관.

### 5.8 스프라이트·정점색 발광(INTRO3A, `materials.js`)
- `makeMaterial({ map })` → define `USE_SPRITE`: 정점 셰이더가 `uv` 를 넘기고, 조각 셰이더가 `texture(uMap, vUv)` 알파 < 0.5 를 버림. 채움: row = floor(v·rows), row < floor(uFill·rows + 0.5) 이면 텍스처 색, 아니면 `uSilColor`. 다른 재질의 셰이더 경로는 그대로(define 없음).
- `uEmisVert`(기본 0): 자체 발광 += 알베도 × uEmisVert — 색상을 유지하는 발광(상수 `uEmissive` 는 색을 한쪽으로 끈다). 쥔 봉지 0.3.
- 격자 정렬(`arrival.js gridPlacement`, 직교 기준): hy = ‖target − pos‖·tan(fov/2), 텍셀 칸 = 2hy/texelH, 스냅 칸 = 2hy/snapH, 시선면 좌표 (u, v) = ((A−T)·right, (A−T)·up), 왼쪽 아래 = (u − size/2, v − (texels−1−footRow)·텍셀 칸)을 스냅 칸 배수로 반올림(snapH 홀수면 반 칸 이동). Godot/Unity: 직교 카메라 기준 같은 식, 텍스처 필터 Nearest·밉맵 없음.

## 6. scene 상수
`light.pos` (0, 2.3, -0.4), 색 #f2ebc6, nominal 2.4, att 0.3 · 환경 sky #4a5566 / ground #2a2824 × 0.55 · 채움 dir (0.15,0.35,-1) #4a6a9a × 0.5 · 안개 #161c25 · 포털 빛 #ffb35a · 팔레트 trip32(`scene/post.js` TRIP32, `tools/uiq0_palette.mjs` 와 동일 32색).

## 7. glb
`glb/intro_room.glb`: 방·창·바깥·블라인드·마키·카펫·형광등·책상·선반·의자·침대·빨래·시계·컵라면·영수증·휴대폰·봉지·캔디 3·마커·웅덩이. 노드 이름 = timeline `fold[].id` 등과 같은 id. 재질은 MeshStandard(정점색, flatShading), extras: `id`, `foldable`, `foldCenter`, `unlit`, `transparent`. 무조명(unlit) 메시는 emissive 로 내보냄.
`glb/intro_hand.glb`: 기본 포즈 손(+팔·소매), 커스텀 정점 속성 `_TIP`, `_STRAND`, `_DELAY`.

## 8. 검사(INTRO2) — 렌더 전 가드 + 프레임 지표
| 번호 | 무엇 | 도구 | 위반 |
|---|---|---|---|
| 관절 | §4.3 표, 450프레임 × 양손 | `tools/intro3d/rig_check.mjs` | 한계 밖·타원 밖·도달·화면 손목 각 > 80° |
| 충돌 | §4.6 | `tools/intro3d/collision_check.mjs` | 침투 > 0.5 mm(같은 손 손가락끼리 1.0 mm) |
| 실루엣 | `silhouetteChecks`(히어로 프레임) + `silhouetteCanonical`(양손 × 손등/손바닥) + 대조군(주먹 ≤ 2) | `silhouette_render.sh` → `silhouette.py` | 손가락 성분 수 < 기대(EDT 로 손바닥 내접원 rp, 0.62 rp 원판 열기로 손바닥만 남기고, 나머지 성분 중 길이 ≥ 0.6 rp·넓이 ≥ 0.12 rp²) |
| 좌우 | `SCENARIO.md` 블록 = `shots[].hands`, 렌더 카메라 투영(매 프레임) | `tools/intro3d/test/handedness.test.mjs` | 손바닥 x·엄지 방향·손등·팔 들어오는 쪽 불일치 |
| ①–⑨ | 프레임 영상 | `frame_metrics.py`(상단 주석이 정의) | lofi 재정의: ②③④ 는 Bayer 주기 박스 평균 영상에서, ③ 은 lofi 구간에서 ⑨ 로 대체, ⑧ 잡음 예산, ⑨ 윤곽 왕복 ≥ 2 내부 px |
| 머리·입(INTRO3B) | `body.yaw` 가 있는 구간: 손가락·손바닥·전완·쥔 봉지 ↔ 머리 타원체(`body.js`), 캔디 ↔ 입 거리 기록 | `collision_check.mjs` ⑥ | 침투 > 0.5 mm |
| 봉지 집기(INTRO3B) | `bag.grab` 이후 책상 봉지 껍질(`desk_bag.js`, OBB 대신)을 손 상대 변환으로: 물갈퀴(엄지 근위·중수골·손바닥·검지 중수골) ↔ 껍질 1.5 mm, 그 밖 0.5 mm, 껍질 정점 ↔ 책상·컵(놓인 상태 대비) | `collision_check.mjs` ⑤' | 같은 허용치 초과 |
| 카메라 근접(INTRO3B) | 화면 안 손(팔 제외) 정점 ↔ 카메라 | `rig_check.mjs` | < 0.12 m |
| ⑪ 단서 가독(INTRO3B) | 640×360 박스 축소 뒤 투영 다각형(`clue_roi.mjs`) 안 실제 픽셀: 봉투 붉은 띠(붉은 픽셀 수/긴 변) · 액자 받침(둘레 고리와 휘도 차 ≥ 12 인 픽셀 수/긴 변) | `frame_metrics.py --clues`(`--clues-only` 단독) | 실효 두께 ≥ 3 px 가 30 프레임(1 s) 이상 연속이 아니면 |

### 8.1 INTRO3E 지표 재정의(전역 저해상도 · 노출 램프 · 팔레트 디더)
- 전역 저해상도 프레임(`lofi.global.height`/`lofi.globalHeight` > 0 이고 출력보다 낮음 — 높이는 `lofi.js globalHeightAt` 와 같게 출력 높이의 약수로 올림): ③ 은 참고, **⑨ 를 내부 격자(전역 높이와 lofi 단계 중 거친 쪽)에서** 판정(무 AA 크롤은 의도 — INTRO2B).
- ② 의도된 단조 변화(`intendedChanges`) 구간에서 MAD ≤ 1.1·|ΔL| + 0.1(화면 전체가 같이 밝아짐)은 튐 아님.
- ⑧ `post.palMix`·`post.dither` 가 둘 다 > 0 인 프레임(trip32 + Bayer)은 참고(`palette_dither_informational`) — 팔레트 일치율이 판정.
- 가드 3종은 1500 f × 양손(`rig_check`·`collision_check` 기본 `--frames 0-(frames−1)`, `silhouette_render.sh` 기본 대상 = `timeline_1500.json silhouetteChecks`; 스파이크 재현은 두 번째 인자 `assets/intro3d/timeline.json`).
