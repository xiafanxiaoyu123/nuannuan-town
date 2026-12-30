import { app } from '../../core/app.js';
import { bus, S, visitLocked } from '../../core/state.js';
import { inSharedRoom } from '../../live/photo-local-gallery.js';
import { aquariumFish, aquariumSchool, homeSchool, nextStudy } from '../../shared/aquarium.js';

const available = () => !visitLocked() && !inSharedRoom() && !globalThis.__nuannuanDecorTransaction;

async function enter(game, opts) {
  const { town, ui } = game;
  if (game.busy || town.decor?.active || town.photoOn || app.view!==town || ui.modals) return;
  if (!available()) return ui.toast('请先回到自己的小镇再参观。');

  game.cancelGuidance();
  game.busy = true;
  town.moveTo = null;
  town.setModal(true);
  const source = S;
  const entry = source.live.aquarium;
  const owned = aquariumFish(source);
  const layout = { habitat:entry.habitat, fish:[...homeSchool(source)] };
  if (owned.includes(opts.fish) && !layout.fish.includes(opts.fish)) {
    layout.fish = [opts.fish,...layout.fish.slice(0,3)];
  }

  let view, finder, leave, after;
  const finished = new Promise(resolve=>{leave=resolve;});
  const valid = () => source===S && available() && game.town===town;
  const cleanUp = [bus.on('reset',leave),bus.on('stateReplaced',leave)];
  try {
    const [{ createAquariumView },{ mountFinder }] = await Promise.all([
      import('../../world/aquarium.js'), import('./finder.js')
    ]);
    if (!valid() || app.view!==town) return;
    ui.showHUD(false);
    view = createAquariumView({ habitat:layout.habitat, fish:[...aquariumSchool(layout)] });
    app.setView(view);
    finder = mountFinder({
      view, source, owned, layout, entry, ui, leave, valid,
      focus:owned.includes(opts.fish) ? opts.fish : '',
      task:nextStudy(entry,layout,layout.habitat)
    });
    after = await finished;
  } catch (error) {
    console.error('水馆打开失败',error);
    ui.toast('水馆暂时无法打开，布景仍在。请稍后再试。',{kind:'warn'});
  } finally {
    cleanUp.forEach(off=>off());
    finder?.dispose();
    if (view && app.view===view) app.setView(game.town);
    else view?.dispose();
    game.busy = false;
    if (game.town===town && app.view===town) {
      town.camSnap = true;
      town.setModal(ui.modals>0);
      ui.showHUD(true);
      ui.refreshAll();
      if (valid() && !ui.modals) {
        if (typeof after==='function') after(game);
        else opts.onBack?.();
      }
    }
  }
}

export function installAquarium(game) {
  return (opts={}) => enter(game,opts);
}
