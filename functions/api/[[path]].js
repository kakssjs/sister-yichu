import { PLANS, fail, first, statement, json, mutationOrigin } from '../../server/common.mjs';
import { auth, currentUser, entitlement } from '../../server/auth.mjs';
import { configured, createOrder, getOrder, notify } from '../../server/alipay.mjs';
import { generate, image, expirePending, publicGeneration } from '../../server/images.mjs';

export async function onRequest({ request, env }) {
  const path = new URL(request.url).pathname.replace(/\/$/, ''), method = request.method;
  try {
    if (path === '/api/status' && method === 'GET') return json({
      accountsReady: !!env.DB, paymentsReady: !!env.DB && !!env.IMAGES && configured(env) && !!env.IMAGE_API_KEY,
      imagesReady: !!env.DB && !!env.IMAGES && !!env.IMAGE_API_KEY, sandbox: env.ALIPAY_SANDBOX === 'true', plans: PLANS
    });
    if (!env.DB) fail(503, '云端 AI 服务尚未开通，请稍后再试');
    if (path === '/api/alipay/notify' && method === 'POST') return await notify(request, env);
    if (method !== 'GET') mutationOrigin(request, env);
    const action = path.match(/^\/api\/auth\/(register|login|logout|recover)$/)?.[1];
    if (action && method === 'POST') return await auth(request, env, action);
    if (path === '/api/me' && method === 'GET') {
      let user = await currentUser(request, env, false);
      if (!user) return json({ user: null, orders: [], generations: [] });
      await expirePending(env.DB, user.id);
      user = await first(env.DB, 'SELECT * FROM users WHERE id=?', user.id);
      const orders = await statement(env.DB, 'SELECT id,plan,amount_fen AS amountFen,status,created_at AS createdAt FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 15', user.id).all();
      const generations = await statement(env.DB, 'SELECT * FROM generations WHERE user_id=? ORDER BY created_at DESC LIMIT 12', user.id).all();
      return json({ user: entitlement(user), orders: orders.results, generations: generations.results.map(publicGeneration) });
    }
    if (path === '/api/orders' && method === 'POST') return await createOrder(request, env, await currentUser(request, env));
    const orderId = path.match(/^\/api\/orders\/(WF[a-f0-9]{32})$/)?.[1];
    if (orderId && method === 'GET') return await getOrder(request, env, await currentUser(request, env), orderId);
    if (path === '/api/generate' && method === 'POST') return await generate(request, env, await currentUser(request, env));
    const imageId = path.match(/^\/api\/images\/([a-f0-9-]{36})$/)?.[1];
    if (imageId && method === 'GET') return await image(env, await currentUser(request, env), imageId);
    fail(404, '未找到这个接口');
  } catch (error) { return json({ error: error.status ? error.message : '服务暂时不可用，请稍后重试' }, error.status || 500); }
}
