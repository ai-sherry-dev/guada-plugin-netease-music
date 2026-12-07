/**
 * 网易云请求封装：UA/Referer、超时、逐跳重定向校验、Set-Cookie 捕获。
 *
 * Node 18+ 的全局 fetch（undici）会自动解压 gzip/br，主进程直接可用。
 * 登录接口需要读 Set-Cookie；优先 headers.getSetCookie()，旧运行时回退 raw()。
 */
'use strict';

const { assertAllowedUrl } = require('./allowlist');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const REFERER = 'https://music.163.com/';
const MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 20_000;

function getSetCookies(res) {
  const headers = res.headers;
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  if (typeof headers.raw === 'function') return headers.raw()['set-cookie'] || [];
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

function baseHeaders(extra = {}) {
  return {
    'User-Agent': USER_AGENT,
    Referer: REFERER,
    ...extra,
  };
}

function withTimeout(timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('请求超时')), timeoutMs);
  return { signal: controller.signal, done: () => clearTimeout(timer), controller };
}

/**
 * 手动跟随重定向，逐跳校验域名；返回原始 Response（body 未消费）。
 * @param {string} rawUrl
 * @param {RequestInit & { timeoutMs?: number }} options
 */
async function requestRaw(rawUrl, options = {}) {
  let url = assertAllowedUrl(rawUrl);
  let method = (options.method || 'GET').toUpperCase();
  let body = options.body;
  const timeoutMs = Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS;
  const timer = withTimeout(timeoutMs);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const res = await fetch(url, {
        method,
        body,
        headers: baseHeaders(options.headers),
        redirect: 'manual',
        signal: timer.signal,
      });

      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get('location');
        if (!location) return res;
        url = assertAllowedUrl(location, url);
        if (res.status === 303) {
          method = 'GET';
          body = undefined;
        }
        continue;
      }
      return res;
    }
    throw new Error('重定向次数过多');
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('请求超时');
    throw error;
  } finally {
    timer.done();
  }
}

/**
 * 读取完整响应（JSON/文本场景）。
 * @returns {Promise<{ status:number, headers:Headers, bodyText:string, buffer:Buffer, setCookies:string[], url:string }>}
 */
async function request(url, options = {}) {
  const res = await requestRaw(url, options);
  const buffer = Buffer.from(await res.arrayBuffer());
  return {
    status: res.status,
    headers: res.headers,
    bodyText: buffer.toString('utf-8'),
    buffer,
    setCookies: getSetCookies(res),
    url: res.url,
  };
}

/**
 * 流式响应（音频代理场景），调用方负责消费/销毁 body。
 */
async function requestStream(url, options = {}) {
  const res = await requestRaw(url, options);
  return {
    status: res.status,
    headers: res.headers,
    body: res.body,
    setCookies: getSetCookies(res),
    url: res.url,
  };
}

function parseJson(text, fallback = null) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

module.exports = {
  USER_AGENT,
  REFERER,
  getSetCookies,
  parseJson,
  request,
  requestRaw,
  requestStream,
};
