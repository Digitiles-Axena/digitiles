'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { calculatorSchema, type CalculatorForm } from '@/contracts/forms';
import {
  calculate,
  defaultWastage,
  netAreaSqft,
  tileAreaSqftOf,
  estimateBudget,
  WASTAGE_RANGES,
  type LayingPattern,
} from '@/domain/calculator';
import { useFormat } from '@/hooks/use-format';
import { useProducts, useServerTileCalc } from '@/hooks/use-api';
import { calculatorService } from '@/services/calculator';
import { Link } from '@/i18n/navigation';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { AiAdvice } from '@/components/calculator/ai-advice';

export default function CalculatorPage() {
  const t = useTranslations();
  const f = useFormat();
  const products = useProducts({ category: 'floor-tiles', pageSize: 30 });
  const [productId, setProductId] = React.useState('');
  const form = useForm<CalculatorForm>({
    resolver: zodResolver(calculatorSchema),
    mode: 'onChange',
    defaultValues: {
      unit: 'ft',
      length: 20,
      width: 25,
      deductions: 0,
      tileWidthMm: 600,
      tileLengthMm: 600,
      piecesPerBox: 4,
      pattern: 'straight',
      wastagePct: defaultWastage('straight'),
    },
  });
  const v = useWatch({ control: form.control });
  const parsed = calculatorSchema.safeParse(v);
  const local = parsed.success ? calculate(parsed.data) : null;
  // Live backend: POST /api/calculator/tiles gives the box count. The in-browser result stays as the instant
  // preview and the fallback if the server cannot be reached.
  const serverReq = React.useMemo(() => {
    if (!parsed.success || !local) return null;
    const area = netAreaSqft(parsed.data);
    const sqftPerBox = tileAreaSqftOf(parsed.data) * parsed.data.piecesPerBox;
    if (!(area > 0) || !(sqftPerBox > 0)) return null;
    return {
      areaSqft: area,
      sqftPerBox,
      wastagePercent: parsed.data.wastagePct,
      tilesPerBox: parsed.data.piecesPerBox,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(parsed.success ? parsed.data : null)]);
  const [debouncedReq, setDebouncedReq] = React.useState(serverReq);
  React.useEffect(() => {
    const id = setTimeout(() => setDebouncedReq(serverReq), 350);
    return () => clearTimeout(id);
  }, [serverReq]);
  const server = useServerTileCalc(calculatorService.live() ? debouncedReq : null);
  // Only use the server's answer when it was computed from the inputs currently on screen.
  const serverData = server.data && debouncedReq === serverReq ? server.data : null;
  const piecesPerBox = parsed.success ? parsed.data.piecesPerBox : 1;
  const result =
    local && serverData
      ? {
          ...local,
          boxes: serverData.boxesNeeded,
          netAreaSqft: serverData.areaSqft,
          areaWithWastageSqft: serverData.totalSqftNeeded,
          spareTiles: Math.max(0, serverData.boxesNeeded * piecesPerBox - local.tiles),
        }
      : local;
  const product = products.data?.items.find((p) => p.id === productId);
  const budget =
    result && product
      ? estimateBudget({
          boxes: result.boxes,
          pricePerBoxPaisa: product.pricePerBox,
          areaSqft: result.netAreaSqft,
          vatRateBps: product.vatRateBps,
        })
      : null;
  const e = form.formState.errors;
  const pattern = (v.pattern ?? 'straight') as LayingPattern;
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('calc.title')}
        subtitle={t('calc.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('calc.title') }]}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <form
          noValidate
          className="card grid gap-4 p-5 sm:grid-cols-2"
          onSubmit={(ev) => ev.preventDefault()}
        >
          <Field id="c-unit" label={t('calc.unit')}>
            <Select {...form.register('unit')}>
              <option value="ft">{t('calc.feet')}</option>
              <option value="m">{t('calc.metres')}</option>
            </Select>
          </Field>
          <Field
            id="c-pattern"
            label={t('calc.patternLabel')}
            hint={t('calc.wastageRange', {
              min: f.num(WASTAGE_RANGES[pattern][0]),
              max: f.num(WASTAGE_RANGES[pattern][1]),
            })}
          >
            <Select
              {...form.register('pattern', {
                onChange: (ev) =>
                  form.setValue('wastagePct', defaultWastage(ev.target.value as LayingPattern), {
                    shouldValidate: true,
                  }),
              })}
            >
              {(['straight', 'offset', 'diagonal', 'herringbone'] as const).map((p) => (
                <option key={p} value={p}>
                  {t(`calc.pattern.${p}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="c-length" label={t('calc.length')} error={e.length?.message} required>
            <Input type="number" inputMode="decimal" step="0.1" {...form.register('length')} />
          </Field>
          <Field id="c-width" label={t('calc.width')} error={e.width?.message} required>
            <Input type="number" inputMode="decimal" step="0.1" {...form.register('width')} />
          </Field>
          <Field
            id="c-ded"
            label={t('calc.deductions')}
            hint={t('calc.deductionsHint')}
            error={e.deductions?.message}
          >
            <Input type="number" inputMode="decimal" {...form.register('deductions')} />
          </Field>
          <Field id="c-wastage" label={t('calc.wastage')} error={e.wastagePct?.message}>
            <Input type="number" inputMode="numeric" {...form.register('wastagePct')} />
          </Field>
          <Field id="c-tw" label={t('calc.tileWidth')} error={e.tileWidthMm?.message} required>
            <Input type="number" inputMode="numeric" {...form.register('tileWidthMm')} />
          </Field>
          <Field id="c-tl" label={t('calc.tileLength')} error={e.tileLengthMm?.message} required>
            <Input type="number" inputMode="numeric" {...form.register('tileLengthMm')} />
          </Field>
          <Field id="c-ppb" label={t('calc.piecesPerBox')} error={e.piecesPerBox?.message} required>
            <Input type="number" inputMode="numeric" {...form.register('piecesPerBox')} />
          </Field>
          <Field id="c-product" label={t('calc.product')} hint={t('calc.productHint')}>
            <Select
              value={productId}
              onChange={(ev) => {
                setProductId(ev.target.value);
                const p = products.data?.items.find((x) => x.id === ev.target.value);
                const m = p?.size.match(/(\d+)\D+(\d+)/);
                if (p && m) {
                  form.setValue('tileWidthMm', Number(m[1]), { shouldValidate: true });
                  form.setValue('tileLengthMm', Number(m[2]), { shouldValidate: true });
                  form.setValue(
                    'piecesPerBox',
                    Math.max(
                      1,
                      Math.round(p.coveragePerBoxSqft / ((Number(m[1]) / 304.8) * (Number(m[2]) / 304.8))),
                    ),
                    { shouldValidate: true },
                  );
                }
              }}
            >
              <option value="">{t('form.choose')}</option>
              {products.data?.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {f.tx(p.name)} ({f.digits(p.size)})
                </option>
              ))}
            </Select>
          </Field>
        </form>
        <div className="space-y-4" aria-live="polite">
          <div className="card p-5" data-testid="calc-result">
            <h2 className="text-lg">{t('calc.result')}</h2>
            {result ? (
              <>
                <p className="mt-2 text-2xl font-bold text-primary">
                  {t('calc.boxes', { n: f.num(result.boxes) })}
                </p>
                <KeyValue
                  className="mt-3"
                  rows={[
                    [t('calc.netArea'), `${f.num(result.netAreaSqft)} ${t('units.sqft')}`],
                    [t('calc.withWastage'), `${f.num(result.areaWithWastageSqft)} ${t('units.sqft')}`],
                    [t('calc.tiles'), f.num(result.tiles)],
                    [t('calc.spare'), f.num(result.spareTiles)],
                    [t('calc.coverage'), `${f.num(result.coveragePerBoxSqft)} ${t('units.sqft')}`],
                  ]}
                />
                {calculatorService.live() && serverData && (
                  <p className="mt-2 text-sm text-text-muted" data-testid="calc-server-ok">
                    {t('calc.serverChecked')}
                  </p>
                )}
                {calculatorService.live() && server.isError && !serverData && (
                  <div data-testid="calc-server-offline">
                    <Alert tone="warning" className="mt-3">
                      {t('calc.serverOffline')}
                    </Alert>
                  </div>
                )}
              </>
            ) : (
              <Alert tone="warning" className="mt-3">
                {t('calc.fixInputs')}
              </Alert>
            )}
          </div>
          {calculatorService.adviceLive() && <AiAdvice request={serverReq} />}
          {budget && (
            <div className="card p-5">
              <h2 className="text-lg">{t('calc.budget')}</h2>
              <KeyValue
                className="mt-3"
                rows={[
                  [t('calc.tileCost'), f.money(budget.tileCost)],
                  [t('calc.adhesive', { n: f.num(budget.adhesiveBags) }), f.money(budget.adhesiveCost)],
                  [t('calc.grout', { n: f.num(budget.groutKg) }), f.money(budget.groutCost)],
                  [t('calc.vat'), f.money(budget.vat)],
                  [
                    <strong key="t">{t('calc.total')}</strong>,
                    <strong key="v">{f.money(budget.total)}</strong>,
                  ],
                ]}
              />
              <p className="mt-2 text-sm text-text-muted">{t('calc.estimateOnly')}</p>
            </div>
          )}
          {result && (
            <Button asChild block size="lg">
              <Link href={`/rfq/new?${product ? `product=${product.id}&` : ''}qty=${result.boxes}&unit=box`}>
                {t('calc.requestQuote')}
              </Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
