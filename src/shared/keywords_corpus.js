// 게임 규칙 텍스트 말뭉치(순수): 키워드 사전 전수 검사·후보 탐색용. 플레이버·대사는 제외하고 "규칙을 설명하는" 문자열만 모은다.
// load(파일명) → 파싱된 JSON 을 돌려주는 함수를 받는다(Node 는 fs, 브라우저는 fetch 캐시).

/** [{ src, id, field, text }] */
export function collectGameTexts(load) {
  const out = [];
  const add = (src, id, field, text) => { if (typeof text === 'string' && text) out.push({ src, id, field, text }); };

  for (const c of load('coins.json').coins) {
    for (const f of Object.keys(c.faces || {})) add('coin', c.id, `faces.${f}`, c.faces[f].text);
    for (const f of Object.keys(c.up || {})) add('coin', c.id, `up.${f}`, c.up[f].text);
  }
  for (const r of load('relics.json').relics) {
    add('relic', r.id, 'text', r.text);
    if (r.manual) add('relic', r.id, 'manual', r.manual.label);
  }
  for (const i of load('items.json').items) add('item', i.id, 'text', i.text);
  for (const e of load('enemies.json').enemies) {
    add('enemy', e.id, 'mechanic', e.mechanic);
    if (e.vibe) add('enemy', e.id, 'vibe', e.vibe.text);
  }
  for (const b of load('bosses.json').bosses) {
    add('boss', b.id, 'mechanic', b.mechanic);
    if (b.vibe) add('boss', b.id, 'vibe', b.vibe.text);
  }
  for (const ev of load('events.json').events) {
    for (const ch of ev.choices || []) add('event', ev.id, 'choice', ch.label);
  }
  for (const s of load('species.json').species) add('species', s.id, 'desc', s.desc);
  for (const a of load('achievements.json').achievements) add('achievement', a.id, 'text', a.text);
  const acts = load('acts.json');
  for (const d of acts.doses || []) add('dose', d.id, 'text', d.text);
  return out;
}
