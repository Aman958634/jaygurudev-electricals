import rateLimit from 'express-rate-limit';

function integerEnvironment(name, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const rawValue = process.env[name];
  if (rawValue === undefined || rawValue === '') return fallback;
  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

function limiterMessage(req, res, next, options) {
  const resetTime = req.rateLimit?.resetTime instanceof Date ? req.rateLimit.resetTime.getTime() : 0;
  const retryAfterSeconds = resetTime > Date.now()
    ? Math.max(1, Math.ceil((resetTime - Date.now()) / 1000))
    : Math.max(1, Math.ceil(options.windowMs / 1000));
  res.setHeader('Retry-After', String(retryAfterSeconds));
  return res.status(429).json({ success: false, message: 'Too many requests. Please try again later.' });
}

function createLimiter({ windowName, maxName, defaultWindowMs, defaultMax, skip }) {
  const windowMs = integerEnvironment(windowName, defaultWindowMs, { min: 1000, max: 86_400_000 });
  const max = integerEnvironment(maxName, defaultMax, { min: 1, max: 100_000 });
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip,
    handler: limiterMessage,
  });
}

const isReadOnly = (req) => req.method === 'GET' || req.method === 'HEAD';
const isVerifiedAdmin = (req) => Boolean(req.admin);

// Public catalogue reads are intentionally independent from authentication and
// submission limits. A normal homepage load fans out to several API resources.
export const publicReadLimiter = createLimiter({
  windowName: 'PUBLIC_READ_RATE_LIMIT_WINDOW_MS',
  maxName: 'PUBLIC_READ_RATE_LIMIT_MAX',
  defaultWindowMs: 15 * 60 * 1000,
  defaultMax: 900,
  skip: (req) => !isReadOnly(req) || isVerifiedAdmin(req),
});

// Keep a modest protection for malformed or unauthenticated write attempts.
// Login and enquiries below retain their tighter dedicated limits.
export const publicMutationLimiter = createLimiter({
  windowName: 'PUBLIC_MUTATION_RATE_LIMIT_WINDOW_MS',
  maxName: 'PUBLIC_MUTATION_RATE_LIMIT_MAX',
  defaultWindowMs: 15 * 60 * 1000,
  defaultMax: 30,
  skip: (req) => isReadOnly(req) || isVerifiedAdmin(req) || req.path === '/admin/login' || req.path === '/enquiries',
});

export function createLoginLimiter() {
  return createLimiter({
    windowName: 'AUTH_RATE_LIMIT_WINDOW_MS',
    maxName: 'AUTH_RATE_LIMIT_MAX',
    defaultWindowMs: 15 * 60 * 1000,
    defaultMax: 10,
    skip: () => false,
  });
}

export function createEnquiryLimiter() {
  return createLimiter({
    windowName: 'ENQUIRY_RATE_LIMIT_WINDOW_MS',
    maxName: 'ENQUIRY_RATE_LIMIT_MAX',
    defaultWindowMs: 15 * 60 * 1000,
    defaultMax: 10,
    skip: (req) => isVerifiedAdmin(req),
  });
}
