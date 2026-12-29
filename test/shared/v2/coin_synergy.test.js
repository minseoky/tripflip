// D2: 코인 풀 v2 시너지 시나리오 — 설계(docs/COIN_POOL_V2.md)대로 동작하는지 대표 조합 24개를 실제 data/v2 로 확인한다.
// 면은 강제(tossAs), 수치는 cashoutPreview 의 coins[i].calc.base(열기 배수 전 면 피해/방어)와 상태·더미로 단언한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../../helpers/v2.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);

// seq: [[코인 ID, 강제 면], …] 를 순서대로 던진다(선택 대기는 첫 항목으로 해소). 반환 { s, evs, pv }.
function play(seq, { heat = 0, relics = [], big = false } = {}) {
  const ids = seq.map(([id]) => id);
  while (ids.length < 7) ids.push('BAS_jab');
  let s = startV2(V, C, { pouch: makePouchV2(ids), enemies: ['EN_slime_slot'], relics }, (x) => {
    x.player.heat = heat;
    x.enemies[0].hp = x.enemies[0].maxHp = 9999;
  });
  s = arrangeHand(s, seq.map(([id]) => id));
  if (big) { s.hand = s.hand.concat(s.drawPile); s.drawPile = []; }
  const evs = [];
  for (const [id, face] of seq) {
    const r = tossAs(V, C, s, s.hand.find((c) => c.id === id).inst, face);
    s = r.state;
    evs.push(...r.events);
    while (s.pending) { const r2 = V.dispatch(C, s, { type: 'choose', index: 0 }); s = r2.state; evs.push(...r2.events); }
  }
  return { s, evs, pv: V.cashoutPreview(C, s) };
}
const bases = (pv) => pv.coins.map((c) => (c.calc ? c.calc.base : null));
const tableIds = (s) => s.table.map((t) => `${t.id}:${t.face}`);
const J = (n, f = 'H') => Array.from({ length: n }, () => ['BAS_jab', f]);

describe('코인 풀 v2 — 지지(연속)', () => {
  test('1. 스파크 사슬 3장 연속: 피해 3+연속×3 이 연속 수만큼 자란다 → 6·9·12', () => {
    assert.deepEqual(bases(play(Array(3).fill(['ZIZ_spark_chain', 'H'])).pv), [6, 9, 12]);
  });
  test('2. 천둥 박수: 연속 3 이상이면 전체 12, 아니면 4', () => {
    assert.equal(bases(play([...J(2), ['ZIZ_thunderclap', 'H']]).pv)[2], 12);
    assert.equal(bases(play([['ZIZ_thunderclap', 'H']]).pv)[0], 4);
    assert.equal(bases(play([['BAS_jab', 'T'], ['BAS_jab', 'H'], ['ZIZ_thunderclap', 'H']]).pv)[2], 4);
  });
  test('3. 과부하: 연속 4 이상이어야 전체 20, 연속 3 이면 6', () => {
    assert.equal(bases(play([...J(3), ['ZIZ_overload', 'H']]).pv)[3], 20);
    assert.equal(bases(play([...J(2), ['ZIZ_overload', 'H']]).pv)[2], 6);
  });
  test('4. 정전기: 연속 2 이상이면 뽑기 2, 아니면 뽑기 1(손 장수로 확인)', () => {
    assert.equal(play([...J(2), ['ZIZ_static', 'H']]).s.hand.length, 5 - 3 + 2);
    assert.equal(play([['ZIZ_static', 'H']]).s.hand.length, 5 - 1 + 1);
  });
  test('5. 전류 코인: 앞 코인을 복제해 판에 한 장 늘고, 복제본은 열기를 더하지 않는다', () => {
    const { s, pv } = play([...J(1), ['ZIZ_current', 'H']]);
    assert.equal(s.table.length, 3);
    assert.deepEqual(tableIds(s).filter((x) => x.startsWith('BAS_jab')), ['BAS_jab:H', 'BAS_jab:H']);
    assert.equal(s.player.heat, 2); // 네온 잽 앞면 🔥2 + 전류 0 + 복제 0
    assert.deepEqual(bases(pv).filter((b) => b !== null), [6, 6]);
  });
  test('6. 지그재그: 앞뒤앞 패턴이면 피해 6, 아니면 2', () => {
    assert.equal(bases(play([['BAS_jab', 'H'], ['BAS_jab', 'T'], ['ZIZ_zigzag', 'H']]).pv)[2], 6);
    assert.equal(bases(play([['BAS_jab', 'H'], ['BAS_jab', 'H'], ['ZIZ_zigzag', 'H']]).pv)[2], 2);
  });
});

describe('코인 풀 v2 — 에코(복제)', () => {
  test('7. 쌍둥이 코인 앞면: 자신 복제 → 판 2장, 복제본도 정산에 피해 3 을 더하고 열기는 원본 🔥1 뿐', () => {
    const { s, pv } = play([['ECH_twin_coin', 'H']]);
    assert.deepEqual(tableIds(s), ['ECH_twin_coin:H', 'ECH_twin_coin:H']);
    assert.equal(s.player.heat, 1);
    assert.deepEqual(bases(pv), [3, 3]);
  });
  test('8. 울림통: 피해 2+판 코인 수×2 (판 3장 → 8)', () => {
    assert.equal(bases(play([...J(2), ['ECH_resonator', 'H']]).pv)[2], 8);
  });
  test('9. 군중: 앞면이면 전체 피해 1+판 코인 수 (판 3장 → 4)', () => {
    assert.equal(bases(play([...J(1), ['BAS_jab', 'T'], ['ECH_crowd', 'H']]).pv)[2], 4);
  });
  test('10. 스테레오: 앞 코인 복제 2 → 판 +2', () => {
    const { s } = play([['BAS_jab', 'H'], ['ECH_stereo', 'H']]);
    assert.equal(s.table.length, 4);
    assert.equal(s.table.filter((t) => t.id === 'BAS_jab').length, 3);
  });
  test('11. 메아리 탐지기 + 전류 코인: 복제가 생기면 뽑기 1(턴당 1회)', () => {
    const seq = [['BAS_jab', 'H'], ['ZIZ_current', 'H']];
    const base = play(seq).s.hand.length;
    assert.equal(play(seq, { relics: ['REL_echo_locator'] }).s.hand.length, base + 1);
    const twice = [['BAS_jab', 'H'], ['ECH_stereo', 'H']]; // 복제 2번이어도 1회
    assert.equal(play(twice, { relics: ['REL_echo_locator'] }).s.hand.length, play(twice).s.hand.length + 1);
  });
});

describe('코인 풀 v2 — 눌(뒷면)', () => {
  test('12. 그림자 나방: 피해 3+뒷면 수×2 (뒷면 3 → 9)', () => {
    assert.equal(bases(play([...J(2, 'T'), ['NUL_moth', 'T']]).pv)[2], 9);
  });
  test('13. 한밤중: 피해 4+뒷면 수×4 (뒷면 2 → 12)', () => {
    assert.equal(bases(play([...J(1, 'T'), ['NUL_midnight', 'T']]).pv)[1], 12);
  });
  test('14. 먹통 북: 뒷면 3연속이면 전체 12, 아니면 4', () => {
    assert.equal(bases(play([...J(2, 'T'), ['NUL_void_drum', 'T']]).pv)[2], 12);
    assert.equal(bases(play([['NUL_void_drum', 'T']]).pv)[0], 4);
  });
  test('15. 일식 계열 뒤집기: 그림자 거울 뒷면은 앞 코인을 뒤집는다', () => {
    const { s } = play([['BAS_jab', 'H'], ['NUL_shadow_mirror', 'T']]);
    assert.equal(s.table[0].face, 'T');
  });
  test('16. 쉿: 뒷면이면 식히기 2 — 열기 2 → 0', () => {
    assert.equal(play([['BAS_jab', 'H'], ['NUL_hush', 'T']]).s.player.heat, 0);
  });
});

describe('코인 풀 v2 — 글림·무그·카라파스', () => {
  test('17. 흑점: 피해 2+앞면 수×3 (앞면 3 → 11)', () => {
    assert.equal(bases(play([...J(2), ['GLM_sunspot', 'H']]).pv)[2], 11);
  });
  test('18. 불씨 갓: 피해 2+열기×2 — 포자 폭탄(🔥3) 뒤에 던지면 열기 4 → 10', () => {
    assert.equal(bases(play([['MOG_spore_bomb', 'H'], ['MOG_ember_cap', 'H']]).pv)[1], 10);
  });
  test('19. 등껍질 투척: 피해 1+방어 — 껍질 방패 앞면(방어 6, 열기 2 의 ×1.2 → 7) 뒤 → 1+7 = 8 (FX51)', () => {
    assert.equal(bases(play([['BAS_shell', 'H'], ['CAR_shell_toss', 'H']]).pv)[1], 8);
  });
});

describe('코인 풀 v2 — 신규 유물', () => {
  const cashout = (r) => V.dispatch(C, r.s, { type: 'cashout' });
  test('20. 주사위 컵: 잭팟이 나오면 뽑기 1·축복 1', () => {
    const a = play([['BAS_jab', 'J']], { relics: ['REL_loaded_cup'] });
    const b = play([['BAS_jab', 'J']]);
    assert.equal(a.s.hand.length, b.s.hand.length + 1);
    assert.equal(a.s.player.statuses.blessed, 1);
    assert.equal(b.s.player.statuses.blessed, undefined);
  });
  test('21. 메트로놈: 턴의 첫 코인이 앞면이면 축복 1, 뒷면이면 징크스 1', () => {
    assert.equal(play(J(1, 'H'), { relics: ['REL_metronome'] }).s.player.statuses.blessed, 1);
    assert.equal(play(J(1, 'T'), { relics: ['REL_metronome'] }).s.player.statuses.jinx, 1);
    assert.equal(play([...J(1, 'H'), ...J(1, 'T')], { relics: ['REL_metronome'] }).s.player.statuses.jinx, undefined);
  });
  test('22. 분필 선: 연속 3 이 되면 식히기 1', () => {
    assert.equal(play(J(3), { relics: ['REL_chalk_line'], heat: 4 }).s.player.heat, play(J(3), { heat: 4 }).s.player.heat - 1);
  });
  test('23. 거북 대포: 정산 뒤 방어가 8 이상이면 무작위 적에게 6(껍질 방패 2장 = 방어 12)', () => {
    const seq = [['BAS_shell', 'H'], ['BAS_shell', 'H']];
    const on = cashout(play(seq, { relics: ['REL_turtle_cannon'] }));
    const off = cashout(play(seq));
    const hp = (r) => r.state.enemies[0].hp;
    assert.equal(hp(off), 9999);
    assert.equal(hp(on), 9999 - 6);
    const one = cashout(play([['BAS_shell', 'T']], { relics: ['REL_turtle_cannon'] })); // 방어 3 < 8
    assert.equal(hp(one), 9999);
  });
  test('24. 열병 다이얼: 정산하면 불씨 1 을 받고, 터질 확률은 1칸 낮아진다', () => {
    const r = play(J(1), { relics: ['REL_fever_dial'] });
    assert.ok(cashout(r).events.some((e) => e.t === 'status' && e.status === 'ember' && e.delta === 1));
    const odds = (x) => V.tossOdds(C, x.s, { inst: x.s.hand[0].inst });
    assert.equal(odds(r).safeHeat, odds(play(J(1))).safeHeat + 1);
    assert.ok(odds(r).faces.H.pBust < odds(play(J(1))).faces.H.pBust);
  });
});
