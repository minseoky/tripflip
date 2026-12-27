// HW-03: 본 개념 기록 — 툴팁 키워드·해설 끈 상태에서도 용어 사전에 남는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExplain } from '../../src/client/explain/index.js';
import { setKeywords } from '../../src/client/keywords/index.js';
import { readFileSync } from 'node:fs';
import { setSettings, createSave } from '../../src/shared/save.js';

setKeywords(JSON.parse(readFileSync(new URL('../../data/keywords.json', import.meta.url), 'utf8')));

function mk(settings = {}) {
  let save = createSave({ nick: 't', now: 0 });
  save = setSettings(save, settings, 0);
  const ctx = { content: null, now: () => 0, state: { get settings() { return save.settings; }, patchSettings(p) { save = setSettings(save, p, 1); return save; } } };
  return { ex: createExplain(ctx), seen: () => save.settings.tutorialSeen || {} };
}

test('noteTip: 툴팁 안의 키워드(푸시·배드 트립·상태이상)가 본 개념으로 기록된다', () => {
  const { ex, seen } = mk();
  ex.noteTip({ title: '네온 잽', extra: '푸시: 모조 없이 던져요(트립 +2).', lines: ['축복 — 겹마다 앞면 확률 +5%p'] });
  assert.equal(ex.seen('push'), true);
  assert.equal(ex.seen('stBlessed'), true);
  assert.equal(ex.seen('bust'), false);
  assert.ok(Object.keys(seen()).length >= 2);
});

test('해설을 끈 상태에서도 실제로 겪은 개념은 기록된다(카드 없이)', () => {
  const { ex } = mk({ tutorialHints: false });
  assert.equal(ex.enabled(), false);
  ex.offerEvents([{ t: 'bust', lost: 3, selfDamage: 3 }]);
  assert.equal(ex.seen('bust'), true);
});
