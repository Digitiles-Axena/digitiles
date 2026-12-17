// Rebuilds the order's status and total from its items
exports.recalcOrder = async (tx, orderId) => {
  const items = await tx.orderItem.findMany({ where: { orderId } });
  const active = items.filter((i) => i.status !== 'CANCELLED');

  let status;
  if (active.length === 0) status = 'CANCELLED';
  else if (active.every((i) => i.status === 'DELIVERED')) status = 'DELIVERED';
  else if (active.some((i) => i.status === 'CONFIRMED' || i.status === 'DELIVERED')) status = 'CONFIRMED';
  else status = 'PENDING';

  const snap = await tx.commercialSnapshot.findUnique({ where: { orderId } });
  // quote orders keep their agreed total; only a full cancellation zeroes it
  const total = snap
    ? (active.length === 0 ? 0 : undefined)
    : active.reduce((s, i) => s + Number(i.pricePerBox) * i.quantityBoxes, 0);

  return tx.order.update({
    where: { id: orderId },
    data: { status, ...(total !== undefined && { totalAmount: total }) },
    include: { items: true },
  });
};

// Cancels one item and puts its boxes back. Returns false if its status changed meanwhile.
exports.cancelItem = async (tx, item, allowedFrom) => {
  const res = await tx.orderItem.updateMany({
    where: { id: item.id, status: { in: allowedFrom } },
    data: { status: 'CANCELLED' },
  });
  if (res.count === 0) return false;

  if (item.listingId) {
    await tx.partnerProduct.update({
      where: { id: item.listingId },
      data: { stockBoxes: { increment: item.quantityBoxes }, availability: 'IN_STOCK' },
    });
  }
  return true;
};