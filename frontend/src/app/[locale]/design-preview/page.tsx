import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Design preview', robots: { index: false, follow: false } };

/** Dev-only: each Figma kit screen next to the route that implements it. Hidden in production builds. */
const SCREENS: [string, string][] = [
  ['01_Public_Homepage', '/'],
  ['02_Marketplace', '/marketplace'],
  ['03_Product_Details', '/marketplace/rak-alpine-white-600'],
  ['04_Login', '/login'],
  ['05_Customer_Dashboard', '/account'],
  ['06_Create_RFQ', '/rfq/new'],
  ['07_Quotation_Compare', '/account/rfqs/rfq-2041/quotations'],
  ['08_Cart', '/cart'],
  ['09_Order_Tracking', '/account/orders/ord-1980'],
  ['10_Dealer_Directory', '/dealers'],
  ['11_Professional_Directory', '/professionals'],
  ['12_Tile_Visualizer', '/visualizer'],
  ['13_AR_Preview', '/visualizer/ar'],
  ['14_AI_Assistant', '/assistant'],
  ['15_Partner_Dashboard', '/partner'],
  ['16_Partner_Products', '/partner/products'],
  ['17_Partner_Inquiries', '/partner/inquiries'],
  ['18_Partner_Quotation_Builder', '/partner/inquiries/rfq-2041'],
  ['19_Professional_Dashboard', '/pro'],
  ['20_Professional_Profile', '/pro/profile'],
  ['21_Professional_Requests_Projects', '/pro/requests'],
  ['22_Admin_Dashboard', '/admin'],
  ['23_Admin_User_Roles', '/admin/users'],
  ['24_Admin_Verification', '/admin/verification'],
  ['25_Admin_Product_Moderation', '/admin/moderation'],
  ['26_Admin_Analytics', '/admin/reports'],
  ['27_Shared_Design_System', '/design-preview'],
  ['28_Mobile_Homepage', '/'],
  ['29_Mobile_Login', '/login'],
  ['30_Mobile_Workspace', '/partner'],
  ['31_Mobile_List_View', '/marketplace'],
];

export default async function DesignPreview({ params }: { params: Promise<{ locale: string }> }) {
  if (process.env.NODE_ENV === 'production' && !process.env.NEXT_PUBLIC_SHOW_DEV_PANEL) notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main id="main" className="container py-8">
      <h1 className="text-xl">Design preview</h1>
      <p className="mt-1 text-base text-text-muted">
        Figma kit screens (design/figma-svgs) beside the implemented routes. Development only.
      </p>
      <ul className="mt-6 grid gap-6 lg:grid-cols-2">
        {SCREENS.map(([file, route]) => (
          <li key={file} className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-border p-3 text-sm">
              <span className="font-mono">{file}</span>
              <a className="font-semibold text-primary" href={`/${locale}${route === '/' ? '' : route}`}>
                {route}
              </a>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- static SVG reference images */}
            <img
              src={`/design/${file}.svg`}
              alt={`${file} reference`}
              loading="lazy"
              className="w-full bg-white"
            />
          </li>
        ))}
      </ul>
    </main>
  );
}
