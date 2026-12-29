// CUR1 — 재화 이름 "별빛 조각" → "하우스 칩"(화면 라벨 "칩"). 플레이어 대면 문자열에 옛 이름이 0건이고,
// 코인을 '칩' 이라 부르는 오용은 용어집 금지 패턴(S25)이 잡으며, 재화 표기는 통과한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const walk = (d, out = []) => {
  for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
    const p = `${d}/${e.name}`;
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
};
const G = J('data/v2/glossary.json');
const shard = G.terms.find((t) => t.id === 'shard');
const forbid = new RegExp(shard.forbidden[0].pattern);
const S25 = new RegExp(J('data/slop_rules.json').lexicons.deprecated_v2_regex);

describe('CUR1 하우스 칩', () => {
  test('옛 이름 "별빛 조각" 은 v2 데이터·src 에 0건', () => {
    const files = [...walk('src'), ...fs.readdirSync(path.join(ROOT, 'data/v2')).filter((n) => n.endsWith('.json') && !/text_diet|text_resolved|glossary/.test(n)).map((n) => `data/v2/${n}`)];
    const hits = files.filter((f) => /별빛 조각/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    assert.deepEqual(hits, []);
  });
  test('용어집·키워드 이름은 "하우스 칩", 첫 설명은 재화로 풀어 쓴다', () => {
    assert.equal(shard.name, '하우스 칩');
    const kw = J('data/v2/keywords.json').keywords.find((k) => k.id === 'shard');
    assert.equal(kw.name, '하우스 칩');
    assert.match(kw.short, /재화/);
  });
  test('재화 표기는 허용, 코인을 칩이라 부르는 문구는 금지', () => {
    for (const ok of ['칩 25', '칩 +5', '코인을 건너뛰고 +5 칩', '하우스 칩', '칩 보상 +25%', '칩이 모자라요', '칩 ${x}']) {
      assert.ok(!S25.test(ok) && !forbid.test(ok), `허용돼야 함: ${ok}`);
    }
    for (const bad of ['칩을 던진다', '칩 3장', '칩 한 장을 뽑아요', '별빛 조각 5', '골드 5']) {
      assert.ok(S25.test(bad) || forbid.test(bad), `금지돼야 함: ${bad}`);
    }
  });
  test('재화와 이름이 겹치던 유물은 하우스 명찰(id·art 불변)', () => {
    const r = J('data/v2/relics.json').relics.find((x) => x.id === 'REL_house_chip');
    assert.equal(r.name, '하우스 명찰');
    assert.equal(r.art, 'relic_house_chip');
  });
});
