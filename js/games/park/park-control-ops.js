// 乐园总控台运营扩展面板：贷款专柜、调味营销、员工名册与分岛排班、休息室插件与治安、生涯三阶奖杯、拍立得/巡游及夜间大秀编排板。
import { audio } from '../../core/audio.js';
import { S, save } from '../../core/state.js';
import { h } from '../../core/util.js';
import { ui } from '../../ui/ui.js';
import {
  PARK_RIDE_IDS, parkStar, STAFF_ROLES, STAFFROOM_ADDONS, WORK_ROSTERS, SHOW_FX_NODES, CAREER_TIERS,
  PARK_LOANS, SHOP_CONDIMENTS, PARK_COMPANIONS, companionOf, setParkCompanion, dispatchKitchenSupply,
  setShopCondiments, evaluateChallenges, claimChallenge, startMarketingCampaign,
  triggerDroneShow, dispatchMascot, takeParkLoan, repayParkLoan,
  hireOrTrainStaff, hireStaffMember, trainStaffMember, fireStaffMember, assignStaffRoster,
  setStaffroomAddon, staffroomAddonAt, showCost, securitySafetyScore, evaluateCareerTiers, claimCareerTier,
} from '../../shared/seaside-park.js';
import { parkLoanQuote } from '../../shared/park-economy.js';
import { weatherOf, sceneryOf } from '../../shared/park-scenery.js';
import { SHOW_MUSIC, FIREWORKS, SHOW_LIGHTS, SHOW_SECTIONS, SECTION_SECS, showNotice, showWindow, showVariety, showReward, validShow } from '../../shared/park-crowd.js';

const STAFF_STATE_LABELS = {
  work: '🟢 在岗', working: '🟢 在岗', patrol: '🟢 在岗',
  seek_rest: '🚶 前往休息', rest_walk: '🚶 前往休息', to_rest: '🚶 前往休息', resting_walk: '🚶 前往休息',
  rest: '☕ 休息室回血', resting: '☕ 休息室回血', recover: '☕ 休息室回血',
  strike: '⚠️ 无室罢工', no_room: '⚠️ 无室罢工', exhausted: '⚠️ 无室罢工',
  resigned: '🚪 已离职',
};
const toList = (v) => (Array.isArray(v) ? v : Object.values(v || {}));

export function bankLoanBar({ net, onUpdate }) {
  const loans = toList(PARK_LOANS);
  const noDebt = (net.loanBalance || 0) <= 0;
  const source = S;
  const current = button => source === S && button.isConnected && !button.closest('.veil.out');
  const doLoan = async (ln, button) => {
    if (!current(button)) return;
    const offer = parkLoanQuote(S.park, ln.id);
    if (!offer.ok) return ui.toast(offer.message, { dedupeKey: 'park-loan' });
    const yes = await ui.confirm('申请「' + offer.name + '」？',
      '本次借入 ' + offer.principal + ' 噗灵。借后总欠款 ' + offer.loanBalance + '，游戏内每天利息 ' +
      offer.dailyCost + ' 噗灵。归还本金后利息会减少，全部还清后停止计息。',
      '借入 ' + offer.principal, { focusCancel: true });
    if (!yes || !current(button)) return;
    if (JSON.stringify(parkLoanQuote(S.park, ln.id)) !== JSON.stringify(offer)) {
      ui.toast('当前欠款或授信已变，没有借款。请核对后再试。');
      onUpdate();
      return;
    }
    const res = takeParkLoan(S, ln.id);
    if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-loan' }); audio.sfx('error'); return; }
    save(); audio.sfx('coin'); ui.refreshAll?.();
    ui.toast(`🏦 已放款「${res.name || ln.name}」+${res.principal} 噗灵`, { kind: 'live-reward', dedupeKey: 'park-loan' });
    onUpdate();
  };
  const doRepay = (amount, button) => {
    if (!current(button) || noDebt) return;
    const res = repayParkLoan(S, amount);
    if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-repay' }); audio.sfx('error'); return; }
    save(); audio.sfx('coin'); ui.refreshAll?.();
    ui.toast(`🏦 已偿还贷款 ${res.paid} 噗灵（剩余负债 ${res.loanBalance}）`, { kind: 'live-reward', dedupeKey: 'park-repay' });
    onUpdate();
  };
  const loanBtn = (ln) => {
    const quote = parkLoanQuote(S.park, ln.id);
    return h('button', {
      type: 'button', class: 'btn alt sm bento-tile', 'data-park-loan': ln.id,
      'aria-disabled': quote.ok ? null : 'true', title: quote.ok ? ln.desc || ln.name : quote.message,
      onclick: e => doLoan(ln, e.currentTarget),
    }, `${ln.name} +${ln.principal}（${Math.round((ln.dailyRate || 0) * 100)}%）`);
  };
  return h('div', { class: 'park-supply-hero park-loan-bar bento-row-card' },
    h('div', { class: 'park-loan-head bento-stat-bar' },
      h('span', { class: 'park-supply-badge bento-tile' }, '🏦 星梦海湾建设银行 · 低息周转授信'),
      h('span', { class: 'fine' }, `授信 ${net.loanBalance || 0} / ${net.maxLoanLimit || 0} 噗灵`)),
    h('div', { class: 'park-row bento-stat-bar' },
      ...loans.map(loanBtn),
      h('button', { type: 'button', class: 'btn sm bento-tile', 'data-park-repay': '300', 'aria-disabled': noDebt ? 'true' : null, onclick: e => doRepay(300, e.currentTarget) }, '还款 ' + Math.min(300, net.loanBalance || 300)),
      h('button', { type: 'button', class: 'btn sm bento-tile', 'data-park-repay': 'all', 'aria-disabled': noDebt ? 'true' : null, onclick: e => doRepay('all', e.currentTarget) }, (net.loanBalance || 0) > S.coins ? '用余额还款' : '结清贷款')));
}

export function renderCondimentsSection({ park, cond, vista, avgHunger, avgThirst, avgToilet, showSec, view, render }) {
  const onCond = (patch) => { setShopCondiments(S, patch); save(); audio.sfx('tap'); render(); };
  const campBtn = (c) => {
    const on = park.ops?.campaign === c.id;
    return h('button', {
      type: 'button', class: 'btn sm bento-tile' + (on ? '' : ' alt'), 'data-park-campaign': c.id,
      onclick: () => {
        const res = startMarketingCampaign(S, c.id);
        if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-campaign' }); audio.sfx('error'); return; }
        save(); view.life.rebuildLinks?.(); audio.sfx('fanfare');
        ui.toast(`📣 已发起「${c.name}」（客流 ×${c.spawnMult} · 声望 +${c.prestigeBonus}）！`, { kind: 'live-reward', dedupeKey: 'park-campaign' });
        render();
      },
    }, on ? `✨ ${c.name}（进行中）` : `${c.name}（${c.cost}噗灵）`);
  };
  return h('section', { class: 'park-sec bento-row-card' + showSec('shops') },
    h('h3', {}, '🍔 小卖部调味微操（加盐促饮 · 加冰促厕）'),
    h('p', { class: 'fine' }, `当前游客平均需求：🍔饥饿 ${avgHunger}% · 🥤口渴 ${avgThirst}% · 🚻如厕 ${avgToilet}%`),
    h('div', { class: 'park-row bento-stat-bar' },
      h('select', { 'data-condiment': 'salt', 'aria-label': '美食加盐度', onchange: (e) => onCond({ salt: +e.target.value }) },
        SHOP_CONDIMENTS.salt.map((s) => h('option', { value: s.level, selected: cond.salt === s.level ? '' : null }, `美食：${s.name}`))),
      h('select', { 'data-condiment': 'ice', 'aria-label': '饮品加冰量', onchange: (e) => onCond({ ice: +e.target.value }) },
        SHOP_CONDIMENTS.ice.map((s) => h('option', { value: s.level, selected: cond.ice === s.level ? '' : null }, `饮品：${s.name}`))),
      h('select', { 'data-condiment': 'priceTier', 'aria-label': '商铺定价策略', onchange: (e) => onCond({ priceTier: +e.target.value }) },
        SHOP_CONDIMENTS.priceTier.map((s) => h('option', { value: s.level, selected: cond.priceTier === s.level ? '' : null }, `定价：${s.name}`)))),
    h('div', { class: 'park-row bento-stat-bar' },
      h('span', { class: 'fine' }, `📣 园区营销战役与 ${vista.label}（评分 ${vista.score}）`),
      ...toList(SHOP_CONDIMENTS.MARKETING_CAMPAIGNS).map(campBtn)));
}

function buildSecurityStrip(park, crowd) {
  const safety = securitySafetyScore ? securitySafetyScore(park, crowd) : 100;
  const cctvCount = (park.scenery || []).filter((e) => e?.[0] === 'sv_cctv' || e?.[0]?.includes?.('cctv') || sceneryOf(e?.[0])?.security).length;
  const threats = (crowd?.threats || []).filter((t) => t.active !== false).length;
  const caught = crowd?.securityStats?.arrests || 0;
  const dmgProps = Object.keys(park.ops?.damagedScenery || {}).length;
  const damaged = dmgProps + PARK_RIDE_IDS.filter((id) => (park.ops?.wear?.[id] || 0) >= 40).length;
  return h('div', { class: 'park-security-strip bento-stat-bar' },
    h('span', { class: 'park-mini-stat bento-tile' }, `🛡️ 治安安全分 ${safety}`),
    h('span', { class: 'park-mini-stat bento-tile' }, `📹 监控 CCTV ${cctvCount} 座`),
    h('span', { class: 'park-mini-stat bento-tile' }, `🚨 活跃隐患 ${threats} · 已拦截 ${caught}`),
    h('span', { class: 'park-mini-stat bento-tile' }, `🔧 待修设施/景物 ${damaged} 处`));
}

function buildStaffroomBar(park, view, render) {
  const rooms = (park.scenery || []).map((e, idx) => ({ e, idx })).filter(({ e }) => e[0] === 'sv_staffroom');
  const addons = toList(STAFFROOM_ADDONS);
  if (!rooms.length) {
    return h('div', { class: 'park-addon-bar bento-row-card' },
      h('span', { class: 'fine' }, '⚠️ 园内未建员工休息室（sv_staffroom），疲劳员工将无法回血并触发罢工告警，请前往建造面板添置。'));
  }
  const addonBtn = (idx, cur, a) => h('button', {
    type: 'button', class: 'btn sm bento-tile' + (cur === a.id ? '' : ' alt'), 'data-staffroom-addon': a.id,
    onclick: () => {
      const res = setStaffroomAddon(S, idx, a.id);
      if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-addon' }); audio.sfx('error'); return; }
      save(); audio.sfx('equip'); view.rebuildScenery?.();
      ui.toast(`休息室 #${idx + 1} 已切换插件「${a.name || a.id}」`, { kind: 'live-reward', dedupeKey: 'park-addon' });
      render();
    },
  }, `${a.icon || '🧩'} ${a.name || a.id}` + (a.cost ? `（${a.cost}）` : ''));
  return h('div', { class: 'park-addon-bar bento-row-card' },
    ...rooms.map(({ idx }) => {
      const raw = staffroomAddonAt(park, idx);
      const cur = typeof raw === 'string' ? raw : (raw?.id || 'none');
      return h('div', { class: 'park-row bento-stat-bar' },
        h('span', { class: 'fine' }, `🏠 休息室 #${idx + 1} 插件：`),
        ...addons.map((a) => addonBtn(idx, cur, a)));
    }));
}

export function renderStaffRosterSection({ park, crowd, staffMap, meter, showSec, view, render }) {
  const rosterOpts = toList(WORK_ROSTERS);
  const liveRaw = Array.isArray(crowd?.staffRuntime) ? crowd.staffRuntime : [];
  const members = park.ops?.staffList?.length ? park.ops.staffList : liveRaw;
  const hasRoom = (park.scenery || []).some((e) => e[0] === 'sv_staffroom');
  const roleCard = (role) => {
    const lv = staffMap[role.id] || 0, maxLv = role.maxLevel || 5, max = lv >= maxLv;
    const cost = lv === 0 ? role.hireCost : role.trainCost * lv;
    const wage = (lv || 1) * (role.dailyWage || 12);
    return h('div', { class: 'park-card bento-row-card', 'data-staff': role.id },
      h('div', { class: 'park-card-text' },
        h('b', {}, `${role.icon} ${role.name} ` + (lv ? '★'.repeat(lv) : '（未雇佣）')),
        meter((lv / maxLv) * 100, lv ? 'gold' : 'ocean'),
        h('small', {}, `${role.desc}（日薪 ${wage} 噗灵/日）`)),
      h('div', { class: 'park-row bento-stat-bar' },
        h('button', {
          type: 'button', class: 'btn sm bento-tile' + (max ? ' alt' : ''), 'data-staff-btn': role.id,
          'aria-disabled': max ? 'true' : null,
          onclick: () => {
            const res = hireOrTrainStaff(S, role.id);
            if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-staff' }); audio.sfx('error'); return; }
            save(); audio.sfx('buy');
            ui.toast(`${res.level === 1 ? '已雇佣' : '已培训'}「${res.name}」至 ★${res.level}！`, { kind: 'live-reward' });
            render();
          },
        }, max ? '已满级 ★5' : lv === 0 ? `雇佣（${cost}）` : `培训 ★${lv + 1}（${cost}）`),
        h('button', {
          type: 'button', class: 'btn alt sm bento-tile', 'data-staff-hire': role.id,
          onclick: () => {
            const res = hireStaffMember(S, role.id);
            if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-staff-hire' }); audio.sfx('error'); return; }
            save(); audio.sfx('buy');
            ui.toast(`已增聘「${role.name}」进入名册！`, { kind: 'live-reward' });
            render();
          },
        }, `➕ 增聘（${role.hireCost}）`)));
  };
  const source = S;
  const memberKey = uid => {
    const member = S.park.ops?.staffList?.find(m => m.uid === uid);
    return member && JSON.stringify([member.uid, member.role, member.name, member.lv, member.rosterId, member.state === 'resigned']);
  };
  const dismiss = async (button, uid, name, level) => {
    const key = memberKey(uid);
    if (!key || source !== S || !button.isConnected) return;
    const yes = await ui.confirm('解雇「' + name + '」？',
      '这名 ' + level + ' 星员工将离开名册，培训进度不会保留。如果只是想调整岗位时间，可以更换班次。',
      '确认解雇', { focusCancel: true });
    if (!yes || source !== S || !button.isConnected || button.closest('.veil.out')) return;
    if (memberKey(uid) !== key) {
      ui.toast('员工资料已变化，没有解雇。请重新查看名册。');
      render();
      return;
    }
    const res = fireStaffMember(S, uid);
    if (!res.ok) return ui.toast(res.message, { dedupeKey: 'park-fire-m' });
    save(); audio.sfx('tap'); render();
  };
  const memberCard = (m) => {
    const uid = m.uid ?? m.id;
    const live = liveRaw.find((x) => (x?.uid ?? x?.id) === uid) || {};
    const role = STAFF_ROLES.find((r) => r.id === (live.role || m.role || m.roleId)) || { icon: '👤', name: '员工', maxLevel: 5, trainCost: 120 };
    const lv = live.lv ?? m.lv ?? m.level ?? 1, maxLv = role.maxLevel || 5, max = lv >= maxLv;
    const energy = Math.max(0, Math.min(100, Math.round(live.energy ?? live.stamina ?? m.energy ?? 100)));
    const stKey = live.state ?? m.state ?? m.status ?? (energy <= 10 && !hasRoom ? 'strike' : 'working');
    const stTxt = STAFF_STATE_LABELS[stKey] || (energy <= 10 ? '⚠️ 无室罢工' : '🟢 在岗');
    const curRoster = live.rosterId || m.rosterId || m.roster || 'all';
    return h('div', { class: 'park-staff-card bento-row-card', 'data-staff-member': uid },
      h('div', { class: 'park-card-text' },
        h('b', {}, `${role.icon} ${m.name || role.name} · ★${lv} · ${stTxt}`),
        meter(energy, energy >= 45 ? 'mint' : 'gold'),
        h('small', {}, `体力 ${energy}%`)),
      h('div', { class: 'park-row bento-stat-bar' },
        h('select', {
          class: 'park-roster-select', 'data-staff-roster': uid, 'aria-label': '工作排班分区',
          onchange: (e) => {
            const res = assignStaffRoster(S, uid, e.target.value);
            if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-roster' }); audio.sfx('error'); return; }
            save(); audio.sfx('tap'); render();
          },
        }, rosterOpts.map((r) => h('option', { value: r.id, selected: curRoster === r.id ? '' : null }, r.name || r.label || r.id))),
        h('button', {
          type: 'button', class: 'btn sm bento-tile' + (max ? ' alt' : ''), 'data-staff-train': uid,
          'aria-disabled': max ? 'true' : null,
          onclick: () => {
            const res = trainStaffMember(S, uid);
            if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-train-m' }); audio.sfx('error'); return; }
            save(); audio.sfx('buy'); render();
          },
        }, max ? '满星' : `培训(${Math.round((role.trainCost || 120) * lv)})`),
        h('button', {
          type: 'button', class: 'btn alt sm bento-tile', 'data-staff-fire': uid,
          onclick: e => dismiss(e.currentTarget, uid, m.name || role.name, lv),
        }, '解雇')));
  };
  return h('section', { class: 'park-sec span-all bento-row-card' + showSec('shops') },
    h('h3', {}, '👷 乐园员工名册 · Work Roster 分岛排班 · 休息室与园内治安'),
    buildSecurityStrip(park, crowd),
    buildStaffroomBar(park, view, render),
    h('div', { class: 'park-list' }, STAFF_ROLES.map(roleCard)),
    members.length ? h('div', { class: 'park-staff-roster' }, members.map(memberCard))
      : h('p', { class: 'fine' }, '雇佣或增聘员工后，可在此逐一查看体力状态与分配岛域排班区（Work Roster）。'));
}

export function renderChallengesCareerSection({
  park, crowd, net, avgMood, links, activeLinks, blueprintHost, meter, showSec, view, render,
}) {
  const challenges = evaluateChallenges(park, view.samples);
  const safety = securitySafetyScore ? securitySafetyScore(park, crowd) : 100;
  const tiersRaw = evaluateCareerTiers?.(park, view.samples, crowd);
  const tiers = Array.isArray(tiersRaw) && tiersRaw.length ? tiersRaw : toList(CAREER_TIERS);
  const chCard = (ch) => {
    const canClaim = ch.done && !ch.claimed;
    return h('div', { class: 'park-card bento-row-card' + (canClaim ? ' claimable' : ''), 'data-challenge': ch.id },
      h('div', { class: 'park-card-text' },
        h('b', {}, `${ch.icon} ${ch.name} ` + (ch.claimed ? '（已领奖）' : ch.done ? '（🟢 可领奖）' : '')),
        h('span', {}, `奖励：+${ch.coins} 噗灵 · +${ch.tickets} 张奖券 · 进度：${ch.progress}`),
        h('small', {}, ch.desc)),
      h('button', {
        class: 'btn sm bento-tile' + (canClaim ? '' : ' alt'), 'data-challenge-claim': ch.id,
        'aria-disabled': canClaim ? null : 'true',
        onclick: () => {
          const res = claimChallenge(S, ch.id, view.samples);
          if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-challenge' }); audio.sfx('error'); return; }
          save(); audio.sfx('fanfare');
          ui.toast(`🎉 达成里程碑「${res.name}」！获得 ${res.coins} 噗灵 + ${res.tickets} 张欢庆奖券`, { kind: 'live-reward', life: 4200 });
          view.refreshHub(); ui.refreshAll?.(); render();
        },
      }, ch.claimed ? '已领取' : ch.done ? '领奖励' : '进行中'));
  };
  const tierCard = (t) => {
    const done = Boolean(t.done ?? t.eligible ?? t.met ?? t.ready);
    const claimed = Boolean(t.claimed || park.ops?.careerClaims?.includes?.(t.id) || park.ops?.career?.includes?.(t.id));
    const canClaim = done && !claimed;
    const progressTxt = t.progress || `净利 ${(net.netProfit || 0) >= 0 ? '+' : ''}${net.netProfit || 0} · 满意 ${avgMood || 0}% · 安全 ${safety}`;
    return h('div', { class: 'park-card bento-row-card' + (canClaim ? ' claimable' : ''), 'data-career-tier': t.id },
      h('div', { class: 'park-card-text' },
        h('b', {}, `${t.icon || '🏅'} ${t.name}` + (claimed ? '（已授勋）' : canClaim ? '（🟢 可领奖）' : '')),
        h('span', {}, `奖励：+${t.coins || 0} 噗灵 · +${t.tickets || 0} 奖券 · ${progressTxt}`),
        h('small', {}, t.desc || '')),
      h('button', {
        type: 'button', class: 'btn sm bento-tile' + (canClaim ? '' : ' alt'), 'data-career-claim': t.id,
        'aria-disabled': canClaim ? null : 'true',
        onclick: () => {
          const res = claimCareerTier(S, t.id, view.samples, crowd);
          if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-career' }); audio.sfx('error'); return; }
          save(); audio.sfx('fanfare');
          ui.toast(`🏅 解锁海湾生涯奖杯「${res.name || t.name}」！`, { kind: 'live-reward', life: 4200 });
          view.refreshHub?.(); ui.refreshAll?.(); render();
        },
      }, claimed ? '已授勋' : canClaim ? '领奖杯' : '冲击中'));
  };
  return [
    h('section', { class: 'park-sec span-all bento-row-card' + showSec('links') },
      h('h3', {}, '🏆 乐园星光经营挑战与里程碑'),
      h('div', { class: 'park-list' }, challenges.map(chCard)),
      h('h3', { class: 'park-subhead' }, '🏅 海湾生涯目标阶梯（铜牌 / 银牌 / 金牌）'),
      h('div', { class: 'park-career-grid' }, tiers.map(tierCard))),
    h('section', { class: 'park-sec span-all bento-row-card' + showSec('links') },
      h('h3', {}, `✨ 黄金动线连携与小镇冷链（已点亮 ${activeLinks}/${links.length} 组）`),
      h('div', { class: 'park-ops-bar park-supply-hero bento-stat-bar' },
        h('span', { class: 'park-supply-badge bento-tile' }, `🍮 甜品冷链库存：${park.ops?.kitchenSupply || 0} 份`),
        h('button', { class: 'btn sm bento-tile', 'data-control': 'kitchen-supply', onclick: () => {
          const res = dispatchKitchenSupply(S);
          if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-kitchen' }); audio.sfx('error'); return; }
          save(); audio.sfx('fanfare'); view.rebuildScenery();
          ui.toast(`🍮 ${res.message}`, { kind: 'live-reward', life: 4200 });
          view.refreshHub(); ui.refreshAll?.(); render();
        } }, '🍮 派发甜品冷链专列（厨房料理/120噗灵）'),
        h('select', { 'data-control': 'companion', 'aria-label': '邀请小镇常住居民同乘游园', onchange: (e) => {
          const res = setParkCompanion(S, e.target.value);
          save(); audio.sfx('tap'); view.syncCompanion?.();
          if (res.companion) ui.toast(`${res.companion.icon} 已邀请「${res.companion.name}」同乘游园：“${res.companion.line}”`, { kind: 'live-reward' });
          render();
        } },
          h('option', { value: '', selected: !park.ops?.companion ? '' : null }, '👫 邀请居民同乘：未邀请'),
          PARK_COMPANIONS.map((c) => h('option', { value: c.id, selected: park.ops?.companion === c.id ? '' : null }, `👫 同乘：${c.icon} ${c.name}（${c.title}）`)))),
      h('ul', { class: 'park-links' }, links.map((x) => h('li', { 'data-link': x.id + ':' + x.ride, class: 'bento-row-card' + (x.active ? ' on' : '') },
        h('b', {}, (x.active ? '✨ ' : '') + `${x.name} · ${view.rideName(x.ride)}`),
        meter(x.want ? (x.have / x.want) * 100 : 0, x.active ? 'gold' : 'ocean'),
        h('small', {}, x.active ? `已激活（${x.have}/${x.want}）：${x.effect}` : `进度 ${x.have}/${x.want} · ${x.effect}`))))),
    h('section', { class: 'park-sec span-all bento-row-card' + showSec('links') },
      h('h3', {}, '🧩 模块化蓝图与建筑拼搭'),
      blueprintHost),
  ];
}

export function syncShowSection(wrap, life) {
  const day = S.gday || 0, time = S.clock, status = wrap.querySelector('[data-park-show-notice]');
  if (!status) return;
  const message = showNotice(S.park, time, day, life.postponedDay);
  if (status.textContent !== message) status.textContent = message;
  const live = wrap.querySelector('[data-control=show-live]');
  live.hidden = showWindow(S.park, time, day) !== 'ready';
  const label = life.postponedDay === day ? '重新开演' : '现在开演';
  if (live.textContent !== label) live.textContent = label;
}

function calmShowButton(life) {
  const title = () => '柔光观赏 · ' + (life.calmShow ? '开' : '关');
  return h('button', { class: 'btn alt sm bento-tile', 'data-control': 'show-calm', 'aria-pressed': String(life.calmShow),
    onclick: ({ currentTarget }) => {
      life.setCalmShow(!life.calmShow);
      currentTarget.setAttribute('aria-pressed', String(life.calmShow));
      currentTarget.textContent = title();
    } }, title());
}

export function renderShowSections({ park, crowd, curZone, curWeather, star, selRide, showSec, view, onClose, render }) {
  const photos = park.ops?.photos || [];
  const mascotBtn = (m) => {
    const on = (S.activeMascot?.id || park.activeMascot?.id) === m.id;
    return h('button', {
      type: 'button', class: 'btn sm bento-tile' + (on ? '' : ' alt'), 'data-park-mascot': m.id,
      onclick: () => {
        const res = dispatchMascot(S, m.id, curZone.id);
        if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-mascot' }); audio.sfx('error'); return; }
        save(); audio.sfx('meow');
        ui.toast(`${m.name}已派驻「${curZone.name}」（焦躁率 -${Math.round(m.queuePatienceBoost * 100)}% · 大喵合影纪念照 +${res.photoRevenue} 噗灵）！`, { kind: 'live-reward', dedupeKey: 'park-mascot' });
        render();
      },
    }, on ? `✨ ${m.name}（巡游中）` : `${m.name}（薪资${m.wage}）`);
  };
  const droneBtn = (ds) => {
    const on = (S.activeDroneShow?.id || park.activeDroneShow?.id) === ds.id;
    return h('button', {
      type: 'button', class: 'btn sm bento-tile' + (on ? '' : ' alt'), 'data-park-drone-show': ds.id,
      onclick: () => {
        const res = triggerDroneShow(S, ds.id);
        if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-drone-show' }); audio.sfx('error'); return; }
        save(); audio.sfx('fanfare');
        ui.toast(`🌌 已开启「${ds.name}」（声望 +${res.prestigeGain} · 心情 +${res.happinessGain} · 纪念品与票务 ×${ds.ticketSurgeMult}）！`, { kind: 'live-reward', dedupeKey: 'park-drone-show' });
        render();
      },
    }, on ? `✨ ${ds.name}（展演中）` : `${ds.name}（${ds.cost}噗灵）`);
  };
  return [
    h('section', { class: 'park-sec span-all bento-row-card' + showSec('show') },
      h('h3', {}, '📸 星梦游园拍立得纪念相册'),
      h('div', { class: 'park-ops-bar park-supply-hero bento-stat-bar' },
        h('span', { class: 'park-supply-badge bento-tile' }, `📷 已收录 ${photos.length}/8 张海湾游园纪念照`),
        h('button', { class: 'btn sm bento-tile', 'data-control': 'snap-photo', onclick: () => {
          const comp = companionOf(park.ops?.companion);
          const title = comp ? `${comp.name}与暖暖的海湾游园留影` : `${curWeather.name}下的星梦海湾`;
          const res = view.flashPhoto(title, `${curZone.name} · 满意度 ${Math.round(park.rep.mood)}% · ★${star} 星乐园`, selRide);
          audio.sfx('shutter');
          ui.toast(`📸 已拍下「${title}」收入游园纪念册` + (res.bonusTickets ? `（首次取景 +${res.bonusTickets} 张奖券）` : ''), { kind: 'live-reward' });
          view.refreshHub(); render();
        } }, '📸 抓拍海湾纪念照（首拍 +5 券）')),
      photos.length ? h('div', { class: 'park-kpi' }, photos.map((p, idx) => {
        const w = weatherOf(p.weather), c = companionOf(p.companion);
        return h('div', { class: 'park-kpi-card bento-row-card', 'data-photo-idx': idx },
          h('small', {}, `${w.icon} ${view.rideName(p.ride)}` + (c ? ` · ${c.icon}${c.name}` : '')),
          h('b', {}, `📸 ${p.title}`), h('small', {}, p.sub));
      })) : h('p', { class: 'fine' }, '去坐摩天轮/过山车/漂流抓拍，或点击上方「抓拍海湾纪念照」留念。')),
    h('section', { class: 'park-sec bento-row-card' + showSec('show') },
      h('h3', {}, '🐾 大喵团长与吉祥物迎宾巡游'),
      h('p', { class: 'fine' }, '大喵沿中央广场摇摆巡游，派驻主题吉祥物可恢复游客排队耐心并获纪念合影营收。'),
      h('div', { class: 'park-row bento-stat-bar' },
        h('button', { class: 'btn sm bento-tile' + (park.parade ? '' : ' alt'), 'data-control': 'parade', 'aria-pressed': park.parade ? 'true' : 'false', onclick: () => {
          if (!S.park.parade && parkStar(S.park) < 3) { ui.toast('乐园到 ★3 才能请大喵当团长', { dedupeKey: 'park-lock' }); audio.sfx('error'); return; }
          S.park.parade = !S.park.parade; save(); audio.sfx(S.park.parade ? 'meow' : 'click'); render();
        } }, park.parade ? '巡游中（再点收工）' : star < 3 ? '乐园 ★3 开放' : '请大喵出来巡游'),
        ...toList(SHOP_CONDIMENTS.MASCOT_ENTERTAINERS).map(mascotBtn))),
    h('section', { class: 'park-sec park-sec-night bento-row-card' + showSec('show') },
      h('h3', {}, '🎆 20:00 夜间大秀 · 🌌 星河无人机编队'),
      h('p', { class: 'fine', 'data-park-show-notice': '' }),
      h('p', { class: 'fine' }, `南端观景岬 · 自动切换观赏镜头。正式场结束扣耗材 ${showCost(park.show)} 噗灵，预计 +${showReward(park.show, crowd.visitors.length)} 券。预演免费不发奖。柔光观赏关闭烟花、闪灯和水幕。`),
      h('div', { class: 'park-row bento-stat-bar' },
        h('button', { class: 'btn sm bento-tile', 'data-control': 'show-live', onclick: ({ currentTarget }) => {
          if (!currentTarget.isConnected || currentTarget.closest('.veil.out') || view.dead || view.life.show) return;
          if (showWindow(S.park, S.clock, S.gday || 0) !== 'ready') { render(); return; }
          onClose();
          view.life.startShow(false);
        } }),
        calmShowButton(view.life),
        h('button', { class: 'btn alt sm bento-tile', 'data-control': 'show-edit', onclick: () => { onClose(); openShowEditor(view); } }, '编排板'),
        h('button', { class: 'btn sm bento-tile', 'data-control': 'show-preview', onclick: () => { onClose(); view.life.startShow(true); } }, '现在预演'),
        ...toList(SHOP_CONDIMENTS.DRONE_SHOWS).map(droneBtn))),
  ];
}

// 编排板：Display Sequencer（曲目 + 4 小节烟花/灯光水幕/特技节点）与正式演出耗材预算。
export function openShowEditor(view) {
  const park = S.park, wrap = h('div', { class: 'park-show' });
  const rawFx = toList(SHOW_FX_NODES);
  const fxList = rawFx.some((o) => o.id === 'none') ? rawFx : [{ id: 'none', name: '无特技节点' }, ...rawFx];
  const sel = (label, value, options, onchange, key) => h('label', {}, label,
    h('select', { 'data-show': key, onchange: (e) => onchange(e.target.value) },
      options.map((o) => h('option', { value: o.id, selected: o.id === value ? '' : null }, o.name))));
  const set = (fn) => { const next = JSON.parse(JSON.stringify(park.show)); fn(next); if (!validShow(next)) return; park.show = next; save(); render(); };
  const fwName = (id) => FIREWORKS.find((f) => f.id === id)?.name || id;
  const ltName = (id) => SHOW_LIGHTS.find((l) => l.id === id)?.name || id;
  const fxName = (id) => fxList.find((f) => f.id === id)?.name || id;
  const render = () => {
    const budget = showCost(park.show);
    wrap.replaceChildren(
      h('h2', {}, '夜间大秀编排板（Display Sequencer）'),
      h('p', { class: 'fine' }, `用到 ${showVariety(park.show)} 种烟花与灯光 · 正式演出耗材预算 ${budget} 噗灵（预演免费，20:00 至 23:00 可开演。正式场放完才扣费，散场后有 120 秒消费热潮，最多 30 张奖券）。`),
      sel('曲目', park.show.music, SHOW_MUSIC, (v) => set((s) => { s.music = v; }), 'music'),
      h('div', { class: 'park-show-timeline bento-stat-bar' }, SHOW_SECTIONS.map((name, i) => {
        const b = park.show.beats[i];
        return h('div', { class: 'park-show-step bento-tile' },
          h('small', {}, `${i * SECTION_SECS}s`), h('b', {}, name),
          h('span', {}, `🎆 ${fwName(b.fw)} · 💡 ${ltName(b.light)}` + (b.fx ? ` · ✨ ${fxName(b.fx)}` : '')));
      })),
      h('div', { class: 'park-show-grid' }, SHOW_SECTIONS.map((name, i) => h('div', { class: 'park-show-beat bento-row-card' }, h('b', {}, name),
        sel('烟花', park.show.beats[i].fw, FIREWORKS, (v) => set((s) => { s.beats[i].fw = v; }), 'fw' + i),
        sel('灯光', park.show.beats[i].light, SHOW_LIGHTS, (v) => set((s) => { s.beats[i].light = v; }), 'light' + i),
        sel('节点', park.show.beats[i].fx || 'none', fxList, (v) => set((s) => {
          if (!v || v === 'none') delete s.beats[i].fx; else s.beats[i].fx = v;
        }), 'fx' + i)))),
      h('div', { class: 'park-row bento-stat-bar' }, h('button', { class: 'btn sm bento-tile', 'data-control': 'show-preview', onclick: () => { modal.close(); view.life.startShow(true); } }, '现在预演')));
  };
  let modal;
  render();
  modal = ui.modal(wrap, { ribbon: '乐园总控', cls: 'park-modal' });
  return modal;
}
