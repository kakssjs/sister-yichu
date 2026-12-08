import { readFileSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export const sandboxConfigPath = fileURLToPath(new URL('../.alipay-sandbox.json', import.meta.url));
export function loadPaymentSandbox() {
  const stat = lstatSync(sandboxConfigPath);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('沙箱配置必须是项目根目录的普通文件');
  const data = JSON.parse(readFileSync(sandboxConfigPath, 'utf8'));
  const app = data.appIds?.[0], seller = data.sandboxAccounts?.partner;
  if (![app?.appId, app?.appPrivateKey, app?.alipayPublicKey, seller?.userId].every(v => typeof v === 'string' && v.trim())) throw new Error('沙箱配置缺失，先通过支付宝官方技能创建并校验配置');
  // 此项目既有 RSA2 适配使用 PKCS#8，原样读取官方提供的同套字段。
  return { ALIPAY_APP_ID: app.appId, ALIPAY_PRIVATE_KEY: app.appPrivateKey,
    ALIPAY_PUBLIC_KEY: app.alipayPublicKey, ALIPAY_SELLER_ID: seller.userId,
    ALIPAY_KEY_TYPE: 'PKCS8', ALIPAY_SANDBOX: 'true', ALIPAY_NOTIFY_URL: '' };
}
