import { PLANS, fail, first, statement, json, mutationOrigin } from '../../server/common.mjs';
import { auth, currentUser, entitlement, accountSecurity } from '../../server/auth.mjs';
import { configured, createOrder, getOrder, notify, resumePayment, checkoutOrder, closeOrder, refundOrder, queryRefund } from '../../server/alipay.mjs';
import { generate, image, expirePending, publicGeneration } from '../../server/images.mjs';
import {listWardrobe,getWardrobe,putWardrobe,deleteWardrobe,wardrobePhoto} from '../../server/wardrobe.mjs';
import {wardrobeStorage,imageStorageReady} from '../../server/photo-storage.mjs';
import { savedTryonReference } from '../../server/tryon-profile.mjs';
import { identityState, identityImage, resetIdentity } from '../../server/tryon-identity.mjs';

export async function onRequest({ request, env }) {
  const path = new URL(request.url).pathname.replace(/\/$/, ''), method = request.method;
  try {
    if (path === '/api/status' && method === 'GET') return json({
      accountsReady: !!env.DB, paymentsReady: !!env.DB && imageStorageReady(env) && configured(env) && !!env.IMAGE_API_KEY,
      wardrobeReady: !!env.DB && (!!env.WARDROBE || env.WARDROBE_STORAGE === 'd1') && env.WARDROBE_ENABLED === 'true',
      wardrobeStorage: env.WARDROBE ? 'r2' : env.WARDROBE_STORAGE === 'd1' ? 'd1' : null,
      imageProvider: env.IMAGE_PROVIDER === 'bailian' ? 'bailian' : 'openai',
      imagesReady: !!env.DB && imageStorageReady(env) && !!env.IMAGE_API_KEY, sandbox: env.ALIPAY_SANDBOX === 'true', plans: PLANS
    });
    if (!env.DB) fail(503, '云端账号服务尚未开通，请稍后再试');
    if (path === '/api/alipay/notify' && method === 'POST') return await notify(request, env);
    if (method !== 'GET') mutationOrigin(request, env);
    const action = path.match(/^\/api\/auth\/(register|login|logout|recover)$/)?.[1];
    if (action && method === 'POST') return await auth(request, env, action);
    const security=path.match(/^\/api\/account\/(password|recovery|delete)$/)?.[1];
    if(path==='/api/tryon/identity/image'&&method==='GET')return await identityImage(request,env,await currentUser(request,env));
    if(path==='/api/tryon/identity/reset'&&method==='POST')return await resetIdentity(env,await currentUser(request,env));
    if(security&&method==='POST')return await accountSecurity(request,env,await currentUser(request,env,true,security==='delete'),security);
    const wardrobe=path.match(/^\/api\/wardrobe\/(items|looks|profile)(?:\/([A-Za-z0-9_-]{1,80}))?(?:\/photo\/(image|original|face))?$/);
    if(wardrobe){
      if((!env.WARDROBE&&env.WARDROBE_STORAGE!=='d1')||env.WARDROBE_ENABLED!=='true')fail(503,'衣橱云同步尚未开通，请稍后再试');
      env={...env,WARDROBE:wardrobeStorage(env)};
      const user=await currentUser(request,env),[,kind,id,field]=wardrobe;
      if(field&&id&&method==='GET'){
        const expected=new URL(request.url).searchParams.get('account');
        if(expected&&expected!==user.id)fail(409,'账号已切换，请刷新后重试');
        return await wardrobePhoto(env,user,kind,id,field);
      }
      if(!id&&method==='GET')return await listWardrobe(env,user,kind);
      if(id&&method==='GET')return await getWardrobe(env,user,kind,id);
      if(id&&!field&&method==='PUT')return await putWardrobe(request,env,user,kind,id);
      if(id&&!field&&method==='DELETE')return await deleteWardrobe(request,env,user,kind,id);
      fail(405,'不支持这个操作');
    }
    if (path === '/api/me' && method === 'GET') {
      let user = await currentUser(request, env, false);
      if (!user) return json({ user: null, orders: [], generations: [] });
      await expirePending(env.DB, user.id);
      user = await first(env.DB, 'SELECT * FROM users WHERE id=?', user.id);
      const orders = await statement(env.DB, 'SELECT id,plan,amount_fen AS amountFen,status,created_at AS createdAt,refunded_at AS refundedAt FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 15', user.id).all();
      const generations = await statement(env.DB, 'SELECT * FROM generations WHERE user_id=? ORDER BY created_at DESC LIMIT 12', user.id).all();
      const reference = await savedTryonReference(env, user.id);
      return json({ user: entitlement(user), orders: orders.results, generations: generations.results.map(publicGeneration), tryonProfile: reference.profile, tryonFaceAvailable: !!reference.faceKey, tryonFaceRevision: reference.revision, tryonIdentity: (await identityState(env, user.id, reference)).public });
    }
    if (path === '/api/orders' && method === 'POST') return await createOrder(request, env, await currentUser(request, env));
    const paymentId = path.match(/^\/api\/orders\/(WF[a-f0-9]{32})\/pay$/)?.[1];
    if (paymentId && method === 'POST') return await resumePayment(request, env, await currentUser(request, env), paymentId);
    const checkoutId = path.match(/^\/api\/orders\/(WF[a-f0-9]{32})\/checkout$/)?.[1];
    if (checkoutId && method === 'GET') return await checkoutOrder(request, env, await currentUser(request, env), checkoutId);
    const closeId = path.match(/^\/api\/orders\/(WF[a-f0-9]{32})\/close$/)?.[1];
    if (closeId && method === 'POST') return await closeOrder(env, await currentUser(request, env), closeId);
    const refundId = path.match(/^\/api\/admin\/orders\/(WF[a-f0-9]{32})\/refund$/)?.[1];
    if (refundId && method === 'POST') return await refundOrder(request, env, await currentUser(request, env), refundId);
    if (refundId && method === 'GET') return await queryRefund(env, await currentUser(request, env), refundId);
    const orderId = path.match(/^\/api\/orders\/(WF[a-f0-9]{32})$/)?.[1];
    if (orderId && method === 'GET') return await getOrder(request, env, await currentUser(request, env), orderId);
    if (path === '/api/generate' && method === 'POST') return await generate(request, env, await currentUser(request, env));
    const imageId = path.match(/^\/api\/images\/([a-f0-9-]{36})$/)?.[1];
    if (imageId && method === 'GET') return await image(env, await currentUser(request, env), imageId);
    fail(404, '未找到这个接口');
  } catch (error) { return json({ error: error.status ? error.message : '服务暂时不可用，请稍后重试' }, error.status || 500); }
}
