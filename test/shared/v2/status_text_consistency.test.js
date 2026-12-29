// FX31: 상태·키워드 문구가 status_spec(엔진 정본)과 어긋나지 않는지 전수 검사.
//  (a) 단위: 앞면 확률은 %p(퍼센트포인트)로, 약화·취약은 ×(배)로 쓴다.
//  (b) 시간: 줄어드는 상태(축복·징크스·불씨·약화·취약·용해)를 "영구"라 쓰지 않고, 안 줄어드는 힘·가시를 "턴이 끝나면 줄어든다"로 쓰지 않는다.
//  (c) 키워드 사전 long 이 3요소(효과 · 지속/감소 · 상한)를 갖춘다.
// v1 데이터(data/*.json)는 동결이라 검사하지 않는다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../../../', import.meta.url).pathname;
const SPEC = JSON.parse(readFileSync(join(ROOT, 'data/v2/status_spec.json'), 'utf8'));
const NAME = { strength: '힘', weak: '약화', vulnerable: '취약', melt: '용해', spikes: '가시', blessed: '축복', jinx: '징크스', ember: '불씨' };
const DECAYING = Object.keys(SPEC.statuses).filter((k) => SPEC.statuses[k].decay !== 'none').map((k) => NAME[k]);
const STICKY = Object.keys(SPEC.statuses).filter((k) => SPEC.statuses[k].decay === 'none').map((k) => NAME[k]);

// ── 문구 수집: data/v2/*.json 의 모든 문자열 + 클라이언트 소스의 문자열 줄
const strings = [];
const walk = (o, where) => {
  if (typeof o === 'string') strings.push({ where, text: o });
  else if (Array.isArray(o)) o.forEach((x, i) => walk(x, `${where}[${i}]`));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, `${where}.${k}`);
};
for (const f of readdirSync(join(ROOT, 'data/v2')).filter((x) => x.endsWith('.json') && x !== 'status_spec.json')) walk(JSON.parse(readFileSync(join(ROOT, 'data/v2', f), 'utf8')), f);
const srcFiles = [];
const collect = (dir) => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) collect(p); else if (n.endsWith('.js')) srcFiles.push(p); } };
collect(join(ROOT, 'src/client'));
// v1 전용 파일(동결·v2 화면에 안 나옴)과 spec 원문은 제외
const SKIP_SRC = /keywords\/status_tip\.js$/;
for (const p of srcFiles.filter((x) => !SKIP_SRC.test(x))) {
  readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
    strings.push({ where: `${p.slice(ROOT.length)}:${i + 1}`, text: t.replace(/\s\/\/ .*$/, '') });
  });
}
const sentences = (text) => text.split(/(?<=[.!?。])\s+|\n|[;]|\s·\s/).filter(Boolean);

describe('FX31 · 상태 문구 일관성', () => {
  test('수집된 문구가 충분하다(검사가 빈 집합을 통과하지 않게)', () => {
    assert.ok(strings.length > 2000, `strings=${strings.length}`);
    assert.ok(strings.some((s) => /축복/.test(s.text)) && strings.some((s) => /약화/.test(s.text)));
  });

  test('(a) 앞면 확률은 %p — "확률 −10%"·"앞면 +10%"·"확률이 10% 올라요" 금지', () => {
    const bad = [];
    for (const { where, text } of strings) {
      if (!/축복|징크스|앞면/.test(text)) continue;
      if (/앞면 확률[^.\n\d]{0,8}[+−-]\d+%(?!p)/.test(text) || /앞면\s*[+−-]\d+%(?!p)/.test(text) || /확률이?\s*\d+%\s*(올라|내려|떨어)/.test(text) || /앞면(이 나올)? 확률이 \d+%(?!p)[^.]*(올라|내려|떨어|오른|높아|낮아)/.test(text)) bad.push(`${where}: ${text}`);
    }
    assert.deepEqual(bad, []);
  });

  test('(a) 약화·취약은 ×(배)로 쓴다 — "피해 25% 감소" 같은 퍼센트 표기 금지', () => {
    const bad = [];
    for (const { where, text } of strings) {
      for (const s of sentences(text)) if (/(약화|취약)/.test(s) && /(약화|취약)[^.]*\d+\s*%(?!p)/.test(s) && !/\d+%:/.test(s) && !/확률/.test(s)) bad.push(`${where}: ${s}`);
    }
    assert.deepEqual(bad, []);
  });

  test('(b) 줄어드는 상태를 "영구"·"계속"으로 쓰지 않는다', () => {
    const bad = [];
    for (const { where, text } of strings) {
      for (const s of sentences(text)) {
        if (!/영구|영원|계속 (유지|남)|사라지지 않/.test(s)) continue;
        if (/매 전투 시작|전투 시작마다|런 내내|영구 페널티|영구 저주|영구 보너스|저주/.test(s)) continue; // 런 단위 영구 효과(시작 값)·저주 서술은 별개
        const hit = DECAYING.find((n) => s.includes(n));
        // 문장에 "힘/가시 영구"가 함께 있으면 그쪽 이야기다
        if (hit && !STICKY.some((n) => s.includes(n))) bad.push(`${where}: ${s}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  test('(b) 안 줄어드는 힘·가시를 "턴이 끝나면 줄어요"로 쓰지 않는다', () => {
    const bad = [];
    for (const { where, text } of strings) {
      for (const s of sentences(text)) {
        if (!/(힘|가시)/.test(s) || DECAYING.some((n) => s.includes(n))) continue;
        if (/턴이 끝(나면|날 때)[^.]*(줄어|감소|사라)/.test(s) && !/줄지 않/.test(s)) bad.push(`${where}: ${s}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  describe('(c) 키워드 사전 long = 효과 · 지속/감소 · 상한', () => {
    const kw = JSON.parse(readFileSync(join(ROOT, 'data/v2/keywords.json'), 'utf8')).keywords;
    const byId = Object.fromEntries(kw.map((k) => [k.id, k]));
    for (const [id, s] of Object.entries(SPEC.statuses)) {
      test(`${NAME[id]}(${id})`, () => {
        const k = byId[id];
        const t = k.long;
        assert.ok((t.match(/[.!?](\s|$)/g) || []).length <= 3, '3문장 이하');
        assert.match(t, /전투가 끝나면 사라져요|전투 동안/, '전투 종료 시 처리');
        if (s.decay === 'none') assert.match(t, /줄지 않아요/, '감소 없음 명시');
        else assert.match(t, /1겹 줄|줄고|줄어요/, '감소 규칙');
        if (s.unit === '%p') {
          assert.ok(t.includes(`${s.perStack > 0 ? '+' : '−'}${Math.abs(s.perStack)}%p`), '겹당 %p');
          assert.ok(t.includes(`최대 ${s.cap}겹`), '최대 겹');
          assert.ok(/5~95%/.test(t), '확률 한계');
        }
        if (id === 'ember') assert.ok(t.includes(`최대 ${s.cap}겹`), '최대 겹');
        if (id === 'weak' || id === 'vulnerable') assert.ok(t.includes(`×${s.perStack}`), '배수 표기');
        if (s.decay === 'playerTurnEnd -1' && s.scope !== 'player') assert.ok(/적은 행동한 뒤/.test(t), '적 쪽 감소 시점');
        if (id === 'melt') assert.match(t, /방어로 막을 수 없/);
        assert.ok(k.short.length <= 24, `short ${k.short.length}자`);
        if (s.unit === '%p') assert.ok(/%p/.test(k.short), 'short 에 %p');
      });
    }
    test('열기·판·방어 등 지속 키워드 long 이 spec 상수와 같다', () => {
      const K = SPEC.keywords;
      // DIFF1: 실제 게임의 턴 사이 열기 감소량은 tuning.json 이 정한다(0 = 이월 — 문구는 '그대로 남고')
      const tunedDecay = JSON.parse(readFileSync(join(ROOT, 'data/v2/tuning.json'), 'utf8')).constants?.HEAT_DECAY_FLAT ?? K.heat.decayBy;
      assert.ok(byId.heat.long.includes(tunedDecay > 0 ? `${tunedDecay} 줄어` : '그대로 남') && byId.heat.long.includes(`최대 ${K.heat.cap}`));
      assert.ok(byId.table.long.includes(`최대 ${K.table.cap}장`));
      assert.ok(byId.jackpot.long.includes(`기본 ${K.jackpot.base}%`));
      assert.ok(byId.mult.long.includes(`×${K.mult.cap}`));
      assert.match(byId.block.long, /턴이 바뀌면 사라져요/);
      assert.match(byId.oneshot.long, /이번 전투에서 사라져요/);
      assert.match(byId.clone.long, /정산하면 사라져요/);
    });
  });
});
