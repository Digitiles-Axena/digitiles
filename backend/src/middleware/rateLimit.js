// In-memory limits: they reset when the server restarts and are not shared between server instances.
// Fine for one backend instance; move to a shared store (e.g. Redis) before running several.

const MAX_KEYS = 10000;

/** A sliding-window limit of `max` requests per `windowMs` for each key that `keyOf(req)` returns. */
function limit({ keyOf, max, windowMs, message }) {
  const hits = new Map();

  return (req, res, next) => {
    const key = keyOf(req);
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);

    if (recent.length >= max) {
      const retryAfter = Math.ceil((windowMs - (now - recent[0])) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: message });
    }

    recent.push(now);
    hits.set(key, recent);
    // Public limits see many keys: drop the ones whose window has passed, so memory stays bounded.
    if (hits.size > MAX_KEYS) {
      for (const [k, times] of hits) if (now - times[times.length - 1] >= windowMs) hits.delete(k);
    }
    next();
  };
}

exports.limit = limit;

exports.perUserLimit = ({ max, windowMs, message = 'Too many advice requests. Please try again later.' }) =>
  limit({ keyOf: (req) => req.user.id, max, windowMs, message });

// By client IP. Behind a proxy or load balancer, set TRUST_PROXY so req.ip is the client's address and not the
// proxy's (otherwise every visitor shares one limit).
exports.perIpLimit = ({ max, windowMs, message = 'Too many requests. Please try again later.' }) =>
  limit({ keyOf: (req) => req.ip || 'unknown', max, windowMs, message });
