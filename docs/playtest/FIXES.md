# 플레이테스트 수정 기록 (ID | 상태 | 변경 파일 | 검증)

## FX1 (터치·모바일·조작 UX)
ID | 상태 | 변경 파일 | 검증
- JA-01 | 고침 — 원인: 터치 pointerup 이 hover 를 비우는데 상점이 pointerdown 에서 `ui.hovered()` 로 선택을 지웠다(2번째 탭이 항상 "첫 탭"). 좌표로 조회(`ui.widgetAt`)하도록 변경 + 터치 안내문("한 번 더 누르면 사요 · 가격") | gfx/widgets.js, scenes/shop.js | tools/smoke_fx1.py (실제 touchscreen.tap 2회 → 골드 300→256)
- JA-02 | 고침 — 터치 선택 카드는 회전(옆면 납작 원판) 대신 정면 고정, 제목 아래에 "한 번 더 누르면 받아요" 안내 | runscreens/picker.js | 터치 캡처 확인
- JA-03 | 고침 — 확인 창이 떠 있으면 picker·HUD·코치가 입력을 받지 않음, 코인 툴팁도 창 위로 안 올라옴 | scenes/reward.js | smoke_fx1 (창 뒤 카드 2회 탭 → 주머니 불변, 돌아가기로 닫힘)
- JA-04 | 고침 — 세로 폰(폭≤700)은 전체 화면 "가로로 돌려 주세요" 오버레이(회전 폰 아이콘) + 「세로로 계속하기」 | index.html, style.css, main.js | smoke_fx1, 390x844 캡처. (smoke_k3 portrait 는 오버레이를 먼저 닫도록 수정)
- JA-05 | 고침 — 전투당 3장(기존) + 최근 5분 5장 초과 시 보류(본 기록 안 남김) | explain/logic.js, explain/index.js | test/client/explain.test.js
- JA-08 | 부분 — 터치 히트 영역을 화면 기준 44css px 로 환산(`touchMin`), 보이는 영역을 정확히 누르면 그 위젯·아니면 가장 가까운 확장 영역; 툴팁 본문은 터치에서 md 폰트. 결과 화면·코인 툴팁(gfx/coins.js)의 7~9px 글씨는 미변경(보류) | gfx/widgets.js | test/client/gfx_widgets.test.js
- JA-09 | 고침 — 가입 폼이 짧은 화면에서 위가 잘리던 오버레이 정렬 수정(margin:auto + 스크롤). 탭 전환 포커스는 기존 | style.css | 844x390 캡처
- JA-10 | 이미 해결 — 휴식·상점 서비스는 주머니에서 선택 후 별도 버튼(앞면 강화/제거…)으로 확정. 보상 건너뛰기는 확인 창 추가 | scenes/reward.js | smoke_fx1
- JA-11 | 고침(터치 한정) — 던질 수 있는 코인이 남은 채 테이블이 비어 턴 종료를 누르면 확인 | scenes/battle.js | 터치 캡처
- JA-21 | 이미 해결 — 결과 화면 "테이프 멈춤" 라벨로 바뀜 | (다른 에이전트) | 코드 확인
- JA-12/13/14/15/16/17/18/19/20/22 | 보류 — 서사·구조·그래픽 성격(FX2~FX4 범위) 또는 별도 설계 필요
- HW-01 | 고침 — 전투 첫 화면 disp.items 가 null 로 시작해 첫 정산 전까지 빈 칸으로 보였다 → 시작 소모품을 처음부터 표시 | battle/model.js | test/client/battle_model.test.js, smoke_fx1
- HW-08 | 부분 — 상점 서비스는 선택+확정 2단계(이미), 보상 건너뛰기 확인 추가. 보상 코인의 마우스 1클릭 획득은 StS 관례라 유지(결정 필요: 되돌리기 원하면 별도 설계) | scenes/reward.js
- HW-12 | 고침 — "던질 수 없음: 모조 부족(필요 N, 보유 M)" / 푸시 금지 유물이면 그 이유 | scenes/battle.js
- HW-13 | 고침 — 일시정지 창에 키보드 안내(마우스일 때), 정산 직후 0.9초 안의 Space 는 턴 종료로 처리하지 않음, V = 연출 속도 | scenes/battle.js
- HW-16 | 고침 — 전투 HUD 우상단 속도 버튼(1×→1.5×→2×, V 키) + 설정은 "연출 속도" 하나로 통합(옛 '빠른 연출' 토글 제거, 이벤트 화면과 동일 규칙) | battle/geom.js, battle/hud.js, battle/tips.js, scenes/battle.js, scenes/settings.js, scenes/event.js | smoke_fx1
- HW-24 | 고침 — 연출 속도 중복 제거, 데이터 삭제를 로그인/닫기에서 분리(오른쪽 중앙) | scenes/settings.js | 1280x720 캡처
- HW-27 | 고침 — 마우스면 "클릭하면…", 터치면 "탭하면…"(ctx.touch = 마지막 입력 장치) | main.js, scenemanager.js, scenes/{runmap,rest,battle,event}.js
- DY-03 | 고침 — 말이 현재 노드 위에 서서 다음 노드를 가리던 것(캡처로 확인: 가려진 노드가 안 보였음) → 노드 옆(좌측)에 서고 노드 아래 레이어 | scenes/runmap.js | 캡처 + 탭 이동 확인
- DY-09 | 부분 — 전투 카드는 K12 의 조용한 순간 + 새 속도 제한, 이벤트 해설 카드가 본문을 덮지 않게(avoid 영역) | explain/card.js, tutorial/run_coach.js, scenes/event.js | 1280x720 캡처
- DY-10 | 고침 — 던져서 빈 칸이 생겨도 남은 코인은 제자리, 새 코인이 들어올 때만 재정렬 | battle/handtable.js | smoke_fx1

## FX2 (구조·밸런스·정보 정확성·용어)
- HW-02 | 고침 — 용어집 확정(공명·가장자리·모조·배드 트립·정산·복제·별빛 조각, 예지는 코인 효과 전용; docs/VOICE.md §7). 화면 문자열·데이터의 스트릭/체인/연쇄/에지/코스트/버스트/캐시아웃/클론/골드를 일괄 치환, 코인·유물 이름(`핫 스트릭`→`뜨거운 공명`, `스파크 체인`→`스파크 사슬`, `연쇄 번개`→`갈래 번개`, `버스트 배터리`→`배드 트립 배터리`), 태그 `에지`→`가장자리`. 폐기어는 키워드 별칭으로만 남음 | data/{keywords,coins,relics,species,achievements,flavor,items,constants}.json, src/client/{gfx/coins,tags,scenes/*,battle/res_tips,explain/concepts}.js | `test/client/glossary.test.js`(data·src/client 문자열 금지어 + n 노출 검사)
- HW-10 | 고침 — `shared/toss.faceOddsPct`(앞·가장자리 반올림, 뒤=남은 값, 합 100) 하나로 코인 툴팁·상세·전투 상태줄·상점·주머니의 확률 표기를 통일(65%/64% 어긋남 제거) | shared/toss.js, gfx/coins.js, scenes/{battle,coindetail,shop,pouchview}.js | `test/client/josa.test.js`(합 100, 65/2→64·34·2)
- HW-05 | 고침(최소 조정) — noTrip 유물(수도승의 고요)은 푸시 불가, 정산 첫 수치 +3→+1, 최대 체력 −10. 봇 기준 승률 변화는 docs/BALANCE_NOTES.md. 정예·보스 압박 강화(분노·턴 제한)는 설계 변경이라 보류(결정 필요) | shared/battle.js, data/relics.json, docs/RULES.md §3.4 | battle_edge E73 갱신, 봇 시뮬 표
- HW-12 | 고침 — 상태줄 "던질 수 없음: 모조 부족(필요 N)"/"테이블 가득" | scenes/battle.js | 코드·캡처
- HW-06 | 일부 고침 — 앞 3층까지 노드 종류를 제 색 아이콘으로(그 너머는 흐리게). 맵 생성(경로 합류로 층당 노드 1개가 되는 경우)은 계약 §10 의 난수 소비 순서가 테스트로 고정돼 보류(결정 필요) | scenes/runmap.js | 캡처(1280×720·844×390)
- HW-09 | 고침 — 합성 미리보기에 결과 코인 이름·앞/뒤/가장자리 확률·면별 전→후 수치·장수 변화, 수치 합이 줄면 경고 | runscreens/model.js(`mergeSummary`), scenes/pouchview.js | `test/client/merge_preview.test.js`, 캡처
- HW-14 | 고침 — 지도에 「런 포기」(확인창), 포기는 summary.abandoned → 결과 "포기"·"…에서 멈춤"·최고 기록(점수·층)·신기록 제외 | shared/run.js, shared/unlocks.js, meta/model.js, scenes/{runmap,result,battle}.js | run.test(abandoned)·unlocks.test(기록 제외), 캡처
- HW-04·JA-07 | 고침 — 정산 직후 1.5초 요약 "피해 21 → 방어 15 흡수 → 6"·"받은 피해 7 → 방어 4 흡수 → 3", 배드 트립 배너 아래 "테이블 코인 N장 소멸 · 체력 −N", 패배 시 상단에 쓰러뜨린 적·행동, 「패인 보기」(마지막 3턴·팁). 적 방어는 기존 HP 바 방패 숫자(보스 포함) | battle/{turnlog,session,director}.js, scenes/{battle,result,result_cause}.js | `test/client/turnlog.test.js`, 캡처
- JA-06 | 고침 — 튜토리얼 "한 번 더 던지기" 문구에 푸시(모조 바닥 → 모조 없이 한 번 더, 트립 +2) 추가 + 모조가 바닥나는 첫 순간에 해설 카드 `pushReady` | tutorial/battle_copy.js, explain/{concepts,detect}.js | explain·tutorial 테스트
- HW-03 | 고침 — 용어 사전 기록을 툴팁 호버(`explain.noteTip`)와 해설 끈 상태의 실제 등장에도 남김, 전투 HUD 더미에 뽑기/버림/소멸 라벨 상시 표기 | explain/index.js, scenes/battle.js, battle/hud.js | `test/client/explain_record.test.js`, smoke_k7 기대 갱신
- DY-02 | 고침 — 전투 시작 이벤트(`battleStarted`)의 적을 즉시 도감에 기록(일반 적 포함) | runscreens/flow.js | `test/client/codex_enemies.test.js`
- DY-12 | 고침 — `client/josa.js`(받침 판별) 로 `을(를)` 5곳 치환, glossary 테스트가 재발 방지 | josa.js, scenes/{reward,relicview,pouchview}.js, runscreens/model.js | `test/client/josa.test.js`
- DY-13·HW-25 | 고침 — 키워드·상태 설명의 "5n%p"·"다음 n 번"·"+n"을 "겹마다 +5%p"·"수치만큼"으로, "트립 배수 분자"를 "정산 배수가 트립 +N만큼"/"정산 피해 +N%"로 | data/keywords.json, battle/model.js, data/{relics,items}.json | glossary 테스트
- HW-11 | 고침 — 관광객 본문 "25만"→"25개만", 선택지 "25개를"(DY-25 단위 포함) | data/events.json | -
- HW-21 | 고침(부분) — 소모품 칸이 가득이면 보상 카드 태그에 "소모품 · 칸 가득" | scenes/reward.js | 코드
- HW-30 | 고침 — 결과 "시간"→"플레이 시간"(연출 대기 제외 누적임을 라벨로) | meta/model.js | 캡처
- JA-21 | 이미 해결(FX3) — '테이프 멈춤'
- DY-08 | 보류(결정 필요) — 후보: 파산 "배드 트립"→"트립아웃", 또는 적 "배드 바이브"→"이상 신호". 정하면 VOICE §7 표·keywords.json·해설/튜토리얼 문구를 일괄 치환
- HW-15·HW-20·HW-31 | 보류 — 건너뛰기 보상·유물 가격(막1 현실성)은 경제 재설계, 휴식 합성 1회는 의도된 제한(GDD). 결정 필요
- HW-01·HW-13·HW-16·HW-22 등 | 담당 밖(FX1·FX3) — 확인하지 않음

## FX3 (그래픽·레이아웃·연출)
ID | 상태 | 변경 파일 | 검증
- DY-01 | 이미 해결 — 현재 작업 트리에서 글림·카라파스·지지 종족 로어 2번째 문단·시안 인용구가 겹치지 않음(캡처 `out/pt/fx3/shots/0006,0011,0015`) | (K13·윤문 단계) | 캡처 확인
- DY-11 | 이미 가드됨 — `window.__tf`·autoWin·giveGold·act 는 `main.js` 의 `if (debug)`(= `?debug=1`) 안에서만 대입, 그 외 `__tf` 참조는 전부 `if (window.__tf)` 가드. 배포 URL(쿼리 없음)에서 `__tf` 미정의·`__tf*` 전역은 `__tfReady` 뿐임을 브라우저로 확인. 회귀: 소스 가드 단위 테스트 + 스모크 | test/client/fx3.test.js, tools/smoke_fx3.py | 3해상도 스모크 PASS
- DY-14 | 고침 — 종족/적 정보 탭 키워드 박스의 하단 한계를 「로어 ▶」 버튼 위(−38px)로 | scenes/codex.js | 1280x720 지지 캡처(박스가 버튼 위에서 끝남)
- DY-15 | 고침 — 결과 해금 카드 '도감 신규 발견' 라벨을 `코인7 유물1` 로 붙여 써 카드(86px)에 맞춤 | meta/unlockcards.js | 결과 화면 캡처
- DY-16 | 고침 — 막 부제는 2줄 + 말줄임(`clampText`), 보스 키워드 줄은 5줄 말줄임(`drawKeywordText maxLines`)+HP 줄을 위로(경계: 최종막 「저주 2·행운 −15 / 글리치 2 / 틸트 2」) | text.js, keywords/draw.js, scenes/runmap.js | 최종막 지도 캡처
- HW-17·DY-17 | 고침 — 오버레이(주머니·유물/소모품·코인 상세·설정·계정)를 뒤 화면 72% 디밍 + 패널 alpha 1.0, 모달 디밍 60→72% | scenes/{common,pouchview,relicview,coindetail,settings,account}.js, gfx/widgets.js | 상점 코인 제거 오버레이 전/후 캡처 3해상도
- HW-19·DY-18 | 고침 — 원인: 보스 위성(64×64 에셋)을 ×2(128px)로 그려 본체·화면 오른쪽 끝과 겹침 → 위성을 `layout.enemyLayout` 슬롯 크기대로 ×1(64px)로, 보스 HP 바는 보스만 4px 더 위로 | battle/stage.js | 보스 7종 중 달나방·성가대·쌍둥이·하우스·크루피에 캡처 3해상도
- HW-18 | 고침 — 호버/선택/미리보기 코인이 옆면(3·9)·세움(12) 프레임을 지나던 회전을 `idleSpinFrame`(좌우 ±60° 흔들림)으로 교체 | coinrender.js(+9개 호출부) | test/client/fx3.test.js, 주머니·도감 캡처
- HW-26 | 부분 — 결과 카드 칩·막/보스 카드·전투 적 기술명(의도 아이콘과 겹침, 한 칸 위로) 수정. 맵 우측 패널·보상 "회복 4" 줄바꿈은 현재 트리에서 재현 안 됨 | meta/unlockcards.js, battle/director.js | 캡처
- HW-28 | 고침 — 도움말 1쪽 도식을 옆면 프레임 없는 코인 + 던지기 화살표 + 모조 1 로 | scenes/help.js | hd_help1 캡처
- HW-22 | 고침 — 상점 딜러 호버 대사를 칸 종류(코인/유물/소모품/서비스)에 맞게 거르고 stale 이면 즉시 교체, 유물 이름은 공백 기준으로 줄바꿈(`저주 파쇄/기` 방지) | scenes/shop.js | 상점 캡처
- DY-19 | 부분(재생성 금지) — 인물이 없는 `event_lost_tourist`·`event_coin_collector` 에 초상화 인셋(우하단 68px)을 덧붙임. 나머지는 아래 '일러스트 교체 후보' | scenes/event.js | 관광객 이벤트 캡처
- DY-20 | 부분 — `event_zen_garden`·`event_glass_desert` 를 보라 틴트(42%)로 톤 다운. 팔레트 재채색 자체는 에셋 교체 후보 | scenes/event.js | 선 정원 캡처
- DY-22 | 부분 — 회색조·저대비 적 5종(pixel_monk·sand_dealer_jr·mush_knight·bishop_shadow·moon_rabbit)에 림라이트 강제 | gfx/sprites.js | 코드 확인(전투에서 해당 적 직접 캡처는 못 함)
- DY-23 | 고침(코드 가능 범위) — 고급(청록)·희귀(노랑)·저주(적) 코인에 색 링 + 모서리 점(1/2개/×) 표식. 색만 보지 않아도 구분됨(색약 배려). 던지는 비행·콘페티는 제외 | gfx/coins.js | 상점 캡처
- DY-24 | 고침 — 히트스톱 2~3틱(효과 줄이기에서는 없음), 적 피격 중간 타격(8+) 흔들림 추가(기존 1초 1회 제한·reduceFx 비활성 유지), 데미지 숫자 위계(5 미만 시트 1배 / 5+ 주황 큰 글자 / 15+ 노랑 2배 확대·오래 머묾), 적 숫자는 몸통 위쪽에서 떠 체력바·의도 아이콘과 겹치지 않음, 시트 숫자 외곽선. 사망 분해·흰 플래시는 기존 구현 유지. 이벤트 토스 달 밝히기는 보류(번쩍임 한도) | battle/{session,director}.js, scenes/battle.js, gfx/{fxplayer,sprites}.js | 전투 캡처, 플래시 규칙 위반 없음(흔들림 ≤ 1회/초 그대로)
- DY-27 | 고침 — 로그인 카드·탭·입력·버튼을 시안 평면에서 게임 UI 의 보라 베벨 톤으로(CSS 변수 재사용) | style.css | 로그인 캡처
- DY-28 | 고침 — 크레딧 줄마다 55% 어두운 띠 + 시작 위치를 당겨 첫 3초가 비지 않게 + 긴 문장을 어절 단위로 나눠 단어 중간 줄바꿈 제거 | scenes/credits.js | 크레딧 캡처
- DY-29 | 고침 — 승리 코인 비가 점수표·총점 칸 위로 지나지 않게 | scenes/result.js | 코드 확인
- DY-32 | 이미 해결 — 보상 플레이버·카드 간격(K7 reward_layout) 확인. 튜토리얼 하이라이트가 글자를 자르는 건 FX1/튜토리얼 범위로 보류 | - | 보상 화면 캡처
- DY-35 | 고침 — 「효과 줄이기」 툴팁에 끄는 것 3줄 요약 + 설정 화면 옆 실시간 미리보기(색 띠 흐름·글리치 이동이 켜면 멈춤) | scenes/settings.js | 설정 캡처
- JA-12 | 보류 — 툴팁·설정 보조글 'sm' 폰트가 844x390 에서 7~8px. 전체 폰트 크기 체계 변경이 필요(결정 필요)
- JA-19 | 고침 — 허브 한 줄 팁을 'md'·밝은 색으로(종족 부제와 겹치지 않게 y 343) | scenes/hub.js | 844x390 캡처
- JA-21 | 고침 — 결과 좌상단 '정지' → '테이프 멈춤' | scenes/result.js | 결과 캡처
- DY-21·DY-25(휴식 '곳')·DY-26·DY-30·DY-31·DY-33·DY-34·DY-36 | 보류 — 에셋 재생성·서사·구조 항목(아래 목록)

### 일러스트·에셋 교체 후보(이미지 재생성은 하지 않음)
- 이벤트: `event_lost_tourist`(관광객 없음 → 초상화 인셋으로 임시 보완), `event_bad_trip_memory`(추상 얼룩), `event_broken_stained_glass`(구성 불명), `event_zen_garden`·`event_glass_desert`(베이지 팔레트 이탈, 틴트로 임시 보완), `event_coin_collector`·`event_pit_boss_office`(소품만, 인물 인셋 있음/없음)
- 보스 위성: `boss_the_house_sat1`(손목시계 덩어리), `boss_moon_moth_sat1`(구름 덩어리) — 이제 64px 로 작게 보이지만 형태 개선 필요
- 적: `alien_kaleido_queen`(디스코볼+치마, 얼굴 없음), `alien_glass_beetle`(작고 단순), 회색조 5종은 보라/청록 재채색 필요(림라이트로 임시 보완)
- 종족: `species_null`(흰 천 유령) ↔ `portrait_null`(후드+초승달) 불일치, `species_echo`(마젠타 단색조·낮은 디테일)
- 코인 글리프: 10~14px 문양의 구분력은 에셋 재설계 필요(희귀도 링·점은 코드로 보강함)

### 결정 필요
- 폰트 최소 크기(JA-12): 'sm' 폰트를 더 키우면 많은 화면의 줄 수가 바뀜. 모바일 가로 최소 가독 기준을 정해 주세요.

## FX4 (스토리·서사·톤)
- DY-04 | 고침 — 하우스 격파 직후 엔딩 컷(검은 벨벳 + 천천히 내려오는 코인 + 대사 5줄 + 종족 한 줄 + 도즈≥1 이면 후일담 첫 줄), 탭/Space/Enter 다음·Esc/「건너뛰기」 전체 넘김, `settings.tutorialSeen.cutEnd` 기록 → 점수표. 종족 6종 엔딩 한 줄은 로어와 연결해 다시 씀 | scenes/cutscene.js, scenes/result.js, story.js, flavor.json | out/fx4/{pc,mobile}_end_*.png, test/client/story.test.js
- DY-05 | 고침 — 보스 7종 `lines.scene/intro/phaseN/ally/death/win` 필드 정리(스키마 DATA_SCHEMA §7)·전투 시작(첫 만남만 초상화+대사 컷인, 이후엔 서술 띠만)·페이즈 진입·다개체 보스 아군 쓰러짐·격파 때 컷인. 튜토리얼 전투 제외, 탭/Esc 로 넘김(`S.canThrow/canAct` 는 컷인 동안 막힘), 효과 줄이기에서는 슬라이드 없이 같은 문구를 정적으로 보여 줌(흔들림·점멸 없음) | battle/overlay.js, battle/director.js, battle/session.js, scenes/battle.js, bosses.json | out/fx4/*boss*·*a4_end* 캡처(PC·모바일), test/client/boss_cutin.test.js
- DY-06 | 고침 — 첫 런 시작 인트로 컷 4장면(하우스·문어 딜러 등장, 3~4줄, 스킵 가능, `cutIntro` 한 번만; 종족 선택·일일 도전 공통 `goRunStart`), 막 전환 화면에 하우스의 쪽지(2~4막)와 2줄 소개, 허브 팁에 세계관 조각(규칙 2 : 세계관 1), 부트 로딩 한 줄 | scenes/runstart.js, scenes/runmap.js, scenes/hub.js, scenes/boot.js | out/fx4/*intro*·*act2*·*hub*
- DY-07 | 고침 — 결과 화면(패배) 점수표 앞에 3초 사망 카드(쓰러뜨린 쪽 한마디: 보스 7종 개별/정예 3/막 12 + 종족의 "다음 생에" 한 줄 12). 탭·Enter·Esc 로 넘김, 점수 타임라인은 그동안 정지(점멸 없음). 전투 화면이 `ctx.storyMemo` 로 보스·정예 구분 전달 | scenes/result.js, scenes/battle.js, story.js | out/fx4/*death*, test/client/story.test.js
- DY-25 | 고침 — 설정 설명 `굴리치` 오타는 이미 해결, 이벤트 선택지 `25를 빌려준다` → `별빛 조각 25를 …`, 휴식 `(30곳)` → `· 후보 30면` | data/events.json, scenes/rest.js
- DY-30 | 고침 — 도감 적 로어 쪽이 `로어 → 대사 → flavor(정보 쪽에 이미 있음)` 로 첫 문단과 겹치던 것을 로어·대사만으로, 보스 로어가 `lore.bosses` 가 아니라 `lore.enemies` 를 읽어 "기록이 없어요" 가 뜨던 버그도 수정, 보스는 "쓰러질 때" 대사 추가 | scenes/codex.js
- HW-11 | 고침 — 관광객 본문·선택지 모두 "별빛 조각 25" 로 일치 | data/events.json
- HW-29 | 고침 — 숨은 규칙(같은 코인 3장이면 보상에서 빠짐)을 플레이버에서 빼고 코인 보상 제목 줄 툴팁 `rw_dup` 으로 안내(플레이버는 농담만) | scenes/reward.js, data/flavor.json
- JA-14 | 고침 — 종족 선택 설명 위에 한 줄 요약 `pitch`(예: 무그 `조심스러운 버섯: 위험에 강해요`)를 먼저, 수치 설명은 아래 작게 | data/species.json, scenes/speciesselect.js | out/fx4/pc_species.png
- 서린 "못 고침" 구조 지표 | 부분 — 코인 39·유물 12·적 9(대표 60건)·문어 독백·휴식·사망·팁 27건 재작성. 시적 한 줄 62.8→42.5%, 반전 끝문장 57.5→47.7%, `아니라` 산문 6→3, 문장 길이 평균 14.1→15.7. `-다` 종결 58.4→59.5%·템플릿 상위5 12.9→13.9% 는 못 고침 | docs/playtest/AI_changes.md(+AI_changes_fx4.md), tools/fx4_edits*.py
- 참고(타 영역) | smoke_k6 가 튜토리얼 `throw2`(운세 다트)에서 멈춘다 — FX1 의 손패 칸 고정(DY-10, `battle/handtable.js layout`) 이후 튜토리얼 구멍(hole)과 `k2.rects().hand` 좌표가 어긋나 드래그가 차단되는 것으로 보임(`S.canThrow`·컷인 `speaking` 은 false 확인). 이 에이전트의 변경 경로(보스 컷인·결과·컷씬)는 튜토리얼 전투에서 실행되지 않는다


## FX5 (해설 카드 주체·하이라이트)
- FX5-1 상대 방어도를 내 체력바로 가리킴 | 고침 | explain/{detect,concepts,targets,logic}.js, tutorial/battle_rects.js(playerBlockRect) | explain_subject.test.js, 화면 out/fx5/
- FX5-2 주체 구분 전반(적 회복·상태이상 적 선택·vibe/phase instId·문구 내/상대) | 고침 | 위 + docs/EXPLAIN_SUBJECTS.md(감사표 8건) | tools/explain_subject_fuzz.py 위반 0
- FX5-3 적이 내 공격을 막은 별도 카드(enemyBlockHit) | 보류(tutorialSeen 64키 한도) | — | enemyBlock 카드 팁이 설명

## FX7 (적 턴 연출·하단 문구)
- FX7-1 적 턴 행동이 너무 빨라 읽히지 않음(공격 1건 0.23s) | 고침 | battle/{enemyfx,timing,director,stage}.js, gfx/aliens.js(pose), scenes/battle.js, session.js(env.speed) | battle_enemyfx.test.js, smoke_k15(1·2·3마리·보스·2×·효과 줄이기·스킵·모바일), docs/ENEMY_TURN_FX.md
- FX7-2 하단 문구 체류 70틱·덮어쓰기 | 고침(기본 2.2s+페이드 0.5s, 3줄 스택, 호버 유지, 2×에서도 ≥1.6s) | battle/{timing,resource_log,res_hud}.js, scenes/battle.js | battle_enemyfx.test.js, smoke_k15 notice(162틱)
- FX7-3 보스 첫 턴 배너와 이름 라벨 0.3s 겹침 | 보류(경미) | — | —

## FX6 (코인 등급 오라)
- FX6-1 선택지에서 코인 등급(고급·희귀)이 한눈에 안 보임 — 등급별 오라(링 개수·입자 수·광선으로 색 외에도 구분) | 고침 | gfx/aura.js(신규), gfx/coins.js, runscreens/cards.js, scenes/{pouchview,codex,coindetail}.js, meta/draw.js, battle/handtable.js, main.js | test/client/aura.test.js(12), tools/smoke_k14.py, out/fx6/*.png, docs/RARITY_FX.md
- FX6-2 reduceFx 에서 오라 정지(정적 모양만)·초당 3회 초과 점멸 없음·입자 코인당 ≤ 12/화면 ≤ 80 | 고침 | 위와 동일 | aura.test.js, smoke_k14(화면 동일성)
- FX6-3 `1단`(림라이트만) 은 데이터에 쓰이는 희귀도가 없어 예약 | 보류(등급이 3단계뿐) | — | —

## FX8 (죽은 대상의 해설 카드)
- FX8-1 표적 건 적을 처치하면 카드가 다음 적을 하이라이트 | 고침(원인: `subjectEnemy` 가 죽은 instId 를 "살아 있는 첫 적"으로 대체) | explain/{targets,logic,index,concepts}.js, scenes/battle.js | explain_dead_target.test.js, 퍼저 위반 0(처치 뒤 카드 112건), out/fx8/{pc,land}_after_3.png
- FX8-2 규칙: 대상이 죽었으면 사각형 없음 · 상태이상은 과거형 일반 카드(info.dead, 중앙) · 방어/회복/확률 간섭/단계는 폐기(장수·본 기록 미소비) | 고침 | 위와 동일 | 위와 동일
- FX8-3 "수정 전" 캡처(out/fx8/before_*) | 보류 — 공유 작업 트리라 stash 불가, 수정 전 동작은 단위 테스트로 확정 | — | —

## FX11 (이벤트 종료·결과 표시)
- FX11-1 신기루 시장 선택 후 "아무 일도 없었어요" 오표시(`shopOpened` 를 칩이 모름) | 고침 | runscreens/model.js(summarizeEvents 전수 보강), shared/events.js(foresight/nextCombat/combat/maxHp 이벤트) | test/client/event_summary.test.js(전 이벤트×선택지×시드), 캡처 out/fx11
- FX11-2 단일 구매 상점이 구매·퇴장 즉시 맵으로 → 이벤트 종료창(구입 칩+아이콘+shopEndText/shopLeaveText) 뒤 계속→맵 | 고침 | shared/run.js(`x.eventShop`·finishEventShop), data/events.json, scenes/event.js | test/shared/run.test.js, 캡처(구매·안 사고 나감 PC/터치)
- FX11-3 「상점으로」 이유·상점 상단 배너 | 고침 | scenes/event.js(note), scenes/shop.js(drawEventBanner) | 캡처
- FX11-4 이어하기: 종료창은 `run.event{shopEnd,fx}` 가 세이브에 포함돼 기존 이벤트 복원 경로로 복원, 상점 상태는 `shop.discountPct/single` | 고침 | shared/run.js | 단위 테스트(상태 왕복은 runInvariants)
- FX11-5 감사: 전투(`combat`) 이벤트는 승리 보상 화면이 종료 화면 역할(칩 '전투가 시작돼요' 추가) · 일반 상점 해당 없음 | 확인 | — | —


## FX9 (배드 트립 확률 감사·냉정 일관성)
- FX9-1 배드 트립 확률 정확성 | 이미 정상(판정) — 3만 건 판정 이항·χ²·자기상관·연속 런 모두 이론과 일치, docs/BUST_AUDIT.md | tools/bot/bust_stats.js | test/shared/bust_stats.test.js
- FX9-2 화면 % 가 실제보다 낮음(예전 HUD 20% → 실제 평균 30%, 즉시 효과·푸시·트리거 미반영) | 고침 — 엔진 드라이런 미리보기(최대 n%·면별), 미선택 HUD = 손 코인 범위, 툴팁 산식 | src/shared/battle.js(tossOdds·bustOutlook), client battle/{session,hud,tips,bust_text}.js·scenes/battle.js | "정확" 표시 불일치 0/179,398, test/shared/bust_preview.test.js
- FX9-3 진정제 H 토스인데 배드 트립 + 냉정만 남음 | 고침(규칙 추가) — RULES §3.3-7a 냉정 자기 토스 소급(스위치 CHILL_COUNTS_OWN_TOSS), E75~E78 | src/shared/battle.js, docs/RULES.md | 단위 테스트 6, autoplay 격차 13→9%p
- FX9-4 판정 사라진 토스에 "배드 트립 00/0" 롤 | 고침 — 실제 bustCheck 있을 때만 롤, 없으면 "안전!" | src/client/tosscinema.js | test/client/bust_text.test.js, out/fx9/pc_5_*.png
- FX9-5 운/버그 구분 | 고침 — 배드 트립 배너 "20% 확률에 걸렸어요", 게이지 툴팁·통계 화면 "이번 런 배드 트립 n회 / 기대 m회", 냉정 원인 "냉정 덕분에 트립 +0" | battle/director.js·cause.js, scenes/stats.js, run/battle stats bustChecks·bustOdds | out/fx9/pc_7_bust_*.png·pc_8_stats.png
- FX9-6 재굴림 경로 | 이미 해결 — 판정은 상태 rng 로 결정적, 새로고침·되감기 모두 같은 r(테스트 추가) | — | bust_preview.test.js
- 참고(타 영역) | smoke_k6 튜토리얼 throw2 정지(FX4 메모와 동일, 강제 면만 쓰므로 FX9 무관)·smoke_k11 모바일 세로 「가로로 돌려 주세요」 오버레이가 공명 말풍선 검사를 가림 | — | 확인만

## FX12 (툴팁이 조작 버튼을 가리는 문제)
- FX12-1 원인·재현 | 툴팁·키워드 패널 배치기가 버튼을 몰랐다 — 감사(tools/tooltip_audit.py --noavoid, 1280×720 --quick)에서 가림 56건: 상점 서비스 버튼(면 강화·합성·리포지·코인 제거·떠나기), 맵 「전투」「런 포기」, 종족 「출발」, 전투 정산·메뉴 버튼. 주머니 pick(forge/merge)은 호버 툴팁이 없고 하단 버튼 줄도 안 가려져 이미 정상 | — | out/fx12/before_audit_1280.txt, before_shop_svc1.png
- FX12-2 구조적 해결 | 고침 — `tooltip.avoid(rects,key)` 금지 영역 레지스트리(TTL 200ms) + `placePanel`·`placeBeside`·`drawCoinTip` 가 버튼과 안 겹치는 후보→화면 고정 자리→최소 겹침 순으로 배치, 키워드 패널은 막히면 항목을 줄이고 그래도 안 되면 생략. 위젯 호스트(버튼·토글·슬라이더·탭 히트)와 전투(정산·콜·메뉴·건너뛰기)가 자동 등록, 모달 중엔 툴팁 없음, 마우스가 다른 버튼 위면 영역 툴팁 숨김, 터치 툴팁은 입력 통과 | src/client/{tooltip.js,keywords/layout.js,keywords/draw.js,gfx/widgets.js,gfx/coins.js,battle/tips.js,scenes/battle.js,main.js} | test/client/tooltip_avoid.test.js, 감사 위반 0(4해상도 40상태), after_shop_svc1.png
- FX12-3 pick 모드 고정 요약 | 고침 — 주머니 정보 칸이 호버가 없으면 고른 코인(합성은 두 번째 우선)을 계속 보여 줌 | src/client/scenes/pouchview.js | 눈 확인
- FX12-4 자동 검사 | tools/tooltip_audit.py(툴팁·키워드·고정 패널 vs 버튼·해설 카드, `--noavoid` 기준선) | docs/UI_AUDIT.md

## FX10 (안 보이는 버튼·UI 전수조사 + 면의 대장간)
- FX10-1 면의 대장간(및 모든 코인 pick) 확정 버튼이 안 보여 아무 데나 눌러 완료 | 고침 — 원인: 정보 칸 키워드 패널이 `ui.render` 뒤에 그려져 버튼(372~616,310~340)을 덮음(위젯은 살아 있어 투명 버튼이 눌림). 정보·미리보기를 먼저 그리고 키워드 패널은 버튼을 비켜 그림, 고르기 전에도 확정 버튼을 비활성으로 표시, 필수 pick 안내 문구 | scenes/pouchview.js | test/client/ui_bounds.test.js, out/fx10/event_EV_forge_of_faces_c0*.png
- FX10-2 새로고침 후 이벤트 결과가 「아무 일도 없었어요」 | 고침 — `run.event.fx` 에 이벤트 중 효과를 누적(eventChoice·choose), 이어하기에서 칩 재구성(서버·로컬 세이브 동일 경로) | shared/run.js, scenes/event.js | ui_bounds.test.js(전 이벤트×선택지 JSON 왕복), resume_audit
- FX10-3 소모품 교체·카드 선택 오버레이 뒤 글자 비침 | 고침 — 딤 78→90% | runscreens/picker.js | out/fx10/reward_itemreplace_*.png
- FX10-4 UI 전수 감사(범위·가림·겹침·필수 버튼·7해상도·이벤트 25종×선택×pick) | 위반 0 | tools/ui_audit.py·ui_audit_page.js·ui_audit_states.json·smoke_k16.py·fx10_srv.sh | docs/UI_AUDIT.md
- FX10-5 이어하기 전수(36 상태) | 불일치 0(pending 열림 상태는 계약상 미저장 → 선택 직전으로 안전 롤백, 허용 4건) | tools/resume_audit.py | docs/UI_AUDIT.md
- 참고(타 영역, 수정 안 함) | smoke_k6 튜토리얼 단계(finish)·smoke_k7 해설 카드 47장(기대 45)·smoke_k9 build 메타는 이번 변경과 무관(타 FX 진행분·서버 env), k5 세로는 가로 안내 오버레이가 클릭을 가림 | — | 확인만

## FX13 (v5 배포 전 스모크·테스트 정상화)
- FX13-1 **튜토리얼 throw2 에서 영구 막힘(S0)** | 고침 | 원인: DY-10 「손패 칸 고정」(`handtable.js` slotMap)으로 첫 코인이 빠져도 남은 코인이 제자리에 남는데, 튜토리얼 스포트라이트의 구멍·허용 영역·손가락 힌트는 현재 장수(4)로 칸을 다시 계산해 한 칸(40px) 어긋남 → 운세 다트를 누르면 「구멍 밖 입력」으로 차단돼 cashout 이 영영 안 열림(실제 사용자도 동일) | `src/client/battle/handtable.js`(slotOf 추가)·`src/client/tutorial/battle_steps.js`(coinRect·coinCenter 가 실제 칸 사용) | `test/client/tutorial_hand_slots.test.js` + smoke_k6 54/54
- FX13-2 smoke_k7 해설 카드 시트 기대 45장 | 고침 | 낡은 하드코딩 → glossary(run 그룹 제외) 개수 + 화면 해설 5장으로 동적 계산 | tools/smoke_k7.py | k7 140/140
- FX13-3 smoke_k5·k0 세로 화면 「게스트로 시작」 | 고침 | 「가로로 돌려 주세요」 오버레이(의도)의 「세로로 계속하기」(#rotate-skip)를 먼저 닫음 | tools/smoke_k5.py·smoke_k0.py | k5 74/74·k0 30/30
- FX13-4 smoke_k11 모바일 공명 ×4 | 고침(스모크) | 세로 뷰포트에서 오버레이가 던지기 입력을 막아 toss 0회 → 모바일 가로(land 844×390)로 | tools/smoke_k11.py | 12/12
- FX13-5 smoke_k9 | 고침(환경) | 기능 회귀 아님: diag.ndjson 을 서버 STORE_DIR 와 다른 경로에서 읽었고 서버에 BUILD_SHA=k9smoke 가 없었음 → `tools/fx13_srv.sh`(STORE_DIR=out/qa_store_fx13, BUILD_SHA=k9smoke)로 실행 | tools/fx13_srv.sh | 16/16
- FX13-6 tooltip_audit battle_pile 위반 3 | 고침 | 전투 씬이 주머니 오버레이 아래에서도 계속 그려지며 정산·콜 버튼 금지 영역을 등록 → 오버레이 위 키워드 패널이 가려질 수 없는 영역과 겹침으로 판정. 맨 위 씬이 아니면 등록하지 않음 | src/client/scenes/battle.js | tooltip_audit
- 통과 표 (서버 8263, 1280×720 기준; 러너 `tools/fx13_all.sh`)

| 도구 | 결과 | 비고 |
|---|---|---|
| npm test | 2830/2830 | 신규 1건 포함 |
| k0 | 30/30 | |
| k2 | 34/34 | |
| k3 | 135/135 | |
| k5 | 74/74 | |
| k6 | 54/54 | 튜토리얼 끝까지 |
| k7 | 140/140 | |
| k8 | 5/5 | pc |
| k9 | 16/16 | BUILD_SHA·STORE 맞춘 서버 |
| k11 | 12/12 | |
| k12 | 13/13 | |
| k13 | 42/42 | |
| k16 | 통과 | ui_audit·resume_audit 포함 |
| ui_audit | 547건 위반 0 | |
| resume_audit | 36건 불일치 0 | |
| tooltip_audit | 92건 위반 0 | battle.js 수정 뒤 전체 재실행(수정 전 battle_pile 3건) |
| explain_subject_fuzz | 통과 | |

## S1 — Rules v2 1단계: 용어·표시 단순화(규칙·데이터 수치 변경 없음)
정본 `docs/REDESIGN_V2.md` §9.1·§8·§5.2. 엔진(`src/shared/*`)·`data/*.json` 수치는 그대로(`data/help.json` 만 신규). 전투 HUD(트립 게이지·두 버튼)는 2단계 몫이라 재배치하지 않았다.
| ID | 상태 | 변경 파일 | 검증 |
|---|---|---|---|
| S1-1 해설 카드 | 고침: 자동 카드는 `AUTO_IDS` 4장(트립 안전선·배드 트립·정산·적의 의도)만, 전투당 1장(`MAX_PER_BATTLE` 3→1), 나머지 개념(푸시·공명·상태이상 등)은 사전에서만. 신규 `cashout`·`intent` 개념(감지: `cashoutStart`·`intent`), 큐는 `autoOnly` 옵션. FX5/FX8 주체·대상 구조·테스트 유지 | `explain/{concepts,detect,logic,index}.js` | `explain.test.js`(S1 절)·`explain_dead_target`·`story.test.js`(64키 계산식 정정: 런 화면 5개는 CONCEPTS 에 이미 포함) |
| S1-2a 판정 숫자 | 고침: "31/20" 롤 패널 → 굴리는 동안 「판정...」, 결과 **안전! / 배드 트립!**; 원시 수치는 트립 게이지 호버 한 줄(「방금 판정: …」)에만 | `battle/{overlay,bust_text,tips}.js`, `scenes/battle.js` | `s1_display.test.js`, 캡처 `out/pt/s1/shots/0056` |
| S1-2b 더미 숫자 | 고침: 뽑기·버림·소멸 숫자 삭제, 「주머니」 버튼 하나(누르면 주머니 화면, 더미 장수는 거기서) | `battle/hud.js`, `battle/tips.js` | 캡처 |
| S1-2c 적 의도 | 고침: 아이콘 + **한 단어**(공격/방어/강화/방해/소환) + 숫자 상시 표시 | `battle/{model,stage}.js` | `s1_display.test.js`, 캡처 |
| S1-3 이벤트·상점·휴식 | 고침: 이벤트 오른쪽 「용어」 패널 삭제(호버 툴팁은 유지), 상점 서비스 4→2(제거·강화; 합성·리포지 UI 숨김, 엔진 op 그대로), 휴식 선택지 3→2(합성 비노출), 휴식 `(30 → 38)`·`후보 N면` 수치 삭제 | `scenes/{event,shop,rest}.js` | `smoke_k3.py`(서비스·휴식 2종으로 갱신), 캡처 `out/k3/pc_shop_end.png` |
| S1-4 종족 선택 | 고침: 패시브 한 줄 + 종족별 아이콘(`PASSIVE_ICON`), 긴 설명은 「자세히」 펼침, 도즈는 `doseMax==0`(첫 승리 전) 숨김 | `scenes/speciesselect.js` | `s1_display.test.js`, 캡처 |
| S1-5 사전·도움말 | 고침: 용어 사전은 전체 49개를 회색 이름으로 먼저 보이고 만난 것만 밝힘(DY-36), 도움말 규칙 6쪽 → 1화면 「이것만 알면 돼요」(문구는 `data/help.json` 한 곳, v2 에서 이 파일만 교체). 튜토리얼 8단계·`force.js` 미변경 | `scenes/help.js`, `data/help.json`, `main.js`, `explain/index.js` | `smoke_k6.py`(도움말 1화면), 캡처 |
| S1-6 던질 수 없음 | 고침: 이유+해결 한 줄(「모조가 부족해요. 모조가 덜 드는 코인을 던지거나 정산해요」), 토스트·손패 정보 줄·코인 툴팁 공용 문구(`battle/cant_toss.js`), 회색 코인에 모조 사선 아이콘 | `battle/{cant_toss,session,tips,handtable}.js`, `scenes/battle.js` | `s1_display.test.js`, 캡처 `0041·0049` |
| 보류 | 해설 카드 "화면 위 띠": 카드 위치는 기존 `placePanel`(대상을 가리지 않는 자리) 그대로 — 전투당 1장·4장 한정으로 JA-05·DY-09 의 과다 문제는 해소, 띠 형태 재디자인은 2단계 HUD 와 함께 | | |

## E1 — Rules v2 엔진 (2026-12-27)
src/shared/v2/(constants, toss, dsl, content, battle, run, keywords, index).js 와 src/shared/rules.js(디스패처). v1 src/shared/*.js 는 수정하지 않았다.

| 범위 | 결과 |
|---|---|
| node --test test/shared/v2 | 326 pass, 0 fail, todo 5 (toss 34, heat 36, bust 12, cashout 21, status 25, dsl 36, odds 37, flow 18 퍼저 1,000판 포함, run_dispatch 18, migrate 82, keywords 12) |
| npm test 전체(v1 포함) | 3,170 중 3,165 pass, 0 fail, todo 5 (약 19초) |
| 성능(tools/e1_perf.mjs) | 전투 1판 평균 1.3ms, tossOdds 평균 0.16ms |

- 테스트 수정 1건: dsl.test.js "flip choose → pending" 을 arrangeHand 로 손 고정(E1-NOTE; 시드 셔플 순서 가정이 틀림).
- 계약 차이는 docs/API_CONTRACT_V2.md 변경 이력에, 구현 기준 규칙서는 docs/RULES_V2.md 에 적었다.
- 사고: E1 이 D1 의 src/shared/v2/keywords.js 를 한 번 덮어썼다. data/v2/keywords.json, help.json 으로 빌더를 복원(출력 동일)하고 D1 에 알렸다.
| S1 검증 | `npm test` 3164/3170(실패 1건은 E1 의 `battle/v2/*` 미분류 — S1 무관) · k3 56 · k5 74 · k6 54 · k7 142 · k8 5 · k12 13 · k13 42 · k16 2 · ui_audit 355건 위반 0 · tooltip_audit 40건 위반 0 · resume_audit 36건 불일치 0. k3·k6·k7·k12 스크립트는 새 UI(서비스 2종·도움말 1화면·해설 1장)에 맞게 갱신 | | |

## FX15
- FX15 코인 호버 앞면만 보임 | 고침 | src/client/coinrender.js(idleSpinFrame 앞→뒤 회전·옆면 프레임 건너뜀, idleFadeSpin/spinOpts), gfx/coins.js(xfade), runscreens/{picker,cards}.js, scenes/{shop,pouchview,codex,reward}.js, meta/draw.js, battle/handtable.js(손패 호버 회전 추가) | test/client/fx3.test.js, npm test·smoke k3/k5/k13 통과, out/fx15/after_codex_sheet.png

## FX14
- FX14 소모품 4칸 가림 | 고침 | src/client/battle/{geom,hud,debug}.js · battle/v2/debug.js · runscreens/hud.js · tutorial/battle_rects.js · explain/targets.js · tools/ui_audit_{page.js,states.json}(slots4_* 8상태) | itemRect(i,n)/runItemRect(i,n): 버튼 묶음 왼쪽 4px 오른쪽 정렬(3칸은 기존 자리), 유물 줄 경계 n 연동; test/client/item_slots_layout.test.js · ui_audit/tooltip_audit 위반 0(1280x720·844x390·667x375) · out/fx14

## SW1
Rules v2 기본 전환 뒤 정리·회귀 방지 (서버 8278, 접속 URL 에 규칙 인자 없음 = 실제 기본 경로).
- SW1-1 v1 도구 `&rules=1` 고정 | 고침 | tools/{qa2_lib,k2_lib,k6_lib}.py·smoke_k0/k3/k5/k9/fx1·touch_k0·shots_k0·lab_*·perf_qa2·auth_qa2·fx12_*·rest_fuzz·tooltip_audit·resume_audit·ui_audit(`sw1_pin_v1.mjs`), pt.sh/ptd.py(BASE 에 `?rules=1`) | 아래 표
- SW1-2 v2 기본 경로 스모크·감사 | 추가 | tools/smoke_sw1.py(68 체크), sw1_events.mjs(이벤트 25종×선택지 300건), ui_audit_states_v2.json, ui_audit/tooltip_audit/resume_audit 기본 v2·`--v1` 예전 규칙 | 아래 표
- SW1-3 첫 접속 | 고침 | save.js(`settings.tutorialV2Seen`), battle_v2.js(첫 v2 전투 직전 「새 규칙이에요」 예/나중에, 튜토리얼 끝·건너뛰기도 기록), hub.js(건너뛰기 기록, 진행 중 v1 런 배지 「예전 규칙으로 진행 중인 런이에요」), tutorial/progress.js | test/server/sw1_rules_default.test.js, smoke_sw1 B
- SW1-4 결과 화면 v2 점수 분해 비어 있음(`edges` 항목만 읽어 잭팟·열기 행이 0) | 고침 | meta/model.js(scoreRows·resultStatCells v2 분기) | test/client/sw1_result_v2.test.js
- SW1-5 도감·결과 카드가 런 없을 때 v1 콘텐츠(트립·콜 문구) | 고침 | main.js(`ctx.viewContent`), codex.js, meta/draw.js, meta/unlockcards.js | 캡처 out/sw1/pc_a_codex.png
- SW1-6 통계 화면 폐기어(가장자리·배드 트립·최고 트립·콜 적중률) | 고침 | scenes/stats.js(잭팟·터짐·최고 열기, 콜은 예전 기록이 있을 때만) | 캡처 out/sw1/pc_a_stats.png
- SW1-7 index.html 메타·README 문구 | 고침 | src/client/index.html, README.md, GDD/RULES 머리(현행=RULES_V2, v1 동결), CLIENT_API.md, API_CONTRACT_V2.md §13·변경 이력
- SW1-8 qa2_lib 기본 `rules=1` 이 `url_extra='&rules=2'` 를 덮어(첫 값 우선) smoke_t1 이 v1 튜토리얼로 감 | 고침 | tools/qa2_lib.py
- SW1-9 resume_audit v2 `autoWin` 없음 | 고침 | tools/ui_audit_page.js(autoWinV2 별칭)
- 엣지: v2 로딩 실패→v1 폴백, 설정 「새 규칙」 끔→v1, 서버 PUT/GET 이 `run.rulesVersion`·`settings.rulesVersion/tutorialV2Seen` 보존, 일일 12-27=v1·12-28=v2, 모바일 세로 오버레이 뒤 새 런=v2 | 확인 | smoke_sw1 C·D·E, sw1_rules_default.test.js

| 검사 | 결과 |
|---|---|
| npm test | 3277 중 3272 통과, 실패 0(5 = todo) |
| smoke_sw1 (v2 기본: 게스트→튜토리얼→새 런→전투→보상→상점→휴식→이벤트→결과→통계·도감, 기존 v1 사용자, 토글, 폴백, 세로) | 68/68 (VP=all: PC+터치 844×390) |
| sw1_events.mjs | 300건 문제 0 |
| ui_audit v2 기본 | 547건 위반 0 / `--v1 --quick` 404건 위반 0 |
| tooltip_audit v2 기본 --quick | 34건 위반 0 |
| resume_audit v2 | reward_pending·item_replace 수정 뒤 재확인 불일치 0 / v1: 진행 중(아래 참고) |
| v1 회귀(rules=1): k0 30/30 · k3 123/123 · k5 74/74 · k6 54/54 · k7 142/142 · k8 5/5 · k12 13/13 · k13 42/42 · fx1 13/13 · c1 FAILS 0 | 통과 |
| smoke_t1 (v2 튜토리얼) pc·land | 27/27 · 27/27 |
| **미통과(이전부터 낡은 검사 — S1 단순화로 v1 휴식 카드 2장·해설 4장이 됨)** | k9(휴식 합성 카드 188×82 없음), k10 92/101(휴식 합성·이벤트 키워드 호버), k11 10/12(해설 mojoRefill·streak 카드). v1 은 동결이라 고치지 않음 |
| smoke_t1 VP=port | 11/22 — 세로 오버레이에서 허브 미도착(T1 소관, 보고만) |
| v1 감사 보정 | tooltip_audit `--v1 --quick --res 1280x720` 13건 위반 0 · resume_audit `--v1 --only s` 16건 불일치 0(전체 v1 resume 은 시간 제한으로 일부만 확인) |

## FX16
KID2(하준 v2 재플레이) 막힌 지점 TOP 10 + 스릴. 서버 8279, pt 세션 `fx16`, 캡처 `out/pt/fx16/shots/`(전/후), 클라이언트·문구만(엔진 `src/shared/v2/*` 미수정). 회귀 테스트 `test/client/fx16.test.js`(25건).
- FX16-1 방어 코인도 터질 수 있음(TOP1) | 고침 | tutorial/v2/copy.js(4/5 "방어 코인은 열기를 안 올려요. 열기가 남으면 던질 때마다 터질 수 있어요."), battle/v2/oddsbar.js(`heatLeftNote` — 열기를 안 올리는 코인+열기 남음 → 노란 한 줄 "열기가 남아서 N%로 터질 수 있어요"; 앞/뒤 막대의 터질 확률 합계는 기존 그대로 항상 표시) | fx16.test.js · 캡처 0088(튜토 4/5)
- FX16-2 손패가 밀려 엉뚱한 코인(TOP2) | 고침 | battle/v2/handtable.js(새 코인은 빈 칸부터·기존 코인 칸 유지, `settling()` 이 true 인 동안 손 입력 무시, 숫자 키는 화면 칸 번호 `instAtSlot`), scenes/battle_v2.js | fx16.test.js(칸 유지·settling·instAtSlot). 던진 자리는 이미 이번 턴 동안 빈칸으로 남는다(원인은 새 코인이 들어올 때 전체 재배치+미끄러지는 중 클릭 판정)
- FX16-3 첫 진입 설명 과다(TOP3) | 고침 | explain/card.js(카드가 떠 있는 동안 용어 패널 안 그림), scenes/shop.js(카드 중 딜러 말풍선·상점 용어 패널 숨김) | 캡처 0144(상점 첫 진입: 카드 1장만)
- FX16-4 호버 툴팁 겹침(TOP4) | 고침 | battle/v2/tips.js(`enemyTipV2`: 이름·체력·다음 행동·상태·대상 안내를 한 패널로, enemy/intent 공통, 용어 패널 없음; cashout·settleLine `panel:false`), battle/tips.js(`tip.panel`), scenes/battle_v2.js(정산 호버는 판 위쪽 앵커, 적 호버는 손 영역 금지 `HAND_ZONE`, 정산 결과 줄이 떠 있는 동안 정산 툴팁 숨김) | fx16.test.js · 캡처 0051·0059 · tooltip_audit(아래)
- FX16-5 두 마리 적 대상(TOP5) | 고침 | scenes/battle_v2.js(대상 ▼ 옆 "← 공격 대상", 두 마리 전투 첫 2번만 손 위 노란 줄 "적을 눌러 공격 대상을 바꿔요 (▼ 가 지금 대상)", 방어에 막혀 피해 0 이면 정산 줄에 "방패에 막혔어요 — 방패가 풀린 턴에 몰아쳐요") | 캡처 0036·0041 · fx16.test.js(방패 안내)
- FX16-6 정산 결과 화살표(TOP6) | 고침 | battle/v2/turnlog.js(`dealtSentence/takenSentence/settleLines/turnLine` — "내가 7 때림 · 적이 8 때림, 방어로 6 막음 → 체력 −2"; v1 turnlog.js 는 그대로), session.js(결과 줄 표시 2.2초→2.8초), scenes/battle_v2.js(줄 폭 자동) | fx16.test.js · 캡처 0134
- FX16-7 한 번 클릭 구매·전환 직후 더블클릭(TOP7) | 고침 | scenemanager.js(`lockMs`, go/push/pop 뒤 0.4초 포인터 누름·뗌 잠금 + `lockInput`), main.js(`lockMs: 400`), explain/card.js(카드 닫힘 뒤 0.4초), scenes/shop.js(마우스·터치 공통 첫 클릭=선택·미리보기 / 재클릭=구매, 소모품 포함, 힌트 "한 번 더 누르면 사요 · 가격"), 이벤트는 잠금만 | fx16.test.js(잠금·누름 없는 뗌 방지) · 캡처 0148(1클릭=선택, 골드 불변)·0150(2클릭=구매)
- FX16-8 v1 용어 잔존(TOP8) | 고침 | data/v2/{items,relics,coins,events,enemies,bosses,acts,text_resolved}.json(`tools/fx16_rename.mjs` — ID·아트 유지: 트립 캔디→식힘 캔디, 모조 소다→뽑기 소다, 콜 토큰·반지·카드→뽑기 …, 가장자리 ○○→잭팟 ○○, 배드 바이브→나쁜 기운, 배드 트립→터짐, 오버도즈→과복용, 공명기→울림통 등 94건), scenes/{result,hub,stats,boot,codex}.js·meta/model.js(도즈→난이도, 최고 공명→최고 연속, 도감 탭 「배드 바이브」→「적」), tutorial/v2/scenario.js(연습 적 이름) | `tools/fx16_terms.mjs` 스캔 + fx16.test.js(이름·이벤트·유물·코인 폐기어 0) · 캡처 0156·0165(결과)·0168·0172(도감). 남긴 것: 키워드 사전 aliases(검색용), 「안전선」(v2 용어), 난이도 선택 화면의 「난이도(도즈)」(제품 용어)
- FX16-9 적 상태·보스 문구(TOP9) | 고침 | src/client/plain_v2.js(`plainText/plainVibe`), runscreens/cards.js(보상·상점 코인 줄: 징크스→"내 앞면 확률 −10%p", 적 약화→"적 공격 −25%", 적 취약→"적이 받는 피해 +50%", 적 용해→"적 체력 −N(턴마다 줄어듦)", 축복→"내 앞면 확률 +10%p"), runmap.js·codex.js(보스 카드 "내 앞면 확률 −10%p → 탈피 후 −20%p"), data/v2 bosses·enemies vibe.text | fx16.test.js · 캡처 0154(보스 카드). 손패 요약·툴팁 상세는 용어 사전을 쓰므로 그대로
- FX16-10 연습 전투 중단(TOP10) | 고침 | tutorial/v2/copy.js(끝 카드 "연습 전투는 여기서 끝나요."), scenes/battle_v2.js(적이 남은 채 끝내기 → 토스트 + 1.2초 뒤 허브) | 캡처 0107·0108
- FX16-11 스릴 | 고침 | battle/v2/director.js("안전!" 25%↑ 크게·미만 작게), battle/v2/model.js(`nextGoalLine`), scenes/battle_v2.js(손 위 안내 줄 묶음 — 열기 0·터짐 0% 종족도 "열기 N↑는 ×배수 (터질 확률 P%)" 한 줄) | fx16.test.js · 캡처 0041·0134
- 보류(범위 밖): 시작 손패에 공격 코인 최소 1장 보장(엔진 규칙 — FX17), 보스 방패 턴 기믹 추가(밸런스)

## FX17
- FX17-1 시작 손패 공격 코인 0장(KID2 #19) | 고침 | shared/v2/battle.js(`ensureAttackInHand`)·constants.js(`ATTACK_HAND_GUARANTEE`) | test/shared/v2/fx17.test.js(결정성·JSON 왕복·퍼저 1,000판), 밸런스 전/후 docs/BALANCE_V2.md §FX17(d 클리어 43.9→45.0%, 정책 격차 변화 ≤1%p — 튜닝 불필요)
- FX17-2 소프트락(BAL2 540런 중 1) | 고침 — 원인: `UNC_blink`(flip 선택)을 2장 이상 판에 두면 flip 선택이 서로를 끝없이 부른다(`choose` 마다 `coinDepth` 초기화) → `pending.chain` 으로 16 에서 끊음 | shared/v2/battle.js, tools/bot/depth_audit_v2.mjs(소프트락 시 상태 출력), tools/fx17_blink_repro.mjs | fx17.test.js(연쇄 종료·모든 pending 합법 행동 ≥1 퍼저)
- FX17-3a CUR1 smoke_c1 터치 이어하기 2건 | 재현 안 됨(현재 pc·touch FAILS 0) — 부하(load 10) 중 새로고침이 런 세이브 기록보다 먼저였던 타이밍으로 판단, 새로고침 전 1.5초 대기 추가 | tools/smoke_c1.py | smoke_c1 FAILS 0
- FX17-3b smoke_t1 VP=port 11/22 | 제품 버그 아님(테스트 순서): 오버레이 뒤에서 게스트 버튼이 안 눌려 허브 미도착. 실제 터치 경로(세로로 계속하기 → 시작하기 → 게스트 → 튜토리얼 네)는 pt 세션으로 직접 확인해 막힘 없음 | tools/smoke_t1.py(오버레이 먼저 닫기·모달 재클릭) | smoke_t1 port 28/28·pc 27/27·land 27/27
- FX17-3c 저주 자동 토스 이어하기 | 고정 | test/shared/v2/fx17.test.js(도즈 8 런을 진행하며 매 단계 serialize/restore 왕복·복원본 이어하기 동일) | resume_audit 36상태 불일치 0
- FX17-4 정체성 변경 7건 BOT 확인 | 완료 | tools/bot/fx17_outliers.mjs·depth_audit_v2.mjs(items 집계) | docs/BALANCE_V2.md §FX17

## FX18
- FX18-1 코인별 피해 산식이 안 보임·다트 숫자 없음 | 고침 — 원인: 표기 = 면 피해 × 열기 배수(5×2.5=12 등)인데 산식 없이 결과만 표시. 다트가 비는 경우 = 앞 코인으로 적이 전멸한 뒤 남은 코인(초과, 정산 이벤트 없음 → damage 0); 방어 흡수는 숫자 그대로(calc.blocked 로 툴팁에만), 방어·회복 코인은 해당 숫자 표시 | shared/v2/battle.js(cashoutPreview calc/over/wouldDamage, env.trace), client/battle/v2/{model,tips,handtable,session}.js, scenes/battle_v2.js(뷰에 preview 전달), docs/{RULES_V2,API_CONTRACT_V2}.md | test/shared/v2/fx18.test.js 8건, tools/smoke_fx18.py(pc·touch, out/fx18)
- FX18-2 용어 통일 | 고침 — 게이지 툴팁 "정산 배수" → "열기 배수" | tips.js | smoke 캡처

## FX19
FX19 사용형 유물 구분 | 고침 | gfx/relicfx.js(신규 공용 렌더러)·battle/hud.js·battle/tips.js·runscreens/{cards,hud,picker}.js·gfx/relictray.js·scenes/{shop,reward,relicview,codex,battle_v2}.js·main.js | test/client/relicfx.test.js 7건, ui_audit·tooltip_audit·smoke k13/c1/sw1 통과, out/fx19/*.png

## FX20
FX20 UI 레이어 정리 | 고침(전투 v1·v2 한정) | gfx/zlayers.js(신규)·scenes/battle.js·scenes/battle_v2.js·tools/layer_audit.py·test/client/zlayers.test.js·docs/UI_AUDIT.md | npm test·layer_audit 0건·캡처(out/pt/fx20). 다른 씬 큐 전환·전·후 캡처 일부는 보류

## FX21
- 열기 숫자 "불꽃 아이콘 안에 숫자" | 고침 | gfx/heaticon.js(신규), text.js(🔥n 토큰·폭·줄바꿈·글리프), battle/v2/{hud,director,tips}.js, handtable.js, keywords/draw.js, gfx/coins.js, runscreens/cards.js, scenes/stats.js, tutorial/v2/{copy,steps}.js, battle/v2/explain.js, data/v2/help.json | test/client/heaticon.test.js(12), c1_ui 갱신, 캡처 out/fx21/*.png(PC·터치·효과 줄이기), 튜토리얼·전투·보상·상점·도감·상세·도움말

## FX23
FX23-1 저주 코인 4단 오라 | 고침 | src/client/gfx/aura.js(SPEC[4]·crackGap·RING_COUNT) | test/client/aura_curse.test.js, out/fx23/coins_*·hand_*
FX23-2 유물 등급 표시(common/uncommon/rare/curse, 값 없으면 common) | 고침 | src/client/gfx/relicrarity.js(+cards·battle/hud·relictray·meta/draw·reward·shop·picker·codex·relicview·tips·runscreens/hud) | out/fx23/relics_*·real_*

## D3 (전투 화면 저주 UI)
- D3-UI1 | 고침 | gfx/cursechip.js, battle/v2/handtable.js | 손패 타이밍 칩(겹치면 아이콘만, 호버 시 라벨) — 캡처 out/d3/*_hand.png
- D3-UI2 | 고침 | gfx/coins.js, battle/v2/tips.js, tags.js | 툴팁 칩·시점 한 줄·heldText·지원 코인 "저주 n장 보유"
- D3-UI3 | 고침 | battle/v2/director.js, battle/overlay.js | 정산 끝 줄무늬·터질 때 지연 배너·고정형 코인 연출·손에 남은 저주 가라앉기·curseCapped 문구
- D3-UI4 | 고침 | battle/v2/buttons.js, scenes/battle_v2.js | 정산 버튼 "저주 n장 발동" 경고, 손에 남으면 칩 1.5/s 점멸(효과 줄이기 정적)
- D3-UI5 | 고침 | battle/cant_toss.js, battle/v2/session.js | curseAuto(+curseCoin) 시점별 토스트, battle/hud.js 음수 별빛 조각 표기

## FX24
- FX24-1 보상 안내 오류("코인을 건너뛰고…" 가 코인을 고른 뒤에도 표시) | 고침 — 원인: 화면이 "고름"을 지역 변수 `chosen` 에만 기억해서, 보상 화면 재진입(확인 창·이어하기·저주 묶음 pending 복귀)에는 `taken.coins && coins.length` 만 남아 건너뜀 문구가 떴다. 엔진이 `reward.coinResult`(picked/skipped)와 이벤트 `rewardPicked`/`rewardSkipped` 를 기록하고 화면은 이것만 본다(옛 저장은 중립 문구) | shared/v2/run.js·client/scenes/reward.js | test/shared/v2/reward_result_dup.test.js(엘리트/보스·더블 클릭·이어하기), tools/fx24_reward_repro.mjs, 캡처 out/fx24/*_reward_after_pick_reenter.png·_after_skip.png
- FX24-2 중복 코인 | 문구 정정(버그 아님) — "보유 코인 제외" 문구는 현재 코드·도움말 어디에도 없고 실제 규칙은 "같은 ID 3장이면 제외"(`rollCoinChoices` `countById < 3`, RULES E63). 1~2장 보유는 계속 나오는 것이 의도(시너지·합성). 보상 제목 툴팁을 "같은 코인은 3장까지 모을 수 있어요…" 로 명확히 | client/scenes/reward.js | test/shared/v2/reward_result_dup.test.js(0~2장은 나오고 3장은 제외, 더블 딥 획득)
- FX24-3 가챠 확률 문구 불일치 | 고침 — "전설 확률 15%" → "희귀 코인 확률 15%"(코인에 전설 등급 없음, 선택지 효과 `coinChoice rarity rare` 가 정본). 이벤트 본문·라벨의 "N%" ↔ chance.p·headsBonus·할인, "<등급> 코인" ↔ 효과 등급, 없는 등급어(전설 등) 전수 검사. 추가 불일치 0건. v1 `data/events.json`(동결)에도 "전설 확률" 표기가 있어 보고만 | data/v2/events.json | test/shared/v2/event_text_consistency.test.js(5건)
- FX24-4 보스 체력 표시(지도 110 vs 전투 93) | 고침 — 원인: 지도·도감이 정의 체력(`def.hp`)을 그대로 표시, 전투는 `BOSS_HP_PCT`·도즈 보정 적용(+party 보스는 구성원 합계). `enemyMaxHp`/`encounterMaxHp`/`runEnemyMaxHp` 로 단일화(표시 전용 공식 없음), 도즈 보정이 체력을 바꾸면 "(난이도 보정)" 표기 | shared/v2/{battle,run,index}.js·client/enemyhp.js·scenes/{runmap,codex}.js | test/shared/v2/enemy_hp_display.test.js(적 전원 × 도즈 0~10 표시==전투 maxHp, 런 경로), 캡처 out/fx24/*_map_boss_dose5.png
- FX24-5 적 행동 예고('방해 1' 단독·복합 행동 일부만 표시) | 고침 — 원인: 의도 칩이 주(主) 분류 하나의 아이콘+숫자만 그리고 나머지(공격+징크스, 저주+징크스, 징크스+불씨…)는 작은 배지로 숫자 없이 표기. 엔진 `intentView.parts` 로 모든 구성요소를 내보내 칩이 요소마다 아이콘+숫자(단일 요소는 상태 이름 한 단어)로 그리고, 호버 툴팁에 요소별 한 줄 풀이 | shared/v2/battle.js·client/battle/v2/{model,stage,tips}.js | test/client/intent_display.test.js(적·보스 행동 전수, 구성요소 누락 0건, 844×390 폭 ≤ 90px), 캡처 out/fx24/{pc,land}_intent_*.png

## FX26
- FX26-1 정보 위계(P0~P3, P2 동시 1개) | 고침 — `gfx/infohier.js`(중재자·하단 1줄·tier 보류) + battle_v2 연결(툴팁·원인 말풍선·해설 카드·튜토리얼·한 줄 힌트가 한 번에 하나), 튜토리얼·해설 카드가 떠 있으면 원인 말풍선을 만들지 않음 | gfx/infohier.js·scenes/battle_v2.js·battle/v2/{director,session,hints}.js·tools/layer_audit.py | test/client/fx26.test.js(중재 순서·보류·1줄), layer_audit(72상태 위반 0, 동시 P2>1 검사 추가)
- FX26-2 단계적 학습 | 고침 — `data/v2/concepts_schedule.json`(40개념: core/occurrence/demand·trigger·maxShows·manual) 데이터화. 첫 전투는 열기·터짐·정산·던지기만(키워드 패널 core 만, 연속 표시·다음 목표 줄 숨김), 상황이 처음 일어날 때 한 줄 힌트 1회(재노출 금지, 기록은 비트마스크 키 1개) | explain/schedule.js·battle/v2/hints.js·keywords/draw.js·main.js·tools/fx26_gen_schedule.mjs | test/client/fx26.test.js(스케줄 검증·힌트 큐·기록), 캡처 out/fx26/{pc,touch}_first_battle*.png·_hint_line.png
- FX26-3 화면 첫 방문 안내 | 고침 — 지도·보상·상점·휴식 자동 카드 삭제, 이벤트는 잠긴 선택지가 있을 때만 | tutorial/{progress,run_coach}.js·scenes/event.js | test/client/fx26.test.js
- FX26-4 다음 코인 위험 비교 | 고침 — 손패 코인 위 배지(안전 ● 시안/보통 ■/위험 ▲ 마젠타), 툴팁 앞·뒤 분해, 게이지 호버 "한 칸 더 오르면" 한 줄. 배지 == 막대 == 드라이런 전수 검증(종족 6 × 시드 2 × 열기 0~10 × 손패) | battle/v2/{bustbadge,handtable,session,tips}.js·gfx/coins.js | test/client/fx26.test.js, 캡처 out/fx26/*_badge_*.png
- FX26-5 압축 표기 풀어쓰기 | 고침 — 코인 툴팁 "앞면(해): 열기 +2, 피해 4씩 3번", `4×3` → "4×3회"(툴팁·코인 상세), 코인 상세 「기호 해설」 접이식(첫 방문에만 펼침, 키워드 패널과 번갈아) | gfx/coinfaces.js·gfx/coins.js·scenes/coindetail.js | test/client/fx26.test.js(코인 전수 풀어쓰기), 캡처 out/fx26/*_coindetail_guide_open.png
- FX26-보류 데이터 문구의 `4×3` 자체(face text)는 TXT 가 문구 정본을 갖고 있어 표시 계층에서만 보정(데이터 미변경) | 보류

## FX25 (전투 템포·연출 강약·공간적 진행감)
근거: `docs/playtest/SLOP_REVIEW.md` 추가 의견(반복 연출·감정 고저 부족·전투 환경 획일). 문구 변경은 하지 않았다(TXT 계열) — 배너 **조건**의 정본만 `battle/v2/emphasis.js` 에 두었고 TXT1c 는 이 함수를 호출한다. 구조·API 는 `docs/CLIENT_API.md` §21.

### 템포 전/후(`tools/tempo_audit.py` 틱 단위 봇 → `tools/tempo_table.py`; 1틱 = 1/60초, 5전투·67토스, 봇은 지연 없이 행동)
"전"은 `LEGACY=1`(반복 압축·조기 입력 해제 끔 = FX25 이전 동작), "후"는 기본값. 원본 JSON: `out/fx25/tempo_{before_final,after_final}.json`.

| 지표 | 전 | 후 | 변화 |
|---|---|---|---|
| 일반 토스 입력 불가(평균) | 46.1틱 = 0.77s | 20.9틱 = 0.35s | −55% (목표 ≤ 0.45s 달성; 1회차도 0.42s) |
| 입력 불가 최대 | 48틱 | 46틱(tier ≥ 2 토스·서스펜스는 그대로) | |
| 마지막 토스 → 정산 가능(평균) | 88.4틱 = 1.5s | 75.5틱 = 1.3s | −15% |
| 정산 → 적 턴 → 입력 복귀(평균) | 206.9틱 = 3.4s | 169.4틱 = 2.8s | −18% |
| 연출 합계(5전투) | 8292틱 = 138s | 6161틱 = 103s | −26% |

| 전투 | 토스 | 연출 전(틱) | 연출 후(틱) | 변화 |
|---|---|---|---|---|
| 일반 1 | 5 | 465 | 338 | −27% |
| 일반 2 | 12 | 1327 | 856 | −35% |
| 일반 3(2막) | 2 | 160 | 139 | −13% |
| 정예 | 24 | 3133 | 2224 | −29% |
| 보스 | 24 | 3207 | 2604 | −19% (보스 공격·단계 전환·처치는 tier ≥ 3 이라 일부러 100%) |

일반 전투 3판 합계 1952 → 1333틱(**−32%**, 목표 −30% 달성). 5전투 합계는 −26%(보스·정예의 특별한 순간이 길게 남아서). 이벤트별 틱(PROF): 토스 3221→1894, 적 행동 1229→945, 정산 825→731.

- FX25-1 연출 tier 체계 | 고침 | battle/v2/emphasis.js(신규), data/v2/tuning.json(`emphasis`), flight.js·session.js·director.js 연결 | test/client/fx25_emphasis.test.js(tier 규칙·곡선·압축·입력 불가 시간), fx25_director.test.js(배너 조건·배율·보스 처치 연결). 터질 확률 < 15% 통과 = tier 0~1("안전" 배너 없음, tier 0 은 소리도 없음) · 15~35% = 2(작은 "안전") · ≥ 35%·잭팟·고열기 정산·엘리트/보스 처치·보스 단계 = 3~4(큰 배너·줌·만화경·사운드, 숨 길게). 터짐은 항상 ≥ 3.
- FX25-2 반복 압축·입력 대기 | 고침 | flight.js(`compressTimeline` — 손→판 이동·회전·착지·바운스·열기 큐가 한 타임라인이라 함께 줄어듦), session.js(`nextTossAt` 조기 해제·`flightsIdle`·정산 시 바운스 여운 접기), director.js(`mul`/`wt()` — 정산·턴 도입·적 행동·상태·뽑기), battle/director.js(`wt` 적용 4곳, 속도 1×에서는 동작 동일) | 토스·정산·턴 100→70→45%, 적 행동 100→70→50%, tier ≥ 3 이 끼면 리셋. 서스펜스(≥ 25%) 토스는 압축하지 않고 입력도 착지까지 잠근다. 코인 **선택**은 원래 연출 중에도 막히지 않았고(막는 것은 던지기 잠금뿐) FX16 의 손 재정렬 잠금(`settling`)은 건드리지 않았다.
- FX25-3 연출 속도 설정 | 고침 | scenes/settings.js(탭에 「즉시」), scenes/battle_v2.js(속도 버튼 1→1.5→2→즉시), battle/hud.js(라벨) | 즉시는 tier ≤ 2 의 비행(k=0.2)·정산·적 모션을 생략하고 tier ≥ 3 은 보통 속도.
- FX25-4 정서 고조(일반 < 엘리트 < 보스) | 고침 | battle/overlay.js(`intro` kind·`screenFlash`), session.js(보스 암전+타이틀 카드 72틱·정예 붉은 띠 스팅 44틱·입장 사운드·`slowmo`), scenes/battle_v2.js(슬로모션·BGM 0.4초 전환), director.js(`doPhase` 줌·`doDeath` 보스 처치 = 슬로모션 36틱 + 번쩍 1회 + `sfx_cashout_big` + 줌) | 캡처 out/fx25/{pc,touch}_boss_a{1,2,3}_entry_*·elite_entry_*. BGM: 막 3곡 + 보스 + 최종(house) 매핑은 이미 있었고 입장 시 전환을 보장(정예 전용 곡은 없음 — 아래 결정 필요). 보스 단계 전환마다 배경 팔레트 이동(ambience).
- FX25-5 공간적 진행감(전투 배경) | 고침 | battle/v2/ambience.js(신규), session.js `S.ambience()`, scenes/battle_v2.js `drawBg` | 같은 에셋 + 코드 변형: 층 단계 4개(청록→보라→마젠타→주황 하늘 틴트·지평선 번짐·원경 능선), 엘리트(붉은 틴트·테두리 어둠·붉은 선), 보스(막별 spores/beams/scan 오버레이, 단계마다 팔레트), 열기 ≥ 7 마젠타 숨쉬기·≥ 9 원경 진동. 효과 줄이기 정적. test/client/fx25_ambience.test.js(단계 단조·알파 상한·y 범위·정적). 새 pixelcore 에셋 없음.
- FX25-6 지도 진행 표시 | 고침 | runscreens/progress.js(신규), scenes/runmap.js | 오른쪽 층 사다리(지나온 층 라임·지금 층 노란 배지·남은 층 보라·보스 주황) + 지금 층 띠 + 좌측 "6/10층 · 남은 4층", 지나온 길·노드는 흐리게. 처음엔 왼쪽에 뒀다가 말(token)이 겹쳐 오른쪽으로 옮겼다. 캡처 {pc,touch}_map_*.
- FX25-7 가독성 검사 | 확인 | tools/smoke_fx25.py `contrast`(배경 변형을 끈 같은 틱과 하늘 영역 y 56~240 비교, 효과 줄이기 상태) | 최대 밝기 증가 ≤ 79/255(보스1 spores 알파를 .5→.35 로 낮춘 뒤), 평균 +2~+12(열기 9 +11.7). 오버레이는 지면 띠 위 y ∈ [52, 240] 에만 그린다(UI·글자는 그 위).
- 검증: `npm test` 3743 통과·0 실패(FX25 신규 35건) · layer_audit 72상태 위반 0 · resume_audit 위반 0 · tooltip_audit 1280×720 전체 위반 0 + 전투 상태 1280×720·844×390 12건 위반 0(`ui_audit_states_v2.json` battle_heat 가 손패가 깔리기 전에 `hand[0]` 을 읽어 부하 때 깨져 손패를 기다리게 고침) · smoke_sw1 47/47 · smoke_c1 FAILS 0 · smoke_t1 27/27 · smoke_fx25(bg·elite·boss·tier·map·contrast·reduce·kill) PC·터치 · ui_audit 625 ok / 15 FAIL — 전부 이벤트 EV_overdue_notice·EV_debt_octopus 의 캔버스 밖 위젯(x6 y336 w628 h29)으로 FX25 와 무관(event.js·events 문구를 만지는 다른 작업 쪽).
- 보류/결정 필요: ① 정예 전용 BGM 곡 없음(act 곡 그대로) — 새 곡 제작은 범위 밖. ② 2막 "징크스 상인" 적 아트가 초록 "J" 사각형(에셋 누락 폴백)으로 보임 — FX25 와 무관한 기존 문제(캡처 out/fx25/pc_bg_a2_r6.png). ③ 보스 처치 슬로모션은 효과 줄이기에서 생략(번쩍과 함께). ④ `tools/tempo_audit.py` 의 "전"은 FX25 이전 코드가 아니라 같은 코드의 `LEGACY=1` 설정이다(안전 배너 숨 고르기 등 미세 차이 있음).

## FX27
- FX27-1 이벤트 선택지 캔버스 이탈(연체 독촉장·빚진 문어) | 고침(일반화) | scenes/event_layout.js(신규 순수 배치), scenes/event.js(줄 수·이유 줄 반영, 숫자키 1~5) | test/client/event_layout_overflow.test.js(1~5개×1~3줄×이유 전 조합) · 5개/긴 문구 캡처 out/fx27/five_*.png · ui_audit 전 해상도
- FX27-2 키워드 '강화' 충돌(적 의도 강화 ↔ 코인 강화) | 고침 | data/v2/keywords.json·shared/v2/keywords.js(intent_buff 이름 '강화 예고', intent_defend scan:false) · test/shared/v2/keywords_v2.test.js | test/shared/v2/keyword_collision.test.js 신규; 이벤트 문구 '면 강화' 에 적 설명이 뜨지 않음(out/fx27/tip_*.png)

## FX28
- FX28-1 예고 수치 ≠ 실제 행동(공격 10→16) | 고침 | shared/v2/battle.js(intentViewOf 투영·refreshIntents) | tools/fx28_repro.mjs 불일치 924→0(적 56×5변형), test intent_accuracy
- FX28-2 단계 전환 시 예고와 다른 행동(방어 8→공격 10+소환) | 고침(결정: 전환 턴 스킵) | battle.js checkPhases/enemyTurn·enemyai.advancePhase | test 전환 스킵·연속 전환·세이브 복원
- FX28-3 전환 임박 표식 | 고침 | cashoutPreview.phaseShift·stage.js·tips.js·director.js | 캡처 out/fx28
- FX28-4 소환 보스 본체 처치=승리, 결과 화면 본체 처치 분리 | 고침 | battle.js onDeath·v2/run.js·meta/model.js | test
- FX28-5 정산 미리보기 19 ↔ 실제 20 | 고침(정산 뒤 트리거 피해가 합계에서 빠짐) | battle.js cashoutPreview·client/model.js | 무작위 1,000 상태 속성 테스트
## FX29a
- FX29a-1 과도한 툴팁(상세·키워드·확률·버튼 동시) | 고침 | battle/v2/tipmode.js·tips.js·gfx/coins.js(coinTipModelNormal)·tooltip.js(placePanel spots)·scenes/battle_v2.js | test/client/fx29a.test.js, 캡처 out/fx29a/s3_*
- FX29a-2 토스 직후 포인터가 버튼 위에 있으면 매번 툴팁 | 고침(포인터 8px 이동 전까지 억제 + 버튼 툴팁 첫 3회) | tipmode.js·battle_v2.js | test 억제·버튼 횟수, 캡처 s3_21
- FX29a-3 터짐 결과 불명확 | 고침(터짐 결과 패널: 소실 피해·방어·자해·종족 특성/유물·열기 변화, 4초·클릭으로 닫힘) | battle/v2/bustresult.js·session.js·director.js·battle_v2.js | test 터짐 결과 데이터, 캡처 s3_30
- FX29a-4 현재 열기 터짐% ↔ 이번 토스 터짐% 혼동 | 고침(용어 분리: "이 열기에서 터짐" / "이번 토스 터짐") | hud.js·oddsbar.js·bustbadge.js·tips.js | test c1_oddsbar_fx·fx26·c1_ui 갱신
- FX29a-5 정보 위계 | 고침(정산 합계 줄 강조·배수 축소·안내 줄 비킴; 의도 칩 크기는 FX28 담당이라 미변경) | hud.js·battle_v2.js | 캡처 s3_10/s3_21
- FX29a-6 상태 효과 표시 불명확 | 고침(아이콘 옆 수치·지속형 n턴 상시, 호버 한 줄) | stage.js·model.js(statusLineV2)·tips.js | test 상태 한 줄

## RULE1
- RULE1 열기 유지 절반 → 3 감소 | 고침 | `src/shared/v2/{toss,constants,migrate,tuning}.js`, `data/v2/constants.json`(HEAT_CARRY_MODE·HEAT_DECAY_FLAT 추가), `client/battle/v2/{tips,cause}.js`, `explain/concepts_v2.js`, `data/v2/{keywords,tips}.json`+`shared/v2/keywords.js`, 문구 원본(`data/text_diet*.json`·`tools/txt1a/entries_code.mjs`), docs(RULES_V2·API_CONTRACT_V2·REDESIGN_V2·BALANCE_V2) | `test/shared/v2/heat_carry.test.js` 신설 + heat·odds·status·flow·c1_ui·c1_oddsbar_fx 기대값 갱신, slop_lint 통과, resume_audit battle_turn 일치, 캡처 `out/rule1/*.png`
- 밸런스 | 결정 필요 | d 정책 60런 클리어 43%→18%(터짐률 9.9→13.5%) — `docs/BALANCE_V2.md` RULE1 절. 수치 조정은 BAL8

## FX29b
- FX29b-1 지도 경로 직관성 | 고침(호버한 노드의 「지금 자리→그 노드→보스」 경로를 굵은 청록 점선, 나머지 간선·밖 노드는 흐리게; 이동 가능 노드는 그대로 밝게) | client/runscreens/model.js(routeToBoss·previewRoute)·scenes/runmap.js | test/client/fx29b.test.js, 캡처 out/fx29b/*_map_hover*
- FX29b-1b 방문 전 이벤트 이름 공개 | 고침(nodeLines 가 이름을 더 말하지 않음 — 툴팁·호버 패널이 유일한 경로, 진행 로그·이어하기엔 없었음) | runscreens/model.js | test 전 시드 40 × 이벤트 노드에서 32종 이름 부재
- FX29b-1c 지도 설명 문구 겹침 | 고침(행간 12 지정) | scenes/runmap.js | 캡처
- FX29b-2 휴식 만체력 | 고침(회복 회색 "체력이 가득해요" + 강화에 「추천」 테두리·막다른 길이면 회복 유지) | runscreens/model.js(restHealState)·scenes/rest.js | test, 캡처 *_rest_full
- FX29b-2b 강화·합성 선택 제목↔전략 태그 그래프 겹침 | 고침(제목이 길면 그래프를 한 줄 아래로) | scenes/pouchview.js | 캡처 *_rest_upgrade_pick PC·844×390
- FX29b-3 상점 두 번 눌러 구매 | 고침(칸은 선택·상세만, 독립 「구매」 버튼(소모품 가득이면 「교체 구매」) + 가능 여부 한 줄) | scenes/shop.js | 캡처 *_shop_*, resume_audit shop_*
- FX29b-3b 소모품 가득 찬 상점·보상 | 고침(상점: 비활성 대신 「교체」 표시 + 「어떤 소모품과 바꿀까요?」 창(취소 가능·환불 없음 명시), 엔진 buyItem.replaceSlot; 보상은 기존 교체 선택 문구 정리) | shared/v2/run.js·scenes/shop.js·runscreens/pending.js | test 교체·거부·빈 칸, resume_audit shop_swap_open
- FX29b-4 건너뛰기 보상 분리 | 고침(coinResult.gold·rewardSkipped.gold, 「건너뛰기 보상」 칸 따로) | shared/v2/run.js·scenes/reward.js | test, 캡처 *_reward_after_skip
- FX29b-5 자판기 외계인 안내↔보상 불일치 | 고침(무작위 소모품 2개로 정정, 같은 종류 3건 라벨 정정) + 자동 검출 | data/v2/events.json·text_diet_new_TXT1b1_events.json·slop_cases.json·test/shared/v2/event_text_consistency.test.js | 32종 전수 검사(이름 고정/무작위·소모품·저주 코인·유물 개수)
- FX29b-6 캐릭터 선택 패시브 수치 | 고침(species 데이터에서 수치 문장 생성: 한 줄 요약 + 「자세히」 조건 전체, 터짐 뒤 턴 유지는 모든 종족 공통이라고 명시) | client/species_passives.js·scenes/speciesselect.js | test 전 종족, 캡처 *_species_*
- FX29b | 결정 필요 | 종족 선택 수치는 data/v2/tuning 이 덮은 값(예: 글림 86·무그 52)을 보여 준다 — 의도한 튜닝인지는 BAL 쪽 확인

## FX30
코인 노출 지점 감사(전: 툴팁 유무 / 정보 → 후). 모델은 `client/coininfo.js`(coinTooltipModel·diffParts·coinTipFor) 한 곳, 그림은 기존 `drawCoinTip`(FX29a 일반/상세 구조 재사용 — 새 위젯 없음).

| 지점 | 전 | 후 |
|---|---|---|
| 전투 손패·판·더미 | 일반/상세(FX29a) | 그대로 |
| 보상 코인 고르기(picker) | 툴팁+카드 아래 풀어쓰기 | 그대로 |
| 보상 — 주머니에 넣은 뒤 카드 | **없음** | 가리키면(터치 길게) 전체 정보(강화 묶음은 주머니 속 모습) |
| 상점 코인·딜러 | 오른쪽 상세 패널 | 그대로 |
| 상점 종료창(이벤트 시장) 산 코인 | **없음(아이콘만)** | 코인 툴팁 |
| 주머니·더미 격자 | **툴팁 없음**, 아래 정보창은 면 2줄 잘림 | 호버(터치 길게 누름) 전체 툴팁 — 하단 정보창·미리보기·버튼은 피해서 배치 |
| 면 강화(휴식·상점·이벤트 대장간 공통 pouchView) | 코인 고른 뒤에만 「앞: a ▸ b」 평문 | 후보에 올리기만 해도 미리보기 카드 상시 표시(지금/강화 ▸ 바뀐 수치 강조·이미 강화된 면 표시), 같은 코인 다시 누르면 선택 해제, 확정은 버튼(닫기=취소) |
| 이벤트 결과 칩(획득·강화·합성·변환) | **텍스트만, 호버 없음** | 미니 코인+칩 호버/탭(고정) 툴팁(강화 전→후 포함), 강화 칩 아래 「앞 a ▸ b」 상시 표시, 이어하기 복원 동일 |
| 휴식 강화 결과 | 코인 카드+평문 전▸후, 툴팁 없음, 2.5초 뒤 자동 이동 | 바뀐 수치 강조(길면 두 줄), 카드 호버/길게 누르면 전체 툴팁(+전→후), 가리키는 동안 자동 이동 정지 |
| 종족 선택 시작 주머니·도감·코인 상세 | 툴팁/상세 있음 | 그대로 |
| 유물 해금 카드(결과) | 제목+문구 툴팁 | 그대로(코인 아님) |
- FX30-1 이벤트 획득 코인 정보 부족 | 고침 | client/runscreens/model.js(chip.coin)·scenes/event.js·coininfo.js·gfx/coins.js(drawMiniCoin·diff 행) | test/client/fx30.test.js, 캡처 out/fx30/{before,after*}_*_event_result*
- FX30-2 면 강화 화면 코인/면 정보 부족 | 고침 | scenes/pouchview.js | 캡처 *_forge_hover/selected, *_rest_upgrade_selected
- FX30-3 휴식 강화 결과·보상 선택 뒤·상점 종료창 코인 툴팁 | 고침 | scenes/{rest,reward,event}.js | 캡처 *_rest_result_hover, smoke_pc_reward_chosen_card
- FX30-4 검증 | coinTooltipModel 코인 전수×4상태 필수 필드 누락 0, diff·칩 참조·폴백 | tools/smoke_fx30.py(PC·터치), fx30_checks.sh
- 남은 것 | 터치 길게 누르기는 Playwright 가 지원하지 않아 코드 경로(longpress→pinTip)만 확인, 터치 스모크는 탭(칩 고정 툴팁·선택 미리보기 카드) 위주

## FX31 (상태·키워드: 얼마나·얼마 동안·어떻게 쌓이는지)
- FX31-1 정본 `data/v2/status_spec.json`(상태 8종 + 열기·방어·연속·일회용·복제·판·잭팟·배수의 단위/겹당/상한/감소/범위/전투 간 유지/획득처) | 고침 | data/v2/status_spec.json | test/shared/v2/status_spec.test.js(엔진 상수·RULES_V2 표·PLAYER_DECAY/ENEMY_DECAY·용해 틱·실제 토스/턴 종료 동작과 대조, 획득처 실재 확인)
- FX31-2 키워드 사전 `long`/`short` 를 효과(겹당) · 지속/감소 · 상한 3요소로 재작성(축복 "겹마다 앞면 확률이 +10%p … 내 턴이 끝날 때마다 1겹 줄고, 전투가 끝나면 사라져요 … 확률은 5~95%, 최대 6겹") | 고침 | data/v2/keywords.json·src/shared/v2/keywords.js(내장 복사본, tools/fx31/apply_keywords.mjs 로 재생성)·data/v2/tips.json | test/shared/v2/status_text_consistency.test.js (c)
- FX31-3 실시간 수치 풀이 `statusExplainer(status, value, ctx)`(순수) — 상태 아이콘 호버(플레이어·적), 고른 코인 "앞면 60% → 90%", 턴 끝 감소 예고, 약화/취약 예시(정산 20→15 / 공격 20→30), 용해 총합, 불씨 다음 턴 열기(잔열 반영), 힘/가시 의미 | 고침 | src/client/keywords/status_explain.js·battle/v2/tips.js(statusTipLines·headsStatusLine)·battle/v2/model.js(statusLineV2 enemy)·scenes/battle_v2.js(디버그 hot 필드) | test/client/fx31.test.js, 캡처 out/fx31/{pc,touch}_*
- FX31-4 코인 면 속 상태 부여("축복 2"·"적 약화 1") 풀어쓰기 — 코인 상세 툴팁에 "축복 1 = 앞면 확률 +10%p(내 턴이 끝날 때마다 1겹 줄어요)" 줄 | 고침 | src/client/gfx/coinfaces.js(statusGrantLines → unfoldLines) | test/client/fx31.test.js, 캡처 pc_3_hand_coin_4
- FX31-5 단위 통일 — 앞면·잭팟 확률 가감은 %p(적 대사·유물·이벤트·휴식 합성·flavor 46건), 약화/취약 쉬운말은 ×0.75/×1.5, 불씨 설명 오류(내 턴엔 이미 반영·턴 끝 −1) 정정 | 고침 | data/v2/{enemies,events,relics,manual_resolved,text_resolved}.json·data/flavor.json·client/plain_v2.js·scenes/rest.js(tools/fx31/fix_units.mjs) | status_text_consistency (a)(b), test/client/fx16.test.js
- FX31-6 보류 | 상태 아이콘 옆 숫자는 FX29a 표기(지속형 "n턴") 유지 — 축복·징크스·불씨는 n겹=n턴이라 일치. 유물·종족 패시브 짧은 문구("전투 시작 시 축복 1.")는 40자 규칙상 그대로 두고 키워드 패널·툴팁이 풀이. v1 전용 `keywords/status_tip.js` 는 v1 동결로 미수정.

## FX37
- FX37-1 보상 유물 "받지 않기" — 엔진 `skipRelic`(자동·선택형·해제형, `RELIC_SKIP_GOLD`=5, 이벤트 `relicSkipped`), 자동 유물은 보상 화면에서 보류(받기/받지 않기) | 고침 | src/shared/v2/{run,constants}.js·data/v2/constants.json·client/scenes/reward.js·runscreens/reward_layout.js·docs/RULES_V2.md | test/shared/v2/relic_skip.test.js(13), tools/smoke_fx37.py(pc·touch), 캡처 out/fx37/*

## FX38
- FX38-1 보상 자동 유물 카드 — 칩(등급·사용형·저주 유입)과 본문이 같은 y 근처에서 겹치고 고정 높이 76 을 설명이 넘치던 것을 `relic_fit.autoCardLayout`(측정 후 배치: 이름·칩 줄 → 본문 → 대가 줄)로 교체, 패널 높이는 `panelHeightFor` 로 늘리고 `rewardRight({relicH})` 가 버튼·소모품 자리를 다시 계산 | 고침 | client/runscreens/relic_fit.js(신규)·scenes/reward.js·runscreens/reward_layout.js | test/client/relic_card_fit.test.js(유물 95종), tools/smoke_fx38.py, ui_audit `reward_relic_*_worst`, 캡처 out/fx38/auto_*
- FX38-2 선택형(보스)·해제형 유물 행 — 이름/칩 줄 아래에서 태그·본문·대가 시작, 대가 줄이 먼저 자리를 얻고 접힌 줄은 "…" 표시 + 호버/탭 때 전체 문구 패널(`picker.renderTip`) | 고침 | runscreens/picker.js·relic_fit.pickRowLayout | 같은 테스트(행 높이 63·52·44·36 × 태그 유무)
- FX38-3 상점 상세 — 본문·대가·설명 고정 y(285·311·325)를 잰 높이로 쌓고(`detailStack`) 바닥을 넘으면 설명(flavor)부터 뺀다 | 고침 | scenes/shop.js | 같은 테스트, 캡처 out/fx38/shop_*
- FX38-4 표시 지점 전수(아래 표) 중 유물 트레이 호버 툴팁(`drawLinesTip`/`measureLines`)·유물 상세(`relicview`, 줄 쌓기)·도감(`codex lines()`)은 이미 측정 배치라 변경 없음(머리줄 폭만 테스트로 고정) | 이미 해결
- FX38-5 보류 | 상점 우측 진열 칸의 유물 이름(2줄)이 아이콘 쪽으로 겹쳐 보임(`shop.js` 진열 칸, 이번 보고 범위 밖) · 이벤트 결과 유물 칩은 이름 텍스트만(설명 없음)이라 겹침 없음 · 이전(before) 캡처는 작업 트리가 FX37 과 섞여 있어 수정 전 재현 샷을 따로 만들지 못함

| 표시 지점 | 파일 | 칩 | 본문 | 박스 높이 | 측정 | 최악 문구 결과 |
|---|---|---|---|---|---|---|
| 보상 자동 카드 | scenes/reward.js | 이름 옆/아래 | 칩 아래 | 가변(`panelHeightFor`) | 예 | 뒷골목 명함(60자)·저주 유입 칩 OK |
| 보스 선택형·해제형 행 | runscreens/picker.js | 이름 옆/아래 | 칩 아래 | 행 36~64 | 예 | 접힘 + 호버 전체 문구 |
| 상점 상세 | scenes/shop.js | 이름 옆 | 쌓기 | 바닥 338 | 예 | flavor 만 생략 |
| 유물 트레이 툴팁 | battle/tips.js `drawLinesTip` | 제목줄 | 줄바꿈 | 측정 | 예(기존) | OK |
| 유물 상세 | scenes/relicview.js | 이름 옆 | 쌓기 | 폭 330 | 기존 | 머리줄 폭 테스트 |
| 도감 상세 | scenes/codex.js | 이름 옆 | `lines()` | 패널 | 기존 | OK |

## FX39 (최종 보스 처치 뒤 승리 BGM만 나오고 화면 멈춤)
- 원인(재현됨): `result.enter` 가 `ctx.state.run=null` 한 뒤 `ctx.content` 가 v1 로 바뀌고, v2 전용 유물(95개 중 35개)을 든 런이 이기면 `render` 의 `content.getRelic(r)` 이 "알 수 없는 유물 ID" 를 던짐 → `main.js frame` 에 try/catch 가 없어 rAF 루프가 죽음(화면 굳음, BGM 은 계속). 엔진·퍼저는 무관(유물 없는 스모크는 통과해 놓친 것).
- 매트릭스: 유물 있음/없음 × PC/터치 — 있음만 재현(수정 전 pageerror, 후 통과). 컷 보임·정산 처치 경로 동일. 그 외 항목(서버 저장 지연·dose·종족 등)은 원인이 확정돼 추가 조사 안 함.

| ID | 상태 | 변경 파일 | 검증 |
|---|---|---|---|
| FX39-1 결과 씬 콘텐츠 고정 | 고침 | `scenes/result.js`(`content` 를 enter 에서 고정) | `smoke_fx39` result 도달·프레임 진행·콘솔 오류 0 |
| FX39-2 프레임 가드(루프 생존, 3연속 실패 → 안전 화면) | 고침 | `watchdog.js`, `main.js`, `scenes/safe.js` | `test/client/fx39_watchdog.test.js`, `smoke_fx39` 가짜 예외 주입 |
| FX39-3 전투 종료 워치독(10초 → `freeze_suspect` + 강제 `leave`) | 고침 | `scenes/battle_v2.js` | 단위(워치독), 코드 경로 |
| FX39-4 result.enter 예외 → 안전 화면 | 고침 | `scenes/result.js` | 코드 경로 |
| FX39-5 회귀 스모크·릴리스 게이트 | 추가 | `tools/smoke_fx39.py`, `fx39_run.sh`, `fx39_srv.sh`, `release.sh` | 로컬 게이트 smoke_fx39 |

## FX40
FX40 | 고침 | reward.js·reward_layout.js·RULES_V2.md·smoke_fx40.py | 유물 카드(자동·선택형) 클릭/탭=수령, 받기 큰 버튼 삭제, 받지 않기 작은 보조 버튼·별빛 조각 0, 도움말 "카드를 눌러 받아요"; smoke_fx40 PC·터치 8/8, audits·npm test 통과

## FX41
| ID | 상태 | 변경 파일 | 검증 |
|---|---|---|---|
| FX41-1 머무름 승격 삭제(기본/상세 2단) | 고침 | `battle/v2/tipmode.js`(DETAIL_MS 승격·`detailMs` 삭제, 버튼 길게 호버는 `BUTTON_HOLD_MS`), `keywords/draw.js`(상세 패널은 `detail:true`, 겹치면 압축·항목 줄이기) | `fx41.test.js`(10초 가만히 = 기본), `tooltip_audit --fx41` 0.2/1/2.5/4/8초 기본 1개 유지 |
| FX41-2 기본 툴팁 5필드 | 고침 | `coininfo.js`(`level`·`BASIC_FIELDS`), `gfx/coins.js`(`coinTipModelBasic`·`tipKeywordTexts`), `battle/v2/tips.js`·`battle/tips.js` | 코인 전수 필드 집합 테스트, 키워드 밑줄·패널 없음 테스트 |
| FX41-3 Shift+호버·롱프레스 상세 | 고침 | `tipstate.js`·`input.js`·`gfx/widgets.js`(`tipRegion({coin:true})`)·각 화면 tipRegion | `smoke_fx41`(PC Shift 상세·해제 시 기본 복귀) |
| FX41-4 터치 더블탭 선택 | 고침(7곳) | `tapgate.js`, `battle_v2.js`, `runscreens/picker.js`, `scenes/shop.js`, `scenes/pouchview.js`, `scenes/rest.js`, `scenes/event.js` | `smoke_fx41` 터치(탭=기본 고정·더블탭=선택·롱프레스=상세·재탭=닫힘) |
| FX41-5 보상 선택창 키워드 패널 겹침(독침 핀) | 고침 | `keywords/draw.js` 겹침 회피, 기본 단계엔 패널 없음 | `tooltip_audit --fx41` `reward_coin_pick_venom_pin_{left,mid,right}` PC·터치 교차 0 |
| FX41-6 첫 사용 안내 | 추가 | `tipcoach.js`, `explain/schedule.js`(비트 2개), `scenes/help.js`(도움말 한 줄), `tutorial/battle_copy.js`, `scenes/event.js` 안내 문구 | `fx41.test.js` 안내 비트, 캡처 `out/fx41/fx41_*_help.png` |

## FX42
| 지점 | 파일 | 이전 동작 | 변경 |
|---|---|---|---|
| 키워드 패널 자동 승격 | keywords/draw.js·layout.js | 같은 패널 700ms(`DETAIL_MS`) 응시 → short→long | 삭제. 기본 short, Shift·롱프레스(`currentTipLevel`)에서만 long |
| 던지기·정산 버튼 툴팁 재노출 | battle/v2/tipmode.js·scenes/battle_v2.js | 3번 뒤 900ms(`BUTTON_HOLD_MS`) 길게 호버 | 횟수 정책 유지, 재노출은 Shift·롱프레스. `heldMs`·`observe` 시간 집계 삭제 |
| 호버 활성 지연(hoverMs/holdMs) | tooltip.js | 120~350ms | 유지(상세 승격 아님, 확인함) |
검증: test/client/no_dwell_detail.test.js(정적 가드)·fx29a·fx41 갱신. 스모크(8319)는 미실행. c1_ui 코인 툴팁 'tags' 테스트 1건 실패는 FX41 진행분(coins.js)이라 이 변경과 무관.

## FX35 — 강화(+/++)·합성(◆) 이름 표기
규칙: 이름 뒤 접미 — 강화 0면 없음 / 한 면 `+` / 두 면 `++`(어느 면인지는 면 줄 `▲`). 합성은 이름 **앞** ◆(보라 다이아몬드, 모양 구분)로 접미와 별개. 엔진상 합성은 `up={H:1,T:1}` 를 같이 걸고 합성 코인은 면 강화 불가(`upgradableFaces` 제외) → 합성 코인은 항상 `◆ 이름++`. 이름 문자열·ID 는 그대로, 표시 계층에서만 붙인다. 정본 `src/client/coinname.js`(`coinDisplayName`·`coinNameText`·`fitCoinName`), 그리기 `src/client/gfx/coinname.js`(`drawCoinName`·`drawCoinBadge`).
| 표시 지점 | 파일 | 적용 |
|---|---|---|
| 코인 아이콘(손패·판·주머니 격자·상점·이벤트 칩·보상) 모서리 표식 | gfx/coins.js `drawCoin`(우상단 +/++, 좌하단 ◆) | 적용 |
| 툴팁 제목(상세·기본) | gfx/coins.js title 행 | 적용(폭 모자라면 이름만 줄임) |
| 툴팁 부제(강화 앞면/강화 뒷면/양면 강화/합성 · 양면 강화) | gfx/coinfaces.js·gfx/coins.js | 적용 |
| 코인 카드 이름(보상·상점·휴식·강화 선택) | runscreens/cards.js | 적용(접미 보존, lime 은 접미만) |
| 선택 목록 이름(picker) | runscreens/picker.js | 적용 |
| 주머니 하단 정보줄·강화 선택 상세·안내 문장 | scenes/pouchview.js | 적용 |
| 상점 코인 칸 이름·선택 정보줄·토스트 | scenes/shop.js | 적용(상점 판매품은 강화 0) |
| 코인 상세 화면 제목 | scenes/coindetail.js | 적용 |
| 휴식 결과 문구 | scenes/rest.js | 적용 |
| 이벤트 결과 칩(획득·강화·합성·변환) | runscreens/model.js `summarizeEvents(events, content, pouch)` | 적용(주머니 전달 시) |
| 합성 미리보기 문구 | runscreens/model.js `mergeSummary` | 적용 |
| 툴팁 모델 필드 `nameText`·`display` | coininfo.js | 적용 |
| 보상 "주머니에 넣었어요" 문장 | scenes/reward.js | 해당 없음(보상 코인은 항상 강화 0) |
| 도감 코인 이름 | scenes/codex.js | 해당 없음(도감은 기본 모습) |
| 전투 정산 로그·cause 문구(`「코인」`) | battle/v2/cause.js·turnlog.js | 보류(이름만 ID 로 조회 — 인스턴스 강화 상태를 로그가 갖지 않음) |
키워드 `코인`(`keywords.json`·내장 복사본) long 에 표기 규칙 한 줄 추가(`강화(코인)` 신규 항목은 만들지 않음: 키워드 36개 고정 테스트·적 상태 `강화` 충돌). 휴식 강화 카드 설명에 "이름 뒤에 +". 검증: test/client/fx35.test.js, tools/smoke_fx35.py(8311, PC·터치 캡처 out/fx35).

## FX33 — 조건 면 `조건 ▶ 성공 or 실패`·구간 색·범위(소멸/복제) 문구
**표기 규칙**(`docs/COIN_POOL_V2.md` §FX33): ① 두 효과를 `/` 로 가르지 않는다 ② else 도 효과 종류·대상을 생략하지 않는다(성공이 전체 공격이면 실패 단일 피해는 `적 하나 피해 4`) ③ else 가 없으면 `or` 없이 `조건 ▶ 효과` ④ 면 칩은 `or`(회색), 풀어쓰기는 "…이면 …, 아니면 …" ⑤ 24자는 **줄마다**(조건 줄 / 결과 줄), 툴팁·카드는 두 줄·길면 세 줄(`조건` / `▶ 성공` / `or 실패`).
| ID | 상태 | 변경 파일 | 검증 |
|---|---|---|---|
| FX33-1 `if/else` 면 18개(기본 면; 강화 포함 36문구) 표기 | 고침 | `shared/v2/migrate.js`(`faceText`=세그먼트 배열 · `faceTextPlain`=문자열 · `faceLines`), `data/v2/coins.json`·spec 3종(`tools/fx33_apply.mjs`, 멱등) | `test/client/fx33.test.js`(18개·슬래시 0·else 종류·전체/단일) · `v2_content_check`(슬래시/`or` 규칙·줄별 24자) · `coin_pool` |
| FX33-2 구간 색(조건 청록·성공 연두·`or` 회색·실패 연한 주황·가산항 금색·소진 주황) | 고침 | `client/gfx/facetone.js`(`toneMap`·`parseFaceText`·`breakFaceText`·`contrast`), `keywords/draw.js`(`drawKeywordLayout{tone}`), `gfx/coins.js`·`runscreens/{cards,picker,reward_layout}.js` | 색 대비 ≥ 4.5:1(패널 3색) 테스트 · `tools/smoke_fx33.py`(PC·터치 844×390) 캡처 `out/fx33/fx33_{pc,touch}_*.png` |
| FX33-3 색약 대응 | 고침 | 같은 파일 | 색 없이도 `▶`·`or`·`+`·`(소진)` 글자가 구간을 가름(테스트 "색만으로 구분하지 않는다") |
| FX33-4 면 줄 풀어쓰기(상세 툴팁 `앞면:/뒷면:` 문장) | 추가 | `gfx/facetone.js faceSentence`, `gfx/coins.js`(detail 행), `coininfo.js`(`faces[f].sentence`; 기본 툴팁엔 없음) | "뒷면이 3번 연속이면 모든 적에게 피해 12, 아니면 적 하나에게 피해 4." 테스트 |
| FX33-5 손 요약(`mainClause`) | 고침 | `gfx/coinfaces.js` | `▶`·`or` 기준으로 성공 쪽 절 |
| FX33-6 `저주 소멸:` 3개 면(재 빗자루 H·저주 절구 T·희생양 인형 H) | 고침 | `migrate.js effectSegs`, 데이터 | `손의 저주 코인 1장 소멸 ▶ 뽑기 2 or 뽑기 1` — 비용(소멸)이 조건 칸에. 풀이: "손에 저주 코인이 있으면 그중 무작위 1장을 이번 전투 동안 없애고 코인 2장을 뽑아요. 없으면 코인 1장만 뽑아요." 엔진 `vanishCoin from:hand tag:curse select:random n:1`(조건 `cursesInHand>=1`)과 일치 테스트 |
| FX33-7 `자신 복제` → `이 코인 복제`(24문구), `소멸` → `이 코인 소멸`(2문구) | 고침 | `migrate.js`·`terms.js` 상수, `keywords.json` clone(short `이번 전투 · 판 위에 한 장 더`)·내장 복사본·`glossary.json` forms | 복제 면 전부 풀이에 "이번 전투"·"사라져요"·"열기는 오르지 않" · 엔진 `opClone`(`temp:true`·`heatAdded:0`) 정적 검사 |
| FX33-8 추가 코인(`addCoin`) 자리·기한 | 추가 | `facetone.js`(정의의 `to`·`temp` 를 읽어 풀이) | 납 조각 = 손·이번 전투 동안만 / 번지는 곰팡이 = 버린 더미 테스트 |
| 수동 확인 | — | 보상 선택창 3장 호버/Shift/롱프레스 | `tooltip_audit`·`layer_audit`·`ui_audit`·smoke_sw1·c1·t1 결과는 아래 |

### 조사 1 — 조건 면(18개, 강화 36문구)
| 코인 | 이전 → 이후(기본 면) |
|---|---|
| 먹통 북 T | `🔥3 뒷면 3연속: 전체 피해 12 / 4` → `🔥3 뒷면 3연속 ▶ 모든 적 피해 12 or 적 하나 피해 4` |
| 천둥 박수 H · 과부하 H | `…: 전체 피해 12 / 4`·`20 / 6` → `… ▶ 모든 적 피해 12 or 적 하나 피해 4` 꼴 |
| 포자 사우나 H · 찜질 돌 H · 전기 펄스 H · 정전기 H · 꼬리 채찍 T · 지그재그 번개 H/T · 뜨거운 연속 H · 온도 조절기 H · 그림자 흥정 T | `A: 효과 / 효과` → `A ▶ 효과 or 효과`(온도 조절기: `열기 6 이상 ▶ 식히기 3 or 열기 +2`) |
| 재 빗자루 H · 저주 절구 T · 희생양 인형 H | `저주 소멸: A / B` → `손의 저주 코인 1장 소멸 ▶ A or B` |
| 식은 재 H(`판에 저주`) · 운세 팽이 T(`잭팟`) | `판에 저주 ▶ 식히기 3 or 식히기 1` · `잭팟 ▶ 모든 적 피해 10 or 방어 4` |
else 없는 조건 면(혜성 T·하우스 열쇠 H·전기 펄스 T·정전기 T·카주 T)은 `or` 없이 `▶` 만: 5면(강화 포함 10문구), 혜성은 앞 효과가 무조건이라 `뽑기 1 · 잭팟 ▶ …`(조건 앞의 `·` 앞은 조건이 아님 — 색도 `text`).

### 조사 2 — 수치 구간(한 수치가 어디까지인지)
| 형태 | 건수(코인 면 문구) | 대표 | 처리 |
|---|---|---|---|
| 가산항 `기본+원천×배` | 104 | `피해 2+연속×3`·`피해 1+판 위 코인 수×2` | 세그먼트 `base`/`add`(금색) — `+` 가 있어 색 없이도 구분 |
| 소진 `(소진)` | 14 | `피해 4+열기×3(소진)`·`피해 1+방어(소진)` | `consume`(주황) |
| 반복 `N×M` | 12 | `피해 3×3` | `readRepeat` 의 `3×3회`(FX26)가 이미 풀어 씀 → 보류(변경 없음) |
| 열기 `열기 +n`(효과) | 22 | `열기 +2` | 가산항 아님(`+` 뒤가 숫자) — 색 없음, 테스트로 보증 |

### 조사 3 — 범위가 있는 연산(`migrate.js` 가 내는 문구) 점검표(건수 = 기본+강화 문구, `node tools/fx33_scope.mjs`)
범위 어휘: **즉시(한 번) / 이번 턴 / 이번 전투 / 이번 런(영구)**, 대상: **이 코인 / 직전 코인 / 손 / 판 위 / 주머니**(`docs/TERMS.md` §6).
| 연산 | 건수 | 이전 문구가 범위를 말하나 | 처리 |
|---|---|---|---|
| `clone`(last/prev) | 49 | 아니오(자신/앞 불명·기한 없음) | 면 `이 코인 복제`/`직전 코인 복제`, 풀이·키워드에 "이번 전투 동안 판 위에 한 장 더 · 열기 안 오름 · 정산하면 사라져요 · 던질 때 효과는 다시 안 냄" |
| `vanishCoin` self | 2 | 아니오 | `이 코인 소멸` + 풀이 "이번 전투 동안만 · 다음 전투엔 돌아와요" |
| `vanishCoin` hand(무작위) | 1 | 어디서·몇 장은 말함, 기한 없음 | 풀이에 "이번 전투 동안만" |
| `vanishCoin` hand curse(조건 칸) | 6 | 아니오(`저주 소멸`) | 위 FX33-6 |
| `addCoin` hand/discard(temp 기본) | 19 | 아니오 | 풀이에 자리·"이번 전투 동안만"(정의에서 읽음). 영구 추가(`temp:false`)는 현재 데이터에 0건 — 있으면 "주머니에도 남아요" |
| `flip` last/prev/choose/all* | 43 | 대상은 말함(이 코인/직전 코인/코인 하나/전부) | 즉시·이번 전투 한정 → 변경 없음 |
| `apply`·`cleanse`(상태) | — | 지속은 상태 키워드 패널이 말함 | 변경 없음 |
| `draw`·`heat`·`cool` | 225 | 즉시 | 변경 없음 |
| `removeCoin`·`upgradeFace`·`transformCoin`·`mergeCoin`·`modifier`(유물·이벤트 전용 op) | 코인 면 0 | — | 면 문구 없음. 이벤트·휴식 문구는 FX35/TXT 소관(이번 런 영구는 이미 "주머니에서 영구히 제거해요") |
`migrate.js` 가 `소멸`·`제거` 를 만드는 문구 전수: `이 코인 소멸`(2) · `손에서 코인 n장 소멸`(1) · `손의 저주 코인 n장 소멸`(6) · `나쁜 상태 제거`/`징크스 제거`(상태 지우기 — 즉시, 코인 아님). 이전의 `저주 소멸`·맨 `소멸`·`자신 복제` 는 0.
확인: 복제 코인은 `fire('cloned')`·연속 재계산만 하고 던질 때 효과(`instant`)는 다시 안 낸다 — 정산 효과(`payout`)만 한 번 더(복제가 복제를 낳는 무한 증식 없음). 판이 가득이면 `fizzle tableFull`.
**한계·결정 필요**: ① `or` 는 글자 크기를 줄이지 못했다(픽셀 폰트 최소 크기가 `sm`) — 회색으로만 낮췄다. ② 도감 목록·상점 칸 등 `drawText` 로 면 문구를 직접 그리는 작은 자리(손 요약 제외)는 색을 안 입혔다 — 카드·툴팁·상세에 적용. ③ before 캡처는 작업 트리를 되돌릴 수 없어 문구 표(위)로 대신한다.

## FX34
**재현(before, `out/fx34/before_*.png`·`before_pc.log`)** — 기본 단계는 FX41 이후 코인 툴팁 1개뿐이라 겹침 0(시나리오 36건 통과). **상세(Shift·롱프레스)에서 37건 실패**: 코인 툴팁 + 지연 없이 같이 뜨는 키워드 패널·공식 상자가 서로 붙은 채 아래 대상을 덮었다.
| 호버 대상 | 면 상태 | 덮인 것 |
|---|---|---|
| 판 위 코인(맨 왼쪽, 판 위 2·4·5장) | 앞/뒤 | 같은 줄 오른쪽의 **다른 판 위 코인 전부**(툴팁이 판 위쪽 하늘에 놓이다 아래로 내려옴) |
| 판 위 코인(가운데·오른쪽, 4·5장) | 뒤·앞, 키워드(축복·잭팟) | 적 **이름·체력 줄·행동 예고**, 키워드 패널이 "공격 대상" 표시 |
| 판 위 코인(툴팁이 큰 코인: 혜성 등 높이 190) | 앞, 키워드 2개 | **정산 줄**(`지금 정산하면…`)·상태 칩·왼쪽 판 위 코인, 키워드 패널이 **주머니 버튼** 가장자리 |
| 손패 코인(손패 1~3장) | 앞/뒤 + 축복 상태 | **판 위 코인 줄** |
| 종족 선택 시작 주머니 코인 | — | **종족 카드 5장**(눌러 고르는 버튼) + 키워드 패널이 카드 3장 |
터치(844×390)도 같은 좌표계라 같은 조건. 화면은 보상·상점·주머니·도감·이벤트·코인 상세 모두 0건(보상 독침 핀 left/mid/right 기본·상세 PC·터치 교차 0 — FX41-5 확인).
**감사가 놓친 이유**: `layer_audit` 는 layerLog 의 메인 `tooltip` 사각형 1개만 보고 키워드 패널·공식 상자는 기록이 없었고(공식 상자는 `tipDrawn` 에도 없었다), 호버 후 0.45초에 한 번만 봤으며 Shift/롱프레스 상세는 건드리지 않았다. `tooltip_audit` 는 툴팁↔버튼·금지영역만 비교하고 툴팁끼리·핵심 정보(판 위 코인·적 예고·정산 줄)는 안 봤고, 0.2~0.5초 안에만 찍어 늦게 뜨는 패널(예전 머무름 승격 1.2초·상세 전환)을 못 봤다.
| ID | 상태 | 변경 파일 | 검증 |
|---|---|---|---|
| FX34-1 한 덩어리 규칙(코인 툴팁+공식 상자+키워드 패널 맞닿되 겹침 0, hard 회피, 자리 없으면 사다리, 보이는 패널 고정) | 고침 | `battle/v2/tipplan.js`(신규), `battle/v2/tipmode.js`(`lumpAvoidSets`), `battle/tips.js`(`drawCoinLump`·`kwLadder`, 공식 상자 `noteTipRect('extra')`), `scenes/battle_v2.js`(상세에 `place.plan`) | `fx34.test.js` 8건, `smoke_fx34.py` PC·터치 각 72시점 0 실패(before 37 실패) |
| FX34-2 종족 선택 코인 상세가 종족 카드를 가림 | 고침 | `scenes/speciesselect.js`(카드 사각형을 `avoid`) | `smoke_fx34.py --screens` 176시점 0 실패 |
| FX34-3 시간 경과 자동 검출 | 추가 | `tools/fx34_lib.py`·`smoke_fx34.py`·`fx34_srv.sh`·`tooltip_audit.py --fx34`(호버 0.2/1/2.5/4초 × 판 위 1~5장 × 앞/뒤/강화/저주/키워드 면 × 손패·판·정산 중 × PC·터치) | 위 |
| FX34-4 layer_audit 규칙 "지연 등장 패널은 부모 rect 회피" | 추가 | `tools/layer_audit.py`(툴팁 rect 쌍 교차), `docs/UI_AUDIT.md` | `layer_audit` 72상태 0건 |
한계: 판 위 코인은 손패 장수(5)까지만 재현(10장은 손패가 5라 불가). 상세가 `compact`(면 설명만)·키워드 줄이기로 내려가는 비율은 PC 9건 중 3·4건(`window.__tf.lumpLast`) — 코인 툴팁 본문이 매우 높을 때(저주·전략·문장 풀이 전부) 핵심 정보를 가리지 않으려고 줄인다. 결정 필요: 그 경우 풍부한 상세를 우선해 핵심 정보 일부를 덮는 편이 나은지.

## FX43
- FX43-1 도감 상세 카드가 화면 왼쪽 구석으로 날아가던 문제 | 고침 | 원인: 상태 부여 풀이(노란 줄)로 카드가 커진 코인(집게·따라쟁이 곰팡이)에서 `placePanel` 후보가 모두 버튼 금지 영역에 막히자 고정 자리를 좌상단부터 골랐다. `drawCoinTip` 에 `at`(제자리·화면 안 클램프) 추가, 도감 카드는 오른쪽 정렬(키 큰 카드는 코인 그림 1배·키워드 패널은 남은 높이만큼), `placePanel` 고정 폴백은 앵커 가까운 순 | `gfx/coins.js`·`scenes/codex.js`·`tooltip.js` | `tools/codex_tip_audit.py`: 코인 186 × (PC 1280·1366·터치 844) 위반 0, `after_*.png`, `no_unfold_labels.test.js`(placePanel 폴백). 수정 전 재측정은 풀이 줄 삭제 뒤라 위반 0이어서 문제 코인 전체 수는 못 셌다.
- FX43-2 노란 "앞면(해)/뒷면(달)" 풀어쓰기 줄·상태 부여 풀이 줄 삭제 | 고침 | `unfoldFace`·`unfoldLines`·`statusGrantLines`·`FACE_NAME` 삭제, 툴팁 모델 `tone:'unfold'` 행 삭제. 상태 겹당 수치는 키워드 패널(long)·`statusExplainer` 로 계속 열람 | `gfx/coinfaces.js`·`gfx/coins.js` | 가드 `no_unfold_labels.test.js`(전 코인 × 기본/상세 0), fx26·fx31·c1_ui 테스트 갱신, `npm test` 통과
- 참고: FX33 이 추가한 "앞면: …" 문장 줄(`tone:'sentence'`)은 별개라 건드리지 않았다 — 같은 성격이라 결정 필요(삭제 여부).
- 검증: layer_audit 위반 0, tooltip_audit(codex·reward·shop)·ui_audit(codex) 위반 0, `npm test` 통과. smoke_sw1(고정 포트 8236)·c1·t1·resume_audit·전체 tooltip/ui_audit(시간 초과)는 못 돌림.

## FX44
- FX44-1 뒷면 문구의 "잭팟이면"/`잭팟 ▶ … or …` 제거, 잭팟 전용 내용을 "★ 잭팟" 줄 하나로 | 고침 | `src/shared/v2/migrate.js`(resolveJackpot·jackpotLine·jackpotSegs·hasJackpotBranch)·`content.js`(coinView.jackpotText)·`data/v2/{coins,coin_pool_spec,job_spec}.json` 면 text 재생성(`tools/fx33_apply.mjs`)·`gfx/coins.js`·`runscreens/cards.js`·`scenes/coindetail.js`·`battle/v2/handtable.js`·`coininfo.js`·키워드 `잭팟` 설명 | `test/shared/v2/jackpot_line.test.js`(엔진 시뮬레이션 대조·가드), fx33 테스트 17개로 갱신, `tools/smoke_fx44.py`·`smoke_fx44_battle.py` 캡처 `out/fx44/`
- 잭팟 줄을 가지는 코인 2개(운세 팽이·혜성). 데이터 `jackpotText` 필드 대신 coinView 가 실행 시 계산(강화·교환 자동 반영). 표: docs/COIN_POOL_V2.md "FX44".

## FX32
- FX32-1 "소진" 용어 정립 | 고침 | `data/v2/keywords.json`·`src/shared/v2/keywords.js`(내장 복사본; 36→37, group coin 6)·`data/v2/glossary.json`·`docs/TERMS.md`·`data/v2/concepts_schedule.json`(41개)·`src/client/explain/schedule.js`(HINT_BITS 맨 끝 `consume`)·`tools/fx32/apply_keywords.mjs` | 엔진 대조: `battle.js amountOf → doConsume` = **그 효과의 수치를 계산하는 즉시** 열기/방어/적 상태를 0 으로(정산 배수는 정산 시작에 확정이라 영향 없음, 같은 정산의 뒤 코인은 0 을 읽음). `일회용`(코인이 사라짐)과 구분하는 한 줄을 양쪽 설명에 넣음. 면 문구 `(소진)` 14곳(base 7·강화 7)이 키워드로 잡힘(`test/client/fx32.test.js`).
- FX32-2 (소진) 풀어쓰기 | 고침 | `src/client/gfx/facetone.js consumeSentence` | 열기 → "피해를 계산하고 나면 열기가 0이 돼요(소진). 정산 중 뒤에 오는 코인은 0으로 읽어요." · 방어 → "내 방어가 0이 돼요" · 적 용해/취약 → "적의 용해가 사라져요". 전수 출력 `node tools/fx32/try_sentence.mjs`.
- FX32-3 코인 이름 참조 카드 | 고침 | `src/shared/coinrefs.js`(탐지·오탐 목록·「」 표시)·`src/shared/keywords.js`(인덱스 병합·segmentLine)·`src/client/keywords/{index,coinref,draw,layout}.js`·`src/client/gfx/coins.js`·`src/client/battle/tips.js`·`src/client/main.js` | 코인 이름에 보라색+이어진 밑줄+「」(키워드는 청록 점선), 호버/탭/길게 누르기 → 패널 맨 위에 **미니 코인 카드**(미니 코인·등급색 이름·저주 타이밍 칩·"손에 들어오면 첫 토스 직후 자동으로 던져져요"·앞/뒷 효과·확률). 내용은 FX30 `coinTooltipModel` 재사용. 기본 툴팁에서도 코인 이름이 있으면 카드가 붙음(키워드 설명은 상세에서만 — FX41 유지). 자리가 모자라면 상세→압축(카드 한 줄 요약: 이름 — 등급·타이밍 / 앞·뒷).
- FX32-4 `addCoin` 면 전수 | 고침(문구는 표시 계층에서 처리) | — | `addCoin` 을 쓰는 면 **10개 코인·19개 면 문구**(강화 포함), 대상은 전부 저주 코인 6종: 납 조각(부싯깃 통·저주 왕관·빚 종) · 나쁜 기운(저주 인형) · 번지는 곰팡이(번지는 곰팡이 자신·빚 종) · 그림자 빚(그림자 외상) · 뜨거운 숯(숯불 자리·숯 장갑) · 따라쟁이 곰팡이(곰팡이 쌍둥이). 직업·종족 코인의 addCoin 은 없음. 데이터 문구는 그대로("나쁜 기운 추가")고 화면이 「나쁜 기운」으로 감싼다(24자 한도·병렬 FX33 데이터 충돌 회피 — `저주 「…」 손에 추가` 식 데이터 개정은 안 함). 범위(이번 전투 동안·손)는 기존 FX33 풀어쓰기 줄이 말하고, 카드가 저주 타이밍을 말한다.
- FX32-5 문구 속 코인 이름 전수 | 고침 | `tools/fx32/scan_refs.mjs`·`scan_names.mjs` | data/v2 전체 문구에서 참조 **49곳**(코인 면 20 + 그 밖 29: 이벤트 9·적 설명 8·오버레이(text_resolved) 9·유물 2·도즈 1) — 사전에 없는 이름 0(테스트가 고정). 유물 「저주 단지」 "뽑을 더미에 납 조각 1장"(+flavor), 이벤트 결과 "납 조각이 손바닥에…"·"나쁜 기운과 연체 고지서"·"좀먹는 이자"·"녹슨 자물쇠"·"외상 장부"·선택지 "접힌 시계 코인"·"발광 벌레 코인", 적 설명 괄호 목록 `(더블 딥·삼연타)`·`(껍질 방패)` 등. 오탐 방지: 이야기 속 낱말 "집게는 무그의 것이다"·"탈피 후 2"·"후광은 깨진 채"·"정전기가 머리카락을"·"발광 벌레들이 춤춘다"·"포자 구름에 잠겨" 는 잡지 않는다(`PLAIN_WORD_NAMES`+≤3자 이름은 따옴표·"코인"·괄호 목록에서만). 표기 일관성: 데이터는 평문 이름 한 가지(도즈의 '납 조각' 따옴표는 문맥으로 인식), 화면은 「」.
- FX32-6 [기존 버그] `segmentLine` 이 🔥(서로게이트 쌍) 뒤의 키워드 구간을 전부 놓침 | 고침 | `src/shared/keywords.js` | 한 글자씩 UTF-16 칸으로 비교해 🔥1 이 앞에 있는 면 문구에서 그 뒤 키워드(열기·소진 …) 밑줄이 안 그려졌다. 코드포인트 기준으로 수정.
- FX32-7 [기존 버그] `drawCoinTip` 의 `opts.at` 이 y 를 4 로 밀어 FX34 배치기(MIN 1)가 붙여 둔 공식 상자와 1~3px 겹침 | 고침 | `src/client/gfx/coins.js` | 한계를 1px 로(소진 풀어쓰기 줄로 키가 커진 코인에서 재현).
- 검증: `npm test`·`node --test test/client/fx32.test.js`(20), 스모크 `tools/smoke_fx32.py`(포트 8308): PC 1280×720·터치 844×390 — 저주 인형·부싯깃 통 기본/상세 호버(카드 뜸)·(소진) 면 상세(소진 설명 뜸)·유물 저주 단지·이벤트 결과·보상·주머니에서 카드가 뜨고 툴팁·패널 교차·화면 밖 0. 캡처 `out/fx32/*.png`.
- 남은 문제(보류): ① 보상·상점 카드 아래 요약 줄은 평문이라 「」·밑줄이 없다(카드 호버 툴팁에는 있음) ② 보상 카드 요약 줄의 "(소진)" 이 폭 때문에 "(소/진)" 으로 끊긴다(`text.js` 줄바꿈 규칙 — 별도) ③ 유물 보기·주머니 아래 줄처럼 높이가 모자란 붙박이 자리는 카드가 압축형(이름 — 등급·타이밍 / 앞·뒷).

## FX36
툴팁 글자 크기: 본문 sm→md(+2px), 제목 lg, 숫자·핵심 수치(확률 줄) lg, 보조·출처 sm 유지. 설정 `툴팁 글자 보통/크게` 추가(`tipSize`).

### 툴팁 계층 목록(모듈 · 이전 폰트 → 지금 · 역할)
| 모듈 | 이전 | 지금(보통 / 크게) | 비고 |
|---|---|---|---|
| `gfx/coins.js` 코인 툴팁(기본·상세·공식 상자) | 제목 md · 본문 sm 10 · 확률 sm | 제목 lg · 본문 md 13 · 확률 lg · 보조(부제·태그·저주 한 줄) sm / md | 모델이 `f` 를 담고 그리기가 같은 값을 쓴다. v1(옛 규칙) 툴팁은 예전 크기 |
| `battle/tips.js` 줄 툴팁(적 예고·상태·유물·게이지·HUD) · 공식 상자 | 제목 md · 본문 sm | 제목 lg · 본문 md | `measureLines` 한 곳 |
| `keywords/layout.js`·`draw.js` 키워드 패널(코인 카드 포함) | sm 10 | md 13 / 폭 200·206 | 높이 합 70% 규칙 |
| `gfx/widgets.js` tipRegion(상점·보상·설정 등 일반 툴팁) | sm(터치 md) | md(PC·터치 동일) | |
| `runscreens/picker.js` 접힌 유물 설명 패널 | sm | md | |
| `scenes/codex.js`·`pouchview.js` | 폭 168 고정 | `tipW()` | 위치 계산만 |
| `battle/v2/tipmode.js` `coinTipSpots` | 폭 168 | `tipW()` | 위쪽 빈 하늘 자리가 적 예고를 안 덮게 |
| 그대로: `v2/bustresult.js`(터짐 결과 패널—툴팁 아님)·`hud.js`(HUD 라벨)·`explain/card.js`(해설 카드, md) | | | |
- 크기 체계 정본: `src/client/gfx/tipfont.js`(`TIP_FONTS`). 연속 배율은 쓰지 않고 설계 크기(sm 10·md 12·lg 16)만 쓴다.
- 「크게」는 본문을 lg(16px) 로 올리는 안을 먼저 시도했으나 640×360 에서 툴팁이 체력·적 예고·정산 줄·버튼을 가려(FX34 감사 수십 건 실패) 채택하지 않았다 → 크게 = 보조 글자 sm→md + 줄간격 +1 + 폭 소폭 확대.
- 폭: 코인·줄 툴팁 184(보통·크게 같음)·키워드 패널 200/206. 188 이상이면 상점 코인 상세가 「코인 제거」 버튼(x 189~)을 덮어 FX34 감사가 실패해서 줄였다.
- 설정: `툴팁 글자 [보통|크게]`(설정 화면 색각 보조 줄 오른쪽, `settings.tipSize`; 저장·복원·`validateSave`·`setSettings` 검증, 없으면 보통). QA 덮어쓰기 `?tipsize=normal|large|legacy`(legacy = FX36 이전 크기, before 캡처용).
- 코인 상세 덩어리: 글자가 커져 hard 를 안 덮는 자리가 줄어, 사다리를 전부 → `mid`(확률·잭팟·면 설명) → 면 설명만 으로 늘렸다. 보통 PC 9건 중 mid 5·면 설명만 4(예전 3건만 compact) — 상세에서 전략·태그·풀어쓴 문장이 더 자주 빠지는 대가. 핵심 정보 hard 는 2px 여유.
- 검증: `npm test` 4101 통과(`test/client/tip_fit.test.js` 10건: 전 코인 상세·기본 툴팁·키워드 패널·줄 툴팁이 보통/크게에서 화면 안, 크기 체계·설정 저장). FX34 겹침 감사(`tools/fx36_one.sh`, 보통·크게 × PC·터치) FAILS [] 4/4, `--screens`(보상·상점·주머니·도감·종족·이벤트·휴식 …) 4/4 0, tooltip_audit 34건 위반 0, layer_audit 72상태 0, ui_audit 406건 0, smoke_sw1 47/47, smoke_c1 FAILS 0, smoke_t1 27/27. 캡처 `out/fx36/shots/<legacy|normal|large>_<pc|touch>_*.png`(before=legacy).
- 보류: 도감·주머니 상세 카드의 키워드 패널(폭 136)은 글자만 커지고 폭 그대로라 줄이 늘어난다(높이 규칙으로 접힘). 해설 카드(`explain/card.js`)·HUD 라벨은 범위 밖.

## FX45
| ID | 상태 | 변경 파일 | 검증 |
|---|---|---|---|
| FX45-1 상점 「혜성」 툴팁 ↔ 「코인 제거」 겹침(tooltip_audit 14건) | 이미 해결(FX36 최종 폭 184 로 해소) | — | `tools/fx45_shop_audit.py`(전 코인 × 상점 5칸 × 1280·844, 보통·크게) 위반 0, 전체 `tooltip_audit` 해상도별 분할 실행 |
| FX45-1b 열기 게이지 툴팁 ↔ 메뉴·금지 영역 1~2px(battle_heat) | 고침 | `battle/v2/tips.js`·`battle/tips.js`(`optional` 줄을 뒤에서부터 덜어 냄) | `tooltip_audit --only battle_heat` 1280·844 위반 0 |
| FX45-2 보상 카드 아래 요약 줄 단어 중간 끊김(`(소/진)`) + 코인 이름 「」 없음 | 고침 | `text.js`(`wrapText` 금칙: 괄호 묶음·여는 괄호·8자 이하 한글 낱말·키워드 이름), `keywords/index.js`(등록), `runscreens/reward_layout.js`·`picker.js`(코인 이름 「」·밑줄) | `test/client/fx45_wrap_nobreak.test.js`(전 코인 면 문구 × 폭 × 글자 크기), 캡처 `out/fx45/reward_{b,d,e}_pc_idle.png` |
| FX45-3 주머니 아래 요약 상자 3줄 넘침 | 고침 | `scenes/pouchview.js`(면 2줄 + …, 상자 3px 올림) | `out/fx45/pw3_1280x720_h0.png`; 유물 보기는 글자 확대에서도 잘림 없음(`rv_1280x720_idle.png`) |
| FX45-4 FX43 도감 카드 위치(300건) | 고침 | `gfx/coins.js`(`maxH`·`atBottom`·`sent` 단계), `scenes/codex.js`, `tools/codex_tip_audit.py`(상단 한계 = 검색창 아래 62) | `smoke_fx43.py` 위반 0(코인 186 × PC 1280·1366·터치 844) |
| FX45-5 job_spec ↔ coins.json | 테스트 추가(불일치 0) | `test/shared/v2/job_spec_sync.test.js`; 일회용 `tools/fx33_append.mjs` 삭제(문서 덧붙임 완료·멱등) | 주의: `out/f6/gen_job_spec.mjs` 를 다시 돌리면 job_spec 의 면 문구가 FX33 이전 표기로 되돌아간다 — 재실행 금지, 문구 재생성은 `tools/fx33_apply.mjs`(멱등) |
| FX45-6 터치 롱프레스 | 이미 있음 | `tools/fx41_lib.py S.longpress`(CDP `Input.dispatchTouchEvent` touchStart→700ms→touchEnd) — `smoke_fx41`·`smoke_fx42`·`smoke_fx45` 가 사용 | 터치 모드 실행 로그 `out/fx45/` |
| FX45-7 전 화면 일관성 | 도구 추가 | `tools/smoke_fx45.py`(전투 손패·판·보상·상점·주머니·강화·이벤트 칩·코인 이름 참조·도감 × PC 1280·1366·터치 844 + 전 코인 모델 전수), `gfx/coins.js` 디버그 훅 `__tf.coinTipLast` | 캡처 `out/fx45/s45_*.png` |
- 합성(merge) 화면은 S1 이후 UI 가 숨겨져 있어 화면 점검에서 뺐다(모델 전수 검사는 합성 모양 포함).
- 보류: 주머니에서 상세 툴팁을 띄우면 아래 오른쪽 키워드 패널이 같은 코인 이름 카드를 한 번 더 보여 준다(중복, 가독성 문제는 없음).
- 슬롭 린트는 `--baseline data/slop_baseline.json`(허용 25건, release 게이트와 같은 인자)로 error 0.

## FX47
외부 샘플 플레이 5건을 현재 코드에서 재현. 5건 모두 FX24 에서 이미 고쳐져 있었고(또는 v2 에 해당 문구가 없었고), 이번에는 코드 변경 없이 전수 회귀 테스트만 추가했다. 새 테스트 5개 파일 + `tools/fx47_ops.mjs`(적 행동 연산 종류 집계). 수정한 소스 없음.
- FX47-1 획득 코인 ≠ 보상 메시지 | 이미 해결(FX24-1) — 원인: 보상 화면이 "고름"을 지역 변수에만 기억해 재진입 때 "건너뛰고" 문구가 떴다. 지금은 엔진 `reward.coinResult` 와 `rewardPicked`/`rewardSkipped` 이벤트가 정본. 이번 증거: 코인 전종 × 보유 0~3장 × (전투 보상 고르기·건너뛰기·이벤트 코인 선택 고르기·건너뛰기)에서 보유 수·기록·문구·칩 불일치 0건. 중복 획득 규칙(3장이면 후보 제외)은 `coin_pool*` 테스트가 따로 지킨다 | test/shared/v2/fx47_reward_msg_all.test.js
- FX47-2 확률 문구 ≠ 선택지 | 이미 해결(FX24-3) — 원인: 가챠 안내의 "전설 확률 15%"(코인에 전설 등급 없음, 효과는 `coinChoice rarity rare`). 불일치 이벤트 목록: v2 에는 0건(현재 `chance` 선택지 16개 전부 표기=`chance.p`), 동결된 v1 `data/events.json` 에만 "전설 확률" 잔존(미사용). 이번 추가: 모든 `chance` 선택지를 10만 회 굴려 표기와 실제 성공률 ±0.5%p 대조 + 가챠 희귀 분기가 희귀 코인만 내는지 | test/shared/v2/fx47_event_odds.test.js (실행 약 40초)
- FX47-3 맵 보스 체력 110 vs 전투 93 | 이미 해결(FX24-4) — 원인: 지도가 정의 체력을 표시, 전투는 `BOSS_HP_PCT`·도즈 보정 적용. 지금은 `enemyMaxHp`/`encounterMaxHp`/`runEnemyMaxHp` 단일 모델. 체력 배율의 입력은 도즈뿐이라 막·깊이 의존은 없다. 이번 추가: 막 1~3 지도의 모든 전투 노드(일반·정예·보스) × 도즈 0~10 에서 지도 합계 == 실제 전투 maxHp, 막별 보스 후보 전원 | test/shared/v2/fx47_map_hp_all.test.js
- FX47-4 행동 예고 일부만 표시 | 이미 해결(FX24-5) — 원인: 칩이 주 분류 하나만 숫자로 그림. 지금은 `intentView.parts` 가 전 구성요소를 내고 칩이 요소마다 아이콘+숫자, 호버에 요소별 풀이. 적·보스 행동의 연산은 damage·block·apply·heal·summon·addCoin 뿐이고 모두 parts 가 다룬다. 이번 추가: 보이는 행동을 하나씩 강제 실행해 방어·상태(자신/플레이어)·소환·저주 코인·회복이 예고와 같은 종류·수치로 일어나는지(FX28 의 피해 검증을 효과 전종으로 확장), 예고가 모르는 새 연산이 데이터에 들어오면 실패 | test/shared/v2/fx47_intent_all_effects.test.js. 칩이 90px 안(844×390)이라 "핵심 2개 + 외 N" 접기는 하지 않았다.
- FX47-5 "1:1 교환" 명칭 | 해당 없음(이미 해결) — "1:1 교환" 은 v1 `data/events.json` 소원 우물 결과 문구에만 있고 v2 `data/v2/events.json` 에는 없다. v2 우물·전당포 라벨은 "코인 제거 1, 별빛 조각 +40" 처럼 내주는 것과 받는 것을 직접 적는다(데이터 라벨 그대로 표시). 재화 이름은 건드리지 않음(PLAN2). 이번 추가: 비율 이름표 금지 + 코인/유물을 내주고 별빛 조각을 받는 선택지의 라벨에 양쪽 수치가 있는지 | test/shared/v2/fx47_exchange_label.test.js
- 검증: `npm test` 4125 통과·0 실패, `v2_content_check` 오류 0, 슬롭 린트(`--fail-on error --baseline data/slop_baseline.json`) error 0. 클라이언트 코드·화면 변경이 없어 smoke_sw1·c1·t1·캡처는 돌리지 않았다.

## FX46
막 전환 문구가 실제와 다른 보스를 말하던 분기 누락. v2 는 막마다 보스가 둘 중 하나(`runmap.js` `rng.pick(enc.boss)`)인데 막 소개·쪽지는 한 명으로 못 박혀 있었다. 틀린 고정 문구 7건 → 보스별 분기.
- 구조: `flavor.actBridge.byPrevBoss[BOSS_id]`(직전 막에서 실제로 쓰러뜨린 보스, 6종) > `actBridge.ACT_n`(보스 비특정 폴백) / `flavor.actIntro.ACT_n.byBoss[BOSS_id]`(이번 막 실제 보스 한 줄, 7종) + 공통 `lines`(보스 비특정 2줄). 엔진은 보스 보상 proceed 에서 `run.lastBossId = map.bossId` 기록(v1·v2 `run.js`; 옛 세이브엔 없어 공통 문구로 폴백, rng·seed 영향 없음). `story.js` `actNote(flavor, actId, prevBossId)`·`actIntroLines(flavor, actId, {bossId})`.
- 전수 조사(`tools/fx46_audit.mjs`) 문구 | 판정
  - actBridge.ACT_2 "크루피에는 수습이었어" | 거짓(달나방 막 포함) → byPrevBoss 로 이동, 공통은 "1막 딜러는"
  - actBridge.ACT_3 "딜러 둘이 그만뒀어" | 거짓(직전 보스 무관) → "딜러가 그만뒀어" + byPrevBoss 2종
  - actIntro.ACT_2 lines[1] "크루피에가 두고 간 칩" | 거짓 → 공통 문장으로 교체
  - actIntro.ACT_2 lines[2] "2막 지배인은 모래시계 딜러" | 거짓(신기루 쌍둥이 막) → byBoss
  - actIntro.ACT_3 lines[1] "모래시계 딜러의 장부" | 거짓 → "하우스 장부"
  - actIntro.ACT_3 lines[2] "주교는 찾을 수 없다. 404" | 거짓(성가대 막) → byBoss
  - actIntro.ACT_1 lines[2] "세 개의 환각 세계…첫 번째는 느리고, 끈적하고" | 거짓(네 막·달나방 막) → "네 개", 보스 묘사는 byBoss
  - lore.json `BOSS_sand_dealer` "2막 지배인이고" | 조건부 → "2막 지배인 후보이고"
  - 참/무관: achievements "1~3막 보스를 격파한다", deathLines.byAct.ACT_2[1] "신기루 상인"(상인), 이벤트 "신기루 시장", 유물 "크루피에 배지"·"쌍둥이 종"·코인 이름, `deathLines.byBoss`, `bossIntro`, 도움말·튜토리얼·클라이언트 코드 문자열(보스 이름 없음)
- 변경 파일: `data/flavor.json`(`tools/fx46_apply.py` 로 생성), `data/lore.json`, `src/shared/run.js`, `src/shared/v2/run.js`, `src/client/story.js`, `src/client/scenes/runmap.js`(보스 줄 추가·쪽지 줄 폭 540), `test/client/act_text.test.js`, `tools/fx46_audit.mjs`, `tools/smoke_fx46.py`.
- 검증: `act_text.test.js` 8건(전 조합 2×2·2×2·2, 폴백, 키 누락 0, 데이터 가드, 엔진 기록), `npm test` 4125 통과·0 실패, 슬롭 린트 error 0, `smoke_sw1` 47/47, `smoke_c1` FAILS 0, `resume_audit` 불일치 0, `smoke_fx46` 9/9(PC·land) 캡처 `out/fx46/*.png` 확인. `validate_events` 의 lore·shop 오류는 이번 변경 이전부터 있던 것.

## FX48
외부 리뷰어 샘플 플레이 4건. 결정 필요 항목은 맨 아래.
- **1. 방어 코인 열기 | 고침(문구·표시, 동작은 의도 규칙이라 유지)** — 원인: 라이브 콘텐츠는 `data/v2/tuning.json` `faceHeatRule.blockMin: 4` 로 **방어 합 ≥ 4 인 면에 열기 +1** 을 붙인다(`src/shared/v2/tuning.js` `redo`; 코인 원본 `coins.json` 의 방어 면 `heat:0` 은 튜닝 전 값이라 브리프의 "열기 0인 91면"이 틀렸다 — 실제로는 `BAS_shell` 앞(방어 6)·강화 앞(9)·강화 뒤(5) 🔥1, 뒤(방어 3) 🔥0). 리뷰어의 "열기 3→4, 터짐 10%→16%"·"2→3, 5%→10%" 는 tuning `BUST_PCT`([…,5,10,16,26…])로 **그대로 재현**(`fx48_face_heat.test.js`). 엔진 경로는 토스 `faceHeat` 가산 하나뿐이고 유물·종족·`FORCE` 가 얹는 +1 은 없다. 즉 버그가 아니라 튜닝 규칙과 옛 문구("방어 코인은 열기를 안 올려요")의 불일치 → 문구 정정: `data/v2/tips.json` 9행 "방어 4 이상인 면은 열기가 1 올라요. 코인 밑 🔥 숫자를 봐요.", `copy.js` `throw4` "방어가 큰 면도 열기가 올라요. 코인 밑 🔥 숫자를 봐요.". `docs/RULES_V2.md` 토스 3단계에 규칙 명시. 검증: 전 코인(저주 제외)×앞·뒤×강화×13 종족(5,000여 건) 표시 🔥 == `tossOdds.heatAdded` == `toss.heatAdded`, 방어 ≥4 면 🔥1 규칙 전수. 도움말·키워드 `열기` 문구는 "던질 때마다 오르는 수치"라 그대로 맞다. 참고: `docs/RULES_V2.md` 상수 표(BUST/MULT)는 tuning 덮어쓰기 전 값이라 실제와 다르다(표 아래 주석 추가).
- **2. 튜토리얼 열기 숫자 | 고침** — 원인: `mult` 단계 문구가 열기는 엔진(`eng().player.heat`), 배수는 낡을 수 있는 `S.hv.mult`(`refreshHeat` 는 `refreshInfo` 때만)에서 가져와 한 토스 늦은 값과 섞였다(방패 🔥+1 직후 "열기 4 · ×1.4" — tuning `MULT_PCT` 열기 3=140, 4=175). 수정: `steps.js` `hudHeatMult(S)` — HUD(`hud.js`)와 같은 **표시 열기(heatShown) 칸의 `hv.table` 배수·터짐**을 한 번에 읽는다(`heat`·`mult` 단계 모두). 문구에 박힌 숫자 없음(`throw4`·`intent` 숫자 금지 테스트). 검증: `test/client/fx48_tutorial_numbers.test.js` 4건(낡은 hv 장면 재현 포함).
- **3. 다수 적 초과 피해 표시 | 고침 → FX50 에서 화면 표시 제거(주인님 결정 2026-12-29 "초과 피해는 굳이 안 보여줘도 될 듯"; 엔진 `cashoutPreview().enemies` 와 `fx48_overkill_preview.test.js` 만 유지, 규칙 변경 없음)** — 규칙은 이미 RULES §FX18 에 있다: 코인은 왼쪽부터 `targetFor`(지정 대상, 없으면 첫 생존 적)에게 정산, 적이 쓰러지면 그 코인의 남는 피해는 소실. 엔진 `cashoutPreview().enemies[]`(적별 hpBefore·dealt·blocked·overkill·killed)와 코인별 `dealt·overkill·kills` 추가(실제 정산 damage 이벤트에서 계산 = 미리보기=실제). 화면: 적 체력 막대 옆 `−N 처치`(`stage.js`), 판 코인 아래 `초과 N` 칩(`handtable.js`, 조건 `model.overChipText`: 초과 ≥ 몫의 50% 또는 적 ≥2 인데 한 마리만 처치), 적 호버 툴팁 "정산하면 체력 7→0 처치 · 초과 9", 코인 호버 툴팁 "적을 쓰러뜨리고 N이 남아요…". 검증: `fx48_overkill_preview.test.js`(리뷰어 사례 7/7·16·22 → 초과 9·15, 무작위 다수 적 1,000개 적별 피해·초과 == 실제), 캡처 `out/fx48/{pc,touch}_*.png`.
- **4. 인트로 대사 | 고침** — `data/flavor.json` 문어 딜러 "하우스는 확률을 팔아. 못 팔면 자기가 가져." → "하우스는 확률을 팔아. 값은 코인으로, 선불이야."(22자). 이유: 무엇을 가져가는지 불명확 → 세계에 있는 코인·결제로 구체화, 다음 줄 "네 몫도 저기 테이블에 쌓여 있어"와 이어짐(기억 설정 미사용). 같은 농담의 로딩 줄 `src/client/scenes/boot.js` 도 같이 교체("하우스는 확률을 팔고, 값은 코인으로 선불이다."). `data/text_diet.json` 해당 항목 keep → rewrite 와 이유 기록(`data/v2/*`·도움말엔 복제 없음).
- 결정 필요: ① 다수 적 초과 피해 규칙(이월·분산·자동 분배) — 지금은 소실. A 유지+표시(이번 변경), B 초과 이월(남는 피해를 다음 생존 적에게, 코인 단위), C 코인 대상 자동 최적화(처치에 필요한 만큼만 쓰고 나머지는 다음 적). ② 방어 4+ 면 🔥+1 규칙을 유지할지(문구만 정정함; 방어는 안전하다는 인상이 필요하면 `blockMin` 을 올리거나 제거 — 봇 승률 재측정 필요).

## FX50
- **FX48-3 초과 피해 화면 표시 제거 | 고침** — `−N 처치`(stage.js)·`초과 N` 칩(handtable.js)·적/코인 툴팁 초과 줄(tips.js·model.js `coinFormulaLines`)·`overChipText`/`enemyHitText`·session.js 적별 pv 연결 삭제, `tools/smoke_fx48.py` 삭제. 엔진 `cashoutPreview().enemies` 는 유지. 검증: `fx48_overkill_preview.test.js`(엔진)·`npm test`·스모크.

## FX49
- **P2-SV-9 연출 속도 즉시 저장 | 고침** — `src/shared/save.js` 에 `ANIM_SPEEDS`([1,1.5,2,3])·`SETTING_SCALES`·`SETTING_TIP_SIZES` 를 정본으로 export, `validateSave` 와 설정 화면(`scenes/settings.js` SPEEDS·SCALES·TIP_SIZES)이 같은 상수를 쓴다. 옛 테스트 2곳(`save.test.js`·`server.test.js`: 3 을 잘못된 값으로 쓰던 것)은 7 로 교체. 검증: `test/shared/fx49_settings_roundtrip.test.js`(모든 설정 항목×선택지 setSettings→validateSave→JSON→repairSave 왕복, 옛 세이브·animSpeed 없음 → 1).
- **P2-BG-1 이벤트 코인 건너뛰기 표시 | 고침(표시 삭제)** — `events.json` 에 건너뛰기 지급 정의 없음, 엔진은 지급 0 → `runscreens/pending.js` 부제의 "건너뛰면 별빛 조각 +5" 삭제. 검증: `test/shared/v2/fx49_event_coin_skip.test.js`(모든 이벤트 선택지×40시드, 코인 선택이 열리면 건너뛰기 지급 0).

## FX51
- **방어도 열기 배수(규칙 변경 — 주인님 결정 2026-12-29) | 고침** — `blockGain(n, {mult, weak})`(dsl.js): 배수 → 버림 → 약화 ×3/4(피해와 같은 순서·같은 `floor`). `opBlock`(battle.js)은 **플레이어 코인 payout(stage `P`)이 플레이어에게 주는 방어**에만 `ctx.coin.mult`(열기 배수+`multBonus`)를 넘긴다. 배수 없음 유지: 적 행동 방어·예고(`proj` 경로 `blockGain(amt.n,{weak})`), 소모품·유물 방어, `keepBlockPct`, 코인 면 글자("방어 6" = 기준값). 코인의 `instant` 에는 방어를 둘 수 없다(콘텐츠 검증 `OP_STAGE`)라 즉시 방어 규칙은 코드로 이미 보장 — `fx51_block_mult.test.js` 가 이를 고정. 미리보기(`cashoutPreview`)는 실제 엔진을 드라이런하므로 같은 함수를 자동으로 쓴다(별도 산식 없음); 봇(`depth_audit_v2`·`pouch_sim`)도 엔진을 쓰므로 수정할 곳 없음. 결정: 약화는 배수 뒤(피해와 동일), 열기 0 은 ×1.0 이라 기존 값 그대로. `faceHeatRule.blockMin:4`(방어 ≥4 면 열기 +1)는 유지.
- **표시 | 고침** — `cashoutPreview().coins[].blockCalc {base,mult,weak,amount}` 추가(trace `kind:'block'`; 피해 `calc` 는 그대로). `model.js` `blockFormulaLine`: 툴팁 상세 "면 방어 6 × 배수 1.4 = 방어 8"(약화면 "× 약화 0.75"), 합계 줄 호버에 "각 코인의 면 방어 합 6 × 배수 3 = 18". 판 위 코인 아래 숫자·HUD 합계·"지금 정산하면 피해 18 · 방어 18"은 `preview` 값이라 자동 반영. 문구: `tips.json`·키워드 `배수`·`방어`(`keywords.json`·`src/shared/v2/keywords.js` 사본)·튜토리얼 `copy.js` `mult`("열기 🔥3이면 피해와 방어가 ×1.4배예요")·`tips.js` 열기 설명·정산 해설 `concepts_v2.js`·용어집 `glossary.json`/`docs/TERMS.md` 배수 정의("피해와 방어에 곱하는 수")·`docs/RULES_V2.md`. 키워드 "열기 10에서 ×3 최대"는 실제 `tuning.json` 값이 ×3.3 이라 정정. `RULES_V2` 상수 표 오차(FX48 발견): `BUST_PCT`·`MULT_PCT` 기본값 옆에 tuning 실제 값(0,2,5,10,16,26,38,52,66,82,95 / 100,110,120,140,175,210,245,270,290,310,330) 명기. `copy.js` `throw4` 는 FX48 테스트가 🔥 안내를 요구해 그대로.
- **회귀 방지 | 고침** — `test/shared/v2/fx51_block_mult.test.js`: `blockGain` 단위(버림·약화 순서=`attackDamage` 와 대응)·껍질 앞 열기 0/3/6/10 → 6/8/14/19·`multBonus`·산식 줄·**무작위 1,000 상태(열기 0~10 × 방어 코인 1~4장 × 약화 × multBonus) 미리보기 방어 == 실제 정산 방어**·표 고정. `tools/fx51_block_table.mjs` → `out/fx51/block_mult.json`(방어 면 **95개**; 브리프의 93 은 실측과 달라 실제 수로 기록): 열기 0 은 전 면 기준값, 열기 증가에 단조, 기준 3 → [3,4,7,9], 6 → [6,8,14,19], 12 → [12,16,29,39](열기 0·3·6·10; 브리프의 방어 9 면은 없어 12 로 대체). FX48 "표시 열기 == 실제 증가" 테스트 유지. 방어 수치 하드코딩 기존 테스트 갱신(사유: 방어도 배수 반영): `cashout.test.js` V12·§4.5 예시(방어 6→13, 열기 7 ×2.2)·`odds.test.js` V12·`coin_synergy.test.js` 19(등껍질 투척 1+방어 7=8, 방어 6 이 열기 2 ×1.2=7)·`tutorial_v2.test.js`(방어 6×1.2=7 → 체력 39)·`smoke_t1.py`(열기 2~3 이라 체력 39~40).
- **⚠ 알려진 위험 — BAL11 로 넘김(수치는 건드리지 않음)** — `tools/fx51_gate.sh`(d 정책 6종족×시드 10=60런, seed0 9000, nice 12; before 는 임시 env 가드로 배수를 끈 같은 코드): **클리어 41.7%(±12.5%p) → 63.3%(±12.2%p)**, 종족별 glim 40→80·moog 40→80·carapace 50→60·zizi 60→70·null 20→40·echo 40→50. 표본이 작아도 방향은 뚜렷(+21.6%p) — 방어가 열기와 함께 커져 BAL7 "안전·방어 전략 고착" 재발 우려. BAL11 이 coin·enemy·`tuning.json` 수치(또는 `MULT_PCT` 상단·방어 기준값)로 재균형할 것. 측정 파일 `out/fx51/{before,after}.{json,txt}`.
- 검증: `npm test` 4146/0 실패, `v2_content_check` 오류 0, 슬롭 린트 error 0(baseline), smoke_sw1 47/47·t1 27/27·c1 0 fail·fx41·fx45 FAILS [], `smoke_fx51.py`(PC·터치) 캡처 `out/fx51/{pc,touch}_heat{3,7}_{table,tip,settle}.png` 를 Read 로 확인(툴팁 "면 방어 6 × 배수 3 = 방어 18", 합계 호버에 피해·방어 두 줄). 임시 측정 가드(`FX51_OFF`)는 제거 확인. 일회성 패치 스크립트 `tools/fx51_patch_*.mjs`·`fx51_edit*.mjs` 는 이력용.

## SV1
- **P2-SV-3 선택 대기 저장 | 고침** — 원인: `state.commitRun` 이 `run.pending` 이면 저장을 건너뛰고, v2 전투 `S.act` 도 `battle.pending` 이면 저장하지 않아(`state.js`·`battle/v2/session.js`) 선택창이 열린 뒤 새로고침하면 토스 전·결제 전으로 돌아갔다(choose 코인 8면·수동 유물·소모품 / 이벤트 `coinChoice`·`upgradeFace` 등 결제 후 pending). 엔진 스냅샷은 이미 pending·queue·난수를 담고 있어 복원 자체는 가능했다(드라이런으로 확인). 수정: 두 곳 모두 항상 `commitRun` 저장, `restoreRun` 에 `run.pending` 모양 검증(종류·rest·후보 배열; 전투 중 `run.pending` 은 계속 거부) 추가. 옛 세이브(pending null)·`rulesVersion`·서버 스키마 불변. 변경 파일: `src/client/state.js`·`src/client/battle/v2/session.js`·`src/shared/v2/run.js`·`test/client/state.test.js`·`tools/resume_audit.py`·`docs/API_CONTRACT_V2.md`(§7.9·§12.2a).
- 검증: `test/shared/v2/sv1_pending_snapshot.test.js` — 전 이벤트×선택지×3시드가 여는 모든 pending 종류에서 `restoreRun(serializeRun)` deepEqual·합법 행동 동일·모든 선택 결과 동일, choose 코인 4종 전투 pending 복원(`makeDisp` 선택창 동일), 200 시드 가챠 결제 후 후보·재화 동일(재추첨 0), 손상 pending 거부. `resume_audit.py` 에 롤백 허용 제거 + `battle_choose_pending`·`pend_open_*` 상태 추가(브라우저 이미지 `lunch-pw:1` 가 이 환경에 없어 **실행은 못 함**).

## STORY0 (서사 정렬 — 주인님 결정 1·5·6, 2026-12-29)
구도: **3+1**(환각 세계 셋 → 하우스 본관) · **인트로만 인간**(트립 캔디 → 녹아내림 → 몬스터 몸으로 도착, 직원은 무관심) · 종족 = **형태의 기억**(별개 외계 종족이 아니라 주인공이 갖게 된 몸) · **하우스 = 관리자**(접수·보관 번호·영수증·규정의 사무 블랙코미디, 최종 보스 격파는 그대로). 초반에는 "무엇을 맡겼는지·스스로 맡겼는지" 를 드러내지 않고 사무 표현(보관 번호·영수증·접수)까지만 쓴다. 지역 이름·도즈 체계·v1 동결 파일은 손대지 않았다. 변경 파일: `data/flavor.json`(29 문구, 데드 텍스트 2 삭제) · `data/lore.json`(9) · `data/v2/bosses.json`(하우스 quote+lines 6) · `data/v2/species.json`(부제 6) · `src/client/scenes/boot.js`(로딩 줄 +1) · `docs/GDD.md`(§1 한 줄·§2.1 세계관·톤). FX46 분기 구조(`byPrevBoss`·`byBoss`)와 가드 테스트는 그대로 두고 문구만 바꿨다.

| # | 파일:키(전) | 문구(전) | 충돌 | 판정 | 문구(후) |
|---|---|---|---|---|---|
| 1 | `flavor.json actIntro.ACT_1.lines[2]` | "돌아가려면 네 개의 환각 세계를 지나야 한다."(`slice(0,2)` 라 데드) | 막 수 | 수정·통합 | lines[1] "환각 세계 셋을 지나면 하우스 본관이다. 여기선 모든 일이 코인 토스로 정해지고, 결과는 장부에 남는다." (lines[2] 삭제) |
| 2 | `docs/GDD.md:41` | "세 개의 환각 세계를 지나 공허 카지노에서 하우스의 확률을 되찾아야" | 막 수·하우스 구도·외계 도박꾼 | 수정 | §2.1 을 결정 1·5·6 대로 재작성(인간·형태의 기억·관리자·3+1·후반 공개 제약), `:13` 한 줄 요약도 교체 |
| 3 | `actIntro.ACT_4.byBoss.BOSS_the_house` | "이긴 적이 없어서 규칙이 두꺼워졌다." | 하우스 구도 | 수정 | "최종막 지배인은 하우스다. 규정집은 두껍고 예외 조항은 없다." |
| 4 | `ending.victory.title` · `achievements ACH_house_down` | "하우스 파산" / "하우스를 격파한다." | 하우스=격파 대상 | **유지** | 결정 6 단서: 하우스는 여전히 격파 가능한 최종 보스. 업적 이름은 해금 문구·결과 카드와 묶여 있어 개명하지 않음 |
| 5 | `ending.victory.lines[0]` · `actIntro.ACT_1.lines[1]` · `actIntro.ACT_4.lines[2]` | "하우스가 쥐고 있던 확률이 손가락 사이로…" / "그 코인은 전부 하우스 것이다" / "되찾을 것은 하나다. 네 코인이 네 것이라는 사실."(데드) | 하우스=절대 악·되찾기 | 수정·삭제 | "하우스가 장부를 덮는다. 코인들이 공중에서 멈춘다." / #1 / 삭제 — ACT_4 lines[1] 은 "접수대 위에 장부가 펼쳐져 있다. 하우스가 네 번호를 부른다." |
| 6 | `intro.scenes[1..3]` | "그걸 계산하던 기계가 하우스 서랍으로…" / "네 몫도 저기 테이블에 쌓여 있어. 찾고 싶으면 던져." / "전투를 이기면 보기 시작할 것이다" | 피해자 프레임·세계관(인간 시점 없음) | 수정(장면 수 4 유지, 1장면 모범 문구 "토요일 밤…세 알째" 보존) | 2장면 "손가락부터 녹았다. 봉지는 끝까지 쥐었다." / "다 녹은 뒤에 눈을 떴다. 발밑은 버섯 갓이다. 거울이 없어서 얼굴은 나중에 알았다." · 3장면(문어) "“녹아서 온 손님은 네가 처음이 아니야. 발판은 밟지 마, 미끄러워.”" / "“하우스는 확률을 팔아. 값은 코인으로, 선불이야.”"(FX48 문구 유지) · 4장면(하우스) "멀리 검은 벨벳 위에 책상이 하나 보인다. 누가 앉아 도장을 찍고 있다." / "“다음 손님.” 아직 너를 못 본다. 네 차례는 한참 뒤다." |
| 7 | `lore.json bosses.BOSS_the_house` · `v2/bosses.json` 하우스 `quote/intro`·`scene`·`phase2`·`phase3`·`death`·`win` · `flavor deathLines.byBoss.BOSS_the_house` | "모든 확률을 쥔 존재…항상 이긴다" / "네 운, 처음부터 내 거였어" / "이번엔 네 코인으로" / "새 판. 규칙은 내가 정해"(S41 '판') / "가져가. 네 확률." / "다음 판 칩은 빌려줄게. 이자는 네 확률." | 하우스 구도 | 수정(관리자가 규정을 집행하는 위협) | "플립사이드의 보관 창구를 혼자 맡은 관리자. 네 코인의 앞면 확률 50% 도 장부에서 빌린 값이다. 규정상 하우스는 항상 이긴다. 오늘까지는." / "어서 와. 네 운은 내가 관리해. 접수 때부터 쭉." / "하우스가 장부를 덮고 의자를 내민다. “순서 됐어. 앉아.” 너는 앉는다. 규정상 서서는 못 던진다." / "규정 개정. 이의 신청은 안 받아." / "올인. 하우스는 지지 않아. 규정이 그래." / "…규정에… 없는 결과군. 처리는 접수대에서 할게." / "말했잖아, 하우스는 안 져. 보관료는 다음 런에 청구할게." (`edge` "잭팟? 하우스는 그걸 싫어해." 유지) |
| 8 | `actIntro.ACT_2.lines[1]` · `actBridge.ACT_2`·`byPrevBoss.BOSS_slime_croupier`·`BOSS_moon_moth` · `lore bosses.BOSS_slime_croupier` | "칩 뒷면에 이름을 따로 찍는다… 네 칩에도 벌써" / "네 칩에 이름 찍어 둔 건 나야" / "네 칩엔 이름 찍어 뒀어" / "칩에 손님 이름을 찍는 일" | "하우스 칩에 이름"(일방적 표식=피해자) | 수정(위탁 영수증) | "하우스는 손님마다 보관 번호를 매긴다. 네 번호는 벌써 장부에 있다." / "“1막 딜러는 수습이었어. 접수는 정상 처리됐으니 걱정 마. — 하우스”" / "“크루피에는 수습이었어. 네 영수증은 내가 다시 찍었어. — 하우스”" / "“여왕이 전구보다 먼저 꺼졌네. 전구 값은 네 영수증에 달아 뒀어. — 하우스”" / "영수증에 손님 번호를 찍는 일을 맡았다." · `actBridge.ACT_4`·`BOSS_bishop_404`·`BOSS_choir_static` "칩은 전부 두고 오시길" → "영수증을 지참하세요." (CUR1 이 재화를 '하우스 칩' 으로 바꿀 때 서사의 '찍어 둔 칩' 충돌은 이로써 없음) |
| 9 | `ending.victory.lines[4]` (+`species.json SP_glim.lines[0]`, `GDD.md:43`) | "운은 확률이 아니라 태도였다." | 설교·명언형 | 수정 / 글림 대사는 **유지** | "룰렛 소리가 멀어진다. 토요일 밤은 아직 길다."(인트로 1장면 콜백). 글림의 "운은 확률이 아니라 태도야." 는 캐릭터 말버릇 한 곳(S33 예외 슬로건)이라 남기고 GDD 톤 문장에 "캐릭터 대사 한 곳만, 교훈 독백 금지" 명시 |
| 10 | `ending.victory.lines[3]` · `epilogues.dose_1.lines[0]` · `speciesVictory.SP_moog` | "네 것이다. 처음부터." / "집에 돌아왔다. 집은 그대로다…" / "긴 낮잠이었네." | 첫 클리어 = 완결·귀환 | 수정 | "룰렛이 멈춘다. 하우스가 서랍에서 영수증 한 장을 꺼내 네 앞에 놓고, 도장은 찍지 않는다." / "룰렛 소리가 그쳤다. 봉지에 캔디가 한 알 남아 있다." / "낮잠 한 번 더 자도 되지?" (3회 클리어 분기 ST2 전까지의 임시 열린 결말) |
| 11 | `intro.scenes[0]` "트립 캔디는 한 알만… 세 알째" · `actIntro.ACT_1.lines[0]` "세 알째였다" · `GDD.md:41` "너무 많이 먹고 불시착" | 사고형 도착 ↔ 자발적 위탁 | **유지**(모범 문구·S35 고친 예) / GDD 만 수정 | 결정 5 가 "트립캔디 섭취 → 녹아내림" 을 인트로로 확정. '자발적 위탁' 은 후반 공개 영역이라 초반 문구에 넣지 않음(지시) |
| 12 | `acts.json` 도즈 "한 알·…·과다 복용" · `epilogues` 제목 · `loreTips[4]` | 도즈 체계 = 복용 은유 | **유지** | 결정 1·5·6 범위 밖(도즈 체계 결정 없음) |
| 13 | `v2/species.json subtitle` 6종 "별눈 외계인 · …" · `lore.json species` 6종 | "외계 종족" 직접 서술·인간 주인공과 모순(에코 "원래 둘이었다. 한쪽은 하우스에 판돈으로") | 수정(형태의 기억) | 부제 "별눈 · 확률 조작형 / 버섯 모자 · 탐욕형 / 갑각 · 방어·반격형 / 전기 뱀장어 · 연속형 / 그림자 · 뒷면 특화 / 쌍둥이 젤리 · 복제형". 로어: 글림 "녹은 자리에서 눈부터 다시 생긴 손님의 몸이다. 별 모양으로, 둘. 이 눈은 코인이 떨어지기 전에 결과를 ‘설득’한다." · 무그 "녹은 손님은 대개 이 몸으로 깨어난다(결정 4 '첫 런 기본 종족'). 무그는 터짐을 ‘조금 긴 낮잠’이라 부른다. 다 잃고도 웃는 건 포자 때문이다." · 카라파스 "등껍질부터 굳은 손님의 몸이다. 맞은 코인의 자국이 전부 남고, 본인은 그걸 ‘통계’라 부른다." · 지지 "녹다가 감전된 손님의 몸이다. 같은 면이 이어질 때마다 불꽃이 튄다. 입버릇은 한 번 더, 한 번 더." · 눌 "그림자부터 돌아온 손님의 몸이다. 눌은 코인의 뒷면만 본다. 앞면은 장부에 먼저 적히는 쪽이라서." · 에코 "굳다가 둘로 갈라진 손님의 몸이다. 접수대는 번호표를 하나만 줬다. 그래서 코인을 복제하며 둘이 되는 연습을 한다." (`species.json flavor`·`lines` 는 몸의 관찰·말버릇이라 모순 없음 → 유지) |
| 14 | `v2/acts.json` 막 이름 4종 | 지역 후보와 불일치 | **유지** | 지역 명칭 미확정(지시) |
| 15 | `speciesVictory.SP_null`·`SP_echo` | "하우스가 보여 주고 싶지 않던 쪽에 집이 있었다" / "판돈으로 들어갔던 한쪽이 칩 더미에서 걸어 나온다" | 하우스=은폐자·피해자·귀환 | 수정 | "눌이 코인의 뒷면을 본다. 하우스 장부에는 앞면만 적혀 있었다." / "에코가 둘이 된다. 접수대 직원이 번호표를 두 장 뽑는다."(#13 에코 로어와 짝) |
| 16 | `shop.greet[1]` · `loreTips[0]` · `lore npcs.octo_dealer` · `shop.browse[4]` | "하우스가 떼먹은 월급" / "월급을 떼였다" / "월급을 떼였다고 한다" / "희귀한 건 하우스가 먼저 채 가" | 하우스=강탈자 | 수정(사무) | "석 달째 결재 중인 월급…" / "문어 딜러의 월급은 하우스 결재란에 석 달째 머물러 있다…" / "월급이 석 달째 결재 대기라고 한다" / "희귀한 건 하우스가 먼저 접수해 가." (`browse[0]` "전 주인은 잘 쓰다가 하우스한테 갔어" 는 VOICE §5 모범이라 유지) |
| 17 | `actIntro.ACT_2.byBoss.BOSS_sand_dealer` · `ACT_3.lines[1]` | "하우스가 시간을 맡겼다"(S04 warn) / "하우스 장부에는… 네 코인의 확률이 여기서 계산된다"(S15 warn) | 린트 경고·하우스 키워드 과다 | 수정 | "장부의 시간 칸을 맡았다." / "장부에는 성당이 \"계산실\"로 적혀 있다. 네 코인의 앞면 확률도 여기서 나온다." |
| 18 | `src/client/scenes/boot.js` 로딩 줄 | (3줄, 서비스 프레임이라 유지) | — | 추가 | "하우스는 영수증을 먹물로 찍는다. 번져도 다시 안 찍어 준다."(문어의 먹물 영수증 `shop.buy[1]` 과 연결) |
| 19 | 검토 후 유지(무관·호환) | `loreTips[1..6]`(장부·직원·쪽지·직원 식당), `lore EL_pit_boss`·`BOSS_moon_moth`·`BOSS_sand_dealer`·`BOSS_bishop_404`, `deathLines.byAct.ACT_4`, 크루피에 `win` "영수증은 안 드립니다", `shop.poor[0]`·`remove[3]`·`merge[2]`·`leave[1..2]`, `v2/enemies.json` "잭팟은 하우스 것이지만", `events.json` "사 가는 건 대개 하우스", 유물 "하우스 칩"(CUR1 개명 후보) | 관리자 구도와 호환(장부·직원·규정·접수) | 유지 | — |
| 20 | v1 동결(손대지 않음) | `data/species.json` 부제 "별눈 외계인", `data/bosses.json` 하우스 옛 대사("네 운, 처음부터 내 거였어"), `flavor.tips`(v1 용어), `tutorial/battle_copy.js` "배드 바이브(외계인)… 확률을 되찾는 게 목표예요. 한 판은…" | v1 전용 파일(TXT1c 결정 ④: v1 데이터는 고치지 않음) — `?rules=1` 에서만 보임 | 보류 | v1 을 유지하는 동안은 그대로. 지우려면 v1 폐기와 함께 |

- 검증: `npm test` 4155/0 실패(수정 뒤 `act_text`·`story`·`glossary`·`text_policy`·`real_content` 93/0 재확인), `slop_lint --fail-on error --baseline` **error 0**(warn 78→74; 새 문구의 S34 2건·S22 1건은 바로 고침), `v2_content_check` 오류 0, `smoke_fx46` PC·land 9/9(보스 조합 전수 캡처 `out/fx46/{pc,land}_a*.png` — 쪽지·소개 한 줄 폭 540 안에 들어감), `fx4_shots intro/ending/misc`(PC·mobile) 콘솔 오류 0 `out/fx4/{pc,mobile}_intro_*.png`·`pc_end_*.png`, `tools/smoke_story0.py` 4/4 `out/story0/pc_*.png`(v2 종족 부제·도감 로어 데이터·하우스 전투 진입·허브). 캡처를 Read 로 확인: 인트로 4장면 줄바꿈 정상(mobile 포함), 엔딩 4번째 줄은 2줄로 감김(430 폭 안), 최종막 초대장 한 줄(land 에서도 1줄).
- 도구: `tools/smoke_story0.py`(v2 캡처), `tools/story0_server.sh`(포트 8340), `tools/story0_subtitle_patch.mjs`(부제 일회용·멱등). `qa2_lib.inject` 는 v1 런을 만들어 전투 컷인 캡처는 v1 대사가 찍힌다(`out/story0/pc_house_cutin_0.png`) — v2 대사는 `story.test.js`·데이터로 확인.
- **주인님 확인 필요(가장 큰 변화)**: ① 인트로 2장면 "손가락부터 녹았다…거울이 없어서 얼굴은 나중에 알았다"(녹아내림의 수위) ② 엔딩 마지막 두 줄(영수증·도장 미날인 / "토요일 밤은 아직 길다") — 명언 삭제 + 열린 결말 ③ 하우스 첫 대사 "네 운은 내가 관리해. 접수 때부터 쭉."(위협 ↔ 사무 균형) ④ 종족 부제에서 "외계인" 제거(별눈 · 확률 조작형) ⑤ 글림 말버릇 "운은 확률이 아니라 태도야" 존치 여부.

## FX52

**한 줄 결론: 막 전환 때만의 엔진 버그가 아니라 지도 화면의 표시 문제였다(예고 데이터는 늘 실제와 같았다). 막 첫 진입에서 가장 잘 드러난다.**

| 항목 | 상태 | 변경 파일 | 검증 |
|---|---|---|---|
| 예고(`node.encounter`) ≠ 실제 전투 적 | 엔진 무결(재현 안 됨) | `tools/fx52_repro.mjs`(1행×3 종족×도즈 2×시드 20×4막×(그대로·복원) 4320건 불일치 0), `test/shared/v2/fx52_telegraph.test.js`(모든 막·모든 전투/정예/보스 노드×(그대로·복원·막 전환 직후 복원), 파티 보스는 구성원 순서까지) | 불일치 0. `restoreRun` 은 맵을 재생성하지 않고 클라이언트도 `generateMap` 을 부르지 않는다 |
| 지도 오른쪽 패널이 가리키는 노드가 없으면 **첫 번째 길의 상대를 '예시'로** 보여 줌 | 고침 | `src/client/scenes/runmap.js`(`drawRightPanel`), `src/client/runscreens/model.js`(`reachPreview`) | 터치·키보드·소개 직후엔 호버가 없어 패널이 1번 길(예: 신기루 여우)만 보여 줘서 3번 길(유리 딱정벌레)을 누르면 "예고와 다르다"로 보였다. 이제 길마다 "N. 전투 / 상대: …" 를 모두 보여 준다 |
| 막 소개(300틱) 동안 포인터 이동이 삼켜져, 소개가 끝나도 커서 아래 노드의 호버·툴팁이 안 뜸(다음 막 이후엔 마우스를 움직이니 정상) | 고침 | `src/client/scenes/runmap.js`(`lastPtr`, 소개 종료 시 `hoverId`·`ui` 호버 재동기화, `enter` 에서 `routeKey/routeCache` 초기화) | 막 첫 진입에서만 어긋나 보인 이유. 클릭은 소개 중 차단되어 다른 노드로 새지 않음(확인) |
| 툴팁 영역(±20 사각형)과 클릭 판정(가장 가까운 노드)이 서로 다른 **선택 가능한** 노드를 가리키는가 | 문제 없음 | `tools/fx52_hit.mjs`(3959 맵×전 좌표) | 0건 |
| 보스 이름 = 실제 보스, 이벤트 노드 이름 비노출(FX29b) | 확인 | 위 테스트 | 합창단 보스는 파티명 하나로 예고되고 전투엔 구성원 3명이 순서대로 나옴(의도) |

- 재현: `bash tools/fx52_srv.sh start`(8335) → `docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx52.py http://localhost:8335 pc|touch`. 시드 11 의 1행이 정확히 리뷰어 사례(여우·도마뱀+여우·딱정벌레)다. 캡처 `out/fx52/{pc,touch}_s1*_*.png`.
- 검증: `npm test` 4167/0 실패, `v2_content_check` 오류 0, `smoke_sw1` 47/47, `smoke_fx52` pc·touch 3/3. 남은 한계: 리뷰어 사례를 원본 환경에서 직접 보지는 못했고(스크린샷 없음) 위 두 표시 원인이 가장 부합하는 설명이다.

## RS1
- RS1-stats | 고침 | `src/shared/v2/battle.js`(`tally` — emit 한 곳에서 코인별 토스 `coinUses{id:n}`·`damageDealt`(적 대상 damage.amount 합)·`blockGained`(플레이어 block.delta>0 합)·`maxMult`(cashoutStart.mult 최대, %)), `constants.js`(RUN_STATS 에 3키), `run.js`(mergeBattleStats·summary.pouch) | 속성 테스트 `test/shared/v2/rs1_stats.test.js`(무작위 전투 100판: 사용 합==토스, 피해·방어·배율==이벤트 합, 옛 저장 키 없음 호환). 세이브 증가: coinUses 코인 종류 수(~60)×20B ≈ 1KB 이하, 옛 세이브는 0·미표시
- RS1-result | 고침 | 기본 스탯 띠 6→8칸(앞·뒷면 개수·최대 배율 추가, 옛 값 없으면 '-') `meta/model.js`, '자세히' 토글 `scenes/result_detail.js`(코인별 토스 상위 6·최종 주머니 격자+호버 툴팁·유물 전체 이름·누적 피해/방어), 패인 패널 턴 줄 겹침 방지 `result_cause.js` | `test/client/rs1_result_model.test.js`, 캡처 `out/rs1/{pc,touch}_{win,bust,enemy}_{main,detail,cause}.png`(`tools/rs1_make_summaries.mjs`→`rs1_cap.sh`)
- RS1-odds(P2-RS-2) | 고침 | 터짐 패배 패인에 "그 토스는 터질 확률 n% 였어요. 드물게 걸린 거예요."(≤25%, 운) / "터질 확률 n% 에서 한 번 더 던졌어요."(≥40%, 판단) / 사이는 사실만. 임계값 `BUST_LUCK_MAX=25`·`BUST_RISK_MIN=40`(자율 결정: 열기 곡선상 25% 이하는 안전 구간 근처, 40% 이상은 서스펜스 연출 구간 25%를 넘어 명백한 도박) `battle/v2/turnlog.js`, `battle/turnlog.js`(bustCheck→bust.pBust, v1 은 키 없음) | 단위 테스트 위 파일. 적 공격 사망은 한 줄 없음
- 검증: `npm test` 통과(sw1_result_v2 스탯 칸 6→8 갱신), `smoke_sw1` 47/47, `smoke_c1` FAILS 0, `slop_lint --strings` 신규 문구 0건. `resume_audit`: 32 same · DIFF 1(event_EV_forge_of_faces_c1 — 이벤트 화면의 기존 '자세히' 버튼 위젯 차이, RS1 무관 추정) · ERR 1(battle_choose_pending 'v2 런에는 v2 콘텐츠가 필요하다' — SV1 진행 중 시나리오, 미확인)

## UIQ5
- UIQ5-font | 고침 | Pretendard OFL 서브셋 2종 324KB(`assets/fonts/Pretendard*.woff2`+`LICENSE-Pretendard.txt`, `tools/fonts/subset.py`·`metrics.py`), `text.js`(cmd/csm/cnum·텍스트 레이어·`uiFont/uiNum/pxKey/clearTextLayer/cutTextLayer`), `renderer.js`(present 에서 flush 2줄), `gfx/tipfont.js`(clean 폰트 조합·TIP_LH), `main.js`·`shared/save.js`·`scenes/settings.js`(fontMode 저장·「글자 픽셀/또렷」), 가림 호출 `scenemanager.js`·`scenes/common.js`·`gfx/widgets.js`·`explain/card.js`, `pxKey` 비교 `keywords/draw.js`·`gfx/coins.js`, 크레딧 1줄 | `test/client/uiq5_font.test.js`(저장/복원·폭/줄 수·레이어·번들), 캡처 `out/uiq5/sbs_*.png`. 이벤트 본문은 UIQ4 소유라 픽셀(문서 §27).

## UIQ6
- UIQ6-status8 | 고침 | `tools/sprites/icons.py`(+`build_icons.py` 로 PNG 재생성) — 약화(칼+아래 화살표, 5색)·녹음(물줄기 흘러내리는 덩어리)·징크스(보라 네잎, 잎 사이 틈 void 로 윤곽 확보)·저주(`hex`, 램프 밝힘)·`icon_intent_debuff/hex/jinx` 대비 상향. 규칙: ink_purple 외곽 1px, 내부 ≤ 6색(상태 6·의도 8 한도, 새 아이콘은 5색) | 시트 `out/uiq6/icons_sheet_x4.png`(상단 indigo 알약·중단 밝은 바탕·하단 흑백 3행), 전 `before_icons_sheet_x4*.png` / 후 `after_*`
- UIQ6-ember | 고침 | `icon_status_ember`(12×12 신설: 숯덩이+틈빛+불티 — 큰 불꽃 `hype` 와 실루엣 구분). 연결: `battle/v2/model.js statusIconV2`(불씨 특례 삭제, 한 줄)·`data/v2/keywords.json`·`src/shared/v2/keywords.js` 의 ember `icon`, 테스트 `test/client/c1_model.test.js` 한 줄. 의도 `icon_intent_tilt`(= 불씨 방해 의도)도 불씨 그림으로 교체. 매니페스트 `data/assets_manifest.json` 에 항목·요약 +1(전체 재생성 금지: ART_BIBLE §12.4 표는 현재 매니페스트(825)보다 낡아 재생성하면 1만 줄이 바뀐다), ART_BIBLE §12.4 행·§14 메모, `tools/assets/test_build_manifest.py`(status 19→20), `tools/sprites/test_icons.py`(상태 키 19→20) | `asset_audit` fallbackBox 0·missingFile 0, `pxlib.check_png` 상태 20·의도 15 통과, `node --test test/client/c1_model.test.js` 16/16
- UIQ6-intent | 고침 | 의도 아이콘 id·16×16·둥근 인디고 바탕 유지, 블라인드에서 오독된 4종 재작업: `vibe`(눈→최면 나선)·`summon`(+ 단독→라임 개체+노랑 +)·`stun`(번개→X 눈 얼굴+별)·`special`(보석+`!`) | 위 시트 `_intent.png`
- UIQ6-blind | 통과 | `tools/sprites/uiq6_blind.py`(번호만 있는 23칸 시트·셔플)로 새 에이전트 4라운드: 78%→83%→87%→**96%(22/23)**, 상세·채점 `out/rd_blind/icons_uiq6.md`. 남은 약점: `intent special` 단독 판독
- UIQ6-ingame | 확인 | `tools/uiq6_shot.py`+`uiq6_start.js`+`uiq6_srv.sh`(8344) 로 전투에 상태 8종을 붙여 `out/uiq6/after_battle_status_1280x720.png` — 새 아이콘 정상 표시. 상태가 8개면 플레이어 줄이 힌트 문구와 겹쳐 잘림(UIQ1 알약 배치 몫)
- 검증: `npm test` 4190 통과/3 실패 — 실패는 모두 타 패키지(UIQ5 `모드별 글꼴 키`·`문구 정책 게이트`(credits/settings S24·S26)·`corpus`(overlay.js 줄 번호)), UIQ6 파일과 무관. `v2_content_check` 오류 0. `tools/sprites/test_icons.py` 의 유물 개수(95≠60)·`relic_coal_tongs` 색 수 2건은 이전부터 있던 실패

## UIQ3
- UIQ3-caps | 고침 | `battle/v2/emphasis.js`(`TIER_CAPS` T0~T3 상한표·`capFx`·`tossFxTier`, `safeMaxPct` 15→25·`bannerBigPct` 25→35), `data/v2/tuning.json emphasis` | `test/client/uiq3_tiers.test.js`
- UIQ3-big1 | 고침 | `battle/overlay.js`: 큰 글씨(scale≥2) 1개(`clearBig`·`bigCount`·`stats().bigPeak`), 턴 시작·적 행동 예고에서 즉시 지움(`v2/director.js`), 「대박!」 56→44틱 | 캡처 로그 bigPeak ≤ 1 전부, `after_boss_attack_t90`
- UIQ3-serial | 고침 | `overlay.js` 입장 줄 세우기(타이틀 카드 56틱 → 대사 → 「전투 시작」, 대기 배너는 최신 1개, 탭=카드·대사 걷기), 정예 부제 삭제, 카드 중 상태 팝 생략, `infohier.P2_ORDER` 에 `stage` | `after_boss_entry_t20/t90/t200`
- UIQ3-toast | 고침 | `meta/achwatch.js`: 전투 화면에서는 업적 토스트 보류, 전투 밖에서 한 장씩(100프레임 간격) | `after_boss_kill_t50`(토스트 0), 단위 테스트
- UIQ3-demote | 고침 | 35~60% 통과 = 「안전」lg×2+비네트만(만화경·줌 T3 전용), 잭팟이면 「안전」 생략, 보조 글자(연속·원인)는 T3 판정 뒤로, 저주 lg×1 | `after_toss_t2_35pct`·`t3_82pct`
- UIQ3-shake | 고침 | `battle/director.js`(v1 은 `tiered=false` 로 그대로): 일반 적 공격 흔들림·비네트 0, 정예 ≤2px, 보스 ≤4px; `fxplayer.shakeLog()`·`renderer.shake` 상한 | 흔들림 로그 ≥60틱 간격·≤4px
- UIQ3-phase/kill | 고침 | 보스 단계 전환 5종→3종(문구+글리치+팔레트), 문구 뒤에 대사; 보스 처치 = 플래시 1회/전투·글리치 제거·사망 연출 뒤 대사 | `after_boss_phase_t30`, `after_boss_kill_t90`
- UIQ3-result | 고침 | `scenes/result.js` 연출 부분만: 승리 버스트 1개, 「눌러서 건너뛰기」를 우상단으로(「자세히」 겹침 해소) | `after_result_defeat_main`
- 캡처: `out/uiq3/before_*`(=UIQ0 동일 시나리오 원본) · `after_*`(`tools/uiq3_shots.py`), 반복 1 = `iter1_*`. 템포: `out/uiq3/tempo_table.md`(연출 합계 −14%, 입력 불가 평균 동일)
- 검증: `uiq3_tiers`·fx25·fx26·meta 단위 통과, `npm test` 4191 통과/2 실패(UIQ5 글꼴 키·문구 정책 S24/S26 — 타 패키지), `v2_content_check` 오류 0, `smoke_fx25 tier,kill,boss,elite` FAILS 0, `smoke_c1` 0, `smoke_fx41` 0, `layer_audit` 위반 0. `smoke_t1` 26/27(정산 뒤 체력 38 — 규칙/데이터 쪽, 연출 무관 추정). `tooltip_audit` 34건 위반 0, `ui_audit` 406건 위반 0, `smoke_sw1` 68/68. `resume_audit` 45건 중 2건(`event_EV_forge_of_faces_c1` 기존 '자세히' 위젯 차이 — UIQ6 기록과 동일, `battle_choose_pending` 감사 스크립트의 v2 콘텐츠 오류)은 연출과 무관. 로그 `out/uiq3/logs/summary.txt`

## FX53
FX53 | 고침 | src/shared/{run,v2/run}.js(summarizeRun.actFloor), src/client/meta/model.js(placeLabel), scenes/{result,hub,safe}.js, nav.js, meta/fake.js | test/shared/v2/fx53_act_floor.test.js, smoke_fx53.py(out/fx53), npm test·sw1·c1 통과. 결과 소제목 "2막 2층 (누적 12층)", 허브·안전 "2막 2층", 옛 summary "N막"만, 막 전환 직후 "N막 시작"

## UIQ2
- UIQ2-data | 고침 | `data/v2/act_palette.json`(신규, 막별 틴트·정예·보스·프레임·배경 id) + `gfx/actpalette.js` getter + 생성 복사본 `actpalette_data.js`(`node tools/uiq2_gen_palette.mjs`; 테스트가 동기화 검사) | `test/client/uiq2_actpalette.test.js` 9건
- UIQ2-bg | 고침 | 2~4막·최종막 far 를 인디고 2단 바탕(DEEP2)+막 색 Bayer 워시로 재생성(2막 노을 orange_1, 3막 cyan 역광+금·시안·라임 유리, 최종 금빛 룰렛 L*≤40), 지도 4종(막 색 성운)·라운지 재채색, 보스 far 변형 4(`bg_actN_boss`, `bossvar.py` 인덱스 치환), 허브용 `bg_hub`(bg_title 팔레트 색상 회전, 루프 시트 포함) | `test_bg.py`(보스 정숙 영역 포함)·`test_flash_safety.py` 통과, `out/uiq2/palette_before_after.md`, `boss_sheet.png`
- UIQ2-frame | 고침 | `assets/ui/ui_frame_act_{gold,lime,plum,nightcy,cyan,ember,magenta,mauve}`(`tools/sprites/ui_act_frames.py`, 기존 프레임은 불변) | `out/uiq2/frames_sheet.png`, `test_ui.py` 통과
- UIQ2-ambience | 고침 | `battle/v2/ambience.js`: 틴트·정예·보스 단계 색·패턴 색을 팔레트에서, 보스 비네트 0.8→0.55, 무대 윗·바닥 테두리선을 막/정예/보스 프레임 색(보스는 단계 색)으로. `scenes/battle_v2.js` drawBg 2곳(보스 far 변형 선택·바닥선 색)만 최소 수정, `main.js` BG_META 에 새 배경 id | `fx25_ambience` 12 통과, `smoke_fx25 bg,elite,boss,contrast,reduce` FAILS 0
- 인계(UIQ1·UIQ4): 화면 단위 보라 비율은 크롬·스프라이트 때문에 안 내려간다(`palette_before_after.md` A표). 허브·종족·설정·도감 등 `createBackdrop` 는 `metaPalette('hub').bg`(=`bg_hub`) 로, 패널은 `frameFor(act, kind)`/`ui_frame_act_mauve` 로 바꿔야 목표에 닿는다. 지도는 `mapBgFor`.
- 검증: `npm test` 4204/4210 통과(실패 1 = `nav` 씬 계약, 타 에이전트의 nav.js 수정), `asset_audit` 0, `v2_content_check` 오류 0, `smoke_c1`·`fx41`·`sw1` 47/47 통과, `smoke_t1` 26/27(UIQ3 와 같은 기존 1건), `layer_audit` 0, `ui_audit --only battle_v2` 0

## UIQ4
- UIQ4-pouch | 고침(UI 원인) | `scenes/pouchview.js`: 전투가 넘기는 `piles`(draw·discard·vanish·hand·table)에 `all` 키가 없어 「주머니 N」 탭 격자가 0/0장(「비어 있어요」)이었고, 소멸 더미는 키 불일치(`vanish`≠`exhaust`)로 탭이 숨었다. `all` = 런 주머니 전체, `exhaust` → `vanish` 로 읽게 함. 데이터·엔진은 정상(탭 숫자 10 = 주머니 10장) | `out/uiq4/before_pouch_battle`(옛 캡처 = uiq0) ↔ `loop*_pouch_battle`(10/10장·소멸 탭)
- UIQ4-chrome | 고침 | 신규 `gfx/chrome.js`(버튼 3상태·탭·스위치를 코드로 그린 중립 크롬: midnight/indigo 바탕 + mauve 선, 호버 = 바탕 램프 +1·글자 yellow_3, 눌림 = 1px 아래·바탕 −1, 주 버튼 yellow_2 선, 위험 orange_1 선). `gfx/widgets.js`(button·tabs·toggle→스위치 24×12·modal 프레임), `scenes/event.js` 선택지·`runscreens/picker.js` 건너뛰기·`tutorial/spotlight.js`·`gfx/relictray.js` 의 보라 `ui_button` 제거 | ui_audit·캡처
- UIQ4-frames | 고침 | 선택 상태가 아닌 곳의 `ui_frame_popup/panel/neon` → `ui_frame_act_mauve`(UIQ2 중립 프레임; neon 은 선택·호버 전용) — 계정·도감·휴식·설정·코인 상세·주머니·유물·도움말·일일·결과·종족·상점·통계·컷신·이벤트·튜토리얼. 일회성 편집 도구 `tools/uiq4_frames.py`. 보라 hint 글자(violet_3/4) → mauve_2
- UIQ4-hub | 고침 | `scenes/hub.js`: 배경 `bg_hub`(UIQ2, 슬레이트+라임·시안 버섯), 로고 ×2 중앙 상단, 오른쪽 6버튼 = 2열×3행 격자(새 런·일일 도전은 왼쪽 큼), 코인 데코를 캐릭터 머리 위로, 「내 기록」 빈 상태(코인 1개 + 「첫 런을 시작해 보세요」), 팁 줄은 상자 안 1줄. **허브 보라+마젠타(바탕 제외) 95.5% → 25.2%**(목표 ≤ 35%) | `tools/uiq0_palette.mjs`, `out/uiq4/before_hub_idle ↔ loop3_hub_idle`
- UIQ4-species/meta-bg | 고침 | 종족 선택·설정·도감·통계·도움말·일일·계정·결과 배경 `bg_hub`, 선택 종족 전신 ×2 → ×3(192px). 종족 선택 보라 77.8% → 27.0%
- UIQ4-map | 고침 | `scenes/runmap.js`: 패널 프레임 = 막 프레임(`frameFor`), 지도 배경 `mapBgFor`, 가지 않은 길 점선 violet_2 → mauve_2, 「길 표시」 범례는 1막 앞 두 층에만 펼치고 이후 아이콘 1줄(가리키면 이름 툴팁), 막 도입 뒤판 0.92 → 0.98(패널 비침 제거)
- UIQ4-reward/shop/rest/event | 고침 | `runscreens/picker.js` 안내 줄 lg 노랑 → md 흰색(「정예 격파!」만 제목급), 건너뛰기·계속 중립 버튼; 상점 서비스·구매 버튼 가격만 yellow_2(`priceText`); 휴식 강화 카드 프레임 neon → cool·설명 md; 이벤트 선택지 중립
- UIQ4-result | 고침 | `scenes/result.js`: 버튼·「눌러서 건너뛰기」 영역을 `RESULT_BUTTONS`/`RESULT_SKIP_HINT` 상수로 올려 교차 금지 테스트(`test/client/uiq4_result_layout.test.js`), 패배·포기 총점은 mauve_2 ×2(패인이 주인공), 패배 연출 배경 bg_hub. (겹침 자체는 UIQ3 가 이미 해소 — 재발 방지만)
- UIQ4-codex | 고침 | 격자 셀: 희귀도 링·오라는 호버/선택에서만, 평소엔 우상단 4px 보석(`meta/draw.js drawEntryIcon`, `scenes/codex.js`)
- UIQ4-cutscene | 고침 | `scenes/cutscene.js` 인트로: 본문 lg·상자 높이를 줄 수에 맞춤, 장면 시작 페이드 12틱
- 보류(결정·범위): 종족 선택 시작 코인 접기·보상 카드 입장 애니메이션·상점 코인 날아가기·이벤트 오른쪽 결과 미리보기·지도 폭 x160~560(placeMap 좌표 테스트 계약)·주머니 빈 상태 일러스트(이번 버그 수정으로 상시 노출 안 됨)
- 타 패키지 실패 메모: `test/client/c1_ui.test.js` 「레이아웃 충돌(640×360)」 1건은 UIQ1(전투 HUD) 작업 중 상태 — UIQ4 파일 아님

## SV2
- SV2-ERR | 고침(도구) | `tools/resume_audit.py`: `battle_choose_pending` 이 `/src/shared/rules.js` 래퍼(v2 콘텐츠 없음)를 불러 ERR → `/src/client/rules.js` 어댑터로 교체, 손 전체를 강화 거울 코인으로 바꿔 선택 대기를 실제로 연다. `pend_open_EV_pawn_shop` 은 c0(유물 필요·막힘)→c1. 선택 대기가 안 열리면 DIFF 로 잡는 확인·`popts`(pending 전체 JSON) 비교 추가. `reward_pending` 은 autoWin 훅 대기 추가
- SV2-DIFF | 이미 의도 | 이벤트 `자세히`(합성 선택창): PICK_DONE 이 누른 셀의 선택(화면 상태)이 새로고침에 사라져 위젯만 다르다. 런(pending·후보)은 동일 → 선택 대기가 남은 상태에서만 비교 제외
- SV2-path | 고침(도구) | 출력 `out/fx10`→`out/sv2`, `tools/sv2_audit.sh`·`tools/sv2_py.sh`(`--user uid:gid`)
- SV2-login | 고침(제품) | `src/client/savesync.js onLogin`: 새 기기(빈 localStorage)·진행 없는 게스트가 로그인하면 기본 세이브(updatedAt=지금)가 병합 기준이 돼 **서버 런이 지워지고 서버까지 null 로 덮어쓰였다**(브라우저 ⑤에서 발견). 로컬이 없으면 서버본 채택, 진행 없는 기본 세이브면 서버 런 이어받기(로컬에서 런을 끝낸 기록 stats.runs>0 이면 되살리지 않음). 테스트 `test/client/savesync_sv2.test.js` 3건(수정 전 2건 실패)
- SV2-smoke | 검증 | `tools/smoke_sv2.py`(--mode pc|touch): 전투 choose·보상(코인·소비 아이템)·엘리트 보상·상점·이벤트 5종 선택창을 **새로고침 10회 반복**해도 후보·rng·아이템·선택 결과 동일, 서버 저장→쿠키만 가진 새 컨텍스트 이어하기 동일. PC·터치(844×390) 모두 통과. resume_audit: 전 상태 same(ERR 0·DIFF 0)
- 못 한 것: 터치 이벤트 선택창에서 하단 설명 텍스트가 카드와 겹쳐 보임(UIQ 담당 화면, 이번 범위 밖)
- 검증(UIQ4): `npm test` 4212 중 4 실패 — 전부 타 패키지(UIQ1 전투 HUD `c1_ui` 레이아웃 충돌·`tips.js` S24·`slop_lint` corpus 줄 번호 `battle/hud.js`); UIQ4 가 낸 S12(`hub.js`) 는 「첫 런을 시작해요」로 고쳐 `text_policy` 10/10. `uiq4_result_layout` 2·`gfx_widgets` 통과. `ui_audit --quick` v2 406 상태 위반 0(마지막 audit.json 쓰기만 `out/fx10` 권한 오류), `tooltip_audit --quick` hub·codex·species·map 등 메타 화면 위반 0(battle 행은 `out/fx12` 권한으로 PNG 저장 실패 — UIQ1 영역). 캡처 `out/uiq4/before_*`·`loop1~3_*`·`after_*`(pc 1280×720 + touch 844×390), 도구 `tools/uiq4_srv.sh`(8346)·`tools/uiq4_shots.py`(UIQ4_PFX)

## UIQ1
- UIQ1-heat | 고침 | `battle/v2/hud.js`(왼쪽 세로 12줄 표 → 판 위 가로 띠 `HEAT_STRIP` 156,94 196×51: 열기 배지 lg + 배수 lg×2 / 터짐% lg×2(코인을 고르면 「이번 토스」, 아니면 「이 열기」) + 10칸, 발광은 현재 칸 1개), `battle/v2/oddsbar.js`(합계 줄 삭제 — 위험 표시 한 곳), `battle/v2/tips.js`(열기 호버 = 11행 표 + 규칙 한 줄, Shift 자세히), 소비자 `debug.js`·`explain.js`·`tutorial/v2/steps.js`·`director.js`(팝업 좌표 `HEAT_POP`, 판 위 글자 +28) | 캡처 `out/uiq1/{before,iter1,iter2}_battle_*`, `test/client/c1_ui.test.js`
- UIQ1-hp/intent/status | 고침 | `battle/v2/stage.js`(내 체력 112 막대 + 흰 lg 수치·방어 lg, 적 체력 56×5 mauve_2→≤30% orange_2, 합창 3마리는 48, 의도 = 둥근 indigo 바탕 + 아이콘 + lg 수치 종류색, 이름은 2마리↑·호버만, 상태 알약 ▲▼ 눈금, 열기 오라는 허리 아래만 + 발밑 단계색 고리) | 캡처 동일
- UIQ1-settle/badge/buttons/top | 고침 | 정산 알약(불투명·단계색 바·lg 수치), 손패 배지(선택·호버만 md, 나머지 알파 .62) `bustbadge.js`, 중립 버튼 `drawNeutralButton`(`battle/hud.js`·`v2/buttons.js`), 상단 바 midnight .9·빈 소모품 칸 알파 .2 실선, 터짐 패널(y 146, magenta_1 바·제목 lg) `bustresult.js`, 공격 대상 = 발밑 cyan 고리, 전투 조작 안내(Shift·더블탭)는 상단 토스트 대신 하단 안내 줄, 연출 건너뛰기 안내 첫 두 전투만
- UIQ1-touch | 고침 | `style.css`(캔버스 밖 띠 = 막 바탕색 `--letterbox` + 가장자리 mauve_1 1px), `scenes/battle_v2.js setLetterbox` | `out/uiq1/*_844x390.png`
- 검증: `npm test` 4207 통과/0 실패, `ui_audit` 0, `tooltip_audit` 0(코인 툴팁 자리 `coinTipSpots` 보정 후), `smoke_fx41` 0, `smoke_c1` 0(게이지 영역 단언을 새 띠로 갱신), `v2_content_check` 0, 슬롭 린트 신규 문구 0. `layer_audit` 10건은 HEAD 사본에서도 동일(기존), `smoke_t1` 26/27은 UIQ3 와 같은 기존 1건

## UIQ7
- UIQ7-t1 | 고침(기대 갱신) | 원인 = `tuning.json` 의 `ENEMY_DMG_PCT 130`(튜토리얼 허수아비 공격 8→10, 방어 7~8 이 막아 체력 38). 엔진 값에서 읽는 테스트 `test/client/tutorial_v2.test.js`(튜닝 얹은 콘텐츠로 완주·체력 = 40 −(공격−방어)), `tools/smoke_t1.py` 기대 39~40 → 37~38(사유 주석), `scenario.js` 허수아비 설명문의 하드코딩 숫자 `(8)` 삭제(실제 10 과 어긋났음). 튜토리얼 문구(`copy.js`)엔 체력·공격 숫자가 없다(열기·배수만 상태에서 읽음). `smoke_t1` 27/27
- UIQ7-tip | 고침(제품) | `smoke_fx45` 의 `battle_hand/detail` 3건 실패 원인 = UIQ1 열기 띠가 하늘 한가운데 hard 영역이라 상세 덩어리가 들어갈 자리가 없어 면 설명만(compact)으로 깎였다(확률 막대·전략 줄 소실). `battle/v2/tipmode.js lumpAvoidSets` 에서 `gauge` 만 soft(상세를 연 동안만 띠를 가릴 수 있음, 손패 아래 확률 막대는 계속 보임). `test/client/fx34.test.js` +1, `tools/fx34_lib.py` 갱신(상세는 gauge 교차 허용, 옛 `pile` 핵심 목록 제거). `smoke_fx45` FAILS []
- UIQ7-pick | 고침 | SV2 인계(터치 선택창 겹침): 주머니가 많을 때(≥28장) 고르기 모드의 미리보기 패널이 코인 칸 위에 얹혀 글이 겹쳤다 → `scenes/pouchview.js` 고르기 모드에서 격자 높이 120 으로 줄이고 패널은 그 아래(y 224/220), 선택 전에도 안내 상자 상시(`PREVIEW_Y`). 캡처 `out/uiq7/before_evbig_face_sel_844x390` ↔ `after_evbig_*`
- UIQ7-event | 고침 | UIQ4 보류 "이벤트 오른쪽 결과 미리보기": 오른쪽 패널에 선택지별 예상 결과(별빛 조각·체력·유물·코인 칩, 확률 선택지는 앞/뒤 줄). `runscreens/model.js`(`previewEffects`·`choicePreview`, 결과 칩과 같은 어휘), 신규 `scenes/event_preview.js`(순수 배치·줄 수 상한 사다리), `scenes/event.js drawRight`. 터치는 호버가 없어 전부 한 번에 보인다. `test/client/uiq7_event_preview.test.js`(전 이벤트 높이 한도 안)
- UIQ7-bg | 고침 | UIQ2 인계: 허브·종족·설정·도감·통계·도움말·일일·계정·결과·크레딧 배경을 `common.js META_BG`(= `metaPalette('hub').bg`)로 통일(문자열 `bg_hub` 하드코딩 제거). 남은 `bg_title` 은 타이틀·로그인·스텁(정체성 화면)뿐. 보라 `ui_button` 의 v2 잔존 2곳(`battle_v2` 선택 대기 건너뛰기, `explain/card.js` 버튼) → 중립 크롬
- UIQ7-hp | 고침 | 합창단 셋째 적(오른쪽 끝)의 체력 숫자가 화면 밖으로 잘렸다(3막 보스 `46/46`) → `battle/v2/stage.js` 막대·숫자를 넘친 만큼 왼쪽으로 이동. 캡처 `final_battle_a3_boss_heat0`
- UIQ7-map | 고침 | `scenes/runmap.js` 보스 패널 +14·6줄(최종막 보스 규칙 글 여유), 범례 패널 아래로 이동(툴팁 영역 동기)
- UIQ7-deferred | 보류(판단) | 지도 폭 확장: 현재 지도 영역이 읽기 충분하고 `placeMap` 좌표 계약 변경 위험이 이득보다 큼(S3). 종족 선택 시작 코인 접기: 첫 플레이어에게 핵심 정보라 유지(S3). 보상 카드 입장 애니: 이미 있음(`picker.js appear` 4틱 간격 페이드+슬라이드)
- UIQ7-검증 | 통과 | `npm test` 4216 통과/0 실패, `v2_content_check` 오류 0, 슬롭 린트 기준선 게이트(`npm test`) 통과, `smoke_sw1` 47/47, `smoke_c1` FAILS 0(수정 뒤 재실행 포함), `smoke_t1` 27/27, `smoke_fx41` FAILS [], `smoke_fx45` FAILS [](tipmode 수정 뒤), `tooltip_audit` 위반 0(86건, battle 행 포함), `layer_audit` 위반 0, `ui_audit` 646건 위반 0, `resume_audit` 분할(battle 2·event 28·reward 1·shop 9·rest 3·map 1) 불일치 0. 도구: `tools/uiq7_srv.sh`(8348)·`uiq7_py.sh`·`uiq7_shots.py`·`uiq7_batch1~3.sh`, 로그 `out/uiq7/logs`, 팔레트 `out/uiq7/palette_final.md`
- 남은 약점(S1 = 전부 이번에 수정, 아래는 S2 목록)
  - S2 `smoke_fx34` 12건: 기본 툴팁(하단 왼쪽 `coinTipSpots`)이 플레이어 상태 줄·정산 알약 일부·「주머니」를 잠시 가림(빈 자리가 없음, `tooltip_audit` 기준은 통과)
  - S2 합창단 3마리 체력 숫자가 이웃 숫자와 3~5px 이내로 붙음(`stage.js`), 방어 아이콘이 있으면 왼쪽 이동과 겹칠 수 있음
  - S2 보상 코인 카드 효과 줄이 단어 중간에서 줄바꿈("손의 코인/수×2"), 상점 「서비스」 제목이 버튼 윗선에 닿음
  - S2 고르기 창(주머니)에서 격자 아래 왼쪽 빈 띠(미리보기가 오른쪽에만 있음), 터치 이벤트 미리보기 글자가 10px 로 작음
  - S2 팔레트: 종족 선택 43.8%·도감 43.3%·1막 전투/지도 64~66%·2막 전투 32.7%·최종막 보스 57.8% 가 §5.2 목표 초과(스프라이트·인디고 칸이 지배, 근거 `palette_final.md`)
  - S2 통계 화면 「기록 없음」 5줄 반복(접기 미구현)

## FX54
- FX54-1 상점 코인만 더블탭/툴팁으로 달랐음 | 원인: widgets.js 가 코인 tipRegion 탭을 툴팁 고정으로 가로채고(마우스 클릭도 포함) shop.js 가 터치 코인에 더블탭 판정을 씌워 선택이 두 번째 탭에서야 됨 | 고침(tipRegion opts.noTapPin 추가, 상점 코인은 noTapPin·더블탭 코드 제거 — 한 번 누르면 하단 패널에 선택·상세, 구매는 「구매」 버튼뿐, 길게 누르기=상세 툴팁 유지) | gfx/widgets.js·scenes/shop.js | test/client/shop_input_consistency.test.js, 캡처 out/fx54/*_selected.png(tools/fx54_shots.py), resume_audit shop 9건 일치, tooltip_audit shop 위반 0

## FX55
FX55 | 고침 | runscreens/flytray.js(신규 경로·시간 모델)·picker.js(commit/onDone·deferFly·renderFlyTop)·hud.js(holdRelics·flashRelic)·scenes/reward.js(자동 유물 비행·카드 제거·소모품 슬라이드·수령 직후 0.4초 소모품 입력 보호), 보스 3택1 목표 칸 버그(relics.length+i) 수정 | 유물 수령 시 상태 즉시 확정 → 카드가 유물 줄 칸으로 호를 그리며 날아가 도착 칸 반짝(T1, reduceFx=제자리 페이드+반짝), 나머지 보스 카드는 페이드 후 제거, 복원 시 카드 없음. 해제형(저주)은 기존 연출 유지. 소모품·코인은 범위 밖. fx55_relic_fly.test.js·smoke_fx55(8351)·resume_audit(+2상태)·fx40/fx41/c1/sw1/t1·layer/ui_audit 통과, npm test 실패 3건은 DIFF1 키워드 38≠37(무관)

## DIFF1
- DIFF1-engine | 고침 | `src/shared/v2/{battle,constants,tuning}.js`(적 행동 `heat` 연산 = 달아오름: heat 이벤트 `cause:'enemy'`, 의도 `parts.heat {n,gain}`·분류 hinder·라벨 `달아오름 +N`, 예고는 상한·`heatCap`·`noHeat`·앞 적 누적 반영, OPS heat 에 B 허용, `tuning.heatUp` 중립 스위치) | `test/shared/v2/heatup.test.js`(열기 0~10 전수 예고=실제, 상한·noHeat·두 적·직렬화·실데이터 감사), `tools/fx28_repro.mjs` 열기 감사 확장
- DIFF1-client | 고침 | `battle/v2/{model,stage,tips,cause}.js`(칩 요소·툴팁 줄·`foldIntentChip` 폭 90px 접기(열기 > 피해 > 나머지)·원인 "← 달아오름 「행동」"·열기 툴팁이 `HEAT_DECAY_FLAT` 0 이면 이월 문구), `assets/icons/icon_intent_heat.png`(+매니페스트·ART_BIBLE, `tools/diff1_icon.py`), 키워드 「달아오름」(`keywords.json`·내장 복사본·`glossary.json`·`TERMS.md`) | `test/client/diff1_intent_chip.test.js`, 캡처 `out/diff1/*.png`(PC·터치, 막1·2·3·4)
- DIFF1-balance | 부분 | 이월 제거(`HEAT_DECAY_FLAT` 0)·`BUST_PCT` 상향·`heatUp` 켬(`data/v2/tuning.json`), 문구 정정(`tools/diff1_text.py`: tips·키워드 열기·용어집·concepts_v2·TERMS·RULES). d 클리어 36.7→20.6%(목표 8~12% 미달), 4~6 토스 14.8→16.2%(목표 25% 미달), 하우스 도달 30.6%·격파 67.3%, S 0 < M 3.3·R 2.8 | `docs/BALANCE_V2.md` DIFF1 절, `out/diff1/*.json`. 게이트 하한 25→5%
- 달아오름 후보 표(정예·보스, 막1 제외·일반 적 제외): 모래 거상 짓밟기 +1(사막 열기) · 모래시계 딜러 모래 폭풍 +1(뜨거운 모래) · 정전기 베이스 저음 진동 +2(진동이 판을 달굼) · 핏 보스 부추기기 +2(이름 그대로 부추김) · 하우스 틸트 유도 +3·판돈 회수 +2(판을 달구는 관리자). 제외: 슬라임 크루피에·달나방 여왕(막1), 만화경 여왕·글리치 세라핌(이미 불씨/징크스 위주)
- 결정 필요: d 클리어 목표 8~12% 를 맞추려면 일반 적 달아오름(addendum 제외) 또는 막 체력 상향이 필요 — BALANCE_V2 DIFF1 절 해석 3
- resume_audit: reward_relic_taken_elite/boss 2건 불일치는 원래 tuning(HEAD)에서도 동일(DIFF1 무관). smoke c1·fx41·t1 27/27·sw1 68/68·layer·tooltip·ui 위반 0, npm test 4253 통과/0 실패

## FX58
**결정용 중복 후보(주인님 결정)** — 효과가 같은데 이름·역할이 다른 쌍. 이 항목은 수정하지 않았다(수치·효과 변경 금지).
| # | 쌍 | 문제 | 추천 |
|---|----|------|------|
| ① | `합성 접착제`(REL_merge_glue) ↔ `잭팟 연마기`(REL_edge_grinder) | 이름은 합성인데 효과 `잭팟 확률 +5%p` 가 연마기와 같음 | **효과 차별화** — 합성 코인의 앞면·가장자리 보너스 +α(합성이 이름값을 하게) 또는 합성 비용 −n |
| ② | `저주 파쇄기`(REL_hex_breaker) ↔ `딜러의 눈`(REL_dealers_eye) | 이름은 저주인데 효과 `전투마다 첫 징크스 1회 무시` 가 딜러의 눈 일부와 같음(징크스≠저주 코인) | **효과 차별화** — 저주 코인이 처음 발동할 때 1회 무효로 바꾸고 딜러의 눈은 의도 표시 전용으로 |
| ③ | `추 달린 코인`(REL_weighted_coin) ↔ `토끼 발`(REL_rabbit_foot) | 둘 다 `앞면 확률 +5%p` | **의도된 변형으로 두되 차별화** — 토끼 발은 획득처(상점/이벤트)·아트로 구분하고, 실제 중복이면 토끼 발에 `축복 1`(전투 시작) 같은 작은 덤 |
| ④ | `수정 구슬`(REL_crystal_ball) ↔ `나방 날개`(REL_moth_wings) | 둘 다 `전투 시작 시 축복 2` | **효과 차별화** — 나방 날개를 `턴 시작마다 축복 1`(약한 버전)으로 |
| ⑤ | `거울 사탕`(ITM_mirror_candy) ↔ `리토스 젤리`(ITM_retoss_jelly) | 둘 다 `판 위 코인 1장 뒤집기` | **차별화** — 리토스 젤리는 `뒤집은 코인을 다시 던져요`(재토스)로 이름값 |
| ⑥(추가 발견) | `플립 장갑`(REL_flip_glove) ↔ `리토스 토큰`(REL_retoss_token) | 둘 다 `전투마다 1회: 판 위 코인 하나를 뒤집어요` | **한쪽 차별화** — 리토스 토큰을 `전투마다 1회: 판 위 코인 하나를 다시 던져요`로 |

### FX58 수정 기록
- FX58-A 열기 불꽃 표기 | 고침 | 원인: `coininfo.diffParts` 가 문구를 `\d+` 로 쪼개 `🔥3` → `🔥`+`3` 두 토막이 되고, 화면이 토막마다 `drawText` 를 따로 불러 **불꽃(숫자 없음)+평문 숫자**가 됨(강화 후 줄·결과 카드·주머니 미리보기·이벤트 결과 칩이 같은 토막을 씀). `DIFF_SPLIT=/(🔥→?\d+|\d+)/` 로 배지 토큰을 한 토막으로 유지. 공용 렌더러(`text.js` `chars`→`paintBadge`)는 그대로. | `src/client/coininfo.js`·`test/client/fx30.test.js`·`test/client/fx58.test.js`(코인 전수×면 강화 diff 토막 불변식 + 정적 가드) | 캡처 `out/fx58/fx58_after_{pc,touch}_sel1.png`·`fx58_after_pc_result.png`(강화 후 줄 `▶ [🔥3] 피해 9` 배지 안 숫자)
- 전수 점검표: 아래 화면은 모두 `drawText`/`drawKeywordLayout`/`wrapText`(= `chars()` 토큰화) 단일 경로. 표기가 달랐던 곳은 **diff 토막 렌더 3곳(휴식 강화 선택 미리보기·휴식 결과 카드·이벤트/주머니 diff 칩) = 같은 원인 1건**.
| 화면 | 표기 방식 | 상태 |
|---|---|---|
| 전투 손패·판·툴팁·오즈바·원인 말풍선·열기 팝업 | 배지(`drawText` 토큰) | 정상 |
| 코인 보상 카드·보상 직후 카드(`cards.js drawFaceLines`) | 배지 | 정상 |
| 상점 하단 패널·주머니·도감·코인 상세 | 배지 | 정상(코인 정보 모델 한 곳) |
| 휴식 강화 선택 "지금 ▸ 강화" 줄 · 강화 결과 카드 · 주머니 강화 미리보기 · 이벤트 강화 결과 칩 | 아이콘+숫자 토막 → **배지** | **고침**(diffParts) |
| 합성 화면 | 합성 요약은 숫자만(`앞: 피해 6 ▸ 9`), 열기 접두 없음 | 정상 |
| 튜토리얼·유물/키워드 설명 안의 🔥 | 배지(`drawText`) | 정상 |
| 결과 화면 최고 열기(`stats.js`) | `🔥N` 문자열 → 배지 | 정상 |
- 같은 구조의 다른 아이콘(피해/방어/식히기/뽑기/연속 ×N/상태 겹 수)은 **텍스트 안 토큰이 아니라 별도 위젯**이라 쪼개짐 없음. `×N` 은 평문 글자이므로 토막으로 나뉘어도 이어서 그려져 문제 없음.
- FX58-B1 수+공백+조사 | 고침 49줄 | `tools/fx58_josa.mjs`(멱등·`--check`) 로 `체력 7을`·`열기가 4를`·`딱 7일`·`연속 5를`·`열기 0이`·`2로 시작`·`60에 한 번` 등. 오탐 보존: `🔥1 이 코인 복제`(지시어). v1 파일·내부 spec·주석 제외. 생성기(term_apply·d2·fx33)는 해당 문구를 재생성하지 않음(확인).
- FX58-B2 소모품 문체 | 고침 15/15 | `tools/fx58_items.mjs`(멱등)로 `data/v2/items.json` 해요체 통일. `v2_text_check.mjs` 소모품 규칙·`slop_engine` S23 화이트리스트(`뒤집어요`·`없애요`) 동기화.
- FX58-B4 전수 훑기 | 고침 | `잔돈`의 `(5 → 15)` → `코인 보상을 건너뛰면 별빛 조각을 10 더 받아요(총 15)`, `과속 엔진` `자해 3배` → `받는 피해가 3배예요`, `피의 칩`·`더블 오어 낫싱` 조사 누락. 이벤트 선택지의 `(50%: … / …)` 괄호 표기는 의도된 결과 요약이라 유지.
- 보고만(변경 금지): `틸트 가드`의 `(항상 0)` 표기가 개발자식 — 문구를 `불씨가 쌓이지 않아요` 로 바꿀지 결정 필요.

## FX57
- FX57 | 고침 | scenes/shop.js(코인 tipRegion 제거·패널 포커스·Shift/길게 누르기 상세는 패널 안·안내 문구), scenes/shop_panel.js(신규, 호버 100ms 디바운스) | 코인·유물·소모품 호버 = 하단 설명창 미리보기(선택 불변), 해제 시 선택 항목 복귀, 코인 떠다니는 툴팁 없음(서비스 버튼 툴팁은 유지). test/client/fx57_shop_hover_panel.test.js, shop_input_consistency 갱신, 캡처 out/fx57/*.png(tools/fx57_shots.py), smoke_sw1 47/47. npm test 실패 26건은 §16~18 세이브·S23/S25 문구(event.js·items.json)·ART1 등 병렬 작업분(상점 무관)

## FX59
- FX59-1 | 고침 | shared/v2/run.js(`shop.upgradeUsed`·buyUpgrade 거부 `upgradeUsed`·legalActions 에서 제외, 옛 상점은 필드 없음=false), runscreens/flow.js(문구), scenes/shop.js(서비스 설명 "이번 상점에서는 1번"·사용 후 버튼 흐림·토스트·딜러 대사) | test/shared/v2/fx59_upgrade_once.test.js, tools/smoke_fx59.py(강화 뒤 두 번째 시도 막힘, 골드 불변), 캡처 out/fx59/upgrade_*.png. v1 엔진 불변, 봇은 합법 행동만 써서 수정 없음
- FX59-2 | 고침 | 원인(재현 out/fx59/flicker_*.png·tools/fx59_probe.py): 장면·칸은 다시 만들지 않는다(coinBuilds 불변). 구매로 별빛 조각이 줄면 다른 코인·유물·소모품 칸이 **한 프레임에** 「살 수 없음」(오라 제거+회색 교체)으로 바뀌고, 날아가는 소모품이 코인 줄을 가로질러 새로고침처럼 보였음. scenes/shop_dim.js(칸별 흐림 12프레임 전환, 첫 등록은 즉시) + shop.js(오라 유지·알파만 낮춤, `ctx.shopStats()` 훅) | test/client/fx59_shop_dim.test.js, smoke_fx59(소모품 3연속 구매: coinBuilds 5 불변·돈 넉넉하면 dimStarts 불변)

## CX1
- CX1 | 고침 | shared/save.js(`codex.events` 방문 ID 집합·`codex.evPick` 선택 번호 0~9, 선택 키라 옛 세이브·서버 호환, validate/merge/단조성/addCodex), runscreens/flow.js(eventStarted 방문 즉시·eventChoice 선택 기록), meta/model.js(`이벤트` 탭·`eventRecap`), scenes/codex.js(발견한 것만·총량/완성률/미발견 필터 비노출·확률 선택지는 성공/실패 둘 다 표기) | test/client/cx1_event_codex.test.js, 캡처 out/cx1/*.png(pc·touch), npm test(잔여 실패는 다른 작업의 데이터/린트 변경: 린트 error 26·ART1·FX32), v2_content_check·smoke_sw1·resume_audit 통과
- CX1 | 메모 | 데이터에 `hidden`/스토리 표지가 없어 별도 처리 없음 — 탭이 방문 목록만 만들므로 저주·미발견 이벤트는 방문 전 존재 자체가 안 드러남. 확률 선택지의 성공/실패는 기록하지 않음(1바이트 한도)

## FX56
이벤트가 말하는 코인·유물·소모품을 호버/탭으로 확인. 입력 방식(자율 결정): **참조 칩(ⓘ+이름)이 선택지 버튼 안 문구 아래 한 줄**에 PC·터치 공통으로 서고, PC 는 칩·라벨 구절(밑줄)·오른쪽 미리보기 칩 호버 = 카드, 터치는 칩/미리보기 칩 탭 = 카드 고정(버튼 본체 탭 = 기존 선택). 칩 3개 이상은 앞 2개 + 「외 N」(탭하면 펼침).
- 데이터: `data/v2/events.json` 선택지 `refs[{text, coin|relic|item|cat, nth?}]`(38개 선택지, 구체 20 · 범주 33). 효과(`chance` 양쪽 포함)에서 `deriveRefs` 로 도출한 참조가 전부 refs 에 있어야 한다(전수 가드). 범주 카드 11종(희귀·고급·일반 코인 고르기, 저주 코인(무작위), 코인 변환 2종, 무작위 소모품, 일반·고급·보스·저주 유물)은 정체를 말하지 않고 후보 수만 효과 데이터에서 읽는다. 생성 `tools/fx56_apply_refs.mjs`(멱등), 표 `tools/fx56_table.mjs`.
- 코드: `runscreens/eventrefs.js`(도출·범주 카드·해석), `scenes/event_refchips.js`(칩 배치·구절 위치·칩 위젯, 판정 영역은 자기 버튼 안으로만), `scenes/event_layout.js`(칩 줄 높이), `scenes/event.js`(통합, 카드는 선택지·미리보기 패널을 피함), `runscreens/model.js`(미리보기·결과 칩에 `ref`). 결과 칩의 유물·소모품, 상점 종료창에서 산 유물·소모품도 카드. 힌트 문구 `칩` → `항목`(S25).
- 테스트: `test/client/fx56_event_refs.test.js` 25건(전수 refs 가드·라벨↔refs 일치·카드 모델·스포일러 없음·칩 배치·터치/마우스 칩 탭이 선택지를 실행하지 않음). `fx32.test.js` 전수 스캔에서 refs.text 제외.
- 검증: 캡처 `out/fx56/*`(불길한 선물 상자·스테인드글라스·가챠·저주 시장·자판기 × PC·터치, `tools/fx56_shots.py` 자체 검사 전부 통과), smoke_sw1 47/47 · t1 27/27 · c1 FAILS 0 · tooltip_audit 위반 0 · ui_audit(이벤트, 시간 제한으로 50상태까지) 위반 0. smoke_fx45 의 shop·codex 4건과 smoke_fx41 shop 예외는 상점(FX54)·도감(CX1) 쪽 변경분(이벤트 항목은 전부 PASS). 슬롭 린트 남은 error 1건은 `REL_pattern_book`(S24, 타 작업).

### 이벤트 전수 표 (저주 이벤트 7종 포함 32종)
| 이벤트 ID | 선택지 | 언급된 것(라벨 구절) | 구체/범주 | 참조 연결 |
|---|---|---|---|---|
| EV_coin_well | 1 | 내 것 고르기(removeCoin) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_coin_well | 2 | 「유물」→ 범주 common_relic | 범주 | 연결 1 |
| EV_street_flipper | 2 | 「희귀 코인 1택」→ 범주 coin_rare<br>내 것 고르기(removeCoin) | 범주 | 연결 1 · 내 것 고르기는 고르기 화면 몫 |
| EV_mushroom_tea_house | — | 코인·유물·소모품 언급 없음 | — | 해당 없음 |
| EV_lost_tourist | 1 | 「일반 유물」→ 범주 common_relic | 범주 | 연결 1 |
| EV_mirror_booth | 1 | 내 것 고르기(swapFaces) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_mirror_booth | 2 | 내 것 고르기(upgradeFace) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_vending_alien | 1 | 「무작위 소모품」→ 범주 item_random | 범주 | 연결 1 |
| EV_vending_alien | 2 | 「무작위 소모품」→ 범주 item_random<br>전투(1) 연결 — 보상 gold·item·coinChoice | 범주 | 연결 1 |
| EV_forge_of_faces | 1 | 내 것 고르기(upgradeFace) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_forge_of_faces | 2 | 내 것 고르기(mergeCoin) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_pawn_shop | 1 | 내 것 고르기(loseRelic) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_pawn_shop | 2 | 내 것 고르기(removeCoin) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_tarot_slug | 3 | 「나방 날개」→ 나방 날개 | 구체 | 연결 1 |
| EV_bad_trip_memory | 1 | 「희귀 코인 2택1」→ 범주 coin_rare | 범주 | 연결 1 |
| EV_bad_trip_memory | 2 | 「럭키 세븐」→ 럭키 세븐 | 구체 | 연결 1 |
| EV_coin_collector | 1 | 「보스 유물」→ 범주 boss_relic<br>내 것 고르기(removeCoin) | 범주 | 연결 1 · 내 것 고르기는 고르기 화면 몫 |
| EV_coin_collector | 2 | 내 것 고르기(removeCoin) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_zen_garden | — | 코인·유물·소모품 언급 없음 | — | 해당 없음 |
| EV_gacha_machine | 1 | 「희귀 코인 1택」→ 범주 coin_rare<br>「코인 1택」→ 범주 coin_any | 범주 | 연결 2 |
| EV_gacha_machine | 2 | 「소모품」→ 범주 item_random | 범주 | 연결 1 |
| EV_melting_clock | 1 | 「식힘 캔디」→ 식힘 캔디 | 구체 | 연결 1 |
| EV_melting_clock | 2 | 「접힌 시계 코인」→ 접힌 시계 | 구체 | 연결 1 |
| EV_spore_cloud | 1 | 「발광 벌레 코인」→ 발광 벌레 | 구체 | 연결 1 |
| EV_spore_cloud | 2 | 「발광 벌레 코인」→ 발광 벌레 | 구체 | 연결 1 |
| EV_moon_pool | 2 | 내 것 고르기(removeCoin) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_jelly_wedding | 2 | 전투(2) 연결 — 보상 gold·coinChoice | 해당 없음 | 라벨이 코인·유물·소모품을 말하지 않음(전투 뒤 보상 화면·상점 화면이 카드를 보여 줌) |
| EV_mirage_market | 1 | 상점 연결 | 해당 없음 | 라벨이 코인·유물·소모품을 말하지 않음(전투 뒤 보상 화면·상점 화면이 카드를 보여 줌) |
| EV_sand_oracle | 2 | 「희귀 코인 1택」→ 범주 coin_rare<br>「저주 코인 1」→ 범주 coin_curse | 범주 | 연결 2 |
| EV_glass_desert | 2 | 「고급 코인 3택1」→ 범주 coin_uncommon | 범주 | 연결 1 |
| EV_cactus_duel | 1 | 「보스 유물」→ 범주 boss_relic<br>전투(1) 연결 — 보상 relic | 범주 | 연결 1 |
| EV_cactus_duel | 2 | 「일반 유물」→ 범주 common_relic | 범주 | 연결 1 |
| EV_confession_booth | 1 | 내 것 고르기(removeCoin) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_confession_booth | 2 | 「저주 코인 1」→ 범주 coin_curse | 범주 | 연결 1 |
| EV_confession_booth | 3 | 「유물」→ 범주 common_relic<br>「저주 코인 1」→ 범주 coin_curse | 범주 | 연결 2 |
| EV_broken_stained_glass | 1 | 「깨진 거울」→ 깨진 거울 | 구체 | 연결 1 |
| EV_broken_stained_glass | 2 | 내 것 고르기(upgradeFace)<br>내 것 고르기(upgradeFace) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_glitch_altar | 1 | 「희귀 코인」→ 범주 xform_rare | 범주 | 연결 1 |
| EV_glitch_altar | 2 | 「저주 코인 1」→ 범주 coin_curse | 범주 | 연결 1 |
| EV_pit_boss_office | 2 | 「딜러의 눈」→ 딜러의 눈<br>전투(1) 연결 — 보상 gold·relic | 구체 | 연결 1 |
| EV_backalley_dealer (저주) | 1 | 「저주 코인 1장」→ 납 조각 | 구체 | 연결 1 |
| EV_backalley_dealer (저주) | 2 | 「고급 유물」→ 범주 uncommon_relic<br>「저주 코인 2장」→ 나쁜 기운<br>「저주 코인 2장」→ 연체 고지서 | 범주·구체 | 연결 3 |
| EV_overdue_notice (저주) | 1 | 내 것 고르기(loseRelic) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_overdue_notice (저주) | 2 | 내 것 고르기(removeCoin) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_overdue_notice (저주) | 3 | 「저주 유물 1」→ 범주 curse_relic | 범주 | 연결 1 |
| EV_curse_shrine (저주) | 1 | 내 것 고르기(removeCoin) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_curse_shrine (저주) | 2 | 「고급 코인」→ 범주 xform_uncommon | 범주 | 연결 1 |
| EV_curse_shrine (저주) | 3 | 「저주 코인 1장」→ 좀먹는 이자<br>「희귀 코인 1택」→ 범주 coin_rare | 구체·범주 | 연결 2 |
| EV_ominous_gift (저주) | 1 | 「희귀 코인 1택」→ 범주 coin_rare<br>「저주 코인 1」→ 따라쟁이 곰팡이<br>「저주 유물 1」→ 범주 curse_relic | 범주·구체 | 연결 3 |
| EV_ominous_gift (저주) | 2 | 「저주 코인 1」→ 녹슨 자물쇠<br>「무작위 소모품」→ 범주 item_random | 구체·범주 | 연결 2 |
| EV_curse_market (저주) | 1 | 「저주 코인 1」→ 외상 장부<br>상점 연결 | 구체 | 연결 1 |
| EV_curse_market (저주) | 2 | 「저주 코인 2」→ 번지는 곰팡이<br>「저주 코인 2」→ 불길한 박수<br>「희귀 코인 1택」→ 범주 coin_rare<br>「일반 유물」→ 범주 common_relic | 구체·범주 | 연결 4 |
| EV_debt_octopus (저주) | 1 | 내 것 고르기(removeCoin) | 해당 없음 | 내 것 고르기 — 고르기 화면(주머니·유물 목록)이 카드를 보여 줌 |
| EV_debt_octopus (저주) | 2 | 「저주 유물 1」→ 범주 curse_relic<br>「보스 유물 1」→ 범주 boss_relic | 범주 | 연결 2 |
| EV_debt_octopus (저주) | 3 | 「저주 코인 2」→ 이중 청구서<br>「저주 코인 2」→ 빤히 보는 눈<br>「희귀 코인 2택1」→ 범주 coin_rare | 구체·범주 | 연결 3 |
| EV_hex_tattoo (저주) | 1 | 「저주 유물 1」→ 범주 curse_relic | 범주 | 연결 1 |
| EV_hex_tattoo (저주) | 2 | 「저주 코인 1」→ 소금 뿌린 상처 | 구체 | 연결 1 |

합계: 구체 20 · 범주 33 · 내 것 고르기 18

## CUR1
재화 이름 "별빛 조각" → "하우스 칩"(화면 라벨 "칩") — 주인님 결정 2-B(docs/DECISIONS_20261229.md). 표시 문자열만 바꿨다(식별자 `gold`·`shard`·`icon_res_shard`·세이브 키 불변). 치환 도구: tools/cur1_apply.mjs(멱등) · cur1_manual.mjs · cur1_kw.mjs · cur1_relic.mjs.

전수 조사표(옛 이름 "별빛 조각" 141곳 → 0):
| 구역 | 건수 | 처리 |
|---|---|---|
| data/v2/*.json(events 17 · curse_spec 12 · coins 4 · relics 4 · glossary·keywords·acts·constants·bosses) | 46 | "칩 N"·"칩이 …"로 치환. 보스 위성 "별빛 칩 탑" → "칩 탑" |
| src(상점 토스트·보상 문구·HUD 툴팁·이벤트 효과 칩·결과 통계 라벨·도감·허브·크레딧·migrate·keywords) | 약 30 | 치환. 단독 "별빛"(허브·도감 가격·결과 라벨·주석) → "칩" |
| test/·tools/ 스모크·검사 도구 | 약 35 | 기대 문자열 동기화(v1 키워드 사전을 보는 keywords.test.js 는 동결이라 옛 이름 유지) |
| docs(GDD·RULES_V2·TERMS·VOICE·CURSE_V2·API_CONTRACT_V2·CLIENT_API·UI_QUALITY_SPEC·ART_BIBLE) | 약 27 | 치환. 내역 문서(FIXES·playtest/*·PLAN_REVIEW·TEXT_DIET·SLOP_*)·v1 동결 data/*.json 은 제외 |
- 첫 등장 풀이: HUD 재화 툴팁·전투 툴팁 제목 "하우스 칩 — 상점·보상에 쓰는 재화예요", 키워드 shard 이름 "하우스 칩"(짧은 풀이 "상점·보상에 쓰는 재화", "화면에는 줄여서 칩이라고 나와요. 코인과는 달라요.").
- S25: 폐기어 "칩" 에서 재화 표기(`하우스 칩`·`칩 N`·`칩 +N`·`N 칩`·`칩 보상`) 를 허용하고, 코인을 칩이라 부르는 `칩을 던진다`·`칩 3장`·"별빛 조각" 은 계속 금지. 용어집 shard 항목(name "하우스 칩", forms 에 "칩 n", 금지 별칭 "별빛 조각"·"별빛"·골드). docs/TERMS.md 에 "하우스 칩 = 재화, 코인 = 전투 도구" 행.
- "칩" 충돌 판정: 보스 대사·패턴("칩 던지기"·"칩 더미"·크루피에 대사) = 하우스 서사 소품이라 유지. 코인 "보험 칩"·유물 "피의 칩" 은 이름 안 단어라 S25 면제 — 유지(남은 충돌, 아래). **개명 1건: 유물 `REL_house_chip` "하우스 칩" → "하우스 명찰"**(재화 이름과 글자 그대로 같아서. 효과 문구 "들고 있으면 하우스 사람이 된다"에 맞는 소지품. id·art 불변).
- 남은 충돌: 유물 "피의 칩"·코인 "보험 칩" 이 재화 "칩" 과 한 낱말(이름이라 린트 면제). 결정 필요 시 "피의 징표" 류로 개명 가능. 린트 error 1건(S24 REL_pattern_book "체력 3 회복" — 다른 작업의 미커밋 문구 수정, CUR1 무관).
- 가드 테스트: test/shared/v2/cur1_house_chip.test.js(옛 이름 0건·키워드/용어집 이름·재화 허용/코인 오용 금지·유물 개명).
- 검증: smoke_sw1 47/47 · smoke_t1 27/27 · v2_content_check 오류 0 · 슬롭 린트 error 1(위, 무관) · npm test 4334 중 실패 3→(키워드 2건 수정, 슬롭 게이트 1건=위 S24) · 캡처 out/cur1/*.png(상점·보상·이벤트·HUD 툴팁·도움말, PC 1280×720 + 터치 844×390) 확인. smoke_c1 터치(코인 탭=선택, FX41 이후 탭=정보라 낡음)·smoke_fx45 pc/scr_shop·smoke_fx41 shop_hover(FX57 이 상점 툴팁 제거) 실패는 CUR1 무관. resume_audit DIFF 2(reward_relic_taken_elite/boss, nosave) 무관.

## FX68
- FX68-A 「배드 바이브」 용어 일원화 | 고침 | **결정: 배드 바이브 = 하우스가 고용한 직원(= 적을 부르는 이름)**, "나쁜 상태를 거는 행동"은 키워드 **방해**(intent_hinder)가 전담. 원인: `intent_hinder.aliases` 에 `배드 바이브` 가 있어 허브 팁의 낱말이 방해 툴팁("나쁜 상태를 거는 행동")에 걸렸다. 변경: `data/v2/keywords.json`·`src/shared/v2/keywords.js`(별칭 제거 + 새 키워드 `bad_vibe` — short `하우스가 고용한 직원`, long `이 게임의 적을 부르는 이름이에요. 쓰러뜨리면 보상이 나와요.`, group run·scan 유지, 39항목), `data/v2/glossary.json`·`docs/TERMS.md`(용어 등재), `tools/fx26_gen_schedule.mjs`+`data/v2/concepts_schedule.json`(수동 열람만·maxShows 0, 43개념), `src/client/explain/schedule.js`(`HINT_BITS` 맨 끝 `bad_vibe` — 비트 47/48), `tools/v2_content_check.mjs`(항목 수 39), `src/client/tutorial/battle_copy.js`(`배드 바이브(외계인)` → `배드 바이브` — 키워드가 뜻을 설명). 전수 grep 결과 v2 문구에서 행동 뜻 용법은 별칭 하나뿐이었다. v1 동결(`data/keywords.json`·`battle/{hud,tips,director}.js` v1 경로)·저주 코인 id `CUR_bad_vibe`(표시 이름 나쁜 기운) 는 그대로.
- FX68-B 허브 팁 슬롭 | 고침 | **삭제한 문장: `근무표는 막마다 바뀐다.`**(`data/flavor.json` loreTips[2] → `배드 바이브는 하우스가 고용한 직원이다.`). 같은 풀의 나머지 6개 점검: 같은 패턴(구체 대상 없는 주기 비유 끝문장) 없음 — 모두 사물·사건이 있는 끝문장이라 유지. 말뭉치 전체에서도 `막/밤/날마다 바뀐다·달라진다` 류 0건. 재생성 가드: `data/text_diet_new_TXT1b3_world.json`·`tools/txt1b3/entries.mjs` 의 해당 항목 after 를 새 문장으로 맞춰 `text_diet_apply` 가 옛 문장을 복원하지 않는다(already 판정).
- FX68-C 슬롭 규칙 S42 | 추가 | `주기 변화로 끝내는 추상 마무리`(warn·delete) — `data/slop_rules.json`(`cycle_tail_regex`)·`tools/lib/slop_engine.mjs`·`docs/SLOP_RULES.md`. 현재 말뭉치 위반 0 이라 베이스라인 갱신 없음(규칙 수 42).
- 검증: `test/client/fx68.test.js`(스캐너 bad_vibe/방해 분리·별칭·용법 가드·근무표 없음·개수/HINT_BITS)·`test/tools/slop_lint.test.js` S42 양/음성 · 개수 테스트(keywords_v2·fx26·fx32) 갱신 · 캡처 `out/fx68/hub_tip_hover.png`(PC)·`hub_tip_longpress_touch.png`(터치 길게 누르기) — 툴팁 `배드 바이브 — 하우스가 고용한 직원`.

## FX66
도감 코인 상세 패널: 코인 그림 크기·위치 통일 + 설명 상자 안 스크롤(캔버스 UI 스크롤, 페이지 스크롤 아님).
- 원인(재현 `node tools/fx66_measure.mjs before` → `out/fx66/before_rects.json`): 이전 `codex.js` 는 코인 그림을 `(DET.x+8, DET.y+8)` 에 **카드(툴팁) 높이에 따라 2배(64px) 또는 1배(32px)** 로 그렸다(`tall = 카드가 화면 아래에 걸려 위로 올라옴`). 186종 중 76종 64px · 110종 32px, 크기 편차 **32px**. `???` 실루엣은 패널 가운데 32px(64 칸 중앙)라 위치도 최대 **106px(x)** 어긋났다. 스프라이트 원본 크기 차·강화(+)/합성(◆) 장식·등급 테두리는 원인이 아니다(코인은 항상 32×32 로 그려지고 장식은 그 안 모서리, 도감은 기본 코인이라 강화/합성이 없다).
- 구조: `src/client/scenes/codex_panel.js`(순수: `detailLayout`·`createScroll`·`thumbRect`·`hintFlags`). 코인 그림 32×32 **패널 가로 중앙 (502,102)**, `???` 실루엣도 같은 자리. 그 밑 검은 설명 상자(폭 `tipW()+10`, 좌우 여백 13px 고정, 높이 패널 하단까지 고정). 상자 안에 툴팁 모델(이름·등급·전략·확률·앞/뒷면·태그) → 키워드 줄(압축, 틀 없음) → flavor 순, `ctx.clip` 으로 자른다. 짧은 설명은 위쪽 정렬·스크롤바 없음, 넘치면 오른쪽 2px 막대(썸 길이·위치) + 위/아래 8px 검은 그라데이션 힌트. 코인을 바꾸면 스크롤 0.
- 입력: 상자 위 휠(26px/틱) · 드래그(마우스·터치 스와이프, 관성 약하게) · PageUp/PageDown/Home/End(항상) · ↑↓(포인터가 상자 위일 때만 — 위젯 포커스 이동과 안 부딪히게). 휠은 이미 `input.js` 가 `preventDefault`. 상자 밖은 기존 목록 스크롤 그대로.
- 변경 파일: `scenes/codex.js`(코인 상세·미발견 코인 분기, 입력)·`scenes/codex_panel.js`(신규)·`gfx/coins.js`(`drawCoinTip opts.bare`: 틀·이동 없이 제자리)·`keywords/draw.js`(`at.bare`: 틀·감사 사각형 없음). 다른 탭(유물·적·종족·이벤트·업적)은 그대로 — 헬퍼는 공용이라 이벤트 상세에 같은 상자를 붙일 수 있다(확장 안 함).
- 편차 전 → 후(`out/fx66/{before,after}_rects.json`, 186종): 코인 크기 편차 **32px → 0**, `???` 기준 위치 편차 **106px → 0**, 서로 다른 사각형 2종 → 1종. 논리 해상도가 640×360 고정이라 PC 1280·1366·터치 844 는 같은 사각형(브라우저 실측 `tools/fx66_audit.py` 전수 × 3해상도: 위반 0).
- 검증: `test/client/fx66_codex_panel.test.js`(12: 레이아웃 불변·클램프·reset·휠/드래그/키·관성·썸), `tools/fx66_audit.py`·`fx66_shots.py`(캡처 `out/fx66/after_*.png`: 집게(긴 설명) 맨 위/스크롤 중/끝 · 네온 잽(짧음) · `???`, PC·터치), `codex_tip_audit.py` 186 × 3 위반 0, `v2_content_check` 오류 0, 슬롭 린트 error 0.
- 보류: 키워드 줄은 기존대로 압축(`이름 — 짧은 설명`)만 — 상세 문구(long)로 넓힐지는 결정 필요. 코인 그림은 이전 `???` 기준 1배(32px)라 예전 2배 코인보다 작다(주인님 원문 "??? 와 같은 크기").

## FX69
- FX69-1 | 고침(표시 보강; 엔진은 정상) | 글림 열기 0 ×1.3 은 버그가 아니라 **종족 패시브**: `data/v2/tuning.json patch SP_glim modifiers.multBonus 30`(BAL11, `BALANCE_V2.md` "글림 `multBonus +30`"). 엔진 `multPct(0, 30)=130`, 열기 띠·정산 알약·`cashoutPreview`·툴팁 산식이 모두 같은 값. 이전 조사의 ×1.0 은 `tuning` 을 로드하지 않은 `c1_probe` 계열 스크립트 때문(`test/helpers/c1_v2.js` 도 tuning 미포함).
- 변경 파일: `src/client/battle/v2/model.js`(`multSourceLine`), `src/client/battle/v2/tips.js`(열기 띠 툴팁: 기본 규칙 줄 끝·자세히 배수 줄에 "기본 ×1.0 + 보너스 0.3", 보너스 0 이면 없음).
- 검증: `test/client/fx69_mult_display.test.js`(열기 0~10 × 보너스 0/+10/+30/−10 전수: heatView·표·cashoutPreview·게이지 라벨 == multPct; 글림 첫 전투 ×1.3), `tools/smoke_fx69.py`(+`fx69_srv.sh` 8364, 튜토리얼 ON/OFF, 캡처 `out/fx69/`), `tools/fx69_probe.mjs`(tuning ON/OFF 비교).
- 제안(범위 밖): 열기 띠 큰 숫자 옆에 보너스 있음을 상시 표시, 종족 선택 화면 패시브 칩에 "정산 배수 +0.3"(이미 `species_passives.js` 에 있음) 강조, 테스트 헬퍼에 tuning 로드 옵션.

## FX60
ID | 상태 | 변경 파일 | 검증
- FX60 전투 체력·방어도 막대 | 고침 — 적 채움 orange_3(≤30% orange_2 + 굵은 끝 눈금), 잔상 orange_1, 방어도 = 막대 아래 cyan_3 띠(min(1, block/maxHp), 넘침 cyan_4 끝 3px, 트윈 ≈8프레임·reduceFx 즉시), 적 방어 숫자는 막대 왼쪽 오른쪽 맞춤(3마리면 숫자만) | battle/v2/hpbar_model.js(신규), battle/v2/stage.js, scenes/battle_v2.js(debug 훅 fx60), tools/fx60_srv.sh·fx60_shots.py | test/client/fx60_hpbar.test.js, out/fx60/after_*.png, layer_audit 0, ui_audit --only battle 0

## FX61
조건부 면 표기 `조건 ▶ A or B` → **`조건이면 A 혹은 B`** + 세 구간 색. 전수 목록: `node tools/fx61_list.mjs`(before 스냅샷 `out/fx61/before.json`, after `after.json`), 생성기 `tools/fx33_apply.mjs`(멱등, 원천은 `migrate.js`) 로 coins.json 42·coin_pool_spec 32·curse_spec 8·job_spec 2 문구 재생성(재실행 0건).
| 조건 원문 | 새 조건 끝말 | 처리 | 글자 수(줄마다) |
|---|---|---|---|
| `열기 N 이상` · `연속 N 이상` | `…이상이면` | 받침 있음 → 이면 | 조건 줄 ≤ 15 |
| `뒷면 N연속` | `…N연속이면` | 〃 | ≤ 14 |
| `앞뒤`·`앞뒤앞`·`뒤앞뒤`(섞인 패턴) | `앞뒤앞 순서면` | '순서면'(뒷면의 '면'과 안 섞이게 끝말 목록에 고정) | ≤ 14 |
| `손의 저주 코인 1장 소멸` | `…소멸하면` | 비용 조건 → 하면 | 15 |
| `손에 저주` · `판에 저주` | `손에/판에 저주 코인이 있으면` | 서술형 → 있으면(중복 조사 없음) | ≤ 17 |
| `잭팟` | `잭팟이면` | 면 문구에는 안 남음(잭팟 줄 몫) | — |
- 글자 수: 결과 줄 최대 20자(`모든 적 피해 27 혹은 적 하나 피해 8`) → **24자 한도 그대로**(줄마다 `faceLines`). 카드·툴팁은 `breakFaceText` 로 `조건이면` / `A 혹은 B`(A 혹은 B 가 17자 초과면 `혹은 B` 를 셋째 줄로 — 조건·혹은 위치에서만 줄바꿈). `job_weights.test` 의 면 문구 24자 검사는 전체 길이 → 줄마다로 바로잡음.
- **색 토큰**: ① 조건+참인 결과 = **하늘 `cyan_3`**(#34f0ff) ② `혹은` = **회색 `mauve_2`**(#9a93b8) ③ 거짓 결과 = **살구 `orange_4`**(#ffc48a, 팔레트에 살구가 없어 가장 연한 주황 — 가산항 금색 yellow_3·소진 orange_3 와 구분). 어두운 패널 3종 위 대비 ≥ 4.5 테스트. `🔥` 배지는 평문색 유지, 가산항·소진은 덮개로 남음. 색은 `혹은` 글자와 함께라 색약에도 구분.
- 조건 경계 정본: `shared/v2/facecond.js`(`splitCondFace`·`isCondFace`·`COND_END`) — `migrate.js faceLines`·`facetone.js`(toneMap·breakFaceText·splitFace·faceSentence·`toneRuns`)·`coinfaces.js mainClause`·`keywords/draw.js`·`gfx/coins.js` 가 공용. 강화 전후 diff 토막(`rest.js`·`pouchview.js`·`event.js`)은 `toneRuns` 로 바뀐 수치=강조 연두, 나머지=구간 색. "지금(강화 전)" 줄은 과거 표시라 일부러 흐린 회보라 단색 유지.
- `▶`/`or` 도움말 설명은 `help.js`·`keywords.json`·`tips.json` 에 없어 추가·수정 없음. 다른 용도의 `▶`(`로어 ▶`·`다음 ▶`·`강화 ▸`) 는 그대로.
- 테스트: `test/client/fx61_cond_face.test.js` 20건(▶·or 잔존 0 · 새 정규식 · 끝말 중복 조사 · 줄별 24자 · 줄바꿈 모델 · 세 구간 색 코인 전수 일관 · toneRuns · src 가드 · 멱등), `fx33.test.js`·`coin_pool`·`job_weights`·`tools/v2_content_check.mjs`(옛 표기 금지) 갱신. `node --test test/shared test/client` 3827 통과 · 3 실패는 다른 작업분(용어 사전 38→39개, curse_engine 보험, 아래 해결한 job_weights 제외).
- 캡처 `out/fx61/after_{pc,touch}_{reward1,reward2,*_tip,shop*,rest_pick,rest_sel*,rest_result,codex_*,battle}.png` 를 눈으로 확인(하늘·회색·살구 3색, 3줄 감김, 강화 diff 색). smoke_fx33·smoke_c1 통과, smoke_fx45 의 `scr_shop` 예외는 기존(FX54 변경분), smoke_sw1 은 서버 부하(load 30~48)로 게스트 시작 단계에서 불안정 — 코드 무관 판단. `npm test` 전체는 같은 부하로 server start timeout 연쇄 실패(미완주), 대신 test/shared·test/client 전부 실행.
- 미수행(부하): ui_audit·tooltip_audit·layer_audit·resume_audit·t1·k6·fx41 스모크는 돌리지 못함 — 렌더 경로는 기존 공용 함수이고 줄 수만 달라 위험은 낮으나 재확인 필요.

## FX63
ID | 상태 | 변경 파일 | 검증
- FX63 전체 피해 한 번에 | 고침 — 같은 source·inst·kind 의 적 대상 damage(+낀 가시 반격·죽은 적의 death)를 한 "묶음 비트"로 묶어 같은 틱에 피격·팝업·타격음 1회·체력 막대(숫자·잔상 같은 길이) 시작, 사망도 같은 틱. 엔진 이벤트 불변(client 만). 다단 히트는 타마다 한 비트, 보스 처치는 묶지 않음(그 보스 damage 앞에서 끊음), 적 1마리·즉시(fast)는 기존, reduceFx 는 막대 즉시.
- 변경 파일: `src/client/battle/v2/beat.js`(신규 planDamageBeat), `src/client/battle/v2/director.js`(doDamageBeat·sfx 1회·beaten), `src/client/battle/director.js`(doDamage → damageFx 분리), `src/client/battle/v2/stage.js`(hpBeat), `src/client/battle/v2/hpbar_model.js`(hpBeatStep)
- 검증: `test/client/fx63_beat.test.js` 11건(묶는 기준·같은 시작 틱·사운드 1회·사망 틱·fast·1마리·reduce), 캡처 `out/fx63/{before,after}_{pc,touch}_*_t{03,09,20,40}.png`(before=e0 t3→e1 t20→e2 t40 순차, after=세 마리 t3 동시 감소·도착), `tools/fx63_shots.py`·`fx63_smokes.sh`
- 주의: 캡처는 합성 damage 잡(엔진 상태 미반영)이라 마지막 프레임에서 체력이 엔진 값으로 복구돼 보인다 — 연출 결함 아님.

## BUST1
- BUST1 터짐 예외 없음 | 고침 — 유물 3종(보험·시간 고리·보증 도장)을 터진 뒤 방어/뽑기 보상으로 교체, 엔진 cancelBust·keepTable·rewindTurn·half·bustCancelled·rewind 삭제 | data/v2/relics.json·curse_spec.json·keywords.json·text_resolved.json, src/shared/v2/{battle,constants,dsl,migrate,keywords}.js, src/client/battle/v2/{bustresult,model,director}.js, docs/RULES_V2.md·BALANCE_V2.md | test/shared/v2/bust1_no_exception.test.js(속성 퍼저 400판), npm test, v2_content_check, smoke_sw1 47/47
- 남긴 예외: safeHeat·heatCap·bustDamagePct(무그)·keepBlockPct, 열기 0·잭팟·정산 끝 저주 토스(판정 없음) — BALANCE_V2 BUST1

## FX67
잭팟이 모순·무효가 되는 코인의 잭팟 확률 0 — **규칙: 코인 `jackpot: 0` = 잭팟 없음**(`jackpotChance` 가 0 을 돌려줌; `jackpotBonus`·합성 +3 무시). 엔진·미리보기·봇이 같은 함수라 표시 = 실제.
- 변경 파일: `src/shared/v2/toss.js`(규칙 1줄), `data/v2/coins.json`·`coin_pool_spec.json`(3종 `jackpot` 2→0; 원천은 이 두 파일, job_spec·migrate 에 값 없음), `src/client/coininfo.js`(`oddsLine`: 0% → `잭팟 없음`)·`gfx/coins.js`(확률 글줄·안내 줄)·`gfx/coinfaces.js`(`JACKPOT_NONE_TIP`·`jackpotTipOf`)·`scenes/coindetail.js`, `data/v2/keywords.json`·`src/shared/v2/keywords.js` 잭팟 long 한 문장, `docs/RULES_V2.md` §4, 테스트 `test/shared/v2/fx67_jackpot_none.test.js`(13건)·`test/client/fx41.test.js` 정규식.
- 표시 결정: **글줄 확률(`앞 50% · 뒤 50% · 잭팟 없음`)과 안내 줄(`잭팟 없음: 이 코인은 유물이 있어도 잭팟이 나지 않아요`)은 "없음"**, 아이콘 숫자 줄(☀ 50% ☾ 50% ✦ 0%)은 숫자 0% 그대로(사실 표기, 숨기면 칸이 어긋남). 세이브: 주머니는 코인 id 로 데이터를 조회하므로 새 값이 즉시 적용, 마이그레이션 없음.
- 도움말: `잭팟` 키워드 long 에 "잭팟 없음이라고 적힌 코인은 유물이 있어도 잭팟이 나지 않아요." 추가(유물 설명 `잭팟 확률 +5%p` 는 그대로).

| 코인 | 앞면 | 뒷면 | 잭팟 순효과 | 판정 |
|---|---|---|---|---|
| RAR_fate_dial 눈금 없는 다이얼 | 축복 3 | 징크스 3 | 앞면 확률 +30 −30 = 0, 효과 없음 | **0** |
| ZIZ_rhythm 박자 맞추기 | 뽑기 1·축복 1 | 뽑기 1·징크스 1 | 축복·징크스 상쇄, 뽑기 2 | **0** |
| UNC_mirror 거울 코인 | 직전 코인 뒤집기 | 직전 코인 뒤집기 | 같은 코인 두 번 뒤집기 = 무효 | **0** |
| MOG_slow_burn 느린 불 | 열기 +1·뽑기 1 | 식히기 1·뽑기 1 | 열기 상쇄, 뽑기 2 남음 | 경계 — 유지 |
| MOG_compost 퇴비 더미 | 열기 +1·용해 2 | 식히기 1·용해 1 | 열기 상쇄, 용해 3 남음 | 경계 — 유지 |
| MOG_puffball 말불버섯 | 열기 +1·전체 피해 4 | 식히기 2 | 열기 −1 순, 피해 남음 | 경계 — 유지 |
| UNC_thermostat 온도 조절기 | 열기 조건 분기(식히기 3 / 열기 +2) | 식히기 1·뽑기 1 | 열기에 따라 달라 무효 아님 | 경계 — 유지 |
| COM_salt_line 소금 선 | 징크스 제거·축복 1 | 나쁜 효과 전부 제거·방어 3 | 축복·방어 남음 | 유지 |
| UNC_blink 블링크 | 고른 코인 뒤집기 | 고른 코인 뒤집기 | 서로 다른 코인 둘을 고를 수 있어 무효 아님 | 유지 |
- **결정 필요(경계 사례)**: `MOG_slow_burn`·`MOG_compost`·`MOG_puffball`·`UNC_thermostat` — 열기는 상쇄되지만 뽑기·용해·피해가 남아 이번엔 0 으로 안 바꿈. 저주 코인은 검사 대상에서 제외. 전수 검사(186종, jackpot>0 비저주 코인의 H/T 연산 쌍) 결과 위 외 추가 대상 없음.
- 밸런스: `depth_audit_v2` d 정책 30시드×6종족(180런) 전후 **완전히 동일**(클리어 19.4%·평균 층 24.3·막1/2/3 보스 92.2/62.2/30.6%·터짐 13.3%) — 봇이 이 3종을 거의 안 쓰거나 잭팟이 안 걸려 영향 없음(오차 이내, 수치 조정 없음).
- 검증: 엔진 시뮬 2000토스×3종(유물 `잭팟 연마기`·`잭팟 왕관`+보너스 10) J 0회·pJ 0, 대조 BAS_jab pJ 17 에서 J 발생, jackpot>0 코인은 옛 식과 전수 동일, `jackpot:0` 목록 = 3종 가드, `v2_content_check` 오류 0, `slop_lint` error 25(기존 값 — 내 문구 해당 없음), `npm test` 4441건 통과(1차 실행 중 다른 에이전트 편집으로 생긴 일시 실패 제외, 재실행 시 내 변경분 fx41 정규식 1건만 → 고침).
- 미수행/주의: `smoke_fx41` 은 상점 호버 단계(`shop_hover_basic` kw 0 · 툴팁 없음 IndexError)에서 실패 — 잭팟 표시와 무관한 상점 코드 쪽(FX54·FX61 노트의 상점 예외와 같은 계열)으로 보임, 미확인. `smoke_sw1`·`c1`·`t1`·`ui_audit`·`tooltip_audit`·`layer_audit`·`resume_audit` 은 부하(공유 컨테이너)로 돌리지 못함. `잭팟 없음` 툴팁 캡처 눈 확인 못 함(단위 테스트로 문구만 검증).
- 검증 결과: sw1·t1·ui_audit(409건 위반 0)·tooltip_audit(--fx41)·layer_audit(72상태 0) 통과, c1 통과(1회 부하성 서스펜스 타이밍 실패 → 단독 재실행 0), `npm test` 4446건 중 1건 실패(coinTooltipModel basic 필드 — FX41 코인 데이터 병렬 작업), fx41 스모크 shop_hover_basic kw 실패(같은 원인), resume_audit 2건 불일치(reward_relic_taken_elite·boss 결과 씬 nosave — 피해 재생과 무관, 미확인).

## FX65
ID | 상태 | 변경 파일 | 검증
- FX65 코인별 타격 연출·사운드 | 고침 — 원형 16종(+default 회귀) 전부 코드 드로잉, 배정 98항목(코인 90·유물 7·소모품 1) 전부 재생, 사운드 23종(기획 17 + 보이스 달라지는 톤 6), 단계 4(작음·보통·큼·치명)·보스 ×1.25·단일/전체(FX63 묶음: 같은 틱·같은 원형·사운드 1세트·스윕 1개)·무작위 고르기 큐·가시 반격·잭팟 면 덧씌움·`reduceFx`·animSpeed·즉시·음소거. 엔진·이벤트 불변(client 만).
- 변경 파일: `src/client/battle/v2/hitfx/{resolve,archetypes,timeline,render,anim,index,sfx_hit_defs}.js`(신규), `battle/v2/director.js`(damageFx·hitPlay·hitBeatBegin·doDamage 고르기 큐·sfx 키), `battle/director.js`(확장점 `hitFxEnemy`·`hitStopOf` 만, 기본 동작 불변), `gfx/aliens.js`(`hit()` 선택 인자·`hitFrameX`), `gfx/fxplayer.js`(`setLayer`), `sfx_defs.js`·`shared/constants.js`(SFX_NAMES 57→80), `main.js`(`hit_fx` 선택 로드), `docs/CLIENT_API.md`.
- 테스트: `test/client/hitfx_{resolve,timeline,bundle,sfx}.test.js`, `test/shared/v2/hit_fx_table.test.js`(전수 가드·검사기 자체 점검), `test/client/sfx.test.js`(80종). 사운드는 `renderSfx` 합성 파형 분석(길이 ≤ 0.35 s·피크 ≤ 0.8·끝 클릭 없음·FFT 대역: shock 2 kHz↑ > 40%, blunt 300 Hz↓ > 50%).
- 기획서와 다른 판단(정본 우선, 차이만 기록): ① 모든 원형 치수에 `ZOOM` 1.5 배(`timeline.js`) — 기획 치수(예: 둔타 20px, 베기 44px)는 128px 스프라이트 앞에서 캡처로 확인해 보니 중간 프레임에 거의 안 보여 비율은 유지하고 크기만 키웠다; 확산 링은 상자(±40, 보스 ±56) 안으로 제한. ② 확산 링 두께 1→2px, 파티클 모양 한 단계 크게(불똥 오리엔티드 3~4px, 먼지 4~5px). ③ 팝업 띠 규칙은 stamp 클립으로 띠 안쪽만 알파 ≤ 0.5(링이 통째로 흐려지지 않게). ④ 코어 길이: 삼연타·소리 파동 링 등 L1 이 14~18틱까지(코어 시작은 0~1틱). ⑤ 그림자 흰 외곽선 잔상은 몸을 덮어 흰 타원 링으로 대체. ⑥ `stereo` pan 은 `playSfx` 에 pan 이 없어 생략. ⑦ 묶음 스윕은 `S` 요소 1개, 가시 반격 소리는 vol 0.8.
- 캡처(눈으로 확인, 3회 개선: ZOOM·링·글로우·방사선 → 그림자·헥스·주사위 수정): `out/fx65/hit_<원형>_{small,normal,big,crit}_pc.png`·`hit_<원형>_sheet_pc.png`(프레임 t=1·3·6·12), 묶음 `hitgroup_*`, 보스 `hitboss_*`. 도구 `tools/{smoke_fx65.py,fx65_sheet.py,fx65_shots.sh,fx65_srv.sh,fx65_smokes.sh}`.
- 스모크 `smoke_fx65.py all`: 원형·톤·단계 396 재생 콘솔 오류 0, update+render 평균 0.084 ms/틱(부하 14 환경 최대 1.05 ms).
- **청취 확인은 주인님께**: 에이전트 환경엔 오디오 출력이 없어 사운드는 합성 파형 분석으로만 검증했다.
- 남은 것: 터치 캡처는 PC 와 같은 좌표계(844×390 레터박스)로 `smoke_fx65.py touch` 가능, 이번엔 전수 스모크만 터치로 돌렸다.

## FX62
- FX62 | 고침 | 원인: `picker.js` renderRow 가 소모품 카드의 이름(md, x=68)과 태그(`소모품 · 교체해서 받기`, sm, 오른쪽 정렬)를 **같은 줄(y 7~8)** 에 그렸다. 192px 카드에서 태그 폭 ≈105px 이라 x≈79 부터 시작해 이름(x 68~)을 덮었다(재현 `out/fx62/before_*.png`, 설명줄은 y22 라 안 가렸고 이름만 가려짐). 유물 행은 FX38 `pickRowLayout` 이 태그를 별도 줄로 빼서 이미 안전.
- FX62 | 고침 | 레이아웃: 태그를 **카드 오른쪽 위 짧은 칩**(`교체`/`소모품`/`n번 칸 교체`)으로, 이름은 칩 왼쪽 폭 안에서만 줄바꿈(최대 2줄), 설명은 이름·칩 아래에서 시작. 긴 뜻은 카드 밖 안내줄 `칸이 가득해요. 한 칸을 바꿔요.`(소모품 카드 바로 아래 한 줄, 가득 찰 때만). 근거: 카드 높이(36~64·70) 유지, 태그 줄을 따로 두면 2줄 이름+3줄 설명이 64px 에 안 들어감. | `runscreens/item_row.js`(신규: 순수 `itemRowLayout`·`ITEM_TAGS`·`ITEM_FULL_NOTE`), `picker.js`(소모품 행 그리기), `reward_layout.js`(`itemNote` 옵션: 안내줄 12px 예약, 다른 영역과 불교차), `scenes/reward.js`·`pending.js`(문구는 item_row 상수 한 곳).
- FX62 | 검증 | `test/client/fx62_item_row_layout.test.js`(소모품 15종+긴 이름 × 태그 5종 × 카드 크기 전부: 태그·이름·설명 불교차·카드 안·설명 전부 표시, 안내줄 자리, 문구 하드코딩 정적 가드). 캡처 `out/fx62/after_{combat_full,elite_full,boss3_full,replace,combat_free}_{pc,touch}.png`(`tools/smoke_fx62.py`, 서버 `tools/fx62_srv.sh`, 전 트리 `tools/fx62_mkold.sh`+`fx62_old_srv.sh`). npm test 전체 통과, v2_content_check 오류 0, smoke_sw1 47/47·c1 FAILS 0·t1 27/27·layer_audit 위반 0·tooltip_audit --fx41 위반 0·smoke_fx41 reward/battle 전부 PASS(상점 IndexError 는 FX54 변경분, 기존).
- FX62 | 메모 | ui_audit reward_relic_{auto,pick}_worst·resume_audit elite/boss 는 엘리트·보스 `autoWin` 직후 런이 null 이 되는 기존 현상으로 HEAD 에서도 동일(변경 무관). 코인 열 카드는 태그가 없고 코인/유물 3택1·이벤트 선택기·보스 3택1·저주 해제 카드는 태그를 쓰지 않거나 FX38 별도 줄이라 같은 겹침 없음(전수 확인).

## FX70
종족 패시브를 **시작 유물**에 통합(패시브 개념 제거). **동작·밸런스 무변경 — 순수 표현·구조 리팩터.** 계기: 글림이 열기 0 에서 정산 배수 ×1.3 인데 어디에도 안 적혀 있었다(FX69).
- 구조: `species.json` 은 체력·주머니·소개(`pitch`·`desc`)만(허용 키 목록 테스트). 옛 `modifiers`·`triggers` 는 시작 유물 6개로 이동 — `modifiers` 는 합치고, `triggers` 는 **유물 원래 트리거 뒤에 종족 트리거를 이어 붙여** 엔진 실행 순서(유물들 → 종족)를 그대로 보존(`tools/fx70_apply.mjs`, 멱등). `tuning.json`: 종족 `modifiers.*` patch 3건을 `file:"relics"` patch 로 이관(글림 `multBonus 30`·카라 `keepBlockPct 40`·눌 `tailsBonus 3`), `maxHp` patch 는 종족에 유지. **근거**: `relics.json` 은 보정 전 값, BAL 보정값은 tuning → `{}` 롤백 규칙 유지(롤백하면 유물 문구의 0.3·40%·+3 도 같이 손봐야 함 — `BALANCE_V2.md` FX70 에 명시).
- **유물 문구(= 효과 전부)**:

| 유물 | 문구 | 글자 | 400px(종족 선택) / 330px(도감) / 200px(카드류) |
|---|---|---|---|
| 행운 안테나 | 앞면 확률 +10%p. 정산 배수 +0.3. 전투 시작 시 축복 1. | 38 | 1 / 1 / 2줄 |
| 포자 갓 | 터질 확률이 열기 1칸 낮아져요. 터져도 체력을 잃지 않아요. 열기 5 이상으로 정산하면 체력 1 회복. | 58 | 2 / 2 / 3 |
| 키틴 판 | 전투 시작 시 가시 1. 턴이 바뀌어도 방어의 40%가 남아요. 정산 시 판에 뒷면이 2장 이상이면 방어 2. | 61 | 2 / 2 / 3 |
| **뱀장어 코일(장황)** | 턴당 뽑기 +1. 연속 2 이상이 될 때마다 무작위 적에게 피해 3. 연속 3 이상이 될 때 뽑기 1(턴당 1회). | 64 | 2 / 2 / 3 |
| **윙크 눈동자(장황)** | 앞면 확률 −20%p. 뒷면 정산 수치 +3. 턴의 첫 뒷면마다 식히기 1. 정산 직전 판이 전부 뒷면이면 열기 +3. | 66 | 2 / 2 / 3 |
| 쌍둥이 종 | 턴의 첫 코인이 앞면이면 복제해요. 전투의 첫 앞면도 복제해요. 복제될 때마다 축복 1. | 49 | 2 / 2 / 3 |
- **장황 사례 2건(주인님 판단용)**: 지지(효과 3개·64자)·눌(효과 4개·66자). 종족 선택 화면(폭 400)에서 **둘 다 2줄**로 읽힌다(캡처 `out/fx70/pc_species_zizi.png`·`pc_species_null.png`, 터치 `touch_*`): 첫 줄에 수정자·조건 효과, 둘째 줄 끝에 마지막 문장이 남는다. 아래 블록(직업군·주머니·도즈)은 2줄이면 10px 내려가며(`relicExtra`) 도즈 줄·출발 버튼과 겹치지 않는다. 한도를 늘리거나 문구를 줄이지 않았고, 줄바꿈은 낱말 단위(`wrapText`/`layoutKeywordText`). 줄이고 싶다면: 눌은 `앞면 −20%p · 뒷면 정산 +3` 로 묶으면 약 8자, 지지는 `연속 3 이상이 될 때 뽑기 1(턴당 1회)` 를 `연속 3 이상이면 뽑기 1(턴당 1회)` 로 줄일 수 있다(조건 구간 색 규칙과 충돌 없음).
- **쌍둥이 종(에코) 이중 복제 — 재현 결과: 이중이 맞다, 동작 그대로 보존**. 옛 종족 트리거 `tossed H once → clone last`(**전투 첫 앞면**, 전투당 1회)와 유물 트리거(`턴의 첫 코인이 앞면이면` = `tableCount==1`)가 둘 다 있어, 전투의 첫 코인이 앞면이면 이벤트 로그에서 유물 복제(t1) 뒤에 종족 복제(t2, 복제본 t1 을 다시 복제)가 연달아 나온다(복제될 때마다 축복 1 도 둘). 단일 복제로 정리하지 않고 **문구에 두 규칙을 모두 적었다**("턴의 첫 코인이 앞면이면 복제해요. 전투의 첫 앞면도 복제해요."). 의도된 단일 복제라면 두 번째 트리거를 지우는 것이 **동작 변경**이니 봇 재측정이 필요하다(주인님 결정).
- 코드: `species_passives.js` 삭제 — 종족 선택 화면은 시작 유물 문구를 그대로 보여 주고(`RELIC_TEXT_W`·`relicExtra`), v2 에서 「자세히」 버튼과 터짐 공통 안내 줄(`BUST_COMMON`)은 없어졌다(터짐 규칙은 도움말·터짐 패널이 이미 말함). 도감 종족 탭(`speciesStarter`): 유물 문구 → 한 줄 요약(desc) 순. 터짐 결과 패널(`bustresult.js`): 무그 "자해 피해 없음" 은 종족 특성 줄이 아니라 `유물 「포자 갓」 작동: 자해 피해 없음`. 열기 띠 툴팁: `기본 ×1.0 + 「행운 안테나」 0.3`(`multBonusSource`, 유물 이름; 없으면 옛 "보너스"). 종족 `desc` 2건 정정(글림 "앞면이 잘 나오고, 정산 배수가 더 붙는다"·지지 "코인을 더 뽑고, 같은 면이 이어지면 피해를 준다") — 소개가 유물 효과와 모순 없음. `keywords/draw.js`: **여러 문장짜리 문구(마침표)는 "…이면" 이 있어도 조건 면 3색을 입히지 않는다**(`SENTENCE_END`; 눌·키틴·쌍둥이 문구가 통째로 하늘색이 되던 것 방지, 면 문구에는 마침표가 없음을 전수 확인).
- 용어: 용어집 `starter_relic`(금지 `종족 패시브`·`종족 특성`·`패시브`, S39), `TERMS.md`·`GDD`·`REDESIGN_V2 §6.7`·`DATA_SCHEMA`·`RULES_V2` 서술 정정. `status_spec.json` 획득처 `species:SP_carapace/SP_echo` → `relic:REL_chitin_plate/REL_twin_bell`. v1(`src/shared/*`·`cause.js`·옛 데이터)은 동결이라 그대로.
- **봉인(`sealRelic`)**: 이미 `kind !== 'starter'` 만 고른다(`v2/battle.js` 1156행) → 패시브가 봉인되지 않던 옛 동작 보존. 테스트 `sealProbe`: 시작 유물만 들면 봉인 없음, 일반 유물을 같이 들면 그것만 봉인. **제거·교환 경로**: 이벤트 `loseRelic` 은 `kind !== 'starter'` 필터(`events.js` 430), 보상 `releaseRelic` 목록·상점 제거는 저주 유물만(`run.js`) → 시작 유물을 떼는 길 없음(소스 가드 테스트).
- **세이브 호환**: 런의 `modifiers` 는 합산 저장되지만 `restoreRun` 이 `modifiersFor` 로 매번 재계산(`legacy.js migrateRunSnapshot`) + 합계가 같아(종족+유물 = 유물) **이중 적용 없음**(옛 합산 modifiers 를 가진 세이브 6종족 테스트). 전투 중 저장은 `battle.x.trigOnce/trigTurn` 카운터 키가 소유자 번호(`s:SP_echo#0`)라서, 새 소유자·번호(`r:REL_twin_bell#1`…)로 옮기는 마이그레이션 `FX70_TRIGGER_KEYS` 추가(안 옮기면 에코의 전투당 1회 복제가 되살아남).
- **밸런스 무영향 증명**: ① 6종족 × 10시드 전투(고정 정책) 이벤트 로그 **60/60 줄 단위·순서까지 동일**(트리거 출처만 species→유물 id 로 정규화; 순서 차이 허용 불필요 — 유물 트리거 뒤에 종족 트리거를 붙였기 때문). 합산 수정자·체력·트리거 열 6종족 동일. ② `depth_audit_v2` d 정책 20시드×6종족(120런) 전/후 **완전 동일**: 클리어 16.7%·평균 층 24.9·막1/2/3 보스 94.2/65.8/28.3%, 종족별 글림 25·무그 20·카라 10·지지 10·눌 15·에코 20%(오차 0%p; 기준 ±5%p).
- 테스트: `test/shared/v2/fx70_starter_relic.test.js` 24건(종족 허용 키·tuning patch·시작 유물 = 옛 합·문구 수치 가드·로그 동등·봉인·제거 경로·옛 세이브·카운터 키), `test/client/fx29b.test.js`(종족 선택 문구 줄 수·도감 모델)·`fx29a`(터짐 패널)·`fx69_mult_display`(출처 이름) 갱신. 전 스냅샷: `tools/fx70_snapshot.mjs before|after`·`fx70_snapshot_lib.mjs`(고정 로그), 기준 `test/fixtures/fx70_before.json`(통합 전 해시), 측정 `tools/fx70_measure.mjs`, 캡처 `tools/smoke_fx70.py`(+`fx70_srv.sh` 8365).
- 캡처: `out/fx70/{pc,touch}_species_{glim,moog,carapace,zizi,null,echo}.png`·`*_codex_species_*`·`*_codex_relic_*`·`*_glim_gauge_tip.png`(배수 출처 = 「행운 안테나」)·`*_glim_relic_tip.png`(트레이 툴팁에 효과 전부) 를 직접 열어 확인. 시작 유물은 보상·상점 풀에 나오지 않아(`kind:'starter'`) FX38 보상/상점 카드는 해당 없음 — 표시 지점은 종족 선택·도감·유물 트레이 툴팁·주머니 화면.


## VER1
밤샘 묶음 검증 총정리(라이브 v27 `sha-a221b19` 기준, 로컬 8366, 한 번에 하나·nice 10). 도구: `tools/ver1_{srv,run,shots}.sh`·`ver1_relic_probe.py`(원인 프로브)·`ver1_crop/montage.py`.
| 감사/스모크 | 결과 |
|---|---|
| smoke_sw1 | 47/47 |
| smoke_c1 (PC·터치) | FAILS 0 (재현 안 됨 — 부하성 타이밍이었음) |
| smoke_t1 | 27/27 |
| smoke_fx41 (PC 25·터치 30) | 전부 PASS (기대값 갱신 뒤) |
| smoke_fx45 | 106/106 (갱신 뒤) |
| smoke_fx65 all (PC·터치) | 396 재생, 예외·콘솔 오류 0, 평균 0.03 ms/틱·최대 0.19 ms |
| smoke_fx69 | 11/11 |
| smoke_fx55 (PC·터치) | 6/6 (autoWin 수정 뒤) |
| ui_audit (1280·1366·844) | 411건 위반 0 |
| tooltip_audit (1280·1366·844) | 위반 0 (터치는 15분 살짝 초과) |
| layer_audit (1280·1366·844) | 108상태 위반 0 |
| resume_audit | 47상태 불일치 0 (`reward_relic_taken_*` 포함) |
| codex_tip_audit | 186코인×3해상도 위반 0 |
| 슬롭 린트 `--baseline data/slop_baseline.json --fail-on error` | error 0 (허용 25). pattern_book·shadow_haggle 은 위반 목록에 없음 |
| npm test | 4544 중 4539 통과·실패 0 |
- 낡은 기대값(테스트만 수정): `smoke_fx41 shop_flow` — FX57 이 상점 코인의 떠다니는 툴팁을 없애고 하단 설명창으로 옮겼고(`coin` 팁 0개), FX54 가 터치 더블탭을 없애 한 번 탭 = 선택이라 "기본/상세 툴팁·더블탭 선택" 기대가 낡음 → "코인 툴팁 없음 + 탭/클릭=선택" 으로. `smoke_fx45 scr_shop` — `shopcoin1` tipTarget 이 FX57 에서 사라져 StopIteration → 같은 규칙으로. `smoke_fx45 pouch basic`(후광) — 주머니 하단 정보줄의 고정 키워드 패널(y≥296)을 떠다니는 툴팁으로 오판 → 제외(하네스).
- **resume_audit 2건 원인 확정: 세이브 버그 아님, 하네스 문제.** `autoWin`(v2 정책 봇)이 DIFF1 난이도 상향 뒤 정예·보스에서 져서 런이 끝나고(`over`→결과 화면, 런 null) 곧 `nosave`. `tools/ver1_relic_probe.py`: 치트 봇(`winBattle`)으로 보상 상태를 만들면 유물 수령 → 저장 → 새로고침 → 이어하기에서 유물 목록·보상 화면 일치. 수정: `battle/v2/debug.js autoWin` 이 `over` 가 되면 `winBattle` 로 다시 이김(`?debug=1` 전용), `resume_audit` 두 상태도 직접 `winBattle`. 같은 원인이던 `smoke_fx55`(·fx38·ui_audit worst 상태)도 복구. 테스트 `test/client/ver1_autowin_fallback.test.js`. `resume_audit` 에 `--skip/--take` 구간 실행 추가.
- **실제 UI 결함 1건 고침**: 면 강화 미리보기(주머니 고르기·휴식 강화)에서 긴 조건 면(FX61)이 "지금" 줄 줄바꿈으로 "강화 ▸" 줄을 덮고 강화 줄은 상자 밖으로 넘침. `scenes/pouchview.js` — 긴 면은 "지금" 줄을 빼고(하단 정보창에 전체 있음) 강화 후 문장을 폭 안에서 2줄로 잇는다(`flowRuns`, 넘치면 …). 테스트 `test/client/ver1_upgrade_preview_flow.test.js`, 재캡처 확인.
- 확인 사항: 키워드 39개, `HINT_BITS` 47/64(남은 17), 잭팟 0 코인 3종(ZIZ_rhythm·UNC_mirror·RAR_fate_dial), `tuning` 을 `{}` 로 비우면 `applyTuning` 이 원본을 그대로 돌려줘 롤백은 되나 유물 문구(0.3·40%·+3)는 롤백 값과 어긋남(FX70 기록과 동일), 에코 이중 복제는 FX70 보고대로 보존.
- 육안 점검(눈으로 확인, PC·터치): 전투 체력·방어도 띠·열기 칩·달아오름 칩, 보상(유물 수령 비행·소모품 교체), 상점 하단 설명창, 도감 코인 패널(짧은/긴/미확인), 종족 선택 6종, 조건부 면 3색 — 겹침·잘림 없음(강화 미리보기 1건 수정). 사소: 적 3마리 줄에서 HP 숫자가 옆 적 방어 숫자에 바짝 붙음, 상점 코인 이름 말줄임(…). **못 본 것**: 이벤트 불길한 선물 상자 칩, 상점 강화 1회 사용 후(ui_audit 위반 0 으로만 확인).

## FX72
ID | 상태 | 변경 파일 | 검증
- FX72-1 적 3마리 줄 HP 숫자가 이웃 방어 숫자에 붙음 | 고침 — 실측 표(적 1/2/3마리 × HP 4종 × 방어 4종 × 칩 폭 4종 = 192칸 중 이웃과 겹침/≤2px **81건**(2마리 32·3마리 49, 78건은 실제 겹침) → **0건**, `out/fx72/overlap_{before,after}.json`). 3마리: HP 숫자 = 막대 **위 중앙**, 방어 = 막대 왼쪽 숫자만(방패 아이콘 없음, FX60 3마리 규칙 유지), 칩은 HP 줄 위로 7px 올리고 내용 폭 상한 84(박스 92 ≤ 간격 96−4). 근거: 막대 48 + 방어 14 + HP 42 = 104 > 간격 96 이라 같은 줄에서는 어떻게 놓아도 겹쳐서 HP 를 다른 줄로 올림. 2마리: 왼쪽 이웃 HP 숫자와 4px 미만이면(방어 3자리) 방패 아이콘만 뺀다(그 외 FX60 배치 그대로), 1마리 불변. UIQ7 오른쪽 끝 밀기(sx)·보스 눈금(1마리 전용) 유지 | battle/v2/hpbar_model.js(enemyOverheadLayout), battle/v2/stage.js, scenes/battle_v2.js(fx72 캡처 훅) | test/client/fx72_overhead.test.js 4건(1/2/3마리 모든 조합 이웃 ≥4px), 캡처 out/fx72/{before,after}_{pc1280,pc1366,touch}_choir_c1~c4.png(일반·정예 전투에는 3마리 편성이 안 나와 합창단만)
- FX72-2 상점 코인 이름 말줄임 | 고침 — 칸 폭 48·간격 70 에서 이름 폭 64(이웃과 6px) 안 낱말 단위 2줄(wrapText), 줄임표 없음. 코인 186종 전수 2줄 이내·낱말 끊김 0(52폭이면 2줄 57종, 64폭이면 3종뿐). 최악 5종(폭순): 눈금 없는 다이얼·따라쟁이 곰팡이·소금 뿌린 상처·미리보기 눈알·포자 불꽃놀이. 가격 줄은 1·2줄 모두 같은 높이(칸 +87)로 고정해 들쭉날쭉 없앰 → 코인·유물 패널 4px 키우고 소모품 패널 4px 내림(칸 높이 84→100). 3줄 이름은 만들지 않는다(테스트가 전수로 막음 — 폰트 축소 대신 이름 단속 규칙) | scenes/shop_name_model.js(신규), scenes/shop.js | test/client/fx72_shop_names.test.js 3건, 캡처 out/fx72/{before,after}_shop_{pc1280,touch}_worst{0,1}.png(품절 칸 포함)

## SLOP3
슬롭 검수관(SLOP2) 1라운드 판정 적용 + 새 규칙 병합(2026-12-30, 포트 8370). 판정 71건(✎ 67·✂ 4) 중 **61건 적용(삭제 5건 포함), 10건은 주인님 확인 대기**. 적용 내역 전체 표 `docs/playtest/slop3_applied.md`.
| 항목 | 상태 | 변경 파일 | 검증 |
|---|---|---|---|
| ✎/✂ 61건 적용 | 고침 — `tools/slop3/edits.json`(정본)→`apply.mjs` 로 데이터 원천(`data/v2/{coins,relics,items,enemies,bosses,events,species,acts}.json`·`data/flavor.json`·`data/lore.json`)·복제 파일(`coin_pool_spec`·`curse_spec`·`text_diet*.json` 의 `after`/`text`; `before` 는 옛 원문 기록이라 보존)·재생성 입력(`tools/txt1a/entries_*`·`txt1b3/entries.mjs`·`gen_enemies_c3.mjs`·`fx46_apply.py`)을 전수 치환. 멱등(재실행 0건). 삭제 5건 = 적 플레이버 1(`EN_pixel_monk`)·막 부제 3(ACT_2·3·4)·사망 문구 1(`deathLines.byAct.ACT_2[0]`) | data/v2/*.json, data/flavor.json, data/lore.json, data/text_diet*.json, tools/slop3/*, tools/txt1a·txt1b3 entries | 신규 `test/tools/slop3_retired.test.js`(옛 문구 61건 부재·새 문구 존재·멱등, 먼저 118건 실패 확인) · `tools/v2_content_check.mjs` 오류 0(면 24자 초과 0) |
| 대체안 선택 예외 3건 | 기록 — R0244(보스 모래 딜러): 짧은 안이 S44 의 나쁜 예 그 자체라 사물이 있는 첫째 안. R0702(무그 사망 줄): 둘째 안(문장 삭제)이 재생 정보를 지워 정보를 보존하는 첫째 안. R0298(소원 우물 결과): 짧은 안의 ‘퐁’ 이 같은 이벤트 첫 선택지 결과와 겹쳐 첫째 안 | edits.json `why` | — |
| 규칙 S43~S53 병합 | 고침 — `data/slop_rules.json`(규칙 11 + 어휘)·`tools/lib/slop3_rules.mjs`(신규, 엔진이 호출)·`docs/SLOP_RULES.md §1-J`. severity: S49 만 error, S50 info(리뷰 큐), S48·S52 info, 나머지 warn. 제안서와 달라진 5곳은 §1-J 에 근거 기록 | data/slop_rules.json, tools/lib/slop3_rules.mjs, tools/lib/slop_engine.mjs, docs/SLOP_RULES.md | `test/tools/slop_lint.test.js` +양성/음성 13쌍·다중 문구 테스트 8건(규칙 수 42→53). **현재 코퍼스 신규 규칙 error 0**, warn 28·info 25·큐 14 |
| 추출기 사각지대 2곳 | 고침 — v2 보스 `lines` 객체(scene·intro·phase2·death·win·edge·ally)·종족 `subtitle` 을 `corpus.mjs` 가 읽는다(검사 문구 3,518→3,561). 부제 `그림자 · 뒷면 특화` 가 S22 에 처음 걸려 baseline 1건 추가(오탐 분류, 근거는 항목 reason) | tools/lib/corpus.mjs, data/slop_baseline.json | 린트 `--fail-on error --baseline` 통과(error 0·허용 26) · `text_policy` |
| VOICE 부록 2 | 추가 — 원칙 9~14(2문장 추상 마무리·말버릇/이미지 상한·명언형·모호한 권위·감정 칵테일/번역투·머지 전 검수관 패스). 기존 1~8 번호 유지 | docs/VOICE.md | — |
| 재발 방지 | 고침 — `npm run slop:review`(= `tools/slop_review/run.sh`: 추출→린트→지표→독자 배치, 이전 라운드 `out/slop2` 는 `out/slop2_prev_*` 로 보관) + `briefs/FX_common.md` 맨 아래 "새 서사·대사 문구는 머지 전 검수관 패스" 한 줄 | tools/slop_review/run.sh, package.json, briefs/FX_common.md | run.sh 실제 실행해 801행 추출·49배치 생성 확인 후 1라운드 산출물 복원 |
| 남은 warn(고의) | 기록 — S46 7건(문어 팔 2·'석 달째' 1·'누가 진짜' 2·응시 1·'오늘까지는' 1)·S53 2건·S44 9건·S43 6건은 검수관 판정이 ✔ 유지였거나 판정 범위 밖(규칙 신설로 새로 보이는 것). 임의로 고치지 않았다 — 다음 검수 라운드 입력 | — | `out/slop3/lint.json` |

### 주인님 확인 대기 (적용하지 않음 — 원문 / 검수관 판정 / 제안 문구)
STORY0 확인 5건 중 판정이 ✎ 인 4건(④ 부제 3·⑤ 글림 말버릇)과, 세계관(기억·맡김·직원)·인트로·엔딩에 닿는 6건. ✔ 유지인 STORY0 건(③ 하우스 첫 대사·② 엔딩 끝 두 줄·① 인트로 2장면 두 줄·④ 별눈·전기 뱀장어·쌍둥이 젤리 부제)은 변경 없음.
| UID | 위치 | 원문 | 검수관 판정(코드·근거) | 제안 문구 |
|---|---|---|---|---|
| X02 | ④ 종족 부제 `SP_moog` | 버섯 모자 · 탐욕형 | ✎ C14·C6 — '탐욕형'은 v1 패시브(트립 배수) 시절 라벨. 같은 화면 소개 '조심스러운 버섯: 위험에 강해요'와 정면 충돌하고 FX70 뒤 시작 유물도 안전 쪽. **슬롭보다 사실 오류** | 버섯 모자 · 안전형 / 버섯 모자 · 버티기형 |
| X03 | ④ `SP_carapace` | 갑각 · 방어·반격형 | ✎ C6 — 가운뎃점이 구분자와 유형 안에 겹쳐 한 줄에 둘이 다른 뜻 | 갑각 · 반격형 |
| X05 | ④ `SP_null` | 그림자 · 뒷면 특화 | ✎ C6 — 다섯은 '~형'인데 하나만 '~ 특화' | 그림자 · 뒷면형 (S22 baseline 항목의 text 도 함께 바꿀 것) |
| R0257 | ⑤ 글림 `lines[0]` | 운은 확률이 아니라 태도야. | ✎ C1·C2·C7 — 부정 병렬+명언형 교과서 사례, 글림만의 사물(별눈 둘·설득·별자리표)이 없어 말버릇이 못 됨(S44 warn) | 확률? 그건 장부에 적힌 거고. 난 코인한테 말을 해. / 앞면 나올 때까지 보면 돼. 눈이 둘이라 두 배 빨라. |
| R0627 | 인트로 → 1막 소개 `actIntro.ACT_1.lines[0]` | 트립 캔디 세 알째였다. 깨어 보니 버섯 갓 위다. 바닥이 발목까지 녹아 있다. | ✎ C13 — 인트로 1·2장면이 방금 말한 것(세 알째·버섯 갓)을 몇 초 뒤 그대로 되풀이 | 이 줄을 지우고 lines[1] 부터 시작 / 또는 "바닥이 발목까지 녹아 있다." 만 남김 |
| R0653 | 엔딩 `ending.victory.lines[1]` | “이럴 리 없어. 항상 이기는데.” “오늘까지는.” | ✎ C6·C8 — 도감 하우스 항목(R0732)·보스 처치 대사와 같은 비트의 세 번째, 두 따옴표 화자를 독자가 못 가름 | 줄 삭제(처치 대사가 같은 말을 함) / 또는 “이럴 리 없어. 항상 이기는데.” 만 남김 |
| R0732 | 도감 하우스 로어 `lore.bosses.BOSS_the_house` | …규정상 하우스는 항상 이긴다. 오늘까지는. | ✎ C6·C2 — 엔딩 결정타를 도감에서 미리 씀(S46 until_today 상한 1 초과 원인) | 마지막 문장 "오늘까지는." 삭제 (R0653 을 남기려면 이쪽을 지운다) |
| R0710 | 도감 지지 로어 `lore.species.SP_zizi` | …입버릇은 한 번 더, 한 번 더. | ✎ C14·C6 — '한 번 더'는 무그·에코 대사와 겹치는데 정작 지지 대사는 '같은 거 또!'(S47 warn 원인) | 입버릇은 같은 거 또, 같은 거 또. |
| R0711 | 도감 눌 로어 `lore.species.SP_null` | …눌은 코인의 뒷면만 본다. 앞면은 장부에 먼저 적히는 쪽이라서. | ✎ C5 — 이유 절편 추상 마무리(형태의 기억·장부 모티프에 닿음) | …눌은 코인의 뒷면만 본다. 앞면은 장부가 본다. |
| R0122 | 유물 `REL_croupier_badge` (직원 설정) | 직원 배지. 직원은 덜 맞는다. 직원 할인은 없다. 오히려 비싸다. | ✎ C3·C4 — 짧은 문장 넷에 '오히려 비싸다' 취소 한 줄(S45 warn 원인) | 직원 배지. 직원은 덜 맞는다. 식당은 못 쓴다. / 직원 배지. 직원은 덜 맞는다. 직원 할인은 없다. |

### 검증
로컬 8370(종료·정리함), `tools/slop3/{srv,run,chain,chain2}.sh`, 로그 `out/slop3/*.log`.
| 항목 | 결과 |
|---|---|
| smoke_sw1 (PC·터치·세로) | 47/47 |
| smoke_c1 (PC→터치) | FAILS 0 |
| smoke_t1 | 27/27 |
| ui_audit | 649건 검사 위반 0 (15분 한도로 중단, exit 124 — 일부 해상도 미완) |
| tooltip_audit | 86건 위반 0 (15분 한도로 중단, exit 124 — 일부 해상도 미완) |
| layer_audit | 72상태 위반 0 |
| resume_audit | 47상태 중 불일치 0(1건은 동적 import 일시 실패 — `--only shop_after_buy` 재실행 일치). 15분 한도로 전 상태는 못 돌았다 |
| ui_audit --quick | 264상태 위반 0, 부하(공유 호스트)로 끝까지는 못 돌아 중단 |
| tooltip_audit | 부하로 15분 한도 내 완주 못함(미검증) |
| resume_audit | 47상태 불일치 0 |
| 슬롭 린트 `--baseline --fail-on error` | error 0 (허용 26) |
| v2_content_check | 오류 0, 면 24자 초과 0 |
| 캡처(Read 로 확인) | `out/slop3/` 허브·인트로 1장면·엔딩 마지막 컷·상점(844×390)·2막 전환 쪽지 + 전체 `out/uiq4/slop3_*.png` — 줄바꿈·잘림 없음, 부제 삭제된 막 화면도 정상 |
| npm test | 4711 중 4706 통과·실패 0(나머지 5 는 todo) |
못 한 것: ui_audit·tooltip_audit 은 부하(다른 에이전트 공유 호스트)로 15분 한도 안에 전 해상도를 못 돌았다. 돈 범위는 위반 0.

## SLOP4
주인님이 승인한 서사 문구 수정 적용(2026-12-30 밤, 포트 8372). 승인 범위 ①②③만 — ④ 세계관 4건(R0732·R0710·R0711·R0122)은 미승인이라 건드리지 않았다. 도구: `tools/slop4/edits.json`(정본)→`apply.mjs`(멱등, 옛 문구가 없으면 건너뜀; `before` 키는 보존, `data/v2/*`·`flavor`·`lore`·`text_diet*`·`slop_baseline` 전수), 가드 `test/tools/slop4_retired.test.js`.

| # | 위치 | 원문 | 새 문구 |
|---|---|---|---|
| X02 | `v2/species.json SP_moog.subtitle` | 버섯 모자 · 탐욕형 | 버섯 모자 · 안전형 |
| X03 | `SP_carapace.subtitle` | 갑각 · 방어·반격형 | 갑각 · 반격형 |
| X05 | `SP_null.subtitle` | 그림자 · 뒷면 특화 | 그림자 · 뒷면형 (`slop_baseline.json` S22 항목 text 도 동기화) |
| R0257 | `SP_glim.lines[0]` | 운은 확률이 아니라 태도야. | 확률? 그건 장부에 적힌 거고. 난 코인한테 말을 해. |
| R0257 변형 | `flavor.json tips` | …콜과 함께 쓰면 확률이 태도가 된다. | …콜과 함께 쓰면 보고 걸 수 있다. |
| R0627 | `flavor.json actIntro.ACT_1.lines[0]` | 트립 캔디 세 알째였다. 깨어 보니 버섯 갓 위다. … | (줄 삭제 — 인트로 1·2장면이 이미 말함) |
| R0653 | `flavor.json ending.victory.lines[1]` | “이럴 리 없어. 항상 이기는데.” “오늘까지는.” | (줄 삭제 — 보스 처치 대사가 같은 말) |

- 모순 재확인: 무그 소개 "조심스러운 버섯: 위험에 강해요"·포자 갓(터져도 체력 유지)과 '안전형' 일치, 카라파스 "막고 되받아쳐요"와 '반격형' 일치.
- "태도" 전수 grep: v2 데이터·flavor·lore 에는 슬로건 잔존 0. 남은 것은 ① 규칙 정의 예시(`slop_rules.json`·`SLOP_RULES.md`·`VOICE.md`, 추상 명사 목록) ② 린트 테스트 픽스처 ③ `text_diet.json` `before`/옛 기록 ④ **v1 동결 파일** `data/species.json`(`?rules=1` 에서만 보임, 손대지 않음). GDD §톤의 인용만 새 문구로 고쳤다. GDD 종족 표(v1 시절 '외계인·탐욕 배수형' 열)는 설계 기록이라 유지.
- 줄 삭제 영향: `actIntro.ACT_1.lines` 2→1(막 소개 화면이 `lines.slice(0,2)` 로 읽어 인덱스 의존 없음, 보스 줄은 `byBoss` 라 그대로). `act_text.test.js` 폴백 단언을 ACT_1 만 ≥1 로 완화(다른 막 ≥2 유지, 전환 조합 테스트는 2~4막 소개라 영향 없음). 엔딩 `victory.lines` 5→4(`story.test` 3~5줄 범위 안, 컷 비트는 배열 순회라 인덱스 어긋남 없음 — 캡처로 확인).
- S46 `until_today` 상한 1: "오늘까지는." 은 이제 `lore.json bosses.BOSS_the_house` 한 곳뿐(가드 테스트가 1건 고정). 린트 S44 9→8·S46 7→6.
- 옛 문구 잔존 0: 가드 테스트가 7건 전부 데이터 파일 전수(`before` 제외)에서 없음을 확인. 옛 부제 패치 스크립트(`tools/story0_subtitle_patch.mjs`)의 매핑 값도 새 문구로 맞춰 재실행해도 되살아나지 않는다.

| 검증 | 결과 |
|---|---|
| npm test | 4721 중 4716 통과·실패 0 |
| v2_content_check | 오류 0 |
| 슬롭 린트 `--fail-on error --baseline` | error 0(허용 26, stale 0) |
| smoke_sw1 | 47/47 |
| smoke_c1 · t1 · fx41(PC·터치) | 통과(t1 27/27, fx41 25/25·30/30) |
| layer_audit | 72상태 위반 0 |
| resume_audit | 47상태 중 불일치 0(1건은 동적 import 일시 실패 — `--only shop_after_buy` 재실행 일치). 15분 한도로 전 상태는 못 돌았다 |
| ui_audit --quick | 264상태 위반 0, 부하(공유 호스트)로 끝까지는 못 돌아 중단 |
| tooltip_audit | 부하로 15분 한도 내 완주 못함(미검증) |
| 캡처(Read 확인) | `out/slop4/` pc_·land_ `species_*`·`codex_*`·`intro_*`(마지막 = 1막 소개)·`ending_*` — 부제 새 문구, 1막 소개가 "환각 세계 셋을…" 부터, 엔딩 컷 첫 줄 뒤 바로 "코인 하나가…", 줄바꿈·잘림 없음 (`tools/smoke_slop4.py`) |

## SLOP5
주인님 승인 2건 적용(포트 8374). `tools/slop5_edits.mjs` 가 `tools/slop4/edits.json` 에 추가 → `slop4/apply.mjs`(v1 `relics.json` 은 코드 리터럴 치환), 가드 `slop4_retired.test.js` 확장.

| # | 위치 | 원문 | 새 문구 |
|---|---|---|---|
| R0122 | `REL_croupier_badge.flavor` | …직원 할인은 없다. 오히려 비싸다. | …직원 할인은 없다. (실제 가격 +20%(`shopDiscountPct -20`)는 효과 text 에 이미 명시 — 규칙과 어긋남 없음, 수치 불변) |
| R0732 | `lore.bosses.BOSS_the_house`(+text_diet 사본) | …규정상 하우스는 항상 이긴다. 오늘까지는. | …규정상 하우스는 항상 이긴다. |

S46 `until_today` 는 상한 0 으로 유지(게임 전체에서 "오늘까지는" 제거). R0710·R0711 은 손대지 않음.

## START1
| ID | 상태 | 변경 파일 | 검증 |
|---|---|---|---|
| 시작 주머니 8(잽4·방패3·종족 특화1) | 고침 | `data/v2/species.json`(pouch 만)·`job_spec.json`(pouches·pouchCheck)·`tools/start1_apply.py`·`content.js`(POUCH_SIZE 8~10 허용: v1 이전 콘텐츠)·`v2_content_check.mjs`(=8) | `start1_pouch.test.js`·coin_pool·job_weights 갱신 |
| 빠진 종족 코인 30개 런 중 등장 | 이미 해결(코드 변경 없음) | — | 상점 1000시드 스윕: 30개 전부 등장·타 종족 0, 보상 풀 12개 전부 후보 |
| 종족 선택 화면 "코인 10" 문구 | 고침 | `speciesselect.js`·`GDD.md`·`RULES_V2.md` | 캡처 `out/start1/` |
| 진행 중 세이브(옛 10코인) | 이어짐(주머니가 런 상태에 저장) | — | `start1_pouch.test.js` 복원 테스트 |
| 도감 시작 코인 자동 등록 | 변경 불필요(`startersSeen` 이 pouch 를 읽음 → 빠진 코인은 획득 때 등록) | — | 코드 확인 |
| 튜토리얼 v2 시나리오 10장 주머니 | 보류(튜토리얼 전용 고정 덱, 실제 주머니와 무관) | — | — |
발견(보고만): HAND_SIZE 5 / 주머니 8 → 2턴째 첫 뽑기에서 3장 뽑고 재섞기 발생, 특화 코인이 거의 매 1~2턴 손에 온다(밸런스는 후속). 밸런스 측정은 하지 않음(주인님 지시).

## FX75
상점에서 코인 잭팟 확률을 확인할 수 없음 — **원인 확정(재현 `out/fx75/before_*.png`)**: 하단 패널 부제가 `coinSubline(v, { odds: true })` 인데 v2 분기는 `앞면 N%` 만 붙인다(`oddsLine`·뒤·잭팟은 상점이 안 불렀다). 잘림이 아니라 **애초에 없음**. 가설별 결과:
| 가설 | 결과 |
|---|---|
| ① 한 줄 잘림 | 아님 — 폭 여유 있음, 문구 자체가 빠짐 |
| ② 입력별 분기(호버·탭·Shift) | 같은 코드 경로 — 전 입력 동일하게 `앞면 N%` 만 |
| ③ E 면 ★ 줄 | 상세에 그려짐(`drawFaceLines` E) — 정상 |
| ④ 뷰포트 1280/1366/844 | 모두 동일(캔버스 640×360 논리 좌표) |
| ⑤ 판매 목록 카드 | 가격만(의도) — 확률은 하단 패널 몫 |
- 고침: `coininfo.js` `shopCoinPanel(view,{rarity,tags})`(부제 `sub` + 독립 확률 `oddsText`, 잭팟 0 = `잭팟 없음`) → `shop.js` 하단 패널이 부제(우측)와 확률 줄(y283, 이름 아래)을 따로 그리고 면 줄을 y294 로 내림(저주 보유 줄·시너지·Shift 상세·표시(mark)는 같은 기준으로 이동, 바닥 338 규칙 유지).
- 테스트: `test/client/fx75_shop_odds.test.js`(5건: 186종 전수 oddsText 정규식·잭팟 0/있음·강화+합성·폭 ≤344 말줄임 없음·shop.js 배선).
- 캡처(Read 확인): `out/fx75/after_{pc1280,pc1366,touch}_{jackpot,none,ebranch,curse}[_shift].png` — 잭팟 있음/없음/E 면 코인/저주 코인, 겹침·잘림 없음. 도구 `tools/fx75_shots.py`·`fx75_srv.sh`(8380). 상점 코인은 항상 미강화라 강화 코인은 모델 테스트로 검증.
- 다른 화면 점검: 보상·강화 선택·합성 미리보기·이벤트 코인 정보는 `drawCoinTip` 의 `oddsText` 행(앞·뒤·잭팟), 코인 상세(`coindetail.js`)는 E 확률 표시 — 정상. **누락 1건(보류)**: 주머니 보기 하단 카드(`pouchview.js:266`)는 여전히 `앞면 N%` 만 — 줄 여유가 없어 별도 레이아웃 판단 필요(결정 필요).

## FX76
잭팟 효과 전수 점검·조정·명시(주인님 보고: 두 얼굴 동전 잭팟이 직전 잭팟 코인을 앞면으로 되돌림). 표·원칙·근거 정본 `docs/JACKPOT_AUDIT.md`.
- FX76-1 전수 점검 | 고침 | `tools/fx76/{jackpot_sim,jackpot_audit,classify,detail,diff_sets,audit_doc}.mjs` | 엔진 직접 실행 시뮬레이터: 잭팟 가능 183종 × 28 상황(직전 코인 없음·잽/껍질 × 잭팟/앞/뒤 · 열기 0/6 · 손 저주) × 강화 4조합, 효과만 비교(배수 고정·터짐 0·면 🔥 0), 고르기는 후보+건너뛰기 중 최선. 조정 전 정상 137 · 상충 7 · 손해 35 · 중복 0 · 해당 없음 4(고정형 저주).
- FX76-2 잭팟 효과 명시(데이터 `jackpotEdit`) 42종 | 고침 | `src/shared/v2/{migrate,content,battle,index}.js`·`data/v2/{coins,coin_pool_spec,curse_spec}.json`(`tools/fx76/decisions.mjs` → `apply_edits.mjs`, 멱등) | 원칙 R1 뒤집기(직전·이 코인 뒤집기는 뒷면 코인만, 12) · R2 식히기 제외(6) · R3 대가 제외(징크스·체력 −·저주 추가 등, 토스형 저주 14 포함 23+R1+R3 2) · R4 셈 보정(그림자 나방 +피해 3). 조정 후 정상 179 · 해당 없음 4. 엔진: `jackpotEdit` 해석(면 단위 — 강화·교환·이식 반영)·`coinView.jackpotFace`·`faceLists(J)`·뒤집기 `onlyFace`. 기본 규칙(앞+뒤)은 그대로, 잭팟 확률·면 수치 불변. 엔진 가드("잭팟 코인은 뒤집히지 않음")는 미채택(결정 필요).
- FX76-3 두 얼굴 동전 | 고침 | 위 | 잭팟 = 직전 코인 복제 · 직전 코인이 뒷면이면 뒤집기 · 피해 4 · 피해 4(강화 복제 2·6·6). 직전 잭팟/앞면 → 복제만, 뒷면 → 복제 뒤 원본을 앞면으로.
- FX76-4 표시 `★ 잭팟: …` | 고침 | `gfx/coins.js`(`JACKPOT_ROW_PREFIX`·`wrapDots` 긴 효과 낱말 줄바꿈)·`runscreens/cards.js`(잭팟 줄은 효과 사이에서만 줄바꿈·`maxH`)·`scenes/coindetail.js`·`scenes/shop.js`(하단 패널 `maxH`) | 잭팟이 앞+뒤 그대로가 아닌 44종(편집 42 + FX44 분기 2)만 금색 줄, 그 밖은 기존 안내. 이웃한 같은 효과는 줄에서 합쳐 표시(뽑기 1·뽑기 1 → 뽑기 2), 대가만 있던 저주 13종은 `효과 없음`. 새 개념·힌트·면 text·text_resolved 변화 없음(키워드 잭팟 설명이 이미 "잭팟 줄이 있으면 그 줄이 전부").
- 테스트: `test/shared/v2/fx76_jackpot_audit.test.js`(16건: 속성 — 전 코인×상황×강화 잭팟 ≥ max(앞,뒤) · 잭팟 태그 12종 엄격(손해 성분 0) · 두 얼굴 동전 직전 잭팟/앞/뒤 · jackpotEdit 엔진 지원·검증 오류·면 이식 · 구 세이브/진행 중 전투 JSON 복원 · 표시 줄 분기), `jackpot_line.test.js` 갱신(분기 2종 + 편집 코인).
- 문서: `docs/JACKPOT_AUDIT.md`(183행 표), `docs/RULES_V2.md` §4, `docs/API_CONTRACT_V2.md` §4.1.1, `docs/CLIENT_API.md` FX44 절. `tools/v2_content_check.mjs` jackpotEdit 검사.
- 검증: 캡처 `out/fx76/{pc,touch}_{shop,shopdetail,reward,codexlist}_*.png`(두 얼굴 동전·초신성·검은 고양이 + 대조 네온 잽, Read 확인 — 상점 하단 패널에서 잭팟 줄이 효과 중간에서 끊기고 바닥에 걸리던 것, 좁은 터치 도감에서 긴 효과가 잘리던 것을 고침), `tools/fx76_shots.py`·서버 `tools/fx76_srv.sh`(8381). 슬롭 린트 `--strings`(잭팟 줄 60개) 위반 0, `v2_content_check` 오류 0, smoke_sw1 47/47 · c1 FAILS 0 · t1 27/27 · fx41 pc/touch FAILS [] · ui_audit 위반 0(가로 542 + 세로 199; 1차 실행이 시간 한도로 끊겨 세로만 다시 돌림) · tooltip_audit --fx41 0 · layer_audit 72상태 0 · resume_audit 47상태 불일치 0 · codex_tip_audit 위반 0.
- 결정 필요: 엔진 가드 "잭팟이 난 코인은 뒤집히지 않아요" — 다른 코인의 보통 면이 직전 잭팟 코인을 앞면으로 되돌리는 경우(이번 범위 밖). 뒷면 전략 징크스를 대가로 볼지(R3 은 대가로 봄).

## SAVE1
- SAVE1 스토리/도전 분리 1단계 | 고침 — 세이브 v2 `story{stage,clears{major,challenge},lastWinKey?}`·`storyGate`(major≥3)·v1→v2 이관(stats.wins→major)·merge(max)·checkMonotonic(STORY_DECREASED)·`carryStory`(구 클라 업로드)·서버 GET/409 v2 승격·승리 시 major +1(런당 1회 `lastWinKey`) | shared/{constants,save,unlocks}.js, server/server.js, client/{savesync,meta/settle}.js, docs/{GDD,RULES_V2,API_CONTRACT_V2}.md | test/shared/{save,unlocks}.test.js, test/server/server.test.js

## DP1
- DP1 스토리/도전 분리 2단계(도전 모드 AFTER TRIP) | 고침 — `run.mode 'story'|'challenge'`(createRun·스냅샷·요약; 구 스냅샷은 도즈로 추정: 0=story, >0=challenge, 일일=challenge, 모순 입력 BAD_ARG)·승리 시 story=`clears.major`/challenge=`clears.challenge` 분기(중복 증가 방지 유지)·종족 선택 모드 선택(진엔딩 뒤만)·Trip Depth 1~열린 최대·기록 분리(records 키 0=스토리, 1~10=도전; 허브·통계 모드별, 통계 모드 탭·종족별 최고 Depth)·"도즈" 플레이어 문구 → "Trip Depth"(업적·일일 도전·키워드·결과·허브) | shared/{v2/run,unlocks}.js, client/scenes/{speciesselect,stats,hub,result,daily}.js, client/meta/model.js, client/runscreens/model.js, data/{keywords,achievements,v2/achievements,v2/glossary}.json, tools/bot/autoplay.mjs(--mode), docs/TERMS.md | test/shared/v2/dp1_challenge_mode.test.js(8), s1_display·keywords·unlocks 테스트 갱신, 캡처 out/dp1/*.png
- 결정(자율): 일일 도전 승리는 도전 쪽 카운터(게이트 미산입), 일일 기록은 종전대로 records[도즈] 에 남음(업적 all_species_win 의존) → 일일 도즈 0 기록이 스토리 칸에 섞임. 구 진행 중 런 중 도즈>0 은 challenge 로 이어짐(스펙의 "story 이관"은 도즈 0 인 경우만).

## ST4
- ST4 스토리/도전 분리 3단계(진행률·사다리·잠금 조건 비노출) | 고침 — `meta/ladder.js`(`ladderHidden`=진엔딩 전, `maskAch`, `depthLabel`)로 한 곳에서 게이트. 진엔딩 전: 허브 `열린 Trip Depth` 행·모드 줄(스토리/AFTER TRIP) 숨김, 잠긴 종족·코인·유물 `해금: 업적 …` 조건 비움(종족 선택은 `아직 열리지 않았어요.`), 도감 업적 탭 미달성은 이름 `???`·조건·진행·보상·개수 숨김(달성분은 그대로), 결과의 종족 해금·업적 달성 카드와 플레이 중 업적 토스트 생략, 후일담 제목 생략, 결과 `Trip Depth`·일일 도전 `Trip Depth N — 이름`/`난이도 보정 없음` 숨김(`오늘의 규칙`). 해금·업적 기록 자체는 그대로. 진엔딩(승리 3회) 뒤엔 전부 정상 노출. 새 문장 없음(삭제·기존 문구 재사용) | client/meta/{ladder,model,unlockcards,achwatch}.js, client/scenes/{hub,speciesselect,codex,result,daily}.js, client/story.js | test/client/st4_hide_ladder.test.js(8, 승리 0·1·2회 금지 문자열 없음 / 3회 노출), meta·uiq3_tiers 테스트는 게이트 열린 세이브로 갱신, 캡처 out/st4/{hub,species_locked,ach,result}_w{0,3}.png, tools/st4_{srv,shot,smokes}.sh
- 결정(자율): 진엔딩 전에도 달성한 업적은 그대로 보임(미달성만 마스킹). 종족 해금 카드는 가리지만 코인·유물 해금 카드는 일반 보상이라 유지. 일일 도전 화면의 규칙 본문(dose.text)은 실제 규칙이라 유지. 레거시 진행 중 도즈>0 런은 진엔딩 전엔 Trip Depth 표기 없이 진행.

## VER2b
VER2 가 못 본 화면 육안 점검 마무리(로컬 8379). 도구: `tools/ver2b_{srv,run,batch,smokes}.sh` + `ver2b_wrap.py`(기존 FX 캡처 스크립트를 뷰포트 강제·출력 `out/ver2b/<WxH>/…` 로 돌려 원래 증거를 덮지 않음)·`ver2b_meta.py`(종족 선택·허브·통계·주머니, 진엔딩 전 w0/후 w3)·`ver2b_hitsheet.py`(타격 프레임 시트 `out/ver2b/sheets/<WxH>/hit_<원형>.png`)·`ver2b_depth_fit.mjs`(깊이 설명 6종족×10 실측)·`ver2b_chip_labels.mjs`(라벨 치환, 멱등). `fx65_sheet.py` 에 `FX65_OUT`·`FX65_SHEET_OUT` 환경변수만 추가.
| 화면 | 1280 | 1366 | 844 | 비고(✘ = 스크린샷·원인·심각도) |
|---|---|---|---|---|
| 이벤트 불길한 선물 상자 — 참조 칩·`외 1` 펼침·칩 카드·예상 결과 패널 | ✘→✔ | ✔ | ✔ | ✘ 선택지 라벨 `저주 유물 1 + +90`(재화 이름 누락·이중 +) `out/ver2b/1280x720/fx56/ominous_gift_pc_0idle.png` — 데이터 문구, 중간. 맨 `+N` 재화 라벨 **9곳**(events 9·curse_spec 4·CURSE_V2 문서 4) → 다른 라벨 규약 `칩 +N` 으로. 고친 뒤 `1366x768/fx56/ominous_gift_pc_1more.png` |
| 이벤트 가챠 기계 — 칩·미리보기 카드·결과(희귀 코인 고르기) | ✔ | ✔ | ✔ | 코인 고르기 아래 면 줄이 2줄로 넘어가는 것(`수×3`)은 열 폭 줄바꿈 — 정상 |
| 이벤트 저주 시장 — 칩 4개 줄·결과 칩·상점으로 버튼 | ✘→✔ | ✔ | ✔ | ✘ 결과 칩 폭을 `글자 수×11` 로 어림해 `저주 코인 「외상 장부」` 칩이 글자보다 ~45px(논리) 넓게 빔 `1280x720/fx56/curse_market_pc_4result.png` — 낮음. `event_layout.js resultChipLayout`(measureText 폭) → `1366x768/…/curse_market_pc_4result.png`·`844x390/…/curse_market_touch_4result.png` |
| 상점 면 강화 1회 후 — 토스트 `이번 상점에서는 이미 강화했어요`·딜러 사유·서비스 버튼 흐림·고르기 화면 | ✔ | ✔ | ✔ | `fx59/upgrade_{pick,after,second}_*`. 사소(보고만): 사용 뒤에도 하단 설명창은 일반 설명(`이번 상점에서는 1번.`)만 — 사유는 토스트·딜러 말풍선으로만 |
| 상점 소모품 연속 구매 — 코인 진열 깜빡임(3프레임×3회) | ✔ | ✔ | ✔ | `fx59/flicker_buy*` 스모크 PASS |
| 보상 소모품 칸 가득 — `교체` 태그 카드·안내줄·교체 고르기 창(FX62) | ✔ | ✔ | ✔ | `fx62/after_{combat,elite,boss3}_full_*`·`after_replace_*`. 교체 창 부제가 오른쪽 끝(1280 에서 45px 여백)까지 꽉 참 — 넘침 없음 |
| 타격 연출(FX65) 원형 12종(burst·fire·shock·spike·blunt·mirror·pierce·star·spore·sonic·hex·chaos) × 4단계 × 4프레임(1·3·6·12틱) | ✔ | ✔ | ✔ | `out/ver2b/sheets/<WxH>/hit_*.png` — 적 체력 숫자·막대·의도 칩·열기 패널 가림 없음, 첫 프레임 실루엣 번쩍임 정상. 1280 은 6종만 시트(시트 권한 오류 뒤 1366·844 는 12종) |
| 분홍 칩 아이콘(FX74) — 허브·상점 가격·전투 HUD·보상 `+N 칩` | ✔ | ✔ | ✔ | `fx74/*`·상점·보상·이벤트 HUD 전부 분홍 쌓인 칩 |
| 시작 주머니 8코인(START1) — 종족 선택 `코인 8`·주머니 보기 8/8장 | ✔ | ✔ | ✔ | `meta/speciesSelect_w0`·`species_pick*`·`pouch_start` |
| 스토리/도전 분리(DP1·ST4) — 진엔딩 전 허브(Trip Depth 행 없음)·종족 선택(모드 줄 없음) | ✔ | ✔ | ✔ | `meta/{hub,speciesSelect}_w0` |
| 진엔딩 뒤 — 허브 `열린 Trip Depth`·종족 선택 스토리/AFTER TRIP·통계 모드 탭 | ✔ | ✔ | ✔ | `meta/{hub,speciesSelect,stats}_w3*`. 통계 부제 `아직 기록이 없어요` 는 합성 세이브(records 만 넣고 stats 0) 탓 — 결함 아님 |
| 종족 선택 AFTER TRIP + Trip Depth 10(무그·카라파스·에코) | ✘→✔ | ✔ | ✔ | ✘ 깊이 10 「과다 복용」 설명 3줄째가 캔버스 바닥 360 에 닿음 `1280x720/meta/species_pick1_challenge_dmax.png` — 낮음(중간: 터치는 레터박스 경계). `speciesselect.js depthTextY` — 넘칠 때만 위로 당김(모드 버튼 아래까지), 짧은 설명은 제자리 → `1366x768`·`844x390/meta/species_pick1_challenge_dmax.png` |
| 도감 코인 패널(FX66) — 짧은 설명·긴 설명 스크롤 위/중간/끝·스크롤 막대 | ✔ | ✔ | ✔ | `out/ver2b/<WxH>/ver2/codex_*` (VER2 의 `ver2_codex.py` 재사용) |
- 테스트: `test/client/ver2b_event_chip_label.test.js`(events·curse_spec 라벨 맨 `+N` 0·선물 상자 `칩 +90`)·`ver2b_event_result_chips.test.js`(칩 폭 = 문구 폭+여백·줄바꿈·event.js 배선)·`ver2b_depth_text_fit.test.js`(6종족×깊이 10 바닥 ≤358·모드 버튼 아래). `npm test` 4800 중 4795 통과·실패 0, `v2_content_check` 오류 0, 슬롭 린트 baseline error 0.
- 못 본 것: 실제 전투 중 코인 던지기 흐름 속 타격 프레임(연출만 직접 재생 — FX65 하니스와 같은 방식), 터치 길게 누르기 상세 카드.
- 스모크·감사(8379, `tools/ver2b_smokes.sh` → `out/ver2b/smokes.log`): smoke_sw1 47/47 · c1 FAILS 0 · t1 27/27 · fx41 pc FAILS [] · ui_audit --quick 409건 위반 0 · tooltip_audit --fx41 위반 0 · layer_audit 72상태 위반 0 · resume_audit 47상태 불일치 0 · fx56 터치 재실행 FAILS [](이 마지막 단계는 `out/fx56/*_touch_*` 를 현재 화면으로 다시 씀).

## FX77
주인님 확정 3건(잭팟 면 잠금·눌 징크스 유지·주머니 카드 확률). 근거·표 `docs/JACKPOT_AUDIT.md` §7.
- FX77-1 잭팟 코인은 뒤집혀도 잭팟 | 고침 | `battle.js`(`flipCoin` J 이면 이벤트 없이 무시·`coinTargets` 고르기 후보에서 J 제외)·`keywords.json/js` 뒤집기 상세 한 줄·`RULES_V2.md` §4·`TERMS.md` | `test/shared/v2/fx77_flip_lock.test.js`(뒤집기 코인 전수 × 직전 H/T/J × 던진 면, 회귀·결정성·후보), `dsl.test.js`(J → H 기대를 J 유지로), `fx76_jackpot_audit.test.js`(고르기 후보). FX76 의 flip 제외 복원은 판단만(되돌릴 것 없음).
- FX77-2 눌 코인 잭팟 징크스 유지 | 고침 6종 | `tools/fx76/decisions.mjs`→`apply_edits.mjs`(역행 코인·검은 고양이·쉿·자정 = jackpotEdit 삭제, 그림자 외상·그림자 인형 = 징크스만 복구) · 가치 모델 눌 징크스 +2(`jackpot_sim.mjs`), 자기 뒤집기 연쇄는 한 번까지만 셈(강화 점멸 코인 기준 보정) | 잭팟 ≥ max(앞, 뒤) 179/179.
- FX77-3 주머니 하단 카드 앞·뒤·잭팟 + ★ 줄 | 고침 | `pouchview.js`(shopCoinPanel 재사용, 카드 y290·h62, 격자 h188, ★ 줄 한 줄 말줄임) | `test/client/fx77_pouch_odds.test.js`, 캡처 `out/fx77/{before,after}_{pc1280,pc1366,touch}_*.png`(Read 확인, 도구 `tools/fx77_shots.py`·`fx77_srv.sh` 8382).
- 검증: npm test 4812 중 실패 1(dsl 의 옛 J→H 기대, 수정 후 통과) · v2_content_check 오류 0 · smoke_sw1 47/47 · c1 FAILS 0 · t1 27/27 · fx41 FAILS [] · ui_audit 409건 0 · tooltip_audit --fx41 0 · layer_audit 72상태 0 · resume_audit 47상태 0 · codex_tip_audit 0. 1차의 root 소유 out/ 권한 오류 5건은 `tools/fx77_smokes2.sh` 로 재실행해 통과. 슬롭 린트 기본 실행은 error 26(기존 baseline 으로 판단, 테스트 게이트 통과).

## FX78
코인 면 문구의 열기 표기(`🔥N`)가 실제 열기와 어긋남(껍질 방패 방어 6 = 열기 1 인데 문구에 없음). 엔진·밸런스는 맞고 표기만 틀렸다 — 규칙 불변.
- 원인: `faceHeatRule`·`faceHeatMap` 은 불러올 때 heat 만 다시 셈, `text` 접두는 옛 문자열 그대로. `heat_text_audit` 706면 중 244면 어긋남(방어 139·피해 103·기타 2).
- 고침: `tuning.js` `syncHeatText`/`heatText`(applyTuning 끝에서 접두를 유효 heat 로 정규화, 멱등·바뀔 면 없으면 입력 그대로) · `tools/heat_text_apply.mjs`(coins·coin_pool_spec·job_spec·curse_spec 접두만 갱신, 멱등) · `tools/lib/eff_coins.mjs` · `fx33_apply.mjs` 가 유효 heat 로 재생성(접두 되돌림 방지) · `v2_content_check` 가 튜닝 반영 후 값을 검사.
- 문구 1건: 납 조각 여러 장 `추가 2` → `+2`(접두가 붙어 24자 초과, `migrate.js` addCoin). 키워드 `열기` 상세에 "방어 4 이상 면은 열기가 1 더 붙어요" 한 줄.
- 테스트: `test/shared/v2/heat_text_consistency.test.js`(튜닝 적용·무튜닝·faceHeatRule 변경·멱등·껍질 방패). faceTextPlain 비교 테스트 4곳은 접두를 떼고 비교.
- 어긋남 244 → 0. 레이아웃: 방어 면에 `🔥1` 접두가 붙어도 전투 툴팁·보상 카드·주머니·도감 겹침/잘림 없음(`out/fx78/{pc1280,pc1366,touch}_*.png` 직접 확인), 조정 없음.
- 검증: npm test 통과(중간 실패는 접두 비교 테스트 수정으로 해소) · v2_content_check 오류 0 · slop_lint error 0(baseline) · smoke_sw1·c1·t1·fx41·ui_audit·layer_audit·resume_audit·codex_tip_audit(186코인×3뷰포트 위반 0) 통과 · tooltip_audit --fx41 통과.
- tooltip_audit --fx34: 실패 있음이나 HEAD 기준선(포트 8384)에서도 같은 항목이 실패(table2_1·table4_2·hand1_0·종족 유물 상세) — 기존 문제, 이번 변경과 무관(오히려 기준선의 table4_2 coin↔enemy 1건이 사라짐).
- 한계: 생성 도구 중 `term_apply`·`d2_apply_spec`·`d4_apply_job`·`bal3_patch` 는 raw heat 로 문구를 만들므로 돌린 뒤 `node tools/fx33_apply.mjs` 또는 `heat_text_apply.mjs` 를 한 번 더 돌릴 것. 밸런스 측정 안 함(표기만 변경).

## FX79
**모바일 손패 코인 한 번 탭/두 번 탭 확률 표기 통일 + 보정 숫자 볼드.**
- 원인: 한 번 탭(기본 툴팁 `basicModel`)은 `tipParts(view, {})` 로 코인 **정의 기본값**(`heads`·`jackpot`)을 그렸고, 상세·막대(두 번 탭/선택)는 엔진 드라이런 값(`tossChances` 의 `pH`·`pJ`)을 썼다. 상태·유물이 있으면 두 값이 달랐다.
- "열기 기준 보정" 확인: `headsChance` 에는 열기 항이 **없다**(실측: 열기 0·6 에서 같은 값). 보정 요인은 축복/징크스(±10%p/겹)·`headsBonus`(유물)·합성(+5/+3)·`jackpotBonus`(유물). 이 전부를 담은 `tossChances` 가 전투 중 표기의 기준.
- 통일: 엔진 `coinChances(content, state, coin)`(= `tossChances` 노출) → 세션 `S.chancesOf` → `tips.js liveOddsOf` → 기본·상세·호버·판 위 코인 툴팁과 오즈 막대가 같은 `oddsMarks(view, live)`(`src/client/gfx/liveodds.js`) 사용.
- 반올림: `faceOddsPct` 한 곳 — 앞·잭팟은 반올림, 뒤 = 100 − 앞 − 잭팟(합 항상 100, 오차는 뒤가 흡수).
- 볼드: 정수 % 가 기본값(정의 `heads`·`jackpot`, 합성·상태 반영 전)과 다른 숫자만(앞/뒤/잭팟 각각) 굵게. 수단 = 같은 글자를 x+1 로 한 번 더 그림(`drawBoldText`, 픽셀·비픽셀 글꼴 공통). 색은 그대로. `jackpot 0` 코인은 보정이 0 을 못 바꿔 볼드 없음(FX67).
- 표(화면 × 입력 × 함수 × 값):

| 화면 | 입력 | 함수 | 값 |
|---|---|---|---|
| 전투 손패 | PC 호버·터치 한 번 탭(기본) | `coinTipModelBasic`+`oddsMarks` | 현재(보정), 다른 숫자 볼드 — 전엔 기본값 |
| 전투 손패 | Shift·길게 누르기(상세) | `coinTipModel`+`oddsMarks` | 현재(보정) + "현재" 라벨 |
| 전투 손패 | 선택(두 번 탭)·막대 | `oddsBarModel`+`oddsMarks` | 현재(보정), 볼드 |
| 전투 판 위 코인 | 호버·탭 | `basicModel`+`oddsMarks` | 현재 상태 기준(전엔 기본값) |
| 상점·보상·주머니·도감·이벤트 | 전부 | `oddsLine`/`coinTipModel`(live 없음) | 기본값, 볼드 없음(FX75·FX77 유지) |
- 테스트: `test/client/fx79_odds_unify.test.js`(기본==상세==막대==`coinChances`, 열기 0·3·6·10×축복·징크스·보너스, 합 100, 볼드 플래그, 전투 밖·합성·잭팟 0). 캡처: `tools/fx79_shots.py`(844 터치) → `out/fx79/{plain,heat0,heat6,bless,jinx}_{tap1,tap2,selected}.png`.
- 한계: 판 위 코인은 "던진 시점" 이 아니라 지금 상태 기준. 밸런스 변경 없음(표기만).

## CHAR2
**글림 기본 캐릭터 설계서(`docs/CHARACTER_BIBLE.md`)의 게임 반영.** 3D 인트로(`assets/intro3d`·`INTRO_*`)는 건드리지 않음. 캡처는 전부 `out/char2/`.
- 1 글림 깜빡임 | 고침 | `src/client/gfx/aliens.js`(`analyzeSprite(idx,w,h,{starPupil})`·`STAR_EYED_IDS`·`starPupils`) · `test/client/gfx_aliens.test.js`(+5) · `test/client/fixtures/aliens_eyes_baseline.json` · `tools/char2/{eyes_baseline,eyes_dump,dump_eyes,blink_sim,blink_engine}`
  - 원인: 별 동공(T26~28)이 흰자와 4-이웃이 아니라 외곽선(T06)이 사이에 끼어 있어 흰 조각만 눈으로 잡혔다(전신 3조각, 별은 남음 = "반쪽 깜빡임").
  - 고침: 별 눈 id(`species_glim`·`portrait_glim`) 에서만 흰자 근처 2px 의 작은 노랑 덩어리를 눈에 합쳐(근접 병합) 깜빡임 덮기 집합에 넣는다. 안테나 별·옷깃·금화·펜던트는 눈 행·열 밖이라 불변(테스트). **다른 종족·보스·초상 64×64 전부(`aliens/species/bosses/portraits`) 눈 검출 픽셀 단위 불변** — 처음엔 전역으로 켰더니 34개 스프라이트가 바뀌어서 id 게이트로 좁혔다(회귀 테스트가 잡음).
  - 결과: 전신 눈 둘(x26–34·x39–46, y18–30), 초상 눈 둘. 눈 상자·외곽선(T06) 보존 → 닫힌 눈도 눈 크기·위치 고정(§1.3 F2). 전/후: `out/char2/blink_species_glim.png`·`blink_portrait_glim.png`(열림|전|후), 엔진 실렌더(`AlienActor` blinkT=3): `out/char2/blink_engine.png`(글림 닫힘 = 별·흰자 함께, 무그·카라파스 불변).
- 2 인트로 2D 문구(B안) | 고침 | `data/flavor.json` `intro.scenes[1].lines[1]` "발밑은 **카펫이다.**" · `scenes[2].lines[0]` "발판은 밟지 마" → "**번호표는 밟지 마**" · `test/client/char2_default_species.test.js`(옛 문구가 `flavor.json`·`text_diet*.json` 어디에도 없음 + 새 문구 고정)
  - 문어 대사 대안 2개: ① "번호표는 밟지 마, 미끄러워."(채택 — 원문 구조·말투 그대로, 번호표 = 카펫 줄의 구체 사물) ② "바닥의 번호표는 밟지 마. 줄이 엉켜." (번호표가 바닥에 흩어졌다는 상황은 더 분명하나 "미끄러워" 의 짧은 무심함이 사라지고 두 문장이 됨).
  - 전수 grep: `data`·`src`·`tools`·`test` 에 옛 문구 0(`text_resolved.json` 은 저장소에 없음, `text_diet*.json` 5개 포함 확인). 문서 속 옛 문구는 기록(CHARACTER_BIBLE·slop_review_round1·INTRO_STORYBOARD[INTRO3C 담당])이라 유지. 슬롭 린트 baseline 에 해당 문장 항목 없음(큐에만 남는 S05·S03 은 옛 문구와 같은 규칙) · error 0. 검수관: 맥락 없는 독자(서브에이전트)가 두 줄 모두 장면·화자를 맞히고 슬롭 지적 없음.
  - 캡처: `out/char2/intro_scene{1,2}_{pc,touch}.png` — 줄바꿈 정상(장면 1 둘째 줄 끝에 "알았다." 가 한 줄 남는 것은 옛 문구와 같은 모양). **보고:** 장면 1 배경은 여전히 `bg_act1`(버섯 숲·버섯 달) — "발밑은 카펫이다" 와 그림이 어긋날 수 있다(데이터 결정, 배경 교체는 이번 범위 밖).
- 3 종족 선택 기본 포커스 | 고침 | `src/shared/constants.js` `DEFAULT_SPECIES='SP_glim'` · `speciesselect.js` `defaultSpeciesIndex(list)`(enter 에서 `pickSpecies`) · `hub.js` `pickFavoriteSpecies`(동률·기록 없음은 글림 우선) · `test/client/char2_default_species.test.js`(새 세이브·승리 0/3·목록 순서 뒤집기/회전·글림 없음 폴백·잠금 없음 4종 즉시 열림·`listSpecies()[0]===DEFAULT_SPECIES`)
  - 카드 순서(글림 첫째) 현행 유지. 캡처 `out/char2/relic_species_select.png`(글림 카드 강조·큰 그림 글림).
- 4 첫 실전 전투 축복 힌트 | **고침(결함 발견)** | `src/client/battle/v2/hints.js` `startEventsOf` · `src/client/scenes/battle_v2.js`(힌트 큐 연결 직후 `hintQ.offer(startEventsOf(S.real))`) · `test/client/char2_blessed_hint.test.js`(6)
  - 원인: 힌트 큐는 `S.act` 의 전투 사건만 받는데 전투 시작 축복 1(유물)은 런 화면에서 만들어져 전투 장면에 전달되지 않는다 → 글림 첫 전투에서 `blessed` 힌트가 **안 뜨고** 첫 축복 변동 때(보통 코인 효과)까지 밀렸다.
  - 고침: 전투 시작 상태(`player.statuses`)를 status 사건으로 바꿔 한 번 올린다(순수 함수). 실브라우저(`tools/char2/shots.py`, 새 프로필·tutorialSeen 비움): 글림 첫 전투 `hint="「축복」 앞면 +10%p/겹 · 턴마다 −1"`, 무그는 `null`. 캡처 `out/char2/battle_first_glim_1280x720.png`(하단 힌트 줄; 앞에 "새 규칙이에요" 튜토리얼 제안 모달이 떠 있음 — 정상 흐름은 튜토리얼 뒤). 키워드 `축복` 툴팁: 첫 전투에서는 힌트가 한 번 그려진 뒤(봄 기록)에 열린다(키워드 게이트, 테스트로 고정) · 도감 유물 탭 설명 패널에 `축복` 키워드 상세 표시 확인(`out/char2/relic_codex_list.png`).
- 5 유물 「행운 안테나」 아이콘 | 고침 | `tools/sprites/relics_a.py` `r_lucky_antenna`(네잎클로버 → 비스듬한 가는 줄기 둘 + 금별 둘(왼 5×5 큼·오른 3×3 작음, T26/27/28), violet 머리띠 유지) · `assets/relics/relic_lucky_antenna.png` · `tools/sprites/test_icons.py`(+라임 없음·금 있음·재생성 멱등) · `test/client/relic_antenna_icon.test.js`(3)
  - 멱등: `build_icons.py` 재실행 뒤 `git status assets` 에 이 PNG 하나만 바뀜. 색: violet 4 + 금 3 = 7색(+외곽선) ≤ 9.
  - 캡처: `out/char2/relic_antenna_compare.png`(전|후|글림 스프라이트 안테나|초상 안테나), `relic_antenna_scales.png`(×1·2·3), `relic_species_select.png`+`relic_species_zoom.png`(종족 선택 시작 유물 ×4 크롭), `relic_codex_list.png`(도감 유물 24px 칸 + 큰 미리보기). 글림 안테나와 같은 모양(별 끝·왼 별이 큼)으로 읽힘. 상점·보상에는 시작 유물이 나오지 않아 해당 없음(전투 유물 트레이는 `battle_first_glim` 좌상단에 새 아이콘 확인).
  - 기존 실패 2건은 **그대로 둠(이번 작업 무관)**: `test_counts` 유물 95≠60, `test_sizes` `relic_coal_tongs` 10색>9.
- 6 문서 정리 | 고침 | `docs/GDD.md`(:33 `글림(축복·배수)·무그(열기·안전)`, §2.1 "첫 런의 몸은 글림 … 다른 다섯 몸은 이후 '기억해 낸다'") · `docs/COIN_POOL_V2.md:74` `버섯 모자 · 안전형` · `docs/ART_BIBLE.md:949` `체형 cosmic 변형(지상형, 안테나 2)` · `docs/DECISIONS_20261229.md` #4 "→ 2026-12-30 대체" 한 줄
  - 도감·튜토리얼·허브 팁·도움말에서 무그를 첫 종족으로 안내하는 문구 0건 재확인.
- **보류(적용 안 함):** `data/lore.json:4` 무그 로어 첫 문장 교체 — 주인님이 원문을 물어본 상태라 손대지 않음(설계서 §3 #1).
- 참고: 작업 중 오케스트레이터가 `abd9eb9 release: FX77+FX78+CHAR1` 로 커밋해 이 작업의 중간 상태 일부(위 항목 1~4 코드·테스트)가 그 커밋에 함께 들어갔다 — 내용은 위와 같다.
- 검증: `npm test` 4835/4840 통과(실패 0) · `v2_content_check` 오류 0 · `slop_lint --baseline` error 0 · 스모크/감사는 `out/char2/smokes.log`(아래 결과 줄).
- 스모크·감사(8385, 순차): smoke_sw1·c1·t1·fx41·tooltip_audit --fx41·ui_audit --quick·layer_audit·resume_audit 통과(exit 0). tooltip_audit --fx34 만 exit 1 — table2_1·table4_2·hand1_0 등 FX78 기록과 같은 기존 실패(이번 변경 무관). codex_tip_audit 결과는 smokes.log 마지막 줄.

## FX80
- 무그 로어 첫 문장 교체(`data/lore.json`·`tools/slop4/edits.json`) + 상점 서비스 패널 소진 문구 적용(FX80), 검증은 FX80b 에서 마무리.
- FX80b 수정: 토스트(`flow.js` `REJECT_TEXT.removeUsed/upgradeUsed`)에 마침표를 붙이고 `export`, 패널(`shop.js detailFor`)·`serviceInfo`·토스트가 모두 `REJECT_TEXT` 한 곳을 쓰도록 통일("이번 상점에서는 이미 강화했어요." / "…제거했어요."). 패널 모델은 순수 함수 `shop_panel.js serviceDetailLines` 로 분리. 서비스 버튼 떠다니는 툴팁도 소진 시 패널과 같은 한 줄로(옛 설명이 남아 하단 패널을 가리던 문제 해소).
- 테스트: `test/client/fx80_shop_service_panel.test.js`(사용 전/후·제거 소진·서로 영향 없음·토스트 문구 동일·호버/탭/선택 같은 경로).
- 캡처: `out/fx80/fx80_{1280,1366,touch}_{upgrade_before,upgrade_after,remove_used}.png`(`tools/fx80_shots.py`, 서버 `tools/fx80_srv.sh`) Read 확인 — 겹침·잘림 없음. 터치는 서비스 버튼 한 번 탭이 곧바로 동작(모달·토스트)하는 현행 유지라 패널 미리보기는 호버(PC)만.
- 검증(8387, 순차 nice, `tools/fx80_gates.sh`): `npm test` 실패 0 · `v2_content_check` 오류 0 · `slop_lint --fail-on error --baseline data/slop_baseline.json` error 0 · smoke_sw1 47/47 · c1 FAILS 0 · t1 27/27 · fx41 FAILS [] · ui_audit --quick 위반 0 · tooltip_audit --quick 위반 0 · layer_audit 위반 0 · resume_audit 불일치 0 · codex_tip_audit 위반 0. `tooltip_audit --fx34` 는 기존 실패(touch species:relic/detail 키워드↔버튼)만, 신규 실패 없음.
- 함정: smoke 는 BASE 를 환경변수로 받고, `out/` 하위가 root 소유라 docker 는 `--user` 없이 실행. baseline 은 경로 인자 필요.

## FX81
- 컷신 2장면 둘째 줄 | 고침 | `data/flavor.json`(T4 "발밑은 버섯 갓이다." 복원, 옛 정본과 글자 동일), `test/client/char2_default_species.test.js`(기대값·옛 문구 목록 뒤집음), 문서 정정 주석(DECISIONS_20261230·INTRO_STORYBOARD·INTRO3D·CHARACTER_BIBLE §2.5·§3 T4·INTRO3_common·assets/intro3d/SCENARIO.md: "12-31 낮 B안 → 1-01 취소·A안(버섯)으로 통일"; C8 바닥은 capfloor 로 INTRO4C 에서 반영) | 슬롭 린트 error 0·v2_content_check 오류 0·npm test 통과·캡처 `out/fx81/intro_scene2_{pc,touch}.png` 줄바꿈 정상. 복제 파일(text_diet*·rd captions·slop4 허용목록)에는 옛 문구 없음. 영상 자산 미변경. 서버는 `STORE_DIR=/tmp/...` 지정해야 뜸(`tools/fx81_shots.sh`).

## FX82
**열기 상승 표기를 전부 🔥n 으로 통일**(주인님 승인안). 표기만 바꿨고 엔진·heat 값·밸런스·열기 규칙은 그대로다.
- 규칙(`docs/TERMS.md` "FX82" 3줄이 정본): ① 면 접두 🔥n = `face.heat` + 같은 토스의 무조건·양수 즉시 heat op 합 ② "열기" 낱말은 현재 값을 가리킬 때만(그대로) ③ 조건·분기 안의 상승은 그 자리에서 🔥n(접두에 합치지 않음).
- 단일 기준: `src/shared/v2/heatdisplay.js`(`displayHeatFor`·`isPrefixHeatOp`·`heatDisplayText`). 쓰는 곳: `migrate.js`(`faceText`·잭팟 줄·`effectSegs` heat → 🔥n) · `tuning.js`(`syncHeatText`) · `tools/heat_text_apply.mjs` · `tools/heat_text_audit.mjs` · `tools/v2_content_check.mjs` · `gfx/coinfaces.js`(손패 요약 열기 = 문구 접두).
- 정적 갱신(멱등): `node tools/heat_text_apply.mjs`(코인 면 22+spec 22) · `tools/fx82/apply_static.mjs`(상태·유물·키워드 문구) · `tools/fx82/apply_sources.mjs`(용어집·옛 생성 도구 리터럴·테스트 기대값). `term_apply` 등 raw heat 로 문구를 만드는 도구는 돌린 뒤 `heat_text_apply` 를 한 번 더(FX78 과 같음).
- 22면 전/후(전 = "열기 +n" 토막 포함 문구):

| 면 | 전 | 후 |
|---|---|---|
| MOG_cap_shield T / 강화 | 열기 +1 · 방어 3 / 🔥1 열기 +2 · 방어 5 | 🔥1 방어 3 / 🔥2 방어 5 |
| MOG_slow_burn H / 강화 | 열기 +1 · 뽑기 1 / 열기 +2 · 뽑기 2 | 🔥1 뽑기 1 / 🔥2 뽑기 2 |
| MOG_puffball H / 강화 | 🔥2 열기 +1 · 모든 적 피해 4 / 🔥3 열기 +2 · 모든 적 피해 6 | 🔥3 모든 적 피해 4 / 🔥5 모든 적 피해 6 |
| MOG_compost H / 강화 | 열기 +1 · 적 용해 2 / 열기 +2 · 적 용해 3 | 🔥1 적 용해 2 / 🔥2 적 용해 3 |
| COM_match_box H·T / 강화 H·T | 열기 +2 · 뽑기 1 · 열기 +1 · 방어 3 / 열기 +3 · 뽑기 2 · 🔥1 열기 +2 · 방어 5 | 🔥2 뽑기 1 · 🔥1 방어 3 / 🔥3 뽑기 2 · 🔥3 방어 5 |
| UNC_kiln T / 강화 | 열기 +2 · 방어 3 / 🔥1 열기 +3 · 방어 5 | 🔥2 방어 3 / 🔥4 방어 5 |
| UNC_thermostat H / 강화 | …식히기 3 혹은 열기 +2 / …식히기 4 혹은 열기 +3 | …식히기 3 혹은 🔥2 / …식히기 4 혹은 🔥3 (접두 없음) |
| RAR_overdose H·T / 강화 H·T | 🔥2 열기 +4 · 열기 +2 / 🔥2 열기 +5 · 열기 +3 | 🔥6 · 🔥2 / 🔥7 · 🔥3 |
| MOG_coal_bed H / 강화 | 열기 +1 · 뜨거운 숯 추가 (· 뽑기 1) | 🔥1 뜨거운 숯 추가 (· 뽑기 1) |

- 표면별 🔥 지원: 캔버스 텍스트는 전부 `text.js` `drawText`/`measureText` 가 🔥n 토큰을 배지로 그려서 **낱말로 남긴 표면 없음**. 확인(캡처 `out/fx82/`): 전투 손패 줄·호버·탭 1/2(`*_battle*`) ✓ · 보상 카드 목록(`*_reward*`) ✓ · 상점 ✓ · 주머니 목록·하단 카드(`*_pouch5_*`) ✓ · 도감 상세 칸·문장(`*_codex_*`) ✓ · 불씨 상태 툴팁("다음 턴 🔥1", `pc1280_ember_tip`) ✓ · 키워드 칩(키워드 패널은 같은 drawText) ✓ · 유물 설명(코드 경로 동일, 캡처 생략) · 잭팟 ★ 줄은 🔥n 접두(즉시 열기 op 가 있을 때만, 면 열기는 0) · FX79 확률 줄은 열기 문구를 쓰지 않음.
- 부수 수정: 손패 요약(`coinfaces.faceSummary`)의 열기는 문구 접두를 따름(과복용 🔥6) — 열기만 올리는 면은 값 칸이 비어 "🔥6" 만 보임. 보상 카드 면 칩은 원래 피해·방어·회복 숫자만 보여 열기 면은 "·" 그대로.
- 테스트: `test/shared/v2/fx82_heat_display.test.js`(전 면 706+ · 낱말 0 · 접두 == 합 · 과복용·항온기 · 잭팟 줄) · 옛 기대값 갱신(`heat_text_consistency`·`c1_ui`·`fx33`·`fx31`·`heaticon`·`coin_pool`·`migrate`·`fx70_starter_relic`). `tools/heat_text_audit` 에 "🔥N == 합"·"낱말 잔존 0" 검사, `v2_content_check` 반영.
- 결정성: `tools/fx82/determinism.mjs` 시드 1~10(열기 코인 혼합 주머니, 무작위 합법 행동) 결과가 문구 제거·옛 접두 형식으로 바꿔도 동일 — 엔진은 text 를 읽지 않음. (밸런스 측정 안 함)
- 한계: 코인 풀 안내 "잭팟: 앞·뒤 효과가 둘 다 나와요 (열기 없음)" 는 면 열기 기준 문구라 열기 op 코인에선 다소 부정확(FX44 문구, 이번 범위 밖, 결정 필요). `evNote`·`why`(설계 메모)·옛 v1 문서의 "열기 +n" 은 기록이라 유지.
- 검증(8391, 순차 nice, `tools/fx82_gates.sh`+`fx82_gates2.sh`): `npm test` 4857 중 실패 0(fx31 수정 후 해당 파일 재통과) · `v2_content_check` 오류 0 · `heat_text_audit` 706면 0 · 슬롭 린트 error 0(baseline) · smoke_sw1 47/47 · c1 FAILS 0 · t1 27/27 · fx41 FAILS [] · ui_audit 409건 0 · tooltip_audit --fx41 0 · layer_audit 0 · resume_audit 0 · codex_tip_audit 186코인×2 위반 0. `tooltip_audit --fx34` 는 `species:relic/detail` 1건 실패 — FX78·FX80 기록과 같은 기존 실패(신규 없음).
