/**
 * Form schemas (Section 13). Error messages are translation keys under `validation.*`
 * in src/messages/{bn,en}.json, so every message exists in both languages.
 */
import { z } from 'zod';

const req = 'validation.required';
const BD_MOBILE = /^(?:\+?880|0)1[3-9]\d{8}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const identifier = z
  .string()
  .trim()
  .min(1, req)
  .refine((v) => EMAIL.test(v) || BD_MOBILE.test(v.replace(/[\s-]/g, '')), 'validation.identifier');
export const mobile = z
  .string()
  .trim()
  .min(1, req)
  .refine((v) => BD_MOBILE.test(v.replace(/[\s-]/g, '')), 'validation.mobile');
const password = z.string().min(8, 'validation.passwordMin');

export const loginSchema = z.object({ identifier, password: z.string().min(1, req) });
export type LoginForm = z.infer<typeof loginSchema>;

export const registrationSchema = z
  .object({
    role: z.enum(['customer', 'partner', 'professional']),
    subtype: z.string().optional(),
    name: z.string().trim().min(2, 'validation.nameMin'),
    identifier,
    password,
    confirmPassword: z.string(),
    district: z.string().min(1, req),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'validation.acceptTerms' }) }),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'validation.passwordMatch',
  })
  .refine((v) => v.role === 'customer' || !!v.subtype, { path: ['subtype'], message: req });
export type RegistrationForm = z.infer<typeof registrationSchema>;

export const otpSchema = z.object({ code: z.string().regex(/^\d{6}$/, 'validation.otp') });
export const forgotSchema = z.object({ identifier });
export const resetSchema = z
  .object({
    identifier: z.string().trim().optional().default(''),
    code: z.string().regex(/^\d{6}$/, 'validation.otp'),
    password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'validation.passwordMatch',
  });

export const businessProfileSchema = z.object({
  legalName: z.string().trim().min(2, req),
  tradeLicence: z.string().trim().min(4, req),
  tinBin: z
    .string()
    .trim()
    .regex(/^\d{9,13}$/, 'validation.tinBin'),
  district: z.string().min(1, req),
  area: z.string().min(1, req),
  address: z.string().min(5, req),
  contactPhone: mobile,
  payoutAccount: z.string().trim().min(6, req),
});
export type BusinessProfileForm = z.infer<typeof businessProfileSchema>;

export const professionalProfileSchema = z.object({
  profession: z.enum(['engineer', 'contractor', 'mistri', 'skilled_worker']),
  years: z.coerce.number().int().min(0, 'validation.positive').max(60),
  skills: z.string().min(2, req),
  serviceAreas: z.string().min(2, req),
  rateFrom: z.coerce.number().positive('validation.positive'),
  bio: z.string().max(600, 'validation.tooLong').optional(),
});
export type ProfessionalProfileForm = z.infer<typeof professionalProfileSchema>;

export const logisticsProfileSchema = z.object({
  vehicleTypes: z.string().min(2, req),
  capacityTons: z.coerce.number().positive('validation.positive'),
  coverageDistricts: z.string().min(2, req),
  driverCount: z.coerce.number().int().min(1, 'validation.positive'),
  licenceNo: z.string().min(4, req),
  insuranceNo: z.string().min(4, req),
});

export const roleApplicationSchema = z.object({
  role: z.enum(['partner', 'professional']),
  subtype: z.string().min(1, req),
  profile: z.record(z.string()),
  documentIds: z.array(z.string()).min(1, 'validation.documentsRequired'),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'validation.acceptTerms' }) }),
});

export const rfqSchema = z.object({
  productId: z.string().optional(),
  categoryId: z.string().min(1, req),
  title: z.string().trim().min(3, req),
  quantity: z.coerce.number().positive('validation.positive'),
  unit: z.enum(['sqft', 'box', 'bag', 'piece']),
  district: z.string().min(1, req),
  area: z.string().trim().min(2, req),
  neededBy: z
    .string()
    .min(1, req)
    .refine((v) => new Date(v).getTime() >= new Date().setHours(0, 0, 0, 0), 'validation.futureDate'),
  notes: z.string().max(1000, 'validation.tooLong').optional().default(''),
  attachmentIds: z.array(z.string()).max(5).default([]),
  /** Several products with their boxes (prefilled from a visualizer design). */
  items: z
    .array(
      z.object({
        productId: z.string(),
        boxes: z.coerce.number().int().positive('validation.positive').max(100000),
      }),
    )
    .max(12)
    .default([]),
});
export type RfqForm = z.infer<typeof rfqSchema>;

export const quotationBuilderSchema = z
  .object({
    variantId: z.string().min(1, req),
    boxes: z.coerce.number().int().positive('validation.positive'),
    unitPrice: z.coerce.number().positive('validation.positive'),
    deliveryCharge: z.coerce.number().min(0, 'validation.positive'),
    discount: z.coerce.number().min(0, 'validation.positive'),
    leadMin: z.coerce.number().int().min(0),
    leadMax: z.coerce.number().int().min(0),
    validityDays: z.coerce.number().int().min(1).max(60),
    warranty: z.string().min(1, req),
    payment: z.string().min(1, req),
  })
  .refine((v) => v.leadMax >= v.leadMin, { path: ['leadMax'], message: 'validation.leadRange' });
export type QuotationBuilderForm = z.infer<typeof quotationBuilderSchema>;

export const bookingSchema = z.object({
  serviceId: z.string().min(1, req),
  date: z
    .string()
    .min(1, req)
    .refine((v) => new Date(v).getTime() >= new Date().setHours(0, 0, 0, 0), 'validation.futureDate'),
  slot: z.enum(['morning', 'afternoon', 'evening']),
  district: z.string().min(1, req),
  area: z.string().trim().min(2, req),
  notes: z.string().max(800, 'validation.tooLong').optional().default(''),
});
export type BookingForm = z.infer<typeof bookingSchema>;

export const productSchema = z.object({
  nameBn: z.string().trim().min(2, req),
  nameEn: z.string().trim().min(2, req),
  categoryId: z.string().min(1, req),
  brandId: z.string().min(1, req),
  size: z.string().min(3, req),
  finish: z.string().min(2, req),
  usage: z.string().min(2, req),
  origin: z.string().min(2, req),
  waterAbsorption: z.string().min(1, req),
  pei: z.string().min(1, req),
  slipResistance: z.string().min(1, req),
  thicknessMm: z.coerce.number().positive('validation.positive'),
  piecesPerBox: z.coerce.number().int().positive('validation.positive'),
  coveragePerBoxSqft: z.coerce.number().positive('validation.positive'),
  weightPerBoxKg: z.coerce.number().positive('validation.positive'),
  pricePerBox: z.coerce.number().positive('validation.positive'),
  descriptionBn: z.string().optional().default(''),
  descriptionEn: z.string().optional().default(''),
});
export type ProductForm = z.infer<typeof productSchema>;

export const lotSchema = z.object({
  lotNo: z.string().trim().min(2, req),
  shadeCode: z.string().trim().min(1, req),
  caliber: z.string().trim().min(1, req),
  boxes: z.coerce.number().int().min(0, 'validation.positive'),
});

export const addressSchema = z.object({
  label: z.string().trim().min(1, req),
  recipient: z.string().trim().min(2, req),
  phone: mobile,
  district: z.string().min(1, req),
  area: z.string().trim().min(2, req),
  line: z.string().trim().min(5, req),
});
export type AddressForm = z.infer<typeof addressSchema>;

export const checkoutSchema = addressSchema.extend({
  paymentMethod: z.enum(['cod', 'bank_transfer']),
  notes: z.string().max(500).optional().default(''),
});
export type CheckoutForm = z.infer<typeof checkoutSchema>;

export const callbackSchema = z.object({
  name: z.string().trim().min(2, 'validation.nameMin'),
  phone: mobile,
  district: z.string().min(1, req),
  preferredTime: z.enum(['morning', 'afternoon', 'evening']),
});
export type CallbackForm = z.infer<typeof callbackSchema>;

export const calculatorSchema = z.object({
  unit: z.enum(['ft', 'm']),
  length: z.coerce.number().positive('validation.positive').max(1000),
  width: z.coerce.number().positive('validation.positive').max(1000),
  deductions: z.coerce.number().min(0, 'validation.positive'),
  tileWidthMm: z.coerce.number().positive('validation.positive'),
  tileLengthMm: z.coerce.number().positive('validation.positive'),
  piecesPerBox: z.coerce.number().int().positive('validation.positive'),
  pattern: z.enum(['straight', 'offset', 'diagonal', 'herringbone']),
  wastagePct: z.coerce.number().min(0).max(40, 'validation.wastageMax'),
});
export type CalculatorForm = z.infer<typeof calculatorSchema>;

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, req).max(5),
  body: z.string().trim().min(10, 'validation.reviewMin').max(1000, 'validation.tooLong'),
});

export const supportSchema = z.object({
  topic: z.enum(['order', 'rfq', 'account', 'partner', 'other']),
  subject: z.string().trim().min(3, req),
  message: z.string().trim().min(10, 'validation.reviewMin'),
  contact: identifier,
});

export const decisionSchema = z.object({
  decision: z.enum(['approved', 'needs_info', 'rejected']),
  reason: z.string().trim().min(5, 'validation.reasonRequired'),
});

/** Upload limits enforced before sending (Section 14). */
export const UPLOAD_LIMITS = {
  maxBytes: 10 * 1024 * 1024,
  types: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
} as const;
