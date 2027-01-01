# INTRO3D — 로우폴리 3D 인트로 파이프라인 (INTRO1 스파이크 → INTRO2 2차 수정)

> 상태: INTRO2 2차 수정 완료(2026-12-30) — 손 모양·손목·젓가락 관통 수정, 손 좌우 시나리오(`assets/intro3d/SCENARIO.md`), 녹기 전 「칠라스 아트 풍」 저화질. 변경 요약·가정·수치는 **§12**. 게임 코드·데이터 변경 없음, 커밋 없음.
> INTRO3(전체 50 s 인트로) 진행: **INTRO3A 새 자산 완료(2026-12-31, §14)** — 룩 기본값 전역 135(240×135) 적용, INTRO2 재현은 `render.sh --gh 0 --spike`. **INTRO3B C1–C4 연기 완료(2026-12-31, §15)** — 컷 단위 타임라인(`cuts[]` + `cN.` 트랙) 도입. **INTRO3C C7–C8 평면화·도착·이음 완료(2026-12-31, §16)** — 글림 정면 눈부터 → 뒷모습(픽셀 동일), 바닥 B, 전역 격자 135→360, 마지막 프레임 휘도 50.6. **INTRO3D C5–C6 녹아내림·카드 통로 완료(2026-12-31, §17)** — 팔 구간 녹음·물방울 16·봉지 점액 결합, 카드 통로(새 연출), C6 끝 = C7 시작. **INTRO3E 병합·러프 완료(2026-12-31, §18)** — 1500 f 평면 정본 `timeline_1500.json`, 가드 1500 f × 양손 위반 0, 러프 영상 `out/intro3/rough_540p30.mp4`(50 s·8.23 MB) — 주인님 검토 ② 대기.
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

## 14. INTRO3A — 새 자산(콘티 §4.1 W1, 2026-12-31)
산출: `assets/intro3d/scene/{clues,bag_held,candy_pinch,arrival,moog_back,statics}.js`(신규·완성), `room.js`·`main.js`·`materials.js`·`actors.js`·`collide.js`·`index.html` 연결, `timeline.json`(handPoses `hold_bag`·`pinch_b`·`pinch_c`, fold `envelopes`·`photo_frame`, `silhouetteCanonicalExtra`, `lofi.global.height` 135), `schema.md §4.7·§5.8`, 정지 렌더 `out/intro3/assets/*.png`(자산마다 3면 + 135 룩 1장, 시트 `sheet_*.png`, 보라 표 `purple_table.md`·`metrics.json`). 단위 테스트 `tools/intro3d/test/assets3a.test.mjs`. 커밋 없음.

### 14.1 자산 요약(상세 표: `schema.md §4.7`)
| 자산 | 결과 |
|---|---|
| ① 봉투 더미 | DL 창 봉투 4장(붉은 띠 32 mm = 폭 29 %, 가는 줄, 빈 주소 창), 맨 위 한 장만 윗변 톱니 + 빈 편지 38 mm. 글자 0. 데칼 겹면 없이 윗면을 영역 격자로 칠함, noSnap, OBB 5, fold |
| ② 뒤집힌 액자 | A4 액자를 선반 −z 끝에 엎음, 받침 다리(17 cm)가 위로 선 실루엣. 사진·얼굴 0. OBB 2, fold. 책 시작을 z −1.21 로 당김 |
| ③ 쥔 봉지 + `hold_bag` | 구김 메시 316 tri + OBB 3, 엄지 물갈퀴 쥐기(아래 가정 4), `bag.held` 트랙으로 손 행렬에 붙고 책상 봉지는 숨김 |
| ④ 캔디 b·c 집기 | `pinch_candy_solve.mjs` → `candy_pinch.js`(포즈 + attach 손목 목표·어깨·pole·회내·굴곡·편위), timeline 포즈 등록, `candies[]` 지원(main·collision_check) |
| ⑤ 무그 뒷모습 + 쿼드 | `moog_back_gen.py` → 64×64(trip32 7색), DataTexture 최근접 쿼드, 게임 격자 텍셀 + 활성 격자 스냅, `moog.fill` 아래→위 채움 |
| ⑥ 버섯 갓 바닥 | 낮은 돔 + 앰버 점, floor_cap 토큰, `capfloor.fill`, noSnap |
| ⑦ 창구 변형 | 마키·창틀 하강(창틀 = 창구 흰 테), 블라인드 말림, 판·턱·창 안쪽 어둠·유리 + 반달 구멍·번호표 함(글자 0), 벽 패치, `counter.lower` |
| ⑧ 꺼진 휴대폰 | 이미 있음(화면 + `phone.glow`) — 확인 후 **반사 띠만 추가**(비스듬한 띠 2, 알림 빛이 켜지면 묻힘) |
| (선택 B) 촉수·번호표 비트 | 만들지 않음(D3 = A) |

### 14.2 가정(자율 결정)
1. **룩 확정 반영**: `lofi.global.height` 를 135 로 켬(브리프 첫 지시). INTRO2 영상 재현은 `render.sh --gh 0`. `lofi.test.mjs` 의 프레임별 단계 검사 5개는 `--gh 0` 사본(tl0)으로 돌게 바꾸고, 기본값 135(전 프레임 240×135)를 새로 고정.
2. **액자 = 엎어 둠**(콘티 §3 문구 "뒷면 받침이 보이게 엎어 둠"). 이전 시도의 '세워서 뒤로 돌림'은 C1 시점에서 거의 옆면만 보여 버림. 4×6 은 135 단계 C1 원경에서 받침이 2–3 px 라 **A4(8×10")** 로 키움 — 원경에서는 여전히 받침 다리 세로 획 하나(내부 ≈ 5 px)만 남는다(말하지 않고 보이는 수위, W2 가독 검사가 판정).
3. **봉투 띠 굵기**: 콘티의 "640×360 에서 ≥ 3 px" 기준은 135 단계 C1 원경(봉투 전체가 내부 3 px 남짓)에서는 불가능 — 띠를 폭의 29 % 로 키워 C2 근경(135)에서 확실히 읽히게 하고, C1 원경은 '붉은 줄 무늬 종이 더미'로 읽히는 것을 하한으로 삼음. 뜯긴 윗변·편지는 근경 정지에서만 보이는 약한 단서.
4. **봉지 쥐는 법 = 엄지 물갈퀴**. 이전 풀이(엄지 지문으로 누름, 몸통 수직 처짐)는 1인칭에서 봉지가 손바닥 밑에 숨고 엄지가 손등 실루엣에서 사라졌다(정지 렌더로 확인). 판을 엄지 근위 마디 ↔ 검지 중수골 요측에 끼우고 몸통을 손바닥 쪽 + 요측 밖 35° 로 처지게 다시 풀었다 → 엄지 끝이 요측 밖 59 mm, 손등 투영 엄지–검지 틈 9.5 mm(봉지 없이 실루엣 5). **봉지 포함 실루엣 5 의 실측 의미는 "네 손가락 + (엄지∪봉지)"** — 엄지가 봉지 윗변을 쥐므로 손등 투영에서 겹친다(timeline `why` 에 명기). 콘티 표현("엄지와 무지구 사이")과는 쥐는 지점이 물갈퀴 쪽으로 조금 옮겨졌다.
5. **봉지 크기·색**: 책상 위 봉지(11×15 cm)와 같은 물건으로 읽히게 쥔 봉지를 10.4×11.8 cm 로 키우고, 손 밑 그늘에서 분홍이 회보라로 뜨던 것을 정점색 비례 발광(`uEmisVert` 0.3, 새 유니폼 — 다른 재질은 0)으로 바꿈.
6. **시안 캔디(candy_c) 이동**: 옛 자리(봉지 윗면, y +2.6 cm)는 책상 위 봉지 충돌 OBB 안이라 어떤 집기도 봉지를 뚫었다(풀이 침투 3.95 mm). 봉지 입구 밖 책상 (−1.186, −1.338) 으로 옮김 — '봉지 입구에서 쏟아진 한 알' 의미 유지. 캔디 위치 정본을 `statics.js CANDY_REST` 로 모으고 room.js 가 읽는다. 스파이크 S1 구도에서 시안 한 알 위치만 바뀐다.
7. **캔디 b·c 집기 = attach 프레임 자세만**. 어깨·pole 은 앰버(S2 f158)와 같은 몸 자세로 고정하고 손목 목표를 풀었다(정렬 잔차는 출력 반올림 몫 0.16 mm — 런타임 pinchOffset 이 맞춤). 손이 다가오고 빠지는 궤적·점프컷 키는 C3 담당(INTRO3B).
8. **무그 뒷모습**: 정면을 고쳐 쓰는 1차 시도(얼굴 픽셀 지우기)는 눈·넥타이 흔적이 얼룩으로 남아 폐기, 정면의 비율·팔레트로 부품(갓 돔 + 테 밑면·뒤통수·몸·팔·다리)을 64 격자에 직접 그리는 생성기로 바꿈. 빛은 왼쪽 위(정면의 반대), 갓은 반대쪽으로 기움. 정면의 떠 있는 보라 포자는 뺌(뒷모습 실루엣 단순화·보라 감소), 갓의 보라 점(정면과 같은 색)은 유지 — 스프라이트 안 보라 2.1 %.
9. **스프라이트 격자**: 텍셀 1 = 게임 논리 격자 1칸(640×360 의 1 px, 1080p 3 px)으로 2D 게임의 무그와 같은 화면 크기. 위치는 그 프레임의 **활성 격자**(post.grid 와 lofi 내부 해상도 중 거친 쪽)에 스냅. **135 단계에서는 활성 격자가 240×135 라 64 텍셀이 내부 24 px 로 점 샘플링된다**(`arrival_look_c8.png` — 갓·몸 형태는 남지만 거침). → 결정 필요(아래 14.5).
10. **창구**: 창틀을 마키와 같이 내려 창구의 흰 테로 쓰고(가운데 살 = 두 칸 창, 반달 구멍은 왼쪽 칸), 블라인드는 말려 올라가게, 내려간 창틀 위 창 구멍은 벽 패치가 페이드로 메움(패치 색은 벽 재질 uColor 를 매 프레임 따름 — C7–C8 벽 틴트 중성화와 자동으로 맞음). 판 깊이 16.5 cm 는 내려간 창턱(창 벽 +16 cm)을 감싸기 위한 값.
11. **자산 상태 트랙 이름**(`bag.held`·`counter.lower`·`capfloor.fill`·`moog.sprite`·`moog.fill`)에는 컷 접두를 붙이지 않았다 — 자산 상태(어느 컷에서 바꿔도 같은 의미)라서. 트랙이 없으면 기본값(전부 숨김·안 쥠)이라 정본 timeline 에는 키를 넣지 않았고, 키는 각 컷 담당이 자기 구간에 넣는다.
12. **보라 지표**: 양자화 전 사실적 방 장면을 trip32 최근접으로 분류하면 어두운 갈색·회색이 PAL6(#2b0f3a)·PAL5 로 붙어 보라+마젠타 24–98 %(의미 없음). 판정은 지각 보라(색상 255–330°) — 단 **trip32 바탕 계열(PAL 0–2) 픽셀을 뺀 값**(C8 창구 안쪽·양옆 어둠은 설계상 게임 바탕 #120a2a 라 색상만 보면 보라). INTRO3C 의 C7–C8 지각 보라 가드도 같은 제외가 필요할 것(제안 — `frame_metrics.py` 는 수정하지 않음).
13. **잠재 결함 수정**: `collide.js ramenShapes` 뚜껑 판에서 넓이 0 삼각형(u = ±R 칸)이 `closestOnTri` 0/0 = NaN 을 내 침투가 NaN(비교 false → 위반을 놓침)이 될 수 있었다 → 넓이 0 삼각형 제외. 기존 가드 결과 불변(스파이크 450 f 위반 0).

### 14.3 정량 가드(최종)
| 항목 | 값 |
|---|---|
| 단위 테스트 | 42/42(기존 31 + 새 11: 봉투 2·액자·봉지·캔디 b/c·캔디 위치·스프라이트·격자 정렬·창구·갓·방 통합) |
| 충돌(스파이크 450 f, 새 정적 형상 포함) | 위반 0 |
| 충돌(변형 `guard/bag_hold.json` f210–225: S3 히어로 손 = hold_bag + bag.held) | 위반 0 — 판 ↔ 엄지 근위 0.135 mm·손바닥 0.158 mm(허용 0.3), 다른 손가락 ≥ 8.9 mm |
| 충돌(변형 `guard/pinch_bc.json`: b·c 집기 자세, candies[] 세 알) | 위반 0 — 지문 접촉 b 0.16/0.09 mm · c 0.14/0.15 mm, 다른 마디 ≥ 5 mm |
| 관절(같은 두 변형, rig_check) | 위반 0(b·c 손목 굴곡 −4.4–1.3°·편위 −2.9–2.5°·회내 46°·팔꿈치 61–74°) |
| 실루엣 | 18/18(기존 14 + 대조군 4: hold_bag 봉지 포함 5·없이 5, pinch_b 2·pinch_c 1 — 기대 ≤ 3) |
| 결정성 | 스파이크 f60·215·449(960×540) 역순·새 프로세스 바이트 동일, 패치 뷰(스프라이트·쥔 봉지) 새 프로세스 재렌더 동일 |
| 보라(지각, 바탕 제외) | 방 자산 정지 0–3.9 %, C8 자산만(`isolate_arrival`) 1.9 %(trip32 2.8 %), C8 전체(스파이크 S4 벽 포함) 7.1 %, 창구 근접 3D 뷰 12.1 %(스파이크 마키의 마젠타 네온관이 화면을 채움 — neon_cmy 허용 색) |
| 면 수 | 봉투 더미 570(4장) · 액자 74 · 쥔 봉지 316 · 창구 ≤ 200 · 갓 ≤ 200 · 스프라이트 2 (스파이크 컵라면 472 · 봉지 206) |

### 14.4 남은 한계
- 135 단계 원경 가독: 액자는 받침 세로 획, 봉투는 붉은 줄 무늬 덩어리 수준(C1). 근경(C2)에서 띠·창·편지가 읽힌다. W2 가독 검사가 최종 판정.
- 책상 봉지 → 쥔 봉지는 `bag.held` step 으로 바뀌는 즉시 교체(형상이 다름) — C4 담당이 손이 봉지를 덮는 프레임이나 움직임 블러 구간에 놓아야 튐이 안 보인다. 봉지 녹아내림 결합(C5)용으로 정점 속성 `aBagUV`(봉지 매개변수 u·v)만 넣었고 aAxis·aLow 결합은 C5 담당.
- 1인칭 히어로 자리(스파이크 f212–215 카메라)에서는 처진 봉지 아래쪽이 화면 아래로 나간다(`bag_held_a_pov.png`) — 손을 조금 더 들거나 시선을 낮추면 보인다(`bag_held_look_pov_down.png`). C4 카메라·손목 키는 INTRO3B.
- 창구 근접 시 번호표 함·반달 구멍은 C8 직교 원경(640 격자)에서 각각 몇 px — 실루엣 수준.
- C8 전체 장면의 보라는 스파이크 S4 의 라벤더 벽·바닥 색 몫(자산 몫 1.9 %) — 벽 틴트 중성화는 INTRO3C.

### 14.5 결정 필요(INTRO3C·주인님)
- **C8 의 격자**: 콘티는 C7 끝에 게임 격자 640×360·trip32 로 수렴해 2D 카드와 이어지는 그림인데, 확정 룩(전역 135)은 C8 까지 240×135 로 덮어 무그 64×64 가 내부 24 px 로 뭉개지고 2D 카드(640×360)와 해상도가 이어지지 않는다. 안: (a) C7 의 픽셀 단계(1158·1182·1206·1230)에 맞춰 global 을 135 → 360 으로 올려 C8 을 게임 격자로 끝냄(이음 우선, 스프라이트 1:1) (b) 끝까지 135(룩 일관, 스프라이트 거침). 자산은 두 경우 모두 동작(활성 격자 자동 스냅) — `arrival_a_c8_640.png`(a) · `arrival_look_c8.png`(b) 비교.

### 14.6 재현
```bash
node --import ./tools/intro3d/test/register.mjs --test tools/intro3d/test/*.test.mjs        # 42/42
node --import ./tools/intro3d/test/register.mjs tools/intro3d/hold_bag_solve.mjs 15000 4     # hold_bag 풀이 → bag_held.js BAG_HOLD
node --import ./tools/intro3d/test/register.mjs tools/intro3d/hold_bag_check.mjs             # 현재 BAG_HOLD 재측정
node --import ./tools/intro3d/test/register.mjs tools/intro3d/pinch_candy_solve.mjs 4000 --write   # → candy_pinch.js
python3 tools/intro3d/intro3a_timeline_patch.py                                              # handPoses·fold·대조군 등록(멱등)
python3 tools/intro3d/moog_back_gen.py                                                       # → moog_back.js + out/intro3/assets/moog_back_{64,x8}.png
node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3a_guard_variants.mjs     # → out/intro3/assets/guard/{bag_hold,pinch_bc}.json
node --import ./tools/intro3d/test/register.mjs tools/intro3d/collision_check.mjs --timeline out/intro3/assets/guard/bag_hold.json --frames 210-225 --out out/intro3/assets/guard/collision_bag_hold.json
node --import ./tools/intro3d/test/register.mjs tools/intro3d/collision_check.mjs --timeline out/intro3/assets/guard/pinch_bc.json --frames 0-19 --out out/intro3/assets/guard/collision_pinch_bc.json
bash tools/intro3d/silhouette_render.sh out/intro3/assets/sil && python3 tools/intro3d/silhouette.py --dir out/intro3/assets/sil --out out/intro3/assets/silhouette.json
bash tools/intro3d/asset_stills.sh                     # 자산 정지(패치 = out/intro3/assets/views/*.json, 정본 timeline 불변)
python3 tools/intro3d/asset_sheets.py > out/intro3/assets/purple_table.md   # 시트 + 보라 표
bash tools/intro3d/render.sh --frames 0 --glb          # glb 재생성(새 소품 포함, 스프라이트는 PNG)
```
진단 도구: `intro3a_view_probe.mjs`(카메라 겨냥), `purple_mask.py`(보라 픽셀 위치), `hold_probe.mjs`(손 로컬 캡슐).

## 15. INTRO3B — C1–C4 연기(콘티 §4.1 W2+W3, 0–629, 2026-12-31)
산출: `timeline.json`(`cuts[]` c1–c4 + `c1.`–`c4.` 트랙 60여 개, 새 포즈 `hold_b`·`hold_c`·`rest_open`), `scene/cuts.js`(해석)·`body.js`(보이지 않는 앉은 사람)·`desk_bag.js`(봉지 껍질), `main.js`(`post.blink` 눈꺼풀·`bag.grab` 봉지 부착)·`post.js`·`index.html`(`?spike=1`)·`collide.js`(`closestOnTri` 내보냄)·`statics.js`(시안 캔디 자리)·`candy_pinch.js`(재풀이), `SCENARIO.md §3`, `schema.md §2.1–2.2·§8`. 도구: `intro3b_build.mjs`(생성기 — 수치 정본), `resolve_timeline.mjs`, `intro3b_grab_solve.mjs`(+ `intro3b_grab.json`), `intro3b_cam_probe.mjs`, `intro3b_lhand_search.mjs`, `intro3b_sheet.py`, `intro3b_scenario_block.py`, `clue_roi.mjs`, 진단 `intro3b_near_probe.mjs`·`intro3b_grab_probe.mjs`, 가드 확장(`rig_check` 해석본·캔디 여러 알·카메라 근접, `collision_check` 해석본·머리·봉지 껍질·집기, `frame_metrics` ⑪·여러 프레임 단계·`maxAbsDL`·점프컷, `render_frames --spike --auxdir`). 테스트 `tools/intro3d/test/intro3b.test.mjs`(4). 검토 `out/intro3/b/review_rounds.md`(r0–r5), 시트 `out/intro3/b/review/`. 커밋 없음.

### 15.1 결과(최종 r5, 540p 0–629)
관절 위반 0(양손) · 카메라 근접 최소 13.3 cm · 침투 위반 0(지문 ↔ 캔디 0.09–0.22 mm, 봉지 물갈퀴 1.04 mm/허용 1.5) · 실루엣 9/9 · 단서 가독 ⑪ 통과(띠 ≥ 3 px 152 f, 받침 126 f) · 지표 ①②③④⑦⑧⑨ 예외 외 0 · 결정성 16 f 역순·새 프로세스 동일 · 단위 테스트 46/46 · 렌더 0.11 s/프레임.

### 15.2 가정(자율 결정)
1. **컷 병렬 편집 방식**: 정본 timeline 이 아직 스파이크(450 f)라, 컷마다 `cuts[]` 한 줄 + `cN.` 트랙을 두고 `resolveTimeline` 이 이어 붙인다(규칙 `schema.md §2.1`). 렌더는 기본이 해석본, 스파이크 재현은 `--spike`. 기존 테스트(스파이크 기준)는 그대로 통과. W6(INTRO3E)는 해석본을 정본으로 굳히면 된다.
2. **C3 카메라**: 스파이크 S2 어깨 너머 자리는 보이지 않는 머리의 입이 화면 안이라 "입으로" 가는 손이 허공에 멈춰 보였다 → 6 cm 낮추고 더 내려다봄(입이 화면 위 밖). 몸통 모델 없음 제약은 유지.
3. **C4 1인칭 위치**: 콘티의 스파이크 S3 카메라(방 가운데)는 책상 봉지에 손이 닿지 않는다 → 눈을 의자 자리(1.24 m)에 두고, 봉지를 쥔 뒤 **룰렛 소리(600) 쪽으로 의자·고개를 오른쪽 121° 돌려** 창을 정면에 둠(콘티 "창은 C4 부터 화면 중심 축"은 C4 끝에서 성립). 히어로 = 스파이크 S3 f215 의 강체 변환(관절각 그대로) + 손목 6.5 cm 위(봉지가 화면 안에).
4. **봉지 교체**: 쥔 구김 봉지를 책상 봉지에 겹치는 손 방향은 팔로 불가능(회전 오차 108°) → 책상 봉지의 들린 윗변을 엄지 물갈퀴에 끼워(582) 그대로 들고, 고개가 돌아가는 동안 화면 아래 밖(594–614)에서 600 에 교체. "봉지는 끝까지 쥐었다": 582 부터 629(→ C5)까지 오른손이 쥠.
5. **캔디를 입에**: 1인칭에서 입술까지 보이면 손이 카메라 12 cm 안 → 입술 앞 4.5–6 cm 에서 캔디가 화면 아래로 나가고 **538** 에 숨김(콘티 540, 오디오 큐 `candy_mouth` 도 538). C3 의 앰버·마젠타는 점프컷이 입에 넣는 순간을 생략(숨김 = 다음 점프컷 프레임).
6. **깜빡임 "3프레임 단위"** = 닫힘 3 · 검정 3 · 뜸 3(553–561). 콘티의 검은 3프레임(556–558)은 그대로. 눈꺼풀 곡선은 내부 해상도에서 그려져 135 룩과 같은 계단.
7. **단서 가독 기준 해석**: "640×360 으로 줄여도 ≥ 3 px" 를 C1∪C2(띠)·C1(받침)에서 **1초 이상 연속**으로 판정(원경 첫 프레임 띠는 1.8 px — INTRO3A §14.4 의 원경 한계 그대로). 기하가 아니라 실제 렌더 픽셀로 잼.
8. **시안 캔디 이동**(INTRO3A 자산 수치 변경): 봉지 시안 윗변에 붙어 135 단계에서 묻혀 "봉지를 집는" 것처럼 읽혀 4 cm 맨 책상으로, `pinch_candy_solve.mjs --write` 재풀이·`intro3a_timeline_patch.py` 동기화.
9. **flicker 재배치**: C1 a·b·c(스파이크 그대로), C2 d 318, C3 376·점프컷 402·456(1프레임), C4 e 560–561(깜빡임 직후) — 콘티 예외 목록 갱신(C5 f·g·h 와 합쳐 11).
10. **왼손(C3)**: 낮춘 카메라에서 스파이크 자리·자세는 화면 밖/손가락 겹침 → 책상 앞 모서리 안쪽, 척측 15°·신전 25°·회내 70°, 새 포즈 `rest_open`(엄지 옆으로). 포즈 팔레트가 왼손에도 적용됨을 놓쳐 r4 까지 말린 손(hold_b)이었던 결함을 고침.

### 15.3 남은 한계·인계
- C4 → C5 인계 상태와 스파이크 S3 트랙 재사용 변환: `schema.md §2.1`. C5 녹아내림·봉지 점액 결합은 INTRO3D.
- 앰버 집기 정렬 오프셋 25.8 mm(스파이크 키 그대로, align 구간 전체 상수 — 튐 없음).
- 1인칭 고개 팬(584–629)은 빠르다(최대 프레임 차 MAD ≈ 22) — 매 프레임 시트에서 끊김 없는 팬으로 판단, 러프 영상 검토 포인트.
- 지표 ⑤ '속도 튐'은 빠른 팬의 유한 차분(가속 × h)이라 위반 아님(가속 불연속 0) — 임계가 느린 카메라 기준.

### 15.4 재현
```bash
node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3b_grab_solve.mjs 8000 7 --write   # 봉지 집기 자세(선택)
node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3b_build.mjs                         # c1–c4 → timeline.json(멱등)
node --import ./tools/intro3d/test/register.mjs tools/intro3d/resolve_timeline.mjs --out out/intro3/b/timeline_resolved.json
python3 tools/intro3d/intro3b_scenario_block.py                                                         # SCENARIO.md INTRO3 블록
node --import ./tools/intro3d/test/register.mjs tools/intro3d/rig_check.mjs --out out/intro3/b/guard/rig_check.json
node --import ./tools/intro3d/test/register.mjs tools/intro3d/collision_check.mjs --out out/intro3/b/guard/collision.json
bash tools/intro3d/render.sh --out out/intro3/b/sil --timing '' --frames 374,434,486,629 --silhouette R --prefix sil_R_
bash tools/intro3d/render.sh --out out/intro3/b/sil --timing '' --frames 330,380,430,500 --silhouette L --prefix sil_L_
python3 tools/intro3d/silhouette.py --dir out/intro3/b/sil --checks out/intro3/b/timeline_resolved.json --out out/intro3/b/silhouette.json
bash tools/intro3d/render.sh --w 960 --h 540 --frames 0-629 --out out/intro3/b/frames --audit --camera --auxdir out/intro3/b
node --import ./tools/intro3d/test/register.mjs tools/intro3d/clue_roi.mjs
python3 tools/intro3d/frame_metrics.py --frames out/intro3/b/frames --timeline out/intro3/b/timeline_resolved.json --tag b_r5 --outdir out/intro3/b --camera out/intro3/b/camera_path.json --audit out/intro3/b/deform_audit.json --range out/intro3/b/deform_range.json --rig out/intro3/b/guard/rig_check.json --collision out/intro3/b/guard/collision.json --silhouette out/intro3/b/silhouette.json --clues out/intro3/b/clue_roi.json
node --import ./tools/intro3d/test/register.mjs --test tools/intro3d/test/*.test.mjs                    # 46/46
```

## 16. INTRO3C — C7–C8 평면화·도착·이음(콘티 §4.1 W5, 1110–1499, 2026-12-31)
산출: `timeline.json`(`cuts[]` c7·c8 + `c7.`·`c8.` 트랙 50개 — 생성기 `tools/intro3d/intro3c_build.mjs`), `scene/glim_sprites.js`(생성)·`arrival.js`(글림 아틀라스·`glimRect`·번호표·창구 페이드 순서)·`post.js`(픽셀 패스 스프라이트 덮기)·`lofi.js`(`lofi.globalHeight` 트랙)·`main.js`(벽 틴트·가구 슬라이드·바탕색·바닥 B·글림 상태·바닥 층 깊이 오프셋)·`room.js`(글림 실루엣 마커), `schema.md §2.3`, `SCENARIO.md §4`, 콘티 CHAR1 §5.4 diff 적용(바닥 B 로 고침). 도구: `glim_sprites_gen.py`, `seam_check.py`(이음·보라·팔레트·글림 일치), `seam_capture.py`(게임 카드 재캡처 — 서버 필요), `intro3c_{iter.sh,sheet.py,probe.py,pmask.py,metrics.py}`. 테스트 `tools/intro3d/test/intro3c.test.mjs`(6), `assets3a.test.mjs` 기대 id 목록에 번호표 추가. 마지막 프레임 `out/intro3/last_frame_640x360.png`, 이음 `out/intro3/seam/{seam_compare.png,seam.json}`, 검토 `out/intro3/c/review_rounds.md`·`review/`, 정지 `out/intro3/c/stills/`(19장), 지표 `out/intro3/c/{purple_r3.json,metrics_c_r3.json,determinism_1080.json}`. 커밋 없음.
> [메모] 감시자의 `release: INTRO3B`(2dc6893)가 작업 중이던 INTRO3C 파일 일부(`glim_sprites.js`·`glim_sprites_gen.py`·`lofi.js`·`post.js`·`main.js`·`arrival.js`·`timeline.json` 의 당시 상태)를 함께 담았다. 최종 상태는 작업 트리 기준.

### 16.1 결과(최종 r3, 1080p)
지각 보라(바탕·글림 제외) C7 최대 9.35 % · C8 최대 6.98 % · trip32 보라+마젠타(바탕·글림 제외) C8 최대 7.08 %(C7 양자화 구간 6.97 %) · 팔레트 일치 100 %(1278–1499 전 프레임) · 글림 픽셀 = 원본 ×2 바이트 동일 120/120 프레임 · 마지막 프레임 휘도 50.58(카드 배경 43.02, 차 +7.56, trip32 히스토그램 L1/2 0.437) · 지표 ①② 예외 외 0 · 홀드 1497–1499 바이트 동일 · 결정성 1080p 14 f·540p 6 f 역순·새 프로세스 동일 · 단위 테스트 52/52.

### 16.2 가정(자율 결정)
1. **해상도 A안 구현 = 트랙** `lofi.globalHeight`(step): 135 → 180 → 216 → 270 → 360 을 픽셀 단계 네 프레임에. 540p 러프에서는 216·360 이 출력의 약수가 아니라 그 이상인 가장 작은 약수(270·540)로 올린다(러프 전용 근사, 1080p·4K 정확) — 그래서 검토·지표·이음은 1080p 로 했다.
2. **글림 스프라이트는 3D 쿼드가 아니라 마지막 픽셀 패스에서 게임 격자(640×360) 칸 단위로 덮는다.** 3D 쿼드는 노출 램프·ACES·팔레트 양자화를 받아 글림 색이 바뀐다(“픽셀 단위 동일”·“팔레트 100 %”와 충돌). 덮는 쪽은 노출 램프(이음) 중에도 글림 픽셀이 원본과 같다. 무그 쿼드(`moog_sprite`)·버섯 갓(`capfloor`)은 코드에 남겨 두되 C8 에서 켜지 않는다(INTRO3A 테스트·스파이크 정지 렌더 호환).
3. **크기 ×2**(CHAR1 권장, 허브·전투와 같은 화면 크기). 스파이크 마커 자리(z −0.62)에서는 ×2 글림이 창구를 가려 **앵커를 z +0.22**(카펫 끝)로 옮기고, 카펫을 그 자리까지 펼쳤다(`carpet.extend` 1 → 1.62). 직교 화면에서 창구 유리가 글림 머리 위로 보이고, 정면 → 뒷모습 모두 같은 칸 (256, 218).
4. **바닥 B**(주인님 확정): 버섯 갓 대신 카펫 + **번호표 5장**(흰 종이 12×6 cm + 붉은 띠, 글자 0)을 번호표 함 쪽부터 글림 발밑 오른쪽까지. 문어 딜러 첫 대사 "번호표는 밟지 마, 미끄러워."(CHAR2 반영 문구)와 맞물린다. **[1-01 주인님 지시로 버섯 갓 바닥(capfloor)으로 통일 — INTRO4C 에서 반영]**
5. **마커 = 글림 실루엣**(둥근 머리 + 별 끝 안테나 둘, 배율 3.4 — 1380 에 교체되는 2D 실루엣과 높이·폭이 비슷하게). 컷 타임라인에서만 마커·웅덩이를 글림 앵커로 옮긴다(스파이크 재현은 원래 자리, 형상만 글림).
6. **채움 순서**는 텍셀 색·좌표 규칙(눈 상자 안 흰자·별·테 → 안테나 별 → 머리 방사 → 옷깃 → 펜던트 3.5 → 몸 위→아래 → 금화 5.3)을 생성기가 순서표로 굽고, `glim.fillStage`(linear)가 프레임별 문턱. 깜빡임 1386–1387 은 문턱을 0 으로.
7. **돌아서기**: 측면 자산 없이 1449 한 프레임 **뒷모습 외곽의 실루엣** → 1450 뒷모습(CHAR1 §2.4 허용안). 뒷모습은 정면 외곽과 같은 자리에 들어 올린 오른팔·비대칭 안테나를 둬 외곽 튐을 줄였다(경계 폭·높이 차 ≤ 2 px 테스트).
8. **벽 틴트 중성화**: 스파이크 S4 의 보라 기운은 벽 색이 아니라 분할 톤(중간 마젠타 0.4)·채도 1.25 가 회벽을 라벤더로 민 것 → C7 끝 분할 톤 0, 채도 1.1. 벽은 trip32 중성(#5a5478/#9a93b8, 색상 251° 로 지각 보라 범위 밖). `wall.tint` 트랙은 만들어 두고 [1,1,1](이후 조정 손잡이).
9. **장면 밖 바탕 = 게임 바탕 #120a2a**: `scene.bg` 선형값을 그레이딩 역산으로 정함(C8 홀드에서 PAL[1] 로 떨어짐).
10. **이음 기준**: 콘티 ⑥ 의 "2D 카드 ≈44" 는 카드 **배경**(bg_act1, 43.0). 실제 카드 화면은 글 상자(어두운 남색)가 아래 절반을 덮어 23.2 — 판정은 배경 기준(ΔL +7.6 통과), 화면 전체 값은 참고로 기록하고 게임 요청 ①로 넘김. 기준 캡처는 CHAR2 이후 찍힌 `out/uiq0/cutscene_intro_1_1280x720.png`(T4 "발밑은 카펫이다." 반영)를 읽기 전용으로 씀 — 이 세션에서 게임 서버를 띄울 수 없어 `seam_capture.py` 는 재캡처용으로만 둠. **[1-01 정정: 주인님 지시로 B안(카펫) 취소 → A안(버섯 갓)으로 통일, T4 는 "발밑은 버섯 갓이다." 로 복원]**
11. **자막 훅**: T4 = `from 1500`(영상 뒤 카드). T3(640–760)는 C5 구간인데 c5 컷이 아직 없어 c8 목록에 `owner: "c5"` 로 함께 적음 — C5 담당이 옮기면 지운다(INTRO3E 병합 때 id 중복 확인).
12. **C6 → C7 인계**: C7 시작 값을 콘티 C6 끝 사양(카메라 1.9 m·FOV 62·안개 0.6·색수차 4·잔상 0.3·stretchZ 0.5·2D 조명 0.4 …)으로 두고 `schema.md §2.3` 에 표로 남김. INTRO3D 가 C6 끝을 여기에 맞춘다.

### 16.3 게임 쪽 요청(코드 변경 없음 — W9 통합 담당에게)
1. **카드 진입 순서**: 영상 → 2D 카드 0프레임 컷의 첫 화면이 카드 배경이면 이음 ΔL +7.6, 글 상자까지 한 번에 뜨면 +27.4(마지막 프레임 50.6 → 카드 화면 23.2, 어두워짐). 글 상자를 0.3 s 페이드인(또는 첫 줄 타이핑 전 2–3 프레임 배경만)하면 이음이 매끈하다.
2. **정지 화면**: `out/intro3/last_frame_640x360.png`(10.7 KB, trip32 100 %)를 카드 전환 직전 1프레임 정지 화면으로(네트워크 지연 시 검은 프레임 방지, 콘티 ⑤). 게임 캔버스 640×360 에 1:1.
3. **자막 훅 T3** 오버레이(640–760, 하단 1/3)는 게임이 얹는다. 영상에 글자 0.

### 16.4 재현
```bash
python3 tools/intro3d/glim_sprites_gen.py                                                    # → scene/glim_sprites.js + out/intro3/assets/glim_*.png
node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3c_build.mjs              # c7·c8 → timeline.json(멱등, 남의 컷 줄 불변)
node --import ./tools/intro3d/test/register.mjs tools/intro3d/resolve_timeline.mjs --out out/intro3/c/timeline_resolved.json
bash tools/intro3d/render.sh --frames 1110-1499 --out out/intro3/c/frames --camera --auxdir out/intro3/c   # 1080p(검토 정본)
bash tools/intro3d/render.sh --w 960 --h 540 --frames 1110-1499 --out out/intro3/c/frames540              # 540p 러프
bash tools/intro3d/render.sh --frames 1110,1230,1380,1449,1499 --verify --out out/intro3/c/verify         # 결정성
python3 tools/intro3d/intro3c_sheet.py out/intro3/c/frames out/intro3/c/review/rN/every.png --cols 5 --per 25 --range 1110-1499   # 매 프레임 시트
python3 tools/intro3d/seam_check.py --frames out/intro3/c/frames --range 1110-1499 --json out/intro3/c/purple.json                 # 보라·팔레트·휘도·글림 일치
python3 tools/intro3d/intro3c_metrics.py out/intro3/c/frames out/intro3/c/timeline_resolved.json 1110 1499 > out/intro3/c/metrics_c.json   # ①② 축약
python3 -c "import sys; sys.path.insert(0,'tools/intro3d'); from seam_check import load640; from PIL import Image; Image.fromarray(load640('out/intro3/c/frames/f_1499.png')).save('out/intro3/last_frame_640x360.png')"
python3 tools/intro3d/seam_check.py --last out/intro3/last_frame_640x360.png --out out/intro3/seam                                 # 이음(카드 배경 기준 + 카드 화면 참고)
node --import ./tools/intro3d/test/register.mjs --test tools/intro3d/test/*.test.mjs        # 52/52
```
조정 루프: `bash tools/intro3d/intro3c_iter.sh <프레임 목록>`(생성기 → 표본 렌더 → 휘도·보라 표 + 시트), 노브는 `intro3c_build.mjs KNOB`.

## 17. INTRO3D — C5 녹아내림 · C6 공간 붕괴·카드 통로(콘티 §4.1 W4, 630–1109, 2026-12-31)
산출: `timeline.json`(`cuts[]` c5·c6 + `c5.`·`c6.` 트랙 — 생성기 `tools/intro3d/intro3d_build.mjs`, 손편집 금지), `scene/tunnel.js`(신규, 카드 통로), `materials.js`(팔 구간 녹음 `uArmMelt`·봉지 점액 `USE_BAGMELT`·통로 흐름 `uTunnel`·물체별 안개 `uFogMul`), `hand.js`(팔·소매 정점 속성 — 링 중심 축·둘레 시드·aDelay = 1 + u, 물방울 기점 palm·wrist·cuff, `dripAnchorPos`, `meltMaskJS/meltDeformJS(armMelt)`), `bag_held.js`(`bagMeltAt`), `main.js`(트랙 연결·물방울 낙하 지속·`bag.desk`·`portal.fogMul`), `collision_check.mjs`(물방울 기점 공용 식), `intro3c_metrics.py`(flicker 예외 — C7–C8 결과 불변), `schema.md §2.4·§5.2`, `SCENARIO.md §5`(hands 블록 C5). 도구: `intro3d_round.sh`(회차)·`intro3d_iter.sh`(표본)·`intro3d_proxy.sh`(프록시 러프)·`intro3d_purple.py`(컷별 보라)·`intro3d_probe.mjs`·`intro3d_xform_probe.mjs`(진단). 테스트 `tools/intro3d/test/intro3d.test.mjs`(9). 검토 `out/intro3/d/review_rounds.md`(정량 표·회차), 시트 `out/intro3/d/review/r1..r4/`, 프록시 `out/intro3/d/proxy_c6.mp4`(7 s)·`proxy_c6_sheet.png`, 정지 1080p `out/intro3/d/stills/`(12장), 가드 `out/intro3/d/guard/`, 지표 `metrics_r4.json`·`purple_r4.json`·`determinism.json`. 커밋 없음.

### 17.1 결과(최종 r4, 540p 600–1115 + 1080p 표본)
관절 위반 0(630–899, 변형 전 해부학 포즈) · 카메라 근접 최소 23.8 cm · 충돌 0(600–1109, 봉지 판 0.16 mm 접촉·머리·물방울 16) · 실루엣 629/640/660 = 5, 680 = 3(녹은 가닥 맞닿음, 기대 ≥ 3) · 변형 ⑥ 변 늘어남 54.8(≤ 60)·NaN 0 · 지표 ①② 예외 외 0 · 지각 보라 C5 최대 3.8 %·C6 최대 7.6 % · 경계 629/630·899/900·1109/1110 연속(테스트 고정) · 결정성 540p 16 f·1080p 3 f 역순·새 프로세스 동일 · INTRO3C 이음 프레임 1499 픽셀 100 % 동일 · 단위 테스트 61/61 · 렌더 540p 0.18 s/프레임.

### 17.2 가정(자율 결정)
1. **팔 구간 녹음 인코딩**: 콘티 "aTip 팔 구간 −2 를 연속값으로"를 aTip 대신 **aDelay = 1 + u** 로 넣었다. aTip −2(팔) 문턱(−1.5)을 실루엣·충돌·rig_check·restOffset 등 8곳이 쓰고 있어 aTip 을 바꾸면 C3 왼손 책상 얹기·실루엣이 달라진다. armMelt 0 이면 팔 변형 0(테스트) — 앞 컷 렌더 불변.
2. **팔 녹음 범위**: 앞선을 팔꿈치까지(1.0) 보내면 카메라 바로 옆 소매가 화면 절반을 덮는 네온 띠가 되어 봉지가 묻혔다(r1) → **전완 중간까지(0.6)**·소매 네온 ×0.55. "소매·전완까지"는 손목 쪽 소맷부리와 전완 앞쪽이 녹는 것으로 충족.
3. **변형 전 포즈 유효**: 녹는 동안에도 리그는 hold_bag 그대로(봉지를 쥔 채), 처짐은 메시(셰이더)만. 2단에서 손목을 7 cm 들어 올린 것은 처진 살·봉지가 화면 안에 남게 하려는 연기(눈앞으로 들어 봄).
4. **봉지 결합 = 강체 이동 + 아랫변 처짐**: 봉지 정점에 aAxis·aLow 를 따로 주는 대신 판 중심 한 점의 손바닥 녹음 변위를 봉지 전체에 주고 아랫변만 더 늘였다(가닥과 다른 봉지 색 유지, 네온 ≤ 0.3 은 쥔 윗변만). 손바닥이 다 녹은 뒤 판(분홍 주름 뭉치)이 손 자리에 남는 것은 "봉지는 끝까지 쥐었다"의 그림으로 둠.
5. **물방울 16 프레임 = 콘티 오디오 drip 프레임 그대로**(696·723·756·780 · 800–898 12개). 기점은 손가락 9 · 손바닥 3 · 손목 3 · 소맷부리 2 — 손가락 밖 기점을 위해 `finger` 에 palm·wrist·cuff 를 허용. 떨어진 뒤에는 손이 화면을 떠나도 낙하를 그림(스파이크는 결과 불변 — 손이 숨기 전에 바닥에 닿음).
6. **C5 시선**: 스파이크 S3 시선은 창보다 아래라 마키가 화면 위쪽에 머묾 → 640–790 에 방위 100 %·높낮이 50 % 창 쪽으로. 손이 화면 아래로 빠지지 않게 손·어깨를 눈 세로축으로 같이 돌리고(몸통이 따라 돈 것) 손목은 높낮이를 85 % 따라 올림.
7. **C6 레일 방향**: 콘티는 "마키를 향해 전진 + 상승"이지만 C7 시작 자리(0, 1.9, 1.05)는 창에서 3.2 m 뒤다(INTRO3C 인계 값, 남의 트랙). 900–975 전진·상승 뒤 975–1109 짙은 안개(1.15) 속에서 물러나며 오르게 했다 — 방이 검게 꺼져 있어 뒤로 가는 것이 읽히지 않고, 앞으로 흐르는 느낌은 카드 통로(카메라 쪽으로 흘러옴)가 맡는다. 마키는 안개 배율 0.3 으로 남김.
8. **카드 통로 = 새 메시 56장(뷰 공간)** + 접힌 방 물건의 흐름(`tunnel.flow`). 방 물건만 흘리면 "카지노 카드 통로"로 읽히지 않는다고 판단. 카드는 시선 축에서 각 반지름 ≥ 24°(마키 유리 안으로 모이지 않게 — 프록시 r0 결함), 카메라 ≥ 0.55 m(near 평면 통과 없음), 1108 에 0(C7 은 정의하지 않음).
9. **보라 판정 = 지각 보라(바탕 제외)**: trip32 최근접 보라+마젠타는 양자화 전 사실적 장면에서 의미가 없다(보라가 없는 C4 도 17 %, INTRO3A §14.2-12). 1106–1109 는 C7 시작 상태(8.1 %)로 수렴.
10. **책상 봉지 숨김(`bag.desk`)**: 손이 화면을 떠나면(`hand.visible` 0) `bag.held` 가 꺼져 책상 위 봉지가 C6–C8 에 다시 나타나던 것을 C6 시작에 막았다. C7–C8 도 이 값을 이어받는다(INTRO3C 트랙 불변, 1499 이음 프레임 픽셀 동일 확인).
11. **자막 훅 T3** 은 `c5.textHooks` 로 옮겼다. `c8` 목록의 `owner: "c5"` T3 는 남의 컷 줄이라 그대로 — **INTRO3E 병합 때 중복 하나를 지울 것**.
12. **lofi 램프 단계 프레임**: 전역 135 가 내부 해상도를 계속 덮으므로 630–660 램프에서 바뀌는 것은 색 깊이(642 5 → 6 bit, 649 끔)와 그레인·스캔라인·안개·텍스처 — 이름은 INTRO2 와 같게 `lofi_res_up_1/2`.

### 17.3 남은 한계·인계
- 890–930 숨 고르기(카메라 거의 정지 40 f) — 러프 영상 검토 포인트. 콘티의 `fold_snap` ×12(930–1050)는 카드 통로 리듬에 맞춰 11 f 간격으로 둠.
- C5 2단 창 유리(마키 유리 빛)는 채도 1.45 에서 여전히 넓은 앰버 면 — 스파이크 S3 룩 그대로(glow 0.7 → 0.55 로만 줄임).
- 러프는 540p(전역 135 → ×4). 1080p 전체 렌더·인코딩은 W7(INTRO3E).

### 17.4 재현
```bash
node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3d_build.mjs          # c5·c6 → timeline.json(멱등, 남의 컷 줄 불변)
bash tools/intro3d/intro3d_proxy.sh 900-1109 out/intro3/d/proxy_c6                       # 프록시 러프 7 s + 시트
bash tools/intro3d/intro3d_round.sh r4                                                     # 가드 → 540p 600–1115 → 시트 → ①② → 보라
bash tools/intro3d/render.sh --w 960 --h 540 --frames 630,700,866,1060,1109 --verify --out out/intro3/d/verify   # 결정성
node --import ./tools/intro3d/test/register.mjs --test tools/intro3d/test/*.test.mjs      # 61/61
```
조정 루프: 환경 변수 `INTRO3D_KNOB`(JSON, 예: armMax 0.5)를 주고 `bash tools/intro3d/intro3d_iter.sh <프레임 목록>`.

## 18. INTRO3E — W6 병합(1500 f 정본·가드 통합) + W7 r1 러프(2026-12-31)
산출: `assets/intro3d/timeline_1500.json`(평면 정본, 생성물) · `timeline.json`(기본 트랙 `bag.desk`, c8 T3 중복 제거) · `schema.md §2.5`(병합 규칙 + 컷·flicker·의도 단계/변화·오디오 큐·자막 훅·실루엣·홀드 전체 표)·`§8.1`(지표 재정의) · `SCENARIO.md`(기계 검사 블록 INTRO3C 추가, §6 1500 f 손 좌우 요약). 도구: `intro3e_merge.mjs`(병합 + 점검, `--check`), `intro3e_tables.py`(schema 표 생성), `intro3e_sheet.py`(칸 크기 지정 시트), `intro3e_review.sh`(시트·지표·보라 회차), `intro3e_metrics.sh`(frame_metrics 요약), `intro3e_encode.sh`(메일용 mp4 ≤ 9.5 MB). 수정: `intro3d_build.mjs`(c5 `bag.desk` 0 명시), `intro3c_build.mjs`(T3 슬롯 삭제), `silhouette_render.sh`(기본 대상 = 1500 f 정본), `frame_metrics.py`(전역 저해상도·노출 램프·팔레트 디더 재정의). 테스트 `tools/intro3d/test/intro3e.test.mjs`(7) — 전체 68/68. 러프 `out/intro3/rough_540p30.mp4`, 보고서 `out/intro3/rough_report.md`, 회차 기록 `out/intro3/review_round_1.md`, 시트 `out/intro3/e/review/r1/`, 지표·가드 `out/intro3/e/`. 커밋 없음.

### 18.1 결과(r1, 540p 1500 f)
관절 0(R 570 f·L 180 f) · 충돌 0(0–1499) · 실루엣 19/19 · 병합 점검 0 · 결정성 20 f 역순·새 프로세스·본 렌더 바이트 동일 · 지표 ① 0 · ② 1 · ③ 75(전역 저해상도 1019 f 는 ⑨ 판정) · ④⑤⑥⑦⑧ 0 · ⑨ 1 · ⑪ 통과 · 지각 보라 컷별 최대 9.37 % · C8 trip32 7.82 % · 이음 7/7(1080p f1499 = INTRO3C 마지막 프레임과 픽셀 동일) · 영상 50.0 s·8.23 MB·SSIM Y 0.963 · 렌더 0.24 s/프레임. 결함 목록·수정안 `out/intro3/review_round_1.md §2`.

### 18.2 가정(자율 결정)
1. **"1500 f 정본으로 병합" = 평면본 생성물 + 편집 원본 유지.** `timeline.json` 을 해석본으로 덮으면 스파이크 재현(`--spike`)·컷 생성기 3개(자기 컷 줄만 다시 씀)·스파이크 기준 테스트가 모두 깨진다 → 편집 원본은 `cuts[]` + `cN.*` 그대로 두고, `resolveTimeline` 결과를 `timeline_1500.json` 으로 굳혀 Godot/Unity·게임 통합·파이썬 도구의 정본으로 삼음. 둘의 일치는 테스트가 막는다(생성기를 다시 돌린 뒤 `intro3e_merge.mjs` 를 잊으면 실패).
2. **책상 봉지 결함은 W6 병합 범위로 고침**(C1–C4 0–581 에서 봉지가 렌더되지 않음 — INTRO3D 부작용, 각 단위가 자기 구간만 렌더해 놓침). 접두 없는 스파이크 기본 트랙 추가는 병합 담당의 몫으로 판단(스파이크 렌더 불변 — 값 1 = 원래 동작).
3. **오디오 큐는 콘티 표와 다르게 정한 것을 근거와 함께 허용**(`AUDIO_DEVIATIONS`: candy_mouth 538 · bag_rustle 582 · roulette_far 810 · drone_pitch_up · roulette_stop · eye_blink ×2 · glim_turn). `desk_bell` 은 D3 = A 라 없음.
4. **지표 재정의 3건**(§8.1): 전역 135 크롤을 ③ 위반으로 세면 녹은 뒤 전 구간이 위반(501 f)이 되어 의미가 없다 — INTRO2 의 lofi 와 같은 논리로 ⑨ 에 넘김. 이음 노출 램프·C8 팔레트 디더도 의도. 재정의 뒤에도 남는 ③ 은 실제 결함(창구 유리 색 계단·블라인드 모아레)을 가리켰다.
5. **rough_v2 생략**: 1–2 프레임 수정으로 끝나는 결함이 없었다(치명 결함은 렌더 전에 고침). 나머지는 구간 수정 + 주인님 판단(녹은 손 가독)이 필요해 INTRO3F r2 로.
6. 러프 인코딩: H.264 yuv420p CRF 18 에서 시작해 9.5 MB 이하가 될 때까지 +2 → CRF 24(8.23 MB). scale 필터 없음.

### 18.3 남은 한계·인계(INTRO3F)
- r2 수정 후보: C8 창구 하강 유리 색 계단·블라인드(1320–1376) · C5 녹은 손 가독(주인님 판단) · 이음 램프 길이 · C3 시작 손 위치 · C7 시작 형광등 띠. 상세 `out/intro3/review_round_1.md §2`.
- 540p 러프는 C7 의 216·360 을 270·540 으로 근사 — ③(1232–1316)·⑨ 1207 은 1080p 에서 기준본 판정으로 다시 잰다.
- 프레임 PNG(540p 1500장·검증·1080p 표본)는 지웠다. 재현은 아래.

### 18.4 재현
```bash
node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3e_merge.mjs                     # 병합 점검 + timeline_1500.json(생성기를 다시 돌린 뒤 반드시)
python3 tools/intro3d/intro3e_tables.py > out/intro3/e/tables.md                                    # schema.md §2.5 표
node --import ./tools/intro3d/test/register.mjs tools/intro3d/rig_check.mjs --timeline assets/intro3d/timeline_1500.json --out out/intro3/e/guard/rig_check.json
node --import ./tools/intro3d/test/register.mjs tools/intro3d/collision_check.mjs --timeline assets/intro3d/timeline_1500.json --out out/intro3/e/guard/collision.json
bash tools/intro3d/silhouette_render.sh out/intro3/e/sil && python3 tools/intro3d/silhouette.py --dir out/intro3/e/sil --checks assets/intro3d/timeline_1500.json --out out/intro3/e/silhouette.json
bash tools/intro3d/render.sh --w 960 --h 540 --frames 0-1499 --out out/intro3/e/frames --audit --camera --auxdir out/intro3/e --timing out/intro3/e/render_timing.json
bash tools/intro3d/render.sh --w 960 --h 540 --frames 31,179,180,330,368,402,456,510,556,629,630,700,866,900,1050,1110,1230,1380,1449,1499 --verify --out out/intro3/e/verify
bash tools/intro3d/intro3e_encode.sh out/intro3/e/frames out/intro3/rough_540p30                   # ≤ 9.5 MB
bash tools/intro3d/intro3e_review.sh r1                                                             # 시트 + 지표 + 보라
bash tools/intro3d/intro3e_metrics.sh r1b                                                           # frame_metrics 요약만
bash tools/intro3d/render.sh --frames 1499 --out out/intro3/e/f1080 && python3 tools/intro3d/seam_check.py --last <640 PNG> --out out/intro3/e/seam
node --import ./tools/intro3d/test/register.mjs --test tools/intro3d/test/*.test.mjs                # 68/68
```
