const prisma = require('../config/prisma');
const gemini = require('../services/geminiService');
const { parseRecommendBody, recommend } = require('../services/recommend');

// RECOMMEND_TEXTURES_ONLY=true limits suggestions to products with an approved texture. Off by default, so a
// young catalogue still gets suggestions; the visualizer draws the others as labelled illustrations.
const texturesOnly = () => process.env.RECOMMEND_TEXTURES_ONLY === 'true';

exports.recommend = async (req, res) => {
  const { error, data } = parseRecommendBody(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const result = await recommend(prisma, gemini, data, {
      texturesOnly: texturesOnly(),
      log: (msg) => console.warn(msg),
    });
    return res.json(result);
  } catch (err) {
    console.error('Recommendation failed:', err);
    return res.status(500).json({ error: 'Suggestions are not available right now. Please try again.' });
  }
};
