const http = require('http');
const { isSameOriginRequest, parseJsonBody } = require('./lib/request-security');
const { Pool } = require('pg');
const {
  createSession,
  findSession,
  setSessionCookie,
  clearSessionCookie,
  revokeSession
} = require('./lib/sessions');
const {
  getAccessStatus,
  accessError
} = require('./lib/access');


const {
  createLoginParameters,
  getTelegramConfig,
  buildAuthorizationUrl,
  exchangeAuthorizationCode,
  verifyIdToken,
  sha256
} = require('./lib/telegram-oidc');

const PORT = Number(process.env.PORT || 3000);
const CHARTER_VERSION = 'v1.1-2026-12';

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'sterk2020',
  user: process.env.DB_USER || 'sterkuser',
  password: process.env.DB_PASSWORD || 'sterkpass'
});

function send(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;

    if (size > 100000) {
      const error = new Error('Request body too large');
      error.status = 413;
      error.code = 'REQUEST_TOO_LARGE';
      throw error;
    }

    chunks.push(chunk);
  }

  return parseJsonBody(
    Buffer.concat(chunks),
    req.headers['content-type']
  );
}

function validText(value, maxLength) {
  return typeof value === 'string' &&
    value.trim().length > 0 &&
    value.trim().length <= maxLength;
}

async function getCurrentUser(req) {
  return findSession(pool, req);
}

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  try {
    if (
      path.startsWith('/api/') &&
      req.method === 'POST' &&
      !isSameOriginRequest(req)
    ) {
      return send(res, 403, {
        code: 'CSRF_REJECTED',
        error: 'Источник запроса не разрешён.'
      });
    }

    if (path === '/api/auth/telegram' && req.method === 'GET') {
      const config = getTelegramConfig();
      const params = createLoginParameters();

      await pool.query(
        'DELETE FROM auth_login_states WHERE expires_at <= NOW()'
      );

      await pool.query(
        `INSERT INTO auth_login_states
          (state_hash, nonce, code_verifier, expires_at)
         VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes')`,
        [params.stateHash, params.nonce, params.codeVerifier]
      );

      res.writeHead(302, {
        Location: buildAuthorizationUrl(config, params),
        'Cache-Control': 'no-store'
      });
      return res.end();
    }

    if (path === '/api/auth/telegram/callback' && req.method === 'GET') {
      const query = new URL(req.url, 'http://localhost').searchParams;
      const code = query.get('code');
      const state = query.get('state');

      if (query.has('error')) {
        return send(res, 400, {
          code: 'TELEGRAM_LOGIN_DENIED',
          error: 'Вход через Telegram отменён.'
        });
      }

      if (!code || !state || state.length > 256) {
        return send(res, 400, {
          code: 'INVALID_CALLBACK',
          error: 'Некорректный ответ Telegram.'
        });
      }

      const saved = await pool.query(
        `DELETE FROM auth_login_states
         WHERE state_hash = $1 AND expires_at > NOW()
         RETURNING nonce, code_verifier`,
        [sha256(state).toString('hex')]
      );

      if (!saved.rows.length) {
        return send(res, 400, {
          code: 'INVALID_LOGIN_STATE',
          error: 'Запрос входа истёк или уже использован. Начните вход заново.'
        });
      }

      const config = getTelegramConfig();
      const tokens = await exchangeAuthorizationCode(
        code, saved.rows[0].code_verifier, config
      );
      const telegram = await verifyIdToken(
        tokens.id_token, config, saved.rows[0].nonce
      );

      const displayName =
        (typeof telegram.name === 'string' ? telegram.name.trim() : '') ||
        (typeof telegram.username === 'string' ? telegram.username.trim() : '') ||
        'Пользователь';

      const userResult = await pool.query(
        `INSERT INTO users (telegram_id, telegram_subject, name, status)
         VALUES ($1, $2, $3, 'pending_charter')
         ON CONFLICT (telegram_subject) WHERE telegram_subject IS NOT NULL
         DO UPDATE SET name =
           CASE
             WHEN users.name IS NULL OR BTRIM(users.name) = ''
             THEN EXCLUDED.name
             ELSE users.name
           END
         RETURNING id, telegram_id`,
        [telegram.telegramId, telegram.telegramSubject, displayName]
      );

      if (String(userResult.rows[0].telegram_id) !== telegram.telegramId) {
        throw new Error('Telegram account identifier mismatch');
      }

      const session = await createSession(
        pool, userResult.rows[0].id, 'telegram'
      );
      setSessionCookie(res, session.token);

      res.writeHead(303, {
        Location: '/',
        'Cache-Control': 'no-store'
      });
      return res.end();
    }

    if (path === '/api/auth/me' && req.method === 'GET') {
      const user = await getCurrentUser(req);

      if (!user) {
        return send(res, 200, {
          authenticated: false,
          access: 'guest'
        });
      }

      return send(res, 200, {
        authenticated: true,
        access: getAccessStatus(user),
        user: {
          id: user.id,
          name: user.name,
          city: user.city,
          status: user.status,
          charterAcceptedAt: user.charter_accepted_at,
          charterVersion: user.charter_version,
          authProvider: user.auth_provider
        }
      });
    }

    if (path === '/api/auth/logout' && req.method === 'POST') {
      await revokeSession(pool, req);
      clearSessionCookie(res);
      return send(res, 200, { success: true });
    }

    if (path === '/api/charter/accept' && req.method === 'POST') {
      const user = await getCurrentUser(req);
      const denied = accessError(user);

      if (denied && denied.code !== 'CHARTER_REQUIRED') {
        return send(res, denied.status, denied);
      }

      if (!user || !['telegram', 'google'].includes(user.auth_provider)) {
        return send(res, 403, {
          code: 'AUTH_REQUIRED',
          error: 'Необходимо войти через Telegram или Google.'
        });
      }

      let body;

      try {
        body = await readBody(req);
      } catch (error) {
        return send(res, error.status || 400, {
          code: error.code || 'INVALID_REQUEST',
          error: error.status === 413
            ? 'Слишком большой запрос.'
            : error.status === 415
              ? 'Ожидается JSON-запрос.'
              : 'Некорректный запрос.'
        });
      }

      if (body.accepted !== true || body.charterVersion !== CHARTER_VERSION) {
        return send(res, 400, {
          code: 'CHARTER_CONFIRMATION_REQUIRED',
          error: 'Необходимо подтвердить принятие актуальной версии Устава.'
        });
      }

      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const locked = await client.query(
          'SELECT status, charter_version FROM users WHERE id = $1 FOR UPDATE',
          [user.id]
        );

        if (!locked.rows.length || locked.rows[0].status === 'blocked') {
          await client.query('ROLLBACK');
          return send(res, 403, {
            code: 'ACCOUNT_BLOCKED',
            error: 'Доступ к аккаунту ограничен.'
          });
        }

        if (locked.rows[0].charter_version !== CHARTER_VERSION) {
          await client.query(
            `UPDATE users
             SET status = 'active',
                 charter_accepted_at = NOW(),
                 charter_version = $2
             WHERE id = $1`,
            [user.id, CHARTER_VERSION]
          );

          await client.query(
            `INSERT INTO charter_acceptances
               (user_id, charter_version, acceptance_method)
             VALUES ($1, $2, $3)`,
            [user.id, CHARTER_VERSION, user.auth_provider]
          );
        }

        await client.query('COMMIT');

        return send(res, 200, {
          success: true,
          access: 'active',
          charterVersion: CHARTER_VERSION
        });
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }

    if (path === '/api/listings' && req.method === 'GET') {
      const result = await pool.query(
        `SELECT id, author_id, category, title, description,
                photo AS image, price, city, status, created_at
         FROM listings
         WHERE status = 'active'
         ORDER BY created_at DESC`
      );

      return send(res, 200, result.rows.map(item => ({
        ...item,
        price: Number(item.price)
      })));
    }

    if (path === '/api/listings' && req.method === 'POST') {
      const user = await getCurrentUser(req);
      const denied = accessError(user);

      if (denied) {
        return send(res, denied.status, denied);
      }

      const body = await readBody(req);
      const title = String(body.title || '').trim();
      const city = String(body.city || '').trim();
      const category = String(body.category || '').trim();
      const description = String(body.description || '').trim();
      const photo = String(body.image || body.photo || '').trim();
      const price = Number(body.price);

      if (
        !validText(title, 200) ||
        !validText(city, 100) ||
        !validText(category, 100) ||
        description.length > 5000 ||
        photo.length > 2048 ||
        body.price === '' ||
        body.price == null ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        return send(res, 400, {
          code: 'INVALID_LISTING',
          error: 'Проверьте заполнение полей объявления.'
        });
      }

      const result = await pool.query(
        `INSERT INTO listings
           (author_id, category, title, description, photo, price, city)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, author_id, category, title, description,
                   photo AS image, price, city, status, created_at`,
        [user.id, category, title, description, photo, price, city]
      );

      return send(res, 201, {
        ...result.rows[0],
        price: Number(result.rows[0].price)
      });
    }

    if (path === '/api/products' && req.method === 'GET') {
      const result = await pool.query(
        'SELECT id, title, price, city, category, image FROM products ORDER BY id'
      );

      return send(res, 200, result.rows.map(item => ({
        ...item,
        price: Number(item.price)
      })));
    }

    return send(res, 404, { error: 'Маршрут не найден' });
  } catch (error) {
    if (error.status && error.code) {
      const messages = {
        REQUEST_TOO_LARGE: 'Слишком большой запрос.',
        UNSUPPORTED_MEDIA_TYPE: 'Ожидается JSON-запрос.',
        INVALID_JSON: 'Некорректный JSON.'
      };

      if (messages[error.code]) {
        return send(res, error.status, {
          code: error.code,
          error: messages[error.code]
        });
      }
    }

    if (error.message === 'Не настроены параметры Telegram OIDC') {
      return send(res, 503, {
        code: 'TELEGRAM_OIDC_NOT_CONFIGURED',
        error: 'Вход через Telegram пока не настроен.'
      });
    }

    console.error(error);
    return send(res, 500, {
      error: 'Внутренняя ошибка сервера'
    });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`PM-42 backend запущен на порту ${PORT}`);
});
