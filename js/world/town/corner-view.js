// 复用小镇正在渲染的架子，焦距按当前横屏视角换算。没有第二个场景，也不改玩家缩放、俯仰和朝向。
import { cornerSite } from '../../shared/resident-corners.js';

export function inspectCorner(town, id) {
  const site = cornerSite(id);
  if (!site || town.cine || town.photoOn || town.zone !== 'town' || town.camMode !== 'play') return null;
  const previous = town.cine, hidden = new Map();
  for (const obj of [town.player?.root, town.momo?.root, town.ring]) {
    if (obj) hidden.set(obj, obj.visible);
  }
  const angles = [-.4, .08, .4];
  let index = 1, yaw = angles[index];
  const rig = (time, dt, cam) => {
    for (const obj of hidden.keys()) obj.visible = false;
    const dist = 1.66 / Math.tan(cam.fov * Math.PI / 360);
    yaw += (angles[index] - yaw) * (1 - Math.exp(-16 * dt));
    cam.position.set(site.x + dist * Math.sin(yaw), 1.56, site.z + dist * Math.cos(yaw));
    cam.lookAt(site.x, .63, site.z);
  };
  rig.fullFocus = true;
  town.cine = rig;
  return {
    turn(delta) { index = (index + delta + angles.length) % angles.length; return index; },
    close() {
      if (town.cine === rig) town.cine = previous;
      for (const [obj, visible] of hidden) obj.visible = visible;
      hidden.clear();
    },
  };
}
