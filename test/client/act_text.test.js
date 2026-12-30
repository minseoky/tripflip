// FX46: 막 전환 문구(막 소개·하우스 쪽지)가 실제로 만난 보스만 말한다 — 보스 조합별 선택·폴백·데이터 가드·엔진 기록.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealRaw } from '../helpers/index.js';
import * as V from '../../src/shared/v2/index.js';
import { contentV2 } from '../helpers/c1_v2.js';
import { actNote, actIntroLines } from '../../src/client/story.js';

const raw = loadRealRaw();
const flavor = raw.flavor;
const acts = raw.acts.acts;
const bossesAll = raw.bosses.bosses;
const partyMembers = new Set(bossesAll.flatMap((b) => b.party ?? []));
const mapBosses = (n) => acts.find((a) => a.id === `ACT_${n}`).bosses; // 그 막의 보스 후보(맵 생성이 무작위로 하나 고른다)
const nameOf = (id) => bossesAll.find((b) => b.id === id).name;

// 보스 이름 사전: id → 문구에서 보스를 가리키는 말들(하우스는 서명·세계관 이름이라 4막 보스에만 연결)
const ALIASES = {
  BOSS_slime_croupier: ['크루피에'],
  BOSS_moon_moth: ['달나방'],
  BOSS_mirage_twins: ['신기루 쌍둥이', '쌍둥이'],
  BOSS_sand_dealer: ['모래시계'],
  BOSS_bishop_404: ['주교'],
  BOSS_choir_static: ['성가대'],
};
const mentioned = (text) => Object.entries(ALIASES).filter(([, al]) => al.some((w) => text.includes(w))).map(([id]) => id);

test('막 보스 후보: acts.json 의 보스 ID 가 사전에 모두 있다', () => {
  for (const n of [1, 2, 3]) for (const id of mapBosses(n)) assert.ok(ALIASES[id], id);
  assert.deepEqual(mapBosses(4), ['BOSS_the_house']);
});

test('보스별 키 누락 0: 1~3막 보스마다 막 소개 한 줄·다음 막 쪽지, 하우스는 4막 소개', () => {
  for (const n of [1, 2, 3, 4]) {
    for (const id of mapBosses(n)) {
      assert.ok(flavor.actIntro[`ACT_${n}`].byBoss[id], `actIntro.ACT_${n}.byBoss.${id}`);
      if (n < 4) assert.ok(flavor.actBridge.byPrevBoss[id], `actBridge.byPrevBoss.${id}`);
    }
  }
});

test('조합 전수: 1→2막(2×2)·2→3막(2×2)·3→4막(2)에서 다른 막 보스 이름이 나오지 않는다', () => {
  for (let n = 1; n <= 3; n += 1) {
    const next = n + 1;
    for (const prev of mapBosses(n)) {
      for (const cur of mapBosses(next)) {
        const note = actNote(flavor, `ACT_${next}`, prev);
        const intro = actIntroLines(flavor, `ACT_${next}`, { bossId: cur });
        assert.ok(note && intro.lines.length >= 2 && (next === 4 || intro.bossLine), `${prev}→${cur}`);
        for (const id of mentioned(note)) assert.ok(id === prev, `쪽지 ${prev}→${cur} 에 ${nameOf(id)}: ${note}`);
        for (const id of mentioned([...intro.lines, intro.bossLine].join(' '))) assert.ok(id === cur, `소개 ${prev}→${cur} 에 ${nameOf(id)}`);
        if (next < 4) assert.ok(mentioned(intro.bossLine).includes(cur), `소개 한 줄이 ${cur} 를 말하지 않는다: ${intro.bossLine}`);
      }
    }
  }
});

test('쪽지가 보스를 말하면 그 보스는 정확히 직전 보스다(직전 막 보스가 같은 막의 다른 후보 이름을 부르지 않음)', () => {
  for (const [id, note] of Object.entries(flavor.actBridge.byPrevBoss)) {
    for (const other of mentioned(note)) assert.equal(other, id, `${id}: ${note}`);
  }
});

test('폴백: 옛 세이브(직전 보스 없음)·모르는 ID 는 막 공통 문구, 공통 문구엔 보스 이름이 없다', () => {
  for (const a of ['ACT_2', 'ACT_3', 'ACT_4']) {
    for (const prev of [undefined, null, 'BOSS_unknown']) assert.equal(actNote(flavor, a, prev), flavor.actBridge[a]);
    assert.match(actNote(flavor, a), /하우스”?$/);
    assert.deepEqual(mentioned(flavor.actBridge[a]), [], a);
  }
  assert.equal(actNote(flavor, 'ACT_1', 'BOSS_slime_croupier'), '');
  assert.equal(actNote(null, 'ACT_2', 'BOSS_slime_croupier'), '');
  for (const a of ['ACT_1', 'ACT_2', 'ACT_3', 'ACT_4']) {
    for (const bossId of [undefined, null, 'BOSS_unknown']) {
      const r = actIntroLines(flavor, a, { bossId });
      assert.equal(r.bossLine, '');
      assert.ok(r.lines.length >= (a === 'ACT_1' ? 1 : 2), a); // ACT_1 은 SLOP4 로 인트로와 겹치는 첫 줄을 뺐다
    }
    assert.deepEqual(mentioned(actIntroLines(flavor, a).lines.join(' ')), [], a);
  }
  assert.deepEqual(actIntroLines(null, 'ACT_2', {}), { lines: [], bossLine: '' });
});

test('데이터 가드: actIntro·actBridge 에서 보스 이름은 byBoss/byPrevBoss 아래에서만 나온다(숫자 "세 개" 도 금지)', () => {
  const stray = [];
  const walk = (o, path) => {
    if (typeof o === 'string') { if (mentioned(o).length && !/\.(byBoss|byPrevBoss)\./.test(path)) stray.push(`${path}: ${o}`); return; }
    if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${path}[${i}]`));
    else if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => walk(v, `${path}.${k}`));
  };
  walk(flavor.actIntro, 'actIntro');
  walk(flavor.actBridge, 'actBridge');
  assert.deepEqual(stray, []);
  assert.ok(!JSON.stringify(flavor.actIntro).includes('세 개'));
});

test('byBoss·byPrevBoss 는 실존 보스 ID 와 막만 가리키고, 문장은 35자 이하다', () => {
  const ids = new Set(bossesAll.filter((b) => !partyMembers.has(b.id)).map((b) => b.id));
  const sentences = (s) => s.replace(/[“”]/g, '').split(/(?<=[.?!])\s+/);
  for (const [a, it] of Object.entries(flavor.actIntro)) {
    for (const [id, line] of Object.entries(it.byBoss || {})) {
      assert.ok(ids.has(id), id);
      assert.equal(`ACT_${bossesAll.find((b) => b.id === id).act}`, a, `${a}.${id}`);
      for (const s of sentences(line)) assert.ok(s.length <= 35, s);
    }
  }
  for (const [id, note] of Object.entries(flavor.actBridge.byPrevBoss)) {
    assert.ok(ids.has(id), id);
    assert.match(note, /하우스”$/);
  }
});

test('엔진: 보스 보상 proceed 가 run.lastBossId 에 막의 실제 보스를 남기고, 새 런엔 없다(v2)', () => {
  const C = contentV2();
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { run } = V.createRun(C, { seed, speciesId: 'SP_glim', dose: 0 });
    assert.equal('lastBossId' in run, false);
    const r = structuredClone(run);
    r.screen = 'reward';
    r.reward = { kind: 'boss' };
    const res = V.dispatchRun(C, r, { type: 'proceed' });
    assert.equal(res.run.act, 2);
    assert.equal(res.run.lastBossId, run.map.bossId);
    assert.ok(mapBosses(1).includes(res.run.lastBossId));
    assert.notEqual(res.run.map.bossId, undefined);
    JSON.parse(JSON.stringify(res.run)); // 세이브 직렬화 가능
  }
});
