// FX11: 이벤트 결과 칩 전수 — 모든 이벤트 × 선택지 × 시드 × 분기에서 엔진이 낸 효과 이벤트는 칩으로 보인다("아무 일도 없었어요" 오표시 방지).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createContent } from '../../src/shared/content.js';
import { createRun, dispatchRun, legalRunActions } from '../../src/shared/run.js';
import { summarizeEvents } from '../../src/client/runscreens/model.js';

const raw = {};
for (const n of readdirSync('data')) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(`data/${n}`, 'utf8'));
const content = createContent(raw);

// 칩이 없어도 되는 엔진 이벤트(화면 전환·내부 기록용)
const SILENT = new Set(['eventResult', 'choiceOpened', 'eventStarted', 'rejected', 'battleStarted', 'battleEnded', 'rewardReady', 'coinReforged', 'runEnded']);

function drive(eventId, index, seed, branchSeed) {
  let { run } = createRun(content, { seed: seed + branchSeed * 101, speciesId: 'SP_glim' });
  run = { ...run, act: 2, gold: 300, hp: 40, screen: 'event', event: { id: eventId, chosen: null, result: null, success: null, toss: null } };
  const acc = [];
  let res = dispatchRun(content, run, { type: 'eventChoice', index });
  if (res.events.some((e) => e.t === 'rejected')) return null;
  acc.push(...res.events);
  for (let guard = 0; res.run.pending && guard < 12; guard++) {
    const act = legalRunActions(content, res.run).find((a) => a.type === 'choose' && !a.skip) || legalRunActions(content, res.run).find((a) => a.type === 'choose');
    res = dispatchRun(content, res.run, act);
    acc.push(...res.events);
  }
  return { run: res.run, acc };
}

test('이벤트 전수: 엔진이 낸 효과 이벤트는 모두 칩이 된다(알 수 없는 op 도 없다)', () => {
  let runs = 0;
  for (const ev of content.listEvents ? content.listEvents() : raw.events.events) {
    ev.choices.forEach((_, index) => {
      for (let seed = 1; seed <= 6; seed++) {
        const d = drive(ev.id, index, seed, 1);
        if (!d) continue;
        runs++;
        assert.ok(!d.acc.some((e) => e.t === 'ignored'), `${ev.id}#${index}: 알 수 없는 op ${JSON.stringify(d.acc.find((e) => e.t === 'ignored'))}`);
        for (const e of d.acc) {
          if (SILENT.has(e.t)) continue;
          if (e.t === 'hp' && e.delta === 0) continue;
          const chips = summarizeEvents([e], content);
          assert.ok(chips.length > 0, `${ev.id}#${index} seed${seed}: '${e.t}' 이벤트가 칩이 되지 않음 ${JSON.stringify(e)}`);
          for (const c of chips) assert.ok(c.text && !/undefined|NaN|\[object/.test(c.text), `${ev.id}#${index}: 깨진 칩 ${c.text}`);
        }
      }
    });
  }
  assert.ok(runs > 100, `실행 수 ${runs}`);
});

test('이벤트 전수: 효과 op 가 있는 선택지는 어떤 시드에서든 효과 없음 칩만 남지 않는다(상점·전투 포함)', () => {
  const must = new Set(['gold', 'loseHp', 'relic', 'combat', 'shop', 'setFlag', 'modifier', 'foresee', 'nextCombat', 'item', 'addCoin']);
  const opsOf = (effs) => (effs || []).flatMap((e) => [e.op, ...opsOf(e.then), ...opsOf(e.else), ...(e.body ? opsOf(e.body) : [])]);
  for (const ev of content.listEvents ? content.listEvents() : raw.events.events) {
    ev.choices.forEach((ch, index) => {
      const direct = opsOf(ch.effects).filter((o) => must.has(o));
      if (!direct.length) return;
      const d = drive(ev.id, index, 3, 2);
      if (!d) return;
      assert.ok(summarizeEvents(d.acc, content).length > 0, `${ev.id}#${index}: 효과 op(${direct}) 가 있는데 칩이 비었다`);
    });
  }
});

test('신기루 시장: 상점 열림 칩(할인·하나만) · 구입 칩 · 종료창 문구', () => {
  const chips = summarizeEvents([{ t: 'shopOpened', shop: { discountPct: 50, single: true } }], content).map((c) => c.text);
  assert.deepEqual(chips, ['시장 열림', '모든 상품 50% 할인', '하나만 구입']);
  const coin = content.listCoins ? content.listCoins()[0] : null;
  if (coin) assert.equal(summarizeEvents([{ t: 'purchased', kind: 'coin', id: coin.id, price: 22 }], content)[0].text, `「${coin.name}」 구입 −22 별빛 조각`);

  let { run } = createRun(content, { seed: 5, speciesId: 'SP_glim' });
  run = { ...run, act: 2, gold: 300, screen: 'event', event: { id: 'EV_mirage_market', chosen: null, result: null, success: null, toss: null } };
  const shop = dispatchRun(content, run, { type: 'eventChoice', index: 0 }).run;
  assert.equal(shop.screen, 'shop');
  assert.equal(shop.shop.single, true);
  const bought = dispatchRun(content, shop, { type: 'buyItem', index: 0 }).run;
  assert.equal(bought.screen, 'event');
  assert.equal(bought.event.shopEnd, true);
  assert.equal(bought.event.result, content.getEvent('EV_mirage_market').choices[0].shopEndText);
  assert.equal(summarizeEvents(bought.event.fx, content).length, 1);
  const left = dispatchRun(content, shop, { type: 'leaveShop' }).run;
  assert.equal(left.event.result, content.getEvent('EV_mirage_market').choices[0].shopLeaveText);
  assert.equal(dispatchRun(content, left, { type: 'proceed' }).run.screen, 'map');
});

test('modifierAdded 칩은 무엇이 바뀌었는지 말한다', () => {
  const t = (key, n) => summarizeEvents([{ t: 'modifierAdded', key, n }], content)[0].text;
  assert.equal(t('luckBase', -5), '행운 −5');
  assert.equal(t('drawPerTurn', -1), '턴마다 뽑는 코인 −1장');
  assert.equal(t('startForesight', 1), '전투 시작 예지 +1');
  // TXT1c: v2 이벤트가 쓰는 키(앞면 확률·안전 열기·정산 배수)는 수치를 보여 주고, 모르는 키만 명사형 폴백
  assert.equal(t('headsBonus', 5), '앞면 확률 +5%');
  assert.equal(t('headsBonus', -10), '앞면 확률 −10%');
  assert.equal(t('safeHeat', 1), '터질 확률 열기 1칸 낮아짐');
  assert.equal(t('safeHeat', -1), '터질 확률 열기 1칸 높아짐');
  assert.equal(t('multBonus', 20), '정산 배수 +0.2');
  assert.equal(t('unknownKey', 1), '능력 변화');
});
