p = 'src/client/scenes/shop.js'
s = open(p).read()

old = """  function speak(kind) {
    const arr = (lines && lines[kind]) || [];
    if (!arr.length) return;
    talkCount++;
    const txt = arr[(run().stats.floors * 3 + talkCount * 5 + (run().seed.length % 7)) % arr.length];
    say = { text: txt, shown: 0, born: t };
  }
"""
new = """  /** 호버 중인 칸 종류(coin/relic/item/svc-remove…). 딜러가 엉뚱한 칸 얘기를 하지 않게 browse 대사를 거른다(HW-22). */
  function hoverKind(key) {
    if (!key) return null;
    const [k, i] = key.split(':');
    return k === 'svc' ? `svc-${SERVICES[Number(i)] ? SERVICES[Number(i)].id : ''}` : k;
  }
  const BROWSE_TOPIC = { coin: /앞면|뒷면|희귀/, relic: /유물/, item: /캔디/, 'svc-remove': /제거/, 'svc-reforge': /리포지/ };
  const ANY_TOPIC = Object.values(BROWSE_TOPIC);

  function speak(kind, about = null) {
    let arr = (lines && lines[kind]) || [];
    if (kind === 'browse' && about) {
      const mine = BROWSE_TOPIC[about];
      arr = arr.filter((l) => (mine && mine.test(l)) || !ANY_TOPIC.some((re) => re.test(l)));
    }
    if (!arr.length) return;
    talkCount++;
    const txt = arr[(run().stats.floors * 3 + talkCount * 5 + (run().seed.length % 7)) % arr.length];
    say = { text: txt, shown: 0, born: t, kind, about };
  }
"""
assert old in s
s = s.replace(old, new)

old = "      if (hoverKey && hoverKey !== lastHoverKey && t - lastBrowse > 150 && t - say.born > 120) { lastBrowse = t; speak('browse'); }"
new = """      const hk = hoverKind(hoverKey);
      const stale = say.kind === 'browse' && say.about && hk && hk !== say.about; // 이전 호버 대사가 남아 있으면 즉시 교체
      if (hoverKey && hoverKey !== lastHoverKey && (stale || (t - lastBrowse > 150 && t - say.born > 120))) { lastBrowse = t; speak('browse', hk); }"""
assert old in s
s = s.replace(old, new)
open(p, 'w').write(s)
print('ok')
