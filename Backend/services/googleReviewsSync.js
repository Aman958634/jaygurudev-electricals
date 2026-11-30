import pool, { query } from '../config/db.js';

const SERPAPI_URL = 'https://serpapi.com/search.json';
const BUSINESS_QUERY = 'JAY GURUDEVV ELECTRIICALS Palanpur Gujarat India';
const DEFAULT_INTERVAL_MINUTES = 240;
const MIN_INTERVAL_MINUTES = 240;
const MAX_INTERVAL_MINUTES = 1440;
const MONTHLY_REQUEST_LIMIT = 220;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 3;
const SETTING_KEYS = ['googleRating', 'googleReviewCount', 'googleReviewUrl', 'googleReviewVerified', 'googleReviewsLastSyncedAt', 'googleReviewsLastError', 'googleReviewsSyncEnabled', 'googleReviewsSyncIntervalMinutes', 'googleReviewsSerpApiPlaceId', 'googleReviewsSerpApiMonth', 'googleReviewsSerpApiRequests', 'googleReviewsSerpApiLastRequestAt'];
let scheduledTimer = null;
let nextScheduledAt = null;
let activeSync = null;

export class GoogleReviewsSyncError extends Error {
  constructor(message, { statusCode = 502, retryable = false } = {}) { super(message); this.name = 'GoogleReviewsSyncError'; this.statusCode = statusCode; this.retryable = retryable; }
}
const enabledValue = (value, fallback = false) => value === undefined || value === null || value === '' ? fallback : /^(?:1|true|yes|on)$/i.test(String(value).trim());
const boundedInterval = (value, fallback = DEFAULT_INTERVAL_MINUTES) => { const parsed = Number(value); return Number.isInteger(parsed) && parsed >= MIN_INTERVAL_MINUTES && parsed <= MAX_INTERVAL_MINUTES ? parsed : fallback; };
const currentMonth = () => new Date().toISOString().slice(0, 7);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const normalise = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const exactBusinessMatch = (place) => { const title = normalise(place?.title || place?.name); const address = normalise(place?.address || place?.formatted_address || place?.address_full); return title.includes('jaygurudev') && /electri/.test(title) && address.includes('palanpur'); };

async function settingsMap() { const rows = await query(`SELECT key_name, key_value FROM site_settings WHERE key_name IN (${SETTING_KEYS.map(() => '?').join(', ')})`, SETTING_KEYS); return Object.fromEntries(rows.map(({ key_name, key_value }) => [key_name, key_value])); }
async function upsertSetting(key, value, description) { await query('INSERT INTO site_settings (key_name, key_value, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE key_value = VALUES(key_value), description = VALUES(description)', [key, String(value), description]); }
async function readConfiguration() { const settings = await settingsMap(); return { apiKey: process.env.SERPAPI_API_KEY || '', enabled: enabledValue(settings.googleReviewsSyncEnabled, enabledValue(process.env.GOOGLE_REVIEWS_SYNC_ENABLED)), intervalMinutes: boundedInterval(settings.googleReviewsSyncIntervalMinutes, boundedInterval(process.env.GOOGLE_REVIEWS_SYNC_INTERVAL_MINUTES)), settings }; }

// Persisted row locks make the free-plan budget safe across PM2 workers/restarts.
export async function consumeSerpApiRequestBudget({ getConnection = () => pool.getConnection(), month = currentMonth() } = {}) {
  const connection = await getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('INSERT INTO site_settings (key_name, key_value, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE key_name = key_name', ['googleReviewsSerpApiMonth', month, 'SerpApi Google Reviews monthly usage period']);
    await connection.execute('INSERT INTO site_settings (key_name, key_value, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE key_name = key_name', ['googleReviewsSerpApiRequests', '0', 'SerpApi Google Reviews requests used in current period']);
    const [rows] = await connection.execute("SELECT key_name, key_value FROM site_settings WHERE key_name IN ('googleReviewsSerpApiMonth', 'googleReviewsSerpApiRequests') FOR UPDATE");
    const values = Object.fromEntries(rows.map(({ key_name, key_value }) => [key_name, key_value])); const used = values.googleReviewsSerpApiMonth === month ? Number(values.googleReviewsSerpApiRequests || 0) : 0;
    if (!Number.isInteger(used) || used < 0 || used >= MONTHLY_REQUEST_LIMIT) throw new GoogleReviewsSyncError(`SerpApi safety budget of ${MONTHLY_REQUEST_LIMIT} requests for ${month} has been reached.`, { statusCode: 429 });
    await connection.execute('UPDATE site_settings SET key_value = ? WHERE key_name = ?', [month, 'googleReviewsSerpApiMonth']);
    await connection.execute('UPDATE site_settings SET key_value = ? WHERE key_name = ?', [String(used + 1), 'googleReviewsSerpApiRequests']);
    await connection.execute('INSERT INTO site_settings (key_name, key_value, description) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE key_value = VALUES(key_value)', ['googleReviewsSerpApiLastRequestAt', new Date().toISOString(), 'Last SerpApi Google Reviews request time']);
    await connection.commit(); return { month, used: used + 1, remaining: MONTHLY_REQUEST_LIMIT - used - 1 };
  } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
}
async function withPersistentSyncLock(work) {
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.execute('SELECT GET_LOCK(?, 0) AS acquired', ['jaygurudev_google_reviews_sync']);
    if (Number(rows[0]?.acquired) !== 1) throw new GoogleReviewsSyncError('A Google Reviews synchronization is already running.', { statusCode: 409 });
    return await work();
  } finally {
    await connection.execute('SELECT RELEASE_LOCK(?)', ['jaygurudev_google_reviews_sync']).catch(() => {});
    connection.release();
  }
}

async function serpApiRequest(params, { apiKey, fetchImpl = globalThis.fetch, consumeBudget = consumeSerpApiRequestBudget, maxAttempts = MAX_ATTEMPTS } = {}) {
  if (!apiKey || String(apiKey).trim().length < 20) throw new GoogleReviewsSyncError('SERPAPI_API_KEY is not configured.', { statusCode: 503 });
  if (typeof fetchImpl !== 'function') throw new GoogleReviewsSyncError('Fetch is unavailable for SerpApi synchronization.', { statusCode: 500 });
  let lastError;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    await consumeBudget();
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const url = new URL(SERPAPI_URL); Object.entries({ engine: 'google_maps', hl: 'en', gl: 'in', output: 'json', ...params, api_key: String(apiKey).trim() }).forEach(([key, value]) => url.searchParams.set(key, String(value)));
      const response = await fetchImpl(url, { signal: controller.signal }); const body = await response.json().catch(() => ({}));
      if (!response.ok || body.error) {
        const message = response.status === 401 || response.status === 403 ? 'SerpApi rejected the configured API key.' : response.status === 429 ? 'SerpApi quota or rate limit was exceeded.' : body.error ? `SerpApi request failed: ${String(body.error).slice(0, 180)}` : `SerpApi request failed (${response.status}).`;
        throw new GoogleReviewsSyncError(message, { statusCode: response.status || 502, retryable: response.status === 429 || response.status >= 500 });
      }
      return body;
    } catch (error) {
      lastError = error.name === 'AbortError' ? new GoogleReviewsSyncError('SerpApi request timed out.', { retryable: true }) : error instanceof GoogleReviewsSyncError ? error : new GoogleReviewsSyncError('SerpApi network request failed.', { retryable: true });
      if (!lastError.retryable || attempt === maxAttempts - 1) throw lastError;
      await delay(500 * (2 ** attempt));
    } finally { clearTimeout(timeout); }
  }
  throw lastError;
}

export function validateSerpApiBusiness(place) {
  if (!exactBusinessMatch(place)) throw new GoogleReviewsSyncError('SerpApi result does not match the Jay Gurudev Electricals Palanpur listing.', { statusCode: 422 });
  if (!place?.place_id || !/^[A-Za-z0-9_-]{10,200}$/.test(String(place.place_id))) throw new GoogleReviewsSyncError('SerpApi result did not provide a stable Google Maps place identifier.', { statusCode: 502 });
  if (!Number.isFinite(Number(place.rating)) || !Number.isInteger(Number(place.reviews)) || Number(place.reviews) < 0) throw new GoogleReviewsSyncError('SerpApi result did not provide a displayable aggregate rating and review count.', { statusCode: 502 });
}
export async function fetchSerpApiReviewSummary({ apiKey, stablePlaceId, fetchImpl = globalThis.fetch, consumeBudget, maxAttempts } = {}) {
  let placeId = stablePlaceId; let discovered = null;
  if (!placeId) {
    // SerpApi's Google Maps engine requires map coordinates/zoom rather than
    // the generic `location` parameter. These coordinates only constrain the
    // discovery search; identity validation below remains mandatory.
    const discovery = await serpApiRequest({ type: 'search', q: BUSINESS_QUERY, ll: '@24.1733,72.4383,14z' }, { apiKey, fetchImpl, consumeBudget, maxAttempts });
    const matches = [...(discovery.local_results || []), ...(discovery.place_results ? [discovery.place_results] : [])].filter(exactBusinessMatch);
    if (matches.length !== 1) throw new GoogleReviewsSyncError(matches.length ? 'Multiple matching SerpApi Google Maps listings found; verify the business identity manually.' : 'No matching SerpApi Google Maps listing found for Jay Gurudev Electricals Palanpur.', { statusCode: 422 });
    validateSerpApiBusiness(matches[0]); discovered = matches[0]; placeId = discovered.place_id;
  }
  const details = discovered || (await serpApiRequest({ place_id: placeId }, { apiKey, fetchImpl, consumeBudget, maxAttempts })).place_results;
  validateSerpApiBusiness(details);
  return { placeId: String(details.place_id), rating: Number(details.rating), reviewCount: Number(details.reviews), googleMapsUri: details.google_maps_uri || details.google_maps_url || '', title: details.title };
}

export async function getGoogleReviewsSyncStatus() {
  const config = await readConfiguration(); const settings = config.settings; const month = currentMonth(); const used = settings.googleReviewsSerpApiMonth === month ? Number(settings.googleReviewsSerpApiRequests || 0) : 0;
  return { enabled: config.enabled, intervalMinutes: config.intervalMinutes, placeId: settings.googleReviewsSerpApiPlaceId || null, configured: Boolean(config.apiKey), rating: settings.googleReviewVerified === 'true' ? Number(settings.googleRating) : null, reviewCount: settings.googleReviewVerified === 'true' ? Number(settings.googleReviewCount) : null, googleMapsUri: settings.googleReviewUrl || null, lastSuccessfulSyncAt: settings.googleReviewsLastSyncedAt || null, lastError: settings.googleReviewsLastError || null, nextScheduledAt, syncing: Boolean(activeSync), usage: { month, used: Number.isInteger(used) && used >= 0 ? used : 0, limit: MONTHLY_REQUEST_LIMIT, remaining: Math.max(0, MONTHLY_REQUEST_LIMIT - (Number.isInteger(used) ? used : 0)) } };
}
export async function syncGoogleReviews({ persist = true, fetchImpl, ignoreEnabled = false, maxAttempts } = {}) {
  if (activeSync) return activeSync;
  activeSync = (async () => {
    return withPersistentSyncLock(async () => {
      const config = await readConfiguration(); if (!config.enabled && !ignoreEnabled) throw new GoogleReviewsSyncError('Google Reviews synchronization is disabled.', { statusCode: 409 });
      const result = await fetchSerpApiReviewSummary({ apiKey: config.apiKey, stablePlaceId: config.settings.googleReviewsSerpApiPlaceId, fetchImpl, maxAttempts });
      if (persist) { const syncedAt = new Date().toISOString(); await Promise.all([
        upsertSetting('googleRating', result.rating, 'SerpApi Google Maps aggregate rating'), upsertSetting('googleReviewCount', result.reviewCount, 'SerpApi Google Maps aggregate review count'), upsertSetting('googleReviewUrl', result.googleMapsUri, 'Google Maps profile URI from SerpApi'), upsertSetting('googleReviewVerified', 'true', 'Whether current Google aggregate data has been source-verified'), upsertSetting('googleReviewsSerpApiPlaceId', result.placeId, 'Verified stable Google Maps place identifier from SerpApi'), upsertSetting('googleReviewsLastSyncedAt', syncedAt, 'Last successful SerpApi review synchronization'), upsertSetting('googleReviewsLastError', '', 'Latest SerpApi review synchronization error'),
      ]); }
      return result;
    });
  })();
  try { return await activeSync; } catch (error) { if (persist) await upsertSetting('googleReviewsLastError', error.message, 'Latest SerpApi review synchronization error').catch(() => {}); throw error; } finally { activeSync = null; }
}
export async function updateGoogleReviewsSyncConfiguration({ enabled, intervalMinutes }) { if (enabled !== undefined) await upsertSetting('googleReviewsSyncEnabled', enabled ? 'true' : 'false', 'Google review automatic synchronization enabled'); if (intervalMinutes !== undefined) await upsertSetting('googleReviewsSyncIntervalMinutes', boundedInterval(intervalMinutes), 'Google review synchronization interval in minutes'); await restartGoogleReviewsSync(); return getGoogleReviewsSyncStatus(); }
export async function restartGoogleReviewsSync() {
  if (scheduledTimer) clearInterval(scheduledTimer); scheduledTimer = null; nextScheduledAt = null; const config = await readConfiguration();
  if (!config.enabled || !config.apiKey) return getGoogleReviewsSyncStatus(); const intervalMs = config.intervalMinutes * 60_000; nextScheduledAt = new Date(Date.now() + intervalMs).toISOString();
  // Do not make an eager request on every process restart.  A four-hour timer
  // gives a strict maximum of six automatic provider requests in a rolling
  // 24-hour period; administrators may still use the separately budgeted
  // protected Sync Now/Test controls when they need an immediate refresh.
  scheduledTimer = setInterval(() => { nextScheduledAt = new Date(Date.now() + intervalMs).toISOString(); syncGoogleReviews({ maxAttempts: 1 }).catch(() => {}); }, intervalMs); scheduledTimer.unref?.(); return getGoogleReviewsSyncStatus();
}
export async function startGoogleReviewsSync() { return restartGoogleReviewsSync(); }
