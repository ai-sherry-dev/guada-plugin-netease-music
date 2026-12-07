'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { encode, toSvg } = require('../lib/qr');

test('encodes a login URL into a square module matrix', () => {
  const result = encode('https://music.163.com/login?codekey=abc123');
  assert.ok(result.size >= 21);
  assert.equal(result.modules.length, result.size);
  for (const row of result.modules) assert.equal(row.length, result.size);
});

test('finder pattern is present at three corners', () => {
  const { size, modules } = encode('hello');
  for (const [row, col] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ]) {
    assert.equal(modules[row][col], true);
    assert.equal(modules[row][col + 6], true);
    assert.equal(modules[row + 3][col + 3], true);
    assert.equal(modules[row + 1][col + 1], false);
  }
});

test('toSvg renders quiet zone and dark modules', () => {
  const svg = toSvg('hello', { scale: 2, quiet: 2 });
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(svg, /shape-rendering="crispEdges"/);
  assert.match(svg, /<path d="M/);
  assert.match(svg, /fill="#000"/);
});
