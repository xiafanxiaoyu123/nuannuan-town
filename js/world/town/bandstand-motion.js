// 与播放控制器共用一份节拍。停播、跳小节或改旋律时不在场景另起计时器。
import { THREE } from '../../core/kit.js';
import { BANDSTAND_UNLOCKS } from '../../shared/bandstand-site.js';

const TAU = Math.PI * 2;
const ON = ['#ffd144','#ff9582','#86ebcd','#fff5b5'].map(c => new THREE.Color(c));
const OFF = new THREE.Color('#516577'), FLASH = new THREE.Color('#fff8c9');
const clamp = x => Math.min(1, Math.max(0, Number(x) || 0));
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

export function musicMotion(stage) {
  const score = { time: 0, beat: 0, phase: 0, power: 0, hits: [0,0,0,0], theme: 'peach' };
  const paint = new THREE.Color();
  const gentle = () => !!reduced?.matches;

  function compose(progress, show, nearby) {
    stage.crowns.visible = progress.count === 15;
    stage.players.parcel.visible = !show && nearby && progress.count < BANDSTAND_UNLOCKS[3];
    stage.tokens.forEach((item,i) => { item.visible = i < progress.encores; });
    stage.players.choir.forEach(m => { m.visible = progress.count >= 10 && nearby; });
    stage.players.voices.forEach((v, i) => { v.root.visible = show || (nearby && progress.count >= BANDSTAND_UNLOCKS[i]); });
  }

  function paintLights(progress, show) {
    for (let i = 0; i < stage.bulbs.count; i++) {
      const lit = progress.lights[i];
      paint.copy(lit ? ON[i % 4] : OFF);
      if (show) {
        const head = score.beat % 15;
        const beam = Math.max(0, 1 - Math.abs(i - head - score.phase) * .53);
        const hit = score.hits[i % 4] * (lit ? .41 : .25);
        paint.lerp(FLASH, Math.min(.94, hit + (lit ? .51 : .24) * beam));
      }
      stage.bulbs.setColorAt(i, paint);
    }
    stage.bulbs.instanceColor.needsUpdate = true;
  }

  function pose(progress, show) {
    const light = gentle();
    const time = light ? 0 : score.time;
    const swing = light ? 0 : Math.sin(time * 1.69);
    const bounce = light ? 0 : Math.sin(score.phase * Math.PI) * (show ? .92 : .17);
    const { bird, voices, choir } = stage.players;
    // 转盘不移动，脚跟起落来自整只木偶的小跳，挥拍和点头各有转轴。
    stage.key.rotation.y = Math.sin(time * .862) * (show ? .83 : .41);
    bird.root.rotation.y = swing * (show ? .288 : .142);
    bird.root.position.y = .877 + bounce * (show ? .077 : 0);
    bird.body.rotation.z = swing * (show ? .117 : .046);
    bird.head.rotation.y = .23 * Math.sin(time * 2.25);
    bird.head.rotation.x = .02 + .111 * bounce;
    bird.wings[0].rotation.z = -.109 - .46 * bounce;
    bird.wings[1].rotation.z = .116 + .65 * bounce + .19 * swing;
    choir.forEach((m,i) => {
      m.rotation.x = light ? 0 : .2 * Math.sin(score.phase * TAU + i * Math.PI);
      m.rotation.z = (i ? 1 : -1) * swing * .156;
    });
    stage.tokens.forEach((m,i) => { m.rotation.z = light ? 0 : .18 * Math.sin(i * 1.174 + time * 1.89); });
    strike(voices, score, light);
    if (show) paintLights(progress, !light);
  }

  function play(frame, progress, theater) {
    score.time = Number(frame.time) || 0;
    score.beat = Math.abs(Math.floor(frame.beat || 0)) % 16;
    score.phase = clamp(frame.phase);
    score.theme = frame.theme || 'peach';
    score.power = 0;
    for (let i = 0; i < 4; i++) {
      score.hits[i] = clamp(frame.hits?.[i]);
      score.power = Math.max(score.power,score.hits[i]);
    }
    pose(progress, true);
    theater.animate(score,progress,gentle());
  }

  function idle(time, progress) {
    score.time = time * .587;
    score.phase = score.time % 1;
    score.power = 0;
    score.hits.fill(0);
    pose(progress, false);
  }
  return { compose, paintLights, play, idle, score, gentle };
}

function strike(voices, score, gentle) {
  const [bells, lyre, bass, drum] = voices;
  const [a,b,c,d] = score.hits, amount = gentle ? .23 : 1;
  bells.roller.rotation.x = -((score.beat + score.phase) * Math.PI / 4 + a * .657) * amount;
  lyre.pick.rotation.z = -.252 + b * .975 * amount;
  lyre.strings.rotation.y = Math.sin(score.phase * 31) * b * .159 * amount;
  bass.brass.rotation.z = -.09 + .29 * c * amount;
  bass.brass.rotation.x = -.139 * c * amount;
  drum.sticks.forEach((stick,i) => {
    const impact = (score.beat % 2 === i ? d : d * .63) * amount;
    stick.rotation.x = -.802 + .873 * impact;
  });
}
