const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Busboy = require('busboy');

const UPLOAD_DIR = process.env.UPLOAD_DIR || '/app/uploads';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const TYPES = {
  png: { mime: 'image/png', ext: 'png' },
  jpeg: { mime: 'image/jpeg', ext: 'jpg' },
  webp: { mime: 'image/webp', ext: 'webp' },
  pdf: { mime: 'application/pdf', ext: 'pdf' }
};

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function detectType(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return TYPES.png;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return TYPES.jpeg;
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return TYPES.webp;
  if (buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-') return TYPES.pdf;
  return null;
}

function parseUpload(req) {
  return new Promise((resolve, reject) => {
    let upload = null;
    let uploadError = null;
    let sawFile = false;
    let parser;
    try {
      parser = Busboy({
        headers: req.headers,
        limits: { files: 1, fileSize: MAX_FILE_SIZE, fields: 5 }
      });
    } catch {
      reject(new Error('Invalid multipart request'));
      return;
    }

    parser.on('file', (fieldName, stream, info) => {
      if (fieldName !== 'file' || sawFile) {
        uploadError = new Error('Only one file field is allowed');
        stream.resume();
        return;
      }
      sawFile = true;
      const chunks = [];
      let size = 0;
      let truncated = false;
      stream.on('data', chunk => {
        size += chunk.length;
        chunks.push(chunk);
      });
      stream.on('limit', () => { truncated = true; });
      stream.on('end', () => {
        if (truncated || size > MAX_FILE_SIZE) {
          uploadError = new Error('File exceeds the 10 MB limit');
          return;
        }
        upload = {
          buffer: Buffer.concat(chunks),
          filename: info.filename || 'attachment',
          size
        };
      });
    });
    parser.on('filesLimit', () => { uploadError = new Error('Only one file can be uploaded at a time'); });
    parser.on('error', reject);
    parser.on('close', () => {
      if (uploadError) return reject(uploadError);
      if (!upload || !upload.size) return reject(new Error('Choose a non-empty file'));
      resolve(upload);
    });
    req.pipe(parser);
  });
}

function safeOriginalName(name) {
  return path.basename(String(name).replace(/\\/g, '/')).replace(/[\r\n\0]/g, '').slice(0, 255) || 'attachment';
}

async function taskExists(pool, taskId) {
  const result = await pool.query('SELECT id FROM tasks WHERE id = $1', [taskId]);
  return result.rows.length > 0;
}

async function handleAttachmentRequest(req, res, parts, pool, send) {
  if (parts[0] !== 'api' || parts[1] !== 'tasks' || !parts[2] || parts[3] !== 'attachments') return false;
  const taskId = parts[2];
  if (!/^\d+$/.test(taskId)) {
    send(res, 400, { error: 'Invalid task id' });
    return true;
  }
  if (!await taskExists(pool, taskId)) {
    send(res, 404, { error: 'Task not found' });
    return true;
  }

  if (req.method === 'GET' && parts.length === 4) {
    const result = await pool.query(
      'SELECT id, original_name, mime_type, size_bytes, created_at FROM task_attachments WHERE task_id = $1 ORDER BY created_at DESC, id DESC',
      [taskId]
    );
    send(res, 200, result.rows);
    return true;
  }

  if (req.method === 'POST' && parts.length === 4) {
    let upload;
    try {
      upload = await parseUpload(req);
    } catch (error) {
      const status = /10 MB/.test(error.message) ? 413 : 400;
      send(res, status, { error: error.message });
      return true;
    }
    const type = detectType(upload.buffer);
    if (!type) {
      send(res, 415, { error: 'Supported formats: PNG, JPG, WEBP and PDF' });
      return true;
    }

    const storageName = crypto.randomUUID() + '.' + type.ext;
    const filePath = path.join(UPLOAD_DIR, storageName);
    try {
      await fs.promises.writeFile(filePath, upload.buffer, { flag: 'wx', mode: 0o640 });
      const result = await pool.query(
        'INSERT INTO task_attachments (task_id, original_name, storage_name, mime_type, size_bytes) VALUES ($1, $2, $3, $4, $5) RETURNING id, original_name, mime_type, size_bytes, created_at',
        [taskId, safeOriginalName(upload.filename), storageName, type.mime, upload.size]
      );
      send(res, 201, result.rows[0]);
    } catch (error) {
      await fs.promises.unlink(filePath).catch(() => {});
      throw error;
    }
    return true;
  }

  if (parts.length === 6 && ['file', 'download'].includes(parts[5]) && req.method === 'GET') {
    const attachmentId = parts[4];
    if (!/^\d+$/.test(attachmentId)) {
      send(res, 400, { error: 'Invalid attachment id' });
      return true;
    }
    const result = await pool.query(
      'SELECT original_name, storage_name, mime_type FROM task_attachments WHERE id = $1 AND task_id = $2',
      [attachmentId, taskId]
    );
    if (!result.rows.length) {
      send(res, 404, { error: 'Attachment not found' });
      return true;
    }
    const attachment = result.rows[0];
    const filePath = path.join(UPLOAD_DIR, attachment.storage_name);
    if (!fs.existsSync(filePath)) {
      send(res, 404, { error: 'Attachment file is missing' });
      return true;
    }
    const disposition = parts[5] === 'file' ? 'inline' : 'attachment';
    const encodedName = encodeURIComponent(attachment.original_name).replace(/['()]/g, escape);
    res.writeHead(200, {
      'Content-Type': attachment.mime_type,
      'Content-Length': fs.statSync(filePath).size,
      'Content-Disposition': disposition + "; filename*=UTF-8''" + encodedName,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store'
    });
    fs.createReadStream(filePath).pipe(res);
    return true;
  }

  if (req.method === 'DELETE' && parts.length === 5) {
    const attachmentId = parts[4];
    if (!/^\d+$/.test(attachmentId)) {
      send(res, 400, { error: 'Invalid attachment id' });
      return true;
    }
    const result = await pool.query(
      'DELETE FROM task_attachments WHERE id = $1 AND task_id = $2 RETURNING storage_name',
      [attachmentId, taskId]
    );
    if (!result.rows.length) {
      send(res, 404, { error: 'Attachment not found' });
      return true;
    }
    await fs.promises.unlink(path.join(UPLOAD_DIR, result.rows[0].storage_name)).catch(() => {});
    send(res, 200, { message: 'Attachment deleted' });
    return true;
  }

  send(res, 405, { error: 'Method not allowed' });
  return true;
}

async function deleteTaskAttachments(pool, taskId) {
  const result = await pool.query('SELECT storage_name FROM task_attachments WHERE task_id = $1', [taskId]);
  await Promise.all(result.rows.map(row =>
    fs.promises.unlink(path.join(UPLOAD_DIR, row.storage_name)).catch(() => {})
  ));
}

module.exports = { handleAttachmentRequest, deleteTaskAttachments };
