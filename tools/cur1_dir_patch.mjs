import fs from 'node:fs';
const rep = (t, a, b) => { if (!t.includes(a)) throw new Error('missing: ' + a); return t.replace(a, () => b); };
let p = 'src/client/battle/director.js';
let t = fs.readFileSync(p, 'utf8');
t = rep(t, 'export class Director {', `let curseHinted = false; // 첫 자동 토스에만 한 줄 안내(새 해설 카드 없이 배너 부제로)

export class Director {`);
t = rep(t, '  /** 연출 속도 배율(1·1.5·2). 환경이 주지 않으면 1. */', `  /** 저주 코인 강제 토스(CUR1): 뽑힌 저주는 손에 머무르지 않게, 뒤에 같은 inst 의 auto 토스가 있으면 draw 를 이연한다. */
  deferCurseDraw(ev, job) {
    const E = this.E;
    let rare = null;
    try { rare = E.content.getCoin(ev.id).rarity; } catch { return false; }
    if (rare !== 'curse' || !job || !job.events) return false;
    const at = job.events.indexOf(ev);
    if (at < 0 || !job.events.slice(at + 1).some((e) => e.t === 'toss' && e.auto && e.inst === ev.inst)) return false;
    if (!this.deferred) this.deferred = new Map();
    this.deferred.set(ev.inst, ev);
    return true;
  }

  /** 자동 토스 도입(≈0.25초): 이연한 draw 를 조용히 반영하고, 보라 "저주!" 배너를 띄운다. reduceFx 에선 정적 문구만. */
  *curseIntro(ev) {
    const E = this.E;
    const dv = this.deferred && this.deferred.get(ev.inst);
    if (dv) { this.deferred.delete(ev.inst); this.apply(dv); }
    if (this.fast) return;
    const red = E.reduce();
    E.overlay.bigText('저주!', TABLE_CENTER.x, 84, { scale: 2, color: C.violet_4, chroma: red ? 0 : 2, ticks: 36 });
    if (!curseHinted) {
      curseHinted = true;
      E.ctx.fx.text('저주 코인은 뽑히면 저절로 던져져요', TABLE_CENTER.x, 118, { font: 'sm', color: C.violet_4, ticks: 72, rise: 0 });
    }
    this.sfx('sfx_status_debuff');
    yield 14;
  }

  /** 자동 토스 착지(≈0.25초): 판에 꽂히는 짧은 팝. */
  *curseLand(ev) {
    const E = this.E;
    const idx = E.disp.table.findIndex((x) => x.inst === ev.inst);
    const e = E.disp.table[idx];
    if (!e || this.fast) return;
    e.pulse = 8;
    if (!E.reduce()) {
      const s = tableSlot(idx);
      E.ctx.fx.burst('dust', s.cx, s.cy, { count: 6, color: PAL[9] });
    }
    yield 14;
  }

  /** 연출 속도 배율(1·1.5·2). 환경이 주지 않으면 1. */`);
t = rep(t, '    const fl = E.flights.get(ev.inst);\n    // 던질 때 지불하는 것', '    if (ev.auto) yield* this.curseIntro(ev);\n    const fl = E.flights.get(ev.inst);\n    // 던질 때 지불하는 것');
t = rep(t, "    for (const t of tailEvs) if (t.t === 'streak') this.applyTail(t);\n    if (fl && !this.fast) yield () => fl.t >= fl.land + 8;\n    return", "    for (const t of tailEvs) if (t.t === 'streak') this.applyTail(t);\n    if (ev.auto) yield* this.curseLand(ev);\n    if (fl && !this.fast) yield () => fl.t >= fl.land + 8;\n    return");
t = rep(t, "      case 'draw': {\n        this.apply(ev);", "      case 'draw': {\n        if (this.deferCurseDraw(ev, job)) break;\n        this.apply(ev);");
fs.writeFileSync(p, t);
p = 'src/client/battle/v2/director.js';
t = fs.readFileSync(p, 'utf8');
t = rep(t, '    const tailEvs = events.slice(i + 1, i + 1 + tail);\n    const fl = E.flights.get(ev.inst);\n    if (fl && !this.fast)', '    const tailEvs = events.slice(i + 1, i + 1 + tail);\n    if (ev.auto) yield* this.curseIntro(ev);\n    const fl = E.flights.get(ev.inst);\n    if (fl && !this.fast)');
t = rep(t, '    if (fl && !this.fast) yield () => fl.t >= fl.land + 6;\n    return i + 1 + tail;', '    if (ev.auto) yield* this.curseLand(ev);\n    if (fl && !this.fast) yield () => fl.t >= fl.land + 6;\n    return i + 1 + tail;');
fs.writeFileSync(p, t);
