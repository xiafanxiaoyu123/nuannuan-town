// 奇想染坊 · 安装接线
// 挂上 game.startDye（进入/离开对局视图的生命周期）、ui.dyePanel（入口面板）与侧栏入口。
// 对局本身的规则、联机和渲染都在 js/games/dye/ 与 js/net/dye-room-client.js 里，这里只管切换视图。
// 局内玩法与美术约 300KB，开局时才加载；入口面板与加载画面仍随启动加载，先盖住小镇再等下载。
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { account } from '../../core/account.js';
import { S } from '../../core/state.js';
import { h } from '../../core/util.js';
import { svg } from '../../ui/components/svg.js';
import { cabinetActions, localClothSlots } from './dye-cabinet.js';
import { openDyePanel } from './dye-panel.js';
import { DyeLocalClient } from '../../net/dye-local-client.js';
import { createDyeLoading, nextPaint } from '../../games/dye/dye-loading.js';

export function installDye(game, ui) {
  game.startDye = async (opts = {}) => {
    if (game.busy) return { ok: false, error: '现在正忙，稍后再来' };
    if (game.visitSession && game.visitSession.mode !== 'idle') return { ok: false, error: '先结束联机做客' };
    const runSource = S;
    const dyeModule = import('../../games/dye/dye.js'); // 与转场、加载画面并行下载
    dyeModule.catch(() => {}); // 失败在下方 await 处统一提示
    game.cancelGuidance?.();
    game.busy = true;
    game.town.setModal(true);
    ui.showHUD(false);
    let choice = 'again';
    let studio = null;
    let rounds = 0;
    const offline=!opts.net;
    try {
      while (choice === 'again' && rounds++ < 10 && S === runSource) {
        if(offline) {
          const playerName = (account.profile?.username || '暖暖').slice(0, 12);
          const net = new DyeLocalClient({
            mode: opts.mode, bots: opts.bots, botLevel: opts.botLevel, color: opts.color, defensePost: opts.defensePost,
            defenseDifficulty: opts.defenseDifficulty, outfit: { ...S.outfit }, fabric: S.dye?.dressPrints?.[S.outfit.dress]?.thumb || null,
            name: playerName, layout: opts.terrainLayout, mapTheme: opts.mapTheme, duration: opts.duration, machineOpenAt: opts.machineOpenAt,
            pattern: opts.pattern, patternMode: opts.patternMode, patternRole: opts.patternRole, variant: opts.variant, duet: opts.duet, loadGate: true,
          });
          opts={...opts,net,players:net.roster};
        }
        let g = null, loader = null;
        // 先用加载界面盖住小镇再打开转场，重活都在它后面做，玩家看到的是全场角色而不是卡住的画面
        await ui.iris(async () => {
          if (S !== runSource) return;
          const room = opts.net?.state, localIndex = opts.net?.localIndex || 1;
          const bots = new Set((opts.net?.roster || opts.players || []).filter((p) => p.b).map((p) => p.i));
          const members = room?.members?.length
            ? room.members.map((m) => ({ ...m, outfit: m.i === localIndex ? { ...S.outfit } : m.outfit, npc: bots.has(m.i) ? m.i : undefined }))
            : [{ i: localIndex, name: account.profile?.username || '暖暖', outfit: { ...S.outfit } }];
          loader = createDyeLoading({ mapTheme: opts.mapTheme || room?.mapTheme || 'canyon', mode: opts.mode, members, localIndex });
        });
        if (!loader) break;
        try {
          await loader.reveal();
          loader.setMembers(opts.net?.state?.members);
          loader.setStage(0.2, '正在铺开布料…');
          await nextPaint();
          let DyeGame;
          try { ({ DyeGame } = await dyeModule); } catch {
            loader.close();
            ui.toast('染坊暂时没能打开，请稍后再试', { kind: 'warn' }); // 多为离线或资源没下载完；finally 会送回小镇
            return { ok: false, error: '染坊资源加载失败' };
          }
          g = new DyeGame(game, opts);
          g.loader = loader;
          // 先建立退出承诺，再允许 onEnter/网络事件触发结算；快速取消不能丢失退出结果。
          g.run();
          // 房间消息从面板交给对局：换处理者不断线，开局前的笔触由 DyeGame 自己丢
          if (opts.net) {
            const current = g;
            opts.net.setHandler((ev) => {
              if (ev.type === 'state') return current.handleRoomState(ev.state);
              if (ev.type === 'dye') return current.handleNet(ev.msg);
              else if (ev.type === 'peer-left' || ev.type === 'version-mismatch' || ev.type === 'sync-failed') current.handlePeerLeft();
            });
          }
          app.setView(g);
          await g.prepareLoad();
        } catch (e) {
          loader.close();
          throw e;
        }
        choice = await g.run();
        if (choice === 'studio') studio = { source: g.source, clothId: g.studioCloth };
        loader.close();
        // 联机对局不重开：房间与事件序列已经结束，重新建房更安全
        if (opts.net && !opts.net.local) break;
        if (opts.net?.local) await opts.net.leave();
        if (offline && choice === 'again' && rounds < 10 && S === runSource) {
          const shelf = cabinetActions(ui, () => S === runSource && S.dye);
          const slots = localClothSlots(opts.mode, opts.patternMode || S.dye?.patternMode);
          if (!await shelf.allow(slots, '再染一局')) choice = 'exit';
        }
      }
    } finally {
      await ui.iris(async () => {
        app.setView(game.town);
        game.town.camSnap = true;
      });
      if (opts.net) await opts.net.leave();
      game.town.setModal(false);
      ui.showHUD(true);
      ui.refreshAll();
      game.busy = false;
    }
    if (studio?.clothId && S === studio.source) ui.dyePanel({ layer: 'gallery', clothId: studio.clothId });
    return { ok: true, choice };
  };

  ui.dyePanel = (opts = null) => {
    if (game.visitSession && game.visitSession.mode !== 'idle') { ui.toast('先结束联机做客，再来染坊', { kind: 'warn' }); return null; }
    if (game.busy) return null;
    // 面板还开着就复用，避免连点叠出两层
    const open = ui._dyePanel && ui._dyePanel.veil && !ui._dyePanel.veil._closed;
    if (open && !opts?.joinCode) return ui._dyePanel;
    if (open) ui._dyePanel.close(true);
    ui._dyePanel = openDyePanel(ui, game, opts);
    return ui._dyePanel;
  };

  const entry = h('button', {
    type: 'button', class: 'ibtn', 'aria-label': '奇想染坊',
    onclick: () => {
      audio.init();
      audio.sfx('click');
      if (game.busy || ui.modals > 0) return;
      ui.dyePanel();
    },
  }, h('span', {}, svg('palette')), h('span', {}, '染坊'));
  ui.registerMenuEntry?.({ el: entry, id: 'dye', section: 'town', order: 25 });
  return entry;
}
