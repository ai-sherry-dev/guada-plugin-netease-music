/* 网易云音乐浮窗 — GuaDa 插件前端（IIFE，无构建）
 *
 * 挂载点：overlay slot（宿主 GlobalPluginOverlay）
 * 共享依赖：window.__GuaDaShared__.vue / pluginApi
 * 数据：登录态与播放状态由后端 state.json 保存；本文件只存窗口位置。
 */
(function () {
  'use strict';

  const shared = window.__GuaDaShared__;
  if (!shared || !shared.vue) {
    console.error('[netease-music] __GuaDaShared__.vue is missing');
    return;
  }

  const {
    h,
    ref,
    reactive,
    computed,
    watch,
    onMounted,
    onUnmounted,
    nextTick,
  } = shared.vue;

  const PLUGIN_ID = 'netease-music';
  const POS_KEY = 'gdncm-window-v1';
  const WIN_W = 360;
  const WIN_H = 520;
  const MINI_W = 340;
  const MINI_H = 84;

  const ICONS = {
    music: 'M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z',
    play: 'M8 5v14l11-7z',
    pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    prev: 'M6 6h2v12H6zm3.5 6L18 6v12z',
    next: 'M16 6h2v12h-2zM14.5 12L6 6v12z',
    volume: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z',
    mute: 'M3 9v6h4l5 5V4L7 9H3zm18.3-1.3-1.4-1.4L17 9.2l-2.9-2.9-1.4 1.4L15.6 10l-2.9 2.9 1.4 1.4L17 11.4l2.9 2.9 1.4-1.4L18.4 10l2.9-1.3z',
    loop: 'M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z',
    shuffle: 'M17 3h4v4l-2-2-4 4-2-2 4-4-2-2zM3 7l4-4 2 2-4 4-2-2zm14 10 2-2 2 2-4 4-4-4 2-2 2 2 2-2zM3 17l4-4 2 2-4 4-2-2z',
    list: 'M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z',
    lyrics: 'M4 6h16v2H4zm0 5h10v2H4zm0 5h7v2H4zm12-6a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
    discover: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm3.5 6.5-2 5-5 2 2-5 5-2z',
    settings: 'M4 6h10v2H4zm12 0h4v2h-4zM4 11h4v2H4zm6 0h10v2H10zM4 16h10v2H4zm12 0h4v2h-4z',
    minus: 'M5 11h14v2H5z',
    x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
    expand: 'M4 4h6v2H6v4H4V4zm10 0h6v6h-2V6h-4V4zM4 14h2v4h4v2H4v-6zm14 0h2v6h-6v-2h4v-4z',
    heart: 'M12 21s-7.5-4.6-9.3-9A5.3 5.3 0 0 1 12 6.3 5.3 5.3 0 0 1 21.3 12C19.5 16.4 12 21 12 21z',
    plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z',
    trash: 'M6 7h12l-1 14H7L6 7zm3-3h6l1 2H8l1-2z',
    search: 'M10 4a6 6 0 1 0 3.5 10.9l4.3 4.3 1.4-1.4-4.3-4.3A6 6 0 0 0 10 4zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
    qr: 'M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm10 0h2v2h-2v-2zm2 2h2v2h-2v-2zm-2 2h2v2h-2v-2zm2 2h2v2h-2v-2z',
  };

  function icon(name, size) {
    const px = size || 16;
    return h(
      'svg',
      {
        width: px,
        height: px,
        viewBox: '0 0 24 24',
        fill: 'currentColor',
        'aria-hidden': 'true',
      },
      [h('path', { d: ICONS[name] || ICONS.music })],
    );
  }

  function formatTime(ms) {
    const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  function formatCount(value) {
    const n = Number(value) || 0;
    if (n >= 100000000) return `${(n / 100000000).toFixed(1)} 亿`;
    if (n >= 10000) return `${(n / 10000).toFixed(1)} 万`;
    return String(n);
  }

  const CSS = `
.gdncm-root { position: fixed; inset: 0; pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; font-size: 13px; color: var(--gd-color-text, #eee); }
.gdncm-window, .gdncm-mini, .gdncm-disc { pointer-events: auto; -webkit-app-region: no-drag; }
.gdncm-window { position: absolute; width: ${WIN_W}px; border-radius: 14px; overflow: hidden; background: var(--gd-color-overlay-bg, var(--gd-color-surface, #1a1a20)); border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(255,255,255,.09))); box-shadow: 0 16px 44px rgba(0,0,0,.38); }
.gdncm-header { display: flex; align-items: center; height: 40px; padding: 0 6px 0 12px; cursor: move; user-select: none; }
.gdncm-brand { display: flex; align-items: center; gap: 7px; flex: 1; min-width: 0; font-weight: 600; }
.gdncm-brand .gdncm-logo { color: #ec4141; display: flex; }
.gdncm-iconbtn { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border: none; border-radius: 7px; background: transparent; color: var(--gd-color-text-gray, rgba(255,255,255,.7)); cursor: pointer; flex: none; }
.gdncm-iconbtn:hover { background: var(--gd-color-surface-hover, rgba(127,127,127,.16)); color: var(--gd-color-text, #fff); }
.gdncm-iconbtn:disabled { opacity: .4; cursor: default; }
.gdncm-tabs { display: flex; border-top: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(255,255,255,.08))); border-bottom: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(255,255,255,.08))); }
.gdncm-tab { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 7px 0 6px; border: none; background: transparent; color: var(--gd-color-text-gray, rgba(255,255,255,.55)); cursor: pointer; font-size: 10px; border-bottom: 2px solid transparent; }
.gdncm-tab.active { color: #ec4141; border-bottom-color: #ec4141; }
.gdncm-body { height: ${WIN_H - 84}px; position: relative; overflow: hidden; }
.gdncm-scroll { height: 100%; overflow-y: auto; scrollbar-width: none; }
.gdncm-scroll::-webkit-scrollbar { width: 0; height: 0; }
.gdncm-empty { padding: 36px 20px; text-align: center; color: var(--gd-color-text-gray, rgba(255,255,255,.45)); line-height: 1.8; }
.gdncm-play { display: flex; flex-direction: column; align-items: center; padding: 16px 18px 12px; height: 100%; box-sizing: border-box; gap: 10px; }
.gdncm-cover { width: 170px; height: 170px; border-radius: 12px; object-fit: cover; box-shadow: 0 8px 24px rgba(0,0,0,.35); background: var(--gd-color-surface-subtle, rgba(127,127,127,.14)); flex: none; }
.gdncm-cover-ph { display: flex; align-items: center; justify-content: center; color: var(--gd-color-text-gray, rgba(255,255,255,.35)); }
.gdncm-now { text-align: center; width: 100%; min-width: 0; }
.gdncm-now-name { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gdncm-now-art { margin-top: 3px; font-size: 12px; color: var(--gd-color-text-gray, rgba(255,255,255,.5)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gdncm-progress { display: flex; align-items: center; gap: 8px; width: 100%; color: var(--gd-color-text-gray, rgba(255,255,255,.55)); font-size: 11px; font-variant-numeric: tabular-nums; }
.gdncm-range { flex: 1; accent-color: #ec4141; cursor: pointer; margin: 0; min-width: 0; }
.gdncm-controls { display: flex; align-items: center; justify-content: center; gap: 14px; width: 100%; }
.gdncm-ctl { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border: none; border-radius: 50%; background: transparent; color: var(--gd-color-text-gray, rgba(255,255,255,.8)); cursor: pointer; }
.gdncm-ctl:hover { background: var(--gd-color-surface-hover, rgba(127,127,127,.16)); color: var(--gd-color-text, #fff); }
.gdncm-ctl.on { color: #ec4141; }
.gdncm-ctl.main { width: 46px; height: 46px; background: #ec4141; color: #fff; box-shadow: 0 4px 14px rgba(236,65,65,.36); }
.gdncm-ctl.main:hover { background: #d93636; }
.gdncm-bottom { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 8px; margin-top: auto; }
.gdncm-vol { display: flex; align-items: center; gap: 6px; color: var(--gd-color-text-gray, rgba(255,255,255,.6)); }
.gdncm-vol .gdncm-range { width: 84px; flex: none; }
.gdncm-mode { display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(255,255,255,.12))); background: transparent; color: var(--gd-color-text-gray, rgba(255,255,255,.65)); border-radius: 8px; padding: 4px 8px; cursor: pointer; font-size: 11px; }
.gdncm-mode.on { color: #ec4141; border-color: rgba(236,65,65,.45); }
.gdncm-lrc { height: 100%; overflow-y: auto; padding: 22px 20px 40px; text-align: center; line-height: 2; scrollbar-width: none; }
.gdncm-lrc::-webkit-scrollbar { width: 0; }
.gdncm-lrc-line { padding: 3px 0; color: var(--gd-color-text-gray, rgba(255,255,255,.5)); cursor: pointer; transition: color .2s, transform .2s; }
.gdncm-lrc-line.active { color: var(--gd-color-text, #fff); font-weight: 700; transform: scale(1.04); }
.gdncm-lrc-tr { font-size: 12px; color: var(--gd-color-text-gray, rgba(255,255,255,.4)); line-height: 1.5; }
.gdncm-searchbar { position: sticky; top: 0; z-index: 2; display: flex; gap: 6px; padding: 9px 10px; border-bottom: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.18))); background: var(--gd-color-overlay-bg, var(--gd-color-surface, #1a1a20)); }
.gdncm-input { flex: 1; min-width: 0; height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--gd-color-field-outline-border, var(--gd-color-border, rgba(127,127,127,.3))); background: var(--gd-color-field-bg, var(--gd-color-surface-subtle, rgba(127,127,127,.12))); color: var(--gd-color-text, #eee); font-size: 12px; outline: none; }
.gdncm-input:focus { border-color: #ec4141; }
.gdncm-seg { display: flex; border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.22))); border-radius: 8px; overflow: hidden; flex: none; }
.gdncm-seg button { border: none; background: transparent; color: var(--gd-color-text-gray, rgba(255,255,255,.6)); padding: 0 9px; height: 30px; font-size: 11px; cursor: pointer; }
.gdncm-seg button.on { background: #ec4141; color: #fff; }
.gdncm-scopes { display: flex; gap: 6px; padding: 8px 10px 4px; }
.gdncm-chip { border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.22))); background: transparent; color: var(--gd-color-text-gray, rgba(255,255,255,.65)); border-radius: 999px; padding: 3px 10px; font-size: 11px; cursor: pointer; }
.gdncm-chip.on { background: rgba(236,65,65,.16); color: #ec4141; border-color: rgba(236,65,65,.4); }
.gdncm-section { padding: 10px 12px 4px; font-size: 12px; color: var(--gd-color-text-gray, rgba(255,255,255,.45)); display: flex; align-items: center; gap: 6px; }
.gdncm-section::before { content: ''; width: 3px; height: 12px; background: #ec4141; border-radius: 2px; }
.gdncm-row { display: flex; align-items: center; gap: 10px; padding: 7px 12px; cursor: pointer; }
.gdncm-row:hover { background: var(--gd-color-surface-hover, rgba(127,127,127,.12)); }
.gdncm-row.cur .gdncm-row-name { color: #ec4141; }
.gdncm-row-cover { width: 38px; height: 38px; border-radius: 6px; object-fit: cover; background: var(--gd-color-surface-subtle, rgba(127,127,127,.14)); flex: none; }
.gdncm-row-idx { width: 20px; text-align: center; color: var(--gd-color-text-gray, rgba(255,255,255,.4)); font-size: 11px; flex: none; }
.gdncm-row-info { flex: 1; min-width: 0; }
.gdncm-row-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gdncm-row-sub { color: var(--gd-color-text-gray, rgba(255,255,255,.45)); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
.gdncm-row-side { color: var(--gd-color-text-gray, rgba(255,255,255,.42)); font-size: 11px; flex: none; display: flex; align-items: center; gap: 4px; }
.gdncm-add { border: none; background: transparent; color: var(--gd-color-text-gray, rgba(255,255,255,.55)); cursor: pointer; padding: 2px; display: inline-flex; }
.gdncm-add:hover { color: #ec4141; }
.gdncm-detail-head { display: flex; gap: 10px; padding: 12px; align-items: center; }
.gdncm-detail-head .gdncm-cover { width: 64px; height: 64px; border-radius: 10px; }
.gdncm-detail-title { flex: 1; min-width: 0; }
.gdncm-detail-title .t { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gdncm-detail-title .s { color: var(--gd-color-text-gray, rgba(255,255,255,.5)); font-size: 11px; margin-top: 3px; }
.gdncm-settings { padding: 12px 14px 24px; display: flex; flex-direction: column; gap: 12px; }
.gdncm-card { border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(127,127,127,.2))); border-radius: 10px; padding: 12px; background: var(--gd-color-surface-subtle, rgba(127,127,127,.06)); }
.gdncm-card-title { font-size: 12px; color: var(--gd-color-text-gray, rgba(255,255,255,.55)); margin-bottom: 8px; display: flex; align-items: center; gap: 6px; }
.gdncm-field { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 5px 0; }
.gdncm-field label { color: var(--gd-color-text-gray, rgba(255,255,255,.7)); font-size: 12px; }
.gdncm-select { height: 28px; border-radius: 7px; border: 1px solid var(--gd-color-field-outline-border, var(--gd-color-border, rgba(127,127,127,.3))); background: var(--gd-color-field-bg, var(--gd-color-surface-subtle, rgba(127,127,127,.12))); color: var(--gd-color-text, #eee); padding: 0 6px; font-size: 12px; }
.gdncm-btn { height: 28px; padding: 0 12px; border: none; border-radius: 7px; background: #ec4141; color: #fff; font-size: 12px; cursor: pointer; }
.gdncm-btn:hover { background: #d93636; }
.gdncm-btn.ghost { background: var(--gd-color-surface-subtle, rgba(127,127,127,.16)); color: var(--gd-color-text, #ddd); }
.gdncm-btn.ghost:hover { background: var(--gd-color-surface-hover, rgba(127,127,127,.24)); }
.gdncm-btn:disabled { opacity: .5; cursor: default; }
.gdncm-hint { color: var(--gd-color-text-gray, rgba(255,255,255,.45)); font-size: 11px; line-height: 1.7; }
.gdncm-cookie { width: 100%; box-sizing: border-box; min-height: 62px; resize: vertical; border-radius: 8px; border: 1px solid var(--gd-color-field-outline-border, var(--gd-color-border, rgba(127,127,127,.3))); background: var(--gd-color-field-bg, var(--gd-color-surface-subtle, rgba(127,127,127,.12))); color: var(--gd-color-text, #eee); padding: 8px 10px; font-size: 12px; font-family: inherit; line-height: 1.5; }
.gdncm-qr { width: 148px; height: 148px; margin: 8px auto; border-radius: 8px; overflow: hidden; background: #fff; }
.gdncm-qr svg { width: 100%; height: 100%; display: block; }
.gdncm-toast { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); max-width: 300px; padding: 7px 12px; border-radius: 8px; background: rgba(0,0,0,.78); color: #fff; font-size: 12px; z-index: 10; pointer-events: none; text-align: center; }
.gdncm-mini { position: absolute; width: ${MINI_W}px; min-height: ${MINI_H}px; box-sizing: border-box; display: flex; align-items: center; gap: 9px; padding: 8px 9px; border-radius: 12px; background: var(--gd-color-overlay-bg, var(--gd-color-surface, #1a1a20)); border: 1px solid var(--gd-color-surface-border, var(--gd-color-border, rgba(255,255,255,.09))); box-shadow: 0 10px 30px rgba(0,0,0,.34); cursor: move; }
.gdncm-mini-cover { width: 54px; height: 54px; border-radius: 8px; object-fit: cover; background: var(--gd-color-surface-subtle, rgba(127,127,127,.14)); flex: none; }
.gdncm-mini-cover.gdncm-cover-ph { display: flex; align-items: center; justify-content: center; color: var(--gd-color-text-gray, rgba(255,255,255,.35)); }
.gdncm-mini-info { flex: 1; min-width: 0; }
.gdncm-mini-name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gdncm-mini-art { color: var(--gd-color-text-gray, rgba(255,255,255,.5)); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
.gdncm-mini-lrc { color: var(--gd-color-text-gray, rgba(255,255,255,.62)); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 3px; }
.gdncm-disc { position: absolute; right: 22px; bottom: 22px; width: 46px; height: 46px; border-radius: 50%; border: none; background: #ec4141; color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 8px 22px rgba(236,65,65,.4); cursor: pointer; }
.gdncm-disc:hover { background: #d93636; }
.gdncm-loading { padding: 26px; text-align: center; color: var(--gd-color-text-gray, rgba(255,255,255,.5)); }
.gdncm-badge { display: inline-flex; align-items: center; padding: 0 5px; height: 16px; border-radius: 4px; background: rgba(236,65,65,.16); color: #ec4141; font-size: 10px; }
`;

  const MusicOverlay = {
    name: 'NeteaseMusicOverlay',
    props: {
      pluginId: { type: String, default: PLUGIN_ID },
      sessionId: { type: [String, Object], default: null },
      host: { type: Object, default: null },
    },
    setup(props) {
      const pid = computed(() => props.pluginId || PLUGIN_ID);
      // 宿主支持标题栏图标时不再渲染右下角圆盘；旧宿主回退保留入口。
      const hasTitlebarIcon =
        !!(props.host && typeof props.host.registerTitlebarAction === 'function');

      function call(method, args) {
        if (props.host && typeof props.host.call === 'function') {
          return props.host.call(pid.value, method, args);
        }
        return shared.pluginApi.call(pid.value, method, args);
      }

      function apiUrl(path) {
        if (props.host && typeof props.host.url === 'function') {
          return props.host.url(pid.value, path);
        }
        const base = String(shared.pluginApi.baseURL || '/api/v1').replace(/\/$/, '');
        return `${base}/plugins/${pid.value}/http/${String(path).replace(/^\/+/, '')}`;
      }

      // ── 窗口位置 ───────────────────────────────────────────────────────────
      function topReserve() {
        const api = window.electronAPI;
        if (!api) return 0;
        return api.platform === 'darwin' ? 40 : 36;
      }

      function defaultPosition() {
        return {
          x: Math.max(8, window.innerWidth - WIN_W - 24),
          y: Math.max(topReserve() + 24, window.innerHeight - WIN_H - 24),
        };
      }

      function loadPosition() {
        try {
          const saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
          if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
            return { x: saved.x, y: saved.y };
          }
        } catch {
          /* ignore */
        }
        return defaultPosition();
      }

      const pos = reactive(loadPosition());

      function clampPos() {
        const width = state.mini ? MINI_W : WIN_W;
        const height = state.mini ? MINI_H : WIN_H;
        const minY = topReserve() + 8;
        pos.x = Math.max(8, Math.min(pos.x, window.innerWidth - width - 8));
        pos.y = Math.max(minY, Math.min(pos.y, window.innerHeight - height - 8));
      }

      // ── 状态 ───────────────────────────────────────────────────────────────
      const state = reactive({
        tab: 'play',
        visible: false,
        mini: false,
        queue: [],
        index: -1,
        mode: 'order',
        vol: 0.8,
        muted: false,
        quality: 320000,
        showTrans: true,
        showMiniLrc: true,
        miniLrcScroll: true,
        miniLrcSize: 11,
      });

      const playback = reactive({
        playing: false,
        loading: false,
        time: 0,
        duration: 0,
        restoreTime: 0,
      });

      const account = reactive({ loggedIn: false, uid: null, nickname: '' });
      const qr = reactive({ key: '', svg: '', status: '', busy: false, polling: false });
      const discover = reactive({
        scope: 'hot',
        searchType: 'song',
        keyword: '',
        searching: false,
        songs: [],
        playlists: [],
        albums: [],
        hot: [],
        minePlaylists: [],
        mineAlbums: [],
        detail: null,
        detailLoading: false,
      });

      const lyrics = ref([]);
      const activeIdx = ref(-1);
      const likedIds = ref([]);
      const toast = ref(null);
      const audioRef = ref(null);
      const windowRef = ref(null);
      const miniRef = ref(null);
      const lyricBoxRef = ref(null);
      const cookieInput = ref(null);
      const rootZ = ref(0);

      let styleEl = null;
      let saveTimer = null;
      let qrTimer = null;
      let toastTimer = null;
      let dragState = null;
      let pendingSeek = 0;
      let disposeTitlebarAction = null;

      const currentSong = computed(() =>
        state.index >= 0 && state.index < state.queue.length ? state.queue[state.index] : null,
      );
      const likedSet = computed(() => new Set(likedIds.value));
      const isLiked = (id) => likedSet.value.has(Number(id));

      function showToast(message) {
        toast.value = String(message || '');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          toast.value = null;
          toastTimer = null;
        }, 2600);
      }

      // ── 持久化 ─────────────────────────────────────────────────────────────
      function snapshot() {
        const a = audioRef.value;
        const currentMs =
          a && Number.isFinite(a.currentTime) ? Math.round(a.currentTime * 1000) : 0;
        return {
          queue: state.queue.slice(0, 300),
          index: state.index,
          mode: state.mode,
          vol: state.vol,
          muted: state.muted,
          quality: state.quality,
          showTrans: state.showTrans,
          showMiniLrc: state.showMiniLrc,
          miniLrcScroll: state.miniLrcScroll,
          miniLrcSize: state.miniLrcSize,
          time: currentMs || playback.restoreTime || 0,
        };
      }

      function saveSoon() {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          saveTimer = null;
          void saveNow();
        }, 800);
      }

      async function saveNow() {
        if (saveTimer) {
          clearTimeout(saveTimer);
          saveTimer = null;
        }
        try {
          await call('state_save', { state: snapshot() });
        } catch (error) {
          console.warn('[netease-music] state save failed:', error?.message || error);
        }
      }

      function applyPlayback(raw) {
        if (!raw || typeof raw !== 'object') return;
        state.queue = Array.isArray(raw.queue) ? raw.queue.slice(0, 300) : [];
        state.index =
          state.queue.length > 0
            ? Math.min(state.queue.length - 1, Math.max(0, Number(raw.index) || 0))
            : -1;
        state.mode = ['order', 'loop', 'shuffle'].includes(raw.mode) ? raw.mode : 'order';
        state.vol = Number.isFinite(Number(raw.vol)) ? Math.min(1, Math.max(0, Number(raw.vol))) : 0.8;
        state.muted = raw.muted === true;
        state.quality = Number(raw.quality) === 128000 ? 128000 : 320000;
        state.showTrans = raw.showTrans !== false;
        state.showMiniLrc = raw.showMiniLrc !== false;
        state.miniLrcScroll = raw.miniLrcScroll !== false;
        state.miniLrcSize = [9, 11, 13].includes(Number(raw.miniLrcSize)) ? Number(raw.miniLrcSize) : 11;
        playback.restoreTime = Math.max(0, Number(raw.time) || 0);
        const a = audioRef.value;
        if (a) a.volume = state.muted ? 0 : state.vol;
      }

      // ── 音频 ───────────────────────────────────────────────────────────────
      function streamUrl(id) {
        return `${apiUrl(`stream/${encodeURIComponent(String(id))}`)}?quality=${state.quality}`;
      }

      function coverUrl(url) {
        if (!url) return '';
        return `${apiUrl('cover')}?url=${encodeURIComponent(url)}`;
      }

      function updateMediaSession(song) {
        if (!('mediaSession' in navigator) || typeof window.MediaMetadata !== 'function') return;
        try {
          navigator.mediaSession.metadata = new window.MediaMetadata({
            title: song.name,
            artist: song.artists,
            album: song.album,
            artwork: song.cover
              ? [{ src: coverUrl(song.cover), sizes: '300x300', type: 'image/jpeg' }]
              : [],
          });
        } catch {
          /* ignore */
        }
      }

      function setupMediaSession() {
        if (!('mediaSession' in navigator)) return;
        const set = (action, handler) => {
          try {
            navigator.mediaSession.setActionHandler(action, handler);
          } catch {
            /* unsupported action */
          }
        };
        set('play', () => {
          if (currentSong.value) togglePlay();
        });
        set('pause', () => togglePlay());
        set('previoustrack', () => prev());
        set('nexttrack', () => next());
        set('seekto', (details) => {
          if (details && Number.isFinite(details.seekTime)) seek(details.seekTime * 1000);
        });
      }

      function clearMediaSession() {
        if (!('mediaSession' in navigator)) return;
        for (const action of ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto']) {
          try {
            navigator.mediaSession.setActionHandler(action, null);
          } catch {
            /* ignore */
          }
        }
      }

      async function loadLyric(id) {
        try {
          const lines = await call('lyric', { id });
          lyrics.value = Array.isArray(lines) ? lines : [];
          activeIdx.value = -1;
        } catch {
          lyrics.value = [];
        }
      }

      function startCurrent(options = {}) {
        const song = currentSong.value;
        const a = audioRef.value;
        if (!song || !a) return;
        playback.loading = true;
        pendingSeek = Math.max(0, Number(options.seek) || 0);
        playback.restoreTime = pendingSeek;
        a.src = streamUrl(song.id);
        a.load();
        if (options.autoplay !== false) {
          const task = a.play();
          if (task && typeof task.catch === 'function') {
            task.catch(() => {
              playback.loading = false;
              playback.playing = false;
              showToast('播放失败：可能无版权或地址已失效');
            });
          }
        }
        void loadLyric(song.id);
        updateMediaSession(song);
      }

      function togglePlay() {
        const a = audioRef.value;
        if (!a || !currentSong.value) return;
        if (!a.src) {
          startCurrent({ autoplay: true, seek: playback.restoreTime || 0 });
          return;
        }
        if (a.paused) {
          const task = a.play();
          if (task && typeof task.catch === 'function') {
            task.catch(() => showToast('播放失败：可能无版权或地址已失效'));
          }
        } else {
          a.pause();
        }
      }

      function playSong(song, list) {
        if (!song) return;
        if (Array.isArray(list) && list.length > 0) {
          state.queue = list.slice(0, 300);
          const found = state.queue.findIndex((item) => item.id === song.id);
          state.index = found >= 0 ? found : 0;
          if (found < 0) state.queue[0] = song;
        } else {
          const found = state.queue.findIndex((item) => item.id === song.id);
          if (found >= 0) {
            state.index = found;
          } else {
            state.queue.push(song);
            state.index = state.queue.length - 1;
          }
        }
        startCurrent({ autoplay: true });
        saveSoon();
      }

      function addToQueue(song) {
        if (!song) return;
        if (state.queue.some((item) => item.id === song.id)) {
          showToast('已在队列中');
          return;
        }
        state.queue.push(song);
        if (state.index < 0) state.index = 0;
        showToast('已加入队列');
        saveSoon();
      }

      function next() {
        if (state.queue.length === 0) return;
        let index;
        if (state.mode === 'shuffle' && state.queue.length > 1) {
          do {
            index = Math.floor(Math.random() * state.queue.length);
          } while (index === state.index);
        } else {
          index = (state.index + 1) % state.queue.length;
        }
        state.index = index;
        startCurrent({ autoplay: true });
        saveSoon();
      }

      function prev() {
        if (state.queue.length === 0) return;
        const index =
          state.mode === 'shuffle'
            ? Math.floor(Math.random() * state.queue.length)
            : (state.index - 1 + state.queue.length) % state.queue.length;
        state.index = index;
        startCurrent({ autoplay: true });
        saveSoon();
      }

      function seek(ms) {
        const a = audioRef.value;
        if (!a || !Number.isFinite(Number(ms))) return;
        const seconds = Math.max(0, Number(ms) / 1000);
        try {
          a.currentTime = seconds;
          playback.time = seconds * 1000;
        } catch {
          /* not ready */
        }
        saveSoon();
      }

      function removeFromQueue(index) {
        if (index < 0 || index >= state.queue.length) return;
        const removingCurrent = index === state.index;
        state.queue.splice(index, 1);
        if (state.queue.length === 0) {
          state.index = -1;
          const a = audioRef.value;
          if (a) {
            a.pause();
            a.removeAttribute('src');
            a.load();
          }
        } else if (removingCurrent) {
          state.index = Math.min(index, state.queue.length - 1);
          const a = audioRef.value;
          if (a) {
            a.pause();
            a.removeAttribute('src');
            a.load();
          }
        } else if (index < state.index) {
          state.index -= 1;
        }
        saveSoon();
      }

      function clearQueue() {
        state.queue = [];
        state.index = -1;
        const a = audioRef.value;
        if (a) {
          a.pause();
          a.removeAttribute('src');
          a.load();
        }
        playback.playing = false;
        playback.time = 0;
        saveSoon();
      }

      function setQuality(value) {
        state.quality = Number(value) === 128000 ? 128000 : 320000;
        const a = audioRef.value;
        if (a && a.src && currentSong.value) {
          const position = a.currentTime * 1000;
          const wasPlaying = !a.paused;
          startCurrent({ autoplay: wasPlaying, seek: position });
        }
        saveSoon();
      }

      function setVolume(value) {
        state.vol = Math.min(1, Math.max(0, Number(value) || 0));
        state.muted = state.vol === 0;
        const a = audioRef.value;
        if (a) a.volume = state.muted ? 0 : state.vol;
        saveSoon();
      }

      function toggleMute() {
        state.muted = !state.muted;
        const a = audioRef.value;
        if (a) a.volume = state.muted ? 0 : state.vol;
        saveSoon();
      }

      function cycleMode() {
        state.mode =
          state.mode === 'order' ? 'loop' : state.mode === 'loop' ? 'shuffle' : 'order';
        showToast(
          state.mode === 'order' ? '顺序播放' : state.mode === 'loop' ? '单曲循环' : '随机播放',
        );
        saveSoon();
      }

      // ── 音频事件 ───────────────────────────────────────────────────────────
      function onTimeupdate(event) {
        const a = event.currentTarget;
        const ms = Math.round(a.currentTime * 1000);
        playback.time = ms;
        const list = lyrics.value;
        let index = -1;
        for (let i = 0; i < list.length; i += 1) {
          if (ms >= list[i].time) index = i;
          else break;
        }
        if (index !== activeIdx.value) activeIdx.value = index;
      }

      function onLoadedmetadata(event) {
        const a = event.currentTarget;
        playback.duration = Math.round((a.duration || 0) * 1000);
        playback.loading = false;
        if (pendingSeek > 0 && playback.duration > 0 && pendingSeek < playback.duration - 800) {
          try {
            a.currentTime = pendingSeek / 1000;
          } catch {
            /* ignore */
          }
        }
        pendingSeek = 0;
      }

      function onCanplay() {
        playback.loading = false;
      }

      function onEnded() {
        if (state.mode === 'loop') {
          const a = audioRef.value;
          if (a) {
            a.currentTime = 0;
            const task = a.play();
            if (task && typeof task.catch === 'function') task.catch(() => {});
          }
          return;
        }
        next();
      }

      function onAudioError() {
        playback.loading = false;
        playback.playing = false;
        showToast('播放失败：可能无版权或地址已失效');
      }

      function onPlay() {
        playback.playing = true;
      }

      function onPause() {
        playback.playing = false;
        saveSoon();
      }

      // ── 账号 ───────────────────────────────────────────────────────────────
      async function refreshAccount() {
        try {
          const status = await call('login_status');
          account.loggedIn = Boolean(status && status.loggedIn);
          account.uid = status?.uid || null;
          account.nickname = status?.nickname || '';
          if (account.loggedIn) void loadLiked();
        } catch {
          /* keep logged out */
        }
      }

      async function loadLiked() {
        try {
          const ids = await call('liked_ids');
          likedIds.value = Array.isArray(ids) ? ids.map(Number) : [];
        } catch {
          likedIds.value = [];
        }
      }

      async function toggleLike(song) {
        if (!song) return;
        if (!account.loggedIn) {
          showToast('请先登录网易云账号');
          return;
        }
        const nextLiked = !isLiked(song.id);
        try {
          await call('like', { id: song.id, like: nextLiked });
          if (nextLiked) likedIds.value = likedIds.value.concat(Number(song.id));
          else likedIds.value = likedIds.value.filter((id) => id !== Number(song.id));
          showToast(nextLiked ? '已收藏' : '已取消收藏');
        } catch (error) {
          showToast(error?.message || '收藏失败（可能触发风控）');
        }
      }

      function stopQr() {
        qr.polling = false;
        if (qrTimer) {
          clearInterval(qrTimer);
          qrTimer = null;
        }
      }

      async function pollQr() {
        if (!qr.polling || !qr.key) return;
        try {
          const result = await call('login_qr_check', { key: qr.key });
          qr.status = result?.message || '';
          if (result?.code === 803) {
            stopQr();
            account.loggedIn = true;
            account.uid = result.account?.uid || null;
            account.nickname = result.account?.nickname || '';
            qr.svg = '';
            showToast('登录成功');
            void loadLiked();
            if (discover.scope === 'mine') void loadMine();
          } else if (result?.code === 800) {
            stopQr();
          }
        } catch (error) {
          qr.status = error?.message || '二维码检查失败';
        }
      }

      async function startQr() {
        stopQr();
        qr.busy = true;
        qr.status = '正在获取二维码…';
        qr.svg = '';
        qr.key = '';
        try {
          const result = await call('login_qr_create');
          qr.key = result.key;
          qr.svg = result.svg || '';
          qr.status = '请使用网易云音乐 App 扫码';
          qr.polling = true;
          qrTimer = setInterval(() => void pollQr(), 2000);
          void pollQr();
        } catch (error) {
          qr.status = error?.message || '获取二维码失败';
        } finally {
          qr.busy = false;
        }
      }

      async function submitCookie() {
        const textarea = cookieInput.value;
        const value = textarea ? String(textarea.value || '').trim() : '';
        if (!value) {
          showToast('请先粘贴 Cookie');
          return;
        }
        try {
          const result = await call('login_cookie_set', { cookie: value });
          account.loggedIn = true;
          account.uid = result?.uid || null;
          account.nickname = result?.nickname || '';
          if (textarea) textarea.value = '';
          stopQr();
          qr.svg = '';
          showToast('登录成功');
          void loadLiked();
          if (discover.scope === 'mine') void loadMine();
        } catch (error) {
          showToast(error?.message || '登录失败');
        }
      }

      async function logout() {
        try {
          await call('logout');
        } catch {
          /* ignore */
        }
        account.loggedIn = false;
        account.uid = null;
        account.nickname = '';
        likedIds.value = [];
        stopQr();
        qr.svg = '';
        qr.status = '';
        discover.minePlaylists = [];
        discover.mineAlbums = [];
        showToast('已退出登录');
      }

      // ── 发现 / 搜索 ────────────────────────────────────────────────────────
      async function loadHot() {
        if (discover.hot.length > 0) return;
        try {
          const items = await call('hot_playlists', { limit: 30 });
          discover.hot = Array.isArray(items) ? items : [];
        } catch (error) {
          showToast(error?.message || '热门歌单加载失败');
        }
      }

      async function loadMine() {
        if (!account.loggedIn) {
          showToast('请先登录网易云账号');
          return;
        }
        try {
          const [playlists, albums] = await Promise.all([
            call('my_playlists'),
            call('my_albums'),
          ]);
          discover.minePlaylists = Array.isArray(playlists) ? playlists : [];
          discover.mineAlbums = Array.isArray(albums) ? albums : [];
        } catch (error) {
          showToast(error?.message || '我的音乐加载失败');
        }
      }

      async function doSearch() {
        const keyword = String(discover.keyword || '').trim();
        if (!keyword) {
          showToast('请输入关键词');
          return;
        }
        discover.searching = true;
        discover.detail = null;
        try {
          const result = await call('search', {
            keyword,
            type: discover.searchType,
          });
          if (result?.type === 'playlist') {
            discover.playlists = result.playlists || [];
            discover.songs = [];
            discover.albums = [];
          } else if (result?.type === 'album') {
            discover.albums = result.albums || [];
            discover.songs = [];
            discover.playlists = [];
          } else {
            discover.songs = result?.songs || [];
            discover.playlists = [];
            discover.albums = [];
          }
        } catch (error) {
          showToast(error?.message || '搜索失败');
        } finally {
          discover.searching = false;
        }
      }

      async function openPlaylist(id) {
        discover.detailLoading = true;
        discover.detail = null;
        try {
          const detail = await call('playlist_detail', { id });
          discover.detail = { kind: 'playlist', ...detail };
        } catch (error) {
          showToast(error?.message || '歌单加载失败');
        } finally {
          discover.detailLoading = false;
        }
      }

      async function openAlbum(id) {
        discover.detailLoading = true;
        discover.detail = null;
        try {
          const detail = await call('album_detail', { id });
          discover.detail = { kind: 'album', ...detail };
        } catch (error) {
          showToast(error?.message || '专辑加载失败');
        } finally {
          discover.detailLoading = false;
        }
      }

      // ── 拖拽 ───────────────────────────────────────────────────────────────
      function onDragStart(event) {
        if (event.button !== undefined && event.button !== 0) return;
        if (dragState) return;
        const target = event.target;
        if (target && typeof target.closest === 'function') {
          if (target.closest('button, input, select, textarea, a')) return;
        }
        try {
          event.currentTarget?.setPointerCapture?.(event.pointerId);
        } catch {
          /* ignore */
        }
        const element = state.mini ? miniRef.value : windowRef.value;
        const rect = element ? element.getBoundingClientRect() : null;
        dragState = {
          startX: event.clientX,
          startY: event.clientY,
          baseX: pos.x,
          baseY: pos.y,
          width: rect ? rect.width : state.mini ? MINI_W : WIN_W,
          height: rect ? rect.height : state.mini ? MINI_H : WIN_H,
        };
        window.addEventListener('pointermove', onDragMove);
        window.addEventListener('pointerup', onDragEnd, { once: true });
        window.addEventListener('pointercancel', onDragEnd, { once: true });
        event.preventDefault();
      }

      function onDragMove(event) {
        if (!dragState) return;
        const minY = topReserve() + 8;
        pos.x = Math.max(
          8,
          Math.min(
            dragState.baseX + (event.clientX - dragState.startX),
            window.innerWidth - dragState.width - 8,
          ),
        );
        pos.y = Math.max(
          minY,
          Math.min(
            dragState.baseY + (event.clientY - dragState.startY),
            window.innerHeight - dragState.height - 8,
          ),
        );
      }

      function onDragEnd() {
        dragState = null;
        window.removeEventListener('pointermove', onDragMove);
        window.removeEventListener('pointerup', onDragEnd);
        window.removeEventListener('pointercancel', onDragEnd);
        try {
          localStorage.setItem(POS_KEY, JSON.stringify({ x: pos.x, y: pos.y }));
        } catch {
          /* ignore */
        }
      }

      function onResize() {
        clampPos();
      }

      function onVisibility() {
        if (document.visibilityState === 'hidden') void saveNow();
      }

      // ── 渲染：公共 ─────────────────────────────────────────────────────────
      function renderToast() {
        return toast.value
          ? h('div', { class: 'gdncm-toast' }, toast.value)
          : null;
      }

      function renderCover(song, className) {
        if (song && song.cover) {
          return h('img', {
            class: className,
            src: coverUrl(song.cover),
            alt: '',
            onError: (event) => {
              event.currentTarget.style.visibility = 'hidden';
            },
          });
        }
        return h('div', { class: `${className} gdncm-cover-ph` }, icon('music', 22));
      }

      function renderTabs() {
        const tabs = [
          ['play', '播放', 'play'],
          ['lyric', '歌词', 'lyrics'],
          ['discover', '发现', 'discover'],
          ['queue', '队列', 'list'],
          ['settings', '设置', 'settings'],
        ];
        return h(
          'div',
          { class: 'gdncm-tabs' },
          tabs.map(([key, label, iconName]) =>
            h(
              'button',
              {
                class: ['gdncm-tab', { active: state.tab === key }],
                type: 'button',
                onClick: () => {
                  state.tab = key;
                  if (key === 'discover' && discover.scope === 'hot') void loadHot();
                  if (key === 'discover' && discover.scope === 'mine') void loadMine();
                },
              },
              [icon(iconName, 15), h('span', null, label)],
            ),
          ),
        );
      }

      function renderHeader() {
        return h(
          'div',
          { class: 'gdncm-header', onPointerdown: onDragStart },
          [
            h('div', { class: 'gdncm-brand' }, [
              h('span', { class: 'gdncm-logo' }, icon('music', 18)),
              h('span', null, '网易云音乐'),
            ]),
            h(
              'button',
              {
                class: 'gdncm-iconbtn',
                type: 'button',
                title: '收起为迷你条',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: () => {
                  state.mini = true;
                  nextTick(clampPos);
                },
              },
              icon('minus', 16),
            ),
            h(
              'button',
              {
                class: 'gdncm-iconbtn',
                type: 'button',
                title: '隐藏（音乐继续播放）',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: () => {
                  state.visible = false;
                  saveNow();
                },
              },
              icon('x', 16),
            ),
          ],
        );
      }

      function renderDisc() {
        return h(
          'button',
          {
            class: 'gdncm-disc',
            type: 'button',
            title: '打开网易云音乐',
            onClick: () => {
              state.visible = true;
              state.mini = false;
              nextTick(clampPos);
            },
          },
          icon('music', 22),
        );
      }

      function bringRootToFront() {
        // 标题栏图标点击时把当前插件根节点压到另一个插件窗口之上；
        // 仍处于宿主 overlay 的 z-index 120 堆叠上下文内，不会盖过弹窗。
        rootZ.value = 1000 + (Date.now() % 1000000);
      }

      function openFromTitlebar() {
        state.visible = true;
        state.mini = false;
        bringRootToFront();
        nextTick(clampPos);
      }

      // ── 渲染：播放页 ───────────────────────────────────────────────────────
      function renderPlay() {
        const song = currentSong.value;
        const duration = playback.duration || (song ? song.duration : 0);
        const percent = duration > 0 ? Math.min(100, (playback.time / duration) * 100) : 0;
        return h('div', { class: 'gdncm-play' }, [
          renderCover(song, 'gdncm-cover'),
          h('div', { class: 'gdncm-now' }, [
            h('div', { class: 'gdncm-now-name' }, song ? song.name : '未在播放'),
            h(
              'div',
              { class: 'gdncm-now-art' },
              song ? song.artists || song.album : '在发现页搜索或选择歌单',
            ),
          ]),
          h('div', { class: 'gdncm-progress' }, [
            h('span', null, formatTime(playback.time)),
            h('input', {
              class: 'gdncm-range',
              type: 'range',
              min: 0,
              max: Math.max(1, duration),
              value: playback.time,
              disabled: !song,
              onInput: (event) => seek(Number(event.target.value)),
            }),
            h('span', null, formatTime(duration)),
          ]),
          h('div', { class: 'gdncm-controls' }, [
            h(
              'button',
              {
                class: ['gdncm-ctl', { on: state.mode !== 'order' }],
                type: 'button',
                title: '播放模式',
                onClick: cycleMode,
              },
              icon(state.mode === 'shuffle' ? 'shuffle' : 'loop', 17),
            ),
            h(
              'button',
              { class: 'gdncm-ctl', type: 'button', title: '上一首', onClick: prev },
              icon('prev', 20),
            ),
            h(
              'button',
              {
                class: 'gdncm-ctl main',
                type: 'button',
                title: playback.playing ? '暂停' : '播放',
                disabled: !song,
                onClick: togglePlay,
              },
              icon(playback.playing ? 'pause' : 'play', 22),
            ),
            h(
              'button',
              { class: 'gdncm-ctl', type: 'button', title: '下一首', onClick: next },
              icon('next', 20),
            ),
            h(
              'button',
              {
                class: ['gdncm-ctl', { on: song && isLiked(song.id) }],
                type: 'button',
                title: '收藏',
                disabled: !song,
                onClick: () => toggleLike(song),
              },
              icon('heart', 18),
            ),
          ]),
          h('div', { class: 'gdncm-bottom' }, [
            h('div', { class: 'gdncm-vol' }, [
              h(
                'button',
                {
                  class: 'gdncm-iconbtn',
                  type: 'button',
                  title: state.muted ? '取消静音' : '静音',
                  onClick: toggleMute,
                },
                icon(state.muted ? 'mute' : 'volume', 16),
              ),
              h('input', {
                class: 'gdncm-range',
                type: 'range',
                min: 0,
                max: 1,
                step: 0.01,
                value: state.muted ? 0 : state.vol,
                onInput: (event) => setVolume(event.target.value),
              }),
            ]),
            h('span', { class: 'gdncm-hint' }, `${state.quality === 128000 ? '标准' : '较高'}音质`),
          ]),
          playback.loading ? h('div', { class: 'gdncm-loading' }, '加载中…') : null,
        ]);
      }

      // ── 渲染：歌词 ─────────────────────────────────────────────────────────
      function renderLyric() {
        const song = currentSong.value;
        if (lyrics.value.length === 0) {
          return h(
            'div',
            { class: 'gdncm-empty' },
            song ? '暂无歌词' : '播放歌曲后显示歌词',
          );
        }
        return h(
          'div',
          { class: 'gdncm-lrc', ref: lyricBoxRef },
          lyrics.value.map((line, index) =>
            h(
              'div',
              {
                class: ['gdncm-lrc-line', { active: index === activeIdx.value }],
                onClick: () => seek(line.time),
              },
              [
                h('div', null, line.text),
                line.tr && state.showTrans
                  ? h('div', { class: 'gdncm-lrc-tr' }, line.tr)
                  : null,
              ],
            ),
          ),
        );
      }

      // ── 渲染：发现 ─────────────────────────────────────────────────────────
      function renderSongRow(song, list, index) {
        const isCurrent = currentSong.value && currentSong.value.id === song.id;
        return h(
          'div',
          {
            class: ['gdncm-row', { cur: isCurrent }],
            onClick: () => playSong(song, list),
          },
          [
            index !== undefined
              ? h('div', { class: 'gdncm-row-idx' }, String(index + 1))
              : null,
            renderCover(song, 'gdncm-row-cover'),
            h('div', { class: 'gdncm-row-info' }, [
              h('div', { class: 'gdncm-row-name' }, song.name),
              h(
                'div',
                { class: 'gdncm-row-sub' },
                [song.artists, song.album].filter(Boolean).join(' · ') || '未知专辑',
              ),
            ]),
            h(
              'button',
              {
                class: 'gdncm-add',
                type: 'button',
                title: '加入队列',
                onClick: (event) => {
                  event.stopPropagation();
                  addToQueue(song);
                },
              },
              icon('plus', 16),
            ),
          ],
        );
      }

      function renderPlaylistRow(item) {
        const isAlbum = item.kind === 'album';
        return h(
          'div',
          {
            class: 'gdncm-row',
            onClick: () => (isAlbum ? openAlbum(item.id) : openPlaylist(item.id)),
          },
          [
            item.cover
              ? h('img', {
                  class: 'gdncm-row-cover',
                  src: coverUrl(item.cover),
                  alt: '',
                  onError: (event) => {
                    event.currentTarget.style.visibility = 'hidden';
                  },
                })
              : h('div', { class: 'gdncm-row-cover' }),
            h('div', { class: 'gdncm-row-info' }, [
              h('div', { class: 'gdncm-row-name' }, item.name),
              h(
                'div',
                { class: 'gdncm-row-sub' },
                isAlbum
                  ? item.artist || '专辑'
                  : `${item.creator || '歌单'} · ${formatCount(item.playCount)} 次播放`,
              ),
            ]),
            h('div', { class: 'gdncm-row-side' }, isAlbum ? '专辑' : `${item.trackCount || 0} 首`),
          ],
        );
      }

      function renderDetail() {
        const detail = discover.detail;
        if (!detail) return null;
        return h('div', null, [
          h('div', { class: 'gdncm-detail-head' }, [
            renderCover(detail, 'gdncm-cover'),
            h('div', { class: 'gdncm-detail-title' }, [
              h('div', { class: 't' }, detail.name),
              h(
                'div',
                { class: 's' },
                detail.kind === 'album'
                  ? detail.artist || '专辑'
                  : `${detail.creator || '歌单'} · ${detail.songs ? detail.songs.length : 0} 首`,
              ),
            ]),
            h(
              'button',
              {
                class: 'gdncm-btn',
                type: 'button',
                disabled: !detail.songs || detail.songs.length === 0,
                onClick: () => {
                  if (detail.songs && detail.songs.length) {
                    playSong(detail.songs[0], detail.songs);
                  }
                },
              },
              '播放全部',
            ),
          ]),
          h('div', { class: 'gdncm-section' }, '歌曲'),
          (detail.songs || []).map((song, index) =>
            renderSongRow(song, detail.songs, index),
          ),
        ]);
      }

      function renderDiscover() {
        const searchBar = h('div', { class: 'gdncm-searchbar' }, [
          h('input', {
            class: 'gdncm-input',
            placeholder: '搜索歌曲 / 歌单 / 专辑',
            value: discover.keyword,
            onInput: (event) => {
              discover.keyword = event.target.value;
            },
            onKeydown: (event) => {
              if (event.key === 'Enter') void doSearch();
            },
          }),
          h(
            'div',
            { class: 'gdncm-seg' },
            [
              ['song', '单曲'],
              ['playlist', '歌单'],
              ['album', '专辑'],
            ].map(([key, label]) =>
              h(
                'button',
                {
                  type: 'button',
                  class: { on: discover.searchType === key },
                  onClick: () => {
                    discover.searchType = key;
                  },
                },
                label,
              ),
            ),
          ),
        ]);

        if (discover.detail) {
          return h('div', { class: 'gdncm-scroll' }, [searchBar, renderDetail()]);
        }

        const scopes = h('div', { class: 'gdncm-scopes' }, [
          h(
            'button',
            {
              type: 'button',
              class: ['gdncm-chip', { on: discover.scope === 'hot' }],
              onClick: () => {
                discover.scope = 'hot';
                void loadHot();
              },
            },
            '热门',
          ),
          h(
            'button',
            {
              type: 'button',
              class: ['gdncm-chip', { on: discover.scope === 'mine' }],
              onClick: () => {
                discover.scope = 'mine';
                void loadMine();
              },
            },
            account.loggedIn ? '我的' : '我的（需登录）',
          ),
        ]);

        let content = null;
        if (discover.searching) {
          content = h('div', { class: 'gdncm-loading' }, '搜索中…');
        } else if (discover.detailLoading) {
          content = h('div', { class: 'gdncm-loading' }, '加载中…');
        } else if (discover.songs.length > 0) {
          content = h('div', null, [
            h('div', { class: 'gdncm-section' }, '搜索结果'),
            discover.songs.map((song, index) => renderSongRow(song, discover.songs, index)),
          ]);
        } else if (discover.playlists.length > 0) {
          content = h('div', null, [
            h('div', { class: 'gdncm-section' }, '歌单'),
            discover.playlists.map((item) =>
              renderPlaylistRow({ ...item, kind: 'playlist' }),
            ),
          ]);
        } else if (discover.albums.length > 0) {
          content = h('div', null, [
            h('div', { class: 'gdncm-section' }, '专辑'),
            discover.albums.map((item) => renderPlaylistRow({ ...item, kind: 'album' })),
          ]);
        } else if (discover.scope === 'mine') {
          content = h('div', null, [
            !account.loggedIn
              ? h('div', { class: 'gdncm-empty' }, '登录后可查看创建与收藏的歌单、专辑')
              : null,
            discover.minePlaylists.length > 0
              ? h('div', { class: 'gdncm-section' }, '我的歌单')
              : null,
            discover.minePlaylists.map((item) =>
              renderPlaylistRow({ ...item, kind: 'playlist' }),
            ),
            discover.mineAlbums.length > 0
              ? h('div', { class: 'gdncm-section' }, '收藏的专辑')
              : null,
            discover.mineAlbums.map((item) =>
              renderPlaylistRow({ ...item, kind: 'album' }),
            ),
          ]);
        } else {
          content = h('div', null, [
            h('div', { class: 'gdncm-section' }, '热门歌单'),
            discover.hot.map((item) =>
              renderPlaylistRow({ ...item, kind: 'playlist' }),
            ),
            discover.hot.length === 0
              ? h('div', { class: 'gdncm-empty' }, '热门歌单加载中…')
              : null,
          ]);
        }

        return h('div', { class: 'gdncm-scroll' }, [searchBar, scopes, content]);
      }

      // ── 渲染：队列 ─────────────────────────────────────────────────────────
      function renderQueue() {
        if (state.queue.length === 0) {
          return h('div', { class: 'gdncm-empty' }, '队列为空，去发现页挑一首吧');
        }
        return h('div', { class: 'gdncm-scroll' }, [
          h('div', { class: 'gdncm-section', style: { justifyContent: 'space-between' } }, [
            h('span', null, `播放队列 · ${state.queue.length} 首`),
            h(
              'button',
              {
                class: 'gdncm-btn ghost',
                type: 'button',
                onClick: clearQueue,
              },
              '清空',
            ),
          ]),
          state.queue.map((song, index) =>
            h(
              'div',
              {
                class: ['gdncm-row', { cur: index === state.index }],
                onClick: () => {
                  state.index = index;
                  startCurrent({ autoplay: true });
                  saveSoon();
                },
              },
              [
                h('div', { class: 'gdncm-row-idx' }, String(index + 1)),
                renderCover(song, 'gdncm-row-cover'),
                h('div', { class: 'gdncm-row-info' }, [
                  h('div', { class: 'gdncm-row-name' }, song.name),
                  h('div', { class: 'gdncm-row-sub' }, song.artists || song.album),
                ]),
                h(
                  'button',
                  {
                    class: 'gdncm-add',
                    type: 'button',
                    title: '移出队列',
                    onClick: (event) => {
                      event.stopPropagation();
                      removeFromQueue(index);
                    },
                  },
                  icon('trash', 15),
                ),
              ],
            ),
          ),
        ]);
      }

      // ── 渲染：设置 ─────────────────────────────────────────────────────────
      function renderSettings() {
        const loginCard = h('div', { class: 'gdncm-card' }, [
          h('div', { class: 'gdncm-card-title' }, [icon('qr', 14), '账号']),
          account.loggedIn
            ? h('div', null, [
                h(
                  'div',
                  { class: 'gdncm-field' },
                  [
                    h('span', null, `已登录：${account.nickname || account.uid || ''}`),
                    h(
                      'button',
                      { class: 'gdncm-btn ghost', type: 'button', onClick: logout },
                      '退出登录',
                    ),
                  ],
                ),
                h(
                  'div',
                  { class: 'gdncm-hint' },
                  '登录后可查看“我的音乐”与收藏；Cookie 只保存在本机插件数据目录。',
                ),
              ])
            : h('div', null, [
                h(
                  'div',
                  { class: 'gdncm-field' },
                  [
                    h('span', null, qr.status || '未登录'),
                    h(
                      'button',
                      {
                        class: 'gdncm-btn',
                        type: 'button',
                        disabled: qr.busy,
                        onClick: startQr,
                      },
                      qr.busy ? '获取中…' : '扫码登录',
                    ),
                  ],
                ),
                qr.svg ? h('div', { class: 'gdncm-qr', innerHTML: qr.svg }) : null,
                h(
                  'div',
                  { class: 'gdncm-hint' },
                  '扫码失败时可粘贴 music.163.com 的 Cookie（MUSIC_U=...）登录。',
                ),
                h('textarea', {
                  class: 'gdncm-cookie',
                  ref: cookieInput,
                  placeholder: '粘贴 Cookie，例如 MUSIC_U=...; __csrf=...',
                }),
                h(
                  'div',
                  { class: 'gdncm-field', style: { justifyContent: 'flex-end' } },
                  [
                    h(
                      'button',
                      { class: 'gdncm-btn', type: 'button', onClick: submitCookie },
                      '使用 Cookie 登录',
                    ),
                  ],
                ),
              ]),
        ]);

        const playbackCard = h('div', { class: 'gdncm-card' }, [
          h('div', { class: 'gdncm-card-title' }, [icon('settings', 14), '播放']),
          h('div', { class: 'gdncm-field' }, [
            h('label', null, '音质'),
            h(
              'select',
              {
                class: 'gdncm-select',
                value: state.quality,
                onChange: (event) => setQuality(event.target.value),
              },
              [
                h('option', { value: 128000 }, '标准 128k'),
                h('option', { value: 320000 }, '较高 320k'),
              ],
            ),
          ]),
          h('div', { class: 'gdncm-field' }, [
            h('label', null, '歌词翻译'),
            h('input', {
              type: 'checkbox',
              checked: state.showTrans,
              onChange: (event) => {
                state.showTrans = event.target.checked;
                saveSoon();
              },
            }),
          ]),
          h('div', { class: 'gdncm-field' }, [
            h('label', null, '迷你歌词'),
            h('input', {
              type: 'checkbox',
              checked: state.showMiniLrc,
              onChange: (event) => {
                state.showMiniLrc = event.target.checked;
                saveSoon();
              },
            }),
          ]),
          h('div', { class: 'gdncm-field' }, [
            h('label', null, '迷你歌词字号'),
            h(
              'select',
              {
                class: 'gdncm-select',
                value: state.miniLrcSize,
                onChange: (event) => {
                  state.miniLrcSize = Number(event.target.value);
                  saveSoon();
                },
              },
              [
                h('option', { value: 9 }, '小 9'),
                h('option', { value: 11 }, '中 11'),
                h('option', { value: 13 }, '大 13'),
              ],
            ),
          ]),
          h(
            'div',
            { class: 'gdncm-hint' },
            '播放状态与队列保存在本机插件数据目录；窗口位置保存在浏览器 localStorage。',
          ),
        ]);

        const aboutCard = h('div', { class: 'gdncm-card' }, [
          h('div', { class: 'gdncm-card-title' }, [icon('music', 14), '说明']),
          h(
            'div',
            { class: 'gdncm-hint' },
            [
              '· 播放/搜索/歌词无需登录；“我的音乐”与收藏需要登录。',
              '· Cookie 只用于请求 music.163.com，不会发送给第三方。',
              '· 受版权或会员限制的歌曲可能无法播放。',
              '· 仅供个人学习使用，请遵守网易云音乐服务条款。',
            ].join('\n'),
          ),
        ]);

        return h('div', { class: 'gdncm-scroll' }, [
          h('div', { class: 'gdncm-settings' }, [loginCard, playbackCard, aboutCard]),
        ]);
      }

      // ── 渲染：窗口 / 迷你 ─────────────────────────────────────────────────
      function renderBody() {
        if (state.tab === 'lyric') return renderLyric();
        if (state.tab === 'discover') return renderDiscover();
        if (state.tab === 'queue') return renderQueue();
        if (state.tab === 'settings') return renderSettings();
        return renderPlay();
      }

      function renderWindow() {
        return h(
          'div',
          {
            ref: windowRef,
            class: 'gdncm-window',
            style: { left: `${pos.x}px`, top: `${pos.y}px` },
          },
          [renderHeader(), renderTabs(), h('div', { class: 'gdncm-body' }, renderBody())],
        );
      }

      function renderMini() {
        const song = currentSong.value;
        const lyric =
          state.showMiniLrc && activeIdx.value >= 0 && lyrics.value[activeIdx.value]
            ? lyrics.value[activeIdx.value]
            : null;
        return h(
          'div',
          {
            ref: miniRef,
            class: 'gdncm-mini',
            style: { left: `${pos.x}px`, top: `${pos.y}px` },
            onPointerdown: onDragStart,
          },
          [
            song && song.cover
              ? h('img', {
                  class: 'gdncm-mini-cover',
                  src: coverUrl(song.cover),
                  alt: '',
                  onError: (event) => {
                    event.currentTarget.style.visibility = 'hidden';
                  },
                })
              : h('div', { class: 'gdncm-mini-cover' }),
            h('div', { class: 'gdncm-mini-info' }, [
              h('div', { class: 'gdncm-mini-name' }, song ? song.name : '未在播放'),
              h(
                'div',
                { class: 'gdncm-mini-art' },
                song ? song.artists : '在发现页选择歌曲',
              ),
              lyric
                ? h(
                    'div',
                    {
                      class: 'gdncm-mini-lrc',
                      style: { fontSize: `${state.miniLrcSize}px` },
                    },
                    lyric.text,
                  )
                : null,
            ]),
            h(
              'button',
              {
                class: 'gdncm-iconbtn',
                type: 'button',
                title: '展开',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: () => {
                  state.mini = false;
                  state.visible = true;
                  nextTick(clampPos);
                },
              },
              icon('expand', 16),
            ),
            h(
              'button',
              {
                class: 'gdncm-iconbtn',
                type: 'button',
                title: playback.playing ? '暂停' : '播放',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: togglePlay,
              },
              icon(playback.playing ? 'pause' : 'play', 18),
            ),
            h(
              'button',
              {
                class: 'gdncm-iconbtn',
                type: 'button',
                title: '下一首',
                onPointerdown: (event) => event.stopPropagation(),
                onClick: next,
              },
              icon('next', 16),
            ),
          ],
        );
      }

      // ── 歌词自动滚动 ───────────────────────────────────────────────────────
      watch(activeIdx, async () => {
        await nextTick();
        const box = lyricBoxRef.value;
        if (!box) return;
        const active = box.querySelector('.gdncm-lrc-line.active');
        if (!active) return;
        const target = active.offsetTop - box.clientHeight / 2 + active.clientHeight / 2;
        if (state.miniLrcScroll === false) return;
        try {
          box.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
        } catch {
          box.scrollTop = Math.max(0, target);
        }
      });

      watch(
        () => [state.vol, state.muted],
        () => {
          const a = audioRef.value;
          if (a) a.volume = state.muted ? 0 : state.vol;
        },
      );

      // ── 生命周期 ───────────────────────────────────────────────────────────
      onMounted(async () => {
        styleEl = document.createElement('style');
        styleEl.dataset.gdncm = '1';
        styleEl.textContent = CSS;
        document.head.append(styleEl);
        if (hasTitlebarIcon) {
          disposeTitlebarAction = props.host.registerTitlebarAction(
            pid.value,
            openFromTitlebar,
          );
        }

        setupMediaSession();
        clampPos();
        window.addEventListener('resize', onResize);
        document.addEventListener('visibilitychange', onVisibility);

        try {
          const loaded = await call('state_load');
          if (loaded && loaded.playback) applyPlayback(loaded.playback);
        } catch (error) {
          console.warn('[netease-music] state load failed:', error?.message || error);
        }

        await refreshAccount();
        void loadHot();
      });

      onUnmounted(() => {
        void saveNow();
        stopQr();
        disposeTitlebarAction?.();
        disposeTitlebarAction = null;
        if (toastTimer) clearTimeout(toastTimer);
        if (saveTimer) clearTimeout(saveTimer);
        window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pointermove', onDragMove);
        window.removeEventListener('pointerup', onDragEnd);
        window.removeEventListener('pointercancel', onDragEnd);
        clearMediaSession();
        const a = audioRef.value;
        if (a) {
          try {
            a.pause();
          } catch {
            /* ignore */
          }
          a.removeAttribute('src');
          try {
            a.load();
          } catch {
            /* ignore */
          }
        }
        if (styleEl) styleEl.remove();
      });

      return () =>
        h(
          'div',
          {
            class: 'gdncm-root',
            style: rootZ.value ? { zIndex: String(rootZ.value) } : {},
          },
          [
            h('audio', {
              ref: audioRef,
              preload: 'auto',
              onTimeupdate,
              onLoadedmetadata,
              onCanplay,
              onEnded,
              onError: onAudioError,
              onPlay,
              onPause,
            }),
            !state.visible
              ? (hasTitlebarIcon ? null : renderDisc())
              : state.mini
                ? renderMini()
                : renderWindow(),
            renderToast(),
          ],
        );
    },
  };

  window.__GuaDaModuleLoader__.register(`${PLUGIN_ID}:MusicOverlay`, {
    default: MusicOverlay,
  });
})();
