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

exports.generateText = async ({ systemInstruction, prompt }) => {
    const ai = await getClient();
    const response = await withTimeout(
        ai.models.generateContent({
            model: process.env.GEMINI_MODEL,
            contents: prompt,
            config: {
                systemInstruction,
                maxOutputTokens: 4096,
                temperature: 0.4,
                thinkingConfig: { thinkingBudget: 0 },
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