# INTRO3D — 로우폴리 3D 인트로 파이프라인 (INTRO1 스파이크 → INTRO2 2차 수정)

> 상태: INTRO2 2차 수정 완료(2026-12-30) — 손 모양·손목·젓가락 관통 수정, 손 좌우 시나리오(`assets/intro3d/SCENARIO.md`), 녹기 전 「칠라스 아트 풍」 저화질. 변경 요약·가정·수치는 **§12**. 게임 코드·데이터 변경 없음, 커밋 없음.
> INTRO1 원래 상태: 15초 시연 컷 「녹아내림 → 평면화」.
> 관련: `docs/PLAN_REVIEW_20261229_part2.md` P2-ST-4 · P2-GX-7(3D 도입부), `docs/GDD.md §2.1`(인트로만 인간 시점, 고어 없음 — 초현실·불쾌한 기묘함), `docs/DECISIONS_20261229.md` ⑤.

## 1. 왜 이 방식인가
- **엔진 중립 산출물**: 영상(VP9/H.264) + 원본 씬 소스(three.js, 외부 에셋 0) + `timeline.json` + `.glb`. 웹은 영상만 재생(three.js 번들 불필요, 모바일 안전). 스팀 이식 때 같은 원본으로 재렌더·실시간 재구성 모두 가능.
- **자막·대사·오디오를 굽지 않는다**: 국제화·볼륨 분리. 오디오는 `timeline.json audioCues` 에 이름만.
- **결정성**: `renderFrame(n)` 순수 함수(시계·Math.random 없음, 시드 PRNG, 잔상도 n-3·n-6 을 다시 그림). 헤드리스 캡처·부분 재렌더·스팀 재구현의 전제.

## 2. 구조
```
assets/intro3d/
  timeline.json   카메라·손·변형·색·포스트 트랙, 샷 경계, 의도된 flicker·단계, 오디오 큐 이름
  schema.md       좌표계·트랙 보간식·셰이더 식(Godot/Unity 재구성용)
  scene/          three.js 씬(main·timeline·room·hand·materials·post·prng, index.html 하니스)
  glb/            intro_room.glb, intro_hand.glb (GLTFExporter)
tools/intro3d/
  render.sh / render_frames.py   도커 Chromium(SwiftShader WebGL2) 프레임 캡처(+ --verify 결정성, --audit, --camera, --glb)
  encode.sh       rlyeh-ffmpeg: VP9 2패스 CRF24 webm + H.264 CRF16 yuv420p mp4(무음)
  frame_metrics.py   자동 지표 ①–⑦ + 보라 비율 + 이음 평가
  review_sheets.py   컨택트 시트(매 5프레임 6×4 / 전환 3×3)·크롭·연속 프레임 비교
  timeline_eval.py   타임라인 파이썬 참조 구현
  probe_*.py · osc_where.py · pw.sh   결함 추적 도구(물체별 기여·그림자 전용 숨김·레이캐스트·진동 타일)
  vendor/         three 0.188.0 고정(npm, MIT LICENSE.three.txt). 저장소 package.json 과 무관
out/intro1/       영상·4K 정지·시트·지표·검토 기록(review_round_N.md)
```
INTRO2 추가(§12):
```
assets/intro3d/
  SCENARIO.md     샷별 연기 지시서·손 좌우 정의(기계 검사 블록 = timeline shots[].hands)
  scene/rig.js    해부 상수·관절 한계·2관절 IK·전완 회내·손목 FK·각도 재측정·카메라 배치
  scene/actors.js 손 상태(트랙 → 행렬·포즈·메시·충돌 캡슐), 집기 정렬·책상 얹기 오프셋
  scene/props.js  컵라면·뚜껑·젓가락 형상 정의(메시·충돌 공용)
  scene/collide.js SDF·캡슐 침투
  scene/lofi.js   lofi 강도 → 단계·성분
tools/intro3d/
  test/*.test.mjs        node 단위 테스트 26(해부·좌우·관절·충돌·lofi). node --import ./tools/intro3d/test/register.mjs --test tools/intro3d/test/*.test.mjs
  rig_check.mjs · collision_check.mjs · silhouette_render.sh + silhouette.py   렌더 전 가드 3종
  review_round.sh        회차 산출(가드 → 지표 → 개요·전환·손·젓가락 시트)
  look_compare.sh        lofi 0/0.3/0.55/0.8 비교 시트
  pose_solve.mjs · pinch_world_solve.mjs · lefthand_search.mjs · rig_probe.mjs · frame_probe.mjs · stretch_probe.mjs · thumb_probe.mjs · scenario_facts.py · lofi_steps.mjs · before_probe.mjs · defect_crops.sh   조정·진단 도구
out/intro2/       영상·4K 정지·시트·지표·검토 기록·defects_before.md
```

## 3. 재현
```bash
npm ci --prefix tools/intro3d/vendor                       # three 0.188.0 (package-lock 고정)
bash tools/intro3d/render.sh --frames 0-449 --audit --camera   # → out/intro1/frames/f_NNNN.png (도커 lunch-pw:1, --cpus 3, nice 19)
bash tools/intro3d/render.sh --frames 100,250 --verify        # 결정성: 역순·새 프로세스 재렌더 바이트 동일
nice -n 19 python3 tools/intro3d/frame_metrics.py --frames out/intro1/frames --tag final
python3 tools/intro3d/review_sheets.py sheets --frames out/intro1/frames --out out/intro1/review/final
bash tools/intro3d/encode.sh out/intro1/frames out/intro1/intro_spike_1080p30
bash tools/intro3d/render.sh --frames 10,60,115,130,176,205,230,300,350,380,410,449 --w 3840 --h 2160 --ss 1 --out out/intro1/stills4k --prefix k4_   # 4K 정지(샷마다 3장)
python3 tools/intro3d/osc_reference.py list --metrics out/intro1/metrics_final.json > out/intro1/ref.txt   # ③ 후보 기준본
bash tools/intro3d/render.sh --frames @out/intro1/ref.txt --ss 3 --out out/intro1/frames_ref && python3 tools/intro3d/osc_reference.py judge --metrics out/intro1/metrics_final.json
bash tools/intro3d/probe_video.sh out/intro1/intro_spike_1080p30.mp4   # 스트림·SSIM 확인
bash tools/intro3d/render.sh --frames 0 --glb                 # glb 재생성
```
포트를 열지 않는다(Playwright `page.route` 가 `http://intro3d.local/` 을 저장소 파일에 연결).

### 3.1 소프트웨어 WebGL 확인 결과(가장 먼저 시험)
`tools/intro3d/probe_webgl.py` — 도커 `lunch-pw:1`(Chromium 131.0.6778.33, headless):
| 플래그 | 결과 |
|---|---|
| `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` | **WebGL2 OK** — ANGLE (Vulkan 1.3 SwiftShader Device (Subzero)), MAX_TEXTURE/RENDERBUFFER/VIEWPORT 8192, EXT_color_buffer_float, MSAA 최대 4 |
| `--use-gl=angle --use-angle=swiftshader-webgl` | 같음 |
| 플래그 없음 | 같음(헤드리스 기본이 SwiftShader) |
대안(`headless=new`, xvfb)은 필요 없었다. 사용 플래그는 첫 줄.

## 4. 시연 컷(15 s, 30 fps, 450 프레임)
| 샷 | 프레임 | 내용 |
|---|---|---|
| S1 방 | 0–119 | 토요일 밤 원룸(숫자 없는 벽시계 11:52), 책상 위 빈 컵라면·영수증·휴대폰(알림 빛, 글자 없음)·반쯤 찢긴 「트립 캔디」 봉지(분홍→시안 파우치, 코인-눈 도안 — 글자·상표 없음)와 캔디 3알(앰버·마젠타·시안). 책상 위로 느린 하이앵글 푸시인. 의도된 형광등 flicker a·b·c |
| S2 손 | 120–209 (컷) | 어깨 너머 근접: 오른손이 앰버 캔디를 집어(158, 정렬 보정) 들어 올려 손바닥을 보이며 입 쪽으로. 결정적 핸드헬드 |
| S3 환각 | 210–359 (컷) | POV: 옆으로 뻗은 손. 손끝부터 녹아 시안·마젠타·앰버 가닥으로 늘어지고 물방울 8개가 자유낙하. 방이 깊이·천장 방향으로 늘어나고 비틀림·출렁임, 색수차·잔상·분할 톤 상승, 물건이 카드로 접힘, 창이 카지노 마키(전구·네온·코인-눈 엠블럼)로 점등 |
| S4 평면화 | 360–449 (연속) | 카메라가 몸을 떠나 천장 쪽으로 오르며 원근→직교(372–420), 천장·뒷벽·바깥 페이드, 2D 조명으로 수렴, 그림자 0, 셰이딩 단계 32→8→6→4→3 과 격자 1920→1600→1280→960→640 을 12프레임 간격(384·396·408·420)으로, trip32 양자화(380–428). 붉은 카펫이 펼쳐지고 끝의 시안 웅덩이에서 무그 실루엣 마커가 섬(396–440). 448–449 홀드(동일) |

## 5. 품질 검토 방식
- 회차마다 450프레임 전체 렌더 → `frame_metrics.py` → 시트(매 5프레임 6×4 ×4장 + 전환 3×3 ×28장) → 직접 열람(1:1·확대·연속 3프레임) → `out/intro1/review_round_N.md` 에 "프레임 → 문제 → 원인 → 수정".
- 지표 정의와 임계: `frame_metrics.py` 상단. ① ΔL>2.0(0..255), ② MAD 가 이웃 중앙값 2.5배·1.2 초과 = 튐, 정지 구간 MAD ≤ 0.05, 홀드 바이트 동일, ③ 16×9 타일 라플라시안 에너지가 n-1→n→n+1 에서 부호를 바꿔 왕복하는 크기/평균 > 0.12, ④ 얕은 그라디언트에서 2레벨 이상 단차 비율 > 0.5, ⑤ 타임라인 직접 계산 가속 좌우 극한 차(h=1e-3, 의심 시 1e-4 재측정), 속도 좌우 차, 트랙 넘침, JS↔파이썬 카메라 차, ⑥ NaN·변 늘어남 ≤ 60·정점–링 중심 ≤ 0.08 m(떠 있는 조각)·파라미터 범위 시험, ⑦ MAD>12 & 히스토그램 χ²>0.05 로 검출한 컷 = 타임라인 컷. 의도된 flicker(프레임 +2 복귀)·단계·컷은 예외 목록으로 이름과 함께 처리.

## 6. 결과
최종 회차에서 지표 ①②④⑤⑥⑦ 위반 0, ③ 후보는 3배 슈퍼샘플 기준본(`tools/intro3d/osc_reference.py`) 판정으로 에일리어싱 결함 0, 결정성(역순·새 프로세스) 바이트 동일, 육안 결함 0. 상세: `out/intro1/report.md`, `out/intro1/review_round_1..5.md`. 회차별 위반 합계: r1 292 → r2 135 → r3 61 → r4 56 → 최종 0(③ 판정 후).

## 7. 스팀 이식 가이드
### 7.1 시나리오 A — 영상 재생(권장 1안)
- 같은 webm/mp4 를 재생. Godot 4: `VideoStreamPlayer` 는 **Theora(.ogv)만** 기본 지원 → `encode.sh` 에 ogv 출력 추가(ffmpeg libtheora) 또는 GDExtension(ffmpeg) 사용. Unity: `VideoPlayer` 가 H.264 mp4 를 그대로 재생.
- 장점: 공수 최소, 결과가 웹과 픽셀 단위로 같음, 저사양 PC 안전. 단점: 해상도 고정(1080p; 4K 모니터에서 업스케일 — 마지막 640 격자 구간은 정수배라 무손실), 용량, 언어별 자막은 엔진 오버레이로.
### 7.2 시나리오 B — glb + timeline 실시간 재구성
- `glb/intro_room.glb`·`intro_hand.glb` 가져오기 + `schema.md §3` 트랙 평가기(GDScript/C# 30줄) + §5 셰이더 이식.
- 셰이더 이식 노트: 플랫 법선은 화면 미분(Godot `cross(dFdx(VERTEX), dFdy(VERTEX))` 뷰공간, Unity `ddx/ddy`). 녹아내림은 정점 셰이더에 속성 `_TIP/_STRAND/_DELAY`·링 중심(aAxis)·aLow 가 필요 — aAxis·aLow 는 포즈마다 바뀌므로 (a) 손 본 스키닝 후 셰이더에서 본 위치로 재계산하거나 (b) 손을 CPU 절차 생성 그대로 옮긴다(`hand.js` 230줄). 투영 보간은 Godot `Camera3D` 의 사용자 투영이 없어 `ShaderMaterial` 의 `PROJECTION_MATRIX` 덮어쓰기 또는 SubViewport 후처리로, Unity 는 `camera.projectionMatrix` 대입. 포스트(블룸·색수차·잔상·픽셀화·팔레트)는 전체화면 패스 5개 — Godot `CompositorEffect`, Unity URP `ScriptableRendererFeature`.
- 장점: 4K·울트라와이드·고주사율 네이티브, 용량 거의 0, 이후 인터랙티브 연출 가능. 단점: 공수 큼(아래 견적), 엔진별 미세 차이(그림자·톤매핑) 검수 필요, 잔상은 과거 2프레임 재렌더 대신 히스토리 버퍼(비결정적)를 쓰게 됨.
### 7.3 시나리오 C — 같은 three.js 를 오프라인 재렌더(4K·21:9)
- 이 파이프라인 그대로 `--w 3840 --h 2160`(또는 21:9 `--w 2560 --h 1080`, 안전영역 설계) 로 렌더 → 고해상도 영상만 교체. 장점: 공수 0에 가깝고 결과가 검수본과 동일. 단점: SwiftShader 4K 렌더 시간(§9), 영상 용량 증가.
→ 권고: **A 로 출시, 필요 시 C 로 4K 판만 추가**. B 는 인트로가 인터랙티브해질 때만.

## 8. 웹 재생 제안
- 첫 실행(계정당 1회, 기존 `seenCut(CUT_INTRO)` 자리)에서 `<video muted playsinline preload="auto">` 로 재생, 텍스트 대사는 기존 cutscene 오버레이가 타임라인 프레임에 맞춰 얹음(영상에 굽지 않음). 오디오는 `audioCues` 이름으로 WebAudio 가 동기 재생.
- 건너뛰기: 기존 버튼·Esc 와 같게, 첫 0.5 s 뒤 표시. 마지막 홀드(448–449)에서 게임 첫 장면으로 크로스페이드 0 프레임 컷(이음 후속 작업).
- 설정 → "인트로 다시 보기". `prefers-reduced-motion` 이면 S3 정점(260–360) 대신 정지 키프레임 3장 슬라이드.
- 저화질 대체본: 540p VP9 CRF 34(`INTRO3D_LOWQ=1 encode.sh`), `navigator.connection.saveData` 또는 모바일 세로에서 선택. `<source>` 순서 webm → mp4.

## 9. 수치(최종 회차)
| 항목 | 15 s 시연 | 60 s 인트로 환산 |
|---|---|---|
| 렌더 1080p(ss 1.5) | 2.03 s/프레임 · 914 s | 1800 프레임 ≈ 61 분 |
| 렌더 4K(ss 1.0) | 5.32 s/프레임 | ≈ 2.7 시간 |
| webm VP9 CRF24 | 3.79 MB | ≈ 15 MB |
| mp4 H.264 CRF16 | 9.52 MB | ≈ 38 MB |
| 저화질 540p webm | 0.95 MB | ≈ 3.8 MB |
| 인코딩 | VP9 104 s · H.264 31 s | ×4 |
| 영상 충실도(SSIM Y vs PNG) | mp4 0.996 · webm 0.980 | |
(도커 `--cpus=3`, nice 19, 공유 호스트 부하 4–6. 프레임 PNG 1.5 MB/장은 인코딩 뒤 삭제.)

## 10. 알려진 한계
- SwiftShader: MSAA 최대 4 → 장면을 1.5배 슈퍼샘플(프레임당 시간 약 1.5–2배). 4K 는 ss 1.0 으로 렌더(이미 충분한 표본). 정점 텍스처·컴퓨트 없음(필요 없었음), 셰이더는 GLSL ES 3.00 범위.
- 그림자: 140° 원근 한 장 — 방 구석에서 해상도가 낮다(PCF 로 부드럽게 가림). 형광등은 점광원 근사.
- 손: CPU 절차 포즈(스키닝 없음). 녹아내림은 셰이더 식 + JS 미러로 감사(같은 식을 두 곳에 유지).
- 마지막 프레임 ↔ 게임 첫 장면: 실제 첫 장면(카지노 로비)이 아직 없어 허브 캡처와 비교 — SSIM 이 낮은 것은 내용이 다르기 때문(이음 가능성은 팔레트·휘도 분포로 판단).
- 음향·자막 없음(설계 의도).

## 11. 다음 단계 견적(전체 인트로)
기존 인트로 4장면 8줄(`runstart.js` CUT_INTRO)을 영상 1편(약 45–60 s)으로 — 대사는 오버레이.

| 샷 | 내용 | 길이 | 새로 만들 것 | 공수(에이전트 일) |
|---|---|---|---|---|
| 1 | 토요일 밤 원룸 도입(휴대폰 알림, 시계) | 6–8 s | 방 재사용, 휴대폰 화면 UI 블록 애니 | 0.5 |
| 2 | 봉지를 뜯고 캔디 세 알(한 알씩, 색 셋) | 8–10 s | 손 포즈 3종·봉지 찢김 변형 | 1.0 |
| 3 | 녹아내림 본편(손 → 팔, 방 왜곡) | 8–10 s | 팔 녹음 확장(aTip 팔 구간), 물방울 늘림 | 1.0 |
| 4 | 낙하/통로(방이 카드로 접혀 터널) | 6–8 s | 접힘 연쇄·카메라 레일 | 1.0 |
| 5 | 평면화 → 카지노 입구(이 스파이크 확장) | 5–6 s | 실제 게임 첫 장면과 픽셀 이음(마지막 2프레임 = 게임 캔버스) | 0.5 |
| 6 | 도착: 직원이 대수롭지 않게 접수(2D 게임 쪽 연출) | 6–8 s | 게임 코드(이 파이프라인 밖) | (게임 쪽) |
| 공통 | 5회차 프레임 검토·지표 루프, 4K 판, 사운드 큐 타이밍 확정 | | 회차당 전체 렌더 ≈ 1 시간 | 1.5 |
합계 ≈ **6–7 에이전트 일 + 주인님 검토 2회**(콘티·러프 영상, 최종). 사운드 디자인·BGM 은 별도(오디오 큐 이름은 timeline 에 있음). 리스크: 손·팔 클로즈업 확대 시 6각 단면 가독(8각으로 올릴 여지), 공유 호스트 렌더 시간 변동.

## 12. INTRO2 — 2차 수정(2026-12-30): 손 형태·손목·젓가락, 손 좌우, 「칠라스 아트 풍」 저화질
주인님 피드백(원문): *"손 모양이 부자연스러운 문제, 손목이 이상한 방향으로 꺾인 문제, 젓가락이 컵라면 뚜껑을 관통하는 문제 수정해 줘. 손이 왼손인지 오른손인지 시나리오에서 명확하게 정의하고 진행해. 그리고 손이 녹기 전까지는 깨끗한 그래픽이 아니라 칠라트 아트 같은 특유의 저화질 지크가 포함됐으면 좋겠어. 너무 심하게 말고."*
산출물·수치: `out/intro2/report.md`. 수정 전 결함 기록: `out/intro2/defects_before.md`. 회차 기록: `out/intro2/review_round_1..5.md`.

### 12.1 가정(자율 결정 — 질문 없이 정한 해석)
- 「칠라트 아트」 = **Chilla's Art**(일본 인디 호러 스튜디오) 특유의 PS1 풍 저화질·저폴리 룩. 「저화질 지크」 = **저화질 + 지터**(정점 스냅 흔들림)로 읽었다.
- "너무 심하게 말고" = 정지 한 장으로도 손·방·사물이 읽힘. 기준: 내부 해상도는 게임 논리 해상도와 같은 **640×360**(1080p 에서 ×3), 5 bit 디더, 정점 스냅 1 내부 px, 그레인 ±0.8 %, 스캔라인 5 %, 안개 0.62. 더 거친 270p(lofi 0.8)·덜 거친 540p(0.3)를 비교 시트로 제시.
- 주인공 = **오른손잡이**. 오른손 R = 젓가락·캔디를 쥐는 손(S1 젓가락도 R 이 놓은 방향 — 손잡이 끝이 사람 오른쪽), 왼손 L = 책상을 짚는 받치는 손(S2 화면 안, S3·S4 화면 밖).
- 「오른손 손바닥을 내려다본 시점에서 엄지는 왼쪽」 = 손바닥이 아래인(손등이 위인) 오른손을 위에서 본 시점. 손바닥 자체를 마주 보면 엄지는 오른쪽 — 두 경우 모두 테스트(`SCENARIO.md` §0).
- "손 메시를 좌우 미러링하지 않고" = 음수 스케일(미러 행렬)로 왼손을 만들지 말 것. 같은 해부 상수를 척측 좌표 u 로 정의해 x = s·u 로 놓는다(det +1·감김 바깥 테스트).
- S2 카메라를 INTRO1 의 "오른쪽 어깨 옆"에서 **왼쪽 어깨 너머**로 바꿨다: 오른손 척측에서는 집는 엄지·검지·캔디가 손등 뒤로 숨어(r1 검토) "집는 동작의 접촉점"을 보여 줄 수 없었다. 오른쪽 어깨는 화면 오른쪽 밖(몸통 모델이 없으므로).
- 손 실루엣 테스트는 **손을 보여 주는 프레임**(S3 히어로·S2 왼손) + **정준 시점 모델 실루엣**(양손 × 손등/손바닥) + 대조군(주먹)으로 정의했다. 손을 옆(요측)에서 보는 S2 오른손 뻗기는 해부상 손가락이 한 줄로 겹쳐 보이는 게 맞아 5개 기대값을 걸지 않는다.

### 12.2 결함 3건 — 원인 → 수정 → 정량 가드
| 결함 | 원인(수정 전) | 수정 | 가드(최종) |
|---|---|---|---|
| 손 모양 | 손바닥 = 납작 8각 판, 엄지 = 손목에서 바로 나온 6각 막대(무지구 없음), MCP 일직선, 손목 잘록함 없음 | `rig.js ANAT`(손 길이 0.186, 손바닥/중지 0.96, 너비/길이 0.452, 검지<중지>약지>소지, MCP 아치), 8각 타원 손가락(너클·지문 살·손톱), 12점 손바닥 단면(무지구·소지구), 엄지 중수골은 무지구 살에 묻힘 + 대립 회내 결합, 엄지–검지 물갈퀴, 손목 slerp 링. 집기는 엄지·검지 지문이 캔디에 0.15–0.3 mm 로 닿게 수치 풀이 | `anatomy.test.mjs` 7개, 실루엣 14/14(히어로 8·대조군 2·정준 4) |
| 손목 꺾임 | 손 방향(`hand.fwd/dorsal`)과 팔 방향(`hand.arm`)이 독립 월드 벡터 → 척측 편위 최대 73.5°, 264 손 프레임 중 254 위반 | 어깨 → 2관절 IK → 전완 회내 → 손목 굴곡·편위 FK(트랙이 관절각 자체), 가동 범위·타원 원뿔·도달·팔꿈치·화면 손목 각 검사 | `rig_check.mjs` 450프레임 × 양손 위반 **0**(R 굴곡 0–18°·편위 −5–4°·회내 −40–62°·팔꿈치 54–114°, 화면 손목 각 최대 18.5°), `limits.test.mjs` |
| 젓가락 관통 | 뚜껑 원판을 컵 중심 근처에서 66° 세웠고 젓가락이 그 평면을 가로지름(침투 4.39 mm), 테에도 1.33 mm | 뚜껑 = 테에 붙은 절반 + 접힌 선(들뜸 1.6 mm)에서 뒤로 젖힌 2단 날개(두께 0.6 mm), 젓가락 = 6각 테이퍼 두 짝을 열린 쪽 테 위에 얹음(두 접점에서 아랫면 = 테 윗면). 메시·충돌이 같은 `props.js` | `collision_check.mjs` 450프레임 침투 > 0.5 mm **0**(젓가락–테 0.00 mm 접촉, 젓가락–뚜껑 −22 mm), `collide.test.mjs`(옛 배치 회귀 검출 포함) |

### 12.3 손 좌우(요약 — 정본 `assets/intro3d/SCENARIO.md`)
| 샷 | 오른손 R | 왼손 L |
|---|---|---|
| S1 | 화면 밖(젓가락 = R 이 놓은 흔적) | 화면 밖 |
| S2(왼쪽 어깨 너머) | 팔이 화면 오른쪽에서, 손 x 0.45–0.80. 120–130 엄지 화면 왼쪽 → 131–175 아래(캔디 집기 158) → 176–199 손바닥 뒤집기 → 200–209 엄지 오른쪽(손바닥이 카메라 쪽) | 화면 왼쪽 아래 구석, 손등 위, 엄지 화면 오른쪽, 정지 |
| S3(1인칭) | 화면 오른쪽(x 0.55–0.75), 팔 오른쪽 아래, 손등 위, 엄지 화면 아래 | 화면 밖 |
`handedness.test.mjs` 가 시나리오 블록 = timeline, 렌더 카메라 투영(매 프레임) = 정의, 메시 엄지 측·det·감김을 검사한다.

### 12.4 lofi 파라미터와 조정법
- 강도 한 줄: `assets/intro3d/timeline.json` → `"lofi": { "default": 0.55, … }`. 0.3(960×540·6bit, 은은함) / 0.55(640×360·5bit, 기본) / 0.8(480×270·5bit, 거칠고 어두움). 바꾼 뒤 `bash tools/intro3d/render.sh --frames 0-449 --audit --camera` → `encode.sh`.
- 미리 보기만: `bash tools/intro3d/look_compare.sh 100,165` → `out/intro2/look_compare_full.png`·`_crop.png`(같은 프레임 4값 나란히).
- 녹기 시작(226)부터 30프레임 동안 0 으로 램프(`tracks['lofi.env']`), 그 사이 238(360→540)·245(540→원래) 두 단계 + 그레인·스캔라인·안개·텍스처가 매끈히 사라지고 색수차가 오른다. 식은 `schema.md §5.6`(Godot/Unity 이식용).
- 선택 근거: 0.3 은 1차와 차이가 작아 "깨끗한 그래픽"과 구별이 약하고, 0.8 은 270p 에서 S2 손가락 폭이 내부 3–4 px 로 줄어 손가락 사이 틈이 1 px 이하·안개가 책상 끝을 삼킨다. 0.55 는 손가락 5–7 px·틈 2 px 이상으로 실루엣이 유지되면서 벽 셀·디더·스캔라인이 분명히 보인다.

### 12.5 지표 재정의(룩에 맞게)
의도된 디더·그레인·스냅 지터는 위반이 아니다. ②③④ 는 Bayer 한 주기(출력 12 px) 박스 평균 영상에서, ③ 은 lofi 구간에서 ⑨(윤곽 왕복 ≥ 2 내부 px = 위반)로 대체, ⑧ 잡음 예산(평평한 타일 고주파 잔차 ≤ 1.5×예측 + 1, 예측 = √(Δ²/12 + (grain·255)²/12 + 스캔라인²); lofi 0 구간 ≤ 0.8), ⑩ 렌더 전 가드 3종 합산. 정의는 `frame_metrics.py` 상단·`schema.md §8`.

### 12.6 견적 변동(§11 대비)
| 항목 | INTRO1 | INTRO2 이후 |
|---|---|---|
| 렌더(1080p) | 2.03 s/프레임 | lofi 구간 0.44–0.51 s(내부 640×360×2), 그 밖 ~1.9 s → 이 컷 평균 1.14 s. 60 s 인트로는 lofi 비중에 따라 35–60 분 |
| 손 포즈 1종당 | 수작업 벡터 | 관절각 트랙 + 가드(관절·충돌)가 즉시 위반 보고 → 포즈 1종 ≈ 0.1 일(집기류는 `pinch_world_solve.mjs` 로 풀이) |
| 견적 | 6–7 에이전트 일 | **5.5–6.5 에이전트 일**: 리그·가드·lofi 가 생겨 손 클로즈업 샷 공수 −1 일, 대신 양손·소품 접촉(봉지 찢기·캔디 세 알) 충돌 모델 추가 +0.5 일 |
| 영상 용량(60 s) | webm 15 MB · mp4 38 MB | webm ≈ 39 MB · mp4 ≈ 119 MB(그레인 — §12.8) |
| 위험 | 6각 단면 가독 | 해결(8각 타원). 남은 위험: 몸통 모델 없음 — 어깨 너머 구도에서 어깨가 화면에 들어오면 팔이 허공에서 끝남(카메라를 어깨 밖에 두는 제약), lofi 에서 얇은 데칼은 스냅 제외 표시(`noSnap`) 필요 |

### 12.7 재현(INTRO2)
```bash
node --import ./tools/intro3d/test/register.mjs --test tools/intro3d/test/*.test.mjs   # 단위 테스트 27(해부·좌우·관절·충돌·lofi)
node --import ./tools/intro3d/test/register.mjs tools/intro3d/rig_check.mjs            # 관절 가드 → out/intro2/rig_check.json
node --import ./tools/intro3d/test/register.mjs tools/intro3d/collision_check.mjs      # 충돌 가드 → out/intro2/collision.json
bash tools/intro3d/render.sh --frames 0-449 --audit --camera                         # → out/intro2/frames
bash tools/intro3d/silhouette_render.sh && python3 tools/intro3d/silhouette.py         # 실루엣 가드
bash tools/intro3d/review_round.sh r5                                                 # 가드 + 지표 + 시트(review/r5)
python3 tools/intro3d/osc_reference.py list --metrics out/intro2/metrics_r5.json > out/intro2/ref.txt
bash tools/intro3d/render.sh --frames @out/intro2/ref.txt --ss 3 --out out/intro2/frames_ref && python3 tools/intro3d/osc_reference.py judge --metrics out/intro2/metrics_r5.json --test out/intro2/frames --ref out/intro2/frames_ref
bash tools/intro3d/finalize_intro2.sh                                                 # 룩 비교·인코딩(+640×360 저화질)·영상 확인·4K 정지
python3 tools/intro3d/collect_final.py r5                                             # contact_sheets·metrics_final
```

### 12.8 결과(최종 = 5회차)
| 항목 | 값 |
|---|---|
| 영상 | mp4 29.7 MB · webm 9.8 MB · 저화질 640×360 webm 0.79 MB(15 s). 60 s 환산 mp4 ≈ 119 MB · webm ≈ 39 MB · 저화질 ≈ 3.2 MB |
| 렌더 | 1.14 s/프레임(단독; lofi 구간 0.44–0.84, 그 밖 ~1.9), 4K 2.8 s/프레임, VP9 133 s · H.264 36 s |
| 가드 | 관절 0 · 충돌 0 · 실루엣 14/14 · 좌우 테스트 27/27 |
| 결정성 | 최종 코드 표본 14프레임 역순·새 프로세스 바이트 동일. 450프레임 전수 재검증(최종 코드, `render.sh --frames 0-449 --verify --out out/intro2/verify_full`)은 호스트 부하(load ~24)로 이 기록 시점에 아직 진행 중 — 끝나면 `out/intro2/determinism_full.json` 에 결과가 남는다(프레임 PNG 는 해시 비교에 쓰이지 않아 미리 삭제). 4회차 전수 검증은 역순 450/450 동일, 새 프로세스 단계만 컵 소스 수정 뒤 실행되어 컵이 보이는 프레임이 달랐다(코드가 바뀐 것 — 컵이 안 보이는 210–279 는 동일). |
| 지표 | ①②④⑤⑦⑧⑨ 0, ③ 기준본 판정 후 0, ⑥ 최대 56.5 |
| 영상 충실도 | SSIM Y mp4 0.984 · webm 0.965(디더·그레인 — INTRO1 0.996·0.980) |
| 보라 | 마지막 프레임 trip32 5.2 %, 팔레트 일치 100 % |
- 용량: 프레임마다 바뀌는 그레인이 프레임 간 압축을 깨 INTRO1 대비 mp4 3.1배·webm 2.6배.

## 13. INTRO2B — global low-res 룩(전역 저해상도, 2026-12-30)
주인님: *"화질이 너무 높아… 실제 사물 모양은 유지하되 픽셀 여러 개를 뭉개서… 1, 2, 3 세 개(3 이 가장 낮게)"*, 정정 *"카메라 움직임에 따라 뭉개지는 픽셀 집합이 달라져서 사물 모양이 달라지는 걸"*. 산출·수치: `out/intro2b/report.md`.
- **방식**: 완성 영상을 사후에 줄였다 키우지 않는다. 3D 장면을 내부 (16/9·h)×h 에 **AA 없이**(슈퍼샘플 1×·MSAA 0·Nearest RT, 잔상 RT 도) 그려 정수배 최근접 확대 → 카메라가 움직이면 어느 면이 어느 내부 픽셀에 걸리는지가 바뀌어 윤곽·얇은 물체가 프레임마다 다르게 뭉개진다(PS1 식 픽셀 크롤). 지오메트리는 원래 그대로. 전 프레임(램프다운·환각·S4 평면화 포함) 적용, 색수차·왜곡·S4 격자·팔레트는 내부 해상도 위에서 같은 파라미터.
- **파라미터**(`timeline.json lofi.global`, 식 `schema.md §5.6.1`): `height`(0 = 끔, 기본 — 기존 렌더 바이트 불변), `aa:false`, `snapPx` 1·`snapMinGrid` 640(스냅 격자 하한), `bits` 0(색 깊이는 기존 lofi 램프만), `dither`. 렌더 덮어쓰기 `render.sh --gh 216`(`--gsnap` 시험용).
- **3단계**: v1 360(640×360 ×3) · v2 216(384×216 ×5) · v3 135(240×135 ×8). 메일용 `out/intro2b/lowres_v{1,2,3}.mp4` 6.6/7.9/7.2 MB(H.264 420, CRF 24/24/26 — 9 MB 한도).
- **전체 인트로(INTRO3)에 쓰는 법**: `"lofi": { …, "global": { "height": 216, … } }` 한 줄(1080 의 약수: 360·270·216·180·135). 다른 키는 그대로. 손·젓가락 가드는 지오메트리 기준이라 영향 없음.
- **한계**: ① 블라인드 살 같은 얇은 평행선은 v2·v3 에서 강한 모아레·이동 중 번쩍임(무 AA 의 본질, 줄이려면 지오메트리 단순화). ② 정점 스냅을 내부 px(240 격자)로 거칠게 하면 큰 면의 보간 깊이가 수 cm 기울어 `room_shell` 받침면(4 mm 뒤)과 z-fighting — 그래서 스냅 격자는 640 하한(크롤은 래스터에서 나오므로 룩 손실 없음). 새 소품에 얇은 겹면(데칼·받침면)을 넣으면 `noSnap` 또는 간격 ≥ 4 mm 유지. ③ 블룸은 원래 해상도 가우스(부드러운 빛 번짐 유지). ④ 그레인 때문에 mp4 CRF 를 24–26 으로 올려야 9 MB 안 — 디더 체커가 조금 무뎌짐. ⑤ 1080 의 약수가 아닌 높이는 오류.
- **가정**: S4 격자(640)보다 global 이 거칠면 global 우선(팔레트 Bayer 도 내부 픽셀 단위), 같거나 고우면 S4 그대로. v3 135 는 판독 가능(손·컵라면·캔디·봉지 식별)으로 판단해 높이 조정 없음. 원본 S1·S2 는 이미 INTRO2 lofi 640×360 이라 v1 과 가깝고, 차이는 v1 이 녹은 뒤·S4 까지 이어진다는 점.
- **검증**: 단위 테스트 31/31(신규 4), 결정성 global 135 표본 6프레임·끔 2프레임 역순·새 프로세스 바이트 동일, 전 프레임 전역 튐 0, 정지 구간 윤곽 변화 0 %, 느린 손떨림에서 뒤집히는 덩어리 두께 = 내부 픽셀(3·5·8 px).
- **도구**: `tools/intro3d/intro2b_{stills.sh,render_all.sh,encode.sh,probe_all.sh,compare.py,pops.py,probe.py}`. 웹 배포에서 문제면 `lofi.grainMax` 를 낮춘다(디더·해상도·스냅은 시간 불변 또는 카메라 이동 때만 변하므로 영향이 작다 — 미측정).
