'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth';
import type { Session, Workspace } from '@/contracts';

export const SESSION_KEY = ['session'] as const;

export function useSession() {
  const q = useQuery({
    queryKey: SESSION_KEY,
    queryFn: authService.session,
    staleTime: 60_000,
    retry: false,
  });
  const session: Session | null = q.data?.session ?? null;
  return {
    ...q,
    session,
    signedIn: !!session && !session.mfaPending,
    has: (ws: Workspace) => !!session?.workspaces.includes(ws),
    membership: (ws: Workspace) => session?.roles.find((r) => r.role === ws) ?? null,
  };
}

export function useRefreshSession() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}
