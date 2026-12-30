// FX77: ① 잭팟 코인은 어떤 뒤집기에도 면이 바뀌지 않는다(엔진 규칙) ② 눌 코인의 잭팟 징크스 유지 ③ (표시는 test/client/fx77_pouch_odds.test.js)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../../helpers/v2.js';

const RAW = loadRawV2();
RAW.tuning = JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(RAW);
const ALL = RAW.coins.coins;

const hasFlip = (o) => JSON.stringify(o).includes('"op":"flip"');
const FLIPPERS = ALL.filter((c) => hasFlip(c.faces) && c.rarity !== 'curse');

// 직전 코인(잽)을 prevFace 로, flipper 를 face 로 던진다. 이어서 선택 대기가 걸리면 첫 후보를 고른다.
function play(flipperId, prevFace, face, seedPick = 0) {
  const pouch = makePouchV2(['BAS_jab', flipperId, 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell']);
  let s = startV2(V, C, { pouch, enemies: ['EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
  s = arrangeHand(s, ['BAS_jab', flipperId]);
  const evs = [];
  let r = tossAs(V, C, s, 'k1', prevFace);
  s = r.state; evs.push(...r.events);
  r = tossAs(V, C, s, 'k2', face);
  s = r.state; evs.push(...r.events);
  let guard = 0;
  while (s.pending && guard++ < 6) {
    const idx = Math.min(seedPick, s.pending.options.length - 1);
    r = V.dispatch(C, s, { type: 'choose', index: idx });
    s = r.state; evs.push(...r.events);
  }
  return { s, evs };
}

describe('FX77 잭팟 코인은 뒤집혀도 잭팟 — 엔진 가드', () => {
  test('뒤집기 효과가 있는 비저주 코인 전부 × 직전 면 H/T/J × 던진 면 H/T/J: 면 J 인 코인에 flip 이벤트가 없고 J 는 J 로 남는다', () => {
    assert.ok(FLIPPERS.length >= 18, `대상 ${FLIPPERS.length}`);
    const bad = [];
    for (const c of FLIPPERS) {
      for (const prev of ['H', 'T', 'J']) {
        for (const face of ['H', 'T', 'J']) {
          if (face === 'J' && c.jackpot === 0) continue; // 잭팟이 안 나는 코인(FX67)
          for (const pick of [0, 1]) {
            const { s, evs } = play(c.id, prev, face, pick);
            for (const e of evs) if (e.t === 'flip' && e.from === 'J') bad.push(`${c.id} prev${prev} face${face}: J 가 뒤집힘`);
            // 던진 직후 J 였던 코인은 끝까지 J (정산 전)
            if (face === 'J' && s.table.find((t) => t.inst === 'k2' && t.face !== 'J')) bad.push(`${c.id} prev${prev}: 잭팟 자신이 바뀜`);
            if (prev === 'J' && s.table.find((t) => t.inst === 'k1' && t.face !== 'J')) bad.push(`${c.id} face${face}: 직전 잭팟이 바뀜`);
          }
        }
      }
    }
    assert.deepEqual([...new Set(bad)], []);
  });

  test('회귀: 직전 코인이 앞면/뒷면이면 정전기(직전 코인 뒤집기)는 예전처럼 뒤집는다', () => {
    let flipped = 0;
    for (const prev of ['H', 'T']) for (const face of ['H', 'T']) {
      const { evs } = play('ZIZ_static', prev, face);
      flipped += evs.filter((e) => e.t === 'flip' && e.inst === 'k1').length;
    }
    assert.ok(flipped >= 1, `뒤집힘 ${flipped}`); // 정전기는 한 면에만 뒤집기가 있다
  });

  test('직전 코인이 잭팟이면 정전기는 아무것도 바꾸지 않는다 — 면 J 유지, 앞/뒤 수에 안 잡힘', () => {
    for (const face of ['H', 'T']) {
      const { s, evs } = play('ZIZ_static', 'J', face);
      assert.equal(evs.filter((e) => e.t === 'flip').length, 0);
      assert.equal(s.table[0].face, 'J');
    }
  });

  test('결정성: 같은 입력은 같은 이벤트 열(replay 해시 동일)', () => {
    const a = play('ZIZ_static', 'J', 'T');
    const b = play('ZIZ_static', 'J', 'T');
    assert.equal(JSON.stringify(a.evs), JSON.stringify(b.evs));
  });

  test('고르기 뒤집기 후보에서 잭팟 코인은 빠진다', () => {
    const { s } = (() => {
      const pouch = makePouchV2(['BAS_jab', 'UNC_blink', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell']);
      let st = startV2(V, C, { pouch, enemies: ['EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
      st = arrangeHand(st, ['BAS_jab', 'UNC_blink']);
      st = tossAs(V, C, st, 'k1', 'J').state;
      st = tossAs(V, C, st, 'k2', 'H').state;
      return { s: st };
    })();
    if (s.pending) assert.ok(!s.pending.options.includes('k1'), '잭팟 코인이 후보에 있음');
  });
});

describe('FX77 눌 코인 잭팟 징크스 유지', () => {
  const NUL_RESTORED = ['NUL_inverse_coin', 'NUL_black_cat', 'NUL_hush', 'NUL_midnight', 'NUL_shadow_tab', 'NUL_puppet'];
  const isJinx = (e) => e.op === 'apply' && e.status === 'jinx';

  test('눌 코인 6종의 jackpotEdit 에 징크스 omit 이 없다', () => {
    for (const id of NUL_RESTORED) {
      const c = ALL.find((x) => x.id === id);
      const omit = c.jackpotEdit?.omit ?? [];
      assert.ok(!omit.some(isJinx), `${id} 가 징크스를 뺌`);
    }
  });

  test('눌이 아닌 코인의 FX76 징크스 제외는 유지(CUR_ 저주·타 종족)', () => {
    const left = ALL.filter((c) => !c.id.startsWith('NUL_') && (c.jackpotEdit?.omit ?? []).some(isJinx)).map((c) => c.id);
    assert.ok(left.length >= 1, '비눌 징크스 제외가 사라짐');
    const nulStill = ALL.filter((c) => c.id.startsWith('NUL_') && (c.jackpotEdit?.omit ?? []).some(isJinx)).map((c) => c.id);
    assert.deepEqual(nulStill, []);
  });

  test('잭팟 시 실제로 징크스가 걸린다(검은 고양이: 앞·뒤 둘 다 발동)', () => {
    const pouch = makePouchV2(['NUL_black_cat', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'BAS_shell']);
    let s = startV2(V, C, { pouch, enemies: ['EN_slime_slot'] }, (x) => { for (const e of x.enemies) e.hp = e.maxHp = 9999; });
    s = arrangeHand(s, ['NUL_black_cat']);
    const r = tossAs(V, C, s, 'k1', 'J');
    assert.ok(r.events.some((e) => e.t === 'status' && e.status === 'jinx' && e.target === 'player'), '징크스 없음');
  });
});
