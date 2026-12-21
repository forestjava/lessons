const fs = require('fs');
const path = require('path');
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
const STATUSES = ['Новая', 'В работе', 'Ожидает тестирования', 'Тестируется', 'Необходимо исправление', 'Выполнена'];
const STATUS_TRANSITIONS = {
  'Новая': ['В работе'], 'В работе': ['Ожидает тестирования'],
  'Ожидает тестирования': ['Тестируется'],
  'Тестируется': ['Необходимо исправление', 'Выполнена'],
  'Необходимо исправление': ['В работе'], 'Выполнена': []
};
const PROJECTS = ['ПМ', 'SB', 'TT'];
const PRIORITIES = ['Критично', 'Высокая', 'Обычная', 'Низкая'];
const COMPLEXITIES = [1, 2, 3, 5, 8, 13];
const FIELDS = [
  'title', 'description', 'price', 'assignee', 'status',
  'key', 'project', 'stage', 'category', 'complexity', 'priority',
  'currency', 'has_blocker', 'blocker_description', 'tester', 'original_assignee'
];

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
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
      try { resolve(JSON.parse(body || '{}')); }
      catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function validate(data, isCreate = false) {
  if (isCreate && (!data.title || !String(data.title).trim())) return 'Title is required';
  if (isCreate && data.status !== undefined && data.status !== 'Новая') return 'Новая задача должна начинаться со статуса «Новая»';
  if (data.title !== undefined && (!String(data.title).trim() || String(data.title).length > 200)) return 'Invalid title';
  if (data.description !== undefined && typeof data.description !== 'string') return 'Invalid description';
  if (data.assignee !== undefined && (typeof data.assignee !== 'string' || data.assignee.length > 150)) return 'Invalid assignee';
  if (data.category !== undefined && data.category !== null && (typeof data.category !== 'string' || data.category.length > 200)) return 'Invalid category';
  if (data.status !== undefined && !STATUSES.includes(data.status)) return 'Invalid status';
  if (data.tester !== undefined && (typeof data.tester !== 'string' || data.tester.length > 150)) return 'Invalid tester';
  if (data.status_comment !== undefined && (typeof data.status_comment !== 'string' || data.status_comment.length > 4000)) return 'Invalid status comment';
  if (data.project !== undefined && data.project !== null && !PROJECTS.includes(data.project)) return 'Invalid project';
  if (data.priority !== undefined && data.priority !== null && !PRIORITIES.includes(data.priority)) return 'Invalid priority';
  if (data.stage !== undefined && data.stage !== null &&
      (typeof data.stage !== 'string' || !data.stage.trim() || data.stage.length > 100)) return 'Invalid stage';
  if (data.complexity !== undefined && data.complexity !== null && !COMPLEXITIES.includes(Number(data.complexity))) return 'Invalid complexity';
  if (data.currency !== undefined && data.currency !== 'USDT') return 'Only USDT currency is supported';
  if (data.price !== undefined && (!Number.isFinite(Number(data.price)) || Number(data.price) < 0 || Number(data.price) > 9999999999.99)) return 'Invalid price';
  if (data.has_blocker !== undefined && typeof data.has_blocker !== 'boolean') return 'Invalid blocker flag';
  if (data.blocker_description !== undefined && (typeof data.blocker_description !== 'string' || data.blocker_description.length > 2000)) return 'Invalid blocker description';
  if (data.key !== undefined && data.key !== null && (typeof data.key !== 'string' || data.key.length > 50)) return 'Invalid task key';
  return null;
}

function validateKey(key, project) {
  if (!project || !PROJECTS.includes(project)) return 'A valid project is required for a task key';
  const prefix = `${project}-`;
  if (!String(key).startsWith(prefix) || !/^\d+$/.test(String(key).slice(prefix.length))) {
    return `Key must have format ${prefix}NUMBER`;
  }
  return null;
}

async function generateTaskKey(client, project) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [project]);
  const pattern = `^${project.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-([0-9]+)$`;
  const result = await client.query(
    `SELECT COALESCE(MAX((regexp_match(key, $2))[1]::INTEGER), 0) AS max_number
     FROM tasks WHERE project = $1 AND key ~ $2`,
    [project, pattern]
  );
  return `${project}-${Number(result.rows[0].max_number) + 1}`;
}

async function createTask(data) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let key = data.key || null;
    if (data.project && !key) key = await generateTaskKey(client, data.project);
    if (key) {
      const error = validateKey(key, data.project);
      if (error) { await client.query('ROLLBACK'); return { error }; }
    }
    const result = await client.query(
      `INSERT INTO tasks (
        title, description, price, assignee, status, key, project, stage,
        category, complexity, priority, currency, has_blocker, blocker_description,
        original_assignee, tester
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
      [
        String(data.title).trim(), data.description ?? '', data.price ?? 0,
        data.assignee ?? '', data.status ?? 'Новая', key, data.project ?? null,
        data.stage ?? null, data.category ?? null, data.complexity ?? null,
        data.priority ?? null, data.currency ?? 'USDT', data.has_blocker ?? false,
        data.blocker_description ?? '', data.assignee ?? '', data.tester ?? ''
      ]
    );
    await client.query('COMMIT');
    return { task: result.rows[0] };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function updateTask(id, data) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query(
      'SELECT * FROM tasks WHERE id = $1 FOR UPDATE', [id]
    );
    if (!currentResult.rows.length) {
      await client.query('ROLLBACK');
      return { notFound: true };
    }

    const current = currentResult.rows[0];
    const statusChanged = data.status !== undefined && data.status !== current.status;
    if (statusChanged && !(STATUS_TRANSITIONS[current.status] || []).includes(data.status)) {
      await client.query('ROLLBACK');
      return { error: 'Недопустимый переход статуса: ' + current.status + ' -> ' + data.status };
    }
    if (statusChanged && data.status === 'Тестируется' && !String(data.tester || '').trim()) {
      await client.query('ROLLBACK');
      return { error: 'Укажите тестировщика перед началом тестирования' };
    }
    if (statusChanged && data.status === 'Необходимо исправление' && !String(data.status_comment || '').trim()) {
      await client.query('ROLLBACK');
      return { error: 'Добавьте замечания перед возвратом на исправление' };
    }
    const nextProject = data.project !== undefined ? data.project : current.project;
    const projectChanged = nextProject !== current.project;
    let nextKey = data.key !== undefined ? (data.key || null) : current.key;

    if (projectChanged && !data.key) {
      nextKey = nextProject ? await generateTaskKey(client, nextProject) : null;
    }

    if (nextKey) {
      const error = validateKey(nextKey, nextProject);
      if (error) {
        await client.query('ROLLBACK');
        return { error };
      }
    }

    const updates = { ...data };
    delete updates.status_comment;
    delete updates.original_assignee;
    const nextAssignee = data.assignee !== undefined ? data.assignee : current.assignee;
    const originalAssignee = current.original_assignee || current.assignee || nextAssignee || null;
    if (!current.original_assignee && originalAssignee) updates.original_assignee = originalAssignee;
    if (statusChanged && data.status === 'Необходимо исправление') {
      if (!originalAssignee) {
        await client.query('ROLLBACK');
        return { error: 'Невозможно вернуть задачу: первоначальный исполнитель не назначен' };
      }
      updates.assignee = originalAssignee;
    }
    if (statusChanged && data.status === 'Тестируется') updates.tester = String(data.tester).trim();
    if (statusChanged && data.status === 'Ожидает тестирования') updates.tester = '';
    if (projectChanged || data.key !== undefined) updates.key = nextKey;
    const entries = Object.entries(updates).filter(([field]) => FIELDS.includes(field));
    if (!entries.length) {
      await client.query('ROLLBACK');
      return { error: 'No valid fields to update' };
    }

    const values = [];
    const assignments = [];
    for (const [field, value] of entries) {
      values.push(field === 'title' ? String(value).trim() : value);
      assignments.push(`${field} = $${values.length}`);
    }
    assignments.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);
    const result = await client.query(
      `UPDATE tasks SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (statusChanged) {
      await client.query(
        'INSERT INTO task_status_history (task_id, from_status, to_status, tester, comment, assignee) VALUES ($1, $2, $3, $4, $5, $6)',
        [id, current.status, data.status, data.status === 'Тестируется' ? String(data.tester).trim() : (current.tester || ''), String(data.status_comment || '').trim(), result.rows[0].assignee || '']
      );
    }
    await client.query('COMMIT');
    return { task: result.rows[0] };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] !== 'api' || parts[1] !== 'tasks') return send(res, 404, { error: 'Not found' });

    if (req.method === 'GET' && parts.length === 2) {
      const filters = ['key', 'project', 'stage', 'category', 'complexity', 'priority', 'currency', 'status', 'assignee', 'has_blocker'];
      const conditions = [];
      const values = [];
      for (const field of filters) {
        if (url.searchParams.has(field)) {
          values.push(url.searchParams.get(field));
          conditions.push(`${field} = $${values.length}`);
        }
      }
      if (url.searchParams.get('free') === '1') conditions.push("(COALESCE(assignee, '') = '' AND status = 'Новая')");
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const result = await pool.query(`SELECT * FROM tasks ${where} ORDER BY created_at DESC`, values);
      return send(res, 200, result.rows);
    }

    if (req.method === 'GET' && parts.length === 4 && parts[3] === 'history') {
      const result = await pool.query('SELECT id, from_status, to_status, tester, comment, assignee, created_at FROM task_status_history WHERE task_id = $1 ORDER BY created_at ASC, id ASC', [parts[2]]);
      return send(res, 200, result.rows);
    }

    if (parts.length === 4 && parts[3] === 'messages') {
      const taskResult = await pool.query('SELECT id FROM tasks WHERE id = $1', [parts[2]]);
      if (!taskResult.rows.length) return send(res, 404, { error: 'Task not found' });
      if (req.method === 'GET') {
        const result = await pool.query('SELECT id, author_name, author_role, message, created_at FROM task_messages WHERE task_id = $1 ORDER BY created_at ASC, id ASC', [parts[2]]);
        return send(res, 200, result.rows);
      }
      if (req.method === 'POST') {
        const data = await readBody(req);
        const authorName = typeof data.author_name === 'string' ? data.author_name.trim() : '';
        const authorRole = data.author_role;
        const message = typeof data.message === 'string' ? data.message.trim() : '';
        if (!authorName || authorName.length > 150) return send(res, 400, { error: 'Укажите имя автора (до 150 символов)' });
        if (!['Разработчик', 'Тестировщик'].includes(authorRole)) return send(res, 400, { error: 'Роль должна быть «Разработчик» или «Тестировщик»' });
        if (!message || message.length > 4000) return send(res, 400, { error: 'Сообщение должно содержать от 1 до 4000 символов' });
        const result = await pool.query('INSERT INTO task_messages (task_id, author_name, author_role, message) VALUES ($1, $2, $3, $4) RETURNING id, author_name, author_role, message, created_at', [parts[2], authorName, authorRole, message]);
        return send(res, 201, result.rows[0]);
      }
      return send(res, 405, { error: 'Method not allowed' });
    }

    if (req.method === 'GET' && parts.length === 3) {
      const result = await pool.query('SELECT * FROM tasks WHERE id = $1', [parts[2]]);
      if (!result.rows.length) return send(res, 404, { error: 'Task not found' });
      return send(res, 200, result.rows[0]);
    }

    if (req.method === 'POST' && parts.length === 2) {
      const data = await readBody(req);
      const error = validate(data, true);
      if (error) return send(res, 400, { error });
      const result = await createTask(data);
      if (result.error) return send(res, 400, { error: result.error });
      return send(res, 201, result.task);
    }

    if (['PUT', 'PATCH'].includes(req.method) && parts.length === 3) {
      const data = await readBody(req);
      const error = validate(data);
      if (error) return send(res, 400, { error });
      const result = await updateTask(parts[2], data);
      if (result.notFound) return send(res, 404, { error: 'Task not found' });
      if (result.error) return send(res, 400, { error: result.error });
      return send(res, 200, result.task);
    }

    if (req.method === 'DELETE' && parts.length === 3) {
      const result = await pool.query('DELETE FROM tasks WHERE id = $1 RETURNING id', [parts[2]]);
      if (!result.rows.length) return send(res, 404, { error: 'Task not found' });
      return send(res, 200, { message: 'Task deleted' });
    }
    return send(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    console.error(error);
    if (error.code === '23505') return send(res, 409, { error: 'Task key already exists' });
    const status = error.message === 'Invalid JSON' || error.message === 'Request too large' ? 400 : 500;
    return send(res, status, { error: status === 400 ? error.message : 'Server error' });
  }
});

async function start() {
  const migrationFiles = ['001_add_task_fields.sql', '002_testing_workflow.sql', '003_task_messages.sql'];
  for (const file of migrationFiles) {
    const migrationPath = path.join(__dirname, 'migrations', file);
    await pool.query(fs.readFileSync(migrationPath, 'utf8'));
  }
  server.listen(PORT, '0.0.0.0', () => console.log(`Task Manager API listening on port ${PORT}`));
}

start().catch(error => {
  console.error('Task Manager startup failed:', error);
  process.exit(1);
});
