import { LOCAL_PLAY } from './local-play-mode.js';

// 浏览器使用同源服务。原生宿主仅在明确配置时连接自己的服务器。
const API_BASE = String(globalThis.__NIKKI_API_BASE__ || '').replace(/\/$/, '');
const NATIVE_API_PRIMARY = '';
const NATIVE_API_FALLBACK_BASE = String(globalThis.__NIKKI_API_FALLBACK_BASE__ || '').replace(/\/$/, '');
const isNativeHost = () => !!globalThis.NikkiNative?.setOrientation
  || !!globalThis.Capacitor?.isNativePlatform?.();
export const apiBase = () => API_BASE || (isNativeHost() ? NATIVE_API_PRIMARY : '');
// 只对原生端、且未显式覆盖地址时启用回退，避免把本地验收/测试流量打到公网。
const apiFallbackBase = () => (!API_BASE && isNativeHost() && NATIVE_API_FALLBACK_BASE !== NATIVE_API_PRIMARY
  ? NATIVE_API_FALLBACK_BASE : '');
// 网络层失败（DNS/连接/TLS/超时）或站点级故障才值得换域名重试；业务 4xx（如 401/403/409）
// 说明服务器已经答复，换域名只会重复同一结果。
const shouldRetryOnFallback = (error) => !!error
  && (error.name === 'TypeError' || error.name === 'AbortError'
    || error.status === 404 || error.status === 502 || error.status === 503 || error.status === 504);
// 单文件网页没有同源 API。显式指定服务或由原生宿主提供地址时仍走原请求链。
export function serviceMissing() {
  const protocol = globalThis.location?.protocol;
  return (protocol === 'app:' && !API_BASE) || ((protocol === 'file:' || isNativeHost()) && !apiBase());
}

function missingSave(path, response, body) {
  return path === '/api/save' && response.status === 404 &&
    (body?.code === 'SAVE_NOT_FOUND' || (!body?.code && body?.error === '还没有云存档'));
}

async function answer(response) {
  let body = null;
  try { body = await response.json(); } catch { /* 未提供 JSON 的站点错误 */ }
  return { response, body };
}

// 旧站是一次传输回退。主站明确给出的业务答复和用户已取消的请求都不能再送一次。
async function sendRequest(path, options, headers) {
  const send = async base => answer(await fetch(base + path, { ...options, headers, credentials: 'include', cache: 'no-store' }));
  const fallback = apiFallbackBase();
  let primary;
  try { primary = await send(apiBase()); }
  catch (error) {
    if (!fallback || options.signal?.aborted || !shouldRetryOnFallback(error)) throw error;
    return send(fallback);
  }
  const { response, body } = primary;
  if (response.ok || !fallback || options.signal?.aborted || !shouldRetryOnFallback(response)) return primary;
  if (response.status === 404 && (missingSave(path, response, body) || body?.code || body?.error)) return primary;
  try { return await send(fallback); }
  catch (error) {
    if (options.signal?.aborted) throw error;
    return primary;
  }
}

export async function request(path, options = {}) {
  if (LOCAL_PLAY) throw new Error('本地自由试玩无需登录，进度保存在当前设备的独立试玩档中');
  if (serviceMissing()) {
    const error = new Error(globalThis.location.protocol === 'file:'
      ? '当前是离线网页版。请在联网版登录，或在设置中导出本机存档。'
      : '此版本未配置账号服务器。可用本机存档并在设置中导出备份。');
    error.status = 503;
    error.code = 'API_BASE_MISSING';
    throw error;
  }
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const { response, body } = await sendRequest(path, options, headers);
  if (response.ok) return body;
  const empty = missingSave(path, response, body);
  const missing = response.status === 404 && !empty && /^\/api\/(?:auth\/|account\/|save$)/.test(path);
  const error = new Error(missing
    ? '账号服务暂时无法使用，请稍后重试。请检查服务器的账号接口或启动地址。'
    : (body?.error || `请求失败（${response.status}）`));
  error.status = missing ? 503 : response.status;
  error.code = missing ? 'API_ENDPOINT_MISSING' : empty ? 'SAVE_NOT_FOUND' : undefined;
  error.body = body;
  throw error;
}
