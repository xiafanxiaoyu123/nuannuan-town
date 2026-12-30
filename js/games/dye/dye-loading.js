// 奇想染坊 · 开局加载界面：赛前 4v4 / 多人英雄立绘名片阵列，后台备好场景与材质，全员就绪后收起进入 3-2-1。
import { h } from '../../core/util.js';
import { dyeRoster3dIcon, dyeMap3dIcon } from '../../core/icons.js';
import { colorOf, dyeMapOf, TOOLS, PLAYER_TOOLS, DYE_MODES } from '../../shared/dye.js';

const LOAD_TIERS = [
  { icon: '👑', title: '首席染匠' },
  { icon: '✦', title: '星耀染师' },
  { icon: '★', title: '巧手织匠' },
  { icon: '◆', title: '奇想画师' },
  { icon: '⚡', title: '极速涂手' },
  { icon: '🎨', title: '波普先锋' },
  { icon: '🌈', title: '幻彩裁缝' },
  { icon: '🛡️', title: '护布骑士' },
];

const nextPaint = () => new Promise((resolve) => {
  // 窗口在后台时 rAF 不走，不能把开局卡死
  const timer = setTimeout(resolve, 120);
  requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
});

export function createDyeLoading({ mapTheme, mode, members, localIndex }) {
  const map = dyeMapOf(mapTheme);
  const modeDef = DYE_MODES[mode] || DYE_MODES.brawl;
  const cards = new Map();
  const isTeams = mode === 'teams';
  const roster = h('div', { class: 'dye-load-roster' + (isTeams ? ' is-teams' : '') + ((members?.length || 0) > 4 ? ' is-crowded' : '') });
  const fill = h('i');
  const label = h('span', {}, '正在铺开布料…');
  const root = h('div', { class: 'dye-loading', 'data-dye-loading': '', 'data-dye-mode': mode || 'brawl' },
    h('div', { class: 'dye-load-head bento-stat-bar' },
      h('img', { src: dyeMap3dIcon(map.id), alt: '', draggable: 'false' }),
      h('div', { class: 'dye-load-head-copy' },
        h('div', { class: 'dye-load-head-badges' },
          h('span', { class: 'dye-load-mode-pill bento-tile' }, `${map.icon || '🎨'} ${modeDef?.name || '奇想对战'}`),
          h('span', { class: 'dye-load-vs-pill bento-tile' }, isTeams ? '🌸 樱花队 VS ☁️ 晴空队' : `${members?.length || 1} 人同场竞技`)),
        h('b', {}, mode === 'pattern' || mode === 'defense' ? '奇想染坊' : map.name),
        h('p', {}, map.hint))),
    roster,
    h('div', { class: 'dye-load-bar bento-stat-bar' }, h('div', { class: 'dye-load-track' }, fill), label));
  document.getElementById('ui')?.append(root);

  const addCard = (m, idx) => {
    const isMe = m.i === localIndex;
    const team = isTeams ? (m.team || (m.i % 2 === 1 ? 1 : 2)) : 0;
    const tier = isMe ? LOAD_TIERS[0] : LOAD_TIERS[((m.i | 0) || (idx + 1)) % LOAD_TIERS.length];
    const toolId = (m.tool && TOOLS[m.tool]) ? m.tool : PLAYER_TOOLS[(((m.i | 0) - 1) % PLAYER_TOOLS.length + PLAYER_TOOLS.length) % PLAYER_TOOLS.length];
    const toolDef = TOOLS[toolId] || TOOLS.spray;
    const state = h('em', { class: 'dye-load-state' }, '加载中');
    const card = h('div', {
      class: 'dye-load-card bento-row-card' + (isMe ? ' me' : '') + (team ? ` team-${team}` : ''),
      'data-dye-load-member': String(m.i),
      style: { '--who': colorOf(m.i) },
    },
    h('div', { class: 'dye-load-card-top bento-stat-bar' },
      h('span', { class: 'dye-load-tier bento-tile' }, `${tier.icon} ${tier.title}`),
      h('span', { class: 'dye-load-seat bento-tile' }, team === 1 ? '🌸 樱花' : team === 2 ? '☁️ 晴空' : isMe ? '★ 本人' : `#0${m.i}`)),
    h('div', { class: 'dye-load-portrait' },
      h('img', { src: dyeRoster3dIcon(m.outfit, m.npc, m.fabric), alt: '', draggable: 'false' }),
      h('span', { class: 'dye-load-weapon bento-tile', 'data-weapon': toolId },
        h('i', {}, toolDef.icon),
        h('small', {}, toolDef.name))),
    h('div', { class: 'dye-load-card-foot' },
      h('b', {}, m.name || `玩家${m.i}`),
      state));
    roster.append(card);
    cards.set(m.i, { card, state });
  };

  let closed = false;
  return {
    root,
    // 一个个亮出来：生成头像要时间，每生成一个就让浏览器画一帧
    async reveal() {
      let idx = 0;
      for (const m of members) {
        if (closed) return;
        addCard(m, idx++);
        await nextPaint();
      }
    },
    setStage(k, text) {
      fill.style.width = `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`;
      if (text) label.textContent = text;
    },
    // list：房间快照里的成员。loaded 为真的打勾；居民一开始就是好的
    setMembers(list) {
      for (const m of list || []) {
        const view = cards.get(m.i);
        if (!view) continue;
        view.card.classList.toggle('ready', !!m.loaded);
        view.state.textContent = m.loaded ? '准备好了' : '加载中';
      }
    },
    close() {
      if (closed) return;
      closed = true;
      root.classList.add('out');
      setTimeout(() => root.remove(), 260);
    },
    get closed() { return closed; },
  };
}
export { nextPaint };
