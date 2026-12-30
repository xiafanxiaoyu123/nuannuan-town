// 腾讯云 UserSig v2 签发。忠实移植官方 tls-sig-api-v2@1.0.2 的 TLSSigAPIv2.genUserSig
// 仅保留无 userbuf 的分支。许可见 docs/licenses/tls-sig-api-v2-MIT.txt。
// 保持服务器零 npm 依赖；SecretKey 只经 process.env 进入本模块，不落日志。
'use strict';
const { createHmac } = require('node:crypto');
const { deflateSync } = require('node:zlib');

const base64UrlEscape = (str) => str.replace(/\+/g, '*').replace(/\//g, '-').replace(/=/g, '_');

function hmacsha256(key, sdkappid, identifier, currTime, expire) {
  let contentToBeSigned = 'TLS.identifier:' + identifier + '\n';
  contentToBeSigned += 'TLS.sdkappid:' + sdkappid + '\n';
  contentToBeSigned += 'TLS.time:' + currTime + '\n';
  contentToBeSigned += 'TLS.expire:' + expire + '\n';
  const hmac = createHmac('sha256', key);
  return hmac.update(contentToBeSigned).digest('base64');
}

// sdkappid: Number；key: SecretKey 字符串；identifier: 限 32 字节字母数字下划线连词符。
// 返回值即 TRTC 进房参数 userSig。expire 单位秒。
function genUserSig({ sdkAppId, secretKey, userId, expire = 3600 }) {
  if (!Number.isInteger(sdkAppId) || sdkAppId <= 0) throw new Error('sdkAppId 无效');
  if (typeof secretKey !== 'string' || !secretKey) throw new Error('secretKey 未配置');
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(String(userId))) throw new Error('userId 含非法字符');
  const currTime = Math.floor(Date.now() / 1000);
  const sigDoc = {
    'TLS.ver': '2.0',
    'TLS.identifier': String(userId),
    'TLS.sdkappid': Number(sdkAppId),
    'TLS.time': Number(currTime),
    'TLS.expire': Number(expire),
  };
  sigDoc['TLS.sig'] = hmacsha256(secretKey, sdkAppId, userId, currTime, expire);
  const compressed = deflateSync(Buffer.from(JSON.stringify(sigDoc))).toString('base64');
  return base64UrlEscape(compressed);
}

module.exports = { genUserSig };
