// 乐园总控台：今日概况与门票分红、岛域扩建与商业街营业额、游乐园之星式设施精调（运转序列/EFN/P35定价/优速通/检修）、
// 小卖部配料微操（加盐促饮/加冰促厕）、员工雇佣培训、3D实景数据热力图、游客心声、动线连携、大喵团长巡游、20:00 夜间大秀编排板。
// 采用《过山车之星 2》式顶部胶囊分类导航与双栏 Bento 磁贴网格排版；数据改动全部走 shared/park-crowd.js 与 seaside-park.js。
import { audio } from '../../core/audio.js';
import { S, save } from '../../core/state.js';
import { h } from '../../core/util.js';
import { parkToolLabel } from './park-tool-label.js';
import { ui } from '../../ui/ui.js';
import {
  PARK_RIDE_IDS, parkStar, parkZone, zoneOf, nextZone, rideOf,
  STAFF_ROLES, SHOP_CONDIMENTS, setRideConfig, overhaulRide, setShopCondiments,
  PARK_LAYOUT_PRESETS, RIDE_LIVERIES, PARK_WEATHERS, applyParkLayoutPreset, setRideLivery, setParkWeather,
  evaluateChallenges, placePath,
  evalTrackAirtimeAndGForce, gateElasticity, evalVistaSpot,
  shopStatOf, ensureShopStat, calcParkNetSummary, isShellEligible,
  groupArchetypeOf, THOUGHT_ACTIONS, thoughtSummaryTop3,
} from '../../shared/seaside-park.js';
import { RIDE_SEQUENCES, weatherOf, sceneryOf, ridePathConnected, rideBody, connectedPathTiles, PARK_LAYOUT, rideSpot, snapPath } from '../../shared/park-scenery.js';
import { thoughtSummary, claimDividend, dividendAmount, showReward, rideNeedsRepair, rideQueueEstimate } from '../../shared/park-crowd.js';
import { clockHour } from '../../shared/calendar.js';
import { expansionAction } from './park-expansion.js';
import { applyStarterStreetBlueprint, renderBlueprintSection, renderShellInspector } from './park-blueprints.js';
import { streetQuote } from '../../shared/park-opening.js';
import {
  bankLoanBar, renderCondimentsSection, renderStaffRosterSection,
  renderChallengesCareerSection, renderShowSections, syncShowSection, openShowEditor,
} from './park-control-ops.js';

export { openShowEditor };

const fmtCtrlGrid = (v) => {
  const n = Math.round((Number(v) || 0) * 10) / 10;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
};
function ctrlFootprint(id, ry = 0) {
  const fp = snapPath.footprint?.(id, ry);
  if (fp?.w && fp?.d) return { w: fp.w, d: fp.d, facingLabel: fp.facing?.label || '↓ 朝南' };
  return { w: 2, d: 2, facingLabel: '↓ 朝南' };
}
const sumNums = (obj, keys) => keys.reduce((s, k) => s + (Number.isFinite(obj[k]) ? obj[k] : 0), 0);
function parkFinHint(fin) {
  if (!fin || typeof fin !== 'object') return '';
  const income = sumNums(fin, ['gateIncome', 'rideIncome', 'shopIncome', 'rev', 'income', 'revenue']);
  const cost = sumNums(fin, ['cogsCost', 'staffCost', 'upkeepCost', 'marketingCost', 'refundCost', 'loanInterest', 'cost', 'expense', 'expenses']);
  if (!income && !cost && !Number.isFinite(fin.net) && !(fin.loanBalance > 0)) return '';
  const net = Number.isFinite(fin.net) ? fin.net : (income - cost);
  const extra = [];
  if ((fin.marketingCost || 0) > 0) extra.push(`营销 -${Math.round(fin.marketingCost)}`);
  if ((fin.loanInterest || 0) > 0) extra.push(`付息 -${Math.round(fin.loanInterest)}`);
  if ((fin.loanBalance || 0) > 0) extra.push(`负债 ${Math.round(fin.loanBalance)}`);
  return `账本净额 ${net >= 0 ? '+' : ''}${Math.round(net)}` + (extra.length ? `（${extra.join(' · ')}）` : '');
}
function clearCrowdShopDirt(crowd) {
  if (!crowd) return;
  if (crowd.litter) crowd.litter.length = 0;
  for (const map of [crowd.shopStatsByUid, crowd.shopStats]) {
    if (!map) continue;
    for (const s of Object.values(map)) if (s) s.dirt = 0;
  }
}
const GROUP_LABELS = { family: '亲子家庭', teens: '结伴好友', couple: '海湾情侣', vip_town: '小镇贵宾' };
function diagBar(crowd, onJump) {
  const top3 = (thoughtSummaryTop3?.(crowd) || []).slice(0, 3);
  if (!top3.length) {
    return h('div', { class: 'park-diag-bar bento-stat-bar', 'data-control-diag': 'top3' },
      h('span', { class: 'park-diag-chip bento-tile ok', 'data-diag-empty': '1' }, '✨ 游客体验流畅 · 暂无急迫抱怨'));
  }
  return h('div', { class: 'park-diag-bar bento-stat-bar', 'data-control-diag': 'top3' },
    ...top3.map((t) => {
      const targetTab = t.tab || THOUGHT_ACTIONS?.[t.id]?.tab || 'shops';
      const label = t.actionLabel || THOUGHT_ACTIONS?.[t.id]?.actionLabel || '前往优化';
      return h('button', {
        type: 'button', class: 'park-diag-chip bento-tile warn',
        'data-diag-id': t.id, 'data-diag-tab': targetTab, onclick: () => onJump(targetTab),
      }, `${t.text || t.line} ×${t.count} · ${label}`);
    }));
}

const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const HEATMAPS = [
  { id: 'off', name: '🗺️ 热力图：关闭' },
  { id: 'scenery', name: '✨ 景物与排队美化热力' },
  { id: 'mood', name: '⚡ 设施 EFN 刺激热力' },
  { id: 'maint', name: '🔧 设施可靠度与卫生热力' },
  { id: 'revenue', name: '💰 票价与营收热力' },
  { id: 'crowd', name: '🧭 排队与人流拥堵' },
  { id: 'hygiene', name: '🧹 卫生与负向辐射' },
];
const TOLERANCE_NAMES = { gentle: '温和童话控', balanced: '均衡游园派', thrill: '极限过山车控' };
const CONTROL_TABS = [
  { id: 'all', icon: '🌐', short: '总览', label: '全景总览' },
  { id: 'rides', icon: '🎢', short: '设施', label: '设施与票价' },
  { id: 'shops', icon: '🍔', short: '商业', label: '商业与员工' },
  { id: 'links', icon: '🏆', short: '挑战', label: '挑战与动线' },
  { id: 'show', icon: '🎆', short: '巡游', label: '巡游与纪念' },
];

export function openControl(view, initialTab = 'all') {
  if (view.ride || view.editor) return;
  const wrap = h('div', { class: 'park-control' });
  let modal, selRide = 'carousel', curTab = CONTROL_TABS.some(t => t.id === initialTab) ? initialTab : 'all';
  const showSec = (grp) => (curTab === grp ? '' : ' hide');
  const syncClock = () => {
    const weather = weatherOf(S.park.ops?.weather), minute = Math.floor(clockHour(S.clock) * 60 + 1e-8);
    const clock = [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, '0')).join(':');
    const text = `${weather.icon} ${weather.name} · 🕒 ${clock}`, pill = wrap.querySelector('[data-park-clock]');
    if (pill.textContent !== text) pill.textContent = text;
    syncShowSection(wrap, view.life);
  };
  const render = () => {
    const park = S.park, crowd = view.life.crowd, star = parkStar(park), today = todayKey();
    const zLv = parkZone(park), curZone = zoneOf(zLv), nxt = nextZone(park);
    const moods = crowd.visitors.map((v) => v.mood), avg = moods.length ? Math.round(moods.reduce((a, b) => a + b, 0) / moods.length) : 0;
    const claimed = park.dividendDay === today, amount = dividendAmount(star, park.rep.mood);
    const thoughts = thoughtSummary(crowd);
    const vista = evalVistaSpot(park, 0, 14);
    const links = view.life.links;
    const litterCount = (crowd.litter || []).length;
    const cleanliness = Math.max(0, 100 - litterCount * 8);
    const rate = view.rating(selRide);
    const trG = (selRide === 'coaster' || selRide === 'flume') ? evalTrackAirtimeAndGForce(park.tracks?.[selRide]?.nodes || []) : null;
    const recGoldenPrice = trG ? (trG.gForceExceeded ? Math.min(rate.goldenPrice, trG.fairPrice) : Math.max(rate.goldenPrice, trG.fairPrice)) : rate.goldenPrice;
    const cond = park.ops?.condiments || { salt: 1, ice: 1, priceTier: 1 };
    const entranceFee = park.ops?.entranceFee || 0;
    const etaGate = gateElasticity(park);
    const gateModeName = entranceFee === 0 ? '🟢 免大门票 · 单项P/35收费' : entranceFee >= 40 ? '👑 一票通畅玩模式' : '⚖️ 双轨均衡收费模式';
    const setGate = (fee) => {
      setShopCondiments(S, { entranceFee: fee });
      save(); audio.sfx('coin'); render();
    };
    const staffMap = park.ops?.staff || {};
    const curWeather = weatherOf(park.ops?.weather);
    const challenges = evaluateChallenges(park, view.samples);
    const activeLinks = links.filter((x) => x.active).length;
    const claimableCount = challenges.filter((c) => c.done && !c.claimed).length;
    const staffHired = STAFF_ROLES.filter((r) => (staffMap[r.id] || 0) > 0).length;
    const vCount = crowd.visitors.length || 1;
    const avgHunger = crowd.visitors.length ? Math.round(crowd.visitors.reduce((a, v) => a + (v.hunger || 0) * 100, 0) / vCount) : 0;
    const avgThirst = crowd.visitors.length ? Math.round(crowd.visitors.reduce((a, v) => a + (v.thirst || 0) * 100, 0) / vCount) : 0;
    const avgToilet = crowd.visitors.length ? Math.round(crowd.visitors.reduce((a, v) => a + (v.toilet || 0) * 100, 0) / vCount) : 0;
    const kpi = (label, val, hint = '', tone = '') => h('div', { class: 'park-kpi-card bento-row-card' + (tone ? ' tone-' + tone : '') },
      h('small', { class: 'park-kpi-label' }, label),
      h('b', { class: 'park-kpi-val' }, String(val)),
      hint ? h('small', { class: 'park-kpi-hint' }, hint) : null);
    const jumpCard = (tabId, icon, title, val, sub, badgeTone = 'ocean') => h('button', {
      type: 'button',
      class: 'park-jump-card bento-row-card bento-tile tone-' + badgeTone,
      onclick: () => { curTab = tabId; audio.sfx('tab'); render(); },
    },
      h('div', { class: 'park-jump-top' },
        parkToolLabel(icon, title),
        h('span', { class: 'park-jump-arrow' }, '进入 ›')),
      h('strong', { class: 'park-jump-val' }, val),
      h('small', { class: 'park-jump-sub' }, sub));
    const meter = (pct, tone = 'ocean') => h('div', { class: 'park-rel-meter ' + tone },
      h('i', { class: tone === 'gold' ? 'warn' : '', style: { width: Math.max(4, Math.min(100, Math.round(pct))) + '%' } }));
    const efnPills = (efn) => h('span', { class: 'park-efn-pills bento-stat-bar' },
      h('i', { class: 'efn-pill e bento-tile' }, `⚡兴奋 ${efn.excitement}`),
      h('i', { class: 'efn-pill f bento-tile' }, `😱恐惧 ${efn.fear}`),
      h('i', { class: 'efn-pill n bento-tile' }, `🤢眩晕 ${efn.nausea}`));
    const allGoldenBtn = () => h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-ops': 'all-golden-price', onclick: () => {
      setRideConfig(S, 'all', { price: 0 });
      save(); view.life.rebuildLinks(); audio.sfx('coin');
      ui.toast('✨ 已将全园全部游乐设施票价一键对齐 P/35 黄金价！', { kind: 'live-reward', dedupeKey: 'park-p35-all' });
      render();
    } }, '全园黄金价');
    const allOverhaulBtn = () => h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-ops': 'all-overhaul-clean', onclick: () => {
      clearCrowdShopDirt(crowd);
      view.life.syncLitter?.();
      const res = overhaulRide(S, 'all');
      if (!res.ok) { save(); ui.toast(res.message, { dedupeKey: 'park-overhaul' }); audio.sfx('error'); render(); return; }
      save(); view.life.rebuildLinks(); audio.sfx('fanfare');
      ui.toast('🔧 已完成全园设施检修翻新，并清扫全园步道与洗手间！', { kind: 'live-reward', dedupeKey: 'park-overhaul-all' });
      render();
    } }, '全园检修+保洁');
    const shopEntries = (park.scenery || [])
      .map((e, idx) => ({ idx, e, def: sceneryOf(e[0]) }))
      .filter(({ def }) => def?.shop && ['drink', 'food', 'gift', 'toilet', 'atm'].includes(def.shop.serve || def.kind));
    const statMap = crowd.shopStatsByUid && Object.keys(crowd.shopStatsByUid).length ? crowd.shopStatsByUid : (crowd.shopStats || {});
    const shopSalesRev = Object.values(statMap).reduce((acc, s) => acc + (s?.rev || 0), 0);
    const gateRev = crowd.gateRevenue || 0;
    const rideRev = Math.max(0, (park.shopRevenue || 0) - gateRev - shopSalesRev);
    const net = calcParkNetSummary(park) || {};
    const gateTotal = Math.max(net.gateIncome || 0, gateRev);
    const rideTotal = Math.max(net.rideIncome || 0, rideRev);
    const shopTotal = Math.max(net.shopIncome || 0, shopSalesRev);
    const grossDisplay = Math.max(net.grossIncome || 0, gateTotal + rideTotal + shopTotal);
    const finHint = parkFinHint(park.fin);
    const ageMult = rate.ageMult ?? ({ new: 1.15, operating: 1.0, aging: 0.85, classic: 1.25 }[rate.ageStage] ?? 1.0);
    const heatMode = view.life.heatmapMode || 'off';
    const blueprintHost = h('div');
    renderBlueprintSection?.(blueprintHost, {
      getAnchor: () => ({ x: 0, z: 14 }),
      onApplied: () => { view.rebuildScenery?.(); view.refreshHub?.(); render(); },
    });
    wrap.replaceChildren(
      h('div', { class: 'park-hub-head bento-stat-bar' },
        h('h2', {}, '乐园总控台'),
        h('div', { class: 'park-hub-badges bento-stat-bar' },
          h('span', { class: 'park-live-pill gold bento-tile' }, `★${star} 星梦海湾 · 🎟️ ${park.tickets || 0} 券`),
          h('span', { class: 'park-live-pill ocean bento-tile' }, `🏝️ Lv.${zLv} ${curZone.name}`),
          h('span', { class: 'park-live-pill pink bento-tile', 'data-park-clock': '' }))),
      h('div', { class: 'park-pill-nav bento-stat-bar', role: 'tablist', 'aria-label': '总控台分区导航' },
        ...CONTROL_TABS.map((t) => h('button', {
          type: 'button',
          role: 'tab',
          'data-park-tab': t.id, title: t.label, 'aria-label': t.label,
          'aria-selected': curTab === t.id ? 'true' : 'false',
          class: 'park-pill-tab bento-tile' + (curTab === t.id ? ' on' : ''),
          onclick: () => { curTab = t.id; audio.sfx('tab'); render(); },
        }, parkToolLabel(t.icon, t.short)))),
      h('div', { class: 'park-control-grid' },
        // —— 三级信息金字塔总览（L1 金库焦点主锚点+全局调控 -> L2 四大核心脉冲指标 -> L3 四大子系统快控入口） ——
        h('section', { class: 'park-sec span-all park-bento-overview' + showSec('all') },
          h('div', { class: 'park-bento-heroes' },
            h('div', { class: 'park-bento-hero hero-gold bento-row-card' },
              h('div', { class: 'park-bento-top bento-stat-bar' },
                h('span', { class: 'park-bento-badge gold' }, `★${star} 星梦海湾 · 今日门票分红金库`),
                h('span', { class: 'park-bento-status' + (claimed ? ' done' : ' ready') }, claimed ? '✓ 今日分红已入账' : '🎁 今日分红待领取')),
              h('div', { class: 'park-bento-vault-row' },
                h('div', { class: 'park-bento-main' },
                  h('strong', { class: 'park-bento-big' }, `${amount} 噗灵`),
                  h('span', { class: 'park-bento-sub' }, `每日门票分红 · 净利 ${(net.netProfit || 0) >= 0 ? '+' : ''}${net.netProfit || 0} 噗灵${(net.loanBalance || 0) > 0 ? ` · 负债 ${net.loanBalance}` : ' · 零负债'}`)),
                h('div', { class: 'park-bento-pills bento-stat-bar' },
                  h('span', { class: 'park-mini-stat bento-tile' }, `🏝️ ${curZone.name}`),
                  h('span', { class: 'park-mini-stat bento-tile' }, `🎟️ 欢庆奖券 ${park.tickets || 0} 张`))),
              h('div', { class: 'park-row bento-stat-bar' },
                h('button', { class: 'btn sm bento-tile' + (claimed ? ' alt' : ''), 'data-control': 'dividend', 'aria-disabled': claimed ? 'true' : null, onclick: () => {
                  const res = claimDividend(S, star, today);
                  if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-dividend' }); audio.sfx('error'); return; }
                  save(); audio.sfx('coin'); ui.toast(`领到今天的门票分红 ${res.coins} 噗灵`, { kind: 'live-reward' }); ui.refreshAll?.(); render();
                } }, claimed ? '今天的分红已领' : `领今日门票分红（${amount} 噗灵）`),
                nxt ? h('button', { class: 'btn alt sm bento-tile', 'data-control': 'expand',
                  onclick: expansionAction(view, nxt, render) }, `扩建 Lv.${nxt.zone}（${nxt.cost} 噗灵）`) : null,
                h('button', { class: 'btn alt sm bento-tile', 'data-control': 'prizes', onclick: () => { modal.close(); view.openPrizes(); } }, parkToolLabel('🎁', '兑奖亭')),
                curTab === 'all' ? allGoldenBtn() : null,
                curTab === 'all' ? allOverhaulBtn() : null,
                h('button', { class: 'btn alt sm bento-tile', 'data-control': 'fire-triggers', onclick: () => {
                  const n = view.life.fireAllTriggers();
                  audio.sfx('fanfare');
                  ui.toast(`🎇 全园 ${n} 座特技机关与庆典礼花齐射！`);
                } }, '机关齐射'))),
            h('div', { class: 'park-bento-hero hero-ocean bento-row-card' },
              h('div', { class: 'park-bento-top bento-stat-bar' },
                h('span', { class: 'park-bento-badge ocean' }, '🌈 天象 · 视图与蓝图'),
                h('span', { class: 'park-bento-status' }, `🛤️ 步道 ${(park.paths || []).length} 格 · 🎆 晚秀 +${showReward(park.show, crowd.visitors.length)} 券`)),
              h('div', { class: 'park-global-selects' },
                h('label', { class: 'park-ctrl-field' },
                  h('small', {}, '海湾天象奇观'),
                  h('select', { 'data-control': 'weather', 'aria-label': '海湾天象奇观引擎', onchange: (e) => {
                    const res = setParkWeather(S, e.target.value);
                    if (!res.ok) return;
                    save(); view.life.syncWeather(); view.life.applyNight(); view.life.rebuildLinks(); audio.sfx('fanfare');
                    ui.toast(`${res.weather.icon} 海湾天象已切换为「${res.weather.name}」：${res.weather.desc}`, { kind: 'live-reward' });
                    render();
                  } }, PARK_WEATHERS.map((w) => h('option', { value: w.id, selected: curWeather.id === w.id ? '' : null }, `${w.icon} ${w.name}`)))),
                h('label', { class: 'park-ctrl-field' },
                  h('small', {}, '3D 实景数据热力图'),
                  h('select', { 'data-control': 'heatmap', 'aria-label': '3D 实景数据热力图', onchange: (e) => {
                    view.life.setHeatmap(e.target.value); audio.sfx('tap'); render();
                  } }, HEATMAPS.map((hm) => h('option', { value: hm.id, selected: heatMode === hm.id ? '' : null }, hm.name)))),
                heatMode !== 'off' ? h('div', { class: 'park-heat-legend span-2' },
                  h('span', {}, h('i', { class: 'pos' }), '绿：正景致'),
                  h('span', {}, h('i', { class: 'neg' }), '红：负向辐射'),
                  h('span', {}, h('i', { class: 'crowd' }), '黄蓝：排队拥堵')) : null,
                h('label', { class: 'park-ctrl-field span-2' },
                  h('small', {}, '全园设施布局蓝图预设'),
                  h('select', { 'data-control': 'layout-preset', 'aria-label': '全园设施布局蓝图', onchange: (e) => {
                    const v = e.target.value; if (!v) return; e.target.value = '';
                    const res = applyParkLayoutPreset(S, v);
                    if (!res.ok) return;
                    save(); view.rebuildScenery(); audio.sfx('fanfare');
                    ui.toast(`🗺️ 已切换全园设施布局蓝图：「${res.name}」`, { kind: 'live-reward' });
                    render();
                  } },
                    h('option', { value: '' }, '🗺️ 选择全园设施布局蓝图…'),
                    ...PARK_LAYOUT_PRESETS.map((p) => h('option', { value: p.id }, `${p.name}（${p.desc}）`))))))),
          diagBar(crowd, (tab) => { curTab = CONTROL_TABS.some((c) => c.id === tab) ? tab : 'shops'; audio.sfx('tab'); render(); }),
          h('div', { class: 'park-kpi park-kpi-pulse' },
            kpi('👥 在园游客', `${crowd.visitors.length} / ${crowd.maxCap || 45} 人`, `${crowd.groups?.size || 0} 小队 · 累计 ${park.rep.visitors} 人次`, 'ocean'),
            kpi('😊 游客满意度', avg ? `${avg}%` : '—', `🍔饱腹 ${100 - avgHunger}% · 🥤解渴 ${100 - avgThirst}% · 🚻如厕正常`, 'pink'),
            kpi('⭐ 乐园口碑', `${Math.round(park.rep.mood)} 分`, `★${star} 星级 · 黄金动线 ${activeLinks}/${links.length} 组`, 'gold'),
            kpi('🧹 园区整洁度', `${cleanliness}%`, litterCount ? `待清理 ${litterCount} 处杂物` : '✨ 环园步道一尘不染', 'mint')),
          h('div', { class: 'park-overview-foot' },
            jumpCard('rides', '🎢', '设施与票价', `${rideOf(selRide).name}`, `声望 ${rate.prestigePoints} · P/35黄金价 ${rate.goldenPrice} 噗灵`, 'ocean'),
            jumpCard('shops', '🍔', '商业与员工', `净利 ${(net.netProfit || 0) >= 0 ? '+' : ''}${net.netProfit || 0} 噗灵 · 员工 ${staffHired}/${STAFF_ROLES.length}`, `${(net.loanBalance || 0) > 0 ? `🏦 负债 ${net.loanBalance}/${net.maxLoanLimit || 0}` : '🏦 银行零负债'} · 心声 ${thoughts.length} 条`, 'pink'),
            jumpCard('links', '🏆', '挑战与冷链', claimableCount ? `🟢 ${claimableCount} 项挑战可领奖` : `已点亮 ${activeLinks}/${links.length} 组连携`, `甜品冷链库存 ${park.ops?.kitchenSupply || 0} 份`, 'gold'),
            jumpCard('show', '🎆', '巡游与相册', park.parade ? '🐾 大喵巡游中' : '🎆 20:00 夜间大秀', `游园拍立得 ${(park.ops?.photos || []).length}/8 张`, 'mint'))),

        // —— 设施精调与 P/35 黄金定价（三明治分层卡片） ——
        h('section', { class: 'park-sec span-all bento-row-card' + showSec('rides') },
          h('h3', {}, '🎢 设施运转序列 · 霓虹涂装 · EFN 评级 · P/35 黄金票价与优速通'),
          h('div', { class: 'park-row park-price-bar bento-stat-bar' },
            h('span', { class: 'fine' }, `🏰 入园大门票：${entranceFee} 噗灵（${gateModeName} · 单项承受系数 ×${Math.round(etaGate * 100)}%）`),
            h('button', { class: 'btn alt sm bento-tile', 'data-ops': 'gate-free', onclick: () => setGate(0) }, '免门票(0)'),
            h('button', { class: 'btn alt sm bento-tile', 'data-ops': 'gate-down', onclick: () => setGate(Math.max(0, entranceFee - 5)) }, '门票 -5'),
            h('button', { class: 'btn alt sm bento-tile', 'data-ops': 'gate-up', onclick: () => setGate(Math.min(100, entranceFee + 5)) }, '门票 +5'),
            h('button', { class: 'btn sm bento-tile', 'data-ops': 'gate-allin', onclick: () => setGate(40) }, '一票通(40)')),
          h('div', { class: 'park-row bento-stat-bar' },
            h('select', { 'data-ops': 'ride-select', 'aria-label': '选择调优设施', onchange: (e) => { selRide = e.target.value; render(); } },
              PARK_RIDE_IDS.map((id) => h('option', { value: id, selected: id === selRide ? '' : null }, `${rideOf(id).name}（声望 ${view.rating(id).prestigePoints}）`))),
            h('select', { 'data-ops': 'sequence', 'aria-label': '运转序列档位', onchange: (e) => {
              setRideConfig(S, selRide, { sequence: e.target.value });
              save(); view.life.rebuildLinks(); audio.sfx('equip'); render();
            } }, RIDE_SEQUENCES.map((seq) => h('option', { value: seq.id, selected: rate.sequence === seq.id ? '' : null }, `序列：${seq.name}`))),
            h('select', { 'data-ops': 'livery', 'aria-label': '设施涂装光效', onchange: (e) => {
              const res = setRideLivery(S, selRide, e.target.value);
              if (!res.ok) return;
              save(); view.rebuildScenery(); audio.sfx('equip'); render();
            } }, RIDE_LIVERIES.map((l) => h('option', { value: l.id, selected: rate.livery === l.id ? '' : null }, `涂装：${l.name}`))),
            h('button', { class: 'btn sm bento-tile' + (rate.priorityPass ? '' : ' alt'), 'data-ops': 'fastpass', onclick: () => {
              setRideConfig(S, selRide, { fastPass: !rate.priorityPass });
              save(); view.life.rebuildLinks(); audio.sfx('tap'); render();
            } }, rate.priorityPass ? '优速通：已开启' : '开启优速通通道')),
          h('div', { class: 'park-kpi' },
            h('div', { class: 'park-kpi-card tone-gold bento-row-card' },
              h('small', { class: 'park-kpi-label' }, '🏆 设施声望与生命周期'),
              h('b', { class: 'park-kpi-val' }, `${rate.prestigePoints}（${rate.ageName}）`),
              rate.mayorCert ? h('span', { class: 'park-cert-badge' }, `🎖️ 镇长认证 +${rate.mayorCertBonus || 0}%`) : null,
              h('small', { class: 'park-kpi-hint' }, `运营 ${rate.ageDays ?? 0} 日 · ×${ageMult} 倍率 · P/35价 ${recGoldenPrice}`)),
            h('div', { class: 'park-kpi-card tone-pink bento-row-card' },
              h('small', { class: 'park-kpi-label' }, '🌸 排队景物评分'),
              h('b', { class: 'park-kpi-val' }, `${rate.queueScenery}%` + (rate.queueScenery >= 100 ? '（满分+300）' : '')),
              meter(rate.queueScenery, 'pink'),
              h('small', { class: 'park-kpi-hint' }, rate.queueScenery >= 100 ? '✨ 景观加成已满' : '💡 旁摆花坛/灯饰提分')),
            h('div', { class: 'park-kpi-card tone-ocean bento-row-card' },
              h('small', { class: 'park-kpi-label' }, '⚡ EFN 刺激指数胶囊'),
              efnPills(rate.efn),
              h('small', { class: 'park-kpi-hint' }, trG ? `🎢 垂直 ${trG.maxVerticalG}G · 失重 ${trG.airtimeCount} 次 · ${trG.thrillGrade}级` : (rate.priorityPass ? '⚡ 优速通已启用' : '🎫 普通通道'))),
            h('div', { class: 'park-kpi-card tone-mint bento-row-card' },
              h('small', { class: 'park-kpi-label' }, '🔧 机械磨损可靠度'),
              h('b', { class: 'park-kpi-val' }, `${rate.reliability}%`),
              meter(rate.reliability, rate.reliability >= 80 ? 'mint' : 'gold'),
              h('small', { class: 'park-kpi-hint' }, trG?.gForceExceeded ? `⚠️ ${trG.tip}` : (rate.reliability >= 80 ? '🟢 运转平顺' : '🔧 建议立即检修')))),
          h('div', { class: 'park-row park-price-bar bento-stat-bar' },
            h('span', { class: 'fine' }, `🎟️ 票价：${rate.ticketPrice} 噗灵（黄金推荐：${recGoldenPrice}${trG ? ` · 排队意愿 ${trG.queueWillingness}%` : ''}） · ⏱️ 周期 ${rate.cycleDurationSec ?? '—'}s · 吞吐 ${rate.throughputPerMin ?? '—'}人/分`),
            h('button', { class: 'btn alt sm bento-tile', 'data-ops': 'price-down', onclick: () => {
              setRideConfig(S, selRide, { price: Math.max(5, rate.ticketPrice - 4) });
              save(); view.life.rebuildLinks(); render();
            } }, '降价 -4'),
            h('button', { class: 'btn sm bento-tile', 'data-ops': 'golden-price', onclick: () => {
              setRideConfig(S, selRide, { price: recGoldenPrice });
              save(); view.life.rebuildLinks(); audio.sfx('coin');
              ui.toast(`已按 P/35 黄金法则将「${rideOf(selRide).name}」票价对齐为 ${recGoldenPrice} 噗灵`, { dedupeKey: 'park-p35' });
              render();
            } }, `对齐 P/35 黄金价（${recGoldenPrice}）`),
            h('button', { class: 'btn alt sm bento-tile', 'data-ops': 'price-up', onclick: () => {
              setRideConfig(S, selRide, { price: Math.min(90, rate.ticketPrice + 4) });
              save(); view.life.rebuildLinks(); render();
            } }, '涨价 +4'),
            h('button', { class: 'btn alt sm bento-tile', 'data-ops': 'overhaul', onclick: () => {
              const res = overhaulRide(S, selRide);
              if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-overhaul' }); audio.sfx('error'); return; }
              save(); view.life.rebuildLinks(); audio.sfx('fanfare');
              ui.toast(`已完成「${rideOf(selRide).name}」全面机械检修与经典翻新！`, { kind: 'live-reward' });
              render();
            } }, '检修翻新（60噗灵）'),
            curTab !== 'all' ? allGoldenBtn() : null,
            curTab !== 'all' ? allOverhaulBtn() : null)),

        // —— 财务收支明细与单店经营榜 ——
        h('section', { class: 'park-sec span-all bento-row-card' + showSec('shops') },
          h('h3', {}, '📊 财务收支明细与单店经营榜'),
          h('div', { class: 'park-kpi park-kpi-fin' },
            kpi('💰 营业总毛利源', `${grossDisplay} 噗灵`, `大门票 ${gateTotal} · 票务 ${rideTotal} · 商铺 ${shopTotal}`, 'gold'),
            kpi('📉 刚性运营支出', `${net.totalExpense || 0} 噗灵`, `原料 ${net.cogsCost || 0} · 薪资 ${net.staffCost || 0} · 运维 ${net.upkeepCost || 0}${net.refundCost ? ` · 退票 ${net.refundCost}` : ''}`, 'ocean'),
            kpi('📈 经营净利润', `${(net.netProfit || 0) >= 0 ? '+' : ''}${net.netProfit || 0} 噗灵`, `预计日固支 ${(net.dailyWageCost || 0) + (net.dailyUpkeepCost || 0)}/日 · 运营第 ${net.days || 0} 日`, (net.netProfit || 0) >= 0 ? 'mint' : 'pink'),
            kpi('🏦 银行授信负债', `${net.loanBalance || 0} / ${net.maxLoanLimit || 0} 噗灵`, (net.loanBalance || 0) > 0 ? `日息 ${Math.round((net.loanRate || 0) * 100)}% · 累计付息 ${net.loanInterest || 0}` : '零负债 · 信用优良可随借随还', (net.loanBalance || 0) > 0 ? 'gold' : '')),
          bankLoanBar({ star, zLv, net, onUpdate: render }),
          shopEntries.length ? h('p', { class: 'fine' }, `在营商铺 ${shopEntries.length} 座 · 当期直营 ${shopSalesRev} 噗灵${finHint ? ` · ${finHint}` : ''}`) : null,
          shopEntries.length
            ? h('ul', { class: 'park-ledger-list' },
              shopEntries
                .slice()
                .sort((a, b) => ((shopStatOf(crowd, park, b.idx)?.rev || 0) - (shopStatOf(crowd, park, a.idx)?.rev || 0)) || (a.idx - b.idx))
                .map(({ idx, e, def }) => {
                  const st = shopStatOf(crowd, park, idx) || { sales: 0, rev: 0, dirt: 0 };
                  const cfg = SHOP_CONDIMENTS.resolve(park, def, e[4], st);
                  const serve = def.shop?.serve || def.kind;
                  const pathOk = ridePathConnected.shop ? ridePathConnected.shop(park, e[1], e[2]) : true;
                  const statusTxt = (serve === 'toilet' ? `🧼洁净 ${Math.round(100 - (st.dirt || 0))}% · ` : '') + (pathOk ? '🛤️已通步道' : '🛤️可接步道');
                  return h('li', { class: 'park-ledger-row bento-row-card', 'data-ledger-shop': idx },
                    h('b', {}, `#${idx + 1} ${def.name}`),
                    h('span', { class: 'park-ledger-meta' }, `单价 ${cfg.price} · 毛利 +${cfg.unitProfit ?? cfg.price}/客 · 接待 ${st.sales || 0} 人次 · 营业额 ${st.rev || 0} 噗灵 · ${statusTxt}`),
                    h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-shop-inspect': idx, onclick: () => {
                      modal.close();
                      view.inspectFacility({ kind: 'scenery', index: idx, x: e[1], z: e[2], r: (def.r || 1.2) + 0.5 });
                    } }, parkToolLabel('⚙️', '调配')));
                }))
            : h('div', { class: 'park-row bento-stat-bar' },
              h('span', { class: 'fine' }, '刚开园可先去「园长手记」选单个摊位，建整条街会同时铺设环园步道。'),
              h('button', { type: 'button', class: 'btn sm bento-tile', onclick: () => {
                if (applyStarterStreetBlueprint(view).ok) { view.rebuildScenery(); view.refreshHub(); render(); }
              } }, '建整街 · ' + streetQuote(park, view.samples).cost))),

        renderCondimentsSection({ park, cond, vista, avgHunger, avgThirst, avgToilet, showSec, view, render }),

        // —— 游客心声 ——
        h('section', { class: 'park-sec bento-row-card' + showSec('shops') },
          h('h3', {}, '💬 游客实时心声'),
          thoughts.length ? h('ul', { class: 'park-thoughts' }, thoughts.slice(0, 4).map((t) => h('li', { class: 'bento-row-card', 'data-thought': t.id },
            h('b', {}, `${t.icon} ${t.name} ×${t.count}`), h('span', {}, `“${t.sample}”`), t.tips.length ? h('small', {}, '建议：' + t.tips.slice(0, 2).join('；')) : null)))
            : h('p', { class: 'fine' }, '游客们刚进园，过一会儿再来听听他们说什么。')),

        renderStaffRosterSection({ park, crowd, staffMap, meter, showSec, view, render }),
        ...renderChallengesCareerSection({ park, crowd, net, avgMood: avg, links, activeLinks, blueprintHost, meter, showSec, view, render }),
        ...renderShowSections({ park, crowd, curZone, curWeather, star, selRide, showSec, view, onClose: () => modal.close(), render })));
    syncClock();
  };
  render();
  view.syncControlClock = syncClock;
  modal = ui.modal(wrap, { ribbon: '乐园总控', cls: 'park-modal', onClose: () => {
    if (view.syncControlClock === syncClock) view.syncControlClock = null;
  } });
  return modal;
}

// 点了大厅里的某位游客：名字、心情、钱包余额、优速通标识、刺激偏好、随身物品、生理需求与此刻的心声与建议，支持第一人称跟拍。
export function visitorCard(v, view = null) {
  const mood = Math.round(v.mood), face = mood >= 85 ? '😍' : mood >= 65 ? '😊' : mood >= 45 ? '🙂' : '😣';
  const hunger = Math.round((v.hunger || 0) * 100), thirst = Math.round((v.thirst || 0) * 100), wc = Math.round((v.toilet || 0) * 100);
  const wallet = v.wallet ?? 160, spent = v.spent ?? 0;
  const tol = TOLERANCE_NAMES[v.tolerance] || '均衡游园派';
  const pTol = Math.round((v.priceTolerance || 1) * 100);
  const favorite = rideOf(v.preferRides?.[0]);
  const arch = favorite ? '偏爱' + favorite.name : v.archetypeLabel || '游园旅客';
  const grpMeta = v.groupArchetype ? groupArchetypeOf(v.groupArchetype) : null;
  const grpLabel = grpMeta?.name || GROUP_LABELS[v.groupArchetype] || '';
  const grpTxt = grpLabel ? ` · ${grpMeta?.icon || '👥'}${grpLabel}` : '';
  const hatTxt = v.hat ? ' · 👒戴纪念发箍' : '';
  const digestTxt = (v.pendingToilet?.at > 0 || v.pendingToilet?.length) ? ' · ⏳饮品消化中' : '';
  const patienceTxt = v.state === 'queue' ? ` · ⏳耐心${Math.round(v.patience ?? 100)}%` : '';
  const atmTxt = v.atmUsed ? ' · 🏧已取款' : '';
  return h('div', { class: 'park-visitor bento-row-card', 'data-visitor': v.id },
    h('div', { class: 'park-insp-head bento-stat-bar' },
      h('b', {}, `${v.name} · ${arch}` + (v.vip ? ' · ⚡优速通VIP' : ' · 🎫普通票') + grpTxt + hatTxt),
      view ? h('button', { type: 'button', class: 'park-insp-close bento-tile', 'aria-label': '关闭', onclick: () => view.inspectFacility(null) }, parkToolLabel('×', '关闭')) : null),
    h('span', {}, `${face} 心情 ${mood}` + (v.holding ? ' · 🎈' : '') + patienceTxt + ` · 💰余 ${wallet}（已花 ${spent} · 价格承受 ${pTol}%）` + atmTxt),
    h('span', {}, `🎢 ${tol} · 🍔饥饿${hunger}% 🥤口渴${thirst}% 🚻如厕${wc}%` + digestTxt + (v.bag?.length ? ` · 🎒${v.bag.slice(0, 2).join('/')}` : '')),
    v.thought ? h('p', {}, `${v.thought.icon} “${v.thought.line}”`) : h('p', {}, '正在顺着游园步道漫步游览…'),
    v.thought?.tip ? h('small', {}, '建议：' + v.thought.tip) : null,
    view ? h('button', { class: 'btn sm bento-tile', 'data-visitor-cam': 'follow', onclick: () => view.followVisitor(v.id) }, '第一人称跟拍') : null);
}

function rideInspectorCard(target, view, notify, connectPathTo) {
  const id = target.id, def = rideOf(id);
  if (!def) return null;
  const rate = view.rating(id);
  const sp = PARK_LAYOUT[id] ? rideSpot(S.park, id) : null;
  const body = !sp ? rideBody(id, view.samples, S.park) : null;
  const gx = sp ? sp.at[0] : (body?.center?.[0] || 0);
  const gz = sp ? sp.at[2] : (body?.center?.[1] || 0);
  const fp = ctrlFootprint(id, sp?.ry || 0);
  const gridPillTxt = `[格${fmtCtrlGrid(gx)}, ${fmtCtrlGrid(gz)}] · ${fp.w}×${fp.d}格 · ${fp.facingLabel}`;
  const etaGate = gateElasticity(S.park);
  const effGolden = Math.max(4, Math.round(rate.goldenPrice * etaGate));
  const pathOk = ridePathConnected(S.park, id, view.samples);
  const q = rideQueueEstimate(S.park, id, view.life.crowd.visitors, view.life.heatGrid);
  const access = view.rideAccess(def);
  const repair = rideNeedsRepair(S.park, id, rate);
  const ratio = rate.ticketPrice / Math.max(1, effGolden);
  const willPct = rate.ticketPrice <= 0 ? 100 : ratio <= 0.9 ? 100 : ratio <= 1.2
    ? Math.round(100 - (ratio - 0.9) * 50)
    : Math.max(8, Math.round(85 - (ratio - 1.2) * 110));
  return h('div', { class: 'park-visitor park-facility-inspector bento-row-card', 'data-facility-ride': id },
    h('div', { class: 'park-insp-head bento-stat-bar' },
      h('b', {}, `🎠 ${def.name} ★${rate.star}`),
      target.onClose ? h('button', { type: 'button', class: 'park-insp-close bento-tile', 'aria-label': '关闭', onclick: target.onClose }, parkToolLabel('×', '关闭')) : null),
    h('div', { class: 'park-insp-kpi', 'data-insp-kpi': id },
      h('span', {}, `🎟️ 票价 ${rate.ticketPrice}`),
      h('span', {}, `🚶 候乘及在座 ${q.ahead}/${q.capacity}`),
      h('span', { class: rate.reliability < 60 ? 'warn' : '' }, `🔧 可靠度 ${rate.reliability}%`)),
    h('div', { class: 'park-row bento-stat-bar' },
      h('button', { class: 'btn alt sm bento-tile', 'data-insp-ride': 'price-down', onclick: () => {
        setRideConfig(S, id, { price: Math.max(0, rate.ticketPrice - 4) }); audio.sfx('tap'); notify();
      } }, '票价 -4'),
      h('button', { class: 'btn sm bento-tile', 'data-insp-ride': 'price-golden', onclick: () => {
        setRideConfig(S, id, { price: rate.goldenPrice }); audio.sfx('coin'); notify();
      } }, `推荐 ${rate.goldenPrice}`),
      h('button', { class: 'btn alt sm bento-tile', 'data-insp-ride': 'price-up', onclick: () => {
        setRideConfig(S, id, { price: Math.min(120, rate.ticketPrice + 4) }); audio.sfx('tap'); notify();
      } }, '票价 +4')),
    !view.editor && h('span', { class: 'fine', 'data-insp-access': access.id },
      access.reason || (repair ? '游客停运待修，园长可试乘。检修后恢复接待。' : `游客${q.delay}，园长可直接上座。`)),
    !view.editor ? h('div', { class: 'park-row bento-stat-bar' },
      h('button', { type: 'button', class: 'btn sm bento-tile', 'data-insp-ride': 'play',
        'aria-disabled': access.id === 'locked' || access.id === 'show' ? 'true' : null,
        onclick: e => { if (e.currentTarget.isConnected) view.tryRide(def, target.onClose); } }, access.label),
      h('button', { class: 'btn alt sm bento-tile', 'data-insp-ride': 'repair', onclick: () => {
        const res = overhaulRide(S, id);
        if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-overhaul' }); return; }
        audio.sfx('fanfare'); ui.toast(`已检修翻新「${def.name}」`); notify();
      } }, '检修(60)'))
    : (sp ? h('div', { class: 'park-row bento-stat-bar' },
      h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => view.editor?.setRideMove?.(true) }, '迁移设施'),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-insp-ride': 'rotate', onclick: () => view.editor?.doRotateRide(1) }, '旋转45°')) : null),
    h('details', { class: 'park-insp-more', 'data-insp-more': '1' },
      h('summary', { class: 'park-insp-more-btn bento-tile' }, '更多数据与改装'),
      h('div', { class: 'park-insp-more-body' },
        h('span', { class: 'park-efn-pills bento-stat-bar' },
          h('i', { class: 'efn-pill e bento-tile', title: '兴奋度' }, `⚡${rate.efn.excitement}`),
          h('i', { class: 'efn-pill f bento-tile', title: '恐惧度' }, `😱${rate.efn.fear}`),
          h('i', { class: 'efn-pill n bento-tile', title: '眩晕度' }, `🤢${rate.efn.nausea}`)),
        h('small', { class: 'park-sel-grid-meta' }, `${gridPillTxt} · 😊意愿 ${willPct}% · 黄金价 ${rate.goldenPrice}${etaGate < 1 ? `·荐${effGolden}` : ''}`),
        h('span', { class: 'park-shop-ledger', 'data-ride-queue': id },
          `🧭 队列 ${q.tiles}砖 · 容量 ${q.capacity}人 · 景致 ${q.queueScenery}分${q.hasFastpass ? ' · ⚡快通3:1' : ''}${q.negRadiation < 0 ? ` · ⚠️负向辐射 ${q.negRadiation}` : ''}`),
        h('div', { class: 'park-row bento-stat-bar' },
          h('span', {}, `${rate.ageName} · ${pathOk ? '🛤️已通步道' : '🛤️可接步道'}`),
          !pathOk ? h('button', {
            type: 'button', class: 'btn sm bento-tile', 'data-shop-cfg': 'connect-path',
            onclick: () => { const [qx, qz] = rideBody(id, view.samples, S.park).queue || [0, 14]; connectPathTo(qx, qz, def.name); },
          }, parkToolLabel('🛤️', '接步道')) : null,
          h('button', { class: 'btn sm bento-tile' + (rate.priorityPass ? '' : ' alt'), 'data-insp-ride': 'fastpass', onclick: () => {
            setRideConfig(S, id, { fastPass: !rate.priorityPass }); audio.sfx('tap'); notify();
          } }, rate.priorityPass ? '优速开' : '优速关')),
        h('div', { class: 'park-row bento-stat-bar' },
          h('select', { 'data-insp-ride': 'sequence', 'aria-label': '运转档位', onchange: (e) => {
            setRideConfig(S, id, { sequence: e.target.value }); audio.sfx('equip'); notify();
          } }, RIDE_SEQUENCES.map((s) => h('option', { value: s.id, selected: rate.sequence === s.id ? '' : null }, s.name))),
          h('select', { 'data-insp-ride': 'livery', 'aria-label': '霓虹涂装', onchange: (e) => {
            setRideLivery(S, id, e.target.value); audio.sfx('equip'); notify();
          } }, RIDE_LIVERIES.map((l) => h('option', { value: l.id, selected: rate.livery === l.id ? '' : null }, l.name)))),
        !view.editor ? h('button', { class: 'btn alt sm bento-tile', onclick: () => {
          target.onClose?.(); view.openEditor('scenery'); view.editor?.selectRide?.(id);
        } }, '移位 / 旋转') : null)));
}

function shopInspectorCard(target, view, notify, connectPathTo) {
  const idx = target?.index;
  const entry = Number.isInteger(idx) ? S.park.scenery?.[idx] : null;
  const def = entry && sceneryOf(entry[0]);
  if (!def || (!def.shop && !isShellEligible(entry[0]))) return null;
  const serve = def.shop?.serve || def.kind;
  const isCommercial = ['drink', 'food', 'gift', 'toilet', 'atm'].includes(serve);
  const shopStat = shopStatOf(view.life?.crowd, S.park, idx) || { sales: 0, rev: 0, dirt: 0 };
  const cfg = SHOP_CONDIMENTS.resolve(S.park, def, entry[4], { dirt: shopStat.dirt });
  const pathOk = ridePathConnected.shop ? ridePathConnected.shop(S.park, entry[1], entry[2]) : true;
  const qCount = view.life?.crowd?.visitors?.filter((v) => ['buy', 'eat', 'toilet', 'balloon', 'atm'].includes(v.state) && (v.shopIdx === idx || (v.shopIdx === null && v.shopId === entry[0]))).length || 0;
  const sameCount = isCommercial ? (S.park.scenery || []).filter((e) => {
    const d = sceneryOf(e[0]);
    return d?.shop && (d.shop.serve || d.kind) === serve;
  }).length : 0;
  const setCfg = (patch) => {
    const res = setShopCondiments(S, { index: idx, ...patch });
    if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-shop-cfg' }); audio.sfx('error'); return; }
    audio.sfx('tap'); notify();
  };
  const connectNearestPath = () => {
    const tiles = connectedPathTiles(S.park);
    let gx = 0, gz = 14, bestD = Infinity;
    for (const [px, pz] of tiles) {
      const d = Math.hypot(entry[1] - px, entry[2] - pz);
      if (d < bestD) { bestD = d; gx = px; gz = pz; }
    }
    const dx = gx - entry[1], dz = gz - entry[2], dist = Math.hypot(dx, dz) || 1;
    const off = Math.ceil((def.r || 1.2) + 0.6);
    connectPathTo(Math.round(entry[1] + (dx / dist) * off), Math.round(entry[2] + (dz / dist) * off), def.name);
  };
  const syncSame = () => {
    const patch = { price: cfg.price, ice: cfg.ice, salt: cfg.salt, tier: cfg.tier, clean: cfg.clean };
    const res = setShopCondiments(S, { index: idx, ...patch, syncSameServe: true });
    if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-shop-cfg' }); audio.sfx('error'); return; }
    if (!res.synced) {
      for (const [oIdx, e] of (S.park.scenery || []).entries()) {
        if (oIdx === idx) continue;
        const oDef = sceneryOf(e[0]);
        if (oDef?.shop && (oDef.shop.serve || oDef.kind) === serve) setShopCondiments(S, { index: oIdx, ...patch });
      }
    }
    audio.sfx('coin');
    ui.toast(`🔄 已将当前定价与规格同步至全园 ${sameCount} 座同类设施！`, { kind: 'live-reward', dedupeKey: 'park-sync-same' });
    notify();
  };
  const connectShopBtn = !pathOk ? h('button', { type: 'button', class: 'btn sm bento-tile', 'data-shop-cfg': 'connect-path', onclick: connectNearestPath }, parkToolLabel('🛤️', '接步道')) : null;
  const cleanPct = Math.round(100 - (shopStat.dirt || 0)), pathTip = pathOk ? '🛤️已通' : '🛤️可接步道';
  const drinkNote = [
    cfg.ice === 2 ? '🧊加冰省本(常态易挑剔)' : '',
    cfg.tier > 0 ? '✨大杯提神稍后催厕' : '',
  ].filter(Boolean).join(' · ') || '💡加冰省本/大杯提神催厕';
  const foodNote = cfg.salt === 2 ? '🧂重盐触发饮品渴望' : '💡重盐可触发饮品渴望';
  const effectLine = ({
    drink: `🥤解渴100% · 🚻+${Math.round(cfg.toiletGain * 100)}% · 😊+${cfg.moodAdd} · ${drinkNote}`,
    food: `🍔饱腹100% · 🥤+${Math.round(cfg.thirstGain * 100)}% · ${foodNote}`,
    toilet: `🚻清空急迫 · 🧼清洁${cleanPct}% · 😊+${cfg.moodAdd} · ⚡×${cfg.clean === 2 ? '1.35' : '1.0'}`,
    atm: `🏧取款+120噗灵 · 手续费${cfg.price} · 😊+${cfg.moodAdd}`,
    rest: `🪑歇脚恢复体力与眩晕 · 😊+${cfg.moodAdd} · ${pathTip}`,
    clean: `🗑️10米内保持环园整洁 · ${pathTip}`,
  })[serve] || (entry[0] === 'sv_staffroom' ? `👷 员工休息室 · 10米内加速员工恢复 · ${pathTip}` : `🎈心情+${cfg.moodAdd} · 纪念品与便民服务`);
  const shopFp = ctrlFootprint(entry[0], entry[3] || 0);
  const shopGridPill = `[格${fmtCtrlGrid(entry[1])}, ${fmtCtrlGrid(entry[2])}] · ${shopFp.w}×${shopFp.d}格 · ${shopFp.facingLabel}`;
  const shellHost = Number.isInteger(idx) && isShellEligible(entry[0]) ? h('div') : null;
  if (shellHost) renderShellInspector?.(shellHost, idx, { onUpdated: notify });
  return h('div', { class: 'park-visitor park-facility-inspector bento-row-card', 'data-facility-shop': idx },
    h('div', { class: 'park-insp-head bento-stat-bar' },
      h('b', {}, `🏪 ${def.name}（#${idx + 1}）`),
      h('small', { class: 'park-sel-grid-meta' }, shopGridPill),
      target.onClose ? h('button', { type: 'button', class: 'park-insp-close bento-tile', 'aria-label': '关闭', onclick: target.onClose }, parkToolLabel('×', '关闭')) : null),
    isCommercial ? h('span', {}, `💰 售价 ${cfg.price}（合理 ${cfg.fairPrice}） · 😊意愿 ${cfg.willingness}% · 🚶排队 ${qCount}人`) : null,
    isCommercial ? h('div', { class: 'park-row bento-stat-bar' },
      h('span', { class: 'park-shop-ledger' }, `📊 接待 ${shopStat.sales} · 营收 ${shopStat.rev} · 毛利 +${cfg.unitProfit ?? cfg.price}/客 · ${pathOk ? '🛤️已通' : '🛤️可接步道'}`),
      connectShopBtn) : null,
    h('small', {}, effectLine),
    isCommercial ? h('div', { class: 'park-row bento-stat-bar' },
      serve === 'toilet' ? h('button', { class: 'btn alt sm bento-tile', 'data-shop-cfg': 'price-free', onclick: () => setCfg({ price: 0 }) }, '免费(0)') : null,
      serve === 'atm' ? h('button', { class: 'btn alt sm bento-tile', 'data-shop-cfg': 'price-free', onclick: () => setCfg({ price: 0 }) }, '免手续(0)') : null,
      h('button', { class: 'btn alt sm bento-tile', 'data-shop-cfg': 'price-down', 'aria-label': '降价 2 噗灵', onclick: () => setCfg({ price: Math.max(0, cfg.price - 2) }) }, parkToolLabel('−2', '降价')),
      h('button', { class: 'btn sm bento-tile', 'data-shop-cfg': 'price-fair', onclick: () => setCfg({ price: cfg.fairPrice }) }, `合理 ${cfg.fairPrice}`),
      h('button', { class: 'btn alt sm bento-tile', 'data-shop-cfg': 'price-up', 'aria-label': '涨价 2 噗灵', onclick: () => setCfg({ price: Math.min(120, cfg.price + 2) }) }, parkToolLabel('+2', '涨价')),
      serve === 'toilet' ? h('button', { class: 'btn sm bento-tile', 'data-shop-cfg': 'clean-now', onclick: () => {
        const st = ensureShopStat(view.life?.crowd, S.park, idx);
        if (st) st.dirt = 0;
        audio.sfx('buy'); ui.toast('✨ 已将贝壳洗手间打扫得焕然一新！'); notify();
      } }, parkToolLabel('🧹', '打扫')) : null) : null,
    h('div', { class: 'park-row bento-stat-bar' },
      isCommercial && serve === 'drink' ? h('select', { 'data-shop-cfg': 'ice', 'aria-label': '饮品冰度', onchange: (e) => setCfg({ ice: +e.target.value }) },
        SHOP_CONDIMENTS.ice.map((ic) => h('option', { value: ic.level, selected: cfg.ice === ic.level ? '' : null }, `冰度：${ic.name}`))) : null,
      isCommercial && serve === 'food' ? h('select', { 'data-shop-cfg': 'salt', 'aria-label': '餐饮盐度', onchange: (e) => setCfg({ salt: +e.target.value }) },
        SHOP_CONDIMENTS.salt.map((st) => h('option', { value: st.level, selected: cfg.salt === st.level ? '' : null }, `调味：${st.name}`))) : null,
      isCommercial && serve === 'toilet' ? h('select', { 'data-shop-cfg': 'clean', 'aria-label': '卫生保洁档位', onchange: (e) => setCfg({ clean: +e.target.value }) },
        SHOP_CONDIMENTS.cleanTier.map((cl) => h('option', { value: cl.level, selected: cfg.clean === cl.level ? '' : null }, cl.name))) : null,
      isCommercial && serve !== 'toilet' && serve !== 'atm' ? h('select', { 'data-shop-cfg': 'tier', 'aria-label': '份量与规格', onchange: (e) => setCfg({ tier: +e.target.value }) },
        SHOP_CONDIMENTS.portionTier.map((pt) => h('option', { value: pt.level, selected: cfg.tier === pt.level ? '' : null },
          serve === 'drink' ? `杯型：${pt.drinkName}` : serve === 'food' ? `份量：${pt.foodName}` : `规格：${pt.serviceName}`))) : null,
      !isCommercial ? connectShopBtn : null,
      isCommercial && sameCount >= 2 ? h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-shop-cfg': 'sync-same', onclick: syncSame }, `同步(${sameCount})`) : null,
      !view.editor ? h('button', { class: 'btn alt sm bento-tile', onclick: () => { target.onClose?.(); view.openEditor('scenery'); view.editor?.select?.(idx); } }, '建造调整') : null),
    shellHost,
    target.extraActions?.length ? h('div', { class: 'park-row bento-stat-bar' }, ...target.extraActions) : null);
}

// 单选设施或店铺（饮料店/饭店/厕所/纪念品店/ATM）的《游乐园之星》式独立参数设置面板
visitorCard.facility = function facilityInspectorCard(target, view, onChange = null) {
  const notify = () => {
    save();
    view.rebuildScenery?.();
    view.refreshHub?.();
    onChange?.();
  };
  const connectPathTo = (tx, tz, label) => {
    const pts = ridePathConnected.autoConnectPoints ? ridePathConnected.autoConnectPoints(S.park, tx, tz) : [];
    let added = 0;
    for (const [px, pz, dir = 0] of pts) {
      if (placePath(S, px, pz, 'path_brick', dir).ok) added++;
    }
    audio.sfx('place');
    ui.toast(added ? `🛤️ 已为「${label}」自动铺设 ${added} 格引导步道！` : `🛤️「${label}」已连通主干游园步道`, { dedupeKey: 'park-autoconnect' });
    notify();
  };
  if (target?.kind === 'ride') return rideInspectorCard(target, view, notify, connectPathTo);
  return shopInspectorCard(target, view, notify, connectPathTo);
};
