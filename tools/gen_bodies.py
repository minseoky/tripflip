#!/usr/bin/env python3
"""data/rd/captions_*.json 의 체형(body)을 읽어 src/client/gfx/bodies.js 를 생성한다(외계인 idle: 부유형 판정용).
사용: python3 tools/gen_bodies.py"""
import glob
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
bodies = {}
for f in sorted(glob.glob(os.path.join(ROOT, 'data/rd/captions_*.json'))):
    for k, v in json.load(open(f)).items():
        if isinstance(v, dict) and 'body' in v:
            bodies[k] = v['body']

lines = [
    '// 자동 생성(tools/gen_bodies.py) — 에셋 id → 체형. 부유형(orb·jelly·cosmic)은 idle 때 전체가 ±2px 뜨고 그림자 폭이 반대로 변한다(ART §9.1).',
    "export const BODY_OF = Object.freeze({",
]
for k in sorted(bodies):
    lines.append(f"  {k}: '{bodies[k]}',")
lines += [
    '});',
    '',
    "export const FLOATING_BODIES = new Set(['orb', 'jelly', 'cosmic']);",
    '// 체형 표에 없는 에셋(종족·보스·위성) 중 둥둥 뜨는 것',
    "export const FLOATING_EXTRA = new Set(['species_echo', 'species_null', 'boss_moon_moth', 'boss_the_house', 'boss_choir_static']);",
    '',
    '/** id 가 부유형이면 true, 모르면 null(호출 쪽이 실루엣 휴리스틱으로 결정). */',
    'export function isFloatingId(id) {',
    '  if (id in BODY_OF) return FLOATING_BODIES.has(BODY_OF[id]);',
    '  const base = id.replace(/_sat\\d$|_[rl]$/, \'\');',
    '  if (FLOATING_EXTRA.has(id) || FLOATING_EXTRA.has(base)) return true;',
    "  return /^(species|boss)_/.test(id) ? false : null;",
    '}',
    '',
]
open(os.path.join(ROOT, 'src/client/gfx/bodies.js'), 'w').write('\n'.join(lines))
print(len(bodies), 'bodies')
