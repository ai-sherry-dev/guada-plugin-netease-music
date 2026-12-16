/**
 * 网易云音乐浮窗 — 后端半身。
 *
 * onLoad 只注册 RPC / 路由 / overlay slot；真正读状态、连网易云都放 onStart。
 * 登录 Cookie 只在本进程内存与 getDataDir()/state.json 中，RPC 永不回传。
 */
'use strict';

const path = require('node:path');

// 开发期热重载：宿主的 reload 只清入口模块缓存，不清 lib/ 子模块。
// 入口加载时主动清掉本插件目录下的缓存，保证改完 lib 点“重载”即可生效。
try {
  const pluginRoot = `${__dirname}${path.sep}`;
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(pluginRoot)) delete require.cache[key];
  }
} catch {
  /* 清理失败不影响加载 */
}

const { Readable } = require('node:stream');

const { NeteaseClient } = require('./lib/netease');
const { loadState, saveState, normalizePlayback, sanitizeCookie } = require('./lib/state');
const { toSvg } = require('./lib/qr');
const { assertAllowedUrl } = require('./lib/allowlist');
const { request, requestStream } = require('./lib/http');

const PLUGIN_ID = 'netease-music';
const MAX_COVER_BYTES = 8 * 1024 * 1024;

function sendJson(res, status, payload) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

class NeteaseMusicPlugin {
  constructor() {
    this.manifest = {
      id: PLUGIN_ID,
      name: '网易云音乐',
      version: '0.1.3',
      description: '网易云音乐浮窗播放器：搜索/歌单/歌词/队列/扫码登录',
      category: 'user',
      apiVersion: 4,
    };
    this.api = null;
    this.client = null;
    this.dataDir = '';
    this.state = null;
    this.stopped = false;
  }

  async onLoad(api) {
    this.api = api;
    this.client = new NeteaseClient({ logger: console });

    this.registerRpc(api);
    this.registerRoutes(api);

    api.registerNls?.('zh', {
      'neteaseMusic.name': '网易云音乐',
    });

    api.registerSlot({
      name: 'overlay',
      component: 'MusicOverlay',
      mode: 'single',
      order: 120,
      loadMode: 'immediate',
      meta: { label: '%neteaseMusic.name%' },
    });

    // 标题栏图标：宿主只消费 meta；点击动作由 overlay 通过 host.registerTitlebarAction 注册。
    api.registerSlot({
      name: 'shell.titlebar',
      component: 'MusicOverlay',
      mode: 'single',
      order: 120,
      loadMode: 'lazy',
      meta: { label: '%neteaseMusic.name%' },
    });
  }

  async onStart() {
    if (!this.api) return;
    this.stopped = false;
    this.dataDir = this.api.getDataDir();
    this.state = await loadState(this.dataDir);
    this.client.setSession(this.state.account);
    if (this.state.account.cookie) {
      void this.refreshSession();
    }
  }

  async onStop() {
    this.stopped = true;
    this.client?.urlCache?.clear();
  }

  async onUnload() {
    await this.persist();
    this.client?.urlCache?.clear();
  }

  async refreshSession() {
    try {
      const account = await this.client.account();
      if (account && this.state) {
        this.state.account.uid = account.uid;
        this.state.account.nickname = account.nickname;
        await this.persist();
      }
    } catch (error) {
      // 登录态过期不阻断插件；下次前端查询会如实返回 loggedIn=false
      console.warn('[netease-music] session refresh failed:', error?.message || error);
    }
  }

  async persist() {
    if (!this.dataDir || !this.state) return;
    this.state = await saveState(this.dataDir, this.state);
    this.client?.setSession(this.state.account);
  }

  requireState() {
    if (!this.state) throw new Error('插件尚未启动');
    return this.state;
  }

  registerRpc(api) {
    const self = this;

    api.registerRpc({
      search: async (args) =>
        self.client.search(args?.keyword, args?.type || 'song', args?.limit),

      hot_playlists: async (args) => self.client.hotPlaylists(args?.limit),

      playlist_detail: async (args) => self.client.playlistDetail(args?.id),

      album_detail: async (args) => self.client.albumDetail(args?.id),

      my_playlists: async () => self.client.myPlaylists(),

      my_albums: async () => self.client.myAlbums(),

      liked_ids: async () => self.client.likedIds(),

      like: async (args) => self.client.like(args?.id, args?.like !== false),

      song_url: async (args) => ({
        url: await self.client.songUrl(args?.id, args?.quality),
      }),

      lyric: async (args) => self.client.lyric(args?.id),

      login_status: async () => {
        const state = self.requireState();
        return {
          loggedIn: Boolean(state.account.cookie),
          uid: state.account.uid,
          nickname: state.account.nickname,
        };
      },

      login_qr_create: async () => {
        const qr = await self.client.qrCreate();
        return { key: qr.key, url: qr.url, svg: toSvg(qr.url, { scale: 4, quiet: 4 }) };
      },

      login_qr_check: async (args) => {
        const state = self.requireState();
        const result = await self.client.qrCheck(args?.key);
        if (result.code === 803 && result.account) {
          state.account = {
            cookie: self.client.cookie,
            uid: result.account.uid,
            nickname: result.account.nickname,
          };
          await self.persist();
        }
        return {
          code: result.code,
          message: result.message,
          account: result.account,
          loggedIn: Boolean(state.account.cookie),
        };
      },

      login_cookie_set: async (args) => {
        const state = self.requireState();
        const cookie = sanitizeCookie(args?.cookie);
        if (!cookie) throw new Error('请提供 Cookie');
        const account = await self.client.loginByCookie(cookie);
        state.account = {
          cookie: self.client.cookie || cookie,
          uid: account.uid,
          nickname: account.nickname,
        };
        await self.persist();
        return { loggedIn: true, uid: account.uid, nickname: account.nickname };
      },

      logout: async () => {
        const state = self.requireState();
        state.account = { cookie: '', uid: null, nickname: '' };
        self.client.setSession(state.account);
        await self.persist();
        return { ok: true };
      },

      state_load: async () => {
        const state = self.requireState();
        return { playback: state.playback || null };
      },

      state_save: async (args) => {
        const state = self.requireState();
        state.playback = normalizePlayback(args?.state);
        await self.persist();
        return { ok: true };
      },
    });
  }

  registerRoutes(api) {
    const self = this;

    api.registerRoute({
      method: 'GET',
      path: 'stream/:id',
      handler: (req, res, ctx) => self.handleStream(req, res, ctx),
    });

    api.registerRoute({
      method: 'GET',
      path: 'cover',
      handler: (req, res, ctx) => self.handleCover(req, res, ctx),
    });
  }

  async handleStream(req, res, ctx) {
    try {
      const id = Number(ctx.params?.id);
      if (!Number.isFinite(id) || id <= 0) {
        return sendJson(res, 400, { error: '无效的歌曲 id' });
      }
      const quality = Number(ctx.query?.quality) || 320000;
      const url = await this.client.songUrl(id, quality);
      if (!url) {
        return sendJson(res, 404, {
          error: '该歌曲暂无可用播放地址（版权或会员限制）',
        });
      }

      const range = req.headers?.range;
      const upstream = await requestStream(url, {
        timeoutMs: 30_000,
        headers: {
          ...(range ? { Range: range } : {}),
          ...(this.client.cookie ? { Cookie: this.client.cookie } : {}),
        },
      });

      if (upstream.status >= 400) {
        return sendJson(res, 502, { error: `上游音频 HTTP ${upstream.status}` });
      }

      res.statusCode = upstream.status;
      const headers = [
        'content-type',
        'content-length',
        'content-range',
        'accept-ranges',
        'last-modified',
        'etag',
      ];
      for (const name of headers) {
        const value = upstream.headers.get(name);
        if (value) res.setHeader(name, value);
      }
      if (!res.getHeader('content-type')) res.setHeader('Content-Type', 'audio/mpeg');
      if (!res.getHeader('accept-ranges')) res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'no-store');

      if (!upstream.body) return res.end();

      const nodeStream = Readable.fromWeb(upstream.body);
      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        // Readable.fromWeb 会锁住原 stream；destroy 子流即可取消上游读取，
        // 不要再对 upstream.body 调 cancel（会抛 ERR_INVALID_STATE）。
        try { nodeStream.destroy(); } catch { /* already closed */ }
      };
      req.on('close', cleanup);
      res.on('close', cleanup);
      nodeStream.on('error', () => {
        cleanup();
        try { res.destroy(); } catch { /* ignore */ }
      });
      nodeStream.pipe(res);
    } catch (error) {
      console.warn('[netease-music] stream failed:', error?.message || error);
      sendJson(res, 502, { error: String(error?.message || error) });
    }
  }

  async handleCover(req, res, ctx) {
    try {
      const raw = String(ctx.query?.url || '');
      if (!raw) return sendJson(res, 400, { error: '缺少封面地址' });
      const target = assertAllowedUrl(raw);
      const upstream = await request(target.href, { timeoutMs: 15_000 });
      if (upstream.status >= 400) {
        return sendJson(res, 502, { error: `上游封面 HTTP ${upstream.status}` });
      }
      const type = String(upstream.headers.get('content-type') || '');
      if (!type.toLowerCase().startsWith('image/')) {
        return sendJson(res, 415, { error: '上游返回的不是图片' });
      }
      if (upstream.buffer.length > MAX_COVER_BYTES) {
        return sendJson(res, 413, { error: '封面过大' });
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', type);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.end(upstream.buffer);
    } catch (error) {
      sendJson(res, 400, { error: String(error?.message || error) });
    }
  }
}

module.exports = NeteaseMusicPlugin;
module.exports.default = NeteaseMusicPlugin;
module.exports.NeteaseMusicPlugin = NeteaseMusicPlugin;
