const crypto = require('crypto');

const TELEGRAM_AUTH_URL = 'https://oauth.telegram.org/auth';
const TELEGRAM_TOKEN_URL = 'https://oauth.telegram.org/token';
const TELEGRAM_ISSUER = 'https://oauth.telegram.org';
const TELEGRAM_JWKS_URL = 'https://oauth.telegram.org/.well-known/jwks.json';

let josePromise;
let jwks;

function randomValue(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest();
}

function createPkce() {
  const verifier = randomValue(48);
  const challenge = sha256(verifier).toString('base64url');
  return { verifier, challenge };
}

function createLoginParameters() {
  const state = randomValue();
  const nonce = randomValue();
  const pkce = createPkce();

  return {
    state,
    nonce,
    codeVerifier: pkce.verifier,
    codeChallenge: pkce.challenge,
    stateHash: sha256(state).toString('hex')
  };
}

function getTelegramConfig() {
  const {
    TELEGRAM_CLIENT_ID,
    TELEGRAM_CLIENT_SECRET,
    TELEGRAM_REDIRECT_URI
  } = process.env;

  if (!TELEGRAM_CLIENT_ID || !TELEGRAM_CLIENT_SECRET || !TELEGRAM_REDIRECT_URI) {
    throw new Error('Не настроены параметры Telegram OIDC');
  }

  return {
    clientId: TELEGRAM_CLIENT_ID,
    clientSecret: TELEGRAM_CLIENT_SECRET,
    redirectUri: TELEGRAM_REDIRECT_URI
  };
}

function buildAuthorizationUrl(config, params) {
  const url = new URL(TELEGRAM_AUTH_URL);

  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid profile');
  url.searchParams.set('state', params.state);
  url.searchParams.set('nonce', params.nonce);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  return url.toString();
}

async function exchangeAuthorizationCode(code, codeVerifier, config) {
  if (typeof code !== 'string' || !code || code.length > 4096) {
    throw new Error('Некорректный код авторизации Telegram');
  }

  if (
    typeof codeVerifier !== 'string' ||
    !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)
  ) {
    throw new Error('Некорректный PKCE code_verifier');
  }

  const credentials = Buffer
    .from(`${config.clientId}:${config.clientSecret}`)
    .toString('base64');

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    code_verifier: codeVerifier
  });

  const response = await fetch(TELEGRAM_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body,
    signal: AbortSignal.timeout(10000)
  });

  if (!response.ok) {
    throw new Error(`Telegram token exchange failed: HTTP ${response.status}`);
  }

  const tokens = await response.json();

  if (!tokens.id_token || typeof tokens.id_token !== 'string') {
    throw new Error('Telegram не вернул id_token');
  }

  return tokens;
}

async function verifyIdToken(idToken, config, expectedNonce) {
  if (typeof idToken !== 'string' || !idToken) {
    throw new Error('Отсутствует Telegram id_token');
  }

  if (!josePromise) {
    josePromise = import('jose');
  }

  const { jwtVerify, createRemoteJWKSet } = await josePromise;

  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(TELEGRAM_JWKS_URL));
  }

  const { payload } = await jwtVerify(idToken, jwks, {
    issuer: TELEGRAM_ISSUER,
    audience: config.clientId,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'iat', 'sub'],
    clockTolerance: 5
  });

  if (!expectedNonce || payload.nonce !== expectedNonce) {
    throw new Error('Telegram nonce не совпадает');
  }

  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('В Telegram id_token отсутствует sub');
  }

  if (!Number.isSafeInteger(payload.id) || payload.id <= 0) {
    throw new Error('В Telegram id_token отсутствует корректный user id');
  }

  return {
    telegramId: String(payload.id),
    telegramSubject: payload.sub,
    name: typeof payload.name === 'string' ? payload.name : '',
    username: typeof payload.preferred_username === 'string'
      ? payload.preferred_username
      : '',
    photo: typeof payload.picture === 'string' ? payload.picture : ''
  };
}

module.exports = {
  TELEGRAM_ISSUER,
  TELEGRAM_JWKS_URL,
  createLoginParameters,
  getTelegramConfig,
  buildAuthorizationUrl,
  exchangeAuthorizationCode,
  verifyIdToken,
  sha256
};
