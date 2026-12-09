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
}
async function page(items, { missing, gate, account = 'owner' } = {}) {
  const nodes = new Map(), requests = [], events = {};
  const get = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
  get('cloudAuth').elements = { username: new Element(), password: new Element() };
  get('tryonForm').elements = Object.fromEntries(['person', 'personSource', 'view', 'useProfile', 'consent', 'garments', 'outfit'].map(k => [k, new Element()]));
  const fields = get('tryonForm').elements; fields.personSource.value = 'profile'; fields.view.value = 'front'; fields.consent.checked = true;
  let username = account;
  const location = { href: 'https://weave-fit-web.pages.dev/', origin: 'https://weave-fit-web.pages.dev' };
  const window = { location, WeaveTryonSelection: () => ({ items, context: '暖和' }), addEventListener: (name, fn) => { events[name] = fn; } };
  const document = { hidden: false, getElementById: id => ['tryonSavedPerson', 'tryonProfileSummary'].includes(id) ? null : get(id), querySelectorAll: () => [], addEventListener() {}, createElement(tag) {
    if (tag !== 'canvas') return new Element();
    let blob;
    return { getContext: () => ({ fillRect() {}, drawImage(bitmap) { blob = bitmap.blob; } }), toBlob(fn) { fn(blob); } };
  } };
  async function fetch(path, options = {}) {
    new Headers(options.headers);
    requests.push({ path, ...options });
    if (!path.startsWith('/api/')) { if (gate) await gate; return { ok: path !== missing, blob: async () => new Blob([path], { type: 'image/jpeg' }) }; }
    const data = path === '/api/status' ? { imagesReady: true, accountsReady: true } : path === '/api/generate' ? { generation: { status: 'pending' } } : { user: { username, freeRemaining: 3 }, orders: [], generations: [] };
    return { ok: true, json: async () => data };
  }
  runInNewContext(readFileSync(new URL('../homepage/billing.js', import.meta.url), 'utf8'), { window, document, location, fetch, URL, Blob, FormData, crypto, console,
    createImageBitmap: async blob => ({ width: 480, height: 480, blob, close() {} }),
    sessionStorage: { getItem: () => null, removeItem() {} }, setTimeout: () => 1, clearTimeout() {} });
  await setImmediate(); await setImmediate();
  fields.consent.checked = true; // Simulate the user explicitly consenting after login.
  return { get, fields, requests, choose: () => get('useCurrentOutfit').events.click.call(get('useCurrentOutfit')),
    submit: () => get('tryonForm').events.submit({ preventDefault() {} }), async switchAccount() { username = 'other'; events['weave:account-changed'](); await setImmediate(); } };
}
const clothes = [{ name: '白色T恤', category: '上装', src: '/top.jpg' }, { name: '白色下装', category: '下装', src: '/skirt.jpg' }, { name: '鞋子', category: '鞋履', src: '/shoes.jpg' }];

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
