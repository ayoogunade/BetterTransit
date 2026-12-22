// Address/place search (search.js): Photon and Google Places response parsing, retries, caching and fallbacks, with fetch stubbed.
const test = require('node:test');
const assert = require('node:assert');
const createSearch = require('../search');

const data = { stops: [], routes: {}, trips: {}, tripStops: {} };
const realFetch = global.fetch;
let calls;
// each call takes the next scripted reply: a {status, body} object, or null for a network error
const stub = (...replies) => {
  calls = [];
  global.fetch = async (url, opts) => {
    calls.push({ url, opts });
    const r = replies.length > 1 ? replies.shift() : replies[0];
    if (!r) throw new Error('network down');
    return { ok: (r.status || 200) < 400, status: r.status || 200, json: async () => r.body };
  };
};
test.afterEach(() => { global.fetch = realFetch; delete process.env.GOOGLE_PLACES_KEY; });

const feature = (props, lon = -106.65, lat = 52.12) => ({ properties: props, geometry: { coordinates: [lon, lat] } });
const photon = (...features) => ({ body: { features } });

test('Photon results become places with a street and area subtitle; nameless ones are dropped', async () => {
  stub(photon(
    feature({ name: 'Midtown Plaza', housenumber: '201', street: '1st Avenue South', district: 'Central Business District', city: 'Saskatoon' }),
    feature({ housenumber: '123', street: 'Main Street', locality: 'Nutana', city: 'Saskatoon' }, -106.6, 52.11),
    feature({ street: 'Broadway Avenue', city: 'Saskatoon' }),
    feature({ city: 'Saskatoon' }), // no name and no street: nothing to show
  ));
  const r = await createSearch(() => data).suggest('main', ['place']);
  assert.deepStrictEqual(r, [
    { kind: 'place', name: 'Midtown Plaza', sub: '201 1st Avenue South, Central Business District, Saskatoon', lat: 52.12, lon: -106.65 },
    { kind: 'place', name: '123 Main Street', sub: 'Nutana, Saskatoon', lat: 52.11, lon: -106.6 }, // the street is the name, not repeated
    { kind: 'place', name: 'Broadway Avenue', sub: 'Saskatoon', lat: 52.12, lon: -106.65 },
  ]);
  assert.match(calls[0].url, /photon\.komoot\.io.*&q=main$/);
});

test('Photon: one dropped request is retried, and the answer is cached', async () => {
  stub(null, photon(feature({ name: 'Market Mall' })));
  const search = createSearch(() => data);
  assert.strictEqual((await search.suggest('market', ['place']))[0].name, 'Market Mall');
  assert.strictEqual(calls.length, 2);
  await search.suggest('market', ['place']);
  assert.strictEqual(calls.length, 2); // second search for the same text is served from the cache
});

test('Photon: a server error is retried once, then gives no places instead of throwing', async () => {
  stub({ status: 502, body: {} });
  assert.deepStrictEqual(await createSearch(() => data).suggest('market', ['place']), []);
  assert.strictEqual(calls.length, 2);
});

test('fewer than 3 characters does not look up places at all', async () => {
  stub(photon(feature({ name: 'Mall' })));
  assert.deepStrictEqual(await createSearch(() => data).suggest('ma', ['place']), []);
  assert.strictEqual(calls.length, 0);
});

test('Google Places: suggestions keep the place id and drop the province from the subtitle', async () => {
  process.env.GOOGLE_PLACES_KEY = 'test-key';
  const pred = (id, main, secondary) => ({ placePrediction: { placeId: id, structuredFormat: { mainText: { text: main }, ...(secondary && { secondaryText: { text: secondary } }) } } });
  stub({ body: { suggestions: [
    pred('p1', 'Royal University Hospital', '103 Hospital Drive, Saskatoon, SK, Canada'),
    { queryPrediction: { text: { text: 'royal' } } }, // a query suggestion, not a place
    pred('p2', 'Royal Avenue', 'Saskatoon, Saskatchewan'),
    pred('p3', 'Royal West'),
  ] } });
  const r = await createSearch(() => data).suggest('royal', ['place'], 'session-1');
  assert.deepStrictEqual(r, [
    { kind: 'place', placeId: 'p1', name: 'Royal University Hospital', sub: '103 Hospital Drive, Saskatoon' },
    { kind: 'place', placeId: 'p2', name: 'Royal Avenue', sub: 'Saskatoon' },
    { kind: 'place', placeId: 'p3', name: 'Royal West', sub: '' },
  ]);
  const sent = JSON.parse(calls[0].opts.body);
  assert.strictEqual(sent.input, 'royal');
  assert.strictEqual(sent.sessionToken, 'session-1');
  assert.strictEqual(calls[0].opts.headers['x-goog-api-key'], 'test-key');
});

test('Google Places failing falls back to Photon', async () => {
  process.env.GOOGLE_PLACES_KEY = 'test-key';
  stub({ status: 403, body: {} }, photon(feature({ name: 'Market Mall' })));
  const r = await createSearch(() => data).suggest('market', ['place']);
  assert.deepStrictEqual(r.map((x) => x.name), ['Market Mall']);
  assert.match(calls[1].url, /photon/);
});

test('placeLatLon looks a place up once, escapes the id, and throws when the lookup fails', async () => {
  process.env.GOOGLE_PLACES_KEY = 'test-key';
  stub({ body: { location: { latitude: 52.13, longitude: -106.63 } } });
  const search = createSearch(() => data);
  assert.deepStrictEqual(await search.placeLatLon('a/b', 's1'), { lat: 52.13, lon: -106.63 });
  assert.match(calls[0].url, /\/places\/a%2Fb\?sessionToken=s1$/);
  await search.placeLatLon('a/b', 's2');
  assert.strictEqual(calls.length, 1);
  stub({ status: 404, body: {} });
  await assert.rejects(search.placeLatLon('missing'), /place lookup failed/);
});
