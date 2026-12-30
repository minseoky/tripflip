// SLOP4: 주인님이 승인한 서사 문구 수정의 옛 문구가 데이터 어디에도 남지 않는다(되살아남 방지).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../tools/lib/corpus.mjs';

const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/slop4/edits.json'), 'utf8'));
const jsonFiles = [
  ...fs.readdirSync(path.join(ROOT, 'data/v2')).filter((f) => f.endsWith('.json')).map((f) => `data/v2/${f}`),
  'data/flavor.json', 'data/lore.json', 'data/text_diet.json', 'data/slop_baseline.json', 'data/relics.json',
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
const perFile = new Map(jsonFiles.map((f) => [f, collect(JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')), new Set())]));
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

describe('SLOP4 옛 문구 전수 가드', () => {
  for (const e of spec.edits) {
    test(`${e.uid}: 옛 문구가 어느 데이터 파일에도 없다`, () => {
      for (const [f, set] of perFile) assert.ok(!set.has(e.old), `${f} 에 옛 문구 잔존: ${e.old}`);
    });
  }

  test('새 문구가 들어갔다(종족 부제 3·글림 말버릇·변형)', () => {
    const sp = Object.fromEntries(read('data/v2/species.json').species.map((s) => [s.id, s]));
    assert.equal(sp.SP_moog.subtitle, '버섯 모자 · 안전형');
    assert.equal(sp.SP_carapace.subtitle, '갑각 · 반격형');
    assert.equal(sp.SP_null.subtitle, '그림자 · 뒷면형');
    assert.equal(sp.SP_glim.lines[0], '확률? 그건 장부에 적힌 거고. 난 코인한테 말을 해.');
  });

  test('"태도" 슬로건 변형이 v2 데이터·flavor 에 없다', () => {
    for (const f of ['data/flavor.json', 'data/lore.json', ...jsonFiles.filter((x) => x.startsWith('data/v2/'))]) {
      for (const v of perFile.get(f) || []) assert.ok(!/확률(이|은|을)?[^.]{0,6}태도|운은[^.]{0,8}태도/.test(v), `${f}: ${v}`);
    }
  });

  test('줄 삭제 2건: 1막 소개는 환각 세계 줄부터, 엔딩 대사는 4줄이며 "오늘까지는" 은 게임 어디에도 없다', () => {
    const fl = read('data/flavor.json');
    assert.equal(fl.actIntro.ACT_1.lines.length, 1);
    assert.match(fl.actIntro.ACT_1.lines[0], /^환각 세계 셋을 지나면/);
    assert.equal(fl.ending.victory.lines.length, 4);
    assert.ok(!fl.ending.victory.lines.join(' ').includes('오늘까지는'));
    const hits = [];
    for (const f of ['data/flavor.json', 'data/lore.json', ...jsonFiles.filter((x) => x.startsWith('data/v2/') && !x.endsWith('text_resolved.json'))]) {
      for (const v of perFile.get(f) || []) if (v.includes('오늘까지는')) hits.push(`${f}: ${v}`);
    }
    assert.equal(hits.length, 0, hits.join('\n'));
  });

  test('SLOP5: 하우스 로어·직원 배지 새 문구', () => {
    assert.ok(read('data/lore.json').bosses.BOSS_the_house.endsWith('규정상 하우스는 항상 이긴다.'));
    const rel = read('data/v2/relics.json');
    const list = rel.relics || rel;
    assert.equal(list.find((r) => r.id === 'REL_croupier_badge').flavor, '직원 배지. 직원은 덜 맞는다. 직원 할인은 없다.');
  });
});
