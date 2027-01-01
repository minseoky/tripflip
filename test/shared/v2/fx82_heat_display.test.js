// FX82: 오르는 열기는 전부 🔥n — 면 접두 = 면 열기 + 무조건 즉시 heat op 합, "열기 +n" 낱말 0, 조건 안은 그 자리에서 🔥n.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyTuning } from '../../../src/shared/v2/tuning.js';
import { displayHeatFor, heatDisplayText } from '../../../src/shared/v2/heatdisplay.js';
import { faceTextPlain, jackpotLine } from '../../../src/shared/v2/migrate.js';
import { loadRawV2 as loadBase } from '../../helpers/c1_v2.js';

const loadRaw = () => ({ ...loadBase(), tuning: JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8')) });
const WORD = /열기 \+\d/u;
const facesOf = (content) => {
  const out = [];
  for (const c of content.coins.coins) for (const [g, faces] of [['base', c.faces], ['up', c.up || {}]]) for (const k of ['H', 'T']) if (faces[k]) out.push({ id: c.id, g, k, f: faces[k], c });
  return out;
};

describe('FX82 displayHeatFor', () => {
  test('면 열기 + 무조건 양수 즉시 heat op 합', () => {
    assert.equal(displayHeatFor({ heat: 2, instant: [{ op: 'heat', n: 4 }] }), 6);
    assert.equal(displayHeatFor({ heat: 0, instant: [{ op: 'heat', n: 2 }, { op: 'draw', n: 1 }] }), 2);
    assert.equal(displayHeatFor({ heat: 1, instant: [{ op: 'heat', n: 1 }, { op: 'heat', n: 2 }] }), 4);
    assert.equal(displayHeatFor({ heat: 0 }), 0);
    assert.equal(displayHeatFor(null), 0);
  });
  test('조건 안·비례·payout·음수·적 대상은 합치지 않는다', () => {
    assert.equal(displayHeatFor({ heat: 0, instant: [{ op: 'if', cond: { var: 'heat', op: '>=', value: 6 }, then: [{ op: 'cool', n: 3 }], else: [{ op: 'heat', n: 2 }] }] }), 0);
    assert.equal(displayHeatFor({ heat: 1, instant: [{ op: 'heat', n: 2, scale: { by: 'coins' } }] }), 1);
    assert.equal(displayHeatFor({ heat: 0, payout: [{ op: 'heat', n: 2 }] }), 0);
    assert.equal(displayHeatFor({ heat: 0, instant: [{ op: 'heat', n: -1 }] }), 0);
    assert.equal(displayHeatFor({ heat: 0, instant: [{ op: 'heat', n: 2, target: 'enemy' }] }), 0);
  });
  test('heatDisplayText: 접두 교체·낱말 토막 삭제·조건 안 🔥n·멱등', () => {
    assert.equal(heatDisplayText('🔥2 열기 +4', 6), '🔥6');
    assert.equal(heatDisplayText('열기 +1 · 뽑기 1', 1), '🔥1 뽑기 1');
    assert.equal(heatDisplayText('🔥1 열기 +2 · 방어 5', 3), '🔥3 방어 5');
    assert.equal(heatDisplayText('열기 6 이상이면 식히기 3 혹은 열기 +2', 0), '열기 6 이상이면 식히기 3 혹은 🔥2');
    assert.equal(heatDisplayText('피해 4+열기×3(소진)', 0), '피해 4+열기×3(소진)');
    const once = heatDisplayText('🔥2 열기 +5', 7);
    assert.equal(heatDisplayText(once, 7), once);
  });
});

describe('FX82 전 면 표기', () => {
  test('모든 면(기본+강화): 🔥N == 표시 열기, "열기 +n" 낱말 0', async () => {
    const content = applyTuning(await loadRaw());
    const bad = [];
    for (const { id, g, k, f } of facesOf(content)) {
      const m = /^🔥(\d+)(?: |$)/u.exec(f.text || '');
      if ((m ? +m[1] : 0) !== displayHeatFor(f) || WORD.test(f.text || '')) bad.push(`${id}/${g}.${k} "${f.text}"`);
    }
    assert.deepEqual(bad, []);
  });
  test('엔진 faceText 문구 == 데이터 text(튜닝 반영 후 전 면)', async () => {
    const content = applyTuning(await loadRaw());
    const bad = [];
    for (const { id, g, k, f } of facesOf(content)) {
      if (!(f.instant || f.payout)) continue;
      const t = faceTextPlain(f, { curse: null });
      if (WORD.test(t)) bad.push(`${id}/${g}.${k} engine "${t}"`);
    }
    assert.deepEqual(bad, []);
  });
  test('과복용 = 🔥6/🔥7(앞), 🔥2/🔥3(뒤)', async () => {
    const c = applyTuning(await loadRaw()).coins.coins.find((x) => x.id === 'RAR_overdose');
    assert.equal(c.faces.H.text, '🔥6');
    assert.equal(c.up.H.text, '🔥7');
    assert.equal(c.faces.T.text, '🔥2');
    assert.equal(c.up.T.text, '🔥3');
  });
  test('조건 안의 열기 상승은 그 자리에서 🔥n(접두 없음)', async () => {
    const c = applyTuning(await loadRaw()).coins.coins.find((x) => x.id === 'UNC_thermostat');
    assert.equal(c.faces.H.text, '열기 6 이상이면 식히기 3 혹은 🔥2');
    assert.equal(c.up.H.text, '열기 6 이상이면 식히기 4 혹은 🔥3');
    assert.equal(faceTextPlain(c.faces.H), c.faces.H.text);
  });
  test('면 열기 + op 합산 예: 성냥갑·껍질 방패·버섯 방울', async () => {
    const coins = applyTuning(await loadRaw()).coins.coins;
    const by = (id) => coins.find((x) => x.id === id);
    assert.equal(by('MOG_cap_shield').faces.T.text.startsWith('🔥'), true);
    for (const id of ['COM_match_box', 'MOG_puffball', 'MOG_cap_shield', 'UNC_kiln', 'MOG_slow_burn', 'MOG_compost', 'MOG_coal_bed']) {
      for (const { f } of facesOf({ coins: { coins: [by(id)] } })) assert.doesNotMatch(f.text, WORD, id);
    }
  });
  test('잭팟 줄에도 낱말 "열기 +n" 없음', async () => {
    const content = applyTuning(await loadRaw());
    for (const c of content.coins.coins) assert.doesNotMatch(jackpotLine(c) || '', WORD, c.id);
  });
});
