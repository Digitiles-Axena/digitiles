'use client';
/** TanStack Query hooks wrapping src/services/* (components never call fetch). */
import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { catalogService, directoryService } from '@/services/catalog';
import {
  bookingService,
  cartService,
  orderService,
  projectService,
  rfqService,
  savedService,
} from '@/services/commerce';
import { meService } from '@/services/auth';
import { contentService } from '@/services/content';
import { calculatorService, type TileCalcRequest } from '@/services/calculator';
import type { ProductQuery } from '@/contracts';
import { useSession } from './use-session';

export const qk = {
  products: (q: ProductQuery) => ['products', q] as const,
  cart: ['cart'] as const,
  saved: ['saved'] as const,
  notifications: ['notifications'] as const,
};

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: catalogService.categories, staleTime: 600_000 });
export const useBrands = () =>
  useQuery({ queryKey: ['brands'], queryFn: catalogService.brands, staleTime: 600_000 });
export const useProducts = (
  q: ProductQuery,
  opts?: Partial<UseQueryOptions<Awaited<ReturnType<typeof catalogService.products>>>>,
) =>
  useQuery({
    queryKey: qk.products(q),
    queryFn: () => catalogService.products(q),
    placeholderData: (p) => p,
    ...opts,
  });
/**
 * Server-side tile quantity (POST /api/calculator/tiles). Disabled unless the live backend is on and `req` is set.
 * No placeholderData on purpose: keeping the previous answer while a new one loads would show the old box count
 * as "confirmed by the server" for inputs it was not computed from.
 */
export const useServerTileCalc = (req: TileCalcRequest | null) =>
  useQuery({
    queryKey: ['tile-calc', req] as const,
    queryFn: () => calculatorService.tiles(req as TileCalcRequest),
    enabled: calculatorService.live() && req !== null,
    staleTime: 60_000,
    retry: false,
  });
export const useHomepage = () => useQuery({ queryKey: ['homepage'], queryFn: contentService.homepage });

export function useCart() {
  const { signedIn } = useSession();
  return useQuery({ queryKey: qk.cart, queryFn: cartService.get, enabled: signedIn });
}
export function useSaved() {
  const { signedIn } = useSession();
  return useQuery({ queryKey: qk.saved, queryFn: savedService.list, enabled: signedIn });
}
export function useToggleSaved() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: savedService.toggle,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.saved }),
  });
}
export function useAddToCart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { productId: string; variantId: string; boxes: number }) =>
      cartService.add(v.productId, v.variantId, v.boxes),
    onSuccess: (d) => qc.setQueryData(qk.cart, d),
  });
}
export function useNotifications() {
  const { signedIn } = useSession();
  return useQuery({
    queryKey: qk.notifications,
    queryFn: meService.notifications,
    enabled: signedIn,
    refetchInterval: 60_000,
  });
}
export const useMyRfqs = () => useQuery({ queryKey: ['my-rfqs'], queryFn: () => rfqService.mine() });
export const useMyOrders = () => useQuery({ queryKey: ['my-orders'], queryFn: orderService.mine });
export const useMyBookings = () => useQuery({ queryKey: ['my-bookings'], queryFn: bookingService.mine });
export const useProjects = () => useQuery({ queryKey: ['projects'], queryFn: projectService.list });
export const usePartners = (q: Parameters<typeof directoryService.partners>[0]) =>
  useQuery({
    queryKey: ['partners', q],
    queryFn: () => directoryService.partners(q),
    placeholderData: (p) => p,
  });
export const useProfessionals = (q: Parameters<typeof directoryService.professionals>[0]) =>
  useQuery({
    queryKey: ['professionals', q],
    queryFn: () => directoryService.professionals(q),
    placeholderData: (p) => p,
  });
