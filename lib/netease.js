/**
 * 网易云 API 客户端（Node 侧）。
 *
 * 所有请求走 https://music.163.com；需要签名的接口用 weapi（见 weapi.js），
 * 其余走公开 JSON 接口。Cookie 只在本模块内存中，由 index.js 负责落盘。
 */
'use strict';

const { buildForm } = require('./weapi');
const { request, parseJson } = require('./http');
const { parseLyricPayload } = require('./lyrics');

const API_ROOT = 'https://music.163.com';
const QUALITY_LEVEL = {
  128000: 'standard',
  320000: 'higher',
};
const SEARCH_TYPE = { song: 1, playlist: 1000, album: 10 };
const URL_CACHE_TTL = 5 * 60 * 1000;

function mergeCookie(existing, setCookies) {
  const map = new Map();
  const put = (pair) => {
    const text = String(pair || '').trim();
    if (!text) return;
    const eq = text.indexOf('=');
    if (eq <= 0) return;
    const key = text.slice(0, eq).trim();
    const value = text.slice(eq + 1).trim();
    if (!key) return;
    if (!value) map.delete(key);
    else map.set(key, value);
  };
  for (const part of String(existing || '').split(';')) put(part);

  for (const raw of setCookies || []) {
    const first = String(raw || '').split(';')[0];
    put(first);
    const lower = String(raw || '').toLowerCase();
    const firstKey = first.split('=')[0].trim();
    if (!firstKey) continue;
    if (lower.includes('max-age=0') || lower.includes('expires=thu, 01 jan 1970')) {
      map.delete(firstKey);
    }
  }
  return Array.from(map.entries())
    .map(([key, value]) => `${key}=${value}`)
    .join('; ');
}

function toQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null) continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

function normalizeArtists(value) {
  if (Array.isArray(value)) {
    return value
      .map((artist) => (typeof artist === 'string' ? artist : artist?.name || ''))
      .filter(Boolean)
      .join(' / ');
  }
  if (value && typeof value === 'object') return String(value.name || '');
  return String(value || '');
}

function normalizeSong(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  return {
    id,
    name: String(raw.name || '未知歌曲'),
    artists: normalizeArtists(raw.ar || raw.artists),
    album: String(raw.al?.name || raw.album?.name || ''),
    cover: String(raw.al?.picUrl || raw.album?.picUrl || ''),
    duration: Math.max(0, Number(raw.dt || raw.duration) || 0),
  };
}

function normalizePlaylist(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  return {
    id,
    name: String(raw.name || '未命名歌单'),
    cover: String(raw.coverImgUrl || raw.picUrl || ''),
    trackCount: Math.max(0, Number(raw.trackCount) || 0),
    creator: String(raw.creator?.nickname || raw.creator?.name || ''),
    playCount: Math.max(0, Number(raw.playCount) || 0),
    specialType: Number(raw.specialType) || 0,
  };
}

function normalizeAlbum(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  return {
    id,
    name: String(raw.name || '未命名专辑'),
    cover: String(raw.picUrl || raw.blurPicUrl || ''),
    artist: normalizeArtists(raw.artists || raw.artist),
    size: Math.max(0, Number(raw.size || raw.songs?.length) || 0),
  };
}

class NeteaseClient {
  constructor({ logger = console } = {}) {
    this.logger = logger;
    this.cookie = '';
    this.uid = null;
    this.nickname = '';
    this.urlCache = new Map();
  }

  setSession({ cookie, uid, nickname } = {}) {
    this.cookie = String(cookie || '');
    this.uid = Number.isFinite(Number(uid)) ? Number(uid) : null;
    this.nickname = String(nickname || '');
  }

  session() {
    return { cookie: this.cookie, uid: this.uid, nickname: this.nickname };
  }

  headers(extra = {}) {
    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      Referer: 'https://music.163.com/',
      Origin: 'https://music.163.com',
      ...extra,
    };
    // 网易云对播放地址接口要求至少是 PC 客户端形态；未登录时也要带基础 Cookie
    const baseCookie = 'os=pc; appver=8.9.70';
    headers.Cookie = this.cookie
      ? mergeCookie(baseCookie, [this.cookie])
      : baseCookie;
    return headers;
  }

  async getJson(path, params) {
    const res = await request(`${API_ROOT}${path}${toQuery(params)}`, {
      method: 'GET',
      headers: this.headers(),
    });
    const json = parseJson(res.bodyText);
    if (!json || typeof json !== 'object') throw new Error(`网易云响应异常（HTTP ${res.status}）`);
    return json;
  }

  async postForm(path, form, { useCookie = true } = {}) {
    const headers = this.headers({ 'Content-Type': 'application/x-www-form-urlencoded' });
    if (!useCookie) delete headers.Cookie;
    const res = await request(`${API_ROOT}${path}`, {
      method: 'POST',
      headers,
      body: form,
    });
    this.cookie = mergeCookie(this.cookie, res.setCookies);
    const json = parseJson(res.bodyText, null);
    return { json, setCookies: res.setCookies, status: res.status };
  }

  async weapi(path, payload) {
    const res = await request(`${API_ROOT}${path}?csrf_token=`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/x-www-form-urlencoded' }),
      body: buildForm(payload),
    });
    const json = parseJson(res.bodyText);
    if (!json || typeof json !== 'object') throw new Error(`网易云响应异常（HTTP ${res.status}）`);
    if (json.code && Number(json.code) !== 200) {
      throw new Error(json.message || json.msg || `网易云错误码 ${json.code}`);
    }
    return json;
  }

  async account() {
    const json = await this.getJson('/api/nuser/account/get');
    const account = json.account || {};
    const profile = json.profile || {};
    const uid = Number(profile.userId || account.id);
    if (!Number.isFinite(uid) || uid <= 0) return null;
    this.uid = uid;
    this.nickname = String(profile.nickname || account.nickname || '');
    return { uid: this.uid, nickname: this.nickname };
  }

  async loginByCookie(cookie) {
    const previous = this.session();
    this.setSession({ cookie, uid: null, nickname: '' });
    try {
      const account = await this.account();
      if (!account) throw new Error('Cookie 无效或已过期');
      return account;
    } catch (error) {
      this.setSession(previous);
      throw error;
    }
  }

  async qrCreate() {
    const { json } = await this.postForm(
      '/api/login/qrcode/unikey',
      'type=3',
      { useCookie: false },
    );
    const key = json?.unikey;
    if (!key) throw new Error('获取登录二维码失败');
    return {
      key,
      url: `https://music.163.com/login?codekey=${encodeURIComponent(key)}`,
    };
  }

  async qrCheck(key) {
    const { json } = await this.postForm(
      '/api/login/qrcode/client/login',
      `key=${encodeURIComponent(key)}&type=3`,
    );
    const code = Number(json?.code) || 0;
    const message =
      code === 800
        ? '二维码已过期'
        : code === 801
          ? '等待扫码'
          : code === 802
            ? '已扫码，请在手机上确认'
            : code === 803
              ? '登录成功'
              : String(json?.message || '等待扫码');
    if (code === 803) {
      const account = await this.account();
      if (account) return { code, message, account };
    }
    return { code, message, account: null };
  }

  async search(keyword, type = 'song', limit = 30) {
    const text = String(keyword || '').trim();
    if (!text) throw new Error('请输入关键词');
    const searchType = SEARCH_TYPE[type] || Number(type) || SEARCH_TYPE.song;
    // 2026-12 实测：weapi 搜索从部分出口返回空 200；公开 cloudsearch 端点稳定可用
    const json = await this.getJson('/api/cloudsearch/pc', {
      s: text,
      type: searchType,
      limit: Math.min(50, Math.max(1, Number(limit) || 30)),
      offset: 0,
    });
    if (json.code && Number(json.code) !== 200) {
      throw new Error(json.message || json.msg || `网易云错误码 ${json.code}`);
    }
    const result = json.result || {};
    if (searchType === SEARCH_TYPE.playlist) {
      return {
        type: 'playlist',
        playlists: (result.playlists || []).map(normalizePlaylist).filter(Boolean),
      };
    }
    if (searchType === SEARCH_TYPE.album) {
      return {
        type: 'album',
        albums: (result.albums || []).map(normalizeAlbum).filter(Boolean),
      };
    }
    return {
      type: 'song',
      songs: (result.songs || []).map(normalizeSong).filter(Boolean),
    };
  }

  async hotPlaylists(limit = 30) {
    const json = await this.getJson('/api/personalized/playlist', {
      limit: Math.min(50, Math.max(1, Number(limit) || 30)),
    });
    return (json.result || []).map(normalizePlaylist).filter(Boolean);
  }

  async playlistDetail(id) {
    const playlistId = Number(id);
    if (!Number.isFinite(playlistId) || playlistId <= 0) throw new Error('无效的歌单 id');
    const json = await this.getJson('/api/v6/playlist/detail', { id: playlistId, n: 1000 });
    const playlist = json.playlist;
    if (!playlist) throw new Error('歌单不存在或不可见');
    const meta = normalizePlaylist(playlist) || {};
    return {
      ...meta,
      description: String(playlist.description || ''),
      songs: (playlist.tracks || []).map(normalizeSong).filter(Boolean),
    };
  }

  async albumDetail(id) {
    const albumId = Number(id);
    if (!Number.isFinite(albumId) || albumId <= 0) throw new Error('无效的专辑 id');
    const json = await this.getJson(`/api/v1/album/${albumId}`);
    const album = json.album || json;
    const meta = normalizeAlbum(album) || {};
    return {
      ...meta,
      songs: (album.songs || json.songs || []).map(normalizeSong).filter(Boolean),
    };
  }

  async songUrl(id, br = 320000) {
    const songId = Number(id);
    if (!Number.isFinite(songId) || songId <= 0) throw new Error('无效的歌曲 id');
    const quality = QUALITY_LEVEL[Number(br)] ? Number(br) : 320000;
    const cacheKey = `${songId}:${quality}`;
    const cached = this.urlCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.url;

    const json = await this.getJson('/api/song/enhance/player/url/v1', {
      ids: `[${songId}]`,
      level: QUALITY_LEVEL[quality],
      encodeType: 'mp3',
    });
    if (json.code && Number(json.code) !== 200) {
      throw new Error(json.message || json.msg || `网易云错误码 ${json.code}`);
    }
    const item = Array.isArray(json.data) ? json.data[0] : null;
    const url = item && typeof item.url === 'string' ? item.url : '';
    if (!url) return null;
    this.urlCache.set(cacheKey, { url, expiresAt: Date.now() + URL_CACHE_TTL });
    return url;
  }

  async lyric(id) {
    const songId = Number(id);
    if (!Number.isFinite(songId) || songId <= 0) throw new Error('无效的歌曲 id');
    const json = await this.getJson('/api/song/lyric', {
      id: songId,
      lv: 1,
      kv: 1,
      tv: -1,
    });
    return parseLyricPayload(json);
  }

  requireLogin() {
    if (!this.cookie || !this.uid) throw new Error('请先登录网易云账号');
  }

  async myPlaylists() {
    this.requireLogin();
    const json = await this.getJson('/api/user/playlist', {
      uid: this.uid,
      limit: 1000,
      offset: 0,
    });
    return (json.playlist || []).map(normalizePlaylist).filter(Boolean);
  }

  async myAlbums() {
    this.requireLogin();
    const json = await this.getJson('/api/album/sublist', { limit: 1000, offset: 0 });
    const albums = [];
    for (const month of json.monthData || []) {
      for (const album of month.weekData || []) {
        const normalized = normalizeAlbum(album);
        if (normalized) albums.push(normalized);
      }
    }
    return albums;
  }

  async likedIds() {
    this.requireLogin();
    const cacheKey = `liked:${this.uid}`;
    const cached = this.urlCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.ids;

    let ids = [];
    try {
      const json = await this.getJson('/api/song/like/get', { uid: this.uid });
      if (Array.isArray(json.ids)) ids = json.ids.map(Number).filter((n) => n > 0);
    } catch {
      // 旧接口不可用时回退到「我喜欢的音乐」歌单
    }
    if (ids.length === 0) {
      const playlists = await this.myPlaylists();
      const liked = playlists.find((item) => item.specialType === 5) || playlists[0];
      if (liked) {
        const detail = await this.playlistDetail(liked.id);
        ids = detail.songs.map((song) => song.id);
      }
    }
    this.urlCache.set(cacheKey, { ids, expiresAt: Date.now() + 30_000 });
    return ids;
  }

  async like(id, likeIt) {
    this.requireLogin();
    const songId = Number(id);
    if (!Number.isFinite(songId) || songId <= 0) throw new Error('无效的歌曲 id');
    // 公开表单端点；weapi 的 radio/like 在当前出口同样返回空 200
    const res = await request(
      `${API_ROOT}/api/radio/like?alg=itembased&trackId=${songId}&like=${likeIt !== false}&csrf_token=`,
      {
        method: 'POST',
        headers: this.headers({ 'Content-Type': 'application/x-www-form-urlencoded' }),
        body: '',
      },
    );
    const json = parseJson(res.bodyText, null);
    if (!json || typeof json !== 'object') throw new Error('收藏请求失败');
    if (json.code && Number(json.code) !== 200) {
      throw new Error(json.message || json.msg || `网易云错误码 ${json.code}`);
    }
    this.urlCache.delete(`liked:${this.uid}`);
    return { liked: likeIt !== false };
  }
}

module.exports = {
  API_ROOT,
  QUALITY_LEVEL,
  SEARCH_TYPE,
  NeteaseClient,
  mergeCookie,
  normalizeAlbum,
  normalizePlaylist,
  normalizeSong,
};
