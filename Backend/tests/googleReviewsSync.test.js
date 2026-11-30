import assert from 'node:assert/strict';
import test from 'node:test';
import { consumeSerpApiRequestBudget, fetchSerpApiReviewSummary, GoogleReviewsSyncError, validateSerpApiBusiness } from '../services/googleReviewsSync.js';
import { requireAuth } from '../middleware/auth.js';

const key = 'test-serpapi-key-that-is-never-sent-to-serpapi';
const placeId = 'ChIJ1234567890Palanpur';
const business = (overrides = {}) => ({ title: 'JAY GURUDEVV ELECTRIICALS', address: 'Palanpur, Gujarat, India', place_id: placeId, rating: 5, reviews: 650, google_maps_uri: 'https://maps.google.com/?cid=123', ...overrides });
const response = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const noBudget = async () => {};

test('discovers only the exact Palanpur business then preserves exact aggregate counts', async () => {
  for (const reviews of [650, 651, 1_000, 100_000, 649]) {
    let calls = 0;
    const result = await fetchSerpApiReviewSummary({ apiKey: key, consumeBudget: noBudget, fetchImpl: async (url) => {
      calls += 1; const params = new URL(url).searchParams;
      return params.get('type') === 'search' ? response(200, { local_results: [business({ reviews })] }) : response(200, { place_results: business({ reviews }) });
    } });
    assert.equal(result.reviewCount, reviews); assert.equal(result.rating, 5); assert.equal(calls, 1, 'discovery result is reused as the first verified summary');
  }
});

test('uses the persisted stable place identifier on later requests', async () => {
  let request;
  const result = await fetchSerpApiReviewSummary({ apiKey: key, stablePlaceId: placeId, consumeBudget: noBudget, fetchImpl: async (url) => { request = new URL(url); return response(200, { place_results: business({ rating: 4.9, reviews: 651 }) }); } });
  assert.equal(result.rating, 4.9); assert.equal(result.reviewCount, 651); assert.equal(request.searchParams.get('place_id'), placeId); assert.equal(request.searchParams.get('engine'), 'google_maps');
});

test('rejects wrong businesses, missing fields, provider failures, and fake fallback values', async () => {
  assert.throws(() => validateSerpApiBusiness(business({ address: 'Ahmedabad, Gujarat, India' })), /does not match/);
  await assert.rejects(() => fetchSerpApiReviewSummary({ apiKey: key, consumeBudget: noBudget, fetchImpl: async () => response(200, { local_results: [business({ reviews: undefined })] }) }), /displayable/);
  await assert.rejects(() => fetchSerpApiReviewSummary({ apiKey: key, stablePlaceId: placeId, consumeBudget: noBudget, fetchImpl: async () => response(403, { error: 'Invalid key' }) }), /rejected/);
  await assert.rejects(() => fetchSerpApiReviewSummary({ apiKey: key, stablePlaceId: placeId, consumeBudget: noBudget, fetchImpl: async () => { throw new Error('offline'); } }), /network/);
  assert.ok(GoogleReviewsSyncError);
});

test('enforces the persisted monthly request safety budget before a provider call', async () => {
  const calls = [];
  const connection = {
    beginTransaction: async () => calls.push('begin'),
    commit: async () => calls.push('commit'),
    rollback: async () => calls.push('rollback'),
    release: () => calls.push('release'),
    execute: async (sql, params) => {
      calls.push({ sql, params });
      if (sql.includes('SELECT key_name')) return [[
        { key_name: 'googleReviewsSerpApiMonth', key_value: '2026-11' },
        { key_name: 'googleReviewsSerpApiRequests', key_value: '219' },
      ]];
      return [[]];
    },
  };
  const result = await consumeSerpApiRequestBudget({ getConnection: async () => connection, month: '2026-11' });
  assert.deepEqual(result, { month: '2026-11', used: 220, remaining: 0 });
  assert.ok(calls.some((call) => call.params?.includes('220')));

  const exhausted = { ...connection, execute: async (sql) => sql.includes('SELECT key_name') ? [[
    { key_name: 'googleReviewsSerpApiMonth', key_value: '2026-11' },
    { key_name: 'googleReviewsSerpApiRequests', key_value: '220' },
  ]] : [[]] };
  await assert.rejects(() => consumeSerpApiRequestBudget({ getConnection: async () => exhausted, month: '2026-11' }), /safety budget/);
});

test('requires an authenticated administrator before synchronization routes can run', async () => {
  const response = { statusCode: null, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await requireAuth({ headers: {} }, response, () => assert.fail('next must not run'));
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.body, { success: false, message: 'Authentication required.' });
});

test('a scheduled one-attempt sync cannot turn retries into extra scheduled provider requests', async () => {
  let calls = 0;
  await assert.rejects(() => fetchSerpApiReviewSummary({
    apiKey: key,
    stablePlaceId: placeId,
    consumeBudget: noBudget,
    maxAttempts: 1,
    fetchImpl: async () => { calls += 1; return response(503, { error: 'temporarily unavailable' }); },
  }), /failed/);
  assert.equal(calls, 1);
});
