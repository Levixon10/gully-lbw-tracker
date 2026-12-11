import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bytesToBase64, base64ToBytes } from '../js/store/codec.js';

test('base64 round trip of a large byte array', () => {
  const a = new Uint8Array(70000).map((_, i) => (i * 31) & 255);
  assert.deepEqual(base64ToBytes(bytesToBase64(a)), a);
});
