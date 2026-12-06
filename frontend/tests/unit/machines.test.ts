import { describe, expect, it } from 'vitest';
import { TransitionError } from '@/domain/machine';
import {
  bookingMachine,
  membershipMachine,
  ORDER_FLOW,
  orderMachine,
  productMachine,
  quotationMachine,
  rfqMachine,
} from '@/domain/machines';

describe('state machines', () => {
  it('walks the order happy path as the partner', () => {
    for (let i = 0; i < ORDER_FLOW.length - 1; i++)
      expect(orderMachine.can(ORDER_FLOW[i], ORDER_FLOW[i + 1], 'partner')).toBe(true);
  });
  it('lets customers cancel only before confirmation', () => {
    expect(orderMachine.can('placed', 'cancelled', 'customer')).toBe(true);
    expect(orderMachine.can('confirmed', 'cancelled', 'customer')).toBe(false);
  });
  it('requires admin to publish a product; partners cannot self-publish', () => {
    expect(productMachine.can('in_review', 'published', 'admin')).toBe(true);
    expect(productMachine.can('draft', 'published', 'partner')).toBe(false);
    expect(productMachine.can('in_review', 'published', 'partner')).toBe(false);
  });
  it('only admins decide role applications', () => {
    expect(membershipMachine.next('pending', 'admin').sort()).toEqual(['approved', 'needs_info', 'rejected']);
    expect(membershipMachine.next('pending', 'partner')).toEqual([]);
  });
  it('lists the next booking actions per actor', () => {
    expect(bookingMachine.next('requested', 'professional').sort()).toEqual(['accepted', 'declined']);
    expect(bookingMachine.next('completed', 'customer')).toEqual(['reviewed']);
  });
  it('throws and produces audit entries', () => {
    expect(() =>
      orderMachine.transition('delivered', 'placed', 'partner', {
        actorId: 'u',
        actorName: 'U',
        objectId: 'o',
      }),
    ).toThrow(TransitionError);
    const r = orderMachine.transition('placed', 'confirmed', 'partner', {
      actorId: 'u',
      actorName: 'U',
      objectId: 'o',
    });
    expect(r.state).toBe('confirmed');
    expect(r.audit.objectId).toBe('o');
  });
  it('never allows editing a sent quotation in place (only superseding)', () => {
    expect(quotationMachine.next('sent', 'partner')).toContain('superseded');
    expect(quotationMachine.states).toContain('accepted');
    expect(rfqMachine.states.length).toBeGreaterThan(2);
  });
});
