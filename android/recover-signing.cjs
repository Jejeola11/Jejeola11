'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');

const material = process.env.FUSE_ANDROID_RELEASE_SIGNING_BACKUP;
if (!material) throw new Error('Android signing backup is unavailable in this build.');
const backup = JSON.parse(material);
if (typeof backup.keystore !== 'string' || typeof backup.password !== 'string') {
  throw new Error('Android signing backup has an unexpected format.');
}

const publicKey = "-----BEGIN PUBLIC KEY-----\nMIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAwQzC/0K1+Piqy8sPdMZV\n4KUUhxZc7aW8R7wzqjYqqZH3migWBeDTz10mvAUDnVgNmpnkZMGqpZPe7B/1Ez1I\nj6pTvLo5817bh1cn5dbSeLNX2W/k89tugiccsrDhHiHB3Syp55bGf/X7anBQJntc\nW/EP3r3MEh9XC/N+154kuxQ9eXgiM8L1PdXlOhEeEUz/+ov1/p8qRTyWEaFdNIxE\nosa1viqU3Z70m4HtjfWMBX1hSsyQ0Ab6yPLJHaJ8d+ujfeo1oHjUVhWhGIOwfH9S\nMYOnljc5XUUgiWw9vwiPORlXSEkQEB9WWhRLGKVL8aXnM+b7jkxX0uOyQHEJ/SiD\nHYyccickUfvMBQXQvxRT/yr4+oKnDUTlna+vpeHTfMbzofPLlalge83CCcjyW56c\nMoQo+ulDO1nhdhfp6Hc2DrKI3t8k5mVWxzeRNBTq0JipN/4MBsIKP0vjt3l3i/+z\nUZ3eskBo0CFaN1dA1qyKcNQMls/PMFv61rRndt3Dd+gPAgMBAAE=\n-----END PUBLIC KEY-----";
const key = crypto.randomBytes(32);
const nonce = crypto.randomBytes(12);
const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
const encrypted = Buffer.concat([cipher.update(material, 'utf8'), cipher.final()]);
const wrappedKey = crypto.publicEncrypt({ key: publicKey, oaepHash: 'sha256' }, key);
const envelope = JSON.stringify({
  key: wrappedKey.toString('base64'),
  nonce: nonce.toString('base64'),
  tag: cipher.getAuthTag().toString('base64'),
  data: encrypted.toString('base64'),
});
const lines = Buffer.from(envelope).toString('base64').match(/.{1,400}/g);
lines.forEach((line, index) => console.log('AndroidRecovery-' + (index + 1) + '-of-' + lines.length + '=' + line));
fs.mkdirSync('recovery-output', { recursive: true });
fs.writeFileSync('recovery-output/index.html', '<!doctype html><title>Android signing recovery</title>');
