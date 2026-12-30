// VER1: 면 강화 미리보기(주머니 고르기 화면)에서 긴 조건 면 문장이 상자 밖으로 넘치거나 다음 줄과 겹치지 않는다.
// 원인: FX61 로 조건 면이 길어졌는데 "지금" 줄은 maxWidth 로 줄바꿈되며 아래 "강화 ▸" 줄을 덮고, "강화 ▸" 줄은 폭 제한이 없었다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flowRuns } from '../../src/client/scenes/pouchview.js';
import { measureText } from '../../src/client/text.js';

const runs = [
  { text: '뒷면 ', color: 1, changed: false },
  { text: '3연속이면 모든 적 피해 ', color: 2, changed: false },
  { text: '16', color: 3, changed: true },
  { text: ' 혹은 적 하나 피해 4', color: 2, changed: false },
];

test('flowRuns: 폭 안에서 낱말 단위로 줄을 나눈다', () => {
  const W = 150;
  const lines = flowRuns(runs, W, 3);
  assert.ok(lines.length >= 2, '한 줄에 안 들어가는 문장은 여러 줄');
  for (const l of lines) {
    const end = l.length ? l[l.length - 1].x + measureText(l[l.length - 1].text.trimEnd(), 'sm') : 0;
    assert.ok(end <= W + 0.5, `줄 폭 ${end} ≤ ${W}`);
  }
  assert.equal(lines.flat().map((t) => t.text).join(''), runs.map((r) => r.text).join(''), '이어 붙이면 원문');
});

test('flowRuns: 바뀐 수치 토막은 changed 를 유지한다', () => {
  const lines = flowRuns(runs, 150, 3);
  assert.ok(lines.flat().some((t) => t.changed && t.text.trim() === '16'));
});

test('flowRuns: maxLines 를 넘기면 마지막 줄 끝이 …', () => {
  const lines = flowRuns(runs, 90, 2);
  assert.equal(lines.length, 2);
  const last = lines[1][lines[1].length - 1];
  assert.equal(last.text, '…');
});
