import { z } from 'zod';
import { AiAnswer, HomepageConfig, Post, paged } from '@/contracts';
import { api, OkSchema } from './http';

export const contentService = {
  homepage: () => api('/content/homepage', HomepageConfig),
  posts: (kind?: string) => api('/content/posts', paged(Post), { query: { kind } }),
  post: (slug: string) => api(`/content/posts/${slug}`, Post),
};
export const leadService = {
  create: (body: Record<string, unknown>) =>
    api('/leads', z.object({ ok: z.literal(true), id: z.string() }), { method: 'POST', body }),
  support: (body: Record<string, unknown>) =>
    api('/support', z.object({ ok: z.literal(true), ticket: z.string() }).passthrough(), {
      method: 'POST',
      body,
    }),
  newsletter: (email: string) => api('/newsletter', OkSchema, { method: 'POST', body: { email } }),
};
export const aiService = {
  ask: (question: string, locale: 'bn' | 'en') =>
    api('/ai/ask', AiAnswer, { method: 'POST', body: { question, locale } }),
};
export const devService = {
  settings: () => api('/dev/settings', z.object({ latencyMs: z.number(), failureRate: z.number() })),
  saveSettings: (body: { latencyMs?: number; failureRate?: number }) =>
    api('/dev/settings', z.object({ latencyMs: z.number(), failureRate: z.number() }), {
      method: 'PUT',
      body,
    }),
  reset: () => api('/dev/reset', OkSchema, { method: 'POST' }),
};
