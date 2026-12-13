/**
 * Runs photo-mode surface detection on a photo in Node, the way the browser does it (same model, revision, size
 * limit, prompts and mask choice), to look into a customer's photo or to make a test fixture.
 *
 *   npx tsx scripts/detect-photo.ts <photo> <out.json> [focal35] [--tap=x,y]
 *
 * Writes the floor and wall masks (run-length encoded, as in tests/unit/fixtures) and the suggested corners. With
 * --tap (photo fractions), the floor is then picked by a tap there, as the "Tap the floor" button does. The
 * model files are downloaded from Hugging Face on first use; the photo stays on this machine.
 */
import fs from 'node:fs';
import sharp from 'sharp';
import { AutoModel, AutoProcessor, RawImage, Tensor } from '@huggingface/transformers';
import { detectSurfaces, floorAt, type Segmenter } from '../src/domain/detect';
import { encodeRle, stabilityScore, type BinaryMask, type MaskCandidate } from '../src/domain/masks';
import { DEFAULT_FOCAL35, focalPx } from '../src/domain/pose';

// Kept in step with src/components/visualizer/detect/segmenters.ts (which reads them from the environment).
const MODEL = 'onnx-community/sam2.1-hiera-tiny-ONNX';
const REVISION = 'b9034919d2d898944252ac8984061e0efa48ed21';

type Model = {
  get_image_embeddings(inputs: unknown): Promise<Record<string, unknown>>;
  (inputs: Record<string, unknown>): Promise<{ pred_masks: Tensor; iou_scores: Tensor }>;
};
type PostProcess = {
  post_process_masks: (...a: unknown[]) => Promise<Tensor[]>;
};

async function main() {
  const args = process.argv.slice(2);
  const tapArg = args.find((a) => a.startsWith('--tap='));
  const [src, out, lens] = args.filter((a) => !a.startsWith('--'));
  if (!src || !out) {
    console.error('usage: npx tsx scripts/detect-photo.ts <photo> <out.json> [focal35] [--tap=x,y]');
    process.exit(1);
  }
  const meta = await sharp(src).rotate().metadata();
  const width = meta.autoOrient?.width ?? meta.width!;
  const height = meta.autoOrient?.height ?? meta.height!;
  // As the browser: at most 1024 px on the long side.
  const k = Math.min(1, 1024 / Math.max(width, height));
  const w = Math.round(width * k);
  const h = Math.round(height * k);
  const rgba = await sharp(src).rotate().resize(w, h).ensureAlpha().raw().toBuffer();

  const model = (await AutoModel.from_pretrained(MODEL, {
    revision: REVISION,
    dtype: 'q8',
    device: 'cpu',
  })) as unknown as Model;
  const processor = await AutoProcessor.from_pretrained(MODEL, { revision: REVISION });
  const inputs = (await processor(new RawImage(new Uint8ClampedArray(rgba), w, h, 4).rgb())) as Record<
    string,
    unknown
  >;
  const embeddings = await model.get_image_embeddings(inputs);
  const [rh, rw] = (inputs.reshaped_input_sizes as number[][])[0]! as [number, number];

  const seg: Segmenter = {
    async segment(sets) {
      const res: MaskCandidate[][] = [];
      for (const points of sets) {
        const input_points = new Tensor(
          'float32',
          points.flatMap(([x, y]) => [x * rw, y * rh]),
          [1, 1, points.length, 2],
        );
        const input_labels = new Tensor('int64', new BigInt64Array(points.map((p) => BigInt(p[2]))), [
          1,
          1,
          points.length,
        ]);
        const r = await model({ ...embeddings, input_points, input_labels });
        const masks = (
          await (processor as unknown as PostProcess).post_process_masks(
            r.pred_masks,
            inputs.original_sizes,
            inputs.reshaped_input_sizes,
          )
        )[0]!;
        const [, n, mh, mw] = masks.dims as [number, number, number, number];
        const logits = r.pred_masks.data as Float32Array;
        const [, , , lh, lw] = r.pred_masks.dims as number[];
        const scores = r.iou_scores.data as Float32Array;
        const bools = masks.data as unknown as ArrayLike<number | boolean>;
        const cands: MaskCandidate[] = [];
        for (let c = 0; c < n; c++) {
          const data = new Uint8Array(mw * mh);
          for (let i = 0; i < data.length; i++) data[i] = bools[c * mw * mh + i] ? 1 : 0;
          cands.push({
            mask: { width: mw, height: mh, data },
            score: scores[c]!,
            stability: stabilityScore(logits, c * lh! * lw!, lh! * lw!),
          });
        }
        res.push(cands);
      }
      return res;
    },
  };

  const focal35 = lens ? Number(lens) : DEFAULT_FOCAL35;
  const f = focalPx(width, height, focal35);
  const det = await detectSurfaces(seg, width, height, f);
  const corners = (c: typeof det.corners) =>
    c ? `${c.basis} ${JSON.stringify(c.quad.map((p) => p.map(Math.round)))}` : 'none';
  console.log(
    `floor: ${det.masks.floor ? 'found' : 'none'}${det.mixed ? ' (mixed with other surfaces)' : ''}, walls: ${
      det.masks.walls ? 'found' : 'none'
    }, corners: ${corners(det.corners)}`,
  );
  if (tapArg) {
    const [x, y] = tapArg.slice(6).split(',').map(Number) as [number, number];
    const pick = await floorAt(seg, [x, y], width, height, f);
    console.log(
      `tap ${x},${y}: floor ${pick ? 'found' : 'none'}, corners: ${corners(pick?.corners ?? null)}`,
    );
    if (pick) {
      det.masks.floor = pick.mask;
      det.corners = pick.corners;
    }
  }
  const rle = (m: BinaryMask | undefined) => m && { width: m.width, height: m.height, rle: encodeRle(m) };
  fs.writeFileSync(
    out,
    JSON.stringify({
      photo: { width, height },
      focal35,
      floor: rle(det.masks.floor),
      walls: rle(det.masks.walls),
      corners: det.corners,
      mixed: det.mixed,
    }) + '\n',
  );
}

void main();
