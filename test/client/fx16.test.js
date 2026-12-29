// FX16: 하준 v2 재플레이(KID2) TOP 10 + 스릴 — 입력 잠금·손 재정렬·문장형 정산 줄·툴팁 병합·쉬운 말·폐기어·다음 목표 줄.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneManager } from '../../src/client/scenemanager.js';
import { createHandTable } from '../../src/client/battle/v2/handtable.js';
import { settleLines, dealtSentence, takenSentence, turnLine, SHIELDED_NOTE } from '../../src/client/battle/v2/turnlog.js';
import { summarizeEvents } from '../../src/client/battle/turnlog.js';
import { nextGoalLine, multText } from '../../src/client/battle/v2/model.js';
import { heatLeftNote, oddsBarModel } from '../../src/client/battle/v2/oddsbar.js';
import { enemyTipV2, tipForV2 } from '../../src/client/battle/v2/tips.js';
import { plainText, plainVibe } from '../../src/client/plain_v2.js';
import { COPY_V2 } from '../../src/client/tutorial/v2/copy.js';
import { scanData, OLD_TERMS } from '../../tools/fx16_terms.mjs';

const dmg = (target, amount, blocked, kind = 'attack', source = 'player') => ({ t: 'damage', source, target, amount, blocked, hpLoss: amount - blocked, kind });

describe('FX16-7 화면 전환·해설 닫힘 뒤 입력 잠금', () => {
  const mk = (lockMs) => {
    const got = [];
    const ctx = {};
    const m = createSceneManager(ctx, { fadeMs: 0, lockMs });
    m.register('a', () => ({ onInput: (ev) => got.push(ev.type) }));
    m.register('b', () => ({ onInput: (ev) => got.push(`b:${ev.type}`) }));
    return { m, got };
  };
  const tick = (m, n) => { for (let i = 0; i < n; i++) m.update(1 / 60); };
  test('전환 직후 0.4초 동안 포인터 누름·뗌은 버리고 이동·키는 통과', () => {
    const { m, got } = mk(400);
    m.go('a');
    m.dispatchInput({ type: 'pointermove', x: 1, y: 1 });
    m.dispatchInput({ type: 'pointerdown', x: 1, y: 1 });
    m.dispatchInput({ type: 'pointerup', x: 1, y: 1 });
    m.dispatchInput({ type: 'keydown', key: 'a' });
    assert.deepEqual(got, ['pointermove', 'keydown']);
    assert.equal(m.inputLocked(), true);
    tick(m, 25);
    assert.equal(m.inputLocked(), false);
    m.dispatchInput({ type: 'pointerdown', x: 1, y: 1 });
    m.dispatchInput({ type: 'pointerup', x: 1, y: 1 });
    assert.deepEqual(got.slice(2), ['pointerdown', 'pointerup']);
  });
  test('잠금 중 눌러서 버려진 뗌은 잠금이 풀려도 버린다(눌림 없는 뗌 방지)', () => {
    const { m, got } = mk(400);
    m.go('a');
    m.dispatchInput({ type: 'pointerdown', x: 1, y: 1 });
    tick(m, 30);
    m.dispatchInput({ type: 'pointerup', x: 1, y: 1 });
    assert.deepEqual(got, []);
    m.dispatchInput({ type: 'pointerdown', x: 1, y: 1 });
    assert.deepEqual(got, ['pointerdown']);
  });
  test('lockMs 기본 0 은 기존 동작, lockInput(ms) 은 수동 잠금(해설 카드 닫힘)', () => {
    const { m, got } = mk(0);
    m.go('a');
    m.dispatchInput({ type: 'pointerdown', x: 1, y: 1 });
    assert.deepEqual(got, ['pointerdown']);
    m.lockInput(400);
    m.dispatchInput({ type: 'pointerup', x: 1, y: 1 });
    assert.deepEqual(got, ['pointerdown']);
  });
});

describe('FX16-2 손 재정렬', () => {
  const coin = (inst) => ({ inst, id: 'BAS_jab' });
  const mkv = (hand) => ({ disp: { hand: hand.map(coin), table: [] }, dragInst: null, previewMap: new Map() });
  const ht = () => createHandTable({ ctx: { cycle: { cycles: [] } }, content: {}, viewOf: () => ({}) });
  const settle = (h, v) => { for (let i = 0; i < 80; i++) h.update(v); };
  test('던져서 빠져도 남은 코인은 제자리, 새 코인은 빈 칸으로 — 나머지가 밀리지 않는다', () => {
    const h = ht();
    const v = mkv(['a', 'b', 'c', 'd', 'e']);
    h.update(v);
    for (const c of v.disp.hand) h.spawnAt(c.inst, h.handCenter(c.inst, 0, 5).x, 312);
    settle(h, v);
    const before = ['c', 'd', 'e'].map((i) => h.handCenter(i, 0, 5).x);
    v.disp.hand = ['a', 'c', 'd', 'e'].map(coin); // b 를 던짐
    h.update(v); settle(h, v);
    assert.deepEqual(['c', 'd', 'e'].map((i) => h.slotOf(i).i), [2, 3, 4], '남은 코인의 칸 번호 유지');
    assert.deepEqual(['c', 'd', 'e'].map((i) => h.handCenter(i, 0, 5).x), before);
    v.disp.hand = ['a', 'c', 'd', 'e', 'f'].map(coin); // 새 코인 f 가 빈 칸(1)으로
    h.update(v);
    assert.equal(h.slotOf('f').i, 1);
    assert.equal(h.slotOf('c').i, 2);
  });
  test('settling: 미끄러지는 동안 true, 다 도착하면 false(입력 잠금 기준)', () => {
    const h = ht();
    const v = mkv(['a', 'b', 'c']);
    h.update(v);
    for (const c of v.disp.hand) h.spawnAt(c.inst, 600, 300);
    assert.equal(h.settling(v), true);
    settle(h, v);
    assert.equal(h.settling(v), false);
  });
  test('숫자 키는 화면의 칸 번호(instAtSlot)를 따른다', () => {
    const h = ht();
    const v = mkv(['a', 'b', 'c']);
    h.update(v);
    v.disp.hand = ['a', 'c'].map(coin);
    h.update(v);
    assert.equal(h.instAtSlot(v, 2), 'c');
    assert.equal(h.instAtSlot(v, 1), null);
  });
});

describe('FX16-6 정산 결과 문장', () => {
  test('내가 7 때림 · 적이 8 때림, 방어로 6 막음 → 체력 −2', () => {
    const s = summarizeEvents([dmg('e1', 7, 0), { t: 'enemyMove', instId: 'e1', name: '들이받기' }, dmg('player', 8, 6, 'attack', 'e1')]);
    const t = settleLines(s).map((l) => l.text);
    assert.deepEqual(t, ['내가 7 때림', '적이 8 때림, 방어로 6 막음 → 체력 −2']);
    assert.ok(!t.join('').includes('→ 7'));
  });
  test('화살표 형식(피해 N → N)과 "흡수"가 사라졌다', () => {
    for (const l of settleLines(summarizeEvents([dmg('e1', 21, 15), dmg('player', 5, 5, 'attack', 'e1')]))) assert.doesNotMatch(l.text, /흡수|피해 \d+ →/);
    assert.equal(takenSentence(5, 5, 0), '적이 5 때림, 방어로 5 막음 → 체력 그대로');
    assert.equal(takenSentence(3, 0, 3), '적이 3 때림 → 체력 −3');
    assert.equal(dealtSentence(10, 4, 6), '내가 10 때림, 적 방어가 4 막음 → 적 체력 −6');
  });
  test('방어에 막혀 피해 0 이면 방패 안내 한 줄', () => {
    const l = settleLines(summarizeEvents([dmg('e1', 9, 9)]));
    assert.equal(l.length, 2);
    assert.equal(l[1].text, SHIELDED_NOTE);
    assert.match(SHIELDED_NOTE, /방패가 풀린 턴/);
    assert.equal(l[0].tone, 'warn');
  });
  test('여러 마리: 이름 접두, 전투 로그 한 줄도 문장형', () => {
    const l = settleLines(summarizeEvents([dmg('e1', 4, 0)], (id) => '점액'), { multi: true });
    assert.equal(l[0].text, '점액: 내가 4 때림');
    const line = turnLine({ turn: 2, dealt: 6, blocked: 4, bust: null, taken: [{ amount: 7, blocked: 4, hpLoss: 3 }], other: [] });
    assert.equal(line, '2턴  내가 10 때림(적 방어가 4 막음) · 적이 7 때림, 방어로 4 막음 → 체력 −3');
  });
});

describe('FX16-11 스릴: 다음 목표 줄', () => {
  const table = [0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90].map((bust, i) => ({ bust, mult: [100, 110, 120, 140, 160, 180, 200, 220, 240, 270, 300][i] }));
  test('열기 0 이어도 "열기 N↑는 ×배수 (터질 확률 P%)"', () => {
    const g = nextGoalLine(table, 0);
    assert.equal(g.text, `열기 1↑는 ${multText(110)} (터질 확률 2%)`);
    assert.equal(nextGoalLine(table, 2).text, '열기 3↑는 ×1.4 (터질 확률 10%)');
  });
  test('열기 10 이면 목표 없음', () => assert.equal(nextGoalLine(table, 10), null));
  test('배수가 안 오르는 구간은 건너뛴다', () => {
    const flat = [{ bust: 0, mult: 100 }, { bust: 0, mult: 100 }, { bust: 5, mult: 120 }];
    assert.equal(nextGoalLine(flat, 0).heat, 2);
  });
});

describe('FX16-1 방어 코인도 터질 수 있다', () => {
  const od = (bust, heatAdded) => ({ odds: { H: 5000, T: 5000, J: 0 }, faces: { H: { heatAdded, heatFinal: 2, pBust: bust }, T: { heatAdded, heatFinal: 2, pBust: bust } }, bustTotal: bust });
  test('열기가 안 오르는 코인 + 열기 남음 → 한 줄', () => {
    assert.equal(heatLeftNote(od(5, 0)), '열기가 남아서 5%로 터질 수 있어요');
    assert.equal(oddsBarModel(od(5, 0), null).note, '열기가 남아서 5%로 터질 수 있어요');
  });
  test('열기가 오르는 코인이거나 터질 확률 0 이면 한 줄 없음', () => {
    assert.equal(heatLeftNote(od(5, 2)), null);
    assert.equal(heatLeftNote(od(0, 0)), null);
    assert.equal(heatLeftNote(null), null);
  });
  test('튜토리얼 4/5 문구(FX48): 방어가 큰 면도 열기가 오른다 — 코인 밑 🔥 숫자를 보게 한다', () => {
    const b = COPY_V2.throw4.body;
    assert.match(b, /방어가 큰 면도 열기가 올라요/);
    assert.match(b, /🔥 숫자/);
  });
  test('튜토리얼 끝 안내', () => {
    assert.match(COPY_V2.finish.body, /연습 전투는 여기서 끝나요/);
    assert.match(COPY_V2.finishToast, /여기서 끝나요/);
  });
});

describe('FX16-4 툴팁 1개', () => {
  const content = { getEnemy: () => ({ name: '버섯 기사', moves: { slam: { name: '방패 치기', effects: [{ op: 'damage', n: 8 }] } }, mechanic: '방패 턴에는 방어만 쌓아요.' }) };
  const v = { content, targetId: 'e2', disp: { enemies: [{ instId: 'e1', id: 'X', hp: 20, maxHp: 30, block: 6, alive: true, move: 'slam', view: { icon: 'attack', total: 8, times: 1 }, statuses: { weak: 1 } }, { instId: 'e2', id: 'X', hp: 5, maxHp: 5, alive: true, statuses: {} }] } };
  test('적 호버(몸·의도 모두): 이름·의도·상태·대상 안내를 한 패널로, 용어 패널 없음', () => {
    const t = tipForV2(v, { kind: 'enemy', id: 'e1' });
    const t2 = tipForV2(v, { kind: 'intent', id: 'e1' });
    assert.deepEqual(t, t2);
    assert.equal(t.panel, false);
    const text = t.lines.map((l) => l.text).join('\n');
    assert.match(text, /버섯 기사 {2}20\/30/);
    assert.match(text, /방어 6/);
    assert.match(text, /다음 행동: 방패 치기/);
    assert.match(text, /약화 1/);
    assert.match(text, /눌러서 공격 대상으로 지정/);
    assert.equal(enemyTipV2(v, 'e2').lines.at(-1).text, '← 지금 공격 대상');
  });
  test('정산·정산 줄 호버는 용어 패널 없이 툴팁 1개', () => {
    assert.equal(tipForV2({}, { kind: 'cashout' }).panel, false);
    assert.equal(tipForV2({}, { kind: 'settleLine' }).panel, false);
  });
});

describe('FX16-9 쉬운 말', () => {
  test('징크스·약화·취약·용해·축복 줄', () => {
    assert.equal(plainText('🔥2 징크스 1'), '🔥2 내 앞면 확률 −10%p');
    assert.equal(plainText('🔥2 피해 6 · 적 약화 1'), '🔥2 피해 6 · 적 공격 ×0.75');
    assert.equal(plainText('적 취약 2'), '적이 받는 피해 ×1.5');
    assert.equal(plainText('모든 적 용해 4'), '모든 적 체력 −4(턴마다 줄어듦)');
    assert.equal(plainText('축복 2 · 뽑기 1'), '내 앞면 확률 +20%p · 뽑기 1');
    assert.equal(plainText('피해 6'), '피해 6');
  });
  test('보스 카드 "징크스 1 → 탈피 후 2"', () => {
    assert.equal(plainVibe('징크스 1 → 탈피 후 2'), '내 앞면 확률 −10%p → 탈피 후 −20%p');
    assert.equal(plainVibe('내 앞면 확률 −10%p'), '내 앞면 확률 −10%p');
    assert.equal(plainVibe('징크스 2 / 불씨 1(후반 2)'), '내 앞면 확률 −20%p / 불씨 1(후반 2)');
  });
});

describe('FX16-8 v1 폐기어(data/v2 이름·문구)', () => {
  test('아이템·유물·코인·보스·이벤트 이름에 폐기어가 없다', () => {
    const NAME_BAN = /트립|모조|콜 |배드|도즈|가장자리|공명|예지/;
    const hits = scanData().filter((h) => /(^|\.)name$/.test(h.path) && !h.file.endsWith('keywords.json') && !h.file.endsWith('acts.json') && NAME_BAN.test(h.text));
    assert.deepEqual(hits.map((h) => `${h.file} ${h.path} ${h.text}`), []);
  });
  test('상점·이벤트 문구에 「트립 캔디」 등 이름 유래 폐기어가 없다', () => {
    const items = scanData().filter((h) => /items|events|relics|coins/.test(h.file) && /트립|모조|배드 트립|콜 (반지|토큰|카드)/.test(h.text));
    assert.deepEqual(items.map((h) => `${h.file} ${h.path} ${h.text}`), []);
  });
  test('보스 카드 줄(vibe.text)에 「징크스 N」 전문용어가 없다', () => {
    const hits = scanData().filter((h) => /(enemies|bosses)\.json/.test(h.file) && /vibe\.text$/.test(h.path) && /징크스 \d/.test(h.text));
    assert.deepEqual(hits.map((h) => `${h.path} ${h.text}`), []);
  });
  test('OLD_TERMS 정규식 자체가 비어 있지 않다', () => assert.ok(OLD_TERMS.test('배드 트립')));
});
