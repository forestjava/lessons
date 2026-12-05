'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  isSameOriginRequest,
  parseJsonBody
} = require('../lib/request-security');

test('accepts a matching same-origin request', () => {
  assert.equal(isSameOriginRequest({
    headers: {
      origin: 'https://example.com',
      host: 'example.com',
      'sec-fetch-site': 'same-origin'
    }
  }), true);
});

test('rejects a foreign origin', () => {
  assert.equal(isSameOriginRequest({
    headers: {
      origin: 'https://evil.example',
      host: 'example.com'
    }
  }), false);
});

test('rejects a missing Origin', () => {
  assert.equal(isSameOriginRequest({
    headers: { host: 'example.com' }
  }), false);
});

test('rejects cross-site fetch metadata', () => {
  assert.equal(isSameOriginRequest({
    headers: {
      origin: 'https://example.com',
      host: 'example.com',
      'sec-fetch-site': 'cross-site'
    }
  }), false);
});

test('parses a valid JSON object', () => {
  assert.deepEqual(
    parseJsonBody(
      Buffer.from('{"accepted":true}'),
      'application/json'
    ),
    { accepted: true }
  );
});

test('rejects malformed JSON with status 400', () => {
  assert.throws(
    () => parseJsonBody(Buffer.from('{bad'), 'application/json'),
    error => error.status === 400 && error.code === 'INVALID_JSON'
  );
});

test('rejects non-JSON content type with status 415', () => {
  assert.throws(
    () => parseJsonBody(Buffer.from('{}'), 'text/plain'),
    error => error.status === 415
  );
});

test('rejects bodies larger than 100 KB with status 413', () => {
  assert.throws(
    () => parseJsonBody(Buffer.alloc(100001), 'application/json'),
    error => error.status === 413
  );
});

test('rejects JSON arrays', () => {
  assert.throws(
    () => parseJsonBody(Buffer.from('[]'), 'application/json'),
    error => error.status === 400
  );
});
