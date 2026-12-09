import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { setImmediate } from 'node:timers/promises';

const origin = 'https://weave-fit-web.pages.dev';
const source = readFileSync(new URL('../homepage/billing.js', import.meta.url), 'utf8');
const amounts = { single: 50, month: 1000, quarter: 2500, year: 8888 };
const orderFor = plan => ({ id: 'WF' + 'a'.repeat(32), plan, amountFen: amounts[plan], status: 'pending', createdAt: Date.now() / 1000 });
class Element {
  constructor() { this.events = {}; this.children = []; this.hidden = false; this.dataset = {}; this.classList = { toggle() {} }; }
  addEventListener(name, fn) { this.events[name] = fn; }
  querySelectorAll() { return []; }
  appendChild(child) { this.children.push(child); return child; }
  replaceChildren() { this.children = []; }
  removeAttribute() {}
  focus() { this.focused = true; }
  scrollIntoView() { this.scrolled = true; }
}
async function browser({ initialOrder, signedIn = true, postError, gate, freeRemaining = 3, username = 'buyer' } = {}) {
  const nodes = new Map(), requests = [], navigation = [], storage = new Map(), windowEvents = {};
  const get = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
  get('cloudAuth').elements = { username: new Element(), password: new Element(), recoveryCode: new Element() };
  get('tryonForm').elements = { person: new Element(), consent: new Element(), garments: new Element() };
  const plans = Object.keys(amounts).map(plan => Object.assign(new Element(), { dataset: { buy: plan } }));
  const currentUser = { id: 'test-user', username, freeRemaining, credits: 0, member: false, admin: false };
  let me = signedIn ? currentUser : null;
  if (initialOrder) storage.set('weave-ai-order', JSON.stringify({ username: 'buyer', id: initialOrder.id }));
  const location = { href: origin + '/#ai-studio', origin, assign(url) {
    navigation.push({ url, saved: JSON.parse(storage.get('weave-ai-order')) });
  } };
  const window = { location, addEventListener(name, fn) { windowEvents[name] = fn; } };
  const document = {
    hidden: false, getElementById(id) { return ['tryonSavedPerson', 'tryonProfileSummary'].includes(id) ? null : get(id); },
    querySelectorAll(selector) { return selector === '[data-buy]' ? plans : []; }, createElement() { return new Element(); }, addEventListener() {}
  };
  async function fetch(path, options = {}) {
    requests.push({ path, method: options.method || 'GET', body: options.body && JSON.parse(options.body), headers: new Headers(options.headers) });
    let data, status = 200;
    if (path === '/api/status') data = { paymentsReady: true, imagesReady: true, accountsReady: true };
    else if (path === '/api/me') data = { user: me, orders: initialOrder ? [initialOrder] : [], generations: [] };
    else if (options.method === 'POST') {
      if (gate) await gate;
      if (postError) { data = { error: postError }; status = 503; }
      else {
        const order = initialOrder || orderFor(JSON.parse(options.body).plan);
        data = { order, paymentUrl: origin + '/api/orders/' + order.id + '/checkout' };
      }
    } else data = { order: initialOrder };
    return { ok: status === 200, status, async json() { return data; } };
  }
  runInNewContext(source, { window, document, location, fetch, URL, Date, console,
    sessionStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    setTimeout: () => 1, clearTimeout() {}
  });
  await setImmediate(); await setImmediate();
  return { get, plans, navigation, requests, storage, windowEvents,
    click: plan => plans.find(b => b.dataset.buy === plan).events.click(),
    async switchAccount() { me = { ...currentUser, id: 'different', username: 'other' }; windowEvents['weave:account-changed'](); await setImmediate(); }
  };
}

test('Chinese account names can create a payment order without invalid HTTP headers', async () => {
  const page = await browser({ username: '梦的衣橱' });
  await page.click('month');
  assert.equal(page.navigation.length, 1);
  assert.equal(page.requests.find(r => r.method === 'POST').headers.get('X-Weave-Account'), encodeURIComponent('梦的衣橱'));
});

test('each plan saves its pending order and immediately navigates in the same tab without a second click or refresh', async () => {
  for (const plan of Object.keys(amounts)) {
    const page = await browser();
    await page.click(plan);
    assert.equal(page.navigation.length, 1, plan);
    assert.equal(page.navigation[0].url, origin + '/api/orders/' + orderFor(plan).id + '/checkout');
    assert.equal(page.navigation[0].saved.username, 'buyer');
    assert.equal(page.navigation[0].saved.id, orderFor(plan).id);
    assert.equal(page.requests.filter(r => r.path === '/api/me').length, 1, 'navigation cannot wait on another account refresh');
    assert.deepEqual(page.requests.find(r => r.method === 'POST').body, { plan });
    assert.equal(page.get('paymentPending').scrolled, undefined);
  }
});

test('a repeated tap while creating an order sends one request and opens one checkout', async () => {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const page = await browser({ gate });
  const first = page.click('month');
  await page.click('month');
  assert.equal(page.requests.filter(r => r.method === 'POST').length, 1);
  assert.equal(page.plans.every(b => b.disabled), true);
  release(); await first;
  assert.equal(page.navigation.length, 1);
});

test('a buyer without free or purchased attempts sees the membership choices automatically', async () => {
  const page = await browser({ freeRemaining: 0 });
  assert.equal(page.get('membershipPanel').open, true);
  await page.click('single');
  assert.equal(page.navigation.length, 1);
});

test('reselecting an existing pending plan and the history resume button both open the original checkout directly', async () => {
  const initialOrder = orderFor('quarter');
  for (const fromHistory of [false, true]) {
    const page = await browser({ initialOrder });
    if (fromHistory) {
      const resume = page.get('cloudOrders').children[0].children.find(b => b.textContent === '继续付款');
      await resume.events.click();
    } else await page.click('quarter');
    assert.equal(page.navigation.length, 1);
    const posts = page.requests.filter(r => r.method === 'POST');
    assert.equal(posts.length, 1);
    assert.equal(posts[0].path, '/api/orders/' + initialOrder.id + '/pay');
  }
});

test('a collapsed pending order resumes from the plan button without creating another order', async () => {
  const initialOrder = orderFor('month'), page = await browser({ initialOrder });
  page.get('paymentDismiss').events.click();
  assert.equal(page.storage.has('weave-ai-order'), false);
  await page.click('month');
  assert.equal(page.navigation.length, 1);
  assert.equal(page.requests.filter(r => r.method === 'POST')[0].path, '/api/orders/' + initialOrder.id + '/pay');
});

test('another pending plan, an anonymous visitor, or an order error never navigates or creates a duplicate purchase', async () => {
  const pending = await browser({ initialOrder: orderFor('single') });
  await pending.click('year');
  assert.equal(pending.navigation.length, 0);
  assert.equal(pending.requests.some(r => r.method === 'POST'), false);
  assert.equal(pending.get('paymentPending').scrolled, true);
  const guest = await browser({ signedIn: false });
  await guest.click('single');
  assert.equal(guest.navigation.length, 0);
  assert.equal(guest.requests.some(r => r.method === 'POST'), false);
  const failed = await browser({ postError: '创建失败' });
  await failed.click('month');
  assert.equal(failed.navigation.length, 0);
  assert.equal(failed.get('paymentStatus').textContent, '创建失败');
});

test('an account switch during order creation cannot attach the old checkout to the new account', async () => {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const page = await browser({ gate });
  const payment = page.click('month');
  await page.switchAccount();
  release(); await payment;
  assert.equal(page.navigation.length, 0);
  assert.equal(page.storage.has('weave-ai-order'), false);
  assert.match(page.get('paymentStatus').textContent, /账号已切换/);
});
