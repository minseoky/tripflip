// 튜토리얼 전투의 단계 목록(9장 41단계). 규칙 설명은 docs/RULES.md·GDD §4 가 정본이고, 수치(22 피해·방어 12·체력 5 등)는
// scenario.js 의 고정 시나리오를 test/client/tutorial_scenario.test.js 가 검증한다.
import { FORCE } from './scenario.js';
import { drawNodeRow, drawFaceKey, drawLuckBars, drawStreakRow, drawTripTable } from './diagrams.js';
import * as R from './battle_rects.js';

/** 단계 목록 생성. S = 전투 세션, env = { hot() }. */
export function buildBattleSteps(S, env) {
  const eng = () => S.real;
  const firstOf = (id) => eng().hand.find((c) => c.id === id) || null;
  const dispIdx = (inst) => S.disp.hand.findIndex((c) => c.inst === inst);
  const coinRect = (inst) => { const i = dispIdx(inst); return i < 0 ? null : R.handCoinRect(i, S.disp.hand.length); };
  const coinCenter = (inst) => { const i = dispIdx(inst); if (i < 0) return { x: 320, y: 312 }; const p = S.ht.handCenter(inst, i, S.disp.hand.length); return { x: p.x, y: p.y }; };
  // 연출이 끝난 뒤 잠깐(숫자 팝업이 사라질 때까지) 더 기다렸다가 설명을 띄운다.
  let calmSince = -1;
  const settled = () => {
    if (!(S.canAct() && !S.dir.busy)) { calmSince = -1; return false; }
    if (calmSince < 0) calmSince = S.tick;
    return S.tick - calmSince >= 36;
  };
  const tableN = () => eng().table.length;
  const turn = () => eng().turn;
  const live = () => S.disp.enemies.find((e) => e.alive) || S.disp.enemies[0];
  const enemyX = () => { const e = live(); const u = e ? S.stage.unit(e.instId) : null; return u ? Math.round(u.actor.x) : R.enemyCx(1, 0); };
  const enemyHead = () => { const e = live(); return e ? S.stage.head(e.instId).y : 100; };
  const clearSel = () => { S.sel = null; };
  const tossOf = (a) => a.type === 'toss' && !a.call;
  const tableTarget = { x: 254, y: 176 };
  const pHOf = (id) => { const c = firstOf(id); return c ? S.handInfo(c.inst).pH : null; };

  /** 특정 코인만 던지게 하는 행동 단계. */
  const throwStep = (o) => {
    const inst = () => { const c = o.coin(); return c ? c.inst : null; };
    let want = null;
    return {
      kind: 'action', prefer: 'top', ...o,
      onEnter() { want = inst(); clearSel(); if (o.keepCall !== true) S.callSel = null; },
      targets: () => [coinRect(inst()), R.tableRect()].filter(Boolean),
      allow: () => [coinRect(inst()), R.tableHitRect()].filter(Boolean),
      hint: () => ({ from: coinCenter(inst()), to: tableTarget }),
      accept: (a) => (o.call ? a.type === 'toss' && a.call === o.call : tossOf(a)) && a.inst === inst(),
      done: () => !!want && eng().table.some((c) => c.inst === want),
    };
  };
  /** 아무 코인이나 던지는 행동 단계(2턴: 위험 체험). */
  const anyThrow = (o) => ({
    kind: 'action', prefer: 'top', ...o,
    onEnter() { clearSel(); S.callSel = null; },
    targets: () => [R.handRect(S.disp.hand.length), R.tableRect()],
    allow: () => [R.handRect(S.disp.hand.length), R.tableHitRect()],
    hint: () => { const c = S.disp.hand[0]; return c ? { from: coinCenter(c.inst), to: tableTarget } : null; },
    accept: (a) => tossOf(a),
  });
  const cashoutStep = (o) => ({
    kind: 'action', prefer: 'top', ...o,
    onEnter() { clearSel(); },
    targets: () => [R.cashoutButtonRect()],
    allow: () => [R.cashoutButtonRect()],
    hint: () => ({ from: { x: 500, y: 250 }, to: { x: 592, y: 312 }, period: 80 }),
    accept: (a) => a.type === 'cashout',
  });
  const info = (id, ch, title, body, targets, o = {}) => ({ id, ch, kind: 'info', title, body, targets, ...o });

  const J = () => firstOf('BAS_jab');
  const ST = () => firstOf('GLM_star_chart');
  const DT = () => firstOf('GLM_fortune_dart');
  const SH = () => firstOf('BAS_shell');
  const edgeCoin = () => eng().hand.find((c) => c.id === 'BAS_jab') || eng().hand.find((c) => c.id === 'GLM_fortune_dart') || eng().hand[0];

  return [
    // ── 1. 환영 ──
    info('welcome', 'welcome', 'TRIPFLIP 에 어서 와요!', '하우스가 세상의 확률을 훔쳐 갔어요. 코인을 던져 배드 바이브(외계인)들을 쓰러뜨리고 확률을 되찾는 게 목표예요. 연습 전투로 차근차근 알려 줄게요.', []),
    info('flow', 'welcome', '한 판은 이렇게 흘러가요', '맵에서 길을 고르고 → 전투 → 보상(코인 획득) → 상점·휴식·이벤트 → 막 보스. 3막을 넘어 최종 보스 「하우스」를 이기면 클리어예요!', [], { extraH: 34, draw: (g, r) => drawNodeRow(g, r) }),
    // ── 2. 전투 화면 둘러보기 ──
    info('hp', 'tour', '내 체력과 방어도', '왼쪽 위 막대가 내 체력이에요. 바닥나면 런이 끝나요. 파란 방패 숫자는 방어도 — 적의 공격을 먼저 막아 주고, 내 턴이 시작되면 사라져요.', () => [R.hpRect(), R.playerBodyRect()], { prefer: 'bottom' }),
    info('intent', 'tour', '적과 의도', "적 머리 위의 아이콘과 숫자는 '다음 적 턴에 할 행동'이에요. 칼 모양 8 = 내 체력을 8 깎겠다는 뜻! 미리 보이니 방어로 대비할 수 있어요.", () => [R.enemyHpRect(enemyX(), enemyHead()), R.enemyIntentRect(enemyX(), enemyHead())], { prefer: 'left' }),
    info('status', 'tour', '적 이름과 상태', '적 발밑에는 이름과 상태이상 아이콘(약화·취약·가시 등)이 떠요. 아이콘이나 적을 길게 누르면 설명이 나와요. 이 허수아비는 지금 아무 상태도 없어요.', () => [R.enemyNameRect(enemyX())], { prefer: 'top' }),
    info('hand', 'tour', '손패', '이번 턴에 던질 수 있는 코인들이에요. 턴마다 5장을 뽑아요. 코인을 길게 누르면(마우스는 올려 두면) 앞면·뒷면 효과와 확률이 보여요.', () => [R.handRect(S.disp.hand.length)], { prefer: 'top' }),
    info('table', 'tour', '테이블', "던진 코인이 여기 놓여요. 나온 면이 보이는 채로 쌓이고, '정산'할 때 왼쪽부터 차례로 효과가 터져요. 최대 10칸까지 놓을 수 있어요.", () => [R.tableRect()], { prefer: 'bottom' }),
    info('mojo', 'tour', '모조(에너지)', "코인을 던질 때 쓰는 에너지예요. 코인마다 비용이 0~2 있고, 턴마다 3개로 채워져요. 모조가 모자라면 '푸시'로 던질 수도 있어요(뒤에서 설명해요).", () => [R.mojoRect()], { prefer: 'right' }),
    info('luck', 'tour', '행운', '행운은 이번 턴 앞면 확률에 더해지는 보정(%p)이에요. 지금은 +10! 모든 코인의 앞면 확률이 10%p 높아요. 턴이 시작되면 기본값으로 돌아와요.', () => [R.luckRect()], { prefer: 'right' }),
    info('gauge', 'tour', '트립 게이지와 안전선', '던질 때마다 트립이 +1 올라요. 정산 피해에 ×(1+트립÷10) 배수가 붙지만, 안전선(4칸)을 넘기면 배드 트립 위험! 곧 직접 해 볼 거예요.', () => [R.gaugeRect()], { prefer: 'right' }),
    info('call', 'tour', '콜 버튼', "던지기 전에 '앞'이나 '뒤'를 예측하는 버튼이에요. 턴마다 2번 쓸 수 있고, 맞히면 효과가 ×1.5! 곧 직접 써 볼게요.", () => [R.callRect()], { prefer: 'right' }),
    info('cashout', 'tour', '정산 버튼', "테이블 코인의 효과를 한꺼번에 터뜨리고 턴을 끝내는 버튼이에요. 버튼 위 숫자는 '지금 정산하면' 나올 예상 피해·방어와 배수예요.", () => [R.cashoutRect(S.disp.table.length > 0)], { prefer: 'left' }),
    info('piles', 'tour', '코인 더미', '왼쪽 아래는 뽑을 더미, 오른쪽 아래는 쓰고 난 버린 더미예요(눌러서 내용 보기). 뽑을 더미가 비면 버린 더미를 섞어 다시 써요. 소멸한 코인은 돌아오지 않아요.', () => [R.drawPileRect(), R.discardPileRect()], { prefer: 'top' }),
    info('top', 'tour', '유물 · 소모품 · 설정', '위쪽 가운데는 유물(항상 켜진 효과), 오른쪽 세 칸은 소모품(눌러서 사용), 맨 오른쪽은 설정이에요. 연습에는 아직 없고, 런 중에 얻어요.', () => [R.relicsRect(), R.itemsRect(), R.menuRect()], { prefer: 'bottom' }),
    // ── 3. 첫 던지기 ──
    throwStep({ id: 'throw1', ch: 'throw', title: '첫 던지기', body: '손패의 「네온 잽」을 위로 끌어 올려서 놓아 보세요! (코인을 눌러 고른 뒤 테이블을 눌러도 돼요)', coin: J, force: 'jab' }),
    info('stake', 'throw', '판돈으로 쌓여요', '나온 면의 효과가 테이블에 판돈으로 쌓였어요. 아직 터지지 않았어요! 정산 때 한꺼번에 터져요. 코인을 길게 누르면 효과를 볼 수 있어요.', () => [R.tableCoinRect(0)], { when: settled, extraH: 18, draw: (g, r) => drawFaceKey(g, r), prefer: 'bottom' }),
    // ── 4. 즉시 효과 vs 정산 효과 ──
    throwStep({ id: 'throw2', ch: 'instant', title: '조작 코인', body: '이번엔 「별자리표」를 던져 보세요. 확률을 만지는 조작 코인이에요.', coin: ST, force: 'star' }),
    info('instant', 'instant', '즉시 효과 vs 정산 효과', "별자리표는 앞면이 나오자마자 효과가 발동했어요: 행운 +15, 코인 1장 뽑기! 이런 '즉시 효과'는 바로, 피해·방어 같은 '정산 효과'는 정산 때 터져요.", () => [R.luckRect(), R.tableCoinRect(1)], { when: settled, prefer: 'bottom' }),
    info('luckfx', 'instant', '행운은 앞면 확률을 올려요', () => `지금 행운은 +${eng().player.luck}! 이번 턴 모든 코인의 앞면 확률이 ${eng().player.luck}%p 올라요. 운세 다트는 60% → ${pHOf('GLM_fortune_dart')}%! 행운을 먼저 쌓고 던지는 게 조작의 기본이에요.`, () => [R.luckRect(), R.handRect(S.disp.hand.length)], { extraH: 32, draw: (g, r) => drawLuckBars(g, r, { base: 60, boosted: pHOf('GLM_fortune_dart') ?? 85, luck: eng().player.luck }), prefer: 'top' }),
    // ── 5. 공명 ──
    throwStep({ id: 'throw3', ch: 'streak', title: '공명', body: '「운세 다트」도 던져 보세요. 이번에도 앞면이 나오면 좋은 일이 생겨요!', coin: DT, force: 'dart' }),
    info('streak', 'streak', '공명(스트릭)', "같은 면이 연속되면 '공명'! 2연속부터 마지막 코인의 판돈 +2, 3연속이면 코인 1장 뽑기, 4연속이면 모조 +1. 가장자리(E)는 어느 면과도 이어져요.", () => [R.tableCoinRect(0), R.tableCoinRect(1), R.tableCoinRect(2)], { when: settled, extraH: 18, draw: (g, r) => drawStreakRow(g, r, 3), prefer: 'bottom' }),
    // ── 6. 콜 ──
    info('callrule', 'call', '콜: 앞/뒤 예측', '던지기 전에 앞/뒤를 콜해요. 맞으면 그 코인 효과 ×1.5, 틀리면 효과 무효! 가장자리는 항상 적중이에요. 앞면 확률이 67% 이상일 때 콜이 이득이에요.', () => [R.callRect()], { prefer: 'right' }),
    {
      id: 'callpick', ch: 'call', kind: 'action', title: '앞면을 콜해요', prefer: 'right',
      body: () => `지금 행운은 +${eng().player.luck}! 「껍질 방패」의 앞면 확률은 ${pHOf('BAS_shell')}%예요. 67%를 넘으니 콜 찬스! 「앞」 버튼을 눌러 보세요.`,
      onEnter() { clearSel(); }, targets: () => [R.callButtonRect('H')], allow: () => [R.callButtonRect('H')],
      hint: () => ({ from: { x: 100, y: 330 }, to: { x: 64, y: 302 }, period: 60 }),
      accept: () => false, done: () => S.callSel === 'H',
    },
    throwStep({ id: 'throw4', ch: 'call', title: '콜하고 던지기', body: '앞면 콜이 선택됐어요. 이제 「껍질 방패」를 던져요!', coin: SH, force: 'shell', call: 'H', keepCall: true }),
    info('callhit', 'call', '콜 적중!', '앞면이 나와서 콜 성공! 방패 효과가 ×1.5 가 돼요. 4연속 공명으로 모조도 +1 받았어요. 빗나갔다면 이 방패는 효과가 사라졌을 거예요.', () => [R.tableCoinRect(3), R.mojoRect()], { when: settled, prefer: 'top' }),
    // ── 7. 정산 ──
    info('preview', 'settle', '정산 전에 확인', () => `트립이 ${eng().player.trip}칸이라 피해에 ×${((10 + eng().player.trip) / 10).toFixed(1)} 배수가 붙어요. 방어는 배수가 없어요. 버튼 위 예상값: 피해 ${Math.round(S.preview.damage)}, 방어 ${Math.round(S.preview.block)}.`, () => [R.gaugeRect(), R.cashoutRect(true)], { prefer: 'top' }),
    cashoutStep({ id: 'cashout1', ch: 'settle', title: '정산!', body: "「정산」 버튼을 눌러 효과를 터뜨려요. 테이블 왼쪽 코인부터 차례로 발동해요.", done: () => turn() >= 2, after: 4 }),
    {
      id: 'settlewatch', ch: 'settle', kind: 'watch', title: '정산 연출', body: '코인이 왼쪽부터 터져요! 피해는 트립 배수를 받고, 방어는 받지 않아요.',
      targets: () => [R.fieldRect()], panelPos: { x: 170, y: -8 }, done: () => settled() && !S.resolving, minTicks: 80,
    },
    info('enemyturn', 'settle', '적의 턴', '적은 의도대로 공격(8)했지만, 방어도 12가 먼저 막아 줘서 내 체력은 그대로예요! 의도 숫자를 보고 방어를 얼마나 쌓을지 정하는 게 핵심이에요.', () => [R.hpRect(), R.enemyHpRect(enemyX(), enemyHead())], { when: () => settled() && turn() === 2, prefer: 'bottom' }),
    info('newturn', 'settle', '턴 종료와 새 턴', '턴이 끝나면 손패는 버려지고 테이블은 비워져요. 새 턴엔 코인 5장을 새로 뽑고, 모조 3·트립 0·행운은 기본값으로 돌아와요. 적 HP는 6밖에 안 남았어요!', () => [R.handRect(S.disp.hand.length), R.mojoRect(), R.gaugeRect(), R.luckRect()], { prefer: 'top' }),
    // ── 8. 트립·푸시·배드 트립 ──
    info('trip', 'risk', '트립과 배드 트립', '트립 4까지는 안전해요. 그 위에서는 던질 때마다 (트립−4)×20% 확률로 배드 트립! 테이블 코인이 전부 녹아 사라지고, 잃은 코인 수만큼 체력도 깎여요.', () => [R.gaugeRect()], { prefer: 'right', extraH: 30, draw: (g, r) => drawTripTable(g, r) }),
    anyThrow({ id: 'risk1', ch: 'risk', title: '코인 3개 던지기', body: '이번 턴은 일부러 위험을 체험해 볼게요. 먼저 모조 3개로 코인 세 개를 던져 보세요. 아무 코인이나 좋아요.', force: () => [FORCE.t2a, FORCE.t2b, FORCE.t2c][Math.min(2, tableN())], done: () => tableN() >= 3 }),
    info('push', 'risk', '푸시: 한 번 더!', "모조가 바닥났어요! 그래도 손패에 모조로 던질 수 있는 코인이 하나도 없으면 '푸시'로 한 번 더 던질 수 있어요. 대신 트립 +2! 지금 3 → 5라서 20% 위험이에요.", () => [R.mojoRect(), R.handRect(S.disp.hand.length)], { when: settled, prefer: 'top' }),
    anyThrow({ id: 'risk2', ch: 'risk', title: '푸시로 던지기', body: '아무 코인이나 하나 더 던져요. 손패 코인에는 푸시(트립 +2)라고 표시돼요. 20% 판정이 나와요!', force: () => FORCE.push1, done: () => tableN() >= 4 }),
    info('pushok', 'risk', '아슬아슬 통과!', '20% 판정을 통과했어요! 푸시한 코인이 판돈을 늘려 줬어요. 하지만 한 번 더 푸시하면 트립 7 → 60% 위험! 이득과 위험을 저울질하세요.', () => [R.gaugeRect(), R.tableRect()], { when: settled, prefer: 'bottom' }),
    anyThrow({ id: 'risk3', ch: 'risk', title: '일부러 한 번 더!', body: '이번엔 일부러 60% 위험을 감수하고 푸시해 볼게요. 어떤 일이 생기는지 잘 보세요.', force: () => FORCE.push2, done: () => eng().stats.busts >= 1 }),
    info('bust', 'risk', '배드 트립!', '테이블 코인 5장이 전부 녹아 없어졌고, 5장만큼 체력도 5 잃었어요. 이런 일이 생겨요. 멈출 줄 아는 것도 실력! 보통은 안전선 근처에서 정산하는 게 이득이에요.', () => [R.tableRect(), R.hpRect()], { when: () => settled() && !S.overlay.melting, prefer: 'bottom' }),
    cashoutStep({ id: 'endturn', ch: 'risk', title: '턴 종료', body: "테이블이 비어도 '턴 종료' 버튼으로 턴을 넘길 수 있어요. 눌러 보세요.", done: () => turn() >= 3, after: 4 }),
    // ── 9. 가장자리 · 마무리 ──
    {
      id: 'edge', ch: 'edge', kind: 'watch', title: '가장자리(Edge) 시연', body: '아주 가끔(약 2%) 코인이 옆으로 서요. 시연을 위해 한 번 만들어 볼게요. 지켜보세요!',
      targets: () => [R.fieldRect()], panelPos: { x: 170, y: -8 }, when: () => settled() && turn() === 3,
      tick(t) {
        if (t < 40 || tableN() > 0) return;
        const c = edgeCoin();
        if (c && S.canThrow()) { S.sel = c.inst; S.throwCoin(c.inst, { from: coinCenter(c.inst) }); }
      },
      accept: (a) => tossOf(a) && a.inst === edgeCoin().inst, force: 'edge',
      done: () => tableN() >= 1 && settled(), minTicks: 80,
    },
    info('edgefx', 'edge', '가장자리 효과', '가장자리는 앞면 효과와 뒷면 효과가 둘 다 발동해요! 콜은 항상 적중하고, 공명에서는 어느 면과도 이어지는 만능 면이에요. 이 코인은 피해 6+3=9!', () => [R.tableCoinRect(0)], { when: settled, prefer: 'bottom' }),
    cashoutStep({ id: 'finish', ch: 'edge', title: '마무리 정산', body: '적 HP는 6! 정산하면 가장자리 코인의 피해 9가 들어가 쓰러뜨려요. 정산 버튼을 눌러요.', done: () => S.run.screen !== 'battle' || eng().phase === 'over', after: 0 }),
  ];
}
