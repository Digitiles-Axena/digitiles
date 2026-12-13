'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { DoorOpen, PanelTop, Plus, Trash2 } from 'lucide-react';
import { useFormat } from '@/hooks/use-format';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Switch } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/feedback';
import { cn } from '@/lib/utils';
import {
  GROUT_COLOURS,
  PAINT_COLOURS,
  ROOM_LIMITS,
  ROOM_TYPES,
  SURFACE_IDS,
  WALLS,
  defaultSurface,
  fitSurface,
  mmToUnit,
  openingProblems,
  unitToMm,
  wallLength,
  wallOf,
  wallSurface,
  type Opening,
  type RoomDesign,
  type RoomSpec,
  type RoomType,
  type SurfaceDesign,
  type SurfaceId,
  type SurfaceQuantity,
  type WallIndex,
} from '@/domain/room';
import { MAX_GROUT_MM, isSquare, longSide, patternsFor, shortSide } from '@/domain/tiling';
import { suits, type VizProduct } from './viz-products';

export type Unit = 'ft' | 'm';
const DADO_HEIGHTS = [900, 1200, 1500, 2100];

/* ---------- Small parts ---------- */

/** A number input shown in the room unit and stored in mm. Commits only values inside the limits. */
function LengthField({
  id,
  label,
  valueMm,
  unit,
  minMm,
  maxMm,
  onCommit,
}: {
  id: string;
  label: string;
  valueMm: number;
  unit: Unit;
  minMm: number;
  maxMm: number;
  onCommit: (mm: number) => void;
}) {
  const shown = Math.round(mmToUnit(valueMm, unit) * 100) / 100;
  const [text, setText] = React.useState(String(shown));
  const [bad, setBad] = React.useState(false);
  React.useEffect(() => {
    setText((t) => (Number(t) === shown ? t : String(shown)));
    setBad(false);
  }, [shown]);
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={Math.round(mmToUnit(minMm, unit) * 100) / 100}
        max={Math.round(mmToUnit(maxMm, unit) * 100) / 100}
        step={unit === 'ft' ? 0.5 : 0.05}
        value={text}
        aria-invalid={bad || undefined}
        onChange={(e) => {
          setText(e.target.value);
          const mm = unitToMm(Number(e.target.value), unit);
          const ok = e.target.value !== '' && Number.isFinite(mm) && mm >= minMm && mm <= maxMm;
          setBad(!ok);
          if (ok) onCommit(Math.round(mm));
        }}
        onBlur={() => {
          setText(String(shown));
          setBad(false);
        }}
      />
    </div>
  );
}

function Swatches({
  legend,
  colours,
  value,
  onChange,
  names,
}: {
  legend: string;
  colours: readonly string[];
  value: string;
  onChange: (c: string) => void;
  names: string[];
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {colours.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-pressed={value.toLowerCase() === c.toLowerCase()}
            onClick={() => onChange(c)}
            className={cn(
              'flex min-h-[36px] items-center gap-2 rounded-pill border px-3 text-sm max-md:min-h-[44px]',
              value.toLowerCase() === c.toLowerCase() ? 'border-primary bg-primary-tint' : 'border-border',
            )}
          >
            <span
              className="size-4 rounded-full border border-border"
              style={{ background: c }}
              aria-hidden
            />
            {names[i]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/* ---------- Room ---------- */

/** A room type's display name. */
export function useRoomName() {
  const t = useTranslations();
  return (r: RoomType) => (r === 'office' ? t('viz3d.office') : t(`taxonomy.space.${r}`));
}

export function RoomForm({
  room,
  unit,
  onUnit,
  onRoom,
}: {
  room: RoomSpec;
  unit: Unit;
  onUnit: (u: Unit) => void;
  onRoom: (r: RoomSpec) => void;
}) {
  const t = useTranslations();
  const roomName = useRoomName();
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label htmlFor="v-room">{t('viz.room')}</Label>
          <Select
            id="v-room"
            value={room.type}
            onChange={(e) => onRoom({ ...room, type: e.target.value as RoomType })}
          >
            {ROOM_TYPES.map((r) => (
              <option key={r} value={r}>
                {roomName(r)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="v-unit">{t('viz3d.unit')}</Label>
          <Select id="v-unit" value={unit} onChange={(e) => onUnit(e.target.value as Unit)}>
            <option value="ft">{t('viz3d.ft')}</option>
            <option value="m">{t('viz3d.m')}</option>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <LengthField
          id="v-len"
          label={unit === 'ft' ? t('viz.length') : t('viz3d.lengthM')}
          valueMm={room.lengthMm}
          unit={unit}
          minMm={ROOM_LIMITS.minMm}
          maxMm={ROOM_LIMITS.maxMm}
          onCommit={(lengthMm) => onRoom({ ...room, lengthMm })}
        />
        <LengthField
          id="v-wid"
          label={unit === 'ft' ? t('viz.width') : t('viz3d.widthM')}
          valueMm={room.widthMm}
          unit={unit}
          minMm={ROOM_LIMITS.minMm}
          maxMm={ROOM_LIMITS.maxMm}
          onCommit={(widthMm) => onRoom({ ...room, widthMm })}
        />
        <LengthField
          id="v-hgt"
          label={unit === 'ft' ? t('viz3d.heightFt') : t('viz3d.heightM')}
          valueMm={room.heightMm}
          unit={unit}
          minMm={ROOM_LIMITS.minHeightMm}
          maxMm={ROOM_LIMITS.maxHeightMm}
          onCommit={(heightMm) => onRoom({ ...room, heightMm })}
        />
      </div>
    </div>
  );
}

/* ---------- Surfaces ---------- */

export function SurfacePicker<T extends SurfaceId>({
  value,
  onChange,
  ids = SURFACE_IDS as readonly SurfaceId[] as readonly T[],
}: {
  value: T;
  onChange: (id: T) => void;
  /** Surfaces to offer (photo mode has no front wall). */
  ids?: readonly T[];
}) {
  const t = useTranslations();
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">{t('viz3d.surfacesTitle')}</legend>
      <div className="flex flex-wrap gap-2">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={cn(
              'min-h-[36px] rounded-pill border px-3 text-sm max-md:min-h-[44px]',
              value === id ? 'border-primary bg-primary-tint font-semibold' : 'border-border',
            )}
          >
            {t(`viz3d.surfaces.${id as SurfaceId}`)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function SourceBadge({ product }: { product: VizProduct }) {
  const t = useTranslations();
  return product.photo ? (
    <Badge tone="verified" icon>
      {t('viz3d.photoBadge')}
    </Badge>
  ) : (
    <Badge tone="pending">{t('viz3d.illustrationBadge')}</Badge>
  );
}

export function SurfaceEditor({
  id,
  design,
  unit,
  floorProducts,
  wallProducts,
  productOf,
  onChange,
  onAllWalls,
  photo = false,
}: {
  id: SurfaceId;
  design: RoomDesign;
  unit: Unit;
  floorProducts: VizProduct[];
  wallProducts: VizProduct[];
  productOf: (id: string) => VizProduct | undefined;
  onChange: (s: SurfaceDesign) => void;
  onAllWalls: () => void;
  /** Photo mode: untiled surfaces stay as in the photo, so there is no paint. */
  photo?: boolean;
}) {
  const t = useTranslations();
  const f = useFormat();
  const s = design.surfaces[id];
  const wall = wallOf(id);
  const product = s.productId ? productOf(s.productId) : undefined;
  const groutNames = [t('viz.grouts.white'), t('viz.grouts.grey'), t('viz3d.beige'), t('viz.grouts.black')];
  const groupFirst = wall === null ? [floorProducts, wallProducts] : [wallProducts, floorProducts];
  const groupLabels =
    wall === null
      ? [t('viz3d.groupFloor'), t('viz3d.groupWall')]
      : [t('viz3d.groupWall'), t('viz3d.groupFloor')];
  const seen = new Set<string>();
  const set = (patch: Partial<SurfaceDesign>) => onChange({ ...s, ...patch });
  const pitch = product ? longSide(product) + s.groutMm : 600;
  const pitchV = product ? shortSide(product) + s.groutMm : 600;
  const dirKey = wall === null ? 'viz3d.dirFloor' : 'viz3d.dirWall';

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor="v-tile">{t('viz.tile')}</Label>
        <Select
          id="v-tile"
          value={s.productId ?? ''}
          onChange={(e) => {
            const p = e.target.value ? productOf(e.target.value) : undefined;
            if (!p) return set({ productId: null });
            onChange(
              fitSurface({ ...s, productId: p.card.id, offsetU: 0, offsetV: 0 }, p.widthMm, p.lengthMm),
            );
          }}
        >
          <option value="">
            {photo
              ? t('vizPhoto.keepAsPhoto')
              : wall === null
                ? t('viz3d.noTilesFloor')
                : t('viz3d.paintOnly')}
          </option>
          {groupFirst.map((list, gi) => (
            <optgroup key={gi} label={groupLabels[gi]}>
              {list
                .filter((p) => !seen.has(p.card.id) && (seen.add(p.card.id), true))
                .map((p) => (
                  <option key={p.card.id} value={p.card.id} disabled={!suits(p, id)}>
                    {f.tx(p.card.name)} ({f.digits(`${p.widthMm}×${p.lengthMm}`)})
                    {suits(p, id) ? '' : ` ${t('viz3d.notForSurface')}`}
                  </option>
                ))}
            </optgroup>
          ))}
        </Select>
        {product && (
          <div className="mt-2 space-y-1">
            <SourceBadge product={product} />
            {!product.photo && <p className="text-sm text-text-muted">{t('viz3d.illustrationNote')}</p>}
          </div>
        )}
      </div>

      {product && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="v-pattern">{t('viz3d.pattern')}</Label>
              <Select
                id="v-pattern"
                value={s.pattern}
                onChange={(e) => set({ pattern: e.target.value as SurfaceDesign['pattern'] })}
              >
                {patternsFor(product.widthMm, product.lengthMm).map((p) => (
                  <option key={p} value={p}>
                    {t(`viz3d.patterns.${p}`)}
                  </option>
                ))}
              </Select>
            </div>
            {!isSquare(product) && (
              <div>
                <Label htmlFor="v-dir">{t('viz3d.direction')}</Label>
                <Select
                  id="v-dir"
                  value={s.orientation}
                  onChange={(e) => set({ orientation: Number(e.target.value) as 0 | 90 })}
                >
                  <option value={0}>{t(`${dirKey}.0`)}</option>
                  <option value={90}>{t(`${dirKey}.90`)}</option>
                </Select>
              </div>
            )}
          </div>

          <Swatches
            legend={t('viz.grout')}
            colours={Object.values(GROUT_COLOURS)}
            value={s.groutColour}
            names={groutNames}
            onChange={(groutColour) => set({ groutColour })}
          />
          <div>
            <Label htmlFor="v-grout-w">{t('viz3d.groutWidth', { mm: f.num(s.groutMm) })}</Label>
            <input
              id="v-grout-w"
              type="range"
              min={0}
              max={MAX_GROUT_MM}
              step={0.5}
              value={s.groutMm}
              onChange={(e) => set({ groutMm: Number(e.target.value) })}
              className="w-full accent-[rgb(var(--primary))]"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="v-mix" className="mb-0">
              {t('viz3d.mixRotation')}
            </Label>
            <Switch
              id="v-mix"
              checked={s.randomRotation && (product.card.visualizer?.allowRotation ?? true)}
              disabled={product.card.visualizer?.allowRotation === false}
              onCheckedChange={(randomRotation) => set({ randomRotation })}
            />
          </div>
          {product.card.visualizer?.allowRotation === false && (
            <p className="text-sm text-text-muted">{t('viz3d.mixRotationFixed')}</p>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">{t('viz3d.shift')}</legend>
            <Label htmlFor="v-shift-u" className="font-normal">
              {t('viz3d.shiftU', { mm: f.num(Math.round(s.offsetU)) })}
            </Label>
            <input
              id="v-shift-u"
              type="range"
              min={0}
              max={Math.round(pitch)}
              step={5}
              value={Math.min(s.offsetU, pitch)}
              onChange={(e) => set({ offsetU: Number(e.target.value) })}
              className="w-full accent-[rgb(var(--primary))]"
            />
            <Label htmlFor="v-shift-v" className="font-normal">
              {t('viz3d.shiftV', { mm: f.num(Math.round(s.offsetV)) })}
            </Label>
            <input
              id="v-shift-v"
              type="range"
              min={0}
              max={Math.round(Math.max(pitch, pitchV))}
              step={5}
              value={Math.min(s.offsetV, Math.max(pitch, pitchV))}
              onChange={(e) => set({ offsetV: Number(e.target.value) })}
              className="w-full accent-[rgb(var(--primary))]"
            />
          </fieldset>
        </>
      )}

      {wall !== null && (
        <>
          {product && (
            <div>
              <Label htmlFor="v-dado">{t('viz3d.tiledHeight')}</Label>
              <Select
                id="v-dado"
                value={s.tiledHeightMm ?? ''}
                onChange={(e) => set({ tiledHeightMm: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">{t('viz3d.fullHeight')}</option>
                {DADO_HEIGHTS.filter((h) => h < design.room.heightMm).map((h) => (
                  <option key={h} value={h}>
                    {f.num(Math.round(mmToUnit(h, unit) * 10) / 10)} {t(`viz3d.unitShort.${unit}`)}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {!photo && (!product || s.tiledHeightMm !== null) && (
            <Swatches
              legend={t('viz3d.paint')}
              colours={PAINT_COLOURS}
              value={s.paint}
              names={PAINT_COLOURS.map((_, i) => t('viz3d.paintColour', { n: f.num(i + 1) }))}
              onChange={(paint) => set({ paint })}
            />
          )}
          <Button variant="secondary" size="sm" onClick={onAllWalls}>
            {t('viz3d.applyAllWalls')}
          </Button>
        </>
      )}
    </div>
  );
}

/** Copies one wall's design to the other walls (pattern offsets restart at 0). */
export function copyToAllWalls(design: RoomDesign, from: SurfaceId): RoomDesign {
  const src = design.surfaces[from];
  const surfaces = { ...design.surfaces };
  for (const w of WALLS) {
    const id = wallSurface(w);
    if (id !== from) surfaces[id] = defaultSurface({ ...src, offsetU: 0, offsetV: 0 });
  }
  return { ...design, surfaces };
}

/* ---------- Openings ---------- */

export function OpeningsEditor({
  room,
  unit,
  onRoom,
  preferredWall,
}: {
  room: RoomSpec;
  unit: Unit;
  onRoom: (r: RoomSpec) => void;
  preferredWall: WallIndex;
}) {
  const t = useTranslations();
  const u = t(`viz3d.unitShort.${unit}`);
  const update = (o: Opening) =>
    onRoom({ ...room, openings: room.openings.map((x) => (x.id === o.id ? o : x)) });
  const add = (kind: Opening['kind']) => {
    const len = wallLength(room, preferredWall);
    const w = kind === 'door' ? 900 : 1200;
    const o: Opening = {
      id: `${kind}-${Date.now().toString(36)}`,
      kind,
      wall: preferredWall,
      offsetMm: Math.max(0, Math.round((len - w) / 2)),
      widthMm: w,
      heightMm: kind === 'door' ? 2100 : 1200,
      sillMm: kind === 'door' ? 0 : 900,
    };
    onRoom({ ...room, openings: [...room.openings, o] });
  };
  const counters = { door: 0, window: 0 };
  return (
    <div className="space-y-3">
      {room.openings.map((o) => {
        counters[o.kind]++;
        const problems = openingProblems(room, o);
        const name = `${t(`viz3d.${o.kind}`)} ${counters[o.kind]}`;
        const fid = (k: string) => `v-op-${o.id}-${k}`;
        return (
          <fieldset key={o.id} className="rounded-ctl border border-border p-3">
            <legend className="flex items-center gap-1 px-1 text-sm font-semibold">
              {o.kind === 'door' ? (
                <DoorOpen className="size-4" aria-hidden />
              ) : (
                <PanelTop className="size-4" aria-hidden />
              )}
              {name}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <Label htmlFor={fid('wall')}>{t('viz3d.wall')}</Label>
                <Select
                  id={fid('wall')}
                  value={o.wall}
                  onChange={(e) => update({ ...o, wall: Number(e.target.value) as WallIndex })}
                >
                  {WALLS.map((w) => (
                    <option key={w} value={w}>
                      {t(`viz3d.surfaces.wall-${w}`)}
                    </option>
                  ))}
                </Select>
              </div>
              <LengthField
                id={fid('w')}
                label={t('viz3d.openingWidth', { unit: u })}
                valueMm={o.widthMm}
                unit={unit}
                minMm={300}
                maxMm={ROOM_LIMITS.maxMm}
                onCommit={(widthMm) => update({ ...o, widthMm })}
              />
              <LengthField
                id={fid('h')}
                label={t('viz3d.openingHeight', { unit: u })}
                valueMm={o.heightMm}
                unit={unit}
                minMm={300}
                maxMm={ROOM_LIMITS.maxHeightMm}
                onCommit={(heightMm) => update({ ...o, heightMm })}
              />
              <LengthField
                id={fid('x')}
                label={t('viz3d.fromLeft', { unit: u })}
                valueMm={o.offsetMm}
                unit={unit}
                minMm={0}
                maxMm={ROOM_LIMITS.maxMm}
                onCommit={(offsetMm) => update({ ...o, offsetMm })}
              />
              {o.kind === 'window' && (
                <LengthField
                  id={fid('s')}
                  label={t('viz3d.sill', { unit: u })}
                  valueMm={o.sillMm}
                  unit={unit}
                  minMm={0}
                  maxMm={ROOM_LIMITS.maxHeightMm}
                  onCommit={(sillMm) => update({ ...o, sillMm })}
                />
              )}
            </div>
            {problems.length > 0 && (
              <Alert tone="warning" className="mt-2">
                {problems.map((p) => t(`viz3d.errors.${p}`)).join(' ')} {t('viz3d.errors.notDrawn')}
              </Alert>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => onRoom({ ...room, openings: room.openings.filter((x) => x.id !== o.id) })}
            >
              <Trash2 />
              {t('viz3d.remove')} <span className="sr-only">{name}</span>
            </Button>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => add('door')}>
          <Plus />
          {t('viz3d.addDoor')}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => add('window')}>
          <Plus />
          {t('viz3d.addWindow')}
        </Button>
      </div>
    </div>
  );
}

/* ---------- Quantities ---------- */

export function Quantities({
  rows,
  productOf,
}: {
  rows: SurfaceQuantity[];
  productOf: (id: string) => VizProduct | undefined;
}) {
  const t = useTranslations();
  const f = useFormat();
  if (rows.length === 0) return <p className="text-sm text-text-muted">{t('viz3d.noTiles')}</p>;
  const area = rows.reduce((a, r) => a + r.areaSqft, 0);
  const boxes = rows.reduce((a, r) => a + r.boxes, 0);
  const cost = rows.reduce((a, r) => a + r.cost, 0);
  return (
    <div className="space-y-2">
      <table className="w-full text-sm">
        <caption className="sr-only">{t('viz3d.estimateTitle')}</caption>
        <thead>
          <tr className="text-left text-text-muted">
            <th scope="col" className="py-1 font-normal">
              {t('viz3d.colSurface')}
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              {t('viz3d.colArea')}
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              {t('viz3d.colBoxes')}
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              {t('viz3d.colCost')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.surface} className="border-t border-border align-top">
              <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                <span className="font-semibold">{t(`viz3d.surfaces.${r.surface}`)}</span>
                <span className="block text-xs text-text-muted">
                  {f.tx(productOf(r.productId)?.card.name)} ·{' '}
                  {t('viz3d.wastage', { pct: f.num(r.wastagePct) })}
                </span>
              </th>
              <td className="py-1.5 text-right">{f.num(Math.round(r.areaSqft))}</td>
              <td className="py-1.5 text-right">{f.num(r.boxes)}</td>
              <td className="py-1.5 text-right">{f.money(r.cost)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="rounded-ctl bg-fill-subtle p-3 text-sm" aria-live="polite">
        {t('viz.estimate', { area: f.num(Math.round(area)), boxes: f.num(boxes), cost: f.money(cost) })}
      </div>
      <p className="text-xs text-text-muted">{t('viz3d.estimateNote')}</p>
    </div>
  );
}
