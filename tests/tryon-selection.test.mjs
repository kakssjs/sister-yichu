import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { setImmediate } from 'node:timers/promises';

class Element {
  constructor() { this.events = {}; this.files = []; this.children = []; this.value = ''; this.dataset = {}; this.classList = { toggle() {} }; }
  addEventListener(name, fn) { this.events[name] = fn; }
  querySelectorAll() { return []; }
  appendChild(child) { this.children.push(child); }
  replaceChildren() { this.children = []; }
  removeAttribute() {}
  set value(value) { this._value = value; if (value === '') this.files = []; }
  get value() { return this._value; }
}
async function page(items, { missing, gate, account = 'owner', consent = true, valid = true, credits = 3 } = {}) {
  const nodes = new Map(), requests = [], events = {};
  const get = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
  get('cloudAuth').elements = { username: new Element(), password: new Element() };
  get('tryonForm').elements = Object.fromEntries(['person', 'personSource', 'view', 'useProfile', 'consent', 'garments', 'outfit'].map(k => [k, new Element()]));
  const fields = get('tryonForm').elements; fields.personSource.value = 'profile'; fields.view.value = 'front'; fields.consent.checked = true;
  let username = account, recommended = items, submitting;
  get('tryonForm').reportValidity = () => valid;
  get('tryonForm').requestSubmit = () => { submitting = get('tryonForm').events.submit({ preventDefault() {} }); };
  const location = { href: 'https://weave-fit-web.pages.dev/', origin: 'https://weave-fit-web.pages.dev' };
  const window = { location, WeaveTryonSelection: () => ({ accountId: 'account-' + account, items: recommended, context: '暖和' }), addEventListener: (name, fn) => { events[name] = fn; } };
  const document = { hidden: false, getElementById: id => ['tryonSavedPerson', 'tryonProfileSummary'].includes(id) ? null : get(id), querySelectorAll: () => [], addEventListener() {}, createElement(tag) {
    if (tag !== 'canvas') return new Element();
    let blob;
    return { getContext: () => ({ fillRect() {}, drawImage(bitmap) { blob = bitmap.blob; } }), toBlob(fn) { fn(blob); } };
  } };
  async function fetch(path, options = {}) {
    new Headers(options.headers);
    requests.push({ path, ...options });
    if (!path.startsWith('/api/')) { if (gate) await gate; return { ok: path !== missing, blob: async () => new Blob([path], { type: 'image/jpeg' }) }; }
    const data = path === '/api/status' ? { imagesReady: true, accountsReady: true } : path === '/api/generate' ? { generation: { status: 'pending' } } : { user: { id: 'account-' + username, username, freeRemaining: credits, credits: 0 }, orders: [], generations: [] };
    return { ok: true, json: async () => data };
  }
  runInNewContext(readFileSync(new URL('../homepage/billing.js', import.meta.url), 'utf8'), { window, document, location, fetch, URL, Blob, FormData, crypto, console,
    createImageBitmap: async blob => ({ width: 480, height: 480, blob, close() {} }),
    sessionStorage: { getItem: () => null, removeItem() {} }, setTimeout: () => 1, clearTimeout() {} });
  await setImmediate(); await setImmediate();
  fields.consent.checked = consent; // Simulate the user's own consent choice after login.
  return { get, fields, requests, choose: () => get('useCurrentOutfit').events.click.call(get('useCurrentOutfit')),
    submit: () => get('tryonForm').events.submit({ preventDefault() {} }),
    async start() { await get('wTryon').events.click(); if (submitting) await submitting; },
    recommend(next) { recommended = next; }, async switchAccount() { username = 'other'; events['weave:account-changed'](); await setImmediate(); } };
}
const clothes = [{ name: '白色T恤', category: '上装', src: '/top.jpg' }, { name: '白色下装', category: '下装', src: '/skirt.jpg' }, { name: '鞋子', category: '鞋履', src: '/shoes.jpg' }];

test('the recommendation CTA generates the whole outfit in one click and only sends one request', async () => {
  const p = await page(clothes);
  assert.equal(p.requests.some(r => r.path.endsWith('.jpg')), false, 'opening the page never loads clothing into AI by itself');
  await p.start();
  const calls = p.requests.filter(r => r.path === '/api/generate');assert.equal(calls.length, 1);
  assert.deepEqual(await Promise.all(calls[0].body.getAll('garment').map(f => f.text())), ['/top.jpg', '/skirt.jpg', '/shoes.jpg']);
  assert.deepEqual(JSON.parse(calls[0].body.get('garmentManifest')), clothes.map(({name,category})=>({name,category})));
  assert.equal(calls[0].body.get('view'), 'front');
});

test('the AI form uses the latest recommendation without pressing use-current-outfit', async () => {
  const p = await page(clothes);await p.choose();
  p.recommend([{ name:'新推荐长裤',category:'下装',src:'/new-pants.jpg' }]);
  await p.submit();
  const form = p.requests.find(r=>r.path==='/api/generate').body;
  assert.equal(await form.get('garment').text(), '/new-pants.jpg');
  assert.equal(JSON.parse(form.get('garmentManifest'))[0].name, '新推荐长裤');
});

test('one-click try-on prepares clothes but respects consent, form validity and credits', async () => {
  for (const options of [{consent:false},{valid:false},{credits:0}]) {
    const p = await page(clothes, options);await p.start();
    assert.equal(p.requests.some(r=>r.path==='/api/generate'), false);
    assert.ok(p.get('outfitSelection').textContent.includes('白色下装'));
    if (options.consent === false) assert.equal(p.fields.consent.checked, false);
  }
});

test('clicking the recommendation CTA replaces an earlier manual upload with the recommended outfit', async () => {
  const p = await page(clothes);
  p.fields.garments.files=[new File(['manual-pants'],'pants.jpg',{type:'image/jpeg'})];
  p.fields.garments.events.change.call(p.fields.garments);await p.start();
  const form=p.requests.find(r=>r.path==='/api/generate').body;
  assert.deepEqual(await Promise.all(form.getAll('garment').map(f=>f.text())), ['/top.jpg','/skirt.jpg','/shoes.jpg']);
});

test('switching recommendations during photo preparation blocks a stale one-click generation', async () => {
  let release;const gate=new Promise(resolve=>{release=resolve;});
  const p=await page(clothes,{gate}),starting=p.start();
  p.recommend([{name:'另一条裙子',category:'下装',src:'/new-skirt.jpg'}]);release();await starting;
  assert.equal(p.requests.some(r=>r.path==='/api/generate'),false);
  assert.ok(p.get('tryonStatus').textContent.includes('搭配已更新'));
});

test('one-click generation cannot use the previous account recommendation or submit twice while preparing', async () => {
  let release;const gate=new Promise(resolve=>{release=resolve;});
  const p=await page(clothes,{gate}),starting=p.start();await p.start();
  await p.switchAccount();release();await starting;await p.submit();
  assert.equal(p.requests.some(r=>r.path==='/api/generate'),false);
});

test('an absent recommendation gives an actionable message without an AI call', async () => {
  const p=await page([]);await p.start();await p.submit();
  assert.equal(p.requests.some(r=>r.path==='/api/generate'),false);
  assert.ok(p.get('tryonStatus').textContent.includes('搭配工作台'));
});

test('outfits over the image limit fail explicitly instead of silently omitting pieces', async () => {
  const p=await page([...clothes,...clothes]);await p.start();
  assert.equal(p.requests.some(r=>r.path==='/api/generate'),false);
  assert.ok(p.get('tryonStatus').textContent.includes('最多选择 5 件'));
});

test('Chinese account names can submit selected clothing to AI without invalid HTTP headers', async () => {
  const p = await page(clothes, { account: '梦的衣橱' });await p.choose();await p.submit();
  const request = p.requests.find(r => r.path === '/api/generate');assert.ok(request);
  assert.equal(request.headers['X-Weave-Account'], encodeURIComponent('梦的衣橱'));
});

test('chosen top, generic skirt and shoes keep their exact image/description correspondence in generation', async () => {
  const p = await page(clothes); await p.choose(); await p.submit();
  const form = p.requests.find(r => r.path === '/api/generate').body;
  assert.deepEqual(await Promise.all(form.getAll('garment').map(f => f.text())), ['/top.jpg', '/skirt.jpg', '/shoes.jpg']);
  assert.deepEqual(JSON.parse(form.get('garmentManifest')), clothes.map(({ name, category }) => ({ name, category })));
  assert.equal(form.get('view'), 'front'); assert.equal(form.get('consent'), 'yes');
  assert.ok(p.get('outfitSelection').textContent.includes('白色下装'));
});
test('a missing skirt photo blocks the whole outfit instead of silently generating only the shirt', async () => {
  const p = await page(clothes, { missing: '/skirt.jpg' }); await p.choose();
  assert.ok(p.get('outfitSelection').textContent.includes('未读取成功'));
  await p.submit(); assert.equal(p.requests.some(r => r.path === '/api/generate'), false);
});
test('preparing or account-switched selection cannot submit old account clothes', async () => {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const p = await page(clothes, { gate }); const choosing = p.choose();
  await p.submit(); assert.equal(p.requests.some(r => r.path === '/api/generate'), false);
  await p.switchAccount(); release(); await choosing; await p.submit();
  assert.equal(p.requests.some(r => r.path === '/api/generate'), false);
});
test('manual uploads replace outfit references and do not inherit the old skirt manifest', async () => {
  const p = await page(clothes); await p.choose();
  p.fields.garments.files = [new File(['new-trousers'], 'pants.jpg', { type: 'image/jpeg' })];
  p.fields.garments.events.change.call(p.fields.garments); await p.submit();
  const form = p.requests.find(r => r.path === '/api/generate').body;
  assert.equal(form.get('garmentManifest'), null); assert.equal(await form.get('garment').text(), 'new-trousers');
});
