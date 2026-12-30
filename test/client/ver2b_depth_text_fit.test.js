// VER2b: 종족 선택 도전 모드의 Trip Depth 설명이 6종족 × 깊이 1~10 모두 캔버스 바닥(≤358) 안에 든다
// (out/ver2b/1280x720/meta/species_pick1_challenge_dmax.png — 무그 + 깊이 10 「과다 복용」 3줄째가 바닥 360 에 닿음).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layoutKeywordText } from '../../src/client/keywords/draw.js';
import { relicExtra, depthTextY, DEPTH_TEXT_W } from '../../src/client/scenes/speciesselect.js';

const acts = JSON.parse(readFileSync('data/v2/acts.json', 'utf8'));
const species = JSON.parse(readFileSync('data/v2/species.json', 'utf8'));
const relics = JSON.parse(readFileSync('data/v2/relics.json', 'utf8'));

test('깊이 설명 바닥 ≤ 358, 모드 버튼 줄(278+sh+14) 아래에서 시작', () => {
  const list = species.species || species;
  const all = relics.relics || relics;
  for (const s of list) {
    const sh = 24 + relicExtra(all.find((r) => r.id === s.relic));
    for (const d of acts.doses) {
      const text = `${d.name} — ${d.text}`;
      const n = layoutKeywordText(text, DEPTH_TEXT_W, 'sm').lines.length;
      const y = depthTextY(text, sh);
      assert.ok(y + n * 10 <= 358, `${s.id} 깊이 ${d.dose}: ${y}+${n}줄`);
      assert.ok(y >= 278 + sh + 14, `${s.id} 깊이 ${d.dose}: 모드 버튼과 겹침 y=${y}`);
    }
  }
});

test('짧은 설명은 기존 자리(296+sh) 그대로', () => {
  assert.equal(depthTextY('한 알 — 적 체력 +10%.', 24), 320);
});
