const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Pool } = require('pg');

const backendDir = __dirname;
const rootDir = path.resolve(backendDir, '..');
const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'taskmanager_test',
  user: process.env.DB_USER || 'taskuser',
  password: process.env.DB_PASSWORD || 'taskpass'
});
const port = 3001;
const base = `http://127.0.0.1:${port}/api/tasks`;

async function api(url, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  return { status: response.status, data };
}

async function waitForApi(child) {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error(`Backend exited with code ${child.exitCode}`);
    try {
      const response = await fetch(base);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('Backend did not become ready within 30 seconds');
}

async function main() {
  await pool.query(fs.readFileSync(path.join(rootDir, 'database/init.sql'), 'utf8'));

  const child = spawn(process.execPath, ['server.js'], {
    cwd: backendDir,
    env: { ...process.env, PORT: String(port) },
    stdio: 'inherit'
  });

  try {
    await waitForApi(child);

    let result = await api(base, 'POST', {
      title: 'PM-77 integration test task',
      assignee: 'Никита'
    });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    const taskId = result.data.id;
    assert.equal(result.data.status, 'Новая');
    assert.equal(result.data.original_assignee, 'Никита');

    result = await api(`${base}/${taskId}`, 'PUT', { status: 'Тестируется', tester: 'Андрей' });
    assert.equal(result.status, 400, 'Must reject skipping workflow states');

    result = await api(`${base}/${taskId}`, 'PUT', { status: 'В работе' });
    assert.equal(result.status, 200, JSON.stringify(result.data));

    result = await api(`${base}/${taskId}`, 'PUT', {
      status: 'Ожидает тестирования',
      assignee: 'Михаил'
    });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(result.data.original_assignee, 'Никита');

    result = await api(`${base}/${taskId}`, 'PUT', { status: 'Тестируется' });
    assert.equal(result.status, 400, 'Must require tester');

    result = await api(`${base}/${taskId}`, 'PUT', {
      status: 'Тестируется',
      tester: 'Андрей'
    });
    assert.equal(result.status, 200, JSON.stringify(result.data));

    result = await api(`${base}/${taskId}`, 'PUT', { status: 'Необходимо исправление' });
    assert.equal(result.status, 400, 'Must require correction comment');

    result = await api(`${base}/${taskId}`, 'PUT', {
      status: 'Необходимо исправление',
      status_comment: 'Проверка выявила ошибку'
    });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(result.data.assignee, 'Никита', 'Must restore the original assignee');

    result = await api(`${base}/${taskId}`, 'PUT', { status: 'В работе' });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    result = await api(`${base}/${taskId}`, 'PUT', { status: 'Ожидает тестирования' });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    result = await api(`${base}/${taskId}`, 'PUT', {
      status: 'Тестируется',
      tester: 'Валентин'
    });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    result = await api(`${base}/${taskId}`, 'PUT', { status: 'Выполнена' });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(result.data.status, 'Выполнена');

    result = await api(`${base}/${taskId}`, 'PUT', { status: 'В работе' });
    assert.equal(result.status, 400, 'Completed task must not be reopened through normal transitions');

    result = await api(`${base}/${taskId}/history`);
    assert.equal(result.status, 200);
    assert.equal(result.data.length, 8, 'Every successful status transition must be recorded');
    assert.equal(result.data[2].tester, 'Андрей');
    assert.equal(result.data[3].comment, 'Проверка выявила ошибку');
    assert.equal(result.data[3].assignee, 'Никита');
    assert.equal(result.data[6].tester, 'Валентин');

    console.log('PM-77 integration tests passed: transitions, required tester/comments, original assignee, repeat cycle and history.');
  } finally {
    child.kill('SIGTERM');
    await pool.end();
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
