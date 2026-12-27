// 런 화면 코치마크: 맵·보상·상점·휴식·이벤트·주머니·코인 상세·도감에 처음 들어올 때 한 번, 2~4단계 스포트라이트 안내.
// 씬은 이름 붙은 대상 사각형 R({ 이름: 사각형 | 사각형[] | () => 사각형(들) })만 넘기고, 문구·순서는 여기 RUN_COACH 가 가진다.
// 본 기록은 settings.tutorialSeen[key], "모든 안내 끄기" 는 settings.tutorialHints=false (shared/save.js).
import { createSpotlight } from './spotlight.js';
import { shouldCoach, seenPatch, tutorialSuppressed } from './progress.js';

/** 화면별 단계. rects = R 의 이름들(없는 이름·빈 대상은 그 단계를 건너뜀). */
export const RUN_COACH = Object.freeze({
  map: [
    { id: 'legend', title: '길 표시', body: '전투=일반 적, 정예=강하지만 유물을 줘요, 이벤트=선택과 모험, 상점=코인·유물 구매, 휴식=회복·강화, 보스=막의 끝이에요.', rects: ['legend'], prefer: 'right' },
    { id: 'here', title: '현재 위치와 다음 길', body: '내 외계인이 서 있는 곳이 현재 위치예요. 반짝이는 노드가 지금 갈 수 있는 곳 — 노드나 오른쪽 목록을 눌러 길을 골라요.', rects: ['token', 'next'], prefer: 'right' },
    { id: 'hud', title: '체력 · 별빛 · 유물 · 소모품', body: '위쪽 줄에 체력, 별빛 조각(골드), 유물, 소모품 3칸이 있어요. 「주머니」 버튼으로 내가 모은 코인을 모두 볼 수 있어요.', rects: ['hud'], prefer: 'bottom' },
    { id: 'boss', title: '이 막의 보스', body: '막마다 끝에 보스가 기다려요. 체력과 특징을 미리 알 수 있으니 준비하며 올라가요.', rects: ['boss'], prefer: 'right' },
  ],
  reward: [
    { id: 'coins', title: '코인 3택1', body: '이긴 보상으로 새 코인 세 장 중 하나를 주머니에 넣어요. 앞면·뒷면 효과를 비교해 보세요. 길게 누르면 자세히 보여요.', rects: ['coins'], prefer: 'top' },
    { id: 'skip', title: '건너뛰기 = 별빛 조각', body: '마음에 드는 코인이 없으면 건너뛰고 별빛 조각을 받아요. 주머니가 가벼운 편이 더 강할 때도 있어요.', rects: ['skip'], prefer: 'top' },
    { id: 'gold', title: '받은 보상과 계속', body: '받은 별빛 조각은 상점에서 써요. 다 골랐으면 「계속」을 눌러 맵으로 돌아가요.', rects: ['gold', 'go'], prefer: 'left' },
  ],
  shop: [
    { id: 'shelf', title: '진열대', body: '문어 딜러가 코인·유물·소모품을 팔아요. 물건을 눌러 사고(터치는 한 번 눌러 확인), 올려 두거나 길게 누르면 설명이 나와요.', rects: ['coins', 'relics', 'items'], prefer: 'bottom' },
    { id: 'services', title: '서비스 4종', body: '코인 제거(주머니 정리) · 면 강화(한 면 ▲) · 합성(같은 코인 두 장을 하나로) · 리포지(한 면을 무작위로 교체). 코인을 줄이면 좋은 코인이 자주 나와요.', rects: ['services'], prefer: 'top' },
    { id: 'leave', title: '떠나기', body: '필요한 걸 샀으면 「떠나기」로 맵에 돌아가요. 별빛 조각은 남겨 둬도 돼요.', rects: ['leave'], prefer: 'left' },
  ],
  rest: [
    { id: 'cards', title: '휴식: 하나만 골라요', body: '회복(체력 일부) · 강화(코인 한 면 ▲) · 합성(같은 코인 두 장을 하나로) 중 하나를 골라요. 체력이 위험하면 회복!', rects: ['cards'], prefer: 'top' },
    { id: 'hp', title: '체력 확인', body: '위쪽 줄에서 지금 체력을 확인하고 골라요. 모닥불은 따뜻하지만 선택은 한 번뿐이에요.', rects: ['hp'], prefer: 'bottom' },
  ],
  event: [
    { id: 'story', title: '이벤트', body: '짧은 이야기가 펼쳐져요. 일러스트와 글을 읽고 어떻게 할지 정해요.', rects: ['story'], prefer: 'bottom' },
    { id: 'choices', title: '선택지와 코인 토스', body: '선택지를 골라요. 어떤 선택지는 코인 토스로 결과가 정해져요(앞면이면 성공). 조건이 안 맞는 선택지는 회색이에요.', rects: ['choices'], prefer: 'top' },
    { id: 'result', title: '결과 칸', body: '선택지에 올려 두면 오른쪽에 예상 결과가 보이고, 고른 뒤에는 실제 결과가 나와요.', rects: ['result'], prefer: 'left' },
  ],
  pouch: [
    { id: 'grid', title: '내 주머니', body: '지금까지 모은 코인이 전부 여기 있어요. 전투 때 이 코인들을 섞어서 5장씩 뽑아요. 코인을 눌러 고를 수 있어요.', rects: ['grid'], prefer: 'bottom' },
    { id: 'filter', title: '찾아보기', body: '희귀도·태그·강화 필터와 정렬로 코인을 찾아봐요. 「자세히」를 누르면 앞면·뒷면·가장자리 효과를 볼 수 있어요.', rects: ['filters', 'detailBtn'], prefer: 'bottom' },
  ],
  coinDetail: [
    { id: 'faces', title: '면마다 효과가 달라요', body: '앞면·뒷면·가장자리 효과예요. 면마다 던지자마자 나오는 즉시 효과와 정산 때 터지는 효과가 있어요. ▲는 강화된 부분이에요.', rects: ['faces'], prefer: 'left' },
    { id: 'coin', title: '코인과 확률', body: '왼쪽의 코인은 돌려 볼 수 있어요. 코스트(모조)·앞면 확률·가장자리 확률도 함께 확인해요.', rects: ['coin'], prefer: 'right' },
  ],
  codex: [
    { id: 'tabs', title: '도감 탭', body: '코인·유물·소모품·배드 바이브·종족·업적 탭이 있어요. 런에서 만나거나 얻으면 도감에 기록돼요.', rects: ['tabs'], prefer: 'bottom' },
    { id: 'grid', title: '발견과 미발견', body: '발견한 것은 그림으로, 못 본 것은 실루엣(???)으로 보여요. 눌러서 자세히 보고, 잠긴 항목은 해금 힌트를 확인해요.', rects: ['grid'], prefer: 'right' },
    { id: 'detail', title: '자세히 보기', body: '선택한 항목의 효과와 이야기가 여기에 나와요. 「로어」 버튼으로 세계관 이야기도 읽을 수 있어요.', rects: ['detail'], prefer: 'left' },
  ],
});

const resolveRects = (R, names) => names.flatMap((n) => {
  const v = R[n];
  const r = typeof v === 'function' ? v() : v;
  return r ? (Array.isArray(r) ? r : [r]) : [];
});

/** key 화면의 단계 목록(순수): 대상이 하나도 없는 단계는 뺀다. */
export function buildCoachSteps(key, R) {
  const out = [];
  for (const d of RUN_COACH[key] || []) {
    if (!resolveRects(R, d.rects).length) continue;
    out.push({ id: `${key}_${d.id}`, ch: key, kind: 'info', title: d.title, body: d.body, targets: () => resolveRects(R, d.rects), prefer: d.prefer || null });
  }
  return out;
}

/**
 * 처음 들어온 화면이면 코치마크를 시작해 핸들을 돌려준다(아니면 null).
 * gate() 가 거짓인 동안(도입 연출·이동 중)은 보이지도 입력을 가로채지도 않는다. 끝·건너뛰기 모두 "봄" 으로 기록, "모든 안내 끄기" 는 tutorialHints=false.
 */
export function startCoach(ctx, key, R, { gate = null } = {}) {
  const settings = ctx.state.settings;
  if (tutorialSuppressed(ctx) || !shouldCoach(settings, key)) return null;
  const steps = buildCoachSteps(key, R);
  if (!steps.length) return null;
  const mark = (extra = {}) => { try { ctx.state.patchSettings({ ...seenPatch(ctx.state.settings, key), ...extra }); } catch { /* 저장 실패해도 진행 */ } };
  let off = false;
  const sp = createSpotlight(ctx, {
    steps, offLabel: '안내 끄기', panelW: 330,
    onOff: () => { off = true; },
    onFinish: () => mark(off ? { tutorialHints: false } : {}),
  });
  const open = () => !gate || gate();
  if (ctx.debug && typeof window !== 'undefined' && window.__tf) window.__tf.coach = () => (sp.active ? { key, ...sp.debug(), gated: !open() } : null);
  return {
    get active() { return sp.active; },
    update() { if (sp.active && open()) sp.update(); },
    render(g) { if (sp.active && open()) sp.render(g); },
    onInput(ev) { return sp.active && open() ? sp.onInput(ev) : false; },
    spotlight: sp,
    debug: () => sp.debug(),
  };
}
