# RD 후보 선별 공통 지침 (아트 디렉터, sonnet, 눈으로 보고 판단, 질문 금지, 커밋 금지)
먼저 읽어라: `briefs/CONTEXT.md`, `docs/ART_BIBLE.md §4.3·§4.6`(캡션·품질 게이트 체크리스트), `data/rd/README.md`, 해당 그룹의 캡션 파일(`data/rd/captions_<group>.json` — 각 항목 `note` 에 의도가 있다).
## 상황
RD Flow 64 가 에셋마다 후보 N장을 `assets_raw/rd/<id>_<k>.png`(64×64) 로 생성했다. **사람 눈으로 가장 좋은 후보를 골라** `data/rd/picks_<group>.json` 에 `{"round": 0, "picks": {"<id>": <k 또는 -1>}, "notes": {"<id>": "한 줄"}}` 로 기록한다(모든 id 포함; 쓴 뒤 JSON 로드로 검증).
## 방법
1. `python3 tools/rd/pick_sheets.py <group>_r0 <id접두어,...> --rows 5 --scale 4` → `out/rd_pick/<group>_r0_<n>.png` + `.txt`(행 순서 id). 시트를 **Read 로 하나씩 열어** 비교(행=에셋, 열=후보 번호, 빨간 숫자=k). 필요하면 PIL 로 특정 후보만 ×8 확대해 저장해 열어 보라.
2. 선택 기준(우선): ① **무엇인지 한눈에 읽힘**(실루엣·눈이 보임·캡션의 핵심 소품 존재) ② 귀엽고 기괴·싸이키델릭(네온) ③ 프레임을 크게 채우고 잘리지 않음 ④ 깔끔(노이즈·배경 잔재·여러 개체·글자 ✗, 외곽선 연속) ⑤ **같은 그룹의 다른 에셋과 실루엣·색이 구별됨**(시리즈 일관성: 같은 선 굵기·채도). 모두 나쁘면 -1.
3. -1 인 에셋은 `data/rd/weak_<group>.json`(`{id:{"problem":"한 줄","fix":"캡션 수정 제안(영어 문구 추가/삭제)"}}`)에 기록.
4. 선택 후 `python3 tools/rd/rd_collect.py --picks data/rd/picks_<group>.json` 으로 `assets/` 에 수집하고, 수집 결과를 모은 최종 시트를 한 번 더 Read 로 열어 **그룹 전체 톤(일관성·구별성)** 을 평가. 어색한 것은 picks 를 고쳐 재수집.
5. 최종 응답 8줄 이내: 선택 수, -1 목록과 이유, 그룹 톤 평가(좋은 점·약한 점).
