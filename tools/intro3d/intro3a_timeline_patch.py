"""INTRO3A timeline.json 등록(멱등): handPoses 끝에 hold_bag·pinch_b·pinch_c 추가(기존 인덱스 불변), fold[] 에 봉투 더미·액자,
silhouetteCanonicalExtra(대조군). 값의 정본은 bag_held.js(BAG_HOLD.pose)·candy_pinch.js(CANDY_PINCH) — 여기서 읽어 옮긴다.
텍스트 편집(남의 트랙·서식은 그대로). usage: python3 tools/intro3d/intro3a_timeline_patch.py
"""
import json, os, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
P = os.path.join(ROOT, 'assets/intro3d/timeline.json')
src = open(P).read()
t = json.loads(src)

cp = json.loads(re.search(r'CANDY_PINCH = (\{.*\});', open(os.path.join(ROOT, 'assets/intro3d/scene/candy_pinch.js')).read(), re.S).group(1))
bh = open(os.path.join(ROOT, 'assets/intro3d/scene/bag_held.js')).read()
pose_src = re.search(r'pose: \{(.*?)\n  \},', bh, re.S).group(1)
hb = {k: json.loads(v) for k, v in re.findall(r'(\w+): (\[[^\]]*\])', pose_src)}

want = [
    ('hold_bag', hb, 'INTRO3A 봉지 쥐기(C4–C5): 엄지 지문 ↔ 검지 MCP 요측 손바닥으로 봉지 윗변 뭉치를 누름, 네 손가락은 편 채(실루엣 5) — 정본 bag_held.js BAG_HOLD.pose'),
    ('pinch_b', cp['candy_b']['pose'], 'INTRO3A 2알째 마젠타 집기(C3) — 정본 candy_pinch.js'),
    ('pinch_c', cp['candy_c']['pose'], 'INTRO3A 3알째 시안 집기(C3) — 정본 candy_pinch.js'),
]


def dump(x):
    return json.dumps(x, ensure_ascii=False)


names = [h['name'] for h in t['handPoses']]
for nm, fingers, note in want:
    entry = {'name': nm, 'fingers': fingers, 'note': note}
    if nm in names:
        # 이미 있으면 값만 갱신(같은 줄 교체)
        m = re.search(r'\n(\s*)\{"name": "%s".*?\}\}?[^\n]*' % nm, src)
        line = m.group(0)
        src = src.replace(line, '\n' + m.group(1) + dump(entry) + (',' if line.rstrip().endswith(',') else ''))
    else:
        i = src.index('"handPoses"')
        j = src.index('"handRestPose"', i)
        seg = src[i:j]
        k = seg.rindex(']')
        src = src[:i] + seg[:k].rstrip() + ',\n    ' + dump(entry) + '\n  ' + seg[k:] + src[j:]

fold_ids = [f['id'] for f in t['fold']]
adds = [{'id': 'envelopes', 'delay': 0.11, 'span': 0.4, 'angle': -20, 'note': 'INTRO3A 봉투 더미(책상 앞 왼 모서리)'},
        {'id': 'photo_frame', 'delay': 0.3, 'span': 0.6, 'angle': 15, 'note': 'INTRO3A 뒤집힌 액자(선반 −z 끝)'}]
for a in adds:
    if a['id'] in fold_ids:
        continue
    i = src.index('"fold"')
    j = src.index('\n  ]', i)
    src = src[:j].rstrip() + ',\n    ' + dump(a) + src[j:]

if '"silhouetteCanonicalExtra"' not in src:
    extra = [
        {'pose': 'hold_bag', 'view': 'dorsal', 'bag': True, 'expect': 5, 'why': 'INTRO3A 봉지를 쥔 손(봉지 포함 흰색, 콘티 §4.3 \'봉지 포함 실루엣 5\'). 실측: 네 손가락 + (엄지∪봉지) 한 덩어리 — 엄지가 봉지 윗변을 물갈퀴에 끼우므로 손등 투영에서 겹침. 엄지 단독 판독은 아래 nobag 항목이 맡음'},
        {'pose': 'hold_bag', 'view': 'dorsal', 'bag': False, 'expect': 5, 'why': 'INTRO3A 같은 포즈, 봉지 없이'},
        {'pose': 'pinch_b', 'view': 'dorsal', 'bag': False, 'expect': 0, 'expectMax': 3, 'why': 'INTRO3A 대조군: 집기 포즈 — 손가락이 말려 5 로 세면 검출기 오류'},
        {'pose': 'pinch_c', 'view': 'dorsal', 'bag': False, 'expect': 0, 'expectMax': 3, 'why': 'INTRO3A 대조군'},
    ]
    i = src.index('"silhouetteCanonical"')
    j = src.index('\n', i)
    src = src[:j + 1] + '  "silhouetteCanonicalExtra": [\n' + ',\n'.join('    ' + dump(e) for e in extra) + '\n  ],\n' + src[j + 1:]

t2 = json.loads(src)
assert [h['name'] for h in t2['handPoses']][:len(names)] == names
open(P, 'w').write(src)
print(json.dumps({'handPoses': [h['name'] for h in t2['handPoses']], 'fold': [f['id'] for f in t2['fold']],
                  'silhouetteCanonicalExtra': len(t2.get('silhouetteCanonicalExtra', []))}, ensure_ascii=False))
