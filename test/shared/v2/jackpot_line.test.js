// FX44: 잭팟 줄 — jackpotLine(자동 생성) ↔ 엔진 시뮬레이션 일치, 뒷면 문구에 잭팟 분기 문구가 남지 않음, 대상 코인 표.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../../helpers/v2.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
const COINS = raw.coins.coins;
const JP = COINS.filter((c) => V.hasJackpotBranch(c));

const EXPECT = {
  GLM_fortune_top: ['축복 1 · 피해 5 · 모든 적 피해 10', '축복 2 · 피해 7 · 모든 적 피해 14'],
  GLM_comet: ['축복 1 · 뽑기 1 · 피해 4 · 모든 적 피해 12', '축복 2 · 뽑기 2 · 피해 6 · 모든 적 피해 16'],
};

// 잭팟 면을 강제로 던지고 정산한 뒤 이벤트에서 합계를 모은다. 수치는 문구에서 파싱한 값과 대조한다.
function simulate(id, up) {
  const ids = [id];
  while (ids.length < 7) ids.push('BAS_jab');
  let s = startV2(V, C, { pouch: makePouchV2(ids), enemies: ['EN_slime_slot', 'EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
  s = arrangeHand(s, [id]);
  const c0 = s.hand.find((c) => c.id === id);
  if (up) c0.up = { H: 1, T: 1 };
  const evs = [];
  let r = tossAs(V, C, s, c0.inst, 'J');
  s = r.state; evs.push(...r.events);
  while (s.pending) { r = V.dispatch(C, s, { type: 'choose', index: 0 }); s = r.state; evs.push(...r.events); }
  r = V.dispatch(C, s, { type: 'cashout' });
  evs.push(...r.events);
  const cut = evs.findIndex((e) => e.t === 'turnEnd');
  const mine = evs.slice(0, cut < 0 ? evs.length : cut);
  const dmg = (t) => mine.filter((e) => e.t === 'damage' && e.source === 'player' && e.target === t).map((e) => e.amount);
  return {
    e0: dmg('e0'), e1: dmg('e1'),
    blessed: mine.filter((e) => e.t === 'status' && e.target === 'player' && e.status === 'blessed' && e.delta > 0).reduce((a, e) => a + e.delta, 0),
    draws: mine.filter((e) => e.t === 'draw').length,
    block: mine.filter((e) => e.t === 'block' && e.target === 'player').reduce((a, e) => a + (e.amount ?? 0), 0),
    heat: mine.filter((e) => e.t === 'heat').length,
  };
}
const nums = (line, re) => [...line.matchAll(re)].map((m) => Number(m[1]));

describe('FX44 잭팟 줄', () => {
  test('잭팟 분기를 가지는 코인은 정확히 2개: 혜성·운세 팽이(나머지는 FX76 jackpotEdit 코인만 줄이 있다)', () => {
    assert.deepEqual(JP.map((c) => c.id).sort(), ['GLM_comet', 'GLM_fortune_top']);
    for (const c of COINS) if (!JP.includes(c) && !c.jackpotEdit) assert.equal(V.jackpotLine(c), '', c.id);
  });

  test('생성 문구: 앞면 효과 + 뒷면의 잭팟 분기(then), 열기 없음, 강화 반영', () => {
    for (const [id, [base, up]] of Object.entries(EXPECT)) {
      assert.equal(C.coinView({ id, up: { H: 0, T: 0 } }).jackpotText, base, id);
      assert.equal(C.coinView({ id, up: { H: 1, T: 1 } }).jackpotText, up, `${id}+`);
      assert.ok(!/🔥|잭팟|▶|or/.test(base), base);
    }
    assert.equal(C.coinView({ id: 'BAS_jab', up: { H: 0, T: 0 } }).jackpotText, '');
  });

  test('엔진 시뮬레이션(잭팟 면 강제 → 정산)과 줄 문구가 일치한다 — 피해·상태·뽑기·열기', () => {
    for (const c of JP) for (const up of [false, true]) {
      const line = C.coinView({ id: c.id, up: up ? { H: 1, T: 1 } : { H: 0, T: 0 } }).jackpotText;
      const sim = simulate(c.id, up);
      const wide = nums(line, /모든 적 피해 (\d+)/g);
      const single = nums(line.replace(/모든 적 피해 \d+/g, ''), /피해 (\d+)/g);
      // e0 는 단일 피해(무작위 아닌 앞 적)+전체, e1 은 전체만
      assert.deepEqual(sim.e1, wide, `${c.id}${up ? '+' : ''} e1 ${line}`);
      assert.deepEqual([...sim.e0].sort((a, b) => a - b), [...single, ...wide].sort((a, b) => a - b), `${c.id}${up ? '+' : ''} e0 ${line}`);
      assert.equal(sim.blessed, (nums(line, /축복 (\d+)/g)[0] ?? 0), `${c.id} 축복`);
      assert.equal(sim.draws, (nums(line, /뽑기 (\d+)/g)[0] ?? 0), `${c.id} 뽑기`);
      assert.equal(sim.heat, 0, `${c.id} 열기 없음`);
      assert.equal(sim.block, 0, `${c.id} 잭팟엔 일반 뒷면의 방어가 없다`);
    }
  });

  test('가드: 면 text 에 잭팟 분기 문구("잭팟 ▶"·"잭팟이면")가 남지 않는다 — 뒷면은 일반 결과만', () => {
    for (const c of COINS) for (const F of ['H', 'T']) {
      for (const f of [c.faces[F], c.up && c.up[F]]) {
        if (!f || !f.text) continue;
        assert.ok(!/잭팟 ▶|잭팟이면|잭팟 아니면/.test(f.text), `${c.id}.${F}: ${f.text}`);
        if (V.hasJackpotBranch(c)) assert.ok(!f.text.includes('잭팟'), `${c.id}.${F}: ${f.text}`);
      }
    }
    assert.equal(COINS.find((c) => c.id === 'GLM_fortune_top').faces.T.text, '🔥1 방어 4'); // FX78: 방어 4 이상 면은 열기 +1 — 문구도 따른다
    assert.equal(COINS.find((c) => c.id === 'GLM_comet').faces.T.text, '뽑기 1');
  });

  test('코인 데이터의 text 는 faceTextPlain 과 같다(데이터↔표시 규칙)', () => {
    const names = Object.fromEntries(COINS.map((c) => [c.id, c.name]));
    for (const c of JP) for (const F of ['H', 'T']) assert.equal(c.faces[F].text.replace(/^🔥\d+ /, ''), V.faceTextPlain(c.faces[F], { names }).replace(/^🔥\d+ /, ''), `${c.id}.${F}`); // FX78: 접두는 유효 열기
  });
});
