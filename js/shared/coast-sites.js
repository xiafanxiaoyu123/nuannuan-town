// 地图、近岸模型和步行停靠点必须引用同一位置。保留好两岸与现有道路的衔接。
export const COAST_SITES = {
  tidepool: { x: -65.4, z: 4.9, door: { x: -61.65, z: 4.5 }, r: 2.05, name: '西岸潮池' },
  winddeck: { x: 66.1, z: 1.9, door: { x: 62.85, z: 3.65 }, r: 2.05, name: '东岸风帆台' },
};

export function inCoastSite(x, z) {
  const { tidepool, winddeck } = COAST_SITES;
  return (Math.abs(x - tidepool.x) < 3.8 && Math.abs(z - tidepool.z) < 4.5)
    || (Math.abs(x - winddeck.x) < 3.15 && Math.abs(z - winddeck.z) < 2.75)
    || Math.hypot(x - tidepool.door.x, z - tidepool.door.z) < 1.65
    || Math.hypot(x - winddeck.door.x, z - winddeck.door.z) < 1.65;
}
