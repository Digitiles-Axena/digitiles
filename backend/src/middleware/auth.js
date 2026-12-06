const jwt = require('jsonwebtoken');

exports.authenticate = (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.sub, roles: payload.roles || [] };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

exports.requireRole = (...allowed) => (req, res, next) => {
  const ok = req.user.roles.some((r) => allowed.includes(r));
  if (!ok) {
    return res.status(403).json({ error: 'You do not have permission to do this' });
  }
  next();
};