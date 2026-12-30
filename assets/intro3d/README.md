# assets/intro3d — 로우폴리 3D 인트로 원본(INTRO1 스파이크)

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
| `scene/hand.js` | 손 리그(CPU 포즈) + 녹아내림 JS 미러 |
| `scene/materials.js` | 단일 ShaderMaterial(플랫 셰이딩·녹아내림·접힘·방 왜곡·PCF 그림자·2D 조명) |
| `scene/post.js` | 블룸·합성(색수차·잔상·분할 톤·ACES)·픽셀화·trip32 양자화 |
| `scene/prng.js` | mulberry32 시드 PRNG(Math.random 금지) |
| `glb/intro_room.glb`, `glb/intro_hand.glb` | GLTFExporter 출력 |

## 결정성
`renderFrame(n)` 은 n·timeline·해상도만의 함수다. 실시간 시계·Math.random 없음, 이전 프레임 상태 없음(잔상도 n-3·n-6 을 다시 그림). `tools/intro3d/render.sh --verify` 가 역순 재렌더·새 프로세스 재렌더의 바이트 동일성을 검사한다.

## 재현
`docs/INTRO3D.md` §재현. 요약: `npm ci --prefix tools/intro3d/vendor` → `bash tools/intro3d/render.sh --frames 0-449` → `python3 tools/intro3d/frame_metrics.py` → `bash tools/intro3d/encode.sh`.

three.js 0.188.0(MIT, `tools/intro3d/vendor/LICENSE.three.txt`).
