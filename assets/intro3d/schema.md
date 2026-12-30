# INTRO1 씬 데이터 스키마 (timeline.json · glb · 셰이더)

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
| `fold[]` | {id, delay, span, angle} | 물건이 카드로 접힘: §5.3 |
| `audioCues[]` | {name, frame} | **이름만**. 오디오는 영상에 굽지 않는다 |
| `tracks{}` | 이름 → {interp, keys} | §3 |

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
| `hand.visible` (step) | 표시 |
| `hand.wrist` | 손목 위치(월드) |
| `hand.fwd` / `hand.dorsal` | 손 기준 행렬: Y = normalize(fwd)(손가락 방향), X = normalize(Y × dorsal), Z = X × Y(손등) |
| `hand.arm` | 손목→팔꿈치 방향. 팔뚝·소매는 이 축으로 따로 놓인다(손목 굽힘) |
| `hand.pose` | `handPoses` 실수 인덱스 |
| `hand.tremor` | `handTremor` 배율(손목 위치에 더함) |
| `hand.melt` / `hand.dripLen` / `hand.neon` | 녹아내림 진행 0..1 / 최대 늘어짐(m) / 녹은 부분 네온색 혼합 |

### 4.3 손 리그(코드 `scene/hand.js`)
- 손 로컬: +Y 손가락, +Z 손등, +X 새끼 쪽(오른손). 손가락 뿌리(MCP) 위치·마디 길이·반지름은 `FINGERS`·`THUMB` 상수(m).
- 손가락 = 6각 단면 튜브, 링 8개(손바닥 속·MCP 반굽힘·근위 중간·PIP 반굽힘·중위 중간·DIP 반굽힘·말단 중간·말단 0.86) + 끝 부채꼴. 굽힘은 로컬 X 축 회전(손바닥 쪽 +), spread 는 Z 축.
- 엄지: base → RZ(z) → RY(roll) → RX(-flex0) → 마디 RX(-mcp), RX(-ip).
- 손톱: 말단 마디 손등 면(링 정점 1·2 사이) 위 0.9 mm.
- 손바닥: 8각 납작 단면 4개 로프트. 팔뚝(피부 8각)·소매(9각, 0.62 m) 은 `hand.arm` 축.
- 정점 속성(셰이더 입력): `aTip`(손끝 1·뿌리 0·손바닥 -0.85..-0.06·팔 -2), `aAxis`(링 중심 월드), `aStrand`(링 둘레 위치별 시드값, 손가락 길이 방향으로 같은 줄), `aLow`(0.5-0.5·dot(방사방향, +Y)), `aDelay`(손가락 지연, 팔 1).
- 매 프레임 CPU 에서 포즈 → 월드 좌표로 재생성(정점 순서·색 고정). 엔진 이식 시 `glb/intro_hand.glb`(기본 포즈, 커스텀 속성 `_TIP`·`_STRAND`·`_DELAY`)에 본 15개 스키닝을 붙이거나 같은 절차 생성을 옮긴다.

### 4.4 집기(캔디)
`candy.attachFrame` 에서 손 행렬 H_a 를 구하고, 그 뒤 캔디 월드 변환 = H_f · H_a⁻¹ · (캔디 정지 변환). `align.range` 프레임 동안은 손목 전체를 Δ = candyRest − pinchPad(attachFrame) 만큼 평행이동해 손끝이 캔디에 정확히 닿는다(팝 없음). `hideFrame` 부터 숨김(먹음).

### 4.5 방·연출
| 트랙 | 뜻 |
|---|---|
| `room.stretchZ`·`stretchY`·`twist`·`wobble` | 뷰 공간 왜곡(§5.4) |
| `fold.amount` | 접힘 전체 진행(물체별 `delay`·`span`) |
| `portal.glow` | 카지노 마키(네온·전구·엠블럼) 알파·밝기, 창 유리 빛 |
| `carpet.extend` | 붉은 카펫이 벽에서 앞으로 펼쳐짐(z 스케일) |
| `marker.form` | 0→0.35 웅덩이(시안→어두운 남색) 퍼짐, 0.3→1 무그 실루엣 마커가 섬(y 스케일) |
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
- **시간 잡음 없음**: 모든 디더·해시는 화면 칸 좌표 고정, 그레인 없음 → 의도하지 않은 flicker 0 의 전제.

## 6. scene 상수
`light.pos` (0, 2.3, -0.4), 색 #f2ebc6, nominal 2.4, att 0.3 · 환경 sky #4a5566 / ground #2a2824 × 0.55 · 채움 dir (0.15,0.35,-1) #4a6a9a × 0.5 · 안개 #161c25 · 포털 빛 #ffb35a · 팔레트 trip32(`scene/post.js` TRIP32, `tools/uiq0_palette.mjs` 와 동일 32색).

## 7. glb
`glb/intro_room.glb`: 방·창·바깥·블라인드·마키·카펫·형광등·책상·선반·의자·침대·빨래·시계·컵라면·영수증·휴대폰·봉지·캔디 3·마커·웅덩이. 노드 이름 = timeline `fold[].id` 등과 같은 id. 재질은 MeshStandard(정점색, flatShading), extras: `id`, `foldable`, `foldCenter`, `unlit`, `transparent`. 무조명(unlit) 메시는 emissive 로 내보냄.
`glb/intro_hand.glb`: 기본 포즈 손(+팔·소매), 커스텀 정점 속성 `_TIP`, `_STRAND`, `_DELAY`.
