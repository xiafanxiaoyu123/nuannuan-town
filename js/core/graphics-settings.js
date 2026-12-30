// 只规范画面偏好，不接触游戏进度；启动、导入预览和设置面板共用。
export const FPS_LIMITS = ['auto', 30, 60, 90, 120, 'unlimited'];
export const RENDER_SCALES = [0.75, 1, 1.25, 1.5];
export const ANTI_ALIAS_MODES = ['auto', 'off', 'fxaa', 'msaa2', 'msaa4'];

export function normalizeGraphicsSettings(settings = {}) {
  // 方向已是全局横屏规则；兼容旧档，但不再保存方向偏好。
  const { orient: _legacyOrient, ...current } = settings;
  return {
    ...current,
    quality: ['low', 'mid', 'high'].includes(settings.quality) ? settings.quality : 'high',
    // 旧存档的 high 是历史默认值；只有玩家主动选择才在手机上开启精致。
    qualityExplicit: settings.qualityExplicit === true,
    fpsLimit: FPS_LIMITS.includes(settings.fpsLimit) ? settings.fpsLimit : 'auto',
    renderScale: RENDER_SCALES.includes(settings.renderScale) ? settings.renderScale : 1,
    antiAlias: ANTI_ALIAS_MODES.includes(settings.antiAlias) ? settings.antiAlias : 'auto',
    adaptiveQuality: settings.adaptiveQuality !== false,
    showFps: settings.showFps === true || settings.showFps === 1,
  };
}

export function effectiveQuality(settings, mobile) {
  const s = normalizeGraphicsSettings(settings);
  return mobile && s.quality === 'high' && !s.qualityExplicit ? 'mid' : s.quality;
}

// 无限制是可迁移的电脑偏好；手机读取同一存档时按自动运行，不向原生桥传字符串。
export function effectiveFpsLimit(settings, mobile) {
  const limit = normalizeGraphicsSettings(settings).fpsLimit;
  return mobile && limit === 'unlimited' ? 'auto' : limit;
}

const QUALITY_PROFILES = Object.freeze({
  desktop: Object.freeze({
    low: Object.freeze({
      dprCap: 1,
      maxEdgePx: 4096,
      hardDprCap: 3,
      shadowEnabled: true,
      shadowSize: 1024,
      shadowHz: 20,
      shadowAutoUpdate: true,
      geoDetailHigh: false,
      mobileLightMaterials: false,
      postEffects: false,
    }),
    mid: Object.freeze({
      dprCap: 2,
      maxEdgePx: 4096,
      hardDprCap: 3,
      shadowEnabled: true,
      shadowSize: 2048,
      shadowHz: 20,
      shadowAutoUpdate: true,
      geoDetailHigh: true,
      mobileLightMaterials: false,
      postEffects: false,
    }),
    high: Object.freeze({
      dprCap: 2,
      maxEdgePx: 4096,
      hardDprCap: 3,
      shadowEnabled: true,
      shadowSize: 2048,
      shadowHz: 20,
      shadowAutoUpdate: true,
      geoDetailHigh: true,
      mobileLightMaterials: false,
      postEffects: true,
    }),
  }),
  mobile: Object.freeze({
    low: Object.freeze({
      dprCap: 0.9,
      maxEdgePx: 1120,
      hardDprCap: 1.5,
      shadowEnabled: false,
      shadowSize: 512,
      shadowHz: 8,
      shadowAutoUpdate: false,
      geoDetailHigh: false,
      mobileLightMaterials: true,
      postEffects: false,
    }),
    mid: Object.freeze({
      dprCap: 1.1,
      maxEdgePx: 1360,
      hardDprCap: 1.6,
      shadowEnabled: true,
      shadowSize: 768,
      shadowHz: 10,
      shadowAutoUpdate: false,
      geoDetailHigh: false,
      mobileLightMaterials: true,
      postEffects: false,
    }),
    high: Object.freeze({
      dprCap: 1.4,
      maxEdgePx: 1600,
      hardDprCap: 1.8,
      shadowEnabled: true,
      shadowSize: 1024,
      shadowHz: 15,
      shadowAutoUpdate: false,
      geoDetailHigh: true,
      mobileLightMaterials: true,
      postEffects: true,
    }),
  }),
});

export function resolveQualityProfile(quality, mobile) {
  const tier = mobile ? QUALITY_PROFILES.mobile : QUALITY_PROFILES.desktop;
  return tier[quality] || tier.mid;
}

export function resolveAntiAlias(settings, mobile, quality, maxSamples = 0) {
  const requested = normalizeGraphicsSettings(settings).antiAlias;
  // 手机省电档禁止走后处理抗锯齿路径，保证零全屏离屏 Pass 开销。
  if (mobile && quality === 'low') {
    return { requested, mode: 'off', samples: 0, fallback: requested !== 'auto' && requested !== 'off' };
  }
  const mode = requested === 'auto'
    ? mobile ? (quality === 'high' ? 'msaa2' : 'off') : settings.perf?.aa === false ? 'off' : quality === 'high' ? 'msaa4' : 'native'
    : requested;
  if (!mode.startsWith('msaa')) return { requested, mode, samples: 0, fallback: false };
  const desired = mode === 'msaa4' ? 4 : 2;
  const available = Math.max(0, Number(maxSamples) || 0);
  const samples = available >= desired ? desired : available >= 2 ? 2 : 0;
  return { requested, mode: samples ? 'msaa' + samples : 'fxaa', samples, fallback: samples < desired };
}
