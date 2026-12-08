import { first, run, now, sha, fail, json } from './common.mjs';
import { databasePhotos } from './photo-storage.mjs';
import { savedTryonReference } from './tryon-profile.mjs';

export const identityHash = reference => sha(JSON.stringify({ face: reference.faceKey || null, profile: reference.profile }));
export async function identityState(env, userId, reference) {
  const sourceHash = await identityHash(reference);
  const row = await first(env.DB, 'SELECT * FROM tryon_identities WHERE user_id=?', userId);
  const matching = row?.source_hash === sourceHash;
  const ready = !!(matching && row.object_key?.startsWith('identity/' + userId + '/'));
  return { sourceHash, row, public: { ready, stale: !!row && !matching, version: row?.version || 0,
    imageUrl: ready ? '/api/tryon/identity/image?v=' + row.version + '&account=' + encodeURIComponent(userId) : null } };
}
export async function identitySlot(env, userId, reference) {
  const hash = await identityHash(reference), old = await first(env.DB, 'SELECT * FROM tryon_identities WHERE user_id=?', userId);
  const seed = parseInt(hash.slice(0, 8), 16) & 0x7fffffff;
  await run(env.DB, `INSERT INTO tryon_identities(user_id,source_hash,seed,created_at,updated_at)
    SELECT ?,?,?,?,? FROM users WHERE id=? AND disabled=0
    ON CONFLICT(user_id) DO UPDATE SET source_hash=excluded.source_hash,object_key=NULL,seed=excluded.seed,
      version=tryon_identities.version+1,updated_at=excluded.updated_at
    WHERE tryon_identities.source_hash<>excluded.source_hash`, userId, hash, seed, now(), now(), userId);
  const row = await first(env.DB, 'SELECT * FROM tryon_identities WHERE user_id=?', userId);
  if (!row || row.source_hash !== hash) fail(409, '人物参考已变化，请刷新后重试');
  if (old?.object_key && old.object_key !== row.object_key) await databasePhotos(env.DB).delete(old.object_key);
  return row;
}
export async function resetIdentity(env, user) {
  if (await first(env.DB, "SELECT id FROM generations WHERE user_id=? AND status='pending'", user.id)) fail(409, '图片正在生成，请完成后再更新人物参考');
  const row = await first(env.DB, 'SELECT * FROM tryon_identities WHERE user_id=?', user.id);
  if (!row) return json({ ok: true });
  const result = await run(env.DB, `UPDATE tryon_identities SET object_key=NULL,version=version+1,seed=(seed+1)%2147483648,updated_at=?
    WHERE user_id=? AND version=? AND NOT EXISTS(SELECT 1 FROM generations WHERE user_id=? AND status='pending')`, now(), user.id, row.version, user.id);
  if (!result.meta.changes) fail(409, '人物参考正在使用，请稍后重试');
  if (row.object_key) await databasePhotos(env.DB).delete(row.object_key);
  return json({ ok: true });
}
export async function invalidateChangedIdentity(env, userId) {
  const reference = await savedTryonReference(env, userId), hash = await identityHash(reference);
  const row = await first(env.DB, 'SELECT * FROM tryon_identities WHERE user_id=?', userId);
  if (!row || row.source_hash === hash) return;
  const result = await run(env.DB, 'UPDATE tryon_identities SET source_hash=?,object_key=NULL,seed=?,version=version+1,updated_at=? WHERE user_id=? AND version=?', hash, parseInt(hash.slice(0,8),16)&0x7fffffff, now(), userId, row.version);
  if (result.meta.changes && row.object_key?.startsWith('identity/' + userId + '/')) await databasePhotos(env.DB).delete(row.object_key);
}
export async function identityImage(request, env, user) {
  const expected = new URL(request.url).searchParams.get('account');
  if (expected && expected !== user.id) fail(409, '账号已切换，请刷新后重试');
  const state = await identityState(env, user.id, await savedTryonReference(env, user.id));
  if (!state.public.ready) fail(404, '固定人物参考不存在或档案已更新');
  const object = await databasePhotos(env.DB).get(state.row.object_key);
  if (!object) fail(404, '固定人物参考已不存在，请更新人物参考');
  return new Response(object.body, { headers: { 'Content-Type': object.httpMetadata?.contentType || 'image/png', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}
