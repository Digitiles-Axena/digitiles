// Types for scripts/vendors/lib.mjs (used by the unit tests).
export const ID_RE: RegExp;
export const SLUG_RE: RegExp;
export const PAGE_RE: RegExp;
export const TITLES_CSV: string;
export const LIMITS: { files: number; fileBytes: number; copyTotalBytes: number };
export function pageName(n: number): string;
export function parseCsv(text: string): Record<string, string>[];
export function jpegSize(buf: Buffer | Uint8Array): { width: number; height: number } | null;
export interface InputRow {
  id: string;
  csvTitle: string;
  title: string;
  downloadUrl: string;
  pages: number;
  pageWidth: number;
  pageHeight: number;
  dir: string;
  files: string[];
  bytes: number;
}
export function readInput(
  inputDir: string,
  opts?: { titleClash?: 'fail' | 'csv' },
): { rows: InputRow[]; errors: string[]; warnings: string[]; flagged: string[] };
export function duplicateTitles(list: { id: string; title: string }[]): { title: string; ids: string[] }[];
export interface VendorJson {
  name: string;
  partnerType: string;
  featured: boolean;
  order: number;
  logo: string;
  about: unknown;
  catalogues: {
    id: string;
    title: string;
    downloadUrl: string;
    pages: number;
    pageWidth: number;
    pageHeight: number;
  }[];
}
export function placeholderVendor(slug: string): VendorJson;
export function mergeVendor(
  existing: VendorJson | null,
  rows: Pick<InputRow, 'id' | 'title' | 'downloadUrl' | 'pages' | 'pageWidth' | 'pageHeight'>[],
  opts?: { slug?: string; prune?: boolean; defaults?: Partial<VendorJson> },
): { vendor: VendorJson; report: { added: string[]; removed: string[]; changed: string[] } };
export function placeImages(
  rows: InputRow[],
  destRoot: string,
  opts?: { mode?: 'copy' | 'move'; log?: (m: string) => void },
): { usedGit: boolean };
export function cleanupInput(inputDir: string): { removed: number; kept: string[] };
export function walkFiles(dir: string): string[];
export function gitToplevel(dir: string): string | null;
export function trackedFiles(dir: string): Set<string>;
export function writeIndex(repoRoot: string): { file: string; slugs: string[] };
export function mb(bytes: number): string;
