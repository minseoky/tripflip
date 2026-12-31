# assets/intro3d — 로우폴리 3D 인트로 원본(INTRO1 스파이크 → INTRO2 2차 수정)

엔진 중립 원본: **영상**(웹·스팀 공통 재생) + **씬 소스**(three.js, 전부 코드로 생성 — 외부 에셋 0) + **타임라인**(카메라·변형·색·포스트·컷·오디오 큐 이름) + **glb**(정적 메시).
웹 게임은 영상만 재생한다(three.js 번들 불필요). 자막·대사·오디오는 영상에 굽지 않는다.

| 경로 | 내용 |
|---|---|
| `timeline.json` | 모든 시간 변화의 정본. 형식은 `schema.md` |
| `schema.md` | 좌표계·단위·트랙 보간식·셰이더 식(Godot/Unity 재구성용) |
| `scene/index.html` | 렌더 하니스(`?w=1920&h=1080`) — `window.intro.renderFrame(n)` |
| `scene/main.js` | `createIntro(canvas, timeline, {width,height})` → renderFrame·audit·auditRange·cameraAt·exportGLB |
| `scene/timeline.js` | 트랙 평가(5차 에르미트 C2, 단조 제한) |
| `scene/room.js` | 원룸·소품·마키·마커 절차 생성 |
| `SCENARIO.md` | INTRO2 샷별 연기 지시서·손 좌우 정의(기계 검사 블록) |
| `scene/rig.js` | INTRO2 해부 상수·관절 한계·2관절 IK·회내·손목 FK·각도 재측정·카메라 |
| `scene/actors.js` | INTRO2 손 상태(트랙 → 행렬·포즈·메시·캡슐), 집기 정렬·책상 얹기 |
| `scene/hand.js` | 손·팔 메시(양손, handedness — 미러 변환 없음) + 녹아내림 JS 미러 |
| `scene/props.js`·`scene/collide.js` | INTRO2 컵라면·뚜껑·젓가락 형상(메시·충돌 공용), SDF·캡슐 침투 |
| `scene/lofi.js` | INTRO2 「칠라스 아트 풍」 lofi 강도 → 단계·성분(기본값은 timeline `lofi.default`) |
| `scene/materials.js` | 단일 ShaderMaterial(플랫 셰이딩·녹아내림·접힘·방 왜곡·PCF 그림자·2D 조명) |
| `scene/post.js` | 블룸·합성(색수차·잔상·분할 톤·ACES)·픽셀화·trip32 양자화 |
| `scene/prng.js` | mulberry32 시드 PRNG(Math.random 금지) |
| `scene/clues.js` | INTRO3A 삶의 단서: 독촉 고지서 봉투 더미·뒤집힌 사진 액자(형상·충돌 공용) |
| `scene/bag_held.js` | INTRO3A 손에 쥔 봉지 구김 메시·OBB·`hold_bag` 포즈 정의 |
| `scene/candy_pinch.js` | INTRO3A 캔디 b·c 집기 자세(생성: `tools/intro3d/pinch_candy_solve.mjs --write`) |
| `scene/arrival.js` | INTRO3A 도착 자산: 창구 변형·버섯 갓 바닥·무그 스프라이트 쿼드·격자 정렬 |
| `scene/moog_back.js` | INTRO3A 무그 뒷모습 64×64(생성: `tools/intro3d/moog_back_gen.py`) |
| `scene/statics.js` | INTRO3A 정적 충돌 형상·캔디 정지 위치의 정본(가드·풀이·테스트 공용) |
| `scene/cuts.js` | INTRO3 컷 단위 타임라인 해석(`cuts[]` + `cN.` 트랙 → 유효 타임라인, schema.md §2.1) |
| `scene/body.js` | INTRO3B 보이지 않는 앉은 사람(의자 축·눈·입·머리 타원체 — 1인칭 카메라·충돌 가드) |
| `scene/desk_bag.js` | INTRO3B 책상 위 봉지 표면(껍질 충돌·집기 풀이) |
| `glb/intro_room.glb`, `glb/intro_hand.glb` | GLTFExporter 출력 |

## 결정성
`renderFrame(n)` 은 n·timeline·해상도만의 함수다(INTRO2 lofi 그레인도 프레임 번호의 결정적 해시). 실시간 시계·Math.random 없음, 이전 프레임 상태 없음(잔상도 n-3·n-6 을 다시 그림). `tools/intro3d/render.sh --verify` 가 역순 재렌더·새 프로세스 재렌더의 바이트 동일성을 검사한다.

## 재현
`docs/INTRO3D.md` §재현. 요약: `npm ci --prefix tools/intro3d/vendor` → `bash tools/intro3d/render.sh --frames 0-449` → `python3 tools/intro3d/frame_metrics.py` → `bash tools/intro3d/encode.sh`.

three.js 0.188.0(MIT, `tools/intro3d/vendor/LICENSE.three.txt`).
