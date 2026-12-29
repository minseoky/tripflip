import fs from 'node:fs';
const f = 'src/client/runscreens/flow.js';
let s = fs.readFileSync(f, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a); s = s.replace(a, () => b); };
rep('  recordCodex(ctx, res.events);\n', "  recordCodex(ctx, res.events, action.type === 'eventChoice' && res.run.event ? { id: res.run.event.id, index: action.index } : null);\n");
rep('export function recordCodex(ctx, events) {', '/** pick = 방금 고른 이벤트 선택지 { id, index } — 이벤트 도감(CX1)에는 선택 번호만 남긴다. */\nexport function recordCodex(ctx, events, pick = null) {');
rep('  const enemies = [];\n  for (const e of events) {', '  const enemies = [];\n  const evs = [];\n  for (const e of events) {');
rep("    else if (e.t === 'itemGained') items.push(e.id);\n  }\n  if (coins.length || relics.length || items.length || enemies.length) ctx.state.codex({ coins, relics, items, enemies });",
"    else if (e.t === 'itemGained') items.push(e.id);\n    else if (e.t === 'eventStarted') evs.push(e.id); // CX1: 이벤트 방문 순간 영구 기록(런 안 seenEvents 와 별개)\n  }\n  const gain = { coins, relics, items, enemies };\n  if (evs.length) gain.events = evs;\n  if (pick && Number.isInteger(pick.index)) { gain.events = [...(gain.events || []), pick.id]; gain.evPick = { [pick.id]: pick.index }; }\n  if (coins.length || relics.length || items.length || enemies.length || gain.events) ctx.state.codex(gain);");
fs.writeFileSync(f, s);
