'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '@/services/admin';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Label } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';

export default function CatalogAdmin() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-catalog'], queryFn: adminService.catalog });
  const [brand, setBrand] = React.useState({ name: '', origin: '', verified: true });
  const [cat, setCat] = React.useState({ slug: '', nameBn: '', nameEn: '' });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-catalog'] });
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
  const err = addBrand.error ?? addCat.error;
  return (
    <Query q={q}>
      {(d) => (
        <div className="space-y-6">
          <PageHeader title={t('ws.catalog')} subtitle={t('admin.catalogSub')} />
          {err && <Alert tone="error">{err instanceof ApiError ? f.tx(err.text) : t('states.error')}</Alert>}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="mb-3 text-lg">{t('admin.categories')}</h2>
              <ul className="mb-4 space-y-1 text-base">
                {d.categories.map((c) => (
                  <li key={c.id} className="flex justify-between">
                    <span>{f.tx(c.name)}</span>
                    <span className="text-sm text-text-muted">{c.slug}</span>
                  </li>
                ))}
              </ul>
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
          </div>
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
        </div>
      )}
    </Query>
  );
}
