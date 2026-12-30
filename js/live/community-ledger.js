import { S, bus, save, spend, visitLocked, getSaveScope } from '../core/state.js';
import { account } from '../core/account.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { cropMarket } from '../core/crop-sales.js';
import { gameDayNo } from '../core/gametime.js';
import { feel } from '../core/kernel.js';
import { CROPS, DECO } from '../data.js';
import { PROJECT } from './data.js';
import { COMMUNITY_PROJECTS, COMMUNITY_THEMES, projectStage, projectPayment, publicWork } from '../shared/community-projects.js';
import { reviewWork, workMaterials } from '../shared/community-work.js';
import { circuitSolved } from '../shared/community-circuit.js';

const definition = id => COMMUNITY_PROJECTS.find(project => project.id === id);
const integer = n => Number.isSafeInteger(n) && n >= 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const invalid = (line = '工程或库存有变化，请重新核对。') => ({ ok: false, paid: 0, line });
const canWrite = () => !visitLocked() && !globalThis.__nuannuanDecorTransaction;
const previousKey = 'nikki-community-slices-v1';

export function communitySliceKey() {
  const identity = [getSaveScope(), LOCAL_PLAY, account.mailScope, account.profile?.id ?? null];
  return 'nikki-community-slices-v2:' + encodeURIComponent(JSON.stringify(identity));
}

function localRecord() {
  if (visitLocked()) return null;
  try {
    const current = globalThis.localStorage?.getItem(communitySliceKey());
    if (current) return JSON.parse(current);
    // 旧全局记录没有账号来源。仅普通默认游客档可延续，写入新版专属键时不删除原件。
    if (account.profile || account.authStatus !== 'signed-out' || LOCAL_PLAY || getSaveScope() !== 'nikki-block-town-save-v1') return null;
    return JSON.parse(globalThis.localStorage?.getItem(previousKey) || 'null');
  } catch { return null; }
}

export function communitySlices() {
  const raw = localRecord(), data = record(raw) ? raw : {};
  const history = Array.isArray(data.history) ? data.history.filter(row => record(row) && definition(row.id)
    && integer(row.amount) && row.amount > 0 && integer(row.phase) && row.phase < 3 && integer(row.day)).slice(-40) : [];
  return {
    version: 1, history,
    meets: record(data.meets) ? data.meets : {},
    claims: record(data.claims) ? data.claims : {},
    theme: COMMUNITY_THEMES.some(t => t.id === data.theme) ? data.theme : '',
    lastThemeDay: integer(data.lastThemeDay) ? data.lastThemeDay : '',
  };
}

function storeSlices(data) {
  if (!canWrite()) return false;
  try { globalThis.localStorage.setItem(communitySliceKey(), JSON.stringify(data)); return true; }
  catch { return false; }
}

export function communitySaveSlices(data) {
  if (!storeSlices(data)) return null;
  bus.emit('communitySlicesChanged', data);
  return data;
}

export function communityHistory(projectId) {
  return communitySlices().history.filter(row => !projectId || row.id === projectId);
}

function state() {
  if (!record(S.live.community)) S.live.community = { version: 1, projects: {} };
  const c = S.live.community;
  c.version = 1;
  if (!record(c.projects)) c.projects = {};
  for (const p of COMMUNITY_PROJECTS) {
    if (!record(c.projects[p.id])) c.projects[p.id] = {};
    const r = c.projects[p.id], stage = projectStage(p, r);
    r.phase = stage.phase;
    r.paid = stage.paid;
    if (!stage.done) delete r.finishedDay;
    else if (!integer(r.finishedDay)) r.finishedDay = gameDayNo();
  }
  return c;
}

function info(id) {
  const p = definition(id);
  if (!p) return null;
  const r = state().projects[id];
  return { ...p, ...projectStage(p, r), finishedDay: r.finishedDay, unlocked: projectStage(PROJECT, S.live.project).done };
}

export function communityReview() {
  const phases = COMMUNITY_PROJECTS.reduce((sum, p) => sum + info(p.id).phase, 0);
  return reviewWork([...(S.placed || []), ...(S.placedIn || []), ...(S.buildPlaced || [])], DECO, phases, communitySlices().theme);
}

export function visitorReview(id, review = communityReview()) {
  const place = definition(id)?.name || '小镇';
  const item = review.comfort.items[0];
  const detail = item ? '我注意到你布置的' + item + '了。' : '通道旁再放一盏灯，傍晚回来也能看清小路。';
  const line = info(id)?.done ? '下回路过' + place + '，我还想多坐一会儿。' : '等' + place + '建好，一起去看看吧。';
  return detail + line;
}

export function communityMaterials(kind) {
  return workMaterials(kind, kind === 'crops' ? cropMarket().rows : [], S.homestead?.dishes);
}

export function communityOffer(id, kind, key, count = 1) {
  const p = info(id);
  if (!canWrite() || !p?.unlocked || p.done || !integer(count) || !count) return null;
  const row = kind === 'coins' ? { key: '', name: '噗灵', have: S.coins, value: 1 }
    : communityMaterials(kind).find(item => item.key === key);
  if (!row) return null;
  const quantity = Math.min(count, Math.ceil(p.remaining / row.value));
  const value = quantity * row.value, amount = Math.min(value, p.remaining);
  const stamp = JSON.stringify([communitySliceKey(), gameDayNo(), id, p.phase, p.paid, kind, quantity, row, S.coins]);
  return { source: S, stamp, id, kind, key: row.key, phase: p.phase, quantity, amount, value, row,
    ready: kind === 'coins' ? LOCAL_PLAY || S.coins >= quantity : row.free >= quantity };
}

const funding = new Set();
function finishPayment(p, kind, amount, item, debit) {
  const payment = projectPayment(p, amount);
  if (!payment || funding.has(p.id)) return invalid();
  const day = gameDayNo(), slices = communitySlices(), r = state().projects[p.id];
  const done = payment.phase === p.phases.length;
  funding.add(p.id);
  try {
    if (!debit(slices)) return invalid('本次没有出资。请检查余额与本机存储。');
    r.phase = payment.phase;
    r.paid = payment.paid;
    if (done) r.finishedDay = day;
    slices.history.push({ id: p.id, phase: p.phase, amount: payment.value, kind, item, day, at: Date.now() });
    slices.history = slices.history.slice(-40);
    const recorded = storeSlices(slices);
    save();
    if (kind === 'dishes') bus.emit('homesteadChanged', { action: 'contribute' });
    bus.emit('communityChanged', p.id);
    if (r.phase > p.phase) feel.combo(r.phase);
    feel.cue(done ? 'combo_up' : r.phase > p.phase ? 'warm_chime' : 'ui_confirm');
    const line = (done ? p.name + '落成了。' : item + '计入 ' + payment.value + ' 噗灵。') + (recorded ? '' : '本机小记未能保存。');
    return { ok: true, paid: payment.value, phase: r.phase, done, item, line };
  } finally { funding.delete(p.id); }
}

function commit(offer) {
  if (!offer || offer.source !== S) return invalid();
  const fresh = communityOffer(offer.id, offer.kind, offer.key, offer.quantity);
  if (!fresh?.ready || offer.stamp !== fresh.stamp || offer.amount !== fresh.amount) return invalid();
  const { id, kind, key, quantity, amount, row } = fresh;
  const label = kind === 'coins' ? '噗灵出资' : row.name + ' × ' + quantity;
  return finishPayment(info(id), kind, amount, label, () => {
    if (kind === 'coins') return spend(amount);
    const stock = kind === 'crops' ? S.crops : S.homestead.dishes;
    stock[key] -= quantity;
    if (!stock[key]) delete stock[key];
    return true;
  });
}

function fund(id, amount, expectedPhase, kind = 'coins') {
  if (kind !== 'coins') return invalid();
  const offer = communityOffer(id, kind, '', amount);
  if (!offer || (expectedPhase !== undefined && expectedPhase !== offer.phase)) return invalid();
  return commit(offer);
}

function contribute(id, kind, expectedPhase, choice) {
  const p = info(id);
  if (!canWrite() || !p?.unlocked || p.done || expectedPhase !== p.phase) return invalid();
  if (kind !== 'together') {
    if (!['crops', 'dishes'].includes(kind) || choice?.kind !== kind || choice?.id !== id) return invalid('请先选择一件物品。');
    return commit(choice);
  }
  const day = gameDayNo(), key = 'together:' + id;
  if (!circuitSolved(choice, id, day)) return invalid('把今天的' + p.effect + '全部点亮后再交给大家吧。');
  if (communitySlices().claims[key] === day) return invalid('今天已经帮过忙啦，明天还有新图样。');
  return finishPayment(p, kind, 120, p.activity, slices => {
    slices.claims[key] = day;
    return storeSlices(slices);
  });
}

function meet(id, puzzle) {
  const p = info(id), day = gameDayNo(), slices = communitySlices();
  if (!canWrite() || !p?.done || !p.unlocked || !circuitSolved(puzzle, id, day)) return invalid();
  if (slices.meets[id] === day) return invalid('今天的小聚已经结束了。');
  slices.meets[id] = day;
  if (!communitySaveSlices(slices)) return invalid('本机小记保存失败，请检查存储空间后再试。');
  feel.cue('warm_chime');
  return { ok: true, count: Object.values(slices.meets).filter(d => d === day).length, line: publicWork(id, day) };
}

function chooseTheme(themeId) {
  const theme = COMMUNITY_THEMES.find(t => t.id === themeId);
  if (!canWrite() || !theme || !COMMUNITY_PROJECTS.every(d => info(d.id).done && info(d.id).unlocked)) return invalid('两处都落成后可以挑选主题。');
  const slices = communitySlices();
  if (slices.theme === themeId) return invalid('已经是这个主题了。');
  slices.theme = themeId;
  slices.lastThemeDay = gameDayNo();
  if (!communitySaveSlices(slices)) return invalid('本机小记保存失败，请检查存储空间后再试。');
  feel.cue('combo_up');
  return { ok: true, line: theme.line, theme };
}

function useSite(id, usage) {
  const p = info(id);
  if (!canWrite() || !p?.unlocked || p.phase < 1 || !['materials', 'rest'].includes(usage)) return invalid('第一期完工后再来吧。');
  const day = gameDayNo(), slices = communitySlices(), key = 'use:' + id + ':' + usage;
  if (slices.claims[key] === day) return invalid('今天已经来过，明天再来吧。');
  slices.claims[key] = day;
  if (!communitySaveSlices(slices)) return invalid('本机小记保存失败，请检查存储空间后再试。');
  if (usage === 'rest') {
    feel.cue('warm_chime');
    return { ok: true, line: id === 'garden' ? '阳光照在花箱边上，你看着光影挪了一小格。' : '你在木台边坐下，风吹来一阵海盐的味道。' };
  }
  const seed = CROPS[0];
  S.seeds[seed.id] = (S.seeds[seed.id] || 0) + 1;
  save(); bus.emit('seed', S.seed);
  feel.cue('ui_confirm');
  return { ok: true, line: seed.name + '种子 × 1 已放进种子袋。' };
}

export const community = { state, info, fund, contribute, commit, meet, chooseTheme, useSite };
