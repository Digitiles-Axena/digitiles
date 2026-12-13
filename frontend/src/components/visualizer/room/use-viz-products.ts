'use client';
import * as React from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import type { ProductCard } from '@/contracts';
import { useProducts } from '@/hooks/use-api';
import { catalogService } from '@/services/catalog';
import { toVizProduct, type VizProduct } from './viz-products';

/** Products for the pickers: the floor and wall lists, plus a product asked for in the link or used by a saved design. */
export function useVizProducts(param: string | null, extraIds: readonly string[] = []) {
  const floor = useProducts({ pageSize: 48, category: 'floor-tiles' });
  const wall = useProducts({ pageSize: 48, category: 'wall-tiles' });
  const toList = (items: ProductCard[] | undefined) =>
    (items ?? []).map(toVizProduct).filter((p): p is VizProduct => p !== null);
  const floorList = React.useMemo(() => toList(floor.data?.items), [floor.data]);
  const wallList = React.useMemo(() => toList(wall.data?.items), [wall.data]);
  const listed = [...floorList, ...wallList].find((p) => p.card.id === param || p.card.slug === param);
  const loaded = !floor.isLoading && !wall.isLoading;
  const extra = useQuery({
    queryKey: ['viz-product', param],
    queryFn: () => catalogService.product(param!),
    enabled: !!param && loaded && !listed,
    retry: false,
  });
  const extraProduct = extra.data?.card ? toVizProduct(extra.data.card) : null;
  const known = new Set([...floorList, ...wallList].map((p) => p.card.id));
  const missing = loaded ? extraIds.filter((id) => !known.has(id)) : [];
  const used = useQueries({
    queries: missing.map((id) => ({
      queryKey: ['viz-product', id],
      queryFn: () => catalogService.product(id),
      retry: false,
    })),
  });
  const usedProducts = used.flatMap((q) => {
    const p = q.data?.card ? toVizProduct(q.data.card) : null;
    return p ? [p] : [];
  });
  const usedKey = usedProducts.map((p) => p.card.id).join();
  // Products loaded later, e.g. suggested ones that are not in the picker lists.
  const [remembered, setRemembered] = React.useState<VizProduct[]>([]);
  const remember = React.useCallback(
    (ps: VizProduct[]) =>
      setRemembered((old) => {
        const fresh = ps.filter((p) => !old.some((o) => o.card.id === p.card.id));
        return fresh.length ? [...old, ...fresh] : old;
      }),
    [],
  );
  const byId = React.useMemo(() => {
    const m = new Map<string, VizProduct>();
    for (const p of [...remembered, ...floorList, ...wallList, ...usedProducts]) m.set(p.card.id, p);
    if (extraProduct) m.set(extraProduct.card.id, extraProduct);
    return m;
  }, [floorList, wallList, extraProduct, usedKey, remembered]); // eslint-disable-line react-hooks/exhaustive-deps
  const requested = listed ?? extraProduct ?? null;
  const requestedIsWall = !!requested && wallList.some((p) => p.card.id === requested.card.id);
  return {
    floorList: extraProduct && !requestedIsWall ? [extraProduct, ...floorList] : floorList,
    wallList,
    productOf: (id: string) => byId.get(id),
    remember,
    requested,
    requestedIsWall,
    ready: loaded && (!param || !!listed || !extra.isLoading) && used.every((q) => !q.isLoading),
    error: floor.isError && wall.isError,
  };
}

export type VizProducts = ReturnType<typeof useVizProducts>;
