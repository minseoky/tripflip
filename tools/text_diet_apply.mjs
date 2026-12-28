// TXT1c: 문구 다이어트 spec(data/text_diet*.json)을 데이터·코드에 적용한다.
//   node tools/text_diet_apply.mjs [--dry-run] [--report out/txt1c/apply_report.json] [--only data|code]
// - 멱등: 이미 after 인 키는 "already", before 도 after 도 아니면 "mismatch"(적용 안 함, 목록 보고).
// - 샤드(text_diet_new_*)가 같은 키의 text_diet.json 판정을 덮어쓴다. 샤드끼리 after 가 다르면 conflict 로 보고.
// - v1 동결 파일(data/bosses.json 등)은 건드리지 않는다(FROZEN).
import fs from 'fs';

const argv = process.argv.slice(2);
const DRY = argv.includes('--dry-run');
const ri = argv.indexOf('--report');
const REPORT = ri >= 0 ? argv[ri + 1] : null;
const oi = argv.indexOf('--only');
const ONLY = oi >= 0 ? argv[oi + 1] : null;

const SPECS = [
  'text_diet', 'text_diet_new_TXT1b1_events', 'text_diet_new_TXT1b2_coins_relics',
  'text_diet_new_TXT1b3_world', 'text_diet_new_TXT1b4_code_strings',
];
const FROZEN = new Set(['data/bosses.json']);
// 첫 경로 토막이 ID 인 파일 → 배열이 든 최상위 키
const ID_LISTS = {
  'data/v2/coins.json': 'coins', 'data/v2/relics.json': 'relics', 'data/v2/events.json': 'events',
  'data/v2/enemies.json': 'enemies', 'data/v2/bosses.json': 'bosses', 'data/v2/species.json': 'species',
  'data/v2/items.json': 'items', 'data/v2/keywords.json': 'keywords', 'data/v2/acts.json': 'acts',
  'data/v2/achievements.json': 'achievements',
};

// ---- spec 병합 ----
const merged = new Map(); // key -> {entry, src}
const conflicts = [];
for (const s of SPECS) {
  const j = JSON.parse(fs.readFileSync(`data/${s}.json`, 'utf8'));
  for (const [k, e] of Object.entries(j)) {
    if (k.startsWith('_') || k === 'uiNeeds' || !e || typeof e !== 'object' || !('action' in e)) continue;
    const prev = merged.get(k);
    if (prev && prev.src !== 'text_diet' && s !== 'text_diet' && JSON.stringify(prev.entry.after) !== JSON.stringify(e.after)) {
      conflicts.push({ key: k, a: prev.src, b: s });
    }
    merged.set(k, { entry: e, src: s });
  }
}

const out = { applied: [], already: [], mismatch: [], manual: [], frozen: [], conflicts, keep: 0 };
const files = {}; // path -> {raw, json}
const load = (f) => files[f] ??= { raw: fs.readFileSync(f, 'utf8'), json: f.endsWith('.json') ? JSON.parse(fs.readFileSync(f, 'utf8')) : null, dirty: false };

function tokens(p) {
  // a.b[0].c  → ['a','b',0,'c']; 해석 불가 토막(*, .., [], 중괄호, 공백)이 있으면 null
  if (/[*{}\s·]|\.\.|\[\]/.test(p)) return null;
  const t = [];
  for (const m of p.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) t.push(m[2] !== undefined ? Number(m[2]) : m[1]);
  return t;
}

function resolveRoot(file, t) {
  const L = ID_LISTS[file];
  const { json } = load(file);
  if (!L) return { node: json, rest: t };
  const arr = json[L];
  const hit = arr.find((x) => x.id === t[0]);
  if (!hit) return null;
  return { node: hit, rest: t.slice(1) };
}

// ---- 데이터 키 ----
const arrayDeletes = new Map(); // container(array) -> Set(index)
function applyData(key, e, file, path) {
  const t = tokens(path);
  if (!t) return out.manual.push({ key, why: '경로 해석 불가(와일드카드·범위)' });
  const r = resolveRoot(file, t);
  if (!r || !r.rest.length) return out.manual.push({ key, why: 'ID/경로 없음' });
  let node = r.node;
  for (const s of r.rest.slice(0, -1)) { node = node?.[s]; if (node == null) return out.manual.push({ key, why: '경로 끊김' }); }
  const last = r.rest.at(-1);
  const isArr = Array.isArray(node);
  let idx = last;
  let cur = node[last];
  const before = e.before; const after = e.after;
  const same = (a, b) => (a ?? null) === (b ?? null);
  if (isArr) {
    // 인덱스가 밀렸을 수 있으니 값으로도 찾는다
    if (!(typeof cur === 'string' && cur === before)) {
      const bi = node.indexOf(before);
      if (bi >= 0) { idx = bi; cur = node[bi]; }
      else if (after != null && node.includes(after)) return out.already.push(key);
      else if (after == null && before != null && bi < 0 && !(typeof cur === 'string' && cur === before)) {
        // 이미 삭제됐거나 그새 바뀜: 현재 인덱스 값이 있으면 mismatch, 없으면 already
        if (cur === undefined) return out.already.push(key);
      }
    }
  }
  if (cur === undefined && !isArr) {
    // 필드가 이미 제거됨
    if (after == null) return out.already.push(key);
    return out.mismatch.push({ key, current: null, before, after });
  }
  if (after != null && same(cur, after)) return out.already.push(key);
  if (!same(cur, before)) return out.mismatch.push({ key, current: cur, before, after });
  // 적용
  if (after == null) {
    if (isArr) { if (!arrayDeletes.has(node)) arrayDeletes.set(node, new Set()); arrayDeletes.get(node).add(idx); }
    else delete node[last];
  } else node[isArr ? idx : last] = after;
  load(file).dirty = true;
  out.applied.push(key);
}

// ---- 코드 키: 리터럴 치환 ----
function applyCode(key, e, file) {
  if (!fs.existsSync(file)) return out.manual.push({ key, why: '파일 없음' });
  const f = load(file);
  const { before, after } = e;
  if (before == null || typeof before !== 'string' || (after != null && typeof after !== 'string')) return out.manual.push({ key, why: '비문자열 before/after' });
  const variants = (s) => [...new Set([s, s.replace(/\n/g, '\\n'), s.replace(/'/g, "\\'"), s.replace(/\n/g, '\\n').replace(/'/g, "\\'"), s.replace(/`/g, '\\`')])];
  if (after != null) {
    const av = variants(after);
    if (av.some((a) => a !== before && f.raw.includes(a)) && !variants(before).some((b) => f.raw.includes(b))) return out.already.push(key);
  }
  if (after == null) return out.manual.push({ key, why: '코드 문구 삭제는 수동(구조 의존)' });
  const bv = variants(before);
  const hits = bv.filter((b) => f.raw.includes(b));
  if (!hits.length) return out.mismatch.push({ key, current: '(리터럴 없음)', before, after, note: '코드에서 before 를 못 찾음 — 수동 확인' });
  const b = hits[0];
  const count = f.raw.split(b).length - 1;
  if (count !== 1) return out.manual.push({ key, why: `before 가 ${count}곳에 있음 — 수동` });
  const a = variants(after)[variants(before).indexOf(b)] ?? after;
  f.raw = f.raw.replace(b, () => a);
  f.dirty = true;
  out.applied.push(key);
}

for (const [key, { entry: e }] of merged) {
  const [file, path] = key.split('#');
  if (e.action === 'keep' || (e.action === 'info-only' && e.before === e.after)) { out.keep++; continue; }
  if (e.before === e.after && e.after != null) { out.keep++; continue; }
  if (FROZEN.has(file)) { out.frozen.push(key); continue; }
  if (file.startsWith('src/')) { if (ONLY !== 'data') applyCode(key, e, file); continue; }
  if (ONLY === 'code') continue;
  if (!fs.existsSync(file)) { out.manual.push({ key, why: '파일 없음' }); continue; }
  if (e.before == null || (typeof e.before === 'string' && /^\(.*\)$/.test(e.before) && e.before.length < 40)) { out.manual.push({ key, why: '설계 메모/비문구' }); continue; }
  applyData(key, e, file, path);
}

// 배열 삭제 확정(큰 인덱스부터)
for (const [arr, set] of arrayDeletes) for (const i of [...set].sort((a, b) => b - a)) arr.splice(i, 1);

if (!DRY) {
  for (const [f, v] of Object.entries(files)) {
    if (!v.dirty) continue;
    fs.writeFileSync(f, v.json ? JSON.stringify(v.json, null, 2) + '\n' : v.raw);
  }
}
const sum = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Array.isArray(v) ? v.length : v]));
console.log(DRY ? '[dry-run]' : '[applied]', JSON.stringify(sum));
if (REPORT) { fs.mkdirSync(REPORT.replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(REPORT, JSON.stringify(out, null, 1)); }
