import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('checkout and query sign Beijing timestamps in UTC and China hosts, across midnight', () => {
  const source = `
    import { generateKeyPairSync, createVerify } from 'node:crypto';
    import { paymentForm, queryOrder, canonical } from './server/alipay.mjs';
    const RealDate = Date;
    globalThis.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : ['2026-12-08T20:05:06Z'])); }
      static now() { return RealDate.parse('2026-12-08T20:05:06Z'); }
    };
    // Synthetic test keys, never production or sandbox credentials.
    const pair = generateKeyPairSync('rsa', { modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' } });
    const env = { ALIPAY_APP_ID: 'test-app', ALIPAY_SELLER_ID: 'test-seller',
      ALIPAY_PRIVATE_KEY: pair.privateKey, ALIPAY_PUBLIC_KEY: pair.publicKey };
    const html = paymentForm(env, { id: 'WFtimezone', plan: 'single', amount_fen: 50 }, 'https://example.test');
    const decode = s => s.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
    const fields = Object.fromEntries([...html.matchAll(/name="([^"]+)" value="([^"]*)"/g)].map(m => [m[1], decode(m[2])]));
    for (const [k, v] of new URL(decode(html.match(/action="([^"]+)"/)[1])).searchParams) fields[k] = v;
    const valid = p => createVerify('RSA-SHA256').update(canonical(p)).verify(pair.publicKey, p.sign, 'base64');
    let query;
    const stop = new Error('captured');
    try { await queryOrder(env, 'WFtimezone', async (_url, init) => { query = Object.fromEntries(init.body); throw stop; }); }
    catch (error) { if (error !== stop) throw error; }
    console.log(JSON.stringify({ checkout: fields.timestamp, query: query.timestamp,
      checkoutSigned: valid(fields), querySigned: valid(query) }));
  `;
  for (const tz of ['UTC', 'Asia/Shanghai']) {
    const output = execFileSync(process.execPath, ['--input-type=module', '--eval', source], {
      cwd: new URL('../', import.meta.url), env: { ...process.env, TZ: tz }, encoding: 'utf8'
    });
    assert.deepEqual(JSON.parse(output), {
      checkout: '2026-12-09 04:05:06', query: '2026-12-09 04:05:06', checkoutSigned: true, querySigned: true
    }, tz);
  }
});
