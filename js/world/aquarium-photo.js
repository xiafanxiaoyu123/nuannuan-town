import { THREE } from '../core/kit.js';

// 鱼群保持按下快门这一帧的姿态，只借用当前 renderer 的离屏目标，不动屏幕画布尺寸。
export function aquariumPhoto(renderer, scene, camera, viewport) {
  const { width: w, height: h } = viewport;
  const width = Math.min(2400, Math.max(1280, Math.round(w * renderer.getPixelRatio())));
  const height = Math.round(h * width / w);
  const target = new THREE.WebGLRenderTarget(width,height,{ colorSpace:THREE.SRGBColorSpace });
  const previous = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    const bytes = new Uint8Array(width*height*4);
    renderer.readRenderTargetPixels(target,0,0,width,height,bytes);
    const canvas = document.createElement('canvas');
    canvas.width=width; canvas.height=height;
    const ctx = canvas.getContext('2d',{alpha:false});
    const image = ctx.createImageData(width,height);
    const stride=width*4;
    for (let y=0;y<height;y++) image.data.set(bytes.subarray(y*stride,(y+1)*stride),(height-1-y)*stride);
    ctx.putImageData(image,0,0);
    const url=canvas.toDataURL('image/jpeg',.94);
    return url.startsWith('data:image/jpeg;base64,') ? { url, width, height } : null;
  } finally {
    renderer.setRenderTarget(previous);
    target.dispose();
  }
}
