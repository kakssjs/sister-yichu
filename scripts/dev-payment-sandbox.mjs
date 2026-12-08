// 独立的本机支付测试站；仅监听回环地址，不接生产数据库或真实图像服务。
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { onRequest } from '../functions/api/[[path]].js';
import { loadPaymentSandbox } from './payment-sandbox-config.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'http://localhost:8789', docs = path.join(root, 'docs');
mkdirSync(path.join(root, '.validation'), { recursive: true });
const sqlite = new DatabaseSync(path.join(root, '.validation/payment-sandbox.sqlite'));
sqlite.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY)');
for (const name of readdirSync(path.join(root, 'migrations')).filter(n => n.endsWith('.sql')).sort()) {
  if (sqlite.prepare('SELECT name FROM local_migrations WHERE name=?').get(name)) continue;
  sqlite.exec('BEGIN');
  try { sqlite.exec(readFileSync(path.join(root, 'migrations', name), 'utf8')); sqlite.prepare('INSERT INTO local_migrations(name) VALUES(?)').run(name); sqlite.exec('COMMIT'); }
  catch (error) { sqlite.exec('ROLLBACK'); throw error; }
}
const db = {
  prepare(sql) { const stmt = sqlite.prepare(sql); return { bind(...args) { return {
    async first() { return stmt.get(...args) || null; }, async all() { return { results: stmt.all(...args) }; },
    async run() { return { meta: { changes: Number(stmt.run(...args).changes) } }; }
  }; } }; },
  async batch(statements) { sqlite.exec('BEGIN'); try { const results = []; for (const item of statements) results.push(await item.run()); sqlite.exec('COMMIT'); return results; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } }
};
const env = { ...loadPaymentSandbox(), APP_ORIGIN: origin, DB: db,
  IMAGE_API_KEY: 'local-payment-sandbox-no-image-access', IMAGE_STORAGE: 'd1' };
const username = 'sandbox_' + crypto.randomUUID().replaceAll('-', '').slice(0, 12);
const signup = await onRequest({ env, request: new Request(origin + '/api/auth/register', { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: crypto.randomUUID() + crypto.randomUUID() }) }) });
if (!signup.ok) throw new Error('本机测试账号准备失败');
const cookie = signup.headers.get('set-cookie');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, origin);
    if (incoming.headers.host !== 'localhost:8789') { outgoing.writeHead(403).end(); return; }
    if (url.pathname === '/sandbox/start') {
      outgoing.writeHead(302, { 'Set-Cookie': cookie, Location: '/#ai-studio', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }).end(); return;
    }
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/generate' || url.pathname.startsWith('/api/admin/')) { outgoing.writeHead(403, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: '此测试站仅验证支付，不提供真实出图或管理员操作' })); return; }
      const chunks = []; let size = 0;
      for await (const chunk of incoming) { size += chunk.length; if (size > 65536) throw new Error('Request too large'); chunks.push(chunk); }
      const request = new Request(url, { method: incoming.method, headers: incoming.headers, ...(!['GET', 'HEAD'].includes(incoming.method) ? { body: Buffer.concat(chunks) } : {}) });
      const response = await onRequest({ env, request });
      outgoing.writeHead(response.status, Object.fromEntries(response.headers)); outgoing.end(Buffer.from(await response.arrayBuffer())); return;
    }
    const target = path.resolve(docs, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!target.startsWith(docs + path.sep)) { outgoing.writeHead(403).end(); return; }
    let bytes; try { bytes = readFileSync(target); } catch { outgoing.writeHead(404).end(); return; }
    outgoing.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); outgoing.end(bytes);
  } catch { outgoing.writeHead(500).end('Local payment sandbox error'); }
});
server.listen(8789, '127.0.0.1', () => console.log('支付宝沙箱测试站：http://localhost:8789/sandbox/start（独立本机账号与测试资金）'));
