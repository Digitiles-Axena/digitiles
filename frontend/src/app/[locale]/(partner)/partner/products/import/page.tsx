'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, FileUp } from 'lucide-react';
import { partnerService } from '@/services/partner';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { Alert } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';

const TEMPLATE =
  'nameBn,nameEn,categoryId,size,finish,pricePerBox,piecesPerBox,coveragePerBoxSqft\nগ্লসি সাদা ৩০০×৬০০,Glossy White 300x600,c-wall,300×600 mm,glossy,1450,8,15.5\n';

export default function ImportPage() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const [error, setError] = React.useState<string | null>(null);
  const m = useMutation({
    mutationFn: (v: { name: string; csv: string }) => partnerService.importCsv(v.name, v.csv),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['partner-products'] }),
  });
  const onFile = async (file?: File) => {
    setError(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) return setError(t('partner.importCsvOnly'));
    if (file.size > 2 * 1024 * 1024) return setError(t('upload.tooLarge'));
    m.mutate({ name: file.name, csv: await file.text() });
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'digitiles-products-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader
        title={t('partner.import')}
        subtitle={t('partner.importSub')}
        crumbs={[{ label: t('ws.products'), href: '/partner/products' }, { label: t('partner.import') }]}
        actions={
          <Button variant="secondary" onClick={download}>
            <Download />
            {t('partner.template')}
          </Button>
        }
      />
      <label className="card flex cursor-pointer flex-col items-center gap-3 border-dashed p-10 text-center hover:border-primary">
        <FileUp className="size-10 text-primary" aria-hidden />
        <span className="font-semibold">{t('partner.importDrop')}</span>
        <span className="text-sm text-text-muted">{t('partner.importHint')}</span>
        <input
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </label>
      {error && <Alert tone="error">{error}</Alert>}
      {m.isPending && <p>{t('partner.importing')}</p>}
      {m.isError && (
        <Alert tone="error">{m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}</Alert>
      )}
      {m.data && (
        <div className="card space-y-3 p-5" data-testid="import-result">
          <KeyValue
            rows={[
              [t('partner.importFile'), m.data.fileName],
              [t('partner.importRows'), f.num(m.data.rows)],
              [t('partner.importAccepted'), f.num(m.data.accepted)],
              [t('partner.importErrors'), f.num(m.data.errors.length)],
            ]}
          />
          {m.data.errors.length > 0 && (
            <ul className="space-y-1 text-sm text-danger">
              {m.data.errors.map((e) => (
                <li key={e.row}>
                  {t('partner.importRow', { n: f.num(e.row) })}: {e.message}
                </li>
              ))}
            </ul>
          )}
          <Alert tone="info">{t('partner.importDrafts')}</Alert>
        </div>
      )}
    </div>
  );
}
