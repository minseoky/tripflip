// SLOP3: 검수관이 ✎/✂ 로 판정한 옛 문구가 데이터 원천·복제 파일 어디에도 남지 않는다(되살아남 방지).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../../tools/lib/corpus.mjs';

const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/slop3/edits.json'), 'utf8'));
const entries = Object.entries(spec.edits);

const jsonFiles = [
  ...fs.readdirSync(path.join(ROOT, 'data/v2')).filter((f) => f.endsWith('.json')).map((f) => `data/v2/${f}`),
  'data/flavor.json', 'data/lore.json', 'data/text_diet.json',
  ...fs.readdirSync(path.join(ROOT, 'data')).filter((f) => /^text_diet_new_.*\.json$/.test(f)).map((f) => `data/${f}`),
];

/** `before` 키(옛 원문 기록)를 뺀 모든 문자열 값 */
function collect(node, out) {
  if (Array.isArray(node)) node.forEach((v) => collect(v, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) if (k !== 'before') collect(v, out);
  } else if (typeof node === 'string') out.add(node);
  return out;
}
const values = new Set();
const perFile = new Map();
for (const f of jsonFiles) {
  const set = collect(JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')), new Set());
  perFile.set(f, set);
  for (const v of set) values.add(v);
}

describe('SLOP3 옛 문구 전수 가드', () => {
  test('edits.json 은 61건 이상이고 모두 old 를 가진다', () => {
    assert.ok(entries.length >= 61);
    for (const [uid, e] of entries) assert.ok(e.old, `${uid} old 없음`);
  });

  for (const [uid, e] of entries) {
    test(`${uid} 옛 문구가 데이터에 없다`, () => {
      const hit = [...perFile].filter(([, set]) => set.has(e.old)).map(([f]) => f);
      assert.deepEqual(hit, [], `${uid} "${e.old.slice(0, 20)}…" 가 남아 있음`);
    });
    if (typeof e.new === 'string' && e.new !== '__ELEM__') {
      test(`${uid} 새 문구가 데이터에 있다`, () => {
        assert.ok(values.has(e.new), `${uid} 새 문구 없음: ${e.new}`);
      });
    }
  }

  test('재적용 도구는 멱등(dry-run 0건)', () => {
    const r = spawnSync('node', ['tools/slop3/apply.mjs', '--dry-run'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /총 0건/);
  });
});
