'use client';
import * as React from 'react';
import { trackViz } from '@/lib/viz-events';

/**
 * Counts the products shown on the customer's surfaces as "tried" (once per session each). Products the visualizer
 * picked by itself to start with (`auto`) are left out, so the first product of a list is not counted for every
 * visitor; a product asked for in the link, chosen in a picker or applied from a suggestion counts.
 */
export function useTryEvents(
  ids: readonly (string | null | undefined)[],
  active: boolean,
  auto: ReadonlySet<string> = EMPTY,
): void {
  const key = ids.join();
  React.useEffect(() => {
    if (!active) return;
    trackViz(
      'TRY',
      ids.filter((id): id is string => !!id && !auto.has(id)),
    );
  }, [key, active]); // eslint-disable-line react-hooks/exhaustive-deps
}

const EMPTY: ReadonlySet<string> = new Set();
