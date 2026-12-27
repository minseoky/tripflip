// 화면 불일치 가드: 엔진은 이미 맵인데 씬이 휴식에 남아 있어 행동이 wrongScreen 으로 거부되면, 엔진 화면의 씬으로 이동한다(소프트락 방지).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createContent } from '../../src/shared/content.js';
import { createRun } from '../../src/shared/run.js';
import { runAct } from '../../src/client/runscreens/flow.js';

function content() {
  const raw = {};
  for (const f of readdirSync(new URL('../../data/', import.meta.url))) if (f.endsWith('.json')) raw[f.replace('.json', '')] = JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
  return createContent(raw);
}

function fakeCtx(run, sceneId) {
  const calls = { go: [], toast: [] };
  const ctx = {
    content: content(),
    state: { run, commitRun(r) { ctx.state.run = r; }, codex() {} },
    scenes: { current: () => ({ id: sceneId }), go: (id) => calls.go.push(id) },
    audio: { playSfx() {} },
    ui: { toast: (m) => calls.toast.push(m) },
    now: () => 1000,
  };
  return { ctx, calls };
}

test('휴식 씬에 남았지만 엔진 화면이 map 이면 restHeal 거부 → runMap 으로 이동', () => {
  const c = content();
  const created = createRun(c, { seed: 3, speciesId: 'SP_glim', dose: 0 });
  const run = created.run || created;
  assert.equal(run.screen, 'map');
  const { ctx, calls } = fakeCtx(run, 'rest');
  const res = runAct(ctx, { type: 'restHeal' });
  assert.equal(res, null);
  assert.deepEqual(calls.go, ['runMap']);
});

test('씬이 이미 맞으면 이동하지 않는다', () => {
  const c = content();
  const created = createRun(c, { seed: 3, speciesId: 'SP_glim', dose: 0 });
  const run = created.run || created;
  const { ctx, calls } = fakeCtx(run, 'runMap');
  runAct(ctx, { type: 'restHeal' });
  assert.deepEqual(calls.go, []);
});
