'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { parseLrc, parseLyricPayload } = require('../lib/lyrics');

test('parses timestamps, multiple tags and sorts by time', () => {
  const lines = parseLrc('[00:02.50]第二行\n[00:01.00][00:03.000]第一行\n[00:04:20]第三行');
  assert.deepEqual(
    lines.map((line) => [line.time, line.text]),
    [
      [1000, '第一行'],
      [2500, '第二行'],
      [3000, '第一行'],
      [4200, '第三行'],
    ],
  );
});

test('merges translation by timestamp', () => {
  const payload = {
    lrc: { lyric: '[00:01.00]Hello\n[00:02.00]World' },
    tlyric: { lyric: '[00:01.00]你好\n[00:02.00]世界' },
  };
  assert.deepEqual(parseLyricPayload(payload), [
    { time: 1000, text: 'Hello', tr: '你好' },
    { time: 2000, text: 'World', tr: '世界' },
  ]);
});

test('drops blank/untimed lines', () => {
  assert.deepEqual(parseLrc('plain text\n[00:00.00]\n[00:01.00]ok'), [
    { time: 1000, text: 'ok', tr: '' },
  ]);
});
