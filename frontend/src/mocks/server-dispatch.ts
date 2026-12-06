/** Server-side mock dispatch: SSR pages call the same MSW handlers in-process (no network). */
import { getResponse } from 'msw';
import { handlers } from './handlers';

export async function dispatchMock(request: Request): Promise<Response> {
  const res = await getResponse(handlers, request);
  return (
    res ??
    new Response(
      JSON.stringify({ code: 'NOT_FOUND', message: { bn: 'এন্ডপয়েন্ট নেই।', en: 'No such endpoint.' } }),
      { status: 404, headers: { 'content-type': 'application/json' } },
    )
  );
}
