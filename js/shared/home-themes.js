// 家具多色换色盘（J4）与主题房间套装共鸣（J5）共享定义
export const SWATCH_FAMILIES = [
  { id: 0, name: '原木樱粉', color: '#ff9fbd', accent: '#fff4e4' },
  { id: 1, name: '海盐薄荷', color: '#8fd9c4', accent: '#eefaf6' },
  { id: 2, name: '香草奶油', color: '#ffe082', accent: '#fffaf0' },
  { id: 3, name: '星夜蓝紫', color: '#b39ddb', accent: '#f3efff' },
];
export const SWATCHABLE_IDS = new Set([
  'sofa', 'bed', 'chair', 'rug', 'rug_cat', 'rug_cloud', 'rug_petal', 'rug_sakura',
  'dining', 'wardrobe', 'windowseat', 'ottoman', 'sideboard', 'coffee', 'vanity',
  'bench', 'picnic', 'hammock', 'garden_table', 'teaset',
]);

export const ROOM_SETS = [
  { id: 'morning_porch', name: '门前花信', zone: 'home', bonus: 22, items: ['fence', 'pot', 'tulips', 'mushroom'], desc: '白栅栏圈住春天，蘑菇灯留给晚归的人' },
  { id: 'study_window', name: '窗边书桌', zone: 'house', bonus: 35, items: ['chair', 'desk', 'plant', 'floorlamp'], desc: '窗边读到黄昏，再点一盏落地灯' },
  { id: 'bird_post', name: '来信小径', zone: 'home', bonus: 40, items: ['lamp', 'mailbox', 'bench', 'birdhouse'], desc: '在信箱旁的长椅上，听小鸟把来信念完' },
  { id: 'cozy_living', name: '奶油客厅套', zone: 'house', bonus: 45, items: ['sofa', 'coffee', 'tv', 'rug'], desc: '把茶几推近一点，老朋友要来一起看电影' },
  { id: 'forest_picnic', name: '林间野餐', zone: 'home', bonus: 60, items: ['tree', 'hammock', 'picnic', 'pinwheel'], desc: '把野餐垫铺在树下，跟着风车的节拍打个盹' },
  { id: 'dream_bedroom', name: '星梦卧室套', zone: 'house', bonus: 55, items: ['bed', 'vanity', 'wardrobe', 'floorlamp'], desc: '夜灯下放好明天的新衣，枕着一颗星入梦' },
  { id: 'sweet_kitchen', name: '甜心厨餐厅套', zone: 'house', bonus: 65, items: ['kitchen_stove', 'kitchen_sink', 'kitchen_fridge', 'dining'], desc: '烤箱叮了一声，刚好赶上两个人的早餐' },
  { id: 'bubble_bath', name: '晨雾泡泡浴套', zone: 'house', bonus: 50, items: ['bath_tub', 'bath_vanity', 'bath_toilet', 'bath_towelrack'], desc: '热水蒸出一层薄雾，镜子上画一只小猫' },
  { id: 'garden_tea', name: '花语下午茶套', zone: 'home', bonus: 60, items: ['teaset', 'swing', 'arch', 'fountain'], desc: '穿过玫瑰拱门，秋千旁还留着一杯花茶' },
];
