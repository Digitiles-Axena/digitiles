'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { isReal } from '@/services/real/config';
import { LiveCatalogManager } from '@/components/admin/live-catalog-manager';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Label, Select } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';

const emptyProduct = { name: '', categoryId: '', brand: '', size: '', finish: '', sqftPerBox: '', sku: '' };

export default function CatalogAdmin() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-catalog'], queryFn: adminService.catalog });
  const [brand, setBrand] = React.useState({ name: '', origin: '', verified: true });
  const [cat, setCat] = React.useState({ slug: '', nameBn: '', nameEn: '' });
  const live = isReal('admin-catalog');
  const [prod, setProd] = React.useState(emptyProduct);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-catalog'] });
  const addProduct = useMutation({
    mutationFn: () => {
      const sqft = prod.sqftPerBox.trim() === '' ? null : Number(prod.sqftPerBox);
      return adminService.addProduct({
        name: prod.name.trim(),
        categoryId: Number(prod.categoryId),
        brand: prod.brand.trim() || null,
        size: prod.size.trim() || null,
        finish: prod.finish.trim() || null,
        sku: prod.sku.trim() || null,
        sqftPerBox: sqft !== null && Number.isFinite(sqft) && sqft > 0 ? sqft : null,
      });
    },
    onSuccess: () => {
      setProd(emptyProduct);
      // Marketplace and product lists read the same data, so refresh every cached query.
      void qc.invalidateQueries();
    },
  });
  const addBrand = useMutation({
    mutationFn: () => adminService.addBrand(brand),
    onSuccess: () => {
      setBrand({ name: '', origin: '', verified: true });
      void refresh();
    },
  });
  const addCat = useMutation({
    mutationFn: () => adminService.addCategory(cat),
    onSuccess: () => {
      setCat({ slug: '', nameBn: '', nameEn: '' });
      void refresh();
    },
  });
  const err = addBrand.error ?? addCat.error ?? addProduct.error;
  return (
    <Query q={q}>
      {(d) => (
        <div className="space-y-6">
          <PageHeader title={t('ws.catalog')} subtitle={t('admin.catalogSub')} />
          {err && <Alert tone="error">{err instanceof ApiError ? f.tx(err.text) : t('states.error')}</Alert>}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="mb-3 text-lg">{t('admin.categories')}</h2>
              {!live && (
                <ul className="mb-4 space-y-1 text-base">
                  {d.categories.map((c) => (
                    <li key={c.id} className="flex justify-between">
                      <span>{f.tx(c.name)}</span>
                      <span className="text-sm text-text-muted">{c.slug}</span>
                    </li>
                  ))}
                </ul>
              )}
              <form
                className="grid gap-2 sm:grid-cols-3 sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (/^[a-z0-9-]{3,}$/.test(cat.slug) && cat.nameBn && cat.nameEn) addCat.mutate();
                }}
              >
                <div>
                  <Label htmlFor="c-slug">Slug</Label>
                  <Input
                    id="c-slug"
                    value={cat.slug}
                    onChange={(e) => setCat({ ...cat, slug: e.target.value.toLowerCase() })}
                  />
                </div>
                <div>
                  <Label htmlFor="c-bn">{t('admin.nameBn')}</Label>
                  <Input
                    id="c-bn"
                    lang="bn"
                    value={cat.nameBn}
                    onChange={(e) => setCat({ ...cat, nameBn: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="c-en">{t('admin.nameEn')}</Label>
                  <Input
                    id="c-en"
                    value={cat.nameEn}
                    onChange={(e) => setCat({ ...cat, nameEn: e.target.value })}
                  />
                </div>
                <Button type="submit" loading={addCat.isPending} className="sm:col-span-3 sm:w-fit">
                  {t('admin.addCategory')}
                </Button>
              </form>
            </section>
            {live ? (
              <section className="card p-5">
                <h2 className="mb-3 text-lg">Add product</h2>
                <p className="mb-3 text-sm text-text-muted">
                  Brand is a text field on the product. The live backend has no separate brand records.
                </p>
                {addProduct.isSuccess && <Alert tone="success">Product created.</Alert>}
                <form
                  className="mt-3 grid gap-2 sm:grid-cols-2 sm:items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (prod.name.trim().length > 1 && prod.categoryId) addProduct.mutate();
                  }}
                >
                  <div className="sm:col-span-2">
                    <Label htmlFor="p-name">Name</Label>
                    <Input
                      id="p-name"
                      value={prod.name}
                      onChange={(e) => setProd({ ...prod, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="p-cat">Category</Label>
                    <Select
                      id="p-cat"
                      value={prod.categoryId}
                      onChange={(e) => setProd({ ...prod, categoryId: e.target.value })}
                    >
                      <option value="">Select a category</option>
                      {d.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {f.tx(c.name)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="p-brand">Brand</Label>
                    <Input
                      id="p-brand"
                      value={prod.brand}
                      onChange={(e) => setProd({ ...prod, brand: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="p-size">Size</Label>
                    <Input
                      id="p-size"
                      placeholder="300x600 mm"
                      value={prod.size}
                      onChange={(e) => setProd({ ...prod, size: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="p-finish">Finish</Label>
                    <Input
                      id="p-finish"
                      value={prod.finish}
                      onChange={(e) => setProd({ ...prod, finish: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="p-sqft">Sq.ft per box</Label>
                    <Input
                      id="p-sqft"
                      inputMode="decimal"
                      value={prod.sqftPerBox}
                      onChange={(e) => setProd({ ...prod, sqftPerBox: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="p-sku">SKU (optional, unique)</Label>
                    <Input
                      id="p-sku"
                      value={prod.sku}
                      onChange={(e) => setProd({ ...prod, sku: e.target.value })}
                    />
                  </div>
                  <Button type="submit" loading={addProduct.isPending} className="sm:col-span-2 sm:w-fit">
                    Add product
                  </Button>
                </form>
              </section>
            ) : (
              <section className="card p-5">
                <h2 className="mb-3 text-lg">{t('admin.brands')}</h2>
                <ul className="mb-4 space-y-1 text-base">
                  {d.brands.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-2">
                      <span>
                        {b.name} <span className="text-sm text-text-muted">({b.origin})</span>
                      </span>
                      {b.verified ? (
                        <Badge tone="verified" icon>
                          {t('trust.verified')}
                        </Badge>
                      ) : (
                        <Badge tone="pending">{t('status.pending')}</Badge>
                      )}
                    </li>
                  ))}
                </ul>
                <form
                  className="grid gap-2 sm:grid-cols-2 sm:items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (brand.name.trim().length > 1 && brand.origin.trim()) addBrand.mutate();
                  }}
                >
                  <div>
                    <Label htmlFor="b-name">{t('form.name')}</Label>
                    <Input
                      id="b-name"
                      value={brand.name}
                      onChange={(e) => setBrand({ ...brand, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="b-origin">{t('product.spec.origin')}</Label>
                    <Input
                      id="b-origin"
                      value={brand.origin}
                      onChange={(e) => setBrand({ ...brand, origin: e.target.value })}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-base">
                    <Checkbox
                      checked={brand.verified}
                      onCheckedChange={(c) => setBrand({ ...brand, verified: c === true })}
                    />
                    {t('admin.brandVerified')}
                  </label>
                  <Button type="submit" loading={addBrand.isPending} className="sm:w-fit">
                    {t('admin.addBrand')}
                  </Button>
                </form>
              </section>
            )}
          </div>
          {live && <LiveCatalogManager />}
          {!live && (
            <section className="card p-5">
              <h2 className="mb-3 text-lg">{t('admin.attributes')}</h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {d.attributes.map((a) => (
                  <li key={a.id} className="text-sm">
                    <span className="font-semibold">{f.tx(a.name)}</span>: {a.values.join(', ')}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Query>
  );
}
