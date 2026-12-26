// BGM 렌더 웹 워커(모듈 워커): 메인 스레드를 막지 않고 곡을 렌더해 Float32Array 를 전송(transfer)한다.
// 요청 { id } → 응답 { id, ok, result:{ id, stems:[{L,R}], sr, length, loop, stages } | error }
import { renderTrack } from './bgm.js';
import { TRACKS } from './bgm_tracks/index.js';

self.onmessage = async (ev) => {
  const { id } = ev.data || {};
  try {
    if (!TRACKS[id]) throw new Error(`unknown track ${id}`);
    const result = await renderTrack(TRACKS[id]);
    self.postMessage({ id, ok: true, result }, result.stems.flatMap((s) => [s.L.buffer, s.R.buffer]));
  } catch (e) {
    self.postMessage({ id, ok: false, error: String((e && e.message) || e) });
  }
};
