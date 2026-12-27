// K3 런 화면 순수 모듈: model.js(노드 맵·점선·필터/정렬·조건 문구·유물 대가) · pending.js(pick 사양).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createContent } from '../../src/shared/content.js';
import { createRun } from '../../src/shared/run.js';
import {
  nodeState, nodeIconId, placeMap, edgeList, lineDots, hopPoint, faceSummary, cardEntries, filterEntries, sortEntries, tagsOf, chunkRows,
  splitRelicText, requireText, upgradePreview, summarizeEvents,
} from '../../src/client/runscreens/model.js';
import { pickSpecFor, chooseFromPick } from '../../src/client/runscreens/pending.js';

const raw = {};
for (const n of readdirSync('data')) if (n.endsWith('.json')) raw[n.slice(0, -5)] = JSON.parse(readFileSync(`data/${n}`, 'utf8'));
const content = createContent(raw);
const { run } = createRun(content, { seed: 7, speciesId: 'SP_glim' });

test('placeMap: 노드가 세로 가운데로 정렬되고 시작 말 위치가 화면 안', () => {
  const p = placeMap(run.map);
  const ys = Object.values(p.pos).map((q) => q.y);
  assert.ok(Math.min(...ys) >= 40 && Math.max(...ys) <= 335);
  assert.ok(p.start.y > Math.max(...ys) && p.start.y <= 354);
  for (const q of Object.values(p.pos)) assert.ok(Number.isInteger(q.x) && Number.isInteger(q.y));
});

test('nodeState / nodeIconId', () => {
  const n = run.map.nodes[0];
  const reach = run.map.start;
  assert.equal(nodeState(run, n, reach), 'available');
  assert.equal(nodeState({ ...run, nodeId: n.id }, n, reach), 'current');
  assert.equal(nodeState({ ...run, visitedNodes: [n.id] }, n, []), 'visited');
  assert.equal(nodeState(run, n, []), 'locked');
  assert.equal(nodeIconId('combat', 'available'), 'icon_node_battle');
  assert.equal(nodeIconId('boss', 'visited'), 'icon_node_boss_visited');
});

test('edgeList: 시작 간선 + 모든 next, lineDots 는 정수·흐름', () => {
  const edges = edgeList(run.map);
  assert.equal(edges.filter((e) => e.a === null).length, run.map.start.length);
  assert.ok(edges.length > run.map.start.length);
  const a = { x: 0, y: 0 };
  const b = { x: 20, y: 0 };
  const d0 = lineDots(a, b, 0, 5);
  const d1 = lineDots(a, b, 2, 5);
  assert.equal(d0.length, 4);
  assert.notEqual(d0[0].x, d1[0].x);
  assert.ok(d0.every((p) => Number.isInteger(p.x) && Number.isInteger(p.y)));
});

test('hopPoint: 끝점 일치·중간에 호', () => {
  const a = { x: 0, y: 100 };
  const b = { x: 40, y: 100 };
  assert.deepEqual(hopPoint(a, b, 0), a);
  assert.deepEqual(hopPoint(a, b, 1), { x: 40, y: 100 });
  assert.ok(hopPoint(a, b, 0.5, 10).y < 100);
});

test('faceSummary / 필터 / 정렬 / 태그 / 행 나누기', () => {
  const entries = cardEntries(content, run.pouch.cards);
  const jab = entries.find((e) => e.card.id === 'BAS_jab');
  assert.deepEqual(faceSummary(jab.view, 'H'), { kind: 'damage', n: 6, sheet: 'fx_num_dmg' });
  const shell = entries.find((e) => e.card.id === 'BAS_shell');
  assert.equal(faceSummary(shell.view, 'H').kind, 'block');
  assert.equal(filterEntries(entries, { rarity: 'common' }).length, entries.filter((e) => e.view.rarity === 'common').length);
  assert.equal(filterEntries(entries, { upgraded: true }).length, 0);
  assert.ok(tagsOf(entries).includes('strike'));
  const sorted = sortEntries(entries, 'rarity');
  assert.equal(sorted.length, entries.length);
  assert.ok(sorted[0].view.rarity === 'basic');
  const rows = chunkRows(entries, 4);
  assert.equal(rows.length, Math.ceil(entries.length / 4));
});

test('upgradePreview: 강화하면 텍스트가 바뀐다', () => {
  const card = run.pouch.cards.find((c) => c.id === 'BAS_jab');
  const p = upgradePreview(content, card, 'H');
  assert.notEqual(p.from, p.to);
});

test('splitRelicText: 이득/대가 분리', () => {
  assert.deepEqual(splitRelicText('턴당 모조 +1, 최대 체력 −10.'), { gain: ['턴당 모조 +1'], cost: ['최대 체력 −10'] });
  assert.deepEqual(splitRelicText('전투 시작 시 축복 1.'), { gain: ['전투 시작 시 축복 1'], cost: [] });
});

test('splitRelicText: 문장 구분·피해 감소(이득)·가격 인상(대가)·괄호 안 구두점', () => {
  assert.deepEqual(splitRelicText('적 공격 피해 −2(최소 1). 상점 가격 +20%.'), { gain: ['적 공격 피해 −2(최소 1)'], cost: ['상점 가격 +20%'] });
  assert.deepEqual(splitRelicText('트립 배수 분자 +3. 정산할 때마다 체력 2 잃음.'), { gain: ['트립 배수 분자 +3'], cost: ['정산할 때마다 체력 2 잃음'] });
  const t = splitRelicText('전투마다 1회: 이번 턴을 되돌린다(테이블·손·자원. 굴림 결과는 되돌리지 않음).');
  assert.equal(t.gain.length, 1);
  assert.equal(t.cost.length, 0);
});

test('tagText: 영문 태그를 한글로', async () => {
  const { tagText, tagLabel } = await import('../../src/client/tags.js');
  assert.equal(tagText(['strike', 'luck']), '#타격 #행운');
  assert.equal(tagLabel('unknown_tag'), 'unknown_tag');
  assert.equal(tagText(undefined), '');
});

test('requireText: 이벤트 조건 문구', () => {
  assert.match(requireText({ var: 'gold', op: '>=', value: 20 }, content, () => 12), /별빛 조각 20 이상 필요\(지금 12\)/);
  assert.match(requireText({ var: 'hasRelic:REL_lucky_antenna', op: '==', value: 0 }, content), /이미/);
  assert.match(requireText({ all: [{ var: 'gold', op: '>=', value: 5 }, { var: 'pairs', op: '>=', value: 1 }] }, content), /·/);
});

test('summarizeEvents', () => {
  const out = summarizeEvents([{ t: 'gold', delta: -30, gold: 10 }, { t: 'hp', delta: 5, hp: 10, maxHp: 80 }, { t: 'coinAdded', inst: 'k1', id: 'BAS_jab' }], content);
  assert.deepEqual(out.map((e) => e.tone), ['bad', 'good', 'good']);
});

test('pending → pick 사양 / choose 변환', () => {
  const up = pickSpecFor({ kind: 'upgradeFace', options: [{ inst: 'k1', face: 'H' }, { inst: 'k1', face: 'T' }, { inst: 'k2', face: 'H' }] });
  assert.equal(up.mode, 'face');
  assert.deepEqual(up.entries, [{ inst: 'k1', faces: ['H', 'T'] }, { inst: 'k2', faces: ['H'] }]);
  assert.equal(pickSpecFor({ kind: 'merge', options: [{ id: 'BAS_jab', insts: ['k1', 'k2'] }] }).mode, 'merge');
  assert.equal(pickSpecFor({ kind: 'coinChoice', coins: [] }), null);
  assert.deepEqual(chooseFromPick({ kind: 'merge' }, { a: 'k1', b: 'k2' }), { type: 'choose', a: 'k1', b: 'k2' });
  assert.deepEqual(chooseFromPick({ kind: 'upgradeFace' }, { inst: 'k1', face: 'T' }), { type: 'choose', inst: 'k1', face: 'T' });
  assert.deepEqual(chooseFromPick({ kind: 'removeCoin' }, { inst: 'k3' }), { type: 'choose', inst: 'k3' });
  assert.equal(chooseFromPick({ kind: 'removeCoin' }, null), null);
});

// ── 휴식 합성 소프트락 회귀: 남는 코인은 a/b 인자 순서가 아니라 주머니 앞 순서 코인(coinMerged.inst) ──
import { mergedKeepInst } from '../../src/client/runscreens/model.js';
test('mergedKeepInst: coinMerged 이벤트의 inst 를 우선(a 가 제거되는 쪽이어도 null 이 되지 않는다)', () => {
  const cards = [{ inst: 3 }, { inst: 9 }];
  // a=9(뒤 순서·제거됨), b=3(앞 순서·남음) 으로 호출해도 남은 3 이 나와야 한다
  assert.equal(mergedKeepInst([{ t: 'coinMerged', inst: 3, removed: 9 }], cards, 9, 3), 3);
  // 이벤트가 없으면 주머니에 남아 있는 쪽
  assert.equal(mergedKeepInst([], cards, 9, 3), 9);
  assert.equal(mergedKeepInst([], [{ inst: 3 }], 9, 3), 3);
  assert.equal(mergedKeepInst([], [], 9, 3), null);
});
