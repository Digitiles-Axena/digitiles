'use client';
import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { StyleTag, TileColour } from '@/contracts';
import { realAdminCatalog } from '@/services/real/admin-catalog';
import { categoryPatch, productPatch, productToForm, type ProductForm } from '@/services/real/patches';
import type { BackendCategory, BackendProduct } from '@/services/real/schemas';
import { ApiError } from '@/services/http';
import { Query } from '@/components/domain/states';
import { ConfirmDelete } from '@/components/domain/confirm-delete';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert } from '@/components/ui/feedback';

const reason = (e: unknown) => (e instanceof ApiError ? e.text.en : 'Something went wrong. Try again.');

/** Live backend: edit and delete categories and products (admin only; the backend enforces it). */
export function LiveCatalogManager() {
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ['live-admin-categories'], queryFn: realAdminCatalog.rawCategories });
  const prods = useQuery({ queryKey: ['live-admin-products'], queryFn: realAdminCatalog.rawProducts });
  const done = () => void qc.invalidateQueries();

  const [editCat, setEditCat] = React.useState<BackendCategory | null>(null);
  const [delCat, setDelCat] = React.useState<BackendCategory | null>(null);
  const [editProd, setEditProd] = React.useState<BackendProduct | null>(null);
  const [delProd, setDelProd] = React.useState<BackendProduct | null>(null);

  const removeCat = useMutation({
    mutationFn: (id: number) => realAdminCatalog.deleteCategory(id),
    onSuccess: () => {
      setDelCat(null);
      done();
    },
  });
  const removeProd = useMutation({
    mutationFn: (id: number) => realAdminCatalog.deleteProduct(id),
    onSuccess: () => {
      setDelProd(null);
      done();
    },
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5">
        <h2 className="mb-3 text-lg">Manage categories</h2>
        <Query
          q={cats}
          isEmpty={(d) => d.length === 0}
          empty={<p className="text-sm text-text-muted">No categories yet.</p>}
        >
          {(rows) => (
            <ul className="divide-y divide-border">
              {rows.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block font-semibold">{c.name}</span>
                    {c.description && (
                      <span className="block truncate text-sm text-text-muted">{c.description}</span>
                    )}
                  </span>
                  <span className="flex shrink-0 gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditCat(c)}>
                      <Pencil />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDelCat(c)}
                      aria-label={`Delete ${c.name}`}
                    >
                      <Trash2 />
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Query>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 text-lg">Manage products</h2>
        <Query
          q={prods}
          isEmpty={(d) => d.length === 0}
          empty={<p className="text-sm text-text-muted">No products yet.</p>}
        >
          {(rows) => (
            <ul className="divide-y divide-border">
              {rows.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block truncate text-sm text-text-muted">
                      {[p.category?.name, p.brand, p.size, `${p.listings.length} listing(s)`]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="flex shrink-0 gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditProd(p)}>
                      <Pencil />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDelProd(p)}
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 />
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Query>
      </section>

      {editCat && (
        <EditCategory key={editCat.id} category={editCat} onClose={() => setEditCat(null)} onSaved={done} />
      )}
      {editProd && cats.data && (
        <EditProduct
          key={editProd.id}
          product={editProd}
          categories={cats.data}
          onClose={() => setEditProd(null)}
          onSaved={done}
        />
      )}

      <ConfirmDelete
        open={!!delCat}
        onOpenChange={(o) => {
          if (!o) {
            setDelCat(null);
            removeCat.reset();
          }
        }}
        title="Delete category"
        message={
          delCat
            ? `Delete the category “${delCat.name}”? A category that still has products cannot be deleted.`
            : ''
        }
        error={removeCat.isError ? reason(removeCat.error) : null}
        pending={removeCat.isPending}
        onConfirm={() => delCat && removeCat.mutate(delCat.id)}
      />
      <ConfirmDelete
        open={!!delProd}
        onOpenChange={(o) => {
          if (!o) {
            setDelProd(null);
            removeProd.reset();
          }
        }}
        title="Delete product"
        message={
          delProd
            ? `Delete “${delProd.name}”? This also deletes its ${delProd.listings.length} dealer listing(s) and cannot be undone.`
            : ''
        }
        error={removeProd.isError ? reason(removeProd.error) : null}
        pending={removeProd.isPending}
        onConfirm={() => delProd && removeProd.mutate(delProd.id)}
      />
    </div>
  );
}

function EditCategory({
  category,
  onClose,
  onSaved,
}: {
  category: BackendCategory;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState(category.name);
  const [description, setDescription] = React.useState(category.description ?? '');
  const [localError, setLocalError] = React.useState<string | null>(null);
  const save = useMutation({
    mutationFn: (patch: Parameters<typeof realAdminCatalog.updateCategory>[1]) =>
      realAdminCatalog.updateCategory(category.id, patch),
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { patch, error } = categoryPatch(category, name, description);
    if (error) return setLocalError(error);
    setLocalError(null);
    if (Object.keys(patch).length === 0) return onClose();
    save.mutate(patch);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Edit category" description={category.name}>
        <form className="grid gap-3" onSubmit={submit}>
          {(localError || save.isError) && <Alert tone="error">{localError ?? reason(save.error)}</Alert>}
          <div>
            <Label htmlFor="ec-name">Name</Label>
            <Input id="ec-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ec-desc">Description</Label>
            <Input id="ec-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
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

function EditProduct({
  product,
  categories,
  onClose,
  onSaved,
}: {
  product: BackendProduct;
  categories: BackendCategory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState<ProductForm>(productToForm(product));
  const [localError, setLocalError] = React.useState<string | null>(null);
  const set = (k: keyof ProductForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });
  const save = useMutation({
    mutationFn: (patch: Parameters<typeof realAdminCatalog.updateProduct>[1]) =>
      realAdminCatalog.updateProduct(product.id, patch),
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { patch, error } = productPatch(product, form);
    if (error) return setLocalError(error);
    setLocalError(null);
    if (Object.keys(patch).length === 0) return onClose();
    save.mutate(patch);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Edit product" description={product.name}>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
          {(localError || save.isError) && (
            <div className="sm:col-span-2">
              <Alert tone="error">{localError ?? reason(save.error)}</Alert>
            </div>
          )}
          <div className="sm:col-span-2">
            <Label htmlFor="ep-name">Name</Label>
            <Input id="ep-name" value={form.name} onChange={set('name')} />
          </div>
          <div>
            <Label htmlFor="ep-cat">Category</Label>
            <Select id="ep-cat" value={form.categoryId} onChange={set('categoryId')}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ep-brand">Brand</Label>
            <Input id="ep-brand" value={form.brand} onChange={set('brand')} />
          </div>
          <div>
            <Label htmlFor="ep-size">Size</Label>
            <Input id="ep-size" value={form.size} onChange={set('size')} />
          </div>
          <div>
            <Label htmlFor="ep-finish">Finish</Label>
            <Input id="ep-finish" value={form.finish} onChange={set('finish')} />
          </div>
          <div>
            <Label htmlFor="ep-sqft">Sq.ft per box</Label>
            <Input id="ep-sqft" inputMode="decimal" value={form.sqftPerBox} onChange={set('sqftPerBox')} />
          </div>
          <div>
            <Label htmlFor="ep-sku">SKU (unique)</Label>
            <Input id="ep-sku" value={form.sku} onChange={set('sku')} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="ep-desc">Description</Label>
            <Input id="ep-desc" value={form.description} onChange={set('description')} />
          </div>
          <div>
            <Label htmlFor="ep-colour">Colour</Label>
            <Input id="ep-colour" list="ep-colours" value={form.colour} onChange={set('colour')} />
            <datalist id="ep-colours">
              {TileColour.options.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div>
            <Label htmlFor="ep-pattern">Pattern</Label>
            <Input
              id="ep-pattern"
              placeholder="marble, wood, stone…"
              value={form.pattern}
              onChange={set('pattern')}
            />
          </div>
          <fieldset className="sm:col-span-2">
            <legend className="mb-1 text-sm font-semibold">
              Style tags (used by visualizer suggestions)
            </legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {StyleTag.options.map((tag) => (
                <label key={tag} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.styleTags.includes(tag)}
                    onCheckedChange={(on) =>
                      setForm({
                        ...form,
                        styleTags: on ? [...form.styleTags, tag] : form.styleTags.filter((x) => x !== tag),
                      })
                    }
                  />
                  {tag}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex justify-end gap-2 sm:col-span-2">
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
