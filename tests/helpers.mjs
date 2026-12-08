import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../migrations/0001_billing.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../migrations/0002_cloud_wardrobe.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../migrations/0003_private_photos.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../migrations/0004_tryon_identity.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../migrations/0005_admin.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../migrations/0006_payment_operations.sql', import.meta.url), 'utf8'));
  const db = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return { bind(...args) {
        return {
          async first() { return stmt.get(...args) || null; },
          async all() { return { results: stmt.all(...args) }; },
          async run() { const result = stmt.run(...args); return { meta: { changes: Number(result.changes) } }; }
        };
      } };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try { const out = []; for (const stmt of statements) out.push(await stmt.run()); sqlite.exec('COMMIT'); return out; }
      catch (e) { sqlite.exec('ROLLBACK'); throw e; }
    },
    sqlite
  };
  return db;
}
export function user(db, id = 'user-1', fields = {}) {
  db.sqlite.prepare(`INSERT INTO users(id,username,password_hash,salt,recovery_hash,created_at,free_used,credits,subscription_expires)
    VALUES(?,?,'hash','salt','recovery',0,?,?,?)`).run(id, id, fields.free_used || 0, fields.credits || 0, fields.subscription_expires || 0);
  return db.sqlite.prepare('SELECT * FROM users WHERE id=?').get(id);
}
export function order(db, userId = 'user-1', plan = 'single', id = 'WF' + crypto.randomUUID().replace(/-/g, '')) {
  const amounts = { single: [50, 0], month: [1000, 1], quarter: [2500, 3], year: [8888, 12] };
  db.sqlite.prepare('INSERT INTO orders(id,user_id,plan,amount_fen,months,created_at) VALUES(?,?,?,?,?,?)').run(id, userId, plan, ...amounts[plan], Math.floor(Date.now() / 1000));
  return db.sqlite.prepare('SELECT * FROM orders WHERE id=?').get(id);
}
export async function keys() {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1,0,1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const privateKey = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64');
  const publicKey = Buffer.from(await crypto.subtle.exportKey('spki', pair.publicKey)).toString('base64');
  return { ALIPAY_APP_ID: '202600001', ALIPAY_SELLER_ID: '208800001',
    ALIPAY_PRIVATE_KEY: `-----BEGIN PRIVATE KEY-----\n${privateKey}\n-----END PRIVATE KEY-----`,
    ALIPAY_PUBLIC_KEY: `-----BEGIN PUBLIC KEY-----\n${publicKey}\n-----END PUBLIC KEY-----` };
}
