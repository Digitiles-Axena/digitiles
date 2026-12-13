import { z } from 'zod';
import {
  DesignCamera,
  DesignRoom,
  DesignSurface,
  type Design,
  type DesignInput,
  type DesignPatch,
  type DesignSummary,
  type SharedDesign,
  type UploadTicket,
  isPhotoMode,
} from '@/contracts';
import { realApi } from './http';
import { BackendDeleted, BackendUploadTicket } from './schemas';

/** Saved designs on the Express backend (documentation/api.md, "Designs"). Ids are numbers there, strings here. */

const Mode = z.enum(['PHOTO', 'ROOM3D', 'AR_SNAPSHOT']);
const MODE_IN = { PHOTO: 'photo', ROOM3D: 'room3d', AR_SNAPSHOT: 'ar' } as const;
const MODE_OUT = { photo: 'PHOTO', room3d: 'ROOM3D', ar: 'AR_SNAPSHOT' } as const;
const toMode = (m: z.infer<typeof Mode>): Design['mode'] => MODE_IN[m];
const SurfaceIn = DesignSurface.extend({ productId: z.number().nullable() });
const RoomType = DesignRoom.shape.type;

const BackendDesign = z.object({
  id: z.number(),
  title: z.string(),
  mode: Mode,
  roomType: RoomType,
  room: DesignRoom,
  camera: DesignCamera.nullable(),
  surfaces: z.array(SurfaceIn),
  photo: z.object({ url: z.string(), width: z.number(), height: z.number() }).nullable(),
  thumbUrl: z.string().nullable(),
  shareUrl: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const BackendSummary = z.object({
  id: z.number(),
  title: z.string(),
  mode: Mode,
  roomType: RoomType,
  thumbUrl: z.string().nullable(),
  products: z.array(z.object({ productId: z.number(), surface: DesignSurface.shape.id, boxes: z.number() })),
  shareUrl: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const BackendShared = z.object({
  title: z.string(),
  mode: Mode,
  roomType: RoomType,
  imageUrl: z.string().nullable(),
  products: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      brand: z.string().nullable(),
      size: z.string().nullable(),
      imageUrl: z.string().nullable(),
      surfaces: z.array(DesignSurface.shape.id),
      quantityBoxes: z.number(),
    }),
  ),
  sharedAt: z.string().nullable(),
});

const BackendShare = z.object({ shareUrl: z.string().nullable() });

const toId = (id: string | null) => (id === null ? null : Number(id));

function mapDesign(d: z.infer<typeof BackendDesign>): Design {
  return {
    ...d,
    id: String(d.id),
    mode: toMode(d.mode),
    surfaces: d.surfaces.map((s) => ({ ...s, productId: s.productId === null ? null : String(s.productId) })),
  };
}

const surfacesOut = (surfaces: DesignInput['surfaces']) =>
  surfaces.map((s) => ({ ...s, productId: toId(s.productId) }));

export const realDesigns = {
  requestUpload: (b: { kind: 'room' | 'thumb'; contentType: string; bytes: number }): Promise<UploadTicket> =>
    realApi('/visualizer/uploads', BackendUploadTicket, { method: 'POST', body: b, auth: true }),

  async list(): Promise<DesignSummary[]> {
    const items = await realApi('/designs', z.array(BackendSummary), { auth: true });
    return items.map((d) => ({
      ...d,
      id: String(d.id),
      mode: toMode(d.mode),
      products: d.products.map((p) => ({ ...p, productId: String(p.productId) })),
    }));
  },
  async get(id: string): Promise<Design> {
    return mapDesign(await realApi(`/designs/${encodeURIComponent(id)}`, BackendDesign, { auth: true }));
  },
  async create(b: DesignInput): Promise<Design> {
    const body = {
      title: b.title,
      mode: MODE_OUT[b.mode],
      roomType: b.roomType,
      room: b.room,
      surfaces: surfacesOut(b.surfaces),
      thumbKey: b.thumbKey,
      ...(isPhotoMode(b.mode) && {
        camera: b.camera,
        photoKey: b.photo?.key,
        photoW: b.photo?.width,
        photoH: b.photo?.height,
      }),
    };
    return mapDesign(await realApi('/designs', BackendDesign, { method: 'POST', body, auth: true }));
  },
  async update(id: string, b: DesignPatch): Promise<Design> {
    const body = { ...b, ...(b.surfaces && { surfaces: surfacesOut(b.surfaces) }) };
    return mapDesign(
      await realApi(`/designs/${encodeURIComponent(id)}`, BackendDesign, {
        method: 'PATCH',
        body,
        auth: true,
      }),
    );
  },
  async remove(id: string) {
    const r = await realApi(`/designs/${encodeURIComponent(id)}`, BackendDeleted, {
      method: 'DELETE',
      auth: true,
    });
    return { id: String(r.id), deleted: true as const };
  },
  share: (id: string) =>
    realApi(`/designs/${encodeURIComponent(id)}/share`, BackendShare, { method: 'POST', auth: true }),
  unshare: (id: string) =>
    realApi(`/designs/${encodeURIComponent(id)}/share`, BackendShare, { method: 'DELETE', auth: true }),
  async shared(token: string): Promise<SharedDesign> {
    const d = await realApi(`/shared/designs/${encodeURIComponent(token)}`, BackendShared);
    return {
      ...d,
      mode: toMode(d.mode),
      products: d.products.map((p) => ({
        ...p,
        id: String(p.id),
        slug: String(p.id),
        name: { bn: p.name, en: p.name },
      })),
    };
  },
};
