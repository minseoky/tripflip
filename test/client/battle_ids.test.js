// K2 전투 화면 소스가 쓰는 SFX·에셋 ID 가 실제로 존재하는지(오타 방지): constants.SFX_NAMES · data/assets_manifest.json 과 대조한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { SFX_NAMES, BGM_IDS } from '../../src/shared/constants.js';
import { STATUS_INFO } from '../../src/client/battle/model.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const manifest = JSON.parse(readFileSync(join(ROOT, 'data/assets_manifest.json'), 'utf8'));
const assetIds = new Set(manifest.assets.map((a) => a.id));
const files = [
  ...readdirSync(join(ROOT, 'src/client/battle')).filter((f) => f.endsWith('.js')).map((f) => join('src/client/battle', f)),
  'src/client/scenes/battle.js',
];
const src = files.map((f) => ({ f, s: readFileSync(join(ROOT, f), 'utf8') }));

test('소스에 나오는 sfx_* 문자열은 모두 SFX_NAMES 에 있다', () => {
  const names = new Set(SFX_NAMES);
  const bad = [];
  for (const { f, s } of src) for (const m of s.matchAll(/'(sfx_[a-z0-9_]+)'/g)) if (!names.has(m[1])) bad.push(`${f}: ${m[1]}`);
  assert.deepEqual(bad, []);
});

test('소스에 나오는 bgm_* 문자열은 BGM_IDS 에 있다', () => {
  const ids = new Set(BGM_IDS);
  const bad = [];
  for (const { f, s } of src) for (const m of s.matchAll(/'(bgm_[a-z0-9_]+)'/g)) if (!ids.has(m[1])) bad.push(`${f}: ${m[1]}`);
  assert.deepEqual(bad, []);
});

test('소스에 나오는 fx_/icon_/ui_/coin_/bg_ 에셋 ID 는 매니페스트에 있다(템플릿 제외)', () => {
  const bad = [];
  for (const { f, s } of src) {
    for (const m of s.matchAll(/'((?:fx|icon|ui|coin|bg)_[a-z0-9_]+)'/g)) {
      const id = m[1];
      if (/^bg_act$|^bg_final$/.test(id)) continue; // 레이어 접두 ID
      if (!assetIds.has(id) && ![...assetIds].some((a) => a.startsWith(`${id}_`))) bad.push(`${f}: ${id}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('상태 아이콘 icon_status_<key> 는 모든 상태 키에 대해 매니페스트에 있다', () => {
  const missing = Object.keys(STATUS_INFO).filter((k) => !assetIds.has(`icon_status_${k}`));
  assert.deepEqual(missing, []);
});

test('의도 아이콘 후보(model.intentIcons 가 고를 수 있는 것)는 모두 매니페스트에 있다', () => {
  const cand = ['attack', 'attack_heavy', 'defend', 'buff', 'debuff', 'vibe', 'summon', 'unknown', 'stun', 'luck_down', 'jinx', 'hex', 'glitch', 'tilt'];
  const missing = cand.filter((c) => !assetIds.has(`icon_intent_${c}`));
  assert.deepEqual(missing, []);
});
