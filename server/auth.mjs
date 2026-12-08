import { now, fail, first, run, statement, sha, random, passwordHash, equal, rate, ipKey, bodyJSON, json } from './common.mjs';
import {databasePhotos} from './photo-storage.mjs';
const COOKIE = '__Host-weave-cloud';
export function tokenFrom(request) {
  return request.headers.get('cookie')?.split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
}
export async function currentUser(request, env, required = true, allowDisabled = false) {
  const token = tokenFrom(request);
  const user = token ? await first(env.DB, `SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND (u.disabled=0 OR ?=1)`, await sha(token), now(), allowDisabled?1:0) : null;
  if (!user && required) fail(401, '请先登录账号');
  const expected = request.headers.get('x-weave-account');
  if (user && expected && user.username !== expected) fail(409, '云端账号已在其他页面切换，请刷新后重试');
  return user;
}
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
async function session(db, userId) {
  const token = random(), time = now();
  await db.batch([
    statement(db, 'DELETE FROM sessions WHERE expires_at<=?', time),
    statement(db, 'DELETE FROM rate_limits WHERE expires_at<=?', time),
    statement(db, 'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)', await sha(token), userId, time + 30 * 86400)
  ]);
  return { 'Set-Cookie': cookie(token, 30 * 86400) };
}
export function entitlement(user) {
  return { id: user.id, username: user.username, freeRemaining: 3 - user.free_used, credits: user.credits,
    subscriptionExpires: user.subscription_expires, member: user.subscription_expires > now(), admin: user.is_admin === 1,
    unlimited: user.is_admin === 1 || user.subscription_expires > now() };
}
export async function auth(request, env, action) {
  if (action === 'logout') {
    await run(env.DB, 'DELETE FROM sessions WHERE token_hash=?', await sha(tokenFrom(request)));
    return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
  }
  const data = await bodyJSON(request);
  const username = typeof data.username === 'string' ? data.username.trim().toLowerCase() : '';
  if (!/^[a-z0-9_]{3,32}$/.test(username)) fail(400, '云端账号需要 3–32 位英文字母、数字或下划线');
  if (typeof data.password !== 'string' || data.password.length < 10 || data.password.length > 128) fail(400, '密码需要 10–128 位');
  await rate(env.DB, await ipKey(request, 'auth:'), 12, 900);
  if (action === 'register') {
    await rate(env.DB, await ipKey(request, 'signup:'), 3, 86400);
    if (await first(env.DB, 'SELECT id FROM users WHERE username=?', username)) fail(409, '这个云端账号已存在');
    const salt = random(), id = crypto.randomUUID(), recovery = random();
    try {
      await run(env.DB, `INSERT INTO users(id,username,password_hash,salt,recovery_hash,created_at) VALUES(?,?,?,?,?,?)`,
        id, username, await passwordHash(data.password, salt), salt, await sha(recovery), now());
    } catch (e) { if (String(e.message).includes('UNIQUE')) fail(409, '这个云端账号已存在'); throw e; }
    return json({ user: entitlement(await first(env.DB, 'SELECT * FROM users WHERE id=?', id)), recoveryCode: recovery }, 201, await session(env.DB, id));
  }
  const user = await first(env.DB, 'SELECT * FROM users WHERE username=? AND disabled=0', username);
  if (action === 'recover') {
    if (!user || typeof data.recoveryCode !== 'string' || !equal(await sha(data.recoveryCode.trim()), user.recovery_hash)) fail(401, '账号或找回码不正确');
    const salt = random(), recovery = random();
    const updated = await env.DB.batch([
      statement(env.DB, 'UPDATE users SET password_hash=?,salt=?,recovery_hash=? WHERE id=? AND recovery_hash=?', await passwordHash(data.password, salt), salt, await sha(recovery), user.id, user.recovery_hash),
      statement(env.DB, 'DELETE FROM sessions WHERE user_id=? AND changes()=1', user.id)
    ]);
    if (!updated[0].meta.changes) fail(401, '找回码已使用，请使用最新找回码');
    return json({ user: entitlement(user), recoveryCode: recovery }, 200, await session(env.DB, user.id));
  }
  // 对不存在的账号也执行密码派生，减少时间差。
  const hash = await passwordHash(data.password, user?.salt || 'unknown-account-salt');
  if (!user || !equal(hash, user.password_hash)) fail(401, '账号或密码不正确');
  return json({ user: entitlement(user) }, 200, await session(env.DB, user.id));
}

// 衣橱和 AI 使用同一个账号；修改密码时撤销其他设备的旧会话。
export async function accountSecurity(request,env,user,action){
  const data=await bodyJSON(request);
  await rate(env.DB,'security:'+user.id,12,900);
  if(typeof data.password!=='string'||!equal(await passwordHash(data.password,user.salt),user.password_hash))fail(401,'当前密码不正确');
  if(action==='delete'){
    if(data.confirm!==user.username)fail(400,'请确认要注销的账号');
    // 先停用账号并使所有会话失效，再清除私密资料。交易账目保留账号内部编号。
    const changed=await env.DB.batch([
      statement(env.DB,'UPDATE users SET disabled=1 WHERE id=? AND password_hash=?',user.id,user.password_hash),
      statement(env.DB,"UPDATE generations SET status='failed' WHERE user_id=? AND status='pending' AND EXISTS(SELECT 1 FROM users WHERE id=? AND disabled=1)",user.id,user.id)
    ]);
    if(!changed[0].meta.changes)fail(409,'账号状态已变化，请重新登录');
    await databasePhotos(env.DB).deletePrefix('wardrobe/'+user.id+'/');
    await databasePhotos(env.DB).deletePrefix('results/'+user.id+'/');
    await databasePhotos(env.DB).deletePrefix('identity/'+user.id+'/');
    for(const [bucket,prefix] of [[env.WARDROBE,'wardrobe/'+user.id+'/'],[env.IMAGES,'results/'+user.id+'/']]){
      if(!bucket)continue;let cursor;
      do{const page=await bucket.list({prefix,cursor});await Promise.all(page.objects.map(x=>bucket.delete(x.key)));cursor=page.truncated?page.cursor:undefined;}while(cursor);
    }
    await env.DB.batch([
      statement(env.DB,'DELETE FROM wardrobe_records WHERE user_id=?',user.id),
      statement(env.DB,'DELETE FROM tryon_identities WHERE user_id=?',user.id),
      statement(env.DB,'DELETE FROM sessions WHERE user_id=?',user.id),
      statement(env.DB,"UPDATE generations SET status='failed',object_key=NULL WHERE user_id=? AND status='pending'",user.id),
      statement(env.DB,'UPDATE generations SET object_key=NULL WHERE user_id=?',user.id),
      statement(env.DB,"UPDATE users SET username=?,password_hash='',salt='',recovery_hash='' WHERE id=?",'deleted_'+user.id,user.id)
    ]);
    return json({ok:true},200,{'Set-Cookie':cookie('',0)});
  }
  if(action==='password'){
    if(typeof data.next!=='string'||data.next.length<10||data.next.length>128)fail(400,'新密码需要 10–128 位');
    const salt=random(),hash=await passwordHash(data.next,salt);
    const result=await env.DB.batch([
      statement(env.DB,'UPDATE users SET password_hash=?,salt=? WHERE id=? AND password_hash=? AND disabled=0',hash,salt,user.id,user.password_hash),
      statement(env.DB,'DELETE FROM sessions WHERE user_id=? AND changes()=1',user.id)
    ]);
    if(!result[0].meta.changes)fail(409,'密码已变化，请重新登录');
    return json({ok:true},200,await session(env.DB,user.id));
  }
  const recovery=random();
  const result=await run(env.DB,'UPDATE users SET recovery_hash=? WHERE id=? AND password_hash=? AND disabled=0',await sha(recovery),user.id,user.password_hash);
  if(!result.meta.changes)fail(409,'账号状态已变化，请重新登录');
  return json({recoveryCode:recovery});
}
