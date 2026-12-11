require('dotenv').config();
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const roleApplicationRoutes = require('./routes/roleApplicationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const adminCatalogRoutes = require('./routes/adminCatalogRoutes');
const calculatorRoutes = require('./routes/calculatorRoutes');
const catalogRoutes = require('./routes/catalogRoutes');
const partnerListingRoutes = require('./routes/partnerListingRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const app = express();
const PORT = process.env.PORT || 5000;

// FRONTEND_URL may hold several origins separated by commas (e.g. localhost and the deployed site).
const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
app.use(
  cors({
    origin: allowedOrigins.length > 1 ? allowedOrigins : allowedOrigins[0],
  })
);
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'DigiTiles API is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/role-applications', roleApplicationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin', adminCatalogRoutes);
app.use('/api/calculator', calculatorRoutes);
app.use('/api/partner/listings', partnerListingRoutes);
app.use('/api', catalogRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

app.listen(PORT, (err) => {
  if (err) {
    console.error('Could not start server:', err.message);
    process.exit(1);
  }
  console.log(`Server running on http://localhost:${PORT}`);
});