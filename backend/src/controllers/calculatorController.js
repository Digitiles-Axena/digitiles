const { calculateTiles } = require('../services/tileCalculator');

exports.tiles = (req, res) => {
  const { error, result } = calculateTiles(req.body);
  if (error) {
    return res.status(400).json({ error });
  }
  return res.json(result);
};