R = '/home/agent/work/tripflip/'


def sub(path, old, new, count=1):
    s = open(R + path).read()
    assert s.count(old) == count, (path, old[:60], s.count(old))
    open(R + path, 'w').write(s.replace(old, new))


B = 'src/client/scenes/battle_v2.js'

# ── go(): 스케줄·힌트 큐·키워드 게이트·원인 말풍선 중재
sub(B, "        ex = isTutorial ? NO_EXPLAIN : createExplainCardV2(",
    """        setupProgressive();
        ex = isTutorial ? NO_EXPLAIN : createExplainCardV2(""")
sub(B, "        tut = isTutorial ? createBattleTutorialV2(",
    """        if (!isTutorial && hintQ) { const prev = S.onEvents; S.onEvents = (evs) => { if (prev) prev(evs); hintQ.offer(evs); }; } // 첫 발생 힌트(FX26)
        S.p2Block = () => !!((tut && tut.active) || (ex && ex.active)); // 튜토리얼·해설 카드가 떠 있으면 원인 말풍선은 만들지 않는다
        tut = isTutorial ? createBattleTutorialV2(""")

# ── 헬퍼: setupProgressive / markBattleDone (scene 객체 위)
sub(B, "  const scene = {\n    enter(_c, params) {",
    """  /** 점진적 공개(FX26): 이 프로필의 전투 순번·스케줄·한 줄 힌트 큐·키워드 패널 게이트를 이번 전투에 맞춘다. 튜토리얼 전투는 자기 안내만 쓴다. */
  function setupProgressive() {
    hintQ = null;
    setKeywordGate(null);
    if (isTutorial) { battleNo = 3; return; }
    const st = () => ctx.state.settings;
    battleNo = !hintSeen(st(), 'firstBattle') ? 1 : !hintSeen(st(), 'secondBattle') ? 2 : 3;
    const schedule = createSchedule(ctx.raw2 && ctx.raw2.concepts_schedule);
    if (battleNo === 1) setKeywordGate((id) => { const c = schedule.get(id); return !c || c.stage === 'core' || hintSeen(st(), id); }); // 첫 전투: 핵심 개념만 설명 패널
    hintQ = createHintQueue({
      schedule, getSettings: st, kwOf: (id) => kwIndex().get(id),
      enabled: () => !tutorialSuppressed(ctx) && ctx.explain.enabled(),
      onSeen: (ids) => { try { ctx.state.patchSettings(seenPatchAll(st(), ids)); ctx.explain.noteKeywords(ids); } catch { /* 저장 실패해도 진행 */ } },
    });
  }
  /** 전투를 마치고 나갈 때: 첫·둘째 전투를 끝냈다고 기록한다(이후 안내 줄·핵심 UI 제한이 풀린다). */
  function markBattleDone() {
    if (isTutorial || battleNo > 2) return;
    try { ctx.state.patchSettings(seenPatchAll(ctx.state.settings, [battleNo === 1 ? 'firstBattle' : 'secondBattle'])); } catch { /* 저장 실패해도 진행 */ }
  }

  const scene = {
    enter(_c, params) {""")
sub(B, "    leaving = true;\n    ctx.explain.clearQueue();\n    if (S.run.screen === 'over') {",
    "    leaving = true;\n    ctx.explain.clearQueue();\n    markBattleDone();\n    if (S.run.screen === 'over') {")

# ── exit: 게이트 해제
sub(B, "    exit() {\n      if (S) { for (const f of S.flights.values())",
    "    exit() {\n      setKeywordGate(null);\n      if (S) { for (const f of S.flights.values())")

# ── render: P2 중재
old = """      const hs = hold.state();
      tipUp = false;
      const cur = ctx.scenes.current();
      const tip0 = pin || (hs.active && hs.key ? hotByKey(hs.key) : null);
      const overEnemy = !!tip0 && (tip0.kind === 'enemy' || tip0.kind === 'intent');
      setTipAvoid(cur && cur.scene !== me() ? [] : [THROW_BTN, CASHOUT_BTN, MENU, ...(overEnemy ? [HAND_ZONE] : []), ...(oddsRect ? [oddsRect] : []), ...(S.disp.pending ? [{ x: 446, y: PENDING_Y + 1, w: 78, h: 22 }] : [])], 'battle');
      if (!ui.hasModal() && !tray.isOpen() && !(ex && ex.active) && !(tut && tut.active)) {
        const target = pin || (hs.active && hs.key ? hotByKey(hs.key) : null);
        if (target && !((target.kind === 'cashout' || target.kind === 'settleLine') && (S.note || S.resolving))) { // 정산 결과 줄을 툴팁이 가리지 않게
          const tip = tipForV2(V, target);
          const overTable = target.kind === 'cashout' || target.kind === 'settleLine'; // 정산 호버: 툴팁 1개를 판 위쪽에(손패·버튼을 안 가린다, FX16-4)
          if (tip) tipUp = true;
          layers.add(Z.TOOLTIP, (gg) => drawTip(gg, tip, overTable ? TABLE_PANEL : (target.rect || target), overTable || hs.touch ? 'above' : 'right'), { id: 'tooltip' });
          if (tip && ctx.explain) ctx.explain.noteTip(tip);
        }
      }
      layers.add(Z.HINT_LINE, (gg) => drawInfo(gg), { id: 'info' }); // 안내 줄·막대는 툴팁 아래(FX20)
"""
new = """      const hs = hold.state();
      tipUp = false;
      const cur = ctx.scenes.current();
      const tip0 = pin || (hs.active && hs.key ? hotByKey(hs.key) : null);
      const overEnemy = !!tip0 && (tip0.kind === 'enemy' || tip0.kind === 'intent');
      setTipAvoid(cur && cur.scene !== me() ? [] : [THROW_BTN, CASHOUT_BTN, MENU, ...(overEnemy ? [HAND_ZONE] : []), ...(oddsRect ? [oddsRect] : []), ...(S.disp.pending ? [{ x: 446, y: PENDING_Y + 1, w: 78, h: 22 }] : [])], 'battle');
      // ── 정보 위계(FX26): 동시에 보이는 P2 는 1개. 원하는 것들을 알리고 중재자가 고른 하나만 그린다.
      let tipDraw = null;
      if (!ui.hasModal() && !tray.isOpen()) {
        const target = pin || (hs.active && hs.key ? hotByKey(hs.key) : null);
        if (target && !((target.kind === 'cashout' || target.kind === 'settleLine') && (S.note || S.resolving))) { // 정산 결과 줄을 툴팁이 가리지 않게
          const tip = tipForV2(V, target);
          if (tip) tipDraw = { tip, target };
        }
      }
      const hrow = hintRow();
      const causeLive = S.tick < (S.causeUntil || 0) && !!S.causeRect;
      p2.clear();
      p2.hold(holdsP2(p2Tier()));
      p2.want('tutorial', !!(tut && tut.active));
      p2.want('explain', !!(ex && ex.active));
      p2.want('cause', causeLive);
      p2.want('tooltip', !!tipDraw);
      p2.want('hint', !!hrow);
      S.p2Now = p2.winner();
      if (causeLive && p2.allowed('cause')) layers.add(Z.HINT_LINE, () => {}, { id: 'causeBubble', rect: S.causeRect });
      if (tipDraw && p2.allowed('tooltip')) {
        const { tip, target } = tipDraw;
        const overTable = target.kind === 'cashout' || target.kind === 'settleLine'; // 정산 호버: 툴팁 1개를 판 위쪽에(손패·버튼을 안 가린다, FX16-4)
        tipUp = true;
        layers.add(Z.TOOLTIP, (gg) => drawTip(gg, tip, overTable ? TABLE_PANEL : (target.rect || target), overTable || hs.touch ? 'above' : 'right'), { id: 'tooltip' });
        if (ctx.explain) ctx.explain.noteTip(tip);
      }
      hintRect = null;
      if (hrow && p2.allowed('hint')) {
        layers.add(Z.HINT_LINE, (gg) => drawHintRow(gg, hrow), { id: 'hintLine' });
        if (hrow.ev && hintQ) hintQ.shown();
      }
      layers.add(Z.HINT_LINE, (gg) => drawInfo(gg), { id: 'info' }); // 던지기 직전 막대·선택 안내는 툴팁 아래(FX20)
"""
sub(B, old, new)

# p2Tier: 연출 단계(0~4) — 토스·정산 연출 tier 와 서스펜스 중 가장 높은 것
sub(B, "  /** 해설 카드: 전투 이벤트에서 모은 개념을",
    """  /** 지금 연출 단계(0~4): 서스펜스·정산 연출·날아가는 코인의 tier 중 가장 높은 것. 3 이상이면 P2 는 잠깐 보류(infohier.holdsP2). */
  function p2Tier() {
    let tier = S.suspenseUntil > S.tick ? 3 : 0;
    if (S.dir && S.dir.busy && S.dir.tier) tier = Math.max(tier, S.dir.tier);
    for (const f of S.flights.values()) if (f.visible && f.tier != null) tier = Math.max(tier, f.tier);
    return tier;
  }

  /** 해설 카드: 전투 이벤트에서 모은 개념을""")
