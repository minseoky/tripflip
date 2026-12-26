# 진행 기록
- 2026-12-25 프로젝트 시작: 사용자 지시 'yolo, 에셋 퀄리티 최우선, 토큰 걱정 없이'. 셸은 rlyeh 에서 가져옴.
- [12-26 21:50] repo minseoky/tripflip 생성·CI(첫 빌드 data/.gitkeep 수정), DNS tripflip.minseoky.me A 레코드 등록, argocd 매니페스트는 로컬 커밋(이미지 첫 빌드 후 push). RD 워커 재기동(rlyeh-rd-worker-2, 7일).
- [12-26 21:55] RD Flow 64 스타일 시험(`out/art/style_test_*.png`): 눈알 블롭·버섯·만화경·고양이 외계인·풍경 모두 첫 시도에 알아볼 수 있는 품질. 코인은 코드로 그린다(생성 모델은 쓰지 않음).
- 진행: F1(fable, GDD/RULES/SCHEMA) + F2(fable, 아트 바이블·trip32 팔레트) 병렬 실행 중.
- [12-26 A3] 배경 완료: `tools/sprites/bg/*.py`(title·act1~3·final·mapbg·interior, `build_all.py`)·`cyclepreview.py`·`bgmock.py`·`test_bg.py`·`test_flash_safety.py` → `assets/bg/` 11세트(title, act1~3, final, map_act1~3+final, booth, lounge; 레이어 far/mid/near + json). 사이클 링(DEEP/VELVET/RAINBOW/MIDH/막별)과 정숙 영역 규칙은 ART_BIBLE §6.4 메모 참조. 검수 시트 `out/art/<slug>_cycle.png`·`bg_<slug>_mock.png`.
- [12-27 03:05] 12-26 23:00경 Claude 5시간 한도(02:30 리셋)로 Q1~Q6·S·AM 전부 실패 → 재실행. 완료분: 기획 3문서·아트바이블·계약서·콘텐츠 데이터·코드 드로잉 에셋(코인·UI·로고·배경·아이콘·FX)
- [12-27 AM 완료] ART_BIBLE §12.4 ID 표 확정(571 항목: code 451 = `assets/` 실물 1:1, RD 118, reuse 2) → `tools/assets/build_manifest.py` → `data/assets_manifest.json`(테스트 `tools/assets/test_build_manifest.py` 10개 통과). RD 캡션 전량 118(`data/rd/captions_{aliens,bosses,species,portraits,events}.json`, 정본 `tools/rd/captions/*.py`, 생성·검사 `tools/rd/gen_captions.py`), 사용법·라운드 계획 `data/rd/README.md`. 보스 ID·위성 이름은 `data/bosses.json` 정본으로 맞춤(위성 14 + 다개체 개체 l/r·sop/alto/bass). 다음: `rd_jobs.py` → 클러스터 생성(적 8장·종족/보스 12장·이벤트 8장) → 선별 → `rd_collect.py`. 클라이언트 메모: `title.js` 의 `bg_title` 단일 ID 는 레이어 ID 와 불일치(ART_BIBLE §12.2 메모 ④).
- [12-27 06:50] v1 배포(sha-c182b90) https://tripflip.minseoky.me . 테스트 2540 통과. 로컬 컨테이너 스모크 k0/k3/k2/k5 진행, QA2(통합·튜토리얼·폴리시) 실행 중. 남음: 약한 에셋 재생성, 도움말, 튜토리얼, 공개 주소 스모크.
