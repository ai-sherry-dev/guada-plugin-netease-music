'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { isAllowedHost, assertAllowedUrl } = require('../lib/allowlist');

test('accepts NetEase API and CDN hosts', () => {
  for (const host of ['music.163.com', 'y.music.163.com', 'm701.music.126.net', 'p1.music.126.net']) {
    assert.equal(isAllowedHost(host), true, host);
  }
});

test('rejects loopback, private IP and suffix spoofing', () => {
  for (const host of [
    'localhost',
    '127.0.0.1',
    '10.0.0.1',
    'music.126.net.evil.com',
    'evil-music.126.net',
    'music.163.com.evil.com',
    '::1',
  ]) {
    assert.equal(isAllowedHost(host), false, host);
  }
});

test('assertAllowedUrl validates protocol and host', () => {
  assert.equal(assertAllowedUrl('https://p1.music.126.net/a.jpg').hostname, 'p1.music.126.net');
  assert.throws(() => assertAllowedUrl('file:///etc/passwd'), /协议/);
  assert.throws(() => assertAllowedUrl('https://evil.com/a'), /域名/);
  assert.throws(() => assertAllowedUrl('javascript:alert(1)'), /协议/);
});
