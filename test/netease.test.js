'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  QUALITY_LEVEL,
  mergeCookie,
  normalizeSong,
  normalizePlaylist,
  normalizeAlbum,
} = require('../lib/netease');

test('mergeCookie merges Set-Cookie and removes cleared keys', () => {
  const merged = mergeCookie('a=1; b=2', [
    'c=3; Path=/; HttpOnly',
    'b=; Max-Age=0',
    'a=9; Path=/',
  ]);
  assert.equal(merged, 'a=9; c=3');
});

test('normalizeSong handles cloudsearch and legacy shapes', () => {
  assert.deepEqual(
    normalizeSong({
      id: 1,
      name: '晴天',
      ar: [{ name: '周杰伦' }],
      al: { name: '叶惠美', picUrl: 'https://p1.music.126.net/a.jpg' },
      dt: 269000,
    }),
    {
      id: 1,
      name: '晴天',
      artists: '周杰伦',
      album: '叶惠美',
      cover: 'https://p1.music.126.net/a.jpg',
      duration: 269000,
    },
  );
  assert.deepEqual(
    normalizeSong({
      id: 2,
      name: 'legacy',
      artists: [{ name: 'A' }, { name: 'B' }],
      album: { name: 'X', picUrl: 'u' },
      duration: 1000,
    }).artists,
    'A / B',
  );
  assert.equal(normalizeSong({ id: 0 }), null);
});

test('normalizePlaylist keeps specialType for liked playlist fallback', () => {
  assert.equal(
    normalizePlaylist({ id: 1, name: '喜欢', specialType: 5 }).specialType,
    5,
  );
});

test('normalizeAlbum handles artist arrays', () => {
  assert.deepEqual(
    normalizeAlbum({ id: 3, name: 'A', artists: [{ name: 'X' }], picUrl: 'p', size: 2 }),
    { id: 3, name: 'A', cover: 'p', artist: 'X', size: 2 },
  );
});

test('quality mapping', () => {
  assert.deepEqual(QUALITY_LEVEL, { 128000: 'standard', 320000: 'higher' });
});
