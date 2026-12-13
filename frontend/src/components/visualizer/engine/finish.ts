// No three.js import here: this module is used by the page bundle as well as the 3D chunk.

/** Rendering roughness for a finish name (catalogue wording varies, so this matches loosely). */
export function roughnessFor(finish: string | null | undefined, override?: number | null): number {
  if (typeof override === 'number') return Math.min(1, Math.max(0.02, override));
  const f = (finish ?? '').toLowerCase();
  if (/polish|mirror|super ?gloss|nano/.test(f)) return 0.08;
  if (/gloss|glaze|shin/.test(f)) return 0.16;
  if (/satin|silk|semi|lappato/.test(f)) return 0.38;
  if (/sugar|rustic|carv|structur|anti.?skid|textur|3d/.test(f)) return 0.8;
  if (/matt|matte/.test(f)) return 0.66;
  return 0.45;
}
