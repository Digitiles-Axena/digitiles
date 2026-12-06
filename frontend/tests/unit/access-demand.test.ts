import { describe, expect, it } from 'vitest';
import { approvedWorkspaces, guardWorkspace, resolveLanding } from '@/domain/access';
import {
  anonymise,
  daysOfCover,
  demandRow,
  MIN_COHORT,
  reorderSuggestion,
  stockoutRisk,
  velocity,
} from '@/domain/demand';

describe('role access', () => {
  const partnerPending = [
    { role: 'customer' as const, status: 'approved' as const },
    { role: 'partner' as const, status: 'pending' as const },
  ];
  it('opens only approved workspaces', () => {
    expect(approvedWorkspaces(partnerPending)).toEqual(['customer']);
    expect(approvedWorkspaces(partnerPending, 'suspended')).toEqual([]);
  });
  it('blocks pending, rejected and missing roles with a reason', () => {
    expect(guardWorkspace(partnerPending, 'partner')).toEqual({ allow: false, reason: 'pending' });
    expect(guardWorkspace(partnerPending, 'admin')).toEqual({ allow: false, reason: 'no_role' });
    expect(guardWorkspace(null, 'customer')).toEqual({ allow: false, reason: 'unauthenticated' });
    expect(guardWorkspace(partnerPending, 'customer')).toEqual({ allow: true });
  });
  it('routes login to the default workspace when several are approved', () => {
    const multi = [
      { role: 'partner' as const, status: 'approved' as const },
      { role: 'professional' as const, status: 'approved' as const },
    ];
    expect(resolveLanding(multi, 'professional')).toBe('/pro');
    expect(resolveLanding(multi, null)).toBe('/partner');
    expect(resolveLanding([{ role: 'professional' as const, status: 'rejected' as const }], null)).toBe(
      '/pro',
    );
  });
});

describe('demand forecasting', () => {
  it('averages daily sales over the window', () => {
    expect(velocity(Array(90).fill(2), 30)).toBe(2);
  });
  it('computes cover, risk and reorder', () => {
    expect(daysOfCover(100, 5)).toBe(20);
    expect(daysOfCover(100, 0)).toBe(Infinity);
    expect(stockoutRisk(5, 7)).toBe('high');
    expect(stockoutRisk(10, 7)).toBe('medium');
    expect(stockoutRisk(30, 7)).toBe('low');
    expect(reorderSuggestion(100, 5, 7, 30)).toBeGreaterThanOrEqual(0);
    const row = demandRow({ stockBoxes: 20, daily: Array(90).fill(4), leadTimeDays: 7 });
    expect(row.risk).toBe('high');
    expect(row.reorder).toBeGreaterThan(0);
  });
  it('suppresses market figures for small cohorts', () => {
    expect(anonymise(Array(MIN_COHORT - 1).fill(1), (c) => c.length)).toBeNull();
    expect(anonymise(Array(MIN_COHORT).fill(1), (c) => c.length)).toBe(MIN_COHORT);
  });
});
