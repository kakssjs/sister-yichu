import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPaymentSandbox, sandboxConfigPath } from './payment-sandbox-config.mjs';
import { paymentSdk, paymentForm, sign, canonical, verifyText, queryOrder } from '../server/alipay.mjs';
const source = JSON.parse(readFileSync(sandboxConfigPath, 'utf8')), env = loadPaymentSandbox(), app = source.appIds[0];
assert.equal(env.ALIPAY_APP_ID, app.appId); assert.equal(env.ALIPAY_PRIVATE_KEY, app.appPrivateKey);
assert.equal(env.ALIPAY_PUBLIC_KEY, app.alipayPublicKey); assert.equal(env.ALIPAY_SELLER_ID, source.sandboxAccounts.partner.userId);
assert.equal(env.ALIPAY_SANDBOX, 'true'); assert.equal(paymentSdk(env).config.keyType, 'PKCS8');
const fields = { app_id: env.ALIPAY_APP_ID, method: 'alipay.trade.query', subject: '穿搭魔镜+沙箱' };
assert.equal(await verifyText(canonical(fields), await sign(fields, env.ALIPAY_PRIVATE_KEY), app.appPublicKey), true);
const html = paymentForm(env, { id: 'WF' + crypto.randomUUID().replaceAll('-', ''), plan: 'year', amount_fen: 8888 }, 'http://localhost:8789');
assert.ok(html.includes('openapi-sandbox.dl.alipaydev.com')); assert.ok(html.includes('alipay.trade.page.pay'));
assert.ok(!html.includes('notify_url')); assert.ok(!html.includes(env.ALIPAY_PRIVATE_KEY));
console.log(JSON.stringify({ sandboxConfigMapping: 'passed', sdkInitialization: 'passed', keyPair: 'passed', privateKeyInPaymentForm: false, productionGatewayUsed: false }));
if (process.argv.includes('--gateway')) {
  const result = await queryOrder(env, 'WF' + crypto.randomUUID().replaceAll('-', ''), async (url, options) => {
    const response = await fetch(url, options);
    const destination = response.headers.get('location');
    console.log(JSON.stringify({ gatewayHttpStatus: response.status, responseType: response.headers.get('content-type'), redirectHost: destination ? new URL(destination, url).hostname : null }));
    return response;
  });
  assert.equal(result, null); console.log(JSON.stringify({ signedSandboxQuery: 'passed', trade: 'not_created', realMoneyUsed: false }));
}
