import { fail, limitedBody } from './common.mjs';
import { Buffer } from 'node:buffer';

const ENDPOINT = '/api/v1/services/aigc/multimodal-generation/generation';
const BAILIAN_MODELS = new Set(['qwen-image-2.1-turbo', 'qwen-image-2.1-pro']);
export function providerEndpoint(env) {
  let url;
  if (env.IMAGE_PROVIDER === 'bailian') {
    const workspace = env.BAILIAN_WORKSPACE_ID || '';
    if (workspace && !/^[A-Za-z0-9_-]{1,80}$/.test(workspace)) fail(503, 'AI 服务配置有误');
    if (!BAILIAN_MODELS.has(env.IMAGE_MODEL || 'qwen-image-2.1-turbo')) fail(503, 'AI 服务配置有误');
    url = new URL('https://' + (workspace ? workspace + '.cn-beijing.maas.aliyuncs.com' : 'dashscope.aliyuncs.com') + ENDPOINT);
  } else {
    if (env.IMAGE_PROVIDER && env.IMAGE_PROVIDER !== 'openai') fail(503, 'AI 服务配置有误');
    try { url = new URL(env.IMAGE_API_URL || 'https://api.openai.com/v1/images/edits'); }
    catch { fail(503, 'AI 服务配置有误'); }
  }
  if (url.protocol !== 'https:' || url.username || url.password) fail(503, 'AI 服务配置有误');
  return url.href;
}
export function base64(bytes) {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
}
async function dataUrl(blob) { return 'data:' + blob.type + ';base64,' + base64(new Uint8Array(await blob.arrayBuffer())); }
function providerFailure(code, status) {
  // Only our own fixed messages may cross the API boundary, never upstream text.
  const messages = {
    'AllocationQuota.FreeTierOnly': 'AI 服务免费额度已用完或已过期，次数已退回',
    'DataInspectionFailed': '照片或描述未通过 AI 服务审核，请更换后重试，次数已退回',
    'InvalidApiKey': 'AI 服务密钥需要检查，次数已退回',
    'Arrearage': 'AI 服务额度不足，次数已退回',
    'Throttling': 'AI 服务繁忙，请稍后再试，次数已退回'
  };
  const error = new Error('Image provider failed');
  error.publicMessage = messages[code];
  const known = new Set([...Object.keys(messages), 'InvalidParameter', 'InvalidParameterValue', 'AccessDenied', 'AccessDenied.Unpurchased', 'access_denied', 'invalid_api_key', 'ModelNotFound', 'ServiceUnavailable', 'InternalError', 'response_not_json', 'response_not_image', 'response_invalid_base64']);
  error.safeCode = known.has(code) ? code : 'unknown';
  error.safeStatus = status || null;
  throw error;
}
export async function editImage(env, { person, garments, prompt, identityFace, identitySeed }, fetcher = fetch) {
  const endpoint = providerEndpoint(env), headers = { Authorization: 'Bearer ' + env.IMAGE_API_KEY };
  let body;
  if (env.IMAGE_PROVIDER === 'bailian') {
    headers['Content-Type'] = 'application/json';
    const content = [];
    for (const blob of [person, ...(identityFace ? [identityFace] : []), ...garments]) content.push({ image: await dataUrl(blob) });
    content.push({ text: prompt });
    body = JSON.stringify({
      model: env.IMAGE_MODEL || 'qwen-image-2.1-turbo',
      input: { messages: [{ role: 'user', content }] },
      parameters: { n: 1, size: '1024*1536', response_format: 'b64_json', prompt_extend: identitySeed === undefined, watermark: false,
        ...(identitySeed === undefined ? {} : { seed: identitySeed }) }
    });
  } else {
    body = new FormData();
    body.set('model', env.IMAGE_MODEL || 'gpt-image-2'); body.set('n', '1'); body.set('size', '1024x1536'); body.set('prompt', prompt);
    body.append('image[]', person, 'person.' + person.type.split('/')[1]);
    if (identityFace) body.append('image[]', identityFace, 'identity-face.' + identityFace.type.split('/')[1]);
    garments.forEach((blob, i) => body.append('image[]', blob, 'garment-' + i + '.' + blob.type.split('/')[1]));
  }
  // Manual mode is supported by earlier Workers runtimes and never forwards the key.
  const response = await fetcher(endpoint, { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(180000) });
  if (response.status >= 300 && response.status < 400) providerFailure('unexpected_redirect', response.status);
  let data;
  try { data = JSON.parse(new TextDecoder().decode(await limitedBody(response, response.ok ? 30 * 1024 * 1024 : 65536))); }
  catch { providerFailure('response_not_json', response.status); }
  if (!response.ok || data.code) providerFailure(data.code, response.status);
  let encoded;
  if (env.IMAGE_PROVIDER === 'bailian') {
    const result = data.output?.choices?.[0]?.message?.content?.find(entry => typeof entry.image === 'string')?.image;
    // Base64 avoids publishing the result or following an untrusted provider URL.
    if (typeof result !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(result)) providerFailure('response_not_image', response.status);
    encoded = result.slice(result.indexOf(',') + 1);
  } else encoded = data.data?.[0]?.b64_json;
  if (typeof encoded !== 'string' || !encoded.length || encoded.length > 28 * 1024 * 1024) providerFailure();
  try {
    const bytes = Buffer.from(encoded, 'base64');
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  catch { providerFailure(); }
}
