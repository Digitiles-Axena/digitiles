import { getTranslations } from 'next-intl/server';
import { ArrowRight, Bot, Calculator, Camera, DraftingCompass, HardHat, Package, Sofa, Sparkles, Store, Truck, Wrench } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';

const JOURNEY = [
  ['design', '/professionals', DraftingCompass],
  ['product', '/marketplace', Package],
  ['transport', '/transport', Truck],
  ['interior', '/interior', Sofa],
  ['installation', '/workers', Wrench],
] as const;

const AI_ROLES = [
  ['customer', '/assistant', Bot, 'live'],
  ['calculator', '/calculator', Calculator, 'live'],
  ['visualizer', '/visualizer/ar', Sparkles, 'beta'],
  ['imageSearch', '/image-search', Camera, 'beta'],
  ['professional', '/professionals', DraftingCompass, 'roadmap'],
  ['dealer', '/dealers', Store, 'roadmap'],
  ['transport', '/transport', Truck, 'roadmap'],
  ['worker', '/workers', HardHat, 'roadmap'],
] as const;

/** Connected Construction Ecosystem journey + AI for every role (honest LIVE/BETA/ROADMAP labels). */
export async function Ecosystem() {
  const t = await getTranslations('home.ecosystem');
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-base text-text-muted">{t('body')}</p>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {JOURNEY.map(([k, href, Icon], i) => (
          <li key={k}>
            <Link href={href} className="card flex h-full flex-col gap-2 p-4 hover:border-primary">
              <span className="flex items-center justify-between"><Icon className="size-6 text-primary" aria-hidden /><span className="text-xs font-bold text-text-muted">{i + 1}</span></span>
              <span className="font-bold">{t(`steps.${k}.title`)}</span>
              <span className="text-sm text-text-muted">{t(`steps.${k}.body`)}</span>
              <span className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-primary">{t('open')} <ArrowRight className="size-4" aria-hidden /></span>
            </Link>
          </li>
        ))}
      </ol>
      <div className="card bg-[#0B1F44] p-5 text-white md:p-6">
        <p className="text-lg font-bold">{t('trustTitle')}</p>
        <p className="mt-1 text-sm text-white/85">{t('trustBody')}</p>
        <p className="mt-3 font-bold text-[#F5A623]">{t('hook')}</p>
      </div>
      <div>
        <h3 className="mb-1 font-bold">{t('aiTitle')}</h3>
        <p className="mb-3 text-sm text-text-muted">{t('aiBody')}</p>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {AI_ROLES.map(([k, href, Icon, status]) => (
            <li key={k}>
              <Link href={href} className="card flex h-full flex-col gap-2 p-4 hover:border-primary">
                <span className="flex items-center justify-between gap-2"><Icon className="size-6 shrink-0 text-primary" aria-hidden /><Badge tone={status === 'live' ? 'verified' : 'primary'}>{t(`status.${status}`)}</Badge></span>
                <span className="font-bold">{t(`ai.${k}.title`)}</span>
                <span className="text-sm text-text-muted">{t(`ai.${k}.body`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
