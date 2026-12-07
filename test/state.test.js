'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const {
  loadState,
  saveState,
  normalizePlayback,
  normalizeState,
  sanitizeCookie,
} = require('../lib/state');

test('sanitizes cookie quotes/newlines', () => {
  assert.equal(sanitizeCookie('  a=1;\r\nb="2"  '), 'a=1;b=2');
});

test('normalizes playback bounds', () => {
  const queue = Array.from({ length: 305 }, (_, i) => ({ id: i + 1, name: `s${i}` }));
  const playback = normalizePlayback({
    queue,
    index: 999,
    mode: 'bad',
    vol: 3,
    quality: 999,
    miniLrcSize: 42,
    time: -5,
  });
  assert.equal(playback.queue.length, 300);
  assert.equal(playback.index, 299);
  assert.equal(playback.mode, 'order');
  assert.equal(playback.vol, 1);
  assert.equal(playback.quality, 320000);
  assert.equal(playback.miniLrcSize, 11);
  assert.equal(playback.time, 0);
});

test('normalizeState keeps account and drops invalid entries', () => {
  const state = normalizeState({
    account: { cookie: 'MUSIC_U=abc', uid: '42', nickname: 'n' },
    playback: { queue: [{ id: 1, name: 'ok' }, { id: 0 }] },
  });
  assert.deepEqual(state.account, { cookie: 'MUSIC_U=abc', uid: 42, nickname: 'n' });
  assert.equal(state.playback.queue.length, 1);
});

test('save/load roundtrip in data dir', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gd-ncm-state-'));
  try {
    const input = normalizeState({
      account: { cookie: 'MUSIC_U=x', uid: 7, nickname: 'tester' },
      playback: { queue: [{ id: 1, name: 'a', artists: 'b' }], index: 0, mode: 'loop' },
    });
    await saveState(dir, input);
    const loaded = await loadState(dir);
    assert.deepEqual(loaded, input);
    const text = await fs.readFile(path.join(dir, 'state.json'), 'utf-8');
    assert.match(text, /MUSIC_U=x/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('loadState returns default when file is missing/corrupt', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gd-ncm-state-'));
  try {
    assert.deepEqual(await loadState(dir), {
      account: { cookie: '', uid: null, nickname: '' },
      playback: null,
    });
    await fs.writeFile(path.join(dir, 'state.json'), '{bad json');
    assert.equal((await loadState(dir)).account.cookie, '');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
