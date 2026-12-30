import { h } from '../../core/util.js';
import { THIRD_PARTY_NOTICES } from '../../shared/third-party-notices.js';

function gameVersion() {
  const read = key => document.querySelector(`meta[name="nuannuan-${key}"]`)?.content?.trim();
  const version = read('version');
  const build = read('build-id');
  if (!version) return '本地开发版';
  return build ? `版本 ${version} · 构建 ${build}` : `版本 ${version}`;
}

export function preferencesAbout() {
  return h('details', { class: 'settings-about' },
    h('summary', {}, '关于游戏与版本'),
    h('p', { class: 'settings-version' }, gameVersion()),
    h('p', { class: 'fine' }, '《暖暖的方块小镇》是玩家自制的非官方同人作品，与叠纸游戏无关。暖暖、大喵等角色形象的著作权归叠纸游戏所有。'),
    h('p', { class: 'fine' }, '场景配乐与互动音效使用 Sound 制作的音频素材。角色对白以文字呈现。'),
    h('p', { class: 'fine' }, '好友做客使用腾讯云 TRTC 传递房间消息。'),
    ...THIRD_PARTY_NOTICES.map(({ label, body }) => h('details', { class: 'settings-notice' },
      h('summary', {}, label),
      h('p', { class: 'settings-license', lang: 'en' }, body))));
}
