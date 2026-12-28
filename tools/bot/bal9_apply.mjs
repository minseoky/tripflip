// BAL9: 연료 유물 수치 상향(relics.json 에서 id 별 수치·문구 교체). 사용: node tools/bot/bal9_apply.mjs <round1>
import { readFileSync, writeFileSync } from 'node:fs';
const round = process.argv[2];
const P = 'data/v2/relics.json';
const d = JSON.parse(readFileSync(P, 'utf8'));
const list = Array.isArray(d) ? d : d.relics;
const R = {
  round1: {
    REL_curse_furnace: (r) => { r.triggers[0].effects[0].n = 6; r.text = '저주가 발동할 때마다 방어 6.'; },
    REL_curse_whetstone: (r) => { r.triggers[0].effects[0].scale.mul = 8; r.text = '정산 시 판 위의 저주 코인 1장마다 무작위 적에게 피해 8.'; },
    REL_moon_debt: (r) => { r.triggers[0].effects[1].n = 2; r.text = '저주가 발동할 때마다 징크스 1, 뽑기 2.'; },
    REL_coal_tongs: (r) => { r.triggers[0].effects[0].n = 3; r.text = '저주가 발동할 때마다 무작위 적에게 피해 3+열기.'; },
    REL_debt_octopus: (r) => { r.triggers[0].effects[0].n = 6; r.text = '정산 끝 저주가 발동할 때마다 체력 6 회복.'; },
    REL_tithe_box: (r) => { r.triggers[0].perTurn = 3; r.text = '저주가 던져질 때마다 식히기 1, 뽑기 1(턴당 3회).'; },
  },
  round2: {
    REL_curse_furnace: (r) => { r.triggers[0].effects[0].n = 8; r.text = '저주가 발동할 때마다 방어 8.'; },
    REL_curse_whetstone: (r) => { r.triggers[0].effects[0].scale.mul = 11; r.text = '정산 시 판 위의 저주 코인 1장마다 무작위 적에게 피해 11.'; },
    REL_coal_tongs: (r) => { r.triggers[0].effects[0].n = 4; r.text = '저주가 발동할 때마다 무작위 적에게 피해 4+열기.'; },
    REL_debt_octopus: (r) => { r.triggers[0].effects[0].n = 8; r.text = '정산 끝 저주가 발동할 때마다 체력 8 회복.'; },
    REL_grudge_ledger: (r) => { r.triggers[0].effects[0].n = 2; r.text = '저주가 발동할 때마다 힘 +2.'; },
  },
};
for (const [id, fn] of Object.entries(R[round])) {
  const r = list.find((x) => x.id === id);
  if (!r) throw new Error(id);
  fn(r);
}
writeFileSync(P, JSON.stringify(d, null, 2) + '\n');
console.log('ok', Object.keys(R[round]).length);
