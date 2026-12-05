'use strict';

function isSameOriginRequest(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  const fetchSite = req.headers['sec-fetch-site'];

  if (typeof origin !== 'string' || typeof host !== 'string') {
    return false;
  }

  if (fetchSite && fetchSite !== 'same-origin') {
    return false;
  }

  try {
    const parsedOrigin = new URL(origin);

    if (!['http:', 'https:'].includes(parsedOrigin.protocol)) {
      return false;
    }

    if (parsedOrigin.origin !== origin) {
      return false;
    }

    const requestOrigin = new URL(
      `${parsedOrigin.protocol}//${host}`
    );

    return parsedOrigin.origin === requestOrigin.origin;
  } catch {
    return false;
  }
}

function parseJsonBody(buffer, contentType) {
  if (buffer.length > 100000) {
    const error = new Error('Request body too large');
    error.status = 413;
    error.code = 'REQUEST_TOO_LARGE';
    throw error;
  }

  if (
    typeof contentType !== 'string' ||
    !/^application\/json(?:\s*;|$)/i.test(contentType)
  ) {
    const error = new Error('JSON content type required');
    error.status = 415;
    error.code = 'UNSUPPORTED_MEDIA_TYPE';
    throw error;
  }

  let value;

  try {
    value = JSON.parse(buffer.toString('utf8') || '{}');
  } catch {
    const error = new Error('Invalid JSON');
    error.status = 400;
    error.code = 'INVALID_JSON';
    throw error;
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    const error = new Error('JSON object required');
    error.status = 400;
    error.code = 'INVALID_JSON';
    throw error;
  }

  return value;
}

module.exports = {
  isSameOriginRequest,
  parseJsonBody
};
