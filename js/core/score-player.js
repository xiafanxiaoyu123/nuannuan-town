// 裁缝铺、乐园大秀和七弦仍用项目原谱，拍点跟随游戏时钟。
import { seeded } from './util.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 和弦进行（低音, 和弦音）与五声音阶旋律池
const PROG = {
  tailor: [[45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]], [36, [60, 64, 67, 72]], [43, [59, 62, 67, 71]]],
  tailor_star: [[48, [60, 63, 67, 70]], [44, [56, 60, 63, 68]], [41, [56, 60, 65, 68]], [43, [58, 62, 67, 70]]],
  tailor_waltz: [[43, [59, 62, 66, 71]], [38, [57, 62, 66, 69]], [40, [59, 64, 67, 71]], [42, [57, 61, 66, 69]]],
};
export const MODES = {
  tailor: { bpm: 104, seed: 5, density: 0.6, drums: 2, scale: [72, 76, 79, 81, 84, 88] },
  tailor_star: { bpm: 96, seed: 19, density: 0.58, drums: 1, scale: [72, 75, 79, 82, 84, 87] },
  tailor_waltz: { bpm: 121, seed: 37, density: 0.66, drums: 2, scale: [71, 74, 78, 79, 83, 86, 90] },
};

// 裁缝铺后续三首：本作自制旋律。tune 每小节 8 个八分音符，数字是 scale 的下标，'-' 是休止；谱面重音照着旋律写。
PROG.tailor_rain = [[50, [57, 60, 65, 69]], [46, [58, 62, 65, 70]], [41, [57, 60, 65, 69]], [48, [55, 60, 64, 67]]];
MODES.tailor_rain = { bpm: 88, seed: 151, density: 0.5, drums: 1, scale: [69, 72, 74, 77, 79, 81, 84], tune: [
  '5---4-3-', '4---3---', '3-4-5---', '4-------', '5---4-3-', '6---5---', '5-4-3-2-', '1-------',
  '3-5-6---', '5---3---', '3-4-5-4-', '4---1---', '3-5-6---', '5-3-2---', '1-2-3-4-', '4-------'] };
PROG.tailor_market = [[43, [59, 62, 67, 71]], [40, [59, 64, 67, 71]], [48, [60, 64, 67, 72]], [50, [57, 62, 66, 69]]];
MODES.tailor_market = { bpm: 112, seed: 157, density: 0.6, drums: 2, scale: [71, 74, 76, 79, 81, 83, 86], tune: [
  '3--3-4-5', '--5-4-3-', '2--2-3-4', '--4-3-1-', '3--3-4-5', '--6-5-3-', '2-3-4-2-', '1-4-3---',
  '5-6-5-3-', '2---2-3-', '3-2-3-5-', '4---1---', '5-6-5-3-', '2-3-5-3-', '2--3--5-', '4-1-3---'] };
PROG.tailor_gala = [[48, [60, 64, 67, 72]], [47, [59, 62, 67, 71]], [45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]]];
MODES.tailor_gala = { bpm: 133, seed: 163, density: 0.66, drums: 2, scale: [67, 72, 74, 76, 79, 81, 84], tune: [
  '4-4-4-3-', '2---2-3-', '3-3-5-4-', '5---4---', '4-4-4-6-', '2---4-2-', '3-1-3-4-', '5-4-5-4-',
  '6---4---', '4-2-4---', '5-4-3---', '3-5-6---', '6-6-4-3-', '2-4-2---', '1-3-5-3-', '5---2---'] };

// 七弦的短演出使用本作自制旋律，不加载官方音频
PROG.resident_qi = [[45, [60, 64, 69]], [41, [60, 65, 69]], [43, [59, 62, 67]], [48, [60, 64, 67]]];
MODES.resident_qi = { bpm: 80, seed: 103, density: 0.8, drums: 0, scale: [72, 74, 76, 79, 81, 84, 86] };
PROG.park_waltz = [[48, [60, 64, 67, 72]], [45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]], [43, [55, 59, 62, 67]]];
// 20:00 夜间大秀的三首曲子：八音盒圆舞、管弦进行曲、治愈钢琴
MODES.park_waltz = { bpm: 132, seed: 97, density: 0.7, drums: 1, scale: [76, 79, 81, 84, 86, 88, 91] };
PROG.park_march = [[43, [55, 59, 62, 67]], [48, [60, 64, 67, 72]], [50, [62, 66, 69, 74]], [43, [55, 59, 62, 67]]]; MODES.park_march = { bpm: 120, seed: 113, density: 0.66, drums: 2, scale: [67, 71, 74, 76, 79, 83, 86] };
PROG.park_piano = [[45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]], [48, [55, 60, 64, 67]], [43, [55, 59, 62, 67]]]; MODES.park_piano = { bpm: 84, seed: 131, density: 0.5, drums: 0, scale: [69, 72, 74, 76, 79, 81, 84] };

export function scorePlayer(mode, play, out) {
  const M = MODES[mode], prog = PROG[mode];
  const lead = { resident_qi: 'harp', park_waltz: 'box', park_march: 'mallet', tailor_star: 'box', tailor_market: 'mallet' }[mode] || 'piano';
  const rnd = seeded(M.seed);
  // 4 小节 × 8 个八分音符的旋律动机，循环播放
  const pat = [];
  let last = 2;
  if (M.tune) for (const ch of M.tune.join('')) pat.push(ch === '-' ? null : Number(ch));
  else for (let i = 0; i < 64; i++) {
    const strong = i % 4 === 0;
    if (rnd() < (strong ? M.density + 0.3 : M.density * 0.7)) {
      last = Math.max(0, Math.min(M.scale.length - 1, last + Math.round((rnd() - 0.5) * 4)));
      pat.push(last);
    } else pat.push(null);
  }
  return (step, t, stepDur) => {
    const bar = Math.floor(step / 8) % prog.length;
    const s8 = step % 8;
    const [bass, chord] = prog[bar];
    if (s8 === 0) {
      for (const n of chord) play({ f: mtof(n), t, dur: stepDur * 8.2, vol: 0.028, out });
      play({ f: mtof(bass), t, dur: stepDur * 3.6, vol: 0.11, instrument: 'bass', out });
    }
    if (s8 === 4 || (s8 === 6 && bar % 2)) play({ f: mtof(bass + (s8 === 6 ? 7 : 0)), t, dur: stepDur * 1.8, vol: 0.08, instrument: 'bass', out });
    // 琶音
    if (s8 % 2 === 1) play({ f: mtof(chord[(s8 >> 1) % chord.length]), t, dur: 0.3, vol: 0.022, instrument: 'harp', out });
    // 每个采样自带泛音，只触发一次。
    const n = pat[step % pat.length];
    if (n !== null) {
      const f = mtof(M.scale[n]);
      play({ f, t, dur: 0.5, vol: 0.12, out, instrument: lead });
    }
    if (M.drums >= 1 && s8 % 2 === 1) play({ t, dur: 0.035, vol: 0.036, sample: 'silk', out });
    if (M.drums >= 2) {
      if (s8 % 4 === 0) play({ sample: 'drum', t, dur: 0.16, vol: 0.2, out });
      if (s8 % 4 === 2) play({ t, dur: 0.09, vol: 0.06, sample: 'block', out });
    }
  };
}
