import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

/**
 * Locale routing only. Workspace guards are NOT done here and never act as authorization:
 * layouts render the access-denied / redirect states from the session response, and the API re-checks every call.
 */
export default createMiddleware(routing);

export const config = {
  matcher: ['/((?!api|mock-api|_next|_vercel|design|mockServiceWorker\\.js|.*\\..*).*)'],
};
