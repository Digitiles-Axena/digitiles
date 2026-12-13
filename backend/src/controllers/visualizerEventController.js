const prisma = require('../config/prisma');
const { parseEventsBody, parseRange, recordEvents, visualizerStats } = require('../services/vizEvents');

// POST /api/visualizer/events: public. Sent as text/plain by the browser (no CORS preflight, works when the page is
// closing) or as JSON.
exports.record = async (req, res) => {
  const { error, data } = parseEventsBody(req.body);
  if (error) return res.status(400).json({ error });
  try {
    await recordEvents(prisma, data);
    return res.status(204).end();
  } catch (err) {
    console.error('Recording visualizer events failed:', err);
    return res.status(500).json({ error: 'Something went wrong' });
  }
};

exports.adminStats = async (req, res) => {
  const { error, data } = parseRange(req.query);
  if (error) return res.status(400).json({ error });
  try {
    const [stats, readyProducts, pendingAssets] = await Promise.all([
      visualizerStats(prisma, data),
      prisma.product.count({
        where: {
          widthMm: { not: null },
          lengthMm: { not: null },
          surfaces: { isEmpty: false },
          visualizerAssets: { some: { status: 'APPROVED', faces: { some: {} } } },
        },
      }),
      prisma.visualizerAsset.count({ where: { status: 'PENDING' } }),
    ]);
    return res.json({ ...stats, catalogue: { readyProducts, pendingAssets } });
  } catch (err) {
    console.error('Visualizer stats failed:', err);
    return res.status(500).json({ error: 'Something went wrong' });
  }
};

// Partners see their own listed products only, as counts: no sessions, no customers.
exports.partnerStats = async (req, res) => {
  const { error, data } = parseRange(req.query);
  if (error) return res.status(400).json({ error });
  try {
    const listings = await prisma.partnerProduct.findMany({
      where: { partnerId: Number(req.user.id) },
      select: { productId: true },
    });
    const productIds = [...new Set(listings.map((l) => l.productId))];
    const stats = await visualizerStats(prisma, { ...data, productIds });
    return res.json({ ...stats, listedProducts: productIds.length });
  } catch (err) {
    console.error('Partner visualizer stats failed:', err);
    return res.status(500).json({ error: 'Something went wrong' });
  }
};
