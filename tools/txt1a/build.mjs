// TXT1a 빌드: 판정 모듈(entries_*.mjs)을 모아 원문(before)을 실제 데이터에서 대조하고 data/text_diet.json + 통계를 만든다.
// 사용: node tools/txt1a/build.mjs   (읽기 전용 — data/*.json 은 건드리지 않고 data/text_diet.json 만 쓴다)
import fs from 'node:fs';
import path from 'node:path';
import { FLAVOR } from './entries_flavor.mjs';
import { LORE } from './entries_lore.mjs';
import { EVENTS } from './entries_events.mjs';
import { RELICS } from './entries_relics.mjs';
import { COINS } from './entries_coins.mjs';
import { ENEMIES } from './entries_enemies.mjs';
import { MISC } from './entries_misc.mjs';
import { CODE } from './entries_code.mjs';
import { UI_NEEDS, KEEP_EXEMPLARS } from './entries_meta.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const cache = new Map();
const load = (f) => { if (!cache.has(f)) cache.set(f, JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))); return cache.get(f); };

/** 'EV_x.choices[1].chance.resultText' 같은 경로를 푼다. 첫 토큰이 id 면 파일의 id 배열에서 찾는다. */
function resolve(file, p) {
  const root = load(file);
  const tokens = p.split('.').flatMap((t) => t.split(/[\[\]]/).filter(Boolean));
  let node = root;
  const first = tokens[0];
  let i = 0;
  if (typeof node === 'object' && !(first in node)) {
    // id 배열 탐색(relics/coins/enemies/bosses/events/species/items/achievements/acts)
    for (const v of Object.values(root)) {
      if (Array.isArray(v)) { const hit = v.find((x) => x && x.id === first); if (hit) { node = hit; i = 1; break; } }
    }
    if (i === 0) return undefined;
  }
  for (; i < tokens.length; i++) {
    if (node == null) return undefined;
    node = node[tokens[i]];
  }
  return node;
}

const SENT = /[.!?…](?=[\s”’』)]|$)|』(?=\s|$)/g;
const sentences = (s) => { if (!s) return 0; const m = String(s).match(SENT); return Math.max(1, m ? m.length : 1); };
const chars = (s) => (s ? String(s).replace(/\s/g, '').length : 0);

// 플레이버 풀 정의(통계용): [이름, 파일, 경로 정규식]
const POOLS = [
  ['문어 딜러 대사(shop)', 'data/flavor.json', /^shop\.(greet|browse|buy|poor|remove|upgrade|merge|reforge|leave|discount)\[/],
  ['휴식 문구(rest)', 'data/flavor.json', /^rest\./],
  ['보상 문구(reward.coin)', 'data/flavor.json', /^reward\.coin\[/],
  ['서사(인트로·막·엔딩·사망·로어팁)', 'data/flavor.json', /^(actIntro|actBridge|intro|ending\.victory|speciesVictory|deathLines|loreTips)/],
  ['도감 로어(lore.json)', 'data/lore.json', /./],
  ['이벤트 본문(text)', 'data/v2/events.json', /\.text\[/],
  ['이벤트 결과문', 'data/v2/events.json', /(resultText|elseText|shopEndText|shopLeaveText)$/],
  ['이벤트 선택지(label)', 'data/v2/events.json', /\.label$/],
  ['유물 flavor', 'data/v2/relics.json', /\.flavor$/],
  ['코인 flavor', 'data/v2/coins.json', /\.flavor$/],
  ['적 flavor', 'data/v2/enemies.json', /\.flavor$/],
  ['적 quote', 'data/v2/enemies.json', /\.quote$/],
  ['보스 flavor·quote·lines', 'data/v2/bosses.json', /\.(flavor|quote|lines\.\w+)$/],
  ['종족 flavor·lines', 'data/v2/species.json', /\.(flavor|lines\[\d+\])$/],
  ['소모품 flavor', 'data/v2/items.json', /\.flavor$/],
];
const HANGUL = /[가-힣]/;
function walkAll(node, p, out, idKey = null) {
  if (typeof node === 'string') { if (HANGUL.test(node)) out.push([p, node]); return; }
  if (Array.isArray(node)) { node.forEach((v, i) => walkAll(v, `${p}[${i}]`, out)); return; }
  if (node && typeof node === 'object') {
    const id = typeof node.id === 'string' ? node.id : null;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'id') continue;
      let np = p ? `${p}.${k}` : k;
      if (id && /\]$/.test(p)) np = `${id}.${k}`;
      walkAll(v, np, out);
    }
  }
}
const poolStrings = new Map();
for (const [name, file, re] of POOLS) {
  const out = [];
  walkAll(load(file), '', out);
  poolStrings.set(name, out.filter(([p]) => re.test(p)).map(([p, s]) => [`${file}#${p}`, s]));
}
const poolOf = (key) => { for (const [name] of POOLS) if (poolStrings.get(name).some(([k]) => k === key)) return name; return null; };

const all = [...FLAVOR, ...LORE, ...EVENTS, ...RELICS, ...COINS, ...ENEMIES, ...MISC, ...CODE];
const out = {};
const errors = [];
const seen = new Set();
for (const ent of all) {
  const [key, action, after, pattern, reason, beforeGiven] = ent;
  if (seen.has(key)) errors.push(`중복 키: ${key}`);
  seen.add(key);
  const [file, p] = key.split('#');
  let before = beforeGiven;
  if (file.startsWith('data/')) {
    const v = resolve(file, p);
    if (typeof v !== 'string') errors.push(`원문 없음: ${key}`);
    else if (beforeGiven && beforeGiven !== v) errors.push(`원문 불일치: ${key}`);
    before = typeof v === 'string' ? v : beforeGiven || null;
  }
  if (!['keep', 'trim', 'rewrite', 'delete', 'info-only', 'add'].includes(action)) errors.push(`액션 오류: ${key} ${action}`);
  if ((action === 'trim' || action === 'rewrite' || action === 'info-only') && !after) errors.push(`after 없음: ${key}`);
  if (action === 'delete' && after) errors.push(`delete 에 after: ${key}`);
  out[key] = { action, before, after: action === 'keep' ? before : after ?? null, pattern: pattern || [], reason };
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

// ── 통계 ──
const stat = {};
for (const [name] of POOLS) {
  const strs = poolStrings.get(name);
  const s = { strings: strs.length, sentences: strs.reduce((a, [, t]) => a + sentences(t), 0), chars: strs.reduce((a, [, t]) => a + chars(t), 0), keep: 0, trim: 0, rewrite: 0, delete: 0, 'info-only': 0, sentencesAfter: 0, charsAfter: 0, stringsAfter: 0 };
  for (const [k, t] of strs) {
    const e = out[k];
    if (!e || e.action === 'keep') { if (e) s.keep++; s.sentencesAfter += sentences(t); s.charsAfter += chars(t); s.stringsAfter++; continue; }
    s[e.action]++;
    if (e.action !== 'delete') { s.sentencesAfter += sentences(e.after); s.charsAfter += chars(e.after); s.stringsAfter++; }
  }
  stat[name] = s;
}
const pat = {};
for (const e of Object.values(out)) if (e.action !== 'keep') for (const p of e.pattern) pat[p] = (pat[p] || 0) + 1;
const byFile = {};
for (const [k, e] of Object.entries(out)) { const f = k.split('#')[0]; byFile[f] ||= { total: 0, delete: 0, trim: 0, rewrite: 0, 'info-only': 0, keep: 0 }; byFile[f].total++; byFile[f][e.action] = (byFile[f][e.action] || 0) + 1; }
const actions = {};
for (const e of Object.values(out)) actions[e.action] = (actions[e.action] || 0) + 1;

const totals = Object.values(stat).reduce((a, s) => ({ strings: a.strings + s.strings, stringsAfter: a.stringsAfter + s.stringsAfter, sentences: a.sentences + s.sentences, sentencesAfter: a.sentencesAfter + s.sentencesAfter, chars: a.chars + s.chars, charsAfter: a.charsAfter + s.charsAfter }), { strings: 0, stringsAfter: 0, sentences: 0, sentencesAfter: 0, chars: 0, charsAfter: 0 });

const json = {
  _meta: {
    brief: 'TXT1a 문구 다이어트 감사(2026-12-28). 키 = <파일>#<경로/ID>. action: keep|trim|rewrite|delete|info-only. after=null 은 삭제(빈 문자열/필드 제거). 코드 문구 키는 <파일>#L<줄> + 식별자.',
    scope: 'v2 가 읽는 데이터(data/v2/*.json)와 공유 파일(data/flavor.json·data/lore.json·data/bosses.json lines)·클라이언트 문구. v1 전용(data/coins|relics|enemies|events|species|items|keywords|achievements|acts|help.json, flavor.tips, src/client/battle/*(v1), tutorial/battle_copy.js, explain/concepts.js BATTLE·STATUS)은 동결로 제외.',
    howToApply: '1) 데이터 키: before 와 현재 값이 같을 때만 after 로 치환(delete 는 빈 문자열이 아니라 필드 삭제 — 스키마가 필수면 ""). 2) 코드 키: 줄 번호는 2026-12-28 기준이라 식별자(원문 일부)로 다시 찾는다. 3) 적용 뒤 tools/v2_content_check.mjs·tools/v2_text_check.mjs·npm test.',
    stats: { pools: stat, totals, actionCounts: actions, patternCounts: pat, byFile },
  },
  _keepExemplars: KEEP_EXEMPLARS,
  uiNeeds: UI_NEEDS,
  ...out,
};
fs.writeFileSync(path.join(ROOT, 'data', 'text_diet.json'), JSON.stringify(json, null, 1) + '\n');
console.log(JSON.stringify({ totals, actions, pat, entries: Object.keys(out).length }, null, 1));
for (const [name, s] of Object.entries(stat)) console.log(`${name}\t${s.strings}→${s.stringsAfter} 문구\t${s.sentences}→${s.sentencesAfter} 문장(${Math.round((1 - s.sentencesAfter / s.sentences) * 100)}%↓)\t${s.chars}→${s.charsAfter} 자(${Math.round((1 - s.charsAfter / s.chars) * 100)}%↓)\tdel ${s.delete} trim ${s.trim} rw ${s.rewrite} info ${s['info-only']} keep ${s.keep}`);
