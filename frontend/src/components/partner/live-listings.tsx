'use client';
import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Grid3x3, Pencil, Plus, Trash2 } from 'lucide-react';
import { realListings, type BackendMyListing } from '@/services/real/listings';
import { listingPatch } from '@/services/real/patches';
import { ApiError } from '@/services/http';
import { Link } from '@/i18n/navigation';
import { PageHeader, DataTable } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { ConfirmDelete } from '@/components/domain/confirm-delete';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';
import { isReal } from '@/services/real/config';
import { PartnerVisualizerPanel } from '@/components/visualizer/assets/partner-panel';

const reason = (e: unknown) => (e instanceof ApiError ? e.text.en : 'Something went wrong. Try again.');
type Availability = 'IN_STOCK' | 'OUT_OF_STOCK';

/** Live backend: the dealer's own listings with edit (price, availability) and delete. */
export function LiveListings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['live-listings'], queryFn: realListings.raw });
  const [editing, setEditing] = React.useState<BackendMyListing | null>(null);
  const [deleting, setDeleting] = React.useState<BackendMyListing | null>(null);
  const [textures, setTextures] = React.useState<BackendMyListing | null>(null);
  const done = () => void qc.invalidateQueries();
  const del = useMutation({
    mutationFn: (id: number) => realListings.remove(id),
    onSuccess: () => {
      setDeleting(null);
      done();
    },
  });
  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Your listings. Set your own price and availability for products in the catalogue."
        actions={
          <Button asChild>
            <Link href="/partner/products/new">
              <Plus />
              Add listing
            </Link>
          </Button>
        }
      />
      <Query
        q={q}
        isEmpty={(d) => d.length === 0}
        empty={
          <EmptyState
            title="No listings yet"
            action={
              <Button asChild>
                <Link href="/partner/products/new">Add listing</Link>
              </Button>
            }
          />
        }
      >
        {(rows) => (
          <DataTable
            rows={rows}
            rowKey={(r) => String(r.id)}
            caption="Listings"
            columns={[
              {
                key: 'name',
                header: 'Product',
                cell: (r) => (
                  <span>
                    <span className="font-semibold">{r.product.name}</span>
                    <span className="block text-sm text-text-muted">
                      {[r.product.brand, r.product.size, r.product.finish].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                ),
              },
              { key: 'price', header: 'Price per box', cell: (r) => `৳${r.pricePerBox}` },
              {
                key: 'avail',
                header: 'Availability',
                cell: (r) =>
                  r.availability === 'IN_STOCK' ? (
                    <Badge tone="verified">In stock</Badge>
                  ) : (
                    <Badge tone="pending">Out of stock</Badge>
                  ),
              },
              {
                key: 'actions',
                header: '',
                cell: (r) => (
                  <span className="flex justify-end gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>
                      <Pencil />
                      Edit
                    </Button>
                    {isReal('visualizer') && (
                      <Button size="sm" variant="secondary" onClick={() => setTextures(r)}>
                        <Grid3x3 />
                        Textures
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleting(r)}
                      aria-label="Delete listing"
                    >
                      <Trash2 />
                    </Button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Query>
      {textures && (
        <Dialog open onOpenChange={(o) => !o && setTextures(null)}>
          <DialogContent title={`Visualizer textures: ${textures.product.name}`} className="max-w-4xl">
            <PartnerVisualizerPanel
              product={{
                id: String(textures.productId),
                name: textures.product.name,
                size: textures.product.size,
                finish: textures.product.finish,
              }}
            />
          </DialogContent>
        </Dialog>
      )}
      {editing && (
        <EditListing key={editing.id} listing={editing} onClose={() => setEditing(null)} onSaved={done} />
      )}
      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(o) => {
          if (!o) {
            setDeleting(null);
            del.reset();
          }
        }}
        title="Delete listing"
        message={
          deleting
            ? `Remove your listing of “${deleting.product.name}”? The product stays in the catalogue.`
            : ''
        }
        error={del.isError ? reason(del.error) : null}
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}

function EditListing({
  listing,
  onClose,
  onSaved,
}: {
  listing: BackendMyListing;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [price, setPrice] = React.useState(String(listing.pricePerBox));
  const [avail, setAvail] = React.useState<Availability>(listing.availability);
  const [localError, setLocalError] = React.useState<string | null>(null);
  const save = useMutation({
    mutationFn: (patch: { pricePerBox?: number; availability?: Availability }) =>
      realListings.update(listing.id, patch),
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { patch, error } = listingPatch(listing, price, avail);
    if (error) return setLocalError(error);
    setLocalError(null);
    if (Object.keys(patch).length === 0) return onClose(); // nothing changed: the backend would answer 400
    save.mutate(patch);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Edit listing" description={listing.product.name}>
        <form className="grid gap-3" onSubmit={submit}>
          {(localError || save.isError) && <Alert tone="error">{localError ?? reason(save.error)}</Alert>}
          <div>
            <Label htmlFor="e-price">Price per box (৳)</Label>
            <Input
              id="e-price"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="e-avail">Availability</Label>
            <Select id="e-avail" value={avail} onChange={(e) => setAvail(e.target.value as Availability)}>
              <option value="IN_STOCK">In stock</option>
              <option value="OUT_OF_STOCK">Out of stock</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
