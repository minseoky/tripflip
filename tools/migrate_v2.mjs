// Rules v2 데이터 이전 도구(D1): data/*.json → data/v2/*.json (+ data/v2/MANUAL.md). 결정적(같은 입력 → 같은 출력).
// 사용: node tools/migrate_v2.mjs [--out <dir>] [--force-overwrite-canonical]
// ⚠ D2(2026-12-28) 이후 data/v2/*.json 이 정본이다(코인 풀 확장분이 직접 들어 있다). 이 도구는 "v1→v2 일회성" 이전 도구이므로
//   기본 출력은 out/migrate_v2/ 이고, data/v2 에 쓰려면 --force-overwrite-canonical 이 필요하다(새 코인·시작 주머니·유물이 사라진다).
// 순서: migrateContentV2(자동 변환 + 수동 32건의 자동 대체값) → data/v2/manual_resolved.json 덮어쓰기(applyResolved) → 파일 쓰기.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrateContentV2, applyResolved } from '../src/shared/v2/migrate.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const OUT = path.join(DATA, 'v2'); // 입력(manual_resolved·text_resolved·PRESERVE)과 정본 위치
const DEFAULT_OUT = path.join(ROOT, 'out', 'migrate_v2');
const WRITE_KEYS = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help'];

function loadRaw() {
  const raw = {};
  for (const name of fs.readdirSync(DATA).sort()) {
    if (!name.endsWith('.json')) continue;
    raw[name.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));
  }
  return raw;
}
const j = (x) => `${JSON.stringify(x, null, 2)}\n`;

// M1 문구 오버레이(같은 문법) — manual_resolved 다음에 덮어쓴다.
const TEXT_FILE = path.join(OUT, 'text_resolved.json');
// data/v2 에서 직접 관리하는 항목(CUR1 저주 코인): 재생성해도 파일에 있는 것을 그대로 둔다.
export const PRESERVE = { coins: ['CUR_lead_slug', 'CUR_bad_vibe'] };

export function runMigration() {
  const raw = loadRaw();
  const auto = migrateContentV2(raw);
  const resolved = JSON.parse(fs.readFileSync(path.join(OUT, 'manual_resolved.json'), 'utf8'));
  let { content, applied } = applyResolved(auto.content, resolved);
  let textApplied = [];
  if (fs.existsSync(TEXT_FILE)) {
    const t = applyResolved(content, JSON.parse(fs.readFileSync(TEXT_FILE, 'utf8')));
    content = t.content;
    textApplied = t.applied;
  }
  const preserved = [];
  for (const [kind, ids] of Object.entries(PRESERVE)) {
    const f = path.join(OUT, `${kind}.json`);
    if (!fs.existsSync(f) || !content[kind]) continue;
    const cur = JSON.parse(fs.readFileSync(f, 'utf8'))[kind] || [];
    for (const id of ids) {
      const e = cur.find((x) => x.id === id);
      const i = content[kind][kind].findIndex((x) => x.id === id);
      if (e && i >= 0) { content[kind][kind][i] = e; preserved.push(`${kind}/${id}`); }
    }
  }
  return { raw, auto, content, applied, resolved, textApplied, preserved };
}

// ---- MANUAL.md
function v1Summary(raw, kind, id) {
  const x = raw[kind][kind].find((e) => e.id === id);
  if (kind === 'coins') {
    const t = (f) => (x.faces[f] ? x.faces[f].text : '-');
    return `앞 ${t('H')} / 뒤 ${t('T')}${x.faces.E ? ` / 가장자리 ${x.faces.E.text}` : ''}${x.retain ? ' (보유)' : ''}`;
  }
  if (kind === 'relics' || kind === 'items') return x.text;
  if (kind === 'species') return x.desc;
  if (kind === 'enemies' || kind === 'bosses') return `${x.vibe ? `[${x.vibe.text}] ` : ''}${x.mechanic}`;
  if (kind === 'events') return x.choices.map((c, i) => `(${i + 1}) ${c.label}`).join(' · ');
  return '';
}
function v2Summary(content, kind, id) {
  const x = content[kind][kind].find((e) => e.id === id);
  if (kind === 'coins') return `앞 ${x.faces.H.text} / 뒤 ${x.faces.T.text}${x.up ? ` ⇒ 강화 앞 ${x.up.H ? x.up.H.text : '-'} / 뒤 ${x.up.T ? x.up.T.text : '-'}` : ''} [${x.type}]`;
  if (kind === 'relics' || kind === 'items') return x.text;
  if (kind === 'species') return x.desc;
  if (kind === 'enemies' || kind === 'bosses') return `${x.vibe ? `[${x.vibe.text}] ` : ''}${x.mechanic}`;
  if (kind === 'events') return x.choices.map((c, i) => `(${i + 1}) ${c.label}`).join(' · ');
  return '';
}
const REASON_TEXT = {
  callIdentity: '콜·예지가 정체성인 코인', vision: '비전 코인(비전 → 즉시 효과)', retain: '보유(retain) 코인', relicRedesign: '콜·예지·공명 보너스 기반 유물 재설계',
  oracleItem: '예지 소모품', reactiveLuck: '적 reactive 의 playerLuck', eventTerm: '이벤트의 예지·혼미·안전선·리포지', species: '종족 패시브(전부 수동)',
};
export function buildManualMd({ raw, auto, content, resolved }) {
  const lines = [
    '# data/v2 수동 이전 항목 (자동 생성 — tools/migrate_v2.mjs)', '',
    `수동 ${auto.manual.length}건(MANUAL_EXPECTED). 각 항목은 \`data/v2/manual_resolved.json\` 의 대체안으로 엔진이 돌아간다. **needsReview** 는 정체성이 걸려 문구·수치를 다듬어야 한다(M1 2026-12-28 검수 완료 → 전부 해제, 근거는 각 note 와 \`docs/V2_TEXT_REVIEW.md\`).`,
    `그 다음 \`data/v2/text_resolved.json\`(M1 문구 오버레이)을 같은 문법으로 덮어쓰고, \`PRESERVE\`(${Object.entries(PRESERVE).map(([k, v]) => `${k}: ${v.join(', ')}`).join('; ')})는 data/v2 파일의 것을 그대로 둔다.`, '',
    '| 종류 | ID | 이유 | needsReview |', '|---|---|---|---|',
  ];
  const patch = (m) => (resolved[m.kind] || {})[m.id];
  for (const m of auto.manual) lines.push(`| ${m.kind} | ${m.id} | ${m.reason}(${REASON_TEXT[m.reason] || ''}) | ${patch(m) && patch(m).needsReview ? '✔' : ''} |`);
  lines.push('');
  for (const m of auto.manual) {
    const p = patch(m);
    lines.push(`## ${m.kind}/${m.id} — ${m.reason}`, '', `- 현행(v1): ${v1Summary(raw, m.kind, m.id)}`, `- 적용된 v2: ${v2Summary(content, m.kind, m.id)}`);
    lines.push(`- 권장·메모: ${p ? p.note : '(대체안 없음)'}${p && p.needsReview ? ' **[needsReview]**' : ''}`, '');
  }
  const samples = auto.warnings.filter((w) => w.code === 'SAME_SHAPE');
  if (samples.length) {
    const groups = [...new Set(samples.map((w) => w.msg))];
    lines.push('## 수동 권장(필수 아님) — 구조가 같은 코인 그룹', '');
    for (const g of groups) lines.push(`- ${g}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function resolveOutDir(argv) {
  const i = argv.indexOf('--out');
  const dir = path.resolve(i >= 0 && argv[i + 1] ? argv[i + 1] : DEFAULT_OUT);
  if (dir === OUT && !argv.includes('--force-overwrite-canonical')) {
    throw new Error('data/v2 는 정본이다(D2 코인 풀 확장 이후). 덮어쓰려면 --force-overwrite-canonical, 아니면 --out <다른 디렉터리>.');
  }
  return dir;
}

function main() {
  const outDir = resolveOutDir(process.argv.slice(2));
  const r = runMigration();
  fs.mkdirSync(outDir, { recursive: true });
  for (const k of WRITE_KEYS) if (r.content[k] !== undefined) fs.writeFileSync(path.join(outDir, `${k}.json`), j(r.content[k]));
  fs.writeFileSync(path.join(outDir, 'MANUAL.md'), buildManualMd(r));
  const missing = r.auto.manual.filter((m) => !r.applied.some((a) => a.kind === m.kind && a.id === m.id));
  const byCode = {};
  for (const w of r.auto.warnings) byCode[w.code] = (byCode[w.code] || 0) + 1;
  const stats = {
    counts: r.auto.counts, manual: r.auto.manual.length, resolvedApplied: r.applied.length, needsReview: r.applied.filter((a) => a.needsReview).length,
    textApplied: r.textApplied.length, preserved: r.preserved,
    manualWithoutResolved: missing.map((m) => `${m.kind}/${m.id}`), warnings: byCode,
  };
  console.log(JSON.stringify(stats, null, 2));
  if (missing.length) process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
