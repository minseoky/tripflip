// 결과 화면 해금 카드: settleRun 결과 → 카드 목록(순수) + 카드 아이콘 그리기.
import { idleSpinFrame } from '../coinrender.js';
import { drawAsset, drawIcon, drawPanel } from '../gfx/sprites.js';
import { drawCoin } from '../gfx/coins.js';
import { drawText, C } from '../text.js';
import { drawAchBadge } from './draw.js';

const GET = {
  species: (c, id) => c.getSpecies(id),
  coin: (c, id) => c.getCoin(id),
  relic: (c, id) => c.getRelic(id),
};
const LABEL = { species: '종족 해금', coin: '코인 해금', relic: '유물 해금', avatar: '아바타 해금', title: '칭호 해금', ach: '업적 달성', codex: '도감 등록' };
const TOAST = { species: '새 종족 해금', coin: '새 코인 해금', relic: '새 유물 해금', avatar: '새 아바타', title: '새 칭호' };

/** 카드 호버 설명(키워드 패널 대상): 종족 = desc, 코인 = 앞/뒷면 효과, 유물 = text. */
function cardText(content, type, id, def) {
  if (type === 'species') return def.desc || '';
  if (type === 'relic') return def.text || '';
  if (type === 'coin') {
    const v = content.coinView({ id });
    return ['H', 'T'].map((f) => v.faces[f] && v.faces[f].text && `${f === 'H' ? '앞면' : '뒷면'}: ${v.faces[f].text}`).filter(Boolean).join(' ');
  }
  return '';
}

/** 카드 목록: 종족·코인·유물 해금 → 업적 → 아바타·칭호 → 도감 신규 등록 요약. 각 카드 { type, id, title, label, toast, fresh }. */
export function buildUnlockCards(content, res, { hideLadder = false } = {}) {
  const cards = [];
  const order = ['species', 'coin', 'relic'];
  const sorted = [...res.unlocked].sort((a, b) => (order.indexOf(a.type) + 1 || 9) - (order.indexOf(b.type) + 1 || 9));
  const push = (u) => {
    let name = u.id;
    let text = '';
    try { if (GET[u.type]) { const d = GET[u.type](content, u.id); name = d.name; text = cardText(content, u.type, u.id, d); } } catch { /* 모르는 ID */ }
    cards.push({ type: u.type, id: u.id, title: name, text, label: LABEL[u.type] || '해금', toast: `${TOAST[u.type] || '해금'}: ${name}`, fresh: true });
  };
  sorted.filter((u) => order.includes(u.type) && !(hideLadder && u.type === 'species')).forEach(push); // ST4: 진엔딩 전엔 종족 해금·업적 카드를 내지 않는다(해금은 그대로)
  for (const id of hideLadder ? [] : res.achievements) {
    const a = content.getAchievement(id);
    cards.push({ type: 'ach', id, title: a.name, text: a.text || '', label: LABEL.ach, toast: `업적 달성 · ${a.name}`, fresh: true });
  }
  sorted.filter((u) => !order.includes(u.type)).forEach(push);
  const g = res.gains;
  const parts = [['코인', g.coins.length], ['유물', g.relics.length], ['소모품', g.items.length], ['적', g.enemies.length]].filter(([, n]) => n > 0);
  if (parts.length) cards.push({ type: 'codex', id: 'codex', title: '도감 신규 발견', label: parts.map(([k, n]) => `${k}${n}`).join(' '), toast: null, fresh: true }); // 칸이 좁아 '코인4 유물3 적3' 로 붙여 쓴다(DY-15)
  return cards;
}

/** 카드 아이콘(32×32 칸). (x,y) = 칸 좌상단. */
export function cardIcon(g, ctx, c, x, y, t) {
  if (c.type === 'coin') {
    drawCoin(g, (ctx.viewContent || ctx.content).coinView({ id: c.id }), { x, y, frame: ctx.cycle.reduceFx ? 0 : idleSpinFrame(t, 5), clock: ctx.cycle.clock });
  } else if (c.type === 'relic') {
    drawAsset(g, 'ui_slot_relic', x + 3, y + 3, { frame: 0 });
    drawIcon(g, (ctx.viewContent || ctx.content).getRelic(c.id).art, x + 4, y + 4);
  } else if (c.type === 'species') {
    drawAsset(g, (ctx.viewContent || ctx.content).getSpecies(c.id).sprite, x, y, { w: 32, h: 32, rim: true });
  } else if (c.type === 'ach') {
    drawAchBadge(g, x + 4, y + 4, { done: true, t, reduceFx: ctx.cycle.reduceFx });
  } else if (c.type === 'codex') {
    drawAsset(g, 'ui_icon_pouch', x + 4, y + 4);
  } else {
    drawPanel(g, 'ui_badge_pill', x + 4, y + 8, 24, 16, { frame: 0, slice: 5 });
    drawText(g, c.type === 'title' ? '칭' : '아', x + 16, y + 10, { font: 'sm', align: 'center', color: C.white });
  }
}
