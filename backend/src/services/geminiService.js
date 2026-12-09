let client;

async function getClient() {
    if (!client) {
        const { GoogleGenAI } = await import('@google/genai');
        client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }
    return client;
}

function withTimeout(promise, ms) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('AI request timed out')), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

exports.isConfigured = () =>
    Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL);

// Gemini 2.5 models accept `thinkingBudget: 0` to turn thinking off (faster, cheaper answers).
// Newer models (Gemini 3 and later) reject that setting with 400 INVALID_ARGUMENT, so they use their default.
exports.thinkingConfigFor = (model) =>
    /^gemini-2\.5-/.test(String(model || '').replace(/^models\//, ''))
        ? { thinkingConfig: { thinkingBudget: 0 } }
        : {};

exports.generateText = async ({ systemInstruction, prompt }) => {
    const ai = await getClient();
    const model = process.env.GEMINI_MODEL;
    const response = await withTimeout(
        ai.models.generateContent({
            model,
            contents: prompt,
            config: {
                systemInstruction,
                maxOutputTokens: 4096,
                temperature: 0.4,
                ...exports.thinkingConfigFor(model),
            },
        }),
        30000
    );
    const text = (response.text || '').trim();
    if (!text) {
        throw new Error('Empty AI response');
    }
    return text;
};