export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL
  || (import.meta.env.DEV ? "http://localhost:5000/api" : "/api")
).replace(/\/+$/, "");

const publicResponseCache = new Map();
const inFlightPublicRequests = new Map();

function requestUrl(path) {
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

function publicCacheTtl(path) {
  if (/^\/products(?:\?|\/)/.test(path)) return 20_000;
  if (/^\/(?:settings|statistics)/.test(path)) return 60_000;
  return 45_000;
}

function abortError() {
  return new DOMException("The request was aborted.", "AbortError");
}

function forCaller(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return Promise.race([
    promise,
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(abortError()), { once: true })),
  ]);
}

export function invalidatePublicApiCache(path = "") {
  const normalizedPath = String(path || "");
  for (const key of publicResponseCache.keys()) {
    if (!normalizedPath || key.includes(normalizedPath)) publicResponseCache.delete(key);
  }
}

export function resolveMediaUrl(path) {
  if (!path) return "";
  if (path.startsWith("data:")) return path;
  const apiOrigin = /^https?:\/\//i.test(API_BASE_URL)
    ? new URL(API_BASE_URL).origin
    : window.location.origin;
  const mediaUrl = /^(?:https?:)?\/\//i.test(path)
    ? new URL(path, window.location.origin)
    : new URL(path.replace(/^\/+/, ""), `${apiOrigin}/`);

  // This stable bootstrap key bypasses legacy one-day browser entries once.
  // Express converts it to a content-hash URL, so unchanged media remains
  // immutable-cached and same-filename replacements get a new version.
  if (mediaUrl.origin === apiOrigin && mediaUrl.pathname.startsWith("/uploads/") && !mediaUrl.searchParams.has("v")) {
    mediaUrl.searchParams.set("media", "1");
  }
  return mediaUrl.href;
}

export async function apiRequest(path, options = {}) {
  const method = String(options.method || "GET").toUpperCase();
  const hasAuthorization = Boolean(options.headers?.Authorization || options.headers?.authorization);
  const cacheKey = `${method}:${requestUrl(path)}`;
  const canCache = method === "GET" && !hasAuthorization && options.cache !== "no-store";
  const cached = canCache ? publicResponseCache.get(cacheKey) : null;
  if (cached && cached.expiresAt > Date.now()) return forCaller(Promise.resolve(cached.payload), options.signal);
  if (cached) publicResponseCache.delete(cacheKey);

  const execute = async (attempt = 0) => {
    let response;
    try {
      response = await fetch(requestUrl(path), {
        ...options,
        // The shared request must remain usable if a single component unmounts.
        signal: undefined,
        headers: {
          Accept: "application/json",
          ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
          ...options.headers,
        },
      });
    } catch (error) {
      throw new Error("Unable to reach the store service. Check that the backend is running and try again.");
    }

    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await response.json() : null;
    const retryAfter = Math.max(0, Number(response.headers.get("retry-after") || 0));
    if (response.status === 429 && canCache && attempt === 0 && retryAfter > 0 && retryAfter <= 3) {
      await new Promise((resolve) => window.setTimeout(resolve, retryAfter * 1000));
      return execute(1);
    }
    if (!response.ok || payload?.success === false) {
      const error = new Error(payload?.message || `Store service request failed (${response.status}).`);
      error.status = response.status;
      error.retryAfter = retryAfter || undefined;
      throw error;
    }
    return payload;
  };

  const request = canCache
    ? (inFlightPublicRequests.get(cacheKey) || execute().then((payload) => {
      publicResponseCache.set(cacheKey, { payload, expiresAt: Date.now() + publicCacheTtl(path) });
      return payload;
    }).finally(() => inFlightPublicRequests.delete(cacheKey)))
    : execute();
  if (canCache && !inFlightPublicRequests.has(cacheKey)) inFlightPublicRequests.set(cacheKey, request);
  if (method !== "GET" && method !== "HEAD") invalidatePublicApiCache();
  return forCaller(request, options.signal);
}
