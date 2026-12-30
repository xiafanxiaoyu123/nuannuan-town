// 玩家主动开启。只保留本页的统计值，导出时去掉逐帧样本。
import { addFrameGroup, frameScene, frameMetrics, roundMetric as round, summarizeFrames } from '../shared/frame-samples.js';

const limit = value => value === 0 ? 'unlimited' : Number.isFinite(value) ? value : 60;
const quality = app => ['low', 'mid', 'high'].includes(app.quality) ? app.quality : 'unknown';

function sameSegment(segment, app, scene, context) {
  return segment && segment.scene === scene && segment.context === context &&
    segment.activeFrameLimit === limit(app.capNow ?? app.fpsCap) && segment.targetFps === limit(app.fpsCap) &&
    segment.quality === quality(app) && segment.pixelRatio === round(app.pixelRatio) &&
    segment.viewport[0] === app.width && segment.viewport[1] === app.height &&
    segment.renderPixels[0] === app.canvas.width && segment.renderPixels[1] === app.canvas.height &&
    segment.postProcessing === app.usePost;
}

function beginSegment(app, scene, context) {
  return {
    scene, context, quality: quality(app), targetFps: limit(app.fpsCap), activeFrameLimit: limit(app.capNow ?? app.fpsCap),
    pixelRatio: round(app.pixelRatio), viewport: [app.width, app.height], renderPixels: [app.canvas.width, app.canvas.height],
    postProcessing: app.usePost, touchDevice: !!app.mobile,
    drawCalls: 0, triangles: 0, geometries: 0, textures: 0, longestFrameMs: 0, worstAtSeconds: 0,
  };
}

function recordPeaks(segment, info, ms, time) {
  if (ms > segment.longestFrameMs) {
    segment.longestFrameMs = ms;
    segment.worstAtSeconds = round(time);
  }
  segment.drawCalls = Math.max(segment.drawCalls, info.render.calls);
  segment.triangles = Math.max(segment.triangles, info.render.triangles);
  segment.geometries = Math.max(segment.geometries, info.memory.geometries);
  segment.textures = Math.max(segment.textures, info.memory.textures);
}

export const performanceLog = {
  active: null,
  last: null,
  start(seconds = 60) {
    this.stop();
    const duration = [60, 180, 300].includes(seconds) ? seconds : 60;
    this.active = { version: 2, startedAt: new Date().toISOString(), duration, samples: [], pauses: 0, visibleSeconds: 0,
      note: '按实际渲染间隔统计，长帧超过 50 毫秒。CPU 为主线程提交耗时，资源取分段峰值。后台时间不计入帧率。时间点从开始记录算起，转场帧计入新场景。',
      _start: performance.now(), _dt: [], _cpu: [], _sum: 0, _segment: null, _groups: new Map() };
    this.timer = setTimeout(() => this.stop(), duration * 1000);
    return this.active;
  },
  sample(dt, cpuMs, app) {
    const r = this.active;
    if (!r || !(dt > 0) || !Number.isFinite(dt * 1000) || !Number.isFinite(cpuMs)) return;
    const scene = frameScene(app.view);
    const context = app.isUiOpen?.() || app.view?.paused ? 'menu' : 'play';
    if (!sameSegment(r._segment, app, scene, context)) {
      this.flush();
      r._segment = beginSegment(app, scene, context);
    }
    recordPeaks(r._segment, app.renderer.info, dt * 1000, (performance.now() - r._start) / 1000);
    r._dt.push(dt * 1000);
    r._cpu.push(cpuMs);
    r._sum += dt;
    r.visibleSeconds += dt;
    if (r._sum >= 1) this.flush();
  },
  flush() {
    const r = this.active;
    if (!r?._dt.length) return;
    const { averageFps, ...metrics } = frameMetrics(r._dt, r._sum);
    r._cpu.sort((a, b) => a - b);
    const sample = { atSeconds: round((performance.now() - r._start) / 1000), ...r._segment, ...metrics,
      fps: averageFps, seconds: round(r._sum), cpuP95Ms: round(r._cpu[Math.floor(r._cpu.length * .95)]) };
    r.samples.push(sample);
    addFrameGroup(r._groups, sample, r._dt, r._sum);
    r._dt = []; r._cpu = []; r._sum = 0; r._segment = null;
  },
  hidden() {
    if (this.active) { this.flush(); this.active.pauses++; }
  },
  stop() {
    clearTimeout(this.timer);
    if (!this.active) return this.last;
    this.flush();
    const { _start, _dt, _cpu, _sum, _segment, _groups, ...report } = this.active;
    report.summary = summarizeFrames(_groups, report.visibleSeconds, report.samples.length);
    report.finishedAt = new Date().toISOString();
    report.visibleSeconds = round(report.visibleSeconds);
    this.last = report; this.active = null;
    return report;
  },
};
