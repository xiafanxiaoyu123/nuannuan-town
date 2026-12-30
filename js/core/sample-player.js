// 短采样随包内嵌，首次触键同步可用。长曲只解码当前曲目，切歌后由旧音源释放。
import { SAMPLES, TRACKS } from './sound-bank.js';

const buffers = new Map();

export function sampleBuffer(ctx, name) {
  if (buffers.has(name)) return buffers.get(name);
  const { pcm, rate } = SAMPLES[name];
  const bytes = atob(pcm);
  const buffer = ctx.createBuffer(1, bytes.length / 2, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const sample = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8);
    data[i] = (sample << 16 >> 16) / 32768;
  }
  buffers.set(name, buffer);
  return buffer;
}

export function instrumentSource(ctx, instrument, hz) {
  const name = instrument === 'piano' && hz < 185 ? 'lowPiano' : instrument;
  const source = ctx.createBufferSource();
  source.buffer = sampleBuffer(ctx, name);
  source.playbackRate.value = hz / SAMPLES[name].hz;
  return source;
}

export function playSample(ctx, { instrument, f, sample, speed = 1, t = 0, dur, vol, out }) {
  const src = instrument ? instrumentSource(ctx, instrument, f) : ctx.createBufferSource();
  if (!instrument) {
    src.buffer = sampleBuffer(ctx, sample);
    src.playbackRate.value = speed;
  }
  const start = Math.max(ctx.currentTime, t);
  const length = Math.min(dur ?? Infinity, src.buffer.duration / src.playbackRate.value);
  const gain = ctx.createGain();
  const fade = Math.min(length * .36, instrument ? .14 : .045);
  gain.gain.setValueAtTime(vol, start);
  gain.gain.setValueAtTime(vol, start + length - fade);
  gain.gain.linearRampToValueAtTime(0, start + length);
  src.connect(gain).connect(out);
  src.addEventListener('ended', () => { src.disconnect(); gain.disconnect(); }, { once: true });
  src.start(start);
  src.stop(start + length);
  return src;
}

export async function decodeTrack(ctx, mode) {
  const data = atob(TRACKS[mode]);
  const bytes = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i);
  return ctx.decodeAudioData(bytes.buffer);
}
