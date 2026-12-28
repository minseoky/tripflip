// TXT2b 게이트: 플레이어 대면 문구가 슬롭 규칙(data/slop_rules.json)의 error 를 새로 어기면 npm test 가 실패한다.
// 현재 위반은 data/slop_baseline.json 에 사유와 함께 허용돼 있고(TXT1c 에서 문구를 고치며 비운다), 목록에 없는 error 위반만 막는다.
// 정책·갱신 방법: docs/SLOP_RULES.md §9.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../../tools/lib/corpus.mjs';
import { runLint, applyBaseline, loadRules } from '../../../tools/slop_lint.mjs';

const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/slop_baseline.json'), 'utf8'));
const rules = loadRules();
const result = runLint({ rules });
const errors = result.violations.filter((v) => v.severity === 'error' && !v.corpus);

describe('문구 정책 게이트(slop_lint --fail-on error)', () => {
  test('baseline 의 모든 허용 항목은 사유(reason)를 가진다', () => {
    assert.ok(Array.isArray(baseline.allow));
    for (const a of baseline.allow) {
      assert.ok(a.rule && a.src && a.text, JSON.stringify(a));
      assert.ok(typeof a.reason === 'string' && a.reason.trim().length >= 4, `사유 없음: ${a.rule} ${a.src}`);
      assert.ok(rules.rules.some((r) => r.id === a.rule), `없는 규칙: ${a.rule}`);
    }
  });

  test('baseline 밖의 error 위반이 없다(새 문구는 error 규칙을 어기면 안 된다)', () => {
    const { active } = applyBaseline(errors, baseline);
    const msg = active.slice(0, 20).map((v) => `${v.rule} ${v.src}:${v.line ?? v.key}${v.id ? `#${v.id}` : ''} ${JSON.stringify(v.evidence)} — ${(v.sentence || v.text).slice(0, 60)}`).join('\n');
    assert.equal(active.length, 0, `error 위반 ${active.length}건(새 문구가 규칙을 어김; 문구를 고치거나 기준선에 사유와 함께 올릴 것):\n${msg}`);
  });

  test('보존 목록·모범 문구는 baseline 없이도 error 0', () => {
    const keep = new Set(rules.preserve.map((p) => p.text));
    const bad = errors.filter((v) => keep.has(v.text));
    assert.deepEqual(bad.map((v) => v.rule), []);
  });

  test('TXT1c 완료 표식(.done/TXT1c*)이 생기면 baseline 은 비어 있어야 한다', () => {
    const done = fs.readdirSync(path.join(ROOT, '.done')).some((f) => f.startsWith('TXT1c'));
    if (done) assert.equal(baseline.allow.length, 0, 'TXT1c 완료 후에는 data/slop_baseline.json 의 allow 를 비운다(docs/SLOP_RULES.md §9)');
    else assert.ok(baseline.allow.length >= 0);
  });
});
