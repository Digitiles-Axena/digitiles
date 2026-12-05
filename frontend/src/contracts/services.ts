import { z } from 'zod';
import { IsoDate, LocalizedText, Paisa, Swatch } from './common';

export const BookingStatus = z.enum([
  'requested',
  'accepted',
  'declined',
  'scheduled',
  'in_progress',
  'completed',
  'reviewed',
  'cancelled',
]);
export type BookingStatus = z.infer<typeof BookingStatus>;

export const Booking = z.object({
  id: z.string(),
  code: z.string(),
  customerId: z.string(),
  customerName: z.string(),
  professionalId: z.string(),
  professionalName: z.string(),
  serviceId: z.string(),
  serviceTitle: LocalizedText,
  date: IsoDate,
  slot: z.enum(['morning', 'afternoon', 'evening']),
  district: z.string(),
  area: z.string(),
  notes: z.string(),
  status: BookingStatus,
  quote: Paisa.nullable(),
  projectId: z.string().nullable(),
  createdAt: IsoDate,
});
export type Booking = z.infer<typeof Booking>;

export const Milestone = z.object({ id: z.string(), title: LocalizedText, due: IsoDate, done: z.boolean() });
export const Message = z.object({
  id: z.string(),
  from: z.enum(['customer', 'professional', 'admin']),
  author: z.string(),
  body: z.string(),
  at: IsoDate,
});
export type Message = z.infer<typeof Message>;

export const Project = z.object({
  id: z.string(),
  title: z.string(),
  location: z.string(),
  customerId: z.string(),
  customerName: z.string(),
  professionalId: z.string(),
  professionalName: z.string(),
  bookingId: z.string().nullable(),
  rooms: z.array(z.string()),
  progress: z.number().min(0).max(100),
  status: z.enum(['active', 'on_hold', 'completed']),
  milestones: z.array(Milestone),
  messages: z.array(Message),
  files: z.array(z.object({ id: z.string(), name: z.string(), sizeKb: z.number() })),
  linked: z.object({
    rfqIds: z.array(z.string()),
    orderIds: z.array(z.string()),
    calcIds: z.array(z.string()),
  }),
  updatedAt: IsoDate,
});
export type Project = z.infer<typeof Project>;

export const SavedItem = z.object({
  id: z.string(),
  kind: z.enum(['product', 'visualization', 'inspiration', 'calculation']),
  refId: z.string(),
  title: LocalizedText,
  swatch: Swatch,
  href: z.string(),
  createdAt: IsoDate,
});
export type SavedItem = z.infer<typeof SavedItem>;

export const Visualization = z.object({
  id: z.string(),
  room: z.string(),
  lengthFt: z.number(),
  widthFt: z.number(),
  productId: z.string(),
  mode: z.enum(['2d', '3d', 'ar']),
  grout: z.string(),
  rotation: z.number(),
  scale: z.number(),
  createdAt: IsoDate,
});
export type Visualization = z.infer<typeof Visualization>;
