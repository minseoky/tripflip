// FX48-2: 튜토리얼 안내 문구의 숫자(열기·배수·터짐 %)는 그 순간 화면(HUD)이 보이는 값과 같다.
// 화면 = hud.js: 표시 열기(heatShown) 칸의 배수·터짐(heatView().table). 예전엔 열기는 엔진 값, 배수는 낡은 hv.mult 라 어긋났다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V2 from '../../src/shared/v2/index.js';
import { loadRawV2 } from '../helpers/c1_v2.js';
import { buildTutorialBattle, tutorialContentV2, FORCE } from '../../src/client/tutorial/v2/scenario.js';
import { forceTossV2 } from '../../src/client/tutorial/v2/force.js';
import { buildStepsV2, hudHeatMult } from '../../src/client/tutorial/v2/steps.js';
import { COPY_V2 } from '../../src/client/tutorial/v2/copy.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../data/v2/tuning.json', import.meta.url), 'utf8'));
const content = V2.createContent(raw);
const tc = tutorialContentV2(content);
const multTxt = (m) => (m % 100 === 0 ? `${m / 100}.0` : (m / 100).toFixed(1));

/** 튜토리얼 전투를 단계대로 진행하며(heat 단계 직전·mult 단계 직전) 가짜 세션 S 를 돌려준다. hv 는 일부러 한 토스 늦게(낡게) 둔다. */
function run() {
  let state = buildTutorialBattle(tc);
  const tossOf = (id, force) => {
    const c = state.hand.find((x) => x.id === id);
    forceTossV2(tc, state, c.inst, force);
    state = V2.dispatch(tc, state, { type: 'toss', inst: c.inst }).state;
  };
  const snaps = {};
  const mkS = (hvState) => ({
    real: state, disp: { hand: [] }, heatShown: state.player.heat, hv: V2.heatView(tc, hvState),
    // refreshHeat 가 없는 세션(낡은 hv)도 문구가 같은 열기 칸에서 읽는지
  });
  tossOf('BAS_jab', FORCE.a);
  tossOf('BAS_jab', FORCE.b);
  snaps.heat = mkS(state);
  const stale = structuredClone(state);
  tossOf('GLM_fortune_dart', FORCE.burst);
  tossOf('BAS_jab', FORCE.safe);
  const beforeShell = structuredClone(state);
  tossOf('BAS_shell', FORCE.safe);
  snaps.mult = mkS(beforeShell); // hv 는 방패를 던지기 전 상태(낡음)
  snaps.stale = stale;
  return snaps;
}

describe('FX48 튜토리얼 문구 숫자 == HUD', () => {
  test('mult 단계: 문구의 열기·배수가 화면 칸(heatShown → hv.table)과 같다(낡은 hv.mult 를 쓰지 않는다)', () => {
    const { mult: S } = run();
    const steps = buildStepsV2(S);
    const body = steps.find((s) => s.id === 'mult').body();
    const row = S.hv.table[S.heatShown];
    // 낡은 hv 라도 table 은 열기별 표라 같다. 문구 == 화면: 열기 칸 숫자와 그 칸의 배수
    const live = V2.heatView(tc, S.real);
    assert.equal(body, COPY_V2.mult.body(S.heatShown, live.table[S.heatShown].mult));
    assert.ok(body.includes(`🔥${S.heatShown}`));
    assert.ok(body.includes(`${multTxt(live.table[S.heatShown].mult)}배`), body);
    assert.equal(row.mult, live.table[S.heatShown].mult);
    assert.notEqual(S.hv.mult, live.mult, '이 장면에선 hv.mult 가 실제로 낡아 있다(예전 버그 조건)');
  });

  test('hudHeatMult: 표시 열기가 엔진 열기보다 낮은 순간에도 문구는 화면 값(표시 열기 칸)을 따른다', () => {
    const { mult: S } = run();
    S.heatShown = S.real.player.heat - 1;
    const h = hudHeatMult(S);
    assert.equal(h.heat, S.real.player.heat - 1);
    assert.equal(h.mult, S.hv.table[h.heat].mult);
    assert.equal(h.bust, S.hv.table[h.heat].bust);
  });

  test('heat 단계: 문구의 터짐 %가 화면(표시 열기 칸의 터짐)과 같다', () => {
    const { heat: S } = run();
    const steps = buildStepsV2(S);
    const body = steps.find((s) => s.id === 'heat').body();
    const bust = V2.heatView(tc, S.real).table[S.heatShown].bust;
    assert.ok(body.includes(`${bust}%`), body);
  });

  test('열기·배수·피해에 따라 바뀌는 숫자를 문구에 박아 두지 않는다(heat·mult·intent·throw4)', () => {
    for (const k of ['throw4', 'intent']) assert.doesNotMatch(COPY_V2[k].body, /\d/, k);
    for (const k of ['heat', 'mult']) assert.equal(typeof COPY_V2[k].body, 'function', k);
  });
});
