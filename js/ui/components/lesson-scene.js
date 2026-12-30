// 实景教学的台词、提问和翻页。镜头名只保存在调试数据里，界面显示玩法和当前步骤。
import { h } from '../../core/util.js';
import { svg } from './svg.js';

function control(body, attrs, label, run) {
  return h('button', { type:'button', ...attrs, onclick:event => {
    const target = event?.currentTarget;
    if (target && (!target.isConnected || !body.contains(target))) return;
    run(event);
  }}, label);
}

function questions(body, { choices, picked, details }, pick) {
  if (details || !choices?.length || picked) return h('span',{hidden:true, 'data-tut-choices-off':''});
  return h('div',{class:'tut-choice-box','data-tut-choices':''},
    h('div',{class:'tut-choice-row',role:'group','aria-label':'问问向导'},
      ...choices.map((choice,i) => control(body, {
        class:'tut-question', 'data-tut-choice':String(i),
      }, [svg('genshinBubble'), h('span',{},choice.label)], event => pick(i,event)))));
}

function portrait({ mentor, picked, page, portrait }) {
  const who = picked ? 'nikki' : mentor.id;
  const src = portrait?.(who, picked ? 'cheer' : page % 2 ? 'think' : 'happy', picked ? 'right' : 'left');
  return src && h('div', {
    class:'tut-guide-face', 'data-tut-portrait':who, 'aria-hidden':'true',
    style:{'--mentor-color':picked ? '#ef90a4' : mentor.color},
  },h('img',{src,alt:'',draggable:'false'}));
}

function message({ sheet, lead, mentor, picked, details }) {
  if (details) return h('p',{class:'tut-rule-sub','data-tut-full-text':'',tabindex:'0'},sheet.p);
  if (!picked) return h('p',{class:'tut-mentor-line','data-tut-mentor-lead':''},lead || sheet.p);
  return [
    h('p',{class:'tut-mentor-line','data-tut-picked':''},picked.label),
    h('p',{class:'tut-choice-reply','data-tut-reply':''},
      h('b',{},mentor.name), picked.reply),
  ];
}

function foot(body, { page, total, brief, skipBtn }, { turn }) {
  if (brief) return h('nav', {class:'tut-read-actions','aria-label':'引导操作'},
    control(body, {class:'tut-turn', 'data-tutorial-next':'','data-tut-more':''}, '继续看', () => turn(1)), skipBtn);
  const last = page + 1 === total;
  return h('nav',{class:'tut-read-actions','aria-label':'引导翻页'},
    page > 0 && control(body, {class:'tut-turn','data-tutorial-prev':''}, '上一步', () => turn(-1)),
    control(body, {class:'tut-turn next','data-tutorial-next':''}, last ? '读完了' : '下一步', () => turn(1)));
}

export function lessonScene(body, model, actions) {
  const { title, page, total, details, brief, sheet, mentor, picked, storyBtn, skipAllBtn, skipBtn, shot } = model;
  skipBtn.textContent = brief ? '去试试' : '跳过';
  skipBtn.setAttribute('aria-label', brief ? '去试试，跳过这段引导' : '跳过这段引导');
  if (skipAllBtn) skipAllBtn.textContent = '关闭全部引导';
  body.replaceChildren(
    h('div',{class:'tut-cine-top'},
      h('div',{class:'tut-cam-badge','data-tut-cam-pill':shot.code},
        svg('book'), h('strong',{},title.split('：')[0]),
        h('span',{class:'gal-step-num num'},(page+1) + ' / ' + total)),
      h('nav',{class:'tut-cine-tools','aria-label':'更多引导操作'},model.routeBtn,storyBtn,skipAllBtn,!brief && skipBtn)),
    questions(body, model, actions.pick),
    h('div',{class:'tut-cine-card','data-active-side':picked ? 'right' : 'left'},
      !details && portrait(model),
      h('div',{class:'tut-story-copy','aria-live':'polite','aria-atomic':'true'},
        h('div',{class:'tut-director-bar','data-tut-director':mentor.name},
          !details && h('span',{class:'tut-mentor-badge'},picked ? '暖暖' : mentor.name),
          h('h3',{},sheet.h)),
        message(model)),
      h('div',{class:'tut-pager'},
        control(body, {class:'tut-details','data-tut-details':'','aria-pressed':String(details)},
          details ? '回到对话' : '看细节', actions.details),
        foot(body, model, actions))));
}
