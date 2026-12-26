// 테스트 전용 가짜 Web Audio(헤드리스). *.test.js 가 아니므로 단독 실행되지 않는다.
class Param {
  constructor(v = 0) { this.value = v; this.calls = []; }
  setValueAtTime(v, t) { this.value = v; this.calls.push(['set', v, t]); }
  linearRampToValueAtTime(v, t) { this.calls.push(['lin', v, t]); this.target = v; }
  setTargetAtTime(v, t, tc) { this.value = v; this.calls.push(['tgt', v, t, tc]); }
  cancelScheduledValues() {}
}
class Node { connect(n) { (this.out ||= []).push(n); return n; } }

export class FakeAudioContext {
  constructor() {
    this.currentTime = 0;
    this.state = 'suspended';
    this.destination = new Node();
    this.sources = [];
    this.gains = [];
    this.compressors = [];
    FakeAudioContext.last = this;
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createGain() { const g = new Node(); g.gain = new Param(1); this.gains.push(g); return g; }
  createDynamicsCompressor() {
    const c = new Node();
    for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) c[k] = new Param();
    this.compressors.push(c);
    return c;
  }
  createBuffer(ch, length, sampleRate) {
    const data = Array.from({ length: ch }, () => new Float32Array(length));
    return { length, sampleRate, numberOfChannels: ch, duration: length / sampleRate, getChannelData: (i) => data[i] };
  }
  createBufferSource() {
    const s = new Node();
    s.playbackRate = new Param(1);
    s.loop = false;
    s.start = (t) => { s.startedAt = t; };
    s.stop = (t) => { s.stopped = t; };
    const origConnect = s.connect.bind(s);
    s.connect = (n) => { s.outGain = n; return origConnect(n); };
    this.sources.push(s);
    return s;
  }
}

export function makeWin() {
  const listeners = {};
  const store = new Map();
  const document = {
    hidden: false,
    addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
    fire: (ev) => (listeners[ev] || []).forEach((f) => f()),
  };
  return {
    AudioContext: FakeAudioContext,
    document,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
  };
}
