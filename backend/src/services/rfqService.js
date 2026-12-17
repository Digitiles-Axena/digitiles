const prisma = require('../config/prisma');

// Lazy expiry: called before reads, so no scheduled job is needed yet
exports.expireStale = async () => {
  const now = new Date();
  await prisma.quotation.updateMany({
    where: { status: 'SENT', validUntil: { lt: now } },
    data: { status: 'EXPIRED' },
  });
  await prisma.rfq.updateMany({
    where: { status: { in: ['OPEN', 'QUOTED'] }, expiresAt: { lt: now } },
    data: { status: 'EXPIRED' },
  });
};