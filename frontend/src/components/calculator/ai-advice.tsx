'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import {
  calculatorService,
  ROOM_TYPES,
  SURFACES,
  type RoomType,
  type Surface,
  type TileCalcRequest,
} from '@/services/calculator';
import { ApiError } from '@/services/http';
import { useSession } from '@/hooks/use-session';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

/**
 * Live backend only: AI installation advice for the current calculation (POST /api/calculator/advice, Gemini).
 * Asked on a button press, never automatically: the backend allows 10 requests per user per hour.
 */
export function AiAdvice({ request }: { request: TileCalcRequest | null }) {
  const t = useTranslations();
  const f = useFormat();
  const { signedIn, isLoading: sessionLoading } = useSession();
  const [roomType, setRoomType] = React.useState<RoomType>('bathroom');
  const [surface, setSurface] = React.useState<Surface>('floor');

  const language = f.locale === 'bn' ? 'bn' : 'en';
  // Identifies the inputs an answer was given for, so a changed calculation marks the advice as out of date.
  const key = request ? JSON.stringify({ ...request, roomType, surface, language }) : null;
  const ask = useMutation({
    mutationFn: async (k: string) => ({
      key: k,
      res: await calculatorService.advice({ ...request!, roomType, surface, language }),
    }),
  });
  const answer = ask.data?.res;
  const stale = !!ask.data && ask.data.key !== key;

  return (
    <div className="card p-5" data-testid="calc-ai-advice">
      <h2 className="flex items-center gap-2 text-lg">
        <Sparkles aria-hidden className="size-5 text-primary" />
        {t('calc.ai.title')}
      </h2>
      <p className="mt-1 text-sm text-text-muted">{t('calc.ai.intro')}</p>

      {sessionLoading ? null : !signedIn ? (
        <div data-testid="calc-ai-signin">
          <Alert tone="info" className="mt-3">
            {t('calc.ai.signIn')}{' '}
            <Link className="font-semibold text-primary" href="/login?next=/calculator">
              {t('calc.ai.signInLink')}
            </Link>
          </Alert>
        </div>
      ) : (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field id="c-ai-room" label={t('calc.ai.roomType')}>
              <Select value={roomType} onChange={(ev) => setRoomType(ev.target.value as RoomType)}>
                {ROOM_TYPES.map((r) => (
                  <option key={r} value={r}>
                    {t(`calc.ai.room.${r}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="c-ai-surface" label={t('calc.ai.surface')}>
              <Select value={surface} onChange={(ev) => setSurface(ev.target.value as Surface)}>
                {SURFACES.map((s) => (
                  <option key={s} value={s}>
                    {t(`calc.ai.surfaceType.${s}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button
            className="mt-3"
            variant="soft"
            block
            loading={ask.isPending}
            disabled={!key || ask.isPending}
            onClick={() => key && ask.mutate(key)}
            data-testid="calc-ai-ask"
          >
            {t('calc.ai.ask')}
          </Button>
          {!request && <p className="mt-2 text-sm text-text-muted">{t('calc.ai.needInputs')}</p>}

          {ask.isError && (
            <div data-testid="calc-ai-error">
              <Alert tone="error" className="mt-3">
                {ask.error instanceof ApiError && ask.error.code === 'RATE_LIMITED'
                  ? t('calc.ai.limited')
                  : ask.error instanceof ApiError
                    ? f.tx(ask.error.text)
                    : t('states.error')}
              </Alert>
            </div>
          )}

          {answer && answer.advice && (
            <div className="mt-3" data-testid="calc-ai-answer">
              {stale && (
                <div data-testid="calc-ai-stale">
                  <Alert tone="warning" className="mb-2">
                    {t('calc.ai.stale')}
                  </Alert>
                </div>
              )}
              <p className="whitespace-pre-line text-base">{answer.advice}</p>
              <p className="mt-2 text-sm text-text-muted">{t('calc.ai.disclaimer')}</p>
            </div>
          )}
          {answer && !answer.advice && (
            <div data-testid="calc-ai-unavailable">
              <Alert tone="warning" className="mt-3">
                {t('calc.ai.unavailable')}
              </Alert>
            </div>
          )}
        </>
      )}
    </div>
  );
}
