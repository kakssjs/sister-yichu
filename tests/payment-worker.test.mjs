import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign, createVerify } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical } from '../server/alipay.mjs';

test('Cloudflare signs checkout/query and verifies Alipay responses for supported key file formats', { timeout: 120000 }, async () => {
  const require = createRequire(realpathSync(new URL('../node_modules/wrangler/package.json', import.meta.url)));
  const { Miniflare, Log, LogLevel } = require('miniflare');
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicKey = pair.publicKey.export({ type: 'spki', format: 'pem' });
  const signText = value => createSign('RSA-SHA256').update(value).sign(pair.privateKey, 'base64');
  const part = JSON.stringify({ code: '40004', sub_code: 'ACQ.TRADE_NOT_EXIST' });
  const notification = { app_id: 'test-app', seller_id: 'test-seller', out_trade_no: 'WFcrypto', total_amount: '10.00', trade_status: 'TRADE_SUCCESS' };
  notification.sign = signText(canonical(notification));
  notification.sign_type = 'RSA2';
  const fixtures = {};
  for (const type of ['PKCS8', 'PKCS1']) {
    const pem = pair.privateKey.export({ type: type.toLowerCase(), format: 'pem' });
    const cases = {
      pem, trimmed: pem.trim(), crlf: '\uFEFF' + pem.replaceAll('\n', '\r\n') + '\r\n',
      escaped: pem.replaceAll('\n', '\\n'),
      base64: pair.privateKey.export({ type: type.toLowerCase(), format: 'der' }).toString('base64')
    };
    for (const [format, privateKey] of Object.entries(cases)) {
      fixtures[type + '-' + format] = { settings: {
        ALIPAY_APP_ID: 'test-app', ALIPAY_SELLER_ID: 'test-seller', ALIPAY_KEY_TYPE: type,
        ALIPAY_PRIVATE_KEY: privateKey, ALIPAY_PUBLIC_KEY: publicKey.replaceAll('\n', '\r\n')
      }, notification, queryResponse: JSON.stringify({ alipay_trade_query_response: JSON.parse(part), sign: signText(part) }) };
    }
  }
  const directory = mkdtempSync(join(tmpdir(), 'weave-payment-test-'));
  let mf;
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url)),
      'pages', 'functions', 'build', fileURLToPath(new URL('./fixtures/payment-worker/', import.meta.url)),
      '--outdir', directory, '--compatibility-date', '2026-12-01', '--compatibility-flags', 'nodejs_compat'
    ], { cwd: new URL('../', import.meta.url), stdio: 'pipe' });
    mf = new Miniflare({ log: new Log(LogLevel.NONE), workers: [{ config: {
      name: 'payment-test', compatibilityDate: '2026-12-01', compatibilityFlags: ['nodejs_compat'],
      manifest: { mainModule: 'index.js', modulesRoot: directory,
        modules: { 'index.js': { type: 'esm', contents: readFileSync(join(directory, 'index.js'), 'utf8') } } },
      env: { TEST_FIXTURES: { type: 'text', value: JSON.stringify(fixtures) } }
    } }] });
    for (const name of Object.keys(fixtures)) {
      const response = await mf.dispatchFetch('https://example.test/?case=' + name);
      const result = await response.json();
      assert.equal(response.status, 200, name + ': ' + (result.error || ''));
      assert.equal(result.query, null, name + ' signed query response');
      assert.equal(result.notifyValid, true, name + ' notification verification');
      const decode = value => value.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
      const fields = Object.fromEntries([...result.html.matchAll(/name="([^"]+)" value="([^"]*)"/g)].map(m => [m[1], decode(m[2])]));
      for (const [key, value] of new URL(decode(result.html.match(/action="([^"]+)"/)[1])).searchParams) fields[key] = value;
      assert.equal(createVerify('RSA-SHA256').update(canonical(fields)).verify(pair.publicKey, fields.sign, 'base64'), true, name + ' checkout signature');
      assert.equal(JSON.parse(fields.biz_content).total_amount, '10.00');
      assert.equal(result.html.includes('PRIVATE KEY'), false);
    }
  } finally {
    await mf?.dispose();
    assert.equal(resolve(directory).startsWith(resolve(tmpdir()) + '\\weave-payment-test-') || resolve(directory).startsWith(resolve(tmpdir()) + '/weave-payment-test-'), true);
    rmSync(directory, { recursive: true, force: true });
  }
});
