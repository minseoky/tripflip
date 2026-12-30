"""DP1: 용어집에 Trip Depth 항목을 추가(멱등, 기존 줄 모양을 건드리지 않고 마지막 항목 뒤에 한 줄 삽입). usage: python3 tools/dp1_glossary.py"""
import json

P = 'data/v2/glossary.json'
raw = open(P, encoding='utf8').read()
if '"id": "trip_depth"' not in raw:
    entry = {
        'id': 'trip_depth', 'name': 'Trip Depth',
        'def': '도전 모드(AFTER TRIP)의 난이도 단계 1~10. 스토리 모드에는 없다. 안쪽 데이터 이름은 도즈(dose).',
        'forms': ['Trip Depth N', '도전 모드 · AFTER TRIP', 'Trip Depth N 으로 승리'],
        'forbidden': [{
            'pattern': '(?<![가-힣])도즈(?![가-힣])', 'use': 'Trip Depth(도전 모드)',
            'why': "난이도 축은 도전 모드의 Trip Depth 로 이름을 바꿨다. 플레이어 문구에 도즈를 쓰지 않는다('오버도즈' 같은 이름 안의 글자는 해당 없음).",
            'scope': 'all', 'lint': 'S39',
        }],
        'note': "스토리 모드 화면에는 난이도 표기가 없다(Depth 없음). 일일 도전은 별도 규칙이라 Trip Depth 0 을 쓰지 않고 '기본 규칙'.",
    }
    line = json.dumps(entry, ensure_ascii=False)
    tail = '\n  ]\n}'
    i = raw.rstrip().rfind(tail.strip())
    head = raw[:raw.rstrip().rfind(']')].rstrip()
    raw = head + ',\n    ' + line + '\n  ]\n}\n'
    json.loads(raw)
    open(P, 'w', encoding='utf8').write(raw)
print('ok')
