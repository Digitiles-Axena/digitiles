exports.tiles = (req, res) => {
  const { areaSqft, lengthFt, widthFt, sqftPerBox, tilesPerBox, wastagePercent } = req.body || {};

  const area = areaSqft != null ? Number(areaSqft) : Number(lengthFt) * Number(widthFt);
  const perBox = Number(sqftPerBox);
  const wastage = wastagePercent != null ? Number(wastagePercent) : 10;

  if (!Number.isFinite(area) || area <= 0) {
    return res.status(400).json({ error: 'Provide areaSqft, or lengthFt and widthFt (positive numbers)' });
  }
  if (!Number.isFinite(perBox) || perBox <= 0) {
    return res.status(400).json({ error: 'sqftPerBox must be a positive number' });
  }
  if (!Number.isFinite(wastage) || wastage < 0 || wastage > 50) {
    return res.status(400).json({ error: 'wastagePercent must be between 0 and 50' });
  }

  const totalSqft = area * (1 + wastage / 100);
  const boxes = Math.ceil(totalSqft / perBox);
  const result = {
    areaSqft: Number(area.toFixed(2)),
    wastagePercent: wastage,
    totalSqftNeeded: Number(totalSqft.toFixed(2)),
    boxesNeeded: boxes,
    totalSqftPurchased: Number((boxes * perBox).toFixed(2)),
  };
  if (tilesPerBox) result.tilesNeeded = boxes * Number(tilesPerBox);

  return res.json(result);
};