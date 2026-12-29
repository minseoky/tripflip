// FX64 배정표 검사: data/v2/hit_fx.json 을 파싱하고 docs/HIT_FX.md §9 스키마·전수 가드를 검사한다.
//  - 적 대상 피해 연산(if/then/else·repeat 재귀)이 있는 모든 코인·유물·소모품이 배정됐는가(미배정 0)
//  - fx 가 archetypes 에 있는가, tone 이 그 원형의 tones 에 있는가, pitch 는 정수 −12..12 인가
//  - 면 분리 항목(H/T)은 피해가 있는 면만 가지고 피해 면을 빠뜨리지 않는가
//  - 모르는 id(코인·유물·소모품에 없는 키)가 없는가
//  - 분포표: 원형별 코인 수·면 수·전체 대상 면 수, 종족별 원형 수
// 사용: node tools/hit_fx_check.mjs [--json] [--quiet]   종료 코드: 오류 있으면 1
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'v2', `${f}.json`), 'utf8'));

export function damageFaces(effs, out = []) {
  for (const e of effs || []) {
    if (e.op === 'damage' && (e.target ?? 'enemy') !== 'player') out.push(e);
    if (e.op === 'if') { damageFaces(e.then, out); damageFaces(e.else, out); }
    if (e.op === 'repeat') damageFaces(e.effects, out);
  }
  return out;
}

/** 코인 → { H: [효과…], T: [효과…] }(피해 면만). */
export function coinDamage(c) {
  const out = {};
  for (const f of ['H', 'T']) {
    const face = c.faces && c.faces[f];
    if (!face) continue;
    const l = damageFaces([...(face.instant || []), ...(face.payout || [])]);
    if (l.length) out[f] = l;
  }
  return out;
}

export function checkHitFx({ table, coins, relics, items }) {
  const errors = [];
  const warns = [];
  const arch = table.archetypes || {};
  const isEntry = (v) => v && typeof v === 'object' && typeof v.fx === 'string';
  const checkEntry = (where, v) => {
    if (!isEntry(v)) { errors.push(`${where}: { fx } 가 아님`); return; }
    if (!arch[v.fx]) errors.push(`${where}: 모르는 원형 '${v.fx}'`);
    else if (v.tone != null && !(arch[v.fx].tones || []).includes(v.tone)) errors.push(`${where}: 원형 '${v.fx}' 에 없는 tone '${v.tone}'`);
    if (v.pitch != null && !(Number.isInteger(v.pitch) && v.pitch >= -12 && v.pitch <= 12)) errors.push(`${where}: pitch 는 정수 −12..12 (${v.pitch})`);
    for (const k of Object.keys(v)) if (!['fx', 'tone', 'pitch'].includes(k)) errors.push(`${where}: 모르는 키 '${k}'`);
  };
  if (!arch[table.default || 'default']) errors.push(`default 원형 '${table.default}' 이 archetypes 에 없음`);
  for (const [id, a] of Object.entries(arch)) { if (!Array.isArray(a.tones) || !a.tones.length) errors.push(`archetypes.${id}: tones 배열 필요`); if (typeof a.name !== 'string') errors.push(`archetypes.${id}: name 필요`); }

  // 코인 전수
  const stats = {}; // fx → { coins:Set, faces, all, species:{} }
  const bump = (fx, id, allTarget, species) => { const s = (stats[fx] ||= { coins: new Set(), faces: 0, all: 0, species: {} }); s.coins.add(id); s.faces++; if (allTarget) s.all++; s.species[species || '-'] = (s.species[species || '-'] || 0) + 1; };
  const dmgCoins = [];
  let faceTotal = 0;
  for (const c of coins) {
    const faces = coinDamage(c);
    const fk = Object.keys(faces);
    if (!fk.length) { if (table.coins[c.id]) warns.push(`coins.${c.id}: 적 피해 면이 없는 코인에 배정(무해)`); continue; }
    dmgCoins.push(c.id);
    faceTotal += fk.length;
    const v = table.coins[c.id];
    if (!v) { errors.push(`coins.${c.id}(${c.name}): 미배정 — 피해 면 ${fk.join('/')}`); continue; }
    if (c.curse && v.fx !== 'hex' && !(v.H || v.T)) warns.push(`coins.${c.id}: 저주 코인은 hex 원형 권장(현재 ${v.fx})`);
    const split = !isEntry(v) && (v.H || v.T);
    if (split) {
      for (const k of Object.keys(v)) { if (!['H', 'T'].includes(k)) errors.push(`coins.${c.id}: 면 분리 항목은 H/T 키만 (${k})`); else if (!faces[k]) errors.push(`coins.${c.id}.${k}: 피해가 없는 면에 배정`); else checkEntry(`coins.${c.id}.${k}`, v[k]); }
      for (const k of fk) if (!v[k]) errors.push(`coins.${c.id}.${k}: 피해 면 미배정`);
      for (const k of fk) if (v[k] && isEntry(v[k])) bump(v[k].fx, c.id, faces[k].some((e) => e.target === 'allEnemies'), c.species);
    } else {
      checkEntry(`coins.${c.id}`, v);
      if (isEntry(v)) for (const k of fk) bump(v.fx, c.id, faces[k].some((e) => e.target === 'allEnemies'), c.species);
    }
  }
  const coinIds = new Set(coins.map((c) => c.id));
  for (const id of Object.keys(table.coins)) if (!coinIds.has(id)) errors.push(`coins.${id}: coins.json 에 없는 id`);

  // 유물·소모품 전수
  const dmgRelics = [];
  for (const r of relics) {
    const l = [];
    for (const t of r.triggers || []) damageFaces(t.effects, l);
    if (r.manual) damageFaces(r.manual.effects, l);
    if (!l.length) { if (table.relics[r.id]) warns.push(`relics.${r.id}: 적 피해 없는 유물에 배정(무해)`); continue; }
    dmgRelics.push(r.id);
    const v = table.relics[r.id];
    if (!v) { errors.push(`relics.${r.id}(${r.name}): 미배정`); continue; }
    checkEntry(`relics.${r.id}`, v);
    if (isEntry(v)) bump(v.fx, r.id, l.some((e) => e.target === 'allEnemies'), 'relic');
  }
  for (const id of Object.keys(table.relics)) if (!relics.some((r) => r.id === id)) errors.push(`relics.${id}: relics.json 에 없는 id`);
  const dmgItems = [];
  for (const it of items) {
    const l = damageFaces(it.effects);
    if (!l.length) { if (table.items[it.id]) warns.push(`items.${it.id}: 적 피해 없는 소모품에 배정(무해)`); continue; }
    dmgItems.push(it.id);
    const v = table.items[it.id];
    if (!v) { errors.push(`items.${it.id}(${it.name}): 미배정`); continue; }
    checkEntry(`items.${it.id}`, v);
    if (isEntry(v)) bump(v.fx, it.id, l.some((e) => e.target === 'allEnemies'), 'item');
  }
  for (const id of Object.keys(table.items)) if (!items.some((it) => it.id === id)) errors.push(`items.${id}: items.json 에 없는 id`);
  for (const [k, v] of Object.entries(table.kinds || {})) checkEntry(`kinds.${k}`, v);
  for (const [k, v] of Object.entries(table.faces || {})) { if (k !== 'J') errors.push(`faces.${k}: J 만 허용`); checkEntry(`faces.${k}`, v); }

  // 분포 규칙(§9.3): 코인 면 기준 한 원형이 전체의 15% 를 넘거나 3면 미만이면 경고(기본 원형 제외)
  for (const [fx, s] of Object.entries(stats)) {
    if (fx === 'default') continue;
    if (s.faces > faceTotal * 0.15) warns.push(`원형 '${fx}' 면 ${s.faces} > 15%(${Math.floor(faceTotal * 0.15)}) — 분포 쏠림`);
    if (s.faces < 3) warns.push(`원형 '${fx}' 면 ${s.faces} < 3 — 너무 드묾`);
  }
  for (const id of Object.keys(arch)) if (id !== 'default' && !stats[id]) warns.push(`원형 '${id}' 를 쓰는 항목이 없음`);

  return { errors, warns, stats, dmgCoins, dmgRelics, dmgItems, faceTotal, assigned: dmgCoins.filter((id) => table.coins[id]).length + dmgRelics.filter((id) => table.relics[id]).length + dmgItems.filter((id) => table.items[id]).length };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const table = rd('hit_fx');
  const coins = rd('coins').coins;
  const relics = rd('relics').relics;
  const items = rd('items').items;
  const r = checkHitFx({ table, coins, relics, items });
  const total = r.dmgCoins.length + r.dmgRelics.length + r.dmgItems.length;
  if (args.has('--json')) {
    console.log(JSON.stringify({ errors: r.errors, warns: r.warns, total, assigned: r.assigned, faces: r.faceTotal, stats: Object.fromEntries(Object.entries(r.stats).map(([k, s]) => [k, { coins: s.coins.size, faces: s.faces, all: s.all, species: s.species }])) }, null, 1));
  } else {
    console.log(`피해 연산 항목 ${total}(코인 ${r.dmgCoins.length} · 유물 ${r.dmgRelics.length} · 소모품 ${r.dmgItems.length}) / 배정 ${r.assigned} / 미배정 ${total - r.assigned} / 코인 피해 면 ${r.faceTotal}`);
    if (!args.has('--quiet')) {
      console.log('\n| 원형 | 항목 수 | 면 수 | 전체 대상 면 | 종족 분포 |\n|---|---|---|---|---|');
      const order = Object.keys(table.archetypes);
      for (const fx of order) { const s = r.stats[fx]; if (!s) continue; console.log(`| ${fx}(${table.archetypes[fx].name}) | ${s.coins.size} | ${s.faces} | ${s.all} | ${Object.entries(s.species).map(([k, v]) => `${k.replace('SP_', '')} ${v}`).join(' · ')} |`); }
    }
    for (const w of r.warns) console.log(`[경고] ${w}`);
    for (const e of r.errors) console.log(`[오류] ${e}`);
    console.log(r.errors.length ? `오류 ${r.errors.length}` : '오류 0');
  }
  process.exit(r.errors.length ? 1 : 0);
}
