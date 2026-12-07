/**
 * 外部 URL 白名单：只允许网易云自有域名，避免插件路由被当成开放代理/SSRF 跳板。
 *
 * 覆盖：
 * - music.163.com 及其子域（API / 登录回调）
 * - *.music.126.net（音频 CDN、封面 CDN）
 */
'use strict';

const ALLOWED_SUFFIXES = ['music.126.net', 'music.163.com'];
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function isAllowedHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  if (host === 'localhost' || host === '::1' || host.endsWith('.localhost')) return false;
  if (IPV4_RE.test(host) || host.includes(':')) return false;
  return ALLOWED_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

function assertAllowedUrl(raw, base) {
  let url;
  try {
    url = new URL(String(raw), base);
  } catch {
    throw new Error('无效的 URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`不允许的协议: ${url.protocol}`);
  }
  if (!isAllowedHost(url.hostname)) {
    throw new Error(`不允许的域名: ${url.hostname}`);
  }
  return url;
}

module.exports = { ALLOWED_SUFFIXES, isAllowedHost, assertAllowedUrl };
