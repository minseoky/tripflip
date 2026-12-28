// TXT1b3 빌드: entries.mjs 를 모아 before 를 현재 데이터와 대조하고 data/text_diet_new_TXT1b3_world.json + 린트용 strings 를 만든다.
// 사용: node tools/txt1b3/build.mjs   (읽기 전용 — 게임 데이터는 건드리지 않는다)
import fs from 'node:fs';
import path from 'node:path';
import { ENEMIES, BOSSES, LORE, FLAVOR, SPECIES, ITEMS, MISC, QUEUE_VERDICTS, ACCEPTED_WARNS, PROPOSALS, LINT_GAPS } from './entries.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const cache = new Map();
const load = (f) => { if (!cache.has(f)) cache.set(f, JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))); return cache.get(f); };

/** TXT1a build.mjs 와 같은 경로 해석: 첫 토큰이 id 면 id 배열에서 찾는다. */
function resolve(file, p) {
  const root = load(file);
  const tokens = p.split('.').flatMap((t) => t.split(/[\[\]]/).filter(Boolean));
  let node = root;
  let i = 0;
  if (typeof node === 'object' && !(tokens[0] in node)) {
    for (const v of Object.values(root)) {
      if (Array.isArray(v)) { const hit = v.find((x) => x && x.id === tokens[0]); if (hit) { node = hit; i = 1; break; } }
    }
    if (i === 0) return undefined;
  }
  for (; i < tokens.length; i++) { if (node == null) return undefined; node = node[tokens[i]]; }
  return node;
}
const SENT = /[.!?…](?=[\s”’』)]|$)|』(?=\s|$)/g;
const sentences = (s) => (s ? (s.match(SENT) || []).length || 1 : 0);

const ALL = [...ENEMIES, ...BOSSES, ...LORE, ...FLAVOR, ...SPECIES, ...ITEMS, ...MISC];
const txt1a = load('data/text_diet.json');
const out = {};
const errors = [];
const seen = new Set();
for (const e of ALL) {
  if (seen.has(e.key)) errors.push(`중복 키 ${e.key}`);
  seen.add(e.key);
  const [file, p] = e.key.split('#');
  const before = resolve(file, p);
  if (typeof before !== 'string') errors.push(`원문 없음 ${e.key}`);
  if (e.txt1aAfter !== undefined && txt1a[e.key] && txt1a[e.key].after !== e.txt1aAfter) errors.push(`txt1aAfter 불일치 ${e.key}`);
  if (e.supersedes && !txt1a[e.key]) errors.push(`supersedes 대상이 text_diet.json 에 없음 ${e.key}`);
  if (!e.supersedes && txt1a[e.key]) errors.push(`TXT1a 판정이 있는데 supersedes 표기 없음 ${e.key}(${txt1a[e.key].action})`);
  const rec = { action: e.action, before, after: e.after, pattern: e.pattern, reason: e.reason, kind: e.kind };
  if (e.supersedes) { rec.supersedes = e.supersedes; rec.txt1aAfter = e.txt1aAfter ?? txt1a[e.key]?.after ?? null; }
  if (e.manual) rec.manual = e.manual;
  out[e.key] = rec;
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

// ── 풀 통계: 원문 → TXT1a 적용 → TXT1a+TXT1b3 적용(문구 수·문장 수·글자 수)
const applyA = (key, text) => { const v = txt1a[key]; if (!v) return text; if (v.action === 'keep') return text; return v.after ?? null; };
const applyB = (key, text) => { const v = out[key]; if (!v) return text; if (v.action === 'keep') return text; return v.after ?? null; };
function poolStat(name, items) { // items: [{key, text}]
  const st = { strings: items.length, sentences: 0, chars: 0, afterA: { strings: 0, sentences: 0, chars: 0 }, afterB: { strings: 0, sentences: 0, chars: 0 } };
  for (const { key, text } of items) {
    st.sentences += sentences(text); st.chars += text.length;
    const a = applyA(key, text); if (a) { st.afterA.strings++; st.afterA.sentences += sentences(a); st.afterA.chars += a.length; }
    const b = applyB(key, a); if (b) { st.afterB.strings++; st.afterB.sentences += sentences(b); st.afterB.chars += b.length; }
  }
  st.sentencePctA = Math.round((st.afterA.sentences / st.sentences - 1) * 100);
  st.sentencePctB = Math.round((st.afterB.sentences / st.sentences - 1) * 100);
  return [name, st];
}
const en = load('data/v2/enemies.json').enemies; const bo = load('data/v2/bosses.json').bosses; const lore = load('data/lore.json'); const fl = load('data/flavor.json'); const sp = load('data/v2/species.json').species; const it = load('data/v2/items.json').items;
const walk = (node, key, acc) => { if (typeof node === 'string') acc.push({ key, text: node }); else if (Array.isArray(node)) node.forEach((v, i) => walk(v, `${key}[${i}]`, acc)); else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) if (!['art', 'id', 'sprite', 'portrait', 'bg', 'bgm', 'who', 'title'].includes(k)) walk(v, `${key}.${k}`, acc); };
const narr = []; for (const k of ['actIntro', 'speciesVictory', 'ending', 'intro', 'actBridge', 'deathLines']) walk(fl[k], `data/flavor.json#${k}`, narr);
const stats = Object.fromEntries([
  poolStat('적 flavor(v2)', en.filter((x) => x.flavor).map((x) => ({ key: `data/v2/enemies.json#${x.id}.flavor`, text: x.flavor }))),
  poolStat('적 quote(v2)', en.filter((x) => x.quote).map((x) => ({ key: `data/v2/enemies.json#${x.id}.quote`, text: x.quote }))),
  poolStat('적 mechanic(v2)', en.filter((x) => x.mechanic).map((x) => ({ key: `data/v2/enemies.json#${x.id}.mechanic`, text: x.mechanic }))),
  poolStat('보스 flavor(v2)', bo.filter((x) => x.flavor).map((x) => ({ key: `data/v2/bosses.json#${x.id}.flavor`, text: x.flavor }))),
  poolStat('보스 mechanic(v2)', bo.filter((x) => x.mechanic).map((x) => ({ key: `data/v2/bosses.json#${x.id}.mechanic`, text: x.mechanic }))),
  poolStat('보스 lines(v1 파일, v2 가 읽음)', load('data/bosses.json').bosses.flatMap((x) => Object.entries(x.lines || {}).map(([k, v]) => ({ key: `data/bosses.json#${x.id}.lines.${k}`, text: v })))),
  poolStat('도감 로어(lore.json)', Object.entries(lore).flatMap(([cat, d]) => Object.entries(d).map(([k, v]) => ({ key: `data/lore.json#${cat}.${k}`, text: v })))),
  poolStat('서사(flavor.json actIntro·speciesVictory·ending·intro·actBridge·deathLines)', narr),
  poolStat('로어 팁(flavor.loreTips)', fl.loreTips.map((t, i) => ({ key: `data/flavor.json#loreTips[${i}]`, text: t }))),
  poolStat('휴식(flavor.rest)', Object.entries(fl.rest).flatMap(([k, arr]) => arr.map((t, i) => ({ key: `data/flavor.json#rest.${k}[${i}]`, text: t })))),
  poolStat('종족 flavor+lines(v2)', sp.flatMap((s) => [{ key: `data/v2/species.json#${s.id}.flavor`, text: s.flavor }, ...s.lines.map((l, i) => ({ key: `data/v2/species.json#${s.id}.lines[${i}]`, text: l }))])),
  poolStat('직업군 feel(v2, D4 신규)', sp.flatMap((s) => s.jobClasses.map((j, i) => ({ key: `data/v2/species.json#${s.id}.jobClasses[${i}].feel`, text: j.feel })))),
  poolStat('소모품 flavor(v2)', it.filter((x) => x.flavor).map((x) => ({ key: `data/v2/items.json#${x.id}.flavor`, text: x.flavor }))),
]);
const counts = {};
for (const v of Object.values(out)) counts[v.action] = (counts[v.action] || 0) + 1;
const supers = Object.values(out).filter((v) => v.supersedes).length;

const doc = {
  _meta: {
    brief: 'TXT1b3(world 샤드) 신규·보강 판정(2026-12-28). 스키마는 data/text_diet.json 과 같다(키 = <파일>#<경로/ID>, action keep|trim|rewrite|delete|info-only, after=null 은 삭제). 소스 tools/txt1b3/entries.mjs, 빌드 node tools/txt1b3/build.mjs(원문 대조 → 불일치 0).',
    scope: 'data/v2/enemies.json · data/bosses.json(lines, v2 전투가 읽음) · data/v2/bosses.json · data/lore.json · data/flavor.json · data/v2/species.json · data/v2/items.json · data/v2/keywords.json · data/v2/{help,tips}.json · data/v2/achievements.json · data/v2/acts.json',
    howToApply: '1) supersedes 가 없는 키: TXT1a 와 같은 방식(before 가 현재 값일 때만 after 로). 2) supersedes 가 있는 키: TXT1a 판정 위에 얹는다 — 현재 값이 before(원문) 또는 txt1aAfter 어느 쪽이든 after 로 치환. 3) manual 은 리뷰 큐(S01·S03·S05·S07·S14) 판정 기록. 4) _proposals 는 스키마 밖(키워드 추가·행동 이름·문서) — TXT1c·주인님 결정. 5) 적용 뒤 node tools/slop_lint.mjs --summary, tools/v2_text_check.mjs(vibe 수치), npm test.',
    counts: { entries: Object.keys(out).length, ...counts, supersedesTxt1a: supers },
    selfLint: 'out/txt1b3/after_strings.json 을 tools/slop_lint.mjs --strings 로 검사(결과는 docs/text_diet_TXT1b3_world.md §린트)',
    stats,
  },
  _keepExemplars: [
    'data/bosses.json#BOSS_slime_croupier.lines.death', 'data/bosses.json#BOSS_moon_moth.lines.death', 'data/bosses.json#BOSS_the_house.lines.scene', 'data/bosses.json#BOSS_bishop_404.lines.scene', 'data/bosses.json#BOSS_mirage_twins.lines.scene',
    'data/v2/items.json#ITM_heal_jelly.flavor', 'data/v2/items.json#ITM_bless_incense.flavor', 'data/v2/items.json#ITM_luck_drop.flavor', 'data/v2/items.json#ITM_oracle_lens.flavor',
    'data/v2/enemies.json#EN_slime_slot.flavor', 'data/v2/enemies.json#EN_gloop_twins.flavor', 'data/v2/enemies.json#EN_mirage_fox.flavor', 'data/v2/enemies.json#EN_oasis_frog.flavor', 'data/v2/enemies.json#EN_jinx_peddler.flavor', 'data/v2/enemies.json#EN_hex_slug.flavor', 'data/v2/enemies.json#EL_choir_master_b.flavor',
    'data/v2/enemies.json#EN_sand_dealer_jr.quote', 'data/v2/enemies.json#EL_sand_sphinx.quote', 'data/v2/enemies.json#EN_hex_slug.quote', 'data/v2/enemies.json#EN_jinx_peddler.quote',
    'data/v2/species.json#SP_glim.lines[0]', 'data/v2/species.json#SP_carapace.flavor', 'data/v2/species.json#SP_null.jobClasses[1].feel', 'data/v2/species.json#SP_moog.jobClasses[0].feel', 'data/v2/species.json#SP_echo.jobClasses[0].feel',
    'data/flavor.json#speciesVictory.SP_glim', 'data/flavor.json#speciesVictory.SP_null', 'data/flavor.json#ending.victory.lines[3]', 'data/flavor.json#ending.victory.lines[4]', 'data/flavor.json#deathLines.byAct.ACT_1[1]', 'data/flavor.json#deathLines.byAct.ACT_3[0]', 'data/flavor.json#deathLines.bySpecies.SP_echo[0]', 'data/flavor.json#loreTips[1]', 'data/flavor.json#loreTips[7]',
  ],
  _reviewQueue: QUEUE_VERDICTS.map(([rule, key, verdict, reason]) => ({ rule, key, verdict, reason })),
  _acceptedWarns: ACCEPTED_WARNS.map(([rule, key, reason]) => ({ rule, key, reason })),
  _proposals: PROPOSALS,
  _lintGaps: LINT_GAPS,
  uiNeeds: [
    '적 flavor 삭제 11종 추가(moon_snail·neon_tadpole·lantern_jelly·sand_sphinx·kaleido_queen 등): 도감·전투 적 카드가 flavor 없이 quote·mechanic 만으로 그려지는지(codex L177·188 가드 확인)',
    '보스 flavor 삭제 5종(mirage_twins·twins_l·choir_static·sop·bass): 보스 도감 카드 빈 flavor 가드',
    '직업군 feel 삭제 8종: 종족 선택·도감 직업 탭에서 feel 줄이 비면 줄을 접는다(빈 줄 남기지 않기)',
    '소모품 flavor 삭제 5종 추가: 소모품 툴팁 flavor 가드(items 는 text 만 남음)',
    'dose_5/dose_10 후일담 lines[1..] 삭제는 결정 §10.3(dead 삭제 vs 동결)과 함께',
    'ACH_codex_coins text 변경은 표시용. cond custom codex_coins_full 의 실제 기준(90 vs 186)은 코드에서 확인',
  ],
  ...out,
};
fs.writeFileSync(path.join(ROOT, 'data/text_diet_new_TXT1b3_world.json'), `${JSON.stringify(doc, null, 1)}\n`);

// 린트용 after 문구(변경 항목의 after + 보존 모범 원문)
const strings = [];
for (const [k, v] of Object.entries(out)) if (v.after) strings.push({ id: k, text: v.after, kind: v.kind });
for (const k of doc._keepExemplars) { const [file, p] = k.split('#'); const t = resolve(file, p); const kind = k.includes('.lines.') || k.includes('.quote') ? 'dialogue:boss' : k.includes('species.json') && k.includes('lines[') ? 'dialogue:species' : k.includes('.feel') ? 'flavor:job' : k.includes('items.json') ? 'flavor:item' : k.includes('enemies.json') ? 'flavor:enemy' : k.includes('species.json') ? 'flavor:species' : k.includes('loreTips') ? 'flavor:lore' : 'flavor:narr'; strings.push({ id: `keep:${k}`, text: t, kind }); }
fs.mkdirSync(path.join(ROOT, 'out/txt1b3'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'out/txt1b3/after_strings.json'), JSON.stringify(strings, null, 1));
console.log(`entries ${Object.keys(out).length} (${JSON.stringify(counts)}, supersedes ${supers}) · strings ${strings.length}`);
for (const [n, s] of Object.entries(stats)) console.log(`${n}: ${s.strings}→${s.afterA.strings}→${s.afterB.strings} 문구 · 문장 ${s.sentences}→${s.afterA.sentences}(${s.sentencePctA}%)→${s.afterB.sentences}(${s.sentencePctB}%) · 글자 ${s.chars}→${s.afterB.chars}`);
