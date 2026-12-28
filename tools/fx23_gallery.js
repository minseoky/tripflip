// FX23 갤러리: 게임 페이지 안에서 등급별 코인·유물 그림을 한 장에 모아 그린다(page.evaluate 로 실행).
// 인자 { mode: 'coins'|'relics'|'hand', reduce: bool, frames: 그릴 틱 수 }
async (opt) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const aura = await import('/src/client/gfx/aura.js');
  const cards = await import('/src/client/runscreens/cards.js');
  const coins = await import('/src/client/gfx/coins.js');
  const rr = await import('/src/client/gfx/relicrarity.js');
  const spr = await import('/src/client/gfx/sprites.js');
  const txt = await import('/src/client/text.js');
  const rt = await import('/src/client/gfx/relictray.js');
  const rfx = await import('/src/client/gfx/relicfx.js');
  const c = ctx.contentV2 || ctx.content;
  document.getElementById('fx23cv')?.remove();
  const cv = document.createElement('canvas');
  cv.id = 'fx23cv'; cv.width = 640; cv.height = 360;
  cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:99999;image-rendering:pixelated;background:#120a2a';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const pick = (r) => c.listCoins({ rarity: r })[0];
  const view = (id) => c.coinView({ id, up: { H: 0, T: 0 }, merged: false });
  const rar = ['common', 'uncommon', 'rare', 'curse'];
  const relics = c.listRelics();
  const arts = relics.map((r) => r.art);
  const defs = rar.map((r, i) => ({ id: 'REL_demo_' + r, name: ['낡은 부적', '청록 렌즈', '자색 왕관', '금 간 족쇄'][i], art: arts[i + 3], rarity: r, text: '데모 유물.', manual: false }));
  const defsM = defs.map((d) => ({ ...d, id: d.id + 'M', manual: { perCombat: 1, effects: [] } }));
  const names = { common: '일반', uncommon: '고급', rare: '희귀', curse: '저주' };
  window.__fx23 = { running: true };
  let t = 0;
  const draw = () => {
    g.fillStyle = txt.PAL[1]; g.fillRect(0, 0, 640, 360);
    aura.auraBeginFrame();
    const reduce = opt.reduce;
    txt.drawText(g, `FX23 ${opt.mode} reduce=${reduce}`, 6, 4, { font: 'sm', color: txt.C.white });
    if (opt.mode === 'coins') {
      rar.forEach((r, i) => {
        const cid = pick(r) ? pick(r).id : null; if (!cid) return;
        const x = 20 + i * 154;
        cards.drawCoinCard(g, view(cid), x, 40, { scale: 2, frame: 0, clock: ctx.cycle.clock, hover: i === 3 && opt.hover });
        txt.drawText(g, names[r] + ' 링' + aura.ringCount(r), x + 48, 12 + 20, { font: 'sm', align: 'center', color: txt.C.white });
      });
      // 작은 카드(상점/주머니식 scale 1) + 도감식 compact
      rar.forEach((r, i) => {
        const cid = pick(r).id;
        cards.drawCoinCard(g, view(cid), 30 + i * 74, 200, { scale: 1, frame: 0, clock: ctx.cycle.clock });
        coins.drawCoin(g, view(cid), { x: 330 + i * 70, y: 200, aura: 'compact', clock: ctx.cycle.clock, auraClip: { x: -18, y: -18, w: 36, h: 36 } });
        coins.drawCoin(g, view(cid), { x: 330 + i * 70, y: 270, scale: 2, aura: 'full', clock: ctx.cycle.clock });
      });
    } else if (opt.mode === 'hand') {
      g.fillStyle = txt.PAL[0]; g.fillRect(0, 30, 640, 150);
      rar.forEach((r, i) => {
        const cid = pick(r).id;
        coins.drawCoin(g, view(cid), { x: 60 + i * 60, y: 90, aura: 'subtle', clock: ctx.cycle.clock });
        coins.drawCoin(g, view(cid), { x: 330 + i * 70, y: 90, scale: 2, aura: 'subtle', clock: ctx.cycle.clock });
      });
      // 눌 종족(어두운 배경) 판 위
      g.fillStyle = '#05030f'; g.fillRect(0, 200, 640, 160);
      rar.forEach((r, i) => { coins.drawCoin(g, view(pick(r).id), { x: 60 + i * 60, y: 250, aura: 'full', clock: ctx.cycle.clock }); });
    } else {
      // 유물: 칸 테두리(패시브/사용형, 정상/호버), 카드, 트레이
      rar.forEach((r, i) => {
        [defs[i], defsM[i]].forEach((d, k) => {
          [false, true].forEach((hov, h) => {
            const x = 20 + i * 70 + h * 0, y = 24 + k * 34 + h * 0;
            void x; void y;
          });
          const x = 16 + i * 62, y = 22 + k * 30;
          spr.drawAsset(g, 'ui_slot_relic', x, y, { frame: 0 });
          spr.drawIcon(g, d.art, x + 1, y + 1);
          rr.drawRelicFrame(g, x, y, d.rarity, { manual: !!d.manual });
          if (d.manual) rfx.drawManualFx(g, { x, y }, { info: rfx.relicUseState({ def: d, outside: true }), now: t * 16, hov: false, reduce });
        });
      });
      // 유물 줄(트레이 스타일, 붙어 있는 칸)
      defs.concat(defsM).forEach((d, i) => {
        const x = 280 + i * 26, y = 22;
        spr.drawAsset(g, 'ui_slot_relic', x, y, { frame: 0 }); spr.drawIcon(g, d.art, x + 1, y + 1);
        rr.drawRelicFrame(g, x, y, d.rarity, { manual: !!d.manual });
        if (d.manual) rfx.drawManualFx(g, { x, y }, { info: rfx.relicUseState({ def: d, outside: true }), now: t * 16, reduce });
      });
      // 카드(보상 유물 카드 스타일)
      defs.forEach((d, i) => {
        const rc = { x: 8 + (i % 2) * 316, y: 88 + Math.floor(i / 2) * 84, w: 306, h: 76 };
        spr.drawPanel(g, 'ui_frame_warm', rc.x, rc.y, rc.w, rc.h);
        txt.drawText(g, '★ 유물 획득!', rc.x + 10, rc.y + 6, { font: 'sm', color: txt.C.lime_3, shadow: true });
        rr.drawRelicAura(g, d, rc.x + 34, rc.y + 46, 48, { reduceFx: reduce, clip: { x: -32, y: -28, w: 64, h: 58 } });
        spr.drawIcon(g, d.art, rc.x + 10, rc.y + 22, { scale: 2 });
        txt.drawText(g, d.name, rc.x + 66, rc.y + 21, { font: 'md', color: txt.C.yellow_3, shadow: true });
        rr.drawRelicChips(g, rc.x + 66, rc.y + 36, i === 1 ? defsM[1] : d);
        txt.drawText(g, rr.relicTitle(d), rc.x + 66, rc.y + 52, { font: 'sm', color: txt.C.white, shadow: true });
      });
      // 트레이
      const tx = 8; const ty = 262;
      spr.drawPanel(g, 'ui_frame_dark', tx, ty, 300, 60);
      defs.concat(defsM).forEach((d, i) => {
        const x = tx + 8 + i * 28, y = ty + 8;
        spr.drawAsset(g, 'ui_slot_relic', x, y, { frame: i === 2 ? 1 : 0 }); spr.drawIcon(g, d.art, x + 1, y + 1);
        rr.drawRelicFrame(g, x, y, d.rarity, { manual: !!d.manual, hov: i === 2 });
        if (d.manual) rfx.drawManualFx(g, { x, y }, { info: rfx.relicUseState({ def: d, outside: true }), now: t * 16, hov: false, reduce });
      });
      // 슬롯+오라(상점 행)
      defs.forEach((d, i) => {
        const x = 330 + (i % 2) * 150, y = 262 + Math.floor(i / 2) * 40;
        spr.drawPanel(g, 'ui_frame_panel', x, y, 148, 34);
        cards.drawSlotIcon(g, 'relic', d.art, x + 4, y + 4, { def: d, aura: true, auraClip: { x: -13, y: -13, w: 144, h: 34 } });
        txt.drawText(g, d.name, x + 36, y + 10, { font: 'sm', color: txt.C.yellow_3, shadow: true });
      });
    }
  };
  aura.auraTick(opt.reduce);
  for (let i = 0; i < (opt.frames || 40); i++) { t++; aura.auraTick(opt.reduce); draw(); await new Promise((r) => setTimeout(r, 16)); }
  draw();
  return 'ok';
}
