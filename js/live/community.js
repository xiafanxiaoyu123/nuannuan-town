// 公共建设入口。持久化、现场、面板的刷新都依赖同一份工程记录。
import { bus, visitLocked } from '../core/state.js';
import { community, communitySaveSlices } from './community-ledger.js';
import { communityPanel } from './community-panel.js';
import { installCommunityScene } from './community-scene.js';
import { openCommunitySite, atCommunitySite } from './community-site.js';

export { COMMUNITY_PROJECTS, COMMUNITY_THEMES } from '../shared/community-projects.js';
export { community, communitySlices, communityHistory, communitySaveSlices, communityReview, visitorReview,
  communitySliceKey, communityMaterials, communityOffer } from './community-ledger.js';
export { communityPanel } from './community-panel.js';

export function installCommunity(game, ui = game.ui) {
  community.state();
  if (game.communityInstalled) return;
  game.communityInstalled = true;
  ui.communityPanel = opts => communityPanel(game, opts);
  const rebuild = installCommunityScene(game, (id, atSite) => {
    if (visitLocked() || ui.modals || !atCommunitySite(game, id)) return;
    if (atSite) openCommunitySite(game, id);
    else communityPanel(game, { project: id });
  });
  rebuild();
  bus.on('communityChanged', rebuild);
  bus.on('communitySlicesChanged', rebuild);
  bus.on('stateReplaced', rebuild);
  bus.on('newDay', rebuild);
  bus.on('reset', () => {
    community.state();
    communitySaveSlices({ version: 1, history: [], claims: {}, meets: {}, theme: '', lastThemeDay: '' });
    rebuild();
  });
  globalThis.addEventListener?.('nuannuan:account', rebuild);
  game.rebuildCommunity = rebuild;
}
