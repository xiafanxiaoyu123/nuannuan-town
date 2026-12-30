// 参数为素材、线性增益、播放倍率和可选的截尾时间。素材本身已去头尾空白并作响度调整。
const cue = (sample, vol, speed = 1, dur) => Object.freeze({ sample, vol, speed, dur });
const warn = cue('block', .13, .76);
const close = cue('slide', .13, 1.12);

export const SOUND_CUES = Object.freeze({
  click: cue('button', .17), tab: cue('clasp', .145, .93), tap: cue('button', .13, 1.14),
  pick: cue('pop', .105, 1.09, .12), ok: cue('pop', .14, .93),
  pop: cue('pop', .135), bubble: cue('drop', .13, 1.15),
  close, cancel: close, remove: cue('slide', .15, .83), err: warn, error: warn,
  coin: cue('coins', .135, .83), buy: cue('coins', .15, .69), reward: cue('treasure', .18, .84),
  upgrade: cue('charm', .16, 1.08), unlock: cue('charm', .15, .9),
  success: cue('prize', .185, 1.13), fanfare: cue('prize', .22), fail: cue('slide', .17, .68),
  sparkle: cue('charm', .12, 1.22), achieve: cue('prize', .2, .94), quest: cue('treasure', .15, .95),
  plant: cue('leaves', .15, .87), water: cue('water', .19), harvest: cue('pluck', .19),
  chop: cue('knife', .155), sizzle: cue('pan', .12), serve: cue('cup', .17),
  paper: cue('page', .17), page: cue('page', .16, 1.12), brush: cue('silk', .12, 1.22),
  boing: cue('pop', .15, .67), bounce: cue('block', .14, 1.3),
  equip: cue('buckle', .145), place: cue('wood', .18), step: cue('step', .085),
  perfect: cue('mallet', .13, 1.17, .29), good: cue('mallet', .12, .89, .22),
  miss: cue('block', .115, .87), tick: cue('button', .105, .75), go: cue('mallet', .15, 1.08, .44),
  zip: cue('buckle', .15, .84), whoosh: cue('silk', .15), bell: cue('bell', .12, .71),
  meow: cue('cat', .16), shutter: cue('camera', .145),
  circuit: cue('block', .09, 1.18), snow: cue('step', .14, .8),
});

export const TRACK_TEMPO = Object.freeze({
  town: 88, dress: 96, cafe: 112, flower: 100, fish: 80, bakery: 108, bistro: 118, dye: 124, park: 116,
});
