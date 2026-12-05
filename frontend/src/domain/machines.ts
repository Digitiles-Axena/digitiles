import { createMachine } from './machine';
import type {
  RfqStatus,
  QuotationStatus,
  OrderStatus,
  ProductStatus,
  MembershipStatus,
  BookingStatus,
} from '@/contracts';

const t = <S extends string>(
  from: S,
  to: S,
  actors: Parameters<typeof createMachine>[2][number]['actors'],
  event: string,
) => ({ from, to, actors, event });

export const rfqMachine = createMachine<RfqStatus>(
  'rfq',
  ['draft', 'submitted', 'open', 'quoted', 'accepted', 'closed', 'expired'],
  [
    t('draft', 'submitted', ['customer'], 'submit'),
    t('submitted', 'open', ['system', 'admin'], 'route'),
    t('open', 'quoted', ['system'], 'first_quote'),
    t('quoted', 'accepted', ['customer'], 'accept'),
    t('open', 'closed', ['customer', 'admin'], 'close'),
    t('quoted', 'closed', ['customer', 'admin'], 'close'),
    t('open', 'expired', ['system'], 'expire'),
    t('quoted', 'expired', ['system'], 'expire'),
    t('accepted', 'closed', ['system'], 'close_after_accept'),
  ],
);

export const quotationMachine = createMachine<QuotationStatus>(
  'quotation',
  ['draft', 'sent', 'accepted', 'rejected', 'expired', 'superseded'],
  [
    t('draft', 'sent', ['partner'], 'send'),
    t('sent', 'accepted', ['customer'], 'accept'),
    t('sent', 'rejected', ['customer', 'system'], 'reject'),
    t('sent', 'expired', ['system'], 'expire'),
    t('sent', 'superseded', ['partner'], 'revise'),
  ],
);

export const orderMachine = createMachine<OrderStatus>(
  'order',
  [
    'placed',
    'confirmed',
    'preparing',
    'picked_up',
    'in_transit',
    'delivered',
    'cancelled',
    'return_requested',
    'issue_open',
    'refunded',
  ],
  [
    t('placed', 'confirmed', ['partner'], 'confirm'),
    t('confirmed', 'preparing', ['partner'], 'prepare'),
    t('preparing', 'picked_up', ['partner', 'transport'], 'hand_over'),
    t('picked_up', 'in_transit', ['partner', 'transport'], 'depart'),
    t('in_transit', 'delivered', ['partner', 'transport'], 'deliver'),
    t('placed', 'cancelled', ['customer', 'partner', 'admin'], 'cancel'),
    t('confirmed', 'cancelled', ['partner', 'admin'], 'cancel'),
    t('delivered', 'issue_open', ['customer'], 'open_issue'),
    t('delivered', 'return_requested', ['customer'], 'request_return'),
    t('issue_open', 'delivered', ['partner', 'admin'], 'resolve_issue'),
    t('issue_open', 'refunded', ['partner', 'admin'], 'refund'),
    t('return_requested', 'refunded', ['partner', 'admin'], 'refund'),
    t('return_requested', 'delivered', ['partner', 'admin'], 'reject_return'),
  ],
);

/** Ordered happy path, used by the tracking timeline. */
export const ORDER_FLOW: OrderStatus[] = [
  'placed',
  'confirmed',
  'preparing',
  'picked_up',
  'in_transit',
  'delivered',
];

export const productMachine = createMachine<ProductStatus>(
  'product',
  ['draft', 'submitted', 'in_review', 'published', 'rejected', 'needs_changes', 'unpublished', 'suspended'],
  [
    t('draft', 'submitted', ['partner'], 'submit'),
    t('needs_changes', 'submitted', ['partner'], 'resubmit'),
    t('rejected', 'draft', ['partner'], 'reopen'),
    t('submitted', 'in_review', ['admin', 'system'], 'start_review'),
    t('in_review', 'published', ['admin'], 'publish'),
    t('in_review', 'rejected', ['admin'], 'reject'),
    t('in_review', 'needs_changes', ['admin'], 'request_changes'),
    t('published', 'unpublished', ['partner', 'admin'], 'unpublish'),
    t('unpublished', 'submitted', ['partner'], 'resubmit'),
    t('published', 'suspended', ['admin'], 'suspend'),
    t('suspended', 'published', ['admin'], 'reinstate'),
  ],
);

export const membershipMachine = createMachine<MembershipStatus>(
  'role_membership',
  ['pending', 'approved', 'rejected', 'needs_info', 'suspended'],
  [
    t('pending', 'approved', ['admin'], 'approve'),
    t('pending', 'rejected', ['admin'], 'reject'),
    t('pending', 'needs_info', ['admin'], 'request_info'),
    t('needs_info', 'pending', ['customer', 'partner', 'professional'], 'resubmit'),
    t('approved', 'suspended', ['admin'], 'suspend'),
    t('suspended', 'approved', ['admin'], 'reinstate'),
  ],
);

export const bookingMachine = createMachine<BookingStatus>(
  'booking',
  ['requested', 'accepted', 'declined', 'scheduled', 'in_progress', 'completed', 'reviewed', 'cancelled'],
  [
    t('requested', 'accepted', ['professional'], 'accept'),
    t('requested', 'declined', ['professional'], 'decline'),
    t('requested', 'cancelled', ['customer'], 'cancel'),
    t('accepted', 'scheduled', ['professional', 'customer'], 'schedule'),
    t('accepted', 'cancelled', ['customer', 'professional'], 'cancel'),
    t('scheduled', 'in_progress', ['professional'], 'start'),
    t('scheduled', 'cancelled', ['customer', 'professional'], 'cancel'),
    t('in_progress', 'completed', ['professional'], 'complete'),
    t('completed', 'reviewed', ['customer'], 'review'),
  ],
);
