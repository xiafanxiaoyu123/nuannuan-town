// 同一套居家流程由房间内的灯、特写、座位依次触发，指路只走到互动点。
import { S } from '../core/state.js';
import { h } from '../core/util.js';
import { DECO } from '../data.js';
import { advanceFlow, closeupOf } from '../shared/furniture-closeup.js';
import { HOME_FLOW, bedTodo, bedWakeLines } from '../shared/home-life-slices.js';

export function wakeMessage(farm) {
  const board = farm?.productionBoard?.();
  const daily = Array.isArray(S.live?.daily) ? S.live.daily.filter(t => t && !t.claimed).length : 0;
  const harvest = board?.ripe ? `可收获 ${board.ripe} 块田地` : board?.thirsty ? `${board.thirsty} 块地等着浇水` : '';
  const tips = bedTodo([harvest, daily && `${daily} 项每日任务尚未领取`]);
  return '早上好！' + (tips.length ? tips.join(' · ') : bedWakeLines({}).join(''));
}

const instruction = {
  lamp: '按一下灯具开关，把灯打开。',
  tv: '在电视上挑一个频道，听听今天的播报。',
  tea: '在茶几、茶车或餐边柜泡一杯茶，喝一口。',
  seat: '找个座位，坐下来歇一秒。',
};
const complete = '茶香还没散，屋里正好安静下来。';

export function createHomeRituals({ town, ui, life, saveLife, records, points, present, sameFloor, distance, siteOf, LAMPS, SEATS, canUse }) {
  const count = () => Math.min(life().ambience.flow || 0, HOME_FLOW.length);
  function advance(id) {
    const before = count();
    const next = advanceFlow(before, HOME_FLOW, id);
    if (next === before) return '';
    life().ambience.flow = next;
    return `居家时光 ${next}/${HOME_FLOW.length} · ${instruction[HOME_FLOW[next]?.id] || complete}`;
  }
  function matches(id, key) {
    if (id === 'lamp') return LAMPS.has(key);
    if (id === 'seat') return Boolean(SEATS[key]);
    return closeupOf(key) === id;
  }
  function promptFor(rec, label) {
    // 每帧只读已有进度，单纯经过家具不初始化生活存档。
    const step = S.live?.homeLife?.ambience?.flow;
    const next = step > 0 && HOME_FLOW[step];
    return next && matches(next.id, rec.e.id) ? '下一步 · ' + label : label;
  }
  function nearby(id) {
    let best;
    for (const rec of records.keys()) {
      if (!matches(id, rec.e.id) || !sameFloor(rec) || !present(rec)) continue;
      for (const point of points(rec)) {
        const dist = distance(town.pos, point);
        if (!best || dist < best.dist) best = { rec, point, dist, site: siteOf(rec) };
      }
    }
    return best;
  }
  function guide(rec, redraw, close) {
    const source = S, site = siteOf(rec), step = count(), next = HOME_FLOW[step];
    const target = next && nearby(next.id);
    const box = h('div', { class: 'hl-flow', 'data-home-step': step },
      h('div', { class: 'hl-steps' }, h('b', {}, '居家时光'), HOME_FLOW.map((s, i) =>
        h('span', { class: 'hl-step' + (i < step ? ' on' : ''), 'aria-current': i === step ? 'step' : null }, (i < step ? '✓ ' : '') + s.label))));
    const hint = next?.id === 'lamp' && target && target.rec.e.lightOn !== false
      ? '灯已亮，关上再亲手打开，就能开始居家时光。' : instruction[next?.id] || complete;
    const line = h('div', { class: 'hl-row' }, h('span', { class: 'hl-line' }, hint));
    const valid = () => source === S && box.isConnected && !box.closest('.veil.out') && canUse(rec) && siteOf(rec) === site && count() === step;
    if (!next) {
      line.append(h('button', { class: 'btn alt sm', 'data-home-replay': '', onclick: () => {
        if (!valid()) return;
        life().ambience.flow = 0; saveLife(); redraw();
      } }, '再过一次'));
    } else if (!target) {
      line.append(h('span', { class: 'hl-line' }, '这层没有合适的落脚处，可以换个房间或先摆家具。'));
    } else if (target.rec !== rec) {
      line.append(h('button', { class: 'btn alt sm', 'data-home-route': next.id, onclick: () => {
        if (!valid()) return;
        const dest = nearby(next.id);
        if (dest?.rec !== target.rec || dest.site !== target.site || distance(dest.point, target.point) > .01) {
          redraw();
          ui.toast('落脚点变了，请重新选择。');
          return;
        }
        close(); town.moveTo = { x: dest.point.x, z: dest.point.z, reach: .48, stuck: 0 };
        ui.toast(hint);
      } }, '走到' + DECO[target.rec.e.id].name));
    }
    box.append(line); return box;
  }
  return { advance, guide, promptFor };
}
