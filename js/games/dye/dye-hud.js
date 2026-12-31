// 奇想染坊 · 对局 HUD
// 跨端布局：
// 1. 顶部三分法（左上实时战况与目标 / 正中阶段与倒计时 / 右上布料雷达小地图）
// 2. 底部安全走廊船坞（液态染料槽 + 机关互动胶囊 + 工具快捷槽，紧贴底边不挡中心角色）
// 3. 触屏人体工学（左下移动摇杆 + 右下拇指扇形弧「喷！」与「冲刺」）
import { h } from '../../core/util.js'; import { audio } from '../../core/audio.js';
import { TOOLS, PLAYER_TOOLS, PALETTE, MATCH, DEFENSE_ZONES, TOOL_COUNTERS, colorOf, FIELD, CANYON, canyonCrossingAt, dyeMapOf } from '../../shared/dye.js';
import { buzz } from '../../ui/press-feedback.js';
import { teamScores } from '../../shared/dye-teams.js';
import { DEFENSE_POSTS, GUARD_DUTY } from '../../shared/dye-patrol.js';
import { dyeItem3dIcon } from '../../core/icons.js';
import { gameQuitButton } from '../../ui/components/game-quit.js';
import { svg } from '../../ui/components/svg.js';
import { dyeArt, dyeToolNames } from './dye-hud-art.js';

const itemActions = { bomb: '投球', boot: '跳跃', star: '喷彩', shield: '护盾' };
const coarse = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

// 第 7 组第 3 项：8 种个人色不只靠颜色区分——每个玩家额外带一个固定符号与纹样，
// 图例、结算和小地图位置点都用同一套，常见色觉差异下也能分清谁是谁。
export const DYE_MARKS = [
  { sym: '●', pat: 'solid', label: '实心圆' },
  { sym: '▲', pat: 'tri', label: '三角' },
  { sym: '■', pat: 'square', label: '方块' },
  { sym: '◆', pat: 'diamond', label: '菱形' },
  { sym: '★', pat: 'star', label: '五角星' },
  { sym: '✦', pat: 'spark', label: '四角星' },
  { sym: '✚', pat: 'cross', label: '十字' },
  { sym: '◈', pat: 'ring', label: '空心菱形' },
];
export const dyeMark = (i) => DYE_MARKS[(((i | 0) - 1) % DYE_MARKS.length + DYE_MARKS.length) % DYE_MARKS.length];

export function createDyeHud(o) {
  const els = {};
  const initTouch = coarse();
  const root = h('div', { class: 'dye-hud' + (initTouch ? ' touch' : '') });
  // 被抢时全屏边缘闪一下：短暂提示，不遮挡布面
  els.lostPulse = h('div', { class: 'dye-lost-pulse' });
  // 第 7 组第 8 项：奇想涌动充能条
  els.skill = h('div', {
    class: 'dye-skill bento-tile hide', 'data-dye-skill': '', role: 'button', tabindex: '-1',
    onclick: () => { if (els.skill.classList.contains('ready')) o.onSurge?.(); }, onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && els.skill.classList.contains('ready')) { e.preventDefault(); o.onSurge?.(); } },
  }, h('i', {}), h('span', {}, '奇想涌动'));
  // 两个常驻动作与独立事件提示分开。非居民对局不渲染本机专属技能。
  if (o.skills) {
    els.skillName = h('span', { class: 'dye-signal-label' });
    els.skillTime = h('em', { class: 'dye-surge-badge' });
    els.toolSkill = h('button', {
      type: 'button', class: 'dye-signal bento-tile', 'data-dye-tool-skill': '',
      onclick: () => o.onToolSkill?.(),
    }, els.skillName, els.skillTime);
    els.signalLabel = h('span', { class: 'dye-signal-label' }, '中场喷泉');
    els.signalHint = h('em', { class: 'dye-surge-badge' });
    els.signal = h('button', {
      type: 'button', class: 'dye-signal bento-tile', 'data-dye-signal': 'idle',
      title: '第 45 秒后，在中场涂色领先并靠近中心，开启 12 秒自动喷泉。每局两次。',
      onclick: () => o.onUltraSignal?.(),
    }, els.signalLabel, els.signalHint);
  }
  // 第 8 组第 3 项：队内标点层
  els.pingLayer = h('div', { class: 'dye-pings', 'data-dye-pings': '' });

  // —— 顶部正中：阶段 / 倒计时 / 视角与离开 ——
  const phaseLabel = (name) => (o.mode === 'defense' && name === '抢占布料' ? '守护布料' : name);
  els.phase = h('div', { class: 'dye-phase bento-tile' }, o.mode === 'pattern' ? '合作印花' : phaseLabel('抢占布料'));
  els.timer = h('div', { class: 'dye-timer num bento-tile' }, '3:00');
  els.event = h('div', { class: 'dye-event bento-stat-bar hide' });
  // 与小镇、游乐园同款左下角圆形对话钮
  els.chat = h('button', {
    type: 'button', class: 'ig-chat-pill dye-chat-pill', 'data-dye-chat': '', title: '局内对话', 'aria-label': '局内对话',
    onclick: () => o.onChat?.(),
  }, h('span', { class: 'ig-chat-ico', 'aria-hidden': 'true' }, svg('chat')), h('small', { class: 'dye-caption' }, '聊天'));
  els.tactical = h('button', {
    type: 'button', class: 'dye-icon-btn bento-tile', title: '战术视角（Tab）', 'aria-label': '战术视角', 'aria-pressed': 'false',
    onclick: () => o.onTactical?.(),
  }, dyeArt('map'), h('small', { class: 'dye-caption' }, '战术'), h('em', { class: 'dye-key-badge' }, 'Tab'));
  // 与店铺同款右上角「Ⅱ 暂停」：点或按 Esc 先暂停再确认离开（联机时对局继续，文案在确认卡里说明）
  els.quit = gameQuitButton({ label: '暂停', ariaLabel: '暂停 / 离开染坊', title: '暂停 / 离开染坊（Esc）', onClick: () => o.onQuit?.() });
  const initMapDef = dyeMapOf(typeof o.mapTheme === 'function' ? o.mapTheme() : o.mapTheme);
  els.brandSub = h('span', { 'data-dye-map-label': initMapDef.id }, `${initMapDef.icon} ${initMapDef.name}`);
  els.top = h('div', { class: 'dye-top bento-stat-bar' },
    h('div', { class: 'dye-brand' }, h('b', {}, '奇想染坊'), els.brandSub),
    els.phase,
    els.timer,
    h('div', {
      class: 'dye-top-acts',
      onkeydown: (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
        const idx = btns.indexOf(e.target?.closest?.('button'));
        if (idx >= 0 && btns.length > 1) {
          e.preventDefault(); e.stopPropagation();
          btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus?.({ preventScroll: true }); audio.sfx('tab');
        }
      },
    }, els.tactical));

  // —— 顶部左上：实时涂地面积条 + 玩家排名图例 + 模式目标 ——
  els.objective = h('div', { class: 'dye-objective bento-tile hide' });
  els.gap = h('div', { class: 'dye-gap bento-tile hide' });
  if (o.onPatrol) {
    els.posts = DEFENSE_POSTS.map(({ name, id }) => h('span', {
      'data-dye-zone': id, title: name + '订单 · 染色至少 60%',
    }, h('b'), h('strong')));
    els.bar = h('div', { class: 'dye-post-status' }, ...els.posts);
    const command = (id) => h('button', {
      type: 'button', class: 'dye-signal bento-tile', 'data-dye-patrol': id, onclick: () => o.onPatrol(id),
    }, h('span', { class: 'dye-signal-label' }), h('em', { class: 'dye-surge-badge' }));
    els.changePost = command('swap');
    els.backup = command('call');
    els.credit = h('div', { class: 'dye-guard-credit', 'data-dye-credit': '' });
  } else {
    els.bar = h('div', { class: 'dye-bar bento-stat-bar' });
    els.legend = h('div', { class: 'dye-legend' });
  }
  if (o.onPen) {
    const pens = [['brush', '细笔补色', 'B', '补紫格'], ['eraser', '擦除溢色', 'H', '擦橘格']];
    els.pens = pens.map(([id, label, key, tip]) => h('button', {
      type: 'button', class: 'dye-signal bento-tile', 'data-dye-pen': id, 'aria-pressed': 'false',
      onclick: () => o.onPen(id),
    }, h('span', { class: 'dye-signal-label' }, label),
    h('em', { class: 'dye-surge-badge' }, coarse() ? tip : key + ' · ' + tip)));
    els.weaveLabel = h('span', { class: 'dye-signal-label' });
    els.weaveHint = h('em', { class: 'dye-surge-badge' });
    els.weave = h('button', {
      type: 'button', class: 'dye-signal bento-tile', 'data-dye-weave': '', hidden: true,
      onclick: () => o.onPen('brush'),
    }, els.weaveLabel, els.weaveHint);
  }
  els.scores = h('div', { class: 'dye-scores' }, els.bar, els.legend, els.gap, els.objective,
    els.credit ? h('div', { class: 'dye-field-skills' }, els.changePost, els.backup, els.credit) : null,
    o.skills ? h('div', { class: 'dye-field-skills' }, els.toolSkill, els.signal) : null,
    els.pens ? h('div', { class: 'dye-field-skills' }, ...els.pens, els.weave) : null);

  // —— 顶部右上：布料雷达小地图 ——
  // DH-3：布面本身就是 64×44 网格，小地图直接按原网格绘制，避免 16×12 压缩后丢掉窄桥和机关格。
  els.map = h('canvas', { class: 'dye-map', width: FIELD.cols, height: FIELD.rows, 'aria-label': '布料染色小地图' });
  const mapCaption = h('span', { class: 'dye-map-label' }, '放大');
  const toggleMapBig = () => {
    const big = els.mapWrap.classList.toggle('big');
    mapCaption.textContent = big ? '缩小' : '放大';
    els.mapWrap.setAttribute('aria-expanded', String(big)); audio.sfx('tab');
  };
  els.mapWrap = h('div', {
    class: 'dye-map-wrap bento-row-card',
    role: 'button',
    tabindex: '0',
    'aria-expanded': 'false',
    'aria-label': '布料全图雷达（点击放大或缩小）',
    title: '按 Tab 切换全场俯视；触屏点一下放大/缩小',
    onclick: toggleMapBig,
    onkeydown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleMapBig();
      }
    },
  }, els.map, mapCaption);

  // —— 底部中央船坞：液态染料槽 + 机关互动键 + 工具切换栏 ——
  els.inkFill = h('i');
  els.inkNum = h('b', {}, String(MATCH.inkMax));
  els.inkLabel = h('span', {}, '染料已满');
  els.ink = h('div', {
    class: 'dye-ink', role: 'meter', 'aria-label': '染料余量',
    'aria-valuemin': '0', 'aria-valuemax': MATCH.inkMax, 'aria-valuenow': MATCH.inkMax,
    title: `停喷 ${MATCH.idleAfter} 秒回墨提速，松开喷涂站在己方颜色上可更快补给`,
  }, h('div', { class: 'dye-reservoir', 'aria-hidden': 'true' }, els.inkFill), els.inkLabel, els.inkNum);
  els.machine = h('button', {
    type: 'button', class: 'dye-machine btn alt bento-tile', disabled: true,
    onclick: () => o.onInteract?.(),
  }, '靠近机关 · F / 点击启动');
  // 鼠标按住桌面机关条也算按住拉

  const ac = new AbortController();
  let machineBtnHolding = false;
  els.machine.addEventListener('pointerdown', () => {
    machineBtnHolding = true;
    o.onInteractHold?.(true);
  }, { signal: ac.signal });
  const releaseMachineBtn = () => {
    if (!machineBtnHolding) return;
    machineBtnHolding = false;
    o.onInteractHold?.(false);
  };
  window.addEventListener('pointerup', releaseMachineBtn, { signal: ac.signal });
  window.addEventListener('pointercancel', releaseMachineBtn, { signal: ac.signal });
  els.dockStatus = h('div', { class: 'dye-dock-status' }, els.ink, els.machine);
  // 桌面道具栏：捡到东西才出现
  els.itemIcon = h('img', { alt: '', draggable: 'false' });
  els.itemName = h('span');
  els.itemSlot = h('div', { class: 'dye-itemslot bento-tile hide' }, els.itemIcon, els.itemName, h('kbd', {}, 'G'));

  els.tools = h('div', { class: 'dye-tools', 'aria-label': '染色工具栏（数字键 1-4 切换）', onkeydown: (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const btns = [...els.tools.querySelectorAll('.dye-tool:not(.hide):not(:disabled)')]; const idx = btns.indexOf(e.target?.closest?.('.dye-tool')); if (idx < 0 || btns.length < 2) return; e.preventDefault(); const next = btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]; next.focus({ preventScroll: true }); next.click(); } });
  els.toolBtns = {};
  for (const id of [...PLAYER_TOOLS, 'stamp']) {
    const def = TOOLS[id];
    const btn = h('button', {
      type: 'button', class: 'dye-tool bento-tile' + (id === 'stamp' ? ' stamp hide' : ''), 'data-tool': id,
      'aria-label': `${def.name}：${def.hint}`, title: `${def.name}（按键 ${def.key}）\n${def.hint}${TOOL_COUNTERS[id] ? `\n克制：${TOOLS[TOOL_COUNTERS[id]].name}` : ''}`,
      onclick: () => o.onTool?.(id),
    }, dyeArt(id), h('span', {}, dyeToolNames[id]), h('em', {}, def.key));
    els.toolBtns[id] = btn;
    els.tools.append(btn);
  }
  // DI-6：PC 底部只显示当前可用的 2–3 个键：常驻“左键喷染”，靠近可用机关时换成 F、涌动攒满时换成空格，平时显示移动与换工具
  const pcKey = (k, key, label) => h('span', { 'data-pc-key': k }, h('kbd', {}, key), label);
  els.pcKeys = {
    move: pcKey('move', 'WASD', '移动'), paint: pcKey('paint', '左键', '喷染'), sprint: pcKey('sprint', 'Shift', '冲刺'),
    tool: pcKey('tool', '1-3', '工具'), machine: pcKey('machine', '按住F', '机关'), surge: pcKey('surge', '空格', '爆发'),
    ping: pcKey('ping', '按住Q', '标点'), zoom: pcKey('zoom', '滚轮', '缩放'), stamp: pcKey('stamp', '4', '印章'),
  };
  els.pcHint = h('div', { class: 'dye-pc-keys' }, ...Object.values(els.pcKeys));
  const pcCtx = { machine: false, surge: false, stamp: false };
  const syncPcKeys = () => {
    const show = new Set(['paint']);
    if (pcCtx.stamp) show.add('stamp');
    if (pcCtx.machine) show.add('machine');
    if (pcCtx.surge) show.add('surge');
    for (const k of ['move', 'tool']) if (show.size < 3) show.add(k);
    for (const [k, el] of Object.entries(els.pcKeys)) el.hidden = !show.has(k);
  };
  syncPcKeys();
  els.pwheel = h('div', { class: 'dye-pwheel bento-row-card hide' },
    h('i', { class: 'bento-tile', 'data-pick': 'paint' }, '🎨 来这里染'), h('i', { class: 'bento-tile', 'data-pick': 'guard' }, '🛡 守这里'), h('i', { class: 'bento-tile', 'data-pick': 'bridge' }, '🌉 去过河'));
  els.bottom = h('div', { class: 'dye-bottom bento-row-card' }, els.dockStatus, els.itemSlot, els.tools, els.pcHint);

  // —— 触屏控制器（参考 MOBA 手游布局）：左侧固定摇杆；右下大攻击键 + 一圈技能键 ——
  // 只有一个固定摇杆：左侧移动区是扩大后的命中区，但方向始终以固定摇杆圆心为原点，
  // 不再把手指落点当成第二个随手摇杆，避免两个摇杆的手感冲突。
  // 所有按键由同一触控层按 pointerId 分开跟踪，不依赖 setPointerCapture：一根手指松开或被系统打断只影响它自己按着的那个键。
  const pbtn = (cls, act, icon, label, extra = {}) => h('button', { type: 'button', class: 'dye-pbtn bento-tile ' + cls, 'data-act': act, 'aria-label': extra.aria || label, ...extra.attrs },
    typeof icon === 'string' ? h('b', { 'aria-hidden': 'true' }, icon) : icon, h('small', {}, label), h('i', { class: 'dye-cd', 'aria-hidden': 'true' }), h('s', { class: 'dye-ripple', 'aria-hidden': 'true' }));
  els.stickKnob = h('i');
  els.stick = h('div', { class: 'dye-stick', 'aria-hidden': 'true' }, els.stickKnob, h('small', { class: 'dye-caption' }, '移动'));
  els.moveZone = h('div', { class: 'dye-movezone', 'data-act': 'move', 'aria-hidden': 'true' }, els.stick);
  els.aimArrow = h('em', { class: 'dye-aim-arrow', 'aria-hidden': 'true' });
  els.fire = pbtn('dye-fire', 'fire', '喷！', '按住连染', { aria: '按住连续喷射染料，按住拖动可瞄准' });
  els.fire.append(els.aimArrow);
  els.sprint = pbtn('dye-sprint', 'sprint', dyeArt('sprint'), '冲刺', { aria: '按住冲刺，消耗染料' });
  els.tswap = pbtn('dye-tswap', 'swap', dyeArt('spray'), '换工具', { aria: '切换工具' });
  els.padMachine = pbtn('dye-pmachine', 'machine', '⚙️', '机关', { aria: '按住使用附近机关' });
  // 道具键：捡到才出现。水球按住瞄准、拖动改方向，松手投出；其余按一下就用
  els.padItem = pbtn('dye-pitem hide', 'item', '', '道具', { aria: '使用道具' });
  els.padItemIcon = h('img', { alt: '', draggable: 'false' });
  els.padItem.querySelector('b').append(els.padItemIcon);
  els.itemArrow = h('em', { class: 'dye-aim-arrow', 'aria-hidden': 'true' });
  els.padItem.append(els.itemArrow);
  els.padSurge = pbtn('dye-psurge', 'surge', '✨', '涌动', { aria: '释放奇想涌动' });
  if (!o.surgeAvailable) els.padSurge.classList.add('hide');
  els.pingBtn = pbtn('dye-pingbtn', 'ping', '📍', '标点', { aria: '给队友标点：点按=来这里染，按住拖动可选守这里/去过河' });
  // 进入狂欢阶段后开放，盖完切回原工具。
  els.padStamp = pbtn('dye-pstamp hide', 'stamp', dyeArt('stamp'), '印章', { aria: '巨型印章：在面前盖一大块' });
  els.pad = h('div', { class: 'dye-pad' }, els.pingBtn, els.padStamp, els.padItem, els.sprint, els.tswap, els.padMachine, els.padSurge, els.fire);
  els.touch = h('div', { class: 'dye-touch' + (initTouch ? ' on' : '') }, els.moveZone, els.pad);

  // —— 中央开局倒计时与轻量浮动提示 ——
  els.count = h('div', { class: 'dye-count' });
  els.toast = h('div', { class: 'dye-toast hide' });

  const announcements = h('div', { class: 'dye-announcements' }, els.top, els.event, els.toast);
  root.append(els.lostPulse, els.scores, announcements, els.mapWrap, els.quit, els.chat, els.bottom, els.touch, els.count, els.skill, els.pingLayer, els.pwheel);
  document.getElementById('ui')?.append(root);

  // —— 统一触控层：每根手指一个记录 { act, x0, y0 }，move/up 在 window 上按 pointerId 分发 ——

  const fingers = new Map();
  const ripple = (btn) => { btn.classList.remove('rip'); void btn.offsetWidth; btn.classList.add('rip'); };
  const press = (btn, on) => btn?.classList.toggle('held', !!on);
  const actBtn = { fire: els.fire, sprint: els.sprint, swap: els.tswap, machine: els.padMachine, item: els.padItem, surge: els.padSurge, ping: els.pingBtn, stamp: els.padStamp };
  const stickAt = (f, x, y) => {
    const r = els.stick.getBoundingClientRect(), R = Math.max(1, r.width / 2);
    let dx = (x - f.ox) / R, dy = (y - f.oy) / R;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    // 小于 12% 的抖动当作没推，避免手指放着不动时角色乱晃
    const dead = len < 0.12;
    els.stickKnob.style.transform = `translate(${dx * R * 0.46}px, ${dy * R * 0.46}px)`;
    // 镜头位于世界 +z：屏幕向上对应世界 -z，与 W/↑ 保持一致。
    o.onStick?.(dead ? 0 : dx, dead ? 0 : dy);
  };
  const pingPick = (dx, dy) => {
    if (Math.hypot(dx, dy) < 26) return 'paint';
    if (Math.abs(dy) >= Math.abs(dx)) return dy < 0 ? 'paint' : null;
    return dx > 0 ? 'bridge' : 'guard';
  };
  const release = (id, cancelled = false) => {
    const f = fingers.get(id);
    if (!f) return;
    fingers.delete(id);
    if (f.act === 'move') {
      els.stick.classList.remove('held'); els.stickKnob.style.transform = ''; o.onStick?.(0, 0);
    } else if (f.act === 'fire') {
      press(els.fire, false); els.fire.classList.remove('aiming'); o.onAim?.(null); o.onFire?.(false);
    } else if (f.act === 'sprint') {
      press(els.sprint, false); o.onSprint?.(false);
    } else if (f.act === 'machine') {
      press(els.padMachine, false); o.onInteractHold?.(false);
    } else if (f.act === 'item') {
      press(els.padItem, false); els.padItem.classList.remove('aiming'); o.onAim?.(null); o.onItemHold?.(false);
    } else if (f.act === 'ping') {
      press(els.pingBtn, false);
      els.pwheel?.classList.add('hide');
      if (!cancelled && f.pick) o.onPing?.(f.pick);
    } else press(actBtn[f.act], false);
  };
  const down = (e) => {
    if (e.pointerType === 'mouse' && e.button > 0) return;
    const target = e.target.closest?.('[data-act]');
    if (!target || !els.touch.contains(target)) return;
    const act = target.dataset.act;
    // 同一个键已被另一根手指按着：忽略新手指，不打断原来那根
    for (const f of fingers.values()) if (f.act === act) return;
    e.preventDefault();
    const f = { act, x0: e.clientX, y0: e.clientY, ox: e.clientX, oy: e.clientY, pick: null };
    fingers.set(e.pointerId, f);
    if (act === 'move') {
      const r = els.stick.getBoundingClientRect();
      // 固定摇杆：无论手指落在左侧移动区哪里，都以可视摇杆圆心计算方向。
      f.ox = r.left + r.width / 2;
      f.oy = r.top + r.height / 2;
      els.stick.classList.add('held');
      stickAt(f, e.clientX, e.clientY);
      return;
    }
    const btn = actBtn[act];
    if (btn?.classList.contains('off')) { ripple(btn); buzz(4); return; }
    press(btn, true); ripple(btn); buzz();
    if (act === 'fire') o.onFire?.(true);
    else if (act === 'sprint') o.onSprint?.(true);
    else if (act === 'swap') o.onTool?.('next');
    else if (act === 'machine') { o.onInteract?.(); o.onInteractHold?.(true); }
    else if (act === 'item') o.onItemHold?.(true);
    else if (act === 'surge') o.onSurge?.();
    else if (act === 'stamp') o.onTool?.('stamp');
    else if (act === 'ping') { f.pick = 'paint'; els.pwheel?.classList.remove('hide'); syncPingWheel('paint'); }
  };
  const syncPingWheel = (pick) => { for (const n of els.pwheel?.children || []) n.classList.toggle('on', n.dataset.pick === pick); };
  const move = (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    if (f.act === 'move') { stickAt(f, e.clientX, e.clientY); return; }
    if (f.act === 'fire') {
      // 按住喷射键往外拖 = 朝拖动方向瞄准（和 MOBA 技能键拖动施放一致），拖回中心恢复自动朝向
      const dx = e.clientX - f.x0, dy = e.clientY - f.y0, far = Math.hypot(dx, dy) > 22;
      els.fire.classList.toggle('aiming', far);
      if (far) els.aimArrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      o.onAim?.(far ? Math.atan2(dy, dx) : null);
    } else if (f.act === 'item') {
      const dx = e.clientX - f.x0, dy = e.clientY - f.y0, far = Math.hypot(dx, dy) > 18;
      els.padItem.classList.toggle('aiming', far);
      if (far) els.itemArrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      o.onAim?.(far ? Math.atan2(dy, dx) : null);
    } else if (f.act === 'ping') {
      f.pick = pingPick(e.clientX - f.x0, e.clientY - f.y0);
      syncPingWheel(f.pick);
    }
  };
  els.touch.addEventListener('pointerdown', down, { signal: ac.signal });
  window.addEventListener('pointermove', move, { signal: ac.signal, passive: true });
  window.addEventListener('pointerup', (e) => release(e.pointerId), { signal: ac.signal });
  window.addEventListener('pointercancel', (e) => release(e.pointerId, true), { signal: ac.signal });
  // 触屏上禁止整页被拖动/缩放、长按弹菜单，这些都会让系统抢走触点造成“断触”
  els.touch.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { signal: ac.signal, passive: false });
  els.touch.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: ac.signal });
  const releaseAll = () => { for (const id of [...fingers.keys()]) release(id, true); };
  // 切窗/失焦时松开所有输入；监听器随 HUD 一起销毁，避免每次进染坊累积
  window.addEventListener('blur', releaseAll, { signal: ac.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); }, { signal: ac.signal });
  const setCd = (btn, k, text = '') => {
    btn.style.setProperty('--cd', String(Math.max(0, Math.min(1, k))));
    btn.classList.toggle('cooling', k > 0);
    btn.querySelector('.dye-cd').textContent = text;
  };

  let mapClock = 0.4, cachedVersion = -1, landing = null;
  return {
    el: root,
    els,
    setObjective(text, summary = text) {
      if (els.objective.title === text && els.objective.textContent === summary) return;
      els.objective.textContent = summary || '';
      els.objective.title = text || '';
      els.objective.classList.toggle('hide', !text);
    },
    // info（可选）：{ near, secs, cooldown, name } —— 触屏机关键据此显示冷却扫光和名字
    setMachine(text, ready, show = true, info = null) {
      const next = show && ready ? info?.destination : null;
      if (next?.x !== landing?.x || next?.z !== landing?.z) mapClock = 0.4;
      landing = next;
      els.machine.style.display = show ? '' : 'none';
      els.machine.textContent = text;
      if (!ready && document.activeElement === els.machine) els.tools.querySelector('.dye-tool.on, .dye-tool')?.focus?.({ preventScroll: true });
      els.machine.disabled = !ready;
      els.machine.classList.toggle('ready', !!ready);
      const pm = els.padMachine;
      pm.classList.toggle('hide', !show);
      pm.setAttribute('aria-label', (text || '机关').replaceAll('按住 F ', '按住').replaceAll('按 F ', '点按'));
      pm.setAttribute('aria-disabled', String(!ready));
      pm.classList.toggle('off', !ready);
      pm.classList.toggle('ready', !!ready);
      pm.classList.toggle('far', !info?.near);
      const action = info?.near ? info.name || '机关' : '机关';
      pm.querySelector('small').textContent = action === '点按跳下' ? '跳下' : action;
      pm.querySelector('b').textContent = info?.verb || '⚙️';
      pm.classList.toggle('verb', !!info?.verb);
      pm.classList.toggle('riding', !!info?.riding);
      pm.style.setProperty('--hold', String(info?.hold ?? 0));
      setCd(pm, info?.secs && info?.cooldown ? info.secs / info.cooldown : 0, info?.secs ? String(info.secs) : '');
      if (pcCtx.machine !== (!!ready && show)) { pcCtx.machine = !!ready && show; syncPcKeys(); }
    },
    // 道具栏：kind 为空时收起；uses 大于 1 时显示还能用几次
    setItem(kind, def = null, uses = 0) {
      const on = !!kind;
      els.padItem.classList.toggle('hide', !on);
      els.itemSlot.classList.toggle('hide', !on);
      if (!on) return;
      const src = dyeItem3dIcon(kind);
      els.padItemIcon.src = src;
      els.itemIcon.src = src;
      const label = (itemActions[kind] || '使用') + (uses > 1 ? `×${uses}` : '');
      els.padItem.querySelector('small').textContent = label;
      els.padItem.setAttribute('aria-label', `使用${def?.name || '道具'}`);
      els.itemName.textContent = def?.name + (uses > 1 ? ` ×${uses}` : '');
    },
    setVisible(on) { root.classList.toggle('hide', !on); },
    // 标点是给队友看的：单人大乱斗没有队友，不占位置
    setPingAvailable(on) { els.pingBtn.classList.toggle('hide', !on); },
    setTouch(on) {
      const active = !!on;
      root.classList.toggle('touch', active);
      els.touch.classList.toggle('on', active);
    },
    setTime(t, duration = MATCH.duration) {
      const left = Math.max(0, duration - t);
      const s = Math.ceil(left);
      const low = left <= 10;
      const hurry = left <= 30 && left > 10;
      els.timer.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      els.timer.classList.toggle('low', low);
      els.timer.classList.toggle('hurry', hurry);
      els.timer.dataset.urgency = low ? 'critical' : hurry ? 'hurry' : 'normal';
    },
    setPhase(phase) {
      els.phase.textContent = phaseLabel(phase.name);
      els.phase.dataset.phase = phase.id;
      els.phase.title = phase.hint;
    },
    setPatrol(patrol) {
      if (!els.credit) return;
      const { session, lead, post } = patrol;
      const zones = session.match.defense.zones;
      const next = DEFENSE_POSTS[(post + 1) % DEFENSE_POSTS.length];
      const away = patrol.active ? patrol.duty.get(patrol.helper.i) : -1;
      const eta = Math.ceil((patrol.active ? patrol.until : patrol.readyAt) - session.time);
      const wait = Math.ceil(Math.max(patrol.swapAt, patrol.until) - session.time);
      const touch = root.classList.contains('touch');
      const label = (button, text, badge, disabled) => {
        if (button.firstChild.textContent !== text) button.firstChild.textContent = text;
        if (button.lastChild.textContent !== badge) button.lastChild.textContent = badge;
        if (button.disabled !== disabled) button.disabled = disabled;
      };
      els.posts.forEach((box, i) => {
        const title = (i + 1) + (i === post ? ' · 我' : i === away ? ' · 离岗' : ' · 居民');
        const percent = zones[i] + '%';
        if (box.firstChild.textContent !== title) box.firstChild.textContent = title;
        if (box.lastChild.textContent !== percent) box.lastChild.textContent = percent;
        box.classList.toggle('mine', i === post);
        box.classList.toggle('weak', zones[i] < 60);
      });
      label(els.changePost, `换防 → ${next.id + 1}号`, wait > 0 ? wait + '秒后换' : (touch ? '' : 'H · ') + next.name, wait > 0);
      label(els.backup, patrol.active ? '增援中' : '呼叫增援', eta > 0 ? eta + '秒' : (touch ? '支援 8 秒' : 'B · 8秒'), eta > 0);
      els.backup.classList.toggle('claimed', patrol.active);
      els.backup.classList.toggle('surge', zones[post] < 60 && eta <= 0);
      const credit = patrol.qualified ? '已达标 · 驱散 ' + lead.guards + ' 只'
        : `喷涂 ${lead.onDuty}/${GUARD_DUTY.seconds} 或驱散 ${lead.guards}/${GUARD_DUTY.enemies}`;
      if (els.credit.textContent !== credit) els.credit.textContent = credit;
      els.credit.classList.toggle('qualified', patrol.qualified);
    },
    setAbilities(tool, remaining, signal, active, exhausted) {
      if (!els.toolSkill) return;
      const touch = root.classList.contains('touch');
      const ready = remaining <= 0;
      const caption = ready ? (touch ? '点按释放' : 'B 释放') : `${Math.ceil(remaining)}秒`;
      const hint = active ? '持续中' : signal || (touch ? '开启' : 'H 开启');
      if (els.skillName.textContent !== tool.title) {
        els.skillName.textContent = tool.title;
        els.toolSkill.title = tool.desc;
      }
      if (els.skillTime.textContent !== caption) els.skillTime.textContent = caption;
      els.toolSkill.disabled = !ready;
      els.toolSkill.dataset.ready = String(ready);
      const label = active ? signal : '中场喷泉';
      if (els.signalLabel.textContent !== label) els.signalLabel.textContent = label;
      if (els.signalHint.textContent !== hint) els.signalHint.textContent = hint;
      els.signal.disabled = active || exhausted;
      els.signal.dataset.dyeSignal = active ? 'active' : signal ? 'idle' : 'ready';
      els.signal.classList.toggle('claimed', active);
      els.signal.classList.toggle('surge', !signal);
    },
    // 事件条：图标 + 名称 + 剩余秒数 + 一条统一时长的进度条（第 7 组第 4 项）
    setEvent(text, tone = '', opts = null) {
      if (!text && els.event.classList.contains('hide')) return;
      if (text && !tone && !opts && els.event.firstElementChild?.textContent === text && els.event.childElementCount === 1) return;
      if (!text) { els.event.classList.add('hide'); els.event.replaceChildren(); return; }
      const remain = opts && Number.isFinite(opts.remain) ? Math.max(0, opts.remain) : null;
      els.event.className = 'dye-event bento-stat-bar' + (tone ? ' ' + tone : '');
      // 原生 replaceChildren 会把 null 写成文字 "null"，必须先剔除空项
      els.event.replaceChildren(...[
        h('span', { class: 'dye-event-main' }, text),
        remain === null ? null : h('em', { class: 'dye-event-remain', 'data-remain': remain.toFixed(1) }, `${Math.ceil(remain)}s`),
        remain === null ? null : h('i', { class: 'dye-event-bar', style: { '--k': String(Math.min(1, remain / 20)) } }),
      ].filter(Boolean));
    },
    setScores(players, counts, order = null) {
      if (els.posts) return;
      const total = FIELD.cols * FIELD.rows;
      const myIdx = o.localIndex?.() ?? 1;
      const rows = [...players].sort((a, b) => (counts[b.i] || 0) - (counts[a.i] || 0));
      // 第 8 组第 1/2 项：双队模式先给两段队伍主条，个人贡献降到次级；同队带统一队标与边缘纹样
      if (o.mode === 'teams') {
        const scores = teamScores(players, counts, order);
        const c1 = scores[1], c2 = scores[2];
        const extra = order ? order.zones.reduce((n, z) => n + z.blank + z[1] + z[2], 0) * .5 : 0;
        const p1 = c1 / (total + extra) * 100, p2 = c2 / (total + extra) * 100;
        els.bar.classList.add('is-teams');
        els.bar.replaceChildren(
          h('i', { class: 'team t1', style: { width: p1 + '%' }, title: `🌸 樱花队 ${p1.toFixed(1)}%` }, p1 >= 10 ? `${Math.round(p1)}%` : ''),
          h('i', { class: 'team t2', style: { width: p2 + '%' }, title: `☁️ 晴空队 ${p2.toFixed(1)}%` }, p2 >= 10 ? `${Math.round(p2)}%` : ''),
        );
        els.legend.classList.toggle('many', rows.length > 4);
        els.legend.classList.add('teams');
        els.legend.replaceChildren(
          h('span', { class: 'dye-team-row bento-tile t1' + (c1 > c2 ? ' lead' : '') },
            h('b', {}, '🌸 樱花队'), h('em', {}, order ? `${c1}分` : `${p1.toFixed(1)}%`)),
          h('span', { class: 'dye-team-row bento-tile t2' + (c2 > c1 ? ' lead' : '') },
            h('b', {}, '☁️ 晴空队'), h('em', {}, order ? `${c2}分` : `${p2.toFixed(1)}%`)),
          ...rows.map((p) => {
            const pct = ((counts[p.i] || 0) / total) * 100;
            const isMe = p.i === myIdx;
            const mark = dyeMark(p.i);
            const team = p.team === 2 ? 2 : 1;
            return h('span', {
              class: 'dye-chip bento-tile team t' + team + (p.isBot ? ' bot' : '') + (isMe ? ' me' : ''),
              'data-team': String(team), 'data-mark': mark.pat, title: `${mark.label} · ${pct.toFixed(1)}%`,
            },
            h('i', { class: 'dye-mark', 'data-pattern': mark.pat, style: { background: colorOf(p.i) } }, mark.sym),
            h('b', {}, p.name),
            h('em', {}, `${pct.toFixed(1)}%`));
          }));
        return;
      }
      els.bar.classList.remove('is-teams');
      els.legend.classList.remove('teams');
      els.bar.replaceChildren(...rows.map((p) => {
        const pct = ((counts[p.i] || 0) / total) * 100;
        return h('i', { style: { width: pct + '%', background: colorOf(p.i) }, title: `${p.name} ${pct.toFixed(1)}%` }, pct >= 12 ? `${Math.round(pct)}%` : '');
      }));
      els.legend.classList.toggle('many', rows.length > 4);
      els.legend.replaceChildren(...rows.map((p) => {
        const pct = ((counts[p.i] || 0) / total) * 100;
        const isMe = p.i === myIdx;
        const mark = dyeMark(p.i);
        return h('span', { class: 'dye-chip bento-tile' + (p.isBot ? ' bot' : '') + (isMe ? ' me' : ''), 'data-mark': mark.pat, title: `${mark.label} · ${pct.toFixed(1)}%` },
          h('i', { class: 'dye-mark', 'data-pattern': mark.pat, style: { background: colorOf(p.i) } }, mark.sym),
          h('b', {}, (o.mode === 'teams' ? (p.team === 1 ? '🌸 ' : p.team === 2 ? '☁️ ' : '') : '') + p.name),
          h('em', {}, `${pct.toFixed(1)}%`));
      }));
    },
    setGap(gapPct, behind, orderGap = null) {
      const v = Math.abs(gapPct);
      if (v < 4) { els.gap.classList.add('hide'); return; }
      els.gap.classList.remove('hide');
      els.gap.classList.toggle('behind', !!behind);
      if (orderGap !== null) {
        els.gap.textContent = `${behind ? '落后' : '领先'} ${orderGap} 分`;
        return;
      }
      els.gap.textContent = behind ? `落后 ${v.toFixed(1)}%${v >= 6 ? ' · 染料补给加速' : ''}` : `领先 ${v.toFixed(1)}%`;
    },
    pingWheel(st) {
      if (!els.pwheel) return;
      els.pwheel.classList.toggle('hide', !st?.open);
      for (const n of els.pwheel.children) n.classList.toggle('on', n.dataset.pick === st?.pick);
    },
    pulseLost() {
      els.lostPulse.classList.remove('on');
      void els.lostPulse.offsetWidth;
      els.lostPulse.classList.add('on');
    },
    // 第 8 组第 3 项：在布面浮出一个队友标点，2.6 秒后自己消失
    ping(def, rx, rz, name) {
      if (!def || !els.pingLayer) return;
      const node = h('div', {
        class: 'dye-ping bento-tile',
        style: { left: (rx * 100).toFixed(2) + '%', top: (rz * 100).toFixed(2) + '%', '--ping': def.color },
        title: name + '：' + def.label,
      }, h('b', {}, def.icon), h('span', {}, name), h('em', {}, def.label));
      els.pingLayer.append(node);
      setTimeout(() => node.classList.add('out'), 1900);
      setTimeout(() => node.remove(), 2600);
    },
    chatBubble(rx, rz, name, text, color = '#ff8fb1') {
      if (!els.pingLayer || !text) return;
      const node = h('div', {
        class: 'dye-ping dye-chat-bubble bento-tile',
        style: { left: (rx * 100).toFixed(2) + '%', top: (rz * 100).toFixed(2) + '%', '--ping': color },
      }, h('b', {}, '💬'), h('span', {}, name), h('em', {}, text));
      els.pingLayer.append(node);
      setTimeout(() => node.classList.add('out'), 3000);
      setTimeout(() => node.remove(), 3600);
    },
    // 第 7 组第 8 项：充能进度 + 满了/激活中的强调
    setSkill(charge, max, on = false, left = 0) {
      if (!els.skill) return;
      const k = Math.max(0, Math.min(1, (charge || 0) / (max || 100)));
      const ready = !on && k >= 1;
      if (!ready && document.activeElement === els.skill) els.tools.querySelector('.dye-tool.on:not(.hide), .dye-tool:not(.hide)')?.focus?.({ preventScroll: true });
      els.skill.classList.toggle('hide', !on && !charge);
      els.skill.classList.toggle('ready', ready); els.skill.setAttribute('tabindex', ready ? '0' : '-1');
      els.skill.classList.toggle('on', !!on);
      if (pcCtx.surge !== (!on && k >= 1)) { pcCtx.surge = !on && k >= 1; syncPcKeys(); }
      els.skill.querySelector('i').style.transform = `scaleX(${on ? Math.min(1, left / 3) : k})`;
      // 触屏涌动键：没充满时显示充能进度（反向扫光），满了亮起
      const ps = els.padSurge;
      ps.classList.toggle('ready', !on && k >= 1);
      ps.classList.toggle('active', !!on);
      ps.classList.toggle('off', !(!on && k >= 1));
      ps.style.setProperty('--surge', String(on ? 1 : k));
      els.fire.style.setProperty('--surge', String(on ? 1 : k));
      els.fire.classList.toggle('surge-ready', !on && k >= 1);
      els.fire.classList.toggle('surge-active', !!on);
      setCd(ps, on ? 0 : 1 - k, on ? `${Math.ceil(left)}s` : k >= 1 ? '' : `${Math.round(k * 100)}%`);
      els.skill.querySelector('span').textContent = on ? `涌动 ${Math.ceil(left)}s` : k >= 1 ? (root.classList.contains('touch') ? '点这里放奇想涌动' : '按空格（或 R）或点这里放奇想涌动') : '奇想涌动 ' + Math.round(k * 100) + '%';
    },

    setInk(v, state, label) {
      const k = Math.max(0, Math.min(1, v / MATCH.inkMax));
      const amount = String(Math.floor(Math.max(0, Math.min(MATCH.inkMax, v))));
      if (els.inkNum.textContent !== amount || els.inkLabel.textContent !== label) {
        els.inkNum.textContent = amount;
        els.inkLabel.textContent = label;
        els.ink.setAttribute('aria-valuenow', amount);
        els.ink.setAttribute('aria-valuetext', amount + ' / ' + MATCH.inkMax + '，' + label);
      }
      els.inkFill.style.transform = `scaleY(${k})`;
      els.ink.classList.toggle('low', state === 'low');
      els.ink.classList.toggle('resting', state === 'refill');
      els.fire.style.setProperty('--ink', String(k));
      els.fire.classList.toggle('low', state === 'low');
      els.sprint.classList.toggle('off', v < MATCH.sprintMinimum || state === 'star');
    },
    setWeave(visible, swatch) {
      if (!els.weave) return;
      els.weave.hidden = !visible;
      for (const pen of els.pens) pen.hidden = visible;
      if (!visible) return;
      const label = !swatch ? '换色合绣' : !swatch.target ? '再绣一幅' : swatch.paused ? '继续合绣' : '暂停合绣';
      els.weaveLabel.textContent = (coarse() ? '' : 'B · ') + label;
      els.weaveHint.textContent = swatch ? `绣完 ${swatch.rounds} 幅 · 原稿满分` : '可选 · 保留原稿和分数';
      if (!swatch) return;
      root.classList.add('dye-weaving');
      els.fire.firstChild.textContent = '绣';
      els.fire.querySelector('small').textContent = '按住换色';
      els.fire.setAttribute('aria-label', '靠近红格按住换色');
    },
    setPen(id) {
      if (!els.pens) return;
      for (const pen of els.pens) pen.setAttribute('aria-pressed', String(pen.dataset.dyePen === id));
      const label = id === 'brush' ? '补' : id === 'eraser' ? '擦' : '喷！';
      els.fire.firstChild.textContent = label;
      const action = id === 'spray' ? '按住连染' : `按住${label}色`;
      els.fire.querySelector('small').textContent = action;
      els.fire.setAttribute('aria-label', id === 'spray' ? '按住连续喷射染料，按住拖动可瞄准' : action);
    },
    setTool(id) {
      if (dyeToolNames[id] && els.tswap.dataset.equipped !== id) {
        els.tswap.dataset.equipped = id;
        els.tswap.firstChild.replaceWith(dyeArt(id));
        els.tswap.setAttribute('aria-label', `切换工具，当前为${TOOLS[id].name}`);
      }
      for (const [key, btn] of Object.entries(els.toolBtns)) { btn.classList.toggle('on', key === id); btn.setAttribute('aria-pressed', String(key === id)); }
    },
    // 剩余时间跟随对局，暂停时也暂停扫光。
    cooldown(act, left, duration) {
      const btn = act === 'stamp' ? els.padStamp : els.pingBtn;
      if (!btn || (!left && !btn.classList.contains('cooling'))) return;
      const seconds = left > 0 ? String(Math.ceil(left)) : '';
      setCd(btn, left / duration, seconds);
      btn.classList.toggle('off', left > 0);
      if (act !== 'stamp') return;
      const label = seconds ? '巨型印章冷却中，剩余 ' + seconds + ' 秒' : '巨型印章，点击在面前盖一大块';
      btn.setAttribute('aria-label', label);
      els.toolBtns.stamp.setAttribute('aria-label', label);
      els.toolBtns.stamp.querySelector('em').textContent = seconds ? seconds + 's' : TOOLS.stamp.key;
    },
    setStampVisible(on) {
      if (!on && document.activeElement === els.toolBtns.stamp) els.tools.querySelector('.dye-tool.on:not(.hide), .dye-tool:not(.hide)')?.focus?.({ preventScroll: true });
      els.toolBtns.stamp?.classList.toggle('hide', !on);
      els.padStamp.classList.toggle('hide', !on);
      if (pcCtx.stamp !== !!on) { pcCtx.stamp = !!on; syncPcKeys(); }
    },
    setTactical(on) {
      els.tactical.classList.toggle('on', !!on);
      els.tactical.setAttribute('aria-pressed', String(!!on));
      els.tactical.querySelector('small').textContent = on ? '跟随' : '战术';
    },
    setCount(text) { els.count.replaceChildren(...(text ? [h('span', {}, text)] : [])); },
    // prio：机关开启、站上高台等重要提示传 2，期间普通消息（拾取道具等）不覆盖它
    toast(text, ms = 2600, prio = 0) {
      const now = performance.now();
      if (prio < (this._toastPrio || 0) && now < (this._toastHold || 0)) return;
      this._toastPrio = prio; this._toastHold = now + Math.min(ms, 3000);
      const s = String(text || '');
      els.toast.dataset.tone = /涌动|狂欢|虹彩|连携|全线拉合|脉冲|连击/.test(s) ? 'surge'
        : /警报|抢走|不够|冷却|掉线/.test(s) ? 'warn'
        : prio >= 2 ? 'combo' : 'info';
      els.toast.textContent = text;
      els.toast.classList.remove('hide');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => els.toast.classList.add('hide'), ms);
    },
    // 小地图：按 64×44 原始布面网格绘制，再叠加裂谷、道具、守护区和玩家位置。
    drawMap(grid, players, dt, defense = null, items = null) {
      mapClock += dt;
      if (mapClock < 0.25 && grid.version === cachedVersion) return;
      mapClock = 0;
      const ctx = els.map.getContext('2d');
      cachedVersion = grid.version;
      ctx.imageSmoothingEnabled = false;
      for (let row = 0; row < FIELD.rows; row++) {
        for (let col = 0; col < FIELD.cols; col++) {
          const owner = grid.own[row * FIELD.cols + col] || 0;
          ctx.fillStyle = owner ? PALETTE[owner] : '#fdf7ef';
          ctx.fillRect(col, row, 1, 1);
        }
      }
      // 小地图按当前地图绘制对应地形与机关示意（平缓新手布不绘制）
      if (!o.flat?.()) {
        const curMapId = els.brandSub?.dataset?.dyeMapLabel || 'canyon';
        const mDef = dyeMapOf(curMapId);
        const eff = o.effect?.() || {};
        if (curMapId === 'canyon') {
          // 峡谷画成实心深色带，只在缝头、拉链头和合拢段留出缺口，和实际能走的地方一致
          const z0 = CANYON.z - CANYON.half;
          for (let col = 0; col < FIELD.cols; col++) {
            const pass = canyonCrossingAt(col + 0.5, { zip: eff.zip, mapTheme: 'canyon' });
            ctx.fillStyle = pass ? 'rgba(255, 214, 102, 0.9)' : 'rgba(74, 44, 34, 0.78)';
            ctx.fillRect(col, z0, 1, CANYON.half * 2);
          }
        } else if (curMapId === 'turntable') {
          ctx.strokeStyle = 'rgba(124, 66, 156, 0.72)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(32, 22, mDef.innerRadius || 5.2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(32, 22, mDef.outerRadius || 10.8, 0, Math.PI * 2);
          ctx.stroke();
          const phase = Math.floor(Math.max(0, Number(eff.time) || 0) / 6) % 2;
          const pr = mDef.petalRadius || 11.2;
          for (let k = 0; k < 8; k++) {
            const up = (k + phase) % 2 === 0;
            const ang = (k / 8) * Math.PI * 2 + (k % 4 === 2 ? 0.32 : 0);
            ctx.fillStyle = up ? 'rgba(104, 44, 148, 0.9)' : 'rgba(180, 140, 208, 0.35)';
            ctx.fillRect(32 + Math.cos(ang) * pr - 0.8, 22 + Math.sin(ang) * pr - 0.8, 1.6, 1.6);
          }
        } else if (curMapId === 'zipline') {
          ctx.strokeStyle = 'rgba(218, 154, 72, 0.65)';
          ctx.lineWidth = 0.8;
          for (const rt of (mDef.routes || [])) {
            ctx.beginPath();
            ctx.moveTo(rt.x0, rt.z0);
            ctx.lineTo(rt.x1, rt.z1);
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(184, 127, 71, 0.88)';
          for (const [tx, tz] of (mDef.towers || [[13, 10], [51, 10], [13, 34], [51, 34]])) {
            ctx.fillRect(tx - 1.1, tz - 1.1, 2.2, 2.2);
          }
        } else if (curMapId === 'ribbon') {
          ctx.fillStyle = 'rgba(63, 87, 94, 0.55)';
          ctx.fillRect(8, 12.6, 48, 2);
          ctx.fillRect(8, 29.4, 48, 2);
          ctx.fillStyle = 'rgba(92, 62, 54, 0.82)';
          for (const [bx, bz] of (mDef.boilers || [[20, 22], [44, 22], [32, 7], [32, 37]])) {
            ctx.fillRect(bx - 1, bz - 1, 2, 2);
          }
          ctx.fillStyle = 'rgba(232, 92, 74, 0.92)';
          for (const iron of eff.mech?.irons || []) ctx.fillRect(iron.x - 1.2, iron.z - 0.9, 2.4, 1.8);
        } else if (curMapId === 'sponge') {
          const vMask = Number.isFinite(eff.velcroMask) ? (eff.velcroMask | 0) : 12;
          ctx.fillStyle = 'rgba(111, 88, 173, 0.82)';
          const gates = mDef.gates || [[32, 11.5], [32, 32.5], [18, 22], [46, 22], [23.6, 16.5], [40.4, 27.5]];
          for (let i = 0; i < gates.length; i++) {
            const [gx, gz] = gates[i];
            const ewBlock = ((vMask >> i) & 1) === 1;
            const w = ewBlock ? 1.2 : 3.6, h = ewBlock ? 3.6 : 1.2;
            ctx.fillRect(gx - w * 0.5, gz - h * 0.5, w, h);
          }
          ctx.fillStyle = 'rgba(244, 146, 184, 0.78)';
          for (const [px, pz] of (mDef.pads || [[22, 11.5], [42, 11.5], [22, 32.5], [42, 32.5], [32, 22], [11.5, 22], [52.5, 22]])) {
            ctx.fillRect(px - 1, pz - 1, 2, 2);
          }
        }
      }
      if (o.stitches) for (const t of o.stitches()) {
        ctx.fillStyle = ['#8b42cf', '#ce1747', '#068dec'][t.owner];
        ctx.fillRect(t.x - 1.45, t.z - 1.45, 2.9, 2.9);
      }
      if (o.orders) for (const { x, z, r } of o.orders) {
        ctx.beginPath();
        ctx.arc(x + .5, z + .5, r, 0, Math.PI * 2);
        ctx.strokeStyle = '#b86609';
        ctx.lineWidth = 1.35;
        ctx.stroke();
      }
      if (Array.isArray(items)) {
        for (const it of items) {
          const ix = it.x;
          const iy = it.z;
          ctx.fillStyle = '#ffd84d';
          ctx.fillRect(ix - 0.6, iy - 0.6, 1.2, 1.2);
        }
      }
      if (o.mode === 'defense') {
        for (let idx = 0; idx < DEFENSE_ZONES.length; idx++) {
          const z = DEFENSE_ZONES[idx];
          const ok = (defense?.zones?.[idx] ?? defense?.ratio ?? 0) >= 60;
          ctx.beginPath();
          ctx.arc(z.x, z.z, z.r, 0, Math.PI * 2);
          ctx.strokeStyle = ok ? '#2ea866' : '#e04848';
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }
        if (Array.isArray(defense?.kits)) {
          ctx.fillStyle = '#38d9c0';
          for (const k of defense.kits) ctx.fillRect(k.x - 0.6, k.z - 0.6, 1.2, 1.2);
        }
        if (Array.isArray(defense?.patches)) {
          ctx.fillStyle = '#ff9f43';
          for (const pt of defense.patches) ctx.fillRect(pt.x - 0.65, pt.z - 0.65, 1.3, 1.3);
        }
      }
      if (landing) {
        ctx.beginPath();
        ctx.arc(landing.x, landing.z, 3.5, 0, Math.PI * 2);
        ctx.lineWidth = 3.8;
        ctx.strokeStyle = '#331330';
        ctx.stroke();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#fffbdc';
        ctx.stroke();
      }
      for (const p of players) {
        const x = Math.max(0, Math.min(FIELD.cols - 2, Math.round(p.x)));
        const y = Math.max(0, Math.min(FIELD.rows - 2, Math.round(p.z)));
        const local = p.i === (o.localIndex?.() ?? 1);
        // 本地玩家描一圈深色边，浅色布上也一眼能找到自己
        ctx.fillStyle = colorOf(p.i);
        ctx.fillRect(x, y, 2, 2);
        // 第 7 组第 3 项：颜色之外再叠一个与图例同源的符号，8 色同场也能分清
        const mark = dyeMark(p.i);
        ctx.fillStyle = 'rgba(136, 53, 90, 0.92)';
        ctx.font = '3px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mark.sym, x + 1, y + 1.2);
        ctx.strokeStyle = local ? '#88355a' : 'rgba(136,53,90,0.45)';
        ctx.lineWidth = local ? 0.9 : 0.4;
        ctx.strokeRect(x - 0.2, y - 0.2, 2.4, 2.4);
      }
    },
    setMapTheme(id) {
      const m = dyeMapOf(id);
      els.brandSub.dataset.dyeMapLabel = m.id;
      els.brandSub.textContent = `${m.icon} ${m.name}`;
    },
    destroy() {
      clearTimeout(this._toastTimer);
      ac.abort();
      root.remove();
    },
  };
}
