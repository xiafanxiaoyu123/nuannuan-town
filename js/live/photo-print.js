import { photoShift, photoTone } from '../shared/photo-framing.js';

// 保持投影与屏幕同比。只偏移投影中心，取景器、支架和最终照片共用这一组参数。
export function frameCamera(camera, settings) {
  camera.fov = settings.fov;
  camera.near = .12;
  const width = camera.aspect;
  const shift = photoShift(settings.framing);
  if (shift) camera.setViewOffset(width, 1, width * shift, 0, width, 1);
  else if (camera.view?.enabled) camera.clearViewOffset();
  else camera.updateProjectionMatrix();
}

// 印章与纸边用画面高作为标尺，预览不受 CSS 字号、工具栏及设备像素比干扰。
function artwork(ctx, width, height, settings, stamp) {
  const scale = height / 540;
  const right = width / scale;
  ctx.save();
  ctx.scale(scale, scale);
  if (settings.postcard) {
    ctx.strokeStyle = '#fff8e8';
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, right, 540);
    ctx.strokeStyle = '#b34c5c';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(9, 9, right - 18, 522);
  }
  const name = settings.postcard ? '暖暖小镇' : '';
  const caption = [name, settings.stamp ? stamp : ''].filter(Boolean).join('  /  ');
  if (caption) ink(ctx, caption, right);
  ctx.restore();
}

function ink(ctx, caption, width) {
  ctx.font = '600 16px "Microsoft YaHei","PingFang SC",sans-serif';
  const space = Math.min(width * .42, ctx.measureText(caption).width);
  ctx.fillStyle = 'rgba(255,249,231,.95)';
  ctx.fillRect(19, 486, space + 51, 34);
  ctx.fillStyle = '#62374b';
  ctx.textBaseline = 'middle';
  ctx.fillText(caption, 57, 504, space);
  ctx.fillStyle = '#cb5568';
  ctx.translate(38, 503);
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(0, -5.2, 4, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(Math.PI * .4);
  }
  ctx.fillStyle = '#ffecac';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
}

export function previewPrint(canvas, settings, stamp) {
  const show = settings.postcard || settings.stamp;
  canvas.hidden = !show;
  if (!show) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (!width || !height) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  artwork(ctx, width, height, settings, stamp);
}

// 少数 WebView 没有 Canvas 2D filter。按调色顺序逐步算色，避免悄悄退回原色。
function colorMatrix(effect, a) {
  if (effect === 'brightness' || effect === 'contrast') {
    return [a, 0, 0, 0, a, 0, 0, 0, a, effect === 'contrast' ? 127.5 * (1 - a) : 0];
  }
  const b = 1 - a;
  if (effect === 'sepia') return [
    b + .393 * a, .769 * a, .189 * a, .349 * a, b + .686 * a, .168 * a, .272 * a, .534 * a, b + .131 * a, 0,
  ];
  const c = effect === 'saturate' ? a : Math.cos(a * Math.PI / 180);
  const s = effect === 'saturate' ? 0 : Math.sin(a * Math.PI / 180);
  return [
    .213 + c * .787 - s * .213, .715 - c * .715 - s * .715, .072 - c * .072 + s * .928,
    .213 - c * .213 + s * .143, .715 + c * .285 + s * .140, .072 - c * .072 - s * .283,
    .213 - c * .213 - s * .787, .715 - c * .715 + s * .715, .072 + c * .928 + s * .072, 0,
  ];
}

function tintPixels(ctx, width, height, effects) {
  const image = ctx.getImageData(0, 0, width, height);
  const pixels = image.data;
  for (const [effect, amount] of effects) {
    const m = colorMatrix(effect, amount);
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      pixels[i] = r * m[0] + g * m[1] + b * m[2] + m[9];
      pixels[i + 1] = r * m[3] + g * m[4] + b * m[5] + m[9];
      pixels[i + 2] = r * m[6] + g * m[7] + b * m[8] + m[9];
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function developPhoto(source, settings, stamp) {
  const tone = photoTone(settings);
  if (!tone.css && !settings.stamp && !settings.postcard) return source;
  const canvas = document.createElement('canvas');
  const width = canvas.width = source.width, height = canvas.height = source.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  const nativeFilter = 'filter' in ctx;
  if (nativeFilter && tone.css) ctx.filter = tone.css;
  ctx.drawImage(source, 0, 0);
  if (nativeFilter) ctx.filter = 'none';
  else if (tone.css) tintPixels(ctx, width, height, tone.effects);
  artwork(ctx, width, height, settings, stamp);
  return canvas;
}

// 高分辨率只借用一帧。即使编码失败也要恢复像素比、机位、支架及移轴设置。
export function capturePhoto(app, town, settings, stamp, makeThumb) {
  const ratio = app.pixelRatio;
  const amount = app.finish.uniforms.amount.value;
  const camera = town.camera;
  const target = Math.min(3, 2400 / Math.max(app.width, app.height));
  try {
    if (target > ratio) {
      app.pixelRatio = target;
      app.resize();
    }
    frameCamera(camera, settings);
    app.finish.uniforms.amount.value = 0;
    if (app.usePost) app.composer.render(0);
    else app.renderer.render(town.scene, camera);
    const canvas = developPhoto(app.canvas, settings, stamp);
    const url = canvas.toDataURL('image/jpeg', .93);
    if (!url.startsWith('data:image/jpeg;base64,')) return null;
    return { url, thumbUrl: makeThumb(canvas, ''), width: canvas.width, height: canvas.height };
  } finally {
    app.finish.uniforms.amount.value = amount;
    if (app.pixelRatio !== ratio) {
      app.pixelRatio = ratio;
      app.resize();
    }
    frameCamera(camera, settings);
  }
}
