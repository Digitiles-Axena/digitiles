require('dotenv').config();

// Refuse to start with a missing or guessable signing secret: anyone who knows it can mint tokens for any account,
// admins included.
const PLACEHOLDER_SECRETS = new Set(['change-me-to-a-long-random-string', 'secret', 'test-secret']);
const secret = process.env.JWT_SECRET || '';
if (secret.length < 32 || PLACEHOLDER_SECRETS.has(secret)) {
  console.error(
    'JWT_SECRET must be set to a random value of at least 32 characters. Generate one with:\n' +
      '  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"'
  );
  process.exit(1);
}
if (!process.env.FRONTEND_URL) {
  console.warn('FRONTEND_URL is empty: browsers on other origins cannot call this API.');
}

// Demo credentials must never be live in production.
if (process.env.NODE_ENV === 'production' && (process.env.DEMO_MODE === 'true' || process.env.ENABLE_DEMO_LOGIN === 'true')) {
  console.error('DEMO_MODE/ENABLE_DEMO_LOGIN must not be enabled in production.');
  process.exit(1);
}

const app = require('./app');

const PORT = process.env.PORT || 5000;

app.listen(PORT, (err) => {
  if (err) {
    console.error('Could not start server:', err.message);
    process.exit(1);
  }
  console.log(`Server running on http://localhost:${PORT}`);
});
