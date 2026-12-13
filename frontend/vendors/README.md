# Vendors (Catalogues section)

Each folder here is one curated dealer or partner shown under **Catalogues** (`/catalogues`). The site has no
vendor-specific code: everything comes from `vendors/<slug>/vendor.json` and the page images in
`public/vendors/<slug>/<id>/`.

```
vendors/<slug>/vendor.json                 name, partnerType, featured, order, logo, about, catalogues[]
public/vendors/<slug>/<id>/p-001.jpg …     full pages, 1200 px wide, 3-digit numbering (p-001 = cover and grid tile)
src/lib/vendors.ts                         generated index (static imports — Workers have no filesystem)
```

Folders starting with `_` (such as `_example`) are internal fixtures: they are never listed, prerendered or put in
the sitemap in production.

## Add a vendor or catalogues

1. Convert each PDF to images with Poppler's `pdftoppm`, into an input folder laid out like this:

   ```
   <input-folder>/
     converted/
       catalogues.csv          Id, Title, Pdf, Resolution, DriveId, DownloadLink, Pages
       <id>/p-001.jpg …        1200 px wide (pdftoppm -jpeg -scale-to-x 1200 -scale-to-y -1 file.pdf <id>/p)
     probity-titles-review.csv optional: Folder, Path, Id, SuggestedTitle, Note (SuggestedTitle wins over Title)
   ```

   `pdftoppm` pads page numbers to the page count's width (`p-01.jpg` for under 100 pages), so rename to three digits
   (`p-001.jpg`). `Id` is the folder name and URL segment (lowercase letters, digits, hyphens). The input folder can live anywhere:
   absolute or relative path, inside or outside the repository, Windows paths included.

2. Run the import:

   ```bash
   npm run vendor:import <slug> <path-to-input-folder>
   ```

   It validates every catalogue first (folder present, `p-001 … p-<Pages>` with no gaps or extras,
   unique URL-safe ids, unique titles, no zero-byte files, `DownloadLink` a non-empty https URL — otherwise flagged
   and the Download button hidden) and changes nothing if anything fails. Then it copies the images, reads each
   catalogue's page size from the JPEG header, creates or merges `vendors/<slug>/vendor.json`, regenerates
   `src/lib/vendors.ts` and prints counts and sizes per catalogue.

   Options: `--move` (for data **already committed in this repository**: uses `git mv` so no new image blobs enter
   git history, then `git rm`s the leftover CSVs), `--title-clash=csv` (when two SuggestedTitles collide, use the
   CSV `Title` for those catalogues), `--prune` (drop entries no longer in the input), `--dry-run`.

   A copy that would take `public/vendors` over 400 MB stops before copying and suggests reductions (lower JPEG
   quality or width, or Cloudflare R2). The script also warns above 15,000 files in `public/` or any file over
   20 MB (Workers static assets: 20,000 files Free / 100,000 Paid per version, 25 MiB per file).

3. Edit `vendors/<slug>/vendor.json` by hand as needed: name, `partnerType`, `featured` (shown in the curated
   list), `order`, `logo` (`/vendors/<slug>/logo.png` — put the file in `public/vendors/<slug>/`), `about`, titles
   and catalogue order (alphabetical by default). Re-running the import keeps all of these edits; it only updates
   page counts and sizes, fills empty download links and adds new catalogues.

4. Commit `vendors/<slug>/`, `public/vendors/<slug>/` and `src/lib/vendors.ts`.

Values starting with `TODO` are placeholders and are not shown on the site.
