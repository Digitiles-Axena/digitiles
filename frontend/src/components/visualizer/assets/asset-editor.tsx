'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { ImageUp, Trash2, Upload } from 'lucide-react';
import type { AssetInput, AssetSource, Surface, VisualizerAsset } from '@/contracts';
import { ApiError } from '@/services/http';
import { uploadFace, visualizerService } from '@/services/visualizer';
import { aspectMatches, isValidMm, MAX_FACES, suggestedSize, SURFACES } from '@/domain/visualizer-assets';
import { useFormat } from '@/hooks/use-format';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Label, Select } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert } from '@/components/ui/feedback';
import { CataloguePagePicker } from './catalogue-page-picker';
import { FaceCropper, type CroppedFace } from './face-cropper';
import { TilePreview } from './tile-preview';

type Face = { id: string; url: string; width: number; height: number; key?: string; blob?: Blob };

const SOURCE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SOURCE_BYTES = 15 * 1024 * 1024;

export type AssetEditorProduct = { id: string; name: string; size?: string | null; finish?: string | null };

/**
 * Creates a visualizer texture (or edits a partner's pending/rejected one): tile size, surfaces, finish and
 * 1-8 straightened face images cropped from a catalogue page or an uploaded file.
 */
export function AssetEditor({
  mode,
  product,
  existing,
  onDone,
  onCancel,
}: {
  mode: 'admin' | 'partner';
  product: AssetEditorProduct;
  existing?: VisualizerAsset;
  onDone: (a: VisualizerAsset) => void;
  onCancel?: () => void;
}) {
  const t = useTranslations();
  const f = useFormat();
  const suggested = suggestedSize(product.size);
  const [widthMm, setWidthMm] = React.useState(String(existing?.widthMm ?? suggested?.widthMm ?? ''));
  const [lengthMm, setLengthMm] = React.useState(String(existing?.lengthMm ?? suggested?.lengthMm ?? ''));
  const [finish, setFinish] = React.useState(existing?.finish ?? product.finish ?? '');
  const [surfaces, setSurfaces] = React.useState<Surface[]>(existing?.surfaces ?? ['floor']);
  const [allowRotation, setAllowRotation] = React.useState(existing?.allowRotation ?? true);
  const [source, setSource] = React.useState<AssetSource>(
    existing?.source ?? (mode === 'admin' ? 'catalogue_crop' : 'manufacturer'),
  );
  const [sourceRef, setSourceRef] = React.useState(existing?.sourceRef ?? '');
  const [approveNow, setApproveNow] = React.useState(true);
  const [origin, setOrigin] = React.useState<'catalogue' | 'file'>(mode === 'admin' ? 'catalogue' : 'file');
  const [imageSrc, setImageSrc] = React.useState<string | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [faces, setFaces] = React.useState<Face[]>(
    existing?.faces.map((x) => ({ id: x.key, key: x.key, url: x.url, width: x.width, height: x.height })) ??
      [],
  );
  const [progress, setProgress] = React.useState<string | null>(null);
  const objectUrls = React.useRef<string[]>([]);
  React.useEffect(() => () => objectUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const w = Number(widthMm),
    l = Number(lengthMm);
  const sizeOk = isValidMm(w) && isValidMm(l);
  const mismatched = sizeOk ? faces.filter((x) => !aspectMatches(x, w, l)).length : 0;
  const problems = [
    !sizeOk && t('vizAssets.errors.size'),
    surfaces.length === 0 && t('vizAssets.errors.surfaces'),
    faces.length === 0 && t('vizAssets.errors.noFaces'),
    mismatched > 0 && t('vizAssets.errors.mismatch', { count: mismatched }),
  ].filter(Boolean) as string[];

  const save = useMutation({
    mutationFn: async () => {
      const stored: AssetInput['faces'] = [];
      const fresh = faces.filter((x) => x.blob).length;
      let done = 0;
      for (const face of faces) {
        if (face.key) {
          stored.push({ key: face.key, width: face.width, height: face.height });
          continue;
        }
        setProgress(t('vizAssets.uploading', { done: done + 1, total: fresh }));
        const ticket = await uploadFace(product.id, face.blob!);
        done += 1;
        stored.push({ key: ticket.key, width: face.width, height: face.height });
      }
      setProgress(null);
      const input: AssetInput = {
        productId: product.id,
        source,
        sourceRef: sourceRef.trim() || null,
        widthMm: w,
        lengthMm: l,
        surfaces,
        finish: finish.trim() || null,
        allowRotation,
        faces: stored,
      };
      if (mode === 'admin') {
        return visualizerService.createAdminAsset({ ...input, status: approveNow ? 'approved' : 'pending' });
      }
      if (existing) {
        const { productId: _p, ...patch } = input;
        return visualizerService.updatePartnerAsset(existing.id, patch);
      }
      return visualizerService.createPartnerAsset(input);
    },
    onSuccess: onDone,
    onError: () => setProgress(null),
  });

  const addFace = (c: CroppedFace) => {
    objectUrls.current.push(c.previewUrl);
    setFaces((x) => [
      ...x,
      { id: c.previewUrl, url: c.previewUrl, width: c.width, height: c.height, blob: c.blob },
    ]);
  };

  const onFile = (file?: File) => {
    setFileError(null);
    if (!file) return;
    if (!SOURCE_IMAGE_TYPES.includes(file.type)) return setFileError(t('vizAssets.errors.fileType'));
    if (file.size > MAX_SOURCE_BYTES) return setFileError(t('vizAssets.errors.fileSize'));
    const url = URL.createObjectURL(file);
    objectUrls.current.push(url);
    setImageSrc(url);
    if (!sourceRef.trim()) setSourceRef(file.name.slice(0, 200));
  };

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (problems.length === 0) save.mutate();
      }}
    >
      <section className="space-y-3">
        <h3 className="text-md font-semibold">{t('vizAssets.stepDetails')}</h3>
        <p className="text-sm text-text-muted">
          {product.name}
          {product.size ? ` · ${f.digits(product.size)}` : ''}
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="va-w">{t('vizAssets.widthMm')}</Label>
            <Input
              id="va-w"
              inputMode="numeric"
              value={widthMm}
              onChange={(e) => setWidthMm(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="va-l">{t('vizAssets.lengthMm')}</Label>
            <Input
              id="va-l"
              inputMode="numeric"
              value={lengthMm}
              onChange={(e) => setLengthMm(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="va-finish">{t('vizAssets.finish')}</Label>
            <Input id="va-finish" value={finish} maxLength={60} onChange={(e) => setFinish(e.target.value)} />
          </div>
        </div>
        <p className="text-sm text-text-muted">{t('vizAssets.sizeHint')}</p>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">{t('vizAssets.surfaces')}</legend>
          <div className="flex flex-wrap gap-4">
            {SURFACES.map((s) => (
              <label key={s} className="flex items-center gap-2 text-base">
                <Checkbox
                  checked={surfaces.includes(s)}
                  onCheckedChange={(c) => setSurfaces((x) => (c ? [...x, s] : x.filter((y) => y !== s)))}
                />
                {t(`vizAssets.surface.${s}`)}
              </label>
            ))}
            <label className="flex items-center gap-2 text-base">
              <Checkbox checked={allowRotation} onCheckedChange={(c) => setAllowRotation(c === true)} />
              {t('vizAssets.allowRotation')}
            </label>
          </div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="va-source">{t('vizAssets.source')}</Label>
            <Select id="va-source" value={source} onChange={(e) => setSource(e.target.value as AssetSource)}>
              {(['catalogue_crop', 'manufacturer', 'photo'] as const).map((s) => (
                <option key={s} value={s}>
                  {t(`vizAssets.sources.${s}`)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="va-ref">{t('vizAssets.sourceRef')}</Label>
            <Input
              id="va-ref"
              value={sourceRef}
              maxLength={200}
              onChange={(e) => setSourceRef(e.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-md font-semibold">{t('vizAssets.stepFaces')}</h3>
        <p className="text-sm text-text-muted">{t('vizAssets.facesHint')}</p>
        {mode === 'admin' && (
          <Tabs value={origin} onValueChange={(v) => setOrigin(v as 'catalogue' | 'file')}>
            <TabsList>
              <TabsTrigger value="catalogue">{t('vizAssets.fromCatalogue')}</TabsTrigger>
              <TabsTrigger value="file">{t('vizAssets.fromFile')}</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        {origin === 'catalogue' ? (
          <CataloguePagePicker
            onChange={(p) => {
              setImageSrc(p.url);
              setSourceRef(p.ref);
              setSource('catalogue_crop');
            }}
          />
        ) : (
          <div>
            <Label htmlFor="va-file" className="inline-flex cursor-pointer items-center gap-2">
              <ImageUp className="size-5" aria-hidden />
              {t('vizAssets.chooseFile')}
            </Label>
            <input
              id="va-file"
              type="file"
              accept={SOURCE_IMAGE_TYPES.join(',')}
              className="mt-1 block text-sm"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            {fileError && (
              <p role="alert" className="mt-1 text-sm text-danger">
                {fileError}
              </p>
            )}
          </div>
        )}
        {imageSrc && sizeOk ? (
          <FaceCropper
            src={imageSrc}
            widthMm={w}
            lengthMm={l}
            disabled={faces.length >= MAX_FACES}
            onAdd={addFace}
          />
        ) : (
          !sizeOk && <Alert tone="info">{t('vizAssets.enterSizeFirst')}</Alert>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-md font-semibold">
          {t('vizAssets.facesAdded', { count: faces.length, max: MAX_FACES })}
        </h3>
        {faces.length > 0 && (
          <ul className="flex flex-wrap gap-3">
            {faces.map((face, i) => (
              <li key={face.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- blob: or texture URL */}
                <img
                  src={face.url}
                  alt={t('vizAssets.faceN', { n: i + 1 })}
                  className={`h-24 w-auto rounded-ctl border ${sizeOk && !aspectMatches(face, w, l) ? 'border-danger' : 'border-border'}`}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="absolute -right-2 -top-2 size-8"
                  aria-label={t('vizAssets.removeFace', { n: i + 1 })}
                  onClick={() => setFaces((x) => x.filter((y) => y.id !== face.id))}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <TilePreview faces={faces} />
      </section>

      {problems.length > 0 && faces.length > 0 && (
        <Alert tone="warning">
          <ul className="list-inside list-disc">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Alert>
      )}
      {save.isError && (
        <Alert tone="error">
          {save.error instanceof ApiError ? f.tx(save.error.text) : t('vizAssets.errors.save')}
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {mode === 'admin' && (
          <label className="flex items-center gap-2 text-base">
            <Checkbox checked={approveNow} onCheckedChange={(c) => setApproveNow(c === true)} />
            {t('vizAssets.approveNow')}
          </label>
        )}
        <Button type="submit" loading={save.isPending} disabled={problems.length > 0}>
          <Upload />
          {mode === 'admin'
            ? t('vizAssets.saveAdmin')
            : existing
              ? t('vizAssets.resubmit')
              : t('vizAssets.submitForReview')}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('vizAssets.cancel')}
          </Button>
        )}
        {progress && (
          <span className="text-sm text-text-muted" aria-live="polite">
            {progress}
          </span>
        )}
      </div>
    </form>
  );
}
