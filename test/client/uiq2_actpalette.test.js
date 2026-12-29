// UIQ2: 막별 팔레트 데이터·getter·에셋 정합. data/v2/act_palette.json ↔ gfx/actpalette_data.js 동기화, trip32 범위, 알파 상한, 참조 에셋 실존.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACT_PALETTE, actPalette, bgIdFor, baseBgFor, mapBgFor, frameFor, frameColors, metaPalette, skyTint, horizonTint, elitePalette, bossPhaseTint, bossPattern, kindKey,
} from '../../src/client/gfx/actpalette.js';
import { ambienceFor, MAX_ALPHA } from '../../src/client/battle/v2/ambience.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const json = JSON.parse(fs.readFileSync(path.join(root, 'data/v2/act_palette.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data/assets_manifest.json'), 'utf8'));
const manifestIds = new Set(manifest.assets.map((a) => a.id));
const isIdx = (n) => Number.isInteger(n) && n >= 0 && n <= 31;

describe('act_palette 데이터', () => {
  test('JSON 과 생성된 JS 복사본이 같다(다르면 node tools/uiq2_gen_palette.mjs)', () => {
    assert.deepEqual(ACT_PALETTE, json);
  });
  test('모든 색은 trip32 인덱스(0~31), 틴트 알파는 MAX_ALPHA 이하', () => {
    for (const [id, a] of Object.entries(json.acts)) {
      for (const k of ['primary', 'secondary', 'bgRamp']) for (const n of a[k]) assert.ok(isIdx(n), `${id}.${k}`);
      assert.ok(isIdx(a.accent));
      for (const [c, al] of [...a.sky, ...a.horizon, a.elite.sky, ...a.bossPhase]) { assert.ok(isIdx(c), `${id} tint`); assert.ok(al > 0 && al <= MAX_ALPHA + 1e-9, `${id} alpha ${al}`); }
      for (const k of ['horizon', 'glow', 'strip']) if (k !== 'horizon') assert.ok(isIdx(a.elite[k]));
      assert.ok(isIdx(a.elite.horizon) && isIdx(a.bossPattern.color));
      for (const fc of Object.values(a.frameColors)) { assert.equal(fc.length, 2); fc.forEach((n) => assert.ok(isIdx(n))); }
      assert.equal(a.sky.length, 4);
      assert.equal(a.horizon.length, 4);
      assert.equal(a.bossPhase.length, 4);
    }
  });
  test('참조하는 배경·프레임 에셋이 매니페스트와 파일에 있다', () => {
    const ids = [];
    for (const a of Object.values(json.acts)) {
      for (const b of Object.values(a.bg)) ids.push(`${b}_far`);
      ids.push(`${a.map}_far`);
      for (const f of Object.values(a.frame)) ids.push(f);
    }
    ids.push(`${json.meta.hub.bg}_far`, `${json.meta.hub.rest}_far`, json.meta.hub.frame);
    for (const id of new Set(ids)) {
      assert.ok(manifestIds.has(id), `매니페스트에 ${id} 없음`);
      const f = manifest.assets.find((x) => x.id === id).file;
      assert.ok(fs.existsSync(path.join(root, f)), `${f} 파일 없음`);
    }
  });
  test('막마다 일반 프레임·지도 배경·하늘 틴트 4단계가 서로 다르다(1막 프레임은 기본 패널)', () => {
    const frames = [1, 2, 3, 4].map((a) => frameFor(a, 'normal'));
    assert.equal(frames[0], 'ui_frame_panel');
    assert.ok(new Set(frames.slice(1)).size >= 2, '2~4막 일반 프레임이 모두 같다');
    assert.equal(new Set([1, 2, 3, 4].map(mapBgFor)).size, 4);
    assert.equal(new Set([1, 2, 3, 4].map((a) => JSON.stringify(actPalette(a).sky))).size, 4);
  });
  test('보스 변형 배경 id 는 막마다 있고 기본 배경과 다르다, 정예는 기본 배경 그대로', () => {
    for (const a of [1, 2, 3, 4]) {
      assert.notEqual(bgIdFor(a, 'boss'), baseBgFor(a));
      assert.equal(bgIdFor(a, 'elite'), baseBgFor(a));
      assert.equal(bgIdFor(a, 'combat'), baseBgFor(a));
      assert.notEqual(frameFor(a, 'boss'), undefined);
    }
  });
});

describe('getter', () => {
  test('알 수 없는 막·종류는 1막·일반으로 접힌다', () => {
    assert.equal(actPalette(0).name, actPalette(1).name);
    assert.equal(actPalette(99).name, actPalette(4).name);
    assert.equal(actPalette('x').name, actPalette(1).name);
    assert.equal(kindKey('combat'), 'normal');
    assert.equal(kindKey('boss'), 'boss');
    assert.deepEqual(frameColors(2, 'elite'), json.acts['2'].frameColors.elite);
  });
  test('층 단계·보스 단계 인덱스는 범위 안으로 접힌다', () => {
    assert.deepEqual(skyTint(1, -3), json.acts['1'].sky[0]);
    assert.deepEqual(skyTint(1, 99), json.acts['1'].sky[3]);
    assert.deepEqual(horizonTint(2, 2), json.acts['2'].horizon[2]);
    assert.deepEqual(bossPhaseTint(3, 9), json.acts['3'].bossPhase[3]);
    assert.equal(bossPattern(1).kind, 'spores');
    assert.equal(elitePalette(1).sky[0], 22);
    assert.equal(metaPalette('hub').frame, 'ui_frame_act_mauve');
  });
  test('보스 단계 틴트는 단계마다 (색, 알파) 가 달라진다', () => {
    for (const a of [1, 2, 3, 4]) assert.equal(new Set([0, 1, 2, 3].map((p) => bossPhaseTint(a, p).join(','))).size, 4, `act ${a}`);
  });
});

describe('ambience 연동', () => {
  test('막별 기술자: bg·baseBg·frame·rim 이 팔레트에서 나온다', () => {
    for (const act of [1, 2, 3, 4]) {
      const n = ambienceFor({ act, row: 2, rows: 10 });
      const b = ambienceFor({ act, row: 10, rows: 10, kind: 'boss', phase: 2 });
      const e = ambienceFor({ act, row: 4, rows: 10, kind: 'elite' });
      assert.equal(n.bg, baseBgFor(act));
      assert.equal(b.bg, bgIdFor(act, 'boss'));
      assert.equal(b.baseBg, baseBgFor(act));
      assert.deepEqual(n.rim, frameColors(act, 'normal'));
      assert.equal(b.rim[1], bossPhaseTint(act, 2)[0], '보스 안쪽 테두리선 = 단계 색');
      assert.deepEqual(e.rim, frameColors(act, 'elite'));
      assert.equal(e.vignette.strip, elitePalette(act).strip);
      assert.equal(b.patternColor, bossPattern(act).color);
    }
  });
});
