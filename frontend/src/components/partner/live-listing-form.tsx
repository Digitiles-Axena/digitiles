'use client';
import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogService } from '@/services/catalog';
import { realListings } from '@/services/real/listings';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { useRouter } from '@/i18n/navigation';
import { Query } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';

/**
 * Live backend only. In the backend a partner does not create products: an admin does, and the partner
 * lists an existing product at their own price (POST /api/partner/listings).
 */
export function LiveListingForm() {
  const f = useFormat();
  const qc = useQueryClient();
  const router = useRouter();
  const products = useQuery({
    queryKey: ['live-listing-products'],
    queryFn: () => catalogService.products({ page: 1, pageSize: 100 }),
  });
  const [productId, setProductId] = React.useState('');
  const [price, setPrice] = React.useState('');
  const [availability, setAvailability] = React.useState<'IN_STOCK' | 'OUT_OF_STOCK'>('IN_STOCK');
  const priceNum = Number(price);
  const valid = productId !== '' && Number.isFinite(priceNum) && priceNum > 0;
  const m = useMutation({
    mutationFn: () =>
      realListings.create({ productId: Number(productId), pricePerBox: priceNum, availability }),
    onSuccess: () => {
      void qc.invalidateQueries();
      router.push('/partner/products');
    },
  });
  return (
    <Query q={products}>
      {(d) => (
        <form
          className="card grid max-w-xl gap-3 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) m.mutate();
          }}
        >
          <p className="text-sm text-text-muted">
            Choose a product from the catalogue and set your price. New products are added by an admin.
          </p>
          {m.isError && (
            <Alert tone="error">
              {m.error instanceof ApiError ? f.tx(m.error.text) : 'Something went wrong.'}
            </Alert>
          )}
          {d.items.length === 0 && (
            <Alert tone="info">No products in the catalogue yet. Ask an admin to add one.</Alert>
          )}
          <div>
            <Label htmlFor="l-product">Product</Label>
            <Select id="l-product" value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">Select a product</option>
              {d.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {f.tx(p.name)}
                  {p.brand ? ` · ${p.brand}` : ''}
                  {p.size ? ` · ${p.size}` : ''}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="l-price">Price per box (৳)</Label>
            <Input
              id="l-price"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="l-avail">Availability</Label>
            <Select
              id="l-avail"
              value={availability}
              onChange={(e) => setAvailability(e.target.value as 'IN_STOCK' | 'OUT_OF_STOCK')}
            >
              <option value="IN_STOCK">In stock</option>
              <option value="OUT_OF_STOCK">Out of stock</option>
            </Select>
          </div>
          <Button type="submit" loading={m.isPending} disabled={!valid} className="w-fit">
            Add listing
          </Button>
        </form>
      )}
    </Query>
  );
}
