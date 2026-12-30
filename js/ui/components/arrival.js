// 第一次进镇即可选一项想尝试的活动；选择只改变指路，随时能换方向。
import { S } from '../../core/state.js';
import { h } from '../../core/util.js';
import { audio } from '../../core/audio.js';
import { followJourney } from '../../core/journey-actions.js';
import { cropIco, shopIcon } from '../../core/icons.js';
import { JOURNEY_ROUTES, routeLessons } from '../../shared/town-journey.js';
import { svg } from './svg.js';
import { navigateButtonGrid } from './actions.js';

const DESTINATIONS = {
  street: { icon: () => shopIcon('cafe'), label: '去咖啡屋', type: '开店' },
  garden: { icon: () => cropIco('radish'), label: '去种点菜', type: '田园' },
  shore: { icon: () => shopIcon('fish'), label: '去海边钓鱼', type: '钓场' },
  home: { icon: () => shopIcon('boutique'), label: '去挑件头饰', type: '搭配' },
};

export const routeIcon = id => DESTINATIONS[id].icon();

export function arrivalPage({ storyBtn, skipBtn, skipAllBtn, showMore, depart }) {
  const source = S;
  const more = h('button',{class:'arrival-learn','data-tutorial-next':'','data-tut-more':'',onclick:showMore},svg('book'),'操作说明');
  const cards = JOURNEY_ROUTES.map(route => {
    const next = routeLessons(source,route).find(q => !q.done);
    if (!next) return null;
    const card = DESTINATIONS[route.id];
    const catchUp = next.catchUp != null;
    const label = !catchUp && next.id === route.goals[0] ? card.label : next.where;
    return h('button',{class:'arrival-stop','data-arrival':route.id,
      onclick:e => {
        if (!e.currentTarget.isConnected || !depart(() => followJourney(source,'guide:' + route.id))) return;
        audio.sfx('quest');
      }}, h('img',{src:routeIcon(route.id), alt:''}),
    h('span',{},h('small',{},catchUp ? '先补前站' : card.type),h('b',{},label)));
  });
  if (storyBtn) storyBtn.replaceChildren(svg('clapper'),'看故事');
  skipBtn.textContent = '自由逛逛';
  skipAllBtn.textContent = '关闭全部引导';
  return h('div',{class:'arrival',onkeydown:e => { if (navigateButtonGrid(e)) e.stopPropagation(); }},
    h('nav',{class:'arrival-nav','aria-label':'开始选项'},storyBtn,more,skipAllBtn,skipBtn),
    h('section',{class:'arrival-card'},
      h('div',{class:'arrival-head'},h('strong',{},'花愿镇的第一天'),h('span',{},'先去哪儿？随时可以在手账里换路线。')),
      h('div',{class:'arrival-choices','data-tut-choices':''},cards)));
}
