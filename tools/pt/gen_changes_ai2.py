#!/usr/bin/env python3
"""AI2 라운드 변경 기록 → docs/playtest/AI_changes_ai2.md (AI_changes.md 끝에 이어 붙인다).
윤문 행은 out/pt/changes.json 의 199번째 이후(AI2 적용분), 개명·메타·에셋은 아래 표."""
import collections, json, os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
d = json.load(open(os.path.join(ROOT, 'out', 'pt', 'changes.json'), encoding='utf-8'))[199:]
cl = lambda s: s.replace('|', '∣')

RENAMES = [
    ('코인', 'GLM_oracle_eye', '신탁의 눈', '미리보기 눈알', '`X의 Y` + 추상어(신탁). 효과(다음 굴림 예지)를 그대로 말하는 사물 이름'),
    ('코인', 'NUL_void_drum', '공허 북', '먹통 북', '`공허` 5곳 중 1곳. 플레이버("두드려도 소리가 안 난다")에 맞춰 사물형'),
    ('코인', 'UNC_void_coin', '공허 코인', '수줍은 코인', '`공허` 반복. 플레이버("들여다보면 쑥스러워한다")에서 가져옴'),
    ('코인', 'UNC_time_warp', '시간 왜곡', '접힌 시계', '외래·추상 조어. 플레이버("시간을 접으면")'),
    ('코인', 'UNC_prophecy', '예언', '점괘 쪽지', '추상 한자어 2음절. 플레이버("적혀 있다")'),
    ('코인', 'RAR_fate_dial', '운명 다이얼', '눈금 없는 다이얼', '`운명` 금지어. 플레이버("눈금이 없어서")'),
    ('코인', 'RAR_infinity_coin', '무한 코인', '눌러앉은 코인', '`무한` 2곳(코인·가방). 효과(턴이 끝나도 손에 남는다)'),
    ('유물', 'REL_void_pupil', '공허 눈동자', '윙크 눈동자', '`공허` 반복. 플레이버("한쪽만 깜빡인다")'),
    ('유물', 'REL_void_dial', '공허 다이얼', '왼끝 다이얼', '`공허` 반복. 플레이버("왼쪽 끝까지 돌리면")'),
    ('유물', 'REL_monks_calm', '수도승의 고요', '수도승 방석', '`X의 Y` + 만능 수식어(고요). 1라운드에서 문서 의존으로 보류했던 것을 GDD·ART_BIBLE·RULES·DATA_SCHEMA·테스트와 함께 처리'),
    ('유물', 'REL_edge_lord', '가장자리 군주', '가장자리 왕관', '추상 한자어(군주). 플레이버("왕관이 얇아서")'),
    ('유물', 'REL_prophets_tongue', '예언자의 혀', '선수 치는 혀', '`X의 Y` + `예언` 3곳. 플레이버("말하기 전에 안다")'),
    ('유물', 'REL_infinite_bag', '무한 가방', '밑 빠진 가방', '`무한` 반복. 플레이버("꺼낼 건 무한하다, 던질 힘은 유한하다")'),
    ('유물', 'REL_greed_engine', '탐욕 엔진', '과속 엔진', '추상어(탐욕)+외래. 효과(안전선 +2, 자해 2배)는 과속에 가까움'),
    ('유물', 'REL_chill_stone', '냉정의 돌', '차가운 돌', '`X의 Y`. 플레이버("손에 쥐면 차갑다")'),
    ('유물', 'REL_callers_ring', '콜러의 반지', '콜 반지', '`X의 Y`. 키워드 `콜` 을 그대로 씀'),
    ('이벤트', 'EV_sand_oracle', '모래 신탁', '모래 점쟁이', '`신탁`·`운명` 계열 정리(본문 `운명` 5곳도 함께 고침)'),
]

with open(os.path.join(ROOT, 'docs', 'playtest', 'AI_changes_ai2.md'), 'w', encoding='utf-8') as w:
    cnt = collections.Counter(x['c'] for x in d)
    w.write('\n## AI2 라운드 (이미지 글자·마케팅 문구·이름·구조 지표)\n\n')
    w.write(f'윤문 {len(d)}건(' + ', '.join(f'{k} {v}' for k, v in cnt.most_common()) + f') + 개명 {len(RENAMES)}건 + 메타·소개 문구 3곳 + 에셋 삭제 1건. 의미·수치·키워드 용어·ID 는 그대로다. 이름 변경은 ID 가 있는 줄(GDD·ART_BIBLE·DATA_SCHEMA·assets_manifest)과 이름만 나오는 줄(RULES·테스트·봇)을 grep 으로 찾아 함께 바꿨다(`tools/pt/rename_ai2.py`). BALANCE_NOTES 등 과거 기록 문서는 당시 이름 그대로 둔다.\n\n')
    w.write('### A. 이미지·에셋\n\n| # | 위치 | 전 | 후 | 이유 |\n|---|---|---|---|---|\n')
    w.write('| 1 | assets/logo/logo_sub.png·json, assets_manifest.json `logo_sub`, tools/sprites/logo.py `sub_logo()` | 이미지에 구운 부제 `코인 던지는 우주 도박꾼`(사용처 0) | 삭제(생성 코드·매니페스트·테스트 `test_ui.py`·`pxmock.py`·ART_BIBLE·UI_ASSET_LIST 갱신) | 장르 키워드를 묶은 홍보 문구. 이미 화면에서 내렸고 대체 문구는 쓰지 않는다 |\n\n')
    w.write('### B. 메타·소개 문구\n\n| # | 위치 | 전 | 후 | 이유 |\n|---|---|---|---|---|\n')
    w.write('| 1 | src/client/index.html `<meta description>` | 트립플립 — 싸이키델릭 픽셀 외계인 코인 토스 로그라이크 | 트립플립 — 앞면과 뒷면이 다른 코인을 던져 판돈을 쌓고, 배드 트립이 오기 전에 정산하는 웹 로그라이크. 가입 없이 바로 시작. | 장르·분위기 키워드 나열 → 재미 한 가지(던져서 쌓고 멈출 때를 정한다) |\n')
    w.write('| 2 | package.json `description` | TRIPFLIP — 싸이키델릭 픽셀 외계인 코인 토스 로그라이크 | TRIPFLIP — 코인을 던져 판돈을 쌓고 배드 트립이 오기 전에 정산하는 웹 로그라이크 | 같은 이유 |\n')
    w.write('| 3 | README.md 2행 | 싸이키델릭 픽셀 외계인 코인 토스 로그라이크. 웹, 무료, PvP 없음. … | 앞면과 뒷면이 다른 코인을 던져 판돈을 쌓고, 배드 트립이 오기 전에 정산하는 웹 로그라이크. 한 번 더 던질지가 매 턴의 질문이다. 무료, PvP 없음, … | 같은 이유 |\n\n')
    w.write('### C. 개명 (이름 짓기 감사)\n\n| # | 분류 | ID | 전 | 후 | 이유 |\n|---|---|---|---|---|---|\n')
    for i, (c, id_, o, n, r) in enumerate(RENAMES, 1):
        w.write(f'| {i} | {c} | {id_} | {o} | {n} | {r} |\n')
    w.write('\n### D. 윤문\n')
    for c in dict.fromkeys(x['c'] for x in d):
        w.write(f'\n#### {c}\n\n| # | 위치 | 전 | 후 | 이유 |\n|---|---|---|---|---|\n')
        for i, x in enumerate([y for y in d if y['c'] == c], 1):
            w.write(f"| {i} | {x['f'].split('/')[-1]} {x['where']} | {cl(x['o'])} | {cl(x['n'])} | {cl(x['r'])} |\n")
print(len(d), 'rows')
