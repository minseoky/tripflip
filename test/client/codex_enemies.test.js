// DY-02: 싸운 적(전투 시작 인카운터)이 즉시 도감에 기록된다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordCodex } from '../../src/client/runscreens/flow.js';

test('battleStarted 이벤트의 적이 도감에 기록된다(콘텐츠에 있는 적만)', () => {
  const got = [];
  const ctx = { content: { hasEnemy: (id) => id !== 'EN_unknown' }, state: { codex: (a) => got.push(a) } };
  recordCodex(ctx, [{ t: 'battleStarted', kind: 'normal', encounter: ['EN_spore_puff', 'EN_unknown'] }, { t: 'coinAdded', id: 'COM_x' }]);
  assert.deepEqual(got, [{ coins: ['COM_x'], relics: [], items: [], enemies: ['EN_spore_puff'] }]);
});

test('기록할 것이 없으면 codex 를 부르지 않는다', () => {
  const got = [];
  recordCodex({ content: null, state: { codex: (a) => got.push(a) } }, [{ t: 'rest' }]);
  assert.equal(got.length, 0);
});
