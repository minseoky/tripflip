# INTRO4A — 무료 3D 손·팔·모션·소품 에셋 조사와 파이프라인 적합성 (2026-12-31)

> 담당 INTRO4A. 조사 + 실험만, 커밋 없음. 증거: `out/intro4a/web/`(받은 라이선스·페이지 원문), `out/intro4a/{hand_*,compare_hands}.png`, 다운로드 `assets/intro3d/vendor/webxr_generic_hand/`(196 KB, LICENSE.md 동봉).
> 환경 제약: `WebSearch`/`WebFetch` 도구는 거부되어 **URL 을 직접 curl/urllib 로 받아** 원문을 확인했다. 받지 못한 항목은 표에 "미확인"으로 두고 **사용 불가**로 분류했다(출처 없는 라이선스 주장 금지).

## 1. 후보 표
라이선스 칸은 받은 원문 인용. 적합도 = 우리 파이프라인(three.js 0.188, 전역 240×135 무 AA 최근접 확대, 손은 CPU 절차 메시 + 셰이더 녹아내림)에 얹기 쉬운 정도.

| # | 이름 | 분류 | 출처 | 라이선스(원문) | 형식 | 폴리·본 | 손가락 관절 | 적합도 |
|---|---|---|---|---|---|---|---|---|
| 1 | **WebXR Input Profiles `generic-hand`** (= `oculus-hand` 과 바이트 동일) | 손 메시+리그 | https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets/profiles/generic-hand | `packages/assets/LICENSE.md`: "MIT License … Copyright (c) 2019 Amazon … to use, copy, modify, merge, publish, distribute, sublicense, and/or sell" (루트 LICENSE.md 는 W3C Software and Document License 이나 "Unless otherwise specified in individual packages" — assets 패키지가 MIT 를 따로 지정) | glb ×2(좌·우 각 94 KB) | 1360 정점·2314 삼각·25 관절, 텍스처 0 | **있음**(손목+5지×4~5, 중수골·근위·중위·말단·끝) | **상** — 작고 스킨 메시, 좌·우 별개 메시(미러 불필요). 아래 §3 실험 |
| 2 | Quaternius Universal Base Characters | 몸 전체(손 포함) | https://quaternius.com/packs/universalbasecharacters.html | 페이지: "Free to use in personal, educational and commercial projects. (CC0 License)" · itch 페이지 "Asset license Creative Commons Zero v1.0 Universal" | FBX·glTF·Blend | 11.5k tri, Humanoid 리그 | 손가락 본 유무는 **받아 열어 보지 못함**(미확인) | 중 — 몸 전체라 1인칭 팔엔 과함, 손만 분리 필요. 다운로드는 itch "name your own price" 흐름 — 이번엔 시도하지 않음 |
| 3 | Quaternius Universal Animation Library | 모션 120+ | https://quaternius.com/packs/universalanimationlibrary.html | "Free to use in personal, educational and commercial projects. (CC0 License)" | FBX·GLB·Blend | 휴머노이드 리그(2 와 호환) | 손가락 포함 여부 미확인 | 중 — 이동·전투·이모트 위주. 집기·컵라면·창구 서류 동작은 목록에 **없음**(페이지 기술 범위) |
| 4 | KayKit Adventurers | 캐릭터(스타일라이즈) | https://kaykit.itch.io/… (kaylousberg.itch.io/kaykit-adventurers) | 페이지: "Asset license Creative Commons Zero v1.0 Universal" · "for personal and commercial use, no attribution required. (CC0 Licensed)" | FBX·GLTF | 로우폴리, 리그 있음 | 손은 뭉툭한 덩어리(미확인, 직접 열지 않음) | 하 — 손가락 독립 관절 기대 어려움, 룩이 우리 사실형과 다름 |
| 5 | Kenney 게임 에셋 전반 | 소품·캐릭터 | https://kenney.nl/support | "all game assets on the asset pages are public domain licensed (CC0) … Attribution is not required" | glb·fbx·obj | 초로우폴리 | 손 없음(기본) | 중(소품) — 컵라면·휴대폰 직접 대응 팩은 확인 못 함 |
| 6 | three.js `CCDIKSolver` | IK | https://github.com/mrdoob/three.js (examples/jsm/animation/CCDIKSolver.js) | three.js LICENSE: "The MIT License" (이미 `tools/intro3d/vendor/LICENSE.three.txt`) | js | — | — | 중 — 스킨 본 체인 전용. 우리는 이미 자체 2관절 IK(`rig.js`) 보유, XR 손은 FK 포즈로 충분 |
| 7 | fullik (FABRIK 이식) | IK | https://github.com/lo-th/fullik | 저장소 LICENSE: "The MIT License Copyright © 2010-2018 three.js authors" (원문 파일 확인; 저작권자 표기가 three.js 라 정확한 귀속은 재확인 필요) | js | — | — | 하 — 필요성 낮음 |
| 8 | THREE.IK | IK(FABRIK) | https://github.com/jsantell/THREE.IK | "The MIT License Copyright © 2018 Jordan Santell" | js | — | — | 하 — 오래된 three 버전 가정 가능, 필요성 낮음 |
| 9 | Mixamo | 몸·모션 | https://www.mixamo.com (FAQ 403 으로 원문 못 받음) | **원문 미확인** | fbx | — | 있음(알려짐) | **사용 불가/자동화 불가** — Adobe 계정 로그인 다운로드, 약관 원문 확인 못 함 |
| 10 | CMU Mocap DB | 모션캡처 | http://mocap.cs.cmu.edu/ (두 URL 모두 타임아웃) | **원문 미확인** | bvh/asf | 몸 위주(손가락 캡처 없음 — 일반 상식, 미확인) | 없음 추정 | **사용 불가(미확인)** |
| 11 | MakeHuman / MPFB | 생성기 | https://static.makehumancommunity.org/mpfb/faq.html | 페이지에 "Can I sell models made with MPFB?" 항목은 있으나 **답변 원문을 확인 못 함** | blend/obj | — | 있음(기본 리그) | **사용 불가(미확인)** — Blender 도 이 환경에 없음 |
| 12 | Sketchfab CC0/CC-BY 손 | 손 메시 | https://sketchfab.com | **조사 못 함**(다운로드가 계정 로그인·모델별 라이선스) | — | — | — | 사용 불가(미조사) |
| 13 | Poly Haven · OpenGameArt · itch CC0 팩 | 소품 | — | **조사 못 함**(페이지 확인 안 함; `poly.pizza/about` 404) | — | — | — | 사용 불가(미조사) |
| 14 | VRM/VRoid 샘플, Rigify 손 리그, Blender Studio 리그 | 몸·손 | — | **조사 못 함** | — | — | — | 사용 불가(미조사) |

정직한 범위: 표 1~8 만 원문을 직접 확인했다. 9~14 는 이 세션에서 근거를 못 얻었다.

## 2. 상위 3 추천과 판정
1. **손 메시 = #1 WebXR generic-hand(MIT)**. 25 관절 스킨·1360 정점·좌우 별개·손목은 열린 원통(소매·커프 안으로 들어가므로 문제 없음).
2. **모션 소스 = 에셋 없음 → "관절 포즈 키프레임 + FK/IK 를 직접 쓴다"**(현재 `timeline` 의 handPoses·관절각 트랙·`rig.js` IK 유지). 조사한 CC0 모션(UAL)은 집기·그릇·서류 동작이 없고 손가락 여부도 미확인. 몸 전체 리타게팅은 1인칭 팔 샷에 불필요. 대안(#2+#3)은 받아서 열어 보기 전까지 보류.
3. **소품 = 자체 제작 유지**(컵라면·젓가락·캔디·봉지는 이미 충돌·녹음 셰이더와 묶인 절차 메시; Kenney 류 CC0 소품은 240×135 에서 어차피 색 덩어리이고 팔레트 10색·녹음 속성 재작업이 필요). 버섯 숲 등 새 소품이 필요할 때만 Kenney(CC0) 검토.

**판정: 손 메시만 교체(권장), 팔·소맷부리·소품·IK·가드는 자체 유지.** 근거는 §3 — 형태 품질이 분명히 높고(손바닥 윤곽·엄지 물갈퀴·손가락 굵기 변화·주먹 너클), 본 구조가 관절 단위라 포즈 트랙을 각도 3개 → 본 회전으로 그대로 옮길 수 있으며, 240×135 에서도 5지·엄지 분리가 자체 손보다 덜 끊겨 읽힌다.

## 3. 실험 — WebXR generic-hand 를 현재 three.js 경로에서
방법: `tools/intro3d/_4a_harness.html`(임시) — 같은 카메라·조명·같은 `WebGLRenderTarget` 240×135 무 AA 최근접 → ×8 확대(전역 lofi 와 같은 방식)와 1080p 직렌더. 현재 손은 `hand.js buildHand()`(평면 법선)를 같은 포즈 표기로. 캡처 `out/intro4a/hand_{fist,open,grip}_{lofi,hd}.png`(외부 손), 나란히 `out/intro4a/compare_hands.png`(4구획: 손등 HD · 손등 lofi · 손바닥 HD · 원경 lofi; 위 행 현재·아래 행 외부).
- 로드: GLTFLoader 로 glb → `SkinnedMesh`. 본은 평면(본끼리 부모 없음) 구조라 **내가 FK 를 직접 계산**(피벗 회전 누적, 굴곡축 = 관절 로컬 X, 손등 = +Y — WebXR 규약) 후 본 행렬에 기록. 기준틀은 손목→중지 끝(손가락), 손목 +Y(손등)으로 우리 손 로컬(+Y 손가락, +Z 손등)에 정렬, 크기 변환 없음(1:1 = 현재 손과 같은 0.19 m 급).
- 포즈: 현재 리그 표기 `[mcp,pip,dip,spread]`·엄지 `[abd,flex,mcp,ip]` 를 그대로 받아 변환(open·fist·grip = 원통 쥐기).

**자체 손(현재) 평가**: 손바닥이 각진 상자형이고 손목과 접합선이 보임, 손가락이 같은 굵기의 곧은 막대, 엄지가 손바닥에서 튀어나온 막대, 주먹은 너클이 네모 블록으로 나열. 팔레트 평면 음영이라 형태 결함이 그대로 드러남(주인님 평가와 일치).
**외부 손 평가**:
- open — 손등·손바닥 모두 자연스러운 윤곽, 엄지 물갈퀴·손가락 끝 가늘어짐. 손가락 벌림 부호는 내가 맞춘 것이라 소지가 약간 과하게 벌어짐(튜닝 몫).
- fist — 손가락이 손바닥 쪽으로 말려 들어가며 너클 윤곽이 둥글다. **메시 찢어짐·스킨 캔디랩 없음**. 엄지는 손가락 위로 가로지르나 손등 뷰에서는 보이지 않음.
- grip — **접촉 해결을 하지 않아** 원통 표면을 손가락이 뚫고 나옴(손바닥 뷰 HD 에서 구멍처럼 보임). 이것은 소품 위치를 눈대중으로 놓은 실험 한계이지 에셋 결함이 아님 — 실제 통합은 현재 `pinch_world_solve.mjs`/충돌 가드가 본 체인에 대해 다시 풀어야 한다(§4).
- 손목 비틀림: 손목 관절은 고정(회내 미적용)이라 이 실험에서는 **평가 못 함**. 전완 회내는 현재 `rig.js` 가 손 행렬로 가지므로 같은 방식이면 무관.
- 240×135: open·fist·grip 모두 실루엣이 읽힌다. 자체 손은 음영 단계 때문에 손가락 끝 손톱 흰 점이 노이즈로 남고(원경), 외부 손은 매끈한 그라디언트라 **내부 픽셀 경계에서 톤 줄무늬**가 생김 → 파이프라인의 셰이딩 단계·trip32 양자화를 거치면 자체 손과 비슷해질 것(이번 실험은 그 단계를 넣지 않았음 — 한계).
- 결론: **형태 품질 상**, 관절 표현 상(굴곡 시 체적 유지), lofi 가독 동등 이상.

## 4. 통합 위험
- **스키닝**: 현재 손은 CPU 가 매 프레임 메시를 재생성하고 `aTip/aAxis/aStrand/aLow/aDelay` 속성으로 GLSL 녹아내림을 구동(`hand.js`, `schema.md §4.3·§5.2`). 스킨 메시를 쓰면 (a) CPU 스키닝으로 정점을 계산해 같은 정적 메시 경로(`setHandGeometry`)에 넣고 (b) 속성은 정점별로 새로 계산해야 함(손끝 거리 기반 `aTip`, 링 중심 `aAxis` 는 본 축에서 유도, `aDelay` 는 가장 영향 큰 본의 손가락). **이 2번이 가장 큰 공수**(녹음 감사 `meltDeformJS` 미러·`deform_audit` 재검증 포함). 추정 1.5~2 에이전트 일.
- **본 이름**: WebXR 25 관절 이름(`index-finger-phalanx-proximal` …)이 자체 `ORDER`(thumb…pinky) 포즈 표기와 1:1 매핑 가능(이번 실험이 그대로 사용). 본 축은 XR 추적 프레임이라 임의 방향 → 굴곡축 = 로컬 X 라는 규약을 **가정**했고 렌더로 확인했으나 엄지 CMC 축은 근사(abd 0.5배·flex 0.9배 보정)라 엄지 대립 자세는 풀이 필요.
- **스케일**: 1:1 로 같은 크기였음. 손바닥 길이·손가락 마디 길이가 `ANAT` 와 달라 **집기 풀이(`pinch_world_solve`, `candy_pinch.js`, `hold_bag` 판)·충돌 캡슐·손 실루엣/해부 테스트(`anatomy.test.mjs` 7)가 새 손 기준으로 재풀이·재작성** 필요.
- **색·팔레트**: 메시는 단색 재질·텍스처 0 → 정점 색을 우리 SKIN/PALM/NAIL 톤으로 칠하면 됨(텍스처 보정 불필요). 손톱·소매·커프는 별도(소매 튜브는 현재 절차 생성 유지, 손목 열린 원통을 커프 안에 묻음). 고정 10색 팔레트·보라 비율 규칙은 정점 색이 기존 SKIN 계열이면 영향 없음(피부는 갈색 계열).
- **좌우·미러 금지 규약**: 좌우 별개 glb 를 그대로 쓰므로 미러 행렬 없이 준수(`handedness.test.mjs` 엄지 측·det·감김 검사는 통과해야 함 — 별도 검증 필요).
- **저장소 용량**: glb 2개 188 KB. 무시 가능(커밋해도 무방, 메인 판단).
- **glb 내보내기**: `intro_hand.glb` 는 기존 자체 손 정적 내보내기 — 스팀 이식 B 안(`INTRO3D.md §7.2`)에서는 스킨 메시가 오히려 엔진 가져오기에 유리.

### `docs/CREDITS.md` 추가 초안(커밋은 메인)
```
## INTRO4 손 메시 (사용 시)
- WebXR Input Profiles `generic-hand` 손 모델 — MIT License, Copyright (c) 2019 Amazon.
  https://github.com/immersive-web/webxr-input-profiles (packages/assets/LICENSE.md 사본: assets/intro3d/vendor/webxr_generic_hand/LICENSE.md)
```
(MIT 이므로 저작권 고지·라이선스 사본 동봉 필수. 웹 배포는 영상만이라 영상 자체에는 표기 의무 없음 — 소스·glb 재배포 시 사본 동봉.)

## 5. 못 한 것
- Quaternius UBC/UAL·KayKit 는 다운로드하지 않았다(itch "name your own price"/드라이브 흐름 — 시도하지 않음, 받아 본 뒤 손가락 본 유무 확인이 남음).
- Mixamo·CMU·MakeHuman/MPFB·Sketchfab·Poly Haven·OpenGameArt 는 원문 확인 실패·미조사 → 사용 불가.
- 집기 접촉 풀이, 손목 회내, 셰이딩 단계·trip32 양자화, 녹음 셰이더 결합은 실험하지 않았다.
- 다운로드 합계: `assets/intro3d/vendor/webxr_generic_hand/` 196 KB(커밋 안 함).
- 임시 도구(삭제 가능): `tools/intro3d/_4a_*`.
