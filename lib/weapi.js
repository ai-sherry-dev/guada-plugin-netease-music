/**
 * 网易云 weapi 请求体加密。
 *
 * 算法与 ncm-player（MIT）一致：
 *   inner = base64(AES-128-CBC(JSON, presetKey, iv))
 *   params = base64(AES-128-CBC(inner, randomSecretKey, iv))
 *   encSecKey = RSA_NO_PADDING(reverse(secretKey) + 112 字节零填充)
 *
 * secretKey 首字节必须 < 0xE0（与上游解析约定一致），否则重新生成。
 */
'use strict';

const crypto = require('node:crypto');

const IV = Buffer.from('0102030405060708', 'utf-8');
const PRESET_KEY = Buffer.from('0CoJUm6Qyw8W8jud', 'utf-8');
const MODULUS =
  '00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7';
const EXPONENT = '010001';

function aesEncrypt(text, key, iv = IV) {
  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
  return Buffer.concat([cipher.update(String(text), 'utf-8'), cipher.final()]);
}

function createSecretKey() {
  for (;;) {
    const secretKey = crypto.randomBytes(16);
    const padded = Buffer.concat([Buffer.from(secretKey).reverse(), Buffer.alloc(112)]);
    if (padded[0] < 0xe0) return { secretKey, padded };
  }
}

function rsaEncrypt(padded) {
  const publicKey = crypto.createPublicKey({
    key: {
      kty: 'RSA',
      n: Buffer.from(MODULUS, 'hex').toString('base64url'),
      e: Buffer.from(EXPONENT, 'hex').toString('base64url'),
    },
    format: 'jwk',
  });
  return crypto
    .publicEncrypt({ key: publicKey, padding: crypto.constants.RSA_NO_PADDING }, padded)
    .toString('hex');
}

/**
 * @param {object} payload
 * @param {{ secretKey?: Buffer, padded?: Buffer }} [options] 仅测试用：注入固定密钥
 * @returns {{ params: string, encSecKey: string }}
 */
function encrypt(payload, options = {}) {
  const generated = options.secretKey && options.padded ? null : createSecretKey();
  const secretKey = options.secretKey || generated.secretKey;
  const padded = options.padded || generated.padded;
  const inner = aesEncrypt(JSON.stringify(payload || {}), PRESET_KEY).toString('base64');
  const params = aesEncrypt(inner, secretKey).toString('base64');
  return { params, encSecKey: rsaEncrypt(padded) };
}

function buildForm(payload) {
  const { params, encSecKey } = encrypt(payload);
  return `params=${encodeURIComponent(params)}&encSecKey=${encodeURIComponent(encSecKey)}`;
}

module.exports = {
  aesEncrypt,
  createSecretKey,
  encrypt,
  buildForm,
  IV,
  PRESET_KEY,
  MODULUS,
};
