const crypto = require('crypto');

const SESSION_DAYS = 30;
const COOKIE_NAME = 'ryadom_session';

function createToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getCookie(req, name) {
  const header = req.headers.cookie || '';

  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;

    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();

    if (key === name) {
      try {
        return decodeURIComponent(value);
      } catch (_) {
        return null;
      }
    }
  }

  return null;
}

function setSessionCookie(res, token) {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';

  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`
  );
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';

  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
  );
}

async function createSession(pool, userId, authProvider) {
  if (!['telegram', 'google'].includes(authProvider)) {
    throw new Error('Недопустимый способ авторизации');
  }

  const token = createToken();
  const tokenHash = hashToken(token);

  const result = await pool.query(
    `INSERT INTO auth_sessions
       (user_id, token_hash, expires_at, auth_provider)
     VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 day'), $4)
     RETURNING expires_at`,
    [userId, tokenHash, SESSION_DAYS, authProvider]
  );

  return {
    token,
    expiresAt: result.rows[0].expires_at
  };
}

async function findSession(pool, req) {
  const token = getCookie(req, COOKIE_NAME);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) return null;

  const result = await pool.query(
    `SELECT u.id, u.name, u.city, u.status,
            u.charter_accepted_at, u.charter_version,
            s.id AS session_id, s.auth_provider
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.expires_at > NOW()
       AND s.revoked_at IS NULL
     LIMIT 1`,
    [hashToken(token)]
  );

  return result.rows[0] || null;
}

async function revokeSession(pool, req) {
  const token = getCookie(req, COOKIE_NAME);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) return;

  await pool.query(
    `UPDATE auth_sessions
     SET revoked_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [hashToken(token)]
  );
}

module.exports = {
  COOKIE_NAME,
  createSession,
  findSession,
  revokeSession,
  setSessionCookie,
  clearSessionCookie
};
