export class HttpError extends Error {
  constructor(status, message, code = undefined) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

export async function readJsonBody(req, maxBytes = 1024 * 1024) {
  // Support serverless runtimes (Vercel) that may pre-parse req.body
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      if (Array.isArray(req.body)) throw new HttpError(400, 'Expected a JSON object.');
      return req.body;
    }
    if (typeof req.body === 'string') {
      if (!req.body.trim()) return {};
      try {
        const parsed = JSON.parse(req.body);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new HttpError(400, 'Expected a JSON object.');
        }
        return parsed;
      } catch (err) {
        if (err instanceof HttpError) throw err;
        throw new HttpError(400, 'Invalid JSON body.');
      }
    }
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new HttpError(413, 'Request payload too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (total === 0) return resolve({});
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        const parsed = JSON.parse(text);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(new HttpError(400, 'Expected a JSON object.'));
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'Invalid JSON body.'));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

const VALID_CATEGORIES = new Set(['health', 'work', 'learning', 'mind', 'finance', 'personal']);
const VALID_PRIORITIES = new Set(['high', 'medium', 'low']);
const VALID_TYPES = new Set(['habit', 'todo']);
const VALID_MOODS = new Set(['', 'great', 'good', 'okay', 'tough']);

export { VALID_CATEGORIES, VALID_PRIORITIES, VALID_TYPES, VALID_MOODS };
