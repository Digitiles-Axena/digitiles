const { calculateTiles } = require('../services/tileCalculator');
const gemini = require('../services/geminiService');

const ROOM_TYPES = ['bathroom', 'kitchen', 'bedroom', 'living_room', 'balcony', 'outdoor', 'commercial'];
const SURFACES = ['floor', 'wall'];
const LANGUAGES = { en: 'English', bn: 'Bengali (Bangla)' };

const SYSTEM_INSTRUCTION = `You are a helpful assistant for DigiTiles, a tile and construction materials marketplace in Bangladesh.
Explain the right installation materials and tips for the tile job the user describes.
Rules:
- The quantities are already calculated. Use the numbers given and never recalculate or change them.
- Cover: suitable tile type for the room and surface, adhesive type, grout, waterproofing if relevant, spacers, and one or two practical tips.
- Do not invent prices or brand names.
- If anything depends on the building structure, tell the user to confirm with a qualified engineer or their dealer.
- Keep it under 200 words, as short plain-text lines.`;

exports.advice = async (req, res) => {
  const body = req.body || {};

  if (!ROOM_TYPES.includes(body.roomType)) {
    return res.status(400).json({ error: `roomType must be one of: ${ROOM_TYPES.join(', ')}` });
  }
  if (!SURFACES.includes(body.surface)) {
    return res.status(400).json({ error: `surface must be one of: ${SURFACES.join(', ')}` });
  }
  const language = body.language || 'en';
  if (!LANGUAGES[language]) {
    return res.status(400).json({ error: `language must be one of: ${Object.keys(LANGUAGES).join(', ')}` });
  }

  const { error, result: calculation } = calculateTiles(body);
  if (error) {
    return res.status(400).json({ error });
  }

  const respond = (advice, adviceError) =>
    res.json({ calculation, advice, adviceError, language });

  if (!gemini.isConfigured()) {
    console.warn('Gemini is not configured: set GEMINI_API_KEY and GEMINI_MODEL in .env');
    return respond(null, 'AI advice is not available right now. Your box calculation is still correct.');
  }

  const prompt = [
    `Room: ${body.roomType.replace('_', ' ')}`,
    `Surface: ${body.surface}`,
    `Area: ${calculation.areaSqft} sqft`,
    `Wastage allowance: ${calculation.wastagePercent}%`,
    `Boxes needed (already calculated): ${calculation.boxesNeeded}`,
    `Total sqft purchased: ${calculation.totalSqftPurchased}`,
    `Reply in ${LANGUAGES[language]}.`,
  ].join('\n');

  try {
    const text = await gemini.generateText({ systemInstruction: SYSTEM_INSTRUCTION, prompt });
    return respond(text, null);
  } catch (err) {
    console.error('Gemini request failed:', err.message);
    return respond(null, 'Advice is temporarily unavailable. Your box calculation is still correct.');
  }
};