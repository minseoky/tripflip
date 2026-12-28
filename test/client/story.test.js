// FX4 서사 컷: 인트로·엔딩·사망 카드·보스 대사·막 쪽지·허브 팁(순수 모듈 src/client/story.js) + 대사 데이터 계약.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealRaw } from '../helpers/index.js';
import { CONCEPTS } from '../../src/client/explain/concepts.js';
import { createSave, setSettings } from '../../src/shared/save.js';
import {
  CUT_INTRO, CUT_END, bossKey, seenCut, seenCutPatch, introScenes, endingBeats, bossRep, bossIntro, bossLine, deathCard, actNote, hubTip, wrapWords,
} from '../../src/client/story.js';

const raw = loadRealRaw();
const flavor = raw.flavor;
const bosses = raw.bosses.bosses;
const manifest = new Set(raw.assets_manifest ? raw.assets_manifest.assets.map((a) => a.id) : []);
const partyMembers = new Set(bosses.flatMap((b) => b.party ?? []));
const reps = bosses.filter((b) => !partyMembers.has(b.id));
const SPECIES = raw.species.species.map((s) => s.id);
const BANNED = /당신|골드|payout|\bHP\b/;

const allStrings = (v, out = []) => {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => allStrings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => allStrings(x, out));
  return out;
};

test('보스 대표 7종: lines.scene·intro·death·win 이 있고 한 줄 길이를 지킨다', () => {
  assert.equal(reps.length, 7);
  for (const b of reps) {
    for (const k of ['scene', 'intro', 'death', 'win']) {
      assert.equal(typeof b.lines[k], 'string', `${b.id}.lines.${k}`);
      assert.ok(b.lines[k].length >= 6 && b.lines[k].length <= 80, `${b.id}.lines.${k} 길이 ${b.lines[k].length}`);
    }
    for (const k of Object.keys(b.lines)) assert.ok(['scene', 'intro', 'phase2', 'phase3', 'ally', 'edge', 'death', 'win'].includes(k), `${b.id} 알 수 없는 lines.${k}`);
    assert.ok(b.portrait, `${b.id} portrait`);
    if (manifest.size) assert.ok(manifest.has(b.portrait), `${b.id} portrait 에셋 ${b.portrait}`);
  }
});

test('보스 대사: phased 보스는 페이즈 수만큼, 다개체 보스는 ally 대사가 있다', () => {
  for (const b of reps) {
    if (b.ai && b.ai.type === 'phased') for (let i = 2; i <= b.ai.phases.length; i++) assert.equal(typeof b.lines[`phase${i}`], 'string', `${b.id}.lines.phase${i}`);
    if (b.party) assert.equal(typeof b.lines.ally, 'string', `${b.id}.lines.ally`);
  }
});

test('bossRep/bossIntro/bossLine: 다개체 보스의 개체 ID 로도 대표 대사를 찾고, 일반 적은 null', () => {
  assert.equal(bossRep(bosses, 'BOSS_mirage_twins_l').id, 'BOSS_mirage_twins');
  assert.equal(bossRep(bosses, 'EN_slime_slot'), null);
  const bi = bossIntro(bosses, 'BOSS_slime_croupier');
  assert.equal(bi.name, '슬라임 크루피에');
  assert.equal(bi.portrait, 'portrait_slime_croupier');
  assert.ok(bi.quote && bi.scene);
  assert.equal(bossIntro(bosses, 'EN_slime_slot'), null);
  assert.equal(bossLine(bosses, 'BOSS_the_house', 'phase3').text.startsWith('올인'), true);
  assert.equal(bossLine(bosses, 'BOSS_the_house', 'nope'), null);
  assert.equal(bossLine(null, 'BOSS_the_house', 'death'), null);
});

test('인트로 컷: 3~4장면, 장면마다 1~3줄, 하우스 언급, 에셋 ID 가 매니페스트에 있다', () => {
  const sc = introScenes(flavor);
  assert.ok(sc.length >= 3 && sc.length <= 4, `장면 ${sc.length}`);
  for (const s of sc) {
    assert.ok(s.lines.length >= 1 && s.lines.length <= 3);
    for (const id of [s.bg && `${s.bg}_far`, s.portrait]) if (id && manifest.size) assert.ok(manifest.has(id), id);
  }
  assert.ok(sc.some((s) => s.lines.join(' ').includes('하우스')), '하우스 언급');
  assert.deepEqual(introScenes(null), []);
});

test('엔딩 컷: 하우스 격파 대사 3~5줄 + 종족 한 줄 + (도즈≥1) 후일담, 종족 6종 모두 다르다', () => {
  const seen = new Set();
  for (const sp of SPECIES) {
    const b = endingBeats(flavor, { speciesId: sp, dose: 0 });
    const lines = b.filter((x) => x.kind === 'line');
    assert.ok(lines.length >= 3 && lines.length <= 5, `${sp} 줄 ${lines.length}`);
    const s = b.filter((x) => x.kind === 'species');
    assert.equal(s.length, 1, sp);
    assert.ok(!seen.has(s[0].text), `${sp} 종족 한 줄이 겹침`);
    seen.add(s[0].text);
    assert.equal(b.some((x) => x.kind === 'epilogue'), false);
  }
  assert.equal(endingBeats(flavor, { speciesId: 'SP_glim', dose: 1 }).at(-1).kind, 'epilogue');
  assert.equal(endingBeats(flavor, { speciesId: 'SP_glim', dose: 5 }).at(-1).title, '중독');
  assert.equal(endingBeats(flavor, { speciesId: 'SP_glim', dose: 10 }).at(-1).title, '과다 복용');
});

test('사망 카드: 모든 종족×막×메모 조합에서 두 줄, 보스 메모가 있으면 보스 대사·이름', () => {
  for (const sp of SPECIES) {
    for (let act = 1; act <= 4; act++) {
      for (const seed of [0, 1, 2, 7, 99]) {
        const c = deathCard(flavor, bosses, { speciesId: sp, act, seed }, null);
        assert.equal(c.lines.length, 2, `${sp} ACT_${act}`);
        assert.ok(c.lines.every((l) => l.length > 5));
        assert.equal(c.who, '');
      }
    }
  }
  const b = deathCard(flavor, bosses, { speciesId: 'SP_zizi', act: 2, seed: 3 }, { bossId: 'BOSS_mirage_twins_r', kind: 'boss' });
  assert.equal(b.who, '신기루 쌍둥이');
  assert.equal(b.lines[0], bossRep(bosses, 'BOSS_mirage_twins').lines.win);
  const e = deathCard(flavor, bosses, { speciesId: 'SP_zizi', act: 2, seed: 3 }, { kind: 'elite' });
  assert.ok(flavor.deathLines.byElite.includes(e.lines[0]));
  // 같은 입력 → 같은 출력(결정적)
  assert.deepEqual(deathCard(flavor, bosses, { speciesId: 'SP_null', act: 3, seed: 5 }), deathCard(flavor, bosses, { speciesId: 'SP_null', act: 3, seed: 5 }));
});

// TXT1c(문구 다이어트): 슬롭 문장을 걷어 막당 2종·종족당 1종까지 줄었다 — 막 풀과 종족 풀을 합쳐 후보가 3종 이상이면 한 가지로 굳지 않는다.
test('사망 문구가 한 가지로 굳지 않는다: 막당 2종 이상·종족당 1종 이상(막+종족 후보 3종 이상)', () => {
  for (const a of ['ACT_1', 'ACT_2', 'ACT_3', 'ACT_4']) assert.ok(new Set(flavor.deathLines.byAct[a]).size >= 2, a);
  for (const sp of SPECIES) assert.ok(new Set(flavor.deathLines.bySpecies[sp]).size >= 1, sp);
  for (const a of ['ACT_1', 'ACT_2', 'ACT_3', 'ACT_4']) for (const sp of SPECIES) assert.ok(new Set([...flavor.deathLines.byAct[a], ...flavor.deathLines.bySpecies[sp]]).size >= 3, `${a} ${sp}`);
  assert.equal(Object.keys(flavor.deathLines.byBoss).length, 7);
});

test('막 쪽지: 2~4막에만 있고 하우스 서명이 있다', () => {
  assert.equal(actNote(flavor, 'ACT_1'), '');
  for (const a of ['ACT_2', 'ACT_3', 'ACT_4']) assert.match(actNote(flavor, a), /하우스”?$/);
});

test('허브 팁: 규칙 팁 사이에 세계관 조각이 3번에 1번 섞이고, 같은 슬롯은 같은 팁', () => {
  const picks = Array.from({ length: 30 }, (_, i) => hubTip(flavor, i));
  const lore = picks.filter((t) => flavor.loreTips.includes(t));
  assert.equal(lore.length, 10);
  assert.ok(picks.every((t) => t && (flavor.tips.includes(t) || flavor.loreTips.includes(t))));
  assert.equal(hubTip(flavor, 4), hubTip(flavor, 4));
  assert.equal(hubTip({}, 3), '');
  assert.equal(hubTip({ tips: ['a'] }, 1), 'a');
});

test("'봤음' 기록: 키가 세이브 스키마(영숫자 24자 이하)를 통과하고 seenCut 이 읽는다", () => {
  assert.equal(bossKey('BOSS_slime_croupier'), 'cutBossslimecroupier');
  for (const b of reps) assert.match(bossKey(b.id), /^[A-Za-z][A-Za-z0-9]{0,23}$/, b.id);
  assert.equal(new Set(reps.map((b) => bossKey(b.id))).size, 7);
  let save = createSave({ nick: 't', now: 1 });
  assert.equal(seenCut(save.settings, CUT_INTRO), false);
  for (const k of [CUT_INTRO, CUT_END, ...reps.map((b) => bossKey(b.id))]) save = setSettings(save, seenCutPatch(save.settings, k), 2);
  assert.equal(seenCut(save.settings, CUT_INTRO), true);
  assert.equal(seenCut(save.settings, CUT_END), true);
  assert.equal(Object.keys(save.settings.tutorialSeen).length, 9);
  assert.equal(seenCut(undefined, CUT_INTRO), false);
});

test('tutorialSeen 64키 한도: 해설 개념(런 화면 5 포함) + 그 밖의 화면 해설 3 + 컷 키 9 가 한도 안에 든다', () => {
  assert.ok(CONCEPTS.length + 3 + 2 + reps.length <= 64, `${CONCEPTS.length}+3+${2 + reps.length}`);
});

test('서사 문구에 금지 용어(당신·골드·payout·HP)가 없다', () => {
  const targets = [flavor.intro, flavor.actBridge, flavor.deathLines, flavor.loreTips, flavor.speciesVictory, flavor.ending.victory, ...reps.map((b) => b.lines)];
  for (const s of allStrings(targets)) assert.doesNotMatch(s, BANNED, s);
});

test('wrapWords: 어절 단위로 줄을 나누고(단어 중간 분리 없음) 모든 줄이 폭 안에 든다', async () => {
  const { measureText } = await import('../../src/client/text.js');
  const text = '코인들이 공중에서 멈춘다. 전부, 동시에. 하우스가 제일 싫어하는 면이다.';
  for (const w of [120, 200, 300]) {
    const lines = wrapWords(text, w, 'md');
    assert.equal(lines.join(' '), text);
    for (const l of lines) assert.ok(measureText(l, 'md') <= w, `${w}: ${l}`);
  }
  assert.deepEqual(wrapWords('가나다', 1000), ['가나다']);
  assert.deepEqual(wrapWords('가\n나', 1000), ['가', '나']);
  const long = wrapWords('아주긴단어'.repeat(20), 80, 'md'); // 한 어절이 폭보다 길면 글자 단위 폴백
  assert.ok(long.length > 1);
});
