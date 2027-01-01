// FX78·FX82: 코인·강화 면 문구의 열기 접두(🔥N)는 튜닝 반영 후 표시 열기(면 열기 + 무조건 즉시 heat op 합)와 항상 같다(없으면 0).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { applyTuning } from '../../../src/shared/v2/tuning.js';
import { displayHeatFor } from '../../../src/shared/v2/heatdisplay.js';
import { readFileSync } from 'node:fs';
import { loadRawV2 as loadBase } from '../../helpers/c1_v2.js';

// 실서비스(클라·서버)처럼 data/v2/tuning.json 을 얹는다 — 헬퍼 기본은 튜닝이 없다.
const loadRawV2 = () => ({ ...loadBase(), tuning: JSON.parse(readFileSync(new URL('../../../data/v2/tuning.json', import.meta.url), 'utf8')) });

const heatOf = (t) => { const m = /^🔥(\d+)(?: |$)/.exec(t || ''); return m ? +m[1] : 0; };
const stray = (t) => (t || '').replace(/^🔥\d+(?: |$)/, '').replace(/혹은 🔥\d+/g, '').includes('🔥'); // FX82: 조건 안의 "혹은 🔥n" 은 허용
const mismatches = (content) => {
  const bad = [];
  for (const c of content.coins.coins) {
    for (const [grp, faces] of [['base', c.faces], ['up', c.up || {}]]) {
      for (const k of ['H', 'T']) {
        const f = faces[k];
        if (!f) continue;
        if (displayHeatFor(f) !== heatOf(f.text) || stray(f.text))  // FX82: 접두 = 면 열기 + 무조건 즉시 heat op 합
 bad.push(`${c.id}/${grp}.${k} heat=${f.heat} "${f.text}"`);
      }
    }
  }
  return bad;
};

describe('FX78 열기 표기 일관성', () => {
  test('튜닝 적용 후 모든 면의 🔥N == 표시 열기', async () => {
    const raw = await loadRawV2();
    assert.deepEqual(mismatches(applyTuning(raw)), []);
  });

  test('튜닝 없이도 면 문구가 heat 를 따른다', async () => {
    const raw = structuredClone(await loadRawV2());
    delete raw.tuning;
    assert.deepEqual(mismatches(applyTuning(raw)), []);
  });

  test('faceHeatRule 을 바꿔도 문구가 따라간다', async () => {
    const raw = structuredClone(await loadRawV2());
    raw.tuning = { ...raw.tuning, faceHeatRule: { dmg: [1, 3, 5], blockMin: 2 } };
    assert.deepEqual(mismatches(applyTuning(raw)), []);
  });

  test('멱등 — 다시 적용해도 같다', async () => {
    const once = applyTuning(await loadRawV2());
    assert.deepEqual(applyTuning({ ...once, tuning: undefined }), { ...once, tuning: undefined });
  });

  test('껍질 방패 앞면은 방어 6 → 🔥1', async () => {
    const out = applyTuning(await loadRawV2());
    assert.equal(out.coins.coins.find((c) => c.id === 'BAS_shell').faces.H.text, '🔥1 방어 6');
  });
});
