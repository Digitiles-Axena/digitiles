import { dispatchMock } from '@/mocks/server-dispatch';

/**
 * Demo/mock API route. Client fetches previously depended only on the MSW
 * service worker intercepting /mock-api; when it did not control the page
 * (first visit, private mode, stale SW) every client query 404'd on the
 * Worker (marketplace/search/assistant/calculator picker). Serving the same
 * handlers here makes those journeys work regardless of SW state.
 * Only active while mocks are enabled; state is in-memory demo data.
 */
export const dynamic = 'force-dynamic';

const enabled = process.env.NEXT_PUBLIC_USE_MOCKS !== 'false';

async function handle(req: Request) {
  if (!enabled) return new Response(null, { status: 404 });
  return dispatchMock(req);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
