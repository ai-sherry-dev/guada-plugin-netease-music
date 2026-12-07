/**
 * 插件状态持久化（登录态 + 播放状态）。
 *
 * 只写 getDataDir()/state.json：
 * - 原子写（tmp + rename），权限 0600；
 * - Cookie 只留在后端，RPC 永不回传；
 * - 队列上限 300，所有数值做钳制，避免脏数据把前端打挂。
 */
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const QUEUE_LIMIT = 300;
const MODES = new Set(['order', 'loop', 'shuffle']);
const QUALITIES = new Set([128000, 320000]);

function sanitizeCookie(value) {
  return String(value || '')
    .replace(/[\r\n"]/g, '')
    .trim();
}

function normalizeSong(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  return {
    id,
    name: String(raw.name || '未知歌曲').slice(0, 200),
    artists: String(raw.artists || '').slice(0, 200),
    album: String(raw.album || '').slice(0, 200),
    cover: String(raw.cover || '').slice(0, 2000),
    duration: Math.max(0, Number(raw.duration) || 0),
  };
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizePlayback(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const queue = Array.isArray(raw.queue)
    ? raw.queue.map(normalizeSong).filter(Boolean).slice(0, QUEUE_LIMIT)
    : [];
  const index = queue.length
    ? Math.min(queue.length - 1, Math.max(0, Math.trunc(Number(raw.index) || 0)))
    : -1;
  return {
    queue,
    index,
    mode: MODES.has(raw.mode) ? raw.mode : 'order',
    vol: clampNumber(raw.vol, 0, 1, 0.8),
    muted: raw.muted === true,
    quality: QUALITIES.has(Number(raw.quality)) ? Number(raw.quality) : 320000,
    showTrans: raw.showTrans !== false,
    showMiniLrc: raw.showMiniLrc !== false,
    miniLrcScroll: raw.miniLrcScroll !== false,
    miniLrcSize: [9, 11, 13].includes(Number(raw.miniLrcSize)) ? Number(raw.miniLrcSize) : 11,
    time: clampNumber(raw.time, 0, 24 * 60 * 60 * 1000, 0),
  };
}

function defaultState() {
  return { account: { cookie: '', uid: null, nickname: '' }, playback: null };
}

function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const account = raw.account && typeof raw.account === 'object' ? raw.account : {};
  const uid = Number(account.uid);
  return {
    account: {
      cookie: sanitizeCookie(account.cookie),
      uid: Number.isFinite(uid) && uid > 0 ? uid : null,
      nickname: String(account.nickname || '').slice(0, 80),
    },
    playback: normalizePlayback(raw.playback),
  };
}

function statePath(dataDir) {
  return path.join(dataDir, 'state.json');
}

async function loadState(dataDir) {
  try {
    const text = await fs.readFile(statePath(dataDir), 'utf-8');
    return normalizeState(JSON.parse(text));
  } catch {
    return defaultState();
  }
}

async function saveState(dataDir, state) {
  const normalized = normalizeState(state);
  await fs.mkdir(dataDir, { recursive: true });
  const target = statePath(dataDir);
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  const json = JSON.stringify(normalized, null, 2);
  await fs.writeFile(tmp, json, { encoding: 'utf-8', mode: 0o600 });
  try {
    await fs.rename(tmp, target);
  } catch {
    // Windows 上目标存在时 rename 偶尔失败：删掉再改名
    await fs.rm(target, { force: true });
    await fs.rename(tmp, target);
  }
  return normalized;
}

module.exports = {
  QUEUE_LIMIT,
  defaultState,
  loadState,
  normalizePlayback,
  normalizeState,
  sanitizeCookie,
  saveState,
  statePath,
};
