# 진행 기록
- 2026-12-25 프로젝트 시작: 사용자 지시 'yolo, 에셋 퀄리티 최우선, 토큰 걱정 없이'. 셸은 rlyeh 에서 가져옴.
- [12-26 21:50] repo minseoky/tripflip 생성·CI(첫 빌드 data/.gitkeep 수정), DNS tripflip.minseoky.me A 레코드 등록, argocd 매니페스트는 로컬 커밋(이미지 첫 빌드 후 push). RD 워커 재기동(rlyeh-rd-worker-2, 7일).
- [12-26 21:55] RD Flow 64 스타일 시험(`out/art/style_test_*.png`): 눈알 블롭·버섯·만화경·고양이 외계인·풍경 모두 첫 시도에 알아볼 수 있는 품질. 코인은 코드로 그린다(생성 모델은 쓰지 않음).
- 진행: F1(fable, GDD/RULES/SCHEMA) + F2(fable, 아트 바이블·trip32 팔레트) 병렬 실행 중.
- [12-26 A3] 배경 완료: `tools/sprites/bg/*.py`(title·act1~3·final·mapbg·interior, `build_all.py`)·`cyclepreview.py`·`bgmock.py`·`test_bg.py`·`test_flash_safety.py` → `assets/bg/` 11세트(title, act1~3, final, map_act1~3+final, booth, lounge; 레이어 far/mid/near + json). 사이클 링(DEEP/VELVET/RAINBOW/MIDH/막별)과 정숙 영역 규칙은 ART_BIBLE §6.4 메모 참조. 검수 시트 `out/art/<slug>_cycle.png`·`bg_<slug>_mock.png`.
- [12-27 03:05] 12-26 23:00경 Claude 5시간 한도(02:30 리셋)로 Q1~Q6·S·AM 전부 실패 → 재실행. 완료분: 기획 3문서·아트바이블·계약서·콘텐츠 데이터·코드 드로잉 에셋(코인·UI·로고·배경·아이콘·FX)
