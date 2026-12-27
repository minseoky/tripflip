#!/usr/bin/env python3
import json
a = json.load(open('out/pt/stats_before.json', encoding='utf-8'))
b = json.load(open('out/pt/stats_after.json', encoding='utf-8'))
for k in ['prose_rows', 'sent_len_mean', 'sent_len_cv', 'ending_다_ratio', 'strings_with_4plus_da_run', 'daegu_aniGa', 'daegu_aniGa_prose', 'template_top5_share', 'punchline_last_short_ratio', 'flavor_one_poetic_line_ratio', 'emoji_arrow']:
    print(k, a[k], '->', b[k])
print('당신', 'n/a')
print('slop lex', dict(a['slop_lexicon'][:12]), '\n ->', dict(b['slop_lexicon'][:12]))
print('translationese', a['translationese'], '->', b['translationese'])
print('N도N다', '')
