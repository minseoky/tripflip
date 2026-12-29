import fs from 'node:fs';
const f = 'src/shared/save.js';
let s = fs.readFileSync(f, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a); s = s.replace(a, () => b); };
rep('const CODEX_MAX = 512;\n', `const CODEX_MAX = 512;
// CX1: 이벤트 도감 — events = 방문한 이벤트 ID 집합, evPick = { 이벤트ID: 고른 선택지 번호 0~9 }(방문한 ID 만). 선택 키: 없어도 유효(옛 세이브 호환)
const EV_PICK_MAX = 9;
const validEvPick = (p, events) => isObj(p) && Object.entries(p).every(([id, n]) => ID_RE.test(id) && Number.isInteger(n) && n >= 0 && n <= EV_PICK_MAX && events.includes(id));
`);
rep('codex: { coins: [], relics: [], items: [], enemies: [], species: [] },', 'codex: { coins: [], relics: [], items: [], enemies: [], species: [], events: [], evPick: {} },');
rep('    else for (const k of CODEX_KEYS) checkIdList(blob.codex[k], `codex.${k}`, CODEX_MAX);\n', `    else {
      for (const k of CODEX_KEYS) checkIdList(blob.codex[k], \`codex.\${k}\`, CODEX_MAX);
      if ('events' in blob.codex) checkIdList(blob.codex.events, 'codex.events', CODEX_MAX);
      if ('evPick' in blob.codex && !validEvPick(blob.codex.evPick, Array.isArray(blob.codex.events) ? blob.codex.events : [])) add('codex.evPick', 'BAD_VALUE');
    }
`);
rep('  if (isObj(copy.settings) && copy.settings.animSpeed === undefined) copy.settings.animSpeed = 1;\n  return copy;', `  if (isObj(copy.settings) && copy.settings.animSpeed === undefined) copy.settings.animSpeed = 1;
  if (isObj(copy.codex)) { copy.codex.events ??= []; copy.codex.evPick ??= {}; }
  return copy;`);
rep('  for (const k of CODEX_KEYS) out.codex[k] = union(base.codex[k], other.codex[k]);\n', `  for (const k of CODEX_KEYS) out.codex[k] = union(base.codex[k], other.codex[k]);
  out.codex.events = union(base.codex.events ?? [], other.codex.events ?? []);
  out.codex.evPick = { ...(other.codex.evPick ?? {}), ...(base.codex.evPick ?? {}) }; // 같은 이벤트면 더 새 세이브의 선택
  for (const id of Object.keys(out.codex.evPick)) if (!out.codex.events.includes(id)) delete out.codex.evPick[id];
`);
rep('  for (const id of Object.keys(prev.achievements))', `  for (const id of prev.codex.events ?? []) if (!(next.codex.events ?? []).includes(id)) add('CODEX_REMOVED', 'codex.events');
  for (const id of Object.keys(prev.achievements))`);
rep('  for (const k of CODEX_KEYS) out.codex[k] = union(out.codex[k], add[k] ?? []);\n  return out;', `  for (const k of CODEX_KEYS) out.codex[k] = union(out.codex[k], add[k] ?? []);
  if (add.events) out.codex.events = union(out.codex.events ?? [], add.events);
  if (add.evPick) {
    out.codex.evPick = { ...(out.codex.evPick ?? {}) };
    for (const [id, n] of Object.entries(add.evPick)) if (out.codex.events.includes(id)) out.codex.evPick[id] = n;
  }
  return out;`);
fs.writeFileSync(f, s);
