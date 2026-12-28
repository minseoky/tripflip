R = '/home/agent/work/tripflip/'


def sub(path, old, new, count=1):
    s = open(R + path).read()
    assert s.count(old) == count, (path, old[:60], s.count(old))
    open(R + path, 'w').write(s.replace(old, new))


B = 'src/client/scenes/battle_v2.js'

# ── imports
sub(B, "import { needsV2Prompt, tutorialSuppressed } from '../tutorial/progress.js';",
    "import { needsV2Prompt, tutorialSuppressed } from '../tutorial/progress.js';\n"
    "import { createP2Arbiter, holdsP2, pickHintRow } from '../gfx/infohier.js';\n"
    "import { createSchedule, hintSeen } from '../explain/schedule.js';\n"
    "import { createHintQueue, seenPatchAll } from '../battle/v2/hints.js';\n"
    "import { kwIndex } from '../keywords/index.js';\n"
    "import { setKeywordGate } from '../keywords/draw.js';")

# ── 상태
sub(B, "  let oddsRect = null; // 마지막으로 그린 막대 영역(검수·스모크용)\n",
    "  let oddsRect = null; // 마지막으로 그린 막대 영역(검수·스모크용)\n"
    "  const p2 = createP2Arbiter(); // FX26: 동시에 보이는 학습·맥락(P2) 정보는 1개 — 튜토리얼 > 해설 카드 > 원인 말풍선 > 툴팁 > 한 줄 힌트\n"
    "  let hintQ = null; // 처음 일어난 사건의 한 줄 힌트 큐(battle/v2/hints.js)\n"
    "  let battleNo = 2; // 이 프로필의 몇 번째 전투인가(1 = 첫 전투: 핵심 UI 만, 2 = 안내 줄 허용, 3+ = 이후)\n"
    "  let hintRect = null; // 이번 프레임 한 줄 힌트 영역(layer_audit 용)\n")

# ── buildView
sub(B, "      badges: S.badges(),\n",
    "      badges: S.badges(), hideStreak: battleNo === 1 && !hintSeen(S.settings(), 'streak'),\n")

# ── drawInfo: 안내 줄 부분을 hintRow()/drawHintRow() 로 분리
old_start = "    } else if (tipUp) {\n      // 툴팁이 떠 있는 동안 아래 계층의 안내 줄은 쉰다(반쯤 가려진 글자 방지, FX20).\n    } else if (S.resolving && S.dir.busy && !S.ending) {"
new_start = "    } else if (S.resolving && S.dir.busy && !S.ending) {"
sub(B, old_start, new_start)
s = open(R + B).read()
i = s.index("    } else if (tut && tut.active) {\n      // 튜토리얼 중에는 안내 패널이")
j = s.index("  function drawEnemyMarks(g) {")
new_tail = """    }
  }

  /** 하단 안내 줄 후보 1줄(FX26 정보 위계): 방금 일어난 사건의 한 줄 힌트 > 상황 > 대상 > 유물 > 소모품 > 다음 목표. 막대·선택 모드·연출 중·튜토리얼 중에는 없다. */
  function hintRow() {
    const d = S.disp;
    if (d.pending || S.itemTarget || S.locked() || (tut && tut.active) || (S.resolving && S.dir.busy) || S.ending) return null;
    const hh = hover && hover.kind === 'handCoin' ? d.hand[hover.index] : null;
    const cid = S.sel || (hh && hh.inst);
    if (cid && d.hand.some((x) => x.inst === cid)) return null; // 던지기 직전 막대가 같은 자리를 쓴다
    const ev = hintQ && hintQ.head();
    if (ev) return { text: ev.text, color: C.cyan_3, prio: 0, ev: true };
    const rows = [];
    const guide = battleNo <= 2 && S.real && S.real.stats.tosses === 0; // 조작 안내는 첫 두 전투의 첫 토스 전까지만
    if (guide && d.hand.length && d.table.length === 0) rows.push({ text: '코인을 골라 위로 끌어 던지세요', color: C.mauve_2, prio: 1 });
    else if (battleNo <= 2 && d.table.length > 0 && (!d.hand.length || (S.real && S.real.stats.cashouts === 0))) {
      // KID(T1): 정산을 왜 눌러야 하는지 — 첫 정산 전(또는 손이 빈 뒤)에만 한 줄로 알려 준다.
      rows.push({ text: d.hand.length ? '더 던지거나, 정산을 눌러 판의 코인을 한꺼번에 써요' : '코인을 다 던졌어요. 정산을 눌러요', color: C.yellow_3, prio: 1 });
    }
    if (multiTargetHint && S.real && S.real.stats.tosses === 0 && d.hand.length) rows.push({ text: '적을 눌러 공격 대상을 바꿔요 (▼ 가 지금 대상)', color: C.yellow_3, prio: 2 });
    if (manualHint && S.real && S.real.stats.tosses === 0 && d.hand.length) rows.push({ text: `${josa(manualHint, '은/는')} 눌러서 쓰는 유물이에요`, color: C.yellow_3, prio: 3 });
    // KID #9: 소모품(젤리)을 받고도 쓰는 법을 몰랐다 → 소모품이 있고 아직 한 번도 안 던졌으면 한 줄.
    if (d.hand.length && d.table.length === 0 && (d.items || []).some(Boolean) && S.real && S.real.stats.tosses === 0) rows.push({ text: '위쪽 칸의 소모품은 눌러서 써요', color: C.lime_3, prio: 4 });
    const goal = battleNo >= 2 && d.hand.length && S.hv ? nextGoalLine(S.hv.table, S.real.player.heat) : null; // 첫 전투는 열기 배수 목표를 숨긴다
    if (goal) rows.push({ text: goal.text, color: C.cyan_3, prio: 5 });
    return pickHintRow(rows);
  }
  function drawHintRow(g, row) {
    const w = measureText(row.text, 'sm');
    hintRect = { x: 250 - (w >> 1), y: 257, w, h: 10 };
    drawText(g, row.text, 250, 258, { font: 'sm', align: 'center', color: row.color, outline: PAL[0] });
  }

"""
s = s[:i] + new_tail + s[j:]
open(R + B, 'w').write(s)
