// ART1 게이트 — 코드·데이터가 참조하는 모든 에셋은 실제 파일이 있어야 한다(의도된 폴백 목록은 예외).
// 폴백(절차 실루엣)이 화면에 보이는 에셋 = 0. 구현: tools/asset_audit.mjs
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { auditAssets, INTENDED_FALLBACK } from '../../tools/asset_audit.mjs';
import { placeholderOps, silhouetteKind } from '../../src/client/assets.js';

const R = auditAssets('.');
const list = (a) => a.map((x) => x.id).join(', ');

describe('ART1 에셋 커버리지', () => {
  test('참조되는데 파일이 없거나 pending 인 에셋(= 폴백 박스로 보일 것)은 0', () => {
    assert.equal(R.fallbackBox.length, 0, `폴백으로 보이는 에셋 ${R.fallbackBox.length}종: ${list(R.fallbackBox)}`);
  });

  test('코드·데이터가 참조하는 ID 는 모두 매니페스트에 있다(ID 오타 0)', () => {
    assert.equal(R.unknownIds.length, 0, R.unknownIds.map((u) => `${u.id}(${u.srcs[0]})`).join(', '));
  });

  test('pending 이 아닌데 파일이 없는 매니페스트 항목은 0', () => {
    assert.equal(R.missingFile.length, 0, list(R.missingFile));
  });

  test('파일이 생겼는데 pending 이 남은 항목은 0(요청을 안 해서 폴백이 보인다)', () => {
    assert.equal(R.stalePending.length, 0, list(R.stalePending));
  });

  test('의도된 폴백 목록의 항목은 사유가 있고 실제로 폴백 상태다', () => {
    for (const [id, why] of Object.entries(INTENDED_FALLBACK)) {
      assert.ok(String(why).length > 4, `${id}: 사유 필요`);
      assert.ok(R.rows.some((r) => r.id === id && (!r.exists || r.pending)), `${id}: 이미 파일이 있다 — 목록에서 뺄 것`);
    }
  });

  test('PNG 크기는 매니페스트 프레임 크기의 정수배(64×64 에셋이 24×24 로 잘못 저장되는 사고 방지)', () => {
    const bad = [];
    for (const a of R.manifest.assets) {
      if (!a.file || a.pending || !fs.existsSync(a.file)) continue;
      const fd = fs.openSync(a.file, 'r');
      const b = Buffer.alloc(24);
      fs.readSync(fd, b, 0, 24, 0);
      fs.closeSync(fd);
      const w = b.readUInt32BE(16);
      const h = b.readUInt32BE(20);
      if (w % a.w !== 0 || h % a.h !== 0) bad.push(`${a.id}(${w}x${h} vs ${a.w}x${a.h})`);
    }
    assert.deepEqual(bad, []);
  });
});

describe('ART1 폴백 실루엣(알파벳 사각형 금지)', () => {
  const KINDS = ['creature', 'relic', 'event', 'potion', 'coin', 'icon', 'bg'];
  test('종류별 실루엣은 비어 있지 않고 모든 사각형이 캔버스 안에 있으며 글자가 없다', () => {
    for (const k of KINDS) for (const [w, h] of [[24, 24], [64, 64], [16, 16], [128, 96], [32, 12]]) {
      const ops = placeholderOps(k, w, h);
      assert.ok(ops.length > 3, `${k} ${w}x${h}`);
      for (const [x, y, rw, rh] of ops) assert.ok(x >= 0 && y >= 0 && rw > 0 && rh > 0 && x + rw <= w && y + rh <= h, `${k} ${w}x${h} ${[x, y, rw, rh]}`);
      assert.ok(ops.every((o) => o.length === 5 && typeof o[4] === 'string'));
    }
  });

  test('에셋 ID 접두사로 실루엣 종류를 고른다', () => {
    assert.equal(silhouetteKind({ id: 'relic_x' }), 'relic');
    assert.equal(silhouetteKind({ id: 'alien_x', kind: 'alien' }), 'creature');
    assert.equal(silhouetteKind({ id: 'event_x' }), 'event');
    assert.equal(silhouetteKind({ id: 'consum_x' }), 'potion');
    assert.equal(silhouetteKind({ id: 'zzz_x' }), 'icon');
  });
});
