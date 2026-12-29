// FX45: job_spec.json(직업 코인 정본 사본) ↔ coins.json 불일치 0 — FX33 이 면 문구를 일괄 재생성한 뒤에도 두 파일이 같다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rd = (p) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8'));
const coinsRaw = rd('data/v2/coins.json');
const COINS = new Map((Array.isArray(coinsRaw) ? coinsRaw : coinsRaw.coins).map((c) => [c.id, c]));
const SPEC = rd('data/v2/job_spec.json');

test('job_spec.coins 의 모든 코인이 coins.json 에 있고 이름·희귀도·종족이 같다(그 반대도)', () => {
  assert.deepEqual([...Object.keys(SPEC.coins)].sort(), [...COINS.keys()].sort());
  const bad = [];
  for (const [id, m] of Object.entries(SPEC.coins)) {
    const c = COINS.get(id);
    if (c.name !== m.name || c.rarity !== m.rarity || (c.species ?? null) !== (m.species ?? null)) bad.push(`${id}: ${c.name}/${c.rarity}/${c.species} ≠ ${m.name}/${m.rarity}/${m.species}`);
    if (!!c.job !== !!m.job || (c.jobClass ?? null) !== (m.jobClass ?? null)) bad.push(`${id}: job ${c.job}/${c.jobClass} ≠ ${m.job}/${m.jobClass}`);
  }
  assert.deepEqual(bad, []);
});

test('job_spec.newCoins(신규 직업 코인 9종)의 확률·면 효과·문구가 coins.json 과 글자까지 같다', () => {
  assert.ok(SPEC.newCoins.length >= 9);
  const bad = [];
  for (const n of SPEC.newCoins) {
    const c = COINS.get(n.id);
    if (!c) { bad.push(`${n.id}: coins.json 에 없음`); continue; }
    for (const k of ['name', 'rarity', 'species', 'heads', 'jackpot']) if (JSON.stringify(c[k]) !== JSON.stringify(n[k])) bad.push(`${n.id}.${k}: ${JSON.stringify(c[k])} ≠ ${JSON.stringify(n[k])}`);
    for (const f of ['H', 'T']) {
      if (JSON.stringify(c.faces[f]) !== JSON.stringify(n.faces[f])) bad.push(`${n.id}.faces.${f}: ${c.faces[f].text} ≠ ${n.faces[f].text}`);
      if (n.up && JSON.stringify(c.up && c.up[f]) !== JSON.stringify(n.up[f])) bad.push(`${n.id}.up.${f}: ${c.up && c.up[f] && c.up[f].text} ≠ ${n.up[f] && n.up[f].text}`);
    }
  }
  assert.deepEqual(bad, []);
});
