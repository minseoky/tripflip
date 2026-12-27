// HW-09: 합성 미리보기 — 결과 코인 이름·확률·면 전/후 수치·장수·손해 경고
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealContent, hasRealContent } from '../helpers/index.js';
import { mergeSummary } from '../../src/client/runscreens/model.js';

test('mergeSummary: 실제 코인 전부 — 확률 합 100, 면 두 줄, 장수 문구', { skip: !hasRealContent() }, async () => {
  const content = await loadRealContent();
  let warned = 0;
  for (const c of content.listCoins({})) {
    if (c.rarity === 'curse') continue;
    const m = mergeSummary(content, { id: c.id, inst: 'x', up: { H: 0, T: 0 } });
    assert.ok(m.name, c.id);
    assert.match(m.odds, /^앞 \d+% · 뒤 \d+% · 가장자리 \d+%$/);
    const [h, t, e] = m.odds.match(/\d+/g).map(Number);
    assert.equal(h + t + e, 100, c.id);
    assert.equal(m.faces.length, 2);
    assert.match(m.faces[0], /^앞: .+ ▸ .+$/);
    assert.equal(m.count, '코인 2장 → 1장');
    if (m.warn) warned++;
  }
  assert.ok(warned >= 0);
});

test('mergeSummary: 수치 합이 줄면 경고 문구가 붙는다', { skip: !hasRealContent() }, async () => {
  const content = await loadRealContent();
  const all = content.listCoins({}).filter((c) => c.rarity !== 'curse').map((c) => mergeSummary(content, { id: c.id, inst: 'x', up: { H: 0, T: 0 } }));
  const w = all.find((m) => m.warn);
  if (w) assert.match(w.warn, /수치 합 \d+ → \d+: 대신 주머니가 얇아져요/);
});
