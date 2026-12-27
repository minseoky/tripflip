#!/usr/bin/env python3
"""코퍼스(all.jsonl) 슬롭 신호 정량 진단. 사용: python3 tools/pt/slop_stats.py <corpus_dir> [--json out.json]
산문(prose) = 플레이버·대사·소개·툴팁 서술. 규칙 문구(수치 설명)는 제외한다."""
import json, re, sys, collections, math, os

d = sys.argv[1]
rows = [json.loads(l) for l in open(os.path.join(d, 'all.jsonl'), encoding='utf-8')]
PROSE_KEY = re.compile(r'(flavor|\.lines?\[|greet|browse|buy|poor|remove|upgrade|merge|reforge|leave|discount|rest\.|reward\.|badTrip|edge|victory|defeat|bossIntro|actIntro|speciesVictory|ending|^species\.|^enemies\.|^bosses\.|^npcs|\.desc$|subtitle|\.body|\.intro|\.result|epilog|\.q$|\.text$)')
RULEY = re.compile(r'(피해|방어|행운|트립|공명|모조|콜|드로우|회복|체력|별빛|안전선)\s*[+−\-]?\d')


def sents(t):
    return [s.strip() for s in re.split(r'(?<=[.!?…”』])\s+', t) if s.strip()]


def is_prose(r):
    if r['cat'] in ('flavor', 'lore'):
        return not r['key'].startswith('tips')
    if r['cat'] in ('coins', 'relics', 'items', 'enemies', 'bosses', 'species', 'achievements', 'events', 'acts', 'keywords'):
        return bool(re.search(r'(flavor|\.lines|\.desc|\.body|\.intro|\.result\.text|\.q$|\.story|\.title|\.subtitle)', r['key'])) and len(r['text']) > 12
    return False


prose = [r for r in rows if is_prose(r)]
alltext = [r for r in rows if r['cat'] not in ('misc',)]

M = {}
M['rows_total'] = len(rows)
M['prose_rows'] = len(prose)
ps = [s for r in prose for s in sents(r['text'])]
M['prose_sentences'] = len(ps)
lens = [len(s) for s in ps]
M['sent_len_mean'] = round(sum(lens) / max(1, len(lens)), 1)
M['sent_len_stdev'] = round((sum((x - M['sent_len_mean']) ** 2 for x in lens) / max(1, len(lens))) ** .5, 1)
M['sent_len_cv'] = round(M['sent_len_stdev'] / max(1, M['sent_len_mean']), 2)
M['sent_len_buckets'] = {k: sum(1 for x in lens if lo <= x < hi) for k, (lo, hi) in {'<=8': (0, 9), '9-16': (9, 17), '17-30': (17, 31), '31-60': (31, 61), '>60': (61, 999)}.items()}
M['sent_over100'] = sum(1 for x in lens if x > 100)


def ending(s):
    s = re.sub(r'[.!?…”』\s]+$', '', s)
    m = re.search(r'([가-힣]{1,2})$', s)
    return m.group(1) if m else '∅'


end = collections.Counter(ending(s) for s in ps)
M['ending_top10'] = end.most_common(10)
M['ending_다_ratio'] = round(sum(c for e, c in end.items() if e.endswith('다')) / max(1, len(ps)), 3)
M['ending_fragment_ratio'] = round(sum(1 for s in ps if not re.search(r'(다|요|야|어|지|까|네|래|라|자|해|줘|마|걸|니|죠|군|구나|거든|니까)[.!?…”』]*$', s)) / max(1, len(ps)), 3)


# 연속 같은 종결(한 문자열 안 4문장 이상 연속 '-다')
def run_da(t):
    best = cur = 0
    for s in sents(t):
        if re.search(r'다[.!?…”』]*$', s):
            cur += 1
            best = max(best, cur)
        else:
            cur = 0
    return best


M['strings_with_4plus_da_run'] = sum(1 for r in prose if run_da(r['text']) >= 4)

# 대구 "A가 아니라 B" 등
DAEGU = re.compile(r'(가|이|는|은|를|을|도|만|게|고|라|며)?\s*아니(라|고|다|야|었다|었)[^.]{0,30}')
M['daegu_aniGa'] = sum(len(re.findall(r'아니라', r['text'])) for r in alltext if r['cat'] not in ('misc',))
M['daegu_aniGa_prose'] = sum(len(re.findall(r'아니라|아니고|아니다\.\s*\S+(이|다)', r['text'])) for r in prose)
M['daegu_aniGa_strings'] = [r['text'] for r in alltext if '아니라' in r['text']][:0]
M['daegu_list'] = [r['key'] + ': ' + r['text'] for r in alltext if re.search(r'(가|이|는|은|를|을|게)\s*아니라', r['text'])]

# 상투어
SLOP = ['찬란', '신비', '고요', '태곳적', '심연', '공허', '속삭', '잔향', '영원', '운명', '끝없', '어둠', '빛나', '별빛', '그림자', '숨결', '흔적', '울려', '메아리', '속삭임', '축복', '저주', '아마', '그게', '뿐이다', '뿐', '조금', '늘 ', '항상', '결국', '언제나', '그냥', '전부', '처음부터', '하우스']
sc = collections.Counter()
for r in prose:
    for w in SLOP:
        sc[w] += r['text'].count(w)
M['slop_lexicon'] = sc.most_common(30)

# 상위 어휘 TOP 30 (조사 제거 근사)
JOSA = re.compile(r'(은|는|이|가|을|를|의|에|에서|으로|로|와|과|도|만|까지|부터|처럼|보다|에게|한테|이다|였다|한다|한|이라|라고|이야|야)$')
STOP = set('그 이 저 한 두 세 네 더 안 못 잘 다 수 것 때 중 후 전 번 개 있다 없다 있는 없는 같은 하는 되는 이런 그런 어떤 모든 아무'.split())
wc = collections.Counter()
for r in prose:
    for w in re.findall(r'[가-힣]{2,}', r['text']):
        w2 = JOSA.sub('', w) if len(w) > 2 else w
        if len(w2) >= 2 and w2 not in STOP:
            wc[w2] += 1
M['word_top30'] = wc.most_common(30)

# 템플릿 반복률: (첫 어절 앞2자, 종결, 길이구간) 지문
def finger(t):
    ss = sents(t)
    if not ss:
        return None
    first = ss[0]
    fw = first.split()[0][:2] if first.split() else ''
    n = len(ss)
    L = len(t)
    lb = '단' if L < 30 else '중' if L < 70 else '장'
    return (n, ending(ss[-1]), lb)


fp = collections.Counter(finger(r['text']) for r in prose if finger(r['text']))
M['template_top5'] = [(str(k), v) for k, v in fp.most_common(5)]
M['template_top5_share'] = round(sum(v for _, v in fp.most_common(5)) / max(1, len(prose)), 3)
# 마지막 문장 길이 짧은 반전형 (<=14자) 비율: 펀치라인 마무리 지문
lastshort = sum(1 for r in prose if len(sents(r['text'])) >= 2 and len(sents(r['text'])[-1]) <= 14)
M['punchline_last_short_ratio'] = round(lastshort / max(1, sum(1 for r in prose if len(sents(r['text'])) >= 2)), 3)
M['flavor_one_poetic_line_ratio'] = round(sum(1 for r in prose if r['key'].endswith('.flavor') and len(sents(r['text'])) <= 2 and len(r['text']) <= 45) / max(1, sum(1 for r in prose if r['key'].endswith('.flavor'))), 3)

# 번역투
TR = {'에 의해': r'에 의해', '를 통해': r'(을|를) 통해', '하는 것이 가능': r'것이 가능', '할 수 있다': r'(할|될|질) 수 있(다|습니다|어요)', '에 대해': r'에 대해', '로 인해': r'로 인해', '로서': r'(으)?로서', '것이다': r'것이다', '가지고 있다': r'가지고 있', '~적 체인': r'[가-힣]{2,}적(인|으로|\s)'}
M['translationese'] = {k: sum(len(re.findall(p, r['text'])) for r in alltext if r['cat'] not in ('misc',)) for k, p in TR.items()}
M['translationese_prose'] = {k: sum(len(re.findall(p, r['text'])) for r in prose) for k, p in TR.items()}

# 이모지·화살표
M['emoji_arrow'] = sum(len(re.findall(r'[→⇒➜➡️✨🔥⭐★☆◆]', r['text'])) for r in alltext)
M['ellipsis_dots'] = sum(r['text'].count('…') for r in prose)

# 이름 조어 패턴
names = [r['text'] for r in rows if re.search(r'\.name$', r['key']) and r['file'].endswith('.json') and r['cat'] in ('coins', 'relics', 'enemies', 'bosses', 'items', 'species')]
nm = {}
for cat in ('coins', 'relics', 'enemies', 'bosses', 'items'):
    ns = [r['text'] for r in rows if r['cat'] == cat and r['key'].endswith('.name')]
    ns_u = list(dict.fromkeys(ns))
    last = collections.Counter(n.split()[-1] for n in ns_u)
    uiu = sum(1 for n in ns_u if '의 ' in n)
    two = sum(1 for n in ns_u if len(n.replace(' ', '')) == 2)
    ents = -sum(c / len(ns_u) * math.log2(c / len(ns_u)) for c in collections.Counter(n[-1] for n in ns_u).values())
    nm[cat] = {'n': len(ns_u), 'X의Y': uiu, 'two_syll': two, 'last_syll_entropy_bits': round(ents, 2), 'last_token_top': last.most_common(6), 'dup_names': len(ns) - len(ns_u)}
M['names'] = nm

# 툴팁 사전식 설명 투: '~하는 ... 을 말한다/ 이다.' 설명체
M['dictionary_style'] = sum(1 for r in alltext if re.search(r'(을|를)\s*(말한다|뜻한다|의미한다)|이란\s|이라는 (뜻|의미)', r['text']))
M['honorific_over'] = sum(1 for r in alltext if re.search(r'(하시|드립니다|바랍니다|되십니다|하실 수)', r['text']))
M['abstract_noun_chain'] = sum(1 for r in prose if re.search(r'[가-힣]{2,}(성|화|감|력)\s[가-힣]{2,}(성|화|감|력)', r['text']))
M['wanjeon_ending_I4'] = sum(1 for r in prose if re.search(r'(해야 한다|하라|마라)[.!]*$', r['text']))
M['comma_after_connective_C11'] = sum(len(re.findall(r'(하고|하며|지만|면서|해서|어서|아서),', r['text'])) for r in prose)

print(json.dumps(M, ensure_ascii=False, indent=1))
if '--json' in sys.argv:
    json.dump(M, open(sys.argv[sys.argv.index('--json') + 1], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
