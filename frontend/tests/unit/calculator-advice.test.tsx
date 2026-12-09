import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Must be set before the app modules are imported: the real-API switch reads it at load time.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_REAL_API_URL = 'http://localhost:5000';
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/messages/en.json';
import { AiAdvice } from '@/components/calculator/ai-advice';
import { calculatorService } from '@/services/calculator';
import { setToken } from '@/services/real/token';

// providers.tsx boots the MSW service worker on import; there is no browser here.
vi.mock('@/mocks/browser', () => ({ worker: { start: async () => undefined } }));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...p}>
      {children}
    </a>
  ),
}));

type Call = { method: string; url: string; body: unknown; auth: string | null };
const calls: Call[] = [];
function stubBackend(routes: Record<string, (c: Call) => { status?: number; body: unknown }>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input).replace('http://localhost:5000/api', '');
      const method = init?.method ?? 'GET';
      const call: Call = {
        method,
        url,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
        auth: (init?.headers as Record<string, string>)?.Authorization ?? null,
      };
      calls.push(call);
      const key = Object.keys(routes).find((k) => `${method} ${url.split('?')[0]}` === k);
      if (!key) return new Response(JSON.stringify({ error: `no route ${method} ${url}` }), { status: 500 });
      const r = routes[key]!(call);
      return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
    }),
  );
}
const wrap = (ui: React.ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (node: React.ReactElement) => (
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Dhaka">
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
  const r = render(tree(ui));
  return { ...r, rerender: (node: React.ReactElement) => r.rerender(tree(node)) };
};

const me = { id: 1, username: 'tester', email: 'tester@example.test', roles: ['CUSTOMER'] };
const request = { areaSqft: 60, sqftPerBox: 15.5, wastagePercent: 10, tilesPerBox: 4 };
const calculation = {
  areaSqft: 60,
  wastagePercent: 10,
  totalSqftNeeded: 66,
  boxesNeeded: 5,
  totalSqftPurchased: 77.5,
  tilesNeeded: 20,
};

beforeEach(() => {
  calls.length = 0;
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AI advice on the calculator', () => {
  it('is on only when both the calculator and sign-in use the live backend', () => {
    expect(calculatorService.adviceLive()).toBe(true);
  });

  it('asks a signed-out user to sign in and sends nothing to the advice endpoint', async () => {
    stubBackend({});
    wrap(<AiAdvice request={request} />);
    const link = await screen.findByRole('link', { name: 'Sign in' });
    expect(link.getAttribute('href')).toBe('/login?next=/calculator');
    expect(screen.queryByTestId('calc-ai-ask')).toBeNull();
    expect(calls.filter((c) => c.url === '/calculator/advice')).toHaveLength(0);
  });

  it('sends room, surface, language and the numbers with the token, then shows the advice', async () => {
    setToken('tok');
    stubBackend({
      'GET /auth/me': () => ({ body: me }),
      'POST /calculator/advice': () => ({
        body: { calculation, advice: 'Use porcelain tiles.\nSeal the grout.', adviceError: null, language: 'en' },
      }),
    });
    const { rerender } = wrap(<AiAdvice request={request} />);
    const ask = await screen.findByTestId('calc-ai-ask');
    // Nothing is requested until the button is pressed (the backend allows 10 per hour).
    expect(calls.filter((c) => c.url === '/calculator/advice')).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Room type'), { target: { value: 'kitchen' } });
    fireEvent.change(screen.getByLabelText('Surface'), { target: { value: 'wall' } });
    fireEvent.click(ask);

    const answer = await screen.findByTestId('calc-ai-answer');
    expect(answer.textContent).toContain('Use porcelain tiles.');
    expect(answer.textContent).toContain('AI-generated advice');
    const call = calls.find((c) => c.url === '/calculator/advice')!;
    expect(call.method).toBe('POST');
    expect(call.auth).toBe('Bearer tok');
    expect(call.body).toEqual({ ...request, roomType: 'kitchen', surface: 'wall', language: 'en' });
    expect(screen.queryByTestId('calc-ai-stale')).toBeNull();

    // Changing the calculation marks the shown advice as out of date.
    rerender(<AiAdvice request={{ ...request, areaSqft: 80 }} />);
    expect(await screen.findByTestId('calc-ai-stale')).toBeTruthy();
  });

  it('shows "not available" when the backend has no advice (Gemini off or failing)', async () => {
    setToken('tok');
    stubBackend({
      'GET /auth/me': () => ({ body: me }),
      'POST /calculator/advice': () => ({
        body: {
          calculation,
          advice: null,
          adviceError: 'AI advice is not available right now. Your box calculation is still correct.',
          language: 'en',
        },
      }),
    });
    wrap(<AiAdvice request={request} />);
    fireEvent.click(await screen.findByTestId('calc-ai-ask'));
    const box = await screen.findByTestId('calc-ai-unavailable');
    expect(box.textContent).toContain('AI advice is not available right now');
    expect(screen.queryByTestId('calc-ai-answer')).toBeNull();
  });

  it('explains the hourly limit on a 429', async () => {
    setToken('tok');
    stubBackend({
      'GET /auth/me': () => ({ body: me }),
      'POST /calculator/advice': () => ({
        status: 429,
        body: { error: 'Too many advice requests. Please try again later.' },
      }),
    });
    wrap(<AiAdvice request={request} />);
    fireEvent.click(await screen.findByTestId('calc-ai-ask'));
    const err = await screen.findByTestId('calc-ai-error');
    expect(err.textContent).toContain('up to 10 times an hour');
  });

  it('keeps the button disabled while the calculation is incomplete', async () => {
    setToken('tok');
    stubBackend({ 'GET /auth/me': () => ({ body: me }) });
    wrap(<AiAdvice request={null} />);
    const ask = await screen.findByTestId('calc-ai-ask');
    expect((ask as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Complete the calculation above first.')).toBeTruthy();
  });
});
