require('dotenv').config();
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const roleApplicationRoutes = require('./routes/roleApplicationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const adminSystemRoutes = require('./routes/adminSystemRoutes');
const adminCatalogRoutes = require('./routes/adminCatalogRoutes');
const adminVisualizerRoutes = require('./routes/adminVisualizerRoutes');
const calculatorRoutes = require('./routes/calculatorRoutes');
const catalogRoutes = require('./routes/catalogRoutes');
const partnerListingRoutes = require('./routes/partnerListingRoutes');
const partnerVisualizerRoutes = require('./routes/partnerVisualizerRoutes');
const visualizerRoutes = require('./routes/visualizerRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const designRoutes = require('./routes/designRoutes');
const sharedRoutes = require('./routes/sharedRoutes');
const visualizerStatsRoutes = require('./routes/visualizerStatsRoutes');
const partnerOrderRoutes = require('./routes/partnerOrderRoutes');
const rfqRoutes = require('./routes/rfqRoutes');
const quotationRoutes = require('./routes/quotationRoutes');
const partnerRfqRoutes = require('./routes/partnerRfqRoutes');
const app = express();

// Behind a proxy or load balancer, TRUST_PROXY (e.g. 1 for one proxy hop) makes req.ip the client's address, which the
// public per-IP limits use. Leave it unset when the API is reached directly.
if (process.env.TRUST_PROXY) {
  const v = process.env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(v) ? Number(v) : v === 'true' ? true : v);
}

app.disable('x-powered-by');

// Security headers on every response. The API only returns JSON, so nothing may frame it, sniff it or run it.
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-site',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  });
  next();
});

// FRONTEND_URL may hold several origins separated by commas (e.g. localhost and the deployed site). Only these exact
// origins may call the API from a browser; with none configured, no cross-origin browser call is allowed (never "*").
const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
app.use(
  cors({
    origin: (origin, done) => done(null, !!origin && allowedOrigins.includes(origin)),
  })
);
// Saved designs carry the photo marks (detected areas as run lengths), so they get a larger limit. A parsed body is
// skipped by the general parser below.
app.use('/api/designs', express.json({ limit: '1mb' }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'DigiTiles API is running' });
});

// Auth/admin responses carry tokens and account data: never cache them.
app.use('/api/auth', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, authRoutes);
app.use('/api/role-applications', roleApplicationRoutes);
app.use('/api/admin', adminSystemRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin', adminCatalogRoutes);
app.use('/api/admin/visualizer-assets', adminVisualizerRoutes);
app.use('/api/admin/visualizer', visualizerStatsRoutes.admin);
app.use('/api/calculator', calculatorRoutes);
app.use('/api/partner/listings', partnerListingRoutes);
app.use('/api/partner/visualizer-assets', partnerVisualizerRoutes);
app.use('/api/partner/analytics', visualizerStatsRoutes.partner);
app.use('/api/visualizer', visualizerRoutes);
app.use('/api', catalogRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/designs', designRoutes);
app.use('/api/shared', sharedRoutes);
app.use('/api/partner/orders', partnerOrderRoutes);
app.use('/api/rfqs', rfqRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/partner', partnerRfqRoutes);
app.use((err, req, res, next) => {
  // Body parser errors are the client's: a body over the limit, or JSON that does not parse.
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The body is not valid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

module.exports = app;
