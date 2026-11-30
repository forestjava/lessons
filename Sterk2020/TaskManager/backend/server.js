const http = require('http');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'taskmanager',
  user: process.env.DB_USER || 'taskuser',
  password: process.env.DB_PASSWORD || 'taskpass'
});

const PORT = Number(process.env.PORT || 3000);

function send(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8'
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1000000) {
        reject(new Error('Request too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const parts = url.pathname.split('/').filter(Boolean);

    if (parts[0] !== 'api' || parts[1] !== 'tasks') {
      return send(res, 404, { error: 'Not found' });
    }

    if (req.method === 'GET' && parts.length === 2) {
      const result = await pool.query(
        'SELECT * FROM tasks ORDER BY created_at DESC'
      );
      return send(res, 200, result.rows);
    }

    if (req.method === 'GET' && parts.length === 3) {
      const result = await pool.query(
        'SELECT * FROM tasks WHERE id = $1',
        [parts[2]]
      );
      if (!result.rows.length) {
        return send(res, 404, { error: 'Task not found' });
      }
      return send(res, 200, result.rows[0]);
    }

    if (req.method === 'POST' && parts.length === 2) {
      const data = await readBody(req);

      if (!data.title || !String(data.title).trim()) {
        return send(res, 400, { error: 'Title is required' });
      }

      const result = await pool.query(
        `INSERT INTO tasks (title, description, price, assignee, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [
          String(data.title).trim(),
          data.description || '',
          data.price ?? 0,
          data.assignee || '',
          data.status || 'Новая'
        ]
      );
      return send(res, 201, result.rows[0]);
    }

    if (req.method === 'PUT' && parts.length === 3) {
      const data = await readBody(req);

      if (!data.title || !String(data.title).trim()) {
        return send(res, 400, { error: 'Title is required' });
      }

      const result = await pool.query(
        `UPDATE tasks
         SET title = $1, description = $2, price = $3,
             assignee = $4, status = $5, updated_at = CURRENT_TIMESTAMP
         WHERE id = $6 RETURNING *`,
        [
          String(data.title).trim(),
          data.description || '',
          data.price ?? 0,
          data.assignee || '',
          data.status || 'Новая',
          parts[2]
        ]
      );

      if (!result.rows.length) {
        return send(res, 404, { error: 'Task not found' });
      }
      return send(res, 200, result.rows[0]);
    }

    if (req.method === 'DELETE' && parts.length === 3) {
      const result = await pool.query(
        'DELETE FROM tasks WHERE id = $1 RETURNING id',
        [parts[2]]
      );

      if (!result.rows.length) {
        return send(res, 404, { error: 'Task not found' });
      }
      return send(res, 200, { message: 'Task deleted' });
    }

    return send(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    console.error(error);
    const status = error.message === 'Invalid JSON' ? 400 : 500;
    return send(res, status, { error: status === 400 ? error.message : 'Server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Task Manager API listening on port ${PORT}`);
});
