# guada-plugin-netease-music

> **非官方插件。** 网易云音乐是网易公司的产品，本插件只把公开 Web 接口接到 GuaDa，
> 与网易无关，也未获得授权或认可。**仅供个人学习使用**，请遵守网易云音乐服务条款与当地法律法规。

GuaDa 的网易云音乐浮窗播放器：可拖拽、可折叠、可隐藏，支持单曲/歌单/专辑搜索与浏览、
逐行同步歌词与翻译、播放队列、扫码/Cookie 登录，颜色自动跟随 GuaDa 主题。

## 功能

- **播放**：播放/暂停、上一首/下一首、进度拖拽、音量与静音；顺序、单曲循环、随机三种模式
- **发现**：搜索单曲 / 歌单 / 专辑，热门歌单推荐；登录后查看“我的”歌单与收藏专辑
- **歌词**：逐行同步高亮、点击歌词跳转、翻译开关
- **队列**：添加、移除、清空；播放状态、进度、音量、音质自动恢复
- **账号**：网易云 App 扫码登录，或粘贴 Cookie；登录后可使用“我的音乐”与收藏
- **浮窗**：展开 / 迷你条 / 隐藏三种形态，均可拖拽；隐藏后从标题栏音符图标重新打开
- **本地代理**：音频与封面都经 GuaDa 插件路由同源代理，自动带登录 Cookie，支持 Range/206

## 安装

插件页 → 安装插件，输入：

```
local:D:\AI\guada_plugins\guada-plugin-netease-music
```

或发布后：

```
github:ai-sherry-dev/guada-plugin-netease-music
```

安装后确认插件已启用；标题栏右侧出现网易云音乐图标。

## 架构

```
index.js（后端，CommonJS，运行在 GuaDa 主进程）
├─ onLoad：注册 RPC / stream+cover 路由 / overlay + shell.titlebar slot
├─ onStart：读 getDataDir()/state.json，设置 Cookie，后台校验登录
├─ RPC：搜索/歌单/专辑/歌词/URL/登录/收藏/状态读写
└─ 路由：
   GET stream/:id  → 解析网易云播放地址后代理音频（透传 Range，200/206）
   GET cover?url=  → 封面代理（域名白名单，仅 image/*）

frontend/dist/MusicOverlay.js（前端，IIFE + Vue render function）
├─ overlay slot：跨路由常驻的浮窗
├─ shell.titlebar slot：标题栏图标入口（点击由 overlay 注册的动作打开）
├─ <audio> 指向 stream 路由，同源自动带 HttpOnly Cookie
├─ 登录 QR 由后端生成 SVG，前端只渲染
└─ 窗口位置存 localStorage；登录态/队列/进度存后端

lib/
├─ weapi.js     AES+RSA 请求体加密（改编自 ncm-player，MIT）
├─ http.js      UA/Referer、超时、逐跳重定向校验、Set-Cookie 捕获
├─ allowlist.js 只允许 *.music.126.net / *.music.163.com，拒绝私网
├─ netease.js   网易云 API 客户端与归一化
├─ state.js     原子写 state.json（0600），队列/数值钳制
├─ lyrics.js    LRC + 翻译解析
└─ qr.js        纯 JS 二维码 -> SVG（改编自 ncm-player，MIT）
```

## 数据与安全

- 登录 Cookie 只保存在 `getDataDir()/state.json`，文件权限 0600；任何 RPC 都不回传 Cookie 明文。
- 音频/封面路由只允许网易云域名，重定向逐跳校验，避免被当成开放代理或 SSRF 跳板。
- 播放队列/进度/音质/歌词开关也存同一份 state.json；窗口位置是纯 UI 偏好，存 localStorage。
- 插件无宿主沙箱，安装第三方插件请先审阅源码。

## 开发与测试

```bash
cd guada-plugin-netease-music
node --test test/*.test.js
```

测试覆盖：weapi 加密/解密、LRC 解析、二维码矩阵、Cookie 合并、状态读写与钳制、域名白名单。

宿主联调：在 `D:\AI\ai_chat` 运行 `pnpm run dev:electron`，安装本地插件后：

1. 冷启动不打开任何设置页，标题栏右侧应出现网易云音乐图标；
2. 切路由音乐不断；
3. 拖动进度条应看到 `stream/:id` 返回 206；
4. 禁用插件后浮窗、音频与 `<Component>.css` 都应消失。

## 已知边界

- 网易云接口与风控随时可能变化；搜索/播放地址失效、收藏被风控时插件会如实提示。
- 部分歌曲受版权/会员限制无法播放。
- 未做系统托盘、桌面歌词、全局媒体键、歌曲下载、多用户凭据隔离。
- `plugins-data/<id>` 不按用户隔离，按桌面单用户场景设计。

## 许可

MIT。图标使用 Simple Icons 的 NetEase Cloud Music 品牌 SVG（CC0 1.0），相关商标归网易公司所有。`lib/weapi.js` 与 `lib/qr.js` 改编自
[ncm-player](https://github.com/WolfGenerals/ncm-player)（MIT），详见 LICENSE。
