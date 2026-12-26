# pixelcore 적용 공통 지침 (sonnet 아트 에이전트; 질문 금지; 커밋 금지)
## pixelcore 란
GitHub `xikhar/pixelcore`(MIT)는 "빛이 계산되는" 픽셀아트 에이전트 스킬 + 의존성 0 의 **WebGL2 지연 조명(deferred 2D light) 엔진**이다. 장면을 PLANE(깊이 평면)·SHAPE·FORM(법선)·MATERIAL·LIGHT(키·필·램프·그림자·헤이즈·반사·블룸)·MOTION 으로 조합하고, 빛을 계산한 뒤 **팔레트로 스냅**한다. 스프라이트를 붙여넣지 않는다(법칙 2: 붙여넣은 비트맵 = 스티커). 따라서 우리 프로젝트에서의 올바른 적용 대상은 **장면 에셋(배경·타이틀)** 이다. 이미 만든 캐릭터·코인·아이콘 스프라이트에는 적용하지 않는다(그 에셋은 RD Flow/코드 스프라이트 규칙 유지).
스킬 폴더 `$S` = `/home/agent/work/ext/pixelcore/skills/pixelcore`(컨테이너 안에서는 `/s`). **먼저 `$S/SKILL.md` 를 전부 읽고, 네 deliverable(still / loop)의 route 에 적힌 references 를 읽어라**(`node $S/scripts/ref.mjs --route still` 등). 그 방법(스펙→plan→blockout→테스트 스트립(albedo/normal/light/occluder 뷰)→라운드)을 **실제로 따른다**.
## 실행 환경(중요)
호스트에는 Chrome 이 없다. 우리가 만든 래퍼를 쓴다: `bash tools/pxbox.sh start`(한 번; 이미 떠 있으면 무시) 후 **모든 pixelcore 명령은 `bash tools/pxbox.sh run <컨테이너 작업경로> '<명령>'`**. 컨테이너 안 경로: 프로젝트 `/w`(= `/home/agent/work/tripflip`), 스킬 `/s`. WebGL2 는 SwiftShader(소프트웨어)라 프레임 시간 수치는 의미 없고 정지 화면 캡처는 수 초. 예:
```
bash tools/pxbox.sh run /w/px 'S=/s; node $S/scripts/new-project.mjs act1 --kind still --size 640x360 >/dev/null; cd act1; export PX_PORT=<고유포트>; node $S/scripts/serve.mjs --port $PX_PORT --detach; node $S/scripts/shot.mjs index.html --out shots/first.png --view final,prelut,albedo,normal,light,occluder --scale 2'
```
포트는 에이전트마다 다르게(PX1=8761, PX2=8762, PX3=8763 부터 증가). 프로젝트는 `px/<slug>/`(레포 안; `engine/`·`shots/` 는 gitignore). `round.mjs`/`--handover` 시간 예산은 **씬당 60분**(`--budget 60`), 루프는 90분. 단, 우리 쪽 완료 기준(아래)이 우선이다.
## 우리 프로젝트 제약(스킬의 기본값보다 우선)
- 결과물은 **640×360**, 정수 배율로 표시되는 게임 배경이다. 전투 배경은 **중앙 하단(테이블·손패)과 캐릭터 영역(x 32~160, x 328~640 · y 100~244)이 차분**해야 한다(코인·UI 가독성; `tools/sprites/bgmock.py` 로 합성 목업 검증 — ART_BIBLE §6.2 정숙 영역). 화려함은 상단·가장자리·원경에.
- **색 정체성은 trip32**(`palette/trip32.hex`, 램프 `palette/trip32_ramps.json`): 장면의 색상군(인디고·바이올렛·마젠타·시안·라임·오렌지·옐로)을 유지하되, pixelcore 의 `mixRamps/litRamp/paletteBudget` 로 **조명이 만드는 중간 톤을 포함한 확장 팔레트(≤ 96색)** 를 쓰는 것은 허용한다(기존 32색 배경보다 입체감을 얻는 것이 이 작업의 목적). 스티커 같은 순백·순흑 남발 금지. 외곽선 없음(월드 아트). 싸이키델릭 모티프(만화경·프랙탈·소용돌이·눈알·버섯·네온)는 **막별 모티프 표(ART_BIBLE §6.1)** 를 따른다.
- 광과민성 안전(ART_BIBLE §11.1): 정지 이미지라면 무관, 루프/사이클링이 있으면 초당 3회 초과 점멸·큰 면적 급변 금지.
- **게임이 읽는 파일 형식(유지)**: `assets/bg/bg_<slug>_{far,mid,near}.png`(640×360; far 불투명, mid/near 알파 0/255) + `assets/bg/bg_<slug>.json`(레이어 목록·parallax·cycles 등, 기존 파일 형식을 읽고 맞출 것). 깊이 평면별 레이어는 pixelcore 페이지에 `?only=far|mid|near`(해당 평면만 그림) 같은 URL 파라미터를 직접 추가해 각각 캡처하고, 알파는 depth 뷰(z ≥ 0.97 = 빈 하늘)로 만든다. 레이어를 합치면 `final` 과 같아야 한다(합성 검증). 새 장면이 팔레트 사이클링을 하지 않으면 json 의 `cycles` 를 빈 배열로 두되 가능하면 **far 의 하늘·후광 램프 색들을 사이클 그룹으로 지정**해 계속 움직이게 한다(기존 cycles 형식 참고; 사이클 대상 색은 far 에서 고유하게 쓰이는 색이어야 한다).
- 결정론: 시드 고정, `shot.mjs … --t 0 --strict` 를 두 번 찍어 바이트 동일 확인.
## 품질 게이트(채택 기준)
1. 기존 배경(`assets/bg/` 현재본)을 먼저 `assets/bg_legacy/` 로 **복사 보존**한다(삭제 금지).
2. 씬마다 `out/px/compare_<slug>.png`(왼쪽 기존 / 오른쪽 pixelcore, 같은 전투 레이아웃 합성 목업 2장씩)를 만들고 **Read 로 열어 정직하게 비교**: 입체감·싸이키델릭·읽힘(UI·코인 가독)·막 정체성. **명백히 나을 때만 채택**(`assets/bg/` 교체). 아니면 채택하지 말고 `assets/bg_px_candidates/` 에 두고 이유를 보고.
3. 채택 시 `tools/sprites/test_bg.py` 등 기존 배경 테스트가 새 파일에 맞게(확장 팔레트 허용·정숙 영역 대비) 통과하도록 **테스트를 정당하게 갱신**(기준을 낮추는 게 아니라 확장 팔레트 규칙으로 바꾸고 이유 주석), `npm test` 전체 통과, 클라이언트에서 실제 표시(`bg_<slug>` 사용 화면)를 Playwright 로 캡처해 Read 로 확인(전투 화면 1장 + 해당 화면). 로컬 서버: `STORE_DIR=out/qa_store_px PORT=<포트> COOKIE_SECURE=false node src/server/server.js` 백그라운드, `docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 ...`(`bypass_csp=True`; 필요하면 `tools/pw.sh` 참고).
4. 최종 응답 10줄 이내: 씬별 채택/보류와 이유, 사용한 pixelcore 기능(조명 연산자·재질·평면), 느낀 한계(소프트웨어 GL 속도·32색 한계 등), 확인 못 한 것.
