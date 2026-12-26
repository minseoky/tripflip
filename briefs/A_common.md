# 코드 드로잉 에셋 공통 지침 (sonnet 아트 에이전트, 에셋 퀄리티가 이 프로젝트의 최우선 가치)
먼저 읽어라: `briefs/CONTEXT.md`, `docs/ART_BIBLE.md`(**전부**), `docs/ART_REFERENCE.md`, `palette/trip32.hex`·`trip32_ramps.json`, `tools/sprites/pxlib.py`(trip32 로 이식됨), `tools/palette/{coin_proto,sample_sprite}.py`(프로토타입), `out/art/*.png`(Read 로 열어 현재 스타일 확인). 질문하지 말고 완성하라. 커밋 금지.
## 방법
- **코드(Python PIL/numpy)로 픽셀 단위로 그린다.** 스크립트는 `tools/sprites/<이름>.py`(재실행 가능, 결정론), 산출물은 `assets/<dir>/` 의 **trip32 팔레트 인덱스 PNG(P 모드, 알파 0/255)**. 모든 색은 trip32 안(`pxlib.PAL`). 크기·ID·파일명은 `docs/ART_BIBLE.md §12` 규칙을 따른다(ID 표 §12.4 는 다른 에이전트가 채우는 중일 수 있음 — 없으면 §12.1~12.2 규칙과 GDD 의 콘텐츠 ID 로 정하라; 파일마다 같은 이름 `.json` 메타(`{id,kind,size,frames,fps?}`)도 쓴다).
- **퀄리티 기준(이전 게임 교훈)**: ① 작은 크기에서 한눈에 무엇인지 읽힐 것 ② 외곽선 일관(짙은 보라/남색 1px) ③ 램프 셰이딩(밝은 쪽 좌상) ④ 노이즈·어색한 단일 픽셀 금지 ⑤ 같은 계열 에셋은 같은 규칙. **반복 검수**: 그리고 → 시트(`tools/sprites/sheet.py` 가 없으면 `pxlib.contact_sheet` 로 ×4~×8 확대 시트를 `out/art/<이름>_sheet.png` 로 저장) → **Read 로 시트를 직접 열어 눈으로 평가** → 약한 것 수정, **최소 3회 반복**. 최종 시트를 마지막에 한 번 더 열어 확인.
- **블라인드 테스트**: 아이콘류는 결과 시트를 보고 ID 를 가린 채 "이게 무엇인가"를 스스로 말해 보고, 못 맞히면 다시 그려라.
- 테스트: 크기·팔레트 소속·투명도·파일명을 검사하는 `tools/sprites/test_<이름>.py`(unittest) 를 작성해 통과시킨다.
- 최종 응답 8줄 이내(만든 파일·개수, 검수 라운드 수, 마지막 시트에서도 약한 것).
