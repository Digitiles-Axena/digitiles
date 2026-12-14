import { z } from 'zod';
import { IsoDate, LocalizedText } from './common';

export const Role = z.enum(['customer', 'partner', 'professional', 'admin']);
export type Role = z.infer<typeof Role>;
export const Workspace = Role;
export type Workspace = Role;

export const MembershipStatus = z.enum(['pending', 'approved', 'rejected', 'needs_info', 'suspended']);
export type MembershipStatus = z.infer<typeof MembershipStatus>;

export const PartnerType = z.enum(['showroom', 'dealer', 'supplier', 'manufacturer', 'transport']);
export type PartnerType = z.infer<typeof PartnerType>;
export const Profession = z.enum(['engineer', 'contractor', 'mistri', 'skilled_worker']);
export type Profession = z.infer<typeof Profession>;

export const RoleMembership = z.object({
  role: Role,
  status: MembershipStatus,
  subtype: z.string().optional(),
  /** id of the Partner or Professional profile tied to this membership */
  profileId: z.string().optional(),
  reason: z.string().optional(),
});
export type RoleMembership = z.infer<typeof RoleMembership>;

export const User = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().optional(),
  phone: z.string().optional(),
  district: z.string().optional(),
  status: z.enum(['active', 'suspended', 'unverified']),
  roles: z.array(RoleMembership),
  defaultWorkspace: Workspace.nullable(),
  createdAt: IsoDate,
});
export type User = z.infer<typeof User>;

export const Session = z.object({
  user: z.object({
    id: z.string(),
    name: z.string(),
    email: z.string().optional(),
    phone: z.string().optional(),
  }),
  roles: z.array(RoleMembership),
  /** Approved, active workspaces only (Section 5 rule 3). */
  workspaces: z.array(Workspace),
  defaultWorkspace: Workspace.nullable(),
  expiresAt: IsoDate,
  mfaPending: z.boolean().default(false),
  /**
   * Main vs sub administration. Backend is the authority and must send this for
   * sub-admins: level 'sub' + only the permissions the main admin granted.
   * Absent = legacy sole admin (main). See domain/admin-permissions.ts.
   */
  admin: z
    .object({
      level: z.enum(['main', 'sub']),
      permissions: z.array(z.string()).default([]),
    })
    .optional(),
});
export type Session = z.infer<typeof Session>;

export const SessionResponse = z.object({ session: Session.nullable() });

export const LoginRequest = z.object({
  identifier: z.string(),
  password: z.string(),
  admin: z.boolean().optional(),
});
export const LoginResponse = z.object({ session: Session, redirectTo: z.string() });

export const RegisterRequest = z.object({
  role: z.enum(['customer', 'partner', 'professional']),
  subtype: z.string().optional(),
  name: z.string(),
  identifier: z.string(),
  password: z.string(),
  district: z.string().optional(),
  business: z.record(z.unknown()).optional(),
});
export const RegisterResponse = z.object({
  userId: z.string(),
  verificationChannel: z.enum(['email', 'sms']),
  maskedTarget: z.string(),
  /** Live backend: the account is usable straight away (no code step); go to `redirectTo`. */
  verified: z.boolean().optional(),
  redirectTo: z.string().optional(),
});
export const VerifyOtpRequest = z.object({ userId: z.string(), code: z.string() });

export const Notification = z.object({
  id: z.string(),
  title: LocalizedText,
  body: LocalizedText,
  at: IsoDate,
  read: z.boolean(),
  href: z.string().optional(),
  kind: z.enum(['rfq', 'quotation', 'order', 'booking', 'verification', 'system', 'delivery']),
});
export type Notification = z.infer<typeof Notification>;
