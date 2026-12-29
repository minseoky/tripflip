// FX70: 종족 패시브(modifiers·triggers)를 시작 유물로 옮긴다. 멱등(이미 옮겨졌으면 아무것도 안 함).
// - species.json: modifiers·triggers 삭제(체력·주머니만 남김), desc 를 시작 유물 효과와 맞춤
// - relics.json: 시작 유물에 modifiers 추가·triggers 뒤에 종족 트리거 이어 붙임(엔진 실행 순서: 유물들 → 종족 이었으므로 유물 원래 트리거 뒤), text 교체
// - tuning.json: 종족 patch 의 modifiers.* 를 relics patch 로 옮김(maxHp 는 그대로)
// 사용: node tools/fx70_apply.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const write = (p, o) => writeFileSync(p, `${JSON.stringify(o, null, 2)}\n`);

// 문구는 모든 효과 수치를 말한다. 순서 = 수정자 → 시작 시 → 조건 효과.
const TEXT = {
  REL_lucky_antenna: '앞면 확률 +10%p. 정산 배수 +0.3. 전투 시작 시 축복 1.',
  REL_spore_cap: '터질 확률이 열기 1칸 낮아져요. 터져도 체력을 잃지 않아요. 열기 5 이상으로 정산하면 체력 1 회복.',
  REL_chitin_plate: '전투 시작 시 가시 1. 턴이 바뀌어도 방어의 40%가 남아요. 정산 시 판에 뒷면이 2장 이상이면 방어 2.',
  REL_eel_coil: '턴당 뽑기 +1. 연속 2 이상이 될 때마다 무작위 적에게 피해 3. 연속 3 이상이 될 때 뽑기 1(턴당 1회).',
  REL_void_pupil: '앞면 확률 −20%p. 뒷면 정산 수치 +3. 턴의 첫 뒷면마다 식히기 1. 정산 직전 판이 전부 뒷면이면 열기 +3.',
  REL_twin_bell: '턴의 첫 코인이 앞면이면 복제해요. 전투의 첫 앞면도 복제해요. 복제될 때마다 축복 1.',
};
const DESC = {
  SP_glim: '앞면이 잘 나오고, 정산 배수가 더 붙는다',
  SP_zizi: '코인을 더 뽑고, 같은 면이 이어지면 피해를 준다',
};
// BAL 보정값(옛 tuning 종족 patch) — relics.json 에는 보정 전 값을 두고 tuning.patch(file: relics)로 덮는다.
const BAL = { SP_glim: { 'modifiers.multBonus': 30 }, SP_carapace: { 'modifiers.keepBlockPct': 40 }, SP_null: { 'modifiers.tailsBonus': 3 } };

const spF = 'data/v2/species.json';
const reF = 'data/v2/relics.json';
const tuF = 'data/v2/tuning.json';
const sp = read(spF);
const re = read(reF);
const tu = read(tuF);

for (const s of sp.species) {
  const r = re.relics.find((x) => x.id === s.relic);
  if (s.modifiers || s.triggers) {
    if (s.modifiers) r.modifiers = { ...(r.modifiers ?? {}), ...s.modifiers };
    if (s.triggers) r.triggers = [...(r.triggers ?? []), ...s.triggers];
    delete s.modifiers;
    delete s.triggers;
  }
  if (TEXT[r.id]) r.text = TEXT[r.id];
  if (DESC[s.id]) s.desc = DESC[s.id];
}
// 속성 순서: modifiers 를 triggers 바로 앞으로(읽기 쉽게)
re.relics = re.relics.map((r) => {
  if (!r.modifiers) return r;
  const { modifiers, ...rest } = r;
  const out = {};
  for (const [k, v] of Object.entries(rest)) {
    if (k === 'triggers') out.modifiers = modifiers;
    out[k] = v;
  }
  if (!out.modifiers) out.modifiers = modifiers;
  return out;
});

// 튜닝: 종족 modifiers.* patch → 유물 patch
const kept = [];
const moved = [];
for (const p of tu.patch) {
  if (p.file !== 'species') { kept.push(p); continue; }
  const set = {};
  for (const [k, v] of Object.entries(p.set)) {
    if (k.startsWith('modifiers.')) moved.push({ sp: p.id, k, v });
    else set[k] = v;
  }
  if (Object.keys(set).length) kept.push({ ...p, set });
}
for (const m of moved) {
  const relId = sp.species.find((s) => s.id === m.sp).relic;
  if (BAL[m.sp]?.[m.k] !== m.v) throw new Error(`예상 밖 BAL 값 ${m.sp} ${m.k}=${m.v}`);
  kept.push({ file: 'relics', id: relId, set: { [m.k]: m.v } });
}
tu.patch = kept;

// 보정 전(기본) 값 복원: relics.json 은 옛 종족 기본 modifiers(= 보정 전)를 이미 가졌다(옛 species.json 값 그대로 이동했으므로).
write(spF, sp);
write(reF, re);
write(tuF, tu);
console.log('옮김', moved.length, '건; 종족 patch 남음', kept.filter((p) => p.file === 'species').length);
