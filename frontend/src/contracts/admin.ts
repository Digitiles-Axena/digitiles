import { z } from 'zod';
import { IsoDate, LocalizedText, Swatch } from './common';
import { MembershipStatus, Role } from './auth';
import { ProductStatus } from './catalog';

export const DocumentRef = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum([
    'trade_licence',
    'tin_bin',
    'owner_id',
    'showroom_photo',
    'certificate',
    'insurance',
    'vehicle_licence',
    'other',
  ]),
  sizeKb: z.number(),
  mime: z.string(),
  uploadedAt: IsoDate,
  scan: z.enum(['clean', 'pending', 'infected']),
});
export type DocumentRef = z.infer<typeof DocumentRef>;

export const SignedUrl = z.object({ url: z.string(), expiresAt: IsoDate });

export const Decision = z.object({
  status: MembershipStatus,
  reason: z.string(),
  by: z.string(),
  at: IsoDate,
});

export const RoleApplication = z.object({
  id: z.string(),
  userId: z.string(),
  applicantName: z.string(),
  role: Role,
  subtype: z.string(),
  kind: z.enum(['initial', 'extension']),
  status: MembershipStatus,
  profile: z.record(z.string()),
  documents: z.array(DocumentRef),
  submittedAt: IsoDate,
  decisions: z.array(Decision),
});
export type RoleApplication = z.infer<typeof RoleApplication>;

export const ModerationCase = z.object({
  id: z.string(),
  productId: z.string(),
  productName: LocalizedText,
  partnerId: z.string(),
  partnerName: z.string(),
  status: ProductStatus,
  submittedAt: IsoDate,
  missingSpecs: z.array(z.string()),
  swatch: Swatch,
  notes: z.string(),
});
export type ModerationCase = z.infer<typeof ModerationCase>;

export const AuditEntry = z.object({
  id: z.string(),
  at: IsoDate,
  actorId: z.string(),
  actorName: z.string(),
  action: z.string(),
  objectType: z.string(),
  objectId: z.string(),
  detail: z.string(),
});
export type AuditEntry = z.infer<typeof AuditEntry>;

export const Lead = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  district: z.string(),
  preferredTime: z.string(),
  status: z.enum(['new', 'contacted', 'closed']),
  createdAt: IsoDate,
});
export type Lead = z.infer<typeof Lead>;

export const HomepageSection = z.object({
  id: z.string(),
  key: z.string(),
  visible: z.boolean(),
  order: z.number().int(),
  title: LocalizedText,
});
export type HomepageSection = z.infer<typeof HomepageSection>;

export const PromoBanner = z.object({ id: z.string(), text: LocalizedText, href: z.string() });
export const MarketStat = z.object({
  id: z.string(),
  value: z.number(),
  suffix: z.string(),
  label: LocalizedText,
  source: z.string(),
  date: z.string(),
});
export type MarketStat = z.infer<typeof MarketStat>;

export const HomepageConfig = z.object({
  sections: z.array(HomepageSection),
  promos: z.array(PromoBanner),
  stats: z.array(MarketStat),
});
export type HomepageConfig = z.infer<typeof HomepageConfig>;

export const Post = z.object({
  id: z.string(),
  slug: z.string(),
  kind: z.enum(['guide', 'blog', 'faq']),
  title: LocalizedText,
  excerpt: LocalizedText,
  body: LocalizedText,
  readMinutes: z.number(),
  publishedAt: IsoDate,
  swatch: Swatch,
});
export type Post = z.infer<typeof Post>;

export const AdminStats = z.object({
  users: z.number(),
  partners: z.number(),
  professionals: z.number(),
  pendingReview: z.number(),
  queues: z.object({
    partner: z.number(),
    professional: z.number(),
    extension: z.number(),
    moderation: z.number(),
  }),
  system: z.object({
    api: z.enum(['ok', 'degraded', 'down']),
    pendingJobs: z.number(),
    securityEvents: z.number(),
    lastBackup: IsoDate,
  }),
});

export const ReportSeries = z.object({
  period: z.string(),
  points: z.array(
    z.object({
      label: z.string(),
      visits: z.number(),
      rfqs: z.number(),
      orders: z.number(),
      responseRate: z.number(),
    }),
  ),
});

export const SystemConfig = z.object({
  rfqExpiryDays: z.number().int(),
  quotationValidityDays: z.number().int(),
  issueWindowDays: z.number().int(),
  moderationSlaHours: z.number().int(),
  maxUploadMb: z.number().int(),
  wastageDefaults: z.record(z.tuple([z.number(), z.number()])),
  mfaRequiredForAdmins: z.boolean(),
});
export type SystemConfig = z.infer<typeof SystemConfig>;

export const SubAdmin = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  policy: z.string(),
  active: z.boolean(),
});
export const PermissionPolicy = z.object({
  id: z.string(),
  name: z.string(),
  permissions: z.array(z.string()),
});
