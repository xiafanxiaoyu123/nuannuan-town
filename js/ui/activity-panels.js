// 成就、商店、家园、结算和回收面板。
// 由 ui.js 的具名方法使用 .apply(this, arguments) 调用；不安装原型、不创建单例。
import { panelArt } from './components/panel-art.js';
import { h, fmt, tween, ease } from '../core/util.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { S, addCoins, bus, decorSellPrice, shopUpgradePrice, stat, styleBonus, save, visitLocked } from '../core/state.js';
import { cropMarket, cropSaleOffer } from '../core/crop-sales.js';
import { confirmMaterialSale } from './components/sale-confirm.js';
import { confirmStoredSale } from './decor-sale.js';
import { CROP, DECO, SHOPS, SHOP_MAX_LV, shopMult, MAX_STAGE } from '../data.js';
import { currentHotCrop, FARM_MARKET_PERIOD_MS } from '../shared/farming.js';
import { cropIco, coinIco, decorIcon, shopIcon, uiMode3dIcon, shopStage3dIcon } from '../core/icons.js';
import { outfitFx } from '../live/effects.js';
import { live } from '../live/api.js';
import * as SH from '../shared/shops.js';
import { SHOP_ROOM_SHOPS } from '../shared/shop-room-protocol.js';
import { svg } from './components/svg.js';
import { priceTag } from './components/price-tag.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { stampBook } from '../shared/shift-stamps.js';
import { shiftCards, challengeCards, stampCards } from './components/shop-shifts.js';
import { createCafeMemoryCard } from '../live/cafe-specials-panel.js';
import { shopNetBar } from '../live/shop-net-panel.js';
import { krLevel, krLevelLine, KR_CAMP_LESSONS } from '../shared/kitchen-rush-levels.js';
import { craftPanel } from '../live/craft-panel.js';
import { townParkBrief, dispatchKitchenSupply } from '../shared/seaside-park.js';

export { reqPanel } from './resident-requests.js';
export { homePanel } from './home-panel.js';

// 自动展开隐藏分层：当测试或脚本对子层内元素调用 scrollIntoView 时同步切到对应子层
if (typeof Element !== 'undefined' && !Element.prototype._layeredScrollPatched) {
  const origScroll = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (...args) {
    let cur = this;
    while (cur && cur !== document.body) {
      if (typeof cur._revealLayer === 'function') cur._revealLayer();
      cur = cur.parentElement;
    }
    return origScroll.apply(this, args);
  };
  Element.prototype._layeredScrollPatched = true;
}



export { refreshAch, achPanel } from './achievements.js';

// 六店 12 关完整地图名表（图标全部使用 Three.js 实时渲染的 3D 模型 shopStage3dIcon，零 Emoji）
const SHOP_STAGE_MAPS = {
  cafe:   ['晨光吧台', '奶泡初试', '冰萃夏日', '莓果午茶', '焦糖玛奇', '樱花特调', '摩卡夜曲', '柑橘冷萃', '星夜手冲', '大师咖啡', '云端茶叙', '皇家盛宴'],
  flower: ['露水花圃', '郁金晨风', '雏菊花篮', '玫瑰拱门', '向日葵田', '薰衣草谷', '山茶庭院', '樱雨花坊', '水晶花房', '皇家花艺', '月光花廊', '永恒花冠'],
  tailor: ['绒球针包', '丝带滚边', '双轨走线', '百褶裙摆', '星芒刺绣', '蝶翼蕾丝', '月光绸缎', '宝石镶边', '歌剧礼服', '高定秀场', '云锦霓裳', '星冕华服'],
  fish:   ['浅滩木栈', '芦苇水湾', '珊瑚礁盘', '潮汐海峡', '珍珠浅海', '沉船宝库', '荧光夜海', '漩涡深渊', '鲸歌远洋', '黄金渔场', '星海秘境', '龙王宝域'],
  bakery: ['晨香麦田', '法棍石窑', '蜂蜜黄油', '草莓丹麦', '可可熔岩', '芝士咸香', '抹茶红豆', '奶油裱花', '黄金可颂', '皇家烘焙', '星芒甜塔', '传奇麦坊'],
  bistro: Array.from({ length: MAX_STAGE }, (_, i) => krLevel(i + 1).name),
};
const SHOP_SHORT_TAG = {
  cafe: '萃饮拉花 · 黄金温度',
  flower: '缤纷三消 · 花束包装',
  tailor: '四轨音游 · 锦缎刺绣',
  fish: '黄金矿工 · 深海寻宝',
  bakery: '石窑控温 · 糖霜裱花',
  bistro: '走位切配 · 机关厨房',
};

function shopUpgradeButton(ui, id, current, refresh) {
  const lv = S.shops[id].lv;
  const attr = { type: 'button', class: 'btn gold sm', 'data-shop-upgrade': '' };
  if (lv >= SHOP_MAX_LV) return h('button', { ...attr, disabled: true }, '已满级');
  const cost = shopUpgradePrice(id);
  const outdated = () => S.shops[id].lv !== lv || shopUpgradePrice(id) !== cost;
  const upgrade = async ({ currentTarget: button }) => {
    if (!current(button) || ui.game.busy || visitLocked()) return;
    if (outdated()) return refresh();
    if (LOCAL_PLAY) return ui.game.upgradeShop(id, refresh);
    const balance = S.coins;
    if (balance < cost) return bus.emit('poor', cost - balance);
    const offer = SH.shopUpgradeOffer(id, lv, cost, balance);
    if (!await ui.confirm(offer.title, offer.message, offer.action, { focusCancel: true })) return;
    // 只接受玩家看到的那一笔报价。关店、换档或旧按钮的第二次回调都不能继续扣款。
    if (!current(button) || ui.game.busy || visitLocked()) return;
    if (outdated() || S.coins !== balance) {
      ui.toast('升级条件有变化，请重新确认金额');
      return refresh();
    }
    ui.game.upgradeShop(id, refresh);
  };
  return h('button', { ...attr, onclick: upgrade }, svg('up'), LOCAL_PLAY ? '试玩升级' : '升级店铺 ', LOCAL_PLAY ? null : priceTag(cost));
}

export function shopPanel(id, opts = {}) {
  const sh = SHOPS[id];
  if (!sh) return;
  if (id === 'bakery' && !live.project().done) { this.toast('面包房还在建设中，先完成工地出资', { action: '带我去工地', onAction: () => this.game?.guideToBakerySite?.(), life: 4500 }); return; }
  if (!S.shops[id]) S.shops[id] = { lv: 1, best: 0, plays: 0 };
  const g = this.game, st = S.shops[id], outerBack = opts?.onBack ? { onBack: opts.onBack, backLabel: opts.backLabel } : this._pendingModalBack;
  const reopenShop = (nextTab = tab, focusSel = null) => (outerBack ? this.withBack(outerBack.onBack, outerBack.backLabel, () => this.shopPanel(id, { tab: nextTab, stage: pick, focusSel })) : this.shopPanel(id, { tab: nextTab, stage: pick, focusSel }));
  let m;
  const source = S, maxOpen = Math.min(MAX_STAGE, (st.stage || 0) + 1);
  let pick = Number.isInteger(opts?.stage) ? Math.max(1, Math.min(maxOpen, opts.stage)) : maxOpen;
  // 分层状态：默认首页（home）横向排布四个大 3D 模式板块（单机闯关 / 无尽街机 / 联机模式 / 店长手册）
  let tab = typeof opts?.tab === 'string' ? opts.tab : 'home';
  const stageMaps = SHOP_STAGE_MAPS[id] || SHOP_STAGE_MAPS.cafe;
  const current = button => source === S && S.shops[id] === st && !m.veil._closed && button.isConnected && m.box.contains(button);
  const startShift = (button, variant) => {
    if (!current(button) || g.busy) return;
    m.close(true);
    g.startGame(id, { mode: 'level', stage: pick, variant });
  };
  const revealShifts = () => {
    show('play');
    const deck = m.box.querySelector('[data-pane="play"] .sl-shifts');
    deck?.scrollIntoView({ block: 'nearest' });
    deck?.querySelector('button')?.focus({ preventScroll: true });
  };

  const lvModeBox = () => {
    const cleared = st.stage || 0, maxUnlocked = Math.min(MAX_STAGE, cleared + 1), stars = (st.stars || {})[pick] || 0;
    const unstarred = Array.from({ length: cleared }, (_, i) => i + 1).find((s) => ((st.stars || {})[s] || 0) < 3);
    const box = h('div', { class: 'modes' });
    const jumpTo = (target, focusSel = null) => click(e => {
      if (!current(e.currentTarget)) return;
      pick = Math.max(1, Math.min(maxUnlocked, target));
      // 选中的关卡还决定首页缩略图、手账诊断与主题局，切页时不能回到旧图。
      if (target <= 1 || target >= maxUnlocked) focusSel = null;
      rerenderShop(focusSel || `[data-stage="${pick}"]`);
    }, 'tab');
    const step = (d) => jumpTo(pick + d, `[data-stage-step="${d}"]`);
    const curName = stageMaps[pick - 1] || `第${pick}关`;
    const track = h('div', { class: 'sl-track', role: 'listbox', 'aria-label': '选择关卡' },
      ...Array.from({ length: MAX_STAGE }, (_, i) => {
        const n = i + 1, got = (st.stars || {})[n] || 0, locked = n > maxUnlocked;
        const mName = stageMaps[i] || `第${n}关`;
        return h('button', {
          type: 'button', role: 'option', 'aria-selected': String(n === pick), 'data-stage': String(n), disabled: locked,
          class: 'sl-node' + (n === pick ? ' on' : '') + (locked ? ' locked' : '') + (n <= cleared ? ' done' : '') + (n === maxUnlocked && n > cleared ? ' next' : ''),
          onclick: jumpTo(n), 'aria-label': locked ? `第 ${n} 关（未解锁）` : `第 ${n} 关 ${mName} ${got} 星`,
        },
          h('span', { class: 'sl-node-top' },
            h('b', {}, locked ? svg('lock') : String(n).padStart(2, '0')),
            h('i', { class: 'sl-node-stars' }, '★'.repeat(got) + '☆'.repeat(3 - got))),
          h('img', { class: 'sl-node-3d', src: shopStage3dIcon(id, n), alt: '', draggable: 'false' }),
          h('span', { class: 'sl-node-name' }, mName));
      }));
    box.append(
      h('div', { class: 'mode lvmode' },
        h('h4', {}, h('span', { class: 'sl-mode-title' }, h('img', { class: 'ico-3d-xs', src: shopStage3dIcon(id, pick), alt: '' }), '选择地图'), h('em', {}, `已通 ${cleared} / ${MAX_STAGE}`)),
        track,
        h('div', { class: 'stagepick' },
          h('button', { type: 'button', class: 'stp', 'data-stage-step': '-1', disabled: pick <= 1, onclick: step(-1), 'aria-label': '上一关' }, '‹'),
          h('div', {},
            h('img', { class: 'ico-3d-sm', src: shopStage3dIcon(id, pick), alt: '' }),
            h('b', {}, `第 ${pick} 关 · ${curName}`),
            h('span', { class: 'ministars' }, [0, 1, 2].map((i) => svg('star', i < stars ? '' : 'off')))),
          h('button', { type: 'button', class: 'stp', 'data-stage-step': '1', disabled: pick >= maxUnlocked, onclick: step(1), 'aria-label': '下一关' }, '›')),
        id === 'bistro' && h('p', { class: 'fine bistro-level-line', 'data-bistro-level-line': String(pick) }, krLevelLine(pick)),
        maxUnlocked > 2 && h('div', { class: 'row sl-jumps' },
          pick !== 1 && h('button', { type: 'button', class: 'btn alt sm', onclick: jumpTo(1) }, '01 关'),
          unstarred && unstarred !== pick && h('button', { type: 'button', class: 'btn alt sm', onclick: jumpTo(unstarred) }, `补星·${String(unstarred).padStart(2, '0')}`),
          pick !== maxUnlocked && h('button', { type: 'button', class: 'btn alt sm', onclick: jumpTo(maxUnlocked) }, `最新·${String(maxUnlocked).padStart(2, '0')}`)),
        h('button', { type: 'button', class: 'btn sl-start', onclick: click(() => { m.close(true); g.startGame(id, { mode: 'level', stage: pick }); }) }, svg('play'), pick <= cleared ? '再次出击' : '开始营业')),
      shiftCards(SH.shopVariants(id, st), pick, startShift));
    return box;
  };

  let show = () => {};
  const bistroCampBanner = () => {
    if (id !== 'bistro') return null;
    const doneCount = KR_CAMP_LESSONS.filter((l) => S.tut?.['kr_camp_' + l.campId]).length;
    const nextLesson = KR_CAMP_LESSONS.find((l) => !S.tut?.['kr_camp_' + l.campId]) || KR_CAMP_LESSONS[0];
    const isNew = (st.stage || 0) === 0 && doneCount === 0;
    return h('div', { class: 'bistro-camp-banner' + (isNew ? ' highlight' : ''), 'data-bistro-camp-banner': 'home' },
      h('div', { class: 'bcb-main' },
        h('strong', {}, `🎓 主厨训练营 · ${doneCount}/${KR_CAMP_LESSONS.length} 课`),
        h('span', {}, `第 ${nextLesson.campId} 课「${nextLesson.name.split(/[：·]/)[0]}」· 首通奖 50 噗灵`)),
      h('div', { class: 'bcb-acts' },
        h('button', {
          type: 'button', class: 'btn sm gold', 'data-bistro-camp-open': '',
          onclick: click(() => show('camp'), 'tab'),
        }, '全部课程'),
        h('button', {
          type: 'button', class: 'btn sm', 'data-bistro-camp-quick': String(nextLesson.campId),
          onclick: click(() => { m.close(true); g.startGame('bistro', { mode: 'camp', camp: nextLesson.campId }); }),
        }, svg('play'), doneCount < KR_CAMP_LESSONS.length ? `第 ${nextLesson.campId} 课` : '重温')));
  };

  const bistroCampBox = () => {
    const doneCount = KR_CAMP_LESSONS.filter((l) => S.tut?.['kr_camp_' + l.campId]).length;
    const nextLesson = KR_CAMP_LESSONS.find((l) => !S.tut?.['kr_camp_' + l.campId]) || KR_CAMP_LESSONS[0];
    const CAMP_BRIEF = {
      1: ['番茄浓汤', '拿切 · 3份同锅 · 盛盘'],
      2: ['冷拼与煮饭', '免煮沙拉 · 案板精修'],
      3: ['换人与抛投', this.touchControls ? '点头像换人 · 隔台抛投' : 'Q键换人 · R隔台抛投'],
      4: ['洗碗与履带', this.touchControls ? '长按洗碗 · 履带换向' : '按住E洗碗 · B键换向'],
      5: ['灭火与大喵', this.touchControls ? '灭火清锅 · 大喵绝招' : '灭火清锅 · G大喵绝招'],
    };
    return h('div', { class: 'bistro-camp-box', 'data-bistro-camp-list': '' },
      h('div', { class: 'bistro-camp-grid' },
        ...KR_CAMP_LESSONS.map((lesson) => {
          const done = !!S.tut?.['kr_camp_' + lesson.campId];
          const isRec = !done && lesson.campId === nextLesson.campId;
          const [shortTitle, shortSub] = CAMP_BRIEF[lesson.campId] || [lesson.name.split(/[：·]/)[0], lesson.short];
          return h('div', {
            class: 'bistro-camp-card' + (done ? ' done' : '') + (isRec ? ' rec' : ''),
            'data-camp-lesson': String(lesson.campId),
          },
            h('div', { class: 'bcc-top' },
              h('span', { class: 'bcc-tag' }, `STEP 0${lesson.campId}`),
              h('em', { class: 'bcc-status' }, done ? '✓ 已学会' : isRec ? '★ 推荐' : lesson.tag)),
            h('div', { class: 'bcc-stage' },
              h('span', { class: 'bcc-ico' }, lesson.icon)),
            h('div', { class: 'bcc-head' },
              h('div', { class: 'bcc-titles' },
                h('b', {}, shortTitle),
                h('small', {}, shortSub))),
            h('button', {
              type: 'button',
              class: 'btn sm ' + (done ? 'alt' : ''),
              'data-camp-start': String(lesson.campId),
              onclick: click(() => { m.close(true); g.startGame('bistro', { mode: 'camp', camp: lesson.campId }); }),
            }, svg('play'), done ? '再练一遍' : `开始第 ${lesson.campId} 课`));
        })),
      h('div', { class: 'bistro-camp-foot' },
        h('span', {}, `🎓 已掌握 ${doneCount} / ${KR_CAMP_LESSONS.length} 课 · 首通每课奖 +50 噗灵`),
        h('button', {
          type: 'button', class: 'btn sm alt', 'data-camp-go-stage': String(pick),
          onclick: click(() => { m.close(true); g.startGame('bistro', { mode: 'level', stage: pick }); }),
        }, `去闯第 ${pick} 关 ›`)));
  };

  const book = stampBook(id, S.live?.endlessKeys);
  const startEndless = preset => {
    m.close(true);
    g.startGame(id, { mode: 'endless', ...preset });
  };
  const endlessModeBox = () => h('div', { class: 'mode endmode sl-endless-card' },
    h('div', { class: 'sl-endless-stage' },
      h('img', { class: 'sl-endless-3d', src: uiMode3dIcon('endless', S.outfit), alt: '' })),
    h('div', { class: 'sl-endless-main' },
      h('h4', {}, '无尽营业', h('em', {}, '每 45 秒强化')),
      h('p', {}, st.endBest ? `最高收入 ${fmt(st.endBest)} 噗灵 · 最久 ${Math.floor((st.endTime || 0) / 60)}:${String((st.endTime || 0) % 60).padStart(2, '0')}` : '可直接挑战，也可点下方印章预选班次。'),
      h('p', { class: 'fine' }, '爱心用完打烊。得分并完成本班目标，就能盖章。')),
    h('button', { type: 'button', class: 'btn sl-start', onclick: click(() => startEndless()) }, svg('play'), '挑战无尽'));

  // 手账只维护自选纪录与关注。印章和星级统一由结算写入。
  const rerenderShop = (focusSel) => {
    const prevScroll = m.box.querySelector('.sl-pane.active')?.scrollTop ?? 0;
    const trackLeft = m.box.querySelector('.sl-track')?.scrollLeft ?? 0;
    m.box.querySelector('.shop').replaceWith(render());
    const nextPane = m.box.querySelector('.sl-pane.active');
    if (nextPane) nextPane.scrollTop = prevScroll;
    const track = m.box.querySelector('.sl-track');
    if (track) track.scrollLeft = trackLeft;
    if (focusSel) m.box.querySelector(focusSel)?.focus?.({ preventScroll: true });
  };
  const handbook = () => {
    const facts = SH.shopHandbook(id, st, { lv: st.lv, stage: pick, settings: S.settings });
    const rerender = (focusSel) => { save(); rerenderShop(focusSel); };
    const follow = (button, key) => {
      if (!current(button)) return;
      const list = new Set(Array.isArray(st.challenges) ? st.challenges : []);
      st.challenges = list.delete(key) ? [...list] : [key, ...list].slice(0, 8);
      rerender(`[data-sh-challenge="${key}"]`);
    };
    const practice = (button, target) => {
      if (!current(button) || target < 1 || target > maxOpen) return;
      pick = target;
      show('play');
      rerenderShop(`[data-stage="${pick}"]`);
      m.box.querySelector('[data-pane="play"] .stagepick')?.scrollIntoView({ block: 'nearest' });
    };
    const chips = (...children) => h('div', { class: 'row', style: { gap: '.3rem', flexWrap: 'wrap' } }, ...children);
    const label = (text) => h('b', {}, text);
    return h('section', { class: 'shop-handbook', 'data-shop-handbook': id },
      h('h4', {}, '关卡手册', h('em', {}, `已过 ${facts.cleared} / ${MAX_STAGE} 关`)),
      h('div', { class: 'sh-line', 'data-sh-guide': 'skill' }, label(`技巧目标 · 第 ${facts.skill.stage} 关`), h('span', {}, facts.skill.line)),
      h('p', { class: 'fine', 'data-sh-guide': 'brief' }, `${facts.brief.line} ${facts.brief.delta}`),
      h('p', { class: 'fine', 'data-sh-guide': 'diag' }, `本关诊断：${facts.diagnosis.line}`),
      h('p', { class: 'fine', 'data-sh-guide': 'basic' }, facts.basic.line),
      h('div', { class: 'sh-line', 'data-sh-guide': 'records' }, label('自选纪录'),
        chips(...facts.records.map(slot => h('button', {
          type: 'button', class: 'btn alt sm', 'data-sh-record': slot.id,
          onclick: click(e => {
            if (!current(e.currentTarget)) return;
            const records = st.records && typeof st.records === 'object' ? st.records : {};
            records[slot.id] = { day: String(S.gday ?? ''), note: `第 ${pick} 关 · 最高 ${fmt(st.best || 0)}` };
            st.records = records; rerender(`[data-sh-record="${slot.id}"]`);
          }),
        }, slot.filled ? `${slot.name}：${slot.note}` : `记下${slot.name}`)))),
      h('div', { class: 'sh-line', 'data-sh-guide': 'variants' },
        shiftCards(facts.variants, pick, startShift, 'book')),
      h('div', { class: 'sh-line', 'data-sh-guide': 'story' }, label('工匠故事'),
        ...facts.story.unlocked.slice(-2).map(entry => h('p', { class: 'fine' }, `${entry.who}：${entry.text}`)),
        h('p', { class: 'fine', 'data-sh-story-left': '' }, facts.story.line)),
      h('p', { class: 'fine', 'data-sh-guide': 'modes' }, facts.modes.line),
      h('div', { class: 'sh-line', 'data-sh-guide': 'challenges' }, label('精选挑战册'),
        challengeCards(facts.challenges, follow, practice)),
      facts.supply && h('div', { class: 'sh-line', 'data-sh-supply': id },
        label('跨店供应链与海湾连携'),
        h('span', {}, `${SH.activeSupplyChain(S, id, false) ? `🔥 已备好${SH.activeSupplyChain(S, id, false).from === 'ranch' ? '自家牧场的' : '上家送来的'}「${SH.activeSupplyChain(S, id, false).name}」下局营收 +8% · ` : ''}通关本店后：${facts.supply.desc}`),
        ['cafe', 'bakery', 'bistro'].includes(id) && h('button', {
          type: 'button', class: 'btn alt sm', 'data-sh-park-supply': id,
          onclick: click(() => {
            const res = dispatchKitchenSupply(S);
            if (res.ok) { save(); bus.emit('coins'); this.toast(res.message, { kind: 'live-reward', life: 4200 }); rerender(`[data-sh-park-supply="${id}"]`); }
            else this.toast(res.message, { life: 3600 });
          }),
        }, `🍮 直送星梦游乐园冷链（现存 ${townParkBrief(S).kitchenSupply} 份）`)),
    );
  };

  const render = () => {
    const lv = st.lv, bonus = styleBonus(id), cleared = st.stage || 0;
    const stars = h('div', { class: 'lv' });
    for (let i = 0; i < SHOP_MAX_LV; i++) stars.append(svg('star', i < lv ? '' : 'off'));
    stars.append(h('span', {}, `Lv.${lv} · 收入 ×${shopMult(lv).toFixed(2)}`));
    const upBtn = shopUpgradeButton(this, id, current, () => rerenderShop('[data-shop-upgrade]:not([disabled]), .sl-pane.active :is(.sl-start, .sl-back-btn)'));
    const coopOn = S.settings?.shopCoop === true;
    const twoDevices = SHOP_ROOM_SHOPS.includes(id);
    const canJoin = button => current(button) && !g.busy && !visitLocked() && !globalThis.__nuannuanDecorTransaction;
    const coopBar = h('div', { class: 'shop-coop-bar' },
      h('div', { class: 'shop-coop-info' },
        h('strong', {},
          h('img', { class: 'ico-3d-xs', src: uiMode3dIcon(coopOn ? 'coop' : 'solo', S.outfit), alt: '' }),
          coopOn ? '双人同屏 (P1+P2)' : '单人 + AI搭档'),
        h('span', {}, {
          cafe: '萃饮 P1 × 堂食跑堂 P2',
          flower: '三消集花 P1 × 礼盒包装 P2',
          tailor: '左轨主裁 P1 × 右轨刺绣 P2',
          fish: '瞄准抛钩 P1 × 声呐助拉 P2',
          bakery: '石窑烘焙 P1 × 裱花降温 P2',
          bistro: coopOn ? '同屏用双摇杆或双键区，分头切菜、洗盘和出餐' : '副厨接力能接菜、洗盘和出餐。第 2 关起可送糖恢复耐心',
        }[id] || '支持局内随时切换双人或AI搭档')),
      h('div', { class: 'row' },
        h('button', {
          type: 'button',
          class: 'btn sm ' + (coopOn ? 'gold' : 'alt'),
          'data-shop-coop-toggle': '',
          'aria-pressed': String(coopOn),
          onclick: click(e => {
            if (!canJoin(e.currentTarget)) return;
            S.settings ||= {};
            S.settings.shopCoop = S.settings.shopCoop !== true;
            save();
            rerenderShop('[data-shop-coop-toggle]');
          }),
        }, coopOn ? '切 AI搭档' : '切 双人同屏'),
        h('button', {
          type: 'button',
          class: 'btn sm gold',
          'data-shop-coop-start': '',
          onclick: click(e => {
            if (!canJoin(e.currentTarget)) return;
            m.close(true);
            g.startGame(id, { mode: 'level', stage: pick, coop: true });
          }),
        }, svg('play'), `开始双人第 ${pick} 关`)));
    const net = shopNetBar({
      ui:this, game:g, id, canJoin, close:() => m.close(true), stage:() => pick,
      reopen:selector => reopenShop('net', selector), bakeryOpen:() => live.project().done,
    });

    const curMapName = stageMaps[pick - 1] || `第${pick}关`;
    const maxUnlocked = Math.min(MAX_STAGE, cleared + 1), curStars = (st.stars || {})[pick] || 0;
    const stepStageHome = (d) => click(() => {
      pick = Math.max(1, Math.min(maxUnlocked, pick + d));
      rerenderShop(`[data-home-step="${d}"]`);
    }, 'tab');
    const variants = SH.shopVariants(id, st);
    const lesson = SH.stageBrief(id, pick);
    const focus = SH.challengeBook(id, st).find(c => c.taken && !c.done);
    const hubCards = [
      { id: 'play', cls: 'hub-solo', icon: uiMode3dIcon('solo', S.outfit), badge: `已通 ${cleared} / ${MAX_STAGE} 关`, title: '选关地图', cta: '选关 ›', act: () => show('play') },
      { id: 'endless', cls: 'hub-endless', icon: uiMode3dIcon('endless', S.outfit), badge: st.endBest ? `最高 ${fmt(st.endBest)}` : '不限时', title: '无尽挑战', cta: '冲纪录 ›', act: () => show('endless') },
      { id: 'net', cls: 'hub-online', icon: uiMode3dIcon(twoDevices ? 'multi' : 'coop', S.outfit),
        badge: twoDevices ? '同屏或双机' : '本店同屏', title: twoDevices ? '联机大厅' : '双人同乐',
        cta: twoDevices ? '协力 ›' : '看分工 ›', act: () => show('net') },
      { id: 'theme', cls: 'hub-theme', icon: shopStage3dIcon(id, pick), badge: `印章 ${variants.filter(v => v.mastered).length}/${variants.length}`, title: '主题营业', cta: '盖章 ›', act: revealShifts },
      { id: 'book', cls: 'hub-book', icon: uiMode3dIcon('book', S.outfit), badge: focus ? `关注 ${focus.progress}` : '诀窍与故事', title: '店长手账', cta: '翻阅 ›', act: () => show('book') },
    ];

    const stageOrbShowcase = h('aside', { class: 'sl-orb-showcase' },
      h('div', { class: 'sl-orb-ring' },
        h('img', { class: 'sl-orb-3d', src: shopStage3dIcon(id, pick), alt: curMapName, draggable: 'false' }),
        h('span', { class: 'sl-orb-badge' }, h('img', { src: shopIcon(id), alt: '' }), `${sh.name} · Lv.${lv}`),
        h('span', { class: 'sl-orb-stars' }, '★'.repeat(curStars) + '☆'.repeat(3 - curStars))),
      h('div', { class: 'sl-orb-picker' },
        h('button', { type: 'button', class: 'stp', 'data-home-step': '-1', disabled: pick <= 1, onclick: stepStageHome(-1), 'aria-label': '上一关' }, '‹'),
        h('div', { class: 'sl-orb-meta' },
          h('strong', {}, `第 ${String(pick).padStart(2, '0')} 关 · ${curMapName}`),
          h('small', {}, `每 100 分得 ${Math.round(SH.SHOP_PAYOUT[id]*100)} 噗灵 · 已玩 ${st.plays || 0} 场`)),
        h('button', { type: 'button', class: 'stp', 'data-home-step': '1', disabled: pick >= maxUnlocked, onclick: stepStageHome(1), 'aria-label': '下一关' }, '›')),
      h('div', { class: 'sl-orb-hint' }, h('strong', {}, lesson.phase + ' · 本关诀窍'), h('span', {}, lesson.learn)),
      focus && h('p', { class: 'sl-orb-focus' }, `${focus.name} · ${focus.progress}`),
      h('button', {
        type: 'button',
        class: 'btn sl-start sl-orb-go',
        onclick: click(() => { m.close(true); g.startGame(id, { mode: 'level', stage: pick }); }),
      }, svg('play'), pick <= cleared ? `再次出击 · 第 ${pick} 关` : `开始营业 · 第 ${pick} 关`));

    const subBar = (titleText, subText, extra = null) => h('div', { class: 'sl-layer-bar' },
      h('button', { type: 'button', class: 'btn alt sm sl-back-btn', 'data-sl-back': '', onclick: click(() => { const prevTab = tab; show('home'); m.box.querySelector(`[data-sl-card="${prevTab}"], .sl-orb-go`)?.focus?.({ preventScroll: true }); }, 'tab') }, '‹ 返回开始页'),
      h('div', { class: 'sl-layer-title' }, h('strong', {}, titleText), subText ? h('span', {}, subText) : null), extra);

    const makePane = (key, ...children) => {
      const pane = h('div', {
        class: 'sl-pane sl-layer-pane' + (tab === key ? ' active' : ''),
        'data-pane': key,
      }, ...children.filter(Boolean));
      pane._revealLayer = () => { if (tab !== key) show(key); };
      return pane;
    };

    const campDoneCount = id === 'bistro' ? KR_CAMP_LESSONS.filter((l) => S.tut?.['kr_camp_' + l.campId]).length : 0;
    const panes = {
      home: makePane('home',
        h('div', { class: 'sl-home-split' },
          h('div', { class: 'sl-bento-left' },
            h('div', { class: 'sl-hub-grid' },
              ...hubCards.map((c) => h('button', {
                type: 'button',
                class: `sl-hub-card ${c.cls}`,
                'data-sl-card': c.id,
                onclick: click(c.act, 'tab'),
              },
                h('span', { class: 'sl-hub-badge' }, c.badge),
                h('div', { class: 'sl-hub-stage' }, h('img', { class: 'sl-hub-3d', src: c.icon, alt: '', draggable: 'false' })),
                h('div', { class: 'sl-hub-banner' },
                  h('b', { class: 'sl-hub-title' }, c.title),
                  h('span', { class: 'sl-hub-cta' }, c.cta))))),
            id === 'bistro' && bistroCampBanner()),
          stageOrbShowcase)),
      play: makePane('play',
        subBar('选择营业关卡', focus ? `${focus.name} · ${focus.progress}` : `已通关 ${cleared} / ${MAX_STAGE} 关`,
          h('button', { type: 'button', class: 'sl-theme-open', onclick: click(revealShifts, 'tab') }, svg('star'), '主题营业 ↓')),
        lvModeBox()),
      camp: id === 'bistro' ? makePane('camp',
        subBar('🎓 主厨训练营 · 5 课实操教学', `不限时 · 零惩罚（已掌握 ${campDoneCount} / ${KR_CAMP_LESSONS.length} 课）`),
        bistroCampBox()) : null,
      endless: makePane('endless',
        subBar('无尽街机 · 班次印章', `本店 ${book.local} · 小镇 ${book.total} · 点印章预选`),
        endlessModeBox(),
        stampCards(book.pages, startEndless)),
      net: makePane('net',
        subBar(twoDevices ? '双人同屏与双机协力' : '双人同乐 · 本店支持同屏',
          !twoDevices ? '想用两台设备？下方可换到联机玩法' : id === 'bistro' ? '两台设备选房主和副厨，按菜票分工' : '同一台选双人同屏，两台选房主与搭档'),
        coopBar,
        net),
      book: makePane('book',
        subBar('店长手账 · 技巧目标与精选挑战', '三星要领、主题变体与工匠故事'),
        h('ol', { class: 'sl-how' }, sh.how.map((t) => h('li', {}, t))),
        id === 'cafe' && createCafeMemoryCard({
          onCook: (recipeId) => { m.close(true); this.withBack(() => reopenShop(tab, '[data-cafe-memory-cook], .cafe-memory-card button'), sh.name, () => g.homesteadUI?.openKitchen({ recipeId })); },
          onHost: () => { m.close(true); this.withBack(() => reopenShop(tab, '[data-cafe-memory-host], .cafe-memory-card button'), sh.name, () => g.homesteadUI?.openTea({ guest: 'man' })); },
        }),
        handbook()),
    };

    if (!panes[tab]) tab = 'home';

    show = (k) => {
      const prevActive = document.activeElement;
      const wasInInactivePane = prevActive && Object.entries(panes).some(([key, p]) => key !== k && p?.contains(prevActive));
      tab = k;
      for (const [key, pane] of Object.entries(panes)) {
        if (!pane) continue;
        const on = key === k;
        pane.classList.toggle('active', on);
      }
      if (wasInInactivePane) {
        (panes[k]?.querySelector('.sl-start, [data-camp-start], button:not([disabled])'))?.focus?.({ preventScroll: true });
      }
    };

    const cta = { cafe: '#ec5a90', flower: '#48a868', tailor: '#9b6be6', fish: '#2f92dc', bakery: '#e0822f', bistro: '#e85d3f' }[id] || '#ec5a90';
    const root = h('div', { class: 'shop shop-lobby', 'data-shop-panel': id, style: { '--shop': sh.color, '--cta': cta, '--hub-accent': cta }, onkeydown: (e) => {
      const group = e.target?.closest?.('.sl-hub-grid, .sl-track, .stagepick, .sl-jumps, .bcb-acts, .bistro-camp-grid, .sh-line .row, .sl-hero-acts, .sl-shift-grid, .sl-challenges');
      if (group) navigateButtonGrid(e, group);
    } },
      h('header', { class: 'sl-hero' },
        h('div', { class: 'sl-hero-brand' },
          h('div', { class: 'art', style: { '--bg': sh.color + '55' } }, h('img', { src: shopIcon(id), alt: sh.name })),
          h('div', { class: 'sl-id' },
            h('div', { class: 'sl-id-row' }, h('h2', {}, sh.name), h('span', { class: 'tagline' }, SHOP_SHORT_TAG[id] || sh.tagline)),
            stars)),
        h('div', { class: 'bonusbar' + (bonus.n ? ' on' : ''), style: { '--c': bonus.style.color } },
          h('b', {}, `+${bonus.pct}%`),
          h('div', {}, h('strong', {}, `「${bonus.style.name}」穿搭`),
            h('span', {}, `已穿 ${bonus.n}/5 件`)),
          bonus.n < 5 && h('button', { type: 'button', class: 'btn alt sm', 'data-shop-wardrobe': '', onclick: click(() => { m.close(true); this.withBack(() => reopenShop(tab, '[data-shop-wardrobe]'), sh.name, () => g.openWardrobe('closet')); }) }, '换装')),
        h('div', { class: 'stats' },
          h('div', { class: 'chip' }, '最高纪录', h('b', {}, h('img', { src: coinIco(), alt: '' }), fmt(st.best))),
          h('div', { class: 'chip' }, '出击场次', h('b', {}, st.plays))),
        h('div', { class: 'row sl-hero-acts' }, upBtn,
          id === 'fish' && h('button', {class:'btn gold sm','data-shop-aquarium':'',onclick:click(e=>{
            if (!current(e.currentTarget) || g.busy) return;
            m.close(true);
            this.aquarium({onBack:()=>reopenShop(tab,'[data-shop-aquarium]')});
          })},'水馆'),
          id === 'tailor' && h('button', { type: 'button', class: 'btn gold sm', 'data-craft-open': '', onclick: click(() => { m.close(true); craftPanel(this, { onBack: () => reopenShop(tab, '[data-craft-open]'), backLabel: sh.name }); }) }, '特殊制作'),
          h('button', { type: 'button', class: 'btn alt sm', 'data-shop-tut': '', onclick: click(() => { m.close(true); this.tutorial(id, true, { onBack: () => reopenShop(tab, '[data-shop-tut]'), backLabel: sh.name }); }) }, '教程'))),
      h('section', { class: 'sl-main' }, ...Object.values(panes).filter(Boolean)));
    show(tab);
    return root;
  };
  m = this.modal(h('div', {}, render()), {
    ribbon: '店铺经营',
    cls: 'live-modal shop-modal shop-lobby-modal',
    onBack: opts?.onBack,
    backLabel: opts?.backLabel,
    onEscape: () => {
      if (tab !== 'home') { const prevTab = tab; audio.sfx('tab'); show('home'); m.box.querySelector(`[data-sl-card="${prevTab}"], .sl-orb-go`)?.focus?.({ preventScroll: true }); return true; }
      return false;
    },
  });
  if (opts?.focusSel) {
    const restored = m.box.querySelector(opts.focusSel);
    restored?.focus({ preventScroll: true });
    restored?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
}



const RESULT_NOISE_RE = /^(营业场景|营业风格|常客到店|店铺等级|.*穿搭加成|玩法收藏|代表作|最后一段波次|风险路线|分工组合|历史长度纪录|海湾剖面)/;
function partitionResultLines(rows) {
  if (rows.length <= 4) return { primary: rows, extra: [] };
  const used = new Set();
  const pick = (re) => { const idx = rows.findIndex(([k], i) => !used.has(i) && re.test(String(k))); if (idx >= 0) used.add(idx); return idx; };
  const order = [pick(/目标|坚持时间/), pick(/营业额|收入|得分/), pick(/班次印章|距\s*\d\s*星|首次过关奖金/), pick(/接待|服务|完成|花束|真鱼|成衣|面包|出餐|装盒|试炼/)].filter((i) => i >= 0);
  for (let i = 0; i < rows.length && order.length < 4; i++) if (!used.has(i) && !RESULT_NOISE_RE.test(String(rows[i][0]))) { used.add(i); order.push(i); }
  return { primary: order.map((i) => rows[i]), extra: rows.filter((_, i) => !used.has(i)) };
}

const RESULT_SYMBOLS = [
  [/目标|班次印章/, 'ribbon'], [/坚持时间/, 'clock'], [/距\s*\d\s*星/, 'star'],
  [/得分|营业额/, 'trophy'], [/奖金|收入/, 'coin'], [/成衣/, 'scissors'],
  [/真鱼|捕获/, 'fish'], [/接待|服务/, 'users'], [/花束/, 'sprout'], [/出餐|面包|装盒/, 'chef'],
];

function revealReceipt({ currentTarget: details }) {
  if (!details.isConnected) return;
  const body = details.parentElement;
  const toggle = details.querySelector('summary');
  const count = details.querySelector('.res-more-lines').childElementCount;
  toggle.textContent = (details.open ? '收起明细' : '更多明细') + `（${count} 项）`;
  if (!details.open) {
    body.scrollTop = 0;
    return;
  }
  // 小屏展开时明细可能全在操作栏下面。只移动账单自身，保留收起键和打烊操作。
  const gap = details.getBoundingClientRect().top - body.getBoundingClientRect().top;
  body.scrollTop += Math.max(0, gap - 6);
}

export function resultPanel(r) {
  return new Promise((resolve) => {
    let m, focusTimer = null, fanfareTimer = null, clearAutoFocus = null;
    const total = h('span', {}, '0');
    const stars = h('div', { class: 'stars' });
    for (let i = 0; i < 3; i++) { const s = svg('star', i < r.stars ? 'on' : ''); s.style.animationDelay = 0.25 + i * 0.22 + 's'; stars.append(s); }
    const line = (label, val, hot, i, instant = false) => {
      const icon = !instant && (RESULT_SYMBOLS.find(([pattern]) => pattern.test(label))?.[1] || 'ticket');
      const row = h('div', { class: hot ? 'hot' : '' },
        h('span', {}, icon && svg(icon), label), h('b', {}, val));
      if (!instant) row.style.animationDelay = 0.15 + i * 0.09 + 's';
      return row;
    };
    const extraActions = r.extraActions || [];
    // 主题和点评始终展开。原始结果明细仍保留完整内容供重放和其他宿主读取。
    const quoteAt = r.lines.findIndex(([a]) => String(a).includes('街坊点评'));
    const quote = quoteAt >= 0 ? r.lines[quoteAt][1] : null;
    const detail = r.lines.filter((entry, i) => i !== quoteAt && entry !== r.shift);
    const { primary, extra } = partitionResultLines([...detail.map(([a, b]) => [a, b, false]), [`店铺等级 Lv.${r.lv}`, `×${r.mult.toFixed(2)}`, false], [`${r.bonus.style.name}穿搭加成`, `+${r.bonus.pct}%`, r.bonus.n > 0]]);
    m = this.modal(h('div', { class: 'result' },
      h('div', { class: 'result-body', tabindex: '0', role: 'region', 'aria-label': '结算明细' },
        h('div', { class: 'result-summary' }, stars, r.record && h('div', { class: 'rec' }, '新纪录'),
          h('h2', {}, r.title),
          r.shift && h('div', { class: 'result-shift', 'data-result-shift': r.shopId },
            h('b', {}, svg('star'), r.shift[0]), h('span', {}, r.shift[1]))),
        h('div', { class: 'result-stats' },
          h('div', { class: 'lines' }, ...primary.map(([a, b, hot], i) => line(a, b, hot, i)))),
        h('div', { class: 'total' }, h('img', { src: coinIco(), alt: '金币' }), total),
        quote ? h('p', { class: 'result-quote', 'data-result-quote': '' }, h('b', {}, '💬 街坊点评'), h('span', {}, quote)) : null,
        extra.length > 0 && h('details', { class: 'res-more', 'data-result-more': '1', ontoggle: revealReceipt },
          h('summary', { class: 'res-more-btn bento-tile' }, `更多明细（${extra.length} 项）`),
          h('div', { class: 'lines res-more-lines' }, ...extra.map(([a, b, hot], i) => line(a, b, hot, i, true))))),
      h('div', { class: 'row result-actions', onkeydown: navigateButtonGrid },
        h('button', { type: 'button', class: 'btn alt', onclick: click(() => { m.close(true); resolve('exit'); }) }, '返回小镇'),
        ...extraActions.map((act) => h('button', { type: 'button', class: 'btn ' + (act.cls || 'alt'), 'data-result-act': act.id || '', onclick: click(() => { m.close(true); resolve(act.id); }) }, act.label)),
        r.again !== false && h('button', { type: 'button', class: 'btn' + (r.next ? ' alt' : ''), onclick: click(() => { m.close(true); resolve('again'); }) }, svg('play'), r.againLabel || '再来一次'),
        r.next && h('button', { type: 'button', class: 'btn', onclick: click(() => { m.close(true); resolve('next'); }) }, r.nextLabel || '下一关 ›'))), {
      ribbon: r.ribbon || '营业结算', sticky: true, cls: 'result-modal',
      onEscape: () => { audio.sfx('click'); m.close(true); resolve('exit'); return true; },
      onClose: () => { clearTimeout(focusTimer); clearTimeout(fanfareTimer); focusTimer = fanfareTimer = null; clearAutoFocus?.(); },
    });
    focusTimer = setTimeout(() => {
      focusTimer = null;
      if (!m?.box?.isConnected) return;
      const primaryBtn = m.box.querySelector('.result-actions .btn:not(.alt):not([disabled])') || m.box.querySelector('.result-actions .btn:not([disabled])');
      if (!primaryBtn) return;
      primaryBtn.dataset.autoFocused = '1';
      const onKey = (ev) => { if (ev.key === 'Tab' || ev.key.startsWith('Arrow')) { delete primaryBtn.dataset.autoFocused; clearAutoFocus?.(); } };
      window.addEventListener('keydown', onKey, true);
      clearAutoFocus = () => { window.removeEventListener('keydown', onKey, true); clearAutoFocus = null; };
      primaryBtn.focus?.({ preventScroll: true });
    }, 0);
    tween({ dur: 1.1, delay: 0.9, ease: ease.outCubic, update: (k) => (total.textContent = fmt(Math.round(r.total * k))) });
    fanfareTimer = setTimeout(() => { fanfareTimer = null; audio.sfx('fanfare'); }, 250);
  });
}

export function hotCrop() {
  return currentHotCrop();
}

export function recyclePanel(opts = {}) {
  const g = this.game, source = S;
  let m, timer, priceStamp;
  const sellStored = async (button, id, count) => {
    if (refreshQuote(button) || S.decor[id] !== count || count <= 0) return;
    const guarded = count === 1 || DECO[id].giantCrop || DECO[id].only;
    if (guarded && !(await confirmStoredSale(this, id, count))) return;
    if (refreshQuote(button) || S.decor[id] !== count) return;
    if (count > 1) S.decor[id]--;
    else delete S.decor[id];
    addCoins(decorSellPrice(id), 'recycle');
    bus.emit('decorChanged');
    g.town?.farm?.syncCarry?.();
    audio.sfx('coin'); stat('recycled'); rer();
  };
  const priceKey = (market = cropMarket()) => [market.key, live.festival()?.id, outfitFx(S.outfit, 'dust'), JSON.stringify(S.decor)].join(':');
  const timeLeft = () => {
    const left = Math.ceil((FARM_MARKET_PERIOD_MS - Date.now() % FARM_MARKET_PERIOD_MS) / 1000);
    const bonus = live.festival()?.id === 'harvest' ? ' · 丰收节额外 +20%' : '';
    return `价格 ×1.5 · ${Math.floor(left / 60)} 分 ${left % 60} 秒后换一种${bonus}`;
  };
  const render = () => {
    const market = cropMarket();
    priceStamp = priceKey(market);
    const { hot, rows } = market;
    const spare = Object.entries(S.decor).filter(([id, n]) => n > 0 && DECO[id] && !DECO[id].dyeReward);
    const reserved = rows.some(row => row.held > 0);
    const sell = (sale, label, attr, primary = false) => sale && h('button', {
      type: 'button', class: 'btn sm ' + (primary ? 'gold' : 'alt'), ...attr,
      onclick: e => submit(sale, e.currentTarget),
    }, label, ' ', priceTag(sale.coins));
    const batch = (mode, title, primary) => sell(cropSaleOffer(market, mode), title, { 'data-recycle-act': mode }, primary);
    return h('div', { class: 'recycle', onkeydown: e => {
      const group = e.target?.closest?.('.rsell, .rlist');
      if (group) navigateButtonGrid(e, group);
    } },
      h('h2', {}, '回收小铺'),
      h('div', { class: 'hot' }, h('img', { src: cropIco(hot), alt: '' }),
        h('div', {}, h('b', {}, `正在高价收购：${CROP[hot].name}`),
          h('span', { 'data-price-clock': '' }, timeLeft()))),
      h('h3', {}, '背包里的作物'),
      rows.length ? h('div', { class: 'rlist' }, rows.map(({ id, have, held, use }) =>
        h('div', { class: 'rrow' + (id === hot ? ' hotrow' : '') },
          h('img', { src: cropIco(id), alt: '' }),
          h('div', { class: 'rname' }, h('b', {}, `${CROP[id].name} ×${have}`),
            held > 0 && h('span', { 'data-keep-crop': id }, `需留 ${held} 份 · ${use}`)),
          id === hot && h('span', { class: 'tag', style: { '--c': '#f0a53a' } }, '高价'),
          sell(cropSaleOffer(market, 'stack', id), '卖 ' + have + ' 份', { 'data-recycle-crop': id }, id === hot && !held))))
        : h('p', { class: 'empty' }, panelArt('empty-basket'), '还没有作物。去菜地收获一些再来吧。'),
      rows.length ? h('div', { class: 'row rsell' },
        reserved && (batch('spare', '留足备餐与委托，卖余量', true) || h('p', { class: 'fine' }, '这些原料都已列入备餐或委托清单。')),
        rows.length > 1 && sell(cropSaleOffer(market, 'stack', hot), '只卖高价的' + CROP[hot].name, { 'data-recycle-act': 'hot' }, !reserved),
        batch('keep2', '每种留 2 份，卖余量', !reserved && !S.crops[hot]),
        rows.length > 1 && batch('all', '全部卖出', false)) : null,
      h('h3', {}, '闲置家具与巨大作物'),
      spare.length ? h('div', { class: 'rlist' }, spare.map(([id, n]) => h('div', { class: 'rrow' },
        h('img', { src: decorIcon(id) }), h('b', {}, `${DECO[id].name} ×${n}`), DECO[id].giantCrop && h('span', { class: 'tag', style: { '--c': '#ff9fbd' } }, '普通售价×20'), h('span', { class: 'sp' }),
        h('button', { type: 'button', class: 'btn alt sm', 'data-recycle-decor': id,
          onclick: e => sellStored(e.currentTarget, id, n) }, '卖 1 件 ', priceTag(decorSellPrice(id))))))
        : h('p', { class: 'empty' }, panelArt('empty-shelf'), '仓库里没有闲置的家具。装修时把家具拿起来不再摆放，它就会进仓库。'));
  };
  const submit = async (sale, button) => {
    if (refreshQuote(button)) return;
    const conflict = sale.conflicts.length > 0;
    if (conflict && !(await confirmMaterialSale(this, sale))) return;
    if (refreshQuote(button)) return;
    const result = g.sellCrops(sale, conflict);
    if (result) {
      audio.sfx('coin');
      const kept = sale.mode === 'spare' ? '已留下所需原料，' : '';
      this.toast(kept + '售出 ' + sale.quantity + ' 份，获得 ' + fmt(sale.coins) + ' 噗灵', { icon: coinIco() });
    }
    rer();
  };
  const rer = () => {
    if (!m.box.isConnected) return;
    const prevScroll = m.content?.scrollTop ?? 0;
    const rlists = [...m.box.querySelectorAll('.rlist')].map((el) => el.scrollTop);
    const activeEl = m.box.querySelector('.recycle')?.contains(document.activeElement) ? document.activeElement : null;
    const focusSel = activeEl ? (activeEl.dataset?.recycleDecor ? `[data-recycle-decor="${activeEl.dataset.recycleDecor}"]` : activeEl.dataset?.recycleCrop ? `[data-recycle-crop="${activeEl.dataset.recycleCrop}"]` : activeEl.dataset?.recycleAct ? `[data-recycle-act="${activeEl.dataset.recycleAct}"]` : null) : null;
    m.box.querySelector('.recycle').replaceWith(render());
    if (m.content) m.content.scrollTop = prevScroll;
    [...m.box.querySelectorAll('.rlist')].forEach((el, i) => { if (rlists[i]) el.scrollTop = rlists[i]; });
    if (activeEl) {
      ((focusSel && m.box.querySelector(focusSel)) || m.box.querySelector('.recycle button:not([disabled]), .mback, .x'))?.focus?.({ preventScroll: true });
    }
  };
  const refreshQuote = button => {
    if (S !== source || visitLocked() || globalThis.__nuannuanDecorTransaction || m.veil._closed || !m.box.isConnected) return true;
    if (!m.box.contains(button)) {
      this.toast('报价已变，这笔没有卖出。请核对后再试。');
      return true;
    }
    if (priceStamp === priceKey()) return false;
    rer(); this.toast('价格或库存刚刚更新，请确认新的报价。'); return true;
  };
  const close = () => m.close(true);
  const offReset = bus.on('reset', close), offReplace = bus.on('stateReplaced', close);
  m = this.modal(h('div', {}, render()), { ribbon: '回收', cls: 'live-modal', onBack: opts?.onBack, backLabel: opts?.backLabel,
    onClose: () => { clearInterval(timer); offReset(); offReplace(); } });
  timer = setInterval(() => {
    if (!m.box.isConnected || S !== source) { close(); clearInterval(timer); return; }
    if (priceStamp !== priceKey()) return rer();
    const clock = m.box.querySelector('[data-price-clock]');
    if (clock) clock.textContent = timeLeft();
  }, 1000);
}
