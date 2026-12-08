import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { analyzeGarment, types } = createRequire(import.meta.url)('../outfit-independent/public/garment-rules.js');

const image = { data: new Uint8Array(80 * 100 * 4).fill(180), info: { width: 80, height: 100 } };
for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
function layer(label, start = 0, count = 4000) {
  const data = new Uint8Array(8000); data.fill(255, start, start + count);
  return { label, mask: { width: 80, height: 100, data } };
}
const predictions = (...values) => values.map(([id, score]) => ({ label: types.find(t => t.id === id).label, score }));
const resultFor = (layers, classify, extra = {}) => analyzeGarment(image, {
  segment: async () => layers, classify, makeProduct: async category => ({ category }), ...extra
});

test('clear trousers override a mistaken top mask and never save its cropped shirt fragment', async () => {
  const crops = [];
  const result = await resultFor([layer('Upper-clothes')], async () => predictions(['jeans', .88], ['trousers', .1], ['other', .02]),
    { makeProduct: async category => { crops.push(category); return { category }; } });
  assert.equal(result.attributes.category, '下装');
  assert.match(result.attributes.name, /牛仔裤/);
  assert.equal(result.attributes.needsReview, true);
  assert.deepEqual(crops, []);
  assert.equal(result.product, null);
  assert.equal(result.mask, null);
  assert.equal(result.attributes.color, '');
});

test('standalone jeans and long skirts are classified before any crop changes their silhouette', async () => {
  for (const [id, label, name] of [['jeans', 'Pants', '牛仔裤'], ['longskirt', 'Skirt', '长款半身裙']]) {
    const events = [];
    const result = await resultFor([layer(label)], async made => {
      events.push(made ? 'cropped' : 'original');
      return made ? predictions(['shorts', .9]) : predictions([id, .8], ['shorts', .1], ['other', .1]);
    }, { makeProduct: async category => { events.push('crop'); return { category }; } });
    assert.deepEqual(events, ['original', 'crop']);
    assert.equal(result.attributes.category, '下装');
    assert.match(result.attributes.name, new RegExp(name));
    assert.ok(result.product);
  }
});

test('a clear shoe photo cannot be vetoed into the top category by the clothes parser', async () => {
  const result = await resultFor([layer('Upper-clothes')], async () => predictions(['sneakers', .9], ['boots', .08], ['other', .02]));
  assert.equal(result.attributes.category, '鞋履');
  assert.match(result.attributes.name, /运动鞋/);
  assert.equal(result.product, null);
});

test('similar scores across unrelated categories require confirmation and preserve the original', async () => {
  for (const layers of [[layer('Pants')], [layer('Pants', 0, 3000), layer('Upper-clothes', 3500, 2000)]]) {
    const result = await resultFor(layers, async () => predictions(['jeans', .53], ['denimjacket', .32], ['other', .15]));
    assert.equal(result.attributes.category, '其他');
    assert.equal(result.attributes.needsReview, true);
    assert.match(result.attributes.warnings.join(' '), /手动选择类别/);
    assert.equal(result.product, null);
    assert.equal(result.mask, null);
  }
});

test('person and multiple-garment photos classify the selected item instead of a different item in the outfit', async () => {
  for (const person of [false, true]) {
    const layers = [layer('Upper-clothes', 0, 3000), layer('Pants', 3500, person ? 1000 : 2200)];
    if (person) layers.push(layer('Face', 7000, 250));
    const calls = [];
    const result = await resultFor(layers, async (made, candidates) => {
      calls.push(made ? 'cropped' : 'original');
      if (made) {
        assert.equal(candidates.some(t => t.category === '下装'), false);
        return predictions(['shirt', .9], ['other', .1]);
      }
      return predictions(['jeans', .95], ['other', .05]);
    });
    assert.deepEqual(calls, ['original', 'cropped']);
    assert.equal(result.attributes.category, '上装');
    assert.match(result.attributes.name, /长袖衬衫/);
  }
});

test('manual category remains authoritative even when the parser disagrees', async () => {
  const result = await resultFor([layer('Upper-clothes')], async (_, candidates) => {
    assert.equal(candidates.every(t => t.category === '下装' || t.id === 'other'), true);
    return predictions(['trousers', .9], ['other', .1]);
  }, { category: '下装' });
  assert.equal(result.attributes.category, '下装');
  assert.match(result.attributes.name, /直筒长裤/);
  assert.equal(result.product, null);
});

test('unavailable models keep an explicit uncertain result without inventing a top', async () => {
  const unavailable = async () => { throw Error('unavailable'); };
  const coarse = await resultFor([layer('Pants')], unavailable);
  assert.equal(coarse.attributes.category, '下装');
  assert.equal(coarse.attributes.needsReview, true);
  assert.equal(coarse.attributes.season, '四季');
  const unknown = await resultFor([], unavailable, { segment: unavailable });
  assert.equal(unknown.attributes.category, '其他');
  assert.equal(unknown.product, null);
  assert.equal(unknown.attributes.needsReview, true);
});
