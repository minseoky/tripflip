import fs from 'node:fs';
const f = 'src/client/meta/model.js';
let s = fs.readFileSync(f, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a); s = s.replace(a, () => b); };
rep("  { id: 'species', label: '종족' },\n  { id: 'achievements'", "  { id: 'species', label: '종족' },\n  { id: 'events', label: '이벤트' },\n  { id: 'achievements'");
rep("  if (tab === 'species') {\n    return content.listSpecies()", `  if (tab === 'events') {
    // CX1: 방문한 이벤트만 — 미발견 항목·총량은 만들지 않는다(숨은 콘텐츠 존재 비노출)
    const got = save.codex.events ?? [];
    return content.listEvents().filter((e) => got.includes(e.id)).map((e) => ({
      id: e.id, tab, name: e.name, group: 'event', discovered: true, locked: false, lockText: '', art: e.art, ref: e, pick: pickOf(save, e.id),
    }));
  }
  if (tab === 'species') {
    return content.listSpecies()`);
rep('/** 완성률:', `const pickOf = (save, id) => { const n = save.codex.evPick && save.codex.evPick[id]; return Number.isInteger(n) ? n : null; };

/** 이벤트 도감 상세: { situation(한 줄 상황), pickLabel, result }. 고른 선택지를 모르면(옛 기록) pickLabel·result 는 ''. */
export function eventRecap(ev, pick) {
  const situation = (ev.text && ev.text[ev.text.length - 1]) || '';
  const ch = Number.isInteger(pick) ? ev.choices[pick] : null;
  if (!ch) return { situation, pickLabel: '', result: '' };
  const result = ch.resultText || (ch.chance && ch.chance.resultText) || '';
  return { situation, pickLabel: ch.label, result };
}

/** 완성률:`);
fs.writeFileSync(f, s);
