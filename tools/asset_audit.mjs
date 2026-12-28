// ART1 — 에셋 참조 ↔ 매니페스트 ↔ 파일 전수 대조.
//   node tools/asset_audit.mjs            요약 + 폴백 박스로 보일 것/파일 없음/ID 오타 목록
//   node tools/asset_audit.mjs --md       docs/ASSET_GAPS.md 의 표 본문(마크다운)을 stdout 으로
// 모듈: auditAssets(root) → { rows, unknownIds, pendingRefs, missingFile, fallbackBox }
//  - 참조 출처: ① data/v2/*.json 의 art·sprite·portrait 필드(+종족·보스·코인 파생 ID) ② src/client 문자열 리터럴 ③ 클라이언트의 ID 조립 규칙(coinrender.assetIdFor)
//  - fallbackBox = 참조되는데 파일이 없고(pending 포함) INTENDED_FALLBACK 에도 없는 것 = 화면에 폴백으로 보일 것(0 이어야 한다)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetIdFor, emblemAssetId } from '../src/client/coinrender.js';

// 의도된 폴백(공용 실루엣으로 표시해도 되는 것) — 새로 넣을 때는 사유를 적는다.
export const INTENDED_FALLBACK = {};

const SCREEN = {
  alien: '전투(적)·도감', boss: '보스 전투·도감', event: '이벤트 장면', relic: '상점·유물 목록·전투 HUD·보상·종족 선택', portrait: '상점 주인·보스 컷·초상',
  species: '타이틀·허브·종족 선택', consum: '상점·소모품 칸', coin: '주머니·전투·상점·도감', icon: '전역(상태·의도·노드·재화)', ui: '전역 UI', fx: '전투 이펙트', bg: '배경', logo: '타이틀',
};
const ART_KEYS = new Set(['art', 'sprite', 'portrait']);
const ID_RE = /^(alien|event|relic|boss|portrait|species|consum|icon|ui|fx|logo|bg)_[a-z0-9_]+$/;
// 데이터에 있지만 에셋 ID 가 아닌 것(데이터 라벨·파생 접두): 오타 후보에서 제외
// (portrait_octo_dealer 는 데이터 라벨, bg_actN 은 배경 접두, ui_* 4종은 설명 스케줄 키, ui_bar 는 슬라이스 접두, boss_vibe 는 툴팁 키)
const NON_ASSET = new Set(['portrait_octo_dealer', 'bg_act1', 'bg_act2', 'bg_act3', 'bg_final', 'ui_streak_label', 'ui_bust_badge', 'ui_symbol_guide', 'ui_next_goal', 'ui_tip_detail', 'ui_double_tap', 'ui_bar', 'boss_vibe']);

function walkJson(v, cb, key = '') {
  if (typeof v === 'string') cb(v, key);
  else if (Array.isArray(v)) v.forEach((x) => walkJson(x, cb, key));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walkJson(x, cb, k);
}
function listFiles(dir, ext, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, ext, out);
    else if (ext.some((x) => p.endsWith(x))) out.push(p);
  }
  return out;
}
const readJson = (root, f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));

export function auditAssets(root = '.') {
  const manifest = readJson(root, 'data/assets_manifest.json');
  const byId = new Map(manifest.assets.map((a) => [a.id, a]));
  const fileOk = (a) => !!a.file && fs.existsSync(path.join(root, a.file.replace(/^\//, '')));
  const refs = new Map(); // id → Set(출처)
  const add = (id, src) => { if (!refs.has(id)) refs.set(id, new Set()); refs.get(id).add(src); };

  // ① 콘텐츠 데이터(v2 = 실제 플레이 경로, 1차 = 구 규칙 폴백 경로)
  for (const dir of ['data/v2', 'data']) {
    for (const f of fs.readdirSync(path.join(root, dir))) {
      if (!f.endsWith('.json') || /manifest|slop|text_diet|resolved|spec|keywords|help|tips|tuning|concepts|manual/.test(f)) continue;
      let j;
      try { j = readJson(root, `${dir}/${f}`); } catch { continue; }
      walkJson(j, (s, k) => { if (ART_KEYS.has(k) && ID_RE.test(s) && !NON_ASSET.has(s)) add(s, `${dir}/${f}`); });
    }
  }
  // ② 클라이언트 코드 문자열 리터럴
  for (const f of listFiles(path.join(root, 'src/client'), ['.js'])) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/['"`]((?:alien|event|relic|boss|portrait|species|consum|icon|ui|fx|logo)_[a-z0-9_]+)['"`]/g)) if (!NON_ASSET.has(m[1])) add(m[1], path.relative(root, f));
  }
  // ③ 조립 규칙: 종족(스프라이트·초상·시작 유물)·보스 초상·코인 두 면 엠블럼
  const v2 = (n) => readJson(root, `data/v2/${n}.json`);
  for (const sp of v2('species').species) { add(assetIdFor('species', sp.id), 'assetIdFor(species)'); add(assetIdFor('portrait', sp.id), 'assetIdFor(portrait)'); }
  for (const b of v2('bosses').bosses) if (!/_(l|r|sop|alto|bass)$/.test(b.id)) add(`portrait_${b.id.replace(/^BOSS_/, '').toLowerCase()}`, 'runmap 보스 초상');
  for (const c of v2('coins').coins) for (const face of ['H', 'T']) add(emblemAssetId(c.id, face), 'coinrender.emblemAssetId');

  const rows = [];
  const unknownIds = [];
  for (const [id, srcs] of refs) {
    const a = byId.get(id);
    if (!a) { unknownIds.push({ id, srcs: [...srcs] }); continue; }
    rows.push({ id, kind: a.kind, group: a.group, source: a.source, pending: !!a.pending, file: a.file, exists: fileOk(a), srcs: [...srcs], screen: SCREEN[a.kind] || '' });
  }
  const pendingRefs = manifest.assets.filter((a) => a.pending).map((a) => ({ id: a.id, kind: a.kind, exists: fileOk(a), referenced: refs.has(a.id) }));
  const missingFile = manifest.assets.filter((a) => !a.pending && !fileOk(a)).map((a) => ({ id: a.id, kind: a.kind, file: a.file, referenced: refs.has(a.id) }));
  const fallbackBox = rows.filter((r) => (!r.exists || r.pending) && !INTENDED_FALLBACK[r.id]);
  // pending 인데 파일이 이미 있는 항목(해제 누락) — 요청을 안 하므로 폴백 박스가 보인다
  const stalePending = rows.filter((r) => r.pending && r.exists);
  return { manifest, rows, unknownIds, pendingRefs, missingFile, fallbackBox, stalePending };
}

function md(r) {
  const out = [];
  const bad = r.rows.filter((x) => !x.exists || x.pending);
  out.push(`참조되는 에셋 ${r.rows.length}종 중 폴백으로 보이는 것 ${r.fallbackBox.length}종, 매니페스트에 없는 ID ${r.unknownIds.length}종, 파일 없음 ${r.missingFile.length}종.`, '');
  if (bad.length) {
    out.push('| ID | 종류 | 상태 | 노출 화면 | 출처 |', '|---|---|---|---|---|');
    for (const x of bad) out.push(`| \`${x.id}\` | ${x.kind} | ${x.pending ? 'pending' : '파일 없음'}${x.exists ? '(파일 있음·해제 누락)' : ''} | ${x.screen} | ${x.srcs.slice(0, 2).join(', ')} |`);
  }
  for (const u of r.unknownIds) out.push(`| \`${u.id}\` | ? | 매니페스트에 없음 | — | ${u.srcs.slice(0, 2).join(', ')} |`);
  return out.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = auditAssets('.');
  if (process.argv.includes('--md')) { console.log(md(r)); process.exit(0); }
  console.log(JSON.stringify({ total: r.manifest.assets.length, referenced: r.rows.length, pending: r.pendingRefs.length, fallbackBox: r.fallbackBox.length, stalePending: r.stalePending.length, missingFile: r.missingFile.length, unknownIds: r.unknownIds.length }));
  for (const x of r.fallbackBox) console.log('FALLBACK', x.kind, x.id, x.screen);
  for (const x of r.stalePending) console.log('STALE_PENDING', x.id);
  for (const x of r.missingFile) console.log('NOFILE', x.kind, x.id, x.file, x.referenced ? '(참조됨)' : '(미참조)');
  for (const u of r.unknownIds) console.log('UNKNOWN', u.id, u.srcs.slice(0, 3).join(','));
  process.exitCode = r.fallbackBox.length || r.unknownIds.length || r.missingFile.length ? 1 : 0;
}
