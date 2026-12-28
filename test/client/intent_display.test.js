// FX24-5: 적 의도 칩은 행동의 모든 구성요소(피해·방어·상태·회복·소환·저주)를 아이콘+숫자로 보여 준다.
// 적 49종·보스 전원의 모든 행동을 전수해 "표시되지 않는 구성요소가 있는 의도 0건"을 고정한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { intentView, createBattle } from '../../src/shared/v2/index.js';
import { contentV2 } from '../helpers/c1_v2.js';
import { makeV2Setup } from '../helpers/v2.js';
import { intentChipParts, STATUS_INFO_V2 } from '../../src/client/battle/v2/model.js';
import { enemyTipV2 } from '../../src/client/battle/v2/tips.js';
import { measureText } from '../../src/client/text.js';

const C = contentV2();

/** 행동 정의에서 보여야 하는 구성요소 키 집합(중첩 if/repeat 포함, 대상은 플레이어/자신 구분). */
function requiredKeys(effects) {
  const keys = new Set();
  const walk = (list) => {
    for (const e of list ?? []) {
      const t = e.target ?? 'player';
      const toSelf = t === 'self' || t === 'allAllies' || t === 'owner';
      if (e.op === 'damage' && t === 'player') keys.add('attack');
      else if (e.op === 'block') keys.add('defend');
      else if (e.op === 'heal' && toSelf) keys.add('heal');
      else if (e.op === 'summon') keys.add('summon');
      else if (e.op === 'addCoin' && (e.coin === 'randomCurse' || String(e.coin).startsWith('CUR_'))) keys.add('curse');
      else if (e.op === 'apply') keys.add(`${toSelf ? 'buff' : 'debuff'}:${e.status}`);
      if (e.op === 'if') { walk(e.then); walk(e.else); }
      if (e.op === 'repeat') walk(e.effects);
    }
  };
  walk(effects);
  return keys;
}

const viewOfMove = (id, move) => {
  const { state } = createBattle(C, makeV2Setup({ kind: 'normal', enemies: [id] }));
  const s = structuredClone(state);
  s.enemies[0].intent = { move };
  return { s, view: intentView(C, s, s.enemies[0].instId) };
};

const allEnemies = () => C.listEnemies().filter((d) => !d.party); // party 보스는 구성원이 실제 전투 개체

describe('적 의도 표시 전수(FX24-5)', () => {
  test('적·보스 전수: 모든 행동의 모든 구성요소가 칩 parts 에 있고 아이콘+숫자를 가진다', () => {
    const bad = [];
    let moves = 0;
    let hidden = 0;
    for (const d of allEnemies()) {
      for (const [name, mv] of Object.entries(d.moves ?? {})) {
        moves++;
        const { view } = viewOfMove(d.id, name);
        if (mv.hidden) { hidden++; assert.equal(view.hidden, true, `${d.id}.${name}`); continue; } // 숨김 행동은 '?' 로만 — 설계된 비공개
        const need = requiredKeys(mv.effects);
        const chip = intentChipParts(view);
        const have = new Set((view.parts ?? []).map((p) => (p.status ? `${p.kind}:${p.status}` : p.kind)));
        for (const k of need) if (!have.has(k)) bad.push(`${d.id}.${name}: 구성요소 ${k} 가 의도에 없다`);
        if (chip.length !== (view.parts ?? []).length) bad.push(`${d.id}.${name}: parts ${view.parts.length} ≠ 칩 ${chip.length}`);
        for (const c of chip) {
          if (!c.icon || !/^icon_intent_/.test(c.icon)) bad.push(`${d.id}.${name}: 아이콘 없음`);
          if (!c.num || /^[+]?$/.test(c.num)) bad.push(`${d.id}.${name}: 숫자 없음(${c.word})`);
          if (!c.line) bad.push(`${d.id}.${name}: 한 줄 풀이 없음`);
        }
        if (chip.length === 1 && chip[0].word === '방해') bad.push(`${d.id}.${name}: 상태 이름 없는 단독 '방해'`);
      }
    }
    assert.ok(moves >= 100, `행동 ${moves}개 전수`);
    assert.ok(hidden >= 1);
    assert.deepEqual(bad, []);
  });

  test('보스 party 구성원도 전수 대상이다(쌍둥이·합창단)', () => {
    const ids = C.listEnemies().filter((d) => d.party).flatMap((d) => d.party);
    assert.ok(ids.length >= 4);
    for (const id of ids) for (const name of Object.keys(C.getEnemy(id).moves ?? {})) {
      const mv = C.getEnemy(id).moves[name];
      if (mv.hidden) continue;
      const { view } = viewOfMove(id, name);
      assert.ok(intentChipParts(view).length >= 1, `${id}.${name}`);
    }
  });

  test('복합 행동: 피해+징크스는 공격 아이콘과 징크스 아이콘을 둘 다 보여 준다(방해 1 단독 금지)', () => {
    const { view } = viewOfMove('EN_spore_puff', 'puff');
    const chip = intentChipParts(view);
    assert.ok(chip.length >= 2);
    assert.ok(chip.some((c) => c.icon.startsWith('icon_intent_attack')));
    assert.ok(chip.some((c) => c.icon === 'icon_intent_jinx'));
    for (const c of chip) assert.ok(c.num);
  });

  test('호버 툴팁: 구성요소마다 한 줄 풀이(상태는 효과 설명 포함)', () => {
    const { s, view } = viewOfMove('EN_spore_puff', 'puff');
    const e = s.enemies[0];
    const disp = { enemies: [{ instId: e.instId, id: e.id, hp: e.hp, maxHp: e.maxHp, block: 0, statuses: {}, alive: true, move: 'puff', view }] };
    const tip = enemyTipV2({ content: C, disp, targetId: null }, e.instId);
    const texts = tip.lines.map((l) => l.text);
    assert.ok(texts.some((x) => x.startsWith('공격: 피해')), texts.join('|'));
    assert.ok(texts.some((x) => x.includes(STATUS_INFO_V2.jinx.desc)), texts.join('|'));
  });

  test('터치 844×390: 3마리 간격(96px) 안에 칩이 들어간다', () => {
    let worst = 0;
    for (const d of allEnemies()) {
      for (const [name, mv] of Object.entries(d.moves ?? {})) {
        if (mv.hidden) continue;
        const chip = intentChipParts(viewOfMove(d.id, name).view);
        const solo = chip.length === 1;
        const w = chip.reduce((n, c) => n + 16 + (solo ? 3 + measureText(c.word, 'sm') : 0) + 2 + measureText(c.num, 'md'), 0) + (chip.length - 1) * 6;
        worst = Math.max(worst, w);
      }
    }
    assert.ok(worst <= 90, `가장 넓은 의도 칩 ${worst}px`);
  });
});
