// TXT1c: v2 던지기 큐의 "안전!" 텍스트·효과음은 무시한다 — 판정 공개(doBustCheck)가 단계·확률 조건으로 한 번만 그린다(이중 렌더 방지).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DirectorV2 } from '../../src/client/battle/v2/director.js';
import { EMPHASIS, createTempo } from '../../src/client/battle/v2/emphasis.js';

function env() {
  const log = { text: [], sfx: [], big: [] };
  const E = {
    cfg: EMPHASIS,
    tempo: createTempo(EMPHASIS),
    enemyTempo: createTempo(EMPHASIS, EMPHASIS.enemyRepeat),
    disp: { player: { hp: 80, maxHp: 100 }, enemies: [], table: [], hand: [] },
    flights: new Map(),
    overlay: { bigText: (...a) => log.big.push(a) },
    camera: { kick() {} },
    ctx: { fx: { text: (...a) => log.text.push(a), vignette() {}, play() {}, shake() {}, burst() {}, glitch() {} } },
    audio: { playSfx: (n) => log.sfx.push(n) },
    reduce: () => false,
    clearSuspense() {},
    speed: () => 1,
    tick: () => 0,
    pulse: { gauge: 0, relic: {} },
    stage: { center: () => ({ x: 400, y: 200 }), head: () => ({ y: 100 }), unit: () => null, relayout() {} },
  };
  return { E, log };
}
const fl = { inst: 'a', to: { x: 300, y: 200 }, tick: 0 };

describe('v2 던지기 큐: 안전 배너 이중 렌더 없음', () => {
  test('타임라인의 text:safe · sfx:sfx_safe 큐는 아무것도 그리지·내지 않는다', () => {
    const { E, log } = env();
    const d = new DirectorV2(E);
    d.cue(fl, { kind: 'text', id: 'safe', text: '안전!' });
    d.cue(fl, { kind: 'sfx', id: 'sfx_safe' });
    assert.deepEqual(log.text, []);
    assert.deepEqual(log.sfx, []);
    assert.deepEqual(log.big, []);
  });
  test('다른 효과음 큐는 그대로 낸다', () => {
    const { E, log } = env();
    const d = new DirectorV2(E);
    d.cue(fl, { kind: 'sfx', id: 'sfx_coin_bounce' });
    assert.deepEqual(log.sfx, ['sfx_coin_bounce']);
  });
});
