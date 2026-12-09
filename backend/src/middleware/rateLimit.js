exports.perUserLimit = ({ max, windowMs }) => {
  const hits = new Map();

  return (req, res, next) => {
    const key = req.user.id;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);

    if (recent.length >= max) {
      const retryAfter = Math.ceil((windowMs - (now - recent[0])) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Too many advice requests. Please try again later.' });
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
};