`briefs/K_common.md` 를 먼저 읽고 따르라. **담당 K0: 클라이언트 셸 + 공유 렌더 라이브러리 + 메인 화면들** (포트 8231). 후속 에이전트(K2 전투·K3 런 화면·K5 메타 화면)가 네 라이브러리를 쓰므로 **공개 API 를 `docs/CLIENT_API.md` 에 먼저 문서화**하고 안정적으로 유지하라(마지막에 완성본).
## 1. 정리·셸
rlyeh 에서 복사된 셸(`main.js`, `ui.js`, `index.html`, `style.css`, 씬들)을 TRIPFLIP 에 맞게 정리: 계약에 없는 파일·코드 제거(`cardview`·`artsizes`·`stick` 참조 등), `main.js` 의 씬 등록(계약 §18.1 씬 ID 전부 — 아직 없는 씬은 `scenes/stub.js` 의 "준비 중" 씬으로 임시 등록하되 K2·K3·K5 가 파일만 교체하면 되도록 `SCENE_MODULES` 표에 경로를 나열), 부팅 시 `data/*.json`·`assets_manifest.json` 로드, 세이브 동기화(`state.save`), `window.__tf` 디버그 훅(`?debug=1`).
## 2. 공유 렌더 라이브러리(`src/client/gfx/*.js`)
- `gfx/sprites.js`: `drawAsset(g, id, x, y, {frame, scale, flipH, alpha})`, 시트 프레임 슬라이싱(매니페스트 `frames`·크기), 9-slice `drawPanel(g, id, x, y, w, h)`, 숫자 폰트(`fx_digits`) `drawNumber`, 아이콘 `drawIcon(id)`, 팔레트 사이클링 적용 렌더(`palettecycle.cycleLut` 로 **인덱스 팔레트 PNG 의 LUT 치환** — 오프스크린 캐시; 배경 레이어에 적용) `drawBackground(g, bgId, clock, opts)`(far/mid/near 패럴랙스).
- `gfx/coins.js`: `drawCoin(g, view, opts)`(coinrender 의 DrawOp 실행: 몸체·엠블럼 압축·강화 배지·선택/비활성 상태·그림자), 코인 툴팁 컴포넌트(앞/뒷/가장자리 효과·현재 확률 표시).
- `gfx/aliens.js`: 외계인 idle 애니메이션 `AlienActor`(ART_BIBLE §9.1: 보빙·스쿼시/스트레치·깜빡임(눈 위치는 메타에서)·촉수 흔들림 합성을 **스프라이트 슬라이스 변형**으로), 피격(흰 플래시·밀림), 공격 돌진, 사망 분해(`dissolve` 규칙 — `tools/sprites/dissolve.py` 의 마스크 규칙을 JS 로), 소환 등장.
- `gfx/fxplayer.js`: 이펙트 시트 재생 큐(`fx_*`), 숫자 팝업(`text` cue), 화면 흔들림·글리치·색수차·비네트(reduceFx 시 생략), 파티클(픽셀 스파크).
- `gfx/widgets.js`: 버튼(4상태)·토글·슬라이더·탭·스크롤 리스트·모달·토스트·툴팁(길게 누르기 포함)·키보드 포커스.
- 각 라이브러리의 순수 부분은 단위 테스트.
## 3. 화면(이 에이전트가 완성)
`boot`(코인이 구르며 채워지는 로딩 바), `title`(로고 팔레트 사이클링·배경 `bg_title` 레이어·메뉴·**타이틀 로고가 한 번만, 겹침 없이**), `login`(DOM 오버레이 입력: 닉네임·비밀번호·14세 확인·복구 코드·게스트), `hub`(로비: 종족 선택 진입·이어하기·일일 도전·도감·통계·설정·로그아웃), `speciesSelect`(종족 카드 6: 전신 스프라이트 idle·시작 주머니 코인 10개 미리보기(툴팁)·시작 유물·패시브·도즈 선택·출발 → `run.createRun`), `settings`(BGM/SFX·빠른 연출·효과 줄이기·색각 보조·데이터 삭제·로그아웃), `credits`(고지 포함). 오디오는 `audio.js` 훅만 호출(K4 가 구현 중; SFX 이름은 `constants.SFX_NAMES`).
## 4. 스모크
`tools/smoke_k0.py`: 타이틀 → 게스트 → 허브 → 종족 선택 → 출발(맵 스텁까지) 통과, 콘솔 에러 0.
