// 코인 이름 참조 패널 항목(FX32, 순수): 'coin:<ID>' → 키워드 패널이 그릴 수 있는 항목(미니 코인 카드 + 앞/뒤 효과 + 저주 타이밍).
// 내용은 FX30 의 coinTooltipModel(코인 툴팁과 같은 모델)에서 만든다 — 여기서 문구를 새로 짓지 않는다(저주 타이밍 설명만 아래 상수).
import { coinTooltipModel } from '../coininfo.js';
import { coinRefProvider } from './index.js';
import { isCoinRefId, coinIdOfRef } from '../../shared/coinrefs.js';

/** 저주 코인이 손에 들어오면 어떻게 되는지(타이밍별) — 코인 카드의 "이렇게 돼요" 줄. */
export const CURSE_WHEN = Object.freeze({
  firstToss: '손에 들어오면 첫 토스 직후 자동으로 던져져요',
  cashoutEnd: '손에 있으면 정산이 끝난 뒤에 발동해요',
  onBust: '손에 있으면 판이 터질 때 발동해요',
  endTurnHeld: '던지지 않고 턴을 끝내면 발동해요(직접 던질 수도 있어요)',
});

/** 압축 카드(한 줄 요약)용 짧은 타이밍. */
export const CURSE_SHORT = Object.freeze({ firstToss: '첫 토스 직후 자동', cashoutEnd: '정산 끝에 발동', onBust: '터질 때 발동', endTurnHeld: '손에 남으면 발동' });

const cardCache = new Map();

/** 모델 → 패널 항목 { id, category:'coinref', name, short, long, chip, rarity, view, model }. */
export function coinRefEntryFromModel(m, view) {
  const rar = `${m.rarityLabel} 코인`;
  const curse = m.curse;
  const faces = (f) => `${m.faces[f].label} ${m.faces[f].text}`;
  const head = [curse ? rar : `${rar}${m.tagLine ? ` · ${m.tagLine}` : ''}`]; // 저주: 타이밍은 이름 옆 칩이 말한다
  const long = [
    ...head,
    ...(curse ? [CURSE_WHEN[curse.timing] || curse.tip] : []),
    faces('H'),
    faces('T'),
    m.oddsText,
  ].filter(Boolean).join('\n');
  const short = `${curse ? `${m.rarityLabel} · ${CURSE_SHORT[curse.timing] || curse.label}` : rar}\n${m.faces.H.label[0]} ${m.faces.H.text} / ${m.faces.T.label[0]} ${m.faces.T.text}`; // 압축: 이름 — 등급(·타이밍) / 앞·뒤 한 줄
  return { id: `coin:${m.id}`, category: 'coinref', coinId: m.id, name: m.name, short, long, chip: curse, rarity: view.rarity, view, model: m };
}

/** 'coin:<ID>' → 항목(제공자가 없거나 코인을 못 찾으면 null). 결과는 코인별로 캐시. */
export function coinRefEntry(id) {
  if (!isCoinRefId(id)) return null;
  const prov = coinRefProvider();
  if (!prov) return null;
  const hit = cardCache.get(id);
  if (hit && hit.prov === prov) return hit.e;
  let view = null;
  try { view = prov.view(coinIdOfRef(id)); } catch { view = null; }
  if (!view) return null;
  const e = coinRefEntryFromModel(coinTooltipModel(view, { level: 'detail' }), view);
  if (cardCache.size > 300) cardCache.clear();
  cardCache.set(id, { prov, e });
  return e;
}
export const clearCoinRefCache = () => cardCache.clear();
