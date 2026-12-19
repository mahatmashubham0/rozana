import assert from 'node:assert/strict';
import { kmBetween } from '../backend/dist/marketplace/services/directory.service.js';
export async function checkDirectory(request) {
  const spec = await request('docs-json');
  assert.ok(spec.paths['/api/public/locations/nearby'].post);
  const services = await request('public/categories');
  assert.deepEqual(
    services.map((s) => [s.slug, s.enabled]),
    [
      ['tiffin', true],
      ['water-can', false],
      ['milk', false],
    ],
  );
  assert.ok(
    services.every(
      (s) =>
        Object.keys(s).sort().join(',') === 'enabled,image,slug,summary,title',
    ),
  );
  const get = (q) =>
    request('public/locations/search?q=' + encodeURIComponent(q));
  const [place] = await get('vijay nagar indore');
  assert.equal(place.pincode, '452010');
  assert.deepEqual(await get('452010'), [place]);
  assert.equal((await get('surat')).length, 2);
  assert.deepEqual(await get('999999'), []);
  assert.deepEqual(await get('%'), []);
  assert.deepEqual(Object.keys(place).sort(), [
    'city',
    'name',
    'pincode',
    'slug',
  ]);
  await request('public/locations/search?tenantId=private', null, 400);
  await request('public/locations/search?q=' + 'a'.repeat(81), null, 400);
  const near = 'public/locations/nearby',
    point = { latitude: 22.757, longitude: 75.897 };
  assert.deepEqual(await request(near, point), [place]);
  assert.deepEqual(await request(near, { latitude: 0, longitude: 0 }), []);
  await request(near, { latitude: -91, longitude: 0 }, 400);
  await request(near, { ...point, userId: 'other' }, 400);
  assert.equal(kmBetween(point, point), 0);
  assert.ok(
    Math.abs(
      kmBetween({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 }) -
        111.195,
    ) < 0.01,
  );
}
