'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { FileText, RotateCcw, UploadCloud, X } from 'lucide-react';
import { UPLOAD_LIMITS } from '@/contracts/forms';
import { uploadService } from '@/services/auth';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { cn } from '@/lib/utils';

export type Uploaded = { id: string; name: string; sizeKb: number };
type Item = {
  key: string;
  file: File;
  progress: number;
  state: 'uploading' | 'done' | 'error';
  error?: string;
  result?: Uploaded;
};

/** Drag-and-drop upload with type/size checks before sending, progress, and failure + retry (DT-212). */
export function UploadControl({
  onChange,
  accept = UPLOAD_LIMITS.types as readonly string[],
  max = 5,
  label,
}: {
  onChange: (files: Uploaded[]) => void;
  accept?: readonly string[];
  max?: number;
  label?: string;
}) {
  const t = useTranslations();
  const f = useFormat();
  const [items, setItems] = React.useState<Item[]>([]);
  const [drag, setDrag] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const id = React.useId();

  React.useEffect(() => {
    onChange(items.filter((i) => i.state === 'done' && i.result).map((i) => i.result!));
  }, [items, onChange]);

  const start = React.useCallback(
    (it: Item) => {
      const update = (patch: Partial<Item>) =>
        setItems((xs) => xs.map((x) => (x.key === it.key ? { ...x, ...patch } : x)));
      let p = 0;
      const timer = setInterval(() => {
        p = Math.min(90, p + 15 + Math.random() * 20);
        update({ progress: p });
      }, 120);
      uploadService
        .upload({ name: it.file.name, size: it.file.size, type: it.file.type })
        .then((r) =>
          update({ state: 'done', progress: 100, result: { id: r.id, name: r.name, sizeKb: r.sizeKb } }),
        )
        .catch((e) =>
          update({ state: 'error', error: e instanceof ApiError ? f.tx(e.text) : t('upload.failed') }),
        )
        .finally(() => clearInterval(timer));
    },
    [f, t],
  );

  function add(files: FileList | null) {
    if (!files) return;
    const next: Item[] = [];
    for (const file of Array.from(files).slice(0, Math.max(0, max - items.length))) {
      const key = `${file.name}-${file.size}-${Math.random()}`;
      if (!accept.includes(file.type)) {
        next.push({ key, file, progress: 0, state: 'error', error: t('upload.badType') });
        continue;
      }
      if (file.size > UPLOAD_LIMITS.maxBytes) {
        next.push({ key, file, progress: 0, state: 'error', error: t('upload.tooBig', { mb: 10 }) });
        continue;
      }
      const it: Item = { key, file, progress: 0, state: 'uploading' };
      next.push(it);
      setTimeout(() => start(it), 0);
    }
    setItems((xs) => [...xs, ...next]);
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
        className={cn(
          'flex flex-col items-center justify-center rounded-card border-2 border-dashed px-4 py-6 text-center transition-colors',
          drag ? 'border-primary bg-primary-tint' : 'border-border bg-fill-warm/40',
        )}
      >
        <UploadCloud className="mb-2 size-6 text-text-muted" aria-hidden />
        <p className="text-sm">
          {label ?? t('upload.drop')}{' '}
          <button
            type="button"
            className="font-semibold text-primary underline-offset-2 hover:underline"
            onClick={() => inputRef.current?.click()}
          >
            {t('upload.browse')}
          </button>
        </p>
        <p className="mt-1 text-2xs text-text-muted">{t('upload.limits', { mb: 10, max })}</p>
        <input
          ref={inputRef}
          id={id}
          type="file"
          multiple
          className="sr-only"
          accept={accept.join(',')}
          onChange={(e) => {
            add(e.target.files);
            e.target.value = '';
          }}
          aria-label={label ?? t('upload.drop')}
        />
      </div>
      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((it) => (
            <li
              key={it.key}
              className={cn(
                'flex items-center gap-3 rounded-ctl border bg-card p-2.5',
                it.state === 'error' ? 'border-danger/40' : 'border-border',
              )}
            >
              <FileText className="size-4 shrink-0 text-text-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {it.file.name}{' '}
                  <span className="text-text-muted">
                    · {f.num(Math.max(1, Math.round(it.file.size / 1024)))} KB
                  </span>
                </p>
                {it.state === 'uploading' && (
                  <div
                    className="mt-1 h-1.5 overflow-hidden rounded-full bg-fill-subtle"
                    role="progressbar"
                    aria-valuenow={Math.round(it.progress)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className="h-full bg-primary transition-all" style={{ width: `${it.progress}%` }} />
                  </div>
                )}
                {it.state === 'done' && <p className="text-2xs text-success-fg">{t('upload.done')}</p>}
                {it.state === 'error' && (
                  <p className="text-2xs text-danger" role="alert">
                    {it.error}
                  </p>
                )}
              </div>
              {it.state === 'error' &&
                accept.includes(it.file.type) &&
                it.file.size <= UPLOAD_LIMITS.maxBytes && (
                  <button
                    type="button"
                    className="rounded p-1.5 hover:bg-fill-subtle"
                    aria-label={t('actions.retry')}
                    onClick={() => {
                      setItems((xs) =>
                        xs.map((x) =>
                          x.key === it.key ? { ...x, state: 'uploading', progress: 0, error: undefined } : x,
                        ),
                      );
                      start(it);
                    }}
                  >
                    <RotateCcw className="size-4" />
                  </button>
                )}
              <button
                type="button"
                className="rounded p-1.5 hover:bg-fill-subtle"
                aria-label={t('actions.remove')}
                onClick={() => setItems((xs) => xs.filter((x) => x.key !== it.key))}
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
