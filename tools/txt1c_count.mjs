// TXT1c: 문구 수 전/후 재측정. 전 = git HEAD 의 데이터, 후 = 작업 트리.   node tools/txt1c_count.mjs [--json out/txt1c/counts.json]
import fs from 'fs';
import { execSync } from 'child_process';

const ri = process.argv.indexOf('--json');
const OUT = ri >= 0 ? process.argv[ri + 1] : null;
const read = (f, ref) => JSON.parse(ref ? execSync(`git show ${ref}:${f}`, { encoding: 'utf8', maxBuffer: 1 << 26 }) : fs.readFileSync(f, 'utf8'));
const strs = (v, out = []) => { if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) v.forEach((x) => strs(x, out)); else if (v && typeof v === 'object') Object.values(v).forEach((x) => strs(x, out)); return out; };
const pick = (list, f) => list.flatMap((x) => { const v = f(x); return v == null ? [] : strs(v); });

const POOLS = {
  '문어 딜러 대사(flavor.shop)': (L) => strs(L.flavor.shop).filter((s) => !/^(문어 딜러|portrait_)/.test(s)),
  '휴식(flavor.rest)': (L) => strs(L.flavor.rest),
  '보상(flavor.reward)': (L) => strs(L.flavor.reward),
  '도감 로어(lore.json)': (L) => strs(L.lore),
  '유물 flavor': (L) => pick(L.relics.relics, (x) => x.flavor),
  '코인 flavor': (L) => pick(L.coins.coins, (x) => x.flavor),
  '적 flavor': (L) => pick(L.enemies.enemies, (x) => x.flavor),
  '보스 flavor': (L) => pick(L.bosses.bosses, (x) => x.flavor),
  '소모품 flavor': (L) => pick(L.items.items, (x) => x.flavor),
  '이벤트 본문 text[]': (L) => pick(L.events.events, (e) => e.text),
  '이벤트 결과문': (L) => L.events.events.flatMap((e) => e.choices.flatMap((c) => strs([c.resultText, c.chance && c.chance.resultText, c.chance && c.chance.elseText, c.shopEndText, c.shopLeaveText].filter(Boolean)))),
  '이벤트 선택지 label': (L) => L.events.events.flatMap((e) => e.choices.map((c) => c.label)),
  '적 quote·보스 대사·종족': (L) => [...pick(L.enemies.enemies, (x) => x.quote), ...pick(L.bosses.bosses, (x) => x.lines), ...pick(L.species.species, (x) => [x.flavor, x.lines, x.jobClasses && x.jobClasses.map((j) => j.feel)])],
  '서사(인트로·막·엔딩·사망·로어팁)': (L) => strs([L.flavor.intro, L.flavor.actIntro, L.flavor.actBridge, L.flavor.ending, L.flavor.deathLines, L.flavor.speciesVictory, L.flavor.loreTips]),
};
const FILES = { flavor: 'data/flavor.json', lore: 'data/lore.json', relics: 'data/v2/relics.json', coins: 'data/v2/coins.json', enemies: 'data/v2/enemies.json', bosses: 'data/v2/bosses.json', items: 'data/v2/items.json', events: 'data/v2/events.json', species: 'data/v2/species.json' };
const load = (ref) => Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, read(f, ref)]));
const measure = (a) => {
  const arr = a.filter((s) => s && s.trim());
  const sent = arr.reduce((n, s) => n + s.split(/(?<=[.!?…」』”])\s+/u).filter(Boolean).length, 0);
  return { strings: arr.length, sentences: sent, chars: arr.reduce((n, s) => n + s.length, 0) };
};
const before = load(process.env.BEFORE_REF || "f34ace7"); const after = load(null);
const rows = []; const tot = { b: { strings: 0, sentences: 0, chars: 0 }, a: { strings: 0, sentences: 0, chars: 0 } };
for (const [name, f] of Object.entries(POOLS)) {
  const b = measure(f(before)); const a = measure(f(after));
  rows.push({ pool: name, before: b, after: a });
  for (const k of Object.keys(b)) { tot.b[k] += b[k]; tot.a[k] += a[k]; }
}
const pct = (b, a) => (b ? `${a >= b ? '+' : '−'}${Math.abs(Math.round((1 - a / b) * 100 * (a >= b ? -1 : 1)))}%` : '-');
console.log('| 풀 | 문구 수 전→후 | 문장 전→후 | 글자 전→후 | 삭제율(문구) |\n|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.pool} | ${r.before.strings}→${r.after.strings} | ${r.before.sentences}→${r.after.sentences} (${pct(r.before.sentences, r.after.sentences)}) | ${r.before.chars}→${r.after.chars} | ${r.before.strings ? Math.round((1 - r.after.strings / r.before.strings) * 100) : 0}% |`);
console.log(`| **합계(${rows.length}풀)** | **${tot.b.strings}→${tot.a.strings}** | **${tot.b.sentences}→${tot.a.sentences} (${pct(tot.b.sentences, tot.a.sentences)})** | ${tot.b.chars}→${tot.a.chars} (${pct(tot.b.chars, tot.a.chars)}) | **${Math.round((1 - tot.a.strings / tot.b.strings) * 100)}%** |`);
if (OUT) { fs.mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify({ rows, tot }, null, 1)); }
