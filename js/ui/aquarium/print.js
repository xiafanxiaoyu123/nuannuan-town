import { h } from '../../core/util.js';
import { recordAquariumShot } from '../../core/aquarium-actions.js';
import { savePhotoFile } from '../../live/photo-laila-panel.js';
import { nextStudy } from '../../shared/aquarium.js';
import { svg } from '../components/svg.js';
import { navigateButtonGrid } from '../components/actions.js';
import { action, fishName, waterName } from './pages.js';

export function reviewFrame(state, frame, image) {
  const { task, layout } = frame;
  const label = waterName(layout.habitat);
  const url = image.url;
  const result = h('section',{class:'aq-negative',role:'dialog','aria-label':'查看水下照片',onkeydown:navigateButtonGrid});
  const title = h('h2');
  const words = h('p',{role:'status'});
  const line = h('span',{class:'aq-sighted'});
  const options = h('div',{class:'aq-operations'});
  const file = h('small',{},image.width+' × '+image.height+' · 原片需单独保存');
  const preview = h('img',{src:url,alt:label+'的水下照片',draggable:false});
  const save = action(state,'download','保存原片',()=>{
    file.textContent = savePhotoFile(url,'潮汐水馆-'+label+'-'+Date.now()+'.jpg') || '请长按左侧照片保存。';
  },'保存原片');
  const back = action(state,'continue','继续拍照',()=>state.closePage(),'继续拍照');
  function record() {
    const result = recordAquariumShot(state.source,state.entry,frame);
    const shot = result.shot;
    line.textContent = shot?.visible.map(fishName).join(' · ') || '一片静水';
    if (result.error) {
      title.textContent='观察册还没写入';
      words.textContent=result.error;
      options.replaceChildren(save,back,action(state,'retry','重试记录',record,'重试记录'));
      return;
    }
    state.entry=state.source.live.aquarium;
    const next = nextStudy(state.entry,state.layout);
    const captured = result.portrait ? '已收录'+fishName(result.portrait)+'的特写。' : '';
    title.textContent = shot.note ? task.name+(result.note?' · 新收录':' · 再遇') : captured ? '一张新特写' : label;
    words.textContent = (shot.note ? task.caption : task?.prompt || '水面上的光，每一刻都不一样。') + captured;
    options.replaceChildren(save,back);
    if (shot.note && next) options.append(action(state,'next','下一幅 · '+next.name,()=>state.follow(next),
      '下一幅 · '+next.name,svg('play')));
    if (shot.note && !next) options.append(action(state,'collection','九页集齐 · 翻看',()=>state.openPage('book'),'九页集齐 · 翻看'));
  }
  record();
  result.append(h('figure',{},preview,h('figcaption',{},line,file)),
    h('div',{class:'aq-print-copy'},h('header',{},svg('camera'),'潮汐水馆 · '+label),
      title,words,options));
  return result;
}
