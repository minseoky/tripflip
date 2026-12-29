// FX56: 이벤트 선택지가 말하는 코인·유물·소모품 참조(순수). 정본은 `data/v2/events.json` 선택지의 `refs`
// ([{ text, coin|relic|item|cat, nth? }]: 라벨 속 구절 → 실제 id 또는 범주)와 효과(`effects`·`chance`)에서 자동으로 뽑은 목록이다.
// 범주(cat)는 "무엇이 나올지 아직 정해지지 않은 것"이라 구체 카드가 없다 — 정체를 미리 알리지 않는 설명 카드만 보여 준다(스포일러 금지).
const REL_KIND = { common: '일반', uncommon: '고급', rare: '희귀', boss: '보스', curse: '저주' };
const COIN_RARITY = { rare: '희귀', uncommon: '고급', common: '일반' };

/** 효과 하나가 가리키는 대상 → { kind:'coin'|'relic'|'item', id } | { kind:'cat', cat, count? } | null. 코인 제거·유물 잃기처럼 "내 것"을 고르는 효과는 대상이 아니다. */
export function refOfEffect(e) {
  switch (e && e.op) {
    case 'addCoin': return e.coin === 'randomCurse' ? { kind: 'cat', cat: 'coin_curse' } : { kind: 'coin', id: e.coin, ...(e.up ? { up: e.up } : {}) };
    case 'coinChoice': return { kind: 'cat', cat: e.rarity ? `coin_${e.rarity}` : 'coin_any', count: e.count ?? 3 };
    case 'transformCoin': return e.rarity ? { kind: 'cat', cat: `xform_${e.rarity}` } : null;
    case 'relic': return e.id ? { kind: 'relic', id: e.id } : { kind: 'cat', cat: `${e.rarity || (e.kind && e.kind !== 'any' ? e.kind : 'any')}_relic` };
    case 'item': return e.id ? { kind: 'item', id: e.id } : { kind: 'cat', cat: 'item_random' };
    default: return null;
  }
}

export const refKey = (r) => (r.kind === 'cat' ? `cat:${r.cat}` : `${r.kind}:${r.id}`);
/** 데이터 `refs` 항목 → 같은 모양({ kind, id|cat }). */
export const entryRef = (en) => (en.coin ? { kind: 'coin', id: en.coin } : en.relic ? { kind: 'relic', id: en.relic } : en.item ? { kind: 'item', id: en.item } : { kind: 'cat', cat: en.cat });

/** 선택지 효과(확률 분기 양쪽 포함)에서 참조 목록을 뽑는다(중복은 한 번). 반환 [{ key, kind, id|cat, count?, branch: 'sure'|'win'|'else' }]. */
export function deriveRefs(def) {
  const out = [];
  const seen = new Set();
  const add = (list, branch) => {
    for (const e of list || []) {
      const r = refOfEffect(e);
      if (!r) continue;
      const key = refKey(r);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...r, key, branch });
    }
  };
  add(def && def.effects, 'sure');
  if (def && def.chance) { add(def.chance.effects, 'win'); add(def.chance.else, 'else'); }
  return out;
}

/** 범주 이름·카드 본문(해요체, 수는 효과 데이터에서). 정체가 정해지지 않은 것은 정해지지 않았다고만 말한다. */
export function catInfo(cat, count = null) {
  const pick = (n) => (n > 1 ? `후보 ${n}장 중 하나를 골라요. 건너뛸 수도 있어요.` : '후보 한 장이 나와요. 받거나 건너뛸 수 있어요.');
  let m;
  if ((m = /^coin_(rare|uncommon)$/.exec(cat))) return { kind: 'coin', name: `${COIN_RARITY[m[1]]} 코인`, title: `${COIN_RARITY[m[1]]} 코인 고르기`, lines: [pick(count ?? 3), '어떤 코인이 나올지는 열어 봐야 알아요.'] };
  if (cat === 'coin_any') return { kind: 'coin', name: '코인 고르기', title: '코인 고르기', lines: [pick(count ?? 3), '어떤 코인이 나올지는 열어 봐야 알아요.'] };
  if (cat === 'coin_curse') return { kind: 'coin', name: '저주 코인', title: '저주 코인', lines: ['나쁜 효과가 붙은 코인이에요. 주머니에 섞여 뽑힐 때 영향을 줘요.', '어떤 저주 코인이 들어올지는 그때 정해져요.'] };
  if ((m = /^xform_(rare|uncommon)$/.exec(cat))) return { kind: 'coin', name: `${COIN_RARITY[m[1]]} 코인`, title: `${COIN_RARITY[m[1]]} 코인으로 변환`, lines: [`고른 코인이 ${COIN_RARITY[m[1]]} 코인 중 하나로 바뀌어요.`, '어떤 코인이 될지는 바뀔 때 알아요.'] };
  if (cat === 'item_random') return { kind: 'item', name: '무작위 소모품', title: '무작위 소모품', lines: ['소모품은 전투 중 한 번 쓰는 도구예요.', '어떤 소모품이 나올지는 받을 때 정해져요.'] };
  if ((m = /^(\w+)_relic$/.exec(cat))) {
    const k = m[1];
    const nm = k === 'any' ? '유물' : `${REL_KIND[k] || ''} 유물`.trim();
    const extra = k === 'curse' ? '저주 유물은 이로움과 대가가 같이 붙어요.' : k === 'boss' ? '보스 유물은 쓰러뜨린 보스가 남기는 강한 유물이에요.' : '유물은 이번 런 내내 효과가 이어져요.';
    return { kind: 'relic', name: nm, title: nm, lines: [extra, '어떤 유물인지는 받을 때 정해져요.'] };
  }
  return null;
}

/** 선택지 하나의 참조(해석된 것): 데이터 `refs` 를 이름·카드 종류와 함께. 반환 [{ key, kind, id|cat, text, nth, name, count? }]. */
export function resolveRefs(def, content) {
  const derived = new Map(deriveRefs(def).map((d) => [d.key, d]));
  const out = [];
  for (const en of (def && def.refs) || []) {
    const r = entryRef(en);
    const key = refKey(r);
    const d = derived.get(key);
    let name = null;
    try {
      if (r.kind === 'coin') name = content.getCoin(r.id).name;
      else if (r.kind === 'relic') name = content.getRelic(r.id).name;
      else if (r.kind === 'item') name = content.getItem(r.id).name;
      else { const ci = catInfo(r.cat, d && d.count); name = ci ? ci.name : null; }
    } catch { name = null; }
    if (!name) continue;
    out.push({ ...r, key, text: en.text, nth: en.nth || 0, name, count: d ? d.count : undefined, up: d ? d.up : undefined, kindOf: r.kind === 'cat' ? catInfo(r.cat, d && d.count).kind : r.kind, curse: r.kind === 'coin' ? String(r.id).startsWith('CUR_') : r.kind === 'cat' && (r.cat === 'coin_curse' || r.cat === 'curse_relic') });
  }
  return out;
}

/** 라벨에서 구절(text, nth 번째 등장)의 [시작, 끝) 위치. 없으면 null. */
export function phraseSpan(label, text, nth = 0) {
  let from = 0;
  let at = -1;
  for (let k = 0; k <= nth; k++) { at = label.indexOf(text, from); if (at < 0) return null; from = at + text.length; }
  return [at, at + text.length];
}

/** 칩 줄에 보일 것: 3개 이상이면 앞 2개 + 더보기("외 N"), expanded 면 전부. 반환 { shown, hidden }. */
export function chipFold(list, expanded = false) {
  if (list.length < 3 || expanded) return { shown: list, hidden: 0 };
  return { shown: list.slice(0, 2), hidden: list.length - 2 };
}

/** 참조 카드의 줄들(코인은 제외 — 코인은 coinTipFor 모델). 반환 [{ text, color?, font? }] (drawLinesTip 규격, 색 키는 이름으로 두고 그리는 쪽이 칠한다). */
export function refCardRows(ref, content) {
  if (ref.kind === 'relic') { const d = content.getRelic(ref.id); return [{ role: 'title', text: d.name, rarity: d.rarity }, { role: 'body', text: d.text }]; }
  if (ref.kind === 'item') { const d = content.getItem(ref.id); return [{ role: 'title', text: d.name }, { role: 'body', text: d.text }]; }
  const ci = catInfo(ref.cat, ref.count);
  return ci ? [{ role: 'title', text: ci.title }, ...ci.lines.map((t) => ({ role: 'body', text: t }))] : [];
}
