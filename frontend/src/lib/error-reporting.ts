/** Error-reporting hook — off by default. Plug in a vendor SDK here; never send personal data. */
export function reportError(error: unknown, context?: Record<string, string>) {
  if (process.env.NEXT_PUBLIC_ENABLE_ERROR_REPORTING !== 'true') return;
  console.error('[error-report]', error, context);
}
