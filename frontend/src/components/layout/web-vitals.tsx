'use client';
import { useReportWebVitals } from 'next/web-vitals';

/** Monitoring hooks — off by default (Section 14). Wire a reporter by setting NEXT_PUBLIC_ENABLE_WEB_VITALS=true. */
export function WebVitals() {
  useReportWebVitals((metric) => {
    if (process.env.NEXT_PUBLIC_ENABLE_WEB_VITALS !== 'true') return;
    // Replace with your analytics endpoint. No personal data is included in metrics.
    console.info('[web-vitals]', metric.name, Math.round(metric.value));
  });
  return null;
}
