'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { encrypt, IV, PRESET_KEY } = require('../lib/weapi');

function decryptAes(buffer, key) {
  const decipher = crypto.createDecipheriv('aes-128-cbc', key, IV);
  return Buffer.concat([decipher.update(buffer), decipher.final()]);
}

test('weapi encrypt produces parsable params and 256-hex encSecKey', () => {
  const secretKey = Buffer.from('0123456789abcdef');
  const padded = Buffer.alloc(128);
  Buffer.from(secretKey).reverse().copy(padded);
  padded[0] = 1;

  const { params, encSecKey } = encrypt({ s: '周杰伦', limit: 30 }, { secretKey, padded });

  assert.match(params, /^[A-Za-z0-9+/]+=*$/);
  assert.match(encSecKey, /^[0-9a-f]{256}$/);

  const outer = decryptAes(Buffer.from(params, 'base64'), secretKey);
  const innerBase64 = outer.toString('utf8');
  const inner = decryptAes(Buffer.from(innerBase64, 'base64'), PRESET_KEY);
  assert.deepEqual(JSON.parse(inner.toString('utf8')), { s: '周杰伦', limit: 30 });
});

test('secret key first byte is below 0xE0', () => {
  const { createSecretKey } = require('../lib/weapi');
  for (let i = 0; i < 50; i += 1) {
    const { padded } = createSecretKey();
    assert.equal(padded.length, 128);
    assert.ok(padded[0] < 0xe0);
  }
});
