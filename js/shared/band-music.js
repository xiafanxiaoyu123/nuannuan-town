// 每首作品两小节，每小节八个八分音符。0 是休止，1~6 取当前五声音阶及高八度主音。
import { BANDSTAND_UNLOCKS } from './bandstand-site.js';
import { stationProgress } from './town-journey.js';

export const BAR = 8;
export const BEATS = BAR * 2;
export const RESTS = '0'.repeat(BEATS);
export const TEMPOS = [72, 84, 96, 108, 120, 132];
export const BAND_VOICES = [
  { name: '八音盒', symbol: '✧', hue: 'rose', gain: .16 },
  { name: '拨弦', symbol: '♬', hue: 'aqua', gain: .115 },
  { name: '低音', symbol: '♫', hue: 'violet', gain: .19 },
  { name: '小鼓', symbol: '✺', hue: 'honey', gain: .16 },
];
export const DRUMS = ['咚','嗒','沙'];
export const SONGS = [
  { id:'peach', title:'风吹过花店', short:'花店', art:'dawn', tempo:96, root:60, steps:[0,2,4,7,9,12],
    notes:['1','2','3','5','6','1↑'],
    lanes:['1034432050432010', '0302050304020302', '1000400050001000', '1030203010322030'] },
  { id:'sea', title:'汽水和海风', short:'海风', art:'tide', tempo:120, root:65, steps:[0,2,4,7,9,12],
    notes:['1','2','3','5','6','1↑'],
    lanes:['4043560400321030', '0102032401050320', '1030400520004030', '1303203010322033'] },
  { id:'night', title:'月光邮差', short:'月光', art:'night', tempo:72, root:57, steps:[0,3,5,7,10,12],
    notes:['6','1↑','2↑','3↑','5↑','6↑'],
    lanes:['1020040305403020', '0403020504020104', '1000200030004000', '1000300010030030'] },
];

// 先学高低和重复，再记住跨音与回落；每题的视觉提示始终与声音对应。
export const ECHOES = [
  { name:'晨铃', line:'123', tip:'从低到高，走三个台阶。' },
  { name:'两只小鸟', line:'3321', tip:'最前面有两声一模一样。' },
  { name:'小风车', line:'1434', tip:'先跳上去，再回到中间。' },
  { name:'纸飞机', line:'24542', tip:'一去一回，像照镜子。' },
  { name:'海浪', line:'356543', tip:'浪尖只有一声高音。' },
  { name:'晚安曲', line:'43543211', tip:'记住第一小节的转折，最后落在两个低音上。' },
];
export const songOf = theme => SONGS.find(s => s.id === theme);
export const bandVoices = state => {
  const count = stationProgress(state).count;
  return BANDSTAND_UNLOCKS.filter(at => count >= at).length;
};

export function arrangeSong(theme, voices) {
  const song = songOf(theme);
  return { theme:song.id, tempo:song.tempo, lanes:song.lanes.map((line, i) => i < voices ? line : RESTS) };
}

export function scoreError(score, voices) {
  if (!plain(score) || Object.keys(score).length !== 3 || !songOf(score.theme) || !TEMPOS.includes(score.tempo)) return '曲调或速度无效';
  if (!Array.isArray(score.lanes) || score.lanes.length !== BAND_VOICES.length) return '声部数量无效';
  let any = false;
  for (const [i, line] of score.lanes.entries()) {
    if (typeof line !== 'string' || line.length !== BEATS || !(i === 3 ? /^[0-3]+$/ : /^[0-6]+$/).test(line)) return '音符无效';
    if (line === RESTS) continue;
    if (i >= voices) return '有尚未点亮的乐器';
    any = true;
  }
  return any ? '' : '先写几个音符吧';
}

function plain(item) {
  return item && typeof item === 'object' && !Array.isArray(item);
}

export function bandArchiveError(state) {
  if (!state?.live || !Object.hasOwn(state.live,'bandstand')) return '';
  const book = state.live.bandstand;
  if (!plain(book) || Object.keys(book).length !== 2 || !Array.isArray(book.scores) || book.scores.length !== 3) return '乐谱夹无效';
  if (!Number.isInteger(book.echo) || book.echo < 0 || book.echo > ECHOES.length) return '听音进度无效';
  const voices = bandVoices(state);
  for (const score of book.scores) {
    if (score === null) continue;
    const error = scoreError(score, voices);
    if (error) return error;
  }
  return '';
}

export function putNote(score, row, step, value) {
  const old = score.lanes[row];
  if (!old || !Number.isInteger(step) || step < 0 || step >= BEATS) return score;
  if (!Number.isInteger(value) || value < 0 || value > (row === 3 ? DRUMS.length : 6)) return score;
  if (Number(old[step]) === value) return score;
  const lanes = score.lanes.slice();
  lanes[row] = old.slice(0,step) + value + old.slice(step + 1);
  return { ...score, lanes };
}

export function stepNotes(score, index) {
  const song = songOf(score.theme);
  return score.lanes.map((line, row) => {
    const key = Number(line[index]);
    if (row === 3 || !key) return key;
    const midi = song.root + song.steps[key - 1] + [12,0,-12][row];
    return 440 * 2 ** ((midi - 69) / 12);
  });
}
