const assert = require('node:assert/strict');

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const TASK_URL = `${BASE_URL}/api/tasks`;

async function waitForServer() {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      const response = await fetch(TASK_URL);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error('TaskManager API did not become ready');
}

async function upload(taskId, filename, bytes) {
  const form = new FormData();
  form.append('file', new Blob([bytes]), filename);
  return fetch(`${TASK_URL}/${taskId}/attachments`, { method: 'POST', body: form });
}

async function main() {
  await waitForServer();

  const taskResponse = await fetch(TASK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'TT-13 attachments integration test', project: 'TT' })
  });
  assert.equal(taskResponse.status, 201, 'test task should be created');
  const task = await taskResponse.json();
  const taskId = task.id;
  const createdIds = [];

  try {
    const fixtures = [
      ['tiny.png', Buffer.from([137,80,78,71,13,10,26,10,0])],
      ['tiny.jpg', Buffer.from([0xff,0xd8,0xff,0xd9])],
      ['tiny.webp', Buffer.from('RIFF0000WEBP')],
      ['tiny.pdf', Buffer.from('%PDF-1.7 test')]
    ];

    for (const [filename, bytes] of fixtures) {
      const response = await upload(taskId, filename, bytes);
      assert.equal(response.status, 201, `${filename} should upload`);
      const attachment = await response.json();
      assert.equal(attachment.original_name, filename);
      createdIds.push(attachment.id);

      const inline = await fetch(`${TASK_URL}/${taskId}/attachments/${attachment.id}/file`);
      assert.equal(inline.status, 200, `${filename} should open inline`);
      assert.equal(inline.headers.get('x-content-type-options'), 'nosniff');
      assert.deepEqual(Buffer.from(await inline.arrayBuffer()), bytes);

      const download = await fetch(`${TASK_URL}/${taskId}/attachments/${attachment.id}/download`);
      assert.equal(download.status, 200, `${filename} should download`);
      assert.match(download.headers.get('content-disposition'), /^attachment;/);
    }

    const listResponse = await fetch(`${TASK_URL}/${taskId}/attachments`);
    assert.equal(listResponse.status, 200);
    const listed = await listResponse.json();
    assert.equal(listed.length, 4, 'all four attachments should be listed');

    const invalid = await upload(taskId, 'not-an-image.png', Buffer.from('not a supported file'));
    assert.equal(invalid.status, 415, 'unsupported file content should be rejected');

    const oversizedBytes = Buffer.alloc(10 * 1024 * 1024 + 1, 0x41);
    const oversized = await upload(taskId, 'oversized.pdf', oversizedBytes);
    assert.equal(oversized.status, 413, 'files larger than 10 MB should be rejected');

    const deleteResponse = await fetch(`${TASK_URL}/${taskId}/attachments/${createdIds[0]}`, { method: 'DELETE' });
    assert.equal(deleteResponse.status, 200, 'attachment should be deleted');
    const missing = await fetch(`${TASK_URL}/${taskId}/attachments/${createdIds[0]}/download`);
    assert.equal(missing.status, 404, 'deleted attachment should no longer be downloadable');

    const finalList = await (await fetch(`${TASK_URL}/${taskId}/attachments`)).json();
    assert.equal(finalList.length, 3, 'deleted attachment should be removed from list');

    console.log('TT-13 attachment integration checks passed (PNG, JPG, WEBP, PDF, list, inline, download, invalid type, size limit, delete).');
  } finally {
    await fetch(`${TASK_URL}/${taskId}`, { method: 'DELETE' }).catch(() => {});
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
