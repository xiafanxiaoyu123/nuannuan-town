// 联机做客 · 会话层：影子世界重建（guest）、来宾化身同步、互动三件套（表情/点赞/合影）。
// 存档安全三保险：visitLock（save/autosave/flushSave/云同步早退）、进入前 localStorage 备份、
// 启动回滚（main.js boot）。host 侧世界零改动，只有化身与计数。
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { S, bus, stat, save, setVisitLock } from '../../core/state.js';
import { h } from '../../core/util.js';
import { Character, outfitToLook } from '../../models/character.js';
import { DECO, DEFAULT_OUTFIT } from '../../data.js';
import { MpClient } from '../../core/mp-client.js';
import { poseMsg, sanitizeSnapshot, EMOTES, POSE_HZ, GESTURES, sanitizeGesture, ACTIVITIES, activityFor, permissionGroups, guestBookEntry, pushGuestBook, sanitizeTour, TOUR_MAX_POINTS, tourPointLabel, gatherPlan, photoCard, visitSouvenir, visitStatusLine } from '../../net/mp-protocol.js';
import { VisitDelivery } from './visit-delivery.js';
import { rebuildVisitHome, receiveVisitRoom, sameVisitArea, sendVisitSnapshot, separateVisitPlayers, visitRoomControls } from './visit-interior.js';
import { readVisitRecords, writeVisitRecords, visitRecordKey, visitEntries } from './visit-records.js';
import { HOME_LOT, YARDS } from '../../shared/world.js';
import { navigateButtonGrid } from '../../ui/components/actions.js';
import { removeToast } from '../../ui/toast-lifetime.js';
import { account } from '../../core/account.js';
import { LOCAL_PLAY } from '../../core/local-play-mode.js';
import { fx } from '../../core/fx.js';
const feel = { cue: (kind) => audio.sfx?.(kind === 'warm_chime' || kind === 'combo_up' ? 'good' : 'click') };
import { createVisitBackup, restoreVisitHome, persistVisitHome } from './visit-backup.js';
export { recoverVisitBackup } from './visit-backup.js';

const POSE_MIN_GAP = Math.floor(1000 / POSE_HZ);
const LIKE_CAP = 3;
// 对端发来的离房原因可能只是内部代号，只有已知的故障文案可以展示。
const VISIT_INTERRUPTS = new Set(['连接中断', '连接超时', '家园传输中断', '家园数据过大', '没有找到正在迎客的朋友，请核对房间码']);

function inBackyard(point) {
  const yard = YARDS.find(y => y.lv === S.yardLv);
  const col = point.x - HOME_LOT.x0, row = point.z - HOME_LOT.z0;
  return yard && col >= -1 && row >= -1 && col <= yard.x1 + 1 && row <= yard.z1 + 1;
}

// 家园重建是同步的，等待存档期间以及其他弹窗、过场持有的输入暂停都不属于做客。
function pauseForVisitRebuild({ town, ui, game }) {
  if (town.modal || town.frozen || ui.modals > 0 || game.busy) return null;
  town.setModal(true);
  return () => {
    if (!ui.modals && !game.busy) town.setModal(false);
  };
}

export class VisitSession {
  constructor({ game }) {
    this.game = game;
    this.mp = null; this.mode = 'idle'; // idle | hosting | visiting
    this.banner = null; this.nametags = new Map(); // DOM 元素
    this.avatar = null; this.peerPose = null; // 远端化身与 {x,z,yaw,a}
    this._lastPoseSent = 0; this._likesGot = 0;
    this._photoOn = false; this._presenceExpanded = false;
    this._savedSetZone = null; this._cineSaved = null;
    this._emoteCooldown = 0; this._generation = 0;
    this._guestBackup = null; this._visitLockHeld = false;
    this._leaving = null; this._entering = false; this._snapshotTimer = 0;
    this.lanMode = false;
    // 第 39 组：低带宽动作、共同活动、展示路线、最近来客与本地纪念。
    this._gesture = ''; this._gestureUntil = 0; this._peerGesture = '';
    this._activity = ''; this._tour = null;
    this._interior = null; this._pendingSnapshot = null;
    this.delivery = new VisitDelivery(() => this._interactPanel?.syncDelivery?.());
    this._memo = null;
    this._visitNotice = null;
    this._interactPanel = null;
  }

  // 只清理本次做客的步骤提示，已失效的「进屋」「取景」不遮挡下一步。
  _visitHint(text, options) {
    if (this._visitNotice?.isConnected) removeToast(this._visitNotice);
    this._visitNotice = text ? this.ui.toast(text, options) : null;
  }

  // 握手只证明连通，访客备份或家园加载失败时不能留下到访记录。
  _guestArrived() {
    if (this.mode !== 'hosting' || !this._memo || this._memo.peer || !this.mp?.peer?.name) return;
    this._memo.peer = this.mp.peer.name;
    this._syncBanner();
  }

  _finishMemo(memo) {
    if (!memo?.peer || !memo.key || memo.key !== visitRecordKey()) return;
    const { key, peer: name, card, role } = memo, activity = this._activity, at = Date.now();
    const result = writeVisitRecords(key, records => {
      records.book = pushGuestBook(records.book, guestBookEntry({ name, at, role, activity }));
      if (role === 'guest') records.souvenirs.unshift(visitSouvenir({ hostName: name, at, activity, card }));
      return records;
    });
    if (!result) this.ui.toast('本机存储不可用，这次来往未写入手记。', { kind: 'warn' });
  }

  get ui() { return this.game.ui; }
  get town() { return this.game.town; }

  // —— 守卫：与头像侧栏同风格 ——
  canStart() {
    const t = this.town;
    if (this._entering || this._leaving) return '正在结束上次做客，请稍候';
    if (!t || this.game.busy || this.ui.modals > 0 || this.ui.title) return '现在不方便，稍后再试';
    if (LOCAL_PLAY) return '自由试玩档不能联机，请用正式存档';
    if (!account.profile) return '联机做客需要先登录账号';
    if (t.photoOn || t.decor?.active) return '先退出拍照/装修再来';
    return null;
  }

  async startHosting() {
    const guard = this.canStart();
    if (guard) { this.ui.toast(guard, { kind: 'warn' }); return { ok: false, error: guard }; }
    if (this.town.zone !== 'home') { this.ui.toast('回到自己的后院再开门迎客', { kind: 'warn' }); return { ok: false, error: 'zone' }; }
    return this._start('host');
  }

  async startJoining(code) {
    const guard = this.canStart();
    if (guard) { this.ui.toast(guard, { kind: 'warn' }); return { ok: false, error: guard }; }
    return this._start('guest', code);
  }

  // 局域网联机：配对已在面板完成，这里复用同一套会话状态机，只是传输换成 DataChannel。
  startHostingLan(adapter) { return this._startLan('host', adapter); }
  startJoiningLan(adapter) { return this._startLan('guest', adapter); }

  async _startLan(role, lanAdapter) {
    const guard = this.canStart() || (role === 'host' && this.town.zone !== 'home' && '回到自己的后院再开门迎客')
      || (!lanAdapter?.joined && '局域网连接已断开，请重新配对');
    if (guard) {
      await lanAdapter?.close();
      this.ui.toast(guard, { kind: 'warn' });
      return { ok: false, error: guard };
    }
    const result = await this._start(role, 'lan', { lanAdapter });
    if (!result.ok) await lanAdapter.close();
    return result;
  }

  async _start(role, code, { lanAdapter = null } = {}) {
    if (this.mode !== 'idle') return { ok: false, error: '已经在联机中了' };
    this._visitHint();
    this.game.cancelGuidance();
    this.mode = role === 'host' ? 'hosting' : 'joining';
    this.lanMode = !!lanAdapter;
    const generation = ++this._generation;
    this._memo = { key: visitRecordKey(), role, peer: '', card: null };
    this._codeDraft = '';
    this._emoteCooldown = 0;
    this._activity = '';
    this._gesture = this._peerGesture = '';
    this._tour = role === 'host' ? sanitizeTour(S.homeTour) : null;
    this._accountId = account.profile?.id; this._likesGot = 0;
    const mp = new MpClient({
      identity: { name: account.profile?.username || '暖暖', outfit: { ...S.outfit } },
      ticketFn: () => account.rtcTicket(role),
      onEvent: (ev) => { if (this.mp === mp && this._generation === generation) this._onMpEvent(ev); },
    });
    this.mp = mp;
    this._showBanner(); this.ui.refreshDecorAccess?.();
    const result = role === 'host' ? await mp.host({ lanAdapter }) : await mp.join(code, { lanAdapter });
    if (this.mp !== mp || generation !== this._generation) { await mp.teardown('cancelled'); return { ok: false, cancelled: true }; }
    if (!result.ok) { await this.leave('连接未完成'); if (result.error) this.ui.toast(result.error, { kind: 'warn' }); return result; }
    if (!this.lanMode && /^[0-9]{6}$/.test(String(mp.roomCode || ''))) {
      account.setActiveRoom?.({ kind: 'visit', code: String(mp.roomCode), label: '后院迎客', sendChat: (t) => this.sendChat(t) });
    }
    this._showBanner();
    return result;
  }

  // —— mp-client 事件路由 ——
  _onMpEvent(ev) {
    (globalThis.__vlog ||= []).push(`${Date.now() % 100000} ${ev.type}${ev.reason ? ':' + ev.reason : ''}`);
    if (globalThis.__vlog.length > 80) globalThis.__vlog.shift();
    if (this.delivery.legacyVisit && (ev.type === 'peer-like' || (ev.type === 'peer-emote' && (EMOTES[ev.id] || activityFor(ev.id))))) {
      this._guestArrived();
    }
    switch (ev.type) {
      case 'room-open': break;
      case 'peer-ready': {
        audio.sfx('quest'); feel.cue('warm_chime');
        if (ev.role === 'guest') {
          // 握手完成才拉快照（join 后立即请求会被握手门挡掉）
          this.mp.requestSnapshot(); this._waitSnapshot();
          this._visitHint(`${ev.peer?.name || '朋友'} 正在开门…`, { life: 2200 });
        } else {
          this._visitHint(`${ev.peer?.name || '朋友'} 已连接，正在加载后院。`, { kind: 'quest', life: 3200 });
        }
        this._spawnAvatar(ev.peer);
        // 握手完成后邀请已失效，自动收起详情；玩家仍可重新打开查看连接状态。
        this._presenceExpanded = false;
        this._syncBanner(); this._panelRefresh?.();
        break;
      }
      case 'snapshot-sent':
        if (this.mode === 'hosting') this.delivery.transmitted(ev.rev);
        break;
      case 'snapshot-received':
        if (this.mode === 'hosting' && !!this._interior === ev.open && this.delivery.confirm(ev.rev)) {
          this._guestArrived();
          this._visitHint(ev.open ? '朋友那边已加载小屋，可以参观了。' : '朋友那边已加载后院，小屋未开放。');
        }
        break;
      case 'room-private':
        if (!['joining','visiting'].includes(this.mode) || this.mp?.role !== 'guest' || !this.mp.handshakeDone) break;
        if (!this.delivery.hide(ev.rev) || this.mode !== 'visiting' || !this._interior) break;
        this._receiveRoom({ house: S.house, rev: ev.rev });
        break;
      case 'snapshot': {
        // 纵深防御：只有握手完成且角色为客的会话才允许消费快照；房间多余的第三者永远进不了影子世界
        if ((this.mode !== 'joining' && this.mode !== 'visiting') || !this.mp?.handshakeDone || this.mp.role !== 'guest') return;
        const check = sanitizeSnapshot(ev.snap, DECO);
        if (!check.ok) { this.ui.toast(check.error, { kind: 'warn' }); this.leave('快照无效'); return; }
        if (!this.delivery.accept(check.snap)) return;
        // 已入场时只更新小屋与路线，保证开放或收起小屋不会重置后院位置。
        if (this.mode === 'visiting') {
          if (!this._receiveRoom(check.snap)) return;
          const tour = sanitizeTour(check.snap.tour);
          if (check.snap.rev) this.mp.confirmSnapshot(check.snap.rev, !!this._interior);
          if (JSON.stringify(this._tour) === JSON.stringify(tour)) break;
          this._tour = tour;
          if (this.town.moveTo?.visitTour) this.town.moveTo = null;
          this._interactPanel?.refreshTour?.();
          this._panelRefresh?.();
          const route = tour?.points.map((point, index) => tourPointLabel(index)).join(' → ');
          this.ui.toast(route ? '主人更新了展示路线 · ' + route : '主人收起了展示路线。', { kind: 'quest', life: 3600 });
          break;
        }
        if (this._entering) this._pendingSnapshot = check.snap;
        else { clearTimeout(this._snapshotTimer); void this._enterAsGuest(check.snap); }
        break;
      }
      case 'snapshot-request':
        this.delivery.receipts ??= ev.receipts;
        sendVisitSnapshot(this);
        break;
      case 'peer-pose': {
        this.peerPose = ev.pose;
        if (!sameVisitArea(this)) {
          if (this._photoOn) this.stopJointPhoto();
          break;
        }
        // 第 39 组：位姿里的 a 是低带宽动作（点头/招手/鼓掌），收到就演一次，不新增协议类型。
        const gesture = sanitizeGesture(ev.pose?.a);
        if (gesture && gesture !== this._peerGesture && this.avatar) {
          this._peerGesture = gesture;
          const item = GESTURES.find(value => value.id === gesture);
          if (item) this.ui.bubble({ name: this._peerName(), text: `${item.emote} ${item.text}`, tone: '#9bd0f0', obj: this.avatar.root, life: 2.4, zone: this.town.zone });
        } else if (!gesture) this._peerGesture = '';
        break;
      }
      case 'peer-emote': {
        // 第 39 组：扩展表情 id 当作共同活动邀请；接受与否都留在本地，不动经济。
        const activity = activityFor(ev.id);
        if (activity) {
          this._activity = activity.id; feel.cue('warm_chime');
          this.ui.toast(`${this._peerName()}邀请你${activity.name}：${activity.hint}`, { kind: 'quest', life: 4200 });
          if (activity.id === 'photo' && this.mode === 'visiting' && !this._photoOn) this.startJointPhoto();
          break;
        }
        const emote = EMOTES[ev.id];
        if (emote && this.avatar) {
          if (sameVisitArea(this)) this.ui.bubble({ name: this._peerName(), text: emote.text, tone: '#9bd0f0', obj: this.avatar.root, life: 3, zone: this.town.zone });
          account.onRoomChat?.({ roomKind: 'visit', name: this._peerName(), text: emote.text, isSelf: false, at: Date.now() });
        }
        break;
      }
      case 'peer-chat':
        if (ev.text) {
          if (this.avatar && sameVisitArea(this)) this.ui.bubble({ name: this._peerName(), text: ev.text, tone: '#9bd0f0', obj: this.avatar.root, life: 3.8, zone: this.town.zone });
          account.onRoomChat?.({ roomKind: 'visit', name: this._peerName(), text: ev.text, isSelf: false, at: Date.now() });
        }
        break;
      case 'peer-like':
        if (this._likesGot < LIKE_CAP) { this._likesGot++; stat('visit_likes'); save(); }
        feel.cue('combo_up');
        fx.hearts(this.town.scene, this.town.pos.clone().setY(2.6), 10);
        this.ui.toast('客人夸了你的家园！♡', { kind: 'ach', life: 2600 });
        break;
      case 'peer-photo':
        if (ev.on && sameVisitArea(this)) this._enterPhotoRig();
        else if (this._photoOn) this._exitPhotoRig();
        break;
      case 'peer-left': {
        const visiting = this.mode === 'visiting';
        void this.leave('对方离开了');
        if (VISIT_INTERRUPTS.has(ev.reason)) {
          this._visitHint(visiting ? ev.reason + '，已结束参观。' : ev.reason, { kind: 'warn', life: 4200 });
        }
        break;
      }
      case 'version-mismatch': this.leave('版本'); this.ui.toast('对方游戏版本不同，请双方都更新到最新版', { kind: 'warn', life: 4200 }); break;
      case 'room-full': this.ui.toast('有其他玩家试图进入，已被保持在门外', { kind: 'warn', life: 3000 }); break;
      case 'room-full-self': this.ui.toast('这个房间已经有人在做客啦，请稍后再试', { kind: 'warn', life: 3600 }); this.leave('room-full'); break;
      case 'error': if (this.mode !== 'idle') this.leave('连接中断'); break;
      case 'teardown': default: break;
    }
  }

  _receiveRoom(snapshot) {
    try { receiveVisitRoom(this, snapshot); return true; }
    catch {
      this.ui.toast('小屋加载失败，正在恢复自己的家园。', { kind: 'warn' });
      void this.leave('小屋加载失败');
      return false;
    }
  }

  _peerName() { return this.mp?.peer?.name || '朋友'; }

  // —— guest：影子重建 ——
  async _enterAsGuest(snap) {
    if (this._entering || this.mode !== 'joining') return;
    this._entering = true;
    const generation = this._generation, t = this.town;
    let resumeInput;
    try {
      const available = () => generation === this._generation && this.mode === 'joining' && !this.game.busy && !this.ui.title && !t.photoOn && !t.decor?.active;
      const locked = await account.beginVisit(available);
      if (!locked?.ok) throw new Error('账号已变化，本次做客已停止');
      this._visitLockHeld = true;
      if (generation !== this._generation || this.mode !== 'joining') { setVisitLock(false); this._visitLockHeld = false; return; }
      this._guestBackup = createVisitBackup();
      this.mode = 'visiting';
      resumeInput = pauseForVisitRebuild(this);
      // 同步上一次存档期间主人可能再次开关小屋，以最新许可为准。
      snap = this._pendingSnapshot || snap;
      this._pendingSnapshot = null;
      this._interior = this.delivery.roomFor(snap);
      S.house = snap.house; S.yardLv = snap.yardLv;
      S.placed = JSON.parse(JSON.stringify(snap.placed));
      S.floor = JSON.parse(JSON.stringify(snap.floor));
      rebuildVisitHome(t, this._interior);
      t.setZone('home'); t.visitMode = true;
      separateVisitPlayers(this);
      this._installGuards();
      // 第 39 组：主人留的展示路线随快照下发，访客入场就能看到顺序。
      this._tour = sanitizeTour(snap.tour);
      if (this._tour) this.ui.toast(`主人留了展示路线：${this._tour.points.map((point, index) => tourPointLabel(index)).join(' → ')}`, { kind: 'quest', life: 5200 });
      this.ui.hud.classList.add('visiting');
      this._syncBanner(); this._panelRefresh?.();
      if (snap.rev) this.mp.confirmSnapshot(snap.rev, !!this._interior);
      if (this._memo?.role === 'guest') this._memo.peer = this.mp?.peer?.name || '';
      audio.sfx('whoosh'); feel.cue('warm_chime');
      this._visitHint(this._interior ? '主人开放了小屋，在「互动」里选「进屋参观」。' : '正在参观朋友的家园（不会影响你的存档）', { kind: 'quest', life: 3600 });
    } catch (error) {
      if (generation !== this._generation) return;
      const storageError = ['QuotaExceededError', 'SecurityError'].includes(error?.name);
      const warning = storageError ? '无法保存做客备份，请检查设备空间和存储权限后重试。'
        : error?.message || '家园加载失败，请稍后重试。';
      void this.leave('家园加载失败');
      this._visitHint(warning, { kind: 'warn', life: 4200 });
    } finally { resumeInput?.(); this._entering = false; }
  }

  _waitSnapshot(retried = false) {
    clearTimeout(this._snapshotTimer);
    const mp = this.mp;
    this._snapshotTimer = setTimeout(() => {
      if (this.mp !== mp || this.mode !== 'joining') return;
      if (!retried) { this.mp.requestSnapshot(); this._waitSnapshot(true); }
      else { this.ui.toast('家园数据未能加载，请稍后重新做客', { kind: 'warn' }); void this.leave('家园加载超时'); }
    }, 45000);
  }

  // —— 退出与清理：幂等 ——
  leave(reason = 'local') {
    if (this._leaving) return this._leaving;
    if (this.mode === 'idle' && !this._guestBackup && !this._visitLockHeld) return Promise.resolve();
    ++this._generation; clearTimeout(this._snapshotTimer); this.delivery.reset();
    this._interior = null; this._pendingSnapshot = null;
    const memo = this._memo;
    this._memo = null;
    this._interactPanel?.close(true);
    this._visitHint();
    this._tour = null;
    if (this.town?.moveTo?.visitTour) this.town.moveTo = null;
    this.mode = 'leaving'; this.lanMode = false;
    if (account.activeRoom?.kind === 'visit') account.setActiveRoom?.(null);
    const mp = this.mp; this.mp = null;
    try { mp?.bye(reason); } catch { /* best effort */ }
    // Restore synchronously before waiting on a potentially slow network close.
    if (this._guestBackup || this._visitLockHeld) {
      if (this._exitAsGuest()) this._finishMemo(memo);
    } else {
      this._teardownHost(reason);
      if (memo?.role === 'host') this._finishMemo(memo);
    }
    this._removeBanner();
    // 顺手关掉还开着的联机面板，避免下次入口被弹窗守卫挡住
    try { if (this._panel && this._panel.veil && !this._panel.veil._closed) this._panel.close(true); } catch { /* 已关 */ }
    this._panel = null;
    this._leaving = Promise.resolve().then(() => mp?.teardown(reason)).catch(() => {}).finally(() => {
      this.mode = 'idle'; this._leaving = null; this.ui.refreshDecorAccess?.();
      // 异步收尾期间若玩家又打开了面板，结束时刷新回空闲态，避免停在「联机做客中」
      try { if (this._panel && this._panel.veil && !this._panel.veil._closed && this._panelRefresh) this._panelRefresh(); } catch { /* 面板已关 */ }
    });
    return this._leaving;
  }

  _exitAsGuest() {
    const t = this.town;
    t.visitMode = false;
    this._removeAvatar(); this._removeGuards();
    if (this._photoOn) this._exitPhotoRig();
    this.ui.hud.classList.remove('visiting');
    const backup = this._guestBackup;
    let rebuilt = true;
    const resumeInput = backup && pauseForVisitRebuild(this);
    try {
      // 备份未写成前没有切换家园，失败时保留原场景和站位，仅释放存档锁。
      if (!backup) return false;
      restoreVisitHome(backup);
      // 先离开影子房间。即使后续模型重建失败，也不能让已解锁的玩家滞留在主人屋内。
      t.setZone('home');
      rebuildVisitHome(t, S);
    } catch { rebuilt = false; }
    finally {
      resumeInput?.();
      if (this._visitLockHeld) setVisitLock(false);
      this._visitLockHeld = false;
    }
    this._guestBackup = null;
    if (rebuilt) bus.emit('visitHomeRestored', S);
    const persisted = persistVisitHome(backup);
    if (persisted && rebuilt) {
      this._visitHint('回到自己的家园了，布置已还原', { life: 3600 });
      return true;
    }
    // 恢复风险提示独立于联机状态，重连也不能覆盖它。
    const warning = persisted ? '布置已安全还原，请重新打开游戏刷新画面' : '布置已还原，但存储不可用，恢复备份仍保留';
    this.ui.toast(warning, { kind: 'warn', life: 3600 });
    return false;
  }

  _teardownHost(reason = 'local') {
    this._removeAvatar(); this._removeBanner();
    if (this._photoOn) this._exitPhotoRig();
    if (reason !== 'room-full') this._visitHint(reason === '对方离开了' ? '朋友离开了。' : '做客结束了', { life: 2200 });
  }

  _removeBanner() { this.banner?.remove(); this.banner = null; }

  // 普通交互由场景输入层统一拦截，这里只限制参观时能进入的区域。
  _installGuards() {
    const t = this.town;
    if (!this._savedSetZone) {
      this._savedSetZone = t.setZone;
      t.setZone = (zone, x, z) => (zone !== 'home' ? false : this._savedSetZone.call(t, zone, x, z));
    }
  }

  _removeGuards() {
    const t = this.town;
    if (this._savedSetZone) { t.setZone = this._savedSetZone; this._savedSetZone = null; }
  }

  // —— 化身 ——
  _spawnAvatar(peer) {
    const t = this.town;
    this._removeAvatar();
    // 穿搭兜底：对端缺字段时回退默认件，绝不让化身构建拿到 undefined
    const avatar = new Character(outfitToLook({ ...DEFAULT_OUTFIT, ...peer.outfit }));
    const spawn = t.pos.clone().add({ x: 1.6, y: 0, z: 1.2 });
    avatar.root.position.set(spawn.x, 0, spawn.z);
    avatar.root.visible = false;
    t.scene.add(avatar.root);
    this.avatar = avatar; this.peerPose = null;
    const tag = h('div', { class: 'visit-nametag' }, this._peerName());
    this.ui.floats.append(tag);
    this.nametags.set('peer', tag);
  }

  _removeAvatar() {
    if (this.avatar) { this.avatar.root.parent?.remove(this.avatar.root); this.avatar = null; }
    this.peerPose = null;
    for (const [, el] of this.nametags) el.remove();
    this.nametags.clear();
  }

  // —— 每帧：位姿收发、化身插值、名牌投影（app.hooks 挂在 install 时统一推入）——
  update(dt) {
    if (this.mode === 'idle' || this.mode === 'leaving') return;
    const t = this.town;
    if ((this.mode === 'hosting' || this.mode === 'visiting') && t.zone !== 'home' && !(this._interior && t.zone === 'house')) {
      this.leave('离开了后院'); this.ui.toast('离开了后院，做客已结束', { life: 2600 }); return;
    }
    if (this.mode === 'joining' || !this.mp?.handshakeDone) return;
    // 自己 → 对端（8Hz 节流 + 位移阈值）
    const now = performance.now();
    if (now - this._lastPoseSent >= POSE_MIN_GAP) {
      this._lastPoseSent = now;
      const gesture = this._gesture && performance.now() < this._gestureUntil ? this._gesture : '';
      if (!gesture) this._gesture = '';
      this.mp.sendPose(poseMsg({ x: t.pos.x, z: t.pos.z, yaw: t.player.root.rotation.y, a: gesture || null }));
    }
    this._updateAvatar(dt);
    const tag = this.nametags.get('peer');
    if (tag && this.avatar) {
      if (!this.avatar.root.visible) { tag.style.visibility = 'hidden'; return; }
      const p = app.project(this.avatar.root.position.clone().setY(2.3), t.camera);
      tag.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
      tag.style.visibility = p.behind ? 'hidden' : 'visible';
    }
  }

  _updateAvatar(dt) {
    const avatar = this.avatar, target = this.peerPose;
    if (!avatar) return;
    const visible = avatar.root.visible;
    avatar.root.visible = !!target && sameVisitArea(this);
    if (!avatar.root.visible) return;
    if (target) {
      const root = avatar.root.position, k = visible ? Math.min(1, dt * 12) : 1;
      root.x += (target.x - root.x) * k;
      root.z += (target.z - root.z) * k;
      let dy = (target.yaw || 0) - avatar.root.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      avatar.root.rotation.y += dy * k;
    }
    avatar.update(dt);
  }

  // —— 互动三件套（UI 层调用）——
  sendEmote(id) {
    const now = Date.now();
    if (now < this._emoteCooldown) return;
    this._emoteCooldown = now + 1200;
    const emote = EMOTES[id];
    if (!emote) return;
    feel.cue('ui_confirm');
    this.mp?.sendEmote(id);
    this.ui.bubble({ name: '暖暖', text: emote.text, tone: '#ff8fb1', obj: this.town.player.root, life: 3, zone: this.town.zone });
    account.onRoomChat?.({ roomKind: 'visit', name: account.profile?.username || '暖暖', text: emote.text, isSelf: true, at: Date.now() });
  }

  sendChat(text) {
    const clean = typeof text === 'string' ? text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
    if (!clean) return false;
    const myName = account.profile?.username || '暖暖';
    feel.cue('ui_confirm');
    this.mp?.sendChat?.(clean);
    if (this.town?.player?.root) {
      this.ui.bubble({ name: myName, text: clean, tone: '#ff8fb1', obj: this.town.player.root, life: 3.8, zone: this.town.zone || 'home' });
    }
    account.onRoomChat?.({ roomKind: 'visit', name: myName, text: clean, isSelf: true, at: Date.now() });
    return true;
  }

  sendLike() {
    if (this.mode !== 'visiting') return;
    feel.cue('warm_chime');
    this.mp?.sendLike();
    this.ui.toast('已把心意送给主人 ♡', { life: 1800 });
  }

  async startJointPhoto() {
    if (this._photoOn || this.town.photoOn) return;
    if (!sameVisitArea(this)) { this.ui.toast('先和朋友走到同一个地方，再一起合影吧。'); return; }
    this.mp?.sendPhoto(true);
    this._enterPhotoRig();
  }

  stopJointPhoto() {
    if (!this._photoOn) return;
    this.mp?.sendPhoto(false);
    this._exitPhotoRig();
  }

  _enterPhotoRig() {
    const t = this.town;
    if (this._photoOn) return;
    this._photoOn = true; this._cineSaved = t.cine;
    t.cine = (_time, _dt, cam) => this._photoRig(t, cam);
    feel.cue('ui_confirm');
    this._visitHint('合影取景中，点「拍下这一刻」留念', { kind: 'quest', life: 3000 });
    this._syncBanner();
  }

  _exitPhotoRig() {
    this._photoOn = false;
    this._visitHint();
    this.town.cine = this._cineSaved || null; this._cineSaved = null;
    this._syncBanner();
  }

  _photoRig(t, cam) {
    const me = t.pos, peer = this.avatar?.root.position || me;
    const cx = (me.x + peer.x) / 2, cz = (me.z + peer.z) / 2;
    cam.position.set(cx + 4.2, 2.6, cz + 4.2); cam.lookAt(cx, 1.3, cz);
  }

  capturePhoto() {
    if (!this._photoOn) return;
    if (!this._memo?.key || this._memo.key !== visitRecordKey()) return;
    if (!this._memo.peer) {
      this.ui.toast(this.delivery.legacyVisit ? '请朋友先打招呼或点赞，再拍合影。' : '等朋友入场后再拍照吧。');
      return;
    }
    const app0 = app, canvas = app0.renderer.domElement;
    audio.sfx('equip'); feel.cue('combo_up');
    app0.frame(); // 同步渲染一帧后立刻抓取，绕过无 preserveDrawingBuffer 的限制
    let url = '';
    try { url = canvas.toDataURL('image/png'); } catch { url = ''; }
    if (!url) { this.ui.toast('合影没有生成，再试一次', { kind: 'warn' }); return; }
    const a = document.createElement('a');
    a.href = url; a.download = 'nuannuan-visit-photo.png'; a.click();
    // 第 39 组：只留一张只读合影卡（标题/双方/地点/时间），不含对方存档或经济。
    const guest = this.mode === 'visiting';
    const card = photoCard({
      host: guest ? this._peerName() : '我', guest: guest ? '我' : this._peerName(),
      place: this.town.zone === 'house' ? '小屋' : '后院', activity: this._activity || 'photo', at: Date.now(),
    });
    const result = writeVisitRecords(this._memo.key, records => {
      records.cards.unshift(card);
      return records;
    });
    if (!result) { this.ui.toast('已请求导出合影，文字卡未能写入本机。', { kind: 'warn' }); return; }
    this._memo.card = card;
    this.ui.toast('已请求导出合影，文字卡收进来往手记。', { kind: 'ach', life: 3000 });
  }

  // —— 横幅 ——
  _showBanner() {
    if (this.banner) this.banner.remove();
    this._presenceExpanded = this.mode === 'hosting' && !!this.mp?.roomCode && !this.mp?.peer;
    this.banner = h('div', { class: 'visit-banner visit-bar', 'data-visit-bar': '' });
    this.ui.root.append(this.banner); this._syncBanner();
  }

  _syncBanner() {
    if (!this.banner) return;
    const waiting = this.mode === 'hosting' && !this.mp?.peer && !!this.mp?.roomCode;
    const lanWaiting = waiting && this.lanMode;
    const connectedHost = this.mode === 'hosting' && !!this.mp?.peer;
    const connectedGuest = this.mode === 'visiting';
    const roleKey = connectedGuest ? 'guest' : this.mode === 'hosting' ? 'host' : 'join';
    const roleShort = connectedGuest ? '访客' : this.mode === 'hosting' ? '房主' : '联机';
    const roleBadgeText = connectedGuest
      ? `🌸 串门访客 · ${this._peerName()} 的${this.town.zone === 'house' ? '小屋' : '后院'}`
      : connectedHost
        ? `🏠 房主迎客 · 贵客 ${this._peerName()}`
        : waiting
          ? (lanWaiting ? '🏠 房主迎客 · 局域网直连' : '🏠 房主迎客 · 邀请好友串门')
          : this.mode === 'joining'
            ? '🎈 正在前往好友后院'
            : '🏠 正在敞开后院大门';
    const status = this.mode === 'joining' ? (this.lanMode ? '局域网连接中 · 查看状态' : '连接中 · 查看状态')
      : this._photoOn ? (this._presenceExpanded ? '合影取景中' : '合影中 · 展开拍照')
      : this.town.zone === 'house' && this._interior ? '小屋参观 · 查看互动'
      : connectedGuest ? '做客中 · 查看互动'
        : connectedHost ? `${this._memo?.peer ? '朋友到访' : '朋友已连接'} · ${this._peerName()}`
          : waiting ? (lanWaiting ? '迎客中 · 局域网配对' : '迎客中 · 房间邀请码') : '正在开门 · 点此取消';
    const dotState = (connectedHost || connectedGuest) ? ' is-live' : waiting ? ' is-waiting' : ' is-sync';
    const toggle = h('button', {
      type: 'button', class: `visit-presence-button is-${roleKey}`, 'aria-expanded': String(!!this._presenceExpanded), 'aria-controls': 'visit-room-details',
      onclick: () => { audio.init(); audio.sfx('tab'); this._presenceExpanded = !this._presenceExpanded; this._syncBanner(); },
    },
      h('i', { class: `visit-presence-dot${dotState}`, 'aria-hidden': 'true' }),
      h('span', { class: `visit-role-tag is-${roleKey}` }, roleShort),
      h('span', { class: 'visit-status' }, status),
      h('i', { class: 'visit-presence-arrow', 'aria-hidden': 'true' }));

    const actions = [];
    let code = null, codePill = null;
    if (waiting && this.lanMode) {
      actions.push(h('button', { type: 'button', class: 'btn sm', onclick: () => { audio.init(); audio.sfx('click'); this.leave('host-end'); } }, '结束迎客'));
    } else if (waiting) {
      const roomCode = String(this.mp.roomCode);
      code = h('strong', { class: 'visit-code num', 'aria-label': `房间码 ${roomCode}` }, roomCode);
      codePill = h('div', { class: 'visit-code-pill' },
        h('span', { class: 'visit-code-pill-label' }, '房间码'),
        code);
      actions.push(h('button', {
        type: 'button', class: 'btn sm alt', 'data-visit-copy': '',
        onclick: async () => {
          audio.init(); audio.sfx('click');
          const mp = this.mp, generation = this._generation, value = mp?.roomCode;
          if (!value || !/^[0-9]{6}$/.test(String(value)) || mp?.peer) return;
          try {
            if (!navigator.clipboard?.writeText) throw new Error('clipboard-unavailable');
            await navigator.clipboard.writeText(String(value));
            if (this.mp !== mp || this._generation !== generation || mp.peer || this.mode !== 'hosting') return;
            feel.cue('ui_confirm');
            this.ui.toast('房间码已复制，发给朋友吧');
          } catch {
            if (this.mp !== mp || this._generation !== generation || mp.peer || this.mode !== 'hosting') return;
            const range = document.createRange();
            range.selectNodeContents(code);
            const selection = window.getSelection();
            selection?.removeAllRanges(); selection?.addRange(range);
            this.ui.toast('复制失败，房间码已选中，可长按复制', { kind: 'warn' });
          }
        },
      }, '复制邀请码'));
      actions.push(h('button', { type: 'button', class: 'btn sm', onclick: () => { audio.init(); audio.sfx('click'); this.leave('host-end'); } }, '结束迎客'));
    } else if (connectedHost) {
      actions.push(h('button', { type: 'button', class: 'btn sm alt', 'data-visit-chat': '', onclick: () => { audio.init(); audio.sfx('click'); this.ui.openInGameChat?.('room'); } }, '💬 对话'));
      actions.push(h('button', { type: 'button', class: 'btn sm alt', 'data-visit-interact': '', onclick: () => { audio.init(); audio.sfx('click'); this._openInteractPanel(); } }, '互动'));
      actions.push(h('button', { type: 'button', class: 'btn sm alt', 'aria-pressed': String(!!this._photoOn), onclick: () => { audio.init(); audio.sfx('click'); return (this._photoOn ? this.stopJointPhoto() : this.startJointPhoto()); } }, this._photoOn ? '退出合影' : '合影'));
      actions.push(h('button', { type: 'button', class: 'btn sm', onclick: () => { audio.init(); audio.sfx('click'); this.leave('host-end'); } }, '结束迎客'));
    } else if (connectedGuest) {
      actions.push(h('button', { type: 'button', class: 'btn sm alt', 'data-visit-chat': '', onclick: () => { audio.init(); audio.sfx('click'); this.ui.openInGameChat?.('room'); } }, '💬 对话'));
      actions.push(h('button', { type: 'button', class: 'btn sm alt', 'data-visit-interact': '', onclick: () => { audio.init(); audio.sfx('click'); this._openInteractPanel(); } }, '互动'));
      actions.push(h('button', { type: 'button', class: 'btn sm alt', 'data-visit-like': '', onclick: () => { audio.init(); audio.sfx('click'); this.sendLike(); } }, '点赞 ♡'));
      actions.push(h('button', { type: 'button', class: 'btn sm alt', 'aria-pressed': String(!!this._photoOn), onclick: () => { audio.init(); audio.sfx('click'); return (this._photoOn ? this.stopJointPhoto() : this.startJointPhoto()); } }, this._photoOn ? '退出合影' : '合影'));
      actions.push(h('button', { type: 'button', class: 'btn sm', onclick: async () => { audio.init(); audio.sfx('click'); if (await this.ui.confirm('回家', '结束这次做客，回到自己的家园？', '回家')) this.leave('guest-home'); } }, '回家'));
    } else {
      actions.push(h('button', { type: 'button', class: 'btn sm', 'data-visit-cancel': '', onclick: () => { audio.init(); audio.sfx('click'); this.leave('cancel'); } }, this.mode === 'joining' ? '取消连接' : '取消开门'));
    }
    if (this._photoOn) actions.push(h('button', { type: 'button', class: 'btn sm gold', 'data-visit-capture': '', onclick: () => { audio.init(); audio.sfx('click'); this.capturePhoto(); } }, '拍下这一刻'));

    const details = h('div', { class: 'visit-details', id: 'visit-room-details', role: 'group', 'aria-label': '联机详情', hidden: !this._presenceExpanded },
      h('div', { class: 'visit-details-head' },
        h('span', { class: `visit-role-badge is-${roleKey}` }, roleBadgeText),
        waiting && codePill),
      waiting && (lanWaiting ? h('p', { class: 'visit-details-note' }, '局域网直连进行中，不经过服务器，也不需要房间码。') : null),
      h('p', { class: 'visit-details-note' }, visitStatusLine(this.mode === 'joining' ? 'handshake' : waiting ? 'waiting' : (connectedHost || connectedGuest) ? 'connected' : 'idle')),
      connectedGuest && this._permissionNote(),
      h('div', { class: 'visit-details-actions', onkeydown: (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
        const idx = btns.indexOf(e.target?.closest?.('button'));
        if (idx < 0 || btns.length < 2) return;
        e.preventDefault(); audio.sfx('tab');
        btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
      } }, ...actions));
    const ae = globalThis.document?.activeElement;
    const hadToggleFocus = !!(ae && this.banner.contains?.(ae) && ae.classList?.contains?.('visit-presence-button'));
    const prevActIdx = (!hadToggleFocus && ae && this.banner.contains?.(ae))
      ? [...this.banner.querySelectorAll('.visit-details-actions button')].indexOf(ae.closest?.('button')) : -1;
    this.banner.replaceChildren(toggle, details);
    this.banner.classList.toggle('expanded', !!this._presenceExpanded);
    if (hadToggleFocus) toggle.focus?.({ preventScroll: true });
    else if (prevActIdx >= 0 && this._presenceExpanded) {
      const nextBtns = [...details.querySelectorAll('.visit-details-actions button:not(:disabled)')];
      nextBtns[Math.min(prevActIdx, nextBtns.length - 1)]?.focus?.({ preventScroll: true });
    }
    this._panelRender?.();
  }

  // —— 第 39 组：动作、共同活动、展示路线、集合、权限与本地纪念 ——
  _permissionNote() {
    const groups = permissionGroups();
    return h('div', { class: 'visit-permissions', 'data-visit-permissions': '' },
      h('strong', {}, '这次做客你能做'),
      h('p', {}, `可以直接：${groups.free.map(value => value.text).join('、')}`),
      h('p', {}, `需要主人发起：${groups.ask.map(value => value.text).join('、')}`),
      h('p', {}, `不会发生：${groups.denied.map(value => value.text).join('、')}`));
  }

  sendGesture(id) {
    const gesture = sanitizeGesture(id);
    if (!gesture) return;
    feel.cue('ui_confirm');
    this._gesture = gesture; this._gestureUntil = performance.now() + 2500;
    const item = GESTURES.find(value => value.id === gesture);
    if (item) this.ui.bubble({ name: '暖暖', text: `${item.emote} ${item.text}`, tone: '#ff8fb1', obj: this.town.player.root, life: 2.4, zone: this.town.zone });
  }

  sendActivity(id) {
    const activity = ACTIVITIES.find(value => value.id === id);
    if (!activity || (this.mode !== 'visiting' && this.mode !== 'hosting')) return;
    feel.cue('warm_chime');
    this.mp?.sendEmote(activity.emote); this._activity = activity.id;
    this.ui.toast(`已邀请${this._peerName()}${activity.name}`, { kind: 'quest', life: 3000 });
  }

  markTourPoint() {
    if (this.mode !== 'hosting' || this._memo?.key !== visitRecordKey() || !this.mp?.handshakeDone) return;
    const points = this._tour?.points || [];
    if (points.length >= TOUR_MAX_POINTS) { this.ui.toast('已标满四处，清空后可重新规划。', { kind: 'warn' }); return; }
    const point = { x: Math.round(this.town.pos.x * 10) / 10, z: Math.round(this.town.pos.z * 10) / 10, label: tourPointLabel(points.length) };
    if (this.town.zone !== 'home' || !inBackyard(point)) {
      this.ui.toast('走回后院的围栏内，再标记给朋友看的地方。');
      return;
    }
    if (points.some(p => Math.hypot(p.x - point.x, p.z - point.z) < 1.2)) {
      this.ui.toast('这里离已有标记太近，走远一点再标吧。');
      return;
    }
    const next = sanitizeTour({ points: [...points, point] });
    if (!next || next.points.length !== points.length + 1) return;
    feel.cue('ui_confirm');
    this._tour = next; S.homeTour = next;
    try { save(); } catch { /* 保存失败不影响本场 */ }
    sendVisitSnapshot(this);
    this.ui.toast(`已标记${point.label}，访客会看到这条路线`, { life: 2600 });
  }

  clearTour() {
    if (this.mode !== 'hosting' || this._memo?.key !== visitRecordKey() || !this.mp?.handshakeDone) return;
    this._tour = null; delete S.homeTour;
    try { save(); } catch { /* ignore */ }
    sendVisitSnapshot(this);
    if (this.town.moveTo?.visitTour) this.town.moveTo = null;
    this.ui.toast('展示路线已清空');
  }

  gather() {
    if (!this.mp?.handshakeDone) return null;
    if (!sameVisitArea(this)) { this.ui.toast('先和朋友走到同一个地方，再一起集合吧。'); return null; }
    const peer = this.avatar?.root.position;
    const plan = gatherPlan({ x: this.town.pos.x, z: this.town.pos.z }, peer ? { x: peer.x, z: peer.z } : null);
    if (!plan) { this.ui.toast('朋友还没站到后院，等一会儿再集合', { kind: 'warn' }); return null; }
    feel.cue('ui_confirm');
    if (!this._photoOn) this.startJointPhoto();
    this._visitHint(`已集合到中间点（相距 ${plan.spread} 米），镜头锁定在你们之间`, { kind: 'quest', life: 3200 });
    return plan;
  }

  _openInteractPanel(opts = {}) {
    if (!['hosting', 'visiting'].includes(this.mode) || this.ui.modals > 0 || !this.mp?.handshakeDone) return;
    if (!opts.onBack && this.ui._pendingModalBack) {
      opts = { ...opts, ...this.ui._pendingModalBack };
      this.ui._pendingModalBack = null;
    }
    const { ui, town, mp, _generation: generation } = this;
    const host = this.mode === 'hosting';
    const current = () => generation === this._generation && mp === this.mp && mp.handshakeDone &&
      this._memo?.key === visitRecordKey() && !modal.veil._closed;
    const note = text => h('p', { class: 'visit-note' }, text);
    const section = (title, ...nodes) => h('section', { class: 'visit-interact-section' }, h('h3', {}, title), nodes);
    const action = (label, attr, id, perform, disabled = false) => h('button', {
      type: 'button', class: 'visit-choice', [attr]: id, disabled,
      onclick: event => {
        if (!current() || !event.currentTarget.isConnected || event.currentTarget.closest('[inert]')) return;
        audio.init(); audio.sfx('click');
        perform();
      },
    }, label);
    const exit = fn => () => { modal.close(true); fn(); };
    const room = visitRoomControls(this, { action, exit, note });
    const gestures = h('div', { class: 'visit-gestures', onkeydown: navigateButtonGrid },
      GESTURES.map(item => action(item.text, 'data-visit-gesture', item.id, exit(() => this.sendGesture(item.id)))));
    const messages = h('div', { class: 'visit-emotes', onkeydown: navigateButtonGrid },
      EMOTES.map(item => action(item.text, 'data-visit-emote', item.id, () => {
        if (Date.now() < this._emoteCooldown) { ui.toast('上一句话刚说完，请稍等。'); return; }
        modal.close(true); this.sendEmote(item.id);
      })));
    const activities = h('div', { class: 'visit-activities', onkeydown: navigateButtonGrid },
      ACTIVITIES.map(item => action('邀请' + item.name, 'data-visit-activity', item.id, exit(() => this.sendActivity(item.id)))),
      host && action('集合取景', 'data-visit-gather', '', exit(() => this.gather())),
      action('房间对话', 'data-visit-interact-chat', '', exit(() => {
        ui.withBack(() => this._openInteractPanel({ ...opts, focusSelector: '[data-visit-interact-chat]' }),
          '做客互动', () => ui.openInGameChat?.('room'));
      })));
    const tourList = h('div', { class: 'visit-tour', onkeydown: navigateButtonGrid });
    const walk = (point, index) => {
      if (!current() || this._tour?.points[index] !== point) return;
      if (town.zone !== 'home' || this._photoOn || town.photoOn || town.decor?.active || this.game.busy) {
        ui.toast('回到后院并退出取景，再去参观。'); return;
      }
      if (!inBackyard(point)) {
        ui.toast('这个标记不在当前后院里。'); return;
      }
      modal.close(true);
      town.moveTo = { x: point.x, z: point.z, reach: .85, stuck: 0, visitTour: true };
      ui.toast('前往' + tourPointLabel(index) + '，手动移动可以接管。');
    };
    const refreshTour = () => {
      const points = this._tour?.points || [];
      const locations = points.map((point, i) => action(
        tourPointLabel(i) + ' · ' + Math.round(Math.hypot(point.x - town.pos.x, point.z - town.pos.z)) + ' 米',
        'data-visit-walk', i, () => walk(point, i)));
      const clear = async () => {
        const before = this._tour;
        const yes = await ui.confirm('清空展示路线？', '访客也将看不到这 ' + points.length + ' 个标记。', '清空路线', { focusCancel: true });
        if (yes && current() && before === this._tour) { this.clearTour(); refreshTour(); }
      };
      tourList.replaceChildren(note(points.length ? '选择一站，沿后院小路走过去。'
        : host ? '站在喜欢的地方标记。最多四处，访客可选站参观。' : '等主人在后院标记想给你看的地方。'),
        ...locations, ...(host ? [
          action('标记当前位置', 'data-visit-mark-tour', '', exit(() => this.markTourPoint()), points.length >= TOUR_MAX_POINTS),
          action('清空路线', 'data-visit-clear-tour', '', clear, !points.length),
        ] : []));
    };
    refreshTour();
    const local = readVisitRecords(), entries = local && visitEntries(local);
    const groups = permissionGroups();
    const body = h('div', { class: 'visit-interact-panel', 'data-visit-panel': '' },
      h('div', { class: 'visit-head' }, h('h2', {}, host ? '迎客互动' : '做客互动'), h('b', {}, host ? this._peerName() + '来我家' : this._peerName() + '的家')),
      section('小屋参观', room.row),
      section('动作', gestures),
      section('一起做点什么', activities, note('点选后邀请对方，合影取景时可单独保存。')),
      section('展示路线', tourList),
      section('一句话招呼', messages),
      section('最近来客', entries?.book.length ? h('ul', { class: 'visit-book' }, entries.book) :
        note(local ? '还没有来访记录。' : '本机记录暂时无法读取。')),
      entries?.souvenirs.length > 0 && section('带回来的纪念', h('ul', { class: 'visit-souvenirs' }, entries.souvenirs)),
      entries?.cards.length > 0 && section('只读合影卡', h('ul', { class: 'visit-cards' }, entries.cards)),
      section('权限', note('可以直接 · ' + groups.free.map(item => item.text).join('、')),
        note('需要主人发起 · ' + groups.ask.map(item => item.text).join('、')),
        note('不会发生 · ' + groups.denied.map(item => item.text).join('、'))));
    const modal = ui.modal(body, { cls: 'live-modal visit-interact-modal', ribbon: '串门',
      onBack: opts.onBack, backLabel: opts.backLabel, onClose: () => { this._interactPanel = null; } });
    modal.refreshTour = refreshTour;
    modal.refreshInterior = room.refresh;
    modal.syncDelivery = room.sync;
    this._interactPanel = modal;
    if (opts.focusSelector) body.querySelector(opts.focusSelector)?.focus();
    return modal;
  }

  _openEmoteWheel(opts) { return this._openInteractPanel(opts); }
}
