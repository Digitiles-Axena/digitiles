import { describe, expect, it } from 'vitest';
import { Cart, Order } from '@/contracts';
import { mapCart, mapOrder } from '@/services/real/cart';

const item = (id: number, dealer: number, price: number, qty: number, problem: string | null = null) => ({
  id,
  listingId: 100 + id,
  quantityBoxes: qty,
  pricePerBox: price,
  lineTotal: price * qty,
  stockBoxes: 50,
  availability: 'IN_STOCK' as const,
  problem,
  product: { id: 10 + id, name: `Tile ${id}`, size: '600x600' },
  dealer: { id: dealer, username: `dealer${dealer}` },
});

describe('real cart mapping', () => {
  it('groups backend cart lines by dealer, in paisa, and keeps the cart item id for updates', () => {
    const cart = mapCart({
      items: [item(1, 7, 850.5, 2), item(2, 8, 1000, 1, 'Out of stock'), item(3, 7, 100, 3)],
      totalBoxes: 6,
      totalAmount: 850.5 * 2 + 1000 + 300,
      hasProblems: true,
    });
    expect(() => Cart.parse(cart)).not.toThrow();
    expect(cart.count).toBe(3);
    expect(cart.groups.map((g) => [g.partnerId, g.lines.length, g.totals.total])).toEqual([
      ['7', 2, 170100 + 30000],
      ['8', 1, 100000],
    ]);
    expect(cart.groups[0]!.lines[0]).toMatchObject({ variantId: 'ci-1', productId: '11', unitPrice: 85050 });
    expect(cart.groups[1]!.lines[0]!.available).toBe(false);
    expect(cart.totals.total).toBe(300100);
  });

  it('turns a backend order into the frontend order shape', () => {
    const o = mapOrder({
      id: 5,
      status: 'CONFIRMED',
      paymentMethod: 'COD',
      totalAmount: 1200,
      deliveryAddress: 'House 1, Road 2, Gulshan, Dhaka',
      phone: '01711111111',
      note: null,
      createdAt: '2026-12-13T10:00:00.000Z',
      items: [
        { id: 1, productName: 'Tile', quantityBoxes: 2, pricePerBox: 600, lineTotal: 1200, partnerId: 7 },
      ],
    });
    expect(() => Order.parse(o)).not.toThrow();
    expect(o).toMatchObject({ id: '5', status: 'confirmed', source: 'cart', partnerId: '7' });
    expect(o.totals.total).toBe(120000);
    expect(o.payment.method).toBe('cod');
  });
});
