// FX39: 최종 보스 처치 뒤 화면 멈춤 — 감시기·프레임 가드·결과 씬이 런을 비운 뒤에도 v2 유물을 찾는지.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createWatchdog, createFrameGuard, FREEZE_TICKS } from '../../src/client/watchdog.js';
import { loadV2, v2Raw } from '../helpers/v2.js';
import { fixtureRaw } from '../helpers/index.js';
import { createContent as createContentV1 } from '../../src/shared/content.js';

describe('FX39 워치독', () => {
  test('한도 틱 뒤 한 번만 발동, reset 하면 다시 센다', () => {
    let hits = 0;
    const w = createWatchdog({ limit: 5, onSuspect: () => hits++ });
    for (let i = 0; i < 4; i++) assert.equal(w.tick(), false);
    assert.equal(w.tick(), true);
    for (let i = 0; i < 50; i++) w.tick();
    assert.equal(hits, 1);
    w.reset();
    for (let i = 0; i < 5; i++) w.tick();
    assert.equal(hits, 2);
  });
  test('기본 한도는 10초(600틱)', () => assert.equal(FREEZE_TICKS, 600));
});

describe('FX39 프레임 가드', () => {
  test('예외를 삼키고 프레임당 1회만 기록, 3연속이면 폴백 한 번', () => {
    const logs = [];
    let fell = 0;
    const g = createFrameGuard({ log: (t, d) => logs.push([t, d]), onFallback: () => fell++ });
    for (let f = 0; f < 4; f++) {
      g.beginFrame();
      assert.equal(g.run('update', () => { throw new Error('boom'); }), false);
      assert.equal(g.run('render', () => { throw new Error('boom2'); }), false);
      g.endFrame(false);
    }
    assert.equal(logs.length, 4); // 프레임당 1회
    assert.equal(logs[0][0], 'frame_error');
    assert.equal(fell, 1);
  });
  test('성공 프레임이 끼면 연속 횟수가 0 으로', () => {
    let fell = 0;
    const g = createFrameGuard({ onFallback: () => fell++ });
    const bad = () => { g.beginFrame(); g.run('r', () => { throw new Error('x'); }); g.endFrame(false); };
    const ok = () => { g.beginFrame(); g.run('r', () => {}); g.endFrame(true); };
    bad(); bad(); ok(); bad(); bad();
    assert.equal(fell, 0);
    bad();
    assert.equal(fell, 1);
  });
});

describe('FX39 원인: v1 콘텐츠는 v2 전용 유물을 모른다', () => {
  test('v2 전용 유물이 존재하고 v1 getRelic 은 던진다(결과 씬은 시작 시점 콘텐츠를 고정해야 함)', async () => {
    const V = await loadV2();
    const c2 = V.createContent(v2Raw());
    const c1 = createContentV1(fixtureRaw());
    const only = c2.listRelics().map((r) => r.id).filter((id) => { try { c1.getRelic(id); return false; } catch { return true; } });
    assert.ok(only.length > 0);
    assert.doesNotThrow(() => c2.getRelic(only[0]).art);
  });
});
