import { S, addCoins, bus, save, visitLocked } from './state.js';
import { postView } from '../shared/town-post.js';
import { postPuzzle, tracePostRoute, turnPostTile } from '../shared/post-puzzle.js';

// 同一封回信的旧 DOM 和重入回调不能替下一步落子、替另一份存档领奖。
export function applyPostAction(source, view, action, tile) {
  if (source !== S || visitLocked() || globalThis.__nuannuanDecorTransaction) return false;
  const id = view?.reply?.id, current = postView(S, id);
  if (!current || current.phase !== view.phase || current.phase === 'locked') return false;
  const book = S.live.postOffice;
  const key = 'post:' + id;
  switch (action) {
    case 'turn':
    case 'hint':
    case 'reset': {
      if (!['new', 'sorting'].includes(current.phase) || current.turns !== view.turns) return false;
      const puzzle = postPuzzle(current.reply);
      const prior = current.turns || puzzle.initial;
      const index = action === 'hint' ? tracePostRoute(puzzle, prior).hint : tile;
      const turns = action === 'reset' ? puzzle.initial : turnPostTile(puzzle, prior, index, action === 'hint');
      if (turns === prior) return false;
      if (!tracePostRoute(puzzle, turns).complete) {
        book.records[id] = { turns };
        save();
        if (current.phase === 'new') bus.emit('quest');
        return true;
      }
      book.records[id] = { base: current.reply.goals.map(goal => S.stats[goal.key] || 0) };
      break;
    }
    case 'track':
      if (!['working', 'ready'].includes(current.phase)) return false;
      S.settings.track = key;
      S.settings.questOff = false;
      break;
    case 'send':
      if (current.phase !== 'ready') return false;
      // 在同步的 coins 事件之前封口，同一路线终身只结算一次。
      book.records[id] = { day: S.gday || 0 };
      if (S.settings.track === key) delete S.settings.track;
      book.featured = id;
      addCoins(current.letter.coins, 'post');
      bus.emit('postOffice', id);
      break;
    case 'feature':
      if (current.phase !== 'sent' || book.featured === id) return false;
      book.featured = id;
      bus.emit('postOffice', id);
      break;
    default: return false;
  }
  save();
  bus.emit('quest');
  return true;
}
