// CHAR2: 스토리 기본 캐릭터 = 글림. 기본 종족은 데이터 순서가 아니라 명시 상수이고, 잠금은 없다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_SPECIES, SPECIES_IDS } from '../../src/shared/constants.js';
import { createSave } from '../../src/shared/save.js';
import { defaultSpeciesIndex } from '../../src/client/scenes/speciesselect.js';
import { pickFavoriteSpecies } from '../../src/client/scenes/hub.js';
import { contentV2 } from '../helpers/c1_v2.js';

const list = () => contentV2().listSpecies();

test('DEFAULT_SPECIES = SP_glim, 종족 목록 첫 카드도 글림(카드 순서 유지)', () => {
  assert.equal(DEFAULT_SPECIES, 'SP_glim');
  assert.ok(SPECIES_IDS.includes(DEFAULT_SPECIES));
  assert.equal(list()[0].id, DEFAULT_SPECIES);
});

test('defaultSpeciesIndex: 데이터 순서를 바꿔도 글림을 가리킨다', () => {
  const l = list();
  assert.equal(l[defaultSpeciesIndex(l)].id, 'SP_glim');
  const rev = [...l].reverse();
  assert.equal(rev[defaultSpeciesIndex(rev)].id, 'SP_glim');
  const rot = [...l.slice(2), ...l.slice(0, 2)];
  assert.equal(rot[defaultSpeciesIndex(rot)].id, 'SP_glim');
  assert.equal(defaultSpeciesIndex([]), 0);
  assert.equal(defaultSpeciesIndex(l.filter((s) => s.id !== 'SP_glim')), 0, '글림이 없으면 첫 카드');
});

test('잠금 없음: 새 세이브에서 글림 외 종족도 즉시 열려 있다(첫 런 글림 고정 아님)', () => {
  const s = createSave({ nick: 'tester', now: 1 });
  for (const id of ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi']) assert.ok(s.unlocks.species.includes(id), id);
});

test('허브 무대: 새 세이브·승리 0/3회·목록 순서를 바꿔도 기본은 글림', () => {
  const l = list();
  const save = createSave({ nick: 't', now: 1 });
  assert.equal(pickFavoriteSpecies(save, l).id, 'SP_glim');
  assert.equal(pickFavoriteSpecies(save, [...l].reverse()).id, 'SP_glim');
  for (const wins of [0, 3]) {
    const sv = createSave({ nick: 't', now: 1 });
    sv.story.clears.major = wins;
    assert.equal(pickFavoriteSpecies(sv, [...l].reverse()).id, 'SP_glim', `승리 ${wins}`);
  }
  // 다른 종족을 더 많이 한 사람은 그 종족(잠금이 아니라 '기본'일 뿐)
  const sv = createSave({ nick: 't', now: 1 });
  sv.records.SP_moog = { x: { runs: 5, wins: 1 } };
  assert.equal(pickFavoriteSpecies(sv, l).id, 'SP_moog');
});

test('옛 인트로 문구(버섯 갓 바닥·발판)가 data 어디에도 남지 않고 새 문구가 들어갔다', () => {
  const OLD = ['발밑은 카펫이다', '발판은 밟지 마'];
  const dir = new URL('../../data/', import.meta.url);
  const files = ['flavor.json', 'text_diet.json', 'text_diet_new_TXT1b1_events.json', 'text_diet_new_TXT1b2_coins_relics.json', 'text_diet_new_TXT1b3_world.json', 'text_diet_new_TXT1b4_code_strings.json'];
  for (const f of files) {
    const t = readFileSync(new URL(f, dir), 'utf8');
    for (const o of OLD) assert.ok(!t.includes(o), `${f} 에 옛 문구 "${o}"`);
  }
  const flavor = JSON.parse(readFileSync(new URL('flavor.json', dir), 'utf8'));
  const sc = flavor.intro.scenes;
  assert.equal(sc[1].lines[1], '다 녹은 뒤에 눈을 떴다. 발밑은 버섯 갓이다. 거울이 없어서 얼굴은 나중에 알았다.');
  assert.equal(sc[2].lines[0], '“녹아서 온 손님은 네가 처음이 아니야. 번호표는 밟지 마, 미끄러워.”');
  assert.equal(sc[2].who, '문어 딜러');
});
