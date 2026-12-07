import { first, fail } from './common.mjs';

const choices = {
  gender: ['女', '男'],
  shape: ['偏瘦', '匀称', '梨形', '苹果形', '肩宽', '丰满'],
  skin: ['冷白皮', '暖白皮', '自然黄皮', '小麦色', '深肤色'],
  hair: ['自然黑', '深棕', '浅棕 / 亚麻', '染浅色']
};
export function normalizeTryonProfile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result = {};
  for (const [key, min, max] of [['height', 120, 220], ['weight', 30, 180]]) {
    const value = raw[key];
    if ((typeof value === 'number' || typeof value === 'string') && value !== '' && Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max) result[key] = Number(value);
  }
  for (const [key, values] of Object.entries(choices)) if (values.includes(raw[key])) result[key] = raw[key];
  return result;
}
export async function savedTryonReference(env, userId) {
  const empty = { profile: {}, faceKey: null, revision: 0 };
  if (env.WARDROBE_ENABLED !== 'true') return empty;
  const row = await first(env.DB, "SELECT value,revision FROM wardrobe_records WHERE user_id=? AND kind='profile' AND id='me' AND deleted=0", userId);
  if (!row) return empty;
  let value;
  try { value = JSON.parse(row.value); }
  catch { fail(503, '个人档案读取失败，请刷新后重试，或暂时关闭档案参考'); }
  const key = value?._blobs?.face;
  const faceKey = typeof key === 'string' && key.startsWith('wardrobe/' + userId + '/') && key.endsWith('/face') ? key : null;
  return { profile: normalizeTryonProfile(value?.profile), faceKey, revision: row.revision };
}
export async function savedTryonProfile(env, userId) { return (await savedTryonReference(env, userId)).profile; }
export function tryonProfilePrompt(profile) {
  if (!Object.keys(profile).length) return '';
  const fields = [];
  if (profile.height) fields.push('身高 ' + profile.height + ' cm');
  if (profile.weight) fields.push('体重 ' + profile.weight + ' kg');
  for (const [key, label] of [['gender', '性别'], ['shape', '身型'], ['skin', '肤色'], ['hair', '发色']]) if (profile[key]) fields.push(label + '：' + profile[key]);
  return '本人已保存的个人档案参考：' + fields.join('；') + '。结合本人照片和这些自填信息呈现自然的身高体重观感与身型比例，包括肩部、腰腹、臀腿轮廓；照片中穿着宽松衣服而看不清轮廓时，可参考已填写的身型。不得套用服装模特的瘦高比例，不自动瘦身、收腰、拉长双腿或改变五官。脸部身份始终以本人照片为准；肤色、发色等与照片明显冲突时保留本人照片特征。没有填写的项目以照片为参考，不凭空编造胸围、腰围、臀围、腿长或健康结论。这些数值只是外观参考，不是精确人体测量，不能据此保证衣物尺码或合身度。';
}
