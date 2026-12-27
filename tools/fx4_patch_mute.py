#!/usr/bin/env python3
"""FX4: ?debug=1 QA 봇이 서사 컷에 막히지 않도록 cutsMuted 게이트를 건다(window.__tfStory 로 켠다). 1회용."""
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def edit(rel, pairs):
    p = os.path.join(ROOT, rel)
    s = open(p, encoding='utf8').read()
    for o, n in pairs:
        assert s.count(o) == 1, (rel, o[:60])
        s = s.replace(o, n)
    open(p, 'w', encoding='utf8').write(s)


edit('src/client/story.js', [("export const bossKey =", """/** ?debug=1 스모크(QA 봇)가 서사 컷에 막히지 않도록: 디버그 페이지는 window.__tfStory 를 켜야 컷이 뜬다(튜토리얼의 __tfTutorial 과 같은 방식). */
export const cutsMuted = (ctx) => !!(ctx && ctx.debug) && typeof window !== 'undefined' && !window.__tfStory;

export const bossKey =""")])
edit('src/client/scenes/runstart.js', [
    ("import { introScenes, seenCut, CUT_INTRO } from '../story.js';", "import { introScenes, seenCut, cutsMuted, CUT_INTRO } from '../story.js';"),
    ("  if (!scenes.length || seen) {", "  if (!scenes.length || seen || cutsMuted(ctx)) {"),
])
edit('src/client/scenes/result.js', [
    ("import { endingBeats, deathCard, CUT_END, wrapWords } from '../story.js';", "import { endingBeats, deathCard, cutsMuted, CUT_END, wrapWords } from '../story.js';"),
    ("const beats = victory() && !p.summary ? endingBeats(", "const beats = victory() && !p.summary && !cutsMuted(ctx) ? endingBeats("),
])
edit('src/client/battle/session.js', [
    ("import { bossIntro, seenCut, seenCutPatch, bossKey } from '../story.js';", "import { bossIntro, seenCut, seenCutPatch, bossKey, cutsMuted } from '../story.js';"),
    ("const first = bi && !seenCut(S.settings(), bossKey(bi.id));", "const first = bi && !cutsMuted(ctx) && !seenCut(S.settings(), bossKey(bi.id));"),
])
edit('tools/fx4_shots.py', [
    ("        ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)\n",
     "        ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)\n        ctx.add_init_script('window.__tfStory = true')\n"),
])
edit('tools/fx4_phase.py', [
    ("    ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)\n",
     "    ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)\n    ctx.add_init_script('window.__tfStory = true')\n"),
])
print('ok')
