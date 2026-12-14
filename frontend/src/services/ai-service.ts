/**
 * DigiTiles FastAPI AI service client.
 * Set NEXT_PUBLIC_AI_SERVICE_URL (e.g. https://ai.digitiles.example) at build time.
 * Empty = AI service not connected; callers must show that honestly, not fake results.
 * Live AR / 3D stay in the browser (WebXR + React Three Fiber at /visualizer);
 * this service supplies scene config, calculator, RAG, image match and role tools.
 */
export const AI_SERVICE_URL = process.env.NEXT_PUBLIC_AI_SERVICE_URL || '';

export async function aiPost<T>(path: string, body: unknown): Promise<T> {
  if (!AI_SERVICE_URL) throw new Error('AI service is not connected yet');
  const res = await fetch(`${AI_SERVICE_URL.replace(/\/$/, '')}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`AI service error ${res.status}`);
  return res.json() as Promise<T>;
}

export const aiCalculator = (body: unknown) => aiPost('/v1/calculator/advice', body);
export const aiAssistant = (body: unknown) => aiPost('/v1/assistant/ask', body);
export const aiScene = (body: unknown) => aiPost('/v1/visualizer/scene', body);
export const aiImageMatch = (body: unknown) => aiPost('/v1/image-search/match', body);
