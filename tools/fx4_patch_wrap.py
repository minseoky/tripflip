#!/usr/bin/env python3
"""FX4: 서사 문구 줄바꿈을 어절 단위(wrapWords)로. 한 번만 실행."""
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'client')


def edit(rel, pairs):
    p = os.path.join(ROOT, rel)
    s = open(p, encoding='utf8').read()
    for o, n in pairs:
        assert s.count(o) == 1, (rel, o[:60])
        s = s.replace(o, n)
    open(p, 'w', encoding='utf8').write(s)


edit('story.js', [("const arr = (v)", "import { measureText, wrapText } from './text.js';\n\nconst arr = (v)")])
s = open(os.path.join(ROOT, 'story.js'), encoding='utf8').read()
s += '''
/** 어절(공백) 단위 줄바꿈 — 한글 글자 단위 wrapText 가 "멈/춘다" 처럼 단어를 가르는 것을 피한다(서사 문구용). 한 어절이 너무 길면 wrapText 로 폴백. */
export function wrapWords(text, maxWidth, font = 'md') {
  const out = [];
  for (const para of String(text).split('\\n')) {
    let line = '';
    for (const word of para.split(' ').filter(Boolean)) {
      if (measureText(word, font) > maxWidth) {
        if (line) { out.push(line); line = ''; }
        const parts = wrapText(word, maxWidth, font);
        out.push(...parts.slice(0, -1));
        line = parts[parts.length - 1] || '';
        continue;
      }
      const next = line ? `${line} ${word}` : word;
      if (measureText(next, font) <= maxWidth) line = next;
      else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}
'''
open(os.path.join(ROOT, 'story.js'), 'w', encoding='utf8').write(s)

edit('scenes/cutscene.js', [
    ("import { seenCutPatch } from '../story.js';", "import { seenCutPatch, wrapWords } from '../story.js';"),
    ("import { drawText, wrapText, PAL, C } from '../text.js';", "import { drawText, PAL, C } from '../text.js';"),
    ("s.lines.map((l) => wrapText(l, TEXT_W, 'md'))", "s.lines.map((l) => wrapWords(l, TEXT_W, 'md'))"),
    ("const ls = wrapText(s.lines[0], 430, big);", "const ls = wrapWords(s.lines[0], 430, big);"),
])
edit('scenes/result.js', [
    ("import { endingBeats, deathCard, CUT_END } from '../story.js';", "import { endingBeats, deathCard, CUT_END, wrapWords } from '../story.js';"),
    ("const l1 = wrapText(death.lines[0] || '', 440, 'md');", "const l1 = wrapWords(death.lines[0] || '', 440, 'md');"),
    ("const l2 = death.lines[1] ? wrapText(death.lines[1], 440, 'md') : [];", "const l2 = death.lines[1] ? wrapWords(death.lines[1], 440, 'md') : [];"),
    ("import { drawText, drawTextScaled, wrapText, PAL, C } from '../text.js';", "import { drawText, drawTextScaled, PAL, C } from '../text.js';"),
])
edit('scenes/runmap.js', [
    ("import { actNote } from '../story.js';", "import { actNote, wrapWords } from '../story.js';"),
    ("const wrapped = wrapText(ln, 540, 'md');", "const wrapped = wrapWords(ln, 540, 'md');"),
    ("const nl = wrapText(note, 440, 'sm');", "const nl = wrapWords(note, 440, 'sm');"),
])
edit('battle/overlay.js', [
    ("import { drawTextScaled, drawText, measureText, wrapText, PAL, C } from '../text.js';", "import { drawTextScaled, drawText, measureText, PAL, C } from '../text.js';\nimport { wrapWords } from '../story.js';"),
    ("wrapText(speech.text, 326, 'md').join", "wrapWords(speech.text, 326, 'md').join"),
])
print('ok')
